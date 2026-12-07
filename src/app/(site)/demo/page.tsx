import type { Metadata } from "next";
import { Certificate } from "@/components/certificate";
import { analyze } from "@/lib/log/analyze";
import { generateSampleLog } from "@/lib/log/sample";

export const metadata: Metadata = { title: "証明書の見本" };

export default function DemoPage() {
  const events = generateSampleLog();
  const a = analyze(events);
  return (
    <Certificate
      demo
      data={{
        title: "金木犀",
        content: a.text,
        showContent: true,
        displayName: null,
        metrics: a.metrics,
        flags: a.flags,
        publishedAt: null,
        sha256: null,
        events,
        watermark: true,
        cardUrl: "/demo-card",
      }}
    />
  );
}
