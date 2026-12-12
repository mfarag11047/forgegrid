import * as THREE from 'three';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * Tether-Urchin ("BIO-11B" // "Buoyant Spine-Mine Organism") — High-Detail Segmented 3D Aquatic Xenofauna
 *
 * Built faithfully from `.agents/style-references/concept_tether_urchin.jpg` (Bungie Marathon 2025
 * organic marine xenobiology — 100% biological, zero metal/mechanical parts):
 *  - Grounded splayed seabed root-anchor holdfast (`y = 0.00 m`, ~1.05 m span)
 *  - Braided 3-strand twisted kelp-vine mooring tether (2 gnarled olive-slate stems + 1 Bio-Teal veined vine)
 *    suspending the compact circular orb neutrally buoyant above the lakebed (`BODY_CENTER_Y = 1.44 m`)
 *  - Compact spherical main body (`1.05 m` dormant diameter) clad in 16 independently pivoted curved
 *    deep abyssal slate-blue marine chitin shell plates with raised circular dark-rimmed spine-pore craters
 *  - 16 independently pivoted translucent glowing inflatable puffer-bladders (`bladderSacs`) tucked between
 *    the plates: dim recessed when dormant -> dramatically ballooning fiery Signal Crimson / Hot Orange-Magenta
 *    when inflated (`inflation01 = 1`)
 *  - Pale fleshy 12-pleated top muscular sphincter aperture (`topApertureGroup`)
 *  - Retractable 4-segment S-curved ribbed organic breathing snorkel (`snorkelSegments[0..3]` + `snorkelTipHead`)
 *    crowned with a mottled sea-teal sensory bud & 4 glowing Bio-Teal (`#18d8c0`) eyespots peeking above water
 *  - 24 independently pivoted 360° barbed bone-ivory & glowing Signal Crimson-tipped venom spines (`spines`)
 *    emerging directly from the circular pore craters across upper, equatorial, and lower spherical bands.
 *
 * Every moving anatomical structure is segmented onto clean independent pivots ready for future animations
 * (underwater current sway, rapid snorkel retraction, pufferfish inflation, 360° quill launch & recharge).
 */

export const TETHER_URCHIN_CONSTANTS = {
  BODY_DIAMETER_DORMANT_M: 1.05,
  BODY_RADIUS_M: 0.475,
  BODY_CENTER_Y: 1.44,
  WATERLINE_Y: 2.16,
  SNORKEL_HEIGHT_M: 0.72,
  ROOT_SPAN_M: 1.05,
  SHELL_PLATE_COUNT: 16,
  BLADDER_SAC_COUNT: 16,
  SPINE_COUNT: 24,
  SNORKEL_SEGMENT_COUNT: 4,
} as const;

export type TetherUrchinPosePreset = 'dormant' | 'inflated' | 'retracted';

export interface TetherUrchinPlateRig {
  index: number;
  band: 'upper' | 'lower';
  azimuth: number;
  elevation: number;
  radialDir: THREE.Vector3;
  baseOffset: THREE.Vector3;
  pivot: THREE.Group;
}

export interface TetherUrchinBladderRig {
  index: number;
  band: 'equatorial' | 'polar';
  radialDir: THREE.Vector3;
  baseRadius: number;
  baseScale: THREE.Vector3;
  pivot: THREE.Group;
  sacMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
}

export interface TetherUrchinSpineRig {
  index: number;
  band: 'upper' | 'equatorial' | 'lower';
  radialDir: THREE.Vector3;
  baseLength: number;
  socketPivot: THREE.Group;
  spineGroup: THREE.Group;
  attachedPlateIndex: number | null;
}

export interface TetherUrchinBurstBubble {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  speed: number;
  phase: number;
  baseR: number;
}

export interface TetherUrchinRig {
  root: THREE.Group;
  rootAnchorGroup: THREE.Group;
  tetherBasePivot: THREE.Group;
  tetherMidPivot: THREE.Group;
  tetherGroup: THREE.Group;
  bodyPivot: THREE.Group;
  bladderCoreGroup: THREE.Group;
  innerCoreMesh: THREE.Mesh;
  bodyRestY: number;
  tetherBaseLen: number;
  topApertureGroup: THREE.Group;
  snorkelRootPivot: THREE.Group;
  snorkelSegments: THREE.Group[];
  snorkelTipHead: THREE.Group;
  shellPlates: TetherUrchinPlateRig[];
  bladderSacs: TetherUrchinBladderRig[];
  spines: TetherUrchinSpineRig[];
  bladderOuterMat: THREE.MeshStandardMaterial;
  bladderInnerMat: THREE.MeshBasicMaterial;
  snorkelEyeMat: THREE.MeshBasicMaterial;
  spineTipMat: THREE.MeshStandardMaterial;
  teatherVeinMat: THREE.MeshStandardMaterial;
  dioramaGroup?: THREE.Group;
  waterRippleRings?: THREE.Mesh[];
  burstRingMesh?: THREE.Mesh;
  burstBubbles?: TetherUrchinBurstBubble[];
}

export interface TetherUrchinMeshOptions {
  pose?: TetherUrchinPosePreset;
  castShadows?: boolean;
  includeWaterDiorama?: boolean;
  includeScaleRunner?: boolean;
  includeBurstVfx?: boolean;
  /** Custom floating orb center elevation above the seabed holdfast (`y = 0`), auto-sizing the braided kelp-vine tether! */
  bodyCenterY?: number;
}

export interface TetherUrchinStateOverrides {
  /** 0 = snorkel sucked shut inside top sphincter, 1 = fully extended above waterline */
  snorkelExtend01?: number;
  /** 0 = compact 1.05m dormant orb, 1 = inflated puffer-mine with plates splayed & crimson bladders bulging */
  inflation01?: number;
  /** 0 = spines hidden inside pores, 1 = all 24 barbed crimson-tipped spines bristling 360° */
  spineExtend01?: number;
  /** Optional extra radial launch slide offset (meters) for projectile-burst animation */
  spineLaunchOffsetM?: number;
  /** 0 = dim depleted recharge glow, 1 = peak blazing Signal Crimson attack glow */
  chargeGlow01?: number;
  /** Underwater current lateral body sway & vertical bob */
  swayX?: number;
  swayZ?: number;
  bobY?: number;
  /** Subtle organic snorkel tip bend */
  snorkelBendX?: number;
  snorkelBendZ?: number;
  /** Independent periscope scanning orientation of snorkel sensory tip head */
  snorkelHeadYaw?: number;
  snorkelHeadPitch?: number;
  /** Bio-Teal eyespot brightness (0.15 depleted -> 1.0 living -> 1.8 alert flash) */
  snorkelEyeGlow01?: number;
  /** Top muscular sphincter pucker (0 relaxed open -> 1 pinched tight shut) */
  aperturePinch01?: number;
  /** Body squash/stretch & micro-tilt during inflation and spike volley recoil */
  bodyPitch?: number;
  bodyRoll?: number;
  bodyYaw?: number;
  bodySquashXZ?: number;
  bodySquashY?: number;
  /** Kelp-vine bio-teal vein glow (0 depleted -> 1 active) */
  veinGlow01?: number;
  /** Optional per-part staggered animation arrays */
  perBladderInflate?: number[];
  perPlateExpand?: number[];
  perEqExpand?: number[];
  perSpineExtend?: number[];
  perSpineLaunchOffsetM?: number[];
  perSpineScaleFade?: number[];
  /** Optional hydrostatic shockwave & cavitation bubble burst [0..1] on firing */
  burstWave01?: number;
  /** Optional gulp bubble release [0..1] when snorkel snaps shut */
  retractBubble01?: number;
  /** Continuous phase for animating concentric waterline ripples (when diorama present) */
  ripplePhase?: number;
}

// ==================== CACHED PROCEDURAL ORGANIC MARINE TEXTURES ====================

const urchinTexCache = new Map<string, THREE.CanvasTexture>();

function makeCachedUrchinTex(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = urchinTexCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  urchinTexCache.set(key, tex);
  return tex;
}

function makeSeededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** 1. Mottled Abyssal Sea-Slate Marine Chitin Plate Texture */
function createChitinPlateTex(): THREE.CanvasTexture | null {
  return makeCachedUrchinTex('tether_urchin_chitin_v1', 256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.45, h * 0.42, 14, w * 0.5, h * 0.5, w * 0.56);
    grad.addColorStop(0, '#5a6f85');
    grad.addColorStop(0.55, '#3d4f62');
    grad.addColorStop(0.88, '#283544');
    grad.addColorStop(1, '#1a232e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle organic mottled sea-skin speckles & pale pores
    const rnd = makeSeededRand(1108);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 2 + rnd() * 7;
      ctx.fillStyle = rnd() > 0.45 ? 'rgba(130,158,184,0.14)' : 'rgba(18,24,34,0.24)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine organic radial ridge striations
    ctx.strokeStyle = 'rgba(20,28,38,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + Math.cos(a) * 28, h * 0.5 + Math.sin(a) * 28);
      ctx.lineTo(w * 0.5 + Math.cos(a) * 116, h * 0.5 + Math.sin(a) * 116);
      ctx.stroke();
    }
  });
}

/** 2. Fiery Translucent Bioluminescent Puffer-Bladder Membrane Texture (Hot Peach Core -> Crimson -> Deep Magenta-Plum) */
function createBladderSacTex(): THREE.CanvasTexture | null {
  return makeCachedUrchinTex('tether_urchin_bladder_v1', 256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.46, h * 0.44, 12, w * 0.5, h * 0.5, w * 0.54);
    grad.addColorStop(0, '#ffd4a3');
    grad.addColorStop(0.28, '#ff734a');
    grad.addColorStop(0.62, '#eb244f');
    grad.addColorStop(0.88, '#9e1746');
    grad.addColorStop(1, '#57102c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle organic translucent bioluminescent membrane veins
    const rnd = makeSeededRand(7721);
    ctx.strokeStyle = 'rgba(255,220,185,0.26)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.5);
      ctx.quadraticCurveTo(
        w * 0.5 + Math.cos(a + 0.3) * 65,
        h * 0.5 + Math.sin(a + 0.3) * 65,
        w * 0.5 + Math.cos(a) * 124,
        h * 0.5 + Math.sin(a) * 124
      );
      ctx.stroke();
    }

    // Soft glowing cellular highlight spots
    for (let i = 0; i < 24; i++) {
      const x = w * 0.2 + rnd() * w * 0.6;
      const y = h * 0.2 + rnd() * h * 0.6;
      ctx.fillStyle = 'rgba(255,235,205,0.18)';
      ctx.beginPath();
      ctx.arc(x, y, 3 + rnd() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** 3. Ribbed Organic Snorkel Stalk Texture (Sea-Teal & Pale Sage-Ivory Horizontal Rings) */
function createSnorkelStalkTex(): THREE.CanvasTexture | null {
  return makeCachedUrchinTex('tether_urchin_snorkel_v1', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5f7e7c';
    ctx.fillRect(0, 0, w, h);

    const bands = 14;
    const bh = h / bands;
    for (let i = 0; i < bands; i++) {
      const y = i * bh;
      const g = ctx.createLinearGradient(0, y, 0, y + bh);
      g.addColorStop(0, '#2e4144');
      g.addColorStop(0.28, '#90aba4');
      g.addColorStop(0.55, '#bdd0c5');
      g.addColorStop(0.84, '#5a7877');
      g.addColorStop(1, '#26363a');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, bh);
    }

    // Subtle longitudinal organic skin mottling
    const rnd = makeSeededRand(3142);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(210,235,225,0.14)' : 'rgba(22,36,40,0.18)';
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** 4. Top Muscular Sphincter Aperture Texture (12 Pale Fleshy Radial Pleats around Dark Central Throat) */
function createAperturePleatTex(): THREE.CanvasTexture | null {
  return makeCachedUrchinTex('tether_urchin_aperture_v1', 256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = '#7e767b';
    ctx.fillRect(0, 0, w, h);

    // 12 sculpted pale fleshy radial folds
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const aMid = ((i + 0.5) / 12) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#a89f9f' : '#968d90';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, w * 0.48, a0, aMid);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#332d33';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * 34, cy + Math.sin(a0) * 34);
      ctx.lineTo(cx + Math.cos(a0) * 124, cy + Math.sin(a0) * 124);
      ctx.stroke();
    }

    // Recessed dark circular snorkel throat
    const throat = ctx.createRadialGradient(cx, cy, 8, cx, cy, 46);
    throat.addColorStop(0, '#090c11');
    throat.addColorStop(0.75, '#191c24');
    throat.addColorStop(1, 'rgba(55,48,54,0)');
    ctx.fillStyle = throat;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.fill();
  });
}

// ==================== PROCEDURAL ORGANIC GEOMETRY HELPERS ====================

/**
 * Builds a tapered organic tube along a 3D curve (used for gnarled kelp-vine mooring stems & seabed roots).
 */
function createTaperedVineGeometry(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  tubularSegs: number,
  radialSegs: number,
  bulgeAmp = 0.08
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = radiusStart + (radiusEnd - radiusStart) * t;
    const knotWave = 1 + Math.sin(t * Math.PI * 5) * bulgeAmp;

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const r = baseR * knotWave * (1 + Math.sin(ang * 3 + t * 6) * 0.06);
      v.copy(pt).addScaledVector(N, cos * r).addScaledVector(B, sin * r);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegs, t * 3);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d, b, c, d);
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
 * Sculpted Curved Spherical Marine Chitin Plate Geometry:
 * Watertight organic dome-lozenge patch curving seamlessly along a sphere of radius `sphereR`,
 * with smooth rounded bevel edges and local +Z facing radially outward from the orb center.
 */
function createCurvedUrchinPlateGeometry(
  arcRadX: number,
  arcRadY: number,
  sphereR: number,
  thickness: number
): THREE.BufferGeometry {
  const segR = 14; // radial contour rings (center -> rounded bevel rim -> back face)
  const segA = 20; // angular steps around rounded organic polygon perimeter
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Organic slightly-polygonal rounded shield silhouette factor
  const shapeRadius = (ang: number): number => 1.0 + 0.055 * Math.cos(ang * 6);

  // Build front outer curved dome (rings 0..4), rounded bevel edge (5..6), and inner back dome (7..8)
  const profile: Array<{ frac: number; zOff: number }> = [
    { frac: 0.0, zOff: thickness * 0.56 },
    { frac: 0.38, zOff: thickness * 0.54 },
    { frac: 0.72, zOff: thickness * 0.46 },
    { frac: 0.92, zOff: thickness * 0.28 },
    { frac: 1.0, zOff: 0.0 },
    { frac: 0.94, zOff: -thickness * 0.34 },
    { frac: 0.52, zOff: -thickness * 0.48 },
    { frac: 0.0, zOff: -thickness * 0.5 },
  ];

  const rings = profile.length;
  for (let rIdx = 0; rIdx < rings; rIdx++) {
    const { frac, zOff } = profile[rIdx];
    for (let aIdx = 0; aIdx <= segA; aIdx++) {
      const ang = (aIdx / segA) * Math.PI * 2;
      const sr = shapeRadius(ang) * frac;
      const ux = Math.cos(ang) * sr * arcRadX;
      const uy = Math.sin(ang) * sr * arcRadY;

      // Project angular offsets (ux, uy) onto the curved sphere surface centered at (0, 0, -sphereR)
      const rSphere = sphereR + zOff;
      const cosY = Math.cos(uy);
      const px = rSphere * Math.sin(ux) * cosY;
      const py = rSphere * Math.sin(uy);
      const pz = rSphere * Math.cos(ux) * cosY - sphereR;

      positions.push(px, py, pz);
      uvs.push(0.5 + Math.cos(ang) * sr * 0.48, 0.5 + Math.sin(ang) * sr * 0.48);
    }
  }

  const row = segA + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let a = 0; a < segA; a++) {
      const p0 = r * row + a;
      const p1 = (r + 1) * row + a;
      const p2 = (r + 1) * row + (a + 1);
      const p3 = r * row + (a + 1);
      indices.push(p0, p1, p3, p1, p2, p3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  void segR;
  return geo;
}

/**
 * Builds a raised circular volcanic spine-pore crater (outer dark-slate mound + pale fleshy inner lip + dark socket cavity)
 * oriented along local +Z.
 */
function createSpinePoreCraterMesh(
  outerMat: THREE.Material,
  lipMat: THREE.Material,
  cavityMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();
  const moundPts = [
    new THREE.Vector2(0.088 * scale, -0.015),
    new THREE.Vector2(0.072 * scale, 0.024 * scale),
    new THREE.Vector2(0.052 * scale, 0.044 * scale),
    new THREE.Vector2(0.036 * scale, 0.038 * scale),
    new THREE.Vector2(0.032 * scale, 0.012 * scale),
  ];
  const moundGeo = new THREE.LatheGeometry(moundPts, 14);
  moundGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(moundGeo, outerMat));

  // Pale dusty-mauve organic pore lip ring (exact match to Panel 01 & Panel 03!)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.042 * scale, 0.009 * scale, 7, 14), lipMat);
  lip.position.z = 0.04 * scale;
  g.add(lip);

  // Dark recessed launch socket cavity
  const cavity = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * scale, 0.022 * scale, 0.03 * scale, 10), cavityMat);
  cavity.rotation.x = Math.PI / 2;
  cavity.position.z = 0.026 * scale;
  g.add(cavity);

  return g;
}

/**
 * Builds a sculpted barbed organic venom quill spine (local +Z = outward launch axis):
 * Glossy bone-ivory shaft + 3 swept-back serrated barbs + glowing Signal Crimson venomous needle tip!
 */
function createBarbedVenomSpineGroup(
  length: number,
  boneMat: THREE.Material,
  tipMat: THREE.Material,
  tipGlowMat: THREE.Material,
  castShadows: boolean
): THREE.Group {
  const g = new THREE.Group();

  // Base bone-ivory tapered shaft (`0 .. 0.68 * length`)
  const shaftLen = length * 0.68;
  const shaftGeo = new THREE.CylinderGeometry(0.013, 0.03, shaftLen, 8);
  shaftGeo.rotateX(Math.PI / 2);
  const shaft = new THREE.Mesh(shaftGeo, boneMat);
  shaft.position.z = shaftLen * 0.5;
  shaft.castShadow = castShadows;
  g.add(shaft);

  // 3 sculpted swept-back serrated organic barbs along the quill shaft (Panel 04 Right!)
  for (let b = 0; b < 3; b++) {
    const zPos = shaftLen * (0.42 + b * 0.24);
    const barbAz = b * 2.15 + 0.4;
    const barbGeo = new THREE.ConeGeometry(0.011, 0.068, 5);
    const barb = new THREE.Mesh(barbGeo, boneMat);
    barb.position.set(Math.cos(barbAz) * 0.022, Math.sin(barbAz) * 0.022, zPos);
    // Point barb slightly backward & outward like a real porcupine/urchin quill barb!
    const dirOut = new THREE.Vector3(Math.cos(barbAz) * 0.68, Math.sin(barbAz) * 0.68, -0.73).normalize();
    barb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirOut);
    g.add(barb);
  }

  // Glowing Signal Crimson razor-sharp venomous needle tip (`0.66 * length .. length`)
  const tipLen = length * 0.36;
  const tipGeo = new THREE.ConeGeometry(0.0145, tipLen, 8);
  tipGeo.rotateX(Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, tipMat);
  tip.position.z = shaftLen + tipLen * 0.44;
  tip.castShadow = castShadows;
  g.add(tip);

  // Soft translucent crimson venom tip energy halo
  const haloGeo = new THREE.ConeGeometry(0.024, tipLen * 0.92, 8);
  haloGeo.rotateX(Math.PI / 2);
  const halo = new THREE.Mesh(haloGeo, tipGlowMat);
  halo.position.z = shaftLen + tipLen * 0.46;
  g.add(halo);

  return g;
}

// ==================== MAIN TETHER-URCHIN BUILDER ====================

export function createTetherUrchinMesh(options: TetherUrchinMeshOptions = {}): TetherUrchinRig {
  const {
    pose = 'dormant',
    castShadows = true,
    includeWaterDiorama = false,
    includeScaleRunner = false,
    includeBurstVfx = false,
    bodyCenterY,
  } = options;
  const bodyRestY = Math.max(1.1, bodyCenterY ?? TETHER_URCHIN_CONSTANTS.BODY_CENTER_Y);

  const texProp = (tex: THREE.CanvasTexture | null): { map?: THREE.CanvasTexture } => (tex ? { map: tex } : {});

  // ---- Organic Marine Xenobiology Materials ----
  const chitinTex = createChitinPlateTex();
  const chitinPlateMat = new THREE.MeshStandardMaterial({
    ...texProp(chitinTex),
    color: chitinTex ? '#dce8f5' : '#425569',
    roughness: 0.48,
    metalness: 0.08,
  });
  const poreRimMat = new THREE.MeshStandardMaterial({
    color: '#2e3c4c',
    roughness: 0.52,
    metalness: 0.08,
  });
  const poreLipMat = new THREE.MeshStandardMaterial({
    color: '#9b9194',
    roughness: 0.56,
    metalness: 0.04,
  });
  const cavityDarkMat = new THREE.MeshStandardMaterial({
    color: '#0e131a',
    roughness: 0.85,
    metalness: 0.02,
  });

  const bladderTex = createBladderSacTex();
  const bladderOuterMat = new THREE.MeshStandardMaterial({
    ...texProp(bladderTex),
    ...(bladderTex ? { emissiveMap: bladderTex } : {}),
    color: '#ff9678',
    emissive: new THREE.Color('#ff2b44'),
    emissiveIntensity: 0.12,
    roughness: 0.24,
    metalness: 0.02,
    transparent: true,
    opacity: 0.94,
  });
  const bladderInnerMat = new THREE.MeshBasicMaterial({
    color: '#ffd08e',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const innerBodyMat = new THREE.MeshStandardMaterial({
    color: '#1b2430',
    emissive: new THREE.Color('#0c131c'),
    emissiveIntensity: 0.06,
    roughness: 0.72,
  });

  const apertureTex = createAperturePleatTex();
  const apertureMat = new THREE.MeshStandardMaterial({
    ...texProp(apertureTex),
    color: apertureTex ? '#f0e8e6' : '#968d90',
    roughness: 0.58,
    metalness: 0.03,
  });

  const snorkelTex = createSnorkelStalkTex();
  const snorkelStalkMat = new THREE.MeshStandardMaterial({
    ...texProp(snorkelTex),
    color: snorkelTex ? '#ebf5f0' : '#73918d',
    roughness: 0.44,
    metalness: 0.04,
  });
  const snorkelHeadMat = new THREE.MeshStandardMaterial({
    color: '#7da19c',
    roughness: 0.36,
    metalness: 0.05,
  });
  const snorkelEyeMat = new THREE.MeshBasicMaterial({
    color: '#4efce8',
  });

  const kelpVineMat = new THREE.MeshStandardMaterial({
    color: '#4e6046',
    roughness: 0.74,
    metalness: 0.03,
  });
  const kelpVineDarkMat = new THREE.MeshStandardMaterial({
    color: '#324132',
    roughness: 0.8,
    metalness: 0.03,
  });
  const teatherVeinMat = new THREE.MeshStandardMaterial({
    color: '#438f82',
    emissive: new THREE.Color('#134842'),
    emissiveIntensity: 0.18,
    roughness: 0.52,
    metalness: 0.04,
  });

  const boneSpineMat = new THREE.MeshStandardMaterial({
    color: '#e6dec9',
    roughness: 0.34,
    metalness: 0.04,
  });
  const spineTipMat = new THREE.MeshStandardMaterial({
    color: '#ff3052',
    emissive: new THREE.Color('#ff1744'),
    emissiveIntensity: 1.15,
    roughness: 0.24,
    metalness: 0.04,
  });
  const spineTipGlowMat = new THREE.MeshBasicMaterial({
    color: '#ff3b5c',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const root = new THREE.Group();
  root.name = 'tetherUrchinRoot';

  // ==================== A. SEABED ROOT ANCHOR HOLDFAST (`y = 0.00 m`) ====================
  const rootAnchorGroup = new THREE.Group();
  rootAnchorGroup.name = 'rootAnchorGroup';
  root.add(rootAnchorGroup);

  const rand = makeSeededRand(1142);

  // Muscular central root-knot crown sitting flush on the seabed
  const rootKnot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), kelpVineDarkMat);
  rootKnot.scale.set(1.2, 0.75, 1.2);
  rootKnot.position.set(0, 0.075, 0);
  rootKnot.castShadow = castShadows;
  rootAnchorGroup.add(rootKnot);

  // 8 gnarled splayed branching organic root tendrils gripping the seabed (`y = 0.00 m`)
  for (let i = 0; i < 8; i++) {
    const az = (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const len = 0.42 + rand() * 0.14;
    const bend = (rand() - 0.5) * 0.32;
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(az) * 0.04, 0.12, Math.sin(az) * 0.04),
      new THREE.Vector3(Math.cos(az + bend * 0.4) * len * 0.45, 0.045, Math.sin(az + bend * 0.4) * len * 0.45),
      new THREE.Vector3(Math.cos(az + bend) * len * 0.85, 0.015, Math.sin(az + bend) * len * 0.85),
      new THREE.Vector3(Math.cos(az + bend * 1.2) * len, 0.008, Math.sin(az + bend * 1.2) * len),
    ]);
    const rMesh = new THREE.Mesh(
      createTaperedVineGeometry(c, 0.036, 0.008, 10, 6, 0.08),
      i % 2 === 0 ? kelpVineMat : kelpVineDarkMat
    );
    rMesh.castShadow = castShadows;
    rootAnchorGroup.add(rMesh);

    // Secondary rootlet fork on every second root
    if (i % 2 === 0) {
      const fStart = c.getPoint(0.5);
      const fAz = az + (i % 4 === 0 ? 0.42 : -0.42);
      const fCurve = new THREE.CatmullRomCurve3([
        fStart,
        new THREE.Vector3(Math.cos(fAz) * len * 0.78, 0.018, Math.sin(fAz) * len * 0.78),
        new THREE.Vector3(Math.cos(fAz) * len * 1.04, 0.006, Math.sin(fAz) * len * 1.04),
      ]);
      const fMesh = new THREE.Mesh(createTaperedVineGeometry(fCurve, 0.02, 0.006, 7, 5, 0.05), kelpVineDarkMat);
      rootAnchorGroup.add(fMesh);
    }
  }

  // ==================== B. BRAIDED KELP-VINE MOORING TETHER (`y = 0.06 -> 0.94 m`) ====================
  const tetherBasePivot = new THREE.Group();
  tetherBasePivot.name = 'tetherBasePivot';
  tetherBasePivot.position.set(0, 0.06, 0);
  root.add(tetherBasePivot);

  const tetherMidPivot = new THREE.Group();
  tetherMidPivot.name = 'tetherMidPivot';
  tetherMidPivot.position.set(0, 0.42, 0);
  tetherBasePivot.add(tetherMidPivot);

  const tetherGroup = new THREE.Group();
  tetherGroup.name = 'tetherGroup';
  tetherBasePivot.add(tetherGroup);

  // 3 intertwined helical kelp-vine stems braiding organically up into the floating orb!
  const tetherHeight = Math.max(0.5, bodyRestY - TETHER_URCHIN_CONSTANTS.BODY_RADIUS_M - 0.01);
  tetherMidPivot.position.set(0, tetherHeight * 0.45, 0);
  const helixRad = Math.max(Math.PI * 4.2, tetherHeight * Math.PI * 4.4);
  const curveSteps = Math.max(14, Math.min(48, Math.round(tetherHeight * 15)));
  const tubeSegs = Math.max(22, Math.min(64, Math.round(tetherHeight * 24)));
  const strandConfigs: Array<{ phase: number; rad: number; rStart: number; rEnd: number; mat: THREE.Material }> = [
    { phase: 0, rad: 0.042, rStart: 0.052, rEnd: 0.038, mat: kelpVineMat },
    { phase: (Math.PI * 2) / 3, rad: 0.042, rStart: 0.048, rEnd: 0.035, mat: kelpVineDarkMat },
    { phase: (Math.PI * 4) / 3, rad: 0.046, rStart: 0.032, rEnd: 0.026, mat: teatherVeinMat },
  ];
  for (const sc of strandConfigs) {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= curveSteps; s++) {
      const t = s / curveSteps;
      const y = t * tetherHeight;
      const twist = sc.phase + t * helixRad;
      // Pinch tighter at middle, flare slightly at root base & upper orb collar
      const env = 0.72 + Math.pow(Math.abs(t - 0.5) * 2, 1.8) * 0.52;
      const r = sc.rad * env;
      pts.push(new THREE.Vector3(Math.cos(twist) * r, y, Math.sin(twist) * r));
    }
    const vineMesh = new THREE.Mesh(
      createTaperedVineGeometry(new THREE.CatmullRomCurve3(pts), sc.rStart, sc.rEnd, tubeSegs, 7, 0.1),
      sc.mat
    );
    vineMesh.castShadow = castShadows;
    tetherGroup.add(vineMesh);
  }

  // Small trailing organic kelp fronds clinging evenly along the dynamic mooring stem
  const frondCount = Math.max(4, Math.min(18, Math.round(tetherHeight * 4.2)));
  const frondSpan = Math.max(0.4, tetherHeight - 0.28);
  for (let lf = 0; lf < frondCount; lf++) {
    const ly = 0.18 + (lf / Math.max(1, frondCount - 1)) * frondSpan;
    const laz = lf * 1.7 + 0.5;
    const frondGeo = new THREE.ConeGeometry(0.026, 0.14, 5);
    frondGeo.scale(1, 1, 0.35);
    const frond = new THREE.Mesh(frondGeo, kelpVineMat);
    frond.position.set(Math.cos(laz) * 0.055, ly, Math.sin(laz) * 0.055);
    frond.rotation.set(0.55, laz, 0.4);
    tetherGroup.add(frond);
  }

  // ==================== C. BUOYANT SPHERICAL MAIN BODY (`bodyPivot` at `y = bodyRestY`) ====================
  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'bodyPivot';
  bodyPivot.position.set(0, bodyRestY, 0);
  root.add(bodyPivot);

  const R = TETHER_URCHIN_CONSTANTS.BODY_RADIUS_M; // 0.525 m -> 1.05 m dormant diameter!

  // Inner dark muscular body sphere (visible in seam crevices & expands slightly during puffer inflation)
  const bladderCoreGroup = new THREE.Group();
  bladderCoreGroup.name = 'bladderCoreGroup';
  bodyPivot.add(bladderCoreGroup);

  const innerCore = new THREE.Mesh(new THREE.SphereGeometry(R * 0.89, 24, 18), innerBodyMat);
  innerCore.castShadow = castShadows;
  bladderCoreGroup.add(innerCore);

  // Muscular bottom root-collar cup receiving the braided kelp-vine tether
  const bottomCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.095, 0.14, 12), kelpVineDarkMat);
  bottomCollar.position.set(0, -R * 0.92, 0);
  bodyPivot.add(bottomCollar);

  // ---- 16 INDEPENDENTLY PIVOTED GLOWING TRANSLUCENT PUFFER-BLADDER SACS ----
  // Positioned strictly on the 8 interstitial meridians `az = (i + 0.5) * 45°` BETWEEN the 8 chitin armor columns
  // so when dormant they hide completely inside the closed plates, and when inflated they bulge cleanly as framed
  // translucent coral-crimson blisters without ever swallowing the slate-blue chitin plates or spine pores!
  const bladderSacs: TetherUrchinBladderRig[] = [];
  const sacGeo = new THREE.SphereGeometry(0.155, 18, 14);
  const sacCoreGeo = new THREE.SphereGeometry(0.095, 12, 10);

  // 8 Hero Equatorial Bulbous Bladders (`az = (i + 0.5) * 45°, el = 0°`)
  for (let i = 0; i < 8; i++) {
    const az = ((i + 0.5) / 8) * Math.PI * 2;
    const el = 0.0;
    const radialDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const pivot = new THREE.Group();
    pivot.name = `bladderSac_eq_${i}`;
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), radialDir);

    const sacMesh = new THREE.Mesh(sacGeo, bladderOuterMat);
    sacMesh.scale.set(0.96, 1.02, 0.72);
    pivot.add(sacMesh);

    const coreMesh = new THREE.Mesh(sacCoreGeo, bladderInnerMat);
    coreMesh.position.z = 0.028;
    pivot.add(coreMesh);

    bladderCoreGroup.add(pivot);
    bladderSacs.push({
      index: bladderSacs.length,
      band: 'equatorial',
      radialDir,
      baseRadius: R * 0.88,
      baseScale: new THREE.Vector3(0.98, 1.04, 0.82),
      pivot,
      sacMesh,
      coreMesh,
    });
  }

  // 8 Upper & Lower Interstitial Bladders (4 upper + 4 lower aligned on the interstitial meridians!)
  for (let i = 0; i < 8; i++) {
    const isUpper = i < 4;
    const k = i % 4;
    const az = ((k * 2 + (isUpper ? 0.5 : 1.5)) / 8) * Math.PI * 2;
    const el = isUpper ? 0.62 : -0.58;
    const radialDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const pivot = new THREE.Group();
    pivot.name = `bladderSac_pol_${i}`;
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), radialDir);

    const sacMesh = new THREE.Mesh(sacGeo, bladderOuterMat);
    sacMesh.scale.set(0.84, 0.84, 0.68);
    pivot.add(sacMesh);

    const coreMesh = new THREE.Mesh(sacCoreGeo, bladderInnerMat);
    coreMesh.position.z = 0.022;
    pivot.add(coreMesh);

    bladderCoreGroup.add(pivot);
    bladderSacs.push({
      index: bladderSacs.length,
      band: 'polar',
      radialDir,
      baseRadius: R * 0.84,
      baseScale: new THREE.Vector3(0.8, 0.82, 0.72),
      pivot,
      sacMesh,
      coreMesh,
    });
  }

  // ---- 16 INDEPENDENTLY PIVOTED CURVED MARINE CHITIN SHELL PLATES (8 UPPER + 8 LOWER) ----
  // Aligned onto the 8 meridional armor columns `az = i * 45°` (forming a tight interlocking slate-blue armor orb
  // when dormant, and framing the glowing coral bladders cleanly when splayed outward during inflation!)
  const shellPlates: TetherUrchinPlateRig[] = [];
  const upperPlateGeo = createCurvedUrchinPlateGeometry(0.41, 0.39, R, 0.048);
  const lowerPlateGeo = createCurvedUrchinPlateGeometry(0.41, 0.39, R, 0.048);

  // Upper 8-fold crown ring (latitude +33°, azimuth k * 45°)
  for (let i = 0; i < 8; i++) {
    const az = (i / 8) * Math.PI * 2;
    const el = 0.57; // +32.7°
    const radialDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const baseOffset = radialDir.clone().multiplyScalar(R);

    const pivot = new THREE.Group();
    pivot.name = `shellPlate_upper_${i}`;
    pivot.position.copy(baseOffset);
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), radialDir);

    const plateMesh = new THREE.Mesh(upperPlateGeo, chitinPlateMat);
    plateMesh.castShadow = castShadows;
    plateMesh.receiveShadow = true;
    pivot.add(plateMesh);

    // Raised circular volcanic urchin spine-pore crater centered on the curved plate!
    const crater = createSpinePoreCraterMesh(poreRimMat, poreLipMat, cavityDarkMat, 0.92);
    crater.position.z = 0.012;
    pivot.add(crater);

    bodyPivot.add(pivot);
    shellPlates.push({
      index: shellPlates.length,
      band: 'upper',
      azimuth: az,
      elevation: el,
      radialDir,
      baseOffset,
      pivot,
    });
  }

  // Lower 8-fold chitin ring (latitude -31°, aligned with upper armor columns at azimuth k * 45°)
  for (let i = 0; i < 8; i++) {
    const az = (i / 8) * Math.PI * 2;
    const el = -0.54; // -31°
    const radialDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const baseOffset = radialDir.clone().multiplyScalar(R);

    const pivot = new THREE.Group();
    pivot.name = `shellPlate_lower_${i}`;
    pivot.position.copy(baseOffset);
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), radialDir);

    const plateMesh = new THREE.Mesh(lowerPlateGeo, chitinPlateMat);
    plateMesh.castShadow = castShadows;
    plateMesh.receiveShadow = true;
    pivot.add(plateMesh);

    const crater = createSpinePoreCraterMesh(poreRimMat, poreLipMat, cavityDarkMat, 0.94);
    crater.position.z = 0.012;
    pivot.add(crater);

    bodyPivot.add(pivot);
    shellPlates.push({
      index: shellPlates.length,
      band: 'lower',
      azimuth: az,
      elevation: el,
      radialDir,
      baseOffset,
      pivot,
    });
  }

  // 8 Equatorial chitin bridge pads + hero spine-pore craters (joining upper & lower plates on azimuth k * 45°)
  const eqBandGeo = createCurvedUrchinPlateGeometry(0.32, 0.25, R, 0.044);
  const eqPorePivots: Array<{ pivot: THREE.Group; radialDir: THREE.Vector3; baseOffset: THREE.Vector3 }> = [];
  for (let i = 0; i < 8; i++) {
    const az = (i / 8) * Math.PI * 2;
    const radialDir = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)).normalize();
    const baseOffset = radialDir.clone().multiplyScalar(R * 0.99);
    const p = new THREE.Group();
    p.name = `eqSpineNodule_${i}`;
    p.position.copy(baseOffset);
    p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), radialDir);

    const eqPad = new THREE.Mesh(eqBandGeo, chitinPlateMat);
    eqPad.castShadow = castShadows;
    eqPad.receiveShadow = true;
    p.add(eqPad);

    const crater = createSpinePoreCraterMesh(poreRimMat, poreLipMat, cavityDarkMat, 1.04);
    crater.position.z = 0.014;
    p.add(crater);
    bodyPivot.add(p);
    eqPorePivots.push({ pivot: p, radialDir, baseOffset });
  }

  // ---- TOP MUSCULAR SPHINCTER APERTURE (`topApertureGroup`, Panel 03 Top-Down!) ----
  const topApertureGroup = new THREE.Group();
  topApertureGroup.name = 'topApertureGroup';
  topApertureGroup.position.set(0, R * 0.95, 0);
  bodyPivot.add(topApertureGroup);

  const sphincterRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.044, 10, 20), apertureMat);
  sphincterRim.rotation.x = Math.PI / 2;
  topApertureGroup.add(sphincterRim);

  const sphincterDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.17, 0.045, 18), apertureMat);
  sphincterDisk.position.y = -0.012;
  topApertureGroup.add(sphincterDisk);

  const throatPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.06, 12), cavityDarkMat);
  throatPlug.position.y = -0.005;
  topApertureGroup.add(throatPlug);

  // ==================== D. RETRACTABLE 4-SEGMENT ORGANIC SNORKEL & SENSORY HEAD ====================
  const snorkelRootPivot = new THREE.Group();
  snorkelRootPivot.name = 'snorkelRootPivot';
  snorkelRootPivot.position.set(0, 0.01, 0);
  topApertureGroup.add(snorkelRootPivot);

  const snorkelSegments: THREE.Group[] = [];
  let parentSnorkel: THREE.Group = snorkelRootPivot;
  const segLen = 0.16;
  const segRadii: Array<[number, number]> = [
    [0.041, 0.048],
    [0.036, 0.041],
    [0.033, 0.037],
    [0.031, 0.034],
  ];
  // Graceful organic S-curve matching Panel 01, Panel 03 Side & Panel 04 Left!
  const segBaseBends: Array<[number, number]> = [
    [0.24, -0.12],
    [-0.3, 0.16],
    [-0.22, 0.12],
    [0.26, -0.14],
  ];

  for (let s = 0; s < TETHER_URCHIN_CONSTANTS.SNORKEL_SEGMENT_COUNT; s++) {
    const segPivot = new THREE.Group();
    segPivot.name = `snorkelSegment_${s}`;
    segPivot.position.set(0, s === 0 ? 0 : segLen * 0.92, 0);
    segPivot.rotation.set(segBaseBends[s][0], 0, segBaseBends[s][1]);

    const [rTop, rBot] = segRadii[s];
    const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segLen, 14, 1), snorkelStalkMat);
    segMesh.position.y = segLen * 0.5;
    segMesh.castShadow = castShadows;
    segPivot.add(segMesh);

    // Subtle organic raised fleshy ring collar at each segment joint
    const jointRing = new THREE.Mesh(new THREE.TorusGeometry(rBot * 0.98, 0.0045, 6, 14), snorkelStalkMat);
    jointRing.rotation.x = Math.PI / 2;
    jointRing.position.y = segLen * 0.08;
    segPivot.add(jointRing);

    parentSnorkel.add(segPivot);
    snorkelSegments.push(segPivot);
    parentSnorkel = segPivot;
  }

  // Sculpted Organic Pod-Shaped Snorkel Sensory Tip Head (`snorkelTipHead`, Panel 04 Left!)
  const snorkelTipHead = new THREE.Group();
  snorkelTipHead.name = 'snorkelTipHead';
  snorkelTipHead.position.set(0, segLen * 0.94, 0);
  parentSnorkel.add(snorkelTipHead);

  const headProfile = [
    new THREE.Vector2(0.031, 0.0),
    new THREE.Vector2(0.056, 0.05),
    new THREE.Vector2(0.065, 0.105),
    new THREE.Vector2(0.05, 0.158),
    new THREE.Vector2(0.018, 0.184),
    new THREE.Vector2(0.0, 0.19),
  ];
  const headGeo = new THREE.LatheGeometry(headProfile, 16);
  headGeo.scale(0.84, 1.0, 1.18);
  const headPod = new THREE.Mesh(headGeo, snorkelHeadMat);
  headPod.castShadow = castShadows;
  snorkelTipHead.add(headPod);

  // Smooth organic vertical front sensory cleft (rounded capsule recess, not boxy!)
  const frontCleft = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.075, 6, 8), cavityDarkMat);
  frontCleft.scale.set(0.85, 1.0, 0.95);
  frontCleft.position.set(0, 0.102, 0.062);
  frontCleft.rotation.x = -0.16;
  snorkelTipHead.add(frontCleft);

  // 4 Glowing Bioluminescent Bio-Teal (`#18d8c0`) Eyespots (2 prominent lateral teardrops + 2 lower pores)
  for (const sx of [-1, 1]) {
    const mainEye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), snorkelEyeMat);
    mainEye.scale.set(0.62, 1.28, 0.98);
    mainEye.position.set(sx * 0.045, 0.108, 0.025);
    snorkelTipHead.add(mainEye);

    const lowerEye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), snorkelEyeMat);
    lowerEye.position.set(sx * 0.036, 0.06, 0.044);
    snorkelTipHead.add(lowerEye);
  }

  // ==================== E. 24 INDEPENDENTLY PIVOTED 360° BARBED VENOM SPINES ====================
  const spines: TetherUrchinSpineRig[] = [];

  const attachSpine = (
    band: 'upper' | 'equatorial' | 'lower',
    parentPivot: THREE.Group,
    radialDir: THREE.Vector3,
    length: number,
    attachedPlateIndex: number | null
  ): void => {
    const socketPivot = new THREE.Group();
    socketPivot.name = `spineSocket_${band}_${spines.length}`;
    socketPivot.position.set(0, 0, 0.034);
    parentPivot.add(socketPivot);

    const spineGroup = createBarbedVenomSpineGroup(length, boneSpineMat, spineTipMat, spineTipGlowMat, castShadows);
    spineGroup.name = `spineQuill_${spines.length}`;
    socketPivot.add(spineGroup);

    spines.push({
      index: spines.length,
      band,
      radialDir: radialDir.clone(),
      baseLength: length,
      socketPivot,
      spineGroup,
      attachedPlateIndex,
    });
  };

  // 8 Upper Band Spines (mounted on upper 8 shell plates)
  for (let i = 0; i < 8; i++) {
    attachSpine('upper', shellPlates[i].pivot, shellPlates[i].radialDir, 0.56, i);
  }
  // 8 Equatorial Band Spines (longest hero spikes, mounted on equatorial pore nodules)
  for (let i = 0; i < 8; i++) {
    attachSpine('equatorial', eqPorePivots[i].pivot, eqPorePivots[i].radialDir, 0.68, null);
  }
  // 8 Lower Band Spines (mounted on lower 8 shell plates)
  for (let i = 0; i < 8; i++) {
    const plateIdx = 8 + i;
    attachSpine('lower', shellPlates[plateIdx].pivot, shellPlates[plateIdx].radialDir, 0.54, plateIdx);
  }

  // ==================== F. OPTIONAL STUDIO WATERLINE CUTAWAY DIORAMA (PANEL 01!) ====================
  let dioramaGroup: THREE.Group | undefined;
  let waterRippleRings: THREE.Mesh[] | undefined;
  if (includeWaterDiorama) {
    dioramaGroup = new THREE.Group();
    dioramaGroup.name = 'waterlineDioramaGroup';

    // Layered Warm Ochre-Khaki Sandy Seabed Cutaway Base (`y = -0.16 .. 0.00 m`)
    const sandTopGeo = new THREE.BoxGeometry(2.34, 0.07, 2.34, 14, 1, 14);
    const sPos = sandTopGeo.attributes.position as THREE.BufferAttribute;
    for (let vi = 0; vi < sPos.count; vi++) {
      if (sPos.getY(vi) > 0) {
        const vx = sPos.getX(vi);
        const vz = sPos.getZ(vi);
        const ripple = Math.sin(vx * 3.8 + vz * 1.4) * 0.006 + Math.cos(vz * 4.2 - vx) * 0.004;
        sPos.setY(vi, sPos.getY(vi) + ripple);
      }
    }
    sandTopGeo.computeVertexNormals();
    const sandTop = new THREE.Mesh(
      sandTopGeo,
      new THREE.MeshStandardMaterial({ color: '#9e8f70', roughness: 0.94, metalness: 0.02 })
    );
    sandTop.position.set(0, -0.026, 0);
    sandTop.receiveShadow = true;
    dioramaGroup.add(sandTop);

    const earthSub = new THREE.Mesh(
      new THREE.BoxGeometry(2.36, 0.11, 2.36),
      new THREE.MeshStandardMaterial({ color: '#46423a', roughness: 0.96, metalness: 0.02 })
    );
    earthSub.position.set(0, -0.125, 0);
    dioramaGroup.add(earthSub);

    // Translucent Deep Aqua-Teal Water Column (`y = 0.00 .. WATERLINE_Y = 2.16 m`)
    const waterH = TETHER_URCHIN_CONSTANTS.WATERLINE_Y;
    const waterSideMat = new THREE.MeshStandardMaterial({
      color: '#3492a2',
      emissive: new THREE.Color('#0f3e4c'),
      emissiveIntensity: 0.25,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.21,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const waterTopMat = new THREE.MeshStandardMaterial({
      color: '#5ec0cc',
      emissive: new THREE.Color('#186170'),
      emissiveIntensity: 0.28,
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const waterCol = new THREE.Mesh(new THREE.BoxGeometry(2.32, waterH, 2.32), [
      waterSideMat,
      waterSideMat,
      waterTopMat,
      waterSideMat,
      waterSideMat,
      waterSideMat,
    ]);
    waterCol.position.set(0, waterH * 0.5, 0);
    waterCol.renderOrder = 15;
    dioramaGroup.add(waterCol);

    // Sculpted undulating organic water surface sheet at `y = WATERLINE_Y`
    const waveGeo = new THREE.PlaneGeometry(2.32, 2.32, 20, 20);
    waveGeo.rotateX(-Math.PI / 2);
    const wPos = waveGeo.attributes.position as THREE.BufferAttribute;
    for (let vi = 0; vi < wPos.count; vi++) {
      const wx = wPos.getX(vi);
      const wz = wPos.getZ(vi);
      const dist = Math.hypot(wx, wz);
      const wave =
        Math.sin(wx * 4.5 + wz * 2.2) * 0.016 +
        Math.cos(wz * 5.1 - wx * 2.4) * 0.012 +
        Math.sin(dist * 14.0) * 0.008 * Math.exp(-dist * 1.1);
      wPos.setY(vi, wave);
    }
    waveGeo.computeVertexNormals();
    const waveSurface = new THREE.Mesh(waveGeo, waterTopMat);
    waveSurface.position.set(0, waterH + 0.004, 0);
    waveSurface.renderOrder = 16;
    dioramaGroup.add(waveSurface);

    // Soft concentric surface meniscus ripples around the emerging snorkel stalk!
    const waterRippleRingsList: THREE.Mesh[] = [];
    for (const [rIn, rOut] of [
      [0.055, 0.075],
      [0.125, 0.145],
      [0.215, 0.232],
    ]) {
      const rippleMat = new THREE.MeshBasicMaterial({
        color: '#bfeef2',
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 28), rippleMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0.01, waterH + 0.012, 0.02);
      ring.renderOrder = 17;
      dioramaGroup.add(ring);
      waterRippleRingsList.push(ring);
    }

    root.add(dioramaGroup);
    waterRippleRings = waterRippleRingsList;
  }

  // ==================== G. OPTIONAL UNDERWATER HYDROSTATIC BURST & CAVITATION BUBBLES ====================
  let burstRingMesh: THREE.Mesh | undefined;
  let burstBubbles: TetherUrchinBurstBubble[] | undefined;
  if (includeBurstVfx) {
    const burstRingMat = new THREE.MeshBasicMaterial({
      color: '#a8f6f2',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    burstRingMesh = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 10, 36), burstRingMat);
    burstRingMesh.rotation.x = Math.PI / 2;
    burstRingMesh.visible = false;
    burstRingMesh.scale.setScalar(0.0001);
    burstRingMesh.renderOrder = 18;
    bodyPivot.add(burstRingMesh);

    const bubbleGeo = new THREE.SphereGeometry(0.032, 8, 6);
    burstBubbles = [];
    const bRand = makeSeededRand(7719);
    for (let bi = 0; bi < 18; bi++) {
      const az = (bi / 18) * Math.PI * 2 + (bRand() - 0.5) * 0.3;
      const el = (bRand() - 0.35) * 1.15;
      const dir = new THREE.Vector3(
        Math.cos(az) * Math.cos(el),
        Math.sin(el),
        Math.sin(az) * Math.cos(el)
      ).normalize();
      const bMat = new THREE.MeshBasicMaterial({
        color: bi % 3 === 0 ? '#d8ffff' : '#8ae8ee',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const bMesh = new THREE.Mesh(bubbleGeo, bMat);
      bMesh.visible = false;
      bMesh.scale.setScalar(0.0001);
      bMesh.renderOrder = 19;
      bodyPivot.add(bMesh);
      burstBubbles.push({
        mesh: bMesh,
        dir,
        speed: 0.95 + bRand() * 0.85,
        phase: bRand(),
        baseR: 0.55 + bRand() * 0.85,
      });
    }
  }

  if (includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(1.78, 0, 0.0);
    root.add(runner);
  }

  const rig: TetherUrchinRig = {
    root,
    rootAnchorGroup,
    tetherBasePivot,
    tetherMidPivot,
    tetherGroup,
    bodyPivot,
    bladderCoreGroup,
    innerCoreMesh: innerCore,
    bodyRestY,
    tetherBaseLen: tetherHeight,
    topApertureGroup,
    snorkelRootPivot,
    snorkelSegments,
    snorkelTipHead,
    shellPlates,
    bladderSacs,
    spines,
    bladderOuterMat,
    bladderInnerMat,
    snorkelEyeMat,
    spineTipMat,
    teatherVeinMat,
    dioramaGroup,
    waterRippleRings,
    burstRingMesh,
    burstBubbles,
  };

  // Apply requested initial pose preset cleanly
  if (pose === 'inflated') {
    applyTetherUrchinState(rig, {
      snorkelExtend01: 0,
      inflation01: 1,
      spineExtend01: 1,
      chargeGlow01: 1,
    });
  } else if (pose === 'retracted') {
    applyTetherUrchinState(rig, {
      snorkelExtend01: 0,
      inflation01: 0,
      spineExtend01: 0,
      chargeGlow01: 0.15,
    });
  } else {
    applyTetherUrchinState(rig, {
      snorkelExtend01: 1,
      inflation01: 0,
      spineExtend01: 0,
      chargeGlow01: 0.08,
    });
  }

  return rig;
}

// ==================== SEGMENTED STATE / POSE EVALUATOR (ANIMATION-READY API) ====================

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const COL_BLADDER_DORMANT = new THREE.Color('#3b182a');
const COL_BLADDER_INFLATED = new THREE.Color('#ff244c');
const COL_BLADDER_DIFF_DORMANT = new THREE.Color('#5a3044');
const COL_BLADDER_DIFF_INFLATED = new THREE.Color('#ffa882');
const COL_EYE_DIM = new THREE.Color('#1a5a56');
const COL_EYE_LIVING = new THREE.Color('#4efce8');
const COL_EYE_ALERT = new THREE.Color('#d8fffc');
const COL_VEIN_DIM = new THREE.Color('#102624');
const COL_VEIN_ACTIVE = new THREE.Color('#185e56');

/**
 * Cleanly positions all segmented Tether-Urchin pivots (`shellPlates`, `bladderSacs`, `spines`,
 * `snorkelSegments`, `bodyPivot`, `tetherBasePivot`) for dormant, alert-retracted, inflated burst,
 * or depleted recharge states.
 */
export function applyTetherUrchinState(rig: TetherUrchinRig, overrides: TetherUrchinStateOverrides = {}): void {
  const snorkel01 = clamp01(overrides.snorkelExtend01 ?? 1);
  const inflateRaw = Math.max(0, Math.min(1.25, overrides.inflation01 ?? 0));
  const inflate01 = clamp01(inflateRaw);
  const spine01 = clamp01(overrides.spineExtend01 ?? 0);
  const launchOff = Math.max(0, overrides.spineLaunchOffsetM ?? 0);
  const glow01 = clamp01(overrides.chargeGlow01 ?? inflate01);
  const swayX = overrides.swayX ?? 0;
  const swayZ = overrides.swayZ ?? 0;
  const bobY = overrides.bobY ?? 0;
  const bendX = overrides.snorkelBendX ?? 0;
  const bendZ = overrides.snorkelBendZ ?? 0;
  const headYaw = overrides.snorkelHeadYaw ?? 0;
  const headPitch = overrides.snorkelHeadPitch ?? 0;
  const eyeGlow = overrides.snorkelEyeGlow01 ?? 1.0;
  const aperturePinch = clamp01(overrides.aperturePinch01 ?? (1 - snorkel01) * 0.45);
  const bodyPitch = overrides.bodyPitch ?? 0;
  const bodyRoll = overrides.bodyRoll ?? 0;
  const bodyYaw = overrides.bodyYaw ?? 0;
  const squashXZ = overrides.bodySquashXZ ?? 1.0;
  const squashY = overrides.bodySquashY ?? 1.0;
  const veinGlow = clamp01(overrides.veinGlow01 ?? 0.72);
  const burstWave01 = clamp01(overrides.burstWave01 ?? 0);
  const retractBubble01 = clamp01(overrides.retractBubble01 ?? 0);

  const R = TETHER_URCHIN_CONSTANTS.BODY_RADIUS_M;

  // 1. Buoyant body sway, bob, squash/recoil & taut upward pull when inflated
  const inflateLift = inflateRaw * 0.06;
  const bodyY = rig.bodyRestY + bobY + inflateLift;
  rig.bodyPivot.position.set(swayX, bodyY, swayZ);
  rig.bodyPivot.rotation.set(swayZ * 0.25 + bodyPitch, bodyYaw, -swayX * 0.25 + bodyRoll);
  rig.bodyPivot.scale.set(squashXZ, squashY, squashXZ);

  // Exact trigonometric mooring attachment so the braided kelp-vine tether NEVER detaches from seabed or orb!
  const collarY = bodyY - R * 0.90 * squashY;
  const dy = Math.max(0.25, collarY - 0.06);
  rig.tetherBasePivot.rotation.set(Math.atan2(swayZ, dy), 0, -Math.atan2(swayX, dy));
  const distToCollar = Math.hypot(swayX, dy, swayZ);
  const stretchY = distToCollar / Math.max(0.25, rig.tetherBaseLen);
  const tetherThick = 1.0 - inflate01 * 0.07;
  rig.tetherGroup.scale.set(tetherThick, stretchY, tetherThick);

  // Kelp-vine bio-teal vein glow modulation (dims while recharging, recovers when ready)
  rig.teatherVeinMat.emissive.copy(COL_VEIN_DIM).lerp(COL_VEIN_ACTIVE, veinGlow);
  rig.teatherVeinMat.emissiveIntensity = 0.04 + veinGlow * 0.22;

  // 2. Inner puffer-bladder core & 16 bulging translucent crimson bladders
  // No double-scaling: innerCore stays inside the splayed shell, and each bladder sac scales cleanly into
  // the interstitial windows BETWEEN the dark slate-blue chitin armor ribs!
  const coreScale = 1.0 + inflateRaw * 0.18;
  rig.bladderCoreGroup.scale.setScalar(1.0);
  rig.innerCoreMesh.scale.setScalar(coreScale);

  rig.bladderOuterMat.color.copy(COL_BLADDER_DIFF_DORMANT).lerp(COL_BLADDER_DIFF_INFLATED, glow01);
  rig.bladderOuterMat.emissive.copy(COL_BLADDER_DORMANT).lerp(COL_BLADDER_INFLATED, glow01);
  rig.bladderOuterMat.emissiveIntensity = 0.06 + glow01 * 0.98;
  rig.bladderInnerMat.opacity = 0.04 + glow01 * 0.44;

  const perBladder = overrides.perBladderInflate;
  for (let i = 0; i < rig.bladderSacs.length; i++) {
    const b = rig.bladderSacs[i];
    const localInf = perBladder && i < perBladder.length ? Math.max(0, Math.min(1.25, perBladder[i])) : inflateRaw;
    if (localInf <= 0.015) {
      // Dormant: completely hidden behind the tightly interlocked slate-blue chitin armor shell!
      b.pivot.visible = false;
      b.pivot.scale.setScalar(0.0001);
      b.pivot.position.set(0, 0, 0);
    } else {
      b.pivot.visible = true;
      const rPos = b.baseRadius + localInf * (b.band === 'equatorial' ? 0.165 : 0.145);
      b.pivot.position.copy(b.radialDir).multiplyScalar(rPos);
      const sBoost = 0.35 + localInf * (b.band === 'equatorial' ? 0.85 : 0.72);
      b.pivot.scale.set(
        b.baseScale.x * sBoost,
        b.baseScale.y * sBoost,
        b.baseScale.z * (0.3 + localInf * 0.92)
      );
    }
  }

  // 3. 16 Curved Chitin Shell Plates slide radially outward & splay apart during puffer inflation!
  const perPlate = overrides.perPlateExpand;
  for (let i = 0; i < rig.shellPlates.length; i++) {
    const p = rig.shellPlates[i];
    const localExp = perPlate && i < perPlate.length ? Math.max(0, Math.min(1.25, perPlate[i])) : inflateRaw;
    const outDist = R + localExp * 0.14;
    p.pivot.position.copy(p.radialDir).multiplyScalar(outDist);
    // Subtle organic outward flare scale so plates frame the bulging bladders cleanly
    p.pivot.scale.setScalar(1.0 + localExp * 0.04);
  }

  // Push equatorial junction chitin pads & spine-pore craters outward in lockstep with the shell expansion
  const perEq = overrides.perEqExpand;
  for (let i = 0; i < 8; i++) {
    const eqNode = rig.bodyPivot.getObjectByName(`eqSpineNodule_${i}`);
    if (eqNode) {
      const localEq = perEq && i < perEq.length ? Math.max(0, Math.min(1.25, perEq[i])) : inflateRaw;
      const az = (i / 8) * Math.PI * 2;
      const dist = R * 0.99 + localEq * 0.14;
      eqNode.position.set(Math.cos(az) * dist, 0, Math.sin(az) * dist);
    }
  }

  // Top muscular sphincter lifts cleanly with the inflated upper dome & puckers tight when snorkel retracts
  rig.topApertureGroup.position.set(0, R * 0.95 + inflateRaw * 0.135, 0);
  const apXZ = (1.0 + inflateRaw * 0.08) * (1.0 - aperturePinch * 0.16);
  const apY = (1.0 + inflateRaw * 0.08) * (1.0 + aperturePinch * 0.22);
  rig.topApertureGroup.scale.set(apXZ, apY, apXZ);

  // 4. Retractable 4-Segment Snorkel Stalk (collapses cleanly to 0.0001 when retracted so Box3 stays tight!)
  const segBaseBends: Array<[number, number]> = [
    [0.24, -0.12],
    [-0.3, 0.16],
    [-0.22, 0.12],
    [0.26, -0.14],
  ];
  if (eyeGlow <= 1.0) {
    rig.snorkelEyeMat.color.copy(COL_EYE_DIM).lerp(COL_EYE_LIVING, clamp01(eyeGlow));
  } else {
    rig.snorkelEyeMat.color.copy(COL_EYE_LIVING).lerp(COL_EYE_ALERT, clamp01((eyeGlow - 1.0) / 0.8));
  }

  if (snorkel01 <= 0.005) {
    rig.snorkelRootPivot.visible = false;
    rig.snorkelRootPivot.scale.setScalar(0.0001);
    rig.snorkelTipHead.rotation.set(0, 0, 0);
  } else {
    rig.snorkelRootPivot.visible = true;
    rig.snorkelRootPivot.scale.set(0.65 + 0.35 * snorkel01, snorkel01, 0.65 + 0.35 * snorkel01);
    for (let s = 0; s < rig.snorkelSegments.length; s++) {
      const seg = rig.snorkelSegments[s];
      seg.rotation.set(
        segBaseBends[s][0] * snorkel01 + bendX * 0.25,
        0,
        segBaseBends[s][1] * snorkel01 + bendZ * 0.25
      );
    }
    rig.snorkelTipHead.rotation.set(headPitch * snorkel01, headYaw * snorkel01, 0);
  }

  // 5. 24 360° Barbed Venom Spines (collapsed to 0.0001 when dormant or spent -> zero Box3 bloat!)
  const perSpExt = overrides.perSpineExtend;
  const perSpLaunch = overrides.perSpineLaunchOffsetM;
  const perSpFade = overrides.perSpineScaleFade;
  for (let i = 0; i < rig.spines.length; i++) {
    const sp = rig.spines[i];
    const localExt = perSpExt && i < perSpExt.length ? clamp01(perSpExt[i]) : spine01;
    const localLaunch = perSpLaunch && i < perSpLaunch.length ? Math.max(0, perSpLaunch[i]) : launchOff;
    const localFade = perSpFade && i < perSpFade.length ? clamp01(perSpFade[i]) : 1.0;
    const effExt = localExt * localFade;
    if (effExt <= 0.005) {
      sp.spineGroup.visible = false;
      sp.spineGroup.scale.setScalar(0.0001);
      sp.spineGroup.position.set(0, 0, 0);
    } else {
      sp.spineGroup.visible = true;
      const radS = (0.75 + 0.25 * localExt) * localFade;
      sp.spineGroup.scale.set(radS, radS, effExt);
      sp.spineGroup.position.set(0, 0, localLaunch);
    }
  }

  // 6. Optional Underwater Hydrostatic Burst Shockwave Ring & Cavitation Bubbles
  if (rig.burstRingMesh) {
    const ringMat = rig.burstRingMesh.material as THREE.MeshBasicMaterial;
    if (burstWave01 <= 0.005 || burstWave01 >= 0.995) {
      rig.burstRingMesh.visible = false;
      rig.burstRingMesh.scale.setScalar(0.0001);
      ringMat.opacity = 0;
    } else {
      rig.burstRingMesh.visible = true;
      const eased = 1 - Math.pow(1 - burstWave01, 2.4);
      const ringScale = 0.85 + eased * 3.15;
      rig.burstRingMesh.scale.set(ringScale, ringScale, 1.0 + (1 - burstWave01) * 0.6);
      ringMat.opacity = Math.sin(burstWave01 * Math.PI) * 0.55 * (1 - burstWave01 * 0.35);
    }
  }

  if (rig.burstBubbles) {
    const showBurst = burstWave01 > 0.005 && burstWave01 < 0.995;
    const showRetract = !showBurst && retractBubble01 > 0.005 && retractBubble01 < 0.995;
    for (let bi = 0; bi < rig.burstBubbles.length; bi++) {
      const bb = rig.burstBubbles[bi];
      const bMat = bb.mesh.material as THREE.MeshBasicMaterial;
      if (showBurst) {
        const localT = clamp01(burstWave01 * 1.15 - bb.phase * 0.14);
        if (localT <= 0.005 || localT >= 0.995) {
          bb.mesh.visible = false;
          bb.mesh.scale.setScalar(0.0001);
          bb.mesh.position.set(0, 0, 0);
        } else {
          bb.mesh.visible = true;
          const radialDist = 0.56 + (1 - Math.pow(1 - localT, 2)) * 1.55 * bb.speed;
          const riseY = localT * localT * 0.82;
          bb.mesh.position.set(
            bb.dir.x * radialDist,
            bb.dir.y * radialDist * 0.85 + riseY,
            bb.dir.z * radialDist
          );
          const sc = bb.baseR * Math.sin(localT * Math.PI);
          bb.mesh.scale.setScalar(Math.max(0.0001, sc));
          bMat.opacity = Math.sin(localT * Math.PI) * 0.62;
        }
      } else if (showRetract && bi < 8) {
        const localT = clamp01(retractBubble01 * 1.25 - (bi / 8) * 0.25);
        if (localT <= 0.005 || localT >= 0.995) {
          bb.mesh.visible = false;
          bb.mesh.scale.setScalar(0.0001);
          bb.mesh.position.set(0, 0, 0);
        } else {
          bb.mesh.visible = true;
          const az = (bi / 8) * Math.PI * 2 + localT * 1.5;
          const rad = 0.06 + localT * 0.22;
          bb.mesh.position.set(
            Math.cos(az) * rad,
            R * 0.95 + localT * 0.72,
            Math.sin(az) * rad
          );
          const sc = (0.45 + (bi % 3) * 0.18) * Math.sin(localT * Math.PI);
          bb.mesh.scale.setScalar(Math.max(0.0001, sc));
          bMat.opacity = Math.sin(localT * Math.PI) * 0.55;
        }
      } else {
        bb.mesh.visible = false;
        bb.mesh.scale.setScalar(0.0001);
        bb.mesh.position.set(0, 0, 0);
        bMat.opacity = 0;
      }
    }
  }

  // 7. Optional Waterline Meniscus Ripples Animation (Studio Cutaway Diorama)
  if (rig.waterRippleRings && overrides.ripplePhase !== undefined) {
    const rPhase = overrides.ripplePhase;
    const rippleActivity = clamp01(snorkel01 * 0.85 + retractBubble01 * 1.1 + burstWave01 * 1.2);
    for (let ri = 0; ri < rig.waterRippleRings.length; ri++) {
      const ring = rig.waterRippleRings[ri];
      const rMat = ring.material as THREE.MeshBasicMaterial;
      const cycle = (rPhase * 0.55 + ri / rig.waterRippleRings.length) % 1;
      const sc = 0.65 + cycle * 1.35 + burstWave01 * 0.45;
      ring.scale.set(sc, sc, 1);
      ring.position.x = swayX * 0.65 + 0.01;
      ring.position.z = swayZ * 0.65 + 0.02;
      rMat.opacity = Math.sin(cycle * Math.PI) * 0.48 * Math.max(0.18, rippleActivity);
    }
  }
}

// ==================== 6-PANEL STUDIO TURNAROUND SCENE BUILDER ====================

export interface TetherUrchinStudioScenes {
  dormantDioramaSlot: THREE.Group;
  dormantDioramaRig: TetherUrchinRig;
  inflatedSlot: THREE.Group;
  inflatedRig: TetherUrchinRig;
  cleanDormantSlot: THREE.Group;
  cleanDormantRig: TetherUrchinRig;
  cleanTopDownSlot: THREE.Group;
  cleanTopDownRig: TetherUrchinRig;
}

/**
 * Builds the 4 dedicated studio showcase slots for `?modelInspect=prop:tether_urchin`:
 *  - Slot 0: Dormant Buoyant Tether-Urchin inside Cutaway Water Column + 1.8m Runner Scale (Panels 01 & 05)
 *  - Slot 1: Inflated Puffer-Mine Attack (Snorkel Retracted, Glowing Crimson Bladders, 24 360° Spines) (Panels 02 & 06)
 *  - Slot 2: Clean Standalone Dormant Tether-Urchin for unobstructed Side Elevation (Panel 03)
 *  - Slot 3: Clean Top-Down Dormant/Retracted Orb exposing the 12-pleated Sphincter & 8-fold Plates (Panel 04)
 */
export function createTetherUrchinStudioScenes(): TetherUrchinStudioScenes {
  const dormantDioramaRig = createTetherUrchinMesh({
    pose: 'dormant',
    castShadows: true,
    includeWaterDiorama: true,
    includeScaleRunner: true,
  });

  const inflatedRig = createTetherUrchinMesh({
    pose: 'inflated',
    castShadows: true,
  });

  const cleanDormantRig = createTetherUrchinMesh({
    pose: 'dormant',
    castShadows: true,
  });

  const cleanTopDownRig = createTetherUrchinMesh({
    pose: 'retracted',
    castShadows: true,
  });

  return {
    dormantDioramaSlot: dormantDioramaRig.root,
    dormantDioramaRig,
    inflatedSlot: inflatedRig.root,
    inflatedRig,
    cleanDormantSlot: cleanDormantRig.root,
    cleanDormantRig,
    cleanTopDownSlot: cleanTopDownRig.root,
    cleanTopDownRig,
  };
}
