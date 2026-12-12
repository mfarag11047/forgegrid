import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Crimson Spore-Tick ("BIO-14A") & Tick Brood Nest Spawner ("BIO-14B")
 * High-Detail Segmented 3D Alien Xenofauna for the Crimson Fungal Ravine (`fungal_mycelium`)
 *
 * Built directly from `.agents/style-references/concept_tick_nest.webp` in Bungie's
 * Marathon (2025) "Graphic Realism" × Alien Xenobiology aesthetic (100% biological, zero metal):
 *
 * 1) Spore-Tick (`createSporeTickMesh` -> `SporeTickRig`):
 *    - Smoothly rounded swollen bioluminescent crimson-red volatile abdomen bulb with seamless
 *      3D-projected brain-like meandering dark maroon chitin veining (zero pole pinch!)
 *    - Compact armored dark obsidian-plum cephalothorax with 4 glowing coral ocelli eyes
 *    - Independently pivoted curved pale bone-ivory piercing fangs with warm golden-amber jaw roots
 *      plus articulated 2-segment pedipalps and lower secondary teeth
 *    - 6 independently rigged 3-joint arachnid legs (`coxaPivot -> femurPivot -> kneePivot -> anklePivot`):
 *      2 iconic towering high-arched leaping front legs rising above the glowing abdomen,
 *      2 forward clutching/stabilizing legs, and 2 spring-loaded rear pouncing legs (all grounded on y = 0)
 *
 * 2) Tick Brood Nest (`createTickNestMesh` -> `TickNestRig`):
 *    - Ground, vertical cliff-wall, or overhang/ceiling mountable (`mountMode: 'ground' | 'wall' | 'ceiling'`)
 *    - Dense, overflowing grape-cluster of 14 independently pivoted glowing crimson-red veined egg-blisters
 *      (4 hero semi-translucent pods housing visible curled embryonic tick silhouettes inside!)
 *    - Stretched dark fleshy-burgundy jagged sinew webbing & 18 smoothly tapered arching organic tendons
 *      tucking cleanly into pod crevices (zero abrupt tube ends!)
 *    - 3 independently articulated spawning rupture maw pods, each with 5 hinged jagged fleshy rupture
 *      petals (`rupture01: 0 -> 1`), blazing crimson inner cavity, glistening coral-amber goo strands,
 *      and an exact `spawnAnchor` where emerging `SporeTickRig`s crawl out!
 */

export const SPORE_TICK_CONSTANTS = {
  HEIGHT_M: 0.68,
  LEG_SPAN_M: 1.08,
  BODY_REST_Y: 0.34,
  ABDOMEN_RADIUS_M: 0.255,
  LEG_COUNT: 6,
} as const;

export const TICK_NEST_CONSTANTS = {
  BASE_WIDTH_M: 2.6,
  BASE_HEIGHT_M: 1.48,
  POD_COUNT: 14,
  RUPTURE_POD_COUNT: 3,
} as const;

export type SporeTickPosePreset = 'idle' | 'pounce' | 'detonate' | 'emerging';
export type TickNestPosePreset = 'dormant' | 'spawning' | 'ruptured' | 'destroyed';
export type TickNestMountMode = 'ground' | 'wall' | 'ceiling';

export interface SporeTickLegRig {
  id: 'front_high_L' | 'front_high_R' | 'mid_front_L' | 'mid_front_R' | 'rear_L' | 'rear_R';
  side: -1 | 1;
  pair: 0 | 1 | 2;
  hipY: number;
  l1: number;
  l2: number;
  l3: number;
  coxaPivot: THREE.Group;
  femurPivot: THREE.Group;
  kneePivot: THREE.Group;
  anklePivot: THREE.Group;
  restYaw: number;
  restFemurPitch: number;
  restKneePitch: number;
  restAnklePitch: number;
}

/** Exact analytical claw tip height in local rig space for deterministic grounding checks. */
export function computeSporeTickClawY(
  bodyY: number,
  leg: Pick<SporeTickLegRig, 'hipY' | 'l1' | 'l2' | 'l3'>,
  a1: number,
  a2: number,
  a3: number
): number {
  return (
    bodyY +
    leg.hipY +
    leg.l1 * Math.sin(a1) +
    leg.l2 * Math.sin(a1 + a2) +
    leg.l3 * Math.sin(a1 + a2 + a3)
  );
}

export interface SporeTickRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  thoraxGroup: THREE.Group;
  abdomenPivot: THREE.Group;
  abdomenMesh: THREE.Mesh;
  abdomenCoreMesh: THREE.Mesh;
  headGroup: THREE.Group;
  leftFangPivot: THREE.Group;
  rightFangPivot: THREE.Group;
  leftPalpPivot: THREE.Group;
  rightPalpPivot: THREE.Group;
  legs: SporeTickLegRig[];
  abdomenMat: THREE.MeshStandardMaterial;
  abdomenCoreMat: THREE.MeshBasicMaterial;
  eyeMat: THREE.MeshBasicMaterial;
}

export interface SporeTickMeshOptions {
  pose?: SporeTickPosePreset;
  scale?: number;
  castShadows?: boolean;
  includeScaleRunner?: boolean;
}

export interface SporeTickPoseOverrides {
  abdomenPulse?: number;
  detonateCharge01?: number;
  fangSpread01?: number;
  bodyBobY?: number;
  bodyOffsetZ?: number;
  bodyPitch?: number;
  bodyYaw?: number;
  bodyRoll?: number;
  abdomenPitchOffset?: number;
  abdomenRoll?: number;
  headPitch?: number;
  headYaw?: number;
  legCurl01?: number;
  perLegYawOffset?: number[];
  perLegLiftOffset?: number[];
  perLegKneeOffset?: number[];
  perLegAnkleOffset?: number[];
  eyeColorHex?: string;
  abdomenEmissiveHex?: string;
  abdomenEmissiveBoost?: number;
}

export interface TickNestPodRig {
  index: number;
  tier: 'hero' | 'primary' | 'secondary';
  podPivot: THREE.Group;
  sacMesh: THREE.Mesh;
  veinCradleMesh: THREE.Mesh;
  embryoGroup?: THREE.Group;
  baseScale: THREE.Vector3;
  phaseOffset: number;
}

export interface TickNestRupturePodRig {
  index: number;
  radius: number;
  podPivot: THREE.Group;
  sacMat: THREE.MeshStandardMaterial;
  intactSacMesh: THREE.Mesh;
  calyxMesh: THREE.Mesh;
  petals: THREE.Group[];
  innerMawMesh: THREE.Mesh;
  gooStrandsGroup: THREE.Group;
  popVfxGroup: THREE.Group;
  popMistMesh: THREE.Mesh;
  popMistMat: THREE.MeshBasicMaterial;
  popDroplets: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3; speed: number; baseScale: number }>;
  popDropletMat: THREE.MeshStandardMaterial;
  spawnAnchor: THREE.Group;
  outwardDir: THREE.Vector3;
}

export interface TickNestRig {
  root: THREE.Group;
  mountPivot: THREE.Group;
  webBaseGroup: THREE.Group;
  pods: TickNestPodRig[];
  rupturePods: TickNestRupturePodRig[];
  podMat: THREE.MeshStandardMaterial;
  heroPodMat: THREE.MeshStandardMaterial;
  mawInnerMat: THREE.MeshBasicMaterial;
  gooMat: THREE.MeshStandardMaterial;
  sinewMat: THREE.MeshStandardMaterial;
  emergingTicks: SporeTickRig[];
}

export interface TickNestMeshOptions {
  pose?: TickNestPosePreset;
  mountMode?: TickNestMountMode;
  scale?: number;
  castShadows?: boolean;
  includeEmergingTicks?: boolean;
  includeScaleRunner?: boolean;
}

export interface TickNestPoseOverrides {
  rupture01?: number;
  perRupture01?: number[];
  perRuptureInflate?: number[];
  perRupturePop01?: number[];
  perRuptureRegrow01?: number[];
  podPulse?: number;
  perPodSwell?: number[];
  glowIntensity01?: number;
  destroyed01?: number;
  embryoWriggleRad?: number;
}

// ============================================================================
// DETERMINISTIC PRNG & CACHED PROCEDURAL ORGANIC TEXTURES
// ============================================================================

function makeSeededRand(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface TextureTriple {
  color: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

let cachedTickAbdomenTex: TextureTriple | null = null;
let cachedNestPodTex: TextureTriple | null = null;
let cachedSinewWebTex: THREE.CanvasTexture | null = null;
let cachedFangTex: THREE.CanvasTexture | null = null;

/**
 * Generates seamless 3D-projected brain-like meandering dark maroon chitin veins over rich blazing
 * crimson-red bioluminescence (zero pole pinching, zero white/pastel blowout!).
 */
function getTickAbdomenTextures(): TextureTriple {
  if (cachedTickAbdomenTex) return cachedTickAbdomenTex;
  const size = 512;
  const colCanvas = document.createElement('canvas');
  const emCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  colCanvas.width = emCanvas.width = bmpCanvas.width = size;
  colCanvas.height = emCanvas.height = bmpCanvas.height = size;

  const cCtx = colCanvas.getContext('2d')!;
  const eCtx = emCanvas.getContext('2d')!;
  const bCtx = bmpCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const eImg = eCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const cd = cImg.data;
  const ed = eImg.data;
  const bd = bImg.data;

  const TAU = Math.PI * 2;
  for (let py = 0; py < size; py++) {
    // Three.js LatheGeometry maps UV v=0 at base, v=1 at top; canvas y=0 is v=1 (top pole)
    const v = 1 - py / (size - 1);
    const lat = (1 - v) * Math.PI; // 0 = top pole (+Y), PI = bottom pole (-Y)
    const sinLat = Math.sin(lat);
    const ny = Math.cos(lat);
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const lon = u * TAU;
      // True 3D unit-sphere coordinates -> 100% seamless & ZERO pinching at the top apex!
      const nx = sinLat * Math.cos(lon);
      const nz = sinLat * Math.sin(lon);

      // True Turing / brain-coral contour field: contour lines of a smooth warped 3D scalar
      // landscape create long meandering S-curve ribbons & labyrinthine sulci (no polka-dots!).
      const qx = nx * 2.55 + 0.72 * Math.sin(ny * 2.9 + nz * 2.6) + 0.34 * Math.cos(nz * 4.4 - nx * 2.1);
      const qy = ny * 2.55 + 0.72 * Math.sin(nz * 2.8 - nx * 2.7) + 0.34 * Math.cos(nx * 4.1 + ny * 2.3);
      const qz = nz * 2.55 + 0.72 * Math.cos(nx * 3.0 + ny * 2.5) + 0.34 * Math.sin(ny * 4.3 - nz * 2.4);

      const potential =
        Math.sin(qx) * Math.cos(qy) +
        Math.sin(qy) * Math.cos(qz) +
        Math.sin(qz) * Math.cos(qx) +
        0.48 * Math.sin(qx * 1.45 - qy * 1.25 + qz * 1.15);

      // Periodic contour ribbons of the smooth 3D gyroid potential -> authentic brain-coral veining!
      const brainField = Math.sin(potential * 4.45 + 0.55 * Math.cos(qx * 1.8 + qz * 1.6));

      // Dark chitinous basal collar near bottom attachment (v < 0.24)
      const bottomDark = v < 0.24 ? Math.min(1, (0.24 - v) / 0.18) : 0;

      // Interlocking ~52% dark burgundy-maroon brain ribbons framing ~48% blazing crimson fissures
      const ridgeVal = brainField + bottomDark * 1.35;
      const t = Math.max(0, Math.min(1, (ridgeVal + 0.12) / 0.30));
      const band = t * t * (3 - 2 * t);
      const rimEdge = Math.exp(-Math.pow((ridgeVal + 0.03) / 0.11, 2));

      // Fiery saturated crimson-coral fissure core (low G & B so it NEVER washes out to white!)
      const hotCore = Math.max(0, 1 - band * 1.35) * (0.48 + 0.52 * Math.max(0, ny * 0.5 + 0.5));

      const rGlow = 238 + Math.round(hotCore * 17);
      const gGlow = 28 + Math.round(hotCore * 60);
      const bGlow = 28 + Math.round(hotCore * 22);

      const rDark = 88 - Math.round(rimEdge * 34);
      const gDark = 18 - Math.round(rimEdge * 9);
      const bDark = 24 - Math.round(rimEdge * 10);

      const idx = (py * size + px) * 4;
      cd[idx] = Math.round(rGlow * (1 - band) + rDark * band);
      cd[idx + 1] = Math.round(gGlow * (1 - band) + gDark * band);
      cd[idx + 2] = Math.round(bGlow * (1 - band) + bDark * band);
      cd[idx + 3] = 255;

      // Rich glowing fiery crimson emissive map (keeps deep red saturation even under bright studio lights!)
      const emFactor = Math.pow(1 - band, 1.25) * (1 - bottomDark * 0.92);
      ed[idx] = Math.round((228 + hotCore * 27) * emFactor);
      ed[idx + 1] = Math.round((20 + hotCore * 58) * emFactor);
      ed[idx + 2] = Math.round((24 + hotCore * 24) * emFactor);
      ed[idx + 3] = 255;

      // Sculpted bump: raised dark maroon brain ridges, recessed glossy glowing plasma channels
      const bmp = Math.round(44 + band * 200 - rimEdge * 26);
      bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, bmp));
      bd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  cachedTickAbdomenTex = {
    color: mkTex(colCanvas, true),
    emissive: mkTex(emCanvas, true),
    bump: mkTex(bmpCanvas, false),
  };
  return cachedTickAbdomenTex;
}

/**
 * Generates deep, rich glowing crimson-coral veined egg-blister textures for the Tick Nest pods
 * (deep ruby-scarlet edges + warm glowing orange-red subsurface core, zero pastel pink blowout!).
 */
function getNestPodTextures(): TextureTriple {
  if (cachedNestPodTex) return cachedNestPodTex;
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const emCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  colCanvas.width = emCanvas.width = bmpCanvas.width = size;
  colCanvas.height = emCanvas.height = bmpCanvas.height = size;

  const cCtx = colCanvas.getContext('2d')!;
  const eCtx = emCanvas.getContext('2d')!;
  const bCtx = bmpCanvas.getContext('2d')!;

  // Rich crimson-coral apex grading into deep blood-wine maroon base (matching concept sheet!)
  const cGrad = cCtx.createLinearGradient(0, 0, 0, size);
  cGrad.addColorStop(0.0, '#eb423e');
  cGrad.addColorStop(0.32, '#cf2230');
  cGrad.addColorStop(0.68, '#8f1422');
  cGrad.addColorStop(1.0, '#420a14');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, size, size);

  const eGrad = eCtx.createLinearGradient(0, 0, 0, size);
  eGrad.addColorStop(0.0, '#e83834');
  eGrad.addColorStop(0.38, '#b8182a');
  eGrad.addColorStop(0.74, '#660a18');
  eGrad.addColorStop(1.0, '#180208');
  eCtx.fillStyle = eGrad;
  eCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(8821);
  // Warm fiery orange-coral internal glow hotspots under the translucent membrane
  for (let i = 0; i < 32; i++) {
    const cx = rand() * size;
    const cy = 18 + rand() * (size * 0.68);
    const rad = 14 + rand() * 30;
    const drawBlob = (ox: number) => {
      const rgC = cCtx.createRadialGradient(cx + ox, cy, 2, cx + ox, cy, rad);
      rgC.addColorStop(0, 'rgba(255, 118, 72, 0.42)');
      rgC.addColorStop(1, 'rgba(200, 28, 40, 0)');
      cCtx.fillStyle = rgC;
      cCtx.beginPath();
      cCtx.arc(cx + ox, cy, rad, 0, Math.PI * 2);
      cCtx.fill();

      const rgE = eCtx.createRadialGradient(cx + ox, cy, 2, cx + ox, cy, rad);
      rgE.addColorStop(0, 'rgba(255, 96, 58, 0.52)');
      rgE.addColorStop(1, 'rgba(180, 20, 36, 0)');
      eCtx.fillStyle = rgE;
      eCtx.beginPath();
      eCtx.arc(cx + ox, cy, rad, 0, Math.PI * 2);
      eCtx.fill();

      const rgB = bCtx.createRadialGradient(cx + ox, cy, 2, cx + ox, cy, rad);
      rgB.addColorStop(0, 'rgba(210, 210, 210, 0.32)');
      rgB.addColorStop(1, 'rgba(136, 136, 136, 0)');
      bCtx.fillStyle = rgB;
      bCtx.beginPath();
      bCtx.arc(cx + ox, cy, rad, 0, Math.PI * 2);
      bCtx.fill();
    };
    drawBlob(0);
    if (cx - rad < 0) drawBlob(size);
    if (cx + rad > size) drawBlob(-size);
  }

  // Branching dark wine-burgundy organic capillary veins crawling organically across the pod
  for (let v = 0; v < 26; v++) {
    let x = rand() * size;
    let y = size;
    let width = 3.8 + rand() * 3.2;
    const steps = 11 + Math.floor(rand() * 7);
    for (let s = 0; s < steps; s++) {
      const nx = x + (rand() - 0.5) * 28;
      const ny = y - (14 + rand() * 18);
      const drawSeg = (ox: number) => {
        cCtx.strokeStyle = 'rgba(54, 8, 16, 0.78)';
        cCtx.lineWidth = width;
        cCtx.lineCap = 'round';
        cCtx.beginPath();
        cCtx.moveTo(x + ox, y);
        cCtx.lineTo(nx + ox, ny);
        cCtx.stroke();

        eCtx.strokeStyle = 'rgba(12, 2, 4, 0.85)';
        eCtx.lineWidth = width * 0.92;
        eCtx.lineCap = 'round';
        eCtx.beginPath();
        eCtx.moveTo(x + ox, y);
        eCtx.lineTo(nx + ox, ny);
        eCtx.stroke();

        bCtx.strokeStyle = 'rgba(245, 245, 245, 0.8)';
        bCtx.lineWidth = width * 1.15;
        bCtx.lineCap = 'round';
        bCtx.beginPath();
        bCtx.moveTo(x + ox, y);
        bCtx.lineTo(nx + ox, ny);
        bCtx.stroke();
      };
      drawSeg(0);
      drawSeg(size);
      drawSeg(-size);
      x = ((nx % size) + size) % size;
      y = ny;
      width *= 0.84;
      if (y < 14) break;
    }
  }

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  cachedNestPodTex = {
    color: mkTex(colCanvas, true),
    emissive: mkTex(emCanvas, true),
    bump: mkTex(bmpCanvas, false),
  };
  return cachedNestPodTex;
}

/**
 * Irregular jagged dark fleshy-burgundy sinew web anchor texture (NO circular saucer edge!
 * Organic jagged star-like stretched fleshy tendons gripping volcanic rock, matching concept art!).
 */
function getSinewWebTexture(): THREE.CanvasTexture {
  if (cachedSinewWebTex) return cachedSinewWebTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const rand = makeSeededRand(4409);

  // Build an irregular multi-tendril organic silhouette (NO circular ring outline!)
  ctx.beginPath();
  const lobes = 48;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const spike =
      76 +
      26 * Math.pow(0.5 + 0.5 * Math.sin(a * 7 + 0.4), 2.2) +
      18 * Math.pow(0.5 + 0.5 * Math.cos(a * 11 - 0.8), 2.4) +
      (rand() - 0.5) * 12;
    const x = 128 + Math.cos(a) * Math.min(124, spike);
    const y = 128 + Math.sin(a) * Math.min(124, spike);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const rg = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  rg.addColorStop(0.0, 'rgba(64, 14, 22, 0.98)');
  rg.addColorStop(0.58, 'rgba(98, 22, 32, 0.94)');
  rg.addColorStop(0.84, 'rgba(136, 38, 48, 0.82)');
  rg.addColorStop(1.0, 'rgba(84, 18, 28, 0.0)');
  ctx.fillStyle = rg;
  ctx.fill();

  // Punch organic torn fenestrated webbing holes between stretched sinew tendrils!
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 72; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = 42 + rand() * 68;
    const rx = 4.5 + rand() * 11.5;
    const ry = rx * (0.42 + rand() * 0.48);
    ctx.beginPath();
    ctx.ellipse(128 + Math.cos(ang) * dist, 128 + Math.sin(ang) * dist, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // Paint raised branching fleshy burgundy & coral-tinted sinew tendons stretching out to the tips!
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const reach = 84 + rand() * 40;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(196, 86, 88, 0.82)' : 'rgba(54, 10, 18, 0.92)';
    ctx.lineWidth = 2.4 + rand() * 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * 18, 128 + Math.sin(ang) * 18);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang + 0.14) * (reach * 0.55),
      128 + Math.sin(ang + 0.14) * (reach * 0.55),
      128 + Math.cos(ang) * reach,
      128 + Math.sin(ang) * reach
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSinewWebTex = tex;
  return tex;
}

/** Warm golden-amber root grading smoothly into stark pale bone-ivory piercing fang tip. */
function getFangGradientTexture(): THREE.CanvasTexture {
  if (cachedFangTex) return cachedFangTex;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#f4edd8');
  grad.addColorStop(0.52, '#ebe0c0');
  grad.addColorStop(0.78, '#d48d2a');
  grad.addColorStop(1.0, '#5a1e16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFangTex = tex;
  return tex;
}

// ============================================================================
// SCULPTURAL GEOMETRY HELPERS
// ============================================================================

/** Sculpted tapered organic arachnid limb segment extending along +X from 0 -> length. */
function createOrganicLimbGeo(length: number, rStart: number, rMid: number, rEnd: number, radialSegs = 8): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(Math.max(0.002, rStart * 0.72), 0),
    new THREE.Vector2(rStart, length * 0.1),
    new THREE.Vector2(rMid, length * 0.45),
    new THREE.Vector2((rMid + rEnd) * 0.52, length * 0.78),
    new THREE.Vector2(rEnd, length * 0.95),
    new THREE.Vector2(Math.max(0.001, rEnd * 0.35), length),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.rotateZ(-Math.PI * 0.5);
  return geo;
}

/**
 * Smoothly tapered organic sinew tendon mesh swept along a 3D Catmull-Rom curve:
 * wide fleshy flare gripping the mounting surface -> slender stretched mid-span -> smoothly tapered
 * tip tucked neatly inside the brood pod crevices (ZERO cut pipe/cylinder ends!).
 */
function createTaperedTendonGeo(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rMid: number,
  rEnd: number,
  segs = 12,
  radSegs = 6
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const uv: number[] = [];
  const rings: Array<Array<[number, number, number]>> = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Organic concave waist pinch between flared attachment ends
    const r =
      t < 0.5
        ? rStart + (rMid - rStart) * Math.sin(t * Math.PI)
        : rEnd + (rMid - rEnd) * Math.sin(t * Math.PI);
    const rr = Math.max(0.004, r * (i === segs ? 0.25 : 1.0));
    const ring: Array<[number, number, number]> = [];
    for (let j = 0; j <= radSegs; j++) {
      const ang = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      ring.push([
        pt.x + (N.x * ca + B.x * sa) * rr,
        pt.y + (N.y * ca + B.y * sa) * rr,
        pt.z + (N.z * ca + B.z * sa) * rr,
      ]);
    }
    rings.push(ring);
  }

  for (let i = 0; i < segs; i++) {
    const v0 = i / segs;
    const v1 = (i + 1) / segs;
    for (let j = 0; j < radSegs; j++) {
      const u0 = j / radSegs;
      const u1 = (j + 1) / radSegs;
      const a = rings[i][j];
      const b = rings[i][j + 1];
      const c = rings[i + 1][j];
      const d = rings[i + 1][j + 1];
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uv.push(u0, v0, u1, v0, u0, v1);
      pos.push(b[0], b[1], b[2], d[0], d[1], d[2], c[0], c[1], c[2]);
      uv.push(u1, v0, u1, v1, u0, v1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted curved tapering fang blade along a downward-inward Catmull-Rom arc. */
function createCurvedFangGeo(side: -1 | 1, length = 0.21, baseR = 0.036): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.014, -length * 0.32, length * 0.14),
    new THREE.Vector3(side * 0.008, -length * 0.68, length * 0.1),
    new THREE.Vector3(-side * 0.016, -length, -length * 0.02),
  ]);
  const segs = 12;
  const radSegs = 7;
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const uv: number[] = [];
  const rings: Array<Array<[number, number, number]>> = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = baseR * Math.pow(1 - t, 0.85) + (i === segs ? 0.001 : 0);
    const ring: Array<[number, number, number]> = [];
    for (let j = 0; j <= radSegs; j++) {
      const ang = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rx = r * 0.86;
      const ry = r * 1.14;
      ring.push([
        pt.x + (N.x * ca * rx + B.x * sa * ry),
        pt.y + (N.y * ca * rx + B.y * sa * ry),
        pt.z + (N.z * ca * rx + B.z * sa * ry),
      ]);
    }
    rings.push(ring);
  }

  for (let i = 0; i < segs; i++) {
    const v0 = i / segs;
    const v1 = (i + 1) / segs;
    for (let j = 0; j < radSegs; j++) {
      const u0 = j / radSegs;
      const u1 = (j + 1) / radSegs;
      const a = rings[i][j];
      const b = rings[i][j + 1];
      const c = rings[i + 1][j];
      const d = rings[i + 1][j + 1];
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uv.push(u0, v0, u1, v0, u0, v1);
      pos.push(b[0], b[1], b[2], d[0], d[1], d[2], c[0], c[1], c[2]);
      uv.push(u1, v0, u1, v1, u0, v1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smoothly rounded plump ovoid-egg volatile Spore-Tick abdomen (zero pointy top pole!
 * Matches the smooth bulbous rounded dome silhouette in `concept_tick_nest.webp`).
 */
function createTickAbdomenGeo(radius: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom waist, 1 = rounded top dome apex
    const theta = (1 - t) * Math.PI; // PI at bottom -> 0 at top
    // Smooth cosine/sine dome profile: gently fuller upper-belly, smoothly spherical crown (dr/dy -> inf at apex!)
    const fullness = 1.0 + 0.1 * Math.sin(t * Math.PI) - 0.08 * Math.pow(1 - t, 2.2);
    const r = i === 0 || i === steps ? 0.0 : Math.sin(theta) * radius * fullness;
    const y = Math.cos(theta) * radius * 1.12;
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 28);
}

/** Sculpted organic jagged triangular curved rupture petal for Tick Nest spawning pods. */
function createRupturePetalGeo(podR: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const halfW = podR * 0.56;
  const h = podR * 1.18;
  shape.moveTo(-halfW, 0);
  shape.quadraticCurveTo(-halfW * 0.92, h * 0.55, -halfW * 0.25, h * 0.88);
  shape.lineTo(0, h * 1.08);
  shape.lineTo(halfW * 0.3, h * 0.84);
  shape.quadraticCurveTo(halfW * 0.92, h * 0.52, halfW, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: podR * 0.13,
    bevelEnabled: true,
    bevelThickness: podR * 0.04,
    bevelSize: podR * 0.035,
    bevelSegments: 2,
    curveSegments: 8,
  });
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const tY = Math.max(0, Math.min(1, py / (h * 1.08)));
    const bendAngle = tY * 1.05;
    const ny = Math.sin(bendAngle) * (h * 0.85);
    const nz = pz - (1 - Math.cos(bendAngle)) * (podR * 0.78) - (px * px) * (0.28 / podR);
    pos.setXYZ(i, px, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

function enableShadows(obj: THREE.Object3D, cast: boolean): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = true;
    }
  });
}

// ============================================================================
// 1. SPORE-TICK 3D SEGMENTED MODEL ("BIO-14A")
// ============================================================================

export function createSporeTickMesh(opts: SporeTickMeshOptions = {}): SporeTickRig {
  const pose = opts.pose ?? 'idle';
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;

  const root = new THREE.Group();
  root.name = 'spore_tick_root';

  const tickGroup = new THREE.Group();
  tickGroup.scale.setScalar(scale);
  root.add(tickGroup);

  const abdTex = getTickAbdomenTextures();
  const fangTex = getFangGradientTexture();

  // Deep saturated fiery crimson-red bioluminescence (zero pastel/white clipping!)
  const abdomenMat = new THREE.MeshStandardMaterial({
    map: abdTex.color,
    emissiveMap: abdTex.emissive,
    emissive: '#ff2832',
    emissiveIntensity: 0.68,
    bumpMap: abdTex.bump,
    bumpScale: 0.042,
    roughness: 0.26,
    metalness: 0.08,
  });
  const abdomenCoreMat = new THREE.MeshBasicMaterial({
    color: '#ff2a38',
    transparent: true,
    opacity: 0.22,
  });
  const chitinDarkMat = new THREE.MeshStandardMaterial({
    color: '#22171e',
    roughness: 0.44,
    metalness: 0.14,
  });
  const chitinCrimsonMat = new THREE.MeshStandardMaterial({
    color: '#5a1620',
    emissive: '#2a060c',
    emissiveIntensity: 0.2,
    roughness: 0.4,
    metalness: 0.1,
  });
  const jointAmberMat = new THREE.MeshStandardMaterial({
    color: '#b06024',
    emissive: '#421606',
    emissiveIntensity: 0.2,
    roughness: 0.42,
    metalness: 0.08,
  });
  const fangMat = new THREE.MeshStandardMaterial({
    map: fangTex,
    color: '#fff8ea',
    roughness: 0.32,
    metalness: 0.04,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff3c50' });

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'tick_body_pivot';
  bodyPivot.position.set(0, SPORE_TICK_CONSTANTS.BODY_REST_Y, 0);
  tickGroup.add(bodyPivot);

  // --- A. Armored Dark Cephalothorax (`thoraxGroup`) ---
  const thoraxGroup = new THREE.Group();
  thoraxGroup.name = 'tick_thorax';
  bodyPivot.add(thoraxGroup);

  const thoraxMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 1), chitinDarkMat);
  thoraxMain.scale.set(1.04, 0.74, 1.15);
  thoraxMain.position.set(0, -0.025, 0.06);
  thoraxGroup.add(thoraxMain);

  // Sleek low-profile dorsal chitinous collar cradling the abdomen base cleanly
  const waistCollar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.028, 8, 16), chitinDarkMat);
  waistCollar.rotation.x = Math.PI * 0.44;
  waistCollar.position.set(0, 0.05, -0.01);
  thoraxGroup.add(waistCollar);

  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.074, 1), chitinCrimsonMat);
    shoulder.scale.set(0.9, 0.72, 1.25);
    shoulder.position.set(side * 0.125, 0.035, 0.02);
    shoulder.rotation.z = side * -0.35;
    thoraxGroup.add(shoulder);
  }

  // --- B. Smoothly Rounded Swollen Brain-Veined Bioluminescent Abdomen (`abdomenPivot`) ---
  const abdomenPivot = new THREE.Group();
  abdomenPivot.name = 'tick_abdomen_pivot';
  abdomenPivot.position.set(0, 0.075, -0.035);
  abdomenPivot.rotation.x = -0.22;
  bodyPivot.add(abdomenPivot);

  const abdomenMesh = new THREE.Mesh(createTickAbdomenGeo(SPORE_TICK_CONSTANTS.ABDOMEN_RADIUS_M), abdomenMat);
  abdomenMesh.position.set(0, 0.17, -0.015);
  abdomenPivot.add(abdomenMesh);

  const abdomenCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(SPORE_TICK_CONSTANTS.ABDOMEN_RADIUS_M * 0.74, 14, 12),
    abdomenCoreMat
  );
  abdomenCoreMesh.position.copy(abdomenMesh.position);
  abdomenPivot.add(abdomenCoreMesh);

  // Sculpted dark chitin cradle ribs hugging the lower underside of the bulb
  for (let i = 0; i < 4; i++) {
    const ang = -0.75 + (i / 3) * 1.5;
    const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.15, 4, 6), chitinDarkMat);
    rib.position.set(Math.sin(ang) * 0.155, 0.01, -0.015 + Math.cos(ang) * 0.125);
    rib.rotation.x = 0.55;
    rib.rotation.z = -ang * 0.65;
    abdomenPivot.add(rib);
  }

  // --- C. Armored Head, Glowing Ocelli Eyes, Curved Pale Ivory Fangs & Pedipalps (`headGroup`) ---
  const headGroup = new THREE.Group();
  headGroup.name = 'tick_head';
  headGroup.position.set(0, -0.035, 0.17);
  thoraxGroup.add(headGroup);

  const browPlate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.112, 1), chitinDarkMat);
  browPlate.scale.set(1.12, 0.7, 0.92);
  browPlate.position.set(0, 0.03, 0.01);
  headGroup.add(browPlate);

  const eyeOffsets: Array<[number, number, number, number]> = [
    [-0.044, 0.032, 0.094, 0.018],
    [0.044, 0.032, 0.094, 0.018],
    [-0.08, 0.022, 0.072, 0.013],
    [0.08, 0.022, 0.072, 0.013],
  ];
  for (const [ex, ey, ez, er] of eyeOffsets) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 7, 6), eyeMat);
    eye.position.set(ex, ey, ez);
    headGroup.add(eye);
  }

  const buildFang = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'tick_fang_left' : 'tick_fang_right';
    pivot.position.set(side * 0.068, -0.012, 0.086);

    const jawRoot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 7), jointAmberMat);
    jawRoot.scale.set(0.95, 1.15, 1.08);
    pivot.add(jawRoot);

    const fang = new THREE.Mesh(createCurvedFangGeo(side, 0.21, 0.037), fangMat);
    fang.position.set(0, -0.012, 0.016);
    pivot.add(fang);

    return pivot;
  };
  const leftFangPivot = buildFang(-1);
  const rightFangPivot = buildFang(1);
  headGroup.add(leftFangPivot, rightFangPivot);

  const buildPalp = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'tick_palp_left' : 'tick_palp_right';
    pivot.position.set(side * 0.102, -0.052, 0.055);
    pivot.rotation.y = side * 0.35;

    const seg1 = new THREE.Mesh(createOrganicLimbGeo(0.105, 0.03, 0.034, 0.022, 6), jointAmberMat);
    seg1.rotation.z = -0.65;
    seg1.rotation.y = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    pivot.add(seg1);

    const seg2 = new THREE.Mesh(createOrganicLimbGeo(0.09, 0.022, 0.016, 0.008, 6), chitinDarkMat);
    seg2.position.set(side * 0.012, -0.064, 0.064);
    seg2.rotation.z = -1.25;
    seg2.rotation.y = side < 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
    pivot.add(seg2);

    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.056, 5), fangMat);
    tooth.rotation.x = Math.PI * 0.92;
    tooth.position.set(-side * 0.056, -0.092, 0.032);
    pivot.add(tooth);

    return pivot;
  };
  const leftPalpPivot = buildPalp(-1);
  const rightPalpPivot = buildPalp(1);
  headGroup.add(leftPalpPivot, rightPalpPivot);

  // --- D. 6 Independently Articulated 3-Joint Arachnid Legs (all grounded on y = 0.00!) ---
  interface LegSpec {
    id: SporeTickLegRig['id'];
    side: -1 | 1;
    pair: 0 | 1 | 2;
    hipPos: [number, number, number];
    yaw: number;
    l1: number;
    l2: number;
    l3: number;
    r1: number;
    r2: number;
    r3: number;
    a1: number;
    a2: number;
    a3: number;
  }

  const legSpecs: LegSpec[] = [
    // Pair 0: Towering High-Arched Upper Leaping Legs rising cleanly above the glowing abdomen!
    {
      id: 'front_high_R',
      side: 1,
      pair: 0,
      hipPos: [0.145, 0.06, 0.01],
      yaw: 0.22,
      l1: 0.46,
      l2: 0.56,
      l3: 0.4,
      r1: 0.038,
      r2: 0.028,
      r3: 0.018,
      a1: 0.92,
      a2: -1.7,
      a3: -0.42,
    },
    {
      id: 'front_high_L',
      side: -1,
      pair: 0,
      hipPos: [-0.145, 0.06, 0.01],
      yaw: Math.PI - 0.22,
      l1: 0.46,
      l2: 0.56,
      l3: 0.4,
      r1: 0.038,
      r2: 0.028,
      r3: 0.018,
      a1: 0.92,
      a2: -1.7,
      a3: -0.42,
    },
    // Pair 1: Forward Clutching / Stabilizing Legs flanking the fangs
    {
      id: 'mid_front_R',
      side: 1,
      pair: 1,
      hipPos: [0.12, -0.06, 0.135],
      yaw: -0.58,
      l1: 0.26,
      l2: 0.28,
      l3: 0.22,
      r1: 0.03,
      r2: 0.022,
      r3: 0.015,
      a1: 0.42,
      a2: -1.14,
      a3: -0.43,
    },
    {
      id: 'mid_front_L',
      side: -1,
      pair: 1,
      hipPos: [-0.12, -0.06, 0.135],
      yaw: Math.PI + 0.58,
      l1: 0.26,
      l2: 0.28,
      l3: 0.22,
      r1: 0.03,
      r2: 0.022,
      r3: 0.015,
      a1: 0.42,
      a2: -1.14,
      a3: -0.43,
    },
    // Pair 2: Rear Spring-Loaded Pouncing Legs splayed back-outward
    {
      id: 'rear_R',
      side: 1,
      pair: 2,
      hipPos: [0.13, -0.02, -0.115],
      yaw: 0.78,
      l1: 0.34,
      l2: 0.38,
      l3: 0.27,
      r1: 0.034,
      r2: 0.024,
      r3: 0.016,
      a1: 0.62,
      a2: -1.4,
      a3: -0.42,
    },
    {
      id: 'rear_L',
      side: -1,
      pair: 2,
      hipPos: [-0.13, -0.02, -0.115],
      yaw: Math.PI - 0.78,
      l1: 0.34,
      l2: 0.38,
      l3: 0.27,
      r1: 0.034,
      r2: 0.024,
      r3: 0.016,
      a1: 0.62,
      a2: -1.4,
      a3: -0.42,
    },
  ];

  const legs: SporeTickLegRig[] = [];
  for (const spec of legSpecs) {
    const coxaPivot = new THREE.Group();
    coxaPivot.name = `tick_coxa_${spec.id}`;
    coxaPivot.position.set(spec.hipPos[0], spec.hipPos[1], spec.hipPos[2]);
    coxaPivot.rotation.y = spec.yaw;
    bodyPivot.add(coxaPivot);

    const coxaBulb = new THREE.Mesh(new THREE.SphereGeometry(spec.r1 * 1.16, 8, 7), chitinCrimsonMat);
    coxaPivot.add(coxaBulb);

    const femurPivot = new THREE.Group();
    femurPivot.name = `tick_femur_${spec.id}`;
    femurPivot.rotation.z = spec.a1;
    coxaPivot.add(femurPivot);

    const femurMesh = new THREE.Mesh(
      createOrganicLimbGeo(spec.l1, spec.r1 * 0.94, spec.r1 * 1.12, spec.r2 * 1.04, 8),
      chitinCrimsonMat
    );
    femurPivot.add(femurMesh);

    const kneePivot = new THREE.Group();
    kneePivot.name = `tick_knee_${spec.id}`;
    kneePivot.position.set(spec.l1, 0, 0);
    kneePivot.rotation.z = spec.a2;
    femurPivot.add(kneePivot);

    const kneeKnob = new THREE.Mesh(
      new THREE.SphereGeometry(spec.r2 * 1.24, 8, 7),
      spec.pair === 1 ? jointAmberMat : chitinCrimsonMat
    );
    kneePivot.add(kneeKnob);

    const kneeSpur = new THREE.Mesh(new THREE.ConeGeometry(spec.r2 * 0.52, spec.r2 * 2.1, 5), chitinDarkMat);
    kneeSpur.position.set(0.01, spec.r2 * 1.05, 0);
    kneeSpur.rotation.z = -0.32;
    kneePivot.add(kneeSpur);

    const tibiaMesh = new THREE.Mesh(
      createOrganicLimbGeo(spec.l2, spec.r2 * 1.0, spec.r2 * 0.84, spec.r3 * 1.0, 7),
      chitinDarkMat
    );
    kneePivot.add(tibiaMesh);

    const anklePivot = new THREE.Group();
    anklePivot.name = `tick_ankle_${spec.id}`;
    anklePivot.position.set(spec.l2, 0, 0);
    anklePivot.rotation.z = spec.a3;
    kneePivot.add(anklePivot);

    const ankleKnob = new THREE.Mesh(new THREE.SphereGeometry(spec.r3 * 1.1, 6, 6), chitinCrimsonMat);
    anklePivot.add(ankleKnob);

    const clawMesh = new THREE.Mesh(
      createOrganicLimbGeo(spec.l3, spec.r3 * 0.98, spec.r3 * 0.62, 0.004, 6),
      chitinDarkMat
    );
    anklePivot.add(clawMesh);

    legs.push({
      id: spec.id,
      side: spec.side,
      pair: spec.pair,
      hipY: spec.hipPos[1],
      l1: spec.l1,
      l2: spec.l2,
      l3: spec.l3,
      coxaPivot,
      femurPivot,
      kneePivot,
      anklePivot,
      restYaw: spec.yaw,
      restFemurPitch: spec.a1,
      restKneePitch: spec.a2,
      restAnklePitch: spec.a3,
    });
  }

  if (opts.includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(1.25, 0, -0.15);
    root.add(runner);
  }

  enableShadows(tickGroup, castShadows);

  const rig: SporeTickRig = {
    root,
    bodyPivot,
    thoraxGroup,
    abdomenPivot,
    abdomenMesh,
    abdomenCoreMesh,
    headGroup,
    leftFangPivot,
    rightFangPivot,
    leftPalpPivot,
    rightPalpPivot,
    legs,
    abdomenMat,
    abdomenCoreMat,
    eyeMat,
  };

  applySporeTickPose(rig, getSporeTickPresetOverrides(pose));
  return rig;
}

function getSporeTickPresetOverrides(pose: SporeTickPosePreset): SporeTickPoseOverrides {
  switch (pose) {
    case 'pounce':
      return {
        abdomenPulse: 0.22,
        detonateCharge01: 0.45,
        fangSpread01: 0.85,
        bodyBobY: 0.08,
        bodyPitch: -0.22,
        legCurl01: -0.28,
      };
    case 'detonate':
      return {
        abdomenPulse: 0.6,
        detonateCharge01: 1.0,
        fangSpread01: 1.0,
        bodyBobY: -0.05,
        bodyPitch: 0.14,
        legCurl01: 0.15,
      };
    case 'emerging':
      return {
        abdomenPulse: 0.15,
        detonateCharge01: 0.25,
        fangSpread01: 0.45,
        bodyBobY: 0,
        bodyPitch: 0.18,
        legCurl01: 0.58,
      };
    case 'idle':
    default:
      return {
        abdomenPulse: 0,
        detonateCharge01: 0,
        fangSpread01: 0.08,
        bodyBobY: 0,
        bodyPitch: 0,
        legCurl01: 0,
      };
  }
}

export function applySporeTickPose(rig: SporeTickRig, ov: SporeTickPoseOverrides = {}): void {
  const pulse = ov.abdomenPulse ?? 0;
  const charge = Math.max(0, Math.min(1, ov.detonateCharge01 ?? 0));
  const fangSpread = Math.max(0, Math.min(1, ov.fangSpread01 ?? 0));
  const bobY = ov.bodyBobY ?? 0;
  const bodyOffsetZ = ov.bodyOffsetZ ?? 0;
  const bodyPitch = ov.bodyPitch ?? 0;
  const bodyYaw = ov.bodyYaw ?? 0;
  const bodyRoll = ov.bodyRoll ?? 0;
  const curl = ov.legCurl01 ?? 0;
  const emBoost = ov.abdomenEmissiveBoost ?? 1.0;

  rig.bodyPivot.position.y = SPORE_TICK_CONSTANTS.BODY_REST_Y + bobY;
  rig.bodyPivot.position.z = bodyOffsetZ;
  rig.bodyPivot.rotation.set(bodyPitch, bodyYaw, bodyRoll);

  rig.headGroup.rotation.set(ov.headPitch ?? 0, ov.headYaw ?? 0, 0);

  const abdScaleXZ = 1.0 + pulse * 0.06 + charge * 0.34;
  const abdScaleY = 1.0 + pulse * 0.04 + charge * 0.3;
  rig.abdomenPivot.scale.set(abdScaleXZ, abdScaleY, abdScaleXZ);
  rig.abdomenPivot.rotation.set(
    -0.22 - charge * 0.12 + (ov.abdomenPitchOffset ?? 0),
    0,
    ov.abdomenRoll ?? 0
  );
  // Keeps blazing crimson-red saturation without clipping G/B channels to white!
  rig.abdomenMat.emissive.set(ov.abdomenEmissiveHex ?? '#ff2832');
  rig.abdomenMat.emissiveIntensity = (0.65 + pulse * 0.18 + charge * 0.72) * emBoost;
  rig.abdomenCoreMat.opacity = Math.min(0.92, 0.2 + charge * 0.48);
  rig.eyeMat.color.set(ov.eyeColorHex ?? '#ff3c50');

  rig.leftFangPivot.rotation.set(-fangSpread * 0.38, -fangSpread * 0.24, -fangSpread * 0.26);
  rig.rightFangPivot.rotation.set(-fangSpread * 0.38, fangSpread * 0.24, fangSpread * 0.26);
  rig.leftPalpPivot.rotation.set(-fangSpread * 0.32, -0.35 - fangSpread * 0.28, 0);
  rig.rightPalpPivot.rotation.set(-fangSpread * 0.32, 0.35 + fangSpread * 0.28, 0);

  for (let i = 0; i < rig.legs.length; i++) {
    const leg = rig.legs[i];
    const yawOff = ov.perLegYawOffset?.[i] ?? 0;
    const liftOff = ov.perLegLiftOffset?.[i] ?? 0;
    const kneeOff = ov.perLegKneeOffset?.[i] ?? 0;
    const ankleOff = ov.perLegAnkleOffset?.[i] ?? 0;
    leg.coxaPivot.rotation.y = leg.restYaw + yawOff;
    leg.femurPivot.rotation.z = leg.restFemurPitch + liftOff - curl * (leg.pair === 0 ? 0.34 : 0.22);
    leg.kneePivot.rotation.z = leg.restKneePitch - liftOff * 0.55 - curl * 0.45 + kneeOff;
    leg.anklePivot.rotation.z = leg.restAnklePitch - curl * 0.22 + ankleOff;
  }
}

// ============================================================================
// 2. TICK BROOD NEST SPAWNER 3D SEGMENTED MODEL ("BIO-14B")
// ============================================================================

export function createTickNestMesh(opts: TickNestMeshOptions = {}): TickNestRig {
  const pose = opts.pose ?? 'dormant';
  const mountMode = opts.mountMode ?? 'ground';
  const scale = opts.scale ?? 1.0;
  const castShadows = opts.castShadows ?? true;

  const root = new THREE.Group();
  root.name = 'tick_nest_root';

  const mountPivot = new THREE.Group();
  mountPivot.name = 'tick_nest_mount_pivot';
  mountPivot.scale.setScalar(scale);
  if (mountMode === 'wall') {
    mountPivot.rotation.x = Math.PI * 0.5;
  } else if (mountMode === 'ceiling') {
    mountPivot.rotation.x = Math.PI;
  }
  root.add(mountPivot);

  const podTex = getNestPodTextures();
  const sinewTex = getSinewWebTexture();

  // Deep saturated crimson-red glowing brood pod materials (zero pastel-pink blowout!)
  const podMat = new THREE.MeshStandardMaterial({
    map: podTex.color,
    emissiveMap: podTex.emissive,
    emissive: '#ff2836',
    emissiveIntensity: 0.72,
    bumpMap: podTex.bump,
    bumpScale: 0.036,
    roughness: 0.22,
    metalness: 0.05,
  });
  const heroPodMat = new THREE.MeshStandardMaterial({
    map: podTex.color,
    emissiveMap: podTex.emissive,
    emissive: '#ff2c3c',
    emissiveIntensity: 0.78,
    bumpMap: podTex.bump,
    bumpScale: 0.032,
    roughness: 0.18,
    metalness: 0.04,
    transparent: true,
    opacity: 0.84,
  });
  const sinewMat = new THREE.MeshStandardMaterial({
    color: '#4e121c',
    emissive: '#22040a',
    emissiveIntensity: 0.22,
    roughness: 0.52,
    metalness: 0.06,
  });
  const sinewHighlightMat = new THREE.MeshStandardMaterial({
    color: '#822230',
    emissive: '#380914',
    emissiveIntensity: 0.26,
    roughness: 0.46,
    metalness: 0.05,
  });
  const sinewWebApronMat = new THREE.MeshStandardMaterial({
    map: sinewTex,
    color: '#c87278',
    emissive: '#380812',
    emissiveIntensity: 0.28,
    roughness: 0.52,
    transparent: true,
    alphaTest: 0.18,
    side: THREE.DoubleSide,
  });
  const petalOuterMat = new THREE.MeshStandardMaterial({
    color: '#6b1624',
    emissive: '#3a0812',
    emissiveIntensity: 0.36,
    roughness: 0.4,
    metalness: 0.06,
  });
  const mawInnerMat = new THREE.MeshBasicMaterial({
    color: '#ff2e42',
  });
  const gooMat = new THREE.MeshStandardMaterial({
    color: '#ff6e5e',
    emissive: '#d62436',
    emissiveIntensity: 0.68,
    roughness: 0.14,
    metalness: 0.04,
    transparent: true,
    opacity: 0.8,
  });
  const embryoMat = new THREE.MeshStandardMaterial({
    color: '#340812',
    emissive: '#8f1428',
    emissiveIntensity: 0.5,
    roughness: 0.48,
  });

  // --- A. Compact Inner Fleshy Core, Jagged Sinew Webbing & 18 Smoothly Tapered Arching Tendons ---
  const webBaseGroup = new THREE.Group();
  webBaseGroup.name = 'tick_nest_web_base';
  mountPivot.add(webBaseGroup);

  // Compact recessed inner fleshy core (leaves ALL 14 glowing egg blisters bulging prominently outward!)
  const baseMound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 2), sinewMat);
  baseMound.scale.set(1.12, 0.52, 1.08);
  baseMound.position.set(0, 0.28, 0);
  webBaseGroup.add(baseMound);

  // Irregular jagged dark fleshy sinew web gripping the rock surface (ZERO circular plastic saucer edge!)
  const webFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 3.45), sinewWebApronMat);
  webFloor.rotation.x = -Math.PI * 0.5;
  webFloor.position.set(0, 0.018, 0);
  webBaseGroup.add(webFloor);

  // Second rotated stretched sinew web apron slightly elevated around the lower pod skirts
  const webSkirt = new THREE.Mesh(new THREE.ConeGeometry(1.52, 0.46, 18, 1, true), sinewWebApronMat);
  webSkirt.position.set(0, 0.22, 0);
  webSkirt.rotation.y = 0.72;
  webBaseGroup.add(webSkirt);

  // 18 smoothly tapered concave organic sinew tendons arching from the rock surface right into pod crevices!
  const cordRand = makeSeededRand(7723);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (cordRand() - 0.5) * 0.18;
    const outerR = 1.28 + cordRand() * 0.36;
    const midR = 0.92 + cordRand() * 0.22;
    const innerR = 0.42 + cordRand() * 0.28;
    const peakY = 0.46 + cordRand() * 0.44;
    const twist = (cordRand() - 0.5) * 0.32;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * outerR, 0.01, Math.sin(a) * outerR),
      new THREE.Vector3(Math.cos(a + twist * 0.4) * midR, peakY * 0.48, Math.sin(a + twist * 0.4) * midR),
      new THREE.Vector3(Math.cos(a + twist) * innerR, peakY, Math.sin(a + twist) * innerR),
      // Tucks cleanly DOWN into the dark fleshy crevices between egg blisters (zero cut pipe ends!)
      new THREE.Vector3(Math.cos(a + twist * 1.2) * (innerR * 0.72), peakY * 0.55, Math.sin(a + twist * 1.2) * (innerR * 0.72)),
    ]);
    const cord = new THREE.Mesh(
      createTaperedTendonGeo(curve, 0.068 + cordRand() * 0.025, 0.024 + cordRand() * 0.014, 0.014, 12, 6),
      i % 3 === 0 ? sinewHighlightMat : sinewMat
    );
    webBaseGroup.add(cord);
  }

  // --- B. 14 Prominent, Tightly Packed Glowing Egg-Blister Brood Pods (Overflowing Grape-Cluster!) ---
  interface PodLayoutSpec {
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    tiltX: number;
    tiltZ: number;
    tier: TickNestPodRig['tier'];
    hasEmbryo?: boolean;
  }

  const podSpecs: PodLayoutSpec[] = [
    // Central towering hero cluster (4 semi-translucent hero pods with visible curled embryos inside!)
    { x: 0.0, y: 0.92, z: -0.02, rx: 0.46, ry: 0.49, rz: 0.44, tiltX: -0.06, tiltZ: 0.04, tier: 'hero', hasEmbryo: true },
    { x: -0.5, y: 0.72, z: 0.24, rx: 0.39, ry: 0.43, rz: 0.38, tiltX: 0.26, tiltZ: 0.42, tier: 'hero', hasEmbryo: true },
    { x: 0.52, y: 0.74, z: 0.14, rx: 0.4, ry: 0.44, rz: 0.38, tiltX: 0.18, tiltZ: -0.44, tier: 'hero', hasEmbryo: true },
    { x: -0.08, y: 0.72, z: -0.54, rx: 0.38, ry: 0.42, rz: 0.37, tiltX: -0.44, tiltZ: 0.08, tier: 'hero', hasEmbryo: true },

    // Primary outer ring bulging prominently around the entire perimeter!
    { x: 0.52, y: 0.48, z: -0.52, rx: 0.36, ry: 0.39, rz: 0.35, tiltX: -0.46, tiltZ: -0.48, tier: 'primary' },
    { x: -0.68, y: 0.46, z: -0.4, rx: 0.37, ry: 0.4, rz: 0.35, tiltX: -0.38, tiltZ: 0.58, tier: 'primary' },
    { x: 0.04, y: 0.56, z: 0.56, rx: 0.36, ry: 0.39, rz: 0.35, tiltX: 0.52, tiltZ: -0.04, tier: 'primary' },
    { x: 0.92, y: 0.38, z: -0.08, rx: 0.34, ry: 0.37, rz: 0.33, tiltX: -0.08, tiltZ: -0.72, tier: 'primary' },
    { x: -0.94, y: 0.38, z: 0.06, rx: 0.34, ry: 0.37, rz: 0.33, tiltX: 0.08, tiltZ: 0.72, tier: 'primary' },

    // Secondary outer rim blisters overflowing onto the dark sinew skirt!
    { x: 0.82, y: 0.3, z: 0.58, rx: 0.27, ry: 0.3, rz: 0.26, tiltX: 0.58, tiltZ: -0.62, tier: 'secondary' },
    { x: -0.84, y: 0.3, z: 0.64, rx: 0.26, ry: 0.29, rz: 0.25, tiltX: 0.62, tiltZ: 0.6, tier: 'secondary' },
    { x: 0.34, y: 0.28, z: -0.94, rx: 0.28, ry: 0.31, rz: 0.27, tiltX: -0.74, tiltZ: -0.22, tier: 'secondary' },
    { x: -0.48, y: 0.28, z: -0.9, rx: 0.27, ry: 0.3, rz: 0.26, tiltX: -0.7, tiltZ: 0.34, tier: 'secondary' },
    { x: 0.08, y: 0.26, z: 1.0, rx: 0.24, ry: 0.27, rz: 0.24, tiltX: 0.84, tiltZ: -0.06, tier: 'secondary' },
  ];

  const pods: TickNestPodRig[] = [];
  const podSphereGeo = new THREE.SphereGeometry(1.0, 20, 16);
  const cradleRingGeo = new THREE.TorusGeometry(0.9, 0.17, 7, 16);

  for (let i = 0; i < podSpecs.length; i++) {
    const sp = podSpecs[i];
    const podPivot = new THREE.Group();
    podPivot.name = `tick_nest_pod_${i}`;
    podPivot.position.set(sp.x, sp.y, sp.z);
    podPivot.rotation.set(sp.tiltX, i * 1.17, sp.tiltZ);
    mountPivot.add(podPivot);

    const sacMesh = new THREE.Mesh(podSphereGeo, sp.hasEmbryo ? heroPodMat : podMat);
    sacMesh.scale.set(sp.rx, sp.ry, sp.rz);
    podPivot.add(sacMesh);

    const veinCradleMesh = new THREE.Mesh(cradleRingGeo, sinewMat);
    veinCradleMesh.rotation.x = Math.PI * 0.5;
    veinCradleMesh.scale.set(sp.rx * 0.9, sp.rz * 0.9, sp.ry * 0.65);
    veinCradleMesh.position.y = -sp.ry * 0.44;
    podPivot.add(veinCradleMesh);

    let embryoGroup: THREE.Group | undefined;
    if (sp.hasEmbryo) {
      embryoGroup = new THREE.Group();
      embryoGroup.name = `tick_nest_embryo_${i}`;
      const embBody = new THREE.Mesh(new THREE.SphereGeometry(sp.rx * 0.44, 10, 8), embryoMat);
      embBody.scale.set(0.92, 1.15, 0.88);
      embBody.position.set(0, sp.ry * 0.06, 0);
      embryoGroup.add(embBody);
      for (let l = 0; l < 4; l++) {
        const la = (l / 4) * Math.PI * 2 + 0.4;
        const limb = new THREE.Mesh(new THREE.CapsuleGeometry(sp.rx * 0.065, sp.rx * 0.34, 4, 5), embryoMat);
        limb.position.set(Math.cos(la) * sp.rx * 0.34, -sp.ry * 0.14, Math.sin(la) * sp.rx * 0.34);
        limb.rotation.z = Math.cos(la) * 0.65;
        limb.rotation.x = Math.sin(la) * 0.65;
        embryoGroup.add(limb);
      }
      podPivot.add(embryoGroup);
    }

    pods.push({
      index: i,
      tier: sp.tier,
      podPivot,
      sacMesh,
      veinCradleMesh,
      embryoGroup,
      baseScale: new THREE.Vector3(1, 1, 1),
      phaseOffset: i * 0.73,
    });
  }

  // --- C. 3 Independently Articulated Spawning Rupture Maw Pods ---
  const ruptureSpecs: Array<{ pos: [number, number, number]; dir: [number, number, number]; radius: number }> = [
    { pos: [-0.46, 0.56, 0.74], dir: [-0.36, 0.42, 0.83], radius: 0.36 },
    { pos: [0.6, 0.52, 0.62], dir: [0.54, 0.38, 0.75], radius: 0.33 },
    { pos: [-0.14, 0.54, -0.82], dir: [-0.16, 0.48, -0.86], radius: 0.32 },
  ];

  const rupturePods: TickNestRupturePodRig[] = [];
  const upAxis = new THREE.Vector3(0, 1, 0);
  const popMistGeo = new THREE.DodecahedronGeometry(0.32, 1);
  const popDropletGeo = new THREE.SphereGeometry(0.048, 7, 6);

  for (let i = 0; i < ruptureSpecs.length; i++) {
    const rs = ruptureSpecs[i];
    const dir = new THREE.Vector3(rs.dir[0], rs.dir[1], rs.dir[2]).normalize();
    const podPivot = new THREE.Group();
    podPivot.name = `tick_nest_rupture_pod_${i}`;
    podPivot.position.set(rs.pos[0], rs.pos[1], rs.pos[2]);
    podPivot.quaternion.setFromUnitVectors(upAxis, dir);
    mountPivot.add(podPivot);

    // Independent material per rupture pod so inflating ONE sac illuminates ONLY that sac!
    const sacMat = podMat.clone();

    const intactSacMesh = new THREE.Mesh(podSphereGeo, sacMat);
    intactSacMesh.name = `rupture_pod_${i}_intact_sac`;
    intactSacMesh.scale.set(rs.radius * 1.05, rs.radius * 1.12, rs.radius * 1.05);
    podPivot.add(intactSacMesh);

    const calyxMesh = new THREE.Mesh(
      new THREE.SphereGeometry(rs.radius, 16, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
      sacMat
    );
    calyxMesh.scale.set(1.04, 1.12, 1.04);
    podPivot.add(calyxMesh);

    const rimCradle = new THREE.Mesh(new THREE.TorusGeometry(rs.radius * 0.96, rs.radius * 0.16, 7, 16), sinewMat);
    rimCradle.rotation.x = Math.PI * 0.5;
    rimCradle.position.y = -rs.radius * 0.18;
    podPivot.add(rimCradle);

    const innerMawMesh = new THREE.Mesh(new THREE.SphereGeometry(rs.radius * 0.78, 12, 10), mawInnerMat);
    innerMawMesh.position.y = 0.02;
    podPivot.add(innerMawMesh);

    const petalGeo = createRupturePetalGeo(rs.radius);
    const petals: THREE.Group[] = [];
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 + i * 0.35;
      const hinge = new THREE.Group();
      hinge.name = `rupture_pod_${i}_petal_${p}`;
      hinge.position.set(Math.sin(ang) * rs.radius * 0.84, rs.radius * 0.08, Math.cos(ang) * rs.radius * 0.84);
      hinge.rotation.y = ang;

      const petalPivot = new THREE.Group();
      const petalMesh = new THREE.Mesh(petalGeo, petalOuterMat);
      petalPivot.add(petalMesh);
      hinge.add(petalPivot);
      podPivot.add(hinge);
      petals.push(petalPivot);
    }

    const gooStrandsGroup = new THREE.Group();
    gooStrandsGroup.name = `rupture_pod_${i}_goo`;
    for (let g = 0; g < 6; g++) {
      const a1 = (g / 6) * Math.PI * 2 + 0.2;
      const a2 = a1 + 0.95;
      const rEdge = rs.radius * 0.98;
      const curve =
        g % 2 === 0
          ? new THREE.CatmullRomCurve3([
              new THREE.Vector3(Math.sin(a1) * rEdge, rs.radius * 0.52, Math.cos(a1) * rEdge),
              new THREE.Vector3(
                Math.sin((a1 + a2) * 0.5) * rEdge * 0.45,
                rs.radius * 0.38,
                Math.cos((a1 + a2) * 0.5) * rEdge * 0.45
              ),
              new THREE.Vector3(Math.sin(a2) * rEdge, rs.radius * 0.48, Math.cos(a2) * rEdge),
            ])
          : new THREE.CatmullRomCurve3([
              new THREE.Vector3(Math.sin(a1) * rEdge, rs.radius * 0.56, Math.cos(a1) * rEdge),
              new THREE.Vector3(Math.sin(a1) * (rEdge * 1.18), rs.radius * 0.85, Math.cos(a1) * (rEdge * 1.18)),
              new THREE.Vector3(Math.sin(a1) * (rEdge * 1.1), rs.radius * 1.32, Math.cos(a1) * (rEdge * 1.1)),
            ]);
      const strand = new THREE.Mesh(
        createTaperedTendonGeo(curve, 0.022, 0.012, 0.016, 8, 5),
        gooMat
      );
      gooStrandsGroup.add(strand);
      if (g % 2 === 1) {
        const droplet = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 6), gooMat);
        droplet.scale.set(0.82, 1.35, 0.82);
        droplet.position.set(Math.sin(a1) * (rEdge * 1.1), rs.radius * 1.34, Math.cos(a1) * (rEdge * 1.1));
        gooStrandsGroup.add(droplet);
      }
    }
    podPivot.add(gooStrandsGroup);

    const spawnAnchor = new THREE.Group();
    spawnAnchor.name = `rupture_pod_${i}_spawn_anchor`;
    spawnAnchor.position.set(0, rs.radius * 0.44, 0);
    podPivot.add(spawnAnchor);

    // Pre-allocated sac-rupture mist + crimson droplet pop VFX attached to spawnAnchor
    const popVfxGroup = new THREE.Group();
    popVfxGroup.name = `rupture_pod_${i}_pop_vfx`;
    popVfxGroup.visible = false;
    const popMistMat = new THREE.MeshBasicMaterial({
      color: '#ff3b52',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const popMistMesh = new THREE.Mesh(popMistGeo, popMistMat);
    popVfxGroup.add(popMistMesh);

    const popDropletMat = new THREE.MeshStandardMaterial({
      color: '#ff6e5e',
      emissive: '#ff2838',
      emissiveIntensity: 1.25,
      roughness: 0.16,
      transparent: true,
      opacity: 0.92,
    });
    const popDroplets: TickNestRupturePodRig['popDroplets'] = [];
    const popRand = makeSeededRand(9101 + i * 313);
    for (let d = 0; d < 8; d++) {
      const ang = (d / 8) * Math.PI * 2 + (popRand() - 0.5) * 0.35;
      const spread = 0.42 + popRand() * 0.42;
      const dDir = new THREE.Vector3(Math.cos(ang) * spread, 0.55 + popRand() * 0.55, Math.sin(ang) * spread).normalize();
      const dm = new THREE.Mesh(popDropletGeo, popDropletMat);
      const baseScale = 0.7 + popRand() * 0.65;
      dm.scale.set(baseScale * 0.85, baseScale * 1.35, baseScale * 0.85);
      popVfxGroup.add(dm);
      popDroplets.push({ mesh: dm, dir: dDir, speed: 0.65 + popRand() * 0.55, baseScale });
    }
    spawnAnchor.add(popVfxGroup);

    rupturePods.push({
      index: i,
      radius: rs.radius,
      podPivot,
      sacMat,
      intactSacMesh,
      calyxMesh,
      petals,
      innerMawMesh,
      gooStrandsGroup,
      popVfxGroup,
      popMistMesh,
      popMistMat,
      popDroplets,
      popDropletMat,
      spawnAnchor,
      outwardDir: dir,
    });
  }

  const emergingTicks: SporeTickRig[] = [];
  if (opts.includeEmergingTicks) {
    for (let i = 0; i < 2; i++) {
      const rp = rupturePods[i];
      const tick = createSporeTickMesh({
        pose: 'emerging',
        scale: 0.72,
        castShadows,
      });
      tick.root.rotation.x = -Math.PI * 0.42;
      tick.root.position.set(0, 0.1, 0.06);
      rp.spawnAnchor.add(tick.root);
      emergingTicks.push(tick);
    }
  }

  if (opts.includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(2.05, 0, 0.1);
    root.add(runner);
  }

  enableShadows(mountPivot, castShadows);

  const rig: TickNestRig = {
    root,
    mountPivot,
    webBaseGroup,
    pods,
    rupturePods,
    podMat,
    heroPodMat,
    mawInnerMat,
    gooMat,
    sinewMat,
    emergingTicks,
  };

  applyTickNestPose(rig, getTickNestPresetOverrides(pose));
  return rig;
}

function getTickNestPresetOverrides(pose: TickNestPosePreset): TickNestPoseOverrides {
  switch (pose) {
    case 'spawning':
      return {
        rupture01: 0.85,
        perRupture01: [1.0, 0.82, 0.35],
        podPulse: 0.32,
        glowIntensity01: 1.28,
        destroyed01: 0,
      };
    case 'ruptured':
      return {
        rupture01: 1.0,
        perRupture01: [1.0, 1.0, 0.72],
        podPulse: 0.12,
        glowIntensity01: 1.12,
        destroyed01: 0,
      };
    case 'destroyed':
      return {
        rupture01: 0.6,
        podPulse: -0.65,
        glowIntensity01: 0.04,
        destroyed01: 1.0,
      };
    case 'dormant':
    default:
      return {
        rupture01: 0.08,
        perRupture01: [0.14, 0.04, 0.0],
        podPulse: 0.0,
        glowIntensity01: 0.95,
        destroyed01: 0,
      };
  }
}

const _sacEmissiveBase = new THREE.Color('#ff2836');
const _sacEmissiveHot = new THREE.Color('#ff5822');

export function applyTickNestPose(rig: TickNestRig, ov: TickNestPoseOverrides = {}): void {
  const baseRupture = Math.max(0, Math.min(1, ov.rupture01 ?? 0));
  const podPulse = ov.podPulse ?? 0;
  const glow = Math.max(0, ov.glowIntensity01 ?? 1.0);
  const destroyed = Math.max(0, Math.min(1, ov.destroyed01 ?? 0));
  const embryoWriggle = ov.embryoWriggleRad ?? 0;

  rig.podMat.emissiveIntensity = 0.72 * glow * (1 - destroyed * 0.96);
  rig.heroPodMat.emissiveIntensity = 0.78 * glow * (1 - destroyed * 0.96);
  rig.gooMat.opacity = Math.max(0, 0.8 * (1 - destroyed * 0.9));
  rig.sinewMat.color.set(destroyed > 0.5 ? '#201317' : '#4e121c');

  for (let i = 0; i < rig.pods.length; i++) {
    const p = rig.pods[i];
    const sw = ov.perPodSwell?.[i] ?? podPulse;
    const s = Math.max(0.42, (1.0 + sw * 0.14) * (1 - destroyed * 0.38));
    p.podPivot.scale.set(s, s * (1 - destroyed * 0.24), s);
    if (p.embryoGroup) {
      p.embryoGroup.rotation.y = Math.sin(embryoWriggle + p.phaseOffset) * 0.28;
      p.embryoGroup.rotation.z = Math.cos(embryoWriggle * 1.3 + p.phaseOffset) * 0.14;
      p.embryoGroup.visible = destroyed < 0.75;
    }
  }

  for (let i = 0; i < rig.rupturePods.length; i++) {
    const rp = rig.rupturePods[i];
    const r = Math.max(0, Math.min(1, ov.perRupture01?.[i] ?? baseRupture));
    const inf = Math.max(0, ov.perRuptureInflate?.[i] ?? 0);
    const regrow = Math.max(0, Math.min(1, ov.perRuptureRegrow01?.[i] ?? 0));
    const pop = Math.max(0, Math.min(1, ov.perRupturePop01?.[i] ?? 0));
    const baseR = rp.radius;

    if (r < 0.12 && destroyed < 0.7) {
      // Unbroken glossy crimson egg sac — visibly swells taut & blazes bright crimson-orange on inflation!
      rp.intactSacMesh.visible = true;
      rp.calyxMesh.visible = false;
      rp.innerMawMesh.visible = false;
      rp.gooStrandsGroup.visible = false;
      for (let k = 0; k < rp.petals.length; k++) {
        rp.petals[k].visible = false;
        rp.petals[k].rotation.x = 0;
      }
      const radMul = (1.05 + inf * 0.52) * (1 - destroyed * 0.36);
      const yMul = (1.12 + inf * 0.62) * (1 - destroyed * 0.42);
      rp.intactSacMesh.scale.set(baseR * radMul, baseR * yMul, baseR * radMul);
      rp.intactSacMesh.position.y = inf * baseR * 0.28;
      const hotT = Math.max(0, Math.min(1, (inf - 0.3) / 0.7));
      rp.sacMat.emissive.copy(_sacEmissiveBase).lerp(_sacEmissiveHot, hotT);
      rp.sacMat.emissiveIntensity = (0.72 + inf * 2.15) * glow * (1 - destroyed * 0.96);
    } else {
      // Ruptured open maw — 5 jagged fleshy petals snap outward, exposing glowing cavity & goo strands!
      rp.calyxMesh.visible = true;
      rp.calyxMesh.scale.set(1.04 * (1 - destroyed * 0.25), 1.12 * (1 - destroyed * 0.32), 1.04 * (1 - destroyed * 0.25));
      for (let k = 0; k < rp.petals.length; k++) {
        rp.petals[k].visible = true;
        const stagger = (k % 2 === 0 ? 1 : -1) * 0.06 * r;
        rp.petals[k].rotation.x = Math.min(1.18, r * 1.08 + stagger);
      }
      rp.gooStrandsGroup.visible = r > 0.22 && destroyed < 0.75;
      rp.gooStrandsGroup.scale.setScalar(0.55 + r * 0.5);
      rp.innerMawMesh.scale.setScalar(0.65 + r * 0.35);
      rp.innerMawMesh.visible = destroyed < 0.85;

      if (regrow > 0.02 && destroyed < 0.5) {
        rp.intactSacMesh.visible = true;
        const rsScale = baseR * (0.28 + regrow * 0.77);
        rp.intactSacMesh.scale.set(rsScale, rsScale * 1.06, rsScale);
        rp.intactSacMesh.position.y = -baseR * 0.06 * (1 - regrow);
      } else {
        rp.intactSacMesh.visible = false;
      }

      rp.sacMat.emissive.copy(_sacEmissiveBase);
      rp.sacMat.emissiveIntensity = (0.72 + r * 0.55) * glow * (1 - destroyed * 0.96);
    }

    // Juicy crimson rupture mist + droplet splash burst right when the inflated sac bursts!
    if (pop > 0.001 && pop < 0.999) {
      rp.popVfxGroup.visible = true;
      const mistScale = 0.28 + Math.pow(pop, 0.55) * 1.45;
      rp.popMistMesh.scale.setScalar(mistScale);
      rp.popMistMesh.position.y = pop * 0.42;
      rp.popMistMat.opacity = Math.max(0, (1 - pop) * (1 - pop) * 0.78);
      rp.popDropletMat.opacity = Math.max(0, (1 - pop) * 0.95);
      for (let d = 0; d < rp.popDroplets.length; d++) {
        const drop = rp.popDroplets[d];
        const dist = 0.05 + Math.pow(pop, 0.62) * drop.speed * 1.05;
        drop.mesh.position.set(
          drop.dir.x * dist,
          drop.dir.y * dist - pop * pop * 0.24,
          drop.dir.z * dist
        );
        const ds = drop.baseScale * (1 - pop * 0.55);
        drop.mesh.scale.set(ds * 0.82, ds * 1.38, ds * 0.82);
      }
    } else {
      rp.popVfxGroup.visible = false;
    }
  }
}

// ============================================================================
// 2B. REUSABLE SPORE-TICK VOLATILE DETONATION BLAST VFX RIG
// ============================================================================

export interface SporeTickBlastVfxRig {
  root: THREE.Group;
  coreFlashMesh: THREE.Mesh;
  coreFlashMat: THREE.MeshBasicMaterial;
  plasmaShellMesh: THREE.Mesh;
  plasmaShellMat: THREE.MeshBasicMaterial;
  shockRingMesh: THREE.Mesh;
  shockRingMat: THREE.MeshBasicMaterial;
  tiltRingMesh: THREE.Mesh;
  tiltRingMat: THREE.MeshBasicMaterial;
  sporeClouds: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    dir: THREE.Vector3;
    speed: number;
    baseScale: number;
  }>;
  shards: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    rotSpeed: THREE.Vector3;
    baseScale: number;
  }>;
  ichorShardMat: THREE.MeshStandardMaterial;
  chitinShardMat: THREE.MeshStandardMaterial;
}

export function createSporeTickBlastVfx(): SporeTickBlastVfxRig {
  const root = new THREE.Group();
  root.name = 'spore_tick_blast_vfx';
  root.visible = false;

  const coreFlashMat = new THREE.MeshBasicMaterial({
    color: '#ffe0c8',
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const coreFlashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), coreFlashMat);
  root.add(coreFlashMesh);

  const plasmaShellMat = new THREE.MeshBasicMaterial({
    color: '#ff2b44',
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const plasmaShellMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.65, 1), plasmaShellMat);
  root.add(plasmaShellMesh);

  const shockRingMat = new THREE.MeshBasicMaterial({
    color: '#ff344e',
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shockRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.0, 36), shockRingMat);
  shockRingMesh.rotation.x = -Math.PI * 0.5;
  root.add(shockRingMesh);

  const tiltRingMat = new THREE.MeshBasicMaterial({
    color: '#ff6a38',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const tiltRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 32), tiltRingMat);
  tiltRingMesh.rotation.set(0.72, 0.35, 0.42);
  root.add(tiltRingMesh);

  const rand = makeSeededRand(4419);
  const cloudGeo = new THREE.DodecahedronGeometry(0.38, 1);
  const sporeClouds: SporeTickBlastVfxRig['sporeClouds'] = [];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const elev = -0.15 + rand() * 0.85;
    const dir = new THREE.Vector3(Math.cos(ang), elev, Math.sin(ang)).normalize();
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? '#e62e4d' : '#b81a3c',
      emissive: i % 3 === 0 ? '#ff3a28' : '#8a1228',
      emissiveIntensity: 0.9,
      roughness: 0.72,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(cloudGeo, mat);
    root.add(mesh);
    sporeClouds.push({
      mesh,
      mat,
      dir,
      speed: 0.95 + rand() * 1.15,
      baseScale: 0.65 + rand() * 0.65,
    });
  }

  const ichorShardMat = new THREE.MeshStandardMaterial({
    color: '#ff5244',
    emissive: '#ff2438',
    emissiveIntensity: 1.5,
    roughness: 0.18,
    transparent: true,
    opacity: 0.95,
  });
  const chitinShardMat = new THREE.MeshStandardMaterial({
    color: '#281720',
    emissive: '#420c18',
    emissiveIntensity: 0.35,
    roughness: 0.44,
    transparent: true,
    opacity: 0.96,
  });
  const ichorGeo = new THREE.SphereGeometry(0.068, 7, 6);
  const chitinGeo = new THREE.ConeGeometry(0.055, 0.22, 5);
  const shards: SporeTickBlastVfxRig['shards'] = [];
  for (let i = 0; i < 16; i++) {
    const isChitin = i % 3 === 0;
    const ang = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.32;
    const hSpeed = 2.2 + rand() * 3.4;
    const vSpeed = 1.6 + rand() * 3.2;
    const vel = new THREE.Vector3(Math.cos(ang) * hSpeed, vSpeed, Math.sin(ang) * hSpeed);
    const rotSpeed = new THREE.Vector3((rand() - 0.5) * 14, (rand() - 0.5) * 14, (rand() - 0.5) * 14);
    const mesh = new THREE.Mesh(isChitin ? chitinGeo : ichorGeo, isChitin ? chitinShardMat : ichorShardMat);
    root.add(mesh);
    shards.push({ mesh, vel, rotSpeed, baseScale: 0.72 + rand() * 0.65 });
  }

  return {
    root,
    coreFlashMesh,
    coreFlashMat,
    plasmaShellMesh,
    plasmaShellMat,
    shockRingMesh,
    shockRingMat,
    tiltRingMesh,
    tiltRingMat,
    sporeClouds,
    shards,
    ichorShardMat,
    chitinShardMat,
  };
}

const _blastColorFlash = new THREE.Color('#ffe8d2');
const _blastColorHot = new THREE.Color('#ff2d42');

/** Deterministically drives the volatile crimson spore-plasma blast VFX over normalized progress [0..1]. */
export function applySporeTickBlastVfx(
  vfx: SporeTickBlastVfxRig,
  blast01: number,
  worldOrigin?: THREE.Vector3
): void {
  if (blast01 <= 0.001 || blast01 >= 0.999) {
    vfx.root.visible = false;
    return;
  }
  vfx.root.visible = true;
  if (worldOrigin) {
    vfx.root.position.copy(worldOrigin);
  }
  const originY = vfx.root.position.y;
  const t = Math.max(0, Math.min(1, blast01));

  // 1. Blazing inner flash core (0.00 -> 0.26)
  const flashT = Math.min(1, t / 0.26);
  vfx.coreFlashMesh.visible = flashT < 0.99;
  const flashScale = 0.45 + Math.pow(flashT, 0.42) * 2.45;
  vfx.coreFlashMesh.scale.setScalar(flashScale);
  vfx.coreFlashMat.color.copy(_blastColorFlash).lerp(_blastColorHot, Math.min(1, flashT * 1.35));
  vfx.coreFlashMat.opacity = Math.max(0, Math.pow(1 - flashT, 1.8) * 0.96);

  // 2. Faceted crimson-orange plasma detonation dome (0.00 -> 0.46)
  const shellT = Math.min(1, t / 0.46);
  vfx.plasmaShellMesh.visible = shellT < 0.99;
  const shellScale = 0.38 + Math.pow(shellT, 0.48) * 2.65;
  vfx.plasmaShellMesh.scale.setScalar(shellScale);
  vfx.plasmaShellMesh.rotation.set(t * 2.1, t * 3.4, t * 1.2);
  vfx.plasmaShellMat.opacity = Math.max(0, Math.pow(1 - shellT, 1.55) * 0.72);

  // 3. Expanding horizontal & tilted crimson shockwave rings (0.00 -> 0.62)
  const ringT = Math.min(1, t / 0.62);
  vfx.shockRingMesh.visible = ringT < 0.99;
  vfx.tiltRingMesh.visible = ringT < 0.99;
  const ringR = 0.18 + Math.pow(ringT, 0.55) * 2.65;
  vfx.shockRingMesh.scale.setScalar(ringR);
  vfx.shockRingMat.opacity = Math.max(0, Math.pow(1 - ringT, 1.45) * 0.88);
  vfx.tiltRingMesh.scale.setScalar(ringR * 0.92);
  vfx.tiltRingMat.opacity = Math.max(0, Math.pow(1 - ringT, 1.55) * 0.74);

  // 4. 10 billowing translucent crimson-magenta volatile spore cloud puffs (0.04 -> 1.00)
  const cloudT = Math.max(0, Math.min(1, (t - 0.04) / 0.96));
  const cloudExpand = Math.pow(cloudT, 0.52);
  const cloudAlpha = cloudT < 0.18 ? cloudT / 0.18 : Math.pow(1 - (cloudT - 0.18) / 0.82, 1.35);
  for (let i = 0; i < vfx.sporeClouds.length; i++) {
    const c = vfx.sporeClouds[i];
    const dist = 0.12 + cloudExpand * c.speed * 1.45;
    const localY = c.dir.y * dist + cloudT * 0.88;
    const clampedLocalY = Math.max(-originY + 0.18, localY);
    c.mesh.position.set(c.dir.x * dist, clampedLocalY, c.dir.z * dist);
    const s = c.baseScale * (0.45 + cloudExpand * 1.42);
    c.mesh.scale.setScalar(s);
    c.mesh.rotation.set(t * 1.1 + i, t * 1.5 + i * 0.7, 0);
    c.mat.opacity = Math.max(0, cloudAlpha * 0.62);
    c.mat.emissiveIntensity = Math.max(0.15, (1 - cloudT) * 1.35);
  }

  // 5. 16 ballistic flying bio-ichor droplets & dark chitin shell shards (gravity -9.8 m/s², floor clamp >= 0.03m)
  const shardT = Math.min(1, t / 0.88);
  const simSec = shardT * 0.95;
  const shardFade = shardT < 0.65 ? 1 : Math.max(0, 1 - (shardT - 0.65) / 0.35);
  vfx.ichorShardMat.opacity = shardFade * 0.95;
  vfx.chitinShardMat.opacity = shardFade * 0.96;
  const showShards = shardT < 0.99;
  for (let i = 0; i < vfx.shards.length; i++) {
    const sh = vfx.shards[i];
    sh.mesh.visible = showShards;
    if (!showShards) continue;
    const rawY = sh.vel.y * simSec - 4.9 * simSec * simSec;
    const floorLocalY = -originY + 0.04;
    const y = rawY < floorLocalY ? floorLocalY + Math.abs(rawY - floorLocalY) * 0.18 : rawY;
    const drag = 1 - shardT * 0.22;
    sh.mesh.position.set(sh.vel.x * simSec * drag, y, sh.vel.z * simSec * drag);
    sh.mesh.rotation.set(
      sh.rotSpeed.x * simSec,
      sh.rotSpeed.y * simSec,
      sh.rotSpeed.z * simSec
    );
    sh.mesh.scale.setScalar(sh.baseScale * (0.55 + shardFade * 0.45));
  }
}

// ============================================================================
// 3. STUDIO TURNAROUND DIORAMA FACTORIES (?modelInspect=prop:tick_nest / prop:spore_tick)
// ============================================================================

function createVolcanicDioramaSlab(radius = 2.05, height = 0.28): THREE.Group {
  const g = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#1b2029',
    roughness: 0.48,
    metalness: 0.15,
    flatShading: true,
  });
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 1.05, height, 9), basaltMat);
  slab.position.y = -height * 0.5;
  slab.receiveShadow = true;
  g.add(slab);
  return g;
}

export interface TickNestStudioScenes {
  groundScaleSlot: THREE.Group;
  activeRuptureSlot: THREE.Group;
  cleanOrthoSlot: THREE.Group;
  activeRuptureRig: TickNestRig;
  cleanOrthoRig: TickNestRig;
}

export function createTickNestStudioScenes(): TickNestStudioScenes {
  const groundScaleSlot = new THREE.Group();
  groundScaleSlot.add(createVolcanicDioramaSlab(2.15, 0.3));
  const groundRig = createTickNestMesh({
    pose: 'dormant',
    mountMode: 'ground',
    includeScaleRunner: true,
    castShadows: true,
  });
  groundScaleSlot.add(groundRig.root);

  const activeRuptureSlot = new THREE.Group();
  const cliffWallMat = new THREE.MeshStandardMaterial({
    color: '#1b2029',
    roughness: 0.48,
    metalness: 0.15,
    flatShading: true,
  });
  const cliffSlab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.0, 0.55), cliffWallMat);
  cliffSlab.position.set(0, 1.55, -0.32);
  cliffSlab.receiveShadow = true;
  activeRuptureSlot.add(cliffSlab);

  const activeRuptureRig = createTickNestMesh({
    pose: 'spawning',
    mountMode: 'wall',
    includeEmergingTicks: true,
    castShadows: true,
  });
  activeRuptureRig.root.position.set(0, 1.55, -0.05);
  activeRuptureSlot.add(activeRuptureRig.root);

  const floorTick = createSporeTickMesh({ pose: 'pounce', scale: 0.85, castShadows: true });
  floorTick.root.position.set(0.95, 0, 1.25);
  floorTick.root.rotation.y = 0.55;
  activeRuptureSlot.add(floorTick.root);

  const cleanOrthoSlot = new THREE.Group();
  const cleanOrthoRig = createTickNestMesh({
    pose: 'ruptured',
    mountMode: 'ground',
    castShadows: true,
  });
  cleanOrthoSlot.add(cleanOrthoRig.root);

  return {
    groundScaleSlot,
    activeRuptureSlot,
    cleanOrthoSlot,
    activeRuptureRig,
    cleanOrthoRig,
  };
}

export interface SporeTickStudioScenes {
  idleScaleSlot: THREE.Group;
  detonatePounceSlot: THREE.Group;
  cleanOrthoSlot: THREE.Group;
  cleanOrthoRig: SporeTickRig;
}

export function createSporeTickStudioScenes(): SporeTickStudioScenes {
  const idleScaleSlot = new THREE.Group();
  idleScaleSlot.add(createVolcanicDioramaSlab(1.1, 0.16));
  const idleRig = createSporeTickMesh({
    pose: 'idle',
    includeScaleRunner: true,
    castShadows: true,
  });
  idleScaleSlot.add(idleRig.root);

  const detonatePounceSlot = new THREE.Group();
  const detRig = createSporeTickMesh({
    pose: 'detonate',
    castShadows: true,
  });
  detonatePounceSlot.add(detRig.root);

  const cleanOrthoSlot = new THREE.Group();
  const cleanOrthoRig = createSporeTickMesh({
    pose: 'idle',
    castShadows: true,
  });
  cleanOrthoSlot.add(cleanOrthoRig.root);

  return {
    idleScaleSlot,
    detonatePounceSlot,
    cleanOrthoSlot,
    cleanOrthoRig,
  };
}
