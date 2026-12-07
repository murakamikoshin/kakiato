"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { chooseUseCase } from "@/app/actions/account";
import { USE_CASES, type UseCaseId } from "@/lib/usecases";

export function UseCasePicker() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (id: UseCaseId) =>
    start(async () => {
      await chooseUseCase(id);
      router.push(`/for/${id}`);
    });

  const writer = USE_CASES.filter((u) => u.side === "writer");
  const org = USE_CASES.filter((u) => u.side === "org");

  const Item = ({ id, label, hint, available }: (typeof USE_CASES)[number]) => (
    <li>
      <button
        type="button"
        disabled={pending}
        onClick={() => go(id)}
        className="group flex w-full items-center gap-4 border-t border-line py-4 text-left hover:bg-sheet/60 disabled:opacity-60 sm:px-2"
      >
        <span className="flex-1">
          <span className="flex items-center gap-2 text-[1.0625rem] font-medium text-ink">
            {label}
            {!available && <span className="rounded-sm bg-ink/5 px-1.5 py-0.5 text-xs font-normal text-ink-2">準備中</span>}
          </span>
          <span className="mt-0.5 block text-sm text-ink-2">{hint}</span>
        </span>
        <ChevronRight size={18} className="text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-rokusho" aria-hidden="true" />
      </button>
    </li>
  );

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <div>
        <h3 className="text-sm font-medium text-ink-2">自分の文章に使う</h3>
        <ul className="mt-2 border-b border-line">{writer.map((u) => <Item key={u.id} {...u} />)}</ul>
      </div>
      <div>
        <h3 className="text-sm font-medium text-ink-2">提出してもらう側として使う</h3>
        <ul className="mt-2 border-b border-line">{org.map((u) => <Item key={u.id} {...u} />)}</ul>
      </div>
    </div>
  );
}
