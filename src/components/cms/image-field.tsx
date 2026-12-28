"use client";

import { useRef, useState } from "react";
import { ImageIcon, LoaderCircle, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Btn, Modal, Loading, ErrorNote, Empty } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { shrinkImage, WEBSITE_IMAGE_SIDE } from "@/lib/media/shrink-image";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ORIGINAL_BYTES = 25 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"];

type Media = { id: string; public_url: string; path: string; alt_text: string | null; created_at: string; size_bytes: number | null };

/** Upload one image to the public "site-media" bucket and record it in the media library. */
export async function uploadSiteImage(file: File, folder: string): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Please choose a PNG, JPG, WebP, GIF or AVIF image.");
  if (file.size > MAX_ORIGINAL_BYTES) throw new Error("Please choose an image of 25 MB or less.");
  const small = await shrinkImage(file, WEBSITE_IMAGE_SIDE);
  if (small.size > MAX_BYTES) throw new Error("This image is still over 5 MB after compression. Please choose a smaller one.");
  return uploadSiteFile(small, folder);
}

const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/webm"];

/** Upload a website background video (hero banners). */
export async function uploadSiteVideo(file: File, folder: string): Promise<string> {
  if (!VIDEO_TYPES.includes(file.type)) throw new Error("Please choose an MP4 or WebM video.");
  if (file.size > MAX_VIDEO_BYTES) throw new Error(`This video is ${Math.round(file.size / 1048576)} MB. Background videos must be 20 MB or smaller, and under 5 MB loads best.`);
  return uploadSiteFile(file, folder);
}

async function uploadSiteFile(file: File, folder: string): Promise<string> {
  const supabase = createClient();
  const ext = (file.name.split(".").pop() || "img").toLowerCase().replace(/[^a-z0-9]/g, "");
  const base = file.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "image";
  const path = `${folder}/${Date.now()}-${base}.${ext}`;
  const { error: upErr } = await supabase.storage.from("site-media").upload(path, file, { cacheControl: "31536000", upsert: false, contentType: file.type });
  if (upErr) throw new Error(`Upload failed: ${upErr.message}`);
  const { data } = supabase.storage.from("site-media").getPublicUrl(path);
  const { data: auth } = await supabase.auth.getUser();
  const { error: dbErr } = await supabase.from("media_assets").insert({ bucket: "site-media", path, public_url: data.publicUrl, mime_type: file.type, size_bytes: file.size, uploaded_by: auth.user?.id });
  if (dbErr) throw new Error(`The file was uploaded but could not be added to the media library: ${dbErr.message}`);
  return data.publicUrl;
}

export function MediaLibrary({ onPick, kind = "image" }: { onPick?: (url: string) => void; kind?: "image" | "video" }) {
  const { data, error, loading, reload } = useData<Media[]>(async () => must(await createClient().from("media_assets").select("id,public_url,path,alt_text,created_at,size_bytes,mime_type").ilike("mime_type", `${kind}/%`).order("created_at", { ascending: false }).limit(120)), [kind]);
  if (loading) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data?.length) return <Empty title={`No ${kind}s uploaded yet`} text={`Upload from any ${kind} field.`} />;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {data.map((m) => (
        <li key={m.id}>
          <button type="button" onClick={() => onPick?.(m.public_url)} disabled={!onPick} className="group block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left hover:border-accent disabled:cursor-default">
            {kind === "video" ? (
              <video src={m.public_url} muted playsInline preload="metadata" className="aspect-[4/3] w-full bg-slate-950 object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.public_url} alt={m.alt_text ?? ""} loading="lazy" className="aspect-[4/3] w-full object-cover" />
            )}
            <span className="block truncate px-2 py-1.5 text-[11px] text-ink-soft">{m.path.split("/").pop()}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ImageField({ value, onChange, folder }: { value: string; onChange: (v: string) => void; folder: string }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadSiteImage(file, folder);
      onChange(url);
      toast.success("Image uploaded. Save the draft to keep it.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="grid h-24 w-36 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        {busy ? (
          <LoaderCircle className="h-6 w-6 animate-spin text-ink-soft" />
        ) : value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Selected" className="h-full w-full object-cover" />
        ) : (
          <ImageIcon className="h-7 w-7 text-slate-300" aria-hidden="true" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input ref={inputRef} type="file" accept={TYPES.join(",")} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Upload image" />
        <Btn size="sm" variant="secondary" onClick={() => inputRef.current?.click()} loading={busy}>
          <UploadCloud className="h-4 w-4" /> Upload image
        </Btn>
        <Btn size="sm" variant="ghost" onClick={() => setLibrary(true)}>
          Choose from library
        </Btn>
        {value && (
          <Btn size="sm" variant="ghost" onClick={() => onChange("")} className="text-red-600">
            <Trash2 className="h-4 w-4" /> Remove
          </Btn>
        )}
      </div>
      <Modal open={library} onClose={() => setLibrary(false)} title="Media library" wide>
        <MediaLibrary
          onPick={(url) => {
            onChange(url);
            setLibrary(false);
          }}
        />
      </Modal>
    </div>
  );
}
