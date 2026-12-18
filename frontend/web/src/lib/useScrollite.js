import { useEffect, useState } from 'react';

const listeners = new Set();

const state = {
  scrollY: 0,
  targetY: 0,
  progress: 0,
  velocity: 0,
  smoothVelocity: 0,
  maxScroll: 1,
};

let rafId = null;
let initialized = false;
let lastY = 0;

function emit() {
  for (const fn of listeners) {
    try {
      fn({ ...state });
    } catch {
      // Keep loop clean if subscriber throws
    }
  }
}

function writeCssVars() {
  const root = document.documentElement;
  if (!root) return;
  root.style.setProperty('--scroll-p', state.progress.toFixed(4));
  root.style.setProperty('--scroll-v', state.smoothVelocity.toFixed(4));
  root.style.setProperty('--scroll-speed', Math.min(1, Math.abs(state.smoothVelocity) * 1.4).toFixed(4));
}

function tick() {
  const docEl = document.documentElement;
  const maxScroll = Math.max(1, (docEl.scrollHeight || 1) - (window.innerHeight || 1));
  const currentY = window.scrollY || docEl.scrollTop || 0;

  const delta = currentY - lastY;
  lastY = currentY;

  const rawVel = Math.max(-1.5, Math.min(1.5, delta / 42));
  state.scrollY = currentY;
  state.maxScroll = maxScroll;
  state.progress = Math.max(0, Math.min(1, currentY / maxScroll));
  state.velocity = rawVel;
  state.smoothVelocity += (rawVel - state.smoothVelocity) * 0.14;
  if (Math.abs(state.smoothVelocity) < 0.001) state.smoothVelocity = 0;

  writeCssVars();
  emit();

  if (Math.abs(state.smoothVelocity) > 0.001) {
    rafId = window.requestAnimationFrame(tick);
  } else {
    rafId = null;
  }
}

function scheduleTick() {
  if (!rafId && typeof window !== 'undefined') {
    rafId = window.requestAnimationFrame(tick);
  }
}

export function initScrollite() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  lastY = window.scrollY || 0;
  state.scrollY = lastY;
  const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  state.progress = Math.max(0, Math.min(1, lastY / maxS));
  writeCssVars();

  window.addEventListener(
    'scroll',
    () => {
      scheduleTick();
    },
    { passive: true }
  );

  window.addEventListener(
    'resize',
    () => {
      scheduleTick();
    },
    { passive: true }
  );

  // Subtle Scrollite momentum easing on wheel (skips reduced-motion, inner scroll containers, or zoom)
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    let targetScroll = window.scrollY || 0;
    let wheelRaf = null;

    const wheelAnimate = () => {
      const curr = window.scrollY || 0;
      const diff = targetScroll - curr;
      if (Math.abs(diff) < 0.65) {
        wheelRaf = null;
        return;
      }
      window.scrollTo({ top: curr + diff * 0.18, behavior: 'auto' });
      scheduleTick();
      wheelRaf = window.requestAnimationFrame(wheelAnimate);
    };

    window.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
        const el = e.target;
        if (el && el.closest && el.closest('pre, code, textarea, select, [role="dialog"], .overflow-y-auto')) {
          return;
        }
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll <= 0) return;

        // If native scroll jumped via programmatic scroll or keyboard since last wheel frame, sync first
        if (!wheelRaf) targetScroll = window.scrollY || 0;
        e.preventDefault();
        targetScroll = Math.max(0, Math.min(maxScroll, targetScroll + e.deltaY * 0.92));
        if (!wheelRaf) {
          wheelRaf = window.requestAnimationFrame(wheelAnimate);
        }
      },
      { passive: false }
    );
  }
}

export function subscribeScrollite(cb) {
  initScrollite();
  listeners.add(cb);
  cb({ ...state });
  return () => listeners.delete(cb);
}

export function useScrolliteState() {
  const [snap, setSnap] = useState(() => ({ ...state }));
  useEffect(() => subscribeScrollite((next) => setSnap(next)), []);
  return snap;
}
