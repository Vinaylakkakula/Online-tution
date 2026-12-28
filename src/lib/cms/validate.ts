import type { Field } from "./fields";

type Obj = Record<string, unknown>;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEL_RE = /^\+?[0-9 ()-]{6,20}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Allow site-relative paths, anchors, http(s), mailto and tel links only. */
export function isSafeHref(v: string): boolean {
  if (!v) return true;
  if (v.startsWith("/") && !v.startsWith("//")) return true;
  if (v.startsWith("#")) return true;
  return /^(https?:\/\/[^\s]+|mailto:[^\s]+|tel:[+0-9 ()-]+)$/i.test(v);
}

export function isSafeImageUrl(v: string): boolean {
  if (!v) return true;
  return /^https:\/\/[^\s"'<>]+$/i.test(v) || (v.startsWith("/") && !v.startsWith("//"));
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : v == null ? "" : String(v).trim().slice(0, max));

function defaultMax(f: Field): number {
  if (f.type === "textarea") return f.maxLength ?? 5000;
  if (f.type === "text") return f.maxLength ?? 300;
  return 2000;
}

/**
 * Keep only known fields and coerce them to the expected type.
 * Problems that make a value unusable (unsafe link, bad e-mail...) are collected in `problems`.
 */
export function sanitize(fields: Field[], input: unknown, problems: string[] = [], prefix = ""): Obj {
  const src: Obj = input && typeof input === "object" && !Array.isArray(input) ? (input as Obj) : {};
  const out: Obj = {};
  for (const f of fields) {
    const label = prefix ? `${prefix} › ${f.label}` : f.label;
    const v = src[f.name];
    switch (f.type) {
      case "text":
      case "textarea": {
        const s = str(v, defaultMax(f));
        if (f.type === "text" && f.pattern === "slug" && s && !SLUG_RE.test(s)) problems.push(`${label}: use lower-case letters, numbers and dashes only.`);
        out[f.name] = s;
        break;
      }
      case "url": {
        const s = str(v, 2000);
        if (!isSafeHref(s)) problems.push(`${label}: enter a page path like /courses or a full https:// address.`);
        out[f.name] = isSafeHref(s) ? s : "";
        break;
      }
      case "email": {
        const s = str(v, 200);
        if (s && !EMAIL_RE.test(s)) problems.push(`${label}: enter a valid e-mail address.`);
        out[f.name] = s;
        break;
      }
      case "tel": {
        const s = str(v, 20);
        if (s && !TEL_RE.test(s)) problems.push(`${label}: enter a valid phone number.`);
        out[f.name] = s;
        break;
      }
      case "video":
      case "image": {
        const s = str(v, 2000);
        if (!isSafeImageUrl(s)) problems.push(`${label}: files must be uploaded or use an https:// address.`);
        out[f.name] = isSafeImageUrl(s) ? s : "";
        break;
      }
      case "number": {
        if (v === "" || v == null) {
          out[f.name] = f.defaultValue ?? null;
        } else {
          const n = Number(v);
          if (!Number.isFinite(n)) {
            problems.push(`${label}: enter a number.`);
            out[f.name] = f.defaultValue ?? null;
          } else {
            if (f.min != null && n < f.min) problems.push(`${label}: must be at least ${f.min}.`);
            if (f.max != null && n > f.max) problems.push(`${label}: must be at most ${f.max}.`);
            out[f.name] = n;
          }
        }
        break;
      }
      case "range": {
        const n = v === "" || v == null ? f.defaultValue : Number(v);
        out[f.name] = Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, n)) : f.defaultValue;
        break;
      }
      case "color": {
        const s = str(v, 7);
        if (s && !/^#[0-9a-f]{6}$/i.test(s)) problems.push(`${label}: choose a colour.`);
        out[f.name] = /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : f.defaultValue;
        break;
      }
      case "date": {
        const s = str(v, 10);
        if (s && !DATE_RE.test(s)) problems.push(`${label}: enter a valid date.`);
        out[f.name] = s && DATE_RE.test(s) ? s : null;
        break;
      }
      case "toggle":
        out[f.name] = v === true || v === "true";
        break;
      case "select": {
        const s = v == null ? "" : String(v);
        if (f.options && s && !f.options.some((o) => o.value === s)) {
          problems.push(`${label}: choose one of the listed options.`);
          out[f.name] = f.allowEmpty ? null : f.options[0]?.value ?? "";
        } else {
          out[f.name] = s === "" ? (f.allowEmpty ? null : f.options?.[0]?.value ?? "") : s;
        }
        break;
      }
      case "multiselect": {
        const arr = Array.isArray(v) ? v.map(String) : [];
        out[f.name] = Array.from(new Set(f.options ? arr.filter((x) => f.options!.some((o) => o.value === x)) : arr)).slice(0, 50);
        break;
      }
      case "tags": {
        const arr = Array.isArray(v) ? v.map((x) => str(x, 120)).filter(Boolean) : [];
        out[f.name] = arr.slice(0, f.maxItems ?? 20);
        break;
      }
      case "link": {
        const o = (v && typeof v === "object" ? v : {}) as Obj;
        const href = str(o.href, 2000);
        if (!isSafeHref(href)) problems.push(`${label}: enter a page path like /register or a full https:// address.`);
        out[f.name] = { label: str(o.label, 60), href: isSafeHref(href) ? href : "" };
        break;
      }
      case "group":
        out[f.name] = sanitize(f.fields, v, problems, label);
        break;
      case "list": {
        const arr = Array.isArray(v) ? v : [];
        out[f.name] = arr.slice(0, f.maxItems ?? 50).map((item, i) => {
          const clean = sanitize(f.fields, item, problems, `${label} #${i + 1}`);
          // keep identifiers used by some lists (navigation ids, section keys)
          const raw = (item && typeof item === "object" ? item : {}) as Obj;
          if (typeof raw.id === "string") clean.id = raw.id.slice(0, 64);
          if (typeof raw.key === "string") clean.key = raw.key.slice(0, 64);
          return clean;
        });
        break;
      }
    }
  }
  return out;
}

/** Required-field check, used before publishing. Returns readable messages. */
export function findMissing(fields: Field[], data: unknown, prefix = ""): string[] {
  const src = (data && typeof data === "object" ? data : {}) as Obj;
  const out: string[] = [];
  for (const f of fields) {
    const label = prefix ? `${prefix} › ${f.label}` : f.label;
    const v = src[f.name];
    if (f.type === "group") {
      out.push(...findMissing(f.fields, v, label));
      continue;
    }
    if (f.type === "list") {
      (Array.isArray(v) ? v : []).forEach((item, i) => out.push(...findMissing(f.fields, item, `${label} #${i + 1}`)));
      if (f.required && (!Array.isArray(v) || v.length === 0)) out.push(`${label} needs at least one item.`);
      continue;
    }
    if (!f.required) continue;
    const empty =
      v == null ||
      (typeof v === "string" && v.trim() === "") ||
      (Array.isArray(v) && v.length === 0) ||
      (f.type === "link" && (!(v as Obj).label || !(v as Obj).href));
    if (empty) out.push(`${label} is required.`);
  }
  return out;
}
