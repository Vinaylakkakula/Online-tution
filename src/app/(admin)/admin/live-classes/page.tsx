"use client";

import { LiveClassesManager } from "@/components/academics/live-classes-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminLiveClassesPage() {
  return (
    <div>
      <PageHeader title="Live classes" description="Schedule Zoom & Google Meet sessions, mark a class Live Now, and attach recordings afterwards." />
      <LiveClassesManager />
    </div>
  );
}
