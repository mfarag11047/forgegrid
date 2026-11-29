import { getBuildingMaxHp } from './combatUnits';
import { getBuildingAtTile, getBuildingCenterWorld, getBuildingOccupiedTiles } from './recipes';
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
import { isPointInUescConcrete, UESC_BASE_CENTER_X, UESC_BASE_CENTER_Z } from './worldGen';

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

export const UESC_COMMAND_CORE_TILE = { gx: 11, gz: -304 } as const; // World ~(22, -608) on open south plaza of Pinwheel Base
export const UESC_RELAY_TILES = [
  { gx: -5, gz: -308 },  // Open SW plaza (-10, -616)
  { gx: 34, gz: -328 },  // Open East plaza (68, -656)
] as const;
export const UESC_BASE_TURRET_TILES = [
  { gx: 5, gz: -297 },
  { gx: 19, gz: -297 },
] as const;
export const UESC_BASE_CIWS_TILES = [{ gx: 11, gz: -295 }] as const;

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
  { gx: 12, gz: -366, dir: 0, label: 'North Gate' }, // World ~(25, -731)
  { gx: 60, gz: -326, dir: 1, label: 'East Gate' },  // World ~(121, -651)
  { gx: 12, gz: -284, dir: 2, label: 'South Gate' }, // World ~(25, -567)
  { gx: -36, gz: -326, dir: 3, label: 'West Gate' }, // World ~(-71, -651)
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
  const minGz = -372;
  const maxGz = -278;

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

/** Seeds the destructible UESC Sector 07 Command Core, twin Power Relays, perimeter defense turrets, and full armored perimeter fence. */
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

    for (const tt of UESC_BASE_TURRET_TILES) {
      const tur = placeIfClear('turret_kinetic', tt.gx, tt.gz, 2);
      if (tur) {
        tur.powerStatus = 'powered';
        tur.inputs.ammo_pulse = 100;
      }
    }

    // Phase 6: Point-Defense CIWS-01 protecting Sector 07 Command Core against solo missile/shell strikes!
    for (const ct of UESC_BASE_CIWS_TILES) {
      const ciws = placeIfClear('point_defense', ct.gx, ct.gz, 2);
      if (ciws) {
        ciws.powerStatus = 'powered';
        ciws.inputs.ammo_smart = 120;
      }
    }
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

/** Counts live UESC Forward Node Extractors and checks if Sector 07 Core is still standing. */
export function countUescAssets(state: WorldState): { hasCore: boolean; claimedNodes: number; relayCount: number } {
  let hasCore = false;
  let claimedNodes = 0;
  let relayCount = 0;
  for (const b of Object.values(state.buildings)) {
    if ((b.teamId ?? 'player') !== 'uesc') continue;
    if (b.type === 'uesc_command_core') hasCore = true;
    else if (b.type === 'uesc_node_extractor') claimedNodes++;
    else if (b.type === 'uesc_power_relay') relayCount++;
  }
  return { hasCore, claimedNodes, relayCount };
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

  // Slow cap on total UESC claimed nodes so the AI expands gradually across the match
  const maxNodesForTier = [2, 3, 5, 7, 10][war.escalationTier] ?? 3;
  if (!forceIgnoreStockpile && assets.claimedNodes >= maxNodesForTier) {
    return { expanded: false };
  }

  const expansionCost = 65 + assets.claimedNodes * 35;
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

  // 3. Deploy small defensive garrison (1 Trooper + 1 Spider Bot patrolling the claimed node)
  const wx = targetNode.gx * TILE_SIZE;
  const wz = targetNode.gz * TILE_SIZE;
  cb.spawnUnit({
    kind: 'trooper',
    teamId: 'uesc',
    x: wx - 4.5,
    z: wz + 5.0,
    patrolRadius: 7.5,
    guardLabel: `UESC Outpost (${targetNode.resource.replace(/^(ore_|fld_|gas_)/, '').toUpperCase()})`,
    isRaider: false,
  });
  cb.spawnUnit({
    kind: 'spider_bot',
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

  // Spawn raid squad from a staging edge just outside the south perimeter fence (~85m north of target)
  const spawnBaseX = targetX;
  const spawnBaseZ = Math.max(UESC_BASE_CENTER_Z + 98, targetZ - 85);

  const tier = war.escalationTier;
  const trooperCount = tier <= 1 ? 0 : tier === 2 ? 1 : tier === 3 ? 2 : 3;
  const spiderCount = tier <= 1 ? 2 : 2;
  const total = trooperCount + spiderCount;

  for (let i = 0; i < trooperCount; i++) {
    const ox = (i - (trooperCount - 1) * 0.5) * 4.2;
    cb.spawnUnit({
      kind: 'trooper',
      teamId: 'uesc',
      x: spawnBaseX + ox,
      z: spawnBaseZ,
      orderX: targetX + ox * 0.6,
      orderZ: targetZ,
      isRaider: true,
      guardLabel: `UESC Raid Wave #${war.raidsLaunched + 1}`,
    });
  }
  for (let i = 0; i < spiderCount; i++) {
    const ox = (i - (spiderCount - 1) * 0.5) * 4.8;
    cb.spawnUnit({
      kind: 'spider_bot',
      teamId: 'uesc',
      x: spawnBaseX + ox,
      z: spawnBaseZ + 4.0,
      orderX: targetX + ox * 0.6,
      orderZ: targetZ,
      isRaider: true,
      guardLabel: `UESC Raid Wave #${war.raidsLaunched + 1}`,
    });
  }

  war.raidsLaunched += 1;
  war.lastAlertMessage = `⚠ UESC RAID WAVE #${war.raidsLaunched} (${total} UNITS) APPROACHING PLAYER BASE`;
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
  war.uescClaimedNodes = assets.claimedNodes;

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

  // Keep UESC turrets powered while Sector 07 Core stands (and restock slowly from Sector 07 economy)
  const relay = getUescRelayEfficiency(state);
  if (state.tick % 40 === 0) {
    for (const b of Object.values(state.buildings)) {
      if ((b.teamId ?? 'player') !== 'uesc') continue;
      if (b.type === 'turret_kinetic' || b.type === 'turret_rail') {
        b.powerStatus = relay.activeRelays > 0 ? 'powered' : 'powered';
        // Trickle restock if relays are intact
        if (relay.activeRelays > 0 && (b.inputs.ammo_pulse ?? 0) < 40) {
          b.inputs.ammo_pulse = (b.inputs.ammo_pulse ?? 0) + 1;
        }
      } else if (b.type === 'point_defense') {
        b.powerStatus = relay.activeRelays > 0 ? 'powered' : 'unpowered';
        if (relay.activeRelays > 0 && (b.inputs.ammo_smart ?? 0) < 60) {
          b.inputs.ammo_smart = (b.inputs.ammo_smart ?? 0) + 1;
        }
      }
    }
  }

  // Dev Sandbox Director: pause periodic UESC raids & expansion while enemy aggression is toggled OFF
  if (state.gameMode === 'sandbox' && state.devEnemyAggression === false) {
    return;
  }

  // Escalation tier progresses very gradually with match time & UESC economy (never from player defense!)
  // Tier 0: 0–15m (Grace) | Tier 1: 15–30m | Tier 2: 30–50m | Tier 3: 50–75m | Tier 4: 75m+
  const mins = war.elapsedSec / 60;
  const nextTier: 0 | 1 | 2 | 3 | 4 =
    mins < war.gracePeriodSec / 60
      ? 0
      : mins < 30
        ? 1
        : mins < 50
          ? 2
          : mins < 75
            ? 3
            : 4;
  war.escalationTier = nextTier;

  // Real economic income from Sector 07 Core + active UESC Forward Node Extractors (scaled by surviving relays!)
  const incomePerSec = (0.32 + assets.claimedNodes * 0.22) * relay.mult;
  war.uescStockpile = Math.min(2000, war.uescStockpile + incomePerSec * dt);

  // Slow UESC resource node expansion timer
  war.nextExpansionInSec = Math.max(0, war.nextExpansionInSec - dt * relay.mult);
  if (war.nextExpansionInSec <= 0) {
    executeUescNodeExpansion(state, cb, false);
    // Reset to slow 6-minute base interval (even slower if relays are destroyed)
    war.nextExpansionInSec = UESC_BASE_EXPANSION_INTERVAL_SEC;
  }

  // Opening Grace Period check — ZERO attacks before gracePeriodSec elapses!
  if (war.elapsedSec < war.gracePeriodSec) {
    war.nextRaidInSec = Math.max(0, war.gracePeriodSec - war.elapsedSec);
    return;
  }

  // Periodic raid timer (slowed if player destroys UESC Power Relays; no extra retaliation waves!)
  war.nextRaidInSec = Math.max(0, war.nextRaidInSec - dt * relay.mult);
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
