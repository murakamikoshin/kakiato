import { getCertificate } from "@/lib/certificate";
import { num } from "@/lib/format";

export const revalidate = 86400;

/** ブログなどに貼るバッジ */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCertificate(slug);
  const right = c ? `執筆記録 ${num(c.metrics.charCount)}字` : "記録が見つかりません";
  const rightW = 22 + Array.from(right).length * 12;
  const w = 84 + rightW;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="28" viewBox="0 0 ${w} 28" role="img" aria-label="書いた証 ${right}">
<rect width="${w}" height="28" rx="4" fill="#ffffff" stroke="#b8d3ca"/>
<rect width="84" height="28" rx="4" fill="#2f6f62"/><rect x="78" width="6" height="28" fill="#2f6f62"/>
<text x="42" y="18.5" text-anchor="middle" font-family="Hiragino Mincho ProN, Yu Mincho, Noto Serif JP, serif" font-size="13" font-weight="600" fill="#ffffff">書いた証</text>
<text x="${84 + rightW / 2}" y="18.5" text-anchor="middle" font-family="Hiragino Sans, Noto Sans JP, sans-serif" font-size="12" fill="#1e2533">${right}</text>
</svg>`;
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
    status: c ? 200 : 404,
  });
}
