"use server";

import { headers } from "next/headers";
import { createPublicClient } from "@/lib/supabase/public";
import { createServiceClient } from "@/lib/supabase/server";
import { CLASS_LEVELS } from "./types";

export type ContactFormState = { ok: boolean; message: string; errors?: Record<string, string> } | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Stores a contact form submission. Admins read them in Admin > Enquiries. */
export async function submitContactForm(_prev: ContactFormState, form: FormData): Promise<ContactFormState> {
  // Spam traps: a hidden field humans leave empty, and a minimum time on the page.
  if (String(form.get("website") ?? "") !== "") return { ok: true, message: "Thank you." };
  const startedAt = Number(form.get("started_at") ?? 0);
  if (startedAt && Date.now() - startedAt < 2500) {
    return { ok: false, message: "That was very quick. Please check your details and try again." };
  }

  const full_name = String(form.get("full_name") ?? "").trim().slice(0, 120);
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  const phone = String(form.get("phone") ?? "").trim().slice(0, 20) || null;
  const classRaw = String(form.get("class_level") ?? "").trim();
  const class_level = (CLASS_LEVELS as readonly string[]).includes(classRaw) ? classRaw : null;
  const subject = String(form.get("subject") ?? "").trim().slice(0, 160) || null;
  const message = String(form.get("message") ?? "").trim().slice(0, 3000);
  const successMessage = String(form.get("success_message") ?? "").slice(0, 300);

  const errors: Record<string, string> = {};
  if (full_name.length < 2) errors.full_name = "Please enter your name.";
  if (!EMAIL_RE.test(email)) errors.email = "Please enter a valid e-mail address.";
  if (phone && !/^\+?[0-9 ()-]{6,20}$/.test(phone)) errors.phone = "Please enter a valid phone number.";
  if (message.length < 5) errors.message = "Please write a short message.";
  if (Object.keys(errors).length) return { ok: false, message: "Please correct the highlighted fields.", errors };

  const client = createPublicClient();
  if (!client) return { ok: false, message: "The contact form is not available right now. Please e-mail or call us instead." };

  // Shared limit per network address, when the server key is available.
  const ip = ((await headers()).get("cf-connecting-ip") ?? (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "").trim();
  if (ip) {
    const allowed = await createServiceClient()?.rpc("hit_rate_limit", { p_key: `contact:${ip}`, p_max: 5, p_seconds: 3600 });
    if (allowed?.data === false) return { ok: false, message: "You have sent several messages already. Please wait an hour, or call us." };
  }

  const referer = (await headers()).get("referer") ?? "";
  let source_page: string | null = null;
  try {
    source_page = referer ? new URL(referer).pathname.slice(0, 200) : null;
  } catch {
    source_page = null;
  }

  // No .select(): visitors may insert but are not allowed to read submissions back.
  const { error } = await client.from("contact_submissions").insert({ full_name, email, phone, class_level, subject, message, source_page });
  if (error) {
    console.error("[contact] insert failed:", error.message);
    return { ok: false, message: "Sorry, your message could not be sent. Please try again in a moment." };
  }
  return { ok: true, message: successMessage || "Thank you. Your message has been received." };
}
