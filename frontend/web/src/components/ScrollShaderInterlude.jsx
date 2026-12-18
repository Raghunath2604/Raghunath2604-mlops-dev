import React, { useEffect, useRef } from 'react';
import { subscribeScrollite, useScrolliteState } from '../lib/useScrollite';

const VERT = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;

  void main() {
    vUv = uv;
    vec3 p = position;
    float harmonic = sin(uv.x * 10.0 + uTime * 0.9 + uScroll * 14.0) * 0.14;
    float velBoost = cos(uv.x * 18.0 - uScroll * 20.0) * (abs(uVelocity) * 0.22);
    p.y += (harmonic + velBoost) * (0.35 + sin(uv.y * 3.14159) * 0.65);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAG = `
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

    // Hairline vertical oscilloscope tick marks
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

    let renderer;
    let scene;
    let material;
    let geometry;
    let rafId;
    let unsub;
    let onMove;
    let ro;
    let disposed = false;

    const uniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uVelocity: { value: 0 },
      uPointer: { value: { x: 0, y: 0 } },
    };

    (async () => {
      let THREE;
      try {
        THREE = await import('three');
      } catch {
        return;
      }
      if (disposed || !hostRef.current) return;

      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
      } catch {
        return;
      }

      const w = host.clientWidth || 1200;
      const h = host.clientHeight || 88;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
      camera.position.z = 1;

      uniforms.uPointer.value = new THREE.Vector2(0, 0);
      geometry = new THREE.PlaneGeometry(2, 2, 64, 4);
      material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms });
      scene.add(new THREE.Mesh(geometry, material));

      unsub = subscribeScrollite((s) => {
        uniforms.uScroll.value = s.progress;
        uniforms.uVelocity.value = s.smoothVelocity;
      });

      onMove = (e) => {
        const rect = host.getBoundingClientRect();
        if (!rect.width || disposed) return;
        uniforms.uPointer.value.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      ro = new ResizeObserver(() => {
        if (!host || disposed || !renderer) return;
        renderer.setSize(host.clientWidth || 1200, host.clientHeight || 88);
      });
      ro.observe(host);

      const t0 = performance.now();
      const tick = (now) => {
        if (disposed) return;
        uniforms.uTime.value = (now - t0) * 0.001;
        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(tick);
      };
      tick(t0);
    })();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (unsub) unsub();
      if (onMove) window.removeEventListener('pointermove', onMove);
      if (ro) ro.disconnect();
      if (geometry) geometry.dispose();
      if (material) material.dispose();
      if (renderer) renderer.dispose();
    };
  }, []);

  const pct = Math.round(progress * 100);
  const velDisplay = Math.abs(smoothVelocity).toFixed(2);

  return (
    <section
      aria-label="Live GLSL Scroll Shader Telemetry Stream"
      className="relative bg-[#0B0C0F] text-[#F5F4F0] border-y border-white/10 overflow-hidden"
    >
      <div className="max-w-[1340px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        <div className="lg:col-span-4 px-5 md:px-10 py-4 flex flex-col justify-center gap-1">
          <div className="font-mono-tech text-[10px] tracking-[0.14em] uppercase text-[#FF5A1F]">
            GLSL SCROLL SHADER · STREAM 01
          </div>
          <div className="font-mono-tech text-[12px] text-white/90 flex items-center gap-3">
            <span>DEPTH {String(pct).padStart(2, '0')}%</span>
            <span className="text-white/30">/</span>
            <span>VEL {velDisplay}</span>
            <span className="text-white/30">/</span>
            <span className="text-[#34D399]">294ms LOCKED</span>
          </div>
        </div>

        <div className="lg:col-span-8 relative min-h-[80px] bg-[#0B0C0F]">
          <div ref={hostRef} className="absolute inset-0 w-full h-full pointer-events-none" />
          <div className="relative z-10 px-4 md:px-6 py-2 h-full min-h-[80px] flex items-end justify-between pointer-events-none font-mono-tech text-[10px]">
            <span className="px-2 py-0.5 bg-[#0B0C0F]/82 border border-white/10 text-white/75 tracking-wider">
              KL-DIVERGENCE FIELD SHADER
            </span>
            <span className="hidden sm:inline px-2 py-0.5 bg-[#0B0C0F]/82 border border-white/10 text-white/85 tracking-wider">
              BSDIFF4 -97.1% · ED25519
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
