"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ExternalLink, LogOut, Menu, X, type LucideIcon } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useBrand } from "@/context/brand-context";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { AccountMenu } from "./account-menu";
import { NotificationCenter } from "./notification-center";

export type PortalNavItem = { href: string; label: string; icon: LucideIcon; group?: string; /** Shorter name for the bar on phones. */ short?: string };

/**
 * `tabs` are the links of `nav` that phones show along the bottom, like an app.
 * `folded` groups start closed, which keeps a long menu readable; the group of the open page is always open.
 */
export function PortalShell({ title, accent, nav, tabs = [], folded = [], children }: { title: string; accent: string; nav: PortalNavItem[]; tabs?: string[]; folded?: string[]; children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { user, logout } = useAuth();
  const brand = useBrand();
  const [open, setOpen] = useState(false);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const root = nav[0]?.href ?? "/";
  const isActive = (href: string) => (href === root ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  const groups = Array.from(new Set(nav.map((n) => n.group ?? "")));
  // The longest match: /admin/website/courses is "Courses", not "Website overview".
  const here = nav.filter((n) => isActive(n.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const isHere = (n: PortalNavItem) => n === here;
  const isOpen = (g: string) => !folded.includes(g) || (toggled[g] ?? here?.group === g);

  async function signOut() {
    await logout();
    router.replace("/login");
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 px-5">
        {brand.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brand.logoUrl} alt="" className={cn("h-11 w-auto max-w-20 shrink-0 object-contain", brand.logoIsLight && "rounded-xl bg-brand p-1")} />
        ) : (
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-lg font-semibold text-white", accent)}>{brand.name.charAt(0)}</span>
        )}
        <div className="min-w-0 pr-8 leading-tight lg:pr-0">
          <p className="truncate font-display font-semibold text-ink">{brand.name}</p>
          <p className="text-xs text-ink-soft">{title}</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-4" aria-label={title}>
        {groups.map((g) => (
          <div key={g || "main"}>
            {g && folded.includes(g) ? (
              <button type="button" aria-expanded={isOpen(g)} onClick={() => setToggled({ ...toggled, [g]: !isOpen(g) })} className="mb-1 flex min-h-9 w-full items-center justify-between rounded-lg px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:bg-slate-50 hover:text-ink">
                {g} <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen(g) && "rotate-180")} aria-hidden="true" />
              </button>
            ) : (
              g && <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">{g}</p>
            )}
            <ul className="space-y-0.5" hidden={!isOpen(g)}>
              {nav
                .filter((n) => (n.group ?? "") === g)
                .map((n) => (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={isHere(n) ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                        isHere(n) ? "bg-accent-soft text-accent before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-accent" : "text-ink-soft hover:bg-slate-50 hover:text-ink"
                      )}
                    >
                      <n.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      {n.label}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3">
        <Link href="/" target="_blank" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-slate-50">
          <ExternalLink className="h-[18px] w-[18px]" aria-hidden="true" /> View website
        </Link>
        <button type="button" onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50">
          <LogOut className="h-[18px] w-[18px]" aria-hidden="true" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-100 bg-surface lg:block print:hidden">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" className="absolute inset-0 bg-slate-900/40" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-2xl"
            onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
          >
            {sidebar}
            <button type="button" className="absolute right-2 top-3 grid h-10 w-10 place-items-center rounded-xl text-ink hover:bg-slate-50" aria-label="Close menu" onClick={() => setOpen(false)}>
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}
      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-20 has-[[data-account-menu]]:z-[70] flex print:hidden h-16 items-center justify-between gap-3 border-b border-slate-100 bg-surface/90 px-4 backdrop-blur sm:px-6">
          <button type="button" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-50 lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <p className="min-w-0 truncate text-sm font-semibold text-ink">
            {here?.group && <span className="hidden font-normal text-ink-soft sm:inline">{here.group} / </span>}
            {here?.label ?? title}
          </p>
          <ThemeToggle className="ml-auto" />
          {user && <NotificationCenter key={user.id} userId={user.id} />}
          <AccountMenu profileHref={`${root}/profile`} onLogout={signOut} />
        </header>
        <main key={pathname} className={cn("m-page mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8", tabs.length > 0 && "max-lg:pb-28")}>{children}</main>
      </div>
      {tabs.length > 0 && (
        <nav aria-label="Main pages" className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-100 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden">
          <ul className="mx-auto flex max-w-lg">
            {tabs.map((t) => nav.find((n) => n.href === t)).filter((n): n is PortalNavItem => !!n).map((n) => (
              <li key={n.href} className="flex-1">
                <Link href={n.href} aria-current={isHere(n) ? "page" : undefined} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold", isHere(n) ? "text-accent" : "text-ink-soft")}>
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", isHere(n) && "bg-accent-soft")}><n.icon className="h-5 w-5" aria-hidden="true" /></span>
                  {n.short ?? n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
