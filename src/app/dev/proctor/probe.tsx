"use client";

import { useRef, useState } from "react";
import { startMotionSampler, StreamRecorder } from "@/lib/proctor/media";

export function ProctorProbe() {
  const video = useRef<HTMLVideoElement>(null);
  const [log, setLog] = useState<string[]>([]);
  const add = (s: string) => setLog((l) => [...l, s]);
  const recs = useRef<StreamRecorder[]>([]);
  const run = async () => {
    const screen = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "monitor", frameRate: 2 }, audio: false });
    add(`screen surface=${screen.getVideoTracks()[0].getSettings().displaySurface}`);
    const cam = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, frameRate: 10 }, audio: false });
    video.current!.srcObject = cam;
    await video.current!.play();
    const a = new StreamRecorder(screen, { attemptId: "00000000-0000-0000-0000-000000000000", stream: "screen" });
    const b = new StreamRecorder(cam, { attemptId: "00000000-0000-0000-0000-000000000000", stream: "hand", handToken: "t" }, { startSeq: 5 });
    a.start();
    b.start();
    recs.current = [a, b];
    startMotionSampler(video.current!, (s) => add(`motion ${s.m}`));
    add("started");
  };
  const stop = async () => {
    await Promise.all(recs.current.map((r) => r.stop()));
    add("stopped");
  };
  return (
    <main style={{ padding: 20 }}>
      <button id="run" onClick={run}>run</button> <button id="stop" onClick={stop}>stop</button>
      <video ref={video} muted playsInline width={160} />
      <pre id="log">{log.join("\n")}</pre>
    </main>
  );
}
