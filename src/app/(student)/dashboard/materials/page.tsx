"use client";

import { useState } from "react";
import { Bookmark, Download, ExternalLink, FileText, Search } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Badge, Btn, Empty, ErrorNote, Loading, PageHeader, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { MATERIAL_CATEGORIES } from "@/components/academics/data";
import { openFile } from "@/components/academics/assignments-manager";
import { loadStudentBase } from "../shared";

type Material = {
  id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  batch_id: string | null;
  chapter_title: string | null;
  material_category: string | null;
  storage_path: string | null;
  external_url: string | null;
  file_type: string;
  file_size_bytes: number;
  download_count: number;
  created_at: string;
};

function fmtSize(bytes: number) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1)} MB`;
}

export default function StudentMaterials() {
  const [catFilter, setCatFilter] = useState("All");
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [search, setSearch] = useState("");

  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const s = createClient();
    const [materials, bookmarks] = await Promise.all([
      s
        .from("study_materials")
        .select("id,title,description,subject_id,batch_id,chapter_title,material_category,storage_path,external_url,file_type,file_size_bytes,download_count,created_at")
        .order("created_at", { ascending: false })
        .then((r) => must(r) as Material[]),
      s
        .from("student_bookmarks")
        .select("id,material_id")
        .eq("student_id", base.me)
        .eq("item_type", "material")
        .then((r) => must(r) as { id: string; material_id: string | null }[]),
    ]);
    return { ...base, materials, bookmarks };
  });

  async function handleOpen(m: Material) {
    void createClient().rpc("increment_material_download", { p_material_id: m.id });
    if (m.storage_path) {
      await openFile(m.storage_path);
    } else if (m.external_url) {
      window.open(m.external_url, "_blank", "noopener,noreferrer");
    }
  }

  async function toggleBookmark(m: Material) {
    if (!data) return;
    const s = createClient();
    const existing = data.bookmarks.find((b) => b.material_id === m.id);
    if (existing) {
      const { error: err } = await s.from("student_bookmarks").delete().eq("id", existing.id);
      if (err) return toast.error(err.message);
      toast.success("Removed from bookmarks.");
    } else {
      const { error: err } = await s.from("student_bookmarks").insert({
        student_id: data.me,
        item_type: "material",
        material_id: m.id,
      });
      if (err) return toast.error(err.message);
      toast.success("Note saved to bookmarks.");
    }
    void reload();
  }

  const subjectIds = Array.from(new Set((data?.materials ?? []).map((m) => m.subject_id).filter(Boolean) as string[]));
  const filtered = (data?.materials ?? []).filter((m) => {
    const cat = m.material_category || "Notes";
    if (catFilter !== "All" && cat !== catFilter) return false;
    if (subjectFilter !== "All" && m.subject_id !== subjectFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        (m.chapter_title ?? "").toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Notes & study materials" description="Download handwritten notes, formula sheets, DPPs, worksheets, and links shared by your teachers." />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {["All", ...MATERIAL_CATEGORIES].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                catFilter === c ? "bg-[#6d4ef0] text-white" : "bg-white text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes, chapters..." className={inputCls + " pl-9"} />
        </div>
      </div>

      {subjectIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubjectFilter("All")}
            className={`rounded-xl px-3 py-1 text-xs font-semibold ${subjectFilter === "All" ? "bg-slate-900 text-white" : "bg-slate-100 text-ink-soft"}`}
          >
            All subjects
          </button>
          {subjectIds.map((sid) => (
            <button
              key={sid}
              type="button"
              onClick={() => setSubjectFilter(sid)}
              className={`rounded-xl px-3 py-1 text-xs font-semibold ${subjectFilter === sid ? "bg-slate-900 text-white" : "bg-slate-100 text-ink-soft"}`}
            >
              {data?.subjectName(sid) ?? "Subject"}
            </button>
          ))}
        </div>
      )}

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No matching study materials" text="Notes and worksheets shared for your batches will appear here." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {filtered.map((m) => {
            const bookmarked = data.bookmarks.some((b) => b.material_id === m.id);
            return (
              <li key={m.id} className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f1edff] text-[#6d4ef0]">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="purple">{m.material_category || "Notes"}</Badge>
                    <Badge>{m.file_type.toUpperCase()}</Badge>
                    {m.chapter_title && <span className="text-xs font-medium text-ink-soft">{m.chapter_title}</span>}
                  </div>
                  <p className="mt-1 font-semibold text-ink">{m.title}</p>
                  <p className="text-xs text-ink-soft">
                    {[data.subjectName(m.subject_id), fmtSize(m.file_size_bytes), formatDate(m.created_at)].filter(Boolean).join(" · ")}
                  </p>
                  {m.description && <p className="mt-1 text-sm text-ink-soft">{m.description}</p>}
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  {(m.storage_path || m.external_url) && (
                    <Btn size="sm" variant="primary" onClick={() => handleOpen(m)}>
                      {m.storage_path ? <Download className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
                      {m.storage_path ? "Open" : "Link"}
                    </Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={() => toggleBookmark(m)}>
                    <Bookmark className={`h-3.5 w-3.5 ${bookmarked ? "fill-current text-[#6d4ef0]" : ""}`} />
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
