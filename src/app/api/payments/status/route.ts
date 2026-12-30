import { ApiError, handler, json, requireService, requireUser } from "@/lib/server/api";
import { isAdminRole } from "@/lib/auth/roles";
import { razorpaySetup } from "@/lib/payments/razorpay";

/** What an administrator needs to see before and after going live. Never returns a key or a secret. */
export const GET = handler(async (req) => {
  const { profile } = await requireUser();
  if (!isAdminRole(profile.role)) throw new ApiError(403, "Administrators only.");
  const service = requireService();
  const { data } = await service.from("payment_webhook_events").select("received_at").order("received_at", { ascending: false }).limit(1).maybeSingle<{ received_at: string }>();
  const site = process.env.SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
  return json({ ...(await razorpaySetup()), lastWebhook: data?.received_at ?? null, webhookUrl: `${site}/api/webhooks/razorpay` });
});
