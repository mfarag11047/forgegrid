import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Toxic Spore-Chimney ("BIO-09" // "Miasma Fungal Spire") — High-Detail Segmented Organic 3D Xenobotany Asset
 *
 * Designed directly from `.agents/style-references/concept_toxic_spire.jpg` as a 100% biological,
 * non-mechanical alien fungal-coral chimney organism in Bungie's Marathon (2025) painterly-graphic aesthetic:
 *  - Sprawling gnarled mangrove-like pale bone-ivory -> bruised plum-charcoal buttress roots (~3.3m span)
 *    with 7 clustered baby puffball mushrooms nestled in the root forks
 *  - Sculpted S-curve fluted organic fungal chimney stalk (~5.6m total height) with fibrous sinew ridges
 *  - 8 independently articulated translucent Acid-Lime (#b8e617) veined spore-sacs cradled by fleshy bark veins
 *  - Articulated crown head (`headPivot`) with 5 independently hinged sculpted 3D fleshy coral-ivory anemone petals,
 *    24 glowing Acid-Lime radial fungal throat gills, and 15 independently pivoted coral-tipped spore cilia
 *
 * Every moving biological part (`headPivot`, 5 `crownPetals`, 15 `cilia`, 8 `sporeSacs`) is cleanly segmented
 * onto independent pivots ready for gentle breathing sway, blooming eruption, and gas-sac pulsation animations.
 */

export const TOXIC_SPIRE_CONSTANTS = {
  HEIGHT_DORMANT_M: 5.55,
  HEIGHT_ACTIVE_M: 5.65,
  ROOT_SPAN_M: 3.35,
  CROWN_PETAL_COUNT: 5,
  CILIA_COUNT: 15,
  GILL_COUNT: 24,
  SPORE_SAC_COUNT: 8,
  PUFFBALL_COUNT: 7,
  ROOT_COUNT: 14,
} as const;

export type ToxicSpireBiomeVariant = 'marsh' | 'basalt' | 'desert' | 'crater';
export type ToxicSpirePosePreset = 'dormant' | 'active';

export interface ToxicSpirePetalRig {
  index: number;
  azimuth: number;
  basePivot: THREE.Group;
  hingePivot: THREE.Group;
  tipAnchor: THREE.Object3D;
}

export interface ToxicSpireCiliaRig {
  index: number;
  azimuth: number;
  baseLean: number;
  pivot: THREE.Group;
}

export interface ToxicSpireSporeSacRig {
  index: number;
  azimuth: number;
  heightY: number;
  baseRadius: number;
  pivot: THREE.Group;
  sacGroup: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  membraneMat: THREE.MeshStandardMaterial;
}

export interface ToxicSpireGasPuffRig {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  basePos: THREE.Vector3;
  baseScale: number;
  baseOpacity: number;
  phase: number;
  speed: number;
  driftAngle: number;
  riseH: number;
}

export interface ToxicSpireSideMistRig {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  sacIndex: number;
  basePos: THREE.Vector3;
  baseScale: number;
  baseOpacity: number;
  phase: number;
  outDir: THREE.Vector3;
}

export interface ToxicSpireSporeMoteRig {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  orbitR: number;
  riseH: number;
}

export interface ToxicSpireRig {
  root: THREE.Group;
  rootSystemGroup: THREE.Group;
  trunkGroup: THREE.Group;
  headPivot: THREE.Group;
  headBasePos: THREE.Vector3;
  throatGroup: THREE.Group;
  throatGlowMat: THREE.MeshStandardMaterial;
  crownPetals: ToxicSpirePetalRig[];
  cilia: ToxicSpireCiliaRig[];
  sporeSacs: ToxicSpireSporeSacRig[];
  gasPlumeGroup: THREE.Group;
  gasPuffs: ToxicSpireGasPuffRig[];
  sideMistPuffs: ToxicSpireSideMistRig[];
  sporeMotes: ToxicSpireSporeMoteRig[];
}

export interface ToxicSpirePoseOverrides {
  /** 0 = tightly cupped dormant anemone bud, 1 = wide-open 5-lobed erupting crown */
  bloom01?: number;
  /** Optional per-petal bloom overrides (0..1.15) for organic staggered unfurling & breathing */
  perPetalBloom?: Array<number | undefined>;
  headPitch?: number;
  headRoll?: number;
  headYaw?: number;
  /** 0 = relaxed dormant sacs, 1 = tightly swollen active sacs */
  sacInflate01?: number;
  /** Optional per-sac inflation overrides (0..1.4) for staggered rhythmic gas pulsing */
  perSacInflate?: Array<number | undefined>;
  /** 0 = tucked vertical cilia inside dormant bud, 1 = fanned curling cilia */
  ciliaSpread01?: number;
  /** Optional per-cilia outward lean overrides (radians on rotation.x) */
  perCiliaLean?: Array<number | undefined>;
  /** Optional per-cilia tangential updraft sway overrides (radians on rotation.z) */
  perCiliaSway?: Array<number | undefined>;
  /** Subtle radial trunk breathing expansion (default 1.0) */
  trunkBreathXZ?: number;
  /** Subtle axial trunk breathing heave (default 1.0; keeps headPivot seam locked) */
  trunkBreathY?: number;
  /** Subtle breathing pulse on inner glowing gill throat (default 1.0) */
  throatPulseScale?: number;
  /** Emissive intensity multiplier on Acid-Lime throat gills and spore sacs */
  glowIntensity?: number;
  /** Optional continuous gas vent intensity [0..1] */
  gasIntensity01?: number;
  /** Show layered studio chartreuse gas plumes & floating spores */
  showGasPlume?: boolean;
}

export interface CreateToxicSpireOptions {
  pose?: ToxicSpirePosePreset;
  variant?: ToxicSpireBiomeVariant;
  scale?: number;
  includeGroundPatch?: boolean;
  includeScaleRunner?: boolean;
  showGasPlume?: boolean;
  castShadows?: boolean;
}

interface ToxicSpirePalette {
  barkLight: string;
  barkMid: string;
  barkCrevice: string;
  rootTip: string;
  petalIvory: string;
  petalCoral: string;
  petalTip: string;
  mossPatch: string;
}

const TOXIC_SPIRE_PALETTES: Record<ToxicSpireBiomeVariant, ToxicSpirePalette> = {
  // Default Blighted Marsh / Concept Sheet (`concept_toxic_spire.jpg`)
  marsh: {
    barkLight: '#e0d9c3',
    barkMid: '#c4bba2',
    barkCrevice: '#3e3035',
    rootTip: '#2a2029',
    petalIvory: '#e3dcc7',
    petalCoral: '#e4724a',
    petalTip: '#cf4d2a',
    mossPatch: '#4c5935',
  },
  // Obsidian Basalt Ridge variant (cool volcanic ash-bone & charcoal roots)
  basalt: {
    barkLight: '#cfd2d6',
    barkMid: '#9ea5ad',
    barkCrevice: '#2b313b',
    rootTip: '#1c2028',
    petalIvory: '#d6d9dd',
    petalCoral: '#e0673d',
    petalTip: '#c44222',
    mossPatch: '#3f4742',
  },
  // Desert Ochre variant (sun-baked sandstone ivory & umber roots)
  desert: {
    barkLight: '#e3cca8',
    barkMid: '#c4a277',
    barkCrevice: '#4a3222',
    rootTip: '#322016',
    petalIvory: '#e8d5b6',
    petalCoral: '#e86835',
    petalTip: '#c9461e',
    mossPatch: '#8c6b43',
  },
  // Blue Crater / Lagoon Coral variant (bleached pearl-slate & deep indigo-plum roots)
  crater: {
    barkLight: '#d8dde2',
    barkMid: '#aeb9c4',
    barkCrevice: '#303a4f',
    rootTip: '#1f2638',
    petalIvory: '#dde3e8',
    petalCoral: '#e26a58',
    petalTip: '#c9433d',
    mossPatch: '#3d5066',
  },
};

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
// 1. CACHED PROCEDURAL ORGANIC XENOBOTANY TEXTURES (NODE & BROWSER SAFE)
// =========================================================================

const barkTexCache = new Map<ToxicSpireBiomeVariant, THREE.CanvasTexture | null>();
const petalTexCache = new Map<ToxicSpireBiomeVariant, THREE.CanvasTexture | null>();
let cachedSporeSacTex: THREE.CanvasTexture | null | undefined;
let cachedGasCloudTex: THREE.CanvasTexture | null | undefined;

function getBarkSinewTexture(variant: ToxicSpireBiomeVariant): THREE.CanvasTexture | null {
  if (barkTexCache.has(variant)) return barkTexCache.get(variant) ?? null;
  if (typeof document === 'undefined') {
    barkTexCache.set(variant, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    barkTexCache.set(variant, null);
    return null;
  }

  const pal = TOXIC_SPIRE_PALETTES[variant];
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, pal.barkLight);
  grad.addColorStop(0.55, pal.barkMid);
  grad.addColorStop(0.84, pal.barkCrevice);
  grad.addColorStop(1.0, pal.rootTip);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Longitudinal fibrous fungal sinew ridges & dark crevice furrows
  const rand = createSeededRand(9012);
  for (let i = 0; i < 44; i++) {
    const xBase = (i / 44) * 512;
    const isCrevice = i % 3 === 0;
    ctx.strokeStyle = isCrevice ? 'rgba(42, 28, 34, 0.36)' : 'rgba(255, 250, 236, 0.24)';
    ctx.lineWidth = isCrevice ? 5 + rand() * 5 : 4 + rand() * 4;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 32) {
      const wobble = Math.sin(y * 0.018 + i * 0.7) * 9 + Math.cos(y * 0.041 + i) * 4;
      const x = xBase + wobble;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Subtle organic lenticel breathing pores along the fungal bark (Panel 04 Right!)
  for (let i = 0; i < 65; i++) {
    const px = rand() * 512;
    const py = 40 + rand() * 420;
    const rx = 2.5 + rand() * 4.5;
    const ry = 4.5 + rand() * 8.5;
    ctx.fillStyle = 'rgba(44, 30, 34, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  barkTexCache.set(variant, tex);
  return tex;
}

function getCrownPetalTexture(variant: ToxicSpireBiomeVariant): THREE.CanvasTexture | null {
  if (petalTexCache.has(variant)) return petalTexCache.get(variant) ?? null;
  if (typeof document === 'undefined') {
    petalTexCache.set(variant, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    petalTexCache.set(variant, null);
    return null;
  }

  const pal = TOXIC_SPIRE_PALETTES[variant];

  // LEFT HALF (x in [0..255], u in [0..0.5]): Outer convex fleshy dorsal shell (predominantly pale bone-ivory, coral blush only near tip/rims!)
  const outerGrad = ctx.createLinearGradient(0, 512, 0, 0);
  outerGrad.addColorStop(0.0, pal.barkMid);
  outerGrad.addColorStop(0.24, pal.petalIvory);
  outerGrad.addColorStop(0.76, pal.petalIvory);
  outerGrad.addColorStop(0.92, pal.petalCoral);
  outerGrad.addColorStop(1.0, pal.petalTip);
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical organic sinew ribs & dark cleft shadows along outer dorsal shell
  for (let i = 0; i <= 8; i++) {
    const x = 16 + (i / 8) * 224;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(66, 48, 44, 0.24)' : 'rgba(255, 250, 238, 0.22)';
    ctx.lineWidth = i % 2 === 0 ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.quadraticCurveTo(128 + (x - 128) * 1.08, 256, 128 + (x - 128) * 0.42, 16);
    ctx.stroke();
  }

  // Warm coral blush hugging outer side edges of dorsal shell so dormant bud clefts show subtle coral warmth
  for (const edgeX of [0, 256]) {
    const eGrad = ctx.createLinearGradient(edgeX, 0, edgeX === 0 ? 48 : 208, 0);
    eGrad.addColorStop(0.0, 'rgba(220, 96, 56, 0.56)');
    eGrad.addColorStop(1.0, 'rgba(220, 96, 56, 0)');
    ctx.fillStyle = eGrad;
    ctx.fillRect(edgeX === 0 ? 0 : 208, 0, 48, 512);
  }

  // RIGHT HALF (x in [256..512], u in [0.5..1.0]): Inner concave anemone face (luminous Acid-Lime throat base -> ivory -> vivid coral margins/tip!)
  const innerGrad = ctx.createLinearGradient(0, 512, 0, 0);
  innerGrad.addColorStop(0.0, '#b9ec28');
  innerGrad.addColorStop(0.22, pal.petalIvory);
  innerGrad.addColorStop(0.60, pal.petalIvory);
  innerGrad.addColorStop(0.82, pal.petalCoral);
  innerGrad.addColorStop(1.0, pal.petalTip);
  ctx.fillStyle = innerGrad;
  ctx.fillRect(256, 0, 256, 512);

  for (const edgeX of [256, 512]) {
    const rimGrad = ctx.createLinearGradient(edgeX, 0, edgeX === 256 ? 320 : 448, 0);
    rimGrad.addColorStop(0.0, 'rgba(224, 96, 54, 0.78)');
    rimGrad.addColorStop(0.55, 'rgba(224, 96, 54, 0.25)');
    rimGrad.addColorStop(1.0, 'rgba(224, 96, 54, 0)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(edgeX === 256 ? 256 : 448, 0, 64, 512);
  }

  // Delicate radiating botanical veins on inner face
  for (let i = -5; i <= 5; i++) {
    const sx = 384 + i * 16;
    const ex = 384 + i * 20;
    ctx.strokeStyle = Math.abs(i) <= 1 ? 'rgba(92, 62, 52, 0.34)' : 'rgba(130, 74, 56, 0.24)';
    ctx.lineWidth = Math.abs(i) <= 1 ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, 512);
    ctx.quadraticCurveTo(384 + i * 22, 260, ex, 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  petalTexCache.set(variant, tex);
  return tex;
}

function getSporeSacTexture(): THREE.CanvasTexture | null {
  if (cachedSporeSacTex !== undefined) return cachedSporeSacTex;
  if (typeof document === 'undefined') {
    cachedSporeSacTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedSporeSacTex = null;
    return null;
  }

  const grad = ctx.createRadialGradient(128, 118, 16, 128, 128, 134);
  grad.addColorStop(0.0, '#e8ff64');
  grad.addColorStop(0.42, '#c4f22c');
  grad.addColorStop(0.78, '#8ac416');
  grad.addColorStop(1.0, '#4c7512');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate organic branching capillary veins (Panel 04 Bottom-Right!)
  const rand = createSeededRand(4091);
  ctx.strokeStyle = 'rgba(42, 74, 14, 0.45)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x0 = 128 + Math.cos(a) * 116;
    const y0 = 128 + Math.sin(a) * 116;
    const xm = 128 + Math.cos(a + (rand() - 0.5) * 0.5) * 68;
    const ym = 128 + Math.sin(a + (rand() - 0.5) * 0.5) * 68;
    const x1 = 128 + Math.cos(a + (rand() - 0.5) * 0.8) * 34;
    const y1 = 128 + Math.sin(a + (rand() - 0.5) * 0.8) * 34;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(xm, ym, x1, y1);
    ctx.stroke();
  }

  // Luminous suspended spore droplets inside the jelly bladder
  for (let i = 0; i < 42; i++) {
    const px = 28 + rand() * 200;
    const py = 28 + rand() * 200;
    const r = 1.6 + rand() * 4.0;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 210, 0.65)' : 'rgba(220, 255, 95, 0.48)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSporeSacTex = tex;
  return tex;
}

function getGasCloudTexture(): THREE.CanvasTexture | null {
  if (cachedGasCloudTex !== undefined) return cachedGasCloudTex;
  if (typeof document === 'undefined') {
    cachedGasCloudTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedGasCloudTex = null;
    return null;
  }

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(228, 255, 112, 0.88)');
  grad.addColorStop(0.38, 'rgba(184, 230, 23, 0.52)');
  grad.addColorStop(0.72, 'rgba(128, 184, 28, 0.18)');
  grad.addColorStop(1.0, 'rgba(92, 140, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGasCloudTex = tex;
  return tex;
}

// =========================================================================
// 2. CUSTOM PROCEDURAL ORGANIC GEOMETRY BUILDERS
// =========================================================================

/**
 * Evaluates the iconic slight S-curve organic centerline of the Toxic Spore-Chimney trunk.
 */
function createTrunkSpineCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.12, 0.0),
    new THREE.Vector3(-0.22, 1.45, 0.08),
    new THREE.Vector3(0.18, 2.95, -0.06),
    new THREE.Vector3(0.04, 4.34, 0.02),
  ]);
}

/**
 * Evaluates the organic radius of the fluted fungal chimney at spine parameter `t` ∈ [0..1] and angle `theta`.
 */
function evalTrunkSurfaceRadius(t: number, theta: number): number {
  // Flared root skirt at base -> sleeker muscular waist -> gentle fleshy bowl flare at crown neck
  const baseFlare = 0.46 * Math.pow(1 - t, 2.8);
  const waist = 0.54 + 0.07 * Math.sin(t * Math.PI * 1.4 - 0.3) + 0.16 * Math.pow(t, 4.0);
  const baseR = waist + baseFlare;

  // 8 deep undulating spiral-longitudinal sinew flutes & secondary folds
  const twist = t * 1.05;
  const flute8 = Math.cos(8 * theta + twist) * (0.072 + 0.042 * (1 - t));
  const flute5 = Math.sin(5 * theta - twist * 0.65) * 0.032;
  const ringRipple = Math.sin(t * Math.PI * 7.0) * 0.015;
  return baseR + flute8 + flute5 + ringRipple;
}

/**
 * Builds the continuous sculpted fluted S-curve fungal chimney trunk with vertex AO shading in the deep furrows.
 */
function createFlutedOrganicTrunkGeometry(spine: THREE.CatmullRomCurve3): THREE.BufferGeometry {
  const heightSegs = 30;
  const radialSegs = 36;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tmpX = new THREE.Vector3();
  const tmpZ = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpPt = new THREE.Vector3();

  for (let iv = 0; iv <= heightSegs; iv++) {
    const t = iv / heightSegs;
    spine.getPoint(t, tmpPt);
    spine.getTangent(t, tmpTan).normalize();

    // Orthonormal local frame (tmpX right, tmpZ forward; tmpX × tmpTan = tmpZ)
    tmpX.set(1, 0, 0).addScaledVector(tmpTan, -tmpTan.x).normalize();
    tmpZ.crossVectors(tmpX, tmpTan).normalize();

    for (let iu = 0; iu <= radialSegs; iu++) {
      const u = iu / radialSegs;
      const theta = u * Math.PI * 2;
      const r = evalTrunkSurfaceRadius(t, theta);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const px = tmpPt.x + (tmpX.x * cosT + tmpZ.x * sinT) * r;
      const py = tmpPt.y + (tmpX.y * cosT + tmpZ.y * sinT) * r;
      const pz = tmpPt.z + (tmpX.z * cosT + tmpZ.z * sinT) * r;
      positions.push(px, py, pz);
      normals.push(cosT, 0, sinT);
      // v = 0 at root base (dark bruised-plum canvas bottom) -> v = 1 at upper neck (luminous pale bone-ivory canvas top!)
      uvs.push(u * 2.0, t);

      // Subtle per-vertex ambient occlusion darkening the deep flutes & damp lower base
      const fluteShade = 0.88 + 0.12 * Math.cos(8 * theta + t * 1.05);
      const baseDark = lerp(0.76, 1.0, clamp(t * 2.2, 0, 1));
      const shade = fluteShade * baseDark;
      colors.push(shade, shade * 0.985, shade * 0.96);
    }
  }

  const stride = radialSegs + 1;
  for (let iv = 0; iv < heightSegs; iv++) {
    for (let iu = 0; iu < radialSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      // Verified outward CCW winding: (c-a) x (b-a) = (+cos, 0, +sin)
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a custom monotonically tapered organic mangrove root tendril with smooth bone-ivory -> bruised-plum vertex shading.
 */
function createTaperedOrganicTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colorStartHex: string,
  colorEndHex: string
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
    const rad = lerp(rStart, rEnd, Math.pow(t, 0.82)) * (1 + 0.08 * Math.sin(t * Math.PI * 5));
    tmpCol.lerpColors(c0, c1, Math.pow(t, 1.15));

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Slight organic fluted cross-section on gnarled roots
      const rMod = rad * (1 + 0.1 * Math.cos(3 * phi + t * 2.4));
      const vx = pt.x + (N.x * cosP + B.x * sinP) * rMod;
      const vy = pt.y + (N.y * cosP + B.y * sinP) * rMod;
      const vz = pt.z + (N.z * cosP + B.z * sinP) * rMod;
      positions.push(vx, vy, vz);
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
 * Builds a thick, genuine 3D closed fleshy anemone crown petal extending along `+Y` (0 -> `length`):
 *  - Inner face (`-Z`, facing crown throat) is deeply cupped & painted with warm coral-salmon / Acid-Lime base.
 *  - Outer face (`+Z`, visible when dormant bud is closed) is convex ribbed fleshy bone-ivory blushing coral at the tip.
 *  - Curved smoothly inward at mid-body and gracefully recurved at the pointed tip (Panels 01–04!).
 */
function createSculptedCrownPetalGeometry(length = 1.5, maxWidth = 1.06): THREE.BufferGeometry {
  const lenSegs = 18;
  const ringSegs = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= lenSegs; iv++) {
    const v = iv / lenSegs; // 0 = fleshy base at hinge, 1 = pointed recurved apex
    // Plump broad tulip-lobe width peaking around v=0.42 before tapering cleanly to an anemone point
    const widthProfile =
      v < 0.44
        ? lerp(0.74, 1.0, Math.sin((v / 0.44) * Math.PI * 0.5))
        : Math.pow(Math.max(0.015, 1 - (v - 0.44) / 0.56), 0.72);
    const halfW = maxWidth * 0.5 * widthProfile;
    const halfThick = lerp(0.12, 0.024, Math.pow(v, 0.75)) * (v > 0.96 ? 0.35 : 1.0);

    // Lush C-cupped tulip belly: bulges OUTWARD (+Z) over lower/mid belly so dormant bud swells wider than the neck,
    // then curls smoothly INWARD (-Z) toward the apex with a subtly upturned coral tip!
    const spineY = v * length;
    const spineZ = 0.34 * Math.sin(v * Math.PI) - 0.5 * Math.pow(v, 2.15) + 0.08 * Math.pow(v, 5.0);
    // Deep organic cup concavity across petal width
    const cupDepth = Math.sin(v * Math.PI) * 0.18;

    for (let iu = 0; iu <= ringSegs; iu++) {
      const phi = (iu / ringSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi); // < 0 = inner face (-Z), >= 0 = outer dorsal shell (+Z)

      const x = halfW * cosP;
      const backRidge = sinP > 0 ? Math.pow(sinP, 2) * 0.045 * Math.sin(v * Math.PI) : 0;
      const z = spineZ + halfThick * sinP - cupDepth * (cosP * cosP - 0.5) + backRidge;

      positions.push(x, spineY, z);
      // Split UV cleanly between left half (outer pale bone-ivory dorsal shell) and right half (inner Acid-Lime -> coral face!)
      const localU = 0.5 + 0.5 * cosP;
      const uTex = sinP >= 0 ? 0.03 + localU * 0.44 : 0.53 + localU * 0.44;
      uvs.push(uTex, v);

      if (sinP < 0) {
        const troughShade = 0.93 + 0.07 * Math.abs(cosP);
        colors.push(troughShade, troughShade * 0.97, troughShade * 0.94);
      } else {
        const ribShade = lerp(0.88, 1.0, v) * (0.94 + 0.06 * sinP);
        colors.push(ribShade, ribShade * 0.98, ribShade * 0.95);
      }
    }
  }

  const stride = ringSegs + 1;
  for (let iv = 0; iv < lenSegs; iv++) {
    for (let iu = 0; iu < ringSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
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

// =========================================================================
// 3. MAIN SEGMENTED TOXIC SPORE-CHIMNEY BUILDER
// =========================================================================

export function createToxicSpireMesh(opts: CreateToxicSpireOptions = {}): ToxicSpireRig {
  const variant: ToxicSpireBiomeVariant = opts.variant ?? 'marsh';
  const castShadows = opts.castShadows ?? true;
  const scale = opts.scale ?? 1.0;
  const pal = TOXIC_SPIRE_PALETTES[variant];

  const barkTex = getBarkSinewTexture(variant);
  const petalTex = getCrownPetalTexture(variant);
  const sacTex = getSporeSacTexture();
  const gasTex = getGasCloudTexture();

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: barkTex ? '#ffffff' : pal.barkMid,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.02,
  });

  const rootMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.02,
  });

  const darkCreviceMat = new THREE.MeshStandardMaterial({
    color: pal.barkCrevice,
    roughness: 0.84,
    metalness: 0.02,
  });

  const petalMat = new THREE.MeshStandardMaterial({
    map: petalTex,
    color: petalTex ? '#ffffff' : pal.petalIvory,
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.02,
  });

  const puffballCapMat = new THREE.MeshStandardMaterial({
    color: pal.barkLight,
    roughness: 0.66,
    metalness: 0.02,
  });

  const puffballStemMat = new THREE.MeshStandardMaterial({
    color: pal.barkMid,
    roughness: 0.76,
    metalness: 0.02,
  });

  const throatGlowMat = new THREE.MeshStandardMaterial({
    color: '#d8ff4a',
    emissive: new THREE.Color('#b8e617'),
    emissiveIntensity: 1.55,
    roughness: 0.3,
    metalness: 0.02,
  });

  const gillBladeMat = new THREE.MeshStandardMaterial({
    color: '#c8f238',
    emissive: new THREE.Color('#9cd616'),
    emissiveIntensity: 0.85,
    roughness: 0.42,
    metalness: 0.02,
  });

  const ciliaStemMat = new THREE.MeshStandardMaterial({
    color: '#dce89a',
    emissive: new THREE.Color('#8ec218'),
    emissiveIntensity: 0.35,
    roughness: 0.48,
  });

  const ciliaTipMat = new THREE.MeshStandardMaterial({
    color: '#f26b3a',
    emissive: new THREE.Color('#c23814'),
    emissiveIntensity: 0.35,
    roughness: 0.38,
  });

  const root = new THREE.Group();
  root.name = 'toxic_spire_root';

  // -----------------------------------------------------------------------
  // A. SPRAWLING GNARLED MANGROVE ROOT SYSTEM + BABY PUFFBALL MUSHROOMS
  // -----------------------------------------------------------------------
  const rootSystemGroup = new THREE.Group();
  rootSystemGroup.name = 'root_system';
  root.add(rootSystemGroup);

  if (opts.includeGroundPatch) {
    // Organic mossy marsh-earth studio diorama pad (Panels 01 & 02!)
    const padPts = [
      new THREE.Vector2(2.38, -0.06),
      new THREE.Vector2(2.32, 0.01),
      new THREE.Vector2(1.82, 0.06),
      new THREE.Vector2(0.95, 0.09),
      new THREE.Vector2(0.0, 0.1),
    ];
    const padMat = new THREE.MeshStandardMaterial({
      color: pal.mossPatch,
      roughness: 0.94,
      metalness: 0.01,
    });
    const pad = new THREE.Mesh(new THREE.LatheGeometry(padPts, 28), padMat);
    pad.receiveShadow = true;
    rootSystemGroup.add(pad);
  }

  const spine = createTrunkSpineCurve();
  const rand = createSeededRand(5109);

  // 14 sprawling sinuous mangrove-like buttress roots (~3.8m crawling rootlet tentacles visible in Top-Down Panel 04!)
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.ROOT_COUNT; i++) {
    const az = (i / TOXIC_SPIRE_CONSTANTS.ROOT_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const isMajor = i % 2 === 0;
    const startH = isMajor ? 1.25 + rand() * 0.58 : 0.72 + rand() * 0.42;
    const startR = isMajor ? 0.5 : 0.58;
    const midR = isMajor ? 1.24 + rand() * 0.18 : 1.08 + rand() * 0.16;
    const endR = isMajor ? 1.72 + rand() * 0.26 : 1.48 + rand() * 0.24;
    const curveTwist = (rand() - 0.5) * 0.42;

    const p0 = new THREE.Vector3(Math.sin(az) * startR, startH, Math.cos(az) * startR);
    const p1 = new THREE.Vector3(
      Math.sin(az + curveTwist * 0.45) * midR * 0.84,
      startH * 0.44,
      Math.cos(az + curveTwist * 0.45) * midR * 0.84
    );
    const p2 = new THREE.Vector3(
      Math.sin(az + curveTwist * 0.95) * midR * 1.18,
      0.12 + rand() * 0.06,
      Math.cos(az + curveTwist * 0.95) * midR * 1.18
    );
    const p3 = new THREE.Vector3(
      Math.sin(az + curveTwist * 1.45) * endR,
      -0.03,
      Math.cos(az + curveTwist * 1.45) * endR
    );

    const rootCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const rootGeo = createTaperedOrganicTubeGeometry(
      rootCurve,
      isMajor ? 0.21 : 0.135,
      0.026,
      16,
      7,
      pal.barkLight,
      pal.rootTip
    );
    const rootMesh = new THREE.Mesh(rootGeo, rootMat);
    rootMesh.castShadow = castShadows;
    rootMesh.receiveShadow = true;
    rootSystemGroup.add(rootMesh);

    // Forked secondary crawling rootlet tendrils radiating past the open flower silhouette (Concept Panel 03 Top-Down!)
    if (isMajor) {
      const forkOrigin = rootCurve.getPoint(0.54);
      const forkDir = i % 4 === 0 ? 1 : -1;
      const forkAng = az + curveTwist + forkDir * 0.42;
      const forkMid = new THREE.Vector3(
        Math.sin(forkAng) * (endR * 0.92),
        0.11,
        Math.cos(forkAng) * (endR * 0.92)
      );
      const forkTip = new THREE.Vector3(
        Math.sin(forkAng + forkDir * 0.22) * (endR * 1.08),
        -0.03,
        Math.cos(forkAng + forkDir * 0.22) * (endR * 1.08)
      );
      const forkGeo = createTaperedOrganicTubeGeometry(
        new THREE.CatmullRomCurve3([forkOrigin, forkMid, forkTip]),
        0.088,
        0.018,
        9,
        6,
        pal.barkMid,
        pal.rootTip
      );
      const forkMesh = new THREE.Mesh(forkGeo, rootMat);
      forkMesh.castShadow = castShadows;
      rootSystemGroup.add(forkMesh);
    }
  }

  // 7 small baby puffball mushrooms nestled organically in the lower root crevices (Panels 01, 02, 03!)
  const puffSpecs: Array<{ az: number; r: number; h: number; capR: number }> = [
    { az: -1.15, r: 1.24, h: 0.34, capR: 0.16 },
    { az: -1.48, r: 1.38, h: 0.21, capR: 0.11 },
    { az: 1.22, r: 1.28, h: 0.31, capR: 0.15 },
    { az: 1.54, r: 1.42, h: 0.19, capR: 0.1 },
    { az: 2.55, r: 1.22, h: 0.28, capR: 0.13 },
    { az: -2.42, r: 1.3, h: 0.26, capR: 0.12 },
    { az: 0.38, r: 1.18, h: 0.22, capR: 0.11 },
  ];
  for (const ps of puffSpecs) {
    const pg = new THREE.Group();
    pg.position.set(Math.sin(ps.az) * ps.r, 0.0, Math.cos(ps.az) * ps.r);
    pg.rotation.y = ps.az;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0.02, ps.h * 0.55, 0.03),
      new THREE.Vector3(0, ps.h, 0.04),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 6, ps.capR * 0.32, 6, false), puffballStemMat);
    stem.castShadow = castShadows;
    pg.add(stem);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(ps.capR, 10, 8), puffballCapMat);
    cap.scale.set(1.06, 0.86, 1.06);
    cap.position.set(0, ps.h + ps.capR * 0.42, 0.04);
    cap.castShadow = castShadows;
    pg.add(cap);

    const gillRing = new THREE.Mesh(
      new THREE.CylinderGeometry(ps.capR * 0.72, ps.capR * 0.36, ps.capR * 0.25, 8),
      darkCreviceMat
    );
    gillRing.position.set(0, ps.h + ps.capR * 0.02, 0.04);
    pg.add(gillRing);
    rootSystemGroup.add(pg);
  }

  // -----------------------------------------------------------------------
  // B. SCULPTED FLUTED S-CURVE ORGANIC FUNGAL TRUNK
  // -----------------------------------------------------------------------
  const trunkGroup = new THREE.Group();
  trunkGroup.name = 'fluted_trunk';
  root.add(trunkGroup);

  const trunkGeo = createFlutedOrganicTrunkGeometry(spine);
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = castShadows;
  trunkMesh.receiveShadow = true;
  trunkGroup.add(trunkMesh);

  // -----------------------------------------------------------------------
  // C. 8 INDEPENDENT ARTICULATED TRANSLUCENT ACID-LIME SPORE SACS
  // -----------------------------------------------------------------------
  // Placed organically into trunk crevices; sac #0 sits heroically on front-right for Macro Panel 06!
  const sacSpecs: Array<{ t: number; az: number; r: number }> = [
    { t: 0.48, az: 0.54, r: 0.41 }, // #0 Hero Front-Right Spore Sac (Panel 01/02/06!)
    { t: 0.56, az: -0.92, r: 0.44 }, // #1 Large Mid-Left Spore Sac (Panel 01/02/03!)
    { t: 0.28, az: -0.34, r: 0.31 }, // #2 Lower Front-Left Spore Sac
    { t: 0.34, az: 1.52, r: 0.34 }, // #3 Lower Right-Side Sac
    { t: 0.68, az: 1.88, r: 0.32 }, // #4 Upper Right-Rear Sac
    { t: 0.42, az: 2.84, r: 0.37 }, // #5 Rear Sac
    { t: 0.62, az: -2.26, r: 0.35 }, // #6 Upper Rear-Left Sac
    { t: 0.76, az: -0.18, r: 0.25 }, // #7 High Neck Spore Bud
  ];

  const sporeSacs: ToxicSpireSporeSacRig[] = [];
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpNorm = new THREE.Vector3();

  for (let i = 0; i < sacSpecs.length; i++) {
    const sp = sacSpecs[i];
    spine.getPoint(sp.t, tmpPos);
    spine.getTangent(sp.t, tmpTan).normalize();
    tmpRight.set(1, 0, 0).addScaledVector(tmpTan, -tmpTan.x).normalize();
    tmpFwd.crossVectors(tmpRight, tmpTan).normalize();

    const surfR = evalTrunkSurfaceRadius(sp.t, sp.az) - sp.r * 0.42;
    const cosA = Math.cos(sp.az);
    const sinA = Math.sin(sp.az);
    tmpNorm.set(
      tmpRight.x * cosA + tmpFwd.x * sinA,
      tmpRight.y * cosA + tmpFwd.y * sinA,
      tmpRight.z * cosA + tmpFwd.z * sinA
    ).normalize();

    const pivot = new THREE.Group();
    pivot.name = `spore_sac_${i}_pivot`;
    pivot.position.set(
      tmpPos.x + tmpNorm.x * surfR,
      tmpPos.y + tmpNorm.y * surfR,
      tmpPos.z + tmpNorm.z * surfR
    );
    // Orient local +Z strictly outward along trunk surface normal!
    pivot.lookAt(
      pivot.position.x + tmpNorm.x,
      pivot.position.y + tmpNorm.y,
      pivot.position.z + tmpNorm.z
    );
    trunkGroup.add(pivot);

    // Sculpted fleshy bark-cleft lip cradling the recessed spore pocket cleanly
    const cleftLip = new THREE.Mesh(
      new THREE.TorusGeometry(sp.r * 0.9, sp.r * 0.18, 7, 16),
      puffballStemMat
    );
    cleftLip.scale.set(0.92, 1.24, 0.52);
    cleftLip.position.z = sp.r * 0.04;
    pivot.add(cleftLip);

    // Independent inflatable sac container (target for future rhythmic gas-release inflation!)
    const sacGroup = new THREE.Group();
    sacGroup.name = `spore_sac_${i}_bladder`;
    pivot.add(sacGroup);

    const coreMat = new THREE.MeshStandardMaterial({
      color: '#c2f532',
      emissive: new THREE.Color('#9ee014'),
      emissiveIntensity: 0.78,
      roughness: 0.3,
      metalness: 0.02,
    });

    const membraneMat = new THREE.MeshStandardMaterial({
      map: sacTex,
      color: sacTex ? '#ffffff' : '#b8eb26',
      emissive: new THREE.Color('#7bc412'),
      emissiveIntensity: 0.32,
      roughness: 0.12,
      metalness: 0.04,
      transparent: true,
      opacity: 0.74,
    });

    const rx = sp.r * 0.88;
    const ry = sp.r * 1.22;
    const rz = sp.r * 0.64;
    const z0 = sp.r * 0.08;

    // Inner bright glowing Acid-Lime core bladder nested deep inside the translucent membrane
    const core = new THREE.Mesh(new THREE.SphereGeometry(sp.r * 0.76, 12, 10), coreMat);
    core.scale.set(0.84, 1.16, 0.56);
    core.position.z = z0;
    sacGroup.add(core);

    // Outer glossy translucent veined jelly membrane bulging naturally out of the bark cleft
    const membrane = new THREE.Mesh(new THREE.SphereGeometry(sp.r, 18, 14), membraneMat);
    membrane.scale.set(0.88, 1.22, 0.64);
    membrane.position.z = z0;
    membrane.castShadow = castShadows;
    sacGroup.add(membrane);

    // 4 organic flush surface-hugging pale-ivory bark veins wrapped directly along the exact ellipsoid surface!
    const ellipPt = (lat: number, lon: number, lift = 0.012): THREE.Vector3 =>
      new THREE.Vector3(
        (rx + lift) * Math.sin(lat) * Math.cos(lon),
        (ry + lift) * Math.sin(lat) * Math.sin(lon),
        z0 + (rz + lift) * Math.cos(lat)
      );
    for (let v = 0; v < 4; v++) {
      const lon0 = (v / 4) * Math.PI * 2 + 0.35;
      const sweep = v % 2 === 0 ? 0.42 : -0.42;
      const veinCurve = new THREE.CatmullRomCurve3([
        ellipPt(1.48, lon0, 0.008),
        ellipPt(1.16, lon0 + sweep * 0.38, 0.012),
        ellipPt(0.86, lon0 + sweep * 0.76, 0.012),
        ellipPt(0.62, lon0 + sweep * 1.05, 0.009),
      ]);
      const veinGeo = createTaperedOrganicTubeGeometry(
        veinCurve,
        sp.r * 0.052,
        sp.r * 0.014,
        10,
        5,
        pal.barkLight,
        pal.barkMid
      );
      sacGroup.add(new THREE.Mesh(veinGeo, rootMat));
    }

    sporeSacs.push({
      index: i,
      azimuth: sp.az,
      heightY: pivot.position.y,
      baseRadius: sp.r,
      pivot,
      sacGroup,
      coreMat,
      membraneMat,
    });
  }

  // -----------------------------------------------------------------------
  // D. ARTICULATED CROWN HEAD (`headPivot`) — 5 PETALS, 24 GILLS, 15 CILIA
  // -----------------------------------------------------------------------
  const spineTop = spine.getPoint(1.0);
  const headPivot = new THREE.Group();
  headPivot.name = 'crown_head_pivot';
  headPivot.position.copy(spineTop);
  root.add(headPivot);

  // Seamless organic pale bone-ivory fleshy calyx cup transitioning neck cleanly into petal bases (zero dark seam!)
  const calyxCupPts = [
    new THREE.Vector2(0.64, -0.26),
    new THREE.Vector2(0.71, -0.08),
    new THREE.Vector2(0.68, 0.08),
    new THREE.Vector2(0.56, 0.14),
    new THREE.Vector2(0.46, 0.02),
  ];
  const calyxCup = new THREE.Mesh(new THREE.LatheGeometry(calyxCupPts, 20), puffballCapMat);
  calyxCup.castShadow = castShadows;
  headPivot.add(calyxCup);

  // Deep Recessed Acid-Lime Fungal-Gill Throat Caldera (`throatGroup`)
  const throatGroup = new THREE.Group();
  throatGroup.name = 'crown_throat_gills';
  throatGroup.position.y = 0.08;
  headPivot.add(throatGroup);

  // Outer dark fleshy rim + inner glowing inverted funnel walls
  const calderaBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.24, 0.46, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#5a7818',
      emissive: new THREE.Color('#7db814'),
      emissiveIntensity: 0.48,
      roughness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  calderaBowl.position.y = 0.04;
  throatGroup.add(calderaBowl);

  // Bright luminous Acid-Lime central spore throat core
  const throatCore = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), throatGlowMat);
  throatCore.scale.set(1.0, 0.55, 1.0);
  throatCore.position.y = -0.08;
  throatGroup.add(throatCore);

  // 24 Sculpted Radial Vertical Acid-Lime Fungal Gill Lamellae lining the caldera walls (Panels 03 & 04!)
  const gillBladeGeo = new THREE.BoxGeometry(0.032, 0.46, 0.22);
  for (let g = 0; g < TOXIC_SPIRE_CONSTANTS.GILL_COUNT; g++) {
    const ga = (g / TOXIC_SPIRE_CONSTANTS.GILL_COUNT) * Math.PI * 2;
    const gill = new THREE.Mesh(gillBladeGeo, g % 2 === 0 ? throatGlowMat : gillBladeMat);
    const gr = 0.34;
    gill.position.set(Math.sin(ga) * gr, 0.06, Math.cos(ga) * gr);
    gill.rotation.y = ga;
    gill.rotation.x = 0.28; // Flare gently outward up the caldera wall!
    throatGroup.add(gill);
  }

  // 10 tiny glowing chartreuse spore pearls clustered inside the deep throat core
  for (let p = 0; p < 10; p++) {
    const pa = (p / 10) * Math.PI * 2;
    const pr = 0.1 + (p % 3) * 0.065;
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), throatGlowMat);
    pearl.position.set(Math.sin(pa) * pr, 0.08 + (p % 2) * 0.04, Math.cos(pa) * pr);
    throatGroup.add(pearl);
  }

  // 5 Independently Hinged Sculpted 3D Fleshy Anemone Crown Petals (`crownPetals[0..4]`)
  const petalGeo = createSculptedCrownPetalGeometry(1.5, 1.06);
  const crownPetals: ToxicSpirePetalRig[] = [];

  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
    const az = (i / TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT) * Math.PI * 2 + 0.18;
    const basePivot = new THREE.Group();
    basePivot.name = `crown_petal_${i}_base`;
    basePivot.rotation.y = az;
    headPivot.add(basePivot);

    const hingePivot = new THREE.Group();
    hingePivot.name = `crown_petal_${i}_hinge`;
    hingePivot.position.set(0, -0.04, 0.56);
    basePivot.add(hingePivot);

    const petalMesh = new THREE.Mesh(petalGeo, petalMat);
    petalMesh.castShadow = castShadows;
    petalMesh.receiveShadow = true;
    hingePivot.add(petalMesh);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.name = `crown_petal_${i}_tip`;
    tipAnchor.position.set(0, 1.5, -0.42);
    hingePivot.add(tipAnchor);

    crownPetals.push({
      index: i,
      azimuth: az,
      basePivot,
      hingePivot,
      tipAnchor,
    });
  }

  // 15 Independently Articulated Slender Curling Coral-Tipped Spore Cilia (`cilia[0..14]`)
  const cilia: ToxicSpireCiliaRig[] = [];
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CILIA_COUNT; i++) {
    const az = (i / TOXIC_SPIRE_CONSTANTS.CILIA_COUNT) * Math.PI * 2 + 0.1;
    const len = 0.44 + (i % 3) * 0.085;
    const baseLean = 0.14 + (i % 3) * 0.08;

    const cPivot = new THREE.Group();
    cPivot.name = `cilia_${i}_pivot`;
    cPivot.position.set(Math.sin(az) * 0.36, 0.12, Math.cos(az) * 0.36);
    cPivot.rotation.y = az;
    headPivot.add(cPivot);

    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, len * 0.55, 0.05),
      new THREE.Vector3(0, len * 0.92, 0.14),
      new THREE.Vector3(0, len, 0.2),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(cCurve, 7, 0.018, 5, false), ciliaStemMat);
    cPivot.add(stem);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), ciliaTipMat);
    bulb.scale.set(0.85, 1.35, 0.85);
    bulb.position.set(0, len, 0.2);
    cPivot.add(bulb);

    cilia.push({
      index: i,
      azimuth: az,
      baseLean,
      pivot: cPivot,
    });
  }

  // -----------------------------------------------------------------------
  // E. OPTIONAL LAYERED STUDIO & ANIMATED GAS PLUME SYSTEM
  // -----------------------------------------------------------------------
  const gasPlumeGroup = new THREE.Group();
  gasPlumeGroup.name = 'studio_gas_plume';
  headPivot.add(gasPlumeGroup);

  const gasPuffs: ToxicSpireGasPuffRig[] = [];
  const cloudSpecs: Array<[number, number, number, number, number, number, number, number]> = [
    // [x, y, z, scale, opacity, phase, speed, riseH] — first 5 preserve static Panel 02 studio look!
    [0.0, 0.55, 0.0, 1.45, 0.52, 0.0, 0.42, 2.3],
    [0.25, 1.15, 0.12, 1.85, 0.44, 0.16, 0.38, 2.5],
    [0.62, 1.75, 0.2, 2.2, 0.34, 0.33, 0.35, 2.75],
    [1.08, 2.28, 0.28, 2.35, 0.24, 0.5, 0.34, 2.9],
    [-0.18, 0.85, -0.1, 1.35, 0.38, 0.64, 0.41, 2.35],
    // 3 extra fill puffs for continuous billowing animation loops
    [0.14, 0.72, -0.14, 1.4, 0.3, 0.76, 0.4, 2.45],
    [-0.12, 1.42, 0.16, 1.75, 0.26, 0.88, 0.37, 2.65],
    [0.44, 2.02, -0.12, 2.05, 0.2, 0.25, 0.33, 2.85],
  ];
  for (let idx = 0; idx < cloudSpecs.length; idx++) {
    const [cx, cy, cz, cs, op, phase, speed, riseH] = cloudSpecs[idx];
    const spMat = new THREE.SpriteMaterial({
      map: gasTex,
      color: '#d8ff48',
      transparent: true,
      opacity: op,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(spMat);
    spr.position.set(cx, cy, cz);
    spr.scale.set(cs, cs * 0.88, 1);
    gasPlumeGroup.add(spr);
    gasPuffs.push({
      sprite: spr,
      mat: spMat,
      basePos: new THREE.Vector3(cx, cy, cz),
      baseScale: cs,
      baseOpacity: op,
      phase,
      speed,
      driftAngle: idx * 1.18 + 0.32,
      riseH,
    });
  }

  // Side spore mist puffs drifting gently off the largest spore sacs (#0..#3)
  const sideMistPuffs: ToxicSpireSideMistRig[] = [];
  const sideSacIndices = [0, 1, 2, 3];
  for (let si = 0; si < sideSacIndices.length; si++) {
    const sacIdx = sideSacIndices[si];
    const sac = sporeSacs[sacIdx];
    const baseOp = si < 2 ? 0.36 : 0.24;
    const baseSc = si < 2 ? 1.45 : 1.15;
    const sideMat = new THREE.SpriteMaterial({
      map: gasTex,
      color: '#b8e617',
      transparent: true,
      opacity: baseOp,
      depthWrite: false,
    });
    const sideSpr = new THREE.Sprite(sideMat);
    const spineRef = spine.getPoint(sacSpecs[sacIdx].t);
    const outDir = new THREE.Vector3().subVectors(sac.pivot.position, spineRef).normalize();
    const basePos = new THREE.Vector3(
      sac.pivot.position.x - spineTop.x + Math.cos(sac.azimuth) * 0.55,
      sac.pivot.position.y - spineTop.y + 0.38,
      sac.pivot.position.z - spineTop.z + Math.sin(sac.azimuth) * 0.55
    );
    sideSpr.position.copy(basePos);
    sideSpr.scale.set(baseSc, baseSc * 0.86, 1);
    gasPlumeGroup.add(sideSpr);
    sideMistPuffs.push({
      sprite: sideSpr,
      mat: sideMat,
      sacIndex: sacIdx,
      basePos,
      baseScale: baseSc,
      baseOpacity: baseOp,
      phase: si * 0.27,
      outDir,
    });
  }

  // 18 tiny floating glowing chartreuse spore motes rising in the plume
  const sporeMotes: ToxicSpireSporeMoteRig[] = [];
  const moteGeo = new THREE.SphereGeometry(0.028, 5, 4);
  for (let m = 0; m < 18; m++) {
    const ma = m * 1.618 * Math.PI;
    const mh = 0.35 + (m / 18) * 2.15;
    const mr = 0.15 + (m / 18) * 0.88;
    const mote = new THREE.Mesh(moteGeo, throatGlowMat);
    const basePos = new THREE.Vector3(Math.cos(ma) * mr + mh * 0.22, mh, Math.sin(ma) * mr * 0.7);
    mote.position.copy(basePos);
    gasPlumeGroup.add(mote);
    sporeMotes.push({
      mesh: mote,
      basePos,
      phase: (m / 18 + 0.11) % 1,
      orbitR: 0.18 + (m % 5) * 0.16,
      riseH: 2.25 + (m % 4) * 0.28,
    });
  }
  gasPlumeGroup.visible = false;

  if (opts.includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(2.48, 0.0, 0.25);
    root.add(runner);
  }

  const rig: ToxicSpireRig = {
    root,
    rootSystemGroup,
    trunkGroup,
    headPivot,
    headBasePos: spineTop.clone(),
    throatGroup,
    throatGlowMat,
    crownPetals,
    cilia,
    sporeSacs,
    gasPlumeGroup,
    gasPuffs,
    sideMistPuffs,
    sporeMotes,
  };

  applyToxicSpirePose(rig, opts.pose ?? 'dormant', {
    showGasPlume: opts.showGasPlume ?? false,
  });

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  return rig;
}

// =========================================================================
// 4. DETERMINISTIC POSE HELPER (READY FOR FUTURE BREATHING & ERUPTION ANIMS)
// =========================================================================

export function applyToxicSpirePose(
  rig: ToxicSpireRig,
  preset: ToxicSpirePosePreset = 'dormant',
  overrides: ToxicSpirePoseOverrides = {}
): void {
  const isActive = preset === 'active';
  const bloom01 = clamp(overrides.bloom01 ?? (isActive ? 1.0 : 0.0), 0, 1.15);
  const sacInflate01 = clamp(overrides.sacInflate01 ?? (isActive ? 1.0 : 0.0), 0, 1.4);
  const ciliaSpread01 = clamp(overrides.ciliaSpread01 ?? bloom01, 0, 1.2);
  const glowIntensity = overrides.glowIntensity ?? (isActive ? 1.75 : 0.72);
  const trunkXZ = clamp(overrides.trunkBreathXZ ?? 1.0, 0.94, 1.08);
  const trunkY = clamp(overrides.trunkBreathY ?? 1.0, 0.96, 1.06);
  const throatScale = clamp(overrides.throatPulseScale ?? 1.0, 0.85, 1.22);

  // Subtle living trunk breathing synced strictly with headPivot.position.y so the calyx seam stays locked!
  rig.trunkGroup.scale.set(trunkXZ, trunkY, trunkXZ);
  rig.headPivot.position.set(rig.headBasePos.x, rig.headBasePos.y * trunkY, rig.headBasePos.z);

  rig.headPivot.rotation.set(
    overrides.headPitch ?? (isActive ? 0.04 : 0.0),
    overrides.headYaw ?? 0.0,
    overrides.headRoll ?? 0.0
  );

  rig.throatGroup.scale.set(throatScale, 1.0 + (throatScale - 1.0) * 0.6, throatScale);

  // Hinge all 5 lush C-cupped crown petals from plump bulbous dormant bud (-0.08 rad) -> wide 5-pointed starfish bloom (+1.02 rad)
  for (let i = 0; i < rig.crownPetals.length; i++) {
    const p = rig.crownPetals[i];
    const pBloom = clamp(overrides.perPetalBloom?.[i] ?? bloom01, 0, 1.15);
    // Slight organic per-petal variation so it reads as living flora, never rigid machinery
    const organicJitter = ((i % 3) - 1) * 0.035 * pBloom;
    p.hingePivot.rotation.x = lerp(-0.08, 1.02, pBloom) + organicJitter;
  }

  // Tuck cilia vertically inside dormant bud -> fan & curl outward in active eruption
  for (let i = 0; i < rig.cilia.length; i++) {
    const c = rig.cilia[i];
    c.pivot.rotation.x = overrides.perCiliaLean?.[i] ?? lerp(-0.08, c.baseLean + 0.34, ciliaSpread01);
    c.pivot.rotation.z = overrides.perCiliaSway?.[i] ?? 0.0;
    const cScale = lerp(0.72, 1.08, ciliaSpread01);
    c.pivot.scale.setScalar(cScale);
  }

  // Inflate & brighten each of the 8 recessed translucent spore sacs independently
  for (let i = 0; i < rig.sporeSacs.length; i++) {
    const sac = rig.sporeSacs[i];
    const inf = clamp(overrides.perSacInflate?.[i] ?? sacInflate01, 0, 1.5);
    const sx = lerp(0.9, 1.12, inf);
    const sy = lerp(0.92, 1.1, inf);
    const sz = lerp(0.86, 1.18, inf);
    sac.sacGroup.scale.set(sx, sy, sz);
    sac.coreMat.emissiveIntensity = lerp(0.52, 1.35, inf) * (glowIntensity / 1.4);
    sac.membraneMat.emissiveIntensity = lerp(0.2, 0.62, inf) * (glowIntensity / 1.4);
  }

  rig.throatGlowMat.emissiveIntensity = glowIntensity * (0.7 + 0.45 * bloom01);
  const showPlume = overrides.showGasPlume ?? ((overrides.gasIntensity01 ?? 0) > 0.01);
  rig.gasPlumeGroup.visible = showPlume;
  rig.gasPlumeGroup.scale.setScalar(showPlume ? 1 : 0.0001);
}

// =========================================================================
// 5. STUDIO 6-PANEL TURNAROUND SCENE BUILDER (?modelInspect=prop:toxic_spire)
// =========================================================================

export function createToxicSpireStudioScenes(): {
  dormantSlot: THREE.Group;
  activeSlot: THREE.Group;
  cleanActiveSlot: THREE.Group;
  dormantRig: ToxicSpireRig;
  activeRig: ToxicSpireRig;
  cleanActiveRig: ToxicSpireRig;
} {
  // Slot 0 (Panel 01): Dormant State + Mossy Ground Patch + 1.8m Marathon Runner Scale Silhouette
  const dormantRig = createToxicSpireMesh({
    pose: 'dormant',
    variant: 'marsh',
    includeGroundPatch: true,
    includeScaleRunner: true,
    showGasPlume: false,
    castShadows: true,
  });

  // Slot 1 (Panel 02): Active Spore Eruption + Swollen Glowing Acid-Lime Sacs + Billowing Chartreuse Gas Plumes
  const activeRig = createToxicSpireMesh({
    pose: 'active',
    variant: 'marsh',
    includeGroundPatch: true,
    includeScaleRunner: false,
    showGasPlume: true,
    castShadows: true,
  });

  // Slot 2 (Panels 03, 04, 05, 06): Clean Un-Misted Active Spire for Orthographic Elevation, Top-Down & Macro Detail Studies
  const cleanActiveRig = createToxicSpireMesh({
    pose: 'active',
    variant: 'marsh',
    includeGroundPatch: false,
    includeScaleRunner: false,
    showGasPlume: false,
    castShadows: true,
  });

  return {
    dormantSlot: dormantRig.root,
    activeSlot: activeRig.root,
    cleanActiveSlot: cleanActiveRig.root,
    dormantRig,
    activeRig,
    cleanActiveRig,
  };
}
