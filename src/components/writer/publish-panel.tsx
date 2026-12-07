"use client";

import { FlagPreview } from "@/components/flag-preview";
import { SourceList } from "@/components/source-list";

import { Check, Copy, ExternalLink, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { previewPublish, publishDocument, type PublishPreview } from "@/app/actions/documents";
import { formatDuration, num } from "@/lib/format";
import { Button, ButtonLink } from "@/components/ui/button";
import { AccountLink } from "./account-link";

type State =
  | { kind: "checking" }
  | { kind: "preview"; data: Extract<PublishPreview, { ok: true }> }
  | { kind: "error"; errors: string[]; quota?: boolean }
  | { kind: "done"; slug: string };

export function PublishPanel({
  docId,
  title: initialTitle,
  isAnonymous,
  getText,
  flush,
  onClose,
}: {
  docId: string;
  title: string;
  isAnonymous: boolean;
  getText: () => string;
  flush: () => Promise<boolean>;
  onClose: () => void;
}) {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [title, setTitle] = useState(initialTitle);
  const [showContent, setShowContent] = useState(true);
  const [note, setNote] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [checkingSources, setCheckingSources] = useState(false);
  const urls = () => sourceText.split(/\s+/).filter(Boolean);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDivElement>(null);

  const check = async () => {
    setState({ kind: "checking" });
    const sent = await flush();
    if (!sent) {
      setState({ kind: "error", errors: ["記録を送れていません。通信を確認してください。"] });
      return;
    }
    const res = await previewPublish(docId, getText(), urls());
    setState(res.ok ? { kind: "preview", data: res } : { kind: "error", errors: res.errors, quota: res.quota });
  };

  useEffect(() => {
    void check();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && state.kind !== "done" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recheck = async () => {
    setCheckingSources(true);
    const res = await previewPublish(docId, getText(), urls());
    setCheckingSources(false);
    if (res.ok) setState({ kind: "preview", data: res });
    else setState({ kind: "error", errors: res.errors, quota: res.quota });
  };

  const publish = () =>
    start(async () => {
      const res = await publishDocument(docId, { title, showContent, expected: getText(), writerNote: note, sources: urls() });
      if (res.ok) setState({ kind: "done", slug: res.slug });
      else setState({ kind: "error", errors: res.errors, quota: res.quota });
    });

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center sm:p-6">
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-title"
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-xl bg-sheet shadow-xl outline-none sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="publish-title" className="font-mincho text-lg font-semibold">
            {state.kind === "done" ? "公開しました" : "証明書を公開する"}
          </h2>
          {state.kind !== "done" && (
            <button type="button" onClick={onClose} className="rounded-md p-1.5 text-ink-2 hover:bg-ink/5" aria-label="閉じる">
              <X size={20} />
            </button>
          )}
        </div>

        <div className="px-6 py-6">
          {state.kind === "checking" && (
            <p className="py-10 text-center text-ink-2" role="status">
              確認中
            </p>
          )}

          {state.kind === "error" && (
            <div>
              <ul className="space-y-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
                {state.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                {state.quota ? (
                  <ButtonLink href="/pricing">Proにする（月480円）</ButtonLink>
                ) : (
                  <Button onClick={() => void check()}>もう一度確認する</Button>
                )}
                <Button variant="secondary" onClick={onClose}>
                  閉じる
                </Button>
              </div>
            </div>
          )}

          {state.kind === "preview" && (
            <Preview
              data={state.data}
              title={title}
              setTitle={setTitle}
              showContent={showContent}
              setShowContent={setShowContent}
              note={note}
              setNote={setNote}
              sourceText={sourceText}
              setSourceText={setSourceText}
              onCheckSources={recheck}
              checkingSources={checkingSources}
              isAnonymous={isAnonymous || state.data.needsAccount}
              docId={docId}
              pending={pending}
              onPublish={publish}
            />
          )}

          {state.kind === "done" && <Done slug={state.slug} />}
        </div>
      </div>
    </div>
  );
}

function Preview({
  data,
  title,
  setTitle,
  showContent,
  setShowContent,
  note,
  setNote,
  sourceText,
  setSourceText,
  onCheckSources,
  checkingSources,
  isAnonymous,
  docId,
  pending,
  onPublish,
}: {
  data: Extract<PublishPreview, { ok: true }>;
  title: string;
  setTitle: (v: string) => void;
  showContent: boolean;
  setShowContent: (v: boolean) => void;
  note: string;
  setNote: (v: string) => void;
  sourceText: string;
  setSourceText: (v: string) => void;
  onCheckSources: () => void;
  checkingSources: boolean;
  isAnonymous: boolean;
  docId: string;
  pending: boolean;
  onPublish: () => void;
}) {
  const m = data.metrics;
  return (
    <div>
      <p className="text-sm text-ink-2">公開後は本文も記録も変更できません。</p>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-line py-4 text-sm">
        {[
          ["文字数", `${num(m.charCount)}文字`],
          ["実際に書いていた時間", formatDuration(m.activeMs)],
          ["変換して確定した回数", `${num(m.imeCommits)}回`],
          ["ペースト", `${m.pasteCount}回`],
          ...(data.habitMatch ? [["普段の打ち方との近さ", `${data.habitMatch.label}（${data.habitMatch.score}）`]] : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-3">{k}</dt>
            <dd className="tnum font-mincho text-lg">{v}</dd>
          </div>
        ))}
      </dl>
      <FlagPreview flags={data.flags} note={note} onNote={setNote} />
      {(data.metrics.pasteCount > 0 || data.sources.length > 0) && (
        <div className="mt-4 text-sm">
          <label className="block">
            <span className="font-medium">参考資料のURL（任意）</span>
            <span className="block text-ink-2">
              貼り付けた文章の出典を挙げると、その中に本当にあるかを確かめます。国・自治体、大学・論文、主な報道機関、辞書、Wikipedia（書き始める前の版）で見つかれば、引用として扱います。
            </span>
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              rows={2}
              placeholder="https://… （1行に1つ、5つまで）"
              className="mt-1.5 w-full rounded-md border border-line-strong bg-sheet px-3 py-2 outline-none focus:border-rokusho"
            />
          </label>
          <Button size="sm" variant="secondary" className="mt-2" onClick={onCheckSources} disabled={checkingSources || !sourceText.trim()}>
            {checkingSources ? "確かめています" : "出典を確かめる"}
          </Button>
          {data.sources.length > 0 && (
            <div className="mt-3">
              <SourceList sources={data.sources} />
            </div>
          )}
        </div>
      )}

      <div className="mt-6 space-y-4">
        <label className="block">
          <span className="text-sm font-medium">タイトル</span>
          <input
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="無題"
            className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-sheet px-3 font-mincho outline-none focus:border-rokusho"
          />
        </label>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={showContent}
            onChange={(e) => setShowContent(e.target.checked)}
            className="mt-1 h-4 w-4 accent-rokusho"
          />
          <span>
            <span className="text-sm font-medium">本文を証明書に載せる</span>
            <span className="block text-sm text-ink-2">外すと本文を●で伏せます</span>
          </span>
        </label>
      </div>

      {data.remaining !== null && (
        <p className="mt-5 text-sm text-ink-2">
          今月の無料枠：残り{data.remaining}件
          {data.remaining === 0 && (
            <Link href="/pricing" className="ml-1 text-rokusho underline underline-offset-4">
              Proにする
            </Link>
          )}
        </p>
      )}

      {isAnonymous ? (
        <AccountLink docId={docId} />
      ) : (
        <div className="mt-6 flex justify-end">
          <Button size="lg" onClick={onPublish} disabled={pending || data.remaining === 0}>
            {pending ? "公開中" : "公開する"}
          </Button>
        </div>
      )}
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-1.5 flex gap-2">
        <input readOnly value={value} onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-md border border-line-strong bg-paper px-3 text-sm" />
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          aria-label={`${label}をコピー`}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? "コピーしました" : "コピー"}
        </Button>
      </div>
    </div>
  );
}

function Done({ slug }: { slug: string }) {
  const url = `${window.location.origin}/c/${slug}`;
  const badge = `<a href="${url}"><img src="${url}/badge.svg" alt="カキアト 執筆記録" height="30"></a>`;
  return (
    <div className="space-y-5">
      <p className="text-ink-2">URLを渡せば、ログインなしで見られます。</p>
      <CopyField label="証明書のURL" value={url} />
      <CopyField label="バッジのHTML" value={badge} />
      <a href={`/c/${slug}/card.png`} download className="inline-block text-sm text-rokusho underline underline-offset-4">
        証明書を画像で保存
      </a>
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <ButtonLink href="/dashboard" variant="secondary">
          一覧に戻る
        </ButtonLink>
        <a href={`/c/${slug}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-md bg-rokusho px-4 text-sm font-medium text-white hover:bg-rokusho-deep">
          証明書を開く
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
