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
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
      {order.map((id) => {
        const u = USE_CASES.find((x) => x.id === id)!;
        const Icon = USE_CASE_ICONS[id];
        return (
          <li key={id}>
            {wrap(
              id,
              "group flex h-full w-full flex-col items-start gap-1.5 rounded-md border border-line bg-sheet px-3 py-2.5 text-left sm:px-3.5 sm:py-3 transition-colors hover:border-rokusho focus-visible:outline-2 focus-visible:outline-rokusho disabled:opacity-60",
              <>
                <span className="flex w-full items-center justify-between">
                  <Icon size={20} strokeWidth={1.6} className="text-rokusho" aria-hidden="true" />
                  {!u.available && <span className="text-[11px] text-ink-3">準備中</span>}
                </span>
                <span className="text-sm font-medium leading-snug sm:text-[0.9375rem] text-ink">{u.label}</span>
                <span className="text-[11px] leading-snug text-ink-3 sm:text-xs">{u.hint}</span>
              </>,
            )}
          </li>
        );
      })}
    </ul>
  );
}
