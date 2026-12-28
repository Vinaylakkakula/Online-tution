import { Compass, Lightbulb, Target } from "lucide-react";
import { getCollection, getDocument } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { CmsImage } from "@/components/site/cms-image";
import { AchievementCard, TeamCard } from "@/components/site/cards";
import { toneAt } from "@/components/site/icons";
import { cn } from "@/lib/utils";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("about", "/about");
}

export default async function AboutPage() {
  const [about, team, achievements] = await Promise.all([getDocument("about"), getCollection("team_members"), getCollection("achievements")]);
  if (!about) {
    return (
      <Section>
        <EmptyState title="This page is being updated" text="Please check back soon." />
      </Section>
    );
  }
  const pillars = [
    { icon: Target, title: "Our mission", text: about.mission, tone: "bg-accent-soft text-accent" },
    { icon: Compass, title: "Our vision", text: about.vision, tone: "bg-plum-soft text-plum" },
    { icon: Lightbulb, title: "Our philosophy", text: about.philosophy, tone: "bg-gold-soft text-gold-ink" },
  ].filter((p) => p.text);

  return (
    <>
      <PageHero eyebrow="About us" title={about.heading} />
      <Section>
        <div className={cn("grid items-center gap-10", about.imageUrl && "lg:grid-cols-2")}>
          <p className="whitespace-pre-line text-lg leading-relaxed text-ink-soft">{about.intro}</p>
          {about.imageUrl && (
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl shadow-xl ring-8 ring-cream">
              <CmsImage src={about.imageUrl} alt={about.imageAlt || ""} sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
            </div>
          )}
        </div>
        {pillars.length > 0 && (
          <div id="mission" className="mt-14 grid scroll-mt-24 gap-6 md:grid-cols-3">
            {pillars.map((p) => (
              <div key={p.title} className="rounded-2xl border border-slate-100 bg-surface p-7 shadow-sm">
                <span className={cn("grid h-12 w-12 place-items-center rounded-2xl", p.tone)}>
                  <p.icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-xl font-semibold text-ink">{p.title}</h2>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-ink-soft">{p.text}</p>
              </div>
            ))}
          </div>
        )}
      </Section>

      {about.methodology.length > 0 && (
        <Section id="teaching" background="mint" title="How we teach">
          <ol className="grid gap-5 md:grid-cols-3">
            {about.methodology.map((m, i) => (
              <li key={i} className="rounded-2xl bg-surface p-6 shadow-sm">
                <span className={cn("grid h-10 w-10 place-items-center rounded-full font-display font-semibold text-white", toneAt(i).bg)}>{i + 1}</span>
                <h3 className="mt-4 font-display text-lg font-semibold text-ink">{m.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{m.description}</p>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {about.foundation && (
        <Section title="About the academy">
          <p className="mx-auto max-w-3xl whitespace-pre-line text-center leading-relaxed text-ink-soft">{about.foundation}</p>
        </Section>
      )}

      {about.showTeam && team.length > 0 && (
        <Section background="sun" title="Our team">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {team.map((m, i) => (
              <TeamCard key={m.id} m={m} index={i} />
            ))}
          </div>
        </Section>
      )}

      {about.showAchievements && achievements.length > 0 && (
        <Section id="achievements" title="Achievements">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((a) => (
              <AchievementCard key={a.id} a={a} />
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
