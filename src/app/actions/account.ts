"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env, isStripeConfigured } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getUseCase, type UseCaseId } from "@/lib/usecases";

/** トップ画面で選んだ用途を覚えておく（ログイン中ならプロフィールにも保存） */
export async function chooseUseCase(id: UseCaseId) {
  const uc = getUseCase(id);
  if (!uc) return;
  const store = await cookies();
  store.set("kaita_use", uc.id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) await supabase.from("profiles").update({ use_case: uc.id }).eq("id", data.user.id);
  } catch {
    /* 未設定環境でもトップ画面は動かす */
  }
}

export async function joinWaitlist(_: unknown, form: FormData): Promise<{ ok: boolean; message: string }> {
  const email = String(form.get("email") ?? "").trim();
  const useCase = String(form.get("use") ?? "");
  const orgType = String(form.get("org") ?? "").slice(0, 40) || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, message: "メールアドレスを確認してください。" };
  }
  if (!getUseCase(useCase)) return { ok: false, message: "用途を選び直してください。" };
  const admin = createAdminClient();
  const { error } = await admin.from("waitlist").upsert({ email, use_case: useCase, org_type: orgType }, { onConflict: "email,use_case" });
  if (error) return { ok: false, message: "登録できませんでした。" };
  return { ok: true, message: "登録しました。公開したらメールします。" };
}

export async function updateProfile(_: unknown, form: FormData): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "ログインが切れました。" };
  const displayName = String(form.get("display_name") ?? "").trim().slice(0, 40) || null;
  const useCase = getUseCase(String(form.get("use_case") ?? ""))?.id ?? null;
  const habitOptIn = form.get("habit_opt_in") === "on";
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, use_case: useCase, habit_opt_in: habitOptIn })
    .eq("id", data.user.id);
  if (error) return { ok: false, message: "保存できませんでした。" };
  revalidatePath("/settings");
  return { ok: true, message: "保存しました。" };
}

export async function startCheckout() {
  if (!isStripeConfigured) redirect("/pricing?error=billing");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.is_anonymous) redirect("/login?next=/pricing");
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("plan, stripe_customer_id").eq("id", data.user.id).single();
  if (profile?.plan === "pro") redirect("/settings");

  let customer = profile?.stripe_customer_id ?? undefined;
  if (!customer) {
    const c = await stripe().customers.create({ email: data.user.email ?? undefined, metadata: { user_id: data.user.id } });
    customer = c.id;
    await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", data.user.id);
  }
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: data.user.id,
    line_items: [{ price: env.stripePricePro, quantity: 1 }],
    locale: "ja",
    allow_promotion_codes: true,
    success_url: `${env.siteUrl}/settings?upgraded=1`,
    cancel_url: `${env.siteUrl}/pricing`,
  });
  redirect(session.url!);
}

export async function openBillingPortal() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("stripe_customer_id").eq("id", data.user.id).single();
  if (!profile?.stripe_customer_id) redirect("/pricing");
  const session = await stripe().billingPortal.sessions.create({
    customer: profile.stripe_customer_id,
    return_url: `${env.siteUrl}/settings`,
    locale: "ja",
  });
  redirect(session.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/** 退会：サブスクを止め、公開ログを消し、ユーザーを削除する（ドキュメントは cascade で消える） */
export async function deleteAccount(_: unknown, form: FormData): Promise<{ ok: boolean; message: string }> {
  if (form.get("confirm") !== "退会する") return { ok: false, message: "「退会する」と入力してください。" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "ログインが切れました。" };
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("stripe_subscription_id").eq("id", data.user.id).single();
  if (profile?.stripe_subscription_id && isStripeConfigured) {
    try {
      await stripe().subscriptions.cancel(profile.stripe_subscription_id);
    } catch {
      return { ok: false, message: "Proを解約できませんでした。時間をおいてお試しください。" };
    }
  }
  const { data: docs } = await admin.from("documents").select("log_path").eq("user_id", data.user.id).not("log_path", "is", null);
  const paths = (docs ?? []).map((d) => d.log_path as string);
  if (paths.length) await admin.storage.from("logs").remove(paths);
  await admin.auth.admin.deleteUser(data.user.id);
  await supabase.auth.signOut();
  redirect("/?goodbye=1");
}
