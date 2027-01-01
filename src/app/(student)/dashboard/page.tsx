"use client";

import Link from "next/link";
import { BookOpen, CalendarCheck, CircleCheck, ClipboardList, FileCheck2, FileText, FolderOpen, Megaphone, MessageSquare, Play, Radio, Video, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { Badge, Empty, ErrorNote, Loading, Panel, Stat } from "@/components/portal/ui";
import { DayLeaf, Line, MoreLink, QuickLinks, Quiet, Welcome } from "@/components/portal/home";
import { useData, must } from "@/components/portal/use-data";
import { fmtTime, todayIsoDay } from "@/components/academics/data";
import { loadStudentBase } from "./shared";

export default function StudentHome() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [assignments, subs, attendance, fees, notices, liveClasses, lessons, plans] = await Promise.all([
      base.batchIds.length ? s.from("assignments").select("id,title,due_at,status").in("batch_id", base.batchIds).eq("status", "published").then((r) => must(r) as { id: string; title: string; due_at: string | null }[]) : Promise.resolve([]),
      s.from("assignment_submissions").select("assignment_id").eq("student_id", base.me).then((r) => must(r) as { assignment_id: string }[]),
      s.from("attendance").select("status").eq("student_id", base.me).then((r) => must(r) as { status: string }[]),
      s.from("fee_records").select("amount,paid_amount,due_date,status").eq("student_id", base.me).in("status", ["due", "partially_paid"]).then((r) => must(r) as { amount: number; paid_amount: number; due_date: string | null }[]),
      s.from("announcements").select("id,title,content,created_at,priority").order("created_at", { ascending: false }).limit(4).then((r) => must(r) as { id: string; title: string; content: string; created_at: string; priority: string }[]),
      s.from("live_classes").select("id,title,scheduled_at,status,meeting_url").in("status", ["live", "upcoming"]).order("scheduled_at", { ascending: true }).limit(4).then((r) => must(r) as { id: string; title: string; scheduled_at: string; status: string; meeting_url: string | null }[]),
      s.from("lessons").select("id,title,chapter_title,duration_minutes").eq("is_published", true).order("created_at", { ascending: false }).limit(4).then((r) => must(r) as { id: string; title: string; chapter_title: string | null; duration_minutes: number }[]),
      s.from("subscriptions").select("course_id,starts_at,ends_at").eq("student_id", base.me).eq("status", "active").then((r) => must(r) as { course_id: string; starts_at: string; ends_at: string }[]),
    ]);
    const done = new Set(subs.map((x) => x.assignment_id));
    const pending = assignments.filter((a) => !done.has(a.id)).sort((a, b) => (a.due_at ?? "9").localeCompare(b.due_at ?? "9"));
    const present = attendance.filter((a) => a.status !== "absent").length;
    const due = fees.reduce((t, f) => t + Number(f.amount) - Number(f.paid_amount), 0);
    const nextDue = fees.map((f) => f.due_date).filter(Boolean).sort()[0] ?? null;
    return { ...base, pending, attendancePct: attendance.length ? Math.round((present / attendance.length) * 100) : null, due, nextDue, notices, liveClasses, lessons, plans, now: Date.now() };
  });

  const today = (data?.timetable ?? []).filter((t) => t.is_active && t.day_of_week === todayIsoDay()).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const live = data?.liveClasses.find((c) => c.status === "live");
  const next = live ?? data?.liveClasses[0];
  const classes = data ? Array.from(new Set(data.enrollments.map(data.classFor).filter(Boolean))) : [];

  return (
    <div>
      <Welcome
        name={user?.full_name}
        aside={
          next && (
            <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white/80">
                {live && <span className="h-2 w-2 animate-pulse rounded-full bg-red-400 motion-reduce:animate-none" aria-hidden="true" />}
                {live ? "Live now" : "Next live class"}
              </p>
              <p className="mt-1.5 line-clamp-2 font-semibold">{next.title}</p>
              <p className="text-sm text-white/80">{formatDateTime(next.scheduled_at)}</p>
              {next.meeting_url && (
                <a href={next.meeting_url} target="_blank" rel="noopener noreferrer" className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gold px-4 text-sm font-bold text-on-gold transition hover:bg-gold-light">
                  <Video className="h-4 w-4" aria-hidden="true" /> Join class
                </a>
              )}
            </div>
          )
        }
      >
        <p className="mt-2 text-white/85">
          {live ? "Your class is on right now." : today.length ? `You have ${today.length} class${today.length === 1 ? "" : "es"} today.` : data?.pending.length ? `${data.pending.length} assignment${data.pending.length === 1 ? " is" : "s are"} waiting for you.` : "Small steps every day make a big difference."}
        </p>
        {data && data.enrollments.length > 0 && (
          <p className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            {[...classes, ...data.enrollments.map((e) => e.courses?.title)].filter(Boolean).map((t) => <span key={t} className="rounded-full bg-white/15 px-3 py-1.5">{t}</span>)}
          </p>
        )}
      </Welcome>
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : (
        <div className="space-y-6">
          {!data.enrollments.length && (
            <Empty icon={<BookOpen className="h-6 w-6" aria-hidden="true" />} title="Choose your first course" text="Pick a plan for your class to start learning, or ask us and we will help you." action={<span className="flex flex-wrap justify-center gap-3"><Link href="/dashboard/subscriptions" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">See course plans</Link><Link href="/contact" className="rounded-xl px-5 py-2.5 text-sm font-semibold text-ink ring-1 ring-slate-200 hover:bg-slate-50">Contact us</Link></span>} />
          )}
          <QuickLinks
            label="Start learning"
            items={[
              { href: "/dashboard/live-classes", label: "Live classes", icon: Radio, tone: "red" },
              { href: "/dashboard/recorded-classes", label: "Recorded classes", icon: Play, tone: "purple" },
              { href: "/dashboard/materials", label: "Notes", icon: FolderOpen, tone: "yellow" },
              { href: "/dashboard/tests", label: "Tests", icon: FileCheck2, tone: "teal" },
              { href: "/dashboard/assignments", label: "Assignments", icon: FileText, tone: "blue" },
              { href: "/dashboard/community", label: "Ask a doubt", icon: MessageSquare, tone: "purple" },
            ]}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="My courses" value={data.enrollments.length} tone="purple" icon={BookOpen} href="/dashboard/courses" />
            <Stat label="Assignments to do" value={data.pending.length} tone={data.pending.length ? "yellow" : "teal"} icon={ClipboardList} href="/dashboard/assignments" hint={data.pending.length ? undefined : "All done"} />
            <Stat label="Attendance" value={data.attendancePct == null ? "–" : `${data.attendancePct}%`} tone="teal" icon={CalendarCheck} href="/dashboard/attendance" hint={data.attendancePct == null ? "Not marked yet" : undefined} />
            <Stat label="Fees due" value={formatCurrency(data.due)} hint={data.nextDue ? `Next due ${formatDate(data.nextDue)}` : data.due ? undefined : "Nothing to pay"} tone={data.due ? "red" : "teal"} icon={Wallet} href="/dashboard/fees" />
          </div>
          <div className="-mb-6 gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
            {data.enrollments.length > 0 && (
              <Panel title="My courses" actions={<MoreLink href="/dashboard/courses" />}>
                <ul className="space-y-4">
                  {data.enrollments.map((e) => {
                    const plan = data.plans.filter((p) => p.course_id === e.course_id).sort((a, b) => b.ends_at.localeCompare(a.ends_at))[0];
                    const end = plan ? Date.parse(plan.ends_at) : 0;
                    const left = Math.max(0, Math.ceil((end - data.now) / 864e5));
                    const share = plan ? Math.min(100, Math.max(0, ((end - data.now) / Math.max(1, end - Date.parse(plan.starts_at))) * 100)) : 0;
                    return (
                      <li key={e.id}>
                        <div className="flex items-baseline justify-between gap-3">
                          <Link href={`/dashboard/courses/${e.course_id}`} className="truncate font-semibold text-ink hover:text-accent hover:underline">{e.courses?.title ?? "Course"}</Link>
                          {plan && <span className={`shrink-0 text-xs font-semibold ${left <= 7 ? "text-red-600" : "text-ink-soft"}`}>{left} day{left === 1 ? "" : "s"} left</span>}
                        </div>
                        <p className="text-xs text-ink-soft">{[data.classFor(e), e.batch_id && data.batchName(e.batch_id)].filter(Boolean).join(" · ") || "Your batch will be added soon"}</p>
                        {plan && (
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`Access until ${formatDate(plan.ends_at)}`}>
                            <div className={`h-full rounded-full ${left <= 7 ? "bg-red-500" : "bg-moss-fill"}`} style={{ width: `${share}%` }} />
                          </div>
                        )}
                        {plan && left <= 7 && <Link href="/dashboard/subscriptions" className="mt-1.5 inline-block text-xs font-semibold text-accent hover:underline">Renew now to keep learning</Link>}
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            )}
            <Panel title="Upcoming live classes" actions={<MoreLink href="/dashboard/live-classes" />}>
              {data.liveClasses.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.liveClasses.map((c) => (
                    <Line key={c.id} lead={<DayLeaf date={c.scheduled_at} />} title={c.title} text={formatDateTime(c.scheduled_at)}>
                      {c.status === "live" && <Badge tone="red">Live</Badge>}
                      {c.meeting_url && <a href={c.meeting_url} target="_blank" rel="noopener noreferrer" aria-label={`Join ${c.title}`} className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${c.status === "live" ? "bg-red-600 hover:bg-red-700" : "bg-brand hover:bg-brand-dark"}`}>Join</a>}
                    </Line>
                  ))}
                </ul>
              ) : today.length ? (
                <ul className="divide-y divide-slate-100">
                  {today.map((t) => (
                    <Line key={t.id} icon={Radio} title={data.subjectName(t.subject_id) ?? data.batchName(t.batch_id)} text={`Today, ${fmtTime(t.start_time)}`}>
                      {t.meeting_url && <a href={t.meeting_url} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark">Join</a>}
                    </Line>
                  ))}
                </ul>
              ) : <Quiet icon={Radio}>No live class is planned yet. New ones appear here.</Quiet>}
            </Panel>

            <Panel title="New recorded classes" actions={<MoreLink href="/dashboard/recorded-classes" />}>
              {data.lessons.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.lessons.map((l) => (
                    <Line key={l.id} icon={Play} tone="purple" href="/dashboard/recorded-classes" title={l.title} text={l.chapter_title}>
                      {l.duration_minutes > 0 && <span className="shrink-0 text-xs font-medium text-ink-soft">{l.duration_minutes} min</span>}
                    </Line>
                  ))}
                </ul>
              ) : <Quiet icon={Play}>Recorded classes appear here after your teacher adds them.</Quiet>}
            </Panel>

            <Panel title="Assignments to do" actions={<MoreLink href="/dashboard/assignments" />}>
              {data.pending.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.pending.slice(0, 5).map((a) => (
                    <Line key={a.id} icon={FileText} tone="yellow" href="/dashboard/assignments" title={a.title} text={a.due_at ? `Due ${formatDateTime(a.due_at)}` : "No due date"}>
                      {a.due_at && Date.parse(a.due_at) < data.now && <Badge tone="red">Late</Badge>}
                    </Line>
                  ))}
                </ul>
              ) : <Quiet icon={CircleCheck}>Well done, nothing is waiting.</Quiet>}
            </Panel>

            <Panel title="Announcements">
              {data.notices.length ? (
                <ul className="space-y-4">
                  {data.notices.map((n) => (
                    <li key={n.id} className="flex gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-ink"><Megaphone className="h-5 w-5" aria-hidden="true" /></span>
                      <div className="min-w-0"><p className="text-sm font-semibold text-ink">{n.title}</p><p className="line-clamp-2 text-sm text-ink-soft">{n.content}</p><p className="mt-0.5 text-xs text-slate-500">{formatDate(n.created_at)}</p></div>
                    </li>
                  ))}
                </ul>
              ) : <Quiet icon={Megaphone}>News from your school appears here.</Quiet>}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
