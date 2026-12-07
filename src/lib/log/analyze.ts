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

export function computeFlags(events: readonly LogEvent[], m: Metrics): Flag[] {
  const flags: Flag[] = [];

  const bigPastes = events.filter((e) => (e[1] === "p" && e[5] === 0 && e[4].length >= 50) || (e[1] === "o" && e[4].length >= 50));
  if (bigPastes.length) {
    flags.push({
      code: "paste_large",
      message: `50文字以上のペーストが${bigPastes.length}回あります。`,
      at: bigPastes.map((e) => e[0]),
    });
  }

  if (m.charCount > 0 && m.pasteChars / m.charCount >= 0.2) {
    flags.push({
      code: "paste_ratio",
      message: `本文の約${Math.round((m.pasteChars / m.charCount) * 100)}%がペーストです。`,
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

  if (m.keystrokes >= 200 && m.keyIntervalCv !== null && m.keyIntervalCv < 0.15) {
    flags.push({ code: "robotic_rhythm", message: "打鍵の間隔が機械的に一定です。" });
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
    if (n >= 2) {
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
  if (cycles.length >= 5) {
    flags.push({
      code: "copy_pattern",
      message: `ほかの画面と行き来しながら少しずつ入力した場面が${cycles.length}回あります。`,
      at: cycles,
    });
  }

  if (m.charCount >= 1000 && (m.deleteCount + m.imeReconverts) / m.charCount < 0.01) {
    flags.push({ code: "no_revision", message: "1,000文字以上の文章で、削除や変換し直しがほとんどありません。" });
  }

  return flags;
}

export function analyze(events: readonly LogEvent[]): Analysis {
  const text = replayText(events);
  const metrics = computeMetrics(events, text);
  return { text, metrics, flags: computeFlags(events, metrics) };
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
