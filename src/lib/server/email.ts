import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { noticeEmail, receiptEmail, type Receipt } from "./email-layout";
import { emailReady, mailer } from "./mailer";

type Row = { id: string; attempts: number; email: string | null; full_name: string; title: string; message: string; action_url: string | null; receipt: Receipt | null };

export const siteUrl = (req: Request) => process.env.SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;

/** Sends queued receipts and notices. Without an e-mail account the queue simply waits. */
export async function sendQueuedEmails(service: SupabaseClient, site: string) {
  const mail = mailer();
  if (!mail) return { skipped: "No e-mail account is set up" };
  let sent = 0;
  let failed = 0;
  try {
    const { data, error } = await service.rpc("claim_email_batch", { p_limit: 40 });
    if (error) throw error;
    for (const r of (data ?? []) as Row[]) {
      try {
        if (!r.email) throw new Error("No e-mail address");
        const url = r.action_url?.startsWith("/") ? site + r.action_url : site;
        await mail.send({ to: r.email, toName: r.full_name, ...(r.receipt ? receiptEmail(r.receipt, url) : noticeEmail(r.title, r.message, url)) });
        await service.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).eq("id", r.id);
        sent++;
      } catch (e) {
        failed++;
        await service.from("email_outbox").update({ status: r.attempts >= 5 ? "failed" : "queued", last_error: e instanceof Error ? e.message.slice(0, 300) : "failed" }).eq("id", r.id);
      }
    }
  } finally {
    mail.close();
  }
  return { sent, failed };
}

/** Sends what a payment just queued once the answer has gone out, so a slow mail server never delays a payment. */
export function sendEmailsAfter(req: Request, service: SupabaseClient) {
  if (!emailReady()) return;
  after(() => sendQueuedEmails(service, siteUrl(req)).catch((e) => console.error("[email]", e)));
}
