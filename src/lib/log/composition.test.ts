import { describe, expect, it } from "vitest";
import { composition, percentages } from "./composition";
import type { LogEvent } from "./types";

describe("本文の内訳", () => {
  it("打った・貼り付け・引用を数える", () => {
    const ev: LogEvent[] = [
      [1, "c", 0, 0, "あさ"],
      [2, "c", 0, 2, "朝"],
      [3, "m", "朝", 100, 1],
      [4, "p", 1, 0, "貼った文", 0],
      [5, "p", 5, 0, "引用した文", 0],
      [6, "t", 10, 0, " x"],
    ];
    const c = composition(ev, new Set([5]));
    expect(c).toEqual({ total: 11, typed: 2, pasted: 4, quoted: 5, other: 0 });
    const p = percentages(c);
    expect(p.typed + p.pasted + p.quoted + p.other).toBe(100);
  });
});
