import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { openBillingPortal, signOut, startCheckout } from "@/app/actions/account";
import { NotConfigured } from "@/components/not-configured";
import { Button } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { DeleteAccountForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "設定", robots: { index: false } };
export const dynamic = "force-dynamic";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 md:grid-cols-[14rem_1fr]">
      <h2 className="font-medium">{title}</h2>
      <div>{children}</div>
    </section>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ upgraded?: string }> }) {
  if (!isSupabaseConfigured) return <NotConfigured />;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/settings");
  if (auth.user.is_anonymous) redirect("/login?next=/settings");
  const { data: p } = await supabase
    .from("profiles")
    .select("display_name, use_case, plan, plan_period_end, stripe_customer_id, habit_opt_in")
    .eq("id", auth.user.id)
    .single();
  const { upgraded } = await searchParams;

  return (
    <div className="mx-auto max-w-4xl px-5 py-12">
      <h1 className="font-mincho text-title font-semibold">設定</h1>
      {upgraded && (
        <p className="mt-6 rounded-md border border-rokusho-rule bg-rokusho-soft px-4 py-3 text-sm text-rokusho-deep">
          Proになりました。反映まで数秒かかることがあります。
        </p>
      )}
      <div className="mt-8">
        <Section title="プロフィール">
          <ProfileForm
            displayName={p?.display_name ?? ""}
            useCase={p?.use_case ?? ""}
            habitOptIn={Boolean(p?.habit_opt_in)}
            pro={p?.plan === "pro"}
          />
        </Section>
        <Section title="プラン">
          {p?.plan === "pro" ? (
            <div className="space-y-4">
              <p>
                Pro（月480円）
                {p.plan_period_end && <span className="ml-2 text-ink-2">次回更新：{formatDate(p.plan_period_end).replace(/ .*/, "")}</span>}
              </p>
              <form action={openBillingPortal}>
                <Button type="submit" variant="secondary">
                  支払い方法の変更・解約
                </Button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <p>無料（証明書は月3件まで）</p>
              <div className="flex flex-wrap gap-3">
                <form action={startCheckout}>
                  <Button type="submit">Proにする（月480円）</Button>
                </form>
                {p?.stripe_customer_id && (
                  <form action={openBillingPortal}>
                    <Button type="submit" variant="secondary">
                      請求履歴
                    </Button>
                  </form>
                )}
              </div>
            </div>
          )}
        </Section>
        <Section title="ログイン">
          <p className="text-ink-2">{auth.user.email}</p>
          <form action={signOut} className="mt-4">
            <Button type="submit" variant="secondary">
              ログアウト
            </Button>
          </form>
        </Section>
        <Section title="退会">
          <DeleteAccountForm />
        </Section>
      </div>
    </div>
  );
}
