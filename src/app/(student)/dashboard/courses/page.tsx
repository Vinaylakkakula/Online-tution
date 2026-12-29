"use client";

import Link from "next/link";
import { formatDate } from "@/lib/utils";
import { Empty, ErrorNote, Loading, PageHeader } from "@/components/portal/ui";
import { useData } from "@/components/portal/use-data";
import { loadStudentBase } from "../shared";
import { CourseView } from "./course-view";

export default function MyCourses() {
  const { data, error, loading, reload } = useData(loadStudentBase);
  // With a single course there is nothing to choose, so it opens straight away.
  if (data?.enrollments.length === 1 && !error) return <CourseView id={data.enrollments[0].course_id} only />;
  return (
    <div>
      <PageHeader title="My courses" />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : !data.enrollments.length ? (
        <Empty title="No courses yet" text="Once the school enrolls you, your courses appear here." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.enrollments.map((e) => {
            const batch = data.batches.find((b) => b.id === e.batch_id);
            return (
              <article key={e.id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                <p className="font-display text-lg font-semibold text-ink">{e.courses?.title ?? "Course"}</p>
                {e.courses?.short_description && <p className="mt-1 text-sm text-ink-soft">{e.courses.short_description}</p>}
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-ink-soft">Class</dt><dd className="font-semibold">{data.classFor(e) ?? "To be assigned"}</dd></div>
                  <div><dt className="text-ink-soft">Batch</dt><dd className="font-semibold">{batch?.name ?? "To be assigned"}</dd></div>
                  <div><dt className="text-ink-soft">Teacher</dt><dd className="font-semibold">{data.staffName(batch?.teacher_id ?? null) ?? "To be assigned"}</dd></div>
                  <div><dt className="text-ink-soft">Enrolled on</dt><dd className="font-semibold">{formatDate(e.enrolled_at)}</dd></div>
                </dl>
                <Link href={`/dashboard/courses/${e.course_id}`} className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">Course details →</Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
