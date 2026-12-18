"use server";

import { requireAdmin, NotAuthorisedError } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/cms/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Create a login for a teacher or student. They then sign in with an e-mail code.
 * Needs SUPABASE_SERVICE_ROLE_KEY on the server; it is never sent to the browser.
 */
export async function createAccount(input: { email: string; full_name: string; role: "student" | "faculty"; class_level?: string }): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase } = await requireAdmin();
    const email = String(input.email ?? "").trim().toLowerCase();
    const full_name = String(input.full_name ?? "").trim().slice(0, 120);
    if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid e-mail address." };
    if (full_name.length < 2) return { ok: false, error: "Enter the person's full name." };
    if (!["student", "faculty"].includes(input.role)) return { ok: false, error: "Unknown role." };

    const service = createServiceClient();
    if (!service) {
      return {
        ok: false,
        error:
          "Creating accounts from the Admin Panel needs SUPABASE_SERVICE_ROLE_KEY on the server. Until it is set, ask the person to register at /register and then change their role here.",
      };
    }
    const { data, error } = await service.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name, class_level: input.role === "student" ? input.class_level : undefined },
    });
    if (error || !data.user) {
      const msg = error?.message ?? "Could not create the account.";
      return { ok: false, error: /already|registered|exists/i.test(msg) ? "An account with this e-mail already exists. Find it in the list and change its role instead." : msg };
    }
    // The database trigger creates a student profile; promote it if needed (admin session, RLS checked).
    if (input.role === "faculty") {
      const { error: roleErr } = await supabase.from("profiles").update({ role: "faculty" }).eq("id", data.user.id);
      if (roleErr) return { ok: false, error: `Account created, but the teacher role could not be set: ${roleErr.message}` };
    }
    return { ok: true, data: { id: data.user.id } };
  } catch (e) {
    if (e instanceof NotAuthorisedError) return { ok: false, error: e.message };
    return { ok: false, error: e instanceof Error ? e.message : "Could not create the account." };
  }
}
