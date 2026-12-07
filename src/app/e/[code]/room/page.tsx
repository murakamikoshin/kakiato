import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NotConfigured } from "@/components/not-configured";
import { ExamRoom } from "@/components/proctor/exam-room";
import { isSupabaseConfigured } from "@/lib/env";
import type { LogEvent } from "@/lib/log/types";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "受験", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Room({ params }: { params: Promise<{ code: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const { code } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/e/${code}`);
  const admin = createAdminClient();
  const { data: exam } = await admin
    .from("exams")
    .select("id, title, require_screen, require_face, require_hand")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  if (!exam) redirect("/");
  const { data: a } = await admin
    .from("attempts")
    .select("id, status, hand_token, document_id, candidate_name")
    .eq("exam_id", exam.id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!a) redirect(`/e/${code}`);

  let slug: string | null = null;
  let serverEvents: LogEvent[] = [];
  let lastSeq = 0;
  if (a.document_id) {
    const { data: doc } = await admin.from("documents").select("public_slug, last_seq").eq("id", a.document_id).single();
    slug = doc?.public_slug ?? null;
    lastSeq = doc?.last_seq ?? 0;
    if (a.status === "writing") {
      const { data: chunks } = await admin.from("log_chunks").select("events").eq("document_id", a.document_id).order("seq");
      serverEvents = (chunks ?? []).flatMap((c) => c.events as LogEvent[]);
    }
  }
  const { data: seqs } = await admin.from("media_chunks").select("stream, seq").eq("attempt_id", a.id);
  const nextSeq = { screen: 0, face: 0, hand: 0 } as Record<string, number>;
  for (const r of seqs ?? []) nextSeq[r.stream] = Math.max(nextSeq[r.stream], r.seq + 1);

  return (
    <ExamRoom
      attemptId={a.id}
      examTitle={exam.title}
      candidateName={a.candidate_name}
      status={a.status}
      handToken={a.hand_token}
      requires={{ screen: exam.require_screen, face: exam.require_face, hand: exam.require_hand }}
      serverEvents={serverEvents}
      lastSeq={lastSeq}
      nextSeq={nextSeq as { screen: number; face: number; hand: number }}
      submittedSlug={slug && a.status === "submitted" ? slug : null}
    />
  );
}
