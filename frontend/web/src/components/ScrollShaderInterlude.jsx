import React, { useEffect, useRef } from 'react';
import { subscribeScrollite, useScrolliteState } from '../lib/useScrollite';
import { createShaderCanvas } from '../lib/webglShader';

const VERT = `
  precision mediump float;
  attribute vec2 position;
  attribute vec2 uv;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;

  void main() {
    vUv = uv;
    vec2 p = position;
    float harmonic = sin(uv.x * 10.0 + uTime * 0.9 + uScroll * 14.0) * 0.06;
    float velBoost = cos(uv.x * 18.0 - uScroll * 20.0) * (abs(uVelocity) * 0.08);
    p.y += (harmonic + velBoost) * (0.35 + sin(uv.y * 3.14159) * 0.65);
    gl_Position = vec4(p, 0.0, 1.0);
  }
`;

const FRAG = `
  precision mediump float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec2 uPointer;

  void main() {
    float x = vUv.x;
    float y = vUv.y;

    float wave1 = 0.5 + 0.26 * sin(x * 8.0 + uScroll * 18.0 + uTime * 0.75);
    float wave2 = 0.5 + 0.19 * cos(x * 14.0 - uScroll * 12.0 + uTime * 1.1) + abs(uVelocity) * 0.08 * sin(x * 26.0);
    float wave3 = 0.5 + 0.14 * sin(x * 22.0 + uPointer.x * 2.5 - uTime * 0.6);

    float d1 = 1.0 - smoothstep(0.0, 0.018, abs(y - wave1));
    float d2 = 1.0 - smoothstep(0.0, 0.012, abs(y - wave2));
    float d3 = 1.0 - smoothstep(0.0, 0.010, abs(y - wave3));

    float ticks = 1.0 - smoothstep(0.0, 0.04, abs(fract(x * 48.0) - 0.5));
    float bandMask = smoothstep(0.18, 0.5, y) * smoothstep(0.82, 0.5, y);

    vec3 bg = vec3(0.043, 0.047, 0.059);
    vec3 orange = vec3(1.0, 0.353, 0.122);
    vec3 emerald = vec3(0.082, 0.725, 0.494);
    vec3 chalk = vec3(0.95, 0.94, 0.92);

    vec3 col = bg;
    col += ticks * bandMask * 0.055 * chalk;
    col += d1 * orange * (0.82 + min(0.5, abs(uVelocity)));
    col += d2 * emerald * 0.55;
    col += d3 * chalk * 0.25;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function ScrollShaderInterlude() {
  const hostRef = useRef(null);
  const { progress, smoothVelocity } = useScrolliteState();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return undefined;

    let disposed = false;
    let runner = null;
    let unsub = null;
    let onMove = null;
    let ro = null;
    let io = null;

    const mountShader = () => {
      if (disposed || runner || !hostRef.current) return;
      runner = createShaderCanvas({
        host,
        vertexSource: VERT,
        fragmentSource: FRAG,
        cols: 32,
        rows: 4,
        alpha: false,
        maxDpr: 1.5,
        getInitialUniforms: () => ({
          uTime: 0,
          uScroll: 0,
          uVelocity: 0,
          uPointer: [0, 0],
        }),
      });
      if (!runner) return;

      const t0 = performance.now();
      unsub = subscribeScrollite((s) => {
        if (!runner) return;
        runner.uniforms.uScroll = s.progress;
        runner.uniforms.uVelocity = s.smoothVelocity;
        if (!runner.isSoftware) runner.uniforms.uTime = (performance.now() - t0) * 0.001;
        runner.scheduleDraw();
      });

      if (!runner.isSoftware) {
        onMove = (e) => {
          const r = host.getBoundingClientRect();
          if (!r.width || !r.height || disposed || !runner) return;
          runner.uniforms.uPointer = [
            ((e.clientX - r.left) / r.width - 0.5) * 2,
            ((e.clientY - r.top) / r.height - 0.5) * 2,
          ];
          runner.uniforms.uTime = (performance.now() - t0) * 0.001;
          runner.scheduleDraw();
        };
        window.addEventListener('pointermove', onMove, { passive: true });
      }

      ro = new ResizeObserver(() => {
        if (!host || disposed || !runner) return;
        runner.resize(host.clientWidth || 1200, host.clientHeight || 88);
        runner.scheduleDraw();
      });
      ro.observe(host);
    };

    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            mountShader();
            io.disconnect();
          }
        },
        { rootMargin: '250px' }
      );
      io.observe(host);
    } else {
      mountShader();
    }

    return () => {
      disposed = true;
      if (io) io.disconnect();
      if (unsub) unsub();
      if (onMove) window.removeEventListener('pointermove', onMove);
      if (ro) ro.disconnect();
      if (runner) runner.dispose();
    };
  }, []);

  return (
    <section
      aria-label="Real-time WebGL telemetry ribbon"
      className="band-stone py-8 md:py-10 px-5 md:px-10"
    >
      <div className="relative max-w-[1320px] mx-auto rounded-[10px] overflow-hidden border border-[rgba(17,18,20,0.12)] bg-[#111214]">
        <div
          ref={hostRef}
          data-testid="scroll-shader-interlude"
          className="w-full h-[68px] md:h-[76px] block"
        />
        <div className="pointer-events-none absolute inset-0 px-5 md:px-6 flex items-center justify-between font-mono-tech text-[10px] tracking-[0.08em] uppercase text-white/80">
          <span className="inline-flex items-center gap-2 bg-[#111214]/70 px-2.5 py-1 rounded-[5px] border border-white/10">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
            Live GLSL Telemetry Signal
          </span>
          <span className="hidden sm:inline-flex items-center gap-4 bg-[#111214]/70 px-2.5 py-1 rounded-[5px] border border-white/10 tabular-nums">
            <span>POS {String(Math.round(progress * 100)).padStart(2, '0')}%</span>
            <span>VEL {smoothVelocity >= 0 ? '+' : ''}{smoothVelocity.toFixed(2)}</span>
            <span className="text-[#4ADE80]">294MS GUARD</span>
          </span>
        </div>
      </div>
    </section>
  );
}
