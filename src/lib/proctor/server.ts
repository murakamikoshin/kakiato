import "server-only";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export interface AttemptRow {
  id: string;
  exam_id: string;
  user_id: string;
  status: "setup" | "writing" | "submitted" | "expired";
  deadline: string | null;
  hand_token: string;
  document_id: string | null;
}

/** 受験者本人（書く端末）か、手元カメラの合言葉を持つスマホかを確かめて、受験の行を返す */
export async function authorizeAttempt(attemptId: unknown, handToken?: unknown): Promise<AttemptRow | null> {
  if (typeof attemptId !== "string" || !/^[0-9a-f-]{36}$/.test(attemptId)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("attempts")
    .select("id, exam_id, user_id, status, deadline, hand_token, document_id")
    .eq("id", attemptId)
    .maybeSingle();
  if (!data) return null;
  if (typeof handToken === "string" && handToken) return handToken === data.hand_token ? (data as AttemptRow) : null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  return auth.user?.id === data.user_id ? (data as AttemptRow) : null;
}

/** 録画や出来事を受け付けてよい状態か（締め切りから2分までは受け付ける） */
export function acceptsMedia(a: AttemptRow): boolean {
  if (a.status === "setup") return true;
  if (a.status === "writing") return !a.deadline || Date.now() < Date.parse(a.deadline) + 120_000;
  // 提出の直後に残りの断片が届くことがある
  if (a.status === "submitted") return !a.deadline || Date.now() < Date.parse(a.deadline) + 120_000;
  return false;
}

/** ログイン中の人が、その組織のメンバーか */
export async function orgRole(orgId: string): Promise<"owner" | "reviewer" | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) return null;
  const { data } = await createAdminClient()
    .from("org_members")
    .select("role")
    .eq("org_id", orgId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  return (data?.role as "owner" | "reviewer" | undefined) ?? null;
}

export async function myOrgs() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) return { user: auth.user, orgs: [] as { id: string; name: string; plan: string; role: string }[] };
  const { data } = await createAdminClient()
    .from("org_members")
    .select("role, organizations (id, name, plan)")
    .eq("user_id", auth.user.id);
  const orgs = (data ?? []).flatMap((r) => {
    const o = r.organizations as unknown as { id: string; name: string; plan: string } | null;
    return o ? [{ ...o, role: r.role as string }] : [];
  });
  return { user: auth.user, orgs };
}
