import {
  ChunkPropKind,
  DuneWeaverBiomeVariant,
  DuneWeaverEntity,
  EnemyEntity,
  EnemyKind,
  FloraEntity,
  ResourceNode,
  StalkStriderEntity,
  TetherUrchinEntity,
  TetherUrchinWaterKind,
  TickNestEntity,
  TickNestWorldMount,
  TickNestZone,
  TILE_SIZE,
  ToxicSpireFogState,
} from './types';
import { getDefaultUnitMaxHp, getDefaultUnitMaxShieldHp } from './combatUnits';

export const CHUNK_SIZE = 32; // 32m x 32m spatial streaming chunks
export const WORLD_PLAYABLE_RADIUS = 1500; // 3.0 km playable basin diameter (3,000m) inside outer mountain ring
export const WORLD_BASIN_INTERIOR_RADIUS = 1390; // Open navigable biome interior before outer mountain rim begins rising
export const WORLD_RIM_OUTER_RADIUS = 1550; // Outer mountain peak crest radius framing the 3.0 km horizon
export const WORLD_CHUNK_PROP_MAX_RADIUS = 1540; // Max chunk radius for streamed trees, grass, ferns & rim boulders
export const ENEMY_SPAWN_SAFE_RADIUS = 76; // Peaceful starter valley radius (zero hostile spawns inside 76m!)

export type BiomeId =
  | 'starter_meadow'
  | 'basalt_ridge'
  | 'marsh_lagoon'
  | 'amber_canyon'
  | 'cryo_timber'
  | 'red_forest'
  | 'lake_forest'
  | 'coral_coast'
  | 'dune_forest'
  | 'dune_desert'
  | 'rocky_desert'
  | 'toxic_marsh'
  | 'uesc_base'
  | 'titan_forest'
  | 'spire_cliffs'
  | 'blue_crater'
  | 'fungal_mycelium';

export interface BiomeWeights {
  starter_meadow: number;
  basalt_ridge: number;
  marsh_lagoon: number;
  amber_canyon: number;
  cryo_timber: number;
  red_forest: number;
  lake_forest: number;
  coral_coast: number;
  dune_forest: number;
  dune_desert: number;
  rocky_desert: number;
  toxic_marsh: number;
  uesc_base: number;
  titan_forest: number;
  spire_cliffs: number;
  blue_crater: number;
  fungal_mycelium: number;
}

export interface MarshPoolDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
  variant?: 'lagoon' | 'toxic_marsh';
}

export interface ToxicSpireDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  /** Distance (m) at which approaching player triggers thick toxic gas eruption */
  triggerRadius: number;
  /** Radius (m) of the damaging toxic gas cloud around the spire */
  gasRadius: number;
  /** Corrosive gas damage per second while unmasked inside gasRadius */
  damagePerSec: number;
  /** Visual & gas-color variant (default 'marsh'; 'fungal_mycelium' = red-fungus-infected spire in Crimson Fungal Ravine) */
  variant?: 'marsh' | 'fungal_mycelium';
  /** Entrance-barrier spires stay open & venting dense crimson miasma whenever a player approaches so early-game runners cannot sprint past before gas spreads. */
  alwaysVenting?: boolean;
}

export const TOXIC_MARSH_CENTER_X = 740;
export const TOXIC_MARSH_CENTER_Z = 175;
export const TOXIC_MARSH_RX = 425;
export const TOXIC_MARSH_RZ = 275;
export const TOXIC_MARSH_RADIUS = 425;

// Southern Ancient Titan Forest (`titan_forest`): grand expanded ~550m x 730m rainforest meshing with
// Jade Lake Forest (West) & Pale-Sand Rocky Desert (East) while framing the southern edge of central spawn!
export const TITAN_FOREST_CENTER_X = 55;
export const TITAN_FOREST_CENTER_Z = 650;
export const TITAN_FOREST_RX = 275;
export const TITAN_FOREST_RZ = 365;
export const TITAN_FOREST_RADIUS = 365;

// Western Highland Cliffs (`spire_cliffs`) + Elevated Crimson Red Forest (`red_forest`) —
// Satisfactory-inspired monumental ~50–66m Western Highland Escarpment towering sheer above spawn ground level!
// Enclosed by WESTERN_HIGHLAND_POLYGON:
// - Northern half (`spire_cliffs`): imposing sheer 52–65m Spawn-facing cliff wall, sweeping high-altitude rocky plateaus,
//   selective high-elevation Maze Canyon sector (24–30m canyon floor, 45–49m skybridges) & roaring 54m escarpment waterfalls!
// - Southern half (`red_forest`): elevated 50–66m crimson forest highland crowning the sheer cliff skyline with pink/red canopies,
//   plus winding elevated interior valleys (28–38m) that dip gracefully without ever dropping to ground level!
export const SPIRE_CLIFFS_CENTER_X = -525;
export const SPIRE_CLIFFS_CENTER_Z = -35;
export const SPIRE_CLIFFS_RADIUS = 195;

// Far-West Deep Blue Crater Lake (`blue_crater`) — nestled near the far-western edge of the 3.0 km basin:
// towering 55–66m stratified shale walls & dried ancient coral highlands plunging ~62–72m DOWN
// into a wide deep sunken sapphire crater lake (water @ y=-6.0m, bed @ -11.2m) with pale crescent sandy beaches!
export const BLUE_CRATER_CENTER_X = -1140;
export const BLUE_CRATER_CENTER_Z = -40;
export const BLUE_CRATER_RADIUS = 208;
export const BLUE_CRATER_WATER_Y = -6.0;
export const BLUE_CRATER_SHOAL_OFFSET_X = 24;
export const BLUE_CRATER_SHOAL_OFFSET_Z = 18;

// Dual SW Red Biomes:
// 1) Red Bamboo Fields (`cryo_timber` inner-SW): flat lowland crimson bamboo fields with winding Crimson River fed by a 52m Red Forest cliff waterfall!
// 2) Elevated Crimson Red Forest (`red_forest` southern Western Highland): ~50–66m elevated cliff plateaus + 28–38m highland valleys!
export const RED_FOREST_CENTER_X = -545;
export const RED_FOREST_CENTER_Z = 365;
export const RED_FOREST_RADIUS = 235;
export const RED_RIVER_WATER_Y = 0.78;

/**
 * Closed polygon outlining the monumental Western Highland Escarpment (`spire_cliffs` North + elevated `red_forest` South),
 * rigidly shifted west (`dx = -170`) to open wide breathing room around central spawn.
 */
export const WESTERN_HIGHLAND_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-855, -370], // NW Maze Cliffs lobe cresting cleanly into Dune Desert SW flank
  [-715, -350], // North-West highland ridge kissing Dune Desert southern shoulder
  [-530, -235], // Northern Maze Cliffs bluff sweeping east toward spawn escarpment
  [-380, -182], // NE escarpment corner facing Spawn / Inner NW (preserved)
  [-418, -68],  // Sheer Spawn-facing east cliff wall (north escarpment waterfall)
  [-434, 48],   // Mid-east cliff wall
  [-412, 168],  // Transition into elevated Red Forest cliff wall
  [-388, 290],  // High Red Forest cliff wall overlooking flat Red Bamboo Fields
  [-372, 415],  // SE flank kissing Jade Lake Forest's western cliff wall
  [-405, 565],  // Far-SE Red Forest highland curve
  [-565, 610],  // Far-South elevated Red Forest rim
  [-698, 495],  // Far-SW Red Forest outer rim
  [-715, 340],  // West Red Forest flank seamlessly joining new SW Maze Cliffs lobe
  [-815, 365],  // Southern rim of expanded SW Crimson-Maze Cliffs lobe
  [-965, 345],  // SW rounded bluff overlooking Red Bamboo Fields
  [-1055, 255], // Far-SW cliff headland curving beneath Blue Crater south rim
  [-1040, 155], // West-SW flank tucking under Blue Crater SE rim
  [-965, 35],   // Mid-west cliff wall kissing Blue Crater eastern rim
  [-960, -120], // NW-west flank kissing Blue Crater ENE rim
  [-955, -255], // NW corner curving east beneath Dune Desert
];

const WESTERN_HIGHLAND_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of WESTERN_HIGHLAND_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 58, maxX: maxX + 58, minZ: minZ - 58, maxZ: maxZ + 58 };
})();

function computeWesternHighlandSdfExact(x: number, z: number): number {
  const poly = WESTERN_HIGHLAND_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[j][0];
    const bz = poly[j][1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over WESTERN_HIGHLAND_BOUNDS for O(1) zero-loop highland queries
const WESTERN_HIGHLAND_SDF_GRID_SIZE = 128;
const WESTERN_HIGHLAND_SDF_INV_SPAN_X =
  (WESTERN_HIGHLAND_SDF_GRID_SIZE - 1) / (WESTERN_HIGHLAND_BOUNDS.maxX - WESTERN_HIGHLAND_BOUNDS.minX);
const WESTERN_HIGHLAND_SDF_INV_SPAN_Z =
  (WESTERN_HIGHLAND_SDF_GRID_SIZE - 1) / (WESTERN_HIGHLAND_BOUNDS.maxZ - WESTERN_HIGHLAND_BOUNDS.minZ);
const WESTERN_HIGHLAND_SDF_GRID = (() => {
  const N = WESTERN_HIGHLAND_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = WESTERN_HIGHLAND_BOUNDS.minX;
  const minZ = WESTERN_HIGHLAND_BOUNDS.minZ;
  const stepX = (WESTERN_HIGHLAND_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (WESTERN_HIGHLAND_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeWesternHighlandSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to WESTERN_HIGHLAND_POLYGON:
 * negative inside the monumental Western Highland plateau, positive outside.
 */
export function getWesternHighlandSdf(x: number, z: number): number {
  const fx = (x - WESTERN_HIGHLAND_BOUNDS.minX) * WESTERN_HIGHLAND_SDF_INV_SPAN_X;
  const fz = (z - WESTERN_HIGHLAND_BOUNDS.minZ) * WESTERN_HIGHLAND_SDF_INV_SPAN_Z;
  if (
    fx <= 0 ||
    fx >= WESTERN_HIGHLAND_SDF_GRID_SIZE - 1 ||
    fz <= 0 ||
    fz >= WESTERN_HIGHLAND_SDF_GRID_SIZE - 1
  ) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * WESTERN_HIGHLAND_SDF_GRID_SIZE + ix;
  const row1 = row0 + WESTERN_HIGHLAND_SDF_GRID_SIZE;
  const g = WESTERN_HIGHLAND_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

// Far-South-Southwest Jade Lake Forest (`lake_forest`) — expanded inward to kiss Central Spawn (NNE) between
// Crimson Red Forest (West) and Ancient Titan Forest (East), and sweeping broadly outward (SSW) toward the southern basin!
// Elongated enlarged jade-emerald valley lake (~330m x 105m), pale sandy beaches, flanking mossy cliffs,
// sweeping arched stone ribs, western cliff waterfalls, pastel pink blossom western shore & sunlit olive-lime eastern pines!
export const LAKE_FOREST_CENTER_X = -312;
export const LAKE_FOREST_CENTER_Z = 715;
export const LAKE_FOREST_RADIUS = 485;
export const LAKE_FOREST_WATER_Y = 2.0;
export const LAKE_FOREST_LAKE_HALF_LEN = 165;

export const LAKE_FOREST_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-22, 272],   // NNE shoulder kissing Central Spawn & Titan Forest NW flank
  [-145, 212],  // North edge tucked into starter_meadow outer transition (clipped cleanly by outerW)
  [-205, 192],  // NNW rim meeting Central Spawn SW arc without touching outpost_far_sw
  [-245, 275],  // Curves smoothly south of Red Bamboo Fields label & Crimson River
  [-315, 305],  // NNW corridor approach toward Red Forest escarpment
  [-415, 342],  // Tucked behind Red Forest east cliff for zero-gap seam
  [-440, 545],  // Tucked behind Red Forest SE cliff wall
  [-545, 600],  // Tucked behind Red Forest southern rim
  [-605, 720],  // Expanded western blossom-forest flank south of Red Forest
  [-625, 875],  // Broad SW forested valley flank
  [-595, 1030], // Far-SW outward forest curve
  [-520, 1135], // SW outer basin shoulder
  [-395, 1195], // South-SW outward crest (~130m inside southern mountain rim)
  [-265, 1215], // Far-South outward forest tip
  [-150, 1175], // SE outward shoulder south of Titan Forest
  [-95, 1065],  // East-SE flank curving up toward Titan Forest south end
  [-88, 960],   // Tucked cleanly into Titan Forest SW rim (47m west of tc_cliff_sw2)
  [-130, 875],  // Hugs Titan Forest west flank (clear of tc_cliff_w2)
  [-160, 785],  // Hugs Titan Forest west flank (clear of tc_cliff_w1)
  [-170, 650],  // Hugs Titan Forest west rim (clear of tc_13)
  [-160, 515],  // Hugs Titan Forest west rim (clear of tc_08)
  [-132, 445],  // Hugs Titan Forest NW flank (clear of tc_04)
  [-58, 358],   // Closes seamlessly onto Titan Forest NW shoulder (clear of tc_01)
];

const LAKE_FOREST_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of LAKE_FOREST_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 54, maxX: maxX + 54, minZ: minZ - 54, maxZ: maxZ + 54 };
})();

function computeLakeForestSdfExact(x: number, z: number): number {
  const poly = LAKE_FOREST_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[j][0];
    const bz = poly[j][1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over LAKE_FOREST_BOUNDS for O(1) zero-loop Lake Forest queries
const LAKE_FOREST_SDF_GRID_SIZE = 128;
const LAKE_FOREST_SDF_INV_SPAN_X =
  (LAKE_FOREST_SDF_GRID_SIZE - 1) / (LAKE_FOREST_BOUNDS.maxX - LAKE_FOREST_BOUNDS.minX);
const LAKE_FOREST_SDF_INV_SPAN_Z =
  (LAKE_FOREST_SDF_GRID_SIZE - 1) / (LAKE_FOREST_BOUNDS.maxZ - LAKE_FOREST_BOUNDS.minZ);
const LAKE_FOREST_SDF_GRID = (() => {
  const N = LAKE_FOREST_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = LAKE_FOREST_BOUNDS.minX;
  const minZ = LAKE_FOREST_BOUNDS.minZ;
  const stepX = (LAKE_FOREST_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (LAKE_FOREST_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeLakeForestSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to LAKE_FOREST_POLYGON:
 * negative inside the expanded Jade Lake Forest valley, positive outside.
 */
export function getLakeForestSdf(x: number, z: number): number {
  const fx = (x - LAKE_FOREST_BOUNDS.minX) * LAKE_FOREST_SDF_INV_SPAN_X;
  const fz = (z - LAKE_FOREST_BOUNDS.minZ) * LAKE_FOREST_SDF_INV_SPAN_Z;
  if (
    fx <= 0 ||
    fx >= LAKE_FOREST_SDF_GRID_SIZE - 1 ||
    fz <= 0 ||
    fz >= LAKE_FOREST_SDF_GRID_SIZE - 1
  ) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * LAKE_FOREST_SDF_GRID_SIZE + ix;
  const row1 = row0 + LAKE_FOREST_SDF_GRID_SIZE;
  const g = LAKE_FOREST_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

// Northeast Tropical Coral Archipelago Coastline (`coral_coast`) — opens the NE outer mountain rim
// into an endless turquoise ocean extending far past the map boundary! Features sandy blue-palm islands,
// shallow cobalt-veined coral channels, mossy coastal sea-stacks & a colossal mossy waterfall stone arch!
export const CORAL_COAST_CENTER_X = 560;
export const CORAL_COAST_CENTER_Z = -520;
export const CORAL_COAST_RADIUS = 345;
export const CORAL_COAST_WATER_Y = 0.65;

export interface CoastIslandDef {
  id: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  rotY: number;
  /** Peak elevation above seabed (m); low sandy palm islets (~2.2–4.2m) vs elevated headland terraces (~12–18m) */
  peakY: number;
  kind: 'sand_islet' | 'jungle_cay' | 'cliff_headland';
}

export interface CoastSeaStackDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Flared anvil sea-stack silhouette vs. multi-tiered terraced coastal rock spire */
  style?: 'anvil' | 'terraced';
}

export interface SpireCoastPillarDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Sculpted Satisfactory Spire Coast silhouettes matching reference images */
  style: 'anvil_stack' | 'terraced_spire' | 'twin_crag' | 'mushroom_bluff';
}

export interface SpireCoastArchDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  archHeight: number;
  archSpan: number;
  hasWaterfall?: boolean;
  waterfallWidth?: number;
}

export interface SpireCoastRibDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  peakY: number;
  radius: number;
}

export const COAST_WATERFALL_ARCH = {
  x: 332,
  z: -312,
  /** Facing Northeast (+X, -Z) so the roaring arch waterfall pours directly into the turquoise sandy archipelago! */
  rotY: Math.PI * 0.75,
  archHeight: 50.0,
  archSpan: 26.0,
  waterfallWidth: 10.6,
} as const;

export const SPIRE_COAST_RIM_CENTER_X = 650;
export const SPIRE_COAST_RIM_CENTER_Z = -580;

/**
 * Custom coastal surround polygon wrapping the West (NW arm east of UESC Base) and South/Southeast
 * flanks of the expanded Coral Coast out to the 3.0 km NE ocean rim — sculpted into dramatic terraced
 * rock spires, mossy sea-stack bluffs, natural stone arches & sweeping overhead stone ribs!
 */
export const COAST_SPIRE_RIM_POLYGON: ReadonlyArray<readonly [number, number]> = [
  // Ocean-facing coastline wrapping far-north NW arm -> inner bay -> far-east SE arm (out to r ≈ 1375m)
  [355, -1315], // Far-North tip of NW Spire Arm along outer northern ocean rim
  [485, -1245], // Far-North sea cliff cape overlooking outer archipelago
  [445, -1065], // Outer-NW bay headland
  [375, -895],  // Mid-NW coastal spire bluff
  [315, -720],  // Mid-inner NW coastal headland
  [245, -560],  // West shoreline of inner Coral Coast
  [275, -420],  // Inner coastal bend toward Waterfall Arch
  [342, -310],  // Behind Grand Waterfall Arch (332, -312)
  [462, -262],  // South shore behind ci_head_s (cleanly south of inner Coral Coast oil nodes!)
  [610, -236],  // Inner-SE bay coastal cliffline
  [795, -260],  // Mid-SE sweeping coastal headland
  [990, -310],  // Mid-outer SE spire cape
  [1185, -368], // Outer-SE coastal bluff overlooking frontier atolls
  [1235, -355], // Far-East coastal headland overlooking the Rocky Desert river estuary
  // Inland return flank staying cleanly clear of UESC Base, Blighted Toxic Marsh & Rocky Desert
  [1225, -215], // Far-East eastern cliff flank framing the coastal desert valley
  [1140, -135], // Outer-SE inland spire shoulder
  [910, -68],   // Mid-SE inland bluff shoulder
  [705, -18],   // Inner-SE inland rim edge
  [646, 10],    // SE rounded corner cleanly north of Rocky Desert
  [524, 12],    // Southern wing belly
  [420, -30],   // Cleanly north-east of central-east corridor
  [368, -142],  // Inner SE coastal bluff edge (pulled back from central spawn)
  [255, -285],  // Elbow turning west cleanly clear of central spawn
  [112, -315],  // SW foot of NW Spire Arm (pulled north away from central spawn)
  [88, -365],   // West edge running north just east of UESC Sector 07 Base
  [96, -535],   // Upper inner west edge south of UESC Sector 07
  [148, -675],  // Cleanly east of UESC Sector 07 northern apron (x <= 124)
  [195, -860],  // Mid-NW inland shoulder
  [265, -1085], // Outer-NW inland shoulder
  [315, -1265], // Back to far-north tip
];

const COAST_SPIRE_RIM_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of COAST_SPIRE_RIM_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 35, maxX: maxX + 35, minZ: minZ - 35, maxZ: maxZ + 35 };
})();

function computeCoastSpireRimSdfExact(x: number, z: number): number {
  const poly = COAST_SPIRE_RIM_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[j][0];
    const bz = poly[j][1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over COAST_SPIRE_RIM_BOUNDS for O(1) zero-loop NE queries
const COAST_SPIRE_RIM_SDF_GRID_SIZE = 128;
const COAST_SPIRE_RIM_SDF_INV_SPAN_X =
  (COAST_SPIRE_RIM_SDF_GRID_SIZE - 1) / (COAST_SPIRE_RIM_BOUNDS.maxX - COAST_SPIRE_RIM_BOUNDS.minX);
const COAST_SPIRE_RIM_SDF_INV_SPAN_Z =
  (COAST_SPIRE_RIM_SDF_GRID_SIZE - 1) / (COAST_SPIRE_RIM_BOUNDS.maxZ - COAST_SPIRE_RIM_BOUNDS.minZ);
const COAST_SPIRE_RIM_SDF_GRID = (() => {
  const N = COAST_SPIRE_RIM_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = COAST_SPIRE_RIM_BOUNDS.minX;
  const minZ = COAST_SPIRE_RIM_BOUNDS.minZ;
  const stepX = (COAST_SPIRE_RIM_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (COAST_SPIRE_RIM_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeCoastSpireRimSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to COAST_SPIRE_RIM_POLYGON:
 * negative inside the Spire Coast rock-spire surround, positive outside.
 */
export function getCoastSpireRimSdf(x: number, z: number): number {
  const fx = (x - COAST_SPIRE_RIM_BOUNDS.minX) * COAST_SPIRE_RIM_SDF_INV_SPAN_X;
  const fz = (z - COAST_SPIRE_RIM_BOUNDS.minZ) * COAST_SPIRE_RIM_SDF_INV_SPAN_Z;
  if (
    fx <= 0 ||
    fx >= COAST_SPIRE_RIM_SDF_GRID_SIZE - 1 ||
    fz <= 0 ||
    fz >= COAST_SPIRE_RIM_SDF_GRID_SIZE - 1
  ) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * COAST_SPIRE_RIM_SDF_GRID_SIZE + ix;
  const row1 = row0 + COAST_SPIRE_RIM_SDF_GRID_SIZE;
  const g = COAST_SPIRE_RIM_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

/** Smooth 0..1 mask inside the Spire Coast rock-spire surround surrounding Coral Coast. */
export function getCoastSpireRimMask(x: number, z: number): number {
  const sdf = getCoastSpireRimSdf(x, z);
  if (sdf > 28) return 0;
  return 1 - smoothstep(-16, 22, sdf);
}

// Inland-NE Dune Forest (`dune_forest`) — fills the corridor between Spire Coral Coast (East/NE) and UESC Base (West):
// wind-swept pale cream sand dunes touching the Coral Coast transitioning smoothly inland into stepped grey
// limestone cliff ledges, winding sandy washes, sunlit sage meadows & dense emerald + apricot-orange forest!
export const DUNE_FOREST_CENTER_X = 95;
export const DUNE_FOREST_CENTER_Z = -425;
export const DUNE_FOREST_RX = 135;
export const DUNE_FOREST_RZ = 145;

export const DUNE_FOREST_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [15, -250],    // South edge tucked cleanly into Central Spawn north transition (clipped by outerW)
  [125, -268],   // SE shoulder curving north of Central Spawn toward Spire Coast SW bend
  [205, -325],   // SE bay tucking into inner Spire Coast SW toe
  [188, -408],   // Eastern dune flank hugging Spire Coast inner NW arm (preserves ?spawn=dune_coast & dfo_7..10)
  [145, -485],   // Mid-south coastal shoulder hugging Spire Coast NW arm
  [138, -565],   // Coastal waist hugging [96, -535] -> [148, -675] Spire Coast rim
  [172, -675],   // Mid-corridor coastal dune flank hugging [148, -675]
  [202, -780],   // Mid-north coastal dune flank
  [224, -890],   // Upper-mid coastal dune flank hugging [195, -860]
  [256, -1005],  // Far-north coastal dune flank sweeping NNE
  [268, -1065],  // Far-NE corner tucked cleanly into Spire Coast NW shoulder [265, -1085]
  [232, -1086],  // Meets new NE Fungal Craggy Cliff foot SE of UESC Sector 07
  [172, -1042],  // Sweeps SW along sunlit foot of new Fungal Craggy Cliff
  [96, -1012],   // Mid-NE foot of Fungal Craggy Cliff
  [20, -972],    // Curves south along Fungal Craggy Cliff shoulder
  [-36, -908],   // Rejoins upper-west Dune Forest border cleanly east of cliff
  [-54, -840],   // Upper-west terraced forest border
  [-52, -730],   // Frames the sunlit mouth of the Scary Valley Entrance
  [-48, -590],   // Lower-mid west rocky ridge border
  [-56, -465],   // Preserves existing western Dune Forest outcrops (dfo_4, ?spawn=dune_forest)
  [-45, -355],   // SW forest flank
  [-28, -278],   // Closes onto Central Spawn north rim
];

const DUNE_FOREST_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of DUNE_FOREST_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 54, maxX: maxX + 54, minZ: minZ - 54, maxZ: maxZ + 54 };
})();

function computeDuneForestSdfExact(x: number, z: number): number {
  const poly = DUNE_FOREST_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[j][0];
    const bz = poly[j][1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over DUNE_FOREST_BOUNDS for O(1) zero-loop Dune Forest queries
const DUNE_FOREST_SDF_GRID_SIZE = 128;
const DUNE_FOREST_SDF_INV_SPAN_X =
  (DUNE_FOREST_SDF_GRID_SIZE - 1) / (DUNE_FOREST_BOUNDS.maxX - DUNE_FOREST_BOUNDS.minX);
const DUNE_FOREST_SDF_INV_SPAN_Z =
  (DUNE_FOREST_SDF_GRID_SIZE - 1) / (DUNE_FOREST_BOUNDS.maxZ - DUNE_FOREST_BOUNDS.minZ);
const DUNE_FOREST_SDF_GRID = (() => {
  const N = DUNE_FOREST_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = DUNE_FOREST_BOUNDS.minX;
  const minZ = DUNE_FOREST_BOUNDS.minZ;
  const stepX = (DUNE_FOREST_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (DUNE_FOREST_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeDuneForestSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to DUNE_FOREST_POLYGON:
 * negative inside the expanded northern Sunlit Dune Forest corridor, positive outside.
 */
export function getDuneForestSdf(x: number, z: number): number {
  const fx = (x - DUNE_FOREST_BOUNDS.minX) * DUNE_FOREST_SDF_INV_SPAN_X;
  const fz = (z - DUNE_FOREST_BOUNDS.minZ) * DUNE_FOREST_SDF_INV_SPAN_Z;
  if (
    fx <= 0 ||
    fx >= DUNE_FOREST_SDF_GRID_SIZE - 1 ||
    fz <= 0 ||
    fz >= DUNE_FOREST_SDF_GRID_SIZE - 1
  ) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * DUNE_FOREST_SDF_GRID_SIZE + ix;
  const row1 = row0 + DUNE_FOREST_SDF_GRID_SIZE;
  const g = DUNE_FOREST_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

export interface DuneForestOutcropDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Flat-topped fractured limestone crag vs. lower wind-carved dune boulder outcrop */
  kind: 'cliff_crag' | 'dune_rock';
}

// Northwest Terracotta Dune Desert (`dune_desert`) — vast sweeping burnt-orange/copper barchan sand dunes
// weighted toward the outer NW edge of the world, framed by colossal arched terracotta sandstone mesas on the
// horizon, chunky fractured sandstone crags & bedrock shelves, banded violet-gold trumpet palms & perforated white pods!
export const DUNE_DESERT_CENTER_X = -590;
export const DUNE_DESERT_CENTER_Z = -565;
export const DUNE_DESERT_RADIUS = 305;

export const DUNE_DESERT_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-455, -280],   // SE shoulder hugging Maze Cliffs north rim (clear of BASALT RIDGE -340,-320)
  [-365, -350],   // SE curve clear of BASALT RIDGE
  [-295, -455],   // East-SE shoulder of existing Dune Desert core
  [-292, -580],   // Eastern crest of existing Dune Desert core
  [-355, -700],   // NE shoulder sweeping diagonally NW
  [-465, -830],   // Mid-NE diagonal flank
  [-595, -965],   // Upper-NE diagonal flank
  [-735, -1095],  // Far-North diagonal approach toward NW mountain rim
  [-865, -1185],  // North apex tucked into NW mountain rim (r = 1467m)
  [-1035, -1045], // Outer NW mountain rim arc (r = 1471m)
  [-1195, -845],  // Outer NW mountain rim arc (r = 1464m)
  [-1325, -605],  // Outer WNW mountain rim arc (r = 1457m)
  [-1415, -335],  // Far-West outer rim NW of Blue Crater (r = 1454m)
  [-1435, -55],   // Far-West tip filling wedge between Blue Crater & W mountain rim (r = 1436m)
  [-1295, -60],   // Tucked cleanly behind Blue Crater WNW rim
  [-1130, -175],  // Tucked cleanly behind Blue Crater north rim
  [-975, -180],   // Tucked cleanly behind Blue Crater/Maze Cliffs saddle
  [-835, -335],   // Tucked cleanly behind Maze Cliffs NW ridge
  [-695, -315],   // Tucked cleanly behind Maze Cliffs north shoulder
  [-565, -235],   // Tucked cleanly behind Maze Cliffs NE ridge for zero-gap seam
];

const DUNE_DESERT_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of DUNE_DESERT_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 54, maxX: maxX + 54, minZ: minZ - 54, maxZ: maxZ + 54 };
})();

function computeDuneDesertSdfExact(x: number, z: number): number {
  const poly = DUNE_DESERT_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[j][0];
    const bz = poly[j][1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over DUNE_DESERT_BOUNDS for O(1) zero-loop NW Dune Desert queries
const DUNE_DESERT_SDF_GRID_SIZE = 128;
const DUNE_DESERT_SDF_INV_SPAN_X =
  (DUNE_DESERT_SDF_GRID_SIZE - 1) / (DUNE_DESERT_BOUNDS.maxX - DUNE_DESERT_BOUNDS.minX);
const DUNE_DESERT_SDF_INV_SPAN_Z =
  (DUNE_DESERT_SDF_GRID_SIZE - 1) / (DUNE_DESERT_BOUNDS.maxZ - DUNE_DESERT_BOUNDS.minZ);
const DUNE_DESERT_SDF_GRID = (() => {
  const N = DUNE_DESERT_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = DUNE_DESERT_BOUNDS.minX;
  const minZ = DUNE_DESERT_BOUNDS.minZ;
  const stepX = (DUNE_DESERT_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (DUNE_DESERT_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeDuneDesertSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to DUNE_DESERT_POLYGON:
 * negative inside the expanded NW Terracotta Dune Desert, positive outside.
 */
export function getDuneDesertSdf(x: number, z: number): number {
  const fx = (x - DUNE_DESERT_BOUNDS.minX) * DUNE_DESERT_SDF_INV_SPAN_X;
  const fz = (z - DUNE_DESERT_BOUNDS.minZ) * DUNE_DESERT_SDF_INV_SPAN_Z;
  if (
    fx <= 0 ||
    fx >= DUNE_DESERT_SDF_GRID_SIZE - 1 ||
    fz <= 0 ||
    fz >= DUNE_DESERT_SDF_GRID_SIZE - 1
  ) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * DUNE_DESERT_SDF_GRID_SIZE + ix;
  const row1 = row0 + DUNE_DESERT_SDF_GRID_SIZE;
  const g = DUNE_DESERT_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

export interface DesertMesaArchDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Number of colossal sweeping thin stone arch ribs soaring over the tiered sandstone mesa (1 or 2) */
  archCount: 1 | 2;
}

export interface DesertRockOutcropDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Chunky fractured sandstone boulder crag vs. low flat cracked desert bedrock shelf */
  kind: 'sandstone_crag' | 'rock_slab';
}

// Southeast Pale-Sand Rocky Desert (`rocky_desert`) — sunlit pale cream-blush sand plains & stepped cool blue-grey
// rocky ledges cut by winding cerulean desert streams emptying through an eastern corridor into Coral Coast!
export const ROCKY_DESERT_CENTER_X = 560;
export const ROCKY_DESERT_CENTER_Z = 650;
export const ROCKY_DESERT_RADIUS = 305;
export const ROCKY_RIVER_WATER_Y = 1.15;

/**
 * Sweeping Southeast-to-Northeast Pale-Sand Rocky Desert expansion polygon:
 * arcs south/southeast of the core desert, winds behind (east of) Blighted Gas Marsh along
 * the eastern mountain rim, and connects directly to Spire Coral Coast at the river estuary.
 */
export const ROCKY_DESERT_EAST_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [430, 885],   // Blends smoothly out of southern core Rocky Desert (east of Titan Forest rim)
  [565, 1005],  // Sweeps south below original Rocky Desert core
  [765, 1095],  // Curves deeply SE along inside foot of SE mountain rim
  [990, 1030],  // Hugs SE outer mountain rim foothills
  [1195, 815],  // Sweeps NE along ESE outer mountain rim
  [1340, 540],  // Follows eastern outer mountain rim
  [1420, 225],  // Runs due north behind Blighted Gas Marsh
  [1445, -85],  // Continues north along eastern outer mountain rim
  [1445, -350], // Reaches ENE headland meeting Coral Coast bay
  [1385, -485], // Connects directly onto eastern Coral Coast shoreline
  [1280, -495], // Merges straight into Coral Coast river estuary bay
  [1210, -425], // Meets tapered Spire Coast SE Wing coastal cape
  [1140, -155], // Tucks cleanly under Spire Coast SE Wing eastern flank (0 gap)
  [990, -85],   // Tucks cleanly under NE flank of Blighted Marsh (0 gap)
  [1065, 165],  // Tucks cleanly under eastern belly of Blighted Marsh (0 gap)
  [940, 320],   // Tucks cleanly under SE shoulder of Blighted Marsh (0 gap)
  [750, 405],   // Rejoins NE flank of core Rocky Desert circle
  [600, 620],   // Solid interior anchor inside core Rocky Desert circle
];

const ROCKY_DESERT_EAST_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of ROCKY_DESERT_EAST_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 55, maxX: maxX + 55, minZ: minZ - 55, maxZ: maxZ + 55 };
})();

// Pre-packed contiguous Float64Array of edges ([ax, az, bx, bz, abx, abz, invLenSq]) for zero-deopt SDF evaluation
const ROCKY_EAST_EDGE_DATA = (() => {
  const n = ROCKY_DESERT_EAST_POLYGON.length;
  const arr = new Float64Array(n * 7);
  let o = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ROCKY_DESERT_EAST_POLYGON[i][0];
    const az = ROCKY_DESERT_EAST_POLYGON[i][1];
    const bx = ROCKY_DESERT_EAST_POLYGON[j][0];
    const bz = ROCKY_DESERT_EAST_POLYGON[j][1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    arr[o++] = ax;
    arr[o++] = az;
    arr[o++] = bx;
    arr[o++] = bz;
    arr[o++] = abx;
    arr[o++] = abz;
    arr[o++] = lenSq > 1e-6 ? 1 / lenSq : 0;
  }
  return arr;
})();

function computeRockyDesertEastSdfExact(x: number, z: number): number {
  const edges = ROCKY_EAST_EDGE_DATA;
  let inside = false;
  let minDistSq = Infinity;
  for (let o = 0; o < edges.length; o += 7) {
    const ax = edges[o];
    const az = edges[o + 1];
    const bx = edges[o + 2];
    const bz = edges[o + 3];
    const abx = edges[o + 4];
    const abz = edges[o + 5];
    const invLenSq = edges[o + 6];
    if ((az > z) !== (bz > z) && x < (abx * (z - az)) / abz + ax) {
      inside = !inside;
    }
    let t = ((x - ax) * abx + (z - az) * abz) * invLenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = x - (ax + abx * t);
    const dz = z - (az + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over ROCKY_DESERT_EAST_BOUNDS for O(1) zero-loop queries
const ROCKY_EAST_SDF_GRID_SIZE = 128;
const ROCKY_EAST_SDF_INV_SPAN_X =
  (ROCKY_EAST_SDF_GRID_SIZE - 1) / (ROCKY_DESERT_EAST_BOUNDS.maxX - ROCKY_DESERT_EAST_BOUNDS.minX);
const ROCKY_EAST_SDF_INV_SPAN_Z =
  (ROCKY_EAST_SDF_GRID_SIZE - 1) / (ROCKY_DESERT_EAST_BOUNDS.maxZ - ROCKY_DESERT_EAST_BOUNDS.minZ);
const ROCKY_EAST_SDF_GRID = (() => {
  const N = ROCKY_EAST_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = ROCKY_DESERT_EAST_BOUNDS.minX;
  const minZ = ROCKY_DESERT_EAST_BOUNDS.minZ;
  const stepX = (ROCKY_DESERT_EAST_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (ROCKY_DESERT_EAST_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeRockyDesertEastSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to ROCKY_DESERT_EAST_POLYGON:
 * negative inside the expanded eastern Rocky Desert corridor, positive outside.
 */
export function getRockyDesertEastSdf(x: number, z: number): number {
  const fx = (x - ROCKY_DESERT_EAST_BOUNDS.minX) * ROCKY_EAST_SDF_INV_SPAN_X;
  const fz = (z - ROCKY_DESERT_EAST_BOUNDS.minZ) * ROCKY_EAST_SDF_INV_SPAN_Z;
  if (fx <= 0 || fx >= ROCKY_EAST_SDF_GRID_SIZE - 1 || fz <= 0 || fz >= ROCKY_EAST_SDF_GRID_SIZE - 1) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * ROCKY_EAST_SDF_GRID_SIZE + ix;
  const row1 = row0 + ROCKY_EAST_SDF_GRID_SIZE;
  const g = ROCKY_EAST_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

function evalRockyDesertEastRawWeight(x: number, z: number): number {
  if (
    x < ROCKY_DESERT_EAST_BOUNDS.minX ||
    x > ROCKY_DESERT_EAST_BOUNDS.maxX ||
    z < ROCKY_DESERT_EAST_BOUNDS.minZ ||
    z > ROCKY_DESERT_EAST_BOUNDS.maxZ
  ) {
    return 0;
  }
  const sdf = getRockyDesertEastSdf(x, z);
  if (sdf > 52) return 0;
  const warp = 12 * Math.sin(x * 0.017 + z * 0.015) + 7.5 * Math.cos(x * 0.025 - z * 0.021);
  return 1 - smoothstep(-14, 24, sdf + warp);
}

export interface RockyDesertOutcropDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Stepped riverside grey rock shelf vs. angular weathered blue-grey granite river boulder vs. tall desert mesa */
  kind: 'rock_ledge' | 'river_boulder' | 'desert_butte';
}

// North-Northwest Crimson Fungal Ravine (`fungal_mycelium`) — nestled cleanly between Terracotta Dune Desert (SW),
// UESC Sector 07 (NE), Sunlit Dune Forest (East), Northern Outer Rim (North) & Emerald Landing Valley (South):
// glowing crimson fungal grass carpet & white micro-spore flecks, towering white-to-crimson spiked alien fungal
// spire groves draped in lacy chalk-white mycelium root webs, wet dark obsidian basalt monoliths, tangled charcoal
// briar scrub, gnarled jet-black dead trees, winding glossy dark ravine trails & moody violet-slate spore mist!
export const FUNGAL_MYCELIUM_CENTER_X = -325;
export const FUNGAL_MYCELIUM_CENTER_Z = -860;
export const FUNGAL_MYCELIUM_RADIUS = 560;

export const FUNGAL_MYCELIUM_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-45, -270],    // South apex tucked behind Dune Forest SW edge (frames Spawn Entry Canyon mouth!)
  [-18, -365],    // East flank tucked cleanly behind Dune Forest western border (zero sliver gap)
  [-24, -475],
  [-16, -595],
  [-8, -720],
  [-18, -845],
  [38, -922],    // Sweeps NE tucked cleanly behind trimmed Dune Forest NW border (zero sliver gap)
  [112, -976],
  [188, -1012],  // Cleanly SE of UESC coolant node (172, -1088)
  [248, -1088],  // Meets Spire Coast NW arm flank SE of UESC Sector 07
  [244, -1205],  // Runs north cleanly east of UESC Sector 07 (x <= 124) & west of Spire Coast NW arm
  [238, -1330],  // Continues north along eastern fungal craggy rim
  [218, -1455],  // Ties into northern outer mountain rim NE of UESC Sector 07 (r = 1471m)
  [65, -1475],   // Northern mountain rim directly north of UESC Sector 07 (r = 1476m)
  [-175, -1455], // Northern mountain rim arc west of UESC (r = 1465m)
  [-375, -1425],  // NNW rim (r = 1473m)
  [-585, -1355],  // NNW rim (r = 1476m)
  [-785, -1255],  // NW rim meeting Dune Desert north apex (r = 1480m)
  [-875, -1160],  // SW diagonal tucked cleanly behind Dune Desert NE border (zero sliver gap)
  [-750, -1075],
  [-615, -945],
  [-485, -815],
  [-375, -685],
  [-315, -570],
  [-310, -455],
  [-225, -365],   // Sweeps SE toward Landing Valley NNW edge (preserves BASALT RIDGE -340,-320 intact!)
  [-145, -268],   // Closes cleanly around the Spawn Entry Canyon mouth!
];

const FUNGAL_MYCELIUM_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of FUNGAL_MYCELIUM_POLYGON) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 54, maxX: maxX + 54, minZ: minZ - 54, maxZ: maxZ + 54 };
})();

function computeFungalMyceliumSdfExact(x: number, z: number): number {
  const poly = FUNGAL_MYCELIUM_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = poly[i][0];
    const az = poly[i][1];
    const bx = poly[j][0];
    const bz = poly[j][1];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const d = Math.sqrt(minDistSq);
  return inside ? -d : d;
}

// Precomputed 128x128 (64 KB) bilinear SDF LUT over FUNGAL_MYCELIUM_BOUNDS for O(1) zero-loop queries
const FUNGAL_MYCELIUM_SDF_GRID_SIZE = 128;
const FUNGAL_MYCELIUM_SDF_INV_SPAN_X =
  (FUNGAL_MYCELIUM_SDF_GRID_SIZE - 1) / (FUNGAL_MYCELIUM_BOUNDS.maxX - FUNGAL_MYCELIUM_BOUNDS.minX);
const FUNGAL_MYCELIUM_SDF_INV_SPAN_Z =
  (FUNGAL_MYCELIUM_SDF_GRID_SIZE - 1) / (FUNGAL_MYCELIUM_BOUNDS.maxZ - FUNGAL_MYCELIUM_BOUNDS.minZ);
const FUNGAL_MYCELIUM_SDF_GRID = (() => {
  const N = FUNGAL_MYCELIUM_SDF_GRID_SIZE;
  const grid = new Float32Array(N * N);
  const minX = FUNGAL_MYCELIUM_BOUNDS.minX;
  const minZ = FUNGAL_MYCELIUM_BOUNDS.minZ;
  const stepX = (FUNGAL_MYCELIUM_BOUNDS.maxX - minX) / (N - 1);
  const stepZ = (FUNGAL_MYCELIUM_BOUNDS.maxZ - minZ) / (N - 1);
  for (let iz = 0; iz < N; iz++) {
    const gz = minZ + iz * stepZ;
    const row = iz * N;
    for (let ix = 0; ix < N; ix++) {
      grid[row + ix] = computeFungalMyceliumSdfExact(minX + ix * stepX, gz);
    }
  }
  return grid;
})();

/**
 * Fast O(1) bilinear-interpolated signed distance to FUNGAL_MYCELIUM_POLYGON:
 * negative inside the NNW Crimson Fungal Ravine, positive outside.
 */
export function getFungalMyceliumSdf(x: number, z: number): number {
  const fx = (x - FUNGAL_MYCELIUM_BOUNDS.minX) * FUNGAL_MYCELIUM_SDF_INV_SPAN_X;
  const fz = (z - FUNGAL_MYCELIUM_BOUNDS.minZ) * FUNGAL_MYCELIUM_SDF_INV_SPAN_Z;
  if (
    fx <= 0 ||
    fx >= FUNGAL_MYCELIUM_SDF_GRID_SIZE - 1 ||
    fz <= 0 ||
    fz >= FUNGAL_MYCELIUM_SDF_GRID_SIZE - 1
  ) {
    return 999;
  }
  const ix = fx | 0;
  const iz = fz | 0;
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * FUNGAL_MYCELIUM_SDF_GRID_SIZE + ix;
  const row1 = row0 + FUNGAL_MYCELIUM_SDF_GRID_SIZE;
  const g = FUNGAL_MYCELIUM_SDF_GRID;
  const a = g[row0] + (g[row0 + 1] - g[row0]) * tx;
  const b = g[row1] + (g[row1 + 1] - g[row1]) * tx;
  return a + (b - a) * tz;
}

/**
 * Smooth 0..1 mask of winding wet dark obsidian-basalt ravine trails cutting through
 * the glowing crimson fungal grass carpet (main NNW ravine, Scary Valley exit link & NE spur around UESC Sector 07).
 */
export function getFungalWetTrailMask(x: number, z: number): number {
  if (x > 260 || z > -240 || z < -1465) return 0;
  const zOff = z + 700;
  const mainAxisX = -238 + zOff * 0.35 + 34 * Math.sin(zOff * 0.011) + 11 * Math.cos(zOff * 0.027);
  const dMain = Math.abs(x - mainAxisX);
  let mask = 1 - smoothstep(4.2, 11.2, dMain);

  // Connecting dark trail linking the Dune Forest Scary Valley exit (-168, -924) west into the main ravine trail (-322, -910)
  if (x > -335 && x < -152 && z > -956 && z < -884) {
    const t = Math.max(0, Math.min(1, (x + 328) / 165));
    const linkZ = -912 - t * 12 + 8 * Math.sin(t * Math.PI * 1.5);
    const dLink = Math.abs(z - linkZ);
    const linkFade = smoothstep(-335, -315, x) * (1 - smoothstep(-168, -152, x));
    const linkM = (1 - smoothstep(3.6, 9.6, dLink)) * linkFade;
    if (linkM > mask) mask = linkM;
  }

  // Branching NE ravine spur connecting mid-ravine (-335, -900) up toward UESC Sector 07 west approach (-145, -1160)
  if (z < -840 && z > -1240) {
    const t = Math.max(0, Math.min(1, (-z - 880) / 290));
    const spurX = -330 + t * 185 + 16 * Math.sin(t * Math.PI * 2.1);
    const dSpur = Math.abs(x - spurX);
    const spurFade = smoothstep(-840, -900, z) * (1 - smoothstep(-1150, -1230, z));
    const spurM = (1 - smoothstep(3.6, 9.8, dSpur)) * spurFade;
    if (spurM > mask) mask = spurM;
  }

  // Southern-to-Eastern spur winding south of UESC Sector 07 (-140, -1095) -> (70, -1080) -> (165, -1165)
  if (x > -155 && x < 185 && z < -1045 && z > -1210) {
    const t = Math.max(0, Math.min(1, (x + 145) / 315));
    const eastSpurZ = -1095 + 16 * Math.sin(t * Math.PI) - Math.max(0, t - 0.65) * 240;
    const dEast = Math.abs(z - eastSpurZ);
    const eastFade = smoothstep(-155, -130, x) * (1 - smoothstep(160, 182, x));
    const eastM = (1 - smoothstep(3.4, 9.2, dEast)) * eastFade;
    if (eastM > mask) mask = eastM;
  }
  return mask;
}

interface CompiledPolyline {
  pts: ReadonlyArray<readonly [number, number]>;
  segNx: Float64Array;
  segNz: Float64Array;
  vertNx: Float64Array;
  vertNz: Float64Array;
  segLen: Float64Array;
  cumLen: Float64Array;
  totalLen: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function compilePolyline(pts: ReadonlyArray<readonly [number, number]>, pad: number): CompiledPolyline {
  const n = pts.length;
  const segCount = n - 1;
  const segNx = new Float64Array(segCount);
  const segNz = new Float64Array(segCount);
  const segLen = new Float64Array(segCount);
  const cumLen = new Float64Array(n);
  const vertNx = new Float64Array(n);
  const vertNz = new Float64Array(n);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let acc = 0;

  for (let i = 0; i < n; i++) {
    const [px, pz] = pts[i];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
    cumLen[i] = acc;
    if (i < segCount) {
      const dx = pts[i + 1][0] - px;
      const dz = pts[i + 1][1] - pz;
      const len = Math.hypot(dx, dz) || 1;
      segLen[i] = len;
      // Left-hand unit normal: (dz, -dx) / len
      segNx[i] = dz / len;
      segNz[i] = -dx / len;
      acc += len;
    }
  }
  for (let i = 0; i < n; i++) {
    let nx = 0;
    let nz = 0;
    if (i > 0) {
      nx += segNx[i - 1];
      nz += segNz[i - 1];
    }
    if (i < segCount) {
      nx += segNx[i];
      nz += segNz[i];
    }
    const nLen = Math.hypot(nx, nz) || 1;
    vertNx[i] = nx / nLen;
    vertNz[i] = nz / nLen;
  }
  return {
    pts,
    segNx,
    segNz,
    vertNx,
    vertNz,
    segLen,
    cumLen,
    totalLen: acc || 1,
    minX: minX - pad,
    maxX: maxX + pad,
    minZ: minZ - pad,
    maxZ: maxZ + pad,
  };
}

interface PolylineQueryOut {
  dist: number;
  signedDist: number;
  totalT: number;
  closestZ: number;
}

const fungalPolyScratch: PolylineQueryOut = { dist: 999, signedDist: 999, totalT: 0, closestZ: 0 };

function queryCompiledPolyline(x: number, z: number, poly: CompiledPolyline, out: PolylineQueryOut): PolylineQueryOut {
  const pts = poly.pts;
  const segCount = pts.length - 1;
  let bestDistSq = Infinity;
  let bestSignDot = 1;
  let bestAlong = 0;
  let bestZ = z;

  for (let i = 0; i < segCount; i++) {
    const ax = pts[i][0];
    const az = pts[i][1];
    const bx = pts[i + 1][0];
    const bz = pts[i + 1][1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = lenSq > 1e-6 ? ((x - ax) * abx + (z - az) * abz) / lenSq : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      if (t <= 0.0001) {
        bestSignDot = dx * poly.vertNx[i] + dz * poly.vertNz[i];
      } else if (t >= 0.9999) {
        bestSignDot = dx * poly.vertNx[i + 1] + dz * poly.vertNz[i + 1];
      } else {
        bestSignDot = dx * poly.segNx[i] + dz * poly.segNz[i];
      }
      bestAlong = poly.cumLen[i] + t * poly.segLen[i];
      bestZ = pz;
    }
  }
  const dist = Math.sqrt(bestDistSq);
  out.dist = dist;
  out.signedDist = bestSignDot >= 0 ? dist : -dist;
  out.totalT = bestAlong / poly.totalLen;
  out.closestZ = bestZ;
  return out;
}

// 1) Western Border Cliff + Parallel Deep Border Canyon along almost the entire `dune_desert <-> fungal_mycelium` seam
const FUNGAL_WEST_CLIFF_POLY = compilePolyline(
  [
    [-860, -1185], // Ties cleanly into outer NW mountain rim
    [-732, -1090],
    [-592, -960],
    [-462, -826],
    [-352, -695],
    [-288, -576],
    [-290, -455],  // Curves smoothly down to join Spawn Entry Canyon's west wall
    [-232, -372],
  ],
  108
);

// 2) Dangerous Spawn Entry Canyon winding S -> NNW from Emerald Landing Valley into Crimson Fungal Ravine
const FUNGAL_SPAWN_CANYON_POLY = compilePolyline(
  [
    [-92, -255],   // Southern canyon mouth right at NNW edge of Emerald Landing Valley (r = 271m)
    [-118, -320],  // Narrowing between towering dark craggy volcanic cliffs
    [-155, -388],  // Dramatic S-bend breaking line-of-sight from sunny Spawn into spooky forest
    [-142, -462],  // Deep shadowy choke curving back north
    [-168, -535],  // Opens dramatically into Crimson Fungal Ravine
  ],
  62
);

// 2b) Short connecting side-gorge linking Spawn Entry Canyon directly west into the Western Border Canyon!
const FUNGAL_LINK_GORGE_POLY = compilePolyline(
  [
    [-155, -450],
    [-204, -452],
    [-254, -456],
  ],
  46
);

// 3) Continuous Towering Craggy Eastern Border Cliff sealing the entire `dune_forest <-> fungal_mycelium` seam
//    from Spawn Entry Canyon's eastern bluff all the way NE around UESC Sector 07 to Spire Coast & Northern Rim!
const FUNGAL_EAST_CLIFF_POLY = compilePolyline(
  [
    [-82, -295],   // Overlaps seamlessly into Spawn Entry Canyon's eastern cliff wall (zero south gap!)
    [-64, -345],   // Joins eastern flank
    [-70, -425],   // ~67m west of ?spawn=dune_forest (-3, -472)
    [-72, -525],   // ~59m west of dfo_4 (-13, -538)
    [-64, -630],   // ~56m west of dfo_11 (-8, -625)
    [-58, -730],   // Solid continuous towering craggy wall sealing mid-Dune Forest
    [-64, -845],   // ~50m west of dfo_13 (-15, -815)
    [-34, -915],   // Pierced cleanly near (-36, -896) by the ONE Scary Valley Entrance continuing `zWash4`!
    [22, -978],    // Cleanly NW of dfo_14 (22, -910) & relocated dfo_15
    [98, -1016],   // ~80m SE of UESC regolith node (72, -1092)
    [176, -1042],  // ~46m SE of UESC coolant node (172, -1088)
    [238, -1085],  // Interlocks directly with Spire Coast NW rock-spire bluff ([265, -1085]) -> zero NE gap!
    [236, -1195],  // Craggy dark volcanic eastern rim framing UESC Sector 07 east flank (~112m east of apron)
    [230, -1310],  // Continues north toward northern outer mountain rim
    [216, -1430],  // Anchors cleanly into northern outer mountain rim (zero north gap!)
  ],
  64
);

// 3b) The ONE Dramatic S-Curved Scary Valley Entrance continuing Sunlit Dune Forest's pale-sand wash (`zWash4`) straight through the cliff!
const FUNGAL_DUNE_VALLEY_POLY = compilePolyline(
  [
    [2, -864],     // Joins `zWash4` centerline cleanly inside Sunlit Dune Forest (seamless sandy wash continuation!)
    [-36, -896],   // Pierces head-on through the towering 34m craggy cliff between twin basalt monolith fangs
    [-78, -922],   // Dramatic shadowed S-bend breaking line-of-sight from sunlit forest into crimson mist
    [-122, -906],  // Narrowing dark volcanic throat lined with ambush Tick Nests
    [-168, -924],  // Opens dramatically into the glowing Crimson Fungal Ravine interior!
  ],
  58
);

/**
 * Fast O(1) AABB-guarded 0..1 mask covering all Crimson Fungal Ravine border cliffs, canyon walls,
 * and canyon floors so terrain & 3D cliff cladding render dark wet volcanic obsidian-basalt even right
 * along the sunny Dune Desert / Spawn / Dune Forest boundaries.
 */
export function getFungalCanyonRockMask(x: number, z: number): number {
  if (x > 295 || x < -975 || z > -195 || z < -1500) return 0;
  let mask = 0;

  if (
    x >= FUNGAL_WEST_CLIFF_POLY.minX &&
    x <= FUNGAL_WEST_CLIFF_POLY.maxX &&
    z >= FUNGAL_WEST_CLIFF_POLY.minZ &&
    z <= FUNGAL_WEST_CLIFF_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_WEST_CLIFF_POLY, fungalPolyScratch);
    const sdW = q.signedDist + 3.8 * Math.sin(z * 0.036 + x * 0.028) + 2.2 * Math.cos(x * 0.052 - z * 0.041);
    const endFade = 1 - smoothstep(0.92, 1.0, q.totalT);
    if (sdW > -28 && sdW < 92) {
      const m = smoothstep(-28, -14, sdW) * (1 - smoothstep(74, 92, sdW)) * endFade;
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_SPAWN_CANYON_POLY.minX &&
    x <= FUNGAL_SPAWN_CANYON_POLY.maxX &&
    z >= FUNGAL_SPAWN_CANYON_POLY.minZ &&
    z <= FUNGAL_SPAWN_CANYON_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_SPAWN_CANYON_POLY, fungalPolyScratch);
    const dW = q.dist + 2.8 * Math.sin(z * 0.045 + x * 0.038);
    if (dW < 52) {
      const endFade = smoothstep(0.0, 0.1, q.totalT) * (1 - smoothstep(0.88, 1.0, q.totalT));
      const m = (1 - smoothstep(36, 52, dW)) * Math.max(endFade, 1 - smoothstep(10, 18, dW));
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_LINK_GORGE_POLY.minX &&
    x <= FUNGAL_LINK_GORGE_POLY.maxX &&
    z >= FUNGAL_LINK_GORGE_POLY.minZ &&
    z <= FUNGAL_LINK_GORGE_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_LINK_GORGE_POLY, fungalPolyScratch);
    if (q.dist < 34) {
      const m = 1 - smoothstep(22, 34, q.dist);
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_EAST_CLIFF_POLY.minX &&
    x <= FUNGAL_EAST_CLIFF_POLY.maxX &&
    z >= FUNGAL_EAST_CLIFF_POLY.minZ &&
    z <= FUNGAL_EAST_CLIFF_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_EAST_CLIFF_POLY, fungalPolyScratch);
    const dW =
      q.dist +
      3.6 * Math.sin(z * 0.041 + x * 0.033) +
      2.0 * Math.cos(x * 0.068 - z * 0.054);
    if (dW < 34) {
      const endFade = 1 - smoothstep(0.96, 1.0, q.totalT);
      const m = (1 - smoothstep(18, 34, dW)) * endFade;
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_DUNE_VALLEY_POLY.minX &&
    x <= FUNGAL_DUNE_VALLEY_POLY.maxX &&
    z >= FUNGAL_DUNE_VALLEY_POLY.minZ &&
    z <= FUNGAL_DUNE_VALLEY_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_DUNE_VALLEY_POLY, fungalPolyScratch);
    const dW = q.dist + 2.6 * Math.sin(x * 0.046 + z * 0.038);
    if (dW < 50) {
      const endFade = smoothstep(0.0, 0.08, q.totalT) * (1 - smoothstep(0.9, 1.0, q.totalT));
      const m = (1 - smoothstep(34, 50, dW)) * Math.max(endFade, 1 - smoothstep(10, 17, dW));
      if (m > mask) mask = m;
    }
  }

  return mask;
}

/**
 * Fast O(1) AABB-guarded 0..1 mask of the walkable dark rocky canyon floors:
 * - Western Border Canyon (running right behind the tall Dune Desert border cliff)
 * - Dangerous Spawn Entry Canyon (winding NNW out of Emerald Landing Valley)
 * - Connecting side-gorge linking Spawn Entry Canyon to Western Border Canyon
 * - Single Scary Valley Entrance piercing the Eastern Craggy Cliff from Sunlit Dune Forest
 */
export function getFungalCanyonFloorMask(x: number, z: number): number {
  if (x > 295 || x < -975 || z > -195 || z < -1500) return 0;
  let mask = 0;

  if (
    x >= FUNGAL_WEST_CLIFF_POLY.minX &&
    x <= FUNGAL_WEST_CLIFF_POLY.maxX &&
    z >= FUNGAL_WEST_CLIFF_POLY.minZ &&
    z <= FUNGAL_WEST_CLIFF_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_WEST_CLIFF_POLY, fungalPolyScratch);
    const sdW = q.signedDist + 3.8 * Math.sin(z * 0.036 + x * 0.028) + 2.2 * Math.cos(x * 0.052 - z * 0.041);
    const endFade = smoothstep(0.02, 0.09, q.totalT) * (1 - smoothstep(0.94, 1.0, q.totalT));
    // Deep ~18m wide canyon floor sitting immediately NE of the tall border cliff (sdW in [+26..+46m])
    const floorD = Math.abs(sdW - 36.5);
    if (floorD < 16) {
      const m = (1 - smoothstep(7.5, 14.5, floorD)) * endFade;
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_SPAWN_CANYON_POLY.minX &&
    x <= FUNGAL_SPAWN_CANYON_POLY.maxX &&
    z >= FUNGAL_SPAWN_CANYON_POLY.minZ &&
    z <= FUNGAL_SPAWN_CANYON_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_SPAWN_CANYON_POLY, fungalPolyScratch);
    const dW = q.dist + 2.2 * Math.sin(z * 0.045 + x * 0.038);
    if (dW < 15) {
      const m = 1 - smoothstep(7.2, 13.5, dW);
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_LINK_GORGE_POLY.minX &&
    x <= FUNGAL_LINK_GORGE_POLY.maxX &&
    z >= FUNGAL_LINK_GORGE_POLY.minZ &&
    z <= FUNGAL_LINK_GORGE_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_LINK_GORGE_POLY, fungalPolyScratch);
    if (q.dist < 14) {
      const m = 1 - smoothstep(6.8, 13.0, q.dist);
      if (m > mask) mask = m;
    }
  }

  if (
    x >= FUNGAL_DUNE_VALLEY_POLY.minX &&
    x <= FUNGAL_DUNE_VALLEY_POLY.maxX &&
    z >= FUNGAL_DUNE_VALLEY_POLY.minZ &&
    z <= FUNGAL_DUNE_VALLEY_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_DUNE_VALLEY_POLY, fungalPolyScratch);
    const dW = q.dist + 2.0 * Math.sin(x * 0.046 + z * 0.038);
    if (dW < 15) {
      const m = 1 - smoothstep(6.8, 13.5, dW);
      if (m > mask) mask = m;
    }
  }

  return mask;
}

export interface FungalOutcropDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  /** Towering layered glossy wet black basalt monolith vs. jagged crimson-capped ravine crag */
  kind: 'basalt_monolith' | 'fungal_crag';
}

export interface FungalHeroGroveDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  /** Number of towering curved white-and-crimson spiked fungal stalks in this cathedral cluster (5..7) */
  stalkCount: 5 | 6 | 7;
}

export const FUNGAL_BASALT_OUTCROPS: FungalOutcropDef[] = [
  // Southern gateway crags & monoliths (perched dramatically atop Spawn Entry Canyon & inner canyon rims!)
  { id: 'fbo_01', x: -110, z: -385, rotY: 0.42, rx: 5.5, rz: 4.4, height: 5.2, kind: 'fungal_crag' },
  { id: 'fbo_02', x: -104, z: -458, rotY: 1.25, rx: 9.2, rz: 7.4, height: 14.5, kind: 'basalt_monolith' },
  { id: 'fbo_03', x: -102, z: -515, rotY: -0.65, rx: 6.2, rz: 4.8, height: 6.4, kind: 'fungal_crag' },
  { id: 'fbo_04', x: -208, z: -592, rotY: 0.88, rx: 8.6, rz: 7.2, height: 15.8, kind: 'basalt_monolith' },
  { id: 'fbo_05', x: -128, z: -655, rotY: 2.1, rx: 10.2, rz: 8.0, height: 16.5, kind: 'basalt_monolith' },
  // Hero vista framing (?spawn=fungal_ravine at (-238, -700) looking NNW!)
  { id: 'fbo_06', x: -214, z: -718, rotY: -0.45, rx: 4.8, rz: 3.8, height: 4.4, kind: 'fungal_crag' },
  { id: 'fbo_07', x: -268, z: -782, rotY: 0.34, rx: 11.4, rz: 8.8, height: 19.2, kind: 'basalt_monolith' },
  { id: 'fbo_08', x: -165, z: -835, rotY: 1.55, rx: 6.4, rz: 5.2, height: 6.8, kind: 'fungal_crag' },
  // Central & Western deep fungal ravine monoliths
  { id: 'fbo_09', x: -385, z: -835, rotY: -0.92, rx: 10.5, rz: 8.4, height: 17.4, kind: 'basalt_monolith' },
  { id: 'fbo_10', x: -292, z: -935, rotY: 0.62, rx: 6.8, rz: 5.4, height: 6.2, kind: 'fungal_crag' },
  { id: 'fbo_11', x: -475, z: -965, rotY: 2.35, rx: 12.0, rz: 9.2, height: 19.6, kind: 'basalt_monolith' },
  { id: 'fbo_12', x: -162, z: -985, rotY: -1.15, rx: 9.4, rz: 7.6, height: 15.2, kind: 'basalt_monolith' },
  // Northern frontier ravines approaching UESC Sector 07 & NW rim (clear of (-76,-1148) & (-92,-1064) ore nodes)
  { id: 'fbo_13', x: -380, z: -1085, rotY: 0.78, rx: 11.2, rz: 8.6, height: 18.4, kind: 'basalt_monolith' },
  { id: 'fbo_14', x: -595, z: -1085, rotY: -0.4, rx: 9.8, rz: 7.8, height: 16.0, kind: 'basalt_monolith' },
  { id: 'fbo_15', x: -215, z: -1125, rotY: 1.82, rx: 5.8, rz: 4.6, height: 5.6, kind: 'fungal_crag' },
  { id: 'fbo_16', x: -315, z: -1235, rotY: 0.22, rx: 12.2, rz: 9.4, height: 20.0, kind: 'basalt_monolith' },
  { id: 'fbo_17', x: -535, z: -1215, rotY: -1.3, rx: 10.6, rz: 8.2, height: 17.5, kind: 'basalt_monolith' },
  { id: 'fbo_18', x: -145, z: -1265, rotY: 1.05, rx: 8.8, rz: 7.0, height: 14.8, kind: 'basalt_monolith' },
  // Scary Valley Entrance fangs & rim crags framing the Dune Forest `zWash4` cliff breach (clear of walkable valley floor!)
  { id: 'fbo_19', x: -14, z: -922, rotY: 0.55, rx: 8.4, rz: 6.8, height: 17.5, kind: 'basalt_monolith' },
  { id: 'fbo_20', x: -42, z: -860, rotY: -0.72, rx: 8.8, rz: 7.2, height: 18.5, kind: 'basalt_monolith' },
  { id: 'fbo_21', x: -82, z: -886, rotY: 1.45, rx: 6.0, rz: 4.8, height: 7.5, kind: 'fungal_crag' },
  { id: 'fbo_22', x: -98, z: -956, rotY: -1.12, rx: 9.2, rz: 7.4, height: 16.5, kind: 'basalt_monolith' },
  // Expanded NE & North fungal zone basalt monoliths wrapping UESC Sector 07 (>40m clear of apron & ore nodes)
  { id: 'fbo_23', x: 48, z: -1056, rotY: 0.42, rx: 9.6, rz: 7.6, height: 16.8, kind: 'basalt_monolith' },
  { id: 'fbo_24', x: 176, z: -1188, rotY: -0.85, rx: 10.4, rz: 8.2, height: 18.2, kind: 'basalt_monolith' },
  { id: 'fbo_25', x: 146, z: -1322, rotY: 1.75, rx: 9.8, rz: 7.8, height: 17.0, kind: 'basalt_monolith' },
];

export const FUNGAL_HERO_GROVES: FungalHeroGroveDef[] = [
  // Southern ravine entrance spires (crowning the Spawn Entry Canyon rim!)
  { id: 'fhg_01', x: -196, z: -396, rotY: 0.5, scale: 1.08, stalkCount: 6 },
  { id: 'fhg_02', x: -134, z: -565, rotY: 2.1, scale: 1.18, stalkCount: 7 },
  { id: 'fhg_03', x: -232, z: -522, rotY: 3.7, scale: 1.12, stalkCount: 6 },
  { id: 'fhg_04', x: -178, z: -632, rotY: 1.3, scale: 1.22, stalkCount: 7 },
  // Iconic framing groves right along the ?spawn=fungal_ravine sightline (Images 2 & 4!)
  { id: 'fhg_05', x: -268, z: -732, rotY: 0.85, scale: 1.22, stalkCount: 6 },
  { id: 'fhg_06', x: -222, z: -746, rotY: 2.65, scale: 1.32, stalkCount: 7 },
  { id: 'fhg_07', x: -292, z: -818, rotY: 4.4, scale: 1.26, stalkCount: 7 },
  { id: 'fhg_08', x: -192, z: -875, rotY: 5.2, scale: 1.15, stalkCount: 6 },
  // Central & Western towering spire cathedral groves
  { id: 'fhg_09', x: -330, z: -754, rotY: 1.9, scale: 1.28, stalkCount: 7 },
  { id: 'fhg_10', x: -425, z: -892, rotY: 3.2, scale: 1.34, stalkCount: 7 },
  { id: 'fhg_11', x: -252, z: -978, rotY: 0.4, scale: 1.2, stalkCount: 6 },
  { id: 'fhg_12', x: -535, z: -1025, rotY: 2.8, scale: 1.3, stalkCount: 7 },
  // Northern groves bordering UESC Sector 07 & NW mountain rim
  { id: 'fhg_13', x: -148, z: -1055, rotY: 4.9, scale: 1.16, stalkCount: 6 },
  { id: 'fhg_14', x: -322, z: -1128, rotY: 1.1, scale: 1.32, stalkCount: 7 },
  { id: 'fhg_15', x: -458, z: -1158, rotY: 3.6, scale: 1.28, stalkCount: 7 },
  { id: 'fhg_16', x: -672, z: -1148, rotY: 5.5, scale: 1.24, stalkCount: 6 },
  { id: 'fhg_17', x: -242, z: -1288, rotY: 0.9, scale: 1.26, stalkCount: 7 },
  { id: 'fhg_18', x: -445, z: -1298, rotY: 2.4, scale: 1.35, stalkCount: 7 },
  // Scary Valley Entrance crowning & exit cathedral spires (visible peeking above the cliff from Dune Forest `zWash4`!)
  { id: 'fhg_19', x: -24, z: -938, rotY: 1.1, scale: 1.24, stalkCount: 6 },
  { id: 'fhg_20', x: -54, z: -852, rotY: 3.4, scale: 1.28, stalkCount: 7 },
  { id: 'fhg_21', x: -178, z: -954, rotY: 5.1, scale: 1.22, stalkCount: 6 },
  // Expanded NE & North fungal cathedral groves encompassing UESC Sector 07 (>40m clear of apron & ore nodes)
  { id: 'fhg_22', x: 24, z: -1064, rotY: 0.75, scale: 1.26, stalkCount: 7 },
  { id: 'fhg_23', x: 172, z: -1236, rotY: 2.85, scale: 1.3, stalkCount: 7 },
  { id: 'fhg_24', x: 116, z: -1356, rotY: 4.55, scale: 1.24, stalkCount: 6 },
  { id: 'fhg_25', x: -24, z: -1362, rotY: 1.65, scale: 1.28, stalkCount: 7 },
];

export interface LakeArchRibDef {
  id: string;
  /** Foot base inside shallow lake water */
  baseX: number;
  baseZ: number;
  /** Upper anchor resting high up on the flanking cliff rim */
  topX: number;
  topY: number;
  topZ: number;
  radius: number;
}

export interface LakeWaterfallDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  topY: number;
  bottomY: number;
  width: number;
}

export interface LakeCliffPillarDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
}

export interface RedBiomeOutcropDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  rx: number;
  rz: number;
  height: number;
  kind: 'bamboo_outcrop' | 'red_cliff_monolith' | 'red_cliff_overhang';
}

export interface CraterShalePlatformDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  /** Major horizontal slab radius along X (m) */
  rx: number;
  /** Minor horizontal slab radius along Z (m) */
  rz: number;
  /** Walkable top surface world elevation (m) */
  topY: number;
  /** Number of stacked flat sedimentary shale disc tiers (2 or 3) */
  tiers: number;
  /** Optional tall slender eroded mushroom-shale rock column beneath the cap (Image 1 skyline!) */
  towerColumn?: boolean;
}

export interface CraterCoralMonolithDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  /** Overall scale multiplier (1.0 ≈ 11m tall gnarled dried coral tree!) */
  scale: number;
  /** Branching staghorn coral vs. tall ribbed organ-pipe / cactus-coral column */
  style: 'staghorn' | 'pillar_cluster' | 'reef_arch';
  /** Optional explicit base elevation (for corals perched directly on top of a raised shale platform!) */
  baseYOverride?: number;
}

export interface CliffMonolithDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  width: number;
  depth: number;
  height: number;
  /** Pale weathered limestone vs. dark charcoal cliff slate */
  tone: 'limestone' | 'charcoal' | 'olive_slate';
}

export interface CliffBridgeDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  /** Span length along local X axis (m) */
  length: number;
  /** Walkable deck width along local Z axis (m) */
  width: number;
  /** Walkable top surface world elevation (m) */
  deckY: number;
  /** Slab thickness underneath deck (m) */
  thickness: number;
}

export interface CliffBridgeEndStep {
  localX: number;
  length: number;
  width: number;
  topY: number;
  height: number;
}

export interface CliffWaterfallDef {
  id: string;
  /** World coordinates of the upper waterfall crest lip */
  x: number;
  z: number;
  /** Facing direction water pours toward (Three.js rotation.y: 0 = +Z, PI/2 = +X, PI = -Z, -PI/2 = -X) */
  rotY: number;
  /** World elevation of upper cliff crest lip (m) */
  topY: number;
  /** Optional intermediate rock-shelf cascade split elevation (m) for dramatic two-tier waterfalls! */
  midShelfY: number;
  /** World elevation of lower plunge pool surface (m) */
  bottomY: number;
  /** Cascade curtain width (m) */
  width: number;
  /** Forward horizontal projection from cliff lip to plunge pool impact (m) */
  outReach: number;
  /** Lower reflective turquoise canyon plunge pool ellipse */
  poolX: number;
  poolZ: number;
  poolRx: number;
  poolRz: number;
}

export interface TitanColossusTreeDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  /** Overall scale multiplier (1.0 ≈ 44m tall, 36m wide canopy!) */
  scale: number;
  /** Canopy tint variant */
  canopyTone: 'emerald' | 'sage' | 'sunlit';
}

// Far-North frontier UESC Sector 07 Pinwheel Base — shifted north by Δz = -560m (Δgz = -280 even tiles) to (24, -1215),
// sitting close to the northern mountain rim (north apron r ≈ 1297m vs interior rim r = 1390m -> ~93m navigable buffer!).
export const UESC_BASE_CENTER_X = 24;
export const UESC_BASE_CENTER_Z = -1215;
export const UESC_BASE_TILE_SHIFT_Z = Math.round((UESC_BASE_CENTER_Z - -655) / TILE_SIZE);
export const UESC_BASE_HALF_X = 110;
export const UESC_BASE_HALF_Z = 88;
export const UESC_BASE_CHAMFER = 28;
export const UESC_BASE_RADIUS = 132;

/**
 * Clean, intact chamfered octagonal industrial concrete compound apron centered on the
 * Marathon Outpost-inspired 3-pronged Pinwheel Base at (UESC_BASE_CENTER_X, UESC_BASE_CENTER_Z).
 * Sized to comfortably enclose all three 84m colossal Pinwheel arms while leaving wide flat staging plazas
 * around every wing for future peripheral sectors (Airfield, Flight Control, Dormitories, Processing).
 */
export const UESC_CONCRETE_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [UESC_BASE_CENTER_X - 74, UESC_BASE_CENTER_Z + 91],  // South apron SW corner (-50, -1124)
  [UESC_BASE_CENTER_X + 74, UESC_BASE_CENTER_Z + 91],  // South apron SE corner (98, -1124)
  [UESC_BASE_CENTER_X + 100, UESC_BASE_CENTER_Z + 49], // East apron SE chamfer (124, -1166)
  [UESC_BASE_CENTER_X + 100, UESC_BASE_CENTER_Z - 43], // East apron NE chamfer (124, -1258)
  [UESC_BASE_CENTER_X + 62, UESC_BASE_CENTER_Z - 79],  // North apron NE corner (86, -1294, r = 1296.9m)
  [UESC_BASE_CENTER_X - 62, UESC_BASE_CENTER_Z - 79],  // North apron NW corner (-38, -1294, r = 1294.6m)
  [UESC_BASE_CENTER_X - 100, UESC_BASE_CENTER_Z - 43], // West apron NW chamfer (-76, -1258)
  [UESC_BASE_CENTER_X - 100, UESC_BASE_CENTER_Z + 49], // West apron SW chamfer (-76, -1166)
];

export interface UescCargoLiftPoleDef {
  id: string;
  x: number;
  z: number;
  /** Direction the heavy overhead cantilevered crane rail points (radians, +X at 0) */
  rotY: number;
  height: number;
  armLength: number;
  /** Damaged/bent crane arm pitched steeply downward onto debris */
  damaged?: boolean;
  /** Suspended cargo container dangling from hoist cables beneath the overhead rail */
  suspendedContainer?: { color: UescContainerColor; code: string };
}

export interface UescBrokenRampDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  width: number;
  length: number;
  /** Visual stripe / stencil variant matching Image 1 broken slab tongues */
  style: 'striped' | 'chevron' | 'cracked';
  label?: string;
}

export type UescContainerColor = 'orange' | 'teal' | 'white' | 'carbon' | 'cobalt' | 'lime' | 'crimson';

export interface UescContainerDef {
  id: string;
  x: number;
  z: number;
  /** Vertical base offset above tarmac (0 for ground level, 2.85 for 2nd-story stacked unit) */
  y: number;
  rotY: number;
  length: number;
  width: number;
  height: number;
  color: UescContainerColor;
  code: string;
  subcode?: string;
  /** Slight damage tilt in radians for knocked-askew / half-collapsed containers */
  tiltX?: number;
  tiltZ?: number;
  damaged?: boolean;
}

export type UescStructureKind =
  | 'uesc_tall_spire'
  | 'uesc_gantry_boom'
  | 'uesc_command_block'
  | 'uesc_hangar_ruin'
  | 'uesc_conduit_bridge'
  | 'uesc_tank_skid';

export interface UescStructureDef {
  id: string;
  kind: UescStructureKind;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  code: string;
  damaged?: boolean;
}

export interface UescPerimeterWallDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  length: number;
  height: number;
  /** Breached / blasted wall panel leaning askew */
  breached?: boolean;
}

export interface UescSmokeFlareDef {
  id: string;
  x: number;
  z: number;
  color: 'crimson' | 'orange';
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

export type NaturalLandmarkKind =
  | 'rock_arch'
  | 'basalt_columns'
  | 'crystal_spire'
  | 'mesa_butte'
  | 'titan_tree'
  | 'tiered_spire'
  | 'coral_reef_shelf'
  | 'crimson_cairn_grove'
  | 'swamp_pod_tree';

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
  // --- Monumental Ancient Titan Mega-Trees (Framing the Spawn Dense Forest & Valley Ridges!) ---
  { id: 'lm_titan_spawn_nw', kind: 'titan_tree', x: -32, z: -26, rotY: 0.4, scale: 1.05 },
  { id: 'lm_titan_spawn_ne', kind: 'titan_tree', x: 34, z: -8, rotY: 1.9, scale: 1.1 },
  { id: 'lm_titan_spawn_w', kind: 'titan_tree', x: -26, z: 10, rotY: 2.6, scale: 1.0 },
  { id: 'lm_titan_spawn_e', kind: 'titan_tree', x: 25, z: 16, rotY: 0.9, scale: 1.05 },
  { id: 'lm_titan_spawn_s', kind: 'titan_tree', x: -4, z: 28, rotY: 3.8, scale: 1.15 },
  { id: 'lm_titan_spawn_n', kind: 'titan_tree', x: 28, z: -52, rotY: 5.1, scale: 1.12 },
  // Outer Titan Canopy Giants crowning elevated forest ridges & sunken valley overlooks
  { id: 'lm_titan_mid_nw', kind: 'titan_tree', x: -54, z: -14, rotY: 1.2, scale: 1.2 },
  { id: 'lm_titan_mid_s', kind: 'titan_tree', x: 36, z: 54, rotY: 2.4, scale: 1.18 },
  { id: 'lm_titan_mid_sw', kind: 'titan_tree', x: -52, z: 48, rotY: 4.2, scale: 1.22 },
  { id: 'lm_titan_mid_ne', kind: 'titan_tree', x: 56, z: -16, rotY: 0.6, scale: 1.15 },
  { id: 'lm_titan_outer_s', kind: 'titan_tree', x: -32, z: 146, rotY: 3.1, scale: 1.25 },
  { id: 'lm_titan_outer_n', kind: 'titan_tree', x: -28, z: -146, rotY: 5.4, scale: 1.2 },

  // --- Elevated Terraced Rock Spires (Pushed outside r >= 295m into outer quadrant biomes!) ---
  // NE Spire Coast terraced lagoon spires (overhanging slate-teal shelves + violet coral crowns)
  { id: 'lm_spire_ne1', kind: 'tiered_spire', x: 190, z: -250, rotY: 0.3, scale: 1.15 },
  { id: 'lm_spire_ne2', kind: 'tiered_spire', x: 285, z: -185, rotY: 1.7, scale: 1.25 },
  { id: 'lm_spire_ne3', kind: 'tiered_spire', x: 335, z: -110, rotY: 2.9, scale: 1.3 },
  { id: 'lm_spire_ne4', kind: 'tiered_spire', x: 125, z: -275, rotY: 4.5, scale: 1.2 },
  { id: 'lm_spire_ne5', kind: 'tiered_spire', x: 365, z: -40, rotY: 0.8, scale: 1.25 },
  // SE Terraced Spire Valley spires (flanking winding lush canyon corridors)
  { id: 'lm_spire_se1', kind: 'tiered_spire', x: 285, z: 115, rotY: 1.1, scale: 1.12 },
  { id: 'lm_spire_se2', kind: 'tiered_spire', x: 295, z: 235, rotY: 2.4, scale: 1.28 },
  { id: 'lm_spire_se3', kind: 'tiered_spire', x: 305, z: 35, rotY: 3.9, scale: 1.22 },
  { id: 'lm_spire_se4', kind: 'tiered_spire', x: 305, z: 265, rotY: 5.2, scale: 1.32 },
  { id: 'lm_spire_se5', kind: 'tiered_spire', x: 275, z: 295, rotY: 0.5, scale: 1.18 },
  // NW Obsidian Spire Valley spires (towering volcanic shelves framing misty pine corridors)
  { id: 'lm_spire_nw1', kind: 'tiered_spire', x: -215, z: -215, rotY: 0.9, scale: 1.15 },
  { id: 'lm_spire_nw2', kind: 'tiered_spire', x: -315, z: -145, rotY: 2.1, scale: 1.25 },
  { id: 'lm_spire_nw3', kind: 'tiered_spire', x: -345, z: -225, rotY: 3.6, scale: 1.32 },
  { id: 'lm_spire_nw4', kind: 'tiered_spire', x: -185, z: -360, rotY: 4.8, scale: 1.24 },
  // SW Valley-Rim Titan Spires (mossy spire shelves with crown trees overlooking Crimson Bamboo Valley)
  { id: 'lm_spire_sw1', kind: 'tiered_spire', x: -175, z: 295, rotY: 1.5, scale: 1.18 },
  { id: 'lm_spire_sw2', kind: 'tiered_spire', x: -265, z: 325, rotY: 3.2, scale: 1.28 },

  // --- SW Crimson Bamboo Forest Zen Cairn Groves (Stilt-Root Giants + Stacked Stone Cairns) ---
  { id: 'lm_cairn_1', kind: 'crimson_cairn_grove', x: -275, z: 130, rotY: 0.6, scale: 1.05 },
  { id: 'lm_cairn_2', kind: 'crimson_cairn_grove', x: -305, z: 165, rotY: 2.3, scale: 1.15 },
  { id: 'lm_cairn_3', kind: 'crimson_cairn_grove', x: -315, z: 235, rotY: 4.1, scale: 1.12 },
  { id: 'lm_cairn_4', kind: 'crimson_cairn_grove', x: -695, z: 645, rotY: 1.2, scale: 1.1 },

  // Natural Walk-Under Stone Archways (Amber Canyon & Basalt Ridge passes)
  { id: 'lm_arch_se1', kind: 'rock_arch', x: 285, z: 150, rotY: 0.55, scale: 1.1 },
  { id: 'lm_arch_se2', kind: 'rock_arch', x: 315, z: 295, rotY: -0.75, scale: 1.25 },
  { id: 'lm_arch_nw1', kind: 'rock_arch', x: -205, z: -310, rotY: 1.15, scale: 1.05 },
  { id: 'lm_arch_s1', kind: 'rock_arch', x: -165, z: 315, rotY: 0.2, scale: 1.2 },

  // Stepped Volcanic Hexagonal Basalt Columns (NW Basalt Ridge & North Pass)
  { id: 'lm_basalt_1', kind: 'basalt_columns', x: -195, z: -265, rotY: 0.3, scale: 1.1 },
  { id: 'lm_basalt_2', kind: 'basalt_columns', x: -325, z: -185, rotY: 1.4, scale: 1.3 },
  { id: 'lm_basalt_3', kind: 'basalt_columns', x: -355, z: -260, rotY: -0.8, scale: 1.35 },
  { id: 'lm_basalt_4', kind: 'basalt_columns', x: -120, z: -395, rotY: 0.9, scale: 1.25 },
  { id: 'lm_basalt_5', kind: 'basalt_columns', x: -345, z: -125, rotY: 2.1, scale: 1.2 },

  // Giant Translucent Cryo / Sekiguchi Crystal Spires (SW Crimson Gorge & Anomaly zones)
  { id: 'lm_crystal_1', kind: 'crystal_spire', x: -245, z: 215, rotY: 0.4, scale: 1.05 },
  { id: 'lm_crystal_2', kind: 'crystal_spire', x: -320, z: 120, rotY: -1.1, scale: 1.25 },
  { id: 'lm_crystal_3', kind: 'crystal_spire', x: -295, z: 345, rotY: 0.85, scale: 1.35 },
  { id: 'lm_crystal_4', kind: 'crystal_spire', x: -215, z: 395, rotY: 2.2, scale: 1.2 },
  { id: 'lm_crystal_5', kind: 'crystal_spire', x: 55, z: -355, rotY: -0.5, scale: 1.15 },

  // Sculpted Layered Ochre Sandstone Mesa Buttes (SE Amber Spire Valleys)
  { id: 'lm_mesa_1', kind: 'mesa_butte', x: 240, z: 285, rotY: 0.25, scale: 1.05 },
  { id: 'lm_mesa_2', kind: 'mesa_butte', x: 295, z: 205, rotY: 1.1, scale: 1.2 },
  { id: 'lm_mesa_3', kind: 'mesa_butte', x: 285, z: 325, rotY: -0.6, scale: 1.35 },
  { id: 'lm_mesa_4', kind: 'mesa_butte', x: 355, z: 345, rotY: 2.0, scale: 1.25 },
  { id: 'lm_mesa_5', kind: 'mesa_butte', x: 315, z: 360, rotY: -1.3, scale: 1.1 },

  // --- Blighted Gas Marsh Towering Bulbous Pod Trees (22 giants across expanded 830m x 480m eastern marsh) ---
  { id: 'lm_swamp_pod_1', kind: 'swamp_pod_tree', x: 481, z: 123, rotY: 0.4, scale: 1.12 },
  { id: 'lm_swamp_pod_2', kind: 'swamp_pod_tree', x: 519, z: 237, rotY: 1.8, scale: 1.22 },
  { id: 'lm_swamp_pod_3', kind: 'swamp_pod_tree', x: 557, z: 79, rotY: 2.9, scale: 1.18 },
  { id: 'lm_swamp_pod_4', kind: 'swamp_pod_tree', x: 607, z: 119, rotY: 0.7, scale: 1.28 },
  { id: 'lm_swamp_pod_5', kind: 'swamp_pod_tree', x: 647, z: 187, rotY: 4.1, scale: 1.15 },
  { id: 'lm_swamp_pod_6', kind: 'swamp_pod_tree', x: 593, z: 253, rotY: 5.0, scale: 1.2 },
  { id: 'lm_swamp_pod_7', kind: 'swamp_pod_tree', x: 470, z: 95, rotY: 1.2, scale: 1.08 },
  { id: 'lm_swamp_pod_8', kind: 'swamp_pod_tree', x: 663, z: 123, rotY: 3.4, scale: 1.16 },
  { id: 'lm_swamp_pod_9', kind: 'swamp_pod_tree', x: 425, z: 185, rotY: 1.5, scale: 1.14 },
  { id: 'lm_swamp_pod_10', kind: 'swamp_pod_tree', x: 465, z: 285, rotY: 3.1, scale: 1.22 },
  { id: 'lm_swamp_pod_11', kind: 'swamp_pod_tree', x: 675, z: 295, rotY: 0.6, scale: 1.26 },
  { id: 'lm_swamp_pod_12', kind: 'swamp_pod_tree', x: 720, z: 65, rotY: 2.2, scale: 1.18 },
  { id: 'lm_swamp_pod_13', kind: 'swamp_pod_tree', x: 745, z: 175, rotY: 4.5, scale: 1.3 },
  { id: 'lm_swamp_pod_14', kind: 'swamp_pod_tree', x: 765, z: 280, rotY: 1.1, scale: 1.24 },
  { id: 'lm_swamp_pod_15', kind: 'swamp_pod_tree', x: 815, z: 95, rotY: 3.7, scale: 1.2 },
  { id: 'lm_swamp_pod_16', kind: 'swamp_pod_tree', x: 845, z: 215, rotY: 5.2, scale: 1.28 },
  { id: 'lm_swamp_pod_17', kind: 'swamp_pod_tree', x: 860, z: 320, rotY: 0.9, scale: 1.16 },
  { id: 'lm_swamp_pod_18', kind: 'swamp_pod_tree', x: 915, z: 55, rotY: 2.8, scale: 1.22 },
  { id: 'lm_swamp_pod_19', kind: 'swamp_pod_tree', x: 945, z: 165, rotY: 4.1, scale: 1.26 },
  { id: 'lm_swamp_pod_20', kind: 'swamp_pod_tree', x: 965, z: 275, rotY: 1.7, scale: 1.18 },
  { id: 'lm_swamp_pod_21', kind: 'swamp_pod_tree', x: 1025, z: 85, rotY: 3.4, scale: 1.2 },
  { id: 'lm_swamp_pod_22', kind: 'swamp_pod_tree', x: 1045, z: 195, rotY: 5.6, scale: 1.15 },
];

/**
 * 38 Pitted Stone Toxic Gas Spires scattered across the expanded 830m x 480m Blighted Gas Marsh biome.
 */
export const TOXIC_SPIRES: ToxicSpireDef[] = [
  // Western marsh approach
  { id: 'spire_marsh_01', x: 473, z: 159, rotY: 0.4, scale: 1.05, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_02', x: 493, z: 201, rotY: 1.9, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_03', x: 503, z: 111, rotY: 2.7, scale: 0.96, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_04', x: 517, z: 163, rotY: 4.2, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 9 },
  // Central-West toxic marsh heart
  { id: 'spire_marsh_05', x: 543, z: 129, rotY: 0.8, scale: 1.12, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_06', x: 551, z: 191, rotY: 3.5, scale: 1.32, triggerRadius: 18, gasRadius: 14.5, damagePerSec: 10 },
  { id: 'spire_marsh_07', x: 569, z: 157, rotY: 1.3, scale: 1.26, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_08', x: 581, z: 217, rotY: 5.1, scale: 1.04, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_09', x: 587, z: 93, rotY: 2.1, scale: 1.15, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_10', x: 603, z: 173, rotY: 0.2, scale: 1.28, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  // Mid marsh flats
  { id: 'spire_marsh_11', x: 623, z: 137, rotY: 3.9, scale: 1.08, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_12', x: 637, z: 209, rotY: 1.6, scale: 1.22, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_13', x: 657, z: 163, rotY: 4.8, scale: 1.14, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_14', x: 539, z: 251, rotY: 2.4, scale: 1.02, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_15', x: 527, z: 69, rotY: 5.6, scale: 1.1, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_16', x: 619, z: 77, rotY: 0.9, scale: 1.06, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  // Expanded Western Edge Spires (r >= 375m, cleanly outside central spawn!)
  { id: 'spire_marsh_17', x: 405, z: 145, rotY: 1.1, scale: 1.08, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_18', x: 425, z: 215, rotY: 3.3, scale: 1.16, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_19', x: 455, z: 270, rotY: 5.2, scale: 1.12, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  // Expanded Central-East Deep Marsh Spires
  { id: 'spire_marsh_20', x: 688, z: 95, rotY: 0.5, scale: 1.2, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_21', x: 695, z: 235, rotY: 2.6, scale: 1.26, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_22', x: 675, z: 325, rotY: 4.1, scale: 1.1, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_23', x: 735, z: 145, rotY: 1.7, scale: 1.32, triggerRadius: 18, gasRadius: 14.5, damagePerSec: 10 },
  { id: 'spire_marsh_24', x: 755, z: 255, rotY: 3.9, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_25', x: 765, z: 52, rotY: 5.4, scale: 1.15, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_26', x: 795, z: 185, rotY: 0.8, scale: 1.28, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_27', x: 815, z: 295, rotY: 2.9, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_28', x: 835, z: 85, rotY: 4.6, scale: 1.22, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_29', x: 865, z: 155, rotY: 1.3, scale: 1.3, triggerRadius: 18, gasRadius: 14.5, damagePerSec: 10 },
  { id: 'spire_marsh_30', x: 875, z: 245, rotY: 3.4, scale: 1.2, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_31', x: 895, z: 325, rotY: 5.1, scale: 1.08, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  // Expanded Far-East Mire Flats Spires
  { id: 'spire_marsh_32', x: 920, z: 32, rotY: 0.6, scale: 1.14, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_33', x: 945, z: 118, rotY: 2.4, scale: 1.26, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_34', x: 965, z: 205, rotY: 4.3, scale: 1.22, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_35', x: 985, z: 285, rotY: 1.8, scale: 1.12, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_36', x: 1015, z: 62, rotY: 3.7, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_37', x: 1035, z: 158, rotY: 5.5, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_38', x: 1055, z: 235, rotY: 0.9, scale: 1.14, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  // 18 Red-Fungus-Infected Toxic Spires across Crimson Fungal Ravine (`fungal_mycelium`)
  { id: 'spire_fungal_01', x: -154, z: -560, rotY: 0.45, scale: 1.22, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_02', x: -130, z: -610, rotY: 2.15, scale: 1.12, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_03', x: -198, z: -725, rotY: 3.8, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_04', x: -256, z: -762, rotY: 1.15, scale: 1.28, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_05', x: -160, z: -765, rotY: 4.9, scale: 1.08, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_06', x: -252, z: -808, rotY: 2.6, scale: 1.16, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_07', x: -358, z: -802, rotY: 0.85, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_08', x: -125, z: -845, rotY: 5.3, scale: 1.14, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_09', x: -276, z: -848, rotY: 3.1, scale: 1.3, triggerRadius: 18, gasRadius: 14.5, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_10', x: -172, z: -895, rotY: 1.6, scale: 1.1, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_11', x: -225, z: -912, rotY: 4.2, scale: 1.2, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_12', x: -455, z: -995, rotY: 0.3, scale: 1.26, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_13', x: -398, z: -995, rotY: 2.9, scale: 1.15, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_14', x: -288, z: -1025, rotY: 5.7, scale: 1.22, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_15', x: -182, z: -1015, rotY: 1.85, scale: 1.12, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_16', x: -525, z: -1068, rotY: 1.4, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_17', x: -240, z: -1088, rotY: 3.5, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_18', x: -268, z: -1195, rotY: 0.9, scale: 1.2, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  // 4 Red-Fungus-Infected Toxic Spires in the expanded NE & North fungal ring wrapping UESC Sector 07
  { id: 'spire_fungal_19', x: 104, z: -1068, rotY: 1.75, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_20', x: 166, z: -1162, rotY: 3.9, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_21', x: 162, z: -1288, rotY: 5.2, scale: 1.22, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10, variant: 'fungal_mycelium' },
  { id: 'spire_fungal_22', x: 18, z: -1348, rotY: 0.65, scale: 1.2, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9, variant: 'fungal_mycelium' },
  // --- Infected Entrance-Barrier Spire Walls (always-venting staggered crimson toxic gauntlets gating early-game entry without Gas Mask / Hazmat Suit!) ---
  // Wall A: Spawn Entry Canyon S-bend choke (z = -352..-405, gates both main ravine & Western Link Gorge!)
  { id: 'spire_gate_spawn_1', x: -141, z: -352, rotY: 0.4, scale: 1.12, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_spawn_2', x: -133, z: -356, rotY: 2.3, scale: 1.06, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_spawn_3', x: -149, z: -373, rotY: 4.1, scale: 1.24, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_spawn_4', x: -159, z: -389, rotY: 1.2, scale: 1.10, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_spawn_5', x: -149, z: -387, rotY: 3.5, scale: 1.16, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_spawn_6', x: -156, z: -405, rotY: 5.4, scale: 1.14, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_spawn_7', x: -147, z: -403, rotY: 0.9, scale: 1.08, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  // Wall B: Dune Forest Scary Valley Entrance S-bend choke (x = -66..-116, z = -905..-920)
  { id: 'spire_gate_dune_1', x: -66, z: -920, rotY: 0.8, scale: 1.14, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_dune_2', x: -71, z: -912, rotY: 2.9, scale: 1.08, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_dune_3', x: -84, z: -919, rotY: 4.6, scale: 1.26, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_dune_4', x: -97, z: -920, rotY: 1.5, scale: 1.12, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_dune_5', x: -99, z: -911, rotY: 3.8, scale: 1.10, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_dune_6', x: -113, z: -914, rotY: 5.7, scale: 1.16, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_dune_7', x: -116, z: -905, rotY: 2.1, scale: 1.06, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  // Wall C: SW Western Border Canyon Mouth (x = -216..-251, z = -406..-451, prevents SW early-game bypass)
  { id: 'spire_gate_west_1', x: -225, z: -412, rotY: 1.1, scale: 1.14, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_west_2', x: -216, z: -406, rotY: 3.4, scale: 1.08, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_west_3', x: -235, z: -427, rotY: 5.0, scale: 1.24, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_west_4', x: -251, z: -447, rotY: 0.6, scale: 1.14, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
  { id: 'spire_gate_west_5', x: -242, z: -451, rotY: 2.7, scale: 1.10, triggerRadius: 24, gasRadius: 15.0, damagePerSec: 12, variant: 'fungal_mycelium', alwaysVenting: true },
];

/**
 * Large architectural landmarks of the slightly destroyed Northern UESC Forward Base (`uesc_base`):
 * - Hero ~60m canted Spire with cantilevered Signal Orange gantry pod, teal base tarps & upper buoy mast
 * - Damaged overhead gantry boom (`371`) with sagging black festoon cables & toppled orange barriers
 * - Elevated Signal Orange modular Command Block (`2 // DRN STN`) & breached logistics hangar
 * - Overhead orange utility conduit viaducts & pressurized NuCaloric white tank skids (`751`)
 */
/**
 * Legacy derelict UESC base clutter has been cleared to make way for the clean, operational
 * Marathon Outpost-inspired 3-pronged **UESC Pinwheel Base** (`src/shared/uescPinwheel.ts`).
 * Surrounding functional wings (Airfield, Flight Control, Processing, Dormitories) will be
 * built around the Pinwheel centerpiece in subsequent passes.
 */
export const UESC_STRUCTURES: UescStructureDef[] = [];
export const UESC_CONTAINERS: UescContainerDef[] = [];
export const UESC_PERIMETER_WALLS: UescPerimeterWallDef[] = [];
export const UESC_CARGO_LIFT_POLES: UescCargoLiftPoleDef[] = [];
export const UESC_BROKEN_RAMPS: UescBrokenRampDef[] = [];
export const UESC_SMOKE_FLARES: UescSmokeFlareDef[] = [];

/**
 * 12 Colossal Ancient Titan Trees (40–54m tall, 32–46m wide canopies, mossy flared buttresses,
 * ochre bracket shelf fungi & twisting curled upper boughs) anchoring the Southern Titan Forest
 * and crowning its elevated outer cliff bluffs (Satisfactory Titan Forest reference!).
 */
export const TITAN_COLOSSUS_TREES: TitanColossusTreeDef[] = [
  // Northern Gateway & Upper Sunlit Glades (10 trees welcoming explorers south from central spawn)
  { id: 'tc_01', x: -25, z: 395, rotY: 0.4, scale: 1.08, canopyTone: 'emerald' },
  { id: 'tc_02', x: 55, z: 365, rotY: 1.7, scale: 1.12, canopyTone: 'sunlit' },
  { id: 'tc_03', x: 135, z: 405, rotY: 2.9, scale: 1.1, canopyTone: 'sage' },
  { id: 'tc_04', x: -85, z: 465, rotY: 4.1, scale: 1.16, canopyTone: 'sage' },
  { id: 'tc_05', x: 5, z: 470, rotY: 5.2, scale: 1.22, canopyTone: 'emerald' },
  { id: 'tc_06', x: 95, z: 465, rotY: 0.9, scale: 1.18, canopyTone: 'sunlit' },
  { id: 'tc_07', x: 185, z: 485, rotY: 2.3, scale: 1.14, canopyTone: 'emerald' },
  { id: 'tc_08', x: -115, z: 550, rotY: 3.6, scale: 1.2, canopyTone: 'sunlit' },
  { id: 'tc_09', x: -30, z: 555, rotY: 1.1, scale: 1.26, canopyTone: 'emerald' },
  { id: 'tc_10', x: 65, z: 545, rotY: 4.7, scale: 1.24, canopyTone: 'sage' },
  // Deep Central Cathedral Forest (11 towering ancient canopy giants)
  { id: 'tc_11', x: 155, z: 565, rotY: 0.6, scale: 1.22, canopyTone: 'sunlit' },
  { id: 'tc_12', x: 235, z: 575, rotY: 2.8, scale: 1.16, canopyTone: 'emerald' },
  { id: 'tc_13', x: -95, z: 640, rotY: 5.4, scale: 1.24, canopyTone: 'emerald' },
  { id: 'tc_14', x: 5, z: 645, rotY: 1.9, scale: 1.34, canopyTone: 'sunlit' },
  { id: 'tc_15', x: 105, z: 640, rotY: 3.3, scale: 1.32, canopyTone: 'emerald' },
  { id: 'tc_16', x: 195, z: 655, rotY: 0.2, scale: 1.25, canopyTone: 'sage' },
  { id: 'tc_17', x: -65, z: 735, rotY: 2.5, scale: 1.28, canopyTone: 'sage' },
  { id: 'tc_18', x: 30, z: 740, rotY: 4.3, scale: 1.36, canopyTone: 'emerald' },
  { id: 'tc_19', x: 130, z: 735, rotY: 1.4, scale: 1.3, canopyTone: 'sunlit' },
  { id: 'tc_20', x: 225, z: 745, rotY: 3.9, scale: 1.2, canopyTone: 'emerald' },
  { id: 'tc_21', x: 65, z: 825, rotY: 5.8, scale: 1.32, canopyTone: 'sage' },
  // Elevated Outer Cliff-Bluff Plateaus — West (Lake Forest Rim), South & East (Rocky Desert Rim) (11 trees)
  { id: 'tc_cliff_w1', x: -120, z: 785, rotY: 1.2, scale: 1.18, canopyTone: 'sage' },
  { id: 'tc_cliff_w2', x: -85, z: 865, rotY: 3.4, scale: 1.22, canopyTone: 'sunlit' },
  { id: 'tc_cliff_sw1', x: -15, z: 895, rotY: 4.8, scale: 1.26, canopyTone: 'emerald' },
  { id: 'tc_cliff_sw2', x: -55, z: 945, rotY: 0.7, scale: 1.16, canopyTone: 'sage' },
  { id: 'tc_cliff_s1', x: 45, z: 960, rotY: 2.1, scale: 1.28, canopyTone: 'sunlit' },
  { id: 'tc_cliff_s2', x: 135, z: 945, rotY: 5.1, scale: 1.24, canopyTone: 'emerald' },
  { id: 'tc_cliff_se1', x: 175, z: 855, rotY: 1.6, scale: 1.22, canopyTone: 'sage' },
  { id: 'tc_cliff_se2', x: 225, z: 885, rotY: 3.8, scale: 1.18, canopyTone: 'sunlit' },
  { id: 'tc_cliff_e1', x: 275, z: 650, rotY: 0.5, scale: 1.16, canopyTone: 'emerald' },
  { id: 'tc_cliff_e2', x: 270, z: 780, rotY: 2.7, scale: 1.2, canopyTone: 'sage' },
  { id: 'tc_cliff_e3', x: 260, z: 520, rotY: 4.5, scale: 1.14, canopyTone: 'sunlit' },
];

/**
 * 16 Towering Monolithic Limestone, Olive-Slate & Dark-Charcoal Cliff Pillars (rigidly shifted -170, 0).
 */
export const CLIFF_MONOLITHS: CliffMonolithDef[] = [
  // 4 Hero Standalone Cliff-Front Monolith Crags jutting out in front of the sheer 55m Spawn-facing escarpment
  { id: 'cm_front_1', x: -384, z: -32, rotY: 0.35, width: 10.5, depth: 9.2, height: 32, tone: 'charcoal' },
  { id: 'cm_front_2', x: -406, z: 74, rotY: -0.42, width: 11.2, depth: 9.8, height: 38, tone: 'olive_slate' },
  { id: 'cm_front_3', x: -376, z: 148, rotY: 0.85, width: 10.8, depth: 9.4, height: 34, tone: 'charcoal' },
  { id: 'cm_front_4', x: -358, z: 268, rotY: -0.65, width: 11.6, depth: 10.2, height: 40, tone: 'charcoal' },
  // High-Altitude Maze Canyon interior monolith pillars
  { id: 'cm_hero_1', x: -535, z: -28, rotY: 0.22, width: 7.8, depth: 6.8, height: 36, tone: 'limestone' },
  { id: 'cm_hero_2', x: -518, z: -50, rotY: 0.85, width: 7.2, depth: 6.4, height: 40, tone: 'olive_slate' },
  { id: 'cm_hero_3', x: -566, z: -46, rotY: -0.45, width: 8.0, depth: 7.0, height: 42, tone: 'limestone' },
  { id: 'cm_hero_4', x: -502, z: -18, rotY: 1.25, width: 7.0, depth: 6.2, height: 34, tone: 'olive_slate' },
  // Highland Waterfall Amphitheater towering dark-charcoal flanking cliff bastions
  { id: 'cm_wf_north', x: -606, z: -42, rotY: 0.3, width: 11.5, depth: 10.0, height: 42, tone: 'charcoal' },
  { id: 'cm_wf_south', x: -608, z: -2, rotY: -0.22, width: 12.0, depth: 10.5, height: 40, tone: 'charcoal' },
  { id: 'cm_wf_outer', x: -578, z: -56, rotY: 0.65, width: 8.4, depth: 7.6, height: 36, tone: 'charcoal' },
  // North & South Highland plateau sentinel crags
  { id: 'cm_north_1', x: -524, z: -84, rotY: 0.4, width: 7.2, depth: 6.6, height: 36, tone: 'limestone' },
  { id: 'cm_north_2', x: -556, z: -98, rotY: 1.1, width: 7.6, depth: 6.8, height: 38, tone: 'olive_slate' },
  { id: 'cm_south_1', x: -532, z: 12, rotY: -0.6, width: 7.4, depth: 6.6, height: 34, tone: 'limestone' },
  { id: 'cm_south_2', x: -482, z: 68, rotY: 0.9, width: 8.6, depth: 7.6, height: 22, tone: 'olive_slate' },
  { id: 'cm_south_3', x: -562, z: 54, rotY: 2.1, width: 9.2, depth: 8.2, height: 24, tone: 'charcoal' },
  // Expanded West & NW Maze Cliffs towering canyon pillars & bluffs
  { id: 'cm_west_01', x: -690, z: -205, rotY: 0.45, width: 9.2, depth: 8.0, height: 38, tone: 'limestone' },
  { id: 'cm_west_02', x: -785, z: -225, rotY: -0.62, width: 10.4, depth: 8.8, height: 42, tone: 'charcoal' },
  { id: 'cm_west_03', x: -875, z: -185, rotY: 1.15, width: 9.8, depth: 8.4, height: 40, tone: 'olive_slate' },
  { id: 'cm_west_04', x: -725, z: -95, rotY: 0.28, width: 8.6, depth: 7.4, height: 36, tone: 'limestone' },
  { id: 'cm_west_05', x: -845, z: -65, rotY: -0.85, width: 9.4, depth: 8.2, height: 40, tone: 'olive_slate' },
  { id: 'cm_west_06', x: -710, z: 35, rotY: 0.72, width: 8.8, depth: 7.6, height: 36, tone: 'charcoal' },
  // Expanded SW Crimson-Overgrown Maze Cliffs monolith spires
  { id: 'cm_west_07', x: -850, z: 65, rotY: 1.4, width: 9.6, depth: 8.4, height: 38, tone: 'limestone' },
  { id: 'cm_west_08', x: -765, z: 145, rotY: -0.35, width: 9.2, depth: 8.0, height: 36, tone: 'olive_slate' },
  { id: 'cm_west_09', x: -885, z: 165, rotY: 0.55, width: 10.2, depth: 8.8, height: 42, tone: 'charcoal' },
  { id: 'cm_west_10', x: -975, z: 215, rotY: -1.1, width: 10.6, depth: 9.2, height: 40, tone: 'charcoal' },
  { id: 'cm_west_11', x: -825, z: 265, rotY: 0.92, width: 9.4, depth: 8.2, height: 38, tone: 'limestone' },
  { id: 'cm_west_12', x: -925, z: 295, rotY: -0.48, width: 9.8, depth: 8.6, height: 36, tone: 'olive_slate' },
];

/**
 * 10 Walkable Natural Weathered-Limestone Stone Canyon Skybridges spanning eastern & expanded western Maze Canyons.
 */
export const CLIFF_BRIDGES: CliffBridgeDef[] = [
  { id: 'cb_central_1', x: -522.0, z: -27.0, rotY: 0.963, length: 64.0, width: 5.6, deckY: 63.85, thickness: 3.4 },
  { id: 'cb_central_2', x: -551.5, z: -36.5, rotY: -1.3568, length: 70.6, width: 5.4, deckY: 63.15, thickness: 3.6 },
  { id: 'cb_north_1', x: -535.5, z: -72.0, rotY: 0.0, length: 45.0, width: 5.2, deckY: 63.15, thickness: 3.2 },
  { id: 'cb_south_1', x: -512.5, z: 4.0, rotY: 0.0, length: 47.0, width: 5.2, deckY: 63.85, thickness: 3.2 },
  { id: 'cb_east_1', x: -487.5, z: -22.5, rotY: -Math.PI * 0.5, length: 50.0, width: 5.4, deckY: 63.85, thickness: 3.2 },
  // Expanded Western & SW Maze Canyon Skybridges (anchored perpendicular rim-to-rim across all 3 western canyons)
  { id: 'cb_west_1', x: -860.0, z: -14.0, rotY: -1.12, length: 58.0, width: 5.4, deckY: 62.55, thickness: 3.4 },
  { id: 'cb_west_2', x: -784.0, z: -140.0, rotY: 0.48, length: 58.0, width: 5.2, deckY: 54.75, thickness: 3.4 },
  { id: 'cb_west_3', x: -797.0, z: 40.0, rotY: -0.50, length: 58.0, width: 5.4, deckY: 62.55, thickness: 3.4 },
  { id: 'cb_west_4', x: -750.0, z: 223.0, rotY: -1.67, length: 58.0, width: 5.4, deckY: 62.55, thickness: 3.4 },
  { id: 'cb_west_5', x: -900.0, z: 167.0, rotY: -1.55, length: 62.0, width: 5.4, deckY: 46.88, thickness: 3.4 },
];

/**
 * 4 Roaring Multi-Tier Waterfalls (rigidly shifted -170, 0).
 */
export const CLIFF_WATERFALLS: CliffWaterfallDef[] = [
  {
    id: 'wf_escarpment_north',
    x: -407,
    z: -62,
    rotY: Math.PI * 0.5,
    topY: 53.5,
    midShelfY: 27.5,
    bottomY: 0.55,
    width: 17.5,
    outReach: 16.0,
    poolX: -382,
    poolZ: -62,
    poolRx: 17.0,
    poolRz: 14.5,
  },
  {
    id: 'wf_escarpment_red',
    x: -400,
    z: 214,
    rotY: Math.PI * 0.5,
    topY: 52.0,
    midShelfY: 26.5,
    bottomY: 0.78,
    width: 16.5,
    outReach: 16.0,
    poolX: -374,
    poolZ: 214,
    poolRx: 16.5,
    poolRz: 14.0,
  },
  {
    id: 'wf_grand_west',
    x: -608,
    z: -21,
    rotY: Math.PI * 0.5,
    topY: 60.0,
    midShelfY: 42.0,
    bottomY: 24.5,
    width: 17.0,
    outReach: 11.5,
    poolX: -582,
    poolZ: -21,
    poolRx: 16.0,
    poolRz: 13.5,
  },
  {
    id: 'wf_north_gorge',
    x: -538,
    z: -118,
    rotY: 0,
    topY: 56.0,
    midShelfY: 40.0,
    bottomY: 24.5,
    width: 13.0,
    outReach: 10.0,
    poolX: -538,
    poolZ: -95,
    poolRx: 12.5,
    poolRz: 9.5,
  },
];

const CLIFF_POOL_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const wf of CLIFF_WATERFALLS) {
    const pad = Math.max(wf.poolRx, wf.poolRz) + 12;
    if (wf.poolX - pad < minX) minX = wf.poolX - pad;
    if (wf.poolX + pad > maxX) maxX = wf.poolX + pad;
    if (wf.poolZ - pad < minZ) minZ = wf.poolZ - pad;
    if (wf.poolZ + pad > maxZ) maxZ = wf.poolZ + pad;
  }
  return { minX, maxX, minZ, maxZ };
})();

/** Returns true if world (x, z) lies inside any Western Highland waterfall plunge pool. */
export function isPointInCliffPool(x: number, z: number, margin = 0): boolean {
  if (
    x < CLIFF_POOL_BOUNDS.minX - margin ||
    x > CLIFF_POOL_BOUNDS.maxX + margin ||
    z < CLIFF_POOL_BOUNDS.minZ - margin ||
    z > CLIFF_POOL_BOUNDS.maxZ + margin
  ) {
    return false;
  }
  for (const wf of CLIFF_WATERFALLS) {
    const rx = Math.max(0.5, wf.poolRx + margin);
    const rz = Math.max(0.5, wf.poolRz + margin);
    const dx = x - wf.poolX;
    const dz = z - wf.poolZ;
    if ((dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1) return true;
  }
  return false;
}

/** Organic shoreline radius (m) of the central Blue Crater Lake at polar angle `ang`. */
export function getBlueCraterLakeRadius(ang: number): number {
  return (
    82 +
    10 * Math.sin(ang * 2 + 0.45) +
    6.5 * Math.cos(ang * 3 - 0.75) +
    4.0 * Math.sin(ang * 5 + 1.2)
  );
}

/** Returns true if world (x, z) lies inside the submerged central Blue Crater Lake water basin. */
export function isPointInBlueCraterLake(x: number, z: number, margin = 0): boolean {
  const dx = x - BLUE_CRATER_CENTER_X;
  const dz = z - BLUE_CRATER_CENTER_Z;
  const distSq = dx * dx + dz * dz;
  const maxR = 112 + margin;
  if (distSq > maxR * maxR) return false;
  const dist = Math.sqrt(distSq);
  const lakeR = getBlueCraterLakeRadius(Math.atan2(dz, dx)) + margin;
  // Keep emergent circular crater shoal rock ring dry land!
  if (
    Math.hypot(
      x - (BLUE_CRATER_CENTER_X + BLUE_CRATER_SHOAL_OFFSET_X),
      z - (BLUE_CRATER_CENTER_Z + BLUE_CRATER_SHOAL_OFFSET_Z)
    ) <
    14.5 - margin
  ) {
    return false;
  }
  return dist < lakeR;
}

/**
 * 24 Raised Cantilevered Sedimentary Shale Platforms & Eroded Mushroom-Shale Skyline Towers
 * ringing the expanded far-west sunken Blue Crater Lake (water @ -6.0m, rim walls @ 55-66m) near the outer western rim.
 */
export const CRATER_SHALE_PLATFORMS: CraterShalePlatformDef[] = [
  // Inner cantilevered shale overlooks perched dramatically down the 62-72m amphitheater walls above the sunken sapphire lake
  { id: 'csp_e_overlook', x: -1040, z: -90, rotY: 0.45, rx: 18.0, rz: 12.5, topY: 37.5, tiers: 3 },
  { id: 'csp_e_cantilever', x: -1030, z: -34, rotY: 0.12, rx: 17.0, rz: 11.5, topY: 9.3, tiers: 3 },
  { id: 'csp_se_ledge', x: -1052, z: 32, rotY: -0.42, rx: 16.5, rz: 11.5, topY: 10.8, tiers: 2 },
  { id: 'csp_n_low', x: -1108, z: -134, rotY: 1.05, rx: 15.5, rz: 10.8, topY: 14.0, tiers: 2 },
  { id: 'csp_ne_cove', x: -1078, z: -124, rotY: 0.72, rx: 15.5, rz: 10.5, topY: 34.8, tiers: 2 },
  { id: 'csp_w_mid', x: -1244, z: -8, rotY: 0.25, rx: 15.5, rz: 10.5, topY: 17.2, tiers: 2 },
  { id: 'csp_sw_cove', x: -1214, z: 48, rotY: 0.58, rx: 16.0, rz: 11.0, topY: 31.5, tiers: 2 },
  { id: 'csp_s_mid', x: -1148, z: 72, rotY: 0.1, rx: 16.5, rz: 11.2, topY: 23.5, tiers: 2 },
  // Upper dried-coral highland shale shelves crowning the towering 55-66m crater rim
  { id: 'csp_high_e1', x: -994, z: -74, rotY: 0.62, rx: 16.0, rz: 11.0, topY: 67.3, tiers: 2 },
  { id: 'csp_high_e2', x: -984, z: -8, rotY: 0.18, rx: 16.5, rz: 11.5, topY: 68.1, tiers: 2 },
  { id: 'csp_high_se1', x: -1012, z: 62, rotY: -0.35, rx: 15.5, rz: 10.8, topY: 68.7, tiers: 2 },
  { id: 'csp_n_high', x: -1152, z: -172, rotY: 0.3, rx: 17.5, rz: 12.2, topY: 57.8, tiers: 3 },
  { id: 'csp_nw_shelf', x: -1232, z: -132, rotY: -0.58, rx: 18.0, rz: 12.0, topY: 35.7, tiers: 3 },
  { id: 'csp_nw_high', x: -1265, z: -152, rotY: -0.38, rx: 17.5, rz: 12.0, topY: 54.2, tiers: 2 },
  { id: 'csp_w_high', x: -1272, z: -52, rotY: -0.15, rx: 19.0, rz: 13.0, topY: 56.6, tiers: 3 },
  { id: 'csp_sw_bluff', x: -1248, z: 56, rotY: 0.72, rx: 18.0, rz: 12.5, topY: 60.1, tiers: 3 },
  { id: 'csp_s_high', x: -1096, z: 98, rotY: -0.28, rx: 17.0, rz: 11.8, topY: 60.4, tiers: 3 },
  { id: 'csp_s_outer', x: -1178, z: 122, rotY: 0.22, rx: 17.0, rz: 11.8, topY: 57.0, tiers: 2 },
  // Iconic Eroded Mushroom-Shale Skyline Towers (+ in-lake western stack csp_tower_5 rising 15.5m above -6m water)
  { id: 'csp_tower_1', x: -1210, z: -184, rotY: 0.4, rx: 13.5, rz: 10.2, topY: 65.1, tiers: 2, towerColumn: true },
  { id: 'csp_tower_2', x: -1292, z: -104, rotY: 1.1, rx: 14.5, rz: 11.0, topY: 66.3, tiers: 2, towerColumn: true },
  { id: 'csp_tower_3', x: -1285, z: 38, rotY: -0.5, rx: 14.0, rz: 10.5, topY: 68.0, tiers: 2, towerColumn: true },
  { id: 'csp_tower_4', x: -1070, z: 126, rotY: 0.85, rx: 13.0, rz: 9.8, topY: 65.3, tiers: 2, towerColumn: true },
  { id: 'csp_tower_5', x: -1194, z: -60, rotY: 0.2, rx: 8.5, rz: 6.8, topY: 9.5, tiers: 2, towerColumn: true },
  { id: 'csp_tower_6', x: -1034, z: -158, rotY: -0.65, rx: 13.0, rz: 10.0, topY: 64.6, tiers: 2, towerColumn: true },
];

/**
 * 24 Colossal Fossilized / Dried Dark-Slate & Violet Branching Coral Monoliths around the expanded far-west Blue Crater.
 */
export const CRATER_CORAL_MONOLITHS: CraterCoralMonolithDef[] = [
  { id: 'ccm_01', x: -1044, z: -94, rotY: 0.4, scale: 1.08, style: 'staghorn', baseYOverride: 37.4 },
  { id: 'ccm_02', x: -1034, z: -86, rotY: 2.1, scale: 0.95, style: 'staghorn', baseYOverride: 37.4 },
  { id: 'ccm_03', x: -1034, z: -38, rotY: 1.2, scale: 1.18, style: 'staghorn', baseYOverride: 9.2 },
  { id: 'ccm_04', x: -1026, z: -30, rotY: 3.4, scale: 0.88, style: 'pillar_cluster', baseYOverride: 9.2 },
  { id: 'ccm_05', x: -996, z: -72, rotY: 0.85, scale: 1.32, style: 'staghorn', baseYOverride: 67.2 },
  { id: 'ccm_06', x: -978, z: -42, rotY: 2.6, scale: 1.2, style: 'pillar_cluster' },
  { id: 'ccm_07', x: -1012, z: -115, rotY: 4.1, scale: 1.24, style: 'staghorn' },
  { id: 'ccm_08', x: -984, z: -6, rotY: 1.7, scale: 1.36, style: 'reef_arch', baseYOverride: 68.0 },
  { id: 'ccm_09', x: -1076, z: -122, rotY: 5.2, scale: 1.14, style: 'staghorn', baseYOverride: 34.7 },
  { id: 'ccm_10', x: -1150, z: -170, rotY: 0.6, scale: 1.24, style: 'staghorn', baseYOverride: 57.7 },
  { id: 'ccm_11', x: -1230, z: -130, rotY: 2.3, scale: 1.2, style: 'staghorn', baseYOverride: 35.6 },
  { id: 'ccm_12', x: -1270, z: -50, rotY: 3.8, scale: 1.34, style: 'staghorn', baseYOverride: 56.5 },
  { id: 'ccm_13', x: -1242, z: -6, rotY: 1.1, scale: 1.08, style: 'pillar_cluster', baseYOverride: 17.1 },
  { id: 'ccm_14', x: -1246, z: 54, rotY: 4.7, scale: 1.28, style: 'reef_arch', baseYOverride: 60.0 },
  { id: 'ccm_15', x: -1146, z: 70, rotY: 2.9, scale: 1.18, style: 'staghorn', baseYOverride: 23.4 },
  { id: 'ccm_16', x: -1050, z: 34, rotY: 0.3, scale: 1.22, style: 'staghorn', baseYOverride: 10.7 },
  { id: 'ccm_17', x: -1012, z: 64, rotY: 5.5, scale: 1.2, style: 'pillar_cluster', baseYOverride: 68.6 },
  { id: 'ccm_18', x: -1098, z: 96, rotY: 1.9, scale: 1.15, style: 'pillar_cluster', baseYOverride: 60.3 },
  { id: 'ccm_19', x: -1263, z: -150, rotY: 0.9, scale: 1.26, style: 'staghorn', baseYOverride: 54.1 },
  { id: 'ccm_20', x: -1176, z: 120, rotY: 3.2, scale: 1.24, style: 'reef_arch', baseYOverride: 56.9 },
  { id: 'ccm_21', x: -1212, z: 46, rotY: 1.4, scale: 1.12, style: 'staghorn', baseYOverride: 31.4 },
  { id: 'ccm_22', x: -1290, z: -18, rotY: 4.4, scale: 1.28, style: 'pillar_cluster' },
  { id: 'ccm_23', x: -1125, z: -190, rotY: 2.7, scale: 1.22, style: 'staghorn' },
  { id: 'ccm_24', x: -1036, z: 108, rotY: 5.1, scale: 1.18, style: 'staghorn' },
];

/**
 * Winding Lowland Crimson River flowing across the flat Red Bamboo Fields (rigidly shifted -170, 0).
 */
export const RED_FOREST_RIVER_POINTS: ReadonlyArray<readonly [number, number]> = [
  [-376, 214], // Misty base plunge pool right beneath the 52m Red Forest escarpment waterfall!
  [-362, 198],
  [-346, 178],
  [-330, 154],
  [-316, 130],
  [-300, 108], // Reflective Red Bamboo Fields spring pond
];

const RED_RIVER_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of RED_FOREST_RIVER_POINTS) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { minX: minX - 35, maxX: maxX + 35, minZ: minZ - 35, maxZ: maxZ + 35 };
})();

/** Fast O(1)-AABB-guarded distance query to the lowland Red Bamboo Fields Crimson River. */
export function getRedRiverInfo(x: number, z: number): { dist: number; t: number; halfWidth: number } {
  if (
    x < RED_RIVER_BOUNDS.minX ||
    x > RED_RIVER_BOUNDS.maxX ||
    z < RED_RIVER_BOUNDS.minZ ||
    z > RED_RIVER_BOUNDS.maxZ
  ) {
    return { dist: 999, t: 0, halfWidth: 7.5 };
  }
  let bestDistSq = Infinity;
  let bestT = 0;
  const pts = RED_FOREST_RIVER_POINTS;
  const segCount = pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const ax = pts[i][0];
    const az = pts[i][1];
    const bx = pts[i + 1][0];
    const bz = pts[i + 1][1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const proj = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const px = ax + abx * proj;
    const pz = az + abz * proj;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = (i + proj) / segCount;
    }
  }
  // Gentle 7.5–9.5m channel widening softly to a ~15m pond at both spring headwater and Red Forest terminus basin
  const headFlare = (1 - smoothstep(0.0, 0.08, bestT)) * 5.0;
  const tailFlare = smoothstep(0.88, 1.0, bestT) * 7.5;
  const halfWidth = 7.4 + 1.4 * Math.sin(bestT * Math.PI * 5) + headFlare + tailFlare;
  return { dist: Math.sqrt(bestDistSq), t: bestT, halfWidth };
}

/** Returns true if world (x, z) lies inside the Red Bamboo Fields -> Red Forest Crimson River channel. */
export function isPointInRedRiver(x: number, z: number, margin = 0): boolean {
  const info = getRedRiverInfo(x, z);
  return info.dist < info.halfWidth + margin;
}

/**
 * Sculpted rock outcrops in the flat Red Bamboo Fields (low weathered crags) +
 * dramatic tall flat-topped cliff monoliths & overhanging rock ledges in the Crimson Red Forest (Images 1 & 2!).
 */
export const RED_BIOME_OUTCROPS: RedBiomeOutcropDef[] = [
  // Red Bamboo Fields (rigidly shifted -170, 0)
  { id: 'rbo_b1', x: -348, z: 144, rotY: 0.4, rx: 5.5, rz: 4.2, height: 3.4, kind: 'bamboo_outcrop' },
  { id: 'rbo_b2', x: -394, z: 174, rotY: 1.2, rx: 6.2, rz: 4.6, height: 3.8, kind: 'bamboo_outcrop' },
  { id: 'rbo_b3', x: -364, z: 222, rotY: -0.6, rx: 5.8, rz: 4.5, height: 3.2, kind: 'bamboo_outcrop' },
  { id: 'rbo_b4', x: -428, z: 196, rotY: 0.85, rx: 6.8, rz: 5.0, height: 4.2, kind: 'bamboo_outcrop' },
  { id: 'rbo_b5', x: -324, z: 198, rotY: 2.1, rx: 5.2, rz: 4.0, height: 2.9, kind: 'bamboo_outcrop' },
  { id: 'rbo_b6', x: -418, z: 260, rotY: -1.1, rx: 6.0, rz: 4.8, height: 3.6, kind: 'bamboo_outcrop' },

  // Crimson Red Forest (rigidly shifted -170, 0)
  { id: 'rbo_f1', x: -518, z: 332, rotY: 0.35, rx: 6.8, rz: 5.8, height: 22.0, kind: 'red_cliff_monolith' },
  { id: 'rbo_f2', x: -554, z: 312, rotY: -0.45, rx: 8.5, rz: 6.4, height: 15.5, kind: 'red_cliff_overhang' },
  { id: 'rbo_f3', x: -532, z: 368, rotY: 1.15, rx: 7.4, rz: 6.2, height: 24.5, kind: 'red_cliff_monolith' },
  { id: 'rbo_f4', x: -584, z: 338, rotY: 0.72, rx: 9.2, rz: 6.8, height: 17.0, kind: 'red_cliff_overhang' },
  { id: 'rbo_f5', x: -492, z: 342, rotY: -0.82, rx: 7.6, rz: 5.8, height: 18.5, kind: 'red_cliff_overhang' },
  { id: 'rbo_f6', x: -598, z: 408, rotY: 2.05, rx: 7.2, rz: 6.4, height: 26.0, kind: 'red_cliff_monolith' },
  { id: 'rbo_f7', x: -628, z: 368, rotY: 0.2, rx: 8.8, rz: 6.5, height: 19.0, kind: 'red_cliff_overhang' },
  { id: 'rbo_f8', x: -566, z: 422, rotY: 1.55, rx: 6.6, rz: 5.8, height: 23.0, kind: 'red_cliff_monolith' },
];

/** Center X coordinate of the elongated Jade Lake Forest valley & water basin at world Z. */
export function getLakeForestAxisX(z: number): number {
  const dz = z - LAKE_FOREST_CENTER_Z;
  return LAKE_FOREST_CENTER_X - dz * 0.14 + 14 * Math.sin(dz * 0.022) + 6 * Math.cos(dz * 0.041);
}

/** Organic half-width (m) of the enlarged Jade Lake Forest water basin at world Z (0 outside |dz| >= LAKE_FOREST_LAKE_HALF_LEN). */
export function getLakeForestHalfWidth(z: number): number {
  const dz = z - LAKE_FOREST_CENTER_Z;
  const endTaper = 1 - smoothstep(116, LAKE_FOREST_LAKE_HALF_LEN, Math.abs(dz));
  if (endTaper <= 0.001) return 0;
  const baseW = 50 + 9.5 * Math.cos(dz * 0.028 + 0.35) + 5.5 * Math.sin(dz * 0.056);
  return baseW * Math.sqrt(endTaper);
}

/** Returns true if world (x, z) lies inside the submerged Jade Lake Forest water basin. */
export function isPointInLakeForestWater(x: number, z: number, margin = 0): boolean {
  if (
    Math.abs(z - LAKE_FOREST_CENTER_Z) > LAKE_FOREST_LAKE_HALF_LEN + 6 + margin ||
    Math.abs(x - LAKE_FOREST_CENTER_X) > 125 + margin
  ) {
    return false;
  }
  const w = getLakeForestHalfWidth(z);
  if (w <= 0.5) return false;
  return Math.abs(x - getLakeForestAxisX(z)) < w + margin;
}

/**
 * 7 Iconic Curved Pale-Stone Sweeping Arch Ribs rising straight out of the enlarged Jade Lake water
 * and curving high up onto the towering flanking cliff ledges!
 */
export const LAKE_ARCH_RIBS: LakeArchRibDef[] = [
  { id: 'lar_1', baseX: -355, baseZ: 695, topX: -405, topY: 27.5, topZ: 688, radius: 2.55 },
  { id: 'lar_2', baseX: -362, baseZ: 655, topX: -412, topY: 28.0, topZ: 648, radius: 2.35 },
  { id: 'lar_3', baseX: -352, baseZ: 745, topX: -416, topY: 25.5, topZ: 738, radius: 2.25 },
  { id: 'lar_4', baseX: -344, baseZ: 612, topX: -392, topY: 26.0, topZ: 606, radius: 2.15 },
  { id: 'lar_5', baseX: -274, baseZ: 768, topX: -228, topY: 25.0, topZ: 762, radius: 2.2 },
  { id: 'lar_6', baseX: -348, baseZ: 822, topX: -396, topY: 24.5, topZ: 816, radius: 2.15 },
  { id: 'lar_7', baseX: -280, baseZ: 640, topX: -234, topY: 26.0, topZ: 634, radius: 2.25 },
];

/**
 * 3 Tall Slender White-Water Cascades plunging down the steep Western Lake Forest cliff wall into the enlarged Jade Lake.
 */
export const LAKE_FOREST_WATERFALLS: LakeWaterfallDef[] = [
  { id: 'lwf_1', x: -396, z: 628, rotY: Math.PI * 0.5, topY: 25.5, bottomY: LAKE_FOREST_WATER_Y, width: 5.0 },
  { id: 'lwf_2', x: -396, z: 670, rotY: Math.PI * 0.5, topY: 26.0, bottomY: LAKE_FOREST_WATER_Y, width: 5.2 },
  { id: 'lwf_3', x: -388, z: 828, rotY: Math.PI * 0.5, topY: 24.5, bottomY: LAKE_FOREST_WATER_Y, width: 4.8 },
];

/**
 * 14 Eroded Weathered Grey Limestone Rim Pillars & Crags crowning the enlarged Jade Lake amphitheater & expanded forest ridges.
 */
export const LAKE_CLIFF_PILLARS: LakeCliffPillarDef[] = [
  { id: 'lcp_1', x: -385, z: 585, rotY: 0.3, rx: 5.5, rz: 4.8, height: 14.5 },
  { id: 'lcp_2', x: -348, z: 548, rotY: 1.1, rx: 5.0, rz: 4.4, height: 16.0 },
  { id: 'lcp_3', x: -275, z: 535, rotY: -0.5, rx: 6.2, rz: 5.2, height: 13.5 },
  { id: 'lcp_4', x: -222, z: 575, rotY: 0.7, rx: 5.8, rz: 4.8, height: 15.0 },
  { id: 'lcp_5', x: -422, z: 650, rotY: -0.9, rx: 5.8, rz: 4.9, height: 15.5 },
  { id: 'lcp_6', x: -218, z: 668, rotY: 0.4, rx: 6.0, rz: 5.0, height: 13.5 },
  { id: 'lcp_7', x: -432, z: 735, rotY: 1.6, rx: 6.2, rz: 5.2, height: 14.5 },
  { id: 'lcp_8', x: -215, z: 755, rotY: -0.3, rx: 5.8, rz: 5.2, height: 14.5 },
  { id: 'lcp_9', x: -408, z: 825, rotY: 0.85, rx: 5.6, rz: 4.9, height: 15.0 },
  { id: 'lcp_10', x: -235, z: 835, rotY: -1.1, rx: 5.5, rz: 4.7, height: 14.0 },
  { id: 'lcp_11', x: -395, z: 885, rotY: 2.0, rx: 6.0, rz: 5.0, height: 13.5 },
  { id: 'lcp_12', x: -268, z: 895, rotY: -0.65, rx: 5.4, rz: 4.6, height: 14.0 },
  { id: 'lcp_13', x: -335, z: 425, rotY: 0.55, rx: 5.8, rz: 5.0, height: 13.0 },
  { id: 'lcp_14', x: -415, z: 1045, rotY: 1.4, rx: 6.4, rz: 5.4, height: 15.5 },
];

/**
 * 41 Golden-Sand Tropical Islands, Emerald Jungle Cays, Coastal Peninsulas & Terraced Headlands
 * forming the expanded Northeast Spire Coral Coast archipelago sweeping across the 3.0 km NE ocean!
 */
export const COAST_ISLANDS: CoastIslandDef[] = [
  // Enlarged inner archipelago golden sandy spits & lush emerald palm cays
  { id: 'ci_01', x: 382, z: -358, rx: 42, rz: 26, rotY: 0.42, peakY: 3.1, kind: 'sand_islet' },
  { id: 'ci_02', x: 432, z: -332, rx: 48, rz: 32, rotY: -0.35, peakY: 3.8, kind: 'jungle_cay' },
  { id: 'ci_03', x: 424, z: -406, rx: 52, rz: 32, rotY: 0.25, peakY: 3.6, kind: 'jungle_cay' },
  { id: 'ci_04', x: 492, z: -368, rx: 45, rz: 27, rotY: -0.52, peakY: 3.1, kind: 'sand_islet' },
  { id: 'ci_05', x: 362, z: -442, rx: 45, rz: 29, rotY: 0.65, peakY: 3.7, kind: 'jungle_cay' },
  { id: 'ci_06', x: 476, z: -460, rx: 50, rz: 30, rotY: -0.18, peakY: 3.4, kind: 'sand_islet' },
  { id: 'ci_07', x: 546, z: -420, rx: 48, rz: 28, rotY: 0.35, peakY: 2.9, kind: 'sand_islet' },
  { id: 'ci_08', x: 534, z: -504, rx: 42, rz: 25, rotY: -0.4, peakY: 2.8, kind: 'sand_islet' },
  { id: 'ci_09', x: 428, z: -514, rx: 46, rz: 30, rotY: 0.5, peakY: 3.6, kind: 'jungle_cay' },
  { id: 'ci_10', x: 590, z: -484, rx: 40, rz: 25, rotY: 0.15, peakY: 2.7, kind: 'sand_islet' },
  // Enlarged inner stepped green-topped coastal cliff headlands framing the bay & Waterfall Arch
  { id: 'ci_head_w', x: 306, z: -388, rx: 54, rz: 36, rotY: 0.35, peakY: 17.5, kind: 'cliff_headland' },
  { id: 'ci_head_s', x: 422, z: -268, rx: 56, rz: 34, rotY: -0.4, peakY: 15.8, kind: 'cliff_headland' },
  { id: 'ci_head_n', x: 354, z: -522, rx: 58, rz: 36, rotY: 0.25, peakY: 18.2, kind: 'cliff_headland' },
  // Expanded northern shoreline capes & sandy peninsulas jutting into the NW Coral Sea
  { id: 'ci_head_n2', x: 345, z: -690, rx: 64, rz: 42, rotY: 0.28, peakY: 18.8, kind: 'cliff_headland' },
  { id: 'ci_pen_n1', x: 418, z: -745, rx: 56, rz: 34, rotY: -0.35, peakY: 4.2, kind: 'jungle_cay' },
  { id: 'ci_head_n3', x: 402, z: -875, rx: 68, rz: 44, rotY: 0.38, peakY: 20.5, kind: 'cliff_headland' },
  { id: 'ci_pen_n2', x: 486, z: -938, rx: 58, rz: 36, rotY: -0.25, peakY: 4.4, kind: 'sand_islet' },
  { id: 'ci_head_n4', x: 472, z: -1125, rx: 74, rz: 48, rotY: 0.32, peakY: 22.0, kind: 'cliff_headland' },
  // Expanded eastern shoreline capes & sandy peninsulas jutting into the SE Coral Sea
  { id: 'ci_head_e1', x: 642, z: -265, rx: 64, rz: 40, rotY: -0.28, peakY: 17.8, kind: 'cliff_headland' },
  { id: 'ci_pen_e1', x: 705, z: -332, rx: 54, rz: 34, rotY: 0.42, peakY: 3.9, kind: 'jungle_cay' },
  { id: 'ci_head_e2', x: 842, z: -312, rx: 70, rz: 44, rotY: -0.32, peakY: 19.6, kind: 'cliff_headland' },
  { id: 'ci_pen_e2', x: 925, z: -386, rx: 60, rz: 36, rotY: 0.3, peakY: 4.2, kind: 'sand_islet' },
  { id: 'ci_head_e3', x: 1112, z: -392, rx: 76, rz: 48, rotY: -0.26, peakY: 21.5, kind: 'cliff_headland' },
  // Mid-archipelago islands (r ≈ 720..1080m) bridging inner bay to outer frontier sea
  { id: 'ci_11', x: 560, z: -592, rx: 56, rz: 36, rotY: 0.32, peakY: 4.1, kind: 'jungle_cay' },
  { id: 'ci_12', x: 658, z: -545, rx: 58, rz: 38, rotY: -0.45, peakY: 3.8, kind: 'sand_islet' },
  { id: 'ci_13', x: 468, z: -630, rx: 52, rz: 34, rotY: 0.55, peakY: 4.3, kind: 'jungle_cay' },
  { id: 'ci_14', x: 645, z: -430, rx: 54, rz: 35, rotY: -0.22, peakY: 3.5, kind: 'sand_islet' },
  { id: 'ci_15', x: 556, z: -726, rx: 66, rz: 44, rotY: 0.18, peakY: 4.4, kind: 'sand_islet' },
  { id: 'ci_16', x: 688, z: -664, rx: 62, rz: 40, rotY: -0.38, peakY: 4.6, kind: 'jungle_cay' },
  { id: 'ci_17', x: 824, z: -564, rx: 64, rz: 42, rotY: 0.28, peakY: 4.1, kind: 'sand_islet' },
  { id: 'ci_18', x: 762, z: -468, rx: 54, rz: 34, rotY: -0.52, peakY: 3.7, kind: 'jungle_cay' },
  { id: 'ci_19', x: 612, z: -832, rx: 58, rz: 38, rotY: 0.44, peakY: 4.5, kind: 'jungle_cay' },
  { id: 'ci_20', x: 785, z: -768, rx: 64, rz: 42, rotY: -0.2, peakY: 14.5, kind: 'cliff_headland' },
  // Outer frontier atolls & fortified sea-cliff bastions (r ≈ 1080..1375m)
  { id: 'ci_21', x: 585, z: -985, rx: 62, rz: 40, rotY: 0.35, peakY: 4.2, kind: 'jungle_cay' },
  { id: 'ci_22', x: 744, z: -920, rx: 72, rz: 48, rotY: -0.24, peakY: 4.6, kind: 'sand_islet' },
  { id: 'ci_23', x: 958, z: -826, rx: 76, rz: 50, rotY: 0.22, peakY: 4.8, kind: 'sand_islet' },
  { id: 'ci_24', x: 968, z: -645, rx: 66, rz: 44, rotY: -0.42, peakY: 4.3, kind: 'jungle_cay' },
  { id: 'ci_25', x: 1085, z: -535, rx: 64, rz: 40, rotY: 0.36, peakY: 3.9, kind: 'sand_islet' },
  { id: 'ci_26', x: 715, z: -1120, rx: 70, rz: 46, rotY: 0.48, peakY: 16.5, kind: 'cliff_headland' },
  { id: 'ci_27', x: 915, z: -1025, rx: 74, rz: 48, rotY: -0.3, peakY: 4.7, kind: 'jungle_cay' },
  { id: 'ci_28', x: 1125, z: -725, rx: 68, rz: 44, rotY: 0.18, peakY: 15.8, kind: 'cliff_headland' },
];

const COAST_ISLANDS_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const isl of COAST_ISLANDS) {
    const pad = Math.max(isl.rx, isl.rz) + 14;
    if (isl.x - pad < minX) minX = isl.x - pad;
    if (isl.x + pad > maxX) maxX = isl.x + pad;
    if (isl.z - pad < minZ) minZ = isl.z - pad;
    if (isl.z + pad > maxZ) maxZ = isl.z + pad;
  }
  return { minX, maxX, minZ, maxZ };
})();

/**
 * 20 Mossy Coastal Sea-Stacks & Flared Anvil Rock Spires rising dramatically out of the
 * turquoise Coral Coast shallows, mid-archipelago channels & outer frontier atolls!
 */
export const COAST_SEA_STACKS: CoastSeaStackDef[] = [
  { id: 'css_01', x: 396, z: -322, rotY: 0.4, rx: 5.8, rz: 5.2, height: 17.5, style: 'anvil' },
  { id: 'css_02', x: 454, z: -384, rotY: 1.2, rx: 6.4, rz: 5.6, height: 24.0, style: 'terraced' },
  { id: 'css_03', x: 382, z: -406, rotY: -0.6, rx: 5.4, rz: 4.8, height: 19.5, style: 'anvil' },
  { id: 'css_04', x: 498, z: -432, rotY: 0.85, rx: 6.8, rz: 5.8, height: 26.0, style: 'terraced' },
  { id: 'css_05', x: 446, z: -480, rotY: 2.1, rx: 6.0, rz: 5.4, height: 21.5, style: 'anvil' },
  { id: 'css_06', x: 548, z: -382, rotY: -0.9, rx: 6.6, rz: 5.6, height: 23.0, style: 'anvil' },
  { id: 'css_07', x: 344, z: -474, rotY: 0.3, rx: 7.2, rz: 6.2, height: 28.0, style: 'terraced' },
  { id: 'css_08', x: 584, z: -446, rotY: 1.5, rx: 7.5, rz: 6.4, height: 27.0, style: 'anvil' },
  { id: 'css_09', x: 516, z: -536, rotY: -0.4, rx: 7.0, rz: 6.0, height: 25.0, style: 'terraced' },
  { id: 'css_10', x: 462, z: -292, rotY: 0.7, rx: 6.2, rz: 5.4, height: 19.0, style: 'anvil' },
  // Mid & outer Coral Sea stacks framing the expanded archipelago channels
  { id: 'css_11', x: 520, z: -642, rotY: 0.9, rx: 7.4, rz: 6.4, height: 28.5, style: 'terraced' },
  { id: 'css_12', x: 630, z: -610, rotY: -0.5, rx: 7.2, rz: 6.2, height: 26.5, style: 'anvil' },
  { id: 'css_13', x: 718, z: -518, rotY: 1.8, rx: 7.8, rz: 6.8, height: 30.0, style: 'terraced' },
  { id: 'css_14', x: 618, z: -762, rotY: 0.25, rx: 7.6, rz: 6.6, height: 29.0, style: 'anvil' },
  { id: 'css_15', x: 768, z: -642, rotY: -1.1, rx: 8.2, rz: 7.0, height: 32.0, style: 'terraced' },
  { id: 'css_16', x: 878, z: -468, rotY: 0.62, rx: 7.4, rz: 6.4, height: 27.5, style: 'anvil' },
  { id: 'css_17', x: 672, z: -880, rotY: 2.3, rx: 8.4, rz: 7.2, height: 33.5, style: 'terraced' },
  { id: 'css_18', x: 856, z: -860, rotY: -0.75, rx: 8.6, rz: 7.4, height: 35.0, style: 'anvil' },
  { id: 'css_19', x: 1035, z: -692, rotY: 1.15, rx: 8.2, rz: 7.0, height: 31.5, style: 'terraced' },
  { id: 'css_20', x: 825, z: -1065, rotY: -0.32, rx: 8.8, rz: 7.6, height: 36.0, style: 'anvil' },
];

/**
 * 48 Sculpted Spire Coast Rock Spires, Flared Anvil Sea-Stacks, Terraced Coastal Monoliths & Mushroom Bluffs
 * filling the expanded NW Arm (east of UESC Base out to far-north rim) and sweeping SE Coastal Wing!
 */
export const SPIRE_COAST_PILLARS: SpireCoastPillarDef[] = [
  // --- North-West Spire Arm (inner + expanded mid/outer northern shoreline) ---
  { id: 'scp_nw_01', x: 144, z: -618, rotY: 0.35, rx: 9.5, rz: 8.2, height: 44.0, style: 'terraced_spire' },
  { id: 'scp_nw_02', x: 186, z: -586, rotY: 1.4, rx: 8.2, rz: 7.4, height: 34.0, style: 'anvil_stack' },
  { id: 'scp_nw_03', x: 118, z: -556, rotY: -0.5, rx: 10.2, rz: 8.8, height: 40.0, style: 'twin_crag' },
  { id: 'scp_nw_04', x: 168, z: -532, rotY: 0.9, rx: 8.6, rz: 7.6, height: 36.0, style: 'mushroom_bluff' },
  { id: 'scp_nw_05', x: 116, z: -468, rotY: 2.2, rx: 9.8, rz: 8.4, height: 46.0, style: 'terraced_spire' },
  { id: 'scp_nw_06', x: 196, z: -446, rotY: -0.8, rx: 8.0, rz: 7.0, height: 30.0, style: 'anvil_stack' },
  { id: 'scp_nw_07', x: 136, z: -404, rotY: 0.55, rx: 9.4, rz: 8.2, height: 42.0, style: 'twin_crag' },
  { id: 'scp_nw_08', x: 184, z: -378, rotY: 1.85, rx: 8.8, rz: 7.6, height: 32.0, style: 'mushroom_bluff' },
  { id: 'scp_nw_09', x: 224, z: -362, rotY: -0.35, rx: 8.4, rz: 7.2, height: 36.0, style: 'terraced_spire' },
  { id: 'scp_nw_10', x: 122, z: -332, rotY: 0.72, rx: 9.2, rz: 8.0, height: 38.0, style: 'terraced_spire' },
  { id: 'scp_nw_11', x: 172, z: -328, rotY: 2.4, rx: 8.4, rz: 7.4, height: 29.0, style: 'anvil_stack' },
  { id: 'scp_nw_12', x: 126, z: -322, rotY: -1.1, rx: 8.8, rz: 7.8, height: 33.0, style: 'twin_crag' },
  // Expanded mid-to-far-north NW coastal spire arm (z ≈ -700..-1265)
  { id: 'scp_nw_13', x: 228, z: -705, rotY: 0.48, rx: 10.2, rz: 8.8, height: 46.0, style: 'terraced_spire' },
  { id: 'scp_nw_14', x: 282, z: -772, rotY: -0.62, rx: 9.4, rz: 8.2, height: 39.0, style: 'anvil_stack' },
  { id: 'scp_nw_15', x: 242, z: -862, rotY: 1.32, rx: 10.6, rz: 9.2, height: 48.0, style: 'twin_crag' },
  { id: 'scp_nw_16', x: 338, z: -875, rotY: -0.35, rx: 9.6, rz: 8.4, height: 41.0, style: 'mushroom_bluff' },
  { id: 'scp_nw_17', x: 286, z: -1028, rotY: 0.85, rx: 10.8, rz: 9.4, height: 50.0, style: 'terraced_spire' },
  { id: 'scp_nw_18', x: 392, z: -1042, rotY: 2.05, rx: 9.8, rz: 8.6, height: 42.0, style: 'anvil_stack' },
  { id: 'scp_nw_19', x: 342, z: -1188, rotY: -0.78, rx: 11.0, rz: 9.6, height: 52.0, style: 'terraced_spire' },
  { id: 'scp_nw_20', x: 432, z: -1218, rotY: 0.52, rx: 10.4, rz: 9.0, height: 46.0, style: 'twin_crag' },

  // --- Central Coastal Bend & Waterfall Arch Flanks (x ≈ 240..395, z ≈ -310..-175) ---
  { id: 'scp_mid_01', x: 262, z: -318, rotY: 0.48, rx: 9.6, rz: 8.4, height: 42.0, style: 'terraced_spire' },
  { id: 'scp_mid_02', x: 294, z: -272, rotY: -0.65, rx: 8.8, rz: 7.6, height: 35.0, style: 'anvil_stack' },
  { id: 'scp_mid_03', x: 358, z: -252, rotY: 1.25, rx: 9.4, rz: 8.2, height: 40.0, style: 'terraced_spire' },
  { id: 'scp_mid_04', x: 314, z: -214, rotY: 2.05, rx: 8.6, rz: 7.5, height: 31.0, style: 'mushroom_bluff' },
  { id: 'scp_mid_05', x: 384, z: -206, rotY: -0.4, rx: 9.8, rz: 8.4, height: 44.0, style: 'twin_crag' },

  // --- Sweeping South-East Spire Wing out to Expanded Far-East Ocean Rim ---
  { id: 'scp_se_01', x: 432, z: -234, rotY: 0.8, rx: 9.2, rz: 8.0, height: 38.0, style: 'terraced_spire' },
  { id: 'scp_se_02', x: 468, z: -188, rotY: -1.2, rx: 8.4, rz: 7.2, height: 30.0, style: 'anvil_stack' },
  { id: 'scp_se_03', x: 408, z: -146, rotY: 0.35, rx: 9.6, rz: 8.4, height: 36.0, style: 'mushroom_bluff' },
  { id: 'scp_se_04', x: 454, z: -112, rotY: 1.75, rx: 10.0, rz: 8.8, height: 46.0, style: 'terraced_spire' },
  { id: 'scp_se_05', x: 504, z: -218, rotY: -0.55, rx: 8.8, rz: 7.6, height: 34.0, style: 'anvil_stack' },
  { id: 'scp_se_06', x: 516, z: -102, rotY: 0.95, rx: 9.8, rz: 8.6, height: 42.0, style: 'twin_crag' },
  { id: 'scp_se_07', x: 486, z: -48, rotY: 2.3, rx: 9.4, rz: 8.2, height: 37.0, style: 'terraced_spire' },
  { id: 'scp_se_08', x: 564, z: -196, rotY: -0.9, rx: 9.2, rz: 8.0, height: 40.0, style: 'terraced_spire' },
  { id: 'scp_se_09', x: 572, z: -124, rotY: 0.42, rx: 8.6, rz: 7.4, height: 32.0, style: 'anvil_stack' },
  { id: 'scp_se_10', x: 556, z: -38, rotY: 1.55, rx: 10.2, rz: 9.0, height: 45.0, style: 'terraced_spire' },
  { id: 'scp_se_11', x: 626, z: -168, rotY: -0.3, rx: 9.6, rz: 8.4, height: 39.0, style: 'mushroom_bluff' },
  { id: 'scp_se_12', x: 648, z: -122, rotY: 1.15, rx: 10.4, rz: 9.0, height: 48.0, style: 'terraced_spire' },
  { id: 'scp_se_13', x: 618, z: -24, rotY: 2.1, rx: 9.4, rz: 8.2, height: 38.0, style: 'twin_crag' },
  // Expanded mid-to-far-east SE coastal spire wing (x ≈ 725..1285, z ≈ -375..-105)
  { id: 'scp_se_14', x: 742, z: -206, rotY: 0.55, rx: 10.2, rz: 8.8, height: 45.0, style: 'terraced_spire' },
  { id: 'scp_se_15', x: 785, z: -112, rotY: -0.72, rx: 9.6, rz: 8.4, height: 39.0, style: 'anvil_stack' },
  { id: 'scp_se_16', x: 862, z: -222, rotY: 1.4, rx: 10.6, rz: 9.2, height: 47.0, style: 'twin_crag' },
  { id: 'scp_se_17', x: 928, z: -148, rotY: -0.45, rx: 9.8, rz: 8.6, height: 41.0, style: 'mushroom_bluff' },
  { id: 'scp_se_18', x: 982, z: -262, rotY: 0.92, rx: 10.8, rz: 9.4, height: 49.0, style: 'terraced_spire' },
  { id: 'scp_se_19', x: 1068, z: -192, rotY: 2.18, rx: 10.0, rz: 8.8, height: 43.0, style: 'anvil_stack' },
  { id: 'scp_se_20', x: 1122, z: -292, rotY: -0.62, rx: 11.0, rz: 9.6, height: 50.0, style: 'terraced_spire' },
  { id: 'scp_se_21', x: 1155, z: -215, rotY: 0.35, rx: 10.4, rz: 9.0, height: 45.0, style: 'twin_crag' },
  { id: 'scp_se_22', x: 1178, z: -338, rotY: 1.65, rx: 11.2, rz: 9.8, height: 52.0, style: 'terraced_spire' },
  { id: 'scp_se_23', x: 1202, z: -262, rotY: -0.95, rx: 10.2, rz: 8.8, height: 44.0, style: 'mushroom_bluff' },
];

/**
 * 6 Monumental Natural Mossy Coastal Stone Arches framing the expanded Spire Coast NW Arm & SE Wing
 * (complementing the 50m Hero COAST_WATERFALL_ARCH at (332, -312)!).
 */
export const SPIRE_COAST_ARCHES: SpireCoastArchDef[] = [
  // NW Spire Arm roaring 44m Waterfall Arch framing the northern coastal canyon
  { id: 'sca_nw', x: 158, z: -486, rotY: 0.55, archHeight: 44.0, archSpan: 24.0, hasWaterfall: true, waterfallWidth: 8.8 },
  // SE Spire Wing coastal sea-arch overlooking the turquoise Coral Coast bay
  { id: 'sca_se', x: 522, z: -162, rotY: 0.42, archHeight: 38.0, archSpan: 24.0, hasWaterfall: false },
  // Inner-East Spire Canyon natural stone arch
  { id: 'sca_east', x: 628, z: -74, rotY: -0.68, archHeight: 35.0, archSpan: 22.0, hasWaterfall: false },
  // Outer-NW roaring 46m coastal waterfall arch pouring toward the mid/outer northern archipelago
  { id: 'sca_nw_outer', x: 305, z: -960, rotY: 0.72, archHeight: 46.0, archSpan: 26.0, hasWaterfall: true, waterfallWidth: 9.4 },
  // Mid-SE sweeping coastal sea-arch overlooking the eastern Coral Sea
  { id: 'sca_se_mid', x: 895, z: -245, rotY: 0.34, archHeight: 42.0, archSpan: 25.0, hasWaterfall: false },
  // Outer-SE monumental natural stone arch framing the far-east frontier headland
  { id: 'sca_se_outer', x: 1145, z: -325, rotY: -0.48, archHeight: 44.0, archSpan: 26.0, hasWaterfall: false },
];

/**
 * 14 Graceful Sweeping Slender Stone Rib-Arches looping overhead between the Spire Coast monoliths!
 */
export const SPIRE_COAST_RIBS: SpireCoastRibDef[] = [
  { id: 'scr_01', x1: 144, z1: -618, x2: 186, z2: -586, peakY: 56, radius: 1.15 },
  { id: 'scr_02', x1: 116, z1: -468, x2: 196, z2: -446, peakY: 54, radius: 1.2 },
  { id: 'scr_03', x1: 136, z1: -404, x2: 224, z2: -362, peakY: 52, radius: 1.15 },
  { id: 'scr_04', x1: 262, z1: -318, x2: 332, z2: -312, peakY: 58, radius: 1.25 },
  { id: 'scr_05', x1: 358, z1: -252, x2: 432, z2: -234, peakY: 50, radius: 1.15 },
  { id: 'scr_06', x1: 454, z1: -112, x2: 516, z2: -102, peakY: 54, radius: 1.2 },
  { id: 'scr_07', x1: 504, z1: -218, x2: 564, z2: -196, peakY: 48, radius: 1.1 },
  { id: 'scr_08', x1: 556, z1: -38, x2: 648, z2: -122, peakY: 58, radius: 1.25 },
  // Expanded mid & outer NW/SE Spire Coast sweeping overhead stone ribs
  { id: 'scr_09', x1: 228, z1: -705, x2: 282, z2: -772, peakY: 58, radius: 1.2 },
  { id: 'scr_10', x1: 242, z1: -862, x2: 338, z2: -875, peakY: 60, radius: 1.25 },
  { id: 'scr_11', x1: 286, z1: -1028, x2: 392, z2: -1042, peakY: 62, radius: 1.25 },
  { id: 'scr_12', x1: 742, z1: -206, x2: 862, z2: -222, peakY: 58, radius: 1.2 },
  { id: 'scr_13', x1: 982, z1: -262, x2: 1068, z2: -192, peakY: 60, radius: 1.25 },
  { id: 'scr_14', x1: 1122, z1: -292, x2: 1178, z2: -338, peakY: 64, radius: 1.3 },
];

/** Angular mask (0..1) opening the far NE mountain rim smoothly into an endless turquoise ocean past r = 750m. */
export function getNeOceanCorridorMask(x: number, z: number): number {
  const distOrigin = Math.sqrt(x * x + z * z);
  if (distOrigin < 330) return 0;
  const ang = Math.atan2(z, x); // NE = -PI/4 ≈ -0.785
  let diff = ang - -Math.PI * 0.25;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const angMask = 1 - smoothstep(0.36, 0.56, Math.abs(diff));
  const radMask = smoothstep(350, 440, distOrigin);
  return angMask * radMask;
}

/** Returns true if world (x, z) is submerged beneath the Northeast Coral Coast turquoise ocean. */
export function isPointInCoralCoastWater(x: number, z: number, margin = 0): boolean {
  if (x < 160 || z > -120) return false;
  if (getBiomeWeights(x, z).coral_coast < 0.25) return false;
  return getTerrainHeight(x, z) < CORAL_COAST_WATER_Y + margin;
}

/**
 * Spatial progression factor across Dune Forest (`dune_forest`):
 * - `0.0` along the Eastern/NE edge touching Spire Coral Coast (wind-swept open sand dunes!)
 * - `1.0` moving inland West/Northwest toward UESC Base (stepped grey rocky hills, cliff ledges & lush mixed forest!)
 */
export function getDuneInlandFactor(x: number, z: number): number {
  // Distance inland (West) from Spire Coast NW arm's western shoreline curve (x ≈ 112 at z=-445 -> x ≈ 280 at z=-1145):
  // 0.0 = wide open wind-swept golden coastal sand dunes hugging the entire Spire Coast NW arm;
  // 1.0 = stepped weathered grey limestone rocky terraces & lush apricot/emerald forest along the western inland ridge!
  const tN = Math.max(0, Math.min(1, (-445 - z) / 700));
  const coastX = 112 + tN * 168 + 12 * Math.sin(z * 0.0085);
  const inlandDist = Math.max(0, coastX - x);
  return smoothstep(18, 135, inlandDist);
}

/**
 * Returns `1.0` inside the 5 winding pale-sand dry-wash channels weaving inland from the coastal dunes
 * between stepped rocky cliff ledges across both southern and expanded northern Dune Forest corridors.
 */
export function getDuneSandWashMask(x: number, z: number): number {
  const zWash1 = -412 - (150 - x) * 0.24 + 24 * Math.sin((x + 155) * 0.032 + 0.4);
  const d1 = Math.abs(z - zWash1);
  const w1 = 1 - smoothstep(14.5, 28.0, d1);

  const zWash2 = -475 - (120 - x) * 0.44 + 18 * Math.cos((x + 155) * 0.036 - 0.5);
  const d2 = Math.abs(z - zWash2);
  const w2 = 1 - smoothstep(11.5, 23.0, d2);

  const zWash3 = -635 - (155 - x) * 0.28 + 22 * Math.sin(x * 0.031 + 0.8);
  const d3 = Math.abs(z - zWash3);
  const w3 = 1 - smoothstep(13.0, 26.0, d3);

  const zWash4 = -825 - (190 - x) * 0.32 + 24 * Math.cos(x * 0.029 - 0.6);
  const d4 = Math.abs(z - zWash4);
  const w4 = 1 - smoothstep(13.5, 27.0, d4);

  const zWash5 = -1010 - (235 - x) * 0.36 + 20 * Math.sin(x * 0.034 + 1.2);
  const d5 = Math.abs(z - zWash5);
  const w5 = 1 - smoothstep(12.5, 25.0, d5);

  return Math.max(w1, w2, w3, w4, w5);
}

/**
 * 22 Fractured Grey Limestone Cliff Crags & Wind-Carved Dune Rock Outcrops spanning southern & expanded northern Dune Forest.
 */
export const DUNE_FOREST_OUTCROPS: DuneForestOutcropDef[] = [
  { id: 'dfo_1', x: 49, z: -434, rotY: 0.32, rx: 7.5, rz: 6.4, height: 11.5, kind: 'cliff_crag' },
  { id: 'dfo_2', x: 23, z: -488, rotY: -0.48, rx: 8.2, rz: 6.8, height: 13.0, kind: 'cliff_crag' },
  { id: 'dfo_3', x: 3, z: -392, rotY: 1.15, rx: 7.8, rz: 6.2, height: 12.0, kind: 'cliff_crag' },
  { id: 'dfo_4', x: -13, z: -538, rotY: 0.65, rx: 8.5, rz: 7.0, height: 14.5, kind: 'cliff_crag' },
  { id: 'dfo_5', x: 7, z: -555, rotY: -0.82, rx: 7.4, rz: 6.0, height: 11.0, kind: 'cliff_crag' },
  { id: 'dfo_6', x: 33, z: -362, rotY: 0.25, rx: 8.0, rz: 6.5, height: 13.5, kind: 'cliff_crag' },
  { id: 'dfo_7', x: 131, z: -402, rotY: 0.9, rx: 6.2, rz: 4.8, height: 4.8, kind: 'dune_rock' },
  { id: 'dfo_8', x: 103, z: -438, rotY: -0.35, rx: 6.8, rz: 5.2, height: 5.4, kind: 'dune_rock' },
  { id: 'dfo_9', x: 80, z: -480, rotY: 1.6, rx: 6.4, rz: 5.0, height: 5.0, kind: 'dune_rock' },
  { id: 'dfo_10', x: 109, z: -338, rotY: 0.5, rx: 6.0, rz: 4.6, height: 4.6, kind: 'dune_rock' },
  // Northern expansion inland grey limestone cliff crags
  { id: 'dfo_11', x: -8, z: -625, rotY: 0.42, rx: 8.0, rz: 6.4, height: 12.5, kind: 'cliff_crag' },
  { id: 'dfo_12', x: 18, z: -715, rotY: -0.75, rx: 8.4, rz: 6.8, height: 14.0, kind: 'cliff_crag' },
  { id: 'dfo_13', x: -15, z: -815, rotY: 1.25, rx: 7.8, rz: 6.2, height: 13.0, kind: 'cliff_crag' },
  { id: 'dfo_14', x: 22, z: -910, rotY: -0.32, rx: 8.6, rz: 7.0, height: 14.5, kind: 'cliff_crag' },
  { id: 'dfo_15', x: 78, z: -942, rotY: 0.88, rx: 7.6, rz: 6.4, height: 12.0, kind: 'cliff_crag' },
  { id: 'dfo_16', x: 154, z: -968, rotY: -1.1, rx: 8.2, rz: 6.6, height: 13.5, kind: 'cliff_crag' },
  // Northern expansion coastal wind-carved dune rock outcrops
  { id: 'dfo_17', x: 118, z: -610, rotY: 0.55, rx: 6.4, rz: 4.8, height: 5.0, kind: 'dune_rock' },
  { id: 'dfo_18', x: 146, z: -700, rotY: -0.45, rx: 6.8, rz: 5.2, height: 5.4, kind: 'dune_rock' },
  { id: 'dfo_19', x: 168, z: -795, rotY: 1.4, rx: 6.2, rz: 4.8, height: 4.8, kind: 'dune_rock' },
  { id: 'dfo_20', x: 190, z: -895, rotY: -0.85, rx: 6.6, rz: 5.0, height: 5.2, kind: 'dune_rock' },
  { id: 'dfo_21', x: 218, z: -990, rotY: 0.35, rx: 6.4, rz: 4.9, height: 4.9, kind: 'dune_rock' },
  { id: 'dfo_22', x: 238, z: -1085, rotY: 1.75, rx: 6.2, rz: 4.7, height: 4.7, kind: 'dune_rock' },
];

/**
 * Spatial mask (0..1) of cracked flat terracotta sandstone rock-bench aprons across the NW Dune Desert.
 */
export function getDesertRockPlateMask(x: number, z: number): number {
  const wave =
    0.5 +
    0.34 * Math.sin(x * 0.017 + 0.8) * Math.cos(z * 0.019 - 0.4) +
    0.22 * Math.cos((x - z) * 0.013 + 1.1);
  // Keep outer-NW central dune sea wide & open while rocky benches frame the inner/mid overlooks & mesas
  const distMid = Math.hypot(x - (DUNE_DESERT_CENTER_X - 20), z - (DUNE_DESERT_CENTER_Z + 10));
  const openSeaSuppress = 1 - smoothstep(40, 145, distMid) * 0.0 + (distMid < 120 ? -0.25 : 0);
  return smoothstep(0.56, 0.78, wave + openSeaSuppress);
}

/**
 * 11 Colossal Tiered Terracotta Sandstone Mesas spanning the core & expanded outer NW Dune Desert horizon.
 */
export const DESERT_MESA_ARCHES: DesertMesaArchDef[] = [
  { id: 'dma_1', x: -708, z: -648, rotY: 0.52, rx: 36, rz: 26, height: 34, archCount: 2 },
  { id: 'dma_2', x: -638, z: -708, rotY: -0.35, rx: 32, rz: 24, height: 38, archCount: 2 },
  { id: 'dma_3', x: -762, z: -562, rotY: 1.05, rx: 34, rz: 26, height: 32, archCount: 2 },
  { id: 'dma_4', x: -548, z: -722, rotY: 0.18, rx: 30, rz: 24, height: 30, archCount: 2 },
  { id: 'dma_5', x: -688, z: -488, rotY: -0.68, rx: 28, rz: 22, height: 27, archCount: 1 },
  // Expanded NW frontier horizon arch-mesas
  { id: 'dma_6', x: -865, z: -835, rotY: 0.38, rx: 38, rz: 28, height: 38, archCount: 2 },
  { id: 'dma_7', x: -995, z: -695, rotY: -0.62, rx: 36, rz: 26, height: 36, archCount: 2 },
  { id: 'dma_8', x: -1095, z: -515, rotY: 0.92, rx: 34, rz: 26, height: 34, archCount: 2 },
  { id: 'dma_9', x: -1175, z: -355, rotY: -0.24, rx: 30, rz: 22, height: 30, archCount: 1 },
  { id: 'dma_10', x: -795, z: -985, rotY: 0.72, rx: 36, rz: 26, height: 35, archCount: 2 },
  { id: 'dma_11', x: -940, z: -920, rotY: -0.95, rx: 32, rz: 24, height: 32, archCount: 2 },
];

/**
 * 28 Chunky Fractured Terracotta Sandstone Boulder Crags & Cracked Flat Bedrock Slabs across the core & expanded NW Dune Desert.
 */
export const DESERT_ROCK_OUTCROPS: DesertRockOutcropDef[] = [
  { id: 'dro_1', x: -496, z: -472, rotY: 0.35, rx: 6.4, rz: 5.2, height: 5.8, kind: 'sandstone_crag' },
  { id: 'dro_2', x: -478, z: -488, rotY: -0.52, rx: 5.8, rz: 4.6, height: 4.8, kind: 'sandstone_crag' },
  { id: 'dro_3', x: -514, z: -486, rotY: 1.15, rx: 5.4, rz: 4.4, height: 4.4, kind: 'sandstone_crag' },
  { id: 'dro_4', x: -486, z: -458, rotY: 0.22, rx: 9.5, rz: 7.5, height: 1.5, kind: 'rock_slab' },
  { id: 'dro_5', x: -548, z: -532, rotY: -0.78, rx: 7.2, rz: 5.8, height: 7.4, kind: 'sandstone_crag' },
  { id: 'dro_6', x: -598, z: -482, rotY: 0.62, rx: 6.8, rz: 5.4, height: 6.5, kind: 'sandstone_crag' },
  { id: 'dro_7', x: -438, z: -526, rotY: 1.42, rx: 7.6, rz: 6.0, height: 7.2, kind: 'sandstone_crag' },
  { id: 'dro_8', x: -502, z: -594, rotY: -0.25, rx: 8.0, rz: 6.4, height: 8.2, kind: 'sandstone_crag' },
  { id: 'dro_9', x: -638, z: -586, rotY: 0.88, rx: 7.4, rz: 5.8, height: 6.8, kind: 'sandstone_crag' },
  { id: 'dro_10', x: -412, z: -432, rotY: -1.05, rx: 6.6, rz: 5.2, height: 5.6, kind: 'sandstone_crag' },
  { id: 'dro_11', x: -574, z: -408, rotY: 0.44, rx: 7.0, rz: 5.6, height: 6.2, kind: 'sandstone_crag' },
  { id: 'dro_12', x: -462, z: -638, rotY: 1.72, rx: 8.4, rz: 6.6, height: 8.5, kind: 'sandstone_crag' },
  { id: 'dro_13', x: -532, z: -508, rotY: -0.4, rx: 10.5, rz: 8.0, height: 1.6, kind: 'rock_slab' },
  { id: 'dro_14', x: -612, z: -622, rotY: 0.92, rx: 11.0, rz: 8.5, height: 1.8, kind: 'rock_slab' },
  // Expanded NW frontier sandstone crags & cracked bedrock slabs
  { id: 'dro_15', x: -740, z: -810, rotY: 0.48, rx: 7.6, rz: 6.0, height: 7.4, kind: 'sandstone_crag' },
  { id: 'dro_16', x: -825, z: -720, rotY: -0.35, rx: 10.8, rz: 8.4, height: 1.7, kind: 'rock_slab' },
  { id: 'dro_17', x: -915, z: -610, rotY: 1.18, rx: 8.2, rz: 6.4, height: 8.0, kind: 'sandstone_crag' },
  { id: 'dro_18', x: -990, z: -490, rotY: -0.82, rx: 7.4, rz: 5.8, height: 7.0, kind: 'sandstone_crag' },
  { id: 'dro_19', x: -1055, z: -390, rotY: 0.65, rx: 10.2, rz: 7.8, height: 1.6, kind: 'rock_slab' },
  { id: 'dro_20', x: -1140, z: -430, rotY: -1.15, rx: 7.8, rz: 6.2, height: 7.6, kind: 'sandstone_crag' },
  { id: 'dro_21', x: -1215, z: -520, rotY: 0.28, rx: 8.4, rz: 6.6, height: 8.2, kind: 'sandstone_crag' },
  { id: 'dro_22', x: -1135, z: -650, rotY: 1.52, rx: 11.2, rz: 8.6, height: 1.8, kind: 'rock_slab' },
  { id: 'dro_23', x: -1065, z: -785, rotY: -0.58, rx: 8.0, rz: 6.4, height: 7.8, kind: 'sandstone_crag' },
  { id: 'dro_24', x: -895, z: -995, rotY: 0.94, rx: 7.6, rz: 6.0, height: 7.5, kind: 'sandstone_crag' },
  { id: 'dro_25', x: -725, z: -945, rotY: -0.42, rx: 7.2, rz: 5.6, height: 6.8, kind: 'sandstone_crag' },
  { id: 'dro_26', x: -665, z: -835, rotY: 1.32, rx: 10.0, rz: 7.6, height: 1.6, kind: 'rock_slab' },
  { id: 'dro_27', x: -1275, z: -265, rotY: -0.74, rx: 7.4, rz: 5.8, height: 6.6, kind: 'sandstone_crag' },
  { id: 'dro_28', x: -1335, z: -165, rotY: 0.56, rx: 6.8, rz: 5.4, height: 6.0, kind: 'sandstone_crag' },
];

/**
 * Authoritative water surface Y (m) for Rocky Desert streams, grading smoothly
 * from 1.15m inland down to CORAL_COAST_WATER_Y (0.65m) at the Coral Coast estuary.
 */
export function getRockyRiverWaterYAt(z: number): number {
  const seaBlend = 1 - smoothstep(-425, -160, z);
  return ROCKY_RIVER_WATER_Y + (CORAL_COAST_WATER_Y - ROCKY_RIVER_WATER_Y) * seaBlend;
}

/**
 * Authoritative half-width (m) along Rocky Desert streams, widening downstream behind
 * Blighted Gas Marsh and flaring gracefully into the Coral Coast estuary mouth.
 */
export function getRockyRiverHalfWidthAt(baseHalfWidth: number, x: number, z: number, riverIdx: number): number {
  if (riverIdx !== 1) return baseHalfWidth;
  const trunkBonus = 3.2 * smoothstep(740, 1120, x);
  const estuaryFlare = 11.5 * (1 - smoothstep(-465, -270, z));
  return baseHalfWidth + trunkBonus + estuaryFlare;
}

/**
 * 3 Winding Desert Streams converging into a grand main desert river that sweeps east and north
 * behind Blighted Gas Marsh and empties into the Spire Coral Coast turquoise ocean.
 */
export const ROCKY_DESERT_RIVERS: Array<{
  id: string;
  halfWidth: number;
  points: ReadonlyArray<readonly [number, number]>;
}> = [
  {
    id: 'rd_river_north',
    halfWidth: 4.8,
    points: [
      [407, 484],
      [447, 514],
      [491, 544],
      [537, 566],
      [583, 598],
      [627, 632],
      [677, 668],
      [731, 706],
      [759, 738],
    ],
  },
  {
    id: 'rd_river_center',
    halfWidth: 5.6,
    points: [
      [363, 608],
      [413, 626],
      [463, 618],
      [513, 604],
      [563, 602],
      [609, 622],
      [659, 658],
      [713, 696],
      [759, 738],
      [812, 772],
      [865, 790],
      [932, 784],
      [1002, 752],
      [1068, 696],
      [1124, 624],
      [1172, 540],
      [1215, 448],
      [1248, 350],
      [1268, 248],
      [1278, 142],
      [1276, 36],
      [1282, -68],
      [1296, -168],
      [1302, -264],
      [1294, -354],
      [1278, -428],
      [1262, -488],
    ],
  },
  {
    id: 'rd_river_south',
    halfWidth: 4.5,
    points: [
      [391, 738],
      [447, 722],
      [503, 732],
      [561, 754],
      [619, 776],
      [677, 798],
      [733, 818],
      [796, 818],
      [865, 790],
    ],
  },
];

interface RockyRiverChunkBucket {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  // Packed 12 floats per segment: [ax, az, abx, abz, invLenSq, baseHalfW, riverIdx, segIdx, segMinX, segMaxX, segMinZ, segMaxZ]
  segs: Float64Array;
}

const ROCKY_RIVER_CHUNK_BUCKETS: RockyRiverChunkBucket[] = (() => {
  const PAD = 38;
  const buckets: RockyRiverChunkBucket[] = [];
  for (let rIdx = 0; rIdx < ROCKY_DESERT_RIVERS.length; rIdx++) {
    const rev = ROCKY_DESERT_RIVERS[rIdx];
    const pts = rev.points;
    const segCount = pts.length - 1;
    // Split long rivers into small ~5-segment spatial AABB chunks so >90% of Rocky Desert pixels reject in O(1)
    const chunkSize = rIdx === 1 ? 5 : segCount;
    for (let start = 0; start < segCount; start += chunkSize) {
      const end = Math.min(segCount, start + chunkSize);
      const count = end - start;
      const arr = new Float64Array(count * 12);
      let bMinX = Infinity;
      let bMaxX = -Infinity;
      let bMinZ = Infinity;
      let bMaxZ = -Infinity;
      let o = 0;
      for (let i = start; i < end; i++) {
        const ax = pts[i][0];
        const az = pts[i][1];
        const bx = pts[i + 1][0];
        const bz = pts[i + 1][1];
        const abx = bx - ax;
        const abz = bz - az;
        const lenSq = abx * abx + abz * abz;
        const sMinX = Math.min(ax, bx) - PAD;
        const sMaxX = Math.max(ax, bx) + PAD;
        const sMinZ = Math.min(az, bz) - PAD;
        const sMaxZ = Math.max(az, bz) + PAD;
        if (sMinX < bMinX) bMinX = sMinX;
        if (sMaxX > bMaxX) bMaxX = sMaxX;
        if (sMinZ < bMinZ) bMinZ = sMinZ;
        if (sMaxZ > bMaxZ) bMaxZ = sMaxZ;
        arr[o++] = ax;
        arr[o++] = az;
        arr[o++] = abx;
        arr[o++] = abz;
        arr[o++] = lenSq > 1e-6 ? 1 / lenSq : 0;
        arr[o++] = rev.halfWidth;
        arr[o++] = rIdx;
        arr[o++] = i;
        arr[o++] = sMinX;
        arr[o++] = sMaxX;
        arr[o++] = sMinZ;
        arr[o++] = sMaxZ;
      }
      buckets.push({ minX: bMinX, maxX: bMaxX, minZ: bMinZ, maxZ: bMaxZ, segs: arr });
    }
  }
  return buckets;
})();

const ROCKY_RIVER_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of ROCKY_RIVER_CHUNK_BUCKETS) {
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minZ < minZ) minZ = b.minZ;
    if (b.maxZ > maxZ) maxZ = b.maxZ;
  }
  return { minX, maxX, minZ, maxZ };
})();

const rockyRiverScratch = { dist: 999, halfWidth: 5.0, riverIdx: -1 };

function queryRockyRiverNearest(
  x: number,
  z: number,
  out: { dist: number; halfWidth: number; riverIdx: number }
): { dist: number; halfWidth: number; riverIdx: number } {
  if (
    x < ROCKY_RIVER_BOUNDS.minX ||
    x > ROCKY_RIVER_BOUNDS.maxX ||
    z < ROCKY_RIVER_BOUNDS.minZ ||
    z > ROCKY_RIVER_BOUNDS.maxZ
  ) {
    out.dist = 999;
    out.halfWidth = 5.0;
    out.riverIdx = -1;
    return out;
  }
  let bestDistSq = Infinity;
  let bestHalfW = 5.0;
  let bestIdx = -1;

  for (let bIdx = 0; bIdx < ROCKY_RIVER_CHUNK_BUCKETS.length; bIdx++) {
    const bk = ROCKY_RIVER_CHUNK_BUCKETS[bIdx];
    if (x < bk.minX || x > bk.maxX || z < bk.minZ || z > bk.maxZ) continue;
    const segs = bk.segs;
    for (let o = 0; o < segs.length; o += 12) {
      if (x < segs[o + 8] || x > segs[o + 9] || z < segs[o + 10] || z > segs[o + 11]) continue;
      const ax = segs[o];
      const az = segs[o + 1];
      const abx = segs[o + 2];
      const abz = segs[o + 3];
      let proj = ((x - ax) * abx + (z - az) * abz) * segs[o + 4];
      if (proj < 0) proj = 0;
      else if (proj > 1) proj = 1;
      const px = ax + abx * proj;
      const pz = az + abz * proj;
      const dx = x - px;
      const dz = z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        const rIdx = segs[o + 6];
        bestHalfW = getRockyRiverHalfWidthAt(segs[o + 5], px, pz, rIdx) + 0.9 * Math.sin((segs[o + 7] + proj) * 1.9);
        bestIdx = rIdx;
      }
    }
  }
  if (bestIdx === -1) {
    out.dist = 999;
    out.halfWidth = 5.0;
    out.riverIdx = -1;
  } else {
    out.dist = Math.sqrt(bestDistSq);
    out.halfWidth = bestHalfW;
    out.riverIdx = bestIdx;
  }
  return out;
}

/** Fast O(1)-AABB-guarded distance query to the nearest of the 3 winding Southeast Rocky Desert streams. */
export function getRockyRiverInfo(x: number, z: number): { dist: number; halfWidth: number; riverIdx: number } {
  const res = queryRockyRiverNearest(x, z, { dist: 999, halfWidth: 5.0, riverIdx: -1 });
  return res;
}

/** Returns true if world (x, z) lies inside any of the 3 winding Southeast Rocky Desert streams. */
export function isPointInRockyRiver(x: number, z: number, margin = 0): boolean {
  const info = queryRockyRiverNearest(x, z, rockyRiverScratch);
  return info.dist < info.halfWidth + margin;
}

/**
 * 34 Cool Weathered Blue-Grey Fractured Rock Ledges, Stream-Bank Boulders & Stepped Desert Buttes
 * lining the 3 winding streams, expanded SE sweep, eastern canyon behind Blighted Marsh & Coral Coast estuary.
 */
export const ROCKY_DESERT_OUTCROPS: RockyDesertOutcropDef[] = [
  // Hero foreground stream-bank boulders & stepped right-bank rock ledges (rigidly shifted +195, +240)
  { id: 'rdo_1', x: 461, z: 622, rotY: 0.42, rx: 1.9, rz: 1.5, height: 1.7, kind: 'river_boulder' },
  { id: 'rdo_2', x: 469, z: 620, rotY: -0.65, rx: 1.6, rz: 1.3, height: 1.4, kind: 'river_boulder' },
  { id: 'rdo_3', x: 481, z: 628, rotY: 0.28, rx: 8.5, rz: 5.2, height: 2.6, kind: 'rock_ledge' },
  { id: 'rdo_4', x: 499, z: 624, rotY: -0.18, rx: 9.2, rz: 5.8, height: 3.4, kind: 'rock_ledge' },
  { id: 'rdo_5', x: 451, z: 608, rotY: 1.1, rx: 7.4, rz: 4.8, height: 2.2, kind: 'rock_ledge' },
  // Mid-desert weathered blue-grey ledges & stream-crossing granite boulders
  { id: 'rdo_6', x: 527, z: 588, rotY: 0.72, rx: 9.8, rz: 6.4, height: 4.2, kind: 'rock_ledge' },
  { id: 'rdo_7', x: 553, z: 614, rotY: -0.45, rx: 8.2, rz: 5.4, height: 3.1, kind: 'rock_ledge' },
  { id: 'rdo_8', x: 489, z: 536, rotY: 0.55, rx: 7.8, rz: 5.2, height: 3.5, kind: 'rock_ledge' },
  { id: 'rdo_9', x: 591, z: 592, rotY: -0.82, rx: 9.0, rz: 6.0, height: 4.0, kind: 'rock_ledge' },
  { id: 'rdo_10', x: 517, z: 724, rotY: 0.34, rx: 8.6, rz: 5.6, height: 3.6, kind: 'rock_ledge' },
  { id: 'rdo_11', x: 627, z: 656, rotY: 1.25, rx: 2.4, rz: 2.0, height: 2.1, kind: 'river_boulder' },
  { id: 'rdo_12', x: 577, z: 746, rotY: -0.5, rx: 2.2, rz: 1.8, height: 1.9, kind: 'river_boulder' },
  // 4 Sculpted outer-SE weathered rocky desert mesas/buttes
  { id: 'rdo_13', x: 641, z: 562, rotY: 0.4, rx: 18.0, rz: 14.0, height: 16.5, kind: 'desert_butte' },
  { id: 'rdo_14', x: 693, z: 626, rotY: -0.6, rx: 21.0, rz: 15.5, height: 19.0, kind: 'desert_butte' },
  { id: 'rdo_15', x: 653, z: 732, rotY: 0.85, rx: 19.5, rz: 14.5, height: 17.5, kind: 'desert_butte' },
  { id: 'rdo_16', x: 551, z: 806, rotY: -0.25, rx: 17.0, rz: 13.5, height: 15.0, kind: 'desert_butte' },
  // Expanded Southern SE Desert Sweep (rdo_17..rdo_21)
  { id: 'rdo_17', x: 715, z: 920, rotY: 0.52, rx: 20.0, rz: 15.0, height: 18.0, kind: 'desert_butte' },
  { id: 'rdo_18', x: 855, z: 935, rotY: -0.44, rx: 22.0, rz: 16.0, height: 20.0, kind: 'desert_butte' },
  { id: 'rdo_19', x: 965, z: 865, rotY: 0.36, rx: 10.5, rz: 6.4, height: 4.2, kind: 'rock_ledge' },
  { id: 'rdo_20', x: 875, z: 760, rotY: 1.15, rx: 2.5, rz: 2.1, height: 2.2, kind: 'river_boulder' },
  { id: 'rdo_21', x: 1050, z: 745, rotY: -0.68, rx: 9.8, rz: 6.0, height: 3.8, kind: 'rock_ledge' },
  // Mid-Eastern Canyon Flanking the River Behind Blighted Marsh (rdo_22..rdo_29)
  { id: 'rdo_22', x: 1125, z: 710, rotY: 0.78, rx: 19.0, rz: 14.5, height: 17.5, kind: 'desert_butte' },
  { id: 'rdo_23', x: 1085, z: 575, rotY: -0.35, rx: 10.0, rz: 6.2, height: 4.0, kind: 'rock_ledge' },
  { id: 'rdo_24', x: 1225, z: 555, rotY: 0.46, rx: 20.0, rz: 15.0, height: 18.5, kind: 'desert_butte' },
  { id: 'rdo_25', x: 1170, z: 445, rotY: 1.22, rx: 9.4, rz: 5.8, height: 3.6, kind: 'rock_ledge' },
  { id: 'rdo_26', x: 1295, z: 420, rotY: -0.58, rx: 18.5, rz: 14.0, height: 17.0, kind: 'desert_butte' },
  { id: 'rdo_27', x: 1225, z: 290, rotY: 0.85, rx: 2.6, rz: 2.2, height: 2.3, kind: 'river_boulder' },
  { id: 'rdo_28', x: 1325, z: 240, rotY: -0.22, rx: 10.2, rz: 6.4, height: 4.2, kind: 'rock_ledge' },
  { id: 'rdo_29', x: 1335, z: 85, rotY: 0.64, rx: 19.5, rz: 15.0, height: 18.0, kind: 'desert_butte' },
  // Northern Coastal Canyon & Estuary Overlook Approaching Coral Coast (rdo_30..rdo_34)
  { id: 'rdo_30', x: 1220, z: 40, rotY: 1.04, rx: 9.2, rz: 5.6, height: 3.5, kind: 'rock_ledge' },
  { id: 'rdo_31', x: 1338, z: -95, rotY: -0.48, rx: 9.8, rz: 6.0, height: 4.0, kind: 'rock_ledge' },
  { id: 'rdo_32', x: 1242, z: -135, rotY: 0.32, rx: 2.5, rz: 2.0, height: 2.1, kind: 'river_boulder' },
  { id: 'rdo_33', x: 1345, z: -245, rotY: -0.74, rx: 18.0, rz: 13.5, height: 16.5, kind: 'desert_butte' },
  { id: 'rdo_34', x: 1248, z: -325, rotY: 0.56, rx: 8.8, rz: 5.4, height: 3.2, kind: 'rock_ledge' },
];

export interface ToxicGasExposure {
  inGas: boolean;
  triggered: boolean;
  /** 0..1 gas density intensity (strongest near spire core & fully spread fog) */
  intensity: number;
  damagePerSec: number;
  nearestSpire: ToxicSpireDef | null;
  dist: number;
  /** Live active ground-fog radius (meters) of the strongest affecting spire */
  activeFogRadius: number;
  /** Live 0..1 spread factor of the strongest affecting spire */
  fogSpread01: number;
}

export const TOXIC_SPIRE_FOG_MIN_RADIUS = 2.4;

/** Maps a spire's 0..1 slow fog spread progress into its live ground-hugging hazard radius (meters). */
export function computeToxicSpireFogRadius(maxGasRadius: number, fogSpread01: number): number {
  const s = Math.max(0, Math.min(1, fogSpread01));
  if (s <= 0.02) return 0;
  return TOXIC_SPIRE_FOG_MIN_RADIUS + (maxGasRadius - TOXIC_SPIRE_FOG_MIN_RADIUS) * Math.pow(s, 0.85);
}

/**
 * Ramping toxic gas damage curve (HP/s) for unprotected players:
 *  - First ~1.0s deals only minor warning damage (~3.1 HP total)
 *  - Escalates steeply thereafter up to ~42 HP/s (lethal around ~5.2s of continuous exposure)
 */
export function computeRampingToxicGasDps(
  exposureSec: number,
  baseSpireDps = 9,
  fogIntensity = 1
): number {
  const e = Math.max(0, exposureSec);
  const rawDps = Math.min(42, 2.0 + 1.2 * e + 1.6 * e * e);
  const spireMul = Math.max(0.75, baseSpireDps / 9);
  const densityMul = 0.78 + 0.28 * Math.max(0, Math.min(1, fogIntensity));
  return rawDps * spireMul * densityMul;
}

/** Fast O(1) check whether `(x, z)` lies inside any padded biome zone that contains Toxic Spires (Blighted Gas Marsh or Crimson Fungal Ravine). */
export function isPointNearAnyToxicSpireZone(x: number, z: number): boolean {
  const effRz = z < TOXIC_MARSH_CENTER_Z ? TOXIC_MARSH_RZ + Math.max(0, x - 650) * 0.46 : TOXIC_MARSH_RZ;
  const ex = (x - TOXIC_MARSH_CENTER_X) / (TOXIC_MARSH_RX + 42);
  const ez = (z - TOXIC_MARSH_CENTER_Z) / (effRz + 42);
  if (ex * ex + ez * ez <= 1) return true;
  if (
    x >= FUNGAL_MYCELIUM_BOUNDS.minX - 42 &&
    x <= FUNGAL_MYCELIUM_BOUNDS.maxX + 42 &&
    z >= FUNGAL_MYCELIUM_BOUNDS.minZ - 42 &&
    z <= FUNGAL_MYCELIUM_BOUNDS.maxZ + 42
  ) {
    return true;
  }
  return false;
}

/** Fast O(1)-guarded proximity & dynamic spreading ground-fog check for all world Toxic Spires (Marsh & Crimson Fungal Ravine). */
export function getToxicGasExposureAt(
  x: number,
  z: number,
  spireFogMap?: Record<string, ToxicSpireFogState>,
  eyeY?: number
): ToxicGasExposure {
  if (!isPointNearAnyToxicSpireZone(x, z)) {
    return {
      inGas: false,
      triggered: false,
      intensity: 0,
      damagePerSec: 0,
      nearestSpire: null,
      dist: Infinity,
      activeFogRadius: 0,
      fogSpread01: 0,
    };
  }

  let nearest: ToxicSpireDef | null = null;
  let bestDist = Infinity;
  let triggered = false;
  let maxIntensity = 0;
  let maxDamage = 0;
  let maxActiveRadius = 0;
  let maxSpread = 0;

  const hasDynamicMap = spireFogMap !== undefined;
  const heightAboveGround = eyeY !== undefined ? eyeY - getTerrainHeight(x, z) : 0;

  for (const sp of TOXIC_SPIRES) {
    const d = Math.hypot(x - sp.x, z - sp.z);
    if (d < bestDist) {
      bestDist = d;
      nearest = sp;
    }
    if (d <= sp.triggerRadius) {
      triggered = true;
    }

    const spread = hasDynamicMap ? Math.max(0, Math.min(1, spireFogMap[sp.id]?.fogSpread01 ?? 0)) : 1;
    const effRadius = hasDynamicMap ? computeToxicSpireFogRadius(sp.gasRadius, spread) : sp.gasRadius;

    if (effRadius > 0 && d <= effRadius) {
      // Ground-settling miasma stays low except directly above the spire mouth; high jetpack flight clears it
      if (eyeY !== undefined && heightAboveGround > 5.8 && d > 3.5) {
        continue;
      }
      const radialT = Math.max(0, Math.min(1, 1 - d / effRadius));
      const inten = hasDynamicMap
        ? Math.min(1, (0.3 + radialT * 0.7) * (0.42 + spread * 0.58))
        : Math.min(1, 0.35 + radialT * 0.85);
      if (inten > maxIntensity) maxIntensity = inten;
      if (sp.damagePerSec > maxDamage) maxDamage = sp.damagePerSec;
      if (effRadius > maxActiveRadius) maxActiveRadius = effRadius;
      if (spread > maxSpread) maxSpread = spread;
    }
  }

  return {
    inGas: maxDamage > 0,
    triggered,
    intensity: maxIntensity,
    damagePerSec: maxDamage,
    nearestSpire: nearest,
    dist: bestDist,
    activeFogRadius: maxActiveRadius,
    fogSpread01: maxSpread,
  };
}

/** Reflective shallow alien marsh pools across spawn, NE Wetland Lagoons, frontier basins & Blighted Gas Marsh. */
export const MARSH_POOLS: MarshPoolDef[] = [
  // Starter clearing pools (kept accessible for early Coolant Water)
  { x: 18.5, z: -2.0, rx: 6.4, rz: 4.8, rot: 0.35 },
  { x: -18.5, z: -20.5, rx: 6.8, rz: 5.0, rot: 0.6 },
  { x: 24.0, z: -28.0, rx: 7.4, rz: 5.2, rot: 0.45 },

  // NE Bio-Teal Marsh Lagoon Biome (pushed outside r >= 280m, cleanly outside COAST_SPIRE_RIM_POLYGON)
  { x: 230, z: -175, rx: 14.5, rz: 9.8, rot: 0.25 },
  { x: 268, z: -145, rx: 12.0, rz: 8.4, rot: -0.45 },
  { x: 308, z: -105, rx: 16.0, rz: 10.5, rot: 0.32 },
  { x: 185, z: -225, rx: 13.5, rz: 9.2, rot: -0.3 },
  { x: 295, z: -45, rx: 12.5, rz: 8.0, rot: 0.52 },
  { x: 342, z: -28, rx: 11.0, rz: 7.4, rot: -0.22 },
  { x: 145, z: -250, rx: 12.0, rz: 8.5, rot: 0.18 },

  // Mid & Outer Frontier Oases / Mires across NW, SW, SE (pushed outside r >= 295m)
  { x: -260, z: -170, rx: 9.5, rz: 6.4, rot: 0.4 },
  { x: -275, z: 115, rx: 11.2, rz: 7.5, rot: -0.35 },
  { x: -295, z: 215, rx: 12.8, rz: 8.4, rot: 0.28 },
  { x: 230, z: 275, rx: 10.5, rz: 7.0, rot: 0.5 },
  { x: -140, z: 305, rx: 11.5, rz: 7.2, rot: -0.15 },
  { x: -245, z: -295, rx: 10.0, rz: 6.8, rot: 0.48 },

  // Expanded Eastern Blighted Gas Marsh — 32 sprawling dark reflective swamp pools & rust-crimson mudflats
  { x: 483, z: 149, rx: 18.0, rz: 12.5, rot: 0.22, variant: 'toxic_marsh' },
  { x: 511, z: 189, rx: 20.5, rz: 13.0, rot: -0.35, variant: 'toxic_marsh' },
  { x: 519, z: 125, rx: 17.5, rz: 11.5, rot: 0.48, variant: 'toxic_marsh' },
  { x: 549, z: 159, rx: 22.0, rz: 14.5, rot: 0.15, variant: 'toxic_marsh' },
  { x: 567, z: 207, rx: 19.5, rz: 12.5, rot: -0.28, variant: 'toxic_marsh' },
  { x: 581, z: 121, rx: 18.5, rz: 12.0, rot: 0.36, variant: 'toxic_marsh' },
  { x: 599, z: 163, rx: 21.0, rz: 13.5, rot: -0.18, variant: 'toxic_marsh' },
  { x: 617, z: 211, rx: 17.0, rz: 11.5, rot: 0.42, variant: 'toxic_marsh' },
  { x: 641, z: 149, rx: 19.0, rz: 12.5, rot: -0.4, variant: 'toxic_marsh' },
  { x: 543, z: 87, rx: 16.5, rz: 10.8, rot: 0.3, variant: 'toxic_marsh' },
  { x: 603, z: 85, rx: 15.5, rz: 10.2, rot: -0.25, variant: 'toxic_marsh' },
  { x: 567, z: 253, rx: 16.0, rz: 10.5, rot: 0.12, variant: 'toxic_marsh' },
  // Western edge & southern marsh pools
  { x: 422, z: 165, rx: 17.0, rz: 11.2, rot: 0.31, variant: 'toxic_marsh' },
  { x: 452, z: 245, rx: 18.5, rz: 12.0, rot: -0.22, variant: 'toxic_marsh' },
  { x: 638, z: 285, rx: 19.5, rz: 12.8, rot: 0.18, variant: 'toxic_marsh' },
  // Central-East deep marsh mirror basins
  { x: 695, z: 125, rx: 22.5, rz: 14.5, rot: -0.32, variant: 'toxic_marsh' },
  { x: 725, z: 215, rx: 24.0, rz: 15.0, rot: 0.24, variant: 'toxic_marsh' },
  { x: 748, z: 305, rx: 19.0, rz: 12.2, rot: -0.15, variant: 'toxic_marsh' },
  { x: 765, z: 72, rx: 18.0, rz: 11.8, rot: 0.41, variant: 'toxic_marsh' },
  { x: 795, z: 165, rx: 23.0, rz: 14.6, rot: -0.26, variant: 'toxic_marsh' },
  { x: 825, z: 255, rx: 21.0, rz: 13.5, rot: 0.19, variant: 'toxic_marsh' },
  { x: 848, z: 335, rx: 17.5, rz: 11.4, rot: -0.38, variant: 'toxic_marsh' },
  { x: 865, z: 95, rx: 20.5, rz: 13.2, rot: 0.28, variant: 'toxic_marsh' },
  { x: 895, z: 195, rx: 22.0, rz: 14.0, rot: -0.14, variant: 'toxic_marsh' },
  { x: 912, z: 285, rx: 18.5, rz: 12.0, rot: 0.35, variant: 'toxic_marsh' },
  // Far-East mire flats beneath the Spire Coast SE Wing
  { x: 935, z: 38, rx: 17.5, rz: 11.2, rot: -0.29, variant: 'toxic_marsh' },
  { x: 965, z: 128, rx: 21.5, rz: 13.8, rot: 0.21, variant: 'toxic_marsh' },
  { x: 992, z: 218, rx: 20.0, rz: 12.8, rot: -0.33, variant: 'toxic_marsh' },
  { x: 1018, z: 65, rx: 18.5, rz: 11.8, rot: 0.16, variant: 'toxic_marsh' },
  { x: 1042, z: 155, rx: 19.5, rz: 12.5, rot: -0.24, variant: 'toxic_marsh' },
  { x: 1062, z: 242, rx: 17.0, rz: 11.0, rot: 0.4, variant: 'toxic_marsh' },
  { x: 1085, z: 108, rx: 16.5, rz: 10.8, rot: -0.19, variant: 'toxic_marsh' },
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

export function createEmptyBiomeWeights(): BiomeWeights {
  return {
    starter_meadow: 0,
    basalt_ridge: 0,
    marsh_lagoon: 0,
    amber_canyon: 0,
    cryo_timber: 0,
    red_forest: 0,
    lake_forest: 0,
    coral_coast: 0,
    dune_forest: 0,
    dune_desert: 0,
    rocky_desert: 0,
    toxic_marsh: 0,
    uesc_base: 0,
    titan_forest: 0,
    spire_cliffs: 0,
    blue_crater: 0,
    fungal_mycelium: 0,
  };
}

const biomeAtScratch: BiomeWeights = createEmptyBiomeWeights();
const terrainBwScratch: BiomeWeights = createEmptyBiomeWeights();

// Auto-derived outer bounding radius covering all inner pocket biomes (Coral Coast, Eastern Rocky Desert, Far-West Blue Crater, Far-North UESC Base & NW Dune Desert are evaluated identically in both inner and outer paths so the outer ring stays on the fast path!)
const MAX_INNER_POCKET_BIOME_RADIUS = Math.max(
  295, // expanded central starter_meadow outer radius
  Math.hypot(TOXIC_MARSH_CENTER_X, TOXIC_MARSH_CENTER_Z) + TOXIC_MARSH_RADIUS * 1.25,
  Math.hypot(TITAN_FOREST_CENTER_X, TITAN_FOREST_CENTER_Z) + TITAN_FOREST_RADIUS + 46,
  ...LAKE_FOREST_POLYGON.map(([px, pz]) => Math.hypot(px, pz) + 32),
  ...WESTERN_HIGHLAND_POLYGON.map(([px, pz]) => Math.hypot(px, pz) + 48),
  ...DUNE_FOREST_POLYGON.map(([px, pz]) => Math.hypot(px, pz) + 40),
  Math.hypot(ROCKY_DESERT_CENTER_X, ROCKY_DESERT_CENTER_Z) + ROCKY_DESERT_RADIUS + 54
);

function evalDuneDesertRawWeight(x: number, z: number, outerW: number): number {
  const sdf = getDuneDesertSdf(x, z);
  if (sdf >= 44) return 0;
  const edgeWarp =
    14.0 * Math.sin(x * 0.014 + z * 0.013) +
    8.0 * Math.cos(x * 0.022 - z * 0.019);
  return (1 - smoothstep(-10, 24, sdf + edgeWarp)) * outerW;
}

function evalFungalMyceliumRawWeight(x: number, z: number, outerW: number): number {
  if (x > 295 || z > -220) return 0;
  const sdf = getFungalMyceliumSdf(x, z);
  if (sdf >= 44) return 0;
  const edgeWarp =
    11.0 * Math.sin(x * 0.016 - z * 0.015) +
    6.5 * Math.cos(x * 0.023 + z * 0.02);
  return (1 - smoothstep(-10, 22, sdf + edgeWarp)) * outerW;
}

function evalUescBaseWeight(x: number, z: number, outerW: number): number {
  if (
    x < UESC_BASE_CENTER_X - 138 ||
    x > UESC_BASE_CENTER_X + 142 ||
    z < UESC_BASE_CENTER_Z - 114 ||
    z > UESC_BASE_CENTER_Z + 124
  ) {
    return 0;
  }
  const polySdf = getUescConcreteSdf(x, z);
  const edgeWarp = 3.2 * Math.sin(x * 0.065 + z * 0.052) + 2.0 * Math.cos(x * 0.11 - z * 0.09);
  return (1 - smoothstep(-6, 18, polySdf + edgeWarp)) * outerW;
}

function evalBlueCraterWeight(x: number, z: number, outerW: number): number {
  const bdx = x - BLUE_CRATER_CENTER_X;
  const bdz = z - BLUE_CRATER_CENTER_Z;
  const maxR = BLUE_CRATER_RADIUS + 50;
  if (bdx < -maxR || bdx > maxR || bdz < -maxR || bdz > maxR) return 0;
  const craterDist = Math.sqrt(bdx * bdx + bdz * bdz);
  if (craterDist >= maxR) return 0;
  const ang = Math.atan2(bdz, bdx);
  const organicWarp =
    16 * Math.sin(ang * 3 - 0.8) + 10 * Math.cos(ang * 4 + 0.5) + 5.5 * Math.sin(x * 0.02 + z * 0.019);
  const effectiveR = BLUE_CRATER_RADIUS + organicWarp;
  return (1 - smoothstep(effectiveR - 34, effectiveR + 14, craterDist)) * outerW;
}

function evalOuterCoralCoastWeight(x: number, z: number, neCorridor: number): number {
  const kdx = x - CORAL_COAST_CENTER_X;
  const kdz = z - CORAL_COAST_CENTER_Z;
  const coastDist = Math.sqrt(kdx * kdx + kdz * kdz);
  if (coastDist < CORAL_COAST_RADIUS + 48) {
    const ang = Math.atan2(kdz, kdx);
    const organicWarp =
      14 * Math.sin(ang * 3 + 0.6) + 9 * Math.cos(ang * 5 - 0.5) + 5 * Math.sin(x * 0.019 - z * 0.021);
    const effectiveR = CORAL_COAST_RADIUS + organicWarp;
    const pocketW = 1 - smoothstep(effectiveR - 36, effectiveR + 14, coastDist);
    return Math.max(pocketW, neCorridor);
  }
  return neCorridor;
}

/**
 * Zero-allocation variant of `getBiomeWeights` writing all 16 biome weights into `out`.
 * Use in hot loops (terrain generation, chunk streaming, map baking) to avoid per-sample GC churn.
 */
export function getBiomeWeightsInto(x: number, z: number, out: BiomeWeights): BiomeWeights {
  const dist = Math.sqrt(x * x + z * z);
  if (dist > MAX_INNER_POCKET_BIOME_RADIUS) {
    const eastT = smoothstep(-24, 24, x);
    const southT = smoothstep(-24, 24, z);
    const westT = 1 - eastT;
    const northT = 1 - southT;
    const coralCoastW = x > 0 && z < 0 ? evalOuterCoralCoastWeight(x, z, getNeOceanCorridorMask(x, z)) : 0;
    let rockyDesertW = 0;
    if (coralCoastW < 0.999) {
      const rawEast = evalRockyDesertEastRawWeight(x, z);
      if (rawEast > 0) {
        const spireClamp = z < 55 ? 1 - smoothstep(0.35, 0.85, getCoastSpireRimMask(x, z)) : 1;
        rockyDesertW = rawEast * spireClamp * (1 - coralCoastW);
      }
    }
    const blueCraterW = x < 0 ? evalBlueCraterWeight(x, z, 1) : 0;
    const uescBaseW = z < UESC_BASE_CENTER_Z + 125 ? evalUescBaseWeight(x, z, 1) : 0;
    const duneDesertW = x < -200 && z < 0 ? evalDuneDesertRawWeight(x, z, 1) * (1 - blueCraterW) * (1 - uescBaseW) : 0;
    const fungalMyceliumW =
      x < 295 && z < -220
        ? evalFungalMyceliumRawWeight(x, z, 1) * (1 - uescBaseW) * (1 - duneDesertW) * (1 - coralCoastW)
        : 0;
    const nonPocketOuter = Math.max(
      0,
      1 - coralCoastW - rockyDesertW - blueCraterW - uescBaseW - duneDesertW - fungalMyceliumW
    );
    out.starter_meadow = 0;
    out.basalt_ridge = nonPocketOuter * westT * northT;
    out.marsh_lagoon = nonPocketOuter * eastT * northT;
    out.amber_canyon = nonPocketOuter * eastT * southT;
    out.cryo_timber = nonPocketOuter * westT * southT;
    out.red_forest = 0;
    out.lake_forest = 0;
    out.coral_coast = coralCoastW;
    out.dune_forest = 0;
    out.dune_desert = duneDesertW;
    out.rocky_desert = rockyDesertW;
    out.toxic_marsh = 0;
    out.uesc_base = uescBaseW;
    out.titan_forest = 0;
    out.spire_cliffs = 0;
    out.blue_crater = blueCraterW;
    out.fungal_mycelium = fungalMyceliumW;
    return out;
  }
  const starterW = 1 - smoothstep(235, 295, dist);
  const outerW = 1 - starterW;

  // Smooth quadrant transition band (~44m wide) so biome edges blend organically
  const eastT = smoothstep(-24, 24, x);
  const southT = smoothstep(-24, 24, z);
  const westT = 1 - eastT;
  const northT = 1 - southT;

  // Organically contoured eastern Blighted Gas Marsh basin meshing with Spire Coast SE Wing (N) & Rocky Desert (S)
  const effMarshRz = z < TOXIC_MARSH_CENTER_Z ? TOXIC_MARSH_RZ + Math.max(0, x - 650) * 0.46 : TOXIC_MARSH_RZ;
  const mdx = (x - TOXIC_MARSH_CENTER_X) / TOXIC_MARSH_RX;
  const mdz = (z - TOXIC_MARSH_CENTER_Z) / effMarshRz;
  const marshNormDist = Math.sqrt(mdx * mdx + mdz * mdz);
  let toxicMarshW = 0;
  if (marshNormDist < 1.24) {
    const ang = Math.atan2(mdz, mdx);
    const organicWarp =
      0.068 * Math.sin(ang * 3 + 0.6) +
      0.044 * Math.cos(ang * 5 - 1.1) +
      0.022 * Math.sin(x * 0.014 - z * 0.015);
    const eff = 1.0 + organicWarp;
    const rawMarshW = (1 - smoothstep(eff - 0.14, eff + 0.06, marshNormDist)) * outerW;
    // Let Spire Coast SE Wing cliff bluffs rise cleanly straight out of the northern marsh mudflats!
    const spireRimClamp = 1 - smoothstep(0.35, 0.85, getCoastSpireRimMask(x, z));
    toxicMarshW = rawMarshW * spireRimClamp;
  }

  // Northern UESC Forward Base (`uesc_base`): clean octagonal Pinwheel concrete compound polygon
  const uescBaseW = evalUescBaseWeight(x, z, outerW);

  // Southern Ancient Titan Forest (`titan_forest`): grand expanded elliptical rainforest meshing with Lake Forest (W) & Rocky Desert (E)
  const tdx = (x - TITAN_FOREST_CENTER_X) / TITAN_FOREST_RX;
  const tdz = (z - TITAN_FOREST_CENTER_Z) / TITAN_FOREST_RZ;
  const titanNormDist = Math.sqrt(tdx * tdx + tdz * tdz);
  let titanForestW = 0;
  if (titanNormDist < 1.24) {
    const ang = Math.atan2(tdz, tdx);
    const organicWarp =
      0.065 * Math.sin(ang * 3 - 0.5) +
      0.042 * Math.cos(ang * 5 + 0.9) +
      0.022 * Math.sin(x * 0.015 + z * 0.016);
    const eff = 1.0 + organicWarp;
    titanForestW = (1 - smoothstep(eff - 0.14, eff + 0.06, titanNormDist)) * outerW;
  }

  // Far-West Elevated Blue Crater Lake (`blue_crater`): deep sapphire crater lake, sandy beaches,
  // stepped sedimentary shale platforms & upper dried prehistoric coral seabed!
  const blueCraterW = evalBlueCraterWeight(x, z, outerW);

  // Monumental Western Highland Escarpment (`WESTERN_HIGHLAND_POLYGON`):
  // Towering ~50–66m sheer rocky escarpment facing Spawn & Red Bamboo Fields!
  // - Northern zone (`spire_cliffs`): substantial elevated rocky highlands + selective high-altitude Maze Canyon sector
  // - Southern zone (`red_forest`): elevated ~50–66m Crimson Red Forest plateaus + ~28–38m elevated interior valleys!
  let spireCliffsW = 0;
  let redForestW = 0;
  const whSdf = getWesternHighlandSdf(x, z);
  if (whSdf < 48) {
    const edgeWarp =
      11.0 * Math.sin(z * 0.017 + 0.6) +
      7.0 * Math.cos(x * 0.021 - z * 0.013) +
      4.5 * Math.sin((x + z) * 0.028);
    // Crisp sheer outer escarpment boundary (~24m transition -> ~55m sheer rock wall facing Spawn!)
    const highlandW = (1 - smoothstep(-6, 20, whSdf + edgeWarp)) * outerW;
    if (highlandW > 0.0005) {
      // Keep original zSplit ≈ 112 over the original eastern highland (x > -625),
      // and sweep south to z ≈ 397 across the newly expanded western Maze Cliffs lobe (x < -735)
      // so the entire red-shaded western & SW expansion belongs to Maze Cliffs!
      const westLobeT = 1 - smoothstep(-735, -625, x);
      const zSplit =
        112 +
        285 * westLobeT +
        24 * Math.sin(x * 0.017 + 0.45) +
        12 * Math.cos(x * 0.031 - 0.5);
      const redShare = smoothstep(zSplit - 28, zSplit + 28, z);
      spireCliffsW = highlandW * (1 - redShare) * (1 - blueCraterW);
      redForestW = highlandW * redShare;
    }
  }

  // Expanded SSW Jade Lake Forest (`lake_forest`): sweeps inward to Central Spawn between Red Forest & Titan Forest,
  // and broadly outward toward the southern basin! Red Forest keeps its elevated escarpment while Lake Forest hugs both seams cleanly.
  let lakeForestW = 0;
  const lfSdf = getLakeForestSdf(x, z);
  if (lfSdf < 48) {
    const edgeWarp =
      10.0 * Math.sin(z * 0.016 - 0.5) +
      6.5 * Math.cos(x * 0.019 + z * 0.014) +
      4.0 * Math.sin((x - z) * 0.024);
    lakeForestW = (1 - smoothstep(-6, 20, lfSdf + edgeWarp)) * outerW * (1 - redForestW);
  }
  if (titanForestW > 0 && lakeForestW > 0) {
    // Let Jade Lake Forest's water basin, beaches & eastern cliff shore keep clean priority with zero seam gap!
    titanForestW *= 1 - lakeForestW;
  }

  // Northeast Tropical Coral Archipelago Coastline (`coral_coast`): sandy blue-palm islands, shallow coral sea & open NE ocean!
  const kdx = x - CORAL_COAST_CENTER_X;
  const kdz = z - CORAL_COAST_CENTER_Z;
  const coastDist = Math.sqrt(kdx * kdx + kdz * kdz);
  let coralCoastW = 0;
  const neCorridor = x > 0 && z < 0 ? getNeOceanCorridorMask(x, z) : 0;
  if (coastDist < CORAL_COAST_RADIUS + 48 || neCorridor > 0.01) {
    const ang = Math.atan2(kdz, kdx);
    const organicWarp =
      14 * Math.sin(ang * 3 + 0.6) + 9 * Math.cos(ang * 5 - 0.5) + 5 * Math.sin(x * 0.019 - z * 0.021);
    const effectiveR = CORAL_COAST_RADIUS + organicWarp;
    const pocketW = 1 - smoothstep(effectiveR - 36, effectiveR + 14, coastDist);
    coralCoastW = Math.max(pocketW, neCorridor) * outerW;
  }

  // Inland-NE Sunlit Dune Forest (`dune_forest`): expanded coastal sand dunes hugging Spire Coast NW arm
  // all the way north to UESC Sector 07 -> inland rocky limestone terraces & apricot/emerald forest!
  let duneForestW = 0;
  const dfSdf = getDuneForestSdf(x, z);
  if (dfSdf < 44) {
    const edgeWarp =
      8.0 * Math.sin(z * 0.017 + 0.4) +
      5.0 * Math.cos(x * 0.021 - z * 0.015);
    const rawDuneW = (1 - smoothstep(-6, 18, dfSdf + edgeWarp)) * outerW;
    duneForestW = rawDuneW * (1 - uescBaseW) * (1 - coralCoastW);
  }

  // Large Northwest Terracotta Dune Desert (`dune_desert`) sweeping across the entire NW frontier to the outer rim, Blue Crater & Maze Cliffs!
  const rawDesertW = x < -200 && z < 0 ? evalDuneDesertRawWeight(x, z, outerW) : 0;
  const duneDesertW = rawDesertW * (1 - uescBaseW) * (1 - spireCliffsW) * (1 - blueCraterW);

  // North-Northwest Crimson Fungal Ravine (`fungal_mycelium`) encompassing UESC Sector 07 between Dune Desert & Dune Forest!
  const rawFungalW = x < 295 && z < -220 ? evalFungalMyceliumRawWeight(x, z, outerW) : 0;
  const fungalMyceliumW = rawFungalW * (1 - uescBaseW) * (1 - duneForestW) * (1 - duneDesertW) * (1 - coralCoastW);

  // Southeast Pale-Sand Rocky Desert (`rocky_desert`) — core SE basin unioned smoothly with the
  // eastern pale-sand corridor sweeping behind Blighted Gas Marsh to connect to Spire Coral Coast!
  let rockyDesertW = 0;
  if (toxicMarshW < 0.999 && titanForestW < 0.999 && coralCoastW < 0.999) {
    const rsdx = x - ROCKY_DESERT_CENTER_X;
    const rsdz = z - ROCKY_DESERT_CENTER_Z;
    const rockyDist = Math.sqrt(rsdx * rsdx + rsdz * rsdz);
    let rawCoreRockyW = 0;
    if (rockyDist < ROCKY_DESERT_RADIUS + 54) {
      const ang = Math.atan2(rsdz, rsdx);
      const organicWarp =
        18 * Math.sin(ang * 3 - 0.5) + 12 * Math.cos(ang * 5 + 0.6) + 6 * Math.sin(x * 0.018 - z * 0.016);
      const effectiveR = ROCKY_DESERT_RADIUS + organicWarp;
      rawCoreRockyW = (1 - smoothstep(effectiveR - 42, effectiveR + 18, rockyDist)) * outerW;
    }
    const rawEastRockyW = rawCoreRockyW < 0.999 ? evalRockyDesertEastRawWeight(x, z) * outerW : 0;
    const rawRockyW = rawCoreRockyW >= rawEastRockyW ? rawCoreRockyW : rawEastRockyW;
    if (rawRockyW > 0) {
      // Exact complement clamps guarantee zero Amber Canyon / Marsh Lagoon slivers along shared seams
      // while giving Blighted Marsh, Titan Forest, Spire Coast bluffs & Coral Coast clean priority!
      const spireRimClamp = z < 55 ? 1 - smoothstep(0.35, 0.85, getCoastSpireRimMask(x, z)) : 1;
      rockyDesertW = rawRockyW * (1 - toxicMarshW) * (1 - titanForestW) * spireRimClamp * (1 - coralCoastW);
    }
  }

  const rawPocketSum =
    toxicMarshW +
    uescBaseW +
    titanForestW +
    spireCliffsW +
    blueCraterW +
    redForestW +
    lakeForestW +
    coralCoastW +
    duneForestW +
    duneDesertW +
    rockyDesertW +
    fungalMyceliumW;
  let pocketScale = 1;
  if (rawPocketSum > outerW && rawPocketSum > 1e-6) {
    // Normalize overlapping pocket biomes so total biome weights ALWAYS sum to 1.0 (zero double-added terrain elevation!)
    pocketScale = outerW / rawPocketSum;
  }
  const nToxic = toxicMarshW * pocketScale;
  const nUesc = uescBaseW * pocketScale;
  const nTitan = titanForestW * pocketScale;
  const nCliffs = spireCliffsW * pocketScale;
  const nCrater = blueCraterW * pocketScale;
  const nRedForest = redForestW * pocketScale;
  const nLakeForest = lakeForestW * pocketScale;
  const nCoralCoast = coralCoastW * pocketScale;
  const nDuneForest = duneForestW * pocketScale;
  const nDuneDesert = duneDesertW * pocketScale;
  const nRockyDesert = rockyDesertW * pocketScale;
  const nFungalMycelium = fungalMyceliumW * pocketScale;
  const nonPocketOuter = Math.max(
    0,
    outerW -
      (nToxic +
        nUesc +
        nTitan +
        nCliffs +
        nCrater +
        nRedForest +
        nLakeForest +
        nCoralCoast +
        nDuneForest +
        nDuneDesert +
        nRockyDesert +
        nFungalMycelium)
  );

  out.starter_meadow = starterW;
  out.basalt_ridge = nonPocketOuter * westT * northT;
  out.marsh_lagoon = nonPocketOuter * eastT * northT;
  out.amber_canyon = nonPocketOuter * eastT * southT;
  out.cryo_timber = nonPocketOuter * westT * southT;
  out.red_forest = nRedForest;
  out.lake_forest = nLakeForest;
  out.coral_coast = nCoralCoast;
  out.dune_forest = nDuneForest;
  out.dune_desert = nDuneDesert;
  out.rocky_desert = nRockyDesert;
  out.toxic_marsh = nToxic;
  out.uesc_base = nUesc;
  out.titan_forest = nTitan;
  out.spire_cliffs = nCliffs;
  out.blue_crater = nCrater;
  out.fungal_mycelium = nFungalMycelium;
  return out;
}

/**
 * Smooth continuous biome weights across the 3.0 km Tau Ceti IV map:
 * - Center (r < 68m): Starter Meadow
 * - Mid-East Basin (~(340, 60), r ~148m): Blighted Gas Marsh (toxic spires & dark reflective swamp pools)
 * - NW (x < 0, z < 0): Obsidian Basalt Ridge
 * - NE (x >= 0, z < 0): Bio-Teal Marsh Lagoons
 * - SE (x >= 0, z >= 0): Amber Canyon Badlands
 * - SW (x < 0, z >= 0): Cryo-Mist Timberlands
 */
export function getBiomeWeights(x: number, z: number): BiomeWeights {
  return getBiomeWeightsInto(x, z, createEmptyBiomeWeights());
}

export function getBiomeAt(x: number, z: number): BiomeId {
  const w = getBiomeWeightsInto(x, z, biomeAtScratch);
  let best: BiomeId = 'starter_meadow';
  let max = w.starter_meadow;
  if (w.uesc_base > max) {
    max = w.uesc_base;
    best = 'uesc_base';
  }
  if (w.titan_forest > max) {
    max = w.titan_forest;
    best = 'titan_forest';
  }
  if (w.spire_cliffs > max) {
    max = w.spire_cliffs;
    best = 'spire_cliffs';
  }
  if (w.blue_crater > max) {
    max = w.blue_crater;
    best = 'blue_crater';
  }
  if (w.red_forest > max) {
    max = w.red_forest;
    best = 'red_forest';
  }
  if (w.lake_forest > max) {
    max = w.lake_forest;
    best = 'lake_forest';
  }
  if (w.coral_coast > max) {
    max = w.coral_coast;
    best = 'coral_coast';
  }
  if (w.dune_forest > max) {
    max = w.dune_forest;
    best = 'dune_forest';
  }
  if (w.dune_desert > max) {
    max = w.dune_desert;
    best = 'dune_desert';
  }
  if (w.rocky_desert > max) {
    max = w.rocky_desert;
    best = 'rocky_desert';
  }
  if (w.fungal_mycelium > max) {
    max = w.fungal_mycelium;
    best = 'fungal_mycelium';
  }
  if (w.toxic_marsh > max) {
    max = w.toxic_marsh;
    best = 'toxic_marsh';
  }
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

/**
 * Exact signed distance (m) to the asymmetric 18-vertex fractured UESC concrete compound polygon.
 * Negative inside the concrete apron, 0 on the broken edge, positive outside. O(1) AABB guarded.
 */
export function getUescConcreteSdf(x: number, z: number): number {
  if (
    x < UESC_BASE_CENTER_X - 142 ||
    x > UESC_BASE_CENTER_X + 146 ||
    z < UESC_BASE_CENTER_Z - 118 ||
    z > UESC_BASE_CENTER_Z + 128
  ) {
    return 100;
  }
  const poly = UESC_CONCRETE_POLYGON;
  const n = poly.length;
  let inside = false;
  let minDistSq = Infinity;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];

    // Raycast parity test
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi) {
      inside = !inside;
    }

    // Distance to polygon edge segment
    const ex = xj - xi;
    const ez = zj - zi;
    const lenSq = ex * ex + ez * ez;
    const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((x - xi) * ex + (z - zi) * ez) / lenSq)) : 0;
    const dx = x - (xi + ex * t);
    const dz = z - (zi + ez * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) minDistSq = dSq;
  }

  const dist = Math.sqrt(minDistSq);
  return inside ? -dist : dist;
}

/** Returns true if `(x, z)` lies inside the shrunken asymmetric poured concrete compound apron. */
export function isPointInUescConcrete(x: number, z: number, margin = 0): boolean {
  return getUescConcreteSdf(x, z) <= margin;
}

export function isPointInMarsh(x: number, z: number, margin = 0): boolean {
  if (Math.hypot(x, z) > MAX_MARSH_FEATURE_RADIUS + Math.max(0, margin)) return false;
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

function computeFlatBlendFromPacked(x: number, z: number, data: Float64Array): number {
  let blend = 1;
  for (let i = 0; i < data.length; i += 4) {
    const outerR = data[i + 3];
    const dx = x - data[i];
    if (dx <= -outerR || dx >= outerR) continue;
    const dz = z - data[i + 1];
    if (dz <= -outerR || dz >= outerR) continue;
    const dSq = dx * dx + dz * dz;
    if (dSq < outerR * outerR) {
      const b = smoothstep(data[i + 2], outerR, Math.sqrt(dSq));
      if (b < blend) blend = b;
    }
  }
  return blend;
}

function evalRedForestHeight(x: number, z: number): number {
  // 1. Broad elevated highland plateau tabletops (50m -> 58m -> 65m stepped crimson forest shelves!)
  const plateauWave =
    55.5 +
    6.2 * Math.sin(x * 0.017 + 0.5) * Math.cos(z * 0.016 - 0.4) +
    4.5 * Math.cos((x - z) * 0.014 + 1.0) +
    3.0 * Math.sin((x + z) * 0.021);
  const stepH = 7.4;
  const clampedP = Math.max(48.0, Math.min(66.0, plateauWave));
  const tIdx = Math.floor(clampedP / stepH);
  const tFrac = (clampedP - tIdx * stepH) / stepH;
  const highlandTop = (tIdx + smoothstep(0.16, 0.84, tFrac)) * stepH;

  // 2. Winding interior highland valleys (dipping smoothly down to ~28–36m, staying high above 0m spawn ground!)
  // Keep the Spawn-facing eastern escarpment wall solid & high (`inlandMask`) so valleys lie inside the highland!
  const whSdfRed = getWesternHighlandSdf(x, z);
  const inlandMask = smoothstep(-14, -46, whSdfRed);
  const zValA = 335 + 48 * Math.sin((x - RED_FOREST_CENTER_X - 15) * 0.014) + 22 * Math.cos((x - RED_FOREST_CENTER_X) * 0.024);
  const dValA = Math.abs(z - zValA);
  const dipA = (1 - smoothstep(14, 48, dValA)) * 22.0;

  const xValB = RED_FOREST_CENTER_X - 17 + 42 * Math.sin((z - 220) * 0.013 + 0.8);
  const dValB = Math.abs(x - xValB);
  const dipB = (1 - smoothstep(12, 42, dValB)) * 18.0;

  const valleyDip = Math.min(25.0, Math.max(dipA, dipB)) * inlandMask;
  const gentleFloorRipple = 1.6 * Math.sin(x * 0.032 + 0.3) * Math.cos(z * 0.028 - 0.6);

  // Guarantee Red Forest interior NEVER drops below ~28m highland valley floor!
  return Math.max(28.0, highlandTop - valleyDip + gentleFloorRipple);
}

function evalLakeForestHeight(x: number, z: number): number {
  const ldz = z - LAKE_FOREST_CENTER_Z;
  const absLdz = Math.abs(ldz);
  const axisX = getLakeForestAxisX(z);
  const lat = x - axisX; // <0 = West (Red/Pink Forest side with sandy beach + waterfalls), >0 = East (Titan Forest green cliff side)
  const absLat = Math.abs(lat);
  const halfW = getLakeForestHalfWidth(z);

  // 1. C1-continuous sunken elongated jade lakebed (y = -0.8m below LAKE_FOREST_WATER_Y = 2.0m) + smooth north/south saddles!
  const lakeEndMask = 1 - smoothstep(LAKE_FOREST_LAKE_HALF_LEN - 26, LAKE_FOREST_LAKE_HALF_LEN - 1, absLdz);
  const shoreT = halfW > 0.01 ? smoothstep(Math.max(0, halfW - 11), halfW + 4.5, absLat) : 1;
  const submergedT = (1 - shoreT) * lakeEndMask;
  const dryBaseY =
    2.4 +
    smoothstep(LAKE_FOREST_LAKE_HALF_LEN - 10, LAKE_FOREST_LAKE_HALF_LEN + 55, absLdz) *
      (ldz < 0 ? 4.8 * smoothstep(-410, -210, ldz) : 9.2);
  const basinY = dryBaseY * (1 - submergedT) + -0.8 * submergedT;

  // 2. Wider gentle sandy blossom cove along the West shore + smooth transition into expanded N/S forest valleys!
  const westCoveBonus = lat < 0 ? 18.0 * (1 - smoothstep(0, 78, Math.abs(ldz - 32))) : 0;
  const lakeZoneT = 1 - smoothstep(LAKE_FOREST_LAKE_HALF_LEN - 12, LAKE_FOREST_LAKE_HALF_LEN + 62, absLdz);
  const valleyHalfW =
    halfW +
    11 +
    westCoveBonus +
    (1 - lakeZoneT) * (ldz < 0 ? 32 + smoothstep(-160, -370, ldz) * 34 : 36 + smoothstep(160, 420, ldz) * 44);
  const cliffStart = valleyHalfW + 3;
  const cliffEnd = cliffStart + 24 + (1 - lakeZoneT) * 26;
  const cliffRise = smoothstep(cliffStart, cliffEnd, absLat);

  // Keep the northern spawn-facing gateway gentle and walkable while framing the lake & southern highlands with bold terraced cliffs
  const northCalm = ldz < 0 ? 0.42 + 0.58 * smoothstep(-410, -180, ldz) : 1.0;
  const cliffAmp = (24.5 * lakeZoneT + 14.5 * (1 - lakeZoneT)) * northCalm;
  const rawCliff = Math.max(
    0,
    cliffRise * (cliffAmp + 3.8 * Math.sin(z * 0.032 + x * 0.022) + 2.2 * Math.cos(x * 0.019 - z * 0.026))
  );
  const stepH = 7.2;
  const tIdx = Math.floor(rawCliff / stepH);
  const tFrac = (rawCliff - tIdx * stepH) / stepH;
  const steppedCliff = (tIdx + smoothstep(0.18, 0.82, tFrac)) * stepH;

  // Gentle sandy shore undulation around the lake + soft undulating forest ridges across the expanded N/S wings
  const shoreGentle = lakeZoneT * smoothstep(halfW, halfW + 14 + westCoveBonus * 0.6, absLat) * 1.85;
  const outwardRoll =
    (1 - lakeZoneT) *
    (1.8 + 2.6 * Math.sin(x * 0.024 + 0.5) * Math.cos(z * 0.021 - 0.4) + 1.4 * Math.sin((x - z) * 0.018)) *
    northCalm;

  // Scenic southern rocky overlook promontory gazing North straight down the full enlarged 330m Jade Lake!
  const overlookZ = LAKE_FOREST_CENTER_Z + LAKE_FOREST_LAKE_HALF_LEN + 6;
  const overlookX = getLakeForestAxisX(overlookZ) + 4;
  const sox = x - overlookX;
  const soz = z - overlookZ;
  const southOverlook = (1 - smoothstep(9, 22, Math.sqrt(sox * sox + soz * soz))) * 9.5;

  return basinY + shoreGentle + steppedCliff + outwardRoll + southOverlook;
}

function evalCoralCoastHeight(x: number, z: number, distOrigin: number): number {
  // Shallow undulating turquoise coral reef floor (-1.3..+0.05m, deepening smoothly further NE toward open ocean!)
  const seaDepth = -0.95 - smoothstep(560, 740, distOrigin) * 1.65;
  const reefRipple = 0.35 * Math.sin(x * 0.052 + z * 0.044) * Math.cos(x * 0.036 - z * 0.048);
  let h = seaDepth + reefRipple;

  // Gentle inland coastal shelf rise on the SW side facing spawn (r < 420m) so players walk smoothly onto the beaches!
  const inlandShore = (1 - smoothstep(370, 445, distOrigin)) * 3.4;
  h = Math.max(h, seaDepth + inlandShore);

  // Sculpt each golden sandy island, emerald jungle cay & stepped coastal cliff headland cleanly out of the sea!
  if (
    x >= COAST_ISLANDS_BOUNDS.minX &&
    x <= COAST_ISLANDS_BOUNDS.maxX &&
    z >= COAST_ISLANDS_BOUNDS.minZ &&
    z <= COAST_ISLANDS_BOUNDS.maxZ
  ) {
    for (const isl of COAST_ISLANDS) {
      const dx = x - isl.x;
      const dz = z - isl.z;
      const maxR = Math.max(isl.rx, isl.rz) + 12;
      if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
      const c = Math.cos(isl.rotY);
      const s = Math.sin(isl.rotY);
      const lx = (dx * c - dz * s) / isl.rx;
      const lz = (dx * s + dz * c) / isl.rz;
      const ang = Math.atan2(lz, lx);
      const wobble = 0.14 * Math.sin(ang * 3 + isl.x * 0.05) + 0.08 * Math.cos(ang * 5 - isl.z * 0.04);
      const ed = Math.sqrt(lx * lx + lz * lz) + wobble;
      if (ed < 1.25) {
        if (isl.kind === 'cliff_headland') {
          const rise = 1 - smoothstep(0.45, 1.15, ed);
          const rawH = rise * isl.peakY;
          const stepH = 5.4;
          const tIdx = Math.floor(rawH / stepH);
          const tFrac = (rawH - tIdx * stepH) / stepH;
          const stepped = (tIdx + smoothstep(0.18, 0.82, tFrac)) * stepH;
          if (stepped > h) h = stepped;
        } else {
          // Gentle golden-sand beach dome rising smoothly above CORAL_COAST_WATER_Y (0.65m)
          const dome = (1 - smoothstep(0.25, 1.12, ed)) * (isl.peakY + 1.0) - 1.0;
          if (dome > h) h = dome;
        }
      }
    }
  }
  return h;
}

/**
 * Shared Spire Coast Rock-Spire Surround (`COAST_SPIRE_RIM_POLYGON`) stepped bluff sculpting,
 * called identically from both inner and outer terrain evaluators (O(1) AABB guarded).
 */
function applyCoastSpireRimBluff(
  x: number,
  z: number,
  hills: number,
  uescPadFlatten: number,
  toxicMarshW: number
): number {
  const spireRimMask = getCoastSpireRimMask(x, z);
  if (spireRimMask <= 0.005) return hills;
  const lobeA = Math.sin(x * 0.032 + 0.5) * Math.cos(z * 0.029 - 0.7);
  const lobeB = Math.cos((x + z) * 0.024 + 1.1) * Math.sin((x - z) * 0.021 - 0.4);
  const rawBluff = smoothstep(0.06, 0.54, 0.52 + 0.42 * lobeA + 0.32 * lobeB);
  const bluffH = rawBluff * 24.0;
  const stepH = 6.0;
  const tIdx = Math.floor(bluffH / stepH);
  const tFrac = (bluffH - tIdx * stepH) / stepH;
  const steppedBluff = 2.0 + (tIdx + smoothstep(0.18, 0.82, tFrac)) * stepH;
  // Clear dramatic plunge pools directly around the 3 Spire Coast Waterfall Arches
  const ax1 = x - COAST_WATERFALL_ARCH.x;
  const az1 = z - COAST_WATERFALL_ARCH.z;
  const archClearA = smoothstep(14, 34, Math.sqrt(ax1 * ax1 + az1 * az1));
  const ax2 = x - 158;
  const az2 = z + 486;
  const archClearB = smoothstep(14, 34, Math.sqrt(ax2 * ax2 + az2 * az2));
  const ax3 = x - 305;
  const az3 = z + 960;
  const archClearC = smoothstep(14, 34, Math.sqrt(ax3 * ax3 + az3 * az3));
  const targetSpireH = 1.6 + (steppedBluff - 1.6) * archClearA * archClearB * archClearC;
  const blend = spireRimMask * uescPadFlatten * (1 - Math.min(1, toxicMarshW * 1.2));
  return hills * (1 - blend) + Math.max(hills, targetSpireH) * blend;
}

function evalSpireCliffsHeight(x: number, z: number): number {
  const cdx = x - SPIRE_CLIFFS_CENTER_X;
  const cdz = z - SPIRE_CLIFFS_CENTER_Z;

  // 1. Substantial Base Highland Plateaus (48m / 56m / 64m stepped craggy limestone & charcoal tabletops!)
  const rawPlateau =
    54.5 +
    6.8 * Math.sin(cdx * 0.021 + 0.7) +
    5.8 * Math.cos(cdz * 0.023 - 0.5) +
    4.2 * Math.sin((cdx - cdz) * 0.017 + 1.2) +
    3.2 * Math.cos((cdx + cdz) * 0.015);
  const stepH = 7.8;
  const clampedRaw = Math.max(47.0, Math.min(65.0, rawPlateau));
  const tierIndex = Math.floor(clampedRaw / stepH);
  const tierFrac = (clampedRaw - tierIndex * stepH) / stepH;
  const baseHighland = (tierIndex + smoothstep(0.16, 0.84, tierFrac)) * stepH;

  // 2. Selective High-Altitude Maze Canyon Sector (center-relative to SPIRE_CLIFFS_CENTER_X / Z!)
  const mazeZoneX = (1 - smoothstep(33, 59, cdx)) * smoothstep(-93, -69, cdx);
  const mazeZoneZ = smoothstep(-93, -69, cdz) * (1 - smoothstep(49, 73, cdz));
  const mazeZone = mazeZoneX * mazeZoneZ;

  let canyonCarve = 0; // 0 = full 54–64m highland plateau, 1 = carved down to 24.5m elevated canyon floor!
  if (mazeZone > 0.005) {
    const zCanyonA = SPIRE_CLIFFS_CENTER_Z - 3 + 16 * Math.sin((cdx + 10) * 0.028);
    const wallA = smoothstep(11.0, 22.0, Math.abs(z - zCanyonA));
    const xCanyonB = SPIRE_CLIFFS_CENTER_X - 3 + 15 * Math.sin(cdz * 0.028 + 0.45);
    const wallB = smoothstep(10.5, 21.0, Math.abs(x - xCanyonB));
    const wlx = (cdx + 47) * 0.55;
    const wlz = cdz - 14;
    const wallLinkW = smoothstep(13.0, 25.0, Math.sqrt(wlx * wlx + wlz * wlz));

    let innerPoolWall = 1.0;
    for (const wf of CLIFF_WATERFALLS) {
      if (wf.bottomY < 10) continue;
      const pnx = (x - wf.poolX) / (wf.poolRx + 2.5);
      const pnz = (z - wf.poolZ) / (wf.poolRz + 2.5);
      const pd = Math.sqrt(pnx * pnx + pnz * pnz);
      innerPoolWall = Math.min(innerPoolWall, smoothstep(0.84, 1.18, pd));
    }
    const canyonFloorMask = Math.min(wallA, wallB, wallLinkW, innerPoolWall);
    canyonCarve = (1 - canyonFloorMask) * mazeZone;
  }

  // 2b. Expanded Western & SW Labyrinth Canyons connecting westward toward Blue Crater & down into the SW Crimson Cliffs lobe
  const westZoneX = smoothstep(-955, -905, x) * (1 - smoothstep(-645, -605, x));
  const westZoneZ = smoothstep(-255, -205, z) * (1 - smoothstep(265, 315, z));
  const westMazeZone = westZoneX * westZoneZ;
  if (westMazeZone > 0.005) {
    // East-West winding canyon spine running west from the grand waterfall toward Blue Crater
    const zSpine = -30 + 36 * Math.sin((x + 620) * 0.015);
    const wSpine = smoothstep(13.0, 25.0, Math.abs(z - zSpine));
    // North-South winding gorge connecting the NW lobe down into the SW Crimson Cliffs lobe
    const xNorthSouth = -795 + 34 * Math.sin((z + 160) * 0.016);
    const wNS = smoothstep(13.0, 25.0, Math.abs(x - xNorthSouth));
    // SW Crimson Canyon branch winding across the SW highland lobe
    const zSwBranch = 195 + 28 * Math.sin((x + 820) * 0.02);
    const swBranchMask = smoothstep(-945, -895, x) * (1 - smoothstep(-725, -675, x));
    const wSw = 1 - (1 - smoothstep(12.5, 24.0, Math.abs(z - zSwBranch))) * swBranchMask;
    const westCanyonFloorMask = Math.min(wSpine, wNS, wSw);
    const westCarve = (1 - westCanyonFloorMask) * westMazeZone;
    if (westCarve > canyonCarve) canyonCarve = westCarve;
  }

  // Elevated Maze Canyon floor sits at y ≈ 24.5..26.0m (STILL 24m above spawn ground level!)
  const canyonFloorY = 24.4 + 0.65 * Math.sin(x * 0.07) * Math.cos(z * 0.07);
  let h = baseHighland * (1 - canyonCarve) + canyonFloorY * canyonCarve;

  // 3. Guarantee solid sheer cliff headwalls directly behind every waterfall lip so cascades never clip terrain!
  for (const wf of CLIFF_WATERFALLS) {
    const dirX = Math.sin(wf.rotY);
    const dirZ = Math.cos(wf.rotY);
    const perpX = Math.cos(wf.rotY);
    const perpZ = -Math.sin(wf.rotY);
    const relX = x - wf.x;
    const relZ = z - wf.z;
    const fwd = relX * dirX + relZ * dirZ;
    const lat = Math.abs(relX * perpX + relZ * perpZ);
    const halfSpan = wf.width * 0.95 + 10;
    if (fwd <= 2.0 && fwd >= -36 && lat <= halfSpan + 14) {
      const backRamp = 1 - smoothstep(-3.0, 2.0, fwd);
      const rearFade = smoothstep(-36, -20, fwd);
      const sideFade = 1 - smoothstep(halfSpan - 2, halfSpan + 14, lat);
      const hw = backRamp * rearFade * sideFade * (wf.topY + 0.6);
      if (hw > h) h = hw;
    }
  }

  // 4. Smooth westward transition onto relocated Blue Crater Lake's towering ~60m eastern shale rim
  const craterBridge =
    (1 - smoothstep(-955, -885, x)) *
    (1 - smoothstep(135, 210, Math.abs(z - BLUE_CRATER_CENTER_Z)));
  return h * (1 - craterBridge * 0.36) + 58.5 * (craterBridge * 0.36);
}

function evalBlueCraterHeight(x: number, z: number): number {
  const bdx = x - BLUE_CRATER_CENTER_X;
  const bdz = z - BLUE_CRATER_CENTER_Z;
  const r = Math.sqrt(bdx * bdx + bdz * bdz);
  const ang = Math.atan2(bdz, bdx);
  const lakeR = getBlueCraterLakeRadius(ang);

  // 1. Deeply sunken crater lake bowl (water surface at BLUE_CRATER_WATER_Y = -6.0m, lakebed drops to -11.2m!)
  const shoreT = smoothstep(lakeR - 14, lakeR + 4, r);
  const lakeBed = BLUE_CRATER_WATER_Y - 5.2 + 5.4 * shoreT;

  // Emergent circular crater shoal rock ring inside the lake (crested +1.5m above water, shallow center pool)
  const sdx = bdx - BLUE_CRATER_SHOAL_OFFSET_X;
  const sdz = bdz - BLUE_CRATER_SHOAL_OFFSET_Z;
  const shoalD = Math.sqrt(sdx * sdx + sdz * sdz);
  const shoalRing =
    BLUE_CRATER_WATER_Y -
    5.2 +
    (1 - smoothstep(12.5, 18.5, shoalD)) * (6.7 - 1.6 * (1 - smoothstep(4.0, 9.2, shoalD)));
  const lakeWithShoal = Math.max(lakeBed, shoalRing);

  // 2. Towering Raised Shale & Dried Coral Amphitheater Rim (climbs ~62–72m ABOVE the sunken -6m lake to 55–66m!)
  const rimDist = Math.max(0, r - lakeR);
  const beachWidthBonus = 8.5 * smoothstep(-0.2, 0.75, Math.sin(ang + 0.8));
  const beachRise = smoothstep(lakeR - 5, lakeR + 13 + beachWidthBonus, r) * 2.1;
  const highlandTarget =
    58.0 +
    4.2 * Math.cos(ang) +
    2.6 * Math.sin(ang * 3 + 0.5) +
    1.8 * Math.cos(ang * 2 - 0.4);
  const rawClimb = smoothstep(9 + beachWidthBonus, 56 + beachWidthBonus, rimDist) * highlandTarget;
  const stepH = 8.2;
  const tIdx = Math.floor(rawClimb / stepH);
  const tFrac = (rawClimb - tIdx * stepH) / stepH;
  const steppedClimb = (tIdx + smoothstep(0.16, 0.84, tFrac)) * stepH;
  // Subtle raised impact-crater crest lip ringing the upper amphitheater rim
  const rimCrown =
    4.5 *
    smoothstep(lakeR + 38, lakeR + 68, r) *
    (1 - smoothstep(BLUE_CRATER_RADIUS - 28, BLUE_CRATER_RADIUS + 6, r));

  return lakeWithShoal + beachRise + steppedClimb + rimCrown;
}

function evalRockyDesertHeight(x: number, z: number): number {
  const gentleDunes =
    2.6 +
    2.4 * Math.sin(x * 0.024 + 0.5) * Math.cos(z * 0.021 - 0.3) +
    1.8 * Math.cos((x + z) * 0.017);
  const terraceRaw = Math.max(0, 5.2 + 4.8 * Math.sin(x * 0.016 - 0.8) * Math.sin(z * 0.018 + 0.4));
  const stepH = 3.6;
  const tIdx = Math.floor(terraceRaw / stepH);
  const tFrac = (terraceRaw - tIdx * stepH) / stepH;
  const rockySteps = (tIdx + smoothstep(0.16, 0.84, tFrac)) * stepH;
  return Math.max(2.1, gentleDunes * 0.55 + rockySteps * 0.72);
}

function carveRockyRiverBed(x: number, z: number, hills: number): number {
  if (
    x < ROCKY_RIVER_BOUNDS.minX ||
    x > ROCKY_RIVER_BOUNDS.maxX ||
    z < ROCKY_RIVER_BOUNDS.minZ ||
    z > ROCKY_RIVER_BOUNDS.maxZ
  ) {
    return hills;
  }
  const rInfo = queryRockyRiverNearest(x, z, rockyRiverScratch);
  if (rInfo.dist < rInfo.halfWidth + 11.5) {
    const waterY = getRockyRiverWaterYAt(z);
    const bankT = smoothstep(rInfo.halfWidth - 1.5, rInfo.halfWidth + 10.5, rInfo.dist);
    const bedY = waterY - 0.87 + 0.42 * smoothstep(0, Math.max(0.5, rInfo.halfWidth - 1.2), rInfo.dist);
    if (bedY < hills) {
      return bedY + (hills - bedY) * bankT;
    }
  }
  return hills;
}

function evalDuneDesertHeight(x: number, z: number): number {
  const rockPlate = getDesertRockPlateMask(x, z);
  const phase1 = x * 0.023 + z * 0.017 + 1.35 * Math.sin(z * 0.013 - x * 0.009);
  const barchan1 = Math.pow(1 - Math.abs(Math.sin(phase1)), 1.65);
  const phase2 = x * 0.014 - z * 0.022 + 0.9 * Math.cos(x * 0.011 + z * 0.014);
  const barchan2 = Math.pow(1 - Math.abs(Math.sin(phase2)), 1.45);
  const basinLift = 2.6 + 2.8 * (0.5 + 0.5 * Math.sin(x * 0.009 - 0.5) * Math.cos(z * 0.009 + 0.4));
  const sweepingDunes = basinLift + barchan1 * 9.8 + barchan2 * 4.2;
  const rockBench = 8.4 + 1.4 * Math.sin(x * 0.02 + z * 0.018);
  return sweepingDunes * (1 - rockPlate * 0.65) + rockBench * (rockPlate * 0.65);
}

/**
 * Dramatic Marathon volcanic basalt ravine topography for Crimson Fungal Ravine (`fungal_mycelium`):
 * winding low dark basalt trails (y ≈ 1.8..4.2m) flanked by stepped dark basalt ridges & craggy ledges (10..22m).
 */
function evalFungalMyceliumHeight(x: number, z: number): number {
  const trailMask = getFungalWetTrailMask(x, z);
  const ridgeA = Math.sin(x * 0.021 - z * 0.015 + 0.7) * Math.cos(z * 0.019 + x * 0.011 - 0.4);
  const ridgeB = Math.sin((x + z) * 0.014 + 1.2) * 0.68 + Math.cos((x - z) * 0.029 - 0.6) * 0.36;
  const ravineCut = Math.sin((x * 0.018 + z * 0.012) + Math.sin(z * 0.011) * 1.4);
  const ravineWall = smoothstep(0.12, 0.72, Math.abs(ravineCut));
  const rawH = Math.max(0, (ridgeA + ridgeB + 0.95) * 7.8) * (0.24 + 0.76 * ravineWall);
  const stepH = 4.4;
  const tIdx = Math.floor(rawH / stepH);
  const tFrac = (rawH - tIdx * stepH) / stepH;
  const terracedRidge = 2.4 + (tIdx + smoothstep(0.14, 0.86, tFrac)) * stepH;
  const trailFloor = 2.1 + 0.75 * Math.sin(z * 0.019 + 0.5) + 0.4 * Math.cos(x * 0.025);
  return terracedRidge * (1 - trailMask * 0.84) + trailFloor * (trailMask * 0.84);
}

/**
 * Shared Crimson Fungal Ravine border cliff & dangerous canyon sculpting, called identically
 * from BOTH `getInnerBasinTerrainHeight` and `getOuterBasinTerrainHeight` (O(1) AABB guarded):
 * 1) Tall 31–36m dark craggy volcanic cliff spanning almost the entire Dune Desert <-> Fungal Ravine seam
 * 2) Deep 18m-wide shadowy Border Canyon running immediately NE of that cliff, enclosed by a 20–25m inner wall
 *    with 3 natural inner-wall ravine exits opening into the Crimson Fungal Ravine
 * 3) Dangerous S-curved Spawn Entry Canyon flanked by 24–31m sheer dark craggy cliffs guarding the approach from Spawn
 * 4) Craggy 21–27m Eastern Basalt Boundary Ridge separating sunny Sunlit Dune Forest from the spooky ravine
 */
function applyFungalBorderCliffsAndCanyons(
  x: number,
  z: number,
  hills: number,
  uescPadFlatten: number,
  padBlend: number
): number {
  if (x > 295 || x < -975 || z > -195 || z < -1500) return hills;
  const modScale = uescPadFlatten * padBlend;
  if (modScale <= 0.001) return hills;

  let h = hills;
  let canyonCarveWeight = 0;
  let canyonFloorTarget = 2.6;

  // 1. Tall Western Border Cliff + Parallel Deep Border Canyon (`FUNGAL_WEST_CLIFF_POLY`)
  if (
    x >= FUNGAL_WEST_CLIFF_POLY.minX &&
    x <= FUNGAL_WEST_CLIFF_POLY.maxX &&
    z >= FUNGAL_WEST_CLIFF_POLY.minZ &&
    z <= FUNGAL_WEST_CLIFF_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_WEST_CLIFF_POLY, fungalPolyScratch);
    const sdW = q.signedDist + 3.8 * Math.sin(z * 0.036 + x * 0.028) + 2.2 * Math.cos(x * 0.052 - z * 0.041);
    const seTaper = 1 - smoothstep(0.92, 1.0, q.totalT);

    // 1a. Towering 31–36m Border Cliff separating sunny Dune Desert (sdW < 0) from Crimson Fungal Ravine (sdW > 0)
    if (sdW > -28 && sdW < 28) {
      const outerRise = smoothstep(-25, -8, sdW);
      const innerDrop = 1 - smoothstep(14, 27, sdW);
      const cliffEnv = outerRise * innerDrop * seTaper;
      if (cliffEnv > 0.002) {
        const crestH =
          32.5 +
          3.0 * Math.sin(z * 0.019 + x * 0.014) +
          1.8 * Math.cos(x * 0.031 - z * 0.027);
        const lifted = Math.max(h, crestH * cliffEnv + h * (1 - cliffEnv));
        h = h + (lifted - h) * modScale;
      }
    }

    // 1b. Inner (NE) Craggy Canyon Wall enclosing the Border Canyon (sdW in [+44..+92m]), with 3 ravine exits!
    if (sdW > 43 && sdW < 92) {
      const wallRise = smoothstep(44, 57, sdW);
      const wallFall = 1 - smoothstep(72, 90, sdW);
      // 3 natural ground-level exits breaching the inner NE canyon wall into the deeper Crimson Fungal Ravine
      const exitA = smoothstep(10, 24, Math.abs(q.closestZ - -520));
      const exitB = smoothstep(10, 24, Math.abs(q.closestZ - -810));
      const exitC = smoothstep(10, 24, Math.abs(q.closestZ - -1060));
      const innerEnv = wallRise * wallFall * seTaper * exitA * exitB * exitC;
      if (innerEnv > 0.002) {
        const innerH = 22.5 + 2.8 * Math.sin(z * 0.024 - x * 0.018) + 1.5 * Math.cos(x * 0.036 + z * 0.022);
        const lifted = Math.max(h, innerH * innerEnv + h * (1 - innerEnv));
        h = h + (lifted - h) * modScale;
      }
    }

    // 1c. Deep ~18m-wide Border Canyon Floor running immediately NE of the tall cliff (sdW in [+24..+48m])
    const floorD = Math.abs(sdW - 36.5);
    if (floorD < 15) {
      const cFade = smoothstep(0.02, 0.08, q.totalT) * (1 - smoothstep(0.95, 1.0, q.totalT));
      const w = (1 - smoothstep(7.5, 14.5, floorD)) * cFade;
      if (w > canyonCarveWeight) {
        canyonCarveWeight = w;
        canyonFloorTarget = 2.8 + 0.65 * Math.sin(z * 0.022 + 0.4) + 0.35 * Math.cos(x * 0.028);
      }
    }
  }

  // 2. Towering Craggy Eastern Border Cliff (`FUNGAL_EAST_CLIFF_POLY`) sealing the entire `dune_forest <-> fungal_mycelium` seam
  //    (zero gaps on South, NE, or North — pierced ONLY by the single Scary Valley Entrance below!)
  if (
    x >= FUNGAL_EAST_CLIFF_POLY.minX &&
    x <= FUNGAL_EAST_CLIFF_POLY.maxX &&
    z >= FUNGAL_EAST_CLIFF_POLY.minZ &&
    z <= FUNGAL_EAST_CLIFF_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_EAST_CLIFF_POLY, fungalPolyScratch);
    const cragWarp =
      4.2 * Math.sin(z * 0.041 + x * 0.033) +
      2.6 * Math.cos(x * 0.068 - z * 0.054) +
      1.4 * Math.sin((x - z) * 0.095);
    const dW = q.dist + cragWarp;
    if (dW < 28) {
      const endFade = 1 - smoothstep(0.96, 1.0, q.totalT);
      const ridgeEnv = (1 - smoothstep(7.5, 22.5, dW)) * endFade;
      if (ridgeEnv > 0.002) {
        const cragSpire = Math.abs(Math.sin(z * 0.031 - x * 0.026 + 0.5));
        const ridgeH =
          31.5 +
          5.5 * cragSpire +
          2.8 * Math.sin(z * 0.019 + x * 0.015) +
          1.8 * Math.cos(x * 0.052 + z * 0.044);
        const lifted = Math.max(h, ridgeH * ridgeEnv + h * (1 - ridgeEnv));
        h = h + (lifted - h) * modScale;
      }
    }
  }

  // 2b. Single Scary Valley Entrance (`FUNGAL_DUNE_VALLEY_POLY`) winding through the Eastern Craggy Cliff from Sunlit Dune Forest!
  if (
    x >= FUNGAL_DUNE_VALLEY_POLY.minX &&
    x <= FUNGAL_DUNE_VALLEY_POLY.maxX &&
    z >= FUNGAL_DUNE_VALLEY_POLY.minZ &&
    z <= FUNGAL_DUNE_VALLEY_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_DUNE_VALLEY_POLY, fungalPolyScratch);
    const dW = q.dist + 2.4 * Math.sin(x * 0.046 + z * 0.038);
    const wallEndFade = smoothstep(0.03, 0.16, q.totalT) * (1 - smoothstep(0.84, 0.98, q.totalT));

    // Towering 30–36m sheer craggy volcanic flanking walls enclosing BOTH sides of the Scary Valley throat!
    if (dW > 7.5 && dW < 48 && wallEndFade > 0.002) {
      const wallRise = smoothstep(7.5, 18.5, dW);
      const wallOuter = 1 - smoothstep(30, 46, dW);
      const wallEnv = wallRise * wallOuter * wallEndFade;
      if (wallEnv > 0.002) {
        const wallH =
          31.0 +
          3.6 * Math.abs(Math.sin(x * 0.032 - z * 0.028 + 0.4)) +
          2.0 * Math.cos(z * 0.045 + x * 0.035);
        const lifted = Math.max(h, wallH * wallEnv + h * (1 - wallEnv));
        h = h + (lifted - h) * modScale;
      }
    }

    // Walkable shadowed ~14–16m wide dark-basalt canyon floor descending smoothly from Dune Forest `zWash4` through the 34m cliff!
    if (dW < 15.0) {
      const mouthFade = smoothstep(0.0, 0.08, q.totalT);
      const w = (1 - smoothstep(6.8, 13.8, dW)) * mouthFade;
      if (w > canyonCarveWeight) {
        canyonCarveWeight = w;
        const entryDescentY = 6.2 - 3.8 * smoothstep(0.0, 0.36, q.totalT);
        canyonFloorTarget = entryDescentY + 0.45 * Math.sin(x * 0.028 + 0.5);
      }
    }
  }

  // 3. Dangerous S-Curved Spawn Entry Canyon (`FUNGAL_SPAWN_CANYON_POLY`) coming from Emerald Landing Valley
  if (
    x >= FUNGAL_SPAWN_CANYON_POLY.minX &&
    x <= FUNGAL_SPAWN_CANYON_POLY.maxX &&
    z >= FUNGAL_SPAWN_CANYON_POLY.minZ &&
    z <= FUNGAL_SPAWN_CANYON_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_SPAWN_CANYON_POLY, fungalPolyScratch);
    const dW = q.dist + 2.4 * Math.sin(z * 0.045 + x * 0.038);
    const wallEndFade = smoothstep(0.04, 0.16, q.totalT) * (1 - smoothstep(0.84, 0.98, q.totalT));

    // Towering 24–31m dark craggy flanking canyon walls enclosing BOTH sides of the entry canyon!
    if (dW > 8 && dW < 52 && wallEndFade > 0.002) {
      const wallRise = smoothstep(8.5, 20.5, dW);
      const wallOuter = 1 - smoothstep(33, 50, dW);
      const wallEnv = wallRise * wallOuter * wallEndFade;
      if (wallEnv > 0.002) {
        const wallH = 27.5 + 3.2 * Math.sin(z * 0.026 + x * 0.021) + 1.6 * Math.cos(x * 0.04 - z * 0.03);
        const lifted = Math.max(h, wallH * wallEnv + h * (1 - wallEnv));
        h = h + (lifted - h) * modScale;
      }
    }

    // Winding ~16–18m wide shadowed canyon floor carving cleanly down through the cliffs
    if (dW < 15.5) {
      const w = 1 - smoothstep(7.0, 14.5, dW);
      if (w > canyonCarveWeight) {
        canyonCarveWeight = w;
        canyonFloorTarget = 2.3 + 0.55 * Math.sin(z * 0.028 + 0.6);
      }
    }
  }

  // 4. Short connecting side-gorge linking Spawn Entry Canyon west into Western Border Canyon
  if (
    x >= FUNGAL_LINK_GORGE_POLY.minX &&
    x <= FUNGAL_LINK_GORGE_POLY.maxX &&
    z >= FUNGAL_LINK_GORGE_POLY.minZ &&
    z <= FUNGAL_LINK_GORGE_POLY.maxZ
  ) {
    const q = queryCompiledPolyline(x, z, FUNGAL_LINK_GORGE_POLY, fungalPolyScratch);
    if (q.dist < 14.5) {
      const w = 1 - smoothstep(6.8, 13.5, q.dist);
      if (w > canyonCarveWeight) {
        canyonCarveWeight = w;
        canyonFloorTarget = 2.5 + 0.4 * Math.cos(x * 0.035);
      }
    }
  }

  // Carve canyon floors with full priority over flanking cliff/ridge lifts!
  if (canyonCarveWeight > 0.001) {
    const carve = canyonCarveWeight * modScale;
    h = h + (canyonFloorTarget - h) * carve;
  }

  return h;
}

/**
 * TurboFan-friendly straight-line height evaluator for the outer 3.0 km frontier beyond all inner pocket biomes,
 * outposts, structures, ore pads, marsh pools, spire rims, and coral islands (`distOrigin > OUTER_TERRAIN_FAST_PATH_RADIUS`).
 * Mathematically identical to `getInnerBasinTerrainHeight` with zero loops and zero allocations.
 */
function getOuterBasinTerrainHeight(x: number, z: number, distOrigin: number): number {
  const eastT = smoothstep(-24, 24, x);
  const southT = smoothstep(-24, 24, z);
  const westT = 1 - eastT;
  const northT = 1 - southT;
  const neCorridor = x > 0 && z < 0 ? getNeOceanCorridorMask(x, z) : 0;
  const coralCoastW = x > 0 && z < 0 ? evalOuterCoralCoastWeight(x, z, neCorridor) : 0;
  let rockyDesertW = 0;
  if (coralCoastW < 0.999) {
    const rawEast = evalRockyDesertEastRawWeight(x, z);
    if (rawEast > 0) {
      const spireClamp = z < 55 ? 1 - smoothstep(0.35, 0.85, getCoastSpireRimMask(x, z)) : 1;
      rockyDesertW = rawEast * spireClamp * (1 - coralCoastW);
    }
  }
  const blueCraterW = x < 0 ? evalBlueCraterWeight(x, z, 1) : 0;
  const uescBaseW = z < UESC_BASE_CENTER_Z + 125 ? evalUescBaseWeight(x, z, 1) : 0;
  const duneDesertW = x < -200 && z < 0 ? evalDuneDesertRawWeight(x, z, 1) * (1 - blueCraterW) * (1 - uescBaseW) : 0;
  const fungalMyceliumW =
    x < 295 && z < -220
      ? evalFungalMyceliumRawWeight(x, z, 1) * (1 - uescBaseW) * (1 - duneDesertW) * (1 - coralCoastW)
      : 0;
  const nonPocketOuter = Math.max(
    0,
    1 - coralCoastW - rockyDesertW - blueCraterW - uescBaseW - duneDesertW - fungalMyceliumW
  );

  const wBasalt = nonPocketOuter * westT * northT;
  const wMarsh = nonPocketOuter * eastT * northT;
  const wAmber = nonPocketOuter * eastT * southT;
  const wCryo = nonPocketOuter * westT * southT;

  let valleyCorridorMask = 0;
  if (wBasalt > 0.001 || wAmber > 0.001) {
    const valleyWiggleA = Math.sin((x - z) * 0.024 + Math.sin((x + z) * 0.014) * 1.45);
    const valleyWiggleB = Math.sin((x + z) * 0.021 + Math.cos((x - z) * 0.013) * 1.35);
    valleyCorridorMask = smoothstep(0.18, 0.68, Math.min(Math.abs(valleyWiggleA), Math.abs(valleyWiggleB)));
  }

  let hills = 0;
  if (wBasalt > 0.001) {
    const basaltWave = Math.sin(x * 0.025 - 0.8) * Math.cos(z * 0.023 + 0.5) + 0.68;
    const basaltRaw = Math.max(0, basaltWave * 7.8) * (0.18 + 0.82 * valleyCorridorMask);
    const basaltTerrace = Math.floor(basaltRaw / 3.2) * 3.2 + smoothstep(0.08, 0.92, (basaltRaw % 3.2) / 3.2) * 3.2;
    hills += basaltTerrace * wBasalt;
  }
  if (wMarsh > 0.001) {
    const marshWave = Math.sin(x * 0.028 + 0.5) * Math.cos(z * 0.026 - 0.3) + 0.42;
    const marshRaw = Math.max(0, marshWave * 3.6);
    const marshHills = Math.floor(marshRaw / 1.8) * 1.8 + smoothstep(0.1, 0.9, (marshRaw % 1.8) / 1.8) * 1.8;
    hills += marshHills * wMarsh;
  }
  if (wAmber > 0.001) {
    const canyonWave = Math.sin(x * 0.02 - z * 0.018 + 0.4) + 0.54 * Math.cos((x + z) * 0.016);
    const canyonRaw = Math.max(0, (canyonWave + 0.52) * 6.8) * (0.16 + 0.84 * valleyCorridorMask);
    const canyonBench = Math.floor(canyonRaw / 3.4) * 3.4 + smoothstep(0.08, 0.92, (canyonRaw % 3.4) / 3.4) * 3.4;
    hills += canyonBench * wAmber;
  }
  if (wCryo > 0.001) {
    const bambooWave = Math.sin(x * 0.019 + 0.8) * Math.cos(z * 0.021 - 0.5) + 0.35 * Math.sin((x + z) * 0.014);
    hills += (2.4 + bambooWave * 0.85) * wCryo;
  }
  if (coralCoastW > 0.001) {
    hills += evalCoralCoastHeight(x, z, distOrigin) * coralCoastW;
  }
  if (rockyDesertW > 0.001) {
    hills += evalRockyDesertHeight(x, z) * rockyDesertW;
  }
  if (blueCraterW > 0.001) {
    hills += evalBlueCraterHeight(x, z) * blueCraterW;
  }
  if (duneDesertW > 0.001) {
    hills += evalDuneDesertHeight(x, z) * duneDesertW;
  }
  if (fungalMyceliumW > 0.001) {
    hills += evalFungalMyceliumHeight(x, z) * fungalMyceliumW;
  }
  const uescPadFlatten = uescBaseW > 0 ? 1 - smoothstep(0.1, 0.58, uescBaseW) : 1;
  hills *= uescPadFlatten;
  if (x > 0 && z < 60) {
    hills = applyCoastSpireRimBluff(x, z, hills, uescPadFlatten, 0);
  }
  if (x < 295 && z < -195) {
    hills = applyFungalBorderCliffsAndCanyons(x, z, hills, uescPadFlatten, 1);
  }
  if (rockyDesertW > 0.05 || (coralCoastW > 0.05 && x > 1180 && z > -520)) {
    hills = carveRockyRiverBed(x, z, hills);
  }

  let mountains = 0;
  if (distOrigin > WORLD_BASIN_INTERIOR_RADIUS) {
    const craterRimClear =
      x < -900
        ? 1 - smoothstep(185, 240, Math.hypot(x - BLUE_CRATER_CENTER_X, z - BLUE_CRATER_CENTER_Z))
        : 0;
    const uescRimClear =
      z < UESC_BASE_CENTER_Z + 190
        ? 1 - smoothstep(115, 185, Math.hypot(x - UESC_BASE_CENTER_X, z - UESC_BASE_CENTER_Z))
        : 0;
    const rimStartPush = Math.max(craterRimClear * 52, uescRimClear * 98);
    const rimEndPush = Math.max(craterRimClear * 32, uescRimClear * 62);
    const rimT = smoothstep(
      WORLD_BASIN_INTERIOR_RADIUS + rimStartPush,
      WORLD_RIM_OUTER_RADIUS + rimEndPush,
      distOrigin
    );
    if (rimT > 0) {
      const ridgeNoise =
        0.68 +
        0.34 * Math.sin(Math.atan2(z, x) * 14 + distOrigin * 0.022) +
        0.26 * Math.cos(x * 0.028) * Math.sin(z * 0.028);
      mountains = rimT * rimT * 74 * Math.max(0.35, ridgeNoise) * (1 - neCorridor) * uescPadFlatten;
    }
  }
  return hills + mountains;
}

function getInnerBasinTerrainHeight(x: number, z: number, distOrigin: number): number {
  // Keep starter factory clearing & immediate starter deposits perfectly level (r < 28m),
  // then transition smoothly into mossy Titan Forest shelves & winding sunken trails
  const spawnBlend = smoothstep(28, 52, distOrigin);

  // Cache-contiguous packed Float64Array pad/marsh flattening (inner radius + tight outer AABB so far-north UESC pads cost O(1) elsewhere!)
  let padBlend = distOrigin <= MAX_INNER_PAD_RADIUS ? computeFlatBlendFromPacked(x, z, INNER_PAD_FLATTEN_DATA) : 1;
  if (
    OUTER_PAD_FLATTEN_DATA.length > 0 &&
    x >= OUTER_PAD_BOUNDS.minX &&
    x <= OUTER_PAD_BOUNDS.maxX &&
    z >= OUTER_PAD_BOUNDS.minZ &&
    z <= OUTER_PAD_BOUNDS.maxZ
  ) {
    padBlend = Math.min(padBlend, computeFlatBlendFromPacked(x, z, OUTER_PAD_FLATTEN_DATA));
  }
  const marshBlend = distOrigin <= MAX_MARSH_PAD_RADIUS ? computeFlatBlendFromPacked(x, z, MARSH_FLATTEN_DATA) : 1;

  const valleyFlatMask = spawnBlend * padBlend * marshBlend;
  const bw = getBiomeWeightsInto(x, z, terrainBwScratch);

  // Base rolling mossy Titan Forest shelves & gentle valley trails
  let meadowHills = 0;
  if (bw.starter_meadow > 0.001) {
    const hillA = Math.sin(x * 0.024 + 0.6) * Math.cos(z * 0.022 - 0.4);
    const hillB = Math.sin((x + z) * 0.016 + 1.4) * 0.72;
    const hillC = Math.cos(x * 0.048 - z * 0.042) * 0.35;
    const meadowRaw = Math.max(0, (hillA + hillB + hillC + 0.38) * 4.4);
    meadowHills = Math.floor(meadowRaw / 2.2) * 2.2 + smoothstep(0.12, 0.88, (meadowRaw % 2.2) / 2.2) * 2.2;
  }

  // Winding sunken valley channel carving through outer highlands so elevated spires flank lush middle valleys
  let valleyCorridorMask = 0;
  if (bw.basalt_ridge > 0.001 || bw.amber_canyon > 0.001 || bw.titan_forest > 0.001) {
    const valleyWiggleA = Math.sin((x - z) * 0.024 + Math.sin((x + z) * 0.014) * 1.45);
    const valleyWiggleB = Math.sin((x + z) * 0.021 + Math.cos((x - z) * 0.013) * 1.35);
    valleyCorridorMask = smoothstep(0.18, 0.68, Math.min(Math.abs(valleyWiggleA), Math.abs(valleyWiggleB)));
  }

  // NW Obsidian Spire Highlands: towering terraced basalt ridges (up to ~14m) flanking misty pine valleys
  let basaltTerrace = 0;
  if (bw.basalt_ridge > 0.001) {
    const basaltWave = Math.sin(x * 0.025 - 0.8) * Math.cos(z * 0.023 + 0.5) + 0.68;
    const basaltRaw = Math.max(0, basaltWave * 7.8) * (0.18 + 0.82 * valleyCorridorMask);
    basaltTerrace = Math.floor(basaltRaw / 3.2) * 3.2 + smoothstep(0.08, 0.92, (basaltRaw % 3.2) / 3.2) * 3.2;
  }

  // NE Spire Coast Lagoons: flat sandy-teal pools with stepped coastal limestone terraces rising between lagoons
  let marshHills = 0;
  if (bw.marsh_lagoon > 0.001) {
    const marshWave = Math.sin(x * 0.028 + 0.5) * Math.cos(z * 0.026 - 0.3) + 0.42;
    const marshRaw = Math.max(0, marshWave * 3.6);
    marshHills = Math.floor(marshRaw / 1.8) * 1.8 + smoothstep(0.1, 0.9, (marshRaw % 1.8) / 1.8) * 1.8;
  }

  // SE Amber Spire Valleys: bold stepped ochre sandstone ledges & elevated mesas split by lush sunken canyon floors
  let canyonBench = 0;
  if (bw.amber_canyon > 0.001) {
    const canyonWave = Math.sin(x * 0.02 - z * 0.018 + 0.4) + 0.54 * Math.cos((x + z) * 0.016);
    const canyonRaw = Math.max(0, (canyonWave + 0.52) * 6.8) * (0.16 + 0.84 * valleyCorridorMask);
    canyonBench = Math.floor(canyonRaw / 3.4) * 3.4 + smoothstep(0.08, 0.92, (canyonRaw % 3.4) / 3.4) * 3.4;
  }

  // SW Red Bamboo Fields (`cryo_timber`): mostly flat sweeping crimson bamboo meadows (1.9..3.6m) with subtle gentle ripples!
  let cryoHills = 0;
  if (bw.cryo_timber > 0.001) {
    const bambooWave = Math.sin(x * 0.019 + 0.8) * Math.cos(z * 0.021 - 0.5) + 0.35 * Math.sin((x + z) * 0.014);
    cryoHills = 2.4 + bambooWave * 0.85;
  }

  const redForestHills = bw.red_forest > 0.001 ? evalRedForestHeight(x, z) : 0;
  const lakeForestHills = bw.lake_forest > 0.001 ? evalLakeForestHeight(x, z) : 0;
  const coralCoastHills = bw.coral_coast > 0.001 ? evalCoralCoastHeight(x, z, distOrigin) : 0;

  // Inland-NE Sunlit Dune Forest (`dune_forest`)
  let duneForestHills = 0;
  if (bw.dune_forest > 0.001) {
    const inlandT = getDuneInlandFactor(x, z);
    const washMask = getDuneSandWashMask(x, z);
    const dunePhase = x * 0.048 - z * 0.032 + 1.4 * Math.sin(z * 0.024);
    const duneCrest = Math.pow(0.5 + 0.5 * Math.sin(dunePhase), 1.45);
    const duneCross = 0.5 + 0.5 * Math.cos(x * 0.025 + z * 0.041);
    const sandDunes = 2.0 + (duneCrest * 5.2 + duneCross * 1.8) * (1 - washMask * 0.68);

    const hillWave =
      10.5 +
      6.8 * Math.sin(x * 0.027 + 0.4) * Math.cos(z * 0.026 - 0.5) +
      5.4 * Math.cos((x - z) * 0.021 + 0.9) +
      4.2 * Math.sin(z * 0.034);
    const rawHill = Math.max(4.0, Math.min(22.5, hillWave)) * (1 - washMask * 0.78);
    const stepH = 6.2;
    const tIdx = Math.floor(rawHill / stepH);
    const tFrac = (rawHill - tIdx * stepH) / stepH;
    const rockyTerraces = 2.6 + (tIdx + smoothstep(0.14, 0.86, tFrac)) * stepH;

    duneForestHills = sandDunes * (1 - inlandT) + rockyTerraces * inlandT;
  }

  // Large Northwest Terracotta Dune Desert (`dune_desert`)
  const duneDesertHills = bw.dune_desert > 0.001 ? evalDuneDesertHeight(x, z) : 0;

  // Southeast Pale-Sand Rocky Desert (`rocky_desert`)
  const rockyDesertHills = bw.rocky_desert > 0.001 ? evalRockyDesertHeight(x, z) : 0;

  // North-Northwest Crimson Fungal Ravine (`fungal_mycelium`)
  const fungalMyceliumHills = bw.fungal_mycelium > 0.001 ? evalFungalMyceliumHeight(x, z) : 0;

  // Mid-Map Blighted Gas Marsh
  let toxicMarshHills = 0;
  if (bw.toxic_marsh > 0.001) {
    const toxicWave =
      Math.sin(x * 0.042 + 0.8) * Math.cos(z * 0.038 - 0.5) + 0.45 * Math.sin((x - z) * 0.029);
    toxicMarshHills = Math.max(0, (toxicWave + 0.12) * 1.15);
  }

  // Southern Ancient Titan Forest (elliptical outer cliff-bluff plateaus scaled cleanly to 550m x 730m footprint!)
  let titanForestHills = 0;
  if (bw.titan_forest > 0.001) {
    const tdx = (x - TITAN_FOREST_CENTER_X) / TITAN_FOREST_RX;
    const tdz = (z - TITAN_FOREST_CENTER_Z) / TITAN_FOREST_RZ;
    const tNorm = Math.sqrt(tdx * tdx + tdz * tdz);
    const tAng = Math.atan2(tdz, tdx);

    const floorWave =
      Math.sin(x * 0.026 + 0.7) * Math.cos(z * 0.024 - 0.4) + 0.45 * Math.sin((x - z) * 0.019);
    const floorRaw = Math.max(0, (floorWave + 0.42) * 4.4) * (0.28 + 0.72 * valleyCorridorMask);
    const floorTerrace =
      Math.floor(floorRaw / 2.4) * 2.4 + smoothstep(0.14, 0.86, (floorRaw % 2.4) / 2.4) * 2.4;

    // Open sunlit northern gateway facing spawn; towering 24–28m stepped mossy cliff plateaus wrapping West, South & East!
    const outerArcMask = smoothstep(-0.32, 0.08, tdz);
    const cliffNoise = 0.055 * Math.sin(tAng * 4 + 0.3) + 0.035 * Math.cos(tAng * 7 - 0.9);
    const cliffInnerEdge = 0.58 + cliffNoise;
    const cliffOuterEdge = 1.02 + cliffNoise * 0.5;
    const cliffRise = smoothstep(cliffInnerEdge - 0.035, cliffInnerEdge + 0.055, tNorm);
    const cliffDropOutside = 1 - smoothstep(cliffOuterEdge - 0.06, cliffOuterEdge + 0.09, tNorm);
    const bluffBreaks = smoothstep(0.12, 0.36, Math.abs(Math.sin(tAng * 3.0 + 0.5)));
    const cliffHeight =
      outerArcMask * cliffRise * cliffDropOutside * (0.45 + 0.55 * bluffBreaks) * (24.5 + 3.5 * Math.cos(tAng * 3));

    titanForestHills = floorTerrace + cliffHeight;
  }

  const spireCliffsHills = bw.spire_cliffs > 0.001 ? evalSpireCliffsHeight(x, z) : 0;
  const blueCraterHills = bw.blue_crater > 0.001 ? evalBlueCraterHeight(x, z) : 0;

  const biomeHills =
    meadowHills * bw.starter_meadow +
    basaltTerrace * bw.basalt_ridge +
    marshHills * bw.marsh_lagoon +
    canyonBench * bw.amber_canyon +
    cryoHills * bw.cryo_timber +
    redForestHills * bw.red_forest +
    lakeForestHills * bw.lake_forest +
    coralCoastHills * bw.coral_coast +
    duneForestHills * bw.dune_forest +
    duneDesertHills * bw.dune_desert +
    rockyDesertHills * bw.rocky_desert +
    toxicMarshHills * bw.toxic_marsh +
    titanForestHills * bw.titan_forest +
    spireCliffsHills * bw.spire_cliffs +
    blueCraterHills * bw.blue_crater +
    fungalMyceliumHills * bw.fungal_mycelium;

  // Northern UESC Base sits on a graded, flat concrete compound pad (y = 0) with smooth outer slope transitions
  const uescPadFlatten = 1 - smoothstep(0.1, 0.58, bw.uesc_base);
  let hills = biomeHills * valleyFlatMask * uescPadFlatten;

  // Carve smooth C1-continuous underwater basins (~2.35m deep) inside eligible still marsh/lagoon pools
  if (distOrigin <= MAX_MARSH_FEATURE_RADIUS + 4) {
    hills = carveDeepMarshPoolBasins(x, z, hills);
  }

  // Sculpt the Spire Coast Rock-Spire Surround (`COAST_SPIRE_RIM_POLYGON`)
  hills = applyCoastSpireRimBluff(x, z, hills, uescPadFlatten, bw.toxic_marsh);

  // Sculpt Crimson Fungal Ravine Border Cliffs, Western Border Canyon, Scary Dune Valley & Spawn Entry Canyon
  if (x < 295 && z < -195) {
    hills = applyFungalBorderCliffsAndCanyons(x, z, hills, uescPadFlatten, padBlend);
  }

  // Carve the lowland winding Crimson River through flat Red Bamboo Fields (`cryo_timber`),
  // staying strictly off the elevated ~52m Red Forest escarpment!
  if (
    x >= RED_RIVER_BOUNDS.minX &&
    x <= RED_RIVER_BOUNDS.maxX &&
    z >= RED_RIVER_BOUNDS.minZ &&
    z <= RED_RIVER_BOUNDS.maxZ &&
    bw.cryo_timber > 0.12 &&
    bw.red_forest < 0.35
  ) {
    const rInfo = getRedRiverInfo(x, z);
    if (rInfo.dist < rInfo.halfWidth + 8.5) {
      const bankT = smoothstep(rInfo.halfWidth - 2.2, rInfo.halfWidth + 7.5, rInfo.dist);
      const bedY = 0.05 + 0.35 * smoothstep(0, rInfo.halfWidth - 2.0, rInfo.dist);
      hills = bedY + (hills - bedY) * bankT;
    }
  }

  // Carve shallow reflective plunge basins at the lowland foot of the 2 front-facing 52–54m Escarpment Waterfalls!
  if (
    x >= CLIFF_POOL_BOUNDS.minX &&
    x <= CLIFF_POOL_BOUNDS.maxX &&
    z >= CLIFF_POOL_BOUNDS.minZ &&
    z <= CLIFF_POOL_BOUNDS.maxZ
  ) {
    for (const wf of CLIFF_WATERFALLS) {
      if (wf.bottomY >= 10) continue;
      const pnx = (x - wf.poolX) / (wf.poolRx + 3.5);
      const pnz = (z - wf.poolZ) / (wf.poolRz + 3.5);
      const pd = Math.sqrt(pnx * pnx + pnz * pnz);
      if (pd < 1.25) {
        const poolT = smoothstep(0.75, 1.22, pd);
        const bedY = wf.bottomY - 0.55;
        hills = bedY + (hills - bedY) * poolT;
      }
    }
  }

  // Carve the winding cerulean desert streams & coastal estuary through the Rocky Desert (`rocky_desert`) into Coral Coast!
  if (bw.rocky_desert > 0.05 || (bw.coral_coast > 0.05 && x > 1180 && z > -520)) {
    hills = carveRockyRiverBed(x, z, hills);
  }

  // Outer mountain ring if inner pocket biomes ever extend past WORLD_BASIN_INTERIOR_RADIUS in future expansions
  let mountains = 0;
  if (distOrigin > WORLD_BASIN_INTERIOR_RADIUS) {
    const craterRimClear = Math.max(
      1 - smoothstep(185, 240, Math.hypot(x - BLUE_CRATER_CENTER_X, z - BLUE_CRATER_CENTER_Z)),
      1 - smoothstep(108, 152, Math.hypot(x - LAKE_FOREST_CENTER_X, z - LAKE_FOREST_CENTER_Z)) * 0.55,
      1 - smoothstep(235, 305, Math.hypot(x - DUNE_DESERT_CENTER_X, z - DUNE_DESERT_CENTER_Z)) * 0.65,
      1 - smoothstep(190, 265, Math.hypot(x - RED_FOREST_CENTER_X, z - RED_FOREST_CENTER_Z)) * 0.55
    );
    const uescRimClear = 1 - smoothstep(115, 185, Math.hypot(x - UESC_BASE_CENTER_X, z - UESC_BASE_CENTER_Z));
    const rimStartPush = Math.max(craterRimClear * 52, uescRimClear * 98);
    const rimEndPush = Math.max(craterRimClear * 32, uescRimClear * 62);
    const rimT = smoothstep(WORLD_BASIN_INTERIOR_RADIUS + rimStartPush, WORLD_RIM_OUTER_RADIUS + rimEndPush, distOrigin);
    if (rimT > 0) {
      const ridgeNoise =
        0.68 +
        0.34 * Math.sin(Math.atan2(z, x) * 14 + distOrigin * 0.022) +
        0.26 * Math.cos(x * 0.028) * Math.sin(z * 0.028);
      const neOpenSea = x > 0 && z < 0 ? getNeOceanCorridorMask(x, z) : 0;
      mountains = rimT * rimT * 74 * Math.max(0.35, ridgeNoise) * (1 - neOpenSea) * uescPadFlatten;
    }
  }

  return hills + mountains;
}

/**
 * Deterministic Tau Ceti IV 3.0 km-scale heightfield (3,000m playable diameter):
 * - Strictly flat (y = 0) inside the starter factory valley, marsh lagoons, and every outpost/structure pad.
 * - Distinct biome topography across the 4 quadrants:
 *   - NE Marsh Lagoons: low gentle wetland flats
 *   - NW Basalt Ridge: terraced volcanic plateaus & crags
 *   - SE Amber Canyon: broad stepped sandstone benches & valleys
 *   - SW Cryo-Mist Timberlands: rolling alpine ridges & gorges
 * - Dramatic outer mountain ring rising beyond r = 1390m up to ~74m peaks framing the 3.0 km horizon.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distOrigin = Math.sqrt(x * x + z * z);
  if (distOrigin > OUTER_TERRAIN_FAST_PATH_RADIUS) {
    return getOuterBasinTerrainHeight(x, z, distOrigin);
  }
  return getInnerBasinTerrainHeight(x, z, distOrigin);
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
    // NE Bio-Teal Marsh Lagoons (centered in shifted NE lagoon pools)
    { gx: 115, gz: -88, resource: 'fld_coolant', purity: 'pure' },
    { gx: 134, gz: -72, resource: 'fld_coolant', purity: 'pure' },
    { gx: 68, gz: -60, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 76, gz: -48, resource: 'ore_ferrite', purity: 'normal' },
    // SE Amber Canyon Badlands (clear of C41 at 128,74 & arch at 92,48)
    { gx: 36, gz: 26, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 74, gz: 44, resource: 'ore_ferrite', purity: 'pure' },
    { gx: 58, gz: 52, resource: 'ore_regolith', purity: 'pure' },
    { gx: 38, gz: 64, resource: 'ore_carbonite', purity: 'pure' },
    // SW Cryo-Mist Timberlands (coolant centered in shifted SW oasis pool)
    { gx: -44, gz: 36, resource: 'ore_carbonite', purity: 'pure' },
    { gx: -68, gz: 48, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -54, gz: 62, resource: 'ore_regolith', purity: 'normal' },
    { gx: -138, gz: 58, resource: 'fld_coolant', purity: 'pure' },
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

    // --- Layer 4 Synthetic Crude Oil Seepage Fields ---
    // Primary Inner Coral Coast Oil Cluster (5 nodes: 4 on enlarged ci_01 + 1 centered on enlarged ci_02)
    { gx: 185, gz: -179, resource: 'fld_crude', purity: 'pure' },
    { gx: 191, gz: -180, resource: 'fld_crude', purity: 'pure' },
    { gx: 196, gz: -177, resource: 'fld_crude', purity: 'normal' },
    { gx: 189, gz: -175, resource: 'fld_crude', purity: 'normal' },
    { gx: 214, gz: -166, resource: 'fld_crude', purity: 'pure' },
    // Mid-Archipelago Oil Fields (3 nodes: 2 on ci_15 mid-north sand island + 1 on ci_17 mid-east island)
    { gx: 275, gz: -362, resource: 'fld_crude', purity: 'pure' },
    { gx: 281, gz: -364, resource: 'fld_crude', purity: 'normal' },
    { gx: 412, gz: -282, resource: 'fld_crude', purity: 'pure' },
    // Outer Frontier Atoll Oil Fields (3 nodes: 1 on ci_22 outer-north atoll + 2 on ci_23 outer-east atoll)
    { gx: 372, gz: -460, resource: 'fld_crude', purity: 'pure' },
    { gx: 476, gz: -412, resource: 'fld_crude', purity: 'pure' },
    { gx: 482, gz: -414, resource: 'fld_crude', purity: 'normal' },
    // Secondary Desert Oil Deposits: 2 nodes in the flat pale sand of shifted Southeast Rocky Desert (`rocky_desert`)
    { gx: 250, gz: 320, resource: 'fld_crude', purity: 'pure' },
    { gx: 282, gz: 318, resource: 'fld_crude', purity: 'normal' },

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

    // --- UESC Sector 07 Core Starter Deposits (Inside Pinwheel Base industrial yards for initial UESC extraction) ---
    { gx: -18, gz: -344 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_ferrite', purity: 'normal' },   // NW Metals Foundry
    { gx: -18, gz: -352 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_cuprite', purity: 'normal' },   // NW Metals Foundry
    { gx: 42, gz: -346 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_carbonite', purity: 'normal' },  // NE Power & Fuel Yard
    { gx: 36, gz: -346 + UESC_BASE_TILE_SHIFT_Z, resource: 'fld_coolant', purity: 'normal' },    // NE Power & Coolant Yard
    { gx: -22, gz: -302 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_regolith', purity: 'normal' },  // SW Ordnance & Concrete Yard

    // --- Far-North Sector 07 Frontier Expansion Ring (Nearby deposits UESC captures early/mid-game before expanding across map) ---
    { gx: -38, gz: -294 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_ferrite', purity: 'normal' },
    { gx: 68, gz: -290 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_cuprite', purity: 'normal' },
    { gx: -8, gz: -268 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_carbonite', purity: 'normal' },
    { gx: 36, gz: -266 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_regolith', purity: 'normal' },
    { gx: -46, gz: -252 + UESC_BASE_TILE_SHIFT_Z, resource: 'ore_quartz', purity: 'normal' },
    { gx: 86, gz: -264 + UESC_BASE_TILE_SHIFT_Z, resource: 'fld_coolant', purity: 'normal' },

    // --- NNW Crimson Fungal Ravine (`fungal_mycelium`) Frontier Exotic & Industrial Deposits ---
    { gx: -90, gz: -280, resource: 'ore_brimstone', purity: 'pure' },
    { gx: -170, gz: -395, resource: 'ore_cetinite', purity: 'pure' },
    { gx: -240, gz: -520, resource: 'ore_quartz', purity: 'pure' },
    { gx: -115, gz: -590, resource: 'gas_cryo_n2', purity: 'pure' },
  ];
}

const WORLD_ORE_NODE_WORLD_COORDS: Array<{ x: number; z: number; resource: ResourceNode['resource'] }> =
  getWorldOreNodes().map((n) => ({
    x: n.gx * TILE_SIZE,
    z: n.gz * TILE_SIZE,
    resource: n.resource,
  }));

// Nodes placed on naturally flat coastal sand islets or desert sand plains (e.g. Coral Coast & Rocky Desert crude oil)
// keep their natural dry sand elevation instead of being pulled down to y = 0 by padBlend!
const WORLD_ORE_NODE_FLAT_PADS: Array<{ x: number; z: number }> = WORLD_ORE_NODE_WORLD_COORDS.filter(
  (n) => n.resource !== 'fld_crude'
);

const INNER_ORE_FLAT_PADS = WORLD_ORE_NODE_FLAT_PADS.filter((np) => Math.hypot(np.x, np.z) <= 740);
const OUTER_ORE_FLAT_PADS = WORLD_ORE_NODE_FLAT_PADS.filter((np) => Math.hypot(np.x, np.z) > 740);

// Auto-computed outer bounding radii for O(1) short-circuiting of pad/marsh/clear-zone loops across the 3.0 km basin
const MAX_INNER_PAD_RADIUS = Math.max(
  ...MARATHON_OUTPOSTS.map((op) => Math.hypot(op.x, op.z) + 30),
  ...WORLD_STRUCTURES.map((st) => Math.hypot(st.x, st.z) + 26),
  ...INNER_ORE_FLAT_PADS.map((np) => Math.hypot(np.x, np.z) + 15)
);
const MAX_PAD_FEATURE_RADIUS = Math.max(
  MAX_INNER_PAD_RADIUS,
  ...OUTER_ORE_FLAT_PADS.map((np) => Math.hypot(np.x, np.z) + 15)
);
const MAX_MARSH_FEATURE_RADIUS = Math.max(...MARSH_POOLS.map((p) => Math.hypot(p.x, p.z) + Math.max(p.rx, p.rz) + 2));
const MAX_MARSH_PAD_RADIUS = Math.max(...MARSH_POOLS.map((p) => Math.hypot(p.x, p.z) + Math.max(p.rx, p.rz) + 12));
const MAX_CLEAR_ZONE_RADIUS = Math.max(
  MAX_PAD_FEATURE_RADIUS,
  ...WORLD_ORE_NODE_WORLD_COORDS.map((np) => Math.hypot(np.x, np.z) + 15),
  ...WORLD_LANDMARKS.map((lm) => Math.hypot(lm.x, lm.z) + 10 * lm.scale + 4),
  ...TOXIC_SPIRES.map((sp) => Math.hypot(sp.x, sp.z) + 6 * sp.scale + 4),
  ...TITAN_COLOSSUS_TREES.map((tc) => Math.hypot(tc.x, tc.z) + 9 * tc.scale + 4),
  ...CLIFF_MONOLITHS.map((cm) => Math.hypot(cm.x, cm.z) + Math.max(cm.width, cm.depth) + 4),
  ...CLIFF_WATERFALLS.map((wf) => Math.hypot(wf.poolX, wf.poolZ) + Math.max(wf.poolRx, wf.poolRz) + 8),
  ...COAST_SEA_STACKS.map((ss) => Math.hypot(ss.x, ss.z) + Math.max(ss.rx, ss.rz) + 6),
  ...FUNGAL_BASALT_OUTCROPS.map((fb) => Math.hypot(fb.x, fb.z) + Math.max(fb.rx, fb.rz) + 6),
  ...FUNGAL_HERO_GROVES.map((fg) => Math.hypot(fg.x, fg.z) + 7 * fg.scale + 4),
  Math.hypot(BLUE_CRATER_CENTER_X, BLUE_CRATER_CENTER_Z) + BLUE_CRATER_RADIUS + 20,
  Math.hypot(UESC_BASE_CENTER_X, UESC_BASE_CENTER_Z) + UESC_BASE_RADIUS + 20
);

// Cache-contiguous Float64Array pad/marsh flattening tables ([x, z, innerR, outerR, ...]) eliminating V8 hidden-class deopts
const INNER_PAD_FLATTEN_DATA = (() => {
  const count = MARATHON_OUTPOSTS.length + WORLD_STRUCTURES.length + INNER_ORE_FLAT_PADS.length;
  const arr = new Float64Array(count * 4);
  let o = 0;
  for (const op of MARATHON_OUTPOSTS) {
    arr[o++] = op.x;
    arr[o++] = op.z;
    arr[o++] = 14;
    arr[o++] = 26;
  }
  for (const st of WORLD_STRUCTURES) {
    arr[o++] = st.x;
    arr[o++] = st.z;
    arr[o++] = 10;
    arr[o++] = 22;
  }
  for (const np of INNER_ORE_FLAT_PADS) {
    arr[o++] = np.x;
    arr[o++] = np.z;
    arr[o++] = 5.5;
    arr[o++] = 12.5;
  }
  return arr;
})();

const OUTER_PAD_FLATTEN_DATA = (() => {
  const arr = new Float64Array(OUTER_ORE_FLAT_PADS.length * 4);
  let o = 0;
  for (const np of OUTER_ORE_FLAT_PADS) {
    arr[o++] = np.x;
    arr[o++] = np.z;
    arr[o++] = 5.5;
    arr[o++] = 12.5;
  }
  return arr;
})();

const OUTER_PAD_BOUNDS = (() => {
  if (OUTER_ORE_FLAT_PADS.length === 0) {
    return { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const np of OUTER_ORE_FLAT_PADS) {
    if (np.x < minX) minX = np.x;
    if (np.x > maxX) maxX = np.x;
    if (np.z < minZ) minZ = np.z;
    if (np.z > maxZ) maxZ = np.z;
  }
  return { minX: minX - 14, maxX: maxX + 14, minZ: minZ - 14, maxZ: maxZ + 14 };
})();

const MARSH_FLATTEN_DATA = (() => {
  const arr = new Float64Array(MARSH_POOLS.length * 4);
  let o = 0;
  for (const p of MARSH_POOLS) {
    const maxR = Math.max(p.rx, p.rz);
    arr[o++] = p.x;
    arr[o++] = p.z;
    arr[o++] = maxR + 1.5;
    arr[o++] = maxR + 10;
  }
  return arr;
})();

interface DeepMarshCarveEntry {
  x: number;
  z: number;
  rx: number;
  rz: number;
  cosNegRot: number;
  sinNegRot: number;
  maxR: number;
}

/**
 * Flags each MARSH_POOLS entry as a deep carved still-water basin (~2.35m deep) when it sits
 * outside the 76m starter safe zone and contains zero resource nodes or Toxic Spore-Chimneys.
 */
const DEEP_MARSH_POOL_FLAGS: boolean[] = (() => {
  const oreNodes = getWorldOreNodes();
  return MARSH_POOLS.map((p) => {
    if (Math.hypot(p.x, p.z) < ENEMY_SPAWN_SAFE_RADIUS) return false;
    const padR = Math.max(p.rx, p.rz) + 4.0;
    for (let i = 0; i < oreNodes.length; i++) {
      const ox = oreNodes[i].gx * TILE_SIZE;
      const oz = oreNodes[i].gz * TILE_SIZE;
      if (Math.hypot(ox - p.x, oz - p.z) < padR) return false;
    }
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    for (let i = 0; i < TOXIC_SPIRES.length; i++) {
      const dx = TOXIC_SPIRES[i].x - p.x;
      const dz = TOXIC_SPIRES[i].z - p.z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const d2 = (lx / p.rx) * (lx / p.rx) + (lz / p.rz) * (lz / p.rz);
      if (d2 < 1.15) return false;
    }
    return true;
  });
})();

const DEEP_MARSH_CARVE_LIST: DeepMarshCarveEntry[] = (() => {
  const list: DeepMarshCarveEntry[] = [];
  for (let i = 0; i < MARSH_POOLS.length; i++) {
    if (!DEEP_MARSH_POOL_FLAGS[i]) continue;
    const p = MARSH_POOLS[i];
    list.push({
      x: p.x,
      z: p.z,
      rx: p.rx,
      rz: p.rz,
      cosNegRot: Math.cos(-p.rot),
      sinNegRot: Math.sin(-p.rot),
      maxR: Math.max(p.rx, p.rz) + 0.5,
    });
  }
  return list;
})();

/** Returns true if MARSH_POOLS[poolIndex] has a deep carved (~2.35m) still-water underwater basin. */
export function isDeepStillMarshPool(poolIndex: number): boolean {
  return poolIndex >= 0 && poolIndex < DEEP_MARSH_POOL_FLAGS.length && DEEP_MARSH_POOL_FLAGS[poolIndex];
}

/** Returns the authoritative water surface elevation for MARSH_POOLS[poolIndex]. */
export function getMarshPoolWaterY(poolIndex: number): number {
  if (isDeepStillMarshPool(poolIndex)) return 0.024;
  const p = MARSH_POOLS[poolIndex];
  return p ? getTerrainHeight(p.x, p.z) + 0.024 : 0.024;
}

function carveDeepMarshPoolBasins(x: number, z: number, hills: number): number {
  let h = hills;
  for (let i = 0; i < DEEP_MARSH_CARVE_LIST.length; i++) {
    const p = DEEP_MARSH_CARVE_LIST[i];
    const dx = x - p.x;
    if (dx <= -p.maxR || dx >= p.maxR) continue;
    const dz = z - p.z;
    if (dz <= -p.maxR || dz >= p.maxR) continue;
    const lx = dx * p.cosNegRot - dz * p.sinNegRot;
    const lz = dx * p.sinNegRot + dz * p.cosNegRot;
    const d = Math.hypot(lx / p.rx, lz / p.rz);
    if (d < 0.98) {
      // Smooth C1-continuous underwater basin dropping to -2.35m in the core so Tether-Urchins submerge cleanly!
      const bowlT = 1 - smoothstep(0.56, 0.96, d);
      const bedY = -2.35 * bowlT;
      if (bedY < h) h = bedY;
    }
  }
  return h;
}

const OUTER_TERRAIN_FAST_PATH_RADIUS = Math.max(
  MAX_INNER_POCKET_BIOME_RADIUS,
  MAX_PAD_FEATURE_RADIUS,
  MAX_MARSH_PAD_RADIUS,
  740
);

/** Checks if a world coordinate should remain clear of tall trees/boulders (starter pad, outposts, structures, landmarks, ore nodes, toxic spires, UESC base concrete). */
export function isGameplayClearZone(
  x: number,
  z: number,
  oreNodes: Array<{ gx: number; gz: number }>,
  pad = 2.0
): boolean {
  if (Math.hypot(x, z) > MAX_CLEAR_ZONE_RADIUS + pad) return false;
  // Starter factory pad + burner/poles + spawn corridor
  if (x > -11.5 - pad && x < 16.5 + pad && z > -15.5 - pad && z < 8.5 + pad) return true;

  // Monumental 20m x 20m Orbital DCON Launch Complex apron & NW viewing plaza (keep tall trees/boulders clear of pad, stairs & blast zone)
  if (x > -14.5 - pad && x < 23.5 + pad && z > -56.5 - pad && z < -14.5 + pad) return true;

  // Northern UESC Forward Base poured concrete compound apron (suppress trees/boulders inside base)
  if (isPointInUescConcrete(x, z, Math.max(0, pad - 2))) return true;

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

  // Toxic gas spires in the Blighted Gas Marsh
  for (const sp of TOXIC_SPIRES) {
    const r = 4.4 * sp.scale + pad;
    if (Math.abs(x - sp.x) < r && Math.abs(z - sp.z) < r && Math.hypot(x - sp.x, z - sp.z) < r) return true;
  }

  // Colossal Ancient Titan Tree flared trunks (keep regular trees out of the giant trunk cores!)
  for (const tc of TITAN_COLOSSUS_TREES) {
    const r = 5.4 * tc.scale + pad;
    if (Math.abs(x - tc.x) < r && Math.abs(z - tc.z) < r && Math.hypot(x - tc.x, z - tc.z) < r) return true;
  }

  // Cascade Maze Cliffs monolithic pillars & plunge pools (keep trees out of solid stone columns & pools)
  for (const cm of CLIFF_MONOLITHS) {
    const r = Math.max(cm.width, cm.depth) * 0.6 + pad;
    if (Math.abs(x - cm.x) < r && Math.abs(z - cm.z) < r && Math.hypot(x - cm.x, z - cm.z) < r) return true;
  }
  if (isPointInCliffPool(x, z, Math.max(0, pad - 0.5))) return true;

  // Blue Crater Lake water basin & fossilized coral monolith trunks
  if (isPointInBlueCraterLake(x, z, Math.max(0, pad - 0.5))) return true;
  for (const cc of CRATER_CORAL_MONOLITHS) {
    const r = 3.2 * cc.scale + pad;
    if (Math.abs(x - cc.x) < r && Math.abs(z - cc.z) < r && Math.hypot(x - cc.x, z - cc.z) < r) return true;
  }

  // Crimson River channel & Red Biome rock outcrops / monoliths
  if (isPointInRedRiver(x, z, Math.max(0, pad - 0.4))) return true;
  for (const ro of RED_BIOME_OUTCROPS) {
    const r = Math.max(ro.rx, ro.rz) * 0.85 + pad;
    if (Math.abs(x - ro.x) < r && Math.abs(z - ro.z) < r && Math.hypot(x - ro.x, z - ro.z) < r) return true;
  }

  // Jade Lake Forest water basin & skyline cliff pillars
  if (isPointInLakeForestWater(x, z, Math.max(0, pad - 0.4))) return true;
  for (const lp of LAKE_CLIFF_PILLARS) {
    const r = Math.max(lp.rx, lp.rz) * 0.9 + pad;
    if (Math.abs(x - lp.x) < r && Math.abs(z - lp.z) < r && Math.hypot(x - lp.x, z - lp.z) < r) return true;
  }

  // Northeast Spire Coral Coast ocean water, sea-stacks & waterfall arch core
  if (isPointInCoralCoastWater(x, z, Math.max(0, pad - 0.5))) return true;
  for (const ss of COAST_SEA_STACKS) {
    const r = Math.max(ss.rx, ss.rz) * 0.95 + pad;
    if (Math.abs(x - ss.x) < r && Math.abs(z - ss.z) < r && Math.hypot(x - ss.x, z - ss.z) < r) return true;
  }
  if (Math.hypot(x - COAST_WATERFALL_ARCH.x, z - COAST_WATERFALL_ARCH.z) < 22 + pad) return true;

  // Inland-NE Dune Forest rocky cliff crags & dune outcrops
  for (const df of DUNE_FOREST_OUTCROPS) {
    const r = Math.max(df.rx, df.rz) * 0.9 + pad;
    if (Math.abs(x - df.x) < r && Math.abs(z - df.z) < r && Math.hypot(x - df.x, z - df.z) < r) return true;
  }

  // Northwest Dune Desert horizon Arch-Mesas & chunky sandstone crags
  for (const dm of DESERT_MESA_ARCHES) {
    const r = Math.max(dm.rx, dm.rz) * 0.95 + pad;
    if (Math.abs(x - dm.x) < r && Math.abs(z - dm.z) < r && Math.hypot(x - dm.x, z - dm.z) < r) return true;
  }
  for (const dr of DESERT_ROCK_OUTCROPS) {
    if (dr.kind === 'rock_slab') continue;
    const r = Math.max(dr.rx, dr.rz) * 0.9 + pad;
    if (Math.abs(x - dr.x) < r && Math.abs(z - dr.z) < r && Math.hypot(x - dr.x, z - dr.z) < r) return true;
  }

  // Southeast Rocky Desert rock ledges & desert buttes
  for (const rdo of ROCKY_DESERT_OUTCROPS) {
    const r = Math.max(rdo.rx, rdo.rz) * 0.92 + pad;
    if (Math.abs(x - rdo.x) < r && Math.abs(z - rdo.z) < r && Math.hypot(x - rdo.x, z - rdo.z) < r) return true;
  }

  // NNW Crimson Fungal Ravine wet basalt monoliths, crags & hero fungal spire grove cores
  for (const fbo of FUNGAL_BASALT_OUTCROPS) {
    const r = Math.max(fbo.rx, fbo.rz) * 0.92 + pad;
    if (Math.abs(x - fbo.x) < r && Math.abs(z - fbo.z) < r && Math.hypot(x - fbo.x, z - fbo.z) < r) return true;
  }
  for (const fhg of FUNGAL_HERO_GROVES) {
    const r = 4.6 * fhg.scale + pad;
    if (Math.abs(x - fhg.x) < r && Math.abs(z - fhg.z) < r && Math.hypot(x - fhg.x, z - fhg.z) < r) return true;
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

  // Dense harvestable Titan Forest perimeter trees right around the starter clearing
  const starterEdgeTrees: Array<[number, number, number]> = [
    [-13.5, -5.5, 13.5],
    [-12.5, 2.5, 12.2],
    [-16.0, 8.5, 14.8],
    [-15.0, -14.0, 14.2],
    [10.2, -7.2, 13.8],
    [9.5, 4.5, 12.6],
    [13.8, 9.8, 15.0],
    [14.2, -16.2, 13.6],
    [-6.5, 11.5, 14.0],
    [6.5, 12.0, 13.2],
    [0.5, 16.5, 15.2],
    [-10.8, 15.2, 13.8],
    [11.2, 15.8, 14.4],
    [-19.5, -1.5, 15.5],
    [18.0, 11.2, 14.0],
    [-2.5, -22.5, 14.8],
    [8.2, -23.0, 13.4],
    [-17.5, -21.5, 15.0],
  ];
  for (const [x, z, h] of starterEdgeTrees) {
    if (!isGameplayClearZone(x, z, oreNodes, 1.0) && !isPointInMarsh(x, z, -0.4)) {
      addFlora('tree', x, z, h);
    }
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
    [-14.2, 5.4],
    [12.4, 6.8],
    [-3.2, 13.4],
    [4.6, 14.0],
    [-15.8, -9.2],
    [13.6, -11.4],
  ];
  for (const [x, z] of starterEdgeBushes) {
    addFlora('bush', x, z, 0.85 + rand() * 0.45);
  }

  // Dense harvestable forest groves distributed across the Spawn Titan Forest, SW Crimson Bamboo Jungle,
  // NE Spire Coast, and sunken valleys of NW/SE (complemented by GPU-instanced chunk canopy density!)
  const groveClusters = [
    // Dense Spawn Titan Forest ring framing starter valley (close canopy sightlines!)
    { cx: 24, cz: -12, count: 22, spread: 14 },
    { cx: 26, cz: 14, count: 20, spread: 14 },
    { cx: -26, cz: -10, count: 22, spread: 14 },
    { cx: -28, cz: 14, count: 20, spread: 14 },
    { cx: -24, cz: -40, count: 18, spread: 16 },
    { cx: 20, cz: -44, count: 18, spread: 16 },
    { cx: 0, cz: 32, count: 22, spread: 18 },
    { cx: -44, cz: 2, count: 20, spread: 18 },
    { cx: 44, cz: 4, count: 18, spread: 18 },
    { cx: -38, cz: 36, count: 18, spread: 18 },
    { cx: 36, cz: 38, count: 16, spread: 18 },

    // SW Crimson Bamboo Canopy Jungle — towering stilt-root red/coral forests!
    { cx: -74, cz: 52, count: 28, spread: 24 },
    { cx: -124, cz: 34, count: 28, spread: 26 },
    { cx: -168, cz: 76, count: 26, spread: 26 },
    { cx: -116, cz: 136, count: 28, spread: 28 },
    { cx: -62, cz: 146, count: 24, spread: 24 },
    { cx: -186, cz: 128, count: 24, spread: 26 },
    { cx: -144, cz: 192, count: 22, spread: 26 },

    // NE Spire Coast Lagoon groves
    { cx: 68, cz: -98, count: 16, spread: 22 },
    { cx: 146, cz: -52, count: 16, spread: 22 },
    { cx: 126, cz: -146, count: 16, spread: 22 },
    { cx: 196, cz: -102, count: 16, spread: 24 },

    // NW Obsidian Spire Valley pine groves
    { cx: -86, cz: -54, count: 14, spread: 20 },
    { cx: -146, cz: -112, count: 14, spread: 22 },
    { cx: -48, cz: -132, count: 16, spread: 22 },
    { cx: 12, cz: -144, count: 16, spread: 22 },

    // SE Spire Valley floor lush oasis pockets
    { cx: 74, cz: 68, count: 12, spread: 20 },
    { cx: 152, cz: 82, count: 12, spread: 22 },
    { cx: 92, cz: 164, count: 14, spread: 24 },
    { cx: 28, cz: 118, count: 16, spread: 22 },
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
 * Deterministically populates AI security squads (heavy-shielded UESC Heavy Shield Troopers +
 * lighter base UESC Security Troopers) protecting man-made frontier outposts, derelict structures,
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
    const maxHp = getDefaultUnitMaxHp(kind, 'uesc');
    const maxShieldHp = getDefaultUnitMaxShieldHp(kind, 'uesc');
    enemies[id] = {
      id,
      kind,
      teamId: 'uesc',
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
      ...(maxShieldHp > 0
        ? { shieldHp: maxShieldHp, maxShieldHp, shieldHitFlash: 0, shieldRechargeDelay: 0 }
        : {}),
      perception: 0,
      alertState: 'neutral',
      attackCooldown: 0.4 + rand() * 0.6,
      hitFlash: 0,
      attackAnim: 0,
      stunTimer: 0,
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

    // Stronger UESC Heavy Shield Trooper holding the outpost approach
    spawnUnit('heavy_trooper', anchorX, anchorZ, anchorX, anchorZ, 5.5, `Outpost ${op.code}`);
    // Flanking Base UESC Security Trooper patrolling the perimeter
    spawnUnit(
      'trooper',
      anchorX + rx * 6.0 - fx * 2.5,
      anchorZ + rz * 6.0 - fz * 2.5,
      anchorX,
      anchorZ,
      8.5,
      `Outpost ${op.code}`
    );
    if (dist > 150) {
      // Deeper frontier installations get a second Heavy Shield Trooper or Base Trooper
      spawnUnit(
        dist > 205 ? 'heavy_trooper' : 'trooper',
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
    spawnUnit('heavy_trooper', ax, az, ax, az, 6.0, label);
    spawnUnit('trooper', ax + 4.5, az - 3.5, ax, az, 8.5, label);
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
      spawnUnit('heavy_trooper', wx + 5.2, wz + 3.2, wx, wz, 6.5, label);
      spawnUnit('trooper', wx - 5.0, wz + 4.0, wx, wz, 8.0, label);
      if (n.resource === 'ore_isotope' || n.resource === 'ore_anomaly') {
        spawnUnit('trooper', wx + 2.0, wz - 6.0, wx, wz, 8.5, label);
      }
    } else {
      // Mid-tier exotic & carbonite nodes protected by lighter Base UESC Trooper patrol
      spawnUnit('trooper', wx + 4.8, wz + 3.0, wx, wz, 7.5, label);
      spawnUnit('trooper', wx - 4.6, wz - 3.4, wx, wz, 7.5, label);
    }
  }

  // 4. UESC Sector 07 Pinwheel Base Garrison Squads (patrolling cleanly around the 3 Pinwheel wings & southern apron)
  const uescSquads: Array<{
    x: number;
    z: number;
    label: string;
    heavyTroopers: number;
    troopers: number;
  }> = [
    { x: UESC_BASE_CENTER_X - 20, z: UESC_BASE_CENTER_Z + 47, label: 'PINWHEEL SOUTH APRON', heavyTroopers: 1, troopers: 2 },
    { x: UESC_BASE_CENTER_X + 24, z: UESC_BASE_CENTER_Z + 43, label: 'COMMAND WING GUARD', heavyTroopers: 1, troopers: 2 },
    { x: UESC_BASE_CENTER_X - 48, z: UESC_BASE_CENTER_Z - 3, label: 'DRONE WING APRON', heavyTroopers: 1, troopers: 1 },
    { x: UESC_BASE_CENTER_X + 42, z: UESC_BASE_CENTER_Z - 1, label: 'PINWHEEL EAST PLAZA', heavyTroopers: 1, troopers: 2 },
    { x: UESC_BASE_CENTER_X + 20, z: UESC_BASE_CENTER_Z - 47, label: 'ORIENTATION WING', heavyTroopers: 1, troopers: 1 },
    { x: UESC_BASE_CENTER_X - 36, z: UESC_BASE_CENTER_Z - 45, label: 'PINWHEEL NORTHWEST', heavyTroopers: 1, troopers: 1 },
  ];
  for (const sq of uescSquads) {
    for (let i = 0; i < sq.heavyTroopers; i++) {
      spawnUnit('heavy_trooper', sq.x + i * 5.2, sq.z, sq.x, sq.z, 6.5, sq.label);
    }
    for (let j = 0; j < sq.troopers; j++) {
      const ang = j * 2.2 + 0.7;
      spawnUnit(
        'trooper',
        sq.x + Math.cos(ang) * 6.0,
        sq.z + Math.sin(ang) * 5.5,
        sq.x,
        sq.z,
        9.0,
        sq.label
      );
    }
  }

  return enemies;
}

/**
 * Generates deterministic wild Stalk-Strider ("BIO-07") ambush plants natively inside the
 * Red Bamboo Fields (`cryo_timber`) and elevated Crimson Red Forest (`red_forest`) bamboo groves.
 * Every spawn sits on dry, gentle-slope terrain clear of rivers, ore nodes, and landmarks.
 */
export function generateWorldStalkStriders(
  oreNodes: Array<{ gx: number; gz: number }>,
  allocId: () => string
): Record<string, StalkStriderEntity> {
  const striders: Record<string, StalkStriderEntity> = {};
  const placed: Array<{ x: number; z: number }> = [];
  const rand = createSeededRandom(7719);

  const isSpotValid = (
    x: number,
    z: number,
    allowedBiomes: readonly BiomeId[],
    minSpacing: number
  ): boolean => {
    if (Math.hypot(x, z) > WORLD_BASIN_INTERIOR_RADIUS - 24) return false;
    const biome = getBiomeAt(x, z);
    if (!allowedBiomes.includes(biome)) return false;
    if (isPointInRedRiver(x, z, 3.2)) return false;
    if (isPointInMarsh(x, z, 0.5)) return false;
    if (isGameplayClearZone(x, z, oreNodes, 3.0)) return false;
    if (getTerrainSlope(x, z) > 0.34) return false;
    const y = getTerrainHeight(x, z);
    if (biome === 'cryo_timber' && (y < RED_RIVER_WATER_Y + 0.45 || y > 14.5)) return false;
    for (const p of placed) {
      if (Math.hypot(p.x - x, p.z - z) < minSpacing) return false;
    }
    return true;
  };

  const spawnAt = (x: number, z: number) => {
    const id = allocId();
    const y = getTerrainHeight(x, z);
    striders[id] = {
      id,
      x,
      y,
      z,
      homeX: x,
      homeZ: z,
      yaw: rand() * Math.PI * 2,
      hp: 140,
      maxHp: 140,
      mode: 'dormant',
      transformProgress: 0,
      walkPhase: 0,
      attackAnimProgress: 0,
      attackDealtDamage: false,
      attackCooldown: 0,
      calmTimer: 0,
      hitFlash: 0,
      stunTimer: 0,
      observedByPlayer: false,
    };
    placed.push({ x, z });
  };

  const tryPlaceNear = (
    cx: number,
    cz: number,
    allowedBiomes: readonly BiomeId[],
    minSpacing: number
  ): boolean => {
    for (let r = 0; r <= 24; r += 4) {
      const steps = r === 0 ? 1 : 12;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2 + 0.3;
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        if (isSpotValid(tx, tz, allowedBiomes, minSpacing)) {
          spawnAt(tx, tz);
          return true;
        }
      }
    }
    return false;
  };

  // 1. Curated first-encounter ambush sites in Red Bamboo Fields near ?spawn=red_bamboo (-340, 180)
  // Positioned ~30-55m away so they start camouflaged among real Red Bamboo without instant spawn aggro.
  tryPlaceNear(-365, 200, ['cryo_timber'], 34);
  tryPlaceNear(-320, 228, ['cryo_timber'], 38);
  tryPlaceNear(-390, 152, ['cryo_timber'], 38);

  // 2. Deterministic scatter across the broad SW Red Bamboo Fields (`cryo_timber`)
  let bambooAdded = 0;
  for (let attempt = 0; attempt < 900 && bambooAdded < 15; attempt++) {
    const x = -1040 + rand() * 820;
    const z = 85 + rand() * 820;
    if (isSpotValid(x, z, ['cryo_timber'], 52)) {
      spawnAt(x, z);
      bambooAdded++;
    }
  }

  // 3. Elevated Crimson Red Forest (`red_forest`) highland bamboo groves
  let redForestAdded = 0;
  for (let attempt = 0; attempt < 600 && redForestAdded < 5; attempt++) {
    const x = -740 + rand() * 350;
    const z = 195 + rand() * 415;
    if (isSpotValid(x, z, ['red_forest'], 56)) {
      spawnAt(x, z);
      redForestAdded++;
    }
  }

  return striders;
}

let cachedDuneWeaverDenSites: Array<{ x: number; z: number }> | null = null;

/**
 * Generates deterministic wild Dune-Weaver ("DW-097-X" // "BIO-08") desert trapdoor predators across
 * NW Terracotta Dune Desert (`dune_desert`) and SE Pale-Sand Rocky Desert (`rocky_desert`),
 * assigning each den its exact biome camouflage palette.
 */
export function generateWorldDuneWeavers(
  oreNodes: Array<{ gx: number; gz: number }>,
  allocId: () => string
): Record<string, DuneWeaverEntity> {
  const weavers: Record<string, DuneWeaverEntity> = {};
  const placed: Array<{ x: number; z: number }> = [];
  const rand = createSeededRandom(8847);

  type DesertBiome = 'dune_desert' | 'rocky_desert';
  const biomeToVariant = (b: DesertBiome): DuneWeaverBiomeVariant =>
    b === 'dune_desert' ? 'terracotta' : 'pale_blush';

  const isSpotValid = (
    x: number,
    z: number,
    allowedBiomes: readonly DesertBiome[],
    minSpacing: number
  ): DesertBiome | null => {
    if (Math.hypot(x, z) > WORLD_BASIN_INTERIOR_RADIUS - 32) return null;
    const biome = getBiomeAt(x, z);
    if (!allowedBiomes.includes(biome as DesertBiome)) return null;
    const desertBiome = biome as DesertBiome;
    if (isPointInRockyRiver(x, z, 8.5)) return null;
    if (isPointInCoralCoastWater(x, z, 10.0)) return null;
    if (isPointInMarsh(x, z, 2.0)) return null;
    if (isGameplayClearZone(x, z, oreNodes, 5.0)) return null;
    for (const dr of DESERT_ROCK_OUTCROPS) {
      if (dr.kind !== 'rock_slab') continue;
      if (Math.hypot(x - dr.x, z - dr.z) < Math.max(dr.rx, dr.rz) + 5.0) return null;
    }
    if (getTerrainSlope(x, z) > 0.28) return null;
    const y = getTerrainHeight(x, z);
    if (desertBiome === 'rocky_desert' && y < getRockyRiverWaterYAt(z) + 0.65) return null;
    for (const p of placed) {
      if (Math.hypot(p.x - x, p.z - z) < minSpacing) return null;
    }
    return desertBiome;
  };

  const spawnAt = (x: number, z: number, biome: DesertBiome) => {
    const id = allocId();
    const y = getTerrainHeight(x, z);
    const denYaw = rand() * Math.PI * 2;
    weavers[id] = {
      id,
      biome,
      variant: biomeToVariant(biome),
      x,
      y,
      z,
      homeX: x,
      homeY: y,
      homeZ: z,
      denYaw,
      yaw: denYaw,
      hp: 160,
      maxHp: 160,
      mode: 'hidden_peek',
      animProgress: 0,
      walkPhase: 0,
      nextAttackKind: 'bite_lunge',
      attackHitMask: 0,
      attackCooldown: 0,
      calmTimer: 0,
      hitFlash: 0,
      stunTimer: 0,
      triggeredTendrilIndex: -1,
      tendrilAlert01: 0.34,
    };
    placed.push({ x, z });
  };

  const tryPlaceNear = (
    cx: number,
    cz: number,
    allowedBiomes: readonly DesertBiome[],
    minSpacing: number
  ): boolean => {
    for (let r = 0; r <= 36; r += 4) {
      const steps = r === 0 ? 1 : 12;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2 + 0.25;
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        const matched = isSpotValid(tx, tz, allowedBiomes, minSpacing);
        if (matched) {
          spawnAt(tx, tz, matched);
          return true;
        }
      }
    }
    return false;
  };

  // 1. NW Terracotta Dune Desert (`dune_desert` -> 'terracotta', 14 total)
  let duneCount = 0;
  if (tryPlaceNear(-518, -445, ['dune_desert'], 44)) duneCount++;
  if (tryPlaceNear(-440, -492, ['dune_desert'], 44)) duneCount++;
  for (let attempt = 0; attempt < 1600 && duneCount < 14; attempt++) {
    const x = -1310 + rand() * 1000;
    const z = -1020 + rand() * 830;
    const matched = isSpotValid(x, z, ['dune_desert'], 68);
    if (matched) {
      spawnAt(x, z, matched);
      duneCount++;
    }
  }

  // 2. SE Pale-Sand Rocky Desert (`rocky_desert` -> 'pale_blush', 14 total)
  let rockyCount = 0;
  if (tryPlaceNear(498, 578, ['rocky_desert'], 44)) rockyCount++;
  if (tryPlaceNear(435, 656, ['rocky_desert'], 44)) rockyCount++;
  for (let attempt = 0; attempt < 1800 && rockyCount < 14; attempt++) {
    const x = 340 + rand() * 950;
    const z = -240 + rand() * 1200;
    const matched = isSpotValid(x, z, ['rocky_desert'], 68);
    if (matched) {
      spawnAt(x, z, matched);
      rockyCount++;
    }
  }

  cachedDuneWeaverDenSites = placed.slice();
  return weavers;
}

/** Returns true if `(x, z)` lies within `radius` meters of any deterministic desert Dune-Weaver den mouth. */
export function isNearDuneWeaverDen(x: number, z: number, radius: number): boolean {
  if (!cachedDuneWeaverDenSites) {
    let seq = 0;
    generateWorldDuneWeavers(getWorldOreNodes(), () => `dw_cache_${seq++}`);
  }
  const sites = cachedDuneWeaverDenSites;
  if (!sites) return false;
  const rSq = radius * radius;
  for (let i = 0; i < sites.length; i++) {
    const dx = x - sites[i].x;
    const dz = z - sites[i].z;
    if (dx * dx + dz * dz < rSq) return true;
  }
  return false;
}

/**
 * Generates deterministic wild Tether-Urchin (`BIO-11B`) aquatic spine-mine organisms strictly inside
 * still water bodies (`lake_forest`, `blue_crater`, `lagoon`, `toxic_marsh`) and the ocean (`coral_coast`).
 * Strictly excludes moving rivers (`rocky_river`, `red_river`), waterfall plunge pools (`cliff_pool`),
 * dry land, and the 76m starter safe zone.
 *
 * Every placed urchin enforces `waterDepth >= 2.05m` and sets `bodyCenterOffsetY = waterDepth - 0.72`
 * so the entire 1.05m main orb stays 100% submerged while its braided seabed tether adjusts dynamically
 * to the local floor depth and its ribbed Bio-Teal snorkel peeks consistently above the waterline.
 */
export const TETHER_URCHIN_MIN_WATER_DEPTH_M = 2.05;
export const TETHER_URCHIN_SUBMERGE_OFFSET_M = 0.72;

export function generateWorldTetherUrchins(
  oreNodes: Array<{ gx: number; gz: number }>,
  allocId: () => string
): Record<string, TetherUrchinEntity> {
  const urchins: Record<string, TetherUrchinEntity> = {};
  const placed: Array<{ x: number; z: number }> = [];
  const rand = createSeededRandom(11407);

  const isSpotValid = (
    x: number,
    z: number,
    allowedKinds: readonly TetherUrchinWaterKind[],
    minSpacing: number
  ): { surfaceY: number; depth: number; kind: TetherUrchinWaterKind } | null => {
    const distOrigin = Math.hypot(x, z);
    if (distOrigin < ENEMY_SPAWN_SAFE_RADIUS + 2) return null;
    const maxR = allowedKinds.includes('coral_coast')
      ? WORLD_PLAYABLE_RADIUS - 45
      : WORLD_BASIN_INTERIOR_RADIUS - 24;
    if (distOrigin > maxR) return null;

    const water = getWaterSurfaceAt(x, z);
    if (!water) return null;
    if (!allowedKinds.includes(water.kind as TetherUrchinWaterKind)) return null;
    if (water.depth < TETHER_URCHIN_MIN_WATER_DEPTH_M || water.depth > 6.2) return null;

    // Ensure full 1.8m footprint around the orb is also submerged so plates never clip shoreline banks
    for (const [ox, oz] of [
      [0.9, 0],
      [-0.9, 0],
      [0, 0.9],
      [0, -0.9],
    ]) {
      const nb = getWaterSurfaceAt(x + ox, z + oz);
      if (!nb || nb.kind !== water.kind || nb.depth < 1.75) return null;
    }

    if (getTerrainSlope(x, z) > 0.45) return null;
    if (isPointInUescConcrete(x, z, 14)) return null;
    for (let i = 0; i < oreNodes.length; i++) {
      if (Math.hypot(x - oreNodes[i].gx * TILE_SIZE, z - oreNodes[i].gz * TILE_SIZE) < 8.0) return null;
    }
    for (let i = 0; i < TOXIC_SPIRES.length; i++) {
      if (Math.hypot(x - TOXIC_SPIRES[i].x, z - TOXIC_SPIRES[i].z) < 10.0) return null;
    }
    for (let i = 0; i < MARATHON_OUTPOSTS.length; i++) {
      if (Math.hypot(x - MARATHON_OUTPOSTS[i].x, z - MARATHON_OUTPOSTS[i].z) < 18.0) return null;
    }

    // Keep clear of Jade Lake stone arch rib bases
    for (let i = 0; i < LAKE_ARCH_RIBS.length; i++) {
      const rib = LAKE_ARCH_RIBS[i];
      if (Math.hypot(x - rib.baseX, z - rib.baseZ) < 7.0) return null;
    }

    // Keep clear of roaring waterfall impact zones
    for (let i = 0; i < CLIFF_WATERFALLS.length; i++) {
      const wf = CLIFF_WATERFALLS[i];
      if (Math.hypot(x - wf.poolX, z - wf.poolZ) < Math.max(wf.poolRx, wf.poolRz) + 12.0) return null;
    }
    for (let i = 0; i < LAKE_FOREST_WATERFALLS.length; i++) {
      const lwf = LAKE_FOREST_WATERFALLS[i];
      if (Math.hypot(x - lwf.x, z - lwf.z) < 18.0) return null;
    }

    for (let i = 0; i < placed.length; i++) {
      if (Math.hypot(placed[i].x - x, placed[i].z - z) < minSpacing) return null;
    }

    return {
      surfaceY: water.surfaceY,
      depth: water.depth,
      kind: water.kind as TetherUrchinWaterKind,
    };
  };

  const spawnAt = (
    x: number,
    z: number,
    w: { surfaceY: number; depth: number; kind: TetherUrchinWaterKind }
  ) => {
    const id = allocId();
    const bedY = w.surfaceY - w.depth;
    const bodyCenterOffsetY = w.depth - TETHER_URCHIN_SUBMERGE_OFFSET_M;
    urchins[id] = {
      id,
      waterKind: w.kind,
      x,
      bedY,
      z,
      waterSurfaceY: w.surfaceY,
      waterDepth: w.depth,
      bodyCenterOffsetY,
      yaw: rand() * Math.PI * 2,
      hp: 110,
      maxHp: 110,
      mode: 'dormant',
      phaseProgress: 0,
      phaseTimeSec: 0,
      reemergeOnly: false,
      volleyCount: 0,
      hitFlash: 0,
      stunTimer: 0,
    };
    placed.push({ x, z });
  };

  const tryPlaceNear = (
    cx: number,
    cz: number,
    allowedKinds: readonly TetherUrchinWaterKind[],
    minSpacing: number,
    maxRadius = 32
  ): boolean => {
    for (let r = 0; r <= maxRadius; r += 3) {
      const steps = r === 0 ? 1 : 12;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2 + 0.18;
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        const matched = isSpotValid(tx, tz, allowedKinds, minSpacing);
        if (matched) {
          spawnAt(tx, tz, matched);
          return true;
        }
      }
    }
    return false;
  };

  // 1. Jade Lake Forest (`lake_forest`, 8 total) — 2 guaranteed scenic shoreline showcase spots + 6 spread along the 330m lake
  let lakeCount = 0;
  if (tryPlaceNear(LAKE_FOREST_CENTER_X - 16, LAKE_FOREST_CENTER_Z - 42, ['lake_forest'], 14, 24)) lakeCount++;
  if (tryPlaceNear(LAKE_FOREST_CENTER_X - 4, LAKE_FOREST_CENTER_Z - 28, ['lake_forest'], 14, 24)) lakeCount++;
  for (let attempt = 0; attempt < 900 && lakeCount < 8; attempt++) {
    const z = LAKE_FOREST_CENTER_Z - LAKE_FOREST_LAKE_HALF_LEN + 20 + rand() * (LAKE_FOREST_LAKE_HALF_LEN * 2 - 40);
    const axisX = getLakeForestAxisX(z);
    const halfW = getLakeForestHalfWidth(z);
    const x = axisX + (rand() * 2 - 1) * Math.max(8, halfW - 10);
    const matched = isSpotValid(x, z, ['lake_forest'], 30);
    if (matched) {
      spawnAt(x, z, matched);
      lakeCount++;
    }
  }

  // 2. Coral Coast Tropical Ocean (`coral_coast`, 14 total) — 2 guaranteed coastal bay spots + 12 spread across turquoise ocean
  let oceanCount = 0;
  if (tryPlaceNear(612, -338, ['coral_coast'], 20, 34)) oceanCount++;
  if (tryPlaceNear(632, -365, ['coral_coast'], 20, 34)) oceanCount++;
  for (let attempt = 0; attempt < 2200 && oceanCount < 14; attempt++) {
    const x = 380 + rand() * 880;
    const z = -1120 + rand() * 940;
    const matched = isSpotValid(x, z, ['coral_coast'], 58);
    if (matched) {
      spawnAt(x, z, matched);
      oceanCount++;
    }
  }

  // 3. Deep Sunken Blue Crater Lake (`blue_crater`, 8 total — showcases long 2.5–4.4m seabed kelp-vine tethers!)
  let craterCount = 0;
  if (tryPlaceNear(BLUE_CRATER_CENTER_X - 42, BLUE_CRATER_CENTER_Z + 10, ['blue_crater'], 20, 26)) craterCount++;
  if (tryPlaceNear(BLUE_CRATER_CENTER_X - 24, BLUE_CRATER_CENTER_Z - 22, ['blue_crater'], 20, 26)) craterCount++;
  for (let attempt = 0; attempt < 1100 && craterCount < 8; attempt++) {
    const ang = rand() * Math.PI * 2;
    const lakeR = getBlueCraterLakeRadius(ang);
    const r = 18 + rand() * Math.max(12, lakeR - 26);
    const x = BLUE_CRATER_CENTER_X + Math.cos(ang) * r;
    const z = BLUE_CRATER_CENTER_Z + Math.sin(ang) * r;
    const matched = isSpotValid(x, z, ['blue_crater'], 28);
    if (matched) {
      spawnAt(x, z, matched);
      craterCount++;
    }
  }

  // 4. Deep Carved Still Marsh Lagoons, Frontier Oases & Blighted Gas Marsh Pools (`lagoon` & `toxic_marsh`, 14 total)
  let lagoonCount = 0;
  let toxicMarshCount = 0;
  for (let i = 0; i < MARSH_POOLS.length; i++) {
    if (!DEEP_MARSH_POOL_FLAGS[i]) continue;
    const p = MARSH_POOLS[i];
    const isToxic = p.variant === 'toxic_marsh';
    if (isToxic && toxicMarshCount >= 8) continue;
    if (!isToxic && lagoonCount >= 6) continue;
    // Spread across pools rather than crowding adjacent toxic swamp basins
    const minPoolSpacing = isToxic ? 95 : 42;
    const ox = (rand() - 0.5) * Math.min(4.5, p.rx * 0.28);
    const oz = (rand() - 0.5) * Math.min(3.5, p.rz * 0.28);
    const kind: TetherUrchinWaterKind = isToxic ? 'toxic_marsh' : 'lagoon';
    const m1 = isSpotValid(p.x + ox, p.z + oz, [kind], minPoolSpacing);
    const m2 = m1 ? null : isSpotValid(p.x, p.z, [kind], minPoolSpacing);
    const chosen = m1 ?? m2;
    if (chosen) {
      spawnAt(m1 ? p.x + ox : p.x, m1 ? p.z + oz : p.z, chosen);
      if (isToxic) toxicMarshCount++;
      else lagoonCount++;
    }
  }

  return urchins;
}

let cachedTickNestSites: Array<{ x: number; z: number }> | null = null;

/**
 * Generates deterministic wild Crimson Tick Brood Nests (`BIO-14B`) across the Crimson Fungal Ravine
 * (`fungal_mycelium`), mounted both on the ground and gripping steep dark obsidian-basalt cliff walls:
 *  - Dense early-game gauntlet along the Spawn Entry Canyon (`zone: 'spawn_entry'`, 10 nests)
 *  - Hazardous border defense along the Eastern Edge facing Sunlit Dune Forest (`zone: 'dune_forest_edge'`, 10 nests)
 *  - Organic clusters across the interior ravine & Western Border Canyon (`zone: 'interior'`, ~16 nests)
 */
export function generateWorldTickNests(
  oreNodes: Array<{ gx: number; gz: number }>,
  allocId: () => string
): Record<string, TickNestEntity> {
  const nests: Record<string, TickNestEntity> = {};
  const placed: Array<{ x: number; z: number }> = [];
  const rand = createSeededRandom(14819);

  const sampleGradient = (x: number, z: number): { dhdx: number; dhdz: number; gradMag: number; y: number } => {
    const eps = 1.5;
    const y = getTerrainHeight(x, z);
    const dhdx = (getTerrainHeight(x + eps, z) - getTerrainHeight(x - eps, z)) / (2 * eps);
    const dhdz = (getTerrainHeight(x, z + eps) - getTerrainHeight(x, z - eps)) / (2 * eps);
    return { dhdx, dhdz, gradMag: Math.hypot(dhdx, dhdz), y };
  };

  const isSpotClearOfWorld = (x: number, z: number, minSpacing: number, allowBorderSdf: boolean): boolean => {
    const distOrigin = Math.hypot(x, z);
    if (distOrigin < ENEMY_SPAWN_SAFE_RADIUS + 40 || distOrigin > WORLD_BASIN_INTERIOR_RADIUS - 18) return false;
    if (allowBorderSdf) {
      if (getFungalMyceliumSdf(x, z) > 22) return false;
    } else {
      if (getBiomeAt(x, z) !== 'fungal_mycelium') return false;
    }
    if (isPointInUescConcrete(x, z, 20)) return false;
    if (isPointInMarsh(x, z, 2.0)) return false;
    if (getWaterSurfaceAt(x, z) !== null) return false;
    for (let i = 0; i < oreNodes.length; i++) {
      if (Math.hypot(x - oreNodes[i].gx * TILE_SIZE, z - oreNodes[i].gz * TILE_SIZE) < 7.5) return false;
    }
    for (let i = 0; i < MARATHON_OUTPOSTS.length; i++) {
      if (Math.hypot(x - MARATHON_OUTPOSTS[i].x, z - MARATHON_OUTPOSTS[i].z) < 18.0) return false;
    }
    for (let i = 0; i < TOXIC_SPIRES.length; i++) {
      if (Math.hypot(x - TOXIC_SPIRES[i].x, z - TOXIC_SPIRES[i].z) < 10.0) return false;
    }
    for (let i = 0; i < placed.length; i++) {
      if (Math.hypot(placed[i].x - x, placed[i].z - z) < minSpacing) return false;
    }
    return true;
  };

  const spawnNest = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    mountMode: TickNestWorldMount,
    zone: TickNestZone,
    landX: number,
    landZ: number
  ): void => {
    const id = allocId();
    const landY = getTerrainHeight(landX, landZ);
    nests[id] = {
      id,
      zone,
      mountMode,
      x,
      y,
      z,
      yaw,
      landX,
      landY,
      landZ,
      hp: 140,
      maxHp: 140,
      mode: 'dormant',
      activeRuptureIndex: Math.floor(rand() * 2),
      phaseTimeSec: rand() * 3.6,
      phaseProgress: 0,
      spawnCount: 0,
      hitFlash: 0,
      stunTimer: 0,
    };
    placed.push({ x, z });
  };

  const tryPlaceGroundNear = (
    cx: number,
    cz: number,
    zone: TickNestZone,
    minSpacing: number,
    faceX?: number,
    faceZ?: number,
    maxRadius = 24,
    allowBorderSdf = true
  ): boolean => {
    for (let r = 0; r <= maxRadius; r += 3) {
      const steps = r === 0 ? 1 : 12;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2 + 0.2;
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        if (!isSpotClearOfWorld(tx, tz, minSpacing, allowBorderSdf)) continue;
        const g = sampleGradient(tx, tz);
        if (g.gradMag > 0.44 || g.y > 40) continue;
        const yaw =
          faceX !== undefined && faceZ !== undefined
            ? Math.atan2(faceX - tx, faceZ - tz)
            : rand() * Math.PI * 2;
        const landX = tx + Math.sin(yaw) * 1.9;
        const landZ = tz + Math.cos(yaw) * 1.9;
        spawnNest(tx, g.y - 0.04, tz, yaw, 'ground', zone, landX, landZ);
        return true;
      }
    }
    return false;
  };

  const tryPlaceWallNear = (
    cx: number,
    cz: number,
    zone: TickNestZone,
    minSpacing: number,
    maxRadius = 26,
    allowBorderSdf = true
  ): boolean => {
    for (let r = 2; r <= maxRadius; r += 3) {
      const steps = 16;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2 + 0.13;
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        if (!isSpotClearOfWorld(tx, tz, minSpacing, allowBorderSdf)) continue;
        const g = sampleGradient(tx, tz);
        // Steep rocky volcanic cliff face (~30 deg to 68 deg)
        if (g.gradMag < 0.56 || g.gradMag > 2.45 || g.y > 42) continue;
        const outX = -g.dhdx / g.gradMag;
        const outZ = -g.dhdz / g.gradMag;
        // Verify open walkable ground ~4m downhill in front of the cliff wall so popped ticks land cleanly
        const floorX = tx + outX * 4.0;
        const floorZ = tz + outZ * 4.0;
        const floorY = getTerrainHeight(floorX, floorZ);
        const dropH = g.y - floorY;
        if (dropH < 1.35 || dropH > 4.4) continue;
        if (getTerrainSlope(floorX, floorZ) > 0.54) continue;
        const yaw = Math.atan2(outX, outZ);
        const wx = tx + outX * 0.16;
        const wz = tz + outZ * 0.16;
        const landX = tx + outX * 2.85;
        const landZ = tz + outZ * 2.85;
        spawnNest(wx, g.y, wz, yaw, 'wall', zone, landX, landZ);
        return true;
      }
    }
    return false;
  };

  // --- Zone 1: Spawn Entry Canyon & Southern Entrance (10 nests — dense early-game gauntlet!) ---
  // Southern mouth right ahead of ?spawn=fungal_canyon_entry (-96, -268)
  tryPlaceGroundNear(-106, -296, 'spawn_entry', 18, -96, -268, 16, true);
  if (!tryPlaceWallNear(-122, -314, 'spawn_entry', 18, 22, true)) {
    tryPlaceGroundNear(-122, -314, 'spawn_entry', 18, -106, -290, 20, true);
  }
  // Dramatic S-bend choke walls & canyon floor edges flanking the Infected Spire Wall (cleanly >= 10m clear of spire trunks)
  tryPlaceGroundNear(-126, -334, 'spawn_entry', 20, -118, -320, 18, true);
  if (!tryPlaceWallNear(-146, -428, 'spawn_entry', 20, 24, true)) {
    tryPlaceGroundNear(-146, -428, 'spawn_entry', 20, -152, -405, 20, true);
  }
  tryPlaceGroundNear(-152, -456, 'spawn_entry', 20, -142, -462, 18, true);
  if (!tryPlaceWallNear(-132, -448, 'spawn_entry', 20, 24, true)) {
    tryPlaceGroundNear(-132, -448, 'spawn_entry', 20, -148, -420, 20, true);
  }
  tryPlaceGroundNear(-150, -482, 'spawn_entry', 20, -142, -462, 18, true);
  // Northern throat opening into the Crimson Fungal Ravine + Western Link Gorge
  tryPlaceGroundNear(-166, -518, 'spawn_entry', 22, -154, -490, 22, true);
  tryPlaceGroundNear(-194, -546, 'spawn_entry', 22, -168, -530, 24, true);
  if (!tryPlaceWallNear(-204, -454, 'spawn_entry', 20, 24, true)) {
    tryPlaceGroundNear(-204, -454, 'spawn_entry', 20, -172, -452, 22, true);
  }

  // --- Zone 2: Single Scary Valley Entrance from Dune Forest (`zWash4`) & Expanded NE Frontier (~9 nests!) ---
  // 5 ambush nests lining the winding Scary Valley Entrance walls & shadowed floor edges (flanking the Infected Spire Wall)
  tryPlaceGroundNear(-24, -886, 'dune_forest_edge', 18, 2, -864, 18, true);
  if (!tryPlaceWallNear(-56, -908, 'dune_forest_edge', 18, 22, true)) {
    tryPlaceGroundNear(-56, -908, 'dune_forest_edge', 18, -32, -892, 18, true);
  }
  tryPlaceGroundNear(-52, -906, 'dune_forest_edge', 18, -32, -892, 18, true);
  if (!tryPlaceWallNear(-134, -912, 'dune_forest_edge', 18, 22, true)) {
    tryPlaceGroundNear(-134, -912, 'dune_forest_edge', 18, -114, -909, 18, true);
  }
  tryPlaceGroundNear(-156, -920, 'dune_forest_edge', 20, -124, -908, 20, true);
  // 4 nests guarding the newly expanded NE & North fungal ring around UESC Sector 07
  tryPlaceGroundNear(36, -1052, 'dune_forest_edge', 26, 22, -1020, 24, true);
  tryPlaceGroundNear(148, -1112, 'dune_forest_edge', 26, 128, -1090, 24, true);
  tryPlaceGroundNear(174, -1238, 'dune_forest_edge', 26, 150, -1215, 24, true);
  tryPlaceGroundNear(12, -1336, 'dune_forest_edge', 26, 24, -1300, 24, true);

  // --- Zone 3: Interior Crimson Fungal Ravine & Western Border Canyon (~18 nests) ---
  // 2 scenic ravine trail showcase nests ahead of ?spawn=fungal_ravine (-238, -700)
  tryPlaceGroundNear(-252, -736, 'interior', 24, -238, -700, 22, false);
  if (!tryPlaceWallNear(-224, -758, 'interior', 24, 26, false)) {
    tryPlaceGroundNear(-224, -758, 'interior', 24, -242, -720, 24, false);
  }
  // 3 nests guarding Western Border Canyon & inner ravine exits
  if (!tryPlaceWallNear(-355, -765, 'interior', 34, 28, false)) {
    tryPlaceGroundNear(-355, -765, 'interior', 34, undefined, undefined, 26, false);
  }
  tryPlaceGroundNear(-296, -545, 'interior', 34, undefined, undefined, 26, false);
  if (!tryPlaceWallNear(-575, -1010, 'interior', 34, 28, false)) {
    tryPlaceGroundNear(-575, -1010, 'interior', 34, undefined, undefined, 26, false);
  }
  // ~13 organic interior nests scattered across the full expanded Crimson Fungal Ravine (including around UESC!)
  let interiorScatter = 0;
  for (let attempt = 0; attempt < 1100 && interiorScatter < 13; attempt++) {
    const x = -855 + rand() * 1070;
    const z = -1410 + rand() * 940;
    if (getBiomeAt(x, z) !== 'fungal_mycelium') continue;
    const wantWall = rand() < 0.32;
    const placedOk = wantWall
      ? tryPlaceWallNear(x, z, 'interior', 58, 18, false) || tryPlaceGroundNear(x, z, 'interior', 58, undefined, undefined, 16, false)
      : tryPlaceGroundNear(x, z, 'interior', 58, undefined, undefined, 16, false);
    if (placedOk) interiorScatter++;
  }

  cachedTickNestSites = placed.slice();
  return nests;
}

/** Returns true if `(x, z)` lies within `radius` meters of any deterministic Crimson Tick Brood Nest. */
export function isNearTickNest(x: number, z: number, radius: number): boolean {
  if (!cachedTickNestSites) {
    let seq = 0;
    generateWorldTickNests(getWorldOreNodes(), () => `tn_cache_${seq++}`);
  }
  const sites = cachedTickNestSites;
  if (!sites) return false;
  const rSq = radius * radius;
  for (let i = 0; i < sites.length; i++) {
    const dx = x - sites[i].x;
    const dz = z - sites[i].z;
    if (dx * dx + dz * dz < rSq) return true;
  }
  return false;
}

export interface ChunkContent {
  cx: number;
  cz: number;
  grass: Array<{ x: number; y: number; z: number; sx: number; sy: number; rotY: number; leanX: number; leanZ: number }>;
  ferns: Array<{ x: number; y: number; z: number; scale: number; rotY: number; tint: number }>;
  boulders: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rotY: number; mossy: boolean }>;
  canopyTrees: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    crownScale: number;
    rotY: number;
    style: 'umbrella' | 'pine' | 'crimson' | 'dead_snag' | 'fungal_snag';
    tint: number;
  }>;
  bambooClusters: Array<{
    x: number;
    y: number;
    z: number;
    scaleX: number;
    scaleY: number;
    rotY: number;
    tint: number;
  }>;
  coralClusters: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    tint: number;
  }>;
  blueShrooms: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    capScale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
  }>;
  violetPlants: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    tint: number;
  }>;
  giantFerns: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    tint: number;
  }>;
  bluePalms: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    crownScale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
  }>;
  cliffBlossoms: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    kind: 'peach_lantern' | 'coral_agave';
  }>;
  driedCorals: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    kind: 'bleached_fan' | 'dried_tube' | 'cup_coral';
  }>;
  craterUmbrellas: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    scale: number;
    rotY: number;
  }>;
  redBushes: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    tint: number;
  }>;
  /** Banded-stem violet-gold alien trumpet palms in the NW Dune Desert (Reference Image!) */
  desertTrumpets: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    scale: number;
    rotY: number;
  }>;
  /** Perforated pale bone-white hollow alien desert pods nestled in sparse scrub patches (Reference Image!) */
  desertPods: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
  }>;
  /** Striped magenta-pink & pale-cyan fleshy columnar alien cactus totem stalks in SE Rocky Desert (Reference Image far-left!) */
  rockyTotems: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    scale: number;
    rotY: number;
  }>;
  /** Lush crimson-magenta & coral-pink alien spiky rosette shrubs blanketing SE Rocky Desert riverbanks (Reference Image!) */
  rockyRosettes: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    tint: number;
  }>;
  /** Glowing crimson fungal grass tufts carpeting the NNW Crimson Fungal Ravine */
  fungalGrass: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    tint: number;
  }>;
  /** Tiny chalk-white / pale-pink micro-spore fruiting buds speckling the red fungal grass carpet */
  fungalWhiteBuds: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
  }>;
  /** Towering multi-stalk white-to-crimson alien fungal spire tree clusters with lacy white mycelium root webs */
  fungalTrees: Array<{
    x: number;
    y: number;
    z: number;
    height: number;
    scaleXZ: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    variant: 0 | 1;
  }>;
  /** Dark obsidian-charcoal tangled leafless briar / thorn-scrub mounds contrasting against glowing crimson grass */
  fungalBrambles: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
  }>;
  /** BIO-15 Crimson Mycelium Fan-Ferns (wide eye-level sightline-breaking pleated fungal ferns!) */
  fungalFanFerns: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
  }>;
  /** BIO-16 Scarlet Shelf-Canopy Fungi (towering multi-tier horizontal sightline-breaking bracket trees!) */
  fungalShelfCanopies: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
  }>;
  /** BIO-17 Veiled Lantern Bell-Caps (bioluminescent arched crimson bell clusters with chalk-white lace veils!) */
  fungalBellCaps: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
  }>;
  /** BIO-18 4-Species Understory Micro-Flora (0 = coral antler, 1 = chalice cups, 2 = toadstool colony, 3 = star puffballs) */
  fungalMicroFlora: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    kind: 0 | 1 | 2 | 3;
  }>;
  marshPools: MarshPoolDef[];
  toxicSpires: ToxicSpireDef[];
  outposts: OutpostDef[];
  structures: WorldStructureDef[];
  landmarks: NaturalLandmarkDef[];
  uescStructures: UescStructureDef[];
  uescContainers: UescContainerDef[];
  uescPerimeterWalls: UescPerimeterWallDef[];
  uescCargoLiftPoles: UescCargoLiftPoleDef[];
  uescSmokeFlares: UescSmokeFlareDef[];
}

/**
 * Generates deterministic decorative & dense forest content (grass, ferns, mossy boulders,
 * GPU-instanced canopy/understory trees, dense crimson bamboo thickets, alien violet coral clusters,
 * marsh pools, outposts, man-made structures, and natural spire/mega-tree landmarks) strictly scoped
 * to a single 32m x 32m chunk.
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
  const canopyTrees: ChunkContent['canopyTrees'] = [];
  const bambooClusters: ChunkContent['bambooClusters'] = [];
  const coralClusters: ChunkContent['coralClusters'] = [];
  const blueShrooms: ChunkContent['blueShrooms'] = [];
  const violetPlants: ChunkContent['violetPlants'] = [];
  const giantFerns: ChunkContent['giantFerns'] = [];
  const bluePalms: ChunkContent['bluePalms'] = [];
  const cliffBlossoms: ChunkContent['cliffBlossoms'] = [];
  const driedCorals: ChunkContent['driedCorals'] = [];
  const craterUmbrellas: ChunkContent['craterUmbrellas'] = [];
  const redBushes: ChunkContent['redBushes'] = [];
  const desertTrumpets: ChunkContent['desertTrumpets'] = [];
  const desertPods: ChunkContent['desertPods'] = [];
  const rockyTotems: ChunkContent['rockyTotems'] = [];
  const rockyRosettes: ChunkContent['rockyRosettes'] = [];
  const fungalGrass: ChunkContent['fungalGrass'] = [];
  const fungalWhiteBuds: ChunkContent['fungalWhiteBuds'] = [];
  const fungalTrees: ChunkContent['fungalTrees'] = [];
  const fungalBrambles: ChunkContent['fungalBrambles'] = [];
  const fungalFanFerns: ChunkContent['fungalFanFerns'] = [];
  const fungalShelfCanopies: ChunkContent['fungalShelfCanopies'] = [];
  const fungalBellCaps: ChunkContent['fungalBellCaps'] = [];
  const fungalMicroFlora: ChunkContent['fungalMicroFlora'] = [];

  // Assign marsh pools, toxic spires, outposts, man-made structures, natural landmarks & UESC base assets inside this chunk
  const marshPools = MARSH_POOLS.filter((p) => p.x >= minX && p.x < maxX && p.z >= minZ && p.z < maxZ);
  const toxicSpires = TOXIC_SPIRES.filter((sp) => sp.x >= minX && sp.x < maxX && sp.z >= minZ && sp.z < maxZ);
  const outposts = MARATHON_OUTPOSTS.filter((op) => op.x >= minX && op.x < maxX && op.z >= minZ && op.z < maxZ);
  const structures = WORLD_STRUCTURES.filter((st) => st.x >= minX && st.x < maxX && st.z >= minZ && st.z < maxZ);
  const landmarks = WORLD_LANDMARKS.filter((lm) => lm.x >= minX && lm.x < maxX && lm.z >= minZ && lm.z < maxZ);
  // Hero Tall UESC Spire & Eastern DRN STN Complex are rendered as extended-horizon landmarks in WorldChunkStreamer!
  const uescStructures = UESC_STRUCTURES.filter(
    (us) =>
      us.kind !== 'uesc_tall_spire' &&
      us.kind !== 'uesc_command_block' &&
      us.x >= minX &&
      us.x < maxX &&
      us.z >= minZ &&
      us.z < maxZ
  );
  const uescContainers = UESC_CONTAINERS.filter((uc) => uc.x >= minX && uc.x < maxX && uc.z >= minZ && uc.z < maxZ);
  const uescPerimeterWalls = UESC_PERIMETER_WALLS.filter(
    (uw) => uw.x >= minX && uw.x < maxX && uw.z >= minZ && uw.z < maxZ
  );
  const uescCargoLiftPoles = UESC_CARGO_LIFT_POLES.filter(
    (cp) => cp.x >= minX && cp.x < maxX && cp.z >= minZ && cp.z < maxZ
  );
  const uescSmokeFlares = UESC_SMOKE_FLARES.filter(
    (uf) => uf.x >= minX && uf.x < maxX && uf.z >= minZ && uf.z < maxZ
  );

  const centerX = minX + CHUNK_SIZE * 0.5;
  const centerZ = minZ + CHUNK_SIZE * 0.5;
  const centerDist = Math.hypot(centerX, centerZ);
  if (centerDist > WORLD_CHUNK_PROP_MAX_RADIUS) {
    return {
      cx,
      cz,
      grass,
      ferns,
      boulders,
      canopyTrees,
      bambooClusters,
      coralClusters,
      blueShrooms,
      violetPlants,
      giantFerns,
      bluePalms,
      cliffBlossoms,
      driedCorals,
      craterUmbrellas,
      redBushes,
      desertTrumpets,
      desertPods,
      rockyTotems,
      rockyRosettes,
      fungalGrass,
      fungalWhiteBuds,
      fungalTrees,
      fungalBrambles,
      fungalFanFerns,
      fungalShelfCanopies,
      fungalBellCaps,
      fungalMicroFlora,
      marshPools,
      toxicSpires,
      outposts,
      structures,
      landmarks,
      uescStructures,
      uescContainers,
      uescPerimeterWalls,
      uescCargoLiftPoles,
      uescSmokeFlares,
    };
  }

  const chunkBiome = getBiomeAt(centerX, centerZ);

  // --- 1. GPU-Instanced Dense Forest Canopy & Understory Trees (breaks long sightlines!) ---
  if (
    centerDist < WORLD_BASIN_INTERIOR_RADIUS + 18 &&
    chunkBiome !== 'uesc_base' &&
    chunkBiome !== 'blue_crater' &&
    chunkBiome !== 'dune_desert' &&
    chunkBiome !== 'rocky_desert'
  ) {
    const targetTrees =
      chunkBiome === 'titan_forest'
        ? 11
        : chunkBiome === 'red_forest'
          ? 18
          : chunkBiome === 'spire_cliffs'
            ? 12
            : chunkBiome === 'starter_meadow'
              ? 18
              : chunkBiome === 'cryo_timber'
                ? 9
                : chunkBiome === 'basalt_ridge'
                  ? 14
                  : chunkBiome === 'toxic_marsh'
                    ? 13
                    : chunkBiome === 'dune_forest'
                      ? 18
                      : chunkBiome === 'fungal_mycelium'
                        ? 5
                        : chunkBiome === 'amber_canyon'
                          ? 12
                          : 10; // marsh_lagoon

    for (let i = 0; i < targetTrees; i++) {
      const tx = minX + rand() * CHUNK_SIZE;
      const tz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(tx, tz) > WORLD_BASIN_INTERIOR_RADIUS + 14) continue;
      if (isGameplayClearZone(tx, tz, oreNodes, 1.35) || isPointInMarsh(tx, tz, -0.35)) continue;
      const slope = getTerrainSlope(tx, tz);
      if (slope > 0.52) continue;

      const ty = getTerrainHeight(tx, tz);
      const b = getBiomeAt(tx, tz);

      // Height-reactive valley vs. elevated spire density in canyon & basalt biomes
      if (b === 'amber_canyon' && ty > 5.0 && rand() > 0.28) continue;
      if (b === 'basalt_ridge' && ty > 6.5 && rand() > 0.34) continue;

      let style: 'umbrella' | 'pine' | 'crimson' | 'dead_snag' | 'fungal_snag' = 'umbrella';
      let tint = 0;
      let height = 9.0 + rand() * 8.5;
      let crownScale = 1.0 + rand() * 0.65;

      if (b === 'titan_forest') {
        // Satisfactory-inspired Ancient Titan Forest: tall slender flat-topped emerald umbrella trees
        // mixed with soft pastel sakura-pink, coral-rose & lavender blossom understory trees (Images 1 & 4!)
        style = 'umbrella';
        const roll = rand();
        if (roll < 0.34) {
          tint = 0; // Deep emerald jungle canopy
          height = 11.0 + rand() * 8.5;
          crownScale = 1.1 + rand() * 0.55;
        } else if (roll < 0.64) {
          tint = 1; // Lush mid-green flat umbrella canopy
          height = 9.5 + rand() * 8.0;
          crownScale = 1.05 + rand() * 0.55;
        } else if (roll < 0.78) {
          tint = 2; // Sunlit sage-lime cliff-top canopy
          height = 8.5 + rand() * 7.0;
          crownScale = 1.0 + rand() * 0.5;
        } else if (roll < 0.91) {
          tint = 3; // Pastel sakura-pink flowering mid-tree (Image 1!)
          height = 5.5 + rand() * 5.2;
          crownScale = 0.85 + rand() * 0.45;
        } else if (roll < 0.96) {
          tint = 7; // Soft rose-coral flowering tree
          height = 5.0 + rand() * 4.5;
          crownScale = 0.82 + rand() * 0.42;
        } else {
          tint = 4; // Lavender-violet flowering understory
          height = 5.2 + rand() * 4.2;
          crownScale = 0.8 + rand() * 0.4;
        }
      } else if (b === 'spire_cliffs') {
        // Western Highland Cliffs: lush emerald/lime highland plateau trees + crimson Red Forest canopy infusion
        // across the southern & expanded SW Maze Cliffs transition zone!
        if (slope > 0.38) continue;
        const redInfusion = smoothstep(35, 195, tz);
        const spawnCrimson =
          (tz > 25 && ty > 44 && rand() < 0.25 + redInfusion * 0.58) ||
          (redInfusion > 0.25 && rand() < redInfusion * 0.55);
        if (spawnCrimson) {
          style = 'crimson';
          const rRoll = rand();
          tint = rRoll < 0.42 ? 5 : rRoll < 0.78 ? 7 : 6; // Scarlet, pastel sakura-pink & sunset-coral Red Forest crowns!
          height = 11.0 + rand() * 8.5;
          crownScale = 1.02 + rand() * 0.55;
        } else {
          style = 'umbrella';
          tint = rand() < 0.52 ? 1 : rand() < 0.88 ? 2 : 0; // Vivid emerald & sunlit lime highland crowns
          height = ty > 40 ? 6.5 + rand() * 5.2 : 6.0 + rand() * 4.8;
          crownScale = 0.92 + rand() * 0.52;
        }
      } else if (b === 'starter_meadow') {
        // Dense Titan Forest: layered emerald & lime umbrella canopies + occasional pink/violet blossom understory!
        style = rand() < 0.16 ? 'pine' : 'umbrella';
        const roll = rand();
        if (roll < 0.38) {
          tint = 0; // Deep emerald
        } else if (roll < 0.7) {
          tint = 1; // Lush mid-green
        } else if (roll < 0.86) {
          tint = 2; // Sunlit moss lime
        } else if (roll < 0.95) {
          tint = 3; // Pastel rose blossom understory (Image 1!)
          height = 5.5 + rand() * 4.5;
          crownScale = 0.8 + rand() * 0.45;
        } else {
          tint = 4; // Soft lavender blossom understory
          height = 5.2 + rand() * 4.0;
          crownScale = 0.78 + rand() * 0.4;
        }
      } else if (b === 'cryo_timber') {
        // SW Red Bamboo Fields (Image 3!): airy tall scarlet & coral-pink canopy trees flanking open crimson bamboo plains!
        style = 'crimson';
        const roll = rand();
        tint = roll < 0.45 ? 5 : roll < 0.8 ? 6 : 7;
        height = 11.5 + rand() * 8.5;
        crownScale = 1.05 + rand() * 0.52;
      } else if (b === 'red_forest') {
        // Elevated Crimson Red Forest Highland (~50–66m plateaus + ~28–38m interior valleys):
        // Towering scarlet & pastel-pink alien canopies crowning the high cliff rim against the sky (Images 2 & 3!)
        style = 'crimson';
        const roll = rand();
        tint = roll < 0.36 ? 5 : roll < 0.66 ? 6 : 7; // Rich mix of crimson, deep scarlet & bright pink skyline crowns!
        height = ty > 44 ? 14.5 + rand() * 10.5 : 13.0 + rand() * 9.5;
        crownScale = 1.2 + rand() * 0.68;
      } else if (b === 'lake_forest') {
        // Far-SSW Jade Lake Forest (Reference Image!):
        // West shore (bordering Pink/Red Forest): pastel sakura-pink blossom trees + bright green shoreline shrubs!
        // East shore (bordering Titan Forest): tall slender sunlit olive-lime pines & emerald canopies!
        const axisX = getLakeForestAxisX(tz);
        if (tx < axisX) {
          style = 'umbrella';
          const roll = rand();
          if (roll < 0.56) {
            tint = roll < 0.38 ? 3 : 7; // Pastel sakura-pink & soft rose blossom trees!
            height = 7.5 + rand() * 6.5;
            crownScale = 0.85 + rand() * 0.45;
          } else {
            tint = rand() < 0.55 ? 1 : 2; // Lush bright green shore shrubs & trees
            height = 5.5 + rand() * 5.2;
            crownScale = 0.88 + rand() * 0.48;
          }
        } else {
          style = rand() < 0.62 ? 'pine' : 'umbrella';
          tint = rand() < 0.65 ? 2 : 1; // Sunlit olive-lime & emerald pines crowning East shore & cliffs!
          height = 10.5 + rand() * 8.5;
          crownScale = 0.92 + rand() * 0.48;
        }
      } else if (b === 'coral_coast' || getCoastSpireRimMask(tx, tz) > 0.35) {
        // Northeast Spire Coral Coast & Spire Coast Rock-Spire Surround: lush bright tropical emerald canopy trees
        // crowning higher island centers & elevated mossy coastal spire terraces!
        if (b === 'coral_coast' && ty < CORAL_COAST_WATER_Y + 1.55) continue;
        style = 'umbrella';
        tint = rand() < 0.55 ? 1 : rand() < 0.88 ? 2 : 0; // Vibrant tropical emerald & sunlit lime canopies
        height = ty > 7 ? 7.2 + rand() * 5.8 : 6.0 + rand() * 5.0;
        crownScale = 1.05 + rand() * 0.55;
      } else if (b === 'dune_forest') {
        // Inland-NE Sunlit Dune Forest (Reference Image!):
        // Completely open coastal sand dunes (inlandT < 0.24), sparse wind-swept trees in transition (0.24..0.45),
        // thickening progressively inland into lush emerald woodland & glowing apricot-orange canopies!
        const inlandT = getDuneInlandFactor(tx, tz);
        const wash = getDuneSandWashMask(tx, tz);
        if (inlandT < 0.24) continue; // Keep coastal sand dunes sweeping & open!
        if (wash > 0.34) continue; // Keep braided pale-cream sandy dry wash channels cleanly open!
        const treeChance = smoothstep(0.24, 0.72, inlandT);
        if (rand() > treeChance) continue;
        style = 'umbrella';
        const roll = rand();
        if (roll < 0.36) {
          tint = roll < 0.24 ? 11 : 12; // Iconic glowing apricot-orange & burnt-peach flat-topped canopies!
          height = 6.5 + rand() * 5.2;
          crownScale = 1.08 + rand() * 0.55;
        } else {
          tint = roll < 0.72 ? 2 : 1; // Sunlit sage-lime & fresh emerald woodland trees
          height = 8.0 + rand() * 6.8;
          crownScale = 0.98 + rand() * 0.52;
        }
      } else if (b === 'fungal_mycelium') {
        // Stark jet-black gnarled skeletal dead trees silhouetted against the misty violet-slate fungal ravine sky
        if (getFungalWetTrailMask(tx, tz) > 0.62 || getFungalCanyonFloorMask(tx, tz) > 0.52) continue;
        style = 'fungal_snag';
        tint = 13; // Crimson fungal lichen collar at base of charcoal-black dead snag
        height = 6.5 + rand() * 6.5;
        crownScale = 0.9 + rand() * 0.45;
      } else if (b === 'basalt_ridge') {
        // NW Obsidian Spire Valleys: dense dark alpine pines & spruce filling sunken valleys
        style = 'pine';
        tint = rand() < 0.6 ? 8 : 9;
        height = 10.5 + rand() * 10.0;
        crownScale = 0.95 + rand() * 0.55;
      } else if (b === 'amber_canyon') {
        // SE Spire Valleys: lush green/blossom valley oasis groves, windswept umbrella crowns on shelves
        style = 'umbrella';
        const roll = rand();
        tint = ty < 4.5 ? (roll < 0.45 ? 1 : roll < 0.8 ? 2 : 3) : 2;
        height = ty < 4.5 ? 8.5 + rand() * 7.5 : 6.2 + rand() * 4.5;
        crownScale = 0.9 + rand() * 0.55;
      } else if (b === 'toxic_marsh') {
        // Blighted Gas Marsh: mix of gnarled bare dead swamp snags & spreading olive-green flat marsh canopies!
        if (rand() < 0.42) {
          style = 'dead_snag';
          tint = 10; // Pale lichen/moss on gnarled dead swamp snags
          height = 5.4 + rand() * 5.2;
          crownScale = 0.85 + rand() * 0.5;
        } else {
          style = 'umbrella';
          tint = rand() < 0.58 ? 0 : 1; // Deep swamp emerald & olive canopies
          height = 6.5 + rand() * 5.8;
          crownScale = 1.05 + rand() * 0.55;
        }
      } else {
        // NE Spire Coast Lagoons: coastal umbrella canopies & dark cypress
        style = rand() < 0.35 ? 'pine' : 'umbrella';
        tint = rand() < 0.5 ? 9 : rand() < 0.85 ? 1 : 4;
        height = 8.0 + rand() * 7.5;
        crownScale = 0.95 + rand() * 0.55;
      }

      canopyTrees.push({
        x: tx,
        y: ty,
        z: tz,
        height,
        crownScale,
        rotY: rand() * Math.PI * 2,
        style,
        tint,
      });
    }
  }

  // --- 2. Dense Vertical Bamboo Stalk Thickets (extra-lush in Red Bamboo Fields, accent groves in Red Forest & SW Crimson Maze Cliffs!) ---
  if (
    centerDist < WORLD_BASIN_INTERIOR_RADIUS + 18 &&
    (chunkBiome === 'cryo_timber' ||
      chunkBiome === 'red_forest' ||
      (chunkBiome === 'spire_cliffs' && centerZ > 85) ||
      chunkBiome === 'starter_meadow' ||
      chunkBiome === 'marsh_lagoon')
  ) {
    const bambooCount =
      chunkBiome === 'cryo_timber'
        ? 30
        : chunkBiome === 'red_forest'
          ? 8
          : chunkBiome === 'spire_cliffs'
            ? 6
            : chunkBiome === 'marsh_lagoon'
              ? 5
              : 4;
    for (let i = 0; i < bambooCount; i++) {
      const bx = minX + rand() * CHUNK_SIZE;
      const bz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(bx, bz) > WORLD_BASIN_INTERIOR_RADIUS + 16) continue;
      if (isGameplayClearZone(bx, bz, oreNodes, 1.1) || isPointInMarsh(bx, bz, -0.15)) continue;
      if (getTerrainSlope(bx, bz) > 0.48) continue;
      const by = getTerrainHeight(bx, bz);
      if (by > (chunkBiome === 'red_forest' || chunkBiome === 'spire_cliffs' ? 76 : 13)) continue;
      const b = getBiomeAt(bx, bz);
      const isSwRedCliff = b === 'spire_cliffs' && bz > 85;
      if (b !== 'cryo_timber' && b !== 'red_forest' && !isSwRedCliff && b !== 'marsh_lagoon' && rand() > 0.35) continue;

      bambooClusters.push({
        x: bx,
        y: by,
        z: bz,
        scaleX: 0.78 + rand() * 0.68,
        scaleY:
          b === 'cryo_timber'
            ? 1.05 + rand() * 0.95
            : b === 'red_forest' || isSwRedCliff
              ? 0.8 + rand() * 0.65
              : 0.65 + rand() * 0.5,
        rotY: rand() * Math.PI * 2,
        tint: b === 'cryo_timber' || b === 'red_forest' || isSwRedCliff ? (rand() < 0.65 ? 0 : 1) : 2,
      });
    }
  }

  // --- 3. (Alien violet/magenta coral clusters removed from NE Spire Coast / Coral Coast per user request) ---

  // --- 3b. Ancient Titan Forest Exotic Mega-Flora: Bioluminescent Blue Giant Mushrooms & Giant Deep-Violet Broad-Leafed Plants (Images 2 & 3!) ---
  if (centerDist < WORLD_BASIN_INTERIOR_RADIUS + 12 && chunkBiome === 'titan_forest') {
    // Tall slender bioluminescent periwinkle-blue giant umbrella mushrooms (clustered on the mossy valley floor!)
    const shroomClusters = 3;
    for (let c = 0; c < shroomClusters; c++) {
      const cx0 = minX + rand() * CHUNK_SIZE;
      const cz0 = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(cx0, cz0, oreNodes, 1.0) || getTerrainSlope(cx0, cz0) > 0.55) continue;
      if (getTerrainHeight(cx0, cz0) > 12.5) continue; // Keep upper grassy cliff tabletops clean like Image 4!
      const inCluster = 3 + Math.floor(rand() * 4);
      for (let k = 0; k < inCluster; k++) {
        const sx = cx0 + (rand() - 0.5) * 4.2;
        const sz = cz0 + (rand() - 0.5) * 4.2;
        if (getTerrainSlope(sx, sz) > 0.58) continue;
        const sy = getTerrainHeight(sx, sz);
        blueShrooms.push({
          x: sx,
          y: sy,
          z: sz,
          height: 1.8 + rand() * 3.8,
          capScale: 0.68 + rand() * 0.78,
          rotY: rand() * Math.PI * 2,
          leanX: (rand() - 0.5) * 0.24,
          leanZ: (rand() - 0.5) * 0.24,
        });
      }
    }

    // Giant Deep-Violet / Indigo Broad-Leafed Alien Megaplants (lush valley understory accents, clear of upper cliff rim!)
    for (let i = 0; i < 5; i++) {
      const vx = minX + rand() * CHUNK_SIZE;
      const vz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(vx, vz, oreNodes, 1.4) || getTerrainSlope(vx, vz) > 0.52) continue;
      const vy = getTerrainHeight(vx, vz);
      if (vy > 11.5) continue;
      violetPlants.push({
        x: vx,
        y: vy,
        z: vz,
        scale: 0.65 + rand() * 0.55,
        rotY: rand() * Math.PI * 2,
        tint: rand() < 0.55 ? 0 : rand() < 0.85 ? 1 : 2, // 0: deep indigo-violet, 1: royal plum, 2: orchid-magenta tipped
      });
    }

    // Gigantically Proportioned Sweeping Alien Titan Ferns (8–14.5m tall towering arching fronds — valley floor & mid ledges!)
    for (let i = 0; i < 4; i++) {
      const fx = minX + rand() * CHUNK_SIZE;
      const fz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(fx, fz, oreNodes, 2.2) || getTerrainSlope(fx, fz) > 0.56) continue;
      const fy = getTerrainHeight(fx, fz);
      if (fy > 18.5) continue;
      const roll = rand();
      giantFerns.push({
        x: fx,
        y: fy,
        z: fz,
        scale: 1.05 + rand() * 0.65,
        rotY: rand() * Math.PI * 2,
        tint: roll < 0.42 ? 0 : roll < 0.7 ? 1 : roll < 0.86 ? 2 : 3, // 0: deep indigo-violet, 1: royal plum, 2: crimson-rose, 3: lush jungle emerald
      });
    }
  }

  // --- 3c. Western Cascade Maze Cliffs Exotic Flora: Electric-Blue Starburst Palms (Image 2!) & Peach/Coral Cliff Blossoms (Image 1!) ---
  if (centerDist < WORLD_BASIN_INTERIOR_RADIUS + 12 && chunkBiome === 'spire_cliffs') {
    // Tall slender electric-cobalt / cyan starburst palms framing canyon floors & waterfall plunge pools!
    for (let i = 0; i < 8; i++) {
      const px = minX + rand() * CHUNK_SIZE;
      const pz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(px, pz, oreNodes, 0.8) || isPointInCliffPool(px, pz, -0.5)) continue;
      const py = getTerrainHeight(px, pz);
      if (py > 72 || getTerrainSlope(px, pz) > 0.46) continue;
      // Concentrate blue starburst palms in the elevated Maze Canyon floors (~24–32m) and lowland waterfall pools (< 8m)
      if (py > 8.5 && (py < 22.0 || py > 35.0) && rand() > 0.25) continue;
      bluePalms.push({
        x: px,
        y: py,
        z: pz,
        height: 4.8 + rand() * 4.6,
        crownScale: 0.92 + rand() * 0.52,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.16,
        leanZ: (rand() - 0.5) * 0.16,
      });
    }

    // Glowing peach-amber lantern blossoms & coral-peach spiky agave rosettes along high plateaus & elevated canyon floors!
    for (let i = 0; i < 14; i++) {
      const bx = minX + rand() * CHUNK_SIZE;
      const bz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(bx, bz, oreNodes, 0.5) || isPointInCliffPool(bx, bz, -0.2)) continue;
      if (getTerrainSlope(bx, bz) > 0.45) continue;
      const by = getTerrainHeight(bx, bz);
      if (by > 76) continue;
      cliffBlossoms.push({
        x: bx,
        y: by,
        z: bz,
        scale: 0.78 + rand() * 0.72,
        rotY: rand() * Math.PI * 2,
        kind: by > 36.0 ? (rand() < 0.62 ? 'peach_lantern' : 'coral_agave') : rand() < 0.35 ? 'peach_lantern' : 'coral_agave',
      });
    }
  }

  // --- 3d. Far-Southeast Blue Crater Lake Prehistoric Dried Coral Beds & Shoreline Pinwheel Stalks (Images 1 & 2!) ---
  if (centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 && chunkBiome === 'blue_crater') {
    // Sun-bleached pale pink, bone-white & peach dried coral fans, cup corals & fossilized tube corals across the upper dried seabed!
    for (let i = 0; i < 22; i++) {
      const cx0 = minX + rand() * CHUNK_SIZE;
      const cz0 = minZ + rand() * CHUNK_SIZE;
      if (isPointInBlueCraterLake(cx0, cz0, 0.5)) continue;
      if (getTerrainSlope(cx0, cz0) > 0.58) continue;
      const cy0 = getTerrainHeight(cx0, cz0);
      if (cy0 < BLUE_CRATER_WATER_Y + 0.65) continue; // Keep dry & upper terraces encrusted with ancient ocean coral!
      const roll = rand();
      driedCorals.push({
        x: cx0,
        y: cy0,
        z: cz0,
        scale: 0.75 + rand() * 1.15,
        rotY: rand() * Math.PI * 2,
        kind: roll < 0.44 ? 'bleached_fan' : roll < 0.76 ? 'cup_coral' : 'dried_tube',
      });
    }

    // Iconic Pink-and-White Radial Starburst Umbrella Stalks rising out of the shallow sandy shoreline & damp flats (Image 2!)
    for (let i = 0; i < 9; i++) {
      const ux = minX + rand() * CHUNK_SIZE;
      const uz = minZ + rand() * CHUNK_SIZE;
      if (getTerrainSlope(ux, uz) > 0.44) continue;
      const uy = getTerrainHeight(ux, uz);
      if (uy < BLUE_CRATER_WATER_Y - 1.1 || uy > BLUE_CRATER_WATER_Y + 4.8) continue;
      craterUmbrellas.push({
        x: ux,
        y: uy,
        z: uz,
        height: 2.8 + rand() * 3.6,
        scale: 0.8 + rand() * 0.65,
        rotY: rand() * Math.PI * 2,
      });
    }
  }

  // --- 3e. Dual SW Red Bamboo Fields, Crimson Red Forest & SW Crimson-Maze Cliffs: Lush Red Bushes & Riverside Pinwheel Stalks ---
  if (
    centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 &&
    (chunkBiome === 'cryo_timber' || chunkBiome === 'red_forest' || (chunkBiome === 'spire_cliffs' && centerZ > 55))
  ) {
    const bushTarget = chunkBiome === 'red_forest' ? 18 : chunkBiome === 'spire_cliffs' ? 12 : 10;
    for (let i = 0; i < bushTarget; i++) {
      const bx = minX + rand() * CHUNK_SIZE;
      const bz = minZ + rand() * CHUNK_SIZE;
      if (chunkBiome === 'spire_cliffs' && (bz <= 55 || rand() > smoothstep(55, 180, bz))) continue;
      if (isGameplayClearZone(bx, bz, oreNodes, 0.7) || isPointInRedRiver(bx, bz, 0.3)) continue;
      if (getTerrainSlope(bx, bz) > 0.52) continue;
      const by = getTerrainHeight(bx, bz);
      if (by > 76) continue;
      const roll = rand();
      redBushes.push({
        x: bx,
        y: by,
        z: bz,
        scale: 0.85 + rand() * 0.95,
        rotY: rand() * Math.PI * 2,
        tint: roll < 0.42 ? 0 : roll < 0.78 ? 1 : 2, // 0: crimson scarlet, 1: rosy sakura-pink, 2: deep autumn sunset-coral
      });
    }

    // Pink-and-white radial pinwheel umbrella stalks blooming along the winding Crimson River banks (Image 3 center!)
    if (chunkBiome !== 'spire_cliffs') {
      for (let i = 0; i < 8; i++) {
        const ux = minX + rand() * CHUNK_SIZE;
        const uz = minZ + rand() * CHUNK_SIZE;
        const rInfo = getRedRiverInfo(ux, uz);
        if (rInfo.dist < rInfo.halfWidth - 1.8 || rInfo.dist > rInfo.halfWidth + 7.5) continue;
        const uy = getTerrainHeight(ux, uz);
        if (uy > 3.6) continue;
        craterUmbrellas.push({
          x: ux,
          y: uy,
          z: uz,
          height: 2.2 + rand() * 2.8,
          scale: 0.72 + rand() * 0.52,
          rotY: rand() * Math.PI * 2,
        });
      }
    }
  }

  // --- 3f. Far-SSW Jade Lake Forest: Clusters of Iconic Red-and-White Pinwheel Stalks Standing in the Shallow Lake! ---
  if (centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 && chunkBiome === 'lake_forest') {
    for (let c = 0; c < 3; c++) {
      const cx0 = minX + rand() * CHUNK_SIZE;
      const cz0 = minZ + rand() * CHUNK_SIZE;
      if (!isPointInLakeForestWater(cx0, cz0, -1.5)) continue;
      const inGroup = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < inGroup; k++) {
        const ux = cx0 + (rand() - 0.5) * 6.5;
        const uz = cz0 + (rand() - 0.5) * 6.5;
        if (!isPointInLakeForestWater(ux, uz, -0.5)) continue;
        craterUmbrellas.push({
          x: ux,
          y: LAKE_FOREST_WATER_Y - 1.4,
          z: uz,
          height: 3.4 + rand() * 2.4,
          scale: 0.95 + rand() * 0.65,
          rotY: rand() * Math.PI * 2,
        });
      }
    }
  }

  // --- 3g. Northeast Spire Coral Coast & Spire Rim: Electric-Blue Starburst Palms on Sandy Beaches & Low Coastal Passes (zero alien coral!) ---
  if (
    centerDist < WORLD_PLAYABLE_RADIUS - 12 &&
    (chunkBiome === 'coral_coast' || getCoastSpireRimMask(minX + CHUNK_SIZE * 0.5, minZ + CHUNK_SIZE * 0.5) > 0.3)
  ) {
    // Tall slender electric-blue/cyan starburst palms dotting every golden sandy island spit, beach rim & coastal pass!
    const palmCount = chunkBiome === 'coral_coast' ? 12 : 7;
    for (let i = 0; i < palmCount; i++) {
      const px = minX + rand() * CHUNK_SIZE;
      const pz = minZ + rand() * CHUNK_SIZE;
      if (getTerrainSlope(px, pz) > 0.42) continue;
      const py = getTerrainHeight(px, pz);
      const maxPalmY = chunkBiome === 'coral_coast' ? CORAL_COAST_WATER_Y + 3.4 : 6.2;
      if (py < CORAL_COAST_WATER_Y + 0.15 || py > maxPalmY) continue;
      if (Math.hypot(px - COAST_WATERFALL_ARCH.x, pz - COAST_WATERFALL_ARCH.z) < 20) continue;
      bluePalms.push({
        x: px,
        y: py,
        z: pz,
        height: 4.5 + rand() * 4.5,
        crownScale: 0.95 + rand() * 0.55,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.18,
        leanZ: (rand() - 0.5) * 0.18,
      });
    }
  }

  // --- 3h. Northwest Terracotta Dune Desert: Banded Violet-Gold Trumpet Palms & Perforated White Alien Pods (Reference Image!) ---
  if (centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 && chunkBiome === 'dune_desert') {
    // Tall slender striped-stem violet & marigold-gold trumpet palms clustered near sandstone ledges & rocky scrub patches!
    for (let i = 0; i < 6; i++) {
      const tx = minX + rand() * CHUNK_SIZE;
      const tz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(tx, tz, oreNodes, 1.0) || isNearDuneWeaverDen(tx, tz, 3.6)) continue;
      if (getTerrainSlope(tx, tz) > 0.38) continue;
      const plate = getDesertRockPlateMask(tx, tz);
      if (plate < 0.22 && rand() > 0.22) continue; // Keep vast open dune sea sweeping & uncluttered!
      const ty = getTerrainHeight(tx, tz);
      if (ty > 24) continue;
      desertTrumpets.push({
        x: tx,
        y: ty,
        z: tz,
        height: 2.8 + rand() * 3.4,
        scale: 0.82 + rand() * 0.52,
        rotY: rand() * Math.PI * 2,
      });
    }

    // Iconic Perforated Pale Bone-White Hollow Alien Pods nestled in sparse desert scrub patches (Reference Image bottom-right!)
    for (let i = 0; i < 9; i++) {
      const px = minX + rand() * CHUNK_SIZE;
      const pz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(px, pz, oreNodes, 0.5) || isNearDuneWeaverDen(px, pz, 3.6)) continue;
      if (getTerrainSlope(px, pz) > 0.36) continue;
      const plate = getDesertRockPlateMask(px, pz);
      if (plate < 0.24 && rand() > 0.18) continue;
      const py = getTerrainHeight(px, pz);
      if (py > 24) continue;
      desertPods.push({
        x: px,
        y: py,
        z: pz,
        scale: 0.52 + rand() * 0.58,
        rotY: rand() * Math.PI * 2,
      });
    }
  }

  // --- 3i. Southeast Pale-Sand Rocky Desert: Dense Groves of Spiky Cobalt-Blue Alien Palms,
  // Crimson-Magenta Spiky Rosette Shrubs & Striped Pink-Cyan Cactus Totem Stalks (Reference Image!) ---
  if (centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 && chunkBiome === 'rocky_desert') {
    // 1. Dense groves of tall electric-cobalt blue spiky agave-palms + young low blue starburst shoots!
    for (let i = 0; i < 16; i++) {
      const px = minX + rand() * CHUNK_SIZE;
      const pz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(px, pz, oreNodes, 1.0) || isPointInRockyRiver(px, pz, 0.8) || isNearDuneWeaverDen(px, pz, 3.6)) continue;
      if (getTerrainSlope(px, pz) > 0.44) continue;
      const py = getTerrainHeight(px, pz);
      if (py < getRockyRiverWaterYAt(pz) + 0.1 || py > 22) continue;
      const isJuvenile = rand() < 0.24;
      bluePalms.push({
        x: px,
        y: py,
        z: pz,
        height: isJuvenile ? 1.6 + rand() * 1.8 : 5.2 + rand() * 5.8,
        crownScale: isJuvenile ? 0.65 + rand() * 0.35 : 1.05 + rand() * 0.58,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.16,
        leanZ: (rand() - 0.5) * 0.16,
      });
    }

    // 2. Striped coral-pink & pale-cyan alien columnar cactus totem stalks (Reference Image far-left!)
    for (let i = 0; i < 8; i++) {
      const tx = minX + rand() * CHUNK_SIZE;
      const tz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(tx, tz, oreNodes, 0.6) || isPointInRockyRiver(tx, tz, 0.5) || isNearDuneWeaverDen(tx, tz, 3.6)) continue;
      if (getTerrainSlope(tx, tz) > 0.42) continue;
      const ty = getTerrainHeight(tx, tz);
      if (ty < getRockyRiverWaterYAt(tz) + 0.15 || ty > 22) continue;
      rockyTotems.push({
        x: tx,
        y: ty,
        z: tz,
        height: 1.5 + rand() * 2.1,
        scale: 0.78 + rand() * 0.55,
        rotY: rand() * Math.PI * 2,
      });
    }

    // 3. Abundant crimson-magenta, wine-rose & coral-pink spiky alien rosette shrubs carpeting stream banks & palms!
    for (let i = 0; i < 26; i++) {
      const rx = minX + rand() * CHUNK_SIZE;
      const rz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(rx, rz, oreNodes, 0.4) || isPointInRockyRiver(rx, rz, 0.9) || isNearDuneWeaverDen(rx, rz, 2.8)) continue;
      if (getTerrainSlope(rx, rz) > 0.48) continue;
      const ry = getTerrainHeight(rx, rz);
      if (ry < getRockyRiverWaterYAt(rz) + 0.15 || ry > 22) continue;
      const roll = rand();
      rockyRosettes.push({
        x: rx,
        y: ry,
        z: rz,
        scale: 0.75 + rand() * 0.95,
        rotY: rand() * Math.PI * 2,
        tint: roll < 0.42 ? 0 : roll < 0.76 ? 1 : 2, // 0: deep crimson-magenta, 1: coral-rose, 2: violet-plum
      });
    }
  }

  // --- 3j. North-Northwest Crimson Fungal Ravine (`fungal_mycelium`):
  // Balanced alien fungal ecosystem combining towering White-and-Crimson Spire Trees (~50% replaced),
  // BIO-16 Scarlet Shelf-Canopy Trees, BIO-15 Sightline-Breaking Crimson Mycelium Fan-Ferns,
  // BIO-17 Bioluminescent Veiled Lantern Bell-Caps, BIO-18 4-Species Understory Micro-Flora,
  // Dark Charcoal Brambles, Glowing Crimson Fungal Grass & Chalk-White Micro-Spore Flecks! ---
  if (centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 && chunkBiome === 'fungal_mycelium') {
    // 1. Towering white-to-crimson multi-stalk fungal spire clusters (~50% replaced by Shelf-Canopies & Fan-Ferns!)
    for (let i = 0; i < 6; i++) {
      const tx = minX + rand() * CHUNK_SIZE;
      const tz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(tx, tz) > WORLD_BASIN_INTERIOR_RADIUS + 14) continue;
      if (isGameplayClearZone(tx, tz, oreNodes, 1.4) || isNearTickNest(tx, tz, 3.4)) continue;
      if (getFungalWetTrailMask(tx, tz) > 0.62 || getFungalCanyonFloorMask(tx, tz) > 0.55) continue;
      if (getTerrainSlope(tx, tz) > 0.48) continue;
      if (getBiomeAt(tx, tz) !== 'fungal_mycelium') continue;
      const ty = getTerrainHeight(tx, tz);
      if (ty > 42) continue;
      fungalTrees.push({
        x: tx,
        y: ty,
        z: tz,
        height: 6.5 + rand() * 8.5,
        scaleXZ: 0.85 + rand() * 0.55,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.14,
        leanZ: (rand() - 0.5) * 0.14,
        variant: rand() < 0.5 ? 0 : 1,
      });
    }

    // 1b. BIO-16 Scarlet Shelf-Canopy Fungi (monumental 4.2–6.4m wide horizontal sightline-breaking bracket trees!)
    for (let i = 0; i < 4; i++) {
      const sx = minX + rand() * CHUNK_SIZE;
      const sz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(sx, sz) > WORLD_BASIN_INTERIOR_RADIUS + 10) continue;
      if (isGameplayClearZone(sx, sz, oreNodes, 2.2) || isNearTickNest(sx, sz, 4.2)) continue;
      if (getFungalWetTrailMask(sx, sz) > 0.52 || getFungalCanyonFloorMask(sx, sz) > 0.45) continue;
      if (getTerrainSlope(sx, sz) > 0.42) continue;
      if (getBiomeAt(sx, sz) !== 'fungal_mycelium') continue;
      const sy = getTerrainHeight(sx, sz);
      if (sy > 40) continue;
      if (fungalShelfCanopies.some((o) => Math.hypot(o.x - sx, o.z - sz) < 9.5)) continue;
      if (fungalTrees.some((o) => Math.hypot(o.x - sx, o.z - sz) < 4.5)) continue;
      fungalShelfCanopies.push({
        x: sx,
        y: sy,
        z: sz,
        scale: 0.78 + rand() * 0.4,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.1,
        leanZ: (rand() - 0.5) * 0.1,
      });
    }

    // 1c. BIO-15 Crimson Mycelium Fan-Ferns (sprawling 2.4–3.6m tall × 3.3–5.0m wide eye-level sightline breakers!)
    for (let i = 0; i < 6; i++) {
      const fx = minX + rand() * CHUNK_SIZE;
      const fz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(fx, fz) > WORLD_BASIN_INTERIOR_RADIUS + 10) continue;
      if (isGameplayClearZone(fx, fz, oreNodes, 1.5) || isNearTickNest(fx, fz, 3.2)) continue;
      if (getFungalWetTrailMask(fx, fz) > 0.56 || getFungalCanyonFloorMask(fx, fz) > 0.48) continue;
      if (getTerrainSlope(fx, fz) > 0.46) continue;
      if (getBiomeAt(fx, fz) !== 'fungal_mycelium') continue;
      const fy = getTerrainHeight(fx, fz);
      if (fy > 42) continue;
      if (fungalFanFerns.some((o) => Math.hypot(o.x - fx, o.z - fz) < 5.8)) continue;
      if (fungalShelfCanopies.some((o) => Math.hypot(o.x - fx, o.z - fz) < 3.6)) continue;
      if (fungalTrees.some((o) => Math.hypot(o.x - fx, o.z - fz) < 3.2)) continue;
      fungalFanFerns.push({
        x: fx,
        y: fy,
        z: fz,
        scale: 0.74 + rand() * 0.38,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.12,
        leanZ: (rand() - 0.5) * 0.12,
      });
    }

    // 1d. BIO-17 Veiled Lantern Bell-Caps (bioluminescent 1.4–2.1m arched lantern mushrooms!)
    for (let i = 0; i < 4; i++) {
      const lx = minX + rand() * CHUNK_SIZE;
      const lz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(lx, lz) > WORLD_BASIN_INTERIOR_RADIUS + 10) continue;
      if (isGameplayClearZone(lx, lz, oreNodes, 1.1) || isNearTickNest(lx, lz, 2.6)) continue;
      if (getFungalWetTrailMask(lx, lz) > 0.54 || getFungalCanyonFloorMask(lx, lz) > 0.5) continue;
      if (getTerrainSlope(lx, lz) > 0.5) continue;
      if (getBiomeAt(lx, lz) !== 'fungal_mycelium') continue;
      const ly = getTerrainHeight(lx, lz);
      if (ly > 42) continue;
      if (fungalBellCaps.some((o) => Math.hypot(o.x - lx, o.z - lz) < 6.5)) continue;
      if (fungalShelfCanopies.some((o) => Math.hypot(o.x - lx, o.z - lz) < 2.8)) continue;
      if (fungalFanFerns.some((o) => Math.hypot(o.x - lx, o.z - lz) < 2.6)) continue;
      fungalBellCaps.push({
        x: lx,
        y: ly,
        z: lz,
        scale: 0.76 + rand() * 0.4,
        rotY: rand() * Math.PI * 2,
      });
    }

    // 1e. BIO-18 4-Species Understory Micro-Flora (Coral-Antler, Bleeding Chalice Cups, Toadstools & Star Puffballs!)
    for (let i = 0; i < 12; i++) {
      const mx = minX + rand() * CHUNK_SIZE;
      const mz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(mx, mz) > WORLD_BASIN_INTERIOR_RADIUS + 12) continue;
      if (isGameplayClearZone(mx, mz, oreNodes, 0.7) || isNearTickNest(mx, mz, 2.2)) continue;
      if (getFungalWetTrailMask(mx, mz) > 0.56 || getFungalCanyonFloorMask(mx, mz) > 0.52) continue;
      const sl = getTerrainSlope(mx, mz);
      if (sl > 0.5) continue;
      if (getBiomeAt(mx, mz) !== 'fungal_mycelium') continue;
      const my = getTerrainHeight(mx, mz);
      if (my > 42) continue;
      if (fungalMicroFlora.some((o) => Math.hypot(o.x - mx, o.z - mz) < 2.8)) continue;
      const roll = rand();
      const kind: 0 | 1 | 2 | 3 =
        sl > 0.24
          ? roll < 0.45
            ? 0
            : roll < 0.8
              ? 1
              : roll < 0.9
                ? 2
                : 3
          : roll < 0.22
            ? 0
            : roll < 0.46
              ? 1
              : roll < 0.76
                ? 2
                : 3;
      fungalMicroFlora.push({
        x: mx,
        y: my,
        z: mz,
        scale: 0.8 + rand() * 0.45,
        rotY: rand() * Math.PI * 2,
        kind,
      });
    }

    // 2. Dark obsidian-charcoal tangled leafless briar / thorn-scrub mounds
    for (let i = 0; i < 11; i++) {
      const bx = minX + rand() * CHUNK_SIZE;
      const bz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(bx, bz, oreNodes, 0.7) || isNearTickNest(bx, bz, 2.6)) continue;
      if (getFungalWetTrailMask(bx, bz) > 0.58 || getFungalCanyonFloorMask(bx, bz) > 0.58) continue;
      if (getTerrainSlope(bx, bz) > 0.54) continue;
      if (getBiomeAt(bx, bz) !== 'fungal_mycelium') continue;
      const by = getTerrainHeight(bx, bz);
      if (by > 42) continue;
      fungalBrambles.push({
        x: bx,
        y: by,
        z: bz,
        scale: 0.78 + rand() * 0.85,
        rotY: rand() * Math.PI * 2,
      });
    }

    // 3. Dense glowing crimson-scarlet fungal grass tufts blanketing the volcanic soil & cliff rims
    for (let i = 0; i < 150; i++) {
      const gx = minX + rand() * CHUNK_SIZE;
      const gz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(gx, gz, oreNodes, 0.25)) continue;
      if (getFungalWetTrailMask(gx, gz) > 0.6 || getFungalCanyonFloorMask(gx, gz) > 0.58) continue;
      if (getTerrainSlope(gx, gz) > 0.42) continue;
      if (getBiomeAt(gx, gz) !== 'fungal_mycelium') continue;
      const gy = getTerrainHeight(gx, gz);
      if (gy > 42) continue;
      const roll = rand();
      fungalGrass.push({
        x: gx,
        y: gy,
        z: gz,
        sx: 0.75 + rand() * 0.8,
        sy: 0.55 + rand() * 0.8,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.28,
        leanZ: (rand() - 0.5) * 0.28,
        tint: roll < 0.34 ? 0 : roll < 0.68 ? 1 : roll < 0.88 ? 2 : 3,
      });
    }

    // 4. Tiny chalk-white / pale-blush fungal micro-spore flecks poking out of the red fungal grass
    for (let i = 0; i < 58; i++) {
      const wx = minX + rand() * CHUNK_SIZE;
      const wz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(wx, wz, oreNodes, 0.25)) continue;
      if (getFungalWetTrailMask(wx, wz) > 0.58 || getFungalCanyonFloorMask(wx, wz) > 0.58) continue;
      if (getTerrainSlope(wx, wz) > 0.4) continue;
      if (getBiomeAt(wx, wz) !== 'fungal_mycelium') continue;
      const wy = getTerrainHeight(wx, wz);
      if (wy > 42) continue;
      fungalWhiteBuds.push({
        x: wx,
        y: wy,
        z: wz,
        scale: 0.65 + rand() * 0.75,
        rotY: rand() * Math.PI * 2,
      });
    }
  }
  for (const p of marshPools) {
    for (let i = 0; i < 42; i++) {
      const a = rand() * Math.PI * 2;
      const rf = 0.92 + rand() * 0.36;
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
        sy: 0.8 + rand() * 1.15,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.3,
        leanZ: (rand() - 0.5) * 0.3,
      });
    }
  }

  // --- 5. Biome-Varied Lush Forest Floor Grass (sparse weeds poking through cracked concrete edges in uesc_base!) ---
  const baseGrass =
    chunkBiome === 'uesc_base'
      ? 14
      : chunkBiome === 'titan_forest'
        ? 104
        : chunkBiome === 'starter_meadow'
          ? 86
          : chunkBiome === 'toxic_marsh'
            ? 82
            : chunkBiome === 'marsh_lagoon'
              ? 78
              : chunkBiome === 'cryo_timber'
                ? 74
                : chunkBiome === 'amber_canyon'
                  ? 42
                  : 46;
  const grassCount = centerDist < WORLD_BASIN_INTERIOR_RADIUS + 8 ? baseGrass : 18;
  for (let i = 0; i < grassCount; i++) {
    const gx = minX + rand() * CHUNK_SIZE;
    const gz = minZ + rand() * CHUNK_SIZE;
    if (chunkBiome === 'uesc_base') {
      // Keep poured concrete compound tarmac clean; allow sparse weeds only along outer damaged perimeter shoulders
      if (isPointInUescConcrete(gx, gz, -1.5)) continue;
    } else if (isGameplayClearZone(gx, gz, oreNodes, 0.2) || isPointInMarsh(gx, gz, -0.3)) {
      continue;
    }
    const gy = getTerrainHeight(gx, gz);
    if (gy > (chunkBiome === 'spire_cliffs' || chunkBiome === 'red_forest' ? 76 : chunkBiome === 'blue_crater' ? 72 : chunkBiome === 'titan_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest' ? 32 : 15)) continue;
    if ((chunkBiome === 'titan_forest' || chunkBiome === 'spire_cliffs' || chunkBiome === 'blue_crater' || chunkBiome === 'red_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest') && getTerrainSlope(gx, gz) > 0.52) continue;
    if (chunkBiome === 'dune_forest' && (getDuneSandWashMask(gx, gz) > 0.28 || getDuneInlandFactor(gx, gz) < 0.42 || rand() > getDuneInlandFactor(gx, gz))) continue;
    if (chunkBiome === 'dune_desert' && (getDesertRockPlateMask(gx, gz) < 0.25 || rand() > 0.55)) continue;
    if (chunkBiome === 'rocky_desert' || chunkBiome === 'fungal_mycelium') continue;
    if (chunkBiome === 'spire_cliffs' && isPointInCliffPool(gx, gz, 0.2)) continue;
    if ((chunkBiome === 'cryo_timber' || chunkBiome === 'red_forest') && isPointInRedRiver(gx, gz, 0.2)) continue;
    if (chunkBiome === 'lake_forest' && (isPointInLakeForestWater(gx, gz, 1.5) || gy < LAKE_FOREST_WATER_Y + 0.9)) continue;
    if (chunkBiome === 'coral_coast' && gy < CORAL_COAST_WATER_Y + 1.35) continue;
    if (chunkBiome === 'blue_crater' && (isPointInBlueCraterLake(gx, gz, 1.5) || gy < BLUE_CRATER_WATER_Y + 1.4)) continue;
    grass.push({
      x: gx,
      y: gy,
      z: gz,
      sx: 0.72 + rand() * 0.9,
      sy: 0.5 + rand() * 0.95,
      rotY: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.3,
      leanZ: (rand() - 0.5) * 0.3,
    });
  }

  // --- 6. Dense Multi-Frond Woodland Ferns & Forest Understory ---
  const baseFerns =
    chunkBiome === 'uesc_base'
      ? 5
      : chunkBiome === 'titan_forest'
        ? 44
        : chunkBiome === 'toxic_marsh'
          ? 34
          : chunkBiome === 'starter_meadow'
            ? 28
            : chunkBiome === 'cryo_timber'
              ? 26
              : chunkBiome === 'marsh_lagoon'
                ? 22
                : chunkBiome === 'basalt_ridge'
                  ? 18
                  : chunkBiome === 'fungal_mycelium'
                    ? 20
                    : 14;
  const fernCount = centerDist < WORLD_BASIN_INTERIOR_RADIUS + 8 ? baseFerns : 5;
  for (let i = 0; i < fernCount; i++) {
    const fx = minX + rand() * CHUNK_SIZE;
    const fz = minZ + rand() * CHUNK_SIZE;
    if (chunkBiome === 'uesc_base') {
      if (isPointInUescConcrete(fx, fz, -1.0)) continue;
    } else if (isGameplayClearZone(fx, fz, oreNodes, 0.6) || isPointInMarsh(fx, fz, -0.2)) {
      continue;
    }
    const fy = getTerrainHeight(fx, fz);
    if (fy > (chunkBiome === 'spire_cliffs' || chunkBiome === 'red_forest' ? 76 : chunkBiome === 'blue_crater' ? 72 : chunkBiome === 'fungal_mycelium' ? 42 : chunkBiome === 'titan_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest' ? 32 : 14)) continue;
    if ((chunkBiome === 'titan_forest' || chunkBiome === 'spire_cliffs' || chunkBiome === 'blue_crater' || chunkBiome === 'red_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest' || chunkBiome === 'fungal_mycelium') && getTerrainSlope(fx, fz) > 0.52) continue;
    if (chunkBiome === 'fungal_mycelium' && (getFungalWetTrailMask(fx, fz) > 0.58 || getFungalCanyonFloorMask(fx, fz) > 0.58)) continue;
    if (chunkBiome === 'dune_forest' && (getDuneSandWashMask(fx, fz) > 0.28 || getDuneInlandFactor(fx, fz) < 0.42 || rand() > getDuneInlandFactor(fx, fz))) continue;
    if (chunkBiome === 'dune_desert' || chunkBiome === 'rocky_desert') continue;
    if (chunkBiome === 'spire_cliffs' && isPointInCliffPool(fx, fz, 0.2)) continue;
    if ((chunkBiome === 'cryo_timber' || chunkBiome === 'red_forest') && isPointInRedRiver(fx, fz, 0.2)) continue;
    if (chunkBiome === 'lake_forest' && (isPointInLakeForestWater(fx, fz, 1.2) || fy < LAKE_FOREST_WATER_Y + 0.8)) continue;
    if (chunkBiome === 'coral_coast' && fy < CORAL_COAST_WATER_Y + 1.25) continue;
    if (chunkBiome === 'blue_crater' && (isPointInBlueCraterLake(fx, fz, 1.5) || fy < BLUE_CRATER_WATER_Y + 1.2)) continue;
    const fb = getBiomeAt(fx, fz);
    const tint =
      fb === 'blue_crater'
        ? rand() < 0.58
          ? 4 // cobalt-blue prehistoric seabed fern (Image 1 blue moss floor!)
          : 5 // pale lavender-violet seabed tuft
        : fb === 'titan_forest'
        ? rand() < 0.45
          ? 0 // rich emerald fern
          : rand() < 0.76
            ? 4 // electric cobalt-blue alien fern (Image 3 bottom-left!)
            : 5 // deep orchid-violet fern
        : fb === 'cryo_timber' || fb === 'red_forest'
          ? rand() < 0.74
            ? 1 // warm crimson/rust understory fern
            : 0
          : fb === 'fungal_mycelium'
            ? 6 // glowing crimson-scarlet fungal frond fern
            : fb === 'marsh_lagoon'
            ? 2 // teal-moss coastal fern
            : fb === 'amber_canyon'
              ? fy < 4.5
                ? 0
                : 3 // arid golden scrub
              : 0; // lush emerald/swamp marsh fern
    ferns.push({
      x: fx,
      y: fy,
      z: fz,
      scale: 0.75 + rand() * 1.25,
      rotY: rand() * Math.PI * 2,
      tint,
    });
  }

  // --- 7. Mossy Forest Ledge Rocks & Outer Mountain Outcrops ---
  if (centerDist > WORLD_BASIN_INTERIOR_RADIUS - 4) {
    const boulderCount = 6;
    for (let i = 0; i < boulderCount; i++) {
      const rx = minX + rand() * CHUNK_SIZE;
      const rz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(rx, rz) <= WORLD_BASIN_INTERIOR_RADIUS + 4) continue;
      if (isPointInUescConcrete(rx, rz, 14)) continue;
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
  } else if (
    chunkBiome === 'starter_meadow' ||
    chunkBiome === 'titan_forest' ||
    chunkBiome === 'spire_cliffs' ||
    chunkBiome === 'cryo_timber' ||
    chunkBiome === 'basalt_ridge' ||
    chunkBiome === 'marsh_lagoon' ||
    chunkBiome === 'toxic_marsh' ||
    chunkBiome === 'fungal_mycelium'
  ) {
    // Low mossy forest floor rock outcrops for organic ground layering
    const outcropCount =
      chunkBiome === 'fungal_mycelium'
        ? 4
        : chunkBiome === 'starter_meadow' ||
            chunkBiome === 'titan_forest' ||
            chunkBiome === 'cryo_timber' ||
            chunkBiome === 'toxic_marsh'
          ? 3
          : 2;
    for (let i = 0; i < outcropCount; i++) {
      const rx = minX + rand() * CHUNK_SIZE;
      const rz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(rx, rz, oreNodes, 1.5) || isPointInMarsh(rx, rz, -0.1)) continue;
      if (chunkBiome === 'fungal_mycelium' && getFungalCanyonFloorMask(rx, rz) > 0.55) continue;
      if (getTerrainSlope(rx, rz) > 0.5) continue;
      const ry = getTerrainHeight(rx, rz);
      const baseScale = 1.15 + rand() * 1.45;
      boulders.push({
        x: rx,
        y: ry + baseScale * 0.16,
        z: rz,
        sx: baseScale * (1.1 + rand() * 0.5),
        sy: baseScale * (0.42 + rand() * 0.28),
        sz: baseScale * (1.0 + rand() * 0.45),
        rotY: rand() * Math.PI * 2,
        mossy: chunkBiome === 'fungal_mycelium' ? false : chunkBiome !== 'basalt_ridge' || rand() < 0.45,
      });
    }
  }

  return {
    cx,
    cz,
    grass,
    ferns,
    boulders,
    canopyTrees,
    bambooClusters,
    coralClusters,
    blueShrooms,
    violetPlants,
    giantFerns,
    bluePalms,
    cliffBlossoms,
    driedCorals,
    craterUmbrellas,
    redBushes,
    desertTrumpets,
    desertPods,
    rockyTotems,
    rockyRosettes,
    fungalGrass,
    fungalWhiteBuds,
    fungalTrees,
    fungalBrambles,
    fungalFanFerns,
    fungalShelfCanopies,
    fungalBellCaps,
    fungalMicroFlora,
    marshPools,
    toxicSpires,
    outposts,
    structures,
    landmarks,
    uescStructures,
    uescContainers,
    uescPerimeterWalls,
    uescCargoLiftPoles,
    uescSmokeFlares,
  };
}

/**
 * Returns true if a streamed boulder is a mineable ground rock rather than a massive outer-rim landscape slab.
 * All ground boulders inside the playable interior basin are mineable; only huge outer-boundary mountain boulders (>= 3.5m) stay permanent.
 */
export function isChunkBoulderMineable(b: { x: number; z: number; sx: number; sz: number }): boolean {
  if (Math.hypot(b.x, b.z) <= WORLD_BASIN_INTERIOR_RADIUS + 4) return true;
  return Math.max(b.sx, b.sz) < 3.5;
}

/** Deterministic max hit points for each destructible streamed chunk prop kind. */
export function getChunkPropMaxHp(kind: ChunkPropKind, scaleHint = 1): number {
  switch (kind) {
    case 'tree':
      return scaleHint >= 14 ? 4 : 3;
    case 'boulder':
      return scaleHint >= 2.2 ? 4 : 3;
    case 'bamboo':
    case 'coral':
      return 2;
    case 'fern':
      return 1;
  }
}

export type WaterBodyKind =
  | 'blue_crater'
  | 'lake_forest'
  | 'coral_coast'
  | 'red_river'
  | 'rocky_river'
  | 'cliff_pool'
  | 'lagoon'
  | 'toxic_marsh';

export interface WaterSurfaceSample {
  /** Authoritative world elevation Y of the water surface. */
  surfaceY: number;
  /** Biome water body category (drives underwater fog tint, caustics & splash aesthetics). */
  kind: WaterBodyKind;
  /** Column depth (`surfaceY - terrainY`), always > 0 when inside a water body. */
  depth: number;
}

/**
 * Headless authoritative query returning the water surface elevation, depth, and water body type
 * at any world `(x, z)` coordinate across all 7 Tau Ceti IV water systems:
 * - Deep Sunken Blue Crater Lake (`BLUE_CRATER_WATER_Y = -6.0m`)
 * - SSW Jade Lake Forest (`LAKE_FOREST_WATER_Y = 2.0m`)
 * - NE Coral Coast Tropical Ocean (`CORAL_COAST_WATER_Y = 0.65m`)
 * - SW Crimson Bamboo River & Head/Tail Pools (`RED_RIVER_WATER_Y = 0.78m`)
 * - SE Rocky Desert Streams (`ROCKY_RIVER_WATER_Y = 1.15m`)
 * - Western Spire Cliffs Waterfall Plunge Pools (`CLIFF_WATERFALLS`)
 * - Marsh Lagoons & Blighted Toxic Swamp Pools (`MARSH_POOLS`)
 */
export function getWaterSurfaceAt(
  x: number,
  z: number,
  knownTerrainY?: number
): WaterSurfaceSample | null {
  const terrainY = knownTerrainY ?? getTerrainHeight(x, z);

  // 1. Blue Crater Lake (far west elevated sapphire crater basin)
  const bcdx = x - BLUE_CRATER_CENTER_X;
  const bcdz = z - BLUE_CRATER_CENTER_Z;
  const bcr = Math.hypot(bcdx, bcdz);
  if (bcr <= BLUE_CRATER_RADIUS + 20) {
    const lakeR = getBlueCraterLakeRadius(Math.atan2(bcdz, bcdx)) + 9.5;
    if (bcr <= lakeR && terrainY < BLUE_CRATER_WATER_Y - 0.01) {
      return {
        surfaceY: BLUE_CRATER_WATER_Y,
        kind: 'blue_crater',
        depth: BLUE_CRATER_WATER_Y - terrainY,
      };
    }
  }

  // 2. Jade Lake Forest (SSW elongated valley lake)
  if (
    Math.abs(z - LAKE_FOREST_CENTER_Z) <= LAKE_FOREST_LAKE_HALF_LEN + 6 &&
    Math.abs(x - LAKE_FOREST_CENTER_X) <= 135
  ) {
    const axisX = getLakeForestAxisX(z);
    const halfW = getLakeForestHalfWidth(z) + 6.5;
    if (Math.abs(x - axisX) <= halfW && terrainY < LAKE_FOREST_WATER_Y - 0.01) {
      return {
        surfaceY: LAKE_FOREST_WATER_Y,
        kind: 'lake_forest',
        depth: LAKE_FOREST_WATER_Y - terrainY,
      };
    }
  }

  // 3. Rocky Desert Streams & Graded Estuary Canyon (checked before Coral Coast Ocean south of z = -435 so the descending canyon river owns 1.15m -> 0.65m cleanly!)
  if (
    z > -435 &&
    x >= ROCKY_RIVER_BOUNDS.minX &&
    x <= ROCKY_RIVER_BOUNDS.maxX &&
    z >= ROCKY_RIVER_BOUNDS.minZ &&
    z <= ROCKY_RIVER_BOUNDS.maxZ
  ) {
    const riverY = getRockyRiverWaterYAt(z);
    if (terrainY < riverY - 0.01) {
      const rd = getRockyRiverInfo(x, z);
      if (rd.dist <= rd.halfWidth + 1.5) {
        return {
          surfaceY: riverY,
          kind: 'rocky_river',
          depth: riverY - terrainY,
        };
      }
    }
  }

  // 4. Coral Coast Tropical Ocean (NE archipelago & sea — strictly clear of UESC Sector 07 base apron!)
  const rOrigin = Math.hypot(x, z);
  if (rOrigin >= 285 && x > 0 && z < 0 && !isPointInUescConcrete(x, z, 12)) {
    const ang = Math.atan2(z, x);
    if (ang >= -1.33 && ang <= -0.12 && terrainY < CORAL_COAST_WATER_Y - 0.01) {
      return {
        surfaceY: CORAL_COAST_WATER_Y,
        kind: 'coral_coast',
        depth: CORAL_COAST_WATER_Y - terrainY,
      };
    }
  }

  // 5. Red Forest / Crimson Bamboo River & Head/Tail Pools
  if (
    x >= RED_RIVER_BOUNDS.minX &&
    x <= RED_RIVER_BOUNDS.maxX &&
    z >= RED_RIVER_BOUNDS.minZ &&
    z <= RED_RIVER_BOUNDS.maxZ &&
    terrainY < RED_RIVER_WATER_Y - 0.01
  ) {
    const rr = getRedRiverInfo(x, z);
    const head = RED_FOREST_RIVER_POINTS[0];
    const tail = RED_FOREST_RIVER_POINTS[RED_FOREST_RIVER_POINTS.length - 1];
    const inRiver =
      rr.dist <= rr.halfWidth + 2.2 ||
      Math.hypot(x - head[0], z - head[1]) <= 14.5 ||
      Math.hypot(x - tail[0], z - tail[1]) <= 18.5;
    if (inRiver) {
      return {
        surfaceY: RED_RIVER_WATER_Y,
        kind: 'red_river',
        depth: RED_RIVER_WATER_Y - terrainY,
      };
    }
  }

  // 6. Western Spire Cliffs Waterfall Plunge Pools
  for (let i = 0; i < CLIFF_WATERFALLS.length; i++) {
    const wf = CLIFF_WATERFALLS[i];
    const nx = (x - wf.poolX) / wf.poolRx;
    const nz = (z - wf.poolZ) / wf.poolRz;
    if (nx * nx + nz * nz <= 1.0 && terrainY <= wf.bottomY + 0.08) {
      return {
        surfaceY: wf.bottomY,
        kind: 'cliff_pool',
        depth: Math.max(0.22, wf.bottomY - terrainY),
      };
    }
  }

  // 7. Marsh Lagoons & Blighted Toxic Swamp Pools
  for (let i = 0; i < MARSH_POOLS.length; i++) {
    const p = MARSH_POOLS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const maxR = Math.max(p.rx, p.rz) + 0.5;
    if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const u = lx / p.rx;
    const v = lz / p.rz;
    if (u * u + v * v <= 1.0) {
      const surfaceY = DEEP_MARSH_POOL_FLAGS[i] ? 0.024 : getTerrainHeight(p.x, p.z) + 0.024;
      if (terrainY <= surfaceY + 0.16) {
        return {
          surfaceY,
          kind: p.variant === 'toxic_marsh' ? 'toxic_marsh' : 'lagoon',
          depth: Math.max(0.18, surfaceY - terrainY),
        };
      }
    }
  }

  return null;
}

/**
 * Generates natural stepped weathered-limestone threshold slabs at any CliffBridge end
 * where the plateau rim sits slightly below the level bridge deck (> 0.38m, < 1.6m),
 * guaranteeing smooth bidirectional walking without jumping and solid visual grounding.
 */
export function getCliffBridgeEndSteps(cb: CliffBridgeDef): CliffBridgeEndStep[] {
  const steps: CliffBridgeEndStep[] = [];
  const dx = Math.cos(cb.rotY);
  const dz = -Math.sin(cb.rotY);
  const halfLen = cb.length * 0.5;
  for (const endSign of [-1, 1] as const) {
    const endX = cb.x + dx * (endSign * halfLen);
    const endZ = cb.z + dz * (endSign * halfLen);
    const terrY = getTerrainHeight(endX, endZ);
    const gap = cb.deckY - terrY;
    if (gap > 0.38 && gap < 1.6) {
      const stepCount = Math.min(3, Math.max(1, Math.ceil(gap / 0.36) - 1));
      for (let i = 0; i < stepCount; i++) {
        steps.push({
          localX: endSign * (halfLen + i * 2.0 + 0.75),
          length: 2.5,
          width: cb.width + (i + 1) * 0.4,
          topY: cb.deckY - (i + 1) * 0.35,
          height: 2.6,
        });
      }
    }
  }
  return steps;
}
