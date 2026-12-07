"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    if (error) setError("メールを送れませんでした。アドレスを確認して、少し時間をおいてからお試しください。");
    else setSent(true);
  };

  const google = async () => {
    setBusy(true);
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) {
      setBusy(false);
      setError("Googleでログインできませんでした。");
    }
  };

  if (sent) {
    return (
      <div className="mt-8 rounded-md border border-rokusho-rule bg-rokusho-soft px-5 py-5">
        <p className="font-medium text-rokusho-deep">メールを送りました</p>
        <p className="mt-1.5 text-sm leading-relaxed">
          {email} に届いたリンクを開くとログインできます。届かないときは迷惑メールのフォルダも確認してください。
        </p>
        <button type="button" onClick={() => setSent(false)} className="mt-3 text-sm text-rokusho underline underline-offset-4">
          別のアドレスで送り直す
        </button>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <form onSubmit={sendLink} className="space-y-3">
        <label className="block">
          <span className="text-sm font-medium">メールアドレス</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-sheet px-3 outline-none focus:border-rokusho"
          />
        </label>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          ログイン用のリンクを送る
        </Button>
      </form>
      <div className="my-6 flex items-center gap-3 text-xs text-ink-3">
        <span className="h-px flex-1 bg-line" />
        または
        <span className="h-px flex-1 bg-line" />
      </div>
      <Button variant="secondary" size="lg" className="w-full" onClick={google} disabled={busy}>
        Googleでログイン
      </Button>
      {error && <p className="mt-4 text-sm text-danger">{error}</p>}
    </div>
  );
}
