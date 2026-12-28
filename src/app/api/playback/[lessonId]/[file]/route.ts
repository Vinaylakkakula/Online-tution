import { ApiError, handler, requireUser } from "@/lib/server/api";
import { openPlayback } from "@/lib/server/playback";
import { presign, r2Config } from "@/lib/storage/r2";

type Ctx = { params: Promise<{ lessonId: string; file: string }> };
const playlist = (body: string) => new Response(body, { headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "private, no-store" } });

/** HLS playlists, written per viewer: every segment address is signed and expires. */
export const GET = handler<Ctx>(async (req, { params }) => {
  const { lessonId, file } = await params;
  const { supabase } = await requireUser();
  const r2 = r2Config();
  if (!r2) throw new ApiError(503, "Video storage is not configured.");
  const p = await openPlayback(supabase, lessonId, new URL(req.url).searchParams.get("s"));

  if (file === "master.m3u8") {
    const lines = p.renditions.map((r) => `#EXT-X-STREAM-INF:BANDWIDTH=${Number(r.bandwidth)},RESOLUTION=${Number(r.width)}x${Number(r.height)}\n${r.name}.m3u8?s=${p.session}`);
    return playlist(`#EXTM3U\n#EXT-X-VERSION:3\n${lines.join("\n")}\n`);
  }
  const r = p.renditions.find((x) => `${x.name}.m3u8` === file);
  if (!r) throw new ApiError(404, "Unknown quality.");
  const res = await fetch(presign(r2, "GET", `${p.prefix}/${r.name}/index.m3u8`, 60), { cache: "no-store" });
  if (!res.ok) throw new Error(`R2 playlist ${res.status}`);
  // Long enough to finish the lesson with pauses, short enough that a copied link soon dies.
  const ttl = Math.min(6 * 3600, Math.max(3600, (p.duration ?? 0) * 2));
  const body = (await res.text())
    .split("\n")
    .map((l) => (/^[\w-]+\.ts$/.test(l.trim()) ? presign(r2, "GET", `${p.prefix}/${r.name}/${l.trim()}`, ttl) : l))
    .join("\n");
  return playlist(body);
});
