import { NextResponse, type NextRequest } from "next/server";
import { orgRole } from "@/lib/proctor/server";
import { createAdminClient } from "@/lib/supabase/server";

/** 録画を主催者に見せる。断片を順番につなげて1本の動画として返す */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ attempt: string; stream: string }> }) {
  const { attempt, stream } = await params;
  if (!/^[0-9a-f-]{36}$/.test(attempt) || !["screen", "face", "hand"].includes(stream)) return new NextResponse(null, { status: 404 });
  const admin = createAdminClient();
  const { data: a } = await admin.from("attempts").select("id, exams (org_id)").eq("id", attempt).maybeSingle();
  const orgId = (a?.exams as unknown as { org_id: string } | null)?.org_id;
  if (!a || !orgId || !(await orgRole(orgId))) return new NextResponse(null, { status: 404 });
  const { data: chunks } = await admin.from("media_chunks").select("path").eq("attempt_id", attempt).eq("stream", stream).order("seq");
  if (!chunks?.length) return new NextResponse(null, { status: 404 });

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const c of chunks) {
        const { data } = await admin.storage.from("proctor").download(c.path);
        if (data) controller.enqueue(new Uint8Array(await data.arrayBuffer()));
      }
      controller.close();
    },
  });
  return new NextResponse(body, { headers: { "content-type": "video/webm", "cache-control": "private, no-store" } });
}
