import { Suspense } from "react";
import { getCollection, getDocument, getVisibleSubjects } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { PageHero, Section } from "@/components/site/section";
import { CoursesBrowser } from "./courses-browser";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("courses", "/courses");
}

export default async function CoursesPage() {
  const [courses, subjects, seo, plans] = await Promise.all([getCollection("courses"), getVisibleSubjects(), getDocument("seo"), getCollection("pricing_plans")]);
  return (
    <>
      <PageHero eyebrow="Courses" title={seo?.pages.courses.title || "Our courses"} intro={seo?.pages.courses.description || "Find the right course for your class and subjects."} />
      <Section>
        {/* Suspense is required because the filters read the URL (?class=...) on the client. */}
        <Suspense fallback={<p className="text-ink-soft">Loading courses...</p>}>
          <CoursesBrowser courses={courses} subjects={subjects} plans={plans} />
        </Suspense>
      </Section>
    </>
  );
}
