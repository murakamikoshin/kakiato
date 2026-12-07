import { notFound } from "next/navigation";
import { ProctorProbe } from "./probe";

/** 開発用：録画の分割アップロードと手の動きの測定を試す（本番では出さない） */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ProctorProbe />;
}
