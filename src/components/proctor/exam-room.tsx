"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CircleCheck, Monitor, Smartphone, TriangleAlert } from "lucide-react";
import { startAttempt, submitAttempt, type StartResult } from "@/app/actions/proctor";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Writer } from "@/components/writer/writer";
import type { LogEvent } from "@/lib/log/types";
import { sendProctorEvent, StreamRecorder } from "@/lib/proctor/media";

interface Props {
  attemptId: string;
  examTitle: string;
  candidateName: string;
  status: "setup" | "writing" | "submitted" | "expired";
  handToken: string;
  requires: { screen: boolean; face: boolean; hand: boolean };
  serverEvents: LogEvent[];
  lastSeq: number;
  nextSeq: { screen: number; face: number; hand: number };
  submittedSlug: string | null;
}

type Ready = { screen: boolean; face: boolean; hand: boolean };

export function ExamRoom(p: Props) {
  const [phase, setPhase] = useState<"setup" | "writing" | "done">(p.status === "submitted" ? "done" : "setup");
  const [ready, setReady] = useState<Ready>({ screen: !p.requires.screen, face: !p.requires.face, hand: !p.requires.hand });
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [exam, setExam] = useState<Extract<StartResult, { ok: true }> | null>(null);
  const [slug, setSlug] = useState(p.submittedSlug);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recs = useRef<Partial<Record<"screen" | "face", StreamRecorder>>>({});
  const seqs = useRef({ ...p.nextSeq });
  const faceVideo = useRef<HTMLVideoElement>(null);
  const faceStream = useRef<MediaStream | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    if (p.requires.hand) void QRCode.toDataURL(`${location.origin}/h/${p.handToken}`, { margin: 1, width: 200 }).then(setQr);
  }, [p.handToken, p.requires.hand]);

  /* ───── 画面の録画 ───── */
  const shareScreen = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "monitor", frameRate: { ideal: 2, max: 5 } },
        audio: false,
        // 画面全体を選びやすくし、タブやウィンドウだけの共有を避ける
        ...({ monitorTypeSurfaces: "include", selfBrowserSurface: "exclude", surfaceSwitching: "exclude" } as object),
      } as DisplayMediaStreamOptions);
      const track = stream.getVideoTracks()[0];
      if (track.getSettings().displaySurface !== "monitor") {
        void sendProctorEvent(p.attemptId, "screen_not_full");
        for (const t of stream.getTracks()) t.stop();
        setError("「画面全体」を選んでください。ウィンドウやタブだけの共有は使えません。");
        return;
      }
      if ((window.screen as Screen & { isExtended?: boolean }).isExtended) void sendProctorEvent(p.attemptId, "multi_screen");
      const rec = new StreamRecorder(stream, { attemptId: p.attemptId, stream: "screen" }, {
        startSeq: seqs.current.screen,
        onEnded: () => {
          seqs.current.screen = rec.nextSeq;
          setReady((r) => ({ ...r, screen: false }));
          if (phaseRef.current === "writing") {
            void sendProctorEvent(p.attemptId, "screen_ended");
            setAlert("画面の録画が止まりました。もう一度、画面全体を共有してください。");
          }
        },
      });
      rec.start();
      recs.current.screen = rec;
      void sendProctorEvent(p.attemptId, "recording_started", { stream: "screen" });
      setReady((r) => ({ ...r, screen: true }));
      setAlert(null);
    } catch {
      setError("画面を共有できませんでした。もう一度お試しください。");
    }
  };

  /* ───── 顔カメラ ───── */
  const startFace = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 10 } },
        audio: false,
      });
      faceStream.current = stream;
      if (faceVideo.current) {
        faceVideo.current.srcObject = stream;
        await faceVideo.current.play().catch(() => {});
      }
      const rec = new StreamRecorder(stream, { attemptId: p.attemptId, stream: "face" }, {
        startSeq: seqs.current.face,
        onEnded: () => {
          seqs.current.face = rec.nextSeq;
          setReady((r) => ({ ...r, face: false }));
          if (phaseRef.current === "writing") {
            void sendProctorEvent(p.attemptId, "face_ended");
            setAlert("顔カメラが止まりました。もう一度オンにしてください。");
          }
        },
      });
      rec.start();
      recs.current.face = rec;
      void sendProctorEvent(p.attemptId, "recording_started", { stream: "face" });
      setReady((r) => ({ ...r, face: true }));
    } catch {
      setError("カメラを使えませんでした。ブラウザの設定でカメラを許可してください。");
    }
  };

  /* ───── 手元カメラ（スマホ）がつながっているか ───── */
  useEffect(() => {
    if (!p.requires.hand || phase === "done") return;
    let lost = false;
    const check = async () => {
      const res = await fetch(`/api/proctor/status?attempt=${p.attemptId}`).catch(() => null);
      const ok = res?.ok ? ((await res.json()) as { handConnected: boolean }).handConnected : false;
      setReady((r) => (r.hand === ok ? r : { ...r, hand: ok }));
      if (!ok && phaseRef.current === "writing" && !lost) {
        lost = true;
        void sendProctorEvent(p.attemptId, "hand_lost");
        setAlert("スマホの手元カメラが止まっています。スマホの画面を確かめてください。");
      }
      if (ok) lost = false;
    };
    void check();
    const id = setInterval(check, 5000);
    return () => clearInterval(id);
  }, [p.attemptId, p.requires.hand, phase]);

  /* ───── 書いている間の見張り ───── */
  useEffect(() => {
    if (phase !== "writing") return;
    let last = 0;
    const note = (kind: string) => {
      if (Date.now() - last < 3000) return;
      last = Date.now();
      void sendProctorEvent(p.attemptId, kind);
    };
    const onVis = () => document.visibilityState === "hidden" && note("tab_hidden");
    const onFs = () => {
      if (!document.fullscreenElement) {
        note("fullscreen_exit");
        setAlert("全画面表示に戻してください。");
      } else setAlert(null);
    };
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [phase, p.attemptId]);

  // 画面が切り替わったら、顔カメラの映像をつなぎ直す
  useEffect(() => {
    const v = faceVideo.current;
    if (v && faceStream.current && v.srcObject !== faceStream.current) {
      v.srcObject = faceStream.current;
      void v.play().catch(() => {});
    }
  }, [phase, ready.face]);

  const allReady = ready.screen && ready.face && ready.hand;

  const begin = async () => {
    setBusy(true);
    setError(null);
    await document.documentElement.requestFullscreen?.().catch(() => {});
    const res = await startAttempt(p.attemptId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setExam(res);
    setPhase("writing");
  };

  const submit = useCallback(
    async (text: string) => {
      const res = await submitAttempt(p.attemptId, text);
      if (!res.ok) throw new Error(res.errors.join(" "));
      await Promise.all(Object.values(recs.current).map((r) => r?.stop()));
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setSlug(res.slug);
      setPhase("done");
    },
    [p.attemptId],
  );

  if (phase === "done") {
    return (
      <Shell>
        <div className="mx-auto max-w-lg py-16 text-center">
          <CircleCheck size={40} className="mx-auto text-rokusho" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold text-ink">提出しました</h1>
          <p className="mt-3 text-ink-2">お疲れさまでした。録画と書いた過程の記録は、主催者が確認します。このページは閉じてかまいません。</p>
          {slug && (
            <Link href={`/c/${slug}`} className="mt-6 inline-block text-rokusho-deep underline underline-offset-4">
              提出した証明書を見る
            </Link>
          )}
        </div>
      </Shell>
    );
  }

  if (phase === "writing" && exam) {
    return (
      <>
        {alert && (
          <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 bg-danger px-4 py-2.5 text-sm font-bold text-white" role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            {alert}
            {!ready.screen && (
              <button type="button" onClick={shareScreen} className="rounded-md bg-white px-3 py-1 text-danger">
                画面を共有する
              </button>
            )}
            {!ready.face && (
              <button type="button" onClick={startFace} className="rounded-md bg-white px-3 py-1 text-danger">
                カメラをオンにする
              </button>
            )}
            {!document.fullscreenElement && (
              <button type="button" onClick={() => void document.documentElement.requestFullscreen?.()} className="rounded-md bg-white px-3 py-1 text-danger">
                全画面に戻す
              </button>
            )}
          </div>
        )}
        <video ref={faceVideo} muted playsInline className="fixed bottom-14 right-3 z-40 hidden w-28 rounded-lg ring-2 ring-white sm:block" />
        <Writer
          docId={exam.docId}
          initialTitle={p.examTitle}
          serverEvents={p.serverEvents}
          lastSeq={p.lastSeq}
          createdAt={exam.createdAt}
          serverNow={exam.serverNow}
          placeholder="ここに書いてください"
          showSheets
          isAnonymous
          exam={{ prompt: exam.prompt, deadline: exam.deadline, minChars: exam.minChars, maxChars: exam.maxChars, onSubmit: submit }}
        />
      </>
    );
  }


  return (
    <Shell>
      <div className="mx-auto max-w-2xl py-10">
        <p className="text-sm text-ink-3">{p.candidateName} さん</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">{p.examTitle}：録画の準備</h1>
        <p className="mt-2 text-ink-2">すべて準備ができたら、お題が表示されて書き始められます。</p>
        <ol className="mt-8 space-y-4">
          {p.requires.screen && (
            <Step done={ready.screen} icon={Monitor} title="1. 画面全体を録画する" body="共有の画面で「画面全体」を選んでください。">
              {!ready.screen && (
                <Button size="sm" className="mt-3" onClick={shareScreen}>
                  画面を共有する
                </Button>
              )}
            </Step>
          )}
          {p.requires.face && (
            <Step done={ready.face} icon={Camera} title="2. 顔カメラをオンにする" body="パソコンのカメラに顔が映るようにしてください。">
              <video ref={faceVideo} muted playsInline className={`mt-3 w-40 rounded-lg ${ready.face ? "" : "hidden"}`} />
              {!ready.face && (
                <Button size="sm" className="mt-3" onClick={startFace}>
                  カメラをオンにする
                </Button>
              )}
            </Step>
          )}
          {p.requires.hand && (
            <Step done={ready.hand} icon={Smartphone} title="3. スマホで手元を録画する" body="スマホでQRコードを読み取り、キーボードと両手が映るように立てかけてください。">
              {!ready.hand && (
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {qr && <img src={qr} alt="手元カメラのページを開くQRコード" width={140} height={140} className="rounded-lg ring-1 ring-line" />}
                  <p className="text-sm text-ink-3">つながるまで待っています…</p>
                </div>
              )}
            </Step>
          )}
        </ol>
        {error && <p className="mt-5 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        <Button size="lg" className="mt-8 w-full" disabled={!allReady || busy} onClick={begin}>
          {busy ? "準備しています" : p.status === "writing" ? "続きを書く" : "お題を見て書き始める"}
        </Button>
        <p className="mt-3 text-center text-sm text-ink-3">書き始めると制限時間が始まります。全画面になり、貼り付けはできません。</p>
      </div>
    </Shell>
  );
}

/* 準備の1手順 */
function Step({ done, icon: Icon, title, body, children }: { done: boolean; icon: typeof Monitor; title: string; body: string; children?: React.ReactNode }) {
  return (
    <li className="rounded-xl bg-white p-5 ring-1 ring-line">
      <div className="flex items-start gap-3">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${done ? "bg-rokusho text-white" : "bg-rokusho-soft text-rokusho-deep"}`}>
          {done ? <CircleCheck size={20} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink">{title}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{body}</p>
          {children}
        </div>
      </div>
    </li>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-5">
          <Logo />
        </div>
      </header>
      <main className="px-5">{children}</main>
    </div>
  );
}
