"use client";

import { useEffect, useState } from "react";
import { PricingCard } from "@/components/site/cards";
import { CLASS_LEVELS, type PricingPlan } from "@/lib/cms/types";
import { cn } from "@/lib/utils";

/** One class at a time, so a parent compares a few plans instead of scrolling through all of them. */
export function PlansBrowser({ plans, courseTitles }: { plans: PricingPlan[]; courseTitles: Record<string, string> }) {
  const classes = CLASS_LEVELS.filter((c) => plans.some((p) => p.class_levels.includes(c)));
  const choose = plans.length > 4 && classes.length > 1;
  const [cls, setCls] = useState<string>(classes[0] ?? "");
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("class");
    if (wanted && (classes as string[]).includes(wanted)) setCls(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shows = (p: PricingPlan) => !choose || !p.class_levels.length || p.class_levels.includes(cls);
  const count = plans.filter(shows).length;
  return (
    <div>
      {choose && (
        <div className="mb-10 text-center">
          <p className="mb-3 font-semibold text-ink" id="choose-class">Choose your class</p>
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-labelledby="choose-class">
            {classes.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cls === c}
                onClick={() => setCls(c)}
                className={cn("rounded-full px-5 py-2.5 text-sm font-semibold transition", cls === c ? "bg-brand text-white shadow-md shadow-brown-900/15" : "bg-surface text-ink-soft ring-1 ring-slate-200 hover:bg-accent-soft hover:text-ink")}
              >
                {c}
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">{count} plans for {cls}</p>
        </div>
      )}
      <div className={cn("grid gap-6", count === 1 ? "mx-auto max-w-md" : count === 2 ? "mx-auto max-w-4xl md:grid-cols-2" : count === 4 ? "sm:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-2 lg:grid-cols-3")}>
        {/* Every plan stays in the page, for search engines and for finding with Ctrl+F. */}
        {plans.map((p) => (
          <div key={p.id} hidden={!shows(p)}>
            <PricingCard plan={p} courseTitle={p.course_id ? courseTitles[p.course_id] : undefined} />
          </div>
        ))}
      </div>
    </div>
  );
}
