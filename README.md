# カキアト（kakiato）

日本語の文章を書いた過程（入力・IME変換・削除・ペースト）を記録して、ログイン不要で見られる証明書（早送り再生と指標）を発行する Web アプリ。

- Next.js 15（App Router）／Tailwind CSS 4／CodeMirror 6
- Supabase（Auth・Postgres・Storage）
- Stripe（Checkout・Customer Portal・Webhook）

## セットアップ

### 1. Supabase

1. プロジェクトを作る。
2. SQL Editor で `supabase/migrations/0001_init.sql` を実行する（テーブル・RLS・関数・`logs` バケットが作られる）。
3. Authentication → Sign In / Providers で次を有効にする。
   - **Allow anonymous sign-ins**（登録せずに書き始めるため）
   - Email（マジックリンク）
   - Google（任意。使う場合は Google Cloud で OAuth クライアントを作る）
   - **Manual linking**（匿名ユーザーを Google に連携するため。Authentication → Settings）
4. Authentication → URL Configuration
   - Site URL：本番のURL
   - Redirect URLs：`https://<本番>/auth/callback`、`http://localhost:3000/auth/callback`
5. 匿名ユーザーの悪用を防ぐため、Authentication → Attack Protection で CAPTCHA（Turnstile）を有効にすることを推奨（有効にした場合は `signInAnonymously` に captchaToken を渡す対応が必要）。

### 2. Stripe

1. 商品「カキアト Pro」を作り、価格「月額 480円（税込）」を作る。価格IDを `STRIPE_PRICE_PRO_MONTHLY` に設定。
2. Webhook エンドポイント `https://<本番>/api/stripe/webhook` を作り、次のイベントを送るようにする。
   `checkout.session.completed` / `customer.subscription.created` / `customer.subscription.updated` / `customer.subscription.deleted`
3. Customer Portal を有効にする（解約・支払い方法の変更を許可）。

### 3. 環境変数

`.env.example` を `.env.local` にコピーして埋める。Vercel でも同じ値を設定する。

| 変数 | 内容 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase の Project URL と anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key（サーバー専用。絶対に公開しない） |
| `NEXT_PUBLIC_SITE_URL` | 本番のURL（Stripe の戻り先に使う） |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_PRO_MONTHLY` | Stripe |

### 4. 起動

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 記録・再生・分析のテスト
npm run build
```

Supabase 未設定でも、トップ・用途別ページ・料金・証明書の見本（/demo）・規約は表示できる。開発中は `/dev/writer` でサーバーなしのエディタを確認できる（本番では404）。

### 5. 公開前に埋めるもの

- `src/app/(site)/legal/tokushoho/page.tsx` の［運営者の氏名］［問い合わせ用のメールアドレス］
- 利用規約・プライバシーポリシーの文面確認（専門家のチェックを推奨）

## 証明書の画像・バッジ

| URL | 内容 |
|---|---|
| `/c/[slug]/card.png` | 賞状型の証明書カード（1600×1132、QRコードつき）。保存・印刷・SNS用 |
| `/c/[slug]/badge.svg` | 貼り付け用バッジ。`?style=rule`（既定）/ `seal` / `genko` |
| `/c/[slug]/opengraph-image` | SNS共有時のOGP画像 |
| `/demo-card` | 見本の証明書カード |

バッジとエンブレムの文字は、閲覧側のフォントに左右されないようにパスにしてある（`src/lib/badge-glyphs.ts`、Noto Serif CJK JP／SIL OFL）。文字を足すときは `scripts/extract-glyphs.py` の `CHARS` に足して再生成する。

## アーティファクト版（β）

サーバーなしで動く版を、Claude のアーティファクトとして公開している。記録・再生・分析・証明書・打ち方の比較は Next.js 版と同じコード（`src/lib`、`src/components`）を使い、保存先だけをアーティファクトのデータベースに置き換えている。

```bash
node artifact/build.mjs <アーティファクトのURL>   # artifact/dist/index.html を作る
```

- 書いたもの：`data/users/<id>/`（本人だけ）。閲覧のみで開いた人はブラウザ内（IndexedDB）に保存
- 証明書：`certs/<id>/items/<番号>`、記録：`certlogs/<id>/items/<番号>-<n>`（誰でも読め、本人だけ書ける）
- 検証はブラウザ内で行うため、Next.js 版のような「サーバー受信時刻との照合」はない

## しくみ

```
執筆画面（CodeMirror）
  └ Recorder：入力・IME・削除・ペースト・打鍵・離席を LogEvent に
      └ ChunkQueue：IndexedDB に保存 → 5秒ごとに POST /api/chunks
                                         └ log_chunks（seq 連番・受信時刻つき）
公開（Server Action）
  └ チャンクを結合 → 検証（連番・時刻・再生一致）→ 指標とフラグを計算
      → gzip して Storage の logs/{slug}.json.gz → documents を公開状態に → チャンク削除
証明書 /c/[slug]
  └ get_certificate(slug) で数字を取得、ログはブラウザで展開して再生
```

### ログ形式

`src/lib/log/types.ts` に定義。先頭が記録開始（ドキュメント作成時刻）からのミリ秒、2番目が種類。

| 種類 | 形式 | 意味 |
|---|---|---|
| t | `[t,"t",from,del,text]` | キーボード入力 |
| c | `[t,"c",from,del,text]` | IME変換中の本文変更 |
| m | `[t,"m",text,durMs,conversions]` | IME確定 |
| p | `[t,"p",from,del,text,quote]` | ペースト（quote=1は引用） |
| o | `[t,"o",from,del,text]` | ドロップ |
| d | `[t,"d",from,del]` | 削除 |
| u | `[t,"u",from,del,text]` | 元に戻す・やり直し |
| x | `[t,"x",from,del,text,kind]` | 通常と異なる入力（拡張機能・音声入力など） |
| k | `[t,"k"]` | 打鍵（キーの中身は記録しない） |
| y / z | `[t,"y",len]` | コピー / 切り取り |
| b / f | `[t,"b"]` | タブを離れた / 戻った |
| a | `[t,"a",signal]` | 自動操作の兆候（navigator.webdriver など） |

### 不正対策

- 指標とフラグはすべてサーバーで生ログから計算する（`src/lib/log/analyze.ts`）。
- 公開を止める検証：連番の抜け、イベント形式、時刻の逆行、**記録上の時刻がサーバー受信時刻より進んでいる（未来の記録）**、再生結果と本文の不一致。
- フラグは2段階（`src/lib/log/severity.ts`）。記録にはっきり残る事実（貼り付け、自動操作、打っていない文字、人の指では無理な速さ、時間の流れの使い回しなど）は「確認してほしい点」。書き方のクセ（規則性、行き来、打ち直し、書き直しの少なさ、普段の打ち方との違い、記録前からあった文章）は証明書の下に「参考」として小さく出す。フラグがあるとき、書き手は公開前にひとこと（200字まで）添えられ、証明書に「書き手のコメント」として載る。
- 参考資料（`src/lib/sources/`、本番版のみ）：貼り付けがあると、公開画面で出典のURLを5つまで挙げられる。サーバーがページを読み（社内アドレス・3MB超・8秒超は読まない）、貼り付けた文章が本当にあるかを確かめる。PDFも読める（15MBまで、文字の入っていない画像だけのPDFは不可）。確かめた引用は、再生画面で緑に色分けする。国・自治体、大学・論文、主な報道機関、辞書、Wikipedia（書き始める前の版）で見つかったときだけ引用として扱い、ペーストの注意から外す。ブログなどは「書き手が挙げた資料」として載せるが、注意は消さない。引用は書いた文字に数えず、何文字かを証明書に出す。認める出典は `trust.ts` の一覧で足せる。
- 注意フラグ（証明書に表示）：大きなペースト、ペースト比率、通常と異なる入力、離席直後の一気入力、打鍵数に合わない入力、機械的な打鍵リズム、書き直しがほぼない長文、公開直前の一括送信、日本語入力を通らない日本語（ブラウザ操作AIの典型）、自動操作のブラウザ、ほかの画面と行き来しながらの打ち写し、不自然な規則性。
- 文字の入り方の突き合わせ（`src/lib/log/provenance.ts`）：記録は書き手のブラウザで作られるので、本物のエディタではありえない入り方をした文字を数える。やり直しで一度も本文になかった文字が入る、読みが一気に伸びる、読みより長い確定、読みと合わない確定、確定されないまま残った日本語、変換を通らない日本語（1文字ずつでも合計）。
- 攻撃テスト：攻撃役20人×5手口でAIの文章を「人が書いた記録」に仕立てさせた。修正前は作り直しを許すと95件すべてすり抜けた。修正後の検出で同じ記録を判定し直すと53件を捕まえる。残りは、日本語入力を1打鍵ずつ人そっくりに作り込んだ記録で、記録だけでは人と見分けられない。再発防止の記録は `src/lib/log/fixtures/redteam/`。
- 時間の流れの使い回し（`src/lib/log/fingerprint.ts`）：打鍵間隔の6つ並びのハッシュを証明書ごとに保存し（`documents.timing_fp`、非公開）、公開時にすべての公開済み証明書と照合する。ほかの記録の時間の流れを借りた偽物を見つける。攻撃テストの記録どうしの無関係な組み合わせ1万件では、重なりは最大3%。
- 素朴な不正（全文や文ごとの貼り付け、AIのブラウザ操作、一定の速さの自動入力、3割の貼り付け）は、各200通りで全部捕まる。
- 「人間っぽく、ランダムな時間で」と指示されたAIを想定した1,200通り（間隔の乱数5種×休み方3種×打ち間違いの有無×入力の仕方2種）で90%を捕まえる。ブラウザを操作するAI（日本語入力を通らない）は全部。残るのは、日本語入力を1打鍵ずつ再現し、間隔を人と同じ形（対数正規）の乱数にしたもの。
- 1,000回の揺さぶり：攻撃の記録150件の時間や端末を変えた1,000通りで45%を捕まえる。人らしい書き方の記録1,000通り（遅さ・ばらつき・打ち間違い・変換し直し・考える間・離席・スマホを変えたもの）では、注意が出たのは8通り（0.8%）。誤って疑うのを減らすため、ほかの画面との行き来は4回以上、同じ言葉の打ち直しは5回以上でないと出さない。
- 不自然な規則性（`src/lib/log/regularity.ts`）：人に見せかけるよう指示されたAIやスクリプトの「そろいすぎ」を拾う。速さは見ないので、打つのが遅い人や考え込む人は引っかからない。
  - 強い兆候（1つで表示）：決まった文字数ごとの削除、消した文字の同じ文字での打ち直し、毎回同じ長さの変換、数種類の値に集中した打鍵間隔
  - 弱い兆候（2つ以上で表示）：一定時間ごとの書き直し、一定の間隔・長さの休憩、1分あたりの量が最後まで一定、文の切れ目と関係ない位置での停止
- 公開後はトリガーで本文・記録を変更不可。ログの SHA-256 を表示し、生ログをダウンロード可能。

## ディレクトリ

```
src/app/(site)/       トップ・用途別・料金・見本・ログイン・一覧・設定・規約
src/app/write/[id]/   執筆画面
src/app/c/[slug]/     証明書・OGP画像・バッジ
src/app/actions/      Server Actions（ドキュメント・アカウント）
src/app/api/          記録の受け付け・Stripe Webhook
src/components/       画面部品（timelapse・certificate・writer など）
src/lib/log/          記録・再生・分析・送信キュー・見本ログ
supabase/migrations/  スキーマ
```

## ブラウザ拡張機能（試作）

いつものサイトの入力欄で書いた過程を記録して、証明書にします。無料。

- 記録するのは、ポップアップで許可したサイトの、複数行の入力欄（textarea と contenteditable）だけ。パスワード欄などの1行の入力欄は記録しません
- 記録は chrome.storage.local に保存し、外には送りません。証明書は拡張機能の中で表示し、画像と記録ファイル（JSON）を保存できます
- 記録を始める前から入っていた文章は「pre_existing」として証明書に出ます
- Google ドキュメントは独自の描画のため対象外です

```bash
node extension/build.mjs   # extension/dist ができる
```

Chrome の「拡張機能を管理」→ デベロッパーモード → 「パッケージ化されていない拡張機能を読み込む」で `extension/dist` を選びます。

## 立ち会いモード（企業・学校向け）

試験・選考で、記録だけでは確かめられない「AIの文章を見ながら手で打ち直す」「本人以外が打つ」を防ぐ。

- 主催者：`/org` で組織と試験をつくる（お題・制限時間・文字数・録画するもの）。受験者には `/e/<参加コード>` を配る。試験運用は1試験10人まで
- 受験者：同意 → パソコンの画面全体の共有（画面全体以外は受け付けない）・顔カメラ・スマホの手元カメラ（QRコードで `/h/<合言葉>` を開く）→ 3つの映像がサーバーに届いてから、お題が表示されて制限時間が始まる。全画面、貼り付け不可。締め切りで自動提出
- 録画は10秒ごとの断片で送る（`src/lib/proctor/media.ts`）。保存先は非公開のバケット `proctor`。主催者は `/org/attempts/<id>` で3本の録画・答案・書いた過程・監視の記録を見られる
- 手の動きと打鍵の照合（`src/lib/proctor/sync.ts`）：スマホの映像から1秒ごとの動きの大きさを測り、打鍵の数と相関を取る（時計のずれは±60秒で探す）。0.3未満なら「合っていない」
- 監視の記録：画面共有・顔カメラ・手元カメラが止まった、全画面をやめた、書く画面から離れた、画面が2つ以上ある
- 公開の証明書には「立ち会いあり」と主催者名・試験名・録画した種類・照合の結果だけを出す。本文と録画は主催者だけ
- データベース：`supabase/migrations/0005_proctor.sql`
