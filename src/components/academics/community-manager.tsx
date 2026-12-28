"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquare, Pin, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { useNoticeReload } from "@/components/portal/notification-center";
import { currentUserId, fetchBatches, fetchSubjectsOptions } from "./data";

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

export function CommunityManager() {
  const [filter, setFilter] = useState<"all" | "open" | "resolved">("all");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  const data = useData(async () => {
    const s = createClient();
    const [posts, replies, batches, subjects] = await Promise.all([
      s.from("community_posts").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(150).then((r) => must(r) as PostRow[]),
      s.from("community_replies").select("*").order("created_at", { ascending: true }).then((r) => must(r) as ReplyRow[]),
      fetchBatches(),
      fetchSubjectsOptions(),
    ]);
    const authorIds = Array.from(new Set([...posts.map((p) => p.author_id), ...replies.map((r) => r.author_id)]));
    const authors = authorIds.length
      ? (must(await s.from("profiles").select("id,full_name,role").in("id", authorIds)) as { id: string; full_name: string; role: string }[])
      : [];
    return { posts, replies, batches, subjects, authors };
  });

  useNoticeReload(["doubt"], data.reload, Object.values(replyDrafts).some(Boolean));

  async function sendReply(postId: string) {
    const text = (replyDrafts[postId] ?? "").trim();
    if (text.length < 2) return toast.error("Write a reply first.");
    setSendingId(postId);
    try {
      const me = await currentUserId();
      const s = createClient();
      const { error } = await s.from("community_replies").insert({
        post_id: postId,
        author_id: me,
        content: text,
        is_faculty_reply: true,
      });
      if (error) throw error;
      await s.from("community_posts").update({ is_resolved: true }).eq("id", postId);
      toast.success("Reply posted and doubt marked resolved.");
      setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
      void data.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send reply.");
    } finally {
      setSendingId(null);
    }
  }

  async function toggleFlag(post: PostRow, field: "is_resolved" | "is_pinned") {
    const { error } = await createClient().from("community_posts").update({ [field]: !post[field] }).eq("id", post.id);
    if (error) return toast.error(error.message);
    void data.reload();
  }

  async function deletePost(postId: string) {
    const { error } = await createClient().from("community_posts").delete().eq("id", postId);
    if (error) return toast.error(error.message);
    toast.success("Post removed.");
    void data.reload();
  }

  const authorName = (id: string) => data.data?.authors.find((a) => a.id === id)?.full_name ?? "Member";
  const batchName = (id: string | null) => data.data?.batches.find((b) => b.id === id)?.name;
  const subjectName = (id: string | null) => data.data?.subjects.find((s) => s.value === id)?.label;

  const filtered = (data.data?.posts ?? []).filter((p) => (filter === "open" ? !p.is_resolved : filter === "resolved" ? p.is_resolved : true));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(["all", "open", "resolved"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
              filter === f ? "bg-brand text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f === "open" ? "Needs answer" : f}
          </button>
        ))}
      </div>

      {data.error ? (
        <ErrorNote message={data.error} onRetry={data.reload} />
      ) : data.loading || !data.data ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No student doubts yet" text="Questions posted by students in their Doubts & Q&A tab appear here." icon={<MessageSquare className="h-6 w-6" />} />
      ) : (
        <ul className="space-y-4">
          {filtered.map((p) => {
            const replies = data.data!.replies.filter((r) => r.post_id === p.id);
            return (
              <li key={p.id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={p.is_resolved ? "green" : "yellow"}>{p.is_resolved ? "Resolved" : "Open doubt"}</Badge>
                      {p.is_pinned && <Badge tone="purple">Pinned</Badge>}
                      {subjectName(p.subject_id) && <Badge tone="blue">{subjectName(p.subject_id)}</Badge>}
                      {batchName(p.batch_id) && <span className="text-xs text-ink-soft">{batchName(p.batch_id)}</span>}
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-semibold text-ink">{p.title}</h3>
                    <p className="text-xs text-ink-soft">
                      Asked by {authorName(p.author_id)} · {formatDateTime(p.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Btn size="sm" variant="ghost" onClick={() => toggleFlag(p, "is_pinned")}>
                      <Pin className="h-3.5 w-3.5" /> {p.is_pinned ? "Unpin" : "Pin"}
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => toggleFlag(p, "is_resolved")}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> {p.is_resolved ? "Reopen" : "Resolve"}
                    </Btn>
                    <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => deletePost(p.id)} aria-label="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Btn>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm text-ink">{p.content}</p>

                {replies.length > 0 && (
                  <ul className="mt-4 space-y-2 border-l-2 border-slate-100 pl-4">
                    {replies.map((r) => (
                      <li key={r.id} className={`rounded-xl p-3 text-sm ${r.is_faculty_reply ? "bg-accent-soft/70" : "bg-slate-50"}`}>
                        <p className="text-xs font-semibold text-ink">
                          {authorName(r.author_id)} {r.is_faculty_reply && <Badge tone="blue">Teacher / Staff</Badge>} ·{" "}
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
                    placeholder="Write an answer for this student..."
                    className={inputCls}
                  />
                  <Btn onClick={() => sendReply(p.id)} loading={sendingId === p.id}>
                    <Send className="h-4 w-4" /> Reply
                  </Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
