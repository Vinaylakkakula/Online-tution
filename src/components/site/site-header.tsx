"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Navigation, WebsiteSettings } from "@/lib/cms/types";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function SiteHeader({ navigation, settings }: { navigation: Navigation; settings: WebsiteSettings }) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [top, setTop] = useState(true);
  const items = navigation.items.filter((i) => i.enabled);

  useEffect(() => {
    setOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setTop(window.scrollY < 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // Turning a tablet can bring back the full menu bar: do not leave the page locked.
    const wide = window.matchMedia("(min-width: 1280px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  return (
    <header data-site-header="" data-top={top && !open} className="sticky top-0 z-40 border-b border-slate-100 bg-surface/90 backdrop-blur transition-colors duration-300">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <Logo name={settings.siteName} logoUrl={settings.logoUrl} logoAlt={settings.logoAlt} />

        <nav className="hidden items-center gap-1 whitespace-nowrap xl:flex" aria-label="Main">
          {items.map((item) => {
            const children = item.children.filter((c) => c.enabled);
            const active = isActive(pathname, item.href) || children.some((c) => isActive(pathname, c.href));
            if (!children.length) {
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                    active ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-slate-50 hover:text-ink"
                  )}
                >
                  {item.label}
                </Link>
              );
            }
            const expanded = openDropdown === item.id;
            return (
              <div key={item.id} className="relative" onMouseLeave={() => setOpenDropdown(null)}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-haspopup="true"
                  onClick={() => setOpenDropdown(expanded ? null : item.id)}
                  onMouseEnter={() => setOpenDropdown(item.id)}
                  className={cn(
                    "flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                    active ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-slate-50 hover:text-ink"
                  )}
                >
                  {item.label}
                  <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <div className="on-page absolute left-0 top-full min-w-52 pt-2">
                    <div className="rounded-2xl border border-slate-100 bg-surface p-2 shadow-xl shadow-slate-900/5">
                      {item.href && item.href !== "#" && (
                        <Link href={item.href} className="block rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-accent-soft">
                          All {item.label.toLowerCase()}
                        </Link>
                      )}
                      {children.map((c) => (
                        <Link key={c.id} href={c.href} className="block rounded-xl px-3 py-2 text-sm text-ink-soft hover:bg-accent-soft hover:text-ink">
                          {c.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 whitespace-nowrap xl:flex">
          <ThemeToggle />
          {navigation.signIn.enabled && (
            <Link href={navigation.signIn.href} className="rounded-full px-4 py-2 text-sm font-semibold text-accent hover:bg-accent-soft">
              {navigation.signIn.label}
            </Link>
          )}
          {navigation.register.enabled && (
            <Link
              href={navigation.register.href}
              className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brown-900/15 transition hover:bg-brand-dark"
            >
              {navigation.register.label}
            </Link>
          )}
        </div>

        <ThemeToggle className="ml-auto xl:hidden" />
        <button
          type="button"
          className="grid h-11 w-11 place-items-center rounded-xl text-ink hover:bg-slate-50 xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        // Hangs from the header. "fixed" would not work here: the header's backdrop-blur makes the
        // browser measure it from the 64px header instead of the screen, which squashes the menu.
        <div
          id="mobile-menu"
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
          className="absolute inset-x-0 top-full h-[calc(100dvh-64px)] overflow-y-auto overscroll-contain border-t border-slate-100 bg-surface px-4 pb-10 pt-4 sm:h-[calc(100dvh-72px)] sm:px-6 xl:hidden"
        >
          <nav className="space-y-1" aria-label="Mobile">
            {items
              .filter((i) => i.showOnMobile)
              .map((item) => {
                const children = item.children.filter((c) => c.enabled);
                return (
                  <div key={item.id}>
                    <Link
                      href={item.href}
                      className={cn(
                        "block rounded-2xl px-4 py-3 text-base font-semibold",
                        isActive(pathname, item.href) ? "bg-accent-soft text-accent" : "text-ink hover:bg-slate-50"
                      )}
                    >
                      {item.label}
                    </Link>
                    {children.length > 0 && (
                      <div className="ml-4 border-l border-slate-100 pl-2">
                        {children.map((c) => (
                          <Link key={c.id} href={c.href} className="block rounded-xl px-4 py-2.5 text-sm text-ink-soft hover:bg-slate-50">
                            {c.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </nav>
          <div className="mt-6 grid gap-3">
            {navigation.register.enabled && (
              <Link href={navigation.register.href} className="rounded-2xl bg-brand px-4 py-3.5 text-center font-semibold text-white">
                {navigation.register.label}
              </Link>
            )}
            {navigation.signIn.enabled && (
              <Link href={navigation.signIn.href} className="rounded-2xl border border-slate-200 px-4 py-3.5 text-center font-semibold text-accent">
                {navigation.signIn.label}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
