import { getCollection, getDocument } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { TeamCard } from "@/components/site/cards";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("faculty", "/faculty");
}

export default async function FacultyPage() {
  const [team, seo] = await Promise.all([getCollection("team_members"), getDocument("seo")]);
  return (
    <>
      <PageHero eyebrow="Faculty" title={seo?.pages.faculty.title || "Our teachers"} intro={seo?.pages.faculty.description || undefined} />
      <Section>
        {team.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {team.map((m, i) => (
              <TeamCard key={m.id} m={m} index={i} />
            ))}
          </div>
        ) : (
          <EmptyState title="Teacher profiles will be added soon" />
        )}
      </Section>
    </>
  );
}
