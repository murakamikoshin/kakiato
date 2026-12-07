"use client";

import { useEffect, useMemo, useState } from "react";
import { Timelapse } from "@/components/timelapse";
import { LogoMark } from "@/components/logo";
import { emblem } from "@/lib/badge";
import { generateSampleLog } from "@/lib/log/sample";
import { countChars } from "@/lib/log/analyze";
import { replayText } from "@/lib/log/replay";
import { num } from "@/lib/format";

/** トップの右側に置く、証明書ページの実物（見本の記録を再生し続ける） */
export function ProductMock() {
  const events = useMemo(() => generateSampleLog(), []);
  const chars = useMemo(() => countChars(replayText(events)), [events]);
  const [cols, setCols] = useState(16);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 639px)");
    const on = () => setCols(m.matches ? 12 : 16);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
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
    <figure className="relative" aria-label="証明書ページの見本。記録を再生しています">
      <div className="overflow-hidden rounded-xl bg-white shadow-[0_1px_2px_rgba(16,24,40,.06),0_12px_32px_-8px_rgba(16,24,40,.18)] ring-1 ring-ink/8">
        {/* ブラウザの枠 */}
        <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <i className="size-2.5 rounded-full bg-ink/15" />
            <i className="size-2.5 rounded-full bg-ink/15" />
            <i className="size-2.5 rounded-full bg-ink/15" />
          </span>
          <span className="flex-1 truncate rounded-md bg-white px-3 py-1 text-xs text-ink-3 ring-1 ring-line">kakiato.jp/c/k8m2x7</span>
        </div>

        <div className="p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs text-ink-3">
                <LogoMark size={14} />
                見本 花子の執筆記録
              </p>
              <p className="mt-2 font-mincho text-2xl font-semibold text-ink">金木犀</p>
            </div>
            <div
              className="-mr-1 -mt-1 hidden shrink-0 sm:block"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: emblem(num(chars), 84) }}
            />
          </div>

          <div className="mt-5">
            <Timelapse
              events={events}
              variant="genko"
              cols={cols}
              rows={cols === 12 ? 7 : 6}
              autoPlay
              loop
              controls={false}
              aside={(f) => (
                <dl className="mt-5 grid grid-cols-3 divide-x divide-line border-t border-line pt-4">
                  {[
                    ["打鍵", totals.keys[f.index]],
                    ["変換の確定", totals.commits[f.index]],
                    ["書き直し", totals.fixes[f.index]],
                  ].map(([label, value]) => (
                    <div key={label as string} className="px-3 first:pl-0">
                      <dt className="text-[11px] text-ink-3">{label}</dt>
                      <dd className="tnum mt-0.5 text-xl font-bold tracking-tight text-ink">{num(value as number)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            />
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-xs text-ink-3">見本の記録を再生しています</figcaption>
    </figure>
  );
}
