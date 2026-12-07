import { get, set } from "idb-keyval";
import type { LogEvent } from "./types";

export interface Chunk {
  seq: number;
  events: LogEvent[];
  tEnd: number;
}

export type SyncStatus = "saved" | "saving" | "offline";

const key = (docId: string) => `kaita:pending:${docId}`;

export async function loadPending(docId: string): Promise<Chunk[]> {
  try {
    return ((await get(key(docId))) as Chunk[] | undefined) ?? [];
  } catch {
    return [];
  }
}

/**
 * 記録を5秒ごと（または100件ごと）にまとめてサーバーへ送る。
 * 送れなかった分は IndexedDB に残し、次の機会に送り直す。
 */
export class ChunkQueue {
  private buffer: LogEvent[] = [];
  private pending: Chunk[];
  private nextSeq: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inflight = false;
  private retryMs = 2000;

  constructor(
    private docId: string,
    opts: { nextSeq: number; pending: Chunk[]; onStatus?: (s: SyncStatus) => void },
  ) {
    this.pending = opts.pending;
    this.nextSeq = opts.nextSeq;
    this.onStatus = opts.onStatus ?? (() => {});
    if (this.pending.length) void this.send();
  }

  private onStatus: (s: SyncStatus) => void;

  push(events: LogEvent[]) {
    this.buffer.push(...events);
    if (this.buffer.length >= 100) this.close();
    else if (!this.timer) this.timer = setTimeout(() => this.close(), 5000);
  }

  /** 未送信のものが残っているか */
  get dirty(): boolean {
    return this.buffer.length > 0 || this.pending.length > 0 || this.inflight;
  }

  private close() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.buffer.length) return;
    const events = this.buffer;
    this.buffer = [];
    this.pending.push({ seq: this.nextSeq++, events, tEnd: events[events.length - 1][0] });
    void this.persist();
    void this.send();
  }

  private async persist() {
    try {
      await set(key(this.docId), this.pending);
    } catch {
      /* 保存できない環境（プライベートモード等）ではメモリだけで続ける */
    }
  }

  private async send(): Promise<void> {
    if (this.inflight || !this.pending.length) return;
    this.inflight = true;
    this.onStatus("saving");
    const chunk = this.pending[0];
    try {
      const res = await fetch("/api/chunks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ documentId: this.docId, ...chunk }),
        keepalive: true,
      });
      if (res.ok || res.status === 409) {
        this.pending.shift();
        this.retryMs = 2000;
        await this.persist();
      } else if (res.status === 422 || res.status === 403) {
        // 受け付けられない（公開済みなど）ものは捨てる
        this.pending.shift();
        await this.persist();
      } else {
        throw new Error(String(res.status));
      }
    } catch {
      this.inflight = false;
      this.onStatus("offline");
      setTimeout(() => void this.send(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 60_000);
      return;
    }
    this.inflight = false;
    if (this.pending.length) void this.send();
    else this.onStatus(this.buffer.length ? "saving" : "saved");
  }

  /** すぐに送る。公開ボタンを押したときに使い、送り終わるまで待てる */
  async flush(timeoutMs = 10_000): Promise<boolean> {
    this.close();
    const start = Date.now();
    while (this.pending.length || this.inflight) {
      if (Date.now() - start > timeoutMs) return false;
      if (!this.inflight) void this.send();
      await new Promise((r) => setTimeout(r, 150));
    }
    return true;
  }

  /** ページを閉じるとき。待てないので sendBeacon で送る（重複はサーバーが無視する） */
  beacon() {
    this.close();
    for (const c of this.pending) {
      const blob = new Blob([JSON.stringify({ documentId: this.docId, ...c })], { type: "application/json" });
      navigator.sendBeacon?.("/api/chunks", blob);
    }
  }
}
