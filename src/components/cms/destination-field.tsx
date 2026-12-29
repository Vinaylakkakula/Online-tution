"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { DestinationGroup } from "@/lib/cms/fields";

const OTHER = "__other__";
export const findDestination = (groups: DestinationGroup[], href: string) => groups.flatMap((g) => g.options).find((o) => o.value === href);

/** Choose where a link leads from the website's own pages, or type another web address. */
export function DestinationField({ id, value, onChange, groups, className, label, invalid }: { id?: string; value: string; onChange: (href: string, picked?: string) => void; groups?: DestinationGroup[]; className: string; label?: string; invalid?: boolean }) {
  const [other, setOther] = useState(false);
  // Still loading, or the list could not be loaded: a plain box always works.
  if (!groups) return <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="/page or https://..." className={className} aria-label={label} aria-invalid={invalid} />;

  const known = findDestination(groups, value);
  const typing = other || (!!value && !known);
  // One of the site's own paths that is not on the list: most likely a page that does not exist.
  const missing = typing && !known && /^\/(?!\/|dashboard\/|admin)/.test(value) && !groups.some((g) => g.options.some((o) => o.value.split(/[?#]/)[0] === value.split(/[?#]/)[0]));
  return (
    <div className="space-y-2">
      <select
        id={id}
        aria-label={label}
        aria-invalid={invalid}
        value={typing ? OTHER : value}
        onChange={(e) => {
          const v = e.target.value;
          setOther(v === OTHER);
          if (v !== OTHER) onChange(v, findDestination(groups, v)?.label);
          else if (known) onChange("");
        }}
        className={className}
      >
        <option value="">Choose where it goes...</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </optgroup>
        ))}
        <option value={OTHER}>Another web address...</option>
      </select>
      {typing && <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://..." className={className} aria-label="Web address" />}
      {missing && (
        <p className="flex items-start gap-1.5 text-xs font-medium text-red-700" role="alert">
          <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          There is no page at {value} on your website. Visitors would see &ldquo;page not found&rdquo;. Choose one from the list.
        </p>
      )}
    </div>
  );
}
