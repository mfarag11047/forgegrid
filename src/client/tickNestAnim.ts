import * as THREE from 'three';
import {
  applySporeTickBlastVfx,
  applySporeTickPose,
  applyTickNestPose,
  computeSporeTickClawY,
  SPORE_TICK_CONSTANTS,
  TICK_NEST_CONSTANTS,
  type SporeTickBlastVfxRig,
  type SporeTickPoseOverrides,
  type SporeTickRig,
  type TickNestMountMode,
  type TickNestPoseOverrides,
  type TickNestRig,
} from './tickNestMesh';

/**
 * Pure procedural Three.js animation engine for the Crimson Tick Brood Nest (`BIO-14B`)
 * and Crimson Spore-Tick (`BIO-14A`) xenofauna in the Crimson Fungal Ravine (`fungal_mycelium`).
 *
 * 100% headless-safe (zero DOM imports) so it can be audited in Node and driven deterministically
 * by both the live 60 FPS Animation Studio (`?animInspect=tick_nest`) and future biome gameplay.
 *
 * Complete Predator Spawner Lifecycle:
 *  - `dormant_idle`: Living asynchronous brood-pod respiration & translucent embryo twitch
 *  - `sac_inflate_pop`: Player detection -> single sac inflates taut & glows hot -> membrane bursts
 *    with crimson droplet splash & 5-petal flare -> Spore-Tick pops cleanly out onto the ground
 *  - `tick_skitter`: High-speed 6-leg alternating tripod arachnid sprint (3/6 claws strictly grounded)
 *  - `tick_jump_explode`: Coiled crouch & volatile abdomen overcharge -> homing parabolic jump
 *    straight at the Runner's chest -> crimson plasma shockwave, ballistic shards & spore cloud blast
 *  - `nest_destroyed`: Violent hit shudder -> bioluminescent fizzle -> withered dark collapsed pods
 *  - `full_showcase`: Seamless 9.6s continuous lifecycle chaining every stage on a 6.2m runway
 */

export type TickNestAnimClip =
  | 'full_showcase'
  | 'dormant_idle'
  | 'sac_inflate_pop'
  | 'tick_skitter'
  | 'tick_jump_explode'
  | 'nest_destroyed';

export const TICK_NEST_ANIM_DURATIONS: Record<TickNestAnimClip, number> = {
  full_showcase: 9.6,
  dormant_idle: 3.6,
  sac_inflate_pop: 3.2,
  tick_skitter: 0.54,
  tick_jump_explode: 2.6,
  nest_destroyed: 2.4,
};

export type TickNestLivePhase =
  | 'dormant'
  | 'inflating'
  | 'rupturing'
  | 'skittering'
  | 'coiling'
  | 'leaping'
  | 'exploding'
  | 'cooldown'
  | 'destroyed';

export interface TickNestProximityConfig {
  /** Detection radius (m) where the nest senses a Runner and begins inflating a brood sac */
  detectRangeM: number;
  /** Hysteresis distance (m) beyond which a dormant/cooldown nest stops spawning */
  disengageRangeM: number;
  /** Duration (s) of single-sac pressure inflation prior to rupture */
  inflateDurationSec: number;
  /** Duration (s) for sac burst & Spore-Tick pop-out hop onto the floor */
  popDurationSec: number;
  /** Rapid skitter sprint speed (m/s) toward the Runner */
  tickSprintSpeedMps: number;
  /** Distance from Runner (m) where the Spore-Tick coils and jumps to explode */
  jumpTriggerDistM: number;
  /** Coiled crouch anticipation duration (s) before leaping */
  coilDurationSec: number;
  /** Ballistic airborne pounce duration (s) onto the Runner */
  leapDurationSec: number;
  /** Duration (s) of the volatile crimson spore detonation blast VFX */
  blastDurationSec: number;
  /** Cooldown / sac regrowth pause (s) before the nest can inflate another sac */
  spawnCooldownSec: number;
}

export const TICK_NEST_PROXIMITY_DEFAULTS: TickNestProximityConfig = {
  detectRangeM: 12.0,
  disengageRangeM: 14.0,
  inflateDurationSec: 1.55,
  popDurationSec: 0.72,
  tickSprintSpeedMps: 6.4,
  jumpTriggerDistM: 2.25,
  coilDurationSec: 0.34,
  leapDurationSec: 0.56,
  blastDurationSec: 1.05,
  spawnCooldownSec: 1.4,
};

export const TICK_STUDIO_RUNNER_Z = 6.2;
export const TICK_STUDIO_LAND_Z = 1.85;

export interface TickNestAnimSnapshot {
  clip: TickNestAnimClip;
  progress01: number;
  phaseLabel: string;
  statePhase: TickNestLivePhase;
  activeRuptureIndex: number;
  activeSacInflate01: number;
  activeRupture01: number;
  tickVisible: boolean;
  tickZ: number;
  tickY: number;
  groundedLegCount: number;
  detonateCharge01: number;
  blast01: number;
}

export interface TickNestLiveState {
  phase: TickNestLivePhase;
  phaseTimeSec: number;
  phaseProgress01: number;
  activeRuptureIndex: number;
  tickX: number;
  tickY: number;
  tickZ: number;
  leapStartZ: number;
  leapTargetZ: number;
  sprintPhase: number;
  blastOriginZ: number;
  blastOriginY: number;
  justRupturedThisStep: boolean;
  justDetonatedThisStep: boolean;
  spawnCount: number;
  detonationCount: number;
}

// Alternating tripod gait groups for 6-leg Spore-Tick:
// Indices in tickNestMesh.ts:
//   0: front_high_R (+1, pair 0)  |  1: front_high_L (-1, pair 0)
//   2: mid_front_R  (+1, pair 1)  |  3: mid_front_L  (-1, pair 1)
//   4: rear_R       (+1, pair 2)  |  5: rear_L       (-1, pair 2)
// Tripod A: [0, 3, 4] (phase 0.0)  |  Tripod B: [1, 2, 5] (phase 0.5)
const TRIPOD_PHASE_OFFSET = [0.0, 0.5, 0.5, 0.0, 0.0, 0.5] as const;

// Per-pair stride sweep amplitudes (radians) & swing lift amplitudes (radians)
const PAIR_SWEEP_AMP = [0.42, 0.46, 0.44] as const;
const PAIR_SWING_LIFT = [0.46, 0.42, 0.4] as const;

const _tmpAnchorWorld = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpOutDir = new THREE.Vector3();
const _tmpBlastPos = new THREE.Vector3();
const _localUp = new THREE.Vector3(0, 1, 0);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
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

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function remap(v: number, inMin: number, inMax: number): number {
  if (inMax <= inMin) return v >= inMax ? 1 : 0;
  return clamp01((v - inMin) / (inMax - inMin));
}

export function getTickNestClipDuration(clip: TickNestAnimClip): number {
  return TICK_NEST_ANIM_DURATIONS[clip];
}

// ============================================================================
// SHARED NEST & TICK POSE EVALUATION HELPERS
// ============================================================================

function computeAmbientPodSwells(timeSec: number, alert01 = 0, recoilPodIdx = -1, recoilAmt = 0): number[] {
  const swells: number[] = [];
  for (let i = 0; i < TICK_NEST_CONSTANTS.POD_COUNT; i++) {
    const wave = Math.sin(timeSec * (2.2 + alert01 * 2.8) + i * 0.85);
    const amp = 0.24 + alert01 * 0.34;
    let s = wave * amp;
    if (recoilPodIdx >= 0 && recoilAmt > 0) {
      // Neighboring pods subtly compress slightly when a rupture sac balloons out
      s -= recoilAmt * 0.22;
    }
    swells.push(s);
  }
  return swells;
}

function getWorldSpawnAnchor(
  nestRig: TickNestRig,
  ruptureIndex: number
): { origin: THREE.Vector3; outDir: THREE.Vector3 } {
  nestRig.root.updateMatrixWorld(true);
  const idx = clamp(ruptureIndex, 0, nestRig.rupturePods.length - 1);
  const rp = nestRig.rupturePods[idx];
  rp.spawnAnchor.getWorldPosition(_tmpAnchorWorld);
  rp.podPivot.getWorldQuaternion(_tmpQuat);
  _tmpOutDir.copy(_localUp).applyQuaternion(_tmpQuat).normalize();
  return { origin: _tmpAnchorWorld, outDir: _tmpOutDir };
}

/**
 * Evaluates a high-speed biological 6-leg alternating tripod arachnid sprint pose.
 * Guarantees 3/6 stance claws stay analytically locked to y = 0.000m (zero floor sink!).
 */
function buildTripodSkitterPose(
  tickRig: SporeTickRig,
  cycle01: number,
  speedScale = 1.0,
  charge01 = 0.12
): { pose: SporeTickPoseOverrides; groundedCount: number } {
  const cyc = ((cycle01 % 1) + 1) % 1;
  const twoPi = cyc * Math.PI * 2;
  const bodyBobY = -0.024 + Math.sin(twoPi * 2) * 0.018 * speedScale;
  const bodyRoll = Math.sin(twoPi) * 0.075 * speedScale;
  const bodyYaw = Math.cos(twoPi) * 0.065 * speedScale;
  const bodyPitch = 0.075 + Math.cos(twoPi * 2) * 0.025;
  const bodyY = SPORE_TICK_CONSTANTS.BODY_REST_Y + bodyBobY;

  const perLegYawOffset: number[] = [];
  const perLegLiftOffset: number[] = [];
  const perLegKneeOffset: number[] = [];
  const perLegAnkleOffset: number[] = [];
  let groundedCount = 0;

  const duty = 0.55; // 55% stance, 45% swing -> always 3/6 legs solidly planted!
  for (let i = 0; i < tickRig.legs.length; i++) {
    const leg = tickRig.legs[i];
    const lp = (cyc + TRIPOD_PHASE_OFFSET[i]) % 1.0;
    const sweepAmp = PAIR_SWEEP_AMP[leg.pair] * speedScale;
    const liftAmp = PAIR_SWING_LIFT[leg.pair] * speedScale;

    let forwardSweep = 0;
    let liftOff = 0;
    let kneeOff = 0;
    let ankleOff = 0;

    if (lp < duty) {
      // Stance stroke: claw planted on floor, driving steadily backward (+sweepAmp -> -sweepAmp) to propel forward!
      const stU = lp / duty;
      forwardSweep = lerp(sweepAmp, -sweepAmp, stU);
      // Analytical vertical compensation so claw sits cleanly at y = 0.000m despite bodyBobY!
      const a1 = leg.restFemurPitch;
      const a2 = leg.restKneePitch;
      const a3 = leg.restAnklePitch;
      const dyDa1 =
        leg.l1 * Math.cos(a1) +
        leg.l2 * Math.cos(a1 + a2) +
        leg.l3 * Math.cos(a1 + a2 + a3);
      const comp = clamp(-bodyBobY / Math.max(0.35, dyDa1), -0.18, 0.18);
      liftOff = comp;
      // Cancel applySporeTickPose's `-liftOff * 0.55` knee coupling so a1+a2 shifts rigidly with comp!
      kneeOff = comp * 0.55;
      ankleOff = 0;
    } else {
      // Swing recovery: snap leg forward (-sweepAmp -> +sweepAmp) while arcing cleanly above the ground!
      const swU = (lp - duty) / (1 - duty);
      const liftArc = Math.sin(swU * Math.PI);
      forwardSweep = lerp(-sweepAmp, sweepAmp, smoothstep(swU));
      liftOff = liftArc * liftAmp;
      kneeOff = liftArc * 0.28;
      ankleOff = -liftArc * 0.14;
    }

    // Unified forward yaw sign: yawOffset = -leg.side * forwardSweep (+Z forward for BOTH L and R!)
    const yawOff = -leg.side * forwardSweep;
    perLegYawOffset.push(yawOff);
    perLegLiftOffset.push(liftOff);
    perLegKneeOffset.push(kneeOff);
    perLegAnkleOffset.push(ankleOff);

    const effA1 = leg.restFemurPitch + liftOff;
    const effA2 = leg.restKneePitch - liftOff * 0.55 + kneeOff;
    const effA3 = leg.restAnklePitch + ankleOff;
    const clawY = computeSporeTickClawY(bodyY, leg, effA1, effA2, effA3);
    if (clawY <= 0.032) groundedCount++;
  }

  return {
    groundedCount,
    pose: {
      abdomenPulse: 0.3 + 0.25 * Math.sin(twoPi * 2),
      detonateCharge01: charge01,
      fangSpread01: 0.42 + 0.22 * Math.sin(twoPi * 2 + 0.6),
      bodyBobY,
      bodyPitch,
      bodyYaw,
      bodyRoll,
      abdomenPitchOffset: Math.sin(twoPi * 2 - 0.5) * 0.08,
      abdomenRoll: -bodyRoll * 1.15,
      headPitch: -0.08 + Math.sin(twoPi * 2) * 0.05,
      headYaw: -bodyYaw * 0.85,
      legCurl01: 0,
      perLegYawOffset,
      perLegLiftOffset,
      perLegKneeOffset,
      perLegAnkleOffset,
      abdomenEmissiveBoost: 1.08 + charge01 * 0.55,
    },
  };
}

/**
 * Evaluates coiled launch anticipation -> ballistic airborne leap toward Runner chest.
 */
function buildCoilAndLeapState(
  tickRig: SporeTickRig,
  subPhase: 'coil' | 'leap',
  uRaw: number,
  startZ: number,
  targetZ: number,
  idleTimeSec: number
): {
  worldX: number;
  worldY: number;
  worldZ: number;
  rootPitch: number;
  pose: SporeTickPoseOverrides;
  groundedCount: number;
  detonateCharge01: number;
} {
  const u = clamp01(uRaw);
  if (subPhase === 'coil') {
    const e = smoothstep(u);
    const tremor = Math.sin(u * Math.PI * 16 + idleTimeSec * 36) * 0.045 * e;
    const bodyBobY = lerp(-0.02, -0.115, e);
    const bodyY = SPORE_TICK_CONSTANTS.BODY_REST_Y + bodyBobY;
    const detonateCharge01 = lerp(0.25, 0.72, e);
    const perLegYawOffset: number[] = [];
    const perLegLiftOffset: number[] = [];
    const perLegKneeOffset: number[] = [];
    const perLegAnkleOffset: number[] = [];
    let groundedCount = 0;

    for (let i = 0; i < tickRig.legs.length; i++) {
      const leg = tickRig.legs[i];
      if (leg.pair === 0) {
        // Towering front legs rear up & back menacingly in launch anticipation!
        perLegYawOffset.push(-leg.side * lerp(0.08, 0.28, e));
        perLegLiftOffset.push(lerp(0.05, 0.56, e));
        perLegKneeOffset.push(lerp(0.0, 0.38, e));
        perLegAnkleOffset.push(lerp(0.0, 0.16, e));
      } else {
        // Mid & rear 4 legs brace deep into the ground like coiled springs!
        const a1 = leg.restFemurPitch;
        const a2 = leg.restKneePitch;
        const a3 = leg.restAnklePitch;
        const dyDa1 =
          leg.l1 * Math.cos(a1) +
          leg.l2 * Math.cos(a1 + a2) +
          leg.l3 * Math.cos(a1 + a2 + a3);
        const comp = clamp(-bodyBobY / Math.max(0.35, dyDa1), -0.22, 0.22);
        perLegYawOffset.push(-leg.side * (leg.pair === 2 ? -0.16 * e : 0.12 * e));
        perLegLiftOffset.push(comp);
        perLegKneeOffset.push(comp * 0.55);
        perLegAnkleOffset.push(0);
        const effA1 = leg.restFemurPitch + comp;
        const effA2 = leg.restKneePitch - comp * 0.55 + comp * 0.55;
        if (computeSporeTickClawY(bodyY, leg, effA1, effA2, a3) <= 0.035) groundedCount++;
      }
    }

    const flash = 0.5 + 0.5 * Math.sin(u * Math.PI * 10);
    return {
      worldX: 0,
      worldY: 0,
      worldZ: lerp(startZ, startZ - 0.14, e),
      rootPitch: 0,
      groundedCount,
      detonateCharge01,
      pose: {
        abdomenPulse: 0.45 + flash * 0.45,
        detonateCharge01,
        fangSpread01: lerp(0.55, 0.95, e),
        bodyBobY,
        bodyOffsetZ: -0.06 * e,
        bodyPitch: lerp(0.06, -0.26, e),
        bodyRoll: tremor,
        abdomenPitchOffset: -0.16 * e,
        abdomenRoll: tremor * 1.8,
        headPitch: -0.18 * e,
        perLegYawOffset,
        perLegLiftOffset,
        perLegKneeOffset,
        perLegAnkleOffset,
        abdomenEmissiveHex: flash > 0.65 ? '#ff5222' : '#ff2832',
        abdomenEmissiveBoost: 1.35 + e * 1.15 + flash * 0.45,
        eyeColorHex: '#ff8a38',
      },
    };
  }

  // Ballistic homing airborne leap straight at the Runner's torso!
  const worldZ = lerp(startZ - 0.14, targetZ, u);
  // Parabolic arc peaking cleanly at ~1.36m chest/head height and hitting target torso at ~1.04m!
  const endY = 1.04;
  const arcPeakExtra = 0.48;
  const worldY = lerp(0.0, endY, easeOutCubic(u)) + Math.sin(u * Math.PI) * arcPeakExtra;
  const detonateCharge01 = lerp(0.72, 1.0, smoothstep(u));
  const strobe = 0.5 + 0.5 * Math.sin(u * Math.PI * 14);
  const tremor = Math.sin(u * Math.PI * 22) * 0.055 * (0.4 + 0.6 * u);

  // Pitch nose upward on launch, leveling & diving slightly into target chest on impact!
  const rootPitch = lerp(-0.52, 0.24, smoothstep(u));

  // Terrifying mid-air facehugger leg splay: front & mid legs reach wide forward, rear legs trail!
  const perLegYawOffset: number[] = [];
  const perLegLiftOffset: number[] = [];
  const perLegKneeOffset: number[] = [];
  const perLegAnkleOffset: number[] = [];
  for (let i = 0; i < tickRig.legs.length; i++) {
    const leg = tickRig.legs[i];
    if (leg.pair === 0) {
      perLegYawOffset.push(-leg.side * lerp(0.32, 0.52, u));
      perLegLiftOffset.push(lerp(0.62, 0.34, u));
      perLegKneeOffset.push(lerp(0.42, 0.82, u));
      perLegAnkleOffset.push(0.28);
    } else if (leg.pair === 1) {
      perLegYawOffset.push(-leg.side * lerp(0.25, 0.44, u));
      perLegLiftOffset.push(0.26);
      perLegKneeOffset.push(0.55);
      perLegAnkleOffset.push(0.22);
    } else {
      perLegYawOffset.push(-leg.side * lerp(-0.38, -0.52, u));
      perLegLiftOffset.push(-0.22);
      perLegKneeOffset.push(0.72);
      perLegAnkleOffset.push(0.32);
    }
  }

  return {
    worldX: 0,
    worldY,
    worldZ,
    rootPitch,
    groundedCount: 0,
    detonateCharge01,
    pose: {
      abdomenPulse: 0.7 + strobe * 0.5,
      detonateCharge01,
      fangSpread01: 1.0,
      bodyBobY: 0,
      bodyPitch: 0,
      bodyRoll: tremor,
      abdomenPitchOffset: -0.22 + tremor * 0.9,
      abdomenRoll: -tremor * 2.2,
      headPitch: -0.14,
      perLegYawOffset,
      perLegLiftOffset,
      perLegKneeOffset,
      perLegAnkleOffset,
      abdomenEmissiveHex: strobe > 0.45 ? '#ff6424' : '#ff2e38',
      abdomenEmissiveBoost: 1.9 + u * 1.45 + strobe * 0.65,
      eyeColorHex: '#ffbe48',
    },
  };
}

/**
 * Evaluates a Spore-Tick popping cleanly out of the exact world-space `spawnAnchor` of a ruptured
 * brood sac (works seamlessly for BOTH ground-mounted and vertical cliff/wall-mounted nests!).
 */
function applyTickPopOutPose(
  nestRig: TickNestRig,
  tickRig: SporeTickRig,
  ruptureIndex: number,
  pop01: number,
  mountMode: TickNestMountMode,
  landZ = TICK_STUDIO_LAND_Z
): { tickZ: number; tickY: number; groundedCount: number } {
  const u = clamp01(pop01);
  const { origin, outDir } = getWorldSpawnAnchor(nestRig, ruptureIndex);

  tickRig.root.visible = true;

  if (u < 0.76) {
    // Stage A: Burst out of the ruptured sac, unfold 6 tucked legs mid-arc, and drop cleanly onto y = 0!
    const airU = remap(u, 0.0, 0.76);
    const scale = lerp(0.36, 1.0, easeOutCubic(remap(airU, 0.0, 0.34)));
    tickRig.root.scale.setScalar(scale);

    // Mid-arc ballistic trajectory from exact sac maw -> landing point (0, 0, landZ)
    const kickDist = mountMode === 'wall' ? 0.55 : 0.42;
    const midX = lerp(origin.x + outDir.x * kickDist, 0, 0.48);
    const midY =
      mountMode === 'wall'
        ? Math.max(origin.y + 0.14, 1.25)
        : Math.max(origin.y + 0.56, 1.12);
    const midZ = lerp(origin.z + Math.max(0.35, outDir.z * kickDist), landZ, 0.46);

    // Quadratic Bezier curve: origin -> mid -> (0, 0, landZ)
    const inv = 1 - airU;
    const wx = inv * inv * origin.x + 2 * inv * airU * midX;
    const wy = Math.max(0, inv * inv * origin.y + 2 * inv * airU * midY);
    const wz = inv * inv * origin.z + 2 * inv * airU * midZ + airU * airU * landZ;

    tickRig.root.position.set(wx, wy, wz);
    // Rotate cleanly from sac emergence yaw toward +Z runway target
    const startYaw = Math.atan2(outDir.x, Math.max(0.2, outDir.z));
    tickRig.root.rotation.set(
      lerp(mountMode === 'wall' ? 0.48 : -0.45, 0.08, smoothstep(airU)),
      lerp(startYaw, 0, smoothstep(airU)),
      Math.sin(airU * Math.PI) * 0.14
    );

    const unfold = easeOutCubic(remap(airU, 0.14, 0.85));
    const curl = lerp(0.78, -0.1, unfold);
    applySporeTickPose(tickRig, {
      abdomenPulse: 0.35 + (1 - airU) * 0.35,
      detonateCharge01: 0.18,
      fangSpread01: lerp(0.25, 0.78, unfold),
      bodyBobY: 0,
      legCurl01: curl,
      abdomenEmissiveBoost: 1.2,
    });
    return { tickZ: wz, tickY: wy, groundedCount: 0 };
  }

  // Stage B: Impact squash-absorb landing on y = 0.00m & aggressive fang-flare target lock!
  const landU = remap(u, 0.76, 1.0);
  const squash = Math.sin(landU * Math.PI);
  const bodyBobY = -squash * 0.095;
  const bodyY = SPORE_TICK_CONSTANTS.BODY_REST_Y + bodyBobY;
  tickRig.root.scale.setScalar(1.0);
  tickRig.root.position.set(0, 0, landZ);
  tickRig.root.rotation.set(0, 0, 0);

  const perLegLiftOffset: number[] = [];
  const perLegKneeOffset: number[] = [];
  let groundedCount = 0;
  for (let i = 0; i < tickRig.legs.length; i++) {
    const leg = tickRig.legs[i];
    const dyDa1 =
      leg.l1 * Math.cos(leg.restFemurPitch) +
      leg.l2 * Math.cos(leg.restFemurPitch + leg.restKneePitch) +
      leg.l3 * Math.cos(leg.restFemurPitch + leg.restKneePitch + leg.restAnklePitch);
    const comp = clamp(-bodyBobY / Math.max(0.35, dyDa1), -0.18, 0.18);
    perLegLiftOffset.push(comp);
    perLegKneeOffset.push(comp * 0.55);
    if (
      computeSporeTickClawY(
        bodyY,
        leg,
        leg.restFemurPitch + comp,
        leg.restKneePitch,
        leg.restAnklePitch
      ) <= 0.032
    ) {
      groundedCount++;
    }
  }

  applySporeTickPose(tickRig, {
    abdomenPulse: 0.35 + squash * 0.3,
    detonateCharge01: 0.2,
    fangSpread01: lerp(0.85, 0.55, landU),
    bodyBobY,
    bodyPitch: squash * 0.14,
    perLegLiftOffset,
    perLegKneeOffset,
    abdomenEmissiveBoost: 1.25,
  });
  return { tickZ: landZ, tickY: 0, groundedCount };
}

// ============================================================================
// DETERMINISTIC CLIP EVALUATOR (`?animInspect=tick_nest`)
// ============================================================================

export function updateTickNestAnimation(
  nestRig: TickNestRig,
  tickRig: SporeTickRig,
  blastVfx: SporeTickBlastVfxRig,
  clip: TickNestAnimClip,
  progress01: number,
  idleTimeSec: number,
  mountMode: TickNestMountMode = 'ground'
): TickNestAnimSnapshot {
  const p = clamp01(progress01);
  const dur = TICK_NEST_ANIM_DURATIONS[clip];
  const tSec = idleTimeSec + p * dur;

  // Defaults
  let phaseLabel = 'DORMANT BROOD NEST // LIVING BIOLOGICAL RESPIRATION';
  let statePhase: TickNestLivePhase = 'dormant';
  const activeRuptureIndex = 0;
  let activeSacInflate01 = 0;
  let activeRupture01 = 0;
  let tickVisible = false;
  let tickZ = 0;
  let tickY = 0;
  let groundedLegCount = 0;
  let detonateCharge01 = 0;
  let blast01 = 0;

  const nestPose: TickNestPoseOverrides = {
    perRupture01: [0, 0, 0],
    perRuptureInflate: [0, 0, 0],
    perRupturePop01: [0, 0, 0],
    perRuptureRegrow01: [0, 0, 0],
    perPodSwell: computeAmbientPodSwells(tSec, 0),
    glowIntensity01: 1.0,
    destroyed01: 0,
    embryoWriggleRad: tSec * 1.4,
  };

  if (clip === 'dormant_idle') {
    const breath = 0.5 + 0.5 * Math.sin(p * Math.PI * 2 - Math.PI * 0.5);
    nestPose.perPodSwell = computeAmbientPodSwells(p * Math.PI * 2, 0.05);
    nestPose.glowIntensity01 = 0.92 + breath * 0.18;
    nestPose.embryoWriggleRad = p * Math.PI * 2;
    applyTickNestPose(nestRig, nestPose);
    tickRig.root.visible = false;
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (clip === 'sac_inflate_pop') {
    // 0.00..0.44: Single brood sac inflates taut & glows fiery crimson-orange
    // 0.44..0.54: Membrane bursts violently + droplet pop splash + petals snap open
    // 0.54..0.90: Spore-Tick pops cleanly out of spawnAnchor & lands ready to chase
    // 0.90..1.00: Combat crouched snarl hold + fresh sac starts regrowing
    if (p < 0.44) {
      const u = remap(p, 0.0, 0.44);
      const pulse = Math.sin(u * Math.PI * 9) * 0.075 * u;
      activeSacInflate01 = clamp(easeOutCubic(u) * 1.06 + pulse, 0, 1.15);
      statePhase = 'inflating';
      phaseLabel =
        u < 0.35
          ? 'STAGE 1 // RUNNER DETECTED — BROOD SAC PRESSURIZING'
          : 'STAGE 2 // BROOD SAC INFLATING TO RUPTURE PRESSURE';
      nestPose.perRuptureInflate![0] = activeSacInflate01;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.7, 0, activeSacInflate01);
      nestPose.glowIntensity01 = 1.0 + u * 0.28;
      applyTickNestPose(nestRig, nestPose);
      tickRig.root.visible = false;
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.88) {
      const rupU = remap(p, 0.44, 0.54);
      const popVfxU = remap(p, 0.44, 0.72);
      const emergeU = remap(p, 0.47, 0.88);
      activeRupture01 = easeOutBack(rupU);
      activeSacInflate01 = 0;
      statePhase = 'rupturing';
      phaseLabel =
        emergeU < 0.55
          ? 'STAGE 3 // SAC RUPTURE — SPORE-TICK POPPING OUT!'
          : 'STAGE 4 // SPORE-TICK UNFURLING & GROUNDING';
      nestPose.perRupture01![0] = clamp01(activeRupture01);
      nestPose.perRupturePop01![0] = popVfxU;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.5);
      nestPose.glowIntensity01 = 1.22;
      applyTickNestPose(nestRig, nestPose);
      if (p >= 0.47) {
        const res = applyTickPopOutPose(nestRig, tickRig, 0, emergeU, mountMode, TICK_STUDIO_LAND_Z);
        tickVisible = true;
        tickZ = res.tickZ;
        tickY = res.tickY;
        groundedLegCount = res.groundedCount;
        detonateCharge01 = 0.2;
      } else {
        tickRig.root.visible = false;
      }
      applySporeTickBlastVfx(blastVfx, 0);
    } else {
      const holdU = remap(p, 0.88, 1.0);
      activeRupture01 = lerp(1.0, 0.72, smoothstep(holdU));
      statePhase = 'rupturing';
      phaseLabel = 'STAGE 5 // TARGET LOCKED — READY TO SKITTER CHASE';
      nestPose.perRupture01![0] = activeRupture01;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.35);
      applyTickNestPose(nestRig, nestPose);
      const res = applyTickPopOutPose(nestRig, tickRig, 0, 1.0, mountMode, TICK_STUDIO_LAND_Z);
      tickVisible = true;
      tickZ = res.tickZ;
      tickY = res.tickY;
      groundedLegCount = res.groundedCount;
      detonateCharge01 = 0.22;
      applySporeTickBlastVfx(blastVfx, 0);
    }
  } else if (clip === 'tick_skitter') {
    statePhase = 'skittering';
    phaseLabel = 'RAPID SKITTER SPRINT // 6-LEG ALTERNATING TRIPOD GAIT';
    nestPose.perRupture01![0] = 0.85;
    nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.3);
    applyTickNestPose(nestRig, nestPose);

    tickRig.root.visible = true;
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.position.set(0, 0, 2.65);
    tickRig.root.rotation.set(0, 0, 0);
    const sk = buildTripodSkitterPose(tickRig, p, 1.0, 0.24);
    applySporeTickPose(tickRig, sk.pose);
    tickVisible = true;
    tickZ = 2.65;
    tickY = 0;
    groundedLegCount = sk.groundedCount;
    detonateCharge01 = 0.24;
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (clip === 'tick_jump_explode') {
    // 0.00..0.24: Final frantic sprint approach (z = 2.60 -> 3.95)
    // 0.24..0.40: Coiled rear-braced crouch & volatile abdomen charge
    // 0.40..0.64: Explosive parabolic jump straight at Runner chest (z = 3.95 -> 6.02, peak y = 1.38)
    // 0.64..1.00: Volatile crimson plasma detonation & lingering spore cloud!
    nestPose.perRupture01![0] = 0.65;
    nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.35);
    applyTickNestPose(nestRig, nestPose);

    if (p < 0.24) {
      const u = remap(p, 0.0, 0.24);
      statePhase = 'skittering';
      phaseLabel = 'STAGE 1 // HIGH-SPEED SKITTER CLOSING ON RUNNER';
      tickZ = lerp(2.6, 3.95, u);
      tickY = 0;
      tickRig.root.visible = true;
      tickRig.root.scale.setScalar(1.0);
      tickRig.root.position.set(0, 0, tickZ);
      tickRig.root.rotation.set(0, 0, 0);
      const sk = buildTripodSkitterPose(tickRig, u * 1.85, 1.08, lerp(0.18, 0.32, u));
      applySporeTickPose(tickRig, sk.pose);
      tickVisible = true;
      groundedLegCount = sk.groundedCount;
      detonateCharge01 = lerp(0.18, 0.32, u);
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.4) {
      const u = remap(p, 0.24, 0.4);
      statePhase = 'coiling';
      phaseLabel = 'STAGE 2 // POUNCE COIL — ABDOMEN VOLATILE OVERCHARGE';
      const st = buildCoilAndLeapState(tickRig, 'coil', u, 3.95, TICK_STUDIO_RUNNER_Z - 0.18, tSec);
      tickRig.root.visible = true;
      tickRig.root.scale.setScalar(1.0);
      tickRig.root.position.set(st.worldX, st.worldY, st.worldZ);
      tickRig.root.rotation.set(st.rootPitch, 0, 0);
      applySporeTickPose(tickRig, st.pose);
      tickVisible = true;
      tickZ = st.worldZ;
      tickY = st.worldY;
      groundedLegCount = st.groundedCount;
      detonateCharge01 = st.detonateCharge01;
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.64) {
      const u = remap(p, 0.4, 0.64);
      statePhase = 'leaping';
      phaseLabel = 'STAGE 3 // AIRBORNE HOMING LEAP — CRITICAL DETONATION';
      const st = buildCoilAndLeapState(tickRig, 'leap', u, 3.95, TICK_STUDIO_RUNNER_Z - 0.18, tSec);
      tickRig.root.visible = true;
      tickRig.root.scale.setScalar(1.0);
      tickRig.root.position.set(st.worldX, st.worldY, st.worldZ);
      tickRig.root.rotation.set(st.rootPitch, 0, 0);
      applySporeTickPose(tickRig, st.pose);
      tickVisible = true;
      tickZ = st.worldZ;
      tickY = st.worldY;
      groundedLegCount = 0;
      detonateCharge01 = st.detonateCharge01;
      applySporeTickBlastVfx(blastVfx, 0);
    } else {
      blast01 = remap(p, 0.64, 1.0);
      statePhase = 'exploding';
      phaseLabel = 'STAGE 4 // VOLATILE SPORE-PLASMA DETONATION IMPACT!';
      tickRig.root.visible = false;
      tickVisible = false;
      tickZ = TICK_STUDIO_RUNNER_Z - 0.18;
      tickY = 1.12;
      detonateCharge01 = 1.0;
      _tmpBlastPos.set(0, 1.12, TICK_STUDIO_RUNNER_Z - 0.18);
      applySporeTickBlastVfx(blastVfx, blast01, _tmpBlastPos);
    }
  } else if (clip === 'nest_destroyed') {
    statePhase = 'destroyed';
    const collapseU = easeOutCubic(remap(p, 0.08, 0.62));
    const popU = remap(p, 0.08, 0.48);
    const shudder = p < 0.28 ? Math.sin(p * Math.PI * 36) * 0.06 * (1 - p / 0.28) : 0;
    phaseLabel =
      p < 0.35
        ? 'NEST CRITICAL DAMAGE // BROOD SACS RUPTURING & COLLAPSING'
        : 'NEST NEUTRALIZED // SPAWNING PERMANENTLY DISABLED';
    nestPose.destroyed01 = collapseU;
    nestPose.perRupture01 = [collapseU * 0.6, collapseU * 0.5, collapseU * 0.4];
    nestPose.perRupturePop01 = [popU, clamp01(popU - 0.08), clamp01(popU - 0.16)];
    nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0).map((s) => s * (1 - collapseU) + shudder * 4);
    nestPose.glowIntensity01 = Math.max(0.03, 1.0 - collapseU * 0.97);
    applyTickNestPose(nestRig, nestPose);
    tickRig.root.visible = false;
    applySporeTickBlastVfx(blastVfx, 0);
  } else {
    // 'full_showcase' (9.6s seamless continuous lifecycle!)
    // 0.00..0.13: Dormant -> player detected inside range
    // 0.13..0.33: Single brood sac inflates taut & glows blazing crimson-orange
    // 0.33..0.47: Sac ruptures violently & Spore-Tick pops cleanly out onto floor (z = 1.85)
    // 0.47..0.71: Rapid 6-leg tripod skitter chase across runway (z = 1.85 -> 4.05)
    // 0.71..0.76: Coiled launch crouch & abdomen volatile overcharge
    // 0.76..0.86: Explosive parabolic homing jump straight at Runner chest (z = 4.05 -> 6.02)
    // 0.86..1.00: Volatile crimson plasma detonation & nest sac regrowth ready to loop!
    if (p < 0.13) {
      const u = remap(p, 0.0, 0.13);
      statePhase = 'dormant';
      phaseLabel =
        u < 0.55
          ? '01 // DORMANT NEST — LIVING BIOLOGICAL RESPIRATION'
          : '02 // RUNNER DETECTED IN RANGE — BROOD ALERT PULSE';
      const alert = remap(u, 0.45, 1.0);
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, alert * 0.55);
      nestPose.glowIntensity01 = 0.96 + alert * 0.25;
      applyTickNestPose(nestRig, nestPose);
      tickRig.root.visible = false;
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.33) {
      const u = remap(p, 0.13, 0.33);
      const tremor = Math.sin(u * Math.PI * 10) * 0.075 * u;
      activeSacInflate01 = clamp(easeOutCubic(u) * 1.08 + tremor, 0, 1.15);
      statePhase = 'inflating';
      phaseLabel = '03 // BROOD SAC INFLATING — INTERNAL PRESSURE CRITICAL';
      nestPose.perRuptureInflate![0] = activeSacInflate01;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.75, 0, activeSacInflate01);
      nestPose.glowIntensity01 = 1.05 + u * 0.25;
      applyTickNestPose(nestRig, nestPose);
      tickRig.root.visible = false;
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.47) {
      const rupU = remap(p, 0.33, 0.37);
      const popVfxU = remap(p, 0.33, 0.44);
      const emergeU = remap(p, 0.34, 0.47);
      activeRupture01 = clamp01(easeOutBack(rupU));
      statePhase = 'rupturing';
      phaseLabel = '04 // SAC RUPTURE — SPORE-TICK POPPING OUT!';
      nestPose.perRupture01![0] = activeRupture01;
      nestPose.perRupturePop01![0] = popVfxU;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.45);
      nestPose.glowIntensity01 = 1.2;
      applyTickNestPose(nestRig, nestPose);
      if (p >= 0.34) {
        const res = applyTickPopOutPose(nestRig, tickRig, 0, emergeU, mountMode, TICK_STUDIO_LAND_Z);
        tickVisible = true;
        tickZ = res.tickZ;
        tickY = res.tickY;
        groundedLegCount = res.groundedCount;
        detonateCharge01 = 0.2;
      } else {
        tickRig.root.visible = false;
      }
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.71) {
      const u = remap(p, 0.47, 0.71);
      activeRupture01 = lerp(1.0, 0.78, u);
      statePhase = 'skittering';
      phaseLabel = '05 // RAPID SKITTER CHASE — 6-LEG TRIPOD SPRINT';
      nestPose.perRupture01![0] = activeRupture01;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.28);
      applyTickNestPose(nestRig, nestPose);

      tickZ = lerp(TICK_STUDIO_LAND_Z, 4.05, u);
      tickY = 0;
      tickRig.root.visible = true;
      tickRig.root.scale.setScalar(1.0);
      tickRig.root.position.set(0, 0, tickZ);
      tickRig.root.rotation.set(0, 0, 0);
      // ~4.2 rapid stride cycles across the 2.2m chase!
      const sk = buildTripodSkitterPose(tickRig, u * 4.2, 1.05, lerp(0.18, 0.34, u));
      applySporeTickPose(tickRig, sk.pose);
      tickVisible = true;
      groundedLegCount = sk.groundedCount;
      detonateCharge01 = lerp(0.18, 0.34, u);
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.76) {
      const u = remap(p, 0.71, 0.76);
      activeRupture01 = lerp(0.78, 0.65, u);
      statePhase = 'coiling';
      phaseLabel = '06 // POUNCE COIL — VOLATILE SAC OVERCHARGING';
      nestPose.perRupture01![0] = activeRupture01;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.2);
      applyTickNestPose(nestRig, nestPose);

      const st = buildCoilAndLeapState(tickRig, 'coil', u, 4.05, TICK_STUDIO_RUNNER_Z - 0.18, tSec);
      tickRig.root.visible = true;
      tickRig.root.scale.setScalar(1.0);
      tickRig.root.position.set(st.worldX, st.worldY, st.worldZ);
      tickRig.root.rotation.set(st.rootPitch, 0, 0);
      applySporeTickPose(tickRig, st.pose);
      tickVisible = true;
      tickZ = st.worldZ;
      tickY = st.worldY;
      groundedLegCount = st.groundedCount;
      detonateCharge01 = st.detonateCharge01;
      applySporeTickBlastVfx(blastVfx, 0);
    } else if (p < 0.86) {
      const u = remap(p, 0.76, 0.86);
      activeRupture01 = lerp(0.65, 0.45, u);
      statePhase = 'leaping';
      phaseLabel = '07 // HOMING POUNCE JUMP — IMPACT IMMINENT!';
      nestPose.perRupture01![0] = activeRupture01;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.18);
      applyTickNestPose(nestRig, nestPose);

      const st = buildCoilAndLeapState(tickRig, 'leap', u, 4.05, TICK_STUDIO_RUNNER_Z - 0.18, tSec);
      tickRig.root.visible = true;
      tickRig.root.scale.setScalar(1.0);
      tickRig.root.position.set(st.worldX, st.worldY, st.worldZ);
      tickRig.root.rotation.set(st.rootPitch, 0, 0);
      applySporeTickPose(tickRig, st.pose);
      tickVisible = true;
      tickZ = st.worldZ;
      tickY = st.worldY;
      groundedLegCount = 0;
      detonateCharge01 = st.detonateCharge01;
      applySporeTickBlastVfx(blastVfx, 0);
    } else {
      blast01 = remap(p, 0.86, 1.0);
      const regrowU = smoothstep(remap(p, 0.88, 1.0));
      activeRupture01 = lerp(0.45, 0.0, regrowU);
      statePhase = 'exploding';
      phaseLabel = '08 // VOLATILE SPORE DETONATION — BROOD SAC REGROWING';
      nestPose.perRupture01![0] = activeRupture01;
      nestPose.perRuptureRegrow01![0] = regrowU;
      nestPose.perPodSwell = computeAmbientPodSwells(tSec, 0.12);
      applyTickNestPose(nestRig, nestPose);

      tickRig.root.visible = false;
      tickVisible = false;
      tickZ = TICK_STUDIO_RUNNER_Z - 0.18;
      tickY = 1.12;
      detonateCharge01 = 1.0;
      _tmpBlastPos.set(0, 1.12, TICK_STUDIO_RUNNER_Z - 0.18);
      applySporeTickBlastVfx(blastVfx, blast01, _tmpBlastPos);
    }
  }

  return {
    clip,
    progress01: p,
    phaseLabel,
    statePhase,
    activeRuptureIndex,
    activeSacInflate01,
    activeRupture01,
    tickVisible,
    tickZ,
    tickY,
    groundedLegCount,
    detonateCharge01,
    blast01,
  };
}

// ============================================================================
// AUTONOMOUS LIVE PROXIMITY STATE MACHINE (STUDIO SIM & FUTURE GAMEPLAY)
// ============================================================================

export function createTickNestLiveState(): TickNestLiveState {
  return {
    phase: 'dormant',
    phaseTimeSec: 0,
    phaseProgress01: 0,
    activeRuptureIndex: 0,
    tickX: 0,
    tickY: 0,
    tickZ: TICK_STUDIO_LAND_Z,
    leapStartZ: TICK_STUDIO_LAND_Z,
    leapTargetZ: TICK_STUDIO_RUNNER_Z,
    sprintPhase: 0,
    blastOriginZ: TICK_STUDIO_RUNNER_Z,
    blastOriginY: 1.12,
    justRupturedThisStep: false,
    justDetonatedThisStep: false,
    spawnCount: 0,
    detonationCount: 0,
  };
}

export function stepTickNestLiveState(
  state: TickNestLiveState,
  runnerZ: number,
  dt: number,
  config: TickNestProximityConfig = TICK_NEST_PROXIMITY_DEFAULTS
): void {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  state.justRupturedThisStep = false;
  state.justDetonatedThisStep = false;
  state.phaseTimeSec += safeDt;

  const distFromNest = Math.abs(runnerZ);

  switch (state.phase) {
    case 'dormant': {
      state.phaseProgress01 = (state.phaseTimeSec / TICK_NEST_ANIM_DURATIONS.dormant_idle) % 1;
      if (distFromNest <= config.detectRangeM) {
        state.phase = 'inflating';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
      }
      break;
    }
    case 'inflating': {
      state.phaseProgress01 = clamp01(state.phaseTimeSec / config.inflateDurationSec);
      if (state.phaseTimeSec >= config.inflateDurationSec) {
        state.phase = 'rupturing';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
        state.justRupturedThisStep = true;
        state.spawnCount++;
      }
      break;
    }
    case 'rupturing': {
      state.phaseProgress01 = clamp01(state.phaseTimeSec / config.popDurationSec);
      if (state.phaseTimeSec >= config.popDurationSec) {
        state.phase = 'skittering';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
        state.tickZ = TICK_STUDIO_LAND_Z;
        state.tickY = 0;
        state.sprintPhase = 0;
      }
      break;
    }
    case 'skittering': {
      const targetZ = Math.max(TICK_STUDIO_LAND_Z + 0.5, runnerZ);
      const remaining = targetZ - state.tickZ;
      const stepDist = config.tickSprintSpeedMps * safeDt;
      state.tickZ += Math.min(remaining, stepDist);
      state.sprintPhase = (state.sprintPhase + safeDt / TICK_NEST_ANIM_DURATIONS.tick_skitter) % 1;
      state.phaseProgress01 = state.sprintPhase;

      if (targetZ - state.tickZ <= config.jumpTriggerDistM) {
        state.phase = 'coiling';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
        state.leapStartZ = state.tickZ;
        state.leapTargetZ = Math.max(state.tickZ + 0.65, targetZ - 0.18);
      }
      break;
    }
    case 'coiling': {
      state.phaseProgress01 = clamp01(state.phaseTimeSec / config.coilDurationSec);
      state.leapTargetZ = Math.max(state.leapStartZ + 0.65, runnerZ - 0.18);
      if (state.phaseTimeSec >= config.coilDurationSec) {
        state.phase = 'leaping';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
      }
      break;
    }
    case 'leaping': {
      state.phaseProgress01 = clamp01(state.phaseTimeSec / config.leapDurationSec);
      if (state.phaseTimeSec >= config.leapDurationSec) {
        state.phase = 'exploding';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
        state.blastOriginZ = state.leapTargetZ;
        state.blastOriginY = 1.12;
        state.justDetonatedThisStep = true;
        state.detonationCount++;
      }
      break;
    }
    case 'exploding': {
      state.phaseProgress01 = clamp01(state.phaseTimeSec / config.blastDurationSec);
      if (state.phaseTimeSec >= config.blastDurationSec) {
        state.phase = 'cooldown';
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
      }
      break;
    }
    case 'cooldown': {
      state.phaseProgress01 = clamp01(state.phaseTimeSec / config.spawnCooldownSec);
      if (state.phaseTimeSec >= config.spawnCooldownSec) {
        // Alternate front-facing rupture sacs (0 <-> 1) for living variety!
        state.activeRuptureIndex = state.activeRuptureIndex === 0 ? 1 : 0;
        if (distFromNest <= config.disengageRangeM && distFromNest <= config.detectRangeM) {
          state.phase = 'inflating';
        } else {
          state.phase = 'dormant';
        }
        state.phaseTimeSec = 0;
        state.phaseProgress01 = 0;
      }
      break;
    }
    case 'destroyed':
    default:
      state.phaseProgress01 = 1;
      break;
  }
}

export function applyTickNestLiveState(
  nestRig: TickNestRig,
  tickRig: SporeTickRig,
  blastVfx: SporeTickBlastVfxRig,
  state: TickNestLiveState,
  idleTimeSec: number,
  mountMode: TickNestMountMode = 'ground'
): TickNestAnimSnapshot {
  const idx = state.activeRuptureIndex;
  const perRupture01 = [0, 0, 0];
  const perRuptureInflate = [0, 0, 0];
  const perRupturePop01 = [0, 0, 0];
  const perRuptureRegrow01 = [0, 0, 0];

  let phaseLabel = 'PROXIMITY ARMED // STANDBY FOR RUNNER';
  let activeSacInflate01 = 0;
  let activeRupture01 = 0;
  let tickVisible = false;
  let tickZ = state.tickZ;
  let tickY = 0;
  let groundedLegCount = 0;
  let detonateCharge01 = 0;
  let blast01 = 0;
  let clipRef: TickNestAnimClip = 'dormant_idle';

  const nestPose: TickNestPoseOverrides = {
    perRupture01,
    perRuptureInflate,
    perRupturePop01,
    perRuptureRegrow01,
    perPodSwell: computeAmbientPodSwells(idleTimeSec, 0.1),
    glowIntensity01: 1.0,
    destroyed01: 0,
    embryoWriggleRad: idleTimeSec * 1.6,
  };

  if (state.phase === 'dormant') {
    clipRef = 'dormant_idle';
    phaseLabel = 'DORMANT // RUNNER OUTSIDE 12.0M DETECTION RING';
    applyTickNestPose(nestRig, nestPose);
    tickRig.root.visible = false;
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (state.phase === 'inflating') {
    clipRef = 'sac_inflate_pop';
    const u = state.phaseProgress01;
    const tremor = Math.sin(u * Math.PI * 10) * 0.075 * u;
    activeSacInflate01 = clamp(easeOutCubic(u) * 1.08 + tremor, 0, 1.15);
    perRuptureInflate[idx] = activeSacInflate01;
    nestPose.perPodSwell = computeAmbientPodSwells(idleTimeSec, 0.72, idx, activeSacInflate01);
    nestPose.glowIntensity01 = 1.04 + u * 0.26;
    phaseLabel = `RUNNER DETECTED // SAC #${idx + 1} INFLATING TO BURST`;
    applyTickNestPose(nestRig, nestPose);
    tickRig.root.visible = false;
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (state.phase === 'rupturing') {
    clipRef = 'sac_inflate_pop';
    const u = state.phaseProgress01;
    activeRupture01 = clamp01(easeOutBack(remap(u, 0.0, 0.28)));
    perRupture01[idx] = activeRupture01;
    perRupturePop01[idx] = remap(u, 0.0, 0.78);
    nestPose.perPodSwell = computeAmbientPodSwells(idleTimeSec, 0.45);
    nestPose.glowIntensity01 = 1.22;
    phaseLabel = `SAC #${idx + 1} RUPTURED // SPORE-TICK POPPING OUT!`;
    applyTickNestPose(nestRig, nestPose);

    const res = applyTickPopOutPose(nestRig, tickRig, idx, u, mountMode, TICK_STUDIO_LAND_Z);
    tickVisible = true;
    tickZ = res.tickZ;
    tickY = res.tickY;
    groundedLegCount = res.groundedCount;
    detonateCharge01 = 0.2;
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (state.phase === 'skittering') {
    clipRef = 'tick_skitter';
    activeRupture01 = 0.85;
    perRupture01[idx] = activeRupture01;
    nestPose.perPodSwell = computeAmbientPodSwells(idleTimeSec, 0.3);
    applyTickNestPose(nestRig, nestPose);

    tickRig.root.visible = true;
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.position.set(0, 0, state.tickZ);
    tickRig.root.rotation.set(0, 0, 0);
    const sk = buildTripodSkitterPose(tickRig, state.sprintPhase, 1.08, 0.26);
    applySporeTickPose(tickRig, sk.pose);
    tickVisible = true;
    tickZ = state.tickZ;
    tickY = 0;
    groundedLegCount = sk.groundedCount;
    detonateCharge01 = 0.26;
    phaseLabel = 'SPORE-TICK CHASE // RAPID 6-LEG SKITTER TOWARD RUNNER';
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (state.phase === 'coiling') {
    clipRef = 'tick_jump_explode';
    activeRupture01 = 0.65;
    perRupture01[idx] = activeRupture01;
    applyTickNestPose(nestRig, nestPose);

    const st = buildCoilAndLeapState(
      tickRig,
      'coil',
      state.phaseProgress01,
      state.leapStartZ,
      state.leapTargetZ,
      idleTimeSec
    );
    tickRig.root.visible = true;
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.position.set(st.worldX, st.worldY, st.worldZ);
    tickRig.root.rotation.set(st.rootPitch, 0, 0);
    applySporeTickPose(tickRig, st.pose);
    tickVisible = true;
    tickZ = st.worldZ;
    tickY = st.worldY;
    groundedLegCount = st.groundedCount;
    detonateCharge01 = st.detonateCharge01;
    phaseLabel = 'JUMP RANGE REACHED // POUNCE COIL & OVERCHARGE';
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (state.phase === 'leaping') {
    clipRef = 'tick_jump_explode';
    activeRupture01 = 0.5;
    perRupture01[idx] = activeRupture01;
    applyTickNestPose(nestRig, nestPose);

    const st = buildCoilAndLeapState(
      tickRig,
      'leap',
      state.phaseProgress01,
      state.leapStartZ,
      state.leapTargetZ,
      idleTimeSec
    );
    tickRig.root.visible = true;
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.position.set(st.worldX, st.worldY, st.worldZ);
    tickRig.root.rotation.set(st.rootPitch, 0, 0);
    applySporeTickPose(tickRig, st.pose);
    tickVisible = true;
    tickZ = st.worldZ;
    tickY = st.worldY;
    groundedLegCount = 0;
    detonateCharge01 = st.detonateCharge01;
    phaseLabel = 'AIRBORNE HOMING LEAP // DETONATION IMMINENT!';
    applySporeTickBlastVfx(blastVfx, 0);
  } else if (state.phase === 'exploding') {
    clipRef = 'tick_jump_explode';
    blast01 = state.phaseProgress01;
    activeRupture01 = lerp(0.5, 0.2, blast01);
    perRupture01[idx] = activeRupture01;
    perRuptureRegrow01[idx] = blast01 * 0.45;
    applyTickNestPose(nestRig, nestPose);

    tickRig.root.visible = false;
    tickVisible = false;
    tickZ = state.blastOriginZ;
    tickY = state.blastOriginY;
    detonateCharge01 = 1.0;
    phaseLabel = 'VOLATILE SPORE DETONATION // RUNNER IMPACT!';
    _tmpBlastPos.set(0, state.blastOriginY, state.blastOriginZ);
    applySporeTickBlastVfx(blastVfx, blast01, _tmpBlastPos);
  } else {
    // cooldown
    clipRef = 'dormant_idle';
    const regrow = smoothstep(state.phaseProgress01);
    activeRupture01 = lerp(0.2, 0.0, regrow);
    perRupture01[idx] = activeRupture01;
    perRuptureRegrow01[idx] = regrow;
    applyTickNestPose(nestRig, nestPose);
    tickRig.root.visible = false;
    applySporeTickBlastVfx(blastVfx, 0);
    phaseLabel = 'BROOD SAC REGROWING // PREPARING NEXT SPAWN';
  }

  return {
    clip: clipRef,
    progress01: state.phaseProgress01,
    phaseLabel,
    statePhase: state.phase,
    activeRuptureIndex: idx,
    activeSacInflate01,
    activeRupture01,
    tickVisible,
    tickZ,
    tickY,
    groundedLegCount,
    detonateCharge01,
    blast01,
  };
}

// ============================================================================
// LIVE IN-WORLD POSE ADAPTERS (USED BY WorldRenderer FOR STREAMED NESTS & TICKS)
// ============================================================================

export interface TickNestWorldPoseParams {
  mode: 'dormant' | 'inflating' | 'rupturing' | 'cooldown' | 'destroyed';
  phaseProgress: number;
  activeRuptureIndex: number;
  timeSec: number;
  phaseSeed: number;
  hitFlash: number;
  stunTimer: number;
}

export function applyTickNestWorldPose(nestRig: TickNestRig, opts: TickNestWorldPoseParams): void {
  const tSec = opts.timeSec + opts.phaseSeed;
  const idx = clamp(opts.activeRuptureIndex, 0, nestRig.rupturePods.length - 1);
  const perRupture01 = [0, 0, 0];
  const perRuptureInflate = [0, 0, 0];
  const perRupturePop01 = [0, 0, 0];
  const perRuptureRegrow01 = [0, 0, 0];
  const p = clamp01(opts.phaseProgress);
  const hitBoost = opts.hitFlash > 0 ? 1.45 : 1.0;

  if (opts.mode === 'destroyed') {
    const collapseU = easeOutCubic(remap(p, 0.0, 0.72));
    const popU = remap(p, 0.0, 0.55);
    const shudder = p < 0.3 ? Math.sin(p * Math.PI * 34) * 0.06 * (1 - p / 0.3) : 0;
    applyTickNestPose(nestRig, {
      perRupture01: [collapseU * 0.65, collapseU * 0.55, collapseU * 0.45],
      perRupturePop01: [popU, clamp01(popU - 0.08), clamp01(popU - 0.16)],
      perPodSwell: computeAmbientPodSwells(tSec, 0).map((s) => s * (1 - collapseU) + shudder * 4),
      glowIntensity01: Math.max(0.03, (1 - collapseU * 0.96) * hitBoost),
      destroyed01: collapseU,
      embryoWriggleRad: 0,
    });
    return;
  }

  if (opts.mode === 'inflating') {
    const tremor = Math.sin(p * Math.PI * 10 + tSec * 12) * 0.075 * p;
    const inf = clamp(easeOutCubic(p) * 1.1 + tremor, 0, 1.18);
    perRuptureInflate[idx] = inf;
    applyTickNestPose(nestRig, {
      perRupture01,
      perRuptureInflate,
      perRupturePop01,
      perRuptureRegrow01,
      perPodSwell: computeAmbientPodSwells(tSec, 0.72, idx, inf),
      glowIntensity01: (1.04 + p * 0.28) * hitBoost,
      destroyed01: 0,
      embryoWriggleRad: tSec * 2.4,
    });
  } else if (opts.mode === 'rupturing') {
    perRupture01[idx] = clamp01(easeOutBack(remap(p, 0.0, 0.32)));
    perRupturePop01[idx] = remap(p, 0.0, 0.85);
    applyTickNestPose(nestRig, {
      perRupture01,
      perRuptureInflate,
      perRupturePop01,
      perRuptureRegrow01,
      perPodSwell: computeAmbientPodSwells(tSec, 0.45),
      glowIntensity01: 1.22 * hitBoost,
      destroyed01: 0,
      embryoWriggleRad: tSec * 2.0,
    });
  } else if (opts.mode === 'cooldown') {
    const regrow = smoothstep(p);
    perRupture01[idx] = lerp(0.85, 0.0, regrow);
    perRuptureRegrow01[idx] = regrow;
    applyTickNestPose(nestRig, {
      perRupture01,
      perRuptureInflate,
      perRupturePop01,
      perRuptureRegrow01,
      perPodSwell: computeAmbientPodSwells(tSec, 0.16),
      glowIntensity01: 0.98 * hitBoost,
      destroyed01: 0,
      embryoWriggleRad: tSec * 1.4,
    });
  } else {
    // dormant living respiration (with subtle stun tremor if hit by Arc Baton)
    const stunVib = opts.stunTimer > 0 ? Math.sin(opts.timeSec * 48) * 0.35 : 0;
    const breath = 0.5 + 0.5 * Math.sin(tSec * 1.8);
    applyTickNestPose(nestRig, {
      perRupture01,
      perRuptureInflate,
      perRupturePop01,
      perRuptureRegrow01,
      perPodSwell: computeAmbientPodSwells(tSec, 0.08).map((s) => s + stunVib),
      glowIntensity01: (0.94 + breath * 0.16) * hitBoost,
      destroyed01: 0,
      embryoWriggleRad: tSec * 1.35,
    });
  }
}

export interface SporeTickWorldPoseParams {
  mode: 'popping' | 'skittering' | 'coiling' | 'leaping' | 'exploding';
  phaseProgress: number;
  sprintPhase: number;
  timeSec: number;
  phaseSeed: number;
  hitFlash: number;
  stunTimer: number;
}

export function applySporeTickWorldPose(tickRig: SporeTickRig, opts: SporeTickWorldPoseParams): void {
  const p = clamp01(opts.phaseProgress);
  const tSec = opts.timeSec + opts.phaseSeed;
  const hitBoost = opts.hitFlash > 0 ? 1.55 : 1.0;

  if (opts.stunTimer > 0 && opts.mode !== 'exploding') {
    const vib = Math.sin(opts.timeSec * 52) * 0.14;
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.rotation.x = 0;
    tickRig.root.rotation.z = vib * 0.5;
    applySporeTickPose(tickRig, {
      abdomenPulse: 0.4,
      detonateCharge01: 0.15,
      fangSpread01: 0.85,
      bodyBobY: -0.05,
      bodyRoll: vib,
      legCurl01: 0.22,
      abdomenEmissiveHex: '#67e8f9',
      abdomenEmissiveBoost: 1.45,
      eyeColorHex: '#67e8f9',
    });
    return;
  }

  if (opts.mode === 'popping') {
    const airU = remap(p, 0.0, 0.78);
    const scale = lerp(0.38, 1.0, easeOutCubic(remap(airU, 0.0, 0.36)));
    tickRig.root.scale.setScalar(scale);
    tickRig.root.rotation.x = lerp(-0.35, 0.06, smoothstep(airU));
    tickRig.root.rotation.z = Math.sin(airU * Math.PI) * 0.12;
    const unfold = easeOutCubic(remap(airU, 0.14, 0.86));
    const squash = p >= 0.78 ? Math.sin(remap(p, 0.78, 1.0) * Math.PI) : 0;
    applySporeTickPose(tickRig, {
      abdomenPulse: 0.35 + squash * 0.3,
      detonateCharge01: 0.2,
      fangSpread01: lerp(0.3, 0.8, unfold),
      bodyBobY: -squash * 0.085,
      legCurl01: p < 0.78 ? lerp(0.75, -0.08, unfold) : 0,
      abdomenEmissiveBoost: 1.2 * hitBoost,
    });
  } else if (opts.mode === 'skittering') {
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.rotation.x = 0;
    tickRig.root.rotation.z = 0;
    const sk = buildTripodSkitterPose(tickRig, opts.sprintPhase, 1.08, 0.24);
    sk.pose.abdomenEmissiveBoost = (sk.pose.abdomenEmissiveBoost ?? 1.2) * hitBoost;
    applySporeTickPose(tickRig, sk.pose);
  } else if (opts.mode === 'coiling') {
    tickRig.root.scale.setScalar(1.0);
    tickRig.root.rotation.x = 0;
    tickRig.root.rotation.z = 0;
    const st = buildCoilAndLeapState(tickRig, 'coil', p, 0, 2.2, tSec);
    st.pose.abdomenEmissiveBoost = (st.pose.abdomenEmissiveBoost ?? 1.6) * hitBoost;
    applySporeTickPose(tickRig, st.pose);
  } else if (opts.mode === 'leaping') {
    tickRig.root.scale.setScalar(1.0);
    const st = buildCoilAndLeapState(tickRig, 'leap', p, 0, 2.2, tSec);
    tickRig.root.rotation.x = st.rootPitch;
    tickRig.root.rotation.z = 0;
    st.pose.abdomenEmissiveBoost = (st.pose.abdomenEmissiveBoost ?? 2.2) * hitBoost;
    applySporeTickPose(tickRig, st.pose);
  }
}
