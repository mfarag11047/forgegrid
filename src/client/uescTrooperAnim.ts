import * as THREE from 'three';
import { type UescEyeState, type UescTrooperRig } from './uescTrooperMesh';

/**
 * Pure procedural Three.js animation engine for the UESC Security Trooper (`UESC-02`).
 *
 * 100% headless-safe (zero DOM imports) so it can be verified directly in Node.js (`tsx`)
 * and driven deterministically by both:
 *  - The live 60 FPS Animation Studio (`?animInspect=uesc_trooper`), and
 *  - Every live UESC Security Trooper in `WorldRenderer.syncEnemies()`.
 *
 * Core Bungie Marathon (2025) UESC Mech Animation Suite:
 *  1. `engage_lock`: 3-state Marathon optical progression — White neutral mosaic -> Yellow
 *     suspicious bracket flicker -> Blazing Crimson-Red eye-bar ignition + anamorphic flare burst,
 *     crisp servo head-snap, and two-handed carbine raise into squared combat stance.
 *  2. `heavy_march`: Heavy intentional robotic footsteps — stepped mechanical thigh lift,
 *     deliberate knee drive, pre-impact ankle dorsiflexion & flat-sole heel stomp, sharp
 *     hydraulic weight absorption dip, lateral balance shift, shoulder clunk & antenna whip.
 *  3. `attack_track`: Active-attack independent upper-torso rotation (`waistPivot.rotation.y` up
 *     to ±64° + faster `headPivot` servo lead) keeping chest, shoulders, and shouldered UESC
 *     Pulse Carbine locked dead-on onto the player/target while boots stay planted or perform
 *     heavy mechanical pivot-steps; includes dead-level two-handed aiming & burst recoil!
 *  4. `patrol_idle`: Heavy hydraulic idle settle + crisp stepped 3-point perimeter head scans.
 *  5. `hit_flinch`: Metallic armor impact stagger + damped antenna ring & rapid servo recovery.
 *  6. `stun_shock`: Arc Stun Baton high-frequency electrical paralysis convulsion & visor glitch.
 *  7. `full_showcase`: Seamless 14.0s combat lifecycle loop showcasing every state in sequence.
 */

export type UescTrooperAnimClip =
  | 'full_showcase'
  | 'patrol_idle'
  | 'heavy_march'
  | 'engage_lock'
  | 'attack_track'
  | 'hit_flinch'
  | 'stun_shock';

export const UESC_TROOPER_ANIM_DURATIONS: Record<UescTrooperAnimClip, number> = {
  full_showcase: 14.0,
  patrol_idle: 4.2,
  heavy_march: 2.6,
  engage_lock: 2.4,
  attack_track: 5.2,
  hit_flinch: 1.4,
  stun_shock: 2.2,
};

export interface UescTrooperAnimSnapshot {
  clip: UescTrooperAnimClip;
  progress01: number;
  phaseLabel: string;
  eyeState: UescEyeState;
  torsoYawDeg: number;
  headYawDeg: number;
  targetBearingDeg: number;
  gaitBlend: number;
  combatBlend: number;
  recoil01: number;
  muzzleFlashVisible: boolean;
  stompImpact01: number;
}

export interface UescTrooperStudioClipOptions {
  /** Optional manual target bearing override in degrees [-85..+85] (used in attack_track / showcase) */
  overrideTargetBearingDeg?: number | null;
}

export interface UescTrooperLiveState {
  lowerYaw: number;
  initializedYaw: boolean;
  torsoYaw: number;
  headYaw: number;
  aimPitch: number;
  combatBlend: number;
  suspBlend: number;
  engagePopTimer: number;
  prevAlertState: 'neutral' | 'suspicious' | 'combat';
  stridePhase: number;
  moveBlend: number;
  smoothedSpeed: number;
  pivotStepBlend: number;
  flashTimer: number;
  recoilTimer: number;
  flinchTimer: number;
  flinchDir: number;
  prevHitFlash: number;
}

export interface UescTrooperLiveParams {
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
  isStunned: boolean;
  hitFlash: number;
  justFired: boolean;
  phaseSeed: number;
}

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

const MAX_TORSO_YAW = 1.12; // ~64° heavy mech waist swivel
const MAX_HEAD_YAW = 0.54; // ~31° independent neck/head servo lead
const PIVOT_STEP_THRESHOLD = 0.96; // ~55° before planted feet trigger heavy turn-steps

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

export function getUescTrooperClipDuration(clip: UescTrooperAnimClip): number {
  return UESC_TROOPER_ANIM_DURATIONS[clip];
}

export function createUescTrooperLiveState(initialYaw = 0): UescTrooperLiveState {
  return {
    lowerYaw: initialYaw,
    initializedYaw: false,
    torsoYaw: 0,
    headYaw: 0,
    aimPitch: 0,
    combatBlend: 0,
    suspBlend: 0,
    engagePopTimer: 0,
    prevAlertState: 'neutral',
    stridePhase: 0,
    moveBlend: 0,
    smoothedSpeed: 0,
    pivotStepBlend: 0,
    flashTimer: 0,
    recoilTimer: 0,
    flinchTimer: 0,
    flinchDir: 1,
    prevHitFlash: 0,
  };
}

/**
 * Cleanly resets all 28 rig pivots back to neutral rest coordinates so clip transitions
 * or stun recoveries never leak stale transforms.
 */
function resetRigToRest(rig: UescTrooperRig): void {
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);

  rig.pelvisGroup.rotation.set(0, 0, 0);
  rig.waistPivot.rotation.set(0, 0, 0);
  rig.upperBody.rotation.set(0, 0, 0);

  rig.backpackGroup.position.set(0, 0.38, -0.245);
  rig.backpackGroup.rotation.set(0.16, 0, 0);
  rig.antennaPivot.rotation.set(0, 0, 0);

  rig.neckPivot.rotation.set(0, 0, 0);
  rig.headPivot.rotation.set(0, 0, 0);

  rig.lShoulderArmor.position.set(0.36, 0.48, 0);
  rig.lShoulderArmor.rotation.set(0, 0, -0.14);
  rig.rShoulderArmor.position.set(-0.36, 0.48, 0);
  rig.rShoulderArmor.rotation.set(0, 0, 0.14);

  rig.leftArm.rotation.set(-0.08, 0, -0.06);
  rig.lElbow.rotation.set(-0.28, 0, 0);
  rig.lWrist.rotation.set(0.08, 0.36, -0.06);

  rig.weaponArm.rotation.set(-0.18, -0.06, 0.08);
  rig.rElbow.rotation.set(-0.62, 0.02, 0);
  rig.rWrist.rotation.set(0, 0, 0);
  rig.rifleGroup.position.set(-0.02, -0.08, 0.14);
  rig.rifleGroup.rotation.set(0.84, 0, 0);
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
 * Heavy Intentional Robotic Stride Generator:
 * Drives asymmetric stepped leg lift, hydraulic knee drive, pre-impact ankle dorsiflexion,
 * flat-sole stomp slap, heavy vertical stomp dip, lateral balance roll, shoulder clunk & antenna whip.
 */
function applyHeavyRoboticGait(
  rig: UescTrooperRig,
  stridePhase: number,
  gaitBlend: number,
  speedNorm: number,
  combatBlend: number,
  pivotStepBlend: number,
  timeSec: number,
  phaseSeed: number
): { stompImpact01: number } {
  const b = clamp01(gaitBlend);
  const p = clamp01(pivotStepBlend);
  const stepPresence = Math.max(b, p * 0.72);

  // Heavy deliberate stride amplitude (shorter & wider-planted in combat or in-place pivot-stepping)
  const forwardAmp = (0.34 + 0.11 * speedNorm) * (1 - 0.16 * combatBlend) * b + 0.17 * p * (1 - b);

  // Asymmetric robotic lift curve: deliberate pause -> crisp mechanical lift -> heavy stomp down
  const driveLeg = (
    leg: UescTrooperRig['leftLeg'],
    phase: number,
    combatHipBias: number,
    combatKneeBias: number,
    stanceOutRoll: number
  ): number => {
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    // Weighted mechanical swing: slightly squared sine makes steps feel intentional & locked
    const shapedSwing = Math.sign(s) * Math.pow(Math.abs(s), 0.82);

    // Knee bends crisply on forward swing lift, locks nearly straight right before heel-strike, then cushions!
    const swingLift = Math.pow(Math.max(0, c), 1.35) * (0.72 + 0.14 * speedNorm);
    const stompCushion = Math.pow(Math.max(0, Math.sin(phase - 0.72)), 2.8) * 0.24;

    // Ankle dorsiflexes (+toe up / negative X) before heel strike, then snaps flat on impact, pushes off on toe-off!
    const preStrikeDorsi = Math.pow(Math.max(0, Math.sin(phase + 0.35)), 2.0) * -0.22;
    const pushOffPlantar = Math.pow(Math.max(0, -Math.sin(phase + 0.15)), 1.6) * 0.26;

    // Forefoot/toe articulates cleanly on push-off & slams flat on heavy footfall
    const toeFlex = Math.pow(Math.max(0, -Math.sin(phase - 0.1)), 1.8) * -0.28;

    const idleStand = 1 - stepPresence;
    leg.hip.rotation.x = -shapedSwing * forwardAmp + combatHipBias * combatBlend * idleStand;
    leg.hip.rotation.z = stanceOutRoll * (0.045 * combatBlend + 0.02 * stepPresence);
    leg.knee.rotation.x =
      (0.05 + swingLift + stompCushion) * stepPresence + combatKneeBias * combatBlend * idleStand;
    leg.ankle.rotation.x = (preStrikeDorsi + pushOffPlantar) * stepPresence - combatKneeBias * 0.45 * combatBlend * idleStand;
    leg.toePivot.rotation.x = toeFlex * stepPresence;

    // Impact pulse right at heel-strike (`phase ≈ 0.72 + 2πk`)
    return Math.pow(Math.max(0, Math.sin(phase - 0.65)), 5.0) * stepPresence;
  };

  // Left leg (+X) slightly forward in planted combat stance, right leg (-X) braced back
  const leftImpact = driveLeg(rig.leftLeg, stridePhase, -0.14, 0.22, 1);
  const rightImpact = driveLeg(rig.rightLeg, stridePhase + Math.PI, 0.14, 0.22, -1);
  const stompImpact01 = clamp01(Math.max(leftImpact, rightImpact));

  // Heavy double-frequency hydraulic stomp dip + crisp mechanical weight-shift roll
  const stompDip = -stompImpact01 * (0.044 + 0.016 * speedNorm) + Math.cos(stridePhase * 2) * 0.014 * stepPresence;
  const idleHydraulic = Math.sin(timeSec * 1.45 + phaseSeed) * 0.008 * (1 - stepPresence);
  const combatCrouch = -0.042 * combatBlend * (1 - stepPresence);

  rig.bodyPivot.position.y = stompDip + idleHydraulic + combatCrouch;
  // Heavy weight transfer directly onto the planted stance leg
  rig.bodyPivot.rotation.z = Math.sin(stridePhase) * (0.048 + 0.014 * speedNorm) * stepPresence;
  // Subtle pelvic counter-yaw during heavy march
  rig.pelvisGroup.rotation.y = -Math.sin(stridePhase) * 0.065 * b;

  // Heavy mech forward torso inclination while marching + slight stance brace in combat
  rig.waistPivot.rotation.x = (0.045 + 0.05 * speedNorm) * b + 0.04 * combatBlend + stompImpact01 * 0.025;

  // Secondary mechanical follow-through: backpack jolt, shoulder armor clunk & dorsal antenna whip!
  rig.backpackGroup.position.y = 0.38 - stompImpact01 * 0.018;
  rig.backpackGroup.rotation.x = 0.16 + stompImpact01 * 0.035;
  rig.antennaPivot.rotation.x = Math.sin(stridePhase * 2 - 0.9) * 0.11 * stepPresence + stompImpact01 * 0.09 + Math.sin(timeSec * 2.1 + phaseSeed) * 0.02;
  rig.antennaPivot.rotation.z = Math.cos(stridePhase) * 0.055 * stepPresence;

  const shoulderClunk = stompImpact01 * 0.016;
  rig.lShoulderArmor.position.y = 0.48 - shoulderClunk;
  rig.rShoulderArmor.position.y = 0.48 - shoulderClunk;

  return { stompImpact01 };
}

/**
 * Applies the unified UESC Trooper upper-body combat stance, independent torso/head target tracking,
 * two-handed shouldered UESC Carbine aiming, burst recoil, muzzle flash, and hit-flinch stagger.
 */
function applyUpperBodyAndWeapons(
  rig: UescTrooperRig,
  opts: {
    torsoYaw: number;
    headYaw: number;
    aimPitch: number;
    combatBlend: number;
    suspBlend: number;
    engagePop01: number;
    stridePhase: number;
    gaitBlend: number;
    recoil01: number;
    flash01: number;
    flinch01: number;
    flinchDir: number;
    timeSec: number;
    phaseSeed: number;
  }
): void {
  const {
    torsoYaw,
    headYaw,
    aimPitch,
    combatBlend,
    suspBlend,
    engagePop01,
    stridePhase,
    gaitBlend,
    recoil01,
    flash01,
    flinch01,
    flinchDir,
    timeSec,
    phaseSeed,
  } = opts;

  const cb = clamp01(combatBlend);
  const sb = clamp01(suspBlend);
  const rec = clamp01(recoil01);
  const fl = clamp01(flinch01);

  // ---- 1. Active Torso Rotation Toward Player/Target + Recoil & Hit-Flinch ----
  // Subtle march counter-twist when neutral; full authoritative servo lock onto target when suspicious/combat!
  const marchTwist = Math.sin(stridePhase) * 0.075 * gaitBlend * (1 - cb);
  const flinchYaw = fl * 0.26 * flinchDir;
  const flinchPitch = -fl * 0.24;

  rig.waistPivot.rotation.y = torsoYaw + marchTwist + flinchYaw;
  rig.upperBody.rotation.x = aimPitch * 0.55 * cb - rec * 0.048 + flinchPitch;
  rig.upperBody.rotation.z = fl * 0.1 * flinchDir;

  // ---- 2. Articulated Neck & Cantilevered UESC Head Servo Lead ----
  // Neck cranes slightly forward in alert/combat; pops sharply on engagement ignition
  rig.neckPivot.rotation.x = 0.06 * sb + 0.09 * cb + engagePop01 * 0.05 - fl * 0.18;
  rig.headPivot.rotation.y = headYaw - fl * 0.22 * flinchDir;
  rig.headPivot.rotation.x = aimPitch * 0.45 * (cb + sb * 0.5) - rec * 0.025 - fl * 0.16;
  rig.headPivot.rotation.z = -fl * 0.08 * flinchDir;

  // ---- 3. Independent Shoulder Armor Caps (Hike Taut on Combat Lock & Recoil!) ----
  const hike = cb * 0.022 + engagePop01 * 0.024 + rec * 0.012;
  rig.lShoulderArmor.position.y += hike;
  rig.rShoulderArmor.position.y += hike;
  rig.rShoulderArmor.rotation.x = -cb * 0.18 - rec * 0.08;
  rig.lShoulderArmor.rotation.x = -cb * 0.14;

  // ---- 4. Right Weapon Arm (-X) + Two-Handed Shouldered UESC Carbine Aim ----
  // Patrol rest angles (exact verified pose from uescTrooperMesh.ts):
  //   weaponArm: (-0.18, -0.06, 0.08), rElbow: (-0.62, 0.02, 0), rifleGroup: pos(-0.02, -0.08, 0.14), rot(0.84, 0, 0)
  // Combat dead-level shouldered aim:
  //   weaponArm.x (-0.94) + rElbow.x (-0.63) = -1.5708 (-PI/2), rifleGroup.x = +1.5708 (+PI/2)
  //   => net barrel pitch = 0.000 rad (100% dead-level straight along +Z of upperBody!)
  const readyLift = sb * 0.45 * (1 - cb);
  const armBlend = clamp01(cb + readyLift);
  const walkSway = Math.cos(stridePhase) * 0.045 * gaitBlend * (1 - cb * 0.72);
  const riflePitch = aimPitch * 0.45 * cb;

  const rArmX = lerp(-0.18 + walkSway, -0.94 + riflePitch + walkSway * 0.35, armBlend) - rec * 0.065 + fl * 0.26;
  const rArmY = lerp(-0.06, 0.0, armBlend) - fl * 0.15;
  const rArmZ = lerp(0.08, 0.0, armBlend) + fl * 0.12;
  rig.weaponArm.rotation.set(rArmX, rArmY, rArmZ);

  const rElbowX = lerp(-0.62, -Math.PI * 0.5 + 0.94, armBlend) - rec * 0.09 + fl * 0.16;
  const rElbowY = lerp(0.02, 0.0, armBlend);
  rig.rElbow.rotation.set(rElbowX, rElbowY, 0);

  rig.rWrist.rotation.set(0, 0, 0);

  // Smoothly tuck carbine slightly inward toward right shoulder pocket in combat aim
  rig.rifleGroup.position.set(
    lerp(-0.02, 0.075, armBlend),
    lerp(-0.08, -0.045, armBlend),
    lerp(0.14, 0.085, armBlend) - rec * 0.055
  );
  // Exact pitch cancellation so barrel aims dead-level forward along torso +Z in combat!
  rig.rifleGroup.rotation.set(lerp(0.84, Math.PI * 0.5, armBlend), 0, 0);

  // Heavy mechanical bolt/barrel recoil slide blowback
  rig.rifleSlide.position.z = -rec * 0.095;

  // ---- 5. Left Support Arm (+X, Iconic Grey `6` Glove) ----
  // Patrol: heavy robotic opposite-leg arm swing -> Combat: swings crisply across to brace the forward handguard!
  const lPatrolSwing = Math.sin(stridePhase) * 0.32 * gaitBlend;
  const lArmX = lerp(-0.08 + lPatrolSwing, -0.94 + riflePitch + walkSway * 0.3, cb) - sb * 0.22 * (1 - cb) - rec * 0.045 + fl * 0.24;
  const lArmY = lerp(0.0, -0.62, cb) - sb * 0.18 * (1 - cb);
  const lArmZ = lerp(-0.06, -0.14, cb) - fl * 0.16;
  rig.leftArm.rotation.set(lArmX, lArmY, lArmZ);

  const lPatrolElbow = -0.28 - Math.max(0, -Math.sin(stridePhase)) * 0.18 * gaitBlend;
  const lElbowX = lerp(lPatrolElbow, -0.62, cb) - sb * 0.18 * (1 - cb) - rec * 0.05;
  const lElbowY = lerp(0, -0.22, cb);
  rig.lElbow.rotation.set(lElbowX, lElbowY, 0);

  rig.lWrist.rotation.set(
    lerp(0.08, -0.12, cb),
    lerp(0.36, -0.35, cb),
    lerp(-0.06, 0.25, cb)
  );

  // ---- 6. Dynamic 3D Crimson Starburst Muzzle Flash & Antenna Recoil Whip ----
  if (flash01 > 0.01) {
    rig.muzzleFlashGroup.visible = true;
    const fScale = 0.65 + flash01 * 0.85;
    rig.muzzleFlashGroup.scale.setScalar(fScale);
    rig.muzzleFlashGroup.rotation.z = timeSec * 52 + phaseSeed;
  } else {
    rig.muzzleFlashGroup.visible = false;
    rig.muzzleFlashGroup.scale.setScalar(0.0001);
  }

  rig.antennaPivot.rotation.x += rec * 0.16 + fl * Math.sin(timeSec * 36) * 0.28;
  rig.antennaPivot.rotation.z += fl * Math.cos(timeSec * 31) * 0.18 * flinchDir;
}

/**
 * High-frequency electrical Arc Stun Baton paralysis convulsion.
 */
function applyElectricalStunPose(rig: UescTrooperRig, timeSec: number, phaseSeed: number): void {
  const jx = Math.sin(timeSec * 62 + phaseSeed) * 0.036;
  const jz = Math.cos(timeSec * 54 + phaseSeed * 2) * 0.03;

  rig.bodyPivot.position.set(jx, -0.095 + Math.sin(timeSec * 46) * 0.022, jz);
  rig.bodyPivot.rotation.z = Math.sin(timeSec * 40) * 0.11;

  rig.leftLeg.hip.rotation.set(-0.22, 0, 0.06);
  rig.leftLeg.knee.rotation.set(0.42, 0, 0);
  rig.leftLeg.ankle.rotation.set(-0.2, 0, 0);
  rig.rightLeg.hip.rotation.set(0.14, 0, -0.06);
  rig.rightLeg.knee.rotation.set(0.36, 0, 0);
  rig.rightLeg.ankle.rotation.set(-0.18, 0, 0);

  rig.waistPivot.rotation.set(0.24 + Math.sin(timeSec * 34) * 0.07, Math.cos(timeSec * 29) * 0.15, 0);
  rig.upperBody.rotation.set(0.06, 0, Math.sin(timeSec * 38) * 0.06);
  rig.neckPivot.rotation.set(0.14 + Math.sin(timeSec * 44) * 0.08, 0, 0);
  rig.headPivot.rotation.set(Math.sin(timeSec * 42) * 0.16, Math.cos(timeSec * 48) * 0.24, Math.sin(timeSec * 36) * 0.1);

  rig.weaponArm.rotation.set(0.18 + Math.cos(timeSec * 42) * 0.2, -0.1, 0.16);
  rig.rElbow.rotation.set(-0.42 + Math.sin(timeSec * 46) * 0.18, 0, 0);
  rig.leftArm.rotation.set(-0.48 + Math.sin(timeSec * 44) * 0.22, -0.18, -0.22);
  rig.lElbow.rotation.set(-0.72 + Math.cos(timeSec * 40) * 0.2, 0, 0);

  rig.antennaPivot.rotation.set(Math.sin(timeSec * 55) * 0.34, 0, Math.cos(timeSec * 50) * 0.26);
  rig.setEyeState('stunned', timeSec);
}

/**
 * Stepped robotic 3-point perimeter head sector scan (crisp servo snap + mechanical hold!).
 */
function evaluateRoboticSectorScan(t01: number): number {
  const seg = (t01 % 1) * 4;
  if (seg < 1) {
    // Hold center -> crisp servo snap left (+24°)
    return lerp(0, 0.42, easeOutCubic(remap(seg, 0.55, 0.92)));
  }
  if (seg < 2) {
    // Hold left -> crisp servo snap right (-24°)
    return lerp(0.42, -0.42, easeOutCubic(remap(seg, 1.48, 1.94)));
  }
  if (seg < 3) {
    // Hold right -> crisp servo snap center
    return lerp(-0.42, 0, easeOutCubic(remap(seg, 2.52, 2.9)));
  }
  // Brief crisp hold center with tiny micro-check
  return Math.sin(remap(seg, 3.2, 3.8) * Math.PI) * 0.04;
}

// ==================== STUDIO CLIP EVALUATOR (ALL 7 CLIPS) ====================

export function updateUescTrooperAnimation(
  rig: UescTrooperRig,
  clip: UescTrooperAnimClip,
  timeSec: number,
  opts: UescTrooperStudioClipOptions = {}
): UescTrooperAnimSnapshot {
  const duration = UESC_TROOPER_ANIM_DURATIONS[clip];
  const localT = ((timeSec % duration) + duration) % duration;
  const progress01 = clamp01(localT / duration);

  resetRigToRest(rig);

  let phaseLabel = 'PATROL STANDBY';
  let eyeState: UescEyeState = 'neutral';
  let torsoYaw = 0;
  let headYaw = 0;
  let aimPitch = 0;
  let targetBearingRad = 0;
  let gaitBlend = 0;
  let combatBlend = 0;
  let suspBlend = 0;
  let engagePop01 = 0;
  let stridePhase = 0;
  let speedNorm = 0;
  let pivotStepBlend = 0;
  let recoil01 = 0;
  let flash01 = 0;
  let flinch01 = 0;
  let flinchDir = 1;
  let isStunned = false;

  const evalAttackTrack = (u: number, tSec: number): void => {
    combatBlend = 1;
    eyeState = 'combat_flare';
    if (opts.overrideTargetBearingDeg !== undefined && opts.overrideTargetBearingDeg !== null) {
      targetBearingRad = clamp(opts.overrideTargetBearingDeg, -85, 85) * DEG2RAD;
    } else {
      // Smooth tactical sweep from center -> +64° left -> -64° right -> center so user sees full torso tracking!
      targetBearingRad = Math.sin(u * Math.PI * 2) * (64 * DEG2RAD);
    }

    // Heavy torso rotates up to ±64° directly toward target; head leads slightly faster!
    torsoYaw = clamp(targetBearingRad * 0.88, -MAX_TORSO_YAW, MAX_TORSO_YAW);
    headYaw = clamp(targetBearingRad - torsoYaw, -MAX_HEAD_YAW, MAX_HEAD_YAW);

    // Subtle heavy pivot-step shuffle whenever target crosses high flank bearings (> 46°)
    const highAngle = remap(Math.abs(targetBearingRad), 44 * DEG2RAD, 62 * DEG2RAD);
    pivotStepBlend = highAngle * 0.65;
    stridePhase = tSec * 3.6;

    // 4 timed controlled burst shots across the clip
    const burstCount = 4;
    const burstSlot = (u * burstCount) % 1;
    const shotEnv = burstSlot < 0.24 ? Math.sin((burstSlot / 0.24) * Math.PI) : 0;
    recoil01 = shotEnv;
    flash01 = burstSlot < 0.09 ? 1 - burstSlot / 0.09 : 0;

    const dirTag = targetBearingRad > 0.14 ? 'TRACK LEFT' : targetBearingRad < -0.14 ? 'TRACK RIGHT' : 'CENTER LOCK';
    phaseLabel = flash01 > 0.05 ? `COMBAT FIRE // ${dirTag}` : `ACTIVE ATTACK // ${dirTag}`;
  };

  if (clip === 'patrol_idle') {
    eyeState = 'neutral';
    headYaw = evaluateRoboticSectorScan(progress01);
    phaseLabel = Math.abs(headYaw) > 0.15 ? 'PERIMETER SECTOR SCAN' : 'HYDRAULIC STANDBY';
  } else if (clip === 'heavy_march') {
    eyeState = 'neutral';
    gaitBlend = 1;
    speedNorm = 0.82;
    stridePhase = progress01 * Math.PI * 4; // 2 full heavy left+right robotic step cycles
    headYaw = Math.sin(progress01 * Math.PI * 2) * 0.14;
    phaseLabel = Math.sin(stridePhase) >= 0 ? 'HEAVY ROBOTIC MARCH // LEFT PLANT' : 'HEAVY ROBOTIC MARCH // RIGHT PLANT';
  } else if (clip === 'engage_lock') {
    if (progress01 < 0.22) {
      eyeState = 'neutral';
      headYaw = lerp(0.28, 0.22, progress01 / 0.22);
      phaseLabel = 'NEUTRAL SCAN // CONTACT DETECTED';
    } else if (progress01 < 0.5) {
      const su = remap(progress01, 0.22, 0.5);
      const flickerYellow = Math.sin(timeSec * 28) > -0.15;
      eyeState = flickerYellow ? 'suspicious' : 'neutral';
      suspBlend = smoothstep(su);
      headYaw = lerp(0.22, 0.0, easeOutCubic(su));
      torsoYaw = lerp(0.08, 0.0, smoothstep(su));
      phaseLabel = 'SUSPICIOUS // YELLOW OPTICAL FLICKER';
    } else {
      const cu = remap(progress01, 0.5, 1.0);
      eyeState = 'combat_flare';
      combatBlend = easeOutCubic(remap(cu, 0.0, 0.42));
      suspBlend = 1 - combatBlend;
      engagePop01 = cu < 0.36 ? Math.sin((cu / 0.36) * Math.PI) : 0;
      pivotStepBlend = cu < 0.32 ? Math.sin((cu / 0.32) * Math.PI) * 0.55 : 0;
      stridePhase = cu * Math.PI * 2;
      phaseLabel = cu < 0.35 ? 'ENGAGEMENT IGNITION // RED EYE FLARE POP!' : 'COMBAT LOCK // CARBINE SHOULDERED';
    }
  } else if (clip === 'attack_track') {
    evalAttackTrack(progress01, localT);
  } else if (clip === 'hit_flinch') {
    combatBlend = 1;
    eyeState = 'combat_flare';
    if (progress01 < 0.14) {
      flinch01 = easeOutCubic(progress01 / 0.14);
      phaseLabel = 'ARMOR IMPACT // TORQUE JOLT';
    } else if (progress01 < 0.65) {
      flinch01 = 1 - smoothstep(remap(progress01, 0.14, 0.65));
      phaseLabel = 'SERVO STABILIZATION // RECOVERING';
    } else {
      flinch01 = 0;
      phaseLabel = 'COMBAT LOCK RESTORED';
    }
  } else if (clip === 'stun_shock') {
    isStunned = true;
    eyeState = 'stunned';
    phaseLabel = 'ARC STUN PARALYSIS // SHORT-CIRCUIT';
  } else {
    // `full_showcase` (14.0s seamless end-to-end combat lifecycle)
    if (localT < 2.2) {
      const u = localT / 2.2;
      eyeState = 'neutral';
      headYaw = evaluateRoboticSectorScan(u * 0.5);
      phaseLabel = '01 // NEUTRAL PERIMETER SCAN';
    } else if (localT < 4.2) {
      const u = (localT - 2.2) / 2.0;
      eyeState = Math.sin(timeSec * 28) > -0.15 ? 'suspicious' : 'neutral';
      suspBlend = smoothstep(u);
      headYaw = lerp(0.32, 0.0, easeOutCubic(u));
      phaseLabel = '02 // SUSPICIOUS CONTACT LOCK';
    } else if (localT < 6.0) {
      const u = (localT - 4.2) / 1.8;
      eyeState = 'combat_flare';
      combatBlend = easeOutCubic(remap(u, 0, 0.45));
      engagePop01 = u < 0.38 ? Math.sin((u / 0.38) * Math.PI) : 0;
      phaseLabel = '03 // RED EYE IGNITION + FLARE POP';
    } else if (localT < 8.4) {
      const u = (localT - 6.0) / 2.4;
      eyeState = 'combat_flare';
      combatBlend = 1;
      gaitBlend = smoothstep(remap(u, 0, 0.16)) * (1 - smoothstep(remap(u, 0.84, 1.0)));
      speedNorm = 0.85;
      stridePhase = u * Math.PI * 4;
      phaseLabel = '04 // HEAVY ROBOTIC COMBAT ADVANCE';
    } else if (localT < 11.4) {
      const u = (localT - 8.4) / 3.0;
      evalAttackTrack(u, localT);
      phaseLabel = '05 // TORSO TARGET-TRACKING BURST FIRE';
    } else if (localT < 12.6) {
      const u = (localT - 11.4) / 1.2;
      combatBlend = 1;
      eyeState = 'combat_flare';
      flinch01 = u < 0.2 ? easeOutCubic(u / 0.2) : 1 - smoothstep(remap(u, 0.2, 0.92));
      phaseLabel = '06 // HEAVY IMPACT HIT-FLINCH';
    } else {
      isStunned = true;
      eyeState = 'stunned';
      phaseLabel = '07 // ELECTRICAL STUN PARALYSIS';
    }
  }

  let stompImpact01 = 0;
  if (isStunned) {
    applyElectricalStunPose(rig, timeSec, 0.4);
  } else {
    rig.setEyeState(eyeState, timeSec);
    // Dramatic engagement ignition anamorphic flare burst!
    if (eyeState === 'combat_flare' && engagePop01 > 0.01) {
      const burstX = 1.0 + engagePop01 * 0.65;
      const burstY = 1.0 + engagePop01 * 0.48;
      rig.flareGroup.scale.set(burstX, burstY, 1);
    }

    const gaitRes = applyHeavyRoboticGait(
      rig,
      stridePhase,
      gaitBlend,
      speedNorm,
      combatBlend,
      pivotStepBlend,
      timeSec,
      0.4
    );
    stompImpact01 = gaitRes.stompImpact01;

    applyUpperBodyAndWeapons(rig, {
      torsoYaw,
      headYaw,
      aimPitch,
      combatBlend,
      suspBlend,
      engagePop01,
      stridePhase,
      gaitBlend,
      recoil01,
      flash01,
      flinch01,
      flinchDir,
      timeSec,
      phaseSeed: 0.4,
    });
  }

  return {
    clip,
    progress01,
    phaseLabel,
    eyeState,
    torsoYawDeg: Number((rig.waistPivot.rotation.y * RAD2DEG).toFixed(1)),
    headYawDeg: Number((rig.headPivot.rotation.y * RAD2DEG).toFixed(1)),
    targetBearingDeg: Number((targetBearingRad * RAD2DEG).toFixed(1)),
    gaitBlend: Number(gaitBlend.toFixed(2)),
    combatBlend: Number(combatBlend.toFixed(2)),
    recoil01: Number(recoil01.toFixed(2)),
    muzzleFlashVisible: rig.muzzleFlashGroup.visible,
    stompImpact01: Number(stompImpact01.toFixed(2)),
  };
}

// ==================== LIVE WORLD GAMEPLAY CONTROLLER ====================

/**
 * Drives a live UESC Security Trooper in the 3D world (`WorldRenderer.syncEnemies()`):
 *  - Decouples heavy lower-body march heading (`state.lowerYaw`) from upper-torso target lock (`waistPivot`)
 *    so the torso actively rotates to face the player while strafing, advancing, or firing!
 *  - Triggers red eye-bar + anamorphic flare ignition pop whenever engagement initiates.
 *  - Drives distance-locked heavy robotic steps, pivot-steps, burst recoil, hit-flinch & electrical stun.
 */
export function applyUescTrooperLiveState(
  rig: UescTrooperRig,
  animState: UescTrooperLiveState,
  params: UescTrooperLiveParams
): void {
  const safeDt = clamp(params.dt, 0.001, 0.1);
  if (!animState.initializedYaw) {
    animState.lowerYaw = params.simYaw;
    animState.initializedYaw = true;
    animState.prevAlertState = params.alertState;
    animState.stridePhase = params.phaseSeed;
  }

  // Detect fresh combat engagement ignition (neutral/suspicious -> combat)
  if (params.alertState === 'combat' && animState.prevAlertState !== 'combat') {
    animState.engagePopTimer = 0.55;
  }
  animState.prevAlertState = params.alertState;
  animState.engagePopTimer = Math.max(0, animState.engagePopTimer - safeDt);

  // Detect fresh hit impact for metallic flinch stagger
  if (params.hitFlash > animState.prevHitFlash + 0.02 || (params.hitFlash > 0.12 && animState.flinchTimer <= 0)) {
    animState.flinchTimer = 0.34;
    animState.flinchDir = Math.sin(params.timeSec * 19 + params.phaseSeed) >= 0 ? 1 : -1;
  }
  animState.prevHitFlash = params.hitFlash;
  animState.flinchTimer = Math.max(0, animState.flinchTimer - safeDt);

  // Detect fresh weapon shot for bolt recoil & 3D crimson starburst flash
  if (params.justFired) {
    animState.flashTimer = 0.11;
    animState.recoilTimer = 0.24;
  }
  animState.flashTimer = Math.max(0, animState.flashTimer - safeDt);
  animState.recoilTimer = Math.max(0, animState.recoilTimer - safeDt);

  // Smooth combat & suspicious stance blends
  const blendRate = 1 - Math.exp(-8.5 * safeDt);
  const targetCombat = params.alertState === 'combat' ? 1 : 0;
  const targetSusp = params.alertState === 'suspicious' ? 1 : 0;
  animState.combatBlend += (targetCombat - animState.combatBlend) * blendRate;
  animState.suspBlend += (targetSusp - animState.suspBlend) * blendRate;

  // Resolve target world bearing & elevation pitch
  let desiredTargetYaw = params.simYaw;
  let desiredPitch = 0;
  if (params.hasTarget && params.alertState !== 'neutral') {
    const dx = params.targetX - params.renderX;
    const dz = params.targetZ - params.renderZ;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > 0.15) {
      desiredTargetYaw = Math.atan2(dx, dz);
      const dy = params.targetY - (params.renderY + 1.48);
      desiredPitch = clamp(-Math.atan2(dy, horizDist), -0.26, 0.26);
    }
  }

  // Smooth horizontal travel speed & decoupled lower-body heading
  const instSpeed = Math.hypot(params.vx, params.vz);
  const speedAlpha = 1 - Math.exp(-10 * safeDt);
  animState.smoothedSpeed += (instSpeed - animState.smoothedSpeed) * speedAlpha;
  const targetMove = clamp01((animState.smoothedSpeed - 0.18) / 0.95);
  animState.moveBlend += (targetMove - animState.moveBlend) * (1 - Math.exp(-10 * safeDt));

  const prevLowerYaw = animState.lowerYaw;
  let desiredLowerYaw = params.simYaw;
  let lowerTurnRate = 4.6;
  let wantPivotSteps = 0;

  if (animState.smoothedSpeed > 0.42) {
    // Align boots along actual travel vector so lateral strafing looks like real marching while torso twists to target!
    const moveYaw = Math.atan2(params.vx, params.vz);
    if (params.alertState === 'combat') {
      const relMove = wrapAngle(moveYaw - desiredTargetYaw);
      // If backpedaling (>115° away from target), keep boots oriented forward-ish so waist doesn't over-twist
      if (Math.abs(relMove) > 2.0) {
        desiredLowerYaw = wrapAngle(moveYaw + Math.PI);
      } else {
        // Clamp lower-body strafe angle so torso stays within realistic ±62° swivel toward target!
        desiredLowerYaw = wrapAngle(desiredTargetYaw + clamp(relMove, -1.04, 1.04));
      }
      lowerTurnRate = 6.2;
    } else {
      desiredLowerYaw = moveYaw;
      lowerTurnRate = 7.2;
    }
  } else if (params.alertState === 'combat' || params.alertState === 'suspicious') {
    // Stationary engagement: keep heavy boots planted until target crosses ±55°, then pivot-step deliberately!
    const relBearing = wrapAngle(desiredTargetYaw - animState.lowerYaw);
    if (Math.abs(relBearing) > PIVOT_STEP_THRESHOLD) {
      desiredLowerYaw = desiredTargetYaw;
      lowerTurnRate = 3.6;
      wantPivotSteps = 1;
    } else {
      desiredLowerYaw = animState.lowerYaw;
      lowerTurnRate = 0;
    }
  }

  if (lowerTurnRate > 0 && !params.isStunned) {
    const yawErr = wrapAngle(desiredLowerYaw - animState.lowerYaw);
    animState.lowerYaw = wrapAngle(animState.lowerYaw + yawErr * (1 - Math.exp(-lowerTurnRate * safeDt)));
  }

  const lowerYawStep = Math.abs(wrapAngle(animState.lowerYaw - prevLowerYaw));
  const pivotTarget = wantPivotSteps > 0 || lowerYawStep / safeDt > 0.55 ? 1 : 0;
  animState.pivotStepBlend += (pivotTarget - animState.pivotStepBlend) * (1 - Math.exp(-9 * safeDt));

  // Advance distance-locked heavy robotic stride phase (strideLen = 2.05m heavy deliberate mech stride!)
  const frameDist = animState.smoothedSpeed * safeDt + lowerYawStep * 0.36;
  const strideLen = 2.05;
  animState.stridePhase += (frameDist / strideLen) * Math.PI * 2;

  // Compute active torso & head lock angles relative to planted lowerYaw
  const relToTarget = wrapAngle(desiredTargetYaw - animState.lowerYaw);
  let targetTorsoYaw = 0;
  let targetHeadYaw = 0;
  if (params.alertState === 'combat') {
    targetTorsoYaw = clamp(relToTarget * 0.9, -MAX_TORSO_YAW, MAX_TORSO_YAW);
    targetHeadYaw = clamp(relToTarget - targetTorsoYaw, -MAX_HEAD_YAW, MAX_HEAD_YAW);
  } else if (params.alertState === 'suspicious') {
    targetTorsoYaw = clamp(relToTarget * 0.45, -0.58, 0.58);
    targetHeadYaw = clamp(relToTarget - targetTorsoYaw, -MAX_HEAD_YAW, MAX_HEAD_YAW);
  } else {
    targetTorsoYaw = 0;
    const scanPhase = ((params.timeSec + params.phaseSeed) / 4.2) % 1;
    targetHeadYaw = evaluateRoboticSectorScan(scanPhase) * (1 - animState.moveBlend * 0.65);
  }

  // Head leads faster than heavy torso servos for unmistakable Marathon robotic feel!
  animState.torsoYaw += (targetTorsoYaw - animState.torsoYaw) * (1 - Math.exp(-9.0 * safeDt));
  animState.headYaw += (targetHeadYaw - animState.headYaw) * (1 - Math.exp(-15.5 * safeDt));
  animState.aimPitch += (desiredPitch - animState.aimPitch) * (1 - Math.exp(-10.0 * safeDt));

  resetRigToRest(rig);

  if (params.isStunned) {
    applyElectricalStunPose(rig, params.timeSec, params.phaseSeed);
    return;
  }

  // 3-State Eye Light-Bar Progression + Engagement Ignition Flare Burst
  const engagePop01 = animState.engagePopTimer > 0 ? Math.sin((animState.engagePopTimer / 0.55) * Math.PI) : 0;
  if (params.alertState === 'combat') {
    rig.setEyeState('combat_flare', params.timeSec);
    if (engagePop01 > 0.01) {
      rig.flareGroup.scale.multiplyScalar(1 + engagePop01 * 0.55);
    }
  } else if (params.alertState === 'suspicious') {
    const flickerYellow = Math.sin(params.timeSec * 26 + params.phaseSeed) > -0.18;
    rig.setEyeState(flickerYellow ? 'suspicious' : 'neutral', params.timeSec);
  } else {
    rig.setEyeState('neutral', params.timeSec);
  }

  const speedNorm = clamp01(animState.smoothedSpeed / 4.2);
  applyHeavyRoboticGait(
    rig,
    animState.stridePhase,
    animState.moveBlend,
    speedNorm,
    animState.combatBlend,
    animState.pivotStepBlend * (1 - animState.moveBlend),
    params.timeSec,
    params.phaseSeed
  );

  const recoil01 = animState.recoilTimer > 0 ? Math.sin((animState.recoilTimer / 0.24) * Math.PI) : 0;
  const flash01 = animState.flashTimer > 0 ? animState.flashTimer / 0.11 : 0;
  const flinch01 = animState.flinchTimer > 0 ? Math.sin((animState.flinchTimer / 0.34) * Math.PI) : 0;

  applyUpperBodyAndWeapons(rig, {
    torsoYaw: animState.torsoYaw,
    headYaw: animState.headYaw,
    aimPitch: animState.aimPitch,
    combatBlend: animState.combatBlend,
    suspBlend: animState.suspBlend,
    engagePop01,
    stridePhase: animState.stridePhase,
    gaitBlend: animState.moveBlend,
    recoil01,
    flash01,
    flinch01,
    flinchDir: animState.flinchDir,
    timeSec: params.timeSec,
    phaseSeed: params.phaseSeed,
  });
}
