import Link from "next/link";
import { getCollection, getDocument } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { coursePrice } from "@/lib/cms/pricing";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { FaqList, PricingCard } from "@/components/site/cards";
import { cn } from "@/lib/utils";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("pricing", "/pricing");
}

export default async function PricingPage() {
  const [plans, courses, faqs, seo] = await Promise.all([getCollection("pricing_plans"), getCollection("courses"), getCollection("faqs"), getDocument("seo")]);
  const pricedCourses = courses.filter((c) => Number(c.price) > 0);
  const feeFaqs = faqs.filter((f) => /fee|pay|price|discount|refund/i.test(f.category + " " + f.question));
  return (
    <>
      <PageHero eyebrow="Fees" title={seo?.pages.pricing.title || "Fees and plans"} intro={seo?.pages.pricing.description || undefined} />
      <Section id="plans">
        {plans.length ? (
          <div className={cn("grid gap-6", plans.length === 1 ? "mx-auto max-w-md" : plans.length === 2 ? "mx-auto max-w-4xl md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3")}>
            {plans.map((p) => (
              <PricingCard key={p.id} plan={p} courseTitle={courses.find((c) => c.id === p.course_id)?.title} />
            ))}
          </div>
        ) : (
          <EmptyState title="Fee details are shared on request" text="Contact us and our team will share the fee structure for your class and subjects.">
            <Link href="/contact" className="inline-block rounded-2xl bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark">
              Contact us
            </Link>
          </EmptyState>
        )}
      </Section>
      {pricedCourses.length > 0 && (
        <Section id="course-fees" background="sky" title="Course-wise fees">
          <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl bg-surface shadow-sm">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Fees for each course</caption>
              <thead>
                <tr className="border-b border-slate-100">
                  <th scope="col" className="px-5 py-4 font-semibold">Course</th>
                  <th scope="col" className="px-5 py-4 font-semibold">Classes</th>
                  <th scope="col" className="px-5 py-4 text-right font-semibold">Fee</th>
                </tr>
              </thead>
              <tbody>
                {pricedCourses.map((c) => {
                  const p = coursePrice(c);
                  return (
                    <tr key={c.id} className="border-b border-slate-50 last:border-0">
                      <th scope="row" className="px-5 py-4 font-medium">
                        <Link href={`/courses/${c.slug}`} className="text-accent hover:underline">{c.title}</Link>
                      </th>
                      <td className="px-5 py-4 text-ink-soft">{c.target_class.join(", ")}</td>
                      <td className="px-5 py-4 text-right">
                        {p.original && <span className="mr-2 text-xs text-slate-400 line-through">{p.original}</span>}
                        <span className="font-semibold">{p.label}</span> <span className="text-ink-soft">{p.period}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      {feeFaqs.length > 0 && (
        <Section title="Questions about fees">
          <FaqList faqs={feeFaqs} />
        </Section>
      )}
    </>
  );
}
