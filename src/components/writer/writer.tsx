"use client";

import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, placeholder as cmPlaceholder } from "@codemirror/view";
import { ArrowLeft, CircleAlert, CircleCheck, LoaderCircle, Quote } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveDraft } from "@/app/actions/documents";
import { countChars } from "@/lib/log/analyze";
import { ChunkQueue, loadPending, type SyncStatus } from "@/lib/log/queue";
import { Recorder } from "@/lib/log/recorder";
import { replayText } from "@/lib/log/replay";
import type { LogEvent } from "@/lib/log/types";
import { genkoSheets, num } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PublishPanel } from "./publish-panel";

export interface WriterProps {
  docId: string;
  initialTitle: string;
  serverEvents: LogEvent[];
  lastSeq: number;
  createdAt: string;
  serverNow: number;
  placeholder: string;
  showSheets: boolean;
  isAnonymous: boolean;
  /** 立ち会いモード（試験）。お題・締め切り・提出を出し、一覧への戻りと公開をなくす */
  exam?: {
    prompt: string;
    deadline: number;
    minChars?: number | null;
    maxChars?: number | null;
    onSubmit: (text: string) => Promise<void>;
  };
}

/** CodeMirror の見た目（基本テーマより優先させるため JS 側で定義する） */
const editorTheme = EditorView.theme({
  "&": { backgroundColor: "transparent", color: "var(--color-ink)", fontSize: "1.0625rem" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mincho)", lineHeight: "2.05", overflow: "visible" },
  ".cm-content": { padding: "0", minHeight: "55vh", caretColor: "var(--color-rokusho)" },
  ".cm-line": { padding: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--color-rokusho)", borderLeftWidth: "2px" },
  ".cm-placeholder": { color: "var(--color-ink-3)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": {
    backgroundColor: "var(--color-rokusho-soft)",
  },
});

const STATUS: Record<SyncStatus, { label: string; icon: typeof CircleCheck; cls: string }> = {
  saved: { label: "保存済み", icon: CircleCheck, cls: "text-ink-3" },
  saving: { label: "保存中", icon: LoaderCircle, cls: "text-ink-3" },
  offline: { label: "オフライン（つながったら送信）", icon: CircleAlert, cls: "text-caution" },
};

export function Writer(props: WriterProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const queue = useRef<ChunkQueue | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const titleRef = useRef(props.initialTitle);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [title, setTitle] = useState(props.initialTitle);
  const [chars, setChars] = useState(0);
  const [status, setStatus] = useState<SyncStatus>("saved");
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // サーバーで描くときと時刻がずれないよう、締め切りから始める（すぐに今の時刻に更新される）
  const [now, setNow] = useState(() => props.exam?.deadline ?? 0);
  const [submitting, setSubmitting] = useState(false);
  const submitted = useRef(false);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const content = view.current?.state.doc.toString() ?? "";
      saveDraft(props.docId, titleRef.current, content).catch(() => {
        /* 本文の保存は一覧表示用。記録は別に送っているので失敗しても続ける */
      });
    }, 1500);
  }, [props.docId]);

  useEffect(() => {
    let destroyed = false;
    (async () => {
      // サーバーにある記録と、まだ送れていない手元の記録を合わせて復元する
      const pending = (await loadPending(props.docId)).filter((c) => c.seq > props.lastSeq);
      let events = [...props.serverEvents, ...pending.flatMap((c) => c.events)];
      let text: string;
      try {
        text = replayText(events);
      } catch {
        events = props.serverEvents;
        text = replayText(events);
        pending.length = 0;
      }
      if (destroyed || !host.current) return;

      const q = new ChunkQueue(props.docId, {
        nextSeq: Math.max(props.lastSeq, ...pending.map((c) => c.seq)) + 1,
        pending,
        onStatus: setStatus,
      });
      // サーバーの時計に合わせる（記録の時刻はドキュメント作成時からのミリ秒）
      const offset = Date.now() - props.serverNow;
      const rec = new Recorder({
        startedAt: Date.parse(props.createdAt) + offset,
        lastT: events.length ? events[events.length - 1][0] : 0,
        onEvents: (e) => q.push(e),
      });
      queue.current = q;
      recorder.current = rec;
      rec.start();

      view.current = new EditorView({
        parent: host.current,
        state: EditorState.create({
          doc: text,
          extensions: [
            history(),
            keymap.of([...defaultKeymap, ...historyKeymap]),
            EditorView.lineWrapping,
            editorTheme,
            cmPlaceholder(props.placeholder),
            EditorView.contentAttributes.of({ "aria-label": "本文", spellcheck: "false", autocapitalize: "off" }),
            rec.extension(),
            ...(props.exam
              ? [
                  EditorView.domEventHandlers({
                    paste: (e) => {
                      e.preventDefault();
                      setNotice("この試験では貼り付けはできません");
                      return true;
                    },
                    drop: (e) => {
                      e.preventDefault();
                      return true;
                    },
                  }),
                ]
              : []),
            EditorView.updateListener.of((u) => {
              if (!u.docChanged) return;
              setChars(countChars(u.state.doc.toString()));
              scheduleSave();
            }),
          ],
        }),
      });
      setChars(countChars(text));
      setReady(true);
      if (!text) view.current.focus();
    })().catch(() => setLoadError("読み込めませんでした。再読み込みしてください。"));

    const onVisibility = () => {
      const hidden = document.visibilityState === "hidden";
      recorder.current?.setAway(hidden);
      if (hidden) queue.current?.beacon();
    };
    const onBlur = () => recorder.current?.setAway(true);
    const onFocus = () => recorder.current?.setAway(false);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      queue.current?.beacon();
      if (queue.current?.dirty) e.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      destroyed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", onBeforeUnload);
      queue.current?.beacon();
      view.current?.destroy();
      view.current = null;
    };
    // 初回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pasteAsQuote = async () => {
    const v = view.current;
    const rec = recorder.current;
    if (!v || !rec) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        setNotice("クリップボードが空です");
        return;
      }
      rec.markNextPasteAsQuote();
      const { from, to } = v.state.selection.main;
      v.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
        userEvent: "input.paste",
        scrollIntoView: true,
      });
      v.focus();
      setNotice(`${num(Array.from(text).length)}文字を引用として貼り付けました`);
    } catch {
      setNotice("クリップボードを読めません。ブラウザの許可を確認してください");
    }
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const submitExam = useCallback(async () => {
    if (!props.exam || submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    await (queue.current?.flush() ?? Promise.resolve(true));
    try {
      await props.exam.onSubmit(view.current?.state.doc.toString() ?? "");
    } catch {
      submitted.current = false;
      setSubmitting(false);
      setNotice("提出できませんでした。通信を確認して、もう一度押してください");
    }
  }, [props.exam]);

  useEffect(() => {
    if (!props.exam) return;
    setNow(Date.now());
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      // 締め切りになったら自動で提出する
      if (t >= props.exam!.deadline) void submitExam();
    }, 1000);
    return () => clearInterval(id);
  }, [props.exam, submitExam]);

  const left = props.exam ? Math.max(0, props.exam.deadline - now) : 0;
  const leftLabel = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
  const S = STATUS[status];
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 sm:gap-4 sm:px-5">
          {props.exam ? (
            <span
              className={`tnum inline-flex h-9 items-center rounded-md px-2.5 text-sm font-bold ${left < 5 * 60_000 ? "bg-danger-soft text-danger" : "bg-rokusho-soft text-rokusho-deep"}`}
              role="timer"
              aria-label={`残り${leftLabel}`}
            >
              残り {leftLabel}
            </span>
          ) : (
            <Link href="/dashboard" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-ink-2 hover:text-ink" aria-label="自分の文章の一覧へ">
              <ArrowLeft size={18} aria-hidden="true" />
              <span className="hidden sm:inline">一覧</span>
            </Link>
          )}
          <span className={`flex min-w-0 flex-1 items-center gap-1.5 text-xs sm:text-sm ${S.cls}`} role="status" aria-live="polite">
            <S.icon size={15} className={status === "saving" ? "animate-spin" : ""} aria-hidden="true" />
            <span className="truncate">{ready ? S.label : "読み込み中"}</span>
          </span>
          {!props.exam && (
          <button
            type="button"
            onClick={pasteAsQuote}
            disabled={!ready}
            className="hidden h-9 items-center gap-1.5 rounded-md px-3 text-sm text-ink-2 hover:bg-ink/5 hover:text-ink disabled:opacity-50 sm:inline-flex"
            title="引用として記録され、注意の対象になりません"
          >
            <Quote size={16} aria-hidden="true" />
            引用として貼り付け
          </button>
          )}
          {props.exam ? (
            <Button
              size="sm"
              disabled={!ready || chars === 0 || submitting}
              onClick={() => {
                if (confirm("提出すると、書き直せません。提出しますか？")) void submitExam();
              }}
            >
              {submitting ? "提出しています" : "提出する"}
            </Button>
          ) : (
            <Button size="sm" disabled={!ready || chars === 0} onClick={() => setPublishing(true)}>
              公開する
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[44rem] flex-1 px-5 pb-32 pt-10 sm:pt-14">
        {props.exam && (
          <section aria-label="お題" className="mb-8 rounded-lg border border-rokusho-rule bg-sheet px-5 py-4">
            <p className="text-sm font-bold text-rokusho-deep">お題</p>
            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-ink">{props.exam.prompt}</p>
            {(props.exam.minChars || props.exam.maxChars) && (
              <p className="mt-2 text-sm text-ink-2">
                {props.exam.minChars ? `${num(props.exam.minChars)}文字以上` : ""}
                {props.exam.minChars && props.exam.maxChars ? "、" : ""}
                {props.exam.maxChars ? `${num(props.exam.maxChars)}文字以内` : ""}
              </p>
            )}
          </section>
        )}
        <label htmlFor="doc-title" className="sr-only">
          タイトル
        </label>
        <input
          id="doc-title"
          value={title}
          maxLength={120}
          placeholder="タイトル"
          onChange={(e) => {
            setTitle(e.target.value);
            titleRef.current = e.target.value;
            scheduleSave();
          }}
          className="w-full bg-transparent font-mincho text-[1.75rem] font-semibold leading-snug text-ink outline-none placeholder:text-ink-3/70"
        />
        <div className="mt-2 h-px bg-line" />
        {loadError ? (
          <p className="mt-8 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{loadError}</p>
        ) : (
          <div ref={host} className="kaita-editor mt-8" />
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-11 max-w-5xl items-center justify-between gap-4 px-5 text-xs text-ink-2 sm:text-sm">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-rokusho" aria-hidden="true" />
            {props.exam ? "記録・録画中" : "記録中"}
          </span>
          <span className="tnum shrink-0">
            {num(chars)}文字{props.showSheets && <span className="hidden sm:inline">（原稿用紙{genkoSheets(chars)}枚）</span>}
          </span>
        </div>
      </footer>

      {notice && (
        <div className="fixed inset-x-0 bottom-16 z-30 flex justify-center px-4" role="status">
          <p className="rounded-md bg-ink px-4 py-2.5 text-sm text-white shadow-lg">{notice}</p>
        </div>
      )}

      {publishing && (
        <PublishPanel
          docId={props.docId}
          title={title}
          isAnonymous={props.isAnonymous}
          getText={() => view.current?.state.doc.toString() ?? ""}
          flush={() => queue.current?.flush() ?? Promise.resolve(true)}
          onClose={() => setPublishing(false)}
        />
      )}
    </div>
  );
}
