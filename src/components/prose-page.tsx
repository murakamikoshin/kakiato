export function ProsePage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-[42rem] px-5 py-14">
      <h1 className="font-mincho text-title font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-ink-3">最終更新：{updated}</p>
      <div className="mt-8 space-y-6 leading-[1.95] text-ink [&_h2]:mt-10 [&_h2]:font-medium [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </article>
  );
}
