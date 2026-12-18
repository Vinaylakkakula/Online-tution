import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./config";

let cached: SupabaseClient | null = null;

/**
 * Cookie-less client for reading PUBLISHED website content on the server.
 * It uses the public anon key, so Row Level Security only returns published rows.
 * Because it never reads cookies, pages using it can be statically cached (ISR).
 */
export function createPublicClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cached) {
    cached = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
