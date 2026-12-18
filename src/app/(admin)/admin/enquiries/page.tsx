"use client";

import { useState } from "react";
import { Mail, Phone } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { updateSubmission } from "@/lib/cms/actions";
import { cn, formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, PageHeader, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";

type Submission = { id: string; full_name: string; email: string; phone: string | null; class_level: string | null; subject: string | null; message: string; source_page: string | null; status: string; admin_notes: string | null; created_at: string };
const STATUSES = [
  { v: "new", label: "New", tone: "blue" as const },
  { v: "in_progress", label: "In progress", tone: "yellow" as const },
  { v: "resolved", label: "Resolved", tone: "green" as const },
  { v: "spam", label: "Spam", tone: "slate" as const },
];

export default function EnquiriesPage() {
  const [status, setStatus] = useState("new");
  const { data, error, loading, reload, setData } = useData<Submission[]>(async () => {
    let q = createClient().from("contact_submissions").select("*").order("created_at", { ascending: false }).limit(200);
    if (status !== "all") q = q.eq("status", status);
    return must(await q);
  }, [status]);
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function update(id: string, patch: { status?: string; admin_notes?: string }) {
    const r = await updateSubmission(id, patch);
    if (!r.ok) return toast.error(r.error);
    toast.success("Updated.");
    if (patch.status && patch.status !== status && status !== "all") setData((d) => (d ?? []).filter((x) => x.id !== id));
    else void reload();
  }

  return (
    <div>
      <PageHeader title="Website enquiries" description="Messages sent through the contact form on the website." />
      <div className="mb-5 flex flex-wrap gap-1.5">
        {[...STATUSES, { v: "all", label: "All", tone: "slate" as const }].map((s) => (
          <button key={s.v} type="button" aria-pressed={status === s.v} onClick={() => setStatus(s.v)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", status === s.v ? "bg-[#2453d6] text-white" : "bg-white text-ink-soft ring-1 ring-slate-200")}>
            {s.label}
          </button>
        ))}
      </div>
      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading ? (
        <Loading />
      ) : !data?.length ? (
        <Empty title="No enquiries here" />
      ) : (
        <ul className="space-y-3">
          {data.map((s) => {
            const st = STATUSES.find((x) => x.v === s.status);
            return (
              <li key={s.id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink">
                      {s.full_name} {st && <Badge tone={st.tone}>{st.label}</Badge>}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
                      <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1 hover:text-[#2453d6]"><Mail className="h-3.5 w-3.5" /> {s.email}</a>
                      {s.phone && <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1 hover:text-[#2453d6]"><Phone className="h-3.5 w-3.5" /> {s.phone}</a>}
                      {s.class_level && <span>{s.class_level}</span>}
                    </p>
                  </div>
                  <p className="text-xs text-ink-soft">{formatDateTime(s.created_at)}{s.source_page ? ` · from ${s.source_page}` : ""}</p>
                </div>
                {s.subject && <p className="mt-3 text-sm font-semibold text-ink">{s.subject}</p>}
                <p className="mt-1 whitespace-pre-line text-sm text-ink">{s.message}</p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input value={notes[s.id] ?? s.admin_notes ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value }))} placeholder="Internal note (not visible to the sender)" className={inputCls} aria-label="Internal note" />
                  <Btn size="sm" variant="secondary" onClick={() => update(s.id, { admin_notes: notes[s.id] ?? s.admin_notes ?? "" })}>Save note</Btn>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {STATUSES.filter((x) => x.v !== s.status).map((x) => (
                    <Btn key={x.v} size="sm" variant="ghost" onClick={() => update(s.id, { status: x.v })}>Mark {x.label.toLowerCase()}</Btn>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
