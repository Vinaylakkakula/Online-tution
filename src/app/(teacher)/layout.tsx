"use client";

import {
  BarChart3, BookOpen, Calendar, CalendarDays, ClipboardList, FileCheck2,
  FileText, FolderOpen, LayoutDashboard, MessageSquare, Radio, Users, Video,
} from "lucide-react";
import { PortalShell, type PortalNavItem } from "@/components/portal/portal-shell";

const NAV: PortalNavItem[] = [
  { href: "/teacher", label: "Overview", icon: LayoutDashboard },
  { href: "/teacher/live-classes", label: "Live classes", icon: Radio, group: "Teaching" },
  { href: "/teacher/recorded-classes", label: "Recorded classes", icon: Video, group: "Teaching" },
  { href: "/teacher/materials", label: "Notes & materials", icon: FolderOpen, group: "Teaching" },
  { href: "/teacher/tests", label: "Tests & quizzes", icon: FileCheck2, group: "Teaching" },
  { href: "/teacher/assignments", label: "Assignments", icon: FileText, group: "Teaching" },
  { href: "/teacher/community", label: "Doubts & Q&A", icon: MessageSquare, group: "Teaching" },
  { href: "/teacher/classes", label: "My classes", icon: BookOpen, group: "Batches" },
  { href: "/teacher/students", label: "My students", icon: Users, group: "Batches" },
  { href: "/teacher/attendance", label: "Attendance", icon: ClipboardList, group: "Batches" },
  { href: "/teacher/results", label: "Results", icon: BarChart3, group: "Batches" },
  { href: "/teacher/timetable", label: "Timetable", icon: CalendarDays, group: "Batches" },
  { href: "/teacher/calendar", label: "Calendar", icon: Calendar, group: "Batches" },
];

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  // Middleware allows only teacher accounts here; RLS limits data to the teacher's own batches.
  return (
    <PortalShell title="Teacher Portal" accent="bg-[#0f9f8f]" nav={NAV}>
      {children}
    </PortalShell>
  );
}
