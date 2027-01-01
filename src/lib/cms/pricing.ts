import type { PricingPlan, Course } from "./types";
import { formatCurrency } from "@/lib/utils";

const PERIOD: Record<string, string> = {
  month: "/ month",
  quarter: "/ quarter",
  half_year: "/ 6 months",
  year: "/ year",
  course: "for the course",
  one_time: "one-time",
};
export const periodLabel = (p: string) => PERIOD[p] ?? "";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A discount only counts when the admin set one AND today is inside its dates. */
export function planPrice(plan: Pick<PricingPlan, "price" | "discount_type" | "discount_value" | "discount_starts_on" | "discount_ends_on">, on = today()) {
  const price = Number(plan.price) || 0;
  const value = Number(plan.discount_value) || 0;
  const inWindow = (!plan.discount_starts_on || plan.discount_starts_on <= on) && (!plan.discount_ends_on || plan.discount_ends_on >= on);
  let final = price;
  if (inWindow && value > 0) {
    if (plan.discount_type === "percent") final = Math.max(0, Math.round(price * (1 - Math.min(value, 100) / 100)));
    if (plan.discount_type === "amount") final = Math.max(0, price - value);
  }
  return { price, final, discounted: final < price };
}

const ACCESS: Record<string, string> = { month: "1 month", quarter: "3 months", half_year: "6 months", year: "1 year" };
/** How much access one payment buys, in words. Null for plans that are not sold by time. */
export function accessLength(plan: Pick<PricingPlan, "billing_period" | "duration_days">): string | null {
  if (plan.billing_period === "custom") return plan.duration_days ? `${plan.duration_days} days` : null;
  return ACCESS[plan.billing_period] ?? null;
}

/** "Classes 6 to 10" when they follow each other, otherwise "Class 6, Class 9". */
export function classRange(classes: string[]): string {
  const n = classes.map((c) => Number(/^Class (\d+)$/.exec(c)?.[1] ?? NaN)).sort((a, b) => a - b);
  const run = n.length > 2 && n.every((x, i) => Number.isInteger(x) && (i === 0 || x === n[i - 1] + 1));
  return run ? `Classes ${n[0]} to ${n[n.length - 1]}` : classes.join(", ");
}

/** A course's own fee, or else the lowest of its plans. */
export function coursePrice(course: Pick<Course, "id" | "price" | "discounted_price" | "fee_period">, plans: PricingPlan[] = []) {
  const price = Number(course.price) || 0;
  if (price <= 0) {
    const own = plans.filter((p) => p.course_id === course.id).map((p) => ({ p, ...planPrice(p) })).filter((x) => x.final > 0).sort((a, b) => a.final - b.final);
    if (!own.length) return { label: "Contact us for fees", original: null as string | null, period: "", from: false };
    const { p, final, price: full, discounted } = own[0];
    const from = own.some((x) => x.final !== final);
    return { label: formatCurrency(final), original: !from && discounted ? formatCurrency(full) : null, period: p.billing_period === "custom" ? `for ${p.duration_days} days` : periodLabel(p.billing_period), from };
  }
  const offer = course.discounted_price != null && Number(course.discounted_price) < price ? Number(course.discounted_price) : null;
  return {
    label: formatCurrency(offer ?? price),
    original: offer != null ? formatCurrency(price) : null,
    period: periodLabel(course.fee_period === "course" ? "course" : course.fee_period),
    from: false,
  };
}
