"use client";

import { useState } from "react";
import { CheckCircle2, CircleAlert, Copy } from "lucide-react";
import { toast } from "sonner";
import { Btn, ErrorNote, Loading, Panel } from "@/components/portal/ui";
import { cn, formatDateTime } from "@/lib/utils";

export type PaymentSetupStatus = { keys: "none" | "test" | "live"; keysWork: boolean | null; allowLive: boolean; webhookSecret: boolean; lastWebhook: string | null; email: boolean; emailError: string | null; webhookUrl: string };

export async function loadPaymentSetup(): Promise<PaymentSetupStatus> {
  const res = await fetch("/api/payments/status", { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The payment setup could not be checked.");
  return data;
}

/** One line for the top of the page. */
export function paymentMode(s: PaymentSetupStatus): { tone: "test" | "live" | "off"; text: string } {
  if (s.keys === "live" && s.allowLive) return s.keysWork === false ? { tone: "off", text: "Razorpay does not accept the live keys. Students cannot pay." } : { tone: "live", text: "Live: students pay real money." };
  if (s.keys === "live") return { tone: "off", text: "The live keys are in, but real payments are not switched on. Students cannot pay online yet." };
  if (s.keys === "test") return { tone: "test", text: "Test mode: no real money is taken." };
  return { tone: "off", text: "Razorpay is not connected. Students cannot pay online." };
}

/** Checklist for taking real payments. Shows only yes or no, never a key. */
export function PaymentSetup({ data, error, loading, reload }: { data: PaymentSetupStatus | null | undefined; error: string | null; loading: boolean; reload: () => void }) {
  const [sending, setSending] = useState(false);
  async function sendTest() {
    setSending(true);
    const res = await fetch("/api/payments/test-receipt", { method: "POST" }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setSending(false);
    if (res?.ok) toast.success(`Sample receipt sent to ${body?.sentTo}. Check spam too.`);
    else toast.error(body?.error || "The e-mail could not be sent.");
  }
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return loading ? <Loading /> : null;
  const rows: [boolean, string, string][] = [
    [data.keys === "live", "Live keys", data.keys === "live" ? "The website has your live keys." : data.keys === "test" ? "The website still has test keys (rzp_test_...)." : "No keys yet."],
    [data.keysWork === true, "Razorpay accepts the keys", data.keysWork === true ? "Checked just now." : data.keysWork === false ? "Razorpay refused them. The key ID and secret must come from the same pair." : "Nothing to check yet."],
    [data.webhookSecret, "Webhook secret", data.webhookSecret ? "Saved." : "Add RAZORPAY_WEBHOOK_SECRET in Vercel, 12 letters or more."],
    [!!data.lastWebhook, "Messages from Razorpay", data.lastWebhook ? `Last one: ${formatDateTime(data.lastWebhook)}.` : "None received yet. The first real payment should bring one within a minute."],
    [data.allowLive, "Real payments switched on", data.allowLive ? "Yes." : "No. RAZORPAY_ALLOW_LIVE is not true."],
    [data.email && !data.emailError, "Receipt e-mails", !data.email ? "Not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS in Vercel. Students still see the invoice in their account." : data.emailError ? `The last e-mail was not delivered. ${data.emailError}` : "Each student gets a receipt by e-mail after paying."],
  ];
  return (
    <Panel title="Online payment setup" actions={<Btn size="sm" variant="secondary" onClick={reload} loading={loading}>Check again</Btn>}>
      <ul className="space-y-3">
        {rows.map(([ok, name, text]) => (
          <li key={name} className="flex gap-3 text-sm">
            {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-moss" aria-label="Done" /> : <CircleAlert className={cn("mt-0.5 h-5 w-5 shrink-0", "text-clay")} aria-label="To do" />}
            <span><span className="font-semibold text-ink">{name}</span><span className="block text-ink-soft">{text}</span></span>
          </li>
        ))}
      </ul>
      {data.email && <Btn size="sm" variant="secondary" className="mt-4" onClick={() => void sendTest()} loading={sending}>Send me a sample receipt</Btn>}
      <div className="mt-5 rounded-xl bg-slate-50 p-3 text-sm">
        <p className="font-semibold text-ink">Webhook address for Razorpay (Live Mode)</p>
        <div className="mt-1 flex items-center gap-2">
          <code className="min-w-0 flex-1 break-all text-xs text-ink-soft">{data.webhookUrl}</code>
          <Btn size="sm" variant="ghost" aria-label="Copy the webhook address" onClick={() => void navigator.clipboard?.writeText(data.webhookUrl).then(() => toast.success("Copied."))}><Copy className="h-4 w-4" aria-hidden="true" /></Btn>
        </div>
      </div>
    </Panel>
  );
}
