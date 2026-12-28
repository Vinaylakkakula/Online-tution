# Client handover status – DeepSiddhi Foundation

Update of 18 December 2026. Replaces the previous status note.

## Delivered in this update

- **Free trial / free demo removed completely**: `/demo` page, admin "Trials" module, trial
  banners, buttons, countdowns, statistics, registration flows, wording, SEO text and the
  local JSON demo data store (`lib/lms-store.ts`, `data/lms-db.json`, `/api/lms`).
- **Admin passcode bypass removed** (the old admin screen accepted the code "2026"; this was a security hole).
- **New child-friendly public website**, fully driven by Supabase: 15 homepage sections plus
  Courses (filters), Course details, Subjects, Pricing, About, Faculty and Contact pages, SEO metadata, sitemap and robots.
- **Website CMS** in the Admin Panel for every public area, with drafts, live preview
  (desktop/tablet/mobile), publish confirmation, required-field checks, unpublish, discard,
  version history and restore, image uploads and a media library.
- **Contact form** stored in the database, managed under Website enquiries.
- **Email OTP sign-in** (Gmail addresses) replacing SMS OTP; role-based redirects and protected
  `/admin`, `/teacher`, `/dashboard` areas.
- **Admin, Teacher and Student dashboards rebuilt on Supabase data** (no browser/demo data).
- **Database**: new migration with CMS tables, portal tables (timetable, assignments,
  submissions, exam results, fee records), RLS on every table, storage buckets and policies.
- Documentation: README, CMS user guide, deployment guide, testing report, staff role setup.

## Before going live (your actions)

1. Apply the migration and configure Email OTP + SMTP (`docs/DEPLOYMENT_GUIDE.md` steps 2–3).
2. Set the Vercel environment variables and deploy.
3. Run the build and the acceptance checks in `docs/TESTING_REPORT.md`.
4. Replace starter content: contact details, fees, team, About text, logo.

## Blocked by missing external credentials (not claimed as working)

- Email delivery of sign-in codes: needs your SMTP provider in Supabase.
- Creating logins from the Admin Panel: needs `SUPABASE_SERVICE_ROLE_KEY` on Vercel (registration + role change works without it).
- Online fee payments: no payment gateway connected; fees are recorded manually.
- Production build and browser testing: could not be run in the build environment (no internet).
