# Free services and their limits

Prices and limits checked on 28 December 2026. Check the provider's page before relying on one.

| Need | Service | Free allowance | What happens beyond it |
|---|---|---|---|
| Database, sign-in, small files | Supabase Free | 500 MB database, 1 GB files, 5 GB traffic a month, 50,000 monthly users, 50 MB per file | **The project pauses after a week without activity, and there are no backups.** Pro is $25 a month |
| Course video | Cloudflare R2 | 10 GB stored, 1 million writes, 10 million reads, traffic free | $0.0185 per GB a month, $4.50 per million writes, $0.36 per million reads |
| Video conversion | Your own computer with FFmpeg | No fee | Electricity and time |
| Website | Cloudflare Workers | Free plan, 3 MiB compressed app size | Paid plan $5 a month, 10 MiB |
| E-mail (codes and notices) | Brevo Free | 300 a day, with a "Sent with Brevo" mark | Starter from $9 a month |
| Payments | Razorpay | No setup or yearly fee | 2% + 18% GST per payment, so 2.36% |
| Code and checks | GitHub | Private repository, with monthly Actions minutes | Pay for more minutes |

10 GB of R2 is only about 3 to 4 hours of recorded classes in three qualities.

Not used, on purpose: Cloudflare Stream (paid), Vercel Hobby (not for commercial use), WhatsApp Business (paid; needs your approval).

Nothing in this project starts a paid service by itself. A Razorpay live key is ignored until `RAZORPAY_ALLOW_LIVE=true`.

Sources: developers.cloudflare.com/r2/pricing · supabase.com/pricing · razorpay.com/pricing · help.brevo.com (Free plan limits) ·
opennext.js.org/cloudflare (Worker size limits)
