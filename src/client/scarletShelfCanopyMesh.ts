import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Scarlet Shelf-Canopy Fungus ("BIO-16") — High-Detail Segmented Monumental 3D Xenobotany Asset
 *
 * Built directly from `.agents/style-references/concept_bio16_scarlet_shelf_canopy.jpg` for the
 * NNW Crimson Fungal Ravine (`fungal_mycelium`) biome in Bungie's Marathon (2025) graphic-realism aesthetic:
 *  - ~5.4m tall × ~5.0m wide sightline-breaking multi-tiered alien bracket-canopy tree
 *  - Intertwined twin fluted ash-bone trunks rising from 14 gnarled volcanic-rock-gripping buttress roots
 *    woven with porous chalk-white lacy Voronoi mycelium webbing & 9 baby crimson root toadstools
 *  - 10 sculpted oyster/chanterelle trumpet-funnel crimson shelf canopies staggered across 3 tiers
 *    (1.6m / 3.1m / 4.8m–5.4m), topped with velvety crimson & pale-pink concentric growth rings and
 *    lined underneath with glowing bioluminescent radial decurrent rose-pink spore gills
 *  - Delicate translucent rose-pink catenary spore filaments & beaded droplets draping between scalloped shelf rims
 */

export const SCARLET_SHELF_CANOPY_CONSTANTS = {
  HEIGHT_M: 5.4,
  CANOPY_WIDTH_M: 5.0,
  SHELF_COUNT: 10,
  ROOT_COUNT: 14,
  TOADSTOOL_COUNT: 9,
} as const;

export interface ScarletShelfPlateRig {
  index: number;
  tier: 'lower' | 'mid' | 'upper';
  pivot: THREE.Group;
  rimAnchor: THREE.Object3D;
}

export interface ScarletShelfCanopyRig {
  root: THREE.Group;
  rootBaseGroup: THREE.Group;
  trunkGroup: THREE.Group;
  canopyGroup: THREE.Group;
  shelves: ScarletShelfPlateRig[];
  heroRimAnchor: THREE.Object3D;
  rootBaseAnchor: THREE.Object3D;
}

export interface CreateScarletShelfCanopyOptions {
  scale?: number;
  includeGroundPatch?: boolean;
  includeScaleRunner?: boolean;
  castShadows?: boolean;
  /** 'hero' = full studio detail; 'world' = ~3-4x lighter tessellation for GPU chunk instancing */
  lod?: 'hero' | 'world';
}

export interface ScarletShelfCanopyStudioScenes {
  heroScaleSlot: THREE.Group;
  cleanOrthoSlot: THREE.Group;
  heroScaleRig: ScarletShelfCanopyRig;
  cleanOrthoRig: ScarletShelfCanopyRig;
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

let cachedShelfTopTex: THREE.CanvasTexture | null | undefined;
let cachedShelfGillTex: THREE.CanvasTexture | null | undefined;
let cachedTrunkBarkTex: THREE.CanvasTexture | null | undefined;
let cachedMyceliumWebTex: THREE.CanvasTexture | null | undefined;

/**
 * Polar-mapped velvety crimson shelf top texture with iconic wavy concentric pale-pink
 * growth-ring bands & glossy wet coral rim highlight (DETAIL A & PANEL 03 TOP-DOWN!).
 */
function getShelfTopTexture(): THREE.CanvasTexture | null {
  if (cachedShelfTopTex !== undefined) return cachedShelfTopTex;
  if (typeof document === 'undefined') {
    cachedShelfTopTex = null;
    return null;
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedShelfTopTex = null;
    return null;
  }

  const cx = 256;
  const cy = 256;

  // Deep recessed velvety crimson bowl center -> rich deep scarlet body -> subtle coral-blush outer lip
  const baseGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 252);
  baseGrad.addColorStop(0.0, '#4f0a18');
  baseGrad.addColorStop(0.26, '#8c142a');
  baseGrad.addColorStop(0.58, '#b51e38');
  baseGrad.addColorStop(0.84, '#cc2c46');
  baseGrad.addColorStop(0.95, '#e45c76');
  baseGrad.addColorStop(1.0, '#f59eae');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Iconic organic wavy pale chalk-pink & deep velvet crimson concentric growth-ring bands (DETAIL A!)
  const ringSpecs: Array<{ r: number; w: number; col: string; wob: number }> = [
    { r: 82, w: 9, col: 'rgba(246, 152, 170, 0.24)', wob: 5.0 },
    { r: 112, w: 14, col: 'rgba(72, 8, 22, 0.44)', wob: 6.5 },
    { r: 146, w: 12, col: 'rgba(255, 176, 192, 0.42)', wob: 7.5 },
    { r: 176, w: 14, col: 'rgba(84, 10, 26, 0.46)', wob: 8.0 },
    { r: 206, w: 12, col: 'rgba(255, 188, 200, 0.46)', wob: 8.5 },
    { r: 229, w: 10, col: 'rgba(98, 12, 30, 0.42)', wob: 7.0 },
    { r: 245, w: 9, col: 'rgba(255, 204, 214, 0.54)', wob: 5.0 },
  ];
  for (let ri = 0; ri < ringSpecs.length; ri++) {
    const rs = ringSpecs[ri];
    ctx.strokeStyle = rs.col;
    ctx.lineWidth = rs.w;
    ctx.beginPath();
    const segs = 96;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const rr = rs.r + Math.sin(a * 9 + ri * 0.9) * rs.wob + Math.cos(a * 5 - ri) * (rs.wob * 0.55);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Subtle radiating organic fibrous striations sweeping across the concentric rings
  const rand = createSeededRand(16204);
  for (let i = 0; i < 88; i++) {
    const a = (i / 88) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 182, 198, 0.16)' : 'rgba(72, 10, 24, 0.22)';
    ctx.lineWidth = 1.6 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
    ctx.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedShelfTopTex = tex;
  return tex;
}

/**
 * Bioluminescent radial decurrent spore-gill texture lining the flared trumpet-funnel underside
 * of every scarlet shelf canopy (PANEL 02 // LOW-ANGLE UNDERSIDE VIEW!).
 */
function getShelfUndersideGillTexture(): THREE.CanvasTexture | null {
  if (cachedShelfGillTex !== undefined) return cachedShelfGillTex;
  if (typeof document === 'undefined') {
    cachedShelfGillTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedShelfGillTex = null;
    return null;
  }

  // Canvas y = 0 (UV.y = 1) outer ruffled crimson lip -> y = 128 glowing rose-pink gill funnel -> y = 256 (UV.y = 0) pale ivory-rose trunk transition!
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#c82040');
  grad.addColorStop(0.28, '#f04268');
  grad.addColorStop(0.62, '#ff7292');
  grad.addColorStop(0.86, '#d67888');
  grad.addColorStop(1.0, '#c9b4b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 54 crisp alternating radial decurrent gill lamellae sweeping down from rim to trunk neck!
  const gillCount = 54;
  for (let i = 0; i < gillCount; i++) {
    const x = (i / gillCount) * 512;
    const w = 512 / gillCount;
    ctx.fillStyle = 'rgba(84, 10, 26, 0.62)';
    ctx.fillRect(x, 0, w * 0.36, 238);
    ctx.fillStyle = 'rgba(255, 202, 214, 0.56)';
    ctx.fillRect(x + w * 0.44, 6, w * 0.26, 224);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedShelfGillTex = tex;
  return tex;
}

function getTrunkBarkTexture(): THREE.CanvasTexture | null {
  if (cachedTrunkBarkTex !== undefined) return cachedTrunkBarkTex;
  if (typeof document === 'undefined') {
    cachedTrunkBarkTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedTrunkBarkTex = null;
    return null;
  }

  ctx.fillStyle = '#e8e4de';
  ctx.fillRect(0, 0, 256, 512);

  // Deep twisted longitudinal fungal sinew grooves (vertex colors drive dark root claws -> ash-ivory shaft -> crimson gills!)
  const rand = createSeededRand(16401);
  for (let i = 0; i < 46; i++) {
    const x = (i / 46) * 256;
    const isCrevice = i % 3 === 0;
    ctx.strokeStyle = isCrevice ? 'rgba(54, 44, 48, 0.34)' : 'rgba(255, 252, 248, 0.30)';
    ctx.lineWidth = isCrevice ? 3.5 + rand() * 3.5 : 2.5 + rand() * 3.0;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 32) {
      const wx = x + Math.sin(y * 0.02 + i * 0.7) * 6;
      if (y === 0) ctx.moveTo(wx, y);
      else ctx.lineTo(wx, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedTrunkBarkTex = tex;
  return tex;
}

/**
 * Periodic 2D Voronoi organic chalk-white mycelium lace net spanning the dark gaps
 * between the arching buttress roots (DETAIL B!).
 */
function getMyceliumWebTexture(): THREE.CanvasTexture | null {
  if (cachedMyceliumWebTex !== undefined) return cachedMyceliumWebTex;
  if (typeof document === 'undefined') {
    cachedMyceliumWebTex = null;
    return null;
  }

  const size = 256;
  const cols = 14;
  const rows = 9;
  const rand = createSeededRand(16891);
  const sitesX: number[] = [];
  const sitesY: number[] = [];
  const cellW = size / cols;
  const cellH = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const stagger = (r % 2) * 0.5;
      sitesX.push(((c + stagger + 0.16 + rand() * 0.68) % cols) * cellW);
      sitesY.push((r + 0.16 + rand() * 0.68) * cellH);
    }
  }
  const siteCount = sitesX.length;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedMyceliumWebTex = null;
    return null;
  }

  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let py = 0; py < size; py++) {
    const v = py / (size - 1);
    const ridgeThresh = lerp(5.4, 3.8, v);
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const hemY = 0.88 + 0.07 * Math.sin(u * Math.PI * 2 * 9) + 0.04 * Math.cos(u * Math.PI * 2 * 5 + 0.7);
      const idx = (py * size + px) * 4;
      if (v > hemY) {
        d[idx + 3] = 0;
        continue;
      }

      let d1 = 1e9;
      let d2 = 1e9;
      for (let s = 0; s < siteCount; s++) {
        let dx = Math.abs(px - sitesX[s]);
        if (dx > size * 0.5) dx = size - dx;
        const dy = py - sitesY[s];
        const dist = Math.hypot(dx, dy);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
        } else if (dist < d2) {
          d2 = dist;
        }
      }

      const border = d2 - d1;
      if (border >= ridgeThresh && v > 0.05) {
        d[idx + 3] = 0;
        continue;
      }

      const edgeSoft = v <= 0.05 ? 1.0 : 1.0 - smoothstep(ridgeThresh * 0.42, ridgeThresh, border);
      const shade = 0.78 + 0.22 * edgeSoft;
      d[idx] = Math.round(238 * shade);
      d[idx + 1] = Math.round(234 * shade);
      d[idx + 2] = Math.round(228 * shade);
      d[idx + 3] = Math.round(255 * clamp(0.45 + edgeSoft * 0.58, 0, 1));
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedMyceliumWebTex = tex;
  return tex;
}

// =========================================================================
// 2. CUSTOM PROCEDURAL ORGANIC GEOMETRY BUILDERS
// =========================================================================

function createGradientOrganicTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colorStops: ReadonlyArray<{ t: number; hex: string }>,
  fluteAmp = 0.08,
  fluteFreq = 6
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
      const rMod = rad * (1 + fluteAmp * Math.cos(fluteFreq * phi + t * 2.1));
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

interface ShelfPlateGeoResult {
  geometry: THREE.BufferGeometry;
  rimPoints: THREE.Vector3[];
}

/**
 * Builds a monumental sculpted two-sided oyster/chanterelle trumpet-funnel scarlet shelf canopy:
 *  - Group 0 (material 0): Concave wavy ruffled top surface with polar concentric growth-ring UVs (FrontSide, +Y)
 *  - Group 1 (material 1): Thick rounded outer lip curling smoothly down into a fluted bioluminescent
 *    decurrent gill trumpet-funnel neck hugging the trunk/branch (FrontSide, outward/downward)
 */
function createScarletShelfPlateGeometry(
  rx: number,
  rz: number,
  funnelDepth: number,
  neckR: number,
  rimRuffle: number,
  bowlDip: number,
  lobePhase: number,
  radSegs = 48,
  topRings = 12,
  funnelRings = 12
): ShelfPlateGeoResult {
  const stride = radSegs + 1;

  const evalRimRadiusFactor = (theta: number): number =>
    1.0 +
    0.085 * Math.sin(theta * 9 + lobePhase) +
    0.055 * Math.cos(theta * 5 - lobePhase * 0.7) +
    0.03 * Math.sin(theta * 14 + lobePhase * 1.3);

  const evalRimY = (theta: number): number =>
    rimRuffle * (0.65 * Math.sin(theta * 9 + lobePhase) + 0.35 * Math.cos(theta * 5 - lobePhase * 0.5));

  const positions: number[] = [];
  const uvs: number[] = [];
  const topIndices: number[] = [];
  const underIndices: number[] = [];
  const rimPoints: THREE.Vector3[] = [];

  // --- PART 1: TOP CONCAVE WAVY SHELF SURFACE (Group 0) ---
  for (let ir = 0; ir <= topRings; ir++) {
    const f = ir / topRings; // 0 = center bowl, 1 = outer ruffled lip
    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;
      const rMod = lerp(1.0, evalRimRadiusFactor(theta), Math.pow(f, 0.85));
      const x = Math.sin(theta) * rx * f * rMod;
      const z = Math.cos(theta) * rz * f * rMod;

      // Recessed shallow central bowl rising into gently arched undulating outer rim lip (DETAIL A!)
      const bowlY = -bowlDip * Math.pow(1 - f, 1.85) + 0.06 * Math.sin(f * Math.PI);
      const ruffleY = evalRimY(theta) * Math.pow(f, 1.45);
      // Subtle 3D concentric growth-ring ripples echoing the painted pink bands!
      const ringRipple = 0.016 * Math.sin(f * Math.PI * 6.5) * f;
      const y = bowlY + ruffleY + ringRipple;

      positions.push(x, y, z);
      // Polar UV mapped cleanly onto 512×512 concentric growth-ring texture!
      const uvR = f * 0.485;
      uvs.push(0.5 + Math.sin(theta) * uvR, 0.5 + Math.cos(theta) * uvR);

      if (ir === topRings && ia < radSegs) {
        rimPoints.push(new THREE.Vector3(x, y, z));
      }
    }
  }

  for (let ir = 0; ir < topRings; ir++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
      const d = c + 1;
      // Verified upward +Y normal: (c - a) × (b - a) = (+Z) × (+X) = +Y
      topIndices.push(a, c, b, b, c, d);
    }
  }

  // --- PART 2: ROUNDED THICK OUTER LIP + FLUTED TRUMPET-FUNNEL GILL UNDERSIDE (Group 1) ---
  const underBaseIdx = positions.length / 3;
  const lipThick = Math.max(0.055, Math.min(rx, rz) * 0.062);

  for (let iv = 0; iv <= funnelRings; iv++) {
    const v = iv / funnelRings; // 0 = outer ruffled lip edge, 1 = deep narrow trunk neck (-funnelDepth)
    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;
      const rimFac = evalRimRadiusFactor(theta);
      const rimX = Math.sin(theta) * rx * rimFac;
      const rimZ = Math.cos(theta) * rz * rimFac;
      const rimY = evalRimY(theta);

      let x: number;
      let y: number;
      let z: number;

      if (v <= 0.14) {
        // Thick glossy rounded outer shelf lip rolling smoothly underneath (DETAIL A!)
        const lipT = v / 0.14;
        const bulge = 1.0 + Math.sin(lipT * Math.PI) * 0.028;
        x = rimX * bulge;
        z = rimZ * bulge;
        y = rimY - lipThick * Math.sin(lipT * Math.PI * 0.5);
      } else {
        // Broad shallow concave oyster-shelf underside curving swiftly inward to fuse flush with the stalk!
        const ft = (v - 0.14) / 0.86;
        const radT = Math.pow(1 - ft, 2.25);
        const curRx = lerp(neckR * 0.82, rx * rimFac, radT);
        const curRz = lerp(neckR * 0.82, rz * rimFac, radT);
        // Subtle 24-flute organic gill corrugations along the underside canopy!
        const gillFlute = 1.0 + 0.018 * Math.cos(theta * 24) * Math.sin(ft * Math.PI);
        x = Math.sin(theta) * curRx * gillFlute;
        z = Math.cos(theta) * curRz * gillFlute;

        const dropCurve = Math.pow(ft, 1.35);
        y = lerp(rimY - lipThick, -funnelDepth, dropCurve);
      }

      positions.push(x, y, z);
      // UV.y = 1 at outer crimson lip (canvas y = 0), UV.y = 0 at pale trunk neck (canvas y = 256)
      uvs.push(u * 2.0, 1 - v);
    }
  }

  for (let iv = 0; iv < funnelRings; iv++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = underBaseIdx + iv * stride + ia;
      const b = a + 1;
      const c = underBaseIdx + (iv + 1) * stride + ia;
      const d = c + 1;
      // Verified outward/downward normal at theta = 0: (c - a) × (b - a) = (0,-1,-1) × (1,0,0) = (0,-1,+1)
      underIndices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...topIndices, ...underIndices]);
  geo.clearGroups();
  geo.addGroup(0, topIndices.length, 0);
  geo.addGroup(topIndices.length, underIndices.length, 1);
  geo.computeVertexNormals();

  return { geometry: geo, rimPoints };
}

/**
 * Builds the flaring lacy Voronoi chalk-white mycelium skirt webbing spanning the arching dark roots (DETAIL B!).
 */
function createRootMyceliumSkirtGeometry(
  topR: number,
  botR: number,
  h: number,
  radSegs = 32,
  hSegs = 10
): THREE.BufferGeometry {
  const stride = radSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= hSegs; iv++) {
    const v = iv / hSegs;
    const rBase = lerp(topR, botR, Math.pow(v, 0.85));
    const y = lerp(h, 0.03, Math.pow(v, 0.78));
    for (let ia = 0; ia <= radSegs; ia++) {
      const u = ia / radSegs;
      const theta = u * Math.PI * 2;
      const wave = 1.0 + 0.14 * Math.sin(theta * 7 + v * 1.4) * v;
      const r = rBase * wave;
      positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      uvs.push(u * 2.0, 1 - v);
    }
  }

  for (let iv = 0; iv < hSegs; iv++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = iv * stride + ia;
      const b = a + 1;
      const c = (iv + 1) * stride + ia;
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
// 3. MAIN SEGMENTED BIO-16 SCARLET SHELF-CANOPY FUNGUS BUILDER
// =========================================================================

export function createScarletShelfCanopyMesh(
  opts: CreateScarletShelfCanopyOptions = {}
): ScarletShelfCanopyRig {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const isWorldLod = opts.lod === 'world';

  const topTex = getShelfTopTexture();
  const gillTex = getShelfUndersideGillTexture();
  const barkTex = getTrunkBarkTexture();
  const webTex = getMyceliumWebTexture();

  const shelfTopMat = new THREE.MeshStandardMaterial({
    map: topTex,
    color: topTex ? '#ffffff' : '#c92440',
    emissive: new THREE.Color('#5c0c1c'),
    emissiveIntensity: 0.24,
    roughness: 0.34,
    metalness: 0.04,
    side: THREE.FrontSide,
  });

  const shelfGillMat = new THREE.MeshStandardMaterial({
    map: gillTex,
    emissiveMap: gillTex,
    color: gillTex ? '#ffffff' : '#ff6888',
    emissive: new THREE.Color('#ff4872'),
    emissiveIntensity: 0.88,
    roughness: 0.42,
    metalness: 0.02,
    side: THREE.FrontSide,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.64,
    metalness: 0.03,
  });

  const myceliumWebMat = new THREE.MeshStandardMaterial({
    map: webTex,
    color: '#efebe5',
    emissive: new THREE.Color('#2c2830'),
    emissiveIntensity: 0.14,
    roughness: 0.72,
    metalness: 0.02,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
  });

  const myceliumCordMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.02,
  });

  const filamentMat = new THREE.MeshStandardMaterial({
    color: '#ff96ae',
    emissive: new THREE.Color('#ff4872'),
    emissiveIntensity: 0.75,
    roughness: 0.22,
    metalness: 0.02,
    transparent: true,
    opacity: 0.78,
  });

  const rockMatA = new THREE.MeshStandardMaterial({
    color: '#2b3038',
    roughness: 0.88,
    metalness: 0.06,
    flatShading: true,
  });
  const rockMatB = new THREE.MeshStandardMaterial({
    color: '#1e222a',
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const toadCapMat = new THREE.MeshStandardMaterial({
    color: '#d4203e',
    emissive: new THREE.Color('#8f1028'),
    emissiveIntensity: 0.38,
    roughness: 0.3,
    metalness: 0.04,
  });
  const toadStemMat = new THREE.MeshStandardMaterial({
    color: '#dcd6ce',
    roughness: 0.68,
    metalness: 0.02,
  });

  const root = new THREE.Group();
  root.name = 'scarlet_shelf_canopy_root';

  // -----------------------------------------------------------------------
  // A. DARK VOLCANIC ROCK GRIP, GNARLED ROOTS, MYCELIUM WEB & ROOT TOADSTOOLS
  // -----------------------------------------------------------------------
  const rootBaseGroup = new THREE.Group();
  rootBaseGroup.name = 'root_base_and_mycelium';
  root.add(rootBaseGroup);

  const rand = createSeededRand(16016);

  if (opts.includeGroundPatch ?? true) {
    // Craggy dark basalt volcanic outcrop slabs gripped by the sprawling root claws (DETAIL B!)
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockSpecs: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      ry: number;
      dark: boolean;
    }> = [
      { x: 0.0, y: 0.1, z: 0.0, sx: 0.95, sy: 0.18, sz: 0.88, ry: 0.2, dark: false },
      { x: -0.78, y: 0.08, z: 0.42, sx: 0.66, sy: 0.14, sz: 0.52, ry: 0.9, dark: true },
      { x: 0.82, y: 0.08, z: 0.38, sx: 0.62, sy: 0.15, sz: 0.56, ry: -0.6, dark: false },
      { x: 0.08, y: 0.07, z: 0.86, sx: 0.68, sy: 0.13, sz: 0.48, ry: 0.35, dark: true },
      { x: -0.88, y: 0.07, z: -0.4, sx: 0.64, sy: 0.14, sz: 0.56, ry: 1.6, dark: false },
      { x: 0.76, y: 0.08, z: -0.54, sx: 0.72, sy: 0.15, sz: 0.54, ry: -1.2, dark: true },
      { x: -0.14, y: 0.07, z: -0.88, sx: 0.65, sy: 0.13, sz: 0.52, ry: 2.3, dark: false },
      { x: -1.26, y: 0.05, z: 0.08, sx: 0.42, sy: 0.09, sz: 0.38, ry: 0.7, dark: true },
      { x: 1.24, y: 0.05, z: 0.02, sx: 0.44, sy: 0.1, sz: 0.4, ry: -0.5, dark: false },
      { x: -0.54, y: 0.05, z: 1.08, sx: 0.4, sy: 0.09, sz: 0.34, ry: 1.1, dark: false },
      { x: 0.62, y: 0.05, z: 1.02, sx: 0.42, sy: 0.09, sz: 0.36, ry: -0.8, dark: true },
    ];
    for (const rs of rockSpecs) {
      const rm = new THREE.Mesh(rockGeo, rs.dark ? rockMatB : rockMatA);
      rm.position.set(rs.x, rs.y, rs.z);
      rm.scale.set(rs.sx, rs.sy, rs.sz);
      rm.rotation.set((rand() - 0.5) * 0.24, rs.ry, (rand() - 0.5) * 0.24);
      rm.castShadow = castShadows;
      rm.receiveShadow = true;
      rootBaseGroup.add(rm);
    }
  }

  // 14 Gnarled arching buttress roots curving down from the fused trunk base onto the volcanic rocks!
  const rootColorStops = [
    { t: 0.0, hex: '#ded9d2' },
    { t: 0.36, hex: '#9e9692' },
    { t: 0.74, hex: '#443c42' },
    { t: 1.0, hex: '#201e24' },
  ] as const;

  const rootCurves: THREE.CatmullRomCurve3[] = [];
  const rootCount = isWorldLod ? 10 : SCARLET_SHELF_CANOPY_CONSTANTS.ROOT_COUNT;
  for (let i = 0; i < rootCount; i++) {
    const az = (i / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const isMajor = i % 2 === 0;
    const startH = isMajor ? 1.18 + rand() * 0.3 : 0.78 + rand() * 0.24;
    const startR = 0.28 + rand() * 0.1;
    const midR = isMajor ? 0.96 + rand() * 0.16 : 0.8 + rand() * 0.14;
    const endR = isMajor ? 1.54 + rand() * 0.22 : 1.24 + rand() * 0.18;
    const twist = (rand() - 0.5) * 0.32;

    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(az) * startR, startH, Math.cos(az) * startR),
      new THREE.Vector3(Math.sin(az + twist * 0.4) * (midR * 0.74), startH * 0.52, Math.cos(az + twist * 0.4) * (midR * 0.74)),
      new THREE.Vector3(Math.sin(az + twist * 0.85) * midR, 0.19 + rand() * 0.06, Math.cos(az + twist * 0.85) * midR),
      new THREE.Vector3(Math.sin(az + twist * 1.18) * endR, 0.02, Math.cos(az + twist * 1.18) * endR),
    ]);
    rootCurves.push(c);

    const rGeo = createGradientOrganicTubeGeometry(
      c,
      isMajor ? 0.175 : 0.11,
      0.022,
      isWorldLod ? 10 : 16,
      isWorldLod ? 5 : 7,
      rootColorStops,
      0.08,
      5
    );
    const rMesh = new THREE.Mesh(rGeo, trunkMat);
    rMesh.castShadow = castShadows;
    rMesh.receiveShadow = true;
    rootBaseGroup.add(rMesh);
  }

  // Lacy Voronoi chalk-white mycelium skirt webbing stretched across the lower buttress arch voids (DETAIL B!)
  const webSkirt = new THREE.Mesh(
    createRootMyceliumSkirtGeometry(0.32, 1.38, 1.02, isWorldLod ? 18 : 32, isWorldLod ? 6 : 10),
    myceliumWebMat
  );
  webSkirt.castShadow = castShadows;
  webSkirt.receiveShadow = true;
  rootBaseGroup.add(webSkirt);

  // 20 Sculpted 3D chalk-white cross-anastomosing mycelium cords weaving between adjacent roots (DETAIL B!)
  const cordStops = [
    { t: 0.0, hex: '#f0ece6' },
    { t: 0.5, hex: '#e2ddd6' },
    { t: 1.0, hex: '#f0ece6' },
  ] as const;
  for (let i = 0; i < rootCurves.length; i++) {
    const cA = rootCurves[i];
    const cB = rootCurves[(i + 1) % rootCurves.length];
    const tiers = i % 2 === 0 ? [0.34, 0.66] : [0.5];
    for (const u of tiers) {
      const pA = cA.getPoint(u);
      const pB = cB.getPoint(clamp(u + 0.06, 0.2, 0.85));
      const mid = pA.clone().lerp(pB, 0.5);
      mid.y -= 0.05; // Delicate catenary web sag!
      const cordGeo = createGradientOrganicTubeGeometry(
        new THREE.CatmullRomCurve3([pA, mid, pB]),
        0.022,
        0.02,
        7,
        5,
        cordStops,
        0.03,
        3
      );
      rootBaseGroup.add(new THREE.Mesh(cordGeo, myceliumCordMat));
    }
  }

  // 9 Miniature glossy crimson root toadstools clustered around the buttress forks (DETAIL B!)
  const toadSpecs: Array<{ az: number; r: number; h: number; capR: number; lean: number }> = [
    { az: -0.68, r: 0.96, h: 0.34, capR: 0.13, lean: 0.18 }, // Front-left hero toadstool (DETAIL B!)
    { az: -0.92, r: 1.18, h: 0.21, capR: 0.085, lean: 0.24 }, // Smaller companion
    { az: 0.72, r: 1.04, h: 0.31, capR: 0.12, lean: 0.2 }, // Front-right hero toadstool (DETAIL B!)
    { az: 1.02, r: 1.24, h: 0.22, capR: 0.085, lean: 0.22 },
    { az: 0.14, r: 1.14, h: 0.19, capR: 0.08, lean: 0.16 },
    { az: 2.15, r: 1.06, h: 0.29, capR: 0.11, lean: 0.2 },
    { az: -2.08, r: 1.02, h: 0.27, capR: 0.105, lean: 0.18 },
    { az: 3.05, r: 1.1, h: 0.24, capR: 0.095, lean: 0.18 },
    { az: -1.45, r: 1.12, h: 0.25, capR: 0.095, lean: 0.22 },
  ];
  const toadCapPts = [
    new THREE.Vector2(0.001, 0.72),
    new THREE.Vector2(0.42, 0.62),
    new THREE.Vector2(0.84, 0.32),
    new THREE.Vector2(1.0, 0.04),
    new THREE.Vector2(0.82, -0.02),
    new THREE.Vector2(0.28, 0.08),
  ];
  const toadCapGeo = new THREE.LatheGeometry(toadCapPts, isWorldLod ? 8 : 14);
  const toadCount = isWorldLod ? 5 : toadSpecs.length;
  for (let ti = 0; ti < toadCount; ti++) {
    const ts = toadSpecs[ti];
    const tg = new THREE.Group();
    tg.position.set(Math.sin(ts.az) * ts.r, 0.06, Math.cos(ts.az) * ts.r);
    tg.rotation.y = ts.az;
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0, ts.h * 0.55, ts.h * ts.lean * 0.5),
      new THREE.Vector3(0, ts.h, ts.h * ts.lean),
    ]);
    const tStem = new THREE.Mesh(new THREE.TubeGeometry(tCurve, 6, ts.capR * 0.22, 6, false), toadStemMat);
    tStem.castShadow = castShadows;
    tg.add(tStem);

    const tCap = new THREE.Mesh(toadCapGeo, toadCapMat);
    tCap.scale.set(ts.capR, ts.capR * 0.95, ts.capR);
    tCap.position.set(0, ts.h - ts.capR * 0.12, ts.h * ts.lean);
    tCap.rotation.x = ts.lean * 0.45;
    tCap.castShadow = castShadows;
    tg.add(tCap);

    rootBaseGroup.add(tg);
  }

  const rootBaseAnchor = new THREE.Object3D();
  rootBaseAnchor.name = 'root_base_focus_anchor';
  rootBaseAnchor.position.set(0.0, 0.55, 0.42);
  rootBaseGroup.add(rootBaseAnchor);

  // -----------------------------------------------------------------------
  // B. INTERTWINED TWIN FLUTED ASH-BONE TRUNKS & BRANCHING LIMBS
  // -----------------------------------------------------------------------
  const trunkGroup = new THREE.Group();
  trunkGroup.name = 'twin_fluted_trunks';
  root.add(trunkGroup);

  const trunkColorStops = [
    { t: 0.0, hex: '#484044' }, // Dark gnarled root collar
    { t: 0.18, hex: '#dcd7d0' }, // Pale ash-bone fibrous trunk
    { t: 0.72, hex: '#d8d0cc' }, // Smooth ivory upper trunk
    { t: 0.9, hex: '#bd7684' }, // Warm rose blush approaching gills
    { t: 1.0, hex: '#a82644' }, // Crimson gill-funnel blend!
  ] as const;

  const branchColorStops = [
    { t: 0.0, hex: '#d8d2cc' },
    { t: 0.55, hex: '#cbb2b6' },
    { t: 1.0, hex: '#a82644' },
  ] as const;

  // Primary Left-Sweeping Main Trunk (rises from fused center base -> crowns at ~5.0m!)
  const leftTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.15, 0.02),
    new THREE.Vector3(-0.34, 1.35, -0.06),
    new THREE.Vector3(-0.62, 2.75, -0.14),
    new THREE.Vector3(-0.46, 3.95, -0.18),
    new THREE.Vector3(-0.28, 4.95, -0.1),
  ]);
  const leftTrunkMesh = new THREE.Mesh(
    createGradientOrganicTubeGeometry(
      leftTrunkCurve,
      0.44,
      0.24,
      isWorldLod ? 16 : 28,
      isWorldLod ? 8 : 12,
      trunkColorStops,
      0.085,
      7
    ),
    trunkMat
  );
  leftTrunkMesh.castShadow = castShadows;
  leftTrunkMesh.receiveShadow = true;
  trunkGroup.add(leftTrunkMesh);

  // Secondary Right-Sweeping Main Trunk (intertwines smoothly from fused base -> sweeps right-front to ~4.45m!)
  const rightTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.15, 0.05),
    new THREE.Vector3(0.42, 1.25, 0.14),
    new THREE.Vector3(0.76, 2.55, 0.18),
    new THREE.Vector3(0.68, 3.65, 0.12),
    new THREE.Vector3(0.58, 4.46, 0.06),
  ]);
  const rightTrunkMesh = new THREE.Mesh(
    createGradientOrganicTubeGeometry(
      rightTrunkCurve,
      0.4,
      0.22,
      isWorldLod ? 16 : 26,
      isWorldLod ? 8 : 12,
      trunkColorStops,
      0.085,
      7
    ),
    trunkMat
  );
  rightTrunkMesh.castShadow = castShadows;
  rightTrunkMesh.receiveShadow = true;
  trunkGroup.add(rightTrunkMesh);

  // -----------------------------------------------------------------------
  // C. 10 STAGGERED TRUMPET-FUNNEL SCARLET SHELF CANOPIES + SPORE FILAMENTS
  // -----------------------------------------------------------------------
  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'scarlet_shelf_canopies';
  root.add(canopyGroup);

  interface ShelfSpec {
    tier: 'lower' | 'mid' | 'upper';
    trunk: 'left' | 'right';
    trunkT: number;
    pos: [number, number, number];
    rx: number;
    rz: number;
    funnelDepth: number;
    neckR: number;
    rimRuffle: number;
    bowlDip: number;
    rotY: number;
    tiltX: number;
    tiltZ: number;
    lobePhase: number;
    filaments: number;
  }

  // Exact 10-shelf 3-tier pagoda composition (~5.4m peak height, ~5.0m canopy width, shallow wide horizontal canopies!)
  const shelfSpecs: ShelfSpec[] = [
    // --- LOWER TIER (~1.55m–2.25m, 3 eye-level accent brackets) ---
    {
      tier: 'lower',
      trunk: 'right',
      trunkT: 0.34,
      pos: [1.02, 1.68, 0.54],
      rx: 0.64,
      rz: 0.58,
      funnelDepth: 0.34,
      neckR: 0.15,
      rimRuffle: 0.05,
      bowlDip: 0.08,
      rotY: 0.5,
      tiltX: 0.08,
      tiltZ: -0.1,
      lobePhase: 0.4,
      filaments: 2,
    },
    {
      tier: 'lower',
      trunk: 'left',
      trunkT: 0.42,
      pos: [-1.14, 2.12, 0.42],
      rx: 0.76,
      rz: 0.68,
      funnelDepth: 0.38,
      neckR: 0.17,
      rimRuffle: 0.06,
      bowlDip: 0.1,
      rotY: -0.6,
      tiltX: 0.06,
      tiltZ: 0.1,
      lobePhase: 1.5,
      filaments: 2,
    },
    {
      tier: 'lower',
      trunk: 'left',
      trunkT: 0.38,
      pos: [-0.28, 1.9, -1.02],
      rx: 0.74,
      rz: 0.7,
      funnelDepth: 0.36,
      neckR: 0.16,
      rimRuffle: 0.055,
      bowlDip: 0.09,
      rotY: 2.8,
      tiltX: -0.08,
      tiltZ: 0.04,
      lobePhase: 2.6,
      filaments: 2,
    },

    // --- MID TIER (~2.95m–3.65m, 4 broad sightline-blocking horizontal canopies -> ~5.0m full width!) ---
    // #3 Hero Front-Right Mid Shelf (DETAIL A macro showcase!)
    {
      tier: 'mid',
      trunk: 'right',
      trunkT: 0.64,
      pos: [1.06, 3.12, 0.62],
      rx: 1.18,
      rz: 1.08,
      funnelDepth: 0.56,
      neckR: 0.22,
      rimRuffle: 0.085,
      bowlDip: 0.14,
      rotY: 0.42,
      tiltX: 0.06,
      tiltZ: -0.07,
      lobePhase: 0.85,
      filaments: 6,
    },
    // #4 Massive Mid-Left Wing Shelf (sweeping out to x ≈ -2.4m!)
    {
      tier: 'mid',
      trunk: 'left',
      trunkT: 0.66,
      pos: [-1.04, 3.44, 0.3],
      rx: 1.2,
      rz: 1.1,
      funnelDepth: 0.58,
      neckR: 0.23,
      rimRuffle: 0.085,
      bowlDip: 0.14,
      rotY: -0.45,
      tiltX: 0.05,
      tiltZ: 0.08,
      lobePhase: 1.95,
      filaments: 6,
    },
    // #5 Mid Rear-Right Shelf (filling NE quadrant of Top-Down rosette!)
    {
      tier: 'mid',
      trunk: 'right',
      trunkT: 0.7,
      pos: [0.94, 3.3, -0.88],
      rx: 1.12,
      rz: 1.04,
      funnelDepth: 0.54,
      neckR: 0.21,
      rimRuffle: 0.08,
      bowlDip: 0.13,
      rotY: 2.2,
      tiltX: -0.06,
      tiltZ: -0.06,
      lobePhase: 3.1,
      filaments: 4,
    },
    // #6 Mid Rear-Left Shelf (filling NW quadrant of Top-Down rosette!)
    {
      tier: 'mid',
      trunk: 'left',
      trunkT: 0.72,
      pos: [-0.84, 3.66, -0.92],
      rx: 1.14,
      rz: 1.06,
      funnelDepth: 0.56,
      neckR: 0.21,
      rimRuffle: 0.08,
      bowlDip: 0.13,
      rotY: -2.3,
      tiltX: -0.07,
      tiltZ: 0.06,
      lobePhase: 4.2,
      filaments: 4,
    },

    // --- UPPER CROWN TIER (~4.45m–5.35m, 3 grand sweeping funnel canopies!) ---
    // #7 Grand Upper-Right Crown Funnel (at 4.62m — right-trunk climax!)
    {
      tier: 'upper',
      trunk: 'right',
      trunkT: 0.94,
      pos: [0.68, 4.6, 0.2],
      rx: 1.26,
      rz: 1.16,
      funnelDepth: 0.62,
      neckR: 0.24,
      rimRuffle: 0.09,
      bowlDip: 0.16,
      rotY: 0.25,
      tiltX: 0.04,
      tiltZ: -0.05,
      lobePhase: 1.1,
      filaments: 5,
    },
    // #8 Upper-Left Flank Canopy (at 4.86m)
    {
      tier: 'upper',
      trunk: 'left',
      trunkT: 0.9,
      pos: [-0.96, 4.84, -0.3],
      rx: 1.1,
      rz: 1.02,
      funnelDepth: 0.56,
      neckR: 0.21,
      rimRuffle: 0.08,
      bowlDip: 0.14,
      rotY: -1.1,
      tiltX: -0.04,
      tiltZ: 0.06,
      lobePhase: 2.4,
      filaments: 4,
    },
    // #9 Towering Summit Crown Canopy (5.36m peak height!)
    {
      tier: 'upper',
      trunk: 'left',
      trunkT: 0.98,
      pos: [-0.14, 5.32, -0.06],
      rx: 1.18,
      rz: 1.08,
      funnelDepth: 0.58,
      neckR: 0.23,
      rimRuffle: 0.085,
      bowlDip: 0.15,
      rotY: 0.75,
      tiltX: 0.03,
      tiltZ: 0.02,
      lobePhase: 3.7,
      filaments: 4,
    },
  ];

  const shelfMaterials = [shelfTopMat, shelfGillMat];
  const dropGeo = new THREE.SphereGeometry(0.022, 6, 5);
  const shelves: ScarletShelfPlateRig[] = [];

  for (let i = 0; i < shelfSpecs.length; i++) {
    const ss = shelfSpecs[i];
    const parentCurve = ss.trunk === 'left' ? leftTrunkCurve : rightTrunkCurve;
    const branchOrigin = parentCurve.getPoint(ss.trunkT);
    // Socket limb seamlessly up INSIDE the lower gill funnel so there is zero visible neck ring seam!
    const neckTarget = new THREE.Vector3(ss.pos[0], ss.pos[1] - ss.funnelDepth * 0.48, ss.pos[2]);

    if (branchOrigin.distanceTo(neckTarget) > 0.14) {
      const midCtrl = branchOrigin.clone().lerp(neckTarget, 0.52);
      midCtrl.y = Math.min(midCtrl.y, neckTarget.y - 0.26);
      const limbCurve = new THREE.CatmullRomCurve3([branchOrigin, midCtrl, neckTarget]);
      const limbGeo = createGradientOrganicTubeGeometry(
        limbCurve,
        ss.neckR * 1.06,
        ss.neckR * 0.92,
        isWorldLod ? 8 : 14,
        isWorldLod ? 6 : 9,
        branchColorStops,
        0.07,
        6
      );
      const limbMesh = new THREE.Mesh(limbGeo, trunkMat);
      limbMesh.castShadow = castShadows;
      limbMesh.receiveShadow = true;
      trunkGroup.add(limbMesh);
    }

    const pivot = new THREE.Group();
    pivot.name = `scarlet_shelf_${i}_${ss.tier}`;
    pivot.position.set(ss.pos[0], ss.pos[1], ss.pos[2]);
    pivot.rotation.set(ss.tiltX, ss.rotY, ss.tiltZ);
    canopyGroup.add(pivot);

    const built = createScarletShelfPlateGeometry(
      ss.rx,
      ss.rz,
      ss.funnelDepth,
      ss.neckR,
      ss.rimRuffle,
      ss.bowlDip,
      ss.lobePhase,
      isWorldLod ? 24 : 48,
      isWorldLod ? 6 : 12,
      isWorldLod ? 6 : 12
    );
    const shelfMesh = new THREE.Mesh(built.geometry, shelfMaterials);
    shelfMesh.castShadow = castShadows;
    shelfMesh.receiveShadow = true;
    pivot.add(shelfMesh);

    // Delicate translucent crimson-pink catenary spore drapes & hanging beaded filaments (DETAIL A & PANEL 01/02!)
    const rimCount = built.rimPoints.length;
    const filCount = isWorldLod ? Math.max(2, Math.ceil(ss.filaments * 0.55)) : ss.filaments;
    for (let f = 0; f < filCount; f++) {
      const idxA = Math.floor(((f + 0.35) / filCount) * rimCount) % rimCount;
      const ptA = built.rimPoints[idxA].clone();
      ptA.y -= 0.04;

      if (f % 2 === 0) {
        // Catenary draped spore thread looping gracefully between two ruffled outer rim lobes
        const idxB = (idxA + Math.max(2, Math.round(rimCount / 9)) + (f % 2)) % rimCount;
        const ptB = built.rimPoints[idxB].clone();
        ptB.y -= 0.04;
        const sag = 0.28 + (f % 3) * 0.14;
        const mid = ptA.clone().lerp(ptB, 0.5);
        mid.y -= sag;
        const catCurve = new THREE.CatmullRomCurve3([ptA, mid, ptB]);
        const catMesh = new THREE.Mesh(
          new THREE.TubeGeometry(catCurve, isWorldLod ? 6 : 10, 0.01, isWorldLod ? 4 : 5, false),
          filamentMat
        );
        pivot.add(catMesh);
      } else {
        // Delicate vertical hanging mucus/spore filament with glowing rose-pink teardrop bead at tip!
        const dropLen = 0.32 + (f % 3) * 0.16;
        const swayX = ((f % 2) * 2 - 1) * 0.05;
        const dropEnd = new THREE.Vector3(ptA.x + swayX, ptA.y - dropLen, ptA.z + 0.03);
        const mid = ptA.clone().lerp(dropEnd, 0.5);
        mid.x += swayX * 0.6;
        const dropCurve = new THREE.CatmullRomCurve3([ptA, mid, dropEnd]);
        pivot.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(dropCurve, isWorldLod ? 5 : 8, 0.0085, isWorldLod ? 4 : 5, false),
            filamentMat
          )
        );

        const bead = new THREE.Mesh(dropGeo, filamentMat);
        bead.scale.set(0.85, 1.4, 0.85);
        bead.position.copy(dropEnd);
        pivot.add(bead);
      }
    }

    const rimAnchor = new THREE.Object3D();
    rimAnchor.name = `scarlet_shelf_${i}_rim_anchor`;
    rimAnchor.position.set(ss.rx * 0.55, -0.05, ss.rz * 0.58);
    pivot.add(rimAnchor);

    shelves.push({
      index: i,
      tier: ss.tier,
      pivot,
      rimAnchor,
    });
  }

  // Hero rim anchor on shelf #3 (front-right mid-tier shelf) for crisp DETAIL A framing!
  const heroRimAnchor = shelves[3].rimAnchor;

  if (opts.includeScaleRunner) {
    // 1.8m solid matte-black Marathon Runner scale silhouette standing to the left (matching PANEL 01!)
    const runner = createRunnerScaleSilhouette();
    runner.position.set(-3.28, 0.0, 0.2);
    root.add(runner);
  }

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  return {
    root,
    rootBaseGroup,
    trunkGroup,
    canopyGroup,
    shelves,
    heroRimAnchor,
    rootBaseAnchor,
  };
}

// =========================================================================
// 4. STUDIO 6-PANEL TURNAROUND SCENE BUILDER (?modelInspect=prop:scarlet_shelf_canopy)
// =========================================================================

export function createScarletShelfCanopyStudioScenes(): ScarletShelfCanopyStudioScenes {
  const heroScaleRig = createScarletShelfCanopyMesh({
    includeGroundPatch: true,
    includeScaleRunner: true,
    castShadows: true,
  });

  const cleanOrthoRig = createScarletShelfCanopyMesh({
    includeGroundPatch: true,
    includeScaleRunner: false,
    castShadows: true,
  });

  return {
    heroScaleSlot: heroScaleRig.root,
    cleanOrthoSlot: cleanOrthoRig.root,
    heroScaleRig,
    cleanOrthoRig,
  };
}
