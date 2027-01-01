import { ApiError, handler, json, rateLimit, requireSameOrigin, requireService, requireUser } from "@/lib/server/api";
import { isAdminRole } from "@/lib/auth/roles";
import { siteUrl } from "@/lib/server/email";
import { receiptEmail } from "@/lib/server/email-layout";
import { mailer } from "@/lib/server/mailer";

/** Sends a sample receipt to the administrator who asks, and to nobody else. */
export const POST = handler(async (req) => {
  requireSameOrigin(req);
  const { user, profile } = await requireUser();
  if (!isAdminRole(profile.role)) throw new ApiError(403, "Administrators only.");
  if (!profile.email) throw new ApiError(400, "Your account has no e-mail address.");
  const service = requireService();
  await rateLimit(service, `test-receipt:${user.id}`, 5, 600);
  const mail = mailer();
  if (!mail) throw new ApiError(503, "No e-mail account is set up yet.");
  const { data: s } = await service.from("billing_settings").select("business_name,business_address,gstin").limit(1).maybeSingle();
  const now = new Date();
  const receipt = { ...s, number: "SAMPLE", issued_at: now.toISOString(), amount_paise: 99900, currency: "INR", is_test: true, student_name: profile.full_name, course: "Sample course", plan: "Monthly", period_start: now.toISOString(), period_end: new Date(now.getTime() + 30 * 864e5).toISOString(), payment_reference: "pay_sample" };
  try {
    await mail.send({ to: profile.email, toName: profile.full_name, ...receiptEmail(receipt, `${siteUrl(req)}/admin/subscriptions`) });
  } catch (e) {
    // The mail server's own words (never the password) tell the administrator what to fix.
    throw new ApiError(502, e instanceof Error ? e.message : "The e-mail could not be sent.");
  } finally {
    mail.close();
  }
  return json({ sentTo: profile.email });
});
