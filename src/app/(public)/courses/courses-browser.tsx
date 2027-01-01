"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CourseCard } from "@/components/site/cards";
import { EmptyState } from "@/components/site/section";
import { CLASS_LEVELS, type Course, type PricingPlan, type Subject } from "@/lib/cms/types";
import { cn } from "@/lib/utils";

const chip = (active: boolean) =>
  cn(
    "rounded-full px-4 py-2 text-sm font-semibold transition",
    active ? "bg-brand text-white shadow-md shadow-brown-900/15" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-accent-soft hover:text-ink"
  );

export function CoursesBrowser({ courses, subjects, plans }: { courses: Course[]; subjects: Subject[]; plans: PricingPlan[] }) {
  const params = useSearchParams();
  const initialClass = params?.get("class") ?? "";
  const initialSubject = params?.get("subject") ?? "";
  const [cls, setCls] = useState<string>((CLASS_LEVELS as readonly string[]).includes(initialClass) ? initialClass : "");
  const [subject, setSubject] = useState<string>(subjects.some((s) => s.slug === initialSubject) ? initialSubject : "");

  // Choosing another subject in the menu while already on this page.
  useEffect(() => {
    setCls((CLASS_LEVELS as readonly string[]).includes(initialClass) ? initialClass : "");
    setSubject(subjects.some((s) => s.slug === initialSubject) ? initialSubject : "");
  }, [initialClass, initialSubject, subjects]);

  const subjectId = subjects.find((s) => s.slug === subject)?.id;
  const filtered = useMemo(
    () =>
      courses.filter(
        (c) => (!cls || c.target_class.includes(cls)) && (!subjectId || (c.subject_ids ?? []).includes(subjectId))
      ),
    [courses, cls, subjectId]
  );

  return (
    <div>
      <div className="mb-8 space-y-4 rounded-2xl bg-canvas p-5 sm:p-6">
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Class</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by class">
            <button type="button" className={chip(!cls)} aria-pressed={!cls} onClick={() => setCls("")}>All classes</button>
            {CLASS_LEVELS.map((c) => (
              <button key={c} type="button" className={chip(cls === c)} aria-pressed={cls === c} onClick={() => setCls(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
        {subjects.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">Subject</p>
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>button]:shrink-0" role="group" aria-label="Filter by subject">
              <button type="button" className={chip(!subject)} aria-pressed={!subject} onClick={() => setSubject("")}>All subjects</button>
              {subjects.map((s) => (
                <button key={s.id} type="button" className={chip(subject === s.slug)} aria-pressed={subject === s.slug} onClick={() => setSubject(s.slug)}>
                  {s.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <p className="mb-5 text-sm text-ink-soft" aria-live="polite">
        Showing {filtered.length} course{filtered.length === 1 ? "" : "s"}
      </p>
      {filtered.length ? (
        <div className={cn("grid gap-6 sm:grid-cols-2", filtered.length === 4 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
          {filtered.map((c, i) => (
            <CourseCard key={c.id} course={c} subjects={subjects} plans={cls ? plans.filter((p) => !p.class_levels.length || p.class_levels.includes(cls)) : plans} index={i} />
          ))}
        </div>
      ) : (
        <EmptyState title="No courses match these filters" text="Try another class or subject, or contact us to ask about upcoming courses." />
      )}
    </div>
  );
}
