import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// Razorpay over its REST API (no SDK needed). SERVER ONLY.
const API = "https://api.razorpay.com/v1";

export type RazorpayPayment = { id: string; order_id: string | null; amount: number; currency: string; status: "created" | "authorized" | "captured" | "refunded" | "failed"; error_description?: string | null };

export function razorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET ?? "";
  if (!/^rzp_(test|live)_\w+$/.test(keyId) || !keySecret) return null;
  // Real money needs a deliberate second switch, so a pasted live key cannot start charging by accident.
  if (keyId.startsWith("rzp_live_") && process.env.RAZORPAY_ALLOW_LIVE !== "true") return null;
  return { keyId, keySecret, live: keyId.startsWith("rzp_live_") };
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const hmac = (secret: string, body: string) => createHmac("sha256", secret).update(body, "utf8").digest("hex");

export const validCheckoutSignature = (orderId: string, paymentId: string, signature: string, keySecret: string) => same(hmac(keySecret, `${orderId}|${paymentId}`), signature);
/** `rawBody` must be the untouched request text: parsing and re-serialising changes the signature. */
export const validWebhookSignature = (rawBody: string, signature: string, webhookSecret: string) => same(hmac(webhookSecret, rawBody), signature);

async function call<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
  const cfg = razorpayConfig();
  if (!cfg) throw new Error("Razorpay is not configured");
  const res = await fetch(API + path, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`, "Content-Type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Razorpay ${res.status}: ${data?.error?.description ?? "request failed"}`);
  return data as T;
}

export const createOrder = (amountPaise: number, currency: string, receipt: string, notes: Record<string, string>) =>
  call<{ id: string; amount: number; currency: string }>("/orders", { method: "POST", body: { amount: amountPaise, currency, receipt, notes } });
export const fetchPayment = (id: string) => call<RazorpayPayment>(`/payments/${encodeURIComponent(id)}`);
export const fetchOrderPayments = async (orderId: string) => (await call<{ items: RazorpayPayment[] }>(`/orders/${encodeURIComponent(orderId)}/payments`)).items;

/** Hands a payment that Razorpay itself reports as captured to the database, which decides the rest. */
export async function fulfil(service: SupabaseClient, p: RazorpayPayment) {
  const { data, error } = await service.rpc("fulfil_payment", { p_order_id: p.order_id, p_payment_id: p.id, p_amount_paise: p.amount, p_currency: p.currency });
  if (error) throw error;
  return data as { status: string; already: boolean };
}
