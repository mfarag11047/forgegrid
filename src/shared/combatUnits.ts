import {
  BuildingCost,
  BuildingEntity,
  BuildingType,
  EnemyEntity,
  EnemyKind,
  ItemId,
  MissileWarheadType,
  TeamId,
  WorldState,
} from './types';

/**
 * Headless War-Effort Phase 1–2 Combat, Turret, Radar, Building Durability & 50% Salvage Helpers.
 * Zero Three.js or browser DOM dependencies — runs identically on browser client or authoritative server.
 */

export const RADAR_TOWER_RANGE_M = 240;
export const MAX_FRIENDLY_ARMY_UNITS = 36;
export const ARTILLERY_MIN_RANGE_M = 45;
export const ARTILLERY_MAX_RANGE_M = 420;
export const ARTILLERY_MAX_SHELLS_PER_TYPE = 40;
export const ARTILLERY_MUZZLE_HEIGHT_M = 4.65;
export const ARTILLERY_DEFAULT_PITCH_RAD = -0.68;
export const ARTILLERY_SLEW_SPEED_RAD_S = 2.0;
export const ARTILLERY_PITCH_SPEED_RAD_S = 0.85;
export const ARTILLERY_AIM_TOLERANCE_RAD = 0.05;

/** Maps target distance [45m..420m] to a realistic elevated 155mm howitzer barrel pitch (negative X rotation = skyward). */
export function computeArtilleryBallisticPitch(distM: number): number {
  const t = Math.max(0, Math.min(1, (distM - ARTILLERY_MIN_RANGE_M) / (ARTILLERY_MAX_RANGE_M - ARTILLERY_MIN_RANGE_M)));
  // Close targets use a steeper high-angle arc (~52° / -0.90 rad); distant targets flatten to ~33° (-0.58 rad)
  return -0.90 + t * 0.32;
}

/**
 * Exact 3D world-space muzzle bore coordinates of the HT-155 155mm Howitzer barrel,
 * matching the Three.js rig: turretPivot y=2.34, barrelMount (0, 1.12, 0.35), muzzleBore (0, 0.16, 6.73).
 */
export function computeArtilleryMuzzleWorldPos(
  cx: number,
  baseY: number,
  cz: number,
  yaw: number,
  pitch: number = ARTILLERY_DEFAULT_PITCH_RAD
): { x: number; y: number; z: number } {
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  // Rotate local barrel tip (0, 0.16, 6.73) around X by `pitch` (negative tilts +Z upward)
  const localUp = 0.16 * cosP - 6.73 * sinP;
  const localFwd = 0.16 * sinP + 6.73 * cosP;
  const horizReach = 0.35 + localFwd;
  return {
    x: cx + Math.sin(yaw) * horizReach,
    y: baseY + 3.46 + localUp,
    z: cz + Math.cos(yaw) * horizReach,
  };
}
export const MISSILE_MIN_RANGE_M = 60;
export const MISSILE_PREP_TIME_SEC = 10;
export const MISSILE_LAUNCH_PREP_SEC = 4.0;
export const MISSILE_FUEL_REQUIRED_M3 = 20;

export interface StrategicMissilePose {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  phase: 'ignition' | 'liftoff' | 'flight';
  /** Normalized progress in [0..1] along the airborne ballistic arc after silo liftoff */
  flightU: number;
  /** Rocket engine thrust level in [0..1] for exhaust plume & silo flame-trench VFX */
  thrust: number;
}

/**
 * Deterministic 3-stage strategic ICBM launch & parabolic arc evaluator shared by
 * headless simulation, 3D missile orientation, and physical sky-arc ribbon rendering:
 *  - Stage 1 (0 .. 0.58 * prep): Heavy twin blast doors slowly & dramatically grind open while booster spools underground
 *  - Stage 2 (0.58 * prep .. prep): Blinding subterranean ignition & heavy vertical shaft liftoff straight out of the ground (+16.5m)
 *  - Stage 3 (prep .. prep + flightDuration): Smooth vertical pitchover -> stratospheric apogee -> terminal dive!
 */
export function evaluateStrategicMissileArc(
  m: {
    startX: number;
    startY: number;
    startZ: number;
    targetX: number;
    targetY: number;
    targetZ: number;
    peakHeightM: number;
    flightDurationSec: number;
    launchPrepSec?: number;
    isSubmunition?: boolean;
    fanX?: number;
    fanZ?: number;
  },
  tSec: number
): StrategicMissilePose {
  const prep = m.isSubmunition ? 0 : Math.max(0, m.launchPrepSec ?? 0);
  const flightDur = Math.max(0.1, m.flightDurationSec);

  // Separated MIRV precision submunitions peel smoothly outward from mid-air separation before diving straight into their exact target!
  if (m.isSubmunition) {
    const u = Math.max(0, Math.min(1, tSec / flightDur));
    const liftBonus = Math.max(8, m.peakHeightM - m.startY);
    const fanX = m.fanX ?? 0;
    const fanZ = m.fanZ ?? 0;
    const sampleSub = (su: number) => {
      const fanEnv = Math.sin(su * Math.PI) * (1 - su * 0.35);
      const diveY = m.startY + (m.targetY - m.startY) * (su * su * 0.68 + su * 0.32) + Math.sin(su * Math.PI) * liftBonus;
      return {
        x: m.startX + (m.targetX - m.startX) * su + fanX * fanEnv,
        y: diveY,
        z: m.startZ + (m.targetZ - m.startZ) * su + fanZ * fanEnv,
      };
    };
    const pos = sampleSub(u);
    const eps = 0.005;
    const pPrev = sampleSub(Math.max(0, u - eps));
    const pNext = sampleSub(Math.min(1, u + eps));
    const vx = pNext.x - pPrev.x;
    const vy = pNext.y - pPrev.y;
    const vz = pNext.z - pPrev.z;
    const vLen = Math.hypot(vx, vy, vz) || 1;
    return {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      dirX: vx / vLen,
      dirY: vy / vLen,
      dirZ: vz / vLen,
      phase: 'flight',
      flightU: 0.5 + u * 0.5,
      thrust: u < 0.78 ? 0.92 : 0.65,
    };
  }

  const liftOffsetY = prep > 0 ? 15.5 : 0;
  const padY = m.startY - (prep > 0 ? 3.8 : 0);

  if (prep > 0 && tSec < prep) {
    const igniteEnd = prep * 0.58;
    if (tSec < igniteEnd) {
      const p = Math.max(0, tSec / Math.max(0.01, igniteEnd));
      return {
        x: m.startX,
        y: padY + p * 0.85,
        z: m.startZ,
        dirX: 0,
        dirY: 1,
        dirZ: 0,
        phase: 'ignition',
        flightU: 0,
        thrust: p < 0.55 ? 0.08 : 0.12 + ((p - 0.55) / 0.45) * 0.78,
      };
    }
    const v = Math.max(0, Math.min(1, (tSec - igniteEnd) / Math.max(0.01, prep - igniteEnd)));
    const startLiftoffY = padY + 0.85;
    return {
      x: m.startX,
      y: startLiftoffY + v * v * (m.startY + liftOffsetY - startLiftoffY),
      z: m.startZ,
      dirX: 0,
      dirY: 1,
      dirZ: 0,
      phase: 'liftoff',
      flightU: 0,
      thrust: 1.0,
    };
  }

  const u = Math.max(0, Math.min(1, (tSec - prep) / flightDur));
  const liftTopY = m.startY + liftOffsetY;
  const arcLift = Math.max(72, m.peakHeightM - Math.max(liftTopY, m.targetY));

  const samplePoint = (su: number) => {
    const hu = su < 0.2 ? Math.pow(su / 0.2, 2) * 0.09 : 0.09 + ((su - 0.2) / 0.8) * 0.91;
    return {
      x: m.startX + (m.targetX - m.startX) * hu,
      y: liftTopY + (m.targetY - liftTopY) * su + Math.sin(su * Math.PI) * arcLift,
      z: m.startZ + (m.targetZ - m.startZ) * hu,
    };
  };

  const pos = samplePoint(u);
  const eps = 0.004;
  const pPrev = samplePoint(Math.max(0, u - eps));
  const pNext = samplePoint(Math.min(1, u + eps));
  const vx = pNext.x - pPrev.x;
  const vy = pNext.y - pPrev.y;
  const vz = pNext.z - pPrev.z;
  const vLen = Math.hypot(vx, vy, vz) || 1;

  return {
    x: pos.x,
    y: pos.y,
    z: pos.z,
    dirX: vx / vLen,
    dirY: vy / vLen,
    dirZ: vz / vLen,
    phase: 'flight',
    flightU: u,
    thrust: u < 0.72 ? 1.0 : 0.72,
  };
}
export const CIWS_RANGE_M = 85;
/** Standalone optical sensor pre-track range when no friendly RD-01 Radar Tower is online (clear LOS required). */
export const CIWS_SOLO_TRACK_RANGE_M = 105;
/** Extended CIWS-01 engagement range when cued by a friendly RD-01 Tactical Radar Tower data-link (clear LOS still required to fire). */
export const CIWS_RADAR_RANGE_M = 155;
/** Long-range CIWS-01 pre-tracking slew horizon when cued by a friendly RD-01 Radar Tower. */
export const CIWS_RADAR_TRACK_RANGE_M = 230;
/** High-altitude aerial threat detection radius around each active RD-01 Tactical Radar Tower (detects incoming missiles & shells). */
export const RADAR_AERIAL_DETECT_RANGE_M = 320;
export const CIWS_MAX_AMMO_PER_TYPE = 150;
/** Interception HP pool for incoming 155mm artillery shells (requires sustained CIWS focus fire — ~0.50s w/ Smart Munitions). */
export const CIWS_SHELL_INTERCEPT_HP = 6;
/** Interception HP pool for incoming Strategic Missiles (requires sustained CIWS focus fire — ~1.00s w/ Smart Munitions). */
export const CIWS_MISSILE_INTERCEPT_HP = 10;
/** Fire-control radar slew & re-acquisition delay (sec) whenever a CIWS-01 turret switches from one target to another. */
export const CIWS_TARGET_SWITCH_DELAY_SEC = 0.45;

export const SHIELD_MIN_RADIUS_M = 12;
export const SHIELD_MAX_RADIUS_M = 64;
export const SHIELD_DEFAULT_RADIUS_M = 20;
export const SHIELD_RADIUS_STEP_M = 2;
export const SHIELD_REBOOT_DURATION_SEC = 12;

export interface ShieldSizePreset {
  label: string;
  radiusM: number;
}

export const SHIELD_SIZE_PRESETS: readonly ShieldSizePreset[] = [
  { label: 'MINI', radiusM: 12 },
  { label: 'SMALL', radiusM: 20 },
  { label: 'MEDIUM', radiusM: 34 },
  { label: 'LARGE', radiusM: 48 },
  { label: 'MAX', radiusM: 64 },
];

export function clampShieldRadiusM(radiusM: number): number {
  if (!Number.isFinite(radiusM)) return SHIELD_DEFAULT_RADIUS_M;
  const clamped = Math.max(SHIELD_MIN_RADIUS_M, Math.min(SHIELD_MAX_RADIUS_M, radiusM));
  return Math.round(clamped / SHIELD_RADIUS_STEP_M) * SHIELD_RADIUS_STEP_M;
}

/**
 * Super-linear power demand scaling for SG-01 Shield Generator domes.
 * 12m (Mini) = 15 MW | 20m (Small) = 28 MW | 34m (Medium) = 67 MW | 48m (Large) = 128 MW | 64m (Max) = 224 MW.
 */
export function computeShieldPowerMW(radiusM: number): number {
  const r = clampShieldRadiusM(radiusM);
  const delta = r - SHIELD_MIN_RADIUS_M;
  return Math.round(15 + 0.055 * delta * delta + 1.15 * delta);
}

/**
 * Force-field dome HP pool scaling with dome radius.
 * 12m = 900 HP | 20m = 1,180 HP | 34m = 1,670 HP | 48m = 2,160 HP | 64m = 2,720 HP.
 */
export function computeShieldMaxHp(radiusM: number): number {
  const r = clampShieldRadiusM(radiusM);
  return Math.round(900 + (r - SHIELD_MIN_RADIUS_M) * 35);
}

export function getShieldGeneratorCenterWorld(
  b: Pick<BuildingEntity, 'gx' | 'gz' | 'dir'>
): { cx: number; cz: number } {
  // 4x4 non-centered footprint: center offset is (+1.5, +1.5) along right/back
  const rightDx = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
  const rightDz = b.dir === 0 ? 0 : b.dir === 1 ? 1 : b.dir === 2 ? 0 : -1;
  const backDx = b.dir === 0 ? 0 : b.dir === 1 ? -1 : b.dir === 2 ? 0 : 1;
  const backDz = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
  return {
    cx: (b.gx + (rightDx + backDx) * 1.5) * 2,
    cz: (b.gz + (rightDz + backDz) * 1.5) * 2,
  };
}

export function getActiveShieldGenerators(
  state: WorldState,
  teamId?: TeamId
): Array<{
  key: string;
  building: BuildingEntity;
  teamId: TeamId;
  cx: number;
  cz: number;
  targetRadiusM: number;
  currentRadiusM: number;
  active: boolean;
}> {
  const out: Array<{
    key: string;
    building: BuildingEntity;
    teamId: TeamId;
    cx: number;
    cz: number;
    targetRadiusM: number;
    currentRadiusM: number;
    active: boolean;
  }> = [];
  for (const [key, b] of Object.entries(state.buildings)) {
    if (b.type !== 'shield_generator') continue;
    const bTeam = b.teamId ?? 'player';
    if (teamId !== undefined && bTeam !== teamId) continue;
    const { cx, cz } = getShieldGeneratorCenterWorld(b);
    const targetRadiusM = clampShieldRadiusM(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M);
    const currentRadiusM = Math.max(0, b.shieldCurrentRadiusM ?? 0);
    const active =
      b.powerStatus === 'powered' &&
      (b.empDisabledSec ?? 0) <= 0 &&
      (b.shieldRebootSec ?? 0) <= 0 &&
      (b.shieldHp ?? 0) > 0 &&
      currentRadiusM >= 6;
    out.push({ key, building: b, teamId: bTeam, cx, cz, targetRadiusM, currentRadiusM, active });
  }
  return out;
}

export const MISSILE_PIPE_FUELS: readonly ItemId[] = [
  'gas_rocket_fuel',
  'gas_ion_fuel',
  'fld_hyperfuel',
];

/** Packaged rocket/hyper-fuel canisters accepted for manual fuel top-up inside the MS-01 inspector (+10 m³ each). */
export const MISSILE_PACKAGED_FUEL_MAP: Partial<Record<ItemId, { fluidId: ItemId; m3PerUnit: number }>> = {
  pkg_rocket_fuel: { fluidId: 'gas_rocket_fuel', m3PerUnit: 10 },
  pkg_hyperfuel: { fluidId: 'fld_hyperfuel', m3PerUnit: 10 },
  pkg_fuel: { fluidId: 'fld_hyperfuel', m3PerUnit: 5 },
};

export const CLUSTER_SUBMUNITION_COUNT = 4;
export const CLUSTER_STRIKE_ZONE_RADIUS_M = 65;
export const CLUSTER_SUBMUNITION_SPLASH_M = 11;
export const CLUSTER_SPLIT_FLIGHT_U = 0.5;

export interface MissileWarheadSpec {
  type: MissileWarheadType;
  code: string;
  name: string;
  tier: number;
  summary: string;
  unitDamage: number;
  buildingDamage: number;
  splashRadiusM: number;
  empDurationSec?: number;
  falloutDurationSec?: number;
  falloutRadiusM?: number;
  submunitionCount?: number;
  strikeZoneRadiusM?: number;
  accentColor: string;
  ingredients: readonly BuildingCost[];
}

export const MISSILE_WARHEAD_SPECS: Record<MissileWarheadType, MissileWarheadSpec> = {
  he: {
    type: 'he',
    code: 'WH-HE',
    name: 'MIRV Cluster ICBM',
    tier: 5,
    summary: '4× precision MIRV submunitions — splits mid-flight to hit 4 exact targets',
    unitDamage: 480,
    buildingDamage: 1050,
    splashRadiusM: CLUSTER_SUBMUNITION_SPLASH_M,
    submunitionCount: CLUSTER_SUBMUNITION_COUNT,
    strikeZoneRadiusM: CLUSTER_STRIKE_ZONE_RADIUS_M,
    accentColor: '#f97316',
    ingredients: [
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'elec_compute', amount: 1 },
      { item: 'ord_cluster', amount: 4 },
    ],
  },
  emp: {
    type: 'emp',
    code: 'WH-EMP',
    name: 'EMP Strategic ICBM',
    tier: 6,
    summary: 'Wide-area EMP surge — shuts down turrets, CIWS & bots for 45s',
    unitDamage: 160,
    buildingDamage: 240,
    splashRadiusM: 55,
    empDurationSec: 45,
    accentColor: '#38bdf8',
    ingredients: [
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'elec_compute', amount: 1 },
      { item: 'ord_emp_chg', amount: 4 },
    ],
  },
  fission: {
    type: 'fission',
    code: 'WH-NUC',
    name: 'Tactical Fission ICBM',
    tier: 7,
    summary: 'Colossal nuclear warhead + 65m temporary fallout zone (90s)',
    unitDamage: 1400,
    buildingDamage: 2400,
    splashRadiusM: 44,
    falloutDurationSec: 90,
    falloutRadiusM: 65,
    accentColor: '#b8e617',
    ingredients: [
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'elec_compute', amount: 1 },
      { item: 'nuc_iso_rod', amount: 1 },
    ],
  },
};

export const MISSILE_WARHEAD_ORDER: readonly MissileWarheadType[] = ['he', 'emp', 'fission'];

export function isMissileSiloBeltIngredient(warheadType: MissileWarheadType, itemId: ItemId): boolean {
  return MISSILE_WARHEAD_SPECS[warheadType].ingredients.some((i) => i.item === itemId);
}

export function getMissileSiloFuelM3(b: BuildingEntity): number {
  let total = 0;
  for (const fid of MISSILE_PIPE_FUELS) {
    total += b.fluidBuffers[fid] ?? 0;
  }
  return total;
}

export function getActiveMissileSilos(
  state: WorldState,
  teamId: TeamId = 'player'
): Array<{ key: string; building: BuildingEntity; cx: number; cz: number; ready: boolean }> {
  const out: Array<{ key: string; building: BuildingEntity; cx: number; cz: number; ready: boolean }> = [];
  for (const [key, b] of Object.entries(state.buildings)) {
    if (b.type !== 'missile_silo') continue;
    if ((b.teamId ?? 'player') !== teamId) continue;
    // 5x5 non-centered footprint: center offset is (+2, +2) along right/back
    const rightDx = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
    const rightDz = b.dir === 0 ? 0 : b.dir === 1 ? 1 : b.dir === 2 ? 0 : -1;
    const backDx = b.dir === 0 ? 0 : b.dir === 1 ? -1 : b.dir === 2 ? 0 : 1;
    const backDz = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
    const cx = (b.gx + (rightDx + backDx) * 2) * 2;
    const cz = (b.gz + (rightDz + backDz) * 2) * 2;
    out.push({ key, building: b, cx, cz, ready: Boolean(b.missileReady && b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0) });
  }
  return out;
}

export interface CiwsAmmoProfile {
  itemId: ItemId;
  fireIntervalSec: number;
  damage: number;
  tracerColor: string;
}

export const CIWS_AMMO_PROFILES: readonly CiwsAmmoProfile[] = [
  { itemId: 'ammo_smart', fireIntervalSec: 0.25, damage: 2, tracerColor: '#38bdf8' },
  { itemId: 'ammo_pulse', fireIntervalSec: 0.42, damage: 1, tracerColor: '#15d4b6' },
];

export function isCiwsAmmoAccepted(itemId: ItemId): boolean {
  return CIWS_AMMO_PROFILES.some((p) => p.itemId === itemId);
}

export function getActiveCiwsAmmoProfile(b: BuildingEntity): CiwsAmmoProfile | null {
  if (b.type !== 'point_defense') return null;
  for (const p of CIWS_AMMO_PROFILES) {
    if ((b.inputs[p.itemId] ?? 0) > 0) return p;
  }
  return null;
}

export function getCiwsTotalAmmo(b: BuildingEntity): number {
  if (b.type !== 'point_defense') return 0;
  let total = 0;
  for (const p of CIWS_AMMO_PROFILES) {
    total += b.inputs[p.itemId] ?? 0;
  }
  return total;
}

export interface ArtilleryShellProfile {
  itemId: ItemId;
  label: string;
  unitDamage: number;
  buildingDamage: number;
  splashRadiusM: number;
  reloadSec: number;
  arcColor: string;
  empDurationSec?: number;
}

/** Compatible verified DAG ordnance shells fed into HT-155 Heavy Artillery Batteries (priority order). */
export const ARTILLERY_SHELL_PROFILES: readonly ArtilleryShellProfile[] = [
  {
    itemId: 'ord_cluster',
    label: '155mm Cluster Barrage',
    unitDamage: 220,
    buildingDamage: 340,
    splashRadiusM: 16,
    reloadSec: 7.5,
    arcColor: '#f97316',
  },
  {
    itemId: 'ord_breach_chg',
    label: '155mm High-Explosive',
    unitDamage: 165,
    buildingDamage: 250,
    splashRadiusM: 12,
    reloadSec: 6.0,
    arcColor: '#f59e0b',
  },
  {
    itemId: 'ord_emp_chg',
    label: '155mm EMP Disruptor',
    unitDamage: 90,
    buildingDamage: 120,
    splashRadiusM: 15,
    reloadSec: 7.0,
    arcColor: '#38bdf8',
    empDurationSec: 7.5,
  },
];

export function isArtilleryShellAccepted(itemId: ItemId): boolean {
  return ARTILLERY_SHELL_PROFILES.some((p) => p.itemId === itemId);
}

export function getActiveArtilleryShellProfile(b: BuildingEntity): ArtilleryShellProfile | null {
  if (b.type !== 'artillery_battery') return null;
  for (const prof of ARTILLERY_SHELL_PROFILES) {
    if ((b.inputs[prof.itemId] ?? 0) > 0) return prof;
  }
  return null;
}

export function getArtilleryTotalShells(b: BuildingEntity): number {
  if (b.type !== 'artillery_battery') return 0;
  let total = 0;
  for (const prof of ARTILLERY_SHELL_PROFILES) {
    total += b.inputs[prof.itemId] ?? 0;
  }
  return total;
}

export function getActiveArtilleryBatteries(
  state: WorldState,
  teamId: TeamId = 'player'
): Array<{ key: string; building: BuildingEntity; cx: number; cz: number; minRangeM: number; maxRangeM: number }> {
  const out: Array<{ key: string; building: BuildingEntity; cx: number; cz: number; minRangeM: number; maxRangeM: number }> = [];
  for (const [key, b] of Object.entries(state.buildings)) {
    if (b.type !== 'artillery_battery') continue;
    if ((b.teamId ?? 'player') !== teamId) continue;
    // 4x4 non-centered footprint: center offset is (+1.5, +1.5) along right/back
    const rightDx = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
    const rightDz = b.dir === 0 ? 0 : b.dir === 1 ? 1 : b.dir === 2 ? 0 : -1;
    const backDx = b.dir === 0 ? 0 : b.dir === 1 ? -1 : b.dir === 2 ? 0 : 1;
    const backDz = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
    const cx = (b.gx + (rightDx + backDx) * 1.5) * 2;
    const cz = (b.gz + (rightDz + backDz) * 1.5) * 2;
    out.push({ key, building: b, cx, cz, minRangeM: ARTILLERY_MIN_RANGE_M, maxRangeM: ARTILLERY_MAX_RANGE_M });
  }
  return out;
}

export interface CombatUnitSpec {
  kind: EnemyKind;
  tier: number;
  code: string;
  uescCode?: string;
  playerName: string;
  uescName: string;
  roleSummary: string;
  playerHp: number;
  uescHp: number;
  moveSpeed: number;
  attackRangeM: number;
  detectRangeM: number;
  attackCooldownSec: number;
  unitDamage: number;
  buildingDamage: number;
  ranged: boolean;
  prioritizeBuildings?: boolean;
  buildTimeSec: number;
  ingredients: readonly BuildingCost[];
  accentColor: string;
}

export const COMBAT_UNIT_SPECS: Record<EnemyKind, CombatUnitSpec> = {
  spider_bot: {
    kind: 'spider_bot',
    tier: 1,
    code: 'SK-01',
    playerName: 'RECON SKITTER DRONE',
    uescName: 'RECON SKITTER DRONE',
    roleSummary: 'Fast melee swarmer — ideal for early skirmishes & flanking',
    playerHp: 65,
    uescHp: 55,
    moveSpeed: 6.3,
    attackRangeM: 2.75,
    detectRangeM: 22,
    attackCooldownSec: 0.95,
    unitDamage: 14,
    buildingDamage: 18,
    ranged: false,
    buildTimeSec: 12,
    ingredients: [
      { item: 'part_deimos_plate', amount: 4 },
      { item: 'part_kin_rotor', amount: 2 },
      { item: 'ammo_kin_spike', amount: 4 },
    ],
    accentColor: '#b8e617',
  },
  trooper: {
    kind: 'trooper',
    tier: 2,
    code: 'FG-02',
    uescCode: 'UESC-02',
    playerName: 'FORGEGUARD STRIDER',
    uescName: 'UESC SECURITY TROOPER',
    roleSummary: 'Versatile ranged infantry walker with tactical pulse carbine',
    playerHp: 135,
    uescHp: 90,
    moveSpeed: 4.1,
    attackRangeM: 22,
    detectRangeM: 25,
    attackCooldownSec: 1.3,
    unitDamage: 14,
    buildingDamage: 18,
    ranged: true,
    buildTimeSec: 18,
    ingredients: [
      { item: 'part_trax_beam', amount: 4 },
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'ammo_pulse', amount: 8 },
    ],
    accentColor: '#15d4b6',
  },
  heavy_trooper: {
    kind: 'heavy_trooper',
    tier: 3,
    code: 'UESC-HVY',
    uescCode: 'UESC-HVY',
    playerName: 'HEAVY PHALANX GUARD',
    uescName: 'UESC HEAVY SHIELD TROOPER',
    roleSummary: 'Armored phalanx trooper with deployable hard-light ballistic shield (Blue -> Magenta -> Red)',
    playerHp: 210,
    uescHp: 175,
    moveSpeed: 2.55,
    attackRangeM: 25,
    detectRangeM: 27,
    attackCooldownSec: 1.45,
    unitDamage: 22,
    buildingDamage: 30,
    ranged: true,
    buildTimeSec: 22,
    ingredients: [
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'part_reinf_plate', amount: 6 },
      { item: 'ammo_pulse', amount: 12 },
    ],
    accentColor: '#6366f1',
  },
  siege_walker: {
    kind: 'siege_walker',
    tier: 5,
    code: 'SB-05',
    uescCode: 'UESC-05',
    playerName: 'SIEGE BREACHER WALKER',
    uescName: 'UESC SIEGE ENFORCER',
    roleSummary: 'Heavy demolition walker — shreds UESC turrets, rigs & walls',
    playerHp: 340,
    uescHp: 300,
    moveSpeed: 3.3,
    attackRangeM: 28,
    detectRangeM: 30,
    attackCooldownSec: 1.65,
    unitDamage: 28,
    buildingDamage: 62,
    ranged: true,
    prioritizeBuildings: true,
    buildTimeSec: 26,
    ingredients: [
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'part_servo_motor', amount: 4 },
      { item: 'ord_cluster', amount: 3 },
    ],
    accentColor: '#f97316',
  },
  apex_mech: {
    kind: 'apex_mech',
    tier: 7,
    code: 'AM-08',
    uescCode: 'UESC-08',
    playerName: 'COMPILER APEX MECH',
    uescName: 'UESC COLOSSUS MECH',
    roleSummary: 'Towering endgame war-mech with twin heavy plasma cannons',
    playerHp: 780,
    uescHp: 680,
    moveSpeed: 3.0,
    attackRangeM: 34,
    detectRangeM: 36,
    attackCooldownSec: 1.1,
    unitDamage: 46,
    buildingDamage: 90,
    ranged: true,
    buildTimeSec: 38,
    ingredients: [
      { item: 'part_clad_cet', amount: 4 },
      { item: 'elec_compute', amount: 2 },
      { item: 'fuel_volt_bat', amount: 2 },
    ],
    accentColor: '#38bdf8',
  },
};

export const UNIT_BLUEPRINT_ORDER: readonly EnemyKind[] = [
  'spider_bot',
  'trooper',
  'siege_walker',
  'apex_mech',
];

/** Active hostile UESC combat unit roster (Arachne Spider Bot retired; Base Trooper -> Heavy Shield Trooper -> Enforcer -> Colossus). */
export const UESC_UNIT_ORDER: readonly EnemyKind[] = [
  'trooper',
  'heavy_trooper',
  'siege_walker',
  'apex_mech',
];

export function isUnitFabricatorIngredient(unitKind: EnemyKind, itemId: ItemId): boolean {
  return COMBAT_UNIT_SPECS[unitKind].ingredients.some((i) => i.item === itemId);
}

export interface TurretAmmoProfile {
  itemId: ItemId;
  damage: number;
  fireIntervalSec: number;
  tracerColor: string;
  stunSec?: number;
}

export interface TurretSpec {
  rangeM: number;
  muzzleHeightM: number;
  maxAmmoPerType: number;
  /** Accepted ammo profiles in firing priority order (best DPS/tier first) */
  ammoProfiles: readonly TurretAmmoProfile[];
}

export const TURRET_SPECS: Record<'turret_kinetic' | 'turret_rail', TurretSpec> = {
  turret_kinetic: {
    rangeM: 38,
    muzzleHeightM: 2.55,
    maxAmmoPerType: 100,
    ammoProfiles: [
      { itemId: 'ammo_pulse', damage: 14, fireIntervalSec: 0.28, tracerColor: '#15d4b6' },
      { itemId: 'ammo_kin_spike', damage: 22, fireIntervalSec: 0.58, tracerColor: '#f97316' },
    ],
  },
  turret_rail: {
    rangeM: 60,
    muzzleHeightM: 3.35,
    maxAmmoPerType: 100,
    ammoProfiles: [
      { itemId: 'ord_cluster', damage: 75, fireIntervalSec: 1.75, tracerColor: '#f43f5e', stunSec: 0.9 },
      { itemId: 'ammo_kin_spike', damage: 46, fireIntervalSec: 1.35, tracerColor: '#38bdf8', stunSec: 0.5 },
      { itemId: 'ammo_pulse', damage: 34, fireIntervalSec: 1.0, tracerColor: '#38bdf8', stunSec: 0.25 },
    ],
  },
};

export function isTurretType(type: BuildingType): type is 'turret_kinetic' | 'turret_rail' {
  return type === 'turret_kinetic' || type === 'turret_rail';
}

export function isTurretAmmoAccepted(type: BuildingType, itemId: ItemId): boolean {
  if (!isTurretType(type)) return false;
  return TURRET_SPECS[type].ammoProfiles.some((p) => p.itemId === itemId);
}

export function getActiveTurretAmmoProfile(b: BuildingEntity): TurretAmmoProfile | null {
  if (!isTurretType(b.type)) return null;
  for (const prof of TURRET_SPECS[b.type].ammoProfiles) {
    if ((b.inputs[prof.itemId] ?? 0) > 0) return prof;
  }
  return null;
}

export function getTurretTotalAmmo(b: BuildingEntity): number {
  if (!isTurretType(b.type)) return 0;
  let total = 0;
  for (const prof of TURRET_SPECS[b.type].ammoProfiles) {
    total += b.inputs[prof.itemId] ?? 0;
  }
  return total;
}

export function getActiveRadarTowers(
  state: WorldState,
  teamId: TeamId = 'player'
): Array<{ key: string; building: BuildingEntity; cx: number; cz: number; rangeM: number }> {
  const out: Array<{ key: string; building: BuildingEntity; cx: number; cz: number; rangeM: number }> = [];
  for (const [key, b] of Object.entries(state.buildings)) {
    if (b.type !== 'radar_tower') continue;
    if ((b.teamId ?? 'player') !== teamId) continue;
    if (b.powerStatus !== 'powered' || (b.empDisabledSec ?? 0) > 0) continue;
    // 3x3 non-centered footprint: center offset is (+1, +1) along right/back
    const rightDx = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
    const rightDz = b.dir === 0 ? 0 : b.dir === 1 ? 1 : b.dir === 2 ? 0 : -1;
    const backDx = b.dir === 0 ? 0 : b.dir === 1 ? -1 : b.dir === 2 ? 0 : 1;
    const backDz = b.dir === 0 ? 1 : b.dir === 1 ? 0 : b.dir === 2 ? -1 : 0;
    const cx = (b.gx + rightDx + backDx) * 2;
    const cz = (b.gz + rightDz + backDz) * 2;
    out.push({ key, building: b, cx, cz, rangeM: RADAR_TOWER_RANGE_M });
  }
  return out;
}

export function isPointInRadarCoverage(
  state: WorldState,
  wx: number,
  wz: number,
  teamId: TeamId = 'player'
): boolean {
  const towers = getActiveRadarTowers(state, teamId);
  for (const t of towers) {
    if (Math.hypot(wx - t.cx, wz - t.cz) <= t.rangeM) return true;
  }
  return false;
}

export function getUnitTeam(unit: Pick<EnemyEntity, 'teamId'>): TeamId {
  return unit.teamId ?? 'uesc';
}

export function getUnitDisplayName(unit: Pick<EnemyEntity, 'kind' | 'teamId'>): string {
  const team = getUnitTeam(unit);
  const spec = COMBAT_UNIT_SPECS[unit.kind] ?? COMBAT_UNIT_SPECS.trooper;
  return team === 'player' ? spec.playerName : spec.uescName;
}

/** Team-aware short unit code (`SK-01`/`FG-02`/`SB-05`/`AM-08` for Runner vs `UESC-02`/`UESC-HVY`/`UESC-05`/`UESC-08` for UESC). */
export function getUnitDisplayCode(kind: EnemyKind, teamId: TeamId = 'uesc'): string {
  const spec = COMBAT_UNIT_SPECS[kind] ?? COMBAT_UNIT_SPECS.trooper;
  return teamId === 'player' ? spec.code : (spec.uescCode ?? spec.code);
}

export function getDefaultUnitMaxHp(kind: EnemyKind, teamId: TeamId = 'uesc'): number {
  const spec = COMBAT_UNIT_SPECS[kind] ?? COMBAT_UNIT_SPECS.trooper;
  return teamId === 'player' ? spec.playerHp : spec.uescHp;
}

/** Authoritative deployable hard-light energy shield capacity for phalanx shield units (`heavy_trooper`). */
export function getDefaultUnitMaxShieldHp(kind: EnemyKind, _teamId: TeamId = 'uesc'): number {
  return kind === 'heavy_trooper' ? 180 : 0;
}

/** Center-of-mass aim elevation (meters above ground) for ranged/melee targeting & LOS rays. */
export function getUnitAimHeight(kind: EnemyKind): number {
  if (kind === 'apex_mech') return 2.4;
  if (kind === 'siege_walker') return 1.6;
  if (kind === 'heavy_trooper') return 1.35;
  if (kind === 'trooper') return 1.15;
  return 0.45;
}

/**
 * Authoritative structural HP pool for every factory building and modular architecture block.
 * Fortifications (Armored Walls, Blast Doors, Perimeter Fences) soak heavy fire so defensive perimeters matter.
 */
export function getBuildingMaxHp(type: BuildingType): number {
  switch (type) {
    // Fortified Military Perimeter Architecture (AR-07 Blast Door & AR-08 Armored Fence = 4×–5× standard blocks!)
    case 'blast_door':
      return 1500;
    case 'armored_fence':
      return 1200;

    // Regular Modular 2x2 Architectural Blocks (AR-01 .. AR-06)
    case 'wall':
      return 300;
    case 'foundation':
      return 260;
    case 'ramp':
      return 220;
    case 'ramp_wall':
      return 200;
    case 'window_wall':
      return 160;
    case 'glass_foundation':
      return 160;

    // Monumental & Endgame Infrastructure
    case 'orbital_uplink':
      return 1200;
    case 'fission_reactor':
      return 750;
    case 'quantum_loom':
      return 620;
    case 'synchrotron':
      return 560;
    case 'transmuter':
      return 480;
    case 'manufacturer':
      return 420;
    case 'blender':
      return 400;
    case 'coal_generator':
    case 'fuel_generator':
      return 360;
    case 'refinery':
      return 340;
    case 'turret_rail':
      return 520;
    case 'artillery_battery':
      return 560;
    case 'missile_silo':
      return 900;
    case 'point_defense':
      return 420;
    case 'shield_generator':
      return 650;
    case 'unit_fabricator':
      return 480;
    case 'radar_tower':
      return 380;
    case 'turret_kinetic':
      return 320;
    case 'uesc_command_core':
      return 3500;
    case 'uesc_node_extractor':
      return 500;
    case 'uesc_power_relay':
      return 420;

    // Extraction & Standard Production
    case 'miner_mk3':
    case 'well_pressurizer':
      return 340;
    case 'miner_mk2':
    case 'foundry':
    case 'assembler':
    case 'fluid_extractor':
      return 260;
    case 'storage':
    case 'shell_armory':
    case 'telemetry_lab':
    case 'sink':
      return 220;
    case 'miner':
    case 'smelter':
    case 'constructor':
    case 'packager':
    case 'biomass_burner':
      return 190;
    case 'solar_panel':
    case 'drop_drill':
      return 140;

    // Maglev Unirail Logistics Infrastructure
    case 'train_station':
      return 900;
    case 'train_locomotive':
      return 600;
    case 'train_solid_car':
    case 'train_liquid_car':
      return 450;
    case 'train_track':
      return 320;

    // Logistics & Power Distribution
    case 'power_pole_mk3':
      return 150;
    case 'power_pole_mk2':
      return 125;
    case 'splitter':
    case 'merger':
      return 115;
    case 'power_pole':
    case 'pipe':
      return 100;
    case 'belt':
    case 'belt_mk2':
    case 'belt_mk3':
    case 'belt_mk4':
    case 'belt_mk5':
      return 85;
  }
}

/**
 * Computes a deterministic 50% construction-material refund when a building or structure
 * is destroyed in combat.
 *
 * - Even quantities refund exact half (`4 -> 2`, `2 -> 1`).
 * - Odd quantities across multi-item costs alternate rounding so total returned items stay ~50%
 *   (e.g., `1 poly_conc + 1 deimos_plate` returns `1` item instead of `0`).
 * - Single-unit 1-cost tiles (e.g., 1 belt costing 1 plate) refund 1 half the time based on
 *   deterministic tile parity `paritySeed` so belt lines average exact 50% without crate spam.
 */
export function computeSalvageRefund(
  costs: readonly BuildingCost[],
  paritySeed = 0
): Partial<Record<ItemId, number>> {
  const refund: Partial<Record<ItemId, number>> = {};
  let oddCarry = Math.abs(Math.trunc(paritySeed)) % 2;

  for (const c of costs) {
    if (c.amount <= 0) continue;
    let qty = Math.floor(c.amount / 2);
    if (c.amount % 2 === 1) {
      if (oddCarry === 0) {
        qty += 1;
      }
      oddCarry = 1 - oddCarry;
    }
    if (qty > 0) {
      refund[c.item] = (refund[c.item] ?? 0) + qty;
    }
  }

  return refund;
}

export function hasSalvageItems(items: Partial<Record<ItemId, number>>): boolean {
  for (const count of Object.values(items)) {
    if (count && count > 0) return true;
  }
  return false;
}
