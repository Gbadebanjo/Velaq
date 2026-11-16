"use client";

import { useEffect } from "react";

/** Fades sections in as they scroll into view. Without JavaScript everything is simply visible. */
export function Reveal() {
  useEffect(() => {
    // Tells the safety timer in the layout that the animations are running; if it already gave up,
    // the page is showing plainly and stays that way.
    const root = document.documentElement;
    if (!root.classList.contains("js")) return;
    root.classList.add("revealing");
    const items = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
