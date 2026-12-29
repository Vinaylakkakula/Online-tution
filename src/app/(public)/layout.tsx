import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { PreviewBanner } from "@/components/site/preview-banner";
import { RealtimeRefresh } from "@/components/site/realtime-refresh";
import { MotionLayer } from "@/components/motion/motion-layer";
import { RegisterPopup } from "@/components/site/register-popup";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { getMenuContent, getSiteChrome, isPreview } from "@/lib/cms/queries";
import { isSubjectLink, withDropdowns } from "@/lib/cms/menu";

// Public pages are cached and rebuilt when content is published (see lib/cms/actions.ts).
// The time-based fallback keeps pages fresh even if an on-demand refresh is missed.
export const revalidate = 300;

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [{ settings, navigation, footer, contact }, preview, content] = await Promise.all([getSiteChrome(), isPreview(), getMenuContent()]);
  const menu = withDropdowns(navigation, content);
  const visibleFooter = settings.showSubjects === false ? { ...footer, columns: footer.columns.map((c) => ({ ...c, links: c.links.filter((l) => !isSubjectLink(l.href)) })) } : footer;
  return (
    <>
      {preview && <PreviewBanner />}
      <SiteHeader navigation={menu} settings={settings} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter footer={visibleFooter} settings={settings} contact={contact} />
      {contact?.whatsapp && <WhatsAppButton number={contact.whatsapp} siteName={settings.siteName} />}
      {!preview && settings.registerPopup !== false && <RegisterPopup />}
      {!preview && <RealtimeRefresh />}
      <MotionLayer />
    </>
  );
}
