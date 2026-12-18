"use client";

import { useEffect, useState } from "react";
import { ExternalLink, LoaderCircle, Video } from "lucide-react";
import { fileUrl, getVideoEmbedUrl, isDirectVideoUrl } from "./data";

export function VideoPlayer({
  storagePath,
  videoUrl,
  title,
  initialSeconds = 0,
  onProgress,
  onComplete,
}: {
  storagePath?: string | null;
  videoUrl?: string | null;
  title: string;
  initialSeconds?: number;
  onProgress?: (seconds: number) => void;
  onComplete?: () => void;
}) {
  const [resolved, setResolved] = useState<{ path: string; url: string | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!storagePath) return;
    let active = true;
    fileUrl(storagePath)
      .then((u) => {
        if (active) setResolved({ path: storagePath, url: u, error: null });
      })
      .catch((e) => {
        if (active) setResolved({ path: storagePath, url: null, error: e instanceof Error ? e.message : "Could not load video." });
      });
    return () => {
      active = false;
    };
  }, [storagePath]);

  const loading = Boolean(storagePath) && resolved?.path !== storagePath;
  const error = storagePath && resolved?.path === storagePath ? resolved.error : null;
  const signedUrl = storagePath && resolved?.path === storagePath ? resolved.url : null;

  const directSrc = signedUrl || (videoUrl && isDirectVideoUrl(videoUrl) ? videoUrl : null);
  const embedSrc = !directSrc && videoUrl ? getVideoEmbedUrl(videoUrl) : null;

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950 shadow-sm">
      {loading ? (
        <div className="flex h-full items-center justify-center text-white/80">
          <LoaderCircle className="h-6 w-6 animate-spin" />
        </div>
      ) : error ? (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-red-300">
          <Video className="h-8 w-8 opacity-70" />
          <p>{error}</p>
        </div>
      ) : directSrc ? (
        <video
          key={directSrc}
          src={directSrc}
          controls
          playsInline
          className="h-full w-full"
          onLoadedMetadata={(e) => {
            if (initialSeconds > 5 && e.currentTarget.duration > initialSeconds) {
              e.currentTarget.currentTime = initialSeconds;
            }
          }}
          onTimeUpdate={(e) => {
            if (onProgress) onProgress(Math.floor(e.currentTarget.currentTime));
          }}
          onEnded={() => onComplete?.()}
        />
      ) : embedSrc ? (
        <iframe
          key={embedSrc}
          src={embedSrc}
          title={title}
          className="h-full w-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : videoUrl ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
          <Video className="h-10 w-10 text-white/60" />
          <p className="text-sm text-white/80">Open this video lecture in a new tab:</p>
          <a
            href={videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2453d6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a3da3]"
          >
            <ExternalLink className="h-4 w-4" /> Open lecture video
          </a>
        </div>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-white/60">
          <Video className="h-10 w-10" />
          <p className="text-sm">No video attached yet.</p>
        </div>
      )}
    </div>
  );
}
