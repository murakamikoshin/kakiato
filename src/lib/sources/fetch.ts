import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { htmlToText } from "./match";
import { classifySource, hostOf, type SourceKind } from "./trust";

/** 社内ネットワークやこのサーバー自身のアドレスは読みに行かない */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

const MAX_BYTES = 3_000_000;
const MAX_PDF_BYTES = 15_000_000;
const TIMEOUT_MS = 8000;

async function safeGet(url: string, hops = 0): Promise<{ text: string; contentType: string; bytes?: Uint8Array } | null> {
  const host = hostOf(url);
  if (!host || hops > 3) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "manual",
      signal: ctrl.signal,
      headers: { "user-agent": "KakiatoSourceCheck/1.0 (+https://kakiato.jp)", accept: "text/html,text/plain;q=0.9,application/pdf;q=0.8" },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      return loc ? safeGet(new URL(loc, url).toString(), hops + 1) : null;
    }
    if (!res.ok || !res.body) return null;
    const contentType = res.headers.get("content-type") ?? "";
    const isPdf = /application\/pdf/.test(contentType);
    if (!isPdf && !/text\/(html|plain)|application\/(xhtml\+xml|json)/.test(contentType)) return null;
    const limit = isPdf ? MAX_PDF_BYTES : MAX_BYTES;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        ctrl.abort();
        return null;
      }
      chunks.push(value);
    }
    const buf = Buffer.concat(chunks);
    if (isPdf) return { text: "", contentType, bytes: new Uint8Array(buf) };
    const charset = /charset=([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.toString("latin1"))?.[1] ?? "utf-8";
    let text: string;
    try {
      text = new TextDecoder(charset.toLowerCase()).decode(buf);
    } catch {
      text = new TextDecoder("utf-8").decode(buf);
    }
    return { text, contentType };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** PDF から文字を取り出す（画像だけのPDFは読めない） */
async function pdfToText(bytes: Uint8Array): Promise<string | null> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}

/** Wikipedia は、書き始める前の時点の版の本文を取る（あとから書き足された文章は認めない） */
async function wikipediaBefore(url: string, before: Date): Promise<string | null> {
  const u = new URL(url);
  const lang = u.hostname.split(".")[0];
  const title = decodeURIComponent(u.pathname.replace(/^\/wiki\//, ""));
  if (!title || title === u.pathname) return null;
  const api = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=revisions&rvlimit=1&rvdir=older&rvprop=ids|timestamp&rvstart=${encodeURIComponent(before.toISOString())}&redirects=1&titles=${encodeURIComponent(title)}`;
  const r = await safeGet(api);
  if (!r) return null;
  try {
    const pages = JSON.parse(r.text).query?.pages ?? {};
    const rev = (Object.values(pages)[0] as { revisions?: { revid: number }[] } | undefined)?.revisions?.[0];
    if (!rev) return null;
    const html = await safeGet(`https://${lang}.wikipedia.org/w/index.php?oldid=${rev.revid}&action=render`);
    return html ? htmlToText(html.text) : null;
  } catch {
    return null;
  }
}

export interface FetchedSource {
  url: string;
  kind: SourceKind;
  /** 取得できた本文（取れなかったら null） */
  text: string | null;
}

export async function fetchSource(url: string, writingStartedAt: Date): Promise<FetchedSource | null> {
  const kind = classifySource(url);
  if (!kind) return null;
  if (kind === "wikipedia") return { url, kind, text: await wikipediaBefore(url, writingStartedAt) };
  const r = await safeGet(url);
  if (!r) return { url, kind, text: null };
  if (r.bytes) return { url, kind, text: await pdfToText(r.bytes) };
  return { url, kind, text: /html|xml/.test(r.contentType) ? htmlToText(r.text) : r.text };
}
