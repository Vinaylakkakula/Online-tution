"use client";

import { Field, inputCls } from "@/components/portal/ui";
import type { Batch } from "./data";

/** Picked when a recording or live class is for every class of its course. */
export const ALL_CLASSES = "all";

/** What a new item starts with: the batch's class. Empty means the person has to choose. */
export function startingClass(batch?: Batch): string {
  const classes = batch?.courses?.target_class ?? [];
  if (classes.length < 2) return ALL_CLASSES;
  return batch?.class_level && classes.includes(batch.class_level) ? batch.class_level : "";
}

/** Shown only when the batch's course covers several classes, such as "CBSE" for Classes 6 to 10. */
export function ClassPicker({ batch, value, onChange }: { batch?: Batch; value: string; onChange: (v: string) => void }) {
  const classes = batch?.courses?.target_class ?? [];
  if (classes.length < 2) return null;
  const sorted = [...classes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return (
    <Field label="Class" help="Only students of this class will see it.">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">Choose a class</option>
        {sorted.map((c) => <option key={c} value={c}>{c}</option>)}
        {value && value !== ALL_CLASSES && !classes.includes(value) && <option value={value}>{value}</option>}
        <option value={ALL_CLASSES}>All classes in this course</option>
      </select>
    </Field>
  );
}
