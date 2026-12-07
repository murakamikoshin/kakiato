import type { AnchorHTMLAttributes, ReactNode } from "react";
import { toHash } from "../../artifact/shims/link";
import { SITE } from "./site";

/** 拡張機能のページから、公開中のカキアトへ飛ばす */
export default function Link({ href, children, ...rest }: { href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a href={SITE + toHash(href)} target="_blank" rel="noreferrer" {...rest}>
      {children}
    </a>
  );
}
