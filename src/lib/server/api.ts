import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getSessionProfile } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/supabase/server";

/** An error whose message is safe to show to the person using the site. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Turns thrown errors into JSON. Unexpected ones are logged and answered without internal details. */
export function handler<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.message }, e.status);
      console.error(`[api] ${req.method} ${new URL(req.url).pathname}:`, e);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  };
}

/**
 * CSRF guard for cookie-authenticated POST routes: browsers always send Origin on
 * cross-site POSTs, so anything that is not our own host is refused.
 */
export function requireSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let ok = false;
  try {
    ok = !!origin && !!host && new URL(origin).host === host;
  } catch {
    ok = false;
  }
  if (!ok) throw new ApiError(403, "This request did not come from the website.");
}

export async function requireUser() {
  const ctx = await getSessionProfile();
  if (!ctx) throw new ApiError(401, "Please sign in again.");
  return ctx;
}

export function requireService() {
  const service = createServiceClient();
  if (!service) throw new ApiError(503, "This feature is not switched on yet. The site owner needs to add SUPABASE_SERVICE_ROLE_KEY.");
  return service;
}

export async function rateLimit(service: ReturnType<typeof requireService>, key: string, max: number, seconds: number) {
  const { data, error } = await service.rpc("hit_rate_limit", { p_key: key, p_max: max, p_seconds: seconds });
  if (error) throw error;
  if (data === false) throw new ApiError(429, "Too many attempts. Please wait a few minutes and try again.");
}

/** Bearer-secret check for scheduled jobs. */
export function requireCronSecret(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) throw new ApiError(503, "CRON_SECRET is not set.");
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) throw new ApiError(401, "Unauthorised");
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
