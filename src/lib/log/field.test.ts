import { describe, expect, it } from "vitest";
import { analyze } from "./analyze";
import { diff } from "./field-recorder";
import type { LogEvent } from "./types";

describe("入力欄の差分", () => {
  it("挿入・削除・置換を最小の差分にする", () => {
    expect(diff("abc", "abXc")).toEqual({ from: 2, del: 0, ins: "X" });
    expect(diff("abc", "ac")).toEqual({ from: 1, del: 1, ins: "" });
    expect(diff("あさ", "朝")).toEqual({ from: 0, del: 2, ins: "朝" });
    expect(diff("同じ", "同じ")).toBeNull();
  });
  it("記録前からあった文章は別の注意として出す", () => {
    const log: LogEvent[] = [[0, "x", 0, 0, "前から書いてあった文章", "seed"], [100, "k"], [100, "t", 11, 0, "。"]];
    const codes = analyze(log).flags.map((f) => f.code);
    expect(codes).toContain("pre_existing");
    expect(codes).not.toContain("untrusted_input");
  });
});
