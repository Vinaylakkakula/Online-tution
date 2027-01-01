import { createHash } from "node:crypto";
import { ApiError, handler, json, requireService } from "@/lib/server/api";
import { sendEmailsAfter } from "@/lib/server/email";
import { fulfil, validWebhookSignature, type RazorpayPayment } from "@/lib/payments/razorpay";

type Refund = { id: string; payment_id: string; amount: number };
type Event = { event: string; payload?: { payment?: { entity: RazorpayPayment }; refund?: { entity: Refund } } };

/**
 * Razorpay webhook. Order of events is not guaranteed and each may arrive more than once:
 * every step below is idempotent, and an error answers 500 so Razorpay sends it again.
 */
export const POST = handler(async (req) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
  if (secret.length < 12) throw new ApiError(503, "Webhook is not configured.");
  const raw = await req.text();
  if (!validWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "", secret)) throw new ApiError(401, "Invalid signature.");
  const service = requireService();
  const event = JSON.parse(raw) as Event;
  const eventId = req.headers.get("x-razorpay-event-id") || createHash("sha256").update(raw).digest("hex");

  const { error: insErr } = await service.from("payment_webhook_events").insert({ event_id: eventId, event_type: event.event, payload: event });
  if (insErr) {
    if (insErr.code !== "23505") throw insErr;
    const { data: seen } = await service.from("payment_webhook_events").select("processed_at,attempts").eq("event_id", eventId).maybeSingle();
    if (seen?.processed_at) return json({ ok: true, duplicate: true });
    await service.from("payment_webhook_events").update({ attempts: (seen?.attempts ?? 1) + 1 }).eq("event_id", eventId);
  }

  try {
    const payment = event.payload?.payment?.entity;
    if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.order_id) {
      await fulfil(service, payment);
    } else if (event.event === "payment.failed" && payment?.order_id) {
      const { error } = await service.rpc("fail_payment", { p_order_id: payment.order_id, p_reason: payment.error_description ?? "Payment failed" });
      if (error) throw error;
    } else if (event.event === "refund.processed" && event.payload?.refund) {
      const r = event.payload.refund.entity;
      const { error } = await service.rpc("refund_payment", { p_payment_id: r.payment_id, p_refund_id: r.id, p_amount_paise: r.amount });
      if (error) throw error;
    }
  } catch (e) {
    const message = e && typeof e === "object" && "message" in e ? String(e.message) : "failed";
    await service.from("payment_webhook_events").update({ error: message.slice(0, 500) }).eq("event_id", eventId);
    throw e;
  }
  await service.from("payment_webhook_events").update({ processed_at: new Date().toISOString(), error: null }).eq("event_id", eventId);
  sendEmailsAfter(req, service);
  return json({ ok: true });
});
