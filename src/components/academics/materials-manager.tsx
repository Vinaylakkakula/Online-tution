"use client";

import { useState } from "react";
import { Download, ExternalLink, FileText, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { isSafeHref } from "@/lib/cms/validate";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { openFile } from "./assignments-manager";
import { DOCUMENT_IMAGE_SIDE, shrinkImage } from "@/lib/media/shrink-image";
import { MATERIAL_CATEGORIES, currentUserId, fetchBatches, fetchSubjectsOptions, uploadLearningFile } from "./data";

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

/** Share notes, formula sheets, DPPs, and worksheets with a batch. Used by admins and teachers. */
export function MaterialsManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const [batchId, setBatchId] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [search, setSearch] = useState("");

  const list = useData<Material[]>(async () => {
    let q = createClient().from("study_materials").select("*").not("batch_id", "is", null).order("created_at", { ascending: false }).limit(300);
    if (batchId) q = q.eq("batch_id", batchId);
    return must(await q) as Material[];
  }, [batchId]);

  const [form, setForm] = useState<{ batch_id: string; subject_id: string; chapter_title: string; material_category: string; title: string; description: string; link: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const { confirm, dialog } = useConfirm();

  function onFilePick(picked: File | null) {
    setFile(picked);
    if (!picked || !form) return;
    const lower = picked.name.toLowerCase();
    const autoCat = lower.includes("formula") ? "Formula Sheet" : lower.includes("dpp") ? "DPP" : lower.includes("worksheet") ? "Worksheet" : lower.endsWith(".pdf") ? "PDF" : "Notes";
    const autoTitle = !form.title.trim() ? picked.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ") : form.title;
    setForm({ ...form, material_category: autoCat, title: autoTitle });
  }

  async function create() {
    if (!form) return;
    if (!form.batch_id || form.title.trim().length < 2) return toast.error("Choose a batch and enter a title.");
    if (!file && !form.link.trim()) return toast.error("Attach a file or add a link.");
    if (form.link && (!isSafeHref(form.link.trim()) || !form.link.trim().startsWith("http"))) return toast.error("Links must start with https://");
    setSaving(true);
    try {
      const me = await currentUserId();
      const batch = batches.data?.find((b) => b.id === form.batch_id);
      // Shrink here, so the size and type shown to students match the stored file.
      const upload = file && (await shrinkImage(file, DOCUMENT_IMAGE_SIDE));
      const storage_path = upload ? await uploadLearningFile(`materials/${form.batch_id}`, upload) : null;
      const { error } = await createClient().from("study_materials").insert({
        batch_id: form.batch_id,
        course_id: batch?.course_id ?? null,
        subject_id: form.subject_id || null,
        chapter_title: form.chapter_title.trim() || null,
        material_category: form.material_category || "Notes",
        title: form.title.trim(),
        description: form.description.trim() || null,
        storage_path,
        external_url: storage_path ? null : form.link.trim(),
        file_type: upload ? (upload.name.split(".").pop() ?? "file").toLowerCase() : "link",
        file_size_bytes: upload?.size ?? 0,
        is_published: true,
        uploaded_by: me,
      });
      if (error) throw error;
      toast.success("Note / study material shared with the batch.");
      setForm(null);
      setFile(null);
      void list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not share the material.");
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
    const cat = m.material_category || "Notes";
    if (catFilter !== "All" && cat !== catFilter) return false;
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
        <Btn
          onClick={() => setForm({ batch_id: batchId, subject_id: "", chapter_title: "", material_category: "Notes", title: "", description: "", link: "" })}
          disabled={!batches.data?.length}
        >
          <Plus className="h-4 w-4" /> Share notes / material
        </Btn>
      </div>

      <div className="flex flex-wrap gap-2">
        {["All", ...MATERIAL_CATEGORIES].map((cat) => (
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
        <Empty title="No study materials found" text="Share notes, formula sheets, DPPs or worksheets for your batches." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((m) => (
            <li key={m.id} className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="blue">{m.material_category || "Notes"}</Badge>
                  <Badge>{m.file_type.toUpperCase()}</Badge>
                  {m.chapter_title && <span className="text-xs font-medium text-ink-soft">{m.chapter_title}</span>}
                </div>
                <p className="mt-1 font-semibold text-ink">{m.title}</p>
                <p className="text-xs text-ink-soft">
                  {[batchName(m.batch_id), subjectName(m.subject_id), fmtSize(m.file_size_bytes), formatDate(m.created_at)].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-soft">
                  <Download className="h-3 w-3" /> {m.download_count ?? 0} downloads
                </p>
                {m.description && <p className="mt-1 text-sm text-ink-soft">{m.description}</p>}
              </div>
              <div className="flex gap-1">
                {m.storage_path ? (
                  <Btn size="sm" variant="ghost" onClick={() => openFile(m.storage_path!)}>
                    Open
                  </Btn>
                ) : m.external_url ? (
                  <a href={m.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-slate-100">
                    <ExternalLink className="h-3.5 w-3.5" /> Open
                  </a>
                ) : null}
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
        title="Share notes & study material"
        wide
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={create} loading={saving}>Share</Btn>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <BatchPicker batches={(batches.data ?? []).filter((b) => b.is_active)} value={form.batch_id} onChange={(v) => setForm({ ...form, batch_id: v })} />
            <Field label="Category">
              <select value={form.material_category} onChange={(e) => setForm({ ...form, material_category: e.target.value })} className={inputCls}>
                {MATERIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Title" className="sm:col-span-2">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Quadratic Equations Handwritten Notes" />
            </Field>
            <Field label="Subject">
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                <option value="">General / All</option>
                {(subjects.data ?? []).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Chapter / Topic (optional)">
              <input value={form.chapter_title} onChange={(e) => setForm({ ...form, chapter_title: e.target.value })} className={inputCls} placeholder="e.g. Chapter 4: Quadratics" />
            </Field>
            <Field label="Description (optional)" className="sm:col-span-2">
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Upload file" help="PDF, Word, PowerPoint, text or image, up to 20 MB." className="sm:col-span-2">
              <input type="file" onChange={(e) => onFilePick(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
            </Field>
            <Field label="...or external link (Google Drive / PDF link)" className="sm:col-span-2">
              <input value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="https://" className={inputCls} disabled={!!file} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
