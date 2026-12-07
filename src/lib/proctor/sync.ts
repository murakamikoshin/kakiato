import type { LogEvent } from "@/lib/log/types";

/**
 * 手元カメラの「手の動きの大きさ」と、記録の「打鍵の数」が、時間の上でそろっているかを見る。
 * 本人がこのキーボードで打っていれば、打っている秒は手が動き、止まっている秒は手も止まる。
 * 別の人や別の機械が打った記録なら、手の動きと打鍵はそろわない。
 *
 * スマホと書く端末の時計は少しずれているので、±60秒の範囲でずらして一番合う位置を探す。
 */
export interface MotionSample {
  /** スマホの時計（ミリ秒） */
  t: number;
  /** その1秒の手の動きの大きさ（0〜255） */
  m: number;
}

export interface SyncResult {
  /** 相関係数（-1〜1）。0.3以上ならそろっている */
  score: number | null;
  offsetMs: number;
  /** 比べられた秒数 */
  seconds: number;
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((x, y) => x + y, 0) / n;
  const mb = b.reduce((x, y) => x + y, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export function keySeries(events: readonly LogEvent[], startedAtMs: number): Map<number, number> {
  const s = new Map<number, number>();
  for (const e of events) {
    if (e[1] !== "k") continue;
    const sec = Math.floor((startedAtMs + e[0]) / 1000);
    s.set(sec, (s.get(sec) ?? 0) + 1);
  }
  return s;
}

export function syncScore(events: readonly LogEvent[], startedAtMs: number, motion: readonly MotionSample[]): SyncResult {
  const keys = keySeries(events, startedAtMs);
  const mot = new Map<number, number>();
  for (const s of motion) mot.set(Math.floor(s.t / 1000), s.m);
  if (keys.size < 30 || mot.size < 60) return { score: null, offsetMs: 0, seconds: 0 };
  const secs = [...keys.keys()];
  const lo = Math.min(...secs);
  const hi = Math.max(...secs);
  let best = { score: -2, offset: 0, n: 0 };
  for (let off = -60; off <= 60; off++) {
    const a: number[] = [];
    const b: number[] = [];
    for (let s = lo; s <= hi; s++) {
      const m = mot.get(s + off);
      if (m === undefined) continue;
      a.push(keys.get(s) ?? 0);
      b.push(m);
    }
    if (a.length < 60) continue;
    const r = pearson(a, b);
    if (r > best.score) best = { score: r, offset: off, n: a.length };
  }
  if (best.score < -1) return { score: null, offsetMs: 0, seconds: 0 };
  return { score: Math.round(best.score * 100) / 100, offsetMs: best.offset * 1000, seconds: best.n };
}

export const SYNC_OK = 0.3;
