import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { PreviewBanner } from "@/components/site/preview-banner";
import { RealtimeRefresh } from "@/components/site/realtime-refresh";
import { MotionLayer } from "@/components/motion/motion-layer";
import { RegisterPopup } from "@/components/site/register-popup";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { getCollection, getDocument, getSiteChrome, isPreview } from "@/lib/cms/queries";
import { withDropdowns } from "@/lib/cms/menu";

// Public pages are cached and rebuilt when content is published (see lib/cms/actions.ts).
// The time-based fallback keeps pages fresh even if an on-demand refresh is missed.
export const revalidate = 300;

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [{ settings, navigation, footer, contact }, preview] = await Promise.all([getSiteChrome(), isPreview()]);
  // The same data the pages use, so it is loaded once per request.
  const [home, about, courses, subjects, plans, faqs, team, achievements, testimonials] = await Promise.all([
    getDocument("homepage"),
    getDocument("about"),
    getCollection("courses"),
    getCollection("subjects"),
    getCollection("pricing_plans"),
    getCollection("faqs"),
    getCollection("team_members"),
    getCollection("achievements"),
    getCollection("testimonials"),
  ]);
  const menu = withDropdowns(navigation, { siteName: settings.siteName, home, about, contact, courses, subjects, plans, faqs, team, achievements, testimonials });
  return (
    <>
      {preview && <PreviewBanner />}
      <SiteHeader navigation={menu} settings={settings} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter footer={footer} settings={settings} contact={contact} />
      {contact?.whatsapp && <WhatsAppButton number={contact.whatsapp} siteName={settings.siteName} />}
      {!preview && settings.registerPopup !== false && <RegisterPopup />}
      {!preview && <RealtimeRefresh />}
      <MotionLayer />
    </>
  );
}
