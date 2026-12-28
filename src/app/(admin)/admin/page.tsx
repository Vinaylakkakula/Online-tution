"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { ErrorNote, Loading, PageHeader, Panel, Stat, Empty } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { todayStr } from "@/components/academics/data";

export default function AdminOverview() {
  const { data, error, loading, reload } = useData(async () => {
    const s = createClient();
    const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
      const r = await q;
      if (r.error) throw r.error;
      return r.count ?? 0;
    };
    const [students, teachers, courses, batches, enquiries, fees, attendance, recent, billing] = await Promise.all([
      count(s.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("is_active", true)),
      count(s.from("profiles").select("id", { count: "exact", head: true }).eq("role", "faculty").eq("is_active", true)),
      count(s.from("courses").select("id", { count: "exact", head: true }).eq("status", "published")),
      count(s.from("batches").select("id", { count: "exact", head: true }).eq("is_active", true)),
      count(s.from("contact_submissions").select("id", { count: "exact", head: true }).eq("status", "new")),
      s.from("fee_records").select("amount,paid_amount,status,due_date").in("status", ["due", "partially_paid"]).then((r) => must(r) as { amount: number; paid_amount: number; due_date: string | null }[]),
      s.from("attendance").select("status").eq("attendance_date", todayStr()).then((r) => must(r) as { status: string }[]),
      s.from("contact_submissions").select("id,full_name,message,created_at").order("created_at", { ascending: false }).limit(5).then((r) => must(r) as { id: string; full_name: string; message: string; created_at: string }[]),
      s.rpc("admin_billing_summary").then((r) => (r.error ? null : (r.data as Record<string, number>))),
    ]);
    const outstanding = fees.reduce((t, f) => t + Number(f.amount) - Number(f.paid_amount), 0);
    const overdue = fees.filter((f) => f.due_date && f.due_date < todayStr()).length;
    const present = attendance.filter((a) => a.status !== "absent").length;
    return { students, teachers, courses, batches, enquiries, outstanding, overdue, marked: attendance.length, present, recent, billing };
  });

  return (
    <div>
      <PageHeader title="Overview" description="Live figures from the database." />
      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Active students" value={data.students} />
            <Stat label="Teachers" value={data.teachers} tone="teal" />
            <Stat label="Published courses" value={data.courses} tone="purple" />
            <Stat label="Active batches" value={data.batches} tone="yellow" />
            {data.billing && (
              <>
                <Stat label="Active subscriptions" value={data.billing.active} hint={`${data.billing.expired} expired, ${data.billing.ending_7d} ending this week`} tone="teal" />
                <Stat label="Online income, 30 days" value={formatCurrency(data.billing.revenue_30d_paise / 100)} hint={data.billing.failed_30d ? `${data.billing.failed_30d} payments not completed` : undefined} />
                <Stat label="Upcoming live classes" value={data.billing.upcoming_classes} tone="purple" />
              </>
            )}
            <Stat label="New enquiries" value={data.enquiries} tone={data.enquiries ? "red" : "blue"} />
            <Stat label="Fees outstanding" value={formatCurrency(data.outstanding)} hint={`${data.overdue} overdue record${data.overdue === 1 ? "" : "s"}`} tone="yellow" />
            <Stat label="Attendance today" value={data.marked ? `${Math.round((data.present / data.marked) * 100)}%` : "–"} hint={`${data.marked} student${data.marked === 1 ? "" : "s"} marked`} tone="teal" />
          </div>
          <Panel title="Latest enquiries" actions={<Link href="/admin/enquiries" className="inline-flex items-center gap-1 text-sm font-semibold text-accent">View all <ArrowRight className="h-4 w-4" /></Link>}>
            {data.recent.length ? (
              <ul className="divide-y divide-slate-100">
                {data.recent.map((r) => (
                  <li key={r.id} className="py-3">
                    <p className="text-sm font-semibold text-ink">{r.full_name} <span className="font-normal text-ink-soft">· {formatDateTime(r.created_at)}</span></p>
                    <p className="line-clamp-1 text-sm text-ink-soft">{r.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No enquiries yet" />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
