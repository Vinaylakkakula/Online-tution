"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TILE, type Tone } from "./ui";

const greeting = (h: number) => (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");

/** The welcome banner on each dashboard's first page. The date is read on the device, never at build time. */
export function Welcome({ name, children, aside }: { name?: string; children?: React.ReactNode; aside?: React.ReactNode }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  return (
    <section className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark to-brand p-6 text-white shadow-lg shadow-slate-900/10 sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-gold/25 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-white/10 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="min-h-5 text-sm text-white/80">{now?.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{now ? greeting(now.getHours()) : "Welcome"}{name ? `, ${name.split(" ")[0]}` : ""}</h1>
          {children}
        </div>
        {aside && <div className="w-full shrink-0 lg:w-80">{aside}</div>}
      </div>
    </section>
  );
}

/** Big buttons for what people do most. */
export function QuickLinks({ items, label }: { items: { href: string; label: string; icon: LucideIcon; tone: Tone }[]; label: string }) {
  return (
    <nav aria-label={label}>
      <ul className="grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-6">
        {items.map((i) => (
          <li key={i.href + i.label}>
            <Link href={i.href} className="group flex h-full flex-col items-center gap-2.5 rounded-2xl border border-slate-100 bg-surface px-2 py-4 text-center text-xs font-semibold text-ink shadow-sm transition hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-md motion-reduce:transform-none sm:text-sm">
              <span className={cn("grid h-12 w-12 place-items-center rounded-2xl transition group-hover:scale-105 motion-reduce:transform-none", TILE[i.tone])}>
                <i.icon className="h-6 w-6" aria-hidden="true" />
              </span>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export const MoreLink = ({ href, children = "View all" }: { href: string; children?: React.ReactNode }) => (
  <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-accent hover:underline">
    {children} <ArrowRight className="h-4 w-4" aria-hidden="true" />
  </Link>
);

/** One line of a list: picture, two lines of text, something on the right. */
export function Line({ icon: Icon, tone = "blue", title, text, children, href, lead }: { icon?: LucideIcon; tone?: Tone; title: React.ReactNode; text?: React.ReactNode; children?: React.ReactNode; href?: string; lead?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      {lead ?? (Icon && <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", TILE[tone])}><Icon className="h-5 w-5" aria-hidden="true" /></span>)}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{href ? <Link href={href} className="hover:text-accent hover:underline">{title}</Link> : title}</p>
        {text && <p className="truncate text-xs text-ink-soft">{text}</p>}
      </div>
      {children}
    </li>
  );
}

/** A small calendar leaf, so the day is seen before the words are read. */
export function DayLeaf({ date }: { date: string }) {
  const d = new Date(date);
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-center leading-none text-accent" aria-hidden="true">
      <span>
        <span className="block text-base font-bold">{d.getDate()}</span>
        <span className="block text-[10px] font-semibold uppercase">{d.toLocaleDateString("en-IN", { month: "short" })}</span>
      </span>
    </span>
  );
}

export const Quiet = ({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) => (
  <p className="flex flex-col items-center gap-2 py-6 text-center text-sm text-ink-soft">
    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-50 text-slate-400"><Icon className="h-5 w-5" aria-hidden="true" /></span>
    {children}
  </p>
);
