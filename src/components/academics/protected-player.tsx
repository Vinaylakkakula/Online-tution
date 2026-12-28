"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Video } from "lucide-react";
import { Btn } from "@/components/portal/ui";

type Grant = { session: string; hls: string; mp4: string; watermark: string };

function deviceId() {
  try {
    const saved = localStorage.getItem("device");
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem("device", id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/**
 * Plays a private course video. The server grants access per viewer and per session; a heartbeat
 * every 30 seconds keeps it alive and stops playback when the subscription ends.
 * The drifting watermark discourages sharing. It cannot prevent screen recording; nothing in a browser can.
 */
export function ProtectedPlayer({ lessonId, title, initialSeconds, onProgress, onComplete }: { lessonId: string; title: string; initialSeconds: number; onProgress?: (s: number) => void; onComplete?: () => void }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const position = useRef(initialSeconds);
  const session = useRef<string | null>(null);
  const retries = useRef(0);
  const [grant, setGrant] = useState<Grant | null>(null);
  const [useMp4, setUseMp4] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [spot, setSpot] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/playback/${lessonId}?d=${deviceId()}${session.current ? `&s=${session.current}` : ""}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "This video could not be opened.");
      session.current = data.session;
      // Built-in HLS adapts to the connection. Other browsers get the single MP4.
      setUseMp4((v) => v || !document.createElement("video").canPlayType("application/vnd.apple.mpegurl"));
      setGrant(data);
    } catch (e) {
      setGrant(null);
      setError(e instanceof Error ? e.message : "This video could not be opened.");
    }
  }, [lessonId]);

  useEffect(() => {
    session.current = null;
    void load();
  }, [load]);

  useEffect(() => {
    if (!grant) return;
    const beat = setInterval(async () => {
      if (ref.current?.paused) return;
      const res = await fetch(`/api/playback/${lessonId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ s: session.current, d: deviceId() }) }).catch(() => null);
      if (!res || res.status >= 500) return; // a network blip must not interrupt a lesson
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        ref.current?.pause();
        setGrant(null);
        setError(data.error || "Playback has stopped.");
      } else session.current = data.session;
    }, 30000);
    const drift = setInterval(() => setSpot((s) => (s + 1) % 5), 12000);
    return () => {
      clearInterval(beat);
      clearInterval(drift);
    };
  }, [grant, lessonId]);

  function onMediaError() {
    if (!useMp4) return setUseMp4(true); // HLS failed: try the plain file
    if (retries.current++ < 3) void load(); // the address expired: ask for a new one and carry on
    else setError("The video stopped loading. Check your connection and try again.");
  }

  const SPOTS = ["left-[6%] top-[12%]", "right-[8%] top-[20%]", "left-[34%] top-[46%]", "right-[10%] bottom-[24%]", "left-[8%] bottom-[28%]"];
  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950">
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/85" role="alert">
            <Video className="h-8 w-8 opacity-70" aria-hidden="true" />
            <p className="max-w-sm">{error}</p>
            <Btn size="sm" variant="secondary" onClick={() => { retries.current = 0; void load(); }}>Try again</Btn>
          </div>
        ) : !grant ? (
          <div className="grid h-full place-items-center text-white/80"><LoaderCircle className="h-6 w-6 animate-spin" aria-label="Loading video" /></div>
        ) : (
          <>
            <video
              key={useMp4 ? grant.mp4 : grant.hls}
              ref={ref}
              src={useMp4 ? grant.mp4 : grant.hls}
              controls
              controlsList="nodownload"
              disablePictureInPicture
              playsInline
              title={title}
              className="h-full w-full"
              onContextMenu={(e) => e.preventDefault()}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                v.playbackRate = speed;
                if (position.current > 5 && position.current < v.duration - 5) v.currentTime = position.current;
              }}
              onPlaying={() => { retries.current = 0; }}
              onTimeUpdate={(e) => {
                const t = Math.floor(e.currentTarget.currentTime);
                if (t > 0) position.current = t;
                onProgress?.(t);
              }}
              onEnded={() => onComplete?.()}
              onError={onMediaError}
            />
            <span className={`pointer-events-none absolute select-none text-xs font-medium text-white/35 ${SPOTS[spot]}`} aria-hidden="true">{grant.watermark}</span>
          </>
        )}
      </div>
      {grant && !error && (
        <div className="mt-2 flex items-center justify-end gap-1 text-xs" role="group" aria-label="Playback speed">
          {[0.75, 1, 1.25, 1.5, 2].map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => { setSpeed(s); if (ref.current) ref.current.playbackRate = s; }} className={`rounded-lg px-2.5 py-1.5 font-semibold ${speed === s ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-slate-100"}`}>{s}x</button>
          ))}
        </div>
      )}
    </div>
  );
}
