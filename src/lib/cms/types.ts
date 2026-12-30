// Shared types for the website CMS. Documents are stored as JSON in
// public.site_content (published) and public.cms_drafts (unpublished).

import type { HeroBanner } from "@/lib/hero/types";
import type { PaletteId } from "@/lib/palettes";

export type CmsLink = { label: string; href: string };
export type IconCard = { icon: string; title: string; description: string };
export type Step = { title: string; description: string };

export type WebsiteSettings = {
  siteName: string;
  tagline: string;
  logoUrl: string;
  logoAlt: string;
  /** The uploaded logo is white or pale, so it needs a coloured plate behind it. */
  logoIsLight?: boolean;
  /** Offer the registration form when someone opens the website. Missing means on. */
  registerPopup?: boolean;
  /** Off removes subjects from the whole public website. Missing means on. */
  showSubjects?: boolean;
  faviconUrl: string;
  theme: { mode: "light" | "dark" | "system"; color?: PaletteId; headingFont: "lora" | "playfair" | "jakarta"; brandColor: string; goldColor: string };
};

export type NavChild = { id: string; label: string; href: string; enabled: boolean };
export type NavItem = {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
  showOnMobile: boolean;
  /** Fill the dropdown from published content when no links are typed. Missing means on. */
  auto?: boolean;
  children: NavChild[];
};
export type Navigation = {
  items: NavItem[];
  signIn: CmsLink & { enabled: boolean };
  register: CmsLink & { enabled: boolean };
};

export const SECTION_KEYS = [
  "hero",
  "stats",
  "classes",
  "subjects",
  "courses",
  "why",
  "how",
  "features",
  "methodology",
  "faculty",
  "achievements",
  "testimonials",
  "pricing",
  "faq",
  "contact",
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const BACKGROUNDS = ["white", "sky", "mint", "lavender", "sun", "peach", "blue"] as const;
export type Background = (typeof BACKGROUNDS)[number];

export type HomeSection = {
  key: SectionKey;
  enabled: boolean;
  background: Background;
  title: string;
  subtitle: string;
};

export type Homepage = {
  hero: {
    eyebrow: string;
    heading: string;
    highlight: string;
    subtitle: string;
    description: string;
    imageUrl: string;
    imageAlt: string;
    primaryCta: CmsLink;
    secondaryCta: CmsLink;
  };
  /** The strip of short facts under the banner. */
  trust: { show: boolean; items: { icon: string; label: string; note?: string; href?: string }[] };
  stats: { value: string; label: string; note: string }[];
  classes: { level: string; tagline: string }[];
  whyChoose: IconCard[];
  howItWorks: Step[];
  features: IconCard[];
  methodology: Step[];
  featuredCourseIds: string[];
  featuredSubjectIds: string[];
  enroll: { heading: string; text: string; primaryCta: CmsLink; secondaryCta: CmsLink };
  sections: HomeSection[];
  slideshow: { intervalSeconds: number; transition: "fade" | "slide" | "zoom" };
};

export type About = {
  heading: string;
  intro: string;
  imageUrl: string;
  imageAlt: string;
  mission: string;
  vision: string;
  philosophy: string;
  methodology: Step[];
  foundation: string;
  showTeam: boolean;
  showAchievements: boolean;
};

export type Contact = {
  heading: string;
  intro: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  mapUrl: string;
  officeHours: { days: string; hours: string }[];
  social: { facebook: string; instagram: string; youtube: string; linkedin: string; x: string };
  form: { enabled: boolean; heading: string; successMessage: string; showPhone: boolean; showClass: boolean };
};

export type Footer = {
  logoUrl: string;
  description: string;
  columns: { title: string; links: CmsLink[] }[];
  legalLinks: CmsLink[];
  copyright: string;
  showContact: boolean;
  showSocial: boolean;
};

export const SEO_PAGES = ["home", "courses", "subjects", "pricing", "about", "contact", "faculty"] as const;
export type SeoPage = (typeof SEO_PAGES)[number];
export type SeoPageMeta = { title: string; description: string; ogImageUrl: string; canonical: string };
export type Seo = {
  siteUrl: string;
  titleTemplate: string;
  defaultTitle: string;
  defaultDescription: string;
  keywords: string;
  ogImageUrl: string;
  pages: Record<SeoPage, SeoPageMeta>;
};

export type DocumentMap = {
  website_settings: WebsiteSettings;
  homepage: Homepage;
  navigation: Navigation;
  about: About;
  contact: Contact;
  footer: Footer;
  seo: Seo;
};
export type DocumentKey = keyof DocumentMap;
export const DOCUMENT_KEYS: DocumentKey[] = [
  "website_settings",
  "homepage",
  "navigation",
  "about",
  "contact",
  "footer",
  "seo",
];

export type CmsStatus = "draft" | "published" | "archived";

type CollectionBase = {
  id: string;
  status: CmsStatus;
  sort_order: number;
  published_at?: string | null;
  updated_at?: string | null;
};

export type Course = CollectionBase & {
  title: string;
  slug: string;
  description: string;
  short_description: string | null;
  thumbnail_url: string | null;
  image_alt: string | null;
  target_class: string[];
  subject_ids: string[];
  /** Off hides the subjects of this course. Missing means on. */
  show_subjects?: boolean;
  price: number;
  discounted_price: number | null;
  fee_period: "month" | "quarter" | "year" | "course";
  duration_label: string | null;
  highlights: string[];
  is_featured: boolean;
};

export type Subject = CollectionBase & {
  title: string;
  slug: string;
  description: string | null;
  icon: string;
  colour: string;
  image_url: string | null;
  class_levels: string[];
  show_on_homepage: boolean;
};

export type PricingPlan = CollectionBase & {
  name: string;
  description: string | null;
  course_id: string | null;
  class_levels: string[];
  price: number;
  currency: string;
  billing_period: "month" | "quarter" | "half_year" | "year" | "custom" | "course" | "one_time";
  duration_days: number | null;
  is_purchasable: boolean;
  validity_label: string | null;
  discount_type: "none" | "percent" | "amount";
  discount_value: number;
  discount_label: string | null;
  discount_starts_on: string | null;
  discount_ends_on: string | null;
  features: string[];
  cta_label: string;
  cta_href: string;
  is_featured: boolean;
};

export type Testimonial = CollectionBase & {
  author_name: string;
  author_role: string | null;
  quote: string;
  rating: number | null;
  photo_url: string | null;
  photo_consent: boolean;
  is_approved: boolean;
  show_on_homepage: boolean;
};

export type Achievement = CollectionBase & {
  title: string;
  description: string | null;
  student_name: string | null;
  class_level: string | null;
  achieved_on: string | null;
  image_url: string | null;
  image_consent: boolean;
  show_on_homepage: boolean;
};

export type Faq = CollectionBase & {
  question: string;
  answer: string;
  category: string;
  show_on_homepage: boolean;
};

export type TeamMember = CollectionBase & {
  full_name: string;
  role_title: string | null;
  qualification: string | null;
  subjects: string[];
  bio: string | null;
  photo_url: string | null;
  show_on_homepage: boolean;
};

export type HomepageBanner = CollectionBase & Omit<HeroBanner, "id" | "sort_order">;

export type CollectionMap = {
  courses: Course;
  subjects: Subject;
  pricing_plans: PricingPlan;
  testimonials: Testimonial;
  achievements: Achievement;
  faqs: Faq;
  team_members: TeamMember;
  homepage_banners: HomepageBanner;
};
export type CollectionKey = keyof CollectionMap;
export const COLLECTION_KEYS: CollectionKey[] = [
  "courses",
  "subjects",
  "pricing_plans",
  "testimonials",
  "achievements",
  "faqs",
  "team_members",
  "homepage_banners",
];

export type EntityType = "document" | CollectionKey;

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string; details?: string[] };

export const CLASS_LEVELS = ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10"] as const;
