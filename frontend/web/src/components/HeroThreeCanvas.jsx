import React, { useEffect, useRef } from 'react';

/**
 * Ultra-restrained spatial WebGL field behind the industrial hardware hero photography:
 * dynamically code-splits Three.js so initial first paint stays <260 KB JS.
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
    let rafId;
    let disposed = false;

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
      const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 50);
      camera.position.set(0, 0.6, 5.2);

      const group = new THREE.Group();
      scene.add(group);

      // Delicate hairline optical gimbal arcs
      const makeArc = (radius, rx, rz, opacity) => {
        const pts = [];
        const count = 128;
        for (let i = 0; i <= count; i += 1) {
          const a = (i / count) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({ color: 0x5d616b, transparent: true, opacity });
        const ring = new THREE.Line(geo, mat);
        ring.rotation.x = rx;
        ring.rotation.z = rz;
        return ring;
      };

      const arc1 = makeArc(2.35, 0.38, -0.14, 0.22);
      const arc2 = makeArc(1.85, -0.25, 0.18, 0.14);
      group.add(arc1);
      group.add(arc2);

      // Subtle spatial calibration particles (matte ink)
      const dotCount = 36;
      const positions = new Float32Array(dotCount * 3);
      for (let i = 0; i < dotCount; i += 1) {
        const a = (i / dotCount) * Math.PI * 2;
        const r = 1.9 + (i % 3) * 0.32;
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = Math.sin(i * 0.7) * 0.45;
        positions[i * 3 + 2] = Math.sin(a) * r;
      }
      const ptsGeo = new THREE.BufferGeometry();
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const ptsMat = new THREE.PointsMaterial({
        color: 0x111214,
        size: 0.032,
        transparent: true,
        opacity: 0.32,
      });
      const pointCloud = new THREE.Points(ptsGeo, ptsMat);
      group.add(pointCloud);

      const pointer = { x: 0, y: 0 };
      onMove = (e) => {
        const r = host.getBoundingClientRect();
        if (!r.width || !r.height) return;
        pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      ro = new ResizeObserver(() => {
        if (!host || disposed) return;
        const nw = host.clientWidth || 720;
        const nh = host.clientHeight || 480;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      });
      ro.observe(host);

      const clock = new THREE.Clock();
      const tick = () => {
        if (disposed) return;
        rafId = requestAnimationFrame(tick);
        const t = clock.getElapsedTime();
        const s = scrollRef.current;
        group.rotation.y += (pointer.x * 0.14 + t * 0.05 + s * 0.4 - group.rotation.y) * 0.05;
        group.rotation.x += (pointer.y * 0.08 + s * 0.12 - group.rotation.x) * 0.05;
        arc1.rotation.y = t * 0.06;
        arc2.rotation.y = -t * 0.08;
        renderer.render(scene, camera);
      };
      tick();
    })();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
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
