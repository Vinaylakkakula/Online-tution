import Link from "next/link";
import { cn } from "@/lib/utils";

/** Site logo: the uploaded logo if set, otherwise a friendly built-in mark. */
export function Logo({ name, logoUrl, logoAlt, tagline, light, plate, className }: { name: string; logoUrl?: string; logoAlt?: string; tagline?: string; light?: boolean; plate?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)} aria-label={`${name} home`}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={logoAlt || name} className={cn("h-10 w-auto max-w-[160px] object-contain", plate && "h-12 rounded-xl bg-brand p-1 shadow-md shadow-brown-900/20")} />
      ) : (
        <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-brand shadow-md shadow-brown-900/20" aria-hidden="true">
          <svg viewBox="0 0 32 32" className="h-6 w-6">
            <path d="M6 10.5 16 6l10 4.5-10 4.5L6 10.5Z" fill="#fff" />
            <path d="M10 13v5.2c0 1.8 2.7 3.3 6 3.3s6-1.5 6-3.3V13l-6 2.7L10 13Z" className="fill-gold-light" />
            <circle cx="25" cy="17" r="1.6" className="fill-sand" />
            <path d="M25 11v6" className="stroke-sand" strokeWidth="1.4" />
          </svg>
        </span>
      )}
      <span className="leading-tight">
        <span className={cn("block font-display text-lg font-semibold", light ? "text-white" : "text-ink")}>{name}</span>
        {tagline && <span className={cn("hidden text-xs sm:block", light ? "text-sand" : "text-ink-soft")}>{tagline}</span>}
      </span>
    </Link>
  );
}
