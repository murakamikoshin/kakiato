import { countChars } from "@/lib/log/analyze";
import { FieldRecorder, readField, type Field } from "@/lib/log/field-recorder";
import type { LogEvent } from "@/lib/log/types";
import { getSites, listRecs, newId, putRec, type Rec } from "./storage";

declare global {
  interface Window {
    __kakiato?: boolean;
  }
}

/** パスワードやカード番号の欄は絶対に記録しない。複数行の入力欄と contenteditable だけ */
function recordable(el: EventTarget | null): Field | null {
  if (!(el instanceof HTMLElement)) return null;
  if (el instanceof HTMLTextAreaElement) return el;
  if (el instanceof HTMLInputElement) return null;
  const root = el.closest<HTMLElement>("[contenteditable=''], [contenteditable='true'], [contenteditable='plaintext-only']");
  if (!root) return null;
  // いちばん外側の編集領域を使う
  let top = root;
  while (top.parentElement?.isContentEditable) top = top.parentElement;
  return top;
}

function fieldKey(el: Field): string {
  const named = el.id || el.getAttribute("name") || el.getAttribute("aria-label");
  if (named) return `${el.tagName}:${named}`;
  const all = Array.from(document.querySelectorAll("textarea, [contenteditable]"));
  return `${el.tagName}#${all.indexOf(el)}`;
}

function fieldLabel(el: Field): string {
  return (
    el.getAttribute("aria-label") ||
    el.getAttribute("placeholder") ||
    (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent?.trim()) ||
    el.getAttribute("name") ||
    "入力欄"
  ).slice(0, 40);
}

/* ───────── 記録中の表示（サイトのCSSの影響を受けないよう Shadow DOM に） ───────── */
let badge: HTMLElement | null = null;
function showBadge(on: boolean) {
  if (!badge) {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;pointer-events:none";
    const sh = host.attachShadow({ mode: "closed" });
    badge = document.createElement("div");
    badge.style.cssText =
      "display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:#fff;border:1px solid #b8d3ca;font:500 12px/1.4 system-ui,sans-serif;color:#1e2533;box-shadow:0 2px 8px rgba(30,37,51,.12);transition:opacity .2s";
    badge.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:#2f6f62"></span>カキアト 記録中';
    sh.appendChild(badge);
    document.documentElement.appendChild(host);
  }
  badge.style.opacity = on ? "1" : "0";
}

/* ───────── 記録 ───────── */
interface Active {
  rec: Rec;
  recorder: FieldRecorder;
  dirty: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}
const active = new WeakMap<Field, Active>();
let current: Active | null = null;

async function save(a: Active) {
  if (a.timer) clearTimeout(a.timer);
  a.timer = null;
  if (!a.dirty) return;
  a.dirty = false;
  a.rec.updatedAt = Date.now();
  a.rec.url = location.href;
  a.rec.pageTitle = document.title.slice(0, 80);
  a.rec.chars = countChars(a.rec.lastText);
  try {
    await putRec(a.rec);
  } catch {
    a.dirty = true;
  }
}

async function attach(el: Field) {
  if (active.has(el)) return active.get(el)!;
  const key = `${location.origin}${location.pathname}|${fieldKey(el)}`;
  const text = readField(el);
  // 同じ入力欄の記録で、最後の文字列が今の内容と一致するものがあれば続きとして記録する
  const prev = (await listRecs()).find((r) => r.fieldKey === key && r.lastText === text && Date.now() - r.updatedAt < 30 * 86400_000);
  const now = Date.now();
  const rec: Rec = prev ?? {
    id: newId(),
    url: location.href,
    origin: location.origin,
    pageTitle: document.title.slice(0, 80),
    fieldKey: key,
    fieldLabel: fieldLabel(el),
    createdAt: now,
    updatedAt: now,
    events: [],
    lastText: "",
    chars: 0,
  };
  const a: Active = { rec, dirty: false, timer: null, recorder: null as unknown as FieldRecorder };
  a.recorder = new FieldRecorder(el, {
    startedAt: rec.createdAt,
    lastT: rec.events.length ? rec.events[rec.events.length - 1][0] : 0,
    lastText: rec.lastText,
    onEvents: (events: LogEvent[], latest: string) => {
      a.rec.events.push(...events);
      a.rec.lastText = latest;
      a.dirty = true;
      a.timer ??= setTimeout(() => void save(a), 1500);
    },
  });
  active.set(el, a);
  a.recorder.start();
  return a;
}

async function main() {
  if (window.__kakiato) return;
  window.__kakiato = true;
  const sites = await getSites();
  if (!sites.includes(location.origin)) return;

  document.addEventListener(
    "focusin",
    async (e) => {
      const el = recordable(e.target);
      if (!el) {
        showBadge(false);
        return;
      }
      current = await attach(el);
      showBadge(true);
    },
    true,
  );
  document.addEventListener(
    "focusout",
    (e) => {
      if (recordable(e.target) && current) void save(current);
      showBadge(false);
    },
    true,
  );
  document.addEventListener("visibilitychange", () => {
    if (!current) return;
    current.recorder.setAway(document.visibilityState === "hidden");
    if (document.visibilityState === "hidden") {
      current.recorder.sync();
      void save(current);
    }
  });
  window.addEventListener("blur", () => current?.recorder.setAway(true));
  window.addEventListener("focus", () => current?.recorder.setAway(false));

  // すでにフォーカスがある場合
  const el = recordable(document.activeElement);
  if (el) {
    current = await attach(el);
    showBadge(true);
  }
}

void main();
