import { Check } from "lucide-react";
import type { Metadata } from "next";
import { startCheckout } from "@/app/actions/account";
import { startWriting } from "@/app/actions/documents";
import { Button, ButtonLink } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "料金", description: "カキアトの料金プラン。証明書の発行は月3件まで無料、Proは月480円で無制限。" };

async function currentPlan() {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.is_anonymous) return null;
  const { data: p } = await supabase.from("profiles").select("plan").eq("id", data.user.id).single();
  return (p?.plan as "free" | "pro" | undefined) ?? "free";
}

const FREE = ["書くのは無制限", "証明書は月3件まで", "再生・数字・確認してほしい点", "バッジ"];
const PRO = ["証明書が無制限", "普段の打ち方との比較を証明書に載せる", "証明書のサービス名表示なし", "いつでも解約できる"];

const ORG = [
  { name: "団体ライト", price: "月4,980円", body: "先生・小さなコンテスト。提出月100件、審査2人" },
  { name: "団体スタンダード", price: "月19,800円", body: "主催者・学校・出版社。提出月1,000件、銀行振込可" },
  { name: "選考・試験", price: "1件400円", body: "入試・採用の作文試験。制限時間つき" },
];

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const plan = await currentPlan();
  const { error } = await searchParams;
  return (
    <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
      <h1 className="font-mincho text-[2rem] font-semibold sm:text-[2.5rem]">料金</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-2">書くのは無料。証明書を月4件以上出すならPro。税込です。</p>
      {error === "billing" && (
        <p className="mt-6 rounded-md border border-caution/30 bg-caution-soft px-4 py-3 text-sm text-caution">決済を開始できませんでした。時間をおいてお試しください。</p>
      )}

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section className="border border-line bg-sheet p-7" aria-labelledby="free">
          <h2 id="free" className="font-medium">無料</h2>
          <p className="mt-2 font-mincho text-4xl font-semibold">0円</p>
          <ul className="mt-6 space-y-3 text-[0.9375rem]">
            {FREE.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check size={18} className="mt-0.5 shrink-0 text-rokusho" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <form action={startWriting} className="mt-8">
            <Button type="submit" variant="secondary" size="lg" className="w-full">
              登録せずに書き始める
            </Button>
          </form>
        </section>

        <section className="border-2 border-rokusho bg-sheet p-7" aria-labelledby="pro">
          <h2 id="pro" className="font-medium text-rokusho">Pro</h2>
          <p className="mt-2 font-mincho text-4xl font-semibold">
            480円<span className="ml-1 font-sans text-base font-normal text-ink-2">／月</span>
          </p>
          <ul className="mt-6 space-y-3 text-[0.9375rem]">
            {PRO.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check size={18} className="mt-0.5 shrink-0 text-rokusho" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            {plan === "pro" ? (
              <ButtonLink href="/settings" variant="secondary" size="lg" className="w-full">
                利用中です（プランの管理）
              </ButtonLink>
            ) : plan === "free" ? (
              <form action={startCheckout}>
                <Button type="submit" size="lg" className="w-full">
                  Proにする
                </Button>
              </form>
            ) : (
              <ButtonLink href="/login?next=/pricing" size="lg" className="w-full">
                登録してProにする
              </ButtonLink>
            )}
          </div>
        </section>
      </div>

      <section className="mt-16" aria-labelledby="org">
        <h2 id="org" className="font-mincho text-title font-semibold">
          提出してもらう側のプラン
        </h2>
        <p className="mt-2 max-w-2xl leading-relaxed text-ink-2">応募者の記録をまとめて確認するプラン。準備中です。</p>
        <div className="mt-6 border-t border-line">
          {ORG.map((o) => (
            <div key={o.name} className="grid gap-2 border-b border-line py-5 sm:grid-cols-[14rem_10rem_1fr] sm:items-baseline">
              <h3 className="font-medium">
                {o.name}
                <span className="ml-2 rounded-sm bg-ink/5 px-1.5 py-0.5 text-xs font-normal text-ink-2">準備中</span>
              </h3>
              <p className="tnum font-mincho text-lg">{o.price}</p>
              <p className="text-sm leading-relaxed text-ink-2">{o.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/for/contest" variant="secondary">
            コンテスト向けの案内
          </ButtonLink>
          <ButtonLink href="/for/exam" variant="secondary">
            選考・試験向けの案内
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
