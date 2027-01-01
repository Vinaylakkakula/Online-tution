import { ApiError, handler, json, requireService, requireUser } from "@/lib/server/api";
import { isAdminRole } from "@/lib/auth/roles";
import { siteUrl } from "@/lib/server/email";
import { emailReady } from "@/lib/server/mailer";
import { razorpaySetup } from "@/lib/payments/razorpay";

/** What an administrator needs to see before and after going live. Never returns a key or a secret. */
export const GET = handler(async (req) => {
  const { profile } = await requireUser();
  if (!isAdminRole(profile.role)) throw new ApiError(403, "Administrators only.");
  const service = requireService();
  const { data } = await service.from("payment_webhook_events").select("received_at").order("received_at", { ascending: false }).limit(1).maybeSingle<{ received_at: string }>();
  const { data: mail } = await service.from("email_outbox").select("status,last_error").order("created_at", { ascending: false }).limit(1).maybeSingle<{ status: string; last_error: string | null }>();
  return json({ ...(await razorpaySetup()), lastWebhook: data?.received_at ?? null, email: emailReady(), emailError: mail && mail.status !== "sent" ? mail.last_error : null, webhookUrl: `${siteUrl(req)}/api/webhooks/razorpay` });
});
