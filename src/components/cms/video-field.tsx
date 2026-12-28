"use client";

import { useRef, useState } from "react";
import { Film, LoaderCircle, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Btn, Modal } from "@/components/portal/ui";
import { MediaLibrary, uploadSiteVideo, VIDEO_TYPES } from "./image-field";

/** Upload, preview, replace or remove one website background video. */
export function VideoField({ value, onChange, folder }: { value: string; onChange: (v: string) => void; folder: string }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadSiteVideo(file, folder));
      toast.success("Video uploaded. Save the draft to keep it.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="grid h-28 w-48 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        {busy ? (
          <LoaderCircle className="h-6 w-6 animate-spin text-ink-soft" />
        ) : value ? (
          <video key={value} src={value} controls muted playsInline preload="metadata" className="h-full w-full bg-slate-950 object-contain" />
        ) : (
          <Film className="h-7 w-7 text-slate-300" aria-hidden="true" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input ref={inputRef} type="file" accept={VIDEO_TYPES.join(",")} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Upload video" />
        <Btn size="sm" variant="secondary" onClick={() => inputRef.current?.click()} loading={busy}>
          <UploadCloud className="h-4 w-4" /> {value ? "Replace video" : "Upload video"}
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
      <Modal open={library} onClose={() => setLibrary(false)} title="Video library" wide>
        <MediaLibrary
          kind="video"
          onPick={(url) => {
            onChange(url);
            setLibrary(false);
          }}
        />
      </Modal>
    </div>
  );
}
