import { BookOpen, ClipboardCheck, Compass, FilePenLine, Newspaper, Trophy, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { USE_CASES, type UseCaseId } from "@/lib/usecases";

export const USE_CASE_ICONS: Record<UseCaseId, LucideIcon> = {
  novel: BookOpen,
  writer: Newspaper,
  essay: FilePenLine,
  contest: Trophy,
  exam: ClipboardCheck,
  all: Compass,
};

/** トップの「何に使いますか」。リンクかボタンかは呼ぶ側が決める */
export function UseCaseTiles({ wrap }: { wrap: (id: UseCaseId, className: string, children: ReactNode) => ReactNode }) {
  const order: UseCaseId[] = ["novel", "writer", "essay", "contest", "exam", "all"];
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      {order.map((id) => {
        const u = USE_CASES.find((x) => x.id === id)!;
        const Icon = USE_CASE_ICONS[id];
        return (
          <li key={id}>
            {wrap(
              id,
              "group flex h-full w-full flex-col items-start rounded-2xl bg-white p-4 text-left ring-1 ring-line transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-8px_rgba(16,24,40,.18)] hover:ring-rokusho/40 disabled:opacity-60 sm:p-6",
              <>
                <span className="flex w-full items-start justify-between gap-2">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-rokusho-soft text-rokusho-deep sm:size-11">
                    <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  {!u.available && <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-ink-3 ring-1 ring-line">準備中</span>}
                </span>
                <span className="mt-4 text-[15px] font-bold leading-snug text-ink sm:text-base">{u.label}</span>
                <span className="mt-1.5 text-xs leading-relaxed text-ink-3 sm:text-sm">{u.hint}</span>
              </>,
            )}
          </li>
        );
      })}
    </ul>
  );
}
