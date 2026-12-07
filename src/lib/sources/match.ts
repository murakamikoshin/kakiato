import type { LogEvent } from "@/lib/log/types";

/** 照合用に文字をそろえる（全角半角・空白・改行の違いを無視） */
export function normalize(s: string): string {
  return s.normalize("NFKC").replace(/\s+/g, "").replace(/[“”"]/g, "\"").replace(/[‘’']/g, "'");
}

/** HTMLから本文の文字だけを取り出す */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    // 属性の値に ">" が入っていても途中で切れないように、引用符の中は飛ばす
    .replace(/<(?:"[^"]*"|'[^']*'|[^'">])*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

export interface PasteMatch {
  /** 出典の中に見つかった貼り付けの時刻 */
  citedAt: number[];
  /** 出典ごとの、見つかった文字数 */
  perSource: number[];
}

/**
 * 貼り付け（とドロップ）の文字列が、出典の本文に含まれているかを調べる。
 * 短すぎる貼り付け（4文字未満）は、どこにでもあるので照合しない。
 */
export function matchPastes(events: readonly LogEvent[], sources: readonly string[]): PasteMatch {
  const norm = sources.map(normalize);
  const out: PasteMatch = { citedAt: [], perSource: sources.map(() => 0) };
  for (const e of events) {
    if (e[1] !== "p" && e[1] !== "o") continue;
    const text = normalize(e[4] as string);
    if (text.length < 4) continue;
    const i = norm.findIndex((s) => s.includes(text));
    if (i >= 0) {
      out.citedAt.push(e[0]);
      out.perSource[i] += [...text].length;
    }
  }
  return out;
}
