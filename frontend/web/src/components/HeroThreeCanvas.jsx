import React, { useEffect, useRef } from 'react';
import { subscribeScrollite } from '../lib/useScrollite';
import { createShaderCanvas } from '../lib/webglShader';

const SHADER_VERT = `
  precision mediump float;
  attribute vec2 position;
  attribute vec2 uv;
  varying vec2 vUv;
  uniform float uScroll;
  uniform float uVelocity;
  uniform float uTime;

  void main() {
    vUv = uv;
    vec2 p = position;
    float wave = sin(uv.x * 12.0 + uScroll * 10.0 + uTime * 0.45) * 0.015;
    p.y += wave + abs(uVelocity) * 0.02 * cos(uv.y * 8.0);
    gl_Position = vec4(p, 0.0, 1.0);
  }
`;

const SHADER_FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform float uScroll;
  uniform float uVelocity;
  uniform float uTime;
  uniform vec2 uPointer;

  void main() {
    vec2 c = (vUv - 0.5) - uPointer * 0.02;
    float r = length(c);
    float ringA = 1.0 - smoothstep(0.0, 0.008, abs(r - (0.36 + 0.03 * sin(uScroll * 6.0))));
    float ringB = 1.0 - smoothstep(0.0, 0.006, abs(r - (0.45 - 0.02 * cos(uTime * 0.5))));

    // Tilted orbital gimbal arcs rendered cleanly in GLSL
    vec2 tilt1 = vec2(c.x * 0.98 - c.y * 0.14, (c.x * 0.14 + c.y * 0.98) * 2.2);
    float orb1 = 1.0 - smoothstep(0.0, 0.007, abs(length(tilt1) - 0.43));
    vec2 tilt2 = vec2(c.x * 0.96 + c.y * 0.22, (-c.x * 0.22 + c.y * 0.96) * 2.6);
    float orb2 = 1.0 - smoothstep(0.0, 0.006, abs(length(tilt2) - 0.35));

    float scan = 1.0 - smoothstep(0.0, 0.015, abs(vUv.y - fract(uTime * 0.14 + uScroll * 1.8)));

    vec3 col = vec3(0.067, 0.071, 0.078);
    vec3 acc = vec3(1.0, 0.353, 0.122);
    float ringGlow = ringA * 0.32 + ringB * 0.22 + orb1 * 0.26 + orb2 * 0.18;
    float a = ringGlow + scan * (0.14 + min(0.25, abs(uVelocity)));
    gl_FragColor = vec4(mix(col, acc, clamp(scan * 0.8 + ringA * 0.5 + (orb1 + orb2) * 0.85, 0.0, 1.0)), clamp(a, 0.0, 0.55));
  }
`;

/**
 * Scroll-shader & gimbal framing layer behind and perimeter-framing the Hero 3D video bezel:
 * passes scroll & velocity uniforms directly into custom GLSL ShaderMaterial.
 */
export function HeroThreeCanvas({ scrollProgress = 0 }) {
  const hostRef = useRef(null);
  const runnerRef = useRef(null);

  useEffect(() => {
    if (runnerRef.current) {
      runnerRef.current.uniforms.uScroll = scrollProgress;
      runnerRef.current.scheduleDraw();
    }
  }, [scrollProgress]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let ro = null;
    let onMove = null;
    let unsub = null;
    let initTimer = null;
    let idleId = null;

    const boot = () => {
      if (disposed || !hostRef.current) return;
      const runner = createShaderCanvas({
        host,
        vertexSource: SHADER_VERT,
        fragmentSource: SHADER_FRAG,
        cols: 12,
        rows: 8,
        alpha: true,
        maxDpr: 1.5,
        getInitialUniforms: () => ({
          uScroll: scrollProgress,
          uVelocity: 0,
          uTime: 0,
          uPointer: [0, 0],
        }),
      });
      if (!runner) return;
      runnerRef.current = runner;

      const t0 = performance.now();
      unsub = subscribeScrollite((s) => {
        runner.uniforms.uScroll = s.progress;
        runner.uniforms.uVelocity = s.smoothVelocity;
        if (!reduceMotion && !runner.isSoftware) {
          runner.uniforms.uTime = (performance.now() - t0) * 0.001;
        }
        runner.scheduleDraw();
      });

      ro = new ResizeObserver(() => {
        if (!host || disposed) return;
        runner.resize(host.clientWidth || 720, host.clientHeight || 480);
        runner.scheduleDraw();
      });
      ro.observe(host);

      if (!reduceMotion && !runner.isSoftware) {
        onMove = (e) => {
          const r = host.getBoundingClientRect();
          if (!r.width || !r.height || disposed) return;
          runner.uniforms.uPointer = [
            ((e.clientX - r.left) / r.width - 0.5) * 2,
            ((e.clientY - r.top) / r.height - 0.5) * 2,
          ];
          runner.uniforms.uTime = (performance.now() - t0) * 0.001;
          runner.scheduleDraw();
        };
        window.addEventListener('pointermove', onMove, { passive: true });
      }
    };

    const scheduleBoot = () => {
      boot();
    };
    const interactEvents = ['scroll', 'pointermove', 'pointerdown', 'wheel', 'touchstart', 'keydown'];
    const onInteract = () => {
      for (const ev of interactEvents) window.removeEventListener(ev, onInteract);
      scheduleBoot();
    };
    for (const ev of interactEvents) {
      window.addEventListener(ev, onInteract, { once: true, passive: true });
    }

    return () => {
      disposed = true;
      for (const ev of interactEvents) window.removeEventListener(ev, onInteract);
      if (idleId && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      if (initTimer) window.clearTimeout(initTimer);
      if (unsub) unsub();
      if (ro) ro.disconnect();
      if (onMove) window.removeEventListener('pointermove', onMove);
      if (runnerRef.current) {
        runnerRef.current.dispose();
        runnerRef.current = null;
      }
    };
  }, []);

  return (
    <div
      data-testid="hero-three-canvas"
      className="absolute inset-0 pointer-events-none select-none"
      aria-hidden="true"
    >
      <svg viewBox="0 0 800 550" className="w-full h-full opacity-35" fill="none" aria-hidden="true">
        <circle cx="400" cy="275" r="198" stroke="#111214" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="4 6" />
        <ellipse cx="400" cy="275" rx="236" ry="108" transform="rotate(-8 400 275)" stroke="#FF5A1F" strokeOpacity="0.32" strokeWidth="1" />
        <ellipse cx="400" cy="275" rx="192" ry="74" transform="rotate(13 400 275)" stroke="#111214" strokeOpacity="0.16" strokeWidth="1" />
      </svg>
      <div ref={hostRef} className="absolute inset-0" />
    </div>
  );
}
