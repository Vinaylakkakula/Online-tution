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

/** A notice such as "New live class", with one button. */
export const noticeEmail = (title: string, message: string, url: string) =>
  emailLayout({
    title,
    preview: message.slice(0, 120),
    body: `${p(esc(message).replace(/\n/g, "<br>"))}
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#5b3418" style="background-color:#5b3418;border-radius:10px;">
<a href="${esc(url)}" style="display:inline-block;padding:13px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">Open my account</a>
</td></tr></table>`,
  });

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
