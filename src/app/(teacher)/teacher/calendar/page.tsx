"use client";

import { CalendarManager } from "@/components/academics/calendar-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherCalendarPage() {
  return (
    <div>
      <PageHeader title="Academic calendar" description="View school holidays and post batch special classes or exam reminders." />
      <CalendarManager />
    </div>
  );
}
