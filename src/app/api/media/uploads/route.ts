import { randomUUID } from "node:crypto";
import { isAdminRole, isTeacherRole } from "@/lib/auth/roles";
import { ApiError, handler, json, rateLimit, requireSameOrigin, requireService, requireUser, UUID } from "@/lib/server/api";
import { COURSE_VIDEO_TYPES, MAX_VIDEO_BYTES, PART_SIZE, presign, r2Config } from "@/lib/storage/r2";

type Body = { action?: string; name?: string; type?: string; size?: number; assetId?: string; parts?: unknown };

/**
 * Large course videos go straight from the browser to R2 in parts, so an interrupted
 * upload resumes and nothing heavy passes through the web server.
 *   create -> sign (per part) -> complete | abort
 */
export const POST = handler(async (req) => {
  requireSameOrigin(req);
  const { user, profile } = await requireUser();
  if (!isAdminRole(profile.role) && !isTeacherRole(profile.role)) throw new ApiError(403, "Only teachers and admins can upload videos.");
  const r2 = r2Config();
  if (!r2) throw new ApiError(503, "Large video storage is not switched on yet. Use a video link, or a file up to 50 MB.");
  const service = requireService();
  const b = (await req.json().catch(() => ({}))) as Body;

  if (b.action === "create") {
    await rateLimit(service, `upload:${user.id}`, 30, 3600);
    const ext = COURSE_VIDEO_TYPES[b.type ?? ""];
    const size = Number(b.size);
    if (!ext) throw new ApiError(400, "Choose an MP4, WebM, MOV or MKV video.");
    if (!Number.isInteger(size) || size <= 0) throw new ApiError(400, "The file is empty.");
    if (size > MAX_VIDEO_BYTES) throw new ApiError(400, "Videos can be up to 5 GB.");
    const id = randomUUID();
    const key = `originals/${id}/source.${ext}`; // never the visitor's file name
    const res = await fetch(presign(r2, "POST", key, 300, { uploads: "" }), { method: "POST" });
    const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await res.text())?.[1];
    if (!res.ok || !uploadId) throw new Error(`R2 create upload failed (${res.status})`);
    const { error } = await service.from("video_assets").insert({ id, uploaded_by: user.id, original_name: String(b.name ?? "video").slice(0, 200) || "video", original_key: key, mime_type: b.type, size_bytes: size, upload_id: uploadId });
    if (error) throw error;
    return json({ assetId: id, partSize: PART_SIZE, parts: Math.ceil(size / PART_SIZE) });
  }

  if (!b.assetId || !UUID.test(b.assetId)) throw new ApiError(400, "Unknown upload.");
  const { data: asset, error } = await service.from("video_assets").select("id,uploaded_by,original_key,upload_id,status,size_bytes").eq("id", b.assetId).maybeSingle();
  if (error) throw error;
  if (!asset || asset.uploaded_by !== user.id) throw new ApiError(404, "Unknown upload.");
  if (asset.status !== "uploading" || !asset.upload_id) throw new ApiError(409, "This upload has already finished.");
  const count = Math.ceil(Number(asset.size_bytes) / PART_SIZE);
  const list = Array.isArray(b.parts) ? b.parts : [];

  if (b.action === "sign") {
    const nums = list.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= count).slice(0, 20);
    return json({ urls: Object.fromEntries(nums.map((n) => [n, presign(r2, "PUT", asset.original_key, 3600, { partNumber: String(n), uploadId: asset.upload_id })])) });
  }
  if (b.action === "abort") {
    await fetch(presign(r2, "DELETE", asset.original_key, 300, { uploadId: asset.upload_id }), { method: "DELETE" });
    await service.from("video_assets").delete().eq("id", asset.id);
    return json({ ok: true });
  }
  if (b.action === "complete") {
    const parts = (list as { n?: number; etag?: string }[]).filter((p) => Number.isInteger(p?.n) && /^"?[\w-]{8,80}"?$/.test(p?.etag ?? "")).sort((x, y) => x.n! - y.n!);
    if (parts.length !== count || parts.some((p, i) => p.n !== i + 1)) throw new ApiError(400, "Some parts of the video are missing. Please retry the upload.");
    const xml = `<CompleteMultipartUpload>${parts.map((p) => `<Part><PartNumber>${p.n}</PartNumber><ETag>${p.etag}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
    const res = await fetch(presign(r2, "POST", asset.original_key, 300, { uploadId: asset.upload_id }), { method: "POST", body: xml });
    const text = await res.text();
    // S3-compatible stores can answer 200 with an error inside the body.
    if (!res.ok || /<Error>/.test(text)) throw new Error(`R2 complete failed (${res.status}): ${text.slice(0, 200)}`);
    const head = await fetch(presign(r2, "HEAD", asset.original_key, 300), { method: "HEAD" });
    if (Number(head.headers.get("content-length")) !== Number(asset.size_bytes)) throw new ApiError(409, "The stored file does not match the original. Please upload it again.");
    const { error: upErr } = await service.from("video_assets").update({ status: "uploaded", upload_id: null }).eq("id", asset.id);
    if (upErr) throw upErr;
    return json({ ok: true, assetId: asset.id });
  }
  throw new ApiError(400, "Unknown action.");
});
