"use server";

import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { customAlphabet } from "nanoid";
import { redirect } from "next/navigation";
import { analyze, verifyChunks, type ChunkRow } from "@/lib/log/analyze";
import { reuseFlag, timingFingerprint } from "@/lib/log/fingerprint";
import type { LogEvent } from "@/lib/log/types";
import { proctorFlags } from "@/lib/proctor/flags";
import { authorizeAttempt, myOrgs, orgRole } from "@/lib/proctor/server";
import { syncScore, type MotionSample } from "@/lib/proctor/sync";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const examCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 8);
const token = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 24);
const slugId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 12);
const TRIAL_ATTEMPTS = 10;

/** 組織をつくる（つくった人が管理者） */
export async function createOrganization(formData: FormData) {
  const { user, orgs } = await myOrgs();
  if (!user || user.is_anonymous) redirect("/login?next=/org");
  if (orgs.length) redirect("/org");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) redirect("/org?error=name");
  const admin = createAdminClient();
  const { data: org, error } = await admin.from("organizations").insert({ name, owner_id: user.id }).select("id").single();
  if (error || !org) redirect("/org?error=create");
  await admin.from("org_members").insert({ org_id: org.id, user_id: user.id, role: "owner" });
  redirect("/org");
}

/** 試験をつくる */
export async function createExam(formData: FormData) {
  const orgId = String(formData.get("orgId") ?? "");
  if (!(await orgRole(orgId))) redirect("/org");
  const num = (k: string) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
  };
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const prompt = String(formData.get("prompt") ?? "").trim().slice(0, 4000);
  const limit = Math.min(600, Math.max(5, num("timeLimit") ?? 60));
  if (!title || !prompt) redirect("/org?error=exam");
  const { data, error } = await createAdminClient()
    .from("exams")
    .insert({
      org_id: orgId,
      title,
      prompt,
      instructions: String(formData.get("instructions") ?? "").trim().slice(0, 2000) || null,
      time_limit_min: limit,
      min_chars: num("minChars"),
      max_chars: num("maxChars"),
      require_screen: formData.get("requireScreen") === "on",
      require_face: formData.get("requireFace") === "on",
      require_hand: formData.get("requireHand") === "on",
      code: examCode(),
    })
    .select("id")
    .single();
  if (error || !data) redirect("/org?error=exam");
  redirect(`/org/exams/${data.id}`);
}

/** 受験を始める（同意して、名前を入れる） */
export async function joinExam(formData: FormData) {
  const code = String(formData.get("code") ?? "").toUpperCase();
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  if (formData.get("consent") !== "on" || !name) redirect(`/e/${code}?error=consent`);
  const admin = createAdminClient();
  const { data: exam } = await admin
    .from("exams")
    .select("id, opens_at, closes_at, organizations (plan)")
    .eq("code", code)
    .maybeSingle();
  if (!exam) redirect("/");
  const now = Date.now();
  if ((exam.opens_at && now < Date.parse(exam.opens_at)) || (exam.closes_at && now > Date.parse(exam.closes_at))) redirect(`/e/${code}?error=closed`);

  const supabase = await createClient();
  let { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    const res = await supabase.auth.signInAnonymously();
    if (res.error || !res.data.user) redirect(`/e/${code}?error=auth`);
    auth = { user: res.data.user };
  }
  const { data: existing } = await admin.from("attempts").select("id").eq("exam_id", exam.id).eq("user_id", auth.user!.id).maybeSingle();
  if (!existing) {
    const plan = (exam.organizations as unknown as { plan: string } | null)?.plan;
    if (plan !== "standard") {
      const { count } = await admin.from("attempts").select("id", { count: "exact", head: true }).eq("exam_id", exam.id);
      if ((count ?? 0) >= TRIAL_ATTEMPTS) redirect(`/e/${code}?error=full`);
    }
    const { error } = await admin.from("attempts").insert({
      exam_id: exam.id,
      user_id: auth.user!.id,
      candidate_name: name,
      candidate_ref: String(formData.get("ref") ?? "").trim().slice(0, 60) || null,
      hand_token: token(),
    });
    if (error) redirect(`/e/${code}?error=join`);
  }
  redirect(`/e/${code}/room`);
}

export type StartResult =
  | { ok: true; docId: string; createdAt: string; serverNow: number; prompt: string; deadline: number; minChars: number | null; maxChars: number | null }
  | { ok: false; error: string };

/** 録画の準備ができたら、お題を見せて書き始める */
export async function startAttempt(attemptId: string): Promise<StartResult> {
  const a = await authorizeAttempt(attemptId);
  if (!a) return { ok: false, error: "受験が見つかりません。" };
  const admin = createAdminClient();
  const { data: exam } = await admin
    .from("exams")
    .select("title, prompt, time_limit_min, min_chars, max_chars, require_screen, require_face, require_hand")
    .eq("id", a.exam_id)
    .single();
  if (!exam) return { ok: false, error: "試験が見つかりません。" };

  if (a.status === "writing" && a.document_id && a.deadline) {
    const { data: doc } = await admin.from("documents").select("created_at").eq("id", a.document_id).single();
    return {
      ok: true,
      docId: a.document_id,
      createdAt: doc!.created_at,
      serverNow: Date.now(),
      prompt: exam.prompt,
      deadline: Date.parse(a.deadline),
      minChars: exam.min_chars,
      maxChars: exam.max_chars,
    };
  }
  if (a.status !== "setup") return { ok: false, error: "この受験はもう終わっています。" };

  // 録画が本当に始まっているかをサーバー側で確かめる
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: recent } = await admin.from("media_chunks").select("stream").eq("attempt_id", a.id).gte("received_at", since);
  const live = new Set((recent ?? []).map((r) => r.stream));
  const missing = [
    exam.require_screen && !live.has("screen") ? "画面の録画" : null,
    exam.require_face && !live.has("face") ? "顔カメラ" : null,
    exam.require_hand && !live.has("hand") ? "手元カメラ" : null,
  ].filter(Boolean);
  if (missing.length) return { ok: false, error: `${missing.join("・")}の映像がまだ届いていません。少し待ってから、もう一度押してください。` };

  const { data: doc, error } = await admin
    .from("documents")
    .insert({ user_id: a.user_id, use_case: "exam", title: exam.title, attempt_id: a.id })
    .select("id, created_at")
    .single();
  if (error || !doc) return { ok: false, error: "始められませんでした。もう一度お試しください。" };
  const deadline = Date.parse(doc.created_at) + exam.time_limit_min * 60_000;
  await admin
    .from("attempts")
    .update({ status: "writing", started_at: doc.created_at, deadline: new Date(deadline).toISOString(), document_id: doc.id })
    .eq("id", a.id)
    .eq("status", "setup");
  return {
    ok: true,
    docId: doc.id,
    createdAt: doc.created_at,
    serverNow: Date.now(),
    prompt: exam.prompt,
    deadline,
    minChars: exam.min_chars,
    maxChars: exam.max_chars,
  };
}

/** 提出する。記録を検証して、立ち会いの結果つきの証明書にする */
export async function submitAttempt(attemptId: string, expected: string): Promise<{ ok: true; slug: string } | { ok: false; errors: string[] }> {
  const a = await authorizeAttempt(attemptId);
  if (!a || !a.document_id) return { ok: false, errors: ["受験が見つかりません。"] };
  if (a.status !== "writing") return { ok: false, errors: ["この受験はもう提出されています。"] };
  if (a.deadline && Date.now() > Date.parse(a.deadline) + 120_000) return { ok: false, errors: ["締め切りを過ぎています。"] };
  const admin = createAdminClient();
  const { data: doc } = await admin.from("documents").select("id, created_at, status").eq("id", a.document_id).single();
  const { data: exam } = await admin.from("exams").select("title, require_hand").eq("id", a.exam_id).single();
  if (!doc || doc.status !== "draft" || !exam) return { ok: false, errors: ["提出できません。"] };
  const { data: chunks } = await admin
    .from("log_chunks")
    .select("seq, events, client_t_end, received_at")
    .eq("document_id", doc.id)
    .order("seq");
  const startedAt = Date.parse(doc.created_at);
  const v = verifyChunks((chunks ?? []) as ChunkRow[], expected, startedAt);
  if (!v.ok || !v.analysis) return { ok: false, errors: v.errors };
  const events: LogEvent[] = v.events;
  const analysis = analyze(events);

  const { data: att } = await admin.from("attempts").select("motion").eq("id", a.id).single();
  const sync = syncScore(events, startedAt, (att?.motion ?? []) as MotionSample[]);
  const { data: pe } = await admin.from("proctor_events").select("kind").eq("attempt_id", a.id);
  const fp = timingFingerprint(events);
  const { data: cands } = fp.length >= 20 ? await admin.rpc("timing_candidates", { fp, max_rows: 50 }) : { data: [] };
  const flags = [
    ...analysis.flags,
    ...reuseFlag(fp, ((cands ?? []) as { timing_fp: number[] }[]).map((r) => r.timing_fp)),
    ...proctorFlags((pe ?? []).map((r) => r.kind), sync, exam.require_hand),
  ];

  const json = JSON.stringify(events);
  const slug = slugId();
  const path = `${slug}.json.gz`;
  const { error: upErr } = await admin.storage
    .from("logs")
    .upload(path, gzipSync(json), { contentType: "application/gzip", cacheControl: "31536000", upsert: false });
  if (upErr) return { ok: false, errors: ["保存に失敗しました。もう一度押してください。"] };
  const m = analysis.metrics;
  const { error } = await admin
    .from("documents")
    .update({
      status: "published",
      title: exam.title,
      content: analysis.text,
      // 試験の答案は、主催者以外に本文を見せない
      show_content: false,
      public_slug: slug,
      published_at: new Date().toISOString(),
      total_ms: m.totalMs,
      active_ms: m.activeMs,
      away_ms: m.awayMs,
      keystrokes: m.keystrokes,
      ime_commits: m.imeCommits,
      ime_reconverts: m.imeReconverts,
      delete_count: m.deleteCount,
      paste_count: m.pasteCount,
      paste_chars: m.pasteChars,
      quote_chars: m.quoteChars,
      char_count: m.charCount,
      key_interval_cv: m.keyIntervalCv,
      flags,
      timing_fp: fp,
      log_path: path,
      log_sha256: createHash("sha256").update(json).digest("hex"),
    })
    .eq("id", doc.id)
    .eq("status", "draft");
  if (error) return { ok: false, errors: ["保存に失敗しました。もう一度押してください。"] };
  await admin
    .from("attempts")
    .update({ status: "submitted", submitted_at: new Date().toISOString(), sync_score: sync.score, sync_offset_ms: sync.offsetMs })
    .eq("id", a.id);
  return { ok: true, slug };
}
