/** Small decorative illustration per subject colour (used on subject cards without an uploaded image). */
export function SubjectBlob({ tone, className }: { tone: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <path d="M22 34C34 10 78 4 98 24s16 62-6 78-62 14-76-6S10 58 22 34Z" fill={tone} opacity=".14" />
      <circle cx="98" cy="22" r="6" fill={tone} opacity=".35" />
      <circle cx="18" cy="92" r="4" fill={tone} opacity=".35" />
    </svg>
  );
}
