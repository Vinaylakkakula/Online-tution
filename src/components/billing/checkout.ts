"use client";

import { PALETTES } from "@/lib/palettes";

type CheckoutResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => {
      s.remove();
      reject(new Error("The payment window could not load. Check your connection, or turn off ad blocking for this site."));
    };
    document.head.appendChild(s);
  });
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

/** Runs one purchase. Resolves to what the SERVER confirmed; closing the window resolves to "cancelled". */
export async function buyPlan(planId: string): Promise<"active" | "processing" | "cancelled"> {
  const order = await post("/api/payments/order", { planId });
  await loadScript();
  return new Promise((resolve, reject) => {
    const rz = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: "Course subscription",
      description: `${order.course} · ${order.plan}`,
      prefill: { name: order.name, email: order.email ?? undefined },
      theme: { color: PALETTES.find((p) => p.id === document.documentElement.dataset.color)?.swatch ?? "#5b3418" },
      handler: (r: CheckoutResult) => {
        post("/api/payments/verify", r).then(
          (v) => resolve(v.status === "completed" ? "active" : "processing"),
          // The money may still have moved: the webhook settles it, so do not call this a failure.
          () => resolve("processing")
        );
      },
      modal: { ondismiss: () => resolve("cancelled") },
    });
    try {
      rz.open();
    } catch (e) {
      reject(e);
    }
  });
}
