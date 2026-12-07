import { describe, expect, it } from "vitest";
import { analyze } from "./analyze";
import { compareHabit, computeHabit, deviceOf } from "./habit";
import { generateSampleLog } from "./sample";
import type { LogEvent } from "./types";

const habitOf = (log: LogEvent[]) => computeHabit(log, analyze(log).metrics.charCount)!;

describe("打ち方の癖", () => {
  const history = [1, 2, 3, 4, 5].map((s) => habitOf(generateSampleLog(s)));

  it("同じ人（同じ書き方）の記録は近い", () => {
    const m = compareHabit(habitOf(generateSampleLog(99)), history)!;
    expect(m.label).toBe("近い");
    expect(m.n).toBe(5);
  });

  it("機械的な打ち方は違う", () => {
    const log: LogEvent[] = [];
    let text = "";
    for (let i = 0; i < 400; i++) {
      log.push([i * 60, "k"], [i * 60, "t", text.length, 0, "a"]);
      text += "a";
    }
    const m = compareHabit(habitOf(log), history)!;
    expect(m.label).toBe("違う");
  });

  it("記録が3件未満なら比べない", () => {
    expect(compareHabit(history[0], history.slice(0, 2))).toBeNull();
  });

  it("打鍵が少なすぎる記録からは作らない", () => {
    expect(computeHabit([[0, "k"]], 100)).toBeNull();
  });

  it("端末の種類を読む", () => {
    expect(deviceOf([[0, "s", "mobile"]])).toBe("mobile");
    expect(deviceOf([])).toBeNull();
  });
});
