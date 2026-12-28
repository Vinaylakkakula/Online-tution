import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { PreviewBanner } from "@/components/site/preview-banner";
import { RealtimeRefresh } from "@/components/site/realtime-refresh";
import { MotionLayer } from "@/components/motion/motion-layer";
import { getSiteChrome, isPreview } from "@/lib/cms/queries";

// Public pages are cached and rebuilt when content is published (see lib/cms/actions.ts).
// The time-based fallback keeps pages fresh even if an on-demand refresh is missed.
export const revalidate = 300;

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [{ settings, navigation, footer, contact }, preview] = await Promise.all([getSiteChrome(), isPreview()]);
  return (
    <>
      {preview && <PreviewBanner />}
      <SiteHeader navigation={navigation} settings={settings} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter footer={footer} settings={settings} contact={contact} />
      {!preview && <RealtimeRefresh />}
      <MotionLayer />
    </>
  );
}
