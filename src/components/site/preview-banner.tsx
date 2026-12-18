import { Eye } from "lucide-react";

export function PreviewBanner() {
  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-[#ffcf4a] px-4 py-2 text-sm font-semibold text-[#3d2c00]" role="status">
      <Eye className="h-4 w-4" aria-hidden="true" />
      <span>Preview mode: you are seeing unpublished drafts.</span>
      <a href="/api/preview/exit" className="rounded-full bg-[#3d2c00] px-3 py-1 text-xs text-white hover:bg-black">Exit preview</a>
    </div>
  );
}
