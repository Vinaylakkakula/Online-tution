"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { buyPlan } from "@/components/billing/checkout";
import { currentUserId } from "@/components/academics/data";
import { Badge, Btn, Empty, ErrorNote, Loading, PageHeader, Panel, Table, Td } from "@/components/portal/ui";
import { must, useData } from "@/components/portal/use-data";
import { accessLength, periodLabel, planPrice } from "@/lib/cms/pricing";
import { useAuth } from "@/context/auth-context";
import type { PricingPlan } from "@/lib/cms/types";
import { createClient } from "@/lib/supabase/client";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

type Sub = { id: string; course_id: string; status: string; ends_at: string; auto_renew: boolean; courses: { title: string; slug: string } | null; pricing_plans: { name: string } | null };
type Pay = { id: string; course_id: string | null; amount: number; status: string; created_at: string; failure_reason: string | null; plan_snapshot: { name?: string } | null; courses: { title: string } | null; invoices: { id: string; invoice_number: string } | { id: string; invoice_number: string }[] | null };

const DAY = 864e5;
const PAY_TONE: Record<string, "green" | "yellow" | "red" | "slate"> = { completed: "green", pending: "yellow", failed: "red", refunded: "slate" };
const PAY_LABEL: Record<string, string> = { completed: "Paid", pending: "Waiting", failed: "Not completed", refunded: "Refunded" };

export default function StudentSubscriptions() {
  const { user } = useAuth();
  const [now] = useState(() => Date.now());
  const [buying, setBuying] = useState<string | null>(null);
  const [wanted, setWanted] = useState<string | null>(null);
  const { data, error, loading, reload } = useData(async () => {
    const me = await currentUserId();
    const s = createClient();
    const [subs, plans, pays, courses, mine] = await Promise.all([
      s.from("subscriptions").select("id,course_id,status,ends_at,auto_renew,courses(title,slug),pricing_plans(name)").eq("student_id", me).order("ends_at").then((r) => must(r) as unknown as Sub[]),
      s.from("pricing_plans").select("*").eq("status", "published").eq("is_purchasable", true).order("sort_order").then((r) => must(r) as PricingPlan[]),
      s.from("payments").select("id,course_id,amount,status,created_at,failure_reason,plan_snapshot,courses(title),invoices(id,invoice_number)").eq("student_id", me).order("created_at", { ascending: false }).limit(50).then((r) => must(r) as unknown as Pay[]),
      s.from("courses").select("id,title").eq("status", "published").order("sort_order").then((r) => must(r) as { id: string; title: string }[]),
      s.rpc("my_plan_ids").then((r) => must(r) as string[]),
    ]);
    return { subs, plans: plans.filter((p) => mine.includes(p.id)), otherClass: plans.filter((p) => !mine.includes(p.id)).map((p) => p.id), pays, courses };
  });

  // Arriving from a "Buy" button on the website.
  useEffect(() => {
    setWanted(new URLSearchParams(window.location.search).get("plan"));
  }, []);
  useEffect(() => {
    if (wanted && data) document.getElementById(`plan-${wanted}`)?.scrollIntoView({ block: "center" });
  }, [wanted, data]);

  // A payment left unfinished, for example a closed browser: settle it now instead of leaving the student waiting.
  const asked = useRef(false);
  const waiting = data?.pays.some((p) => p.status === "pending" && now - Date.parse(p.created_at) < 3 * DAY);
  useEffect(() => {
    if (!waiting || asked.current) return;
    asked.current = true;
    fetch("/api/payments/check", { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((r: { recovered: number; expired: number } | null) => {
        if (r?.recovered) toast.success("Your payment was found and your course is active.");
        if (r?.recovered || r?.expired) void reload();
      })
      .catch(() => undefined);
  }, [waiting, reload]);

  const groups = useMemo(() => {
    if (!data) return [];
    return data.courses.map((c) => ({ ...c, plans: data.plans.filter((p) => p.course_id === c.id) })).filter((c) => c.plans.length);
  }, [data]);

  async function buy(plan: PricingPlan) {
    setBuying(plan.id);
    try {
      const r = await buyPlan(plan.id);
      if (r === "active") toast.success(`Payment confirmed. You are enrolled in ${data?.courses.find((c) => c.id === plan.course_id)?.title ?? "your course"}, ${plan.name} plan.`);
      if (r === "processing") toast.message("Payment received. The bank is still confirming it, which can take a few minutes. You do not need to pay again.");
      if (r === "cancelled") toast.message("Payment cancelled. Nothing was charged.");
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The payment could not start.");
    } finally {
      setBuying(null);
    }
  }

  async function setRenewal(sub: Sub, on: boolean) {
    const { error: err } = await createClient().rpc("set_auto_renew", { p_subscription: sub.id, p_on: on });
    if (err) return toast.error(err.message);
    toast.success(on ? "Renewal reminders are on." : `Renewal reminders are off. You keep access until ${formatDate(sub.ends_at)}.`);
    void reload();
  }

  return (
    <div>
      <PageHeader title="Subscriptions" description="Each course has its own subscription. Renewing early adds to the time you have left." />
      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : data ? (
        <div className="space-y-6">
          {data.subs.length > 0 && (
            <ul className="grid gap-4 md:grid-cols-2">
              {data.subs.map((s) => {
                const left = Math.ceil((Date.parse(s.ends_at) - now) / DAY);
                const live = s.status === "active" && left > 0;
                // The plan as it was when paid for; a plan given by the office has no payment.
                const plan = data.pays.find((p) => p.course_id === s.course_id && p.status === "completed")?.plan_snapshot?.name ?? s.pricing_plans?.name;
                return (
                  <li key={s.id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-lg font-semibold text-ink">{s.courses?.title ?? "Course"}</p>
                        {plan && <p className="mt-0.5 text-sm font-semibold text-accent">Plan: {plan}</p>}
                      </div>
                      <Badge tone={live ? (left <= 7 ? "yellow" : "green") : "red"}>{s.status === "suspended" ? "On hold" : s.status === "revoked" ? "Closed" : live ? "Active" : "Expired"}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      {s.status === "suspended" ? "Contact the office to continue." : live ? `Until ${formatDate(s.ends_at)}, ${left} day${left === 1 ? "" : "s"} left` : `Ended ${formatDate(s.ends_at)}`}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {s.status !== "suspended" && groups.some((g) => g.id === s.course_id) && (
                        <a href={`#course-${s.course_id}`} className="rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark">
                          {live ? "Renew early" : "Renew"}
                        </a>
                      )}
                      {live && (
                        <Btn size="sm" variant="ghost" onClick={() => setRenewal(s, !s.auto_renew)}>
                          {s.auto_renew ? "Turn off renewal reminders" : "Turn on renewal reminders"}
                        </Btn>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {wanted && data.otherClass.includes(wanted) && (
            <p role="status" className="rounded-2xl border border-gold bg-gold-soft px-4 py-3 text-sm font-semibold text-ink">
              The plan you chose is for another class{user?.class_level ? `. Your class is ${user.class_level}` : ""}. {groups.length ? "Plans for your class are below." : "Contact the office if your class is wrong."}
            </p>
          )}
          {groups.length ? (
            groups.map((g) => (
              <div key={g.id} id={`course-${g.id}`} className="scroll-mt-24">
                <Panel title={g.title}>
                  <ul className="divide-y divide-slate-100">
                    {g.plans.map((p) => {
                      const price = planPrice(p);
                      return (
                        <li key={p.id} id={`plan-${p.id}`} className={cn("flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-3", wanted === p.id && "bg-gold-soft ring-1 ring-gold")}>
                          <div>
                            <p className="font-semibold text-ink">{p.name}</p>
                            {accessLength(p) && <p className="text-sm font-medium text-ink">One payment gives {accessLength(p)} of access</p>}
                            <p className="text-sm text-ink-soft">{p.validity_label || p.description}</p>
                          </div>
                          <div className="flex items-center gap-4">
                            <p className="text-right">
                              {price.discounted && <span className="mr-2 text-sm text-slate-400 line-through">{formatCurrency(price.price)}</span>}
                              <span className="font-display text-xl font-semibold text-ink">{formatCurrency(price.final)}</span> <span className="text-sm text-ink-soft">{p.billing_period === "custom" ? `for ${p.duration_days} days` : periodLabel(p.billing_period)}</span>
                            </p>
                            <Btn onClick={() => buy(p)} loading={buying === p.id} disabled={!!buying}>Pay now</Btn>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              </div>
            ))
          ) : (
            !data.subs.length && <Empty title={user && !user.class_level ? "Your class is not set yet" : "No plans for your class yet"} text={user && !user.class_level ? "Ask the office to add your class, then your plans appear here." : "Contact the office to join a course."} action={<Link href="/contact" className="font-semibold text-accent hover:underline">Contact us</Link>} />
          )}

          {data.pays.length > 0 && (
            <Panel title="Payments and invoices">
              <Table head={["Date", "Course", "Amount", "Status", "Invoice"]}>
                {data.pays.map((p) => {
                  const inv = Array.isArray(p.invoices) ? p.invoices[0] : p.invoices;
                  return (
                    <tr key={p.id}>
                      <Td>{formatDate(p.created_at)}</Td>
                      <Td><span className="font-semibold">{p.courses?.title ?? "Course"}</span>{p.plan_snapshot?.name && <span className="block text-xs text-ink-soft">{p.plan_snapshot.name}</span>}</Td>
                      <Td>{formatCurrency(Number(p.amount))}</Td>
                      <Td><Badge tone={PAY_TONE[p.status] ?? "slate"}>{PAY_LABEL[p.status] ?? p.status}</Badge>{p.status === "failed" && p.failure_reason && <span className="mt-1 block text-xs text-ink-soft">{p.failure_reason}</span>}</Td>
                      <Td>{inv ? <Link href={`/dashboard/invoices/${inv.id}`} className="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline"><FileText className="h-4 w-4" aria-hidden="true" />{inv.invoice_number}</Link> : "–"}</Td>
                    </tr>
                  );
                })}
              </Table>
            </Panel>
          )}
        </div>
      ) : null}
    </div>
  );
}
