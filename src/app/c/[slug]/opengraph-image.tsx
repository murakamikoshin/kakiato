import { ImageResponse } from "next/og";
import { getCertificate } from "@/lib/certificate";
import { formatDuration, num } from "@/lib/format";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "カキアト 執筆記録";

/** 必要な文字だけを含む日本語フォントを取得する */
async function loadFont(text: string, weight: 400 | 600): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@${weight}&text=${encodeURIComponent(text)}`,
    ).then((r) => r.text());
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    return url ? await fetch(url).then((r) => r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

export default async function OgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCertificate(slug);
  const title = (c?.title || "無題").slice(0, 40);
  const lines = c
    ? [
        [`${num(c.metrics.charCount)}`, "文字"],
        [formatDuration(c.metrics.activeMs), "実際に書いた時間"],
        [`${c.metrics.pasteCount}`, "ペースト"],
        [`${num(c.metrics.imeCommits)}`, "変換の確定"],
      ]
    : [];
  const text = `カキアトの執筆記録${title}${lines.flat().join("")}0123456789,時間分秒回`;
  const [regular, bold] = await Promise.all([loadFont(text, 400), loadFont(text, 600)]);
  const fonts = [
    ...(regular ? [{ name: "Serif", data: regular, weight: 400 as const }] : []),
    ...(bold ? [{ name: "Serif", data: bold, weight: 600 as const }] : []),
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f4f5f1", padding: 72, fontFamily: "Serif", color: "#1e2533" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 600 }}>
          <div style={{ width: 40, height: 40, border: "2px solid #2f6f62", display: "flex", alignItems: "center", justifyContent: "center", background: "#fff" }}>
            <div style={{ width: 14, height: 14, background: "#2f6f62" }} />
          </div>
          カキアトの執筆記録
        </div>
        <div style={{ marginTop: 56, fontSize: 64, fontWeight: 600, lineHeight: 1.3, display: "flex" }}>{title}</div>
        <div style={{ marginTop: "auto", display: "flex", gap: 56, borderTop: "2px solid #b8d3ca", paddingTop: 36 }}>
          {lines.map(([v, l]) => (
            <div key={l} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 48, fontWeight: 600 }}>{v}</div>
              <div style={{ fontSize: 24, color: "#4a5262" }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
