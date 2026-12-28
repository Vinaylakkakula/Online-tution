"use client";

import Link from "next/link";
import { Radio, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { Badge, Empty, ErrorNote, Loading, Panel, Stat } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { fmtTime, todayIsoDay } from "@/components/academics/data";
import { loadStudentBase } from "./shared";

export default function StudentHome() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [assignments, subs, attendance, fees, notices, liveClasses, lessons] = await Promise.all([
      base.batchIds.length ? s.from("assignments").select("id,title,due_at,status").in("batch_id", base.batchIds).eq("status", "published").then((r) => must(r) as { id: string; title: string; due_at: string | null }[]) : Promise.resolve([]),
      s.from("assignment_submissions").select("assignment_id").eq("student_id", base.me).then((r) => must(r) as { assignment_id: string }[]),
      s.from("attendance").select("status").eq("student_id", base.me).then((r) => must(r) as { status: string }[]),
      s.from("fee_records").select("amount,paid_amount,due_date,status").eq("student_id", base.me).in("status", ["due", "partially_paid"]).then((r) => must(r) as { amount: number; paid_amount: number; due_date: string | null }[]),
      s.from("announcements").select("id,title,content,created_at,priority").order("created_at", { ascending: false }).limit(4).then((r) => must(r) as { id: string; title: string; content: string; created_at: string; priority: string }[]),
      s.from("live_classes").select("id,title,scheduled_at,status,meeting_url").in("status", ["live", "upcoming"]).order("scheduled_at", { ascending: true }).limit(4).then((r) => must(r) as { id: string; title: string; scheduled_at: string; status: string; meeting_url: string | null }[]),
      s.from("lessons").select("id,title,chapter_title,duration_minutes").eq("is_published", true).order("created_at", { ascending: false }).limit(4).then((r) => must(r) as { id: string; title: string; chapter_title: string | null; duration_minutes: number }[]),
    ]);
    const done = new Set(subs.map((x) => x.assignment_id));
    const pending = assignments.filter((a) => !done.has(a.id)).sort((a, b) => (a.due_at ?? "9").localeCompare(b.due_at ?? "9"));
    const present = attendance.filter((a) => a.status !== "absent").length;
    const due = fees.reduce((t, f) => t + Number(f.amount) - Number(f.paid_amount), 0);
    const nextDue = fees.map((f) => f.due_date).filter(Boolean).sort()[0] ?? null;
    return { ...base, pending, attendancePct: attendance.length ? Math.round((present / attendance.length) * 100) : null, due, nextDue, notices, liveClasses, lessons };
  });

  const today = (data?.timetable ?? []).filter((t) => t.is_active && t.day_of_week === todayIsoDay()).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const liveNow = (data?.liveClasses ?? []).filter((c) => c.status === "live");

  return (
    <div>
      <div className="mb-6 rounded-2xl bg-gradient-to-br from-brand-dark to-brand p-6 text-white sm:p-8">
        <p className="text-sm text-white/80">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Hello{user ? `, ${user.full_name.split(" ")[0]}` : ""}!</h1>
        <p className="mt-1 text-white/85">
          {liveNow.length
            ? `${liveNow.length} live class${liveNow.length === 1 ? " is" : "es are"} in progress right now!`
            : today.length
            ? `You have ${today.length} class${today.length === 1 ? "" : "es"} today.`
            : "Ready to continue learning today."}
        </p>
      </div>
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : (
        <div className="space-y-6">
          {!data.enrollments.length && (
            <Empty title="You are not enrolled in a course yet" text="Choose a course to start, or contact us and our team will add you to a batch." action={<span className="flex justify-center gap-5"><Link href="/dashboard/subscriptions" className="font-semibold text-accent hover:underline">See course plans</Link><Link href="/contact" className="font-semibold text-accent hover:underline">Contact us</Link></span>} />
          )}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Courses" value={data.enrollments.length} tone="purple" />
            <Stat label="Assignments to do" value={data.pending.length} tone={data.pending.length ? "yellow" : "blue"} />
            <Stat label="Attendance" value={data.attendancePct == null ? "–" : `${data.attendancePct}%`} tone="teal" />
            <Stat label="Fees due" value={formatCurrency(data.due)} hint={data.nextDue ? `Next due ${formatDate(data.nextDue)}` : undefined} tone={data.due ? "red" : "blue"} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Live & upcoming sessions" actions={<Link href="/dashboard/live-classes" className="text-xs font-semibold text-accent hover:underline">View all →</Link>}>
              {data.liveClasses.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.liveClasses.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <p className="flex items-center gap-2 font-semibold text-ink">
                          <Radio className={`h-3.5 w-3.5 ${c.status === "live" ? "text-red-500" : "text-accent"}`} />
                          {c.title}
                          {c.status === "live" && <Badge tone="red">LIVE</Badge>}
                        </p>
                        <p className="text-xs text-ink-soft">{formatDateTime(c.scheduled_at)}</p>
                      </div>
                      {c.meeting_url && (
                        <a href={c.meeting_url} target="_blank" rel="noopener noreferrer" className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${c.status === "live" ? "bg-red-600" : "bg-brand"}`}>
                          Join
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              ) : today.length ? (
                <ul className="divide-y divide-slate-100">
                  {today.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span><span className="font-semibold">{fmtTime(t.start_time)}</span> · {data.subjectName(t.subject_id) ?? data.batchName(t.batch_id)}</span>
                      {t.meeting_url && <a href={t.meeting_url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white">Join</a>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-soft">No live sessions scheduled right now.</p>}
            </Panel>

            <Panel title="Latest recorded lectures" actions={<Link href="/dashboard/recorded-classes" className="text-xs font-semibold text-accent hover:underline">Watch all →</Link>}>
              {data.lessons.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.lessons.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <Link href="/dashboard/recorded-classes" className="flex items-center gap-2 font-semibold text-ink hover:text-plum">
                          <Video className="h-3.5 w-3.5 text-plum" /> {l.title}
                        </Link>
                        {l.chapter_title && <p className="text-xs text-ink-soft">{l.chapter_title}</p>}
                      </div>
                      <span className="text-xs font-medium text-ink-soft">{l.duration_minutes}m</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-soft">No recorded lectures published yet.</p>}
            </Panel>

            <Panel title="Assignments to do" actions={<Link href="/dashboard/assignments" className="text-xs font-semibold text-accent hover:underline">View all →</Link>}>
              {data.pending.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.pending.slice(0, 5).map((a) => (
                    <li key={a.id} className="py-3 text-sm">
                      <Link href="/dashboard/assignments" className="font-semibold hover:text-accent">{a.title}</Link>
                      {a.due_at && <p className={a.due_at < new Date().toISOString() ? "text-red-600" : "text-ink-soft"}>Due {formatDateTime(a.due_at)}</p>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-ink-soft">All caught up.</p>}
            </Panel>

            <Panel title="Notifications">
              {data.notices.length ? (
                <ul className="space-y-3">
                  {data.notices.map((n) => <li key={n.id}><p className="text-sm font-semibold">{n.title}</p><p className="text-sm text-ink-soft">{n.content}</p></li>)}
                </ul>
              ) : <p className="text-sm text-ink-soft">No notifications.</p>}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
