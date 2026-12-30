"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { heroSources, withBuiltInScene, type HeroBanner, type HeroSlideshow } from "@/lib/hero/types";
import { BookScene } from "./book-scene";

const MOBILE = "(max-width: 767px)";
/** The 3D school kids film has an upright version that also suits tablets held upright. */
const UPRIGHT = "(max-width: 767px), (max-width: 1100px) and (orientation: portrait)";
const REDUCED = "(prefers-reduced-motion: reduce)";
/** A colour the admin left at its starting value follows the visitor's colour theme; one they chose stays as chosen. */
const themed = (value: string, original: string, token: string) => (value.toLowerCase() === original ? `var(${token}, ${original})` : value);

/** Media query as state. `null` on the server and first paint, so nothing is downloaded by guesswork. */
function useMedia(query: string): boolean | null {
  const subscribe = useCallback(
    (cb: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    [query]
  );
  return useSyncExternalStore<boolean | null>(subscribe, () => window.matchMedia(query).matches, () => null);
}

const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection?.saveData) || /2g/.test((navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType ?? "");

/** Downloads a banner's still picture ahead of time. Resolves when it can be shown, or cannot be loaded. */
const pictures = new Map<string, Promise<void>>();
function pictureReady(src: string) {
  let ready = pictures.get(src);
  if (!ready) {
    const img = new Image();
    img.src = src;
    ready = img.decode().catch(() => void pictures.delete(src));
    pictures.set(src, ready);
  }
  return ready;
}

type VideoState = "loading" | "playing" | "blocked" | "failed";

function HeroVideo({ banner, mobile, playing, onState }: { banner: HeroBanner; mobile: boolean; playing: boolean; onState: (s: VideoState) => void }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const { videos, poster } = heroSources(banner, mobile);
  const { autoplay, loop, muted, speed, showControls } = banner.playback;
  const key = videos.map((v) => v.src).join("|");

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.playbackRate = speed;
    v.defaultPlaybackRate = speed;
  }, [speed, key]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (!playing) {
      v.pause();
      return;
    }
    // React does not reliably set the attribute browsers check before allowing autoplay.
    v.muted = muted;
    const p = v.play();
    p?.catch((e: DOMException) => {
      if (e.name === "AbortError") return;
      onState(e.name === "NotAllowedError" ? "blocked" : "failed");
    });
  }, [playing, muted, key, onState]);

  // A stalled download falls back to the picture instead of leaving a frozen frame.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (ref.current && ref.current.readyState < 2) onState("loading");
    }, 8000);
    return () => clearTimeout(timer);
  }, [key, onState]);

  return (
    <video
      key={key}
      ref={ref}
      className="hero-media"
      poster={poster}
      muted={muted}
      loop={loop}
      autoPlay={autoplay && playing}
      controls={showControls}
      playsInline
      disablePictureInPicture
      preload={autoplay ? "auto" : "metadata"}
      tabIndex={showControls ? 0 : -1}
      aria-hidden={showControls ? undefined : true}
      onPlaying={() => onState("playing")}
      onError={() => onState("failed")}
    >
      {videos.map((s, i) => (
        <source key={s.src} src={s.src} type={s.type} onError={i === videos.length - 1 ? () => onState("failed") : undefined} />
      ))}
    </video>
  );
}

function Background({ banner, mobile, phoneQuery, reduced, playing, onVideoState }: { banner: HeroBanner; mobile: boolean | null; phoneQuery: string; reduced: boolean; playing: boolean; onVideoState: (s: VideoState) => void }) {
  const [video, setVideo] = useState<VideoState>("loading");
  const [scene, setScene] = useState<"loading" | "ready" | "failed">("loading");
  const report = useCallback(
    (s: VideoState) => {
      setVideo(s);
      onVideoState(s);
    },
    [onVideoState]
  );
  const type = banner.background_type;
  const wantVideo = type === "video" && mobile !== null && !reduced && heroSources(banner, mobile).videos.length > 0 && !saveData();
  const wantScene = (type === "scene3d" || banner.scene.bookEnabled) && mobile !== null && scene !== "failed";
  const desktop = heroSources(banner, false).image;
  const phone = heroSources(banner, true).image;
  const s = banner.scene;

  // The full scene sits under the overlay like a video; a book over another background sits on top of it.
  const book = wantScene && (
        <div className={type === "scene3d" ? "hero-scene-full" : "hero-scene-overlay"} data-visible={scene === "ready"} data-fade="">
          <BookScene
            className="hero-canvas"
            mode={type === "scene3d" ? "scene" : "overlay"}
            objects={s.floatingObjects}
            particles={s.particles}
            quality={s.quality}
            still={reduced}
            paused={!playing}
            onReady={() => setScene("ready")}
            onFail={() => setScene("failed")}
          />
        </div>
      );

  return (
    <>
      {type === "gradient" ? (
        <div className="hero-fill" style={{ background: `linear-gradient(${s.gradientAngle}deg, ${themed(s.gradientFrom, "#1a0f08", "--hero-from")}, ${themed(s.gradientVia, "#4a2c17", "--hero-via")} 52%, ${themed(s.gradientTo, "#8a5a24", "--hero-to")})` }} />
      ) : (
        // Always present underneath: covers loading, slow networks, blocked autoplay, errors and reduced motion.
        <picture>
          {mobile === null && <source media={phoneQuery} srcSet={phone} />}
          <img src={mobile ? phone : desktop} alt={banner.media.imageAlt} className="hero-media" fetchPriority="high" decoding="async" />
        </picture>
      )}
      {wantVideo && video !== "failed" && (
        <div className="hero-fill" data-visible={video === "playing" || banner.playback.showControls} data-fade="">
          <HeroVideo banner={banner} mobile={mobile} playing={playing} onState={report} />
        </div>
      )}
      {type === "scene3d" && book}
      <div className="hero-overlay" />
      {banner.overlay.gradientDirection !== "none" && <div className="hero-gradient" />}
      {banner.overlay.vignette && <div className="hero-vignette" />}
      {type !== "scene3d" && book}
    </>
  );
}

function Copy({ banner, first }: { banner: HeroBanner; first: boolean }) {
  const { content: c, text_style: t } = banner;
  const Heading = first ? "h1" : "h2";
  const words = c.heading.split(/\s+/).filter(Boolean);
  return (
    <div className="hero-copy" data-align={t.align} data-anim={t.animation} data-shadow={banner.overlay.textShadow}>
      {c.eyebrow && <p className="hero-eyebrow">{c.eyebrow}</p>}
      {(c.heading || c.highlight) && (
        <Heading className="hero-heading" data-size={t.headingSize} style={{ fontWeight: Number(t.headingWeight), lineHeight: t.lineHeight }}>
          {t.animation === "words"
            ? words.map((w, i) => (
                <span key={i} className="hero-word" style={{ animationDelay: `${0.15 + i * 0.09}s` }}>
                  {w}{" "}
                </span>
              ))
            : `${c.heading} `}
          {c.highlight && <span className="hero-gold">{c.highlight}</span>}
        </Heading>
      )}
      {c.subtitle && <p className="hero-subtitle" data-size={t.subtitleSize}>{c.subtitle}</p>}
      {c.description && <p className="hero-description">{c.description}</p>}
      <div className="hero-actions" data-style={t.buttonStyle} style={{ gap: t.buttonSpacing }}>
        {c.primaryCta.label && c.primaryCta.href && (
          <Link href={c.primaryCta.href} className="hero-primary">
            {c.primaryCta.label} <ArrowRight aria-hidden="true" />
          </Link>
        )}
        {c.secondaryCta.label && c.secondaryCta.href && (
          <Link href={c.secondaryCta.href} className="hero-secondary">
            {c.secondaryCta.label}
          </Link>
        )}
      </div>
    </div>
  );
}

const DIRECTION = { right: "to right", left: "to left", bottom: "to bottom", top: "to top", none: "to right" } as const;

/**
 * Homepage hero. Shows one banner, or a slideshow when several are active.
 * `device` forces the phone or desktop assets (used by the admin live preview).
 */
export function Hero({ banners: saved, slideshow, device }: { banners: HeroBanner[]; slideshow: HeroSlideshow; device?: "desktop" | "mobile" }) {
  const banners = useMemo(() => saved.map(withBuiltInScene), [saved]);
  const reduced = useMedia(REDUCED) ?? false;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [videoState, setVideoState] = useState<VideoState>("loading");
  const count = banners.length;
  const current = banners[Math.min(index, count - 1)];
  const kids = saved[Math.min(index, count - 1)]?.background_type === "kids3d";
  const phoneQuery = kids ? UPRIGHT : MOBILE;
  const mediaMobile = useMedia(phoneQuery);
  const mobile = device ? device === "mobile" : mediaMobile;
  const [userStarted, setUserStarted] = useState(false);
  const go = useCallback(
    (i: number) => {
      setIndex((i + count) % count);
      setVideoState("loading");
      setUserStarted(false);
    },
    [count]
  );

  // The pictures of the slides on both sides are fetched while this one shows, so a change never lands on an empty slide.
  const pictureOf = useCallback(
    (i: number) => {
      const b = banners[(i + count) % count];
      return b && b.background_type !== "gradient" && mobile !== null ? heroSources(b, mobile).image : null;
    },
    [banners, count, mobile]
  );
  useEffect(() => {
    if (count < 2 || mobile === null) return;
    for (const src of [pictureOf(index + 1), pictureOf(index - 1)]) if (src) void pictureReady(src);
  }, [index, count, mobile, pictureOf]);

  useEffect(() => {
    if (count < 2 || paused || reduced) return;
    let live = true;
    const t = setTimeout(async () => {
      const src = pictureOf(index + 1);
      // On a slow connection this slide stays a little longer instead of changing to nothing.
      if (src) await Promise.race([pictureReady(src), new Promise((r) => setTimeout(r, 15000))]);
      if (live) go(index + 1);
    }, Math.max(3, slideshow.intervalSeconds) * 1000);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [index, count, paused, reduced, go, slideshow.intervalSeconds, pictureOf]);

  if (!current) return null;
  const { layout: l, overlay: o } = current;
  const wantsMotion = current.background_type === "video" || current.background_type === "scene3d" || current.scene.bookEnabled || count > 1;
  // With autoplay off, or when the browser blocked it, the visitor starts the video.
  const needsStart = current.background_type === "video" && (videoState === "blocked" || !current.playback.autoplay);
  const playing = !paused && (!needsStart || userStarted);

  return (
    <section
      className="hero-banner"
      data-hero=""
      data-width={l.width}
      data-height={l.height}
      data-device={device}
      data-kids={kids ? (mobile ? "above" : "beside") : undefined}
      aria-roledescription={count > 1 ? "carousel" : undefined}
      aria-label={count > 1 ? "Highlights" : undefined}
      style={
        {
          "--fx": `${mobile ? l.mobileFocalX : l.focalX}%`,
          "--fy": `${mobile ? l.mobileFocalY : l.focalY}%`,
          "--zoom": l.zoom,
          "--ov": themed(o.color, "#24150c", "--hero-overlay"),
          "--ov-a": `${o.opacity}%`,
          "--gr-a": `${o.gradientIntensity}%`,
          "--gr-b": `${Math.round(o.gradientIntensity * 0.55)}%`,
          "--gr-dir": DIRECTION[o.gradientDirection],
        } as React.CSSProperties
      }
    >
      <div key={current.id} className="hero-slide" data-transition={count > 1 ? slideshow.transition : "none"}>
        <Background banner={current} mobile={mobile} phoneQuery={phoneQuery} reduced={reduced} playing={playing} onVideoState={setVideoState} />
        <div className="hero-inner">
          <Copy banner={current} first={index === 0} />
        </div>
      </div>

      {(count > 1 || (wantsMotion && !reduced)) && (
        <div className="hero-controls">
          {count > 1 && (
            <>
              <button type="button" onClick={() => go(index - 1)} aria-label="Previous banner"><ChevronLeft aria-hidden="true" /></button>
              <ul>
                {banners.map((b, i) => (
                  <li key={b.id}>
                    <button type="button" className="hero-dot" aria-label={`Show banner ${i + 1} of ${count}`} aria-current={i === index} onClick={() => go(i)} />
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => go(index + 1)} aria-label="Next banner"><ChevronRight aria-hidden="true" /></button>
            </>
          )}
          {wantsMotion && !reduced && !current.playback.showControls && (
            <button
              type="button"
              onClick={() => {
                if (needsStart && !userStarted) setUserStarted(true);
                else setPaused((p) => !p);
              }}
              aria-label={playing ? "Pause background motion" : "Play background motion"}
            >
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
