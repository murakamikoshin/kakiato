"use client";

import { useEffect, useState } from "react";
import { decodeLogResponse } from "@/lib/log/codec";
import type { Flag, LogEvent } from "@/lib/log/types";
import { Timelapse } from "./timelapse";

export function CertificatePlayer({
  logUrl,
  events: initial,
  masked,
  flags,
}: {
  logUrl?: string;
  events?: LogEvent[];
  masked: boolean;
  flags: Flag[];
}) {
  const [events, setEvents] = useState<LogEvent[] | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initial || !logUrl) return;
    let cancelled = false;
    fetch(logUrl)
      .then(decodeLogResponse)
      .then((e) => !cancelled && setEvents(e))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [logUrl, initial]);

  if (error) {
    return (
      <p className="mt-4 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
        {error}ページを再読み込みしてください。
      </p>
    );
  }
  if (!events) {
    return (
      <div className="mt-4 flex h-[26rem] items-center justify-center border border-line bg-sheet text-sm text-ink-3" role="status">
        記録を読み込んでいます
      </div>
    );
  }
  const markers = flags.flatMap((f) => (f.at ?? []).map((at) => ({ at, label: f.message })));
  return <Timelapse className="mt-4" events={events} variant="page" masked={masked} markers={markers} startAtEnd />;
}
