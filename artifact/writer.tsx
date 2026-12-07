import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, placeholder as cmPlaceholder } from "@codemirror/view";
import { ArrowLeft, Check, CircleAlert, CircleCheck, Copy, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDuration, genkoSheets, num } from "@/lib/format";
import { analyze, countChars } from "@/lib/log/analyze";
import { compareHabit, computeHabit, deviceOf, type Habit } from "@/lib/log/habit";
import { reuseFlag, timingFingerprint } from "@/lib/log/fingerprint";
import { Recorder } from "@/lib/log/recorder";
import { replayText } from "@/lib/log/replay";
import type { Flag, LogEvent } from "@/lib/log/types";
import { getUseCase } from "@/lib/usecases";
import { ARTIFACT_URL } from "./env";
import { certHash, type Cert, type Draft, type Store } from "./store";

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

type Status = "saved" | "saving" | "error";
const STATUS = {
  saved: { label: "保存済み", icon: CircleCheck, cls: "text-ink-3" },
  saving: { label: "保存中", icon: LoaderCircle, cls: "text-ink-3" },
  error: { label: "保存できませんでした（このブラウザには残っています）", icon: CircleAlert, cls: "text-caution" },
};

export function Writer({ store, draft: initial }: { store: Store; draft: Draft }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const events = useRef<LogEvent[]>([]);
  const recorder = useRef<Recorder | null>(null);
  const draft = useRef<Draft>(initial);
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  const [title, setTitle] = useState(initial.title);
  const [chars, setChars] = useState(0);
  const [status, setStatus] = useState<Status>("saved");
  const [ready, setReady] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const uc = getUseCase(initial.useCase);

  /** 記録と下書きを保存する（重ならないように1つずつ） */
  const save = async () => {
    if (saving.current) await saving.current;
    if (!dirty.current) return;
    dirty.current = false;
    setStatus("saving");
    const text = view.current?.state.doc.toString() ?? "";
    draft.current = { ...draft.current, updatedAt: Date.now(), chars: countChars(text) };
    saving.current = (async () => {
      try {
        await store.saveEvents(draft.current.id, events.current);
        await store.saveDraft(draft.current);
        setStatus(dirty.current ? "saving" : "saved");
      } catch {
        dirty.current = true;
        setStatus("error");
      }
    })();
    await saving.current;
    saving.current = null;
  };

  useEffect(() => {
    let alive = true;
    const timer = setInterval(() => void save(), 6000);
    (async () => {
      const loaded = await store.loadEvents(initial.id);
      let text = "";
      try {
        text = replayText(loaded);
        events.current = [...loaded];
      } catch {
        events.current = [];
      }
      if (!alive || !host.current) return;
      const rec = new Recorder({
        startedAt: initial.createdAt,
        lastT: events.current.length ? events.current[events.current.length - 1][0] : 0,
        onEvents: (e) => {
          events.current.push(...e);
          dirty.current = true;
        },
      });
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
            cmPlaceholder(uc?.placeholder || "思いついたことから"),
            EditorView.contentAttributes.of({ "aria-label": "本文", spellcheck: "false", autocapitalize: "off" }),
            rec.extension(),
            EditorView.updateListener.of((u) => {
              if (u.docChanged) setChars(countChars(u.state.doc.toString()));
            }),
          ],
        }),
      });
      setChars(countChars(text));
      setReady(true);
      if (!text) view.current.focus();
    })();
    const onVis = () => {
      const hidden = document.visibilityState === "hidden";
      recorder.current?.setAway(hidden);
      if (hidden) void save();
    };
    const onBlur = () => recorder.current?.setAway(true);
    const onFocus = () => recorder.current?.setAway(false);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      void save();
      view.current?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const S = STATUS[status];
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 sm:gap-4 sm:px-5">
          <a href="#mine" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-ink-2 hover:text-ink" aria-label="自分の文章の一覧へ">
            <ArrowLeft size={18} aria-hidden="true" />
            <span className="hidden sm:inline">一覧</span>
          </a>
          <span className={`flex min-w-0 flex-1 items-center gap-1.5 text-xs sm:text-sm ${S.cls}`} role="status" aria-live="polite">
            <S.icon size={15} className={status === "saving" ? "animate-spin" : ""} aria-hidden="true" />
            <span className="truncate">{ready ? S.label : "読み込み中"}</span>
          </span>
          <Button size="sm" disabled={!ready || chars === 0} onClick={() => setPublishing(true)}>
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
            draft.current = { ...draft.current, title: e.target.value };
            dirty.current = true;
          }}
          className="w-full bg-transparent font-mincho text-[1.75rem] font-semibold leading-snug text-ink outline-none placeholder:text-ink-3/70"
        />
        <div className="mt-2 h-px bg-line" />
        <div ref={host} className="mt-8" />
      </main>
      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-11 max-w-5xl items-center justify-between gap-4 px-5 text-xs text-ink-2 sm:text-sm">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-rokusho" aria-hidden="true" />
            記録中
          </span>
          <span className="tnum shrink-0">
            {num(chars)}文字<span className="hidden sm:inline">（原稿用紙{genkoSheets(chars)}枚）</span>
          </span>
        </div>
      </footer>
      {publishing && (
        <PublishPanel
          store={store}
          title={title}
          getDraft={() => draft.current}
          getText={() => view.current?.state.doc.toString() ?? ""}
          getEvents={() => events.current}
          flush={async () => {
            dirty.current = true;
            await save();
          }}
          onClose={() => setPublishing(false)}
        />
      )}
    </div>
  );
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Prepared = { cert: Omit<Cert, "pages" | "title" | "showContent" | "publishedAt">; events: LogEvent[]; text: string };
type PanelState = { kind: "checking" } | { kind: "error"; message: string } | { kind: "preview"; p: Prepared } | { kind: "done"; key: string };

function PublishPanel(props: {
  store: Store;
  title: string;
  getDraft: () => Draft;
  getText: () => string;
  getEvents: () => LogEvent[];
  flush: () => Promise<void>;
  onClose: () => void;
}) {
  const [state, setState] = useState<PanelState>({ kind: "checking" });
  const [title, setTitle] = useState(props.title);
  const [showContent, setShowContent] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      await props.flush();
      const events = [...props.getEvents()];
      const text = props.getText();
      let a;
      try {
        a = analyze(events);
      } catch {
        setState({ kind: "error", message: "記録を再生できませんでした。" });
        return;
      }
      if (a.text !== text) {
        setState({ kind: "error", message: "記録と本文が一致しません。ページを開き直してください。" });
        return;
      }
      const profile = await props.store.getProfile();
      const device = deviceOf(events);
      let habit: Habit | null = null;
      let habitMatch: Cert["habitMatch"] = null;
      const flags: Flag[] = [...a.flags];
      if (profile.habitOptIn && device) {
        habit = computeHabit(events, a.metrics.charCount);
        if (habit) {
          const past = (await props.store.myCerts())
            .map((c) => c.cert)
            .filter((c) => c.device === device && c.habit)
            .sort((x, y) => y.publishedAt.localeCompare(x.publishedAt))
            .slice(0, 10)
            .map((c) => c.habit as Habit);
          const m = compareHabit(habit, past);
          if (m) {
            habitMatch = { ...m, device };
            if (m.label === "違う") flags.push({ code: "habit_mismatch", message: `この書き手の普段の打ち方（過去${m.n}件）と大きく違います。` });
          }
        }
      }
      // 時間の流れの使い回し（このアーティファクトで公開された自分の証明書と照合）
      const timingFp = timingFingerprint(events);
      const mine = (await props.store.myCerts()).map((c) => c.cert.timingFp ?? []);
      flags.push(...reuseFlag(timingFp, mine));
      setState({
        kind: "preview",
        p: {
          events,
          text,
          cert: {
            content: text,
            displayName: profile.displayName || null,
            metrics: a.metrics,
            flags,
            sha256: await sha256(JSON.stringify(events)),
            device,
            habit,
            habitMatch,
            timingFp,
          },
        },
      });
    })();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const publish = async (p: Prepared) => {
    setBusy(true);
    try {
      const cert: Cert = {
        ...p.cert,
        title: title.trim() || "無題",
        content: showContent ? p.text : null,
        showContent,
        publishedAt: new Date().toISOString(),
        pages: 0,
      };
      const key = await props.store.publish({ ...props.getDraft(), title: cert.title }, cert, p.events);
      setState({ kind: "done", key });
    } catch {
      setState({ kind: "error", message: "公開できませんでした。時間をおいてお試しください。" });
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="pub-title" className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-xl bg-sheet shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="pub-title" className="font-mincho text-lg font-semibold">
            {state.kind === "done" ? "公開しました" : "証明書を公開する"}
          </h2>
          {state.kind !== "done" && (
            <button type="button" onClick={props.onClose} className="rounded-md p-1.5 text-ink-2 hover:bg-ink/5" aria-label="閉じる">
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
              <p className="rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{state.message}</p>
              <div className="mt-6 flex justify-end">
                <Button variant="secondary" onClick={props.onClose}>
                  閉じる
                </Button>
              </div>
            </div>
          )}
          {state.kind === "preview" && (
            <div>
              <p className="text-sm text-ink-2">公開後は本文も記録も変更できません。</p>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-line py-4 text-sm">
                {[
                  ["文字数", `${num(state.p.cert.metrics.charCount)}文字`],
                  ["実際に書いていた時間", formatDuration(state.p.cert.metrics.activeMs)],
                  ["変換して確定した回数", `${num(state.p.cert.metrics.imeCommits)}回`],
                  ["ペースト", `${state.p.cert.metrics.pasteCount}回`],
                  ...(state.p.cert.habitMatch ? [["普段の打ち方との近さ", `${state.p.cert.habitMatch.label}（${state.p.cert.habitMatch.score}）`]] : []),
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="tnum font-mincho text-lg">{v}</dd>
                  </div>
                ))}
              </dl>
              {state.p.cert.flags.length > 0 && (
                <div className="mt-4 rounded-md border border-caution/30 bg-caution-soft px-4 py-3 text-sm">
                  <p className="flex items-center gap-2 font-medium text-caution">
                    <TriangleAlert size={16} aria-hidden="true" />
                    証明書に「確認してほしい点」として出ます
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-ink">
                    {state.p.cert.flags.map((f) => (
                      <li key={f.code}>{f.message}</li>
                    ))}
                  </ul>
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
                  <input type="checkbox" checked={showContent} onChange={(e) => setShowContent(e.target.checked)} className="mt-1 h-4 w-4 accent-rokusho" />
                  <span>
                    <span className="text-sm font-medium">本文を証明書に載せる</span>
                    <span className="block text-sm text-ink-2">外すと本文を●で伏せます</span>
                  </span>
                </label>
              </div>
              {props.store.mode === "local" && (
                <p className="mt-5 rounded-md bg-ink/5 px-4 py-3 text-sm text-ink-2">
                  閲覧のみで開いているため、証明書はこのブラウザの中だけに保存されます。ほかの人には共有できません。
                </p>
              )}
              <div className="mt-6 flex justify-end">
                <Button size="lg" onClick={() => publish(state.p)} disabled={busy}>
                  {busy ? "公開中" : "公開する"}
                </Button>
              </div>
            </div>
          )}
          {state.kind === "done" && <Done store={props.store} certKey={state.key} />}
        </div>
      </div>
    </div>
  );
}

function Done({ store, certKey }: { store: Store; certKey: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${ARTIFACT_URL}${certHash(certKey)}`;
  return (
    <div className="space-y-5">
      {store.mode === "cloud" ? (
        <>
          <p className="text-ink-2">URLを渡せば、このページを共有された人が見られます。</p>
          <div className="flex gap-2">
            <input readOnly value={url} onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-md border border-line-strong bg-paper px-3 text-sm" />
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  /* コピーできない環境では入力欄から選択してもらう */
                }
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "コピーしました" : "コピー"}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-ink-2">このブラウザの中に証明書を作りました。</p>
      )}
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <a href="#mine" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-sheet px-4 text-sm font-medium">
          一覧に戻る
        </a>
        <a href={certHash(certKey)} className="inline-flex h-10 items-center rounded-md bg-rokusho px-4 text-sm font-medium text-white hover:bg-rokusho-deep">
          証明書を開く
        </a>
      </div>
    </div>
  );
}
