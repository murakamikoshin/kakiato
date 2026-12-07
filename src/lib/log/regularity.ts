import type { LogEvent } from "./types";

/**
 * 書き方の「規則性がありすぎる」兆候を探す。
 *
 * 人に見せかけるよう指示されたAIやスクリプトは、間違いや休憩を規則的に入れがち。
 * 例：20文字ごとに1文字消して打ち直す、30秒ごとに休む、5文字ずつ変換する、
 *     打鍵の間隔を [80, 120, 160] ミリ秒から選ぶ。
 * 人の書き方はもっとばらつくので、ばらつきが小さすぎるものを拾う。
 */
export interface RegularityFinding {
  kind:
    | "delete_spacing"
    | "fake_typo"
    | "pause_spacing"
    | "commit_length"
    | "quantized_timing"
    | "revision_spacing"
    | "steady_pace"
    | "pause_placement"
    | "pause_shape"
    | "no_pause"
    | "midword_pause";
  detail: string;
  at: number[];
  /** strong は1つでも、weak は2つ以上そろったら証明書に出す */
  strength: "strong" | "weak";
}

/*
 * 速さは見ない。打つのが遅い人、考え込む人、休み休み書く人は、
 * 間隔がばらつくので規則性には引っかからない。見ているのは「そろいすぎ」だけ。
 */

const MIN_RUNS = 8;

function cv(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  if (mean === 0) return Infinity;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
  return sd / mean;
}

/** いちばん多い値（近いものはまとめる）が全体に占める割合と、その値 */
function modeShare(xs: number[], tolerance = 0): { share: number; value: number } {
  const counts = new Map<number, number>();
  for (const x of xs) {
    const key = tolerance ? Math.round(x / tolerance) * tolerance : x;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best = 0;
  let value = 0;
  for (const [k, c] of counts) if (c > best) [best, value] = [c, k];
  return { share: best / xs.length, value };
}

interface DeleteRun {
  t: number;
  /** 前の削除からこの削除までに入った文字数 */
  gap: number;
  deleted: string;
  /** 削除のあと最初に入った文字列（3秒以内） */
  retyped: string;
}

/** 本文を再現しながら、削除のまとまりと、その前後を集める */
function collectDeleteRuns(events: readonly LogEvent[]): DeleteRun[] {
  let doc = "";
  const runs: DeleteRun[] = [];
  let typedSince = 0;
  let current: DeleteRun | null = null;
  let lastDeleteT = -Infinity;

  for (const e of events) {
    const op = e[1];
    if (op === "d") {
      const [t, , from, len] = e;
      const removed = doc.slice(from, from + len);
      doc = doc.slice(0, from) + doc.slice(from + len);
      if (current && t - lastDeleteT < 1500 && current.retyped === "") {
        current.deleted = removed + current.deleted;
      } else {
        current = { t, gap: typedSince, deleted: removed, retyped: "" };
        runs.push(current);
        typedSince = 0;
      }
      lastDeleteT = t;
      continue;
    }
    if (op === "t" || op === "c" || op === "p" || op === "o" || op === "u" || op === "x") {
      const [t, , from, len, text] = e;
      doc = doc.slice(0, from) + text + doc.slice(from + len);
      // 変換中の "c" は確定前の読みも含むので、数えるのは "t" と確定 "m" だけ
      if (op === "t") typedSince += text.length;
      if (current && t - lastDeleteT < 3000 && current.retyped.length < current.deleted.length && (op === "t" || op === "c")) {
        current.retyped = op === "c" ? text : current.retyped + text;
      }
      continue;
    }
    if (op === "m") typedSince += e[2].length;
  }
  return runs;
}

export function findRegularity(events: readonly LogEvent[]): RegularityFinding[] {
  const out: RegularityFinding[] = [];

  /* 1. 削除がほぼ同じ文字数おきに入る */
  const runs = collectDeleteRuns(events);
  const gaps = runs.slice(1).map((r) => r.gap).filter((g) => g > 0);
  if (gaps.length >= MIN_RUNS) {
    const c = cv(gaps);
    const mode = modeShare(gaps, 2);
    if (c < 0.2 || mode.share >= 0.6) {
      const mean = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
      out.push({
        kind: "delete_spacing",
        detail: `削除がほぼ${mode.share >= 0.6 ? mode.value : mean}文字ごとに入っています`,
        at: runs.map((r) => r.t).slice(0, 20),
        strength: c < 0.1 || mode.share >= 0.75 ? "strong" : "weak",
      });
    }
  }

  /* 2. 消した文字をそのまま打ち直す（わざとの打ち間違い） */
  const judged = runs.filter((r) => r.deleted.length > 0 && r.retyped.length > 0);
  if (judged.length >= MIN_RUNS) {
    const same = judged.filter((r) => r.retyped.startsWith(r.deleted));
    if (same.length / judged.length >= 0.7) {
      out.push({
        kind: "fake_typo",
        detail: `消した文字を、そのまま同じ文字で打ち直しています（${judged.length}回中${same.length}回）`,
        at: same.map((r) => r.t).slice(0, 20),
        strength: "strong",
      });
    }
  }

  /* 3. 書き直しが、ほぼ同じ時間おきに入る */
  const runTimes = runs.map((r) => r.t);
  const timeGaps = runTimes.slice(1).map((t, i) => t - runTimes[i]);
  if (timeGaps.length >= MIN_RUNS && cv(timeGaps) < 0.15) {
    out.push({
      kind: "revision_spacing",
      detail: `書き直しがほぼ${Math.round(timeGaps.reduce((a, b) => a + b, 0) / timeGaps.length / 1000)}秒ごとに入っています`,
      at: runTimes.slice(0, 20),
      strength: "weak",
    });
  }

  /* 4. 休憩（2秒以上止まる）が、ほぼ同じ間隔で入る */
  const changes = events.filter((e) => e[1] === "t" || e[1] === "c" || e[1] === "d" || e[1] === "k");
  const pauses: number[] = [];
  for (let i = 1; i < changes.length; i++) {
    const g = changes[i][0] - changes[i - 1][0];
    if (g >= 2000 && g < 120_000) pauses.push(changes[i - 1][0]);
  }
  if (pauses.length >= MIN_RUNS) {
    const pg = pauses.slice(1).map((t, i) => t - pauses[i]);
    const pauseLens: number[] = [];
    for (let i = 1; i < changes.length; i++) {
      const g = changes[i][0] - changes[i - 1][0];
      if (g >= 2000 && g < 120_000) pauseLens.push(g);
    }
    if (cv(pg) < 0.15 || cv(pauseLens) < 0.08) {
      out.push({ kind: "pause_spacing", detail: "手が止まる間隔や長さが、ほぼ一定です", at: pauses.slice(0, 20), strength: "weak" });
    }
  }

  /* 5. 変換して確定する長さが、いつも同じ */
  const commits = events.filter((e): e is [number, "m", string, number, number] => e[1] === "m");
  const lens = commits.map((e) => [...e[2]].length).filter((n) => n > 0);
  if (lens.length >= 30) {
    const mode = modeShare(lens);
    if (mode.share >= 0.75 && mode.value >= 3) {
      out.push({
        kind: "commit_length",
        detail: `変換して確定する長さが、${Math.round(mode.share * 100)}%で${mode.value}文字ちょうどです`,
        at: commits.filter((e) => [...e[2]].length === mode.value).map((e) => e[0]).slice(0, 20),
        strength: "strong",
      });
    }
  }

  /* 6. 打鍵の間隔が、決まった数種類の値にかたよっている */
  const keys = events.filter((e) => e[1] === "k").map((e) => e[0]);
  const iv = keys
    .slice(1)
    .map((t, i) => t - keys[i])
    .filter((d) => d > 0 && d < 1500);
  if (iv.length >= 200) {
    // 時計の精度が粗いブラウザ（10ミリ秒単位など）では値がそろって当然なので見ない
    const coarse = iv.filter((d) => d % 10 === 0).length / iv.length > 0.8;
    if (!coarse) {
      const counts = new Map<number, number>();
      for (const d of iv) counts.set(d, (counts.get(d) ?? 0) + 1);
      const top = [...counts.values()].sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);
      if (top / iv.length >= 0.5) {
        out.push({ kind: "quantized_timing", detail: "打鍵の間隔が、決まった数種類の値に集中しています", at: [], strength: "strong" });
      }
    }
  }

  /* 6b. 考える間が「とても長い」か「ない」かの両極端（2秒〜2分の間が一度もない） */
  {
    const acts = events.filter((e) => e[1] === "k" || e[1] === "t" || e[1] === "c" || e[1] === "d" || e[1] === "m");
    let mid = 0;
    let long = 0;
    for (let i = 1; i < acts.length; i++) {
      const g = acts[i][0] - acts[i - 1][0];
      if (g >= 2000 && g < 120_000) mid++;
      else if (g >= 120_000) long++;
    }
    const chars = events.reduce((n, e) => n + (e[1] === "m" ? e[2].length : e[1] === "t" ? (e[4] as string).length : 0), 0);
    if (chars >= 150 && mid === 0 && long >= 2) {
      out.push({ kind: "pause_shape", detail: "2秒〜2分の手が止まる時間が一度もなく、止まるときは毎回2分以上です", at: [], strength: "strong" });
    }
  }

  /* 6c. 考える間がまったくない（150文字以上を、2秒以上止まらずに書き切る） */
  /* 6d. 単語を打っている途中（読みの途中）で止まる。人は言葉の切れ目で考えるので、読みの途中で何度も止まらない */
  {
    const acts = events.filter((e) => e[1] === "k" || e[1] === "t" || e[1] === "c" || e[1] === "d" || e[1] === "m");
    // 止まったとみなす長さは、その人のふつうの打鍵間隔の8倍以上（遅い人は指を探す間も長いので）
    const kt = events.filter((e) => e[1] === "k").map((e) => e[0]);
    const kiv = kt
      .slice(1)
      .map((t, i) => t - kt[i])
      .filter((d) => d > 0)
      .sort((a, b) => a - b);
    const kmed = kiv[Math.floor(kiv.length / 2)] ?? 200;
    const pauseMs = Math.max(2000, kmed * 8);
    let any = false;
    let mid = 0;
    let total = 0;
    const midAt: number[] = [];
    let composing = false;
    let readingLen = 0;
    for (let i = 0; i < acts.length; i++) {
      const e = acts[i];
      if (i > 0) {
        const g = e[0] - acts[i - 1][0];
        if (g >= 1500) any = true;
        if (g >= pauseMs) {
          if (g < 120_000) {
            total++;
            // 読みを2文字以上打ったあと、まだ変換も確定もしていないところで止まった
            if (composing && readingLen >= 2) {
              mid++;
              if (midAt.length < 20) midAt.push(acts[i - 1][0]);
            }
          }
        }
      }
      if (e[1] === "c") {
        const text = e[4] as string;
        composing = true;
        if (/^[ぁ-ゖa-z]+$/.test(text)) readingLen = Math.max(readingLen, 1) + 0; // 差分でも続いていれば読みの途中
        readingLen += [...text].length > 0 ? 1 : 0;
        if (/[\u3400-\u9fff]/.test(text)) composing = false; // 変換したあとは読みの途中ではない
      } else if (e[1] === "m" || e[1] === "t") {
        composing = false;
        readingLen = 0;
      }
    }
    const chars = events.reduce((n, e) => n + (e[1] === "m" ? e[2].length : e[1] === "t" ? (e[4] as string).length : 0), 0);
    if (chars >= 150 && !any) {
      out.push({ kind: "no_pause", detail: `${chars}文字を、一度も1.5秒以上止まらずに書いています`, at: [], strength: "weak" });
    }
    if (total >= 8 && mid / total > 0.5) {
      out.push({ kind: "midword_pause", detail: `手が止まった${total}回のうち${mid}回が、言葉を打っている途中です`, at: midAt, strength: "strong" });
    }
  }

  /* 7. 書く速さが最初から最後までほとんど変わらない（人は乗ってきたり疲れたりする） */
  const inserts = events.filter((e) => e[1] === "t" || e[1] === "m");
  if (inserts.length) {
    const minute = 60_000;
    const buckets = new Map<number, number>();
    for (const e of inserts) {
      const n = e[1] === "t" ? (e[4] as string).length : (e[2] as string).length;
      const b = Math.floor(e[0] / minute);
      buckets.set(b, (buckets.get(b) ?? 0) + n);
    }
    // 手を動かしていた1分間だけ（考えていて止まっていた分は除く）
    const active = [...buckets.values()].filter((n) => n >= 5);
    if (active.length >= 10 && cv(active) < 0.12) {
      out.push({ kind: "steady_pace", detail: "1分あたりに書く量が、最初から最後までほぼ一定です", at: [], strength: "weak" });
    }
  }

  /* 8. 手が止まる場所が、文の切れ目と関係ない（人は文や段落の変わり目で考えることが多い） */
  {
    let doc = "";
    let last = -1;
    let atBoundary = 0;
    let total = 0;
    const BOUNDARY = /[。、！？!?\n」』）]$/u;
    for (const e of events) {
      const isChange = e[1] === "t" || e[1] === "c" || e[1] === "d" || e[1] === "p" || e[1] === "o" || e[1] === "u" || e[1] === "x";
      if (!isChange && e[1] !== "k") continue;
      // 打鍵も含めて「手が動いていない時間」を測る
      if (last >= 0 && e[0] - last >= 3000 && e[0] - last < 120_000 && doc.length > 0) {
        total++;
        if (BOUNDARY.test(doc)) atBoundary++;
      }
      last = e[0];
      if (isChange) {
        const [, , from, len] = e as [number, string, number, number, string?];
        const text = e[1] === "d" ? "" : ((e as [number, string, number, number, string])[4] ?? "");
        doc = doc.slice(0, from) + text + doc.slice(from + len);
      }
    }
    if (total >= 15 && atBoundary / total < 0.1) {
      out.push({ kind: "pause_placement", detail: "手が止まる位置が、文の切れ目とほとんど重なりません", at: [], strength: "weak" });
    }
  }

  return out;
}

/** 証明書に出すかどうか */
export function isSuspicious(findings: RegularityFinding[]): boolean {
  return findings.some((f) => f.strength === "strong") || findings.filter((f) => f.strength === "weak").length >= 2;
}
