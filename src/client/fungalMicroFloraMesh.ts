import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Crimson Understory Micro-Flora Pack ("BIO-18") — 4-Species High-Detail 3D Xenobotany Prop Pack
 *
 * Built directly from `.agents/style-references/concept_bio18_crimson_micro_flora.jpg` for the
 * NNW Crimson Fungal Ravine (`fungal_mycelium`) biome in Bungie's Marathon (2025) graphic-realism aesthetic:
 *  - 01 // Scarlet Coral-Antler Fungus (`0.65m` tall): Recursive fleshy antler-coral stalks transitioning
 *    from dark burgundy rock-gripping holdfasts into vivid scarlet forks with glowing chalk-pink tips.
 *  - 02 // Bleeding Chalice Cups (`0.35m` tall): Tight asymmetric bouquet of 7 fluted crimson goblet cups
 *    with wavy pale bone-white rolled rims brimming with glossy ruby-red glowing spore-jelly pools.
 *  - 03 // Crimson Dome Toadstool Colony (`0.55m` tall): 8 stout curved fibrous pale-ivory stems topped
 *    with glossy speckled deep-crimson wavy dome caps, recessed dark plum radial gills, and creeping
 *    chalk-white soil mycelium root threads.
 *  - 04 // Star-Vent Spore Puffballs (`0.45m` tall): 4 deeply 7-lobed bruised-bone & burgundy ground bulbs
 *    crowned by glowing rose-scarlet 7-pointed star spore vents emitting faint crimson spore wisps.
 */

export const FUNGAL_MICRO_FLORA_CONSTANTS = {
  CORAL_ANTLER_HEIGHT_M: 0.65,
  CHALICE_CUPS_HEIGHT_M: 0.35,
  TOADSTOOL_COLONY_HEIGHT_M: 0.55,
  STAR_PUFFBALL_HEIGHT_M: 0.45,
} as const;

export interface CreateMicroFloraOptions {
  scale?: number;
  includeGroundPatch?: boolean;
  castShadows?: boolean;
  showSporeMist?: boolean;
  /** 'hero' = full studio detail; 'world' = lighter tessellation for GPU chunk instancing */
  lod?: 'hero' | 'world';
}

export interface FungalMicroFloraStudioScenes {
  coralAntlerSlot: THREE.Group;
  chaliceCupsSlot: THREE.Group;
  toadstoolColonySlot: THREE.Group;
  starPuffballsSlot: THREE.Group;
  lineupScaleSlot: THREE.Group;
  lineupTopSlot: THREE.Group;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 1000000) / 1000000;
  };
}

// =========================================================================
// 1. CACHED PROCEDURAL XENOBOTANY TEXTURES (NODE & BROWSER SAFE)
// =========================================================================

let cachedChaliceCupTex: THREE.CanvasTexture | null | undefined;
let cachedChaliceJellyTex: THREE.CanvasTexture | null | undefined;
let cachedToadstoolCapTex: THREE.CanvasTexture | null | undefined;
let cachedToadstoolGillTex: THREE.CanvasTexture | null | undefined;
let cachedPuffballTexPair: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null | undefined;
let cachedSporeMistTex: THREE.CanvasTexture | null | undefined;

/**
 * Bleeding Chalice Cup UV texture:
 *  - UV.y in [0.00..0.60]: Vertically fluted wine-crimson goblet exterior
 *  - UV.y in [0.60..0.78]: Thick wavy pale bone-white rolled rim lip (`#f0e8e6`)
 *  - UV.y in [0.78..1.00]: Glossy deep ruby-crimson concave cup interior
 */
function getChaliceCupTexture(): THREE.CanvasTexture | null {
  if (cachedChaliceCupTex !== undefined) return cachedChaliceCupTex;
  if (typeof document === 'undefined') {
    cachedChaliceCupTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedChaliceCupTex = null;
    return null;
  }

  // Note: Canvas y = 256 -> UV.y = 0 (rock base); Canvas y = 0 -> UV.y = 1 (inner cup bottom)
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, '#6a1a2a');
  grad.addColorStop(0.14, '#8c1a30');
  grad.addColorStop(0.42, '#b82440');
  grad.addColorStop(0.57, '#d85c72');
  grad.addColorStop(0.63, '#f2eae8'); // Crisp ruffled pale bone-white rolled rim lip!
  grad.addColorStop(0.74, '#eee4e2');
  grad.addColorStop(0.8, '#c82844'); // Descending inside crimson cup wall
  grad.addColorStop(1.0, '#6e0e20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 12 vertical sinew ribs along the exterior goblet body (canvas y = 104..256)
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * 256;
    const g = ctx.createLinearGradient(x, 0, x + 22, 0);
    g.addColorStop(0.0, 'rgba(64, 8, 20, 0.42)');
    g.addColorStop(0.45, 'rgba(255, 168, 184, 0.24)');
    g.addColorStop(1.0, 'rgba(64, 8, 20, 0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 102, 22, 154);
  }

  // Subtle rosy vein wisps hugging underside of white lip
  const rand = createSeededRand(18202);
  ctx.strokeStyle = 'rgba(220, 74, 98, 0.28)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 24; i++) {
    const x = rand() * 256;
    ctx.beginPath();
    ctx.moveTo(x, 112);
    ctx.lineTo(x + (rand() - 0.5) * 10, 88);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedChaliceCupTex = tex;
  return tex;
}

/** Glossy wet ruby-red spore-jelly pool surface inside each Bleeding Chalice Cup. */
function getChaliceJellyTexture(): THREE.CanvasTexture | null {
  if (cachedChaliceJellyTex !== undefined) return cachedChaliceJellyTex;
  if (typeof document === 'undefined') {
    cachedChaliceJellyTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedChaliceJellyTex = null;
    return null;
  }

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0.0, '#ff4862');
  grad.addColorStop(0.55, '#d91634');
  grad.addColorStop(0.88, '#980d24');
  grad.addColorStop(1.0, '#5e0716');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Wet curved white specular meniscus highlights
  ctx.strokeStyle = 'rgba(255, 228, 234, 0.78)';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 128, 86, -2.35, -1.25);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 198, 212, 0.45)';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.arc(128, 128, 74, 0.45, 1.35);
  ctx.stroke();

  // Tiny suspended pale-pink spore glints inside the ruby pool
  const rand = createSeededRand(18299);
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 92;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 232, 238, 0.72)' : 'rgba(255, 130, 152, 0.46)';
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.8 + rand() * 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedChaliceJellyTex = tex;
  return tex;
}

/** Polar-mapped glossy deep-crimson speckled dome cap texture for Crimson Dome Toadstools. */
function getToadstoolCapTexture(): THREE.CanvasTexture | null {
  if (cachedToadstoolCapTex !== undefined) return cachedToadstoolCapTex;
  if (typeof document === 'undefined') {
    cachedToadstoolCapTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedToadstoolCapTex = null;
    return null;
  }

  const grad = ctx.createRadialGradient(256, 256, 14, 256, 256, 252);
  grad.addColorStop(0.0, '#e33b52');
  grad.addColorStop(0.38, '#c8203a');
  grad.addColorStop(0.78, '#961228');
  grad.addColorStop(0.95, '#780e22');
  grad.addColorStop(1.0, '#e4ccd0'); // Crisp subtle pale-blush outer rim margin
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle radial organic sheen streaks
  const rand = createSeededRand(18307);
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 170, 184, 0.14)' : 'rgba(66, 8, 20, 0.22)';
    ctx.lineWidth = 2.0 + rand() * 3.0;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 18, 256 + Math.sin(a) * 18);
    ctx.lineTo(256 + Math.cos(a) * 246, 256 + Math.sin(a) * 246);
    ctx.stroke();
  }

  // Organic pale chalk-pink mushroom cap speckles & warts (matching Panel 03!)
  for (let i = 0; i < 42; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 36 + rand() * 185;
    const rx = 5.5 + rand() * 9.5;
    const ry = rx * (0.65 + rand() * 0.45);
    const sx = 256 + Math.cos(a) * dist;
    const sy = 256 + Math.sin(a) * dist;

    ctx.fillStyle = 'rgba(72, 10, 22, 0.35)';
    ctx.beginPath();
    ctx.ellipse(sx + 1.5, sy + 2.0, rx + 1.5, ry + 1.5, a, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = i % 3 === 0 ? 'rgba(250, 232, 235, 0.88)' : 'rgba(242, 186, 198, 0.76)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, a, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedToadstoolCapTex = tex;
  return tex;
}

/** Dark burgundy & muted rose radial pleated underside gills for Crimson Dome Toadstools. */
function getToadstoolGillTexture(): THREE.CanvasTexture | null {
  if (cachedToadstoolGillTex !== undefined) return cachedToadstoolGillTex;
  if (typeof document === 'undefined') {
    cachedToadstoolGillTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedToadstoolGillTex = null;
    return null;
  }

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0.0, '#4a1424');
  grad.addColorStop(0.55, '#7a283c');
  grad.addColorStop(0.92, '#a84c60');
  grad.addColorStop(1.0, '#e4d4d8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const gills = 40;
  for (let i = 0; i < gills; i++) {
    const a = (i / gills) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(46, 8, 18, 0.72)' : 'rgba(226, 168, 182, 0.42)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 18, 128 + Math.sin(a) * 18);
    ctx.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedToadstoolGillTex = tex;
  return tex;
}

/**
 * Procedural Star-Vent Spore Puffball `map` + `emissiveMap` (512×256 equirectangular-style UVs):
 *  - UV.y = 1 (canvas y = 0) crown 7-pointed glowing rose-scarlet star pore!
 *  - UV.y = 0 (canvas y = 256) bruised bone-ivory fluted bulb base with dark burgundy-plum lobe grooves!
 */
function getStarVentPuffballTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null {
  if (cachedPuffballTexPair !== undefined) return cachedPuffballTexPair;
  if (typeof document === 'undefined') {
    cachedPuffballTexPair = null;
    return null;
  }

  const w = 512;
  const h = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mCtx = mapCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext('2d');

  if (!mCtx || !eCtx) {
    cachedPuffballTexPair = null;
    return null;
  }

  const mImg = mCtx.createImageData(w, h);
  const eImg = eCtx.createImageData(w, h);
  const md = mImg.data;
  const ed = eImg.data;

  for (let py = 0; py < h; py++) {
    const lat = py / (h - 1); // 0 = crown star center, 1 = bottom base
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const theta = u * Math.PI * 2;
      const idx = (py * w + px) * 4;

      // 7 vertical lobe grooves aligned with 3D sculpted 7-lobe geometry: grooves at sin(3.5 * theta) ~ 0
      const groove = Math.pow(Math.abs(Math.sin(3.5 * theta)), 0.42); // 0 in groove crease, 1 on lobe crest
      // 7-pointed glowing crimson star extending slightly further down the 7 vertical grooves!
      const starReach = 0.22 + (1 - groove) * 0.24;
      const inStar = clamp(1 - (lat - starReach * 0.52) / Math.max(0.06, starReach * 0.72), 0, 1);

      // Subtle vertical fibrous striations across the bruised bone-ivory lower bulb
      const fiber = 0.94 + 0.06 * Math.sin(theta * 42 + lat * 6.0);

      // Base pale bruised bone-ivory lobe -> deep plum-crimson crease & upper collar
      const creaseMix = (1 - groove) * 0.75 + clamp(1 - lat * 2.1, 0, 1) * 0.45;
      const boneR = lerp(224, 96, clamp(creaseMix, 0, 1)) * fiber;
      const boneG = lerp(216, 36, clamp(creaseMix, 0, 1)) * fiber;
      const boneB = lerp(210, 52, clamp(creaseMix, 0, 1)) * fiber;

      // Glowing rose-scarlet 7-pointed star vent pore at crown!
      const coreHot = clamp(1 - lat / 0.14, 0, 1);
      const starR = lerp(236, 255, coreHot);
      const starG = lerp(42, 182, coreHot);
      const starB = lerp(78, 198, coreHot);

      const sMix = Math.pow(inStar, 1.35);
      md[idx] = clamp(Math.round(lerp(boneR, starR, sMix)), 0, 255);
      md[idx + 1] = clamp(Math.round(lerp(boneG, starG, sMix)), 0, 255);
      md[idx + 2] = clamp(Math.round(lerp(boneB, starB, sMix)), 0, 255);
      md[idx + 3] = 255;

      // Emissive map brightly lights up the 7-pointed crimson star mouth & radiating crimson fissures!
      const emStr = Math.pow(inStar, 1.55);
      ed[idx] = clamp(Math.round(255 * emStr), 0, 255);
      ed[idx + 1] = clamp(Math.round(lerp(54, 168, coreHot) * emStr), 0, 255);
      ed[idx + 2] = clamp(Math.round(lerp(88, 192, coreHot) * emStr), 0, 255);
      ed[idx + 3] = 255;
    }
  }

  mCtx.putImageData(mImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.needsUpdate = true;

  cachedPuffballTexPair = { map, emissiveMap };
  return cachedPuffballTexPair;
}

function getSporeMistTexture(): THREE.CanvasTexture | null {
  if (cachedSporeMistTex !== undefined) return cachedSporeMistTex;
  if (typeof document === 'undefined') {
    cachedSporeMistTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedSporeMistTex = null;
    return null;
  }
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 92, 124, 0.56)');
  grad.addColorStop(0.48, 'rgba(218, 36, 72, 0.24)');
  grad.addColorStop(1.0, 'rgba(148, 16, 44, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSporeMistTex = tex;
  return tex;
}

// =========================================================================
// 2. SHARED ORGANIC GEOMETRY HELPERS
// =========================================================================

function createGradientOrganicTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colorStops: ReadonlyArray<{ t: number; hex: string }>,
  fluteAmp = 0.04,
  fluteFreq = 4
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const parsed = colorStops.map((s) => ({ t: s.t, col: new THREE.Color(s.hex) }));
  const tmpCol = new THREE.Color();

  const evalColor = (t: number, out: THREE.Color): void => {
    if (t <= parsed[0].t) {
      out.copy(parsed[0].col);
      return;
    }
    for (let i = 0; i < parsed.length - 1; i++) {
      const a = parsed[i];
      const b = parsed[i + 1];
      if (t <= b.t) {
        out.lerpColors(a.col, b.col, clamp((t - a.t) / Math.max(1e-5, b.t - a.t), 0, 1));
        return;
      }
    }
    out.copy(parsed[parsed.length - 1].col);
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPoint(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const rad = lerp(rStart, rEnd, Math.pow(t, 0.85));
    evalColor(t, tmpCol);

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const rMod = rad * (1 + fluteAmp * Math.cos(fluteFreq * phi + t * 1.6));
      positions.push(
        pt.x + (N.x * cosP + B.x * sinP) * rMod,
        pt.y + (N.y * cosP + B.y * sinP) * rMod,
        pt.z + (N.z * cosP + B.z * sinP) * rMod
      );
      uvs.push(j / radialSegs, t);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addBasaltRockCluster(
  parent: THREE.Group,
  radius: number,
  height: number,
  count: number,
  seed: number,
  castShadows: boolean
): void {
  const rand = createSeededRand(seed);
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const matA = new THREE.MeshStandardMaterial({
    color: '#2b3039',
    roughness: 0.88,
    metalness: 0.06,
    flatShading: true,
  });
  const matB = new THREE.MeshStandardMaterial({
    color: '#1e222a',
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  // Central slab
  const centerSlab = new THREE.Mesh(rockGeo, matA);
  centerSlab.position.set(0, height * 0.42, 0);
  centerSlab.scale.set(radius * 0.65, height * 0.56, radius * 0.58);
  centerSlab.rotation.set(0.08, 0.35, -0.06);
  centerSlab.castShadow = castShadows;
  centerSlab.receiveShadow = true;
  parent.add(centerSlab);

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.36;
    const d = radius * (0.42 + rand() * 0.36);
    const rm = new THREE.Mesh(rockGeo, i % 2 === 0 ? matB : matA);
    rm.position.set(Math.cos(a) * d, height * (0.28 + rand() * 0.22), Math.sin(a) * d);
    rm.scale.set(
      radius * (0.28 + rand() * 0.16),
      height * (0.38 + rand() * 0.24),
      radius * (0.24 + rand() * 0.14)
    );
    rm.rotation.set((rand() - 0.5) * 0.4, a + rand(), (rand() - 0.5) * 0.4);
    rm.castShadow = castShadows;
    rm.receiveShadow = true;
    parent.add(rm);
  }
}

// =========================================================================
// 3. SPECIES 01 — SCARLET CORAL-ANTLER FUNGUS (0.65M HEIGHT)
// =========================================================================

export function createScarletCoralAntlerMesh(opts: CreateMicroFloraOptions = {}): THREE.Group {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const isWorldLod = opts.lod === 'world';
  const root = new THREE.Group();
  root.name = 'bio18_scarlet_coral_antler';

  if (opts.includeGroundPatch ?? true) {
    addBasaltRockCluster(root, 0.29, 0.085, 6, 18001, castShadows);
  }

  const branchMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    emissive: new THREE.Color('#7a1026'),
    emissiveIntensity: 0.28,
    roughness: 0.36,
    metalness: 0.03,
  });

  const tipBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffd6e2',
    emissive: new THREE.Color('#ff5484'),
    emissiveIntensity: 1.15,
    roughness: 0.28,
    metalness: 0.02,
  });

  // Thick fused deep-burgundy fleshy basal holdfast gripping the dark volcanic rock
  const baseMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#580e20', roughness: 0.56, metalness: 0.02 })
  );
  baseMound.scale.set(1.15, 0.65, 1.05);
  baseMound.position.set(0, 0.085, 0);
  baseMound.castShadow = castShadows;
  root.add(baseMound);

  const tipGeo = new THREE.SphereGeometry(1.0, isWorldLod ? 5 : 8, isWorldLod ? 4 : 6);
  const rand = createSeededRand(18105);

  const colorAtHeight = (y: number): string => {
    const h01 = clamp((y - 0.06) / 0.56, 0, 1);
    const c = new THREE.Color('#5a0e20');
    if (h01 < 0.45) {
      c.lerp(new THREE.Color('#be1e3c'), h01 / 0.45);
    } else if (h01 < 0.82) {
      c.set('#be1e3c').lerp(new THREE.Color('#f03e60'), (h01 - 0.45) / 0.37);
    } else {
      c.set('#f03e60').lerp(new THREE.Color('#ffccd9'), (h01 - 0.82) / 0.18);
    }
    return '#' + c.getHexString();
  };

  const growAntlerBranch = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    r0: number,
    r1: number,
    depth: number
  ): void => {
    const upBias = new THREE.Vector3(0, 1, 0);
    const midDir = dir.clone().lerp(upBias, 0.08).normalize();
    const endDir = dir.clone().lerp(upBias, 0.28).normalize();
    const p1 = origin.clone().addScaledVector(midDir, length * 0.54);
    const p2 = origin.clone().addScaledVector(endDir, length);

    const c0 = colorAtHeight(origin.y);
    const c1 = colorAtHeight(p2.y);
    const geo = createGradientOrganicTubeGeometry(
      new THREE.CatmullRomCurve3([origin, p1, p2]),
      r0,
      r1,
      isWorldLod ? 5 : 8,
      isWorldLod ? 5 : 7,
      [
        { t: 0, hex: c0 },
        { t: 1, hex: c1 },
      ],
      0.04,
      4
    );
    const mesh = new THREE.Mesh(geo, branchMat);
    mesh.castShadow = castShadows;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (depth <= 0) {
      // Rounded glowing chalk-pink antler tine tip cap!
      const cap = new THREE.Mesh(tipGeo, tipBulbMat);
      cap.position.copy(p2);
      cap.scale.set(r1 * 1.12, r1 * 1.45, r1 * 1.12);
      cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endDir);
      root.add(cap);
      return;
    }

    // Fork cleanly into 2 gracefully wide-spreading staghorn antler tines!
    const sideAxis = new THREE.Vector3().crossVectors(endDir, new THREE.Vector3(0, 1, 0));
    if (sideAxis.lengthSq() < 0.02) sideAxis.set(1, 0, 0);
    sideAxis.normalize();
    const rotAxis = endDir.clone().cross(sideAxis).normalize();
    const forkPlane = sideAxis
      .clone()
      .multiplyScalar(Math.cos(depth * 0.95 + rand() * 0.4))
      .addScaledVector(rotAxis, Math.sin(depth * 0.95 + rand() * 0.4))
      .normalize();

    for (const sign of [-1, 1] as const) {
      const spread = (depth === 2 ? 0.72 : 0.62) + (rand() - 0.5) * 0.14;
      const childDir = endDir
        .clone()
        .addScaledVector(forkPlane, sign * spread)
        .add(new THREE.Vector3(0, 0.1, 0))
        .normalize();
      const childLen = length * (0.72 + rand() * 0.18);
      growAntlerBranch(p2, childDir, childLen, r1 * 0.94, r1 * 0.56, depth - 1);
    }
  };

  // 7 lush wide-spreading coral-antler stalks fanning open like staghorn coral (~0.66m tall × ~0.72m wide!)
  const primarySpecs: Array<{ az: number; pitchOut: number; len: number; r0: number; depth: number }> = [
    { az: 0.18, pitchOut: 0.28, len: 0.22, r0: 0.044, depth: 2 },
    { az: 1.15, pitchOut: 0.78, len: 0.21, r0: 0.038, depth: 2 },
    { az: 2.08, pitchOut: 0.58, len: 0.22, r0: 0.04, depth: 2 },
    { az: 3.08, pitchOut: 0.84, len: 0.2, r0: 0.036, depth: 2 },
    { az: -2.14, pitchOut: 0.54, len: 0.22, r0: 0.042, depth: 2 },
    { az: -1.14, pitchOut: 0.82, len: 0.21, r0: 0.038, depth: 2 },
    { az: -0.42, pitchOut: 0.96, len: 0.17, r0: 0.032, depth: 1 },
  ];
  for (const ps of primarySpecs) {
    const start = new THREE.Vector3(Math.sin(ps.az) * 0.055, 0.08, Math.cos(ps.az) * 0.055);
    const dir = new THREE.Vector3(
      Math.sin(ps.az) * Math.sin(ps.pitchOut),
      Math.cos(ps.pitchOut),
      Math.cos(ps.az) * Math.sin(ps.pitchOut)
    ).normalize();
    growAntlerBranch(start, dir, ps.len, ps.r0, ps.r0 * 0.64, ps.depth);
  }

  if (scale !== 1.0) root.scale.setScalar(scale);
  return root;
}

// =========================================================================
// 4. SPECIES 02 — BLEEDING CHALICE CUPS (0.35M HEIGHT)
// =========================================================================

/**
 * Builds a single continuous sculpted Bleeding Chalice Cup (flared base -> fluted crimson stem ->
 * wavy thick pale bone-white rolled rim lip -> concave hollow ruby-walled cup basin).
 * Verified outward normals everywhere with `(a, b, c), (b, d, c)`!
 */
function createBleedingChaliceCupGeometry(
  rimR: number,
  cupH: number,
  lobePhase: number,
  radSegs = 32
): THREE.BufferGeometry {
  // Profile points [rFactor, yFactor, uvV]: bottom base -> fluted goblet exterior -> thick rolled lip -> inner basin!
  const profile: ReadonlyArray<[number, number, number]> = [
    [0.44, 0.0, 0.0],
    [0.34, 0.14, 0.14],
    [0.38, 0.34, 0.32],
    [0.58, 0.58, 0.48],
    [0.86, 0.82, 0.58],
    [1.0, 0.94, 0.64], // Outer rolled white rim lip
    [1.02, 0.99, 0.69], // Crest of ruffled bone-white rim
    [0.92, 1.0, 0.74], // Inner edge of white lip
    [0.81, 0.91, 0.8], // Inner ruby cup rim
    [0.64, 0.74, 0.9], // Inner cup wall descending into jelly pool
    [0.14, 0.62, 1.0], // Inner cup basin floor
  ];
  const profLen = profile.length;
  const stride = radSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ip = 0; ip < profLen; ip++) {
    const [rf, yf, uvV] = profile[ip];
    const isLipZone = ip >= 4 && ip <= 8;
    const isStemZone = ip >= 1 && ip <= 4;
    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;
      // 7 gentle wavy organic ruffles around the bone-white cup rim + 10 subtle flutes on the stem!
      const lipRuffleR = isLipZone ? 1.0 + 0.08 * Math.sin(theta * 7 + lobePhase) : 1.0;
      const lipRuffleY = isLipZone ? cupH * 0.042 * Math.cos(theta * 6 - lobePhase) : 0.0;
      const stemFlute = isStemZone ? 1.0 + 0.045 * Math.cos(theta * 10) : 1.0;

      const r = rimR * rf * lipRuffleR * stemFlute;
      const y = cupH * yf + lipRuffleY;
      positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      uvs.push(u, uvV);
    }
  }

  for (let ip = 0; ip < profLen - 1; ip++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = ip * stride + ia;
      const b = a + 1;
      const c = (ip + 1) * stride + ia;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBleedingChaliceCupsMesh(opts: CreateMicroFloraOptions = {}): THREE.Group {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const isWorldLod = opts.lod === 'world';
  const root = new THREE.Group();
  root.name = 'bio18_bleeding_chalice_cups';

  if (opts.includeGroundPatch ?? true) {
    addBasaltRockCluster(root, 0.33, 0.072, 7, 18002, castShadows);
  }

  const cupTex = getChaliceCupTexture();
  const jellyTex = getChaliceJellyTexture();

  const cupMat = new THREE.MeshStandardMaterial({
    map: cupTex,
    color: cupTex ? '#ffffff' : '#c82844',
    emissive: new THREE.Color('#4c0a1a'),
    emissiveIntensity: 0.16,
    roughness: 0.34,
    metalness: 0.04,
    side: THREE.FrontSide,
  });

  const jellyMat = new THREE.MeshStandardMaterial({
    map: jellyTex,
    color: jellyTex ? '#ffffff' : '#e61c3a',
    emissive: new THREE.Color('#b8102c'),
    emissiveIntensity: 0.72,
    roughness: 0.06,
    metalness: 0.08,
  });

  // 7 asymmetric waxy upturned Bleeding Chalice Cups (tallest reaching ~0.35m!)
  const cupSpecs: Array<{
    x: number;
    z: number;
    h: number;
    rimR: number;
    tiltX: number;
    tiltZ: number;
    phase: number;
  }> = [
    { x: -0.05, z: -0.08, h: 0.29, rimR: 0.122, tiltX: -0.1, tiltZ: 0.08, phase: 0.4 }, // Tallest rear-left hero cup (~0.35m with rock!)
    { x: 0.08, z: 0.02, h: 0.255, rimR: 0.118, tiltX: 0.12, tiltZ: -0.1, phase: 1.5 }, // Hero front-right cup
    { x: -0.04, z: 0.11, h: 0.195, rimR: 0.095, tiltX: 0.18, tiltZ: 0.06, phase: 2.6 }, // Front-center cup
    { x: -0.18, z: 0.04, h: 0.205, rimR: 0.092, tiltX: 0.14, tiltZ: 0.24, phase: 3.7 }, // Far-left cup
    { x: 0.16, z: -0.11, h: 0.22, rimR: 0.092, tiltX: -0.14, tiltZ: -0.16, phase: 4.8 }, // Rear-right cup
    { x: 0.22, z: 0.03, h: 0.17, rimR: 0.076, tiltX: 0.1, tiltZ: -0.24, phase: 5.5 }, // Outer-right small cup
    { x: 0.13, z: 0.14, h: 0.135, rimR: 0.064, tiltX: 0.22, tiltZ: -0.14, phase: 0.9 }, // Front baby chalice
  ];

  const jellyUnitGeo = new THREE.CircleGeometry(1.0, isWorldLod ? 14 : 24);
  jellyUnitGeo.rotateX(-Math.PI / 2);

  for (const cs of cupSpecs) {
    const cg = new THREE.Group();
    cg.position.set(cs.x, 0.062, cs.z);
    cg.rotation.set(cs.tiltX, cs.phase, cs.tiltZ);

    const cupMesh = new THREE.Mesh(
      createBleedingChaliceCupGeometry(cs.rimR, cs.h, cs.phase, isWorldLod ? 18 : 32),
      cupMat
    );
    cupMesh.castShadow = castShadows;
    cupMesh.receiveShadow = true;
    cg.add(cupMesh);

    // Glossy glowing ruby-red spore-jelly meniscus pool nestled inside the cup!
    const pool = new THREE.Mesh(jellyUnitGeo, jellyMat);
    pool.scale.set(cs.rimR * 0.78, 1, cs.rimR * 0.78);
    pool.position.y = cs.h * 0.84;
    cg.add(pool);

    root.add(cg);
  }

  if (scale !== 1.0) root.scale.setScalar(scale);
  return root;
}

// =========================================================================
// 5. SPECIES 03 — CRIMSON DOME TOADSTOOL COLONY (0.55M HEIGHT)
// =========================================================================

/**
 * Builds a two-sided plump wavy-rimmed toadstool dome cap:
 *  - Group 0 (FrontSide): Glossy speckled deep-crimson outer dome
 *  - Group 1 (FrontSide): Recessed concave dark-plum pleated radial underside gills
 */
function createToadstoolCapGeometry(
  capR: number,
  capH: number,
  wavePhase: number,
  radSegs = 32,
  topRings = 10,
  gillRings = 5
): THREE.BufferGeometry {
  const stride = radSegs + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const topIndices: number[] = [];
  const gillIndices: number[] = [];

  const evalRimY = (theta: number): number =>
    capH * 0.065 * (Math.sin(theta * 5 + wavePhase) * 0.65 + Math.cos(theta * 3 - wavePhase) * 0.35);
  const evalRimR = (theta: number): number =>
    capR * (1.0 + 0.045 * Math.sin(theta * 5 + wavePhase));

  // Group 0: Plump rounded outer dome (v = 0 apex -> v = 1 ruffled outer margin)
  for (let ir = 0; ir <= topRings; ir++) {
    const f = ir / topRings;
    const baseY = capH * Math.pow(Math.cos(f * Math.PI * 0.5), 0.78);
    const radialSin = Math.sin(f * Math.PI * 0.52) / Math.sin(Math.PI * 0.52);
    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;
      const r = evalRimR(theta) * Math.pow(radialSin, 0.88);
      const y = baseY + evalRimY(theta) * f * f;
      positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      const uvR = f * 0.485;
      uvs.push(0.5 + Math.sin(theta) * uvR, 0.5 + Math.cos(theta) * uvR);
    }
  }
  for (let ir = 0; ir < topRings; ir++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
      const d = c + 1;
      topIndices.push(a, c, b, b, c, d);
    }
  }

  // Group 1: Concave pleated dark-burgundy underside gill disc (outer rim -> stem socket)
  const gillBase = positions.length / 3;
  for (let ir = 0; ir <= gillRings; ir++) {
    const f = ir / gillRings; // 0 = outer rim, 1 = inner stem collar
    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;
      const r = lerp(evalRimR(theta) * 0.98, capR * 0.18, f);
      const y = lerp(evalRimY(theta) - 0.008, capH * 0.24, Math.pow(f, 0.75));
      positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      const uvR = lerp(0.485, 0.08, f);
      uvs.push(0.5 + Math.sin(theta) * uvR, 0.5 + Math.cos(theta) * uvR);
    }
  }
  for (let ir = 0; ir < gillRings; ir++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = gillBase + ir * stride + ia;
      const b = a + 1;
      const c = gillBase + (ir + 1) * stride + ia;
      const d = c + 1;
      gillIndices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...topIndices, ...gillIndices]);
  geo.clearGroups();
  geo.addGroup(0, topIndices.length, 0);
  geo.addGroup(topIndices.length, gillIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

export function createCrimsonToadstoolColonyMesh(opts: CreateMicroFloraOptions = {}): THREE.Group {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const isWorldLod = opts.lod === 'world';
  const root = new THREE.Group();
  root.name = 'bio18_crimson_dome_toadstool_colony';

  const rand = createSeededRand(18333);

  if (opts.includeGroundPatch ?? true) {
    // Low volcanic dirt mound + tiny pebbles + 14 creeping chalk-white mycelium root threads (Panel 03!)
    const dirtPts = [
      new THREE.Vector2(0.35, -0.015),
      new THREE.Vector2(0.33, 0.012),
      new THREE.Vector2(0.22, 0.042),
      new THREE.Vector2(0.0, 0.056),
    ];
    const dirt = new THREE.Mesh(
      new THREE.LatheGeometry(dirtPts, 20),
      new THREE.MeshStandardMaterial({ color: '#2b2428', roughness: 0.94, metalness: 0.02 })
    );
    dirt.receiveShadow = true;
    root.add(dirt);

    const pebGeo = new THREE.DodecahedronGeometry(0.024, 0);
    const pebMat = new THREE.MeshStandardMaterial({ color: '#393236', roughness: 0.9, flatShading: true });
    for (let p = 0; p < 7; p++) {
      const a = (p / 7) * Math.PI * 2 + rand() * 0.4;
      const d = 0.16 + rand() * 0.15;
      const pb = new THREE.Mesh(pebGeo, pebMat);
      pb.position.set(Math.cos(a) * d, 0.02, Math.sin(a) * d);
      pb.scale.set(1.2, 0.65, 0.9);
      pb.rotation.set(rand(), rand(), rand());
      root.add(pb);
    }

    const threadMat = new THREE.MeshStandardMaterial({ color: '#ece6e0', roughness: 0.68, metalness: 0.02 });
    const threadCount = isWorldLod ? 8 : 14;
    for (let t = 0; t < threadCount; t++) {
      const a = (t / threadCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const rEnd = 0.24 + rand() * 0.1;
      const w = (rand() - 0.5) * 0.38;
      const tc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.06, 0.06, Math.sin(a) * 0.06),
        new THREE.Vector3(Math.cos(a + w * 0.5) * (rEnd * 0.55), 0.046, Math.sin(a + w * 0.5) * (rEnd * 0.55)),
        new THREE.Vector3(Math.cos(a + w) * rEnd, 0.018, Math.sin(a + w) * rEnd),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(tc, 7, 0.0055, 4, false), threadMat));
    }
  }

  const capTex = getToadstoolCapTexture();
  const gillTex = getToadstoolGillTexture();

  const capMat = new THREE.MeshStandardMaterial({
    map: capTex,
    color: capTex ? '#ffffff' : '#c8203a',
    emissive: new THREE.Color('#4a0816'),
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.04,
    side: THREE.FrontSide,
  });
  const gillMat = new THREE.MeshStandardMaterial({
    map: gillTex,
    color: gillTex ? '#ffffff' : '#6c2234',
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.66,
    metalness: 0.02,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#d8d2cc',
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const stemStops = [
    { t: 0.0, hex: '#9e9590' },
    { t: 0.35, hex: '#e4dfd9' },
    { t: 1.0, hex: '#cfc6c2' },
  ] as const;

  // 8 stout asymmetric toadstools (central hero reaches ~0.55m!)
  const shroomSpecs: Array<{
    x: number;
    z: number;
    h: number;
    capR: number;
    capH: number;
    stemR0: number;
    stemR1: number;
    leanX: number;
    leanZ: number;
    hasRing?: boolean;
    phase: number;
  }> = [
    { x: 0.0, z: -0.02, h: 0.39, capR: 0.185, capH: 0.145, stemR0: 0.056, stemR1: 0.04, leanX: -0.02, leanZ: 0.01, hasRing: true, phase: 0.3 }, // Tall hero (~0.55m!)
    { x: -0.16, z: 0.04, h: 0.24, capR: 0.125, capH: 0.105, stemR0: 0.04, stemR1: 0.028, leanX: -0.055, leanZ: 0.025, phase: 1.4 },
    { x: 0.17, z: -0.02, h: 0.27, capR: 0.135, capH: 0.11, stemR0: 0.042, stemR1: 0.03, leanX: 0.05, leanZ: -0.015, phase: 2.5 },
    { x: 0.07, z: 0.12, h: 0.18, capR: 0.095, capH: 0.088, stemR0: 0.034, stemR1: 0.024, leanX: 0.025, leanZ: 0.04, phase: 3.6 },
    { x: -0.08, z: 0.14, h: 0.145, capR: 0.078, capH: 0.072, stemR0: 0.028, stemR1: 0.02, leanX: -0.025, leanZ: 0.035, phase: 4.7 },
    { x: 0.23, z: 0.11, h: 0.11, capR: 0.058, capH: 0.056, stemR0: 0.022, stemR1: 0.015, leanX: 0.035, leanZ: 0.03, phase: 5.5 },
    { x: -0.24, z: 0.1, h: 0.105, capR: 0.055, capH: 0.052, stemR0: 0.02, stemR1: 0.014, leanX: -0.035, leanZ: 0.02, phase: 0.8 },
    { x: -0.05, z: -0.14, h: 0.21, capR: 0.102, capH: 0.088, stemR0: 0.034, stemR1: 0.024, leanX: -0.02, leanZ: -0.04, phase: 2.1 },
  ];

  const capMaterials = [capMat, gillMat];

  for (const ms of shroomSpecs) {
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ms.x, 0.035, ms.z),
      new THREE.Vector3(ms.x + ms.leanX * 0.45, 0.035 + ms.h * 0.52, ms.z + ms.leanZ * 0.45),
      new THREE.Vector3(ms.x + ms.leanX, 0.035 + ms.h, ms.z + ms.leanZ),
    ]);
    const stemMesh = new THREE.Mesh(
      createGradientOrganicTubeGeometry(
        stemCurve,
        ms.stemR0,
        ms.stemR1,
        isWorldLod ? 7 : 12,
        isWorldLod ? 6 : 8,
        stemStops,
        0.05,
        5
      ),
      stemMat
    );
    stemMesh.castShadow = castShadows;
    stemMesh.receiveShadow = true;
    root.add(stemMesh);

    if (ms.hasRing) {
      const ringPt = stemCurve.getPoint(0.68);
      const collarRing = new THREE.Mesh(
        new THREE.ConeGeometry(ms.stemR1 * 1.65, 0.032, isWorldLod ? 8 : 12, 1, true),
        ringMat
      );
      collarRing.position.copy(ringPt);
      root.add(collarRing);
    }

    const capTop = stemCurve.getPoint(1.0);
    const capMesh = new THREE.Mesh(
      createToadstoolCapGeometry(
        ms.capR,
        ms.capH,
        ms.phase,
        isWorldLod ? 18 : 32,
        isWorldLod ? 6 : 10,
        isWorldLod ? 3 : 5
      ),
      capMaterials
    );
    capMesh.position.set(capTop.x, capTop.y - ms.capH * 0.18, capTop.z);
    capMesh.rotation.set(ms.leanZ * 2.2, ms.phase, -ms.leanX * 2.2);
    capMesh.castShadow = castShadows;
    capMesh.receiveShadow = true;
    root.add(capMesh);
  }

  if (scale !== 1.0) root.scale.setScalar(scale);
  return root;
}

// =========================================================================
// 6. SPECIES 04 — STAR-VENT SPORE PUFFBALLS (0.45M HEIGHT)
// =========================================================================

/**
 * Builds a single deeply 7-lobed bruised-bone & burgundy puffball bulb crowned by a
 * recessed 7-pointed glowing crimson star vent pore!
 */
function createStarVentPuffballGeometry(
  radius: number,
  height: number,
  radSegs = 42,
  latSegs = 22
): THREE.BufferGeometry {
  const stride = radSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= latSegs; il++) {
    const v = il / latSegs; // 0 = crown star crater center, 1 = bottom rock socket
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;

      // 7 deep fleshy onion-like vertical grooves converging cleanly at the star crown!
      const lobeFactor = 1.0 - 0.135 * Math.pow(1 - Math.abs(Math.sin(3.5 * theta)), 2.2) * Math.sin(phi);
      // Slight oblate puffball squash + recessed 7-pointed apical star crater right at crown (v < 0.24)
      const craterDip = v < 0.24 ? Math.pow(1 - v / 0.24, 1.8) * height * 0.14 : 0;
      const r = radius * Math.pow(sinP, 0.92) * lobeFactor;
      const y = height * 0.5 + (height * 0.5) * cosP - craterDip;

      positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      // UV.y = 1 at crown star (canvas y = 0), UV.y = 0 at base (canvas y = 256)
      uvs.push(u, 1 - v);
    }
  }

  for (let il = 0; il < latSegs; il++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = il * stride + ia;
      const b = a + 1;
      const c = (il + 1) * stride + ia;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createStarVentPuffballsMesh(opts: CreateMicroFloraOptions = {}): THREE.Group {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const showSporeMist = opts.showSporeMist ?? true;
  const isWorldLod = opts.lod === 'world';
  const root = new THREE.Group();
  root.name = 'bio18_star_vent_spore_puffballs';

  if (opts.includeGroundPatch ?? true) {
    addBasaltRockCluster(root, 0.34, 0.08, 7, 18004, castShadows);
  }

  const texPair = getStarVentPuffballTextures();
  const puffMat = new THREE.MeshStandardMaterial({
    map: texPair?.map ?? null,
    emissiveMap: texPair?.emissiveMap ?? null,
    color: '#ffffff',
    emissive: new THREE.Color('#ff4068'),
    emissiveIntensity: 1.55,
    roughness: 0.52,
    metalness: 0.03,
  });

  // Exact 4-bulb pyramid cluster matching Panel 04 (tallest rear-center reaching ~0.45m!)
  const bulbSpecs: Array<{
    x: number;
    y: number;
    z: number;
    r: number;
    h: number;
    tiltX: number;
    tiltZ: number;
    ry: number;
  }> = [
    { x: 0.02, y: 0.11, z: -0.07, r: 0.155, h: 0.33, tiltX: 0.12, tiltZ: -0.04, ry: 0.2 }, // Tallest rear-center (~0.44m!)
    { x: -0.17, y: 0.075, z: 0.02, r: 0.128, h: 0.26, tiltX: 0.18, tiltZ: 0.24, ry: 1.1 }, // Left flanking bulb
    { x: 0.18, y: 0.075, z: 0.05, r: 0.124, h: 0.25, tiltX: 0.16, tiltZ: -0.22, ry: 2.3 }, // Right flanking bulb
    { x: 0.0, y: 0.065, z: 0.14, r: 0.122, h: 0.24, tiltX: 0.26, tiltZ: 0.02, ry: 3.5 }, // Plump front-center bulb
  ];

  for (const bs of bulbSpecs) {
    const bulb = new THREE.Mesh(
      createStarVentPuffballGeometry(bs.r, bs.h, isWorldLod ? 22 : 42, isWorldLod ? 12 : 22),
      puffMat
    );
    bulb.position.set(bs.x, bs.y, bs.z);
    bulb.rotation.set(bs.tiltX, bs.ry, bs.tiltZ);
    bulb.castShadow = castShadows;
    bulb.receiveShadow = true;
    root.add(bulb);
  }

  if (showSporeMist) {
    // Faint drifting rose-crimson spore wisps curling gently above the glowing star vents (Panel 04!)
    const mistTex = getSporeMistTexture();
    const mistSpecs: Array<[number, number, number, number, number]> = [
      [0.04, 0.48, -0.06, 0.28, 0.42],
      [0.09, 0.56, -0.08, 0.34, 0.28],
      [-0.19, 0.36, 0.02, 0.22, 0.3],
      [0.19, 0.35, 0.06, 0.21, 0.26],
    ];
    for (const [mx, my, mz, ms, op] of mistSpecs) {
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: mistTex,
          color: '#ff5278',
          transparent: true,
          opacity: op,
          depthWrite: false,
        })
      );
      spr.position.set(mx, my, mz);
      spr.scale.set(ms, ms * 1.15, 1);
      root.add(spr);
    }
  }

  if (scale !== 1.0) root.scale.setScalar(scale);
  return root;
}

// =========================================================================
// 7. STUDIO 6-PANEL TURNAROUND SCENE BUILDER (?modelInspect=prop:fungal_micro_flora)
// =========================================================================

export function createFungalMicroFloraStudioScenes(): FungalMicroFloraStudioScenes {
  const coralAntlerSlot = createScarletCoralAntlerMesh({ includeGroundPatch: true, castShadows: true });
  const chaliceCupsSlot = createBleedingChaliceCupsMesh({ includeGroundPatch: true, castShadows: true });
  const toadstoolColonySlot = createCrimsonToadstoolColonyMesh({ includeGroundPatch: true, castShadows: true });
  const starPuffballsSlot = createStarVentPuffballsMesh({
    includeGroundPatch: true,
    castShadows: true,
    showSporeMist: true,
  });

  // Slot 4: Side-by-side 4-species lineup next to 1.8m Runner silhouette for exact scale verification!
  const lineupScaleSlot = new THREE.Group();
  const runner = createRunnerScaleSilhouette();
  runner.position.set(-1.55, 0, 0.0);
  lineupScaleSlot.add(runner);

  const l1 = createScarletCoralAntlerMesh({ includeGroundPatch: true, castShadows: true });
  l1.position.set(-0.68, 0, 0.05);
  lineupScaleSlot.add(l1);

  const l2 = createBleedingChaliceCupsMesh({ includeGroundPatch: true, castShadows: true });
  l2.position.set(0.08, 0, 0.08);
  lineupScaleSlot.add(l2);

  const l3 = createCrimsonToadstoolColonyMesh({ includeGroundPatch: true, castShadows: true });
  l3.position.set(0.84, 0, 0.05);
  lineupScaleSlot.add(l3);

  const l4 = createStarVentPuffballsMesh({ includeGroundPatch: true, castShadows: true, showSporeMist: true });
  l4.position.set(1.6, 0, 0.06);
  lineupScaleSlot.add(l4);

  // Slot 5: Clean 4-species 2×2 top-down plan cluster (no Runner)
  const lineupTopSlot = new THREE.Group();
  const t1 = createScarletCoralAntlerMesh({ includeGroundPatch: true, castShadows: true });
  t1.position.set(-0.52, 0, -0.45);
  const t2 = createBleedingChaliceCupsMesh({ includeGroundPatch: true, castShadows: true });
  t2.position.set(0.52, 0, -0.45);
  const t3 = createCrimsonToadstoolColonyMesh({ includeGroundPatch: true, castShadows: true });
  t3.position.set(-0.52, 0, 0.45);
  const t4 = createStarVentPuffballsMesh({ includeGroundPatch: true, castShadows: true, showSporeMist: false });
  t4.position.set(0.52, 0, 0.45);
  lineupTopSlot.add(t1, t2, t3, t4);

  return {
    coralAntlerSlot,
    chaliceCupsSlot,
    toadstoolColonySlot,
    starPuffballsSlot,
    lineupScaleSlot,
    lineupTopSlot,
  };
}
