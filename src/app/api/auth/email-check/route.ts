import { ApiError, handler, json, rateLimit, requireSameOrigin, requireService } from "@/lib/server/api";

/** Registration asks whether an e-mail already has an account. Limited per visitor, so it cannot be used to collect addresses. */
export const POST = handler(async (req) => {
  requireSameOrigin(req);
  const service = requireService();
  const ip = (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
  await rateLimit(service, `email-check:${ip}`, 20, 600);
  const { email } = (await req.json().catch(() => ({}))) as { email?: unknown };
  if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new ApiError(400, "Enter a valid e-mail address.");
  const { data, error } = await service.rpc("email_registered", { p_email: email });
  if (error) throw error;
  return json({ registered: data === true });
});
