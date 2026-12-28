"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, ListChecks, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, Table, Td, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { currentUserId, fetchBatches, fetchSubjectsOptions } from "./data";

type TestRow = {
  id: string;
  batch_id: string | null;
  course_id: string | null;
  subject_id: string | null;
  title: string;
  description: string | null;
  category: string | null;
  total_marks: number;
  duration_minutes: number;
  passing_marks: number;
  status: "draft" | "published" | "active" | "completed";
  scheduled_at: string | null;
  show_results_immediately: boolean;
  created_at: string;
};

type QuestionRow = {
  id: string;
  test_id: string;
  question_text: string;
  marks: number;
  negative_marks: number;
  explanation: string | null;
  sort_order: number;
  test_options?: { id: string; option_text: string; is_correct: boolean; sort_order: number }[];
};

type AttemptRow = {
  id: string;
  student_id: string;
  score: number | null;
  total_marks: number;
  percentage: number | null;
  time_taken_seconds: number | null;
  submitted_at: string | null;
};

export function TestsManager() {
  const batches = useData(() => fetchBatches(), []);
  const subjects = useData(fetchSubjectsOptions, []);
  const [batchId, setBatchId] = useState("");

  const list = useData<TestRow[]>(async () => {
    let q = createClient().from("tests").select("*").order("created_at", { ascending: false }).limit(200);
    if (batchId) q = q.eq("batch_id", batchId);
    return must(await q) as TestRow[];
  }, [batchId]);

  const [form, setForm] = useState<{
    id?: string;
    batch_id: string;
    subject_id: string;
    title: string;
    description: string;
    category: string;
    duration_minutes: number;
    total_marks: number;
    passing_marks: number;
    status: TestRow["status"];
    show_results_immediately: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const [manageQuestionsFor, setManageQuestionsFor] = useState<TestRow | null>(null);
  const [attemptsFor, setAttemptsFor] = useState<TestRow | null>(null);
  const { confirm, dialog } = useConfirm();

  function openNew() {
    const first = batches.data?.find((b) => b.is_active) ?? batches.data?.[0];
    setForm({
      batch_id: batchId || first?.id || "",
      subject_id: first?.subject_id ?? "",
      title: "",
      description: "",
      category: "Mock",
      duration_minutes: 30,
      total_marks: 40,
      passing_marks: 16,
      status: "published",
      show_results_immediately: true,
    });
  }

  async function saveTest() {
    if (!form) return;
    if (!form.batch_id || form.title.trim().length < 2) return toast.error("Choose a batch and enter a test title.");
    setSaving(true);
    try {
      const me = await currentUserId();
      const batch = batches.data?.find((b) => b.id === form.batch_id);
      const payload: Record<string, unknown> = {
        batch_id: form.batch_id,
        course_id: batch?.course_id ?? null,
        subject_id: form.subject_id || batch?.subject_id || null,
        title: form.title.trim(),
        description: form.description.trim() || null,
        category: form.category || "Mock",
        duration_minutes: Math.max(5, Number(form.duration_minutes) || 30),
        total_marks: Math.max(1, Number(form.total_marks) || 40),
        passing_marks: Math.max(0, Number(form.passing_marks) || 16),
        status: form.status,
        show_results_immediately: form.show_results_immediately,
      };
      if (!form.id) payload.created_by = me;
      const s = createClient();
      const { error } = form.id ? await s.from("tests").update(payload).eq("id", form.id) : await s.from("tests").insert(payload);
      if (error) throw error;
      toast.success(form.id ? "Test updated." : "Test created. Add MCQ questions next!");
      setForm(null);
      void list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save test.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(t: TestRow) {
    const next = t.status === "draft" ? "published" : "draft";
    const { error } = await createClient().from("tests").update({ status: next }).eq("id", t.id);
    if (error) return toast.error(error.message);
    toast.success(next === "published" ? "Test published to students." : "Test moved to draft.");
    void list.reload();
  }

  async function remove(t: TestRow) {
    if (!(await confirm({ title: `Delete "${t.title}"?`, message: "All questions and student attempts for this test will be removed.", confirmLabel: "Delete", danger: true }))) return;
    const { error } = await createClient().from("tests").delete().eq("id", t.id);
    if (error) return toast.error(error.message);
    toast.success("Test deleted.");
    void list.reload();
  }

  const batchName = (id: string | null) => batches.data?.find((b) => b.id === id)?.name ?? "";
  const subjectName = (id: string | null) => subjects.data?.find((s) => s.value === id)?.label ?? "";

  if (batches.error) return <ErrorNote message={batches.error} onRetry={batches.reload} />;

  return (
    <div className="space-y-5">
      {dialog}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <BatchPicker batches={batches.data ?? []} value={batchId} onChange={setBatchId} allowAll />
        <Btn onClick={openNew} disabled={!batches.data?.length}>
          <Plus className="h-4 w-4" /> Create CBT test
        </Btn>
      </div>

      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : !list.data?.length ? (
        <Empty title="No online tests yet" text="Create timed MCQ mock tests or chapter quizzes for your batches." />
      ) : (
        <ul className="space-y-3">
          {list.data.map((t) => (
            <li key={t.id} className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={t.status === "draft" ? "slate" : "green"}>{t.status === "draft" ? "Draft" : "Published"}</Badge>
                    <Badge tone="blue">{t.category || "Mock"}</Badge>
                    <span className="text-xs text-ink-soft">{[batchName(t.batch_id), subjectName(t.subject_id)].filter(Boolean).join(" · ")}</span>
                  </div>
                  <p className="font-display text-lg font-semibold text-ink">{t.title}</p>
                  <p className="text-xs text-ink-soft">
                    {t.duration_minutes} mins · {t.total_marks} marks (pass: {t.passing_marks}) · {t.show_results_immediately ? "Instant answer key" : "Score only"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Btn size="sm" variant="secondary" onClick={() => setManageQuestionsFor(t)}>
                    <ListChecks className="h-3.5 w-3.5" /> Questions
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setAttemptsFor(t)}>
                    <Users className="h-3.5 w-3.5" /> Attempts
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => toggleStatus(t)}>
                    {t.status === "draft" ? "Publish" : "Unpublish"}
                  </Btn>
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setForm({
                        id: t.id,
                        batch_id: t.batch_id ?? "",
                        subject_id: t.subject_id ?? "",
                        title: t.title,
                        description: t.description ?? "",
                        category: t.category ?? "Mock",
                        duration_minutes: t.duration_minutes,
                        total_marks: t.total_marks,
                        passing_marks: t.passing_marks,
                        status: t.status,
                        show_results_immediately: t.show_results_immediately,
                      })
                    }
                  >
                    Edit
                  </Btn>
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(t)} aria-label="Delete">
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
        title={form?.id ? "Edit CBT test" : "Create CBT test"}
        wide
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={saveTest} loading={saving}>Save test</Btn>
          </>
        }
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <BatchPicker batches={(batches.data ?? []).filter((b) => b.is_active)} value={form.batch_id} onChange={(v) => setForm({ ...form, batch_id: v })} />
            <Field label="Subject">
              <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                <option value="">General</option>
                {(subjects.data ?? []).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Test title" className="sm:col-span-2">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Chapter 4 Weekly Quiz: Quadratics" />
            </Field>
            <Field label="Category">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                <option value="Mock">Mock Test</option>
                <option value="Chapter Quiz">Chapter Quiz</option>
                <option value="Weekly">Weekly Test</option>
                <option value="Grand">Grand Test</option>
              </select>
            </Field>
            <Field label="Duration (minutes)">
              <input type="number" min={5} max={300} value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Total marks">
              <input type="number" min={1} value={form.total_marks} onChange={(e) => setForm({ ...form, total_marks: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Passing marks">
              <input type="number" min={0} value={form.passing_marks} onChange={(e) => setForm({ ...form, passing_marks: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Instructions (optional)" className="sm:col-span-2">
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink sm:col-span-2">
              <input
                type="checkbox"
                checked={form.show_results_immediately}
                onChange={(e) => setForm({ ...form, show_results_immediately: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Show answer key & explanations immediately after submission
            </label>
          </div>
        )}
      </Modal>

      {manageQuestionsFor && <QuestionsModal test={manageQuestionsFor} onClose={() => setManageQuestionsFor(null)} />}
      {attemptsFor && <AttemptsModal test={attemptsFor} onClose={() => setAttemptsFor(null)} />}
    </div>
  );
}

function QuestionsModal({ test, onClose }: { test: TestRow; onClose: () => void }) {
  const qs = useData<QuestionRow[]>(
    async () =>
      must(
        await createClient()
          .from("test_questions")
          .select("*, test_options(*)")
          .eq("test_id", test.id)
          .order("sort_order", { ascending: true })
      ) as QuestionRow[],
    [test.id]
  );

  const [qText, setQText] = useState("");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const [correctIdx, setCorrectIdx] = useState(0);
  const [marks, setMarks] = useState(4);
  const [negMarks, setNegMarks] = useState(1);
  const [explanation, setExplanation] = useState("");
  const [adding, setAdding] = useState(false);

  async function addQuestion() {
    if (qText.trim().length < 3) return toast.error("Enter the question text.");
    const filled = opts.map((o) => o.trim());
    if (filled.some((o) => !o)) return toast.error("Fill in all 4 options.");
    setAdding(true);
    try {
      const s = createClient();
      const inserted = must(
        await s
          .from("test_questions")
          .insert({
            test_id: test.id,
            question_text: qText.trim(),
            question_type: "mcq",
            marks: Math.max(1, Number(marks) || 4),
            negative_marks: Math.max(0, Number(negMarks) || 0),
            explanation: explanation.trim() || null,
            sort_order: (qs.data?.length ?? 0) + 1,
          })
          .select("id")
          .single()
      ) as { id: string };

      const optionRows = filled.map((text, idx) => ({
        question_id: inserted.id,
        option_text: text,
        is_correct: idx === correctIdx,
        sort_order: idx + 1,
      }));
      const { error } = await s.from("test_options").insert(optionRows);
      if (error) throw error;

      toast.success("Question added.");
      setQText("");
      setOpts(["", "", "", ""]);
      setCorrectIdx(0);
      setExplanation("");
      void qs.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add question.");
    } finally {
      setAdding(false);
    }
  }

  async function deleteQuestion(id: string) {
    const { error } = await createClient().from("test_questions").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Question removed.");
    void qs.reload();
  }

  return (
    <Modal open onClose={onClose} title={`Questions — ${test.title}`} wide>
      <div className="space-y-6">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="font-display text-sm font-semibold text-ink">Add MCQ question</p>
          <Field label="Question">
            <textarea rows={2} value={qText} onChange={(e) => setQText(e.target.value)} className={inputCls} placeholder="Enter the question..." />
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            {opts.map((opt, idx) => (
              <label key={idx} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-surface px-3 py-2">
                <input type="radio" name="correct_opt" checked={correctIdx === idx} onChange={() => setCorrectIdx(idx)} />
                <input
                  value={opt}
                  onChange={(e) => setOpts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                  placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                  className="w-full text-sm text-ink focus:outline-none"
                />
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Marks (+)">
              <input type="number" min={1} value={marks} onChange={(e) => setMarks(Number(e.target.value))} className={inputCls} />
            </Field>
            <Field label="Negative marks (-)">
              <input type="number" min={0} value={negMarks} onChange={(e) => setNegMarks(Number(e.target.value))} className={inputCls} />
            </Field>
            <Field label="Explanation (optional)">
              <input value={explanation} onChange={(e) => setExplanation(e.target.value)} className={inputCls} placeholder="Why is this correct?" />
            </Field>
          </div>
          <Btn onClick={addQuestion} loading={adding}>
            <Plus className="h-4 w-4" /> Add question
          </Btn>
        </div>

        {qs.error ? (
          <ErrorNote message={qs.error} onRetry={qs.reload} />
        ) : qs.loading ? (
          <Loading />
        ) : !qs.data?.length ? (
          <Empty title="No questions added yet" text="Use the form above to add MCQ questions to this test." />
        ) : (
          <ul className="space-y-3">
            {qs.data.map((q, i) => (
              <li key={q.id} className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">
                    Q{i + 1}. {q.question_text} <span className="ml-2 text-xs font-normal text-ink-soft">(+{q.marks} / -{q.negative_marks})</span>
                  </p>
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => deleteQuestion(q.id)} aria-label="Remove question">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Btn>
                </div>
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {(q.test_options ?? [])
                    .slice()
                    .sort((a, b) => a.sort_order - b.sort_order)
                    .map((o, oi) => (
                      <li
                        key={o.id}
                        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs ${
                          o.is_correct ? "bg-emerald-50 font-semibold text-emerald-800" : "bg-slate-50 text-ink-soft"
                        }`}
                      >
                        {o.is_correct && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                        <span>
                          {String.fromCharCode(65 + oi)}. {o.option_text}
                        </span>
                      </li>
                    ))}
                </ul>
                {q.explanation && <p className="mt-2 text-xs text-ink-soft">Explanation: {q.explanation}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

function AttemptsModal({ test, onClose }: { test: TestRow; onClose: () => void }) {
  const attempts = useData(async () => {
    const s = createClient();
    const rows = must(await s.from("test_attempts").select("id,student_id,score,total_marks,percentage,time_taken_seconds,submitted_at").eq("test_id", test.id).order("submitted_at", { ascending: false })) as AttemptRow[];
    const ids = Array.from(new Set(rows.map((r) => r.student_id)));
    const profiles = ids.length ? (must(await s.from("profiles").select("id,full_name,email").in("id", ids)) as { id: string; full_name: string; email: string | null }[]) : [];
    return { rows, profiles };
  }, [test.id]);

  return (
    <Modal open onClose={onClose} title={`Student attempts — ${test.title}`} wide>
      {attempts.error ? (
        <ErrorNote message={attempts.error} onRetry={attempts.reload} />
      ) : attempts.loading || !attempts.data ? (
        <Loading />
      ) : !attempts.data.rows.length ? (
        <Empty title="No submissions yet" text="Student scores will appear here once they submit this CBT test." icon={<ClipboardCheck className="h-6 w-6" />} />
      ) : (
        <Table head={["Student", "Score", "Percentage", "Time", "Submitted"]}>
          {attempts.data.rows.map((a) => {
            const p = attempts.data!.profiles.find((x) => x.id === a.student_id);
            return (
              <tr key={a.id}>
                <Td>
                  <p className="font-semibold">{p?.full_name ?? "Student"}</p>
                  {p?.email && <p className="text-xs text-ink-soft">{p.email}</p>}
                </Td>
                <Td className="font-semibold">
                  {a.score ?? 0} / {a.total_marks}
                </Td>
                <Td>
                  <Badge tone={(a.percentage ?? 0) >= 60 ? "green" : "yellow"}>{a.percentage ?? 0}%</Badge>
                </Td>
                <Td className="text-xs text-ink-soft">{a.time_taken_seconds ? `${Math.round(a.time_taken_seconds / 60)}m ${a.time_taken_seconds % 60}s` : "–"}</Td>
                <Td className="text-xs text-ink-soft">{a.submitted_at ? formatDateTime(a.submitted_at) : "In progress"}</Td>
              </tr>
            );
          })}
        </Table>
      )}
    </Modal>
  );
}
