"use client";

import { useState } from "react";
import { MessageSquare, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Field, Loading, Modal, PageHeader, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { useNoticeReload } from "@/components/portal/notification-center";
import { fetchSubjectsOptions } from "@/components/academics/data";
import { loadStudentBase } from "../shared";

type ReplyRow = {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  is_faculty_reply: boolean;
  created_at: string;
};

type PostRow = {
  id: string;
  author_id: string;
  batch_id: string | null;
  subject_id: string | null;
  title: string;
  content: string;
  is_pinned: boolean;
  is_resolved: boolean;
  created_at: string;
};

export default function StudentCommunityPage() {
  const [form, setForm] = useState<{ title: string; subject_id: string; batch_id: string; content: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [posts, replies, subjects] = await Promise.all([
      s.from("community_posts").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(100).then((r) => must(r) as PostRow[]),
      s.from("community_replies").select("*").order("created_at", { ascending: true }).then((r) => must(r) as ReplyRow[]),
      fetchSubjectsOptions(),
    ]);
    return { ...base, posts, replies, subjects };
  });

  useNoticeReload(["doubt"], reload, !!form || Object.values(replyDrafts).some(Boolean));

  async function createPost() {
    if (!form || !data) return;
    if (form.title.trim().length < 4 || form.content.trim().length < 5) {
      return toast.error("Enter a clear question title and details.");
    }
    setSaving(true);
    try {
      const batch = data.batches.find((b) => b.id === form.batch_id) ?? data.batches[0];
      const { error: err } = await createClient().from("community_posts").insert({
        author_id: data.me,
        batch_id: batch?.id ?? null,
        course_id: batch?.course_id ?? data.enrollments[0]?.course_id ?? null,
        subject_id: form.subject_id || null,
        title: form.title.trim(),
        content: form.content.trim(),
        post_type: "doubt",
      });
      if (err) throw err;
      toast.success("Doubt posted. Your teacher has been notified.");
      setForm(null);
      void reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not post doubt.");
    } finally {
      setSaving(false);
    }
  }

  async function sendReply(postId: string) {
    if (!data) return;
    const text = (replyDrafts[postId] ?? "").trim();
    if (text.length < 2) return toast.error("Write a reply first.");
    setSendingId(postId);
    try {
      const { error: err } = await createClient().from("community_replies").insert({
        post_id: postId,
        author_id: data.me,
        content: text,
        is_faculty_reply: false,
      });
      if (err) throw err;
      setReplyDrafts((p) => ({ ...p, [postId]: "" }));
      void reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not post reply.");
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doubts & Q&A"
        description="Ask subject questions and read verified explanations from your teachers."
        actions={
          <Btn
            onClick={() =>
              setForm({
                title: "",
                subject_id: "",
                batch_id: data?.batches[0]?.id ?? "",
                content: "",
              })
            }
          >
            <Plus className="h-4 w-4" /> Ask a doubt
          </Btn>
        }
      />

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !data.posts.length ? (
        <Empty title="No doubts posted yet" text="Have a question from today's lecture or homework? Ask your teacher here." icon={<MessageSquare className="h-6 w-6" />} />
      ) : (
        <ul className="space-y-4">
          {data.posts.map((p) => {
            const replies = data.replies.filter((r) => r.post_id === p.id);
            const sub = data.subjects.find((s) => s.value === p.subject_id)?.label;
            return (
              <li key={p.id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={p.is_resolved ? "green" : "yellow"}>{p.is_resolved ? "Answered" : "Open"}</Badge>
                  {p.is_pinned && <Badge tone="purple">Pinned</Badge>}
                  {sub && <Badge tone="blue">{sub}</Badge>}
                  <span className="text-xs text-ink-soft">{formatDateTime(p.created_at)}</span>
                </div>
                <h2 className="mt-2 font-display text-base font-semibold text-ink">{p.title}</h2>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{p.content}</p>

                {replies.length > 0 && (
                  <ul className="mt-4 space-y-2 border-l-2 border-slate-100 pl-4">
                    {replies.map((r) => (
                      <li key={r.id} className={`rounded-xl p-3 text-sm ${r.is_faculty_reply ? "bg-accent-soft/80" : "bg-slate-50"}`}>
                        <p className="text-xs font-semibold text-ink">
                          {r.is_faculty_reply ? data.staffName(r.author_id) ?? "Teacher" : r.author_id === data.me ? "You" : "Student"}{" "}
                          {r.is_faculty_reply && <Badge tone="blue">Teacher</Badge>} ·{" "}
                          <span className="font-normal text-ink-soft">{formatDateTime(r.created_at)}</span>
                        </p>
                        <p className="mt-1 whitespace-pre-line text-ink">{r.content}</p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 flex gap-2">
                  <input
                    value={replyDrafts[p.id] ?? ""}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="Add a follow-up comment..."
                    className={inputCls}
                  />
                  <Btn size="sm" variant="secondary" onClick={() => sendReply(p.id)} loading={sendingId === p.id}>
                    <Send className="h-3.5 w-3.5" /> Reply
                  </Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title="Ask a doubt"
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>Cancel</Btn>
            <Btn onClick={createPost} loading={saving}>Post doubt</Btn>
          </>
        }
      >
        {form && data && (
          <div className="space-y-4">
            <Field label="Question title">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. How to solve quadratic discriminant problems?" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Subject">
                <select value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })} className={inputCls}>
                  <option value="">General</option>
                  {data.subjects.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              {data.batches.length > 0 && (
                <Field label="Batch">
                  <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} className={inputCls}>
                    {data.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
              )}
            </div>
            <Field label="Question details">
              <textarea rows={4} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className={inputCls} placeholder="Describe the problem or concept you need help with..." />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
