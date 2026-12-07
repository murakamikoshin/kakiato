"use client";

import { useEffect, useMemo, useState } from "react";
import { decodeLogResponse } from "@/lib/log/codec";
import { composition, percentages } from "@/lib/log/composition";
import type { LogEvent } from "@/lib/log/types";
import { num } from "@/lib/format";

const PARTS = [
  { key: "typed", label: "手で打った", color: "bg-rokusho" },
  { key: "quoted", label: "出典つきの引用", color: "bg-rokusho-rule" },
  { key: "pasted", label: "貼り付け", color: "bg-caution" },
  { key: "other", label: "キーボード以外", color: "bg-danger" },
] as const;

/** 本文の内訳（何%を手で打ったか） */
export function CompositionBar({ logUrl, events: initial, quotedAt = [] }: { logUrl?: string; events?: LogEvent[]; quotedAt?: number[] }) {
  const [events, setEvents] = useState<LogEvent[] | null>(initial ?? null);
  useEffect(() => {
    if (initial || !logUrl) return;
    let alive = true;
    fetch(logUrl)
      .then(decodeLogResponse)
      .then((e) => alive && setEvents(e))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [logUrl, initial]);
  const key = quotedAt.join(",");
  const c = useMemo(() => (events ? composition(events, new Set(quotedAt)) : null), [events, key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c || !c.total) return null;
  const p = percentages(c);
  const shown = PARTS.filter((x) => c[x.key] > 0);
  return (
    <div>
      <p className="flex items-baseline gap-2">
        <span className="tnum font-mincho text-[2rem] leading-none text-ink">{p.typed >= 1 ? p.typed : "1未満"}</span>
        <span className="text-ink-2">%を手で打っています</span>
      </p>
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-line" role="img" aria-label={shown.map((x) => `${x.label}${p[x.key]}%`).join("、")}>
        {shown.map((x) => (
          <div key={x.key} className={x.color} style={{ width: `${(c[x.key] / c.total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        {shown.map((x) => (
          <li key={x.key} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-full ${x.color}`} aria-hidden="true" />
            {x.label} <span className="tnum">{p[x.key] === 0.5 ? "1%未満" : `${p[x.key]}%`}</span>
            <span className="tnum text-ink-3">（{num(c[x.key])}文字）</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
