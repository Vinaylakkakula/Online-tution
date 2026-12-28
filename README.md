# DeepSiddhi Foundation – Online Tuition Website, CMS and Portals

Public website for Classes 6–10, a complete **Website CMS** in the Admin Panel, and separate
**Admin**, **Teacher** and **Student** dashboards. Everything is stored in Supabase.

- **Public site**: Home, Courses (filter by class and subject), Course details, Subjects, Pricing, About, Faculty, Contact.
- **Website management** (Admin > Website management): homepage, navigation, courses, subjects, pricing and discounts, About, Contact, testimonials, achievements, FAQs, team, footer, SEO, logo/site name, media library, enquiries.
  Every module has **Save draft → Preview (desktop/tablet/mobile) → Publish**, plus Unpublish, Discard draft and **Version history with Restore**.
- **Sign-in**: e-mail address + one-time code (Supabase Email OTP). No passwords, no demo logins.
- **Admin**: students, teachers, batches and timetable, attendance, assignments, exam results, study materials, fees, notifications, enquiries, overview figures.
- **Teacher**: own classes, students, attendance, assignments and grading, materials, results, timetable.
- **Student**: courses, timetable with class links, assignments (submit online), materials, attendance, results, fee status, notifications, profile.

The free trial / free demo model has been removed completely (pages, buttons, admin module, data store and wording).

## New in this release

- **Cinematic homepage hero**, run entirely from Admin > Homepage hero / video: video, image, 3D book or gradient; separate
  desktop and mobile files; fallback images; overlay, text, buttons, scheduling, slideshow, drafts and live preview.
- **Chocolate, gold and cream design** with light and dark themes; brand colours and heading font editable in Admin.
- **Course-wise subscriptions** with Razorpay (test mode first), invoices, refunds, admin grants with reasons, and a change log.
- **Private course video**: resumable uploads up to 5 GB to Cloudflare R2, a self-hosted FFmpeg worker, HLS in up to four
  qualities, access checked for every playback, device limit and watermark.

| Read this | For |
|---|---|
| `docs/DEPLOYMENT_GUIDE.md` | Going live, step by step |
| `docs/DATABASE_SETUP.md` | Migrations, tables and access rules |
| `docs/VIDEO_PROCESSING_GUIDE.md` | R2 bucket and the video worker |
| `docs/FREE_SERVICES.md`, `docs/COST_ESTIMATE.md` | Free limits and monthly cost |
| `docs/SECURITY_CHECKLIST.md`, `docs/TESTING_REPORT.md` | What is protected, and what was and was not tested |
| `docs/CMS_USER_GUIDE.md` | Everyday website editing |

## Technology

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage, Realtime) · Lucide icons · Sonner toasts · WebGL2 for the 3D book (own code, no library) · Razorpay REST · Cloudflare R2 · FFmpeg.

## How content flows

```
Admin edits ──► cms_drafts (private) ──Preview──► /api/preview (admins only, draft mode)
                     │
                  Publish (server action: checks admin + required fields)
                     ▼
     site_content / collection rows (status = published) ──► public pages (cached)
                     │                                              ▲
                     └─ content_versions (history)   revalidatePath + Realtime refresh
```

- The public site reads **published** content only, through the anon key, so Row Level Security filters drafts out at the database.
- Pages are cached (ISR, 5-minute safety refresh) and rebuilt **immediately** on publish by a server-side `revalidatePath`. Visitors who already have a page open get it refreshed through Supabase Realtime.
- If an operation fails, the admin sees the real error; success messages are shown only after the database confirms.

See `docs/CMS_USER_GUIDE.md` for the admin guide and `docs/DEPLOYMENT_GUIDE.md` for setup.

## Project structure

```
src/app/(public)/          public pages (server components, CMS-driven)
src/app/(auth)/            /login and /register (e-mail OTP)
src/app/(admin)/admin/     Admin Panel (website/* = CMS)
src/app/(teacher)/teacher/ Teacher portal
src/app/(student)/dashboard/ Student dashboard
src/app/api/preview        enables draft preview for admins
src/app/api/revalidate     optional webhook (secret protected)
src/lib/cms/               CMS types, field definitions, validation, queries, server actions
src/components/site/       public site components (header, footer, cards, illustration)
src/components/cms/        CMS editor (forms, image upload, preview, history)
src/components/academics/  attendance, assignments, results, materials, timetable
src/components/portal/     dashboard shell and UI kit
supabase/migrations/       database schema, RLS, storage, starter content
supabase/tests/            database permission tests (local Postgres)
scripts/cms-logic-test/    validation / pricing / role-routing checks
```

## Local development

```bash
npm install
cp .env.example .env.local      # fill in your Supabase URL and anon key
npm run dev
```

Without Supabase variables the public site shows the built-in starter content and all
sign-in areas are closed. Use a separate Supabase project for development and testing.

## Quality checks

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm run build         # production build
npm run test:cms      # 59 CMS and hero checks
DB=deepsiddhi_test ./supabase/tests/run_local.sh   # 93 database checks (local Postgres only)
npm install --no-save esbuild && DB=deepsiddhi_test npm run test:server   # 33 payment, upload and playback checks (after the line above; needs FFmpeg)
```

`next.config.ts` keeps `typescript.ignoreBuildErrors: true` from the original project so a
type-only issue cannot block a deployment; run `npm run typecheck` before each release.

## Security summary

- RLS is enabled on **every** table. Public visitors can read only published website content and can only *insert* contact form messages.
- CMS writes require an active `admin`/`super_admin`; this is checked in server actions **and** enforced by RLS and the `cms_publish` / `cms_unpublish` database functions.
- Teachers see only their own batches and students; students see only their own records. Students cannot grade themselves or change their role.
- The service-role key is used only in one server action (creating staff/student logins) and never reaches the browser.
- Uploads: website images go to the public `site-media` bucket (admins only, images ≤ 5 MB); learning files go to the private `learning-materials` bucket with RLS and short-lived signed links.
- Links entered in the CMS are restricted to site paths, `https://`, `mailto:` and `tel:`.

## Known limits

- Cash and transfer fees are still recorded by hand under Fees; online payments are separate and automatic.
- Subscriptions renew when the student pays again. Cards are not charged automatically.
- Live classes use the meeting link stored in the timetable (Google Meet, Zoom, etc.).
- Not built yet: certificates with QR check, coupons, bundles, referrals, parent portal, support tickets, forums beyond doubts, streaks and goals, WhatsApp.
