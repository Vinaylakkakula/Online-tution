"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Empty, ErrorNote, Loading, PageHeader, Table, Td } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { BatchPicker } from "@/components/academics/batch-picker";
import { fetchBatchStudents } from "@/components/academics/data";
import { loadTeacherBase } from "../shared";

export default function TeacherStudents() {
  const base = useData(loadTeacherBase);
  const [batchId, setBatchId] = useState("");
  const list = useData(async () => {
    if (!batchId) return [];
    const people = await fetchBatchStudents(batchId);
    if (!people.length) return [];
    const ids = people.map((p) => p.id);
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const att = must(await createClient().from("attendance").select("student_id,status").in("student_id", ids).gte("attendance_date", since)) as { student_id: string; status: string }[];
    return people.map((p) => {
      const mine = att.filter((a) => a.student_id === p.id);
      return { ...p, marked: mine.length, present: mine.filter((a) => a.status !== "absent").length };
    });
  }, [batchId]);
  return (
    <div>
      <PageHeader title="My students" description="Students in your batches, with attendance for the last 30 days." />
      {base.error ? <ErrorNote message={base.error} /> : base.loading || !base.data ? <Loading /> : (
        <div className="space-y-5">
          <BatchPicker batches={base.data.batches} value={batchId} onChange={setBatchId} />
          {!batchId ? <Empty title="Choose a batch" /> : list.error ? <ErrorNote message={list.error} /> : list.loading ? <Loading /> : !list.data?.length ? <Empty title="No students in this batch" /> : (
            <Table head={["Student", "Class", "Attendance (30 days)"]}>
              {list.data.map((p) => (
                <tr key={p.id}>
                  <Td><p className="font-semibold">{p.full_name}</p><p className="text-xs text-ink-soft">{p.email}</p></Td>
                  <Td>{p.class_level ?? "–"}</Td>
                  <Td>{p.marked ? `${Math.round((p.present / p.marked) * 100)}% (${p.present}/${p.marked})` : "No records"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </div>
      )}
    </div>
  );
}
