import type { Metadata, Viewport } from "next";
import { env } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: "カキアト — 書いた跡ごと、文章を渡す", template: "%s | カキアト" },
  description:
    "入力・変換・書き直しを記録して、白紙から完成までを再生できる証明書にする執筆エディタ。",
  openGraph: { siteName: "カキアト", locale: "ja_JP", type: "website" },
};

export const viewport: Viewport = { themeColor: "#f4f5f1" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
