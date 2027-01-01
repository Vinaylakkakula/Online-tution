import type { SupabaseClient } from "@supabase/supabase-js";
import { noticeEmail } from "./email-layout";

type Row = { id: string; attempts: number; email: string | null; full_name: string; title: string; message: string; action_url: string | null };

/** Sends queued notices through Brevo's HTTP API. Without a key the queue simply waits. */
export async function sendQueuedEmails(service: SupabaseClient, siteUrl: string) {
  const key = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { skipped: "BREVO_API_KEY and EMAIL_FROM are not set" };
  const { data, error } = await service.rpc("claim_emails", { p_limit: 40 });
  if (error) throw error;
  let sent = 0;
  let failed = 0;
  for (const r of (data ?? []) as Row[]) {
    try {
      if (!r.email) throw new Error("No e-mail address");
      const url = r.action_url?.startsWith("/") ? siteUrl + r.action_url : siteUrl;
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { email: from, name: process.env.EMAIL_FROM_NAME || "Triples Academy" },
          to: [{ email: r.email, name: r.full_name }],
          subject: r.title,
          htmlContent: noticeEmail(r.title, r.message, url),
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Brevo ${res.status}`);
      await service.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).eq("id", r.id);
      sent++;
    } catch (e) {
      failed++;
      await service.from("email_outbox").update({ status: r.attempts >= 5 ? "failed" : "queued", last_error: e instanceof Error ? e.message.slice(0, 300) : "failed" }).eq("id", r.id);
    }
  }
  return { sent, failed };
}
