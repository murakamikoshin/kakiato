"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

/** 匿名で書いていた人が、書いたものを引き継いだまま登録する */
export function AccountLink({ docId }: { docId: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const redirectTo = `${window.location.origin}/auth/callback?next=/write/${docId}`;

  const withEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ email }, { emailRedirectTo: redirectTo });
    setBusy(false);
    if (error) setError(error.message.includes("already") ? "このメールアドレスはすでに登録されています。ログインしてから書き直してください。" : "送信できませんでした。メールアドレスを確認してください。");
    else setSent(true);
  };

  const withGoogle = async () => {
    setBusy(true);
    const { error } = await createClient().auth.linkIdentity({ provider: "google", options: { redirectTo } });
    if (error) {
      setBusy(false);
      setError("Googleと連携できませんでした。時間をおいてもう一度お試しください。");
    }
  };

  if (sent) {
    return (
      <div className="mt-6 rounded-md border border-rokusho-rule bg-rokusho-soft px-4 py-4 text-sm">
        <p className="font-medium text-rokusho-deep">確認メールを送りました</p>
        <p className="mt-1 text-ink">
          {email} に届いたリンクを開くと、このページに戻ってきます。もう一度「公開する」を押してください。書いた文章と記録はそのまま残っています。
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 border-t border-line pt-6">
      <p className="text-sm font-medium">公開するには登録が必要です</p>
      <p className="mt-1 text-sm text-ink-2">登録しても、ここまで書いた文章と記録はそのまま引き継がれます。</p>
      <form onSubmit={withEmail} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="link-email" className="sr-only">
          メールアドレス
        </label>
        <input
          id="link-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="メールアドレス"
          className="h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-sheet px-3 outline-none focus:border-rokusho"
        />
        <Button type="submit" size="lg" disabled={busy}>
          確認メールを送る
        </Button>
      </form>
      <div className="my-4 flex items-center gap-3 text-xs text-ink-3">
        <span className="h-px flex-1 bg-line" />
        または
        <span className="h-px flex-1 bg-line" />
      </div>
      <Button variant="secondary" size="lg" className="w-full" onClick={withGoogle} disabled={busy}>
        Googleで登録する
      </Button>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  );
}
