export type UseCaseId = "novel" | "writer" | "essay" | "contest" | "exam" | "all";

export interface UseCase {
  id: UseCaseId;
  /** トップ画面の選択肢 */
  label: string;
  /** 選択肢の下の一行 */
  hint: string;
  /** 書く側（すぐ使える）か、団体側（準備中）か */
  side: "writer" | "org";
  available: boolean;
  /** 用途別ページの見出しと説明 */
  heading: string;
  lead: string;
  points: string[];
  /** 執筆画面のプレースホルダー */
  placeholder: string;
}

export const USE_CASES: UseCase[] = [
  {
    id: "novel",
    label: "小説を書く",
    hint: "なろう・カクヨムなどに載せる作品に、執筆記録を添える",
    side: "writer",
    available: true,
    heading: "自分の手で書いた小説だと、読者に見せられる",
    lead: "白紙から完成までの書き方をそのまま記録して、あらすじやXに貼れる証明書にします。投稿サイトのAI利用申告で「不使用」を選んだ作品の裏付けになります。",
    points: [
      "書いている様子を早送りで再生できる",
      "変換し直した回数や書き直しの跡が数字で残る",
      "証明書のURLとバッジを、あらすじやプロフィールに貼れる",
    ],
    placeholder: "書き出しの一文から",
  },
  {
    id: "writer",
    label: "仕事の原稿",
    hint: "納品する記事に、書いた過程の記録を付ける",
    side: "writer",
    available: true,
    heading: "「AIっぽい」と言われたときに、書いた過程で答えられる",
    lead: "記事を書いた時間、打鍵数、ペーストの有無を記録して、納品時にURLで渡せます。文字数は納品基準に合わせて数えます。",
    points: [
      "納品メッセージに証明書のURLを添えるだけ",
      "本文を公開しない設定もできる（記録だけを見せる）",
      "全角・空白を除いた文字数をいつでも確認できる",
    ],
    placeholder: "記事のタイトルを決めたら、本文をここに",
  },
  {
    id: "essay",
    label: "作文・レポート",
    hint: "提出物を自分で書いたことを、先生や審査員に示す",
    side: "writer",
    available: true,
    heading: "書いた過程ごと提出できる作文",
    lead: "作文・感想文・志望理由書などを書いて、提出先に証明書のURLを渡せます。原稿用紙換算の枚数も表示します。",
    points: [
      "登録なしで、すぐに書き始められる",
      "原稿用紙（400字）換算で何枚かがわかる",
      "提出先は、書いている様子を早送りで確認できる",
    ],
    placeholder: "題名を決めて、書き出しから",
  },
  {
    id: "contest",
    label: "コンテストを主催する",
    hint: "応募作が手で書かれたものか、まとめて確認する",
    side: "org",
    available: false,
    heading: "応募作の書き方を、まとめて確認できるようにします",
    lead: "いまお使いの応募フォームに「証明書URL」の欄を足すだけで、応募作の執筆記録を一覧で確認できる審査画面を準備しています。",
    points: ["応募フォームはそのまま使える", "注意が必要な作品を一覧で見つけられる", "募集期間だけの月額契約"],
    placeholder: "",
  },
  {
    id: "exam",
    label: "選考・試験に使う",
    hint: "志望理由書やESを、時間を決めてその場で書いてもらう",
    side: "org",
    available: false,
    heading: "自宅で受けられる作文試験を準備しています",
    lead: "課題文と制限時間を決めて受験者を招待し、書いた過程ごと採点できる試験モードを準備しています。料金は受験1件ごとです。",
    points: ["課題文の表示と制限時間", "受験者の一括招待", "採点者ごとの画面"],
    placeholder: "",
  },
  {
    id: "all",
    label: "まだ決めていない",
    hint: "まずは試しに書いてみる",
    side: "writer",
    available: true,
    heading: "書いた過程を、そのまま見せられるエディタ",
    lead: "書き始めると、入力・変換・削除・ペーストを自動で記録します。書き終えたら、ログイン不要で見られる証明書を発行できます。",
    points: ["登録なしで書き始められる", "早送り再生と指標を1ページで見せられる", "月3件まで無料"],
    placeholder: "思いついたことから",
  },
];

export function getUseCase(id: string | null | undefined): UseCase | undefined {
  return USE_CASES.find((u) => u.id === id);
}
