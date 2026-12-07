import Link from "next/link";

export function NotConfigured() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24">
      <h1 className="font-mincho text-title font-semibold">準備中です</h1>
      <p className="mt-3 leading-relaxed text-ink-2">
        サーバーの設定（Supabase）がまだ済んでいないため、この画面は使えません。README の「セットアップ」を参照してください。
      </p>
      <Link href="/" className="mt-6 inline-block text-rokusho underline underline-offset-4">
        トップへ戻る
      </Link>
    </div>
  );
}
