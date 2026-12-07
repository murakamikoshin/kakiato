import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Camera, Clock, Monitor, Smartphone } from "lucide-react";
import { joinExam } from "@/app/actions/proctor";
import { Logo } from "@/components/logo";
import { NotConfigured } from "@/components/not-configured";
import { Button } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "受験の受付", robots: { index: false } };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  consent: "名前を入れて、録画への同意にチェックしてください。",
  closed: "この試験は受付の時間外です。",
  full: "この試験の受付人数に達しました。主催者にお問い合わせください。",
  auth: "始められませんでした。もう一度お試しください。",
  join: "始められませんでした。もう一度お試しください。",
};

export default async function ExamEntry({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const { code } = await params;
  const { error } = await searchParams;
  const { data: exam } = await createAdminClient()
    .from("exams")
    .select("title, instructions, time_limit_min, require_screen, require_face, require_hand, organizations (name)")
    .eq("code", code.toUpperCase())
    .maybeSingle();
  if (!exam) notFound();
  const org = (exam.organizations as unknown as { name: string } | null)?.name ?? "";
  const needs = [
    exam.require_screen && { icon: Monitor, text: "パソコンの画面全体を録画します" },
    exam.require_face && { icon: Camera, text: "パソコンのカメラで顔を録画します" },
    exam.require_hand && { icon: Smartphone, text: "スマホで手元（キーボードと手）を録画します" },
  ].filter(Boolean) as { icon: typeof Monitor; text: string }[];

  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-5">
          <Logo />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-12">
        <p className="text-sm font-bold text-rokusho-deep">{org}</p>
        <h1 className="mt-2 text-2xl font-bold leading-snug text-ink">{exam.title}</h1>
        <p className="mt-3 flex items-center gap-2 text-ink-2">
          <Clock size={18} aria-hidden="true" />
          制限時間 {exam.time_limit_min}分（お題は録画を始めてから表示されます）
        </p>
        {exam.instructions && <p className="mt-4 whitespace-pre-wrap leading-relaxed text-ink-2">{exam.instructions}</p>}

        <section className="mt-8 rounded-xl bg-white p-6 ring-1 ring-line">
          <h2 className="font-bold text-ink">この試験では、書いている様子を録画します</h2>
          <ul className="mt-4 space-y-3">
            {needs.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-ink">
                <span className="flex size-9 items-center justify-center rounded-lg bg-rokusho-soft text-rokusho-deep">
                  <Icon size={18} aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm leading-relaxed text-ink-2">
            録画と書いた過程の記録は、主催者（{org}）だけが確認します。貼り付けはできません。用意するもの：パソコン（Chrome か Edge）とスマホ。
          </p>
        </section>

        <form action={joinExam} className="mt-8 space-y-5">
          <input type="hidden" name="code" value={code.toUpperCase()} />
          <label className="block">
            <span className="text-sm font-bold text-ink">名前</span>
            <input name="name" required maxLength={60} className="mt-1.5 h-11 w-full rounded-lg border border-line-strong bg-white px-3 outline-none focus:border-rokusho" />
          </label>
          <label className="block">
            <span className="text-sm font-bold text-ink">受験番号など（主催者から指定があれば）</span>
            <input name="ref" maxLength={60} className="mt-1.5 h-11 w-full rounded-lg border border-line-strong bg-white px-3 outline-none focus:border-rokusho" />
          </label>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="consent" required className="mt-1 size-4 accent-rokusho" />
            <span className="text-sm leading-relaxed text-ink">上の録画をすること、録画と記録を主催者が確認することに同意します。</span>
          </label>
          {error && ERRORS[error] && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{ERRORS[error]}</p>}
          <Button size="lg" type="submit" className="w-full">
            準備に進む
          </Button>
        </form>
      </main>
    </div>
  );
}
