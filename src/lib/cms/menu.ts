import type { About, Achievement, Contact, Course, Faq, Homepage, NavChild, Navigation, PricingPlan, SectionKey, Subject, TeamMember, Testimonial } from "./types";
import { whatsappUrl } from "@/lib/phone";

export type MenuContent = {
  siteName: string;
  home: Homepage | null;
  about: About | null;
  contact: Contact | null;
  courses: Course[];
  subjects: Subject[];
  plans: PricingPlan[];
  faqs: Faq[];
  team: TeamMember[];
  achievements: Achievement[];
  testimonials: Testimonial[];
};

const MAX = 8;
const link = (href: string, label: string): NavChild => ({ id: href, href, label, enabled: true });

/** Homepage sections worth a menu link. Listed only while the section is really on the page. */
function homeLinks(c: MenuContent): NavChild[] {
  const h = c.home;
  if (!h) return [];
  const shown: Partial<Record<SectionKey, boolean>> = {
    classes: h.classes.length > 0,
    subjects: h.featuredSubjectIds.length > 0 || c.subjects.some((s) => s.show_on_homepage),
    courses: h.featuredCourseIds.length > 0 || c.courses.some((x) => x.is_featured),
    why: h.whyChoose.length > 0,
    how: h.howItWorks.length > 0,
    testimonials: c.testimonials.some((t) => t.show_on_homepage),
    faq: c.faqs.some((f) => f.show_on_homepage),
  };
  return h.sections.filter((s) => s.enabled && s.title && shown[s.key]).map((s) => link(`/#${s.key}`, s.title));
}

function aboutLinks(c: MenuContent): NavChild[] {
  const a = c.about;
  if (!a) return [];
  return [
    (a.mission || a.vision || a.philosophy) && link("/about#mission", "Mission and vision"),
    a.methodology.length > 0 && link("/about#teaching", "How we teach"),
    c.team.length > 0 && link("/faculty", "Our teachers"),
    a.showAchievements && c.achievements.length > 0 && link("/about#achievements", "Achievements"),
  ].filter(Boolean) as NavChild[];
}

function contactLinks(c: MenuContent): NavChild[] {
  const k = c.contact;
  if (!k) return [];
  return [
    k.form.enabled && link("/contact#message", "Send a message"),
    k.whatsapp && link(whatsappUrl(k.whatsapp, c.siteName), "WhatsApp us"),
    k.phone && link(`tel:${k.phone.replace(/[^+0-9]/g, "")}`, `Call ${k.phone}`),
    k.email && link(`mailto:${k.email}`, "E-mail us"),
  ].filter(Boolean) as NavChild[];
}

function pricingLinks(c: MenuContent): NavChild[] {
  return [
    c.plans.length > 0 && link("/pricing#plans", "Fee plans"),
    c.courses.some((x) => Number(x.price) > 0) && link("/pricing#course-fees", "Course-wise fees"),
    link("/register", "Register as a student"),
  ].filter(Boolean) as NavChild[];
}

const AUTO: Record<string, { first: string; links: (c: MenuContent) => NavChild[] }> = {
  "/": { first: "Homepage", links: homeLinks },
  "/courses": { first: "All courses", links: (c) => c.courses.map((x) => link(`/courses/${x.slug}`, x.title)) },
  "/subjects": { first: "All subjects", links: (c) => c.subjects.map((x) => link(`/courses?subject=${encodeURIComponent(x.slug)}`, x.title)) },
  "/pricing": { first: "All fees and plans", links: pricingLinks },
  "/about": { first: "About us", links: aboutLinks },
  "/contact": { first: "Contact page", links: contactLinks },
};

/** Fills each menu item's dropdown from what is published. Links the admin typed always win, and "Automatic dropdown" off leaves it plain. */
export function withDropdowns(nav: Navigation, content: MenuContent): Navigation {
  return {
    ...nav,
    items: nav.items.map((item) => {
      if (item.children.some((c) => c.enabled)) {
        const own = !item.href || item.href === "#" || item.children.some((c) => c.enabled && c.href === item.href);
        return own ? item : { ...item, children: [link(item.href, AUTO[item.href]?.first ?? `All ${item.label.toLowerCase()}`), ...item.children] };
      }
      const auto = item.auto === false ? undefined : AUTO[item.href];
      const links = auto?.links(content).slice(0, MAX) ?? [];
      return links.length ? { ...item, children: [link(item.href, auto!.first), ...links] } : item;
    }),
  };
}
