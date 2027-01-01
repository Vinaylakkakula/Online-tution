"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { FOLDER_ICONS, LIST_BY, type MaterialFolder } from "@/lib/materials";
import { Btn, Field, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { CmsIcon } from "@/components/site/icons";

const blank = { id: "", name: "", about: "", list_by: "chapter" as MaterialFolder["list_by"], icon: "file" };
const explain = (e: { code?: string; message: string }) =>
  e.code === "23505" ? "There is already a folder with this name." : e.code === "23503" ? "This folder still has files. Move or remove them first." : e.message;

/** Administrators add, rename, reorder and remove the folders that every subject has. */
export function FolderManager({ folders, onClose, onChange }: { folders: MaterialFolder[]; onClose: () => void; onChange: (added?: string, renamed?: [string, string]) => Promise<void> }) {
  const [form, setForm] = useState<typeof blank | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();
  const table = () => createClient().from("material_folders");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error(e && typeof e === "object" && "message" in e ? explain(e as { code?: string; message: string }) : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      if (!form) return;
      const row = { name: form.name.trim().replace(/\s+/g, " "), about: form.about.trim() || null, list_by: form.list_by, icon: form.icon };
      if (row.name.length < 2) throw new Error("Enter a folder name.");
      const old = folders.find((f) => f.id === form.id);
      const { error } = old ? await table().update(row).eq("id", old.id) : await table().insert({ ...row, sort_order: Math.max(0, ...folders.map((f) => f.sort_order)) + 1 });
      if (error) throw error;
      await onChange(old ? undefined : row.name, old ? [old.name, row.name] : undefined);
      toast.success(old ? "Folder saved." : `"${row.name}" added to every subject.`);
      setForm(null);
    });

  const move = (i: number, by: number) =>
    run(async () => {
      const order = [...folders];
      order.splice(i + by, 0, ...order.splice(i, 1));
      for (const [n, f] of order.entries()) {
        if (f.sort_order === n + 1) continue;
        const { error } = await table().update({ sort_order: n + 1 }).eq("id", f.id);
        if (error) throw error;
      }
      await onChange();
    });

  async function remove(f: MaterialFolder) {
    if (!(await confirm({ title: `Remove the folder "${f.name}"?`, message: "It disappears from every subject. A folder that still has files cannot be removed.", confirmLabel: "Remove", danger: true }))) return;
    await run(async () => {
      const { error } = await table().delete().eq("id", f.id);
      if (error) throw error;
      await onChange();
      toast.success("Folder removed.");
    });
  }

  return (
    <>
      <Modal
        open
        onClose={form ? () => setForm(null) : onClose}
        title={!form ? "Folders" : form.id ? "Edit folder" : "New folder"}
        footer={
          form ? (
            <>
              <Btn variant="secondary" onClick={() => setForm(null)}>Back</Btn>
              <Btn onClick={() => void save()} loading={busy}>Save folder</Btn>
            </>
          ) : (
            <>
              <Btn variant="secondary" onClick={onClose}>Done</Btn>
              <Btn onClick={() => setForm(blank)}><Plus className="h-4 w-4" aria-hidden="true" /> New folder</Btn>
            </>
          )
        }
      >
        {form ? (
          <div className="space-y-4">
            <Field label="Folder name">
              <input value={form.name} maxLength={40} autoFocus onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g. Formula Sheets" />
            </Field>
            <Field label="Short description (optional)">
              <input value={form.about} maxLength={120} onChange={(e) => setForm({ ...form, about: e.target.value })} className={inputCls} placeholder="e.g. Important formulas, chapter by chapter" />
            </Field>
            <Field label="The files inside are">
              <select value={form.list_by} onChange={(e) => setForm({ ...form, list_by: e.target.value as MaterialFolder["list_by"] })} className={inputCls}>
                {Object.entries(LIST_BY).map(([v, l]) => <option key={v} value={v}>{l.choice}</option>)}
              </select>
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-ink">Picture on the folder</legend>
              <div className="flex flex-wrap gap-2">
                {FOLDER_ICONS.map((i) => (
                  <button key={i} type="button" aria-label={i} aria-pressed={form.icon === i} onClick={() => setForm({ ...form, icon: i })} className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition ${form.icon === i ? "bg-brand text-white ring-brand" : "bg-surface text-ink ring-slate-200 hover:bg-slate-50"}`}>
                    <CmsIcon name={i} className="h-5 w-5" />
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm text-ink-soft">Every subject has these folders, in this order.</p>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {folders.map((f, i) => (
                <li key={f.id} className="flex items-center gap-2 px-3 py-2">
                  <CmsIcon name={f.icon} className="h-5 w-5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 break-words text-sm font-semibold text-ink">{f.name}</span>
                  <div className="flex shrink-0">
                    <Btn size="sm" variant="ghost" className="px-2" disabled={busy || i === 0} aria-label={`Move ${f.name} up`} onClick={() => void move(i, -1)}><ArrowUp className="h-4 w-4" /></Btn>
                    <Btn size="sm" variant="ghost" className="px-2" disabled={busy || i === folders.length - 1} aria-label={`Move ${f.name} down`} onClick={() => void move(i, 1)}><ArrowDown className="h-4 w-4" /></Btn>
                    <Btn size="sm" variant="ghost" className="px-2" disabled={busy} aria-label={`Edit folder ${f.name}`} onClick={() => setForm({ id: f.id, name: f.name, about: f.about ?? "", list_by: f.list_by, icon: f.icon })}><Pencil className="h-4 w-4" /></Btn>
                    <Btn size="sm" variant="ghost" className="px-2 text-red-600" disabled={busy || folders.length === 1} aria-label={`Remove folder ${f.name}`} onClick={() => void remove(f)}><Trash2 className="h-4 w-4" /></Btn>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
      {dialog}
    </>
  );
}
