import { describe, expect, it } from "vitest";
import { analyze } from "./analyze";
import { findRegularity, isSuspicious } from "./regularity";
import { generateSampleLog } from "./sample";
import type { LogEvent } from "./types";

/** 再現できる乱数 */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const TEXT =
  "朝、窓を開けると金木犀の匂いがした。毎年この季節になると、祖母の家の庭を思い出す。小さな縁側に座って、二人で栗の皮をむいた午後のことだ。あのとき祖母が言った言葉を、私はいまも時々思い出す。急がなくていいよ、と。駅までの道は長く、坂の途中で何度も立ち止まった。それでも祖母は笑っていた。";

/** 文字を区切りながら、IMEで確定していく書き方のログを作る */
function build(opts: {
  seed: number;
  chunk: (r: () => number) => number;
  keyGap: (r: () => number) => number;
  pauseAfter: (r: () => number, prevChar: string, pos: number) => number;
  typo: (r: () => number, pos: number) => null | { del: number; retype: "same" | "other" };
  repeat?: number;
}): LogEvent[] {
  const r = rng(opts.seed);
  const ev: LogEvent[] = [];
  let t = 0;
  let doc = "";
  const text = TEXT.repeat(opts.repeat ?? 4);
  let i = 0;
  while (i < text.length) {
    const n = Math.max(1, Math.min(opts.chunk(r), text.length - i));
    const piece = text.slice(i, i + n);
    // 読みを打つ（1文字につき2打鍵）
    for (let k = 0; k < n * 2; k++) {
      t += opts.keyGap(r);
      ev.push([t, "k"]);
    }
    t += 200 + Math.round(r() * 300);
    ev.push([t, "c", doc.length, 0, piece]);
    ev.push([t, "m", piece, 400, r() < 0.15 ? 2 : 1]);
    doc += piece;
    i += n;

    const typo = opts.typo(r, i);
    if (typo) {
      const wrong = typo.retype === "same" ? "" : "ア".repeat(typo.del);
      if (wrong) {
        t += opts.keyGap(r);
        ev.push([t, "k"]);
        ev.push([t, "t", doc.length, 0, wrong]);
        doc += wrong;
      } else {
        // 正しい文字を消して、同じ文字を打ち直す
        const removed = doc.slice(doc.length - typo.del);
        for (let k = 0; k < typo.del; k++) {
          t += opts.keyGap(r);
          ev.push([t, "k"]);
          ev.push([t, "d", doc.length - 1, 1]);
          doc = doc.slice(0, -1);
        }
        t += opts.keyGap(r);
        ev.push([t, "k"]);
        ev.push([t, "c", doc.length, 0, removed]);
        ev.push([t, "m", removed, 300, 1]);
        doc += removed;
        continue;
      }
      for (let k = 0; k < wrong.length; k++) {
        t += opts.keyGap(r);
        ev.push([t, "k"]);
        ev.push([t, "d", doc.length - 1, 1]);
        doc = doc.slice(0, -1);
      }
    }
    t += opts.pauseAfter(r, doc.at(-1) ?? "", i);
  }
  return ev;
}

/** 人らしい：打つのが遅く、考え込む時間も長い */
const slowHuman = (seed: number) =>
  build({
    seed,
    chunk: (r) => 1 + Math.floor(r() ** 1.6 * 7),
    keyGap: (r) => Math.round(180 + Math.exp(r() * 3.2) * 40 + r() * 90),
    pauseAfter: (r, c) => ("。、".includes(c) ? (r() < 0.7 ? 3000 + Math.round(r() * 25_000) : 0) : r() < 0.04 ? 2500 + Math.round(r() * 8000) : 0),
    typo: (r) => (r() < 0.09 ? { del: 1 + Math.floor(r() * 2), retype: "other" } : null),
  });

describe("規則性の検出", () => {
  it("遅くて考え込む人の書き方には反応しない", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const f = findRegularity(slowHuman(seed));
      expect(f.map((x) => x.kind), `seed ${seed}`).toEqual([]);
    }
  });

  it("見本の記録には反応しない", () => {
    expect(analyze(generateSampleLog()).flags.map((f) => f.code)).not.toContain("too_regular");
  });

  it("決まった文字数ごとに削除を挟む", () => {
    const ev = build({
      seed: 7,
      chunk: (r) => 1 + Math.floor(r() * 5),
      keyGap: (r) => 150 + Math.round(r() * 200),
      pauseAfter: (r, c) => ("。".includes(c) ? 4000 + Math.round(r() * 9000) : 0),
      typo: (() => {
        let last = 0;
        return (_r: () => number, pos: number) => {
          if (pos - last >= 20) {
            last = pos;
            return { del: 1, retype: "other" as const };
          }
          return null;
        };
      })(),
    });
    const f = findRegularity(ev);
    expect(f.map((x) => x.kind)).toContain("delete_spacing");
    expect(analyze(ev).flags.map((x) => x.code)).toContain("too_regular");
  });

  it("消した文字を同じ文字で打ち直す", () => {
    const ev = build({
      seed: 8,
      chunk: (r) => 1 + Math.floor(r() * 6),
      keyGap: (r) => 150 + Math.round(r() * 250),
      pauseAfter: (r, c) => ("。、".includes(c) ? 3000 + Math.round(r() * 9000) : 0),
      typo: (r) => (r() < 0.15 ? { del: 1 + Math.floor(r() * 2), retype: "same" } : null),
    });
    expect(findRegularity(ev).map((x) => x.kind)).toContain("fake_typo");
  });

  it("毎回同じ長さで変換する", () => {
    const ev = build({
      seed: 9,
      chunk: () => 5,
      keyGap: (r) => 150 + Math.round(r() * 250),
      pauseAfter: (r, c) => ("。".includes(c) ? 4000 + Math.round(r() * 9000) : 0),
      typo: () => null,
    });
    expect(findRegularity(ev).map((x) => x.kind)).toContain("commit_length");
  });

  it("打鍵の間隔を数種類から選ぶ", () => {
    const ev = build({
      seed: 10,
      chunk: (r) => 1 + Math.floor(r() * 6),
      keyGap: (r) => [83, 121, 167, 209][Math.floor(r() * 4)],
      pauseAfter: (r, c) => ("。".includes(c) ? 4000 + Math.round(r() * 9000) : 0),
      typo: () => null,
    });
    expect(findRegularity(ev).map((x) => x.kind)).toContain("quantized_timing");
  });

  it("決まった時間ごとに休む・文の途中でも休む", () => {
    let next = 0;
    const ev = build({
      seed: 11,
      chunk: (r) => 1 + Math.floor(r() * 6),
      keyGap: (r) => 150 + Math.round(r() * 250),
      pauseAfter: (_r, _c, pos) => {
        if (pos >= next) {
          next = pos + 12;
          return 5000;
        }
        return 0;
      },
      typo: () => null,
    });
    const kinds = findRegularity(ev).map((x) => x.kind);
    expect(kinds).toContain("pause_spacing");
    expect(isSuspicious(findRegularity(ev))).toBe(true);
  });

  it("時計の精度が粗いブラウザ（10ミリ秒単位）では間隔のかたよりを見ない", () => {
    const ev = build({
      seed: 12,
      chunk: (r) => 1 + Math.floor(r() ** 1.6 * 7),
      keyGap: (r) => Math.round((180 + r() * 400) / 100) * 100,
      pauseAfter: (r, c) => ("。、".includes(c) ? 3000 + Math.round(r() * 20_000) : 0),
      typo: (r) => (r() < 0.08 ? { del: 1, retype: "other" } : null),
    });
    expect(findRegularity(ev).map((x) => x.kind)).not.toContain("quantized_timing");
  });
});
