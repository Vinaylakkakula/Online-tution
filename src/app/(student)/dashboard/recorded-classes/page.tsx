"use client";

import { useMemo, useRef, useState } from "react";
import { Bookmark, CheckCircle2, Clock, Play, Search, Video } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, PageHeader, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { ProtectedPlayer } from "@/components/academics/protected-player";
import { VideoPlayer } from "@/components/academics/video-player";
import { loadStudentBase } from "../shared";

type Lesson = {
  id: string;
  course_id: string | null;
  batch_id: string | null;
  subject_id: string | null;
  chapter_title: string | null;
  teacher_id: string | null;
  title: string;
  description: string | null;
  video_url: string | null;
  storage_path: string | null;
  video_asset_id: string | null;
  duration_minutes: number;
  is_free_preview: boolean;
  created_at: string;
};

type WatchRow = {
  lesson_id: string;
  last_position_seconds: number;
  is_completed: boolean;
};

export default function StudentRecordedClassesPage() {
  const [selectedId, setSelectedId] = useState<string>("");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const lastSavedSecRef = useRef<Record<string, number>>({});

  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [lessons, watchHistory, bookmarks] = await Promise.all([
      s
        .from("lessons")
        .select("id,course_id,batch_id,subject_id,chapter_title,teacher_id,title,description,video_url,storage_path,video_asset_id,duration_minutes,is_free_preview,created_at")
        .eq("is_published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .then((r) => must(r) as Lesson[]),
      s
        .from("video_watch_history")
        .select("lesson_id,last_position_seconds,is_completed")
        .eq("student_id", base.me)
        .then((r) => must(r) as WatchRow[]),
      s
        .from("student_bookmarks")
        .select("id,lesson_id")
        .eq("student_id", base.me)
        .eq("item_type", "lesson")
        .then((r) => must(r) as { id: string; lesson_id: string | null }[]),
    ]);
    return { ...base, lessons, watchHistory, bookmarks };
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.lessons.filter((l) => {
      if (subjectFilter !== "all" && l.subject_id !== subjectFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return l.title.toLowerCase().includes(q) || (l.chapter_title ?? "").toLowerCase().includes(q);
      }
      return true;
    });
  }, [data, subjectFilter, search]);

  const active = filtered.find((l) => l.id === selectedId) ?? filtered[0] ?? data?.lessons[0] ?? null;
  const watchFor = (id: string) => data?.watchHistory.find((w) => w.lesson_id === id);
  const isBookmarked = (id: string) => Boolean(data?.bookmarks.some((b) => b.lesson_id === id));

  async function saveProgress(lessonId: string, seconds: number, completed?: boolean) {
    if (!data) return;
    const prev = lastSavedSecRef.current[lessonId] ?? 0;
    if (completed === undefined && Math.abs(seconds - prev) < 15) return;
    lastSavedSecRef.current[lessonId] = seconds;
    await createClient()
      .from("video_watch_history")
      .upsert(
        {
          student_id: data.me,
          lesson_id: lessonId,
          last_position_seconds: seconds,
          is_completed: completed ?? watchFor(lessonId)?.is_completed ?? false,
          last_watched_at: new Date().toISOString(),
        },
        { onConflict: "student_id,lesson_id" }
      );
  }

  async function toggleCompleted(lesson: Lesson) {
    if (!data) return;
    const next = !watchFor(lesson.id)?.is_completed;
    const { error: err } = await createClient()
      .from("video_watch_history")
      .upsert(
        {
          student_id: data.me,
          lesson_id: lesson.id,
          last_position_seconds: watchFor(lesson.id)?.last_position_seconds ?? 0,
          is_completed: next,
          last_watched_at: new Date().toISOString(),
        },
        { onConflict: "student_id,lesson_id" }
      );
    if (err) return toast.error(err.message);
    toast.success(next ? "Marked as completed!" : "Marked as in progress.");
    void reload();
  }

  async function toggleBookmark(lesson: Lesson) {
    if (!data) return;
    const s = createClient();
    const existing = data.bookmarks.find((b) => b.lesson_id === lesson.id);
    if (existing) {
      const { error: err } = await s.from("student_bookmarks").delete().eq("id", existing.id);
      if (err) return toast.error(err.message);
      toast.success("Removed from bookmarks.");
    } else {
      const { error: err } = await s.from("student_bookmarks").insert({
        student_id: data.me,
        item_type: "lesson",
        lesson_id: lesson.id,
      });
      if (err) return toast.error(err.message);
      toast.success("Saved to your bookmarks.");
    }
    void reload();
  }

  const subjectIds = Array.from(new Set((data?.lessons ?? []).map((l) => l.subject_id).filter(Boolean) as string[]));
  const completedCount = (data?.lessons ?? []).filter((l) => watchFor(l.id)?.is_completed).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recorded lectures"
        description="Watch chapter-wise recorded classes anytime, track completion, and save bookmarks."
        actions={
          data?.lessons.length ? (
            <Badge tone="purple">
              {completedCount} / {data.lessons.length} completed
            </Badge>
          ) : undefined
        }
      />

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !data.lessons.length ? (
        <Empty
          title="No recorded lectures yet"
          text="When your teachers upload or link recorded lectures for your batch, they will appear here."
          icon={<Video className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {active && (
              <>
                {active.video_asset_id ? (
                  <ProtectedPlayer
                    key={active.id}
                    lessonId={active.id}
                    title={active.title}
                    initialSeconds={watchFor(active.id)?.last_position_seconds ?? 0}
                    onProgress={(sec) => void saveProgress(active.id, sec)}
                    onComplete={() => {
                      void saveProgress(active.id, 0, true).then(() => reload());
                    }}
                  />
                ) : (
                  <VideoPlayer
                    storagePath={active.storage_path}
                    videoUrl={active.video_url}
                    title={active.title}
                    initialSeconds={watchFor(active.id)?.last_position_seconds ?? 0}
                    onProgress={(sec) => void saveProgress(active.id, sec)}
                    onComplete={() => {
                      void saveProgress(active.id, 0, true).then(() => reload());
                    }}
                  />
                )}
                <div className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {data.subjectName(active.subject_id) && <Badge tone="blue">{data.subjectName(active.subject_id)}</Badge>}
                        {active.chapter_title && <Badge>{active.chapter_title}</Badge>}
                        {active.is_free_preview && <Badge tone="yellow">Free preview</Badge>}
                      </div>
                      <h2 className="mt-2 font-display text-xl font-semibold text-ink">{active.title}</h2>
                      <p className="mt-1 text-xs text-ink-soft">
                        {[data.staffName(active.teacher_id), `${active.duration_minutes} mins`, formatDate(active.created_at)].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Btn size="sm" variant={isBookmarked(active.id) ? "primary" : "secondary"} onClick={() => toggleBookmark(active)}>
                        <Bookmark className="h-3.5 w-3.5" /> {isBookmarked(active.id) ? "Bookmarked" : "Bookmark"}
                      </Btn>
                      <Btn size="sm" variant={watchFor(active.id)?.is_completed ? "success" : "secondary"} onClick={() => toggleCompleted(active)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> {watchFor(active.id)?.is_completed ? "Completed" : "Mark complete"}
                      </Btn>
                    </div>
                  </div>
                  {active.description && <p className="mt-3 whitespace-pre-line text-sm text-ink-soft">{active.description}</p>}
                </div>
              </>
            )}
          </div>

          <aside className="space-y-3 lg:col-span-4">
            <div className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search lectures..." className={inputCls + " pl-9"} />
              </div>
              {subjectIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSubjectFilter("all")}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${subjectFilter === "all" ? "bg-plum-fill text-white" : "bg-slate-100 text-ink-soft"}`}
                  >
                    All
                  </button>
                  {subjectIds.map((sid) => (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => setSubjectFilter(sid)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${subjectFilter === sid ? "bg-plum-fill text-white" : "bg-slate-100 text-ink-soft"}`}
                    >
                      {data.subjectName(sid) ?? "Subject"}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
              {filtered.map((l, idx) => {
                const isSelected = active?.id === l.id;
                const done = watchFor(l.id)?.is_completed;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedId(l.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      isSelected ? "border-plum bg-plum-soft shadow-sm" : "border-slate-100 bg-surface hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-bold ${
                          done ? "bg-emerald-100 text-emerald-700" : isSelected ? "bg-plum-fill text-white" : "bg-slate-100 text-ink-soft"
                        }`}
                      >
                        {done ? <CheckCircle2 className="h-4 w-4" /> : isSelected ? <Play className="h-4 w-4" /> : idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold text-ink">{l.title}</p>
                        <p className="mt-1 flex items-center gap-2 text-xs text-ink-soft">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {l.duration_minutes}m
                          </span>
                          {l.chapter_title && <span className="truncate">· {l.chapter_title}</span>}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
