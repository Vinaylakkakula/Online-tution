import { CmsImage } from "@/components/site/cms-image";
import { CmsIcon, toneFor } from "@/components/site/icons";
import { cn } from "@/lib/utils";

/** A gold folder with the picture the admin chose on it. */
export function FolderArt({ icon, className }: { icon: string; className?: string }) {
  return (
    <span className={cn("relative block aspect-[6/5]", className)} aria-hidden="true">
      <svg viewBox="0 0 96 80" className="absolute inset-0 h-full w-full drop-shadow-sm">
        <path d="M6 14a7 7 0 0 1 7-7h20a7 7 0 0 1 5.4 2.6L43 15h40a7 7 0 0 1 7 7v10H6z" fill="#c98a1e" />
        <path d="M4 29a7 7 0 0 1 7-7h74a7 7 0 0 1 7 7l-2 38a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8z" fill="#f2bb45" />
        <path d="M11 22h74a7 7 0 0 1 7 7v2a7 7 0 0 0-7-6H11a7 7 0 0 0-7 6v-2a7 7 0 0 1 7-7z" fill="#fbd983" />
      </svg>
      <CmsIcon name={icon} className="absolute left-1/2 top-[62%] h-[42%] w-[42%] -translate-x-1/2 -translate-y-1/2 text-[#5b3418]" />
    </span>
  );
}

/** The picture uploaded in Admin > Subjects. Without one, languages show their own letters, as in a school book. Others use a fitting sign, or the one chosen in Admin > Subjects. */
const LETTERS: [RegExp, string][] = [[/telugu/i, "అఆ"], [/hindi|sanskrit/i, "अ"], [/english/i, "Aa"]];
const SIGNS: [RegExp, string][] = [[/math/i, "calculator"], [/social/i, "globe"], [/reason/i, "brain"]];

export function SubjectMark({ title, image, icon, colour, className, imageClass }: { title: string; image?: string | null; icon: string; colour: string; className?: string; imageClass?: string }) {
  if (image)
    return (
      <span className={cn("relative block shrink-0 overflow-hidden rounded-2xl ring-1 ring-slate-200", imageClass)}>
        <CmsImage src={image} alt="" sizes="160px" className="object-cover" />
      </span>
    );
  const letters = LETTERS.find(([re]) => re.test(title))?.[1];
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-2xl text-white", toneFor(colour).bg, className)} aria-hidden="true">
      {letters ? <span className="text-[1.35em] font-bold leading-none">{letters}</span> : <CmsIcon name={SIGNS.find(([re]) => re.test(title))?.[1] ?? icon} className="h-1/2 w-1/2" />}
    </span>
  );
}

/** Open book and quill beside the subject's name. Decoration only. */
export function BookArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 110" className={className} aria-hidden="true">
      <path d="M14 84 L24 40 C52 28 84 30 106 46 C128 30 160 28 188 40 L198 84 C166 74 134 76 106 92 C78 76 46 74 14 84z" fill="#a8632a" />
      <path d="M20 78 L29 38 C55 27 84 29 106 44 L106 86 C80 70 50 68 20 78z" fill="#fff6e3" />
      <path d="M192 78 L183 38 C157 27 128 29 106 44 L106 86 C132 70 162 68 192 78z" fill="#fbe9c8" />
      <path d="M38 47c18-5 36-4 55 5M36 56c19-5 38-4 57 5M34 65c20-5 40-3 59 6M119 52c18-9 36-10 55-5M119 61c19-9 38-10 57-5" fill="none" stroke="#c9a36a" strokeWidth="2" strokeLinecap="round" />
      <path d="M146 68 C150 44 170 16 204 4 C202 30 186 52 158 58z" fill="#d79a3c" />
      <path d="M143 76 C152 54 172 30 200 8" fill="none" stroke="#7a4218" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
