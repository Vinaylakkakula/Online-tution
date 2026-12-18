"use client";

import { RecordedClassesManager } from "@/components/academics/recorded-classes-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminRecordedClassesPage() {
  return (
    <div>
      <PageHeader title="Recorded lectures" description="Upload MP4/WebM video lectures or link YouTube/Vimeo classes for every batch." />
      <RecordedClassesManager />
    </div>
  );
}
