import { handler, json, requireCronSecret, requireService } from "@/lib/server/api";
import { razorpayConfig, reconcile } from "@/lib/payments/razorpay";
import { sendQueuedEmails } from "@/lib/server/email";
import { presign, r2Config } from "@/lib/storage/r2";

export const maxDuration = 60;

/**
 * Hourly job: payment reconciliation, e-mail retries and clean-up. Safe to run twice or late.
 * Call with  Authorization: Bearer <CRON_SECRET>
 */
export const POST = handler(async (req) => {
  requireCronSecret(req);
  const service = requireService();
  const out: Record<string, unknown> = {};

  // Orders still open after 10 minutes: ask Razorpay what happened (covers a lost webhook).
  const cfg = razorpayConfig();
  if (cfg) out.payments = await reconcile(service, cfg.live, { olderThanMs: 10 * 60e3, limit: 50 });

  out.emails = await sendQueuedEmails(service, process.env.SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin);

  // Uploads abandoned for a day: free the parts in R2 and drop the row.
  const r2 = r2Config();
  if (r2) {
    const { data } = await service.from("video_assets").select("id,original_key,upload_id").eq("status", "uploading").lt("created_at", new Date(Date.now() - 864e5).toISOString()).limit(20);
    for (const a of data ?? []) {
      const res = a.upload_id ? await fetch(presign(r2, "DELETE", a.original_key, 300, { uploadId: a.upload_id }), { method: "DELETE" }) : null;
      if (!res || res.ok || res.status === 404) await service.from("video_assets").delete().eq("id", a.id);
    }
    out.uploadsCleaned = data?.length ?? 0;
  }
  await service.from("rate_limits").delete().lt("window_start", new Date(Date.now() - 2 * 864e5).toISOString());
  return json(out);
});
