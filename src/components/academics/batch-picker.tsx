"use client";

import { inputCls } from "@/components/portal/ui";
import type { Batch } from "./data";

export function BatchPicker({ batches, value, onChange, allowAll, label = "Batch" }: { batches: Batch[]; value: string; onChange: (v: string) => void; allowAll?: boolean; label?: string }) {
  return (
    <label className="block min-w-56">
      <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {allowAll ? <option value="">All batches</option> : <option value="">Select a batch</option>}
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
            {b.class_level ? ` · ${b.class_level}` : ""}
            {b.courses?.title ? ` · ${b.courses.title}` : ""}
            {!b.is_active ? " (inactive)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
