import type { Metadata, Viewport } from "next";
import { Lora, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/context/auth-context";
import { getDocument } from "@/lib/cms/queries";
import "./globals.css";

const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], display: "swap" });
// Only downloaded when chosen in Admin > Logo, colours & theme.
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], display: "swap", preload: false });
const HEADING = { lora: "var(--font-lora)", playfair: "var(--font-playfair)", jakarta: "var(--font-body)" } as const;

export const viewport: Viewport = { themeColor: "#2a1a10", width: "device-width", initialScale: 1 };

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
    icons: settings?.faviconUrl || settings?.logoUrl ? { icon: settings.faviconUrl || settings.logoUrl } : undefined,
  };
}

const hex = (v: string | undefined, d: string) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : d);

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await getDocument("website_settings"))?.theme;
  const mode = theme?.mode === "dark" || theme?.mode === "system" ? theme.mode : "light";
  const brand = hex(theme?.brandColor, "#5b3418").toLowerCase();
  const gold = hex(theme?.goldColor, "#e3b35a").toLowerCase();
  // Only override the design tokens when the admin changed them, so the dark theme keeps its own values.
  const vars = {
    "--font-heading": HEADING[theme?.headingFont ?? "lora"] ?? HEADING.lora,
    ...(brand !== "#5b3418" ? { "--color-brand": brand, "--color-brand-dark": `color-mix(in srgb, ${brand} 82%, black)` } : {}),
    ...(gold !== "#e3b35a" ? { "--color-gold": gold, "--color-gold-light": `color-mix(in srgb, ${gold} 82%, white)` } : {}),
  } as React.CSSProperties;
  // Runs before first paint so the page never flashes the wrong theme.
  const script = `try{var t=localStorage.getItem("theme")||"${mode}";if(t==="system")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;
  return (
    <html lang="en" className={`${body.variable} ${lora.variable} ${playfair.variable} h-full antialiased`} style={vars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-surface text-ink">
        <AuthProvider>
          {children}
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </body>
    </html>
  );
}
