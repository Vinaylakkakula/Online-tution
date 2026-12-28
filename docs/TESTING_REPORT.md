# Testing report

28 December 2026. The build workspace could not download npm packages and had no Supabase, Razorpay or Cloudflare account. So
**`npm run build`, `npm run lint` and the real type check have not been run**, and nothing was tested against a live service. The GitHub
check in `.github/workflows/ci.yml` runs all of them on the first push. Do not merge until it is green.

## Automated tests: 185 passed, 0 failed

| Suite | Result | What it covers |
|---|---|---|
| Database (`supabase/tests/run_local.sh`) | 93 / 93 | Real PostgreSQL 16, all migrations, new ones applied twice. Roles, CMS, subscriptions, renewal, expiry, grace, refunds, admin grants, audit, video queue, device limit |
| Server (`npm run test:server`) | 33 / 33 | The real payment, webhook, upload, playback and job code against that database, with a stand-in for Razorpay and R2, and a real FFmpeg conversion |
| CMS and hero logic (`npm run test:cms`) | 59 / 59 | Validation, pricing, redirects, banner safety, schedules, choice of video per device |

The 39 database and 52 CMS checks from before this release still pass.

## Browser tests (Chrome, real page code; Next.js and Supabase replaced by stand-ins)

| Homepage hero | Result |
|---|---|
| Desktop downloads only the desktop video; phone only the mobile one; changes when the window crosses the breakpoint | Passed |
| Autoplay, loop, muted, inline, playback speed, pause button | Passed |
| Broken video, blocked autoplay, reduced motion, no WebGL: fallback image shown, never blank | Passed |
| Autoplay off: visitor can start it | Passed |
| Slideshow advances; 3D book opens, turns pages and freezes on pause | Passed |
| Admin: edit with live preview, desktop and mobile, reorder, duplicate, publish | Passed |

| Payments and video screens | Result |
|---|---|
| Buy, cancel, renewal reminders off; invoice page; admin extend with reason; payments, log and settings tabs | Passed |
| Player falls back from HLS to MP4, and stops with a message when access ends | Passed |
| All 58 public, student, teacher and admin pages open without errors, and fit a 390 px phone without sideways scrolling | Passed (sample or empty data) |
| Light and dark theme on homepage, student and admin billing pages | Checked by eye |

## Not tested

- Real sign-in codes, real Razorpay test payment, real R2 upload from a browser, e-mail delivery, Supabase Realtime
- Publishing on a deployed site (page cache refresh)
- Cloudflare Workers hosting
- Safari and Firefox, real phones, slow mobile networks, screen readers
- Teacher, live class, test and assignment screens with real data: they open without errors, but were only seen empty
- Load with many students

## Acceptance run on a test Supabase project (about an hour)

1. Push the branch and wait for the green check.
2. Follow `DEPLOYMENT_GUIDE.md` steps 2 to 4, 8 and 9 with test keys, on a preview address.
3. Register a student, buy a plan, open a lesson, refund it, confirm the lesson closes.
4. Upload a 200 MB lecture, turn Wi-Fi off and on during it, wait for "Protected video", play it on a phone.
5. Edit and publish the hero; check it on a phone in a private window.
6. Open every dashboard page once in light and dark.
