import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { startWriting } from "@/app/actions/documents";
import { Button } from "@/components/ui/button";
import { WaitlistForm } from "@/components/waitlist-form";
import { USE_CASES, getUseCase } from "@/lib/usecases";

export function generateStaticParams() {
  return USE_CASES.map((u) => ({ use: u.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ use: string }> }): Promise<Metadata> {
  const uc = getUseCase((await params).use);
  return uc ? { title: uc.label, description: uc.lead } : {};
}

export default async function UseCasePage({ params }: { params: Promise<{ use: string }> }) {
  const uc = getUseCase((await params).use);
  if (!uc) notFound();
  return (
    <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
      <Link href="/#use" className="text-sm text-ink-2 hover:text-ink">
        用途を選び直す
      </Link>
      <div className="mt-6 grid gap-12 md:grid-cols-[1fr_22rem]">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-rokusho">
            {uc.label}
            {!uc.available && "（準備中）"}
          </p>
          <h1 className="mt-2 font-mincho text-[2rem] font-semibold leading-[1.4] sm:text-[2.5rem]">{uc.heading}</h1>
          <p className="mt-5 text-[1.0625rem] leading-[1.95] text-ink-2">{uc.lead}</p>
          <ul className="mt-8 space-y-3 border-l-2 border-rokusho-rule pl-5">
            {uc.points.map((p) => (
              <li key={p} className="leading-relaxed">
                {p}
              </li>
            ))}
          </ul>
        </div>
        <aside className="self-start border border-line bg-sheet p-6">
          {uc.available && uc.side === "org" ? (
            <>
              <h2 className="font-medium">立ち会いモードを試す</h2>
              <p className="mt-1.5 text-sm text-ink-2">試験運用は、1つの試験につき10人まで無料です。</p>
              <Link href="/org" className="mt-5 flex h-12 w-full items-center justify-center rounded-lg bg-rokusho font-bold text-white hover:bg-rokusho-deep">
                試験をつくる
              </Link>
            </>
          ) : uc.available ? (
            <>
              <h2 className="font-medium">書き始める</h2>
              <p className="mt-1.5 text-sm text-ink-2">登録は公開するときだけ。</p>
              <form action={startWriting} className="mt-5">
                <input type="hidden" name="use" value={uc.id} />
                <Button type="submit" size="lg" className="w-full">
                  登録せずに書き始める
                </Button>
              </form>
              <Link href="/demo" className="mt-4 block text-center text-sm text-rokusho underline underline-offset-4">
                証明書の見本を見る
              </Link>
            </>
          ) : (
            <>
              <h2 className="font-medium">公開したらお知らせします</h2>
              <p className="mb-5 mt-1.5 text-sm text-ink-2">先行して無料で試せます。</p>
              <WaitlistForm useCase={uc.id} />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
