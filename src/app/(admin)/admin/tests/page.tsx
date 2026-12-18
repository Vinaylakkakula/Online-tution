"use client";

import { TestsManager } from "@/components/academics/tests-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminTestsPage() {
  return (
    <div>
      <PageHeader title="Tests & CBT exams" description="Create timed MCQ mock tests, add questions & explanations, and review student scores." />
      <TestsManager />
    </div>
  );
}
