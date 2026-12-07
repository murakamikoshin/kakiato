"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CharMark, Replayer, type Frame } from "@/lib/log/replay";
import type { LogEvent } from "@/lib/log/types";
import { formatClock } from "@/lib/format";

type Speed = "auto" | 1 | 10 | 60;
const SPEEDS: { value: Speed; label: string }[] = [
  { value: "auto", label: "おまかせ" },
  { value: 1, label: "等速" },
  { value: 10, label: "10倍" },
  { value: 60, label: "60倍" },
];

export interface TimelapseProps {
  events: LogEvent[];
  variant: "genko" | "page";
  /** 本文を伏せ字にする（本文非公開の証明書） */
  masked?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  controls?: boolean;
  /** 原稿用紙の列数と表示する行数 */
  cols?: number;
  rows?: number;
  /** 最初は書き終えた状態を表示する */
  startAtEnd?: boolean;
  /** シークバーに印を付ける時刻 */
  markers?: { at: number; label: string }[];
  aside?: (f: Frame) => ReactNode;
  className?: string;
  /** 引用として色を分ける貼り付けの時刻 */
  quotedAt?: ReadonlySet<number>;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function Timelapse({
  events,
  variant,
  masked = false,
  autoPlay = false,
  loop = false,
  controls = true,
  cols = 20,
  rows = 8,
  markers = [],
  startAtEnd = false,
  aside,
  className = "",
  quotedAt,
}: TimelapseProps) {
  const replayer = useMemo(() => new Replayer(events, quotedAt), [events, quotedAt]);
  const duration = replayer.duration;
  const reduced = useReducedMotion();
  const [t, setT] = useState(() => (startAtEnd ? replayer.duration : 0));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("auto");
  const tRef = useRef(startAtEnd ? replayer.duration : 0);
  const raf = useRef<number | null>(null);
  const restart = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (restart.current) clearTimeout(restart.current);
  }, []);

  // 動きを減らす設定なら最後の状態を表示する
  useEffect(() => {
    if (reduced) {
      tRef.current = duration;
      setT(duration);
      setPlaying(false);
    } else if (autoPlay) {
      setPlaying(true);
    }
  }, [reduced, autoPlay, duration]);

  const nextEventAfter = useCallback(
    (time: number) => {
      // 二分探索で time より後の最初のイベント時刻
      let lo = 0;
      let hi = events.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (events[mid][0] <= time) lo = mid + 1;
        else hi = mid;
      }
      return lo < events.length ? events[lo][0] : null;
    },
    [events],
  );

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      let next = tRef.current;
      if (speed === "auto") {
        next += dt * 6;
        // 1.2秒より長い空白は飛ばす
        const upcoming = nextEventAfter(tRef.current);
        if (upcoming !== null && upcoming - tRef.current > 1200) next = Math.max(next, upcoming - 250);
      } else {
        next += dt * speed;
      }
      if (next >= duration) {
        if (loop) {
          // 最後の状態を少し見せてから最初に戻る
          tRef.current = duration;
          setT(duration);
          setPlaying(false);
          restart.current = setTimeout(() => {
            tRef.current = 0;
            setT(0);
            setPlaying(true);
          }, 2600);
          return;
        }
        tRef.current = duration;
        setT(duration);
        setPlaying(false);
        return;
      }
      tRef.current = next;
      setT(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = null;
    };
  }, [playing, speed, duration, loop, nextEventAfter]);

  const frame = useMemo(() => replayer.at(t), [replayer, t]);

  const toggle = () => {
    if (!playing && tRef.current >= duration) {
      tRef.current = 0;
      setT(0);
    }
    setPlaying((p) => !p);
  };
  const seek = (v: number) => {
    tRef.current = v;
    setT(v);
  };

  return (
    <div className={className}>
      {variant === "genko" ? (
        <GenkoView frame={frame} cols={cols} rows={rows} masked={masked} />
      ) : (
        <PageView frame={frame} masked={masked} />
      )}
      {aside?.(frame)}
      {controls && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <button
            type="button"
            onClick={toggle}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-white hover:bg-ink-2"
            aria-label={playing ? "一時停止" : t >= duration ? "最初から再生" : "再生"}
          >
            {playing ? <Pause size={18} /> : t >= duration && duration > 0 ? <RotateCcw size={18} /> : <Play size={18} className="ml-0.5" />}
          </button>
          <div className="relative min-w-[12rem] flex-1">
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={100}
              value={t}
              onChange={(e) => seek(Number(e.target.value))}
              className="w-full accent-rokusho"
              aria-label="再生位置"
              aria-valuetext={`${formatClock(t)} / ${formatClock(duration)}`}
            />
            {markers.map((m, i) => (
              <button
                key={i}
                type="button"
                title={m.label}
                aria-label={`${formatClock(m.at)}：${m.label}`}
                onClick={() => seek(Math.max(0, m.at - 1500))}
                className="absolute -top-2 h-2.5 w-1.5 -translate-x-1/2 rounded-sm bg-caution"
                style={{ left: `${duration ? (m.at / duration) * 100 : 0}%` }}
              />
            ))}
          </div>
          <span className="tnum text-sm text-ink-2">
            {formatClock(t)} / {formatClock(duration)}
          </span>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            速さ
            <select
              value={String(speed)}
              onChange={(e) => setSpeed(e.target.value === "auto" ? "auto" : (Number(e.target.value) as Speed))}
              className="h-8 rounded-md border border-line-strong bg-sheet px-2 text-ink"
            >
              {SPEEDS.map((s) => (
                <option key={String(s.value)} value={String(s.value)}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

function charClass(frame: Frame, i: number) {
  return {
    composing: frame.composing !== null && i >= frame.composing[0] && i < frame.composing[1],
    paste: frame.marks[i] === CharMark.Paste,
    other: frame.marks[i] === CharMark.Other,
    quote: frame.marks[i] === CharMark.Quote,
  };
}

function GenkoView({ frame, cols, rows, masked }: { frame: Frame; cols: number; rows: number; masked: boolean }) {
  // 文字をマス目に流し込む（改行は行の残りを空ける）
  const cells: { ch: string; i: number }[] = [];
  const chars = Array.from(frame.text);
  let utf16 = 0;
  let prevNewline = true;
  for (const ch of chars) {
    if (ch === "\n") {
      // 行の途中なら残りを空ける。行頭での改行（空行）は1行分空ける
      const rest = cells.length % cols;
      const pad = rest ? cols - rest : prevNewline ? cols : 0;
      for (let k = 0; k < pad; k++) cells.push({ ch: "", i: -1 });
      prevNewline = true;
    } else {
      prevNewline = false;
      cells.push({ ch: masked ? "●" : ch, i: utf16 });
    }
    utf16 += ch.length;
  }
  const caretCell = cells.length;
  const totalRows = Math.max(rows, Math.ceil((caretCell + 1) / cols));
  const firstRow = Math.max(0, totalRows - rows);
  const view: ReactNode[] = [];
  for (let k = firstRow * cols; k < (firstRow + rows) * cols; k++) {
    const c = cells[k];
    const cls = c && c.i >= 0 ? charClass(frame, c.i) : null;
    view.push(
      <span
        key={k}
        data-composing={cls?.composing || undefined}
        data-paste={cls?.paste || cls?.other || undefined}
        data-quote={cls?.quote || undefined}
        data-caret={k === caretCell || undefined}
      >
        {c?.ch}
      </span>,
    );
  }
  return (
    <div className="genko-wrap" aria-hidden="true">
      <div className="genko" style={{ ["--cols" as string]: cols }}>
        {view}
      </div>
    </div>
  );
}

function PageView({ frame, masked }: { frame: Frame; masked: boolean }) {
  const caretRef = useRef<HTMLSpanElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = boxRef.current;
    const caret = caretRef.current;
    if (!box || !caret) return;
    const top = caret.offsetTop - box.offsetTop;
    if (top < box.scrollTop + 24 || top > box.scrollTop + box.clientHeight - 48) {
      box.scrollTop = Math.max(0, top - box.clientHeight / 2);
    }
  }, [frame]);

  // 同じ見た目が続く文字はまとめて1つの span にする
  const parts: ReactNode[] = [];
  let buf = "";
  let key = "";
  const text = frame.text;
  const flush = (k: number) => {
    if (!buf) return;
    const [composing, paste, other, quote] = key.split("");
    parts.push(
      <span
        key={k}
        className={
          (composing === "1" ? "underline decoration-rokusho underline-offset-4 text-ink-2 " : "") +
          (paste === "1" ? "bg-caution-soft " : "") +
          (other === "1" ? "bg-danger-soft " : "") +
          (quote === "1" ? "bg-rokusho-soft " : "")
        }
      >
        {buf}
      </span>,
    );
    buf = "";
  };
  for (let i = 0; i < text.length; i++) {
    if (i === frame.caret) {
      flush(i);
      parts.push(<span key={`c${i}`} ref={caretRef} className="kaita-caret" />);
    }
    const c = charClass(frame, i);
    const k = `${c.composing ? 1 : 0}${c.paste ? 1 : 0}${c.other ? 1 : 0}${c.quote ? 1 : 0}`;
    if (k !== key) {
      flush(i);
      key = k;
    }
    buf += masked && text[i] !== "\n" ? "●" : text[i];
  }
  flush(text.length);
  if (frame.caret >= text.length) parts.push(<span key="caret-end" ref={caretRef} className="kaita-caret" />);

  return (
    <div
      ref={boxRef}
      className="relative h-[26rem] overflow-y-auto border border-line bg-sheet px-6 py-5 sm:px-10 sm:py-8"
      aria-label="執筆の再生"
    >
      {text.length === 0 && <p className="text-ink-3">白紙の状態から再生します。</p>}
      <p className="whitespace-pre-wrap break-words font-mincho text-[1.0625rem] leading-[2.1] text-ink">{parts}</p>
    </div>
  );
}
