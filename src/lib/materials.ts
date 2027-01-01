/** The five folders every subject has in Notes & materials, in the order students see them. */
export const MATERIAL_FOLDERS = [
  { key: "textbook", name: "Textbook", about: "Chapter-wise textbook", by: "chapter", unit: ["chapter", "chapters"] },
  { key: "class-notes", name: "Class Notes", about: "Chapter-wise notes and slides", by: "chapter", unit: ["chapter", "chapters"] },
  { key: "study-material", name: "Study Material", about: "Formula sheets, practice papers and worksheets", by: "chapter", unit: ["chapter", "chapters"] },
  { key: "previous-papers", name: "Previous Exam Papers", about: "Question papers from earlier years", by: "year", unit: ["paper", "papers"] },
  { key: "model-papers", name: "Model Papers", about: "Practice sets for the exam", by: "set", unit: ["set", "sets"] },
] as const;
export type MaterialFolder = (typeof MATERIAL_FOLDERS)[number];
export const MATERIAL_CATEGORIES = MATERIAL_FOLDERS.map((f) => f.name);

/** What the first column and the upload form call one row of a folder. */
export const ROW_LABEL = { chapter: "Chapter name", year: "Year / Exam", set: "Set" } as const;

/** Files shared before the folders existed still find their place. */
export function folderOf(category: string | null | undefined): MaterialFolder {
  const byName = MATERIAL_FOLDERS.find((f) => f.name === category);
  return byName ?? MATERIAL_FOLDERS[!category || category === "Notes" || category === "Slides" ? 1 : 2];
}

type Named = { title: string; chapter_title: string | null; created_at: string };
export const rowName = (m: Named) => m.chapter_title?.trim() || m.title;

/** "Chapter 2" comes before "Chapter 10"; exam papers run from the newest year back. */
export function sortRows<T extends Named>(rows: T[], folder: MaterialFolder): T[] {
  const number = (m: T, re: RegExp) => Number(re.exec(rowName(m))?.[0] ?? NaN);
  const text = new Intl.Collator("en-IN", { numeric: true });
  const year = folder.by === "year";
  const key = (m: T) => {
    const n = number(m, year ? /(?:19|20)\d{2}/ : /\d+/);
    return Number.isNaN(n) ? Infinity : year ? -n : n;
  };
  return [...rows].sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    return x !== y ? (x < y ? -1 : 1) : text.compare(rowName(a), rowName(b)) || a.created_at.localeCompare(b.created_at);
  });
}

/** "14 chapters". Two files of one chapter count once. */
export function folderCount(rows: Named[], folder: MaterialFolder): string {
  const n = folder.by === "chapter" ? new Set(rows.map((m) => rowName(m).toLowerCase())).size : rows.length;
  return n ? `${n} ${folder.unit[n === 1 ? 0 : 1]}` : "No files yet";
}

/** Files a browser shows itself. Others, such as Word, can only be downloaded. */
export const canView = (fileType: string) => /^(pdf|png|jpe?g|webp|txt)$/i.test(fileType);

export const OTHER_SUBJECT = "other";
type SubjectRow = { id: string; class_levels: string[]; status: string };

/** Subjects of the student's classes, plus any other that already has files for them. */
export function subjectsToShow<T extends SubjectRow>(subjects: T[], classes: string[], used: Set<string | null>): T[] {
  return subjects.filter((s) => used.has(s.id) || (s.status === "published" && (!classes.length || !s.class_levels.length || s.class_levels.some((c) => classes.includes(c)))));
}
