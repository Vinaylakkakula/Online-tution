import type { MetadataRoute } from "next";
import { getDocument } from "@/lib/cms/queries";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await getDocument("seo");
  const base = (seo?.siteUrl || "https://online-tuition-test.vercel.app").replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/teacher", "/dashboard", "/api"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
