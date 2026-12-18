# Testing report

Date: 18 December 2026. Environment: an isolated build workspace **without internet access**,
so `npm install` (and therefore `next build`, `next dev`, ESLint and browser tests) could not
be run there. What was and was not executed is listed honestly below.

## What was executed

| Check | Result | How |
|---|---|---|
| All 3 migrations apply on a clean PostgreSQL 16 database | **Passed** | Local Postgres with a small stand-in for Supabase's `auth`, `storage` and realtime schemas (`supabase/tests/00_supabase_stub.sql`) |
| New migration is safe to run twice | **Passed** | Applied twice, no errors |
| Every public table has RLS enabled | **Passed** | `pg_tables.rowsecurity` query |
| Database permission and publishing tests | **39 / 39 passed** | `supabase/tests/10_rls_tests.sql` (impersonates anon, student, teacher and admin) |
| CMS validation, pricing and role-routing logic | **52 / 52 passed** | `npm run test:cms` |
| TypeScript check of the whole `src/` folder | **Passed (0 errors)** | `tsc --strict` with stand-in type declarations for third-party packages (React, Next.js, Supabase types were not installable) |
| No trial / demo code left | **Passed** | Case-insensitive search for "trial" and "demo" in `src/`: 0 matches |

Bugs found and fixed by these tests: the grading-protection and profile-protection triggers
could not identify the caller (a student could have saved their own marks); a `Map` typing
error in two CMS list views.

## The 14 requested tests

| # | Test | Status |
|---|---|---|
| 1 | Change homepage heading → public homepage shows it | **Database level passed** (draft hidden from visitors, visible after publish). Page render not run. |
| 2 | Upload homepage image → appears on site | **Storage permissions passed** (admin can upload; students cannot). Real upload/display **not run**. |
| 3 | Change navigation labels → desktop and mobile update | Save/validation logic passed; **browser not run**. |
| 4 | Add a course → appears on Courses page | **Database level passed** (new course hidden as draft, public after publish). |
| 5 | Update course price → correct price shown | **Database level passed** (price change stays draft until publish, then public). Price display rules passed (`test:cms`). |
| 6 | Disable a subject → disappears | **Passed** at database level, for visitors and signed-in students. |
| 7 | Update About Us | Same publishing mechanism as test 1 (passed); unpublish-to-draft passed. Page render not run. |
| 8 | Update contact information | Same mechanism as test 1; page render not run. |
| 9 | Save as draft → not public | **Passed** (database). |
| 10 | Publish → public | **Passed** (database), version history entry created. |
| 11 | Refresh browser → still correct | Content is stored in Supabase, not in the browser. **Browser not run.** |
| 12 | Another device/browser | As 11. **Not run.** |
| 13 | Student/teacher cannot edit CMS | **Passed** (database refuses drafts, publishing and course edits; middleware also blocks `/admin`). |
| 14 | All trial/demo promotions removed | **Passed** (code search, deleted `/demo`, admin Trials module, JSON demo store). |

## Not run (needs your environment)

- `npm install`, `npm run build`, `npm run lint`, real `npm run typecheck`
- Opening the site in a browser: layout on mobile/tablet/desktop, images, console errors, broken links
- Email OTP delivery (needs your SMTP settings) and sign-in for each role
- Supabase Realtime refresh, cache revalidation on Vercel, Storage upload in a real project

### Suggested acceptance run (about 30 minutes, on a test Supabase project)

1. `npm install && npm run typecheck && npm run build` – send me any errors.
2. `DB=deepsiddhi_test ./supabase/tests/run_local.sh` on a computer with PostgreSQL.
3. Register three accounts; make one admin, one teacher (see `supabase/docs/STAFF_ROLE_SETUP.md`).
4. As admin, walk tests 1–10 in the Website management screens, checking the public site in a
   private browser window after each publish, and on a phone (tests 3, 11, 12).
5. Sign in as the student and the teacher and confirm `/admin` redirects them away (test 13).
