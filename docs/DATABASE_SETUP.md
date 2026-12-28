# Database setup

Supabase PostgreSQL. Run the files in `supabase/migrations/` in filename order (see `DEPLOYMENT_GUIDE.md`, step 2).
The three files dated 28 December are additive and safe to run twice.

## Added in this release

| Table | Holds | Who can read | Who can write |
|---|---|---|---|
| `homepage_banners` | Hero banners | Everyone (published only) | Admins, through the CMS |
| `subscriptions` | One row per student per course, with the end date | Own student, admins | Only `fulfil_payment()` and `admin_manage_subscription()` |
| `payments` (extended) | Online orders | Own student, admins | Server only |
| `payment_refunds`, `payment_webhook_events` | Refunds and every Razorpay event | Admins | Server only |
| `invoices` | Numbered invoices, details frozen at payment | Own student, admins | Server only |
| `billing_settings` | Grace period, device limit, invoice details | Admins | Admins |
| `audit_logs` | Who changed access, when and why | Admins | Database functions only |
| `video_assets` | Uploaded videos and their processing status | Admins, own teacher | Server and worker |
| `playback_sessions` | Viewing log, used for the device limit | Admins | Database function |
| `email_outbox`, `notification_dispatches`, `rate_limits` | Queues and limits | Admins or nobody | Server only |

`pricing_plans` gained **Sell online** and **Days of access**. `lessons` gained `video_asset_id`.

## How access is decided

`enrolled_in_course()` and `in_batch()` are used by the security rules of lessons, live classes, notes, tests, assignments and
files. Both now ask `has_course_access()`:

- **Manual enrollment** (everything that existed before): open until an admin removes it.
- **Subscription enrollment**: only while the subscription is active and `now < end date + grace days`.

It is worked out on every read. Nothing has to run for access to end.

Change access from Admin > Subscriptions & payments, not by editing tables: a reason is required and logged.

## Tests

`DB=deepsiddhi_test ./supabase/tests/run_local.sh` builds a throw-away local database, applies every migration (the new ones
twice) and runs the checks. Never point it at a real project.

## Backups

Supabase Free has no automatic backups. Before you have paying students, either move to Pro (daily backups) or schedule
`pg_dump` yourself, and practise a restore once.
