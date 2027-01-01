import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Contact } from "@/lib/cms/types";
import { prettyPhone, whatsappUrl } from "@/lib/phone";
import { SocialLinks } from "./social-links";

export function ContactDetails({ contact, siteName }: { contact: Contact; siteName: string }) {
  const rows = [
    contact.email && { icon: Mail, label: "E-mail", value: contact.email, href: `mailto:${contact.email}` },
    contact.phone && { icon: Phone, label: "Phone", value: contact.phone, href: `tel:${contact.phone.replace(/[^+0-9]/g, "")}` },
    contact.whatsapp && { icon: MessageCircle, label: "WhatsApp", value: prettyPhone(contact.whatsapp), href: whatsappUrl(contact.whatsapp, siteName) },
    contact.address && { icon: MapPin, label: "Address", value: contact.address, href: contact.mapUrl || undefined },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href?: string }[];

  return (
    <div className="space-y-6">
      {rows.length > 0 ? (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.label} className="flex gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
                <r.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-ink-soft">{r.label}</span>
                {r.href ? (
                  <a href={r.href} target={r.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="whitespace-pre-line font-semibold text-ink hover:text-accent">
                    {r.value}
                  </a>
                ) : (
                  <span className="whitespace-pre-line font-semibold text-ink">{r.value}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {contact.mapUrl && !contact.address && (
        <a href={contact.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-semibold text-accent hover:underline">
          <MapPin className="h-4 w-4" aria-hidden="true" /> View on Google Maps
        </a>
      )}
      {contact.officeHours.length > 0 && (
        <div className="rounded-2xl bg-gold-soft p-5">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Clock className="h-4 w-4" aria-hidden="true" /> Office timings
          </p>
          <dl className="mt-3 space-y-1.5 text-sm">
            {contact.officeHours.map((h, i) => (
              <div key={i} className="flex justify-between gap-4">
                <dt className="text-ink-soft">{h.days}</dt>
                <dd className="font-medium text-ink">{h.hours}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <SocialLinks social={contact.social} />
    </div>
  );
}
