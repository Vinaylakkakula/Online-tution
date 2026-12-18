"use client";

import { ErrorNote, Loading, PageHeader } from "@/components/portal/ui";
import { useData } from "@/components/portal/use-data";
import { TimetableView } from "@/components/academics/timetable";
import { loadTeacherBase } from "../shared";

export default function TeacherTimetable() {
  const { data, error, loading, reload } = useData(loadTeacherBase);
  return (
    <div>
      <PageHeader title="Timetable" description="Your weekly classes. The administrator manages the timetable." />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : (
        <TimetableView entries={data.timetable} batchName={(id) => data.batches.find((b) => b.id === id)?.name ?? ""} subjectName={(id) => data.subjects.find((s) => s.value === id)?.label} />
      )}
    </div>
  );
}
