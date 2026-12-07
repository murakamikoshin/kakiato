import Link from "next/link";
import { startWriting } from "@/app/actions/documents";
import { HeroReplay } from "@/components/home/hero-replay";
import { UseCasePicker } from "@/components/home/use-case-picker";
import { Button, ButtonLink } from "@/components/ui/button";

const STEPS = [
  {
    title: "ふだん通りに書く",
    body: "登録なしで書き始められます。入力・変換・削除・ペーストが、裏で自動的に記録されます。",
  },
  {
    title: "書き終えたら公開する",
    body: "公開ボタンを押すと、記録を確認して証明書を発行します。本文を見せない設定もできます。",
  },
  {
    title: "URLを渡す",
    body: "証明書はログインなしで誰でも見られます。あらすじ、納品メッセージ、提出フォームに貼るだけです。",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:grid-cols-[1fr_auto] md:gap-16 md:pt-20">
        <div className="max-w-xl">
          <h1 className="font-mincho text-[2.25rem] font-semibold leading-[1.35] tracking-[0.02em] sm:text-display">
            書いた過程ごと、
            <br />
            文章を渡す。
          </h1>
          <p className="mt-6 text-[1.0625rem] leading-[1.95] text-ink-2">
            入力・変換・書き直しをそのまま記録して、白紙から完成までを早送りで見せられる証明書をつくります。日本語の入力に合わせた、執筆記録のエディタです。
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <form action={startWriting}>
              <Button size="lg" type="submit">
                登録せずに書き始める
              </Button>
            </form>
            <ButtonLink href="/demo" variant="secondary" size="lg">
              証明書の見本を見る
            </ButtonLink>
          </div>
          <p className="mt-4 text-sm text-ink-3">証明書の発行は月3件まで無料です。</p>
        </div>
        <div className="w-full max-w-[32rem] justify-self-center overflow-hidden md:justify-self-end">
          <HeroReplay />
        </div>
      </section>

      <section id="use" className="scroll-mt-16 border-t border-line bg-sheet/50">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="font-mincho text-title font-semibold">何に使いますか</h2>
          <p className="mt-2 text-ink-2">選んだ用途に合わせて、文字数の数え方や証明書の文言を変えます。あとから変えられます。</p>
          <div className="mt-8">
            <UseCasePicker />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="grid gap-12 md:grid-cols-[22rem_1fr]">
          <div>
            <h2 className="font-mincho text-title font-semibold">証明書に載ること</h2>
            <p className="mt-3 leading-relaxed text-ink-2">
              受け取った人が一目でわかるように、まず一文で要約し、その下に再生と数字を並べます。
            </p>
            <Link href="/demo" className="mt-4 inline-block text-rokusho underline underline-offset-4">
              見本の証明書を開く
            </Link>
          </div>
          <div className="border-l-2 border-rokusho-rule pl-6 sm:pl-8">
            <p className="font-mincho text-xl leading-[1.9] sm:text-[1.375rem]">
              白紙から2,184文字を、実際に手を動かした時間で1時間12分かけて書いています。ほかから貼り付けた文章はありません。
            </p>
            <dl className="mt-8 grid gap-x-10 gap-y-5 text-sm sm:grid-cols-2">
              {[
                ["書いている様子", "白紙から完成までを早送りで再生。変換中の文字やペーストした部分も見えます。"],
                ["変換し直した回数", "日本語入力で候補を選び直した回数。言葉を選んだ跡が数字で残ります。"],
                ["実際に書いていた時間", "空白の時間や、ほかの画面を見ていた時間を除いた時間です。"],
                ["確認してほしい点", "大きなペーストや、打鍵数に合わない入力があれば、該当箇所と一緒に示します。"],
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
        <p className="mt-3 max-w-2xl leading-relaxed text-ink-2">
          この記録は、AIを使っていないことを保証するものではありません。できることとできないことを、先にお伝えします。
        </p>
        <div className="mt-8 grid gap-10 md:grid-cols-2">
          <div>
            <h3 className="font-medium text-rokusho">わかること</h3>
            <ul className="mt-3 space-y-2.5 text-[0.9375rem] leading-relaxed text-ink">
              <li>文章がこのエディタの中で、少しずつ書かれたこと</li>
              <li>どこをペーストしたか、どれだけ書き直したか</li>
              <li>キーボードや日本語入力以外の方法で入った文字があるか</li>
              <li>公開後に本文や記録が書き換えられていないこと</li>
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-ink-2">わからないこと</h3>
            <ul className="mt-3 space-y-2.5 text-[0.9375rem] leading-relaxed text-ink-2">
              <li>別の画面に出したAIの文章を見ながら、手で打ち直したかどうか</li>
              <li>書いたのが本人かどうか（本人確認はしていません）</li>
              <li>ほかのエディタで書いた下書きの内容</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5">
        <div className="flex flex-col items-start justify-between gap-6 border border-rokusho-rule bg-sheet px-6 py-10 sm:px-10 md:flex-row md:items-center">
          <div>
            <h2 className="font-mincho text-2xl font-semibold">まずは一段落、書いてみてください。</h2>
            <p className="mt-2 text-ink-2">登録は、証明書を公開するときだけで大丈夫です。</p>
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
