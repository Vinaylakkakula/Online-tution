"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Copy, Eye, EyeOff, GripVertical, History, Pencil, Plus, Save, Search, Send, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { COLLECTION_CONFIGS } from "@/lib/cms/fields";
import { findMissing, sanitize } from "@/lib/cms/validate";
import {
  deleteCollectionItem,
  discardDraft,
  loadCollection,
  loadDestinations,
  loadPickerOptions,
  publishEntity,
  reorderCollection,
  saveCollectionItem,
  unpublishEntity,
  type CollectionItem,
} from "@/lib/cms/actions";
import type { CollectionKey } from "@/lib/cms/types";
import { cn } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, Modal, PageHeader, inputCls, useConfirm } from "@/components/portal/ui";
import { FieldGrid, type OptionSources } from "./field-renderer";
import { HeroLivePreview } from "./hero-live-preview";
import { PreviewPanel, VersionHistory, useUnsavedWarning } from "./editor-parts";

type Obj = Record<string, unknown>;
type Filter = "all" | "published" | "draft" | "archived" | "pending";

const statusTone = (s: string) => (s === "published" ? "green" : s === "archived" ? "slate" : "yellow");

export function CollectionManager({ table }: { table: CollectionKey }) {
  const cfg = COLLECTION_CONFIGS[table];
  const [items, setItems] = useState<CollectionItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState<OptionSources>({});
  const [editing, setEditing] = useState<{ id: string | null; value: Obj; original: string; item?: CollectionItem } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [dragId, setDragId] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const { confirm, dialog } = useConfirm();

  const load = useCallback(async () => {
    setError(null);
    const r = await loadCollection(table);
    if (!r.ok) setError(r.error);
    else setItems(r.data);
  }, [table]);

  useEffect(() => {
    void load();
    if (table === "courses" || table === "pricing_plans") {
      loadPickerOptions().then((r) => r.ok && setSources((s) => ({ ...s, courses: r.data.courses, subjects: r.data.subjects })));
    }
    loadDestinations().then((r) => r.ok && setSources((s) => ({ ...s, ...r.data })));
  }, [table, load]);

  const dirty = !!editing && JSON.stringify(editing.value) !== editing.original;
  useUnsavedWarning(dirty);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((it) => {
      if (filter === "pending" && !it.has_draft) return false;
      if (filter !== "all" && filter !== "pending" && it.status !== filter) return false;
      if (!q) return true;
      return [cfg.titleField, cfg.subtitleField].some((k) => k && String(it[k] ?? "").toLowerCase().includes(q));
    });
  }, [items, filter, query, cfg]);

  function openEditor(item?: CollectionItem) {
    setProblems([]);
    const base = item ? { ...item, ...(item.draft ?? {}) } : { ...cfg.defaults, sort_order: (items?.length ?? 0) + 1 };
    const value = sanitize(cfg.fields, base);
    setEditing({ id: item?.id ?? null, value, original: JSON.stringify(value), item });
  }

  async function closeEditor() {
    if (dirty && !(await confirm({ title: "Close without saving?", message: "Your unsaved changes will be lost.", confirmLabel: "Close", danger: true }))) return;
    setEditing(null);
  }

  async function save(quiet = false): Promise<string | null> {
    if (!editing) return null;
    setBusy("save");
    setProblems([]);
    const r = await saveCollectionItem(table, editing.id, editing.value);
    setBusy(null);
    if (!r.ok) {
      setProblems(r.details ?? []);
      toast.error(r.error);
      return null;
    }
    setEditing((e) => (e ? { ...e, id: r.data.id, original: JSON.stringify(e.value) } : e));
    if (!quiet) toast.success(r.data.pending ? "Changes saved as a draft. Publish to update the website." : "Saved. This item is not public until you publish it.");
    await load();
    return r.data.id;
  }

  async function publish(id: string, label: string) {
    const ok = await confirm({ title: `Publish "${label}"?`, message: "It will appear on the public website straight away.", confirmLabel: "Publish now" });
    if (!ok) return false;
    setBusy(`publish-${id}`);
    const r = await publishEntity(table, id);
    setBusy(null);
    if (!r.ok) {
      setProblems(r.details ?? []);
      toast.error(r.error, { description: r.details?.slice(0, 3).join(" ") });
      return false;
    }
    toast.success("Published. The website now shows this item.");
    await load();
    return true;
  }

  async function publishFromEditor() {
    if (!editing) return;
    const missing = [...findMissing(cfg.fields, editing.value), ...(cfg.check?.(editing.value) ?? [])];
    if (missing.length) {
      setProblems(missing);
      toast.error("Please complete the required fields before publishing.");
      return;
    }
    const id = dirty || !editing.id ? await save(true) : editing.id;
    if (!id) return;
    if (await publish(id, String(editing.value[cfg.titleField] ?? cfg.singular))) setEditing(null);
  }

  async function unpublish(item: CollectionItem, archive: boolean) {
    const label = String(item[cfg.titleField] ?? cfg.singular);
    const ok = await confirm({
      title: archive ? `Archive "${label}"?` : `Unpublish "${label}"?`,
      message: archive ? "It will be removed from the website and hidden from lists. You can restore it later." : "It will be removed from the website but kept here as a draft.",
      confirmLabel: archive ? "Archive" : "Unpublish",
      danger: true,
    });
    if (!ok) return;
    setBusy(`unpub-${item.id}`);
    const r = await unpublishEntity(table, item.id, archive);
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success(archive ? "Archived." : "Unpublished.");
    await load();
  }

  async function remove(item: CollectionItem) {
    const label = String(item[cfg.titleField] ?? cfg.singular);
    const ok = await confirm({
      title: `Delete "${label}"?`,
      message: "This removes the item permanently. A copy is kept in the version history so it can be restored if needed.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    setBusy(`del-${item.id}`);
    const r = await deleteCollectionItem(table, item.id);
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success("Deleted.");
    await load();
  }

  async function discard(item: CollectionItem) {
    const ok = await confirm({ title: "Discard unpublished changes?", message: "The published version stays on the website.", confirmLabel: "Discard", danger: true });
    if (!ok) return;
    const r = await discardDraft(table, item.id);
    if (!r.ok) return toast.error(r.error);
    toast.success("Draft discarded.");
    await load();
  }

  async function moveItem(id: string, toIndex: number) {
    if (!items) return;
    const from = items.findIndex((x) => x.id === id);
    if (from < 0 || toIndex < 0 || toIndex >= items.length || from === toIndex) return;
    const next = [...items];
    next.splice(toIndex, 0, ...next.splice(from, 1));
    const previous = items;
    setItems(next);
    const r = await reorderCollection(table, next.map((x) => x.id));
    if (!r.ok) {
      setItems(previous);
      toast.error(r.error);
      return;
    }
    toast.success("Order saved.");
  }

  async function duplicate(item: CollectionItem) {
    setBusy(`copy-${item.id}`);
    const value = sanitize(cfg.fields, { ...item, ...(item.draft ?? {}), [cfg.titleField]: `${String(item[cfg.titleField] ?? cfg.singular).slice(0, 100)} (copy)`, sort_order: (items?.length ?? 0) + 1 });
    const r = await saveCollectionItem(table, null, value);
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    toast.success("Copied as a draft.");
    await load();
  }

  async function openPreview() {
    if (editing && (dirty || !editing.id)) {
      const id = await save(true);
      if (!id) return;
    }
    setNonce((n) => n + 1);
    setPreview(true);
  }

  const canSort = !!cfg.sortable && filter === "all" && !query.trim();
  const previewPath = table === "courses" && editing?.value.slug ? `/courses/${editing.value.slug}` : cfg.previewPath;
  const counts = (items ?? []).reduce(
    (acc, it) => ({ ...acc, [it.status]: (acc[it.status] ?? 0) + 1, pending: acc.pending + (it.has_draft ? 1 : 0) }),
    { pending: 0 } as Record<string, number>
  );
  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: `All (${items?.length ?? 0})` },
    { key: "published", label: `Published (${counts.published ?? 0})` },
    { key: "draft", label: `Drafts (${counts.draft ?? 0})` },
    { key: "pending", label: `Unpublished changes (${counts.pending})` },
    { key: "archived", label: `Archived (${counts.archived ?? 0})` },
  ];

  return (
    <div>
      <PageHeader
        title={cfg.title}
        description={cfg.description}
        actions={
          <>
            <Btn variant="secondary" onClick={() => { setNonce((n) => n + 1); setPreview(true); }}>
              <Eye className="h-4 w-4" /> Preview website
            </Btn>
            <Btn onClick={() => openEditor()}>
              <Plus className="h-4 w-4" /> Add {cfg.singular}
            </Btn>
          </>
        }
      />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
          {filters.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", filter === f.key ? "bg-brand text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50")}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative block w-full lg:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className={cn(inputCls, "pl-9")} aria-label="Search" />
        </label>
      </div>

      {error ? (
        <ErrorNote message={error} onRetry={load} />
      ) : !items ? (
        <Loading />
      ) : visible.length === 0 ? (
        <Empty title={items.length ? "Nothing matches this filter" : `No ${cfg.title.toLowerCase()} yet`} action={!items.length && <Btn onClick={() => openEditor()}><Plus className="h-4 w-4" /> Add {cfg.singular}</Btn>} />
      ) : (
        <ul className="space-y-3">
          {visible.map((it, idx) => {
            const title = String((it.draft?.[cfg.titleField] as string) ?? it[cfg.titleField] ?? "Untitled");
            const sub = cfg.subtitleField ? String(it[cfg.subtitleField] ?? "") : "";
            const img = cfg.imageField ? (it[cfg.imageField] as string | null) : null;
            return (
              <li
                key={it.id}
                draggable={canSort}
                onDragStart={canSort ? (e) => { e.dataTransfer.effectAllowed = "move"; setDragId(it.id); } : undefined}
                onDragOver={canSort ? (e) => e.preventDefault() : undefined}
                onDrop={canSort ? (e) => { e.preventDefault(); if (dragId) void moveItem(dragId, idx); setDragId(null); } : undefined}
                onDragEnd={() => setDragId(null)}
                className={cn("flex flex-col gap-4 rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm sm:flex-row sm:items-center", dragId === it.id && "opacity-50")}
              >
                {canSort && (
                  <button
                    type="button"
                    className="grid h-10 w-8 shrink-0 cursor-grab place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-ink"
                    aria-label={`Move ${title}. Position ${idx + 1} of ${visible.length}. Use the up and down arrow keys.`}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                        e.preventDefault();
                        void moveItem(it.id, idx + (e.key === "ArrowUp" ? -1 : 1));
                      }
                    }}
                  >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                {cfg.imageField && (
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img ? <img src={img} alt="" className="h-full w-full object-cover" /> : null}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-ink">{title}</p>
                    <Badge tone={statusTone(it.status)}>{it.status}</Badge>
                    {it.has_draft && <Badge tone="yellow">unpublished changes</Badge>}
                    {table === "testimonials" && !it.is_approved && <Badge tone="red">not approved</Badge>}
                  </div>
                  {sub && <p className="mt-0.5 line-clamp-1 text-sm text-ink-soft">{sub}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Btn size="sm" variant="secondary" onClick={() => openEditor(it)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Btn>
                  {(it.status !== "published" || it.has_draft) && (
                    <Btn size="sm" variant="success" onClick={() => publish(it.id, title)} loading={busy === `publish-${it.id}`}>
                      <Send className="h-3.5 w-3.5" /> Publish
                    </Btn>
                  )}
                  {it.has_draft && (
                    <Btn size="sm" variant="ghost" onClick={() => discard(it)} title="Discard unpublished changes">
                      <Undo2 className="h-3.5 w-3.5" />
                    </Btn>
                  )}
                  {it.status === "published" && (
                    <Btn size="sm" variant="ghost" onClick={() => unpublish(it, false)} loading={busy === `unpub-${it.id}`} title="Unpublish">
                      <EyeOff className="h-3.5 w-3.5" /> Unpublish
                    </Btn>
                  )}
                  {it.status !== "archived" && (
                    <Btn size="sm" variant="ghost" onClick={() => unpublish(it, true)} title="Archive">
                      <Archive className="h-3.5 w-3.5" />
                    </Btn>
                  )}
                  {cfg.sortable && (
                    <Btn size="sm" variant="ghost" onClick={() => duplicate(it)} loading={busy === `copy-${it.id}`} title="Duplicate">
                      <Copy className="h-3.5 w-3.5" />
                    </Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={() => setHistoryFor(it.id)} title="Version history">
                    <History className="h-3.5 w-3.5" />
                  </Btn>
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(it)} loading={busy === `del-${it.id}`} title="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={!!editing}
        onClose={closeEditor}
        wide
        full={table === "homepage_banners"}
        title={editing?.id ? `Edit ${cfg.singular}` : `New ${cfg.singular}`}
        footer={
          <>
            <Btn variant="ghost" onClick={closeEditor}>Cancel</Btn>
            <Btn variant="secondary" onClick={openPreview} loading={busy === "save" && preview}>
              <Eye className="h-4 w-4" /> Preview
            </Btn>
            <Btn variant="secondary" onClick={() => save()} loading={busy === "save"} disabled={!dirty && !!editing?.id}>
              <Save className="h-4 w-4" /> Save draft
            </Btn>
            <Btn variant="success" onClick={publishFromEditor} loading={busy?.startsWith("publish")}>
              <Send className="h-4 w-4" /> Publish
            </Btn>
          </>
        }
      >
        {editing?.item?.status === "published" && (
          <p className="mb-4 rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">This item is live. Saved changes stay as a draft until you publish them.</p>
        )}
        {problems.length > 0 && (
          <div className="mb-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800" role="alert">
            <ul className="list-disc space-y-0.5 pl-5">
              {problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        )}
        {editing && (
          <div className={table === "homepage_banners" ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]" : undefined}>
            <FieldGrid fields={cfg.fields} value={editing.value} onChange={(v) => setEditing((e) => (e ? { ...e, value: v } : e))} sources={sources} />
            {table === "homepage_banners" && (
              <div className="order-first lg:order-none">
                <div className="lg:sticky lg:top-0">
                  <HeroLivePreview value={editing.value} />
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <PreviewPanel path={previewPath} open={preview} onClose={() => setPreview(false)} nonce={nonce} />
      {historyFor && <VersionHistory type={table} id={historyFor} open onClose={() => setHistoryFor(null)} onRestored={load} />}
      {/* Rendered last so confirmations appear above the editor dialog. */}
      {dialog}
    </div>
  );
}
