"use client";

import { useState } from "react";
import { Bookmark, Download, ExternalLink, FileText, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, Modal, PageHeader } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { openFile } from "@/components/academics/assignments-manager";
import { VideoPlayer } from "@/components/academics/video-player";
import { loadStudentBase } from "../shared";

type BookmarkRow = {
  id: string;
  item_type: "lesson" | "material";
  created_at: string;
  lessons: {
    id: string;
    title: string;
    chapter_title: string | null;
    duration_minutes: number;
    video_url: string | null;
    storage_path: string | null;
  } | null;
  study_materials: {
    id: string;
    title: string;
    chapter_title: string | null;
    material_category: string | null;
    storage_path: string | null;
    external_url: string | null;
    file_type: string;
  } | null;
};

export default function StudentBookmarksPage() {
  const [filter, setFilter] = useState<"all" | "lesson" | "material">("all");
  const [playing, setPlaying] = useState<BookmarkRow["lessons"] | null>(null);

  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const rows = must(
      await createClient()
        .from("student_bookmarks")
        .select("id,item_type,created_at,lessons(id,title,chapter_title,duration_minutes,video_url,storage_path),study_materials(id,title,chapter_title,material_category,storage_path,external_url,file_type)")
        .eq("student_id", base.me)
        .order("created_at", { ascending: false })
    ) as unknown as BookmarkRow[];
    return rows;
  });

  async function remove(id: string) {
    const { error: err } = await createClient().from("student_bookmarks").delete().eq("id", id);
    if (err) return toast.error(err.message);
    toast.success("Bookmark removed.");
    void reload();
  }

  const filtered = (data ?? []).filter((b) => (filter === "all" ? true : b.item_type === filter));

  return (
    <div className="space-y-6">
      <PageHeader title="Bookmarks" description="Your saved recorded lectures and study notes for quick revision." />

      <div className="flex gap-2">
        {(["all", "lesson", "material"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              filter === f ? "bg-plum-fill text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f === "all" ? "All" : f === "lesson" ? "Recorded lectures" : "Notes & materials"}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No bookmarks yet" text="Bookmark any recorded lecture or note to find it quickly during revision." icon={<Bookmark className="h-6 w-6" />} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((b) => (
            <li key={b.id} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              {b.item_type === "lesson" && b.lessons ? (
                <>
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                      <Play className="h-5 w-5" />
                    </span>
                    <div>
                      <Badge tone="blue">Recorded lecture</Badge>
                      <p className="mt-1 font-semibold text-ink">{b.lessons.title}</p>
                      <p className="text-xs text-ink-soft">
                        {[b.lessons.chapter_title, `${b.lessons.duration_minutes} mins`, `Saved ${formatDate(b.created_at)}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Btn size="sm" onClick={() => setPlaying(b.lessons)}>Watch</Btn>
                    <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(b.id)} aria-label="Remove">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Btn>
                  </div>
                </>
              ) : b.study_materials ? (
                <>
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-soft text-plum">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div>
                      <Badge tone="purple">{b.study_materials.material_category || "Class Notes"}</Badge>
                      <p className="mt-1 font-semibold text-ink">{b.study_materials.title}</p>
                      <p className="text-xs text-ink-soft">
                        {[b.study_materials.chapter_title, b.study_materials.file_type.toUpperCase(), `Saved ${formatDate(b.created_at)}`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {b.study_materials.storage_path ? (
                      <Btn size="sm" variant="secondary" onClick={() => openFile(b.study_materials!.storage_path!)}>
                        <Download className="h-3.5 w-3.5" /> Open
                      </Btn>
                    ) : b.study_materials.external_url ? (
                      <a href={b.study_materials.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold ring-1 ring-slate-200">
                        <ExternalLink className="h-3.5 w-3.5" /> Open
                      </a>
                    ) : null}
                    <Btn size="sm" variant="ghost" className="text-red-600" onClick={() => remove(b.id)} aria-label="Remove">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Btn>
                  </div>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!playing} onClose={() => setPlaying(null)} title={playing?.title ?? "Lecture"} wide>
        {playing && <VideoPlayer storagePath={playing.storage_path} videoUrl={playing.video_url} title={playing.title} />}
      </Modal>
    </div>
  );
}
