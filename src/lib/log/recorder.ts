import { EditorView, type ViewUpdate } from "@codemirror/view";
import type { Extension, Transaction } from "@codemirror/state";
import type { ChangeOp, LogEvent } from "./types";

/** キーの中身は見ず、「文字を入力・削除するための打鍵」かどうかだけを判定する */
export function isWritingKey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.isComposing || e.key === "Process" || e.key === "Unidentified" || e.keyCode === 229) return true;
  if (e.key.length === 1) return true;
  return ["Backspace", "Delete", "Enter", "Convert", "NonConvert", "KanaMode", "Tab"].includes(e.key);
}

function opOf(tr: Transaction, untrusted: string | null): { op: ChangeOp; kind?: string } {
  if (untrusted) return { op: "x", kind: untrusted };
  if (tr.isUserEvent("input.paste")) return { op: "p" };
  if (tr.isUserEvent("input.drop")) return { op: "o" };
  if (tr.isUserEvent("input.type.compose")) return { op: "c" };
  if (tr.isUserEvent("input")) return { op: "t" };
  if (tr.isUserEvent("delete")) return { op: "d" };
  if (tr.isUserEvent("undo") || tr.isUserEvent("redo") || tr.isUserEvent("move")) return { op: "u" };
  return { op: "x", kind: "program" };
}

export interface RecorderOptions {
  /** 記録開始の時刻（エポックミリ秒）。ドキュメントごとに固定 */
  startedAt: number;
  /** 前回までの最後の t。時刻が巻き戻らないようにする */
  lastT?: number;
  onEvents: (events: LogEvent[]) => void;
}

/**
 * CodeMirror に付けて、操作を LogEvent として書き出す。
 * 書き出したイベントの保存・送信は onEvents の受け取り側（ChunkQueue）が行う。
 */
export class Recorder {
  private startedAt: number;
  private lastT: number;
  private onEvents: (events: LogEvent[]) => void;
  private lastKeydownAt = 0;
  private untrusted: string | null = null;
  private compStart = 0;
  private compData = "";
  private compConversions = 0;
  private quoteNextPaste = false;
  private away = false;

  constructor(opts: RecorderOptions) {
    this.startedAt = opts.startedAt;
    this.lastT = opts.lastT ?? 0;
    this.onEvents = opts.onEvents;
  }

  now(): number {
    const t = Math.max(this.lastT, Math.round(performance.timeOrigin + performance.now() - this.startedAt));
    this.lastT = t;
    return t;
  }

  private emit(...events: LogEvent[]) {
    this.onEvents(events);
  }

  /** 次のペーストを「引用」として記録する */
  markNextPasteAsQuote() {
    this.quoteNextPaste = true;
  }

  setAway(away: boolean) {
    if (away === this.away) return;
    this.away = away;
    this.emit([this.now(), away ? "b" : "f"]);
  }

  /** 記録を始めたときに一度だけ呼ぶ。自動操作の兆候を残す */
  start() {
    const t = this.now();
    const mobile = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    this.emit([t, "s", mobile ? "mobile" : "pc"]);
    if (typeof navigator !== "undefined" && navigator.webdriver) this.emit([t, "a", "webdriver"]);
  }

  extension(): Extension {
    const self = this;
    return [
      // observers はキーマップなどほかの処理に関係なく必ず呼ばれる
      EditorView.domEventObservers({
        keydown(e) {
          if (isWritingKey(e)) {
            self.lastKeydownAt = performance.now();
            self.emit([self.now(), "k"]);
          }
        },
        beforeinput(e) {
          if (!e.isTrusted) {
            self.untrusted = e.inputType || "untrusted";
          } else if (e.inputType === "insertFromDictation") {
            self.untrusted = "dictation";
          } else if (
            // スマホのキーボードは keydown を出さないことがあるので、入力ごとに打鍵として数える
            (e.inputType === "insertText" || e.inputType === "insertCompositionText" || e.inputType === "deleteContentBackward") &&
            performance.now() - self.lastKeydownAt > 50
          ) {
            self.emit([self.now(), "k"]);
          }
        },
        compositionstart() {
          self.compStart = self.now();
          self.compData = "";
          self.compConversions = 0;
        },
        compositionupdate(e) {
          const data = e.data ?? "";
          // 読みを打ち足している・消しているのではなく、別の文字に置き換わったら「変換」とみなす
          if (self.compData && !(data.startsWith(self.compData) || self.compData.startsWith(data))) {
            self.compConversions++;
          }
          self.compData = data;
        },
        compositionend(e) {
          const t = self.now();
          self.emit([t, "m", e.data ?? "", Math.max(0, t - self.compStart), self.compConversions]);
        },
        copy(_e, view) {
          const len = view.state.selection.ranges.reduce((n, r) => n + (r.to - r.from), 0);
          self.emit([self.now(), "y", len]);
        },
        cut(_e, view) {
          const len = view.state.selection.ranges.reduce((n, r) => n + (r.to - r.from), 0);
          self.emit([self.now(), "z", len]);
        },
      }),
      EditorView.updateListener.of((u: ViewUpdate) => self.onUpdate(u)),
    ];
  }

  private onUpdate(u: ViewUpdate) {
    for (const tr of u.transactions) {
      if (!tr.docChanged) continue;
      const { op, kind } = opOf(tr, this.untrusted);
      this.untrusted = null;
      const quote: 0 | 1 = op === "p" && this.quoteNextPaste ? 1 : 0;
      if (op === "p") this.quoteNextPaste = false;
      const t = this.now();
      const out: LogEvent[] = [];
      tr.changes.iterChanges((fromA, toA, fromB, _toB, inserted) => {
        const text = inserted.toString();
        const del = toA - fromA;
        // fromB は「この変更より前の変更を適用済み」の座標なので、順に適用すれば再生できる
        if (!text && op !== "c") {
          if (del > 0) out.push([t, "d", fromB, del]);
          return;
        }
        switch (op) {
          case "p":
            out.push([t, "p", fromB, del, text, quote]);
            break;
          case "x":
            out.push([t, "x", fromB, del, text, kind ?? "unknown"]);
            break;
          case "d":
            out.push([t, "t", fromB, del, text]);
            break;
          default:
            out.push([t, op, fromB, del, text] as LogEvent);
        }
      });
      if (out.length) this.emit(...out);
    }
  }
}
