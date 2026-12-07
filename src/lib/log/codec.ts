import { isValidEvent } from "./analyze";
import type { LogEvent } from "./types";

/** 公開済みログ（gzip した JSON）をブラウザで展開する */
export async function decodeLogResponse(res: Response): Promise<LogEvent[]> {
  if (!res.ok || !res.body) throw new Error("記録を読み込めませんでした。");
  const stream = res.body.pipeThrough(new DecompressionStream("gzip"));
  const json = await new Response(stream).json();
  if (!Array.isArray(json) || !json.every(isValidEvent)) throw new Error("記録の形式が正しくありません。");
  return json as LogEvent[];
}
