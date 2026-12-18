"use client";

import { CalendarManager } from "@/components/academics/calendar-manager";
import { PageHeader } from "@/components/portal/ui";

export default function AdminCalendarPage() {
  return (
    <div>
      <PageHeader title="Academic calendar" description="Publish school holidays, exam schedules, special classes, and emergency notices." />
      <CalendarManager />
    </div>
  );
}
