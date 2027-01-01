import Link from "next/link";
import { ArrowRight, CalendarDays, CheckCircle2, ChevronDown, Quote, Star } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { accessLength, classRange, coursePrice, periodLabel, planPrice } from "@/lib/cms/pricing";
import type { Achievement, Course, Faq, PricingPlan, Subject, TeamMember, Testimonial } from "@/lib/cms/types";
import { CmsIcon, toneAt, toneFor } from "./icons";
import { CmsImage } from "./cms-image";
import { SubjectBlob } from "./hero-illustration";

const TONE_HEX: Record<string, string> = {
  blue: "#82500f", teal: "#5a7539", purple: "#80495f", yellow: "#b9822c", green: "#4b7d58", pink: "#a2434a", orange: "#b4572a", sky: "#4d7089",
};

export function SubjectCard({ subject, courseCount }: { subject: Subject; courseCount?: number }) {
  const tone = toneFor(subject.colour);
  return (
    <article data-glow="" className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-surface p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <SubjectBlob tone={TONE_HEX[subject.colour] ?? TONE_HEX.blue} className="pointer-events-none absolute -right-6 -top-6 h-32 w-32" />
      {subject.image_url ? (
        <div className="relative h-16 w-16 overflow-hidden rounded-2xl">
          <CmsImage src={subject.image_url} alt="" sizes="64px" className="object-cover" />
        </div>
      ) : (
        <span className={cn("m-icon grid h-14 w-14 place-items-center rounded-2xl text-white shadow-md", tone.bg)}>
          <CmsIcon name={subject.icon} className="h-7 w-7" />
        </span>
      )}
      <h3 className="mt-5 font-display text-xl font-semibold text-ink">{subject.title}</h3>
      {subject.description && <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-soft">{subject.description}</p>}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {subject.class_levels.map((c) => (
          <span key={c} className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", tone.soft, tone.fg)}>
            {c}
          </span>
        ))}
      </div>
      {courseCount != null && courseCount > 0 && (
        <p className="mt-3 text-xs font-medium text-ink-soft">
          Part of {courseCount} course{courseCount === 1 ? "" : "s"}
        </p>
      )}
    </article>
  );
}

export function CourseCard({ course, subjects, plans, index = 0 }: { course: Course; subjects?: Subject[]; plans?: PricingPlan[]; index?: number }) {
  const price = coursePrice(course, plans);
  const tone = toneAt(index);
  const names = (course.show_subjects === false ? [] : course.subject_ids ?? [])
    .map((id) => subjects?.find((s) => s.id === id)?.title)
    .filter(Boolean) as string[];
  return (
    <article data-glow="" className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-surface shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <div className={cn("relative h-40 overflow-hidden", tone.soft)}>
        {course.thumbnail_url ? (
          <CmsImage src={course.thumbnail_url} alt={course.image_alt || course.title} sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <div className="absolute inset-0 bg-dots opacity-70" aria-hidden="true" />
            <span className={cn("relative font-display text-5xl font-semibold", tone.fg)}>{course.target_class.map((c) => c.replace("Class ", "")).join(" · ") || "★"}</span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-6">
        {course.target_class.length > 0 && <p className="mb-1 text-sm font-semibold text-accent">{classRange(course.target_class)}</p>}
        <h3 className="font-display text-xl font-semibold text-ink">{course.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{course.short_description || course.description}</p>
        {names.length > 0 && (
          <p className="mt-3 text-xs font-medium text-ink-soft">
            <span className="font-semibold text-ink">Subjects:</span> {names.join(", ")}
          </p>
        )}
        {course.duration_label && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-soft">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {course.duration_label}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            {price.from && <p className="text-xs text-ink-soft">From</p>}
            {price.original && <p className="text-xs text-slate-400 line-through">{price.original}</p>}
            <p className="font-display text-lg font-semibold text-ink">
              {price.label} {price.period && <span className="text-sm font-normal text-ink-soft">{price.period}</span>}
            </p>
          </div>
          <Link
            href={`/courses/${course.slug}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-4 py-2 text-sm font-semibold text-accent transition group-hover:bg-brand group-hover:text-white"
          >
            Details <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function PricingCard({ plan, courseTitle }: { plan: PricingPlan; courseTitle?: string }) {
  const p = planPrice(plan);
  const access = plan.is_purchasable ? accessLength(plan) : null;
  return (
    <article
      data-glow=""
      className={cn(
        "relative flex h-full flex-col rounded-2xl border bg-surface p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-lg",
        plan.is_featured ? "border-accent shadow-xl shadow-brown-900/10 ring-4 ring-accent/10" : "border-slate-100"
      )}
    >
      {plan.is_featured && (
        <span className="absolute -top-3 left-7 rounded-full bg-gold px-3 py-1 text-xs font-bold text-on-gold">Recommended</span>
      )}
      <h3 className="font-display text-xl font-semibold text-ink">{plan.name}</h3>
      {(courseTitle || plan.class_levels.length > 0) && (
        <p className="mt-1 text-xs font-semibold text-accent">{[courseTitle, plan.class_levels.join(", ")].filter(Boolean).join(" · ")}</p>
      )}
      {plan.description && <p className="mt-3 text-sm text-ink-soft">{plan.description}</p>}
      <div className="mt-6">
        {p.discounted && <p className="text-sm text-slate-400 line-through">{formatCurrency(p.price)}</p>}
        <p className="font-display text-4xl font-semibold text-ink">
          {formatCurrency(p.final)} <span className="text-base font-normal text-ink-soft">{plan.billing_period === "custom" ? `for ${plan.duration_days} days` : periodLabel(plan.billing_period)}</span>
        </p>
        {p.discounted && plan.discount_label && <p className="mt-1 text-sm font-semibold text-moss">{plan.discount_label}</p>}
        {p.discounted && plan.discount_ends_on && (
          <p className="mt-0.5 text-xs text-ink-soft">Offer valid until {new Date(plan.discount_ends_on).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
        )}
        {access && <p className="mt-2 text-sm font-semibold text-ink">One payment gives {access} of access</p>}
        {plan.validity_label && <p className="mt-1 text-xs text-ink-soft">{plan.validity_label}</p>}
      </div>
      {plan.features.length > 0 && (
        <ul className="mt-6 space-y-2.5 text-sm">
          {plan.features.map((f, i) => (
            <li key={i} className="flex gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-moss" aria-hidden="true" />
              <span className="inline-block first-letter:uppercase">{f}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-8">
      <Link
        href={plan.is_purchasable ? `/dashboard/subscriptions?plan=${plan.id}` : plan.cta_href || "/register"}
        className="block rounded-2xl bg-brand px-4 py-3 text-center font-semibold text-white transition hover:bg-brand-dark"
      >
        {plan.cta_label || "Enroll now"}
      </Link>
      </div>
    </article>
  );
}

export function TestimonialCard({ t }: { t: Testimonial }) {
  return (
    <figure data-glow="" className="flex h-full flex-col rounded-2xl border border-slate-100 bg-surface p-7 shadow-sm">
      <Quote className="h-8 w-8 text-plum/40" aria-hidden="true" />
      {t.rating ? (
        <div className="mt-3 flex gap-0.5" aria-label={`${t.rating} out of 5 stars`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className={cn("h-4 w-4", i < (t.rating ?? 0) ? "fill-gold text-gold" : "text-slate-200")} aria-hidden="true" />
          ))}
        </div>
      ) : null}
      <blockquote className="mt-3 flex-1 text-ink">{t.quote}</blockquote>
      <figcaption className="mt-6 flex items-center gap-3">
        {t.photo_url && t.photo_consent ? (
          <span className="relative h-11 w-11 overflow-hidden rounded-full">
            <CmsImage src={t.photo_url} alt="" sizes="44px" className="object-cover" />
          </span>
        ) : (
          <span className="grid h-11 w-11 place-items-center rounded-full bg-plum-soft font-display font-semibold text-plum">{t.author_name.charAt(0)}</span>
        )}
        <span>
          <span className="block font-semibold text-ink">{t.author_name}</span>
          {t.author_role && <span className="block text-sm text-ink-soft">{t.author_role}</span>}
        </span>
      </figcaption>
    </figure>
  );
}

export function TeamCard({ m, index = 0 }: { m: TeamMember; index?: number }) {
  const tone = toneAt(index);
  return (
    <article data-glow="" className="flex h-full flex-col items-center rounded-2xl border border-slate-100 bg-surface p-6 text-center shadow-sm">
      <div className={cn("relative h-28 w-28 overflow-hidden rounded-full ring-8", tone.ring, tone.soft)}>
        {m.photo_url ? (
          <CmsImage src={m.photo_url} alt={m.full_name} sizes="112px" className="object-cover" />
        ) : (
          <span className={cn("grid h-full w-full place-items-center font-display text-3xl font-semibold", tone.fg)}>
            {m.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </span>
        )}
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold text-ink">{m.full_name}</h3>
      {m.role_title && <p className="text-sm font-medium text-accent">{m.role_title}</p>}
      {m.qualification && <p className="mt-1 text-xs text-ink-soft">{m.qualification}</p>}
      {m.bio && <p className="mt-3 text-sm text-ink-soft">{m.bio}</p>}
      {m.subjects.length > 0 && (
        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
          {m.subjects.map((s) => (
            <span key={s} className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-ink-soft">{s}</span>
          ))}
        </div>
      )}
    </article>
  );
}

export function AchievementCard({ a }: { a: Achievement }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-surface shadow-sm">
      {a.image_url && a.image_consent && (
        <div className="relative h-44">
          <CmsImage src={a.image_url} alt={a.title} sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-6">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold-soft text-gold-ink">
          <CmsIcon name="award" className="h-6 w-6" />
        </span>
        <h3 className="mt-4 font-display text-lg font-semibold text-ink">{a.title}</h3>
        {(a.student_name || a.class_level) && <p className="text-sm font-medium text-accent">{[a.student_name, a.class_level].filter(Boolean).join(" · ")}</p>}
        {a.description && <p className="mt-2 text-sm text-ink-soft">{a.description}</p>}
        {a.achieved_on && <p className="mt-auto pt-3 text-xs text-ink-soft">{new Date(a.achieved_on).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>}
      </div>
    </article>
  );
}

export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {faqs.map((f) => (
        <details key={f.id} className="group rounded-2xl border border-slate-100 bg-surface px-5 shadow-sm open:shadow-md">
          <summary className="flex items-center justify-between gap-4 py-4 font-semibold text-ink">
            {f.question}
            <ChevronDown className="faq-chevron h-5 w-5 shrink-0 text-accent transition-transform" aria-hidden="true" />
          </summary>
          <p className="whitespace-pre-line pb-5 text-ink-soft">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}
