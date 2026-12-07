import QRCode from "qrcode";
import { emblem } from "@/lib/badge";
import { formatDuration, num } from "@/lib/format";
import type { Metrics } from "@/lib/log/types";

const W = 1600;
const H = 1132;
const C = { ink: "#1e2533", ink2: "#4a5262", ink3: "#7a8190", rokusho: "#2f6f62", rule: "#b8d3ca" };
const SERIF = '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif';

function svgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

/** 文字を幅に収めて折り返す */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const ch of Array.from(text)) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      lines.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** 賞状型の証明書カードを PNG で作る */
export async function renderCardPng(o: {
  title: string;
  author: string;
  metrics: Metrics;
  publishedAt: string;
  url: string;
  recordId: string;
  sample?: boolean;
}): Promise<Blob> {
  await Promise.all([document.fonts.load(`700 40px "Noto Serif JP"`), document.fonts.load(`400 20px "Noto Serif JP"`)]).catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  // 枠：太線＋細線、上下に原稿用紙の罫
  ctx.strokeStyle = C.rokusho;
  ctx.lineWidth = 6;
  ctx.strokeRect(31, 31, W - 62, H - 62);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(44, 44, W - 88, H - 88);
  ctx.strokeStyle = C.rule;
  ctx.lineWidth = 1;
  for (const y of [62, 72, H - 72, H - 62]) {
    ctx.beginPath();
    ctx.moveTo(45, y + 0.5);
    ctx.lineTo(W - 45, y + 0.5);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = C.ink;
  ctx.font = `700 68px ${SERIF}`;
  ctx.letterSpacing = "28px";
  ctx.fillText("執筆記録証明書", W / 2 + 14, 205);
  ctx.letterSpacing = "6px";
  ctx.font = `400 22px ${SERIF}`;
  ctx.fillStyle = C.ink3;
  ctx.fillText("Certificate of Writing Process", W / 2 + 3, 250);
  ctx.letterSpacing = "0px";

  // 左：エンブレム
  const em = await svgImage(emblem(num(o.metrics.charCount), 300));
  ctx.drawImage(em, 140, 360, 300, 300);
  ctx.fillStyle = C.rule;
  ctx.fillRect(506, 330, 2, 380);

  // 右：書き手・文言・作品名・数字
  ctx.textAlign = "left";
  const x = 572;
  ctx.fillStyle = C.ink;
  ctx.font = `700 46px ${SERIF}`;
  ctx.fillText(o.author, x, 382);
  ctx.font = `400 26px ${SERIF}`;
  ctx.fillStyle = C.ink2;
  wrap(ctx, "以下の文章を、カキアトのエディタで白紙から書き上げたことを記録により証明します。", 880).forEach((l, i) =>
    ctx.fillText(l, x, 444 + i * 44),
  );
  ctx.fillStyle = C.ink;
  ctx.font = `700 34px ${SERIF}`;
  ctx.fillText(`「${(o.title || "無題").slice(0, 30)}」`, x - 10, 560);
  ctx.fillStyle = C.rule;
  ctx.fillRect(x, 604, 888, 1.5);
  const stats: [string, string][] = [
    ["文字数", `${num(o.metrics.charCount)}字`],
    ["実際に書いた時間", formatDuration(o.metrics.activeMs)],
    ["打鍵数", `${num(o.metrics.keystrokes)}回`],
    ["ペースト", `${o.metrics.pasteCount}回`],
  ];
  let sx = x;
  for (const [k, v] of stats) {
    ctx.font = `400 19px ${SERIF}`;
    ctx.fillStyle = C.ink3;
    ctx.fillText(k, sx, 652);
    ctx.font = `700 34px ${SERIF}`;
    ctx.fillStyle = C.ink;
    ctx.fillText(v, sx, 698);
    sx += Math.max(ctx.measureText(v).width, 150) + 44;
  }

  // 下：公開日・記録番号・QR
  const date = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric" }).format(
    new Date(o.publishedAt),
  );
  const foot = (label: string, value: string, fx: number) => {
    ctx.font = `700 22px ${SERIF}`;
    ctx.fillStyle = C.ink;
    ctx.fillText(label, fx, 1022);
    const lw = ctx.measureText(label).width;
    ctx.font = `400 22px ${SERIF}`;
    ctx.fillStyle = C.ink2;
    ctx.fillText(value, fx + lw + 16, 1022);
    return fx + lw + 16 + ctx.measureText(value).width + 56;
  };
  let fx = foot("公開日", date, 142);
  fx = foot("記録番号", o.recordId, fx);
  if (o.sample) {
    ctx.fillStyle = C.rokusho;
    ctx.fillText("見本（架空の記録）", fx, 1022);
  }
  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, o.url, { margin: 0, width: 124, color: { dark: C.ink, light: "#ffffff" } });
  ctx.drawImage(qr, W - 142 - 124, 880, 124, 124);
  ctx.textAlign = "center";
  ctx.font = `400 16px ${SERIF}`;
  ctx.fillStyle = C.ink3;
  ctx.fillText("記録を確認する", W - 142 - 62, 1030);

  return new Promise((r) => canvas.toBlob((b) => r(b!), "image/png"));
}
