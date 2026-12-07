import "server-only";
import { readFile } from "node:fs/promises";

/**
 * 画像生成用の日本語フォント。必要な文字だけを Google Fonts から取得する。
 * 取得できない環境（ローカル検証など）では OG_FONT_DIR の noto-serif-{weight}.otf を使う。
 */
export async function loadSerif(text: string, weight: 400 | 600 | 700): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@${weight}&text=${encodeURIComponent(text)}`,
      { signal: AbortSignal.timeout(4000) },
    ).then((r) => r.text());
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    if (url) return await fetch(url).then((r) => r.arrayBuffer());
  } catch {
    /* フォールバックへ */
  }
  const dir = process.env.OG_FONT_DIR;
  if (!dir) return null;
  try {
    const buf = await readFile(`${dir}/noto-serif-${weight}.otf`);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  } catch {
    return null;
  }
}

export async function serifFonts(text: string) {
  const [r, b] = await Promise.all([loadSerif(text, 400), loadSerif(text, 700)]);
  return [
    ...(r ? [{ name: "Serif", data: r, weight: 400 as const, style: "normal" as const }] : []),
    ...(b ? [{ name: "Serif", data: b, weight: 700 as const, style: "normal" as const }] : []),
  ];
}
