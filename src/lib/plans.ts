export const FREE_MONTHLY_PUBLISH_LIMIT = 3;

export const PLANS = {
  free: { name: "無料", price: "0円" },
  pro: { name: "Pro", price: "月480円" },
} as const;

export type Plan = keyof typeof PLANS;

/** 日本時間の今月1日 0時（UTCのDate） */
export function startOfMonthJst(now = new Date()): Date {
  const jst = new Date(now.getTime() + 9 * 3600_000);
  return new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1) - 9 * 3600_000);
}
