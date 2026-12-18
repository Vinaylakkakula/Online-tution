"use client";

import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, PageHeader, Panel } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { currentUserId } from "@/components/academics/data";

type Announcement = { id: string; title: string; content: string; priority: string; created_at: string };
type Note = { id: string; title: string; message: string; is_read: boolean; created_at: string; action_url: string | null };

export default function StudentNotifications() {
  const { data, error, loading, reload } = useData(async () => {
    const me = await currentUserId();
    const s = createClient();
    const [announcements, notes] = await Promise.all([
      s.from("announcements").select("id,title,content,priority,created_at").order("created_at", { ascending: false }).limit(50).then((r) => must(r) as Announcement[]),
      s.from("notifications").select("id,title,message,is_read,created_at,action_url").eq("user_id", me).order("created_at", { ascending: false }).limit(50).then((r) => must(r) as Note[]),
    ]);
    return { announcements, notes };
  });
  async function markRead(n: Note) {
    const { error: e } = await createClient().from("notifications").update({ is_read: true }).eq("id", n.id);
    if (e) return toast.error(e.message);
    void reload();
  }
  return (
    <div>
      <PageHeader title="Notifications" />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : !data.announcements.length && !data.notes.length ? <Empty title="No notifications" /> : (
        <div className="space-y-6">
          {data.notes.length > 0 && (
            <Panel title="For you">
              <ul className="divide-y divide-slate-100">
                {data.notes.map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-3 py-3">
                    <div><p className="text-sm font-semibold">{n.title} {!n.is_read && <Badge tone="blue">new</Badge>}</p><p className="text-sm text-ink-soft">{n.message}</p><p className="text-xs text-ink-soft">{formatDateTime(n.created_at)}</p></div>
                    {!n.is_read && <Btn size="sm" variant="ghost" onClick={() => markRead(n)}>Mark read</Btn>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="Announcements">
            {data.announcements.length ? (
              <ul className="divide-y divide-slate-100">
                {data.announcements.map((a) => (
                  <li key={a.id} className="py-3"><p className="text-sm font-semibold">{a.title} {a.priority === "high" && <Badge tone="red">important</Badge>}</p><p className="whitespace-pre-line text-sm text-ink-soft">{a.content}</p><p className="text-xs text-ink-soft">{formatDateTime(a.created_at)}</p></li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-soft">No announcements.</p>}
          </Panel>
        </div>
      )}
    </div>
  );
}
