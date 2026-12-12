import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Veiled Lantern Bell-Cap ("BIO-17") — High-Detail Segmented Bioluminescent 3D Xenobotany Asset
 *
 * Built directly from `.agents/style-references/concept_bio17_veiled_bell_cap.jpg` for the
 * NNW Crimson Fungal Ravine (`fungal_mycelium`) biome in Bungie's Marathon (2025) graphic-realism aesthetic:
 *  - ~1.8m max height × ~1.6m asymmetric 5-stalk cluster perched on craggy dark volcanic basalt rock
 *  - Sinuous shepherd's-crook stalks transitioning from bruised crimson-rose roots -> pale chalk-ivory shafts
 *    -> glossy bruised plum-burgundy arching necks
 *  - 5 sculpted 3D 12-fluted crimson lantern bell-caps with ruffled coral-pink rims and luminous radial rose-pink
 *    bioluminescent underside gills
 *  - Delicate hanging chalk-white organic Voronoi cellular netted lattice veils (indusia) softly backlit
 *    in warm rose-pink by the glowing lantern gills above
 *  - Fused fibrous base collar with 18 creeping bruised-rose -> chalk-white rootlets & 6 tiny baby crimson buds
 */

export const VEILED_BELL_CAP_CONSTANTS = {
  HEIGHT_M: 1.8,
  SPREAD_M: 1.6,
  STALK_COUNT: 5,
  BABY_BUD_COUNT: 6,
  ROOTLET_COUNT: 18,
} as const;

export interface VeiledBellCapStalkRig {
  index: number;
  azimuth: number;
  basePivot: THREE.Group;
  capPivot: THREE.Group;
  capFocusAnchor: THREE.Object3D;
}

export interface VeiledBellCapRig {
  root: THREE.Group;
  baseGroup: THREE.Group;
  clusterGroup: THREE.Group;
  stalks: VeiledBellCapStalkRig[];
  rootCollarAnchor: THREE.Object3D;
}

export interface CreateVeiledBellCapOptions {
  scale?: number;
  includeGroundPatch?: boolean;
  includeScaleRunner?: boolean;
  includeBiolumLight?: boolean;
  castShadows?: boolean;
  /** 'hero' = full studio detail; 'world' = ~3x lighter tessellation for GPU chunk instancing */
  lod?: 'hero' | 'world';
}

export interface VeiledBellCapStudioScenes {
  heroScaleSlot: THREE.Group;
  biolumSlot: THREE.Group;
  cleanOrthoSlot: THREE.Group;
  heroScaleRig: VeiledBellCapRig;
  biolumRig: VeiledBellCapRig;
  cleanOrthoRig: VeiledBellCapRig;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

let cachedCapOuterTex: THREE.CanvasTexture | null | undefined;
let cachedCapInnerGillTex: THREE.CanvasTexture | null | undefined;
let cachedVeilTexPair: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null | undefined;
let cachedStalkBarkTex: THREE.CanvasTexture | null | undefined;

function getBellCapOuterTexture(): THREE.CanvasTexture | null {
  if (cachedCapOuterTex !== undefined) return cachedCapOuterTex;
  if (typeof document === 'undefined') {
    cachedCapOuterTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedCapOuterTex = null;
    return null;
  }

  // Vertical gradient: y = 0 (v = 1) deep crimson apex -> y = 256 (v = 0) luminous glowing coral-pink ruffled rim!
  // Note: in createFlutedBellCapGeometry we map v = 0 at apex -> UV.y = 1.0, v = 1 at rim -> UV.y = 0.0 (canvas y = 256)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0.0, '#6e1124');
  baseGrad.addColorStop(0.28, '#ab1b36');
  baseGrad.addColorStop(0.66, '#de304d');
  baseGrad.addColorStop(0.88, '#f66882');
  baseGrad.addColorStop(1.0, '#ffb0be');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 256);

  // 12 radial flute troughs & luminous glossy rib crests aligned with the 12 3D flutes (DETAIL A!)
  for (let f = 0; f < 12; f++) {
    const cx = ((f + 0.5) / 12) * 512;
    const ridgeX = (f / 12) * 512;

    // Deep velvety crimson flute trough
    const troughGrad = ctx.createLinearGradient(cx - 18, 0, cx + 18, 0);
    troughGrad.addColorStop(0.0, 'rgba(72, 10, 24, 0)');
    troughGrad.addColorStop(0.5, 'rgba(72, 10, 24, 0.44)');
    troughGrad.addColorStop(1.0, 'rgba(72, 10, 24, 0)');
    ctx.fillStyle = troughGrad;
    ctx.fillRect(cx - 18, 0, 36, 244);

    // Translucent glossy rose-coral highlight along each flute ridge
    const ribGrad = ctx.createLinearGradient(ridgeX - 10, 0, ridgeX + 10, 0);
    ribGrad.addColorStop(0.0, 'rgba(255, 196, 208, 0)');
    ribGrad.addColorStop(0.5, 'rgba(255, 196, 208, 0.36)');
    ribGrad.addColorStop(1.0, 'rgba(255, 196, 208, 0)');
    ctx.fillStyle = ribGrad;
    ctx.fillRect(ridgeX - 10, 22, 20, 234);
  }

  // Fine translucent botanical striations sweeping down toward the luminous rim
  const rand = createSeededRand(17102);
  for (let i = 0; i < 64; i++) {
    const x = rand() * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 180, 196, 0.16)' : 'rgba(84, 12, 28, 0.18)';
    ctx.fillRect(x, 12 + rand() * 40, 1.5 + rand() * 2.0, 210);
  }

  // Soft pale coral-ivory highlight lip right at the ruffled skirt margin
  const lipGrad = ctx.createLinearGradient(0, 226, 0, 256);
  lipGrad.addColorStop(0.0, 'rgba(255, 208, 218, 0)');
  lipGrad.addColorStop(0.65, 'rgba(255, 208, 218, 0.42)');
  lipGrad.addColorStop(1.0, 'rgba(255, 230, 236, 0.62)');
  ctx.fillStyle = lipGrad;
  ctx.fillRect(0, 226, 512, 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedCapOuterTex = tex;
  return tex;
}

function getBellCapInnerGillTexture(): THREE.CanvasTexture | null {
  if (cachedCapInnerGillTex !== undefined) return cachedCapInnerGillTex;
  if (typeof document === 'undefined') {
    cachedCapInnerGillTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedCapInnerGillTex = null;
    return null;
  }

  // Radiant warm inner lantern glow: hot peach-pink throat (y = 0) -> vibrant bioluminescent rose-pink -> crimson rim (y = 256)
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#ffdbe4');
  grad.addColorStop(0.28, '#ff98b2');
  grad.addColorStop(0.68, '#f0466e');
  grad.addColorStop(1.0, '#c82446');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 40 crisp radial pleated glowing gill lamellae radiating from inner throat to outer rim (DETAIL A!)
  const gillCount = 40;
  for (let i = 0; i < gillCount; i++) {
    const x = (i / gillCount) * 512;
    const w = 512 / gillCount;
    ctx.fillStyle = 'rgba(130, 14, 42, 0.56)';
    ctx.fillRect(x, 12, w * 0.34, 244);
    ctx.fillStyle = 'rgba(255, 228, 236, 0.66)';
    ctx.fillRect(x + w * 0.42, 0, w * 0.28, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedCapInnerGillTex = tex;
  return tex;
}

/**
 * Generates a seamless periodic 2D Voronoi organic cellular lace net (`indusium` bridal-veil texture)
 * with zero disconnected pixels, rounded fleshy junctions, scalloped lacy hem, and a matching
 * warm rose-pink bioluminescent backlit emissiveMap (DETAIL A & PANEL 02!).
 */
function getLatticeVeilTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null {
  if (cachedVeilTexPair !== undefined) return cachedVeilTexPair;
  if (typeof document === 'undefined') {
    cachedVeilTexPair = null;
    return null;
  }

  const size = 256;
  const cols = 13;
  const rows = 8;
  const rand = createSeededRand(17741);

  // Seed jittered cellular Voronoi sites wrapping cleanly horizontally across x ∈ [0, size)
  const sitesX: number[] = [];
  const sitesY: number[] = [];
  const cellW = size / cols;
  const cellH = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const stagger = (r % 2) * 0.5;
      const sx = ((c + stagger + 0.18 + rand() * 0.64) % cols) * cellW;
      const sy = (r + 0.16 + rand() * 0.68) * cellH;
      sitesX.push(sx);
      sitesY.push(sy);
    }
  }
  const siteCount = sitesX.length;

  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mapCtx = mapCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const emCtx = emCanvas.getContext('2d');

  if (!mapCtx || !emCtx) {
    cachedVeilTexPair = null;
    return null;
  }

  const mapImg = mapCtx.createImageData(size, size);
  const emImg = emCtx.createImageData(size, size);
  const md = mapImg.data;
  const ed = emImg.data;

  for (let py = 0; py < size; py++) {
    const v = py / (size - 1); // 0 = upper collar inside glowing cap, 1 = lower lacy skirt hem
    // Slightly tighter web at top collar -> wider delicate open lace pores toward lower skirt
    const ridgeThresh = lerp(5.2, 4.1, v);
    // Warm rose backlit glow strongest near top collar (inside glowing gills), fading gracefully down skirt
    const glowFactor = Math.pow(clamp(1 - v * 1.18, 0, 1), 1.35);

    for (let px = 0; px < size; px++) {
      const u = px / size;
      // Organic wavy scalloped lower hem so the lace skirt terminates in natural rounded loops!
      const hemY = 0.9 + 0.048 * Math.sin(u * Math.PI * 2 * 13) + 0.024 * Math.cos(u * Math.PI * 2 * 7 + 1.1);
      const idx = (py * size + px) * 4;

      if (v > hemY) {
        md[idx + 3] = 0;
        ed[idx + 3] = 255;
        continue;
      }

      // Compute periodic Euclidean distance to 1st and 2nd nearest Voronoi cell sites
      let d1 = 1e9;
      let d2 = 1e9;
      for (let s = 0; s < siteCount; s++) {
        let dx = Math.abs(px - sitesX[s]);
        if (dx > size * 0.5) dx = size - dx;
        const dy = py - sitesY[s];
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }

      const borderDist = d2 - d1;
      // Also reinforce the upper attachment collar band & delicate lower scalloped border rim
      const isCollar = v < 0.06;
      const isHemRim = v > hemY - 0.032;
      const onStrand = borderDist < ridgeThresh || isCollar || isHemRim;

      if (!onStrand) {
        md[idx + 3] = 0;
        ed[idx] = 0;
        ed[idx + 1] = 0;
        ed[idx + 2] = 0;
        ed[idx + 3] = 255;
        continue;
      }

      // Soft rounded filament bevel shading (bright chalk center, gently shadowed outer lace edge)
      const edgeSoft = isCollar || isHemRim ? 1.0 : 1.0 - smoothstep(ridgeThresh * 0.45, ridgeThresh, borderDist);
      const fiberShade = 0.78 + 0.22 * edgeSoft;

      // Chalk-white lace tinted warm rose-blush near the glowing upper cap throat
      const rCol = Math.round(lerp(240, 255, glowFactor) * fiberShade);
      const gCol = Math.round(lerp(235, 206, glowFactor) * fiberShade);
      const bCol = Math.round(lerp(232, 214, glowFactor) * fiberShade);

      md[idx] = clamp(rCol, 0, 255);
      md[idx + 1] = clamp(gCol, 0, 255);
      md[idx + 2] = clamp(bCol, 0, 255);
      md[idx + 3] = Math.round(255 * clamp(0.5 + edgeSoft * 0.55, 0, 1));

      // Backlit warm rose-pink emission map masked cleanly to lace strands
      const emStr = 0.14 + glowFactor * 0.86;
      ed[idx] = Math.round(255 * emStr);
      ed[idx + 1] = Math.round(lerp(150, 178, glowFactor) * emStr);
      ed[idx + 2] = Math.round(lerp(168, 194, glowFactor) * emStr);
      ed[idx + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  emCtx.putImageData(emImg, 0, 0);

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

  cachedVeilTexPair = { map, emissiveMap };
  return cachedVeilTexPair;
}

function getStalkBarkTexture(): THREE.CanvasTexture | null {
  if (cachedStalkBarkTex !== undefined) return cachedStalkBarkTex;
  if (typeof document === 'undefined') {
    cachedStalkBarkTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedStalkBarkTex = null;
    return null;
  }

  ctx.fillStyle = '#ece9e6';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical fibrous botanical striations (vertex colors handle bruised base -> ivory shaft -> plum crook!)
  const rand = createSeededRand(17309);
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 256 + (rand() - 0.5) * 4;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(92, 62, 72, 0.24)' : 'rgba(255, 252, 250, 0.28)';
    ctx.lineWidth = 2.0 + rand() * 3.0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 64; y <= 512; y += 64) {
      ctx.lineTo(x + Math.sin(y * 0.025 + i) * 3.5, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedStalkBarkTex = tex;
  return tex;
}

// =========================================================================
// 2. CUSTOM PROCEDURAL ORGANIC GEOMETRY BUILDERS
// =========================================================================

/**
 * Builds a monotonically tapered organic tube supporting a smooth multi-stop vertex-color ramp
 * (bruised crimson base -> chalk-ivory lower/mid shaft -> glossy dark burgundy upper shepherd's-crook!).
 */
function createGradientOrganicTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colorStops: ReadonlyArray<{ t: number; hex: string }>,
  fluteAmp = 0.055,
  fluteFreq = 5
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const parsedStops = colorStops.map((s) => ({ t: s.t, col: new THREE.Color(s.hex) }));
  const tmpCol = new THREE.Color();

  const evalColor = (t: number, out: THREE.Color): void => {
    if (t <= parsedStops[0].t) {
      out.copy(parsedStops[0].col);
      return;
    }
    for (let i = 0; i < parsedStops.length - 1; i++) {
      const a = parsedStops[i];
      const b = parsedStops[i + 1];
      if (t <= b.t) {
        const u = clamp((t - a.t) / Math.max(1e-5, b.t - a.t), 0, 1);
        out.lerpColors(a.col, b.col, u);
        return;
      }
    }
    out.copy(parsedStops[parsedStops.length - 1].col);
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
      const rMod = rad * (1 + fluteAmp * Math.cos(fluteFreq * phi + t * 1.2));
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
      indices.push(a, c, b);
      indices.push(b, c, d);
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

/**
 * Builds a thickened, two-sided 3D 12-fluted crimson lantern bell-cap:
 *  - Group 0 (material 0): Outer glossy fluted crimson-to-coral bell skin (FrontSide)
 *  - Group 1 (material 1): Offset inner glowing rose-pink ribbed gill underside (FrontSide, flipped winding)
 * Apex sits at local `(0, 0, 0)` and the ruffled wavy bell skirt flares downward to `y ≈ -capH`.
 */
function createFlutedBellCapGeometry(
  capR: number,
  capH: number,
  radSegs = 48,
  hSegs = 16
): THREE.BufferGeometry {
  const thickness = Math.max(0.011, capR * 0.052);
  const stride = radSegs + 1;
  const gridCount = (radSegs + 1) * (hSegs + 1);

  const outPos = new Float32Array(gridCount * 3);
  const outUvs = new Float32Array(gridCount * 2);

  for (let iv = 0; iv <= hSegs; iv++) {
    const v = iv / hSegs; // 0 = top apex, 1 = flared ruffled lower skirt rim
    // Graceful tulip/campanula bell-flower silhouette: plump rounded dome shoulder -> gentle waist -> upturned ruffled lip!
    const domeShoulder = Math.pow(Math.sin(Math.min(1, v * 1.35) * Math.PI * 0.5), 0.55) * 0.54;
    const bellFlare = 0.46 * Math.pow(v, 2.45);
    const bellR = capR * (0.04 + domeShoulder + bellFlare);
    const baseY = -capH * (Math.pow(v, 0.86) - 0.08 * Math.pow(v, 3.4));

    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const theta = u * Math.PI * 2;

      // 12 deep radial flutes + subtle secondary organic wave around ruffled lower skirt (DETAIL A!)
      const fluteWave = Math.cos(12 * theta);
      const secondaryWave = Math.sin(6 * theta + 0.7) * 0.28;
      const fluteScale = 1.0 + (0.115 * fluteWave + 0.028 * secondaryWave) * Math.sin(v * Math.PI * 0.85);
      const r = bellR * fluteScale;
      const rimWaveY = capH * 0.052 * (fluteWave + secondaryWave * 0.5) * v * v;

      const idx = iv * stride + iu;
      outPos[idx * 3] = Math.sin(theta) * r;
      outPos[idx * 3 + 1] = baseY + rimWaveY;
      outPos[idx * 3 + 2] = Math.cos(theta) * r;

      // UV.y = 1 at apex (canvas y = 0), UV.y = 0 at ruffled rim (canvas y = 256)
      outUvs[idx * 2] = u;
      outUvs[idx * 2 + 1] = 1 - v;
    }
  }

  const outerIndices: number[] = [];
  for (let iv = 0; iv < hSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      // Verified outward normal at theta = 0: (c - a) × (b - a) = (0,-1,0) × (1,0,0) = (0,0,+1)
      outerIndices.push(a, c, b, b, c, d);
    }
  }

  const tmpGeo = new THREE.BufferGeometry();
  tmpGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  tmpGeo.setIndex(outerIndices);
  tmpGeo.computeVertexNormals();
  const outNormals = tmpGeo.getAttribute('normal') as THREE.BufferAttribute;

  const allPos = new Float32Array(gridCount * 2 * 3);
  const allUvs = new Float32Array(gridCount * 2 * 2);
  allPos.set(outPos, 0);
  allUvs.set(outUvs, 0);

  const baseOff = gridCount;
  for (let i = 0; i < gridCount; i++) {
    const nx = outNormals.getX(i);
    const ny = outNormals.getY(i);
    const nz = outNormals.getZ(i);
    const v = 1 - outUvs[i * 2 + 1];
    // Thin slightly at the delicate glowing lower lip while staying substantial in the upper dome
    const off = thickness * lerp(1.0, 0.45, Math.pow(v, 2.0));
    const di = baseOff + i;
    allPos[di * 3] = outPos[i * 3] - nx * off;
    allPos[di * 3 + 1] = outPos[i * 3 + 1] - ny * off;
    allPos[di * 3 + 2] = outPos[i * 3 + 2] - nz * off;
    allUvs[di * 2] = outUvs[i * 2];
    allUvs[di * 2 + 1] = outUvs[i * 2 + 1];
  }

  const innerIndices: number[] = [];
  for (let iv = 0; iv < hSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = baseOff + iv * stride + iu;
      const b = a + 1;
      const c = baseOff + (iv + 1) * stride + iu;
      const d = c + 1;
      // Reversed winding facing inward toward lantern throat
      innerIndices.push(a, b, c, b, d, c);
    }
  }

  tmpGeo.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(allUvs, 2));
  geo.setIndex([...outerIndices, ...innerIndices]);
  geo.clearGroups();
  geo.addGroup(0, outerIndices.length, 0);
  geo.addGroup(outerIndices.length, innerIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the delicate hanging flared chalk-white cellular lattice veil skirt (`indusium`)
 * draping gracefully beneath the glowing lantern bell-cap gills (DETAIL A!).
 */
function createLatticeVeilGeometry(
  topR: number,
  botR: number,
  veilH: number,
  radSegs = 36,
  hSegs = 12
): THREE.BufferGeometry {
  const stride = radSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= hSegs; iv++) {
    const v = iv / hSegs; // 0 = top throat collar, 1 = flared lacy lower skirt rim
    const rBase = lerp(topR, botR, Math.pow(v, 0.88)) * (1 + 0.045 * Math.sin(v * Math.PI));
    const y = -v * veilH;
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const theta = u * Math.PI * 2;
      // Soft organic skirt folds along the hanging lace veil
      const drapeWave = 1.0 + 0.065 * Math.sin(theta * 7 + 0.5) * v * v;
      const r = rBase * drapeWave;
      positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      // UV.y = 1 at top collar (canvas y = 0), UV.y = 0 at bottom skirt (canvas y = 256)
      uvs.push(u, 1 - v);
    }
  }

  for (let iv = 0; iv < hSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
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

// =========================================================================
// 3. MAIN SEGMENTED BIO-17 VEILED LANTERN BELL-CAP BUILDER
// =========================================================================

export function createVeiledBellCapMesh(opts: CreateVeiledBellCapOptions = {}): VeiledBellCapRig {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const isWorldLod = opts.lod === 'world';

  const capOuterTex = getBellCapOuterTexture();
  const capInnerGillTex = getBellCapInnerGillTexture();
  const veilTexPair = getLatticeVeilTextures();
  const stalkBarkTex = getStalkBarkTexture();

  const stalkMat = new THREE.MeshStandardMaterial({
    map: stalkBarkTex,
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.03,
  });

  const outerCapMat = new THREE.MeshStandardMaterial({
    map: capOuterTex,
    color: capOuterTex ? '#ffffff' : '#d62844',
    emissive: new THREE.Color('#b81838'),
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.04,
    side: THREE.FrontSide,
  });

  const innerGillMat = new THREE.MeshStandardMaterial({
    map: capInnerGillTex,
    emissiveMap: capInnerGillTex,
    color: capInnerGillTex ? '#ffffff' : '#ff8aa6',
    emissive: new THREE.Color('#ff5c84'),
    emissiveIntensity: 1.55,
    roughness: 0.34,
    metalness: 0.02,
    side: THREE.FrontSide,
  });

  const veilMat = new THREE.MeshStandardMaterial({
    map: veilTexPair?.map ?? null,
    emissiveMap: veilTexPair?.emissiveMap ?? null,
    color: '#ffffff',
    emissive: new THREE.Color('#ff6e92'),
    emissiveIntensity: 1.2,
    roughness: 0.62,
    metalness: 0.02,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });

  const basaltRockMatA = new THREE.MeshStandardMaterial({
    color: '#2c313a',
    roughness: 0.88,
    metalness: 0.06,
    flatShading: true,
  });
  const basaltRockMatB = new THREE.MeshStandardMaterial({
    color: '#20242c',
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const budCapMat = new THREE.MeshStandardMaterial({
    color: '#d92442',
    emissive: new THREE.Color('#a81430'),
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.04,
  });
  const budStemMat = new THREE.MeshStandardMaterial({
    color: '#ddd6d2',
    roughness: 0.66,
    metalness: 0.02,
  });

  const root = new THREE.Group();
  root.name = 'veiled_bell_cap_root';

  // -----------------------------------------------------------------------
  // A. DARK VOLCANIC BASALT OUTCROP, FUSED ROOT COLLAR, ROOTLETS & BABY BUDS
  // -----------------------------------------------------------------------
  const baseGroup = new THREE.Group();
  baseGroup.name = 'basalt_base_and_collar';
  root.add(baseGroup);

  const rand = createSeededRand(17017);

  if (opts.includeGroundPatch ?? true) {
    // Craggy dark slate-charcoal volcanic rock cluster gripping the root collar (Panels 01, 02, 03, DETAIL B!)
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockSpecs: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      ry: number;
      rx: number;
      dark: boolean;
    }> = [
      { x: 0.0, y: 0.07, z: 0.0, sx: 0.36, sy: 0.12, sz: 0.34, ry: 0.2, rx: 0.05, dark: false },
      { x: -0.28, y: 0.06, z: 0.16, sx: 0.26, sy: 0.1, sz: 0.2, ry: 0.8, rx: 0.14, dark: true },
      { x: 0.3, y: 0.06, z: 0.14, sx: 0.24, sy: 0.095, sz: 0.22, ry: -0.6, rx: -0.1, dark: false },
      { x: 0.04, y: 0.055, z: 0.32, sx: 0.25, sy: 0.085, sz: 0.19, ry: 0.4, rx: 0.18, dark: true },
      { x: -0.34, y: 0.05, z: -0.14, sx: 0.24, sy: 0.09, sz: 0.22, ry: 1.4, rx: -0.12, dark: false },
      { x: 0.26, y: 0.055, z: -0.22, sx: 0.27, sy: 0.095, sz: 0.21, ry: -1.1, rx: 0.1, dark: true },
      { x: -0.06, y: 0.05, z: -0.34, sx: 0.23, sy: 0.085, sz: 0.2, ry: 2.1, rx: -0.15, dark: false },
      { x: -0.48, y: 0.035, z: 0.04, sx: 0.17, sy: 0.06, sz: 0.15, ry: 0.5, rx: 0.1, dark: true },
      { x: 0.46, y: 0.035, z: -0.02, sx: 0.18, sy: 0.065, sz: 0.15, ry: -0.4, rx: -0.08, dark: false },
    ];
    for (const rs of rockSpecs) {
      const m = new THREE.Mesh(rockGeo, rs.dark ? basaltRockMatB : basaltRockMatA);
      m.position.set(rs.x, rs.y, rs.z);
      m.scale.set(rs.sx, rs.sy, rs.sz);
      m.rotation.set(rs.rx, rs.ry, (rand() - 0.5) * 0.22);
      m.castShadow = castShadows;
      m.receiveShadow = true;
      baseGroup.add(m);
    }
  }

  // Sculpted bruised-crimson fused central stalk collar blending seamlessly into the lower stalk bundle
  const collarPts = [
    new THREE.Vector2(0.24, 0.07),
    new THREE.Vector2(0.185, 0.12),
    new THREE.Vector2(0.135, 0.17),
    new THREE.Vector2(0.105, 0.22),
    new THREE.Vector2(0.05, 0.24),
  ];
  const collarMesh = new THREE.Mesh(
    new THREE.LatheGeometry(collarPts, 16),
    new THREE.MeshStandardMaterial({
      color: '#7c2438',
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  collarMesh.castShadow = castShadows;
  collarMesh.receiveShadow = true;
  baseGroup.add(collarMesh);

  // 18 Creeping fibrous bruised-crimson -> pale chalk-white rootlets gripping across the basalt rocks (DETAIL B!)
  const rootletStops = [
    { t: 0.0, hex: '#882438' },
    { t: 0.42, hex: '#b86c78' },
    { t: 1.0, hex: '#e2dcd6' },
  ] as const;
  const rootletCount = isWorldLod ? 10 : VEILED_BELL_CAP_CONSTANTS.ROOTLET_COUNT;
  for (let i = 0; i < rootletCount; i++) {
    const az = (i / rootletCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const isMajor = i % 2 === 0;
    const r0 = 0.09 + rand() * 0.04;
    const h0 = isMajor ? 0.22 + rand() * 0.06 : 0.16 + rand() * 0.05;
    const rMid = isMajor ? 0.28 + rand() * 0.08 : 0.22 + rand() * 0.07;
    const rEnd = isMajor ? 0.46 + rand() * 0.12 : 0.36 + rand() * 0.1;
    const twist = (rand() - 0.5) * 0.36;

    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(az) * r0, h0, Math.cos(az) * r0),
      new THREE.Vector3(Math.sin(az + twist * 0.4) * (rMid * 0.78), h0 * 0.62, Math.cos(az + twist * 0.4) * (rMid * 0.78)),
      new THREE.Vector3(Math.sin(az + twist * 0.85) * rMid, 0.11 + rand() * 0.025, Math.cos(az + twist * 0.85) * rMid),
      new THREE.Vector3(Math.sin(az + twist * 1.2) * rEnd, 0.055, Math.cos(az + twist * 1.2) * rEnd),
    ]);
    const rGeo = createGradientOrganicTubeGeometry(
      rCurve,
      isMajor ? 0.024 : 0.015,
      0.004,
      isWorldLod ? 8 : 12,
      isWorldLod ? 4 : 5,
      rootletStops,
      0.04,
      3
    );
    const rMesh = new THREE.Mesh(rGeo, stalkMat);
    rMesh.castShadow = castShadows;
    baseGroup.add(rMesh);
  }

  // 6 Miniature glossy crimson baby mushroom buds sprouting right out of the root collar (DETAIL B!)
  const budSpecs: Array<{ az: number; r: number; h: number; capR: number; lean: number }> = [
    { az: -0.45, r: 0.24, h: 0.11, capR: 0.036, lean: 0.22 }, // Front-left hero bud (DETAIL B!)
    { az: 0.14, r: 0.22, h: 0.095, capR: 0.032, lean: 0.18 }, // Front-center hero bud (DETAIL B!)
    { az: 0.78, r: 0.26, h: 0.105, capR: 0.034, lean: 0.25 }, // Front-right hero bud (DETAIL B!)
    { az: 2.1, r: 0.25, h: 0.09, capR: 0.03, lean: 0.2 },
    { az: -1.85, r: 0.27, h: 0.10, capR: 0.032, lean: 0.22 },
    { az: -2.95, r: 0.23, h: 0.085, capR: 0.028, lean: 0.16 },
  ];
  const budCapPts = [
    new THREE.Vector2(0.001, 1.0),
    new THREE.Vector2(0.45, 0.72),
    new THREE.Vector2(0.86, 0.25),
    new THREE.Vector2(1.0, 0.0),
    new THREE.Vector2(0.62, 0.04),
  ];
  const budCapGeo = new THREE.LatheGeometry(budCapPts, isWorldLod ? 8 : 12);
  const budCount = isWorldLod ? 4 : budSpecs.length;
  for (let bi = 0; bi < budCount; bi++) {
    const bs = budSpecs[bi];
    const bg = new THREE.Group();
    bg.position.set(Math.sin(bs.az) * bs.r, 0.105, Math.cos(bs.az) * bs.r);
    bg.rotation.y = bs.az;
    const bStemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0, bs.h * 0.55, bs.h * bs.lean * 0.55),
      new THREE.Vector3(0, bs.h, bs.h * bs.lean),
    ]);
    const bStem = new THREE.Mesh(new THREE.TubeGeometry(bStemCurve, 6, bs.capR * 0.26, 6, false), budStemMat);
    bStem.castShadow = castShadows;
    bg.add(bStem);

    const bCap = new THREE.Mesh(budCapGeo, budCapMat);
    bCap.scale.set(bs.capR, bs.capR * 1.45, bs.capR);
    bCap.position.set(0, bs.h - bs.capR * 0.35, bs.h * bs.lean);
    bCap.rotation.x = bs.lean * 0.65;
    bCap.castShadow = castShadows;
    bg.add(bCap);

    baseGroup.add(bg);
  }

  const rootCollarAnchor = new THREE.Object3D();
  rootCollarAnchor.name = 'root_collar_focus_anchor';
  rootCollarAnchor.position.set(0.0, 0.22, 0.12);
  baseGroup.add(rootCollarAnchor);

  // -----------------------------------------------------------------------
  // B. 5 SINUOUS SHEPHERD'S-CROOK STALKS, FLUTED LANTERN BELL-CAPS & VEILS
  // -----------------------------------------------------------------------
  const clusterGroup = new THREE.Group();
  clusterGroup.name = 'bell_cap_cluster';
  root.add(clusterGroup);

  interface StalkSpec {
    az: number;
    baseR: number;
    crestY: number;
    crestR: number;
    capY: number;
    capR: number;
    capH: number;
    capReach: number;
    stalkR0: number;
    stalkR1: number;
    capTiltOut: number;
    sBend: number;
  }

  // Exact 5-bell asymmetric cluster matching Panels 01, 02 & 03 (~1.80m max height, ~1.58m cluster spread!)
  const stalkSpecs: StalkSpec[] = [
    // #0 Tallest Hero Lantern Bell-Cap (Front-Left/Center, 1.80m graceful swan-neck arch, tilted slightly forward for DETAIL A!)
    {
      az: -0.64,
      baseR: 0.055,
      crestY: 1.8,
      crestR: 0.26,
      capY: 1.54,
      capR: 0.305,
      capH: 0.36,
      capReach: 0.5,
      stalkR0: 0.066,
      stalkR1: 0.028,
      capTiltOut: 0.16,
      sBend: 0.08,
    },
    // #1 Mid-High Right Bell-Cap (Graceful right sweeping arch!)
    {
      az: 1.38,
      baseR: 0.065,
      crestY: 1.36,
      crestR: 0.32,
      capY: 1.15,
      capR: 0.245,
      capH: 0.29,
      capReach: 0.56,
      stalkR0: 0.058,
      stalkR1: 0.025,
      capTiltOut: 0.1,
      sBend: 0.08,
    },
    // #2 Mid-Left Bell-Cap (Sweeping out toward the Runner side!)
    {
      az: -1.68,
      baseR: 0.065,
      crestY: 1.06,
      crestR: 0.32,
      capY: 0.87,
      capR: 0.22,
      capH: 0.26,
      capReach: 0.54,
      stalkR0: 0.052,
      stalkR1: 0.023,
      capTiltOut: 0.12,
      sBend: -0.06,
    },
    // #3 Lower Front-Right Bell-Cap (Intimate lower lantern framing front-right!)
    {
      az: 0.62,
      baseR: 0.06,
      crestY: 0.88,
      crestR: 0.24,
      capY: 0.72,
      capR: 0.175,
      capH: 0.21,
      capReach: 0.44,
      stalkR0: 0.044,
      stalkR1: 0.02,
      capTiltOut: 0.14,
      sBend: 0.05,
    },
    // #4 Rear-Left / Back Bell-Cap (Completing the balanced 5-cap top-down cluster!)
    {
      az: 2.92,
      baseR: 0.06,
      crestY: 0.98,
      crestR: 0.26,
      capY: 0.8,
      capR: 0.195,
      capH: 0.23,
      capReach: 0.46,
      stalkR0: 0.048,
      stalkR1: 0.021,
      capTiltOut: 0.1,
      sBend: -0.05,
    },
  ];

  const stalkColorStops = [
    { t: 0.0, hex: '#7c2438' }, // Bruised crimson-rose root collar
    { t: 0.14, hex: '#d8c8cc' }, // Soft rose-ivory blend
    { t: 0.34, hex: '#eae6e3' }, // Pale chalk-ivory mid-shaft
    { t: 0.62, hex: '#d6c6ca' }, // Transitioning up into crook
    { t: 0.84, hex: '#7c2a3c' }, // Glossy bruised burgundy crook arch
    { t: 1.0, hex: '#521624' }, // Deep crimson-plum terminal cap socket
  ] as const;

  const capMaterials = [outerCapMat, innerGillMat];
  const stalks: VeiledBellCapStalkRig[] = [];

  for (let i = 0; i < stalkSpecs.length; i++) {
    const ss = stalkSpecs[i];
    const basePivot = new THREE.Group();
    basePivot.name = `bell_cap_stalk_${i}_base`;
    basePivot.rotation.y = ss.az;
    clusterGroup.add(basePivot);

    // 1) Graceful wide S-curved shepherd's-crook stalk arching smoothly over into the hanging lantern cap!
    const p0 = new THREE.Vector3(0, 0.1, ss.baseR);
    const p1 = new THREE.Vector3(0, ss.crestY * 0.36, lerp(ss.baseR, ss.crestR, 0.22) + ss.sBend * 0.4);
    const p2 = new THREE.Vector3(0, ss.crestY * 0.78, lerp(ss.baseR, ss.crestR, 0.62));
    const p3 = new THREE.Vector3(0, ss.crestY, ss.crestR);
    const p4 = new THREE.Vector3(0, ss.crestY * 0.96, lerp(ss.crestR, ss.capReach, 0.72));
    const p5 = new THREE.Vector3(0, ss.capY, ss.capReach);

    const stalkCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4, p5]);
    const stalkGeo = createGradientOrganicTubeGeometry(
      stalkCurve,
      ss.stalkR0,
      ss.stalkR1,
      isWorldLod ? 16 : 28,
      isWorldLod ? 6 : 9,
      stalkColorStops,
      0.045,
      6
    );
    const stalkMesh = new THREE.Mesh(stalkGeo, stalkMat);
    stalkMesh.castShadow = castShadows;
    stalkMesh.receiveShadow = true;
    basePivot.add(stalkMesh);

    // 2) Hanging fluted glowing crimson lantern bell-cap + inner gill throat + hanging netted chalk-white veil!
    const capPivot = new THREE.Group();
    capPivot.name = `bell_cap_${i}_lantern`;
    capPivot.position.copy(p5);
    // Slight natural outward lantern sway tilt (tilts rim gently outward so underside gills & veil glow into view!)
    capPivot.rotation.x = -ss.capTiltOut;
    basePivot.add(capPivot);

    const bellGeo = createFlutedBellCapGeometry(ss.capR, ss.capH, isWorldLod ? 24 : 48, isWorldLod ? 9 : 16);
    const bellMesh = new THREE.Mesh(bellGeo, capMaterials);
    bellMesh.castShadow = castShadows;
    bellMesh.receiveShadow = true;
    capPivot.add(bellMesh);

    // Sculpted glowing inner gill throat plug + delicate central hanging stem tip peeking beneath the veil (DETAIL A!)
    const throatPlug = new THREE.Mesh(
      new THREE.SphereGeometry(ss.capR * 0.28, isWorldLod ? 8 : 12, isWorldLod ? 6 : 8),
      innerGillMat
    );
    throatPlug.scale.set(1.0, 0.55, 1.0);
    throatPlug.position.y = -ss.capH * 0.44;
    capPivot.add(throatPlug);

    const innerPendulumStem = new THREE.Mesh(
      new THREE.CylinderGeometry(ss.stalkR1 * 0.65, ss.stalkR1 * 0.85, ss.capH * 0.78, isWorldLod ? 6 : 8),
      new THREE.MeshStandardMaterial({
        color: '#e6d6dc',
        emissive: new THREE.Color('#ff7c9a'),
        emissiveIntensity: 0.35,
        roughness: 0.52,
      })
    );
    innerPendulumStem.position.y = -ss.capH * 0.84;
    capPivot.add(innerPendulumStem);

    // Delicate flared organic Voronoi cellular chalk-white netted lattice veil (`indusium`)!
    const veilH = ss.capH * 0.98;
    const veilGeo = createLatticeVeilGeometry(
      ss.capR * 0.3,
      ss.capR * 0.62,
      veilH,
      isWorldLod ? 20 : 36,
      isWorldLod ? 6 : 12
    );
    const veilMesh = new THREE.Mesh(veilGeo, veilMat);
    veilMesh.position.y = -ss.capH * 0.45;
    veilMesh.castShadow = castShadows;
    capPivot.add(veilMesh);

    const capFocusAnchor = new THREE.Object3D();
    capFocusAnchor.name = `bell_cap_${i}_focus`;
    capFocusAnchor.position.set(0, -ss.capH * 0.82, 0);
    capPivot.add(capFocusAnchor);

    stalks.push({
      index: i,
      azimuth: ss.az,
      basePivot,
      capPivot,
      capFocusAnchor,
    });
  }

  if (opts.includeBiolumLight) {
    // Warm crimson-rose bioluminescent interior light for dim lighting showcases (PANEL 02!)
    const bioLight = new THREE.PointLight('#ff4d79', 2.4, 4.8, 1.6);
    bioLight.position.set(0.0, 1.05, 0.12);
    root.add(bioLight);
  }

  if (opts.includeScaleRunner) {
    // 1.8m solid matte-black Marathon Runner scale silhouette standing cleanly to the left (matching PANEL 01!)
    const runner = createRunnerScaleSilhouette();
    runner.position.set(-1.32, 0.0, 0.08);
    root.add(runner);
  }

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  return {
    root,
    baseGroup,
    clusterGroup,
    stalks,
    rootCollarAnchor,
  };
}

// =========================================================================
// 4. STUDIO 6-PANEL TURNAROUND SCENE BUILDER (?modelInspect=prop:veiled_bell_cap)
// =========================================================================

export function createVeiledBellCapStudioScenes(): VeiledBellCapStudioScenes {
  const heroScaleRig = createVeiledBellCapMesh({
    includeGroundPatch: true,
    includeScaleRunner: true,
    includeBiolumLight: false,
    castShadows: true,
  });

  const biolumRig = createVeiledBellCapMesh({
    includeGroundPatch: true,
    includeScaleRunner: false,
    includeBiolumLight: true,
    castShadows: true,
  });

  const cleanOrthoRig = createVeiledBellCapMesh({
    includeGroundPatch: true,
    includeScaleRunner: false,
    includeBiolumLight: false,
    castShadows: true,
  });

  return {
    heroScaleSlot: heroScaleRig.root,
    biolumSlot: biolumRig.root,
    cleanOrthoSlot: cleanOrthoRig.root,
    heroScaleRig,
    biolumRig,
    cleanOrthoRig,
  };
}
