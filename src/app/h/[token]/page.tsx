import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotConfigured } from "@/components/not-configured";
import { HandCamera } from "@/components/proctor/hand-camera";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "手元カメラ", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Hand({ params }: { params: Promise<{ token: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const { token } = await params;
  if (!/^[a-z0-9]{24}$/.test(token)) notFound();
  const admin = createAdminClient();
  const { data: a } = await admin.from("attempts").select("id, status, candidate_name").eq("hand_token", token).maybeSingle();
  if (!a || a.status === "submitted" || a.status === "expired") notFound();
  const { data: seqs } = await admin.from("media_chunks").select("seq").eq("attempt_id", a.id).eq("stream", "hand");
  const nextSeq = Math.max(0, ...(seqs ?? []).map((r) => r.seq + 1));
  return <HandCamera attemptId={a.id} token={token} candidateName={a.candidate_name} startSeq={nextSeq} />;
}
