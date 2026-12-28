"use client";

import { useEffect, useMemo, useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { Hero } from "@/components/hero/hero";
import { DEFAULT_SLIDESHOW, normaliseBanner } from "@/lib/hero/types";
import { cn } from "@/lib/utils";

const DEVICES = [
  { key: "desktop", label: "Desktop", width: 1280, icon: Monitor },
  { key: "tablet", label: "Tablet", width: 820, icon: Tablet },
  { key: "mobile", label: "Mobile", width: 390, icon: Smartphone },
] as const;

/** Shows the banner exactly as the homepage will, updating while the admin types. */
export function HeroLivePreview({ value }: { value: Record<string, unknown> }) {
  const [device, setDevice] = useState<(typeof DEVICES)[number]["key"]>("desktop");
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [boxWidth, setBoxWidth] = useState(480);
  const [height, setHeight] = useState(720);
  const banner = useMemo(() => normaliseBanner({ ...value, id: "preview" }), [value]);
  // Remount only when the media itself changes, not on every keystroke.
  const mediaKey = JSON.stringify([banner.background_type, banner.media, banner.playback, banner.scene, device]);

  useEffect(() => {
    if (!box || !stage) return;
    const ro = new ResizeObserver(() => {
      setBoxWidth(box.clientWidth);
      setHeight(stage.offsetHeight);
    });
    ro.observe(box);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [box, stage]);

  const width = DEVICES.find((d) => d.key === device)!.width;
  const scale = Math.min(device === "mobile" ? 0.8 : 1, boxWidth / width);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Live preview</p>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Preview size">
          {DEVICES.map((d) => (
            <button key={d.key} type="button" aria-pressed={device === d.key} aria-label={d.label} title={d.label} onClick={() => setDevice(d.key)} className={cn("grid h-8 w-10 place-items-center rounded-lg", device === d.key ? "bg-surface text-accent shadow-sm" : "text-ink-soft hover:text-ink")}>
              <d.icon className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div ref={setBox} className="w-full">
        {/* Links and buttons in the preview must not navigate away from the editor. */}
        <div className="mx-auto overflow-hidden rounded-xl bg-slate-950" style={{ width: width * scale, height: height * scale }} onClickCapture={(e) => (e.target as HTMLElement).closest("a") && e.preventDefault()}>
          <div ref={setStage} style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <Hero key={mediaKey} banners={[banner]} slideshow={DEFAULT_SLIDESHOW} device={device === "mobile" ? "mobile" : "desktop"} />
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-ink-soft">Unsaved changes show here only. Use Preview to see the whole homepage with your draft.</p>
    </div>
  );
}
