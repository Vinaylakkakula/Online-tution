import { draftMode } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth/server";
import { isAdminRole } from "@/lib/auth/roles";

/**
 * Turns on preview (draft) mode for the current browser so public pages render
 * unpublished drafts. Only active administrators can enable it.
 * Usage: /api/preview?path=/about
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("path") || "/";
  const path = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  const ctx = await getSessionProfile();
  if (!ctx || !isAdminRole(ctx.profile.role)) {
    return NextResponse.json({ error: "Only administrators can preview drafts." }, { status: 403 });
  }
  (await draftMode()).enable();
  return NextResponse.redirect(new URL(path, request.url));
}
