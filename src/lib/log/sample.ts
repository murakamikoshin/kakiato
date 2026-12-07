import type { LogEvent } from "./types";

/**
 * トップ画面とデモ証明書で使う、架空の執筆記録。
 * ローマ字入力で書き、変換し、打ち間違いを直す流れを再現する。
 */
const PHRASES: Array<[reading: string, output: string, conversions?: number]> = [
  ["あさ", "朝"],
  ["、", "、"],
  ["まどを", "窓を"],
  ["あけると", "開けると"],
  ["きんもくせいの", "金木犀の"],
  ["においがした", "匂いがした", 2],
  ["。", "。"],
  ["\n", "\n"],
  ["まいとし", "毎年"],
  ["このきせつに", "この季節に"],
  ["なると", "なると"],
  ["、", "、"],
  ["そぼの", "祖母の"],
  ["いえの", "家の"],
  ["にわを", "庭を"],
  ["おもいだす", "思い出す"],
  ["。", "。"],
  ["ちいさな", "小さな"],
  ["えんがわに", "縁側に"],
  ["すわって", "座って"],
  ["、", "、"],
  ["ふたりで", "二人で"],
  ["くりの", "栗の"],
  ["かわを", "皮を", 2],
  ["むいた", "むいた"],
  ["ごごのことだ", "午後のことだ"],
  ["。", "。"],
  ["\n", "\n"],
  ["あのとき", "あのとき"],
  ["そぼが", "祖母が"],
  ["いった", "言った"],
  ["「", "「"],
  ["いそがなくて", "急がなくて"],
  ["いいよ", "いいよ"],
  ["」", "」"],
  ["という", "という"],
  ["ことばを", "言葉を"],
  ["、", "、"],
  ["わたしは", "私は"],
  ["いまも", "いまも"],
  ["ときどき", "時々"],
  ["おもいだす", "思い出す"],
  ["。", "。"],
];

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSampleLog(seed = 7): LogEvent[] {
  const r = rng(seed);
  const ev: LogEvent[] = [];
  let t = 800;
  let text = "";
  const key = (base = 140) => {
    t += Math.round(base * (0.55 + r() * 0.9));
    ev.push([t, "k"]);
  };

  PHRASES.forEach(([reading, output, conv = 1], i) => {
    // 段落の切れ目で考える時間
    if (reading === "\n") {
      key();
      text += "\n";
      ev.push([t, "t", text.length - 1, 0, "\n"]);
      t += 2500 + Math.round(r() * 4000);
      return;
    }
    // 途中で一度ほかの画面を見る
    if (i === 20) {
      t += 400;
      ev.push([t, "b"]);
      t += 9000;
      ev.push([t, "f"]);
      t += 1200;
    }
    const at = text.length;
    const start = t;
    let composing = "";
    for (const kana of reading) {
      // ローマ字で1かなあたり1〜2打鍵
      const strokes = /[、。「」ーっ]/.test(kana) || /[あいうえおん]/.test(kana) ? 1 : 2;
      for (let s = 0; s < strokes; s++) key();
      const prev = composing.length;
      composing += kana;
      ev.push([t, "c", at, prev, composing]);
    }
    // ときどき打ち間違えて消す
    if (i === 11 || i === 33) {
      key();
      ev.push([t, "c", at, composing.length, composing + "ｋ"]);
      key(220);
      ev.push([t, "c", at, composing.length + 1, composing]);
    }
    if (output !== reading) {
      for (let c = 0; c < conv; c++) {
        key(260);
        ev.push([t, "c", at, composing.length, c === conv - 1 ? output : output.slice(0, -1) + "々"]);
        composing = c === conv - 1 ? output : output.slice(0, -1) + "々";
      }
    }
    key(200);
    ev.push([t, "m", output, t - start, output !== reading ? conv : 0]);
    text = text.slice(0, at) + output;
    // 言い回しを一度書き直す
    if (i === 25) {
      t += 1800;
      for (let d = 0; d < 6; d++) {
        key(120);
        ev.push([t, "d", text.length - 1, 1]);
        text = text.slice(0, -1);
      }
      const redo = "午後のことだ";
      t += 1500;
      const at2 = text.length;
      let comp = "";
      for (const kana of "ごごのことだ") {
        key();
        key();
        comp += kana;
        ev.push([t, "c", at2, comp.length - 1, comp]);
      }
      key(260);
      ev.push([t, "c", at2, comp.length, redo]);
      key(200);
      ev.push([t, "m", redo, 2600, 1]);
      text += redo;
    }
    // 次の言葉を考える時間
    t += Math.round(300 + r() * 1400);
  });
  return ev;
}
