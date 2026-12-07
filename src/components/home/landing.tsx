import Link from "next/link";
import type { ReactNode } from "react";
import {
  BookOpen,
  ChevronDown,
  FileText,
  GraduationCap,
  Languages,
  Link2,
  Lock,
  PenLine,
  PlayCircle,
  Send,
} from "lucide-react";
import { ProductMock } from "./product-mock";

/** 「無料ではじめる」ボタン。Next版はフォーム送信、アーティファクト版はクリック処理で包む */
export type StartCta = (className: string, children: ReactNode) => ReactNode;

const pill =
  "inline-flex flex-col items-center justify-center rounded-full px-8 text-center font-bold leading-tight transition-colors";
export const startClass = `${pill} min-h-14 bg-rokusho text-white shadow-[0_2px_0_#1d4f45] hover:bg-rokusho-deep`;
const subClass = `${pill} min-h-14 border-2 border-rokusho bg-white text-rokusho-deep hover:bg-rokusho-tint`;

function TwoLine({ small, main }: { small: string; main: string }) {
  return (
    <>
      <span className="text-[11px] font-medium opacity-85">{small}</span>
      <span className="mt-0.5 text-base">{main}</span>
    </>
  );
}

function CtaPair({ cta, freeNote }: { cta: StartCta; freeNote: string }) {
  return (
    <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto [&_button]:w-full sm:[&_button]:w-auto">
      {cta(startClass, <TwoLine small={`登録不要・${freeNote}`} main="無料ではじめる" />)}
      <Link href="/demo" className={subClass}>
        <TwoLine small="記録の再生も見られる" main="証明書の見本を見る" />
      </Link>
    </div>
  );
}

export function Landing({ cta, picker, freeNote }: { cta: StartCta; picker: ReactNode; freeNote: string }) {
  return (
    <>
      <Hero cta={cta} freeNote={freeNote} />
      <section id="use" className="scroll-mt-16 bg-rokusho-tint">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <Heading title="用途から選ぶ" lead="選んだ用途に合わせて、書き始めのページが開きます。" />
          <div className="mt-10">{picker}</div>
        </div>
      </section>
      <Worries />
      <Reasons cta={cta} freeNote={freeNote} />
      <Steps />
      <Faq />
      <Closing cta={cta} freeNote={freeNote} />
    </>
  );
}

function Heading({ title, lead }: { title: ReactNode; lead?: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <h2 className="text-[1.625rem] font-bold leading-[1.5] text-ink sm:text-[2rem]">{title}</h2>
      {lead && <p className="mt-4 leading-[1.9] text-ink-2">{lead}</p>}
    </div>
  );
}

/* ───────── ファーストビュー ───────── */
function Hero({ cta, freeNote }: { cta: StartCta; freeNote: string }) {
  return (
    <section className="overflow-hidden bg-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-10 md:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] md:gap-12 md:pb-24 md:pt-16">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-rokusho/30 px-3.5 py-1 text-[13px] font-bold text-rokusho-deep">
            書いた過程を記録する執筆証明サービス
          </p>
          <h1 className="mt-6 text-[2rem] font-black leading-[1.35] tracking-[-0.01em] text-ink [font-feature-settings:'palt'] sm:text-[2.75rem] lg:text-[3.25rem]">
            <span className="inline-block">書いた文章に、</span>
            <span className="inline-block">
              <span className="bg-[linear-gradient(transparent_62%,var(--color-rokusho-soft)_62%)]">AI不使用の証明書</span>を
            </span>
            <span className="inline-block">つけませんか？</span>
          </h1>
          <p className="mt-6 max-w-[33rem] text-[1.0625rem] leading-[1.95] text-ink-2">
            カキアトで書くと、入力・変換・書き直しが自動で記録されます。書き終えたら証明書のURLを発行。読む人は、白紙から完成までを再生して確かめられます。
          </p>
          <div className="mt-9">
            <CtaPair cta={cta} freeNote={freeNote} />
          </div>
        </div>
        <div className="relative">
          <div className="absolute -right-28 -top-8 bottom-8 left-12 rounded-[40px] bg-rokusho-tint md:-right-48" aria-hidden="true" />
          <div className="relative">
            <ProductMock />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── こんなお悩み ───────── */
function Worries() {
  const items = [
    { icon: BookOpen, who: "小説を投稿している方", text: "感想欄で「AIで書いたでしょ」と言われた" },
    { icon: FileText, who: "記事を納品している方", text: "納品先から、AIを使っていないか確認したいと言われた" },
    { icon: GraduationCap, who: "レポートを提出する方", text: "自分で書いたのに、AI判定ツールに引っかかった" },
  ];
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        <Heading
          title="こんなお悩みはありませんか？"
          lead="AI判定ツールは、人が書いた文章をAIと判定することがあります。書き上がった文章だけでは、反論するのは難しいのが実情です。"
        />
        <ul className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-3">
          {items.map(({ icon: Icon, who, text }) => (
            <li key={who} className="flex flex-col items-center rounded-3xl bg-surface px-6 pb-8 pt-7 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-white text-rokusho shadow-[0_2px_8px_rgba(16,24,40,.06)]">
                <Icon size={28} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <p className="mt-5 text-sm font-bold text-rokusho-deep">{who}</p>
              <p className="mt-2 text-[1.0625rem] font-bold leading-[1.7] text-ink">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-12 text-center text-lg font-bold text-ink sm:text-xl">
          カキアトなら、<span className="text-rokusho-deep">書いた過程そのもの</span>を見せられます。
        </p>
      </div>
    </section>
  );
}

/* ───────── 3つの特長 ───────── */
function Reasons({ cta, freeNote }: { cta: StartCta; freeNote: string }) {
  return (
    <section className="bg-rokusho-tint">
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        <Heading title="カキアトの3つの特長" />
        <div className="mt-14 space-y-16 md:space-y-24">
          <Reason
            n={1}
            icon={Languages}
            title="日本語の変換まで記録"
            body="ローマ字入力から変換して確定するまでを記録します。言葉を選び直した回数も残るので、考えながら書いた跡が数字でわかります。"
            visual={
              <div className="rounded-2xl bg-white p-6 shadow-[0_8px_24px_-10px_rgba(16,24,40,.18)]">
                <p className="font-mincho text-xl leading-loose text-ink">
                  金木犀の<span className="border-b-2 border-rokusho">におい</span>
                </p>
                <ul className="mt-3 grid gap-1.5 text-sm" aria-label="変換候補">
                  {["匂い", "臭い", "におい"].map((c, i) => (
                    <li key={c} className={`rounded-lg px-3 py-1.5 ${i === 0 ? "bg-rokusho text-white" : "text-ink-2"}`}>
                      {i + 1}　{c}
                    </li>
                  ))}
                </ul>
                <dl className="mt-5 flex gap-8 border-t border-line pt-4 text-sm">
                  <div>
                    <dt className="text-ink-3">変換して確定</dt>
                    <dd className="tnum text-xl font-bold text-ink">1,046回</dd>
                  </div>
                  <div>
                    <dt className="text-ink-3">変換し直し</dt>
                    <dd className="tnum text-xl font-bold text-ink">88回</dd>
                  </div>
                </dl>
              </div>
            }
          />
          <Reason
            n={2}
            icon={PlayCircle}
            title="白紙から完成までを再生"
            body="証明書のページでは、書いている様子を早送りで再生できます。ペーストした箇所や自動入力があれば、再生バーに印がつきます。"
            flip
            visual={
              <div className="rounded-2xl bg-white p-6 shadow-[0_8px_24px_-10px_rgba(16,24,40,.18)]">
                <p className="font-mincho text-lg leading-[2] text-ink">
                  朝、窓を開けると金木犀の匂いがした。毎年この季節になると、
                  <span className="bg-caution-soft">祖母の家の庭</span>
                  <span className="ml-px inline-block h-5 w-0.5 translate-y-1 bg-rokusho" />
                </p>
                <div className="mt-6 flex items-center gap-3">
                  <PlayCircle size={28} strokeWidth={1.6} className="shrink-0 text-rokusho" aria-hidden="true" />
                  <div className="relative h-1.5 flex-1 rounded-full bg-line">
                    <div className="absolute inset-y-0 left-0 w-[62%] rounded-full bg-rokusho" />
                    <span className="absolute -top-1 left-[40%] h-3.5 w-1 rounded-full bg-caution" />
                  </div>
                  <span className="tnum text-sm text-ink-3">0:41</span>
                </div>
              </div>
            }
          />
          <Reason
            n={3}
            icon={Lock}
            title="公開後は書き換えられない"
            body="証明書を公開すると、本文も記録も変更できなくなります。URLを貼るだけで、誰でもログインなしで確認できます。"
            visual={
              <div className="rounded-2xl bg-white p-6 shadow-[0_8px_24px_-10px_rgba(16,24,40,.18)]">
                <div className="flex items-center gap-2 rounded-xl bg-surface px-4 py-3">
                  <Link2 size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
                  <span className="truncate text-sm text-ink">kakiato.jp/c/k8m2x7</span>
                  <span className="ml-auto shrink-0 rounded-full bg-rokusho px-3 py-1 text-xs font-bold text-white">コピー</span>
                </div>
                <p className="mt-4 flex items-center gap-2 text-sm text-ink-2">
                  <Lock size={16} className="text-rokusho" aria-hidden="true" />
                  2026年12月7日に公開。以降の変更はできません
                </p>
              </div>
            }
          />
        </div>
        <div className="mt-16 flex justify-center">
          <CtaPair cta={cta} freeNote={freeNote} />
        </div>
      </div>
    </section>
  );
}

function Reason({
  n,
  icon: Icon,
  title,
  body,
  visual,
  flip = false,
}: {
  n: number;
  icon: typeof Lock;
  title: string;
  body: string;
  visual: ReactNode;
  flip?: boolean;
}) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
      <div className={flip ? "md:order-2" : ""}>
        <p className="flex items-center gap-2 text-sm font-bold text-rokusho-deep">
          <Icon size={18} strokeWidth={2} aria-hidden="true" />
          特長 {n}
        </p>
        <h3 className="mt-3 text-[1.5rem] font-bold leading-[1.5] text-ink sm:text-[1.75rem]">{title}</h3>
        <p className="mt-4 leading-[1.95] text-ink-2">{body}</p>
      </div>
      <div className={`mx-auto w-full max-w-md ${flip ? "md:order-1" : ""}`}>{visual}</div>
    </div>
  );
}

/* ───────── 使い方 ───────── */
function Steps() {
  const steps = [
    { icon: PenLine, title: "ふだん通りに書く", body: "登録なしで書き始められます。記録は自動です。" },
    { icon: Send, title: "書き終えたら公開", body: "記録を確かめてから証明書を発行。本文を伏せることもできます。" },
    { icon: Link2, title: "URLを貼る", body: "あらすじや納品メールに貼るだけ。相手は再生して確かめられます。" },
  ];
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        <Heading title="使い方" lead="書いている間に、特別な操作はいりません。" />
        <ol className="mx-auto mt-12 grid max-w-5xl gap-8 md:grid-cols-3 md:gap-5">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="relative rounded-3xl border border-line px-6 pb-7 pt-9 text-center">
              <span className="tnum absolute -top-4 left-1/2 flex h-8 -translate-x-1/2 items-center rounded-full bg-rokusho px-4 text-sm font-bold text-white">
                STEP {i + 1}
              </span>
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-rokusho-tint text-rokusho">
                <Icon size={26} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-ink">{title}</h3>
              <p className="mt-2 text-[15px] leading-[1.85] text-ink-2">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ───────── よくあるご質問 ───────── */
const FAQ: [string, string][] = [
  [
    "AIを使っていないと言い切れますか？",
    "AIの文章を貼り付けたり、AIに自動で入力させたりしていないことは、記録で確かめられます。確かめられないのは、AIの文章を見ながら自分の手で打ち直した場合と、書いたのが本人かどうかです。試験や選考では、画面・顔・手元を録画する「立ち会いモード」を使うと、そこまで確かめられます。",
  ],
  ["料金はかかりますか？", "書くことと、月3件までの証明書の公開は無料です。それ以上公開する場合はProプラン（月額480円）をご利用ください。β版の間はすべて無料です。"],
  ["登録は必要ですか？", "書き始めるのに登録はいりません。証明書を公開するときに、メールアドレスで登録していただきます。"],
  ["スマホでも書けますか？", "書けます。スマホの日本語入力でも、変換や書き直しを記録します。"],
  ["本文を見せずに証明書だけ公開できますか？", "できます。公開するときに「本文も公開する」をオフにすると、記録の数字と再生だけが表示されます。"],
  ["いつも使っているサイトで書いた文章にも使えますか？", "ブラウザ拡張機能を準備中です。投稿サイトの入力欄で書いた過程も記録できるようにする予定です。"],
];

function Faq() {
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
        <Heading title="よくあるご質問" />
        <div className="mt-10 space-y-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-2xl bg-white ring-1 ring-line open:ring-rokusho/30">
              <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-5 font-bold text-ink sm:px-6 [&::-webkit-details-marker]:hidden">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rokusho text-sm text-white" aria-hidden="true">
                  Q
                </span>
                <span className="flex-1 leading-relaxed">{q}</span>
                <ChevronDown size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="flex gap-4 px-5 pb-6 sm:px-6">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rokusho-tint text-sm font-bold text-rokusho-deep" aria-hidden="true">
                  A
                </span>
                <p className="flex-1 pt-1 leading-[1.9] text-ink-2">{a}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── 最後の呼びかけ ───────── */
function Closing({ cta, freeNote }: { cta: StartCta; freeNote: string }) {
  return (
    <section className="bg-white px-5 py-16 md:py-24">
      <div className="mx-auto max-w-5xl rounded-[32px] bg-rokusho px-6 py-14 text-center text-white md:py-16">
        <h2 className="text-[1.625rem] font-bold leading-[1.5] sm:text-[2rem]">まずは一段落、書いてみませんか？</h2>
        <p className="mt-3 text-white/85">登録が必要なのは、証明書を公開するときだけです。</p>
        <div className="mt-9 flex justify-center [&>*]:w-full sm:[&>*]:w-auto [&_button]:w-full sm:[&_button]:w-auto">
          {cta(
            `${pill} min-h-14 bg-white text-rokusho-deep shadow-[0_2px_0_rgba(0,0,0,.15)] hover:bg-rokusho-tint sm:min-w-80`,
            <TwoLine small={`登録不要・${freeNote}`} main="無料ではじめる" />,
          )}
        </div>
      </div>
    </section>
  );
}
