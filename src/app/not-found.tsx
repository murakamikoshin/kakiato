import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-20">
      <Logo />
      <h1 className="mt-12 font-mincho text-title font-semibold">ページが見つかりません</h1>
      <p className="mt-3 leading-relaxed text-ink-2">
        URLが間違っているか、証明書が非公開になった可能性があります。
      </p>
      <Link href="/" className="mt-6 inline-block text-rokusho underline underline-offset-4">
        トップへ戻る
      </Link>
    </div>
  );
}
