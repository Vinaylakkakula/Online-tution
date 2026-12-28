import { handler, json, requireCronSecret, requireService } from "@/lib/server/api";

/** Daily job: subscription reminders and expiry notices. Access itself never depends on this running. */
export const POST = handler(async (req) => {
  requireCronSecret(req);
  const { data, error } = await requireService().rpc("run_daily_maintenance");
  if (error) throw error;
  return json(data);
});
