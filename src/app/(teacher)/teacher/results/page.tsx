"use client";

import { ResultsManager } from "@/components/academics/results-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherResultsManagerPage() {
  return (
    <div>
      <PageHeader title="Results" description="Enter exam and test marks for your batches." />
      <ResultsManager />
    </div>
  );
}
