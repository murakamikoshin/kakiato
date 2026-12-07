import type { Metadata } from "next";
import { ProsePage } from "@/components/prose-page";

export const metadata: Metadata = { title: "特定商取引法に基づく表記" };

const ROWS: [string, string][] = [
  ["販売事業者", "［運営者の氏名］"],
  ["運営責任者", "［運営者の氏名］"],
  ["所在地", "請求があった場合に遅滞なく開示します"],
  ["電話番号", "請求があった場合に遅滞なく開示します"],
  ["メールアドレス", "［問い合わせ用のメールアドレス］"],
  ["販売価格", "Proプラン 月額480円（税込）"],
  ["商品代金以外の必要料金", "インターネット接続にかかる通信料"],
  ["支払方法", "クレジットカード（Stripe）"],
  ["支払時期", "申込時に初回分、以降は毎月の更新日に自動で請求"],
  ["提供時期", "決済完了後すぐに利用できます"],
  ["解約・返金", "設定画面からいつでも解約できます。解約後は次回更新日以降の請求を停止します。デジタルサービスの性質上、日割りを含む返金は行いません"],
  ["動作環境", "最新版の Chrome・Edge・Safari・Firefox、iOS 17 以降の Safari、Android の Chrome"],
];

export default function Tokushoho() {
  return (
    <ProsePage title="特定商取引法に基づく表記" updated="2026年12月7日">
      <dl className="border-b border-line">
        {ROWS.map(([k, v]) => (
          <div key={k} className="grid gap-1 border-t border-line py-4 sm:grid-cols-[12rem_1fr]">
            <dt className="font-medium">{k}</dt>
            <dd className="text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
    </ProsePage>
  );
}
