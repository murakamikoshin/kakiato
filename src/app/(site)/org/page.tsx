import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { createExam, createOrganization } from "@/app/actions/proctor";
import { NotConfigured } from "@/components/not-configured";
import { Button } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { myOrgs } from "@/lib/proctor/server";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "立ち会いモード", robots: { index: false } };
export const dynamic = "force-dynamic";

const field = "mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 outline-none focus:border-rokusho";

export default async function OrgPage() {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const { user, orgs } = await myOrgs();
  if (!user || user.is_anonymous) redirect("/login?next=/org");

  if (!orgs.length) {
    return (
      <div className="mx-auto max-w-lg px-5 py-16">
        <h1 className="text-2xl font-bold text-ink">立ち会いモードを始める</h1>
        <p className="mt-3 leading-relaxed text-ink-2">
          試験・選考・コンテストで、受験者に画面・顔・手元の録画つきで書いてもらいます。まず、学校や会社の名前を登録してください。試験運用では、1つの試験につき10人まで受験できます。
        </p>
        <form action={createOrganization} className="mt-8 space-y-5">
          <label className="block">
            <span className="text-sm font-bold">学校・会社の名前</span>
            <input name="name" required maxLength={80} className={field} />
          </label>
          <Button size="lg" type="submit">
            登録する
          </Button>
        </form>
      </div>
    );
  }

  const org = orgs[0];
  const { data: exams } = await createAdminClient()
    .from("exams")
    .select("id, title, code, time_limit_min, created_at, attempts (count)")
    .eq("org_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <p className="text-sm font-bold text-rokusho-deep">{org.name}</p>
      <h1 className="mt-1 text-2xl font-bold text-ink">試験</h1>
      <ul className="mt-6 divide-y divide-line rounded-xl bg-white ring-1 ring-line">
        {(exams ?? []).length === 0 && <li className="px-5 py-6 text-ink-3">まだ試験がありません。下から作れます。</li>}
        {(exams ?? []).map((e) => (
          <li key={e.id}>
            <Link href={`/org/exams/${e.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-surface">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-ink">{e.title}</span>
                <span className="block text-sm text-ink-3">
                  参加コード {e.code}・{e.time_limit_min}分・受験 {(e.attempts as unknown as { count: number }[])[0]?.count ?? 0}人
                </span>
              </span>
              <ChevronRight size={18} className="text-ink-3" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-12 rounded-xl bg-white p-6 ring-1 ring-line">
        <h2 className="text-lg font-bold text-ink">試験をつくる</h2>
        <form action={createExam} className="mt-5 grid gap-5">
          <input type="hidden" name="orgId" value={org.id} />
          <label className="block">
            <span className="text-sm font-bold">試験の名前</span>
            <input name="title" required maxLength={120} placeholder="例：2027年度 総合型選抜 小論文" className={field} />
          </label>
          <label className="block">
            <span className="text-sm font-bold">お題</span>
            <span className="block text-sm text-ink-2">受験者には、録画を始めて「書き始める」を押すまで見えません。</span>
            <textarea name="prompt" required maxLength={4000} rows={4} className={field} />
          </label>
          <label className="block">
            <span className="text-sm font-bold">受験者への案内（任意）</span>
            <textarea name="instructions" maxLength={2000} rows={2} className={field} />
          </label>
          <div className="grid gap-5 sm:grid-cols-3">
            <label className="block">
              <span className="text-sm font-bold">制限時間（分）</span>
              <input name="timeLimit" type="number" min={5} max={600} defaultValue={60} required className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-bold">最低文字数（任意）</span>
              <input name="minChars" type="number" min={1} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-bold">最大文字数（任意）</span>
              <input name="maxChars" type="number" min={1} className={field} />
            </label>
          </div>
          <fieldset>
            <legend className="text-sm font-bold">録画するもの</legend>
            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
              {[
                ["requireScreen", "画面全体"],
                ["requireFace", "顔カメラ"],
                ["requireHand", "スマホの手元カメラ"],
              ].map(([n, l]) => (
                <label key={n} className="flex items-center gap-2">
                  <input type="checkbox" name={n} defaultChecked className="size-4 accent-rokusho" />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <Button size="lg" type="submit">
              試験をつくる
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
