import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Certificate } from "@/components/certificate";
import { Logo } from "@/components/logo";
import { getCertificate } from "@/lib/certificate";
import { formatDuration, num } from "@/lib/format";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCertificate(slug);
  if (!c) return { title: "証明書が見つかりません" };
  const description = `白紙から${num(c.metrics.charCount)}文字を、${formatDuration(c.metrics.activeMs)}かけて書いた記録。ペースト${c.metrics.pasteCount}回。`;
  return {
    title: `${c.title || "無題"}の執筆記録`,
    description,
    robots: { index: false },
    openGraph: { title: `${c.title || "無題"}の執筆記録`, description, type: "article" },
    twitter: { card: "summary_large_image" },
  };
}

export default async function CertificatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCertificate(slug);
  if (!c) notFound();
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-5">
          <Logo />
        </div>
      </header>
      <main>
        <Certificate data={c} />
      </main>
    </>
  );
}
