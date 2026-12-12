import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Crimson Mycelium Fan-Fern ("BIO-15") — High-Detail Segmented Organic 3D Xenobotany Asset
 *
 * Built directly from `.agents/style-references/concept_bio15_crimson_fan_fern.jpg` for the
 * NNW Crimson Fungal Ravine (`fungal_mycelium`) biome in Bungie's Marathon (2025) graphic-realism aesthetic:
 *  - ~3.2m tall × ~4.4m wide sprawling 2-tier overlapping sightline-breaking rosette canopy
 *  - Mounded porous chalk-white lacy mycelium root web over dark volcanic soil with 3D anastomosing root strands
 *  - 10 muscular arching dark plum-charcoal fluted stems supporting massive sculpted 3D pleated crimson fan-fronds
 *    with organic oval fenestrations (perforations), glowing rose-pink gill highlights, and ribbed wine-crimson undersides
 *  - 6 glossy wet-crimson logarithmic-spiral fiddlehead crozier shoots emerging from the white mycelium root web
 *
 * Every frond (`fronds[0..9]`) and fiddlehead (`fiddleheads[0..5]`) is cleanly segmented on independent
 * pivots for future ambient sway animations and clean world/studio reuse.
 */

export const FUNGAL_FAN_FERN_CONSTANTS = {
  HEIGHT_M: 3.2,
  SPAN_M: 4.4,
  ROOT_SPAN_M: 2.35,
  UPPER_FROND_COUNT: 5,
  LOWER_FROND_COUNT: 5,
  FROND_COUNT: 10,
  FIDDLEHEAD_COUNT: 6,
  ROOT_STRAND_COUNT: 18,
} as const;

export interface FungalFanFernFrondRig {
  index: number;
  tier: 'upper' | 'lower';
  azimuth: number;
  basePivot: THREE.Group;
  swayPivot: THREE.Group;
  frondTipAnchor: THREE.Object3D;
  heroFocusAnchor: THREE.Object3D;
}

export interface FungalFanFernFiddleheadRig {
  index: number;
  azimuth: number;
  basePivot: THREE.Group;
  coilCenterAnchor: THREE.Object3D;
}

export interface FungalFanFernRig {
  root: THREE.Group;
  rootWebGroup: THREE.Group;
  canopyGroup: THREE.Group;
  fronds: FungalFanFernFrondRig[];
  fiddleheads: FungalFanFernFiddleheadRig[];
}

export interface CreateFungalFanFernOptions {
  scale?: number;
  includeGroundPatch?: boolean;
  includeScaleRunner?: boolean;
  castShadows?: boolean;
  /** 'hero' = full studio detail; 'world' = ~3-4x lighter tessellation for GPU chunk instancing */
  lod?: 'hero' | 'world';
}

export interface FungalFanFernStudioScenes {
  heroScaleSlot: THREE.Group;
  cleanOrthoSlot: THREE.Group;
  heroScaleRig: FungalFanFernRig;
  cleanOrthoRig: FungalFanFernRig;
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

let cachedFrondUpperTex: THREE.CanvasTexture | null | undefined;
let cachedFrondUnderTex: THREE.CanvasTexture | null | undefined;
let cachedFiddleheadTex: THREE.CanvasTexture | null | undefined;
let cachedMyceliumWebTex: THREE.CanvasTexture | null | undefined;

/**
 * Shared deterministic oval fenestration (perforation) layout in frond texture space (512×512),
 * cleanly nestled between diagonal lateral gill ribs so upper & underside shells match 1:1!
 * Note: canvas y = 512 is frond base (v = 0), canvas y = 0 is frond tip (v = 1).
 */
const FROND_PERFORATIONS: ReadonlyArray<{
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}> = [
  // Right lobe perforations (u > 0.5)
  { cx: 332, cy: 132, rx: 14.5, ry: 7.5, rot: -0.52 },
  { cx: 368, cy: 184, rx: 18.0, ry: 8.8, rot: -0.46 },
  { cx: 326, cy: 236, rx: 15.5, ry: 7.8, rot: -0.42 },
  { cx: 386, cy: 282, rx: 16.5, ry: 8.2, rot: -0.36 },
  { cx: 342, cy: 336, rx: 13.0, ry: 6.8, rot: -0.32 },
  // Left lobe perforations (u < 0.5, organically asymmetrical!)
  { cx: 174, cy: 152, rx: 15.5, ry: 7.8, rot: 0.5 },
  { cx: 142, cy: 208, rx: 17.5, ry: 8.6, rot: 0.44 },
  { cx: 188, cy: 258, rx: 14.0, ry: 7.2, rot: 0.4 },
  { cx: 132, cy: 306, rx: 15.0, ry: 7.6, rot: 0.34 },
  { cx: 178, cy: 356, rx: 12.2, ry: 6.4, rot: 0.28 },
];

function paintFrondPerforations(ctx: CanvasRenderingContext2D, isUnderside: boolean): void {
  // 1) Punch clean organic fenestration holes out of the frond alpha
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const h of FROND_PERFORATIONS) {
    ctx.beginPath();
    ctx.ellipse(h.cx, h.cy, h.rx, h.ry, h.rot, 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();
  }
  ctx.restore();

  // 2) Ring each cutout with a subtle fleshy crimson inner rim (DETAIL A!)
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (const h of FROND_PERFORATIONS) {
    ctx.strokeStyle = isUnderside ? 'rgba(78, 14, 28, 0.72)' : 'rgba(104, 18, 36, 0.64)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(h.cx, h.cy, h.rx + 1.8, h.ry + 1.6, h.rot, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isUnderside ? 'rgba(222, 92, 118, 0.36)' : 'rgba(255, 168, 184, 0.48)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(h.cx, h.cy - 1.2, h.rx + 4.0, h.ry + 3.4, h.rot, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function getFanFrondUpperTexture(): THREE.CanvasTexture | null {
  if (cachedFrondUpperTex !== undefined) return cachedFrondUpperTex;
  if (typeof document === 'undefined') {
    cachedFrondUpperTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedFrondUpperTex = null;
    return null;
  }

  // Rich velvety crimson-rose gradient from deep wine throat (bottom, v=0) to luminous coral-rose rim (top, v=1)
  const baseGrad = ctx.createLinearGradient(0, 512, 0, 0);
  baseGrad.addColorStop(0.0, '#6e1628');
  baseGrad.addColorStop(0.22, '#b4223c');
  baseGrad.addColorStop(0.6, '#d63a56');
  baseGrad.addColorStop(0.86, '#e85d76');
  baseGrad.addColorStop(1.0, '#f48fa2');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brighter rose-blush rim halo along both scalloped outer margins (u -> 0 and u -> 1)
  for (const edgeX of [0, 512]) {
    const rimGrad = ctx.createLinearGradient(edgeX, 0, edgeX === 0 ? 110 : 402, 0);
    rimGrad.addColorStop(0.0, 'rgba(255, 162, 178, 0.44)');
    rimGrad.addColorStop(0.48, 'rgba(232, 76, 106, 0.16)');
    rimGrad.addColorStop(1.0, 'rgba(232, 76, 106, 0)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(edgeX === 0 ? 0 : 402, 0, 110, 512);
  }

  // 14 pairs of lush painterly curved herringbone pleat folds & subtle glossy crests radiating from midrib (DETAIL A!)
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const startY = 486 - t * 430;
    for (const side of [-1, 1] as const) {
      const endX = 256 + side * 252;
      const endY = startY - 125 - (1 - t) * 42;
      const ctrlX = 256 + side * 128;
      const ctrlY = startY - 36;

      // Soft velvety dark-crimson valley shading beneath each pleat fold
      ctx.strokeStyle = 'rgba(88, 14, 30, 0.34)';
      ctx.lineWidth = 14.0;
      ctx.beginPath();
      ctx.moveTo(256, startY + 5);
      ctx.quadraticCurveTo(ctrlX, ctrlY + 6, endX, endY + 7);
      ctx.stroke();

      // Subtle glossy coral-rose highlight along the raised pleat ridge
      ctx.strokeStyle = 'rgba(255, 158, 176, 0.30)';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(256, startY - 2);
      ctx.quadraticCurveTo(ctrlX, ctrlY - 3, endX, endY - 3);
      ctx.stroke();

      // Fine soft inner vein thread
      ctx.strokeStyle = 'rgba(255, 212, 222, 0.22)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(256 + side * 6, startY - 3);
      ctx.quadraticCurveTo(ctrlX, ctrlY - 4, endX, endY - 4);
      ctx.stroke();
    }
  }

  // Delicate fine secondary cross-striations (botanical spore-gill grain)
  const rand = createSeededRand(15101);
  ctx.strokeStyle = 'rgba(92, 16, 32, 0.22)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 64; i++) {
    const y = 30 + rand() * 450;
    const side = i % 2 === 0 ? 1 : -1;
    const sx = 256 + side * (16 + rand() * 190);
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + side * (18 + rand() * 34), y - (10 + rand() * 16));
    ctx.stroke();
  }

  // Prominent sculpted tapering central midrib spine (u = 0.5)
  const midGrad = ctx.createLinearGradient(0, 512, 0, 0);
  midGrad.addColorStop(0.0, '#6e1428');
  midGrad.addColorStop(0.25, '#c4324e');
  midGrad.addColorStop(0.7, '#eb6882');
  midGrad.addColorStop(1.0, '#f598aa');
  ctx.fillStyle = midGrad;
  ctx.beginPath();
  ctx.moveTo(244, 512);
  ctx.lineTo(268, 512);
  ctx.lineTo(259, 18);
  ctx.lineTo(253, 18);
  ctx.closePath();
  ctx.fill();

  // Dark crease framing both sides of central midrib
  ctx.strokeStyle = 'rgba(66, 10, 22, 0.58)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(243, 512);
  ctx.lineTo(252, 20);
  ctx.moveTo(269, 512);
  ctx.lineTo(260, 20);
  ctx.stroke();

  paintFrondPerforations(ctx, false);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedFrondUpperTex = tex;
  return tex;
}

function getFanFrondUndersideTexture(): THREE.CanvasTexture | null {
  if (cachedFrondUnderTex !== undefined) return cachedFrondUnderTex;
  if (typeof document === 'undefined') {
    cachedFrondUnderTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedFrondUnderTex = null;
    return null;
  }

  // Rich wine-crimson underside (PANEL 02 // REAR UNDERSIDE VIEW!)
  const baseGrad = ctx.createLinearGradient(0, 512, 0, 0);
  baseGrad.addColorStop(0.0, '#541020');
  baseGrad.addColorStop(0.24, '#8e1930');
  baseGrad.addColorStop(0.66, '#be2844');
  baseGrad.addColorStop(1.0, '#e04e6b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // High-contrast radiating pleated structural spore-gill ribs on the underside!
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const startY = 492 - t * 444;
    for (const side of [-1, 1] as const) {
      const endX = 256 + side * 252;
      const endY = startY - 118 - (1 - t) * 44;
      const ctrlX = 256 + side * 124;
      const ctrlY = startY - 34;

      ctx.strokeStyle = 'rgba(54, 8, 18, 0.48)';
      ctx.lineWidth = 11.0;
      ctx.beginPath();
      ctx.moveTo(256, startY + 4);
      ctx.quadraticCurveTo(ctrlX, ctrlY + 5, endX, endY + 6);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(238, 112, 136, 0.46)';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(256, startY - 1);
      ctx.quadraticCurveTo(ctrlX, ctrlY - 2, endX, endY - 2);
      ctx.stroke();
    }
  }

  // Prominent dark plum-crimson structural keel shadow down centerline
  ctx.fillStyle = '#4e0f1e';
  ctx.beginPath();
  ctx.moveTo(240, 512);
  ctx.lineTo(272, 512);
  ctx.lineTo(260, 16);
  ctx.lineTo(252, 16);
  ctx.closePath();
  ctx.fill();

  paintFrondPerforations(ctx, true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedFrondUnderTex = tex;
  return tex;
}

function getFiddleheadTexture(): THREE.CanvasTexture | null {
  if (cachedFiddleheadTex !== undefined) return cachedFiddleheadTex;
  if (typeof document === 'undefined') {
    cachedFiddleheadTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedFiddleheadTex = null;
    return null;
  }

  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, '#781022');
  grad.addColorStop(0.32, '#ba1c34');
  grad.addColorStop(0.7, '#de3048');
  grad.addColorStop(1.0, '#f25c72');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle longitudinal glossy sinew grooves
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 8, 20, 0.32)' : 'rgba(255, 165, 180, 0.24)';
    ctx.fillRect(x, 0, 6, 256);
  }

  // Periodic embryonic coiled rib bands across the curled upper crozier (DETAIL B!)
  for (let y = 12; y < 170; y += 14) {
    ctx.fillStyle = 'rgba(255, 182, 196, 0.36)';
    ctx.fillRect(0, y, 256, 4);
    ctx.fillStyle = 'rgba(68, 8, 18, 0.42)';
    ctx.fillRect(0, y + 4, 256, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedFiddleheadTex = tex;
  return tex;
}

function getMyceliumWebTexture(): THREE.CanvasTexture | null {
  if (cachedMyceliumWebTex !== undefined) return cachedMyceliumWebTex;
  if (typeof document === 'undefined') {
    cachedMyceliumWebTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedMyceliumWebTex = null;
    return null;
  }

  ctx.clearRect(0, 0, 512, 512);

  // Chalk-white to pale bone-grey base disk tapering organically at rim
  const rg = ctx.createRadialGradient(256, 256, 26, 256, 256, 248);
  rg.addColorStop(0.0, 'rgba(238, 234, 228, 0.98)');
  rg.addColorStop(0.55, 'rgba(224, 219, 212, 0.96)');
  rg.addColorStop(0.84, 'rgba(196, 190, 182, 0.72)');
  rg.addColorStop(1.0, 'rgba(182, 176, 168, 0.0)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(256, 256, 248, 0, Math.PI * 2);
  ctx.fill();

  // Punch 135 porous lacy mycelium web voids out of the dome so dark volcanic earth shows through (DETAIL B!)
  const rand = createSeededRand(15887);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 135; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 48 + rand() * 184;
    const rx = 6.5 + rand() * 16.5;
    const ry = rx * (0.48 + rand() * 0.56);
    ctx.beginPath();
    ctx.ellipse(256 + Math.cos(ang) * dist, 256 + Math.sin(ang) * dist, rx, ry, ang + rand(), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // Reinforce bold crisscrossing organic chalk-white mycelium root web strands
  ctx.lineCap = 'round';
  for (let i = 0; i < 32; i++) {
    const ang = (i / 32) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const rEnd = 185 + rand() * 62;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(248, 245, 240, 0.95)' : 'rgba(222, 217, 210, 0.88)';
    ctx.lineWidth = 4.2 + rand() * 5.2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(ang) * 24, 256 + Math.sin(ang) * 24);
    ctx.quadraticCurveTo(
      256 + Math.cos(ang + 0.16) * (rEnd * 0.52),
      256 + Math.sin(ang + 0.16) * (rEnd * 0.52),
      256 + Math.cos(ang) * rEnd,
      256 + Math.sin(ang) * rEnd
    );
    ctx.stroke();
  }

  // Concentric organic cross-webbing loops linking radial strands
  for (let ring = 0; ring < 4; ring++) {
    const rr = 78 + ring * 40;
    ctx.strokeStyle = 'rgba(232, 228, 220, 0.82)';
    ctx.lineWidth = 3.6 - ring * 0.45;
    for (let s = 0; s < 14; s++) {
      const a0 = (s / 14) * Math.PI * 2 + ring * 0.35;
      const a1 = a0 + 0.32 + rand() * 0.18;
      ctx.beginPath();
      ctx.arc(256, 256, rr + (rand() - 0.5) * 14, a0, a1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedMyceliumWebTex = tex;
  return tex;
}

// =========================================================================
// 2. CUSTOM PROCEDURAL ORGANIC GEOMETRY BUILDERS
// =========================================================================

/**
 * Builds a monotonically tapered, subtly fluted organic tube with smooth vertex-color transition
 * (used for arching dark plum stems, 3D chalk-white mycelium root strands, underside keels, and fiddlehead coils).
 */
function createTaperedOrganicTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colorStartHex: string,
  colorEndHex: string,
  fluteAmp = 0.08,
  fluteFreq = 4
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const c0 = new THREE.Color(colorStartHex);
  const c1 = new THREE.Color(colorEndHex);
  const tmpCol = new THREE.Color();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPoint(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const rad = lerp(rStart, rEnd, Math.pow(t, 0.86));
    tmpCol.lerpColors(c0, c1, Math.pow(t, 1.05));

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const rMod = rad * (1 + fluteAmp * Math.cos(fluteFreq * phi + t * 1.4));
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
 * Evaluates a point on the centerline spine of a sculpted fan-frond (`v` ∈ [0..1]) so the
 * underside 3D midrib keel tube hugs the exact arched frond surface seamlessly!
 */
function evalFrondCenterline(
  v: number,
  length: number,
  archLift: number,
  archDrop: number,
  cupDepth: number
): THREE.Vector3 {
  const z = v * length;
  const y = Math.sin(v * Math.PI * 0.72) * archLift - Math.pow(v, 2.15) * archDrop - cupDepth * Math.sin(v * Math.PI);
  return new THREE.Vector3(0, y, z);
}

/**
 * Builds a high-detail two-sided, physically thickened, 3D pleated & scalloped Crimson Fan-Frond blade:
 *  - Group 0 (material index 0): Upper glossy pleated crimson-rose face (CCW outward +Y)
 *  - Group 1 (material index 1): Offset underside ribbed wine-crimson gill face (-0.024m offset, flipped winding)
 *
 * Uses separate FrontSide groups so top & underside have rich distinct materials and zero Z-fighting!
 */
function createPleatedFanFrondGeometry(
  length: number,
  maxWidth: number,
  archLift: number,
  archDrop: number,
  cupDepth: number,
  pleatAmp = 0.044,
  uSegs = 28,
  vSegs = 22
): THREE.BufferGeometry {
  const thickness = 0.024;
  const stride = uSegs + 1;
  const gridVertCount = (uSegs + 1) * (vSegs + 1);

  const topPos = new Float32Array(gridVertCount * 3);
  const topUvs = new Float32Array(gridVertCount * 2);
  const topCols = new Float32Array(gridVertCount * 3);

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;

    // Distinct narrow petiole-throat tapering out into a broad scalloped fan-blade (matches Top-Down Plan View!)
    const throatTaper = Math.pow(clamp(v / 0.34, 0, 1), 0.78);
    const tipTaper = Math.pow(Math.sin(Math.pow(v, 0.82) * Math.PI), 0.68);
    const baseEnvelope = throatTaper * tipTaper;
    const bellyBoost = 1.0 + 0.18 * Math.sin(v * Math.PI * 1.15);
    // 7 organic marginal scallop lobes along the outer blade edges
    const edgeScallop = 1.0 + 0.11 * Math.sin(v * Math.PI * 7.0) * Math.sin(v * Math.PI);
    const halfW = (maxWidth * 0.5) * Math.max(0.045 * (1 - v) + 0.018, baseEnvelope * bellyBoost * edgeScallop);

    const archY = Math.sin(v * Math.PI * 0.72) * archLift - Math.pow(v, 2.15) * archDrop;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const s = u * 2 - 1; // [-1 .. +1]
      const absS = Math.abs(s);

      // Gentle cordate basal flare sweeping slightly back around stem attachment at v ~ 0
      const cordateBack = -0.14 * length * Math.pow(1 - v, 2.6) * Math.sin(absS * Math.PI * 0.85);
      // Slight radial fan sweep pulling outer margin lobes slightly forward
      const fanSweep = 0.045 * length * Math.pow(absS, 1.5) * Math.sin(v * Math.PI);
      const z = v * length + cordateBack + fanSweep;
      const x = halfW * s;

      // Sculpted center-valley cupping + wavy ruffled outer rim curl
      const cupY = -cupDepth * (1 - absS * absS) * Math.sin(v * Math.PI);
      const rimWaveY = 0.048 * Math.pow(absS, 1.6) * Math.sin(v * Math.PI * 7.0) * Math.sin(v * Math.PI);

      // Genuine 3D diagonal herringbone pleating radiating forward-and-outward from the central midrib (DETAIL A!)
      const veinPhase = (v * 6.5 - absS * 2.55) * Math.PI * 2;
      const pleatMask = Math.sin(absS * Math.PI) * Math.sin(v * Math.PI * 0.96 + 0.08);
      const pleatY = Math.sin(veinPhase) * pleatAmp * pleatMask;

      // Subtle central midrib ridge
      const midribBump = 0.022 * Math.exp(-absS * absS * 38) * (1 - v * 0.7);
      const y = archY + cupY + rimWaveY + pleatY + midribBump;

      const idx = iv * stride + iu;
      topPos[idx * 3] = x;
      topPos[idx * 3 + 1] = y;
      topPos[idx * 3 + 2] = z;

      topUvs[idx * 2] = u;
      topUvs[idx * 2 + 1] = v;

      // Subtle vertex AO darkening deep in central throat & brightening scalloped outer crest
      const throatAo = lerp(0.76, 1.02, clamp(v * 2.2 + absS * 0.45, 0, 1));
      const pleatShade = 0.94 + 0.08 * Math.sin(veinPhase);
      const shade = throatAo * pleatShade;
      topCols[idx * 3] = clamp(shade, 0, 1.08);
      topCols[idx * 3 + 1] = clamp(shade * 0.96, 0, 1.05);
      topCols[idx * 3 + 2] = clamp(shade * 0.96, 0, 1.05);
    }
  }

  // Build temporary top geometry to obtain smooth analytic vertex normals for clean shell extrusion!
  const topIndices: number[] = [];
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      // Verified outward +Y normal: (c - a) × (b - a) = (+Z) × (+X) = +Y
      topIndices.push(a, c, b, b, c, d);
    }
  }

  const tmpGeo = new THREE.BufferGeometry();
  tmpGeo.setAttribute('position', new THREE.BufferAttribute(topPos, 3));
  tmpGeo.setIndex(topIndices);
  tmpGeo.computeVertexNormals();
  const topNormals = tmpGeo.getAttribute('normal') as THREE.BufferAttribute;

  // Assemble combined top + offset underside geometry with 2 crisp material groups (zero Z-fighting!)
  const allPos = new Float32Array(gridVertCount * 2 * 3);
  const allUvs = new Float32Array(gridVertCount * 2 * 2);
  const allCols = new Float32Array(gridVertCount * 2 * 3);

  allPos.set(topPos, 0);
  allUvs.set(topUvs, 0);
  allCols.set(topCols, 0);

  const baseOff = gridVertCount;
  for (let i = 0; i < gridVertCount; i++) {
    const nx = topNormals.getX(i);
    const ny = topNormals.getY(i);
    const nz = topNormals.getZ(i);
    // Taper thickness slightly toward thin delicate outer rim so edges read sleek & fleshy
    const u = topUvs[i * 2];
    const v = topUvs[i * 2 + 1];
    const edgeFade = 0.35 + 0.65 * Math.sin(u * Math.PI) * Math.sin(clamp(v * 0.95 + 0.05, 0, 1) * Math.PI);
    const off = thickness * edgeFade;

    const di = baseOff + i;
    allPos[di * 3] = topPos[i * 3] - nx * off;
    allPos[di * 3 + 1] = topPos[i * 3 + 1] - ny * off;
    allPos[di * 3 + 2] = topPos[i * 3 + 2] - nz * off;

    allUvs[di * 2] = u;
    allUvs[di * 2 + 1] = v;

    allCols[di * 3] = topCols[i * 3] * 0.92;
    allCols[di * 3 + 1] = topCols[i * 3 + 1] * 0.88;
    allCols[di * 3 + 2] = topCols[i * 3 + 2] * 0.88;
  }

  const botIndices: number[] = [];
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = baseOff + iv * stride + iu;
      const b = a + 1;
      const c = baseOff + (iv + 1) * stride + iu;
      const d = c + 1;
      // Reversed winding for downward -Y underside normal: (b - a) × (c - a) = (+X) × (+Z) = -Y
      botIndices.push(a, b, c, b, d, c);
    }
  }

  tmpGeo.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(allUvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(allCols, 3));
  geo.setIndex([...topIndices, ...botIndices]);
  geo.clearGroups();
  geo.addGroup(0, topIndices.length, 0);
  geo.addGroup(topIndices.length, botIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the organic porous chalk-white mycelium root-web dome skirt covering the volcanic soil base.
 */
function createMyceliumDomeSkirtGeometry(
  innerR: number,
  outerR: number,
  peakH: number,
  radSegs = 28,
  ringSegs = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= ringSegs; ir++) {
    const f = ir / ringSegs;
    const r = lerp(innerR, outerR, f);
    // Dome arches high around the stem base and flares organically flat onto volcanic soil
    const baseH = peakH * Math.pow(1 - f, 1.75) + 0.015;
    for (let ia = 0; ia <= radSegs; ia++) {
      const a = (ia / radSegs) * Math.PI * 2;
      const lobe = 1.0 + 0.14 * Math.sin(a * 6 + f * 1.4) + 0.08 * Math.cos(a * 11 - f * 2.1);
      const rr = r * (0.86 + 0.14 * lobe);
      const bump = 0.045 * Math.sin(a * 7 + f * 3.0) * Math.sin(f * Math.PI);
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const y = Math.max(0.012, baseH + bump);
      positions.push(x, y, z);

      // Planar radial UV mapped cleanly onto 512×512 circular porous mycelium web texture
      const u = 0.5 + (x / (outerR * 1.15)) * 0.48;
      const v = 0.5 + (z / (outerR * 1.15)) * 0.48;
      uvs.push(clamp(u, 0, 1), clamp(v, 0, 1));
    }
  }

  const stride = radSegs + 1;
  for (let ir = 0; ir < ringSegs; ir++) {
    for (let ia = 0; ia < radSegs; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = (ir + 1) * stride + ia;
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

/**
 * Builds a realistic 3D logarithmic-spiral fiddlehead crozier shoot emerging upward out of the
 * mycelium web and curling tightly inward over ~2.15 revolutions (DETAIL B!).
 */
function buildFiddleheadCrozier(
  stalkHeight: number,
  spiralMaxR: number,
  tubeStartR: number,
  fiddleMat: THREE.Material,
  noduleMat: THREE.Material,
  castShadows: boolean,
  isWorldLod = false
): { group: THREE.Group; coilCenterLocal: THREE.Vector3 } {
  const group = new THREE.Group();
  const pts: THREE.Vector3[] = [];

  // 1) Rising curved stem emerging from root web (local +Z = outward from plant center, +Y = up)
  const stemSteps = 10;
  const coilCenterY = stalkHeight;
  const coilCenterZ = spiralMaxR * 0.92;
  for (let i = 0; i <= stemSteps; i++) {
    const u = i / stemSteps;
    const z = Math.sin(u * Math.PI * 0.62) * (coilCenterZ - spiralMaxR * 0.16);
    const y = lerp(-0.04, coilCenterY - spiralMaxR * 0.12, u);
    pts.push(new THREE.Vector3(0, y, z));
  }

  // 2) Smooth 2.15-turn logarithmic inward spiral in the local Y-Z plane (coiling back toward the center!)
  const coilSteps = 30;
  const totalTheta = Math.PI * 2 * 2.15;
  const startAngle = -Math.PI * 0.55;
  for (let i = 1; i <= coilSteps; i++) {
    const u = i / coilSteps;
    const theta = startAngle + u * totalTheta;
    const r = spiralMaxR * Math.pow(1 - u * 0.84, 1.18);
    // Slight helical lateral offset so the inner coil tip sits cleanly in 3D relief without self-clipping
    const xHelix = Math.sin(u * Math.PI * 2.5) * 0.014 * u;
    const y = coilCenterY + Math.sin(theta) * r;
    const z = coilCenterZ + Math.cos(theta) * r;
    pts.push(new THREE.Vector3(xHelix, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(pts);
  const tubeGeo = createTaperedOrganicTubeGeometry(
    curve,
    tubeStartR,
    tubeStartR * 0.22,
    isWorldLod ? 22 : 46,
    isWorldLod ? 6 : 9,
    '#851226',
    '#ef465e',
    0.06,
    3
  );
  const tubeMesh = new THREE.Mesh(tubeGeo, fiddleMat);
  tubeMesh.castShadow = castShadows;
  tubeMesh.receiveShadow = true;
  group.add(tubeMesh);

  // 3) Subtle flush-fused glossy crimson embryonic ridge bumps hugging the outer spiral spine (DETAIL B!)
  const noduleCount = isWorldLod ? 10 : 22;
  const noduleGeo = new THREE.SphereGeometry(1.0, isWorldLod ? 5 : 7, isWorldLod ? 4 : 6);
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3(0, coilCenterY, coilCenterZ);
  const tmpOut = new THREE.Vector3();
  for (let n = 0; n < noduleCount; n++) {
    const uCurve = lerp(0.32, 0.94, n / (noduleCount - 1));
    curve.getPoint(uCurve, tmpPt);
    curve.getTangent(uCurve, tmpTan).normalize();
    tmpOut.subVectors(tmpPt, tmpCenter);
    tmpOut.x = 0;
    if (tmpOut.lengthSq() > 1e-6) tmpOut.normalize();
    else tmpOut.set(0, 1, 0);

    const localR = lerp(tubeStartR * 0.66, tubeStartR * 0.25, n / (noduleCount - 1));
    const nod = new THREE.Mesh(noduleGeo, noduleMat);
    nod.position.copy(tmpPt).addScaledVector(tmpOut, localR * 0.28);
    nod.scale.set(localR * 0.92, localR * 0.42, localR * 0.42);
    nod.castShadow = castShadows;
    group.add(nod);
  }

  return { group, coilCenterLocal: new THREE.Vector3(0, coilCenterY, coilCenterZ * 0.85) };
}

// =========================================================================
// 3. MAIN SEGMENTED BIO-15 CRIMSON MYCELIUM FAN-FERN BUILDER
// =========================================================================

export function createFungalFanFernMesh(opts: CreateFungalFanFernOptions = {}): FungalFanFernRig {
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;
  const isWorldLod = opts.lod === 'world';

  const upperTex = getFanFrondUpperTexture();
  const underTex = getFanFrondUndersideTexture();
  const fiddleTex = getFiddleheadTexture();
  const webTex = getMyceliumWebTexture();

  const frondUpperMat = new THREE.MeshStandardMaterial({
    map: upperTex,
    color: upperTex ? '#ffffff' : '#cf2e4c',
    vertexColors: true,
    emissive: new THREE.Color('#5a0c1e'),
    emissiveIntensity: 0.22,
    roughness: 0.36,
    metalness: 0.04,
    alphaTest: 0.48,
    side: THREE.FrontSide,
  });

  const frondUnderMat = new THREE.MeshStandardMaterial({
    map: underTex,
    color: underTex ? '#ffffff' : '#961a32',
    vertexColors: true,
    emissive: new THREE.Color('#4a0a18'),
    emissiveIntensity: 0.26,
    roughness: 0.44,
    metalness: 0.03,
    alphaTest: 0.48,
    side: THREE.FrontSide,
  });

  const stemMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.06,
  });

  const myceliumWebMat = new THREE.MeshStandardMaterial({
    map: webTex,
    color: '#f0ece6',
    emissive: new THREE.Color('#302c32'),
    emissiveIntensity: 0.14,
    roughness: 0.74,
    metalness: 0.02,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
  });

  const myceliumStrandMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.02,
  });

  const soilCoreMat = new THREE.MeshStandardMaterial({
    color: '#252024',
    roughness: 0.94,
    metalness: 0.02,
  });

  const fiddleMat = new THREE.MeshStandardMaterial({
    map: fiddleTex,
    color: fiddleTex ? '#ffffff' : '#d6263e',
    vertexColors: true,
    emissive: new THREE.Color('#6e0d1e'),
    emissiveIntensity: 0.24,
    roughness: 0.2,
    metalness: 0.06,
  });

  const fiddleNoduleMat = new THREE.MeshStandardMaterial({
    color: '#c91f36',
    emissive: new THREE.Color('#6e0d1e'),
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.06,
  });

  const root = new THREE.Group();
  root.name = 'fungal_fan_fern_root';

  // -----------------------------------------------------------------------
  // A. MOUNDED POROUS CHALK-WHITE MYCELIUM ROOT WEB & DARK VOLCANIC SOIL
  // -----------------------------------------------------------------------
  const rootWebGroup = new THREE.Group();
  rootWebGroup.name = 'mycelium_root_web';
  root.add(rootWebGroup);

  const rand = createSeededRand(15015);

  if (opts.includeGroundPatch) {
    // Dark volcanic ash/soil studio diorama pad with rough pebbles (Panels 01 & 02!)
    const padPts = [
      new THREE.Vector2(1.95, -0.05),
      new THREE.Vector2(1.88, 0.01),
      new THREE.Vector2(1.42, 0.045),
      new THREE.Vector2(0.82, 0.075),
      new THREE.Vector2(0.0, 0.085),
    ];
    const pad = new THREE.Mesh(new THREE.LatheGeometry(padPts, 28), soilCoreMat);
    pad.receiveShadow = true;
    rootWebGroup.add(pad);

    const rockGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#1b181d', roughness: 0.88, metalness: 0.06 });
    for (let r = 0; r < 10; r++) {
      const ra = (r / 10) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const rd = 1.18 + rand() * 0.56;
      const rk = new THREE.Mesh(rockGeo, rockMat);
      rk.position.set(Math.cos(ra) * rd, 0.03, Math.sin(ra) * rd);
      rk.scale.set(0.8 + rand() * 0.9, 0.45 + rand() * 0.45, 0.7 + rand() * 0.8);
      rk.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      rk.castShadow = castShadows;
      rk.receiveShadow = true;
      rootWebGroup.add(rk);
    }
  }

  // Dark volcanic earth mound core nested beneath the white porous lattice so voids show deep shadow
  const coreMoundPts = [
    new THREE.Vector2(0.76, -0.02),
    new THREE.Vector2(0.72, 0.08),
    new THREE.Vector2(0.56, 0.24),
    new THREE.Vector2(0.36, 0.36),
    new THREE.Vector2(0.0, 0.4),
  ];
  const coreMound = new THREE.Mesh(new THREE.LatheGeometry(coreMoundPts, 18), soilCoreMat);
  coreMound.receiveShadow = true;
  rootWebGroup.add(coreMound);

  // Sculpted porous chalk-white mycelium web skirt dome
  const domeSkirt = new THREE.Mesh(
    createMyceliumDomeSkirtGeometry(0.18, 1.24, 0.52, isWorldLod ? 16 : 28, isWorldLod ? 6 : 12),
    myceliumWebMat
  );
  domeSkirt.castShadow = castShadows;
  domeSkirt.receiveShadow = true;
  rootWebGroup.add(domeSkirt);

  // Sculpted 3D chalk-white webbed root tendrils radiating down from collar & sprawling onto soil
  const strandCurves: THREE.CatmullRomCurve3[] = [];
  const rootStrandCount = isWorldLod ? 12 : FUNGAL_FAN_FERN_CONSTANTS.ROOT_STRAND_COUNT;
  for (let i = 0; i < rootStrandCount; i++) {
    const az = (i / rootStrandCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const isMajor = i % 2 === 0;
    const r0 = 0.22 + rand() * 0.12;
    const h0 = isMajor ? 0.5 + rand() * 0.14 : 0.36 + rand() * 0.12;
    const rMid = isMajor ? 0.78 + rand() * 0.14 : 0.66 + rand() * 0.14;
    const rEnd = isMajor ? 1.32 + rand() * 0.22 : 1.08 + rand() * 0.2;
    const twist = (rand() - 0.5) * 0.28;

    const p0 = new THREE.Vector3(Math.sin(az) * r0, h0, Math.cos(az) * r0);
    const p1 = new THREE.Vector3(
      Math.sin(az + twist * 0.4) * (rMid * 0.78),
      h0 * 0.56,
      Math.cos(az + twist * 0.4) * (rMid * 0.78)
    );
    const p2 = new THREE.Vector3(
      Math.sin(az + twist * 0.8) * rMid,
      0.11 + rand() * 0.05,
      Math.cos(az + twist * 0.8) * rMid
    );
    const p3 = new THREE.Vector3(
      Math.sin(az + twist * 1.15) * rEnd,
      -0.015,
      Math.cos(az + twist * 1.15) * rEnd
    );

    const c = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    strandCurves.push(c);
    const strandGeo = createTaperedOrganicTubeGeometry(
      c,
      isMajor ? 0.058 : 0.04,
      0.011,
      isWorldLod ? 8 : 14,
      isWorldLod ? 5 : 6,
      '#efebe4',
      '#a8a29b',
      0.06,
      3
    );
    const strandMesh = new THREE.Mesh(strandGeo, myceliumStrandMat);
    strandMesh.castShadow = castShadows;
    strandMesh.receiveShadow = true;
    rootWebGroup.add(strandMesh);
  }

  // 16 3D cross-anastomosing chalk-white mycelium web bridges linking neighboring root strands (DETAIL B!)
  for (let i = 0; i < strandCurves.length; i++) {
    const cA = strandCurves[i];
    const cB = strandCurves[(i + 1) % strandCurves.length];
    const uA = 0.28 + (i % 3) * 0.18;
    const uB = 0.34 + ((i + 1) % 3) * 0.16;
    const ptA = cA.getPoint(uA);
    const ptB = cB.getPoint(uB);
    const mid = ptA.clone().lerp(ptB, 0.5);
    mid.y += 0.035;
    const bridgeGeo = createTaperedOrganicTubeGeometry(
      new THREE.CatmullRomCurve3([ptA, mid, ptB]),
      0.026,
      0.022,
      7,
      5,
      '#e9e5de',
      '#dad5cd',
      0.04,
      3
    );
    const bridgeMesh = new THREE.Mesh(bridgeGeo, myceliumStrandMat);
    bridgeMesh.castShadow = castShadows;
    rootWebGroup.add(bridgeMesh);
  }

  // -----------------------------------------------------------------------
  // B. 10 ARCHING DARK PLUM STEMS + MASSIVE 3D PLEATED PERFORATED FAN-FRONDS
  // -----------------------------------------------------------------------
  const canopyGroup = new THREE.Group();
  canopyGroup.name = 'fan_fern_canopy';
  root.add(canopyGroup);

  interface FrondSpec {
    tier: 'upper' | 'lower';
    az: number;
    stemStartR: number;
    stemTipR: number;
    stemTipY: number;
    stemR0: number;
    stemR1: number;
    frondLen: number;
    frondWidth: number;
    pitchRad: number;
    rollRad: number;
    archLift: number;
    archDrop: number;
    cupDepth: number;
  }

  const frondSpecs: FrondSpec[] = [];

  // 5 Upper Crown Fronds (arching high into a ~3.15–3.25m vaulted fountain crown, then cascading gracefully outward!)
  // Frond #0 faces front-right (az = 0.28 rad) so DETAIL A frames cleanly onto its sunlit pleated face!
  const upperAzs = [0.28, 1.54, 2.78, -2.22, -0.96];
  for (let i = 0; i < FUNGAL_FAN_FERN_CONSTANTS.UPPER_FROND_COUNT; i++) {
    const varSign = i % 2 === 0 ? 1 : -1;
    frondSpecs.push({
      tier: 'upper',
      az: upperAzs[i],
      stemStartR: 0.14 + (i % 3) * 0.025,
      stemTipR: 0.44 + (i % 3) * 0.04,
      stemTipY: 1.88 + (i % 3) * 0.08,
      stemR0: 0.105,
      stemR1: 0.052,
      frondLen: 1.66 + (i % 2) * 0.1,
      frondWidth: 1.32 + (i % 3) * 0.06,
      pitchRad: -0.34 - (i % 3) * 0.04, // Vaults up into a tall fountain arch & cascades gracefully downward at tip!
      rollRad: varSign * 0.05,
      archLift: 0.64,
      archDrop: 0.94,
      cupDepth: 0.14,
    });
  }

  // 5 Lower/Mid Outer Sightline-Breaking Fronds (interleaved cleanly between upper fronds -> ~4.4m total span!)
  const lowerAzs = [0.91, 2.16, -2.84, -1.59, -0.34];
  for (let i = 0; i < FUNGAL_FAN_FERN_CONSTANTS.LOWER_FROND_COUNT; i++) {
    const varSign = i % 2 === 0 ? -1 : 1;
    frondSpecs.push({
      tier: 'lower',
      az: lowerAzs[i],
      stemStartR: 0.23 + (i % 3) * 0.02,
      stemTipR: 0.6 + (i % 3) * 0.04,
      stemTipY: 1.3 + (i % 3) * 0.07,
      stemR0: 0.095,
      stemR1: 0.048,
      frondLen: 1.54 + (i % 2) * 0.08,
      frondWidth: 1.2 + (i % 3) * 0.05,
      pitchRad: -0.06 - (i % 3) * 0.03, // Sweeps wide and droops gently over human eye level (1.2m–2.1m)!
      rollRad: varSign * 0.06,
      archLift: 0.46,
      archDrop: 0.88,
      cupDepth: 0.11,
    });
  }

  const fronds: FungalFanFernFrondRig[] = [];
  const frondMaterials = [frondUpperMat, frondUnderMat];

  for (let i = 0; i < frondSpecs.length; i++) {
    const fs = frondSpecs[i];
    const basePivot = new THREE.Group();
    basePivot.name = `frond_${i}_${fs.tier}_base`;
    basePivot.rotation.y = fs.az;
    canopyGroup.add(basePivot);

    const swayPivot = new THREE.Group();
    swayPivot.name = `frond_${i}_${fs.tier}_sway`;
    basePivot.add(swayPivot);

    // 1) Muscular arching dark plum-charcoal stem curving outward in local +Z / +Y plane
    const sP0 = new THREE.Vector3(0, 0.08, fs.stemStartR);
    const sP1 = new THREE.Vector3(0, fs.stemTipY * 0.42, lerp(fs.stemStartR, fs.stemTipR, 0.24));
    const sP2 = new THREE.Vector3(0, fs.stemTipY * 0.78, lerp(fs.stemStartR, fs.stemTipR, 0.62));
    const sP3 = new THREE.Vector3(0, fs.stemTipY, fs.stemTipR);
    const stemCurve = new THREE.CatmullRomCurve3([sP0, sP1, sP2, sP3]);
    const stemGeo = createTaperedOrganicTubeGeometry(
      stemCurve,
      fs.stemR0,
      fs.stemR1,
      isWorldLod ? 10 : 18,
      isWorldLod ? 6 : 8,
      '#4f3640',
      '#6d182b',
      0.09,
      5
    );
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.castShadow = castShadows;
    stemMesh.receiveShadow = true;
    swayPivot.add(stemMesh);

    // 2) Mounted sculpted 3D pleated & perforated crimson fan-frond + underside midrib keel
    const bladeHolder = new THREE.Group();
    bladeHolder.name = `frond_${i}_blade`;
    bladeHolder.position.copy(sP3);
    bladeHolder.rotation.set(fs.pitchRad, 0, fs.rollRad);
    swayPivot.add(bladeHolder);

    const frondGeo = createPleatedFanFrondGeometry(
      fs.frondLen,
      fs.frondWidth,
      fs.archLift,
      fs.archDrop,
      fs.cupDepth,
      0.044,
      isWorldLod ? 16 : 28,
      isWorldLod ? 12 : 22
    );
    const frondMesh = new THREE.Mesh(frondGeo, frondMaterials);
    frondMesh.castShadow = castShadows;
    frondMesh.receiveShadow = true;
    bladeHolder.add(frondMesh);

    // Tapered 3D underside structural midrib keel continuing smoothly from the arching stem!
    const keelPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const kv = (k / 8) * 0.9;
      const kp = evalFrondCenterline(kv, fs.frondLen, fs.archLift, fs.archDrop, fs.cupDepth);
      kp.y -= lerp(0.036, 0.012, kv);
      keelPts.push(kp);
    }
    const keelGeo = createTaperedOrganicTubeGeometry(
      new THREE.CatmullRomCurve3(keelPts),
      fs.stemR1 * 0.94,
      0.01,
      isWorldLod ? 8 : 14,
      isWorldLod ? 5 : 6,
      '#6e182c',
      '#b82844',
      0.04,
      3
    );
    const keelMesh = new THREE.Mesh(keelGeo, stemMat);
    keelMesh.castShadow = castShadows;
    bladeHolder.add(keelMesh);

    const frondTipAnchor = new THREE.Object3D();
    frondTipAnchor.name = `frond_${i}_tip`;
    frondTipAnchor.position.copy(
      evalFrondCenterline(0.95, fs.frondLen, fs.archLift, fs.archDrop, fs.cupDepth)
    );
    bladeHolder.add(frondTipAnchor);

    const heroFocusAnchor = new THREE.Object3D();
    heroFocusAnchor.name = `frond_${i}_focus`;
    heroFocusAnchor.position.copy(
      evalFrondCenterline(0.56, fs.frondLen, fs.archLift, fs.archDrop, fs.cupDepth)
    );
    heroFocusAnchor.position.y += 0.04;
    bladeHolder.add(heroFocusAnchor);

    fronds.push({
      index: i,
      tier: fs.tier,
      azimuth: fs.az,
      basePivot,
      swayPivot,
      frondTipAnchor,
      heroFocusAnchor,
    });
  }

  // -----------------------------------------------------------------------
  // C. 6 GLOSSY WET-CRIMSON FIDDLEHEAD SPIRAL CROZIER SHOOTS (DETAIL B!)
  // -----------------------------------------------------------------------
  // Fiddlehead #0 sits prominently in front-right (az = 0.56 rad) cleanly framed against the white mycelium web & stems!
  const fiddleSpecs: Array<{
    az: number;
    r: number;
    stalkH: number;
    coilR: number;
    tubeR: number;
    yawTwist: number;
  }> = [
    { az: 0.56, r: 0.52, stalkH: 0.94, coilR: 0.23, tubeR: 0.068, yawTwist: 0.0 }, // #0 Hero Front-Right (DETAIL B!)
    { az: -0.78, r: 0.46, stalkH: 0.88, coilR: 0.19, tubeR: 0.062, yawTwist: -0.35 },
    { az: 1.82, r: 0.48, stalkH: 0.92, coilR: 0.2, tubeR: 0.064, yawTwist: 0.25 },
    { az: 2.74, r: 0.45, stalkH: 0.84, coilR: 0.18, tubeR: 0.06, yawTwist: -0.3 },
    { az: -2.05, r: 0.47, stalkH: 0.94, coilR: 0.195, tubeR: 0.064, yawTwist: 0.28 },
    { az: -0.1, r: 0.42, stalkH: 1.08, coilR: 0.185, tubeR: 0.06, yawTwist: 0.15 },
  ];

  const fiddleheads: FungalFanFernFiddleheadRig[] = [];
  for (let i = 0; i < fiddleSpecs.length; i++) {
    const fs = fiddleSpecs[i];
    const basePivot = new THREE.Group();
    basePivot.name = `fiddlehead_${i}_pivot`;
    basePivot.position.set(Math.sin(fs.az) * fs.r, 0.12, Math.cos(fs.az) * fs.r);
    basePivot.rotation.y = fs.az + fs.yawTwist;
    canopyGroup.add(basePivot);

    const built = buildFiddleheadCrozier(
      fs.stalkH,
      fs.coilR,
      fs.tubeR,
      fiddleMat,
      fiddleNoduleMat,
      castShadows,
      isWorldLod
    );
    basePivot.add(built.group);

    const coilCenterAnchor = new THREE.Object3D();
    coilCenterAnchor.name = `fiddlehead_${i}_coil_anchor`;
    coilCenterAnchor.position.copy(built.coilCenterLocal);
    basePivot.add(coilCenterAnchor);

    fiddleheads.push({
      index: i,
      azimuth: fs.az,
      basePivot,
      coilCenterAnchor,
    });
  }

  if (opts.includeScaleRunner) {
    // 1.8m solid matte-black Marathon Runner scale silhouette standing to the left (matching PANEL 01!)
    const runner = createRunnerScaleSilhouette();
    runner.position.set(-2.78, 0.0, 0.15);
    root.add(runner);
  }

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  return {
    root,
    rootWebGroup,
    canopyGroup,
    fronds,
    fiddleheads,
  };
}

// =========================================================================
// 4. STUDIO 6-PANEL TURNAROUND SCENE BUILDER (?modelInspect=prop:fungal_fan_fern)
// =========================================================================

export function createFungalFanFernStudioScenes(): FungalFanFernStudioScenes {
  const heroScaleRig = createFungalFanFernMesh({
    includeGroundPatch: true,
    includeScaleRunner: true,
    castShadows: true,
  });

  const cleanOrthoRig = createFungalFanFernMesh({
    includeGroundPatch: false,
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
