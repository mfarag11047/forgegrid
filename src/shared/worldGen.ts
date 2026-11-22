import { EnemyEntity, EnemyKind, FloraEntity, ResourceNode, TILE_SIZE } from './types';

export const CHUNK_SIZE = 32; // 32m x 32m spatial streaming chunks
export const WORLD_PLAYABLE_RADIUS = 324; // Doubled playable boundary (~648m diameter) inside outer mountain ring
export const ENEMY_SPAWN_SAFE_RADIUS = 76; // Peaceful starter valley radius (zero hostile spawns inside 76m!)

export type BiomeId = 'starter_meadow' | 'basalt_ridge' | 'marsh_lagoon' | 'amber_canyon' | 'cryo_timber';

export interface BiomeWeights {
  starter_meadow: number;
  basalt_ridge: number;
  marsh_lagoon: number;
  amber_canyon: number;
  cryo_timber: number;
}

export interface MarshPoolDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export interface OutpostDef {
  id: string;
  code: string;
  subcode: string;
  x: number;
  z: number;
  rotY: number;
  accent: 'crimson' | 'acidLime' | 'bioTeal';
  style: 'relay' | 'hydro' | 'depot' | 'camp' | 'overlook';
}

export type WorldStructureKind =
  | 'viaduct_pylon'
  | 'comms_array'
  | 'silo_cluster'
  | 'crash_hull'
  | 'solar_ruin'
  | 'monolith_gate';

export interface WorldStructureDef {
  id: string;
  kind: WorldStructureKind;
  code: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  accent: 'crimson' | 'acidLime' | 'bioTeal' | 'magenta';
}

export type NaturalLandmarkKind = 'rock_arch' | 'basalt_columns' | 'crystal_spire' | 'mesa_butte';

export interface NaturalLandmarkDef {
  id: string;
  kind: NaturalLandmarkKind;
  x: number;
  z: number;
  rotY: number;
  scale: number;
}

/**
 * 12 Enterable Marathon corporate frontier POI buildings spread across the doubled 648m Tau Ceti IV map.
 */
export const MARATHON_OUTPOSTS: OutpostDef[] = [
  // Inner-ring frontier sectors (~75m–130m)
  {
    id: 'outpost_hub',
    code: 'H01',
    subcode: 'OPS HUB // SECTOR 01',
    x: 52,
    z: -68,
    rotY: -0.58,
    accent: 'acidLime',
    style: 'depot',
  },
  {
    id: 'outpost_nw',
    code: 'S02',
    subcode: 'RELAY // BASALT RIDGE',
    x: -112,
    z: -102,
    rotY: 0.48,
    accent: 'crimson',
    style: 'relay',
  },
  {
    id: 'outpost_ne',
    code: 'H05',
    subcode: 'HYDRO // LAGOON 05',
    x: 118,
    z: -98,
    rotY: -0.55,
    accent: 'bioTeal',
    style: 'hydro',
  },
  {
    id: 'outpost_e',
    code: 'C41',
    subcode: 'DEPOT // AMBER CANYON',
    x: 128,
    z: 74,
    rotY: -1.15,
    accent: 'acidLime',
    style: 'depot',
  },
  {
    id: 'outpost_w',
    code: 'N19',
    subcode: 'TIMBER // CRYO BASIN',
    x: -124,
    z: 86,
    rotY: 0.92,
    accent: 'bioTeal',
    style: 'camp',
  },
  {
    id: 'outpost_s',
    code: 'S08',
    subcode: 'OVERLOOK // SOUTH RIM',
    x: 16,
    z: 146,
    rotY: Math.PI,
    accent: 'crimson',
    style: 'overlook',
  },
  // Outer-ring deep frontier installations (~175m–238m)
  {
    id: 'outpost_far_nw',
    code: 'R12',
    subcode: 'RADAR // OBSIDIAN CRAG',
    x: -196,
    z: -164,
    rotY: 0.72,
    accent: 'crimson',
    style: 'relay',
  },
  {
    id: 'outpost_far_ne',
    code: 'P07',
    subcode: 'PETRO // MIRE STATION',
    x: 194,
    z: -158,
    rotY: -0.82,
    accent: 'bioTeal',
    style: 'hydro',
  },
  {
    id: 'outpost_far_se',
    code: 'M24',
    subcode: 'QUARRY // OCHRE MESA',
    x: 188,
    z: 156,
    rotY: -2.25,
    accent: 'acidLime',
    style: 'depot',
  },
  {
    id: 'outpost_far_sw',
    code: 'K09',
    subcode: 'CRYO // SPIRE GORGE',
    x: -192,
    z: 152,
    rotY: 2.18,
    accent: 'bioTeal',
    style: 'camp',
  },
  {
    id: 'outpost_far_n',
    code: 'T88',
    subcode: 'LISTENING // NORTH PASS',
    x: -12,
    z: -216,
    rotY: 0.08,
    accent: 'crimson',
    style: 'overlook',
  },
  {
    id: 'outpost_far_s',
    code: 'V03',
    subcode: 'VAULT // DEEP CRATER',
    x: -44,
    z: 222,
    rotY: 2.95,
    accent: 'acidLime',
    style: 'relay',
  },
];

/**
 * Man-made Marathon corporate & derelict UESC frontier infrastructure scattered across all biomes
 * (broken elevated viaducts, deep-space comms arrays, industrial tank farms, derelict ship hulls,
 * abandoned megacorp solar ruins & Compiler monolith gates).
 */
export const WORLD_STRUCTURES: WorldStructureDef[] = [
  // Broken Marathon transit viaduct line spanning NE Lagoon -> Central -> SW Timberlands
  { id: 'str_viaduct_1', kind: 'viaduct_pylon', code: 'V-01', x: 76, z: -42, rotY: 0.42, scale: 1.0, accent: 'acidLime' },
  { id: 'str_viaduct_2', kind: 'viaduct_pylon', code: 'V-02', x: 108, z: -26, rotY: 0.42, scale: 1.05, accent: 'acidLime' },
  { id: 'str_viaduct_3', kind: 'viaduct_pylon', code: 'V-03', x: 152, z: -8, rotY: 0.35, scale: 1.0, accent: 'crimson' },
  // Second shattered rail viaduct running across NW Basalt Valley
  { id: 'str_viaduct_4', kind: 'viaduct_pylon', code: 'V-09', x: -74, z: -48, rotY: -0.68, scale: 1.0, accent: 'crimson' },
  { id: 'str_viaduct_5', kind: 'viaduct_pylon', code: 'V-10', x: -102, z: -72, rotY: -0.68, scale: 1.0, accent: 'crimson' },

  // Towering deep-space Comms Arrays crowning ridges across the horizon
  { id: 'str_comms_nw', kind: 'comms_array', code: 'TX-4', x: -148, z: -142, rotY: 0.6, scale: 1.1, accent: 'crimson' },
  { id: 'str_comms_se', kind: 'comms_array', code: 'TX-7', x: 164, z: 108, rotY: -1.3, scale: 1.0, accent: 'acidLime' },
  { id: 'str_comms_n', kind: 'comms_array', code: 'TX-1', x: 24, z: -176, rotY: 0.15, scale: 1.15, accent: 'bioTeal' },

  // Industrial NuCaloric / Traxus storage silo farms near wetland & quarry sectors
  { id: 'str_silo_ne', kind: 'silo_cluster', code: 'NC-12', x: 146, z: -132, rotY: -0.4, scale: 1.05, accent: 'bioTeal' },
  { id: 'str_silo_e', kind: 'silo_cluster', code: 'TR-08', x: 172, z: 32, rotY: 1.1, scale: 1.0, accent: 'acidLime' },
  { id: 'str_silo_sw', kind: 'silo_cluster', code: 'NC-19', x: -148, z: 122, rotY: 0.75, scale: 1.0, accent: 'magenta' },

  // Derelict UESC orbital dropship crash hulls embedded in frontier terrain
  { id: 'str_crash_sw', kind: 'crash_hull', code: 'UESC-7', x: -84, z: 118, rotY: 0.85, scale: 1.1, accent: 'crimson' },
  { id: 'str_crash_ne', kind: 'crash_hull', code: 'UESC-3', x: 178, z: -84, rotY: -1.1, scale: 1.0, accent: 'acidLime' },
  { id: 'str_crash_nw', kind: 'crash_hull', code: 'UESC-9', x: -176, z: -42, rotY: 2.35, scale: 1.15, accent: 'bioTeal' },

  // Abandoned megacorp Solar Array ruins in the sunlit SE Amber Canyon & South Basin
  { id: 'str_solar_se1', kind: 'solar_ruin', code: 'SOL-A', x: 86, z: 112, rotY: -0.5, scale: 1.0, accent: 'acidLime' },
  { id: 'str_solar_se2', kind: 'solar_ruin', code: 'SOL-B', x: 118, z: 168, rotY: -0.95, scale: 1.1, accent: 'bioTeal' },

  // Enigmatic Compiler / Jjaro Monolith Gates marking far Anomaly sectors
  { id: 'str_gate_far_ne', kind: 'monolith_gate', code: 'JJ-01', x: 148, z: -198, rotY: -0.45, scale: 1.15, accent: 'magenta' },
  { id: 'str_gate_far_w', kind: 'monolith_gate', code: 'JJ-02', x: -222, z: 36, rotY: 1.42, scale: 1.2, accent: 'bioTeal' },
  { id: 'str_gate_far_s', kind: 'monolith_gate', code: 'JJ-03', x: 74, z: 214, rotY: 2.8, scale: 1.15, accent: 'magenta' },
];

/**
 * Unique natural environmental geometry giving each outer biome its own unmistakable silhouette:
 * natural stone arches, volcanic hexagonal basalt column clusters, glowing cryogenic crystal spires & canyon mesas.
 */
export const WORLD_LANDMARKS: NaturalLandmarkDef[] = [
  // Natural Walk-Under Stone Archways (Amber Canyon & Basalt Ridge passes)
  { id: 'lm_arch_se1', kind: 'rock_arch', x: 92, z: 48, rotY: 0.55, scale: 1.1 },
  { id: 'lm_arch_se2', kind: 'rock_arch', x: 158, z: 142, rotY: -0.75, scale: 1.25 },
  { id: 'lm_arch_nw1', kind: 'rock_arch', x: -82, z: -124, rotY: 1.15, scale: 1.05 },
  { id: 'lm_arch_s1', kind: 'rock_arch', x: -18, z: 176, rotY: 0.2, scale: 1.2 },

  // Stepped Volcanic Hexagonal Basalt Columns (NW Basalt Ridge & North Pass)
  { id: 'lm_basalt_1', kind: 'basalt_columns', x: -64, z: -88, rotY: 0.3, scale: 1.1 },
  { id: 'lm_basalt_2', kind: 'basalt_columns', x: -142, z: -78, rotY: 1.4, scale: 1.3 },
  { id: 'lm_basalt_3', kind: 'basalt_columns', x: -178, z: -128, rotY: -0.8, scale: 1.35 },
  { id: 'lm_basalt_4', kind: 'basalt_columns', x: -48, z: -168, rotY: 0.9, scale: 1.25 },
  { id: 'lm_basalt_5', kind: 'basalt_columns', x: -214, z: -92, rotY: 2.1, scale: 1.2 },

  // Giant Translucent Cryo / Sekiguchi Crystal Spires (SW Cryo-Mist Timberlands & Anomaly zones)
  { id: 'lm_crystal_1', kind: 'crystal_spire', x: -78, z: 68, rotY: 0.4, scale: 1.05 },
  { id: 'lm_crystal_2', kind: 'crystal_spire', x: -146, z: 54, rotY: -1.1, scale: 1.25 },
  { id: 'lm_crystal_3', kind: 'crystal_spire', x: -174, z: 184, rotY: 0.85, scale: 1.35 },
  { id: 'lm_crystal_4', kind: 'crystal_spire', x: -96, z: 178, rotY: 2.2, scale: 1.2 },
  { id: 'lm_crystal_5', kind: 'crystal_spire', x: 112, z: -186, rotY: -0.5, scale: 1.15 },

  // Sculpted Layered Ochre Sandstone Mesa Buttes (SE Amber Badlands)
  { id: 'lm_mesa_1', kind: 'mesa_butte', x: 72, z: 86, rotY: 0.25, scale: 1.05 },
  { id: 'lm_mesa_2', kind: 'mesa_butte', x: 144, z: 52, rotY: 1.1, scale: 1.2 },
  { id: 'lm_mesa_3', kind: 'mesa_butte', x: 204, z: 96, rotY: -0.6, scale: 1.35 },
  { id: 'lm_mesa_4', kind: 'mesa_butte', x: 136, z: 196, rotY: 2.0, scale: 1.25 },
  { id: 'lm_mesa_5', kind: 'mesa_butte', x: 54, z: 162, rotY: -1.3, scale: 1.1 },
];

/** Reflective shallow alien marsh pools across spawn and expanded NE Wetland Lagoons & frontier basins. */
export const MARSH_POOLS: MarshPoolDef[] = [
  // Starter clearing pools (kept accessible for early Coolant Water)
  { x: 18.5, z: -2.0, rx: 6.4, rz: 4.8, rot: 0.35 },
  { x: -18.5, z: -20.5, rx: 6.8, rz: 5.0, rot: 0.6 },
  { x: 24.0, z: -28.0, rx: 7.4, rz: 5.2, rot: 0.45 },

  // NE Bio-Teal Marsh Lagoon Biome (sprawling interconnected wetland basins)
  { x: 84, z: -76, rx: 14.5, rz: 9.8, rot: 0.25 },
  { x: 112, z: -58, rx: 12.0, rz: 8.4, rot: -0.45 },
  { x: 148, z: -96, rx: 16.0, rz: 10.5, rot: 0.32 },
  { x: 178, z: -124, rx: 13.5, rz: 9.2, rot: -0.3 },
  { x: 102, z: -138, rx: 12.5, rz: 8.0, rot: 0.52 },
  { x: 64, z: -154, rx: 11.0, rz: 7.4, rot: -0.22 },
  { x: 206, z: -62, rx: 12.0, rz: 8.5, rot: 0.18 },

  // Mid & Outer Frontier Oases / Mires across NW, SW, SE
  { x: -72, z: -34, rx: 9.5, rz: 6.4, rot: 0.4 },
  { x: -102, z: 42, rx: 11.2, rz: 7.5, rot: -0.35 },
  { x: -162, z: 96, rx: 12.8, rz: 8.4, rot: 0.28 },
  { x: 84, z: 126, rx: 10.5, rz: 7.0, rot: 0.5 },
  { x: -34, z: 118, rx: 11.5, rz: 7.2, rot: -0.15 },
  { x: -134, z: -158, rx: 10.0, rz: 6.8, rot: 0.48 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG helper for chunk & flora generation. */
export function createSeededRandom(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Smooth continuous biome weights across the doubled Tau Ceti IV map:
 * - Center (r < 68m): Starter Meadow
 * - NW (x < 0, z < 0): Obsidian Basalt Ridge
 * - NE (x >= 0, z < 0): Bio-Teal Marsh Lagoons
 * - SE (x >= 0, z >= 0): Amber Canyon Badlands
 * - SW (x < 0, z >= 0): Cryo-Mist Timberlands
 */
export function getBiomeWeights(x: number, z: number): BiomeWeights {
  const dist = Math.hypot(x, z);
  const starterW = 1 - smoothstep(46, 84, dist);
  const outerW = 1 - starterW;

  // Smooth quadrant transition band (~44m wide) so biome edges blend organically
  const eastT = smoothstep(-24, 24, x);
  const southT = smoothstep(-24, 24, z);
  const westT = 1 - eastT;
  const northT = 1 - southT;

  return {
    starter_meadow: starterW,
    basalt_ridge: outerW * westT * northT,
    marsh_lagoon: outerW * eastT * northT,
    amber_canyon: outerW * eastT * southT,
    cryo_timber: outerW * westT * southT,
  };
}

export function getBiomeAt(x: number, z: number): BiomeId {
  const w = getBiomeWeights(x, z);
  let best: BiomeId = 'starter_meadow';
  let max = w.starter_meadow;
  if (w.basalt_ridge > max) {
    max = w.basalt_ridge;
    best = 'basalt_ridge';
  }
  if (w.marsh_lagoon > max) {
    max = w.marsh_lagoon;
    best = 'marsh_lagoon';
  }
  if (w.amber_canyon > max) {
    max = w.amber_canyon;
    best = 'amber_canyon';
  }
  if (w.cryo_timber > max) {
    best = 'cryo_timber';
  }
  return best;
}

export function isPointInMarsh(x: number, z: number, margin = 0): boolean {
  for (const p of MARSH_POOLS) {
    const dx = x - p.x;
    const dz = z - p.z;
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const nx = lx / (p.rx + margin);
    const nz = lz / (p.rz + margin);
    if (nx * nx + nz * nz < 1) return true;
  }
  return false;
}

/**
 * Deterministic Tau Ceti IV doubled-scale heightfield (648m playable diameter):
 * - Strictly flat (y = 0) inside the starter factory valley, marsh lagoons, and every outpost/structure pad.
 * - Distinct biome topography:
 *   - NE Marsh Lagoons: low gentle wetland flats
 *   - NW Basalt Ridge: terraced volcanic plateaus & crags
 *   - SE Amber Canyon: broad stepped sandstone benches & valleys
 *   - SW Cryo-Mist Timberlands: rolling alpine ridges & gorges
 * - Dramatic outer mountain ring rising beyond r = 248m up to 74m peaks framing the horizon.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distOrigin = Math.hypot(x, z);

  // Keep starter factory clearing & immediate starter deposits perfectly level
  const spawnBlend = smoothstep(32, 56, distOrigin);

  // Flatten around every frontier Marathon outpost plateau so players can expand factories cleanly
  let padBlend = 1;
  for (const op of MARATHON_OUTPOSTS) {
    const dx = x - op.x;
    const dz = z - op.z;
    if (dx > -28 && dx < 28 && dz > -28 && dz < 28) {
      const d = Math.hypot(dx, dz);
      if (d < 26) {
        padBlend = Math.min(padBlend, smoothstep(14, 26, d));
      }
    }
  }

  // Gently flatten pads under major man-made structures so foundations sit flush
  for (const st of WORLD_STRUCTURES) {
    const dx = x - st.x;
    const dz = z - st.z;
    if (dx > -24 && dx < 24 && dz > -24 && dz < 24) {
      const d = Math.hypot(dx, dz);
      if (d < 22) {
        padBlend = Math.min(padBlend, smoothstep(10, 22, d));
      }
    }
  }

  // Keep marsh basins flat at waterline (y = 0)
  let marshBlend = 1;
  for (const p of MARSH_POOLS) {
    const maxR = Math.max(p.rx, p.rz);
    const pad = maxR + 10;
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx > -pad && dx < pad && dz > -pad && dz < pad) {
      const d = Math.hypot(dx, dz);
      if (d < pad) {
        marshBlend = Math.min(marshBlend, smoothstep(maxR + 1.5, pad, d));
      }
    }
  }

  const valleyFlatMask = spawnBlend * padBlend * marshBlend;
  const bw = getBiomeWeights(x, z);

  // Base rolling meadow hills
  const hillA = Math.sin(x * 0.022 + 0.6) * Math.cos(z * 0.02 - 0.4);
  const hillB = Math.sin((x + z) * 0.015 + 1.4) * 0.7;
  const hillC = Math.cos(x * 0.048 - z * 0.042) * 0.35;
  const meadowHills = Math.max(0, (hillA + hillB + hillC + 0.35) * 4.2);

  // NW Obsidian Basalt Ridge: taller rugged terraced ridges (up to ~12m)
  const basaltRaw = Math.max(0, (Math.sin(x * 0.024 - 0.8) * Math.cos(z * 0.022 + 0.5) + 0.62) * 7.0);
  const basaltTerrace = Math.floor(basaltRaw / 3.0) * 3.0 + smoothstep(0.08, 0.92, (basaltRaw % 3.0) / 3.0) * 3.0;

  // NE Bio-Teal Marsh Lagoons: low undulating wetland hummocks (0m–3.5m)
  const marshHills = Math.max(0, (Math.sin(x * 0.03) * Math.sin(z * 0.028) + 0.35) * 2.2);

  // SE Amber Canyon Badlands: stepped ochre mesas & dry canyon corridors (up to ~10.5m)
  const canyonWave = Math.sin(x * 0.019 - z * 0.017 + 0.4) + 0.52 * Math.cos((x + z) * 0.015);
  const canyonRaw = Math.max(0, (canyonWave + 0.46) * 6.0);
  const canyonBench = Math.floor(canyonRaw / 3.2) * 3.2 + smoothstep(0.08, 0.92, (canyonRaw % 3.2) / 3.2) * 3.2;

  // SW Cryo-Mist Timberlands: sweeping pine-covered ridges & gorge basins (up to ~10m)
  const cryoHills = Math.max(
    0,
    (Math.sin(x * 0.019 + 1.2) * Math.cos(z * 0.023 - 0.7) + 0.5 * Math.sin(z * 0.036) + 0.45) * 5.8
  );

  const biomeHills =
    meadowHills * bw.starter_meadow +
    basaltTerrace * bw.basalt_ridge +
    marshHills * bw.marsh_lagoon +
    canyonBench * bw.amber_canyon +
    cryoHills * bw.cryo_timber;

  const hills = biomeHills * valleyFlatMask;

  // Dramatic outer mountain ring rising beyond r = 248m up to ~74m jagged horizon peaks
  const rimT = smoothstep(248, 356, distOrigin);
  const ridgeNoise =
    0.68 +
    0.34 * Math.sin(Math.atan2(z, x) * 9 + distOrigin * 0.025) +
    0.26 * Math.cos(x * 0.034) * Math.sin(z * 0.034);
  const mountains = rimT * rimT * 68 * Math.max(0.35, ridgeNoise);

  return hills + mountains;
}

/** Approximate terrain slope magnitude (rise/run) for build validation and cliff physics. */
export function getTerrainSlope(x: number, z: number): number {
  const e = 1.0;
  const hx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
  const hz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
  return Math.hypot(hx, hz);
}

/**
 * Starter + widely spread frontier resource deposits across the doubled 648m Tau Ceti IV map.
 * - Starter valley (r < 36m) holds only Layer 0–1 essentials (Ferrite, Cuprite, Regolith, Coolant)
 *   so spawn feels open and clean while pre-placed starter machines remain intact.
 * - Mid-tier & endgame resources are spread across the 4 outer biomes (55m–260m out) to reward
 *   Telemetry Scanner exploration, long-range logistics, and regional outposts.
 */
export function getWorldOreNodes(): Array<{
  gx: number;
  gz: number;
  resource: ResourceNode['resource'];
  purity: ResourceNode['purity'];
}> {
  return [
    // --- Starter Valley (Layer 0–1 essentials only; preserves pre-placed Miner at (-4, -6)) ---
    { gx: -4, gz: -6, resource: 'ore_ferrite', purity: 'normal' },
    { gx: -10, gz: -7, resource: 'ore_ferrite', purity: 'pure' },
    { gx: 8, gz: -8, resource: 'ore_cuprite', purity: 'normal' },
    { gx: 13, gz: -12, resource: 'ore_cuprite', purity: 'pure' },
    { gx: -9, gz: -15, resource: 'ore_regolith', purity: 'normal' },
    { gx: 9, gz: -1, resource: 'fld_coolant', purity: 'normal' },

    // --- Inner-to-Mid Expansion Ring (55m–160m: Core Metals, Regolith, Carbonite & Coolant) ---
    // North / Ops Hub corridor
    { gx: 18, gz: -36, resource: 'ore_carbonite', purity: 'normal' },
    { gx: 26, gz: -42, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -16, gz: -44, resource: 'ore_carbonite', purity: 'normal' },
    { gx: -24, gz: -36, resource: 'ore_regolith', purity: 'pure' },
    // NW Basalt Ridge foothills (clear of S02 at -112,-102)
    { gx: -42, gz: -50, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -68, gz: -54, resource: 'ore_carbonite', purity: 'pure' },
    { gx: -48, gz: -64, resource: 'ore_regolith', purity: 'pure' },
    { gx: -36, gz: -18, resource: 'fld_coolant', purity: 'pure' },
    // NE Bio-Teal Marsh Lagoons (clear of H05 at 118,-98)
    { gx: 42, gz: -38, resource: 'fld_coolant', purity: 'pure' },
    { gx: 56, gz: -29, resource: 'fld_coolant', purity: 'pure' },
    { gx: 68, gz: -60, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 76, gz: -48, resource: 'ore_ferrite', purity: 'normal' },
    // SE Amber Canyon Badlands (clear of C41 at 128,74 & arch at 92,48)
    { gx: 36, gz: 26, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 74, gz: 44, resource: 'ore_ferrite', purity: 'pure' },
    { gx: 58, gz: 52, resource: 'ore_regolith', purity: 'pure' },
    { gx: 38, gz: 64, resource: 'ore_carbonite', purity: 'pure' },
    // SW Cryo-Mist Timberlands
    { gx: -44, gz: 36, resource: 'ore_carbonite', purity: 'pure' },
    { gx: -68, gz: 48, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -54, gz: 62, resource: 'ore_regolith', purity: 'normal' },
    { gx: -50, gz: 20, resource: 'fld_coolant', purity: 'pure' },
    // South Rim Basin (clear of S08 at 16,146)
    { gx: -4, gz: 66, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 18, gz: 84, resource: 'ore_carbonite', purity: 'pure' },

    // --- Layer 3 Faction Exotic Deposits (90m–225m: Aurelite, Silicate Quartz & Sulfuric Brimstone) ---
    { gx: 48, gz: 16, resource: 'ore_aurelite', purity: 'normal' },
    { gx: 88, gz: 64, resource: 'ore_aurelite', purity: 'pure' },
    { gx: 72, gz: -88, resource: 'ore_aurelite', purity: 'pure' },

    { gx: -40, gz: -36, resource: 'ore_quartz', purity: 'normal' },
    { gx: -86, gz: -76, resource: 'ore_quartz', purity: 'pure' },
    { gx: -16, gz: -98, resource: 'ore_quartz', purity: 'pure' },

    { gx: -32, gz: 52, resource: 'ore_brimstone', purity: 'normal' },
    { gx: 76, gz: 84, resource: 'ore_brimstone', purity: 'pure' },
    { gx: -78, gz: 86, resource: 'ore_brimstone', purity: 'pure' },

    // --- Layer 4 Synthetic Crude Oil Seepage Fields (105m–235m: NE Marsh Lagoons & Outer Mires) ---
    { gx: 58, gz: -64, resource: 'fld_crude', purity: 'normal' },
    { gx: 84, gz: -62, resource: 'fld_crude', purity: 'pure' },
    { gx: 90, gz: -90, resource: 'fld_crude', purity: 'pure' },
    { gx: -78, gz: 44, resource: 'fld_crude', purity: 'pure' },
    { gx: 46, gz: 96, resource: 'fld_crude', purity: 'normal' },

    // --- Layer 5 High-Altitude / Canyon Cetinite Ore Nodes (130m–245m) ---
    { gx: 78, gz: 24, resource: 'ore_cetinite', purity: 'normal' },
    { gx: 106, gz: 62, resource: 'ore_cetinite', purity: 'pure' },
    { gx: -84, gz: -60, resource: 'ore_cetinite', purity: 'pure' },
    { gx: -48, gz: 104, resource: 'ore_cetinite', purity: 'normal' },

    // --- Layer 6 Pressurized Cryo-Nitrogen Gas Wells (145m–255m: SW Cryo-Mist Gorge & Outer Passes) ---
    { gx: -68, gz: 72, resource: 'gas_cryo_n2', purity: 'normal' },
    { gx: -108, gz: 86, resource: 'gas_cryo_n2', purity: 'pure' },
    { gx: -6, gz: -116, resource: 'gas_cryo_n2', purity: 'pure' },
    { gx: 106, gz: -36, resource: 'gas_cryo_n2', purity: 'pure' },

    // --- Layer 7 Radioactive Isotope Ore Deposits (175m–260m: Rugged Outer Crags & Deep Crater) ---
    { gx: -96, gz: -92, resource: 'ore_isotope', purity: 'pure' },
    { gx: 108, gz: -88, resource: 'ore_isotope', purity: 'pure' },
    { gx: -10, gz: 118, resource: 'ore_isotope', purity: 'normal' },
    { gx: 96, gz: 98, resource: 'ore_isotope', purity: 'normal' },

    // --- Layer 8 Rare Anomalous Matter Deposits (195m–265m: Near Compiler Monolith Gates) ---
    { gx: 78, gz: -106, resource: 'ore_anomaly', purity: 'normal' },
    { gx: -104, gz: 26, resource: 'ore_anomaly', purity: 'pure' },
    { gx: 42, gz: 112, resource: 'ore_anomaly', purity: 'pure' },
  ];
}

/** Checks if a world coordinate should remain clear of tall trees/boulders (starter pad, outposts, structures, landmarks, ore nodes). */
export function isGameplayClearZone(
  x: number,
  z: number,
  oreNodes: Array<{ gx: number; gz: number }>,
  pad = 2.0
): boolean {
  // Starter factory pad + burner/poles + spawn corridor
  if (x > -11.5 - pad && x < 7.5 + pad && z > -15.5 - pad && z < 8.5 + pad) return true;

  // Outpost POI pads (keep trees/boulders well clear of the 20x16m buildings & exterior stairs)
  for (const op of MARATHON_OUTPOSTS) {
    const r = 14 + pad;
    if (Math.abs(x - op.x) < r && Math.abs(z - op.z) < r && Math.hypot(x - op.x, z - op.z) < r) return true;
  }

  // Major man-made structures
  for (const st of WORLD_STRUCTURES) {
    const r = 11 * st.scale + pad;
    if (Math.abs(x - st.x) < r && Math.abs(z - st.z) < r && Math.hypot(x - st.x, z - st.z) < r) return true;
  }

  // Unique environmental landmarks
  for (const lm of WORLD_LANDMARKS) {
    const r = 8.5 * lm.scale + pad;
    if (Math.abs(x - lm.x) < r && Math.abs(z - lm.z) < r && Math.hypot(x - lm.x, z - lm.z) < r) return true;
  }

  // Ore deposits
  for (const n of oreNodes) {
    const nx = n.gx * TILE_SIZE;
    const nz = n.gz * TILE_SIZE;
    const r = 3.6 + pad;
    if (Math.abs(x - nx) < r && Math.abs(z - nz) < r && Math.hypot(x - nx, z - nz) < r) return true;
  }
  return false;
}

/**
 * Generates authoritative harvestable trees, bushes, boulders & exploration collectibles
 * across the entire doubled 648m Tau Ceti IV map.
 * Clients stream & frustum-cull their 3D meshes so only nearby viewed entities use GPU resources.
 */
export function generateWorldFlora(
  oreNodes: Array<{ gx: number; gz: number }>,
  allocId: () => string
): Record<string, FloraEntity> {
  const flora: Record<string, FloraEntity> = {};
  const rand = createSeededRandom(7331);

  const addFlora = (kind: FloraEntity['kind'], x: number, z: number, height: number) => {
    const id = allocId();
    const maxHp = kind === 'tree' ? 4 : kind === 'stone' ? 3 : 2;
    flora[id] = {
      id,
      kind,
      x,
      z,
      height,
      seed: Math.floor(rand() * 100000),
      hp: maxHp,
      maxHp,
    };
  };

  // Accessible edge trees & bushes right around the starter clearing perimeter
  const starterEdgeTrees: Array<[number, number, number]> = [
    [-13.5, -5.5, 12.5],
    [-12.5, 2.5, 11.2],
    [10.2, -7.2, 13.4],
    [9.5, 4.5, 11.8],
    [-6.5, 11.5, 13.0],
    [6.5, 12.0, 12.2],
  ];
  for (const [x, z, h] of starterEdgeTrees) {
    addFlora('tree', x, z, h);
  }

  const starterEdgeBushes: Array<[number, number]> = [
    [-11.2, -2.2],
    [-9.5, 3.2],
    [7.8, -2.5],
    [8.4, 2.4],
    [2.8, 1.5],
    [-5.2, 3.8],
    [10.5, -14.5],
    [-10.5, -17.0],
  ];
  for (const [x, z] of starterEdgeBushes) {
    addFlora('bush', x, z, 0.85 + rand() * 0.35);
  }

  // Forest groves distributed across Starter Valley + lush SW Cryo-Mist Timberlands + wetland edges
  // (Deliberately sparser in SE Amber Canyon & NW Basalt Ridge so biomes look visually distinct!)
  const groveClusters = [
    // Inner groves framing starter valley
    { cx: 28, cz: -12, count: 12, spread: 11 },
    { cx: 30, cz: 10, count: 9, spread: 10 },
    { cx: -28, cz: -8, count: 12, spread: 11 },
    { cx: -30, cz: 12, count: 10, spread: 10 },
    { cx: -26, cz: -46, count: 10, spread: 14 },
    { cx: 22, cz: -52, count: 12, spread: 14 },
    { cx: 0, cz: 36, count: 10, spread: 16 },

    // SW Cryo-Mist Timberlands — dense towering pine forests!
    { cx: -74, cz: 52, count: 22, spread: 24 },
    { cx: -124, cz: 34, count: 24, spread: 26 },
    { cx: -168, cz: 76, count: 22, spread: 26 },
    { cx: -116, cz: 136, count: 24, spread: 28 },
    { cx: -62, cz: 146, count: 20, spread: 24 },
    { cx: -186, cz: 128, count: 20, spread: 26 },
    { cx: -144, cz: 192, count: 18, spread: 26 },

    // NE Marsh Lagoon cypress & shoreline groves
    { cx: 68, cz: -98, count: 14, spread: 22 },
    { cx: 146, cz: -52, count: 14, spread: 22 },
    { cx: 126, cz: -146, count: 14, spread: 22 },
    { cx: 196, cz: -102, count: 14, spread: 24 },

    // NW Basalt Ridge sparse foothill pines
    { cx: -86, cz: -54, count: 10, spread: 20 },
    { cx: -146, cz: -112, count: 10, spread: 22 },
    { cx: -48, cz: -132, count: 12, spread: 22 },
    { cx: 12, cz: -144, count: 12, spread: 22 },

    // SE Amber Canyon oasis pockets (sparse arid scrubland feel)
    { cx: 74, cz: 68, count: 8, spread: 20 },
    { cx: 152, cz: 82, count: 8, spread: 22 },
    { cx: 92, cz: 164, count: 10, spread: 24 },
    { cx: 28, cz: 118, count: 12, spread: 22 },
  ];

  for (const cluster of groveClusters) {
    for (let i = 0; i < cluster.count; i++) {
      const angle = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * cluster.spread;
      const tx = cluster.cx + Math.cos(angle) * rad;
      const tz = cluster.cz + Math.sin(angle) * rad;
      if (Math.hypot(tx, tz) > 258) continue;
      if (getTerrainSlope(tx, tz) > 0.45) continue;
      if (isGameplayClearZone(tx, tz, oreNodes, 1.4) || isPointInMarsh(tx, tz, -0.6)) continue;
      const biome = getBiomeAt(tx, tz);
      const h = biome === 'cryo_timber' ? 12 + rand() * 10.5 : 9.5 + rand() * 8.0;
      addFlora('tree', tx, tz, h);
    }
  }

  // Wild harvestable bushes spread across the expanded 520m interior
  for (let i = 0; i < 240; i++) {
    const bx = (rand() - 0.5) * 490;
    const bz = (rand() - 0.5) * 490;
    if (Math.hypot(bx, bz) > 252) continue;
    if (getTerrainSlope(bx, bz) > 0.42) continue;
    if (isGameplayClearZone(bx, bz, oreNodes, 0.5) || isPointInMarsh(bx, bz, -0.2)) continue;
    addFlora('bush', bx, bz, 0.75 + rand() * 0.5);
  }

  // Mineable natural stones / boulders right near spawn perimeter AND across all 4 biomes
  const starterStones: Array<[number, number, number]> = [
    [-9.5, -1.0, 0.95],
    [-12.2, -9.5, 1.15],
    [8.2, 1.8, 0.9],
    [11.5, -9.2, 1.25],
    [-4.5, 9.8, 1.05],
    [5.8, 9.2, 1.1],
  ];
  for (const [sx, sz, sc] of starterStones) {
    addFlora('stone', sx, sz, sc);
  }

  for (let i = 0; i < 220; i++) {
    const rx = (rand() - 0.5) * 500;
    const rz = (rand() - 0.5) * 500;
    if (Math.hypot(rx, rz) > 254) continue;
    if (getTerrainSlope(rx, rz) > 0.55) continue;
    if (isGameplayClearZone(rx, rz, oreNodes, 1.2) || isPointInMarsh(rx, rz, -0.3)) continue;
    addFlora('stone', rx, rz, 0.65 + rand() * 1.25);
  }

  // Layer 3 Sekiguchi Exploration Collectibles: Anomalous Catalyst crystal spires spread across biomes
  const catalystSpots: Array<[number, number]> = [
    [-11.5, 6.2],
    [12.2, -4.5],
    [34.0, -48.0],
    [-58.0, -68.0],
    [82.0, -84.0],
    [124.0, -118.0],
    [94.0, 56.0],
    [164.0, 128.0],
    [-88.0, 74.0],
    [-148.0, 96.0],
    [-168.0, -138.0],
    [18.0, 134.0],
    [-18.0, -162.0],
    [176.0, -42.0],
    [-184.0, 162.0],
    [122.0, 182.0],
  ];
  for (const [cx, cz] of catalystSpots) {
    addFlora('catalyst', cx, cz, 1.15);
  }

  // Crashed UESC Salvage Pods placed near wrecks, outposts & frontier trails
  const salvageSpots: Array<[number, number]> = [
    [10.2, 6.4],
    [-15.5, -14.5],
    [46.0, -60.0],
    [-76.0, 112.0],
    [170.0, -76.0],
    [-168.0, -34.0],
    [-106.0, -96.0],
    [110.0, -90.0],
    [122.0, 68.0],
    [-118.0, 80.0],
    [12.0, 140.0],
    [-188.0, -156.0],
    [186.0, -152.0],
    [180.0, 148.0],
  ];
  for (const [sx, sz] of salvageSpots) {
    addFlora('salvage', sx, sz, 1.0);
  }

  // Layer 8 Compiler Exploration Artifacts & Resonance Loops near Monolith Gates & far outposts
  const artifactSpots: Array<[number, number]> = [
    [144.0, -190.0],
    [-214.0, 32.0],
    [68.0, 206.0],
    [-186.0, -152.0],
    [184.0, 144.0],
    [-14.0, -206.0],
    [-42.0, 212.0],
  ];
  for (const [ax, az] of artifactSpots) {
    addFlora('artifact', ax, az, 1.25);
  }

  const resLoopSpots: Array<[number, number]> = [
    [-78.0, -118.0],
    [88.0, 42.0],
    [-142.0, 48.0],
    [142.0, -124.0],
    [-86.0, 168.0],
    [154.0, 136.0],
    [28.0, -168.0],
  ];
  for (const [rx, rz] of resLoopSpots) {
    addFlora('res_loop', rx, rz, 1.25);
  }

  return flora;
}

/**
 * Deterministically populates AI security squads (strong humanoid UESC Security Troopers +
 * weaker, fast Arachne Spider Bots) protecting man-made frontier outposts, derelict structures,
 * and valuable mid-to-endgame resource deposits — strictly outside the 76m starter safe zone.
 */
export function generateWorldEnemies(
  oreNodes: Array<{ gx: number; gz: number; resource: ResourceNode['resource']; purity: ResourceNode['purity'] }>,
  allocId: () => string
): Record<string, EnemyEntity> {
  const enemies: Record<string, EnemyEntity> = {};
  const rand = createSeededRandom(9421);
  const squadCenters: Array<{ x: number; z: number }> = [];

  const spawnUnit = (
    kind: EnemyKind,
    x: number,
    z: number,
    homeX: number,
    homeZ: number,
    patrolRadius: number,
    guardLabel: string
  ) => {
    if (Math.hypot(x, z) < ENEMY_SPAWN_SAFE_RADIUS) return;
    if (Math.hypot(x, z) > WORLD_PLAYABLE_RADIUS - 18) return;
    const id = allocId();
    const maxHp = kind === 'trooper' ? 120 : 45;
    enemies[id] = {
      id,
      kind,
      x,
      y: getTerrainHeight(x, z),
      z,
      yaw: rand() * Math.PI * 2,
      homeX,
      homeZ,
      patrolRadius,
      guardLabel,
      hp: maxHp,
      maxHp,
      perception: 0,
      alertState: 'neutral',
      attackCooldown: 0.4 + rand() * 0.6,
      hitFlash: 0,
      attackAnim: 0,
      patrolPhase: rand() * Math.PI * 2,
      strafeDir: rand() < 0.5 ? 1 : -1,
      lastShotTick: -100,
    };
  };

  // 1. Guard all 12 Man-Made Marathon Outposts (outside their approach docks & perimeters)
  for (const op of MARATHON_OUTPOSTS) {
    if (Math.hypot(op.x, op.z) < ENEMY_SPAWN_SAFE_RADIUS) continue;
    const dist = Math.hypot(op.x, op.z);
    const fx = Math.sin(op.rotY);
    const fz = Math.cos(op.rotY);
    const rx = Math.cos(op.rotY);
    const rz = -Math.sin(op.rotY);
    let anchorX = op.x + fx * 12.5;
    let anchorZ = op.z + fz * 12.5;
    // If an inner outpost faces toward spawn, station its security detail on its outer perimeter (>= 82m)
    if (Math.hypot(anchorX, anchorZ) < ENEMY_SPAWN_SAFE_RADIUS + 4) {
      anchorX = op.x + rx * 12.5;
      anchorZ = op.z + rz * 12.5;
    }
    squadCenters.push({ x: anchorX, z: anchorZ });

    // Stronger UESC Security Trooper holding the outpost approach
    spawnUnit('trooper', anchorX, anchorZ, anchorX, anchorZ, 5.5, `Outpost ${op.code}`);
    // Flanking Spider Bot(s) patrolling the perimeter
    spawnUnit(
      'spider_bot',
      anchorX + rx * 6.0 - fx * 2.5,
      anchorZ + rz * 6.0 - fz * 2.5,
      anchorX,
      anchorZ,
      8.5,
      `Outpost ${op.code}`
    );
    if (dist > 150) {
      // Deeper frontier installations get a second Trooper or Spider Bot
      spawnUnit(
        dist > 205 ? 'trooper' : 'spider_bot',
        anchorX - rx * 6.5,
        anchorZ - rz * 6.5,
        anchorX,
        anchorZ,
        7.5,
        `Outpost ${op.code}`
      );
    }
  }

  // 2. Guard key Man-Made Frontier Structures (UESC Crash Hulls, Silo Farms & Monolith Gates)
  for (const st of WORLD_STRUCTURES) {
    if (st.kind !== 'crash_hull' && st.kind !== 'silo_cluster' && st.kind !== 'monolith_gate') continue;
    if (Math.hypot(st.x, st.z) < ENEMY_SPAWN_SAFE_RADIUS + 8) continue;
    if (squadCenters.some((c) => Math.hypot(c.x - st.x, c.z - st.z) < 22)) continue;
    const fx = Math.sin(st.rotY);
    const fz = Math.cos(st.rotY);
    const ax = st.x + fx * 11.5;
    const az = st.z + fz * 11.5;
    squadCenters.push({ x: ax, z: az });

    const label =
      st.kind === 'crash_hull'
        ? `Wreck ${st.code}`
        : st.kind === 'monolith_gate'
          ? `Gate ${st.code}`
          : `Depot ${st.code}`;
    spawnUnit('trooper', ax, az, ax, az, 6.0, label);
    spawnUnit('spider_bot', ax + 4.5, az - 3.5, ax, az, 8.5, label);
  }

  // 3. Guard Valuable Mid-to-Endgame Resource Nodes outside the starter safe zone
  const guardedResources = new Set([
    'ore_aurelite',
    'ore_quartz',
    'ore_brimstone',
    'fld_crude',
    'ore_cetinite',
    'gas_cryo_n2',
    'ore_isotope',
    'ore_anomaly',
    'ore_carbonite',
  ]);
  const heavyGuardResources = new Set([
    'fld_crude',
    'ore_cetinite',
    'gas_cryo_n2',
    'ore_isotope',
    'ore_anomaly',
  ]);

  for (const n of oreNodes) {
    if (!guardedResources.has(n.resource)) continue;
    const wx = n.gx * TILE_SIZE;
    const wz = n.gz * TILE_SIZE;
    const dist = Math.hypot(wx, wz);
    if (dist < ENEMY_SPAWN_SAFE_RADIUS + 4) continue;
    // Skip if another outpost/structure/node squad is already covering this immediate zone
    if (squadCenters.some((c) => Math.hypot(c.x - wx, c.z - wz) < 24)) continue;

    squadCenters.push({ x: wx, z: wz });
    const label = n.resource.replace(/^(ore|fld|gas)_/, '').toUpperCase() + ' NODE';
    const isHeavy = heavyGuardResources.has(n.resource) || (n.purity === 'pure' && dist > 140);

    if (isHeavy) {
      spawnUnit('trooper', wx + 5.2, wz + 3.2, wx, wz, 6.5, label);
      spawnUnit('spider_bot', wx - 5.0, wz + 4.0, wx, wz, 8.0, label);
      if (n.resource === 'ore_isotope' || n.resource === 'ore_anomaly') {
        spawnUnit('spider_bot', wx + 2.0, wz - 6.0, wx, wz, 8.5, label);
      }
    } else {
      // Mid-tier exotic & carbonite nodes protected by lighter Spider Bot patrol
      spawnUnit('spider_bot', wx + 4.8, wz + 3.0, wx, wz, 7.5, label);
      spawnUnit('spider_bot', wx - 4.6, wz - 3.4, wx, wz, 7.5, label);
    }
  }

  return enemies;
}

export interface ChunkContent {
  cx: number;
  cz: number;
  grass: Array<{ x: number; y: number; z: number; sx: number; sy: number; rotY: number; leanX: number; leanZ: number }>;
  ferns: Array<{ x: number; y: number; z: number; scale: number; rotY: number }>;
  boulders: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rotY: number; mossy: boolean }>;
  marshPools: MarshPoolDef[];
  outposts: OutpostDef[];
  structures: WorldStructureDef[];
  landmarks: NaturalLandmarkDef[];
}

/**
 * Generates deterministic decorative content (grass, ferns, boulders, marsh pools, outposts,
 * man-made frontier structures, and natural geological landmarks) strictly scoped to a single 32m x 32m chunk.
 */
export function generateChunkContent(
  cx: number,
  cz: number,
  oreNodes: Array<{ gx: number; gz: number }>
): ChunkContent {
  const minX = cx * CHUNK_SIZE;
  const maxX = minX + CHUNK_SIZE;
  const minZ = cz * CHUNK_SIZE;
  const maxZ = minZ + CHUNK_SIZE;

  // Deterministic hash seed unique to (cx, cz)
  const hashSeed = ((cx * 73856093) ^ (cz * 19349663) ^ 0x5f3759df) >>> 0;
  const rand = createSeededRandom(hashSeed);

  const grass: ChunkContent['grass'] = [];
  const ferns: ChunkContent['ferns'] = [];
  const boulders: ChunkContent['boulders'] = [];

  // Assign marsh pools, outposts, man-made structures & natural landmarks whose center falls inside this chunk
  const marshPools = MARSH_POOLS.filter((p) => p.x >= minX && p.x < maxX && p.z >= minZ && p.z < maxZ);
  const outposts = MARATHON_OUTPOSTS.filter((op) => op.x >= minX && op.x < maxX && op.z >= minZ && op.z < maxZ);
  const structures = WORLD_STRUCTURES.filter((st) => st.x >= minX && st.x < maxX && st.z >= minZ && st.z < maxZ);
  const landmarks = WORLD_LANDMARKS.filter((lm) => lm.x >= minX && lm.x < maxX && lm.z >= minZ && lm.z < maxZ);

  const centerX = minX + CHUNK_SIZE * 0.5;
  const centerZ = minZ + CHUNK_SIZE * 0.5;
  const centerDist = Math.hypot(centerX, centerZ);
  if (centerDist > 344) {
    return { cx, cz, grass, ferns, boulders, marshPools, outposts, structures, landmarks };
  }

  const chunkBiome = getBiomeAt(centerX, centerZ);

  // Dense shoreline reeds around any marsh pools owned by this chunk
  for (const p of marshPools) {
    for (let i = 0; i < 36; i++) {
      const a = rand() * Math.PI * 2;
      const rf = 0.92 + rand() * 0.34;
      const lx = Math.cos(a) * p.rx * rf;
      const lz = Math.sin(a) * p.rz * rf;
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      const gx = p.x + lx * c - lz * s;
      const gz = p.z + lx * s + lz * c;
      if (isGameplayClearZone(gx, gz, oreNodes, 0.3)) continue;
      grass.push({
        x: gx,
        y: getTerrainHeight(gx, gz),
        z: gz,
        sx: 0.8 + rand() * 0.65,
        sy: 0.75 + rand() * 1.05,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.3,
        leanZ: (rand() - 0.5) * 0.3,
      });
    }
  }

  // Biome-varied meadow grass density (lush in Starter/Marsh/Cryo, sparser in Basalt/Amber Canyon)
  const baseGrass =
    chunkBiome === 'amber_canyon'
      ? 22
      : chunkBiome === 'basalt_ridge'
        ? 26
        : chunkBiome === 'marsh_lagoon'
          ? 64
          : 54;
  const grassCount = centerDist < 252 ? baseGrass : 18;
  for (let i = 0; i < grassCount; i++) {
    const gx = minX + rand() * CHUNK_SIZE;
    const gz = minZ + rand() * CHUNK_SIZE;
    if (isGameplayClearZone(gx, gz, oreNodes, 0.2) || isPointInMarsh(gx, gz, -0.3)) continue;
    const gy = getTerrainHeight(gx, gz);
    if (gy > 14) continue;
    grass.push({
      x: gx,
      y: gy,
      z: gz,
      sx: 0.7 + rand() * 0.85,
      sy: 0.45 + rand() * 0.85,
      rotY: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.28,
      leanZ: (rand() - 0.5) * 0.28,
    });
  }

  // Broad woodland ferns (dense in Cryo Timberlands & Marsh, rare in Amber Canyon)
  const baseFerns =
    chunkBiome === 'cryo_timber' || chunkBiome === 'marsh_lagoon'
      ? 18
      : chunkBiome === 'amber_canyon'
        ? 4
        : 12;
  const fernCount = centerDist < 252 ? baseFerns : 5;
  for (let i = 0; i < fernCount; i++) {
    const fx = minX + rand() * CHUNK_SIZE;
    const fz = minZ + rand() * CHUNK_SIZE;
    if (isGameplayClearZone(fx, fz, oreNodes, 0.7) || isPointInMarsh(fx, fz, -0.2)) continue;
    const fy = getTerrainHeight(fx, fz);
    if (fy > 12) continue;
    ferns.push({
      x: fx,
      y: fy,
      z: fz,
      scale: 0.65 + rand() * 1.1,
      rotY: rand() * Math.PI * 2,
    });
  }

  // Distant mountain rim rock outcrops (all playable interior stones <= 254m are mineable WorldState.flora stones)
  if (centerDist > 246) {
    const boulderCount = 6;
    for (let i = 0; i < boulderCount; i++) {
      const rx = minX + rand() * CHUNK_SIZE;
      const rz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(rx, rz) <= 254) continue;
      const ry = getTerrainHeight(rx, rz);
      const baseScale = 1.8 + rand() * 3.0;
      boulders.push({
        x: rx,
        y: ry + baseScale * 0.22,
        z: rz,
        sx: baseScale * (1.0 + rand() * 0.5),
        sy: baseScale * (0.55 + rand() * 0.4),
        sz: baseScale * (0.9 + rand() * 0.5),
        rotY: rand() * Math.PI * 2,
        mossy: false,
      });
    }
  }

  return { cx, cz, grass, ferns, boulders, marshPools, outposts, structures, landmarks };
}
