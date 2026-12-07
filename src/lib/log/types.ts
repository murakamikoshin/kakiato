/**
 * 執筆ログの形式。
 * すべてのイベントは配列で、先頭が t（記録開始からのミリ秒）、2番目が種類。
 *
 * 本文を変える操作（再生に使う）
 *   [t, "t", from, delLen, text]        キーボード入力（IMEなし）
 *   [t, "c", from, delLen, text]        IME変換中の本文変更（未確定文字を含む）
 *   [t, "p", from, delLen, text, quote] ペースト（quote=1 は「引用として貼り付け」）
 *   [t, "o", from, delLen, text]        ドラッグ&ドロップ
 *   [t, "d", from, delLen]              削除
 *   [t, "u", from, delLen, text]        元に戻す・やり直し
 *   [t, "x", from, delLen, text, kind]  通常と異なる入力（スクリプト・拡張機能・音声入力など）
 *                                       kind="seed" は記録を始める前から入力欄にあった文章
 *
 * 本文を変えない記録
 *   [t, "k"]                            打鍵（キーの中身は記録しない）
 *   [t, "m", text, durMs, conversions]  IME確定（確定文字列・変換にかかった時間・変換し直した回数）
 *   [t, "y", len]                       コピー
 *   [t, "z", len]                       切り取り（本文の削除は別に "d" で入る）
 *   [t, "b"] / [t, "f"]                 タブを離れた / 戻った
 *   [t, "a", signal]                    自動操作の兆候（例：navigator.webdriver）
 *   [t, "s", device]                    書き始めた端末の種類（"pc" | "mobile"）
 */
export type ChangeOp = "t" | "c" | "p" | "o" | "d" | "u" | "x";

export type TypeEvent = [number, "t", number, number, string];
export type ComposeEvent = [number, "c", number, number, string];
export type PasteEvent = [number, "p", number, number, string, 0 | 1];
export type DropEvent = [number, "o", number, number, string];
export type DeleteEvent = [number, "d", number, number];
export type UndoEvent = [number, "u", number, number, string];
export type OtherEvent = [number, "x", number, number, string, string];

export type KeyEvent = [number, "k"];
export type CommitEvent = [number, "m", string, number, number];
export type CopyEvent = [number, "y", number];
export type CutEvent = [number, "z", number];
export type BlurEvent = [number, "b"];
export type FocusEvent = [number, "f"];
export type AutomationEvent = [number, "a", string];
export type SessionEvent = [number, "s", string];

export type ChangeEvent = TypeEvent | ComposeEvent | PasteEvent | DropEvent | DeleteEvent | UndoEvent | OtherEvent;
export type LogEvent = ChangeEvent | KeyEvent | CommitEvent | CopyEvent | CutEvent | BlurEvent | FocusEvent | AutomationEvent | SessionEvent;

export const CHANGE_OPS: ReadonlySet<string> = new Set(["t", "c", "p", "o", "d", "u", "x"]);

export function isChange(e: LogEvent): e is ChangeEvent {
  return CHANGE_OPS.has(e[1]);
}

/** 変更イベントが挿入する文字列（削除は空） */
export function insertedText(e: ChangeEvent): string {
  return e[1] === "d" ? "" : (e[4] as string);
}

export type FlagCode =
  | "paste_large"
  | "paste_ratio"
  | "untrusted_input"
  | "burst_after_away"
  | "key_mismatch"
  | "robotic_rhythm"
  | "no_revision"
  | "bulk_upload"
  | "no_ime_japanese"
  | "automation"
  | "copy_pattern"
  | "habit_mismatch"
  | "pre_existing"
  | "too_regular"
  | "untraceable_input"
  | "few_keys"
  | "input_while_away"
  | "retyped_same"
  | "too_fast"
  | "timing_reuse"
  | "proctor_event"
  | "hand_mismatch";

export interface Flag {
  code: FlagCode;
  /** 証明書に出す説明文 */
  message: string;
  /** 該当する時刻（ログ上のミリ秒）。タイムラプスで飛べるようにする */
  at?: number[];
}

export interface Metrics {
  totalMs: number;
  activeMs: number;
  awayMs: number;
  keystrokes: number;
  imeCommits: number;
  imeReconverts: number;
  deleteCount: number;
  pasteCount: number;
  pasteChars: number;
  quoteChars: number;
  charCount: number;
  keyIntervalCv: number | null;
}

export interface Analysis {
  text: string;
  metrics: Metrics;
  flags: Flag[];
}
