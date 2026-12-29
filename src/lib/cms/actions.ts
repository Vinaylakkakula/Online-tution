"use server";

// Server actions for the Website CMS. Every action:
//   1. re-checks on the server that the caller is an active administrator,
//   2. sanitises and validates input against the shared field definitions,
//   3. writes through the caller's own Supabase session (so RLS also applies),
//   4. returns { ok: false, error } on ANY failure - never a false success,
//   5. revalidates cached public pages after anything that changes the live site.

import { revalidatePath } from "next/cache";
import { requireAdmin, NotAuthorisedError } from "@/lib/auth/server";
import { COLLECTION_CONFIGS, DOCUMENT_CONFIGS, type DestinationGroup } from "./fields";
import { autoDropdowns, destinations } from "./menu";
import { getMenuContent } from "./queries";
import { findMissing, sanitize } from "./validate";
import { COLLECTION_KEYS, DOCUMENT_KEYS, type ActionResult, type CollectionKey, type DocumentKey, type EntityType, type NavChild } from "./types";

type Row = Record<string, unknown>;

function fail(e: unknown): { ok: false; error: string; details?: string[] } {
  if (e instanceof NotAuthorisedError) return { ok: false, error: e.message };
  const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Unexpected error";
  // Make common database errors readable.
  if (/duplicate key value.*slug/i.test(msg)) return { ok: false, error: "That URL name is already used by another item. Choose a different one." };
  if (/duplicate key/i.test(msg)) return { ok: false, error: "An item with the same value already exists." };
  if (/violates check constraint/i.test(msg)) return { ok: false, error: "Some values are not allowed. Please check the form.", details: [msg] };
  if (/row-level security|permission denied|42501/i.test(msg)) return { ok: false, error: "You do not have permission to do this." };
  return { ok: false, error: msg };
}

function assertDocument(key: string): asserts key is DocumentKey {
  if (!DOCUMENT_KEYS.includes(key as DocumentKey)) throw new Error(`Unknown page: ${key}`);
}
function assertCollection(table: string): asserts table is CollectionKey {
  if (!COLLECTION_KEYS.includes(table as CollectionKey)) throw new Error(`Unknown content type: ${table}`);
}

/** Purge every cached public page (navigation and footer appear on all of them). */
function revalidatePublicSite() {
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Reading (admin editor)
// ---------------------------------------------------------------------------
export type DocumentState = {
  draft: Row | null;
  published: Row | null;
  publishedAt: string | null;
  draftUpdatedAt: string | null;
};

export async function loadDocument(key: string): Promise<ActionResult<DocumentState>> {
  try {
    assertDocument(key);
    const { supabase } = await requireAdmin();
    const [pub, draft] = await Promise.all([
      supabase.from("site_content").select("data,published_at").eq("key", key).maybeSingle(),
      supabase.from("cms_drafts").select("data,updated_at").eq("entity_type", "document").eq("entity_id", key).maybeSingle(),
    ]);
    if (pub.error) throw pub.error;
    if (draft.error) throw draft.error;
    return {
      ok: true,
      data: {
        published: (pub.data?.data as Row) ?? null,
        publishedAt: pub.data?.published_at ?? null,
        draft: (draft.data?.data as Row) ?? null,
        draftUpdatedAt: draft.data?.updated_at ?? null,
      },
    };
  } catch (e) {
    return fail(e);
  }
}

export type CollectionItem = Row & { id: string; status: string; has_draft: boolean; draft: Row | null };

export async function loadCollection(table: string): Promise<ActionResult<CollectionItem[]>> {
  try {
    assertCollection(table);
    const { supabase } = await requireAdmin();
    const [rows, drafts] = await Promise.all([
      supabase.from(table).select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
      supabase.from("cms_drafts").select("entity_id,data").eq("entity_type", table),
    ]);
    if (rows.error) throw rows.error;
    if (drafts.error) throw drafts.error;
    const map = new Map<string, Row>((drafts.data ?? []).map((d: { entity_id: string; data: Row }) => [d.entity_id, d.data] as [string, Row]));
    return {
      ok: true,
      data: (rows.data ?? []).map((r: Row) => ({
        ...(r as Row),
        id: String(r.id),
        status: String(r.status),
        has_draft: map.has(String(r.id)),
        draft: map.get(String(r.id)) ?? null,
      })),
    };
  } catch (e) {
    return fail(e);
  }
}

/** Places a link can lead to, and what each menu dropdown fills itself with. */
export async function loadDestinations(): Promise<ActionResult<{ destinations: DestinationGroup[]; dropdowns: Record<string, NavChild[]> }>> {
  try {
    await requireAdmin();
    const content = await getMenuContent();
    return { ok: true, data: { destinations: destinations(content), dropdowns: autoDropdowns(content) } };
  } catch (e) {
    return fail(e);
  }
}

/** Options for course/subject pickers in the editor. */
export async function loadPickerOptions(): Promise<ActionResult<{ courses: { value: string; label: string }[]; subjects: { value: string; label: string }[] }>> {
  try {
    const { supabase } = await requireAdmin();
    const [c, s] = await Promise.all([
      supabase.from("courses").select("id,title,status").neq("status", "archived").order("sort_order"),
      supabase.from("subjects").select("id,title,status").neq("status", "archived").order("sort_order"),
    ]);
    if (c.error) throw c.error;
    if (s.error) throw s.error;
    const label = (t: string, st: string) => (st === "published" ? t : `${t} (${st})`);
    return {
      ok: true,
      data: {
        courses: (c.data ?? []).map((r) => ({ value: r.id, label: label(r.title, r.status) })),
        subjects: (s.data ?? []).map((r) => ({ value: r.id, label: label(r.title, r.status) })),
      },
    };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Saving drafts
// ---------------------------------------------------------------------------
export async function saveDocumentDraft(key: string, input: unknown): Promise<ActionResult<{ updatedAt: string }>> {
  try {
    assertDocument(key);
    const { supabase, user } = await requireAdmin();
    const problems: string[] = [];
    const data = sanitize(DOCUMENT_CONFIGS[key].fields, input, problems);
    if (problems.length) return { ok: false, error: "Please fix the highlighted values before saving.", details: problems };
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("cms_drafts")
      .upsert({ entity_type: "document", entity_id: key, data, updated_by: user.id, updated_at: now }, { onConflict: "entity_type,entity_id" });
    if (error) throw error;
    return { ok: true, data: { updatedAt: now } };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Save a collection item.
 *  - New item: created as an unpublished draft row (invisible to the public).
 *  - Item that is not published: the row itself is updated.
 *  - Published item: changes are stored as a pending draft until "Publish".
 */
export async function saveCollectionItem(table: string, id: string | null, input: unknown): Promise<ActionResult<{ id: string; pending: boolean }>> {
  try {
    assertCollection(table);
    const { supabase, user } = await requireAdmin();
    const cfg = COLLECTION_CONFIGS[table];
    const problems: string[] = [];
    const data = sanitize(cfg.fields, input, problems);
    problems.push(...(cfg.check?.(data) ?? []));
    if (problems.length) return { ok: false, error: "Please fix the highlighted values before saving.", details: problems };

    if (!id) {
      const missing = findMissing(cfg.fields.filter((f) => f.name === cfg.titleField || ("pattern" in f && f.pattern === "slug")), data);
      if (missing.length) return { ok: false, error: "Please fill in the required fields.", details: missing };
      const { data: created, error } = await supabase.from(table).insert({ ...data, status: "draft" }).select("id").single();
      if (error) throw error;
      return { ok: true, data: { id: String(created.id), pending: false } };
    }

    const { data: current, error: readErr } = await supabase.from(table).select("id,status").eq("id", id).maybeSingle();
    if (readErr) throw readErr;
    if (!current) return { ok: false, error: "This item no longer exists." };

    if (current.status === "published") {
      const { error } = await supabase
        .from("cms_drafts")
        .upsert({ entity_type: table, entity_id: id, data, updated_by: user.id, updated_at: new Date().toISOString() }, { onConflict: "entity_type,entity_id" });
      if (error) throw error;
      return { ok: true, data: { id, pending: true } };
    }
    const { error } = await supabase.from(table).update(data).eq("id", id);
    if (error) throw error;
    await supabase.from("cms_drafts").delete().eq("entity_type", table).eq("entity_id", id);
    return { ok: true, data: { id, pending: false } };
  } catch (e) {
    return fail(e);
  }
}

/** Save a new display order (drag and drop). */
export async function reorderCollection(table: string, ids: string[]): Promise<ActionResult> {
  try {
    assertCollection(table);
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("cms_reorder", { p_entity_type: table, p_ids: ids.slice(0, 200) });
    if (error) throw error;
    revalidatePublicSite();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function discardDraft(type: EntityType, id: string): Promise<ActionResult> {
  try {
    if (type === "document") assertDocument(id);
    else assertCollection(type);
    const { supabase } = await requireAdmin();
    const { error } = await supabase.from("cms_drafts").delete().eq("entity_type", type).eq("entity_id", id);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------
async function checkBeforePublish(type: EntityType, id: string): Promise<string[]> {
  const { supabase } = await requireAdmin();
  const { data: draft, error } = await supabase.from("cms_drafts").select("data").eq("entity_type", type).eq("entity_id", id).maybeSingle();
  if (error) throw error;
  if (type === "document") {
    assertDocument(id);
    if (!draft) return ["There are no unpublished changes to publish."];
    return findMissing(DOCUMENT_CONFIGS[id].fields, draft.data);
  }
  assertCollection(type);
  const { data: row, error: rowErr } = await supabase.from(type).select("*").eq("id", id).maybeSingle();
  if (rowErr) throw rowErr;
  if (!row) return ["This item no longer exists."];
  const merged = { ...row, ...((draft?.data as Row) ?? {}) };
  const cfg = COLLECTION_CONFIGS[type];
  return [...findMissing(cfg.fields, merged), ...(cfg.check?.(merged) ?? [])];
}

export async function publishEntity(type: EntityType, id: string): Promise<ActionResult<{ publishedAt: string }>> {
  try {
    const { supabase } = await requireAdmin();
    const problems = await checkBeforePublish(type, id);
    if (problems.length) return { ok: false, error: "This content cannot be published yet.", details: problems };
    const { error } = await supabase.rpc("cms_publish", { p_entity_type: type, p_entity_id: id });
    if (error) throw error;
    revalidatePublicSite();
    return { ok: true, data: { publishedAt: new Date().toISOString() } };
  } catch (e) {
    return fail(e);
  }
}

export async function unpublishEntity(type: EntityType, id: string, archive = false): Promise<ActionResult> {
  try {
    if (type === "document") assertDocument(id);
    else assertCollection(type);
    if (type === "document" && ["website_settings", "navigation", "footer", "seo"].includes(id)) {
      return { ok: false, error: "Site-wide settings cannot be unpublished. Edit and publish new values instead." };
    }
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc("cms_unpublish", { p_entity_type: type, p_entity_id: id, p_archive: archive });
    if (error) throw error;
    revalidatePublicSite();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCollectionItem(table: string, id: string): Promise<ActionResult> {
  try {
    assertCollection(table);
    const { supabase, user } = await requireAdmin();
    if (table === "courses") {
      const [enr, bat, fees] = await Promise.all([
        supabase.from("course_enrollments").select("id", { count: "exact", head: true }).eq("course_id", id),
        supabase.from("batches").select("id", { count: "exact", head: true }).eq("course_id", id),
        supabase.from("payments").select("id", { count: "exact", head: true }).eq("course_id", id),
      ]);
      if ((enr.count ?? 0) + (bat.count ?? 0) + (fees.count ?? 0) > 0) {
        return { ok: false, error: "This course has batches, students or payments linked to it. Archive it instead of deleting." };
      }
    }
    const { data: row, error: readErr } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
    if (readErr) throw readErr;
    if (!row) return { ok: false, error: "This item no longer exists." };
    const { data: last } = await supabase
      .from("content_versions")
      .select("version_no")
      .eq("entity_type", table)
      .eq("entity_id", id)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    // Keep a copy so a deleted item can be restored from history.
    const { error: vErr } = await supabase.from("content_versions").insert({
      entity_type: table,
      entity_id: id,
      version_no: (last?.version_no ?? 0) + 1,
      action: "delete",
      data: row,
      created_by: user.id,
    });
    if (vErr) throw vErr;
    await supabase.from("cms_drafts").delete().eq("entity_type", table).eq("entity_id", id);
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) throw error;
    if (row.status === "published") revalidatePublicSite();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Version history
// ---------------------------------------------------------------------------
export type VersionInfo = { id: string; version_no: number; action: string; created_at: string; created_by_name: string | null };

export async function listVersions(type: EntityType, id: string): Promise<ActionResult<VersionInfo[]>> {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from("content_versions")
      .select("id,version_no,action,created_at,created_by")
      .eq("entity_type", type)
      .eq("entity_id", id)
      .order("version_no", { ascending: false })
      .limit(50);
    if (error) throw error;
    const ids = Array.from(new Set((data ?? []).map((v) => v.created_by).filter(Boolean)));
    const names = new Map<string, string>();
    if (ids.length) {
      const { data: people } = await supabase.from("profiles").select("id,full_name").in("id", ids);
      (people ?? []).forEach((p) => names.set(p.id, p.full_name));
    }
    return {
      ok: true,
      data: (data ?? []).map((v) => ({
        id: v.id,
        version_no: v.version_no,
        action: v.action,
        created_at: v.created_at,
        created_by_name: v.created_by ? names.get(v.created_by) ?? null : null,
      })),
    };
  } catch (e) {
    return fail(e);
  }
}

/** Load an old version back as a draft. Nothing goes live until it is published again. */
export async function restoreVersion(versionId: string): Promise<ActionResult<{ entityType: string; entityId: string }>> {
  try {
    const { supabase, user } = await requireAdmin();
    const { data: v, error } = await supabase.from("content_versions").select("*").eq("id", versionId).maybeSingle();
    if (error) throw error;
    if (!v) return { ok: false, error: "That version could not be found." };
    const type = v.entity_type as EntityType;
    const id = v.entity_id as string;

    if (type === "document") {
      assertDocument(id);
      const data = sanitize(DOCUMENT_CONFIGS[id].fields, v.data);
      const { error: e2 } = await supabase
        .from("cms_drafts")
        .upsert({ entity_type: "document", entity_id: id, data, updated_by: user.id, updated_at: new Date().toISOString() }, { onConflict: "entity_type,entity_id" });
      if (e2) throw e2;
      return { ok: true, data: { entityType: type, entityId: id } };
    }

    assertCollection(type);
    const data = sanitize(COLLECTION_CONFIGS[type].fields, v.data);
    const { data: row, error: readErr } = await supabase.from(type).select("id,status").eq("id", id).maybeSingle();
    if (readErr) throw readErr;
    if (!row) {
      const { error: insErr } = await supabase.from(type).insert({ ...data, id, status: "draft" });
      if (insErr) throw insErr;
    } else if (row.status === "published") {
      const { error: e3 } = await supabase
        .from("cms_drafts")
        .upsert({ entity_type: type, entity_id: id, data, updated_by: user.id, updated_at: new Date().toISOString() }, { onConflict: "entity_type,entity_id" });
      if (e3) throw e3;
    } else {
      const { error: e4 } = await supabase.from(type).update(data).eq("id", id);
      if (e4) throw e4;
    }
    return { ok: true, data: { entityType: type, entityId: id } };
  } catch (e) {
    return fail(e);
  }
}

// ---------------------------------------------------------------------------
// Overview + contact submissions
// ---------------------------------------------------------------------------
export async function loadCmsOverview(): Promise<
  ActionResult<{ documents: Record<string, { publishedAt: string | null; hasDraft: boolean }>; collections: Record<string, { published: number; drafts: number; pending: number }>; newEnquiries: number }>
> {
  try {
    const { supabase } = await requireAdmin();
    const [pub, drafts, enquiries, ...counts] = await Promise.all([
      supabase.from("site_content").select("key,published_at"),
      supabase.from("cms_drafts").select("entity_type,entity_id"),
      supabase.from("contact_submissions").select("id", { count: "exact", head: true }).eq("status", "new"),
      ...COLLECTION_KEYS.map((t) => supabase.from(t).select("status")),
    ]);
    if (pub.error) throw pub.error;
    if (drafts.error) throw drafts.error;
    const documents: Record<string, { publishedAt: string | null; hasDraft: boolean }> = {};
    for (const k of DOCUMENT_KEYS) {
      documents[k] = {
        publishedAt: pub.data?.find((r) => r.key === k)?.published_at ?? null,
        hasDraft: !!drafts.data?.some((d) => d.entity_type === "document" && d.entity_id === k),
      };
    }
    const collections: Record<string, { published: number; drafts: number; pending: number }> = {};
    COLLECTION_KEYS.forEach((t, i) => {
      const rows = (counts[i].data ?? []) as { status: string }[];
      collections[t] = {
        published: rows.filter((r) => r.status === "published").length,
        drafts: rows.filter((r) => r.status === "draft").length,
        pending: drafts.data?.filter((d) => d.entity_type === t).length ?? 0,
      };
    });
    return { ok: true, data: { documents, collections, newEnquiries: enquiries.count ?? 0 } };
  } catch (e) {
    return fail(e);
  }
}

export async function updateSubmission(id: string, patch: { status?: string; admin_notes?: string }): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAdmin();
    const update: Row = { handled_by: user.id, handled_at: new Date().toISOString() };
    if (patch.status) {
      if (!["new", "in_progress", "resolved", "spam"].includes(patch.status)) return { ok: false, error: "Unknown status." };
      update.status = patch.status;
    }
    if (patch.admin_notes !== undefined) update.admin_notes = String(patch.admin_notes).slice(0, 2000);
    const { error } = await supabase.from("contact_submissions").update(update).eq("id", id);
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
