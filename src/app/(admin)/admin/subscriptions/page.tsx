"use client";

import { useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, Panel, Stat, Table, Td, inputCls } from "@/components/portal/ui";
import { PaymentSetup, loadPaymentSetup, paymentMode } from "@/components/billing/payment-setup";
import { must, useData } from "@/components/portal/use-data";
import { createClient } from "@/lib/supabase/client";
import { cn, formatCurrency, formatDate, formatDateTime } from "@/lib/utils";

type Person = { full_name: string; email: string | null };
type Sub = { id: string; student_id: string; course_id: string; status: string; source: string; ends_at: string; profiles: Person | null; courses: { title: string } | null };
type Pay = { id: string; amount: number; refunded_paise: number; status: string; is_test: boolean; created_at: string; transaction_id: string | null; provider_order_id: string | null; failure_reason: string | null; profiles: Person | null; courses: { title: string } | null };
type Audit = { id: number; action: string; reason: string | null; created_at: string; profiles: { full_name: string } | null };
type Settings = { grace_days: number; max_streams: number; one_device: boolean; business_name: string; business_address: string; gstin: string; invoice_prefix: string };
type Action = "grant" | "extend" | "suspend" | "resume" | "revoke";

const TABS = [["subs", "Subscriptions"], ["payments", "Payments"], ["audit", "Change log"], ["settings", "Settings"]] as const;
const PAGE = 25;
const ACTION_TEXT: Record<Action, { title: string; button: string; note: string }> = {
  grant: { title: "Give access", button: "Give access", note: "Opens the course for this student without a payment." },
  extend: { title: "Extend access", button: "Extend", note: "Added to the current end date, or to today if it has already ended." },
  suspend: { title: "Put on hold", button: "Put on hold", note: "Access stops at once. The end date does not move." },
  resume: { title: "Resume access", button: "Resume", note: "Access returns until the existing end date." },
  revoke: { title: "Close subscription", button: "Close subscription", note: "Access stops at once. A later purchase starts a new period." },
};

function csv(rows: (string | number)[][]) {
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "payments.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AdminSubscriptions() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("subs");
  const [now] = useState(() => Date.now());
  const [search, setSearch] = useState("");
  const [state, setState] = useState("all");
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<{ action: Action; student: string; course: string; days: number; reason: string; label?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const summary = useData(async () => must(await createClient().rpc("admin_billing_summary")) as Record<string, number>);
  const setup = useData(loadPaymentSetup);
  const mode = setup.data ? paymentMode(setup.data) : null;
  const people = useData(async () => {
    const s = createClient();
    const [students, courses] = await Promise.all([
      s.from("profiles").select("id,full_name,email").eq("role", "student").order("full_name").limit(1000).then((r) => must(r) as (Person & { id: string })[]),
      s.from("courses").select("id,title").neq("status", "archived").order("sort_order").then((r) => must(r) as { id: string; title: string }[]),
    ]);
    return { students, courses };
  });
  const list = useData(async () => {
    const s = createClient();
    const iso = new Date(now).toISOString();
    const q = search.trim().replace(/[%,()*]/g, "");
    if (tab === "subs") {
      let r = s.from("subscriptions").select("id,student_id,course_id,status,source,ends_at,profiles!inner(full_name,email),courses(title)").order("ends_at");
      if (q) r = r.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: "profiles" });
      if (state === "active") r = r.eq("status", "active").gt("ends_at", iso);
      if (state === "expired") r = r.eq("status", "active").lte("ends_at", iso);
      if (state === "suspended" || state === "revoked") r = r.eq("status", state);
      return { subs: must(await r.range(page * PAGE, page * PAGE + PAGE)) as unknown as Sub[] };
    }
    if (tab === "payments") {
      let r = s.from("payments").select("id,amount,refunded_paise,status,is_test,created_at,transaction_id,provider_order_id,failure_reason,profiles!inner(full_name,email),courses(title)").eq("provider", "razorpay").order("created_at", { ascending: false });
      if (q) r = r.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: "profiles" });
      if (["completed", "pending", "failed", "refunded"].includes(state)) r = r.eq("status", state);
      return { pays: must(await r.range(page * PAGE, page * PAGE + PAGE)) as unknown as Pay[] };
    }
    if (tab === "audit") return { audit: must(await s.from("audit_logs").select("id,action,reason,created_at,profiles(full_name)").order("id", { ascending: false }).range(page * PAGE, page * PAGE + PAGE)) as unknown as Audit[] };
    return { settings: must(await s.from("billing_settings").select("grace_days,max_streams,one_device,business_name,business_address,gstin,invoice_prefix").single()) as Settings };
  }, [tab, state, page]);

  const go = (t: typeof tab) => { setTab(t); setState("all"); setPage(0); };

  async function apply() {
    if (!form) return;
    if (!form.student || !form.course) return toast.error("Choose a student and a course.");
    if (form.reason.trim().length < 5) return toast.error("Write a short reason. It is kept in the change log.");
    setSaving(true);
    const { error } = await createClient().rpc("admin_manage_subscription", { p_student: form.student, p_course: form.course, p_action: form.action, p_days: ["grant", "extend"].includes(form.action) ? form.days : null, p_reason: form.reason });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Saved. The change is live now.");
    setForm(null);
    void list.reload();
    void summary.reload();
  }

  async function saveSettings(s: Settings) {
    setSaving(true);
    const { error } = await createClient().from("billing_settings").update({ ...s, invoice_prefix: s.invoice_prefix.toUpperCase() }).eq("id", true);
    setSaving(false);
    if (error) return toast.error(/invoice_prefix/.test(error.message) ? "Invoice prefix: use up to 10 letters, numbers or dashes." : error.message);
    toast.success("Settings saved.");
  }

  const s = summary.data;
  const d = list.data;
  const count = (d?.subs ?? d?.pays ?? d?.audit ?? []).length;
  const filters = tab === "subs" ? ["all", "active", "expired", "suspended", "revoked"] : tab === "payments" ? ["all", "completed", "pending", "failed", "refunded"] : [];

  return (
    <div>
      <PageHeader title="Subscriptions & payments" description="Online payments are recorded automatically and cannot be edited. Fees paid by cash or transfer stay under Fees." actions={<Btn onClick={() => setForm({ action: "grant", student: "", course: "", days: 30, reason: "" })}><Plus className="h-4 w-4" /> Give access</Btn>} />
      {summary.error && <div className="mb-4"><ErrorNote message={summary.error} onRetry={summary.reload} /></div>}
      {mode && (
        <div role="status" className={cn("mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm font-semibold", mode.tone === "live" ? "bg-moss-soft text-moss" : mode.tone === "test" ? "bg-gold-soft text-gold-ink" : "bg-red-50 text-red-700")}>
          {mode.text}
          <button type="button" onClick={() => go("settings")} className="min-h-9 underline underline-offset-2">Payment setup</button>
        </div>
      )}
      {s && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Active" value={s.active} hint={`${s.ending_7d} ending within 7 days`} tone="teal" />
          <Stat label="Expired" value={s.expired} tone={s.expired ? "yellow" : "blue"} />
          <Stat label="Online income, 30 days" value={formatCurrency(s.revenue_30d_paise / 100)} hint={`${formatCurrency(s.revenue_paise / 100)} in total, after refunds${s.test_paise ? `. Test payments not counted` : ""}`} />
          <Stat label="Payments not completed, 30 days" value={s.failed_30d} tone={s.failed_30d ? "red" : "blue"} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-1 border-b border-slate-200" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)} className={cn("-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold", tab === k ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink")}>{label}</button>
        ))}
      </div>

      {filters.length > 0 && (
        <form className="mb-4 flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); setPage(0); void list.reload(); }}>
          <label className="relative block w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Student name or e-mail" aria-label="Search students" className={cn(inputCls, "pl-9")} />
          </label>
          <select value={state} onChange={(e) => { setState(e.target.value); setPage(0); }} aria-label="Status" className={cn(inputCls, "w-auto")}>
            {filters.map((f) => <option key={f} value={f}>{f === "all" ? "All" : f === "completed" ? "Paid" : f === "suspended" ? "On hold" : f === "revoked" ? "Closed" : f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
          </select>
          <Btn type="submit" variant="secondary">Search</Btn>
          {tab === "payments" && !!d?.pays?.length && (
            <Btn variant="ghost" className="sm:ml-auto" onClick={() => csv([["Date", "Student", "E-mail", "Course", "Amount", "Refunded", "Status", "Payment ID", "Order ID", "Test"], ...d.pays!.map((p) => [formatDateTime(p.created_at), p.profiles?.full_name ?? "", p.profiles?.email ?? "", p.courses?.title ?? "", Number(p.amount), p.refunded_paise / 100, p.status, p.transaction_id ?? "", p.provider_order_id ?? "", p.is_test ? "test" : ""])])}>
              <Download className="h-4 w-4" /> Export this page
            </Btn>
          )}
        </form>
      )}

      {list.error ? <ErrorNote message={list.error} onRetry={list.reload} /> : list.loading || !d ? <Loading /> : (
        <>
          {d.subs && (d.subs.length ? (
            <Table head={["Student", "Course", "Status", "Until", ""]}>
              {d.subs.slice(0, PAGE).map((x) => {
                const live = Date.parse(x.ends_at) > now;
                const open = (action: Action) => setForm({ action, student: x.student_id, course: x.course_id, days: 30, reason: "", label: `${x.profiles?.full_name} · ${x.courses?.title}` });
                return (
                  <tr key={x.id}>
                    <Td><span className="font-semibold">{x.profiles?.full_name}</span><span className="block text-xs text-ink-soft">{x.profiles?.email}</span></Td>
                    <Td>{x.courses?.title}{x.source === "admin" && <span className="block text-xs text-ink-soft">given by admin</span>}</Td>
                    <Td><Badge tone={x.status !== "active" ? "slate" : live ? "green" : "red"}>{x.status === "suspended" ? "On hold" : x.status === "revoked" ? "Closed" : live ? "Active" : "Expired"}</Badge></Td>
                    <Td>{formatDate(x.ends_at)}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Btn size="sm" variant="secondary" onClick={() => open("extend")}>Extend</Btn>
                        {x.status === "active" && <Btn size="sm" variant="ghost" onClick={() => open("suspend")}>Hold</Btn>}
                        {x.status === "suspended" && <Btn size="sm" variant="ghost" onClick={() => open("resume")}>Resume</Btn>}
                        {x.status !== "revoked" && <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => open("revoke")}>Close</Btn>}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </Table>
          ) : <Empty title="No subscriptions match" text="They appear here when a student pays online or you give access." />)}

          {d.pays && (d.pays.length ? (
            <Table head={["Date", "Student", "Course", "Amount", "Status", "Payment ID"]}>
              {d.pays.slice(0, PAGE).map((p) => (
                <tr key={p.id}>
                  <Td>{formatDateTime(p.created_at)}</Td>
                  <Td><span className="font-semibold">{p.profiles?.full_name}</span><span className="block text-xs text-ink-soft">{p.profiles?.email}</span></Td>
                  <Td>{p.courses?.title}</Td>
                  <Td>{formatCurrency(Number(p.amount))}{p.refunded_paise > 0 && <span className="block text-xs text-ink-soft">{formatCurrency(p.refunded_paise / 100)} refunded</span>}</Td>
                  <Td><Badge tone={p.status === "completed" ? "green" : p.status === "failed" ? "red" : p.status === "pending" ? "yellow" : "slate"}>{p.status === "completed" ? "paid" : p.status}</Badge>{p.is_test && <span className="ml-1.5"><Badge tone="slate">test</Badge></span>}{p.failure_reason && <span className="mt-1 block text-xs text-ink-soft">{p.failure_reason}</span>}</Td>
                  <Td className="text-xs">{p.transaction_id ?? p.provider_order_id}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty title="No online payments match" text="Make refunds in the Razorpay dashboard. They are recorded here automatically." />)}

          {d.audit && (d.audit.length ? (
            <Table head={["When", "Who", "Change", "Reason"]}>
              {d.audit.slice(0, PAGE).map((a) => (
                <tr key={a.id}><Td>{formatDateTime(a.created_at)}</Td><Td>{a.profiles?.full_name ?? "Payment system"}</Td><Td>{a.action.replace(".", ": ")}</Td><Td>{a.reason ?? "–"}</Td></tr>
              ))}
            </Table>
          ) : <Empty title="No changes yet" />)}

          {d.settings && <div className="mb-6"><PaymentSetup data={setup.data} error={setup.error} loading={setup.loading} reload={setup.reload} /></div>}
          {d.settings && <SettingsForm initial={d.settings} onSave={saveSettings} saving={saving} />}

          {!d.settings && (page > 0 || count > PAGE) && (
            <div className="mt-4 flex items-center justify-end gap-2 text-sm text-ink-soft">
              Page {page + 1}
              <Btn size="sm" variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Btn>
              <Btn size="sm" variant="secondary" disabled={count <= PAGE} onClick={() => setPage(page + 1)}>Next</Btn>
            </div>
          )}
        </>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form ? ACTION_TEXT[form.action].title : ""}
        footer={<><Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn><Btn variant={form && ["suspend", "revoke"].includes(form.action) ? "danger" : "primary"} onClick={apply} loading={saving}>{form && ACTION_TEXT[form.action].button}</Btn></>}
      >
        {form && (
          <div className="space-y-4">
            <p className="text-sm text-ink-soft">{ACTION_TEXT[form.action].note}</p>
            {form.label ? <p className="font-semibold text-ink">{form.label}</p> : (
              <>
                <Field label="Student">
                  <select value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })} className={inputCls}>
                    <option value="">{people.loading ? "Loading..." : "Choose a student"}</option>
                    {people.data?.students.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>)}
                  </select>
                </Field>
                <Field label="Course">
                  <select value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value })} className={inputCls}>
                    <option value="">Choose a course</option>
                    {people.data?.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </Field>
              </>
            )}
            {["grant", "extend"].includes(form.action) && <Field label="Days"><input type="number" min={1} max={3650} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} className={inputCls} /></Field>}
            <Field label="Reason" help="Kept in the change log with your name."><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} maxLength={300} className={inputCls} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

function SettingsForm({ initial, onSave, saving }: { initial: Settings; onSave: (s: Settings) => void; saving: boolean }) {
  const [v, setV] = useState(initial);
  const text = (k: keyof Settings) => ({ value: String(v[k]), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }), className: inputCls });
  const num = (k: "grace_days" | "max_streams") => ({ type: "number", value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: Number(e.target.value) }), className: inputCls });
  return (
    <Panel>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Grace period (days)" help="Students keep access this long after the end date. 0 ends access on time."><input min={0} max={60} {...num("grace_days")} /></Field>
        <Field label="Devices playing at once, per student"><input min={1} max={10} {...num("max_streams")} /></Field>
        <label className="flex items-start gap-3 text-sm sm:col-span-2">
          <input type="checkbox" checked={v.one_device} onChange={(e) => setV({ ...v, one_device: e.target.checked })} className="mt-0.5 h-5 w-5 accent-[var(--color-brand)]" />
          <span><span className="font-semibold text-ink">Students can sign in on one device only</span><span className="block text-ink-soft">Signing in on a new device signs the student out of the old one. Teachers and admins are not limited.</span></span>
        </label>
        <Field label="Business name on invoices"><input {...text("business_name")} /></Field>
        <Field label="Invoice number prefix"><input maxLength={10} {...text("invoice_prefix")} /></Field>
        <Field label="Business address" className="sm:col-span-2"><textarea rows={2} {...text("business_address")} /></Field>
        <Field label="GSTIN (only if registered)" help="Printed as entered. Tax is not calculated: ask your accountant what your invoices must show."><input {...text("gstin")} /></Field>
      </div>
      <div className="mt-5"><Btn onClick={() => onSave(v)} loading={saving}>Save settings</Btn></div>
    </Panel>
  );
}
