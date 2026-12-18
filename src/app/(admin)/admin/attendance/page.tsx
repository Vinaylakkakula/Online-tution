"use client";

import { AttendanceMarker } from "@/components/academics/attendance-marker";
import { PageHeader } from "@/components/portal/ui";

export default function AdminAttendancePage() {
  return (
    <div>
      <PageHeader title="Attendance" description="Mark or correct attendance for any batch. Students see their own records on their dashboard." />
      <AttendanceMarker />
    </div>
  );
}
