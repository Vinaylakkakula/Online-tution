/** Returns true only when real Supabase project credentials are configured. */
export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      /^https?:\/\//i.test(url) &&
      !/placeholder|your[-_]project|example\.com/i.test(url) &&
      !/placeholder|your[-_]supabase/i.test(key)
  );
}
