"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AppRole } from "@/lib/auth/roles";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string;
  phone: string | null;
  role: AppRole;
  class_level: string | null;
  avatar_url: string | null;
  is_active: boolean;
  guardian_name: string | null;
  guardian_phone: string | null;
};

type Result = { ok: true } | { ok: false; error: string };

type AuthContextValue = {
  user: Profile | null;
  role: AppRole | null;
  isLoading: boolean;
  configured: boolean;
  /** Sends a one-time code to the e-mail address (Supabase Email OTP). */
  requestOtp: (
    email: string,
    options?: { createUser?: boolean; data?: { full_name?: string; class_level?: string; phone?: string; guardian_name?: string; guardian_phone?: string } }
  ) => Promise<Result>;
  /** Verifies the code. On success the session is stored and the profile is returned. */
  verifyOtp: (email: string, token: string) => Promise<({ ok: true; profile: Profile } | { ok: false; error: string })>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const PROFILE_COLUMNS = "id,email,full_name,phone,role,class_level,avatar_url,is_active,guardian_name,guardian_phone";

const AuthContext = createContext<AuthContextValue | null>(null);

/** Turn Supabase auth errors into plain messages for students and parents. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("email") && (m.includes("invalid format") || m.includes("validate email"))) return "Please enter a valid e-mail address.";
  if (m.includes("expired") || m.includes("invalid") || m.includes("token")) return "That code is incorrect or has expired. Check the latest e-mail or request a new code.";
  if (m.includes("signups not allowed") || m.includes("user not found")) return "No account was found for this e-mail. Please register as a new student first.";
  if (m.includes("security purposes") || m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a minute before requesting another code.";
  if (m.includes("error sending") || m.includes("smtp")) return "We could not send the e-mail right now. Please try again shortly or contact the school.";
  return message;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(configured);

  const loadProfile = useCallback(async (userId: string | null) => {
    if (!userId) {
      setUser(null);
      return null;
    }
    const supabase = createClient();
    const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
    if (error || !data) {
      setUser(null);
      return null;
    }
    const profile = data as Profile;
    if (!profile.is_active) {
      await supabase.auth.signOut();
      setUser(null);
      return profile;
    }
    setUser(profile);
    return profile;
  }, []);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    let alive = true;
    supabase.auth.getUser().then(async ({ data }) => {
      await loadProfile(data.user?.id ?? null);
      if (alive) setIsLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") setUser(null);
      if (event === "SIGNED_IN" || event === "USER_UPDATED") void loadProfile(session?.user?.id ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [configured, loadProfile]);

  // Students use one device at a time. When they sign in elsewhere, this device signs itself out.
  const studentId = user?.role === "student" ? user.id : null;
  useEffect(() => {
    if (!configured || !studentId) return;
    const supabase = createClient();
    let done = false;
    const check = async () => {
      if (done || document.visibilityState !== "visible") return;
      const { data } = await supabase.rpc("session_current");
      if (data !== false || done) return;
      done = true;
      await supabase.auth.signOut({ scope: "local" });
      setUser(null);
      if (window.location.pathname.startsWith("/dashboard")) window.location.assign("/login?reason=other-device");
    };
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      done = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [configured, studentId]);

  const requestOtp = useCallback<AuthContextValue["requestOtp"]>(
    async (email, options) => {
      if (!configured) return { ok: false, error: "Sign-in is not available: the website is not connected to Supabase yet." };
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: options?.createUser ?? false, data: options?.data },
      });
      return error ? { ok: false, error: friendlyAuthError(error.message) } : { ok: true };
    },
    [configured]
  );

  const verifyOtp = useCallback<AuthContextValue["verifyOtp"]>(
    async (email, token) => {
      if (!configured) return { ok: false, error: "Sign-in is not available right now." };
      const supabase = createClient();
      const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: token.trim(), type: "email" });
      if (error || !data.user) return { ok: false, error: friendlyAuthError(error?.message ?? "Verification failed") };
      const profile = await loadProfile(data.user.id);
      if (!profile) {
        await supabase.auth.signOut();
        return { ok: false, error: "Your account profile could not be loaded. Please contact the school office." };
      }
      if (!profile.is_active) return { ok: false, error: "This account has been deactivated. Please contact the school office." };
      return { ok: true, profile };
    },
    [configured, loadProfile]
  );

  const logout = useCallback(async () => {
    // This device only: the same person may be signed in elsewhere.
    if (configured) await createClient().auth.signOut({ scope: "local" });
    setUser(null);
  }, [configured]);

  const refreshProfile = useCallback(async () => {
    if (!configured) return;
    const { data } = await createClient().auth.getUser();
    await loadProfile(data.user?.id ?? null);
  }, [configured, loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, role: user?.role ?? null, isLoading, configured, requestOtp, verifyOtp, logout, refreshProfile }),
    [user, isLoading, configured, requestOtp, verifyOtp, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
