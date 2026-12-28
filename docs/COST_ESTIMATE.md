# Monthly cost estimate

Estimates, not quotes. Dollar prices were checked on 28 December 2026 and shown in rupees at ₹90 to the dollar (an assumption;
use today's rate). Taxes, a domain name and Razorpay's fee are extra.

**₹0 is realistic for building, testing and a small pilot.** Once students pay, plan for Supabase Pro: the free project can pause
and has no backups.

| | 100 students | 500 | 1,000 | 5,000 |
|---|---|---|---|---|
| Recorded library (assumed) | 50 hours | 150 hours | 300 hours | 600 hours |
| R2 storage, up to 2.93 GB per hour | $2.53 | $7.95 | $16.09 | $32.36 |
| R2 reads, 10 hours watched per student | $0 | $0 | $0 | $7.20 |
| Supabase Pro | $25 | $25 | $25 | $25 |
| Website hosting (Workers Paid) | $5 | $5 | $5 | $5 |
| E-mail (Brevo) | $0 | $9 | $9 | $29 |
| **Total a month** | **about $33 (₹2,930)** | **about $47 (₹4,230)** | **about $55 (₹4,960)** | **about $99 (₹8,870)** |

Per student that is about ₹29, ₹8, ₹5 and ₹2 a month.

## What was assumed

- Video at 360p, 480p and 720p plus one MP4 comes to at most 2.93 GB an hour at the worker's bitrates. Slides and whiteboards
  usually come out smaller. Originals are not counted: set `KEEP_ORIGINAL=false`, or add their size.
- Sign-in codes use e-mail: 300 a day is tight from about 500 students. The Brevo figures are for 5,000 (500 and 1,000 students) and
  20,000 (5,000 students) e-mails a month.
- At 5,000 students the database may need a larger Supabase compute size. Watch its CPU graph before paying for one.
- The worker runs on a computer you already own.

## Razorpay

2% + 18% GST = 2.36%. On a ₹1,000 payment you receive about ₹976.40. At 500 students paying ₹1,000 a month, that is ₹11,800,
far more than all hosting. Longer plans do not lower the percentage.

## Keeping it low

Link public or free lessons from YouTube · stay at 720p · delete originals · keep the hero video small (the built-in one is
1.1 MB on desktop and 0.8 MB on phones).
