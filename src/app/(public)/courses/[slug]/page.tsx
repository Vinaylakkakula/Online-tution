import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, CheckCircle2 } from "lucide-react";
import { getCollection, getVisibleSubjects } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { classRange, coursePrice } from "@/lib/cms/pricing";
import { CmsImage } from "@/components/site/cms-image";
import { CmsIcon, toneFor } from "@/components/site/icons";
import { PricingCard } from "@/components/site/cards";
import { cn } from "@/lib/utils";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

async function findCourse(slug: string) {
  const courses = await getCollection("courses");
  return courses.find((c) => c.slug === slug || c.id === slug) ?? null;
}

export async function generateStaticParams() {
  return (await getCollection("courses")).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const course = await findCourse(slug);
  if (!course) return { title: "Course not found" };
  return pageMetadata(null, `/courses/${course.slug}`, { title: course.title, description: course.short_description || course.description.slice(0, 160), image: course.thumbnail_url });
}

export default async function CourseDetailPage({ params }: Props) {
  const { slug } = await params;
  const course = await findCourse(slug);
  if (!course) notFound();
  const [subjects, plans] = await Promise.all([getVisibleSubjects(), getCollection("pricing_plans")]);
  const courseSubjects = (course.show_subjects === false ? [] : course.subject_ids ?? []).map((id) => subjects.find((s) => s.id === id)).filter(Boolean) as typeof subjects;
  const coursePlans = plans.filter((p) => p.course_id === course.id);
  const price = coursePrice(course, plans);

  return (
    <article>
      <section className="relative overflow-hidden bg-cream">
        <div className="absolute inset-0 bg-dots opacity-60" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-5 lg:px-8 lg:py-16">
          <div className="lg:col-span-3">
            <Link href="/courses" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All courses
            </Link>
            {course.target_class.length > 0 && <p className="mt-5 font-semibold text-accent">{classRange(course.target_class)}</p>}
            <h1 className="mt-2 font-display text-4xl font-semibold text-ink sm:text-5xl">{course.title}</h1>
            {course.short_description && <p className="mt-4 text-lg text-ink-soft">{course.short_description}</p>}
            {course.duration_label && (
              <p className="mt-4 flex items-center gap-2 text-sm font-medium text-ink">
                <CalendarDays className="h-4 w-4 text-accent" aria-hidden="true" /> {course.duration_label}
              </p>
            )}
          </div>
          <aside className="lg:col-span-2">
            <div className="overflow-hidden rounded-2xl bg-surface shadow-xl shadow-brown-900/10">
              {course.thumbnail_url && (
                <div className="relative h-48">
                  <CmsImage src={course.thumbnail_url} alt={course.image_alt || course.title} priority sizes="(max-width: 1024px) 100vw, 40vw" className="object-cover" />
                </div>
              )}
              <div className="p-6">
                {price.from && <p className="text-sm text-ink-soft">From</p>}
                {price.original && <p className="text-sm text-slate-400 line-through">{price.original}</p>}
                <p className="font-display text-3xl font-semibold text-ink">
                  {price.label} {price.period && <span className="text-base font-normal text-ink-soft">{price.period}</span>}
                </p>
                {coursePlans.length > 0 && <a href="#plans" className="mt-1 inline-block text-sm font-semibold text-accent hover:underline">See the fee for each class</a>}
                <Link href="/register" className="mt-5 block rounded-2xl bg-brand px-5 py-3.5 text-center font-semibold text-white hover:bg-brand-dark">
                  Register to enroll
                </Link>
                <Link href="/contact" className="mt-3 block rounded-2xl bg-accent-soft px-5 py-3 text-center font-semibold text-accent hover:bg-accent-soft-2">
                  Ask a question
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-5 lg:px-8">
        <div className="space-y-10 lg:col-span-3">
          <section>
            <h2 className="font-display text-2xl font-semibold text-ink">About this course</h2>
            <p className="mt-4 whitespace-pre-line leading-relaxed text-ink-soft">{course.description}</p>
          </section>
          {course.highlights.length > 0 && (
            <section>
              <h2 className="font-display text-2xl font-semibold text-ink">What&apos;s included</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {course.highlights.map((h, i) => (
                  <li key={i} className="flex gap-3 rounded-2xl bg-moss-soft p-4 text-sm font-medium text-ink">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-moss" aria-hidden="true" /> <span className="inline-block first-letter:uppercase">{h}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {courseSubjects.length > 0 && (
          <section className="lg:col-span-2">
            <h2 className="font-display text-2xl font-semibold text-ink">Subjects</h2>
            <ul className="mt-4 space-y-3">
              {courseSubjects.map((s) => {
                const tone = toneFor(s.colour);
                return (
                  <li key={s.id} className="flex items-start gap-4 rounded-2xl border border-slate-100 p-4">
                    {s.image_url ? (
                      <span className="relative h-11 w-14 shrink-0 overflow-hidden rounded-xl">
                        <CmsImage src={s.image_url} alt="" sizes="56px" className="object-cover" />
                      </span>
                    ) : (
                      <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white", tone.bg)}>
                        <CmsIcon name={s.icon} className="h-5 w-5" />
                      </span>
                    )}
                    <span>
                      <span className="block font-semibold text-ink">{s.title}</span>
                      {s.description && <span className="mt-0.5 block text-sm text-ink-soft">{s.description}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {coursePlans.length > 0 && (
        <section id="plans" className="scroll-mt-20 bg-canvas py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center font-display text-3xl font-semibold text-ink">Fee plans for this course</h2>
            <div className="mx-auto mt-10 grid max-w-5xl gap-6 md:grid-cols-2 lg:grid-cols-3">
              {coursePlans.map((p) => (
                <PricingCard key={p.id} plan={p} courseTitle={course.title} />
              ))}
            </div>
          </div>
        </section>
      )}
    </article>
  );
}
