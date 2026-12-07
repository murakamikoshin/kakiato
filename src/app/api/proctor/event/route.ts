import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { acceptsMedia, authorizeAttempt } from "@/lib/proctor/server";
import { createAdminClient } from "@/lib/supabase/server";

const KINDS = new Set(["screen_ended", "screen_not_full", "face_ended", "hand_lost", "fullscreen_exit", "tab_hidden", "multi_screen", "recording_started", "motion"]);

/** 監視中の出来事と、手元カメラの手の動きを受け取る */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { attemptId?: unknown; kind?: unknown; detail?: unknown; token?: unknown } | null;
  if (!body || typeof body.kind !== "string" || !KINDS.has(body.kind)) return NextResponse.json({ error: "invalid" }, { status: 422 });
  if (JSON.stringify(body.detail ?? null).length > 20_000) return NextResponse.json({ error: "too large" }, { status: 422 });
  const a = await authorizeAttempt(body.attemptId, body.token);
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!acceptsMedia(a)) return NextResponse.json({ error: "closed" }, { status: 422 });
  const admin = createAdminClient();

  if (body.kind === "motion") {
    // スマホからだけ受け付ける
    if (typeof body.token !== "string") return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const samples = Array.isArray(body.detail)
      ? (body.detail as unknown[]).filter(
          (s): s is { t: number; m: number } =>
            !!s && typeof (s as { t: unknown }).t === "number" && typeof (s as { m: unknown }).m === "number",
        )
      : [];
    const { data } = await admin.from("attempts").select("motion").eq("id", a.id).single();
    const motion = [...((data?.motion as { t: number; m: number }[]) ?? []), ...samples].slice(-20_000);
    await admin.from("attempts").update({ motion, hand_seen_at: new Date().toISOString() }).eq("id", a.id);
    return NextResponse.json({ ok: true });
  }

  await admin.from("proctor_events").insert({ attempt_id: a.id, kind: body.kind, detail: body.detail ?? null });
  return NextResponse.json({ ok: true });
}
