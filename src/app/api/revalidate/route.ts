import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";

/**
 * Optional webhook for refreshing the public site when content changes outside
 * the Admin Panel (for example a Supabase Database Webhook on site_content).
 * Send: POST /api/revalidate with header  x-revalidate-secret: <REVALIDATE_SECRET>
 * Publishing from the Admin Panel already revalidates automatically.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = request.headers.get("x-revalidate-secret") ?? "";
  if (!secret || secret.length < 16) {
    return NextResponse.json({ error: "Revalidation webhook is not configured." }, { status: 501 });
  }
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ revalidated: true, at: new Date().toISOString() });
}
