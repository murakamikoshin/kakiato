import { getCertificate } from "@/lib/certificate";
import { renderCard } from "@/lib/card";
import { env } from "@/lib/env";

export const revalidate = 86400;

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCertificate(slug);
  if (!c) return new Response("not found", { status: 404 });
  return renderCard({
    title: c.title,
    author: c.displayName || "書き手",
    metrics: c.metrics,
    publishedAt: c.publishedAt,
    url: `${env.siteUrl}/c/${slug}`,
    recordId: slug.toUpperCase(),
  });
}
