import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Contact, Footer, WebsiteSettings } from "@/lib/cms/types";
import { prettyPhone, whatsappUrl } from "@/lib/phone";
import { Logo } from "./logo";
import { SocialLinks } from "./social-links";

export function SiteFooter({ footer, settings, contact }: { footer: Footer; settings: WebsiteSettings; contact: Contact | null }) {
  const year = new Date().getFullYear();
  const copyright = (footer.copyright || `© {year} ${settings.siteName}`).replace("{year}", String(year));
  const showContact = footer.showContact && contact && (contact.email || contact.phone || contact.whatsapp || contact.address);
  return (
    <footer className="mt-auto bg-espresso text-sand">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <Logo name={settings.siteName} logoUrl={footer.logoUrl || settings.logoUrl} logoAlt={settings.logoAlt} plate={settings.logoIsLight} light />
            {footer.description && <p className="mt-4 max-w-sm text-sm leading-relaxed text-sand/80">{footer.description.replace(/^["“]([^]*)["”]$/, "$1")}</p>}
            {footer.showSocial && contact && <SocialLinks social={contact.social} className="mt-5" dark />}
          </div>
          <div className="grid gap-8 sm:grid-cols-2 md:col-span-5 md:grid-cols-2">
            {footer.columns.map((col, i) => (
              <div key={i}>
                <p className="font-display text-base font-semibold text-white">{col.title}</p>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {col.links.map((l, j) => (
                    <li key={j}>
                      <Link href={l.href} className="hover:text-white">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {showContact && (
            <div className="md:col-span-3">
              <p className="font-display text-base font-semibold text-white">Contact</p>
              <ul className="mt-4 space-y-3 text-sm">
                {contact!.email && (
                  <li className="flex gap-2.5">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                    <a href={`mailto:${contact!.email}`} className="break-all hover:text-white">{contact!.email}</a>
                  </li>
                )}
                {contact!.phone && (
                  <li className="flex gap-2.5">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                    <a href={`tel:${contact!.phone.replace(/[^+0-9]/g, "")}`} className="hover:text-white">{contact!.phone}</a>
                  </li>
                )}
                {contact!.whatsapp && (
                  <li className="flex gap-2.5">
                    <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                    <a href={whatsappUrl(contact!.whatsapp, settings.siteName)} target="_blank" rel="noopener noreferrer" className="hover:text-white">WhatsApp {prettyPhone(contact!.whatsapp)}</a>
                  </li>
                )}
                {contact!.address && (
                  <li className="flex gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                    <span className="whitespace-pre-line">{contact!.address}</span>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-sand/80 sm:flex-row sm:items-center sm:justify-between">
          <p>{copyright}</p>
          {footer.legalLinks.length > 0 && (
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {footer.legalLinks.map((l, i) => (
                <li key={i}>
                  <Link href={l.href} className="hover:text-white">{l.label}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
