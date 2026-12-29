import { redirect } from "next/navigation";
import { getCollection, getDocument, getVisibleSubjects } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { SubjectCard } from "@/components/site/cards";
import { CLASS_LEVELS } from "@/lib/cms/types";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("subjects", "/subjects");
}

export default async function SubjectsPage() {
  const [subjects, courses, seo, settings] = await Promise.all([getVisibleSubjects(), getCollection("courses"), getDocument("seo"), getDocument("website_settings")]);
  if (settings?.showSubjects === false) redirect("/courses");
  const countFor = (id: string) => courses.filter((c) => (c.subject_ids ?? []).includes(id)).length;
  return (
    <>
      <PageHero eyebrow="Subjects" title={seo?.pages.subjects.title || "Subjects we teach"} intro={seo?.pages.subjects.description || undefined} />
      <Section>
        {subjects.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((s) => (
              <SubjectCard key={s.id} subject={s} courseCount={countFor(s.id)} />
            ))}
          </div>
        ) : (
          <EmptyState title="Subjects will be listed here soon" />
        )}
      </Section>
      {subjects.length > 0 && (
        <Section background="sky" title="Subjects by class" subtitle="Which subjects are taught at each level.">
          <div className="overflow-x-auto rounded-2xl bg-surface shadow-sm">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">Subjects available for each class</caption>
              <thead>
                <tr className="border-b border-slate-100">
                  <th scope="col" className="px-5 py-4 font-semibold text-ink">Subject</th>
                  {CLASS_LEVELS.map((c) => (
                    <th key={c} scope="col" className="px-3 py-4 text-center font-semibold text-ink">{c.replace("Class ", "Class\u00a0")}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.id} className="border-b border-slate-50 last:border-0">
                    <th scope="row" className="px-5 py-3.5 font-medium text-ink">{s.title}</th>
                    {CLASS_LEVELS.map((c) => (
                      <td key={c} className="px-3 py-3.5 text-center">
                        {s.class_levels.includes(c) ? (
                          <span className="inline-grid h-7 w-7 place-items-center rounded-full bg-moss-soft text-moss" aria-label="Yes">✓</span>
                        ) : (
                          <span className="text-slate-300" aria-label="No">–</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </>
  );
}
