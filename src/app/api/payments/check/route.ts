import { ApiError, handler, json, rateLimit, requireSameOrigin, requireService, requireUser } from "@/lib/server/api";
import { sendEmailsAfter } from "@/lib/server/email";
import { razorpayConfig, reconcile } from "@/lib/payments/razorpay";

/**
 * A student opened their Subscriptions page with an unfinished payment: ask Razorpay what became of it.
 * Covers a browser that closed right after paying when the webhook did not arrive either.
 */
export const POST = handler(async (req) => {
  requireSameOrigin(req);
  const { user } = await requireUser();
  const cfg = razorpayConfig();
  if (!cfg) throw new ApiError(503, "Online payment is not switched on yet.");
  const service = requireService();
  await rateLimit(service, `check:${user.id}`, 6, 600);
  const { recovered, expired } = await reconcile(service, cfg.live, { student: user.id, olderThanMs: 20e3, limit: 5 });
  if (recovered || expired) sendEmailsAfter(req, service);
  return json({ recovered, expired });
});
