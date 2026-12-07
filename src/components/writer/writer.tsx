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
  saved: { label: "記録を保存しました", icon: CircleCheck, cls: "text-ink-3" },
  saving: { label: "記録を保存しています", icon: LoaderCircle, cls: "text-ink-3" },
  offline: { label: "オフラインです。つながると自動で送ります", icon: CircleAlert, cls: "text-caution" },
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
    })().catch(() => setLoadError("記録を読み込めませんでした。ページを再読み込みしてください。"));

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
        setNotice("クリップボードが空です。");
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
      setNotice(`${num(Array.from(text).length)}文字を引用として貼り付けました。`);
    } catch {
      setNotice("クリップボードを読み取れませんでした。ブラウザの許可を確認してください。");
    }
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const S = STATUS[status];
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 sm:gap-4 sm:px-5">
          <Link href="/dashboard" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-ink-2 hover:text-ink" aria-label="自分の文章の一覧へ">
            <ArrowLeft size={18} aria-hidden="true" />
            <span className="hidden sm:inline">一覧</span>
          </Link>
          <span className={`flex min-w-0 flex-1 items-center gap-1.5 text-xs sm:text-sm ${S.cls}`} role="status" aria-live="polite">
            <S.icon size={15} className={status === "saving" ? "animate-spin" : ""} aria-hidden="true" />
            <span className="truncate">{ready ? S.label : "読み込んでいます"}</span>
          </span>
          <button
            type="button"
            onClick={pasteAsQuote}
            disabled={!ready}
            className="hidden h-9 items-center gap-1.5 rounded-md px-3 text-sm text-ink-2 hover:bg-ink/5 hover:text-ink disabled:opacity-50 sm:inline-flex"
            title="クリップボードの内容を「引用」として記録して貼り付けます。注意の対象になりません"
          >
            <Quote size={16} aria-hidden="true" />
            引用として貼り付け
          </button>
          <Button
            size="sm"
            disabled={!ready || chars === 0}
            onClick={() => setPublishing(true)}
          >
            公開する
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[44rem] flex-1 px-5 pb-32 pt-10 sm:pt-14">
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
            入力・変換・削除・ペーストを記録しています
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
