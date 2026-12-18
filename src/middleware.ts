import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

// Only the signed-in areas need session checks; public pages stay fully cacheable.
export const config = {
  matcher: ["/admin/:path*", "/teacher/:path*", "/dashboard/:path*"],
};
