"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle2, LoaderCircle, Send } from "lucide-react";
import { submitContactForm, type ContactFormState } from "@/lib/cms/public-actions";
import { CLASS_LEVELS, type Contact } from "@/lib/cms/types";
import { cn } from "@/lib/utils";

const input =
  "mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-ink placeholder:text-slate-400 focus:border-[#2453d6] focus:outline-none focus:ring-4 focus:ring-[#2453d6]/10";

export function ContactForm({ settings }: { settings: Contact["form"] }) {
  const [state, action, pending] = useActionState<ContactFormState, FormData>(submitContactForm, null);
  const [startedAt, setStartedAt] = useState(0);
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => setStartedAt(Date.now()), []);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  if (state?.ok) {
    return (
      <div className="rounded-3xl border border-emerald-100 bg-emerald-50 p-8 text-center" role="status">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden="true" />
        <p className="mt-4 font-display text-xl font-semibold text-ink">Message sent</p>
        <p className="mt-2 text-ink-soft">{state.message}</p>
      </div>
    );
  }

  const err = state?.errors ?? {};
  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      {settings.heading && <h2 className="font-display text-2xl font-semibold text-ink">{settings.heading}</h2>}
      {state && !state.ok && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
          {state.message}
        </p>
      )}
      <input type="hidden" name="started_at" value={startedAt} />
      <input type="hidden" name="success_message" value={settings.successMessage} />
      <div className="hidden" aria-hidden="true">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-ink">
          Your name
          <input name="full_name" required autoComplete="name" className={cn(input, err.full_name && "border-red-400")} aria-invalid={!!err.full_name} />
          {err.full_name && <span className="mt-1 block text-xs text-red-600">{err.full_name}</span>}
        </label>
        <label className="block text-sm font-semibold text-ink">
          E-mail
          <input name="email" type="email" required autoComplete="email" className={cn(input, err.email && "border-red-400")} aria-invalid={!!err.email} />
          {err.email && <span className="mt-1 block text-xs text-red-600">{err.email}</span>}
        </label>
        {settings.showPhone && (
          <label className="block text-sm font-semibold text-ink">
            Phone (optional)
            <input name="phone" type="tel" autoComplete="tel" className={cn(input, err.phone && "border-red-400")} aria-invalid={!!err.phone} />
            {err.phone && <span className="mt-1 block text-xs text-red-600">{err.phone}</span>}
          </label>
        )}
        {settings.showClass && (
          <label className="block text-sm font-semibold text-ink">
            Student&apos;s class
            <select name="class_level" className={input} defaultValue="">
              <option value="">Select class</option>
              {CLASS_LEVELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label className="block text-sm font-semibold text-ink">
        Subject (optional)
        <input name="subject" className={input} />
      </label>
      <label className="block text-sm font-semibold text-ink">
        Message
        <textarea name="message" rows={5} required className={cn(input, err.message && "border-red-400")} aria-invalid={!!err.message} />
        {err.message && <span className="mt-1 block text-xs text-red-600">{err.message}</span>}
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2453d6] px-6 py-3.5 font-semibold text-white shadow-md shadow-blue-900/15 transition hover:bg-[#1a3da3] disabled:opacity-60 sm:w-auto"
      >
        {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
        {pending ? "Sending..." : "Send message"}
      </button>
    </form>
  );
}
