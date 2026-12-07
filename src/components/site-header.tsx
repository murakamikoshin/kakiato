import Link from "next/link";
import { startWriting } from "@/app/actions/documents";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "./logo";

async function currentUser() {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user;
  } catch {
    return null;
  }
}

export async function SiteHeader() {
  const user = await currentUser();
  const registered = user && !user.is_anonymous;
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Logo />
        <nav className="flex items-center gap-1 text-sm sm:gap-2" aria-label="メインメニュー">
          <Link href="/demo" className="hidden whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3 sm:block">
            証明書の見本
          </Link>
          <Link href="/pricing" className="hidden whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3 sm:block">
            料金
          </Link>
          {user ? (
            <Link href="/dashboard" className="whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3">
              {registered ? "自分の文章" : "書きかけ"}
            </Link>
          ) : (
            <Link href="/login" className="whitespace-nowrap rounded-md px-2.5 py-2 font-medium text-ink-2 hover:text-ink sm:px-3">
              ログイン
            </Link>
          )}
          <form action={startWriting}>
            <button type="submit" className="ml-1 inline-flex h-10 items-center whitespace-nowrap rounded-full bg-rokusho px-4 text-sm font-bold text-white hover:bg-rokusho-deep sm:ml-2 sm:px-5">
              <span className="hidden sm:inline">無料で</span>はじめる
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
