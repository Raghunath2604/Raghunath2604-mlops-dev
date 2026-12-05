import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * Restrained architectural Three.js hardware hero centerpiece.
 * Renders a precision anodized edge-compute carrier board + unified silicon die
 * with soft studio lighting, delicate slate orbit hairlines, and pointer/scroll coupling.
 */
export function HeroThreeCanvas({ scrollProgress = 0 }) {
  const containerRef = useRef(null);
  const progressRef = useRef(scrollProgress);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    progressRef.current = scrollProgress;
  }, [scrollProgress]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    let frameId;
    let disposed = false;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFallback(true);
      return undefined;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 2.35, 5.4);
    camera.lookAt(0, 0, 0);

    // Calibrated gallery lighting — zero neon glow
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.1);
    keyLight.position.set(4.5, 6.5, 4.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e4f5, 0.9);
    rimLight.position.set(-5.0, 2.0, -3.5);
    scene.add(rimLight);

    const orangePinLight = new THREE.PointLight(0xff5a1f, 1.15, 6);
    orangePinLight.position.set(1.2, 0.8, 1.1);
    scene.add(orangePinLight);

    // Hardware Assembly Group
    const assembly = new THREE.Group();
    scene.add(assembly);

    // 1. Matte anodized carrier board base
    const carrierGeo = new THREE.BoxGeometry(2.65, 0.14, 1.85);
    const carrierMat = new THREE.MeshStandardMaterial({
      color: 0x16171a,
      roughness: 0.48,
      metalness: 0.52,
    });
    const carrier = new THREE.Mesh(carrierGeo, carrierMat);
    assembly.add(carrier);

    // Fine anodized edge chamfer frame
    const edgeWireGeo = new THREE.EdgesGeometry(carrierGeo);
    const edgeWireMat = new THREE.LineBasicMaterial({ color: 0x3b3e46, transparent: true, opacity: 0.65 });
    carrier.add(new THREE.LineSegments(edgeWireGeo, edgeWireMat));

    // 2. Brushed aluminum heatsink fin array
    const finMat = new THREE.MeshStandardMaterial({
      color: 0xc9cbd2,
      roughness: 0.28,
      metalness: 0.85,
    });
    const finGeo = new THREE.BoxGeometry(0.06, 0.22, 1.42);
    for (let i = -8; i <= 8; i += 1) {
      if (Math.abs(i) < 3) continue; // reserve center for unified silicon die
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(i * 0.125, 0.17, 0);
      assembly.add(fin);
    }

    // 3. Central Unified Silicon Die (TensorRT / Hailo / RKNN / GGUF Engine)
    const dieSubstrate = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.12, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x26282e, roughness: 0.35, metalness: 0.72 })
    );
    dieSubstrate.position.set(0, 0.12, 0);
    assembly.add(dieSubstrate);

    const dieCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.06, 0.62),
      new THREE.MeshPhysicalMaterial({
        color: 0xf4f5f7,
        roughness: 0.12,
        metalness: 0.18,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      })
    );
    dieCore.position.set(0, 0.21, 0);
    assembly.add(dieCore);

    // Fine micro-grid etched onto silicon die
    const dieGrid = new THREE.GridHelper(0.56, 6, 0xff5a1f, 0x9aa0aa);
    dieGrid.position.set(0, 0.242, 0);
    assembly.add(dieGrid);

    // 4. Industrial calibration orange hardware status beacon
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xff5a1f,
        emissive: 0xff5a1f,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    );
    beacon.position.set(1.08, 0.11, 0.72);
    assembly.add(beacon);

    // 5. Restrained architectural telemetry ring hairlines
    const makeRing = (radius, tiltX, tiltZ, opacity) => {
      const pts = [];
      const segments = 96;
      for (let i = 0; i <= segments; i += 1) {
        const theta = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0x717680, transparent: true, opacity });
      const loop = new THREE.Line(geo, mat);
      loop.rotation.x = tiltX;
      loop.rotation.z = tiltZ;
      return loop;
    };

    const ringOuter = makeRing(2.15, 0.12, -0.06, 0.28);
    const ringInner = makeRing(1.75, -0.08, 0.1, 0.18);
    scene.add(ringOuter);
    scene.add(ringInner);

    // Gentle pointer parallax
    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const clock = new THREE.Clock();
    const animate = () => {
      if (disposed) return;
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const scrollTilt = progressRef.current * 0.65;

      const targetRotY = -0.35 + pointer.x * 0.22 + Math.sin(t * 0.35) * 0.08 + scrollTilt;
      const targetRotX = 0.22 + pointer.y * 0.12 + scrollTilt * 0.2;

      assembly.rotation.y += (targetRotY - assembly.rotation.y) * 0.06;
      assembly.rotation.x += (targetRotX - assembly.rotation.x) * 0.06;
      assembly.position.y = Math.sin(t * 1.1) * 0.045;

      ringOuter.rotation.y = t * 0.12;
      ringInner.rotation.y = -t * 0.16;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, []);

  if (webglFallback) {
    return (
      <div className="w-full h-full min-h-[340px] flex items-center justify-center rounded-2xl border border-[rgba(17,18,20,0.08)] bg-[#FAF9F6]">
        <svg viewBox="0 0 360 220" className="w-72 h-44 text-[#111214]" aria-label="Silicon Hardware Schematic">
          <rect x="45" y="45" width="270" height="130" rx="14" fill="#16171A" />
          <rect x="135" y="68" width="90" height="84" rx="8" fill="#F5F4F0" />
          <line x1="150" y1="88" x2="210" y2="88" stroke="#111214" strokeWidth="2" />
          <line x1="150" y1="110" x2="210" y2="110" stroke="#FF5A1F" strokeWidth="2.5" />
          <line x1="150" y1="132" x2="210" y2="132" stroke="#111214" strokeWidth="2" />
          <circle cx="292" cy="154" r="5" fill="#FF5A1F" />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="hero-three-canvas"
      className="w-full h-[340px] md:h-[430px] relative select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive Three.js multi-silicon carrier board"
    />
  );
}
