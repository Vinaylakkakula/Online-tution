import { cache } from "react";
import { draftMode } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient as createUserClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAdminRole } from "@/lib/auth/roles";
import type { MenuContent } from "./menu";
import starter from "./starter-content.json";
import { normaliseDocument, STARTER_DOCS } from "./normalise";
import { activeBanners, DEFAULT_BANNER, type HeroBanner } from "@/lib/hero/types";
import type { CollectionKey, CollectionMap, DocumentKey, DocumentMap, Homepage, Subject } from "./types";

/**
 * Where published content comes from:
 *  - "live":    Supabase, published rows only (normal visitors, cacheable)
 *  - "preview": Supabase, drafts overlaid on published content (admins in preview mode)
 *  - "starter": Supabase is not configured (local development only) -> starter content
 */
type Source = { mode: "live" | "preview" | "starter"; client: SupabaseClient | null };

export const getContentSource = cache(async (): Promise<Source> => {
  if (!isSupabaseConfigured()) return { mode: "starter", client: null };
  let preview = false;
  try {
    preview = (await draftMode()).isEnabled;
  } catch {
    preview = false; // called outside a request (e.g. during static generation)
  }
  if (preview) {
    const client = await createUserClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (user) {
      const { data: profile } = await client.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
      if (profile?.is_active && isAdminRole(profile.role)) return { mode: "preview", client };
    }
  }
  return { mode: "live", client: createPublicClient() };
});

export const isPreview = async () => (await getContentSource()).mode === "preview";

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
/** Structural documents always resolve (so the site never loses its menu); page documents may be null when unpublished. */
const ALWAYS_PRESENT: DocumentKey[] = ["website_settings", "navigation", "footer", "seo"];

export const getDocument = cache(async <K extends DocumentKey>(key: K): Promise<DocumentMap[K] | null> => {
  const src = await getContentSource();
  if (src.mode === "starter" || !src.client) return normaliseDocument(key, STARTER_DOCS[key]);

  let data: unknown = null;
  if (src.mode === "preview") {
    const { data: draft } = await src.client
      .from("cms_drafts")
      .select("data")
      .eq("entity_type", "document")
      .eq("entity_id", key)
      .maybeSingle();
    data = draft?.data ?? null;
  }
  if (data == null) {
    const { data: row, error } = await src.client.from("site_content").select("data").eq("key", key).maybeSingle();
    if (error) console.error(`[cms] could not load ${key}:`, error.message);
    data = row?.data ?? null;
  }
  if (data == null) return ALWAYS_PRESENT.includes(key) ? normaliseDocument(key, STARTER_DOCS[key]) : null;
  return normaliseDocument(key, data);
});

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------
const STARTER_COLLECTIONS: Partial<Record<CollectionKey, unknown[]>> = {
  subjects: starter.subjects as unknown[],
  courses: starter.courses as unknown[],
  faqs: starter.faqs as unknown[],
};

export const getCollection = cache(async <K extends CollectionKey>(table: K): Promise<CollectionMap[K][]> => {
  const src = await getContentSource();
  if (src.mode === "starter" || !src.client) {
    return ((STARTER_COLLECTIONS[table] ?? []) as CollectionMap[K][]).filter((r) => r.status === "published");
  }
  let query = src.client.from(table).select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: true });
  query = src.mode === "preview" ? query.neq("status", "archived") : query.eq("status", "published");
  if (table === "testimonials" && src.mode === "live") query = query.eq("is_approved", true);
  const { data, error } = await query;
  if (error) {
    console.error(`[cms] could not load ${table}:`, error.message);
    return [];
  }
  let rows = (data ?? []) as CollectionMap[K][];
  if (src.mode === "preview" && rows.length) {
    const { data: drafts } = await src.client
      .from("cms_drafts")
      .select("entity_id,data")
      .eq("entity_type", table)
      .in(
        "entity_id",
        rows.map((r) => r.id)
      );
    const map = new Map<string, Record<string, unknown>>(
      (drafts ?? []).map((d: { entity_id: string; data: Record<string, unknown> }) => [d.entity_id, d.data] as [string, Record<string, unknown>])
    );
    rows = rows
      .map((r) => (map.has(r.id) ? ({ ...r, ...map.get(r.id) } as CollectionMap[K]) : r))
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    if (table === "testimonials") rows = rows.filter((r) => (r as unknown as { is_approved: boolean }).is_approved);
  }
  return rows;
});

/** Subjects as visitors see them: none while the admin has switched them off for the website. */
export const getVisibleSubjects = cache(async (): Promise<Subject[]> => ((await getDocument("website_settings"))?.showSubjects === false ? [] : getCollection("subjects")));

/** Live homepage banners. Falls back to the homepage's own hero text over the built-in film. */
export const getHeroBanners = cache(async (home: Homepage): Promise<HeroBanner[]> => {
  const live = activeBanners(await getCollection("homepage_banners"));
  if (live.length) return live;
  const h = home.hero;
  return [
    {
      ...DEFAULT_BANNER,
      background_type: h.imageUrl ? "image" : "video",
      media: h.imageUrl ? { ...DEFAULT_BANNER.media, desktopImageUrl: h.imageUrl, mobileImageUrl: h.imageUrl, imageAlt: h.imageAlt } : DEFAULT_BANNER.media,
      content: { eyebrow: h.eyebrow, heading: h.heading, highlight: h.highlight, subtitle: h.subtitle, description: h.description, primaryCta: h.primaryCta, secondaryCta: h.secondaryCta },
    },
  ];
});

/** Everything the public layout and homepage need, loaded in parallel. */
export async function getSiteChrome() {
  const [settings, navigation, footer, contact, seo] = await Promise.all([
    getDocument("website_settings"),
    getDocument("navigation"),
    getDocument("footer"),
    getDocument("contact"),
    getDocument("seo"),
  ]);
  return { settings: settings!, navigation: navigation!, footer: footer!, contact, seo: seo! };
}

/** What the menu dropdowns and the destination pickers are built from. Uses the same cached reads as the pages. */
export async function getMenuContent(): Promise<MenuContent> {
  const [settings, home, about, contact, courses, subjects, plans, faqs, team, achievements, testimonials] = await Promise.all([
    getDocument("website_settings"),
    getDocument("homepage"),
    getDocument("about"),
    getDocument("contact"),
    getCollection("courses"),
    getVisibleSubjects(),
    getCollection("pricing_plans"),
    getCollection("faqs"),
    getCollection("team_members"),
    getCollection("achievements"),
    getCollection("testimonials"),
  ]);
  return { siteName: settings!.siteName, showSubjects: settings!.showSubjects !== false, home, about, contact, courses, subjects, plans, faqs, team, achievements, testimonials };
}
