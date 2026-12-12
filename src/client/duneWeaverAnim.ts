import * as THREE from 'three';
import {
  applyDuneWeaverDenPose,
  applyDuneWeaverPose,
  DUNE_WEAVER_CONSTANTS,
  type DuneWeaverDenPoseOptions,
  type DuneWeaverDenRig,
  type DuneWeaverPoseOverrides,
  type DuneWeaverRig,
} from './duneWeaverMesh';

/**
 * Pure procedural Three.js animation engine for the Dune-Weaver (`DW-097-X` // `BIO-08`)
 * desert trapdoor predator and its camouflaged burrow den + 12 Bio-Teal detection web-tendrils.
 *
 * Covers the complete predator lifecycle:
 *  - `den_idle_peek`: Camouflaged burrow ambush with cracked lid, glowing Bio-Teal eyes & ambient web shimmer
 *  - `den_eruption`: Inward Bio-Teal tripwire pulse -> lid shudder & spring-fling -> ambush burst -> hunting stance
 *  - `scuttle_walk`: Biological alternating tetrapod 8-legged gait (>=4/8 claws strictly grounded at y = 0.000m)
 *  - `attack_bite_lunge`: Rear-6 braced coil-back -> explosive forward pounce & obsidian fang clamp -> recovery
 *  - `attack_scythe_swipe`: Alternating Left-then-Right raptorial foreleg scythe slashes (>=7/8 legs grounded)
 *  - `den_retreat`: Controlled retreat into burrow -> sandstone trapdoor slam bounce -> stealth eye-peek crack
 *  - `full_showcase`: Continuous 12.6s lifecycle loop showcasing every animation seamlessly
 */

export type DuneWeaverAnimClip =
  | 'full_showcase'
  | 'den_eruption'
  | 'scuttle_walk'
  | 'attack_bite_lunge'
  | 'attack_scythe_swipe'
  | 'den_retreat'
  | 'den_idle_peek';

export const DUNE_WEAVER_ANIM_DURATIONS: Record<DuneWeaverAnimClip, number> = {
  full_showcase: 12.6,
  den_eruption: 1.85,
  scuttle_walk: 0.92,
  attack_bite_lunge: 1.05,
  attack_scythe_swipe: 0.95,
  den_retreat: 1.75,
  den_idle_peek: 3.2,
};

export interface DuneWeaverAnimSnapshot {
  clip: DuneWeaverAnimClip;
  progress01: number;
  phaseLabel: string;
  bodyY: number;
  bodyOffsetZ: number;
  doorOpen01: number;
  spiderVisible: boolean;
  groundedLegCount: number;
  attackActive: boolean;
  tendrilWaveActive: boolean;
}

export interface DuneWeaverLiveParams {
  mode: 'hidden_peek' | 'erupting' | 'stalking' | 'bite_lunge' | 'scythe_swipe' | 'retreating';
  /** Normalized progress [0..1] for one-shot modes (erupting, bite_lunge, scythe_swipe, retreating) */
  phase01: number;
  /** Continuous locomotion cycle [0..inf) for stalking scuttle */
  movePhase: number;
  /** Elapsed time (seconds) for breathing, spinnerets & ambient web shimmer */
  idleTimeSec: number;
  /** Optional specific tendril index (0..11) triggered by prey */
  triggeredTendrilIndex?: number;
  /** Ambient alert intensity [0..1] */
  tendrilAlert01?: number;
  /** Electrical stun timer (seconds) from Arc Stun Baton */
  stunTimer?: number;
}

type Vec3Like = { x: number; y: number; z: number };

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function remap(v: number, inMin: number, inMax: number): number {
  if (inMax <= inMin) return v >= inMax ? 1 : 0;
  return clamp01((v - inMin) / (inMax - inMin));
}

function lerpVec3(a: Vec3Like, b: Vec3Like, t: number): Vec3Like {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

export function getDuneWeaverClipDuration(clip: DuneWeaverAnimClip): number {
  return DUNE_WEAVER_ANIM_DURATIONS[clip];
}

// Standing footprints copied directly from DuneWeaverRig leg specs for deterministic math
const STANDING_FEET: Vec3Like[] = [
  { x: -0.94, y: 0, z: 1.72 }, // 0: L0 (Front-Left Raptorial)
  { x: 0.94, y: 0, z: 1.72 }, // 1: R0 (Front-Right Raptorial)
  { x: -1.72, y: 0, z: 0.66 }, // 2: L1 (Mid-Front Left)
  { x: 1.72, y: 0, z: 0.66 }, // 3: R1 (Mid-Front Right)
  { x: -1.7, y: 0, z: -0.58 }, // 4: L2 (Mid-Rear Left)
  { x: 1.7, y: 0, z: -0.58 }, // 5: R2 (Mid-Rear Right)
  { x: -1.02, y: 0, z: -1.68 }, // 6: L3 (Rear-Left Anchor)
  { x: 1.02, y: 0, z: -1.68 }, // 7: R3 (Rear-Right Anchor)
];

// Tucked feet inside the 1.0m burrow shaft right before erupting / after retreating
const BURROW_TUCKED_FEET: Vec3Like[] = [
  { x: -0.52, y: -0.55, z: 0.34 },
  { x: 0.52, y: -0.55, z: 0.34 },
  { x: -0.68, y: -0.62, z: 0.08 },
  { x: 0.68, y: -0.62, z: 0.08 },
  { x: -0.66, y: -0.64, z: -0.2 },
  { x: 0.66, y: -0.64, z: -0.2 },
  { x: -0.48, y: -0.66, z: -0.48 },
  { x: 0.48, y: -0.66, z: -0.48 },
];

// Alternating tetrapod gait groups:
// Group A: L0(0), R1(3), L2(4), R3(7) -> phaseOffset 0.0
// Group B: R0(1), L1(2), R2(5), L3(6) -> phaseOffset 0.5
const TETRAPOD_PHASE_OFFSETS = [0.0, 0.5, 0.5, 0.0, 0.0, 0.5, 0.5, 0.0] as const;

interface EvaluatedFrame {
  spiderPose: DuneWeaverPoseOverrides;
  denPose: DuneWeaverDenPoseOptions;
  spiderVisible: boolean;
  phaseLabel: string;
  groundedLegCount: number;
  attackActive: boolean;
  tendrilWaveActive: boolean;
}

// =========================================================================
// 1. DEN IDLE PEEK (CAMOUFLAGED STEALTH AMBUSH)
// =========================================================================

function evalDenIdlePeek(p: number, idleTimeSec: number): EvaluatedFrame {
  const breath = Math.sin(idleTimeSec * 2.1 + p * Math.PI * 2);
  const doorOpen01 = 0.14 + breath * 0.012;
  const ambientWave = (idleTimeSec * 0.32 + p) % 1.0;

  return {
    spiderVisible: false,
    phaseLabel: 'CAMOUFLAGED AMBUSH // BIO-TEAL DETECTION WEB ARMED',
    groundedLegCount: 0,
    attackActive: false,
    tendrilWaveActive: true,
    spiderPose: {
      bodyY: -0.62,
      bodyOffsetZ: -0.24,
      bodyPitch: -0.06,
      abdomenPitch: 0.14,
      legFootTargets: BURROW_TUCKED_FEET,
    },
    denPose: {
      doorOpen01,
      tendrilAlert01: 0.34 + 0.12 * Math.sin(idleTimeSec * 2.6),
      pulseWave01: ambientWave,
      lidVibration: 0,
      showPeekingEyes: true,
    },
  };
}

// =========================================================================
// 2. DEN ERUPTION (TRIPWIRE PULSE -> LID FLING -> AMBUSH BURST -> LAND)
// =========================================================================

function evalDenEruption(pRaw: number, idleTimeSec: number, triggeredTendrilIndex = 0): EvaluatedFrame {
  const p = clamp01(pRaw);
  const breath = Math.sin(idleTimeSec * 4.5);

  let doorOpen01 = 0.14;
  let lidVibration = 0;
  let showPeekingEyes = true;
  let tendrilAlert01 = 0.42;
  let pulseWave01: number | undefined = undefined;
  let tendrilWaveActive = false;

  let spiderVisible = false;
  let bodyY = -0.64;
  let bodyOffsetZ = -0.26;
  let bodyPitch = -0.08;
  let bodyRoll = 0;
  let bodyYaw = 0;
  let abdomenPitch = 0.18;
  let abdomenYaw = 0;
  let mandibleSpread = 0.08;
  let mandiblePitch = 0;
  let fangBite = 0;
  let pedipalpSpread = 0.1;
  let eyeEmissive = 1.65;
  let phaseLabel = 'STAGE 1 // TRIPWIRE TENDRIL SIGNAL WAVE';
  let groundedLegCount = 0;
  let attackActive = false;

  const feet: Vec3Like[] = BURROW_TUCKED_FEET.map((f) => ({ ...f }));
  const clawOffsets: Array<number | undefined> = [0, 0, 0, 0, 0, 0, 0, 0];

  if (p < 0.24) {
    // Stage 1: Prey brushes Tendril #0 -> crisp inward Bio-Teal wave races to burrow lip
    const u = remap(p, 0.0, 0.24);
    pulseWave01 = easeInOutQuad(u);
    tendrilWaveActive = true;
    tendrilAlert01 = lerp(0.35, 0.92, u);
    doorOpen01 = 0.14 + smoothstep(remap(u, 0.65, 1.0)) * 0.06;
    lidVibration = u > 0.72 ? Math.sin(u * 68) * 0.03 * remap(u, 0.72, 1.0) : 0;
    showPeekingEyes = true;
    spiderVisible = p >= 0.21;
    phaseLabel = 'STAGE 1 // TRIPWIRE DETECTED — INWARD BIO-TEAL PULSE';
  } else if (p < 0.38) {
    // Stage 2: Trapdoor shudders & cracks open as Dune-Weaver coils underneath
    const u = remap(p, 0.24, 0.38);
    const e = smoothstep(u);
    spiderVisible = true;
    showPeekingEyes = u < 0.35;
    doorOpen01 = lerp(0.2, 0.38, e);
    lidVibration = Math.sin(u * 48) * 0.055 * (1 - u * 0.35);
    tendrilAlert01 = 0.95;
    pulseWave01 = 1.0;
    tendrilWaveActive = true;

    bodyY = lerp(-0.62, -0.04, e);
    bodyOffsetZ = lerp(-0.26, -0.14, e);
    bodyPitch = lerp(-0.08, -0.22, e);
    abdomenPitch = lerp(0.18, 0.24, e);
    mandibleSpread = lerp(0.1, 0.26, e);
    fangBite = lerp(0.0, -0.22, e);
    pedipalpSpread = lerp(0.12, 0.28, e);
    eyeEmissive = lerp(1.8, 2.25, e);

    // Legs begin reaching toward the burrow rim
    for (let i = 0; i < 8; i++) {
      const rimTarget: Vec3Like =
        i < 2
          ? { x: (i === 0 ? -1 : 1) * 0.78, y: 0.42, z: 0.96 }
          : {
              x: STANDING_FEET[i].x * 0.78,
              y: 0.06,
              z: STANDING_FEET[i].z * 0.72,
            };
      feet[i] = lerpVec3(BURROW_TUCKED_FEET[i], rimTarget, e);
    }
    phaseLabel = 'STAGE 2 // TRAPDOOR TREMOR & BURROW UNCOIL';
  } else if (p < 0.72) {
    // Stage 3: Explosive spring-fling trapdoor open + heroic ambush burst with Pair 0 raised high!
    const u = remap(p, 0.38, 0.72);
    const burst = easeOutCubic(remap(u, 0.0, 0.62));
    const settle = smoothstep(remap(u, 0.62, 1.0));
    spiderVisible = true;
    showPeekingEyes = false;
    // Spring overshoot on sandstone trapdoor lid (0.38 -> 1.28 -> 1.22, flung cleanly back clear of abdomen!)
    doorOpen01 = u < 0.45 ? lerp(0.38, 1.28, easeOutCubic(u / 0.45)) : lerp(1.28, 1.22, smoothstep((u - 0.45) / 0.55));
    lidVibration = u < 0.55 ? Math.sin(u * 42) * 0.025 * (1 - u / 0.55) : 0;
    tendrilAlert01 = lerp(0.95, 0.72, u);
    attackActive = u > 0.18 && u < 0.85;

    bodyY = lerp(-0.04, 0.94, burst) - settle * 0.04;
    bodyOffsetZ = lerp(-0.14, 0.24, burst);
    bodyPitch = lerp(-0.22, -0.31, burst) + settle * 0.04;
    bodyRoll = Math.sin(u * Math.PI * 2) * 0.035;
    abdomenPitch = lerp(0.24, 0.18, burst);
    mandibleSpread = lerp(0.26, 0.42, burst);
    mandiblePitch = lerp(-0.08, -0.22, burst);
    fangBite = lerp(-0.22, -0.34, burst);
    pedipalpSpread = lerp(0.28, 0.38, burst);
    eyeEmissive = 2.35;

    // Pair 0 raptorial forelegs burst HIGH & FORWARD with dramatic hooked obsidian scythe claws!
    const p0StartL: Vec3Like = { x: -0.78, y: 0.42, z: 0.96 };
    const p0StartR: Vec3Like = { x: 0.78, y: 0.42, z: 0.96 };
    const p0PeakL: Vec3Like = { x: -1.06, y: 1.56, z: 1.82 };
    const p0PeakR: Vec3Like = { x: 1.06, y: 1.56, z: 1.82 };
    feet[0] = lerpVec3(p0StartL, p0PeakL, burst);
    feet[1] = lerpVec3(p0StartR, p0PeakR, burst);
    feet[0].y += Math.sin(u * Math.PI) * 0.08;
    feet[1].y += Math.sin(u * Math.PI) * 0.08;
    clawOffsets[0] = lerp(-0.1, -0.34, burst);
    clawOffsets[1] = lerp(-0.1, -0.34, burst);

    // Pairs 1..3 slam firmly onto the golden sand rim around the crater
    for (let i = 2; i < 8; i++) {
      const startRim: Vec3Like = {
        x: STANDING_FEET[i].x * 0.78,
        y: 0.06,
        z: STANDING_FEET[i].z * 0.72,
      };
      const braceFoot: Vec3Like = {
        x: STANDING_FEET[i].x,
        y: 0.0,
        z: STANDING_FEET[i].z + 0.12,
      };
      const legT = easeOutCubic(remap(u, 0.0, 0.45));
      feet[i] = lerpVec3(startRim, braceFoot, legT);
      if (legT >= 0.95) groundedLegCount++;
    }
    phaseLabel = 'STAGE 3 // TRAPDOOR FLING & AMBUSH ERUPTION';
  } else {
    // Stage 4: Weighted landing into 8/8 grounded hunting stance ready to scuttle or strike!
    const u = remap(p, 0.72, 1.0);
    const e = smoothstep(u);
    const slam = easeInCubic(remap(u, 0.0, 0.52));
    const bounce = Math.sin(remap(u, 0.48, 1.0) * Math.PI) * 0.045;

    spiderVisible = true;
    showPeekingEyes = false;
    doorOpen01 = 1.22;
    tendrilAlert01 = lerp(0.72, 0.55, e);

    bodyY = lerp(0.9, DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y, e) - bounce;
    bodyOffsetZ = lerp(0.24, 0.0, e);
    bodyPitch = lerp(-0.27, 0.0, e) + bounce * 0.6;
    abdomenPitch = lerp(0.18, -0.08, e) - bounce * 0.8;
    mandibleSpread = lerp(0.42, 0.12, e);
    mandiblePitch = lerp(-0.22, 0.0, e);
    fangBite = lerp(-0.34, 0.0, e);
    pedipalpSpread = lerp(0.38, 0.1, e);
    eyeEmissive = lerp(2.35, 1.6, e);

    const p0PeakL: Vec3Like = { x: -1.06, y: 1.56, z: 1.82 };
    const p0PeakR: Vec3Like = { x: 1.06, y: 1.56, z: 1.82 };
    feet[0] = lerpVec3(p0PeakL, STANDING_FEET[0], slam);
    feet[1] = lerpVec3(p0PeakR, STANDING_FEET[1], slam);
    clawOffsets[0] = lerp(-0.34, 0.0, slam);
    clawOffsets[1] = lerp(-0.34, 0.0, slam);

    for (let i = 2; i < 8; i++) {
      const braceFoot: Vec3Like = {
        x: STANDING_FEET[i].x,
        y: 0.0,
        z: STANDING_FEET[i].z + 0.12,
      };
      feet[i] = lerpVec3(braceFoot, STANDING_FEET[i], e);
      feet[i].y = 0;
    }
    groundedLegCount = slam >= 0.96 ? 8 : 6;
    phaseLabel = 'STAGE 4 // HUNTING STANCE LANDING (8/8 GROUNDED)';
  }

  return {
    spiderVisible,
    phaseLabel,
    groundedLegCount,
    attackActive,
    tendrilWaveActive,
    spiderPose: {
      bodyY,
      bodyOffsetZ,
      bodyPitch,
      bodyRoll,
      bodyYaw,
      abdomenPitch,
      abdomenYaw,
      mandibleSpread,
      mandiblePitch,
      fangBite,
      pedipalpSpread,
      spinneretTwitch: 0.12 * breath,
      eyeEmissive,
      legFootTargets: feet,
      legClawPitchOffsets: clawOffsets,
    },
    denPose: {
      doorOpen01,
      tendrilAlert01,
      triggeredTendrilIndex,
      pulseWave01,
      lidVibration,
      showPeekingEyes,
    },
  };
}

// =========================================================================
// 3. SCUTTLE WALK (BIOLOGICAL ALTERNATING TETRAPOD 8-LEGGED GAIT)
// =========================================================================

function evalScuttleWalk(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const cycle = ((pRaw % 1) + 1) % 1;
  const STANCE_DUTY = 0.54; // > 0.50 guarantees >= 4/8 claws strictly at y = 0.000m on every single frame!
  const STRIDE_HALF = 0.34;
  const LIFT_HEIGHT = 0.34;

  const feet: Vec3Like[] = [];
  const clawOffsets: Array<number | undefined> = [];
  let groundedLegCount = 0;
  let activeGroup = 'DOUBLE SUPPORT';

  const groupAPhi = cycle;
  const groupBPhi = (cycle + 0.5) % 1;
  if (groupAPhi >= STANCE_DUTY && groupBPhi < STANCE_DUTY) {
    activeGroup = 'TETRAPOD A SWING // B PLANTED';
  } else if (groupBPhi >= STANCE_DUTY && groupAPhi < STANCE_DUTY) {
    activeGroup = 'TETRAPOD B SWING // A PLANTED';
  }

  for (let i = 0; i < 8; i++) {
    const base = STANDING_FEET[i];
    const side = i % 2 === 0 ? -1 : 1;
    const pairIdx = Math.floor(i / 2);
    const phi = (cycle + TETRAPOD_PHASE_OFFSETS[i]) % 1;

    // Front & rear pairs take slightly longer stride along Z; lateral pairs have clean crisp reach
    const pairStride = pairIdx === 0 || pairIdx === 3 ? STRIDE_HALF * 1.02 : STRIDE_HALF * 0.94;
    const pairLift = pairIdx === 0 ? LIFT_HEIGHT * 1.12 : LIFT_HEIGHT;

    if (phi < STANCE_DUTY) {
      // Stance phase: claw tip strictly locked at y = 0.000m pushing backward (+stride -> -stride)
      const s = phi / STANCE_DUTY;
      const dz = lerp(pairStride, -pairStride, s);
      feet.push({
        x: base.x,
        y: 0.0,
        z: base.z + dz,
      });
      clawOffsets.push(0);
      groundedLegCount++;
    } else {
      // Swing phase: crisp arachnid parabolic lift + slight outward flare + sweeping forward (-stride -> +stride)
      const sw = (phi - STANCE_DUTY) / (1 - STANCE_DUTY);
      const swSmooth = smoothstep(sw);
      const liftArc = Math.sin(sw * Math.PI);
      const dz = lerp(-pairStride, pairStride, swSmooth);
      feet.push({
        x: base.x + side * liftArc * 0.085,
        y: liftArc * pairLift,
        z: base.z + dz,
      });
      // Slight predatory claw curl while lifted mid-swing
      clawOffsets.push(-liftArc * 0.16);
    }
  }

  // Aggressive low crouch bob (2x per stride), subtle counter-roll & yaw, lagging heavy plug-shield abdomen
  const twoPi = cycle * Math.PI * 2;
  const bodyY = 0.67 + Math.sin(twoPi * 2) * 0.032;
  const bodyPitch = 0.055 + Math.cos(twoPi * 2) * 0.028;
  const bodyRoll = Math.sin(twoPi) * 0.045;
  const bodyYaw = Math.cos(twoPi) * 0.042;
  const abdomenPitch = -0.1 + Math.sin(twoPi * 2 - 0.7) * 0.05;
  const abdomenYaw = -Math.cos(twoPi - 0.55) * 0.068;

  // Drumming sensory pedipalps & twitching rear spinnerets
  const pedipalpSpread = 0.14 + Math.sin(twoPi * 2 + 0.4) * 0.08;
  const mandibleSpread = 0.12 + Math.sin(twoPi * 2) * 0.04;
  const spinneretTwitch = Math.sin(twoPi * 2 + idleTimeSec * 3.0) * 0.22;

  return {
    spiderVisible: true,
    phaseLabel: `PREDATOR SCUTTLE // ${activeGroup}`,
    groundedLegCount,
    attackActive: false,
    tendrilWaveActive: false,
    spiderPose: {
      bodyY,
      bodyOffsetZ: Math.sin(twoPi * 2) * 0.035,
      bodyPitch,
      bodyRoll,
      bodyYaw,
      abdomenPitch,
      abdomenYaw,
      mandibleSpread,
      mandiblePitch: -0.04 + Math.sin(twoPi * 2) * 0.03,
      fangBite: -0.06 + Math.sin(twoPi * 2) * 0.04,
      pedipalpSpread,
      spinneretTwitch,
      eyeEmissive: 1.7 + 0.18 * Math.sin(twoPi * 2),
      legFootTargets: feet,
      legClawPitchOffsets: clawOffsets,
    },
    denPose: {
      doorOpen01: 1.22,
      tendrilAlert01: 0.48,
      showPeekingEyes: false,
    },
  };
}

// =========================================================================
// 4. ATTACK: BITE LUNGE (REAR-6 BRACED COIL -> EXPLOSIVE POUNCE & CLAMP)
// =========================================================================

function evalAttackBiteLunge(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);

  // Rear 6 legs (Pairs 1, 2, 3) remain strictly planted at y = 0.000m for the ENTIRE lunge!
  const feet: Vec3Like[] = STANDING_FEET.map((f) => ({ ...f }));
  const clawOffsets: Array<number | undefined> = [0, 0, 0, 0, 0, 0, 0, 0];

  let bodyY: number = DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y;
  let bodyOffsetZ = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;
  let abdomenPitch = -0.08;
  let mandibleSpread = 0.1;
  let mandiblePitch = 0;
  let fangBite = 0;
  let pedipalpSpread = 0.1;
  let eyeEmissive = 1.65;
  let groundedLegCount = 6;
  let attackActive = false;
  let phaseLabel = 'BITE LUNGE // COIL & REAR WIND-UP';

  const p0CoilL: Vec3Like = { x: -1.14, y: 1.54, z: 1.56 };
  const p0CoilR: Vec3Like = { x: 1.14, y: 1.54, z: 1.56 };
  const p0StrikeL: Vec3Like = { x: -0.4, y: 0.56, z: 2.04 };
  const p0StrikeR: Vec3Like = { x: 0.4, y: 0.56, z: 2.04 };

  if (p < 0.3) {
    // 0.00 - 0.30: Explosive rear-up coil telegraph (front raptorial legs high, fangs flared wide!)
    const u = smoothstep(remap(p, 0.0, 0.3));
    bodyY = lerp(DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y, 0.92, u);
    bodyOffsetZ = lerp(0.0, -0.34, u);
    bodyPitch = lerp(0.0, -0.32, u);
    abdomenPitch = lerp(-0.08, 0.24, u);
    mandibleSpread = lerp(0.1, 0.44, u);
    mandiblePitch = lerp(0.0, -0.22, u);
    fangBite = lerp(0.0, -0.36, u); // Fangs flared wide open!
    pedipalpSpread = lerp(0.1, 0.42, u);
    eyeEmissive = lerp(1.65, 2.55, u);

    feet[0] = lerpVec3(STANDING_FEET[0], p0CoilL, u);
    feet[1] = lerpVec3(STANDING_FEET[1], p0CoilR, u);
    clawOffsets[0] = lerp(0, -0.28, u);
    clawOffsets[1] = lerp(0, -0.28, u);
    groundedLegCount = u < 0.08 ? 8 : 6;
    phaseLabel = 'BITE LUNGE // COIL BACK & FANG FLARE';
  } else if (p < 0.48) {
    // 0.30 - 0.48: Snappy forward pounce (+0.58m thrust!) + inward raptorial scythe slash + violent fang clamp!
    const u = easeOutCubic(remap(p, 0.3, 0.48));
    const clampT = smoothstep(remap(p, 0.36, 0.46));
    bodyY = lerp(0.92, 0.62, u);
    bodyOffsetZ = lerp(-0.34, 0.58, u);
    bodyPitch = lerp(-0.32, 0.16, u);
    bodyRoll = Math.sin(u * Math.PI) * 0.04;
    abdomenPitch = lerp(0.24, -0.2, u);
    mandibleSpread = lerp(0.44, -0.06, clampT);
    mandiblePitch = lerp(-0.22, 0.16, clampT);
    fangBite = lerp(-0.36, 0.44, clampT); // Violent inward venom-fang clamp!
    pedipalpSpread = lerp(0.42, 0.06, clampT);
    eyeEmissive = 2.85;

    feet[0] = lerpVec3(p0CoilL, p0StrikeL, u);
    feet[1] = lerpVec3(p0CoilR, p0StrikeR, u);
    clawOffsets[0] = lerp(-0.28, -0.44, u);
    clawOffsets[1] = lerp(-0.28, -0.44, u);
    groundedLegCount = 6;
    attackActive = p >= 0.36;
    phaseLabel = 'BITE LUNGE // IMPACT POUNCE & FANG CLAMP';
  } else if (p < 0.62) {
    // 0.48 - 0.62: Short visceral bite hold / gnash shudder
    const u = remap(p, 0.48, 0.62);
    const gnash = Math.sin(u * Math.PI * 3) * 0.05;
    bodyY = 0.62 + gnash * 0.25;
    bodyOffsetZ = 0.58 - u * 0.06;
    bodyPitch = 0.16 + gnash * 0.4;
    abdomenPitch = -0.2;
    mandibleSpread = -0.06 + Math.abs(gnash);
    mandiblePitch = 0.16;
    fangBite = 0.44 - Math.abs(gnash) * 1.4;
    pedipalpSpread = 0.08;
    eyeEmissive = 2.6;

    feet[0] = { ...p0StrikeL };
    feet[1] = { ...p0StrikeR };
    clawOffsets[0] = -0.42;
    clawOffsets[1] = -0.42;
    groundedLegCount = 6;
    attackActive = u < 0.5;
    phaseLabel = 'BITE LUNGE // VENOM FANG LOCK';
  } else {
    // 0.62 - 1.00: Smooth weighted recoil back to 8/8 grounded hunting stance
    const u = smoothstep(remap(p, 0.62, 1.0));
    bodyY = lerp(0.62, DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y, u);
    bodyOffsetZ = lerp(0.52, 0.0, u);
    bodyPitch = lerp(0.16, 0.0, u);
    abdomenPitch = lerp(-0.2, -0.08, u);
    mandibleSpread = lerp(-0.04, 0.1, u);
    mandiblePitch = lerp(0.16, 0.0, u);
    fangBite = lerp(0.4, 0.0, u);
    pedipalpSpread = lerp(0.08, 0.1, u);
    eyeEmissive = lerp(2.6, 1.65, u);

    // Lift Pair 0 slightly over the sand before planting cleanly back at standing coordinates
    const arcLift = Math.sin(u * Math.PI) * 0.22;
    feet[0] = lerpVec3(p0StrikeL, STANDING_FEET[0], u);
    feet[1] = lerpVec3(p0StrikeR, STANDING_FEET[1], u);
    feet[0].y = Math.max(0, feet[0].y + arcLift * (1 - u));
    feet[1].y = Math.max(0, feet[1].y + arcLift * (1 - u));
    clawOffsets[0] = lerp(-0.42, 0.0, u);
    clawOffsets[1] = lerp(-0.42, 0.0, u);
    groundedLegCount = u >= 0.94 ? 8 : 6;
    phaseLabel = 'BITE LUNGE // RECOIL & STANCE RECOVERY';
  }

  return {
    spiderVisible: true,
    phaseLabel,
    groundedLegCount,
    attackActive,
    tendrilWaveActive: false,
    spiderPose: {
      bodyY,
      bodyOffsetZ,
      bodyPitch,
      bodyRoll,
      bodyYaw: 0,
      abdomenPitch,
      abdomenYaw: 0,
      mandibleSpread,
      mandiblePitch,
      fangBite,
      pedipalpSpread,
      spinneretTwitch: Math.sin(idleTimeSec * 8) * 0.16,
      eyeEmissive,
      legFootTargets: feet,
      legClawPitchOffsets: clawOffsets,
    },
    denPose: {
      doorOpen01: 1.24,
      tendrilAlert01: 0.62,
      showPeekingEyes: false,
    },
  };
}

// =========================================================================
// 5. ATTACK: SCYTHE SWIPE (1-2 ALTERNATING RAPTORIAL FORELEG SLASHES)
// =========================================================================

function evalAttackScytheSwipe(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);
  const feet: Vec3Like[] = STANDING_FEET.map((f) => ({ ...f }));
  const clawOffsets: Array<number | undefined> = [0, 0, 0, 0, 0, 0, 0, 0];

  let bodyY: number = DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y;
  let bodyOffsetZ = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;
  let bodyYaw = 0;
  let abdomenPitch = -0.08;
  let abdomenYaw = 0;
  let mandibleSpread = 0.18;
  let mandiblePitch = -0.06;
  let fangBite = -0.1;
  let pedipalpSpread = 0.18;
  let eyeEmissive = 2.05;
  let groundedLegCount = 8;
  let attackActive = false;
  let phaseLabel = 'SCYTHE SWIPE // READY';

  const applyOneArmSlash = (legIdx: 0 | 1, localT: number): void => {
    const side = legIdx === 0 ? -1 : 1;
    const base = STANDING_FEET[legIdx];
    const windPos: Vec3Like = { x: side * 1.44, y: 1.44, z: 1.48 };
    const slashAcrossPos: Vec3Like = { x: -side * 0.24, y: 0.56, z: 2.02 };

    if (localT < 0.38) {
      // Wind-up wide & high
      const u = smoothstep(localT / 0.38);
      feet[legIdx] = lerpVec3(base, windPos, u);
      clawOffsets[legIdx] = lerp(0, -0.25, u);
      bodyYaw = -side * 0.16 * u;
      bodyRoll = side * 0.11 * u;
      bodyPitch = -0.14 * u;
      bodyY = DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y + 0.08 * u;
      bodyOffsetZ = -0.08 * u;
      abdomenYaw = side * 0.14 * u;
      mandibleSpread = lerp(0.18, 0.36, u);
      fangBite = lerp(-0.1, -0.28, u);
      groundedLegCount = u < 0.08 ? 8 : 7;
      phaseLabel = legIdx === 0 ? 'SCYTHE SWIPE // LEFT FORELEG WIND-UP' : 'SCYTHE SWIPE // RIGHT FORELEG WIND-UP';
    } else if (localT < 0.66) {
      // Razor diagonal sweep across centerline
      const u = easeOutCubic((localT - 0.38) / 0.28);
      feet[legIdx] = lerpVec3(windPos, slashAcrossPos, u);
      feet[legIdx].z += Math.sin(u * Math.PI) * 0.18;
      clawOffsets[legIdx] = lerp(-0.25, -0.52, u);
      bodyYaw = lerp(-side * 0.16, side * 0.22, u);
      bodyRoll = lerp(side * 0.11, -side * 0.1, u);
      bodyPitch = lerp(-0.14, 0.1, u);
      bodyY = lerp(DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y + 0.08, 0.66, u);
      bodyOffsetZ = lerp(-0.08, 0.22, u);
      abdomenYaw = lerp(side * 0.14, -side * 0.18, u);
      mandibleSpread = lerp(0.36, 0.04, u);
      fangBite = lerp(-0.28, 0.26, u); // Secondary fang snap on slash impact!
      eyeEmissive = 2.55;
      groundedLegCount = 7;
      attackActive = true;
      phaseLabel = legIdx === 0 ? 'SCYTHE SWIPE // LEFT RAZOR SLASH!' : 'SCYTHE SWIPE // RIGHT RAZOR SLASH!';
    } else {
      // Crisp plant back down at y = 0.000m before opposite foreleg lifts
      const u = smoothstep((localT - 0.66) / 0.34);
      feet[legIdx] = lerpVec3(slashAcrossPos, base, u);
      feet[legIdx].y = Math.max(0, feet[legIdx].y);
      clawOffsets[legIdx] = lerp(-0.52, 0.0, u);
      bodyYaw = lerp(side * 0.22, 0.0, u);
      bodyRoll = lerp(-side * 0.1, 0.0, u);
      bodyPitch = lerp(0.1, 0.0, u);
      bodyY = lerp(0.66, DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y, u);
      bodyOffsetZ = lerp(0.22, 0.0, u);
      abdomenYaw = lerp(-side * 0.18, 0.0, u);
      mandibleSpread = lerp(0.04, 0.14, u);
      fangBite = lerp(0.26, 0.0, u);
      groundedLegCount = u >= 0.94 ? 8 : 7;
      phaseLabel = legIdx === 0 ? 'SCYTHE SWIPE // LEFT PLANT & TRANSFER' : 'SCYTHE SWIPE // RECOVERY (8/8 GROUNDED)';
    }
  };

  if (p < 0.47) {
    applyOneArmSlash(0, remap(p, 0.0, 0.47));
  } else if (p < 0.51) {
    // Brief 8/8 grounded weight transfer beat between Left and Right slash
    groundedLegCount = 8;
    phaseLabel = 'SCYTHE SWIPE // WEIGHT TRANSFER (8/8 GROUNDED)';
  } else {
    applyOneArmSlash(1, remap(p, 0.51, 1.0));
  }

  return {
    spiderVisible: true,
    phaseLabel,
    groundedLegCount,
    attackActive,
    tendrilWaveActive: false,
    spiderPose: {
      bodyY,
      bodyOffsetZ,
      bodyPitch,
      bodyRoll,
      bodyYaw,
      abdomenPitch,
      abdomenYaw,
      mandibleSpread,
      mandiblePitch,
      fangBite,
      pedipalpSpread,
      spinneretTwitch: Math.sin(idleTimeSec * 9.5) * 0.14,
      eyeEmissive,
      legFootTargets: feet,
      legClawPitchOffsets: clawOffsets,
    },
    denPose: {
      doorOpen01: 1.22,
      tendrilAlert01: 0.58,
      showPeekingEyes: false,
    },
  };
}

// =========================================================================
// 6. DEN RETREAT (BACK INTO BURROW -> TRAPDOOR SLAM -> STEALTH PEEK)
// =========================================================================

function evalDenRetreat(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);
  const feet: Vec3Like[] = STANDING_FEET.map((f) => ({ ...f }));
  const clawOffsets: Array<number | undefined> = [0, 0, 0, 0, 0, 0, 0, 0];

  let spiderVisible = true;
  let bodyY: number = DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y;
  let bodyOffsetZ = 0;
  let bodyPitch = 0;
  let abdomenPitch = -0.08;
  let mandibleSpread = 0.1;
  let fangBite = 0;
  let eyeEmissive = 1.65;
  let doorOpen01 = 1.22;
  let lidVibration = 0;
  let showPeekingEyes = false;
  let tendrilAlert01 = 0.5;
  let groundedLegCount = 8;
  let phaseLabel = 'DEN RETREAT // BACKING INTO BURROW';

  if (p < 0.56) {
    // 0.00 - 0.56: Dune-Weaver backs smoothly into open burrow, folding all 8 legs inside shaft
    const u = smoothstep(remap(p, 0.0, 0.56));
    const tuck = easeInCubic(remap(p, 0.14, 0.56));
    bodyY = lerp(DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y, -0.62, tuck);
    bodyOffsetZ = lerp(0.0, -0.26, u);
    bodyPitch = lerp(0.0, -0.14, u);
    abdomenPitch = lerp(-0.08, 0.22, u);
    mandibleSpread = lerp(0.12, 0.04, u);
    eyeEmissive = lerp(1.65, 1.35, u);

    for (let i = 0; i < 8; i++) {
      // Rear legs pull in slightly earlier, front raptorial Pair 0 pulls the lid down last
      const legStart = i >= 4 ? 0.06 : i >= 2 ? 0.16 : 0.28;
      const legU = smoothstep(remap(p, legStart, 0.54));
      feet[i] = lerpVec3(STANDING_FEET[i], BURROW_TUCKED_FEET[i], legU);
      if (legU > 0.05 && legU < 0.72) {
        feet[i].y += Math.sin(legU * Math.PI) * 0.16;
      }
      if (legU <= 0.05) groundedLegCount = Math.min(groundedLegCount, 8);
    }
    groundedLegCount = p < 0.12 ? 8 : p < 0.28 ? 4 : 0;

    // Lid starts pulling forward slightly as Pair 0 hooks the silk inner lip
    const pullLid = smoothstep(remap(p, 0.44, 0.56));
    doorOpen01 = lerp(1.22, 0.88, pullLid);
    phaseLabel = 'STAGE 1 // FOLDING LEGS INTO BURROW SHAFT';
  } else if (p < 0.86) {
    // 0.56 - 0.86: Spider fully tucked underground; sandstone lid slams shut with weighted sand-thud bounce!
    spiderVisible = false;
    groundedLegCount = 0;
    const slamU = remap(p, 0.56, 0.74);
    const bounceU = remap(p, 0.74, 0.86);

    if (p < 0.74) {
      doorOpen01 = lerp(0.88, 0.0, easeInCubic(slamU));
      phaseLabel = 'STAGE 2 // SANDSTONE TRAPDOOR SLAM';
    } else {
      // Heavy sandstone lid thud bounce (0 -> 0.065 -> 0) + brief impact rattle
      doorOpen01 = Math.sin(bounceU * Math.PI) * 0.065 * (1 - bounceU * 0.45);
      lidVibration = Math.sin(bounceU * Math.PI * 5) * 0.032 * (1 - bounceU);
      phaseLabel = 'STAGE 2 // TRAPDOOR SEALED — SAND THUD';
    }
    tendrilAlert01 = lerp(0.5, 0.34, remap(p, 0.56, 0.86));
  } else {
    // 0.86 - 1.00: Lid eases to stealth eye-peek crack & glowing Bio-Teal eyes fade back in!
    spiderVisible = false;
    groundedLegCount = 0;
    const u = smoothstep(remap(p, 0.86, 1.0));
    doorOpen01 = lerp(0.0, 0.14, u);
    showPeekingEyes = u > 0.25;
    tendrilAlert01 = 0.34 + 0.06 * Math.sin(idleTimeSec * 2.4);
    phaseLabel = 'STAGE 3 // STEALTH CAMOUFLAGE EYE-PEEK';
  }

  return {
    spiderVisible,
    phaseLabel,
    groundedLegCount,
    attackActive: false,
    tendrilWaveActive: false,
    spiderPose: {
      bodyY,
      bodyOffsetZ,
      bodyPitch,
      bodyRoll: 0,
      bodyYaw: 0,
      abdomenPitch,
      abdomenYaw: 0,
      mandibleSpread,
      mandiblePitch: 0,
      fangBite,
      pedipalpSpread: 0.08,
      spinneretTwitch: 0,
      eyeEmissive,
      legFootTargets: feet,
      legClawPitchOffsets: clawOffsets,
    },
    denPose: {
      doorOpen01,
      tendrilAlert01,
      lidVibration,
      showPeekingEyes,
    },
  };
}

// =========================================================================
// 7. FULL SHOWCASE (CONTINUOUS 12.6s LIFECYCLE LOOP)
// =========================================================================

function evalFullShowcase(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = ((pRaw % 1) + 1) % 1;
  if (p < 0.15) {
    return evalDenEruption(remap(p, 0.0, 0.15), idleTimeSec, 0);
  }
  if (p < 0.44) {
    // 4 full smooth alternating tetrapod scuttle cycles
    const walkCycles = remap(p, 0.15, 0.44) * 4.0;
    return evalScuttleWalk(walkCycles, idleTimeSec);
  }
  if (p < 0.6) {
    return evalAttackBiteLunge(remap(p, 0.44, 0.6), idleTimeSec);
  }
  if (p < 0.75) {
    return evalAttackScytheSwipe(remap(p, 0.6, 0.75), idleTimeSec);
  }
  if (p < 0.9) {
    return evalDenRetreat(remap(p, 0.75, 0.9), idleTimeSec);
  }
  return evalDenIdlePeek(remap(p, 0.9, 1.0), idleTimeSec);
}

// =========================================================================
// 8. PUBLIC ENTRY POINTS
// =========================================================================

/**
 * Evaluates and applies a named Dune-Weaver animation clip at `progress01 ∈ [0..1]`
 * onto both the articulated `DuneWeaverRig` and optional `DuneWeaverDenRig`.
 */
export function updateDuneWeaverAnimation(
  rig: DuneWeaverRig,
  denRig: DuneWeaverDenRig | null,
  clip: DuneWeaverAnimClip,
  progress01: number,
  idleTimeSec = 0,
  triggeredTendrilIndex = 0
): DuneWeaverAnimSnapshot {
  let frame: EvaluatedFrame;
  switch (clip) {
    case 'den_eruption':
      frame = evalDenEruption(progress01, idleTimeSec, triggeredTendrilIndex);
      break;
    case 'scuttle_walk':
      frame = evalScuttleWalk(progress01, idleTimeSec);
      break;
    case 'attack_bite_lunge':
      frame = evalAttackBiteLunge(progress01, idleTimeSec);
      break;
    case 'attack_scythe_swipe':
      frame = evalAttackScytheSwipe(progress01, idleTimeSec);
      break;
    case 'den_retreat':
      frame = evalDenRetreat(progress01, idleTimeSec);
      break;
    case 'den_idle_peek':
      frame = evalDenIdlePeek(progress01, idleTimeSec);
      break;
    case 'full_showcase':
    default:
      frame = evalFullShowcase(progress01, idleTimeSec);
      break;
  }

  rig.root.visible = frame.spiderVisible;
  applyDuneWeaverPose(rig, 'standing', frame.spiderPose);
  if (denRig) {
    applyDuneWeaverDenPose(denRig, frame.denPose);
  }

  return {
    clip,
    progress01: clamp01(progress01),
    phaseLabel: frame.phaseLabel,
    bodyY: frame.spiderPose.bodyY ?? DUNE_WEAVER_CONSTANTS.STANDING_BODY_Y,
    bodyOffsetZ: frame.spiderPose.bodyOffsetZ ?? 0,
    doorOpen01: frame.denPose.doorOpen01,
    spiderVisible: frame.spiderVisible,
    groundedLegCount: frame.groundedLegCount,
    attackActive: frame.attackActive,
    tendrilWaveActive: frame.tendrilWaveActive,
  };
}

/**
 * Runtime-ready helper for future Desert Biome AI integration — maps simulation state directly
 * into smooth procedural poses on both the Dune-Weaver and its camouflaged trapdoor den.
 */
export function applyDuneWeaverLiveState(
  rig: DuneWeaverRig,
  denRig: DuneWeaverDenRig | null,
  params: DuneWeaverLiveParams
): DuneWeaverAnimSnapshot {
  let clip: DuneWeaverAnimClip = 'den_idle_peek';
  let progress01 = params.phase01;
  switch (params.mode) {
    case 'hidden_peek':
      clip = 'den_idle_peek';
      progress01 = (params.idleTimeSec * 0.25) % 1;
      break;
    case 'erupting':
      clip = 'den_eruption';
      progress01 = clamp01(params.phase01);
      break;
    case 'stalking':
      clip = 'scuttle_walk';
      progress01 = ((params.movePhase % 1) + 1) % 1;
      break;
    case 'bite_lunge':
      clip = 'attack_bite_lunge';
      progress01 = clamp01(params.phase01);
      break;
    case 'scythe_swipe':
      clip = 'attack_scythe_swipe';
      progress01 = clamp01(params.phase01);
      break;
    case 'retreating':
      clip = 'den_retreat';
      progress01 = clamp01(params.phase01);
      break;
  }

  const snap = updateDuneWeaverAnimation(
    rig,
    denRig,
    clip,
    progress01,
    params.idleTimeSec,
    params.triggeredTendrilIndex ?? 0
  );
  if ((params.stunTimer ?? 0) > 0 && rig.root.visible) {
    rig.bodyRoot.rotation.z += Math.sin(params.idleTimeSec * 46) * 0.085;
    rig.eyeGlowMat.emissiveIntensity = 2.8;
  }
  if (denRig && params.triggeredTendrilIndex !== undefined && params.mode === 'hidden_peek') {
    applyDuneWeaverDenPose(denRig, {
      doorOpen01: snap.doorOpen01,
      tendrilAlert01: params.tendrilAlert01 ?? 0.65,
      triggeredTendrilIndex: params.triggeredTendrilIndex,
      pulseWave01: (params.idleTimeSec * 1.4) % 1,
      showPeekingEyes: true,
    });
  }
  return snap;
}

// Keep unused THREE import cleanly avoided if tree-shaken — export helper for world claw grounding QA
export function measureDuneWeaverClawWorldYs(rig: DuneWeaverRig): number[] {
  rig.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  return rig.legs.map((leg) => {
    leg.clawTipAnchor.getWorldPosition(v);
    return v.y;
  });
}
