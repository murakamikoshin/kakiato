import { describe, expect, it } from "vitest";
import type { LogEvent } from "@/lib/log/types";
import { syncScore, type MotionSample } from "./sync";

function session(seed: number) {
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 2 ** 32);
  // 600秒のうち、打っている秒と止まっている秒がまだらにある
  const active: boolean[] = [];
  let on = true;
  for (let i = 0; i < 600; i++) {
    if (r() < 0.08) on = !on;
    active.push(on);
  }
  const events: LogEvent[] = [];
  active.forEach((a, sec) => {
    if (!a) return;
    const n = 2 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) events.push([sec * 1000 + Math.floor(r() * 1000), "k"]);
  });
  events.sort((a, b) => a[0] - b[0]);
  return { events, active, r };
}

describe("手の動きと打鍵の照合", () => {
  const start = 1_700_000_000_000;
  it("本人が打っていれば（時計が12秒ずれていても）そろう", () => {
    const { events, active, r } = session(1);
    const motion: MotionSample[] = active.map((a, sec) => ({ t: start + (sec + 12) * 1000, m: a ? 40 + r() * 60 : r() * 15 }));
    const res = syncScore(events, start, motion);
    expect(res.score!).toBeGreaterThan(0.6);
    expect(res.offsetMs).toBe(12000);
  });
  it("別の時間の流れなら、そろわない", () => {
    const { events } = session(1);
    const other = session(2);
    const motion: MotionSample[] = other.active.map((a, sec) => ({ t: start + sec * 1000, m: a ? 40 + other.r() * 60 : other.r() * 15 }));
    expect(syncScore(events, start, motion).score!).toBeLessThan(0.3);
  });
  it("手を動かし続けているだけでは、そろわない", () => {
    const { events, r } = session(3);
    const motion: MotionSample[] = Array.from({ length: 600 }, (_, sec) => ({ t: start + sec * 1000, m: 50 + r() * 20 }));
    expect(syncScore(events, start, motion).score!).toBeLessThan(0.3);
  });
});
