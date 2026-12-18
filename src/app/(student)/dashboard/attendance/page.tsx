"use client";

import { useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Badge, Empty, ErrorNote, Loading, PageHeader, Stat, Table, Td } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { currentUserId } from "@/components/academics/data";

type Row = { id: string; attendance_date: string; status: string; remarks: string | null };
const TONE: Record<string, "green" | "yellow" | "red" | "blue"> = { present: "green", late: "yellow", absent: "red", special_class: "blue" };

export default function StudentAttendance() {
  const { data, error, loading, reload } = useData(async () => {
    const me = await currentUserId();
    return must(await createClient().from("attendance").select("id,attendance_date,status,remarks").eq("student_id", me).order("attendance_date", { ascending: false }).limit(400)) as Row[];
  });
  const stats = useMemo(() => {
    const rows = data ?? [];
    const count = (s: string) => rows.filter((r) => r.status === s).length;
    const attended = rows.length - count("absent");
    return { total: rows.length, present: count("present"), late: count("late"), absent: count("absent"), pct: rows.length ? Math.round((attended / rows.length) * 100) : null };
  }, [data]);
  return (
    <div>
      <PageHeader title="Attendance" description="Calculated from the days your teacher marked attendance." />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading ? <Loading /> : !data?.length ? <Empty title="No attendance marked yet" /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Attendance" value={stats.pct == null ? "–" : `${stats.pct}%`} tone="teal" />
            <Stat label="Present" value={stats.present} />
            <Stat label="Late" value={stats.late} tone="yellow" />
            <Stat label="Absent" value={stats.absent} tone="red" />
          </div>
          <Table head={["Date", "Status", "Remark"]}>
            {data.map((r) => (
              <tr key={r.id}>
                <Td>{formatDate(r.attendance_date)}</Td>
                <Td><Badge tone={TONE[r.status] ?? "slate"}>{r.status.replace("_", " ")}</Badge></Td>
                <Td className="text-ink-soft">{r.remarks ?? ""}</Td>
              </tr>
            ))}
          </Table>
        </div>
      )}
    </div>
  );
}
