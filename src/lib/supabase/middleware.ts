import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { homeForRole, isAdminRole, isTeacherRole } from "@/lib/auth/roles";

/** Which role may open each protected area. */
const AREAS: { prefix: string; allowed: (role: string) => boolean }[] = [
  { prefix: "/admin", allowed: isAdminRole },
  { prefix: "/teacher", allowed: isTeacherRole },
  { prefix: "/dashboard", allowed: (r) => r === "student" },
];

function toLogin(request: NextRequest, reason?: string) {
  const url = new URL("/login", request.url);
  url.searchParams.set("redirect", request.nextUrl.pathname + request.nextUrl.search);
  if (reason) url.searchParams.set("reason", reason);
  return NextResponse.redirect(url);
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const area = AREAS.find((a) => pathname === a.prefix || pathname.startsWith(a.prefix + "/"));

  // Without Supabase there is no authentication, so protected areas fail closed.
  if (!isSupabaseConfigured()) {
    return area ? toLogin(request, "not-configured") : NextResponse.next({ request });
  }
  // Public pages are served from cache and need no session work.
  if (!area) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Refreshes the session cookie when needed (keeps users signed in across visits).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return toLogin(request);

  const [{ data: profile }, { data: current }] = await Promise.all([
    supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle(),
    supabase.rpc("session_current"),
  ]);
  // The student has signed in on another device since. End this sign-in only, never the newer one.
  if (current === false) {
    await supabase.auth.signOut({ scope: "local" });
    const login = toLogin(request, "other-device");
    response.cookies.getAll().forEach((c) => login.cookies.set(c));
    return login;
  }
  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return toLogin(request, "inactive");
  }
  if (!area.allowed(profile.role)) {
    return NextResponse.redirect(new URL(homeForRole(profile.role), request.url));
  }
  return response;
}
