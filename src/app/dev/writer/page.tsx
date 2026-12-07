import { notFound } from "next/navigation";
import { Writer } from "@/components/writer/writer";

/** 開発時だけ使う、サーバーなしのエディタ確認用ページ */
export default function DevWriter() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Writer
      docId="dev"
      initialTitle=""
      serverEvents={[]}
      lastSeq={-1}
      createdAt={new Date().toISOString()}
      serverNow={Date.now()}
      placeholder="書き出しの一文から"
      showSheets
      isAnonymous
    />
  );
}
