import { ApiError, handler, json, rateLimit, requireSameOrigin, requireService, requireUser } from "@/lib/server/api";
import { sendEmailsAfter } from "@/lib/server/email";
import { fetchPayment, fulfil, razorpayConfig, validCheckoutSignature } from "@/lib/payments/razorpay";

/**
 * Called after the Razorpay window closes successfully. The browser's word is not
 * trusted: the signature is checked, then Razorpay is asked for the payment itself.
 * If this never runs (closed tab, lost network), the webhook or hourly job does the same.
 */
export const POST = handler(async (req) => {
  requireSameOrigin(req);
  const { user } = await requireUser();
  const cfg = razorpayConfig();
  if (!cfg) throw new ApiError(503, "Online payment is not switched on yet.");
  const service = requireService();
  await rateLimit(service, `verify:${user.id}`, 30, 600);

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const [orderId, paymentId, signature] = [b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature].map((v) => (typeof v === "string" ? v : ""));
  if (!orderId || !paymentId || !validCheckoutSignature(orderId, paymentId, signature, cfg.keySecret)) throw new ApiError(400, "This payment could not be verified. If money left your account, contact the office with your payment ID.");
  const { data: own } = await service.from("payments").select("id").eq("provider_order_id", orderId).eq("student_id", user.id).maybeSingle();
  if (!own) throw new ApiError(404, "This order does not belong to your account.");

  const payment = await fetchPayment(paymentId);
  if (payment.order_id !== orderId) throw new ApiError(400, "This payment does not match the order.");
  if (payment.status !== "captured") return json({ status: "processing" }, 202);
  const result = await fulfil(service, payment);
  sendEmailsAfter(req, service);
  return json(result);
});
