"use client";

import { useState } from "react";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { MediaLibrary, uploadSiteImage, uploadSiteVideo } from "@/components/cms/image-field";
import { PageHeader, Panel } from "@/components/portal/ui";

export default function MediaPage() {
  const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false);
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let ok = 0;
    for (const f of Array.from(files)) {
      try {
        await (f.type.startsWith("video/") ? uploadSiteVideo(f, "library") : uploadSiteImage(f, "library"));
        ok++;
      } catch (e) {
        toast.error(`${f.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setBusy(false);
    if (ok) toast.success(`${ok} file${ok === 1 ? "" : "s"} uploaded.`);
    setKey((k) => k + 1);
  }
  return (
    <div>
      <PageHeader
        title="Media library"
        description="Images and background videos for the website. These files are public. Images are made smaller automatically (originals up to 25 MB). Videos up to 20 MB."
        actions={
          <label>
            <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm" className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            <span className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">
              <UploadCloud className="h-4 w-4" /> {busy ? "Uploading..." : "Upload files"}
            </span>
          </label>
        }
      />
      <Panel title="Videos" className="mb-6">
        <MediaLibrary key={`v${key}`} kind="video" onPick={(url) => { void navigator.clipboard?.writeText(url).then(() => toast.success("Video address copied.")); }} />
      </Panel>
      <Panel title="Images">
        <MediaLibrary key={key} onPick={(url) => { void navigator.clipboard?.writeText(url).then(() => toast.success("Image address copied.")); }} />
        <p className="mt-4 text-xs text-ink-soft">Tip: click an image to copy its address. To use an image on a page, open the page editor and choose &quot;Choose from library&quot;.</p>
      </Panel>
    </div>
  );
}
