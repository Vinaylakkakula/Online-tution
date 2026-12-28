"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, inputCls, useConfirm } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { currentUserId, fetchBatches } from "@/components/academics/data";

type Announcement = { id: string; title: string; content: string; target_audience: string; batch_id: string | null; priority: string; is_active: boolean; expires_at: string | null; created_at: string };
const AUDIENCE: Record<string, string> = { all: "Everyone", students: "All students", teachers: "All teachers", batch: "One batch" };

export default function NotificationsPage() {
  const data = useData(async () => {
    const [list, batches] = await Promise.all([
      createClient().from("announcements").select("*").order("created_at", { ascending: false }).limit(200).then((r) => must(r) as Announcement[]),
      fetchBatches(true),
    ]);
    return { list, batches };
  });
  const [form, setForm] = useState<{ title: string; content: string; target_audience: string; batch_id: string; priority: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();

  async function create() {
    if (!form) return;
    if (form.title.trim().length < 3 || form.content.trim().length < 3) return toast.error("Enter a title and a message.");
    if (form.target_audience === "batch" && !form.batch_id) return toast.error("Choose the batch.");
    setBusy(true);
    try {
      const me = await currentUserId();
      const { error } = await createClient().from("announcements").insert({ title: form.title.trim(), content: form.content.trim(), target_audience: form.target_audience, batch_id: form.target_audience === "batch" ? form.batch_id : null, priority: form.priority, expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null, created_by: me, is_active: true });
      if (error) throw error;
      toast.success("Notification posted. It pops up for everyone you chose.");
      setForm(null);
      void data.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not post the notification.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(a: Announcement) {
    const { error } = await createClient().from("announcements").update({ is_active: !a.is_active }).eq("id", a.id);
    if (error) return toast.error(error.message);
    void data.reload();
  }
  async function remove(a: Announcement) {
    if (!(await confirm({ title: `Delete "${a.title}"?`, message: "It will disappear from everyone's dashboard and bell.", confirmLabel: "Delete", danger: true }))) return;
    const { error } = await createClient().from("announcements").delete().eq("id", a.id);
    if (error) return toast.error(error.message);
    void data.reload();
  }

  return (
    <div>
      {dialog}
      <PageHeader title="Notifications" description="A posted notification pops up on each dashboard and stays under the bell until it is read." actions={<Btn onClick={() => setForm({ title: "", content: "", target_audience: "students", batch_id: "", priority: "medium", expires_at: "" })}><Plus className="h-4 w-4" /> New notification</Btn>} />
      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : data.loading || !data.data ? <Loading /> : !data.data.list.length ? <Empty title="No notifications yet" /> : (
        <ul className="space-y-3">
          {data.data.list.map((a) => (
            <li key={a.id} className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{a.title} {a.priority === "high" && <Badge tone="red">important</Badge>} {!a.is_active && <Badge>hidden</Badge>}</p>
                  <p className="text-xs text-ink-soft">{a.target_audience === "batch" ? `Batch: ${data.data!.batches.find((b) => b.id === a.batch_id)?.name ?? "–"}` : AUDIENCE[a.target_audience] ?? a.target_audience} · {formatDateTime(a.created_at)}{a.expires_at ? ` · until ${formatDateTime(a.expires_at)}` : ""}</p>
                </div>
                <div className="flex gap-1">
                  <Btn size="sm" variant="ghost" onClick={() => toggle(a)}>{a.is_active ? "Hide" : "Show"}</Btn>
                  <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(a)} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></Btn>
                </div>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-ink">{a.content}</p>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title="New notification" footer={<><Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn><Btn onClick={create} loading={busy}>Post</Btn></>}>
        {form && data.data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" className="sm:col-span-2"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} /></Field>
            <Field label="Message" className="sm:col-span-2"><textarea rows={4} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className={inputCls} /></Field>
            <Field label="Send to">
              <select value={form.target_audience} onChange={(e) => setForm({ ...form, target_audience: e.target.value })} className={inputCls}>
                {Object.entries(AUDIENCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            {form.target_audience === "batch" ? (
              <Field label="Batch">
                <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} className={inputCls}>
                  <option value="">Choose</option>
                  {data.data.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
            ) : (
              <Field label="Priority">
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={inputCls}>
                  <option value="medium">Normal</option>
                  <option value="high">Important</option>
                </select>
              </Field>
            )}
            <Field label="Show until (optional)" className="sm:col-span-2"><input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} className={inputCls} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
