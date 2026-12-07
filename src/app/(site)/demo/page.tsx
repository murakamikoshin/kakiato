import type { Metadata } from "next";
import { Certificate } from "@/components/certificate";
import { analyze } from "@/lib/log/analyze";
import { compareHabit, computeHabit } from "@/lib/log/habit";
import { generateSampleLog } from "@/lib/log/sample";

export const metadata: Metadata = { title: "証明書の見本" };

export default function DemoPage() {
  const events = generateSampleLog();
  const a = analyze(events);
  // 見本：同じ書き手の過去5件と比べた結果
  const history = [1, 2, 3, 4, 5].map((seed) => {
    const log = generateSampleLog(seed);
    return computeHabit(log, analyze(log).metrics.charCount)!;
  });
  const match = compareHabit(computeHabit(events, a.metrics.charCount)!, history);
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
        habitMatch: match ? { ...match, device: "pc" } : null,
      }}
    />
  );
}
