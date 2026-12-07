import { isWritingKey } from "./recorder";
import type { ChangeOp, LogEvent } from "./types";

/**
 * ふつうの入力欄（textarea・contenteditable）の記録。
 * 入力のたびに「前の文字列との差分」を取るので、どのサイトのエディタでも同じ形のログになる。
 */
export type Field = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

export function readField(el: Field): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el.value;
  return el.innerText.replace(/\n$/, "");
}

/** 共通の前後を除いた差分（from・削除数・挿入文字列） */
export function diff(a: string, b: string): { from: number; del: number; ins: string } | null {
  if (a === b) return null;
  let start = 0;
  const max = Math.min(a.length, b.length);
  while (start < max && a.charCodeAt(start) === b.charCodeAt(start)) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a.charCodeAt(endA - 1) === b.charCodeAt(endB - 1)) {
    endA--;
    endB--;
  }
  return { from: start, del: endA - start, ins: b.slice(start, endB) };
}

function opFor(inputType: string | null, trusted: boolean): { op: ChangeOp; kind?: string } {
  if (!trusted) return { op: "x", kind: inputType || "untrusted" };
  switch (inputType) {
    case "insertFromPaste":
    case "insertFromPasteAsQuotation":
      return { op: "p" };
    case "insertFromDrop":
      return { op: "o" };
    case "insertCompositionText":
      return { op: "c" };
    case "historyUndo":
    case "historyRedo":
      return { op: "u" };
    case "insertFromDictation":
      return { op: "x", kind: "dictation" };
    case null:
    case "":
      return { op: "x", kind: "program" };
    default:
      return inputType.startsWith("delete") ? { op: "d" } : { op: "t" };
  }
}

export interface FieldRecorderOptions {
  startedAt: number;
  lastT?: number;
  /** 前回までに記録した最後の文字列。入力欄の内容と違えば、差分を "seed" として記録する */
  lastText?: string;
  onEvents: (events: LogEvent[], text: string) => void;
}

export class FieldRecorder {
  private last: string;
  private lastT: number;
  private pendingType: string | null = null;
  private pendingTrusted = true;
  private lastKeydownAt = 0;
  private compStart = 0;
  private compData = "";
  private compConversions = 0;
  private off: Array<() => void> = [];

  constructor(
    private el: Field,
    private opts: FieldRecorderOptions,
  ) {
    this.last = opts.lastText ?? "";
    this.lastT = opts.lastT ?? 0;
  }

  now(): number {
    const t = Math.max(this.lastT, Math.round(Date.now() - this.opts.startedAt));
    this.lastT = t;
    return t;
  }

  private emit(events: LogEvent[]) {
    if (events.length) this.opts.onEvents(events, this.last);
  }

  /** 前回の記録と今の内容が食い違っていたら、その差を "seed"（記録外の変更）として残す */
  private reconcile(kind = "seed") {
    const cur = readField(this.el);
    const d = diff(this.last, cur);
    if (!d) return;
    const t = this.now();
    this.last = cur;
    this.emit([d.ins ? [t, "x", d.from, d.del, d.ins, kind] : [t, "d", d.from, d.del]]);
  }

  start() {
    const t = this.now();
    const mobile = window.matchMedia("(pointer: coarse)").matches;
    const first: LogEvent[] = [[t, "s", mobile ? "mobile" : "pc"]];
    if (navigator.webdriver) first.push([t, "a", "webdriver"]);
    this.emit(first);
    this.reconcile("seed");

    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      this.el.addEventListener(type, fn as EventListener, true);
      this.off.push(() => this.el.removeEventListener(type, fn as EventListener, true));
    };

    on("keydown", (e) => {
      if (isWritingKey(e)) {
        this.lastKeydownAt = performance.now();
        this.emit([[this.now(), "k"]]);
      }
    });
    on("beforeinput", (e) => {
      this.pendingType = e.inputType;
      this.pendingTrusted = e.isTrusted;
      if (
        e.isTrusted &&
        (e.inputType === "insertText" || e.inputType === "insertCompositionText" || e.inputType === "deleteContentBackward") &&
        performance.now() - this.lastKeydownAt > 50
      ) {
        this.emit([[this.now(), "k"]]);
      }
    });
    on("input", (e) => {
      const cur = readField(this.el);
      const d = diff(this.last, cur);
      const type = (e as InputEvent).inputType ?? this.pendingType;
      const { op, kind } = opFor(type ?? null, e.isTrusted && this.pendingTrusted);
      this.pendingType = null;
      this.pendingTrusted = true;
      if (!d) return;
      const t = this.now();
      this.last = cur;
      let ev: LogEvent;
      if (!d.ins && op !== "c") ev = [t, "d", d.from, d.del];
      else if (op === "p") ev = [t, "p", d.from, d.del, d.ins, 0];
      else if (op === "x") ev = [t, "x", d.from, d.del, d.ins, kind ?? "unknown"];
      else if (op === "d") ev = [t, "t", d.from, d.del, d.ins];
      else ev = [t, op, d.from, d.del, d.ins] as LogEvent;
      this.emit([ev]);
    });
    on("compositionstart", () => {
      this.compStart = this.now();
      this.compData = "";
      this.compConversions = 0;
    });
    on("compositionupdate", (e) => {
      const data = e.data ?? "";
      if (this.compData && !(data.startsWith(this.compData) || this.compData.startsWith(data))) this.compConversions++;
      this.compData = data;
    });
    on("compositionend", (e) => {
      // 確定の input が compositionend の後に来るブラウザがあるので、少し待ってから差分を取り込む
      const t = this.now();
      this.emit([[t, "m", e.data ?? "", Math.max(0, t - this.compStart), this.compConversions]]);
      setTimeout(() => this.reconcileTyped(), 0);
    });
    const selLen = () => {
      const s = window.getSelection();
      return s ? s.toString().length : 0;
    };
    on("copy", () => this.emit([[this.now(), "y", selLen()]]));
    on("cut", () => this.emit([[this.now(), "z", selLen()]]));
    on("focus", () => this.reconcile("program"));
  }

  /** IME確定の取りこぼし（input が来なかった場合）を通常入力として取り込む */
  private reconcileTyped() {
    const cur = readField(this.el);
    const d = diff(this.last, cur);
    if (!d) return;
    const t = this.now();
    this.last = cur;
    this.emit([d.ins ? [t, "c", d.from, d.del, d.ins] : [t, "d", d.from, d.del]]);
  }

  setAway(away: boolean) {
    this.emit([[this.now(), away ? "b" : "f"]]);
  }

  /** 保存の前に呼ぶ。サイト側のスクリプトが書き換えた分を拾う */
  sync() {
    this.reconcile("program");
  }

  stop() {
    this.off.forEach((f) => f());
    this.off = [];
  }
}
