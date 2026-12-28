"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Bell, BookOpen, CheckCheck, FileCheck2, FileText, Megaphone, MessageSquare, Radio, Trophy, Users, Video, X, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";

type Note = { id: string; title: string; message: string; type: string; is_read: boolean; action_url: string | null; created_at: string };

const ICONS: Record<string, LucideIcon> = {
  announcement: Megaphone, important: Megaphone, doubt: MessageSquare, test: FileCheck2, assignment: FileText,
  recording: Video, material: BookOpen, live: Radio, result: Trophy, admin: Users, enquiry: MessageSquare,
};
/** These stay on screen until they are closed; the others leave by themselves. */
const STAYS = ["announcement", "important", "doubt"];
const MAX_POPUPS = 3;
const SHOWN_KEY = "notices-shown";
const EVENT = "portal-notices";

/** Tells the bell, and any open list, that notices were read. */
export const noticesChanged = () => window.dispatchEvent(new CustomEvent(EVENT, { detail: null }));

/** Reloads a list when a notice of one of these types arrives ("read": when one is read), unless `busy` (someone is typing). */
export function useNoticeReload(types: string[], reload: () => void, busy = false) {
  const latest = useRef({ reload, busy });
  useEffect(() => {
    latest.current = { reload, busy };
  });
  const key = types.join();
  useEffect(() => {
    const on = (e: Event) => {
      const arrived = (e as CustomEvent<string[] | null>).detail ?? ["read"];
      if (!latest.current.busy && arrived.some((t) => key.split(",").includes(t))) latest.current.reload();
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [key]);
}

/** What this browser tab has already popped up, so moving between pages does not repeat it. */
function readShown(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(SHOWN_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function saveShown(ids: string[]) {
  try {
    sessionStorage.setItem(SHOWN_KEY, JSON.stringify(ids.slice(-200)));
  } catch {
    /* private browsing: popups may repeat, nothing else breaks */
  }
}

export function NotificationCenter({ userId }: { userId: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Note[]>([]);
  const [unread, setUnread] = useState(0);
  const [popups, setPopups] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const s = createClient();
    // Admins may read every notice, so always ask for the signed-in person's own.
    const [list, count] = await Promise.all([
      s.from("notifications").select("id,title,message,type,is_read,action_url,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(30),
      s.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_read", false),
    ]);
    if (list.error || !list.data) return; // Tried again on the next check
    const rows = list.data as Note[];
    setNotes(rows);
    setUnread(count.count ?? rows.filter((n) => !n.is_read).length);
    const shown = readShown();
    const fresh = rows.filter((n) => !n.is_read && !shown.includes(n.id));
    const unreadIds = new Set(rows.filter((n) => !n.is_read).map((n) => n.id));
    // A notice that was read in another tab, or withdrawn, leaves the screen too.
    setPopups((p) => [...fresh, ...p.filter((x) => unreadIds.has(x.id) && !fresh.some((f) => f.id === x.id))].slice(0, MAX_POPUPS));
    if (fresh.length) {
      saveShown([...shown, ...fresh.map((n) => n.id)]);
      window.dispatchEvent(new CustomEvent(EVENT, { detail: fresh.map((n) => n.type) }));
    }
  }, [userId]);

  useEffect(() => {
    const s = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 250);
    };
    soon();
    const channel = s
      .channel(`notices-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, soon)
      .subscribe();
    // In case the live connection drops (phones do this when the screen locks).
    const visible = () => document.visibilityState === "visible" && soon();
    const poll = setInterval(visible, 60_000);
    const onEvent = (e: Event) => (e as CustomEvent).detail === null && soon();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", soon);
    window.addEventListener(EVENT, onEvent);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", soon);
      window.removeEventListener(EVENT, onEvent);
      void s.removeChannel(channel);
    };
  }, [userId, load]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const dismiss = useCallback((id: string) => setPopups((p) => p.filter((x) => x.id !== id)), []);

  async function markRead(ids: string[] | "all") {
    const hit = (n: Note) => ids === "all" || ids.includes(n.id);
    setUnread((u) => (ids === "all" ? 0 : Math.max(0, u - notes.filter((n) => hit(n) && !n.is_read).length)));
    setNotes((list) => list.map((n) => (hit(n) ? { ...n, is_read: true } : n)));
    setPopups((p) => p.filter((n) => !hit(n)));
    let q = createClient().from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
    if (ids !== "all") q = q.in("id", ids);
    const { error } = await q;
    if (error) void load(); // Show the true state again
    else noticesChanged();
  }

  function follow(n: Note) {
    void markRead([n.id]);
    if (n.action_url?.startsWith("/")) {
      setOpen(false);
      router.push(n.action_url);
    }
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative grid h-10 w-10 place-items-center rounded-xl text-ink-soft hover:bg-slate-50 hover:text-ink"
      >
        <Bell key={popups[0]?.id ?? "none"} className={cn("h-5 w-5", popups.length > 0 && "m-ring")} aria-hidden="true" />
        {unread > 0 && (
          <span key={unread} className="m-badge absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <section aria-label="Notifications" className="m-drop fixed inset-x-3 top-[68px] z-50 flex max-h-[min(70dvh,560px)] flex-col overflow-hidden rounded-2xl border border-slate-100 bg-surface shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <h2 className="font-display font-semibold text-ink">Notifications</h2>
            {unread > 0 && (
              <button type="button" onClick={() => void markRead("all")} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-accent hover:bg-accent-soft">
                <CheckCheck className="h-4 w-4" aria-hidden="true" /> Mark all read
              </button>
            )}
          </div>
          {notes.length ? (
            <ul className="overflow-y-auto overscroll-contain p-1.5">
              {notes.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => follow(n)} className={cn("flex w-full gap-3 rounded-xl p-3 text-left transition hover:bg-slate-50", !n.is_read && "bg-accent-soft/50")}>
                    <NoteIcon type={n.type} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">{n.title}</span>
                      <span className="block whitespace-pre-line break-words text-sm text-ink-soft">{n.message}</span>
                      <span className="mt-1 block text-xs text-ink-soft">{formatDateTime(n.created_at)}</span>
                    </span>
                    {!n.is_read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-gold-deep" role="img" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-ink-soft">Nothing yet. New notices appear here.</p>
          )}
        </section>
      )}

      {/* While the list is open the same notices are already in view. Placed in the page body, because
          the header is a layer of its own and an open dialog would cover them. */}
      {!open && createPortal(
        <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-[72px] z-[60] flex flex-col gap-3 sm:left-auto sm:right-6 sm:w-[380px]">
          {popups.map((n) => (
            <Popup key={n.id} note={n} onOpen={() => follow(n)} onDismiss={dismiss} />
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

function NoteIcon({ type }: { type: string }) {
  const Icon = ICONS[type] ?? Bell;
  return (
    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", type === "important" ? "bg-red-50 text-red-600" : "bg-accent-soft text-accent")}>
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
    </span>
  );
}

function Popup({ note, onOpen, onDismiss }: { note: Note; onOpen: () => void; onDismiss: (id: string) => void }) {
  const [held, setHeld] = useState(false);
  const stays = STAYS.includes(note.type);
  useEffect(() => {
    if (stays || held) return;
    const t = setTimeout(() => onDismiss(note.id), 8000);
    return () => clearTimeout(t);
  }, [stays, held, note.id, onDismiss]);
  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={cn("m-popup pointer-events-auto relative overflow-hidden rounded-2xl border bg-surface p-4 shadow-2xl", note.type === "important" ? "border-red-500" : "border-gold-deep/50")}
    >
      <div className="flex gap-3">
        <NoteIcon type={note.type} />
        <div className="min-w-0 flex-1 pr-7">
          <p className="font-semibold text-ink">{note.title}</p>
          <p className="mt-0.5 line-clamp-4 whitespace-pre-line break-words text-sm text-ink-soft">{note.message}</p>
          <button type="button" onClick={onOpen} className="mt-3 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark">
            {note.action_url ? "Open" : "Mark as read"}
          </button>
        </div>
      </div>
      <button type="button" onClick={() => onDismiss(note.id)} aria-label="Close notification" className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-slate-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
