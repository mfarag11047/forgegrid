import * as THREE from 'three';

/**
 * Stalk-Strider ("BIO-07") — High-Detail Articulated 3D Xenobotanical Model
 *
 * Designed directly from `.agents/style-references/concept_stalk_strider.jpg` in Bungie's
 * Marathon (2025) "Graphic Realism" × Alien Flora aesthetic, proportioned to match the
 * in-game Red Bamboo (`cryo_timber` / `red_forest`) stalk heights (~7.8m legs, ~10.25m total
 * dormant height, ~0.48m clump spread, ~0.095–0.135m culm radius).
 *
 * Every anatomical part is segmented onto clean hierarchical pivots so transformation
 * (Dormant Camouflage <-> Alerted Stalking) and procedural walking/lunge animations can
 * drive every leg joint, root claw, leaf sprig, neck tilt, petal hinge, and core filament
 * directly without rebuilding geometry.
 */

export const STALK_STRIDER_CONSTANTS = {
  LEG_COUNT: 6,
  COXA_LEN: 2.18,
  FEMUR_LEN: 1.86,
  TIBIA_LEN: 3.96,
  /** Total straight leg span (COXA + FEMUR + TIBIA = 8.00m, matching real Red Bamboo culms) */
  TOTAL_LEG_LEN: 8.0,
  HIP_RADIUS: 0.31,
  HIP_OFFSET_Y: -0.2,
  DORMANT_BODY_Y: 8.194,
  ALERTED_BODY_Y: 4.85,
  BUD_HEIGHT: 2.25,
} as const;

export interface StalkStriderLegRig {
  index: number;
  /** Outward azimuth in radians measured from +Z toward +X */
  baseAzimuth: number;
  dormantHipR: number;
  dormantFootR: number;
  alertedFootR: number;
  alertedCoxaAngle: number;
  hipYawPivot: THREE.Group;
  coxaPivot: THREE.Group;
  femurPivot: THREE.Group;
  kneePivot: THREE.Group;
  anklePivot: THREE.Group;
  rootProngs: Array<{
    pivot: THREE.Group;
    dormantPitch: number;
    alertedPitch: number;
  }>;
  leafSprigs: Array<{
    pivot: THREE.Group;
    dormantPitch: number;
    alertedPitch: number;
    baseRoll: number;
  }>;
}

export interface StalkStriderPetalRig {
  hingePivot: THREE.Group;
  isOuter: boolean;
  baseAzimuth: number;
  closedAngle: number;
  openAngle: number;
}

export interface StalkStriderRig {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  pelvisGroup: THREE.Group;
  neckPivot: THREE.Group;
  calyxGroup: THREE.Group;
  legs: StalkStriderLegRig[];
  outerPetals: StalkStriderPetalRig[];
  innerPetals: StalkStriderPetalRig[];
  coreGroup: THREE.Group;
  coreGlowMat: THREE.MeshStandardMaterial;
  petalInnerMat: THREE.MeshStandardMaterial;
  carpelClaws: THREE.Group[];
  spineClusters: THREE.Group[];
}

export interface StalkStriderPoseOverrides {
  /** Exact body height override (m) for crouch overshoot and weight drop */
  bodyYOverride?: number;
  /** Pelvis/body forward-backward lunge thrust along local +Z (m) while keeping all 6 feet locked to ground */
  bodyOffsetZ?: number;
  /** Additional body vertical offset (m) for stride bob or attack crouch */
  bodyBobY?: number;
  /** Pelvis & upper body pitch/roll/yaw (rad) for unrooting tremor & weight shift without breaking ground IK */
  bodyTiltX?: number;
  bodyTiltZ?: number;
  bodyYaw?: number;
  /** Neck pitch override (rad) — defaults to morph-interpolated pitch */
  neckPitch?: number;
  /** Neck yaw override (rad) for tracking the Runner */
  neckYaw?: number;
  /** Neck roll override (rad) for organic head-tilt during unfurling */
  neckRoll?: number;
  /** Calyx cup swell scale override (1.0 default) */
  calyxScale?: number;
  /** Per-leg normalized progress [0..1] for staggered coxa drape, root curl, leaf tuck, and radial foot target */
  legMorphs?: number[];
  /** Optional subtle per-leg coxa angle delta (rad) */
  legCoxaDelta?: number[];
  /** Per-leg radial foot delta (m), lift (m), and azimuth delta (rad) for tripod step-out & walking gait */
  legFootOffsets?: Array<{ dr?: number; dy?: number; dAz?: number }>;
  /** Override petal openness [0..1] independently of leg morph */
  bloom01?: number;
  /** Per-petal outer calyx sepal hinge angles (5 entries, rad) */
  outerPetalAngles?: number[];
  /** Per-petal main lotus petal hinge angles (5 entries, rad) */
  innerPetalAngles?: number[];
  /** Per-petal subtle lateral unfold flutter twist (5 entries, rad) */
  innerPetalRolls?: number[];
  /** Per-cluster Acid-Lime starburst cilia flare angles (5 entries, rad; -0.78 folded -> 0.0 full starburst) */
  spineFlareAngles?: number[];
  /** Per-claw Signal-Crimson central carpel claw pitch angles (5 entries, rad) */
  carpelClawAngles?: number[];
  /** Fine-grained core scale & bioluminescent emissive overrides */
  coreScaleOverride?: number;
  coreEmissiveOverride?: number;
  petalEmissiveOverride?: number;
}

export interface CreateStalkStriderOptions {
  pose?: 'dormant' | 'alerted';
  /** Direct morph value [0..1] overrides pose preset if provided */
  morph?: number;
  scale?: number;
  /** Adds a subtle 1.8m dark-grey Runner silhouette beside the base (studio inspection only) */
  includeScaleRunner?: boolean;
  castShadows?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

// =========================================================================
// 1. CACHED PROCEDURAL MARATHON BOTANICAL TEXTURES (BROWSER-SAFE & NODE-SAFE)
// =========================================================================

let cachedBambooTex: THREE.CanvasTexture | null | undefined;
let cachedPetalOuterTex: THREE.CanvasTexture | null | undefined;
let cachedPetalInnerTex: THREE.CanvasTexture | null | undefined;
let cachedPetalEmissiveTex: THREE.CanvasTexture | null | undefined;

function getBambooCulmTexture(): THREE.CanvasTexture | null {
  if (cachedBambooTex !== undefined) return cachedBambooTex;
  if (typeof document === 'undefined') {
    cachedBambooTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedBambooTex = null;
    return null;
  }

  // Smooth vertical shading from slightly brighter glossy waxy crimson in middle to dark umber ends
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0.0, '#5a1e1c');
  baseGrad.addColorStop(0.08, '#9e2b26');
  baseGrad.addColorStop(0.28, '#c2342c');
  baseGrad.addColorStop(0.55, '#b02c25');
  baseGrad.addColorStop(0.88, '#8d2420');
  baseGrad.addColorStop(1.0, '#4f1b19');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle longitudinal waxy bamboo fiber striations (clean graphic-realism feel, zero grunge)
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 256;
    const isLight = i % 3 === 0;
    ctx.fillStyle = isLight ? 'rgba(255, 165, 145, 0.085)' : 'rgba(24, 8, 10, 0.14)';
    ctx.fillRect(x, 0, isLight ? 2.2 : 1.6, 512);
  }

  // Subtle specular highlight band along one longitudinal ridge
  const sheen = ctx.createLinearGradient(0, 0, 256, 0);
  sheen.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  sheen.addColorStop(0.25, 'rgba(255,190,175,0.14)');
  sheen.addColorStop(0.5, 'rgba(0,0,0,0.06)');
  sheen.addColorStop(0.75, 'rgba(255,175,160,0.11)');
  sheen.addColorStop(1.0, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 512);

  // Crisp dark nodal sheath shadows at top & bottom borders
  const topShadow = ctx.createLinearGradient(0, 0, 0, 44);
  topShadow.addColorStop(0, 'rgba(20, 8, 10, 0.58)');
  topShadow.addColorStop(1, 'rgba(20, 8, 10, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, 256, 44);

  const botShadow = ctx.createLinearGradient(0, 468, 0, 512);
  botShadow.addColorStop(0, 'rgba(20, 8, 10, 0)');
  botShadow.addColorStop(1, 'rgba(20, 8, 10, 0.62)');
  ctx.fillStyle = botShadow;
  ctx.fillRect(0, 468, 256, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedBambooTex = tex;
  return tex;
}

function getPetalOuterTexture(): THREE.CanvasTexture | null {
  if (cachedPetalOuterTex !== undefined) return cachedPetalOuterTex;
  if (typeof document === 'undefined') {
    cachedPetalOuterTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedPetalOuterTex = null;
    return null;
  }

  // UV v=0 at bottom (canvas y=512 = petal base), v=1 at top (canvas y=0 = petal tip)
  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0.0, '#c4263a'); // Rich crimson base flush (Panel 01!)
  grad.addColorStop(0.24, '#8d1c2e');
  grad.addColorStop(0.46, '#2b1b29'); // Smooth transition to dark obsidian-plum
  grad.addColorStop(0.84, '#1b1622');
  grad.addColorStop(1.0, '#2a2232');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle radiating botanical longitudinal flutes
  ctx.save();
  for (let i = -8; i <= 8; i++) {
    const u = 0.5 + i * 0.058;
    ctx.strokeStyle = i === 0 ? 'rgba(235, 165, 185, 0.24)' : 'rgba(255, 195, 210, 0.07)';
    ctx.lineWidth = i === 0 ? 5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(256 + i * 10, 512);
    ctx.quadraticCurveTo(u * 512, 256, 256 + i * 4, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Clean pale lavender-rose outer margin rim highlight (Panel 01 & Panel 04!)
  const leftEdge = ctx.createLinearGradient(0, 0, 56, 0);
  leftEdge.addColorStop(0.0, 'rgba(215, 145, 170, 0.52)');
  leftEdge.addColorStop(0.35, 'rgba(130, 75, 102, 0.18)');
  leftEdge.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 56, 512);

  const rightEdge = ctx.createLinearGradient(512, 0, 456, 0);
  rightEdge.addColorStop(0.0, 'rgba(215, 145, 170, 0.52)');
  rightEdge.addColorStop(0.35, 'rgba(130, 75, 102, 0.18)');
  rightEdge.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(456, 0, 56, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPetalOuterTex = tex;
  return tex;
}

function getPetalInnerTexture(): THREE.CanvasTexture | null {
  if (cachedPetalInnerTex !== undefined) return cachedPetalInnerTex;
  if (typeof document === 'undefined') {
    cachedPetalInnerTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedPetalInnerTex = null;
    return null;
  }

  // Deep obsidian-plum outer rolled border (~14% margin) wrapping a lush velvety crimson blade & Acid-Lime throat!
  ctx.fillStyle = '#1b1422';
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted crimson inner petal blade with wide dark obsidian-plum margin (Concept Panel 04!)
  const bladeGrad = ctx.createLinearGradient(0, 512, 0, 56);
  bladeGrad.addColorStop(0.0, '#dcff38'); // Acid-Lime glowing nectar throat
  bladeGrad.addColorStop(0.16, '#ade818');
  bladeGrad.addColorStop(0.28, '#e62a3a'); // Vivid signal-crimson mid-blade
  bladeGrad.addColorStop(0.68, '#b51d30');
  bladeGrad.addColorStop(0.88, '#5a1628');
  bladeGrad.addColorStop(1.0, '#1e1524');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(256, 56);
  ctx.bezierCurveTo(398, 162, 434, 344, 404, 512);
  ctx.lineTo(108, 512);
  ctx.bezierCurveTo(78, 344, 114, 162, 256, 56);
  ctx.closePath();
  ctx.fill();

  // Sharp Acid-Lime radiating vascular starburst veins streaming up from the petal base (Panel 04!)
  ctx.save();
  for (let i = -7; i <= 7; i++) {
    const spread = i / 7;
    const reachY = 215 + Math.abs(spread) * 200;
    const veinGrad = ctx.createLinearGradient(256, 512, 256 + spread * 145, reachY);
    veinGrad.addColorStop(0.0, 'rgba(228, 255, 72, 0.98)');
    veinGrad.addColorStop(0.58, 'rgba(184, 236, 24, 0.78)');
    veinGrad.addColorStop(1.0, 'rgba(184, 236, 24, 0.0)');
    ctx.strokeStyle = veinGrad;
    ctx.lineWidth = i === 0 ? 15 : 6.2 - Math.abs(spread) * 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256 + i * 7, 512);
    ctx.quadraticCurveTo(256 + spread * 74, (512 + reachY) * 0.5, 256 + spread * 136, reachY);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle crisp pale rose-plum outer bevel rim around the petal perimeter
  ctx.strokeStyle = 'rgba(204, 152, 174, 0.46)';
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, 504, 504);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPetalInnerTex = tex;
  return tex;
}

function getPetalInnerEmissiveTexture(): THREE.CanvasTexture | null {
  if (cachedPetalEmissiveTex !== undefined) return cachedPetalEmissiveTex;
  if (typeof document === 'undefined') {
    cachedPetalEmissiveTex = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedPetalEmissiveTex = null;
    return null;
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  // Strictly illuminate the Acid-Lime nectar throat & sharp starburst veins at petal base (y = 256 -> 102)
  const rad = ctx.createRadialGradient(128, 256, 6, 128, 238, 118);
  rad.addColorStop(0.0, '#dcff3e');
  rad.addColorStop(0.38, '#a4e014');
  rad.addColorStop(0.72, '#243a04');
  rad.addColorStop(1.0, '#000000');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = -5; i <= 5; i++) {
    const spread = i / 5;
    const reachY = 104 + Math.abs(spread) * 86;
    ctx.strokeStyle = i === 0 ? '#e6ff54' : '#b2e818';
    ctx.lineWidth = i === 0 ? 7.5 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128 + i * 4.5, 256);
    ctx.lineTo(128 + spread * 66, reachY);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPetalEmissiveTex = tex;
  return tex;
}

// =========================================================================
// 2. CUSTOM HIGH-DETAIL SCULPTED GEOMETRY BUILDERS
// =========================================================================

/**
 * Builds a single sculpted bamboo internode extending downward from y = 0 to y = -length.
 * Features gentle hourglass bamboo tapering, double-lipped flared nodal collars at both ends,
 * and smooth vertical vertex coloring so lower tibia segments darken naturally to matte charcoal.
 */
function createBambooInternodeGeometry(
  length: number,
  rTop: number,
  rBot: number,
  topColorHex: number,
  botColorHex: number,
  radialSegs = 12
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const profile: Array<[number, number]> = [
    [0.0, 1.06],
    [0.025, 1.24], // Upper bamboo nodal ridge collar
    [0.055, 1.13],
    [0.085, 0.99],
    [0.25, 0.94],
    [0.5, 0.92], // Subtle bamboo waist pinch
    [0.75, 0.95],
    [0.915, 1.01],
    [0.945, 1.15],
    [0.975, 1.25], // Lower bamboo nodal ridge collar
    [1.0, 1.06],
  ];
  // LatheGeometry revolves around +Y; place points from bottom (-length) to top (0) for outward normals
  for (let i = profile.length - 1; i >= 0; i--) {
    const [t, rMult] = profile[i];
    const r = lerp(rTop, rBot, t) * rMult;
    const y = -t * length;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color(topColorHex);
  const cBot = new THREE.Color(botColorHex);
  const cNodeDark = new THREE.Color('#2d1213');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clamp(-y / length, 0, 1);
    tmp.copy(cTop).lerp(cBot, t);
    // Subtle darkening right in the bamboo nodal collar groove
    const nearNode = Math.max(0, 1 - Math.abs(t - 0.04) / 0.045) + Math.max(0, 1 - Math.abs(t - 0.96) / 0.045);
    if (nearNode > 0.01) {
      tmp.lerp(cNodeDark, clamp(nearNode * 0.42, 0, 0.45));
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Panel 04 "ORGANIC JOINT DETAIL" sleek crimson-bamboo double-lipped botanical knuckle:
 * a compact glossy deep-oxblood tendon condyle nestled tightly between sculpted beveled crimson
 * bamboo sheath collars so flexing from 0° (straight bamboo) to 130° (alerted knee) stays 100% organic.
 */
function createOrganicJointAssembly(
  radius: number,
  crimsonMat: THREE.Material,
  creaseMat: THREE.Material,
  castShadows: boolean
): THREE.Group {
  const g = new THREE.Group();

  // Compact glossy oxblood tendon condyle recessed snugly inside the double crimson bamboo lips
  const condyle = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.04, 14, 12), creaseMat);
  condyle.scale.set(1.02, 1.08, 1.02);
  condyle.castShadow = castShadows;
  condyle.receiveShadow = true;
  g.add(condyle);

  // Sculpted beveled crimson bamboo sheath flare cups framing the flexor crease cleanly
  const collarPts = [
    new THREE.Vector2(radius * 0.96, -radius * 0.24),
    new THREE.Vector2(radius * 1.24, -radius * 0.10),
    new THREE.Vector2(radius * 1.27, radius * 0.04),
    new THREE.Vector2(radius * 1.12, radius * 0.22),
    new THREE.Vector2(radius * 0.96, radius * 0.28),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPts, 14);

  const upperLip = new THREE.Mesh(collarGeo, crimsonMat);
  upperLip.position.y = radius * 0.46;
  upperLip.castShadow = castShadows;
  upperLip.receiveShadow = true;
  g.add(upperLip);

  const lowerLip = new THREE.Mesh(collarGeo, crimsonMat);
  lowerLip.rotation.x = Math.PI;
  lowerLip.position.y = -radius * 0.46;
  lowerLip.castShadow = castShadows;
  lowerLip.receiveShadow = true;
  g.add(lowerLip);

  return g;
}

/**
 * Builds a high-detail double-sided thick cupped 3D blossom petal anchored at (0, 0, 0).
 * Local +Y runs base -> pointed tip; local +Z faces OUTWARD from the flower center (obsidian back);
 * local -Z faces INWARD toward the glowing Acid-Lime core (velvet crimson + lime throat).
 * Uses 2 material groups: [0 = outer obsidian-crimson shell & rim, 1 = inner crimson-lime concave face].
 */
function createSculptedPetalGeometry(
  length: number,
  halfWidth: number,
  cupDepth: number,
  bellyOut: number,
  tipCurlIn: number
): THREE.BufferGeometry {
  const segU = 10; // across width [-1..1]
  const segV = 12; // base -> tip [0..1]
  const cols = segU + 1;
  const rows = segV + 1;
  const faceVerts = cols * rows;

  const positions: number[] = [];
  const uvs: number[] = [];

  const evalSurface = (uNorm: number, v: number, isInner: boolean): [number, number, number] => {
    // uNorm in [-1, 1], v in [0, 1]
    // Broad sculpted teardrop silhouette tapering cleanly to a sharp pointed tip at v=1
    const baseAttach = 0.24 * Math.pow(1 - v, 2.2);
    const widthCurve = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const w = halfWidth * clamp(widthCurve * (0.94 + 0.16 * Math.sin(v * Math.PI)) + baseAttach, 0, 1.12);
    const x = uNorm * w;

    // Longitudinal curvature: bellies outward (+Z) through mid-petal so closed bud forms a lush ovoid bulb,
    // then sweeps gently inward (-Z) toward the pointed apex
    const longZ = bellyOut * Math.sin(v * Math.PI) - tipCurlIn * Math.pow(v, 2.1);

    // Transverse concave cupping: edges curl inward (-Z) toward the core, center bows outward (+Z)
    const u2 = uNorm * uNorm;
    const cupZ = cupDepth * (1 - u2) * Math.sin(Math.pow(v, 0.85) * Math.PI);

    // Subtle raised botanical midrib keel on outer face
    const keel = !isInner ? 0.042 * Math.pow(1 - u2, 2) * Math.sin(v * Math.PI) : 0;

    // Fleshy waxy thickness tapering cleanly to crisp edges & pointed tip
    const thick = (0.075 * (1 - 0.68 * v) * (1 - 0.62 * u2) + 0.015) * (1 - 0.72 * Math.pow(v, 3));
    const y = v * length;
    const z = longZ + cupZ + (isInner ? -thick * 0.5 : thick * 0.5 + keel);
    return [x, y, z];
  };

  // 1) Outer vertices [0 .. faceVerts-1]
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const uNorm = u * 2 - 1;
      const [x, y, z] = evalSurface(uNorm, v, false);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  // 2) Inner vertices [faceVerts .. 2*faceVerts-1]
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const uNorm = u * 2 - 1;
      const [x, y, z] = evalSurface(uNorm, v, true);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const outerIndices: number[] = [];
  const innerIndices: number[] = [];

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      // Outer shell (+Z outward normal)
      outerIndices.push(a, b, d, a, d, c);
      // Inner concave shell (-Z inward normal)
      const ia = faceVerts + a;
      const ib = faceVerts + b;
      const ic = faceVerts + c;
      const id = faceVerts + d;
      innerIndices.push(ia, id, ib, ia, ic, id);
    }
  }

  // Perimeter rim stitch (connects outer & inner shells cleanly along left, right, and base edges)
  for (let iv = 0; iv < segV; iv++) {
    // Left edge (iu = 0)
    const o0 = iv * cols;
    const o1 = (iv + 1) * cols;
    const i0 = faceVerts + o0;
    const i1 = faceVerts + o1;
    outerIndices.push(o0, o1, i1, o0, i1, i0);
    // Right edge (iu = segU)
    const ro0 = iv * cols + segU;
    const ro1 = (iv + 1) * cols + segU;
    const ri0 = faceVerts + ro0;
    const ri1 = faceVerts + ro1;
    outerIndices.push(ro0, ri1, ro1, ro0, ri0, ri1);
  }
  for (let iu = 0; iu < segU; iu++) {
    // Base edge (iv = 0)
    const o0 = iu;
    const o1 = iu + 1;
    const i0 = faceVerts + o0;
    const i1 = faceVerts + o1;
    outerIndices.push(o0, i1, o1, o0, i0, i1);
  }

  const allIndices = [...outerIndices, ...innerIndices];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(allIndices);
  geo.addGroup(0, outerIndices.length, 0);
  geo.addGroup(outerIndices.length, innerIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single articulated sakura-pink bamboo leaf sprig (slender dark twig + 4–5 sharp
 * pointed lanceolate bamboo leaves matching Panel 01's distinctive pink sprigs).
 */
function createBambooLeafSprig(
  twigMat: THREE.Material,
  leafMatA: THREE.Material,
  leafMatB: THREE.Material,
  leafCount: number,
  scale: number,
  castShadows: boolean
): THREE.Group {
  const sprig = new THREE.Group();

  // Slender arching dark-crimson twig shooting outward along +X and slightly up (+Y)
  const twigPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28 * scale, 0.14 * scale, 0.02 * scale),
    new THREE.Vector3(0.62 * scale, 0.24 * scale, -0.02 * scale),
    new THREE.Vector3(0.92 * scale, 0.28 * scale, 0.01 * scale),
  ];
  const twig = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(twigPts), 7, 0.016 * scale, 5, false),
    twigMat
  );
  twig.castShadow = castShadows;
  sprig.add(twig);

  // Tapered pointed bamboo leaf blade shape
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.18, 0.085, 0.54, 0.018);
  leafShape.lineTo(0.62, 0);
  leafShape.lineTo(0.54, -0.018);
  leafShape.quadraticCurveTo(0.18, -0.085, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 5);

  for (let i = 0; i < leafCount; i++) {
    const t = 0.26 + (i / Math.max(1, leafCount - 1)) * 0.72;
    const basePt = new THREE.CatmullRomCurve3(twigPts).getPoint(t);
    const side = i % 2 === 0 ? 1 : -1;
    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMatA : leafMatB);
    leaf.position.copy(basePt);
    const lScale = scale * (0.72 + (1 - Math.abs(t - 0.62)) * 0.55);
    leaf.scale.set(lScale, lScale, lScale);
    leaf.rotation.set(side * 0.32, side * 0.48, 0.18 + side * 0.42);
    leaf.castShadow = castShadows;
    sprig.add(leaf);
  }

  return sprig;
}

/**
 * Builds a subtle 1.8m dark-grey Marathon Runner scale silhouette for Panel 01, Panel 03 & Animation Studio.
 */
export function createRunnerScaleSilhouette(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#1b212a',
    roughness: 0.9,
    metalness: 0.05,
  });

  // Legs
  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.055, 0.88, 8), mat);
    leg.position.set(sx, 0.44, 0);
    g.add(leg);
  }
  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.15, 0.58, 8), mat);
  torso.scale.set(1.1, 1, 0.65);
  torso.position.set(0, 1.16, 0);
  g.add(torso);
  // Arms
  for (const sx of [-0.26, 0.26]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.62, 7), mat);
    arm.position.set(sx, 1.12, 0);
    arm.rotation.z = sx > 0 ? 0.1 : -0.1;
    g.add(arm);
  }
  // Head + visor silhouette (tops out cleanly at 1.80m!)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), mat);
  head.scale.set(0.92, 1.08, 1.0);
  head.position.set(0, 1.66, 0);
  g.add(head);

  return g;
}

// =========================================================================
// 3. MAIN ARTICULATED STALK-STRIDER 3D MODEL BUILDER
// =========================================================================

export function createStalkStriderMesh(opts: CreateStalkStriderOptions = {}): StalkStriderRig {
  const castShadows = opts.castShadows ?? true;
  const scale = opts.scale ?? 1.0;

  const bambooTex = getBambooCulmTexture();
  const petalOuterTex = getPetalOuterTexture();
  const petalInnerTex = getPetalInnerTexture();
  const petalEmissiveTex = getPetalInnerEmissiveTexture();

  // Marathon Graphic-Realism Botanical PBR Materials
  const culmMat = new THREE.MeshStandardMaterial({
    map: bambooTex,
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.06,
  });

  const jointCrimsonMat = new THREE.MeshStandardMaterial({
    color: '#b42c26',
    roughness: 0.38,
    metalness: 0.08,
  });

  const jointCreaseMat = new THREE.MeshStandardMaterial({
    color: '#4d171c',
    roughness: 0.34,
    metalness: 0.1,
  });

  const obsidianCalyxMat = new THREE.MeshStandardMaterial({
    color: '#1c1622',
    roughness: 0.48,
    metalness: 0.1,
  });

  const darkCrimsonCuffMat = new THREE.MeshStandardMaterial({
    color: '#5c1a24',
    roughness: 0.5,
    metalness: 0.08,
  });

  const charcoalRootMat = new THREE.MeshStandardMaterial({
    color: '#1b1519',
    roughness: 0.78,
    metalness: 0.05,
  });

  const twigMat = new THREE.MeshStandardMaterial({
    color: '#6b2226',
    roughness: 0.65,
  });

  const leafMatA = new THREE.MeshStandardMaterial({
    color: '#ec8ca2',
    roughness: 0.62,
    side: THREE.DoubleSide,
  });

  const leafMatB = new THREE.MeshStandardMaterial({
    color: '#d45472',
    roughness: 0.64,
    side: THREE.DoubleSide,
  });

  const petalOuterMat = new THREE.MeshStandardMaterial({
    map: petalOuterTex,
    color: petalOuterTex ? '#ffffff' : '#241826',
    roughness: 0.44,
    metalness: 0.12,
  });

  const petalInnerMat = new THREE.MeshStandardMaterial({
    map: petalInnerTex,
    color: petalInnerTex ? '#ffffff' : '#b82436',
    emissive: new THREE.Color('#c8ff1c'),
    emissiveMap: petalEmissiveTex,
    emissiveIntensity: 0.0,
    roughness: 0.4,
    metalness: 0.06,
  });

  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: '#dcff38',
    emissive: new THREE.Color('#b8f014'),
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.02,
  });

  const carpelCrimsonMat = new THREE.MeshStandardMaterial({
    color: '#ee2244',
    emissive: new THREE.Color('#8a0c20'),
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.1,
  });

  const root = new THREE.Group();
  root.name = 'stalk_strider_root';

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'body_root';
  bodyRoot.position.y = STALK_STRIDER_CONSTANTS.DORMANT_BODY_Y;
  root.add(bodyRoot);

  // =========================================================================
  // A. PELVIS / LOWER CALYX CHALICE (Where all 6 bamboo legs converge!)
  // =========================================================================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'pelvis_calyx';
  bodyRoot.add(pelvisGroup);

  // Fluted dark obsidian-plum lower calyx bulb
  const pelvisPts = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.18, -0.66),
    new THREE.Vector2(0.36, -0.44),
    new THREE.Vector2(0.49, -0.18),
    new THREE.Vector2(0.56, 0.08),
    new THREE.Vector2(0.52, 0.28),
    new THREE.Vector2(0.42, 0.38),
  ];
  const pelvisChalice = new THREE.Mesh(new THREE.LatheGeometry(pelvisPts, 12), obsidianCalyxMat);
  pelvisChalice.castShadow = castShadows;
  pelvisChalice.receiveShadow = true;
  pelvisGroup.add(pelvisChalice);

  // Suspended underside dark ovule bulb visible between splayed legs in Panel 02
  const ovuleUnder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), darkCrimsonCuffMat);
  ovuleUnder.scale.set(1.0, 1.45, 1.0);
  ovuleUnder.position.y = -0.62;
  ovuleUnder.castShadow = castShadows;
  pelvisGroup.add(ovuleUnder);

  // 6 Sculpted overlapping armored sepal cuffs framing each leg hip socket
  const legAzimuthDeg = [36, 96, 152, -152, -96, -36];
  const dormantHipRadii = [0.28, 0.31, 0.30, 0.29, 0.32, 0.29];
  const dormantFootRadii = [0.35, 0.40, 0.38, 0.37, 0.41, 0.34];
  const alertedFootRadii = [2.68, 2.92, 2.78, 2.75, 2.95, 2.65];
  const alertedCoxaAngles = [0.11, 0.16, 0.14, 0.14, 0.17, 0.11];

  for (let i = 0; i < STALK_STRIDER_CONSTANTS.LEG_COUNT; i++) {
    const az = (legAzimuthDeg[i] * Math.PI) / 180;
    const cuff = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 7), i % 2 === 0 ? obsidianCalyxMat : darkCrimsonCuffMat);
    cuff.position.set(Math.sin(az) * 0.35, -0.22, Math.cos(az) * 0.35);
    cuff.rotation.set(Math.cos(az) * 0.3, 0, -Math.sin(az) * 0.3);
    cuff.rotation.x += Math.PI; // Point sheath downward over upper leg socket
    cuff.castShadow = castShadows;
    pelvisGroup.add(cuff);
  }

  // =========================================================================
  // B. 6 ARTICULATED 3-SEGMENT BAMBOO LEGS (Coxa -> Femur -> Knee -> Tibia -> Ankle -> 5 Root Claws)
  // =========================================================================
  const { COXA_LEN, FEMUR_LEN, TIBIA_LEN, HIP_OFFSET_Y } = STALK_STRIDER_CONSTANTS;
  const legs: StalkStriderLegRig[] = [];

  // Pre-build shared bamboo internode geometries for uniform nodal spacing & crisp detail
  const coxaSeg1Geo = createBambooInternodeGeometry(COXA_LEN * 0.5, 0.126, 0.122, 0x9b2422, 0xb22d26, 12);
  const coxaSeg2Geo = createBambooInternodeGeometry(COXA_LEN * 0.5, 0.122, 0.116, 0xb42e27, 0xbc3229, 12);
  const femurSeg1Geo = createBambooInternodeGeometry(FEMUR_LEN * 0.5, 0.116, 0.112, 0xc2352c, 0xb82e26, 12);
  const femurSeg2Geo = createBambooInternodeGeometry(FEMUR_LEN * 0.5, 0.112, 0.106, 0xb82e26, 0xa82923, 12);
  const tibiaSeg1Geo = createBambooInternodeGeometry(TIBIA_LEN * 0.34, 0.106, 0.101, 0xb42f28, 0x862420, 12);
  const tibiaSeg2Geo = createBambooInternodeGeometry(TIBIA_LEN * 0.34, 0.101, 0.096, 0x84231f, 0x451c1a, 12);
  const tibiaSeg3Geo = createBambooInternodeGeometry(TIBIA_LEN * 0.32, 0.096, 0.092, 0x431b19, 0x1b1519, 12);

  // Curved organic woody root claw geometry (anchored at origin, curving outward along +X and down -Y)
  const rootClawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.14, -0.06, 0),
    new THREE.Vector3(0.32, -0.14, 0.03),
    new THREE.Vector3(0.48, -0.04, -0.02),
  ]);
  const rootClawGeo = new THREE.TubeGeometry(rootClawCurve, 8, 0.036, 6, false);

  for (let i = 0; i < STALK_STRIDER_CONSTANTS.LEG_COUNT; i++) {
    const az = (legAzimuthDeg[i] * Math.PI) / 180;
    const dormantHipR = dormantHipRadii[i];

    // hipYawPivot aligns local +X with radial outward direction (sin(az), 0, cos(az))
    const hipYawPivot = new THREE.Group();
    hipYawPivot.name = `leg_${i}_hip_yaw`;
    hipYawPivot.rotation.y = Math.atan2(-Math.cos(az), Math.sin(az));
    bodyRoot.add(hipYawPivot);

    // 1. Coxa / Upper Culm Pivot (located at radial hip socket)
    const coxaPivot = new THREE.Group();
    coxaPivot.name = `leg_${i}_coxa`;
    coxaPivot.position.set(dormantHipR, HIP_OFFSET_Y, 0);
    hipYawPivot.add(coxaPivot);

    const coxaMesh1 = new THREE.Mesh(coxaSeg1Geo, culmMat);
    coxaMesh1.castShadow = castShadows;
    coxaMesh1.receiveShadow = true;
    coxaPivot.add(coxaMesh1);

    const coxaMesh2 = new THREE.Mesh(coxaSeg2Geo, culmMat);
    coxaMesh2.position.y = -COXA_LEN * 0.5;
    coxaMesh2.castShadow = castShadows;
    coxaMesh2.receiveShadow = true;
    coxaPivot.add(coxaMesh2);

    // Upper hip organic joint cap
    const hipJoint = createOrganicJointAssembly(0.125, jointCrimsonMat, jointCreaseMat, castShadows);
    coxaPivot.add(hipJoint);

    // 2. Femur / Mid Culm Pivot (Trochanter joint at y = -COXA_LEN)
    const femurPivot = new THREE.Group();
    femurPivot.name = `leg_${i}_femur`;
    femurPivot.position.set(0, -COXA_LEN, 0);
    coxaPivot.add(femurPivot);

    const trochJoint = createOrganicJointAssembly(0.122, jointCrimsonMat, jointCreaseMat, castShadows);
    femurPivot.add(trochJoint);

    const femur1 = new THREE.Mesh(femurSeg1Geo, culmMat);
    femur1.castShadow = castShadows;
    femur1.receiveShadow = true;
    femurPivot.add(femur1);

    const femur2 = new THREE.Mesh(femurSeg2Geo, culmMat);
    femur2.position.y = -FEMUR_LEN * 0.5;
    femur2.castShadow = castShadows;
    femur2.receiveShadow = true;
    femurPivot.add(femur2);

    // 3. Knee / Tibia Pivot (High pointed organic bamboo knee at y = -FEMUR_LEN)
    const kneePivot = new THREE.Group();
    kneePivot.name = `leg_${i}_knee`;
    kneePivot.position.set(0, -FEMUR_LEN, 0);
    femurPivot.add(kneePivot);

    // Prominent Panel 04 "Organic Joint Detail" double-lipped flared crimson knee knuckle!
    const kneeJoint = createOrganicJointAssembly(0.132, jointCrimsonMat, jointCreaseMat, castShadows);
    kneePivot.add(kneeJoint);

    const tibia1 = new THREE.Mesh(tibiaSeg1Geo, culmMat);
    tibia1.castShadow = castShadows;
    tibia1.receiveShadow = true;
    kneePivot.add(tibia1);

    const tibia2 = new THREE.Mesh(tibiaSeg2Geo, culmMat);
    tibia2.position.y = -TIBIA_LEN * 0.34;
    tibia2.castShadow = castShadows;
    tibia2.receiveShadow = true;
    kneePivot.add(tibia2);

    const tibia3 = new THREE.Mesh(tibiaSeg3Geo, culmMat);
    tibia3.position.y = -TIBIA_LEN * 0.68;
    tibia3.castShadow = castShadows;
    tibia3.receiveShadow = true;
    kneePivot.add(tibia3);

    // Leaf sprigs sprouting cleanly from alternating outer bamboo nodes (matches Panel 01!)
    const leafSprigs: StalkStriderLegRig['leafSprigs'] = [];
    if (i === 0 || i === 1 || i === 4 || i === 5) {
      const upperSprigPivot = new THREE.Group();
      upperSprigPivot.name = `leg_${i}_sprig_upper`;
      upperSprigPivot.position.set(0.09, -FEMUR_LEN * 0.5, 0);
      const upperSprig = createBambooLeafSprig(twigMat, leafMatA, leafMatB, 5, 0.85, castShadows);
      upperSprigPivot.add(upperSprig);
      femurPivot.add(upperSprigPivot);
      leafSprigs.push({
        pivot: upperSprigPivot,
        dormantPitch: 0.25,
        alertedPitch: -0.65,
        baseRoll: (i % 2 === 0 ? 1 : -1) * 0.18,
      });
    }
    if (i === 1 || i === 2 || i === 3 || i === 4) {
      const midSprigPivot = new THREE.Group();
      midSprigPivot.name = `leg_${i}_sprig_mid`;
      midSprigPivot.position.set(0.09, -TIBIA_LEN * 0.34, 0);
      const midSprig = createBambooLeafSprig(twigMat, leafMatA, leafMatB, 4, 0.74, castShadows);
      midSprigPivot.add(midSprig);
      kneePivot.add(midSprigPivot);
      leafSprigs.push({
        pivot: midSprigPivot,
        dormantPitch: 0.18,
        alertedPitch: -0.72,
        baseRoll: (i % 2 === 0 ? -1 : 1) * 0.24,
      });
    }

    // 4. Ankle & Articulated Woody Root Claw Cluster (exact ground contact at y = -TIBIA_LEN)
    const anklePivot = new THREE.Group();
    anklePivot.name = `leg_${i}_ankle`;
    anklePivot.position.set(0, -TIBIA_LEN, 0);
    kneePivot.add(anklePivot);

    // Tapered woody root crown / stilt-tip hoof
    const hoofTip = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.34, 7), charcoalRootMat);
    hoofTip.rotation.x = Math.PI; // Taper downward to point at y = 0
    hoofTip.position.y = 0.17;
    hoofTip.castShadow = castShadows;
    anklePivot.add(hoofTip);

    // 5 Individually articulated gnarled charcoal root claws (flared in ground when dormant, curled sharp when walking!)
    const rootProngs: StalkStriderLegRig['rootProngs'] = [];
    for (let r = 0; r < 5; r++) {
      const prongAz = (r / 5) * Math.PI * 2 + i * 0.45;
      const prongHolder = new THREE.Group();
      prongHolder.rotation.y = prongAz;
      prongHolder.position.y = 0.16;
      anklePivot.add(prongHolder);

      const prongPivot = new THREE.Group();
      prongPivot.name = `leg_${i}_root_${r}`;
      prongHolder.add(prongPivot);

      const prongMesh = new THREE.Mesh(rootClawGeo, charcoalRootMat);
      prongMesh.scale.setScalar(0.85 + (r % 3) * 0.16);
      prongMesh.castShadow = castShadows;
      prongPivot.add(prongMesh);

      rootProngs.push({
        pivot: prongPivot,
        dormantPitch: 0.05 + (r % 2) * 0.1,
        alertedPitch: -1.18, // Tucks upward/tightly into a sleek pointed walking root-claw!
      });
    }

    legs.push({
      index: i,
      baseAzimuth: az,
      dormantHipR,
      dormantFootR: dormantFootRadii[i],
      alertedFootR: alertedFootRadii[i],
      alertedCoxaAngle: alertedCoxaAngles[i],
      hipYawPivot,
      coxaPivot,
      femurPivot,
      kneePivot,
      anklePivot,
      rootProngs,
      leafSprigs,
    });
  }

  // =========================================================================
  // C. NECK PIVOT, SEALED CALYX CUP, 5 MAIN LOTUS PETALS + 5 DARK OUTER SEPALS & PREDATORY CORE
  // =========================================================================
  const neckPivot = new THREE.Group();
  neckPivot.name = 'neck_pivot';
  neckPivot.position.set(0, 0.2, 0);
  bodyRoot.add(neckPivot);

  // Solid obsidian-plum neck ball seals the rear pelvis-to-calyx transition at any pitch angle (zero bleed in Panel 06!)
  const neckSealBall = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), obsidianCalyxMat);
  neckSealBall.castShadow = castShadows;
  neckSealBall.receiveShadow = true;
  neckPivot.add(neckSealBall);

  const calyxGroup = new THREE.Group();
  calyxGroup.name = 'calyx_cup';
  neckPivot.add(calyxGroup);

  // Fully closed solid obsidian-plum flower receptacle cup strictly behind the petal hinges
  const calyxPts = [
    new THREE.Vector2(0.0, -0.26),
    new THREE.Vector2(0.28, -0.22),
    new THREE.Vector2(0.45, -0.04),
    new THREE.Vector2(0.46, 0.12),
    new THREE.Vector2(0.34, 0.14),
    new THREE.Vector2(0.0, 0.12),
  ];
  const calyxMesh = new THREE.Mesh(new THREE.LatheGeometry(calyxPts, 10), obsidianCalyxMat);
  calyxMesh.castShadow = castShadows;
  calyxMesh.receiveShadow = true;
  calyxGroup.add(calyxMesh);

  // 5 Broad Cupped Main Lotus Petals (`innerPetals`: 72° symmetry, p=0 points straight UP when Alerted!)
  // & 5 Smaller Dark Outer Calyx Sepals (`outerPetals`: +36° interleaved, dark both sides so blossom reads cleanly as 5-petal!)
  const mainPetalGeo = createSculptedPetalGeometry(2.15, 0.68, 0.2, 0.34, 0.23);
  const outerSepalGeo = createSculptedPetalGeometry(1.52, 0.44, 0.14, 0.26, 0.14);

  const outerPetals: StalkStriderPetalRig[] = [];
  const innerPetals: StalkStriderPetalRig[] = [];

  for (let p = 0; p < 5; p++) {
    // Outer calyx sepals sit at +36° between main petals, wrapping lower dormant bud & peeking subtly behind open flower
    const az = Math.PI + ((p + 0.5) / 5) * Math.PI * 2;
    const radHolder = new THREE.Group();
    radHolder.rotation.y = az;
    calyxGroup.add(radHolder);

    const hingePivot = new THREE.Group();
    hingePivot.name = `outer_petal_${p}`;
    hingePivot.position.set(0, 0.06, 0.35);
    radHolder.add(hingePivot);

    const sepalMesh = new THREE.Mesh(outerSepalGeo, [petalOuterMat, obsidianCalyxMat]);
    sepalMesh.castShadow = castShadows;
    sepalMesh.receiveShadow = true;
    hingePivot.add(sepalMesh);

    outerPetals.push({
      hingePivot,
      isOuter: true,
      baseAzimuth: az,
      closedAngle: 0.02,
      openAngle: 1.38,
    });
  }

  for (let p = 0; p < 5; p++) {
    // Main broad cupped lotus petals: p = 0 sits at azimuth PI -> points straight UP when neck pitches forward!
    const az = Math.PI + (p / 5) * Math.PI * 2;
    const radHolder = new THREE.Group();
    radHolder.rotation.y = az;
    calyxGroup.add(radHolder);

    const hingePivot = new THREE.Group();
    hingePivot.name = `inner_petal_${p}`;
    hingePivot.position.set(0, 0.14, 0.28);
    radHolder.add(hingePivot);

    const petalMesh = new THREE.Mesh(mainPetalGeo, [petalOuterMat, petalInnerMat]);
    petalMesh.castShadow = castShadows;
    petalMesh.receiveShadow = true;
    hingePivot.add(petalMesh);

    innerPetals.push({
      hingePivot,
      isOuter: false,
      baseAzimuth: az,
      closedAngle: 0.0,
      openAngle: 1.28,
    });
  }

  // =========================================================================
  // D. RADIANT 5-POINTED ACID-LIME STARBURST CORE & 5 CRIMSON HOOKED STIGMA CLAWS
  // =========================================================================
  const coreGroup = new THREE.Group();
  coreGroup.name = 'blossom_core';
  coreGroup.position.set(0, 0.22, 0);
  calyxGroup.add(coreGroup);

  // Clean bright Acid-Lime central nectar cushion (unobstructed radiant center!)
  const nectarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.14, 15), coreGlowMat);
  nectarRing.position.y = 0.03;
  coreGroup.add(nectarRing);

  // 5 Radial Acid-Lime Starburst Filament Fans aligned strictly along the 5 main petal midribs (45 sharp spines!)
  const spineClusters: THREE.Group[] = [];
  const spineGeo = new THREE.ConeGeometry(0.032, 1.0, 5);
  spineGeo.translate(0, 0.5, 0); // Anchor at base y=0, pointing along +Y

  for (let p = 0; p < 5; p++) {
    const az = Math.PI + (p / 5) * Math.PI * 2;
    const clusterHolder = new THREE.Group();
    clusterHolder.rotation.y = az;
    coreGroup.add(clusterHolder);

    const cluster = new THREE.Group();
    cluster.name = `core_spines_${p}`;
    clusterHolder.add(cluster);

    for (let s = -4; s <= 4; s++) {
      const frac = s / 4; // [-1 .. 1]
      const spineLen = 1.12 - Math.abs(frac) * 0.72 + (s % 2 === 0 ? 0.06 : -0.04);
      const spine = new THREE.Mesh(spineGeo, coreGlowMat);
      spine.scale.set(0.88 - Math.abs(frac) * 0.28, spineLen, 0.88 - Math.abs(frac) * 0.28);
      spine.position.set(frac * 0.14, 0.06, 0.12);
      // Fan smoothly outward right over the 5 main petal midribs (exact match to Concept Panel 04!)
      spine.rotation.x = 1.26 + Math.abs(frac) * 0.08;
      spine.rotation.z = -frac * 0.44;
      cluster.add(spine);
    }
    spineClusters.push(cluster);
  }

  // 5 Glossy Signal-Crimson Hooked Central Carpel / Stigma Claws (Panel 02 & Panel 04!)
  const carpelClaws: THREE.Group[] = [];
  const carpelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.04, 0.06),
    new THREE.Vector3(0, 0.34, 0.34),
    new THREE.Vector3(0, 0.48, 0.22),
    new THREE.Vector3(0, 0.34, 0.04),
  ]);
  const carpelGeo = new THREE.TubeGeometry(carpelCurve, 10, 0.068, 7, false);
  const carpelTipGeo = new THREE.ConeGeometry(0.062, 0.2, 6);

  for (let c = 0; c < 5; c++) {
    const az = Math.PI + ((c + 0.5) / 5) * Math.PI * 2;
    const clawHolder = new THREE.Group();
    clawHolder.rotation.y = az;
    coreGroup.add(clawHolder);

    const clawPivot = new THREE.Group();
    clawPivot.name = `carpel_claw_${c}`;
    clawHolder.add(clawPivot);

    const clawMesh = new THREE.Mesh(carpelGeo, carpelCrimsonMat);
    clawMesh.castShadow = castShadows;
    clawPivot.add(clawMesh);

    const clawTip = new THREE.Mesh(carpelTipGeo, carpelCrimsonMat);
    clawTip.position.set(0, 0.32, 0.02);
    clawTip.rotation.x = -Math.PI * 0.72;
    clawPivot.add(clawTip);

    carpelClaws.push(clawPivot);
  }

  // Optional 1.8m Runner Scale Silhouette beside the base (strictly studio inspection)
  if (opts.includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(1.08, 0, 0.25);
    root.add(runner);
  }

  const rig: StalkStriderRig = {
    root,
    bodyRoot,
    pelvisGroup,
    neckPivot,
    calyxGroup,
    legs,
    outerPetals,
    innerPetals,
    coreGroup,
    coreGlowMat,
    petalInnerMat,
    carpelClaws,
    spineClusters,
  };

  const initialMorph = opts.morph !== undefined ? opts.morph : opts.pose === 'alerted' ? 1 : 0;
  applyStalkStriderPose(rig, initialMorph);

  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  return rig;
}

// =========================================================================
// 4. DETERMINISTIC 3-SEGMENT ANALYTICAL IK & TRANSFORMATION POSE SOLVER
// =========================================================================

/**
 * Applies a continuous morph posture in [0, 1] (`0 = Dormant Camouflage`, `1 = Alerted / Stalking`)
 * using exact 3-segment analytical 2-bone IK from trochanter to ground so ALL 6 foot root-tips
 * remain planted cleanly on y = 0.00m across the entire transformation range.
 */
export function applyStalkStriderPose(
  rig: StalkStriderRig,
  morph01: number,
  overrides: StalkStriderPoseOverrides = {}
): void {
  const m = clamp(morph01, 0, 1);
  const s = smoothstep(m);
  const bloom = clamp(overrides.bloom01 ?? s, 0, 1);

  const { COXA_LEN, FEMUR_LEN, TIBIA_LEN, DORMANT_BODY_Y, ALERTED_BODY_Y, HIP_OFFSET_Y } = STALK_STRIDER_CONSTANTS;

  const bodyY = (overrides.bodyYOverride ?? lerp(DORMANT_BODY_Y, ALERTED_BODY_Y, s)) + (overrides.bodyBobY ?? 0);
  const bodyOffsetZ = overrides.bodyOffsetZ ?? 0;
  rig.bodyRoot.position.y = bodyY;
  rig.bodyRoot.position.z = bodyOffsetZ;
  // Apply weight-shift lean/tremor onto pelvisGroup & neckPivot so bodyRoot stays level for 0.000m ground IK!
  const tiltX = overrides.bodyTiltX ?? 0;
  const tiltZ = overrides.bodyTiltZ ?? 0;
  const bodyYaw = overrides.bodyYaw ?? 0;
  rig.pelvisGroup.rotation.set(tiltX, bodyYaw, tiltZ);

  // 1. Solve exact 3-segment analytical leg IK for each of the 6 legs
  for (let i = 0; i < rig.legs.length; i++) {
    const leg = rig.legs[i];
    const footOv = overrides.legFootOffsets?.[i];
    const legS = clamp(overrides.legMorphs?.[i] ?? s, 0, 1);

    // Nominal root-space foot target polar coordinates
    const baseAz = leg.baseAzimuth + (footOv?.dAz ?? 0);
    const baseRFoot = lerp(leg.dormantFootR, leg.alertedFootR, legS) + (footOv?.dr ?? 0);

    // Compensate bodyOffsetZ in exact body-relative polar XZ so all 6 feet stay 100% locked to world ground during lunges
    let az = baseAz;
    let rFoot = baseRFoot;
    if (Math.abs(bodyOffsetZ) > 1e-5) {
      const fx = baseRFoot * Math.sin(baseAz);
      const fz = baseRFoot * Math.cos(baseAz) - bodyOffsetZ;
      az = Math.atan2(fx, fz);
      rFoot = Math.hypot(fx, fz);
    }
    leg.hipYawPivot.rotation.y = Math.atan2(-Math.cos(az), Math.sin(az));

    // Coxa hangs razor-straight in Dormant (+0.01 rad), drapes tightly down (+6–10°) in Alerted (Panel 02!)
    const theta0 = lerp(0.01, leg.alertedCoxaAngle, legS) + (overrides.legCoxaDelta?.[i] ?? 0);
    leg.coxaPivot.rotation.z = theta0;

    // World position of trochanter (distal tip of coxa) in radial-outward (+X) / vertical (+Y) plane
    const rTroch = leg.dormantHipR + COXA_LEN * Math.sin(theta0);
    const yTroch = bodyY + HIP_OFFSET_Y - COXA_LEN * Math.cos(theta0);

    // Target foot height
    const yFoot = footOv?.dy ?? 0;

    const dx = rFoot - rTroch;
    const dy = yFoot - yTroch; // negative (foot is below trochanter)
    const maxReach = FEMUR_LEN + TIBIA_LEN - 0.002;
    const minReach = Math.abs(TIBIA_LEN - FEMUR_LEN) + 0.06;
    const dist = clamp(Math.hypot(dx, dy), minReach, maxReach);

    // Angle from -Y toward +X
    const phi = Math.atan2(dx, Math.max(0.001, -dy));
    const cosA = clamp((FEMUR_LEN * FEMUR_LEN + dist * dist - TIBIA_LEN * TIBIA_LEN) / (2 * FEMUR_LEN * dist), -1, 1);
    const A = Math.acos(cosA);
    const cosK = clamp(
      (FEMUR_LEN * FEMUR_LEN + TIBIA_LEN * TIBIA_LEN - dist * dist) / (2 * FEMUR_LEN * TIBIA_LEN),
      -1,
      1
    );
    const K = Math.acos(cosK);

    // High-knee arachnid bend: femur angles UP & OUT, tibia folds back DOWN to ground!
    const femurWorldAngle = phi + A;
    const kneeLocalAngle = -(Math.PI - K);
    const tibiaWorldAngle = femurWorldAngle + kneeLocalAngle;

    leg.femurPivot.rotation.z = femurWorldAngle - theta0;
    leg.kneePivot.rotation.z = kneeLocalAngle;
    // Keep ankle / root claw cluster level with ground plane at every angle
    leg.anklePivot.rotation.z = -tibiaWorldAngle;

    // Morph gnarled charcoal ground roots -> sleek curled walking claw tips
    for (const rp of leg.rootProngs) {
      rp.pivot.rotation.z = lerp(rp.dormantPitch, rp.alertedPitch, legS);
    }

    // Subtle botanical tuck of pink bamboo leaf sprigs during stalking
    for (const ls of leg.leafSprigs) {
      ls.pivot.rotation.z = lerp(ls.dormantPitch, ls.alertedPitch, legS);
      ls.pivot.rotation.y = ls.baseRoll * (1 - 0.5 * legS);
    }
  }

  // 2. Pitch Blossom Neck Forward (+X rotates +Y bud toward +Z forward predatory stare!)
  rig.neckPivot.rotation.set(
    (overrides.neckPitch ?? lerp(0.0, 1.34, s)) + tiltX * 0.8,
    (overrides.neckYaw ?? 0) + bodyYaw,
    (overrides.neckRoll ?? 0) + tiltZ * 0.8
  );
  rig.calyxGroup.scale.setScalar(overrides.calyxScale ?? 1.0);

  // 3. Bloom 5 Dark Outer Calyx Sepals & 5 Broad Main Lotus Petals
  for (let i = 0; i < rig.outerPetals.length; i++) {
    const op = rig.outerPetals[i];
    op.hingePivot.rotation.x = overrides.outerPetalAngles?.[i] ?? lerp(op.closedAngle, op.openAngle, bloom);
  }
  for (let i = 0; i < rig.innerPetals.length; i++) {
    const ip = rig.innerPetals[i];
    ip.hingePivot.rotation.x = overrides.innerPetalAngles?.[i] ?? lerp(ip.closedAngle, ip.openAngle, bloom);
    ip.hingePivot.rotation.z = overrides.innerPetalRolls?.[i] ?? 0;
  }

  // 4. Reveal & Ignite Bioluminescent Acid-Lime Starburst Core + Central Crimson Carpel Claws
  // Scale down & darken completely when dormant so zero glow peeks through the sealed crimson-obsidian bud!
  const coreScale = overrides.coreScaleOverride ?? lerp(0.28, 1.0, bloom);
  const coreEmissive = overrides.coreEmissiveOverride ?? lerp(0.0, 1.25, bloom);
  const petalEmissive = overrides.petalEmissiveOverride ?? lerp(0.0, 0.88, bloom);
  rig.coreGroup.scale.setScalar(coreScale);
  rig.coreGroup.visible = coreScale > 0.24 && (coreEmissive > 0.02 || bloom > 0.04);
  rig.coreGlowMat.emissiveIntensity = coreEmissive;
  rig.petalInnerMat.emissiveIntensity = petalEmissive;

  for (let i = 0; i < rig.spineClusters.length; i++) {
    rig.spineClusters[i].rotation.x = overrides.spineFlareAngles?.[i] ?? lerp(-0.78, 0.0, bloom);
  }

  for (let i = 0; i < rig.carpelClaws.length; i++) {
    rig.carpelClaws[i].rotation.x = overrides.carpelClawAngles?.[i] ?? lerp(-0.46, 0.14, bloom);
  }
}

// =========================================================================
// 5. STUDIO COMPARISON SCENE (REAL RED BAMBOO VS DORMANT VS ALERTED)
// =========================================================================

/**
 * Builds an authentic in-game Red Bamboo cluster matching chunkStreamer.ts:1021-1040 (scaled ~1.05x)
 * for studio scale checks & live animation preview.
 */
export function createRedBambooReferenceCluster(): THREE.Group {
  const bambooGroup = new THREE.Group();
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#7d3228', roughness: 0.78 });
  const bambooFoliageMat = new THREE.MeshStandardMaterial({ color: '#db4c6c', roughness: 0.72 });
  const bmOffsets: Array<[number, number, number, number, number]> = [
    [0, 0, 10.1, 0.03, -0.02],
    [0.44, 0.28, 8.9, -0.05, 0.04],
    [-0.4, 0.34, 10.6, 0.04, 0.05],
    [0.25, -0.46, 8.2, -0.04, -0.05],
    [-0.46, -0.26, 9.5, 0.06, -0.03],
    [0.64, -0.1, 7.2, -0.07, 0.03],
    [-0.14, 0.6, 7.9, 0.02, 0.06],
  ];
  for (const [ox, oz, h, rx, rz] of bmOffsets) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.105, h, 6), bambooMat);
    stalk.rotation.set(rx, 0, rz);
    stalk.position.set(ox, h * 0.5, oz);
    stalk.castShadow = true;
    bambooGroup.add(stalk);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.45, 5), bambooFoliageMat);
    tuft.position.set(ox + rz * h * 0.3, h * 0.89, oz - rx * h * 0.3);
    bambooGroup.add(tuft);
  }
  return bambooGroup;
}

/**
 * Builds a side-by-side studio comparison lineup for `?modelInspect=prop:stalk_strider` Panel 03:
 *  - Left (`x = -3.4`): Real in-game Red Bamboo cluster (`chunkStreamer.ts` `bambooGeo` dimensions, `#7d3228`)
 *  - Center (`x = -0.7`): Dormant Camouflaged Stalk-Strider + 1.8m Runner scale silhouette
 *  - Right (`x = +3.9`): Alerted / Stalking Stalk-Strider
 */
export function createStalkStriderStudioComparisonGroup(): THREE.Group {
  const group = new THREE.Group();

  // 1) Authentic in-game Red Bamboo cluster matching chunkStreamer.ts:1021-1040 (scaled ~1.05x)
  const bambooGroup = createRedBambooReferenceCluster();
  bambooGroup.position.set(-3.4, 0, 0);
  group.add(bambooGroup);

  // 2) Dormant Stalk-Strider + 1.8m Runner Silhouette
  const dormant = createStalkStriderMesh({ pose: 'dormant', includeScaleRunner: true, castShadows: true });
  dormant.root.position.set(-0.7, 0, 0);
  group.add(dormant.root);

  // 3) Alerted Stalk-Strider
  const alerted = createStalkStriderMesh({ pose: 'alerted', castShadows: true });
  alerted.root.position.set(4.1, 0, 0);
  group.add(alerted.root);

  return group;
}
