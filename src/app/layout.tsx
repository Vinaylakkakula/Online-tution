import type { Metadata, Viewport } from "next";
import { Lora, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { BrandProvider } from "@/context/brand-context";
import { AuthProvider } from "@/context/auth-context";
import { getDocument } from "@/lib/cms/queries";
import { isMode, isPalette, themeScript } from "@/lib/palettes";
import "./globals.css";

const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], display: "swap" });
// Only downloaded when chosen in Admin > Logo, colours & theme.
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], display: "swap", preload: false });
const HEADING = { lora: "var(--font-lora)", playfair: "var(--font-playfair)", jakarta: "var(--font-body)" } as const;

export const viewport: Viewport = { themeColor: "#2a1a10", width: "device-width", initialScale: 1 };

export async function generateMetadata(): Promise<Metadata> {
  const [seo, settings] = await Promise.all([getDocument("seo"), getDocument("website_settings")]);
  const siteName = settings?.siteName || "Triples Academy";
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
    icons: settings?.faviconUrl || settings?.logoUrl ? { icon: settings.faviconUrl || settings.logoUrl } : undefined,
  };
}

const hex = (v: string | undefined, d: string) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : d);

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getDocument("website_settings");
  const theme = settings?.theme;
  const brand = hex(theme?.brandColor, "#5b3418").toLowerCase();
  const gold = hex(theme?.goldColor, "#e3b35a").toLowerCase();
  // Only override the design tokens when the admin changed them, so the dark theme keeps its own values.
  // They belong to the original colour theme: a visitor who picks Blue gets blue buttons.
  const own =
    (brand !== "#5b3418" ? `--color-brand:${brand};--color-brand-dark:color-mix(in srgb,${brand} 82%,black);` : "") +
    (gold !== "#e3b35a" ? `--color-gold:${gold};--color-gold-light:color-mix(in srgb,${gold} 82%,white);` : "");
  const vars = { "--font-heading": HEADING[theme?.headingFont ?? "lora"] ?? HEADING.lora } as React.CSSProperties;
  return (
    <html lang="en" className={`${body.variable} ${lora.variable} ${playfair.variable} h-full antialiased`} style={vars} suppressHydrationWarning>
      <head>
        {own && <style dangerouslySetInnerHTML={{ __html: `:root:root:not([data-color]){${own}}` }} />}
        <script dangerouslySetInnerHTML={{ __html: themeScript(isMode(theme?.mode) ? theme.mode : "light", isPalette(theme?.color) ? theme.color : "chocolate") }} />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-surface text-ink">
        <AuthProvider>
          <BrandProvider value={{ name: settings?.siteName || "Triples Academy", logoUrl: settings?.logoUrl || undefined, logoIsLight: settings?.logoIsLight }}>{children}</BrandProvider>
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </body>
    </html>
  );
}
