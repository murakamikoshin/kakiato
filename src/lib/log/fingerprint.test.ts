import { describe, expect, it } from "vitest";
import { fingerprintOverlap, reuseFlag, timingFingerprint } from "./fingerprint";
import { generateSampleLog } from "./sample";
import type { LogEvent } from "./types";

describe("時間の流れの使い回し", () => {
  it("同じ時間の流れを別の文章に当てはめると見つかる", () => {
    const donor = generateSampleLog(1);
    // 打鍵の時刻だけを借りて、中身を別のものにする
    const copy: LogEvent[] = donor.filter((e) => e[1] === "k").map((e) => [e[0], "k"]);
    expect(fingerprintOverlap(timingFingerprint(copy), timingFingerprint(donor))).toBeGreaterThan(0.9);
    expect(reuseFlag(timingFingerprint(copy), [timingFingerprint(donor)]).map((f) => f.code)).toEqual(["timing_reuse"]);
  });

  it("別々に書いた記録どうしでは重ならない", () => {
    const fps = [1, 2, 3, 4, 5, 6].map((s) => timingFingerprint(generateSampleLog(s)));
    for (let i = 0; i < fps.length; i++)
      for (let j = i + 1; j < fps.length; j++) expect(fingerprintOverlap(fps[i], fps[j])).toBeLessThan(0.1);
  });
});
