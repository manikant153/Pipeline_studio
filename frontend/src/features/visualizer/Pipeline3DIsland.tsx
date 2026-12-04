import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CycleSnapshot } from '../../../../shared/pipeline.contract';

interface Props {
  snapshot: CycleSnapshot | undefined;
}

function makeLabelTexture(title: string, subtitle: string, bgColor: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 242);

  ctx.fillStyle = '#18181B';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 105);

  ctx.font = 'bold 36px monospace';
  ctx.fillText(subtitle, 256, 178);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const Pipeline3DIsland: React.FC<Props> = ({ snapshot }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const stageRefs = useRef<Record<string, { mesh: THREE.Mesh; title: string; hex: string }>>({});
  const fwdExRef = useRef<THREE.Mesh | null>(null);
  const fwdMemRef = useRef<THREE.Mesh | null>(null);
  const camSpherical = useRef({ radius: 17.5, theta: 0.62, phi: 0.92 });
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [preset, setPreset] = useState<'island' | 'front' | 'fwd' | 'top'>('island');

  const updateCam = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    const { radius, theta, phi } = camSpherical.current;
    cam.position.set(
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.cos(theta)
    );
    cam.lookAt(0, 0.4, 0);
  };

  const applyPreset = (p: 'island' | 'front' | 'fwd' | 'top') => {
    setPreset(p);
    if (p === 'island') camSpherical.current = { radius: 17.5, theta: 0.62, phi: 0.92 };
    if (p === 'front') camSpherical.current = { radius: 16, theta: 0, phi: 1.05 };
    if (p === 'fwd') camSpherical.current = { radius: 13.5, theta: 0.35, phi: 0.85 };
    if (p === 'top') camSpherical.current = { radius: 19, theta: 0, phi: 0.25 };
    updateCam();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EEF2F6');

    const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 100);
    cameraRef.current = camera;
    updateCam();

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dir = new THREE.DirectionalLight(0xffffff, 0.65);
    dir.position.set(10, 18, 12);
    scene.add(dir);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(16.5, 0.4, 9.5),
      new THREE.MeshLambertMaterial({ color: 0xF8FAFC })
    );
    board.position.y = -0.25;
    scene.add(board);

    const grid = new THREE.GridHelper(16, 16, 0xCBD5E1, 0xE2E8F0);
    grid.position.y = -0.04;
    scene.add(grid);

    const configs = [
      { key: 'IF',  x: -5.4, color: 0x38BDF8, hex: '#38BDF8', title: '1. IF STAGE' },
      { key: 'ID',  x: -1.8, color: 0xFFD60A, hex: '#FFD60A', title: '2. ID STAGE' },
      { key: 'EX',  x:  1.8, color: 0xA78BFA, hex: '#A78BFA', title: '3. EX STAGE' },
      { key: 'MEM', x:  5.4, color: 0x34D399, hex: '#34D399', title: '4. MEM / WB' },
    ];

    configs.forEach((cfg, idx) => {
      const geo = new THREE.BoxGeometry(2.7, 1.3, 3.2);
      const topMat = new THREE.MeshBasicMaterial({ map: makeLabelTexture(cfg.title, 'IDLE', cfg.hex) });
      const sideMat = new THREE.MeshLambertMaterial({ color: cfg.color });
      const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
      mesh.position.set(cfg.x, 0.65, 0);
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x18181B })));
      scene.add(mesh);
      stageRefs.current[cfg.key] = { mesh, title: cfg.title, hex: cfg.hex };

      if (idx < configs.length - 1) {
        const pipe = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.35, 0.8),
          new THREE.MeshLambertMaterial({ color: 0x18181B })
        );
        pipe.position.set(cfg.x + 1.8, 0.45, 0);
        scene.add(pipe);
      }
    });

    const fwdEx = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.25, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x94A3B8 })
    );
    fwdEx.position.set(1.8, 0.25, 2.3);
    scene.add(fwdEx);
    fwdExRef.current = fwdEx;

    const fwdMem = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.25, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x94A3B8 })
    );
    fwdMem.position.set(3.6, 0.25, 3.1);
    scene.add(fwdMem);
    fwdMemRef.current = fwdMem;

    let dragging = false;
    let prev = { x: 0, y: 0 };
    const onDown = (e: MouseEvent) => { dragging = true; prev = { x: e.clientX, y: e.clientY }; };
    const onUp = () => { dragging = false; };
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      camSpherical.current.theta -= (e.clientX - prev.x) * 0.008;
      camSpherical.current.phi = Math.max(0.25, Math.min(1.42, camSpherical.current.phi - (e.clientY - prev.y) * 0.008));
      prev = { x: e.clientX, y: e.clientY };
      updateCam();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camSpherical.current.radius = Math.max(9, Math.min(28, camSpherical.current.radius + e.deltaY * 0.01));
      updateCam();
    };

    const dom = renderer.domElement;
    dom.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('mousemove', onMove);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container.clientWidth || !container.clientHeight) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('mousemove', onMove);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, []);

  useEffect(() => {
    if (!snapshot) return;
    const occ = snapshot.stageOccupants;
    (['IF', 'ID', 'EX', 'MEM'] as const).forEach((k) => {
      const item = stageRefs.current[k];
      if (!item) return;
      const val = occ[k];
      const active = val !== 'IDLE';
      const bg = snapshot.hasStall && (k === 'ID' || k === 'IF') ? '#FED7AA' : active ? item.hex : '#E2E8F0';
      const mats = item.mesh.material as THREE.MeshBasicMaterial[];
      mats[2].map = makeLabelTexture(item.title, val, bg);
      mats[2].needsUpdate = true;
      item.mesh.position.y = active ? 0.82 : 0.58;
    });

    if (fwdExRef.current) {
      (fwdExRef.current.material as THREE.MeshBasicMaterial).color.setHex(
        snapshot.activeForwarding?.path === 'EX->EX' ? 0x10B981 : 0x94A3B8
      );
    }
    if (fwdMemRef.current) {
      (fwdMemRef.current.material as THREE.MeshBasicMaterial).color.setHex(
        snapshot.activeForwarding?.path === 'MEM->EX' ? 0x10B981 : 0x94A3B8
      );
    }
  }, [snapshot]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 mono text-[11px] font-bold">
          <span className="nb-badge bg-[#38BDF8] px-2.5 py-0.5">IF: {snapshot?.stageOccupants.IF ?? 'IDLE'}</span>
          <span className="nb-badge bg-[#FFD60A] px-2.5 py-0.5">ID: {snapshot?.stageOccupants.ID ?? 'IDLE'}</span>
          <span className="nb-badge bg-[#A78BFA] px-2.5 py-0.5">EX: {snapshot?.stageOccupants.EX ?? 'IDLE'}</span>
          <span className="nb-badge bg-[#34D399] px-2.5 py-0.5">MEM/WB: {snapshot?.stageOccupants.MEM ?? 'IDLE'}</span>
        </div>
        <div className="flex items-center gap-1 bg-[#18181B] text-white p-1 rounded-full text-[11px] font-bold">
          {(['island', 'front', 'fwd', 'top'] as const).map((p) => (
            <button
              key={p}
              onClick={() => applyPreset(p)}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                preset === p ? 'bg-[#FFD60A] text-[#18181B]' : 'hover:text-[#FFD60A]'
              }`}
            >
              {p === 'island' ? 'Island' : p === 'front' ? 'Stage Line' : p === 'fwd' ? 'Fwd Buses' : 'Top Map'}
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full h-[330px] rounded-2xl border-2 border-[#18181B] overflow-hidden bg-[#EEF2F6]">
        <div ref={mountRef} className="w-full h-full" />
        <div className="absolute bottom-2.5 left-2.5 nb-badge bg-[#FFFDF9]/95 px-2.5 py-1 text-[11px] font-bold">
          Drag to orbit 3D pipeline island · Scroll to zoom
        </div>
        {snapshot?.activeForwarding && (
          <div className="absolute top-2.5 right-2.5 nb-badge bg-[#34D399] text-[#18181B] px-3 py-1 text-xs font-bold">
            ⚡ {snapshot.activeForwarding.path} ({snapshot.activeForwarding.reg})
          </div>
        )}
      </div>
    </div>
  );
};
