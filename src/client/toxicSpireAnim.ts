import {
  applyToxicSpirePose,
  TOXIC_SPIRE_CONSTANTS,
  type ToxicSpirePoseOverrides,
  type ToxicSpireRig,
} from './toxicSpireMesh';

/**
 * Pure procedural Three.js animation engine for the Toxic Spore-Chimney (`BIO-09` // "Miasma Fungal Spire").
 *
 * 100% headless-safe (zero DOM imports) so it can be audited directly in Node and driven deterministically
 * by both the live 60 FPS Animation Studio (`?animInspect=toxic_spire`) and future world proximity logic.
 *
 * Covers the complete xenobotanical bio-hazard lifecycle:
 *  - `dormant_idle`: Subtle living respiration, gentle head sway, faint lazy bud wisp, staggered soft sac breathing
 *  - `trigger_open`: Bottom-to-top green spore-sac pressure swell -> organic staggered 5-petal anemone opening & gas surge
 *  - `active_vent`: Continuous rhythmic peristaltic gas-pumping cycle (sacs expand taut -> squeeze gas up chimney -> petals flex & vent)
 *  - `vent_close`: Threat-cleared cooldown — gas cloud disperses, sacs deflate, cilia tuck, petals reseal smoothly into dormant bud
 *  - `full_showcase`: Seamless 11.2s continuous lifecycle loop showcasing every state in sequence
 */

export type ToxicSpireAnimClip =
  | 'full_showcase'
  | 'dormant_idle'
  | 'trigger_open'
  | 'active_vent'
  | 'vent_close';

export const TOXIC_SPIRE_ANIM_DURATIONS: Record<ToxicSpireAnimClip, number> = {
  full_showcase: 11.2,
  dormant_idle: 3.8,
  trigger_open: 2.1,
  active_vent: 3.2,
  vent_close: 2.2,
};

export interface ToxicSpireAnimSnapshot {
  clip: ToxicSpireAnimClip;
  progress01: number;
  phaseLabel: string;
  bloom01: number;
  minSacInflate: number;
  maxSacInflate: number;
  meanSacInflate: number;
  headPitch: number;
  headRoll: number;
  glowIntensity: number;
  gasIntensity01: number;
  ventingActive: boolean;
}

export interface ToxicSpireLiveParams {
  /** Continuous proximity eruption blend [0 = dormant, 1 = actively venting] */
  eruptAmount: number;
  /** Elapsed continuous animation time in seconds */
  animTimeSec: number;
  /** Optional per-instance phase offset so neighboring spires breathe asynchronously */
  phaseOffset?: number;
  /** Toggle billowing chartreuse gas plume sprites & floating spore motes (default true) */
  showGasPlume?: boolean;
}

// Normalized vertical height order [0..1] for the 8 spore sacs (used for bottom-to-top peristaltic waves!)
// Matches sacSpecs t values in toxicSpireMesh.ts: [0.48, 0.56, 0.28, 0.34, 0.68, 0.42, 0.62, 0.76]
const SAC_HEIGHT_ORDER = [0.42, 0.58, 0.0, 0.13, 0.83, 0.29, 0.71, 1.0] as const;

// Non-sequential petal opening stagger so the 5 crown petals unfold like living marine flora, never a mechanical iris
const PETAL_STAGGER = [0.0, 0.07, 0.035, 0.105, 0.05] as const;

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

function remap(v: number, inMin: number, inMax: number): number {
  if (inMax <= inMin) return v >= inMax ? 1 : 0;
  return clamp01((v - inMin) / (inMax - inMin));
}

export function getToxicSpireClipDuration(clip: ToxicSpireAnimClip): number {
  return TOXIC_SPIRE_ANIM_DURATIONS[clip];
}

interface EvaluatedFrame {
  pose: ToxicSpirePoseOverrides;
  phaseLabel: string;
  bloom01: number;
  minSacInflate: number;
  maxSacInflate: number;
  meanSacInflate: number;
  headPitch: number;
  headRoll: number;
  glowIntensity: number;
  gasIntensity01: number;
  exhalePulse01: number;
  flowTimeSec: number;
  ventingActive: boolean;
}

function summarizeSacs(sacs: number[]): { min: number; max: number; mean: number } {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (let i = 0; i < sacs.length; i++) {
    const v = sacs[i];
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return { min, max, mean: sum / Math.max(1, sacs.length) };
}

function buildCiliaArrays(
  spreadBase: number,
  swayAmp: number,
  phaseRad: number
): { perCiliaLean: number[]; perCiliaSway: number[] } {
  const perCiliaLean: number[] = [];
  const perCiliaSway: number[] = [];
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CILIA_COUNT; i++) {
    const baseLean = 0.14 + (i % 3) * 0.08;
    const wave = Math.sin(phaseRad + i * 0.85);
    const flutter = Math.cos(phaseRad * 1.35 + i * 1.25);
    perCiliaLean.push(lerp(-0.08, baseLean + 0.34, spreadBase) + wave * swayAmp * 0.45);
    perCiliaSway.push(flutter * swayAmp);
  }
  return { perCiliaLean, perCiliaSway };
}

// =========================================================================
// 1. DORMANT IDLE (SLOW LIVING RESPIRATION & GENTLE HEAD DRIFT)
// =========================================================================

function evalDormantIdle(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const cycle = ((pRaw % 1) + 1) % 1;
  const twoPi = cycle * Math.PI * 2;
  const breath = 0.5 + 0.5 * Math.sin(twoPi - Math.PI * 0.5);

  const headPitch = Math.sin(twoPi) * 0.032 + Math.sin(twoPi * 2 + 0.4) * 0.008;
  const headRoll = Math.cos(twoPi) * 0.028;
  const headYaw = Math.sin(twoPi + 0.9) * 0.022;

  const perPetalBloom: number[] = [];
  let bloomSum = 0;
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
    const pb = 0.052 + 0.026 * Math.sin(twoPi + i * 1.15);
    perPetalBloom.push(pb);
    bloomSum += pb;
  }
  const meanBloom = bloomSum / TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT;

  const perSacInflate: number[] = [];
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
    const h = SAC_HEIGHT_ORDER[i];
    const wave = 0.5 + 0.5 * Math.sin(twoPi - h * 1.9 + i * 0.45);
    perSacInflate.push(lerp(0.04, 0.16, wave));
  }
  const sacStats = summarizeSacs(perSacInflate);

  const { perCiliaLean, perCiliaSway } = buildCiliaArrays(meanBloom * 0.9, 0.025, twoPi);
  const glowIntensity = 0.64 + breath * 0.14;
  const gasIntensity01 = 0.12 + breath * 0.05;

  return {
    phaseLabel: 'DORMANT RESPIRATION // CLOSED BUD & SOFT SAC BREATHING',
    bloom01: meanBloom,
    minSacInflate: sacStats.min,
    maxSacInflate: sacStats.max,
    meanSacInflate: sacStats.mean,
    headPitch,
    headRoll,
    glowIntensity,
    gasIntensity01,
    exhalePulse01: breath * 0.2,
    flowTimeSec: idleTimeSec + cycle * TOXIC_SPIRE_ANIM_DURATIONS.dormant_idle,
    ventingActive: false,
    pose: {
      bloom01: meanBloom,
      perPetalBloom,
      headPitch,
      headRoll,
      headYaw,
      sacInflate01: sacStats.mean,
      perSacInflate,
      ciliaSpread01: meanBloom,
      perCiliaLean,
      perCiliaSway,
      trunkBreathXZ: 1.0 + (breath - 0.5) * 0.014,
      trunkBreathY: 1.0 + (breath - 0.5) * 0.01,
      throatPulseScale: 0.96 + breath * 0.05,
      glowIntensity,
      gasIntensity01,
    },
  };
}

// =========================================================================
// 2. TRIGGER OPEN (PRESSURE SWELL -> ORGANIC CROWN UNFURL -> GAS SURGE)
// =========================================================================

function evalTriggerOpen(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);
  const dur = TOXIC_SPIRE_ANIM_DURATIONS.trigger_open;

  let headPitch = 0;
  let headRoll = 0;
  let headYaw = 0;
  let trunkBreathXZ = 1.0;
  let trunkBreathY = 1.0;
  let throatPulseScale = 1.0;
  let glowIntensity = 0.72;
  let gasIntensity01 = 0.14;
  let exhalePulse01 = 0.15;
  let ventingActive = false;
  let phaseLabel = 'STAGE 1 // SUB-BARK PRESSURE SURGE (SPORE SACS EXPANDING)';

  const perPetalBloom: number[] = [];
  const perSacInflate: number[] = [];

  if (p < 0.32) {
    // Stage 1: Proximity detected — bottom-to-top peristaltic swell expands all 8 green spore sacs visibly!
    const u = remap(p, 0.0, 0.32);
    const e = smoothstep(u);
    const tremor = Math.sin(u * Math.PI * 7.5) * 0.022 * Math.sin(u * Math.PI);

    headPitch = lerp(0.0, -0.055, e) + tremor;
    headRoll = Math.sin(u * Math.PI * 5.0) * 0.018 * u;
    headYaw = Math.sin(u * Math.PI * 2.0) * 0.025;
    trunkBreathXZ = lerp(1.0, 1.028, e);
    trunkBreathY = lerp(1.0, 1.016, e);
    throatPulseScale = lerp(0.98, 1.08, e);
    glowIntensity = lerp(0.68, 1.48, e);
    gasIntensity01 = lerp(0.14, 0.34, e);
    exhalePulse01 = lerp(0.15, 0.35, e);

    for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
      // Lower sacs swell first, rippling upward along the fluted trunk toward the neck!
      const h = SAC_HEIGHT_ORDER[i];
      const sacU = smoothstep(remap(u, h * 0.28, 0.62 + h * 0.38));
      perSacInflate.push(lerp(0.06, 1.12, sacU));
    }
    for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
      const petU = smoothstep(remap(u, 0.25 + PETAL_STAGGER[i] * 1.2, 1.0));
      perPetalBloom.push(lerp(0.05, 0.24, petU));
    }
    phaseLabel = 'STAGE 1 // SUB-BARK PRESSURE SURGE — SPORE SACS EXPANDING';
  } else if (p < 0.76) {
    // Stage 2: Organic staggered 5-petal anemone crown opening & initial pressurized chartreuse gas burst!
    const u = remap(p, 0.32, 0.76);
    const e = easeOutCubic(u);
    const crest = Math.sin(u * Math.PI);

    headPitch = lerp(-0.055, 0.065, e) + crest * 0.025;
    headRoll = Math.sin(u * Math.PI * 1.5) * 0.036;
    headYaw = Math.sin(u * Math.PI) * 0.032;
    trunkBreathXZ = lerp(1.028, 1.008, e);
    trunkBreathY = lerp(1.016, 1.022, crest);
    throatPulseScale = lerp(1.08, 1.14, crest);
    glowIntensity = lerp(1.48, 2.18, e);
    gasIntensity01 = lerp(0.34, 0.94, easeOutCubic(remap(u, 0.08, 0.92)));
    exhalePulse01 = lerp(0.35, 1.0, crest);
    ventingActive = u >= 0.24;

    for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
      const h = SAC_HEIGHT_ORDER[i];
      // Sacs stay swollen & taut (~1.16 peak -> ~0.96 as initial burst vents up the chimney)
      const peakPulse = Math.sin(clamp01(u * 1.2 - h * 0.25) * Math.PI) * 0.14;
      perSacInflate.push(lerp(1.12, 0.96, e) + peakPulse);
    }
    for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
      const start = PETAL_STAGGER[i] * 1.8;
      const localU = remap(u, start, Math.min(1.0, start + 0.8));
      const openCurve = easeOutCubic(localU);
      // Slight elastic organic overshoot cresting at ~0.85 before relaxing toward 0.78
      const overshoot = Math.sin(localU * Math.PI) * 0.065;
      perPetalBloom.push(lerp(0.24, 0.78, openCurve) + overshoot);
    }
    phaseLabel = 'STAGE 2 // ANEMONE CROWN OPENING — SPORE PLUME SURGE';
  } else {
    // Stage 3: Smooth settle into active venting stance matching active_vent p = 0.00!
    const u = remap(p, 0.76, 1.0);
    const e = smoothstep(u);

    headPitch = lerp(0.065, 0.035, e);
    headRoll = lerp(-0.025, 0.02, e);
    headYaw = lerp(0.015, 0.0, e);
    trunkBreathXZ = lerp(1.008, 1.01, e);
    trunkBreathY = lerp(1.008, 1.006, e);
    throatPulseScale = lerp(1.08, 1.03, e);
    glowIntensity = lerp(2.18, 1.78, e);
    gasIntensity01 = lerp(0.94, 0.86, e);
    exhalePulse01 = lerp(0.65, 0.45, e);
    ventingActive = true;

    for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
      const h = SAC_HEIGHT_ORDER[i];
      const targetActiveStart = 0.84 + 0.1 * Math.sin(-h * 2.2);
      perSacInflate.push(lerp(0.96, targetActiveStart, e));
    }
    for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
      const targetPetal = 0.78 + 0.025 * Math.sin(i * 1.25);
      perPetalBloom.push(lerp(0.79, targetPetal, e));
    }
    phaseLabel = 'STAGE 3 // PRESSURIZED ERUPTION LOCKED';
  }

  const meanBloom =
    perPetalBloom.reduce((acc, v) => acc + v, 0) / TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT;
  const sacStats = summarizeSacs(perSacInflate);
  const ciliaSpread = clamp01(remap(meanBloom, 0.14, 0.8));
  const { perCiliaLean, perCiliaSway } = buildCiliaArrays(
    ciliaSpread,
    lerp(0.03, 0.14, ciliaSpread),
    p * Math.PI * 5 + idleTimeSec * 2.4
  );

  return {
    phaseLabel,
    bloom01: meanBloom,
    minSacInflate: sacStats.min,
    maxSacInflate: sacStats.max,
    meanSacInflate: sacStats.mean,
    headPitch,
    headRoll,
    glowIntensity,
    gasIntensity01,
    exhalePulse01,
    flowTimeSec: idleTimeSec + p * dur,
    ventingActive,
    pose: {
      bloom01: meanBloom,
      perPetalBloom,
      headPitch,
      headRoll,
      headYaw,
      sacInflate01: sacStats.mean,
      perSacInflate,
      ciliaSpread01: ciliaSpread,
      perCiliaLean,
      perCiliaSway,
      trunkBreathXZ,
      trunkBreathY,
      throatPulseScale,
      glowIntensity,
      gasIntensity01,
    },
  };
}

// =========================================================================
// 3. ACTIVE VENT (RHYTHMIC PERISTALTIC SAC PUMPING & GAS ERUPTION LOOP)
// =========================================================================

function evalActiveVent(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const cycle = ((pRaw % 1) + 1) % 1;
  const twoPi = cycle * Math.PI * 2;
  const dur = TOXIC_SPIRE_ANIM_DURATIONS.active_vent;

  // Periodic inhale/exhale waves that match seamlessly at cycle = 0 and cycle = 1!
  // Peak sac pressure occurs around cycle ≈ 0.36..0.44; peak petal open & gas exhale burst around cycle ≈ 0.70..0.78
  const swellWave = Math.sin(twoPi - Math.PI * 0.25); // peaks at cycle = 0.375, troughs at cycle = 0.875
  const exhaleWave = Math.sin(twoPi - Math.PI * 0.95); // peaks at cycle = 0.725, troughs at cycle = 0.225
  const swell01 = 0.5 + 0.5 * swellWave;
  const exhale01 = 0.5 + 0.5 * exhaleWave;

  // Peristaltic bottom-to-top swelling wave traveling up the 8 green spore sacs!
  // Guarantees peak > 1.18, trough < 0.80, and rich asynchronous spread across the trunk.
  const perSacInflate: number[] = [];
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
    const h = SAC_HEIGHT_ORDER[i];
    const localWave = 0.5 + 0.5 * Math.sin(twoPi - Math.PI * 0.18 - h * 2.15 + (i % 2) * 0.18);
    // Range ~0.70 (contracted after burst) -> ~1.25 (taut pressurized expansion!)
    perSacInflate.push(lerp(0.7, 1.25, localWave));
  }
  const sacStats = summarizeSacs(perSacInflate);

  // Crown petals gently cup inward during sac inhale (~0.63) and flex organically open on gas exhale (~0.87)
  const perPetalBloom: number[] = [];
  let bloomSum = 0;
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
    const petalWave = 0.5 + 0.5 * Math.sin(twoPi - Math.PI * 0.95 - PETAL_STAGGER[i] * 4.5);
    const flutter = Math.sin(twoPi * 2 + i * 1.45) * 0.022;
    const pb = lerp(0.63, 0.87, petalWave) + flutter;
    perPetalBloom.push(pb);
    bloomSum += pb;
  }
  const meanBloom = bloomSum / TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT;

  const headPitch = 0.035 + exhaleWave * 0.045;
  const headRoll = Math.sin(twoPi + 0.5) * 0.042;
  const headYaw = Math.cos(twoPi) * 0.028;

  const trunkBreathXZ = lerp(1.004, 1.032, swell01);
  const trunkBreathY = lerp(1.0, 1.018, exhale01);
  const throatPulseScale = lerp(0.96, 1.13, exhale01);
  const glowIntensity = lerp(1.56, 2.28, exhale01 * 0.65 + swell01 * 0.35);
  const gasIntensity01 = lerp(0.82, 1.0, exhale01);

  const ciliaSpread = clamp01(lerp(0.76, 1.06, exhale01));
  const { perCiliaLean, perCiliaSway } = buildCiliaArrays(
    ciliaSpread,
    lerp(0.1, 0.2, exhale01),
    twoPi * 2 + idleTimeSec * 1.5
  );

  const phaseLabel =
    cycle < 0.46
      ? 'ACTIVE VENT // PERISTALTIC SPORE-SAC EXPANSION (PRESSURIZING)'
      : 'ACTIVE VENT // CROWN FLARE & TOXIC GAS EXHALE BURST';

  return {
    phaseLabel,
    bloom01: meanBloom,
    minSacInflate: sacStats.min,
    maxSacInflate: sacStats.max,
    meanSacInflate: sacStats.mean,
    headPitch,
    headRoll,
    glowIntensity,
    gasIntensity01,
    exhalePulse01: exhale01,
    flowTimeSec: idleTimeSec + cycle * dur,
    ventingActive: true,
    pose: {
      bloom01: meanBloom,
      perPetalBloom,
      headPitch,
      headRoll,
      headYaw,
      sacInflate01: sacStats.mean,
      perSacInflate,
      ciliaSpread01: ciliaSpread,
      perCiliaLean,
      perCiliaSway,
      trunkBreathXZ,
      trunkBreathY,
      throatPulseScale,
      glowIntensity,
      gasIntensity01,
    },
  };
}

// =========================================================================
// 4. VENT CLOSE (GAS TAPER -> SAC DEFLATION -> STAGGERED BUD RESEAL)
// =========================================================================

function evalVentClose(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = clamp01(pRaw);
  const dur = TOXIC_SPIRE_ANIM_DURATIONS.vent_close;
  const e = smoothstep(p);

  // Staggered organic petal resealing from open bloom (~0.78) back into plump dormant bud (~0.05)
  const perPetalBloom: number[] = [];
  let bloomSum = 0;
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
    const start = PETAL_STAGGER[i] * 1.4;
    const localU = smoothstep(remap(p, start, Math.min(1.0, start + 0.84)));
    const startBloom = 0.78 + 0.025 * Math.sin(i * 1.25);
    const endBloom = 0.052 + 0.026 * Math.sin(i * 1.15);
    const pb = lerp(startBloom, endBloom, localU);
    perPetalBloom.push(pb);
    bloomSum += pb;
  }
  const meanBloom = bloomSum / TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT;

  // Spore sacs deflate unevenly top-to-bottom as internal pressure subsides
  const perSacInflate: number[] = [];
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
    const h = SAC_HEIGHT_ORDER[i];
    const startInf = 0.84 + 0.1 * Math.sin(-h * 2.2);
    const endInf = lerp(0.04, 0.16, 0.5 + 0.5 * Math.sin(-h * 1.9 + i * 0.45));
    const sacU = smoothstep(remap(p, (1 - h) * 0.16, 0.82 + (1 - h) * 0.18));
    perSacInflate.push(lerp(startInf, endInf, sacU));
  }
  const sacStats = summarizeSacs(perSacInflate);

  const headPitch = lerp(0.035, 0.0, e);
  const headRoll = lerp(0.02, 0.028, e);
  const headYaw = lerp(0.0, Math.sin(0.9) * 0.022, e);
  const trunkBreathXZ = lerp(1.01, 0.993, e);
  const trunkBreathY = lerp(1.006, 0.995, e);
  const throatPulseScale = lerp(1.03, 0.96, e);
  const glowIntensity = lerp(1.78, 0.64, e);
  const gasIntensity01 = lerp(0.86, 0.12, easeOutCubic(p));

  const ciliaSpread = clamp01(remap(meanBloom, 0.1, 0.78));
  const { perCiliaLean, perCiliaSway } = buildCiliaArrays(
    ciliaSpread,
    lerp(0.11, 0.025, e),
    (1 - p) * Math.PI * 3
  );

  const phaseLabel =
    p < 0.55
      ? 'COOLDOWN // GAS DISPERSING & SPORE SACS DEFLATING'
      : 'COOLDOWN // ANEMONE PETALS RESEALING TO DORMANT BUD';

  return {
    phaseLabel,
    bloom01: meanBloom,
    minSacInflate: sacStats.min,
    maxSacInflate: sacStats.max,
    meanSacInflate: sacStats.mean,
    headPitch,
    headRoll,
    glowIntensity,
    gasIntensity01,
    exhalePulse01: lerp(0.45, 0.05, e),
    flowTimeSec: idleTimeSec + p * dur,
    ventingActive: p < 0.32,
    pose: {
      bloom01: meanBloom,
      perPetalBloom,
      headPitch,
      headRoll,
      headYaw,
      sacInflate01: sacStats.mean,
      perSacInflate,
      ciliaSpread01: ciliaSpread,
      perCiliaLean,
      perCiliaSway,
      trunkBreathXZ,
      trunkBreathY,
      throatPulseScale,
      glowIntensity,
      gasIntensity01,
    },
  };
}

// =========================================================================
// 5. FULL SHOWCASE (SEAMLESS 11.2s LIFECYCLE LOOP)
// =========================================================================

function evalFullShowcase(pRaw: number, idleTimeSec: number): EvaluatedFrame {
  const p = ((pRaw % 1) + 1) % 1;
  const dur = TOXIC_SPIRE_ANIM_DURATIONS.full_showcase;
  const globalFlow = idleTimeSec + p * dur;

  let frame: EvaluatedFrame;
  if (p < 0.18) {
    frame = evalDormantIdle(remap(p, 0.0, 0.18), idleTimeSec);
  } else if (p < 0.38) {
    frame = evalTriggerOpen(remap(p, 0.18, 0.38), idleTimeSec);
  } else if (p < 0.78) {
    // Two complete rhythmic peristaltic pumping & venting cycles!
    const ventCycles = remap(p, 0.38, 0.78) * 2.0;
    frame = evalActiveVent(ventCycles, idleTimeSec);
  } else if (p < 0.94) {
    frame = evalVentClose(remap(p, 0.78, 0.94), idleTimeSec);
  } else {
    // Seamless wrap into dormant rest matching p = 0.00!
    frame = evalDormantIdle(remap(p, 0.94, 1.0) * 0.0, idleTimeSec);
  }
  frame.flowTimeSec = globalFlow;
  return frame;
}

// =========================================================================
// 6. DETERMINISTIC ANIMATED GAS PLUME, SIDE MIST & FLOATING SPORE MOTES
// =========================================================================

function animateToxicSpireGasPlume(
  rig: ToxicSpireRig,
  gasIntensity01: number,
  flowTimeSec: number,
  exhalePulse01: number,
  allowGasPlume: boolean
): void {
  const active = allowGasPlume && gasIntensity01 > 0.01;
  rig.gasPlumeGroup.visible = active;
  rig.gasPlumeGroup.scale.setScalar(active ? 1 : 0.0001);
  if (!active) return;

  const g = clamp01(gasIntensity01);
  const burstBoost = 1.0 + exhalePulse01 * 0.24 * g;

  // 1. Crown billowing chartreuse gas puffs cycling smoothly upward along a gentle drifting helix
  for (let i = 0; i < rig.gasPuffs.length; i++) {
    const puff = rig.gasPuffs[i];
    const rate = puff.speed * lerp(0.55, 1.18, g);
    const cycle = (((flowTimeSec * rate + puff.phase) % 1) + 1) % 1;
    const envelope = Math.sin(cycle * Math.PI);

    // Narrow delicate vapor wisps when dormant -> wide billowing miasma cloud when triggered!
    const driftR = lerp(0.08, 0.78, g) * Math.pow(cycle, 1.15);
    const swirl = puff.driftAngle + cycle * (1.2 + g * 1.1);
    const rise = lerp(0.28, 0.42, g) + cycle * puff.riseH * lerp(0.62, 1.12, g);

    puff.sprite.position.set(
      Math.cos(swirl) * driftR + cycle * 0.35 * g,
      rise,
      Math.sin(swirl) * driftR * 0.78
    );

    const sc = puff.baseScale * lerp(0.32, 1.08, g) * (0.48 + cycle * 0.76) * burstBoost;
    puff.sprite.scale.set(sc, sc * 0.88, 1);
    puff.mat.opacity = clamp01(envelope * puff.baseOpacity * lerp(0.24, 1.18, g) * burstBoost);
  }

  // 2. Side spore-sac mist puffs gently seeping outward off swollen trunk bladders when triggered
  const sideStrength = smoothstep(remap(g, 0.32, 0.92));
  for (let i = 0; i < rig.sideMistPuffs.length; i++) {
    const sm = rig.sideMistPuffs[i];
    const sac = rig.sporeSacs[sm.sacIndex];
    const cycle = (((flowTimeSec * 0.46 + sm.phase) % 1) + 1) % 1;
    const env = Math.sin(cycle * Math.PI);
    const sacStart = sac.pivot.position;
    const outDist = 0.28 + cycle * 0.72;
    const liftY = cycle * 0.85;

    sm.sprite.position.set(
      sacStart.x - rig.headPivot.position.x + sm.outDir.x * outDist,
      sacStart.y - rig.headPivot.position.y + 0.1 + liftY,
      sacStart.z - rig.headPivot.position.z + sm.outDir.z * outDist
    );
    const sc = sm.baseScale * (0.42 + cycle * 0.65) * lerp(0.4, 1.0, sideStrength);
    sm.sprite.scale.set(sc, sc * 0.86, 1);
    sm.mat.opacity = clamp01(env * sm.baseOpacity * sideStrength * burstBoost);
    sm.sprite.visible = sideStrength > 0.02;
  }

  // 3. Ascending glowing chartreuse spore motes spiraling upward out of the open gill throat
  for (let i = 0; i < rig.sporeMotes.length; i++) {
    const mote = rig.sporeMotes[i];
    const cycle = (((flowTimeSec * (0.42 + (i % 3) * 0.08) + mote.phase) % 1) + 1) % 1;
    const env = Math.sin(cycle * Math.PI);
    const ang = cycle * Math.PI * 2.4 + i * 1.618;
    const rad = mote.orbitR * lerp(0.25, 1.1, g) * (0.35 + cycle * 0.9);
    const h = 0.22 + cycle * mote.riseH * lerp(0.55, 1.08, g);

    mote.mesh.position.set(Math.cos(ang) * rad + cycle * 0.24 * g, h, Math.sin(ang) * rad * 0.8);
    const ms = Math.max(0.001, env * lerp(0.45, 1.25, g));
    mote.mesh.scale.setScalar(ms);
  }
}

// =========================================================================
// 7. PUBLIC ENTRY POINTS
// =========================================================================

/**
 * Evaluates and applies a named Toxic Spore-Chimney animation clip at `progress01 ∈ [0..1]`
 * onto an articulated `ToxicSpireRig`.
 */
export function updateToxicSpireAnimation(
  rig: ToxicSpireRig,
  clip: ToxicSpireAnimClip,
  progress01: number,
  idleTimeSec = 0,
  showGasPlume = true
): ToxicSpireAnimSnapshot {
  let frame: EvaluatedFrame;
  switch (clip) {
    case 'dormant_idle':
      frame = evalDormantIdle(progress01, idleTimeSec);
      break;
    case 'trigger_open':
      frame = evalTriggerOpen(progress01, idleTimeSec);
      break;
    case 'active_vent':
      frame = evalActiveVent(progress01, idleTimeSec);
      break;
    case 'vent_close':
      frame = evalVentClose(progress01, idleTimeSec);
      break;
    case 'full_showcase':
    default:
      frame = evalFullShowcase(progress01, idleTimeSec);
      break;
  }

  applyToxicSpirePose(rig, frame.ventingActive ? 'active' : 'dormant', {
    ...frame.pose,
    showGasPlume: showGasPlume && frame.gasIntensity01 > 0.01,
  });
  animateToxicSpireGasPlume(
    rig,
    frame.gasIntensity01,
    frame.flowTimeSec,
    frame.exhalePulse01,
    showGasPlume
  );

  return {
    clip,
    progress01: clamp01(progress01),
    phaseLabel: frame.phaseLabel,
    bloom01: frame.bloom01,
    minSacInflate: frame.minSacInflate,
    maxSacInflate: frame.maxSacInflate,
    meanSacInflate: frame.meanSacInflate,
    headPitch: frame.headPitch,
    headRoll: frame.headRoll,
    glowIntensity: frame.glowIntensity,
    gasIntensity01: frame.gasIntensity01,
    ventingActive: frame.ventingActive,
  };
}

/**
 * Runtime-ready world helper — smoothly blends dormant breathing, proximity-triggered crown opening,
 * and continuous peristaltic spore-sac gas pumping from a single continuous `eruptAmount ∈ [0..1]`.
 */
export function applyToxicSpireLiveState(
  rig: ToxicSpireRig,
  params: ToxicSpireLiveParams
): ToxicSpireAnimSnapshot {
  const e = clamp01(params.eruptAmount);
  const t = params.animTimeSec + (params.phaseOffset ?? 0);
  const allowPlume = params.showGasPlume ?? true;

  const dormantCycle = ((t / TOXIC_SPIRE_ANIM_DURATIONS.dormant_idle) % 1 + 1) % 1;
  const ventCycle = ((t / TOXIC_SPIRE_ANIM_DURATIONS.active_vent) % 1 + 1) % 1;

  const idleFrame = evalDormantIdle(dormantCycle, t);
  const activeFrame = evalActiveVent(ventCycle, t);
  const blend = smoothstep(e);

  // Subtle bottom-to-top pressure lead while transitioning in (sacs lead petals slightly!)
  const sacLead = smoothstep(clamp01(e * 1.25));
  const petalLag = smoothstep(remap(e, 0.12, 1.0));

  const perPetalBloom: number[] = [];
  let bloomSum = 0;
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT; i++) {
    const localP = smoothstep(remap(petalLag, PETAL_STAGGER[i] * 0.9, 1.0));
    const pb = lerp(
      idleFrame.pose.perPetalBloom?.[i] ?? idleFrame.bloom01,
      activeFrame.pose.perPetalBloom?.[i] ?? activeFrame.bloom01,
      localP
    );
    perPetalBloom.push(pb);
    bloomSum += pb;
  }
  const meanBloom = bloomSum / TOXIC_SPIRE_CONSTANTS.CROWN_PETAL_COUNT;

  const perSacInflate: number[] = [];
  for (let i = 0; i < TOXIC_SPIRE_CONSTANTS.SPORE_SAC_COUNT; i++) {
    const h = SAC_HEIGHT_ORDER[i];
    const localS = smoothstep(remap(sacLead, h * 0.18, 0.82 + h * 0.18));
    perSacInflate.push(
      lerp(
        idleFrame.pose.perSacInflate?.[i] ?? idleFrame.meanSacInflate,
        activeFrame.pose.perSacInflate?.[i] ?? activeFrame.meanSacInflate,
        localS
      )
    );
  }
  const sacStats = summarizeSacs(perSacInflate);

  const headPitch = lerp(idleFrame.headPitch, activeFrame.headPitch, blend);
  const headRoll = lerp(idleFrame.headRoll, activeFrame.headRoll, blend);
  const headYaw = lerp(idleFrame.pose.headYaw ?? 0, activeFrame.pose.headYaw ?? 0, blend);
  const glowIntensity = lerp(idleFrame.glowIntensity, activeFrame.glowIntensity, blend);
  const gasIntensity01 = lerp(idleFrame.gasIntensity01, activeFrame.gasIntensity01, blend);
  const exhalePulse01 = lerp(idleFrame.exhalePulse01, activeFrame.exhalePulse01, blend);
  const ciliaSpread = clamp01(lerp(idleFrame.pose.ciliaSpread01 ?? 0, activeFrame.pose.ciliaSpread01 ?? 1, petalLag));
  const { perCiliaLean, perCiliaSway } = buildCiliaArrays(
    ciliaSpread,
    lerp(0.025, 0.17, blend),
    t * 3.8
  );

  applyToxicSpirePose(rig, e > 0.35 ? 'active' : 'dormant', {
    bloom01: meanBloom,
    perPetalBloom,
    headPitch,
    headRoll,
    headYaw,
    sacInflate01: sacStats.mean,
    perSacInflate,
    ciliaSpread01: ciliaSpread,
    perCiliaLean,
    perCiliaSway,
    trunkBreathXZ: lerp(idleFrame.pose.trunkBreathXZ ?? 1, activeFrame.pose.trunkBreathXZ ?? 1, blend),
    trunkBreathY: lerp(idleFrame.pose.trunkBreathY ?? 1, activeFrame.pose.trunkBreathY ?? 1, blend),
    throatPulseScale: lerp(idleFrame.pose.throatPulseScale ?? 1, activeFrame.pose.throatPulseScale ?? 1, blend),
    glowIntensity,
    gasIntensity01,
    showGasPlume: allowPlume && gasIntensity01 > 0.01,
  });
  animateToxicSpireGasPlume(rig, gasIntensity01, t, exhalePulse01, allowPlume);

  const clip: ToxicSpireAnimClip =
    e < 0.05 ? 'dormant_idle' : e > 0.9 ? 'active_vent' : 'trigger_open';

  return {
    clip,
    progress01: e,
    phaseLabel:
      e < 0.05
        ? idleFrame.phaseLabel
        : e > 0.9
          ? activeFrame.phaseLabel
          : 'PROXIMITY TRIGGERED // OPENING CROWN & SWELLING SPORE SACS',
    bloom01: meanBloom,
    minSacInflate: sacStats.min,
    maxSacInflate: sacStats.max,
    meanSacInflate: sacStats.mean,
    headPitch,
    headRoll,
    glowIntensity,
    gasIntensity01,
    ventingActive: e > 0.35,
  };
}
