import { NextResponse, type NextRequest } from "next/server";
import { authorizeAttempt } from "@/lib/proctor/server";
import { createAdminClient } from "@/lib/supabase/server";

/** 書く端末が、スマホの手元カメラがつながったかを確かめる */
export async function GET(req: NextRequest) {
  const a = await authorizeAttempt(req.nextUrl.searchParams.get("attempt"));
  if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data } = await createAdminClient().from("attempts").select("hand_seen_at").eq("id", a.id).single();
  const seen = data?.hand_seen_at ? Date.parse(data.hand_seen_at) : 0;
  return NextResponse.json({ handConnected: Date.now() - seen < 30_000 });
}
