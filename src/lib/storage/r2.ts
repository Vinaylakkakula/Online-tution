import { presign, type S3Target } from "./sigv4";

export { presign };

/** Private course bucket on Cloudflare R2, or null when it is not configured. SERVER ONLY. */
export function r2Config(): S3Target | null {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET: bucket, R2_ENDPOINT } = process.env;
  if (!accessKeyId || !secretAccessKey || !bucket || (!account && !R2_ENDPOINT)) return null;
  return { endpoint: R2_ENDPOINT || `https://${account}.r2.cloudflarestorage.com`, region: "auto", bucket, accessKeyId, secretAccessKey };
}

export const PART_SIZE = 16 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 5 * 1024 ** 3;
export const COURSE_VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/x-matroska": "mkv" };
