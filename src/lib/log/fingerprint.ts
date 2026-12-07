import type { LogEvent } from "./types";

/**
 * 打鍵の「時間の流れ」の指紋。
 *
 * 人の打鍵間隔は毎回ちがうので、別々に書いた2つの記録で、連続する6打鍵分の間隔の並びが
 * そろうことはまずない。別の記録の時間の流れを借りて作った偽物は、この並びがそのまま残る。
 * 間隔を20ミリ秒単位に丸めて、6つ並びのハッシュを集める（多少の揺らしでは消えないように）。
 */
const WINDOW = 6;
const BIN = 20;

function hash(xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) {
    h ^= x;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** 指紋（保存用に、ハッシュの一部だけを残す。最大400個） */
export function timingFingerprint(events: readonly LogEvent[]): number[] {
  const keys = events.filter((e) => e[1] === "k").map((e) => e[0]);
  const iv = keys.slice(1).map((t, i) => Math.round((t - keys[i]) / BIN));
  const set = new Set<number>();
  for (let i = 0; i + WINDOW <= iv.length; i++) {
    const w = iv.slice(i, i + WINDOW);
    // 長い休みを含む並びは、人どうしでも偶然そろいやすいので使わない
    if (w.some((x) => x <= 0 || x > 40)) continue;
    const h = hash(w);
    if (h % 4 === 0) set.add(h);
  }
  return [...set].sort((a, b) => a - b).slice(0, 400);
}

/** 2つの指紋の重なり（小さいほうに対する割合） */
export function fingerprintOverlap(a: readonly number[], b: readonly number[]): number {
  if (a.length < 20 || b.length < 20) return 0;
  const sb = new Set(b);
  let n = 0;
  for (const x of a) if (sb.has(x)) n++;
  return n / Math.min(a.length, b.length);
}

/** 重なりがこれ以上なら、時間の流れを使い回している */
export const REUSE_THRESHOLD = 0.1;

/** 過去の証明書の指紋と比べて、使い回しがあればフラグを返す */
export function reuseFlag(mine: readonly number[], others: readonly (readonly number[])[]): import("./types").Flag[] {
  let best = 0;
  for (const o of others) best = Math.max(best, fingerprintOverlap(mine, o));
  return best >= REUSE_THRESHOLD
    ? [{ code: "timing_reuse", message: "ほかの証明書の記録と、打鍵の時間の流れがそのまま同じ部分があります。" }]
    : [];
}
