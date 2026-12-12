import * as THREE from 'three';
import {
  applyStalkStriderPose,
  STALK_STRIDER_CONSTANTS,
  type StalkStriderPoseOverrides,
  type StalkStriderRig,
} from './stalkStriderMesh';

/**
 * Stalk-Strider ("BIO-07") — Procedural Transformation, Blossom, Stalking Walk & Attack Lunge Engine
 *
 * Pure Three.js animation module (zero DOM dependencies) reusable across both the live
 * interactive Animation Studio (`?animInspect=stalk_strider`) and live Red Bamboo Forest AI.
 *
 * Choreographs:
 *  1. Whole Leg Transformation (`Dormant Straight Bamboo <-> Alerted M-Legged Stalking Posture`)
 *     using a physically grounded, staggered 2-tripod step-out (`[0, 2, 4]` then `[1, 3, 5]`).
 *  2. Staged Head Flower Opening (`Sealed Obsidian-Crimson Bud <-> Radiant 5-Petal Star Blossom`).
 *  3. Slow Follow Stalking Walk (`slow_stalk_walk`): eerie 6-legged alternating tripod creeping gait
 *     with 56% stance duty factor, zero foot skating, low hunting crouch & gimbal-locked blossom stare.
 *  4. Predatory Attack Lunge (`attack_lunge`): ground-locked wind-up coil, violent forward torso/head
 *     lunge (`+0.92m`), Acid-Lime starburst discharge, and snapping 5-claw crimson bite at t = 0.44.
 */

export type StalkStriderAnimClip =
  | 'full_showcase'
  | 'transform_to_alerted'
  | 'retract_to_dormant'
  | 'blossom_open_only'
  | 'slow_stalk_walk'
  | 'attack_lunge'
  | 'dormant_idle'
  | 'alerted_idle';

export const STALK_STRIDER_ANIM_DURATIONS = {
  TRANSFORM_SEC: 2.45,
  RETRACT_SEC: 2.25,
  BLOSSOM_SEC: 1.65,
  WALK_CYCLE_SEC: 1.95,
  ATTACK_SEC: 1.15,
  SHOWCASE_SEC: 12.2,
  IDLE_LOOP_SEC: 4.0,
} as const;

export interface StalkStriderAnimSnapshot {
  clip: StalkStriderAnimClip;
  normalizedProgress: number;
  phaseLabel: string;
  bodyY: number;
  bloomPct: number;
  groundedLegCount: number;
  legHeights: number[];
}

export interface StalkStriderLiveParams {
  mode: 'dormant' | 'waking' | 'stalking' | 'frozen' | 'attacking' | 'retracting';
  transformProgress: number;
  walkPhase: number;
  walkBlend: number;
  attackAnimProgress: number;
  timeSec: number;
  stunTimer?: number;
  observedByPlayer?: boolean;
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

function smootherstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function subProgress(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp((t - start) / (end - start), 0, 1);
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Smooth ease-out with controlled organic spring overshoot that starts cleanly at 0 and settles at 1.
 */
function easeOutBackSettled(u: number, overshoot = 0.08): number {
  const c = clamp(u, 0, 1);
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  const base = smootherstep(c);
  const bump = Math.sin(c * Math.PI) * Math.pow(c, 1.35) * overshoot;
  return base + bump;
}

// Organic spiral peel rank for 5-way symmetry: [0, 2, 4, 1, 3]
const SPIRAL_RANK_5 = [0, 3, 1, 4, 2] as const;

// Match exact alerted base azimuths (deg) & foot radii from stalkStriderMesh.ts for polar stride conversion
const LEG_BASE_AZ_RAD = [36, 96, 152, -152, -96, -36].map((d) => (d * Math.PI) / 180);
const LEG_ALERTED_FOOT_R = [2.68, 2.92, 2.78, 2.75, 2.95, 2.65];

export function getStalkStriderClipDuration(clip: StalkStriderAnimClip): number {
  switch (clip) {
    case 'transform_to_alerted':
      return STALK_STRIDER_ANIM_DURATIONS.TRANSFORM_SEC;
    case 'retract_to_dormant':
      return STALK_STRIDER_ANIM_DURATIONS.RETRACT_SEC;
    case 'blossom_open_only':
      return STALK_STRIDER_ANIM_DURATIONS.BLOSSOM_SEC;
    case 'slow_stalk_walk':
      return STALK_STRIDER_ANIM_DURATIONS.WALK_CYCLE_SEC;
    case 'attack_lunge':
      return STALK_STRIDER_ANIM_DURATIONS.ATTACK_SEC;
    case 'full_showcase':
      return STALK_STRIDER_ANIM_DURATIONS.SHOWCASE_SEC;
    case 'dormant_idle':
    case 'alerted_idle':
    default:
      return STALK_STRIDER_ANIM_DURATIONS.IDLE_LOOP_SEC;
  }
}

/**
 * Computes staged Head Flower Opening overrides for `bloomT in [0..1]` (`0 = sealed bud`, `1 = full open`).
 * Can run synced inside the full transformation or standalone (`blossom_open_only`).
 */
export function computeBlossomOpenOverrides(
  bloomT: number,
  idleTimeSec = 0,
  options?: { keepNeckAlerted?: boolean }
): Partial<StalkStriderPoseOverrides> {
  const b = clamp(bloomT, 0, 1);
  const idleFactor = smoothstep(subProgress(b, 0.88, 1.0));
  const keepNeckAlerted = options?.keepNeckAlerted ?? false;

  // Stage 1 (0.00 -> 0.34): Predatory neck pitch forward + subtle head tilt + calyx swell
  const neckU = subProgress(b, 0.0, 0.34);
  const neckEased = easeOutBackSettled(neckU, 0.045);
  const neckPitch = keepNeckAlerted
    ? 1.34 + Math.sin(idleTimeSec * 1.65) * 0.025 * idleFactor
    : lerp(0.0, 1.34, neckEased) + Math.sin(idleTimeSec * 1.65) * 0.022 * idleFactor;
  const neckYaw = Math.sin(idleTimeSec * 0.95) * 0.12 * idleFactor;
  const neckRoll =
    Math.sin(subProgress(b, 0.05, 0.72) * Math.PI) * 0.065 +
    Math.sin(idleTimeSec * 1.15) * 0.03 * idleFactor;

  const swellU = subProgress(b, 0.04, 0.38);
  const calyxScale = 1.0 + Math.sin(swellU * Math.PI) * 0.068;

  // Stage 2 (0.14 -> 0.62): 5 Dark Outer Calyx Sepals peel back in organic spiral stagger
  const outerPetalAngles: number[] = [];
  for (let p = 0; p < 5; p++) {
    const rank = SPIRAL_RANK_5[p];
    const start = 0.14 + rank * 0.03;
    const end = start + 0.36;
    const u = subProgress(b, start, end);
    const eased = easeOutBackSettled(u, 0.075);
    const breath = Math.sin(idleTimeSec * 2.1 + p * 1.1) * 0.018 * idleFactor;
    outerPetalAngles.push(lerp(0.02, 1.38, eased) + breath);
  }

  // Stage 3 (0.26 -> 0.86): 5 Main Broad Lotus Petals unfurl dramatically with slight lateral flutter
  const innerPetalAngles: number[] = [];
  const innerPetalRolls: number[] = [];
  for (let p = 0; p < 5; p++) {
    const rank = SPIRAL_RANK_5[p];
    const start = 0.26 + rank * 0.028;
    const end = start + 0.48;
    const u = subProgress(b, start, end);
    const eased = easeOutBackSettled(u, 0.085);
    const breath = Math.sin(idleTimeSec * 1.85 + p * 1.25) * 0.022 * idleFactor;
    innerPetalAngles.push(lerp(0.0, 1.28, eased) + breath);
    const flutter = Math.sin(u * Math.PI) * (p % 2 === 0 ? 1 : -1) * 0.058;
    innerPetalRolls.push(flutter);
  }

  // Inner petal Acid-Lime vein glow ignites as main petals separate
  const petalGlowU = smoothstep(subProgress(b, 0.28, 0.86));
  const petalEmissiveOverride =
    lerp(0.0, 0.88, petalGlowU) + Math.sin(idleTimeSec * 2.6) * 0.06 * idleFactor;

  // Stage 4 (0.40 -> 1.00): Acid-Lime Starburst Core emerges, flashes, and radial cilia + crimson claws snap open
  const coreU = subProgress(b, 0.38, 0.9);
  const coreScaleOverride = b <= 0.03 ? 0.22 : lerp(0.22, 1.0, easeOutBackSettled(coreU, 0.07));
  const flashPeak = Math.sin(subProgress(b, 0.44, 0.96) * Math.PI) * 0.26;
  const coreEmissiveU = smoothstep(subProgress(b, 0.26, 0.84));
  const coreEmissiveOverride =
    b <= 0.04
      ? 0.0
      : lerp(0.0, 1.25, coreEmissiveU) + flashPeak + Math.sin(idleTimeSec * 2.8) * 0.08 * idleFactor;

  // 5 Acid-Lime radial starburst filament clusters snap outward from folded (-0.78 rad) to full fan (0.0 rad)
  const spineFlareAngles: number[] = [];
  for (let p = 0; p < 5; p++) {
    const rank = SPIRAL_RANK_5[p];
    const start = 0.42 + rank * 0.024;
    const end = start + 0.42;
    const u = subProgress(b, start, end);
    const eased = easeOutBackSettled(u, 0.1);
    const quiver = Math.sin(idleTimeSec * 4.2 + p * 1.7) * 0.026 * idleFactor;
    spineFlareAngles.push(lerp(-0.78, 0.0, eased) + quiver);
  }

  // 5 Glossy Signal-Crimson Hooked Carpel Claws uncoil wide (+0.34 rad) then snap into predatory grip (+0.14 rad)
  const carpelClawAngles: number[] = [];
  for (let c = 0; c < 5; c++) {
    const rank = SPIRAL_RANK_5[c];
    const start = 0.48 + rank * 0.02;
    const end = start + 0.44;
    const u = subProgress(b, start, end);
    let angle: number;
    if (u <= 0) {
      angle = -0.46;
    } else if (u < 0.65) {
      angle = lerp(-0.46, 0.34, smootherstep(u / 0.65));
    } else {
      angle = lerp(0.34, 0.14, smoothstep((u - 0.65) / 0.35));
    }
    const flex = Math.sin(idleTimeSec * 2.5 + c * 1.25) * 0.048 * idleFactor;
    carpelClawAngles.push(angle + flex);
  }

  return {
    bloom01: b,
    neckPitch,
    neckYaw,
    neckRoll,
    calyxScale,
    outerPetalAngles,
    innerPetalAngles,
    innerPetalRolls,
    spineFlareAngles,
    carpelClawAngles,
    coreScaleOverride,
    coreEmissiveOverride,
    petalEmissiveOverride,
  };
}

/**
 * Computes eerie slow-follow alternating tripod stalking walk overrides (`walkCycle01` in [0..1] looping).
 * Uses 56% stance duty factor so >= 3 feet remain firmly grounded at y = 0.000m on every single frame,
 * with exact polar decomposition of forward `+Z` strides (`±0.66m`) for zero foot skating.
 */
export function computeSlowStalkWalkOverrides(
  walkCycle01: number,
  idleTimeSec = 0,
  walkWeight = 1.0
): { overrides: StalkStriderPoseOverrides; phaseLabel: string } {
  const cyc = ((walkCycle01 % 1) + 1) % 1;
  const w = clamp(walkWeight, 0, 1);

  const halfStride = 0.66 * w;
  const peakLift = 0.44 * w;
  const stanceFrac = 0.56; // 56% planted stance, 44% high-knee swing => guaranteed double support!
  const swingFrac = 1.0 - stanceFrac;

  // Tripod A = [0, 2, 4] (phase 0.0), Tripod B = [1, 3, 5] (phase 0.5) with tiny organic per-leg lag
  const legPhaseOffsets = [0.0, 0.5, 0.03, 0.53, 0.015, 0.515];

  const legFootOffsets: Array<{ dr?: number; dy?: number; dAz?: number }> = [];
  const legCoxaDelta: number[] = [];

  for (let i = 0; i < 6; i++) {
    const lp = (cyc + legPhaseOffsets[i]) % 1;
    let dz = 0;
    let dy = 0;
    let coxaD = 0;

    if (lp < swingFrac) {
      // Swing phase: lift smoothly off ground & reach forward along local +Z
      const u = lp / swingFrac;
      dz = lerp(-halfStride, halfStride, smootherstep(u));
      dy = Math.pow(Math.sin(u * Math.PI), 0.85) * peakLift;
      coxaD = Math.sin(u * Math.PI) * 0.045 * w;
    } else {
      // Stance phase: foot planted strictly at y = 0.000m, pulling steadily back as body glides forward
      const u = (lp - swingFrac) / stanceFrac;
      dz = lerp(halfStride, -halfStride, u);
      dy = 0;
      coxaD = 0;
    }

    const baseR = LEG_ALERTED_FOOT_R[i];
    const baseAz = LEG_BASE_AZ_RAD[i];
    const x0 = baseR * Math.sin(baseAz);
    const z0 = baseR * Math.cos(baseAz);
    const rNew = Math.hypot(x0, z0 + dz);
    const azNew = Math.atan2(x0, z0 + dz);

    legFootOffsets.push({
      dr: rNew - baseR,
      dy,
      dAz: wrapAngle(azNew - baseAz),
    });
    legCoxaDelta.push(coxaD);
  }

  // Low creeping hunting crouch with double-frequency step bob synced to each tripod plant
  const bob = Math.sin(cyc * Math.PI * 4) * 0.08 * w;
  const bodyY = lerp(STALK_STRIDER_CONSTANTS.ALERTED_BODY_Y, 4.68, w) + bob;
  const bodyTiltZ = Math.sin(cyc * Math.PI * 2) * 0.045 * w;
  const bodyTiltX = (0.045 + Math.cos(cyc * Math.PI * 4) * 0.02) * w;
  const bodyYaw = Math.cos(cyc * Math.PI * 2) * 0.04 * w;

  // Stabilized predatory blossom stare (counter-rotates against body sway like a hunting gimbal!)
  const blossomOv = computeBlossomOpenOverrides(1.0, idleTimeSec);
  const pulse = Math.sin(cyc * Math.PI * 2) * 0.08 * w;

  const overrides: StalkStriderPoseOverrides = {
    ...blossomOv,
    bodyYOverride: bodyY,
    bodyOffsetZ: Math.sin(cyc * Math.PI * 4) * 0.06 * w,
    bodyTiltX,
    bodyTiltZ,
    bodyYaw,
    neckPitch: 1.38 + Math.sin(cyc * Math.PI * 4) * 0.025 * w,
    neckYaw: -bodyYaw * 0.85,
    neckRoll: -bodyTiltZ * 0.7,
    legMorphs: [1, 1, 1, 1, 1, 1],
    legCoxaDelta,
    legFootOffsets,
    coreEmissiveOverride: (blossomOv.coreEmissiveOverride ?? 1.25) + pulse,
    carpelClawAngles: [0, 1, 2, 3, 4].map((c) => 0.16 + Math.sin(cyc * Math.PI * 4 + c * 0.9) * 0.08 * w),
  };

  const phaseLabel =
    cyc < 0.44
      ? 'STALK WALK // TRIPOD A CREEPING STRIDE'
      : cyc < 0.5
        ? 'STALK WALK // DOUBLE-SUPPORT WEIGHT SHIFT'
        : cyc < 0.94
          ? 'STALK WALK // TRIPOD B CREEPING STRIDE'
          : 'STALK WALK // DOUBLE-SUPPORT WEIGHT SHIFT';

  return { overrides, phaseLabel };
}

/**
 * Computes close-range Predatory Attack Lunge (`attack01` in [0..1], peak strike clamp at `t = 0.44`).
 * All 6 legs remain 100% locked at y = 0.000m while pelvis/blossom coils back (-0.56m) and snaps violently
 * forward (+0.92m) with blinding Acid-Lime discharge and clamping crimson carpel claws!
 */
export function computeAttackLungeOverrides(
  attack01: number,
  idleTimeSec = 0
): { overrides: StalkStriderPoseOverrides; phaseLabel: string } {
  const t = clamp(attack01, 0, 1);

  let bodyOffsetZ = 0;
  let bodyY: number = STALK_STRIDER_CONSTANTS.ALERTED_BODY_Y;
  let bodyTiltX = 0;
  let neckPitch = 1.34;
  let calyxScale = 1.0;
  let outerAngle = 1.38;
  let innerAngle = 1.28;
  let spineFlare = 0.0;
  let clawAngle = 0.14;
  let coreEmissive = 1.25;
  let petalEmissive = 0.88;
  let phaseLabel = 'ATTACK // PREDATORY READY';

  if (t < 0.28) {
    // Stage 1: Coil Wind-Up — rear back, flare petals wide, spread crimson jaws, charge Acid-Lime core!
    const u = smootherstep(subProgress(t, 0.0, 0.28));
    bodyOffsetZ = lerp(0.0, -0.56, u);
    bodyY = lerp(4.85, 4.55, u);
    bodyTiltX = lerp(0.0, -0.14, u);
    neckPitch = lerp(1.34, 1.02, u);
    calyxScale = lerp(1.0, 1.05, u);
    outerAngle = lerp(1.38, 1.54, u);
    innerAngle = lerp(1.28, 1.48, u);
    spineFlare = lerp(0.0, -0.14, u);
    clawAngle = lerp(0.14, 0.62, u);
    coreEmissive = lerp(1.25, 2.05, u);
    petalEmissive = lerp(0.88, 1.22, u);
    phaseLabel = 'ATTACK 1 // COIL WIND-UP & JAW FLARE';
  } else if (t < 0.48) {
    // Stage 2: Explosive Forward Lunge & Snap Strike (impact frame at t = 0.44!)
    const u = smootherstep(subProgress(t, 0.28, 0.48));
    bodyOffsetZ = lerp(-0.56, 0.92, u);
    bodyY = lerp(4.55, 4.35, u);
    bodyTiltX = lerp(-0.14, 0.26, u);
    neckPitch = lerp(1.02, 1.62, u);
    calyxScale = lerp(1.05, 1.13, u);
    outerAngle = lerp(1.54, 1.16, u);
    innerAngle = lerp(1.48, 0.88, u);
    spineFlare = lerp(-0.14, 0.26, u);
    clawAngle = lerp(0.62, -0.34, u);
    coreEmissive = lerp(2.05, 2.4, Math.sin(u * Math.PI * 0.5));
    petalEmissive = lerp(1.22, 1.38, u);
    phaseLabel = 'ATTACK 2 // EXPLOSIVE LUNGE & CLAW CLAMP';
  } else {
    // Stage 3: Weighted Recoil & Recovery back to Alerted M-stance
    const u = smootherstep(subProgress(t, 0.48, 1.0));
    bodyOffsetZ = lerp(0.92, 0.0, u);
    bodyY = lerp(4.35, 4.85, u);
    bodyTiltX = lerp(0.26, 0.0, u);
    neckPitch = lerp(1.62, 1.34, u);
    calyxScale = lerp(1.13, 1.0, u);
    outerAngle = lerp(1.16, 1.38, u);
    innerAngle = lerp(0.88, 1.28, u);
    spineFlare = lerp(0.26, 0.0, u);
    clawAngle = lerp(-0.34, 0.14, u);
    coreEmissive = lerp(2.4, 1.25, u);
    petalEmissive = lerp(1.38, 0.88, u);
    phaseLabel = 'ATTACK 3 // RECOIL & STANCE RECOVERY';
  }

  const rattle = t >= 0.26 && t <= 0.5 ? Math.sin(t * 90) * 0.025 : 0;

  const overrides: StalkStriderPoseOverrides = {
    bloom01: 1.0,
    bodyYOverride: bodyY,
    bodyOffsetZ,
    bodyTiltX,
    bodyTiltZ: rattle,
    bodyYaw: 0,
    neckPitch,
    neckYaw: Math.sin(idleTimeSec * 0.9) * 0.03,
    neckRoll: rattle * 1.4,
    calyxScale,
    legMorphs: [1, 1, 1, 1, 1, 1],
    legFootOffsets: [
      { dr: 0, dy: 0, dAz: 0 },
      { dr: 0, dy: 0, dAz: 0 },
      { dr: 0, dy: 0, dAz: 0 },
      { dr: 0, dy: 0, dAz: 0 },
      { dr: 0, dy: 0, dAz: 0 },
      { dr: 0, dy: 0, dAz: 0 },
    ],
    outerPetalAngles: [0, 1, 2, 3, 4].map((p) => outerAngle + (p % 2 === 0 ? 0.02 : -0.02)),
    innerPetalAngles: [0, 1, 2, 3, 4].map((p) => innerAngle + (p % 2 === 0 ? 0.03 : -0.02)),
    innerPetalRolls: [0, 1, 2, 3, 4].map((p) => rattle * (p % 2 === 0 ? 1.5 : -1.5)),
    spineFlareAngles: [0, 1, 2, 3, 4].map(() => spineFlare),
    carpelClawAngles: [0, 1, 2, 3, 4].map(() => clawAngle),
    coreScaleOverride: t >= 0.28 && t <= 0.56 ? 1.06 : 1.0,
    coreEmissiveOverride: coreEmissive,
    petalEmissiveOverride: petalEmissive,
  };

  return { overrides, phaseLabel };
}

/**
 * Computes staggered 2-tripod leg transformation overrides (`transform_to_alerted` or `retract_to_dormant`).
 * Strictly separates Tripod A (`[0, 2, 4]`) and Tripod B (`[1, 3, 5]`) step windows so >= 3 legs remain
 * firmly grounded at y = 0.000m on every single frame.
 */
export function computeLegTransformOverrides(
  tNorm: number,
  direction: 'to_alerted' | 'to_dormant',
  idleTimeSec = 0
): { overrides: StalkStriderPoseOverrides; phaseLabel: string; bloomT: number } {
  const t = clamp(tNorm, 0, 1);
  const { DORMANT_BODY_Y, ALERTED_BODY_Y } = STALK_STRIDER_CONSTANTS;

  const legMorphs = new Array<number>(6).fill(direction === 'to_alerted' ? 0 : 1);
  const legCoxaDelta = new Array<number>(6).fill(0);
  const legFootOffsets: Array<{ dr?: number; dy?: number; dAz?: number }> = [
    { dr: 0, dy: 0, dAz: 0 },
    { dr: 0, dy: 0, dAz: 0 },
    { dr: 0, dy: 0, dAz: 0 },
    { dr: 0, dy: 0, dAz: 0 },
    { dr: 0, dy: 0, dAz: 0 },
    { dr: 0, dy: 0, dAz: 0 },
  ];

  let bodyY: number = DORMANT_BODY_Y;
  let bodyTiltX = 0;
  let bodyTiltZ = 0;
  let bodyYaw = 0;
  let phaseLabel = 'DORMANT // RED BAMBOO CAMOUFLAGE';
  let bloomT = 0;

  if (direction === 'to_alerted') {
    if (t < 0.14) {
      const u = smoothstep(subProgress(t, 0.0, 0.14));
      bodyY = lerp(DORMANT_BODY_Y, 8.1, u);
    } else if (t < 0.52) {
      const u = smootherstep(subProgress(t, 0.14, 0.52));
      bodyY = lerp(8.1, 6.42, u);
    } else if (t < 0.89) {
      const u = smootherstep(subProgress(t, 0.52, 0.89));
      bodyY = lerp(6.42, 4.68, u);
    } else {
      const u = smoothstep(subProgress(t, 0.89, 1.0));
      bodyY = lerp(4.68, ALERTED_BODY_Y, u);
    }

    const tremorEnv = Math.sin(subProgress(t, 0.01, 0.17) * Math.PI);
    if (tremorEnv > 0.001) {
      bodyTiltX += Math.sin(t * 110) * 0.022 * tremorEnv;
      bodyTiltZ += Math.cos(t * 96) * 0.026 * tremorEnv;
      bodyYaw += Math.sin(t * 78) * 0.018 * tremorEnv;
    }
    const unrootBase = smoothstep(subProgress(t, 0.02, 0.15)) * 0.055;
    for (let i = 0; i < 6; i++) {
      legMorphs[i] = unrootBase;
    }

    const tripodA: Array<{ legIdx: number; start: number; end: number; azSign: number }> = [
      { legIdx: 0, start: 0.14, end: 0.44, azSign: 1 },
      { legIdx: 4, start: 0.18, end: 0.48, azSign: -1 },
      { legIdx: 2, start: 0.22, end: 0.52, azSign: 1 },
    ];
    for (const s of tripodA) {
      const u = subProgress(t, s.start, s.end);
      if (u <= 0) {
        legMorphs[s.legIdx] = unrootBase;
      } else if (u >= 1) {
        legMorphs[s.legIdx] = 1.0;
        legFootOffsets[s.legIdx] = { dr: 0, dy: 0, dAz: 0 };
      } else {
        const horiz = smootherstep(u);
        const liftArc = Math.pow(Math.sin(u * Math.PI), 0.85) * 0.62;
        legMorphs[s.legIdx] = lerp(unrootBase, 1.0, horiz);
        legFootOffsets[s.legIdx] = {
          dr: Math.sin(u * Math.PI) * 0.14,
          dy: liftArc,
          dAz: Math.sin(u * Math.PI) * 0.045 * s.azSign,
        };
        legCoxaDelta[s.legIdx] = Math.sin(u * Math.PI) * 0.04;
      }
    }

    const leanA = Math.sin(subProgress(t, 0.14, 0.52) * Math.PI);
    bodyTiltZ += leanA * 0.055;
    bodyTiltX += leanA * 0.03;

    const tripodB: Array<{ legIdx: number; start: number; end: number; azSign: number }> = [
      { legIdx: 1, start: 0.53, end: 0.81, azSign: -1 },
      { legIdx: 5, start: 0.57, end: 0.85, azSign: 1 },
      { legIdx: 3, start: 0.61, end: 0.89, azSign: -1 },
    ];
    for (const s of tripodB) {
      const u = subProgress(t, s.start, s.end);
      if (u <= 0) {
        legMorphs[s.legIdx] = unrootBase;
      } else if (u >= 1) {
        legMorphs[s.legIdx] = 1.0;
        legFootOffsets[s.legIdx] = { dr: 0, dy: 0, dAz: 0 };
      } else {
        const horiz = smootherstep(u);
        const liftArc = Math.pow(Math.sin(u * Math.PI), 0.85) * 0.56;
        legMorphs[s.legIdx] = lerp(unrootBase, 1.0, horiz);
        legFootOffsets[s.legIdx] = {
          dr: Math.sin(u * Math.PI) * 0.12,
          dy: liftArc,
          dAz: Math.sin(u * Math.PI) * 0.045 * s.azSign,
        };
        legCoxaDelta[s.legIdx] = Math.sin(u * Math.PI) * 0.035;
      }
    }

    const leanB = Math.sin(subProgress(t, 0.53, 0.89) * Math.PI);
    bodyTiltZ -= leanB * 0.055;
    bodyTiltX += leanB * 0.045;

    const settledIdle = smoothstep(subProgress(t, 0.94, 1.0));
    bodyY += Math.sin(idleTimeSec * 1.9) * 0.055 * settledIdle;

    bloomT = subProgress(t, 0.44, 0.98);

    if (t < 0.02) phaseLabel = 'DORMANT // RED BAMBOO CAMOUFLAGE';
    else if (t < 0.14) phaseLabel = 'PHASE 1 // UNROOTING TREMOR & PRELOAD';
    else if (t < 0.52) phaseLabel = 'PHASE 2 // TRIPOD A STEP-OUT (LEGS 1·3·5)';
    else if (t < 0.89) phaseLabel = 'PHASE 3 // TRIPOD B STEP-OUT + CROUCH & BLOOM';
    else if (t < 0.99) phaseLabel = 'PHASE 4 // M-STANCE SETTLE & STARBURST FLARE';
    else phaseLabel = 'ALERTED // STALKING MOVEMENT POSTURE';
  } else {
    bloomT = 1.0 - subProgress(t, 0.0, 0.38);

    if (t < 0.18) {
      const u = smoothstep(subProgress(t, 0.0, 0.18));
      bodyY = lerp(ALERTED_BODY_Y, 5.02, u);
    } else if (t < 0.54) {
      const u = smootherstep(subProgress(t, 0.18, 0.54));
      bodyY = lerp(5.02, 6.46, u);
    } else if (t < 0.91) {
      const u = smootherstep(subProgress(t, 0.54, 0.91));
      bodyY = lerp(6.46, 8.12, u);
    } else {
      const u = smoothstep(subProgress(t, 0.91, 1.0));
      bodyY = lerp(8.12, DORMANT_BODY_Y, u);
    }

    const rootAnchor = lerp(0.045, 0.0, smoothstep(subProgress(t, 0.9, 1.0)));

    const tripodBIn: Array<{ legIdx: number; start: number; end: number; azSign: number }> = [
      { legIdx: 1, start: 0.18, end: 0.46, azSign: 1 },
      { legIdx: 5, start: 0.22, end: 0.5, azSign: -1 },
      { legIdx: 3, start: 0.26, end: 0.54, azSign: 1 },
    ];
    for (const s of tripodBIn) {
      const u = subProgress(t, s.start, s.end);
      if (u <= 0) {
        legMorphs[s.legIdx] = 1.0;
      } else if (u >= 1) {
        legMorphs[s.legIdx] = rootAnchor;
        legFootOffsets[s.legIdx] = { dr: 0, dy: 0, dAz: 0 };
      } else {
        const horiz = smootherstep(u);
        const liftArc = Math.pow(Math.sin(u * Math.PI), 0.85) * 0.54;
        legMorphs[s.legIdx] = lerp(1.0, rootAnchor, horiz);
        legFootOffsets[s.legIdx] = {
          dr: 0,
          dy: liftArc,
          dAz: Math.sin(u * Math.PI) * 0.04 * s.azSign,
        };
      }
    }

    const tripodAIn: Array<{ legIdx: number; start: number; end: number; azSign: number }> = [
      { legIdx: 0, start: 0.55, end: 0.83, azSign: -1 },
      { legIdx: 4, start: 0.59, end: 0.87, azSign: 1 },
      { legIdx: 2, start: 0.63, end: 0.91, azSign: -1 },
    ];
    for (const s of tripodAIn) {
      const u = subProgress(t, s.start, s.end);
      if (u <= 0) {
        legMorphs[s.legIdx] = 1.0;
      } else if (u >= 1) {
        legMorphs[s.legIdx] = rootAnchor;
        legFootOffsets[s.legIdx] = { dr: 0, dy: 0, dAz: 0 };
      } else {
        const horiz = smootherstep(u);
        const liftArc = Math.pow(Math.sin(u * Math.PI), 0.85) * 0.58;
        legMorphs[s.legIdx] = lerp(1.0, rootAnchor, horiz);
        legFootOffsets[s.legIdx] = {
          dr: 0,
          dy: liftArc,
          dAz: Math.sin(u * Math.PI) * 0.04 * s.azSign,
        };
      }
    }

    const leanInB = Math.sin(subProgress(t, 0.18, 0.54) * Math.PI);
    const leanInA = Math.sin(subProgress(t, 0.55, 0.91) * Math.PI);
    bodyTiltZ += (leanInA - leanInB) * 0.045;

    if (t < 0.18) phaseLabel = 'RETRACT 1 // SEALING BLOSSOM BUD';
    else if (t < 0.54) phaseLabel = 'RETRACT 2 // TRIPOD B TUCK & RISE';
    else if (t < 0.91) phaseLabel = 'RETRACT 3 // TRIPOD A TUCK TO BAMBOO COLUMN';
    else phaseLabel = 'RETRACT 4 // ROOT CLAWS RE-ANCHORING';
  }

  const blossomOv = computeBlossomOpenOverrides(bloomT, idleTimeSec);

  const overrides: StalkStriderPoseOverrides = {
    ...blossomOv,
    bodyYOverride: bodyY,
    bodyOffsetZ: 0,
    bodyTiltX,
    bodyTiltZ,
    bodyYaw,
    legMorphs,
    legCoxaDelta,
    legFootOffsets,
  };

  return { overrides, phaseLabel, bloomT };
}

const tmpFootWorld = new THREE.Vector3();

/**
 * Evaluates and applies any Stalk-Strider animation clip at `progress01 in [0..1]` onto `rig`,
 * updates world matrices, and returns exact grounding & phase telemetry.
 */
export function updateStalkStriderAnimation(
  rig: StalkStriderRig,
  clip: StalkStriderAnimClip,
  progress01: number,
  idleTimeSec = 0
): StalkStriderAnimSnapshot {
  const p = clamp(progress01, 0, 1);
  let phaseLabel = 'DORMANT // RED BAMBOO CAMOUFLAGE';
  let bloomT = 0;

  if (clip === 'dormant_idle') {
    const swayX = Math.sin(idleTimeSec * 0.85) * 0.01;
    const swayZ = Math.cos(idleTimeSec * 0.68) * 0.012;
    const blossomOv = computeBlossomOpenOverrides(0, idleTimeSec);
    applyStalkStriderPose(rig, 0, {
      ...blossomOv,
      bodyYOverride: STALK_STRIDER_CONSTANTS.DORMANT_BODY_Y,
      bodyOffsetZ: 0,
      bodyTiltX: swayX,
      bodyTiltZ: swayZ,
    });
    phaseLabel = 'DORMANT // RED BAMBOO WIND SWAY';
    bloomT = 0;
  } else if (clip === 'alerted_idle') {
    const blossomOv = computeBlossomOpenOverrides(1, idleTimeSec);
    applyStalkStriderPose(rig, 1, {
      ...blossomOv,
      bodyYOverride: STALK_STRIDER_CONSTANTS.ALERTED_BODY_Y,
      bodyOffsetZ: 0,
      bodyBobY: Math.sin(idleTimeSec * 1.9) * 0.055,
      bodyTiltX: Math.sin(idleTimeSec * 1.2) * 0.018,
      bodyTiltZ: Math.cos(idleTimeSec * 0.9) * 0.02,
    });
    phaseLabel = 'ALERTED // PREDATORY BREATHING IDLE';
    bloomT = 1;
  } else if (clip === 'blossom_open_only') {
    const blossomOv = computeBlossomOpenOverrides(p, idleTimeSec, { keepNeckAlerted: true });
    applyStalkStriderPose(rig, 1, {
      ...blossomOv,
      bodyYOverride: STALK_STRIDER_CONSTANTS.ALERTED_BODY_Y,
      bodyOffsetZ: 0,
      bodyBobY: Math.sin(idleTimeSec * 1.7) * 0.03,
    });
    bloomT = p;
    if (p < 0.14) phaseLabel = 'BLOSSOM 1 // CALYX PRESSURE SWELL';
    else if (p < 0.34) phaseLabel = 'BLOSSOM 2 // OUTER DARK SEPALS PEELING';
    else if (p < 0.68) phaseLabel = 'BLOSSOM 3 // 5-PETAL LOTUS UNFURL & VEIN IGNITION';
    else if (p < 0.96) phaseLabel = 'BLOSSOM 4 // ACID-LIME STARBURST & CARPEL CLAW SNAP';
    else phaseLabel = 'BLOSSOM // FULL PREDATORY BLOOM';
  } else if (clip === 'slow_stalk_walk') {
    const res = computeSlowStalkWalkOverrides(p, idleTimeSec, 1.0);
    applyStalkStriderPose(rig, 1, res.overrides);
    phaseLabel = res.phaseLabel;
    bloomT = 1;
  } else if (clip === 'attack_lunge') {
    const res = computeAttackLungeOverrides(p, idleTimeSec);
    applyStalkStriderPose(rig, 1, res.overrides);
    phaseLabel = res.phaseLabel;
    bloomT = 1;
  } else if (clip === 'transform_to_alerted') {
    const res = computeLegTransformOverrides(p, 'to_alerted', idleTimeSec);
    applyStalkStriderPose(rig, p, res.overrides);
    phaseLabel = res.phaseLabel;
    bloomT = res.bloomT;
  } else if (clip === 'retract_to_dormant') {
    const res = computeLegTransformOverrides(p, 'to_dormant', idleTimeSec);
    applyStalkStriderPose(rig, 1 - p, res.overrides);
    phaseLabel = res.phaseLabel;
    bloomT = res.bloomT;
  } else {
    // full_showcase (12.2s continuous lifecycle: Dormant -> Transform -> Stalk Walk -> Attack Lunge -> Retract)
    if (p < 0.09) {
      const swayX = Math.sin(idleTimeSec * 0.85) * 0.01;
      const swayZ = Math.cos(idleTimeSec * 0.68) * 0.012;
      const blossomOv = computeBlossomOpenOverrides(0, idleTimeSec);
      applyStalkStriderPose(rig, 0, {
        ...blossomOv,
        bodyYOverride: STALK_STRIDER_CONSTANTS.DORMANT_BODY_Y,
        bodyOffsetZ: 0,
        bodyTiltX: swayX,
        bodyTiltZ: swayZ,
      });
      phaseLabel = 'SHOWCASE 1 // DORMANT RED BAMBOO CAMOUFLAGE';
      bloomT = 0;
    } else if (p < 0.31) {
      const sub = subProgress(p, 0.09, 0.31);
      const res = computeLegTransformOverrides(sub, 'to_alerted', idleTimeSec);
      applyStalkStriderPose(rig, sub, res.overrides);
      phaseLabel = res.phaseLabel;
      bloomT = res.bloomT;
    } else if (p < 0.62) {
      const sub = subProgress(p, 0.31, 0.62);
      const rampIn = smoothstep(subProgress(sub, 0.0, 0.1));
      const rampOut = 1.0 - smoothstep(subProgress(sub, 0.9, 1.0));
      const res = computeSlowStalkWalkOverrides((sub * 2.0) % 1.0, idleTimeSec, rampIn * rampOut);
      applyStalkStriderPose(rig, 1, res.overrides);
      phaseLabel = res.phaseLabel;
      bloomT = 1;
    } else if (p < 0.74) {
      const sub = subProgress(p, 0.62, 0.74);
      const res = computeAttackLungeOverrides(sub, idleTimeSec);
      applyStalkStriderPose(rig, 1, res.overrides);
      phaseLabel = res.phaseLabel;
      bloomT = 1;
    } else if (p < 0.93) {
      const sub = subProgress(p, 0.74, 0.93);
      const res = computeLegTransformOverrides(sub, 'to_dormant', idleTimeSec);
      applyStalkStriderPose(rig, 1 - sub, res.overrides);
      phaseLabel = res.phaseLabel;
      bloomT = res.bloomT;
    } else {
      const swayX = Math.sin(idleTimeSec * 0.85) * 0.008;
      const swayZ = Math.cos(idleTimeSec * 0.68) * 0.008;
      const blossomOv = computeBlossomOpenOverrides(0, idleTimeSec);
      applyStalkStriderPose(rig, 0, {
        ...blossomOv,
        bodyYOverride: STALK_STRIDER_CONSTANTS.DORMANT_BODY_Y,
        bodyOffsetZ: 0,
        bodyTiltX: swayX,
        bodyTiltZ: swayZ,
      });
      phaseLabel = 'SHOWCASE // CAMOUFLAGE RESTORED';
      bloomT = 0;
    }
  }

  rig.root.updateMatrixWorld(true);

  const legHeights: number[] = [];
  let groundedLegCount = 0;
  for (let i = 0; i < rig.legs.length; i++) {
    rig.legs[i].anklePivot.getWorldPosition(tmpFootWorld);
    legHeights.push(tmpFootWorld.y);
    if (Math.abs(tmpFootWorld.y) <= 0.015) {
      groundedLegCount++;
    }
  }

  return {
    clip,
    normalizedProgress: p,
    phaseLabel,
    bodyY: rig.bodyRoot.position.y,
    bloomPct: Math.round(bloomT * 100),
    groundedLegCount,
    legHeights,
  };
}

/**
 * Drives a live world-space Stalk-Strider rig seamlessly from simulation state (`WorldRenderer.syncStalkStriders`).
 */
export function applyStalkStriderLiveState(rig: StalkStriderRig, params: StalkStriderLiveParams): void {
  const {
    mode,
    transformProgress,
    walkPhase,
    walkBlend,
    attackAnimProgress,
    timeSec,
    stunTimer = 0,
    observedByPlayer = false,
  } = params;
  const stunJitter = stunTimer > 0 ? Math.sin(timeSec * 48) * 0.055 : 0;

  if (mode === 'dormant') {
    const swayX = Math.sin(timeSec * 0.82) * 0.009 + stunJitter;
    const swayZ = Math.cos(timeSec * 0.66) * 0.011 - stunJitter;
    const blossomOv = computeBlossomOpenOverrides(0, timeSec);
    applyStalkStriderPose(rig, 0, {
      ...blossomOv,
      bodyYOverride: STALK_STRIDER_CONSTANTS.DORMANT_BODY_Y,
      bodyOffsetZ: 0,
      bodyTiltX: swayX,
      bodyTiltZ: swayZ,
    });
    return;
  }

  if (mode === 'waking') {
    const res = computeLegTransformOverrides(transformProgress, 'to_alerted', observedByPlayer ? 0 : timeSec);
    applyStalkStriderPose(rig, transformProgress, {
      ...res.overrides,
      bodyTiltZ: (res.overrides.bodyTiltZ ?? 0) + stunJitter,
    });
    return;
  }

  if (mode === 'retracting') {
    const retractP = clamp(1 - transformProgress, 0, 1);
    const res = computeLegTransformOverrides(retractP, 'to_dormant', observedByPlayer ? 0 : timeSec);
    applyStalkStriderPose(rig, transformProgress, {
      ...res.overrides,
      bodyTiltZ: (res.overrides.bodyTiltZ ?? 0) + stunJitter,
    });
    return;
  }

  if (mode === 'attacking') {
    const res = computeAttackLungeOverrides(attackAnimProgress, timeSec);
    applyStalkStriderPose(rig, 1, {
      ...res.overrides,
      bodyTiltZ: (res.overrides.bodyTiltZ ?? 0) + stunJitter,
    });
    return;
  }

  if (walkBlend > 0.02) {
    // Creeping slow follow walk (blends cleanly down to 0 when player turns and stares -> eerie freeze!)
    const res = computeSlowStalkWalkOverrides(walkPhase, observedByPlayer ? 0 : timeSec, walkBlend);
    applyStalkStriderPose(rig, 1, {
      ...res.overrides,
      bodyTiltZ: (res.overrides.bodyTiltZ ?? 0) + stunJitter,
    });
    return;
  }

  // Frozen (player staring directly at it): uncanny statue-still M-stance with zero bob/sway!
  const blossomOv = computeBlossomOpenOverrides(1, 0);
  applyStalkStriderPose(rig, 1, {
    ...blossomOv,
    bodyYOverride: STALK_STRIDER_CONSTANTS.ALERTED_BODY_Y,
    bodyOffsetZ: 0,
    bodyBobY: 0,
    bodyTiltX: stunJitter,
    bodyTiltZ: -stunJitter,
    neckYaw: 0,
  });
}
