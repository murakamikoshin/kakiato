import Link from "next/link";
import type { ReactNode } from "react";
import {
  BookOpen,
  Check,
  CircleAlert,
  ClipboardList,
  Eye,
  FileText,
  GraduationCap,
  History,
  Keyboard,
  Link2,
  Minus,
  PenLine,
  Repeat,
  Send,
} from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { ProductMock } from "./product-mock";

/**
 * トップページ。Next版とアーティファクト版で共通。
 * 「書き始める」ボタンだけは呼び出し側で作る（サーバーアクションか、クリック処理か）。
 */
export function Landing({
  cta,
  picker,
  freeNote,
}: {
  cta: (tone: "primary" | "inverse") => ReactNode;
  picker: ReactNode;
  freeNote: string;
}) {
  return (
    <>
      <Hero cta={cta("primary")} freeNote={freeNote} />
      <Problem />
      <section id="use" className="scroll-mt-16 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
          <SectionHead title="何に使いますか" lead="選ぶと、その用途に合わせた書き始めのページが開きます。" />
          <div className="mt-10">{picker}</div>
        </div>
      </section>
      <Steps />
      <WhatYouSee />
      <Honest />
      <Closing cta={cta("inverse")} freeNote={freeNote} />
    </>
  );
}

function SectionHead({ title, lead, center = false }: { title: ReactNode; lead?: ReactNode; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <h2 className="text-[1.75rem] font-bold leading-[1.4] tracking-[-0.01em] text-ink sm:text-[2.25rem]">{title}</h2>
      {lead && <p className="mt-4 leading-[1.9] text-ink-2">{lead}</p>}
    </div>
  );
}

/* ───────── 1. ファーストビュー ───────── */
function Hero({ cta, freeNote }: { cta: ReactNode; freeNote: string }) {
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-12 md:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] md:gap-12 md:pb-28 md:pt-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-rokusho-soft px-3 py-1 text-[13px] font-medium text-rokusho-deep">
            <span className="size-1.5 rounded-full bg-rokusho" aria-hidden="true" />
            {freeNote}
          </p>
          <h1 className="mt-6 text-[2rem] font-black leading-[1.3] tracking-[-0.02em] text-ink [font-feature-settings:'palt'] sm:text-[2.75rem] lg:text-[3.25rem]">
            <span className="inline-block">書いた文章に、</span>
            <span className="inline-block">AI不使用の証明書を</span>
            <span className="inline-block">つけませんか？</span>
          </h1>
          <p className="mt-6 max-w-[32rem] text-[1.0625rem] leading-[1.95] text-ink-2">
            カキアトで書くと、入力・変換・書き直しが自動で記録されます。書き終えたら証明書のURLを発行。読む人は、白紙から完成までを再生して確かめられます。
          </p>
          <div className="mt-9 grid gap-3 sm:flex sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto [&_button]:w-full sm:[&_button]:w-auto">
            {cta}
            <Link href="/demo" className={buttonClass("secondary", "lg")}>
              証明書の見本を見る
            </Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            {["登録不要で書ける", "日本語の変換まで記録", "URLを貼るだけ"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check size={16} strokeWidth={2.4} className="text-rokusho" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative">
          {/* 実物の後ろに、ずらした面を置いて奥行きを出す */}
          <div className="absolute -right-24 -top-10 bottom-10 left-10 rounded-[28px] bg-rokusho-soft md:-right-40" aria-hidden="true" />
          <div className="relative">
            <ProductMock />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── 2. よくある困りごと ───────── */
function Problem() {
  const items = [
    { icon: BookOpen, who: "小説を投稿している", text: "感想欄に「これAIでしょ」と書かれても、違うと示す方法がない。" },
    { icon: FileText, who: "記事を納品している", text: "納品先から、AIを使っていないか確認させてほしいと言われた。" },
    { icon: GraduationCap, who: "レポートを提出する", text: "自分で書いたのに、AI判定ツールに引っかかった。" },
  ];
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
        <SectionHead
          title={
            <>
              「AIで書いたでしょ」と
              <br className="sm:hidden" />
              言われたとき
            </>
          }
          lead="AI判定ツールは、人が書いた文章をAIと判定することがあります。書き上がった文章だけでは反論しにくいのが実情です。"
        />
        <ul className="mt-12 grid gap-4 md:grid-cols-3 md:gap-6">
          {items.map(({ icon: Icon, who, text }) => (
            <li key={who} className="rounded-xl bg-white p-6 ring-1 ring-line md:p-7">
              <Icon size={22} strokeWidth={1.8} className="text-ink-3" aria-hidden="true" />
              <p className="mt-4 text-sm font-medium text-ink-3">{who}</p>
              <p className="mt-2 leading-[1.85] text-ink">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────── 3. 使い方 ───────── */
function Steps() {
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
        <SectionHead title="使い方" lead="記録は書いている間に自動でとられます。" />
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          <Step n={1} icon={PenLine} title="ふだん通りに書く" body="登録なしで書き始められます。入力・変換・書き直しは裏で自動で記録されます。">
            <div className="rounded-lg bg-white p-4 font-mincho text-[15px] leading-8 text-ink ring-1 ring-line">
              朝、窓を開けると金木犀の
              <span className="border-b-2 border-rokusho">におい</span>
              <span className="ml-px inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-rokusho" />
            </div>
          </Step>
          <Step n={2} icon={Send} title="書き終えたら公開する" body="記録に問題がないかを確かめてから、証明書を発行します。本文を伏せることもできます。">
            <div className="flex items-center justify-between rounded-lg bg-white p-4 ring-1 ring-line">
              <span className="text-sm text-ink-2">本文も公開する</span>
              <span className="relative h-5 w-9 rounded-full bg-rokusho" aria-hidden="true">
                <span className="absolute right-0.5 top-0.5 size-4 rounded-full bg-white" />
              </span>
            </div>
          </Step>
          <Step n={3} icon={Link2} title="URLを渡す" body="作品のあらすじや納品メールに貼るだけ。相手は書いた過程を再生できます。">
            <div className="flex items-center gap-2 rounded-lg bg-white p-4 ring-1 ring-line">
              <Link2 size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
              <span className="truncate text-sm text-ink">kakiato.jp/c/k8m2x7</span>
              <span className="ml-auto shrink-0 rounded-md bg-rokusho-soft px-2 py-1 text-xs font-medium text-rokusho-deep">コピー</span>
            </div>
          </Step>
        </ol>
      </div>
    </section>
  );
}

function Step({
  n,
  icon: Icon,
  title,
  body,
  children,
}: {
  n: number;
  icon: typeof PenLine;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col">
      <div className="flex items-center gap-3">
        <span className="tnum flex size-8 items-center justify-center rounded-full bg-rokusho text-sm font-bold text-white">{n}</span>
        <Icon size={18} strokeWidth={1.8} className="text-ink-3" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-lg font-bold text-ink">{title}</h3>
      <p className="mt-2 text-[15px] leading-[1.85] text-ink-2">{body}</p>
      <div className="mt-5">{children}</div>
    </li>
  );
}

/* ───────── 4. 証明書でわかること ───────── */
function WhatYouSee() {
  const features = [
    { icon: Eye, title: "書いている様子を再生", body: "白紙から完成までを早送りで見られます。" },
    { icon: Repeat, title: "言葉を選び直した跡", body: "変換し直した回数や、消して書き直した量。" },
    { icon: History, title: "実際に書いていた時間", body: "休憩や離席を除いた、手を動かしていた時間。" },
    { icon: Keyboard, title: "普段の打ち方との近さ", body: "過去の自分の記録と、打つ速さや直し方を比べます。" },
  ];
  return (
    <section className="bg-white">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 md:grid-cols-2 md:gap-20 md:py-28">
        <div className="order-2 md:order-1">
          <div className="rounded-xl bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,.06),0_12px_32px_-8px_rgba(16,24,40,.16)] ring-1 ring-ink/8 sm:p-8">
            <p className="font-mincho text-lg leading-[1.9] text-ink sm:text-xl">
              白紙から2,184文字を、1時間12分かけて書いています。ペーストはありません。
            </p>
            <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
              {[
                ["実際に書いていた時間", "1時間12分"],
                ["変換して確定した回数", "1,046回"],
                ["変換し直した回数", "88回"],
                ["削除した回数", "412回"],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between py-3">
                  <dt className="text-ink-2">{k}</dt>
                  <dd className="tnum font-bold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 flex gap-3 rounded-lg bg-caution-soft p-4 text-sm leading-relaxed text-ink">
              <CircleAlert size={18} className="mt-0.5 shrink-0 text-caution" aria-hidden="true" />
              大きなペーストや自動入力があれば、ここに表示されます。
            </div>
          </div>
        </div>
        <div className="order-1 md:order-2">
          <SectionHead title="証明書に載ること" lead="証明書のページで、読む人が見られる内容です。" />
          <ul className="mt-10 grid gap-7 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            {features.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-rokusho-soft text-rokusho-deep">
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-bold text-ink">{title}</h3>
                  <p className="mt-1 text-[15px] leading-[1.8] text-ink-2">{body}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/demo" className="mt-10 inline-flex items-center gap-1.5 font-medium text-rokusho-deep underline decoration-rokusho/40 underline-offset-4 hover:decoration-rokusho">
            <ClipboardList size={18} aria-hidden="true" />
            見本の証明書を開く
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ───────── 5. 正直に ───────── */
function Honest() {
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
        <SectionHead title="記録でわかること、わからないこと" lead="証明書は、AIを使っていないことの保証ではありません。読む人が判断するための材料です。" />
        <div className="mt-12 grid gap-4 md:grid-cols-2 md:gap-6">
          <div className="rounded-xl bg-white p-6 ring-1 ring-line md:p-8">
            <h3 className="font-bold text-ink">わかること</h3>
            <ul className="mt-5 space-y-3.5">
              {["少しずつ書き進めたこと", "ペーストした箇所と、書き直した量", "キーボード以外で入った文字", "公開後に書き換えられていないこと"].map((t) => (
                <li key={t} className="flex gap-3 leading-relaxed text-ink">
                  <Check size={20} strokeWidth={2.2} className="mt-0.5 shrink-0 text-rokusho" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-white p-6 ring-1 ring-line md:p-8">
            <h3 className="font-bold text-ink-2">わからないこと</h3>
            <ul className="mt-5 space-y-3.5">
              {["AIの文章を見ながら打ち直したか", "書いたのが本人か", "記録を始める前に別の場所で書いた下書き"].map((t) => (
                <li key={t} className="flex gap-3 leading-relaxed text-ink-2">
                  <Minus size={20} strokeWidth={2.2} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── 6. 最後の呼びかけ ───────── */
function Closing({ cta, freeNote }: { cta: ReactNode; freeNote: string }) {
  return (
    <section className="bg-rokusho-ink text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-20 md:flex-row md:items-center md:justify-between md:py-24">
        <div>
          <h2 className="text-[1.75rem] font-bold leading-[1.4] tracking-[-0.01em] sm:text-[2.25rem]">登録なしで、いますぐ試せます</h2>
          <p className="mt-3 text-white/75">登録が必要なのは、証明書を公開するときだけです。{freeNote}。</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {cta}
          <Link href="/pricing" className="inline-flex h-12 items-center px-4 font-medium text-white/85 underline decoration-white/30 underline-offset-4 hover:text-white">
            料金を見る
          </Link>
        </div>
      </div>
    </section>
  );
}
