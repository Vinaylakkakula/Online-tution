import type { MetadataRoute } from "next";
import { getCollection, getDocument } from "@/lib/cms/queries";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [seo, courses, settings] = await Promise.all([getDocument("seo"), getCollection("courses"), getDocument("website_settings")]);
  const base = (seo?.siteUrl || "https://online-tuition-test.vercel.app").replace(/\/$/, "");
  const pages = ["", "/courses", "/subjects", "/pricing", "/about", "/contact", "/faculty", "/register", "/login"].filter((p) => p !== "/subjects" || settings?.showSubjects !== false);
  return [
    ...pages.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...courses.map((c) => ({ url: `${base}/courses/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
