import { CharMark, Replayer } from "./replay";
import type { LogEvent } from "./types";

/** 完成した本文の1文字ずつが、どうやって入ったかの内訳（空白・改行は数えない） */
export interface Composition {
  total: number;
  /** キーボードや日本語入力で打った */
  typed: number;
  /** 貼り付け・ドロップ（出典で確かめた引用を除く） */
  pasted: number;
  /** 出典で確かめた引用・「引用として貼り付け」 */
  quoted: number;
  /** 音声入力・拡張機能など、キーボード以外 */
  other: number;
}

export function composition(events: readonly LogEvent[], quotedAt: ReadonlySet<number> = new Set()): Composition {
  const r = new Replayer(events, quotedAt);
  const f = r.at(r.duration);
  const c: Composition = { total: 0, typed: 0, pasted: 0, quoted: 0, other: 0 };
  for (let i = 0; i < f.text.length; i++) {
    const ch = f.text[i];
    if (/\s/.test(ch) || (ch >= "\udc00" && ch <= "\udfff")) continue;
    c.total++;
    const m = f.marks[i];
    if (m === CharMark.Paste) c.pasted++;
    else if (m === CharMark.Quote) c.quoted++;
    else if (m === CharMark.Other) c.other++;
    else c.typed++;
  }
  return c;
}

/** 合計が100になるように丸めた割合 */
export function percentages(c: Composition): Record<"typed" | "pasted" | "quoted" | "other", number> {
  const keys = ["typed", "pasted", "quoted", "other"] as const;
  if (!c.total) return { typed: 0, pasted: 0, quoted: 0, other: 0 };
  const raw = keys.map((k) => (c[k] / c.total) * 100);
  const floor = raw.map(Math.floor);
  let rest = 100 - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - floor[i], i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest <= 0) break;
    floor[i]++;
    rest--;
  }
  // 0文字でないのに0%と出ないように（例：1文字だけの貼り付け）
  return Object.fromEntries(keys.map((k, i) => [k, c[k] > 0 && floor[i] === 0 ? 0.5 : floor[i]])) as Record<(typeof keys)[number], number>;
}
