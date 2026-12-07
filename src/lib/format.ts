/** 再生位置の表示（1:02:03 / 12:34） */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

/** 所要時間の表示（2時間14分 / 38分 / 45秒） */
export function formatDuration(ms: number): string {
  const totalMin = Math.round(ms / 60000);
  if (ms < 60_000) return `${Math.round(ms / 1000)}秒`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h}時間${m ? `${m}分` : ""}` : `${m}分`;
}

export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString("ja-JP");

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** 原稿用紙（400字）換算 */
export const genkoSheets = (chars: number) => Math.round((chars / 400) * 10) / 10;
