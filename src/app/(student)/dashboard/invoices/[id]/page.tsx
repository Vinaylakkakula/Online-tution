"use client";

import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Btn, Empty, ErrorNote, Loading } from "@/components/portal/ui";
import { useData } from "@/components/portal/use-data";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";

type Invoice = { invoice_number: string; amount_paise: number; currency: string; issued_at: string; details: Record<string, string | null> };

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useData(async () => {
    const r = await createClient().from("invoices").select("invoice_number,amount_paise,currency,issued_at,details").eq("id", id).maybeSingle();
    if (r.error) throw r.error;
    return r.data as Invoice | null;
  }, [id]);
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (loading) return <Loading />;
  if (!data) return <Empty title="Invoice not found" />;
  const d = data.details;
  const amount = new Intl.NumberFormat("en-IN", { style: "currency", currency: data.currency }).format(data.amount_paise / 100);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex justify-end print:hidden">
        <Btn variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print or save as PDF</Btn>
      </div>
      <article className="rounded-2xl border border-slate-200 bg-surface p-8 text-sm sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
          <div>
            <p className="font-display text-xl font-semibold text-ink">{d.business_name || "DeepSiddhi Foundation"}</p>
            {d.business_address && <p className="mt-1 max-w-xs whitespace-pre-line text-ink-soft">{d.business_address}</p>}
            {d.gstin && <p className="mt-1 text-ink-soft">GSTIN: {d.gstin}</p>}
          </div>
          <dl className="space-y-1 text-right">
            <div><dt className="inline text-ink-soft">Invoice </dt><dd className="inline font-semibold">{data.invoice_number}</dd></div>
            <div><dt className="inline text-ink-soft">Date </dt><dd className="inline font-semibold">{formatDate(data.issued_at)}</dd></div>
          </dl>
        </header>
        <p className="mt-6 text-ink-soft">Billed to</p>
        <p className="font-semibold text-ink">{d.student_name}</p>
        <p className="text-ink-soft">{d.student_email}</p>
        <table className="mt-8 w-full">
          <thead><tr className="border-b border-slate-200 text-left text-ink-soft"><th scope="col" className="pb-2 font-medium">Course</th><th scope="col" className="pb-2 text-right font-medium">Amount</th></tr></thead>
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="py-4"><span className="font-semibold text-ink">{d.course}</span><span className="block text-ink-soft">{d.plan}{d.period_start && d.period_end ? `, ${formatDate(d.period_start)} to ${formatDate(d.period_end)}` : ""}</span></td>
              <td className="py-4 text-right">{amount}</td>
            </tr>
          </tbody>
          <tfoot><tr><th scope="row" className="pt-4 text-left font-semibold">Total paid</th><td className="pt-4 text-right font-display text-xl font-semibold">{amount}</td></tr></tfoot>
        </table>
        <p className="mt-8 text-xs text-ink-soft">Payment reference: {d.payment_reference}</p>
      </article>
    </div>
  );
}
