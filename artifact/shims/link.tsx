import type { AnchorHTMLAttributes, ReactNode } from "react";

/** Next.js のパスを、アーティファクト内のハッシュに変換する */
export function toHash(href: string): string {
  if (href.startsWith("#") || /^https?:/.test(href)) return href;
  const [path, frag] = href.split("#");
  if (!path || path === "/") return frag ? `#${frag}` : "#home";
  const p = path.replace(/^\//, "").replace(/\?.*$/, "");
  if (p.startsWith("for/")) return `#for-${p.slice(4)}`;
  if (p === "dashboard" || p === "login") return "#mine";
  if (p.startsWith("legal/")) return `#${p.slice(6)}`;
  return `#${p.replace(/\//g, "-")}`;
}

export default function Link({ href, children, ...rest }: { href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a href={toHash(href)} {...rest}>
      {children}
    </a>
  );
}
