import { createHash, createHmac } from "node:crypto";

// Minimal AWS Signature V4 URL signer (query auth, unsigned payload), as used by Cloudflare R2.
// Shared by the website and the video worker. Checked against AWS's published example in scripts/server-tests.
export type S3Target = { endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string };

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const mac = (k: string | Buffer, s: string) => createHmac("sha256", k).update(s, "utf8").digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

/** A URL that allows exactly one method on one object until it expires. */
export function presign(t: S3Target, method: string, key: string, expiresSeconds: number, query: Record<string, string> = {}, now = new Date()): string {
  const url = new URL(t.endpoint);
  const path = `${url.pathname.replace(/\/$/, "")}${t.bucket ? `/${enc(t.bucket)}` : ""}/${key.split("/").map(enc).join("/")}`;
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${stamp.slice(0, 8)}/${t.region}/s3/aws4_request`;
  const params: Record<string, string> = {
    ...query,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${t.accessKeyId}/${scope}`,
    "X-Amz-Date": stamp,
    "X-Amz-Expires": String(expiresSeconds),
    "X-Amz-SignedHeaders": "host",
  };
  const qs = Object.entries(params)
    .map(([k, v]) => [enc(k), enc(v)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonical = [method, path, qs, `host:${url.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const signingKey = mac(mac(mac(mac(`AWS4${t.secretAccessKey}`, stamp.slice(0, 8)), t.region), "s3"), "aws4_request");
  const signature = mac(signingKey, ["AWS4-HMAC-SHA256", stamp, scope, sha(canonical)].join("\n")).toString("hex");
  return `${url.protocol}//${url.host}${path}?${qs}&X-Amz-Signature=${signature}`;
}
