"use client";

import { TestsManager } from "@/components/academics/tests-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherTestsPage() {
  return (
    <div>
      <PageHeader title="Tests & CBT exams" description="Create timed MCQ quizzes for your batches and review student attempts." />
      <TestsManager />
    </div>
  );
}
