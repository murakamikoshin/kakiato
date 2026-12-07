import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { FileText, Trash2 } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { formatDuration, num } from "@/lib/format";
import { computeMetrics } from "@/lib/log/analyze";
import { deleteRec, getSites, listRecs, scriptId, setSites, type Rec } from "./storage";
import "./styles.css";

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function enable(origin: string, tabId?: number) {
  const ok = await chrome.permissions.request({ origins: [origin + "/*"] });
  if (!ok) return false;
  await setSites([...new Set([...(await getSites()), origin])]);
  const id = scriptId(origin);
  await chrome.scripting.unregisterContentScripts({ ids: [id] }).catch(() => {});
  await chrome.scripting.registerContentScripts([
    { id, matches: [origin + "/*"], js: ["content.js"], runAt: "document_idle", allFrames: true, persistAcrossSessions: true },
  ]);
  if (tabId) await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] }).catch(() => {});
  return true;
}

async function disable(origin: string) {
  await setSites((await getSites()).filter((s) => s !== origin));
  await chrome.scripting.unregisterContentScripts({ ids: [scriptId(origin)] }).catch(() => {});
  await chrome.permissions.remove({ origins: [origin + "/*"] }).catch(() => {});
}

function Popup() {
  const [origin, setOrigin] = useState<string | null>(null);
  const [tabId, setTabId] = useState<number>();
  const [on, setOn] = useState(false);
  const [recs, setRecs] = useState<Rec[]>([]);

  const reload = async () => {
    const tab = await currentTab();
    const u = tab?.url ? new URL(tab.url) : null;
    const o = u && /^https?:$/.test(u.protocol) ? u.origin : null;
    setOrigin(o);
    setTabId(tab?.id);
    setOn(!!o && (await getSites()).includes(o));
    setRecs(await listRecs());
  };
  useEffect(() => {
    void reload();
  }, []);

  const toggle = async () => {
    if (!origin) return;
    if (on) await disable(origin);
    else await enable(origin, tabId);
    await reload();
  };

  return (
    <div className="w-[340px] bg-paper text-ink">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <LogoMark size={20} />
        <span className="font-mincho text-[15px] font-semibold">カキアト</span>
      </header>

      <section className="border-b border-line px-4 py-3">
        {origin ? (
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium">このサイトで記録する</span>
              <span className="block truncate text-xs text-ink-3">{new URL(origin).host}</span>
            </span>
            <input type="checkbox" role="switch" className="kk-switch" checked={on} onChange={toggle} />
          </label>
        ) : (
          <p className="text-xs text-ink-3">このページでは記録できません</p>
        )}
        {on && <p className="mt-2 text-xs text-ink-3">複数行の入力欄に書くと、右下に「記録中」が出ます。</p>}
      </section>

      <section className="max-h-[360px] overflow-y-auto">
        {recs.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-ink-3">記録はまだありません</p>
        ) : (
          <ul>
            {recs.map((r) => (
              <RecRow key={r.id} rec={r} onDelete={async () => (await deleteRec(r.id), reload())} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function RecRow({ rec, onDelete }: { rec: Rec; onDelete: () => void }) {
  const m = computeMetrics(rec.events, rec.lastText);
  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
      <button
        className="min-w-0 flex-1 text-left"
        onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL(`viewer.html?id=${rec.id}`) })}
      >
        <span className="block truncate text-sm font-medium">{rec.pageTitle || new URL(rec.url).host}</span>
        <span className="block truncate text-xs text-ink-3">
          {rec.fieldLabel}・{num(m.charCount)}字・{formatDuration(m.activeMs)}
        </span>
      </button>
      <button
        aria-label="証明書を見る"
        title="証明書を見る"
        className="rounded p-1.5 text-ink-3 hover:bg-rokusho-soft hover:text-rokusho"
        onClick={() => chrome.tabs.create({ url: chrome.runtime.getURL(`viewer.html?id=${rec.id}`) })}
      >
        <FileText className="size-4" />
      </button>
      <button
        aria-label="削除"
        title="削除"
        className="rounded p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger"
        onClick={() => confirm("この記録を削除しますか？") && onDelete()}
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}

createRoot(document.getElementById("root")!).render(<Popup />);
