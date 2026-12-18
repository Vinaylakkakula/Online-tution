"use client";

import { AssignmentsManager } from "@/components/academics/assignments-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherAssignmentsManagerPage() {
  return (
    <div>
      <PageHeader title="Assignments" description="Create assignments for your batches and grade submissions." />
      <AssignmentsManager />
    </div>
  );
}
