import { getBuildingMaxHp } from './combatUnits';
import { getBuildingAtTile, getBuildingCenterWorld, getBuildingOccupiedTiles, isMinerType } from './recipes';
import {
  FLOOR_HEIGHT,
  getStructureWorldCenter,
  STRUCTURE_HALF,
  STRUCTURE_SPAN_TILES,
  structureKey,
} from './structures';
import {
  BuildingEntity,
  BuildingType,
  Dir,
  dirDelta,
  EnemyEntity,
  GameMode,
  ResourceNode,
  TILE_SIZE,
  tileKey,
  WarEffortState,
  WorldState,
} from './types';
import { PINWHEEL_ARM_TOP_Y } from './uescPinwheel';
import {
  isPointInUescConcrete,
  UESC_BASE_CENTER_X,
  UESC_BASE_CENTER_Z,
  UESC_BASE_TILE_SHIFT_Z,
} from './worldGen';

/** Shifts Sector 07 tile Z coordinates cleanly from the legacy (-655) baseline to the current UESC_BASE_CENTER_Z. */
const zTile = (baseGz: number): number => baseGz + UESC_BASE_TILE_SHIFT_Z;

/**
 * Headless UESC Strategic Commander AI (Phase 3 War Effort).
 * Strictly zero Three.js or DOM imports.
 *
 * Locked Design Rules:
 * 1. Opening Grace Period: Zero UESC raids during the opening section of a run (`GRACE_PERIOD_SEC`).
 * 2. Periodic Raids (No Snowball Retaliation): After grace period, UESC dispatches periodic robot
 *    raiding squads toward player buildings (and engages the player if attacked). Killing raiders
 *    NEVER triggers retaliatory bonus waves.
 * 3. Slow, Tiered Resource Expansion: UESC captures additional resource nodes VERY slowly,
 *    starting ONLY with nearby basic nodes close around Sector 07 in early game, and expanding
 *    outward toward distant / high-value nodes only later as escalation advances.
 */

export const UESC_COMMAND_CORE_TILE = { gx: 11, gz: zTile(-304) } as const; // Open south plaza of Pinwheel Base
export const UESC_RELAY_TILES = [
  { gx: -5, gz: zTile(-308) },  // Open SW plaza
  { gx: 34, gz: zTile(-328) },  // Open East plaza
] as const;
/** Legacy ground-level plaza turret tiles removed in favor of dedicated perimeter watchtowers & Pinwheel-wing CIWS mounts. */
export const UESC_BASE_TURRET_TILES: ReadonlyArray<{ gx: number; gz: number }> = [];
export const UESC_BASE_CIWS_TILES: ReadonlyArray<{ gx: number; gz: number }> = [];

/** Legacy southern plaza turret tiles cleaned up once when upgrading existing saves. */
const LEGACY_REMOVED_PLAZA_TURRET_TILES: ReadonlyArray<{ gx: number; gz: number }> = [
  { gx: 5, gz: -297 },
  { gx: 19, gz: -297 },
  { gx: 11, gz: -295 },
];

/**
 * 3 Elevated UESC CIWS-01 Point-Defense Turrets mounted flush atop the 3 cantilevered Pinwheel wings
 * (`y = PINWHEEL_ARM_TOP_Y = 30.5m`, centered along each wing's outer flat deck pad at `r ≈ 77–78m`).
 */
export const UESC_PINWHEEL_ROOF_CIWS_TILES: ReadonlyArray<{
  gx: number;
  gz: number;
  dir: Dir;
  wingLabel: string;
}> = [
  { gx: -27, gz: zTile(-324), dir: 3, wingLabel: 'DRONE WING' },       // West wingtip deck (y = 30.5)
  { gx: 31, gz: zTile(-362), dir: 0, wingLabel: 'ORIENTATION WING' },  // NE wingtip deck (y = 30.5)
  { gx: 32, gz: zTile(-293), dir: 2, wingLabel: 'COMMAND WING' },      // SE wingtip deck (y = 30.5)
];

export const UESC_GRACE_PERIOD_SURVIVAL_SEC = 900; // 15 minutes completely safe opening in Survival
export const UESC_GRACE_PERIOD_SANDBOX_SEC = 600;  // 10 minutes in Sandbox
export const UESC_BASE_RAID_INTERVAL_SEC = 270;    // 4.5 minutes between periodic raid squads
export const UESC_BASE_EXPANSION_INTERVAL_SEC = 360; // 6 minutes between slow expansion checks

const EARLY_BASIC_RESOURCES = new Set([
  'ore_ferrite',
  'ore_cuprite',
  'ore_regolith',
  'ore_carbonite',
]);

const MID_TIER_RESOURCES = new Set([
  'ore_ferrite',
  'ore_cuprite',
  'ore_regolith',
  'ore_carbonite',
  'fld_coolant',
  'ore_quartz',
]);

export function createInitialWarState(mode: GameMode): WarEffortState {
  const grace = mode === 'survival' ? UESC_GRACE_PERIOD_SURVIVAL_SEC : UESC_GRACE_PERIOD_SANDBOX_SEC;
  return {
    elapsedSec: 0,
    gracePeriodSec: grace,
    escalationTier: 0,
    uescStockpile: 20,
    nextRaidInSec: grace,
    nextExpansionInSec: 300, // First slow check 5 min in (only nearby Sector 07 basic nodes)
    raidsLaunched: 0,
    uescClaimedNodes: 0,
    uescDefeated: false,
  };
}

export interface UescCommanderCallbacks {
  createBuilding: (type: BuildingType, gx: number, gz: number, dir: Dir, teamId: 'uesc') => BuildingEntity;
  spawnUnit: (opts: {
    kind: EnemyEntity['kind'];
    teamId: 'uesc';
    x: number;
    z: number;
    patrolRadius?: number;
    guardLabel?: string;
    orderX?: number;
    orderZ?: number;
    isRaider?: boolean;
  }) => EnemyEntity;
}

/** Centered AR-07 Armored Blast Door gate slots on each of the 4 cardinal sides of the UESC Sector 07 compound wall. */
export const UESC_PERIMETER_GATE_SLOTS: ReadonlyArray<{ gx: number; gz: number; dir: Dir; label: string }> = [
  { gx: 12, gz: zTile(-366), dir: 0, label: 'North Gate' },
  { gx: 60, gz: zTile(-326), dir: 1, label: 'East Gate' },
  { gx: 12, gz: zTile(-284), dir: 2, label: 'South Gate' },
  { gx: -36, gz: zTile(-326), dir: 3, label: 'West Gate' },
];

const UESC_GATE_KEY_SET = new Set(
  UESC_PERIMETER_GATE_SLOTS.map((g) => structureKey(g.gx, g.gz, 0, `edge_${g.dir}`))
);

/** Proximity trigger radius (m) within which UESC units automatically open UESC-owned AR-07 Blast Doors. */
export const UESC_DOOR_SENSOR_RADIUS = 7.5;

/**
 * Automatically opens UESC-owned AR-07 Armored Blast Doors ONLY when a live UESC unit
 * approaches within `UESC_DOOR_SENSOR_RADIUS`, and seals them shut once no UESC units are nearby.
 * Never opens for the player or friendly (`teamId === 'player'`) units.
 */
export function tickUescBlastDoors(state: WorldState): void {
  let hasUescDoor = false;
  for (const s of Object.values(state.structures)) {
    if (s.type === 'blast_door' && (s.teamId ?? 'player') === 'uesc') {
      hasUescDoor = true;
      break;
    }
  }
  if (!hasUescDoor) return;

  const uescUnits = Object.values(state.enemies).filter(
    (e) => e.hp > 0 && (e.teamId ?? 'uesc') === 'uesc'
  );
  const rSq = UESC_DOOR_SENSOR_RADIUS * UESC_DOOR_SENSOR_RADIUS;

  for (const s of Object.values(state.structures)) {
    if (s.type !== 'blast_door' || (s.teamId ?? 'player') !== 'uesc') continue;
    const { cx, cz } = getStructureWorldCenter(s.gx, s.gz);
    const { dx, dz } = dirDelta(s.dir);
    const doorX = cx + dx * (STRUCTURE_HALF - 0.24);
    const doorZ = cz + dz * (STRUCTURE_HALF - 0.24);
    const doorY = s.level * FLOOR_HEIGHT;

    let openForUesc = false;
    for (const u of uescUnits) {
      const ex = u.x - doorX;
      const ez = u.z - doorZ;
      if (ex * ex + ez * ez <= rSq && Math.abs((u.y ?? doorY) - doorY) <= 4.5) {
        openForUesc = true;
        break;
      }
    }
    s.doorOpen = openForUesc;
  }
}

/**
 * Computes the complete closed ring of 4m grid-aligned `armored_fence` segments enclosing
 * the entire UESC Sector 07 concrete compound apron (`UESC_CONCRETE_POLYGON`).
 * Every cell inside the apron emits fences strictly on its outer boundary edges so the
 * perimeter is 100% water-tight, flush on flat concrete (`y = 0`), and merges seamlessly
 * along all straight stretches via `getArmoredFenceJoinState`.
 */
export function computeUescPerimeterFenceSlots(): Array<{ gx: number; gz: number; dir: Dir }> {
  const minGx = -42;
  const maxGx = 66;
  const minGz = zTile(-372);
  const maxGz = zTile(-278);

  const isInside = (gx: number, gz: number): boolean => {
    const { cx, cz } = getStructureWorldCenter(gx, gz);
    // Keep fence footprints 1.2m inside the outer concrete curb so every segment seats flush on flat concrete
    return isPointInUescConcrete(cx, cz, -1.2);
  };

  const out: Array<{ gx: number; gz: number; dir: Dir }> = [];
  const step = STRUCTURE_SPAN_TILES;
  for (let gz = minGz; gz <= maxGz; gz += step) {
    for (let gx = minGx; gx <= maxGx; gx += step) {
      if (!isInside(gx, gz)) continue;
      if (!isInside(gx, gz - step)) out.push({ gx, gz, dir: 0 });
      if (!isInside(gx + step, gz)) out.push({ gx, gz, dir: 1 });
      if (!isInside(gx, gz + step)) out.push({ gx, gz, dir: 2 });
      if (!isInside(gx - step, gz)) out.push({ gx, gz, dir: 3 });
    }
  }
  return out;
}

/** Core Sector 07 starter deposits & nearby mid-tier frontier deposits ensured for new and upgraded worlds. */
const UESC_REQUIRED_STARTER_NODES: ReadonlyArray<{
  gx: number;
  gz: number;
  resource: ResourceNode['resource'];
  purity: ResourceNode['purity'];
}> = [
  { gx: -18, gz: zTile(-344), resource: 'ore_ferrite', purity: 'normal' },
  { gx: -18, gz: zTile(-352), resource: 'ore_cuprite', purity: 'normal' },
  { gx: 42, gz: zTile(-346), resource: 'ore_carbonite', purity: 'normal' },
  { gx: 36, gz: zTile(-346), resource: 'fld_coolant', purity: 'normal' },
  { gx: -22, gz: zTile(-302), resource: 'ore_regolith', purity: 'normal' },
  { gx: -46, gz: zTile(-252), resource: 'ore_quartz', purity: 'normal' },
  { gx: 86, gz: zTile(-264), resource: 'fld_coolant', purity: 'normal' },
];

/**
 * Seeds the Sector 07 functional industrial production layout inside the Pinwheel compound:
 * - NW Metals Foundry: Ferrite & Cuprite Miners -> Belts -> Smelters -> Constructors -> Storage Depots
 * - NE Power & Coolant Complex: Carbonite Miner + Coolant Extractor -> Coal Power Generator
 * - SW Ordnance & Concrete Yard: Regolith Miner -> Belt -> Constructor -> Storage Depot
 * - SE War-Factory Plaza: 2x UF-01 Unit Fabricator Bays wired to HQ-07 & PR-07 Relays
 */
function seedUescBaseProductionLayout(state: WorldState, cb: UescCommanderCallbacks): void {
  // 1. Ensure the 5 interior starter nodes + 2 nearby frontier nodes exist (supports upgraded saves!)
  for (const n of UESC_REQUIRED_STARTER_NODES) {
    const nk = tileKey(n.gx, n.gz);
    if (!state.nodes[nk]) {
      state.nodes[nk] = { id: `node_${nk}`, gx: n.gx, gz: n.gz, resource: n.resource, purity: n.purity };
    }
  }

  const placeUesc = (
    type: BuildingType,
    gx: number,
    gz: number,
    dir: Dir,
    recipeId: string | null = null
  ): BuildingEntity | null => {
    const tiles = getBuildingOccupiedTiles(type, gx, gz, dir);
    for (const t of tiles) {
      if (getBuildingAtTile(state.buildings, t.gx, t.gz)) return null;
    }
    const ent = cb.createBuilding(type, gx, gz, dir, 'uesc');
    if (recipeId) ent.recipeId = recipeId;
    state.buildings[tileKey(gx, gz)] = ent;
    return ent;
  };

  const placeBeltLine = (coords: Array<[number, number]>, dir: Dir): void => {
    for (const [bx, bz] of coords) {
      placeUesc('belt', bx, bz, dir);
    }
  };

  const placePipeLine = (coords: Array<[number, number, Dir]>): void => {
    for (const [px, pz, pdir] of coords) {
      placeUesc('pipe', px, pz, pdir);
    }
  };

  const connectWire = (aGx: number, aGz: number, bGx: number, bGz: number): void => {
    const fromKey = tileKey(aGx, aGz);
    const toKey = tileKey(bGx, bGz);
    if (!state.buildings[fromKey] || !state.buildings[toKey]) return;
    const exists = state.powerLines.some(
      (l) => (l.fromKey === fromKey && l.toKey === toKey) || (l.fromKey === toKey && l.toKey === fromKey)
    );
    if (!exists) {
      state.powerLines.push({
        id: `wire_${state.nextEntityId++}`,
        fromKey,
        toKey,
      });
    }
  };

  // --- SECTOR A: NW Metals Foundry (Ferrite Line @ zTile(-344), Cuprite Line @ zTile(-352)) ---
  placeUesc('miner', -18, zTile(-344), 1);
  placeBeltLine([[-16, zTile(-344)], [-15, zTile(-344)]], 1);
  placeUesc('smelter', -12, zTile(-344), 1, 'rec_ingot_ferrite');
  placeBeltLine([[-11, zTile(-344)], [-10, zTile(-344)]], 1);
  placeUesc('constructor', -7, zTile(-344), 1, 'rec_part_deimos_plate');
  placeBeltLine([[-6, zTile(-344)], [-5, zTile(-344)]], 1);
  placeUesc('storage', -2, zTile(-344), 1);

  placeUesc('miner', -18, zTile(-352), 1);
  placeBeltLine([[-16, zTile(-352)], [-15, zTile(-352)]], 1);
  placeUesc('smelter', -12, zTile(-352), 1, 'rec_ingot_cuprite');
  placeBeltLine([[-11, zTile(-352)], [-10, zTile(-352)]], 1);
  placeUesc('constructor', -7, zTile(-352), 1, 'rec_part_alt_wire');
  placeBeltLine([[-6, zTile(-352)], [-5, zTile(-352)]], 1);
  placeUesc('storage', -2, zTile(-352), 1);

  // --- SECTOR B: NE Power & Coolant Complex (Carbonite + Coolant -> Coal Generator) ---
  placeUesc('miner', 42, zTile(-346), 2);
  placeBeltLine([[42, zTile(-344)], [42, zTile(-343)], [42, zTile(-342)]], 2);
  placeUesc('fluid_extractor', 36, zTile(-346), 2);
  placePipeLine([
    [36, zTile(-344), 2],
    [36, zTile(-343), 1],
    [37, zTile(-343), 1],
    [38, zTile(-343), 1],
    [39, zTile(-343), 1],
    [40, zTile(-343), 1],
    [41, zTile(-343), 2],
    [41, zTile(-342), 2],
  ]);
  const coalGen = placeUesc('coal_generator', 43, zTile(-336), 2);
  if (coalGen) {
    coalGen.inputs.ore_carbonite = 40;
    coalGen.fluidBuffers = { ...(coalGen.fluidBuffers ?? {}), fld_coolant: 400 };
  }

  // --- SECTOR C: SW Ordnance & Concrete Yard (Regolith -> Poly-Concrete Depot) ---
  placeUesc('miner', -22, zTile(-302), 1);
  placeBeltLine([[-20, zTile(-302)], [-19, zTile(-302)]], 1);
  placeUesc('constructor', -16, zTile(-302), 1, 'rec_part_poly_conc');
  placeBeltLine([[-15, zTile(-302)], [-14, zTile(-302)]], 1);
  placeUesc('storage', -11, zTile(-302), 1);

  // --- SECTOR D: SE War-Factory & Unit Fabrication Plaza (2x UF-01 Unit Fabricator Bays) ---
  const uf1 = placeUesc('unit_fabricator', 28, zTile(-306), 2);
  if (uf1) {
    uf1.unitBlueprintId = 'trooper';
    uf1.craftProgress = 2.0;
  }
  const uf2 = placeUesc('unit_fabricator', 36, zTile(-306), 2);
  if (uf2) {
    uf2.unitBlueprintId = 'heavy_trooper';
    uf2.craftProgress = 5.0;
  }

  // --- Clean UESC Power Distribution Grid (HQ-07 + PR-07 Relays + 5x Power Pole Mk.2) ---
  placeUesc('power_pole_mk2', -12, zTile(-348), 0); // NW Metals Yard Hub
  placeUesc('power_pole_mk2', -6, zTile(-328), 0);  // West Trunk Bridge (PR-07 #1 <-> NW Yard)
  placeUesc('power_pole_mk2', 39, zTile(-341), 0);  // NE Power Yard Hub
  placeUesc('power_pole_mk2', -18, zTile(-305), 0); // SW Regolith Yard Hub
  placeUesc('power_pole_mk2', 31, zTile(-314), 0);  // SE War-Factory Hub

  // Backbone: HQ-07 <-> PR-07 #1 & SE War-Factory Hub (UESC_COMMAND_CORE_TILE.gz is already shifted!)
  connectWire(UESC_COMMAND_CORE_TILE.gx, UESC_COMMAND_CORE_TILE.gz, -5, zTile(-308));
  connectWire(UESC_COMMAND_CORE_TILE.gx, UESC_COMMAND_CORE_TILE.gz, 31, zTile(-314));

  // NW Metals Yard Grid
  connectWire(-5, zTile(-308), -6, zTile(-328));
  connectWire(-6, zTile(-328), -12, zTile(-348));
  connectWire(-12, zTile(-348), -18, zTile(-344));
  connectWire(-12, zTile(-348), -18, zTile(-352));
  connectWire(-12, zTile(-348), -12, zTile(-344));
  connectWire(-12, zTile(-348), -12, zTile(-352));
  connectWire(-12, zTile(-348), -7, zTile(-344));
  connectWire(-12, zTile(-348), -7, zTile(-352));

  // SW Ordnance Yard Grid
  connectWire(-5, zTile(-308), -18, zTile(-305));
  connectWire(-18, zTile(-305), -22, zTile(-302));
  connectWire(-18, zTile(-305), -16, zTile(-302));

  // NE Power & Coolant Yard Grid
  connectWire(34, zTile(-328), 39, zTile(-341));
  connectWire(39, zTile(-341), 42, zTile(-346));
  connectWire(39, zTile(-341), 36, zTile(-346));
  connectWire(39, zTile(-341), 43, zTile(-336));

  // SE War-Factory Grid
  connectWire(34, zTile(-328), 31, zTile(-314));
  connectWire(31, zTile(-314), 28, zTile(-306));
  connectWire(31, zTile(-314), 36, zTile(-306));
}

export interface UescWatchtowerSpec {
  id: string;
  /** Even-grid SW/NW origin of the watchtower footprint (1×1 cell for mid-wall, 2×2 cells for corner bastions) */
  fgx: number;
  fgz: number;
  /** Size in 4m architectural cells (1 = 4m×4m DT-01 tower, 2 = 8m×8m DT-02 heavy corner bastion) */
  spanCells: 1 | 2;
  /** Primary outward facing direction over the perimeter wall */
  dir: Dir;
  turretType: 'turret_kinetic' | 'turret_rail';
}

/**
 * 12 Fortified UESC Perimeter Watchtowers (top firing deck at y = 8.0m -> muzzle ~10.2–10.8m,
 * giving clear 3D downward firing lines over the 4.0m armored perimeter wall!):
 * - 4 Heavy Corner Bastions (8m × 8m, DT-02 Heavy Rail Turrets) guarding NW, NE, SW, SE corners
 * - 8 Mid-Wall Watchtowers (4m × 4m, DT-01 Kinetic Auto-Turrets) flanking the center gates on all 4 sides
 */
export const UESC_WATCHTOWER_SPECS: readonly UescWatchtowerSpec[] = [
  // 4 Corner Heavy Bastions (DT-02 Heavy Rail Turret on 8m × 8m elevated bunker deck)
  { id: 'wt_corner_sw', fgx: -24, fgz: zTile(-290), spanCells: 2, dir: 2, turretType: 'turret_rail' },
  { id: 'wt_corner_se', fgx: 44, fgz: zTile(-290), spanCells: 2, dir: 2, turretType: 'turret_rail' },
  { id: 'wt_corner_nw', fgx: -18, fgz: zTile(-364), spanCells: 2, dir: 0, turretType: 'turret_rail' },
  { id: 'wt_corner_ne', fgx: 40, fgz: zTile(-364), spanCells: 2, dir: 0, turretType: 'turret_rail' },
  // 8 Mid-Wall Watchtowers (DT-01 Kinetic Auto-Turret on 4m × 4m elevated watchtower flanking each side's center gate)
  { id: 'wt_south_w', fgx: 0, fgz: zTile(-286), spanCells: 1, dir: 2, turretType: 'turret_kinetic' },
  { id: 'wt_south_e', fgx: 24, fgz: zTile(-286), spanCells: 1, dir: 2, turretType: 'turret_kinetic' },
  { id: 'wt_north_w', fgx: 0, fgz: zTile(-364), spanCells: 1, dir: 0, turretType: 'turret_kinetic' },
  { id: 'wt_north_e', fgx: 24, fgz: zTile(-364), spanCells: 1, dir: 0, turretType: 'turret_kinetic' },
  { id: 'wt_east_n', fgx: 58, fgz: zTile(-338), spanCells: 1, dir: 1, turretType: 'turret_kinetic' },
  { id: 'wt_east_s', fgx: 58, fgz: zTile(-314), spanCells: 1, dir: 1, turretType: 'turret_kinetic' },
  { id: 'wt_west_n', fgx: -34, fgz: zTile(-338), spanCells: 1, dir: 3, turretType: 'turret_kinetic' },
  { id: 'wt_west_s', fgx: -34, fgz: zTile(-314), spanCells: 1, dir: 3, turretType: 'turret_kinetic' },
];

/**
 * Seeds all 12 elevated UESC defensive watchtowers (y = 8.0m firing platform: level 0 armored plinth,
 * level 1 enclosed 4m observation bunker with outward AR-05 windows & AR-04 armor walls, level 3 firing deck)
 * crowned with UESC-themed DT-01 Kinetic Auto-Turrets or DT-02 Heavy Rail Turrets.
 */
function seedUescPerimeterWatchtowers(state: WorldState, cb: UescCommanderCallbacks): void {
  const floorHp = getBuildingMaxHp('foundation');
  const wallHp = getBuildingMaxHp('wall');
  const winHp = getBuildingMaxHp('window_wall');

  const putStruct = (
    type: 'foundation' | 'wall' | 'window_wall',
    gx: number,
    gz: number,
    level: number,
    dir: Dir
  ): void => {
    const slot = type === 'foundation' ? 'floor' : (`edge_${dir}` as const);
    const key = structureKey(gx, gz, level, slot);
    if (state.structures[key]) return;
    const hp = type === 'foundation' ? floorHp : type === 'window_wall' ? winHp : wallHp;
    state.structures[key] = {
      id: `str_${state.nextEntityId++}`,
      type,
      gx,
      gz,
      level,
      dir,
      slot,
      teamId: 'uesc',
      hp,
      maxHp: hp,
    };
  };

  for (const wt of UESC_WATCHTOWER_SPECS) {
    const n = wt.spanCells;
    const step = STRUCTURE_SPAN_TILES;
    // 1. Base armored plinth (level 0: y = 0..2m) & elevated firing platform roof (level 3: y = 6..8m)
    for (let cx = 0; cx < n; cx++) {
      for (let cz = 0; cz < n; cz++) {
        const gx = wt.fgx + cx * step;
        const gz = wt.fgz + cz * step;
        putStruct('foundation', gx, gz, 0, 0);
        putStruct('foundation', gx, gz, 3, 0);
      }
    }

    // 2. Enclosed 4m armored observation shaft (level 1: y = 2..6m) with outward AR-05 observation windows
    for (let i = 0; i < n; i++) {
      const off = i * step;
      // North edge (dir 0)
      putStruct(wt.dir === 0 ? 'window_wall' : 'wall', wt.fgx + off, wt.fgz, 1, 0);
      // South edge (dir 2)
      putStruct(wt.dir === 2 ? 'window_wall' : 'wall', wt.fgx + off, wt.fgz + (n - 1) * step, 1, 2);
      // West edge (dir 3)
      putStruct(
        wt.dir === 3 || (n === 2 && wt.id.endsWith('w')) ? 'window_wall' : 'wall',
        wt.fgx,
        wt.fgz + off,
        1,
        3
      );
      // East edge (dir 1)
      putStruct(
        wt.dir === 1 || (n === 2 && wt.id.endsWith('e')) ? 'window_wall' : 'wall',
        wt.fgx + (n - 1) * step,
        wt.fgz + off,
        1,
        1
      );
    }

    // 3. Crown turret centered flush atop the y = 8.0m elevated firing deck (exact dir-adjusted anchor!)
    let tGx = wt.fgx;
    let tGz = wt.fgz;
    if (wt.turretType === 'turret_kinetic') {
      if (wt.dir === 1) tGx = wt.fgx + 1;
      else if (wt.dir === 2) {
        tGx = wt.fgx + 1;
        tGz = wt.fgz + 1;
      } else if (wt.dir === 3) tGz = wt.fgz + 1;
    } else {
      // DT-02 Heavy Rail Turret (3×3 tiles) seated 100% inside the 4×4 tile (8m×8m) corner deck
      if (wt.dir === 0) {
        tGx = wt.fgx + 1;
        tGz = wt.fgz;
      } else if (wt.dir === 1) {
        tGx = wt.fgx + 3;
        tGz = wt.fgz + 1;
      } else if (wt.dir === 2) {
        tGx = wt.fgx + 3;
        tGz = wt.fgz + 3;
      } else {
        tGx = wt.fgx;
        tGz = wt.fgz + 2;
      }
    }

    const occ = getBuildingOccupiedTiles(wt.turretType, tGx, tGz, wt.dir);
    const clear = occ.every((t) => !getBuildingAtTile(state.buildings, t.gx, t.gz));
    if (clear) {
      const tur = cb.createBuilding(wt.turretType, tGx, tGz, wt.dir, 'uesc');
      tur.powerStatus = 'powered';
      if (wt.turretType === 'turret_rail') {
        tur.inputs.ammo_kin_spike = 80;
      } else {
        tur.inputs.ammo_pulse = 100;
      }
      state.buildings[tileKey(tGx, tGz)] = tur;
    }
  }
}

/** Seeds the destructible UESC Sector 07 Command Core, twin Power Relays, perimeter defense turrets, production yards, and gated perimeter fence. */
export function ensureUescBaseInfrastructure(
  state: WorldState,
  cb: UescCommanderCallbacks
): void {
  if (state.warState?.uescDefeated) return;

  const hasCore = Object.values(state.buildings).some((b) => b.type === 'uesc_command_core');
  if (!hasCore) {
    const placeIfClear = (type: BuildingType, gx: number, gz: number, dir: Dir): BuildingEntity | null => {
      const tiles = getBuildingOccupiedTiles(type, gx, gz, dir);
      for (const t of tiles) {
        if (getBuildingAtTile(state.buildings, t.gx, t.gz)) return null;
      }
      const ent = cb.createBuilding(type, gx, gz, dir, 'uesc');
      state.buildings[tileKey(gx, gz)] = ent;
      return ent;
    };

    placeIfClear('uesc_command_core', UESC_COMMAND_CORE_TILE.gx, UESC_COMMAND_CORE_TILE.gz, 2);

    for (const rt of UESC_RELAY_TILES) {
      placeIfClear('uesc_power_relay', rt.gx, rt.gz, 2);
    }
  }

  // Seed the Sector 07 starter industrial production layout once (supports upgrading existing saves!)
  if (state.warState && !state.warState.uescFactorySeeded) {
    seedUescBaseProductionLayout(state, cb);
    state.warState.uescFactorySeeded = true;
  }

  // Seed the full UESC Sector 07 armored perimeter fence ring once (never respawns player-breached sections!)
  if (state.warState && !state.warState.uescPerimeterSeeded) {
    const fenceMaxHp = getBuildingMaxHp('armored_fence');
    const slots = computeUescPerimeterFenceSlots();
    for (const f of slots) {
      const slot = `edge_${f.dir}` as const;
      const key = structureKey(f.gx, f.gz, 0, slot);
      if (UESC_GATE_KEY_SET.has(key) || state.structures[key]) continue;
      state.structures[key] = {
        id: `str_${state.nextEntityId++}`,
        type: 'armored_fence',
        gx: f.gx,
        gz: f.gz,
        level: 0,
        dir: f.dir,
        slot,
        teamId: 'uesc',
        hp: fenceMaxHp,
        maxHp: fenceMaxHp,
      };
    }
    state.warState.uescPerimeterSeeded = true;
  }

  // Seed 4 cardinal UESC-only AR-07 Armored Blast Doors (North, East, South, West) once (supports upgrading existing saves!)
  if (state.warState && !state.warState.uescGatesSeeded) {
    const doorMaxHp = getBuildingMaxHp('blast_door');
    for (const g of UESC_PERIMETER_GATE_SLOTS) {
      const slot = `edge_${g.dir}` as const;
      const key = structureKey(g.gx, g.gz, 0, slot);
      const existing = state.structures[key];
      // Replace an intact UESC perimeter fence at the gate slot (or fill if empty), never overriding player structures
      if (existing && (existing.teamId ?? 'player') !== 'uesc') continue;
      state.structures[key] = {
        id: `str_${state.nextEntityId++}`,
        type: 'blast_door',
        gx: g.gx,
        gz: g.gz,
        level: 0,
        dir: g.dir,
        slot,
        teamId: 'uesc',
        hp: doorMaxHp,
        maxHp: doorMaxHp,
        doorOpen: false,
      };
    }
    state.warState.uescGatesSeeded = true;
  }

  // Seed 12 fortified UESC defensive watchtowers (4 corner DT-02 bastions + 8 mid-wall DT-01 towers) once
  if (state.warState && !state.warState.uescWatchtowersSeeded) {
    seedUescPerimeterWatchtowers(state, cb);
    state.warState.uescWatchtowersSeeded = true;
  }

  // Mount 3 UESC CIWS-01 turrets flush atop the 3 Pinwheel wings (y = 30.5m) & remove legacy random ground plaza turrets once
  if (state.warState && !state.warState.uescRoofCiwsSeeded) {
    const removedKeys = new Set<string>();
    for (const lt of LEGACY_REMOVED_PLAZA_TURRET_TILES) {
      const k = tileKey(lt.gx, lt.gz);
      const existing = state.buildings[k];
      if (
        existing &&
        (existing.teamId ?? 'player') === 'uesc' &&
        (existing.type === 'turret_kinetic' || existing.type === 'turret_rail' || existing.type === 'point_defense')
      ) {
        delete state.buildings[k];
        removedKeys.add(k);
      }
    }
    if (removedKeys.size > 0 && Array.isArray(state.powerLines)) {
      state.powerLines = state.powerLines.filter(
        (line) => !removedKeys.has(line.fromKey) && !removedKeys.has(line.toKey)
      );
    }

    for (const ct of UESC_PINWHEEL_ROOF_CIWS_TILES) {
      const occ = getBuildingOccupiedTiles('point_defense', ct.gx, ct.gz, ct.dir);
      const clear = occ.every((t) => !getBuildingAtTile(state.buildings, t.gx, t.gz));
      if (!clear) continue;
      const ciws = cb.createBuilding('point_defense', ct.gx, ct.gz, ct.dir, 'uesc');
      ciws.baseYOverride = PINWHEEL_ARM_TOP_Y;
      ciws.powerStatus = 'powered';
      ciws.inputs.ammo_smart = 120;
      state.buildings[tileKey(ct.gx, ct.gz)] = ciws;
    }

    state.warState.uescRoofCiwsSeeded = true;
  }
}

/** Computes UESC economic efficiency multiplier based on surviving Sector 07 Power Relays (0.4 .. 1.0). */
export function getUescRelayEfficiency(state: WorldState): { activeRelays: number; maxRelays: number; mult: number } {
  let active = 0;
  for (const b of Object.values(state.buildings)) {
    if (b.type === 'uesc_power_relay' && (b.teamId ?? 'uesc') === 'uesc') {
      active++;
    }
  }
  const maxRelays = UESC_RELAY_TILES.length;
  // Destroying relays cripples UESC cadence (2/2 = 1.0x, 1/2 = 0.68x, 0/2 = 0.4x)
  const mult = active >= maxRelays ? 1.0 : active === 1 ? 0.68 : 0.4;
  return { activeRelays: active, maxRelays, mult };
}

export interface UescProductionMetrics {
  /** Total live UESC extractors (Sector 07 starter mines + frontier EX-07 rigs) */
  activeExtractors: number;
  /** Live UESC extractors inside Sector 07 base yards */
  homeExtractors: number;
  /** Live UESC expansion extractors claimed across the wider map */
  frontierExtractors: number;
  /** Live total resource extraction rate (units/min) across all active powered UESC extractors */
  extractionPerMin: number;
  /** Per-category live extraction rates (units/min) */
  byResource: {
    ferrite: number;
    cuprite: number;
    carbonite: number;
    regolith: number;
    coolant: number;
    exotic: number;
  };
  /** Live powered UESC UF-01 Unit Fabricator Bays */
  fabricatorCount: number;
  /** Live powered UESC processing machines (smelters, constructors, assemblers, etc.) */
  processingCount: number;
  /** Resource diversity synergy multiplier (0.25 .. 1.25) — starving Ferrite/Cuprite cripples output! */
  diversityMult: number;
  /** Fabricator bay capacity multiplier (0.3 .. 1.0) */
  fabricatorMult: number;
  /** Combined raid & unit production cadence multiplier driven by live extraction + fabricators + relays */
  cadenceMult: number;
  /** Real stockpile income per second generated strictly from active extracted resources */
  incomePerSec: number;
}

const PURITY_RATE_MULT: Record<ResourceNode['purity'], number> = {
  impure: 0.5,
  normal: 1.0,
  pure: 2.0,
};

const PROCESSING_TYPES = new Set<BuildingType>([
  'smelter',
  'foundry',
  'constructor',
  'assembler',
  'manufacturer',
  'refinery',
]);

/**
 * Computes real-time UESC industrial extraction & war-production metrics strictly from live
 * UESC-owned extractors, processors, Unit Fabricator Bays, and Power Relays.
 * Destroying UESC mines, power lines, relays, or fabricators directly throttles their war machine!
 */
export function computeUescProductionMetrics(state: WorldState): UescProductionMetrics {
  const relay = getUescRelayEfficiency(state);
  const byResource = {
    ferrite: 0,
    cuprite: 0,
    carbonite: 0,
    regolith: 0,
    coolant: 0,
    exotic: 0,
  };
  let activeExtractors = 0;
  let homeExtractors = 0;
  let frontierExtractors = 0;
  let extractionPerMin = 0;
  let fabricatorCount = 0;
  let processingCount = 0;

  for (const b of Object.values(state.buildings)) {
    if ((b.teamId ?? 'player') !== 'uesc') continue;

    if (b.type === 'unit_fabricator') {
      if (b.powerStatus === 'powered') fabricatorCount++;
      continue;
    }
    if (PROCESSING_TYPES.has(b.type)) {
      if (b.powerStatus === 'powered') processingCount++;
      continue;
    }

    const isExtractor =
      b.type === 'uesc_node_extractor' ||
      isMinerType(b.type) ||
      b.type === 'fluid_extractor' ||
      b.type === 'well_pressurizer';
    if (!isExtractor) continue;

    const node = state.nodes[tileKey(b.gx, b.gz)];
    if (!node) continue;

    // Self-contained frontier EX-07 rigs always run; Sector 07 base miners/extractors require live grid power!
    const isPowered = b.type === 'uesc_node_extractor' || b.powerStatus === 'powered';
    const dUesc = Math.hypot(b.gx * TILE_SIZE - UESC_BASE_CENTER_X, b.gz * TILE_SIZE - UESC_BASE_CENTER_Z);
    activeExtractors++;
    if (dUesc <= 115) homeExtractors++;
    else frontierExtractors++;

    if (!isPowered) continue;

    const baseRate =
      b.type === 'miner_mk3'
        ? 240
        : b.type === 'miner_mk2' || b.type === 'well_pressurizer'
          ? 120
          : 60;
    const rate = baseRate * (PURITY_RATE_MULT[node.purity] ?? 1.0);
    extractionPerMin += rate;

    if (node.resource === 'ore_ferrite') byResource.ferrite += rate;
    else if (node.resource === 'ore_cuprite') byResource.cuprite += rate;
    else if (node.resource === 'ore_carbonite') byResource.carbonite += rate;
    else if (node.resource === 'ore_regolith') byResource.regolith += rate;
    else if (node.resource === 'fld_coolant') byResource.coolant += rate;
    else byResource.exotic += rate;
  }

  let diversityMult = 0;
  if (extractionPerMin > 0) {
    let score = 0;
    if (byResource.ferrite > 0) score += 0.3;
    if (byResource.cuprite > 0) score += 0.3;
    if (byResource.carbonite > 0) score += 0.2;
    if (byResource.regolith > 0) score += 0.1;
    if (byResource.coolant > 0) score += 0.1;
    if (byResource.exotic > 0) score += 0.25;
    diversityMult = Math.max(0.25, score);
  }

  const fabricatorMult = fabricatorCount >= 2 ? 1.0 : fabricatorCount === 1 ? 0.68 : 0.32;
  const procBonus = 1 + Math.min(0.35, processingCount * 0.06);
  const incomePerSec = (extractionPerMin / 60) * 0.16 * diversityMult * procBonus * relay.mult;

  // Cadence multiplier scales smoothly with extraction volume (300/min starter baseline ≈ 1.0x)
  const extractScale = Math.min(1.65, extractionPerMin / 300);
  const cadenceMult =
    extractionPerMin <= 0 ? 0.15 : Math.max(0.22, extractScale * fabricatorMult * relay.mult);

  return {
    activeExtractors,
    homeExtractors,
    frontierExtractors,
    extractionPerMin: Math.round(extractionPerMin),
    byResource,
    fabricatorCount,
    processingCount,
    diversityMult,
    fabricatorMult,
    cadenceMult,
    incomePerSec,
  };
}

/** Counts live UESC extractors (base + frontier), relays, and checks if Sector 07 Core is still standing. */
export function countUescAssets(state: WorldState): {
  hasCore: boolean;
  claimedNodes: number;
  frontierNodes: number;
  relayCount: number;
  fabricatorCount: number;
  extractionPerMin: number;
} {
  let hasCore = false;
  let relayCount = 0;
  for (const b of Object.values(state.buildings)) {
    if ((b.teamId ?? 'player') !== 'uesc') continue;
    if (b.type === 'uesc_command_core') hasCore = true;
    else if (b.type === 'uesc_power_relay') relayCount++;
  }
  const metrics = computeUescProductionMetrics(state);
  return {
    hasCore,
    claimedNodes: metrics.activeExtractors,
    frontierNodes: metrics.frontierExtractors,
    relayCount,
    fabricatorCount: metrics.fabricatorCount,
    extractionPerMin: metrics.extractionPerMin,
  };
}

/**
 * Selects the next resource node eligible for slow UESC capture:
 * - Tier 0–1: ONLY basic nodes (`ferrite/cuprite/regolith/carbonite`) close around Sector 07 (`<= 210m`).
 * - Tier 2: Basic + Coolant/Quartz up to `320m` from Sector 07.
 * - Tier 3–4: Unlocks high-value & farther-out nodes (Oil, Cetinite, Isotope, Aurelite, N2, Anomaly) up to `540m`.
 * - Never claims nodes inside the player's starter valley (`dSpawn < 105m`) or nodes already occupied!
 */
export function pickNextUescExpansionNode(state: WorldState, tier: 0 | 1 | 2 | 3 | 4): ResourceNode | null {
  const maxDistFromUesc = tier <= 1 ? 210 : tier === 2 ? 320 : tier === 3 ? 440 : 540;
  const minDistFromSpawn = tier >= 4 ? 95 : 120;

  let best: ResourceNode | null = null;
  let bestScore = Infinity;

  for (const node of Object.values(state.nodes)) {
    // Skip nodes already claimed by a player miner or existing UESC extractor
    if (getBuildingAtTile(state.buildings, node.gx, node.gz)) continue;

    const wx = node.gx * TILE_SIZE;
    const wz = node.gz * TILE_SIZE;
    const dUesc = Math.hypot(wx - UESC_BASE_CENTER_X, wz - UESC_BASE_CENTER_Z);
    const dSpawn = Math.hypot(wx, wz);

    if (dUesc > maxDistFromUesc) continue;
    if (dSpawn < minDistFromSpawn) continue;

    // Resource value gating: early/mid UESC stays strictly on basic nodes around Sector 07!
    if (tier <= 1 && !EARLY_BASIC_RESOURCES.has(node.resource)) continue;
    if (tier === 2 && !MID_TIER_RESOURCES.has(node.resource)) continue;

    // Prefer closest nodes to Sector 07; in late tiers add slight preference for high-value deposits
    const isHighValue = !EARLY_BASIC_RESOURCES.has(node.resource);
    const score = dUesc - (tier >= 3 && isHighValue ? 55 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = node;
    }
  }

  return best;
}

/** Expands UESC onto one eligible resource node with a physical Extractor, local defense turret, and small patrol. */
export function executeUescNodeExpansion(
  state: WorldState,
  cb: UescCommanderCallbacks,
  forceIgnoreStockpile = false
): { expanded: boolean; node?: ResourceNode } {
  const war = state.warState;
  if (!war || war.uescDefeated) return { expanded: false };

  const assets = countUescAssets(state);
  if (!assets.hasCore) {
    war.uescDefeated = true;
    return { expanded: false };
  }

  // Slow cap on frontier expansion nodes (beyond Sector 07's 5 starter yards) so AI expands gradually across the map
  const maxFrontierForTier = [2, 4, 6, 8, 12][war.escalationTier] ?? 3;
  if (!forceIgnoreStockpile && assets.frontierNodes >= maxFrontierForTier) {
    return { expanded: false };
  }

  const expansionCost = 65 + assets.frontierNodes * 35;
  if (!forceIgnoreStockpile && war.uescStockpile < expansionCost) {
    return { expanded: false };
  }

  const targetNode = pickNextUescExpansionNode(state, war.escalationTier);
  if (!targetNode) return { expanded: false };

  if (!forceIgnoreStockpile) {
    war.uescStockpile = Math.max(0, war.uescStockpile - expansionCost);
  }

  // 1. Place physical UESC Forward Extractor dead-center on the resource node (blocks player mining until destroyed!)
  const rig = cb.createBuilding('uesc_node_extractor', targetNode.gx, targetNode.gz, 2, 'uesc');
  state.buildings[tileKey(targetNode.gx, targetNode.gz)] = rig;

  // 2. Place 1 local UESC defense turret 3 tiles south if unobstructed
  const turGx = targetNode.gx;
  const turGz = targetNode.gz + 3;
  const turTiles = getBuildingOccupiedTiles('turret_kinetic', turGx, turGz, 2);
  const turClear = turTiles.every((t) => !getBuildingAtTile(state.buildings, t.gx, t.gz));
  if (turClear) {
    const tur = cb.createBuilding('turret_kinetic', turGx, turGz, 2, 'uesc');
    tur.powerStatus = 'powered';
    tur.inputs.ammo_pulse = 80;
    state.buildings[tileKey(turGx, turGz)] = tur;
  }

  // 3. Deploy small defensive garrison (1 Heavy Shield Trooper + 1 Base Trooper patrolling the claimed node)
  const wx = targetNode.gx * TILE_SIZE;
  const wz = targetNode.gz * TILE_SIZE;
  cb.spawnUnit({
    kind: 'heavy_trooper',
    teamId: 'uesc',
    x: wx - 4.5,
    z: wz + 5.0,
    patrolRadius: 7.5,
    guardLabel: `UESC Outpost (${targetNode.resource.replace(/^(ore_|fld_|gas_)/, '').toUpperCase()})`,
    isRaider: false,
  });
  cb.spawnUnit({
    kind: 'trooper',
    teamId: 'uesc',
    x: wx + 4.5,
    z: wz + 5.0,
    patrolRadius: 8.0,
    guardLabel: `UESC Outpost Patrol`,
    isRaider: false,
  });

  war.uescClaimedNodes = assets.claimedNodes + 1;
  war.lastAlertMessage = `⚠ UESC CLAIMED ${targetNode.resource.replace(/^(ore_|fld_|gas_)/, '').toUpperCase()} NODE (${Math.round(wx)}, ${Math.round(wz)})`;
  war.lastAlertTick = state.tick;
  return { expanded: true, node: targetNode };
}

/** Dispatches one periodic UESC raiding squad targeting the player's buildings (never retaliatory). */
export function executeUescPeriodicRaid(
  state: WorldState,
  cb: UescCommanderCallbacks
): { launched: boolean; squadSize: number } {
  const war = state.warState;
  if (!war || war.uescDefeated) return { launched: false, squadSize: 0 };

  const assets = countUescAssets(state);
  if (!assets.hasCore) {
    war.uescDefeated = true;
    return { launched: false, squadSize: 0 };
  }

  // Find a player building to raid (raiders target player buildings!)
  const playerBuildings = Object.values(state.buildings).filter((b) => (b.teamId ?? 'player') === 'player');
  if (playerBuildings.length === 0) {
    return { launched: false, squadSize: 0 };
  }

  // Pick northernmost / closest player building as the initial raid rally target
  let targetX = 0;
  let targetZ = 0;
  let bestNorthZ = Infinity;
  for (const b of playerBuildings) {
    const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    if (c.cz < bestNorthZ) {
      bestNorthZ = c.cz;
      targetX = c.cx;
      targetZ = c.cz;
    }
  }

  const metrics = computeUescProductionMetrics(state);
  const tier = war.escalationTier;
  const raidCost = 35 + tier * 20;

  // Economic warfare check: if player starved UESC of extracted resources & depleted their stockpile, raids stall!
  if (war.uescStockpile < 25 && metrics.extractionPerMin < 30) {
    war.uescResourceStarved = true;
    war.lastAlertMessage = '✓ UESC RAID STALLED — SECTOR 07 RESOURCE-STARVED';
    war.lastAlertTick = state.tick;
    return { launched: false, squadSize: 0 };
  }
  war.uescResourceStarved = false;
  war.uescStockpile = Math.max(0, war.uescStockpile - Math.min(war.uescStockpile, raidCost));

  // Spawn raid squad from a staging edge just outside the south perimeter gate (~85m north of target)
  const spawnBaseX = targetX;
  const spawnBaseZ = Math.max(UESC_BASE_CENTER_Z + 98, targetZ - 85);

  // Squad composition & size scale directly with live extracted resources, exotic deposits, and surviving UF-01 bays!
  const isCrippled = metrics.extractionPerMin < 150 || metrics.fabricatorCount === 0;
  const hasStrongSupply = metrics.extractionPerMin >= 420 && metrics.fabricatorCount >= 1;
  const hasExoticSupply = metrics.byResource.exotic > 0 && metrics.extractionPerMin >= 540;

  const baseTrooperCount = isCrippled ? 1 : 2;
  const heavyTrooperCount = isCrippled
    ? metrics.extractionPerMin >= 90 ? 1 : 0
    : Math.min(3, (tier >= 1 ? 1 : 0) + (tier >= 2 && hasStrongSupply ? 1 : 0) + (tier >= 3 && hasStrongSupply ? 1 : 0));
  const walkerCount = !isCrippled && tier >= 2 && hasStrongSupply ? 1 : 0;
  const apexCount = !isCrippled && tier >= 4 && hasExoticSupply && metrics.fabricatorCount >= 2 ? 1 : 0;
  const total = baseTrooperCount + heavyTrooperCount + walkerCount + apexCount;

  for (let i = 0; i < heavyTrooperCount; i++) {
    const ox = (i - (heavyTrooperCount - 1) * 0.5) * 4.4;
    cb.spawnUnit({
      kind: 'heavy_trooper',
      teamId: 'uesc',
      x: spawnBaseX + ox,
      z: spawnBaseZ,
      orderX: targetX + ox * 0.6,
      orderZ: targetZ,
      isRaider: true,
      guardLabel: `UESC Raid Wave #${war.raidsLaunched + 1}`,
    });
  }
  for (let i = 0; i < baseTrooperCount; i++) {
    const ox = (i - (baseTrooperCount - 1) * 0.5) * 4.8;
    cb.spawnUnit({
      kind: 'trooper',
      teamId: 'uesc',
      x: spawnBaseX + ox,
      z: spawnBaseZ + 4.0,
      orderX: targetX + ox * 0.6,
      orderZ: targetZ,
      isRaider: true,
      guardLabel: `UESC Raid Wave #${war.raidsLaunched + 1}`,
    });
  }
  for (let i = 0; i < walkerCount; i++) {
    cb.spawnUnit({
      kind: 'siege_walker',
      teamId: 'uesc',
      x: spawnBaseX + (i === 0 ? -5.5 : 5.5),
      z: spawnBaseZ - 3.5,
      orderX: targetX,
      orderZ: targetZ,
      isRaider: true,
      guardLabel: `UESC Raid Wave #${war.raidsLaunched + 1}`,
    });
  }
  for (let i = 0; i < apexCount; i++) {
    cb.spawnUnit({
      kind: 'apex_mech',
      teamId: 'uesc',
      x: spawnBaseX,
      z: spawnBaseZ - 6.5,
      orderX: targetX,
      orderZ: targetZ,
      isRaider: true,
      guardLabel: `UESC Raid Wave #${war.raidsLaunched + 1}`,
    });
  }

  war.raidsLaunched += 1;
  war.lastAlertMessage = `⚠ UESC RAID WAVE #${war.raidsLaunched} (${total} UNITS • ${metrics.extractionPerMin}/m OUTPUT) APPROACHING PLAYER BASE`;
  war.lastAlertTick = state.tick;
  return { launched: true, squadSize: total };
}

/**
 * Advances the headless UESC Commander AI by `dt` seconds.
 * - Maintains UESC turret self-power (degraded if Sector 07 Power Relays are destroyed)
 * - Tracks grace period, slow tiered escalation, passive extractor income, slow expansion & periodic raids
 * - Detects Command Core destruction -> UESC defeated!
 */
export function tickUescCommander(
  state: WorldState,
  dt: number,
  cb: UescCommanderCallbacks
): void {
  const war = state.warState;
  if (!war) return;

  // UESC-only perimeter blast-door proximity sensor (runs regardless of aggression toggle so UESC patrols pass freely!)
  tickUescBlastDoors(state);

  war.elapsedSec += dt;

  const assets = countUescAssets(state);
  const metrics = computeUescProductionMetrics(state);
  war.uescClaimedNodes = assets.claimedNodes;
  war.uescExtractionPerMin = metrics.extractionPerMin;
  war.uescFabricators = metrics.fabricatorCount;
  war.uescResourceStarved = metrics.extractionPerMin < 30 && war.uescStockpile < 25;

  if (!assets.hasCore) {
    if (!war.uescDefeated) {
      war.uescDefeated = true;
      war.nextRaidInSec = 0;
      war.nextExpansionInSec = 0;
      war.lastAlertMessage = '★ UESC SECTOR 07 COMMAND CORE DESTROYED — UESC WAR MACHINE NEUTRALIZED! ★';
      war.lastAlertTick = state.tick;
    }
    return;
  }

  // Animate powered UESC UF-01 Unit Fabricator holographic printing bays proportionally to live resource extraction!
  const relay = getUescRelayEfficiency(state);
  const fabAnimRate = metrics.extractionPerMin > 0 ? Math.max(0.2, metrics.cadenceMult) : 0;
  for (const b of Object.values(state.buildings)) {
    if ((b.teamId ?? 'player') !== 'uesc') continue;
    if (b.type === 'unit_fabricator' && b.powerStatus === 'powered' && fabAnimRate > 0) {
      const cycle = b.unitBlueprintId === 'heavy_trooper' ? 26 : 16;
      b.craftProgress = (b.craftProgress + dt * fabAnimRate) % cycle;
    }
  }

  // Keep UESC turrets powered while Sector 07 Core stands (and restock slowly from live UESC extraction!)
  if (state.tick % 40 === 0) {
    for (const b of Object.values(state.buildings)) {
      if ((b.teamId ?? 'player') !== 'uesc') continue;
      if (b.type === 'turret_kinetic') {
        b.powerStatus = relay.activeRelays > 0 ? 'powered' : 'powered';
        // Trickle restock if relays & extraction are active
        if (relay.activeRelays > 0 && metrics.extractionPerMin > 0 && (b.inputs.ammo_pulse ?? 0) < 40) {
          b.inputs.ammo_pulse = (b.inputs.ammo_pulse ?? 0) + 1;
        }
      } else if (b.type === 'turret_rail') {
        b.powerStatus = relay.activeRelays > 0 ? 'powered' : 'unpowered';
        if (relay.activeRelays > 0 && metrics.extractionPerMin > 0 && (b.inputs.ammo_kin_spike ?? 0) < 35) {
          b.inputs.ammo_kin_spike = (b.inputs.ammo_kin_spike ?? 0) + 1;
        }
      } else if (b.type === 'point_defense') {
        b.powerStatus = relay.activeRelays > 0 ? 'powered' : 'unpowered';
        if (relay.activeRelays > 0 && metrics.extractionPerMin > 0 && (b.inputs.ammo_smart ?? 0) < 60) {
          b.inputs.ammo_smart = (b.inputs.ammo_smart ?? 0) + 1;
        }
      }
    }
  }

  // Dev Sandbox Director: pause periodic UESC raids & expansion while enemy aggression is toggled OFF (default in Sandbox)
  if (state.gameMode === 'sandbox' && state.devEnemyAggression !== true) {
    return;
  }

  // Escalation tier progresses very gradually with match time & UESC economy (never from player defense!),
  // AND in Survival mode is capped by the player's current Orbital DCON Phase (Riftbreaker × Satisfactory
  // progression ceiling: players keep breathing room to build before launching the next macro Phase!).
  // Tier 0: 0–15m (Grace) | Tier 1: 15–30m | Tier 2: 30–50m | Tier 3: 50–75m | Tier 4: 75m+
  const mins = war.elapsedSec / 60;
  const timeTier: 0 | 1 | 2 | 3 | 4 =
    mins < war.gracePeriodSec / 60
      ? 0
      : mins < 30
        ? 1
        : mins < 50
          ? 2
          : mins < 75
            ? 3
            : 4;
  const phaseCeiling: 1 | 2 | 3 | 4 = state.progression.sandboxUnlockAll
    ? 4
    : (Math.max(1, Math.min(4, state.progression.orbitalPhase ?? 1)) as 1 | 2 | 3 | 4);
  war.escalationTier = Math.min(timeTier, phaseCeiling) as 0 | 1 | 2 | 3 | 4;

  // Real economic income strictly driven by live extracted resources, resource diversity, processing & power relays!
  war.uescStockpile = Math.min(2000, war.uescStockpile + metrics.incomePerSec * dt);

  // Slow UESC resource node expansion timer (throttled when extraction or power relays are crippled)
  war.nextExpansionInSec = Math.max(0, war.nextExpansionInSec - dt * Math.max(0.2, metrics.cadenceMult));
  if (war.nextExpansionInSec <= 0) {
    executeUescNodeExpansion(state, cb, false);
    // Reset to slow 6-minute base interval (even slower if relays or mines are destroyed)
    war.nextExpansionInSec = UESC_BASE_EXPANSION_INTERVAL_SEC;
  }

  // Opening Grace Period check — ZERO attacks before gracePeriodSec elapses!
  if (war.elapsedSec < war.gracePeriodSec) {
    war.nextRaidInSec = Math.max(0, war.gracePeriodSec - war.elapsedSec);
    return;
  }

  // Periodic raid timer — directly driven by UESC's live extracted resources & surviving UF-01 Unit Fabricators!
  war.nextRaidInSec = Math.max(0, war.nextRaidInSec - dt * metrics.cadenceMult);
  if (war.nextRaidInSec <= 0) {
    executeUescPeriodicRaid(state, cb);
    war.nextRaidInSec = UESC_BASE_RAID_INTERVAL_SEC;
  }
}

/** Ensures a loaded Save State's UESC buildings have valid HP/teamId and WarState exists. */
export function normalizeWarState(state: WorldState, mode: GameMode): void {
  if (!state.warState) {
    state.warState = createInitialWarState(mode);
  }
  for (const b of Object.values(state.buildings)) {
    if (
      b.type === 'uesc_command_core' ||
      b.type === 'uesc_power_relay' ||
      b.type === 'uesc_node_extractor'
    ) {
      b.teamId = 'uesc';
      const maxHp = getBuildingMaxHp(b.type);
      if (typeof b.maxHp !== 'number' || b.maxHp <= 0) b.maxHp = maxHp;
      if (typeof b.hp !== 'number') b.hp = b.maxHp;
    }
  }
}
