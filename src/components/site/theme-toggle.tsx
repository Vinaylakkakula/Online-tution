"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { PALETTES, isMode, isPalette, type PaletteId, type ThemeMode } from "@/lib/palettes";

const MODES = [
  { id: "system", label: "System", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
] as const;
const DARK = "(prefers-color-scheme: dark)";

function current(): { mode: ThemeMode; color: PaletteId } {
  const d = document.documentElement.dataset;
  return { mode: isMode(d.mode) ? d.mode : "light", color: isPalette(d.color) ? d.color : "chocolate" };
}

function apply(mode: ThemeMode, color: PaletteId) {
  const d = document.documentElement.dataset;
  d.mode = mode;
  d.theme = mode === "system" ? (window.matchMedia(DARK).matches ? "dark" : "light") : mode;
  if (color === "chocolate") delete d.color;
  else d.color = color;
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing: the choice lasts for this page only.
  }
}

/** Palette button with the light/dark and colour choices. The choice is kept on this device. */
export function ThemeToggle({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<{ mode: ThemeMode; color: PaletteId } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const device = window.matchMedia(DARK);
    const onDevice = () => {
      const now = current();
      if (now.mode === "system") apply("system", now.color);
    };
    // Another tab changed the theme.
    const onStorage = (e: StorageEvent) => {
      const now = current();
      if (e.key === "theme" && isMode(e.newValue)) apply(e.newValue, now.color);
      if (e.key === "theme-color" && isPalette(e.newValue)) apply(now.mode, e.newValue);
      setChosen(current());
    };
    device.addEventListener("change", onDevice);
    window.addEventListener("storage", onStorage);
    return () => {
      device.removeEventListener("change", onDevice);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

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

  function toggle() {
    setChosen(current());
    setOpen((v) => !v);
  }
  function pick(next: Partial<{ mode: ThemeMode; color: PaletteId }>) {
    const now = { ...current(), ...next };
    apply(now.mode, now.color);
    if (next.mode) remember("theme", next.mode);
    if (next.color) remember("theme-color", next.color);
    setChosen(now);
  }

  const option = (on: boolean) =>
    cn(
      "flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors",
      on ? "border-accent bg-accent-soft text-accent" : "border-slate-200 text-ink hover:bg-slate-50"
    );

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label="Change theme and colour"
        className="grid h-10 w-10 place-items-center rounded-full text-ink-soft hover:bg-slate-50 hover:text-ink"
      >
        <Palette className="h-[19px] w-[19px]" aria-hidden="true" />
      </button>
      {open && chosen && (
        <div className="on-page m-drop absolute -right-14 top-full z-50 mt-2 max-h-[calc(100dvh-90px)] w-[min(19rem,calc(100vw-5rem))] overflow-y-auto whitespace-normal rounded-2xl border border-slate-200 bg-surface p-4 text-left shadow-2xl shadow-slate-900/20 xl:right-0">
          <div role="group" aria-labelledby="theme-mode">
            <p id="theme-mode" className="mb-2 text-sm font-semibold text-ink-soft">Theme</p>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map((m) => (
                <button key={m.id} type="button" aria-pressed={chosen.mode === m.id} onClick={() => pick({ mode: m.id })} className={cn(option(chosen.mode === m.id), "flex-col justify-center gap-1 px-1 py-2")}>
                  <m.icon className="h-4 w-4" aria-hidden="true" />
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-labelledby="theme-colour" className="mt-4">
            <p id="theme-colour" className="mb-2 text-sm font-semibold text-ink-soft">Colour</p>
            <div className="grid grid-cols-2 gap-2">
              {PALETTES.map((p) => (
                <button key={p.id} type="button" aria-pressed={chosen.color === p.id} onClick={() => pick({ color: p.id })} className={option(chosen.color === p.id)}>
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ring-1 ring-white/40" style={{ background: p.swatch }} aria-hidden="true">
                    {chosen.color === p.id && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
