import { Check, FilePen } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Certificate, type CertificateData } from "@/components/certificate";
import { Logo, LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { formatDate, num } from "@/lib/format";
import { analyze } from "@/lib/log/analyze";
import { compareHabit, computeHabit } from "@/lib/log/habit";
import { generateSampleLog } from "@/lib/log/sample";
import { USE_CASES, getUseCase, type UseCaseId } from "@/lib/usecases";
import Privacy from "@/app/(site)/legal/privacy/page";
import Terms from "@/app/(site)/legal/terms/page";
import { renderCardPng } from "./card";
import { UseCaseTiles } from "@/components/home/use-case-tiles";
import { Landing } from "@/components/home/landing";
import { ARTIFACT_URL } from "./env";
import { certHash, getDownloads, getStore, newId, parseCertKey, type Cert, type Draft, type Profile, type Store } from "./store";
import { Writer } from "./writer";

/* ───────── 画面の切り替え（#名前） ───────── */
function useHash() {
  const [hash, setHash] = useState(() => location.hash.slice(1) || "home");
  useEffect(() => {
    const on = () => {
      setHash(location.hash.slice(1) || "home");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}
const go = (h: string) => {
  location.hash = h;
};

async function saveCardImage(o: Parameters<typeof renderCardPng>[0], filename: string, notify: (m: string) => void) {
  const dl = await getDownloads();
  if (!dl) {
    notify("この画面では画像を保存できません。");
    return;
  }
  try {
    const blob = await renderCardPng(o);
    await dl.save({ filename, data: blob });
  } catch {
    notify("保存をやめたか、保存できませんでした。");
  }
}

export function App() {
  const hash = useHash();
  const [store, setStore] = useState<Store | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    void getStore().then(setStore);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const start = useCallback(
    async (useCase?: string | null) => {
      const s = store ?? (await getStore());
      const profile = await s.getProfile();
      const now = Date.now();
      const d: Draft = { id: newId(), title: "", useCase: useCase ?? profile.useCase, createdAt: now, updatedAt: now, chars: 0, status: "draft" };
      await s.saveDraft(d);
      go(`write-${d.id}`);
    },
    [store],
  );

  let page: ReactNode;
  if (hash.startsWith("write-")) {
    return store ? <WritePage store={store} id={hash.slice(6)} /> : <Loading />;
  } else if (hash.startsWith("c-")) {
    page = store ? <CertPage store={store} certKey={hash.slice(2)} notify={setToast} /> : <Loading />;
  } else if (hash.startsWith("for-")) {
    page = <ForUse id={hash.slice(4)} start={start} store={store} />;
  } else {
    page =
      {
        home: <Home start={start} />,
        demo: <Demo notify={setToast} />,
        pricing: <Pricing start={start} />,
        mine: store ? <Mine store={store} start={start} /> : <Loading />,
        settings: store ? <Settings store={store} notify={setToast} /> : <Loading />,
        terms: <Terms />,
        privacy: <Privacy />,
      }[hash] ?? <NotFound />;
  }

  return (
    <>
      <Header start={start} />
      {store?.mode === "local" && (
        <p className="border-b border-caution/20 bg-caution-soft px-5 py-2 text-center text-[13px] text-ink-2">
          閲覧のみで開いているため、書いたものはこのブラウザの中だけに保存されます。
        </p>
      )}
      <main id="main">{page}</main>
      <Footer />
      {toast && (
        <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" role="status">
          <p className="rounded-md bg-ink px-4 py-2.5 text-sm text-white shadow-lg">{toast}</p>
        </div>
      )}
    </>
  );
}

const Loading = () => (
  <p className="py-24 text-center text-ink-3" role="status">
    読み込み中
  </p>
);

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-20">
      <h1 className="font-mincho text-title font-semibold">ページが見つかりません</h1>
      <p className="mt-3 text-ink-2">URLが違うか、非公開になっています。</p>
      <a href="#home" className="mt-6 inline-block text-rokusho underline underline-offset-4">
        トップへ戻る
      </a>
    </div>
  );
}

function Header({ start }: { start: (u?: string | null) => void }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Logo />
        <nav className="flex items-center gap-1 text-sm sm:gap-2" aria-label="メインメニュー">
          <a href="#home" onClick={() => setTimeout(() => document.getElementById("use")?.scrollIntoView(), 0)} className="hidden whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3 md:block">
            用途
          </a>
          <a href="#demo" className="hidden whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3 sm:block">
            証明書の見本
          </a>
          <a href="#pricing" className="hidden whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3 sm:block">
            料金
          </a>
          <a href="#mine" className="whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3">
            自分の文章
          </a>
          <button type="button" onClick={() => start()} className="ml-1 inline-flex h-10 items-center whitespace-nowrap rounded-full bg-rokusho px-4 text-sm font-bold text-white hover:bg-rokusho-deep sm:ml-2 sm:px-5">
            <span className="hidden sm:inline">無料で</span>はじめる
          </button>
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1fr_auto_auto] md:gap-20">
        <div>
          <Logo />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-3">β版です。貼り付けや自動入力は記録で確かめられます。AIの文章を見ながら手で打ち直したかどうかまでは分かりません。</p>
        </div>
        <FooterCol title="サービス" links={[["#demo", "証明書の見本"], ["#pricing", "料金"], ["#mine", "自分の文章"]]} />
        <FooterCol title="このサイトについて" links={[["#terms", "利用規約"], ["#privacy", "プライバシーポリシー"], ["#settings", "設定"]]} />
      </div>
      <p className="border-t border-line py-5 text-center text-xs text-ink-3">© 2026 カキアト</p>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <nav aria-label={title}>
      <p className="text-sm font-bold text-ink">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm text-ink-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <a href={href} className="hover:text-ink">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ───────── トップ ───────── */
function Home({ start }: { start: (u?: string | null) => void }) {
  return (
    <Landing
      freeNote="β版は無料"
      picker={<Picker />}
      cta={(className, children) => (
        <button type="button" className={className} onClick={() => start()}>
          {children}
        </button>
      )}
    />
  );
}

function Picker() {
  return (
    <UseCaseTiles
      wrap={(id, className, children) => (
        <a href={`#for-${id}`} className={className}>
          {children}
        </a>
      )}
    />
  );
}

/* ───────── 用途別 ───────── */
function ForUse({ id, start, store }: { id: string; start: (u?: string | null) => void; store: Store | null }) {
  const uc = getUseCase(id);
  const [email, setEmail] = useState("");
  const [org, setOrg] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  if (!uc) return <NotFound />;
  return (
    <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
      <a href="#use" className="text-sm text-ink-2 hover:text-ink" onClick={() => setTimeout(() => document.getElementById("use")?.scrollIntoView(), 50)}>
        用途を選び直す
      </a>
      <div className="mt-6 grid gap-12 md:grid-cols-[1fr_22rem]">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-rokusho">
            {uc.label}
            {!uc.available && "（準備中）"}
          </p>
          <h1 className="mt-2 font-mincho text-[2rem] font-semibold leading-[1.4] sm:text-[2.5rem]">{uc.heading}</h1>
          <p className="mt-5 text-[1.0625rem] leading-[1.95] text-ink-2">{uc.lead}</p>
          <ul className="mt-8 space-y-3 border-l-2 border-rokusho-rule pl-5">
            {uc.points.map((p) => (
              <li key={p} className="leading-relaxed">
                {p}
              </li>
            ))}
          </ul>
        </div>
        <aside className="self-start border border-line bg-sheet p-6">
          {uc.available ? (
            <>
              <h2 className="font-medium">書き始める</h2>
              <p className="mt-1.5 text-sm text-ink-2">登録はいりません。</p>
              <Button size="lg" className="mt-5 w-full" onClick={() => start(uc.id)}>
                登録せずに書き始める
              </Button>
              <a href="#demo" className="mt-4 block text-center text-sm text-rokusho underline underline-offset-4">
                証明書の見本を見る
              </a>
            </>
          ) : msg ? (
            <p className="rounded-md border border-rokusho-rule bg-rokusho-soft px-4 py-3 text-rokusho-deep">{msg}</p>
          ) : (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                  setMsg(null);
                  return;
                }
                const ok = (await store?.joinWaitlist(uc.id, email, org)) ?? false;
                setMsg(ok ? "登録しました。公開したらメールします。" : "β版では、この画面からは登録できません。");
              }}
            >
              <h2 className="font-medium">公開したらお知らせします</h2>
              <label className="block">
                <span className="text-sm font-medium">メールアドレス</span>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-sheet px-3" />
              </label>
              <label className="block">
                <span className="text-sm font-medium">立場（任意）</span>
                <select value={org} onChange={(e) => setOrg(e.target.value)} className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-sheet px-3">
                  <option value="">選ばない</option>
                  {["学校・塾", "大学", "企業の人事", "出版社・編集部", "自治体・団体", "個人で主催", "その他"].map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
              <Button type="submit" size="lg" className="w-full">
                お知らせを受け取る
              </Button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ───────── 料金 ───────── */
function Pricing({ start }: { start: (u?: string | null) => void }) {
  const PRO = ["証明書が無制限", "普段の打ち方との比較", "証明書のサービス名表示なし", "いつでも解約できる"];
  return (
    <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
      <h1 className="font-mincho text-[2rem] font-semibold sm:text-[2.5rem]">料金</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-2">β版の間は、Proの機能も含めてすべて無料です。正式公開後の予定は次のとおりです。</p>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section className="border border-line bg-sheet p-7">
          <h2 className="font-medium">無料</h2>
          <p className="mt-2 font-mincho text-4xl font-semibold">0円</p>
          <ul className="mt-6 space-y-3 text-[0.9375rem]">
            {["書くのは無制限", "証明書は月3件まで", "再生・数字・確認してほしい点", "証明書カードとバッジ"].map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check size={18} className="mt-0.5 shrink-0 text-rokusho" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <Button variant="secondary" size="lg" className="mt-8 w-full" onClick={() => start()}>
            登録せずに書き始める
          </Button>
        </section>
        <section className="border-2 border-rokusho bg-sheet p-7">
          <h2 className="font-medium text-rokusho">Pro（予定）</h2>
          <p className="mt-2 font-mincho text-4xl font-semibold">
            480円<span className="ml-1 font-sans text-base font-normal text-ink-2">／月</span>
          </p>
          <ul className="mt-6 space-y-3 text-[0.9375rem]">
            {PRO.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check size={18} className="mt-0.5 shrink-0 text-rokusho" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <p className="mt-8 rounded-md bg-rokusho-soft px-4 py-3 text-sm text-rokusho-deep">β版の間は、Proの機能も無料で使えます。</p>
        </section>
      </div>
      <section className="mt-16">
        <h2 className="font-mincho text-title font-semibold">提出してもらう側のプラン（準備中）</h2>
        <div className="mt-6 border-t border-line">
          {[
            ["団体ライト", "月4,980円", "先生・小さなコンテスト。提出月100件、審査2人"],
            ["団体スタンダード", "月19,800円", "主催者・学校・出版社。提出月1,000件、銀行振込可"],
            ["選考・試験", "1件400円", "入試・採用の作文試験。制限時間つき"],
          ].map(([n, p, b]) => (
            <div key={n} className="grid gap-2 border-b border-line py-5 sm:grid-cols-[14rem_10rem_1fr] sm:items-baseline">
              <h3 className="font-medium">{n}</h3>
              <p className="tnum font-mincho text-lg">{p}</p>
              <p className="text-sm leading-relaxed text-ink-2">{b}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="#for-contest" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-sheet px-4 text-sm font-medium">
            コンテスト向けの案内
          </a>
          <a href="#for-exam" className="inline-flex h-10 items-center rounded-md border border-line-strong bg-sheet px-4 text-sm font-medium">
            選考・試験向けの案内
          </a>
        </div>
      </section>
    </div>
  );
}

/* ───────── 見本 ───────── */
function Demo({ notify }: { notify: (m: string) => void }) {
  const data = useMemo<CertificateData>(() => {
    const events = generateSampleLog();
    const a = analyze(events);
    const history = [1, 2, 3, 4, 5].map((s) => {
      const l = generateSampleLog(s);
      return computeHabit(l, analyze(l).metrics.charCount)!;
    });
    const m = compareHabit(computeHabit(events, a.metrics.charCount)!, history);
    return {
      title: "金木犀",
      content: a.text,
      showContent: true,
      displayName: null,
      metrics: a.metrics,
      flags: a.flags,
      publishedAt: null,
      sha256: null,
      events,
      watermark: false,
      habitMatch: m ? { ...m, device: "pc" } : null,
      onSaveCard: () =>
        void saveCardImage(
          { title: "金木犀", author: "見本 花子", metrics: a.metrics, publishedAt: new Date().toISOString(), url: `${ARTIFACT_URL}#demo`, recordId: "SAMPLE000000", sample: true },
          "kakiato-sample.png",
          notify,
        ),
    };
  }, [notify]);
  return <Certificate demo data={data} />;
}

/* ───────── 証明書 ───────── */
function CertPage({ store, certKey, notify }: { store: Store; certKey: string; notify: (m: string) => void }) {
  const [state, setState] = useState<"loading" | "missing" | { cert: Cert; events: import("@/lib/log/types").LogEvent[] }>("loading");
  useEffect(() => {
    let alive = true;
    store
      .getCert(certKey)
      .then((r) => alive && setState(r ?? "missing"))
      .catch(() => alive && setState("missing"));
    return () => {
      alive = false;
    };
  }, [store, certKey]);
  if (state === "loading") return <Loading />;
  if (state === "missing") return <NotFound />;
  const { cert, events } = state;
  const isLocal = parseCertKey(certKey)?.owner === "local";
  return (
    <Certificate
      data={{
        title: cert.title,
        content: cert.content,
        showContent: cert.showContent,
        displayName: cert.displayName,
        metrics: cert.metrics,
        flags: cert.flags,
        publishedAt: cert.publishedAt,
        sha256: cert.sha256,
        events,
        watermark: false,
        habitMatch: cert.habitMatch,
        writerNote: cert.writerNote ?? null,
        note: isLocal ? "このブラウザの中だけにある証明書です。" : "β版の証明書です。記録の検証はブラウザ内で行っています。",
        onSaveCard: () =>
          void saveCardImage(
            {
              title: cert.title,
              author: cert.displayName || "書き手",
              metrics: cert.metrics,
              publishedAt: cert.publishedAt,
              url: `${ARTIFACT_URL}${certHash(certKey)}`,
              recordId: (parseCertKey(certKey)?.slug ?? "").toUpperCase(),
            },
            `kakiato-${parseCertKey(certKey)?.slug ?? "cert"}.png`,
            notify,
          ),
      }}
    />
  );
}

/* ───────── 自分の文章 ───────── */
function Mine({ store, start }: { store: Store; start: (u?: string | null) => void }) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(() => {
    store
      .listDrafts()
      .then(setDrafts)
      .catch(() => setDrafts([]));
  }, [store]);
  useEffect(load, [load]);
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mincho text-title font-semibold">自分の文章</h1>
          <p className="mt-1 text-sm text-ink-2">{store.mode === "cloud" ? "このページに保存されています。" : "このブラウザの中に保存されています。"}</p>
        </div>
        <Button onClick={() => start()}>
          <FilePen size={16} aria-hidden="true" />
          新しく書く
        </Button>
      </div>
      {drafts === null ? (
        <Loading />
      ) : drafts.length === 0 ? (
        <div className="mt-10 border border-dashed border-line-strong px-6 py-16 text-center">
          <p className="font-mincho text-lg">まだ文章がありません</p>
        </div>
      ) : (
        <ul className="mt-8 border-b border-line">
          {drafts.map((d) => {
            const published = d.status === "published" && d.certKey;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-xs ${published ? "bg-rokusho-soft text-rokusho-deep" : "bg-ink/5 text-ink-2"}`}>
                      {published ? "公開中" : "下書き"}
                    </span>
                    <a href={published ? certHash(d.certKey!) : `#write-${d.id}`} className="truncate font-mincho text-[1.0625rem] font-semibold hover:text-rokusho">
                      {d.title || "無題"}
                    </a>
                  </div>
                  <p className="tnum mt-1 text-sm text-ink-3">
                    {num(d.chars)}文字　{formatDate(new Date(d.updatedAt).toISOString())}に更新
                  </p>
                </div>
                {confirm === d.id ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-md bg-danger-soft px-4 py-2">
                    <span className="text-sm text-danger">{published ? "下書きを削除します（証明書は残ります）" : "削除すると元に戻せません。"}</span>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        await store.deleteDraft(d.id);
                        setConfirm(null);
                        load();
                      }}
                    >
                      削除する
                    </Button>
                    <Button size="md" className="ml-2" variant="quiet" onClick={() => setConfirm(null)}>
                      やめる
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    {!published && (
                      <a href={`#write-${d.id}`} className="inline-flex h-8 items-center rounded-md border border-line-strong bg-sheet px-3 text-sm font-medium">
                        続きを書く
                      </a>
                    )}
                    <Button size="md" className="ml-2" variant="quiet" onClick={() => setConfirm(d.id)}>
                      削除
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────── 設定 ───────── */
function Settings({ store, notify }: { store: Store; notify: (m: string) => void }) {
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    void store.getProfile().then(setP);
  }, [store]);
  if (!p) return <Loading />;
  const field = "mt-1.5 h-11 w-full max-w-sm rounded-md border border-line-strong bg-sheet px-3 outline-none focus:border-rokusho";
  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <h1 className="font-mincho text-title font-semibold">設定</h1>
      <form
        className="mt-8 space-y-6 border-t border-line pt-8"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await store.saveProfile(p);
            notify("保存しました");
          } catch {
            notify("保存できませんでした");
          }
        }}
      >
        <label className="block">
          <span className="text-sm font-medium">証明書に表示する名前</span>
          <span className="block text-sm text-ink-2">ペンネーム可。空欄なら「書き手」</span>
          <input value={p.displayName} maxLength={40} onChange={(e) => setP({ ...p, displayName: e.target.value })} className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">主な用途</span>
          <select value={p.useCase ?? ""} onChange={(e) => setP({ ...p, useCase: (e.target.value || null) as UseCaseId | null })} className={field}>
            <option value="">選ばない</option>
            {USE_CASES.filter((u) => u.available).map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex max-w-lg items-start gap-3">
          <input type="checkbox" checked={p.habitOptIn} onChange={(e) => setP({ ...p, habitOptIn: e.target.checked })} className="mt-1 h-4 w-4 accent-rokusho" />
          <span>
            <span className="text-sm font-medium">普段の打ち方と比べる</span>
            <span className="block text-sm leading-relaxed text-ink-2">
              打つ速さや直し方の傾向を保存し、公開のたびに過去の自分（同じ端末の種類、3件以上）と比べて証明書に載せます。キーの中身は保存しません。
            </span>
          </span>
        </label>
        <Button type="submit">保存する</Button>
      </form>
    </div>
  );
}

/* ───────── 執筆 ───────── */
function WritePage({ store, id }: { store: Store; id: string }) {
  const [draft, setDraft] = useState<Draft | null | "missing">(null);
  useEffect(() => {
    store
      .getDraft(id)
      .then((d) => {
        if (!d) setDraft("missing");
        else if (d.status === "published" && d.certKey) go(certHash(d.certKey).slice(1));
        else setDraft(d);
      })
      .catch(() => setDraft("missing"));
  }, [store, id]);
  if (draft === null) return <Loading />;
  if (draft === "missing")
    return (
      <>
        <NotFound />
      </>
    );
  return <Writer key={draft.id} store={store} draft={draft} />;
}
