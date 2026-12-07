import { Check } from "lucide-react";
import type { Metadata } from "next";
import { startCheckout } from "@/app/actions/account";
import { startWriting } from "@/app/actions/documents";
import { Button, ButtonLink } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "料金", description: "書いた証の料金プラン。証明書の発行は月3件まで無料、Proは月480円で無制限。" };

async function currentPlan() {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.is_anonymous) return null;
  const { data: p } = await supabase.from("profiles").select("plan").eq("id", data.user.id).single();
  return (p?.plan as "free" | "pro" | undefined) ?? "free";
}

const FREE = ["書くのは無制限", "証明書の発行は月3件まで", "早送り再生・記録の数字・確認してほしい点", "バッジと記録のダウンロード"];
const PRO = ["証明書の発行が無制限", "証明書の下に出るサービス名の表示をなくす", "本文を伏せた証明書も無制限", "いつでも解約できます"];

const ORG = [
  { name: "団体ライト", price: "月4,980円", body: "先生や小さなコンテスト向け。提出は月100件まで、審査担当2人。" },
  { name: "団体スタンダード", price: "月19,800円", body: "コンテスト主催者・学校・出版社向け。提出は月1,000件まで、提出用リンク、銀行振込。" },
  { name: "選考・試験", price: "1件400円", body: "大学入試や採用の作文試験向け。課題文と制限時間を決めて受験者を招待。" },
];

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const plan = await currentPlan();
  const { error } = await searchParams;
  return (
    <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
      <h1 className="font-mincho text-[2rem] font-semibold sm:text-[2.5rem]">料金</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-2">書くこと自体はいつでも無料です。料金がかかるのは、証明書をたくさん発行するときだけです。価格は税込です。</p>
      {error === "billing" && (
        <p className="mt-6 rounded-md border border-caution/30 bg-caution-soft px-4 py-3 text-sm text-caution">お支払いの準備ができていません。時間をおいてもう一度お試しください。</p>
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
        <p className="mt-2 max-w-2xl leading-relaxed text-ink-2">
          コンテストや選考で、応募者に書いてもらった記録をまとめて確認するためのプランです。いま準備中です。
        </p>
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
            コンテスト向けの案内を受け取る
          </ButtonLink>
          <ButtonLink href="/for/exam" variant="secondary">
            選考・試験向けの案内を受け取る
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
