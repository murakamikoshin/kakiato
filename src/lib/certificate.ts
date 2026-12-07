import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import type { CertificateData } from "@/components/certificate";
import { env, isSupabaseConfigured } from "@/lib/env";
import type { Flag } from "@/lib/log/types";

interface Row {
  title: string;
  content: string | null;
  show_content: boolean;
  use_case: string | null;
  display_name: string | null;
  total_ms: number;
  active_ms: number;
  away_ms: number;
  keystrokes: number;
  ime_commits: number;
  ime_reconverts: number;
  delete_count: number;
  paste_count: number;
  paste_chars: number;
  quote_chars: number;
  char_count: number;
  key_interval_cv: number | null;
  flags: Flag[];
  habit_match: CertificateData["habitMatch"];
  writer_note: string | null;
  sources: CertificateData["sources"];
  log_path: string;
  log_sha256: string;
  published_at: string;
  plan: string;
}

/** 公開中の証明書（ログイン不要） */
export const getCertificate = cache(async (slug: string): Promise<CertificateData | null> => {
  if (!isSupabaseConfigured || !/^[a-z0-9]{12}$/.test(slug)) return null;
  const supabase = createSupabaseClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
  const { data } = await supabase.rpc("get_certificate", { slug });
  const r = (data as Row[] | null)?.[0];
  if (!r) return null;
  const { data: pr } = await supabase.rpc("get_proctoring", { slug });
  const p = (pr as { org_name: string; exam_title: string; streams: string[]; sync_score: number | null }[] | null)?.[0];
  return {
    proctoring: p ? { orgName: p.org_name, examTitle: p.exam_title, streams: p.streams ?? [], syncScore: p.sync_score } : null,
    title: r.title,
    content: r.content,
    showContent: r.show_content,
    displayName: r.display_name,
    metrics: {
      totalMs: r.total_ms,
      activeMs: r.active_ms,
      awayMs: r.away_ms,
      keystrokes: r.keystrokes,
      imeCommits: r.ime_commits,
      imeReconverts: r.ime_reconverts,
      deleteCount: r.delete_count,
      pasteCount: r.paste_count,
      pasteChars: r.paste_chars,
      quoteChars: r.quote_chars,
      charCount: r.char_count,
      keyIntervalCv: r.key_interval_cv,
    },
    flags: r.flags ?? [],
    habitMatch: r.habit_match ?? null,
    writerNote: r.writer_note ?? null,
    sources: r.sources ?? null,
    publishedAt: r.published_at,
    sha256: r.log_sha256,
    logUrl: `${env.supabaseUrl}/storage/v1/object/public/logs/${r.log_path}`,
    watermark: r.plan !== "pro",
    cardUrl: `/c/${slug}/card.png`,
  };
});
