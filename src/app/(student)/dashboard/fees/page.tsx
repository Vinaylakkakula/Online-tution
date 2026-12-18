"use client";

import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge, Empty, ErrorNote, Loading, PageHeader, Stat, Table, Td } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { currentUserId, todayStr } from "@/components/academics/data";

type Fee = { id: string; title: string; amount: number; paid_amount: number; due_date: string | null; status: string; paid_on: string | null; payment_method: string | null; reference: string | null };

export default function StudentFees() {
  const { data, error, loading, reload } = useData(async () => {
    const me = await currentUserId();
    return must(await createClient().from("fee_records").select("id,title,amount,paid_amount,due_date,status,paid_on,payment_method,reference").eq("student_id", me).order("due_date", { ascending: false, nullsFirst: false })) as Fee[];
  });
  const open = (data ?? []).filter((f) => ["due", "partially_paid"].includes(f.status));
  const due = open.reduce((t, f) => t + Number(f.amount) - Number(f.paid_amount), 0);
  return (
    <div>
      <PageHeader title="Fee status" description="Fees and payments recorded by the school office. Contact the office for payment details." />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading ? <Loading /> : !data?.length ? <Empty title="No fee records yet" /> : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Stat label="Amount due" value={formatCurrency(due)} tone={due ? "red" : "teal"} />
            <Stat label="Paid so far" value={formatCurrency(data.reduce((t, f) => t + Number(f.paid_amount), 0))} tone="teal" />
          </div>
          <Table head={["Fee", "Amount", "Paid", "Due date", "Status"]}>
            {data.map((f) => {
              const overdue = ["due", "partially_paid"].includes(f.status) && f.due_date && f.due_date < todayStr();
              return (
                <tr key={f.id}>
                  <Td className="font-semibold">{f.title}{f.reference && <p className="text-xs font-normal text-ink-soft">Ref: {f.reference}</p>}</Td>
                  <Td>{formatCurrency(Number(f.amount))}</Td>
                  <Td>{formatCurrency(Number(f.paid_amount))}{f.paid_on ? <p className="text-xs text-ink-soft">on {formatDate(f.paid_on)}</p> : null}</Td>
                  <Td>{f.due_date ? formatDate(f.due_date) : "–"}</Td>
                  <Td><Badge tone={overdue ? "red" : f.status === "paid" ? "green" : f.status === "waived" ? "slate" : "yellow"}>{overdue ? "overdue" : f.status.replace("_", " ")}</Badge></Td>
                </tr>
              );
            })}
          </Table>
        </div>
      )}
    </div>
  );
}
