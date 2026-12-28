"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { currentUserId, fetchBatches, todayStr } from "./data";

type EventRow = {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  event_type: "Holiday" | "Exam" | "Special Class" | "Event" | "Emergency";
  batch_id: string | null;
  is_emergency: boolean;
  is_active: boolean;
  created_at: string;
};

const TONES: Record<EventRow["event_type"], "red" | "blue" | "purple" | "yellow" | "green"> = {
  Emergency: "red",
  Holiday: "yellow",
  Exam: "purple",
  "Special Class": "green",
  Event: "blue",
};

export function CalendarManager() {
  const data = useData(async () => {
    const [events, batches] = await Promise.all([
      createClient().from("academic_events").select("*").order("event_date", { ascending: true }).limit(200).then((r) => must(r) as EventRow[]),
      fetchBatches(true),
    ]);
    return { events, batches };
  });

  const [form, setForm] = useState<{
    title: string;
    description: string;
    event_date: string;
    end_date: string;
    event_type: EventRow["event_type"];
    batch_id: string;
    is_emergency: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const { confirm, dialog } = useConfirm();

  async function create() {
    if (!form) return;
    if (form.title.trim().length < 2 || !form.event_date) return toast.error("Title and date are required.");
    if (form.end_date && form.end_date < form.event_date) return toast.error("End date must be on or after the start date.");
    setSaving(true);
    try {
      const me = await currentUserId();
      const { error } = await createClient().from("academic_events").insert({
        title: form.title.trim(),
        description: form.description.trim() || null,
        event_date: form.event_date,
        end_date: form.end_date || null,
        event_type: form.event_type,
        batch_id: form.batch_id || null,
        is_emergency: form.is_emergency || form.event_type === "Emergency",
        is_active: true,
        created_by: me,
      });
      if (error) throw error;
      toast.success("Calendar event published.");
      setForm(null);
      void data.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save event.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(ev: EventRow) {
    if (!(await confirm({ title: `Remove "${ev.title}"?`, message: "It will disappear from the academic calendar.", confirmLabel: "Remove", danger: true }))) return;
    const { error } = await createClient().from("academic_events").delete().eq("id", ev.id);
    if (error) return toast.error(error.message);
    toast.success("Event removed.");
    void data.reload();
  }

  return (
    <div className="space-y-5">
      {dialog}
      <div className="flex flex-wrap justify-end gap-2">
        <Btn
          variant="danger"
          onClick={() =>
            setForm({
              title: "",
              description: "",
              event_date: todayStr(),
              end_date: "",
              event_type: "Emergency",
              batch_id: "",
              is_emergency: true,
            })
          }
        >
          <AlertTriangle className="h-4 w-4" /> Emergency holiday notice
        </Btn>
        <Btn
          onClick={() =>
            setForm({
              title: "",
              description: "",
              event_date: todayStr(),
              end_date: "",
              event_type: "Holiday",
              batch_id: "",
              is_emergency: false,
            })
          }
        >
          <Plus className="h-4 w-4" /> Add calendar event
        </Btn>
      </div>

      {data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading || !data.data ? (
        <Loading />
      ) : !data.data.events.length ? (
        <Empty title="No calendar events yet" text="Add holidays, exam dates, special weekend classes, or emergency alerts." icon={<CalendarDays className="h-6 w-6" />} />
      ) : (
        <ul className="space-y-3">
          {data.data.events.map((ev) => {
            const batch = data.data!.batches.find((b) => b.id === ev.batch_id)?.name;
            return (
              <li
                key={ev.id}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-4 shadow-sm ${
                  ev.is_emergency ? "border-red-200 bg-red-50/70" : "border-slate-100 bg-surface"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={TONES[ev.event_type]}>{ev.event_type}</Badge>
                    {ev.is_emergency && <Badge tone="red">Emergency Banner</Badge>}
                    <span className="text-xs font-medium text-ink-soft">
                      {formatDate(ev.event_date)}
                      {ev.end_date ? ` – ${formatDate(ev.end_date)}` : ""}
                      {batch ? ` · ${batch}` : " · All batches"}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-ink">{ev.title}</p>
                  {ev.description && <p className="mt-1 text-sm text-ink-soft">{ev.description}</p>}
                </div>
                <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(ev)} aria-label="Remove">
                  <Trash2 className="h-3.5 w-3.5" />
                </Btn>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.is_emergency ? "Declare emergency holiday / alert" : "Add academic calendar event"}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={create} loading={saving}>Publish event</Btn>
          </>
        }
      >
        {form && data.data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" className="sm:col-span-2">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. Diwali Break or Heavy Rain Holiday" />
            </Field>
            <Field label="Event type">
              <select
                value={form.event_type}
                onChange={(e) => setForm({ ...form, event_type: e.target.value as EventRow["event_type"], is_emergency: e.target.value === "Emergency" })}
                className={inputCls}
              >
                <option value="Holiday">Holiday</option>
                <option value="Exam">Exam Day</option>
                <option value="Special Class">Special Class</option>
                <option value="Event">Event</option>
                <option value="Emergency">Emergency</option>
              </select>
            </Field>
            <Field label="Applies to">
              <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} className={inputCls}>
                <option value="">All batches</option>
                {data.data.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Start date">
              <input type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} className={inputCls} />
            </Field>
            <Field label="End date (optional)">
              <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Details (optional)" className="sm:col-span-2">
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
