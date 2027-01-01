"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const STAGGER_MS = 70;
const MAX_STEPS = 7;

/** The parts of a section that arrive one after another: its cards, or the block itself. */
function pieces(group: Element): HTMLElement[] {
  return [...group.children].flatMap((el) => (el.matches("[class*='grid'], ol, dl, [class*='space-y']") && el.children.length > 1 ? [...el.children] : [el])) as HTMLElement[];
}

/** Counts up to figures such as "300+" or "1,200". Leaves "6-10" and "24/7" alone. */
function countUp(el: HTMLElement) {
  const node = el.firstChild;
  const m = /^([^\d]*)(\d[\d,]*)([^\d]*)$/.exec(node?.nodeValue ?? "");
  const goal = m ? Number(m[2].replace(/,/g, "")) : 0;
  if (!node || !m || goal < 10 || el.childNodes.length > 1) return;
  const final = node.nodeValue;
  const began = performance.now();
  const step = (now: number) => {
    // The first frame can carry a time from just before "began".
    const t = Math.min(1, Math.max(0, now - began) / 1400);
    const value = Math.round(goal * (1 - Math.pow(1 - t, 3)));
    node.nodeValue = t < 1 ? `${m[1]}${m[2].includes(",") ? value.toLocaleString("en-IN") : value}${m[3]}` : final;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Movement for the public website. Only things still below the screen are hidden, and only once
 * this has started, so the page is complete without it: no flash, and nothing lost for search
 * engines, slow phones or visitors who ask their device for less motion.
 */
export function MotionLayer() {
  const pathname = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const waiting = new Set<HTMLElement>();
    const io = new IntersectionObserver(
      (entries) => {
        let i = 0;
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (!e.isIntersecting) continue;
          io.unobserve(el);
          waiting.delete(el);
          el.style.setProperty("--m-delay", `${Math.min(i++, MAX_STEPS) * STAGGER_MS}ms`);
          el.dataset.reveal = "in";
          el.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
        }
      },
      // Everything above counts as reached: jumping down (End key, a link) must not leave gaps.
      { rootMargin: "1000000px 0px -8% 0px", threshold: 0.05 }
    );
    const fold = window.innerHeight * 0.95;
    for (const el of [...document.querySelectorAll<HTMLElement>("main [data-m]"), ...[...document.querySelectorAll("main [data-m-group]")].flatMap(pieces)]) {
      if (el.getBoundingClientRect().top < fold) continue;
      el.dataset.reveal = "wait";
      waiting.add(el);
      io.observe(el);
    }
    // Keyboard users can tab to something before it has scrolled into view.
    const onFocus = (e: FocusEvent) => {
      for (const el of waiting) if (el.contains(e.target as Node)) el.dataset.reveal = "in";
    };
    // A soft light follows the pointer across cards.
    const onMove = (e: PointerEvent) => {
      const card = e.pointerType === "mouse" && (e.target as Element).closest?.<HTMLElement>("[data-glow]");
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - box.left}px`);
      card.style.setProperty("--my", `${e.clientY - box.top}px`);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      io.disconnect();
      waiting.forEach((el) => delete el.dataset.reveal);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointermove", onMove);
    };
  }, [pathname]);
  return <div className="m-progress" aria-hidden="true" />;
}
