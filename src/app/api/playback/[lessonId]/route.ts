import { ApiError, handler, json, requireSameOrigin, requireUser } from "@/lib/server/api";
import { openPlayback } from "@/lib/server/playback";
import { presign, r2Config } from "@/lib/storage/r2";

type Ctx = { params: Promise<{ lessonId: string }> };

/** Start watching: returns short-lived addresses for this viewer only. */
export const GET = handler<Ctx>(async (req, { params }) => {
  const { lessonId } = await params;
  const { supabase, profile } = await requireUser();
  const r2 = r2Config();
  if (!r2) throw new ApiError(503, "Video storage is not configured.");
  const q = new URL(req.url).searchParams;
  const p = await openPlayback(supabase, lessonId, q.get("s"), q.get("d"));
  return json({
    session: p.session,
    hls: `/api/playback/${lessonId}/master.m3u8?s=${p.session}`,
    // For browsers without built-in HLS. The player asks again when this expires.
    mp4: presign(r2, "GET", `${p.prefix}/video.mp4`, 1800),
    watermark: profile.email ?? profile.full_name,
    duration: p.duration,
  });
});

/** Heartbeat while watching. Fails as soon as access ends, and the player then stops. */
export const POST = handler<Ctx>(async (req, { params }) => {
  requireSameOrigin(req);
  const { lessonId } = await params;
  const { supabase } = await requireUser();
  const { s, d } = (await req.json().catch(() => ({}))) as { s?: string; d?: string };
  const p = await openPlayback(supabase, lessonId, s ?? null, d ?? null);
  return json({ session: p.session });
});
