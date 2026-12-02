import * as THREE from 'three';

export interface MaterialTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
}

const cache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function getConcreteTexture(
  key: string,
  baseRgb: [number, number, number],
  repeatX = 4,
  repeatY = 4,
  maxAniso = 8,
  gridTiles = 4
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const cacheKey = `concrete_${key}_${repeatX}_${repeatY}_${gridTiles}`;
  const bumpKey = `${cacheKey}_bump`;
  if (cache.has(cacheKey) && cache.has(bumpKey)) {
    return { map: cache.get(cacheKey)!, bumpMap: cache.get(bumpKey)! };
  }

  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, size, size);

  // Subtle multi-scale mineral grain & grime
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4;
    const delta = (Math.random() - 0.5) * 26;
    const cr = Math.max(0, Math.min(255, baseRgb[0] + delta));
    const cg = Math.max(0, Math.min(255, baseRgb[1] + delta));
    const cb = Math.max(0, Math.min(255, baseRgb[2] + delta));
    ctxC.fillStyle = `rgba(${cr},${cg},${cb},0.28)`;
    ctxC.fillRect(x, y, r, r);

    const bVal = Math.max(0, Math.min(255, 128 + delta * 2));
    ctxB.fillStyle = `rgba(${bVal},${bVal},${bVal},0.35)`;
    ctxB.fillRect(x, y, r, r);
  }

  // Subtle stains
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 20 + Math.random() * 55;
    const grad = ctxC.createRadialGradient(x, y, 2, x, y, rad);
    grad.addColorStop(0, 'rgba(10,12,14,0.16)');
    grad.addColorStop(1, 'rgba(10,12,14,0)');
    ctxC.fillStyle = grad;
    ctxC.beginPath();
    ctxC.arc(x, y, rad, 0, Math.PI * 2);
    ctxC.fill();
  }

  // Expansion joints / tile seams
  if (gridTiles > 0) {
    const step = size / gridTiles;
    ctxC.strokeStyle = 'rgba(0,0,0,0.32)';
    ctxC.lineWidth = 2;
    ctxB.strokeStyle = 'rgb(60,60,60)';
    ctxB.lineWidth = 3;
    for (let i = 0; i <= gridTiles; i++) {
      const p = i * step;
      ctxC.beginPath();
      ctxC.moveTo(p, 0);
      ctxC.lineTo(p, size);
      ctxC.moveTo(0, p);
      ctxC.lineTo(size, p);
      ctxC.stroke();

      ctxB.beginPath();
      ctxB.moveTo(p, 0);
      ctxB.lineTo(p, size);
      ctxB.moveTo(0, p);
      ctxB.lineTo(size, p);
      ctxB.stroke();
    }
  }

  const map = finalizeTexture(cColor, true, repeatX, repeatY, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, repeatX, repeatY, maxAniso);
  cache.set(cacheKey, map);
  cache.set(bumpKey, bumpMap);
  return { map, bumpMap };
}

export function getWetAsphaltTexture(
  repeatX = 10,
  repeatY = 10,
  maxAniso = 8
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `asphalt_${repeatX}_${repeatY}`;
  if (cache.has(key)) {
    return {
      map: cache.get(key)!,
      roughnessMap: cache.get(`${key}_rough`)!,
      bumpMap: cache.get(`${key}_bump`)!,
    };
  }
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = '#1b1f24';
  ctxC.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(205,205,205)'; // mostly matte asphalt
  ctxR.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, size, size);

  // Aggregate pebbles
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 28);
    ctxC.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxC.fillRect(x, y, 2, 2);

    const b = 90 + Math.floor(Math.random() * 80);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(x, y, 2, 2);
  }

  // Wet rain puddles (low roughness dark glossy patches)
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 35 + Math.random() * 80;
    const gR = ctxR.createRadialGradient(x, y, 4, x, y, rad);
    gR.addColorStop(0, 'rgba(35,35,35,0.92)');
    gR.addColorStop(0.65, 'rgba(70,70,70,0.65)');
    gR.addColorStop(1, 'rgba(205,205,205,0)');
    ctxR.fillStyle = gR;
    ctxR.beginPath();
    ctxR.arc(x, y, rad, 0, Math.PI * 2);
    ctxR.fill();

    const gC = ctxC.createRadialGradient(x, y, 4, x, y, rad);
    gC.addColorStop(0, 'rgba(10,13,18,0.45)');
    gC.addColorStop(1, 'rgba(10,13,18,0)');
    ctxC.fillStyle = gC;
    ctxC.beginPath();
    ctxC.arc(x, y, rad, 0, Math.PI * 2);
    ctxC.fill();
  }

  const map = finalizeTexture(cColor, true, repeatX, repeatY, maxAniso);
  const roughnessMap = finalizeTexture(cRough, false, repeatX, repeatY, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, repeatX, repeatY, maxAniso);
  cache.set(key, map);
  cache.set(`${key}_rough`, roughnessMap);
  cache.set(`${key}_bump`, bumpMap);
  return { map, roughnessMap, bumpMap };
}

export function getCorrugatedMetalTexture(
  hexColor: string,
  repeatX = 2,
  repeatY = 1,
  maxAniso = 8
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `corrugated_${hexColor}_${repeatX}_${repeatY}`;
  if (cache.has(key)) {
    return { map: cache.get(key)!, bumpMap: cache.get(`${key}_bump`)! };
  }
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = hexColor;
  ctxC.fillRect(0, 0, size, size);

  const ribs = 16;
  const ribW = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const gC = ctxC.createLinearGradient(x, 0, x + ribW, 0);
    gC.addColorStop(0, 'rgba(0,0,0,0.34)');
    gC.addColorStop(0.25, 'rgba(255,255,255,0.12)');
    gC.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    gC.addColorStop(0.75, 'rgba(0,0,0,0.18)');
    gC.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctxC.fillStyle = gC;
    ctxC.fillRect(x, 0, ribW, size);

    const gB = ctxB.createLinearGradient(x, 0, x + ribW, 0);
    gB.addColorStop(0, 'rgb(45,45,45)');
    gB.addColorStop(0.3, 'rgb(210,210,210)');
    gB.addColorStop(0.7, 'rgb(210,210,210)');
    gB.addColorStop(1, 'rgb(45,45,45)');
    ctxB.fillStyle = gB;
    ctxB.fillRect(x, 0, ribW, size);
  }

  // Scratches & weathering
  for (let i = 0; i < 120; i++) {
    ctxC.strokeStyle = 'rgba(20,20,20,0.25)';
    ctxC.lineWidth = 1;
    const sx = Math.random() * size;
    const sy = Math.random() * size;
    ctxC.beginPath();
    ctxC.moveTo(sx, sy);
    ctxC.lineTo(sx + (Math.random() - 0.5) * 30, sy + Math.random() * 14);
    ctxC.stroke();
  }

  const map = finalizeTexture(cColor, true, repeatX, repeatY, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, repeatX, repeatY, maxAniso);
  cache.set(key, map);
  cache.set(`${key}_bump`, bumpMap);
  return { map, bumpMap };
}

export function getWoodCrateTexture(maxAniso = 8): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = 'wood_crate';
  if (cache.has(key)) {
    return { map: cache.get(key)!, bumpMap: cache.get(`${key}_bump`)! };
  }
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = '#6f5237';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(140,140,140)';
  ctxB.fillRect(0, 0, size, size);

  // Horizontal planks
  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const shade = (Math.random() - 0.5) * 18;
    ctxC.fillStyle = `rgb(${112 + shade},${82 + shade},${55 + shade})`;
    ctxC.fillRect(0, y, size, ph - 3);
    ctxC.fillStyle = '#2d1e12';
    ctxC.fillRect(0, y + ph - 3, size, 3);

    ctxB.fillStyle = 'rgb(50,50,50)';
    ctxB.fillRect(0, y + ph - 3, size, 3);

    // Grain lines
    ctxC.strokeStyle = 'rgba(40,24,10,0.25)';
    for (let g = 0; g < 18; g++) {
      const gy = y + Math.random() * (ph - 4);
      ctxC.beginPath();
      ctxC.moveTo(0, gy);
      ctxC.lineTo(size, gy + (Math.random() - 0.5) * 6);
      ctxC.stroke();
    }
  }

  // Outer frame & diagonal brace
  ctxC.strokeStyle = '#4f3823';
  ctxC.lineWidth = 34;
  ctxC.strokeRect(17, 17, size - 34, size - 34);
  ctxC.beginPath();
  ctxC.moveTo(28, 28);
  ctxC.lineTo(size - 28, size - 28);
  ctxC.stroke();

  ctxB.strokeStyle = 'rgb(215,215,215)';
  ctxB.lineWidth = 34;
  ctxB.strokeRect(17, 17, size - 34, size - 34);
  ctxB.beginPath();
  ctxB.moveTo(28, 28);
  ctxB.lineTo(size - 28, size - 28);
  ctxB.stroke();

  const map = finalizeTexture(cColor, true, 1, 1, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, 1, 1, maxAniso);
  cache.set(key, map);
  cache.set(`${key}_bump`, bumpMap);
  return { map, bumpMap };
}

export function getMarbleTexture(maxAniso = 8): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const key = 'bank_marble';
  if (cache.has(key)) {
    return { map: cache.get(key)!, roughnessMap: cache.get(`${key}_rough`)! };
  }
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size);
  const [cRough, ctxR] = makeCanvas(size);

  ctxC.fillStyle = '#c8c5be';
  ctxC.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(52,52,52)'; // polished marble
  ctxR.fillRect(0, 0, size, size);

  // Veining
  for (let i = 0; i < 26; i++) {
    ctxC.strokeStyle = i % 2 === 0 ? 'rgba(95,90,84,0.22)' : 'rgba(245,244,240,0.45)';
    ctxC.lineWidth = 1 + Math.random() * 3;
    ctxC.beginPath();
    let x = Math.random() * size;
    let y = 0;
    ctxC.moveTo(x, y);
    while (y < size) {
      y += 28;
      x += (Math.random() - 0.5) * 45;
      ctxC.lineTo(x, y);
    }
    ctxC.stroke();
  }

  // Tile grout lines (4x4)
  const step = size / 4;
  ctxC.strokeStyle = 'rgba(40,40,42,0.45)';
  ctxC.lineWidth = 3;
  ctxR.strokeStyle = 'rgb(200,200,200)';
  ctxR.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctxC.beginPath();
    ctxC.moveTo(p, 0);
    ctxC.lineTo(p, size);
    ctxC.moveTo(0, p);
    ctxC.lineTo(size, p);
    ctxC.stroke();

    ctxR.beginPath();
    ctxR.moveTo(p, 0);
    ctxR.lineTo(p, size);
    ctxR.moveTo(0, p);
    ctxR.lineTo(size, p);
    ctxR.stroke();
  }

  const map = finalizeTexture(cColor, true, 6, 6, maxAniso);
  const roughnessMap = finalizeTexture(cRough, false, 6, 6, maxAniso);
  cache.set(key, map);
  cache.set(`${key}_rough`, roughnessMap);
  return { map, roughnessMap };
}

export function getGunmetalBumpTexture(maxAniso = 8): THREE.CanvasTexture {
  const key = 'gunmetal_stipple';
  if (cache.has(key)) return cache.get(key)!;
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 7000; i++) {
    const v = 96 + Math.floor(Math.random() * 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  const tex = finalizeTexture(c, false, 3, 3, maxAniso);
  cache.set(key, tex);
  return tex;
}

export function getKevlarTexture(hexBase: string, maxAniso = 8): THREE.CanvasTexture {
  const key = `kevlar_${hexBase}`;
  if (cache.has(key)) return cache.get(key)!;
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = hexBase;
  ctx.fillRect(0, 0, size, size);
  // Ballistic ripstop weave + MOLLE webbing straps
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  for (let y = 24; y < size; y += 36) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, y, size, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y + 1, size, 2);
    for (let x = 16; x < size; x += 32) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x, y, 2, 12);
    }
  }
  const tex = finalizeTexture(c, true, 2, 2, maxAniso);
  cache.set(key, tex);
  return tex;
}

export function getTacticalCamoTexture(
  baseHex: string,
  isCamo: boolean,
  maxAniso = 8
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `fabric_${baseHex}_${isCamo}`;
  if (cache.has(key)) {
    return { map: cache.get(key)!, bumpMap: cache.get(`${key}_bump`)! };
  }
  const size = 256;
  const [cColor, ctxC] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxC.fillStyle = baseHex;
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, size, size);

  if (isCamo) {
    const patches = ['#2d3324', '#5c5540', '#1d2119', '#6e644c'];
    for (let i = 0; i < 42; i++) {
      ctxC.fillStyle = patches[i % patches.length];
      ctxC.globalAlpha = 0.55;
      ctxC.beginPath();
      ctxC.ellipse(
        Math.random() * size,
        Math.random() * size,
        12 + Math.random() * 26,
        7 + Math.random() * 14,
        Math.random() * Math.PI,
        0,
        Math.PI * 2
      );
      ctxC.fill();
    }
    ctxC.globalAlpha = 1.0;
  }

  // Ripstop cloth crosshatch + subtle folds
  ctxC.strokeStyle = 'rgba(0,0,0,0.14)';
  ctxB.strokeStyle = 'rgb(100,100,100)';
  for (let i = 0; i < size; i += 4) {
    ctxC.beginPath();
    ctxC.moveTo(i, 0);
    ctxC.lineTo(i, size);
    ctxC.moveTo(0, i);
    ctxC.lineTo(size, i);
    ctxC.stroke();

    ctxB.beginPath();
    ctxB.moveTo(i, 0);
    ctxB.lineTo(i, size);
    ctxB.stroke();
  }

  for (let f = 0; f < 10; f++) {
    const y = Math.random() * size;
    const grad = ctxC.createLinearGradient(0, y, 0, y + 18);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxC.fillStyle = grad;
    ctxC.fillRect(0, y, size, 18);

    const bGrad = ctxB.createLinearGradient(0, y, 0, y + 18);
    bGrad.addColorStop(0, 'rgba(128,128,128,0)');
    bGrad.addColorStop(0.5, 'rgba(70,70,70,0.7)');
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    ctxB.fillStyle = bGrad;
    ctxB.fillRect(0, y, size, 18);
  }

  const map = finalizeTexture(cColor, true, 2, 2, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, 2, 2, maxAniso);
  cache.set(key, map);
  cache.set(`${key}_bump`, bumpMap);
  return { map, bumpMap };
}

export function getRealisticFaceTexture(
  variant: number,
  balaclava: boolean,
  maxAniso = 4
): THREE.CanvasTexture {
  const key = `face_${variant % 4}_${balaclava}`;
  if (cache.has(key)) return cache.get(key)!;
  const size = 256;
  const [c, ctx] = makeCanvas(size);

  const skinTones = ['#d2a68a', '#c49274', '#b58062', '#dbb59b'];
  const skin = skinTones[variant % skinTones.length];

  if (balaclava) {
    // Knit tactical balaclava base
    ctx.fillStyle = '#181b20';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < size; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    // Eye cutout opening on front (+Z maps near center of sphere UV u=0.25..0.75)
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.44, 52, 20, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Full realistic skin base with cheek & jaw shading
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, size, size);
    const jawShade = ctx.createRadialGradient(size * 0.5, size * 0.45, 20, size * 0.5, size * 0.5, 130);
    jawShade.addColorStop(0, 'rgba(255,235,220,0.12)');
    jawShade.addColorStop(1, 'rgba(40,20,12,0.28)');
    ctx.fillStyle = jawShade;
    ctx.fillRect(0, 0, size, size);

    // Subtle stubble / beard on lower jaw
    if (variant % 2 === 0) {
      ctx.fillStyle = 'rgba(30,22,18,0.34)';
      ctx.beginPath();
      ctx.ellipse(size * 0.5, size * 0.68, 56, 36, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hair cap on top/back
    const hairColors = ['#1e1814', '#382a1e', '#141416', '#4c3a28'];
    ctx.fillStyle = hairColors[variant % hairColors.length];
    ctx.fillRect(0, 0, size, size * 0.28);

    // Nose bridge & mouth shadow
    ctx.fillStyle = 'rgba(85,45,30,0.28)';
    ctx.fillRect(size * 0.485, size * 0.44, 8, 28);
    ctx.fillStyle = 'rgba(115,58,48,0.55)';
    ctx.fillRect(size * 0.44, size * 0.64, 30, 5);
  }

  // Realistic Eyes (sclera, iris, pupil, catchlight, eyebrows)
  [size * 0.41, size * 0.59].forEach((ex) => {
    // Eyebrow
    ctx.fillStyle = '#1b1612';
    ctx.fillRect(ex - 13, size * 0.39, 26, 5);
    // Eye socket shadow
    ctx.fillStyle = 'rgba(30,18,12,0.25)';
    ctx.beginPath();
    ctx.ellipse(ex, size * 0.445, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sclera
    ctx.fillStyle = '#edeae4';
    ctx.beginPath();
    ctx.ellipse(ex, size * 0.445, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Iris & Pupil
    ctx.fillStyle = '#3b2c20';
    ctx.beginPath();
    ctx.arc(ex, size * 0.445, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090a0c';
    ctx.beginPath();
    ctx.arc(ex, size * 0.445, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Specular catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.5, size * 0.44, 1.0, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = finalizeTexture(c, true, 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getHazardStripeTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'hazard_stripe';
  if (cache.has(key)) return cache.get(key)!;
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = '#d99b16';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#14161a';
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - size + 24, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  const tex = finalizeTexture(c, true, 3, 1, maxAniso);
  cache.set(key, tex);
  return tex;
}

export function getServerRackTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'server_rack';
  if (cache.has(key)) return cache.get(key)!;
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = '#14181e';
  ctx.fillRect(0, 0, size, size);
  for (let y = 10; y < size - 10; y += 22) {
    ctx.fillStyle = '#1e242e';
    ctx.fillRect(14, y, size - 28, 16);
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(22, y + 4, size - 90, 8);
    // Blinking-look status LEDs
    ctx.fillStyle = y % 44 === 10 ? '#22c55e' : '#38bdf8';
    ctx.fillRect(size - 56, y + 5, 6, 5);
    if (y % 66 === 10) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(size - 44, y + 5, 6, 5);
    }
  }
  const tex = finalizeTexture(c, true, 1, 2, maxAniso);
  cache.set(key, tex);
  return tex;
}
