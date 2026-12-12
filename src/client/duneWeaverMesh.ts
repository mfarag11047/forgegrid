import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Dune-Weaver ("DW-097-X" // "BIO-08") — High-Detail Articulated 3D Desert Trapdoor Predator & Den
 *
 * Designed directly from `.agents/style-references/concept_dune_weaver.jpg` in Bungie's
 * Marathon (2025) "Graphic Realism" × Alien Xenofauna aesthetic:
 *  - Smooth, faceted sun-bleached sandstone-ivory & warm desert-ochre ceramic-chitin carapace plates
 *  - Matte charcoal-obsidian undershell, joints, and scythe-curved striking claws
 *  - High-contrast Safety Orange (#ff6a13) raptorial foreleg stripes, distal tibia cuffs & basal mandibles
 *  - Glowing Electric Bio-Teal (#18d8c0) 6-ocelli geometric eye cluster & pulsing detection web-tendrils
 *  - Iconic Cyclocosmia-inspired 3-tier concentric octagonal sandstone plug-shield abdomen
 *  - Rear-hinged cracked sandstone trapdoor den (`doorHingePivot`) + 12 translucent radial web-tendrils
 *
 * Every limb, joint, fang, pedipalp, spinneret, abdomen, trapdoor hinge, and web-tendril pulse
 * is cleanly segmented onto independent pivots ready for walking, attack, and door-opening animations.
 */

export const DUNE_WEAVER_CONSTANTS = {
  LEG_COUNT: 8,
  LEG_SPAN_M: 3.4,
  STANDING_BODY_Y: 0.72,
  AMBUSH_BODY_Y: 0.84,
  DEN_LID_RADIUS: 1.14,
  DEN_SHAFT_RADIUS: 1.0,
  DEN_MOUND_RADIUS: 4.45,
  WEB_TENDRIL_COUNT: 12,
  WEB_RADIUS_M: 4.25,
} as const;

export type DuneWeaverPosePreset = 'standing' | 'ambush' | 'burrow_peek';

export type DuneWeaverBiomeVariant = 'sandstone' | 'terracotta' | 'pale_blush' | 'amber_ochre';

interface DuneWeaverPalette {
  carapaceStops: [string, string, string, string];
  carapaceFallback: string;
  plugStops: [string, string, string, string];
  plugFallback: string;
  plugGroove: string;
  plugMidFill: string;
  plugInnerFill: string;
  plugCenterFill: string;
  lidStops: [string, string, string, string];
  lidFallback: string;
  lidCrack: string;
  lidUnder: string;
  sandStops: [string, string, string, string];
  sandFallback: string;
  rimSide: string;
  darkUnder: string;
}

const DUNE_WEAVER_PALETTES: Record<DuneWeaverBiomeVariant, DuneWeaverPalette> = {
  // Default Studio Concept Sheet Sandstone (unchanged!)
  sandstone: {
    carapaceStops: ['#e4cea8', '#cfb082', '#b08659', '#7c5838'],
    carapaceFallback: '#d2b486',
    plugStops: ['#e3cca4', '#c69f6e', '#936a42', '#4f3622'],
    plugFallback: '#c9a674',
    plugGroove: '#3d2817',
    plugMidFill: 'rgba(218, 184, 134, 0.42)',
    plugInnerFill: '#d6b482',
    plugCenterFill: '#e4cea6',
    lidStops: ['#dfc79f', '#c6a273', '#9a7449', '#5a3f26'],
    lidFallback: '#d2b284',
    lidCrack: 'rgba(42, 26, 15, 0.72)',
    lidUnder: '#c4cfc9',
    sandStops: ['#c8a678', '#d8bc91', '#c7a476', '#9e7a4f'],
    sandFallback: '#d4b587',
    rimSide: '#a88154',
    darkUnder: '#2a221d',
  },
  // NW Terracotta Dune Desert (`dune_desert`) — calibrated to live rendered burnt terracotta-sienna dunes
  terracotta: {
    carapaceStops: ['#ab683c', '#91522b', '#733e1e', '#4b2712'],
    carapaceFallback: '#91522b',
    plugStops: ['#a66338', '#894c26', '#673619', '#3b1e0d'],
    plugFallback: '#894c26',
    plugGroove: '#2d1609',
    plugMidFill: 'rgba(154, 88, 46, 0.44)',
    plugInnerFill: '#98562d',
    plugCenterFill: '#b06d40',
    lidStops: ['#9f5e34', '#894e29', '#6d3c1e', '#452411'],
    lidFallback: '#894e29',
    lidCrack: 'rgba(38, 18, 8, 0.78)',
    lidUnder: '#b8a08f',
    sandStops: ['#864d28', '#96582f', '#834a26', '#65381c'],
    sandFallback: '#92552d',
    rimSide: '#703f20',
    darkUnder: '#261711',
  },
  // SE Pale-Sand Rocky Desert (`rocky_desert`) — calibrated to live rendered warm pale sandy-khaki limestone plains
  pale_blush: {
    carapaceStops: ['#bab298', '#a59c80', '#898067', '#5a5443'],
    carapaceFallback: '#a59c80',
    plugStops: ['#b7af95', '#9f967b', '#7f7760', '#484437'],
    plugFallback: '#9f967b',
    plugGroove: '#2f3234',
    plugMidFill: 'rgba(166, 158, 132, 0.44)',
    plugInnerFill: '#aba287',
    plugCenterFill: '#c0b89e',
    lidStops: ['#b2aa90', '#9f967c', '#827a63', '#534e40'],
    lidFallback: '#9f967c',
    lidCrack: 'rgba(40, 42, 44, 0.74)',
    lidUnder: '#bcc4c2',
    sandStops: ['#9b9277', '#a9a085', '#978e73', '#78705a'],
    sandFallback: '#a49b80',
    rimSide: '#7d755f',
    darkUnder: '#272a2e',
  },
  // SE Amber Spire Canyon (`amber_canyon`) — warm golden-amber sandstone benches
  amber_ochre: {
    carapaceStops: ['#cfa36a', '#b68549', '#916330', '#5b3b1b'],
    carapaceFallback: '#b68549',
    plugStops: ['#ce9f64', '#ae7d43', '#7f5427', '#422a13'],
    plugFallback: '#ae7d43',
    plugGroove: '#33200f',
    plugMidFill: 'rgba(196, 146, 86, 0.44)',
    plugInnerFill: '#c08f53',
    plugCenterFill: '#d6ab72',
    lidStops: ['#c7995f', '#ad7d45', '#875d2f', '#4f3418'],
    lidFallback: '#ad7d45',
    lidCrack: 'rgba(42, 26, 12, 0.74)',
    lidUnder: '#cfc5b4',
    sandStops: ['#b2834b', '#c29258', '#ae7f48', '#896033'],
    sandFallback: '#c29258',
    rimSide: '#8a6134',
    darkUnder: '#2b2118',
  },
};

export interface DuneWeaverLegRig {
  index: number;
  side: -1 | 1;
  pairIndex: 0 | 1 | 2 | 3;
  hipOffset: THREE.Vector3;
  coxaLen: number;
  femurLen: number;
  tibiaLen: number;
  clawLen: number;
  defaultFootPos: THREE.Vector3;
  hipYawPivot: THREE.Group;
  coxaPivot: THREE.Group;
  femurPivot: THREE.Group;
  kneePivot: THREE.Group;
  anklePivot: THREE.Group;
  clawTipAnchor: THREE.Object3D;
}

export interface DuneWeaverRig {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  cephalothoraxGroup: THREE.Group;
  abdomenPivot: THREE.Group;
  spinneretL: THREE.Group;
  spinneretR: THREE.Group;
  mandibleLeftPivot: THREE.Group;
  mandibleRightPivot: THREE.Group;
  fangLeftPivot: THREE.Group;
  fangRightPivot: THREE.Group;
  pedipalpLeftPivot: THREE.Group;
  pedipalpRightPivot: THREE.Group;
  legs: DuneWeaverLegRig[];
  eyeGlowMat: THREE.MeshStandardMaterial;
  orangeAccentMat: THREE.MeshStandardMaterial;
}

export interface DuneWeaverPoseOverrides {
  bodyY?: number;
  bodyOffsetZ?: number;
  bodyPitch?: number;
  bodyRoll?: number;
  bodyYaw?: number;
  abdomenPitch?: number;
  abdomenYaw?: number;
  mandibleSpread?: number;
  mandiblePitch?: number;
  fangBite?: number;
  pedipalpSpread?: number;
  spinneretTwitch?: number;
  eyeEmissive?: number;
  /** Optional world/root-space claw-tip target positions per leg (null/undefined keeps default standing foot) */
  legFootTargets?: Array<{ x: number; y: number; z: number } | undefined>;
  /** Optional additive ankle/claw pitch offsets (radians) applied on top of analytical IK per leg */
  legClawPitchOffsets?: Array<number | undefined>;
  /** Optional direct manual joint angles for raised raptorial strike / lunge poses */
  legManualAngles?: Array<
    | {
        hipYaw: number;
        femurZ: number;
        kneeZ: number;
        ankleZ: number;
      }
    | undefined
  >;
}

export interface DuneWeaverTendrilRig {
  index: number;
  azimuth: number;
  group: THREE.Group;
  silkMat: THREE.MeshStandardMaterial;
  pulseMat: THREE.MeshStandardMaterial;
  pulseRings: THREE.Mesh[];
  pulseRingMats: THREE.MeshStandardMaterial[];
}

export interface DuneWeaverDenRig {
  root: THREE.Group;
  sandMoundGroup: THREE.Group;
  burrowShaftGroup: THREE.Group;
  doorHingePivot: THREE.Group;
  doorLidGroup: THREE.Group;
  tendrils: DuneWeaverTendrilRig[];
  bridgeWebGroup: THREE.Group;
  peekingEyesGroup: THREE.Group;
  peekingEyesMat: THREE.MeshStandardMaterial;
}

export interface DuneWeaverDenPoseOptions {
  /** 0 = flush camouflaged closed, ~0.14 = cracked eye-peek slit (Panel 01), 1.0 = flung wide open (Panel 02) */
  doorOpen01: number;
  /** 0..1 global ambient Bio-Teal tendril shimmer intensity */
  tendrilAlert01?: number;
  /** Optional specific tendril index (0..11) actively triggered by a Runner's footstep */
  triggeredTendrilIndex?: number;
  /** Optional 0..1 inward travelling Bio-Teal signal wave racing from outer ring (3) -> burrow lip ring (0) */
  pulseWave01?: number;
  /** Optional micro-shudder tremor (radians) rattling the trapdoor lid right before eruption */
  lidVibration?: number;
  /** Show glowing Bio-Teal eyes peering from the dark slit inside the den */
  showPeekingEyes?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// =========================================================================
// 1. CACHED PROCEDURAL MARATHON XENOFAUNA TEXTURES (BROWSER & NODE SAFE)
// =========================================================================

const carapaceTexCache = new Map<DuneWeaverBiomeVariant, THREE.CanvasTexture | null>();
const plugShieldTexCache = new Map<DuneWeaverBiomeVariant, THREE.CanvasTexture | null>();
const trapdoorTexCache = new Map<DuneWeaverBiomeVariant, THREE.CanvasTexture | null>();
const sandPadTexCache = new Map<DuneWeaverBiomeVariant, THREE.CanvasTexture | null>();

function getCarapaceSandstoneTexture(variant: DuneWeaverBiomeVariant): THREE.CanvasTexture | null {
  if (carapaceTexCache.has(variant)) return carapaceTexCache.get(variant) ?? null;
  if (typeof document === 'undefined') {
    carapaceTexCache.set(variant, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    carapaceTexCache.set(variant, null);
    return null;
  }

  const pal = DUNE_WEAVER_PALETTES[variant];
  // Smooth biome-matched ceramic-chitin carapace gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, pal.carapaceStops[0]);
  grad.addColorStop(0.35, pal.carapaceStops[1]);
  grad.addColorStop(0.72, pal.carapaceStops[2]);
  grad.addColorStop(1.0, pal.carapaceStops[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Clean subtle geometric facet shading bands (Marathon graphic-realism bevel feel)
  for (let i = 0; i < 8; i++) {
    const x = i * 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 245, 224, 0.08)' : 'rgba(42, 26, 14, 0.08)';
    ctx.fillRect(x, 0, 64, 512);
  }

  // Crisp botanical-chitin plate seam lines
  ctx.strokeStyle = 'rgba(46, 30, 18, 0.32)';
  ctx.lineWidth = 3;
  for (let y = 96; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Faint clean mineral specular highlight along crest center
  const crest = ctx.createLinearGradient(180, 0, 332, 0);
  crest.addColorStop(0.0, 'rgba(255,248,232,0)');
  crest.addColorStop(0.5, 'rgba(255,248,232,0.22)');
  crest.addColorStop(1.0, 'rgba(255,248,232,0)');
  ctx.fillStyle = crest;
  ctx.fillRect(180, 0, 152, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  carapaceTexCache.set(variant, tex);
  return tex;
}

function getPlugShieldTexture(variant: DuneWeaverBiomeVariant): THREE.CanvasTexture | null {
  if (plugShieldTexCache.has(variant)) return plugShieldTexCache.get(variant) ?? null;
  if (typeof document === 'undefined') {
    plugShieldTexCache.set(variant, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    plugShieldTexCache.set(variant, null);
    return null;
  }

  const pal = DUNE_WEAVER_PALETTES[variant];
  const cx = 256;
  const cy = 256;
  const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, 256);
  bg.addColorStop(0.0, pal.plugStops[0]);
  bg.addColorStop(0.58, pal.plugStops[1]);
  bg.addColorStop(0.88, pal.plugStops[2]);
  bg.addColorStop(1.0, pal.plugStops[3]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Panel 03's iconic 3-tier concentric octagonal/hexagonal carved geometric armor shield rings!
  const drawPoly = (r: number, sides: number, strokeW: number, fill: string | null, stroke: string) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };

  // Radial plate fissure grooves between outer rings
  ctx.strokeStyle = pal.plugGroove;
  ctx.lineWidth = 7;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
    ctx.lineTo(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
    ctx.stroke();

    // Subtle crisp bevel highlight beside each radial groove
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a + 0.03) * 88, cy + Math.sin(a + 0.03) * 88);
    ctx.lineTo(cx + Math.cos(a + 0.03) * 234, cy + Math.sin(a + 0.03) * 234);
    ctx.stroke();
    ctx.strokeStyle = pal.plugGroove;
    ctx.lineWidth = 7;
  }

  drawPoly(236, 8, 12, null, pal.plugGroove);
  drawPoly(174, 8, 10, pal.plugMidFill, pal.plugGroove);
  drawPoly(114, 8, 9, pal.plugInnerFill, pal.plugGroove);
  drawPoly(62, 6, 7, pal.plugCenterFill, pal.plugGroove);

  // Crisp inner highlight bevel on central hexagon
  drawPoly(52, 6, 2.5, null, 'rgba(255, 246, 224, 0.52)');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  plugShieldTexCache.set(variant, tex);
  return tex;
}

function getTrapdoorCrustTexture(variant: DuneWeaverBiomeVariant): THREE.CanvasTexture | null {
  if (trapdoorTexCache.has(variant)) return trapdoorTexCache.get(variant) ?? null;
  if (typeof document === 'undefined') {
    trapdoorTexCache.set(variant, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    trapdoorTexCache.set(variant, null);
    return null;
  }

  const pal = DUNE_WEAVER_PALETTES[variant];
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  grad.addColorStop(0.0, pal.lidStops[0]);
  grad.addColorStop(0.65, pal.lidStops[1]);
  grad.addColorStop(0.92, pal.lidStops[2]);
  grad.addColorStop(1.0, pal.lidStops[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle baked desert slab crack fissures matching Panel 01's cracked sandstone trapdoor lid
  const cracks: Array<Array<[number, number]>> = [
    [
      [256, 256],
      [310, 195],
      [390, 175],
      [485, 205],
    ],
    [
      [256, 256],
      [205, 185],
      [145, 120],
      [85, 85],
    ],
    [
      [256, 256],
      [230, 340],
      [275, 420],
      [260, 496],
    ],
    [
      [256, 256],
      [155, 285],
      [62, 330],
    ],
    [
      [310, 195],
      [355, 110],
      [395, 48],
    ],
  ];
  for (const pts of cracks) {
    ctx.strokeStyle = pal.lidCrack;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 240, 212, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x + 3, y - 3) : ctx.lineTo(x + 3, y - 3)));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  trapdoorTexCache.set(variant, tex);
  return tex;
}

function getSandPadTexture(variant: DuneWeaverBiomeVariant): THREE.CanvasTexture | null {
  if (sandPadTexCache.has(variant)) return sandPadTexCache.get(variant) ?? null;
  if (typeof document === 'undefined') {
    sandPadTexCache.set(variant, null);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    sandPadTexCache.set(variant, null);
    return null;
  }

  const pal = DUNE_WEAVER_PALETTES[variant];
  const grad = ctx.createRadialGradient(256, 256, 48, 256, 256, 256);
  grad.addColorStop(0.0, pal.sandStops[0]);
  grad.addColorStop(0.42, pal.sandStops[1]);
  grad.addColorStop(0.84, pal.sandStops[2]);
  grad.addColorStop(1.0, pal.sandStops[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle clean wind-blown desert sand ripples (graphic-realism styling, zero noisy dirt)
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 242, 214, 0.16)' : 'rgba(92, 64, 34, 0.12)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const wy = y + Math.sin(x * 0.022 + i * 0.6) * 8;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sandPadTexCache.set(variant, tex);
  return tex;
}

// =========================================================================
// 2. SCULPTED CUSTOM 3D PART BUILDERS
// =========================================================================

/**
 * Builds a tapered, faceted 6-sided ceramic-chitin leg segment extending along local +X from 0 -> length.
 * Optionally paints crisp Safety-Orange (#ff6a13) graphic accent stripes or a bold distal orange armor cuff!
 */
function createArmoredLegSegment(
  length: number,
  rStart: number,
  rMid: number,
  rEnd: number,
  sandMat: THREE.Material,
  darkMat: THREE.Material,
  orangeMat: THREE.Material,
  opts: { distalOrangeCuff?: boolean; femurStripes?: boolean; castShadows: boolean }
): THREE.Group {
  const g = new THREE.Group();

  // Lathe revolves around +Y, then rotates -90° around Z so segment extends cleanly along +X (0 -> length)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rStart * 0.86, 0),
    new THREE.Vector2(rStart * 1.04, length * 0.08),
    new THREE.Vector2(rMid, length * 0.42),
    new THREE.Vector2(rMid * 0.94, length * 0.7),
    new THREE.Vector2(rEnd * 1.06, length * 0.92),
    new THREE.Vector2(rEnd * 0.86, length),
  ];
  const coreGeo = new THREE.LatheGeometry(pts, 6);
  coreGeo.rotateZ(-Math.PI / 2);

  if (opts.distalOrangeCuff) {
    // Upper 62% sandstone-ochre armor, lower 38% bold Safety-Orange distal cuff (Panels 02 & 03!)
    const upperPts = [
      new THREE.Vector2(rStart * 0.86, 0),
      new THREE.Vector2(rStart * 1.04, length * 0.08),
      new THREE.Vector2(rMid, length * 0.42),
      new THREE.Vector2(lerp(rMid, rEnd, 0.55), length * 0.62),
    ];
    const upperGeo = new THREE.LatheGeometry(upperPts, 6);
    upperGeo.rotateZ(-Math.PI / 2);
    const upperMesh = new THREE.Mesh(upperGeo, sandMat);
    upperMesh.castShadow = opts.castShadows;
    upperMesh.receiveShadow = true;
    g.add(upperMesh);

    const cuffPts = [
      new THREE.Vector2(lerp(rMid, rEnd, 0.52) * 1.06, length * 0.60),
      new THREE.Vector2(lerp(rMid, rEnd, 0.68) * 1.09, length * 0.72),
      new THREE.Vector2(rEnd * 1.12, length * 0.93),
      new THREE.Vector2(rEnd * 0.9, length),
    ];
    const cuffGeo = new THREE.LatheGeometry(cuffPts, 6);
    cuffGeo.rotateZ(-Math.PI / 2);
    const cuffMesh = new THREE.Mesh(cuffGeo, orangeMat);
    cuffMesh.castShadow = opts.castShadows;
    cuffMesh.receiveShadow = true;
    g.add(cuffMesh);
  } else {
    const mainMesh = new THREE.Mesh(coreGeo, sandMat);
    mainMesh.castShadow = opts.castShadows;
    mainMesh.receiveShadow = true;
    g.add(mainMesh);
  }

  // Dark obsidian ventral keel ridge along underside (-Y) for crisp Marathon contrast
  const keel = new THREE.Mesh(
    new THREE.BoxGeometry(length * 0.82, Math.min(rStart, rEnd) * 0.55, Math.min(rStart, rEnd) * 0.72),
    darkMat
  );
  keel.position.set(length * 0.5, -rMid * 0.52, 0);
  keel.castShadow = opts.castShadows;
  g.add(keel);

  // Subtle raised beveled dorsal armor crest along top (+Y)
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(length * 0.7, rMid * 0.34, rMid * 0.62),
    sandMat
  );
  crest.position.set(length * 0.48, rMid * 0.62, 0);
  crest.castShadow = opts.castShadows;
  g.add(crest);

  // Signature Panel 02/04 Safety-Orange graphic warning bands on raptorial front femurs
  if (opts.femurStripes) {
    for (const frac of [0.36, 0.62]) {
      const bandR = lerp(rStart, rEnd, frac) * 1.05;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(bandR, bandR * 0.98, length * 0.11, 6), orangeMat);
      band.rotation.z = -Math.PI / 2;
      band.position.x = length * frac;
      band.castShadow = opts.castShadows;
      g.add(band);
    }
  }

  return g;
}

/**
 * Builds a sleek double-lipped dark-obsidian & tan arachnid joint knuckle centered at (0, 0, 0).
 */
function createArachnidJointKnuckle(
  radius: number,
  darkMat: THREE.Material,
  sandMat: THREE.Material,
  orangeMat: THREE.Material | null,
  castShadows: boolean
): THREE.Group {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.08, 12, 10), darkMat);
  ball.scale.set(1.12, 1.04, 1.0);
  ball.castShadow = castShadows;
  g.add(ball);

  // Raised beveled kneecap shield plate on top (+Y)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 1.05, radius * 0.45, 6), sandMat);
  cap.position.set(0, radius * 0.52, 0);
  cap.castShadow = castShadows;
  g.add(cap);

  if (orangeMat) {
    const accent = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.96, radius * 0.14, 6, 10), orangeMat);
    accent.rotation.y = Math.PI * 0.5;
    g.add(accent);
  }
  return g;
}

/**
 * Builds a curved, razor-tapered glossy obsidian-black scythe strike claw (`tarsus`)
 * anchored at (0, 0, 0) sweeping gracefully outward to `(clawLen * 0.44, -clawLen * 0.90, 0)`
 * so all 8 black scythe claws read crisply in Dorsal & Lateral views while landing at exact y = 0.000m!
 */
function createCurvedScytheClaw(
  clawLen: number,
  baseRadius: number,
  obsidianMat: THREE.Material,
  orangeMat: THREE.Material,
  castShadows: boolean
): { group: THREE.Group; tipOffset: THREE.Vector3 } {
  const g = new THREE.Group();
  const outX = clawLen * 0.44;
  const dropY = clawLen * 0.9;
  const tipOffset = new THREE.Vector3(outX, -dropY, 0);

  // Crisp ankle collar rim
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRadius * 1.16, baseRadius * 1.04, clawLen * 0.14, 6),
    orangeMat
  );
  collar.position.set(outX * 0.08, -dropY * 0.04, 0);
  collar.rotation.z = 0.42;
  collar.castShadow = castShadows;
  g.add(collar);

  // Sleek outward-sweeping curved scythe blade tapering to a sharp obsidian point at `tipOffset`
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(outX * 0.56, -dropY * 0.28, 0),
    new THREE.Vector3(outX * 0.92, -dropY * 0.64, 0),
    tipOffset.clone(),
  ]);
  const segs = 7;
  for (let s = 0; s < segs; s++) {
    const t0 = s / segs;
    const t1 = (s + 1) / segs;
    const p0 = curve.getPoint(t0);
    const p1 = curve.getPoint(t1);
    const segVec = new THREE.Vector3().subVectors(p1, p0);
    const segLen = segVec.length();
    const r0 = baseRadius * (1 - t0 * 0.8);
    const r1 = Math.max(0.008, baseRadius * (1 - t1 * 0.94));
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, segLen * 1.08, 6), obsidianMat);
    cyl.position.copy(p0).add(p1).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), segVec.clone().normalize());
    cyl.castShadow = castShadows;
    g.add(cyl);
  }

  return { group: g, tipOffset };
}

/**
 * Builds Panel 03 & Panel 04's sleek, forward-sloping diamond desert-sandstone Cephalothorax (`Prosoma`)
 * (distinctly narrower than the grand plug-shield abdomen) with 100% unobstructed 8-ocelli glowing Bio-Teal eyes!
 */
function createCephalothoraxAssembly(
  carapaceMat: THREE.Material,
  darkMat: THREE.Material,
  eyeGlowMat: THREE.MeshStandardMaterial,
  castShadows: boolean
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'cephalothorax';

  // 1. Matte charcoal-obsidian ventral sternum base
  const sternum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.28, 8), darkMat);
  sternum.scale.set(1.04, 1.0, 1.32);
  sternum.position.set(0, -0.05, 0.02);
  sternum.castShadow = castShadows;
  sternum.receiveShadow = true;
  g.add(sternum);

  // 2. Sleek diamond-shield faceted dorsal carapace roof sloping cleanly DOWNWARD toward the front brow!
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.56); // Pointed front brow apex (+Z after rotation)
  shieldShape.lineTo(0.34, 0.26);
  shieldShape.lineTo(0.4, -0.06);
  shieldShape.lineTo(0.3, -0.4);
  shieldShape.lineTo(0, -0.52); // Narrow waist join toward plug-shield abdomen
  shieldShape.lineTo(-0.3, -0.4);
  shieldShape.lineTo(-0.4, -0.06);
  shieldShape.lineTo(-0.34, 0.26);
  shieldShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.055,
    bevelSegments: 2,
  });
  roofGeo.rotateX(Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, carapaceMat);
  roofMesh.position.set(0, 0.34, 0.0);
  roofMesh.rotation.x = 0.24; // Slopes smoothly downward toward the front eyes & mandibles (Panel 03 Lateral & Panel 04!)
  roofMesh.castShadow = castShadows;
  roofMesh.receiveShadow = true;
  g.add(roofMesh);

  // 3. Sculpted centerline angular dorsal ridge & V-nose prow (Panel 04 HEAD & MANDIBLES!)
  const ridgeGeo = new THREE.CylinderGeometry(0.04, 0.19, 0.94, 4);
  ridgeGeo.rotateX(Math.PI / 2);
  ridgeGeo.rotateZ(Math.PI / 4);
  const ridgeMesh = new THREE.Mesh(ridgeGeo, carapaceMat);
  ridgeMesh.scale.set(1.2, 0.58, 1.0);
  ridgeMesh.position.set(0, 0.34, 0.02);
  ridgeMesh.rotation.x = 0.26;
  ridgeMesh.castShadow = castShadows;
  g.add(ridgeMesh);

  // 4. Clean dark obsidian front eye-socket face plate sitting proudly IN FRONT of the sloped brow
  const eyeFacePlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.1), darkMat);
  eyeFacePlate.position.set(0, 0.11, 0.56);
  eyeFacePlate.rotation.x = -0.18;
  g.add(eyeFacePlate);

  // Angular sandstone V-nose bridge separating the left & right Bio-Teal eye clusters (Panel 04!)
  const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), carapaceMat);
  noseBridge.position.set(0, 0.14, 0.61);
  noseBridge.rotation.set(Math.PI * 0.82, Math.PI * 0.25, 0);
  g.add(noseBridge);

  // 5. 8 Glossy Glowing Electric Bio-Teal (#18d8c0) Ocelli Eyes — 100% unobstructed on the angled brow!
  const eyeSpecs: Array<[number, number, number, number]> = [
    // [x, y, z, radius]
    [-0.088, 0.135, 0.635, 0.048], // Left Large Primary Front Median Eye
    [0.088, 0.135, 0.635, 0.048], // Right Large Primary Front Median Eye
    [-0.175, 0.155, 0.615, 0.038], // Left Medium Outer-Front Eye
    [0.175, 0.155, 0.615, 0.038], // Right Medium Outer-Front Eye
    [-0.245, 0.135, 0.58, 0.029], // Left Lateral Sensor Eye
    [0.245, 0.135, 0.58, 0.029], // Right Lateral Sensor Eye
    [-0.125, 0.068, 0.63, 0.026], // Left Lower Secondary Ocellus
    [0.125, 0.068, 0.63, 0.026], // Right Lower Secondary Ocellus
  ];
  for (const [ex, ey, ez, er] of eyeSpecs) {
    const rim = new THREE.Mesh(new THREE.SphereGeometry(er * 1.26, 10, 8), darkMat);
    rim.scale.set(1.0, 1.0, 0.42);
    rim.position.set(ex, ey, ez - 0.014);
    g.add(rim);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 10), eyeGlowMat);
    lens.scale.set(1.0, 1.0, 0.92);
    lens.position.set(ex, ey, ez);
    g.add(lens);
  }

  return g;
}

/**
 * Builds Panel 03's iconic grand Cyclocosmia-inspired Armored Plug-Shield Abdomen (`Opisthosoma`) —
 * clearly wider and heavier than the sleek diamond cephalothorax, crowned by a 3-tier concentric octagonal shield!
 */
function createPlugShieldAbdomen(
  carapaceMat: THREE.Material,
  plugShieldMat: THREE.Material,
  darkMat: THREE.Material,
  castShadows: boolean
): { abdomenPivot: THREE.Group; spinneretL: THREE.Group; spinneretR: THREE.Group } {
  const abdomenPivot = new THREE.Group();
  abdomenPivot.name = 'abdomen_pivot';

  // Narrow waist pedicel joining cephalothorax -> abdomen cleanly
  const pedicel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.24, 8), darkMat);
  pedicel.rotation.x = Math.PI / 2;
  pedicel.position.set(0, 0.02, -0.06);
  abdomenPivot.add(pedicel);

  // Grand bulbous matte charcoal-ochre armored underside (width ~1.30m, length ~1.54m — dominates rear half!)
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), darkMat);
  belly.scale.set(0.96, 0.76, 1.14);
  belly.position.set(0, 0.05, -0.92);
  belly.castShadow = castShadows;
  belly.receiveShadow = true;
  abdomenPivot.add(belly);

  // Lateral overlapping sandstone belly rib plates (Panel 03 Lateral Elevation!)
  for (let r = 0; r < 4; r++) {
    const t = r / 3;
    const plateR = 0.65 - Math.abs(t - 0.42) * 0.18;
    const band = new THREE.Mesh(new THREE.TorusGeometry(plateR, 0.08, 6, 12, Math.PI * 1.15), carapaceMat);
    band.rotation.z = -Math.PI * 0.075;
    band.position.set(0, 0.06, -0.46 - r * 0.28);
    band.scale.set(1.0, 0.78, 1.0);
    band.castShadow = castShadows;
    abdomenPivot.add(band);
  }

  // Iconic Grand 3-Tier Concentric Octagonal Sandstone Plug-Shield Crown on top/rear of abdomen!
  const shieldCrown = new THREE.Group();
  shieldCrown.position.set(0, 0.41, -0.94);
  shieldCrown.rotation.x = -0.22; // Tilted slightly rearward like Panel 03 Lateral Elevation
  abdomenPivot.add(shieldCrown);

  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.18, 8), plugShieldMat);
  tier1.scale.set(0.95, 1.0, 1.12);
  tier1.castShadow = castShadows;
  tier1.receiveShadow = true;
  shieldCrown.add(tier1);

  const seam1 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.04, 8), darkMat);
  seam1.scale.set(0.95, 1.0, 1.12);
  seam1.position.y = 0.095;
  shieldCrown.add(seam1);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.54, 0.12, 8), plugShieldMat);
  tier2.scale.set(0.95, 1.0, 1.1);
  tier2.position.y = 0.12;
  tier2.castShadow = castShadows;
  shieldCrown.add(tier2);

  const seam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.035, 6), darkMat);
  seam2.scale.set(0.95, 1.0, 1.1);
  seam2.position.y = 0.185;
  shieldCrown.add(seam2);

  const tier3 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.09, 6), carapaceMat);
  tier3.scale.set(0.95, 1.0, 1.08);
  tier3.position.y = 0.21;
  tier3.castShadow = castShadows;
  shieldCrown.add(tier3);

  // Twin articulated posterior silk spinnerets
  const makeSpinneret = (side: -1 | 1): THREE.Group => {
    const sp = new THREE.Group();
    sp.name = side < 0 ? 'spinneret_left' : 'spinneret_right';
    sp.position.set(side * 0.13, -0.1, -1.66);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 6), darkMat);
    cone.rotation.x = -Math.PI * 0.56;
    cone.position.z = -0.11;
    sp.add(cone);
    abdomenPivot.add(sp);
    return sp;
  };
  const spinneretL = makeSpinneret(-1);
  const spinneretR = makeSpinneret(1);

  return { abdomenPivot, spinneretL, spinneretR };
}

/**
 * Builds Panel 04's articulated Safety-Orange Chelicerae + Glossy Obsidian Curved Fangs + Cyan Venom-Silk strands!
 */
function createMandibleSide(
  side: -1 | 1,
  orangeMat: THREE.Material,
  obsidianMat: THREE.Material,
  silkGlowMat: THREE.Material,
  castShadows: boolean
): { mandiblePivot: THREE.Group; fangPivot: THREE.Group } {
  const mandiblePivot = new THREE.Group();
  mandiblePivot.name = side < 0 ? 'mandible_left' : 'mandible_right';

  // Curved Safety-Orange basal chelicerae segment (Panel 04 HEAD & MANDIBLES!)
  const basalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.05, -0.06, 0.16),
    new THREE.Vector3(side * 0.09, -0.18, 0.26),
  ]);
  const basalMesh = new THREE.Mesh(new THREE.TubeGeometry(basalCurve, 8, 0.078, 8, false), orangeMat);
  basalMesh.castShadow = castShadows;
  mandiblePivot.add(basalMesh);

  // Dark joint collar between orange basal segment and obsidian fang
  const collar = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 8), obsidianMat);
  collar.position.set(side * 0.09, -0.18, 0.26);
  mandiblePivot.add(collar);

  // Independently articulated curved glossy obsidian-black strike fang!
  const fangPivot = new THREE.Group();
  fangPivot.name = side < 0 ? 'fang_left' : 'fang_right';
  fangPivot.position.set(side * 0.09, -0.18, 0.26);
  mandiblePivot.add(fangPivot);

  const fangCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.03, -0.14, 0.10),
    new THREE.Vector3(-side * 0.04, -0.27, 0.06),
    new THREE.Vector3(-side * 0.10, -0.32, -0.02),
  ]);
  for (let s = 0; s < 5; s++) {
    const p0 = fangCurve.getPoint(s / 5);
    const p1 = fangCurve.getPoint((s + 1) / 5);
    const v = new THREE.Vector3().subVectors(p1, p0);
    const r0 = 0.062 * (1 - (s / 5) * 0.72);
    const r1 = Math.max(0.008, 0.062 * (1 - ((s + 1) / 5) * 0.92));
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, v.length() * 1.12, 7), obsidianMat);
    seg.position.copy(p0).add(p1).multiplyScalar(0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().normalize());
    seg.castShadow = castShadows;
    fangPivot.add(seg);
  }

  // Subtle translucent Bio-Teal venom-silk droplet thread hanging from fang tip (Panel 04!)
  const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.003, 0.16, 5), silkGlowMat);
  drip.position.set(-side * 0.05, -0.37, 0.03);
  fangPivot.add(drip);

  return { mandiblePivot, fangPivot };
}

// =========================================================================
// 3. MAIN ARTICULATED DUNE-WEAVER ARACHNID BUILDER
// =========================================================================

export interface CreateDuneWeaverOptions {
  pose?: DuneWeaverPosePreset;
  scale?: number;
  castShadows?: boolean;
  /** Biome carapace variant matching desert ground sand ('sandstone' studio default, 'terracotta', 'pale_blush', 'amber_ochre') */
  variant?: DuneWeaverBiomeVariant;
}

export function createDuneWeaverMesh(opts: CreateDuneWeaverOptions = {}): DuneWeaverRig {
  const castShadows = opts.castShadows ?? true;
  const scale = opts.scale ?? 1.0;
  const variant: DuneWeaverBiomeVariant = opts.variant ?? 'sandstone';
  const pal = DUNE_WEAVER_PALETTES[variant];

  const carapaceTex = getCarapaceSandstoneTexture(variant);
  const plugShieldTex = getPlugShieldTexture(variant);

  const carapaceMat = new THREE.MeshStandardMaterial({
    map: carapaceTex,
    color: carapaceTex ? '#ffffff' : pal.carapaceFallback,
    roughness: 0.44,
    metalness: 0.08,
  });

  const plugShieldMat = new THREE.MeshStandardMaterial({
    map: plugShieldTex,
    color: plugShieldTex ? '#ffffff' : pal.plugFallback,
    roughness: 0.42,
    metalness: 0.1,
  });

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#181c23',
    roughness: 0.34,
    metalness: 0.16,
  });

  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: pal.darkUnder,
    roughness: 0.56,
    metalness: 0.08,
  });

  const orangeAccentMat = new THREE.MeshStandardMaterial({
    color: '#ff6a13',
    emissive: new THREE.Color('#5a1a00'),
    emissiveIntensity: 0.22,
    roughness: 0.36,
    metalness: 0.08,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: '#2cf5dc',
    emissive: new THREE.Color('#18d8c0'),
    emissiveIntensity: 1.45,
    roughness: 0.16,
    metalness: 0.05,
  });

  const silkGlowMat = new THREE.MeshStandardMaterial({
    color: '#c8f8f2',
    emissive: new THREE.Color('#18d8c0'),
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.72,
    roughness: 0.22,
  });

  const root = new THREE.Group();
  root.name = 'dune_weaver_root';

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'body_root';
  bodyRoot.position.y = DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y;
  root.add(bodyRoot);

  // A. Cephalothorax + 6 Glowing Bio-Teal Eyes
  const cephalothoraxGroup = createCephalothoraxAssembly(carapaceMat, obsidianMat, eyeGlowMat, castShadows);
  bodyRoot.add(cephalothoraxGroup);

  // B. Armored 3-Tier Concentric Plug-Shield Abdomen + Twin Spinnerets
  const { abdomenPivot, spinneretL, spinneretR } = createPlugShieldAbdomen(
    carapaceMat,
    plugShieldMat,
    darkUnderMat,
    castShadows
  );
  abdomenPivot.position.set(0, 0.06, -0.52);
  bodyRoot.add(abdomenPivot);

  // C. Articulated Safety-Orange Chelicerae, Glossy Obsidian Fangs & Inner Hooks
  const leftMand = createMandibleSide(-1, orangeAccentMat, obsidianMat, silkGlowMat, castShadows);
  leftMand.mandiblePivot.position.set(-0.14, -0.02, 0.56);
  cephalothoraxGroup.add(leftMand.mandiblePivot);

  const rightMand = createMandibleSide(1, orangeAccentMat, obsidianMat, silkGlowMat, castShadows);
  rightMand.mandiblePivot.position.set(0.14, -0.02, 0.56);
  cephalothoraxGroup.add(rightMand.mandiblePivot);

  // Twin small inner dark mouthpart pincers tucked between the main orange mandibles (Panel 04!)
  for (const s of [-1, 1]) {
    const innerTooth = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 6), obsidianMat);
    innerTooth.position.set(s * 0.05, -0.13, 0.64);
    innerTooth.rotation.set(Math.PI * 0.88, 0, s * 0.18);
    cephalothoraxGroup.add(innerTooth);
  }

  // D. Articulated Front Pedipalps (flanking mandibles cleanly)
  const makePedipalp = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'pedipalp_left' : 'pedipalp_right';
    pivot.position.set(side * 0.26, -0.04, 0.48);
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.28, 6), carapaceMat);
    seg1.rotation.set(Math.PI * 0.42, 0, -side * 0.32);
    seg1.position.set(side * 0.07, -0.04, 0.11);
    seg1.castShadow = castShadows;
    pivot.add(seg1);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.2, 6), obsidianMat);
    tip.position.set(side * 0.13, -0.15, 0.24);
    tip.rotation.set(Math.PI * 0.72, 0, side * 0.15);
    tip.castShadow = castShadows;
    pivot.add(tip);
    cephalothoraxGroup.add(pivot);
    return pivot;
  };
  const pedipalpLeftPivot = makePedipalp(-1);
  const pedipalpRightPivot = makePedipalp(1);

  // E. 8 Sleek Segmented 4-Bone Armored Arachnid Legs (4 Left, 4 Right; ~3.45m total standing span!)
  const legSpecs: Array<{
    side: -1 | 1;
    pairIndex: 0 | 1 | 2 | 3;
    hip: [number, number, number];
    foot: [number, number, number];
    femurLen: number;
    tibiaLen: number;
    clawLen: number;
    thick: number;
  }> = [
    // Pair 0 (Front Raptorial — longest, bold orange femur stripes + orange tibia cuff + long splayed black scythe claw!)
    { side: -1, pairIndex: 0, hip: [-0.28, -0.05, 0.28], foot: [-0.94, 0, 1.72], femurLen: 1.06, tibiaLen: 0.96, clawLen: 0.52, thick: 0.94 },
    { side: 1, pairIndex: 0, hip: [0.28, -0.05, 0.28], foot: [0.94, 0, 1.72], femurLen: 1.06, tibiaLen: 0.96, clawLen: 0.52, thick: 0.94 },
    // Pair 1 (Mid-Front — 3.44m max lateral span!)
    { side: -1, pairIndex: 1, hip: [-0.34, -0.05, 0.08], foot: [-1.72, 0, 0.66], femurLen: 1.04, tibiaLen: 0.94, clawLen: 0.48, thick: 0.88 },
    { side: 1, pairIndex: 1, hip: [0.34, -0.05, 0.08], foot: [1.72, 0, 0.66], femurLen: 1.04, tibiaLen: 0.94, clawLen: 0.48, thick: 0.88 },
    // Pair 2 (Mid-Rear)
    { side: -1, pairIndex: 2, hip: [-0.34, -0.05, -0.10], foot: [-1.70, 0, -0.58], femurLen: 1.02, tibiaLen: 0.92, clawLen: 0.46, thick: 0.85 },
    { side: 1, pairIndex: 2, hip: [0.34, -0.05, -0.10], foot: [1.70, 0, -0.58], femurLen: 1.02, tibiaLen: 0.92, clawLen: 0.46, thick: 0.85 },
    // Pair 3 (Rear Anchor)
    { side: -1, pairIndex: 3, hip: [-0.28, -0.05, -0.28], foot: [-1.02, 0, -1.68], femurLen: 1.00, tibiaLen: 0.90, clawLen: 0.46, thick: 0.82 },
    { side: 1, pairIndex: 3, hip: [0.28, -0.05, -0.28], foot: [1.02, 0, -1.68], femurLen: 1.00, tibiaLen: 0.90, clawLen: 0.46, thick: 0.82 },
  ];

  const legs: DuneWeaverLegRig[] = [];
  const coxaLen = 0.22;

  for (let i = 0; i < legSpecs.length; i++) {
    const sp = legSpecs[i];
    const hipOffset = new THREE.Vector3(sp.hip[0], sp.hip[1], sp.hip[2]);
    const defaultFootPos = new THREE.Vector3(sp.foot[0], sp.foot[1], sp.foot[2]);

    const hipYawPivot = new THREE.Group();
    hipYawPivot.name = `leg_${i}_hip_yaw`;
    hipYawPivot.position.copy(hipOffset);
    bodyRoot.add(hipYawPivot);

    const coxaPivot = new THREE.Group();
    coxaPivot.name = `leg_${i}_coxa`;
    hipYawPivot.add(coxaPivot);

    const coxaMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088 * sp.thick, 0.102 * sp.thick, coxaLen, 6),
      darkUnderMat
    );
    coxaMesh.rotation.z = -Math.PI / 2;
    coxaMesh.position.x = coxaLen * 0.5;
    coxaMesh.castShadow = castShadows;
    coxaPivot.add(coxaMesh);

    const hipJoint = createArachnidJointKnuckle(0.085 * sp.thick, obsidianMat, carapaceMat, null, castShadows);
    hipJoint.position.x = coxaLen;
    coxaPivot.add(hipJoint);

    // Femur Pivot
    const femurPivot = new THREE.Group();
    femurPivot.name = `leg_${i}_femur`;
    femurPivot.position.x = coxaLen;
    coxaPivot.add(femurPivot);

    const femurMesh = createArmoredLegSegment(
      sp.femurLen,
      0.095 * sp.thick,
      0.118 * sp.thick,
      0.088 * sp.thick,
      carapaceMat,
      obsidianMat,
      orangeAccentMat,
      {
        femurStripes: sp.pairIndex <= 1,
        castShadows,
      }
    );
    femurPivot.add(femurMesh);

    // Knee Pivot (Patella knuckle + sandstone-to-Safety-Orange tibia!)
    const kneePivot = new THREE.Group();
    kneePivot.name = `leg_${i}_knee`;
    kneePivot.position.x = sp.femurLen;
    femurPivot.add(kneePivot);

    const kneeJoint = createArachnidJointKnuckle(
      0.092 * sp.thick,
      obsidianMat,
      carapaceMat,
      sp.pairIndex === 0 ? orangeAccentMat : null,
      castShadows
    );
    kneePivot.add(kneeJoint);

    const tibiaMesh = createArmoredLegSegment(
      sp.tibiaLen,
      0.082 * sp.thick,
      0.076 * sp.thick,
      0.066 * sp.thick,
      carapaceMat,
      obsidianMat,
      orangeAccentMat,
      {
        distalOrangeCuff: true,
        castShadows,
      }
    );
    kneePivot.add(tibiaMesh);

    // Ankle Pivot + Curved Glossy Obsidian Scythe Claw (`tarsus`)
    const anklePivot = new THREE.Group();
    anklePivot.name = `leg_${i}_ankle`;
    anklePivot.position.x = sp.tibiaLen;
    kneePivot.add(anklePivot);

    const claw = createCurvedScytheClaw(sp.clawLen, 0.052 * sp.thick, obsidianMat, orangeAccentMat, castShadows);
    anklePivot.add(claw.group);

    const clawTipAnchor = new THREE.Object3D();
    clawTipAnchor.name = `leg_${i}_claw_tip`;
    clawTipAnchor.position.copy(claw.tipOffset);
    anklePivot.add(clawTipAnchor);

    legs.push({
      index: i,
      side: sp.side,
      pairIndex: sp.pairIndex,
      hipOffset,
      coxaLen,
      femurLen: sp.femurLen,
      tibiaLen: sp.tibiaLen,
      clawLen: sp.clawLen,
      defaultFootPos,
      hipYawPivot,
      coxaPivot,
      femurPivot,
      kneePivot,
      anklePivot,
      clawTipAnchor,
    });
  }

  const rig: DuneWeaverRig = {
    root,
    bodyRoot,
    cephalothoraxGroup,
    abdomenPivot,
    spinneretL,
    spinneretR,
    mandibleLeftPivot: leftMand.mandiblePivot,
    mandibleRightPivot: rightMand.mandiblePivot,
    fangLeftPivot: leftMand.fangPivot,
    fangRightPivot: rightMand.fangPivot,
    pedipalpLeftPivot,
    pedipalpRightPivot,
    legs,
    eyeGlowMat,
    orangeAccentMat,
  };

  applyDuneWeaverPose(rig, opts.pose ?? 'standing');

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  return rig;
}

// =========================================================================
// 4. ANALYTICAL 8-LEG IK & POSE SOLVER (READY FOR WALK, ATTACK & ERUPTION!)
// =========================================================================

const tmpHipWorld = new THREE.Vector3();

/**
 * Applies a preset (`'standing' | 'ambush' | 'burrow_peek'`) or fine-grained animation overrides
 * to `DuneWeaverRig` using exact analytical 2-bone leg IK so planted claw tips hit `y = 0.000m`.
 */
export function applyDuneWeaverPose(
  rig: DuneWeaverRig,
  preset: DuneWeaverPosePreset = 'standing',
  overrides: DuneWeaverPoseOverrides = {}
): void {
  let bodyY: number = DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y;
  let bodyOffsetZ = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;
  let bodyYaw = 0;
  let abdomenPitch = -0.08;
  let abdomenYaw = 0;
  let mandibleSpread = 0.08;
  let mandiblePitch = 0.0;
  let fangBite = 0.0;
  let pedipalpSpread = 0.08;
  let eyeEmissive = 1.45;
  let defaultManual: DuneWeaverPoseOverrides['legManualAngles'] = undefined;
  let defaultTargets: DuneWeaverPoseOverrides['legFootTargets'] = undefined;

  if (preset === 'ambush') {
    // Panel 02 Hero Ambush Eruption: body bursting UP & FORWARD out of burrow, front Pair 0 raptorial legs thrust FORWARD & HIGH!
    bodyY = DUNE_WEAVER_CONSTANTS.AMBUSH_BODY_Y;
    bodyOffsetZ = 0.2;
    bodyPitch = -0.28; // Tilt front cephalothorax upward menacingly!
    abdomenPitch = 0.22; // Tuck plug-shield abdomen into burrow behind
    mandibleSpread = 0.36;
    mandiblePitch = -0.18;
    fangBite = -0.26; // Fangs spread wide open ready to strike!
    pedipalpSpread = 0.34;
    eyeEmissive = 1.95;
    // NEGATIVE hipYaw points local +X FORWARD (+Z): -2.14 = forward-left, -1.00 = forward-right!
    defaultManual = [
      { hipYaw: -2.14, femurZ: 0.84, kneeZ: -0.66, ankleZ: -0.62 }, // Front-Left raptorial raised FORWARD & hooked!
      { hipYaw: -1.0, femurZ: 0.8, kneeZ: -0.62, ankleZ: -0.58 }, // Front-Right raptorial raised FORWARD & hooked!
    ];
    // Brace middle & rear 6 legs firmly onto the raised golden sand crater rim (y = 0.10m)
    defaultTargets = [
      undefined,
      undefined,
      { x: -1.68, y: 0.1, z: 0.78 },
      { x: 1.68, y: 0.1, z: 0.78 },
      { x: -1.72, y: 0.1, z: -0.38 },
      { x: 1.72, y: 0.1, z: -0.38 },
      { x: -1.12, y: 0.12, z: -1.28 },
      { x: 1.12, y: 0.12, z: -1.28 },
    ];
  } else if (preset === 'burrow_peek') {
    bodyY = -0.58;
    bodyOffsetZ = 0.22;
    bodyPitch = -0.08;
    abdomenPitch = 0.18;
    mandibleSpread = 0.04;
    eyeEmissive = 1.8;
    defaultTargets = rig.legs.map((l) => ({
      x: l.side * 0.72,
      y: -1.05,
      z: l.hipOffset.z * 1.4,
    }));
  }

  bodyY = overrides.bodyY ?? bodyY;
  bodyOffsetZ = overrides.bodyOffsetZ ?? bodyOffsetZ;
  bodyPitch = overrides.bodyPitch ?? bodyPitch;
  bodyRoll = overrides.bodyRoll ?? bodyRoll;
  bodyYaw = overrides.bodyYaw ?? bodyYaw;
  abdomenPitch = overrides.abdomenPitch ?? abdomenPitch;
  abdomenYaw = overrides.abdomenYaw ?? abdomenYaw;
  mandibleSpread = overrides.mandibleSpread ?? mandibleSpread;
  mandiblePitch = overrides.mandiblePitch ?? mandiblePitch;
  fangBite = overrides.fangBite ?? fangBite;
  pedipalpSpread = overrides.pedipalpSpread ?? pedipalpSpread;
  const spinneretTwitch = overrides.spinneretTwitch ?? 0;
  eyeEmissive = overrides.eyeEmissive ?? eyeEmissive;

  rig.bodyRoot.position.set(0, bodyY, bodyOffsetZ);
  rig.bodyRoot.rotation.set(bodyPitch, bodyYaw, bodyRoll);
  rig.abdomenPivot.rotation.set(abdomenPitch, abdomenYaw, 0);
  rig.spinneretL.rotation.set(spinneretTwitch * 0.65, -spinneretTwitch, 0);
  rig.spinneretR.rotation.set(spinneretTwitch * 0.65, spinneretTwitch, 0);

  rig.mandibleLeftPivot.rotation.set(mandiblePitch, -mandibleSpread, 0);
  rig.mandibleRightPivot.rotation.set(mandiblePitch, mandibleSpread, 0);
  rig.fangLeftPivot.rotation.set(fangBite, 0, -fangBite * 0.35);
  rig.fangRightPivot.rotation.set(fangBite, 0, fangBite * 0.35);
  rig.pedipalpLeftPivot.rotation.set(mandiblePitch * 0.5, -pedipalpSpread, 0);
  rig.pedipalpRightPivot.rotation.set(mandiblePitch * 0.5, pedipalpSpread, 0);
  rig.eyeGlowMat.emissiveIntensity = eyeEmissive;

  // Update bodyRoot matrix so hip socket positions in root space account for bodyPitch / bodyRoll cleanly!
  rig.bodyRoot.updateMatrix();
  const invBodyQuat = rig.bodyRoot.quaternion.clone().invert();

  for (let i = 0; i < rig.legs.length; i++) {
    const leg = rig.legs[i];
    const manual = overrides.legManualAngles?.[i] ?? defaultManual?.[i];
    if (manual) {
      leg.hipYawPivot.rotation.set(0, manual.hipYaw, 0);
      leg.coxaPivot.rotation.set(0, 0, 0);
      leg.femurPivot.rotation.set(0, 0, manual.femurZ);
      leg.kneePivot.rotation.set(0, 0, manual.kneeZ);
      leg.anklePivot.rotation.set(0, 0, manual.ankleZ);
      continue;
    }

    const target = overrides.legFootTargets?.[i] ?? defaultTargets?.[i] ?? leg.defaultFootPos;

    // Exact hip position in rig.root coordinates
    tmpHipWorld.copy(leg.hipOffset).applyMatrix4(rig.bodyRoot.matrix);

    // Outward-sweeping scythe claw tip sits at (+clawOutX, -clawDropY) from ankle when ankle is level
    const clawOutX = leg.clawLen * 0.44;
    const clawDropY = leg.clawLen * 0.9;
    const dx = target.x - tmpHipWorld.x;
    const dz = target.z - tmpHipWorld.z;
    const dyAnkle = target.y + clawDropY - tmpHipWorld.y;

    // Cancel body pitch/roll at hipYawPivot so leg plane stays strictly vertical for exact 0.000m grounding
    const horizDist = Math.max(leg.coxaLen + clawOutX + 0.08, Math.hypot(dx, dz));
    const yawAngle = Math.atan2(-dz, dx);
    const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawAngle);
    leg.hipYawPivot.quaternion.copy(invBodyQuat).multiply(yawQuat);

    const rx = horizDist - leg.coxaLen - clawOutX;
    const ry = dyAnkle;
    const minReach = Math.abs(leg.femurLen - leg.tibiaLen) + 0.05;
    const maxReach = leg.femurLen + leg.tibiaLen - 0.004;
    const dist = clamp(Math.hypot(rx, ry), minReach, maxReach);

    const phi = Math.atan2(ry, Math.max(0.01, rx));
    const cosA = clamp(
      (leg.femurLen * leg.femurLen + dist * dist - leg.tibiaLen * leg.tibiaLen) / (2 * leg.femurLen * dist),
      -1,
      1
    );
    const A = Math.acos(cosA);
    const cosK = clamp(
      (leg.femurLen * leg.femurLen + leg.tibiaLen * leg.tibiaLen - dist * dist) / (2 * leg.femurLen * leg.tibiaLen),
      -1,
      1
    );
    const K = Math.acos(cosK);

    // High-knee arachnid arch: femur lifts upward, tibia drops down to ankle, claw hangs cleanly to y = target.y!
    const alpha = phi + A;
    const beta = -(Math.PI - K);

    leg.coxaPivot.rotation.set(0, 0, 0);
    leg.femurPivot.rotation.set(0, 0, alpha);
    leg.kneePivot.rotation.set(0, 0, beta);
    const clawPitchOffset = overrides.legClawPitchOffsets?.[i] ?? 0;
    leg.anklePivot.rotation.set(0, 0, -(alpha + beta) + clawPitchOffset);
  }
}

// =========================================================================
// 5. CAMOUFLAGED DESERT TRAPDOOR BURROW DEN & DETECTION WEB-TENDRILS
// =========================================================================

export interface CreateDuneWeaverDenOptions {
  /** Renders a clean beveled circular desert cutout disc (studio inspection) vs flush terrain ring (world) */
  studioCutout?: boolean;
  /** Initial trapdoor openness [0..1] */
  doorOpen01?: number;
  /** Show glowing Bio-Teal eyes peering out from inside the dark den slit */
  showPeekingEyes?: boolean;
  /** Include 1.8m dark-grey Marathon Runner scale silhouette beside the web outer edge */
  includeScaleRunner?: boolean;
  /** Biome sand variant matching desert terrain ('sandstone', 'terracotta', 'pale_blush', 'amber_ochre') */
  variant?: DuneWeaverBiomeVariant;
  /** Optional local-space terrain height sampler `(localX, localZ) => groundY - denCenterY` for terrain-conforming world webs */
  sampleLocalHeight?: (localX: number, localZ: number) => number;
  castShadows?: boolean;
}

export function createDuneWeaverDenMesh(opts: CreateDuneWeaverDenOptions = {}): DuneWeaverDenRig {
  const studioCutout = opts.studioCutout ?? false;
  const castShadows = opts.castShadows ?? true;
  const variant: DuneWeaverBiomeVariant = opts.variant ?? 'sandstone';
  const pal = DUNE_WEAVER_PALETTES[variant];
  const sampleLocalHeight = opts.sampleLocalHeight;
  const { DEN_LID_RADIUS, DEN_SHAFT_RADIUS, DEN_MOUND_RADIUS, WEB_TENDRIL_COUNT, WEB_RADIUS_M } =
    DUNE_WEAVER_CONSTANTS;

  const trapdoorTex = getTrapdoorCrustTexture(variant);
  const sandPadTex = getSandPadTexture(variant);

  const sandMat = new THREE.MeshStandardMaterial({
    map: sandPadTex,
    color: sandPadTex ? '#ffffff' : pal.sandFallback,
    roughness: studioCutout ? 0.88 : 0.94,
    metalness: 0.02,
  });

  const lidTopMat = new THREE.MeshStandardMaterial({
    map: trapdoorTex,
    color: trapdoorTex ? '#ffffff' : pal.lidFallback,
    roughness: studioCutout ? 0.72 : 0.92,
    metalness: 0.03,
  });

  const lidSilkUnderMat = new THREE.MeshStandardMaterial({
    color: pal.lidUnder,
    roughness: 0.82,
    metalness: 0.02,
  });

  const pitDarkMat = new THREE.MeshStandardMaterial({
    color: '#07090d',
    roughness: 1.0,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const pitSilkRibMat = new THREE.MeshStandardMaterial({
    color: '#465359',
    roughness: 0.85,
  });

  const root = new THREE.Group();
  root.name = 'dune_weaver_den_root';

  // A. Sand Mound Cutout / Collar Rim (with circular opening right over the dark burrow shaft!)
  const sandMoundGroup = new THREE.Group();
  sandMoundGroup.name = 'den_sand_mound';
  root.add(sandMoundGroup);

  const outerR = studioCutout ? DEN_MOUND_RADIUS : 2.5;
  // Wind outer-bottom -> outer-top -> raised burrow lip -> inner shaft so LatheGeometry normals point strictly UP & OUT!
  const moundPts = studioCutout
    ? [
        new THREE.Vector2(outerR, -0.34),
        new THREE.Vector2(outerR, -0.02),
        new THREE.Vector2(outerR * 0.95, 0.05),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 1.85, 0.08),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 1.32, 0.19),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 1.02, 0.16),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 0.96, -0.34),
      ]
    : [
        new THREE.Vector2(outerR, -0.52),
        new THREE.Vector2(outerR * 0.94, -0.06),
        new THREE.Vector2(1.95, 0.06),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 1.32, 0.24),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 1.02, 0.22),
        new THREE.Vector2(DEN_SHAFT_RADIUS * 0.96, 0.05),
      ];
  const moundMesh = new THREE.Mesh(new THREE.LatheGeometry(moundPts, 36), sandMat);
  moundMesh.receiveShadow = true;
  moundMesh.castShadow = castShadows;
  sandMoundGroup.add(moundMesh);

  if (studioCutout) {
    // Crisp beveled sandstone-ochre side wall for the circular studio diorama cutout disc (Panel 01!)
    const rimSideMat = new THREE.MeshStandardMaterial({
      color: pal.rimSide,
      roughness: 0.92,
      metalness: 0.02,
    });
    const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(outerR * 1.002, outerR * 0.985, 0.34, 36, 1, true), rimSideMat);
    baseCap.position.y = -0.19;
    sandMoundGroup.add(baseCap);
  }

  // B. Recessed Silk-Lined Dark Burrow Shaft
  const burrowShaftGroup = new THREE.Group();
  burrowShaftGroup.name = 'den_burrow_shaft';
  root.add(burrowShaftGroup);

  const pitDepth = studioCutout ? 0.42 : 0.65;
  const shaftWall = new THREE.Mesh(
    new THREE.CylinderGeometry(DEN_SHAFT_RADIUS, DEN_SHAFT_RADIUS * 0.88, pitDepth, 20, 1, true),
    pitDarkMat
  );
  shaftWall.position.y = (studioCutout ? 0.06 : 0.2) - pitDepth * 0.5;
  burrowShaftGroup.add(shaftWall);

  const pitFloor = new THREE.Mesh(new THREE.CircleGeometry(DEN_SHAFT_RADIUS * 0.96, 20), pitDarkMat);
  pitFloor.rotation.x = -Math.PI / 2;
  pitFloor.position.y = (studioCutout ? 0.06 : 0.2) - pitDepth + 0.02;
  burrowShaftGroup.add(pitFloor);

  if (!studioCutout) {
    // World-flush pitch-black pit mouth occlusion disc seated strictly ABOVE solid terrain surface (y=0.085)
    // and cleanly below the raised sand crater lip (y=0.24) & peeking eyes (y=0.19)!
    const worldPitMouthMat = new THREE.MeshStandardMaterial({
      color: '#06080c',
      roughness: 1.0,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const worldPitMouth = new THREE.Mesh(new THREE.CircleGeometry(DEN_SHAFT_RADIUS * 0.99, 22), worldPitMouthMat);
    worldPitMouth.rotation.x = -Math.PI / 2;
    worldPitMouth.position.y = 0.085;
    burrowShaftGroup.add(worldPitMouth);
  }

  // Subtle woven silk reinforcement ring inside the burrow throat
  const throatRing = new THREE.Mesh(new THREE.TorusGeometry(DEN_SHAFT_RADIUS * 0.98, 0.045, 6, 20), pitSilkRibMat);
  throatRing.rotation.x = Math.PI / 2;
  throatRing.position.y = studioCutout ? 0.04 : 0.14;
  burrowShaftGroup.add(throatRing);

  // Glowing Electric Bio-Teal Peeking Eyes inside the dark shadow under the cracked lid (Panel 01!)
  const peekingEyesGroup = new THREE.Group();
  peekingEyesGroup.name = 'den_peeking_eyes';
  peekingEyesGroup.position.set(0, studioCutout ? 0.14 : 0.19, 0.72);
  const peekingEyesMat = new THREE.MeshStandardMaterial({
    color: '#46fff0',
    emissive: new THREE.Color('#18d8c0'),
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });
  for (const [ex, ey, er] of [
    [-0.14, 0.02, 0.068],
    [0.14, 0.02, 0.068],
    [-0.27, 0.04, 0.042],
    [0.27, 0.04, 0.042],
  ]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 10, 8), peekingEyesMat);
    eye.position.set(ex, ey, 0);
    peekingEyesGroup.add(eye);
  }
  burrowShaftGroup.add(peekingEyesGroup);

  // C. Rear-Hinged Cracked Sandstone Trapdoor Lid (`doorHingePivot` at rear edge z = -DEN_LID_RADIUS!)
  const doorHingePivot = new THREE.Group();
  doorHingePivot.name = 'den_door_hinge';
  doorHingePivot.position.set(0, studioCutout ? 0.16 : 0.22, -DEN_LID_RADIUS * 0.96);
  root.add(doorHingePivot);

  const doorLidGroup = new THREE.Group();
  doorLidGroup.name = 'den_door_lid';
  doorLidGroup.position.set(0, 0, DEN_LID_RADIUS * 0.96); // Centered over burrow mouth when hinge rotX = 0!
  doorHingePivot.add(doorLidGroup);

  // Beveled cracked circular sandstone slab top + pale woven silk underside lining
  const lidTop = new THREE.Mesh(
    new THREE.CylinderGeometry(DEN_LID_RADIUS * 0.92, DEN_LID_RADIUS * 1.02, 0.15, 14),
    lidTopMat
  );
  lidTop.position.y = 0.075;
  lidTop.castShadow = castShadows;
  lidTop.receiveShadow = true;
  doorLidGroup.add(lidTop);

  // Extra layered faceted stone crust plates on top of the lid for rich 3D silhouette (Panel 01!)
  const crustPlate1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.06, 7), lidTopMat);
  crustPlate1.position.set(-0.18, 0.16, 0.1);
  crustPlate1.castShadow = castShadows;
  doorLidGroup.add(crustPlate1);

  const crustPlate2 = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.055, 6), lidTopMat);
  crustPlate2.position.set(0.32, 0.155, -0.18);
  crustPlate2.castShadow = castShadows;
  doorLidGroup.add(crustPlate2);

  // Pale woven silk inner lining on bottom of trapdoor (clearly visible when lid is flung vertical in Panel 02!)
  const lidUnder = new THREE.Mesh(
    new THREE.CylinderGeometry(DEN_LID_RADIUS * 0.94, DEN_LID_RADIUS * 0.9, 0.04, 14),
    lidSilkUnderMat
  );
  lidUnder.position.y = -0.01;
  doorLidGroup.add(lidUnder);

  // Fibrous silk hinge straps binding the lid cleanly to the rear sand lip
  for (const hx of [-0.42, 0, 0.42]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.34), lidSilkUnderMat);
    strap.position.set(hx, 0.03, 0.08);
    doorHingePivot.add(strap);
  }

  // D. 12 Radiating Delicate Translucent Detection Web-Tendrils with Gossamer Fan Roots & Flush Bio-Teal Pulse Bands!
  const tendrils: DuneWeaverTendrilRig[] = [];
  const tendrilLen = studioCutout ? WEB_RADIUS_M - DEN_SHAFT_RADIUS : 5.6;
  const upAxis = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < WEB_TENDRIL_COUNT; i++) {
    const az = (i / WEB_TENDRIL_COUNT) * Math.PI * 2 + 0.14;
    const tGroup = new THREE.Group();
    tGroup.name = `web_tendril_${i}`;
    tGroup.rotation.y = az;
    root.add(tGroup);

    const silkMat = new THREE.MeshStandardMaterial({
      color: '#eff8f6',
      emissive: new THREE.Color('#18d8c0'),
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.62,
      roughness: 0.24,
      side: THREE.DoubleSide,
    });

    const fanSheetMat = new THREE.MeshStandardMaterial({
      color: '#e5f6f3',
      emissive: new THREE.Color('#18d8c0'),
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.34,
      roughness: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const pulseMat = new THREE.MeshStandardMaterial({
      color: '#64fff2',
      emissive: new THREE.Color('#18d8c0'),
      emissiveIntensity: 1.65,
      transparent: true,
      opacity: 0.86,
      roughness: 0.16,
    });

    const rStart = DEN_SHAFT_RADIUS * 1.04;
    const rEnd = rStart + tendrilLen * (0.84 + (i % 3) * 0.06);
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);

    // Conforms every tendril coordinate smoothly onto real undulating desert sand when `sampleLocalHeight` is provided
    const conformY = (tx: number, tz: number, studioY: number): number => {
      if (!sampleLocalHeight) return studioY;
      const r = Math.hypot(tx, tz);
      const px = tx * cosA + tz * sinA;
      const pz = -tx * sinA + tz * cosA;
      const groundY = sampleLocalHeight(px, pz);
      const moundSurfaceY = r < 1.32 ? 0.24 : r < 2.2 ? lerp(0.24, 0.04, (r - 1.32) / 0.88) : -999;
      const baseSurfaceY = Math.max(groundY, moundSurfaceY);
      const clearance = r < 1.5 ? 0.045 : 0.065;
      return baseSurfaceY + clearance;
    };

    // Main delicate braided silk strand hugging cleanly just above the desert sand surface
    const r34 = lerp(rStart, rEnd, 0.34);
    const r68 = lerp(rStart, rEnd, 0.68);
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, conformY(0, rStart, 0.2), rStart),
      new THREE.Vector3(0.035, conformY(0.035, r34, 0.14), r34),
      new THREE.Vector3(-0.025, conformY(-0.025, r68, 0.095), r68),
      new THREE.Vector3(0, conformY(0, rEnd, 0.068), rEnd),
    ]);
    const mainStrand = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 12, 0.015, 6, false), silkMat);
    tGroup.add(mainStrand);

    // Flanking fine gossamer fibers curving into wide splayed sand-anchor roots (Panel 04 bottom-right!)
    const r36 = lerp(rStart, rEnd, 0.36);
    const r72 = lerp(rStart, rEnd, 0.72);
    for (const s of [-1, 1]) {
      const subCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.16, conformY(s * 0.16, rStart + 0.05, 0.19), rStart + 0.05),
        new THREE.Vector3(s * 0.035, conformY(s * 0.035, r36, 0.135), r36),
        new THREE.Vector3(s * 0.028, conformY(s * 0.028, r72, 0.095), r72),
        new THREE.Vector3(s * 0.28, conformY(s * 0.28, rEnd + 0.2, 0.058), rEnd + 0.2),
      ]);
      const subStrand = new THREE.Mesh(new THREE.TubeGeometry(subCurve, 10, 0.009, 5, false), silkMat);
      tGroup.add(subStrand);
    }

    // Translucent triangular gossamer web-sheet fan anchoring into the sand at outer foot & inner lip (Panel 04 right!)
    const footFanGeo = new THREE.BufferGeometry();
    footFanGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          0, conformY(0, rEnd - 0.55, 0.088), rEnd - 0.55,
          -0.34, conformY(-0.34, rEnd + 0.24, 0.056), rEnd + 0.24,
          0.34, conformY(0.34, rEnd + 0.24, 0.056), rEnd + 0.24,
        ],
        3
      )
    );
    footFanGeo.computeVertexNormals();
    tGroup.add(new THREE.Mesh(footFanGeo, fanSheetMat));

    const lipFanGeo = new THREE.BufferGeometry();
    lipFanGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -0.22, conformY(-0.22, rStart + 0.04, 0.19), rStart + 0.04,
          0.22, conformY(0.22, rStart + 0.04, 0.19), rStart + 0.04,
          0, conformY(0, rStart + 0.72, 0.15), rStart + 0.72,
        ],
        3
      )
    );
    lipFanGeo.computeVertexNormals();
    tGroup.add(new THREE.Mesh(lipFanGeo, fanSheetMat));

    // Sculpted 3-pronged splayed root-web anchor tendrils gripping the sand
    for (const spread of [-0.34, 0, 0.34]) {
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, conformY(0, rEnd - 0.38, 0.088), rEnd - 0.38),
        new THREE.Vector3(spread * 0.45, conformY(spread * 0.45, rEnd - 0.06, 0.068), rEnd - 0.06),
        new THREE.Vector3(spread, conformY(spread, rEnd + 0.26, 0.054), rEnd + 0.26),
      ]);
      const rootStrand = new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 6, 0.011, 5, false), silkMat);
      tGroup.add(rootStrand);
    }

    // 4 Sleek Flush Glowing Bio-Teal Silk Band Sleeves wrapping tightly along the strand (Panel 04 bottom-right!)
    const pulseRings: THREE.Mesh[] = [];
    const pulseRingMats: THREE.MeshStandardMaterial[] = [];
    for (let r = 0; r < 4; r++) {
      const frac = 0.26 + r * 0.14;
      const pt = mainCurve.getPoint(frac);
      const tang = mainCurve.getTangent(frac).normalize();
      const ringMat = pulseMat.clone();
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.065, 8), ringMat);
      band.position.copy(pt);
      band.quaternion.setFromUnitVectors(upAxis, tang);
      tGroup.add(band);
      pulseRings.push(band);
      pulseRingMats.push(ringMat);
    }

    tendrils.push({
      index: i,
      azimuth: az,
      group: tGroup,
      silkMat,
      pulseMat,
      pulseRings,
      pulseRingMats,
    });
  }

  // E. Delicate Translucent Concentric Bridge Web Arcs linking adjacent tendrils (Panel 01!)
  const bridgeWebGroup = new THREE.Group();
  bridgeWebGroup.name = 'den_bridge_webs';
  root.add(bridgeWebGroup);

  const bridgeMat = new THREE.MeshStandardMaterial({
    color: '#e6f5f2',
    emissive: new THREE.Color('#18d8c0'),
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.46,
    roughness: 0.3,
  });

  const bridgeRings = studioCutout
    ? [DEN_SHAFT_RADIUS + 0.72, DEN_SHAFT_RADIUS + 1.65, DEN_SHAFT_RADIUS + 2.55]
    : [DEN_SHAFT_RADIUS + 0.85, DEN_SHAFT_RADIUS + 2.15, DEN_SHAFT_RADIUS + 3.45];

  for (const ringR of bridgeRings) {
    if (studioCutout && ringR > outerR - 0.35) continue;
    for (let i = 0; i < WEB_TENDRIL_COUNT; i++) {
      const a0 = tendrils[i].azimuth;
      const a1 = tendrils[(i + 1) % WEB_TENDRIL_COUNT].azimuth;
      let da = a1 - a0;
      if (da < 0) da += Math.PI * 2;
      const aMid = a0 + da * 0.5;
      const rDip = ringR * 0.88; // Classic concave spiderweb scallop curve between radial spokes!
      const yH = ringR < 2.2 ? 0.13 : 0.085;
      const p0x = Math.sin(a0) * ringR;
      const p0z = Math.cos(a0) * ringR;
      const pmx = Math.sin(aMid) * rDip;
      const pmz = Math.cos(aMid) * rDip;
      const p1x = Math.sin(a1) * ringR;
      const p1z = Math.cos(a1) * ringR;
      const sampleBridgeY = (bx: number, bz: number, fallback: number): number => {
        if (!sampleLocalHeight) return fallback;
        const r = Math.hypot(bx, bz);
        const moundY = r < 2.2 ? lerp(0.24, 0.04, clamp((r - 1.32) / 0.88, 0, 1)) : -999;
        return Math.max(sampleLocalHeight(bx, bz), moundY) + 0.06;
      };
      const arcCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p0x, sampleBridgeY(p0x, p0z, yH), p0z),
        new THREE.Vector3(pmx, sampleBridgeY(pmx, pmz, yH - 0.015), pmz),
        new THREE.Vector3(p1x, sampleBridgeY(p1x, p1z, yH), p1z),
      ]);
      const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 7, 0.01, 4, false), bridgeMat);
      bridgeWebGroup.add(arcMesh);
    }
  }

  if (opts.includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(2.85, 0.05, 0.45);
    root.add(runner);
  }

  const denRig: DuneWeaverDenRig = {
    root,
    sandMoundGroup,
    burrowShaftGroup,
    doorHingePivot,
    doorLidGroup,
    tendrils,
    bridgeWebGroup,
    peekingEyesGroup,
    peekingEyesMat,
  };

  applyDuneWeaverDenPose(denRig, {
    doorOpen01: opts.doorOpen01 ?? 0.14,
    tendrilAlert01: 0.45,
    showPeekingEyes: opts.showPeekingEyes ?? true,
  });

  return denRig;
}

/**
 * Applies door-opening angle & per-tendril Electric Bio-Teal vibration pulse state to `DuneWeaverDenRig`.
 */
export function applyDuneWeaverDenPose(denRig: DuneWeaverDenRig, opts: DuneWeaverDenPoseOptions): void {
  const open01 = clamp(opts.doorOpen01, 0, 1.32);
  const alert01 = clamp(opts.tendrilAlert01 ?? 0.35, 0, 1);
  const vib = opts.lidVibration ?? 0;

  // Negative rotation.x around rear hinge (z = -R) lifts the front lip (+Z) UP and swings the lid back cleanly!
  denRig.doorHingePivot.rotation.x = -lerp(0.0, 1.62, open01) + vib * 0.45;
  denRig.doorHingePivot.rotation.z = vib;

  const showEyes = opts.showPeekingEyes ?? (open01 > 0.05 && open01 < 0.36);
  denRig.peekingEyesGroup.visible = showEyes;
  denRig.peekingEyesMat.emissiveIntensity = showEyes ? 1.85 + alert01 * 0.75 : 0;

  const hasWave = opts.pulseWave01 !== undefined;
  const wave01 = hasWave ? clamp(opts.pulseWave01!, 0, 1) : 0;

  for (const t of denRig.tendrils) {
    const isTriggered = opts.triggeredTendrilIndex === t.index;
    const isNeighbor =
      opts.triggeredTendrilIndex !== undefined &&
      (Math.abs(t.index - opts.triggeredTendrilIndex) === 1 ||
        Math.abs(t.index - opts.triggeredTendrilIndex) === denRig.tendrils.length - 1);
    const boost = isTriggered ? 1.0 : isNeighbor && hasWave ? Math.max(alert01, 0.52) : alert01;
    t.silkMat.emissiveIntensity = lerp(0.12, 0.85, boost);
    t.silkMat.opacity = lerp(0.55, 0.92, boost);
    t.pulseMat.emissiveIntensity = lerp(0.5, 2.4, boost);
    t.pulseMat.opacity = lerp(0.28, 0.95, boost);

    const ringCount = t.pulseRings.length;
    for (let r = 0; r < ringCount; r++) {
      const ringMat = t.pulseRingMats[r] ?? t.pulseMat;
      if (hasWave && (isTriggered || opts.triggeredTendrilIndex === undefined || isNeighbor)) {
        // Wave travels INWARD: wave01 = 0 at outermost ring (r = ringCount - 1), wave01 = 1 at burrow lip (r = 0)
        const ringInwardPos = ringCount > 1 ? 1 - r / (ringCount - 1) : 0.5;
        const dist = Math.abs(wave01 - ringInwardPos);
        const peak = Math.exp(-(dist * dist) / 0.055) * (isNeighbor && !isTriggered ? 0.42 : 1.0);
        const baseEmissive = lerp(0.45, 1.35, boost);
        ringMat.emissiveIntensity = baseEmissive + peak * 2.45;
        ringMat.opacity = clamp(lerp(0.28, 0.72, boost) + peak * 0.35, 0, 1);
        const s = (isTriggered ? 1.05 : 0.85 + alert01 * 0.25) + peak * 0.72;
        t.pulseRings[r].scale.set(s, 1.0 + peak * 0.55, s);
      } else {
        ringMat.emissiveIntensity = t.pulseMat.emissiveIntensity;
        ringMat.opacity = t.pulseMat.opacity;
        t.pulseRings[r].scale.setScalar(isTriggered ? 1.35 : 0.85 + alert01 * 0.3);
      }
    }
  }
}

// =========================================================================
// 6. STUDIO TURNAROUND SCENE BUILDER (?modelInspect=prop:dune_weaver)
// =========================================================================

export function createDuneWeaverStudioScenes(): {
  camoDenSlot: THREE.Group;
  ambushSlot: THREE.Group;
  orthoSpiderSlot: THREE.Group;
  camoDenRig: DuneWeaverDenRig;
  orthoSpiderRig: DuneWeaverRig;
} {
  // Slot 0 (Panel 01 & Panel 06): Camouflaged Desert Den, Cracked Lid, Glowing Peeking Cyan Eyes, 12 Web-Tendrils & 1.8m Runner
  const camoDenRig = createDuneWeaverDenMesh({
    studioCutout: true,
    doorOpen01: 0.14,
    showPeekingEyes: true,
    includeScaleRunner: true,
    castShadows: true,
  });
  applyDuneWeaverDenPose(camoDenRig, {
    doorOpen01: 0.14,
    tendrilAlert01: 0.55,
    triggeredTendrilIndex: 1,
    showPeekingEyes: true,
  });

  // Slot 1 (Panel 02): Hero Ambush Eruption — Trapdoor flung vertical + Dune-Weaver bursting from burrow!
  const ambushSlot = new THREE.Group();
  const ambushDen = createDuneWeaverDenMesh({
    studioCutout: true,
    doorOpen01: 0.96,
    showPeekingEyes: false,
    includeScaleRunner: false,
    castShadows: true,
  });
  applyDuneWeaverDenPose(ambushDen, {
    doorOpen01: 0.96,
    tendrilAlert01: 0.85,
    showPeekingEyes: false,
  });
  ambushSlot.add(ambushDen.root);

  const ambushSpider = createDuneWeaverMesh({ pose: 'ambush', castShadows: true });
  ambushSlot.add(ambushSpider.root);

  // Slot 2 (Panels 03, 04, 05): Clean Unposed Full-Body Standing Dune-Weaver (3.4m leg span!)
  const orthoSpiderRig = createDuneWeaverMesh({ pose: 'standing', castShadows: true });

  return {
    camoDenSlot: camoDenRig.root,
    ambushSlot,
    orthoSpiderSlot: orthoSpiderRig.root,
    camoDenRig,
    orthoSpiderRig,
  };
}
