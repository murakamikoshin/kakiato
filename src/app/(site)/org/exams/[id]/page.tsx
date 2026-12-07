import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { splitFlags } from "@/lib/log/severity";
import type { Flag } from "@/lib/log/types";
import { orgRole } from "@/lib/proctor/server";
import { SYNC_OK } from "@/lib/proctor/sync";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "試験", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { setup: "準備中", writing: "書いている", submitted: "提出済み", expired: "時間切れ" };

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = createAdminClient();
  const { data: exam } = await admin.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam || !(await orgRole(exam.org_id))) notFound();
  const { data: attempts } = await admin
    .from("attempts")
    .select("id, candidate_name, candidate_ref, status, submitted_at, sync_score, documents (char_count, flags)")
    .eq("exam_id", id)
    .order("created_at", { ascending: false });
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;

  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <Link href="/org" className="text-sm text-ink-3 hover:text-ink">
        試験の一覧
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-ink">{exam.title}</h1>
      <dl className="mt-6 grid gap-4 rounded-xl bg-white p-5 ring-1 ring-line sm:grid-cols-2">
        <div>
          <dt className="text-sm text-ink-3">受験者に渡すURL</dt>
          <dd className="mt-1 break-all font-bold text-ink">{`${origin}/e/${exam.code}`}</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-3">参加コード</dt>
          <dd className="tnum mt-1 text-xl font-bold tracking-widest text-ink">{exam.code}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-sm text-ink-3">お題</dt>
          <dd className="mt-1 whitespace-pre-wrap text-ink">{exam.prompt}</dd>
        </div>
      </dl>

      <h2 className="mt-10 text-lg font-bold text-ink">受験者</h2>
      <div className="mt-4 overflow-x-auto rounded-xl bg-white ring-1 ring-line">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-ink-3">
            <tr>
              <th className="px-4 py-3 font-medium">名前</th>
              <th className="px-4 py-3 font-medium">状態</th>
              <th className="px-4 py-3 font-medium">文字数</th>
              <th className="px-4 py-3 font-medium">確認してほしい点</th>
              <th className="px-4 py-3 font-medium">手の動きと打鍵</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(attempts ?? []).length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-ink-3">
                  まだ受験者がいません。
                </td>
              </tr>
            )}
            {(attempts ?? []).map((a) => {
              const doc = a.documents as unknown as { char_count: number | null; flags: Flag[] | null } | null;
              const strong = splitFlags(doc?.flags ?? []).strong.length;
              return (
                <tr key={a.id} className="hover:bg-surface">
                  <td className="px-4 py-3">
                    <Link href={`/org/attempts/${a.id}`} className="font-bold text-ink underline-offset-4 hover:underline">
                      {a.candidate_name}
                    </Link>
                    {a.candidate_ref && <span className="ml-2 text-ink-3">{a.candidate_ref}</span>}
                  </td>
                  <td className="px-4 py-3">{STATUS[a.status]}</td>
                  <td className="tnum px-4 py-3">{doc?.char_count ?? "—"}</td>
                  <td className={`px-4 py-3 ${strong ? "font-bold text-caution" : "text-ink-3"}`}>{a.status === "submitted" ? (strong ? `${strong}件` : "なし") : "—"}</td>
                  <td className={`tnum px-4 py-3 ${a.sync_score !== null && a.sync_score < SYNC_OK ? "font-bold text-danger" : ""}`}>
                    {a.sync_score === null ? "—" : a.sync_score >= SYNC_OK ? `合っている（${a.sync_score}）` : `合っていない（${a.sync_score}）`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
