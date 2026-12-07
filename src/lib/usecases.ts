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
    hint: "なろう・カクヨムなどの作品に",
    side: "writer",
    available: true,
    heading: "手で書いた小説だと、読者に見せる",
    lead: "AI利用申告で「不使用」を選んだ作品の裏付けに。",
    points: ["書いている様子を早送りで再生", "書き直しの跡が数字で残る", "URLとバッジをあらすじに貼れる"],
    placeholder: "書き出しの一文から",
  },
  {
    id: "writer",
    label: "仕事の原稿",
    hint: "納品する記事に",
    side: "writer",
    available: true,
    heading: "「AIっぽい」と言われたら、書いた過程で答える",
    lead: "書いた時間、打鍵数、ペーストの有無を、納品時にURLで渡せます。",
    points: ["納品メッセージにURLを添えるだけ", "本文を伏せて記録だけ見せられる", "空白を除いた文字数を常に表示"],
    placeholder: "記事のタイトルを決めたら、本文をここに",
  },
  {
    id: "essay",
    label: "作文・レポート",
    hint: "提出物を自分で書いたことを示す",
    side: "writer",
    available: true,
    heading: "書いた過程ごと提出する作文",
    lead: "作文・感想文・志望理由書を書いて、提出先にURLを渡せます。",
    points: ["登録なしで書ける", "原稿用紙の枚数を表示", "提出先は書いている様子を再生できる"],
    placeholder: "題名を決めて、書き出しから",
  },
  {
    id: "contest",
    label: "コンテスト主催",
    hint: "応募作の書き方をまとめて確認",
    side: "org",
    available: false,
    heading: "応募作の書き方を、まとめて確認する",
    lead: "今の応募フォームに「証明書URL」欄を足すだけで、記録を一覧で確認できます。",
    points: ["応募フォームはそのまま", "注意が必要な作品がすぐわかる", "募集期間だけ契約できる"],
    placeholder: "",
  },
  {
    id: "exam",
    label: "選考・試験に使う",
    hint: "小論文やESを、録画つきで",
    side: "org",
    available: true,
    heading: "録画つきで受けられる作文試験",
    lead: "お題と制限時間を決めてURLを配るだけ。受験者は画面・顔・手元を録画しながら書き、主催者は録画と書いた過程をまとめて確認できます。",
    points: ["お題は書き始めるまで見えない", "画面全体・顔・手元（スマホ）を録画", "手の動きと打鍵の記録を自動で照合", "貼り付けはできない"],
    placeholder: "",
  },
  {
    id: "all",
    label: "まだ決めていない",
    hint: "まず試してみる",
    side: "writer",
    available: true,
    heading: "書いた過程を、そのまま見せるエディタ",
    lead: "書いている間の操作を自動で記録し、誰でも見られる証明書にします。",
    points: ["登録なしで書ける", "再生と数字を1ページに", "月3件まで無料"],
    placeholder: "思いついたことから",
  },
];

export function getUseCase(id: string | null | undefined): UseCase | undefined {
  return USE_CASES.find((u) => u.id === id);
}
