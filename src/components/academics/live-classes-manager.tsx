"use client";

import { useState } from "react";
import { CalendarClock, ExternalLink, Plus, Radio, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { isSafeHref } from "@/lib/cms/validate";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { ALL_CLASSES, ClassPicker, startingClass } from "./class-picker";
import { currentUserId, fetchBatches, fetchStaffOptions, fetchSubjectsOptions } from "./data";

type LiveClass = {
  id: string;
  course_id: string | null;
  batch_id: string | null;
  class_level?: string | null;
  subject_id: string | null;
  teacher_id: string | null;
  title: string;
  description: string | null;
  scheduled_at: string;
  duration_minutes: number;
  meeting_url: string | null;
  meeting_id: string | null;
  passcode: string | null;
  meeting_provider: string | null;
  status: "upcoming" | "live" | "completed" | "cancelled";
  recording_url: string | null;
  created_at: string;
};

type Form = {
  id?: string;
  batch_id: string;
  /** A class, ALL_CLASSES, or empty while nothing is chosen. */
  class_level: string;
  subject_id: string;
  teacher_id: string;
  title: string;
  description: string;
  scheduled_at: string;
  duration_minutes: number;
  meeting_provider: "zoom" | "google_meet" | "other";
  meeting_url: string;
  meeting_id: string;
  passcode: string;
  status: "upcoming" | "live" | "completed" | "cancelled";
  recording_url: string;
};

function toLocalDatetimeValue(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LiveClassesManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const staff = useData(fetchStaffOptions, []);
  const [batchId, setBatchId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "live" | "upcoming" | "completed">("all");

  const list = useData<LiveClass[]>(async () => {
    let q = createClient().from("live_classes").select("*").order("scheduled_at", { ascending: false }).limit(200);
    if (batchId) q = q.eq("batch_id", batchId);
    return must(await q) as LiveClass[];
  }, [batchId]);

  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const { confirm, dialog } = useConfirm();

  function openNew() {
    const firstBatch = batches.data?.find((b) => b.id === batchId) ?? batches.data?.find((b) => b.is_active) ?? batches.data?.[0];
    const inOneHour = new Date(Date.now() + 60 * 60 * 1000);
    setForm({
      batch_id: firstBatch?.id ?? "",
      class_level: startingClass(firstBatch),
      subject_id: firstBatch?.subject_id ?? "",
      teacher_id: firstBatch?.teacher_id ?? "",
      title: "",
      description: "",
      scheduled_at: toLocalDatetimeValue(inOneHour.toISOString()),
      duration_minutes: 60,
      meeting_provider: "zoom",
      meeting_url: "",
      meeting_id: "",
      passcode: "",
      status: "upcoming",
      recording_url: "",
    });
  }

  function openEdit(c: LiveClass) {
    setForm({
      id: c.id,
      batch_id: c.batch_id ?? "",
      class_level: c.class_level ?? ALL_CLASSES,
      subject_id: c.subject_id ?? "",
      teacher_id: c.teacher_id ?? "",
      title: c.title,
      description: c.description ?? "",
      scheduled_at: toLocalDatetimeValue(c.scheduled_at),
      duration_minutes: c.duration_minutes || 60,
      meeting_provider: (c.meeting_provider === "google_meet" ? "google_meet" : c.meeting_provider === "other" ? "other" : "zoom"),
      meeting_url: c.meeting_url ?? "",
      meeting_id: c.meeting_id ?? "",
      passcode: c.passcode ?? "",
      status: c.status,
      recording_url: c.recording_url ?? "",
    });
  }

  async function save() {
    if (!form) return;
    if (!form.batch_id || form.title.trim().length < 2 || !form.scheduled_at) {
      return toast.error("Batch, class title, and date/time are required.");
    }
    if (!form.class_level) return toast.error("Choose which class this live class is for.");
    if (form.meeting_url.trim() && (!isSafeHref(form.meeting_url.trim()) || !form.meeting_url.trim().startsWith("http"))) {
      return toast.error("Meeting URL must start with https://");
    }
    if (form.recording_url.trim() && (!isSafeHref(form.recording_url.trim()) || !form.recording_url.trim().startsWith("http"))) {
      return toast.error("Recording URL must start with https://");
    }
    setSaving(true);
    try {
      const me = await currentUserId();
      const batch = batches.data?.find((b) => b.id === form.batch_id);
      const payload: Record<string, unknown> = {
        batch_id: form.batch_id,
        class_level: form.class_level === ALL_CLASSES ? null : form.class_level,
        course_id: batch?.course_id ?? null,
        subject_id: form.subject_id || batch?.subject_id || null,
        teacher_id: form.teacher_id || batch?.teacher_id || me,
        title: form.title.trim(),
        description: form.description.trim() || null,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        duration_minutes: Math.max(15, Number(form.duration_minutes) || 60),
        meeting_provider: form.meeting_provider,
        meeting_url: form.meeting_url.trim() || null,
        meeting_id: form.meeting_id.trim() || null,
        passcode: form.passcode.trim() || null,
        status: form.status,
        recording_url: form.recording_url.trim() || null,
      };
      if (!form.id) payload.created_by = me;
      const s = createClient();
      const { error } = form.id ? await s.from("live_classes").update(payload).eq("id", form.id) : await s.from("live_classes").insert(payload);
      if (error) throw error;
      toast.success(form.id ? "Live class updated." : "Live class scheduled.");
      setForm(null);
      void list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save live class.");
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(c: LiveClass, status: LiveClass["status"]) {
    const { error } = await createClient().from("live_classes").update({ status }).eq("id", c.id);
    if (error) return toast.error(error.message);
    toast.success(status === "live" ? "Class marked Live Now! Students see the Join button." : `Class marked ${status}.`);
    void list.reload();
  }

  async function remove(c: LiveClass) {
    if (!(await confirm({ title: `Delete "${c.title}"?`, message: "Students will no longer see this live session.", confirmLabel: "Delete", danger: true }))) return;
    const { error } = await createClient().from("live_classes").delete().eq("id", c.id);
    if (error) return toast.error(error.message);
    toast.success("Live class removed.");
    void list.reload();
  }

  const batchName = (id: string | null) => batches.data?.find((b) => b.id === id)?.name ?? "";
  const subjectName = (id: string | null) => subjects.data?.find((s) => s.value === id)?.label ?? "";
  const teacherName = (id: string | null) => staff.data?.find((t) => t.value === id)?.label ?? "";

  const filtered = (list.data ?? []).filter((c) => (statusFilter === "all" ? true : c.status === statusFilter));

  if (batches.error) return <ErrorNote message={batches.error} onRetry={batches.reload} />;

  return (
    <div className="space-y-5">
      {dialog}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <BatchPicker batches={batches.data ?? []} value={batchId} onChange={setBatchId} allowAll />
        <Btn onClick={openNew} disabled={!batches.data?.length}>
          <Plus className="h-4 w-4" /> Schedule live class
        </Btn>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "live", "upcoming", "completed"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
              statusFilter === st ? "bg-brand text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {st === "live" ? "Live now" : st}
          </button>
        ))}
      </div>

      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No live classes scheduled" text="Schedule a Zoom or Google Meet live session for any batch." />
      ) : (
        <ul className="space-y-3">
          {filtered.map((c) => (
            <li key={c.id} className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.status === "live" ? "red" : c.status === "upcoming" ? "blue" : c.status === "completed" ? "green" : "slate"}>
                      {c.status === "live" ? "● LIVE NOW" : c.status}
                    </Badge>
                    <Badge tone="purple">{c.meeting_provider === "google_meet" ? "Google Meet" : c.meeting_provider === "zoom" ? "Zoom" : "Live Link"}</Badge>
                    <span className="text-xs font-medium text-ink-soft">{[c.class_level, batchName(c.batch_id), subjectName(c.subject_id), teacherName(c.teacher_id)].filter(Boolean).join(" · ")}</span>
                  </div>
                  <p className="font-display text-lg font-semibold text-ink">{c.title}</p>
                  <p className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                    <CalendarClock className="h-3.5 w-3.5" /> {formatDateTime(c.scheduled_at)} · {c.duration_minutes} mins
                    {c.passcode && <span>· Passcode: <strong className="text-ink">{c.passcode}</strong></span>}
                  </p>
                  {c.description && <p className="text-sm text-ink-soft">{c.description}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.status === "upcoming" && (
                    <Btn size="sm" variant="danger" onClick={() => setStatus(c, "live")}>
                      <Radio className="h-3.5 w-3.5" /> Go live
                    </Btn>
                  )}
                  {c.status === "live" && (
                    <Btn size="sm" variant="success" onClick={() => setStatus(c, "completed")}>
                      Mark completed
                    </Btn>
                  )}
                  {c.meeting_url && c.status !== "completed" && c.status !== "cancelled" && (
                    <a href={c.meeting_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark">
                      <ExternalLink className="h-3.5 w-3.5" /> Open meeting
                    </a>
                  )}
                  {c.recording_url && (
                    <a href={c.recording_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-slate-200">
                      <Video className="h-3.5 w-3.5" /> Recording
                    </a>
                  )}
                  <Btn size="sm" variant="secondary" onClick={() => openEdit(c)}>Edit</Btn>
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(c)} aria-label="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Btn>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit live class" : "Schedule live class"}
        wide
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={save} loading={saving}>{form?.id ? "Save changes" : "Schedule class"}</Btn>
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
            <Field label="Session title" className="sm:col-span-2">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Live Doubt Solving: Quadratic Equations" />
            </Field>
            <Field label="Date & time">
              <input type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Duration (minutes)">
              <input type="number" min={15} max={300} value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Teacher">
              <select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: e.target.value })} className={inputCls}>
                <option value="">Batch teacher / Self</option>
                {(staff.data ?? []).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </Field>
            <Field label="Platform">
              <select value={form.meeting_provider} onChange={(e) => setForm({ ...form, meeting_provider: e.target.value as Form["meeting_provider"] })} className={inputCls}>
                <option value="zoom">Zoom</option>
                <option value="google_meet">Google Meet</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Meeting URL" className="sm:col-span-2">
              <input value={form.meeting_url} onChange={(e) => setForm({ ...form, meeting_url: e.target.value })} placeholder="https://meet.google.com/... or https://zoom.us/j/..." className={inputCls} />
            </Field>
            <Field label="Meeting ID (optional)">
              <input value={form.meeting_id} onChange={(e) => setForm({ ...form, meeting_id: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Passcode (optional)">
              <input value={form.passcode} onChange={(e) => setForm({ ...form, passcode: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LiveClass["status"] })} className={inputCls}>
                <option value="upcoming">Upcoming</option>
                <option value="live">Live now</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </Field>
            <Field label="Recording link (after class)">
              <input value={form.recording_url} onChange={(e) => setForm({ ...form, recording_url: e.target.value })} placeholder="https://" className={inputCls} />
            </Field>
            <Field label="Topic / Agenda (optional)" className="sm:col-span-2">
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
