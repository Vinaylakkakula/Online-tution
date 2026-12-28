import { MessageCircle } from "lucide-react";
import { whatsappUrl } from "@/lib/phone";

/** Stays in the corner of every public page. Shown once a WhatsApp number is saved in Admin > Contact. */
export function WhatsAppButton({ number, siteName }: { number: string; siteName: string }) {
  return (
    <a
      href={whatsappUrl(number, siteName)}
      target="_blank"
      rel="noopener noreferrer"
      data-whatsapp=""
      className="fixed bottom-5 right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-[#0b7a43] px-5 max-[359px]:w-12 max-[359px]:justify-center max-[359px]:px-0 text-sm font-semibold text-white shadow-lg shadow-black/25 transition hover:-translate-y-0.5 hover:bg-[#086236] sm:right-6 print:hidden"
    >
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
      <span className="max-[359px]:sr-only">WhatsApp</span>
    </a>
  );
}
