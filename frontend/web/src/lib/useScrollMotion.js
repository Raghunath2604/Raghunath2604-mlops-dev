import { useEffect, useRef, useState } from 'react';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/**
 * Passive rAF-throttled page scroll progress (0..1) — zero wheel hijacking.
 * Writes directly to target CSS var `--page-progress` on an optional element.
 */
export function useScrollProgressBar(barRef) {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = barRef?.current;
      if (!el) return;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, window.scrollY / max));
      el.style.transform = `scaleX(${pct.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [barRef]);
}

/**
 * One-shot IntersectionObserver hook for reveals, amber pill wipes, and KPI count-ups.
 */
export function useInViewOnce(ref, options = {}) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (inView) return undefined;
    const node = ref?.current;
    if (!node || typeof IntersectionObserver !== 'function') {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: options.threshold ?? 0.14, rootMargin: options.rootMargin ?? '0px 0px -40px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [ref, inView, options.threshold, options.rootMargin]);
  return inView;
}

/**
 * Smooth ease-out count-up animation matching Atomberg's 1.2s KPI ramp.
 */
export function useCountUp(target, decimals = 0, active = true, durationMs = 1100, delayMs = 0) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(target);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!active || startedRef.current) return undefined;
    if (reduced) {
      startedRef.current = true;
      setValue(target);
      return undefined;
    }
    startedRef.current = true;
    let rafId = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        setValue(Number((target * eased).toFixed(decimals)));
        if (t < 1) rafId = window.requestAnimationFrame(tick);
        else setValue(target);
      };
      setValue(0);
      rafId = window.requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, target, decimals, durationMs, delayMs, reduced]);

  return value;
}

/**
 * Tracks normalized scroll progress (0..1) across a sticky or tall section container.
 * Uses native scroll + passive rAF for silky 60fps 3D transforms with zero wheel hijacking.
 */
export function useSectionScrollProgress(containerRef) {
  const reduced = useReducedMotion();
  const [progress, setProgress] = useState(reduced ? 0.5 : 0);

  useEffect(() => {
    if (reduced) {
      setProgress(0.5);
      return undefined;
    }
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = containerRef?.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = -rect.top / scrollable;
      setProgress(Math.min(1, Math.max(0, raw)));
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [containerRef, reduced]);

  return progress;
}
