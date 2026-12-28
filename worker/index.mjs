// Video worker: takes uploaded course videos from the queue, makes HLS and MP4 versions
// with FFmpeg and stores them in the private R2 bucket. Needs Node 22.18+ and FFmpeg, no npm packages.
// Run it on any always-on computer (see docs/VIDEO_PROCESSING_GUIDE.md):  node worker/index.mjs
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { presign } from "../src/lib/storage/sigv4.ts";

const env = (k, d) => process.env[k] || d || (console.error(`Missing ${k}`), process.exit(1));
const DB = env("SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/$/, "");
const DB_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const R2 = {
  endpoint: process.env.R2_ENDPOINT || `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  region: "auto",
  bucket: env("R2_BUCKET"),
  accessKeyId: env("R2_ACCESS_KEY_ID"),
  secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
};
const MAX_HEIGHT = Number(process.env.MAX_HEIGHT || 720); // 1080 costs about twice the storage and time
const KEEP_ORIGINAL = process.env.KEEP_ORIGINAL !== "false";
const ONCE = process.argv.includes("--once");
const LADDER = [
  { name: "360p", height: 360, video: 600, audio: 64 },
  { name: "480p", height: 480, video: 1100, audio: 96 },
  { name: "720p", height: 720, video: 2200, audio: 128 },
  { name: "1080p", height: 1080, video: 4200, audio: 128 },
];

const log = (...a) => console.log(new Date().toISOString(), ...a);

async function db(pathname, method, body) {
  const res = await fetch(`${DB}/rest/v1/${pathname}`, {
    method,
    headers: { apikey: DB_KEY, Authorization: `Bearer ${DB_KEY}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Database ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
const update = (id, patch) => db(`video_assets?id=eq.${id}`, "PATCH", patch);

function run(cmd, args, onLine) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => {
      if (onLine) String(d).split("\n").forEach(onLine);
      else out += d;
    });
    p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} failed: ${err.trim().split("\n").slice(-3).join(" ")}`))));
  });
}

async function put(key, file, type) {
  const { size } = await stat(file);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(presign(R2, "PUT", key, 3600), { method: "PUT", body: Readable.toWeb(createReadStream(file)), duplex: "half", headers: { "Content-Type": type, "Content-Length": String(size) } });
      if (!res.ok) throw new Error(`R2 upload ${res.status}`);
      return;
    } catch (e) {
      if (attempt >= 4) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}

async function processJob(job) {
  const dir = await mkdtemp(path.join(tmpdir(), "video-"));
  // Tells the queue this worker is alive; without it the job is given to another worker after 10 minutes.
  let progress = 0;
  const beat = setInterval(() => update(job.id, { locked_at: new Date().toISOString(), progress }).catch((e) => log("heartbeat", e.message)), 60000);
  try {
    const src = path.join(dir, "source");
    const res = await fetch(presign(R2, "GET", job.original_key, 6 * 3600));
    if (!res.ok) throw new Error(`Original not found in storage (${res.status})`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(src));

    // The real check that this is a video: what the file contains, not what the browser said it was.
    const probe = JSON.parse(await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height:stream_side_data=rotation:format=duration", "-of", "json", src]).catch(() => {
      throw new Error("This file is not a readable video");
    }));
    const v = probe.streams.find((s) => s.codec_type === "video");
    const duration = Math.round(Number(probe.format?.duration) || 0);
    if (!v || !duration) throw new Error("This file has no video track");
    const hasAudio = probe.streams.some((s) => s.codec_type === "audio");
    const turned = Math.abs(v.side_data_list?.find((s) => s.rotation != null)?.rotation ?? 0) % 180 === 90;
    const [w, h] = turned ? [v.height, v.width] : [v.width, v.height];
    const short = Math.min(w, h); // phone recordings are upright: quality follows the shorter side
    let rungs = LADDER.filter((r) => r.height <= Math.min(MAX_HEIGHT, short + 40));
    if (!rungs.length) rungs = [LADDER[0]];

    const args = ["-y", "-nostdin", "-v", "error", "-progress", "pipe:1", "-i", src];
    const split = rungs.map((_, i) => `[v${i}]`).join("");
    const scale = rungs.map((r, i) => {
      const target = Math.min(r.height, short - (short % 2));
      return `[v${i}]scale=${w >= h ? `-2:${target}` : `${target}:-2`},setsar=1,format=yuv420p[o${i}]`;
    });
    args.push("-filter_complex", `[0:v:0]fps='min(30,source_fps)',split=${rungs.length}${split};${scale.join(";")}`);
    const renditions = [];
    for (const [i, r] of rungs.entries()) {
      await mkdir(path.join(dir, "out", r.name), { recursive: true });
      args.push("-map", `[o${i}]`);
      if (hasAudio) args.push("-map", "0:a:0", "-c:a", "aac", "-b:a", `${r.audio}k`, "-ac", "2", "-ar", "48000");
      args.push(
        "-c:v", "libx264", "-preset", process.env.X264_PRESET || "veryfast", "-profile:v", "main", "-b:v", `${r.video}k`, "-maxrate", `${Math.round(r.video * 1.2)}k`, "-bufsize", `${r.video * 2}k`,
        "-force_key_frames", "expr:gte(t,n_forced*6)", "-sc_threshold", "0",
        "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod", "-hls_segment_filename", path.join(dir, "out", r.name, "seg-%05d.ts"), path.join(dir, "out", r.name, "index.m3u8")
      );
      const target = Math.min(r.height, short - (short % 2));
      const long = 2 * Math.round((target * Math.max(w, h)) / short / 2);
      renditions.push({ name: r.name, width: w >= h ? long : target, height: w >= h ? target : long, bandwidth: Math.round((r.video * 1.2 + r.audio) * 1000) });
    }
    await run("ffmpeg", args, (l) => {
      const m = /^out_time_ms=(\d+)/.exec(l);
      if (m) progress = Math.min(90, Math.round((Number(m[1]) / 1e6 / duration) * 90));
    });

    // One plain MP4 for browsers without HLS: re-wrapped from the best rendition, so no second encode.
    const best = rungs[rungs.length - 1].name;
    const mp4 = path.join(dir, "out", "video.mp4");
    await run("ffmpeg", ["-y", "-nostdin", "-v", "error", "-i", path.join(dir, "out", best, "index.m3u8"), "-c", "copy", ...(hasAudio ? ["-bsf:a", "aac_adtstoasc"] : []), "-movflags", "+faststart", mp4]);

    const prefix = `hls/${job.id}`;
    const files = [["video.mp4", "video/mp4"]];
    for (const r of rungs) for (const f of await readdir(path.join(dir, "out", r.name))) files.push([`${r.name}/${f}`, f.endsWith(".ts") ? "video/mp2t" : "application/vnd.apple.mpegurl"]);
    const queue = [...files];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let f; (f = queue.shift()); ) await put(`${prefix}/${f[0]}`, path.join(dir, "out", f[0]), f[1]);
    }));

    await update(job.id, { status: "ready", output_prefix: prefix, renditions, duration_seconds: duration, progress: 100, locked_at: null, error: null });
    if (!KEEP_ORIGINAL) await fetch(presign(R2, "DELETE", job.original_key, 300), { method: "DELETE" });
    log("ready", job.id, renditions.map((r) => r.name).join(" "), `${duration}s`);
  } catch (e) {
    const permanent = /not a readable video|no video track/.test(e.message);
    log("failed", job.id, e.message);
    await update(job.id, { status: permanent || job.attempts >= 3 ? "failed" : "uploaded", ...(permanent ? { attempts: 3 } : {}), error: e.message.slice(0, 300), locked_at: null });
  } finally {
    clearInterval(beat);
    await rm(dir, { recursive: true, force: true });
  }
}

let stopping = false;
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { stopping = true; log("finishing the current job, then stopping"); });
log("video worker started");
while (!stopping) {
  let job;
  try {
    [job] = await db("rpc/claim_video_job", "POST", {});
    if (job) await processJob(job);
  } catch (e) {
    log("error", e.message);
  }
  if (ONCE && !job) break;
  if (!job) await new Promise((r) => setTimeout(r, 15000));
}
