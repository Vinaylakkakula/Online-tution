"use client";

import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { CalendarDays, ClipboardList, Layers, Users } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Welcome } from "@/components/portal/home";
import { Empty, ErrorNote, Loading, Panel, Stat } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { fmtTime, todayIsoDay } from "@/components/academics/data";
import { loadTeacherBase } from "./shared";

export default function TeacherHome() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useData(async () => {
    const base = await loadTeacherBase();
    const ids = base.batches.map((b) => b.id);
    const s = createClient();
    const [students, assignments, announcements] = await Promise.all([
      ids.length ? s.from("course_enrollments").select("student_id").in("batch_id", ids).eq("is_active", true).then((r) => must(r) as { student_id: string }[]) : Promise.resolve([]),
      ids.length ? s.from("assignments").select("id").in("batch_id", ids).eq("status", "published").then((r) => must(r) as { id: string }[]) : Promise.resolve([]),
      s.from("announcements").select("id,title,content,created_at").order("created_at", { ascending: false }).limit(5).then((r) => must(r) as { id: string; title: string; content: string; created_at: string }[]),
    ]);
    let ungraded = 0;
    if (assignments.length) {
      const r = await s.from("assignment_submissions").select("id", { count: "exact", head: true }).in("assignment_id", assignments.map((a) => a.id)).is("graded_at", null);
      if (r.error) throw r.error;
      ungraded = r.count ?? 0;
    }
    return { ...base, studentCount: new Set(students.map((x) => x.student_id)).size, ungraded, announcements };
  });

  const today = (data?.timetable ?? []).filter((t) => t.is_active && t.day_of_week === todayIsoDay()).sort((a, b) => a.start_time.localeCompare(b.start_time));
  return (
    <div>
      <Welcome name={user?.full_name}>
        <p className="mt-2 text-white/85">{today.length ? `You have ${today.length} class${today.length === 1 ? "" : "es"} today.` : "No classes on the timetable today."}</p>
      </Welcome>
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="My batches" value={data.batches.filter((b) => b.is_active).length} tone="purple" icon={Layers} />
            <Stat label="My students" value={data.studentCount} tone="teal" icon={Users} href="/teacher/students" />
            <Stat label="Classes today" value={today.length} icon={CalendarDays} />
            <Stat label="Submissions to grade" value={data.ungraded} tone={data.ungraded ? "yellow" : "teal"} icon={ClipboardList} href="/teacher/assignments" />
          </div>
          {!data.batches.length && <Empty title="No batches assigned yet" text="An administrator assigns batches to you from Batches & timetable." />}
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Today's classes">
              {today.length ? (
                <ul className="divide-y divide-slate-100">
                  {today.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span><span className="font-semibold">{fmtTime(t.start_time)}–{fmtTime(t.end_time)}</span> · {data.batches.find((b) => b.id === t.batch_id)?.name}{data.subjects.find((s) => s.value === t.subject_id) ? ` · ${data.subjects.find((s) => s.value === t.subject_id)!.label}` : ""}</span>
                      {t.meeting_url && <a href={t.meeting_url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-moss-fill px-3 py-1.5 text-xs font-semibold text-white">Start class</a>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-soft">No classes scheduled today.</p>}
              <Link href="/teacher/attendance" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">Mark today&apos;s attendance →</Link>
            </Panel>
            <Panel title="Notifications">
              {data.announcements.length ? (
                <ul className="space-y-3">
                  {data.announcements.map((a) => (
                    <li key={a.id}><p className="text-sm font-semibold">{a.title}</p><p className="text-xs text-ink-soft">{formatDateTime(a.created_at)}</p><p className="mt-1 line-clamp-2 text-sm text-ink-soft">{a.content}</p></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-soft">No notifications.</p>}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
