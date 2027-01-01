/** A folder of Notes & materials. Administrators manage them; every subject has the same ones. */
export type MaterialFolder = { id: string; name: string; about: string | null; list_by: "chapter" | "year" | "set"; icon: string; sort_order: number };

/** What one row of a folder is called on the student's list and in the upload form. */
export const LIST_BY = {
  chapter: { choice: "Chapters (1, 2, 3...)", label: "Chapter name", example: "e.g. Chapter 1 - Real Numbers", unit: ["chapter", "chapters"] },
  year: { choice: "Exam papers by year (newest first)", label: "Year / Exam", example: "e.g. 2025 - Annual Exam", unit: ["paper", "papers"] },
  set: { choice: "Sets or other files", label: "Name", example: "e.g. Set 1", unit: ["file", "files"] },
} as const;

/** Pictures to choose from, by the names in components/site/icons.tsx. */
export const FOLDER_ICONS = ["book", "pen", "file", "check", "award", "calculator", "lightbulb", "target", "star", "graduation", "flask", "globe", "brain", "video"];

type Named = { title: string; chapter_title: string | null; created_at: string };
export const rowName = (m: Named) => m.chapter_title?.trim() || m.title;

/** "Chapter 2" comes before "Chapter 10"; exam papers run from the newest year back. */
export function sortRows<T extends Named>(rows: T[], folder: MaterialFolder): T[] {
  const number = (m: T, re: RegExp) => Number(re.exec(rowName(m))?.[0] ?? NaN);
  const text = new Intl.Collator("en-IN", { numeric: true });
  const year = folder.list_by === "year";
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
  const n = folder.list_by === "chapter" ? new Set(rows.map((m) => rowName(m).toLowerCase())).size : rows.length;
  return n ? `${n} ${LIST_BY[folder.list_by].unit[n === 1 ? 0 : 1]}` : "No files yet";
}

/** Files a browser shows itself. Others, such as Word, can only be downloaded. */
export const canView = (fileType: string) => /^(pdf|png|jpe?g|webp|txt)$/i.test(fileType);

export const OTHER_SUBJECT = "other";
type SubjectRow = { id: string; class_levels: string[]; status: string };

/** Subjects of the student's classes, plus any other that already has files for them. */
export function subjectsToShow<T extends SubjectRow>(subjects: T[], classes: string[], used: Set<string | null>): T[] {
  return subjects.filter((s) => used.has(s.id) || (s.status === "published" && (!classes.length || !s.class_levels.length || s.class_levels.some((c) => classes.includes(c)))));
}
