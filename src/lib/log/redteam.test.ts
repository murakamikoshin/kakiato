import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyze } from "./analyze";
import type { LogEvent } from "./types";

/**
 * 攻撃テスト（AIの文章を人が書いたように見せかけた記録）で見つかった穴の再発防止。
 * fixtures/redteam の記録は、以前の検出をすり抜けたもの。どれも何かしらのフラグが出ること。
 */
const dir = path.join(__dirname, "fixtures/redteam");
describe("攻撃テストの記録", () => {
  for (const f of readdirSync(dir)) {
    it(f, () => {
      const raw = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
      const events: LogEvent[] = Array.isArray(raw) ? raw : raw.events;
      expect(analyze(events).flags.length).toBeGreaterThan(0);
    });
  }
});
