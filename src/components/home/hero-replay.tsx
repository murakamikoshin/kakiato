"use client";

import { useEffect, useMemo, useState } from "react";
import { Timelapse } from "@/components/timelapse";
import { generateSampleLog } from "@/lib/log/sample";
import { num } from "@/lib/format";

export function HeroReplay() {
  const events = useMemo(() => generateSampleLog(), []);
  // スマホではマス目を大きくする
  const [cols, setCols] = useState(18);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 639px)");
    const on = () => setCols(m.matches ? 12 : 18);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  // index ごとの累計（打鍵・確定・書き直し）
  const totals = useMemo(() => {
    const keys = new Uint32Array(events.length + 1);
    const commits = new Uint32Array(events.length + 1);
    const fixes = new Uint32Array(events.length + 1);
    events.forEach((e, i) => {
      keys[i + 1] = keys[i] + (e[1] === "k" ? 1 : 0);
      commits[i + 1] = commits[i] + (e[1] === "m" ? 1 : 0);
      fixes[i + 1] = fixes[i] + (e[1] === "d" || (e[1] === "m" && e[4] >= 2) ? 1 : 0);
    });
    return { keys, commits, fixes };
  }, [events]);

  return (
    <figure>
      <Timelapse
        events={events}
        variant="genko"
        cols={cols}
        rows={cols === 12 ? 8 : 7}
        autoPlay
        loop
        controls={false}
        aside={(f) => (
          <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
            {[
              ["打鍵", totals.keys[f.index]],
              ["変換の確定", totals.commits[f.index]],
              ["書き直し", totals.fixes[f.index]],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt className="text-ink-3">{label}</dt>
                <dd className="tnum font-mincho text-2xl text-ink">{num(value as number)}</dd>
              </div>
            ))}
          </dl>
        )}
      />
      <figcaption className="mt-3 text-sm text-ink-3">見本の記録を早送りで再生しています。下線は変換中の文字です。</figcaption>
    </figure>
  );
}
