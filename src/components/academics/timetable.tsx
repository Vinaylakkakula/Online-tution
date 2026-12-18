"use client";

import { Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { DAYS, fmtTime, todayIsoDay } from "./data";

export type TimetableEntry = { id: string; batch_id: string; day_of_week: number; start_time: string; end_time: string; meeting_url: string | null; notes: string | null; subject_id: string | null; teacher_id: string | null; is_active: boolean };

/** Weekly timetable grouped by day. Labels are resolved by the caller. */
export function TimetableView({ entries, batchName, subjectName, teacherName }: { entries: TimetableEntry[]; batchName?: (id: string) => string; subjectName?: (id: string | null) => string | undefined; teacherName?: (id: string | null) => string | undefined }) {
  const today = todayIsoDay();
  const active = entries.filter((e) => e.is_active);
  if (!active.length) return <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-ink-soft">No classes scheduled yet.</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {DAYS.map((day, i) => {
        const items = active.filter((e) => e.day_of_week === i + 1).sort((a, b) => a.start_time.localeCompare(b.start_time));
        if (!items.length) return null;
        return (
          <section key={day} className={cn("rounded-2xl border bg-white p-4 shadow-sm", today === i + 1 ? "border-[#2453d6]/40 ring-4 ring-[#2453d6]/5" : "border-slate-100")}>
            <h3 className="mb-3 flex items-center gap-2 font-display font-semibold text-ink">
              {day} {today === i + 1 && <span className="rounded-full bg-[#2453d6] px-2 py-0.5 text-[10px] font-bold uppercase text-white">Today</span>}
            </h3>
            <ul className="space-y-2">
              {items.map((e) => (
                <li key={e.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-ink">{fmtTime(e.start_time)} – {fmtTime(e.end_time)}</p>
                  <p className="text-ink-soft">{[subjectName?.(e.subject_id), batchName?.(e.batch_id), teacherName?.(e.teacher_id)].filter(Boolean).join(" · ")}</p>
                  {e.notes && <p className="mt-1 text-xs text-ink-soft">{e.notes}</p>}
                  {e.meeting_url && (
                    <a href={e.meeting_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#2453d6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1a3da3]">
                      <Video className="h-3.5 w-3.5" /> Join class
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
