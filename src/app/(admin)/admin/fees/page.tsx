"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, Stat, Table, Td, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { currentUserId, todayStr } from "@/components/academics/data";

type Fee = { id: string; student_id: string; course_id: string | null; title: string; amount: number; paid_amount: number; due_date: string | null; status: string; paid_on: string | null; payment_method: string | null; reference: string | null; notes: string | null };
const TONE: Record<string, "green" | "yellow" | "red" | "slate" | "blue"> = { paid: "green", partially_paid: "yellow", due: "blue", waived: "slate" };

export default function FeesPage() {
  const data = useData(async () => {
    const s = createClient();
    const [fees, students, courses] = await Promise.all([
      s.from("fee_records").select("*").order("due_date", { ascending: true, nullsFirst: false }).limit(1000).then((r) => must(r) as Fee[]),
      s.from("profiles").select("id,full_name,class_level").eq("role", "student").order("full_name").then((r) => must(r) as { id: string; full_name: string; class_level: string | null }[]),
      s.from("courses").select("id,title").neq("status", "archived").then((r) => must(r) as { id: string; title: string }[]),
    ]);
    return { fees, students, courses };
  });
  const [filter, setFilter] = useState("open");
  const [form, setForm] = useState<{ student_id: string; course_id: string; title: string; amount: string; due_date: string; notes: string } | null>(null);
  const [pay, setPay] = useState<{ fee: Fee; amount: string; paid_on: string; method: string; reference: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const name = (id: string) => data.data?.students.find((s) => s.id === id)?.full_name ?? "Former student";
  const list = useMemo(() => (data.data?.fees ?? []).filter((f) => filter === "all" || (filter === "open" ? ["due", "partially_paid"].includes(f.status) : f.status === filter)), [data.data, filter]);
  const totals = useMemo(() => {
    const f = data.data?.fees ?? [];
    const open = f.filter((x) => ["due", "partially_paid"].includes(x.status));
    return { outstanding: open.reduce((t, x) => t + Number(x.amount) - Number(x.paid_amount), 0), overdue: open.filter((x) => x.due_date && x.due_date < todayStr()).length, collected: f.reduce((t, x) => t + Number(x.paid_amount), 0) };
  }, [data.data]);

  async function create() {
    if (!form) return;
    const amount = Number(form.amount);
    if (!form.student_id || form.title.trim().length < 2 || !(amount >= 0) || form.amount === "") return toast.error("Choose a student and enter a title and amount.");
    setBusy(true);
    try {
      const me = await currentUserId();
      const { error } = await createClient().from("fee_records").insert({ student_id: form.student_id, course_id: form.course_id || null, title: form.title.trim(), amount, due_date: form.due_date || null, notes: form.notes.trim() || null, created_by: me });
      if (error) throw error;
      toast.success("Fee record added. The student can see it on their dashboard.");
      setForm(null);
      void data.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add the fee.");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment() {
    if (!pay) return;
    const add = Number(pay.amount);
    const remaining = Number(pay.fee.amount) - Number(pay.fee.paid_amount);
    if (!(add > 0) || add > remaining) return toast.error(`Enter an amount between 1 and ${formatCurrency(remaining)}.`);
    const paid = Number(pay.fee.paid_amount) + add;
    setBusy(true);
    const { error } = await createClient().from("fee_records").update({ paid_amount: paid, status: paid >= Number(pay.fee.amount) ? "paid" : "partially_paid", paid_on: pay.paid_on || todayStr(), payment_method: pay.method || null, reference: pay.reference.trim() || null }).eq("id", pay.fee.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Payment recorded.");
    setPay(null);
    void data.reload();
  }

  async function waive(f: Fee) {
    const { error } = await createClient().from("fee_records").update({ status: "waived" }).eq("id", f.id);
    if (error) return toast.error(error.message);
    toast.success("Fee marked as waived.");
    void data.reload();
  }

  return (
    <div>
      <PageHeader title="Fees" description="Record fees and payments received. Online payment collection is not connected; payments are recorded manually." actions={<Btn onClick={() => setForm({ student_id: "", course_id: "", title: "", amount: "", due_date: "", notes: "" })}><Plus className="h-4 w-4" /> Add fee</Btn>} />
      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : data.loading || !data.data ? <Loading /> : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="Outstanding" value={formatCurrency(totals.outstanding)} tone="yellow" />
            <Stat label="Overdue records" value={totals.overdue} tone={totals.overdue ? "red" : "blue"} />
            <Stat label="Collected (all time)" value={formatCurrency(totals.collected)} tone="teal" />
          </div>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {[["open", "Due"], ["paid", "Paid"], ["waived", "Waived"], ["all", "All"]].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", filter === k ? "bg-[#2453d6] text-white" : "bg-white text-ink-soft ring-1 ring-slate-200")}>{l}</button>
            ))}
          </div>
          {!list.length ? <Empty title="No fee records here" /> : (
            <Table head={["Student", "Fee", "Amount", "Paid", "Due", "Status", ""]}>
              {list.map((f) => {
                const overdue = ["due", "partially_paid"].includes(f.status) && f.due_date && f.due_date < todayStr();
                return (
                  <tr key={f.id}>
                    <Td className="font-semibold">{name(f.student_id)}</Td>
                    <Td>{f.title}{f.reference && <p className="text-xs text-ink-soft">Ref: {f.reference}</p>}</Td>
                    <Td>{formatCurrency(Number(f.amount))}</Td>
                    <Td>{formatCurrency(Number(f.paid_amount))}</Td>
                    <Td className={overdue ? "font-semibold text-red-600" : ""}>{f.due_date ? formatDate(f.due_date) : "–"}</Td>
                    <Td><Badge tone={overdue ? "red" : TONE[f.status]}>{overdue ? "overdue" : f.status.replace("_", " ")}</Badge></Td>
                    <Td className="whitespace-nowrap text-right">
                      {["due", "partially_paid"].includes(f.status) && (
                        <>
                          <Btn size="sm" variant="success" onClick={() => setPay({ fee: f, amount: String(Number(f.amount) - Number(f.paid_amount)), paid_on: todayStr(), method: "UPI", reference: "" })}>Record payment</Btn>{" "}
                          <Btn size="sm" variant="ghost" onClick={() => waive(f)}>Waive</Btn>
                        </>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </Table>
          )}
        </>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title="Add fee" footer={<><Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn><Btn onClick={create} loading={busy}>Add fee</Btn></>}>
        {form && data.data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student" className="sm:col-span-2">
              <select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} className={inputCls}>
                <option value="">Choose</option>
                {data.data.students.map((s) => <option key={s.id} value={s.id}>{s.full_name}{s.class_level ? ` (${s.class_level})` : ""}</option>)}
              </select>
            </Field>
            <Field label="Description" className="sm:col-span-2"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Tuition fee – April 2027" className={inputCls} /></Field>
            <Field label="Amount (INR)"><input type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputCls} /></Field>
            <Field label="Due date"><input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className={inputCls} /></Field>
            <Field label="Course (optional)" className="sm:col-span-2">
              <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className={inputCls}>
                <option value="">None</option>
                {data.data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </Field>
            <Field label="Notes" className="sm:col-span-2"><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} /></Field>
          </div>
        )}
      </Modal>
      <Modal open={!!pay} onClose={() => setPay(null)} title="Record payment" footer={<><Btn variant="secondary" onClick={() => setPay(null)}>Cancel</Btn><Btn onClick={recordPayment} loading={busy}>Save payment</Btn></>}>
        {pay && (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="text-sm text-ink-soft sm:col-span-2">{name(pay.fee.student_id)} · {pay.fee.title} · {formatCurrency(Number(pay.fee.amount) - Number(pay.fee.paid_amount))} remaining</p>
            <Field label="Amount received (INR)"><input type="number" min={1} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} className={inputCls} /></Field>
            <Field label="Date"><input type="date" value={pay.paid_on} onChange={(e) => setPay({ ...pay, paid_on: e.target.value })} className={inputCls} /></Field>
            <Field label="Method">
              <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} className={inputCls}>
                {["UPI", "Bank transfer", "Cash", "Cheque", "Card", "Other"].map((m) => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Reference / receipt no."><input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} className={inputCls} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
