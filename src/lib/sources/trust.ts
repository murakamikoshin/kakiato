/**
 * 出典として認めるサイト。
 * あとから自分で中身を作れない場所だけ。ブログ・note・個人サイトは「書き手が挙げた資料」として載せるが、注意は消さない。
 * 足すときは、ドメインの末尾で一致させる（例 "nhk.or.jp" は "www3.nhk.or.jp" も含む）。
 */
const TRUSTED_SUFFIXES = [
  // 国・自治体・法令
  "go.jp",
  "lg.jp",
  "e-gov.go.jp",
  // 大学・研究機関・論文
  "ac.jp",
  "jst.go.jp",
  "nii.ac.jp",
  "ndl.go.jp",
  // 報道
  "nhk.or.jp",
  "asahi.com",
  "mainichi.jp",
  "yomiuri.co.jp",
  "nikkei.com",
  "sankei.com",
  "tokyo-np.co.jp",
  "kyodonews.jp",
  "jiji.com",
  // 古典・辞書
  "aozora.gr.jp",
  "kotobank.jp",
];

export type SourceKind = "trusted" | "wikipedia" | "other";

export function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

export function classifySource(url: string): SourceKind | null {
  const host = hostOf(url);
  if (!host) return null;
  if (/^[a-z-]+\.(m\.)?wikipedia\.org$/.test(host)) return "wikipedia";
  if (TRUSTED_SUFFIXES.some((s) => host === s || host.endsWith("." + s))) return "trusted";
  return "other";
}

export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  trusted: "確認できる出典",
  wikipedia: "Wikipedia（書き始める前の版）",
  other: "書き手が挙げた資料",
};

/** 一度に挙げられる参考資料の数 */
export const MAX_SOURCES = 5;
