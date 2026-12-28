"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, FileCheck2, FileText, Flag, Trophy, XCircle } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, PageHeader } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { openLearningFile } from "@/components/academics/data";
import { useNoticeReload } from "@/components/portal/notification-center";
import { loadStudentBase } from "../shared";

type TestRow = {
  id: string;
  batch_id: string | null;
  subject_id: string | null;
  title: string;
  description: string | null;
  category: string | null;
  total_marks: number;
  duration_minutes: number;
  passing_marks: number;
  status: string;
  show_results_immediately: boolean;
  question_paper_path: string | null;
  question_paper_name: string | null;
  question_count: number;
  created_at: string;
};

type AttemptRow = {
  id: string;
  test_id: string;
  score: number | null;
  total_marks: number;
  percentage: number | null;
  submitted_at: string | null;
};

type RunnerQuestion = {
  id: string;
  question_text: string;
  marks: number;
  negative_marks: number;
  options: { id: string; option_text: string }[];
};

type RunnerPayload = {
  test: {
    id: string;
    title: string;
    description: string | null;
    category: string | null;
    total_marks: number;
    duration_minutes: number;
    passing_marks: number;
    show_results_immediately: boolean;
  };
  questions: RunnerQuestion[];
};

type SubmitResult = {
  attempt_id: string;
  score: number;
  total_marks: number;
  percentage: number;
  show_results_immediately: boolean;
  breakdown: {
    question_id: string;
    question_text: string;
    chosen_option_id: string | null;
    correct_option_id: string | null;
    is_correct: boolean;
    marks: number;
    negative_marks: number;
    explanation: string | null;
  }[];
};

function fmtCountdown(secs: number) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function StudentTestsPage() {
  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [tests, attempts] = await Promise.all([
      s.from("tests").select("id,batch_id,subject_id,title,description,category,total_marks,duration_minutes,passing_marks,status,show_results_immediately,question_paper_path,question_paper_name,question_count,created_at").neq("status", "draft").order("created_at", { ascending: false }).then((r) => must(r) as TestRow[]),
      s.from("test_attempts").select("id,test_id,score,total_marks,percentage,submitted_at").eq("student_id", base.me).order("submitted_at", { ascending: false }).then((r) => must(r) as AttemptRow[]),
    ]);
    return { ...base, tests, attempts };
  });
  useNoticeReload(["test"], reload);

  const openPaper = (path: string) => openLearningFile(path).catch((e) => toast.error(e instanceof Error ? e.message : "Could not open the question paper."));

  const [runner, setRunner] = useState<RunnerPayload | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  useEffect(() => {
    if (!runner || result) return;
    const t = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [runner, result]);

  useEffect(() => {
    if (runner && !result && timeLeft === 0 && !submitting) {
      void submitTest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner, result, timeLeft]);

  async function startTest(t: TestRow) {
    setStartingId(t.id);
    try {
      const res = await createClient().rpc("get_test_for_student", { p_test_id: t.id });
      if (res.error) throw res.error;
      const payload = res.data as RunnerPayload;
      if (!payload.questions.length) {
        toast.error("This test does not have any questions yet.");
        return;
      }
      setRunner(payload);
      setResult(null);
      setIdx(0);
      setAnswers({});
      setFlagged({});
      setTimeLeft(Math.max(1, payload.test.duration_minutes) * 60);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load test.");
    } finally {
      setStartingId(null);
    }
  }

  async function submitTest() {
    if (!runner || submitting) return;
    setSubmitting(true);
    try {
      const totalSecs = Math.max(1, runner.test.duration_minutes) * 60;
      const taken = Math.max(0, totalSecs - timeLeft);
      const res = await createClient().rpc("submit_test_attempt", {
        p_test_id: runner.test.id,
        p_answers: answers,
        p_time_taken: taken,
      });
      if (res.error) throw res.error;
      setResult(res.data as SubmitResult);
      toast.success("Test submitted!");
      void reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit test.");
    } finally {
      setSubmitting(false);
    }
  }

  if (runner && result) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-gradient-to-br from-brand-dark to-brand p-6 text-white sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/80">Test Result</p>
          <h1 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">{runner.test.title}</h1>
          <div className="mt-5 grid grid-cols-3 gap-4 rounded-2xl bg-white/10 p-4 text-center">
            <div>
              <p className="text-xs text-white/80">Score</p>
              <p className="font-display text-2xl font-bold">{result.score} / {result.total_marks}</p>
            </div>
            <div>
              <p className="text-xs text-white/80">Percentage</p>
              <p className="font-display text-2xl font-bold">{result.percentage}%</p>
            </div>
            <div>
              <p className="text-xs text-white/80">Status</p>
              <p className="font-display text-2xl font-bold">{result.score >= runner.test.passing_marks ? "Passed" : "Review"}</p>
            </div>
          </div>
        </div>

        {result.show_results_immediately && result.breakdown.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-ink">Answer key & explanations</h2>
            {result.breakdown.map((b, i) => {
              const q = runner.questions.find((x) => x.id === b.question_id);
              const chosenText = q?.options.find((o) => o.id === b.chosen_option_id)?.option_text;
              const correctText = q?.options.find((o) => o.id === b.correct_option_id)?.option_text;
              return (
                <div key={b.question_id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-ink">Q{i + 1}. {b.question_text}</p>
                    {b.is_correct ? (
                      <Badge tone="green"><CheckCircle2 className="mr-1 h-3.5 w-3.5" /> +{b.marks}</Badge>
                    ) : b.chosen_option_id ? (
                      <Badge tone="red"><XCircle className="mr-1 h-3.5 w-3.5" /> -{b.negative_marks}</Badge>
                    ) : (
                      <Badge>Skipped</Badge>
                    )}
                  </div>
                  <div className="mt-2 space-y-1 text-sm">
                    <p className="text-ink-soft">Your answer: <strong className="text-ink">{chosenText ?? "Not answered"}</strong></p>
                    <p className="text-emerald-700">Correct answer: <strong>{correctText ?? "–"}</strong></p>
                    {b.explanation && <p className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-ink-soft">{b.explanation}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Btn onClick={() => { setRunner(null); setResult(null); }}>
          Back to all tests
        </Btn>
      </div>
    );
  }

  if (runner) {
    const q = runner.questions[idx];
    const paper = data?.tests.find((t) => t.id === runner.test.id)?.question_paper_path;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
          <div>
            <p className="text-xs font-semibold text-ink-soft">{runner.test.category || "CBT Exam"}</p>
            <h1 className="font-display text-lg font-semibold text-ink">{runner.test.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {paper && <Btn variant="secondary" onClick={() => openPaper(paper)}><FileText className="h-4 w-4" /> Question paper</Btn>}
            <span className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold ${timeLeft < 60 ? "bg-red-50 text-red-600" : "bg-accent-soft text-accent"}`}>
              <Clock className="h-4 w-4" /> {fmtCountdown(timeLeft)}
            </span>
            <Btn variant="success" onClick={submitTest} loading={submitting}>Submit test</Btn>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-100 bg-surface p-6 shadow-sm lg:col-span-8 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <Badge tone="purple">Question {idx + 1} of {runner.questions.length}</Badge>
              <span className="text-xs text-ink-soft">+{q.marks} marks / -{q.negative_marks} negative</span>
            </div>
            <p className="text-base font-semibold text-ink">{q.question_text}</p>
            <div className="space-y-2.5">
              {q.options.map((o, oi) => {
                const picked = answers[q.id] === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: o.id }))}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                      picked ? "border-plum bg-plum-soft font-semibold text-ink" : "border-slate-200 bg-surface text-ink-soft hover:bg-slate-50"
                    }`}
                  >
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${picked ? "bg-plum-fill text-white" : "bg-slate-100 text-ink"}`}>
                      {String.fromCharCode(65 + oi)}
                    </span>
                    <span>{o.option_text}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <div className="flex gap-2">
                <Btn size="sm" variant="ghost" onClick={() => setFlagged((f) => ({ ...f, [q.id]: !f[q.id] }))}>
                  <Flag className={`h-3.5 w-3.5 ${flagged[q.id] ? "fill-amber-500 text-amber-500" : ""}`} /> {flagged[q.id] ? "Flagged" : "Flag"}
                </Btn>
                {answers[q.id] && (
                  <Btn size="sm" variant="ghost" onClick={() => setAnswers((prev) => { const next = { ...prev }; delete next[q.id]; return next; })}>
                    Clear
                  </Btn>
                )}
              </div>
              <div className="flex gap-2">
                <Btn size="sm" variant="secondary" disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}>
                  <ArrowLeft className="h-3.5 w-3.5" /> Prev
                </Btn>
                {idx < runner.questions.length - 1 ? (
                  <Btn size="sm" onClick={() => setIdx((i) => Math.min(runner.questions.length - 1, i + 1))}>
                    Next <ArrowRight className="h-3.5 w-3.5" />
                  </Btn>
                ) : (
                  <Btn size="sm" variant="success" onClick={submitTest} loading={submitting}>
                    Submit test
                  </Btn>
                )}
              </div>
            </div>
          </div>

          <aside className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm lg:col-span-4 space-y-4">
            <p className="font-display text-sm font-semibold text-ink">Question palette</p>
            <div className="grid grid-cols-5 gap-2">
              {runner.questions.map((item, qi) => {
                const isAns = Boolean(answers[item.id]);
                const isFlag = Boolean(flagged[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIdx(qi)}
                    className={`h-9 rounded-lg text-xs font-bold ring-1 transition ${
                      qi === idx
                        ? "bg-brand text-white ring-accent"
                        : isFlag
                        ? "bg-amber-50 text-amber-800 ring-amber-300"
                        : isAns
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-slate-50 text-ink-soft ring-slate-200"
                    }`}
                  >
                    {qi + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink-soft">
              Answered: {Object.keys(answers).length} / {runner.questions.length}
            </p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Tests & quizzes" description="Open question papers, take timed tests, and see your scores." />

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !data.tests.length ? (
        <Empty title="No tests available yet" text="Published online quizzes and mock tests for your batches will appear here." icon={<FileCheck2 className="h-6 w-6" />} />
      ) : (
        <div className="space-y-6">
          <ul className="grid gap-4 md:grid-cols-2">
            {data.tests.map((t) => {
              const latest = data.attempts.find((a) => a.test_id === t.id);
              return (
                <li key={t.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="purple">{t.category || "Mock"}</Badge>
                      {data.subjectName(t.subject_id) && <Badge tone="blue">{data.subjectName(t.subject_id)}</Badge>}
                      {latest && <Badge tone="green">Last score: {latest.score}/{latest.total_marks} ({latest.percentage}%)</Badge>}
                    </div>
                    <h2 className="font-display text-lg font-semibold text-ink">{t.title}</h2>
                    <p className="text-xs text-ink-soft">{t.duration_minutes} mins · {t.total_marks} marks · Pass: {t.passing_marks}</p>
                    {t.description && <p className="text-sm text-ink-soft">{t.description}</p>}
                  </div>
                  <div className="grid gap-2">
                    {t.question_paper_path && (
                      <Btn variant={t.question_count ? "secondary" : "primary"} onClick={() => openPaper(t.question_paper_path!)}>
                        <FileText className="h-4 w-4" /> Open question paper
                      </Btn>
                    )}
                    {t.question_count > 0 && (
                      <Btn onClick={() => startTest(t)} loading={startingId === t.id}>
                        {latest ? "Retake test" : "Start test"}
                      </Btn>
                    )}
                    {!t.question_count && !t.question_paper_path && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-center text-sm text-ink-soft">Your teacher is still adding questions.</p>}
                  </div>
                </li>
              );
            })}
          </ul>

          {data.attempts.length > 0 && (
            <section className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm space-y-3">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
                <Trophy className="h-5 w-5 text-plum" /> Recent attempts
              </h2>
              <ul className="divide-y divide-slate-100">
                {data.attempts.slice(0, 10).map((a) => {
                  const t = data.tests.find((x) => x.id === a.test_id);
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <p className="font-semibold text-ink">{t?.title ?? "Test"}</p>
                        <p className="text-xs text-ink-soft">{a.submitted_at ? formatDateTime(a.submitted_at) : "In progress"}</p>
                      </div>
                      <Badge tone={(a.percentage ?? 0) >= 60 ? "green" : "yellow"}>
                        {a.score ?? 0}/{a.total_marks} ({a.percentage ?? 0}%)
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
