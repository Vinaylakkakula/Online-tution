import { randomUUID } from "node:crypto";
import { ApiError, handler, json, rateLimit, requireSameOrigin, requireService, requireUser, UUID } from "@/lib/server/api";
import { createOrder, razorpayConfig } from "@/lib/payments/razorpay";

/** Starts a course purchase or renewal. The browser sends only a plan id; the price comes from the database. */
export const POST = handler(async (req) => {
  requireSameOrigin(req);
  const { profile, user } = await requireUser();
  if (profile.role !== "student") throw new ApiError(403, "Only student accounts can buy courses.");
  const cfg = razorpayConfig();
  if (!cfg) throw new ApiError(503, "Online payment is not switched on yet. Please contact the office to pay.");
  const service = requireService();
  await rateLimit(service, `order:${user.id}`, 10, 600);

  const { planId } = (await req.json().catch(() => ({}))) as { planId?: string };
  if (!planId || !UUID.test(planId)) throw new ApiError(400, "Choose a plan first.");
  const { data: quote, error } = await service.rpc("plan_quote", { p_plan: planId }).maybeSingle<{ plan_id: string; course_id: string; name: string; course_title: string; amount_paise: number; currency: string; months: number; days: number }>();
  if (error) throw error;
  if (!quote) throw new ApiError(404, "This plan is no longer available.");
  const { data: allowed, error: classErr } = await service.rpc("plan_allowed", { p_student: user.id, p_plan: planId });
  if (classErr) throw classErr;
  if (!allowed) throw new ApiError(403, "This plan is for another class. Please choose a plan for your class, or contact the office if your class is wrong.");
  if (Number(quote.amount_paise) < 100) throw new ApiError(409, "This plan cannot be bought online. Please contact the office.");
  if (!quote.months && !quote.days) throw new ApiError(409, "This plan has no duration set. Please contact the office.");
  const { data: sub } = await service.from("subscriptions").select("status").eq("student_id", user.id).eq("course_id", quote.course_id).maybeSingle();
  if (sub?.status === "suspended") throw new ApiError(409, "This course is on hold for your account. Please contact the office before paying.");

  const id = randomUUID();
  const order = await createOrder(Number(quote.amount_paise), quote.currency, id, { course: quote.course_title.slice(0, 200), plan: quote.name.slice(0, 200) });
  const { error: insErr } = await service.from("payments").insert({
    id,
    student_id: user.id,
    course_id: quote.course_id,
    plan_id: quote.plan_id,
    amount: Number(quote.amount_paise) / 100,
    amount_paise: Number(quote.amount_paise),
    currency: quote.currency,
    status: "pending",
    provider: "razorpay",
    provider_order_id: order.id,
    is_test: !cfg.live,
    plan_snapshot: { name: quote.name, months: quote.months, days: quote.days },
  });
  if (insErr) throw insErr;
  return json({ orderId: order.id, keyId: cfg.keyId, amount: Number(quote.amount_paise), currency: quote.currency, plan: quote.name, course: quote.course_title, name: profile.full_name, email: profile.email, test: !cfg.live });
});
