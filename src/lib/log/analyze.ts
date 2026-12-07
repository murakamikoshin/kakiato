import { traceProvenance } from "./provenance";
import { findRegularity, isSuspicious } from "./regularity";
import { replayText, ReplayError } from "./replay";
import { insertedText, isChange, type Analysis, type Flag, type LogEvent, type Metrics } from "./types";

/** 生の値がログイベントとして正しい形か */
export function isValidEvent(v: unknown): v is LogEvent {
  if (!Array.isArray(v) || v.length < 2) return false;
  const [t, op] = v;
  if (typeof t !== "number" || !Number.isFinite(t) || t < 0) return false;
  const int = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x >= 0;
  const str = (x: unknown) => typeof x === "string" && x.length <= 200_000;
  switch (op) {
    case "t":
    case "c":
    case "o":
    case "u":
      return v.length === 5 && int(v[2]) && int(v[3]) && str(v[4]);
    case "p":
      return v.length === 6 && int(v[2]) && int(v[3]) && str(v[4]) && (v[5] === 0 || v[5] === 1);
    case "x":
      return v.length === 6 && int(v[2]) && int(v[3]) && str(v[4]) && typeof v[5] === "string" && v[5].length <= 40;
    case "d":
      return v.length === 4 && int(v[2]) && int(v[3]);
    case "k":
    case "b":
    case "f":
      return v.length === 2;
    case "m":
      return v.length === 5 && str(v[2]) && int(v[3]) && int(v[4]);
    case "y":
    case "z":
      return v.length === 3 && int(v[2]);
    case "a":
      return v.length === 3 && typeof v[2] === "string" && v[2].length <= 40;
    case "s":
      return v.length === 3 && (v[2] === "pc" || v[2] === "mobile");
    default:
      return false;
  }
}

const IDLE_CAP_MS = 120_000;

/** 「手で入力した」とみなす文字数（IMEは確定した文字数で数える） */
function typedChars(e: LogEvent): number {
  switch (e[1]) {
    case "t":
    case "x":
      return insertedText(e).length;
    case "m":
      return e[2].length;
    case "u":
      return e[4].length;
    default:
      return 0;
  }
}

export function countChars(text: string): number {
  return Array.from(text.replace(/\s/g, "")).length;
}

export function computeMetrics(events: readonly LogEvent[], text: string): Metrics {
  let activeMs = 0;
  let awayMs = 0;
  let away = false;
  let awaySince = 0;
  let keystrokes = 0;
  let imeCommits = 0;
  let imeReconverts = 0;
  let deleteCount = 0;
  let pasteCount = 0;
  let pasteChars = 0;
  let quoteChars = 0;
  const intervals: number[] = [];
  let lastKey = -1;
  let prevT = events.length ? events[0][0] : 0;

  for (const e of events) {
    const t = e[0];
    const gap = t - prevT;
    // 離席中と、2分以上の空白（休憩・中断）は実執筆時間に含めない
    if (!away && gap > 0 && gap <= IDLE_CAP_MS) activeMs += gap;
    prevT = t;
    switch (e[1]) {
      case "k":
        keystrokes++;
        if (lastKey >= 0) {
          const d = t - lastKey;
          if (d > 0 && d < 2000) intervals.push(d);
        }
        lastKey = t;
        break;
      case "m":
        imeCommits++;
        if (e[4] >= 2) imeReconverts++;
        break;
      case "d":
        deleteCount++;
        break;
      case "p": {
        const len = e[4].length;
        if (e[5] === 1) quoteChars += len;
        else {
          pasteCount++;
          pasteChars += len;
        }
        break;
      }
      case "o":
        pasteCount++;
        pasteChars += e[4].length;
        break;
      case "b":
        if (!away) {
          away = true;
          awaySince = t;
        }
        break;
      case "f":
        if (away) {
          awayMs += t - awaySince;
          away = false;
        }
        break;
    }
  }

  let keyIntervalCv: number | null = null;
  if (intervals.length >= 50) {
    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const sd = Math.sqrt(intervals.reduce((a, b) => a + (b - mean) ** 2, 0) / intervals.length);
    keyIntervalCv = mean > 0 ? Math.round((sd / mean) * 1000) / 1000 : null;
  }

  const first = events.length ? events[0][0] : 0;
  const last = events.length ? events[events.length - 1][0] : 0;
  return {
    totalMs: last - first,
    activeMs,
    awayMs,
    keystrokes,
    imeCommits,
    imeReconverts,
    deleteCount,
    pasteCount,
    pasteChars,
    quoteChars,
    charCount: countChars(text),
    keyIntervalCv,
  };
}

export interface FlagOptions {
  /** 出典で確かめられた貼り付けの時刻。ペーストの注意から外す（引用として別に表示する） */
  citedAt?: ReadonlySet<number>;
}

export function computeFlags(events: readonly LogEvent[], m: Metrics, opts: FlagOptions = {}): Flag[] {
  const cited = opts.citedAt ?? new Set<number>();
  const citedChars = events.reduce((n, e) => n + ((e[1] === "p" || e[1] === "o") && cited.has(e[0]) ? (e[4] as string).length : 0), 0);
  const flags: Flag[] = [];
  const prov = traceProvenance(events);

  // 自分の文章を切り取って貼り直した（並べ替えた）ものは、ペーストとして数えない
  const bigPastes = events.filter(
    (e) => ((e[1] === "p" && e[5] === 0) || e[1] === "o") && (e[4] as string).length >= 50 && !prov.ownPasteAt.has(e[0]) && !cited.has(e[0]),
  );
  if (bigPastes.length) {
    flags.push({
      code: "paste_large",
      message: `50文字以上のペーストが${bigPastes.length}回あります。`,
      at: bigPastes.map((e) => e[0]),
    });
  }

  const pasteChars = Math.max(0, m.pasteChars - prov.ownPaste - citedChars);
  if (m.charCount > 0 && pasteChars / m.charCount >= 0.1) {
    flags.push({
      code: "paste_ratio",
      message: `本文の約${Math.round((pasteChars / m.charCount) * 100)}%がペーストです。`,
    });
  }

  // 記録を始める前から入力欄にあった文章（拡張機能で途中から記録した場合）
  const seeds = events.filter((e) => e[1] === "x" && e[5] === "seed");
  const seedChars = seeds.reduce((n, e) => n + insertedText(e as Extract<LogEvent, [number, "x", ...unknown[]]>).length, 0);
  if (seedChars > 0) {
    flags.push({ code: "pre_existing", message: `記録を始める前から書かれていた文章が${seedChars}文字あります。`, at: seeds.map((e) => e[0]) });
  }

  const others = events.filter((e) => e[1] === "x" && e[5] !== "seed");
  if (others.length) {
    flags.push({
      code: "untrusted_input",
      message: `キーボード以外（音声入力・拡張機能など）の入力が${others.length}回あります。`,
      at: others.map((e) => e[0]),
    });
  }

  // 離席から戻った直後の一気入力
  const bursts: number[] = [];
  for (let i = 0; i < events.length; i++) {
    if (events[i][1] !== "f") continue;
    const start = events[i][0];
    let chars = 0;
    let keys = 0;
    for (let j = i + 1; j < events.length && events[j][0] - start <= 30_000; j++) {
      chars += typedChars(events[j]);
      if (events[j][1] === "k") keys++;
    }
    if (chars >= 50 && keys < chars * 0.3) bursts.push(start);
  }
  if (bursts.length) {
    flags.push({
      code: "burst_after_away",
      message: `ほかの画面から戻った直後に、打鍵数に合わない量の文字が入った場面が${bursts.length}回あります。`,
      at: bursts,
    });
  }

  // 60秒ごとに、入力文字数と打鍵数を比べる
  const buckets = new Map<number, { chars: number; keys: number }>();
  for (const e of events) {
    const b = Math.floor(e[0] / 60_000);
    const cur = buckets.get(b) ?? { chars: 0, keys: 0 };
    cur.chars += typedChars(e);
    if (e[1] === "k") cur.keys++;
    buckets.set(b, cur);
  }
  const mismatched = [...buckets.entries()].filter(([, v]) => v.chars >= 80 && v.keys < v.chars * 0.3).map(([b]) => b * 60_000);
  if (mismatched.length) {
    flags.push({
      code: "key_mismatch",
      message: `打鍵数に合わない量の文字が入った時間が${mismatched.length}分あります。`,
      at: mismatched,
    });
  }

  // 打鍵のリズム。変換や考える間を含めると全体のばらつきは大きく見えるので、
  // 続けて打っている間（その人のふつうの間隔の3倍未満）だけで見る。遅い人は間隔ごと長いので、決まった数字では切らない
  {
    const keys = events.filter((e) => e[1] === "k").map((e) => e[0]);
    const all = keys
      .slice(1)
      .map((t, i) => t - keys[i])
      .filter((d) => d > 0 && d < 5000);
    const median = [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
    const burst = all.filter((d) => d < median * 3);
    // 0ミリ秒の間隔も数えるため、filter の前の打鍵数で判断する
    const zeroGaps = keys.slice(1).filter((t, i) => t === keys[i]).length;
    if (burst.length >= 100 || zeroGaps >= 50) {
      const mean = burst.reduce((a, b) => a + b, 0) / burst.length;
      const sd = Math.sqrt(burst.reduce((a, b) => a + (b - mean) ** 2, 0) / burst.length);
      // 10ミリ秒ごとの区間に分けて、上位3つに集中しているか（数種類の値から選んでいる）
      const bins = new Map<number, number>();
      for (const d of burst) bins.set(Math.round(d / 10), (bins.get(Math.round(d / 10)) ?? 0) + 1);
      const top3 = [...bins.values()].sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) / burst.length;
      // 四分位の広がり（外れ値に強い）。人の打鍵は 0.3 前後かそれ以上に散らばる
      const sorted = [...burst].sort((a, b) => a - b);
      const q1 = sorted[Math.floor(sorted.length / 4)];
      const q3 = sorted[Math.floor((sorted.length * 3) / 4)];
      const qcd = q1 + q3 > 0 ? (q3 - q1) / (q3 + q1) : 0;
      // 同じ時刻に打鍵がまとめて入っている（人の指では0ミリ秒の間隔はほとんど出ない）
      const zero = all.length ? keys.slice(1).filter((t, i) => t === keys[i]).length / all.length : 0;
      // 人の打鍵間隔は、たまに大きく遅れる「右に長い」分布になる。乱数で作った間隔は左右対称になりやすい
      const skew = burst.length ? burst.reduce((a, d) => a + ((d - mean) / (sd || 1)) ** 3, 0) / burst.length : 0;
      if (sd / mean < 0.2 || qcd < 0.2 || top3 >= 0.6 || zero > 0.2 || (burst.length >= 150 && skew < 0.2)) {
        flags.push({ code: "robotic_rhythm", message: "続けて打っているときの打鍵の間隔が、機械的にそろっています。" });
      }
    } else if (m.keystrokes >= 200 && m.keyIntervalCv !== null && m.keyIntervalCv < 0.15) {
      flags.push({ code: "robotic_rhythm", message: "打鍵の間隔が機械的に一定です。" });
    }
  }

  // 本文の文字の入り方
  // 端末が途中で変わる記録は、厳しいほう（PC）で見る
  const devices = new Set(events.filter((e) => e[1] === "s").map((e) => e[2] as string));
  const device = devices.has("mobile") && !devices.has("pc") ? "mobile" : "pc";
  const total = Math.max(prov.inserted, m.charCount, 1);
  const untraceable: [string, number][] = [
    ["一度も本文になかった文字が「元に戻す・やり直し」で入った", prov.undoUnverified],
    ["読みが打鍵1回で何文字も一気に伸びた", prov.readingJump],
    ["打った読みより長い文が確定した", device === "mobile" ? Math.max(0, prov.predicted - Math.round(m.charCount * 0.25)) : prov.predicted],
    ["確定した文字が、打った読みと合わない", prov.readingMismatch],
    ["変換中のまま確定されずに残った", prov.uncommitted],
  ];
  const untraceableTotal = untraceable.reduce((n, [, c]) => n + c, 0);
  if (untraceableTotal >= Math.max(10, total * 0.05)) {
    flags.push({
      code: "untraceable_input",
      message: `打った記録と合わない入り方をした文字が${untraceableTotal}文字あります（${untraceable
        .filter(([, c]) => c > 0)
        .map(([why, c]) => `${why}：${c}文字`)
        .join("、")}）。`,
      at: [...prov.at.undo, ...prov.at.jump, ...prov.at.predicted, ...prov.at.mismatch].sort((a, b) => a - b).slice(0, 30),
    });
  }

  // 変換で確定した文字に対して、打鍵が少なすぎる
  if (prov.committed >= 100) {
    const ratio = prov.committedKeys / prov.committed;
    if (ratio < (device === "mobile" ? 0.5 : 0.9)) {
      flags.push({ code: "few_keys", message: `変換して入れた${prov.committed}文字に対して、打鍵が${prov.committedKeys}回しかありません。` });
    }
  }

  // 同じ言葉を消して、そのまま同じ言葉で打ち直す（推敲のふり）
  if (prov.retypedSame >= 5 && prov.retypedSameChars >= Math.max(15, m.charCount * 0.1)) {
    flags.push({
      code: "retyped_same",
      message: `4文字以上を消して、まったく同じ言葉で打ち直した場面が${prov.retypedSame}回あります。`,
      at: prov.at.retype,
    });
  }

  // 速すぎる（日本語を変換しながら、手を動かしていた時間あたり）
  if (m.charCount >= 150 && m.activeMs > 0) {
    const perMin = m.charCount / (m.activeMs / 60_000);
    if (perMin > 250) flags.push({ code: "too_fast", message: `1分あたり約${Math.round(perMin)}文字の速さで書かれています。` });
  }

  // 打っている最中の速さ（2秒以上止まった時間を除く）。人の指の速さには上限がある
  {
    let ms = 0;
    let chars = 0;
    let prev = -1;
    for (const e of events) {
      if (e[1] !== "k" && e[1] !== "c" && e[1] !== "t" && e[1] !== "m" && e[1] !== "d") continue;
      if (prev >= 0 && e[0] - prev < 2000) ms += e[0] - prev;
      prev = e[0];
      chars += e[1] === "m" ? countChars(e[2]) : e[1] === "t" ? countChars(e[4]) : 0;
    }
    // 打鍵の間隔の中央値。人の指では、続けて打っても1打鍵あたり60ミリ秒前後が限界
    const kt = events.filter((e) => e[1] === "k").map((e) => e[0]);
    const iv = kt
      .slice(1)
      .map((t, i) => t - kt[i])
      .filter((d) => d > 0 && d < 2000)
      .sort((a, b) => a - b);
    const med = iv.length >= 100 ? iv[Math.floor(iv.length / 2)] : Infinity;
    if (med < 55) {
      flags.push({ code: "too_fast", message: `打鍵の間隔が、ふつうは約${med}ミリ秒です。人の指では難しい速さです。` });
    } else if (chars >= 100 && ms > 0 && chars / (ms / 60_000) > 450) {
      flags.push({ code: "too_fast", message: `打っている最中の速さが、1分あたり約${Math.round(chars / (ms / 60_000))}文字あります。` });
    }
  }

  // 本文の変化の直前に、打鍵があるか（キーを押さずに文字だけが変わっていないか）
  {
    const changes = events.filter((e) => e[1] === "c" || e[1] === "t");
    if (changes.length >= 100) {
      const keyTimes = events.filter((e) => e[1] === "k").map((e) => e[0]);
      let linked = 0;
      let j = 0;
      for (const e of changes) {
        while (j < keyTimes.length && keyTimes[j] <= e[0]) j++;
        // j-1 が直前の打鍵
        if (j > 0 && e[0] - keyTimes[j - 1] <= 300) linked++;
      }
      const ratio = linked / changes.length;
      if (ratio < (device === "mobile" ? 0.3 : 0.6)) {
        flags.push({ code: "few_keys", message: `本文が変わった${changes.length}回のうち、直前に打鍵があったのは${Math.round(ratio * 100)}%だけです。` });
      }
    }
  }

  // ほかの画面を見ている間（戻る前）に入力がある
  {
    let away = false;
    let n = 0;
    const at: number[] = [];
    for (const e of events) {
      if (e[1] === "b") away = true;
      else if (e[1] === "f") away = false;
      else if (away && (e[1] === "k" || typedChars(e) > 0 || e[1] === "c")) {
        n++;
        if (at.length < 20) at.push(e[0]);
      }
    }
    if (n >= 5) flags.push({ code: "input_while_away", message: `ほかの画面に移っている間の入力が${n}回記録されています。`, at });
  }

  const regular = findRegularity(events);
  if (isSuspicious(regular)) {
    flags.push({
      code: "too_regular",
      message: `書き方に不自然な規則性があります。${regular.map((f) => f.detail).join("。")}。`,
      at: [...new Set(regular.flatMap((f) => f.at))].sort((a, b) => a - b).slice(0, 30),
    });
  }

  // 日本語なのに、日本語入力（IME）を通らずに入った文字。
  // 人が日本語を打つと必ず変換を通るので、ブラウザを操作するAIや自動入力の強い兆候になる
  const JA = /[\u3040-\u30ff\u3400-\u9fff]/gu;
  let jaDirect = 0;
  const jaDirectAt: number[] = [];
  for (const e of events) {
    if (e[1] !== "t") continue;
    const n = (e[4].match(JA) ?? []).length;
    if (n >= 1) {
      jaDirect += n;
      jaDirectAt.push(e[0]);
    }
  }
  if (jaDirect >= 30) {
    flags.push({
      code: "no_ime_japanese",
      message: `日本語入力（変換）を通らずに入った日本語が${jaDirect}文字あります。自動入力の可能性があります。`,
      at: jaDirectAt.slice(0, 20),
    });
  }

  const auto = events.filter((e) => e[1] === "a");
  if (auto.length) {
    flags.push({ code: "automation", message: "自動操作されているブラウザで書かれた記録が含まれています。", at: auto.map((e) => e[0]) });
  }

  // ほかの画面と行き来しながら少しずつ入力する（見ながら打ち写す）パターン
  const cycles: number[] = [];
  for (let i = 0; i < events.length; i++) {
    if (events[i][1] !== "f") continue;
    const start = events[i][0];
    let chars = 0;
    for (let j = i + 1; j < events.length; j++) {
      const e = events[j];
      if (e[1] === "b") {
        if (chars >= 15 && e[0] - start <= 90_000) cycles.push(start);
        break;
      }
      chars += typedChars(e);
    }
  }
  // 行き来の回数ではなく、本文のうち「戻ってから次に離れるまで」に入った割合でも見る
  {
    let between = 0;
    let segs = 0;
    const segChars: number[] = [];
    for (let i = 0; i < events.length; i++) {
      if (events[i][1] !== "f") continue;
      const start = events[i][0];
      let chars = 0;
      let ended = false;
      for (let j = i + 1; j < events.length; j++) {
        const e = events[j];
        if (e[1] === "b") {
          ended = e[0] - start <= 10 * 60_000;
          break;
        }
        chars += typedChars(e);
        // 最後の往復（戻ったまま書き終えた）も数える
        if (j === events.length - 1) ended = e[0] - start <= 10 * 60_000;
      }
      if (ended && chars >= 5) {
        between += chars;
        segs++;
        segChars.push(chars);
      }
    }
    const medSeg = [...segChars].sort((a, b) => a - b)[Math.floor(segChars.length / 2)] ?? Infinity;
    // 1回あたり1〜2文ずつ（短い）を何度も、が写しの形。長く書いてからたまに離れるのはふつう
    if (segs >= 4 && medSeg <= 60 && m.charCount > 0 && between / m.charCount >= 0.6 && cycles.length < 5) {
      flags.push({
        code: "copy_pattern",
        message: `本文の約${Math.round((between / m.charCount) * 100)}%が、ほかの画面から戻って次に離れるまでの短い間（${segs}回）に入力されています。`,
      });
    }
  }
  if (cycles.length >= 5) {
    flags.push({
      code: "copy_pattern",
      message: `ほかの画面と行き来しながら少しずつ入力した場面が${cycles.length}回あります。`,
      at: cycles,
    });
  }

  if (m.charCount >= 400 && (m.deleteCount + m.imeReconverts + prov.compositionBacks) / m.charCount < 0.01) {
    flags.push({ code: "no_revision", message: `${m.charCount}文字の文章で、打ち間違いの直しや書き直しがほとんどありません。` });
  }

  return flags;
}

export function analyze(events: readonly LogEvent[], opts: FlagOptions = {}): Analysis {
  const text = replayText(events);
  const metrics = computeMetrics(events, text);
  return { text, metrics, flags: computeFlags(events, metrics, opts) };
}

export interface ChunkRow {
  seq: number;
  events: unknown;
  client_t_end: number;
  received_at: string;
}

export interface Verification {
  ok: boolean;
  /** 公開を止める理由（日本語） */
  errors: string[];
  events: LogEvent[];
  analysis: Analysis | null;
}

/**
 * 公開前の検証。サーバー側で、届いたチャンクだけを材料に行う。
 * @param expected クライアントが今表示している本文。再生結果と一致しなければ未送信の記録がある。
 * @param startedAt 記録開始の時刻（ドキュメント作成時刻、エポックミリ秒）
 */
export function verifyChunks(chunks: ChunkRow[], expected: string, startedAt: number, now = Date.now()): Verification {
  const errors: string[] = [];
  const sorted = [...chunks].sort((a, b) => a.seq - b.seq);
  if (!sorted.length) return { ok: false, errors: ["記録がありません。"], events: [], analysis: null };

  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].seq !== i) {
      errors.push("記録の一部が届いていません。ページを開き直してください。");
      break;
    }
  }

  const events: LogEvent[] = [];
  let lastT = -1;
  let malformed = false;
  for (const c of sorted) {
    if (!Array.isArray(c.events)) {
      malformed = true;
      continue;
    }
    for (const e of c.events) {
      if (!isValidEvent(e) || e[0] < lastT) {
        malformed = true;
        continue;
      }
      lastT = e[0];
      events.push(e);
    }
  }
  if (malformed) errors.push("記録の形式が正しくないため公開できません。");

  // 記録上の時刻が、サーバーがその記録を受け取った時刻より先に進んでいないか
  // （t は記録開始＝ドキュメント作成時刻からのミリ秒。未来の時刻の記録は作れない）
  for (const c of sorted) {
    const elapsed = Date.parse(c.received_at) - startedAt;
    if (c.client_t_end > elapsed + Math.max(30_000, elapsed * 0.02)) {
      errors.push("記録上の時間と、記録が届いた時間が合いません。");
      break;
    }
  }

  let analysis: Analysis | null = null;
  try {
    analysis = analyze(events);
    if (analysis.text !== expected) {
      errors.push("未送信の記録があります。数秒待ってからお試しください。");
    }
  } catch (e) {
    errors.push(e instanceof ReplayError ? "記録を再生できませんでした。" : "記録の確認中にエラーが起きました。");
  }

  // 公開直前に大半がまとめて届いた（オフラインで書いた場合も含む）
  if (analysis && events.length > 200) {
    let late = 0;
    for (const c of sorted) {
      if (now - Date.parse(c.received_at) <= 10_000 && Array.isArray(c.events)) late += c.events.length;
    }
    if (late / events.length >= 0.5) {
      analysis.flags.push({
        code: "bulk_upload",
        message: "記録の半分以上が、公開直前にまとめて送られています。",
      });
    }
  }

  return { ok: errors.length === 0, errors, events, analysis };
}
