import { notFound } from "next/navigation";
import { ExamRoom } from "@/components/proctor/exam-room";
import { HandCamera } from "@/components/proctor/hand-camera";
import { DevExamWriter } from "./writing";

/** 開発用：立ち会いモードの画面を、サーバーなしで見る */
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view } = await searchParams;
  if (view === "hand") return <HandCamera attemptId="00000000-0000-0000-0000-000000000000" token="abcdefghijkmnpqrstuvwxyz2" candidateName="見本 花子" startSeq={0} />;
  if (view === "writing") return <DevExamWriter />;
  return (
    <ExamRoom
      attemptId="00000000-0000-0000-0000-000000000000"
      examTitle="2027年度 総合型選抜 小論文"
      candidateName="見本 花子"
      status="setup"
      handToken="abcdefghijkmnpqrstuvwxyz2"
      requires={{ screen: true, face: true, hand: true }}
      serverEvents={[]}
      lastSeq={0}
      nextSeq={{ screen: 0, face: 0, hand: 0 }}
      submittedSlug={null}
    />
  );
}
