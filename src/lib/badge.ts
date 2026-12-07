import { GLYPHS } from "./badge-glyphs";

/**
 * 文字を SVG のパスとして並べる（閲覧側のフォントに左右されないようにする）。
 * 戻り値の width はトラッキング込みの幅。
 */
function text(
  str: string,
  { x, y, size, fill, font = "serif", tracking = 0 }: { x: number; y: number; size: number; fill: string; font?: "serif" | "serifBold"; tracking?: number },
) {
  const s = size / 1000;
  let cx = 0;
  const parts: string[] = [];
  for (const ch of Array.from(str)) {
    if (ch === " ") {
      cx += size * 0.3;
      continue;
    }
    const g = GLYPHS[font][ch];
    if (!g) continue;
    parts.push(`<path transform="translate(${(x + cx).toFixed(2)} ${y}) scale(${s})" d="${g.d}"/>`);
    // 数字とカンマはプロポーショナルに詰める
    const adv = /[0-9]/.test(ch) ? 600 : ch === "," ? 280 : g.w;
    cx += adv * s + tracking;
  }
  return { svg: `<g fill="${fill}">${parts.join("")}</g>`, width: cx - tracking };
}

const C = {
  ink: "#1e2533",
  ink2: "#4a5262",
  rokusho: "#2f6f62",
  rule: "#b8d3ca",
  line: "#c3c7bf",
  white: "#ffffff",
};

const mark = (x: number, y: number, size: number) => {
  const k = size / 15;
  return `<g transform="translate(${x} ${y}) scale(${k})"><rect x="0.5" y="0.5" width="14" height="14" fill="#fff" stroke="${C.rokusho}" stroke-width="${1 / k + 0.2}"/><path d="M0.5 5.17H14.5M0.5 9.83H14.5M5.17 0.5V14.5M9.83 0.5V14.5" stroke="${C.rule}" stroke-width="${0.9 / k + 0.2}"/><rect x="5.17" y="5.17" width="4.66" height="4.66" fill="${C.rokusho}"/></g>`;
};

const wrap = (w: number, h: number, label: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w)}" height="${h}" viewBox="0 0 ${Math.ceil(w)} ${h}" role="img" aria-label="${label}">${body}</svg>`;

/** A：落款（印）＋文字数。枠なしで、署名のように添える */
export function badgeSeal(count: string) {
  const h = 40;
  const label = text("執筆記録", { x: 0, y: 0, size: 10, fill: C.ink2, tracking: 1 });
  const num = text(`${count}字`, { x: 0, y: 0, size: 19, fill: C.ink, font: "serifBold" });
  const tx = 46;
  const seal = `<rect x="1" y="2" width="36" height="36" rx="3" fill="${C.rokusho}"/>`;
  // 2行（上：カキ、下：アト）。横に読める並び
  const row = (chars: string, y: number) =>
    Array.from(chars)
      .map((ch, i) => text(ch, { x: 6 + i * 13, y, size: 12, fill: C.white, font: "serifBold" }).svg)
      .join("");
  const body =
    seal +
    row("カキ", 18) +
    row("アト", 32) +
    label.svg.replace("<g ", `<g transform="translate(${tx} 15)" `) +
    num.svg.replace("<g ", `<g transform="translate(${tx} 35)" `);
  return wrap(tx + Math.max(label.width, num.width) + 2, h, `カキアト 執筆記録 ${count}字`, body);
}

/** B：原稿用紙のマスに文字数を書き込む */
export function badgeGenko(count: string) {
  const cell = 24;
  const chars = Array.from(`${count}字`);
  const h = 32;
  const lx = 30;
  const label1 = text("カキアト", { x: lx, y: 14, size: 11, fill: C.ink, tracking: 1.2 });
  const label2 = text("執筆記録", { x: lx, y: 27, size: 10, fill: C.ink2, tracking: 1.5 });
  const gx = lx + Math.max(label1.width, label2.width) + 10;
  let cells = `<rect x="${gx + 0.5}" y="4.5" width="${chars.length * cell}" height="${cell}" fill="#fff" stroke="${C.rokusho}"/>`;
  chars.forEach((ch, i) => {
    const x = gx + i * cell;
    if (i > 0) cells += `<path d="M${x + 0.5} 5V${4 + cell}" stroke="${C.rule}"/>`;
    const t = text(ch, { x: 0, y: 0, size: 15, fill: C.ink, font: "serifBold" });
    cells += t.svg.replace("<g ", `<g transform="translate(${(x + (cell - t.width) / 2 + 0.5).toFixed(2)} ${4 + cell / 2 + 5.5})" `);
  });
  return wrap(gx + chars.length * cell + 1.5, h, `カキアト 執筆記録 ${count}字`, mark(2, 8, 16) + label1.svg + label2.svg + cells);
}

/** C：細い罫の枠。奥付のように静かに */
export function badgeRule(count: string) {
  const h = 30;
  const name = text("カキアト", { x: 30, y: 19.5, size: 12, fill: C.ink, tracking: 1.5 });
  const sx = 30 + name.width + 12;
  const desc = text("手で書いた", { x: sx + 12, y: 19.5, size: 11, fill: C.ink2, tracking: 0.5 });
  const num = text(`${count}字`, { x: sx + 12 + desc.width + 6, y: 20, size: 14, fill: C.ink, font: "serifBold" });
  const w = sx + 12 + desc.width + 6 + num.width + 12;
  const body =
    `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="2" fill="#fff" stroke="${C.line}"/>` +
    `<path d="M0.5 ${h - 1.5}H${w - 0.5}" stroke="${C.rokusho}" stroke-width="2"/>` +
    mark(10, 7.5, 14) +
    name.svg +
    `<path d="M${sx} 8V${h - 9}" stroke="${C.rule}"/>` +
    desc.svg +
    num.svg;
  return wrap(w, h, `カキアト 手で書いた ${count}字`, body);
}

export const BADGES = { seal: badgeSeal, genko: badgeGenko, rule: badgeRule } as const;
export type BadgeStyle = keyof typeof BADGES;

/** 円に沿って文字を並べる。top=上弧（外向きに読む）、bottom=下弧（左から右に読める向き） */
function arcText(str: string, cx: number, cy: number, r: number, size: number, stepDeg: number, side: "top" | "bottom", fill: string) {
  const chars = Array.from(str);
  const span = (chars.length - 1) * stepDeg;
  return chars
    .map((ch, i) => {
      if (ch === " ") return "";
      const g = GLYPHS.serifBold[ch];
      if (!g) return "";
      const s = size / 1000;
      const w = (/[0-9]/.test(ch) ? 600 : g.w) * s;
      const deg = side === "top" ? -span / 2 + i * stepDeg : 180 + span / 2 - i * stepDeg;
      const rot = side === "top" ? deg : deg - 180;
      const rad = (deg * Math.PI) / 180;
      const x = cx + r * Math.sin(rad);
      const y = cy - r * Math.cos(rad);
      // 文字の中心を円周上に置く（上弧はベースラインを内側、下弧は外側に）
      const dy = side === "top" ? size * 0.36 : size * 0.36;
      return `<path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(2)}) translate(${(-w / 2).toFixed(2)} ${dy.toFixed(2)}) scale(${s})" d="${g.d}"/>`;
    })
    .join("");
}

/** 証明書ページ・証明書カードに載せる印（エンブレム） */
export function emblem(count: string, size = 168) {
  const c = 84;
  const num = text(`${count}字`, { x: 0, y: 0, size: 20, fill: C.ink, font: "serifBold" });
  const body =
    `<circle cx="${c}" cy="${c}" r="81" fill="#fff" stroke="${C.rokusho}" stroke-width="4"/>` +
    `<circle cx="${c}" cy="${c}" r="73" fill="none" stroke="${C.rokusho}" stroke-width="1"/>` +
    `<circle cx="${c}" cy="${c}" r="50" fill="none" stroke="${C.rule}" stroke-width="1"/>` +
    `<g fill="${C.rokusho}">${arcText("カキアト", c, c, 62, 13, 15, "top", C.rokusho)}${arcText("執筆記録", c, c, 62, 13, 15, "bottom", C.rokusho)}</g>` +
    `<circle cx="${c - 57}" cy="${c}" r="2" fill="${C.rokusho}"/><circle cx="${c + 57}" cy="${c}" r="2" fill="${C.rokusho}"/>` +
    mark(c - 15, c - 34, 30) +
    num.svg.replace("<g ", `<g transform="translate(${(c - num.width / 2).toFixed(2)} ${c + 26})" `);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 168 168" role="img" aria-label="カキアト 執筆記録 ${count}字">${body}</svg>`;
}
