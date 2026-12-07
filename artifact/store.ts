import { del, get, keys, set } from "idb-keyval";
import type { Habit, HabitMatch } from "@/lib/log/habit";
import type { Flag, LogEvent, Metrics } from "@/lib/log/types";

/* ───────── アーティファクトの実行環境（claude.use） ───────── */
type Snap = { id: string; exists: boolean; data(): Record<string, unknown> | undefined };
type QSnap = { docs: Snap[] };
type DocRef = { get(): Promise<Snap>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
type ColRef = {
  doc(id: string): DocRef;
  get(): Promise<QSnap>;
  where(f: string, op: string, v: unknown): ColRef;
  orderBy(f: string, d?: "asc" | "desc"): ColRef;
  limit(n: number): ColRef;
};
type DB = { doc(p: string): DocRef; collection(p: string): ColRef };
type UserNS = { id(): Promise<string | null>; isOwner(): Promise<boolean> };
type Downloads = { save(o: { filename: string; data: Blob | string }): Promise<unknown> };
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

const use = async <T,>(name: string): Promise<T | null> => {
  try {
    if (!window.claude?.use) return null;
    return (await Promise.race([
      window.claude.use(name),
      new Promise((r) => setTimeout(() => r(null), 10_000)),
    ])) as T | null;
  } catch {
    return null;
  }
};

export const getDownloads = () => use<Downloads>("downloads");

/* ───────── データの形 ───────── */
export interface Draft {
  id: string;
  title: string;
  useCase: string | null;
  createdAt: number;
  updatedAt: number;
  chars: number;
  status: "draft" | "published";
  certKey?: string;
}

export interface Cert {
  title: string;
  content: string | null;
  showContent: boolean;
  displayName: string | null;
  metrics: Metrics;
  flags: Flag[];
  publishedAt: string;
  sha256: string;
  device: string | null;
  habit: Habit | null;
  habitMatch: (HabitMatch & { device: string }) | null;
  /** 打鍵の時間の流れの指紋（使い回しの照合用） */
  timingFp?: number[];
  /** フラグについて書き手が添えたひとこと */
  writerNote?: string | null;
  pages: number;
}

export interface Profile {
  displayName: string;
  useCase: string | null;
  habitOptIn: boolean;
}

/** 1ドキュメントに入れる記録の大きさの上限（DBの上限256KiBより小さく） */
const PAGE_BYTES = 180_000;

function paginate(events: LogEvent[]): LogEvent[][] {
  const pages: LogEvent[][] = [];
  let cur: LogEvent[] = [];
  let size = 2;
  for (const e of events) {
    const len = JSON.stringify(e).length * 2 + 1;
    if (size + len > PAGE_BYTES && cur.length) {
      pages.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(e);
    size += len;
  }
  if (cur.length || !pages.length) pages.push(cur);
  return pages;
}

const hex = (s: string) => Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (h: string) => new TextDecoder().decode(new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16))));

/** 証明書のハッシュ（#c-<所有者>-<番号>） */
export const certHash = (key: string) => `#c-${key}`;
export function parseCertKey(key: string): { owner: string; slug: string } | null {
  const m = key.match(/^([0-9a-f]+|local)-([a-z0-9]{12})$/);
  if (!m) return null;
  return { owner: m[1] === "local" ? "local" : unhex(m[1]), slug: m[2] };
}

/* ───────── 保存先 ───────── */
export interface Store {
  /** cloud = アーティファクトのDB（共有できる）、local = このブラウザだけ */
  mode: "cloud" | "local";
  listDrafts(): Promise<Draft[]>;
  getDraft(id: string): Promise<Draft | null>;
  saveDraft(d: Draft): Promise<void>;
  deleteDraft(id: string): Promise<void>;
  loadEvents(id: string): Promise<LogEvent[]>;
  saveEvents(id: string, events: LogEvent[]): Promise<void>;
  publish(draft: Draft, cert: Cert, events: LogEvent[]): Promise<string>;
  getCert(key: string): Promise<{ cert: Cert; events: LogEvent[] } | null>;
  myCerts(): Promise<Array<{ key: string; cert: Cert }>>;
  getProfile(): Promise<Profile>;
  saveProfile(p: Profile): Promise<void>;
  joinWaitlist(useCase: string, email: string, org: string): Promise<boolean>;
}

const DEFAULT_PROFILE: Profile = { displayName: "", useCase: null, habitOptIn: false };

/** このブラウザだけに保存する */
class LocalStore implements Store {
  mode = "local" as const;
  async listDrafts() {
    const ks = (await keys()).filter((k) => String(k).startsWith("kk:draft:"));
    const ds = await Promise.all(ks.map((k) => get(k) as Promise<Draft>));
    return ds.filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async getDraft(id: string): Promise<Draft | null> {
    return ((await get(`kk:draft:${id}`)) as Draft) ?? null;
  }
  async saveDraft(d: Draft) {
    await set(`kk:draft:${d.id}`, d);
  }
  async deleteDraft(id: string) {
    await del(`kk:draft:${id}`);
    await del(`kk:events:${id}`);
  }
  async loadEvents(id: string) {
    return ((await get(`kk:events:${id}`)) as LogEvent[]) ?? [];
  }
  async saveEvents(id: string, events: LogEvent[]) {
    await set(`kk:events:${id}`, events);
  }
  async publish(draft: Draft, cert: Cert, events: LogEvent[]) {
    const slug = newSlug();
    const key = `local-${slug}`;
    await set(`kk:cert:${key}`, { cert, events });
    await this.saveDraft({ ...draft, status: "published", certKey: key });
    return key;
  }
  async getCert(key: string): Promise<{ cert: Cert; events: LogEvent[] } | null> {
    return ((await get(`kk:cert:${key}`)) as { cert: Cert; events: LogEvent[] }) ?? null;
  }
  async myCerts() {
    const ks = (await keys()).filter((k) => String(k).startsWith("kk:cert:"));
    const out: Array<{ key: string; cert: Cert }> = [];
    for (const k of ks) {
      const v = (await get(k)) as { cert: Cert } | undefined;
      if (v) out.push({ key: String(k).slice(8), cert: v.cert });
    }
    return out;
  }
  async getProfile() {
    return ((await get("kk:profile")) as Profile) ?? DEFAULT_PROFILE;
  }
  async saveProfile(p: Profile) {
    await set("kk:profile", p);
  }
  async joinWaitlist() {
    return false;
  }
}

/** アーティファクトのDBに保存する。書けない人（閲覧のみの共有）には使わない */
class CloudStore implements Store {
  mode = "cloud" as const;
  private written = new Map<string, number[]>();
  constructor(
    private db: DB,
    private uid: string,
    private local: LocalStore,
  ) {}
  private get base() {
    return `data/users/${this.uid}`;
  }
  async listDrafts() {
    const q = await this.db.collection(this.base).where("kind", "==", "draft").get();
    return q.docs.map((d) => d.data() as unknown as Draft).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async getDraft(id: string) {
    const s = await this.db.doc(`${this.base}/draft-${id}`).get();
    return s.exists ? (s.data() as unknown as Draft) : null;
  }
  async saveDraft(d: Draft) {
    await this.db.doc(`${this.base}/draft-${d.id}`).set({ ...d, kind: "draft" });
  }
  async deleteDraft(id: string) {
    const q = await this.db.collection(this.base).where("docId", "==", id).get();
    for (const p of q.docs) await this.db.doc(`${this.base}/${p.id}`).delete();
    await this.db.doc(`${this.base}/draft-${id}`).delete();
    await this.local.deleteDraft(id);
  }
  async loadEvents(id: string) {
    const q = await this.db.collection(this.base).where("docId", "==", id).get();
    const pages = q.docs.map((d) => d.data() as { n: number; events: LogEvent[] }).sort((a, b) => a.n - b.n);
    const cloud = pages.flatMap((p) => p.events);
    // 手元の予備のほうが長ければ（送信前に閉じた場合）そちらを使う
    const local = await this.local.loadEvents(id);
    const events = local.length > cloud.length ? local : cloud;
    this.written.set(id, pages.map((p) => p.events.length));
    return events;
  }
  async saveEvents(id: string, events: LogEvent[]) {
    await this.local.saveEvents(id, events);
    const pages = paginate(events);
    const prev = this.written.get(id) ?? [];
    for (let n = 0; n < pages.length; n++) {
      if (prev[n] === pages[n].length) continue;
      await this.db.doc(`${this.base}/log-${id}-p${n}`).set({ kind: "log", docId: id, n, events: pages[n] });
      prev[n] = pages[n].length;
    }
    this.written.set(id, prev);
  }
  async publish(draft: Draft, cert: Cert, events: LogEvent[]) {
    const slug = newSlug();
    const pages = paginate(events);
    for (let n = 0; n < pages.length; n++) {
      await this.db.doc(`certlogs/${this.uid}/items/${slug}-${n}`).set({ events: pages[n] });
    }
    await this.db.doc(`certs/${this.uid}/items/${slug}`).set({ ...cert, pages: pages.length } as unknown as Record<string, unknown>);
    const key = `${hex(this.uid)}-${slug}`;
    await this.saveDraft({ ...draft, status: "published", certKey: key });
    return key;
  }
  async getCert(key: string) {
    const k = parseCertKey(key);
    if (!k || k.owner === "local") return this.local.getCert(key);
    const s = await this.db.doc(`certs/${k.owner}/items/${k.slug}`).get();
    if (!s.exists) return null;
    const cert = s.data() as unknown as Cert;
    const events: LogEvent[] = [];
    for (let n = 0; n < cert.pages; n++) {
      const p = await this.db.doc(`certlogs/${k.owner}/items/${k.slug}-${n}`).get();
      if (!p.exists) return null;
      events.push(...((p.data() as { events: LogEvent[] }).events ?? []));
    }
    return { cert, events };
  }
  async myCerts() {
    const q = await this.db.collection(`certs/${this.uid}/items`).get();
    return q.docs.map((d) => ({ key: `${hex(this.uid)}-${d.id}`, cert: d.data() as unknown as Cert }));
  }
  async getProfile() {
    const s = await this.db.doc(`${this.base}/profile`).get();
    return s.exists ? ({ ...DEFAULT_PROFILE, ...(s.data() as Partial<Profile>) } as Profile) : DEFAULT_PROFILE;
  }
  async saveProfile(p: Profile) {
    await this.db.doc(`${this.base}/profile`).set({ ...p });
  }
  async joinWaitlist(useCase: string, email: string, org: string) {
    try {
      await this.db.doc(`waitlist/${this.uid}/items/${useCase}`).set({ email, org, at: Date.now() });
      return true;
    } catch {
      return false;
    }
  }
}

/** 閲覧のみの人でも、公開された証明書は読めるようにする */
class ReadOnlyCloud extends LocalStore {
  constructor(private db: DB) {
    super();
  }
  async getCert(key: string) {
    const k = parseCertKey(key);
    if (!k || k.owner === "local") return super.getCert(key);
    const s = await this.db.doc(`certs/${k.owner}/items/${k.slug}`).get();
    if (!s.exists) return null;
    const cert = s.data() as unknown as Cert;
    const events: LogEvent[] = [];
    for (let n = 0; n < cert.pages; n++) {
      const p = await this.db.doc(`certlogs/${k.owner}/items/${k.slug}-${n}`).get();
      if (!p.exists) return null;
      events.push(...((p.data() as { events: LogEvent[] }).events ?? []));
    }
    return { cert, events };
  }
}

export function newSlug() {
  const a = "23456789abcdefghijkmnpqrstuvwxyz";
  const r = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(r, (b) => a[b % a.length]).join("");
}

export const newId = () => newSlug() + newSlug().slice(0, 4);

let cached: Promise<Store> | null = null;

/** 使える保存先を決める。DBに書ければ cloud、だめなら local */
export function getStore(): Promise<Store> {
  cached ??= (async () => {
    const local = new LocalStore();
    const [db, user] = await Promise.all([use<DB>("db"), use<UserNS>("user")]);
    if (!db) return local;
    const uid = user ? await user.id() : null;
    if (!uid) return new ReadOnlyCloud(db);
    // 自分の領域に書けるか確かめる（閲覧のみの共有では書けない）
    try {
      await db.doc(`data/users/${uid}/meta`).set({ seenAt: Date.now() });
      return new CloudStore(db, uid, local);
    } catch {
      return new ReadOnlyCloud(db);
    }
  })();
  return cached;
}
