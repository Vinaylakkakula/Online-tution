"use client";

import { useState } from "react";
import { Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { uploadLearningFile } from "@/components/academics/data";
import { openFile } from "@/components/academics/assignments-manager";
import { loadStudentBase } from "../shared";

type Assignment = { id: string; batch_id: string; subject_id: string | null; title: string; instructions: string | null; attachment_path: string | null; due_at: string | null; max_marks: number; status: string };
type Submission = { id: string; assignment_id: string; answer_text: string | null; file_path: string | null; submitted_at: string; marks: number | null; feedback: string | null; graded_at: string | null };

export default function StudentAssignments() {
  const data = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [assignments, subs] = await Promise.all([
      base.batchIds.length ? s.from("assignments").select("*").in("batch_id", base.batchIds).neq("status", "draft").order("due_at", { ascending: true, nullsFirst: false }).then((r) => must(r) as Assignment[]) : Promise.resolve([] as Assignment[]),
      s.from("assignment_submissions").select("*").eq("student_id", base.me).then((r) => must(r) as Submission[]),
    ]);
    return { ...base, assignments, subs };
  });
  const [open, setOpen] = useState<Assignment | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const subFor = (id: string) => data.data?.subs.find((x) => x.assignment_id === id);

  function start(a: Assignment) {
    setOpen(a);
    setText(subFor(a.id)?.answer_text ?? "");
    setFile(null);
  }

  async function submit() {
    if (!open || !data.data) return;
    if (!text.trim() && !file && !subFor(open.id)?.file_path) return toast.error("Write your answer or attach a file.");
    setBusy(true);
    try {
      const file_path = file ? await uploadLearningFile(`submissions/${data.data.me}`, file) : subFor(open.id)?.file_path ?? null;
      const row = { assignment_id: open.id, student_id: data.data.me, answer_text: text.trim() || null, file_path, submitted_at: new Date().toISOString() };
      const existing = subFor(open.id);
      const { error } = existing ? await createClient().from("assignment_submissions").update(row).eq("id", existing.id) : await createClient().from("assignment_submissions").insert(row);
      if (error) throw error;
      toast.success("Submitted. Your teacher will review it.");
      setOpen(null);
      void data.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit.");
    } finally {
      setBusy(false);
    }
  }

  const now = new Date().toISOString();
  return (
    <div>
      <PageHeader title="Assignments" />
      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : data.loading || !data.data ? <Loading /> : !data.data.assignments.length ? <Empty title="No assignments yet" /> : (
        <ul className="space-y-3">
          {data.data.assignments.map((a) => {
            const sub = subFor(a.id);
            const late = !sub && a.due_at && a.due_at < now;
            return (
              <li key={a.id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-semibold text-ink">{a.title}</p>
                    <p className="text-xs text-ink-soft">{[data.data!.subjectName(a.subject_id), data.data!.batchName(a.batch_id)].filter(Boolean).join(" · ")} · {a.max_marks} marks{a.due_at ? ` · due ${formatDateTime(a.due_at)}` : ""}</p>
                  </div>
                  <div>
                    {sub?.graded_at ? <Badge tone="green">Marks: {sub.marks}/{a.max_marks}</Badge> : sub ? <Badge tone="blue">Submitted</Badge> : late ? <Badge tone="red">Overdue</Badge> : <Badge tone="yellow">To do</Badge>}
                  </div>
                </div>
                {a.instructions && <p className="mt-3 whitespace-pre-line text-sm text-ink">{a.instructions}</p>}
                {sub?.feedback && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><span className="font-semibold">Teacher&apos;s feedback:</span> {sub.feedback}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {a.attachment_path && <Btn size="sm" variant="secondary" onClick={() => openFile(a.attachment_path!)}><Paperclip className="h-3.5 w-3.5" /> Assignment file</Btn>}
                  {a.status === "published" && !sub?.graded_at && <Btn size="sm" onClick={() => start(a)}><Send className="h-3.5 w-3.5" /> {sub ? "Edit submission" : "Submit"}</Btn>}
                  {a.status === "closed" && !sub && <span className="text-xs text-ink-soft">Submissions are closed.</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Submit: ${open.title}` : ""} footer={<><Btn variant="secondary" onClick={() => setOpen(null)}>Cancel</Btn><Btn onClick={submit} loading={busy}>Submit</Btn></>}>
        <div className="space-y-4">
          <Field label="Your answer"><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} maxLength={10000} /></Field>
          <Field label="Attach a file (optional)" help="Photo of your work, PDF or Word file, up to 20 MB."><input type="file" accept="image/*,application/pdf,.doc,.docx,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
        </div>
      </Modal>
    </div>
  );
}
