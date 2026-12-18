"use client";

import { useState } from "react";
import { CalendarDays, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { CLASS_LEVELS } from "@/lib/cms/types";
import { formatDate } from "@/lib/utils";
import { isSafeHref } from "@/lib/cms/validate";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, Table, Td, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { DAYS, fetchBatchStudents, fetchBatches, fetchSubjectsOptions, fmtTime, type Batch } from "@/components/academics/data";
import type { TimetableEntry } from "@/components/academics/timetable";

type Form = { id?: string; name: string; course_id: string; teacher_id: string; subject_id: string; class_level: string; start_date: string; end_date: string; max_students: number; is_active: boolean; description: string };

export default function BatchesPage() {
  const data = useData(async () => {
    const s = createClient();
    const [batches, courses, teachers, subjects, enrol] = await Promise.all([
      fetchBatches(),
      s.from("courses").select("id,title").neq("status", "archived").order("sort_order").then((r) => must(r) as { id: string; title: string }[]),
      s.from("profiles").select("id,full_name").eq("role", "faculty").eq("is_active", true).order("full_name").then((r) => must(r) as { id: string; full_name: string }[]),
      fetchSubjectsOptions(),
      s.from("course_enrollments").select("batch_id").eq("is_active", true).not("batch_id", "is", null).then((r) => must(r) as { batch_id: string }[]),
    ]);
    return { batches, courses, teachers, subjects, enrol };
  });
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [timetableFor, setTimetableFor] = useState<Batch | null>(null);
  const [studentsFor, setStudentsFor] = useState<Batch | null>(null);

  const teacherName = (id: string | null) => data.data?.teachers.find((t) => t.id === id)?.full_name;
  const count = (id: string) => data.data?.enrol.filter((e) => e.batch_id === id).length ?? 0;

  function open(b?: Batch) {
    setForm(
      b
        ? { id: b.id, name: b.name, course_id: b.course_id, teacher_id: b.teacher_id ?? "", subject_id: b.subject_id ?? "", class_level: b.class_level ?? "", start_date: b.start_date, end_date: b.end_date ?? "", max_students: b.max_students, is_active: b.is_active, description: b.description ?? "" }
        : { name: "", course_id: "", teacher_id: "", subject_id: "", class_level: "", start_date: new Date().toISOString().slice(0, 10), end_date: "", max_students: 30, is_active: true, description: "" }
    );
  }

  async function save() {
    if (!form) return;
    if (form.name.trim().length < 2 || !form.course_id || !form.start_date) return toast.error("Name, course and start date are required.");
    if (form.end_date && form.end_date < form.start_date) return toast.error("End date must be after the start date.");
    setBusy(true);
    const row = { name: form.name.trim(), course_id: form.course_id, teacher_id: form.teacher_id || null, subject_id: form.subject_id || null, class_level: form.class_level || null, start_date: form.start_date, end_date: form.end_date || null, max_students: Number(form.max_students) || 30, is_active: form.is_active, description: form.description.trim() || null };
    const s = createClient();
    const { error } = form.id ? await s.from("batches").update(row).eq("id", form.id) : await s.from("batches").insert(row);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Batch saved.");
    setForm(null);
    void data.reload();
  }

  return (
    <div>
      <PageHeader title="Batches & timetable" description="Group students into batches, assign a teacher and set the weekly timetable." actions={<Btn onClick={() => open()}><Plus className="h-4 w-4" /> New batch</Btn>} />
      {data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading || !data.data ? (
        <Loading />
      ) : !data.data.batches.length ? (
        <Empty title="No batches yet" text="Create a batch, then enroll students into it from the Students page." />
      ) : (
        <Table head={["Batch", "Course", "Teacher", "Students", "Dates", ""]}>
          {data.data.batches.map((b) => (
            <tr key={b.id}>
              <Td><p className="font-semibold">{b.name}</p>{b.class_level && <p className="text-xs text-ink-soft">{b.class_level}</p>}{!b.is_active && <Badge>inactive</Badge>}</Td>
              <Td>{b.courses?.title ?? "–"}</Td>
              <Td>{teacherName(b.teacher_id) ?? <span className="text-amber-700">Not assigned</span>}</Td>
              <Td>{count(b.id)} / {b.max_students}</Td>
              <Td className="text-xs">{formatDate(b.start_date)}{b.end_date ? ` – ${formatDate(b.end_date)}` : ""}</Td>
              <Td className="whitespace-nowrap text-right">
                <Btn size="sm" variant="ghost" onClick={() => setStudentsFor(b)}><Users className="h-3.5 w-3.5" /> Students</Btn>
                <Btn size="sm" variant="ghost" onClick={() => setTimetableFor(b)}><CalendarDays className="h-3.5 w-3.5" /> Timetable</Btn>
                <Btn size="sm" variant="secondary" onClick={() => open(b)}><Pencil className="h-3.5 w-3.5" /> Edit</Btn>
              </Td>
            </tr>
          ))}
        </Table>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit batch" : "New batch"} wide footer={<><Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn><Btn onClick={save} loading={busy}>Save batch</Btn></>}>
        {form && data.data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Batch name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g. Class 8 Evening" /></Field>
            <Field label="Course">
              <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className={inputCls}>
                <option value="">Choose</option>
                {data.data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </Field>
            <Field label="Teacher">
              <select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: e.target.value })} className={inputCls}>
                <option value="">Not assigned</option>
                {data.data.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </Field>
            <Field label="Main subject (optional)">
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                <option value="">All subjects of the course</option>
                {data.data.subjects.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Class">
              <select value={form.class_level} onChange={(e) => setForm({ ...form, class_level: e.target.value })} className={inputCls}>
                <option value="">Not set</option>
                {CLASS_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Maximum students"><input type="number" min={1} value={form.max_students} onChange={(e) => setForm({ ...form, max_students: Number(e.target.value) })} className={inputCls} /></Field>
            <Field label="Start date"><input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className={inputCls} /></Field>
            <Field label="End date (optional)"><input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className={inputCls} /></Field>
            <Field label="Notes" className="sm:col-span-2"><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} /></Field>
            <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="h-4 w-4 accent-[#2453d6]" /> Batch is active</label>
          </div>
        )}
      </Modal>

      {timetableFor && data.data && <TimetableEditor batch={timetableFor} teachers={data.data.teachers} subjects={data.data.subjects} onClose={() => setTimetableFor(null)} />}
      {studentsFor && <BatchStudents batch={studentsFor} onClose={() => setStudentsFor(null)} />}
    </div>
  );
}

function BatchStudents({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const list = useData(() => fetchBatchStudents(batch.id), [batch.id]);
  return (
    <Modal open onClose={onClose} title={`Students in ${batch.name}`}>
      {list.error ? <ErrorNote message={list.error} /> : list.loading ? <Loading /> : !list.data?.length ? (
        <Empty title="No students yet" text="Enroll students from the Students page (Enrollments button)." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.data.map((p) => <li key={p.id} className="py-2 text-sm"><span className="font-semibold">{p.full_name}</span> <span className="text-ink-soft">{p.email}</span></li>)}
        </ul>
      )}
    </Modal>
  );
}

function TimetableEditor({ batch, teachers, subjects, onClose }: { batch: Batch; teachers: { id: string; full_name: string }[]; subjects: { value: string; label: string }[]; onClose: () => void }) {
  const list = useData<TimetableEntry[]>(async () => must(await createClient().from("timetable_entries").select("*").eq("batch_id", batch.id).order("day_of_week").order("start_time")) as TimetableEntry[], [batch.id]);
  const blank = { day_of_week: 1, start_time: "16:00", end_time: "17:00", subject_id: batch.subject_id ?? "", teacher_id: batch.teacher_id ?? "", meeting_url: "", notes: "" };
  const [row, setRow] = useState(blank);
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();

  async function add() {
    if (row.end_time <= row.start_time) return toast.error("End time must be after the start time.");
    if (row.meeting_url && (!row.meeting_url.startsWith("https://") || !isSafeHref(row.meeting_url))) return toast.error("Class links must start with https://");
    setBusy(true);
    const { error } = await createClient().from("timetable_entries").insert({ batch_id: batch.id, day_of_week: row.day_of_week, start_time: row.start_time, end_time: row.end_time, subject_id: row.subject_id || null, teacher_id: row.teacher_id || null, meeting_url: row.meeting_url.trim() || null, notes: row.notes.trim() || null });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Class added to the timetable.");
    setRow(blank);
    void list.reload();
  }

  async function remove(e: TimetableEntry) {
    if (!(await confirm({ title: "Remove this class from the timetable?", message: `${DAYS[e.day_of_week - 1]} ${fmtTime(e.start_time)}`, confirmLabel: "Remove", danger: true }))) return;
    const { error } = await createClient().from("timetable_entries").delete().eq("id", e.id);
    if (error) return toast.error(error.message);
    void list.reload();
  }

  return (
    <Modal open onClose={onClose} title={`Timetable: ${batch.name}`} wide>
      {dialog}
      {list.error ? <ErrorNote message={list.error} /> : list.loading ? <Loading /> : (
        <div className="space-y-5">
          {list.data?.length ? (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
              {list.data.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span><span className="font-semibold">{DAYS[e.day_of_week - 1]}</span> {fmtTime(e.start_time)}–{fmtTime(e.end_time)} <span className="text-ink-soft">{[subjects.find((s) => s.value === e.subject_id)?.label, teachers.find((t) => t.id === e.teacher_id)?.full_name].filter(Boolean).join(" · ")}</span></span>
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(e)} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></Btn>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-soft">No classes scheduled yet.</p>}
          <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
            <Field label="Day">
              <select value={row.day_of_week} onChange={(e) => setRow({ ...row, day_of_week: Number(e.target.value) })} className={inputCls}>
                {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
              </select>
            </Field>
            <Field label="Starts"><input type="time" value={row.start_time} onChange={(e) => setRow({ ...row, start_time: e.target.value })} className={inputCls} /></Field>
            <Field label="Ends"><input type="time" value={row.end_time} onChange={(e) => setRow({ ...row, end_time: e.target.value })} className={inputCls} /></Field>
            <Field label="Subject">
              <select value={row.subject_id} onChange={(e) => setRow({ ...row, subject_id: e.target.value })} className={inputCls}>
                <option value="">None</option>
                {subjects.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Teacher">
              <select value={row.teacher_id} onChange={(e) => setRow({ ...row, teacher_id: e.target.value })} className={inputCls}>
                <option value="">Batch teacher</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </Field>
            <Field label="Online class link"><input value={row.meeting_url} onChange={(e) => setRow({ ...row, meeting_url: e.target.value })} placeholder="https://meet.google.com/..." className={inputCls} /></Field>
            <div className="sm:col-span-3"><Btn onClick={add} loading={busy}><Plus className="h-4 w-4" /> Add class</Btn></div>
          </div>
        </div>
      )}
    </Modal>
  );
}
