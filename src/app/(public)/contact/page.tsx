import { getDocument } from "@/lib/cms/queries";
import { pageMetadata } from "@/lib/cms/seo";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { ContactDetails } from "@/components/site/contact-details";
import { ContactForm } from "@/components/site/contact-form";
import { cn } from "@/lib/utils";

export const revalidate = 300;

export async function generateMetadata() {
  return pageMetadata("contact", "/contact");
}

export default async function ContactPage() {
  const [contact, settings] = await Promise.all([getDocument("contact"), getDocument("website_settings")]);
  if (!contact) {
    return (
      <Section>
        <EmptyState title="This page is being updated" text="Please check back soon." />
      </Section>
    );
  }
  const hasDetails = !!(contact.email || contact.phone || contact.whatsapp || contact.address || contact.mapUrl || contact.officeHours.length);
  return (
    <>
      <PageHero eyebrow="Contact" title={contact.heading} intro={contact.intro} />
      <Section>
        <div className={cn("grid gap-10", hasDetails && contact.form.enabled && "lg:grid-cols-5")}>
          {hasDetails && (
            <div className="lg:col-span-2">
              <ContactDetails contact={contact} siteName={settings?.siteName ?? ""} />
            </div>
          )}
          {contact.form.enabled && (
            <div id="message" className="scroll-mt-24 rounded-3xl border border-slate-100 bg-surface p-6 shadow-lg shadow-slate-900/5 sm:p-8 lg:col-span-3">
              <ContactForm settings={contact.form} />
            </div>
          )}
          {!hasDetails && !contact.form.enabled && <EmptyState title="Contact details will be added soon" />}
        </div>
      </Section>
    </>
  );
}
