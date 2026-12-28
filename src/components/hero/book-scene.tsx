"use client";

import { useEffect, useRef } from "react";
import { createBookRenderer, type BookOptions, type BookRenderer } from "./book-renderer";

/**
 * Drives the WebGL book. Draws only while it is on screen and the tab is visible,
 * lowers its resolution if frames are slow, and calls `onFail` (so the fallback
 * image stays) when WebGL2 is missing or the graphics context is lost.
 */
export function BookScene({ mode, objects, particles, quality, still, paused, className, onReady, onFail }: Omit<BookOptions, "quality"> & { quality: "auto" | "low" | "high"; still?: boolean; paused?: boolean; className?: string; onReady?: () => void; onFail?: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const callbacks = useRef({ onReady, onFail });
  useEffect(() => {
    callbacks.current = { onReady, onFail };
  });

  const run = useRef({ paused: !!paused, wake: () => {} });
  useEffect(() => {
    run.current.paused = !!paused;
    if (!paused) run.current.wake();
  }, [paused]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const cores = navigator.hardwareConcurrency || 4;
    const base = quality === "low" ? 0.6 : quality === "high" ? 1 : cores <= 4 ? 0.7 : 0.9;
    let book: BookRenderer | null = null;
    try {
      book = createBookRenderer(canvas, { mode, objects, particles, quality: base });
    } catch (e) {
      console.warn("[hero] 3D book unavailable:", e);
    }
    if (!book) {
      callbacks.current.onFail?.();
      return;
    }
    const renderer = book;
    let frame = 0;
    let time = still ? 9 : 0;
    let last = 0;
    let visible = true;
    let scale = 1;
    let slow = 0;
    let ready = false;

    const size = () => {
      const r = canvas.getBoundingClientRect();
      renderer.resize(r.width || 1, r.height || 1, (window.devicePixelRatio || 1) * scale);
    };
    const draw = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      if (last && now - last > 34 && scale > 0.55) {
        if (++slow > 24) {
          scale *= 0.8;
          slow = 0;
          size();
        }
      } else if (slow > 0) slow--;
      last = now;
      time += dt;
      renderer.render(time);
      if (!ready) {
        ready = true;
        callbacks.current.onReady?.();
      }
      if (!still && !run.current.paused) request();
      else last = 0;
    };
    const request = () => {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };
    const onVisibility = () => (document.hidden ? pause() : request());
    const onLost = (e: Event) => {
      e.preventDefault();
      pause();
      visible = false;
      callbacks.current.onFail?.();
    };

    run.current.wake = request;
    size();
    request();
    const ro = new ResizeObserver(() => {
      size();
      if (still) renderer.render(time);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) request();
      else pause();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      pause();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      renderer.dispose();
    };
  }, [mode, objects, particles, quality, still]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
