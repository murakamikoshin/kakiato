import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!env.stripeSecret) throw new Error("STRIPE_SECRET_KEY が設定されていません。");
  client ??= new Stripe(env.stripeSecret);
  return client;
}
