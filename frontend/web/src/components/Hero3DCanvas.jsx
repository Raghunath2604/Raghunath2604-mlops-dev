import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../lib/useScrollMotion';

export const HERO_CARDS = [
  {
    id: 'slot-a',
    eyebrow: 'SLOT A · ACTIVE',
    title: 'Jetson Orin NX',
    metric: 'HEALTHY',
    metricColor: '#10B981',
    lines: ['TensorRT 10 · CUDA 12', 'Ed25519 verified digest', 'Serving live inference'],
    summary: 'Current production model stays untouched inside Slot A while updates stage safely.',
  },
  {
    id: 'abi-gate',
    eyebrow: 'ABI PREFLIGHT GATE',
    title: 'Zero Bad Pulls',
    metric: 'VERIFIED',
    metricColor: '#FD562A',
    lines: ['L4T · HailoRT · RKNN', 'Checks driver ABI pre-fetch', 'Blocks bricking mismatches'],
    summary: 'Rejects incompatible runtimes on the device before a single megabyte of model delta downloads.',
  },
  {
    id: 'slot-b',
    eyebrow: 'SLOT B · DELTA OTA',
    title: 'BSDIFF40 + zstd',
    metric: '99.77%',
    metricColor: '#FD562A',
    lines: ['Uncompressed host ONNX*', 'Atomic rename swap', 'Local rollback <300ms'],
    summary: '*99.77% saved on uncompressed host ONNX (7.32% on zip .pt, with full-artifact fallback).',
  },
];

function createCardTexture(THREE, card, isActive) {
  const w = 640;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Machined anodized slate surface
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, isActive ? '#171E2C' : '#121722');
  grad.addColorStop(1, isActive ? '#0F141E' : '#0B0F17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle 8px-aligned circuit dot matrix
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = 24; x < w; x += 32) {
    for (let y = 24; y < h; y += 32) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Top Ignition Vermilion accent hairline (active shines brighter)
  ctx.fillStyle = isActive ? '#FD562A' : 'rgba(253,86,42,0.55)';
  ctx.fillRect(0, 0, w, 6);

  // Crisp inner border
  ctx.strokeStyle = isActive ? 'rgba(253,86,42,0.75)' : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = isActive ? 4 : 2;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // Eyebrow mono label
  ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#9AA4B2';
  ctx.fillText(card.eyebrow, 40, 62);

  // Status dot
  ctx.beginPath();
  ctx.arc(w - 52, 55, 8, 0, Math.PI * 2);
  ctx.fillStyle = card.metricColor;
  ctx.fill();

  // Headline
  ctx.font = '700 44px "Space Grotesk", Inter, sans-serif';
  ctx.fillStyle = '#F2F4F8';
  ctx.fillText(card.title, 40, 128);

  // Metric badge
  ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
  const badgeText = card.metric;
  const tw = ctx.measureText(badgeText).width;
  ctx.fillStyle = card.metricColor === '#10B981' ? 'rgba(16,185,129,0.16)' : 'rgba(253,86,42,0.16)';
  ctx.fillRect(40, 156, tw + 32, 40);
  ctx.strokeStyle = card.metricColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 156, tw + 32, 40);
  ctx.fillStyle = card.metricColor === '#10B981' ? '#6EE7B7' : '#FF825C';
  ctx.fillText(badgeText, 56, 184);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(40, 224, w - 80, 1.5);

  // Telemetry lines
  ctx.font = '500 21px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#CBD5E1';
  card.lines.forEach((line, idx) => {
    ctx.fillStyle = '#FD562A';
    ctx.fillText('>', 40, 274 + idx * 42);
    ctx.fillStyle = '#D5DCE6';
    ctx.fillText(line, 66, 274 + idx * 42);
  });

  // Footer micro-tag
  ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.fillText('MLOPSDE.ME · APACHE 2.0 GO DAEMON · V0.8.1', 40, h - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Hero3DCanvas({ activeIdx, onSelectCard }) {
  const hostRef = useRef(null);
  const activeIdxRef = useRef(activeIdx);
  const onSelectRef = useRef(onSelectCard);
  const [webglReady, setWebglReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    activeIdxRef.current = activeIdx;
  }, [activeIdx]);

  useEffect(() => {
    onSelectRef.current = onSelectCard;
  }, [onSelectCard]);

  useEffect(() => {
    if (reduced) return undefined;
    const host = hostRef.current;
    if (!host) return undefined;
    // Skip eager 765 KB Three.js bundle on narrow mobile viewports or Save-Data so CSS 3D cards paint instantly.
    const isDesktop = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 768px)').matches : window.innerWidth >= 768;
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    if (!isDesktop || saveData) return undefined;

    let disposed = false;
    let rafId = 0;
    let idleId = 0;
    let timerId = 0;
    let cleanupFns = [];

    const bootThree = async () => {
      if (disposed || !hostRef.current) return;
      let THREE;
      try {
        THREE = await import('three');
      } catch {
        if (!disposed) setWebglFailed(true);
        return;
      }
      if (disposed || !hostRef.current) return;

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch {
        if (!disposed) setWebglFailed(true);
        return;
      }

      const width = host.clientWidth || 560;
      const height = host.clientHeight || 440;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.cursor = 'pointer';
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D edge architecture cards');
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
      camera.position.set(0, 0.12, width < 480 ? 8.8 : 7.9);

      // Lighting tuned for Carbon Night + Ignition Vermilion rim
      scene.add(new THREE.AmbientLight(0xdbe4f0, 0.72));
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
      keyLight.position.set(4, 5, 6);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0xfd562a, 1.65);
      rimLight.position.set(-5, -2.5, 4);
      scene.add(rimLight);
      const coolBack = new THREE.PointLight(0x5b7cfa, 1.1, 14);
      coolBack.position.set(3.5, 2.5, -2);
      scene.add(coolBack);

      // Subtle floating node constellation behind cards
      const starGeo = new THREE.BufferGeometry();
      const starCount = 90;
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        starPos[i * 3] = (Math.random() - 0.5) * 11;
        starPos[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
        starPos[i * 3 + 2] = -2.2 - Math.random() * 2.5;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      const starMat = new THREE.PointsMaterial({ color: 0xfd562a, size: 0.045, transparent: true, opacity: 0.45 });
      const stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);

      // Build 3 physical layered edge-compute cards
      const cardW = 3.25;
      const cardH = 2.13;
      const cardD = 0.085;
      const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e2636, metalness: 0.7, roughness: 0.3 });
      const backMat = new THREE.MeshStandardMaterial({ color: 0x0e131d, metalness: 0.55, roughness: 0.42 });
      const geo = new THREE.BoxGeometry(cardW, cardH, cardD);

      const rimGeo = new THREE.BoxGeometry(cardW + 0.05, cardH + 0.05, 0.015);

      const cardMeshes = [];
      const textures = [];
      const rimMats = [];
      const baseSlots = [
        { x: -1.78, y: -0.26, z: -0.95, ry: 0.26, rx: 0.04 },
        { x: 0.0, y: 0.14, z: 0.48, ry: -0.05, rx: -0.02 },
        { x: 1.78, y: -0.32, z: -0.82, ry: -0.26, rx: 0.05 },
      ];

      HERO_CARDS.forEach((card, idx) => {
        const activeTex = createCardTexture(THREE, card, true);
        const idleTex = createCardTexture(THREE, card, false);
        textures.push(activeTex, idleTex);

        const frontMat = new THREE.MeshStandardMaterial({
          map: idx === activeIdxRef.current ? activeTex : idleTex,
          roughness: 0.36,
          metalness: 0.18,
          emissive: new THREE.Color(0x0b0e14),
          emissiveIntensity: 0.22,
        });

        const mesh = new THREE.Mesh(geo, [sideMat, sideMat, sideMat, sideMat, frontMat, backMat]);
        mesh.userData = { cardIndex: idx, activeTex, idleTex, frontMat };

        const rimMat = new THREE.MeshBasicMaterial({
          color: 0xfd562a,
          transparent: true,
          opacity: idx === activeIdxRef.current ? 0.55 : 0.08,
        });
        rimMats.push(rimMat);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.z = -cardD * 0.55;
        mesh.add(rim);

        rootGroup.add(mesh);
        cardMeshes.push(mesh);
      });

      const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
      let hoveredIdx = -1;
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();

      const updatePointer = (e) => {
        const rect = renderer.domElement.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        pointer.tx = Math.max(-1, Math.min(1, nx));
        pointer.ty = Math.max(-1, Math.min(1, ny));
        ndc.set(nx, ny);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(cardMeshes, false);
        hoveredIdx = hits.length ? hits[0].object.userData.cardIndex : -1;
        renderer.domElement.style.cursor = hoveredIdx >= 0 ? 'pointer' : 'grab';
      };

      const onLeave = () => {
        pointer.tx = 0;
        pointer.ty = 0;
        hoveredIdx = -1;
      };

      const onClick = (e) => {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(cardMeshes, false);
        if (hits.length) {
          onSelectRef.current?.(hits[0].object.userData.cardIndex);
        }
      };

      const onResize = () => {
        if (!hostRef.current) return;
        const nw = hostRef.current.clientWidth || 560;
        const nh = hostRef.current.clientHeight || 440;
        camera.aspect = nw / nh;
        camera.position.z = nw < 480 ? 8.8 : 7.9;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
      };

      window.addEventListener('pointermove', updatePointer, { passive: true });
      renderer.domElement.addEventListener('pointerleave', onLeave, { passive: true });
      renderer.domElement.addEventListener('click', onClick);
      window.addEventListener('resize', onResize, { passive: true });

      cleanupFns.push(() => {
        window.removeEventListener('pointermove', updatePointer);
        renderer.domElement.removeEventListener('pointerleave', onLeave);
        renderer.domElement.removeEventListener('click', onClick);
        window.removeEventListener('resize', onResize);
      });

      setWebglReady(true);

      const clock = new THREE.Clock();
      let lastAppliedActive = activeIdxRef.current;

      const animate = () => {
        if (disposed) return;
        rafId = window.requestAnimationFrame(animate);
        const t = clock.getElapsedTime();

        pointer.x += (pointer.tx - pointer.x) * 0.08;
        pointer.y += (pointer.ty - pointer.y) * 0.08;

        rootGroup.rotation.y = pointer.x * 0.19;
        rootGroup.rotation.x = -pointer.y * 0.12;
        stars.rotation.y = t * 0.025 + pointer.x * 0.06;

        const curActive = activeIdxRef.current;
        if (curActive !== lastAppliedActive) {
          lastAppliedActive = curActive;
          cardMeshes.forEach((m, idx) => {
            m.userData.frontMat.map = idx === curActive ? m.userData.activeTex : m.userData.idleTex;
            m.userData.frontMat.needsUpdate = true;
          });
        }

        // Rotate slots smoothly so active card floats center-front
        cardMeshes.forEach((mesh, idx) => {
          const slotOffset = (idx - curActive + 4) % 3; // active -> slot 1 (center)
          const target = baseSlots[slotOffset];
          const isAct = idx === curActive;
          const isHov = idx === hoveredIdx;
          const bob = Math.sin(t * 1.15 + idx * 1.7) * 0.075;
          const scaleTarget = isAct ? (isHov ? 1.07 : 1.04) : (isHov ? 0.94 : 0.88);

          mesh.position.x += (target.x - mesh.position.x) * 0.09;
          mesh.position.y += (target.y + bob + (isHov ? 0.1 : 0) - mesh.position.y) * 0.09;
          mesh.position.z += (target.z + (isHov ? 0.25 : 0) - mesh.position.z) * 0.09;
          mesh.rotation.y += (target.ry + pointer.x * (isAct ? 0.08 : 0.04) - mesh.rotation.y) * 0.09;
          mesh.rotation.x += (target.rx - pointer.y * (isAct ? 0.06 : 0.03) - mesh.rotation.x) * 0.09;
          const nextS = mesh.scale.x + (scaleTarget - mesh.scale.x) * 0.1;
          mesh.scale.set(nextS, nextS, nextS);

          rimMats[idx].opacity += ((isAct ? 0.58 : isHov ? 0.35 : 0.08) - rimMats[idx].opacity) * 0.12;
        });

        renderer.render(scene, camera);
      };

      animate();

      cleanupFns.push(() => {
        geo.dispose();
        rimGeo.dispose();
        starGeo.dispose();
        starMat.dispose();
        sideMat.dispose();
        backMat.dispose();
        rimMats.forEach((m) => m.dispose());
        cardMeshes.forEach((m) => m.userData.frontMat.dispose());
        textures.forEach((tx) => tx.dispose());
        renderer.dispose();
      });
    };

    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(() => { bootThree(); }, { timeout: 1200 });
    } else {
      timerId = window.setTimeout(() => { bootThree(); }, 150);
    }

    return () => {
      disposed = true;
      if (idleId && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      if (timerId) window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
      cleanupFns.forEach((fn) => fn());
    };
  }, [reduced]);

  const showFallback = reduced || webglFailed || !webglReady;

  return (
    <div className="relative w-full h-[300px] sm:h-[400px] lg:h-[464px]">
      {!reduced && !webglFailed && (
        <div ref={hostRef} className="w-full h-full" />
      )}
      {showFallback && (
        <div
          className={`absolute inset-0 flex items-center justify-center px-4 ${
            webglReady && !reduced && !webglFailed ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <div className="relative w-full max-w-[440px] h-[280px]" style={{ perspective: '1200px' }}>
            {HERO_CARDS.map((card, idx) => {
              const isAct = idx === activeIdx;
              const offset = (idx - activeIdx + 4) % 3;
              const tx = offset === 0 ? '-14%' : offset === 2 ? '14%' : '0%';
              const tz = isAct ? '36px' : '-48px';
              const ry = offset === 0 ? '14deg' : offset === 2 ? '-14deg' : '0deg';
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onSelectCard(idx)}
                  className={`absolute inset-0 w-full rounded-[24px] p-6 text-left transition-all duration-500 cursor-pointer border ${
                    isAct
                      ? 'z-20 bg-[#141B29] border-[#FD562A]/80 shadow-[0_24px_64px_-24px_rgba(253,86,42,0.45)]'
                      : 'z-10 bg-[#0F141F]/90 border-white/15 opacity-75 hover:opacity-100'
                  }`}
                  style={{
                    transform: `translate3d(${tx}, ${isAct ? '0px' : '16px'}, ${tz}) rotateY(${ry}) scale(${isAct ? 1 : 0.88})`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#9AA4B2]">{card.eyebrow}</span>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: card.metricColor }} />
                  </div>
                  <div className="mt-4 font-display font-bold text-[26px] text-[#F2F4F8] tracking-[-0.025em]">{card.title}</div>
                  <span
                    className="mt-3 inline-block px-3 py-1 rounded-[8px] font-mono-tech text-[12px] font-semibold"
                    style={{
                      color: card.metricColor === '#10B981' ? '#6EE7B7' : '#FF825C',
                      backgroundColor: card.metricColor === '#10B981' ? 'rgba(16,185,129,0.14)' : 'rgba(253,86,42,0.14)',
                    }}
                  >
                    {card.metric}
                  </span>
                  <div className="mt-5 pt-4 border-t border-white/10 space-y-2 font-mono-tech text-[12px] text-[#CBD5E1]">
                    {card.lines.map((l) => (
                      <div key={l}><span className="text-[#FD562A] mr-2">&gt;</span>{l}</div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
