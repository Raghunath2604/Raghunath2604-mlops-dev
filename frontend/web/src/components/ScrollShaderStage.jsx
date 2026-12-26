import React, { useEffect, useRef } from 'react';
import { subscribeScrollite } from '../lib/useScrollite';
import { createShaderCanvas } from '../lib/webglShader';

const VERTEX_SHADER = `
  precision mediump float;
  attribute vec2 position;
  attribute vec2 uv;
  varying vec2 vUv;
  varying float vElevation;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec2 uPointer;

  void main() {
    vUv = uv;
    vec2 pos = position * 1.1;

    float waveA = sin(pos.x * 2.15 + uScroll * 8.5 + uTime * 0.35);
    float waveB = cos(pos.y * 2.65 - uScroll * 6.2 + uTime * 0.28);
    float ripple = sin((pos.x * 3.1 - pos.y * 2.4) + uScroll * 11.0) * (0.04 + abs(uVelocity) * 0.16);
    float ptrDist = length(uv - (uPointer * 0.5 + 0.5));
    float ptrWell = exp(-ptrDist * 4.2) * (0.035 + abs(uVelocity) * 0.08);

    float elev = (waveA * waveB) * 0.08 + ripple + ptrWell;
    vElevation = elev;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;
  varying float vElevation;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec2 uResolution;

  void main() {
    vec2 aspectUv = vec2(vUv.x * (uResolution.x / max(1.0, uResolution.y)), vUv.y);

    // Subtle Refero architectural millimeter coordinate grid
    vec2 grid = abs(fract(aspectUv * 9.0 - 0.5) - 0.5) / 0.015;
    float line = 1.0 - clamp(min(grid.x, grid.y), 0.0, 1.0);

    // Contour topographic field lines reacting to uScroll & elevation
    float field = vElevation * 18.0 + aspectUv.y * 2.2 - uScroll * 5.4 + sin(aspectUv.x * 3.2 + uScroll * 4.0) * 0.45;
    float contourDist = abs(fract(field) - 0.5);
    float contour = 1.0 - smoothstep(0.0, 0.038, contourDist);

    // Signal orange thermal highlight sweeping gently along scroll ridges
    float thermalMask = smoothstep(0.04, 0.20, vElevation + abs(uVelocity) * 0.09);

    vec3 inkCol = vec3(0.067, 0.071, 0.078);
    vec3 orangeCol = vec3(1.0, 0.353, 0.122);

    vec3 col = mix(inkCol, orangeCol, contour * thermalMask * 0.85);
    float alpha = (line * 0.042) + (contour * (0.048 + min(0.09, abs(uVelocity) * 0.11)));

    float edgeFade = smoothstep(0.95, 0.15, length(vUv - 0.5) * 1.15);
    gl_FragColor = vec4(col, alpha * (0.45 + 0.55 * edgeFade));
  }
`;

export function ScrollShaderStage() {
  const hostRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let runner = null;
    let unsubScroll = null;
    let onMove = null;
    let onResize = null;
    let initTimer = null;
    let idleId = null;

    const boot = () => {
      if (disposed || !hostRef.current) return;
      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;

      runner = createShaderCanvas({
        host,
        vertexSource: VERTEX_SHADER,
        fragmentSource: FRAGMENT_SHADER,
        cols: 16,
        rows: 10,
        alpha: true,
        maxDpr: 1.25,
        getInitialUniforms: () => ({
          uTime: 0,
          uScroll: 0,
          uVelocity: 0,
          uPointer: [0, 0],
          uResolution: [w, h],
        }),
      });
      if (!runner) return;

      const t0 = performance.now();
      unsubScroll = subscribeScrollite((s) => {
        if (!runner) return;
        runner.uniforms.uScroll = s.progress;
        runner.uniforms.uVelocity = s.smoothVelocity;
        if (!reduceMotion && !runner.isSoftware) {
          runner.uniforms.uTime = (performance.now() - t0) * 0.001;
        }
        runner.scheduleDraw();
      });

      if (!reduceMotion && !runner.isSoftware) {
        onMove = (e) => {
          if (!runner) return;
          runner.uniforms.uPointer = [
            (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
            -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1,
          ];
          runner.uniforms.uTime = (performance.now() - t0) * 0.001;
          runner.scheduleDraw();
        };
        window.addEventListener('pointermove', onMove, { passive: true });
      }

      onResize = () => {
        if (!runner) return;
        const nw = window.innerWidth || 1440;
        const nh = window.innerHeight || 900;
        runner.resize(nw, nh);
        runner.uniforms.uResolution = [nw, nh];
        runner.scheduleDraw();
      };
      window.addEventListener('resize', onResize, { passive: true });
    };

    const interactEvents = ['scroll', 'pointermove', 'pointerdown', 'wheel', 'touchstart', 'keydown'];
    const onInteract = () => {
      for (const ev of interactEvents) window.removeEventListener(ev, onInteract);
      boot();
    };
    for (const ev of interactEvents) {
      window.addEventListener(ev, onInteract, { once: true, passive: true });
    }

    return () => {
      disposed = true;
      for (const ev of interactEvents) window.removeEventListener(ev, onInteract);
      if (idleId && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      if (initTimer) window.clearTimeout(initTimer);
      if (unsubScroll) unsubScroll();
      if (onMove) window.removeEventListener('pointermove', onMove);
      if (onResize) window.removeEventListener('resize', onResize);
      if (runner) runner.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      data-testid="scroll-shader-stage"
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
    />
  );
}
