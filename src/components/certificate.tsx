import { CircleCheck, Download, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { Flag, Metrics } from "@/lib/log/types";
import { formatDate, formatDuration, genkoSheets, num } from "@/lib/format";
import { CertificatePlayer } from "./certificate-player";
import { LogoMark } from "./logo";
import type { LogEvent } from "@/lib/log/types";

export interface CertificateData {
  title: string;
  content: string | null;
  showContent: boolean;
  displayName: string | null;
  metrics: Metrics;
  flags: Flag[];
  publishedAt: string | null;
  sha256: string | null;
  /** 公開ログのURL（gzip）。デモではイベントを直接渡す */
  logUrl?: string;
  events?: LogEvent[];
  watermark: boolean;
}

function summary(m: Metrics) {
  const parts = [`白紙から${num(m.charCount)}文字を、実際に手を動かした時間で${formatDuration(m.activeMs)}かけて書いています。`];
  parts.push(m.pasteCount === 0 ? "ほかから貼り付けた文章はありません。" : `ペーストは${m.pasteCount}回、合わせて${num(m.pasteChars)}文字です。`);
  return parts.join("");
}

function Row({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-line py-4 sm:grid-cols-[14rem_10rem_1fr]">
      <dt className="text-ink">{label}</dt>
      <dd className="tnum text-right font-mincho text-lg text-ink sm:text-left">{value}</dd>
      <dd className="col-span-2 text-sm leading-relaxed text-ink-3 sm:col-span-1">{note}</dd>
    </div>
  );
}

export function Certificate({ data, demo = false }: { data: CertificateData; demo?: boolean }) {
  const m = data.metrics;
  const author = data.displayName || "書き手";
  return (
    <article className="mx-auto max-w-5xl px-5 pb-10 pt-10 sm:pt-14">
      <header className="max-w-3xl">
        <p className="text-sm text-ink-2">
          {demo ? "証明書の見本です。内容は架空の記録です。" : `${author}が書いた文章の執筆記録です。${data.publishedAt ? `${formatDate(data.publishedAt)}に公開。` : ""}`}
        </p>
        <h1 className="mt-3 font-mincho text-title font-semibold sm:text-[2.25rem] sm:leading-snug">{data.title || "無題"}</h1>
        <p className="mt-6 font-mincho text-xl leading-[1.9] text-ink sm:text-[1.375rem]">{summary(m)}</p>
      </header>

      <section aria-labelledby="flags" className="mt-8 max-w-3xl">
        <h2 id="flags" className="sr-only">
          確認してほしい点
        </h2>
        {data.flags.length === 0 ? (
          <p className="flex items-start gap-2.5 text-rokusho">
            <CircleCheck size={20} className="mt-1 shrink-0" aria-hidden="true" />
            <span>記録の中に、確認が必要な点は見つかりませんでした。</span>
          </p>
        ) : (
          <div className="rounded-md border border-caution/30 bg-caution-soft px-5 py-4">
            <p className="flex items-center gap-2 font-medium text-caution">
              <TriangleAlert size={18} aria-hidden="true" />
              確認してほしい点が{data.flags.length}つあります
            </p>
            <ul className="mt-2 space-y-1.5 text-[0.9375rem] text-ink">
              {data.flags.map((f) => (
                <li key={f.code} className="pl-6">
                  {f.message}
                  {f.at?.length ? <span className="text-ink-3">（再生バーの黄色い印の位置）</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 pl-6 text-sm text-ink-2">
              これらは不正があったことを意味するものではありません。引用や音声入力など、正当な理由で起きることもあります。
            </p>
          </div>
        )}
      </section>

      <section aria-labelledby="replay" className="mt-12">
        <h2 id="replay" className="font-mincho text-xl font-semibold">
          書いている様子
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          記録をもとに、白紙から公開時の本文までを再生します。下線は変換中の文字、黄色はペーストされた文字です。
          {!data.showContent && "本文は公開されていないため、文字を●で表示しています。"}
        </p>
        <CertificatePlayer
          logUrl={data.logUrl}
          events={data.events}
          masked={!data.showContent}
          flags={data.flags}
        />
      </section>

      <section aria-labelledby="metrics" className="mt-14">
        <h2 id="metrics" className="font-mincho text-xl font-semibold">
          記録の数字
        </h2>
        <dl className="mt-4 border-b border-line">
          <Row label="書き始めから公開まで" value={formatDuration(m.totalMs)} note="途中で閉じて別の日に続きを書いた時間も含みます。" />
          <Row label="実際に書いていた時間" value={formatDuration(m.activeMs)} note="2分以上の空白と、ほかの画面を見ていた時間を除いた時間です。" />
          <Row label="ほかの画面を見ていた時間" value={formatDuration(m.awayMs)} note="エディタのタブから離れていた時間の合計です。" />
          <Row label="打鍵数" value={`${num(m.keystrokes)}回`} note="文字の入力や削除のためにキーを押した回数です。どのキーかは記録していません。" />
          <Row label="変換して確定した回数" value={`${num(m.imeCommits)}回`} note="日本語入力（IME）で文字を確定した回数です。" />
          <Row label="変換し直した回数" value={`${num(m.imeReconverts)}回`} note="候補を選び直してから確定した回数です。言葉を選んだ跡になります。" />
          <Row label="削除した回数" value={`${num(m.deleteCount)}回`} note="書いた文字を消した回数です。" />
          <Row
            label="ペースト"
            value={`${m.pasteCount}回`}
            note={m.pasteCount ? `合わせて${num(m.pasteChars)}文字です。` : "ほかから貼り付けた文章はありません。"}
          />
          {m.quoteChars > 0 && (
            <Row label="引用として貼り付けた文字数" value={`${num(m.quoteChars)}文字`} note="書き手が「引用」と明示して貼り付けた文字数です。" />
          )}
          <Row label="文字数" value={`${num(m.charCount)}文字`} note={`空白と改行を除いた文字数です。原稿用紙で約${genkoSheets(m.charCount)}枚分です。`} />
        </dl>
      </section>

      {data.showContent && data.content && (
        <section aria-labelledby="body" className="mt-14">
          <h2 id="body" className="font-mincho text-xl font-semibold">
            本文
          </h2>
          <div className="mt-4 max-w-[40rem] whitespace-pre-wrap font-mincho text-[1.0625rem] leading-[2.1]">{data.content}</div>
        </section>
      )}

      <section aria-labelledby="verify" className="mt-14 max-w-3xl border-t border-line pt-8 text-sm text-ink-2">
        <h2 id="verify" className="font-medium text-ink">
          この記録について
        </h2>
        <p className="mt-2 leading-relaxed">
          この証明書は、書いた過程を示す記録です。AIを使っていないことを保証するものではありません。AIの出力を見ながら手で打ち直した場合などは、記録から区別できないことがあります。
        </p>
        <p className="mt-2 leading-relaxed">公開後は、本文も記録も変更できません。</p>
        {data.sha256 && (
          <div className="mt-4 space-y-2">
            <p>
              記録のSHA-256：<code className="break-all text-ink">{data.sha256}</code>
            </p>
            {data.logUrl && (
              <a href={data.logUrl} className="inline-flex items-center gap-1.5 text-rokusho underline underline-offset-4" download>
                <Download size={16} aria-hidden="true" />
                記録をダウンロード（gzip形式のJSON）
              </a>
            )}
          </div>
        )}
      </section>

      {data.watermark && (
        <aside className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-ink-2">
          <span className="flex items-center gap-2">
            <LogoMark size={20} />
            このページは「書いた証」でつくられました。
          </span>
          <Link href="/" className="text-rokusho underline underline-offset-4">
            自分の文章にも記録を残す
          </Link>
        </aside>
      )}
    </article>
  );
}
