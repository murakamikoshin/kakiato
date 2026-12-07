import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Certificate } from "@/components/certificate";
import { getCertificate } from "@/lib/certificate";
import { PROCTOR_LABEL } from "@/lib/proctor/flags";
import { orgRole } from "@/lib/proctor/server";
import { SYNC_OK } from "@/lib/proctor/sync";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "受験の確認", robots: { index: false } };
export const dynamic = "force-dynamic";

const STREAMS = [
  ["screen", "画面"],
  ["face", "顔"],
  ["hand", "手元"],
] as const;

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();
  const { data: a } = await admin
    .from("attempts")
    .select("id, candidate_name, candidate_ref, status, started_at, submitted_at, sync_score, document_id, exam_id, exams (id, title, org_id)")
    .eq("id", id)
    .maybeSingle();
  const exam = a?.exams as unknown as { id: string; title: string; org_id: string } | null;
  if (!a || !exam || !(await orgRole(exam.org_id))) notFound();
  const { data: doc } = a.document_id
    ? await admin.from("documents").select("public_slug, content").eq("id", a.document_id).maybeSingle()
    : { data: null };
  const cert = doc?.public_slug ? await getCertificate(doc.public_slug) : null;
  const { data: events } = await admin.from("proctor_events").select("at, kind").eq("attempt_id", id).order("at");
  const { data: media } = await admin.from("media_chunks").select("stream").eq("attempt_id", id);
  const has = new Set((media ?? []).map((m) => m.stream));
  const start = a.started_at ? Date.parse(a.started_at) : null;
  const rel = (iso: string) => {
    if (!start) return "";
    const s = Math.round((Date.parse(iso) - start) / 1000);
    return s < 0 ? "書き始める前" : `${Math.floor(s / 60)}分${s % 60}秒`;
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <Link href={`/org/exams/${exam.id}`} className="text-sm text-ink-3 hover:text-ink">
        {exam.title}
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-ink">
        {a.candidate_name}
        {a.candidate_ref && <span className="ml-3 text-base font-normal text-ink-3">{a.candidate_ref}</span>}
      </h1>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-ink">録画</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {STREAMS.map(([k, label]) => (
            <figure key={k} className="overflow-hidden rounded-xl bg-white ring-1 ring-line">
              {has.has(k) ? (
                <video src={`/api/proctor/video/${a.id}/${k}`} controls preload="metadata" className="aspect-video w-full bg-ink" />
              ) : (
                <div className="flex aspect-video items-center justify-center bg-surface text-sm text-ink-3">録画なし</div>
              )}
              <figcaption className="px-4 py-2 text-sm font-bold text-ink">{label}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="rounded-xl bg-white p-5 ring-1 ring-line">
          <h2 className="font-bold text-ink">手の動きと打鍵</h2>
          <p className={`mt-2 text-2xl font-bold ${a.sync_score !== null && a.sync_score < SYNC_OK ? "text-danger" : "text-ink"}`}>
            {a.sync_score === null ? "—" : a.sync_score >= SYNC_OK ? "合っている" : "合っていない"}
            {a.sync_score !== null && <span className="ml-2 text-base font-normal text-ink-3">一致度 {a.sync_score}</span>}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            手元カメラに映った手の動きと、打鍵の記録が時間の上でそろっているかを見ています。0.3以上なら、このキーボードで本人が打っていると考えられます。
          </p>
        </div>
        <div className="rounded-xl bg-white p-5 ring-1 ring-line">
          <h2 className="font-bold text-ink">監視の記録</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {(events ?? []).filter((e) => e.kind !== "recording_started").length === 0 && <li className="text-ink-3">気になる出来事はありません。</li>}
            {(events ?? [])
              .filter((e) => e.kind !== "recording_started")
              .map((e, i) => (
                <li key={i} className="flex gap-3">
                  <span className="tnum w-24 shrink-0 text-ink-3">{rel(e.at)}</span>
                  <span className="text-ink">{PROCTOR_LABEL[e.kind as keyof typeof PROCTOR_LABEL] ?? e.kind}</span>
                </li>
              ))}
          </ul>
        </div>
      </section>

      {doc?.content && (
        <section className="mt-8 rounded-xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-bold text-ink">答案</h2>
          <p className="mt-3 whitespace-pre-wrap font-mincho leading-[2] text-ink">{doc.content}</p>
        </section>
      )}

      {cert && (
        <section className="mt-8">
          <h2 className="text-lg font-bold text-ink">書いた過程</h2>
          <div className="-mx-5">
            <Certificate data={{ ...cert, showContent: true, content: doc?.content ?? null }} />
          </div>
        </section>
      )}
    </div>
  );
}
