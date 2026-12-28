"use client";

import { formatDate } from "@/lib/utils";
import { Badge, Empty, ErrorNote, Loading, PageHeader } from "@/components/portal/ui";
import { useData } from "@/components/portal/use-data";
import { DAYS, fmtTime } from "@/components/academics/data";
import { loadTeacherBase } from "../shared";

export default function TeacherClasses() {
  const { data, error, loading, reload } = useData(loadTeacherBase);
  return (
    <div>
      <PageHeader title="My classes" description="Batches assigned to you by the administrator." />
      {error ? <ErrorNote message={error} onRetry={reload} /> : loading || !data ? <Loading /> : !data.batches.length ? <Empty title="No batches assigned yet" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.batches.map((b) => {
            const slots = data.timetable.filter((t) => t.batch_id === b.id && t.is_active).sort((x, y) => x.day_of_week - y.day_of_week || x.start_time.localeCompare(y.start_time));
            return (
              <article key={b.id} className="rounded-2xl border border-slate-100 bg-surface p-5 shadow-sm">
                <p className="font-display text-lg font-semibold text-ink">{b.name} {!b.is_active && <Badge>inactive</Badge>}</p>
                <p className="text-sm text-ink-soft">{b.courses?.title}{b.class_level ? ` · ${b.class_level}` : ""} · from {formatDate(b.start_date)}</p>
                {b.description && <p className="mt-2 text-sm text-ink-soft">{b.description}</p>}
                <ul className="mt-3 space-y-1 text-sm">
                  {slots.length ? slots.map((t) => <li key={t.id}><span className="font-semibold">{DAYS[t.day_of_week - 1]}</span> {fmtTime(t.start_time)}–{fmtTime(t.end_time)}</li>) : <li className="text-ink-soft">No timetable yet.</li>}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
