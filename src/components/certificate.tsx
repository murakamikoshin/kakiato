import { CircleCheck, Download, ImageDown, Info, MessageSquareText, TriangleAlert } from "lucide-react";
import { splitFlags } from "@/lib/log/severity";
import { SourceList, type SourceItem } from "./source-list";
import { CompositionBar } from "./composition-bar";
import { SYNC_OK } from "@/lib/proctor/sync";
import { ShieldCheck } from "lucide-react";
import { emblem } from "@/lib/badge";
import Link from "next/link";
import type { HabitMatch } from "@/lib/log/habit";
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
  /** 過去の自分の打ち方との近さ（書き手が有効にした場合のみ） */
  habitMatch?: (HabitMatch & { device: string }) | null;
  /** 証明書カード（PNG）のURL */
  cardUrl?: string;
  /** URLの代わりに、押したときに画像を作って保存する（アーティファクト版） */
  onSaveCard?: () => void;
  /** 見出しの上に出す注記 */
  note?: string;
  /** フラグについて書き手が添えたひとこと */
  writerNote?: string | null;
  /** 書き手が挙げた参考資料と、確かめた結果 */
  sources?: SourceItem[] | null;
  /** 立ち会いモード（試験）で書かれた場合 */
  proctoring?: { orgName: string; examTitle: string; streams: string[]; syncScore: number | null } | null;
}

function summary(m: Metrics, flags: Flag[]) {
  const blank = !flags.some((f) => f.code === "pre_existing");
  const parts = [`${blank ? "白紙から" : ""}${num(m.charCount)}文字を、${formatDuration(m.activeMs)}かけて書いています。`];
  parts.push(m.pasteCount === 0 ? "ペーストはありません。" : `ペーストは${m.pasteCount}回、${num(m.pasteChars)}文字です。`);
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
  const { strong, soft } = splitFlags(data.flags);
  const citedChars = (data.sources ?? []).filter((x) => x.cited).reduce((n, x) => n + x.chars, 0);
  const quotedAt = (data.sources ?? []).filter((x) => x.cited).flatMap((x) => x.at ?? []);
  const m = data.metrics;
  const author = data.displayName || "書き手";
  return (
    <article className="mx-auto max-w-5xl px-5 pb-10 pt-10 sm:pt-14">
      <header className="grid items-start gap-8 md:grid-cols-[1fr_auto]">
        <div className="max-w-3xl">
        {data.note && <p className="mb-2 text-sm text-caution">{data.note}</p>}
        <p className="text-sm text-ink-2">
          {demo ? "証明書の見本（架空の記録）" : `${author}の執筆記録${data.publishedAt ? `　${formatDate(data.publishedAt)}公開` : ""}`}
        </p>
        <h1 className="mt-3 font-mincho text-title font-semibold sm:text-[2.25rem] sm:leading-snug">{data.title || "無題"}</h1>
        {data.proctoring && <ProctoringBadge p={data.proctoring} />}
        <p className="mt-6 font-mincho text-xl leading-[1.9] text-ink sm:text-[1.375rem]">{summary(m, data.flags)}</p>
        <div className="mt-6 max-w-xl">
          <CompositionBar logUrl={data.logUrl} events={data.events} quotedAt={quotedAt} />
        </div>
        {data.onSaveCard && (
          <button
            type="button"
            onClick={data.onSaveCard}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-sheet px-4 text-sm font-medium hover:border-ink-3"
          >
            <ImageDown size={16} aria-hidden="true" />
            証明書を画像で保存
          </button>
        )}
        {!data.onSaveCard && data.cardUrl && (
          <a
            href={data.cardUrl}
            download
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-md border border-line-strong bg-sheet px-4 text-sm font-medium hover:border-ink-3"
          >
            <ImageDown size={16} aria-hidden="true" />
            証明書を画像で保存
          </a>
        )}
        </div>
        <div
          className="hidden md:block"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: emblem(num(m.charCount), 148) }}
        />
      </header>

      <section aria-labelledby="flags" className="mt-8 max-w-3xl">
        <h2 id="flags" className="sr-only">
          確認してほしい点
        </h2>
        {strong.length === 0 ? (
          <p className="flex items-start gap-2.5 text-rokusho">
            <CircleCheck size={20} className="mt-1 shrink-0" aria-hidden="true" />
            <span>確認が必要な点はありません。</span>
          </p>
        ) : (
          <div className="rounded-md border border-caution/30 bg-caution-soft px-5 py-4">
            <p className="flex items-center gap-2 font-medium text-caution">
              <TriangleAlert size={18} aria-hidden="true" />
              確認してほしい点が{strong.length}つあります
            </p>
            <ul className="mt-2 space-y-1.5 text-[0.9375rem] text-ink">
              {strong.map((f) => (
                <li key={f.code} className="pl-6">
                  {f.message}
                  {f.at?.length ? <span className="text-ink-3">（再生バーの黄色い印）</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 pl-6 text-sm text-ink-2">
              引用や音声入力など、正当な理由で出ることもあります。
            </p>
          </div>
        )}
        {data.writerNote && (strong.length > 0 || soft.length > 0) && (
          <figure className="mt-4 flex gap-3 rounded-md border border-line bg-sheet px-5 py-4">
            <MessageSquareText size={18} className="mt-1 shrink-0 text-ink-3" aria-hidden="true" />
            <div>
              <figcaption className="text-sm text-ink-3">書き手のコメント</figcaption>
              <blockquote className="mt-1 whitespace-pre-wrap text-[0.9375rem] text-ink">{data.writerNote}</blockquote>
            </div>
          </figure>
        )}
        {data.sources?.length ? (
          <div className="mt-4 rounded-md border border-line bg-sheet px-5 py-4">
            <p className="text-sm text-ink-3">書き手が挙げた参考資料</p>
            <div className="mt-2">
              <SourceList sources={data.sources} />
            </div>
            {citedChars > 0 && (
              <p className="mt-3 text-sm text-ink-2">
                本文のうち{num(citedChars)}文字は、出典で確かめた引用です。引用は書いた文字には数えていません。
              </p>
            )}
          </div>
        ) : null}
      </section>

      <section aria-labelledby="replay" className="mt-12">
        <h2 id="replay" className="font-mincho text-xl font-semibold">
          書いている様子
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          下線は変換中、黄色はペースト。{citedChars > 0 && "緑は出典で確かめた引用。"}{!data.showContent && "本文は非公開のため●で表示。"}
        </p>
        <CertificatePlayer
          logUrl={data.logUrl}
          events={data.events}
          masked={!data.showContent}
          flags={data.flags}
          quotedAt={quotedAt}
        />
      </section>

      <section aria-labelledby="metrics" className="mt-14">
        <h2 id="metrics" className="font-mincho text-xl font-semibold">
          記録の数字
        </h2>
        <dl className="mt-4 border-b border-line">
          <Row label="書き始めから公開まで" value={formatDuration(m.totalMs)} note="別の日に続きを書いた時間も含む" />
          <Row label="実際に書いていた時間" value={formatDuration(m.activeMs)} note="2分以上の空白と離席を除く" />
          <Row label="ほかの画面を見ていた時間" value={formatDuration(m.awayMs)} note="" />
          <Row label="打鍵数" value={`${num(m.keystrokes)}回`} note="どのキーかは記録していない" />
          <Row label="変換して確定した回数" value={`${num(m.imeCommits)}回`} note="" />
          <Row label="変換し直した回数" value={`${num(m.imeReconverts)}回`} note="候補を選び直して確定した回数" />
          <Row label="削除した回数" value={`${num(m.deleteCount)}回`} note="" />
          <Row label="ペースト" value={`${m.pasteCount}回`} note={m.pasteCount ? `計${num(m.pasteChars)}文字` : ""} />
          {m.quoteChars > 0 && <Row label="引用として貼り付け" value={`${num(m.quoteChars)}文字`} note="書き手が引用と明示したもの" />}
          {data.habitMatch && (
            <Row
              label="普段の打ち方との近さ"
              value={`${data.habitMatch.label}（${data.habitMatch.score}）`}
              note={`同じ書き手の過去${data.habitMatch.n}件（${data.habitMatch.device === "mobile" ? "スマホ" : "パソコン"}）と、打つ速さや直し方を比較`}
            />
          )}
          <Row label="文字数" value={`${num(m.charCount)}文字`} note={`空白・改行を除く。原稿用紙約${genkoSheets(m.charCount)}枚`} />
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

      {soft.length > 0 && (
        <section aria-labelledby="soft" className="mt-10 max-w-3xl text-sm">
          <h2 id="soft" className="flex items-center gap-2 font-medium text-ink-2">
            <Info size={16} aria-hidden="true" />
            参考
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-ink-2">
            {soft.map((f) => (
              <li key={f.code}>{f.message}</li>
            ))}
          </ul>
          <p className="mt-2 pl-6 text-ink-3">書き方のクセで出ることがあり、これだけで不正とは言えません。</p>
        </section>
      )}

      <section aria-labelledby="verify" className="mt-14 max-w-3xl border-t border-line pt-8 text-sm text-ink-2">
        <h2 id="verify" className="font-medium text-ink">
          この記録について
        </h2>
        <p className="mt-2 leading-relaxed">
          この記録で確かめられるのは、本文がこのエディタで打たれたこと、貼り付けや自動入力があったかどうか、公開後に書き換えられていないことです。AIの文章を見ながら手で打ち直したかどうかまでは分かりません。
        </p>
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
            カキアトでつくられたページです
          </span>
          <Link href="/" className="text-rokusho underline underline-offset-4">
            自分も使ってみる
          </Link>
        </aside>
      )}
    </article>
  );
}

const STREAM_LABEL: Record<string, string> = { screen: "画面", face: "顔", hand: "手元" };

/** 立ち会いモードで書かれたことの表示 */
function ProctoringBadge({ p }: { p: NonNullable<CertificateData["proctoring"]> }) {
  const recorded = ["screen", "face", "hand"].filter((s) => p.streams.includes(s)).map((s) => STREAM_LABEL[s]);
  return (
    <div className="mt-5 flex max-w-2xl gap-3 rounded-lg border border-rokusho-rule bg-rokusho-tint px-4 py-3">
      <ShieldCheck size={22} className="mt-0.5 shrink-0 text-rokusho-deep" aria-hidden="true" />
      <div className="text-sm leading-relaxed">
        <p className="font-bold text-rokusho-deep">立ち会いあり</p>
        <p className="text-ink">
          {p.orgName}の「{p.examTitle}」として、{recorded.length ? `${recorded.join("・")}を録画しながら` : "録画しながら"}書かれました。録画は主催者だけが確認できます。
        </p>
        {p.syncScore !== null && (
          <p className="text-ink-2">
            手元カメラの手の動きと打鍵の記録：{p.syncScore >= SYNC_OK ? "合っている" : "合っていない"}（一致度 {p.syncScore}）
          </p>
        )}
      </div>
    </div>
  );
}
