import { Eye } from "lucide-react";

export function PreviewBanner() {
  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-gold px-4 py-2 text-sm font-semibold text-on-gold" role="status">
      <Eye className="h-4 w-4" aria-hidden="true" />
      <span>Preview mode: you are seeing unpublished drafts.</span>
      <a href="/api/preview/exit" className="rounded-full bg-on-gold px-3 py-1 text-xs text-white hover:bg-black">Exit preview</a>
    </div>
  );
}
