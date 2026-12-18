"use client";

import { RecordedClassesManager } from "@/components/academics/recorded-classes-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherRecordedClassesPage() {
  return (
    <div>
      <PageHeader title="Recorded lectures" description="Upload MP4/WebM recordings or share YouTube/Vimeo video lectures with your batches." />
      <RecordedClassesManager />
    </div>
  );
}
