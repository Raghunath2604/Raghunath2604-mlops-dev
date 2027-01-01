import { useEffect } from 'react';
import { useReducedMotion } from './useScrollMotion';

/**
 * GSAP ScrollTrigger Night -> Dawn atmosphere scrubber.
 * Continuously interpolates CSS custom properties on `rootRef` from
 * Carbon Night (#0A0D12) -> Pre-Dawn Slate (#1D2636) -> Alabaster Day (#F6F7F9)
 * as the visitor scrolls through the Dawn Transition band.
 */
export function useNightToDawn(rootRef) {
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;

    if (reduced) {
      el.style.setProperty('--dawn-bg', '#F6F7F9');
      el.style.setProperty('--dawn-ink', '#0D0F12');
      el.style.setProperty('--dawn-muted', '#4B505A');
      el.style.setProperty('--dawn-glow', '0');
      return undefined;
    }

    let ctx;
    let cancelled = false;

    (async () => {
      try {
        const [{ gsap }, { ScrollTrigger }] = await Promise.all([
          import('gsap'),
          import('gsap/ScrollTrigger'),
        ]);
        if (cancelled || !rootRef.current) return;
        gsap.registerPlugin(ScrollTrigger);

        ctx = gsap.context(() => {
          const band = rootRef.current.querySelector('#dawn-band');
          if (band) {
            const setPhase = (isDay) => {
              const target = isDay ? 'day' : 'night';
              if (band.dataset.dawnPhase === target) return;
              band.dataset.dawnPhase = target;
              band.style.setProperty('--dawn-text', isDay ? '#0D0F12' : '#F8FAFC');
              band.style.setProperty('--dawn-sub', isDay ? '#475060' : 'rgba(242, 244, 248, 0.80)');
              band.style.setProperty('--dawn-eyebrow', isDay ? '#D93D16' : '#FD562A');
              band.style.setProperty('--dawn-card-bg', isDay ? 'rgba(255, 255, 255, 0.96)' : 'rgba(12, 18, 28, 0.82)');
              band.style.setProperty('--dawn-card-border', isDay ? '#E2E6EC' : 'rgba(255, 255, 255, 0.16)');
            };
            const syncContrast = () => {
              const m = getComputedStyle(band).backgroundColor.match(/\d+(\.\d+)?/g);
              if (!m || m.length < 3) return;
              const luma = 0.299 * Number(m[0]) + 0.587 * Number(m[1]) + 0.114 * Number(m[2]);
              setPhase(luma > 148);
            };
            setPhase(false);

            const tl = gsap.timeline({
              scrollTrigger: {
                trigger: band,
                start: 'top 88%',
                end: 'bottom 32%',
                scrub: 0.45,
                onUpdate: syncContrast,
              },
            });

            tl.to(band, {
              backgroundColor: '#162235',
              '--dawn-horizon': 1.0,
              ease: 'none',
              duration: 0.42,
              onUpdate: syncContrast,
            })
              .to(band, {
                backgroundColor: '#F6F7F9',
                '--dawn-horizon': 0.06,
                ease: 'power2.inOut',
                duration: 0.58,
                onUpdate: syncContrast,
              });
          }

          // Smooth ScrollTrigger card entrances (never dim copy illegible on fast scroll)
          const cards = rootRef.current.querySelectorAll('[data-gsap-reveal]');
          cards.forEach((card) => {
            gsap.fromTo(
              card,
              { y: 16, opacity: 0.85 },
              {
                y: 0,
                opacity: 1,
                duration: 0.45,
                ease: 'power2.out',
                scrollTrigger: {
                  trigger: card,
                  start: 'top 94%',
                  once: true,
                },
              }
            );
          });
          ScrollTrigger.refresh();
        }, rootRef);
      } catch {
        // Fallback: static daylight surface
      }
    })();

    return () => {
      cancelled = true;
      if (ctx) ctx.revert();
    };
  }, [rootRef, reduced]);
}
