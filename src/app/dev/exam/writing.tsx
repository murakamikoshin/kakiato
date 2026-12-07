"use client";

import { Writer } from "@/components/writer/writer";

export function DevExamWriter() {
  return (
    <Writer
      docId="dev"
      initialTitle="2027年度 総合型選抜 小論文"
      serverEvents={[]}
      lastSeq={-1}
      createdAt={new Date().toISOString()}
      serverNow={Date.now()}
      placeholder="ここに書いてください"
      showSheets
      isAnonymous
      exam={{
        prompt: "あなたが地域の課題を一つ選び、その解決のために高校生ができることを、具体例を挙げて述べなさい。",
        deadline: Date.now() + 47 * 60_000,
        minChars: 600,
        maxChars: 800,
        onSubmit: async () => {},
      }}
    />
  );
}
