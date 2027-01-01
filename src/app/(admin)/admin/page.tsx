"use client";

import Link from "next/link";
import { AlertCircle, BookOpen, CalendarCheck, CircleCheck, CreditCard, FolderPlus, Globe, IndianRupee, Inbox, Layers, Radio, UserPlus, Users, Video, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { ErrorNote, Loading, Panel, Stat } from "@/components/portal/ui";
import { Line, MoreLink, QuickLinks, Quiet, Welcome } from "@/components/portal/home";
import { useData, must } from "@/components/portal/use-data";
import { todayStr } from "@/components/academics/data";

type Paid = { id: string; amount: number; created_at: string; courses: { title: string } | null; profiles: { full_name: string } | null };

export default function AdminOverview() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useData(async () => {
    const s = createClient();
    const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
      const r = await q;
      if (r.error) throw r.error;
      return r.count ?? 0;
    };
    const [students, teachers, courses, batches, enquiries, fees, attendance, recent, billing, noBatch, noClass, payments, newest] = await Promise.all([
      count(s.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("is_active", true)),
      count(s.from("profiles").select("id", { count: "exact", head: true }).eq("role", "faculty").eq("is_active", true)),
      count(s.from("courses").select("id", { count: "exact", head: true }).eq("status", "published")),
      count(s.from("batches").select("id", { count: "exact", head: true }).eq("is_active", true)),
      count(s.from("contact_submissions").select("id", { count: "exact", head: true }).eq("status", "new")),
      s.from("fee_records").select("amount,paid_amount,status,due_date").in("status", ["due", "partially_paid"]).then((r) => must(r) as { amount: number; paid_amount: number; due_date: string | null }[]),
      s.from("attendance").select("status").eq("attendance_date", todayStr()).then((r) => must(r) as { status: string }[]),
      s.from("contact_submissions").select("id,full_name,message,created_at").order("created_at", { ascending: false }).limit(5).then((r) => must(r) as { id: string; full_name: string; message: string; created_at: string }[]),
      s.rpc("admin_billing_summary").then((r) => (r.error ? null : (r.data as Record<string, number>))),
      count(s.from("course_enrollments").select("id", { count: "exact", head: true }).eq("is_active", true).is("batch_id", null)),
      count(s.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("is_active", true).is("class_level", null)),
      s.from("payments").select("id,amount,created_at,courses(title),profiles(full_name)").eq("status", "completed").eq("is_test", false).order("created_at", { ascending: false }).limit(5).then((r) => (r.error ? [] : (r.data as unknown as Paid[]))),
      s.from("profiles").select("id,full_name,class_level,created_at").eq("role", "student").order("created_at", { ascending: false }).limit(5).then((r) => must(r) as { id: string; full_name: string; class_level: string | null; created_at: string }[]),
    ]);
    const outstanding = fees.reduce((t, f) => t + Number(f.amount) - Number(f.paid_amount), 0);
    const overdue = fees.filter((f) => f.due_date && f.due_date < todayStr()).length;
    const present = attendance.filter((a) => a.status !== "absent").length;
    return { students, teachers, courses, batches, enquiries, outstanding, overdue, marked: attendance.length, present, recent, billing, noBatch, noClass, payments, newest };
  });

  const b = data?.billing;
  const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
  const todo = data
    ? [
        data.enquiries > 0 && { href: "/admin/enquiries", icon: Inbox, title: n(data.enquiries, "new enquiry", "new enquiries"), text: "Reply soon: these families are choosing now." },
        data.noBatch > 0 && { href: "/admin/students", icon: Users, title: `${n(data.noBatch, "student has", "students have")} no batch`, text: "Without a batch they miss its classes and notes." },
        data.noClass > 0 && { href: "/admin/students", icon: Users, title: `${n(data.noClass, "student has", "students have")} no class set`, text: "They cannot see the plans for their class." },
        !!b?.ending_7d && { href: "/admin/subscriptions", icon: CreditCard, title: `${n(b.ending_7d, "subscription ends", "subscriptions end")} this week`, text: "A friendly reminder helps them renew." },
        !!b?.failed_30d && { href: "/admin/subscriptions", icon: IndianRupee, title: `${n(b.failed_30d, "payment", "payments")} not completed this month`, text: "They may need help to pay." },
        data.overdue > 0 && { href: "/admin/fees", icon: Wallet, title: `${n(data.overdue, "fee is", "fees are")} overdue`, text: `${formatCurrency(data.outstanding)} outstanding in total.` },
      ].filter((x) => !!x)
    : [];

  return (
    <div>
      <Welcome name={user?.full_name}>
        <p className="mt-2 text-white/85">{!data ? "Here is your academy at a glance." : todo.length ? `${n(todo.length, "thing needs", "things need")} your attention today.` : "Everything is up to date."}</p>
      </Welcome>
      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : (
        <div className="space-y-6">
          <QuickLinks
            label="Quick actions"
            items={[
              { href: "/admin/live-classes", label: "Live class", icon: Radio, tone: "red" },
              { href: "/admin/recorded-classes", label: "Recording", icon: Video, tone: "purple" },
              { href: "/admin/materials", label: "Add notes", icon: FolderPlus, tone: "yellow" },
              { href: "/admin/students", label: "Students", icon: UserPlus, tone: "teal" },
              { href: "/admin/subscriptions", label: "Payments", icon: CreditCard, tone: "blue" },
              { href: "/admin/website", label: "Edit website", icon: Globe, tone: "purple" },
            ]}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Active students" value={data.students} tone="teal" icon={Users} href="/admin/students" hint={n(data.teachers, "teacher", "teachers")} />
            {b && <Stat label="Active subscriptions" value={b.active} hint={`${b.expired} expired`} icon={CreditCard} href="/admin/subscriptions" />}
            {b && <Stat label="Online income, 30 days" value={formatCurrency(b.revenue_30d_paise / 100)} hint={`${formatCurrency(b.revenue_paise / 100)} in total`} tone="yellow" icon={IndianRupee} href="/admin/subscriptions" />}
            {b && <Stat label="Upcoming live classes" value={b.upcoming_classes} tone="red" icon={Radio} href="/admin/live-classes" />}
            <Stat label="Active batches" value={data.batches} tone="purple" icon={Layers} href="/admin/batches" />
            <Stat label="Published courses" value={data.courses} icon={BookOpen} href="/admin/website/courses" />
            <Stat label="Attendance today" value={data.marked ? `${Math.round((data.present / data.marked) * 100)}%` : "–"} hint={data.marked ? n(data.marked, "student marked", "students marked") : "Not marked yet"} tone="teal" icon={CalendarCheck} href="/admin/attendance" />
            <Stat label="Fees outstanding" value={formatCurrency(data.outstanding)} hint={data.overdue ? `${data.overdue} overdue` : "Nothing overdue"} tone={data.overdue ? "red" : "yellow"} icon={Wallet} href="/admin/fees" />
          </div>
          <div className="-mb-6 gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
            <Panel title="Needs your attention">
              {todo.length ? (
                <ul className="divide-y divide-slate-100">{todo.map((t) => <Line key={t.title} icon={t.icon ?? AlertCircle} tone="red" href={t.href} title={t.title} text={t.text} />)}</ul>
              ) : <Quiet icon={CircleCheck}>All clear. Nothing is waiting for you.</Quiet>}
            </Panel>
            <Panel title="Latest payments" actions={<MoreLink href="/admin/subscriptions" />}>
              {data.payments.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.payments.map((p) => (
                    <Line key={p.id} icon={IndianRupee} tone="teal" title={p.profiles?.full_name ?? "Student"} text={`${p.courses?.title ?? "Course"} · ${formatDateTime(p.created_at)}`}>
                      <span className="shrink-0 text-sm font-semibold text-ink">{formatCurrency(Number(p.amount))}</span>
                    </Line>
                  ))}
                </ul>
              ) : <Quiet icon={IndianRupee}>Online payments appear here.</Quiet>}
            </Panel>
            <Panel title="Newest students" actions={<MoreLink href="/admin/students" />}>
              {data.newest.length ? (
                <ul className="divide-y divide-slate-100">{data.newest.map((p) => <Line key={p.id} lead={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent" aria-hidden="true">{p.full_name.charAt(0).toUpperCase()}</span>} title={p.full_name} text={`${p.class_level ?? "No class yet"} · joined ${formatDateTime(p.created_at)}`} />)}</ul>
              ) : <Quiet icon={Users}>New students appear here.</Quiet>}
            </Panel>
            <Panel title="Latest enquiries" actions={<MoreLink href="/admin/enquiries" />}>
              {data.recent.length ? (
                <ul className="divide-y divide-slate-100">{data.recent.map((r) => <Line key={r.id} icon={Inbox} tone="yellow" href="/admin/enquiries" title={r.full_name} text={`${formatDateTime(r.created_at)} · ${r.message}`} />)}</ul>
              ) : <Quiet icon={Inbox}>Messages from your website appear here.</Quiet>}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
