"use client";

import { useActionState } from "react";
import { deleteAccount, updateProfile } from "@/app/actions/account";
import { Button } from "@/components/ui/button";
import { USE_CASES } from "@/lib/usecases";

const field = "mt-1.5 h-11 w-full max-w-sm rounded-md border border-line-strong bg-sheet px-3 outline-none focus:border-rokusho";

export function ProfileForm({ displayName, useCase }: { displayName: string; useCase: string }) {
  const [state, action, pending] = useActionState(updateProfile, null);
  return (
    <form action={action} className="space-y-5">
      <label className="block">
        <span className="text-sm font-medium">証明書に表示する名前</span>
        <span className="block text-sm text-ink-2">ペンネームでかまいません。空欄なら「書き手」と表示します。</span>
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
        退会すると、書いた文章・記録・公開中の証明書がすべて削除され、元に戻せません。Proプランは同時に解約されます。
      </p>
      <label className="block">
        <span className="text-sm font-medium">確認のため「退会する」と入力してください</span>
        <input name="confirm" autoComplete="off" className={field} />
      </label>
      {state && !state.ok && <p className="text-sm text-danger">{state.message}</p>}
      <Button type="submit" variant="danger" disabled={pending}>
        退会する
      </Button>
    </form>
  );
}
