import Link from "next/link";
import { LogoMark } from "./logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm text-ink-2 sm:grid-cols-[1fr_auto]">
        <div className="flex items-start gap-3">
          <LogoMark size={22} />
          <p className="max-w-md leading-relaxed">
            書いた証は、文章を書いた過程を記録して見せるためのエディタです。記録はAIを使っていないことを保証するものではありません。
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="サイト情報">
          <Link href="/pricing" className="hover:text-ink">料金</Link>
          <Link href="/legal/terms" className="hover:text-ink">利用規約</Link>
          <Link href="/legal/privacy" className="hover:text-ink">プライバシーポリシー</Link>
          <Link href="/legal/tokushoho" className="hover:text-ink">特定商取引法に基づく表記</Link>
        </nav>
      </div>
    </footer>
  );
}
