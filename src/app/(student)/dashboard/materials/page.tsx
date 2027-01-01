"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bookmark, ChevronRight, Download, ExternalLink, Eye, GraduationCap, Home, Search } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { LIST_BY, OTHER_SUBJECT, canView, folderCount, rowName, sortRows, subjectsToShow, type MaterialFolder } from "@/lib/materials";
import { Btn, Empty, ErrorNote, Loading, inputCls } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { downloadLearningFile, fetchFolders, openLearningFile } from "@/components/academics/data";
import { loadStudentBase } from "../shared";
import { BookArt, FolderArt, SubjectMark } from "./art";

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
  created_at: string;
};
type Subject = { id: string; title: string; slug: string | null; image_url: string | null; icon: string; colour: string; class_levels: string[]; status: string };

const BASE = "/dashboard/materials";
const href = (subject?: string, folder?: string) => BASE + (subject ? `?subject=${encodeURIComponent(subject)}${folder ? `&folder=${folder}` : ""}` : "");
const size = (bytes: number) => (!bytes ? "" : bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
const pill = "inline-flex items-center justify-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-xs font-semibold text-ink ring-1 ring-slate-200 transition hover:bg-accent-soft hover:ring-accent/40";

async function load() {
  const base = await loadStudentBase();
  const s = createClient();
  const [materials, bookmarks, subjects, folders] = await Promise.all([
    s
      .from("study_materials")
      .select("id,title,description,subject_id,batch_id,chapter_title,material_category,storage_path,external_url,file_type,file_size_bytes,created_at")
      .order("created_at", { ascending: false })
      .then((r) => must(r) as Material[]),
    s.from("student_bookmarks").select("id,material_id").eq("student_id", base.me).eq("item_type", "material").then((r) => must(r) as { id: string; material_id: string | null }[]),
    s.from("subjects").select("id,title,slug,image_url,icon,colour,class_levels,status").order("sort_order").then((r) => must(r) as Subject[]),
    fetchFolders(),
  ]);
  const classes = Array.from(new Set(base.enrollments.map(base.classFor).filter((c): c is string => !!c)));
  const known = new Set(subjects.map((x) => x.id));
  const cards = [
    ...subjectsToShow(subjects, classes, new Set(materials.map((m) => m.subject_id))).map((x) => ({ slug: x.slug || x.id, title: x.title, image: x.image_url, icon: x.icon, colour: x.colour, files: materials.filter((m) => m.subject_id === x.id) })),
    { slug: OTHER_SUBJECT, title: "Other Resources", image: null, icon: "file", colour: "orange", files: materials.filter((m) => !m.subject_id || !known.has(m.subject_id)) },
  ];
  return { ...base, classes, cards, bookmarks, folders };
}

/** Subject, then folder, then the list of chapters. The address holds the place, so Back and shared links work. */
function Materials() {
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const { data, error, loading, reload, setData } = useData(load);

  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return loading ? <Loading /> : null;

  const subject = data.cards.find((c) => c.slug === params?.get("subject"));
  const folder = subject && data.folders.find((f) => f.id === params?.get("folder"));
  const classLabel = data.classes.length === 1 ? data.classes[0] : "My classes";

  async function toggleBookmark(m: Material) {
    if (!data) return;
    const s = createClient();
    const existing = data.bookmarks.find((b) => b.material_id === m.id);
    if (existing) {
      const { error: err } = await s.from("student_bookmarks").delete().eq("id", existing.id);
      if (err) return toast.error(err.message);
      setData({ ...data, bookmarks: data.bookmarks.filter((b) => b.id !== existing.id) });
      toast.success("Removed from bookmarks.");
    } else {
      const { data: row, error: err } = await s.from("student_bookmarks").insert({ student_id: data.me, item_type: "material", material_id: m.id }).select("id,material_id").single();
      if (err) return toast.error(err.message);
      setData({ ...data, bookmarks: [...data.bookmarks, row as { id: string; material_id: string }] });
      toast.success("Saved to bookmarks.");
    }
  }

  const list = { saved: new Set(data.bookmarks.map((b) => b.material_id)), onBookmark: toggleBookmark, batchName: data.batches.length > 1 ? data.batchName : undefined };

  if (subject && folder)
    return (
      <div>
        <Crumbs items={[[classLabel, href()], [subject.title, href(subject.slug)], [folder.name]]} />
        <header className="mb-5 flex items-center gap-4">
          <FolderArt icon={folder.icon} className="w-16 shrink-0 sm:w-20" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{folder.name}</h1>
            {folder.about && <p className="mt-0.5 text-sm text-ink-soft">{folder.about}</p>}
          </div>
          <BookArt className="hidden h-20 sm:block" />
        </header>
        <FileList files={sortRows(subject.files.filter((m) => m.material_category === folder.name), folder)} folder={folder} {...list} />
      </div>
    );

  if (subject)
    return (
      <div>
        <Crumbs items={[[classLabel, href()], [subject.title]]} />
        <header className="mb-6 flex items-center gap-4">
          <SubjectMark title={subject.title} image={subject.image} imageClass="h-16 w-20 sm:h-24 sm:w-32" icon={subject.icon} colour={subject.colour} className="h-16 w-16 text-xl sm:h-20 sm:w-20 sm:text-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">{subject.title}</h1>
            <p className="mt-0.5 text-ink-soft">Study resources</p>
          </div>
          <BookArt className="hidden h-24 sm:block" />
        </header>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
          {data.folders.map((f) => {
            const files = subject.files.filter((m) => m.material_category === f.name);
            return (
              <li key={f.id}>
                <Link href={href(subject.slug, f.id)} className={cn(card, "px-3 py-5", !files.length && "opacity-70")}>
                  <FolderArt icon={f.icon} className="w-20" />
                  <span className="font-semibold leading-tight text-ink">{f.name}</span>
                  <span className="text-xs text-ink-soft">{folderCount(files, f)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );

  const q = search.trim().toLowerCase();
  const found = q ? data.cards.flatMap((c) => c.files.filter((m) => `${m.title} ${m.chapter_title ?? ""} ${m.description ?? ""} ${c.title}`.toLowerCase().includes(q)).map((m) => ({ ...m, place: `${c.title} · ${m.material_category}` }))) : [];
  return (
    <div>
      <header className="mb-6 text-center">
        <h1 className="flex flex-wrap items-center justify-center gap-x-3 font-display text-2xl font-semibold text-ink sm:text-3xl">
          <GraduationCap className="h-8 w-8 text-accent" aria-hidden="true" />
          {data.classes.length === 1 ? `${data.classes[0]} – Study Material` : "Study Material"}
        </h1>
        <p className="mt-1 text-lg text-ink-soft">Select a subject</p>
        <label className="relative mx-auto mt-4 block max-w-md">
          <span className="sr-only">Search all files</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chapters and papers" className={cn(inputCls, "pl-10")} />
        </label>
      </header>
      {q ? (
        <FileList files={found} {...list} empty="Nothing matches your search" />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {data.cards.map((c) => (
            <li key={c.slug}>
              <Link href={href(c.slug)} className={cn(card, "px-3 py-6")}>
                <SubjectMark title={c.title} image={c.image} imageClass="aspect-[4/3] w-full max-w-32" icon={c.icon} colour={c.colour} className="h-14 w-14 text-lg" />
                <span className="font-semibold leading-tight text-ink">{c.title}</span>
                <span className="text-xs text-ink-soft">{c.files.length ? `${c.files.length} ${c.files.length === 1 ? "file" : "files"}` : "No files yet"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const card =
  "flex h-full flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-surface text-center shadow-sm transition hover:-translate-y-0.5 hover:border-gold hover:bg-gold-soft hover:shadow-md focus-visible:border-gold focus-visible:bg-gold-soft motion-reduce:transform-none";

function Crumbs({ items }: { items: [string, string?][] }) {
  return (
    <nav aria-label="You are here" className="mb-5">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
        <li><Link href="/dashboard" aria-label="Dashboard" className="block rounded p-1 hover:text-ink"><Home className="h-4 w-4" aria-hidden="true" /></Link></li>
        {items.map(([label, to], i) => (
          <li key={i} className="flex items-center gap-1.5">
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {to ? <Link href={to} className="py-1 hover:text-ink hover:underline">{label}</Link> : <span aria-current="page" className="py-1 font-semibold text-ink">{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function FileList({ files, folder, saved, onBookmark, batchName, empty }: { files: (Material & { place?: string })[]; folder?: MaterialFolder; saved: Set<string | null>; onBookmark: (m: Material) => void; batchName?: (id: string | null) => string; empty?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  async function run(m: Material, action: () => Promise<void>) {
    setBusy(m.id);
    try {
      await action();
      void createClient().rpc("increment_material_download", { p_material_id: m.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open the file.");
    } finally {
      setBusy(null);
    }
  }
  if (!files.length) return <Empty title={empty ?? "No files yet"} text={empty ? "Try another word." : "Your teacher has not added anything to this folder."} />;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm">
      <div className="hidden grid-cols-[3rem_1fr_4rem_17rem] gap-3 border-b border-slate-200 bg-accent-soft px-4 py-3 text-sm font-semibold text-ink md:grid" aria-hidden="true">
        <span>#</span>
        <span>{folder ? LIST_BY[folder.list_by].label : "Name"}</span>
        <span>File</span>
      </div>
      <ol className="divide-y divide-slate-100">
        {files.map((m, i) => {
          const name = rowName(m);
          const more = [m.place, m.title !== name ? m.title : null, m.description, batchName?.(m.batch_id), size(m.file_size_bytes)].filter(Boolean).join(" · ");
          const link = !m.storage_path && m.external_url;
          const isSaved = saved.has(m.id);
          return (
            <li key={m.id} className="grid grid-cols-[1.75rem_1fr_auto] items-center gap-x-3 gap-y-3 px-4 py-3 md:grid-cols-[3rem_1fr_4rem_17rem]">
              <span className="font-semibold text-ink">{i + 1}</span>
              <div className="min-w-0">
                <p className="break-words font-medium text-ink">{name}</p>
                {more && <p className="break-words text-xs text-ink-soft">{more}</p>}
              </div>
              <span className={cn("grid h-8 w-11 place-items-center rounded-md text-[10px] font-bold text-white", m.file_type === "pdf" ? "bg-[#c8281e]" : "bg-[#5b3418]")}>{(link ? "link" : m.file_type).slice(0, 4).toUpperCase()}</span>
              <div className="col-span-3 flex flex-wrap items-center gap-2 pl-10 md:col-span-1 md:flex-nowrap md:pl-0">
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer" className={pill} aria-label={`Open ${name}`} onClick={() => void createClient().rpc("increment_material_download", { p_material_id: m.id })}>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> View
                  </a>
                ) : m.storage_path ? (
                  <>
                    {canView(m.file_type) && (
                      <button type="button" className={pill} disabled={busy === m.id} aria-label={`View ${name}`} onClick={() => void run(m, () => openLearningFile(m.storage_path!))}>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" /> View
                      </button>
                    )}
                    <button type="button" className={pill} disabled={busy === m.id} aria-label={`Download ${name}`} onClick={() => void run(m, () => downloadLearningFile(m.storage_path!, `${name}.${m.file_type}`))}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download
                    </button>
                  </>
                ) : null}
                <Btn size="sm" variant="ghost" aria-label={isSaved ? `Remove ${name} from bookmarks` : `Save ${name} to bookmarks`} aria-pressed={isSaved} onClick={() => onBookmark(m)}>
                  <Bookmark className={cn("h-4 w-4", isSaved && "fill-current text-accent")} aria-hidden="true" />
                </Btn>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function StudentMaterials() {
  return (
    <Suspense fallback={<Loading />}>
      <Materials />
    </Suspense>
  );
}
