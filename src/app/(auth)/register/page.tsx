"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { homeForRole } from "@/lib/auth/roles";
import { CLASS_LEVELS } from "@/lib/cms/types";
import { isMobileNumber } from "@/lib/phone";
import { OtpStep, authButton, authInput } from "@/components/auth/otp-step";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const { requestOtp, verifyOtp, configured } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", email: "", class_level: "", phone: "", guardian_name: "", guardian_phone: "", consent: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"details" | "code">("details");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const metadata = () => ({
    full_name: form.full_name.trim(),
    class_level: form.class_level,
    phone: form.phone.trim(),
    guardian_name: form.guardian_name.trim() || undefined,
    guardian_phone: form.guardian_phone.trim() || undefined,
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errs: Record<string, string> = {};
    if (form.full_name.trim().length < 2) errs.full_name = "Enter the student's full name.";
    if (!EMAIL_RE.test(form.email.trim())) errs.email = "Enter a valid e-mail address.";
    if (!form.class_level) errs.class_level = "Choose the student's class.";
    if (!form.phone.trim()) errs.phone = "Enter a phone number.";
    else if (!isMobileNumber(form.phone)) errs.phone = "Enter a valid 10-digit phone number.";
    if (form.guardian_phone && !isMobileNumber(form.guardian_phone)) errs.guardian_phone = "Enter a valid 10-digit phone number.";
    if (!form.consent) errs.consent = "A parent or guardian must agree before registering.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const res = await requestOtp(form.email, { createUser: true, data: metadata() });
    setBusy(false);
    if (!res.ok) setError(res.error);
    else setStep("code");
  }

  const fieldError = (k: string) => errors[k] && <span className="mt-1 block text-xs font-medium text-red-600">{errors[k]}</span>;

  return (
    <div className="m-card-in rounded-3xl bg-surface p-7 shadow-xl shadow-brown-900/10 sm:p-9">
      <h1 className="font-display text-3xl font-semibold text-ink">Student registration</h1>
      <p className="mt-2 text-ink-soft">Create a student account for Classes 6 to 10. We will verify the e-mail address with a one-time code.</p>
      <div className="mt-7">
        {step === "details" ? (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {!configured && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">Registration is not available yet: the website is not connected to its database.</p>}
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">{error}</p>}
            <label className="block text-sm font-semibold text-ink">
              Student&apos;s full name
              <input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} autoComplete="name" className={authInput} aria-invalid={!!errors.full_name} />
              {fieldError("full_name")}
            </label>
            <label className="block text-sm font-semibold text-ink">
              E-mail address
              <input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" placeholder="you@gmail.com" className={authInput} aria-invalid={!!errors.email} />
              {fieldError("email")}
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-ink">
                Class
                <select value={form.class_level} onChange={(e) => set("class_level", e.target.value)} className={authInput} aria-invalid={!!errors.class_level}>
                  <option value="">Select</option>
                  {CLASS_LEVELS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {fieldError("class_level")}
              </label>
              <label className="block text-sm font-semibold text-ink">
                Phone number
                <input type="tel" required inputMode="tel" placeholder="98765 43210" value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" className={authInput} aria-invalid={!!errors.phone} />
                {fieldError("phone")}
              </label>
            </div>
            <fieldset className="rounded-2xl border border-slate-100 p-4">
              <legend className="px-1 text-sm font-semibold text-ink">Parent / guardian (optional)</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-ink">
                  Name
                  <input value={form.guardian_name} onChange={(e) => set("guardian_name", e.target.value)} className={authInput} />
                </label>
                <label className="block text-sm font-medium text-ink">
                  Phone
                  <input type="tel" value={form.guardian_phone} onChange={(e) => set("guardian_phone", e.target.value)} className={authInput} aria-invalid={!!errors.guardian_phone} />
                  {fieldError("guardian_phone")}
                </label>
              </div>
            </fieldset>
            <label className="flex items-start gap-3 text-sm text-ink">
              <input type="checkbox" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 accent-accent" />
              <span>I am the student&apos;s parent/guardian, or I have their permission to register and share these details with DeepSiddhi Foundation.</span>
            </label>
            {fieldError("consent")}
            <button type="submit" disabled={busy || !configured} className={authButton}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Send verification code
            </button>
          </form>
        ) : (
          <OtpStep
            email={form.email}
            onChangeEmail={() => setStep("details")}
            onResend={async () => {
              const r = await requestOtp(form.email, { createUser: true, data: metadata() });
              return r.ok ? null : r.error;
            }}
            onVerify={async (code) => {
              const r = await verifyOtp(form.email, code);
              if (!r.ok) return r.error;
              router.replace(homeForRole(r.profile.role));
              router.refresh();
              return null;
            }}
          />
        )}
      </div>
      <p className="mt-8 text-center text-sm text-ink-soft">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
