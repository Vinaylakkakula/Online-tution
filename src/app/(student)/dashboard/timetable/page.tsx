"use client";

import { ErrorNote, Loading, PageHeader } from "@/components/portal/ui";
import { useData } from "@/components/portal/use-data";
import { TimetableView } from "@/components/academics/timetable";
import { loadStudentBase } from "../shared";

export default function StudentTimetable() {
  const { data, error, loading, reload } = useData(loadStudentBase);
  return (
    <div>
      <PageHeader title="Timetable" description="Your weekly online classes. Use 'Join class' at the scheduled time." />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : (
        <TimetableView entries={data.timetable} batchName={data.batchName} subjectName={data.subjectName} teacherName={(id) => data.staffName(id)} />
      )}
    </div>
  );
}
