import { FilePen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { startWriting } from "@/app/actions/documents";
import { NotConfigured } from "@/components/not-configured";
import { Button, ButtonLink } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { countChars } from "@/lib/log/analyze";
import { FREE_MONTHLY_PUBLISH_LIMIT, startOfMonthJst } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { formatDate, num } from "@/lib/format";
import { DocActions } from "./doc-actions";

export const metadata: Metadata = { title: "自分の文章", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS = {
  draft: { label: "下書き", cls: "bg-ink/5 text-ink-2" },
  published: { label: "公開中", cls: "bg-rokusho-soft text-rokusho-deep" },
  unpublished: { label: "非公開", cls: "bg-ink/5 text-ink-3" },
} as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/dashboard");
  const { error } = await searchParams;

  const [{ data: docs }, { data: profile }, { count }] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, content, status, public_slug, char_count, updated_at, published_at")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false }),
    supabase.from("profiles").select("plan").eq("id", auth.user.id).single(),
    supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .gte("published_at", startOfMonthJst().toISOString()),
  ]);
  const pro = profile?.plan === "pro";
  const remaining = Math.max(0, FREE_MONTHLY_PUBLISH_LIMIT - (count ?? 0));

  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mincho text-title font-semibold">自分の文章</h1>
          <p className="mt-1 text-sm text-ink-2">
            {pro ? "Proプランです。証明書は無制限に発行できます。" : `今月あと${remaining}件、証明書を無料で発行できます。`}
            {!pro && (
              <Link href="/pricing" className="ml-2 text-rokusho underline underline-offset-4">
                Proにする
              </Link>
            )}
          </p>
        </div>
        <form action={startWriting}>
          <Button type="submit">
            <FilePen size={16} aria-hidden="true" />
            新しく書く
          </Button>
        </form>
      </div>

      {error === "create" && (
        <p className="mt-6 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">新しい文章を作れませんでした。もう一度お試しください。</p>
      )}

      {auth.user.is_anonymous && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-md border border-rokusho-rule bg-rokusho-soft px-5 py-4">
          <p className="text-sm text-ink">
            いまは登録せずに使っています。このブラウザを閉じると、書いた文章を開けなくなることがあります。
          </p>
          <ButtonLink href="/login?next=/dashboard" size="sm" variant="secondary">
            登録して残す
          </ButtonLink>
        </div>
      )}

      {!docs?.length ? (
        <div className="mt-10 border border-dashed border-line-strong px-6 py-16 text-center">
          <p className="font-mincho text-lg">まだ文章がありません</p>
          <p className="mt-1.5 text-sm text-ink-2">「新しく書く」から始めると、書いた過程が自動で記録されます。</p>
        </div>
      ) : (
        <ul className="mt-8 border-b border-line">
          {docs.map((d) => {
            const s = STATUS[d.status as keyof typeof STATUS];
            const chars = d.char_count ?? countChars(d.content ?? "");
            const href = d.status === "draft" ? `/write/${d.id}` : d.status === "published" ? `/c/${d.public_slug}` : null;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-xs ${s.cls}`}>{s.label}</span>
                    {href ? (
                      <Link href={href} className="truncate font-mincho text-[1.0625rem] font-semibold hover:text-rokusho">
                        {d.title || "無題"}
                      </Link>
                    ) : (
                      <span className="truncate font-mincho text-[1.0625rem] font-semibold text-ink-2">{d.title || "無題"}</span>
                    )}
                  </div>
                  <p className="tnum mt-1 text-sm text-ink-3">
                    {num(chars)}文字　{d.status === "published" ? `${formatDate(d.published_at)}に公開` : `${formatDate(d.updated_at)}に更新`}
                  </p>
                </div>
                <DocActions id={d.id} status={d.status} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
