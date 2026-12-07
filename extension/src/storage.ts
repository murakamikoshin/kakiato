import type { LogEvent } from "@/lib/log/types";

/** 拡張機能の保存領域（chrome.storage.local） */
export interface Rec {
  id: string;
  url: string;
  origin: string;
  pageTitle: string;
  fieldKey: string;
  fieldLabel: string;
  createdAt: number;
  updatedAt: number;
  events: LogEvent[];
  lastText: string;
  chars: number;
}

const st = () => chrome.storage.local;

export async function listRecs(): Promise<Rec[]> {
  const all = await st().get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith("rec:"))
    .map(([, v]) => v as Rec)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getRec(id: string): Promise<Rec | null> {
  const v = await st().get(`rec:${id}`);
  return (v[`rec:${id}`] as Rec) ?? null;
}

export async function putRec(r: Rec) {
  await st().set({ [`rec:${r.id}`]: r });
}

export async function deleteRec(id: string) {
  await st().remove(`rec:${id}`);
}

export async function getSites(): Promise<string[]> {
  const v = await st().get("sites");
  return (v.sites as string[]) ?? [];
}

export async function setSites(sites: string[]) {
  await st().set({ sites });
}

export function newId() {
  const a = "23456789abcdefghijkmnpqrstuvwxyz";
  return Array.from(crypto.getRandomValues(new Uint8Array(14)), (b) => a[b % a.length]).join("");
}

export const scriptId = (origin: string) => "kk-" + origin.replace(/[^a-z0-9]/gi, "_");
