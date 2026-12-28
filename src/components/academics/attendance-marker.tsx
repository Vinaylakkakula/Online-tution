"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Btn, Empty, ErrorNote, Field, Loading, Panel, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "./batch-picker";
import { currentUserId, fetchBatchStudents, fetchBatches, todayStr, type Person } from "./data";

type Status = "present" | "absent" | "late" | "special_class";
const OPTIONS: { v: Status; label: string; cls: string }[] = [
  { v: "present", label: "Present", cls: "bg-emerald-600 text-white" },
  { v: "late", label: "Late", cls: "bg-amber-500 text-white" },
  { v: "absent", label: "Absent", cls: "bg-red-600 text-white" },
];

/** Mark attendance for one batch on one date. RLS limits teachers to their own batches. */
export function AttendanceMarker() {
  const batches = useData(() => fetchBatches(true), []);
  const [batchId, setBatchId] = useState("");
  const [date, setDate] = useState(todayStr());
  const [students, setStudents] = useState<Person[] | null>(null);
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [existing, setExisting] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!batchId) {
      setStudents(null);
      return;
    }
    let alive = true;
    setStudents(null);
    setError(null);
    (async () => {
      try {
        const people = await fetchBatchStudents(batchId);
        const rows = people.length
          ? (must(await createClient().from("attendance").select("student_id,status,remarks").eq("attendance_date", date).in("student_id", people.map((p) => p.id))) as { student_id: string; status: Status; remarks: string | null }[])
          : [];
        if (!alive) return;
        setStudents(people);
        setExisting(rows.length);
        setMarks(Object.fromEntries(rows.map((r) => [r.student_id, r.status])));
        setRemarks(Object.fromEntries(rows.map((r) => [r.student_id, r.remarks ?? ""])));
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Could not load students.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [batchId, date]);

  async function save() {
    if (!students) return;
    const unmarked = students.filter((s) => !marks[s.id]);
    if (unmarked.length) {
      toast.error(`Mark every student first (${unmarked.length} left).`);
      return;
    }
    setSaving(true);
    try {
      const me = await currentUserId();
      const rows = students.map((s) => ({ student_id: s.id, batch_id: batchId, attendance_date: date, status: marks[s.id], remarks: remarks[s.id]?.trim() || null, marked_by: me }));
      const { error: e } = await createClient().from("attendance").upsert(rows, { onConflict: "student_id,attendance_date" });
      if (e) throw e;
      setExisting(rows.length);
      toast.success(`Attendance saved for ${rows.length} student${rows.length === 1 ? "" : "s"}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save attendance.");
    } finally {
      setSaving(false);
    }
  }

  if (batches.error) return <ErrorNote message={batches.error} onRetry={batches.reload} />;
  if (batches.loading) return <Loading />;
  if (!batches.data?.length) return <Empty title="No active batches" text="Batches assigned to you will appear here." />;

  const counts = OPTIONS.map((o) => ({ ...o, n: Object.values(marks).filter((m) => m === o.v).length }));
  return (
    <Panel>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <BatchPicker batches={batches.data} value={batchId} onChange={setBatchId} />
        <Field label="Date">
          <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        {students && students.length > 0 && (
          <div className="flex gap-2 sm:ml-auto">
            <Btn size="sm" variant="secondary" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, "present" as Status])))}>Mark all present</Btn>
          </div>
        )}
      </div>
      <div className="mt-6">
        {error ? (
          <ErrorNote message={error} />
        ) : !batchId ? (
          <Empty title="Choose a batch to mark attendance" />
        ) : !students ? (
          <Loading />
        ) : !students.length ? (
          <Empty title="No students in this batch yet" text="Enroll students from Batches & timetable." />
        ) : (
          <>
            {existing > 0 && <p className="mb-3 rounded-xl bg-accent-soft px-4 py-2 text-sm text-accent-strong">Attendance for this date was already saved. Changes will update it.</p>}
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {students.map((s) => (
                <li key={s.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <p className="font-semibold text-ink">{s.full_name}</p>
                    <p className="text-xs text-ink-soft">{s.class_level ?? ""}</p>
                  </div>
                  <div className="flex gap-1.5" role="radiogroup" aria-label={`Attendance for ${s.full_name}`}>
                    {OPTIONS.map((o) => (
                      <button key={o.v} type="button" role="radio" aria-checked={marks[s.id] === o.v} onClick={() => setMarks((m) => ({ ...m, [s.id]: o.v }))} className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold", marks[s.id] === o.v ? o.cls : "bg-slate-100 text-ink-soft hover:bg-slate-200")}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <input value={remarks[s.id] ?? ""} onChange={(e) => setRemarks((r) => ({ ...r, [s.id]: e.target.value }))} placeholder="Remark (optional)" className={cn(inputCls, "sm:w-52")} aria-label={`Remark for ${s.full_name}`} />
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-soft">{counts.map((c) => `${c.label}: ${c.n}`).join(" · ")}</p>
              <Btn onClick={save} loading={saving}>
                <Save className="h-4 w-4" /> Save attendance
              </Btn>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
