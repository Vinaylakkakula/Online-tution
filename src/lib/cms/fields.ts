// Declarative field definitions used by BOTH the admin editor (to render forms)
// and the server actions (to sanitise and validate before saving/publishing).
// Keep this file free of React/JSX so it can be imported anywhere.

export type Option = { value: string; label: string };
export type OptionSource = "classes" | "courses" | "subjects";

type Base = {
  name: string;
  label: string;
  help?: string;
  required?: boolean;
  placeholder?: string;
  /** Show the field at half width in the editor grid. */
  half?: boolean;
};

export type Field =
  | (Base & { type: "text"; maxLength?: number; pattern?: "slug" })
  | (Base & { type: "textarea"; maxLength?: number; rows?: number })
  | (Base & { type: "url" | "email" | "tel" })
  | (Base & { type: "number"; min?: number; max?: number; step?: number; defaultValue?: number | null })
  | (Base & { type: "date" })
  | (Base & { type: "toggle" })
  | (Base & { type: "image"; folder: string })
  | (Base & { type: "select"; options?: Option[]; source?: OptionSource; allowEmpty?: boolean })
  | (Base & { type: "multiselect"; options?: Option[]; source?: OptionSource })
  | (Base & { type: "tags"; maxItems?: number })
  | (Base & { type: "link" })
  | (Base & { type: "group"; fields: Field[] })
  | (Base & {
      type: "list";
      fields: Field[];
      itemTitle?: string;
      addLabel?: string;
      maxItems?: number;
      /** Items can be reordered/toggled but not added or removed (e.g. homepage sections). */
      fixed?: boolean;
    });

export const ICON_OPTIONS: Option[] = [
  "book", "calculator", "flask", "atom", "beaker", "leaf", "globe", "pen", "lightbulb", "target",
  "users", "shield", "video", "file", "check", "calendar", "graduation", "star", "heart", "rocket",
  "puzzle", "clock", "message", "award", "sparkles", "brain", "palette", "music", "laptop",
].map((v) => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }));

export const COLOUR_OPTIONS: Option[] = ["blue", "teal", "purple", "yellow", "green", "pink", "orange", "sky"].map(
  (v) => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) })
);

export const BACKGROUND_OPTIONS: Option[] = [
  { value: "white", label: "White" },
  { value: "sky", label: "Sky blue (pastel)" },
  { value: "mint", label: "Mint (pastel)" },
  { value: "lavender", label: "Lavender (pastel)" },
  { value: "sun", label: "Soft yellow (pastel)" },
  { value: "peach", label: "Peach (pastel)" },
  { value: "blue", label: "Deep blue" },
];

export const SECTION_LABELS: Record<string, string> = {
  hero: "Hero banner",
  stats: "Statistics",
  classes: "Explore classes",
  subjects: "Explore subjects",
  courses: "Featured courses",
  why: "Why choose us",
  how: "How learning works",
  features: "Interactive learning features",
  methodology: "Teaching methodology",
  faculty: "Faculty introduction",
  achievements: "Student achievements",
  testimonials: "Parent feedback",
  pricing: "Pricing and enrollment",
  faq: "Frequently asked questions",
  contact: "Contact / enroll call to action",
};

const iconCard: Field[] = [
  { type: "select", name: "icon", label: "Icon", options: ICON_OPTIONS, half: true },
  { type: "text", name: "title", label: "Title", required: true, half: true, maxLength: 80 },
  { type: "textarea", name: "description", label: "Description", rows: 2, maxLength: 300 },
];
const step: Field[] = [
  { type: "text", name: "title", label: "Title", required: true, maxLength: 80 },
  { type: "textarea", name: "description", label: "Description", rows: 2, maxLength: 300 },
];

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
export type DocumentEditorConfig = {
  key: string;
  title: string;
  description: string;
  previewPath: string;
  fields: Field[];
};

export const DOCUMENT_CONFIGS: Record<string, DocumentEditorConfig> = {
  website_settings: {
    key: "website_settings",
    title: "Logo & site name",
    description: "Website name, tagline and logo shown in the header, footer and browser tab.",
    previewPath: "/",
    fields: [
      { type: "text", name: "siteName", label: "Website name", required: true, maxLength: 80 },
      { type: "text", name: "tagline", label: "Tagline", maxLength: 120 },
      { type: "image", name: "logoUrl", label: "Logo", folder: "branding", help: "Square or wide PNG/WebP with a transparent background works best. Leave empty to use the built-in mark." },
      { type: "text", name: "logoAlt", label: "Logo description (for screen readers)", maxLength: 120 },
    ],
  },
  homepage: {
    key: "homepage",
    title: "Homepage",
    description: "Hero banner, statistics, highlights and the order, visibility and colour of every homepage section.",
    previewPath: "/",
    fields: [
      {
        type: "group",
        name: "hero",
        label: "Hero banner",
        fields: [
          { type: "text", name: "eyebrow", label: "Small label above the heading", maxLength: 80 },
          { type: "text", name: "heading", label: "Heading", required: true, maxLength: 90, half: true },
          { type: "text", name: "highlight", label: "Highlighted words (shown in colour after the heading)", maxLength: 60, half: true },
          { type: "text", name: "subtitle", label: "Subtitle", maxLength: 160 },
          { type: "textarea", name: "description", label: "Description", rows: 3, maxLength: 400 },
          { type: "image", name: "imageUrl", label: "Banner illustration / image", folder: "homepage", help: "Leave empty to show the built-in learning illustration." },
          { type: "text", name: "imageAlt", label: "Image description", maxLength: 140 },
          { type: "link", name: "primaryCta", label: "Primary button", required: true, half: true },
          { type: "link", name: "secondaryCta", label: "Secondary button", half: true },
          {
            type: "list",
            name: "trustIndicators",
            label: "Trust indicators",
            itemTitle: "label",
            maxItems: 4,
            addLabel: "Add indicator",
            fields: [
              { type: "select", name: "icon", label: "Icon", options: ICON_OPTIONS, half: true },
              { type: "text", name: "label", label: "Text", required: true, maxLength: 60, half: true },
            ],
          },
        ],
      },
      {
        type: "list",
        name: "stats",
        label: "Statistics (student and course numbers)",
        help: "Only add real, verifiable numbers. The section is hidden while this list is empty.",
        itemTitle: "label",
        maxItems: 6,
        addLabel: "Add statistic",
        fields: [
          { type: "text", name: "value", label: "Number", required: true, maxLength: 20, half: true, placeholder: "e.g. 120+" },
          { type: "text", name: "label", label: "Label", required: true, maxLength: 60, half: true, placeholder: "e.g. Students enrolled" },
          { type: "text", name: "note", label: "Note (optional, e.g. 'as of March 2027')", maxLength: 80 },
        ],
      },
      {
        type: "list",
        name: "classes",
        label: "Explore classes cards",
        itemTitle: "level",
        maxItems: 8,
        addLabel: "Add class",
        fields: [
          { type: "text", name: "level", label: "Class", required: true, maxLength: 30, half: true },
          { type: "text", name: "tagline", label: "Tagline", maxLength: 80, half: true },
        ],
      },
      { type: "multiselect", name: "featuredSubjectIds", label: "Featured subjects", source: "subjects", help: "Leave empty to show every published subject marked 'show on homepage'." },
      { type: "multiselect", name: "featuredCourseIds", label: "Featured courses", source: "courses", help: "Leave empty to show published courses marked 'featured'." },
      { type: "list", name: "whyChoose", label: "Why choose us (learning highlights)", itemTitle: "title", maxItems: 8, addLabel: "Add highlight", fields: iconCard },
      { type: "list", name: "howItWorks", label: "How learning works (steps)", itemTitle: "title", maxItems: 6, addLabel: "Add step", fields: step },
      { type: "list", name: "features", label: "Interactive learning features", itemTitle: "title", maxItems: 8, addLabel: "Add feature", fields: iconCard },
      { type: "list", name: "methodology", label: "Teaching methodology", itemTitle: "title", maxItems: 6, addLabel: "Add step", fields: step },
      {
        type: "group",
        name: "enroll",
        label: "Enrollment call to action",
        fields: [
          { type: "text", name: "heading", label: "Heading", required: true, maxLength: 90 },
          { type: "textarea", name: "text", label: "Text", rows: 2, maxLength: 300 },
          { type: "link", name: "primaryCta", label: "Primary button", half: true },
          { type: "link", name: "secondaryCta", label: "Secondary button", half: true },
        ],
      },
      {
        type: "list",
        name: "sections",
        label: "Homepage sections: order, visibility and background",
        help: "Use the arrows to reorder. Switch a section off to hide it.",
        itemTitle: "key",
        fixed: true,
        fields: [
          { type: "toggle", name: "enabled", label: "Visible", half: true },
          { type: "select", name: "background", label: "Background colour", options: BACKGROUND_OPTIONS, half: true },
          { type: "text", name: "title", label: "Section heading", maxLength: 90 },
          { type: "text", name: "subtitle", label: "Section subheading", maxLength: 200 },
        ],
      },
    ],
  },
  navigation: {
    key: "navigation",
    title: "Navigation menu",
    description: "Menu links, dropdowns, their order and which appear on mobile.",
    previewPath: "/",
    fields: [
      {
        type: "list",
        name: "items",
        label: "Menu items",
        itemTitle: "label",
        maxItems: 10,
        addLabel: "Add menu item",
        fields: [
          { type: "text", name: "label", label: "Label", required: true, maxLength: 30, half: true },
          { type: "url", name: "href", label: "Destination (e.g. /courses)", required: true, half: true },
          { type: "toggle", name: "enabled", label: "Enabled", half: true },
          { type: "toggle", name: "showOnMobile", label: "Show on mobile", half: true },
          {
            type: "list",
            name: "children",
            label: "Dropdown links (optional)",
            itemTitle: "label",
            maxItems: 10,
            addLabel: "Add dropdown link",
            fields: [
              { type: "text", name: "label", label: "Label", required: true, maxLength: 40, half: true },
              { type: "url", name: "href", label: "Destination", required: true, half: true },
              { type: "toggle", name: "enabled", label: "Enabled" },
            ],
          },
        ],
      },
      {
        type: "group",
        name: "signIn",
        label: "Sign in button",
        fields: [
          { type: "text", name: "label", label: "Label", required: true, half: true, maxLength: 30 },
          { type: "url", name: "href", label: "Destination", required: true, half: true },
          { type: "toggle", name: "enabled", label: "Show" },
        ],
      },
      {
        type: "group",
        name: "register",
        label: "Registration button",
        fields: [
          { type: "text", name: "label", label: "Label", required: true, half: true, maxLength: 30 },
          { type: "url", name: "href", label: "Destination", required: true, half: true },
          { type: "toggle", name: "enabled", label: "Show" },
        ],
      },
    ],
  },
  about: {
    key: "about",
    title: "About Us",
    description: "Introduction, mission, vision, philosophy and teaching methodology.",
    previewPath: "/about",
    fields: [
      { type: "text", name: "heading", label: "Page heading", required: true, maxLength: 90 },
      { type: "textarea", name: "intro", label: "Institution introduction", required: true, rows: 4, maxLength: 1500 },
      { type: "image", name: "imageUrl", label: "Image", folder: "about" },
      { type: "text", name: "imageAlt", label: "Image description", maxLength: 140 },
      { type: "textarea", name: "mission", label: "Mission", rows: 3, maxLength: 800, half: true },
      { type: "textarea", name: "vision", label: "Vision", rows: 3, maxLength: 800, half: true },
      { type: "textarea", name: "philosophy", label: "Educational philosophy", rows: 3, maxLength: 1200 },
      { type: "list", name: "methodology", label: "Teaching methodology", itemTitle: "title", maxItems: 8, addLabel: "Add point", fields: step },
      { type: "textarea", name: "foundation", label: "Foundation information (registration, history, trustees, etc.)", rows: 4, maxLength: 2000 },
      { type: "toggle", name: "showTeam", label: "Show team members (from Team & Faculty)", half: true },
      { type: "toggle", name: "showAchievements", label: "Show achievements (from Achievements)", half: true },
    ],
  },
  contact: {
    key: "contact",
    title: "Contact page",
    description: "Email, phone, WhatsApp, address, map, office timings, social links and the contact form.",
    previewPath: "/contact",
    fields: [
      { type: "text", name: "heading", label: "Page heading", required: true, maxLength: 90 },
      { type: "textarea", name: "intro", label: "Introduction", rows: 2, maxLength: 400 },
      { type: "email", name: "email", label: "Contact email", half: true },
      { type: "tel", name: "phone", label: "Phone number", half: true },
      { type: "tel", name: "whatsapp", label: "WhatsApp number (with country code)", half: true },
      { type: "url", name: "mapUrl", label: "Google Maps link", half: true },
      { type: "textarea", name: "address", label: "Address", rows: 2, maxLength: 400 },
      {
        type: "list",
        name: "officeHours",
        label: "Office timings",
        itemTitle: "days",
        maxItems: 7,
        addLabel: "Add timing",
        fields: [
          { type: "text", name: "days", label: "Days", required: true, half: true, placeholder: "Monday to Friday", maxLength: 60 },
          { type: "text", name: "hours", label: "Hours", required: true, half: true, placeholder: "10:00 AM to 6:00 PM", maxLength: 60 },
        ],
      },
      {
        type: "group",
        name: "social",
        label: "Social media links",
        fields: [
          { type: "url", name: "facebook", label: "Facebook", half: true },
          { type: "url", name: "instagram", label: "Instagram", half: true },
          { type: "url", name: "youtube", label: "YouTube", half: true },
          { type: "url", name: "linkedin", label: "LinkedIn", half: true },
          { type: "url", name: "x", label: "X (Twitter)", half: true },
        ],
      },
      {
        type: "group",
        name: "form",
        label: "Contact form settings",
        fields: [
          { type: "toggle", name: "enabled", label: "Show the contact form", half: true },
          { type: "toggle", name: "showPhone", label: "Ask for phone number", half: true },
          { type: "toggle", name: "showClass", label: "Ask for student's class", half: true },
          { type: "text", name: "heading", label: "Form heading", maxLength: 80 },
          { type: "textarea", name: "successMessage", label: "Message shown after sending", rows: 2, maxLength: 300, required: true },
        ],
      },
    ],
  },
  footer: {
    key: "footer",
    title: "Footer",
    description: "Footer description, quick-link columns, legal links and copyright.",
    previewPath: "/",
    fields: [
      { type: "image", name: "logoUrl", label: "Footer logo (optional, defaults to the site logo)", folder: "branding" },
      { type: "textarea", name: "description", label: "Footer description", rows: 2, maxLength: 300 },
      {
        type: "list",
        name: "columns",
        label: "Quick-link columns",
        itemTitle: "title",
        maxItems: 4,
        addLabel: "Add column",
        fields: [
          { type: "text", name: "title", label: "Column title", required: true, maxLength: 40 },
          {
            type: "list",
            name: "links",
            label: "Links",
            itemTitle: "label",
            maxItems: 8,
            addLabel: "Add link",
            fields: [
              { type: "text", name: "label", label: "Label", required: true, half: true, maxLength: 40 },
              { type: "url", name: "href", label: "Destination", required: true, half: true },
            ],
          },
        ],
      },
      {
        type: "list",
        name: "legalLinks",
        label: "Legal links (privacy policy, terms, ...)",
        itemTitle: "label",
        maxItems: 6,
        addLabel: "Add legal link",
        fields: [
          { type: "text", name: "label", label: "Label", required: true, half: true, maxLength: 40 },
          { type: "url", name: "href", label: "Destination", required: true, half: true },
        ],
      },
      { type: "text", name: "copyright", label: "Copyright text ({year} becomes the current year)", maxLength: 160 },
      { type: "toggle", name: "showContact", label: "Show contact details (from Contact page)", half: true },
      { type: "toggle", name: "showSocial", label: "Show social links (from Contact page)", half: true },
    ],
  },
  seo: {
    key: "seo",
    title: "SEO & sharing",
    description: "Page titles, descriptions, keywords, sharing images and canonical URLs.",
    previewPath: "/",
    fields: [
      { type: "url", name: "siteUrl", label: "Website address (used for canonical URLs)", required: true },
      { type: "text", name: "defaultTitle", label: "Default page title", required: true, maxLength: 70 },
      { type: "text", name: "titleTemplate", label: "Title template (%s = page title)", maxLength: 80 },
      { type: "textarea", name: "defaultDescription", label: "Default meta description", rows: 2, maxLength: 170 },
      { type: "text", name: "keywords", label: "Keywords (comma separated)", maxLength: 300 },
      { type: "image", name: "ogImageUrl", label: "Default social sharing image (1200 x 630)", folder: "seo" },
      {
        type: "group",
        name: "pages",
        label: "Per page",
        fields: (["home", "courses", "subjects", "pricing", "about", "contact", "faculty"] as const).map(
          (p): Field => ({
            type: "group",
            name: p,
            label: p.charAt(0).toUpperCase() + p.slice(1) + " page",
            fields: [
              { type: "text", name: "title", label: "Title", maxLength: 70, half: true },
              { type: "url", name: "canonical", label: "Canonical URL (optional)", half: true },
              { type: "textarea", name: "description", label: "Meta / sharing description", rows: 2, maxLength: 170 },
              { type: "image", name: "ogImageUrl", label: "Sharing image (optional)", folder: "seo" },
            ],
          })
        ),
      },
    ],
  },
};

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------
export type CollectionEditorConfig = {
  table: string;
  title: string;
  singular: string;
  description: string;
  previewPath: string;
  titleField: string;
  subtitleField?: string;
  imageField?: string;
  fields: Field[];
  defaults: Record<string, unknown>;
  /** Extra rules checked before saving/publishing. Return messages for problems. */
  check?: (row: Record<string, unknown>) => string[];
};

const classOpts = { source: "classes" as const };

export const COLLECTION_CONFIGS: Record<string, CollectionEditorConfig> = {
  courses: {
    table: "courses",
    title: "Courses",
    singular: "course",
    description: "Courses shown on the Courses page, homepage and pricing.",
    previewPath: "/courses",
    titleField: "title",
    subtitleField: "short_description",
    imageField: "thumbnail_url",
    defaults: { title: "", slug: "", description: "", target_class: [], subject_ids: [], price: 0, fee_period: "month", highlights: [], is_featured: false, sort_order: 0 },
    fields: [
      { type: "text", name: "title", label: "Course name", required: true, maxLength: 120, half: true },
      { type: "text", name: "slug", label: "URL name", required: true, pattern: "slug", maxLength: 80, half: true, help: "Lower-case letters, numbers and dashes, e.g. class-8-maths" },
      { type: "text", name: "short_description", label: "Short description (cards)", maxLength: 160 },
      { type: "textarea", name: "description", label: "Full description", required: true, rows: 5, maxLength: 4000 },
      { type: "image", name: "thumbnail_url", label: "Course image", folder: "courses" },
      { type: "text", name: "image_alt", label: "Image description", maxLength: 140 },
      { type: "multiselect", name: "target_class", label: "Class levels", required: true, ...classOpts },
      { type: "multiselect", name: "subject_ids", label: "Subjects in this course", source: "subjects" },
      { type: "number", name: "price", label: "Fee (INR). 0 = 'contact us for fees'", min: 0, step: 1, defaultValue: 0, half: true },
      { type: "number", name: "discounted_price", label: "Offer fee (optional, real offers only)", min: 0, step: 1, half: true },
      {
        type: "select",
        name: "fee_period",
        label: "Fee is charged per",
        half: true,
        options: [
          { value: "month", label: "Month" },
          { value: "quarter", label: "Quarter" },
          { value: "year", label: "Year" },
          { value: "course", label: "Whole course" },
        ],
      },
      { type: "text", name: "duration_label", label: "Duration (e.g. 12 months, Academic year)", maxLength: 60, half: true },
      { type: "tags", name: "highlights", label: "Highlights", maxItems: 8 },
      { type: "toggle", name: "is_featured", label: "Feature on homepage", half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
    ],
    check: (r) => {
      const out: string[] = [];
      const price = Number(r.price ?? 0);
      if (r.discounted_price != null && Number(r.discounted_price) > price) out.push("Offer fee cannot be higher than the fee.");
      if (r.discounted_price != null && price === 0) out.push("Set the fee before adding an offer fee.");
      return out;
    },
  },
  subjects: {
    table: "subjects",
    title: "Subjects",
    singular: "subject",
    description: "Subjects shown on the Subjects page and homepage. Link subjects to courses from the course editor.",
    previewPath: "/subjects",
    titleField: "title",
    subtitleField: "description",
    imageField: "image_url",
    defaults: { title: "", slug: "", description: "", icon: "book", colour: "blue", class_levels: [], show_on_homepage: true, sort_order: 0 },
    fields: [
      { type: "text", name: "title", label: "Subject name", required: true, maxLength: 80, half: true },
      { type: "text", name: "slug", label: "URL name", required: true, pattern: "slug", maxLength: 80, half: true },
      { type: "textarea", name: "description", label: "Description", rows: 3, maxLength: 600, required: true },
      { type: "select", name: "icon", label: "Icon", options: ICON_OPTIONS, half: true },
      { type: "select", name: "colour", label: "Colour", options: COLOUR_OPTIONS, half: true },
      { type: "image", name: "image_url", label: "Subject image (optional, replaces the icon)", folder: "subjects" },
      { type: "multiselect", name: "class_levels", label: "Classes", required: true, ...classOpts },
      { type: "toggle", name: "show_on_homepage", label: "Show on homepage", half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
    ],
  },
  pricing_plans: {
    table: "pricing_plans",
    title: "Pricing & discounts",
    singular: "pricing plan",
    description: "Fee plans shown on the Pricing page and homepage.",
    previewPath: "/pricing",
    titleField: "name",
    subtitleField: "description",
    defaults: { name: "", price: 0, billing_period: "month", discount_type: "none", discount_value: 0, class_levels: [], features: [], cta_label: "Enroll now", cta_href: "/register", is_featured: false, sort_order: 0 },
    fields: [
      { type: "text", name: "name", label: "Plan name", required: true, maxLength: 120 },
      { type: "textarea", name: "description", label: "Description", rows: 2, maxLength: 400 },
      { type: "select", name: "course_id", label: "Course (for course-wise fees)", source: "courses", allowEmpty: true, half: true },
      { type: "multiselect", name: "class_levels", label: "Classes", ...classOpts, half: true },
      { type: "number", name: "price", label: "Fee (INR)", required: true, min: 0, step: 1, defaultValue: 0, half: true },
      {
        type: "select",
        name: "billing_period",
        label: "Billing period",
        half: true,
        options: [
          { value: "month", label: "Per month" },
          { value: "quarter", label: "Per quarter" },
          { value: "half_year", label: "Per 6 months" },
          { value: "year", label: "Per year" },
          { value: "course", label: "Whole course" },
          { value: "one_time", label: "One-time" },
        ],
      },
      { type: "text", name: "validity_label", label: "Validity (e.g. Valid for the 2027-28 academic year)", maxLength: 120 },
      {
        type: "select",
        name: "discount_type",
        label: "Discount",
        half: true,
        options: [
          { value: "none", label: "No discount" },
          { value: "percent", label: "Percentage" },
          { value: "amount", label: "Fixed amount (INR)" },
        ],
      },
      { type: "number", name: "discount_value", label: "Discount value", min: 0, step: 1, defaultValue: 0, half: true },
      { type: "text", name: "discount_label", label: "Discount label (e.g. Sibling discount)", maxLength: 80 },
      { type: "date", name: "discount_starts_on", label: "Discount starts", half: true },
      { type: "date", name: "discount_ends_on", label: "Discount ends", half: true },
      { type: "tags", name: "features", label: "Included features", maxItems: 12 },
      { type: "text", name: "cta_label", label: "Button text", maxLength: 40, half: true },
      { type: "url", name: "cta_href", label: "Button destination", half: true },
      { type: "toggle", name: "is_featured", label: "Highlight this plan", half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
    ],
    check: (r) => {
      const out: string[] = [];
      const price = Number(r.price ?? 0);
      const val = Number(r.discount_value ?? 0);
      if (r.discount_type === "percent" && val > 100) out.push("A percentage discount cannot exceed 100%.");
      if (r.discount_type === "amount" && val > price) out.push("The discount cannot be larger than the fee.");
      if (r.discount_type !== "none" && val <= 0) out.push("Enter a discount value, or choose 'No discount'.");
      if (r.discount_starts_on && r.discount_ends_on && String(r.discount_ends_on) < String(r.discount_starts_on))
        out.push("Discount end date must be after the start date.");
      return out;
    },
  },
  testimonials: {
    table: "testimonials",
    title: "Testimonials",
    singular: "testimonial",
    description: "Parent and student feedback. Only approved testimonials appear on the website.",
    previewPath: "/",
    titleField: "author_name",
    subtitleField: "quote",
    imageField: "photo_url",
    defaults: { author_name: "", quote: "", is_approved: false, photo_consent: false, show_on_homepage: true, sort_order: 0 },
    fields: [
      { type: "text", name: "author_name", label: "Name", required: true, maxLength: 120, half: true },
      { type: "text", name: "author_role", label: "Relation (e.g. Parent of a Class 8 student)", maxLength: 120, half: true },
      { type: "textarea", name: "quote", label: "Feedback (as written by the person)", required: true, rows: 4, maxLength: 1200 },
      {
        type: "select",
        name: "rating",
        label: "Rating",
        allowEmpty: true,
        half: true,
        options: ["5", "4", "3", "2", "1"].map((v) => ({ value: v, label: `${v} star${v === "1" ? "" : "s"}` })),
      },
      { type: "toggle", name: "is_approved", label: "Approved: genuine and permission given to publish", half: true },
      { type: "toggle", name: "photo_consent", label: "Consent received to show a photo", half: true },
      { type: "image", name: "photo_url", label: "Photo (only with consent)", folder: "testimonials" },
      { type: "toggle", name: "show_on_homepage", label: "Show on homepage", half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
    ],
    check: (r) => {
      const out: string[] = [];
      if (r.photo_url && !r.photo_consent) out.push("Remove the photo or confirm that consent was received.");
      return out;
    },
  },
  achievements: {
    table: "achievements",
    title: "Achievements",
    singular: "achievement",
    description: "Real, verified student achievements.",
    previewPath: "/about",
    titleField: "title",
    subtitleField: "student_name",
    imageField: "image_url",
    defaults: { title: "", image_consent: false, show_on_homepage: true, sort_order: 0 },
    fields: [
      { type: "text", name: "title", label: "Achievement", required: true, maxLength: 160 },
      { type: "textarea", name: "description", label: "Details", rows: 3, maxLength: 800 },
      { type: "text", name: "student_name", label: "Student name (only with permission)", maxLength: 120, half: true },
      { type: "select", name: "class_level", label: "Class", source: "classes", allowEmpty: true, half: true },
      { type: "date", name: "achieved_on", label: "Date", half: true },
      { type: "toggle", name: "image_consent", label: "Consent received to show an image", half: true },
      { type: "image", name: "image_url", label: "Image (only with consent)", folder: "achievements" },
      { type: "toggle", name: "show_on_homepage", label: "Show on homepage", half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
    ],
    check: (r) => (r.image_url && !r.image_consent ? ["Remove the image or confirm that consent was received."] : []),
  },
  faqs: {
    table: "faqs",
    title: "FAQs",
    singular: "question",
    description: "Frequently asked questions shown on the homepage.",
    previewPath: "/",
    titleField: "question",
    subtitleField: "answer",
    defaults: { question: "", answer: "", category: "General", show_on_homepage: true, sort_order: 0 },
    fields: [
      { type: "text", name: "question", label: "Question", required: true, maxLength: 300 },
      { type: "textarea", name: "answer", label: "Answer", required: true, rows: 4, maxLength: 3000 },
      { type: "text", name: "category", label: "Category", maxLength: 40, half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
      { type: "toggle", name: "show_on_homepage", label: "Show on homepage" },
    ],
  },
  team_members: {
    table: "team_members",
    title: "Team & faculty",
    singular: "team member",
    description: "Teachers and team shown on the homepage, About and Faculty pages.",
    previewPath: "/faculty",
    titleField: "full_name",
    subtitleField: "role_title",
    imageField: "photo_url",
    defaults: { full_name: "", subjects: [], show_on_homepage: true, sort_order: 0 },
    fields: [
      { type: "text", name: "full_name", label: "Name", required: true, maxLength: 120, half: true },
      { type: "text", name: "role_title", label: "Role (e.g. Mathematics teacher)", maxLength: 120, half: true },
      { type: "text", name: "qualification", label: "Qualification", maxLength: 160 },
      { type: "tags", name: "subjects", label: "Subjects", maxItems: 8 },
      { type: "textarea", name: "bio", label: "Short introduction", rows: 3, maxLength: 800 },
      { type: "image", name: "photo_url", label: "Photo", folder: "team" },
      { type: "toggle", name: "show_on_homepage", label: "Show on homepage", half: true },
      { type: "number", name: "sort_order", label: "Display order", step: 1, defaultValue: 0, half: true },
    ],
  },
};

export const CLASS_OPTIONS: Option[] = ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10"].map((c) => ({ value: c, label: c }));
