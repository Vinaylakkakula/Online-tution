const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The Triples Academy e-mail design. Tables and inline styles, because mail apps ignore most CSS. `body` is trusted HTML. */
export function emailLayout({ title, preview, body }: { title: string; preview: string; body: string }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6eee2;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6eee2" style="background-color:#f6eee2;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td align="center" bgcolor="#3b2112" style="background-color:#3b2112;border-radius:16px 16px 0 0;padding:28px 24px 24px;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:32px;font-weight:bold;color:#ffffff;">Triples Academy</div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#e9c98a;padding-top:4px;">Online tuition for Classes 6 to 10</div>
</td></tr>
<tr><td bgcolor="#d4a24c" height="4" style="background-color:#d4a24c;height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
<tr><td bgcolor="#ffffff" style="background-color:#ffffff;border-radius:0 0 16px 16px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2a1a10;">
<h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:32px;font-weight:bold;color:#2a1a10;">${esc(title)}</h1>
${body}
</td></tr>
<tr><td align="center" style="padding:20px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6f5644;">
Sent by Triples Academy. This is an automatic e-mail.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

const p = (html: string) => `<p style="margin:0 0 16px;">${html}</p>`;

const button = (url: string, label: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#5b3418" style="background-color:#5b3418;border-radius:10px;">
<a href="${esc(url)}" style="display:inline-block;padding:13px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${label}</a>
</td></tr></table>`;

/** A notice such as "Your subscription ends soon", with one button. */
export const noticeEmail = (title: string, message: string, url: string) => ({
  subject: title,
  text: `${title}\n\n${message}\n\n${url}`,
  html: emailLayout({ title, preview: message.slice(0, 120), body: `${p(esc(message).replace(/\n/g, "<br>"))}\n${button(url, "Open my account")}` }),
});

export type Receipt = {
  number: string;
  issued_at: string;
  amount_paise: number;
  currency: string;
  is_test?: boolean;
  student_name?: string | null;
  course?: string | null;
  plan?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  payment_reference?: string | null;
  business_name?: string | null;
  business_address?: string | null;
  gstin?: string | null;
};

/** The receipt a student gets after paying. Everything comes from the saved invoice. */
export function receiptEmail(r: Receipt, url: string) {
  const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const amount = new Intl.NumberFormat("en-IN", { style: "currency", currency: r.currency }).format(r.amount_paise / 100);
  const business = r.business_name || "Triples Academy";
  const rows = [
    ["Receipt number", r.number],
    ["Date", day(r.issued_at)],
    ["Student", r.student_name],
    ["Course", r.course],
    ["Plan", r.plan],
    ["Access", r.period_start && r.period_end ? `${day(r.period_start)} to ${day(r.period_end)}` : null],
    ["Payment ID", r.payment_reference],
  ].filter((x): x is [string, string] => !!x[1]);
  const seller = [business, r.business_address, r.gstin && `GSTIN: ${r.gstin}`].filter((x): x is string => !!x);
  const test = "This is a test. No real money was paid.";
  const cell = "padding:10px 0;border-bottom:1px solid #eee2cf;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;vertical-align:top;";
  return {
    subject: `${r.is_test ? "TEST: " : ""}Payment receipt ${r.number} from ${business}`,
    text: [r.is_test ? `${test}\n` : "", `We received your payment of ${amount}. Thank you.`, "", ...rows.map(([k, v]) => `${k}: ${v}`), `Amount paid: ${amount}`, "", ...seller, "", `View or print the invoice: ${url}`].join("\n").trim(),
    html: emailLayout({
      title: "Payment received",
      preview: `${amount} received. Receipt ${r.number}.`,
      body: `${r.is_test ? `<p style="margin:0 0 16px;padding:10px 14px;background-color:#fbf4e8;border:1px solid #e6cf9f;border-radius:10px;font-weight:bold;">${test}</p>\n` : ""}${p(`Thank you. We received your payment of <strong>${esc(amount)}</strong>.`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
${rows.map(([k, v]) => `<tr><td width="38%" style="${cell}color:#6f5644;">${k}</td><td align="right" style="${cell}color:#2a1a10;word-break:break-word;">${esc(v)}</td></tr>`).join("\n")}
<tr><td style="padding:14px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#2a1a10;">Amount paid</td><td align="right" style="padding:14px 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:bold;color:#2a1a10;">${esc(amount)}</td></tr>
</table>
${button(url, "View or print the invoice")}
<p style="margin:22px 0 0;font-size:13px;line-height:20px;color:#6f5644;">${seller.map((x) => esc(x).replace(/\n/g, "<br>")).join("<br>")}</p>`,
    }),
  };
}

/** One-time code e-mails. Supabase sends these and replaces {{ .Token }}; see scripts/email-templates.mjs. */
export const codeEmail = (title: string, intro: string) =>
  emailLayout({
    title,
    preview: "Your one-time code is inside. Do not share it with anyone.",
    body: `${p(intro)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#fbf4e8" style="background-color:#fbf4e8;border:1px solid #e6cf9f;border-radius:12px;padding:20px 12px;">
<div style="font-family:'Courier New',Courier,monospace;font-size:34px;line-height:42px;font-weight:bold;letter-spacing:6px;color:#3b2112;">{{ .Token }}</div>
</td></tr></table>
<p style="margin:20px 0 10px;">The code works once and expires after a short time. If you asked for more than one, use the newest.</p>
<p style="margin:0;font-size:14px;line-height:22px;color:#6f5644;">Never share this code. Our staff will not ask you for it. If you did not request it, you can ignore this e-mail.</p>`,
  });
