"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, ClipboardList, FileText, ListChecks, Plus, Trash2, UploadCloud, Users } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, Table, Td, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { parseQuestions, questionProblem, type ParsedQuestion } from "@/lib/tests/parse-questions";
import { currentUserId, fetchBatches, fetchSubjectsOptions, openLearningFile, removeLearningFile, uploadLearningFile } from "./data";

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
  question_paper_path: string | null;
  question_paper_name: string | null;
  question_count: number;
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
    paper_path: string | null;
    paper_name: string | null;
    paper_file: File | null;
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
      status: "draft",
      show_results_immediately: true,
      paper_path: null,
      paper_name: null,
      paper_file: null,
    });
  }

  async function saveTest() {
    if (!form) return;
    if (!form.batch_id || form.title.trim().length < 2) return toast.error("Choose a batch and enter a test title.");
    setSaving(true);
    try {
      const me = await currentUserId();
      const batch = batches.data?.find((b) => b.id === form.batch_id);
      const paperPath = form.paper_file ? await uploadLearningFile(`materials/${form.batch_id}`, form.paper_file) : form.paper_path;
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
        question_paper_path: paperPath,
        question_paper_name: paperPath ? (form.paper_file?.name ?? form.paper_name) : null,
      };
      if (!form.id) payload.created_by = me;
      const s = createClient();
      const { error } = form.id ? await s.from("tests").update(payload).eq("id", form.id) : await s.from("tests").insert(payload);
      if (error) {
        if (form.paper_file && paperPath) await removeLearningFile(paperPath);
        throw error;
      }
      const old = list.data?.find((t) => t.id === form.id)?.question_paper_path;
      if (old && old !== paperPath) void removeLearningFile(old);
      toast.success(
        form.status !== "draft" ? (form.id ? "Test updated." : "Test published.") : paperPath ? "Saved as a draft. Click Publish when students may see it." : "Saved as a draft. Add questions, then click Publish."
      );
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
    if (next === "published" && !t.question_count && !t.question_paper_path) return toast.error("Add questions or upload a question paper first.");
    const { error } = await createClient().from("tests").update({ status: next }).eq("id", t.id);
    if (error) return toast.error(error.message);
    toast.success(next === "published" ? "Published. Your students have been notified." : "Test moved to draft.");
    void list.reload();
  }

  async function remove(t: TestRow) {
    if (!(await confirm({ title: `Delete "${t.title}"?`, message: "All questions and student attempts for this test will be removed.", confirmLabel: "Delete", danger: true }))) return;
    const { error } = await createClient().from("tests").delete().eq("id", t.id);
    if (error) return toast.error(error.message);
    if (t.question_paper_path) void removeLearningFile(t.question_paper_path);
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
          <Plus className="h-4 w-4" /> Create test
        </Btn>
      </div>

      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : !list.data?.length ? (
        <Empty title="No online tests yet" text="Upload a question paper, or create a timed MCQ test, for your batches." />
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
                    {t.duration_minutes} mins · {t.total_marks} marks (pass: {t.passing_marks}) · {t.question_count} question{t.question_count === 1 ? "" : "s"} · {t.show_results_immediately ? "Instant answer key" : "Score only"}
                  </p>
                  {t.question_paper_path && (
                    <button type="button" onClick={() => openLearningFile(t.question_paper_path!).catch((e) => toast.error(e.message))} className="inline-flex max-w-full items-center gap-1.5 text-left text-sm font-semibold text-accent hover:underline">
                      <FileText className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="truncate">{t.question_paper_name ?? "Question paper"}</span>
                    </button>
                  )}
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
                        paper_path: t.question_paper_path,
                        paper_name: t.question_paper_name,
                        paper_file: null,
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
        title={form?.id ? "Edit test" : "Create test"}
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
            <PaperField
              name={form.paper_file?.name ?? form.paper_name}
              onPick={(f) => setForm({ ...form, paper_file: f })}
              onClear={() => setForm({ ...form, paper_file: null, paper_path: null, paper_name: null })}
            />
            <Field label="Who can see this test" className="sm:col-span-2" help="A published question paper can be opened straight away, so publish it when the test should begin.">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TestRow["status"] })} className={inputCls}>
                <option value="draft">Only staff (draft)</option>
                <option value="published">Students in this batch</option>
                {form.status !== "draft" && form.status !== "published" && <option value={form.status}>Students in this batch ({form.status})</option>}
              </select>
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

      {manageQuestionsFor && <QuestionsModal test={manageQuestionsFor} onClose={() => { setManageQuestionsFor(null); void list.reload(); }} />}
      {attemptsFor && <AttemptsModal test={attemptsFor} onClose={() => setAttemptsFor(null)} />}
    </div>
  );
}

function PaperField({ name, onPick, onClear }: { name: string | null; onPick: (f: File) => void; onClear: () => void }) {
  return (
    <div className="sm:col-span-2">
      <p className="mb-1.5 text-sm font-semibold text-ink">Question paper (optional)</p>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-surface px-4 py-2.5 text-sm font-semibold text-ink ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-accent hover:bg-slate-50">
          <UploadCloud className="h-4 w-4" aria-hidden="true" /> {name ? "Replace file" : "Upload question paper"}
          <input
            type="file"
            className="sr-only"
            accept="application/pdf,.doc,.docx,image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onPick(f);
            }}
          />
        </label>
        {name ? (
          <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-ink">
            <FileText className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" /> <span className="truncate">{name}</span>
            <Btn size="sm" variant="ghost" className="text-red-600" onClick={onClear}>Remove</Btn>
          </span>
        ) : (
          <span className="text-xs text-ink-soft">PDF, Word or photo, up to 20 MB. Students open it directly from their Tests page.</span>
        )}
      </div>
    </div>
  );
}

const SAMPLE = "1. What is 7 x 8?\nA) 54\nB) 56\nC) 63\nD) 48\nAnswer: B\n\n2. ...";

/** Adds a whole paper of multiple-choice questions at once from pasted text. */
function PasteQuestions({ testId, nextOrder, onAdded }: { testId: string; nextOrder: number; onAdded: () => void }) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [marks, setMarks] = useState(1);
  const [neg, setNeg] = useState(0);
  const [busy, setBusy] = useState(false);
  const found: ParsedQuestion[] = parseQuestions(text).map((q, i) => ({ ...q, correct: picked[i] ?? q.correct }));
  const waiting = found.filter(questionProblem).length;

  async function addAll() {
    setBusy(true);
    const s = createClient();
    let ids: string[] = [];
    try {
      const rows = must(
        await s
          .from("test_questions")
          .insert(found.map((q, i) => ({ test_id: testId, question_text: q.text, question_type: "mcq", marks: Math.max(1, Math.round(marks) || 1), negative_marks: Math.max(0, Math.round(neg) || 0), explanation: q.explanation || null, sort_order: nextOrder + i })))
          .select("id,sort_order")
      ) as { id: string; sort_order: number }[];
      ids = rows.map((r) => r.id);
      const options = rows.flatMap((r) => {
        const q = found[r.sort_order - nextOrder];
        return q.options.map((o, i) => ({ question_id: r.id, option_text: o, is_correct: i === q.correct, sort_order: i + 1 }));
      });
      const { error } = await s.from("test_options").insert(options);
      if (error) throw error;
      toast.success(`${rows.length} question${rows.length === 1 ? "" : "s"} added.`);
      setText("");
      setPicked({});
      onAdded();
    } catch (e) {
      // Never leave questions behind without their options.
      if (ids.length) await s.from("test_questions").delete().in("id", ids);
      toast.error(e instanceof Error ? e.message : "Could not add the questions.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Field label="Paste questions" help="Copy them from your Word or PDF paper. Number each question and letter each option. The answers can follow each question or come at the end under “Answer key”.">
        <textarea rows={8} value={text} onChange={(e) => { setText(e.target.value); setPicked({}); }} className={inputCls} placeholder={SAMPLE} />
      </Field>
      {text.trim() && !found.length && <p className="text-sm text-red-600">No questions found. Start each one with its number, for example “1. ”.</p>}
      {found.length > 0 && (
        <>
          <p className="text-sm font-semibold text-ink" role="status">
            {found.length} question{found.length === 1 ? "" : "s"} found{waiting ? `, ${waiting} need${waiting === 1 ? "s" : ""} attention` : ". Check them, then add."}
          </p>
          <ol className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {found.map((q, i) => {
              const problem = questionProblem(q);
              return (
                <li key={i} className={`rounded-xl border bg-surface p-3 text-sm ${problem ? "border-amber-300" : "border-slate-200"}`}>
                  <p className="whitespace-pre-line font-semibold text-ink">{i + 1}. {q.text}</p>
                  {problem && <p className="mt-1 text-xs font-semibold text-amber-800">{problem}</p>}
                  <div className="mt-2 grid gap-1 sm:grid-cols-2">
                    {q.options.map((o, oi) => (
                      <label key={oi} className={`flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1 ${q.correct === oi ? "bg-emerald-50 font-semibold text-emerald-800" : "text-ink-soft"}`}>
                        <input type="radio" className="mt-1" name={`paste-${i}`} checked={q.correct === oi} onChange={() => setPicked((p) => ({ ...p, [i]: oi }))} />
                        <span>{String.fromCharCode(65 + oi)}. {o}</span>
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Marks for each"><input type="number" min={1} value={marks} onChange={(e) => setMarks(Number(e.target.value))} className={inputCls} /></Field>
            <Field label="Negative marks for each"><input type="number" min={0} value={neg} onChange={(e) => setNeg(Number(e.target.value))} className={inputCls} /></Field>
          </div>
          <Btn onClick={addAll} loading={busy} disabled={waiting > 0}><Plus className="h-4 w-4" /> Add {found.length} question{found.length === 1 ? "" : "s"}</Btn>
        </>
      )}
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
  const [mode, setMode] = useState<"one" | "paste">("one");
  const nextOrder = Math.max(0, ...(qs.data ?? []).map((q) => q.sort_order)) + 1;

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
            sort_order: nextOrder,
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
          <div className="flex flex-wrap gap-2" role="group" aria-label="How to add questions">
            {([["one", "Add one question", Plus], ["paste", "Paste a whole paper", ClipboardList]] as const).map(([k, label, Icon]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${mode === k ? "bg-brand text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"}`}>
                <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          {mode === "paste" ? <PasteQuestions testId={test.id} nextOrder={nextOrder} onAdded={() => void qs.reload()} /> : <>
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
          </>}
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
