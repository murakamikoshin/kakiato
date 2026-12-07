import { BADGES, type BadgeStyle } from "@/lib/badge";
import { getCertificate } from "@/lib/certificate";
import { num } from "@/lib/format";

export const revalidate = 86400;

/** ブログなどに貼るバッジ。?style=rule（既定）| seal | genko */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const style = (new URL(req.url).searchParams.get("style") ?? "rule") as BadgeStyle;
  const make = BADGES[style] ?? BADGES.rule;
  const c = await getCertificate(slug);
  if (!c) return new Response("not found", { status: 404 });
  return new Response(make(num(c.metrics.charCount)), {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=86400" },
  });
}
