"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Search, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createAccount } from "@/lib/admin/actions";
import { CLASS_LEVELS } from "@/lib/cms/types";
import { cn } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, Table, Td, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { fetchBatches, type Batch } from "@/components/academics/data";

type Student = { id: string; full_name: string; email: string | null; phone: string | null; class_level: string | null; guardian_name: string | null; guardian_phone: string | null; is_active: boolean; created_at: string };
type Enrollment = { id: string; student_id: string; course_id: string; batch_id: string | null; is_active: boolean; courses: { title: string } | null };

export default function StudentsPage() {
  const data = useData(async () => {
    const s = createClient();
    const [students, enrollments, courses, batches] = await Promise.all([
      s.from("profiles").select("id,full_name,email,phone,class_level,guardian_name,guardian_phone,is_active,created_at").eq("role", "student").order("full_name").then((r) => must(r) as Student[]),
      s.from("course_enrollments").select("id,student_id,course_id,batch_id,is_active,courses(title)").then((r) => must(r) as unknown as Enrollment[]),
      s.from("courses").select("id,title,status").neq("status", "archived").order("sort_order").then((r) => must(r) as { id: string; title: string }[]),
      fetchBatches(),
    ]);
    return { students, enrollments, courses, batches };
  });
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [edit, setEdit] = useState<Student | null>(null);
  const [enrollFor, setEnrollFor] = useState<Student | null>(null);
  const [adding, setAdding] = useState<{ full_name: string; email: string; class_level: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data.data?.students ?? []).filter((s) => (!cls || s.class_level === cls) && (!t || `${s.full_name} ${s.email ?? ""} ${s.phone ?? ""}`.toLowerCase().includes(t)));
  }, [data.data, q, cls]);

  const enrollmentsOf = (id: string) => (data.data?.enrollments ?? []).filter((e) => e.student_id === id && e.is_active);
  const batchName = (id: string | null) => data.data?.batches.find((b) => b.id === id)?.name;

  async function saveEdit() {
    if (!edit) return;
    if (edit.full_name.trim().length < 2) return toast.error("Enter the student's name.");
    setBusy(true);
    const { error } = await createClient().from("profiles").update({ full_name: edit.full_name.trim(), phone: edit.phone || null, class_level: edit.class_level || null, guardian_name: edit.guardian_name || null, guardian_phone: edit.guardian_phone || null }).eq("id", edit.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Student updated.");
    setEdit(null);
    void data.reload();
  }

  async function toggleActive(s: Student) {
    const ok = await confirm({
      title: s.is_active ? `Deactivate ${s.full_name}?` : `Reactivate ${s.full_name}?`,
      message: s.is_active ? "They will be signed out and cannot sign in until reactivated. Their records are kept." : "They will be able to sign in again.",
      confirmLabel: s.is_active ? "Deactivate" : "Reactivate",
      danger: s.is_active,
    });
    if (!ok) return;
    const { error } = await createClient().from("profiles").update({ is_active: !s.is_active }).eq("id", s.id);
    if (error) return toast.error(error.message);
    toast.success(s.is_active ? "Account deactivated." : "Account reactivated.");
    void data.reload();
  }

  async function add() {
    if (!adding) return;
    setBusy(true);
    const r = await createAccount({ ...adding, role: "student" });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Student account created. They can sign in with their e-mail address.");
    setAdding(null);
    void data.reload();
  }

  return (
    <div>
      {dialog}
      <PageHeader
        title="Students"
        description="Students register themselves at /register, or you can create an account here. Enroll them into a course and batch so they see their classes."
        actions={<Btn onClick={() => setAdding({ full_name: "", email: "", class_level: "" })}><Plus className="h-4 w-4" /> Add student</Btn>}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, e-mail or phone" className={cn(inputCls, "pl-9")} aria-label="Search students" />
        </label>
        <select value={cls} onChange={(e) => setCls(e.target.value)} className={cn(inputCls, "sm:w-48")} aria-label="Filter by class">
          <option value="">All classes</option>
          {CLASS_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading ? (
        <Loading />
      ) : !list.length ? (
        <Empty title={data.data?.students.length ? "No students match" : "No students yet"} />
      ) : (
        <Table head={["Student", "Class", "Parent / guardian", "Enrolled in", "Status", ""]}>
          {list.map((s) => (
            <tr key={s.id}>
              <Td>
                <p className="font-semibold text-ink">{s.full_name}</p>
                <p className="text-xs text-ink-soft">{s.email}{s.phone ? ` · ${s.phone}` : ""}</p>
              </Td>
              <Td>{s.class_level ?? "–"}</Td>
              <Td className="text-xs">{s.guardian_name ?? "–"}{s.guardian_phone ? <><br />{s.guardian_phone}</> : null}</Td>
              <Td className="text-xs">
                {enrollmentsOf(s.id).length ? enrollmentsOf(s.id).map((e) => <p key={e.id}>{e.courses?.title}{batchName(e.batch_id) ? ` · ${batchName(e.batch_id)}` : " · no batch"}</p>) : <span className="text-ink-soft">Not enrolled</span>}
              </Td>
              <Td>{s.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}</Td>
              <Td className="whitespace-nowrap text-right">
                <Btn size="sm" variant="secondary" onClick={() => setEnrollFor(s)}>Enrollments</Btn>{" "}
                <Btn size="sm" variant="ghost" onClick={() => setEdit({ ...s })} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Btn>
                <Btn size="sm" variant="ghost" onClick={() => toggleActive(s)} aria-label={s.is_active ? "Deactivate" : "Reactivate"}>{s.is_active ? <UserX className="h-3.5 w-3.5 text-red-600" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-600" />}</Btn>
              </Td>
            </tr>
          ))}
        </Table>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit student" footer={<><Btn variant="secondary" onClick={() => setEdit(null)}>Cancel</Btn><Btn onClick={saveEdit} loading={busy}>Save</Btn></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" className="sm:col-span-2"><input value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} className={inputCls} /></Field>
            <Field label="Class">
              <select value={edit.class_level ?? ""} onChange={(e) => setEdit({ ...edit, class_level: e.target.value })} className={inputCls}>
                <option value="">Not set</option>
                {CLASS_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Phone"><input value={edit.phone ?? ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} className={inputCls} /></Field>
            <Field label="Parent / guardian name"><input value={edit.guardian_name ?? ""} onChange={(e) => setEdit({ ...edit, guardian_name: e.target.value })} className={inputCls} /></Field>
            <Field label="Parent / guardian phone"><input value={edit.guardian_phone ?? ""} onChange={(e) => setEdit({ ...edit, guardian_phone: e.target.value })} className={inputCls} /></Field>
            <p className="text-xs text-ink-soft sm:col-span-2">The e-mail address is the student&apos;s login and cannot be changed here.</p>
          </div>
        )}
      </Modal>

      <Modal open={!!adding} onClose={() => setAdding(null)} title="Add student" footer={<><Btn variant="secondary" onClick={() => setAdding(null)}>Cancel</Btn><Btn onClick={add} loading={busy}>Create account</Btn></>}>
        {adding && (
          <div className="space-y-4">
            <Field label="Full name"><input value={adding.full_name} onChange={(e) => setAdding({ ...adding, full_name: e.target.value })} className={inputCls} /></Field>
            <Field label="E-mail (used to sign in)"><input type="email" value={adding.email} onChange={(e) => setAdding({ ...adding, email: e.target.value })} className={inputCls} /></Field>
            <Field label="Class">
              <select value={adding.class_level} onChange={(e) => setAdding({ ...adding, class_level: e.target.value })} className={inputCls}>
                <option value="">Not set</option>
                {CLASS_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
        )}
      </Modal>

      {enrollFor && data.data && (
        <EnrollmentDialog student={enrollFor} enrollments={enrollmentsOf(enrollFor.id)} courses={data.data.courses} batches={data.data.batches} onClose={() => setEnrollFor(null)} onChanged={data.reload} />
      )}
    </div>
  );
}

function EnrollmentDialog({ student, enrollments, courses, batches, onClose, onChanged }: { student: Student; enrollments: Enrollment[]; courses: { id: string; title: string }[]; batches: Batch[]; onClose: () => void; onChanged: () => void }) {
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [busy, setBusy] = useState(false);
  const courseBatches = batches.filter((b) => b.course_id === courseId && b.is_active);

  async function enroll() {
    if (!courseId) return toast.error("Choose a course.");
    setBusy(true);
    const { error } = await createClient().from("course_enrollments").upsert({ student_id: student.id, course_id: courseId, batch_id: batchId || null, is_active: true }, { onConflict: "student_id,course_id" });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Enrollment saved.");
    setCourseId("");
    setBatchId("");
    onChanged();
  }

  async function end(e: Enrollment) {
    const { error } = await createClient().from("course_enrollments").update({ is_active: false }).eq("id", e.id);
    if (error) return toast.error(error.message);
    toast.success("Enrollment ended.");
    onChanged();
  }

  return (
    <Modal open onClose={onClose} title={`Enrollments: ${student.full_name}`}>
      <div className="space-y-5">
        {enrollments.length ? (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
            {enrollments.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>{e.courses?.title} <span className="text-ink-soft">· {batches.find((b) => b.id === e.batch_id)?.name ?? "no batch"}</span></span>
                <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => end(e)}>End</Btn>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Not enrolled in any course yet.</p>
        )}
        <div className="grid gap-3 rounded-xl bg-slate-50 p-4">
          <p className="text-sm font-semibold text-ink">Enroll in a course (or move to another batch)</p>
          <select value={courseId} onChange={(e) => { setCourseId(e.target.value); setBatchId(""); }} className={inputCls} aria-label="Course">
            <option value="">Choose course</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <select value={batchId} onChange={(e) => setBatchId(e.target.value)} className={inputCls} disabled={!courseId} aria-label="Batch">
            <option value="">{courseBatches.length ? "Choose batch" : "No active batch for this course"}</option>
            {courseBatches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <Btn onClick={enroll} loading={busy}>Save enrollment</Btn>
        </div>
      </div>
    </Modal>
  );
}
