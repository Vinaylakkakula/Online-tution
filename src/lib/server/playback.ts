import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, UUID } from "./api";

export type Rendition = { name: string; height: number; width: number; bandwidth: number };
export type Playback = { session: string; prefix: string; renditions: Rendition[]; duration: number | null };

/** Entitlement, readiness and device limit are all decided by the database, as the signed-in user. */
export async function openPlayback(supabase: SupabaseClient, lessonId: string, session: string | null, device: string | null = null): Promise<Playback> {
  if (!UUID.test(lessonId) || (session && !UUID.test(session)) || (device && !UUID.test(device))) throw new ApiError(400, "Unknown lesson.");
  const { data, error } = await supabase.rpc("touch_playback", { p_lesson: lessonId, p_session: session, p_device: device });
  if (error) {
    if (error.code === "42501") throw new ApiError(403, "Your access to this lesson has ended. Renew the course to keep watching.");
    if (error.code === "54000") throw new ApiError(429, error.message);
    if (error.code === "P0002") throw new ApiError(409, "This video is still being prepared. Please check back soon.");
    throw error;
  }
  return data as Playback;
}
