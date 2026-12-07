"use client";

import { useActionState } from "react";
import { joinWaitlist } from "@/app/actions/account";
import { Button } from "@/components/ui/button";

const ORG_TYPES = ["学校・塾", "大学", "企業の人事", "出版社・編集部", "自治体・団体", "個人で主催", "その他"];

export function WaitlistForm({ useCase }: { useCase: string }) {
  const [state, action, pending] = useActionState(joinWaitlist, null);
  if (state?.ok) {
    return <p className="rounded-md border border-rokusho-rule bg-rokusho-soft px-4 py-3 text-rokusho-deep">{state.message}</p>;
  }
  return (
    <form action={action} className="max-w-md space-y-4">
      <input type="hidden" name="use" value={useCase} />
      <label className="block">
        <span className="text-sm font-medium">メールアドレス</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-sheet px-3 outline-none focus:border-rokusho"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">どのような立場でお使いの予定ですか（任意）</span>
        <select name="org" defaultValue="" className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-sheet px-3">
          <option value="">選ばない</option>
          {ORG_TYPES.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
      {state && !state.ok && <p className="text-sm text-danger">{state.message}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        お知らせを受け取る
      </Button>
    </form>
  );
}
