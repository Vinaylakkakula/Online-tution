"use client";

import { useState } from "react";
import { Download, ExternalLink, FileText, FolderPlus, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { isSafeHref } from "@/lib/cms/validate";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { openFile } from "./assignments-manager";
import { DOCUMENT_IMAGE_SIDE, shrinkImage } from "@/lib/media/shrink-image";
import { isAdminRole } from "@/lib/auth/roles";
import { LIST_BY, rowName } from "@/lib/materials";
import { useAuth } from "@/context/auth-context";
import { FolderManager } from "./folder-manager";
import { currentUserId, fetchBatches, fetchFolders, fetchSubjectsOptions, removeLearningFile, uploadLearningFile } from "./data";

type Material = {
  id: string;
  batch_id: string | null;
  course_id: string | null;
  subject_id: string | null;
  title: string;
  description: string | null;
  chapter_title: string | null;
  material_category: string | null;
  storage_path: string | null;
  external_url: string | null;
  file_type: string;
  file_size_bytes: number;
  download_count: number;
  is_published: boolean;
  created_at: string;
};

function fmtSize(bytes: number) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1)} MB`;
}

type Form = { old?: Material; batch_id: string; subject_id: string; folder: string; name: string; description: string; link: string };

/** Put files into a subject's folders for a batch. Students see subject, folder, then the list. Used by admins and teachers. */
export function MaterialsManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const folders = useData(fetchFolders, []);
  const isAdmin = isAdminRole(useAuth().role);
  const [managing, setManaging] = useState(false);
  const [batchId, setBatchId] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [search, setSearch] = useState("");

  const list = useData<Material[]>(async () => {
    let q = createClient().from("study_materials").select("*").not("batch_id", "is", null).order("created_at", { ascending: false }).limit(300);
    if (batchId) q = q.eq("batch_id", batchId);
    return must(await q) as Material[];
  }, [batchId]);

  const [form, setForm] = useState<Form | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const { confirm, dialog } = useConfirm();

  const names = (folders.data ?? []).map((f) => f.name);
  const listBy = LIST_BY[folders.data?.find((f) => f.name === form?.folder)?.list_by ?? "chapter"];

  async function foldersChanged(added?: string, renamed?: [string, string]) {
    await folders.reload();
    if (added) setForm((f) => f && { ...f, folder: added });
    if (renamed) {
      setForm((f) => f && { ...f, folder: f.folder === renamed[0] ? renamed[1] : f.folder });
      setCatFilter((c) => (c === renamed[0] ? renamed[1] : c));
      await list.reload();
    }
  }

  function open(next: Form) {
    setFile(null);
    setForm(next);
  }

  function onFilePick(picked: File | null) {
    setFile(picked);
    if (picked && form && !form.name.trim()) setForm({ ...form, name: picked.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() });
  }

  async function save(another: boolean) {
    if (!form) return;
    const name = form.name.trim();
    const link = form.link.trim();
    if (!form.batch_id || name.length < 2) return toast.error(`Choose a batch and fill in "${listBy.label}".`);
    if (!names.includes(form.folder)) return toast.error("Choose a folder.");
    if (!file && !link && !form.old?.storage_path) return toast.error("Attach a file or add a link.");
    if (link && (!isSafeHref(link) || !link.startsWith("http"))) return toast.error("Links must start with https://");
    setSaving(true);
    try {
      // Shrink here, so the size and type shown to students match the stored file.
      const upload = file && (await shrinkImage(file, DOCUMENT_IMAGE_SIDE));
      const path = upload ? await uploadLearningFile(`materials/${form.batch_id}`, upload) : null;
      const source = upload
        ? { storage_path: path, external_url: null, file_type: (upload.name.split(".").pop() ?? "file").toLowerCase(), file_size_bytes: upload.size }
        : link && link !== form.old?.external_url
          ? { storage_path: null, external_url: link, file_type: "link", file_size_bytes: 0 }
          : {};
      const row = {
        subject_id: form.subject_id || null,
        material_category: form.folder,
        // Older files keep their separate title; their chapter is what students see first.
        ...(form.old?.chapter_title ? { chapter_title: name } : { title: name }),
        description: form.description.trim() || null,
        ...source,
      };
      const table = createClient().from("study_materials");
      const { data, error } = form.old
        ? await table.update(row).eq("id", form.old.id).select("id")
        : await table.insert({ ...row, batch_id: form.batch_id, course_id: batches.data?.find((b) => b.id === form.batch_id)?.course_id ?? null, is_published: true, uploaded_by: await currentUserId() }).select("id");
      if (error || !data?.length) {
        if (path) await removeLearningFile(path);
        throw new Error(error && error.code !== "42501" ? error.message : "Only the person who shared this file, or an admin, can change it.");
      }
      if (form.old?.storage_path && "storage_path" in source) await removeLearningFile(form.old.storage_path);
      toast.success(form.old ? "Saved." : `Shared in ${form.folder}.`);
      setFile(null);
      setFileKey((k) => k + 1);
      setForm(another ? { ...form, name: "", description: "", link: "" } : null);
      void list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not share the file.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(m: Material) {
    if (!(await confirm({ title: `Remove "${m.title}"?`, message: "Students will no longer see this material.", confirmLabel: "Remove", danger: true }))) return;
    const supabase = createClient();
    const { error } = await supabase.from("study_materials").delete().eq("id", m.id);
    if (error) return toast.error(error.message);
    if (m.storage_path) await supabase.storage.from("learning-materials").remove([m.storage_path]);
    toast.success("Material removed.");
    void list.reload();
  }

  const batchName = (id: string | null) => batches.data?.find((b) => b.id === id)?.name ?? "";
  const subjectName = (id: string | null) => subjects.data?.find((s) => s.value === id)?.label ?? "";

  const filtered = (list.data ?? []).filter((m) => {
    if (catFilter !== "All" && m.material_category !== catFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        (m.chapter_title ?? "").toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (folders.error) return <ErrorNote message={folders.error} onRetry={folders.reload} />;
  if (batches.error) return <ErrorNote message={batches.error} onRetry={batches.reload} />;
  return (
    <div className="space-y-5">
      {dialog}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <BatchPicker batches={batches.data ?? []} value={batchId} onChange={setBatchId} allowAll />
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes, chapter..." className={inputCls + " pl-9 sm:w-64"} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <Btn variant="secondary" onClick={() => setManaging(true)} disabled={!folders.data}>
              <FolderPlus className="h-4 w-4" /> Folders
            </Btn>
          )}
        <Btn
          onClick={() => open({ batch_id: batchId, subject_id: "", folder: names.includes(catFilter) ? catFilter : (names[0] ?? ""), name: "", description: "", link: "" })}
          disabled={!batches.data?.length || !names.length}
        >
          <Plus className="h-4 w-4" /> Add a file
        </Btn>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {["All", ...names].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              catFilter === cat ? "bg-brand text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No study materials found" text="Add textbooks, notes, study material and exam papers for your batches." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((m) => (
            <li key={m.id} className="flex flex-wrap items-start gap-3 sm:flex-nowrap rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">{m.material_category}</Badge>
                  <Badge>{m.file_type.toUpperCase()}</Badge>
                </div>
                <p className="mt-1 font-semibold text-ink">{rowName(m)}</p>
                <p className="text-xs text-ink-soft">
                  {[m.title !== rowName(m) ? m.title : "", batchName(m.batch_id), subjectName(m.subject_id), fmtSize(m.file_size_bytes), formatDate(m.created_at)].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-soft">
                  <Download className="h-3 w-3" /> {m.download_count ?? 0} downloads
                </p>
                {m.description && <p className="mt-1 text-sm text-ink-soft">{m.description}</p>}
              </div>
              <div className="flex w-full justify-end gap-1 sm:w-auto">
                {m.storage_path ? (
                  <Btn size="sm" variant="ghost" onClick={() => openFile(m.storage_path!)}>
                    Open
                  </Btn>
                ) : m.external_url ? (
                  <a href={m.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-slate-100">
                    <ExternalLink className="h-3.5 w-3.5" /> Open
                  </a>
                ) : null}
                <Btn size="sm" variant="ghost" aria-label={`Edit ${rowName(m)}`} onClick={() => open({ old: m, batch_id: m.batch_id ?? "", subject_id: m.subject_id ?? "", folder: m.material_category ?? "", name: rowName(m), description: m.description ?? "", link: m.external_url ?? "" })}>
                  <Pencil className="h-3.5 w-3.5" />
                </Btn>
                <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(m)} aria-label="Remove">
                  <Trash2 className="h-3.5 w-3.5" />
                </Btn>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.old ? "Edit file" : "Add a file"}
        wide
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            {!form?.old && <Btn variant="secondary" onClick={() => void save(true)} disabled={saving}>Share and add another</Btn>}
            <Btn onClick={() => void save(false)} loading={saving}>{form?.old ? "Save" : "Share"}</Btn>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            {form.old ? (
              <Field label="Batch"><input value={batchName(form.batch_id)} className={inputCls} disabled /></Field>
            ) : (
              <BatchPicker batches={(batches.data ?? []).filter((b) => b.is_active)} value={form.batch_id} onChange={(v) => setForm({ ...form, batch_id: v })} />
            )}
            <Field label="Subject" help="Without a subject it goes to Other Resources.">
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                <option value="">Other Resources</option>
                {(subjects.data ?? []).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <div>
              <Field label="Folder">
                <select value={form.folder} onChange={(e) => setForm({ ...form, folder: e.target.value })} className={inputCls}>
                  {names.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              {isAdmin && (
                <button type="button" onClick={() => setManaging(true)} className="mt-1.5 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-accent hover:underline">
                  <FolderPlus className="h-4 w-4" aria-hidden="true" /> Add or edit folders
                </button>
              )}
            </div>
            <Field label={listBy.label} help="Start with the number or year to keep the list in order.">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder={listBy.example} />
            </Field>
            <Field label="Description (optional)" className="sm:col-span-2">
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
            <Field label={form.old?.storage_path ? "Replace the file (optional)" : "Upload file"} help="PDF, Word, PowerPoint, text or image, up to 20 MB. PDF is best: students can read it without downloading." className="sm:col-span-2">
              <input key={fileKey} type="file" onChange={(e) => onFilePick(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
            </Field>
            <Field label="...or external link (Google Drive / PDF link)" className="sm:col-span-2">
              <input value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="https://" className={inputCls} disabled={!!file} />
            </Field>
          </div>
        )}
      </Modal>
      {managing && folders.data && <FolderManager folders={folders.data} onClose={() => setManaging(false)} onChange={foldersChanged} />}
    </div>
  );
}
