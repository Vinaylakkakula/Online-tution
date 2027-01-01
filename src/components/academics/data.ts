"use client";

import { DOCUMENT_IMAGE_SIDE, shrinkImage } from "@/lib/media/shrink-image";
import { createClient } from "@/lib/supabase/client";
import { must } from "@/components/portal/use-data";
import type { MaterialFolder } from "@/lib/materials";

export type Batch = {
  id: string;
  name: string;
  course_id: string;
  teacher_id: string | null;
  subject_id: string | null;
  class_level: string | null;
  start_date: string;
  end_date: string | null;
  max_students: number;
  is_active: boolean;
  description: string | null;
  courses?: { title: string; target_class?: string[] } | null;
};
export type Person = { id: string; full_name: string; email: string | null; class_level?: string | null };
export type Option = { value: string; label: string };

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Batches visible to the signed-in user (admins: all, teachers: their own, students: their own). */
export async function fetchBatches(activeOnly = false): Promise<Batch[]> {
  let q = createClient().from("batches").select("*, courses(title,target_class)").order("name");
  if (activeOnly) q = q.eq("is_active", true);
  return must(await q) as Batch[];
}

/** Students currently enrolled in a batch. */
export async function fetchBatchStudents(batchId: string): Promise<Person[]> {
  const supabase = createClient();
  const rows = must(await supabase.from("course_enrollments").select("student_id").eq("batch_id", batchId).eq("is_active", true)) as { student_id: string }[];
  if (!rows.length) return [];
  const people = must(await supabase.from("profiles").select("id,full_name,email,class_level").in("id", rows.map((r) => r.student_id)).order("full_name")) as Person[];
  return people;
}

export async function fetchSubjectsOptions(): Promise<Option[]> {
  const rows = must(await createClient().from("subjects").select("id,title").neq("status", "archived").order("sort_order")) as { id: string; title: string }[];
  return rows.map((r) => ({ value: r.id, label: r.title }));
}

/** Folders of Notes & materials, in the order the admin chose. */
export async function fetchFolders(): Promise<MaterialFolder[]> {
  return must(await createClient().from("material_folders").select("id,name,about,list_by,icon,sort_order").order("sort_order").order("name")) as MaterialFolder[];
}

export async function fetchCoursesOptions(): Promise<Option[]> {
  const rows = must(await createClient().from("courses").select("id,title").neq("status", "archived").order("sort_order")) as { id: string; title: string }[];
  return rows.map((r) => ({ value: r.id, label: r.title }));
}

export async function fetchStaffOptions(): Promise<Option[]> {
  const rows = must(await createClient().from("staff_directory").select("id,full_name").order("full_name")) as { id: string; full_name: string }[];
  return rows.map((r) => ({ value: r.id, label: r.full_name }));
}

export async function currentUserId(): Promise<string> {
  const { data, error } = await createClient().auth.getUser();
  if (error || !data.user) throw new Error("Your session has expired. Please sign in again.");
  return data.user.id;
}

/** Signed URL for a private learning file (valid for 10 minutes). */
export async function fileUrl(path: string): Promise<string> {
  const { data, error } = await createClient().storage.from("learning-materials").createSignedUrl(path, 600);
  if (error || !data) throw new Error(error?.message ?? "Could not open the file.");
  return data.signedUrl;
}

/** Opens a private file in a new tab. The tab opens at once: phones block tabs that open after a wait. */
export async function openLearningFile(path: string): Promise<void> {
  const tab = window.open("", "_blank");
  try {
    const url = await fileUrl(path);
    if (tab) {
      tab.opener = null;
      tab.location.replace(url);
    } else window.location.assign(url);
  } catch (e) {
    tab?.close();
    throw e;
  }
}

/** Saves a private file to the device under a readable name. */
export async function downloadLearningFile(path: string, name: string): Promise<void> {
  const file = name.replace(/[\\/:*?"<>|\r\n]+/g, " ").trim();
  const { data, error } = await createClient().storage.from("learning-materials").createSignedUrl(path, 600, { download: file });
  if (error || !data) throw new Error(error?.message ?? "Could not download the file.");
  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
}

/** Clears out a file that nothing points to any more. Never worth stopping anyone for. */
export async function removeLearningFile(path: string): Promise<void> {
  await createClient().storage.from("learning-materials").remove([path]);
}

const FILE_TYPES = [
  "application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
];

export async function uploadLearningFile(folder: string, original: File): Promise<string> {
  const file = await shrinkImage(original, DOCUMENT_IMAGE_SIDE);
  if (!FILE_TYPES.includes(file.type)) throw new Error("Upload a PDF, Word, PowerPoint, text or image file.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Files must be 20 MB or smaller.");
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
  const path = `${folder}/${Date.now()}-${safe}`;
  const { error } = await createClient().storage.from("learning-materials").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export async function uploadVideoFile(folder: string, file: File): Promise<string> {
  if (!VIDEO_TYPES.includes(file.type)) throw new Error("Upload an MP4, WebM, or MOV video file.");
  if (file.size > 50 * 1024 * 1024) throw new Error("Video files must be 50 MB or smaller (use a YouTube/Vimeo/Drive link for larger videos).");
  const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
  const path = `${folder}/${Date.now()}-${safe}`;
  const { error } = await createClient().storage.from("learning-materials").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return path;
}

export function getVideoEmbedUrl(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      if (u.pathname.startsWith("/embed/")) return url;
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (u.hostname.includes("vimeo.com") && !u.hostname.includes("player.vimeo.com")) {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`;
    }
    if (u.hostname.includes("drive.google.com") && u.pathname.includes("/file/d/")) {
      const id = u.pathname.split("/file/d/")[1]?.split("/")[0];
      if (id) return `https://drive.google.com/file/d/${id}/preview`;
    }
  } catch {
    return null;
  }
  return null;
}

export function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url);
}

export const fmtTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
};

/** ISO weekday 1 (Mon) .. 7 (Sun) */
export const todayIsoDay = () => ((new Date().getDay() + 6) % 7) + 1;
export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
