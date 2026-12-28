"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TABLES = ["site_content", "courses", "subjects", "pricing_plans", "testimonials", "achievements", "faqs", "team_members", "homepage_banners"];

/**
 * Listens (via Supabase Realtime) for newly published website content and refreshes
 * the page, so visitors with the site already open see the change without reloading.
 */
export function RealtimeRefresh() {
  const router = useRouter();
  useEffect(() => {
    let client: ReturnType<typeof createClient>;
    try {
      client = createClient();
    } catch {
      return; // Supabase not configured (local development)
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      // Give the server a moment to finish revalidating the cached page.
      timer = setTimeout(() => router.refresh(), 2000);
    };
    const channel = client.channel("public-site-content");
    TABLES.forEach((table) => channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh));
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      client.removeChannel(channel);
    };
  }, [router]);
  return null;
}
