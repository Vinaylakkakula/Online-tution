"use client";

import { useState } from "react";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { MediaLibrary, uploadSiteImage } from "@/components/cms/image-field";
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
        await uploadSiteImage(f, "library");
        ok++;
      } catch (e) {
        toast.error(`${f.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setBusy(false);
    if (ok) toast.success(`${ok} image${ok === 1 ? "" : "s"} uploaded.`);
    setKey((k) => k + 1);
  }
  return (
    <div>
      <PageHeader
        title="Media library"
        description="Images uploaded for the website. Images are public once used on a published page. Maximum 5 MB each."
        actions={
          <label>
            <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="sr-only" onChange={(e) => onFiles(e.target.files)} />
            <span className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2453d6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1a3da3]">
              <UploadCloud className="h-4 w-4" /> {busy ? "Uploading..." : "Upload images"}
            </span>
          </label>
        }
      />
      <Panel>
        <MediaLibrary key={key} onPick={(url) => { void navigator.clipboard?.writeText(url).then(() => toast.success("Image address copied.")); }} />
        <p className="mt-4 text-xs text-ink-soft">Tip: click an image to copy its address. To use an image on a page, open the page editor and choose &quot;Choose from library&quot;.</p>
      </Panel>
    </div>
  );
}
