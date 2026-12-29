"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Pencil, Plus, Trash2, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASS_OPTIONS, SECTION_LABELS, type DestinationGroup, type Field, type Option, type OptionSource } from "@/lib/cms/fields";
import type { NavChild } from "@/lib/cms/types";
import { inputCls } from "@/components/portal/ui";
import { DestinationField, findDestination } from "./destination-field";
import { ImageField } from "./image-field";
import { VideoField } from "./video-field";

type Obj = Record<string, unknown>;
export type OptionSources = Partial<Record<OptionSource, Option[]>> & { destinations?: DestinationGroup[]; dropdowns?: Record<string, NavChild[]> };

function newId() {
  return Math.random().toString(36).slice(2, 10);
}

function emptyFor(fields: Field[]): Obj {
  const o: Obj = { id: newId() };
  for (const f of fields) {
    if (f.type === "toggle") o[f.name] = true;
    else if (f.type === "list" || f.type === "tags" || f.type === "multiselect") o[f.name] = [];
    else if (f.type === "link") o[f.name] = { label: "", href: "" };
    else if (f.type === "group") o[f.name] = emptyFor(f.fields);
    else if (f.type === "select") o[f.name] = f.options?.[0]?.value ?? "";
    else if (f.type === "number") o[f.name] = f.defaultValue ?? null;
    else if (f.type === "range" || f.type === "color") o[f.name] = f.defaultValue;
    else o[f.name] = "";
  }
  return o;
}

function optionsFor(f: { options?: Option[]; source?: OptionSource }, sources: OptionSources): Option[] {
  if (f.options) return f.options;
  if (f.source === "classes") return CLASS_OPTIONS;
  return (f.source && sources[f.source]) || [];
}

function TagsInput({ value, onChange, max }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v || value.includes(v) || (max && value.length >= max)) return;
    onChange([...value, v]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((t, i) => (
          <span key={i} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 text-xs font-semibold text-accent">
            {t}
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-surface" aria-label={`Remove ${t}`}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Type and press Enter"
          className={inputCls}
        />
        <button type="button" onClick={add} className="rounded-xl bg-slate-100 px-3 text-sm font-semibold text-ink hover:bg-slate-200">
          Add
        </button>
      </div>
    </div>
  );
}

function ListField({ f, value, onChange, sources, errors, path, auto = [] }: { f: Extract<Field, { type: "list" }>; auto?: NavChild[]; value: Obj[]; onChange: (v: Obj[]) => void; sources: OptionSources; errors: Set<string>; path: string }) {
  const [openIdx, setOpenIdx] = useState<number | null>(value.length === 1 ? 0 : null);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    setOpenIdx(openIdx === i ? j : openIdx);
  };
  const titleOf = (item: Obj, i: number) => {
    const raw = f.itemTitle ? item[f.itemTitle] : undefined;
    if (f.itemTitle === "key") return SECTION_LABELS[String(raw)] ?? String(raw);
    return (typeof raw === "string" && raw) || `Item ${i + 1}`;
  };
  /** The links the website fills in by itself, as an editable copy. */
  const copyOfAuto = () => auto.map((l) => ({ ...l, id: newId() }));
  return (
    <div className="space-y-2">
      {value.length === 0 && auto.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-sm text-ink-soft">These links are filled in automatically:</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {auto.map((l) => (
              <li key={l.id} className="rounded-full border border-slate-200 bg-surface px-3 py-1 text-xs font-semibold text-ink">{l.label}</li>
            ))}
          </ul>
          <button type="button" onClick={() => onChange(copyOfAuto())} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
            <Pencil className="h-4 w-4" aria-hidden="true" /> Edit these links
          </button>
        </div>
      )}
      {value.map((item, i) => {
        const isOpen = openIdx === i;
        const hidden = f.fixed && item.enabled === false;
        return (
          <div key={(item.id as string) || (item.key as string) || i} className={cn("rounded-xl border bg-surface", isOpen ? "border-accent/30 shadow-sm" : "border-slate-200")}>
            <div className="flex items-center gap-1 px-2 py-1.5">
              <button type="button" onClick={() => setOpenIdx(isOpen ? null : i)} className="flex flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-ink hover:bg-slate-50" aria-expanded={isOpen}>
                {isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                <span className={cn("truncate", hidden && "text-slate-400 line-through")}>{titleOf(item, i)}</span>
                {hidden && <span className="text-xs font-normal text-slate-400">(hidden)</span>}
              </button>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-slate-100 disabled:opacity-30" aria-label="Move up">
                <ArrowUp className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} className="grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-slate-100 disabled:opacity-30" aria-label="Move down">
                <ArrowDown className="h-4 w-4" />
              </button>
              {!f.fixed && (
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-lg text-red-500 hover:bg-red-50" aria-label="Remove">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            {isOpen && (
              <div className="border-t border-slate-100 p-4">
                <FieldGrid fields={f.fields} value={item} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} sources={sources} errors={errors} path={`${path}.${i}`} />
              </div>
            )}
          </div>
        );
      })}
      {!f.fixed && (!f.maxItems || value.length < f.maxItems) && (
        <button
          type="button"
          onClick={() => {
            // Adding the first link keeps the automatic ones, so nothing disappears from the dropdown.
            const list = value.length ? value : copyOfAuto();
            onChange([...list, emptyFor(f.fields)]);
            setOpenIdx(list.length);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm font-semibold text-accent hover:bg-accent-soft"
        >
          <Plus className="h-4 w-4" /> {f.addLabel ?? "Add item"}
        </button>
      )}
      {value.length > 0 && auto.length > 0 && (
        <button type="button" onClick={() => onChange([])} className="ml-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-slate-100">
          <Undo2 className="h-4 w-4" aria-hidden="true" /> Use the automatic list again
        </button>
      )}
    </div>
  );
}

function SingleField({ f, value, onChange, onPick, sources, errors, path, auto }: { f: Field; auto?: NavChild[]; onPick?: (href: string, picked?: string) => void; value: unknown; onChange: (v: unknown) => void; sources: OptionSources; errors: Set<string>; path: string }) {
  const id = `f-${path.replace(/\./g, "-")}`;
  const invalid = errors.has(path);
  const label = (
    <span className="mb-1.5 block text-sm font-semibold text-ink">
      {f.label}
      {f.required && <span className="text-red-500"> *</span>}
    </span>
  );
  const help = f.help && <span className="mt-1 block text-xs text-ink-soft">{f.help}</span>;
  const cls = cn(inputCls, invalid && "border-red-400 ring-4 ring-red-100");

  switch (f.type) {
    case "text":
    case "url":
      if (f.type === "url" && f.pick)
        return (
          <div>
            <label htmlFor={id}>{label}</label>
            <DestinationField id={id} value={(value as string) ?? ""} onChange={onPick ?? onChange} groups={sources.destinations} className={cls} invalid={invalid} />
            {help}
          </div>
        );
    // falls through

    case "email":
    case "tel":
      return (
        <label htmlFor={id} className="block">
          {label}
          <input id={id} type={f.type === "text" ? "text" : f.type} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder ?? (f.type === "url" ? "/page or https://..." : undefined)} maxLength={f.type === "text" ? f.maxLength : undefined} className={cls} aria-invalid={invalid} />
          {help}
        </label>
      );
    case "textarea":
      return (
        <label htmlFor={id} className="block">
          {label}
          <textarea id={id} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} rows={f.rows ?? 3} maxLength={f.maxLength} placeholder={f.placeholder} className={cls} aria-invalid={invalid} />
          {f.maxLength && <span className="mt-1 block text-right text-[11px] text-slate-400">{String(value ?? "").length}/{f.maxLength}</span>}
          {help}
        </label>
      );
    case "number":
      return (
        <label htmlFor={id} className="block">
          {label}
          <input id={id} type="number" inputMode="decimal" value={value == null ? "" : String(value)} min={f.min} max={f.max} step={f.step ?? "any"} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} className={cls} aria-invalid={invalid} />
          {help}
        </label>
      );
    case "range": {
      const n = typeof value === "number" ? value : f.defaultValue;
      return (
        <label htmlFor={id} className="block">
          <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold text-ink">
            {f.label}
            <output className="tabular-nums text-ink-soft">{`${Number(n.toFixed(2))}${f.unit ?? ""}`}</output>
          </span>
          <input id={id} type="range" min={f.min} max={f.max} step={f.step ?? 1} value={n} onChange={(e) => onChange(Number(e.target.value))} className="h-6 w-full cursor-pointer accent-accent" />
          {help}
        </label>
      );
    }
    case "color": {
      const c = typeof value === "string" && value ? value : f.defaultValue;
      return (
        <div>
          <label htmlFor={id}>{label}</label>
          <div className="flex gap-2">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(c) ? c : f.defaultValue} onChange={(e) => onChange(e.target.value)} aria-label={`${f.label} picker`} className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-surface p-1" />
            <input id={id} value={c} maxLength={7} onChange={(e) => onChange(e.target.value)} className={cls} spellCheck={false} />
          </div>
          {help}
        </div>
      );
    }
    case "video":
      return (
        <div>
          {label}
          <VideoField value={(value as string) ?? ""} onChange={onChange} folder={f.folder} />
          {help}
        </div>
      );
    case "date":
      return (
        <label htmlFor={id} className="block">
          {label}
          <input id={id} type="date" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || null)} className={cls} />
          {help}
        </label>
      );
    case "toggle":
      return (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <span className="relative mt-0.5 inline-flex shrink-0">
            <input type="checkbox" className="peer sr-only" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
            <span className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-moss-fill peer-focus-visible:ring-4 peer-focus-visible:ring-accent/20" />
            <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow transition peer-checked:translate-x-5" />
          </span>
          <span className="text-sm font-semibold text-ink">
            {f.label}
            {f.help && <span className="block text-xs font-normal text-ink-soft">{f.help}</span>}
          </span>
        </label>
      );
    case "select": {
      const opts = optionsFor(f, sources);
      return (
        <label htmlFor={id} className="block">
          {label}
          <select id={id} value={value == null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)} className={cls}>
            {(f.allowEmpty || !f.options) && <option value="">{f.allowEmpty ? "None" : "Select..."}</option>}
            {opts.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          {help}
        </label>
      );
    }
    case "multiselect": {
      const opts = optionsFor(f, sources);
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">
            {f.label}
            {f.required && <span className="text-red-500"> *</span>}
          </legend>
          {opts.length === 0 ? (
            <p className="text-xs text-ink-soft">No options yet.</p>
          ) : (
            <div className={cn("flex flex-wrap gap-2 rounded-xl p-0.5", invalid && "ring-4 ring-red-100")}>
              {opts.map((o) => {
                const on = arr.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onChange(on ? arr.filter((x) => x !== o.value) : [...arr, o.value])}
                    className={cn("rounded-full px-3 py-1.5 text-xs font-semibold transition", on ? "bg-brand text-white" : "bg-slate-100 text-ink-soft hover:bg-slate-200")}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          )}
          {help}
        </fieldset>
      );
    }
    case "tags":
      return (
        <div>
          {label}
          <TagsInput value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} max={f.maxItems} />
          {help}
        </div>
      );
    case "image":
      return (
        <div>
          {label}
          <ImageField value={(value as string) ?? ""} onChange={onChange} folder={f.folder} />
          {help}
        </div>
      );
    case "link": {
      const v = (value as { label?: string; href?: string }) ?? {};
      return (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">
            {f.label}
            {f.required && <span className="text-red-500"> *</span>}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={v.label ?? ""} onChange={(e) => onChange({ ...v, label: e.target.value })} placeholder="Button text" className={cls} aria-label={`${f.label} text`} />
            <DestinationField value={v.href ?? ""} onChange={(href) => onChange({ ...v, href })} groups={sources.destinations} className={cls} label={`${f.label} destination`} />
          </div>
          {help}
        </fieldset>
      );
    }
    case "group":
      return (
        <fieldset className="rounded-2xl border border-slate-200 p-4">
          <legend className="px-1 font-display text-base font-semibold text-ink">{f.label}</legend>
          {f.help && <p className="mb-3 text-xs text-ink-soft">{f.help}</p>}
          <FieldGrid fields={f.fields} value={(value as Obj) ?? {}} onChange={onChange} sources={sources} errors={errors} path={path} />
        </fieldset>
      );
    case "list":
      return (
        <fieldset>
          <legend className="mb-1 font-display text-base font-semibold text-ink">{f.label}</legend>
          {f.help && <p className="mb-2 text-xs text-ink-soft">{f.help}</p>}
          <ListField f={f} value={Array.isArray(value) ? (value as Obj[]) : []} onChange={onChange} sources={sources} errors={errors} path={path} auto={auto} />
        </fieldset>
      );
  }
}

/** Renders a set of CMS fields in a responsive grid. */
export function FieldGrid({ fields, value, onChange, sources, errors = new Set(), path = "" }: { fields: Field[]; value: Obj; onChange: (v: Obj) => void; sources: OptionSources; errors?: Set<string>; path?: string }) {
  /** Choosing a destination also names the link, until the admin has given it a name of their own. */
  const pick = (name: string) => (href: string, picked?: string) => {
    const old = findDestination(sources.destinations ?? [], String(value?.[name] ?? ""))?.label;
    const rename = picked && "label" in (value ?? {}) && (!value.label || value.label === old);
    onChange({ ...value, [name]: href, ...(rename ? { label: picked } : {}) });
  };
  const auto = value?.auto === false ? undefined : sources.dropdowns?.[String(value?.href ?? "")];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => (
        <div key={f.name} className={f.half ? "" : "sm:col-span-2"}>
          <SingleField f={f} value={value?.[f.name]} onChange={(v) => onChange({ ...value, [f.name]: v })} onPick={pick(f.name)} auto={f.type === "list" && f.autoFill ? auto : undefined} sources={sources} errors={errors} path={path ? `${path}.${f.name}` : f.name} />
        </div>
      ))}
    </div>
  );
}
