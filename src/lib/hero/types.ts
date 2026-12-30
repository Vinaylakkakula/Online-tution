// Homepage hero ("banner") model. Each banner is one row of public.homepage_banners;
// the grouped settings are JSON columns. Everything is optional in the database:
// `normaliseBanner` fills gaps with the defaults, clamps numbers and drops unsafe values,
// so an old or half-edited row can never break the public homepage.
import type { CmsLink } from "@/lib/cms/types";
import { isSafeHref, isSafeImageUrl } from "@/lib/cms/validate";

export type BackgroundType = "video" | "image" | "scene3d" | "kids3d" | "gradient";
export type HeroTransition = "fade" | "slide" | "zoom";

export type BannerMedia = {
  desktopVideoUrl: string;
  desktopVideoWebmUrl: string;
  mobileVideoUrl: string;
  posterUrl: string;
  desktopImageUrl: string;
  mobileImageUrl: string;
  imageAlt: string;
};
export type BannerPlayback = { autoplay: boolean; loop: boolean; muted: boolean; speed: number; showControls: boolean };
export type BannerLayout = {
  width: "screen" | "wide";
  height: "full" | "tall" | "medium";
  focalX: number;
  focalY: number;
  mobileFocalX: number;
  mobileFocalY: number;
  zoom: number;
};
export type BannerOverlay = {
  color: string;
  opacity: number;
  gradientDirection: "right" | "left" | "bottom" | "top" | "none";
  gradientIntensity: number;
  vignette: boolean;
  textShadow: boolean;
};
export type BannerContent = {
  eyebrow: string;
  heading: string;
  highlight: string;
  subtitle: string;
  description: string;
  primaryCta: CmsLink;
  secondaryCta: CmsLink;
};
export type BannerText = {
  align: "left" | "center" | "right";
  headingSize: "small" | "medium" | "large";
  headingWeight: "500" | "600" | "700";
  lineHeight: number;
  subtitleSize: "small" | "medium" | "large";
  animation: "none" | "fade" | "rise" | "words";
  buttonStyle: "rounded" | "pill" | "square";
  buttonSpacing: number;
};
export type BannerScene = {
  bookEnabled: boolean;
  floatingObjects: boolean;
  particles: boolean;
  quality: "auto" | "low" | "high";
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
  gradientAngle: number;
};

export type HeroBanner = {
  id: string;
  name: string;
  background_type: BackgroundType;
  is_enabled: boolean;
  starts_on: string | null;
  ends_on: string | null;
  sort_order: number;
  media: BannerMedia;
  playback: BannerPlayback;
  layout: BannerLayout;
  overlay: BannerOverlay;
  content: BannerContent;
  text_style: BannerText;
  scene: BannerScene;
};
export type HeroSlideshow = { intervalSeconds: number; transition: HeroTransition };

export const DEFAULT_BANNER: HeroBanner = {
  id: "default",
  name: "Default cinematic banner",
  background_type: "video",
  is_enabled: true,
  starts_on: null,
  ends_on: null,
  sort_order: 0,
  media: {
    desktopVideoUrl: "/hero/book-desktop.mp4",
    desktopVideoWebmUrl: "/hero/book-desktop.webm",
    mobileVideoUrl: "/hero/book-mobile.mp4",
    posterUrl: "",
    desktopImageUrl: "/hero/book-desktop.webp",
    mobileImageUrl: "/hero/book-mobile.webp",
    imageAlt: "",
  },
  playback: { autoplay: true, loop: true, muted: true, speed: 1, showControls: false },
  layout: { width: "screen", height: "full", focalX: 60, focalY: 60, mobileFocalX: 50, mobileFocalY: 100, zoom: 1 },
  overlay: { color: "#24150c", opacity: 38, gradientDirection: "right", gradientIntensity: 78, vignette: true, textShadow: true },
  content: {
    eyebrow: "",
    heading: "Learning that opens",
    highlight: "every door",
    subtitle: "",
    description: "",
    primaryCta: { label: "Explore courses", href: "/courses" },
    secondaryCta: { label: "Talk to us", href: "/contact" },
  },
  text_style: { align: "left", headingSize: "large", headingWeight: "600", lineHeight: 1.06, subtitleSize: "medium", animation: "rise", buttonStyle: "rounded", buttonSpacing: 14 },
  scene: { bookEnabled: false, floatingObjects: true, particles: true, quality: "auto", gradientFrom: "#1a0f08", gradientVia: "#4a2c17", gradientTo: "#8a5a24", gradientAngle: 125 },
};

export const DEFAULT_SLIDESHOW: HeroSlideshow = { intervalSeconds: 9, transition: "fade" };

const HEX = /^#[0-9a-f]{6}$/i;
export const isSafeVideoUrl = (v: string) => !v || ((/^https:\/\/[^\s"'<>]+$/i.test(v) || (v.startsWith("/") && !v.startsWith("//"))) && !/^javascript:/i.test(v));

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const text = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const pick = <T extends string>(v: unknown, options: readonly T[], d: T): T => (options.includes(v as T) ? (v as T) : d);
const colour = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v : d);
const video = (v: unknown) => (typeof v === "string" && isSafeVideoUrl(v) ? v : "");
const image = (v: unknown) => (typeof v === "string" && isSafeImageUrl(v) ? v : "");
const link = (v: unknown): CmsLink => {
  const o = obj(v);
  const href = text(o.href, "");
  return { label: text(o.label, ""), href: isSafeHref(href) ? href : "" };
};

export function normaliseBanner(row: unknown): HeroBanner {
  const r = obj(row);
  const d = DEFAULT_BANNER;
  const m = obj(r.media);
  const p = obj(r.playback);
  const l = obj(r.layout);
  const o = obj(r.overlay);
  const c = obj(r.content);
  const t = obj(r.text_style);
  const s = obj(r.scene);
  return {
    id: text(r.id, "new"),
    name: text(r.name, ""),
    background_type: pick(r.background_type, ["video", "image", "scene3d", "kids3d", "gradient"] as const, d.background_type),
    is_enabled: bool(r.is_enabled, true),
    starts_on: typeof r.starts_on === "string" ? r.starts_on.slice(0, 10) : null,
    ends_on: typeof r.ends_on === "string" ? r.ends_on.slice(0, 10) : null,
    sort_order: num(r.sort_order, 0, -1e6, 1e6),
    media: {
      desktopVideoUrl: video(m.desktopVideoUrl),
      desktopVideoWebmUrl: video(m.desktopVideoWebmUrl),
      mobileVideoUrl: video(m.mobileVideoUrl),
      posterUrl: image(m.posterUrl),
      desktopImageUrl: image(m.desktopImageUrl),
      mobileImageUrl: image(m.mobileImageUrl),
      imageAlt: text(m.imageAlt, ""),
    },
    playback: {
      autoplay: bool(p.autoplay, true),
      loop: bool(p.loop, true),
      muted: bool(p.muted, true),
      speed: num(p.speed, 1, 0.25, 2),
      showControls: bool(p.showControls, false),
    },
    layout: {
      width: pick(l.width, ["screen", "wide"] as const, d.layout.width),
      height: pick(l.height, ["full", "tall", "medium"] as const, d.layout.height),
      focalX: num(l.focalX, d.layout.focalX, 0, 100),
      focalY: num(l.focalY, d.layout.focalY, 0, 100),
      mobileFocalX: num(l.mobileFocalX, d.layout.mobileFocalX, 0, 100),
      mobileFocalY: num(l.mobileFocalY, d.layout.mobileFocalY, 0, 100),
      zoom: num(l.zoom, 1, 1, 2),
    },
    overlay: {
      color: colour(o.color, d.overlay.color),
      opacity: num(o.opacity, d.overlay.opacity, 0, 95),
      gradientDirection: pick(o.gradientDirection, ["right", "left", "bottom", "top", "none"] as const, d.overlay.gradientDirection),
      gradientIntensity: num(o.gradientIntensity, d.overlay.gradientIntensity, 0, 100),
      vignette: bool(o.vignette, true),
      textShadow: bool(o.textShadow, true),
    },
    content: {
      eyebrow: text(c.eyebrow, ""),
      heading: text(c.heading, ""),
      highlight: text(c.highlight, ""),
      subtitle: text(c.subtitle, ""),
      description: text(c.description, ""),
      primaryCta: link(c.primaryCta),
      secondaryCta: link(c.secondaryCta),
    },
    text_style: {
      align: pick(t.align, ["left", "center", "right"] as const, "left"),
      headingSize: pick(t.headingSize, ["small", "medium", "large"] as const, "large"),
      headingWeight: pick(t.headingWeight, ["500", "600", "700"] as const, "600"),
      lineHeight: num(t.lineHeight, d.text_style.lineHeight, 0.9, 1.5),
      subtitleSize: pick(t.subtitleSize, ["small", "medium", "large"] as const, "medium"),
      animation: pick(t.animation, ["none", "fade", "rise", "words"] as const, "rise"),
      buttonStyle: pick(t.buttonStyle, ["rounded", "pill", "square"] as const, "rounded"),
      buttonSpacing: num(t.buttonSpacing, d.text_style.buttonSpacing, 4, 40),
    },
    scene: {
      bookEnabled: bool(s.bookEnabled, false),
      floatingObjects: bool(s.floatingObjects, true),
      particles: bool(s.particles, true),
      quality: pick(s.quality, ["auto", "low", "high"] as const, "auto"),
      gradientFrom: colour(s.gradientFrom, d.scene.gradientFrom),
      gradientVia: colour(s.gradientVia, d.scene.gradientVia),
      gradientTo: colour(s.gradientTo, d.scene.gradientTo),
      gradientAngle: num(s.gradientAngle, d.scene.gradientAngle, 0, 360),
    },
  };
}

/** Today's date in India (YYYY-MM-DD): schedules are written in the school's own time zone. */
export const indiaToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Banners to show today: enabled, inside their dates, in order. */
export function activeBanners(rows: unknown[], today = indiaToday()): HeroBanner[] {
  return rows
    .map(normaliseBanner)
    .filter((b) => b.is_enabled && (!b.starts_on || b.starts_on <= today) && (!b.ends_on || b.ends_on >= today))
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * The built-in "3D school kids" background is a rendered film with its own framing. It is bright and keeps a calm area for the
 * words, so the overlay sliders work at a lower strength, and a focus left at its starting point moves to the kids.
 */
export function withBuiltInScene(b: HeroBanner): HeroBanner {
  if (b.background_type !== "kids3d") return b;
  return {
    ...b,
    background_type: "video",
    media: {
      desktopVideoUrl: "/hero/kids-desktop.mp4",
      desktopVideoWebmUrl: "/hero/kids-desktop.webm",
      mobileVideoUrl: "/hero/kids-mobile.mp4",
      posterUrl: "",
      desktopImageUrl: "/hero/kids-desktop.webp",
      mobileImageUrl: "/hero/kids-mobile.webp",
      imageAlt: b.media.imageAlt || "Five 3D school children with bags, one for each class from 6 to 10",
    },
    layout: { ...b.layout, focalX: b.layout.focalX === DEFAULT_BANNER.layout.focalX ? 82 : b.layout.focalX },
    overlay: { ...b.overlay, opacity: b.overlay.opacity * 0.3, gradientIntensity: b.overlay.gradientIntensity * 0.7, vignette: false },
    scene: { ...b.scene, bookEnabled: false },
  };
}

export type HeroSources = { videos: { src: string; type: string }[]; image: string; poster: string };

/** Only the assets for this screen size, so phones never download the desktop video. */
export function heroSources(b: HeroBanner, mobile: boolean): HeroSources {
  const m = b.media;
  const type = (u: string) => (/\.webm(\?|$)/i.test(u) ? "video/webm" : "video/mp4");
  const list = mobile ? [m.mobileVideoUrl || m.desktopVideoUrl] : [m.desktopVideoWebmUrl, m.desktopVideoUrl || m.mobileVideoUrl];
  const image = (mobile ? m.mobileImageUrl || m.desktopImageUrl : m.desktopImageUrl || m.mobileImageUrl) || m.posterUrl || DEFAULT_BANNER.media[mobile ? "mobileImageUrl" : "desktopImageUrl"];
  return { videos: list.filter(Boolean).map((src) => ({ src, type: type(src) })), image, poster: m.posterUrl || image };
}
