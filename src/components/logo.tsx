import Link from "next/link";

/** ロゴ：原稿用紙の1マスに「証」 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="0.5" y="0.5" width="27" height="27" fill="#fff" stroke="var(--color-rokusho)" />
      <path d="M0.5 9.5H27.5M0.5 18.5H27.5M9.5 0.5V27.5M18.5 0.5V27.5" stroke="var(--color-rokusho-rule)" />
      <rect x="9.5" y="9.5" width="9" height="9" fill="var(--color-rokusho)" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-ink" aria-label="カキアト トップへ">
      <LogoMark />
      <span className="font-mincho text-[1.125rem] font-semibold tracking-[0.12em]">カキアト</span>
    </Link>
  );
}
