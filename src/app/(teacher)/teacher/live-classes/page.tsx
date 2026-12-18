"use client";

import { LiveClassesManager } from "@/components/academics/live-classes-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherLiveClassesPage() {
  return (
    <div>
      <PageHeader title="Live classes" description="Schedule Zoom & Google Meet classes for your batches, go live, and add session recordings." />
      <LiveClassesManager />
    </div>
  );
}
