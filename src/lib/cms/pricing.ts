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

export function coursePrice(course: Pick<Course, "price" | "discounted_price" | "fee_period">) {
  const price = Number(course.price) || 0;
  if (price <= 0) return { label: "Contact us for fees", original: null as string | null, period: "" };
  const offer = course.discounted_price != null && Number(course.discounted_price) < price ? Number(course.discounted_price) : null;
  return {
    label: formatCurrency(offer ?? price),
    original: offer != null ? formatCurrency(price) : null,
    period: periodLabel(course.fee_period === "course" ? "course" : course.fee_period),
  };
}
