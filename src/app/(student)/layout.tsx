"use client";

import {
  BadgeCheck, Bell, BookOpen, Bookmark, Calendar, CalendarDays, ClipboardList, CreditCard,
  FileCheck2, FileText, FolderOpen, LayoutDashboard, MessageSquare, Radio, Trophy, User, Video,
} from "lucide-react";
import { PortalShell, type PortalNavItem } from "@/components/portal/portal-shell";

const NAV: PortalNavItem[] = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/dashboard/live-classes", label: "Live classes", short: "Live", icon: Radio, group: "Learning" },
  { href: "/dashboard/recorded-classes", label: "Recorded classes", short: "Videos", icon: Video, group: "Learning" },
  { href: "/dashboard/materials", label: "Notes & materials", short: "Notes", icon: FolderOpen, group: "Learning" },
  { href: "/dashboard/tests", label: "Tests & quizzes", short: "Tests", icon: FileCheck2, group: "Learning" },
  { href: "/dashboard/assignments", label: "Assignments", icon: FileText, group: "Learning" },
  { href: "/dashboard/bookmarks", label: "Bookmarks", icon: Bookmark, group: "Learning" },
  { href: "/dashboard/courses", label: "My courses", icon: BookOpen, group: "Academics" },
  { href: "/dashboard/timetable", label: "Timetable", icon: CalendarDays, group: "Academics" },
  { href: "/dashboard/calendar", label: "Calendar", icon: Calendar, group: "Academics" },
  { href: "/dashboard/attendance", label: "Attendance", icon: ClipboardList, group: "Academics" },
  { href: "/dashboard/results", label: "Results", icon: Trophy, group: "Academics" },
  { href: "/dashboard/community", label: "Doubts & Q&A", icon: MessageSquare, group: "Support" },
  { href: "/dashboard/subscriptions", label: "Subscriptions", icon: BadgeCheck, group: "Support" },
  { href: "/dashboard/fees", label: "Fee status", icon: CreditCard, group: "Support" },
  { href: "/dashboard/notifications", label: "Notifications", icon: Bell, group: "Support" },
  { href: "/dashboard/profile", label: "My profile", icon: User, group: "Support" },
];

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalShell title="Student Dashboard" accent="bg-brand" nav={NAV} tabs={["/dashboard", "/dashboard/live-classes", "/dashboard/recorded-classes", "/dashboard/materials", "/dashboard/tests"]}>
      {children}
    </PortalShell>
  );
}
