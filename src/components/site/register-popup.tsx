"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { RegisterForm } from "@/components/auth/register-form";

const SEEN = "register-popup";
const DELAY = 1500;

/** Registration form shown once per visit to people who are not signed in. Switch: Admin > Logo, colours & theme. */
export function RegisterPopup() {
  const { user, isLoading, configured } = useAuth();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (isLoading || user || !configured) return;
    try {
      if (sessionStorage.getItem(SEEN)) return;
    } catch {
      return; // Storage is blocked: it would come back on every page, so leave it out.
    }
    const timer = setTimeout(() => {
      // Never on top of something the visitor has already opened, such as the menu.
      if (document.querySelector('header [aria-expanded="true"]')) return;
      sessionStorage.setItem(SEEN, "1");
      setOpen(true);
    }, DELAY);
    return () => clearTimeout(timer);
  }, [isLoading, user, configured]);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    // Start at the title: no box around a link, and no keyboard popping up on phones.
    title.current?.focus();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="register-popup-title"
      onClose={() => setOpen(false)}
      onInput={() => (started.current = true)}
      // A tap outside closes it, unless something has been typed.
      onClick={(e) => e.target === e.currentTarget && !started.current && dialog.current?.close()}
      className="m-dialog mx-auto mb-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/60 sm:my-auto sm:max-w-lg sm:rounded-3xl"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 pb-4 pt-5">
          <div>
            <h2 id="register-popup-title" ref={title} tabIndex={-1} className="font-display text-2xl font-semibold outline-none">Student registration</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Already registered?{" "}
              <Link href="/login" className="font-semibold text-accent hover:underline">
                Sign in
              </Link>
            </p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-slate-100 hover:text-ink">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-6 py-5">
          <RegisterForm />
        </div>
      </div>
    </dialog>
  );
}
