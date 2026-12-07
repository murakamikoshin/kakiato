import type { LogEvent } from "./types";

/**
 * 本文の文字が「どう入ったか」を確かめる。
 *
 * 記録は書き手のブラウザで作られるので、形式さえ合っていれば作り話の記録も送れてしまう。
 * そこで、本物のエディタではありえない入り方をした文字を数える。
 * - やり直し（u）で、一度も本文になかった文字が入った
 * - 変換中の読みが、打鍵1回で何文字も一気に伸びた
 * - 打った読みより、確定した文字のほうがずっと長い（予測変換・単語登録で文を丸ごと出す）
 * - 確定した文字のかなが、打った読みに含まれていない（読みと無関係な文字が出た）
 * - 変換中のまま確定せずに本文に残った
 * - 日本語入力を通らずに入った日本語（1文字ずつでも合計する）
 */
export interface Provenance {
  /** 本文に入った文字の合計（削除されたものも含む） */
  inserted: number;
  undoUnverified: number;
  readingJump: number;
  predicted: number;
  readingMismatch: number;
  uncommitted: number;
  directJapanese: number;
  /** 日本語入力で確定した文字数と、そのために打った鍵の数 */
  committed: number;
  committedKeys: number;
  /** 削除して同じ文字列を打ち直した回数と文字数（4文字以上） */
  retypedSame: number;
  /** 変換中に読みを消した回数（打ち間違いの直し） */
  compositionBacks: number;
  /** 自分で消した（切り取った）文章を貼り直した文字数と、その時刻 */
  ownPaste: number;
  ownPasteAt: Set<number>;
  retypedSameChars: number;
  at: Record<"undo" | "jump" | "predicted" | "mismatch" | "direct" | "retype", number[]>;
}

// 変換前の読みに出てよい文字：ひらがな・カタカナ・長音・ローマ字の打ちかけ・句読点
const KANA = /^[ぁ-ゟ゠-ヿーa-zA-Z'、。「」・！？!?,.-]*$/u;
const KANJI = /[\u3400-\u9fff々〆]/gu;
const KANA_CHAR = /[ぁ-ゟ゠-ヿ]/gu;
const JA = /[぀-ヿ㐀-鿿]/u;
const HIRA = /[ぁ-ゖ]/gu;

function toHira(s: string) {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** a の文字が、順番どおりに b の中にあるか */
function isSubsequence(a: string[], b: string): boolean {
  let j = 0;
  for (const c of a) {
    j = b.indexOf(c, j);
    if (j < 0) return false;
    j++;
  }
  return true;
}

export function traceProvenance(events: readonly LogEvent[]): Provenance {
  const p: Provenance = {
    inserted: 0,
    undoUnverified: 0,
    readingJump: 0,
    predicted: 0,
    readingMismatch: 0,
    uncommitted: 0,
    directJapanese: 0,
    committed: 0,
    committedKeys: 0,
    retypedSame: 0,
    compositionBacks: 0,
    ownPaste: 0,
    ownPasteAt: new Set(),
    retypedSameChars: 0,
    at: { undo: [], jump: [], predicted: [], mismatch: [], direct: [], retype: [] },
  };

  let doc = "";
  // これまでに本文から消えた文字（やり直しで戻ってよい文字）
  let graveyard = "";
  // 変換中の状態
  let comp: { reading: string; last: string; keys: number; jumps: number; converted: boolean; live: boolean; backs: number; start: number; len: number } | null = null;
  let keysSinceCommit = 0;
  // 直前に消したまとまり（同じ文字列の打ち直しを見る）
  let lastDeleted: { text: string; t: number } | null = null;
  let retypeBuf = "";

  const apply = (from: number, len: number, text: string, uncommitted = false) => {
    const removed = doc.slice(from, from + len);
    // 確定していない変換候補は「本文にあった文字」に入れない（元に戻すで戻してよい文字ではない）
    if (removed && !uncommitted) graveyard += "\u0000" + removed;
    doc = doc.slice(0, from) + text + doc.slice(from + len);
    return removed;
  };

  const checkRetype = (t: number, text: string) => {
    if (!lastDeleted) return;
    retypeBuf += text;
    if (retypeBuf.length >= lastDeleted.text.length) {
      if (retypeBuf.startsWith(lastDeleted.text) && lastDeleted.text.length >= 4 && t - lastDeleted.t < 60_000) {
        p.retypedSame++;
        p.retypedSameChars += lastDeleted.text.length;
        p.at.retype.push(lastDeleted.t);
      }
      lastDeleted = null;
      retypeBuf = "";
    }
  };

  for (const e of events) {
    const [t, op] = e;
    switch (op) {
      case "k":
        keysSinceCommit++;
        if (comp) comp.keys++;
        break;
      case "c": {
        const [, , from, len, inserted] = e;
        const removedNow = apply(from, len, inserted, true);
        // 漢字は、そこにあった読み（かな）を置き換えて出てくる。何もないところに漢字が増えるのはおかしい
        const kIn = (inserted.match(KANJI) ?? []).length;
        const kOut = (removedNow.match(KANJI) ?? []).length;
        const kanaOut = (removedNow.match(KANA_CHAR) ?? []).length;
        if (kIn - kOut > kanaOut) {
          p.readingMismatch += kIn - kOut - kanaOut;
          p.at.mismatch.push(t);
        }
        if (!comp) comp = { reading: "", last: "", keys: keysSinceCommit, jumps: 0, converted: false, live: false, backs: 0, start: from, len: 0 };
        // 記録は差分だけのこともあるので、変換中の文字列は本文から組み立て直す
        const end = Math.max(comp.start + comp.len, from + len);
        const start = Math.min(comp.start, from);
        comp.start = start;
        comp.len = end - start - len + inserted.length;
        const text = doc.slice(comp.start, comp.start + comp.len);
        const grow = [...text].length - [...comp.last].length;
        if (!KANA.test(text)) {
          // 変換したあとにさらに伸びる＝打ちながら自動で漢字にする「ライブ変換」
          if (comp.converted && grow > 0) comp.live = true;
          comp.converted = true;
        } else {
          if (comp.converted && grow > 0) comp.live = true;
          // 読みは打鍵ごとに1〜2文字ずつ伸びる（ローマ字の「n」や「っ」で2文字）
          if (KANA.test(comp.last) && grow > 2) comp.jumps += grow;
          if (!comp.converted) comp.reading = text;
        }
        if (grow < 0 && KANA.test(text) && KANA.test(comp.last)) comp.backs++;
        comp.last = text;
        break;
      }
      case "m": {
        const [, , text] = e;
        const chars = [...text.replace(/\s/g, "")];
        p.committed += chars.length;
        p.inserted += chars.length;
        if (comp) {
          p.committedKeys += comp.keys;
          const reading = toHira(comp.reading.replace(/[a-zA-Z]/g, ""));
          const readLen = [...reading].length;
          if (comp.jumps > 0) {
            p.readingJump += Math.min(chars.length, comp.jumps);
            p.at.jump.push(t);
          }
          // ライブ変換では読みがそのまま残らないので、読みとの突き合わせはしない
          if (comp.live) {
            comp = null;
            keysSinceCommit = 0;
            checkRetype(t, text);
            break;
          }
          // 読みより長い確定（漢字は読みより短くなるのがふつう）
          const excess = chars.length - Math.max(readLen, 1);
          if (excess >= 1) {
            p.predicted += excess;
            p.at.predicted.push(t);
          }
          // 確定した文字の中のひらがな（送りがな・助詞）は、読みの中に順番どおりにあるはず
          const hira = toHira(text).match(HIRA) ?? [];
          if (readLen === 0 ? JA.test(text) : !isSubsequence(hira, reading)) {
            p.readingMismatch += chars.length;
            p.at.mismatch.push(t);
          }
        } else if (JA.test(text)) {
          // 変換中の記録がないまま確定だけがある
          p.readingMismatch += chars.length;
          p.at.mismatch.push(t);
        }
        if (comp) p.compositionBacks += comp.backs;
        comp = null;
        keysSinceCommit = 0;
        checkRetype(t, text);
        break;
      }
      case "t": {
        const [, , from, len, text] = e;
        apply(from, len, text);
        comp = null;
        const n = [...text.replace(/\s/g, "")].length;
        p.inserted += n;
        const ja = (text.match(new RegExp(JA.source, "gu")) ?? []).length;
        if (ja) {
          p.directJapanese += ja;
          p.at.direct.push(t);
        }
        checkRetype(t, text);
        break;
      }
      case "d": {
        const [, , from, len] = e;
        const inComp = !!comp && from >= comp.start && from + len <= comp.start + comp.len;
        const removed = apply(from, len, "", inComp);
        if (comp) {
          // 変換中の読みを消した
          comp.len = Math.max(0, comp.len - len);
          comp.last = doc.slice(comp.start, comp.start + comp.len);
          comp.backs++;
          break;
        }
        if (lastDeleted && t - lastDeleted.t < 1500 && retypeBuf === "") lastDeleted = { text: removed + lastDeleted.text, t };
        else lastDeleted = { text: removed, t };
        retypeBuf = "";
        break;
      }
      case "u": {
        const [, , from, len, text] = e;
        const inserted = text.replace(/\s/g, "");
        if (inserted && !graveyard.includes(text)) {
          p.undoUnverified += [...inserted].length;
          p.at.undo.push(t);
        }
        apply(from, len, text);
        comp = null;
        break;
      }
      case "p":
      case "o":
      case "x": {
        const [, , from, len, text] = e;
        if (op !== "x" && text.length >= 2 && graveyard.includes(text)) {
          p.ownPaste += text.length;
          p.ownPasteAt.add(t);
        }
        apply(from, len, text);
        comp = null;
        p.inserted += [...text.replace(/\s/g, "")].length;
        break;
      }
    }
  }
  // 本文の日本語のうち、確定・直接入力・ペーストなど、どの入り方でも説明できない分
  // （変換中の文字だけで本文を作り、一度も確定しなかった場合など）
  const jaIn = (s: string) => (s.match(new RegExp(JA.source, "gu")) ?? []).length;
  let accounted = 0;
  for (const e of events) {
    if (e[1] === "m") accounted += jaIn(e[2]);
    else if (e[1] === "t" || e[1] === "p" || e[1] === "o" || e[1] === "x" || e[1] === "u") accounted += jaIn(e[4] as string);
  }
  p.uncommitted = Math.max(0, jaIn(doc) - accounted);
  return p;
}
