"use client";

const PARALLEL = 3;

async function api(body: Record<string, unknown>) {
  const res = await fetch("/api/media/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Upload failed.");
  return data;
}

function putPart(url: string, blob: Blob, onBytes: (n: number) => void, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); // fetch cannot report upload progress
    x.open("PUT", url);
    x.upload.onprogress = (e) => onBytes(e.loaded);
    x.onload = () => {
      const etag = x.getResponseHeader("ETag");
      if (x.status >= 200 && x.status < 300 && etag) resolve(etag);
      else reject(new Error(etag ? `Storage answered ${x.status}` : "Storage did not return a receipt. Check the bucket's CORS settings (ExposeHeaders: ETag)."));
    };
    x.onerror = () => reject(new Error("Connection lost"));
    x.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    signal.addEventListener("abort", () => x.abort(), { once: true });
    x.send(blob);
  });
}

/**
 * Uploads a large video in parts, three at a time. A dropped connection repeats only the
 * part that failed, waiting longer each time. Returns the video asset id.
 */
export async function uploadCourseVideo(file: File, onProgress: (percent: number) => void, signal: AbortSignal): Promise<string> {
  const type = file.type || (/\.mkv$/i.test(file.name) ? "video/x-matroska" : "");
  const { assetId, partSize, parts } = (await api({ action: "create", name: file.name, type, size: file.size })) as { assetId: string; partSize: number; parts: number };
  const sent = new Array<number>(parts).fill(0);
  const done: { n: number; etag: string }[] = [];
  let next = 1;
  const report = () => onProgress(Math.min(99, Math.round((sent.reduce((a, b) => a + b, 0) / file.size) * 100)));
  const lane = async () => {
    while (next <= parts) {
      const n = next++;
      const blob = file.slice((n - 1) * partSize, n * partSize);
      for (let attempt = 1; ; attempt++) {
        try {
          const { urls } = (await api({ action: "sign", assetId, parts: [n] })) as { urls: Record<string, string> };
          const etag = await putPart(urls[n], blob, (b) => { sent[n - 1] = Math.min(b, blob.size); report(); }, signal);
          sent[n - 1] = blob.size;
          done.push({ n, etag });
          break;
        } catch (e) {
          if (signal.aborted || attempt >= 6) throw e;
          sent[n - 1] = 0;
          await new Promise((r) => setTimeout(r, Math.min(30000, 1000 * 2 ** attempt)));
        }
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(PARALLEL, parts) }, lane));
    await api({ action: "complete", assetId, parts: done });
    onProgress(100);
    return assetId;
  } catch (e) {
    void api({ action: "abort", assetId }).catch(() => {});
    throw e;
  }
}
