"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Small data-loading hook for dashboard pages. `load` should throw on error
 * (e.g. `if (error) throw error`) so failures are shown instead of empty data.
 */
export function useData<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  // Declared first, so the newest loader is in place before the loading effect below runs.
  useEffect(() => {
    loadRef.current = load;
  });

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await loadRef.current());
    } catch (e) {
      setError(e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Could not load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload, setData };
}

/** Throws the Supabase error if present, otherwise returns data (never silently empty on failure). */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw res.error;
  return (res.data ?? ([] as unknown)) as T;
}
