import { cn } from "@/lib/utils";
import type { Contact } from "@/lib/cms/types";

// Simple monochrome glyphs (lucide no longer ships brand logos).
const PATHS: Record<string, string> = {
  facebook: "M14 8h3V4h-3c-2.8 0-4 1.8-4 4.2V10H7v4h3v8h4v-8h3l1-4h-4V8.6c0-.4.3-.6.6-.6H14Z",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-1.8a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z",
  youtube: "M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z",
  linkedin: "M5 3.5A2 2 0 1 1 5 7.5a2 2 0 0 1 0-4ZM3.3 9h3.4v11.5H3.3V9Zm5.6 0h3.3v1.6c.5-.9 1.6-1.9 3.4-1.9 3.6 0 4.2 2.3 4.2 5.4v6.4h-3.4v-5.7c0-1.4 0-3.1-1.9-3.1s-2.2 1.5-2.2 3v5.8H8.9V9Z",
  x: "M17.5 3h3.2l-7 8 8.2 10h-6.4l-5-6.3L4.7 21H1.5l7.5-8.6L1.2 3h6.5l4.5 5.8L17.5 3Zm-1.1 16.2h1.8L6.7 4.7H4.8l11.6 14.5Z",
};
const LABELS: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", linkedin: "LinkedIn", x: "X" };

export function SocialLinks({ social, className, dark }: { social: Contact["social"]; className?: string; dark?: boolean }) {
  const entries = Object.entries(social ?? {}).filter(([k, v]) => v && PATHS[k]);
  if (!entries.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {entries.map(([k, v]) => (
        <li key={k}>
          <a
            href={v}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={LABELS[k]}
            className={cn(
              "grid h-10 w-10 place-items-center rounded-full transition",
              dark ? "bg-white/10 text-white hover:bg-white/20" : "bg-accent-soft text-accent hover:bg-accent-soft-2"
            )}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
              <path d={PATHS[k]} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
