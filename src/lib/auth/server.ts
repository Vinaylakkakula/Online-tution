import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminRole } from "./roles";

export type SessionProfile = {
  id: string;
  email: string | null;
  full_name: string;
  role: string;
  is_active: boolean;
};

/** Current signed-in user's profile (server side), or null. */
export async function getSessionProfile() {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, { data: current }] = await Promise.all([
    supabase.from("profiles").select("id,email,full_name,role,is_active").eq("id", user.id).maybeSingle<SessionProfile>(),
    // False when a student has since signed in on another device.
    supabase.rpc("session_current"),
  ]);
  if (!profile || !profile.is_active || current === false) return null;
  return { supabase, user, profile };
}

export class NotAuthorisedError extends Error {}

/** Throws unless the caller is an active administrator. */
export async function requireAdmin() {
  const ctx = await getSessionProfile();
  if (!ctx || !isAdminRole(ctx.profile.role)) {
    throw new NotAuthorisedError("You must be signed in as an administrator to do this.");
  }
  return ctx;
}
