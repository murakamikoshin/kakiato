import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NotConfigured } from "@/components/not-configured";
import { Writer } from "@/components/writer/writer";
import { isSupabaseConfigured } from "@/lib/env";
import type { LogEvent } from "@/lib/log/types";
import { createClient } from "@/lib/supabase/server";
import { getUseCase } from "@/lib/usecases";

export const metadata: Metadata = { title: "書く", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WritePage({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const { id } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=/write/${id}`);

  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, status, public_slug, last_seq, created_at, use_case, deleted_at")
    .eq("id", id)
    .maybeSingle();
  if (!doc || doc.deleted_at) notFound();
  if (doc.status === "published" && doc.public_slug) redirect(`/c/${doc.public_slug}`);
  if (doc.status !== "draft") redirect("/dashboard");

  const { data: chunks } = await supabase.from("log_chunks").select("seq, events").eq("document_id", id).order("seq");
  const events = (chunks ?? []).flatMap((c) => c.events as LogEvent[]);
  const uc = getUseCase(doc.use_case);

  return (
    <Writer
      docId={doc.id}
      initialTitle={doc.title}
      serverEvents={events}
      lastSeq={doc.last_seq}
      createdAt={doc.created_at}
      serverNow={Date.now()}
      placeholder={uc?.placeholder || "思いついたことから"}
      showSheets={doc.use_case === "essay" || doc.use_case === "novel"}
      isAnonymous={Boolean(auth.user.is_anonymous)}
    />
  );
}
