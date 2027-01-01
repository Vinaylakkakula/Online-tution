"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Inbox, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const inputCls =
  "block w-full rounded-xl border border-slate-200 bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/10 disabled:bg-slate-50 disabled:text-slate-500";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className }: { title?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = "blue" | "teal" | "purple" | "yellow" | "red";
/** Soft coloured squares behind icons. */
export const TILE: Record<Tone, string> = { blue: "text-accent bg-accent-soft", teal: "text-moss bg-moss-soft", purple: "text-plum bg-plum-soft", yellow: "text-gold-ink bg-gold-soft", red: "text-red-600 bg-red-50" };

/** One number. With `href` the whole card opens the page behind it. */
export function Stat({ label, value, hint, tone = "blue", icon: Icon, href }: { label: string; value: React.ReactNode; hint?: string; tone?: Tone; icon?: LucideIcon; href?: string }) {
  const look = "flex h-full flex-col rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm sm:p-5";
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-ink-soft">{label}</span>
        {Icon ? (
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", TILE[tone])}><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
        ) : (
          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full bg-current", TILE[tone].split(" ")[0])} aria-hidden="true" />
        )}
      </span>
      <span className="mt-2 block font-display text-2xl font-semibold text-ink sm:text-3xl">{value}</span>
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={cn(look, "transition hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-md motion-reduce:transform-none")}>{body}</Link>
  ) : (
    <div className={look}>{body}</div>
  );
}

export function Btn({
  children,
  variant = "primary",
  size = "md",
  loading,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" | "success"; size?: "sm" | "md"; loading?: boolean }) {
  const variants = {
    primary: "bg-brand text-white hover:bg-brand-dark shadow-sm",
    secondary: "bg-surface text-ink ring-1 ring-slate-200 hover:bg-slate-50",
    ghost: "text-ink-soft hover:bg-slate-100 hover:text-ink",
    danger: "bg-red-600 text-white hover:bg-red-700",
    success: "bg-moss-fill text-white hover:bg-moss-dark",
  };
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm",
        variants[variant],
        className
      )}
    >
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, help, error, children, className }: { label: string; help?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      {children}
      {help && !error && <span className="mt-1 block text-xs text-ink-soft">{help}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "blue" | "yellow" | "red" | "purple" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-accent-soft text-accent",
    yellow: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700",
    purple: "bg-plum-soft text-plum",
  };
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

/** Grey shapes where the content will be, which feels quicker than a spinner. */
export function Loading({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="space-y-3 py-2" role="status">
      <span className="sr-only">{label}</span>
      {["w-full", "w-full", "w-2/3"].map((w, i) => (
        <span key={i} className={cn("block h-20 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none", w)} style={{ animationDelay: `${i * 120}ms` }} aria-hidden="true" />
      ))}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-800" role="alert">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="flex-1">
        <p className="font-semibold">Something went wrong</p>
        <p className="mt-0.5">{message}</p>
      </div>
      {onRetry && (
        <Btn size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Btn>
      )}
    </div>
  );
}

export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-surface/60 px-6 py-10 text-center">
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent">{icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}</div>
      <p className="font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 text-sm text-ink-soft">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Lightweight modal dialog (focus stays inside; Esc closes). */
export function Modal({ open, onClose, title, children, footer, wide, full }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; full?: boolean }) {
  if (!open) return null;
  return (
    <div className="m-fade fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className={cn("m-dialog flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-surface shadow-2xl sm:rounded-2xl", full ? "sm:max-w-7xl" : wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-slate-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

/** Confirmation dialog for irreversible or public-facing actions. */
export function useConfirm() {
  const [state, setState] = useState<{ title: string; message: React.ReactNode; confirmLabel: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirm = (opts: { title: string; message: React.ReactNode; confirmLabel?: string; danger?: boolean }) =>
    new Promise<boolean>((resolve) => setState({ confirmLabel: "Confirm", ...opts, resolve }));
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const dialog = state ? (
    <Modal
      open
      onClose={() => close(false)}
      title={state.title}
      footer={
        <>
          <Btn variant="secondary" onClick={() => close(false)}>Cancel</Btn>
          <Btn variant={state.danger ? "danger" : "primary"} onClick={() => close(true)} autoFocus>
            {state.confirmLabel}
          </Btn>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-ink-soft">{state.message}</div>
    </Modal>
  ) : null;
  return { confirm, dialog };
}

export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-100">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-soft">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-3 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-surface">{children}</tbody>
      </table>
      {empty && <p className="bg-surface px-4 py-8 text-center text-sm text-ink-soft">Nothing here yet.</p>}
    </div>
  );
}

export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => <td className={cn("px-4 py-3 align-top", className)}>{children}</td>;

export function errorText(e: unknown): string {
  return e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Something went wrong.";
}
