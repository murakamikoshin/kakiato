import { renderCard } from "@/lib/card";
import { env } from "@/lib/env";
import { analyze } from "@/lib/log/analyze";
import { generateSampleLog } from "@/lib/log/sample";

export const dynamic = "force-static";

/** 見本の証明書カード */
export async function GET() {
  const a = analyze(generateSampleLog());
  return renderCard({
    title: "金木犀",
    author: "見本 花子",
    metrics: a.metrics,
    publishedAt: "2026-12-07T03:00:00Z",
    url: `${env.siteUrl}/demo`,
    recordId: "SAMPLE000000",
    sample: true,
  });
}
