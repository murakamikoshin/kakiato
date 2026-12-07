import type { Metadata } from "next";
import { NotConfigured } from "@/components/not-configured";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン", robots: { index: false } };

const ERRORS: Record<string, string> = {
  link: "リンクの期限が切れています。もう一度送ってください。",
  anon: "書き始められませんでした。ログインしてからお試しください。",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const { next, error } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-5 py-16 sm:py-24">
      <h1 className="font-mincho text-title font-semibold">ログイン</h1>
      <p className="mt-2 text-ink-2">初めての方もここから。パスワードは不要です。</p>
      {error && ERRORS[error] && (
        <p className="mt-6 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{ERRORS[error]}</p>
      )}
      <LoginForm next={next?.startsWith("/") ? next : "/dashboard"} />
    </div>
  );
}
