"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, ClipboardCheck, FileText, FolderOpen, Radio, Video } from "lucide-react";
import { currentUserId } from "@/components/academics/data";
import { TimetableView } from "@/components/academics/timetable";
import { CmsImage } from "@/components/site/cms-image";
import { Empty, ErrorNote, Loading, PageHeader, Panel } from "@/components/portal/ui";
import { must, useData } from "@/components/portal/use-data";
import type { Course } from "@/lib/cms/types";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import { loadStudentBase } from "../shared";

const LINKS = [
  { href: "/dashboard/live-classes", label: "Live classes", icon: Radio },
  { href: "/dashboard/recorded-classes", label: "Recorded classes", icon: Video },
  { href: "/dashboard/materials", label: "Notes & materials", icon: FolderOpen },
  { href: "/dashboard/tests", label: "Tests & quizzes", icon: ClipboardCheck },
  { href: "/dashboard/assignments", label: "Assignments", icon: FileText },
];

/** A course the student is enrolled in. Works while the course is not published on the website, and never offers to enrol. */
export function CourseView({ id, only }: { id: string; /** Their single course: there is no list to go back to. */ only?: boolean }) {
  const { data, error, loading, reload } = useData(async () => {
    const base = await loadStudentBase();
    const enrollment = base.enrollments.find((e) => e.course_id === id);
    if (!enrollment) return { base, enrollment: null, course: null, endsAt: null, plan: null, subjects: [] };
    const s = createClient();
    const me = await currentUserId();
    const [courses, subs, paid] = await Promise.all([
      s.from("courses").select("*").eq("id", id).then((r) => must(r) as Course[]),
      s.from("subscriptions").select("ends_at,pricing_plans(name)").eq("student_id", me).eq("course_id", id).eq("status", "active").order("ends_at", { ascending: false }).limit(1).then((r) => must(r) as unknown as { ends_at: string; pricing_plans: { name: string } | null }[]),
      s.from("payments").select("plan_snapshot").eq("student_id", me).eq("course_id", id).eq("status", "completed").order("created_at", { ascending: false }).limit(1).then((r) => must(r) as { plan_snapshot: { name?: string } | null }[]),
    ]);
    const course = courses[0] ?? null;
    const subjects = course && course.show_subjects !== false ? (course.subject_ids ?? []).map((x) => base.subjectName(x)).filter((x): x is string => !!x) : [];
    return { base, enrollment, course, endsAt: subs[0]?.ends_at ?? null, plan: (subs[0] && (paid[0]?.plan_snapshot?.name ?? subs[0].pricing_plans?.name)) ?? null, subjects };
  }, [id]);

  const back = only ? null : (
    <Link href="/dashboard/courses" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My courses
    </Link>
  );
  if (error) return <>{back}<ErrorNote message={error} onRetry={reload} /></>;
  if (loading || !data) return <>{back}<Loading /></>;
  const { base, enrollment, course, endsAt, plan, subjects } = data;
  if (!enrollment) return <>{back}<Empty title="This is not one of your courses" text="Open one of the courses listed under My courses." /></>;

  const batch = base.batches.find((b) => b.id === enrollment.batch_id);
  const timetable = base.timetable.filter((t) => t.batch_id === enrollment.batch_id);
  const facts = [
    ["Class", base.classFor(enrollment) ?? "To be assigned"],
    ["Batch", batch?.name ?? "To be assigned"],
    ["Teacher", base.staffName(batch?.teacher_id ?? null) ?? "To be assigned"],
    ["Plan", plan],
    ["Duration", course?.duration_label],
    ["Enrolled on", formatDate(enrollment.enrolled_at)],
    ["Access until", endsAt && formatDate(endsAt)],
  ].filter(([, v]) => v);

  return (
    <div>
      {back}
      <PageHeader title={course?.title ?? enrollment.courses?.title ?? "Course"} description={course?.short_description ?? enrollment.courses?.short_description ?? undefined} />
      <div className="space-y-6">
        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-surface shadow-sm">
          {course?.thumbnail_url && (
            <div className="relative h-44 sm:h-56">
              <CmsImage src={course.thumbnail_url} alt={course.image_alt || course.title} sizes="(max-width: 1024px) 100vw, 60vw" className="object-cover" />
            </div>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-5 text-sm sm:grid-cols-3">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-ink-soft">{k}</dt>
                <dd className="mt-0.5 font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <nav aria-label="Study this course" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-surface p-3 text-center text-sm font-semibold text-ink shadow-sm transition hover:border-accent/30 hover:text-accent">
              <l.icon className="h-5 w-5 text-accent" aria-hidden="true" /> {l.label}
            </Link>
          ))}
        </nav>

        {course?.description && (
          <Panel title="About this course">
            <p className="whitespace-pre-line leading-relaxed text-ink-soft">{course.description}</p>
          </Panel>
        )}
        {!!course?.highlights?.length && (
          <Panel title="What's included">
            <ul className="grid gap-3 sm:grid-cols-2">
              {course.highlights.map((h, i) => (
                <li key={i} className="flex gap-2.5 text-sm font-medium text-ink">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-moss" aria-hidden="true" /> {h}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {subjects.length > 0 && (
          <Panel title="Subjects">
            <ul className="flex flex-wrap gap-2">
              {subjects.map((s) => (
                <li key={s} className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent">{s}</li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="Class timetable">
          <TimetableView entries={timetable} subjectName={base.subjectName} teacherName={base.staffName} />
        </Panel>
      </div>
    </div>
  );
}
