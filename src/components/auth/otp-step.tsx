"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, MailCheck } from "lucide-react";

const RESEND_SECONDS = 60;

export const authInput =
  "mt-1.5 block w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-ink placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/10 disabled:bg-slate-50";
export const authButton =
  "inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-3.5 font-semibold text-white shadow-md shadow-brown-900/15 transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60";

/** Second step of e-mail sign-in: enter the one-time code, with a resend timer. */
export function OtpStep({
  email,
  onVerify,
  onResend,
  onChangeEmail,
}: {
  email: string;
  onVerify: (code: string) => Promise<string | null>;
  onResend: () => Promise<string | null>;
  onChangeEmail: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!/^\d{6,10}$/.test(code.trim())) {
      setError("Enter the numeric code from the e-mail.");
      return;
    }
    setBusy(true);
    const err = await onVerify(code.trim());
    setBusy(false);
    if (err) setError(err);
  }

  async function resend() {
    setError(null);
    setInfo(null);
    setBusy(true);
    const err = await onResend();
    setBusy(false);
    if (err) setError(err);
    else {
      setInfo("A new code has been sent. Earlier codes no longer work.");
      setCode("");
      setCooldown(RESEND_SECONDS);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="flex gap-3 rounded-2xl bg-accent-soft p-4 text-sm text-ink">
        <MailCheck className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
        <p>
          We sent a one-time code to <strong className="break-all">{email}</strong>. It expires after a short time. Check your spam folder if you cannot see it.
        </p>
      </div>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">{error}</p>}
      {info && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700" role="status">{info}</p>}
      <label className="block text-sm font-semibold text-ink">
        One-time code
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          placeholder="Enter the code"
          className={`${authInput} text-center font-mono text-2xl tracking-[0.2em] placeholder:font-sans placeholder:text-base placeholder:tracking-normal sm:tracking-[0.3em]`}
          aria-describedby="otp-help"
        />
      </label>
      <button type="submit" disabled={busy || code.length < 6} className={authButton}>
        {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Verify and continue
      </button>
      <div id="otp-help" className="flex flex-col items-center gap-2 text-sm sm:flex-row sm:justify-between">
        <button type="button" onClick={onChangeEmail} className="font-semibold text-ink-soft hover:text-ink">
          Use a different e-mail
        </button>
        <button type="button" onClick={resend} disabled={busy || cooldown > 0} className="font-semibold text-accent hover:underline disabled:text-slate-400 disabled:no-underline">
          {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}
