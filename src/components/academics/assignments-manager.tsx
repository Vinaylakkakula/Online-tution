"use client";

import { useState } from "react";
import { Download, Paperclip, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { currentUserId, fetchBatchStudents, fetchBatches, fetchSubjectsOptions, fileUrl, uploadLearningFile, type Person } from "./data";

type Assignment = { id: string; batch_id: string; subject_id: string | null; title: string; instructions: string | null; attachment_path: string | null; due_at: string | null; max_marks: number; status: string; created_at: string };
type Submission = { id: string; assignment_id: string; student_id: string; answer_text: string | null; file_path: string | null; submitted_at: string; marks: number | null; feedback: string | null; graded_at: string | null };

const blank = { batch_id: "", subject_id: "", title: "", instructions: "", due_at: "", max_marks: 10, status: "published" };

export async function openFile(path: string) {
  try {
    window.open(await fileUrl(path), "_blank", "noopener");
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Could not open the file.");
  }
}

/** Create assignments for a batch, see submissions and grade them. Used by admins and teachers. */
export function AssignmentsManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const [batchId, setBatchId] = useState("");
  const list = useData<Assignment[]>(async () => {
    let q = createClient().from("assignments").select("*").order("created_at", { ascending: false }).limit(200);
    if (batchId) q = q.eq("batch_id", batchId);
    return must(await q) as Assignment[];
  }, [batchId]);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [grading, setGrading] = useState<Assignment | null>(null);
  const { confirm, dialog } = useConfirm();

  const batchName = (id: string) => batches.data?.find((b) => b.id === id)?.name ?? "Batch";
  const subjectName = (id: string | null) => subjects.data?.find((s) => s.value === id)?.label;

  async function create() {
    if (!form) return;
    if (!form.batch_id || form.title.trim().length < 3) return toast.error("Choose a batch and enter a title (at least 3 characters).");
    if (!(Number(form.max_marks) > 0)) return toast.error("Maximum marks must be more than 0.");
    setSaving(true);
    try {
      const me = await currentUserId();
      const attachment_path = file ? await uploadLearningFile(`materials/${form.batch_id}`, file) : null;
      const { error } = await createClient().from("assignments").insert({
        batch_id: form.batch_id,
        subject_id: form.subject_id || null,
        title: form.title.trim(),
        instructions: form.instructions.trim() || null,
        due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
        max_marks: Number(form.max_marks),
        status: form.status,
        attachment_path,
        created_by: me,
      });
      if (error) throw error;
      toast.success(form.status === "published" ? "Assignment published to the batch." : "Assignment saved as a draft.");
      setForm(null);
      setFile(null);
      void list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the assignment.");
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(a: Assignment, status: string) {
    const { error } = await createClient().from("assignments").update({ status }).eq("id", a.id);
    if (error) return toast.error(error.message);
    toast.success("Assignment updated.");
    void list.reload();
  }

  async function remove(a: Assignment) {
    if (!(await confirm({ title: `Delete "${a.title}"?`, message: "All submissions and grades for this assignment will also be deleted.", confirmLabel: "Delete", danger: true }))) return;
    const { error } = await createClient().from("assignments").delete().eq("id", a.id);
    if (error) return toast.error(error.message);
    toast.success("Assignment deleted.");
    void list.reload();
  }

  if (batches.error) return <ErrorNote message={batches.error} onRetry={batches.reload} />;
  return (
    <div className="space-y-5">
      {dialog}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <BatchPicker batches={batches.data ?? []} value={batchId} onChange={setBatchId} allowAll />
        <Btn onClick={() => setForm({ ...blank, batch_id: batchId })} disabled={!batches.data?.length}>
          <Plus className="h-4 w-4" /> New assignment
        </Btn>
      </div>
      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : !list.data?.length ? (
        <Empty title="No assignments yet" />
      ) : (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a.id} className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold text-ink">
                    {a.title} <Badge tone={a.status === "published" ? "green" : a.status === "closed" ? "slate" : "yellow"}>{a.status}</Badge>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {batchName(a.batch_id)}
                    {subjectName(a.subject_id) ? ` · ${subjectName(a.subject_id)}` : ""} · {a.max_marks} marks
                    {a.due_at ? ` · due ${formatDateTime(a.due_at)}` : ""}
                  </p>
                  {a.instructions && <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{a.instructions}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {a.attachment_path && (
                    <Btn size="sm" variant="ghost" onClick={() => openFile(a.attachment_path!)}>
                      <Paperclip className="h-3.5 w-3.5" /> File
                    </Btn>
                  )}
                  <Btn size="sm" variant="secondary" onClick={() => setGrading(a)}>
                    <Users className="h-3.5 w-3.5" /> Submissions
                  </Btn>
                  {a.status !== "published" && <Btn size="sm" variant="success" onClick={() => setStatus(a, "published")}>Publish</Btn>}
                  {a.status === "published" && <Btn size="sm" variant="ghost" onClick={() => setStatus(a, "closed")}>Close</Btn>}
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(a)} aria-label="Delete assignment">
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
        title="New assignment"
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={create} loading={saving}>{form?.status === "published" ? "Publish to batch" : "Save draft"}</Btn>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <BatchPicker batches={(batches.data ?? []).filter((b) => b.is_active)} value={form.batch_id} onChange={(v) => setForm({ ...form, batch_id: v })} />
            </div>
            <Field label="Title" className="sm:col-span-2">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} maxLength={200} />
            </Field>
            <Field label="Subject">
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                <option value="">None</option>
                {(subjects.data ?? []).map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Maximum marks">
              <input type="number" min={1} value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Due date and time">
              <input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputCls}>
                <option value="published">Publish now (students can see it)</option>
                <option value="draft">Draft (hidden from students)</option>
              </select>
            </Field>
            <Field label="Instructions" className="sm:col-span-2">
              <textarea rows={4} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Attachment (optional)" help="PDF, Word, PowerPoint or image, up to 20 MB." className="sm:col-span-2">
              <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
            </Field>
          </div>
        )}
      </Modal>

      {grading && <GradingDialog assignment={grading} onClose={() => setGrading(null)} />}
    </div>
  );
}

function GradingDialog({ assignment, onClose }: { assignment: Assignment; onClose: () => void }) {
  const data = useData(async () => {
    const [students, subs] = await Promise.all([
      fetchBatchStudents(assignment.batch_id),
      createClient().from("assignment_submissions").select("*").eq("assignment_id", assignment.id).then((r) => must(r) as Submission[]),
    ]);
    return { students, subs };
  }, [assignment.id]);
  const [edits, setEdits] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [saving, setSaving] = useState<string | null>(null);

  async function grade(s: Submission) {
    const e = edits[s.id] ?? { marks: s.marks?.toString() ?? "", feedback: s.feedback ?? "" };
    const marks = Number(e.marks);
    if (e.marks === "" || !Number.isFinite(marks) || marks < 0 || marks > Number(assignment.max_marks)) {
      toast.error(`Marks must be between 0 and ${assignment.max_marks}.`);
      return;
    }
    setSaving(s.id);
    try {
      const me = await currentUserId();
      const { error } = await createClient().from("assignment_submissions").update({ marks, feedback: e.feedback.trim() || null, graded_by: me, graded_at: new Date().toISOString() }).eq("id", s.id);
      if (error) throw error;
      toast.success("Grade saved. The student can now see it.");
      void data.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the grade.");
    } finally {
      setSaving(null);
    }
  }

  const byStudent = new Map<string, Submission>((data.data?.subs ?? []).map((s: Submission) => [s.student_id, s] as [string, Submission]));
  return (
    <Modal open onClose={onClose} title={`Submissions: ${assignment.title}`} wide>
      {data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading || !data.data ? (
        <Loading />
      ) : !data.data.students.length ? (
        <Empty title="No students in this batch" />
      ) : (
        <ul className="space-y-3">
          {data.data.students.map((p: Person) => {
            const s = byStudent.get(p.id);
            const e = s ? edits[s.id] ?? { marks: s.marks?.toString() ?? "", feedback: s.feedback ?? "" } : null;
            return (
              <li key={p.id} className="rounded-xl border border-slate-100 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{p.full_name}</p>
                  {!s ? <Badge tone="slate">Not submitted</Badge> : s.graded_at ? <Badge tone="green">Graded {s.marks}/{assignment.max_marks}</Badge> : <Badge tone="yellow">Submitted {formatDateTime(s.submitted_at)}</Badge>}
                </div>
                {s && (
                  <>
                    {s.answer_text && <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-ink">{s.answer_text}</p>}
                    {s.file_path && (
                      <Btn size="sm" variant="ghost" className="mt-2" onClick={() => openFile(s.file_path!)}>
                        <Download className="h-3.5 w-3.5" /> Open submitted file
                      </Btn>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr_auto]">
                      <input type="number" min={0} max={assignment.max_marks} value={e!.marks} onChange={(ev) => setEdits((x) => ({ ...x, [s.id]: { ...e!, marks: ev.target.value } }))} placeholder={`/ ${assignment.max_marks}`} className={inputCls} aria-label="Marks" />
                      <input value={e!.feedback} onChange={(ev) => setEdits((x) => ({ ...x, [s.id]: { ...e!, feedback: ev.target.value } }))} placeholder="Feedback for the student" className={inputCls} aria-label="Feedback" />
                      <Btn size="sm" onClick={() => grade(s)} loading={saving === s.id}>Save grade</Btn>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
