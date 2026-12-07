import "server-only";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { emblem } from "@/lib/badge";
import { formatDuration, num } from "@/lib/format";
import type { Metrics } from "@/lib/log/types";
import { serifFonts } from "@/lib/og-font";

export const CARD_SIZE = { width: 1600, height: 1132 };

const C = { paper: "#ffffff", ink: "#1e2533", ink2: "#4a5262", ink3: "#7a8190", rokusho: "#2f6f62", rule: "#b8d3ca", soft: "#e3eeea" };

const dataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

function jstDate(iso: string | null) {
  const d = iso ? new Date(iso) : new Date();
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric" }).format(d);
}

/** 賞状のような証明書カード（PNG）。保存・印刷・SNS投稿用 */
export async function renderCard(opts: {
  title: string;
  author: string;
  metrics: Metrics;
  publishedAt: string | null;
  url: string;
  recordId: string;
  sample?: boolean;
}) {
  const m = opts.metrics;
  const title = (opts.title || "無題").slice(0, 36);
  const stats: [string, string][] = [
    ["文字数", `${num(m.charCount)}字`],
    ["実際に書いた時間", formatDuration(m.activeMs)],
    ["打鍵数", `${num(m.keystrokes)}回`],
    ["ペースト", `${m.pasteCount}回`],
  ];
  const date = jstDate(opts.publishedAt);
  const qr = await QRCode.toString(opts.url, { type: "svg", margin: 0, color: { dark: C.ink, light: "#ffffff" } });
  const allText = `執筆記録証明書CertificateofWritingProcess${title}${opts.author}様がカキアトのエディタで白紙から書き上げたことを記録により証明します以下の文章を${stats.flat().join("")}公開日記録番号記録を確認する見本架空の記録${date}${opts.recordId}0123456789,`;
  const fonts = await serifFonts(allText);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: C.paper, padding: 28, fontFamily: "Serif", color: C.ink }}>
        <div style={{ flex: 1, display: "flex", border: `6px solid ${C.rokusho}`, padding: 10 }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", border: `1.5px solid ${C.rokusho}`, padding: "64px 96px 56px", position: "relative" }}>
            {/* 原稿用紙の罫を上下に */}
            <div style={{ position: "absolute", left: 0, right: 0, top: 18, height: 10, display: "flex", borderTop: `1px solid ${C.rule}`, borderBottom: `1px solid ${C.rule}` }} />
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 18, height: 10, display: "flex", borderTop: `1px solid ${C.rule}`, borderBottom: `1px solid ${C.rule}` }} />

            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 14 }}>
              <div style={{ fontSize: 68, fontWeight: 700, letterSpacing: 28, paddingLeft: 28 }}>執筆記録証明書</div>
              <div style={{ fontSize: 22, color: C.ink3, letterSpacing: 6, marginTop: 10 }}>Certificate of Writing Process</div>
            </div>

            <div style={{ display: "flex", alignItems: "center", marginTop: 64, gap: 64 }}>
              <img src={dataUri(emblem(num(m.charCount), 300))} width={300} height={300} alt="" />
              <div style={{ width: 2, alignSelf: "stretch", background: C.rule, display: "flex" }} />
              <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 46, fontWeight: 700 }}>{opts.author}</div>
                <div style={{ fontSize: 26, color: C.ink2, marginTop: 18, lineHeight: 1.7 }}>
                  以下の文章を、カキアトのエディタで白紙から書き上げたことを記録により証明します。
                </div>
                <div style={{ fontSize: 34, fontWeight: 700, marginTop: 22, display: "flex" }}>{`「${title}」`}</div>
                <div style={{ display: "flex", gap: 44, marginTop: 34, paddingTop: 24, borderTop: `1.5px solid ${C.rule}` }}>
                  {stats.map(([k, v]) => (
                    <div key={k} style={{ display: "flex", flexDirection: "column" }}>
                      <div style={{ fontSize: 19, color: C.ink3 }}>{k}</div>
                      <div style={{ fontSize: 34, fontWeight: 700, marginTop: 2 }}>{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-end", marginTop: "auto", justifyContent: "space-between" }}>
              <div style={{ display: "flex", gap: 56, fontSize: 22 }}>
                <div style={{ display: "flex", gap: 16 }}>
                  <span style={{ fontWeight: 700 }}>公開日</span>
                  <span style={{ color: C.ink2 }}>{date}</span>
                </div>
                <div style={{ display: "flex", gap: 16 }}>
                  <span style={{ fontWeight: 700 }}>記録番号</span>
                  <span style={{ color: C.ink2 }}>{opts.recordId}</span>
                </div>
                {opts.sample && <span style={{ color: C.rokusho }}>見本（架空の記録）</span>}
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <img src={dataUri(qr)} width={124} height={124} alt="" />
                <div style={{ fontSize: 16, color: C.ink3, marginTop: 8 }}>記録を確認する</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...CARD_SIZE, fonts: fonts.length ? fonts : undefined },
  );
}
