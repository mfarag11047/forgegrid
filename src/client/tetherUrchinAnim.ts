import * as THREE from 'three';
import {
  applyTetherUrchinState,
  TETHER_URCHIN_CONSTANTS,
  type TetherUrchinRig,
  type TetherUrchinStateOverrides,
} from './tetherUrchinMesh';

/**
 * Pure procedural Three.js animation engine for the Tether-Urchin (`BIO-11B` // "Buoyant Spine-Mine Organism").
 *
 * 100% headless-safe (zero DOM imports) so it can be audited directly in Node and driven deterministically
 * by both the live 60 FPS Animation Studio (`?animInspect=tether_urchin`) and future aquatic biome spawning.
 *
 * Complete 2-Threshold Aquatic Ambush Lifecycle:
 *  - `dormant_idle`: Buoyant underwater current sway, gentle bob, surface periscope snorkel scanning & breathing Bio-Teal eyespots
 *  - `snorkel_retract`: Outer proximity alert -> eyespot flash, snappy telescoping snorkel retraction underwater & sphincter seal
 *  - `armed_wait`: Subsurface armed lurk between outer detect range & inner attack range with tense hydrostatic micro-throbs
 *  - `inflate_burst`: Inner attack range -> explosive pufferfish bladder inflation, 16-plate radial splay, 24-spine cock & 360° spike volley shoot!
 *  - `deflate_recharge`: Post-burst deflation back to compact 1.05m dormant sphere, cooldown recharge pause & cautious snorkel re-emergence
 *  - `full_showcase`: Seamless 12.8s continuous lifecycle loop chaining all 5 phases
 */

export type TetherUrchinAnimClip =
  | 'full_showcase'
  | 'dormant_idle'
  | 'snorkel_retract'
  | 'armed_wait'
  | 'inflate_burst'
  | 'deflate_recharge';

export const TETHER_URCHIN_ANIM_DURATIONS: Record<TetherUrchinAnimClip, number> = {
  full_showcase: 12.8,
  dormant_idle: 4.2,
  snorkel_retract: 1.35,
  armed_wait: 2.6,
  inflate_burst: 2.8,
  deflate_recharge: 3.4,
};

export type TetherUrchinLivePhase =
  | 'dormant'
  | 'retracting'
  | 'armed'
  | 'inflating'
  | 'firing'
  | 'recharging';

export interface TetherUrchinProximityConfig {
  /** Outer proximity range (m) where the Tether-Urchin detects the player and snaps its snorkel underwater */
  detectRangeM: number;
  /** Hysteresis distance (m) where an armed urchin relaxes and re-extends its snorkel */
  disengageRangeM: number;
  /** Inner attack range (m) where the Tether-Urchin inflates like a pufferfish and shoots 360° spikes */
  attackRangeM: number;
  /** Full cooldown duration (s) covering deflation, recharge recovery & snorkel re-emergence */
  rechargeDurationSec: number;
}

export const TETHER_URCHIN_PROXIMITY_DEFAULTS: TetherUrchinProximityConfig = {
  detectRangeM: 9.0,
  disengageRangeM: 11.0,
  attackRangeM: 4.5,
  rechargeDurationSec: 3.4,
};

export interface TetherUrchinAnimSnapshot {
  clip: TetherUrchinAnimClip;
  progress01: number;
  phaseLabel: string;
  statePhase: TetherUrchinLivePhase;
  snorkelExtend01: number;
  inflation01: number;
  spineExtend01: number;
  maxSpineLaunchM: number;
  chargeGlow01: number;
  snorkelHeadYaw: number;
  snorkelTipY: number;
  burstWave01: number;
}

export interface TetherUrchinLiveState {
  phase: TetherUrchinLivePhase;
  phaseTimeSec: number;
  phaseOffset: number;
  /** Normalized progress inside current phase/clip [0..1] */
  phaseProgress01: number;
  /** True on the exact simulation step when the 360° spike volley fires */
  justFiredThisStep: boolean;
  /** Total number of volleys fired (useful for audio/telemetry & tests) */
  volleyCount: number;
  /** Internal flag: whether recharging started from a soft disengage (skipping deflation) */
  reemergeOnly: boolean;
}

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

function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -9 * x);
}

function remap(v: number, inMin: number, inMax: number): number {
  if (inMax <= inMin) return v >= inMax ? 1 : 0;
  return clamp01((v - inMin) / (inMax - inMin));
}

export function getTetherUrchinClipDuration(clip: TetherUrchinAnimClip): number {
  return TETHER_URCHIN_ANIM_DURATIONS[clip];
}

// Stagger offsets so organic marine structures move in living hydrostatic waves rather than robotic lockstep
const BLADDER_STAGGER = [
  0.0, 0.05, 0.02, 0.06, 0.01, 0.055, 0.025, 0.045, // 8 equatorial (lead slightly)
  0.09, 0.12, 0.1, 0.13, 0.095, 0.115, 0.105, 0.125, // 8 polar (trail behind equatorial swell)
] as const;

const PLATE_STAGGER = [
  0.02, 0.05, 0.01, 0.06, 0.03, 0.045, 0.015, 0.055, // 8 upper
  0.04, 0.01, 0.055, 0.025, 0.05, 0.02, 0.06, 0.03, // 8 lower
] as const;

interface EvaluatedFrame {
  pose: TetherUrchinStateOverrides;
  phaseLabel: string;
  statePhase: TetherUrchinLivePhase;
  snorkelExtend01: number;
  inflation01: number;
  spineExtend01: number;
  maxSpineLaunchM: number;
  chargeGlow01: number;
  snorkelHeadYaw: number;
  burstWave01: number;
}

// =========================================================================
// 1. DORMANT IDLE (BUOYANT DRIFT & SURFACE SNORKEL PERISCOPE SCAN)
// =========================================================================

function evalDormantIdle(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const cycle = ((pRaw % 1) + 1) % 1;
  const twoPi = cycle * Math.PI * 2;

  // Lazy underwater figure-8 drift moored on the braided kelp-vine tether
  const swayX = Math.sin(twoPi) * 0.068;
  const swayZ = Math.sin(twoPi * 2) * 0.034;
  const bobY = Math.sin(twoPi + 0.5) * 0.036;

  // Periscope head smoothly sweeps left & right above the waterline scanning for prey
  const snorkelHeadYaw = Math.sin(twoPi) * 0.54 + Math.sin(twoPi * 2 + 0.7) * 0.12;
  const snorkelHeadPitch = Math.cos(twoPi) * 0.09;
  const snorkelBendX = Math.sin(twoPi - 0.6) * 0.16;
  const snorkelBendZ = Math.cos(twoPi - 0.4) * 0.14;
  const eyePulse = 0.88 + 0.18 * (0.5 + 0.5 * Math.sin(twoPi * 2));

  return {
    phaseLabel: 'DORMANT BUOYANT DRIFT // SURFACE SNORKEL PERISCOPE SCAN',
    statePhase: 'dormant',
    snorkelExtend01: 1.0,
    inflation01: 0.0,
    spineExtend01: 0.0,
    maxSpineLaunchM: 0.0,
    chargeGlow01: 0.04,
    snorkelHeadYaw,
    burstWave01: 0.0,
    pose: {
      snorkelExtend01: 1.0,
      inflation01: 0.0,
      spineExtend01: 0.0,
      spineLaunchOffsetM: 0.0,
      chargeGlow01: 0.04,
      swayX,
      swayZ,
      bobY,
      snorkelBendX,
      snorkelBendZ,
      snorkelHeadYaw,
      snorkelHeadPitch,
      snorkelEyeGlow01: eyePulse,
      aperturePinch01: 0.0,
      bodyPitch: Math.cos(twoPi) * 0.025,
      bodyRoll: Math.sin(twoPi) * 0.03,
      bodyYaw: Math.sin(twoPi * 0.5) * 0.04,
      bodySquashXZ: 1.0,
      bodySquashY: 1.0,
      veinGlow01: 0.78 + 0.12 * Math.sin(twoPi),
      burstWave01: 0.0,
      retractBubble01: 0.0,
      ripplePhase: idleTimeSec + cycle * TETHER_URCHIN_ANIM_DURATIONS.dormant_idle,
    },
  };
}

// =========================================================================
// 2. SNORKEL RETRACT (OUTER PROXIMITY ALERT -> RAPID SNORKEL SNAP-PULL!)
// =========================================================================

function evalSnorkelRetract(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);
  const dur = TETHER_URCHIN_ANIM_DURATIONS.snorkel_retract;

  let snorkelExtend01 = 1.0;
  let snorkelHeadYaw = 0.0;
  let snorkelHeadPitch = 0.0;
  let snorkelBendX = 0.0;
  let snorkelBendZ = 0.0;
  let eyeGlow = 1.0;
  let aperturePinch01 = 0.0;
  let bobY = 0.0;
  let bodySquashXZ = 1.0;
  let bodySquashY = 1.0;
  let swayX = 0.0;
  let swayZ = 0.0;
  let chargeGlow01 = 0.05;
  let retractBubble01 = 0.0;
  let phaseLabel = 'OUTER PROXIMITY DETECTED // SNORKEL EYESPOT ALERT PING';

  if (p < 0.22) {
    // Stage 1: Prey vibration detected! Snorkel head snaps upright & eyespots flash bright cyan-white
    const u = remap(p, 0.0, 0.22);
    const snap = easeOutCubic(u);
    snorkelExtend01 = lerp(1.0, 1.0, snap);
    snorkelHeadPitch = lerp(0.0, -0.22, snap);
    snorkelHeadYaw = Math.sin(u * Math.PI * 3.0) * 0.14 * (1 - u);
    snorkelBendX = lerp(0.08, -0.18, snap);
    eyeGlow = lerp(1.0, 1.8, Math.sin(u * Math.PI * 0.85));
    bobY = lerp(0.0, 0.032, snap);
    bodySquashXZ = lerp(1.0, 0.97, snap);
    bodySquashY = lerp(1.0, 1.035, snap);
    chargeGlow01 = lerp(0.05, 0.14, snap);
  } else if (p < 0.72) {
    // Stage 2: Rapid telescoping snap-pull underwater into the top muscular sphincter!
    const u = remap(p, 0.22, 0.72);
    // Snappy inward gulp acceleration
    const retractCurve = easeInCubic(u) * 0.45 + smoothstep(u) * 0.55;
    snorkelExtend01 = clamp01(1.0 - retractCurve);
    snorkelHeadPitch = lerp(-0.22, 0.15, u);
    snorkelBendX = lerp(-0.18, 0.0, u);
    eyeGlow = lerp(1.75, 0.5, u);
    aperturePinch01 = smoothstep(remap(u, 0.48, 1.0));
    // Downward hydrostatic recoil as the stalk zips inward
    bobY = lerp(0.032, -0.095, easeOutCubic(u));
    bodySquashXZ = 1.0 + Math.sin(u * Math.PI) * 0.055;
    bodySquashY = 1.0 - Math.sin(u * Math.PI) * 0.065;
    swayX = Math.sin(u * Math.PI * 6.0) * 0.018 * (1 - u * 0.5);
    chargeGlow01 = lerp(0.14, 0.22, u);
    retractBubble01 = remap(u, 0.18, 1.0);
    phaseLabel = 'SNORKEL RETRACTING // RAPID SUBSURFACE PULL-DOWN';
  } else {
    // Stage 3: Sphincter pinches shut, orb settles into tense armed subsurface crouch
    const u = remap(p, 0.72, 1.0);
    const settle = smoothstep(u);
    snorkelExtend01 = 0.0;
    eyeGlow = 0.2;
    aperturePinch01 = 1.0;
    bobY = lerp(-0.095, -0.055, settle);
    bodySquashXZ = lerp(1.02, 1.0, settle);
    bodySquashY = lerp(0.98, 1.0, settle);
    swayX = Math.sin(u * Math.PI * 8.0) * 0.008;
    swayZ = Math.cos(u * Math.PI * 6.0) * 0.006;
    chargeGlow01 = lerp(0.22, 0.15, settle);
    retractBubble01 = clamp01(1.0 - u * 0.25);
    phaseLabel = 'SPHINCTER SEALED // SUBSURFACE AMBUSH ARMED';
  }

  return {
    phaseLabel,
    statePhase: 'retracting',
    snorkelExtend01,
    inflation01: 0.0,
    spineExtend01: 0.0,
    maxSpineLaunchM: 0.0,
    chargeGlow01,
    snorkelHeadYaw,
    burstWave01: 0.0,
    pose: {
      snorkelExtend01,
      inflation01: 0.0,
      spineExtend01: 0.0,
      spineLaunchOffsetM: 0.0,
      chargeGlow01,
      swayX,
      swayZ,
      bobY,
      snorkelBendX,
      snorkelBendZ,
      snorkelHeadYaw,
      snorkelHeadPitch,
      snorkelEyeGlow01: eyeGlow,
      aperturePinch01,
      bodyPitch: Math.sin(p * Math.PI) * 0.04,
      bodyRoll: swayX * 0.6,
      bodyYaw: 0,
      bodySquashXZ,
      bodySquashY,
      veinGlow01: 0.85,
      burstWave01: 0.0,
      retractBubble01: retractBubble01 < 0.99 ? retractBubble01 : 0.0,
      ripplePhase: idleTimeSec + p * dur,
    },
  };
}

// =========================================================================
// 3. ARMED WAIT (SUBSURFACE LURK BETWEEN OUTER DETECT & INNER ATTACK RANGE)
// =========================================================================

function evalArmedWait(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const cycle = ((pRaw % 1) + 1) % 1;
  const twoPi = cycle * Math.PI * 2;

  // Sinister low-amplitude hydrostatic heartbeat priming below the surface
  const throb = Math.pow(0.5 + 0.5 * Math.sin(twoPi * 2), 2.2);
  const microInf = 0.02 + throb * 0.075;
  const tremorX = Math.sin(twoPi * 7) * 0.008 * (0.4 + throb * 0.6);
  const tremorZ = Math.cos(twoPi * 5) * 0.006 * (0.4 + throb * 0.6);
  const bobY = -0.055 + Math.sin(twoPi) * 0.018;
  const chargeGlow01 = 0.14 + throb * 0.22;

  const perBladderInflate: number[] = [];
  for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) {
    // Keep bladders barely peeking through dark seams on the peak heartbeat pulse
    const localPulse = 0.5 + 0.5 * Math.sin(twoPi * 2 - BLADDER_STAGGER[i] * 8.0);
    perBladderInflate.push(0.01 + localPulse * 0.07);
  }

  return {
    phaseLabel: 'ARMED SUBSURFACE WAIT // HYDROSTATIC PRESSURE PRIMED',
    statePhase: 'armed',
    snorkelExtend01: 0.0,
    inflation01: microInf,
    spineExtend01: 0.0,
    maxSpineLaunchM: 0.0,
    chargeGlow01,
    snorkelHeadYaw: 0.0,
    burstWave01: 0.0,
    pose: {
      snorkelExtend01: 0.0,
      inflation01: microInf,
      perBladderInflate,
      spineExtend01: 0.0,
      spineLaunchOffsetM: 0.0,
      chargeGlow01,
      swayX: Math.sin(twoPi) * 0.02 + tremorX,
      swayZ: Math.cos(twoPi) * 0.015 + tremorZ,
      bobY,
      aperturePinch01: 1.0,
      bodyPitch: tremorZ * 1.4,
      bodyRoll: -tremorX * 1.4,
      bodyYaw: Math.sin(twoPi) * 0.03,
      bodySquashXZ: 1.0 + throb * 0.025,
      bodySquashY: 1.0 - throb * 0.018,
      veinGlow01: 0.88 + throb * 0.12,
      burstWave01: 0.0,
      retractBubble01: 0.0,
      ripplePhase: idleTimeSec + cycle * TETHER_URCHIN_ANIM_DURATIONS.armed_wait,
    },
  };
}

// =========================================================================
// 4. INFLATE & 360° SPIKE VOLLEY SHOOT (INNER ATTACK RANGE)
// =========================================================================

function evalInflateBurst(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);
  const dur = TETHER_URCHIN_ANIM_DURATIONS.inflate_burst;

  let inflation01 = 0.0;
  let spineExtend01 = 0.0;
  let maxSpineLaunchM = 0.0;
  let chargeGlow01 = 0.15;
  let bobY = -0.055;
  let bodySquashXZ = 1.0;
  let bodySquashY = 1.0;
  let swayX = 0.0;
  let swayZ = 0.0;
  let burstWave01 = 0.0;
  let statePhase: TetherUrchinLivePhase = 'inflating';
  let phaseLabel = 'STAGE 1 // PUFFER-MINE HYDROSTATIC INFLATION';

  const perBladderInflate: number[] = [];
  const perPlateExpand: number[] = [];
  const perEqExpand: number[] = [];
  const perSpineExtend: number[] = [];
  const perSpineLaunchOffsetM: number[] = [];
  const perSpineScaleFade: number[] = [];

  if (p < 0.44) {
    // Stage 1: Explosive pufferfish inflation + plates splay outward + spines cock out of craters
    const u = remap(p, 0.0, 0.44);
    const swell = easeOutCubic(u);
    inflation01 = lerp(0.04, 1.08, swell);
    chargeGlow01 = lerp(0.18, 0.96, swell);
    bobY = lerp(-0.055, 0.095, swell); // surges upward taut against the kelp-vine mooring!
    const vib = Math.sin(u * Math.PI * 16.0) * 0.014 * u;
    swayX = vib;
    swayZ = Math.cos(u * Math.PI * 13.0) * 0.011 * u;
    bodySquashXZ = 1.0 + swell * 0.05;
    bodySquashY = 1.0 + swell * 0.03;

    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) {
      const st = BLADDER_STAGGER[i];
      const localU = easeOutCubic(remap(u, st * 0.9, 0.86 + st * 0.9));
      perBladderInflate.push(lerp(0.03, 1.08, localU));
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) {
      const st = PLATE_STAGGER[i];
      const localU = easeOutCubic(remap(u, st * 0.8, 0.92 + st * 0.5));
      perPlateExpand.push(lerp(0.03, 1.05, localU));
    }
    for (let i = 0; i < 8; i++) {
      const localU = easeOutCubic(remap(u, (i % 2) * 0.03, 0.94));
      perEqExpand.push(lerp(0.03, 1.06, localU));
    }

    // Spines ratchet rapidly out of their dark circular pore craters during the second half of inflation!
    const spineMaster = smoothstep(remap(p, 0.18, 0.44));
    spineExtend01 = spineMaster;
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SPINE_COUNT; i++) {
      const bandDelay = i >= 8 && i < 16 ? 0.0 : 0.05; // equatorial spines lead slightly
      const spU = easeOutCubic(remap(p, 0.18 + bandDelay, 0.42 + bandDelay * 0.4));
      perSpineExtend.push(spU);
      perSpineLaunchOffsetM.push(0.0);
      perSpineScaleFade.push(1.0);
    }

    if (p >= 0.22) {
      phaseLabel = 'STAGE 2 // 24 BARBED VENOM SPINES COCKING OUT OF PORES';
    }
  } else if (p < 0.52) {
    // Stage 2: Peak hydrostatic tension hold right before 360° detonation!
    const u = remap(p, 0.44, 0.52);
    const shudder = Math.sin(u * Math.PI * 10.0);
    inflation01 = 1.08 + shudder * 0.04;
    spineExtend01 = 1.0;
    chargeGlow01 = 1.0;
    bobY = 0.1 + shudder * 0.012;
    swayX = shudder * 0.018;
    swayZ = Math.cos(u * Math.PI * 9.0) * 0.015;
    bodySquashXZ = 1.06 + shudder * 0.022;
    bodySquashY = 1.03 - shudder * 0.022;

    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) {
      perBladderInflate.push(1.1 + shudder * 0.04);
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) {
      perPlateExpand.push(1.07 + shudder * 0.02);
    }
    for (let i = 0; i < 8; i++) {
      perEqExpand.push(1.08 + shudder * 0.02);
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SPINE_COUNT; i++) {
      perSpineExtend.push(1.0);
      perSpineLaunchOffsetM.push(0.0);
      perSpineScaleFade.push(1.0);
    }
    phaseLabel = 'PEAK PRESSURE LOCK // PRE-DISCHARGE HYDROSTATIC SHUDDER';
  } else if (p < 0.9) {
    // Stage 3: EXPLOSIVE 360° SPIKE VOLLEY DISCHARGE!
    statePhase = 'firing';
    const u = remap(p, 0.52, 0.9);
    const recoilSnap = easeOutExpo(remap(u, 0.0, 0.35));
    const dampedBounce = Math.sin(u * Math.PI * 3.5) * Math.exp(-u * 4.2) * 0.07;

    // Rapid hydrostatic squeeze kicks all 24 quills outward & deflates pressure sharply from 1.08 -> 0.50
    inflation01 = clamp(lerp(1.08, 0.5, recoilSnap) + dampedBounce, 0.42, 1.15);
    chargeGlow01 = lerp(1.0, 0.46, easeOutCubic(u));
    bobY = lerp(0.1, -0.06, recoilSnap) + dampedBounce * 0.35;
    bodySquashXZ = 1.0 - Math.sin(remap(u, 0, 0.25) * Math.PI) * 0.11;
    bodySquashY = 1.0 + Math.sin(remap(u, 0, 0.25) * Math.PI) * 0.1;
    swayX = Math.sin(u * Math.PI * 5.0) * 0.028 * (1 - u);
    swayZ = Math.cos(u * Math.PI * 4.0) * 0.02 * (1 - u);
    burstWave01 = remap(u, 0.0, 0.72);

    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) {
      perBladderInflate.push(inflation01);
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) {
      perPlateExpand.push(lerp(1.06, 0.52, recoilSnap));
    }
    for (let i = 0; i < 8; i++) {
      perEqExpand.push(lerp(1.08, 0.52, recoilSnap));
    }

    // Launch all 24 spines radially 360° outward with fast initial velocity & underwater drag deceleration!
    let maxDist = 0;
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SPINE_COUNT; i++) {
      const isEq = i >= 8 && i < 16;
      const delay = isEq ? 0.0 : 0.045;
      const flyU = remap(u, delay, 0.96);
      // Fast underwater ballistic exit decelerating smoothly out to 3.4m (eq) / 2.95m (upper/lower)
      const reach = isEq ? 3.4 : 2.95;
      const dist = easeOutExpo(flyU) * reach;
      if (dist > maxDist) maxDist = dist;

      // Smooth fade/taper out at end of underwater range so expended spines vanish cleanly
      const fade = 1.0 - smoothstep(remap(flyU, 0.72, 1.0));
      perSpineExtend.push(fade > 0.01 ? 1.0 : 0.0);
      perSpineLaunchOffsetM.push(dist);
      perSpineScaleFade.push(fade);
    }
    maxSpineLaunchM = maxDist;
    spineExtend01 = maxDist > 0.01 && u < 0.85 ? 1.0 : 0.0;
    phaseLabel = '360° SPIKE VOLLEY DISCHARGE // 24 BARBED VENOM QUILLS LAUNCHED';
  } else {
    // Stage 4: Post-burst exhausted recoil slump (leads seamlessly into deflate_recharge!)
    statePhase = 'firing';
    const u = remap(p, 0.9, 1.0);
    inflation01 = lerp(0.5, 0.46, smoothstep(u));
    spineExtend01 = 0.0;
    maxSpineLaunchM = 0.0;
    chargeGlow01 = lerp(0.46, 0.42, smoothstep(u));
    bobY = lerp(-0.06, -0.05, smoothstep(u));

    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) {
      perBladderInflate.push(inflation01);
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) {
      perPlateExpand.push(inflation01);
    }
    for (let i = 0; i < 8; i++) {
      perEqExpand.push(inflation01);
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SPINE_COUNT; i++) {
      perSpineExtend.push(0.0);
      perSpineLaunchOffsetM.push(0.0);
      perSpineScaleFade.push(0.0);
    }
    phaseLabel = 'VOLLEY EXPENDED // HYDROSTATIC PRESSURE DEPLETED';
  }

  return {
    phaseLabel,
    statePhase,
    snorkelExtend01: 0.0,
    inflation01,
    spineExtend01,
    maxSpineLaunchM,
    chargeGlow01,
    snorkelHeadYaw: 0.0,
    burstWave01,
    pose: {
      snorkelExtend01: 0.0,
      inflation01,
      perBladderInflate,
      perPlateExpand,
      perEqExpand,
      spineExtend01,
      perSpineExtend,
      perSpineLaunchOffsetM,
      perSpineScaleFade,
      chargeGlow01,
      swayX,
      swayZ,
      bobY,
      aperturePinch01: 1.0,
      bodyPitch: swayZ * 1.2,
      bodyRoll: -swayX * 1.2,
      bodyYaw: 0,
      bodySquashXZ,
      bodySquashY,
      veinGlow01: lerp(1.0, 0.35, remap(p, 0.52, 1.0)),
      burstWave01,
      retractBubble01: 0.0,
      ripplePhase: idleTimeSec + p * dur,
    },
  };
}

// =========================================================================
// 5. DEFLATE & RECHARGE (DEFLATE TO BASE STATE -> COOLDOWN -> SNORKEL RE-EMERGE)
// =========================================================================

function evalDeflateRecharge(
  pRaw: number,
  idleTimeSec: number,
  allowSnorkelReemerge = true
): EvaluatedFrame {
  const p = clamp01(pRaw);
  const dur = TETHER_URCHIN_ANIM_DURATIONS.deflate_recharge;

  let inflation01 = 0.0;
  let chargeGlow01 = 0.04;
  let snorkelExtend01 = 0.0;
  let aperturePinch01 = 1.0;
  let eyeGlow = 0.2;
  let veinGlow01 = 0.2;
  let bobY = -0.05;
  let swayX = Math.sin(p * Math.PI * 2) * 0.032;
  let swayZ = Math.cos(p * Math.PI * 2) * 0.018;
  let snorkelHeadYaw = 0.0;
  let phaseLabel = 'DEFLATING // CHITIN SHELL PLATES RESEALING TO BASE STATE';

  const perBladderInflate: number[] = [];
  const perPlateExpand: number[] = [];
  const perEqExpand: number[] = [];

  if (p < 0.42) {
    // Stage 1: Smooth deflation & dark slate-blue chitin plate re-locking back to compact 1.05m orb
    const u = remap(p, 0.0, 0.42);
    const deflate = smoothstep(u);
    inflation01 = lerp(0.46, 0.0, deflate);
    chargeGlow01 = lerp(0.42, 0.02, deflate);
    veinGlow01 = lerp(0.32, 0.06, deflate);
    bobY = lerp(-0.05, -0.075, Math.sin(u * Math.PI * 0.85));

    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) {
      const localU = smoothstep(remap(u, BLADDER_STAGGER[i] * 0.6, 0.92 + BLADDER_STAGGER[i] * 0.5));
      perBladderInflate.push(lerp(0.46, 0.0, localU));
    }
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) {
      const localU = smoothstep(remap(u, PLATE_STAGGER[i] * 0.5, 1.0));
      perPlateExpand.push(lerp(0.46, 0.0, localU));
    }
    for (let i = 0; i < 8; i++) {
      perEqExpand.push(lerp(0.46, 0.0, deflate));
    }
  } else if (p < 0.7) {
    // Stage 2: Compact base-state recharge recovery underwater (safe cooldown window)
    const u = remap(p, 0.42, 0.7);
    inflation01 = 0.0;
    chargeGlow01 = 0.03;
    veinGlow01 = lerp(0.06, 0.58, smoothstep(u));
    bobY = lerp(-0.072, -0.02, smoothstep(u));
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) perBladderInflate.push(0.0);
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) perPlateExpand.push(0.0);
    for (let i = 0; i < 8; i++) perEqExpand.push(0.0);
    phaseLabel = 'BASE-STATE RECHARGE // REBUILDING HYDROSTATIC PRESSURE';
  } else {
    // Stage 3: Sphincter relaxes & breathing snorkel cautiously re-emerges above waterline
    const u = remap(p, 0.7, 1.0);
    const rise = smoothstep(u);
    inflation01 = 0.0;
    chargeGlow01 = 0.04;
    veinGlow01 = lerp(0.58, 0.78, rise);
    bobY = lerp(-0.02, 0.0, rise);
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.BLADDER_SAC_COUNT; i++) perBladderInflate.push(0.0);
    for (let i = 0; i < TETHER_URCHIN_CONSTANTS.SHELL_PLATE_COUNT; i++) perPlateExpand.push(0.0);
    for (let i = 0; i < 8; i++) perEqExpand.push(0.0);

    if (allowSnorkelReemerge) {
      aperturePinch01 = 1.0 - smoothstep(remap(u, 0.0, 0.45));
      snorkelExtend01 = easeOutCubic(remap(u, 0.12, 1.0));
      eyeGlow = lerp(0.25, 0.92, smoothstep(remap(u, 0.4, 1.0)));
      snorkelHeadYaw = Math.sin(u * Math.PI) * 0.24;
      phaseLabel = 'RECHARGE COMPLETE // SNORKEL RE-EMERGING ABOVE WATERLINE';
    } else {
      aperturePinch01 = 1.0;
      snorkelExtend01 = 0.0;
      phaseLabel = 'RECHARGE COMPLETE // RE-ARMING SUBSURFACE AMBUSH';
    }
  }

  return {
    phaseLabel,
    statePhase: 'recharging',
    snorkelExtend01,
    inflation01,
    spineExtend01: 0.0,
    maxSpineLaunchM: 0.0,
    chargeGlow01,
    snorkelHeadYaw,
    burstWave01: 0.0,
    pose: {
      snorkelExtend01,
      inflation01,
      perBladderInflate,
      perPlateExpand,
      perEqExpand,
      spineExtend01: 0.0,
      spineLaunchOffsetM: 0.0,
      chargeGlow01,
      swayX,
      swayZ,
      bobY,
      snorkelHeadYaw,
      snorkelEyeGlow01: eyeGlow,
      aperturePinch01,
      bodyPitch: 0,
      bodyRoll: swayX * 0.3,
      bodyYaw: 0,
      bodySquashXZ: 1.0,
      bodySquashY: 1.0,
      veinGlow01,
      burstWave01: 0.0,
      retractBubble01: 0.0,
      ripplePhase: idleTimeSec + p * dur,
    },
  };
}

// =========================================================================
// 6. FULL SHOWCASE (12.8s SEAMLESS END-TO-END AMBUSH LIFECYCLE LOOP)
// =========================================================================

function evalFullShowcase(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = ((pRaw % 1) + 1) % 1;
  if (p < 0.22) {
    return evalDormantIdle(remap(p, 0.0, 0.22), idleTimeSec);
  }
  if (p < 0.33) {
    return evalSnorkelRetract(remap(p, 0.22, 0.33), idleTimeSec);
  }
  if (p < 0.44) {
    return evalArmedWait(remap(p, 0.33, 0.44), idleTimeSec);
  }
  if (p < 0.68) {
    return evalInflateBurst(remap(p, 0.44, 0.68), idleTimeSec);
  }
  return evalDeflateRecharge(remap(p, 0.68, 1.0), idleTimeSec, true);
}

// =========================================================================
// PUBLIC CLIP EVALUATOR & WORLD-READY PROXIMITY STATE MACHINE
// =========================================================================

const _tipWorldTmp = new THREE.Vector3();

function applyAndSnapshot(
  rig: TetherUrchinRig,
  clip: TetherUrchinAnimClip,
  progress01: number,
  frame: EvaluatedFrame
): TetherUrchinAnimSnapshot {
  applyTetherUrchinState(rig, frame.pose);
  rig.root.updateMatrixWorld(true);
  const tipY = rig.snorkelRootPivot.visible
    ? rig.snorkelTipHead.getWorldPosition(_tipWorldTmp).y
    : rig.topApertureGroup.getWorldPosition(_tipWorldTmp).y;

  return {
    clip,
    progress01: clamp01(progress01),
    phaseLabel: frame.phaseLabel,
    statePhase: frame.statePhase,
    snorkelExtend01: frame.snorkelExtend01,
    inflation01: frame.inflation01,
    spineExtend01: frame.spineExtend01,
    maxSpineLaunchM: frame.maxSpineLaunchM,
    chargeGlow01: frame.chargeGlow01,
    snorkelHeadYaw: frame.snorkelHeadYaw,
    snorkelTipY: tipY,
    burstWave01: frame.burstWave01,
  };
}

/**
 * Evaluates and applies a named Tether-Urchin animation clip at `progress01 ∈ [0..1]`
 * onto a segmented `TetherUrchinRig`.
 */
export function updateTetherUrchinAnimation(
  rig: TetherUrchinRig,
  clip: TetherUrchinAnimClip,
  progress01: number,
  idleTimeSec = 0
): TetherUrchinAnimSnapshot {
  let frame: EvaluatedFrame;
  switch (clip) {
    case 'dormant_idle':
      frame = evalDormantIdle(progress01, idleTimeSec);
      break;
    case 'snorkel_retract':
      frame = evalSnorkelRetract(progress01, idleTimeSec);
      break;
    case 'armed_wait':
      frame = evalArmedWait(progress01, idleTimeSec);
      break;
    case 'inflate_burst':
      frame = evalInflateBurst(progress01, idleTimeSec);
      break;
    case 'deflate_recharge':
      frame = evalDeflateRecharge(progress01, idleTimeSec, true);
      break;
    case 'full_showcase':
    default:
      frame = evalFullShowcase(progress01, idleTimeSec);
      break;
  }
  return applyAndSnapshot(rig, clip, progress01, frame);
}

/**
 * Creates a clean runtime proximity state object for a live Tether-Urchin instance.
 */
export function createTetherUrchinLiveState(phaseOffset = 0): TetherUrchinLiveState {
  return {
    phase: 'dormant',
    phaseTimeSec: 0,
    phaseOffset,
    phaseProgress01: 0,
    justFiredThisStep: false,
    volleyCount: 0,
    reemergeOnly: false,
  };
}

/**
 * Advances the deterministic 2-threshold proximity ambush state machine:
 *  - Player outside `detectRangeM` (9.0m): buoyant dormant drift + snorkel peeking above water
 *  - Player within `detectRangeM` (9.0m): rapid snorkel retraction (`retracting`) -> subsurface `armed` lurk
 *  - Player within `attackRangeM` (4.5m): puffer-mine `inflating` -> 360° spike volley `firing` (`justFiredThisStep`)
 *  - Post-volley: `recharging` (deflates to compact base state, holds cooldown even if player stays close,
 *    then re-extends snorkel if clear or re-arms if player is still inside detect range!)
 */
export function stepTetherUrchinLiveState(
  live: TetherUrchinLiveState,
  distToPlayerM: number,
  dtSec: number,
  _animTimeSec: number,
  config: Partial<TetherUrchinProximityConfig> = {}
): TetherUrchinLiveState {
  const cfg: TetherUrchinProximityConfig = {
    ...TETHER_URCHIN_PROXIMITY_DEFAULTS,
    ...config,
  };
  const dt = Math.max(0, dtSec);
  live.justFiredThisStep = false;
  live.phaseTimeSec += dt;

  const retractDur = TETHER_URCHIN_ANIM_DURATIONS.snorkel_retract;
  const inflateFullDur = TETHER_URCHIN_ANIM_DURATIONS.inflate_burst;
  const inflateWindupDur = inflateFullDur * 0.52;
  const fireTailDur = inflateFullDur * 0.48;
  const rechargeDur = Math.max(1.2, cfg.rechargeDurationSec);

  switch (live.phase) {
    case 'dormant': {
      live.phaseProgress01 = ((live.phaseTimeSec + live.phaseOffset) / TETHER_URCHIN_ANIM_DURATIONS.dormant_idle) % 1;
      if (distToPlayerM <= cfg.detectRangeM) {
        live.phase = 'retracting';
        live.phaseTimeSec = 0;
        live.phaseProgress01 = 0;
        live.reemergeOnly = false;
      }
      break;
    }
    case 'retracting': {
      live.phaseProgress01 = clamp01(live.phaseTimeSec / retractDur);
      if (live.phaseTimeSec >= retractDur) {
        if (distToPlayerM <= cfg.attackRangeM) {
          live.phase = 'inflating';
          live.phaseTimeSec = 0;
          live.phaseProgress01 = 0;
        } else {
          live.phase = 'armed';
          live.phaseTimeSec = 0;
          live.phaseProgress01 = 0;
        }
      }
      break;
    }
    case 'armed': {
      live.phaseProgress01 = (live.phaseTimeSec / TETHER_URCHIN_ANIM_DURATIONS.armed_wait) % 1;
      if (distToPlayerM <= cfg.attackRangeM) {
        live.phase = 'inflating';
        live.phaseTimeSec = 0;
        live.phaseProgress01 = 0;
      } else if (distToPlayerM >= cfg.disengageRangeM) {
        // Player backed far away without triggering attack -> smoothly re-emerge snorkel!
        live.phase = 'recharging';
        live.reemergeOnly = true;
        live.phaseTimeSec = rechargeDur * 0.7;
        live.phaseProgress01 = 0.7;
      }
      break;
    }
    case 'inflating': {
      const localU = clamp01(live.phaseTimeSec / inflateWindupDur);
      live.phaseProgress01 = localU * 0.52;
      if (live.phaseTimeSec >= inflateWindupDur) {
        live.phase = 'firing';
        live.phaseTimeSec = 0;
        live.phaseProgress01 = 0.52;
        live.justFiredThisStep = true;
        live.volleyCount += 1;
      }
      break;
    }
    case 'firing': {
      const localU = clamp01(live.phaseTimeSec / fireTailDur);
      live.phaseProgress01 = 0.52 + localU * 0.48;
      if (live.phaseTimeSec >= fireTailDur) {
        live.phase = 'recharging';
        live.reemergeOnly = false;
        live.phaseTimeSec = 0;
        live.phaseProgress01 = 0;
      }
      break;
    }
    case 'recharging': {
      live.phaseProgress01 = clamp01(live.phaseTimeSec / rechargeDur);
      if (live.phaseTimeSec >= rechargeDur) {
        live.reemergeOnly = false;
        if (distToPlayerM <= cfg.detectRangeM) {
          live.phase = 'armed';
          live.phaseTimeSec = 0;
          live.phaseProgress01 = 0;
        } else {
          live.phase = 'dormant';
          live.phaseTimeSec = 0;
          live.phaseProgress01 = 0;
        }
      }
      break;
    }
  }

  return live;
}

/**
 * Applies the current `TetherUrchinLiveState` onto a live 3D `TetherUrchinRig` and returns a telemetry snapshot.
 */
export function applyTetherUrchinLiveState(
  rig: TetherUrchinRig,
  live: TetherUrchinLiveState,
  animTimeSec: number,
  distToPlayerM?: number,
  config: Partial<TetherUrchinProximityConfig> = {}
): TetherUrchinAnimSnapshot {
  const detectRangeM = config.detectRangeM ?? TETHER_URCHIN_PROXIMITY_DEFAULTS.detectRangeM;
  let clip: TetherUrchinAnimClip = 'dormant_idle';
  let frame: EvaluatedFrame;

  switch (live.phase) {
    case 'dormant':
      clip = 'dormant_idle';
      frame = evalDormantIdle(live.phaseProgress01, animTimeSec + live.phaseOffset);
      break;
    case 'retracting':
      clip = 'snorkel_retract';
      frame = evalSnorkelRetract(live.phaseProgress01, animTimeSec);
      break;
    case 'armed':
      clip = 'armed_wait';
      frame = evalArmedWait(live.phaseProgress01, animTimeSec);
      break;
    case 'inflating':
    case 'firing':
      clip = 'inflate_burst';
      frame = evalInflateBurst(live.phaseProgress01, animTimeSec);
      break;
    case 'recharging': {
      clip = 'deflate_recharge';
      const playerClear = distToPlayerM === undefined || distToPlayerM > detectRangeM;
      frame = evalDeflateRecharge(live.phaseProgress01, animTimeSec, live.reemergeOnly || playerClear);
      break;
    }
  }

  return applyAndSnapshot(rig, clip, live.phaseProgress01, frame);
}
