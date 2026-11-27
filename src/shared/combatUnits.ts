import { BuildingCost, BuildingEntity, BuildingType, EnemyEntity, EnemyKind, ItemId, TeamId, WorldState } from './types';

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
    uescName: 'ARACHNE SPIDER BOT',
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
    playerName: 'FORGEGUARD STRIDER',
    uescName: 'UESC SECURITY TROOPER',
    roleSummary: 'Versatile ranged combat walker with plasma carbine',
    playerHp: 135,
    uescHp: 110,
    moveSpeed: 4.2,
    attackRangeM: 24,
    detectRangeM: 26,
    attackCooldownSec: 1.25,
    unitDamage: 16,
    buildingDamage: 22,
    ranged: true,
    buildTimeSec: 18,
    ingredients: [
      { item: 'part_trax_beam', amount: 4 },
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'ammo_pulse', amount: 8 },
    ],
    accentColor: '#15d4b6',
  },
  siege_walker: {
    kind: 'siege_walker',
    tier: 5,
    code: 'SB-05',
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
    if (b.powerStatus !== 'powered') continue;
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

export function getDefaultUnitMaxHp(kind: EnemyKind, teamId: TeamId = 'uesc'): number {
  const spec = COMBAT_UNIT_SPECS[kind] ?? COMBAT_UNIT_SPECS.trooper;
  return teamId === 'player' ? spec.playerHp : spec.uescHp;
}

/**
 * Authoritative structural HP pool for every factory building and modular architecture block.
 * Fortifications (Armored Walls, Blast Doors, Perimeter Fences) soak heavy fire so defensive perimeters matter.
 */
export function getBuildingMaxHp(type: BuildingType): number {
  switch (type) {
    // Fortified 2x2 Architecture (AR-01 .. AR-08)
    case 'blast_door':
      return 450;
    case 'wall':
      return 380;
    case 'armored_fence':
      return 340;
    case 'foundation':
      return 320;
    case 'ramp':
      return 280;
    case 'ramp_wall':
      return 260;
    case 'window_wall':
      return 240;
    case 'glass_foundation':
      return 240;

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
