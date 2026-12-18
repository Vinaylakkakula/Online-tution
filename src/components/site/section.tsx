import { cn } from "@/lib/utils";
import type { Background } from "@/lib/cms/types";

const BG: Record<string, string> = {
  white: "bg-white",
  sky: "bg-[#e9f5ff]",
  mint: "bg-[#e7f8f3]",
  lavender: "bg-[#f1edff]",
  sun: "bg-[#fff7dc]",
  peach: "bg-[#fff0e7]",
  blue: "bg-[#1a3da3] text-white",
};

export function Section({
  id,
  background = "white",
  title,
  subtitle,
  eyebrow,
  children,
  className,
  align = "center",
}: {
  id?: string;
  background?: Background | string;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  children: React.ReactNode;
  className?: string;
  align?: "center" | "left";
}) {
  const dark = background === "blue";
  return (
    <section id={id} className={cn("relative py-16 sm:py-20", BG[background] ?? BG.white, className)}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {(title || subtitle) && (
          <div className={cn("mb-10 sm:mb-12 max-w-2xl", align === "center" ? "mx-auto text-center" : "")}>
            {eyebrow && (
              <p className={cn("mb-2 text-sm font-semibold uppercase tracking-wider", dark ? "text-sky-200" : "text-[#2453d6]")}>{eyebrow}</p>
            )}
            {title && <h2 className={cn("font-display text-3xl font-semibold sm:text-4xl", dark ? "text-white" : "text-ink")}>{title}</h2>}
            {subtitle && <p className={cn("mt-3 text-base sm:text-lg", dark ? "text-blue-100" : "text-ink-soft")}>{subtitle}</p>}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

export function PageHero({ title, intro, eyebrow, children }: { title: string; intro?: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-[#e9f5ff]">
      <div className="absolute inset-0 bg-dots opacity-60" aria-hidden="true" />
      <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#ffcf4a]/30 blur-2xl" aria-hidden="true" />
      <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-[#6d4ef0]/15 blur-2xl" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-4 py-14 text-center sm:px-6 sm:py-20 lg:px-8">
        {eyebrow && <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#2453d6]">{eyebrow}</p>}
        <h1 className="font-display text-4xl font-semibold text-ink sm:text-5xl">{title}</h1>
        {intro && <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-soft">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export function EmptyState({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-dashed border-slate-200 bg-white/70 p-10 text-center">
      <p className="font-display text-xl font-semibold text-ink">{title}</p>
      {text && <p className="mt-2 text-ink-soft">{text}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
