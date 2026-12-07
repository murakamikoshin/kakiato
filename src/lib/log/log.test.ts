import { describe, expect, it } from "vitest";
import { analyze, isValidEvent, verifyChunks, type ChunkRow } from "./analyze";
import { Replayer, replayText } from "./replay";
import { generateSampleLog } from "./sample";
import type { LogEvent } from "./types";

const EXPECTED =
  "朝、窓を開けると金木犀の匂いがした。\n毎年この季節になると、祖母の家の庭を思い出す。小さな縁側に座って、二人で栗の皮をむいた午後のことだ。\nあのとき祖母が言った「急がなくていいよ」という言葉を、私はいまも時々思い出す。";

describe("サンプルログ", () => {
  const log = generateSampleLog();
  it("すべて正しい形のイベント", () => {
    expect(log.every(isValidEvent)).toBe(true);
  });
  it("再生すると期待した本文になる", () => {
    expect(replayText(log)).toBe(EXPECTED);
  });
  it("フラグが出ない", () => {
    const a = analyze(log);
    expect(a.flags).toEqual([]);
    expect(a.metrics.imeCommits).toBeGreaterThan(30);
    expect(a.metrics.imeReconverts).toBeGreaterThanOrEqual(2);
    expect(a.metrics.awayMs).toBe(9000);
    expect(a.metrics.pasteCount).toBe(0);
  });
  it("途中の時刻にシークできる", () => {
    const r = new Replayer(log);
    expect(r.at(r.duration).text).toBe(EXPECTED);
    expect(r.at(0).text).toBe("");
    const mid = r.at(r.duration / 2);
    expect(EXPECTED.startsWith(mid.text.replace(/[ぁ-んｋ々]+$/, "").slice(0, 5))).toBe(true);
  });
});

describe("フラグ", () => {
  it("大きなペーストを検出する", () => {
    const big = "あ".repeat(120);
    const log: LogEvent[] = [
      [0, "k"],
      [100, "t", 0, 0, "は"],
      [200, "p", 1, 0, big, 0],
    ];
    const a = analyze(log);
    const codes = a.flags.map((f) => f.code);
    expect(codes).toContain("paste_large");
    expect(codes).toContain("paste_ratio");
  });
  it("引用として貼ったものは数えない", () => {
    const log: LogEvent[] = [[0, "p", 0, 0, "い".repeat(120), 1]];
    expect(analyze(log).flags).toEqual([]);
  });
  it("離席直後の一気入力を検出する", () => {
    const log: LogEvent[] = [
      [0, "b"],
      [60_000, "f"],
      [61_000, "k"],
      [62_000, "x", 0, 0, "う".repeat(200), "dictation"],
    ];
    const codes = analyze(log).flags.map((f) => f.code);
    expect(codes).toContain("burst_after_away");
    expect(codes).toContain("untrusted_input");
  });
  it("IMEを通らない日本語を検出する（ブラウザ操作AIの典型）", () => {
    const log: LogEvent[] = [[0, "t", 0, 0, "朝、窓を開けると金木犀の匂いがした。毎年この季節になると祖母の家を思い出す。"]];
    expect(analyze(log).flags.map((f) => f.code)).toContain("no_ime_japanese");
  });
  it("IMEを通った日本語は数えない", () => {
    expect(analyze(generateSampleLog()).flags.map((f) => f.code)).not.toContain("no_ime_japanese");
  });
  it("自動操作のブラウザを検出する", () => {
    expect(analyze([[0, "a", "webdriver"]]).flags.map((f) => f.code)).toContain("automation");
  });
  it("見ながら打ち写すパターンを検出する", () => {
    const log: LogEvent[] = [];
    let t = 0;
    let len = 0;
    for (let i = 0; i < 6; i++) {
      log.push([(t += 1000), "b"], [(t += 5000), "f"]);
      for (let k = 0; k < 20; k++) {
        log.push([(t += 150), "k"], [t, "t", len, 0, "a"]);
        len++;
      }
    }
    log.push([(t += 1000), "b"]);
    expect(analyze(log).flags.map((f) => f.code)).toContain("copy_pattern");
  });
  it("機械的な打鍵を検出する", () => {
    const log: LogEvent[] = [];
    let text = "";
    for (let i = 0; i < 300; i++) {
      log.push([i * 100, "k"]);
      log.push([i * 100, "t", text.length, 0, "a"]);
      text += "a";
    }
    expect(analyze(log).flags.map((f) => f.code)).toContain("robotic_rhythm");
  });
});

describe("公開前の検証", () => {
  const log = generateSampleLog();
  const half = Math.floor(log.length / 2);
  const now = Date.parse("2026-12-07T10:00:00Z");
  const row = (seq: number, events: LogEvent[], receivedAt: number): ChunkRow => ({
    seq,
    events,
    client_t_end: events[events.length - 1][0],
    received_at: new Date(receivedAt).toISOString(),
  });
  const span = log[log.length - 1][0];
  const start = now - span - 120_000;
  const at = (t: number) => start + t + 500;

  it("正しい記録は通る", () => {
    const v = verifyChunks(
      [row(0, log.slice(0, half), at(log[half - 1][0])), row(1, log.slice(half), at(span))],
      EXPECTED,
      start,
      now,
    );
    expect(v.errors).toEqual([]);
    expect(v.ok).toBe(true);
  });
  it("未送信がある（本文が一致しない）と止める", () => {
    const v = verifyChunks([row(0, log.slice(0, half), at(log[half - 1][0]))], EXPECTED, start, now);
    expect(v.ok).toBe(false);
  });
  it("連番が抜けていると止める", () => {
    const v = verifyChunks([row(0, log.slice(0, half), at(log[half - 1][0])), row(2, log.slice(half), at(span))], EXPECTED, start, now);
    expect(v.ok).toBe(false);
  });
  it("実時間より長い記録を一度に送ってきたら止める", () => {
    const v = verifyChunks(
      // 作成直後に、何分もかかるはずの記録が全部届いた
      [row(0, log.slice(0, half), start + 1000), row(1, log.slice(half), start + 2000)],
      EXPECTED,
      start,
      now,
    );
    expect(v.ok).toBe(false);
    expect(v.errors.join()).toContain("時間");
  });
});
