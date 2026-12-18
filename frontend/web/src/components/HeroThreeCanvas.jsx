import React, { useEffect, useRef } from 'react';
import { subscribeScrollite } from '../lib/useScrollite';

const SHADER_VERT = `
  varying vec2 vUv;
  uniform float uScroll;
  uniform float uVelocity;
  uniform float uTime;

  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(uv.x * 12.0 + uScroll * 10.0 + uTime * 0.45) * 0.04;
    p.z += wave + abs(uVelocity) * 0.06 * cos(uv.y * 8.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const SHADER_FRAG = `
  varying vec2 vUv;
  uniform float uScroll;
  uniform float uVelocity;
  uniform float uTime;

  void main() {
    vec2 c = vUv - 0.5;
    float r = length(c);
    float ringA = 1.0 - smoothstep(0.0, 0.008, abs(r - (0.36 + 0.03 * sin(uScroll * 6.0))));
    float ringB = 1.0 - smoothstep(0.0, 0.006, abs(r - (0.45 - 0.02 * cos(uTime * 0.5))));
    float scan = 1.0 - smoothstep(0.0, 0.015, abs(vUv.y - fract(uTime * 0.14 + uScroll * 1.8)));

    vec3 col = vec3(0.067, 0.071, 0.078);
    vec3 acc = vec3(1.0, 0.353, 0.122);
    float a = ringA * 0.32 + ringB * 0.22 + scan * (0.14 + min(0.25, abs(uVelocity)));
    gl_FragColor = vec4(mix(col, acc, scan * 0.8 + ringA * 0.5), clamp(a, 0.0, 0.55));
  }
`;

/**
 * Scroll-shader & gimbal framing layer behind and perimeter-framing the Hero 3D video bezel:
 * passes scroll & velocity uniforms directly into custom GLSL ShaderMaterial.
 */
export function HeroThreeCanvas({ scrollProgress = 0 }) {
  const hostRef = useRef(null);
  const scrollRef = useRef(scrollProgress);

  useEffect(() => {
    scrollRef.current = scrollProgress;
  }, [scrollProgress]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let renderer;
    let scene;
    let ro;
    let onMove;
    let unsub;
    let rafId;
    let disposed = false;

    const uniforms = {
      uScroll: { value: scrollProgress },
      uVelocity: { value: 0 },
      uTime: { value: 0 },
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

      const w = host.clientWidth || 720;
      const h = host.clientHeight || 480;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 50);
      camera.position.set(0, 0.4, 4.9);

      const group = new THREE.Group();
      scene.add(group);

      const shaderPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 4.2, 24, 18),
        new THREE.ShaderMaterial({
          vertexShader: SHADER_VERT,
          fragmentShader: SHADER_FRAG,
          uniforms,
          transparent: true,
          depthWrite: false,
        })
      );
      shaderPlane.position.z = -0.6;
      scene.add(shaderPlane);

      const makeArc = (radius, rx, rz, opacity) => {
        const pts = [];
        const count = 128;
        for (let i = 0; i <= count; i += 1) {
          const a = (i / count) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({ color: 0xff5a1f, transparent: true, opacity });
        const ring = new THREE.Line(geo, mat);
        ring.rotation.x = rx;
        ring.rotation.z = rz;
        return ring;
      };

      const arc1 = makeArc(2.38, 0.42, -0.14, 0.28);
      const arc2 = makeArc(1.92, -0.28, 0.18, 0.18);
      group.add(arc1);
      group.add(arc2);

      unsub = subscribeScrollite((s) => {
        uniforms.uScroll.value = s.progress;
        uniforms.uVelocity.value = s.smoothVelocity;
        scrollRef.current = s.progress;
      });

      ro = new ResizeObserver(() => {
        if (!host || disposed || !renderer) return;
        const nw = host.clientWidth || 720;
        const nh = host.clientHeight || 480;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      });
      ro.observe(host);

      const pointer = { x: 0, y: 0 };
      onMove = (e) => {
        const r = host.getBoundingClientRect();
        if (!r.width || !r.height || disposed) return;
        pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      const t0 = performance.now();
      const renderStep = (now) => {
        if (disposed) return;
        uniforms.uTime.value = (now - t0) * 0.001;
        group.rotation.y = pointer.x * 0.16 + scrollRef.current * 0.85;
        group.rotation.x = pointer.y * 0.09 + scrollRef.current * 0.22;
        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(renderStep);
      };
      renderStep(t0);
    })();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (unsub) unsub();
      if (ro) ro.disconnect();
      if (onMove) window.removeEventListener('pointermove', onMove);
      if (scene) {
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
      }
      if (renderer) renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      data-testid="hero-three-canvas"
      className="absolute inset-0 pointer-events-none select-none"
      aria-hidden="true"
    />
  );
}
