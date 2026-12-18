"use client";

import { AttendanceMarker } from "@/components/academics/attendance-marker";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherAttendanceMarkerPage() {
  return (
    <div>
      <PageHeader title="Attendance" description="Mark attendance for your batches." />
      <AttendanceMarker />
    </div>
  );
}
