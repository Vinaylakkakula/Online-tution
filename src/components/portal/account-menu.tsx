"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, ChevronDown, LoaderCircle, LogOut, Trash2, User } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { isAdminRole, isTeacherRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { Avatar, useProfilePhoto } from "./profile-photo";

const item = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition disabled:opacity-50";

/** The profile picture in the dashboard header, with the profile page, photo and log out. */
export function AccountMenu({ profileHref, onLogout }: { profileHref: string; onLogout: () => Promise<void> }) {
  const { user } = useAuth();
  const photo = useProfilePhoto();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return <Avatar user={null} className="h-9 w-9" />;
  const role = isAdminRole(user.role) ? "Admin" : isTeacherRole(user.role) ? "Teacher" : (user.class_level ?? "Student");

  async function leave() {
    setLeaving(true);
    try {
      await onLogout();
    } finally {
      setLeaving(false);
    }
  }

  return (
    <div ref={box} className="relative shrink-0">
      {photo.input}
      <button ref={button} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Your account" className="flex min-h-10 items-center gap-1 rounded-full text-ink-soft hover:text-ink">
        <Avatar user={user} className="h-9 w-9 ring-1 ring-slate-200" />
        <ChevronDown className={cn("hidden h-4 w-4 transition-transform sm:block", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div data-account-menu className="m-drop absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-90px)] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-surface p-2 shadow-2xl shadow-slate-900/20">
          <div className="flex items-center gap-3 border-b border-slate-100 p-3 pb-4">
            <Avatar user={user} className="h-14 w-14 text-xl" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{user.full_name}</p>
              {user.email && <p className="truncate text-xs text-ink-soft">{user.email}</p>}
              <p className="mt-0.5 text-xs font-semibold text-accent">{role}</p>
            </div>
          </div>
          <div className="space-y-0.5 pt-2">
            <Link href={profileHref} onClick={() => setOpen(false)} className={cn(item, "text-ink hover:bg-slate-50")}>
              <User className="h-[18px] w-[18px] text-ink-soft" aria-hidden="true" /> My profile
            </Link>
            <button type="button" disabled={photo.busy} onClick={photo.choose} className={cn(item, "text-ink hover:bg-slate-50")}>
              {photo.busy ? <LoaderCircle className="h-[18px] w-[18px] animate-spin text-ink-soft" aria-hidden="true" /> : <Camera className="h-[18px] w-[18px] text-ink-soft" aria-hidden="true" />}
              {photo.busy ? "Saving..." : photo.hasPhoto ? "Change photo" : "Add photo"}
            </button>
            {photo.hasPhoto && (
              <button type="button" disabled={photo.busy} onClick={photo.remove} className={cn(item, "text-ink hover:bg-slate-50")}>
                <Trash2 className="h-[18px] w-[18px] text-ink-soft" aria-hidden="true" /> Remove photo
              </button>
            )}
            <button type="button" disabled={leaving} onClick={leave} className={cn(item, "text-red-600 hover:bg-red-50")}>
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
