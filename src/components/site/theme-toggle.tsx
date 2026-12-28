"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** Light/dark switch. Both icons are rendered and CSS shows the right one, so there is no hydration mismatch. */
export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private browsing: the choice lasts for this page only.
    }
  }
  return (
    <button type="button" onClick={toggle} className={cn("theme-toggle grid h-10 w-10 place-items-center rounded-full text-ink-soft hover:bg-slate-50 hover:text-ink", className)} aria-label="Switch between light and dark theme">
      <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
      <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  );
}
