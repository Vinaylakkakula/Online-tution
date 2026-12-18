"use client";

import { useState } from "react";
import { AssignmentsManager } from "@/components/academics/assignments-manager";
import { ResultsManager } from "@/components/academics/results-manager";
import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";
import { cn } from "@/lib/utils";

const TABS = [
  { k: "assignments", label: "Assignments" },
  { k: "results", label: "Exam results" },
  { k: "materials", label: "Study materials" },
] as const;

export default function AdminAssignmentsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("assignments");
  return (
    <div>
      <PageHeader title="Assignments & results" description="Assignments, marks and study materials for every batch." />
      <div className="mb-6 flex gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-100" role="tablist">
        {TABS.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} type="button" onClick={() => setTab(t.k)} className={cn("flex-1 rounded-lg px-3 py-2 text-sm font-semibold", tab === t.k ? "bg-[#2453d6] text-white" : "text-ink-soft hover:bg-slate-50")}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "assignments" ? <AssignmentsManager /> : tab === "results" ? <ResultsManager /> : <MaterialsManager />}
    </div>
  );
}
