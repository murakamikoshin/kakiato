import type { LogEvent } from "./types";

/**
 * 打ち方の癖。キーの中身ではなく、間隔や直し方の傾向だけを数値にする。
 * 本人が有効にした場合だけ計算・保存し、過去の自分の記録と比べる。
 */
export interface Habit {
  /** 打鍵間隔の中央値（ms、2秒未満の間隔だけ） */
  interval: number;
  /** 打鍵間隔のばらつき（四分位範囲 / 中央値） */
  spread: number;
  /** 2〜30秒の「考える間」が打鍵100回あたり何回あるか */
  pauses: number;
  /** 100文字あたりの削除回数 */
  deletes: number;
  /** 変換し直しの割合（確定1回あたり） */
  reconvert: number;
  /** 1回の確定で入る文字数 */
  commitLen: number;
  /** 1文字あたりの打鍵数 */
  keysPerChar: number;
}

export type Device = "pc" | "mobile";

export interface HabitMatch {
  /** 0〜100。100に近いほど普段と同じ */
  score: number;
  label: "近い" | "やや違う" | "違う";
  /** 比べた過去の記録の数 */
  n: number;
}

const MIN_KEYS = 150;
const KEYS = ["interval", "spread", "pauses", "deletes", "reconvert", "commitLen", "keysPerChar"] as const;

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const quantile = (a: number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

export function deviceOf(events: readonly LogEvent[]): Device | null {
  let d: Device | null = null;
  for (const e of events) if (e[1] === "s") d = e[2] === "mobile" ? "mobile" : "pc";
  return d;
}

export function computeHabit(events: readonly LogEvent[], charCount: number): Habit | null {
  const keyTimes = events.filter((e) => e[1] === "k").map((e) => e[0]);
  if (keyTimes.length < MIN_KEYS || charCount < 50) return null;
  const gaps: number[] = [];
  let pauses = 0;
  for (let i = 1; i < keyTimes.length; i++) {
    const d = keyTimes[i] - keyTimes[i - 1];
    if (d > 0 && d < 2000) gaps.push(d);
    else if (d >= 2000 && d <= 30_000) pauses++;
  }
  if (gaps.length < 50) return null;
  const med = median(gaps);
  const commits = events.filter((e) => e[1] === "m") as Extract<LogEvent, [number, "m", ...unknown[]]>[];
  const deletes = events.filter((e) => e[1] === "d").length;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {
    interval: round(med),
    spread: round((quantile(gaps, 0.75) - quantile(gaps, 0.25)) / med),
    pauses: round((pauses / keyTimes.length) * 100),
    deletes: round((deletes / charCount) * 100),
    reconvert: commits.length ? round(commits.filter((c) => c[4] >= 2).length / commits.length) : 0,
    commitLen: commits.length ? round(commits.reduce((n, c) => n + c[2].length, 0) / commits.length) : 0,
    keysPerChar: round(keyTimes.length / charCount),
  };
}

/** 特徴ごとの「普段のばらつき」の下限。記録が少ないときに差を大げさに見ないため */
const FLOOR: Record<(typeof KEYS)[number], number> = {
  interval: 25,
  spread: 0.15,
  pauses: 1.5,
  deletes: 3,
  reconvert: 0.05,
  commitLen: 0.8,
  keysPerChar: 0.4,
};

/** 過去の記録（同じ端末の種類）と比べる。3件未満なら比べない */
export function compareHabit(current: Habit, history: Habit[]): HabitMatch | null {
  if (history.length < 3) return null;
  let total = 0;
  for (const k of KEYS) {
    const vals = history.map((h) => h[k]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.max(Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length), FLOOR[k]);
    const z = (current[k] - mean) / sd;
    total += Math.exp(-(z * z) / 8);
  }
  const score = Math.round((total / KEYS.length) * 100);
  return { score, label: score >= 70 ? "近い" : score >= 45 ? "やや違う" : "違う", n: history.length };
}
