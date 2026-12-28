# Deployment guide

Allow about an hour for the first setup. Do the steps in order.

## 1. Back up the current database

If the existing Supabase project already holds real data: Supabase > Database > Backups, or
`pg_dump`. The new migration changes policies and tables, so keep a backup first.

## 2. Apply the database migrations

Supabase > SQL Editor > run each file **in filename order** (skip any already applied):

1. `supabase/migrations/20261102000000_deepsiddhi_schema.sql`
2. `supabase/migrations/20261218000000_client_readiness_attendance_auth.sql`
3. `supabase/migrations/20261219000000_website_cms_and_portals.sql`
4. `supabase/migrations/20261220000000_lms_recorded_live_notes_tests.sql`  ← new (Recorded lectures, Live classes, Notes categories, Bookmarks, CBT tests, Doubts & Calendar)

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
2. **Emails > Templates**: in both **Magic Link** and **Confirm signup**, include the code, e.g.
   ```html
   <h2>Your DeepSiddhi Foundation sign-in code</h2>
   <p>Enter this code on the website: <strong style="font-size:24px">{{ .Token }}</strong></p>
   <p>It expires in 10 minutes. If you did not ask for it, ignore this e-mail.</p>
   ```
   Without `{{ .Token }}` users receive a link instead of a code and cannot sign in.
3. **SMTP Settings**: enable custom SMTP. Supabase's built-in mailer only sends a few
   e-mails per hour and is not for production. Any SMTP provider works (Gmail/Google
   Workspace SMTP with an app password, Brevo, Resend, Amazon SES, ...). Use a sender address
   on your own domain if possible so codes don't land in spam.
4. **Rate Limits**: keep the defaults or raise "emails per hour" to suit the number of students.
5. **URL Configuration**: Site URL = your live address (e.g. `https://deepsiddhi.vercel.app`).
6. Phone (SMS) sign-in is no longer used; you can disable the Phone provider.

## 4. Vercel environment variables

Vercel > Project > Settings > Environment Variables (Production and Preview):

| Name | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase > Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | the anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | optional | enables "Add teacher/student" in the Admin Panel. Server only. |
| `REVALIDATE_SECRET` | optional | only for the `/api/revalidate` webhook |

Remove variables the new code no longer uses (e.g. `VIDEO_PROVIDER`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_NAME`).

## 5. Deploy

Push the code to the Git repository connected to Vercel (or `vercel --prod`). Vercel runs
`npm install` and `npm run build`. Dependencies were reduced from 35 to 9, so the lock file
will be refreshed on the first install; commit the updated `package-lock.json` afterwards.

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

## Rolling back

Vercel > Deployments > previous deployment > Promote. The database changes are additive
(new tables/columns and stricter policies); restore the backup from step 1 if a full database
rollback is needed.
