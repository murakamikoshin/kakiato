"use server";

import { reuseFlag, timingFingerprint } from "@/lib/log/fingerprint";
import { WRITER_NOTE_MAX } from "@/lib/log/severity";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { customAlphabet } from "nanoid";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyChunks, type ChunkRow } from "@/lib/log/analyze";
import { compareHabit, computeHabit, deviceOf, type Habit, type HabitMatch } from "@/lib/log/habit";
import type { Flag, LogEvent, Metrics } from "@/lib/log/types";
import { FREE_MONTHLY_PUBLISH_LIMIT, startOfMonthJst } from "@/lib/plans";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getUseCase } from "@/lib/usecases";

const slugId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 12);

/** 書き始める。未ログインなら匿名で始める */
export async function startWriting(formData?: FormData) {
  const supabase = await createClient();
  let { data } = await supabase.auth.getUser();
  if (!data.user) {
    const res = await supabase.auth.signInAnonymously();
    if (res.error || !res.data.user) redirect("/login?error=anon");
    data = { user: res.data.user };
  }
  const store = await cookies();
  const useCase = getUseCase((formData?.get("use") as string) ?? store.get("kaita_use")?.value)?.id ?? null;
  const { data: doc, error } = await supabase
    .from("documents")
    .insert({ user_id: data.user!.id, use_case: useCase })
    .select("id")
    .single();
  if (error || !doc) redirect("/dashboard?error=create");
  redirect(`/write/${doc.id}`);
}

export async function saveDraft(id: string, title: string, content: string) {
  const supabase = await createClient();
  await supabase.from("documents").update({ title: title.slice(0, 120), content }).eq("id", id).eq("status", "draft");
}

export type PublishPreview =
  | { ok: true; metrics: Metrics; flags: Flag[]; remaining: number | null; needsAccount: boolean; habitMatch: (HabitMatch & { device: string }) | null }
  | { ok: false; errors: string[]; needsAccount?: boolean; quota?: boolean };

async function loadForPublish(id: string) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "ログインが切れました。ページを開き直してください。" } as const;
  const admin = createAdminClient();
  const { data: doc } = await admin
    .from("documents")
    .select("id, user_id, status, created_at, deleted_at")
    .eq("id", id)
    .maybeSingle();
  if (!doc || doc.user_id !== auth.user.id || doc.deleted_at) return { error: "ドキュメントが見つかりません。" } as const;
  if (doc.status !== "draft") return { error: "このドキュメントはすでに公開しています。" } as const;
  const { data: profile } = await admin.from("profiles").select("plan, habit_opt_in").eq("id", auth.user.id).single();
  let remaining: number | null = null;
  if (profile?.plan !== "pro") {
    const { count } = await admin
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.user.id)
      .gte("published_at", startOfMonthJst().toISOString());
    remaining = Math.max(0, FREE_MONTHLY_PUBLISH_LIMIT - (count ?? 0));
  }
  const { data: chunks } = await admin
    .from("log_chunks")
    .select("seq, events, client_t_end, received_at")
    .eq("document_id", id)
    .order("seq");
  const habitOn = profile?.plan === "pro" && Boolean(profile?.habit_opt_in);
  return { user: auth.user, admin, doc, remaining, habitOn, chunks: (chunks ?? []) as ChunkRow[] } as const;
}

/** 打ち方の癖を計算し、同じ端末の過去の公開記録と比べる */
async function habitFor(
  ctx: { admin: ReturnType<typeof createAdminClient>; user: { id: string }; habitOn: boolean },
  events: LogEvent[],
  charCount: number,
) {
  const device = deviceOf(events);
  if (!ctx.habitOn || !device) return { device, habit: null as Habit | null, match: null as (HabitMatch & { device: string }) | null };
  const habit = computeHabit(events, charCount);
  if (!habit) return { device, habit, match: null };
  const { data: past } = await ctx.admin
    .from("documents")
    .select("habit")
    .eq("user_id", ctx.user.id)
    .eq("device", device)
    .not("habit", "is", null)
    .not("published_at", "is", null)
    .order("published_at", { ascending: false })
    .limit(10);
  const m = compareHabit(habit, (past ?? []).map((p) => p.habit as Habit));
  return { device, habit, match: m ? { ...m, device } : null };
}

/** 打鍵の時間の流れを、これまでに公開されたすべての証明書と照合する */
async function reuseFor(ctx: { admin: ReturnType<typeof createAdminClient> }, events: LogEvent[]) {
  const fp = timingFingerprint(events);
  if (fp.length < 20) return { fp, flags: [] as Flag[] };
  // 重なりのある候補だけをDBで絞り込む（GINインデックス）
  const { data } = await ctx.admin.rpc("timing_candidates", { fp, max_rows: 50 });
  const others = ((data ?? []) as { timing_fp: number[] }[]).map((r) => r.timing_fp);
  return { fp, flags: reuseFlag(fp, others) };
}

function habitFlag(match: HabitMatch | null): Flag[] {
  return match?.label === "違う"
    ? [{ code: "habit_mismatch", message: `この書き手の普段の打ち方（過去${match.n}件）と大きく違います。` }]
    : [];
}

/** 公開前の確認（保存はしない） */
export async function previewPublish(id: string, expected: string): Promise<PublishPreview> {
  const ctx = await loadForPublish(id);
  if ("error" in ctx) return { ok: false, errors: [ctx.error!] };
  const v = verifyChunks(ctx.chunks, expected, Date.parse(ctx.doc.created_at));
  if (!v.ok || !v.analysis) return { ok: false, errors: v.errors };
  const h = await habitFor(ctx, v.events, v.analysis.metrics.charCount);
  const r = await reuseFor(ctx, v.events);
  return {
    ok: true,
    metrics: v.analysis.metrics,
    flags: [...v.analysis.flags, ...habitFlag(h.match), ...r.flags],
    remaining: ctx.remaining,
    needsAccount: Boolean(ctx.user.is_anonymous),
    habitMatch: h.match,
  };
}

export async function publishDocument(
  id: string,
  input: { title: string; showContent: boolean; expected: string; writerNote?: string },
): Promise<{ ok: true; slug: string } | { ok: false; errors: string[]; needsAccount?: boolean; quota?: boolean }> {
  const ctx = await loadForPublish(id);
  if ("error" in ctx) return { ok: false, errors: [ctx.error!] };
  if (ctx.user.is_anonymous) return { ok: false, needsAccount: true, errors: ["公開には登録が必要です。"] };
  if (ctx.remaining === 0) {
    return { ok: false, quota: true, errors: [`今月の無料枠（${FREE_MONTHLY_PUBLISH_LIMIT}件）を使い切りました。`] };
  }

  const v = verifyChunks(ctx.chunks, input.expected, Date.parse(ctx.doc.created_at));
  if (!v.ok || !v.analysis) return { ok: false, errors: v.errors };
  const { metrics, text } = v.analysis;
  const h = await habitFor(ctx, v.events, metrics.charCount);
  const r = await reuseFor(ctx, v.events);
  const flags = [...v.analysis.flags, ...habitFlag(h.match), ...r.flags];

  const json = JSON.stringify(v.events);
  const sha256 = createHash("sha256").update(json).digest("hex");
  const slug = slugId();
  const path = `${slug}.json.gz`;
  const { error: upErr } = await ctx.admin.storage
    .from("logs")
    .upload(path, gzipSync(json), { contentType: "application/gzip", cacheControl: "31536000", upsert: false });
  if (upErr) return { ok: false, errors: ["保存に失敗しました。時間をおいてお試しください。"] };

  const { error } = await ctx.admin
    .from("documents")
    .update({
      status: "published",
      title: input.title.trim().slice(0, 120) || "無題",
      content: text,
      show_content: input.showContent,
      public_slug: slug,
      published_at: new Date().toISOString(),
      total_ms: metrics.totalMs,
      active_ms: metrics.activeMs,
      away_ms: metrics.awayMs,
      keystrokes: metrics.keystrokes,
      ime_commits: metrics.imeCommits,
      ime_reconverts: metrics.imeReconverts,
      delete_count: metrics.deleteCount,
      paste_count: metrics.pasteCount,
      paste_chars: metrics.pasteChars,
      quote_chars: metrics.quoteChars,
      char_count: metrics.charCount,
      key_interval_cv: metrics.keyIntervalCv,
      flags,
      device: h.device,
      habit: h.habit,
      habit_match: h.match,
      timing_fp: r.fp,
      writer_note: flags.length ? (input.writerNote ?? "").trim().slice(0, WRITER_NOTE_MAX) || null : null,
      log_path: path,
      log_sha256: sha256,
    })
    .eq("id", id)
    .eq("status", "draft");
  if (error) {
    await ctx.admin.storage.from("logs").remove([path]);
    return { ok: false, errors: ["公開に失敗しました。時間をおいてお試しください。"] };
  }
  await ctx.admin.from("log_chunks").delete().eq("document_id", id);
  revalidatePath("/dashboard");
  return { ok: true, slug };
}

async function ownDoc(id: string) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const admin = createAdminClient();
  const { data: doc } = await admin.from("documents").select("id, user_id, status, log_path").eq("id", id).maybeSingle();
  if (!doc || doc.user_id !== auth.user.id) return null;
  return { admin, doc };
}

/** 証明書を非公開にする（使った無料枠は戻らない） */
export async function unpublishDocument(id: string) {
  const ctx = await ownDoc(id);
  if (!ctx || ctx.doc.status !== "published") return;
  if (ctx.doc.log_path) await ctx.admin.storage.from("logs").remove([ctx.doc.log_path]);
  await ctx.admin.from("documents").update({ status: "unpublished" }).eq("id", id);
  revalidatePath("/dashboard");
}

export async function deleteDocument(id: string) {
  const ctx = await ownDoc(id);
  if (!ctx) return;
  if (ctx.doc.log_path) await ctx.admin.storage.from("logs").remove([ctx.doc.log_path]);
  await ctx.admin
    .from("documents")
    .update({ deleted_at: new Date().toISOString(), ...(ctx.doc.status === "published" ? { status: "unpublished" } : {}) })
    .eq("id", id);
  await ctx.admin.from("log_chunks").delete().eq("document_id", id);
  revalidatePath("/dashboard");
}
