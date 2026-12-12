import * as THREE from 'three';
import type { UescEyeState } from './uescTrooperMesh';
import type { UescHeavyTrooperRig } from './uescHeavyTrooperMesh';

/**
 * Pure procedural Three.js animation engine for the UESC Heavy Shield Trooper (`UESC-HVY`).
 *
 * 100% headless-safe (zero DOM imports) so it can be verified directly in Node.js (`tsx`)
 * and driven deterministically by both:
 *  - The live 60 FPS Animation Studio (`?animInspect=uesc_heavy_trooper`), and
 *  - Future live UESC Heavy Shield Trooper combat units in `WorldRenderer.syncEnemies()`.
 *
 * Core Bungie Marathon (2025) Heavy Phalanx Mech Animation Suite:
 *  1. `engage_deploy`: Sequential two-beat engagement — optical visor flashes White -> Yellow ->
 *     Signal Crimson (+ flare burst) as dorsal capacitor fins flare; LEFT arm swings deliberately
 *     in front of torso FIRST; ONLY once the arm is locked in front does the flat thick hard-light
 *     shield project outward from the forearm emitter; RIGHT arm then raises the Heavy Suppression
 *     Carbine behind the shield and threads its barrel cleanly through the crisp U-notch gun slot!
 *  2. `dreadnought_march`: Noticeably slower (`4.0 s` / 2 strides = `1.0 s` per heavy step vs `0.65 s`
 *     on base `UESC-02`), heavier lumbering armored gait with deep hydraulic stomp absorption dip
 *     (`-0.068 m`), pronounced lateral dreadnought weight transfer, flat-sole boot slam, massive
 *     shoulder pauldron clunk, backpack jolt & 4-fin dorsal rebound.
 *  3. `phalanx_fire`: Independent upper-torso turret rotation (`waistPivot.rotation.y` up to ±50° +
 *     `headPivot` servo lead) swiveling the entire deployed shield wall + right-hand carbine locked
 *     together onto the target while firing heavy suppression bursts straight through the U-notch.
 *  4. `shield_damage`: Continuous hard-light shield degradation from Cobalt Blue (100%) ->
 *     Marathon Electric Magenta (50%) -> Critical Signal Crimson Red (12% + flicker) -> Shatter (0%)
 *     with ballistic impact flashes, left-arm brace jolts, and dorsal capacitor fin venting.
 *  5. `patrol_idle`, `hit_flinch`, `stun_shock`, and `full_showcase` (18.0 s full lifecycle).
 */

export type UescHeavyAnimClip =
  | 'full_showcase'
  | 'patrol_idle'
  | 'dreadnought_march'
  | 'engage_deploy'
  | 'phalanx_fire'
  | 'shield_damage'
  | 'hit_flinch'
  | 'stun_shock';

export const UESC_HEAVY_ANIM_DURATIONS: Record<UescHeavyAnimClip, number> = {
  full_showcase: 18.0,
  patrol_idle: 4.6,
  dreadnought_march: 4.0,
  engage_deploy: 3.2,
  phalanx_fire: 5.6,
  shield_damage: 5.2,
  hit_flinch: 1.6,
  stun_shock: 2.4,
};

export type ShieldColorLabel = 'OFFLINE' | 'BLUE' | 'MAGENTA' | 'RED';

export interface UescHeavyAnimSnapshot {
  clip: UescHeavyAnimClip;
  progress01: number;
  phaseLabel: string;
  eyeState: UescEyeState;
  armRaise01: number;
  shieldDeploy01: number;
  shieldHealth01: number;
  shieldColorLabel: ShieldColorLabel;
  torsoYawDeg: number;
  headYawDeg: number;
  targetBearingDeg: number;
  gaitBlend: number;
  recoil01: number;
  muzzleFlashVisible: boolean;
  stompImpact01: number;
}

export interface UescHeavyStudioClipOptions {
  /** Optional manual target bearing override in degrees [-75..+75] */
  overrideTargetBearingDeg?: number | null;
  /** Optional manual shield integrity override [0..1] (Blue -> Magenta -> Red -> Shattered) */
  overrideShieldHealth01?: number | null;
  /** Whether `dreadnought_march` marches with the hard-light shield deployed (default true) */
  marchWithShield?: boolean;
}

export interface UescHeavyTrooperLiveState {
  lowerYaw: number;
  initializedYaw: boolean;
  torsoYaw: number;
  headYaw: number;
  aimPitch: number;
  armRaiseBlend: number;
  shieldDeployBlend: number;
  gunSlotBlend: number;
  engagePopTimer: number;
  prevAlertState: 'neutral' | 'suspicious' | 'combat';
  stridePhase: number;
  moveBlend: number;
  smoothedSpeed: number;
  pivotStepBlend: number;
  shieldHealth01: number;
  shieldHitTimer: number;
  shieldBreakTimer: number;
  flashTimer: number;
  recoilTimer: number;
  flinchTimer: number;
  flinchDir: number;
  prevHitFlash: number;
}

export interface UescHeavyTrooperLiveParams {
  dt: number;
  timeSec: number;
  vx: number;
  vz: number;
  simYaw: number;
  renderX: number;
  renderY: number;
  renderZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  hasTarget: boolean;
  alertState: 'neutral' | 'suspicious' | 'combat';
  perception: number;
  shieldHealth01: number;
  shieldJustHit?: boolean;
  isStunned: boolean;
  hitFlash: number;
  justFired: boolean;
  phaseSeed: number;
}

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

const MAX_HEAVY_TORSO_YAW = 0.88; // ~50° massive phalanx turret waist swivel
const MAX_HEAVY_HEAD_YAW = 0.44; // ~25° independent head cassette servo lead
const PIVOT_STEP_THRESHOLD = 0.78; // ~45° before planted dreadnought boots trigger heavy turn-steps

// Exact rest orientations matching `uescHeavyTrooperMesh.ts`
const FIN_REST = {
  lUpper: { x: -0.22, y: 0.08, z: -0.24 },
  rUpper: { x: -0.22, y: -0.08, z: 0.24 },
  lLower: { x: -0.45, y: 0.16, z: -2.42 },
  rLower: { x: -0.45, y: -0.16, z: 2.42 },
} as const;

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

function remap(v: number, a: number, b: number): number {
  if (b <= a) return v >= b ? 1 : 0;
  return clamp01((v - a) / (b - a));
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function classifyShieldColor(deploy01: number, health01: number): ShieldColorLabel {
  if (deploy01 <= 0.02 || health01 <= 0.01) return 'OFFLINE';
  if (health01 > 0.68) return 'BLUE';
  if (health01 > 0.28) return 'MAGENTA';
  return 'RED';
}

export function getUescHeavyClipDuration(clip: UescHeavyAnimClip): number {
  return UESC_HEAVY_ANIM_DURATIONS[clip];
}

export function createUescHeavyTrooperLiveState(initialYaw = 0): UescHeavyTrooperLiveState {
  return {
    lowerYaw: initialYaw,
    initializedYaw: false,
    torsoYaw: 0,
    headYaw: 0,
    aimPitch: 0,
    armRaiseBlend: 0,
    shieldDeployBlend: 0,
    gunSlotBlend: 0,
    engagePopTimer: 0,
    prevAlertState: 'neutral',
    stridePhase: 0,
    moveBlend: 0,
    smoothedSpeed: 0,
    pivotStepBlend: 0,
    shieldHealth01: 1.0,
    shieldHitTimer: 0,
    shieldBreakTimer: 0,
    flashTimer: 0,
    recoilTimer: 0,
    flinchTimer: 0,
    flinchDir: 1,
    prevHitFlash: 0,
  };
}

/**
 * Cleanly resets all 34 rig pivots back to neutral rest coordinates so clip transitions
 * or stun recoveries never leak stale transforms.
 */
function resetHeavyRigToRest(rig: UescHeavyTrooperRig): void {
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);

  rig.pelvisGroup.rotation.set(0, 0, 0);
  rig.waistPivot.rotation.set(0, 0, 0);
  rig.upperBody.rotation.set(0, 0, 0);

  rig.backpackGroup.position.set(0, 0.4, -0.255);
  rig.backpackGroup.rotation.set(0, 0, 0);

  rig.lUpperFin.rotation.set(FIN_REST.lUpper.x, FIN_REST.lUpper.y, FIN_REST.lUpper.z);
  rig.rUpperFin.rotation.set(FIN_REST.rUpper.x, FIN_REST.rUpper.y, FIN_REST.rUpper.z);
  rig.lLowerFin.rotation.set(FIN_REST.lLower.x, FIN_REST.lLower.y, FIN_REST.lLower.z);
  rig.rLowerFin.rotation.set(FIN_REST.rLower.x, FIN_REST.rLower.y, FIN_REST.rLower.z);

  rig.neckPivot.rotation.set(0, 0, 0);
  rig.headPivot.rotation.set(0, 0, 0);

  rig.lShoulderArmor.position.set(0.435, 0.535, 0.01);
  rig.lShoulderArmor.rotation.set(0, 0, 0);
  rig.rShoulderArmor.position.set(-0.435, 0.535, 0.01);
  rig.rShoulderArmor.rotation.set(0, 0, 0);

  rig.leftArm.rotation.set(-0.18, -0.06, 0.1);
  rig.lElbow.rotation.set(-0.42, 0, 0);
  rig.lWrist.rotation.set(0, 0, 0);

  rig.weaponArm.rotation.set(-0.22, 0.14, -0.1);
  rig.rElbow.rotation.set(-0.48, 0, 0);
  rig.rWrist.rotation.set(0, 0, 0);

  rig.rifleGroup.position.set(-0.01, -0.08, 0.14);
  rig.rifleGroup.rotation.set(0.95, 0.06, 0);
  rig.rifleSlide.position.set(0, 0, 0);

  rig.muzzleFlashGroup.visible = false;
  rig.muzzleFlashGroup.scale.setScalar(0.0001);

  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    leg.hip.rotation.set(0, 0, 0);
    leg.knee.rotation.set(0, 0, 0);
    leg.ankle.rotation.set(0, 0, 0);
    leg.toePivot.rotation.set(0, 0, 0);
  }
}

/**
 * Heavy Dreadnought Gait Generator:
 * Noticeably slower, heavier, more thunderous steps than base `UESC-02` Trooper:
 *  - Wider armored stance + shorter deliberate stride amplitude
 *  - High-torque weighted swing curve with deliberate foot lift & dead-flat armored boot slam
 *  - Deeper hydraulic shock-absorption stomp dip (`-0.068 m` vs `-0.044 m` on base trooper)
 *  - Heavy side-to-side dreadnought weight transfer (`±0.072 rad` roll)
 *  - Secondary mechanical clunk on both massive boxy pauldrons, rear battery pack & all 4 dorsal chevron fins!
 */
function applyDreadnoughtGait(
  rig: UescHeavyTrooperRig,
  stridePhase: number,
  gaitBlend: number,
  speedNorm: number,
  phalanxBrace: number,
  pivotStepBlend: number,
  timeSec: number,
  phaseSeed: number
): { stompImpact01: number } {
  const b = clamp01(gaitBlend);
  const p = clamp01(pivotStepBlend);
  const stepPresence = Math.max(b, p * 0.7);

  // Shorter, heavier deliberate stride than base trooper (`0.27..0.32 rad` vs `0.34..0.45 rad`)
  const forwardAmp = (0.27 + 0.05 * speedNorm) * (1 - 0.14 * phalanxBrace) * b + 0.14 * p * (1 - b);

  const driveHeavyLeg = (
    leg: UescHeavyTrooperRig['leftLeg'],
    phase: number,
    braceHipBias: number,
    braceKneeBias: number,
    stanceOutSign: number
  ): number => {
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    // Heavily weighted mechanical pause-and-commit curve (feels massive and hydraulic)
    const shapedSwing = Math.sign(s) * Math.pow(Math.abs(s), 0.72);

    // Deliberate high-torque knee lift on swing, brief lock right before stomp, heavy knee cushion on impact!
    const swingLift = Math.pow(Math.max(0, c), 1.45) * (0.64 + 0.1 * speedNorm);
    const stompCushion = Math.pow(Math.max(0, Math.sin(phase - 0.7)), 2.5) * 0.3;

    // Ankle dorsiflexes cleanly before heel-strike, slams flat, and drives toe-off
    const preStrikeDorsi = Math.pow(Math.max(0, Math.sin(phase + 0.32)), 2.0) * -0.24;
    const pushOffPlantar = Math.pow(Math.max(0, -Math.sin(phase + 0.14)), 1.65) * 0.24;
    const toeFlex = Math.pow(Math.max(0, -Math.sin(phase - 0.08)), 1.8) * -0.26;

    const idleStand = 1 - stepPresence;
    leg.hip.rotation.x = -shapedSwing * forwardAmp + braceHipBias * phalanxBrace * idleStand;
    // Wider planted armored dreadnought leg spread
    leg.hip.rotation.z = stanceOutSign * (0.045 * phalanxBrace + 0.03 * stepPresence);
    leg.knee.rotation.x =
      (0.06 + swingLift + stompCushion) * stepPresence + braceKneeBias * phalanxBrace * idleStand;
    leg.ankle.rotation.x =
      (preStrikeDorsi + pushOffPlantar) * stepPresence - braceKneeBias * 0.48 * phalanxBrace * idleStand;
    leg.ankle.rotation.z = -stanceOutSign * (0.045 * phalanxBrace + 0.025 * stepPresence);
    leg.toePivot.rotation.x = toeFlex * stepPresence;

    // Sharp heavy impact impulse right at armored boot stomp (`phase ≈ 0.7 + 2πk`)
    return Math.pow(Math.max(0, Math.sin(phase - 0.66)), 4.6) * stepPresence;
  };

  // Left leg (+X) braced slightly forward behind shield, right leg (-X) braced back
  const leftImpact = driveHeavyLeg(rig.leftLeg, stridePhase, -0.09, 0.16, 1);
  const rightImpact = driveHeavyLeg(rig.rightLeg, stridePhase + Math.PI, 0.09, 0.14, -1);
  const stompImpact01 = clamp01(Math.max(leftImpact, rightImpact));

  // Deep heavy hydraulic stomp dip (`-0.068 m` vs `-0.044 m` on base trooper!)
  const stompDip = -stompImpact01 * (0.062 + 0.012 * speedNorm) + Math.cos(stridePhase * 2) * 0.012 * stepPresence;
  const idleHydraulic = Math.sin(timeSec * 1.15 + phaseSeed) * 0.007 * (1 - stepPresence);
  const phalanxCrouch = -0.02 * phalanxBrace * (1 - stepPresence);

  rig.bodyPivot.position.y = stompDip + idleHydraulic + phalanxCrouch;
  // Pronounced heavy dreadnought lateral weight shift onto each planted armored leg
  rig.bodyPivot.rotation.z = Math.sin(stridePhase) * (0.068 + 0.014 * speedNorm) * stepPresence;
  // Grounded pelvic counter-yaw
  rig.pelvisGroup.rotation.y = -Math.sin(stridePhase) * 0.075 * b;

  // Heavy forward mass lean while marching + stomp pitch impulse
  rig.waistPivot.rotation.x = (0.042 + 0.036 * speedNorm) * b + 0.024 * phalanxBrace + stompImpact01 * 0.032;

  // Heavy mechanical follow-through: backpack jolt & massive boxy shoulder pauldron clunk!
  rig.backpackGroup.position.y = 0.4 - stompImpact01 * 0.024;
  rig.backpackGroup.rotation.x = stompImpact01 * 0.045;

  const shoulderClunk = stompImpact01 * 0.026;
  rig.lShoulderArmor.position.y = 0.535 - shoulderClunk;
  rig.rShoulderArmor.position.y = 0.535 - shoulderClunk;

  return { stompImpact01 };
}

/**
 * Drives the Heavy Shield Trooper's upper-body phalanx kinematics:
 *  - Independent waist turret rotation & head servo lead
 *  - Sequential Left Arm Raise -> Hard-Light Energy Shield Deploy -> Right-Hand Carbine U-Notch Alignment
 *  - One-handed Heavy Suppression Carbine burst recoil & 3D muzzle flash through the gun slot
 *  - Shield impact brace jolt, dorsal chevron capacitor fin flare/venting, and hit-flinch stagger
 */
function applyPhalanxUpperBody(
  rig: UescHeavyTrooperRig,
  opts: {
    armRaise01: number;
    shieldDeploy01: number;
    gunSlot01: number;
    shieldHealth01: number;
    shieldHitPulse01: number;
    shieldVent01: number;
    torsoYaw: number;
    headYaw: number;
    aimPitch: number;
    recoil01: number;
    muzzleFlashVisible: boolean;
    stompImpact01: number;
    stridePhase: number;
    gaitBlend: number;
    flinch01: number;
    flinchDir: number;
    finCharge01: number;
    timeSec: number;
    phaseSeed: number;
  }
): void {
  const armB = smoothstep(opts.armRaise01);
  const gunB = smoothstep(opts.gunSlot01);
  const depB = clamp01(opts.shieldDeploy01);
  const hitBrace = clamp01(opts.shieldHitPulse01);
  const rec = clamp01(opts.recoil01);
  const flinch = clamp01(opts.flinch01);
  const strideB = clamp01(opts.gaitBlend);

  // Waist turret rotation carries BOTH the left shield arm & right carbine arm together!
  rig.waistPivot.rotation.y = opts.torsoYaw + flinch * opts.flinchDir * 0.14 - hitBrace * 0.05;
  rig.waistPivot.rotation.x += -flinch * 0.16 - hitBrace * 0.045;
  rig.waistPivot.rotation.z = -flinch * opts.flinchDir * 0.08 + hitBrace * 0.03;

  // Neck + cantilevered head cassette lead smoothly into target bearing
  rig.neckPivot.rotation.y = opts.headYaw * 0.35;
  rig.headPivot.rotation.y = opts.headYaw * 0.65 - flinch * opts.flinchDir * 0.16;
  rig.headPivot.rotation.x = clamp(-opts.aimPitch * 0.55, -0.26, 0.26) + 0.02 * gunB - flinch * 0.12;

  // ---- 4 INDEPENDENT DORSAL CHEVRON CAPACITOR FINS (Charge Flare, Stomp Rebound, Critical Twitch, Break Vent!) ----
  const critOverload = opts.shieldHealth01 < 0.28 && depB > 0.1 ? (0.28 - opts.shieldHealth01) / 0.28 : 0;
  const finTwitch = critOverload * Math.sin(opts.timeSec * 34 + opts.phaseSeed) * 0.06;
  const finFlare =
    opts.finCharge01 * 0.18 +
    depB * 0.08 +
    opts.shieldVent01 * 0.42 +
    hitBrace * 0.14 +
    opts.stompImpact01 * 0.085 +
    rec * 0.04 +
    finTwitch;

  rig.lUpperFin.rotation.set(
    FIN_REST.lUpper.x - finFlare * 0.65,
    FIN_REST.lUpper.y,
    FIN_REST.lUpper.z - finFlare * 0.9
  );
  rig.rUpperFin.rotation.set(
    FIN_REST.rUpper.x - finFlare * 0.65,
    FIN_REST.rUpper.y,
    FIN_REST.rUpper.z + finFlare * 0.9
  );
  rig.lLowerFin.rotation.set(
    FIN_REST.lLower.x - finFlare * 0.5,
    FIN_REST.lLower.y,
    FIN_REST.lLower.z - finFlare * 0.65
  );
  rig.rLowerFin.rotation.set(
    FIN_REST.rLower.x - finFlare * 0.5,
    FIN_REST.rLower.y,
    FIN_REST.rLower.z + finFlare * 0.65
  );

  // ---- LEFT SHIELD ARM (`+X`): Stowed Swing -> Horizontal Front Guard Lock (`leftArm.rx + lElbow.rx = -PI/2`) ----
  // Subtle counter-swing while walking stowed; locked rock-solid when arm is raised with shield!
  const stowedArmSwing = Math.sin(opts.stridePhase) * 0.22 * strideB * (1 - armB);
  const deployLiftPitch = lerp(-0.18 + stowedArmSwing, -0.45, armB);
  const deployLiftYaw = lerp(-0.06, -0.18, armB);
  const deployLiftRoll = lerp(0.1, 0.0, armB);
  const deployElbowPitch = lerp(-0.42 + Math.max(0, -stowedArmSwing) * 0.35, -Math.PI / 2 + 0.45, armB);

  // Subtle heavy stomp shock & shield impact pushback when braced
  const shieldBracePitch = hitBrace * 0.055 + opts.stompImpact01 * 0.022 * armB;
  rig.leftArm.rotation.set(
    deployLiftPitch + shieldBracePitch - flinch * 0.08,
    deployLiftYaw + hitBrace * 0.04,
    deployLiftRoll
  );
  // Counter-pitch elbow slightly during stomp/brace so flat shield stays nearly vertical!
  rig.lElbow.rotation.set(deployElbowPitch - shieldBracePitch * 0.72, 0, 0);
  rig.lWrist.rotation.set(0, 0, 0);

  rig.lShoulderArmor.rotation.set(
    lerp(0, -0.14, armB) - opts.stompImpact01 * 0.04,
    lerp(0, -0.08, armB),
    lerp(0, 0.05, armB) - hitBrace * 0.06
  );

  // ---- RIGHT WEAPON ARM (`-X`): Stowed Low-Ready -> Raised Behind Shield Firing Through U-Notch Gun Slot! ----
  const stowedRSwing = -Math.sin(opts.stridePhase) * 0.16 * strideB * (1 - gunB);
  const aimPitchClamped = clamp(opts.aimPitch, -0.26, 0.26) * gunB;
  const gunRecoilKick = rec * 0.095;

  rig.weaponArm.rotation.set(
    lerp(-0.22 + stowedRSwing, -0.14 + aimPitchClamped * 0.45 - gunRecoilKick, gunB) - flinch * 0.1,
    lerp(0.14, 0.66, gunB),
    lerp(-0.1, 0.0, gunB)
  );
  rig.rElbow.rotation.set(
    lerp(-0.48, -Math.PI / 2 + 0.14 + aimPitchClamped * 0.55 + gunRecoilKick * 0.55, gunB),
    0,
    0
  );
  rig.rWrist.rotation.set(0, 0, lerp(0, -0.84, gunB));

  rig.rifleGroup.position.set(
    lerp(-0.01, 0.06, gunB),
    lerp(-0.08, 0.1, gunB),
    lerp(0.14, 0.06, gunB)
  );
  rig.rifleGroup.rotation.set(
    lerp(0.95, Math.PI / 2, gunB),
    lerp(0.06, 0, gunB),
    0
  );
  // Heavy bolt/barrel slide kickback on each suppression shot!
  rig.rifleSlide.position.set(0, 0, -rec * 0.068);

  rig.rShoulderArmor.rotation.set(
    lerp(0, -0.1, gunB) - gunRecoilKick * 0.5 - opts.stompImpact01 * 0.04,
    lerp(0, 0.1, gunB),
    lerp(0, -0.05, gunB)
  );

  // 3D Crimson Starburst Muzzle Flash cleanly in front of U-notch
  if (opts.muzzleFlashVisible) {
    rig.muzzleFlashGroup.visible = true;
    const s = 0.92 + Math.abs(Math.sin(opts.timeSec * 85)) * 0.34;
    rig.muzzleFlashGroup.scale.set(s, s, s * 1.15);
    rig.muzzleFlashGroup.rotation.z = opts.timeSec * 37;
  } else {
    rig.muzzleFlashGroup.visible = false;
    rig.muzzleFlashGroup.scale.setScalar(0.0001);
  }

  // Apply shield health tinting & deployment scale/position cleanly
  rig.setShieldHealth(opts.shieldHealth01, opts.shieldHitPulse01, opts.timeSec);
  rig.setShieldDeploy(depB);
}

/**
 * Evaluates a crisp heavy suppression burst schedule inside a phase window `[0..1]`.
 */
function evalHeavyBurst(
  t01: number,
  shotCenters: number[]
): { recoil01: number; flashVisible: boolean } {
  let recoil01 = 0;
  let flashVisible = false;
  for (const sc of shotCenters) {
    const dt = t01 - sc;
    if (dt >= 0 && dt < 0.085) {
      const k = 1 - dt / 0.085;
      recoil01 = Math.max(recoil01, k * k);
      if (dt < 0.026) flashVisible = true;
    }
  }
  return { recoil01, flashVisible };
}

/**
 * Deterministic Studio & Verification Clip Evaluator for `UESC-HVY`.
 * Drives all 8 clips cleanly from `(clip, timeSec, options)` with zero side-effect drift.
 */
export function updateUescHeavyTrooperAnimation(
  rig: UescHeavyTrooperRig,
  clip: UescHeavyAnimClip,
  timeSec: number,
  options: UescHeavyStudioClipOptions = {}
): UescHeavyAnimSnapshot {
  const dur = UESC_HEAVY_ANIM_DURATIONS[clip];
  const wrappedTime = ((timeSec % dur) + dur) % dur;
  const p = wrappedTime / dur;

  resetHeavyRigToRest(rig);

  let phaseLabel = '01 // PERIMETER STANDBY';
  let eyeState: UescEyeState = 'neutral';
  let armRaise01 = 0;
  let shieldDeploy01 = 0;
  let gunSlot01 = 0;
  let shieldHealth01 = 1.0;
  let shieldHitPulse01 = 0;
  let shieldVent01 = 0;
  let finCharge01 = 0;
  let torsoYaw = 0;
  let headYaw = 0;
  let targetBearingDeg = 0;
  let gaitBlend = 0;
  let stridePhase = 0;
  let speedNorm = 0;
  let pivotStepBlend = 0;
  let recoil01 = 0;
  let muzzleFlashVisible = false;
  let flinch01 = 0;
  let flinchDir = 1;

  const manualBearing =
    options.overrideTargetBearingDeg !== undefined && options.overrideTargetBearingDeg !== null
      ? clamp(options.overrideTargetBearingDeg, -75, 75)
      : null;
  const manualHealth =
    options.overrideShieldHealth01 !== undefined && options.overrideShieldHealth01 !== null
      ? clamp01(options.overrideShieldHealth01)
      : null;

  const applyBearingTracking = (bearingDeg: number, trackWeight = 1.0): void => {
    targetBearingDeg = bearingDeg;
    const rad = bearingDeg * DEG2RAD;
    torsoYaw = clamp(rad * 0.82, -MAX_HEAVY_TORSO_YAW, MAX_HEAVY_TORSO_YAW) * trackWeight;
    headYaw = clamp(rad - torsoYaw, -MAX_HEAVY_HEAD_YAW, MAX_HEAVY_HEAD_YAW) * trackWeight;
  };

  if (clip === 'patrol_idle') {
    eyeState = 'neutral';
    // Authoritative slow 3-point perimeter head scan (stowed shield)
    const scanYaw =
      p < 0.25
        ? lerp(0, 0.36, smoothstep(remap(p, 0.05, 0.22)))
        : p < 0.55
          ? lerp(0.36, -0.38, smoothstep(remap(p, 0.3, 0.5)))
          : lerp(-0.38, 0, smoothstep(remap(p, 0.65, 0.86)));
    headYaw = scanYaw;
    torsoYaw = scanYaw * 0.16;
    targetBearingDeg = scanYaw * RAD2DEG;
    phaseLabel = 'IDLE // STOWED PERIMETER SCAN';
  } else if (clip === 'dreadnought_march') {
    // 2 complete massive stride cycles in 4.0s (2.0s / cycle = 1.0s per heavy stomp!)
    const withShield = options.marchWithShield ?? true;
    eyeState = withShield ? 'combat' : 'neutral';
    armRaise01 = withShield ? 1 : 0;
    shieldDeploy01 = withShield ? 1 : 0;
    gunSlot01 = withShield ? 1 : 0;
    gaitBlend = 1.0;
    speedNorm = 0.85;
    stridePhase = p * Math.PI * 4;
    if (manualBearing !== null) {
      applyBearingTracking(manualBearing, withShield ? 1.0 : 0.45);
    }
    phaseLabel = withShield
      ? 'MARCH // SLOW HEAVY DREADNOUGHT PHALANX ADVANCE (1.0S/STEP)'
      : 'MARCH // SLOW HEAVY PATROL STOMP (1.0S/STEP)';
  } else if (clip === 'engage_deploy') {
    // Exact sequential user choreography:
    // 1) Visor flashes White -> Yellow -> Crimson Red
    // 2) Left arm swings in front of chest FIRST (shield still stowed!)
    // 3) Hard-light Blue shield deploys outward from forearm emitter
    // 4) Right arm raises carbine behind shield & locks barrel through U-notch gun slot
    const targetDeg = manualBearing ?? 14;
    targetBearingDeg = targetDeg;

    if (p < 0.14) {
      eyeState = 'neutral';
      phaseLabel = '01 // TARGET DETECTED — OPTICAL LOCK';
    } else if (p < 0.25) {
      eyeState = 'suspicious';
      finCharge01 = remap(p, 0.14, 0.25) * 0.5;
      phaseLabel = '02 // PERCEPTION SPIKE — CAPACITOR CHARGE';
    } else if (p < 0.42) {
      eyeState = 'combat_flare';
      finCharge01 = 0.5 + 0.5 * remap(p, 0.25, 0.42);
      phaseLabel = '03 // COMBAT ENGAGE — RAISING SHIELD ARM';
    } else {
      eyeState = 'combat';
      finCharge01 = 1.0 - remap(p, 0.62, 0.9) * 0.6;
    }

    // Beat 1: Left arm swings up in front of torso (`0.18 -> 0.54`) BEFORE shield deploys!
    armRaise01 = smoothstep(remap(p, 0.18, 0.54));

    // Beat 2: ONLY once left arm is positioned in front (`p >= 0.54`), flat thick shield deploys!
    shieldDeploy01 = easeOutCubic(remap(p, 0.54, 0.82));

    // Beat 3: Right hand threads carbine barrel cleanly into the U-notch gun slot (`0.64 -> 0.92`)
    gunSlot01 = smoothstep(remap(p, 0.64, 0.92));

    if (p >= 0.54 && p < 0.82) {
      phaseLabel = '04 // HARD-LIGHT SHIELD DEPLOYING FROM EMITTER';
    } else if (p >= 0.82) {
      phaseLabel = '05 // CARBINE LOCKED IN GUN SLOT — PHALANX READY';
    }

    const trackW = smoothstep(remap(p, 0.15, 0.5));
    applyBearingTracking(targetDeg, trackW);
  } else if (clip === 'phalanx_fire') {
    // Full deployed phalanx stance: torso + shield + carbine swivel together tracking orbiting target!
    eyeState = 'combat';
    armRaise01 = 1.0;
    shieldDeploy01 = 1.0;
    gunSlot01 = 1.0;

    const autoBearing = Math.sin(p * Math.PI * 2) * 56;
    const bearing = manualBearing ?? autoBearing;
    applyBearingTracking(bearing, 1.0);

    // Trigger subtle heavy pivot-steps when tracking near wide bearings
    const absRad = Math.abs(bearing * DEG2RAD);
    pivotStepBlend = smoothstep(remap(absRad, PIVOT_STEP_THRESHOLD - 0.12, PIVOT_STEP_THRESHOLD + 0.22));
    stridePhase = p * Math.PI * 4;

    // 2 heavy 3-round suppression bursts straight through the U-notch gun slot
    const burst = evalHeavyBurst(p, [0.16, 0.24, 0.32, 0.62, 0.7, 0.78]);
    recoil01 = burst.recoil01;
    muzzleFlashVisible = burst.flashVisible;

    phaseLabel = muzzleFlashVisible
      ? 'FIRE // SUPPRESSION BURST THROUGH GUN SLOT'
      : 'TRACK // PHALANX TORSO & SHIELD LOCKED ON TARGET';
  } else if (clip === 'shield_damage') {
    // Dedicated showcase of Blue (100%) -> Magenta (50%) -> Critical Red (12%) -> Shatter (0%)!
    eyeState = 'combat';
    armRaise01 = 1.0;
    gunSlot01 = 1.0;

    const bearing = manualBearing ?? 10;
    applyBearingTracking(bearing, 1.0);

    // Simulated incoming ballistic impacts draining shield from 1.0 -> 0.0
    const impactTimes = [0.1, 0.24, 0.38, 0.52, 0.66, 0.78];
    for (const it of impactTimes) {
      const dt = p - it;
      if (dt >= 0 && dt < 0.085) {
        shieldHitPulse01 = Math.max(shieldHitPulse01, 1 - dt / 0.085);
      }
    }

    if (p < 0.8) {
      shieldHealth01 = clamp01(1.0 - remap(p, 0.08, 0.79) * 0.92); // 1.00 -> 0.08
      shieldDeploy01 = 1.0;
    } else if (p < 0.88) {
      // Shield shatter collapse at 0% integrity!
      shieldHealth01 = 0.0;
      shieldDeploy01 = 1.0 - easeOutCubic(remap(p, 0.8, 0.86));
      shieldVent01 = smoothstep(remap(p, 0.8, 0.88));
      flinch01 = Math.sin(remap(p, 0.8, 0.88) * Math.PI) * 0.75;
      flinchDir = -1;
    } else {
      // Venting overheat & brief armored stagger before cycle repeats
      shieldHealth01 = 0.0;
      shieldDeploy01 = 0.0;
      shieldVent01 = 1.0 - smoothstep(remap(p, 0.92, 1.0));
      flinch01 = (1.0 - remap(p, 0.88, 0.96)) * 0.35;
    }

    const effHealth = manualHealth ?? shieldHealth01;
    const effColor = classifyShieldColor(manualHealth !== null ? (effHealth > 0.01 ? 1 : 0) : shieldDeploy01, effHealth);
    phaseLabel =
      effColor === 'BLUE'
        ? `SHIELD // ${Math.round(effHealth * 100)}% INTEGRITY — COBALT BLUE`
        : effColor === 'MAGENTA'
          ? `SHIELD // ${Math.round(effHealth * 100)}% DAMAGED — ELECTRIC MAGENTA`
          : effColor === 'RED'
            ? `SHIELD // ${Math.round(effHealth * 100)}% CRITICAL — SIGNAL RED`
            : 'SHIELD // 0% SHATTERED — DORSAL FINS VENTING';
  } else if (clip === 'hit_flinch') {
    eyeState = 'combat';
    armRaise01 = 1.0;
    shieldDeploy01 = 1.0;
    gunSlot01 = 1.0;
    const k = remap(p, 0.08, 0.85);
    flinch01 = p < 0.08 ? remap(p, 0, 0.08) : Math.exp(-k * 3.8) * Math.cos(k * Math.PI * 1.5);
    flinch01 = Math.max(0, flinch01);
    shieldHitPulse01 = p < 0.25 ? 1 - p / 0.25 : 0;
    phaseLabel = 'IMPACT // HEAVY BALLISTIC SHIELD BRACE & RECOVERY';
  } else if (clip === 'stun_shock') {
    // Arc Stun Baton electrical paralysis — shield forced offline, high-frequency servo lock
    eyeState = 'stunned';
    armRaise01 = 0.35;
    shieldDeploy01 = 0.0;
    gunSlot01 = 0.25;
    shieldVent01 = 0.65;

    const jitter = Math.sin(timeSec * 58) * 0.09 + Math.cos(timeSec * 41) * 0.05;
    const jitter2 = Math.cos(timeSec * 52) * 0.08;
    torsoYaw = jitter * 1.3;
    headYaw = -jitter2 * 1.6;
    flinch01 = 0.5 + 0.35 * Math.abs(Math.sin(timeSec * 28));
    flinchDir = Math.sin(timeSec * 33) >= 0 ? 1 : -1;
    phaseLabel = 'STUNNED // ARC SHOCK PARALYSIS — SHIELD OFFLINE';
  } else {
    // `full_showcase` (18.0 s complete combat lifecycle)
    if (p < 0.12) {
      // 01. Neutral perimeter scan (stowed)
      const t = remap(p, 0, 0.12);
      eyeState = 'neutral';
      headYaw = Math.sin(t * Math.PI * 2) * 0.32;
      torsoYaw = headYaw * 0.18;
      targetBearingDeg = headYaw * RAD2DEG;
      phaseLabel = '01 // NEUTRAL PERIMETER SCAN (SHIELD STOWED)';
    } else if (p < 0.28) {
      // 02. Sequential Engage: Left Arm Forward -> Blue Shield Deploy -> Carbine Into U-Notch
      const t = remap(p, 0.12, 0.28);
      eyeState = t < 0.16 ? 'suspicious' : t < 0.4 ? 'combat_flare' : 'combat';
      finCharge01 = t < 0.65 ? smoothstep(t / 0.65) : 1 - remap(t, 0.65, 1) * 0.6;
      armRaise01 = smoothstep(remap(t, 0.1, 0.5));
      shieldDeploy01 = easeOutCubic(remap(t, 0.5, 0.8));
      gunSlot01 = smoothstep(remap(t, 0.62, 0.94));
      applyBearingTracking(manualBearing ?? 12, smoothstep(remap(t, 0.08, 0.45)));
      phaseLabel =
        t < 0.5
          ? '02 // ENGAGE — LEFT ARM SWINGING FORWARD'
          : t < 0.82
            ? '03 // ENGAGE — DEPLOYING FLAT THICK BLUE SHIELD'
            : '04 // ENGAGE — CARBINE THREADED INTO GUN SLOT';
    } else if (p < 0.46) {
      // 03. Slow Heavy Dreadnought Phalanx March (2 massive steps)
      const t = remap(p, 0.28, 0.46);
      eyeState = 'combat';
      armRaise01 = 1.0;
      shieldDeploy01 = 1.0;
      gunSlot01 = 1.0;
      gaitBlend = smoothstep(remap(t, 0, 0.12)) * (1 - smoothstep(remap(t, 0.88, 1)));
      speedNorm = 0.82;
      stridePhase = t * Math.PI * 3.2; // slow heavy cadence
      applyBearingTracking(manualBearing ?? Math.sin(t * Math.PI) * 16, 1.0);
      phaseLabel = '05 // SLOW HEAVY DREADNOUGHT PHALANX MARCH';
    } else if (p < 0.64) {
      // 04. Active Phalanx Torso Tracking & Gun-Slot Suppression Bursts
      const t = remap(p, 0.46, 0.64);
      eyeState = 'combat';
      armRaise01 = 1.0;
      shieldDeploy01 = 1.0;
      gunSlot01 = 1.0;
      const bearing = manualBearing ?? Math.sin(t * Math.PI * 2) * 50;
      applyBearingTracking(bearing, 1.0);
      const burst = evalHeavyBurst(t, [0.18, 0.28, 0.38, 0.66, 0.76, 0.86]);
      recoil01 = burst.recoil01;
      muzzleFlashVisible = burst.flashVisible;
      phaseLabel = '06 // TORSO & SHIELD TRACKING + GUN-SLOT BURST FIRE';
    } else if (p < 0.86) {
      // 05. Shield Taking Damage: Cobalt Blue -> Electric Magenta -> Signal Crimson Red!
      const t = remap(p, 0.64, 0.86);
      eyeState = 'combat';
      armRaise01 = 1.0;
      shieldDeploy01 = 1.0;
      gunSlot01 = 1.0;
      shieldHealth01 = clamp01(1.0 - t * 0.92);
      const hits = [0.12, 0.3, 0.5, 0.7, 0.88];
      for (const h of hits) {
        const dt = t - h;
        if (dt >= 0 && dt < 0.1) shieldHitPulse01 = Math.max(shieldHitPulse01, 1 - dt / 0.1);
      }
      applyBearingTracking(manualBearing ?? 14, 1.0);
      const cLbl = classifyShieldColor(1, manualHealth ?? shieldHealth01);
      phaseLabel = `07 // SHIELD TAKING DAMAGE — ${cLbl} (${Math.round((manualHealth ?? shieldHealth01) * 100)}%)`;
    } else if (p < 0.95) {
      // 06. Shield Shatter & Overheat Vent
      const t = remap(p, 0.86, 0.95);
      eyeState = 'combat';
      armRaise01 = 1.0 - smoothstep(remap(t, 0.5, 1)) * 0.35;
      shieldHealth01 = 0.0;
      shieldDeploy01 = 1.0 - easeOutCubic(remap(t, 0, 0.3));
      gunSlot01 = 1.0 - smoothstep(remap(t, 0.5, 1)) * 0.35;
      shieldVent01 = Math.sin(t * Math.PI);
      flinch01 = (1 - t) * 0.7;
      flinchDir = -1;
      applyBearingTracking(manualBearing ?? 14, 0.75);
      phaseLabel = '08 // SHIELD SHATTERED — DORSAL CAPACITOR VENT';
    } else {
      // 07. Smooth reset back to neutral patrol
      const t = remap(p, 0.95, 1.0);
      eyeState = 'neutral';
      armRaise01 = (1 - smoothstep(t)) * 0.65;
      gunSlot01 = (1 - smoothstep(t)) * 0.65;
      shieldDeploy01 = 0;
      shieldHealth01 = 1.0;
      phaseLabel = '09 // RE-STABILIZING PHALANX SYSTEMS';
    }
  }

  // Apply manual Studio Shield Integrity override (so user/QA can inspect Blue / Magenta / Red / 0% on ANY clip!)
  if (manualHealth !== null) {
    shieldHealth01 = manualHealth;
    if (manualHealth <= 0.01 && shieldDeploy01 > 0) {
      shieldDeploy01 = 0;
      shieldVent01 = Math.max(shieldVent01, 0.85);
    } else if (
      manualHealth > 0.01 &&
      (clip === 'shield_damage' || clip === 'phalanx_fire')
    ) {
      shieldDeploy01 = 1.0;
    }
  }

  rig.setEyeState(eyeState, timeSec);

  const { stompImpact01 } = applyDreadnoughtGait(
    rig,
    stridePhase,
    gaitBlend,
    speedNorm,
    Math.max(armRaise01, gunSlot01),
    pivotStepBlend,
    timeSec,
    0
  );

  applyPhalanxUpperBody(rig, {
    armRaise01,
    shieldDeploy01,
    gunSlot01,
    shieldHealth01,
    shieldHitPulse01,
    shieldVent01,
    torsoYaw,
    headYaw,
    aimPitch: 0,
    recoil01,
    muzzleFlashVisible,
    stompImpact01,
    stridePhase,
    gaitBlend,
    flinch01,
    flinchDir,
    finCharge01,
    timeSec,
    phaseSeed: 0,
  });

  return {
    clip,
    progress01: p,
    phaseLabel,
    eyeState,
    armRaise01,
    shieldDeploy01,
    shieldHealth01,
    shieldColorLabel: classifyShieldColor(shieldDeploy01, shieldHealth01),
    torsoYawDeg: torsoYaw * RAD2DEG,
    headYawDeg: headYaw * RAD2DEG,
    targetBearingDeg,
    gaitBlend,
    recoil01,
    muzzleFlashVisible,
    stompImpact01,
  };
}

/**
 * Live-Combat Real-Time Animation Controller for in-game UESC Heavy Shield Troopers.
 * Ready to drop directly into `WorldRenderer.syncEnemies()` when integrating `UESC-HVY` into combat:
 *  - Slower, heavier dreadnought footstep cadence (`~0.58×` base `UESC-02` step frequency)
 *  - Sequential engage: left arm swings forward FIRST -> hard-light shield deploys -> carbine locks into U-notch
 *  - Smooth continuous Blue -> Magenta -> Red shield damage tinting + impact brace flashes + 0% shatter venting
 *  - Decoupled lower-body yaw vs active upper-torso turret rotation tracking the player
 */
export function applyUescHeavyTrooperLiveState(
  rig: UescHeavyTrooperRig,
  state: UescHeavyTrooperLiveState,
  params: UescHeavyTrooperLiveParams
): { lowerYaw: number; eyeState: UescEyeState; shieldDeploy01: number; shieldColorLabel: ShieldColorLabel } {
  const dt = clamp(params.dt, 0.001, 0.1);
  if (!state.initializedYaw) {
    state.lowerYaw = params.simYaw;
    state.initializedYaw = true;
  }

  // Trigger brief crimson engagement flare burst on entering combat
  if (params.alertState === 'combat' && state.prevAlertState !== 'combat') {
    state.engagePopTimer = 0.55;
  }
  state.prevAlertState = params.alertState;
  state.engagePopTimer = Math.max(0, state.engagePopTimer - dt);

  // Track shield health & impact flash
  const prevShieldHp = state.shieldHealth01;
  state.shieldHealth01 = clamp01(params.shieldHealth01);
  if (params.shieldJustHit || state.shieldHealth01 < prevShieldHp - 0.005) {
    state.shieldHitTimer = 0.24;
  }
  if (state.shieldHealth01 <= 0.01 && prevShieldHp > 0.01) {
    state.shieldBreakTimer = 1.1;
  }
  state.shieldHitTimer = Math.max(0, state.shieldHitTimer - dt);
  state.shieldBreakTimer = Math.max(0, state.shieldBreakTimer - dt);

  // Detect chassis hit flinch
  if (params.hitFlash > 0.2 && state.prevHitFlash <= 0.2) {
    state.flinchTimer = 0.42;
    state.flinchDir = Math.sin(params.timeSec * 19 + params.phaseSeed) >= 0 ? 1 : -1;
  }
  state.prevHitFlash = params.hitFlash;
  state.flinchTimer = Math.max(0, state.flinchTimer - dt);

  // Track suppression gun bursts
  if (params.justFired) {
    state.flashTimer = 0.075;
    state.recoilTimer = 0.2;
  }
  state.flashTimer = Math.max(0, state.flashTimer - dt);
  state.recoilTimer = Math.max(0, state.recoilTimer - dt);

  // Horizontal movement speed & slower dreadnought stride accumulator (`~0.58×` base trooper frequency!)
  const speed = Math.hypot(params.vx, params.vz);
  state.smoothedSpeed = lerp(state.smoothedSpeed, speed, clamp01(dt * 7));
  const moving = state.smoothedSpeed > 0.14 && !params.isStunned;
  state.moveBlend = lerp(state.moveBlend, moving ? 1 : 0, clamp01(dt * 6.5));
  const speedNorm = clamp01(state.smoothedSpeed / 2.8);

  if (state.moveBlend > 0.02) {
    // Slower heavy angular step rate (`3.1 rad/s` ≈ 2.0 s full stride cycle = 1.0 s per heavy step!)
    const stepOmega = 2.6 + 1.15 * speedNorm;
    state.stridePhase = (state.stridePhase + dt * stepOmega) % (Math.PI * 200);
  }

  // Sequential engage choreography:
  // 1) Left arm swings in front FIRST (`armRaiseBlend`)
  // 2) ONLY once armRaiseBlend > 0.82 (and shield HP > 0 & not stunned) does `shieldDeployBlend` expand!
  // 3) Right arm threads carbine into U-notch (`gunSlotBlend`)
  const wantsCombat = params.alertState === 'combat' && !params.isStunned;
  const armGoal = wantsCombat ? 1 : 0;
  state.armRaiseBlend = lerp(state.armRaiseBlend, armGoal, clamp01(dt * (wantsCombat ? 4.2 : 3.0)));

  const canDeployShield = wantsCombat && state.armRaiseBlend > 0.82 && state.shieldHealth01 > 0.01;
  state.shieldDeployBlend = lerp(
    state.shieldDeployBlend,
    canDeployShield ? 1 : 0,
    clamp01(dt * (canDeployShield ? 6.5 : 8.5))
  );

  const canSlotGun = wantsCombat && state.armRaiseBlend > 0.55;
  state.gunSlotBlend = lerp(state.gunSlotBlend, canSlotGun ? 1 : 0, clamp01(dt * 5.0));

  // Decoupled lower-body yaw vs active upper-torso turret rotation toward target
  let desiredTorsoYaw = 0;
  let desiredHeadYaw = 0;
  let desiredAimPitch = 0;

  if (params.hasTarget && !params.isStunned) {
    const dx = params.targetX - params.renderX;
    const dz = params.targetZ - params.renderZ;
    const horizDist = Math.max(0.25, Math.hypot(dx, dz));
    const worldTargetYaw = Math.atan2(dx, dz);
    const dy = params.targetY - (params.renderY + 1.48);
    desiredAimPitch = clamp(Math.atan2(dy, horizDist), -0.26, 0.26);

    if (moving) {
      const moveYaw = Math.atan2(params.vx, params.vz);
      state.lowerYaw = wrapAngle(state.lowerYaw + wrapAngle(moveYaw - state.lowerYaw) * clamp01(dt * 3.6));
    } else {
      const relYaw = wrapAngle(worldTargetYaw - state.lowerYaw);
      if (Math.abs(relYaw) > PIVOT_STEP_THRESHOLD) {
        state.lowerYaw = wrapAngle(state.lowerYaw + relYaw * clamp01(dt * 2.4));
        state.pivotStepBlend = lerp(state.pivotStepBlend, 1, clamp01(dt * 6));
      } else {
        state.pivotStepBlend = lerp(state.pivotStepBlend, 0, clamp01(dt * 5));
      }
    }

    const relToLower = wrapAngle(worldTargetYaw - state.lowerYaw);
    if (wantsCombat) {
      desiredTorsoYaw = clamp(relToLower * 0.82, -MAX_HEAVY_TORSO_YAW, MAX_HEAVY_TORSO_YAW);
      desiredHeadYaw = clamp(relToLower - desiredTorsoYaw, -MAX_HEAVY_HEAD_YAW, MAX_HEAVY_HEAD_YAW);
    } else if (params.alertState === 'suspicious') {
      desiredTorsoYaw = clamp(relToLower * 0.28, -0.35, 0.35);
      desiredHeadYaw = clamp(relToLower * 0.65, -MAX_HEAVY_HEAD_YAW, MAX_HEAVY_HEAD_YAW);
    }
  } else {
    state.pivotStepBlend = lerp(state.pivotStepBlend, 0, clamp01(dt * 5));
    if (moving) {
      const moveYaw = Math.atan2(params.vx, params.vz);
      state.lowerYaw = wrapAngle(state.lowerYaw + wrapAngle(moveYaw - state.lowerYaw) * clamp01(dt * 3.8));
    } else {
      state.lowerYaw = wrapAngle(state.lowerYaw + wrapAngle(params.simYaw - state.lowerYaw) * clamp01(dt * 2.6));
    }
  }

  state.torsoYaw = lerp(state.torsoYaw, desiredTorsoYaw, clamp01(dt * 6.0));
  state.headYaw = lerp(state.headYaw, desiredHeadYaw, clamp01(dt * 9.5));
  state.aimPitch = lerp(state.aimPitch, desiredAimPitch, clamp01(dt * 7.5));

  // Resolve eye state
  let eyeState: UescEyeState = 'neutral';
  if (params.isStunned) {
    eyeState = 'stunned';
  } else if (params.alertState === 'combat') {
    eyeState = state.engagePopTimer > 0 ? 'combat_flare' : 'combat';
  } else if (params.alertState === 'suspicious' || params.perception > 0.45) {
    eyeState = 'suspicious';
  }

  resetHeavyRigToRest(rig);
  rig.setEyeState(eyeState, params.timeSec);

  if (params.isStunned) {
    const j1 = Math.sin(params.timeSec * 56 + params.phaseSeed) * 0.1;
    const j2 = Math.cos(params.timeSec * 44 + params.phaseSeed) * 0.08;
    applyPhalanxUpperBody(rig, {
      armRaise01: 0.3,
      shieldDeploy01: 0,
      gunSlot01: 0.2,
      shieldHealth01: state.shieldHealth01,
      shieldHitPulse01: 0,
      shieldVent01: 0.65,
      torsoYaw: j1,
      headYaw: -j2 * 1.4,
      aimPitch: 0,
      recoil01: 0,
      muzzleFlashVisible: false,
      stompImpact01: 0,
      stridePhase: 0,
      gaitBlend: 0,
      flinch01: 0.55,
      flinchDir: j1 >= 0 ? 1 : -1,
      finCharge01: 0,
      timeSec: params.timeSec,
      phaseSeed: params.phaseSeed,
    });
    return {
      lowerYaw: state.lowerYaw,
      eyeState,
      shieldDeploy01: 0,
      shieldColorLabel: 'OFFLINE',
    };
  }

  const { stompImpact01 } = applyDreadnoughtGait(
    rig,
    state.stridePhase,
    state.moveBlend,
    speedNorm,
    Math.max(state.armRaiseBlend, state.gunSlotBlend),
    state.pivotStepBlend,
    params.timeSec,
    params.phaseSeed
  );

  const flinch01 = state.flinchTimer > 0 ? clamp01(state.flinchTimer / 0.42) : 0;
  const shieldHitPulse01 = state.shieldHitTimer > 0 ? clamp01(state.shieldHitTimer / 0.24) : 0;
  const shieldVent01 = state.shieldBreakTimer > 0 ? Math.sin(clamp01(state.shieldBreakTimer / 1.1) * Math.PI) : 0;
  const recoil01 = state.recoilTimer > 0 ? Math.pow(clamp01(state.recoilTimer / 0.2), 1.6) : 0;

  applyPhalanxUpperBody(rig, {
    armRaise01: state.armRaiseBlend,
    shieldDeploy01: state.shieldDeployBlend,
    gunSlot01: state.gunSlotBlend,
    shieldHealth01: state.shieldHealth01,
    shieldHitPulse01,
    shieldVent01,
    torsoYaw: state.torsoYaw,
    headYaw: state.headYaw,
    aimPitch: state.aimPitch,
    recoil01,
    muzzleFlashVisible: state.flashTimer > 0,
    stompImpact01,
    stridePhase: state.stridePhase,
    gaitBlend: state.moveBlend,
    flinch01,
    flinchDir: state.flinchDir,
    finCharge01: state.engagePopTimer > 0 ? 0.85 : 0,
    timeSec: params.timeSec,
    phaseSeed: params.phaseSeed,
  });

  return {
    lowerYaw: state.lowerYaw,
    eyeState,
    shieldDeploy01: state.shieldDeployBlend,
    shieldColorLabel: classifyShieldColor(state.shieldDeployBlend, state.shieldHealth01),
  };
}
