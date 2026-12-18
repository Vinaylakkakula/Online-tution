"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Btn, Empty, ErrorNote, Field, Loading, Modal, Table, Td, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { currentUserId, fetchBatchStudents, fetchBatches, fetchSubjectsOptions, todayStr, type Person } from "./data";

type Result = { id: string; student_id: string; batch_id: string | null; subject_id: string | null; exam_name: string; exam_date: string; marks_obtained: number; max_marks: number; remarks: string | null };

/** Enter and review exam/test results per batch. Used by admins and teachers. */
export function ResultsManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const [batchId, setBatchId] = useState("");
  const data = useData(async () => {
    if (!batchId) return { students: [] as Person[], results: [] as Result[] };
    const [students, results] = await Promise.all([
      fetchBatchStudents(batchId),
      createClient().from("exam_results").select("*").eq("batch_id", batchId).order("exam_date", { ascending: false }).then((r) => must(r) as Result[]),
    ]);
    return { students, results };
  }, [batchId]);
  const [form, setForm] = useState<{ exam_name: string; exam_date: string; subject_id: string; max_marks: string; marks: Record<string, string> } | null>(null);
  const [saving, setSaving] = useState(false);
  const { confirm, dialog } = useConfirm();

  const exams = useMemo(() => {
    const groups = new Map<string, Result[]>();
    for (const r of data.data?.results ?? []) {
      const k = `${r.exam_name}|${r.exam_date}|${r.subject_id ?? ""}`;
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    return Array.from(groups.entries());
  }, [data.data]);
  const name = (id: string) => data.data?.students.find((s) => s.id === id)?.full_name ?? "Former student";
  const subjectName = (id: string | null) => subjects.data?.find((s) => s.value === id)?.label;

  async function save() {
    if (!form || !data.data) return;
    const max = Number(form.max_marks);
    if (form.exam_name.trim().length < 2) return toast.error("Enter the exam or test name.");
    if (!(max > 0)) return toast.error("Maximum marks must be more than 0.");
    const entries = Object.entries(form.marks).filter(([, v]) => v !== "");
    if (!entries.length) return toast.error("Enter marks for at least one student.");
    const bad = entries.find(([, v]) => !(Number(v) >= 0 && Number(v) <= max));
    if (bad) return toast.error(`Marks must be between 0 and ${max} (check ${name(bad[0])}).`);
    setSaving(true);
    try {
      const me = await currentUserId();
      const rows = entries.map(([student_id, v]) => ({ student_id, batch_id: batchId, subject_id: form.subject_id || null, exam_name: form.exam_name.trim(), exam_date: form.exam_date, marks_obtained: Number(v), max_marks: max, entered_by: me }));
      const { error } = await createClient().from("exam_results").insert(rows);
      if (error) throw error;
      toast.success(`Results saved for ${rows.length} student${rows.length === 1 ? "" : "s"}.`);
      setForm(null);
      void data.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save results.");
    } finally {
      setSaving(false);
    }
  }

  async function removeExam(rows: Result[]) {
    if (!(await confirm({ title: `Delete "${rows[0].exam_name}" results?`, message: `This removes the results for ${rows.length} student(s).`, confirmLabel: "Delete", danger: true }))) return;
    const { error } = await createClient().from("exam_results").delete().in("id", rows.map((r) => r.id));
    if (error) return toast.error(error.message);
    toast.success("Results deleted.");
    void data.reload();
  }

  if (batches.error) return <ErrorNote message={batches.error} onRetry={batches.reload} />;
  return (
    <div className="space-y-5">
      {dialog}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <BatchPicker batches={batches.data ?? []} value={batchId} onChange={setBatchId} />
        <Btn onClick={() => setForm({ exam_name: "", exam_date: todayStr(), subject_id: "", max_marks: "100", marks: {} })} disabled={!batchId || !data.data?.students.length}>
          <Plus className="h-4 w-4" /> Enter results
        </Btn>
      </div>
      {!batchId ? (
        <Empty title="Choose a batch to see results" />
      ) : data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading ? (
        <Loading />
      ) : !exams.length ? (
        <Empty title="No results entered for this batch yet" />
      ) : (
        exams.map(([k, rows]) => (
          <div key={k} className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-ink">
                {rows[0].exam_name} <span className="font-normal text-ink-soft">· {formatDate(rows[0].exam_date)}{subjectName(rows[0].subject_id) ? ` · ${subjectName(rows[0].subject_id)}` : ""}</span>
              </p>
              <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => removeExam(rows)}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Btn>
            </div>
            <Table head={["Student", "Marks", "Percentage"]}>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td className="font-medium">{name(r.student_id)}</Td>
                  <Td>{r.marks_obtained} / {r.max_marks}</Td>
                  <Td>{Math.round((Number(r.marks_obtained) / Number(r.max_marks)) * 100)}%</Td>
                </tr>
              ))}
            </Table>
          </div>
        ))
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title="Enter results" wide footer={<><Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn><Btn onClick={save} loading={saving}>Save results</Btn></>}>
        {form && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Exam / test name"><input value={form.exam_name} onChange={(e) => setForm({ ...form, exam_name: e.target.value })} className={inputCls} placeholder="e.g. Unit test 2" /></Field>
              <Field label="Date"><input type="date" value={form.exam_date} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} className={inputCls} /></Field>
              <Field label="Subject">
                <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                  <option value="">None</option>
                  {(subjects.data ?? []).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Maximum marks"><input type="number" min={1} value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} className={inputCls} /></Field>
            </div>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
              {data.data?.students.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="text-sm font-medium text-ink">{s.full_name}</span>
                  <input type="number" min={0} max={Number(form.max_marks) || undefined} value={form.marks[s.id] ?? ""} onChange={(e) => setForm({ ...form, marks: { ...form.marks, [s.id]: e.target.value } })} className={`${inputCls} w-28`} placeholder="Absent" aria-label={`Marks for ${s.full_name}`} />
                </li>
              ))}
            </ul>
            <p className="text-xs text-ink-soft">Leave a box empty if the student did not take the exam.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
