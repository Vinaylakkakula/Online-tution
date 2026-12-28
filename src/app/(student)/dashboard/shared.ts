"use client";

import { createClient } from "@/lib/supabase/client";
import { must } from "@/components/portal/use-data";
import { currentUserId } from "@/components/academics/data";
import type { TimetableEntry } from "@/components/academics/timetable";

export type MyEnrollment = { id: string; course_id: string; batch_id: string | null; enrolled_at: string; courses: { title: string; slug: string; short_description: string | null; target_class: string[] } | null };
export type MyBatch = { id: string; name: string; teacher_id: string | null; course_id: string };

/** The signed-in student's enrollments, batches, timetable and the names needed to show them. */
export async function loadStudentBase() {
  const me = await currentUserId();
  const s = createClient();
  const enrollments = must(await s.from("course_enrollments").select("id,course_id,batch_id,enrolled_at,courses(title,slug,short_description,target_class)").eq("student_id", me).eq("is_active", true)) as unknown as MyEnrollment[];
  const batchIds = enrollments.map((e) => e.batch_id).filter(Boolean) as string[];
  const [batches, timetable, subjects, staff] = await Promise.all([
    batchIds.length ? s.from("batches").select("id,name,teacher_id,course_id").in("id", batchIds).then((r) => must(r) as MyBatch[]) : Promise.resolve([] as MyBatch[]),
    batchIds.length ? s.from("timetable_entries").select("*").in("batch_id", batchIds).then((r) => must(r) as TimetableEntry[]) : Promise.resolve([] as TimetableEntry[]),
    s.from("subjects").select("id,title").then((r) => must(r) as { id: string; title: string }[]),
    s.from("staff_directory").select("id,full_name").then((r) => must(r) as { id: string; full_name: string }[]),
  ]);
  return {
    me,
    enrollments,
    batches,
    batchIds,
    timetable,
    subjectName: (id: string | null) => subjects.find((x) => x.id === id)?.title,
    staffName: (id: string | null) => staff.find((x) => x.id === id)?.full_name,
    batchName: (id: string | null) => batches.find((b) => b.id === id)?.name ?? "",
  };
}
