import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useI18n } from "@junkiri/i18n";
import s from "./public.module.css";

// Motion for the public page only. All of it switches off when the reader asks
// their device for less motion: no smooth scroll, no parallax, no reveals, no tweening.

export const prefersLessMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let lenis: Lenis | null = null;

export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, { duration: 1.4 });
  else scrollTo({ top: 0 });
}

// While a panel is open over the page, the page behind it holds still.
export function holdScroll(hold: boolean) {
  if (lenis) { if (hold) lenis.stop(); else lenis.start(); }
  document.documentElement.style.overflow = hold ? "hidden" : "";
}

// Smooth scroll (Lenis), plus a slow drift on every [data-parallax] photo.
export function useSmoothScroll() {
  useEffect(() => {
    if (prefersLessMotion()) return;
    const l = new Lenis({ lerp: 0.09, smoothWheel: true, anchors: { offset: -24 } });
    lenis = l;
    const drift = () => {
      const vh = innerHeight;
      for (const el of document.querySelectorAll<HTMLElement>("[data-parallax]")) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        // -1 when the photo enters at the bottom, +1 when it leaves at the top.
        const p = (vh / 2 - (r.top + r.height / 2)) / (vh / 2 + r.height / 2);
        el.style.setProperty("--drift", p.toFixed(4));
      }
    };
    l.on("scroll", drift);
    let id = 0;
    const raf = (t: number) => { l.raf(t); id = requestAnimationFrame(raf); };
    id = requestAnimationFrame(raf);
    drift();
    return () => { cancelAnimationFrame(id); l.destroy(); lenis = null; };
  }, []);
}

// Anything marked [data-reveal] eases in the first time it scrolls into view.
// Watches for new nodes, because the page fills in after the counts arrive.
export function useReveal() {
  useEffect(() => {
    const show = (el: Element) => el.setAttribute("data-shown", "");
    const all = () => document.querySelectorAll("[data-reveal]:not([data-shown])");
    if (prefersLessMotion() || typeof IntersectionObserver !== "function") {
      all().forEach(show);
      const mo = new MutationObserver(() => all().forEach(show));
      mo.observe(document.body, { childList: true, subtree: true });
      return () => mo.disconnect();
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { show(e.target); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
    const watch = () => all().forEach((el) => io.observe(el));
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
}

// True once the element has scrolled into view (set by useReveal).
export function useShown<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.hasAttribute("data-shown")) { setShown(true); return; }
    const mo = new MutationObserver(() => { if (el.hasAttribute("data-shown")) { setShown(true); mo.disconnect(); } });
    mo.observe(el, { attributes: true, attributeFilter: ["data-shown"] });
    return () => mo.disconnect();
  }, []);
  return [ref, shown] as const;
}

// A number that counts from its last value to the new one. Screen readers get
// only the final value, never the frames in between.
export function Count({ value, start = true, ms = 1100 }: { value: number; start?: boolean; ms?: number }) {
  const { n } = useI18n();
  const [shown, setShown] = useState(() => (prefersLessMotion() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (!start) return;
    if (prefersLessMotion()) { setShown(value); from.current = value; return; }
    const a = from.current;
    const t0 = performance.now();
    let id = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(2, -10 * k); // ease-out expo
      const v = Math.round(a + (value - a) * (k === 1 ? 1 : eased));
      setShown(v);
      from.current = v;
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value, start, ms]);
  return (
    <>
      <span aria-hidden="true">{n(shown)}</span>
      <span className={s.visuallyHidden}>{n(value)}</span>
    </>
  );
}
