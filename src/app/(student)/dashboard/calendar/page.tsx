"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { Badge, Empty, ErrorNote, Loading, PageHeader } from "@/components/portal/ui";
import { useData, must } from "@/components/portal/use-data";
import { loadStudentBase } from "../shared";

type EventRow = {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  event_type: "Holiday" | "Exam" | "Special Class" | "Event" | "Emergency";
  is_emergency: boolean;
};

const TONES: Record<EventRow["event_type"], "red" | "yellow" | "purple" | "green" | "blue"> = {
  Emergency: "red",
  Holiday: "yellow",
  Exam: "purple",
  "Special Class": "green",
  Event: "blue",
};

export default function StudentCalendarPage() {
  const [filter, setFilter] = useState("All");

  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const events = must(
      await createClient()
        .from("academic_events")
        .select("id,title,description,event_date,end_date,event_type,is_emergency")
        .eq("is_active", true)
        .order("event_date", { ascending: true })
    ) as EventRow[];
    return { ...base, events };
  });

  const emergencies = (data?.events ?? []).filter((e) => e.is_emergency);
  const filtered = (data?.events ?? []).filter((e) => (filter === "All" ? true : e.event_type === filter));

  return (
    <div className="space-y-6">
      <PageHeader title="Academic calendar" description="Holidays, exam schedules, special classes, and urgent notices." />

      {emergencies.map((em) => (
        <div key={em.id} className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-red-600">Emergency notice · {formatDate(em.event_date)}</p>
            <p className="font-display text-base font-semibold">{em.title}</p>
            {em.description && <p className="mt-1 text-sm text-red-800">{em.description}</p>}
          </div>
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        {["All", "Holiday", "Exam", "Special Class", "Event", "Emergency"].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilter(t)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === t ? "bg-plum-fill text-white" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Loading />
      ) : !filtered.length ? (
        <Empty title="No events scheduled" text="Holidays, exam dates, and special classes posted by your school appear here." icon={<CalendarDays className="h-6 w-6" />} />
      ) : (
        <ul className="space-y-3">
          {filtered.map((ev) => (
            <li key={ev.id} className="rounded-2xl border border-slate-100 bg-surface p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={TONES[ev.event_type]}>{ev.event_type}</Badge>
                <span className="text-xs font-semibold text-ink-soft">
                  {formatDate(ev.event_date)}
                  {ev.end_date ? ` – ${formatDate(ev.end_date)}` : ""}
                </span>
              </div>
              <p className="mt-1.5 font-display text-base font-semibold text-ink">{ev.title}</p>
              {ev.description && <p className="mt-1 text-sm text-ink-soft">{ev.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
