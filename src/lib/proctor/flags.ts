import type { Flag } from "@/lib/log/types";
import { SYNC_OK, type SyncResult } from "./sync";

/** 監視中に記録すること */
export type ProctorEventKind =
  | "screen_ended" // 画面の共有が止まった
  | "screen_not_full" // 画面全体ではなく、ウィンドウやタブだけを共有した
  | "face_ended" // 顔カメラが止まった
  | "hand_lost" // 手元カメラから映像が届かなくなった
  | "fullscreen_exit" // 書く画面の全画面表示をやめた
  | "tab_hidden" // 書く画面から離れた
  | "multi_screen"; // 画面が2つ以上つながっている

const LABEL: Record<ProctorEventKind, string> = {
  screen_ended: "書いている途中で、画面の録画が止まりました。",
  screen_not_full: "画面全体ではなく、一部だけが録画されています。",
  face_ended: "書いている途中で、顔カメラが止まりました。",
  hand_lost: "書いている途中で、手元カメラの映像が途切れました。",
  fullscreen_exit: "書いている途中で、全画面表示をやめた時間があります。",
  tab_hidden: "書いている途中で、書く画面から離れた時間があります。",
  multi_screen: "画面が2つ以上つながっていました。",
};

export function proctorFlags(kinds: readonly string[], sync: SyncResult | null, requireHand: boolean): Flag[] {
  const flags: Flag[] = [...new Set(kinds)]
    .filter((k): k is ProctorEventKind => k in LABEL)
    .map((k) => ({ code: "proctor_event" as const, message: LABEL[k] }));
  if (requireHand && sync?.score !== null && sync?.score !== undefined && sync.score < SYNC_OK) {
    flags.push({ code: "hand_mismatch", message: `手元カメラに映った手の動きと、打鍵の記録がそろっていません（一致度 ${sync.score}）。` });
  }
  return flags;
}

export const PROCTOR_LABEL = LABEL;
