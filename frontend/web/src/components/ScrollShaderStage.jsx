import React, { useEffect, useRef } from 'react';
import { subscribeScrollite } from '../lib/useScrollite';

const VERTEX_SHADER = `
  varying vec2 vUv;
  varying float vElevation;
  uniform float uTime;
  uniform float uScroll;
  uniform float uVelocity;
  uniform vec2 uPointer;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float waveA = sin(pos.x * 2.15 + uScroll * 8.5 + uTime * 0.35);
    float waveB = cos(pos.y * 2.65 - uScroll * 6.2 + uTime * 0.28);
    float ripple = sin((pos.x * 3.1 - pos.y * 2.4) + uScroll * 11.0) * (0.04 + abs(uVelocity) * 0.16);
    float ptrDist = length(uv - (uPointer * 0.5 + 0.5));
    float ptrWell = exp(-ptrDist * 4.2) * (0.035 + abs(uVelocity) * 0.08);

    float elev = (waveA * waveB) * 0.08 + ripple + ptrWell;
    pos.z += elev;
    vElevation = elev;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = `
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

    // Gentle vignette fade near extreme corners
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
    let renderer;
    let scene;
    let material;
    let geometry;
    let rafId;
    let unsubScroll;
    let onMove;
    let onResize;
    let disposed = false;

    const uniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uVelocity: { value: 0 },
      uPointer: { value: { x: 0, y: 0 } },
      uResolution: { value: { x: window.innerWidth || 1440, y: window.innerHeight || 900 } },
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
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      } catch {
        return;
      }

      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(w, h);
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
      camera.position.z = 2;

      uniforms.uPointer.value = new THREE.Vector2(0, 0);
      uniforms.uResolution.value = new THREE.Vector2(w, h);

      geometry = new THREE.PlaneGeometry(2.2, 2.2, 42, 28);
      material = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);

      unsubScroll = subscribeScrollite((s) => {
        uniforms.uScroll.value = s.progress;
        uniforms.uVelocity.value = s.smoothVelocity;
      });

      onMove = (e) => {
        if (disposed) return;
        uniforms.uPointer.value.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        uniforms.uPointer.value.y = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      onResize = () => {
        if (disposed || !renderer) return;
        const nw = window.innerWidth || 1440;
        const nh = window.innerHeight || 900;
        renderer.setSize(nw, nh);
        uniforms.uResolution.value.set(nw, nh);
        renderer.render(scene, camera);
      };
      window.addEventListener('resize', onResize, { passive: true });

      let t0 = performance.now();
      const loop = (now) => {
        if (disposed) return;
        uniforms.uTime.value = reduceMotion ? 0 : (now - t0) * 0.001;
        renderer.render(scene, camera);
        if (!reduceMotion) {
          rafId = window.requestAnimationFrame(loop);
        }
      };
      loop(t0);
    })();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (unsubScroll) unsubScroll();
      if (onMove) window.removeEventListener('pointermove', onMove);
      if (onResize) window.removeEventListener('resize', onResize);
      if (geometry) geometry.dispose();
      if (material) material.dispose();
      if (renderer) renderer.dispose();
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
