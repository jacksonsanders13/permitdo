"use client";

import { useEffect, useRef } from "react";

/**
 * Inks a drawing in when it scrolls into view (the landing page's closing bookend): sets
 * data-draw="pending" on mount and "done" once visible; globals.css animates [data-ink],
 * [data-fade] and [data-glass] between the two. Without JS, or with reduced motion, the drawing
 * simply shows finished.
 */
export function DrawOnView({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.dataset.draw = "pending";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.draw = "done";
        io.disconnect();
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}
