export type AppRole = "super_admin" | "admin" | "faculty" | "student";

export const isAdminRole = (r?: string | null) => r === "admin" || r === "super_admin";
export const isTeacherRole = (r?: string | null) => r === "faculty";

/** Where each role lands after signing in. */
export function homeForRole(role?: string | null): string {
  if (isAdminRole(role)) return "/admin";
  if (isTeacherRole(role)) return "/teacher";
  return "/dashboard";
}

/** Only allow same-site relative redirects that the role may open. */
export function safeRedirect(target: string | null | undefined, role?: string | null): string {
  const home = homeForRole(role);
  if (!target || !/^\/(?![\\/])/.test(target)) return home; // also refuses "/\\host", which browsers read as "//host"
  if (target.startsWith("/admin") && !isAdminRole(role)) return home;
  if (target.startsWith("/teacher") && !isTeacherRole(role)) return home;
  if (target.startsWith("/dashboard") && role !== "student") return home;
  return target;
}
