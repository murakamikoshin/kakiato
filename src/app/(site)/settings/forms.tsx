"use client";

import { useActionState } from "react";
import { deleteAccount, updateProfile } from "@/app/actions/account";
import { Button } from "@/components/ui/button";
import { USE_CASES } from "@/lib/usecases";

const field = "mt-1.5 h-11 w-full max-w-sm rounded-md border border-line-strong bg-sheet px-3 outline-none focus:border-rokusho";

export function ProfileForm({ displayName, useCase, habitOptIn, pro }: { displayName: string; useCase: string; habitOptIn: boolean; pro: boolean }) {
  const [state, action, pending] = useActionState(updateProfile, null);
  return (
    <form action={action} className="space-y-5">
      <label className="block">
        <span className="text-sm font-medium">証明書に表示する名前</span>
        <span className="block text-sm text-ink-2">ペンネーム可。空欄なら「書き手」</span>
        <input name="display_name" defaultValue={displayName} maxLength={40} className={field} />
      </label>
      <label className="block">
        <span className="text-sm font-medium">主な用途</span>
        <select name="use_case" defaultValue={useCase} className={field}>
          <option value="">選ばない</option>
          {USE_CASES.filter((u) => u.available).map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex max-w-lg items-start gap-3">
        <input type="checkbox" name="habit_opt_in" defaultChecked={habitOptIn} disabled={!pro} className="mt-1 h-4 w-4 accent-rokusho" />
        <span>
          <span className="text-sm font-medium">普段の打ち方と比べる{!pro && "（Pro）"}</span>
          <span className="block text-sm leading-relaxed text-ink-2">
            打つ速さや直し方の傾向を保存し、公開のたびに過去の自分（同じ端末の種類、3件以上）と比べて証明書に載せます。キーの中身は保存しません。
          </span>
        </span>
      </label>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>
          保存する
        </Button>
        {state && <p className={`text-sm ${state.ok ? "text-rokusho" : "text-danger"}`} role="status">{state.message}</p>}
      </div>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccount, null);
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-2">
        文章・記録・証明書をすべて削除し、Proも解約します。元に戻せません。
      </p>
      <label className="block">
        <span className="text-sm font-medium">「退会する」と入力</span>
        <input name="confirm" autoComplete="off" className={field} />
      </label>
      {state && !state.ok && <p className="text-sm text-danger">{state.message}</p>}
      <Button type="submit" variant="danger" disabled={pending}>
        退会する
      </Button>
    </form>
  );
}
