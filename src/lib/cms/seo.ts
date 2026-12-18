import type { Metadata } from "next";
import { getDocument } from "./queries";
import type { SeoPage } from "./types";

function absolute(base: string, path: string) {
  try {
    return new URL(path, base.endsWith("/") ? base : base + "/").toString();
  } catch {
    return undefined;
  }
}

/**
 * Builds page metadata from the CMS "SEO & sharing" document.
 * `fallback` supplies page-specific values (e.g. a course title) when the admin left a field empty.
 */
export async function pageMetadata(page: SeoPage | null, path: string, fallback: { title?: string; description?: string; image?: string | null } = {}): Promise<Metadata> {
  const [seo, settings] = await Promise.all([getDocument("seo"), getDocument("website_settings")]);
  const s = seo!;
  const meta = page ? s.pages?.[page] : undefined;
  const siteName = settings?.siteName || "DeepSiddhi Foundation";
  const rawTitle = meta?.title || fallback.title || "";
  const title = rawTitle ? (s.titleTemplate || "%s").replace("%s", rawTitle) : s.defaultTitle || siteName;
  const description = meta?.description || fallback.description || s.defaultDescription || undefined;
  const image = meta?.ogImageUrl || fallback.image || s.ogImageUrl || undefined;
  const canonical = meta?.canonical || (s.siteUrl ? absolute(s.siteUrl, path) : undefined);
  return {
    title: { absolute: title },
    description,
    keywords: s.keywords ? s.keywords.split(",").map((k) => k.trim()).filter(Boolean) : undefined,
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName,
      title,
      description,
      url: canonical,
      images: image ? [{ url: image, width: 1200, height: 630 }] : undefined,
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, images: image ? [image] : undefined },
  };
}
