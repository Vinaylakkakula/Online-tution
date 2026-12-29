import type { About, Achievement, Contact, Course, Faq, Homepage, NavChild, Navigation, PricingPlan, SectionKey, Subject, TeamMember, Testimonial } from "./types";
import type { DestinationGroup } from "./fields";
import { whatsappUrl } from "@/lib/phone";

export type MenuContent = {
  siteName: string;
  /** False while subjects are switched off for the website. */
  showSubjects?: boolean;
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
    subjects: c.subjects.some((s) => s.show_on_homepage || h.featuredSubjectIds.includes(s.id)),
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

const classLinks = (c: MenuContent): NavChild[] => (c.home?.classes ?? []).map((x) => link(`/courses?class=${encodeURIComponent(x.level)}`, x.level));

const AUTO: Record<string, { first: string; links: (c: MenuContent) => NavChild[] }> = {
  "/": { first: "Homepage", links: homeLinks },
  "/#classes": { first: "All classes", links: classLinks },
  "/courses": { first: "All courses", links: (c) => c.courses.map((x) => link(`/courses/${x.slug}`, x.title)) },
  "/subjects": { first: "All subjects", links: (c) => c.subjects.map((x) => link(`/courses?subject=${encodeURIComponent(x.slug)}`, x.title)) },
  "/pricing": { first: "All fees and plans", links: pricingLinks },
  "/about": { first: "About us", links: aboutLinks },
  "/contact": { first: "Contact page", links: contactLinks },
};

/** Links that make no sense while subjects are switched off. */
export const isSubjectLink = (href: string) => /^\/(subjects|#subjects|courses\?subject=)/.test(href);

/** Fills each menu item's dropdown from what is published. Links the admin typed always win, and "Automatic dropdown" off leaves it plain. */
export function withDropdowns(nav: Navigation, content: MenuContent): Navigation {
  const shown = (href: string) => content.showSubjects !== false || !isSubjectLink(href);
  const items = nav.items.filter((i) => shown(i.href)).map((i) => ({ ...i, children: i.children.filter((c) => shown(c.href)) }));
  return {
    ...nav,
    items: items.map((item) => {
      // The admin's own links are shown exactly as they left them.
      if (item.children.some((c) => c.enabled)) return item;
      const links = item.auto === false ? [] : autoLinks(item.href, content);
      return links.length ? { ...item, children: links } : item;
    }),
  };
}

/** The dropdown a menu item with this destination gets by itself. Empty when there is nothing to list. */
function autoLinks(href: string, content: MenuContent): NavChild[] {
  const auto = AUTO[href];
  const links = auto?.links(content).slice(0, MAX) ?? [];
  return links.length ? [link(href, auto.first), ...links] : [];
}

/** Shown in the editor, so the admin can see and take over what the website fills in. */
export const autoDropdowns = (content: MenuContent): Record<string, NavChild[]> =>
  Object.fromEntries(Object.keys(AUTO).map((href) => [href, autoLinks(href, content)]));

/** Every place on the website a button or menu item can lead to, for the pickers in the editor. */
export function destinations(content: MenuContent): DestinationGroup[] {
  const to = (links: NavChild[]) => links.map((l) => ({ value: l.href, label: l.label }));
  const all: DestinationGroup[] = [
    {
      label: "Pages",
      options: [
        { value: "/", label: "Homepage" },
        { value: "/courses", label: "Courses" },
        ...(content.showSubjects === false ? [] : [{ value: "/subjects", label: "Subjects" }]),
        { value: "/pricing", label: "Fees and plans" },
        { value: "/faculty", label: "Our teachers" },
        { value: "/about", label: "About us" },
        { value: "/contact", label: "Contact us" },
        { value: "/register", label: "Student registration" },
        { value: "/login", label: "Sign in" },
        { value: "/dashboard", label: "Student dashboard" },
      ],
    },
    { label: "Sections on the homepage", options: to(homeLinks(content)) },
    { label: "Classes", options: to(classLinks(content)) },
    { label: "Courses", options: to(AUTO["/courses"].links(content)) },
    { label: "Subjects", options: to(AUTO["/subjects"].links(content)) },
    { label: "Sections on other pages", options: to([...aboutLinks(content), ...pricingLinks(content), ...contactLinks(content)].filter((l) => l.href.includes("#"))) },
    { label: "Contact", options: to(contactLinks(content).filter((l) => !l.href.startsWith("/"))) },
  ];
  return all.filter((g) => g.options.length);
}
