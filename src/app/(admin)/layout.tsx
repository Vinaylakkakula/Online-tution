"use client";

import {
  BadgeCheck, BarChart3, Bell, Clapperboard, BookOpen, Calendar, CalendarDays, ClipboardList, CreditCard, FileCheck2, FileText, FolderOpen, Globe, Home,
  Image as ImageIcon, Inbox, Layers, LayoutDashboard, Menu as MenuIcon, MessageSquare, Radio, Search, Settings, Tag, Trophy,
  UserCheck, Users, HelpCircle, PanelBottom, Phone, Video,
} from "lucide-react";
import { PortalShell, type PortalNavItem } from "@/components/portal/portal-shell";

const NAV: PortalNavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/live-classes", label: "Live classes", icon: Radio, group: "Learning & Classes" },
  { href: "/admin/recorded-classes", label: "Recorded classes", icon: Video, group: "Learning & Classes" },
  { href: "/admin/materials", label: "Notes & materials", icon: FolderOpen, group: "Learning & Classes" },
  { href: "/admin/tests", label: "Tests & CBT exams", icon: FileCheck2, group: "Learning & Classes" },
  { href: "/admin/community", label: "Doubts & Q&A", icon: MessageSquare, group: "Learning & Classes" },
  { href: "/admin/students", label: "Students", icon: Users, group: "Academics" },
  { href: "/admin/teachers", label: "Teachers", icon: UserCheck, group: "Academics" },
  { href: "/admin/batches", label: "Batches & timetable", icon: CalendarDays, group: "Academics" },
  { href: "/admin/calendar", label: "Academic calendar", icon: Calendar, group: "Academics" },
  { href: "/admin/attendance", label: "Attendance", icon: ClipboardList, group: "Academics" },
  { href: "/admin/assignments", label: "Assignments & results", icon: BarChart3, group: "Academics" },
  { href: "/admin/subscriptions", label: "Subscriptions & payments", icon: BadgeCheck, group: "Academics" },
  { href: "/admin/fees", label: "Fees", icon: CreditCard, group: "Academics" },
  { href: "/admin/enquiries", label: "Website enquiries", icon: Inbox, group: "Academics" },
  { href: "/admin/notifications", label: "Notifications", icon: Bell, group: "Academics" },
  { href: "/admin/website", label: "Website overview", icon: Globe, group: "Website management" },
  { href: "/admin/website/homepage", label: "Homepage", icon: Home, group: "Website management" },
  { href: "/admin/website/homepage_banners", label: "Homepage hero / video", icon: Clapperboard, group: "Website management" },
  { href: "/admin/website/trust", label: "Trust indicators", icon: BadgeCheck, group: "Website management" },
  { href: "/admin/website/navigation", label: "Menu & dropdowns", icon: MenuIcon, group: "Website management" },
  { href: "/admin/website/courses", label: "Courses", icon: BookOpen, group: "Website management" },
  { href: "/admin/website/subjects", label: "Subjects", icon: Layers, group: "Website management" },
  { href: "/admin/website/pricing_plans", label: "Pricing & discounts", icon: Tag, group: "Website management" },
  { href: "/admin/website/about", label: "About Us", icon: FileText, group: "Website management" },
  { href: "/admin/website/contact", label: "Contact page", icon: Phone, group: "Website management" },
  { href: "/admin/website/testimonials", label: "Testimonials", icon: MessageSquare, group: "Website management" },
  { href: "/admin/website/achievements", label: "Achievements", icon: Trophy, group: "Website management" },
  { href: "/admin/website/faqs", label: "FAQs", icon: HelpCircle, group: "Website management" },
  { href: "/admin/website/team_members", label: "Team & faculty", icon: Users, group: "Website management" },
  { href: "/admin/website/footer", label: "Footer", icon: PanelBottom, group: "Website management" },
  { href: "/admin/website/seo", label: "SEO & sharing", icon: Search, group: "Website management" },
  { href: "/admin/website/website_settings", label: "Logo, colours & theme", icon: Settings, group: "Website management" },
  { href: "/admin/website/media", label: "Media library", icon: ImageIcon, group: "Website management" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  // Access is enforced by middleware (admins only) and by database security rules.
  return (
    <PortalShell title="Admin Panel" accent="bg-brand" nav={NAV} folded={["Website management"]}>
      {children}
    </PortalShell>
  );
}
