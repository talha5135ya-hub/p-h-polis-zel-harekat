import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OperatorId, WeaponAttachments, WeaponId } from '../types/game';
import { OPERATORS } from '../data/gameData';
import { buildOperatorShowcaseModel, buildWeaponModel } from '../engine/weaponBuilder';

interface ShowcaseViewportProps {
  mode: 'weapon' | 'operator';
  weaponId: WeaponId;
  attachments: WeaponAttachments;
  operatorId: OperatorId;
}

export function ShowcaseViewport({
  mode,
  weaponId,
  attachments,
  operatorId,
}: ShowcaseViewportProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const subjectGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const w = container.clientWidth || 720;
    const h = container.clientHeight || 520;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(w, h);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.05, 50);
    camera.position.set(0.55, 0.25, 0.85);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 0.4;
    controls.maxDistance = 4.2;
    controlsRef.current = controls;

    // 3-Point Tactical Studio Lighting
    const hemi = new THREE.HemisphereLight(0xa5c8ff, 0x161920, 0.65);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(3, 5, 4);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x5288d4, 1.35);
    rim.position.set(-4, 2.5, -3);
    scene.add(rim);

    // Ground Pedestal & Soft Contact Shadow
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.18, 0.06, 48),
      new THREE.MeshStandardMaterial({
        color: 0x141820,
        roughness: 0.45,
        metalness: 0.65,
      })
    );
    pedestal.position.y = -0.03;
    pedestal.receiveShadow = !isSoftwareGl;
    scene.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.06, 1.09, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const subjectHolder = new THREE.Group();
    scene.add(subjectHolder);
    subjectGroupRef.current = subjectHolder;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const needsMore = controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty || (needsMore && !isSoftwareGl)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const handleResize = () => {
      const rw = container.clientWidth || 720;
      const rh = container.clientHeight || 520;
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('change', requestRender);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild 3D Weapon or Operator when selections change
  useEffect(() => {
    const holder = subjectGroupRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const requestRender = requestRenderRef.current;
    if (!holder || !camera || !controls || !requestRender) return;

    while (holder.children.length > 0) {
      const child = holder.children[0];
      holder.remove(child);
    }

    if (mode === 'weapon') {
      const built = buildWeaponModel(weaponId, attachments, false);
      built.group.position.set(0, 0.36, 0.06);
      built.group.rotation.y = Math.PI / 2;
      holder.add(built.group);

      camera.position.set(0.08, 0.48, 0.88);
      controls.target.set(0, 0.36, 0);
      controls.minDistance = 0.45;
      controls.maxDistance = 1.65;
    } else {
      const op = OPERATORS[operatorId];
      const model = buildOperatorShowcaseModel(op, weaponId, attachments);
      holder.add(model);

      camera.position.set(0.85, 1.25, 2.35);
      controls.target.set(0, 0.95, 0);
      controls.minDistance = 1.3;
      controls.maxDistance = 3.8;
    }

    controls.update();
    requestRender();
  }, [mode, weaponId, attachments, operatorId]);

  return (
    <div className="relative w-full h-full min-h-[380px]">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute bottom-3 left-4 text-xs text-slate-400 font-mono-tabular">
        360° İnceleme · Sürükleyerek çevir · Tekerlekle yakınlaş
      </div>
    </div>
  );
}
