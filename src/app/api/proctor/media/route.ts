import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { acceptsMedia, authorizeAttempt } from "@/lib/proctor/server";
import { createAdminClient } from "@/lib/supabase/server";

const MAX_CHUNK = 8_000_000;

/** 録画の断片を受け取る */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const fd = await req.formData().catch(() => null);
  if (!fd) return NextResponse.json({ error: "bad form" }, { status: 422 });
  const stream = fd.get("stream");
  const seq = Number(fd.get("seq"));
  const startedAt = Number(fd.get("startedAt"));
  const file = fd.get("file");
  if (
    (stream !== "screen" && stream !== "face" && stream !== "hand") ||
    !Number.isInteger(seq) ||
    seq < 0 ||
    !Number.isFinite(startedAt) ||
    !(file instanceof Blob) ||
    file.size === 0 ||
    file.size > MAX_CHUNK
  ) {
    return NextResponse.json({ error: "invalid" }, { status: 422 });
  }
  const token = fd.get("token");
  // 手元カメラはスマホから合言葉で、画面と顔は受験者本人から
  if ((stream === "hand") !== (typeof token === "string" && token.length > 0)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const a = await authorizeAttempt(fd.get("attemptId"), token);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!acceptsMedia(a)) return NextResponse.json({ error: "closed" }, { status: 422 });

  const admin = createAdminClient();
  const path = `${a.id}/${stream}/${String(seq).padStart(6, "0")}.webm`;
  const { error: upErr } = await admin.storage
    .from("proctor")
    .upload(path, file, { contentType: file.type || "video/webm", upsert: false });
  if (upErr && !/exists/i.test(upErr.message)) return NextResponse.json({ error: "upload failed" }, { status: 500 });
  const { error } = await admin.from("media_chunks").insert({
    attempt_id: a.id,
    stream,
    seq,
    path,
    bytes: file.size,
    // 端末の時計は信じすぎない（サーバーの受け取り時刻も別に残る）
    started_at: new Date(Math.min(startedAt, Date.now())).toISOString(),
  });
  if (error?.code === "23505") return NextResponse.json({ ok: true, duplicate: true }, { status: 409 });
  if (error) return NextResponse.json({ error: "db" }, { status: 500 });
  if (stream === "hand") await admin.from("attempts").update({ hand_seen_at: new Date().toISOString() }).eq("id", a.id);
  return NextResponse.json({ ok: true });
}
