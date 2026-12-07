"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { chooseUseCase } from "@/app/actions/account";
import type { UseCaseId } from "@/lib/usecases";
import { UseCaseTiles } from "./use-case-tiles";

export function UseCasePicker() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (id: UseCaseId) =>
    start(async () => {
      await chooseUseCase(id);
      router.push(`/for/${id}`);
    });
  return (
    <UseCaseTiles
      wrap={(id, className, children) => (
        <button type="button" disabled={pending} onClick={() => go(id)} className={className}>
          {children}
        </button>
      )}
    />
  );
}
