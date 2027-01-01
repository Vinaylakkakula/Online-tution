# Deployment guide

Allow about an hour for the first setup. Do the steps in order.

## 1. Back up the current database

If the existing Supabase project already holds real data: Supabase > Database > Backups, or
`pg_dump`. The new migration changes policies and tables, so keep a backup first.

## 2. Apply the database migrations

Supabase > SQL Editor > run each file **in filename order** (skip any already applied):

1. `supabase/migrations/20261102000000_lms_schema.sql`
2. `supabase/migrations/20261218000000_client_readiness_attendance_auth.sql`
3. `supabase/migrations/20261219000000_website_cms_and_portals.sql`
4. `supabase/migrations/20261220000000_lms_recorded_live_notes_tests.sql`  ← new (Recorded lectures, Live classes, Notes categories, Bookmarks, CBT tests, Doubts & Calendar)

5. `supabase/migrations/20261228000000_homepage_banners.sql`  ← new (homepage hero)
6. `supabase/migrations/20261228010000_subscriptions_and_payments.sql`  ← new
7. `supabase/migrations/20261228020000_video_pipeline_and_limits.sql`  ← new
8. `supabase/migrations/20261228030000_function_hardening.sql`  ← new

Apply 5 to 8 **before** deploying the new code. They only add things: the old site keeps working on the
new database. What each table does is in `DATABASE_SETUP.md`.

Or with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.

Migration 3 is safe to re-run. It:
- adds the CMS tables, drafts, versions, media library and contact submissions;
- turns on Row Level Security for every table and replaces the old open policies;
- creates the `site-media` (public) and `learning-materials` (private) storage buckets and their policies;
- adds starter website content (published) so the site works straight away;
- archives the three sample competitive-exam courses inserted by the old `seed.sql`, if present.

Check afterwards (should return no rows):
```sql
select tablename from pg_tables where schemaname = 'public' and not rowsecurity;
```

## 3. Configure e-mail sign-in (Email OTP)

Supabase > Authentication:

1. **Sign In / Providers > Email**: enable Email. Turn **Confirm email** on.
   Set **Email OTP Expiration** to `600` seconds (10 minutes) and OTP length `6`.
2. **Emails > Templates**: paste the ready-made designs as the message body.
   - **Magic Link**: `supabase/templates/magic-link.html`, subject `Your Triples Academy sign-in code`
   - **Confirm signup**: `supabase/templates/confirm-signup.html`, subject `Confirm your Triples Academy registration`

   Both are generated from `src/lib/server/email-layout.ts` by `node scripts/email-templates.mjs`.
   Without `{{ .Token }}` users receive a link instead of a code and cannot sign in.
3. **SMTP Settings**: enable custom SMTP. Supabase's built-in mailer only sends a few
   e-mails per hour and is not for production. Any SMTP provider works (Gmail/Google
   Workspace SMTP with an app password, Brevo, Resend, Amazon SES, ...). Use a sender address
   on your own domain if possible so codes don't land in spam.
4. **Rate Limits**: keep the defaults or raise "emails per hour" to suit the number of students.
5. **URL Configuration**: Site URL = your live address (e.g. `https://www.your-domain.in`).
6. Phone (SMS) sign-in is no longer used; you can disable the Phone provider.

## 4. Hosting and environment variables

The project is a standard Next.js 16 server application. Vercel's free Hobby plan is for
non-commercial use, so do not run the business on it. Two sensible choices:

- **Cloudflare Workers** (lowest cost). Cloudflare recommends its `vinext` tool for Next.js 16: run
  `npx vinext check`, then `npx vinext init` on a branch. Cloudflare *Pages* suits static sites; this
  one needs a server. **This has not been tried with this project yet**, so test sign-in, publishing and
  checkout on the preview address first.
- **Vercel Pro**, or any Node.js 22 server (`npm run build && npm start`). Runs without changes.

Set the variables from `.env.example`. The first two are required; the rest switch features on:

| Name | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | the anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | for payments, video, jobs | also enables "Add teacher/student". Server only. |
| `SITE_URL`, `CRON_SECRET` | for jobs | see step 8 |
| `RAZORPAY_*` | for online payment | see step 9 |
| `R2_*` | for large private videos | see `VIDEO_PROCESSING_GUIDE.md` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | for receipt e-mails | same values as in Supabase > Emails > SMTP Settings; `EMAIL_FROM`, `EMAIL_FROM_NAME` optional. `BREVO_API_KEY` with `EMAIL_FROM` works instead. |
| `REVALIDATE_SECRET` | optional | only for the `/api/revalidate` webhook |

Remove variables the new code no longer uses (e.g. `VIDEO_PROVIDER`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_NAME`).

## 5. Deploy

Push the code to the Git repository connected to Vercel (or `vercel --prod`). Vercel runs
`npm install` and `npm run build`. This release adds no npm packages. The GitHub check
"Checks" (`.github/workflows/ci.yml`) runs the type check, lint, build and every test; merge only when it is green.

## 6. First administrator and content

1. Register at `/register`, then promote yourself (see `supabase/docs/STAFF_ROLE_SETUP.md`).
2. Sign in at `/login` → you land on `/admin`.
3. Go through **Website management** and replace the starter content: logo, contact details
   (they are empty until you add them), fees, team, About text. Publish each page.
4. Create batches, add teachers, and enroll students.

## 7. Optional: refresh webhook

Publishing from the Admin Panel already refreshes the site. Only if content is changed
directly in the database: create a Supabase Database Webhook on `site_content` (and other CMS
tables) that POSTs to `https://<site>/api/revalidate` with header `x-revalidate-secret`.

## 8. Scheduled jobs (free, inside Supabase)

Database > Extensions: enable `pg_cron` and `pg_net`. Then in the SQL Editor, with your address and `CRON_SECRET`:

```sql
select cron.schedule('lms-hourly', '7 * * * *', $$ select net.http_post(
  url := 'https://YOUR-SITE/api/cron/hourly', headers := '{"Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb) $$);
select cron.schedule('lms-daily', '30 3 * * *', $$ select net.http_post(
  url := 'https://YOUR-SITE/api/cron/daily', headers := '{"Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb) $$);
```

Hourly: recovers payments whose webhook was lost, sends queued e-mail, clears abandoned uploads.
Daily (9:00 AM India time): renewal reminders 7, 3 and 1 day before the end. If a job is late or fails, access
still ends on time, because the database checks the end date on every read.

## 9. Razorpay, in test mode first

1. Razorpay Dashboard, **Test Mode** > API Keys: copy the `rzp_test_` key and secret into the variables.
2. Webhooks > Add: `https://YOUR-SITE/api/webhooks/razorpay`, choose a secret (also `RAZORPAY_WEBHOOK_SECRET`), and
   tick `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`.
3. Payments must be captured automatically: check Settings > Payment capture.
4. Admin > Pricing & discounts: open a plan, choose its course, switch on **Sell online**, publish.
5. As a student, buy it with a Razorpay test card. Check: course active, invoice present, Admin > Subscriptions
   & payments shows it. Then refund it in Razorpay and check that access ends.
6. Going live charges real money. In Razorpay **Live Mode**, make live keys and a live webhook (test ones do not carry over), put
   them in Vercel, set `RAZORPAY_ALLOW_LIVE=true` and redeploy. Admin > Subscriptions & payments > Settings shows what is
   missing. Then make one small real payment, check it, and refund it.

Refunds are made in Razorpay and appear in the LMS by themselves. Automatic card charging (Razorpay
Subscriptions / e-mandates) is not used: students get reminders and pay each renewal.

## Rolling back

Vercel > Deployments > previous deployment > Promote. The database changes are additive
(new tables/columns and stricter policies); restore the backup from step 1 if a full database
rollback is needed.
