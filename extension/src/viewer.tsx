import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { FileJson } from "lucide-react";
import { Certificate } from "@/components/certificate";
import { analyze } from "@/lib/log/analyze";
import { replayText } from "@/lib/log/replay";
import { renderCardPng } from "../../artifact/card";
import { getRec, type Rec } from "./storage";
import { SITE } from "./site";
import "./styles.css";

function download(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function Viewer() {
  const id = new URLSearchParams(location.search).get("id") ?? "";
  const [rec, setRec] = useState<Rec | null | "loading">("loading");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");

  useEffect(() => {
    void getRec(id).then((r) => {
      setRec(r);
      if (r) setTitle(r.pageTitle);
    });
    void chrome.storage.local.get("author").then((v) => setAuthor((v.author as string) ?? ""));
  }, [id]);

  const result = useMemo(() => {
    if (!rec || rec === "loading") return null;
    const a = analyze(rec.events);
    const ok = replayText(rec.events) === rec.lastText;
    return { a, ok };
  }, [rec]);

  if (rec === "loading") return <p className="py-24 text-center text-ink-3">読み込み中</p>;
  if (!rec || !result) return <p className="py-24 text-center text-ink-3">記録が見つかりません</p>;
  if (!result.ok)
    return <p className="py-24 text-center text-danger">記録が壊れているため、証明書にできません。</p>;

  const { a } = result;
  const saveAuthor = (v: string) => {
    setAuthor(v);
    void chrome.storage.local.set({ author: v });
  };

  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto max-w-3xl px-5 pt-8">
        <div className="grid gap-3 rounded-lg border border-line bg-sheet p-4 sm:grid-cols-2">
          <label className="text-xs text-ink-3">
            タイトル
            <input className="mt-1 w-full rounded border border-line px-3 py-2 text-sm text-ink" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="text-xs text-ink-3">
            名前
            <input className="mt-1 w-full rounded border border-line px-3 py-2 text-sm text-ink" placeholder="書き手" value={author} onChange={(e) => saveAuthor(e.target.value)} />
          </label>
          <p className="text-xs text-ink-3 sm:col-span-2">
            記録した場所：<a className="underline underline-offset-2" href={rec.url} target="_blank" rel="noreferrer">{new URL(rec.url).host}</a>
            <button
              className="ml-3 inline-flex items-center gap-1 text-rokusho underline underline-offset-2"
              onClick={() =>
                download(
                  new Blob([JSON.stringify({ v: 1, title, url: rec.url, startedAt: rec.createdAt, events: rec.events })], { type: "application/json" }),
                  `kakiato-${rec.id}.json`,
                )
              }
            >
              <FileJson className="size-3.5" />
              記録ファイルを保存
            </button>
          </p>
        </div>
      </div>
      <Certificate
        data={{
          title: title || "無題",
          content: a.text,
          showContent: true,
          displayName: author || null,
          metrics: a.metrics,
          flags: a.flags,
          publishedAt: null,
          sha256: null,
          events: rec.events,
          watermark: false,
          habitMatch: null,
          note: "このパソコンの中だけにある証明書です。",
          onSaveCard: () =>
            void renderCardPng({
              title: title || "無題",
              author: author || "書き手",
              metrics: a.metrics,
              publishedAt: new Date(rec.updatedAt).toISOString(),
              url: SITE,
              recordId: rec.id.toUpperCase(),
            }).then((b) => download(b, `kakiato-${rec.id}.png`)),
        }}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Viewer />);
