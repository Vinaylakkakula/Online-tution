import type { Metadata, Viewport } from "next";
import { Fredoka, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/context/auth-context";
import { getDocument } from "@/lib/cms/queries";
import "./globals.css";

const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const heading = Fredoka({ variable: "--font-heading", subsets: ["latin"], weight: ["500", "600", "700"], display: "swap" });

export const viewport: Viewport = { themeColor: "#2453d6", width: "device-width", initialScale: 1 };

export async function generateMetadata(): Promise<Metadata> {
  const [seo, settings] = await Promise.all([getDocument("seo"), getDocument("website_settings")]);
  const siteName = settings?.siteName || "DeepSiddhi Foundation";
  let metadataBase: URL | undefined;
  try {
    metadataBase = seo?.siteUrl ? new URL(seo.siteUrl) : undefined;
  } catch {
    metadataBase = undefined;
  }
  return {
    metadataBase,
    title: { default: seo?.defaultTitle || siteName, template: seo?.titleTemplate || `%s | ${siteName}` },
    description: seo?.defaultDescription || undefined,
    applicationName: siteName,
    icons: settings?.logoUrl ? { icon: settings.logoUrl } : undefined,
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-white text-ink">
        <AuthProvider>
          {children}
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </body>
    </html>
  );
}
