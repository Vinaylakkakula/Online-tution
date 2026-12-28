"use client";

import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Empty, ErrorNote, Loading, PageHeader, Panel, Table, Td } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { loadStudentBase } from "../shared";

type Exam = { id: string; exam_name: string; exam_date: string; subject_id: string | null; marks_obtained: number; max_marks: number; remarks: string | null };
type Graded = { id: string; marks: number; graded_at: string; assignments: { title: string; max_marks: number; subject_id: string | null } | null };

export default function StudentResults() {
  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [exams, graded] = await Promise.all([
      s.from("exam_results").select("id,exam_name,exam_date,subject_id,marks_obtained,max_marks,remarks").eq("student_id", base.me).order("exam_date", { ascending: false }).then((r) => must(r) as Exam[]),
      s.from("assignment_submissions").select("id,marks,graded_at,assignments(title,max_marks,subject_id)").eq("student_id", base.me).not("graded_at", "is", null).order("graded_at", { ascending: false }).then((r) => must(r) as unknown as Graded[]),
    ]);
    return { ...base, exams, graded };
  });
  const pct = (a: number, b: number) => `${Math.round((Number(a) / Number(b)) * 100)}%`;
  return (
    <div>
      <PageHeader title="Results" />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : !data.exams.length && !data.graded.length ? <Empty title="No results yet" /> : (
        <div className="space-y-6">
          <Panel title="Exams and tests">
            {data.exams.length ? (
              <Table head={["Exam", "Subject", "Date", "Marks", "%"]}>
                {data.exams.map((r) => (
                  <tr key={r.id}><Td className="font-semibold">{r.exam_name}</Td><Td>{data.subjectName(r.subject_id) ?? "–"}</Td><Td>{formatDate(r.exam_date)}</Td><Td>{r.marks_obtained} / {r.max_marks}</Td><Td>{pct(r.marks_obtained, r.max_marks)}</Td></tr>
                ))}
              </Table>
            ) : <p className="text-sm text-ink-soft">No exam results yet.</p>}
          </Panel>
          <Panel title="Graded assignments">
            {data.graded.length ? (
              <Table head={["Assignment", "Subject", "Marks", "%"]}>
                {data.graded.map((g) => (
                  <tr key={g.id}><Td className="font-semibold">{g.assignments?.title}</Td><Td>{data.subjectName(g.assignments?.subject_id ?? null) ?? "–"}</Td><Td>{g.marks} / {g.assignments?.max_marks}</Td><Td>{g.assignments ? pct(g.marks, g.assignments.max_marks) : "–"}</Td></tr>
                ))}
              </Table>
            ) : <p className="text-sm text-ink-soft">No graded assignments yet.</p>}
          </Panel>
        </div>
      )}
    </div>
  );
}
