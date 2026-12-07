import Link from "next/link";
import { startWriting } from "@/app/actions/documents";
import { HeroReplay } from "@/components/home/hero-replay";
import { UseCasePicker } from "@/components/home/use-case-picker";
import { Button, ButtonLink } from "@/components/ui/button";

const STEPS = [
  {
    title: "ふだん通りに書く",
    body: "登録なしで書けます。操作は自動で記録されます。",
  },
  {
    title: "書き終えたら公開する",
    body: "記録を確認して、証明書を発行します。本文を伏せることもできます。",
  },
  {
    title: "URLを渡す",
    body: "相手はログインなしで見られます。",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid min-h-[calc(100svh-7rem)] max-w-6xl content-center items-center gap-12 px-5 py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] md:gap-14 md:py-20">
          <div>
            <h1 className="font-mincho text-[2.75rem] font-semibold leading-[1.25] tracking-[0.02em] sm:text-[4rem] lg:text-[4.75rem]">
              AIを使わずに
              <br />
              書いたと、
              <br />
              証明する。
            </h1>
            <p className="mt-8 max-w-[34rem] text-[1.0625rem] leading-[1.95] text-ink-2 sm:text-lg">
              入力・変換・書き直しを記録して、白紙から完成までを再生できる証明書にします。URLを貼るだけで、読む人が確かめられます。
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <form action={startWriting}>
                <Button size="lg" type="submit">
                  登録せずに書き始める
                </Button>
              </form>
              <ButtonLink href="/demo" variant="secondary" size="lg">
                証明書の見本を見る
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-ink-3">月3件まで無料</p>
          </div>
          <div className="w-full overflow-hidden">
            <HeroReplay />
          </div>
        </div>
      </section>

      <section id="use" className="scroll-mt-16 bg-sheet/50">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-20">
          <h2 className="font-mincho text-title font-semibold">何に使いますか</h2>
          <div className="mt-8">
            <UseCasePicker />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="grid gap-12 md:grid-cols-[22rem_1fr]">
          <div>
            <h2 className="font-mincho text-title font-semibold">証明書に載ること</h2>
            <Link href="/demo" className="mt-3 inline-block text-rokusho underline underline-offset-4">
              見本の証明書を開く
            </Link>
          </div>
          <div className="border-l-2 border-rokusho-rule pl-6 sm:pl-8">
            <p className="font-mincho text-xl leading-[1.9] sm:text-[1.375rem]">
              白紙から2,184文字を、実際に手を動かした時間で1時間12分かけて書いています。ほかから貼り付けた文章はありません。
            </p>
            <dl className="mt-8 grid gap-x-10 gap-y-5 text-sm sm:grid-cols-2">
              {[
                ["書いている様子", "白紙から完成までを早送りで。"],
                ["変換し直した回数", "言葉を選び直した跡。"],
                ["実際に書いていた時間", "休憩と離席を除いた時間。"],
                ["確認してほしい点", "大きなペーストなどがあれば、その箇所を示します。"],
              ].map(([t, d]) => (
                <div key={t}>
                  <dt className="font-medium text-ink">{t}</dt>
                  <dd className="mt-1 leading-relaxed text-ink-2">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-sheet/50">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-mincho text-title font-semibold">使い方</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="tnum flex h-8 w-8 shrink-0 items-center justify-center border border-rokusho-rule bg-sheet font-mincho text-rokusho">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-medium">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="font-mincho text-title font-semibold">記録でわかること、わからないこと</h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-ink-2">AIを使っていないことの保証ではありません。</p>
        <div className="mt-8 grid gap-10 md:grid-cols-2">
          <div>
            <h3 className="font-medium text-rokusho">わかること</h3>
            <ul className="mt-3 space-y-2.5 text-[0.9375rem] leading-relaxed text-ink">
              <li>このエディタで少しずつ書かれたこと</li>
              <li>ペーストした箇所と、書き直した量</li>
              <li>キーボード以外で入った文字</li>
              <li>公開後に書き換えられていないこと</li>
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-ink-2">わからないこと</h3>
            <ul className="mt-3 space-y-2.5 text-[0.9375rem] leading-relaxed text-ink-2">
              <li>AIの文章を見ながら打ち直したか</li>
              <li>書いたのが本人か</li>
              <li>ほかで書いた下書き</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5">
        <div className="flex flex-col items-start justify-between gap-6 border border-rokusho-rule bg-sheet px-6 py-10 sm:px-10 md:flex-row md:items-center">
          <div>
            <h2 className="font-mincho text-2xl font-semibold">まず一段落、書いてみる</h2>
            <p className="mt-2 text-ink-2">登録は公開するときだけ。</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <form action={startWriting}>
              <Button size="lg" type="submit">
                登録せずに書き始める
              </Button>
            </form>
            <ButtonLink href="/pricing" variant="quiet" size="lg">
              料金を見る
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
