import starter from "./starter-content.json";
import { SECTION_KEYS, type DocumentKey, type DocumentMap, type HomeSection } from "./types";

// Pure helpers shared by the server (public pages) and the admin editor.

export const STARTER_DOCS = starter.documents as unknown as DocumentMap;

/** Fill keys that are missing (undefined) from the starter shape; never overwrite admin values. */
function fillMissing<T>(value: unknown, shape: T): T {
  if (value === undefined || value === null) return shape;
  if (Array.isArray(shape)) return (Array.isArray(value) ? value : shape) as T;
  if (shape && typeof shape === "object") {
    const src = (typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = { ...src };
    for (const [k, v] of Object.entries(shape as Record<string, unknown>)) out[k] = fillMissing(src[k], v);
    return out as T;
  }
  return (typeof value === typeof shape ? value : shape) as T;
}

function normaliseHomeSections(sections: HomeSection[]): HomeSection[] {
  const seen = new Set<string>();
  const out = sections.filter((s) => SECTION_KEYS.includes(s.key) && !seen.has(s.key) && seen.add(s.key));
  for (const key of SECTION_KEYS) {
    if (!seen.has(key)) out.push({ key, enabled: false, background: "white", title: "", subtitle: "" });
  }
  return out;
}

export function normaliseDocument<K extends DocumentKey>(key: K, data: unknown): DocumentMap[K] {
  let source = data;
  if (key === "homepage" && data && typeof data === "object" && !("trust" in data)) {
    // Trust indicators used to be part of the hero text.
    const old = (data as { hero?: { trustIndicators?: unknown } }).hero?.trustIndicators;
    if (Array.isArray(old)) source = { ...data, trust: { show: true, items: old } };
  }
  const doc = structuredClone(fillMissing(source, STARTER_DOCS[key]));
  if (key === "homepage") {
    const home = doc as DocumentMap["homepage"];
    home.sections = normaliseHomeSections(home.sections);
  }
  if (key === "navigation") for (const item of (doc as DocumentMap["navigation"]).items) item.auto ??= true;
  if (key === "website_settings") {
    const settings = doc as DocumentMap["website_settings"];
    settings.registerPopup ??= true;
    settings.showSubjects ??= true;
  }
  return doc;
}

