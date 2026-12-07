"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CircleCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendProctorEvent, startMotionSampler, StreamRecorder } from "@/lib/proctor/media";

/** スマホで手元（キーボードと手）を録画する */
export function HandCamera({ attemptId, token, candidateName, startSeq }: { attemptId: string; token: string; candidateName: string; startSeq: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"idle" | "on" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const stops = useRef<(() => void)[]>([]);

  useEffect(() => () => stops.current.forEach((f) => f()), []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 10 } },
        audio: false,
      });
      if (video.current) {
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
      }
      const rec = new StreamRecorder(stream, { attemptId, stream: "hand", handToken: token }, {
        startSeq,
        onEnded: () => {
          setState("error");
          setMessage("カメラが止まりました。このページを開き直してください。");
        },
        onError: (m) => setMessage(m),
      });
      rec.start();
      // 手の動きを1秒ごとに測り、10秒ごとにまとめて送る
      let batch: { t: number; m: number }[] = [];
      const stopSampler = startMotionSampler(video.current!, (s) => batch.push(s));
      const flush = setInterval(() => {
        if (!batch.length) return;
        const b = batch;
        batch = [];
        void sendProctorEvent(attemptId, "motion", b, token);
      }, 10_000);
      // 画面が消えると録画が止まるので、つけたままにする
      const lock = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => void }> } }).wakeLock
        ?.request("screen")
        .catch(() => null);
      stops.current = [stopSampler, () => clearInterval(flush), () => lock?.release(), () => void rec.stop()];
      setState("on");
    } catch {
      setState("error");
      setMessage("カメラを使えませんでした。ブラウザの設定でカメラを許可してください。");
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-8">
      <p className="text-sm text-ink-3">{candidateName} さんの手元カメラ</p>
      <h1 className="mt-1 text-xl font-bold text-ink">キーボードと手が映るように置いてください</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">
        スマホを横向きに立てかけ、キーボード全体と両手が映る位置に置きます。書き終えるまで、この画面を開いたままにしてください。
      </p>
      <div className="mt-5 overflow-hidden rounded-xl bg-ink">
        <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
      </div>
      {state === "idle" && (
        <Button size="lg" className="mt-5 w-full" onClick={start}>
          <Camera size={18} aria-hidden="true" />
          カメラをオンにする
        </Button>
      )}
      {state === "on" && (
        <p className="mt-5 flex items-center gap-2 rounded-lg bg-rokusho-soft px-4 py-3 font-bold text-rokusho-deep">
          <CircleCheck size={18} aria-hidden="true" />
          録画中です。パソコンに戻ってください
        </p>
      )}
      {message && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {message}
        </p>
      )}
    </main>
  );
}
