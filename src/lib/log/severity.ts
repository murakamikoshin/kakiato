import type { Flag, FlagCode } from "./types";

/**
 * フラグの強さ。
 * - 確認してほしい点：貼り付け・自動操作・打っていない文字など、記録にはっきり残る事実
 * - 参考：書き方のクセ。人でも出ることがあるので、これだけで不正とは言えない
 */
const SOFT: ReadonlySet<FlagCode> = new Set<FlagCode>(["too_regular", "copy_pattern", "retyped_same", "no_revision", "habit_mismatch", "pre_existing"]);

export const isSoft = (f: Flag) => SOFT.has(f.code);

export function splitFlags(flags: readonly Flag[]) {
  return { strong: flags.filter((f) => !isSoft(f)), soft: flags.filter(isSoft) };
}

export const WRITER_NOTE_MAX = 200;
