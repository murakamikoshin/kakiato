import Link from "next/link";
import { Logo } from "./logo";

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <nav aria-label={title}>
      <p className="text-sm font-bold text-ink">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="hover:text-ink">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1fr_auto_auto] md:gap-20">
        <div>
          <Logo />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-3">貼り付けや自動入力は記録で確かめられます。AIの文章を見ながら手で打ち直したかどうかまでは分かりません。</p>
        </div>
        <FooterCol title="サービス" links={[["/demo", "証明書の見本"], ["/pricing", "料金"], ["/dashboard", "自分の文章"]]} />
        <FooterCol
          title="このサイトについて"
          links={[["/legal/terms", "利用規約"], ["/legal/privacy", "プライバシーポリシー"], ["/legal/tokushoho", "特定商取引法に基づく表記"]]}
        />
      </div>
      <p className="border-t border-line py-5 text-center text-xs text-ink-3">© 2026 カキアト</p>
    </footer>
  );
}
