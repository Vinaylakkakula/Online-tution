"use client";

import { createClient } from "@/lib/supabase/client";
import { must } from "@/components/portal/use-data";
import { currentUserId, fetchBatches, fetchSubjectsOptions } from "@/components/academics/data";
import type { TimetableEntry } from "@/components/academics/timetable";

/** Everything the teacher's own pages need: their batches, timetable and subject names. */
export async function loadTeacherBase() {
  const me = await currentUserId();
  const batches = (await fetchBatches()).filter((b) => b.teacher_id === me);
  const ids = batches.map((b) => b.id);
  const [timetable, subjects] = await Promise.all([
    ids.length
      ? createClient().from("timetable_entries").select("*").in("batch_id", ids).then((r) => must(r) as TimetableEntry[])
      : Promise.resolve([] as TimetableEntry[]),
    fetchSubjectsOptions(),
  ]);
  return { me, batches, timetable, subjects };
}
