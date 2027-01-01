import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCollection, getDocument, getHeroBanners, getVisibleSubjects } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import type { Course, Homepage, HomeSection, Subject } from "@/lib/cms/types";
import { Section, EmptyState } from "@/components/site/section";
import { CmsIcon, toneAt } from "@/components/site/icons";
import { Hero } from "@/components/hero/hero";
import { AchievementCard, CourseCard, FaqList, PricingCard, SubjectCard, TeamCard, TestimonialCard } from "@/components/site/cards";
import { cn } from "@/lib/utils";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("home", "/");
}

function pick<T extends { id: string }>(rows: T[], ids: string[], fallback: (r: T) => boolean, limit: number) {
  if (ids.length) return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean).slice(0, limit) as T[];
  return rows.filter(fallback).slice(0, limit);
}

/** Short facts under the hero, edited in Website management > Trust indicators. */
function HeroFacts({ show, items }: Homepage["trust"]) {
  if (!show || !items.length) return null;
  return (
    <div className="bg-espresso">
      <ul className={cn("mx-auto flex max-w-7xl flex-wrap gap-x-10 gap-y-3 px-4 py-5 sm:px-6 lg:px-8", items.length > 3 && "lg:justify-between")}>
        {items.map((t, i) => (
          <li key={i}>
            <Fact href={t.href}>
              <CmsIcon name={t.icon} className="h-[18px] w-[18px] shrink-0 text-gold" />
              <span>
                {t.label}
                {t.note && <span className="block text-xs font-normal opacity-80">{t.note}</span>}
              </span>
            </Fact>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ href, children }: { href?: string; children: ReactNode }) {
  const look = "flex items-center gap-2.5 text-sm font-medium text-sand";
  if (!href) return <span className={look}>{children}</span>;
  if (href.startsWith("/")) return <Link href={href} className={cn(look, "hover:text-gold")}>{children}</Link>;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={cn(look, "hover:text-gold")}>{children}</a>;
}

export default async function HomePage() {
  const [home, contact, subjects, courses, plans, testimonials, achievements, faqs, team] = await Promise.all([
    getDocument("homepage"),
    getDocument("contact"),
    getVisibleSubjects(),
    getCollection("courses"),
    getCollection("pricing_plans"),
    getCollection("testimonials"),
    getCollection("achievements"),
    getCollection("faqs"),
    getCollection("team_members"),
  ]);

  if (!home) {
    return (
      <Section>
        <EmptyState title="Our new website is being prepared" text="Please check back soon, or contact us for information about classes." />
      </Section>
    );
  }

  const banners = await getHeroBanners(home);
  const featuredSubjects = pick<Subject>(subjects, home.featuredSubjectIds, (s) => s.show_on_homepage, 8);
  const featuredCourses = pick<Course>(courses, home.featuredCourseIds, (c) => c.is_featured, 6);
  const homeFaqs = faqs.filter((f) => f.show_on_homepage).slice(0, 8);
  const homeTeam = team.filter((m) => m.show_on_homepage).slice(0, 8);
  const homeTestimonials = testimonials.filter((t) => t.show_on_homepage).slice(0, 6);
  const homeAchievements = achievements.filter((a) => a.show_on_homepage).slice(0, 6);
  const homePlans = plans.slice(0, 3);

  const render = (s: HomeSection) => {
    const common = { id: s.key, background: s.background, title: s.title, subtitle: s.subtitle };
    switch (s.key) {
      case "hero":
        return (
          <div key="hero">
            <Hero banners={banners} slideshow={home.slideshow} />
            <HeroFacts {...home.trust} />
          </div>
        );
      case "stats":
        if (!home.stats.length) return null;
        return (
          <Section key={s.key} {...common} className="py-10 sm:py-12">
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {home.stats.map((st, i) => (
                <div key={i} className="flex flex-col rounded-2xl border border-slate-100 bg-surface p-6 text-center shadow-sm">
                  <dt className="order-2 mt-1 first-letter:uppercase text-sm font-medium text-ink-soft">{st.label}</dt>
                  <dd data-count="" className={cn("order-1 font-display text-3xl font-semibold sm:text-4xl", toneAt(i).fg)}>{st.value}</dd>
                  {st.note && <p className="order-3 mt-1 text-xs text-slate-400">{st.note}</p>}
                </div>
              ))}
            </dl>
          </Section>
        );
      case "classes":
        if (!home.classes.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {home.classes.map((c, i) => {
                const tone = toneAt(i);
                const num = c.level.replace(/[^0-9]/g, "");
                return (
                  <Link
                    key={i}
                    href={`/courses?class=${encodeURIComponent(c.level)}`}
                    data-glow=""
                    className={cn("group relative overflow-hidden rounded-2xl p-6 transition hover:-translate-y-1 hover:shadow-lg", tone.soft)}
                  >
                    <span className={cn("font-display text-5xl font-semibold", tone.fg)}>{num || c.level}</span>
                    <p className="mt-2 font-display text-lg font-semibold text-ink">{c.level}</p>
                    {c.tagline && <p className="mt-1 text-sm text-ink-soft">{c.tagline}</p>}
                    <ArrowRight className={cn("mt-4 h-5 w-5 transition group-hover:translate-x-1", tone.fg)} aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </Section>
        );
      case "subjects":
        if (!featuredSubjects.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featuredSubjects.map((s) => (
                <SubjectCard key={s.id} subject={s} />
              ))}
            </div>
            <div className="mt-10 text-center">
              <Link href="/subjects" className="inline-flex items-center gap-2 font-semibold text-accent hover:underline">
                See all subjects <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Section>
        );
      case "courses":
        if (!featuredCourses.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className={cn("grid gap-6 sm:grid-cols-2", featuredCourses.length === 4 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
              {featuredCourses.map((c, i) => (
                <CourseCard key={c.id} course={c} subjects={subjects} plans={plans} index={i} />
              ))}
            </div>
            <div className="mt-10 text-center">
              <Link href="/courses" className="inline-flex items-center gap-2 rounded-2xl bg-surface px-6 py-3 font-semibold text-accent shadow-sm ring-1 ring-accent/15 hover:bg-accent-soft">
                Browse all courses <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Section>
        );
      case "why":
      case "features": {
        const items = s.key === "why" ? home.whyChoose : home.features;
        if (!items.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((it, i) => {
                const tone = toneAt(i);
                return (
                  <div key={i} data-glow="" className="rounded-2xl border border-white bg-surface/90 p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                    <span className={cn("m-pop m-icon grid h-12 w-12 place-items-center rounded-2xl", tone.soft, tone.fg)}>
                      <CmsIcon name={it.icon} className="h-6 w-6" />
                    </span>
                    <h3 className="mt-4 font-display text-lg font-semibold text-ink">{it.title}</h3>
                    {it.description && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{it.description}</p>}
                  </div>
                );
              })}
            </div>
          </Section>
        );
      }
      case "how":
      case "methodology": {
        const steps = s.key === "how" ? home.howItWorks : home.methodology;
        if (!steps.length) return null;
        return (
          <Section key={s.key} {...common}>
            <ol className={cn("grid gap-5 sm:grid-cols-2", steps.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
              {steps.map((st, i) => {
                const tone = toneAt(i);
                return (
                  <li key={i} className="relative rounded-2xl border border-slate-100 bg-surface p-6 shadow-sm">
                    <div className="flex items-center gap-4">
                      <span className={cn("m-pop grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-lg font-semibold text-white", tone.bg)}>{i + 1}</span>
                      {i < steps.length - 1 && <span className="m-line" aria-hidden="true" />}
                    </div>
                    <h3 className="mt-4 font-display text-lg font-semibold text-ink">{st.title}</h3>
                    {st.description && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{st.description}</p>}
                  </li>
                );
              })}
            </ol>
          </Section>
        );
      }
      case "faculty":
        if (!homeTeam.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {homeTeam.map((m, i) => (
                <TeamCard key={m.id} m={m} index={i} />
              ))}
            </div>
          </Section>
        );
      case "achievements":
        if (!homeAchievements.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {homeAchievements.map((a) => (
                <AchievementCard key={a.id} a={a} />
              ))}
            </div>
          </Section>
        );
      case "testimonials":
        if (!homeTestimonials.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {homeTestimonials.map((t) => (
                <TestimonialCard key={t.id} t={t} />
              ))}
            </div>
          </Section>
        );
      case "pricing":
        if (!homePlans.length) return null;
        return (
          <Section key={s.key} {...common}>
            <div className={cn("grid gap-6", homePlans.length === 1 ? "mx-auto max-w-md" : homePlans.length === 2 ? "mx-auto max-w-4xl md:grid-cols-2" : "md:grid-cols-3")}>
              {homePlans.map((p) => (
                <PricingCard key={p.id} plan={p} courseTitle={courses.find((c) => c.id === p.course_id)?.title} />
              ))}
            </div>
            <div className="mt-10 text-center">
              <Link href="/pricing" className="inline-flex items-center gap-2 font-semibold text-accent hover:underline">
                See all fees and plans <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Section>
        );
      case "faq":
        if (!homeFaqs.length) return null;
        return (
          <Section key={s.key} {...common}>
            <FaqList faqs={homeFaqs} />
          </Section>
        );
      case "contact": {
        const e = home.enroll;
        const dark = s.background === "blue";
        return (
          <Section key="contact" id="enroll" background={s.background}>
            <div className={cn("relative overflow-hidden rounded-3xl px-6 py-12 text-center sm:px-12", dark ? "bg-white/5 ring-1 ring-white/10" : "bg-brand text-white")}>
              <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold/30 blur-2xl" aria-hidden="true" />
              <h2 className="relative font-display text-3xl font-semibold text-white sm:text-4xl">{s.title || e.heading}</h2>
              {(s.subtitle || e.text) && <p className="relative mx-auto mt-3 max-w-2xl text-sand">{s.subtitle || e.text}</p>}
              <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                {e.primaryCta.label && e.primaryCta.href && (
                  <Link href={e.primaryCta.href} className="m-sheen rounded-2xl bg-gold px-7 py-3.5 font-semibold text-on-gold transition hover:bg-gold-light">
                    {e.primaryCta.label}
                  </Link>
                )}
                {e.secondaryCta.label && e.secondaryCta.href && (
                  <Link href={e.secondaryCta.href} className="rounded-2xl bg-white/10 px-7 py-3.5 font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/20">
                    {e.secondaryCta.label}
                  </Link>
                )}
              </div>
              {contact && (contact.phone || contact.email) && (
                <p className="relative mt-6 text-sm text-sand">
                  {contact.phone && <a href={`tel:${contact.phone.replace(/[^+0-9]/g, "")}`} className="font-semibold text-white hover:underline">{contact.phone}</a>}
                  {contact.phone && contact.email && " · "}
                  {contact.email && <a href={`mailto:${contact.email}`} className="font-semibold text-white hover:underline">{contact.email}</a>}
                </p>
              )}
            </div>
          </Section>
        );
      }
      default:
        return null;
    }
  };

  return <>{home.sections.filter((s) => s.enabled).map(render)}</>;
}
