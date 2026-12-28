# Security checklist

**Tested** = covered by an automated test in this repository. **You** = needs your action in a provider's dashboard.

| Area | Protection | State |
|---|---|---|
| Roles | Students and teachers cannot raise their own role; the database refuses | Tested |
| Subscriptions, payments, expiry dates | No direct writes by anyone; only the payment and admin functions | Tested |
| Admin changes to access | Reason required; logged; the log cannot be deleted by admins | Tested |
| Other people's data (IDOR) | Row Level Security on every table; order, invoice and video ownership checked | Tested |
| Payment forgery | Signature check, then Razorpay is asked for the payment; amount compared in the database | Tested |
| Webhooks | Signature over the raw body; duplicates, late and out-of-order events handled | Tested |
| Private video | Private bucket, signed links, access checked at start and every 30 seconds | Tested against a local stand-in for R2 |
| Uploads | Staff only; type and size limits; server-made paths; worker checks the real contents | Tested |
| Cross-site requests (CSRF) | New POST routes accept only this site; Next.js checks server actions | Tested (routes) |
| Rate limits | Orders, payment checks, uploads, contact form | Limit tested; contact form not tested in a browser |
| Open redirects | Sign-in only returns to pages of this site | Partly tested |
| Script injection (XSS) | React escaping; links limited to safe types; e-mail text escaped | Links tested |
| Secrets | Server-only variables; placeholders in `.env.example` | Reviewed |
| Headers | HSTS, no-sniff, framing and base rules | Added |
| Content Security Policy | Full policy is **report-only** | **You**: check a preview for console warnings, then enforce it in `next.config.ts` |
| Sign-in codes | 6 digits, 10 minutes, provider rate limits | **You**: Supabase Auth settings |
| Admin accounts | Turn on two-step sign-in for Supabase, Cloudflare, Razorpay, GitHub and the host | **You** |
| Backups | None on Supabase Free | **You**: Pro plan or your own schedule, and one practice restore |

## Known gaps

- `next.config.ts` still has `ignoreBuildErrors: true`, kept from the original project. The new GitHub check runs the type check;
  once it is green, remove the setting.
- Online tests can be taken more than once and the time limit is kept by the browser, not the server. Fix this before using them
  for marks that count.
- The device limit uses an id stored in the browser. It stops casual sharing, not someone technical.
- Students are often minors: publish a privacy policy, and get legal advice on parental consent under India's Digital Personal Data
  Protection Act before launch.
