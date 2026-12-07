import { getCertificate } from "@/lib/certificate";
import { num } from "@/lib/format";

export const revalidate = 86400;

/** 全角は1文字=フォントサイズ、半角は約0.6文字として幅を見積もる */
function textWidth(s: string, size: number) {
  return Array.from(s).reduce((w, ch) => w + (/[\x20-\x7e]/.test(ch) ? size * 0.6 : size), 0);
}

/** ブログなどに貼るバッジ（左：ロゴ、右：文字数） */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCertificate(slug);
  const right = c ? `執筆記録 ${num(c.metrics.charCount)}字` : "記録が見つかりません";
  const pillW = Math.ceil(textWidth(right, 12) + 24);
  const pillX = 104;
  const w = pillX + pillW + 4;
  const h = 32;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="カキアト ${right}">
<rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${h / 2 - 0.75}" fill="#ffffff" stroke="#2f6f62" stroke-width="1.5"/>
<g transform="translate(11 8)">
  <rect x="0.5" y="0.5" width="15" height="15" fill="#fff" stroke="#2f6f62"/>
  <path d="M0.5 5.5H15.5M0.5 10.5H15.5M5.5 0.5V15.5M10.5 0.5V15.5" stroke="#b8d3ca"/>
  <rect x="5.5" y="5.5" width="5" height="5" fill="#2f6f62"/>
</g>
<text x="33" y="20.5" font-family="Hiragino Mincho ProN, Yu Mincho, Noto Serif JP, serif" font-size="13" font-weight="600" letter-spacing="1" fill="#1e2533">カキアト</text>
<path d="M96 9V23" stroke="#b8d3ca" stroke-width="1.5"/>
<rect x="${pillX}" y="4" width="${pillW}" height="24" rx="12" fill="${c ? "#2f6f62" : "#7a8190"}"/>
<text x="${pillX + pillW / 2}" y="20" text-anchor="middle" font-family="Hiragino Sans, Noto Sans JP, sans-serif" font-size="12" font-weight="600" fill="#ffffff">${right}</text>
</svg>`;
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
    status: c ? 200 : 404,
  });
}
