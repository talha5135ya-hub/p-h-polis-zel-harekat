import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MapId } from '../types/game';
import { MAPS } from '../data/gameData';
import {
  getConcreteTexture,
  getCorrugatedMetalTexture,
  getHazardStripeTexture,
  getMarbleTexture,
  getServerRackTexture,
  getWetAsphaltTexture,
  getWoodCrateTexture,
} from './proceduralTextures';

export interface SpawnPoint {
  x: number;
  z: number;
  rotY: number;
}

export interface BuiltMap {
  root: THREE.Group;
  colliders: THREE.Box3[];
  raycastTargets: THREE.Mesh[];
  playerSpawn: SpawnPoint;
  suspectSpawns: SpawnPoint[];
  civilianSpawns: SpawnPoint[];
  objectivePosition: THREE.Vector3;
  objectiveLedMat: THREE.MeshBasicMaterial;
  dynamicLights: THREE.PointLight[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export function buildTacticalMap(
  mapId: MapId,
  maxAniso: number,
  enableShadows: boolean
): BuiltMap {
  const root = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const raycastTargets: THREE.Mesh[] = [];
  const dynamicLights: THREE.PointLight[] = [];

  // Material-grouped geometry batches for ultra-low draw calls (120+ FPS!)
  const batches = new Map<
    THREE.Material,
    { geos: THREE.BufferGeometry[]; castShadow: boolean; receiveShadow: boolean; collide: boolean }
  >();

  const queueGeo = (
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = true,
    receiveShadow = true
  ) => {
    const transformed = geo.index ? geo.toNonIndexed() : geo.clone();
    transformed.translate(x, y, z);
    if (!transformed.attributes.uv) {
      const count = transformed.attributes.position.count;
      transformed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!batches.has(mat)) {
      batches.set(mat, { geos: [], castShadow, receiveShadow, collide });
    }
    const bucket = batches.get(mat)!;
    bucket.geos.push(transformed);
    geo.dispose();
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = true
  ) => {
    queueGeo(new THREE.BoxGeometry(w, h, d), x, y, z, mat, collide, castShadow, true);
    if (collide) {
      colliders.push(
        new THREE.Box3().setFromCenterAndSize(
          new THREE.Vector3(x, y, z),
          new THREE.Vector3(w, h, d)
        )
      );
    }
  };

  const addCylinder = (
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true
  ) => {
    queueGeo(new THREE.CylinderGeometry(rt, rb, h, 14), x, y, z, mat, collide, true, true);
    if (collide) {
      const r = Math.max(rt, rb) * 2;
      colliders.push(
        new THREE.Box3().setFromCenterAndSize(
          new THREE.Vector3(x, y, z),
          new THREE.Vector3(r, h, r)
        )
      );
    }
  };

  const addWallWithDoor = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height: number,
    thickness: number,
    doorCenterFrac: number,
    doorWidth: number,
    mat: THREE.Material
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const totalLen = Math.hypot(dx, dz);
    const dirX = dx / totalLen;
    const dirZ = dz / totalLen;
    const isHorizontal = Math.abs(dx) > Math.abs(dz);

    const doorCenterDist = totalLen * doorCenterFrac;
    const leftLen = Math.max(0.2, doorCenterDist - doorWidth / 2);
    const rightLen = Math.max(0.2, totalLen - (doorCenterDist + doorWidth / 2));

    if (leftLen > 0.25) {
      const cx = x1 + dirX * (leftLen / 2);
      const cz = z1 + dirZ * (leftLen / 2);
      addBox(
        isHorizontal ? leftLen : thickness,
        height,
        isHorizontal ? thickness : leftLen,
        cx,
        height / 2,
        cz,
        mat
      );
    }

    if (rightLen > 0.25) {
      const start = doorCenterDist + doorWidth / 2;
      const cx = x1 + dirX * (start + rightLen / 2);
      const cz = z1 + dirZ * (start + rightLen / 2);
      addBox(
        isHorizontal ? rightLen : thickness,
        height,
        isHorizontal ? thickness : rightLen,
        cx,
        height / 2,
        cz,
        mat
      );
    }

    const lintelH = Math.max(0.5, height - 2.45);
    const lcx = x1 + dirX * doorCenterDist;
    const lcz = z1 + dirZ * doorCenterDist;
    addBox(
      isHorizontal ? doorWidth : thickness,
      lintelH,
      isHorizontal ? thickness : doorWidth,
      lcx,
      2.45 + lintelH / 2,
      lcz,
      mat
    );
  };

  // Atmospheric Sky Dome (zero performance overhead, realistic horizon gradient)
  const skyTop = mapId === 'compound' ? new THREE.Color(0x1f2d3d) : mapId === 'bank' ? new THREE.Color(0x101826) : new THREE.Color(0x060b14);
  const skyHorizon = new THREE.Color(MAPS[mapId].fogColor);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(120, 20, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: skyTop },
        bottomColor: { value: skyHorizon },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.6, 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, pow(h, 0.7)), 1.0);
        }
      `,
    })
  );
  root.add(skyDome);

  // Shared PBR Materials
  const woodTex = getWoodCrateTexture(maxAniso);
  const matWoodCrate = new THREE.MeshStandardMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.015,
    roughness: 0.84,
    metalness: 0.04,
  });

  const matSteelDark = new THREE.MeshStandardMaterial({
    color: 0x242931,
    roughness: 0.38,
    metalness: 0.82,
  });

  const matDrumBlue = new THREE.MeshStandardMaterial({
    color: 0x1d4368,
    roughness: 0.45,
    metalness: 0.65,
  });

  const concreteWallTex = getConcreteTexture('wall', [68, 72, 78], 6, 2, maxAniso, 0);
  const matConcreteWall = new THREE.MeshStandardMaterial({
    map: concreteWallTex.map,
    bumpMap: concreteWallTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.88,
    metalness: 0.05,
  });

  const matHazard = new THREE.MeshStandardMaterial({
    map: getHazardStripeTexture(maxAniso),
    roughness: 0.6,
  });

  const matLampEmissive = new THREE.MeshBasicMaterial({ color: 0xeaf4ff });
  const matVolumetricCone = new THREE.MeshBasicMaterial({
    color: 0xcbe3ff,
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Volumetric Ceiling Fixture Helper (Max 3 active PointLights for 120+ FPS!)
  const addCeilingFixture = (
    x: number,
    y: number,
    z: number,
    addPointLight: boolean,
    color = 0xdbeafe,
    intensity = 4.2,
    distance = 22
  ) => {
    queueGeo(new THREE.BoxGeometry(1.3, 0.08, 0.28), x, y, z, matLampEmissive, false, false, false);
    queueGeo(
      new THREE.ConeGeometry(2.8, y - 0.1, 14, 1, true),
      x,
      (y - 0.1) / 2,
      z,
      matVolumetricCone,
      false,
      false,
      false
    );
    if (addPointLight) {
      const pt = new THREE.PointLight(color, intensity, distance, 1.4);
      pt.position.set(x, y - 0.35, z);
      root.add(pt);
      dynamicLights.push(pt);
    }
  };

  // Tactical Police SWAT BearCat Vehicle Silhouette at entry courtyard
  const addPoliceCruiser = (x: number, z: number) => {
    const matSwatTruck = new THREE.MeshStandardMaterial({ color: 0x151a24, roughness: 0.35, metalness: 0.72 });
    const matTire = new THREE.MeshStandardMaterial({ color: 0x0e1012, roughness: 0.9 });
    const matRedBar = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    const matBlueBar = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });

    addBox(2.2, 1.4, 4.6, x, 1.15, z, matSwatTruck, true, true); // Armored hull
    addBox(2.05, 0.7, 2.2, x, 2.15, z - 0.2, matSwatTruck, true, true); // Cab roof
    addBox(0.55, 0.12, 0.22, x - 0.45, 2.56, z - 0.2, matRedBar, false, false);
    addBox(0.55, 0.12, 0.22, x + 0.45, 2.56, z - 0.2, matBlueBar, false, false);
    // Wheels
    [-1.08, 1.08].forEach((wx) => {
      [-1.45, 1.45].forEach((wz) => {
        addBox(0.32, 0.78, 0.78, x + wx, 0.39, z + wz, matTire, false, false);
      });
    });
  };

  let playerSpawn: SpawnPoint = { x: 0, z: 18, rotY: 0 };
  let suspectSpawns: SpawnPoint[] = [];
  let civilianSpawns: SpawnPoint[] = [];
  let objectivePosition = new THREE.Vector3(0, 0.5, -14);
  const objectiveLedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  let bounds = { minX: -22, maxX: 22, minZ: -22, maxZ: 22 };

  if (mapId === 'warehouse') {
    const asphalt = getWetAsphaltTexture(18, 18, maxAniso);
    const matAsphalt = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap,
      bumpMap: asphalt.bumpMap,
      bumpScale: 0.014,
      roughness: 0.88,
      metalness: 0.1,
    });
    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), matAsphalt);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.receiveShadow = enableShadows;
    root.add(outerGround);
    raycastTargets.push(outerGround);

    const floorTex = getConcreteTexture('wh_floor', [54, 58, 64], 8, 8, maxAniso, 4);
    const matFloor = new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.01,
      roughness: 0.7,
      metalness: 0.12,
    });
    const hangarFloor = new THREE.Mesh(new THREE.BoxGeometry(34, 0.04, 34), matFloor);
    hangarFloor.position.set(0, 0.02, -2);
    hangarFloor.receiveShadow = enableShadows;
    root.add(hangarFloor);

    const H = 5.4;
    addBox(34, H, 0.45, 0, H / 2, -19, matConcreteWall);
    addBox(0.45, H, 34, -17, H / 2, -2, matConcreteWall);
    addBox(0.45, H, 34, 17, H / 2, -2, matConcreteWall);
    addWallWithDoor(-17, 15, 0, 15, H, 0.45, 0.45, 3.0, matConcreteWall);
    addWallWithDoor(0, 15, 17, 15, H, 0.45, 0.55, 3.0, matConcreteWall);

    addBox(34.5, 0.3, 34.5, 0, H + 0.15, -2, matSteelDark, false, false);

    // Interior Rooms
    addWallWithDoor(-17, 2, -5, 2, 4.0, 0.35, 0.65, 2.2, matConcreteWall);
    addWallWithDoor(-5, -8, -5, 2, 4.0, 0.35, 0.5, 2.2, matConcreteWall);
    addWallWithDoor(5, -4, 17, -4, 4.0, 0.35, 0.35, 2.2, matConcreteWall);
    addWallWithDoor(5, -19, 5, -4, 4.0, 0.35, 0.65, 2.2, matConcreteWall);

    // Shipping Containers
    const blueMetal = getCorrugatedMetalTexture('#1f3b5c', 2, 1, maxAniso);
    const matBlueCont = new THREE.MeshStandardMaterial({
      map: blueMetal.map,
      bumpMap: blueMetal.bumpMap,
      bumpScale: 0.02,
      roughness: 0.52,
      metalness: 0.62,
    });
    const rustMetal = getCorrugatedMetalTexture('#6b2d26', 2, 1, maxAniso);
    const matRustCont = new THREE.MeshStandardMaterial({
      map: rustMetal.map,
      bumpMap: rustMetal.bumpMap,
      bumpScale: 0.02,
      roughness: 0.58,
      metalness: 0.55,
    });

    addBox(2.5, 2.7, 6.2, -1.5, 1.35, 4.5, matBlueCont);
    addBox(2.5, 2.7, 6.2, -1.5, 1.35, -7.5, matRustCont);
    addBox(6.2, 2.7, 2.5, 10.5, 1.35, 5.5, matBlueCont);
    addBox(2.5, 2.7, 6.2, -12.0, 1.35, -9.5, matRustCont);

    // Crates & Oil Drums
    addBox(1.4, 1.4, 1.4, 2.4, 0.7, 8.5, matWoodCrate);
    addBox(1.2, 1.2, 1.2, 3.9, 0.6, 8.8, matWoodCrate);
    addBox(1.4, 1.4, 1.4, -7.5, 0.7, 8.0, matWoodCrate);
    addBox(1.5, 1.5, 1.5, 0.2, 0.75, -13.5, matWoodCrate);
    addBox(1.2, 1.2, 1.2, -10.5, 0.6, -2.5, matWoodCrate);
    addBox(1.2, 1.2, 1.2, 11.2, 0.6, -12.0, matWoodCrate);

    addCylinder(0.38, 0.38, 1.05, 5.5, 0.525, 10.2, matDrumBlue);
    addCylinder(0.38, 0.38, 1.05, 6.3, 0.525, 9.8, matDrumBlue);
    addCylinder(0.38, 0.38, 1.05, -6.2, 0.525, -4.5, matDrumBlue);

    // Hazard-striped tactical barriers + SWAT BearCat in yard
    addBox(3.4, 1.05, 0.6, -5.5, 0.525, 20.5, matConcreteWall);
    addBox(3.4, 0.2, 0.64, -5.5, 0.95, 20.5, matHazard, false, false);
    addBox(3.4, 1.05, 0.6, 5.5, 0.525, 20.5, matConcreteWall);
    addBox(3.4, 0.2, 0.64, 5.5, 0.95, 20.5, matHazard, false, false);
    addPoliceCruiser(4.5, 21.8);

    addBox(0.6, 1.5, 44, -22, 0.75, 2, matConcreteWall);
    addBox(0.6, 1.5, 44, 22, 0.75, 2, matConcreteWall);
    addBox(44, 1.5, 0.6, 0, 0.75, 24.5, matConcreteWall);

    addCeilingFixture(0, 5.1, 10, true, 0xcbdcf5, 5.0, 24);
    addCeilingFixture(-11, 3.8, -3, false);
    addCeilingFixture(11, 3.8, -11, true, 0xffd8b0, 4.8, 22);
    addCeilingFixture(0, 5.1, -13, false);

    const emergencyLight = new THREE.PointLight(0xff3322, 3.6, 14, 1.6);
    emergencyLight.position.set(11.5, 3.4, -15.5);
    root.add(emergencyLight);
    dynamicLights.push(emergencyLight);

    objectivePosition.set(11.5, 0.55, -15.5);
    addBox(1.3, 0.75, 0.9, 11.5, 0.375, -15.5, matSteelDark);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), objectiveLedMat);
    led.position.set(11.5, 0.8, -15.5);
    root.add(led);

    playerSpawn = { x: -3.5, z: 22.0, rotY: 0 };
    suspectSpawns = [
      { x: -1.0, z: 9.5, rotY: 0 },
      { x: -11.0, z: 6.5, rotY: -Math.PI / 4 },
      { x: 9.5, z: 9.0, rotY: Math.PI / 3 },
      { x: -10.5, z: -3.5, rotY: Math.PI / 2 },
      { x: 2.0, z: -8.5, rotY: 0 },
      { x: 11.5, z: -1.0, rotY: -Math.PI / 2 },
      { x: 9.5, z: -14.5, rotY: -Math.PI / 6 },
      { x: -13.5, z: -15.0, rotY: Math.PI / 3 },
      { x: -2.0, z: -15.5, rotY: 0 },
      { x: 14.0, z: -8.0, rotY: -Math.PI / 2 },
      { x: -7.0, z: -12.0, rotY: Math.PI / 4 },
    ];
    civilianSpawns = [
      { x: -14.0, z: -1.5, rotY: 0 },
      { x: 14.5, z: 2.0, rotY: -Math.PI / 2 },
      { x: -3.0, z: -16.5, rotY: Math.PI },
    ];
    bounds = { minX: -20.5, maxX: 20.5, minZ: -18.0, maxZ: 23.5 };
  } else if (mapId === 'bank') {
    const asphalt = getWetAsphaltTexture(16, 16, maxAniso);
    const matStreet = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.85,
    });
    const street = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), matStreet);
    street.rotation.x = -Math.PI / 2;
    street.receiveShadow = enableShadows;
    root.add(street);
    raycastTargets.push(street);

    const marble = getMarbleTexture(maxAniso);
    const matMarble = new THREE.MeshStandardMaterial({
      map: marble.map,
      roughnessMap: marble.roughnessMap,
      roughness: 0.45,
      metalness: 0.1,
    });
    const bankFloor = new THREE.Mesh(new THREE.BoxGeometry(36, 0.04, 34), matMarble);
    bankFloor.position.set(0, 0.02, -1);
    bankFloor.receiveShadow = enableShadows;
    root.add(bankFloor);

    const plasterTex = getConcreteTexture('bank_wall', [165, 162, 155], 6, 2, maxAniso, 0);
    const matPlaster = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      bumpMap: plasterTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.78,
    });
    const matMahogany = new THREE.MeshStandardMaterial({
      color: 0x4b2b1a,
      roughness: 0.42,
      metalness: 0.12,
    });
    const matServer = new THREE.MeshStandardMaterial({
      map: getServerRackTexture(maxAniso),
      roughness: 0.4,
      metalness: 0.7,
    });

    const H = 4.6;
    addBox(36, H, 0.45, 0, H / 2, -18, matPlaster);
    addBox(0.45, H, 34, -18, H / 2, -1, matPlaster);
    addBox(0.45, H, 34, 18, H / 2, -1, matPlaster);
    addWallWithDoor(-18, 16, 18, 16, H, 0.45, 0.5, 3.8, matPlaster);

    addBox(36.4, 0.3, 34.4, 0, H + 0.15, -1, matPlaster, false, false);

    addBox(12, 1.25, 0.7, -4, 0.625, 2.5, matMahogany);
    addBox(0.7, 1.25, 6.5, 2.2, 0.625, -0.5, matMahogany);
    [-8, 8].forEach((px) => {
      [7, -1].forEach((pz) => {
        addBox(0.95, H, 0.95, px, H / 2, pz, matPlaster);
      });
    });

    addWallWithDoor(-18, -6, -4, -6, H, 0.35, 0.75, 2.1, matConcreteWall);
    addWallWithDoor(-4, -18, -4, -6, H, 0.35, 0.45, 2.1, matConcreteWall);
    addBox(1.1, 2.3, 2.4, -14, 1.15, -11, matServer);
    addBox(1.1, 2.3, 2.4, -14, 1.15, -14.5, matServer);
    addBox(1.1, 2.3, 2.4, -10, 1.15, -14.5, matServer);

    addWallWithDoor(5, -5, 18, -5, H, 0.35, 0.3, 2.1, matPlaster);
    addWallWithDoor(5, -18, 5, -5, H, 0.35, 0.65, 2.1, matPlaster);
    addBox(2.6, 0.85, 1.2, 12.5, 0.425, -13.0, matMahogany);

    addBox(2.8, 0.75, 0.85, 11.5, 0.375, 10.0, matMahogany);
    addBox(2.8, 0.75, 0.85, -11.5, 0.375, 10.0, matMahogany);

    addBox(3.8, 1.0, 0.6, -6, 0.5, 21.5, matConcreteWall);
    addBox(3.8, 1.0, 0.6, 6, 0.5, 21.5, matConcreteWall);
    addPoliceCruiser(-7.5, 22.0);
    addBox(44, 1.5, 0.6, 0, 0.75, 25, matConcreteWall);
    addBox(0.6, 1.5, 46, -22, 0.75, 2, matConcreteWall);
    addBox(0.6, 1.5, 46, 22, 0.75, 2, matConcreteWall);

    addCeilingFixture(0, 4.3, 9.5, true, 0xfff1d6, 5.5, 26);
    addCeilingFixture(11, 4.3, 2.0, false);
    addCeilingFixture(-11, 4.3, -12, true, 0x93c5fd, 4.5, 18);
    addCeilingFixture(11.5, 4.3, -12, true, 0xffe4c4, 4.2, 18);

    objectivePosition.set(-7.5, 1.0, -14.5);
    addBox(1.2, 1.6, 0.9, -7.5, 0.8, -14.5, matServer);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.05), objectiveLedMat);
    screen.position.set(-7.5, 1.25, -14.02);
    root.add(screen);

    playerSpawn = { x: 0, z: 22.5, rotY: 0 };
    suspectSpawns = [
      { x: -5.5, z: 8.5, rotY: 0 },
      { x: 5.5, z: 9.0, rotY: 0 },
      { x: -4.0, z: 0.5, rotY: 0 },
      { x: 12.5, z: 5.0, rotY: -Math.PI / 3 },
      { x: -13.5, z: 1.0, rotY: Math.PI / 4 },
      { x: 1.0, z: -10.5, rotY: 0 },
      { x: -12.0, z: -9.5, rotY: Math.PI / 3 },
      { x: -7.0, z: -13.5, rotY: Math.PI / 4 },
      { x: 11.5, z: -11.0, rotY: -Math.PI / 4 },
      { x: 14.5, z: -15.0, rotY: -Math.PI / 2 },
      { x: -15.0, z: -15.5, rotY: Math.PI / 3 },
      { x: 7.5, z: -2.0, rotY: 0 },
    ];
    civilianSpawns = [
      { x: -13.0, z: 11.0, rotY: Math.PI },
      { x: 13.0, z: 11.5, rotY: Math.PI },
      { x: -1.5, z: 1.5, rotY: 0 },
      { x: 15.0, z: -13.5, rotY: -Math.PI / 2 },
    ];
    bounds = { minX: -20.5, maxX: 20.5, minZ: -17.0, maxZ: 24.0 };
  } else {
    const dirtTex = getConcreteTexture('mountain_ground', [72, 66, 56], 18, 18, maxAniso, 0);
    const matDirt = new THREE.MeshStandardMaterial({
      map: dirtTex.map,
      bumpMap: dirtTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.94,
    });
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), matDirt);
    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = enableShadows;
    root.add(terrain);
    raycastTargets.push(terrain);

    const matRock = new THREE.MeshStandardMaterial({ color: 0x3f3c38, roughness: 0.92 });
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const dist = 34 + (i % 3) * 3;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      const rw = 8 + (i % 4) * 3;
      const rh = 6 + (i % 5) * 2.5;
      addBox(rw, rh, rw * 0.8, rx, rh / 2, rz, matRock, false, false);
    }

    const matSandbag = new THREE.MeshStandardMaterial({ color: 0x85785c, roughness: 0.92 });

    addBox(4.5, 1.45, 1.1, -6.5, 0.725, 14.0, matSandbag);
    addBox(4.5, 1.45, 1.1, 6.5, 0.725, 14.0, matSandbag);
    addBox(3.5, 1.45, 1.1, 0, 0.725, 7.5, matSandbag);
    addBox(1.5, 1.5, 1.5, -11, 0.75, 6.0, matWoodCrate);
    addBox(1.5, 1.5, 1.5, 11, 0.75, 5.5, matWoodCrate);
    addCylinder(0.38, 0.38, 1.05, -8.5, 0.525, 13.8, matDrumBlue);
    addCylinder(0.38, 0.38, 1.05, 8.8, 0.525, 13.6, matDrumBlue);

    addBox(46, 2.2, 0.5, 0, 1.1, 25, matConcreteWall);
    addBox(0.5, 2.2, 48, -23, 1.1, 1, matConcreteWall);
    addBox(0.5, 2.2, 48, 23, 1.1, 1, matConcreteWall);

    const bunkerFloorTex = getConcreteTexture('bunker_floor', [58, 60, 58], 6, 4, maxAniso, 2);
    const bunkerFloor = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.04, 20),
      new THREE.MeshStandardMaterial({ map: bunkerFloorTex.map, roughness: 0.8 })
    );
    bunkerFloor.position.set(0, 0.02, -12);
    bunkerFloor.receiveShadow = enableShadows;
    root.add(bunkerFloor);

    const BH = 4.2;
    addBox(36, BH, 0.6, 0, BH / 2, -22, matConcreteWall);
    addBox(0.6, BH, 20, -18, BH / 2, -12, matConcreteWall);
    addBox(0.6, BH, 20, 18, BH / 2, -12, matConcreteWall);
    addWallWithDoor(-18, -2, 0, -2, BH, 0.6, 0.5, 2.8, matConcreteWall);
    addWallWithDoor(0, -2, 18, -2, BH, 0.6, 0.5, 2.8, matConcreteWall);

    addBox(36.8, 0.45, 20.8, 0, BH + 0.22, -12, matConcreteWall, false, false);

    addWallWithDoor(-5, -22, -5, -2, BH, 0.4, 0.38, 2.2, matConcreteWall);
    addWallWithDoor(6, -22, 6, -2, BH, 0.4, 0.65, 2.2, matConcreteWall);
    addBox(1.8, 1.6, 1.8, -12, 0.8, -15, matWoodCrate);
    addBox(1.8, 1.6, 1.8, 12, 0.8, -9, matWoodCrate);
    addBox(2.4, 1.3, 1.1, 0, 0.65, -14, matSteelDark);

    addCeilingFixture(-11, 3.9, -12, true, 0xffd7a8, 4.4, 18);
    addCeilingFixture(0, 3.9, -11, true, 0xd8ebff, 4.6, 18);
    addCeilingFixture(12, 3.9, -12, false);

    objectivePosition.set(0, 1.1, -18.5);
    addBox(2.2, 1.5, 1.0, 0, 0.75, -18.5, matSteelDark);
    const radioLed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), objectiveLedMat);
    radioLed.position.set(0, 1.35, -17.96);
    root.add(radioLed);

    playerSpawn = { x: 0, z: 22.0, rotY: 0 };
    suspectSpawns = [
      { x: -7.5, z: 12.0, rotY: 0 },
      { x: 7.5, z: 11.5, rotY: 0 },
      { x: 0, z: 5.5, rotY: 0 },
      { x: -13.0, z: 3.0, rotY: Math.PI / 4 },
      { x: 13.0, z: 3.0, rotY: -Math.PI / 4 },
      { x: -11.5, z: -7.5, rotY: 0 },
      { x: -13.5, z: -17.5, rotY: Math.PI / 4 },
      { x: 0.5, z: -8.5, rotY: 0 },
      { x: -1.5, z: -16.5, rotY: 0 },
      { x: 12.0, z: -7.0, rotY: -Math.PI / 4 },
      { x: 13.5, z: -17.0, rotY: -Math.PI / 3 },
      { x: -3.5, z: -12.0, rotY: 0 },
      { x: 8.5, z: -15.0, rotY: 0 },
      { x: -16.0, z: 16.0, rotY: Math.PI / 3 },
    ];
    civilianSpawns = [
      { x: -15.5, z: -19.0, rotY: Math.PI / 4 },
      { x: 15.0, z: -19.0, rotY: -Math.PI / 4 },
    ];
    bounds = { minX: -21.5, maxX: 21.5, minZ: -21.0, maxZ: 24.0 };
  }

  // Merge each material bucket into a single draw call!
  batches.forEach((bucket, mat) => {
    if (bucket.geos.length === 0) return;
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) return;

    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = enableShadows && bucket.castShadow;
    mesh.receiveShadow = enableShadows && bucket.receiveShadow;
    root.add(mesh);
    if (bucket.collide) {
      raycastTargets.push(mesh);
    }
  });

  return {
    root,
    colliders,
    raycastTargets,
    playerSpawn,
    suspectSpawns,
    civilianSpawns,
    objectivePosition,
    objectiveLedMat,
    dynamicLights,
    bounds,
  };
}
