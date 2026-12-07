import { NextResponse, type NextRequest } from "next/server";
import { isValidEvent } from "@/lib/log/analyze";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

const MAX_BYTES = 1_000_000;
const MAX_EVENTS = 2000;

/**
 * 執筆中の記録（チャンク）を受け取る。
 * 409 = 受け取り済み（重複）、400 = 形式エラーや順番抜け（クライアントは再送する）、403/422 = 受け付けない（破棄する）
 */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ error: "too large" }, { status: 422 });

  let body: { documentId?: unknown; seq?: unknown; events?: unknown; tEnd?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 422 });
  }
  const { documentId, seq, events, tEnd } = body;
  if (
    typeof documentId !== "string" ||
    !Number.isInteger(seq) ||
    (seq as number) < 0 ||
    !Array.isArray(events) ||
    events.length === 0 ||
    events.length > MAX_EVENTS ||
    !events.every(isValidEvent) ||
    typeof tEnd !== "number" ||
    tEnd !== events[events.length - 1][0]
  ) {
    return NextResponse.json({ error: "invalid chunk" }, { status: 422 });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const { data: doc } = await admin
    .from("documents")
    .select("id, user_id, status, last_seq, deleted_at, attempt_id")
    .eq("id", documentId)
    .maybeSingle();
  if (!doc || doc.user_id !== auth.user.id || doc.deleted_at) return NextResponse.json({ error: "not found" }, { status: 403 });
  if (doc.status !== "draft") return NextResponse.json({ error: "already published" }, { status: 422 });
  // 立ち会いモードの試験は、締め切りを過ぎた記録を受け付けない（通信の遅れに1分の余裕）
  if (doc.attempt_id) {
    const { data: at } = await admin.from("attempts").select("deadline").eq("id", doc.attempt_id).maybeSingle();
    if (at?.deadline && Date.now() > Date.parse(at.deadline) + 60_000) return NextResponse.json({ error: "deadline" }, { status: 422 });
  }

  const s = seq as number;
  if (s <= doc.last_seq) return NextResponse.json({ ok: true, duplicate: true }, { status: 409 });
  if (s > doc.last_seq + 1) return NextResponse.json({ error: "out of order", expected: doc.last_seq + 1 }, { status: 400 });

  const { error } = await admin
    .from("log_chunks")
    .insert({ document_id: documentId, seq: s, events, client_t_end: tEnd });
  if (error) {
    if (error.code === "23505") return NextResponse.json({ ok: true, duplicate: true }, { status: 409 });
    return NextResponse.json({ error: "insert failed" }, { status: 500 });
  }
  await admin.from("documents").update({ last_seq: s }).eq("id", documentId).lt("last_seq", s);
  return NextResponse.json({ ok: true });
}
