"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { safeRedirect } from "@/lib/auth/roles";
import { OtpStep, authButton, authInput } from "@/components/auth/otp-step";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginForm() {
  const { requestOtp, verifyOtp, configured } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const reason = params?.get("reason");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState<string | null>(
    reason === "other-device" ? "You were signed out because this account signed in on another device. A student account works on one device at a time. If that was not you, sign in again here and tell the office." : reason === "inactive" ? "This account is not active. Please contact the school office." : reason === "not-configured" ? "Sign-in is not available yet: the website is not connected to its database." : null
  );
  const [busy, setBusy] = useState(false);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!EMAIL_RE.test(email.trim())) {
      setError("Please enter a valid e-mail address.");
      return;
    }
    setBusy(true);
    const res = await requestOtp(email, { createUser: false });
    setBusy(false);
    if (!res.ok) setError(res.error);
    else setStep("code");
  }

  return (
    <div className="m-card-in rounded-3xl bg-surface p-7 shadow-xl shadow-brown-900/10 sm:p-9">
      <h1 className="font-display text-3xl font-semibold text-ink">Sign in</h1>
      <p className="mt-2 text-ink-soft">Students, teachers and staff sign in with their e-mail address. No password needed.</p>
      <div className="mt-7">
        {step === "email" ? (
          <form onSubmit={sendCode} className="space-y-5" noValidate>
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">{error}</p>}
            <label className="block text-sm font-semibold text-ink">
              E-mail address
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@gmail.com" className={authInput} disabled={!configured} required />
            </label>
            <button type="submit" disabled={busy || !configured} className={authButton}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Send sign-in code
            </button>
          </form>
        ) : (
          <OtpStep
            email={email}
            onChangeEmail={() => setStep("email")}
            onResend={async () => {
              const r = await requestOtp(email, { createUser: false });
              return r.ok ? null : r.error;
            }}
            onVerify={async (code) => {
              const r = await verifyOtp(email, code);
              if (!r.ok) return r.error;
              router.replace(safeRedirect(params?.get("redirect"), r.profile.role));
              router.refresh();
              return null;
            }}
          />
        )}
      </div>
      <p className="mt-8 text-center text-sm text-ink-soft">
        New student?{" "}
        <Link href="/register" className="font-semibold text-accent hover:underline">
          Register here
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
