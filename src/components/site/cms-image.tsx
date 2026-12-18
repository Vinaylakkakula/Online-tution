import Image from "next/image";

function isOptimisable(src: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (src.startsWith("/")) return true;
  if (!base) return false;
  try {
    return new URL(src).host === new URL(base).host;
  } catch {
    return false;
  }
}

/** Responsive image for CMS uploads (Supabase Storage); other hosts are shown unoptimised. */
export function CmsImage({
  src,
  alt,
  className,
  sizes = "(max-width: 768px) 100vw, 50vw",
  priority,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} unoptimized={!isOptimisable(src)} className={className} />;
}
