import { handler, json, requireCronSecret, requireService } from "@/lib/server/api";
import { fetchOrderPayments, fulfil, razorpayConfig } from "@/lib/payments/razorpay";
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
  if (razorpayConfig()) {
    const now = Date.now();
    const { data, error } = await service
      .from("payments")
      .select("provider_order_id,created_at")
      .in("status", ["pending", "failed"])
      .eq("provider", "razorpay")
      .lt("created_at", new Date(now - 10 * 60e3).toISOString())
      .gt("created_at", new Date(now - 3 * 864e5).toISOString())
      .order("created_at")
      .limit(50);
    if (error) throw error;
    let recovered = 0;
    let expired = 0;
    let errors = 0;
    for (const p of data ?? []) {
      try {
        const paid = (await fetchOrderPayments(p.provider_order_id)).find((x) => x.status === "captured");
        if (paid) {
          if (!(await fulfil(service, { ...paid, order_id: p.provider_order_id })).already) recovered++;
        } else if (Date.parse(p.created_at) < now - 864e5) {
          const { data: changed } = await service.rpc("fail_payment", { p_order_id: p.provider_order_id, p_reason: "Not completed within a day" });
          if (changed) expired++;
        }
      } catch (e) {
        errors++;
        console.error("[cron] reconcile", p.provider_order_id, e);
      }
    }
    out.payments = { checked: data?.length ?? 0, recovered, expired, errors };
  }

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
