/**
 * 立ち会いモードの録画（ブラウザ側）。
 * MediaRecorder で10秒ごとの断片にして、順番にサーバーへ送る。送れなかった断片は手元に残して送り直す。
 */
export type StreamKind = "screen" | "face" | "hand";

export interface UploadTarget {
  attemptId: string;
  stream: StreamKind;
  /** 手元カメラ（スマホ）は合言葉で送る */
  handToken?: string;
}

function pickMime(): string | undefined {
  const cands = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  return cands.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
}

const BITRATE: Record<StreamKind, number> = { screen: 150_000, face: 100_000, hand: 120_000 };

export class StreamRecorder {
  private rec: MediaRecorder | null = null;
  private queue: { seq: number; blob: Blob; startedAt: number }[] = [];
  private seq = 0;
  private sending = false;
  private chunkStart = Date.now();
  stopped = false;

  constructor(
    private stream: MediaStream,
    private target: UploadTarget,
    private opts: { onEnded?: () => void; onError?: (msg: string) => void; startSeq?: number } = {},
  ) {
    this.seq = opts.startSeq ?? 0;
  }

  /** 次に使う番号（録画をやり直すとき、続きの番号から始めるため） */
  get nextSeq() {
    return this.seq;
  }

  start() {
    const mimeType = pickMime();
    this.rec = new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: BITRATE[this.target.stream] });
    this.chunkStart = Date.now();
    this.rec.ondataavailable = (e) => {
      if (!e.data.size) return;
      this.queue.push({ seq: this.seq++, blob: e.data, startedAt: this.chunkStart });
      this.chunkStart = Date.now();
      void this.send();
    };
    this.rec.start(10_000);
    for (const t of this.stream.getVideoTracks()) {
      t.addEventListener("ended", () => {
        if (!this.stopped) this.opts.onEnded?.();
      });
    }
  }

  private async send() {
    if (this.sending) return;
    this.sending = true;
    let delay = 1000;
    while (this.queue.length) {
      const c = this.queue[0];
      const fd = new FormData();
      fd.set("attemptId", this.target.attemptId);
      fd.set("stream", this.target.stream);
      fd.set("seq", String(c.seq));
      fd.set("startedAt", String(c.startedAt));
      if (this.target.handToken) fd.set("token", this.target.handToken);
      fd.set("file", c.blob, `${c.seq}.webm`);
      try {
        const res = await fetch("/api/proctor/media", { method: "POST", body: fd });
        if (res.ok || res.status === 409) {
          this.queue.shift();
          delay = 1000;
          continue;
        }
        if (res.status === 403 || res.status === 422) {
          // 受け付けられない（締め切り後など）。送るのをやめる
          this.queue.length = 0;
          this.opts.onError?.("録画を送れませんでした");
          break;
        }
      } catch {
        /* 通信が切れた。待って送り直す */
      }
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 30_000);
    }
    this.sending = false;
  }

  /** 録画を止めて、残りを送り切る */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.rec && this.rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        this.rec!.addEventListener("stop", () => resolve(), { once: true });
        this.rec!.stop();
      });
    }
    for (const t of this.stream.getTracks()) t.stop();
    const until = Date.now() + 20_000;
    while ((this.queue.length || this.sending) && Date.now() < until) await new Promise((r) => setTimeout(r, 300));
  }
}

/** 映像の「動きの大きさ」を1秒ごとに測る（手元カメラ用）。小さく縮めて前のコマとの差を取る */
export function startMotionSampler(video: HTMLVideoElement, onSample: (s: { t: number; m: number }) => void): () => void {
  const W = 32;
  const H = 24;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let prev: Uint8ClampedArray | null = null;
  let sum = 0;
  let n = 0;
  let second = Math.floor(Date.now() / 1000);
  const id = setInterval(() => {
    if (!ctx || video.readyState < 2) return;
    ctx.drawImage(video, 0, 0, W, H);
    const px = ctx.getImageData(0, 0, W, H).data;
    if (prev) {
      let d = 0;
      for (let i = 0; i < px.length; i += 4) d += Math.abs(px[i] + px[i + 1] + px[i + 2] - prev[i] - prev[i + 1] - prev[i + 2]) / 3;
      sum += d / (W * H);
      n++;
    }
    prev = px.slice();
    const s = Math.floor(Date.now() / 1000);
    if (s !== second) {
      if (n) onSample({ t: second * 1000, m: Math.round((sum / n) * 10) / 10 });
      sum = 0;
      n = 0;
      second = s;
    }
  }, 200);
  return () => clearInterval(id);
}

/** 監視の出来事をサーバーに送る */
export async function sendProctorEvent(attemptId: string, kind: string, detail?: unknown, handToken?: string) {
  try {
    await fetch("/api/proctor/event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ attemptId, kind, detail, token: handToken }),
      keepalive: true,
    });
  } catch {
    /* 失敗しても続ける（録画は別に残っている） */
  }
}
