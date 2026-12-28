import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getDocument } from "@/lib/cms/queries";
import { Logo } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const settings = await getDocument("website_settings");
  const name = settings?.siteName || "Triples Academy";
  return (
    <div className="relative flex min-h-screen flex-col bg-cream">
      <div className="absolute inset-0 bg-dots opacity-60" aria-hidden="true" />
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo name={name} logoUrl={settings?.logoUrl} logoAlt={settings?.logoAlt} plate={settings?.logoIsLight} />
        <ThemeToggle className="ml-auto mr-2" />
        <Link href="/" className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to website
        </Link>
      </header>
      <main className="relative flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:items-center">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <p className="relative pb-6 text-center text-xs text-ink-soft">© {new Date().getFullYear()} {name}</p>
    </div>
  );
}
