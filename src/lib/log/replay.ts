import { insertedText, isChange, type ChangeEvent, type LogEvent } from "./types";

export class ReplayError extends Error {}

function applyTo(text: string, e: ChangeEvent): string {
  const from = e[2];
  const del = e[3];
  if (!Number.isInteger(from) || !Number.isInteger(del) || from < 0 || del < 0 || from + del > text.length) {
    throw new ReplayError(`範囲外の変更です（t=${e[0]}）`);
  }
  return text.slice(0, from) + insertedText(e) + text.slice(from + del);
}

/** ログを最初から再生して最終的な本文を返す */
export function replayText(events: readonly LogEvent[]): string {
  let text = "";
  for (const e of events) if (isChange(e)) text = applyTo(text, e);
  return text;
}

/** 1文字ごとの見た目の属性 */
export const CharMark = { None: 0, Paste: 1, Other: 2, Quote: 3 } as const;

export interface Frame {
  /** この状態になった時刻 */
  t: number;
  text: string;
  marks: Uint8Array;
  /** IME変換中の範囲（なければ null） */
  composing: [number, number] | null;
  caret: number;
  /** ここまでに処理したイベント数 */
  index: number;
}

/**
 * タイムラプス再生用。シークを速くするため一定間隔で状態を保存しておく。
 */
export class Replayer {
  readonly events: readonly LogEvent[];
  readonly duration: number;
  private checkpoints: Frame[] = [];
  private static readonly EVERY = 400;

  /** 出典で確かめた（または「引用として貼り付け」た）貼り付けの時刻 */
  private readonly quotedAt: ReadonlySet<number>;

  constructor(events: readonly LogEvent[], quotedAt: ReadonlySet<number> = new Set()) {
    this.events = events;
    this.quotedAt = quotedAt;
    this.duration = events.length ? events[events.length - 1][0] : 0;
    let f = Replayer.empty();
    this.checkpoints.push(Replayer.clone(f));
    for (let i = 0; i < events.length; i++) {
      f = Replayer.step(f, events[i], i + 1, quotedAt);
      if ((i + 1) % Replayer.EVERY === 0) this.checkpoints.push(Replayer.clone(f));
    }
  }

  static empty(): Frame {
    return { t: 0, text: "", marks: new Uint8Array(0), composing: null, caret: 0, index: 0 };
  }

  private static clone(f: Frame): Frame {
    return { ...f, marks: f.marks.slice(), composing: f.composing ? [...f.composing] as [number, number] : null };
  }

  /** イベントを1つ進める（f を書き換えずに新しい Frame を返す） */
  static step(f: Frame, e: LogEvent, index: number, quotedAt: ReadonlySet<number> = new Set()): Frame {
    const next: Frame = { ...f, t: e[0], index };
    if (e[1] === "m") {
      next.composing = null;
      return next;
    }
    if (!isChange(e)) return next;
    const from = e[2];
    const del = e[3];
    const ins = insertedText(e);
    next.text = applyTo(f.text, e);
    const mark =
      e[1] === "p" || e[1] === "o"
        ? (e[1] === "p" && e[5] === 1) || quotedAt.has(e[0])
          ? CharMark.Quote
          : CharMark.Paste
        : e[1] === "x"
          ? CharMark.Other
          : CharMark.None;
    const marks = new Uint8Array(next.text.length);
    marks.set(f.marks.subarray(0, from), 0);
    marks.fill(mark, from, from + ins.length);
    marks.set(f.marks.subarray(from + del), from + ins.length);
    next.marks = marks;
    next.caret = from + ins.length;
    if (e[1] === "c") {
      // 変換中の範囲は、前の変換中範囲と今回の変更をまとめたもの
      const prev = f.composing;
      const start = prev ? Math.min(prev[0], from) : from;
      const end = prev ? Math.max(from + ins.length, prev[1] - del + ins.length) : from + ins.length;
      next.composing = end > start ? [start, Math.min(end, next.text.length)] : null;
    } else {
      next.composing = null;
    }
    return next;
  }

  /** 時刻 t の状態を返す */
  at(t: number): Frame {
    // t 以下の最後のチェックポイントから進める
    let cp = this.checkpoints[0];
    for (const c of this.checkpoints) {
      if (c.t <= t) cp = c;
      else break;
    }
    let f = Replayer.clone(cp);
    for (let i = cp.index; i < this.events.length; i++) {
      const e = this.events[i];
      if (e[0] > t) break;
      f = Replayer.step(f, e, i + 1, this.quotedAt);
    }
    f.t = t;
    return f;
  }
}
