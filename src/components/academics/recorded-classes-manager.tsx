"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Play, Plus, Search, Trash2, UploadCloud, Video } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { isSafeHref } from "@/lib/cms/validate";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { ALL_CLASSES, ClassPicker, startingClass } from "./class-picker";
import { currentUserId, fetchBatches, fetchStaffOptions, fetchSubjectsOptions, uploadVideoFile } from "./data";
import { VideoPlayer } from "./video-player";
import { ProtectedPlayer } from "./protected-player";
import { uploadCourseVideo } from "./r2-upload";

type Lesson = {
  id: string;
  course_id: string | null;
  batch_id: string | null;
  class_level?: string | null;
  subject_id: string | null;
  chapter_title: string | null;
  teacher_id: string | null;
  title: string;
  description: string | null;
  video_url: string | null;
  storage_path: string | null;
  video_asset_id: string | null;
  duration_minutes: number;
  sort_order: number;
  is_free_preview: boolean;
  is_published: boolean;
  created_at: string;
};

type Form = {
  id?: string;
  batch_id: string;
  /** A class, ALL_CLASSES, or empty while nothing is chosen. */
  class_level: string;
  subject_id: string;
  chapter_title: string;
  teacher_id: string;
  title: string;
  description: string;
  duration_minutes: number;
  source_mode: "url" | "upload" | "large";
  video_url: string;
  is_free_preview: boolean;
  is_published: boolean;
};

function AssetBadge({ asset }: { asset?: { status: string; progress: number; error: string | null } }) {
  if (!asset || asset.status === "ready") return <Badge tone="purple">Protected video</Badge>;
  if (asset.status === "failed") return <span title={asset.error ?? undefined}><Badge tone="red">Could not be prepared</Badge></span>;
  return <Badge tone="yellow">{asset.status === "processing" ? `Preparing ${asset.progress}%` : "Waiting to be prepared"}</Badge>;
}

export function RecordedClassesManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const staff = useData(fetchStaffOptions, []);
  const [batchId, setBatchId] = useState("");
  const [search, setSearch] = useState("");

  const list = useData<Lesson[]>(async () => {
    let q = createClient().from("lessons").select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: false }).limit(300);
    if (batchId) q = q.eq("batch_id", batchId);
    return must(await q) as Lesson[];
  }, [batchId]);

  // Processing status of large videos, refreshed while any of them is still being prepared.
  const assets = useData<{ id: string; status: string; progress: number; error: string | null }[]>(async () => must(await createClient().from("video_assets").select("id,status,progress,error").order("created_at", { ascending: false }).limit(300)), []);
  const waiting = !!assets.data?.some((a) => a.status === "uploaded" || a.status === "processing");
  const reloadAssets = assets.reload;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void reloadAssets(), 20000);
    return () => clearInterval(t);
  }, [waiting, reloadAssets]);

  const [form, setForm] = useState<Form | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<Lesson | null>(null);
  const { confirm, dialog } = useConfirm();

  function openNew() {
    const firstBatch = batches.data?.find((b) => b.id === batchId) ?? batches.data?.find((b) => b.is_active) ?? batches.data?.[0];
    setVideoFile(null);
    setForm({
      batch_id: firstBatch?.id ?? "",
      class_level: startingClass(firstBatch),
      subject_id: firstBatch?.subject_id ?? "",
      chapter_title: "",
      teacher_id: firstBatch?.teacher_id ?? "",
      title: "",
      description: "",
      duration_minutes: 45,
      source_mode: "url",
      video_url: "",
      is_free_preview: false,
      is_published: true,
    });
  }

  function openEdit(l: Lesson) {
    setVideoFile(null);
    setForm({
      id: l.id,
      batch_id: l.batch_id ?? "",
      class_level: l.class_level ?? ALL_CLASSES,
      subject_id: l.subject_id ?? "",
      chapter_title: l.chapter_title ?? "",
      teacher_id: l.teacher_id ?? "",
      title: l.title,
      description: l.description ?? "",
      duration_minutes: l.duration_minutes || 30,
      source_mode: l.video_asset_id ? "large" : l.storage_path && !l.video_url ? "upload" : "url",
      video_url: l.video_url ?? "",
      is_free_preview: l.is_free_preview,
      is_published: l.is_published,
    });
  }

  function handleFileChange(file: File | null) {
    setVideoFile(file);
    if (!file || !form) return;
    if (!form.title.trim()) {
      const clean = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ");
      setForm((f) => (f ? { ...f, title: clean.charAt(0).toUpperCase() + clean.slice(1) } : f));
    }
    try {
      const el = document.createElement("video");
      el.preload = "metadata";
      el.onloadedmetadata = () => {
        URL.revokeObjectURL(el.src);
        const mins = Math.max(1, Math.round(el.duration / 60));
        if (Number.isFinite(mins) && mins > 0) setForm((f) => (f ? { ...f, duration_minutes: mins } : f));
      };
      el.src = URL.createObjectURL(file);
    } catch {
      // Ignore metadata probe errors
    }
  }

  async function save() {
    if (!form) return;
    if (!form.batch_id) return toast.error("Please choose a batch.");
    if (!form.class_level) return toast.error("Choose which class this recording is for.");
    if (form.title.trim().length < 2) return toast.error("Enter a lecture title.");
    if (form.source_mode === "url") {
      if (!form.video_url.trim() && !form.id) return toast.error("Enter a YouTube, Vimeo, Drive, or MP4 video URL.");
      if (form.video_url.trim() && (!isSafeHref(form.video_url.trim()) || !form.video_url.trim().startsWith("http"))) {
        return toast.error("Video URL must start with https://");
      }
    } else if (!videoFile && !form.id) {
      return toast.error("Select a video file to upload.");
    }

    setSaving(true);
    try {
      const me = await currentUserId();
      const batch = batches.data?.find((b) => b.id === form.batch_id);
      let storage_path: string | undefined;
      if (form.source_mode === "upload" && videoFile) {
        storage_path = await uploadVideoFile(`materials/${form.batch_id}`, videoFile);
      }
      let video_asset_id: string | undefined;
      if (form.source_mode === "large" && videoFile) {
        abort.current = new AbortController();
        setProgress(0);
        video_asset_id = await uploadCourseVideo(videoFile, setProgress, abort.current.signal);
      }

      const payload: Record<string, unknown> = {
        batch_id: form.batch_id,
        class_level: form.class_level === ALL_CLASSES ? null : form.class_level,
        course_id: batch?.course_id ?? null,
        subject_id: form.subject_id || batch?.subject_id || null,
        chapter_title: form.chapter_title.trim() || null,
        teacher_id: form.teacher_id || batch?.teacher_id || me,
        title: form.title.trim(),
        description: form.description.trim() || null,
        duration_minutes: Math.max(1, Number(form.duration_minutes) || 30),
        is_free_preview: form.is_free_preview,
        is_published: form.is_published,
      };
      if (form.source_mode === "url") {
        payload.video_url = form.video_url.trim() || null;
        payload.video_asset_id = null;
        if (!form.id) payload.storage_path = null;
      } else if (video_asset_id) {
        payload.video_asset_id = video_asset_id;
        payload.video_url = null;
        payload.storage_path = null;
      } else if (storage_path) {
        payload.storage_path = storage_path;
        payload.video_asset_id = null;
        payload.video_url = null;
      }
      if (!form.id) payload.uploaded_by = me;

      const s = createClient();
      const { error } = form.id ? await s.from("lessons").update(payload).eq("id", form.id) : await s.from("lessons").insert(payload);
      if (error) throw error;

      toast.success(form.id ? "Recorded lecture updated." : "Recorded lecture added.");
      setForm(null);
      setVideoFile(null);
      void list.reload();
      void assets.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save lecture.");
    } finally {
      setProgress(null);
      abort.current = null;
      setSaving(false);
    }
  }

  async function togglePublish(l: Lesson) {
    const { error } = await createClient().from("lessons").update({ is_published: !l.is_published }).eq("id", l.id);
    if (error) return toast.error(error.message);
    toast.success(l.is_published ? "Lecture hidden from students." : "Lecture published to students.");
    void list.reload();
  }

  async function remove(l: Lesson) {
    if (!(await confirm({ title: `Delete "${l.title}"?`, message: "Students will lose access to this recording.", confirmLabel: "Delete", danger: true }))) return;
    const s = createClient();
    const { error } = await s.from("lessons").delete().eq("id", l.id);
    if (error) return toast.error(error.message);
    if (l.storage_path) await s.storage.from("learning-materials").remove([l.storage_path]);
    toast.success("Recorded lecture deleted.");
    void list.reload();
  }

  const batchName = (id: string | null) => batches.data?.find((b) => b.id === id)?.name ?? "";
  const subjectName = (id: string | null) => subjects.data?.find((s) => s.value === id)?.label ?? "";
  const teacherName = (id: string | null) => staff.data?.find((t) => t.value === id)?.label ?? "";

  const filtered = (list.data ?? []).filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return l.title.toLowerCase().includes(q) || (l.chapter_title ?? "").toLowerCase().includes(q) || (l.description ?? "").toLowerCase().includes(q);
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
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search lecture or chapter..." className={inputCls + " pl-9 sm:w-64"} />
          </div>
        </div>
        <Btn onClick={openNew} disabled={!batches.data?.length}>
          <Plus className="h-4 w-4" /> Add recorded lecture
        </Btn>
      </div>

      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No recorded lectures yet" text="Upload an MP4/WebM recording or link a YouTube/Vimeo lecture for your students." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((l) => (
            <li key={l.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setPreview(l)}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent hover:bg-accent-soft-2"
                  aria-label={`Preview ${l.title}`}
                >
                  <Play className="h-5 w-5" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={l.is_published ? "green" : "slate"}>{l.is_published ? "Published" : "Draft"}</Badge>
                    {l.video_asset_id ? <AssetBadge asset={assets.data?.find((a) => a.id === l.video_asset_id)} /> : l.storage_path ? <Badge tone="purple">Uploaded Video</Badge> : <Badge tone="blue">Video Link</Badge>}
                    {l.is_free_preview && <Badge tone="yellow">Free Preview</Badge>}
                  </div>
                  <p className="mt-1 font-semibold text-ink">{l.title}</p>
                  <p className="text-xs text-ink-soft">
                    {[l.class_level, batchName(l.batch_id), subjectName(l.subject_id), l.chapter_title, teacherName(l.teacher_id), `${l.duration_minutes} mins`, formatDate(l.created_at)].filter(Boolean).join(" · ")}
                  </p>
                  {l.description && <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{l.description}</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-2">
                <Btn size="sm" variant="secondary" onClick={() => setPreview(l)}>
                  <Video className="h-3.5 w-3.5" /> Play
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => togglePublish(l)}>
                  {l.is_published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {l.is_published ? "Unpublish" : "Publish"}
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => openEdit(l)}>Edit</Btn>
                <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(l)} aria-label="Delete">
                  <Trash2 className="h-3.5 w-3.5" />
                </Btn>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!form}
        onClose={() => (saving ? toast.message("Please wait for the upload, or cancel it first.") : setForm(null))}
        title={form?.id ? "Edit recorded lecture" : "Add recorded lecture"}
        wide
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={save} loading={saving}>{form?.id ? "Save changes" : "Add lecture"}</Btn>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <BatchPicker batches={(batches.data ?? []).filter((b) => b.is_active)} value={form.batch_id} onChange={(v) => setForm({ ...form, batch_id: v, class_level: startingClass(batches.data?.find((b) => b.id === v)) })} />
            <ClassPicker batch={batches.data?.find((b) => b.id === form.batch_id)} value={form.class_level} onChange={(v) => setForm({ ...form, class_level: v })} />
            <Field label="Subject">
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                <option value="">General</option>
                {(subjects.data ?? []).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Lecture title" className="sm:col-span-2">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Lecture 1: Laws of Motion & Free Body Diagrams" />
            </Field>
            <Field label="Chapter / Module">
              <input value={form.chapter_title} onChange={(e) => setForm({ ...form, chapter_title: e.target.value })} className={inputCls} placeholder="e.g. Chapter 3: Laws of Motion" />
            </Field>
            <Field label="Teacher">
              <select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: e.target.value })} className={inputCls}>
                <option value="">Batch teacher / Self</option>
                {(staff.data ?? []).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </Field>
            <Field label="Duration (minutes)">
              <input type="number" min={1} max={600} value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Video source">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, source_mode: "url" })}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ring-1 ${form.source_mode === "url" ? "bg-accent-soft text-accent ring-accent" : "bg-surface text-ink-soft ring-slate-200"}`}
                >
                  YouTube / Link
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, source_mode: "upload" })}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ring-1 ${form.source_mode === "upload" ? "bg-accent-soft text-accent ring-accent" : "bg-surface text-ink-soft ring-slate-200"}`}
                >
                  Small file
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, source_mode: "large" })}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ring-1 ${form.source_mode === "large" ? "bg-accent-soft text-accent ring-accent" : "bg-surface text-ink-soft ring-slate-200"}`}
                >
                  Large, protected
                </button>
              </div>
            </Field>
            {form.source_mode === "url" ? (
              <Field label="Video URL" help="Paste a YouTube, Vimeo, Google Drive, or direct .mp4 link." className="sm:col-span-2">
                <input value={form.video_url} onChange={(e) => setForm({ ...form, video_url: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." className={inputCls} />
              </Field>
            ) : (
              <Field label="Upload video file" help={form.source_mode === "large" ? "Up to 5 GB. The video is prepared in several qualities and only plays for students with access. Keep this page open until the upload finishes." : "MP4, WebM or MOV up to 50 MB."} className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-ink-soft hover:bg-slate-100">
                  <UploadCloud className="h-5 w-5 text-accent" />
                  <span className="truncate">{videoFile ? `${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(1)} MB)` : "Click to choose a video file..."}</span>
                  <input type="file" accept="video/mp4,video/webm,video/quicktime,.mkv" className="hidden" onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)} />
                </label>
              </Field>
            )}
            {progress !== null && (
              <div className="sm:col-span-2">
                <div className="mb-1 flex items-center justify-between text-sm"><span className="font-semibold text-ink">Uploading {progress}%</span><Btn size="sm" variant="ghost" onClick={() => abort.current?.abort()}>Cancel upload</Btn></div>
                <progress value={progress} max={100} className="h-2 w-full accent-brand" aria-label="Upload progress" />
              </div>
            )}
            <Field label="Notes / Description (optional)" className="sm:col-span-2">
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink">
              <input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} className="h-4 w-4 rounded" />
              Publish immediately to enrolled students
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink">
              <input type="checkbox" checked={form.is_free_preview} onChange={(e) => setForm({ ...form, is_free_preview: e.target.checked })} className="h-4 w-4 rounded" />
              Allow as free preview
            </label>
          </div>
        )}
      </Modal>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.title ?? "Lecture preview"} wide>
        {preview && (
          <div className="space-y-3">
            {preview.video_asset_id ? <ProtectedPlayer lessonId={preview.id} title={preview.title} initialSeconds={0} /> : <VideoPlayer storagePath={preview.storage_path} videoUrl={preview.video_url} title={preview.title} />}
            {preview.description && <p className="text-sm text-ink-soft">{preview.description}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
