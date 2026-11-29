import { ChunkPropKind, EnemyEntity, EnemyKind, FloraEntity, ResourceNode, TILE_SIZE } from './types';

export const CHUNK_SIZE = 32; // 32m x 32m spatial streaming chunks
export const WORLD_PLAYABLE_RADIUS = 750; // ~1.5 km playable basin diameter (1,500m) inside outer mountain ring
export const WORLD_BASIN_INTERIOR_RADIUS = 660; // Open navigable biome interior before outer mountain rim begins rising
export const WORLD_RIM_OUTER_RADIUS = 790; // Outer mountain peak crest radius framing the 1.5 km horizon
export const WORLD_CHUNK_PROP_MAX_RADIUS = 780; // Max chunk radius for streamed trees, grass, ferns & rim boulders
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
  | 'blue_crater';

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
}

export const TOXIC_MARSH_CENTER_X = 340;
export const TOXIC_MARSH_CENTER_Z = 60;
export const TOXIC_MARSH_RADIUS = 148;

// Southern safe early-mid Ancient Titan Forest (close to player spawn, colossal trees, diverse mega-flora & outer cliffs!)
export const TITAN_FOREST_CENTER_X = -15;
export const TITAN_FOREST_CENTER_Z = 225;
export const TITAN_FOREST_RADIUS = 144;

// Western Highland Cliffs (`spire_cliffs`) + Elevated Crimson Red Forest (`red_forest`) —
// Satisfactory-inspired monumental ~50–66m Western Highland Escarpment towering sheer above spawn ground level!
// Enclosed by WESTERN_HIGHLAND_POLYGON:
// - Northern half (`spire_cliffs`): imposing sheer 52–65m Spawn-facing cliff wall, sweeping high-altitude rocky plateaus,
//   selective high-elevation Maze Canyon sector (24–30m canyon floor, 45–49m skybridges) & roaring 54m escarpment waterfalls!
// - Southern half (`red_forest`): elevated 50–66m crimson forest highland crowning the sheer cliff skyline with pink/red canopies,
//   plus winding elevated interior valleys (28–38m) that dip gracefully without ever dropping to ground level!
export const SPIRE_CLIFFS_CENTER_X = -355;
export const SPIRE_CLIFFS_CENTER_Z = -35;
export const SPIRE_CLIFFS_RADIUS = 195;

// Far-West Elevated Blue Crater Lake (`blue_crater`) — sits directly behind the Western Highland Cliffs massif
// toward the far western map edge: elevated 35–42m shale outcrops & dried ancient coral highlands plunging ~24m DOWN
// into a deep sunken sapphire crater lake (water @ y=14.0m) with pale crescent sandy beaches!
export const BLUE_CRATER_CENTER_X = -585;
export const BLUE_CRATER_CENTER_Z = -35;
export const BLUE_CRATER_RADIUS = 134;
export const BLUE_CRATER_WATER_Y = 14.0;

// Dual SW Red Biomes:
// 1) Red Bamboo Fields (`cryo_timber` inner-SW): flat lowland crimson bamboo fields with winding Crimson River fed by a 52m Red Forest cliff waterfall!
// 2) Elevated Crimson Red Forest (`red_forest` southern Western Highland): ~50–66m elevated cliff plateaus + 28–38m highland valleys!
export const RED_FOREST_CENTER_X = -375;
export const RED_FOREST_CENTER_Z = 365;
export const RED_FOREST_RADIUS = 235;
export const RED_RIVER_WATER_Y = 0.78;

/**
 * Closed polygon outlining the monumental Western Highland Escarpment (`spire_cliffs` North + elevated `red_forest` South),
 * matching the exact red-outlined western highland footprint facing Spawn Valley and Red Bamboo Fields.
 */
export const WESTERN_HIGHLAND_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-455, -182], // NW corner (bordering Dune Desert south & Blue Crater NE)
  [-210, -182], // NE escarpment corner facing Spawn / Inner NW
  [-248, -68],  // Sheer Spawn-facing east cliff wall (north escarpment waterfall)
  [-264, 48],   // Mid-east cliff wall (stays cleanly west of JJ-02 at -222,36 & NAV -144,107)
  [-242, 168],  // Transition into elevated Red Forest cliff wall (west of K09 at -192,152)
  [-218, 290],  // High Red Forest cliff wall overlooking flat Red Bamboo Fields
  [-202, 415],  // SE flank kissing Jade Lake Forest's western cliff wall
  [-235, 565],  // Far-SE Red Forest highland curve
  [-395, 610],  // Far-South elevated Red Forest rim
  [-528, 495],  // Far-SW Red Forest outer rim
  [-545, 340],  // West Red Forest flank
  [-488, 175],  // Mid-west highland flank
  [-468, 45],   // West Cliffs border seamlessly kissing Blue Crater Lake's raised eastern rim
];

/**
 * Fast O(1)-AABB-guarded signed distance to WESTERN_HIGHLAND_POLYGON:
 * negative inside the monumental Western Highland plateau, positive outside.
 */
export function getWesternHighlandSdf(x: number, z: number): number {
  if (x < -595 || x > -160 || z < -230 || z > 655) return 999;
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

// Far-South-Southwest Lake Forest (`lake_forest`) — placed further out from spawn with edges touching BOTH
// Crimson/Pink Red Forest (to the West) and Ancient Titan Forest (to the North-Northeast)!
// Elongated jade-emerald valley lake, pale sandy beaches, flanking mossy cliffs, sweeping arched stone ribs,
// twin cliff waterfalls, pastel pink blossom western shore, sunlit olive-lime eastern pines & water pinwheels!
export const LAKE_FOREST_CENTER_X = -155;
export const LAKE_FOREST_CENTER_Z = 485;
export const LAKE_FOREST_RADIUS = 158;
export const LAKE_FOREST_WATER_Y = 2.0;

// Northeast Tropical Coral Archipelago Coastline (`coral_coast`) — opens the NE outer mountain rim
// into an endless turquoise ocean extending far past the map boundary! Features sandy blue-palm islands,
// shallow cobalt-veined coral channels, mossy coastal sea-stacks & a colossal mossy waterfall stone arch!
export const CORAL_COAST_CENTER_X = 435;
export const CORAL_COAST_CENTER_Z = -395;
export const CORAL_COAST_RADIUS = 198;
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

export const SPIRE_COAST_RIM_CENTER_X = 365;
export const SPIRE_COAST_RIM_CENTER_Z = -315;

/**
 * Custom coastal surround polygon wrapping the West (NW arm east of UESC Base) and South/Southeast
 * flanks of the Coral Coast out to the eastern rim — sculpted into dramatic terraced rock spires,
 * mossy sea-stack bluffs, natural stone arches & sweeping overhead stone ribs!
 */
export const COAST_SPIRE_RIM_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [128, -658], // North tip of NW Spire Arm touching northern mountain rim
  [192, -636], // NE shoulder of NW arm overlooking Coral Coast north bay
  [208, -520], // West shoreline of Coral Coast
  [254, -395], // Inner coastal bend toward Waterfall Arch
  [330, -308], // Behind Grand Waterfall Arch (332, -312)
  [436, -268], // South shore behind ci_head_s (cleanly south of all 5 Coral Coast crude oil nodes!)
  [560, -242], // SE bay coastal cliffline
  [684, -196], // Far-east coast meeting outer eastern mountain rim
  [688, -42],  // Eastern rim southern flank
  [646, 10],   // SE rounded corner cleanly north of Rocky Desert
  [524, 12],   // Southern wing belly
  [420, -30],  // Cleanly north-east of Blighted Toxic Marsh pools
  [332, -118], // Inner SE coastal bluff edge
  [238, -238], // Elbow turning west cleanly north of central-NE marsh pools
  [102, -248], // SW foot of NW Spire Arm
  [88, -365],  // West edge running north just east of UESC Sector 07 Base
  [96, -535],  // Upper west edge
  [110, -630], // Back to northern tip
];

/**
 * Fast O(1)-AABB-guarded signed distance to COAST_SPIRE_RIM_POLYGON:
 * negative inside the Spire Coast rock-spire surround, positive outside.
 */
export function getCoastSpireRimSdf(x: number, z: number): number {
  if (x < 45 || x > 730 || z < -700 || z > 55) return 999;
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

/** Smooth 0..1 mask inside the Spire Coast rock-spire surround surrounding Coral Coast. */
export function getCoastSpireRimMask(x: number, z: number): number {
  const sdf = getCoastSpireRimSdf(x, z);
  if (sdf > 28) return 0;
  return 1 - smoothstep(-16, 22, sdf);
}

// Inland-NE Dune Forest (`dune_forest`) — fills the corridor between Spire Coral Coast (East/NE) and UESC Base (West):
// wind-swept pale cream sand dunes touching the Coral Coast transitioning smoothly inland into stepped grey
// limestone cliff ledges, winding sandy washes, sunlit sage meadows & dense emerald + apricot-orange forest!
export const DUNE_FOREST_CENTER_X = 250;
export const DUNE_FOREST_CENTER_Z = -255;
export const DUNE_FOREST_RX = 180;
export const DUNE_FOREST_RZ = 215;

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
export const DUNE_DESERT_CENTER_X = -420;
export const DUNE_DESERT_CENTER_Z = -425;
export const DUNE_DESERT_RADIUS = 305;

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
// rocky ledges cut by 3 smaller winding cerulean desert streams, densely populated with tall electric-cobalt
// spiky palms, magenta-crimson alien rosette shrubs & striped pink-cyan alien totem stalks (Reference Image!)
export const ROCKY_DESERT_CENTER_X = 365;
export const ROCKY_DESERT_CENTER_Z = 410;
export const ROCKY_DESERT_RADIUS = 305;
export const ROCKY_RIVER_WATER_Y = 1.15;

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

// Far-North edge-of-map UESC Sector 07 Forward Base — relocated to (24, -655)
export const UESC_BASE_CENTER_X = 24;
export const UESC_BASE_CENTER_Z = -655;
export const UESC_BASE_HALF_X = 96;
export const UESC_BASE_HALF_Z = 72;
export const UESC_BASE_CHAMFER = 18;
export const UESC_BASE_RADIUS = 118;

// Relative shift from original mid-north anchor (6, -362) -> new edge-of-map anchor (24, -655)
const UESC_SHIFT_X = UESC_BASE_CENTER_X - 6;
const UESC_SHIFT_Z = UESC_BASE_CENTER_Z - -362;

/**
 * Asymmetric 18-vertex fractured compound concrete footprint (world X, Z in counter-clockwise order).
 * Hugs the Central Spire Complex, Eastern DRN STN Complex, Western Gantry/Hangar, and Southern Loading Finger.
 */
export const UESC_CONCRETE_POLYGON: ReadonlyArray<readonly [number, number]> = (
  [
    [-22, -296], // South loading finger SW corner
    [28, -296],  // South loading finger SE corner
    [38, -312],  // SE blasted crater inner notch
    [56, -306],  // DRN south stair apron
    [92, -310],  // DRN Cobalt NuCaloric SE corner
    [94, -364],  // DRN East Annex NE corner
    [74, -376],  // NE carved natural bay notch
    [54, -378],  // NE inner corner behind DRN
    [34, -418],  // Spire NE annex rear corner
    [6, -424],   // North Spire broken concrete tongue
    [-10, -416], // North rear ruined notch
    [-34, -420], // Spire NW annex rear corner
    [-46, -402], // NW inset shoulder
    [-74, -398], // Breached Hangar NW corner
    [-76, -362], // Western crane bay edge
    [-56, -342], // SW blasted crater inner notch
    [-52, -318], // SW loading apron corner
    [-30, -312], // SW approach shoulder
  ] as ReadonlyArray<readonly [number, number]>
).map(([x, z]) => [x + UESC_SHIFT_X, z + UESC_SHIFT_Z] as const);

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

  // --- Elevated Terraced Rock Spires (Flanking Winding Sunken Valleys & Spire Coast Lagoons!) ---
  // NE Spire Coast terraced lagoon spires (overhanging slate-teal shelves + violet coral crowns)
  { id: 'lm_spire_ne1', kind: 'tiered_spire', x: 74, z: -102, rotY: 0.3, scale: 1.15 },
  { id: 'lm_spire_ne2', kind: 'tiered_spire', x: 128, z: -70, rotY: 1.7, scale: 1.25 },
  { id: 'lm_spire_ne3', kind: 'tiered_spire', x: 164, z: -112, rotY: 2.9, scale: 1.3 },
  { id: 'lm_spire_ne4', kind: 'tiered_spire', x: 96, z: -164, rotY: 4.5, scale: 1.2 },
  { id: 'lm_spire_ne5', kind: 'tiered_spire', x: 192, z: -42, rotY: 0.8, scale: 1.25 },
  // SE Terraced Spire Valley spires (flanking winding lush canyon corridors)
  { id: 'lm_spire_se1', kind: 'tiered_spire', x: 64, z: 26, rotY: 1.1, scale: 1.12 },
  { id: 'lm_spire_se2', kind: 'tiered_spire', x: 108, z: 86, rotY: 2.4, scale: 1.28 },
  { id: 'lm_spire_se3', kind: 'tiered_spire', x: 138, z: 18, rotY: 3.9, scale: 1.22 },
  { id: 'lm_spire_se4', kind: 'tiered_spire', x: 192, z: 128, rotY: 5.2, scale: 1.32 },
  { id: 'lm_spire_se5', kind: 'tiered_spire', x: 52, z: 132, rotY: 0.5, scale: 1.18 },
  // NW Obsidian Spire Valley spires (towering volcanic shelves framing misty pine corridors)
  { id: 'lm_spire_nw1', kind: 'tiered_spire', x: -56, z: -56, rotY: 0.9, scale: 1.15 },
  { id: 'lm_spire_nw2', kind: 'tiered_spire', x: -116, z: -50, rotY: 2.1, scale: 1.25 },
  { id: 'lm_spire_nw3', kind: 'tiered_spire', x: -158, z: -98, rotY: 3.6, scale: 1.32 },
  { id: 'lm_spire_nw4', kind: 'tiered_spire', x: -86, z: -168, rotY: 4.8, scale: 1.24 },
  // SW Valley-Rim Titan Spires (mossy spire shelves with crown trees overlooking Crimson Bamboo Valley)
  { id: 'lm_spire_sw1', kind: 'tiered_spire', x: -54, z: 92, rotY: 1.5, scale: 1.18 },
  { id: 'lm_spire_sw2', kind: 'tiered_spire', x: -136, z: 162, rotY: 3.2, scale: 1.28 },

  // --- SW Crimson Bamboo Forest Zen Cairn Groves (Stilt-Root Giants + Stacked Stone Cairns) ---
  { id: 'lm_cairn_1', kind: 'crimson_cairn_grove', x: -78, z: 36, rotY: 0.6, scale: 1.05 },
  { id: 'lm_cairn_2', kind: 'crimson_cairn_grove', x: -118, z: 62, rotY: 2.3, scale: 1.15 },
  { id: 'lm_cairn_3', kind: 'crimson_cairn_grove', x: -166, z: 114, rotY: 4.1, scale: 1.12 },
  { id: 'lm_cairn_4', kind: 'crimson_cairn_grove', x: -82, z: 146, rotY: 1.2, scale: 1.1 },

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

  // Giant Translucent Cryo / Sekiguchi Crystal Spires (SW Crimson Gorge & Anomaly zones)
  { id: 'lm_crystal_1', kind: 'crystal_spire', x: -78, z: 68, rotY: 0.4, scale: 1.05 },
  { id: 'lm_crystal_2', kind: 'crystal_spire', x: -146, z: 54, rotY: -1.1, scale: 1.25 },
  { id: 'lm_crystal_3', kind: 'crystal_spire', x: -174, z: 184, rotY: 0.85, scale: 1.35 },
  { id: 'lm_crystal_4', kind: 'crystal_spire', x: -96, z: 178, rotY: 2.2, scale: 1.2 },
  { id: 'lm_crystal_5', kind: 'crystal_spire', x: 112, z: -186, rotY: -0.5, scale: 1.15 },

  // Sculpted Layered Ochre Sandstone Mesa Buttes (SE Amber Spire Valleys)
  { id: 'lm_mesa_1', kind: 'mesa_butte', x: 72, z: 86, rotY: 0.25, scale: 1.05 },
  { id: 'lm_mesa_2', kind: 'mesa_butte', x: 144, z: 52, rotY: 1.1, scale: 1.2 },
  { id: 'lm_mesa_3', kind: 'mesa_butte', x: 204, z: 96, rotY: -0.6, scale: 1.35 },
  { id: 'lm_mesa_4', kind: 'mesa_butte', x: 136, z: 196, rotY: 2.0, scale: 1.25 },
  { id: 'lm_mesa_5', kind: 'mesa_butte', x: 54, z: 162, rotY: -1.3, scale: 1.1 },

  // --- Blighted Gas Marsh Towering Bulbous Pod Trees (Stilt-Root Dark Spore-Sac Giants) ---
  { id: 'lm_swamp_pod_1', kind: 'swamp_pod_tree', x: 256, z: 18, rotY: 0.4, scale: 1.12 },
  { id: 'lm_swamp_pod_2', kind: 'swamp_pod_tree', x: 294, z: 132, rotY: 1.8, scale: 1.22 },
  { id: 'lm_swamp_pod_3', kind: 'swamp_pod_tree', x: 332, z: -26, rotY: 2.9, scale: 1.18 },
  { id: 'lm_swamp_pod_4', kind: 'swamp_pod_tree', x: 382, z: 14, rotY: 0.7, scale: 1.28 },
  { id: 'lm_swamp_pod_5', kind: 'swamp_pod_tree', x: 422, z: 82, rotY: 4.1, scale: 1.15 },
  { id: 'lm_swamp_pod_6', kind: 'swamp_pod_tree', x: 368, z: 148, rotY: 5.0, scale: 1.2 },
  { id: 'lm_swamp_pod_7', kind: 'swamp_pod_tree', x: 274, z: -42, rotY: 1.2, scale: 1.08 },
  { id: 'lm_swamp_pod_8', kind: 'swamp_pod_tree', x: 438, z: 18, rotY: 3.4, scale: 1.16 },
];

/**
 * 16 Pitted Stone Toxic Gas Spires scattered across the mid-map Blighted Gas Marsh biome.
 * Approaching within `triggerRadius` erupts dense yellow-green corrosive gas clouds (`gasRadius`)
 * that deal `damagePerSec` unless filtered by an equipped Gas Mask (`eq_gasmask`) or Hazard Suit.
 */
export const TOXIC_SPIRES: ToxicSpireDef[] = [
  // Western marsh approach (first spires encountered heading East from spawn)
  { id: 'spire_marsh_01', x: 248, z: 54, rotY: 0.4, scale: 1.05, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_02', x: 268, z: 96, rotY: 1.9, scale: 1.18, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_03', x: 278, z: 6, rotY: 2.7, scale: 0.96, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_04', x: 292, z: 58, rotY: 4.2, scale: 1.24, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 9 },
  // Central toxic marsh heart (clustered among dark mirror pools & mudbanks)
  { id: 'spire_marsh_05', x: 318, z: 24, rotY: 0.8, scale: 1.12, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_06', x: 326, z: 86, rotY: 3.5, scale: 1.32, triggerRadius: 18, gasRadius: 14.5, damagePerSec: 10 },
  { id: 'spire_marsh_07', x: 344, z: 52, rotY: 1.3, scale: 1.26, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  { id: 'spire_marsh_08', x: 356, z: 112, rotY: 5.1, scale: 1.04, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_09', x: 362, z: -12, rotY: 2.1, scale: 1.15, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_10', x: 378, z: 68, rotY: 0.2, scale: 1.28, triggerRadius: 18, gasRadius: 14.0, damagePerSec: 10 },
  // Outer eastern & southern marsh flats
  { id: 'spire_marsh_11', x: 398, z: 32, rotY: 3.9, scale: 1.08, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_12', x: 412, z: 104, rotY: 1.6, scale: 1.22, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_13', x: 432, z: 58, rotY: 4.8, scale: 1.14, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_14', x: 314, z: 146, rotY: 2.4, scale: 1.02, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_15', x: 302, z: -36, rotY: 5.6, scale: 1.1, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
  { id: 'spire_marsh_16', x: 394, z: -28, rotY: 0.9, scale: 1.06, triggerRadius: 17, gasRadius: 13.5, damagePerSec: 9 },
];

/**
 * Large architectural landmarks of the slightly destroyed Northern UESC Forward Base (`uesc_base`):
 * - Hero ~60m canted Spire with cantilevered Signal Orange gantry pod, teal base tarps & upper buoy mast
 * - Damaged overhead gantry boom (`371`) with sagging black festoon cables & toppled orange barriers
 * - Elevated Signal Orange modular Command Block (`2 // DRN STN`) & breached logistics hangar
 * - Overhead orange utility conduit viaducts & pressurized NuCaloric white tank skids (`751`)
 */
export const UESC_STRUCTURES: UescStructureDef[] = (
  [
    // Hero central ~66m canted brutalist UESC Spire + interconnected overgrown corridor/annex complex!
    { id: 'uesc_hero_spire', kind: 'uesc_tall_spire', x: 0, z: -388, rotY: 0, scale: 1.0, code: 'B-07' },
    // Western damaged overhead gantry crane boom with sagging festoon cables & knocked-over orange monoliths
    { id: 'uesc_gantry_west', kind: 'uesc_gantry_boom', x: -36, z: -336, rotY: 0.24, scale: 1.0, code: '371', damaged: true },
    // Eastern elevated Signal Orange DRN STN / NuCaloric multi-level catwalk & lower-yard complex!
    { id: 'uesc_cmd_east', kind: 'uesc_command_block', x: 62, z: -344, rotY: 0, scale: 1.0, code: '2', damaged: true },
    // Far-west breached UESC logistics bay with diagonal black/white stripe bulkhead & teal tarps
    { id: 'uesc_hangar_nw', kind: 'uesc_hangar_ruin', x: -60, z: -380, rotY: 0.34, scale: 1.0, code: 'K-04', damaged: true },
    // Elevated orange utility conduit viaduct linking the West Crane Bay into the Central Spire Complex
    { id: 'uesc_conduit_w', kind: 'uesc_conduit_bridge', x: -44, z: -360, rotY: 0.08, scale: 1.0, code: 'G' },
    // NuCaloric pressurized white cylindrical tank skids on elevated orange steel decks
    { id: 'uesc_tank_se', kind: 'uesc_tank_skid', x: 18, z: -312, rotY: -0.22, scale: 1.0, code: '751' },
    { id: 'uesc_tank_w', kind: 'uesc_tank_skid', x: -44, z: -392, rotY: 0.72, scale: 0.92, code: '418' },
  ] as UescStructureDef[]
).map((s) => ({ ...s, x: s.x + UESC_SHIFT_X, z: s.z + UESC_SHIFT_Z }));

/**
 * Colorful Marathon-palette UESC shipping containers & cargo modules tightly packed inside the
 * compact jagged compound footprint (plus 2 wrecked units tumbled off the broken slab edges into dirt).
 */
export const UESC_CONTAINERS: UescContainerDef[] = (
  [
    // --- Southern Loading Bay Staging Yard (beneath the paired grey cargo-lift columns!) ---
    { id: 'uc_s1', x: -16, z: -306, y: 0, rotY: 0.04, length: 6.8, width: 2.8, height: 2.85, color: 'orange', code: 'C-14', subcode: 'UESC FREIGHT' },
    { id: 'uc_s2', x: -16, z: -306, y: 2.85, rotY: -0.06, length: 6.0, width: 2.75, height: 2.7, color: 'white', code: '157', subcode: 'NUCALORIC' },
    { id: 'uc_s3', x: -15, z: -318, y: 0, rotY: -0.22, length: 6.2, width: 2.8, height: 2.85, color: 'carbon', code: 'U-88', subcode: 'ARMORY', tiltZ: 0.12, damaged: true },
    { id: 'uc_s4', x: -34, z: -320, y: 0, rotY: 0.14, length: 6.6, width: 2.8, height: 2.85, color: 'teal', code: 'N-09', subcode: 'CRYO' },
    { id: 'uc_s5', x: -44, z: -324, y: 0, rotY: 1.48, length: 6.8, width: 2.85, height: 2.85, color: 'cobalt', code: 'T-22', subcode: 'TRAXUS' },
    { id: 'uc_s6', x: -44, z: -324, y: 2.85, rotY: 1.54, length: 5.8, width: 2.75, height: 2.7, color: 'orange', code: '371', subcode: 'HEAVY' },

    // --- South-East Approach Yard (framing the 751 Tank Skid & DRN South Stairs) ---
    { id: 'uc_se1', x: 26, z: -302, y: 0, rotY: -0.08, length: 6.6, width: 2.8, height: 2.85, color: 'teal', code: 'H-04', subcode: 'HYDRO' },
    { id: 'uc_se2', x: 46, z: -314, y: 0, rotY: -0.1, length: 6.6, width: 2.8, height: 2.85, color: 'orange', code: 'M-19', subcode: 'UESC' },
    { id: 'uc_se3', x: 46, z: -314, y: 2.85, rotY: 0.04, length: 5.8, width: 2.75, height: 2.7, color: 'cobalt', code: 'B-02', subcode: 'LOGISTICS' },
    { id: 'uc_se4', x: 12, z: -302, y: 0, rotY: 0.42, length: 3.4, width: 2.4, height: 2.35, color: 'lime', code: 'L-11', subcode: 'SUPPLY' },

    // --- Central Loading Corridor & Cover ---
    { id: 'uc_c1', x: -15, z: -340, y: 0, rotY: 1.52, length: 6.4, width: 2.8, height: 2.85, color: 'orange', code: '07', subcode: 'SECTOR' },
    { id: 'uc_c2', x: 15, z: -332, y: 0, rotY: -1.42, length: 6.2, width: 2.8, height: 2.85, color: 'white', code: '531', subcode: 'MED/BIO' },
    { id: 'uc_c3', x: 20, z: -344, y: 0, rotY: 0.12, length: 6.2, width: 2.8, height: 2.85, color: 'teal', code: 'C-35', subcode: 'COOLANT' },
    { id: 'uc_c4', x: 20, z: -344, y: 2.85, rotY: -0.02, length: 5.4, width: 2.7, height: 2.65, color: 'orange', code: 'A-12', subcode: 'UESC' },
    { id: 'uc_c5', x: -6, z: -324, y: 0, rotY: 0.52, length: 3.4, width: 2.4, height: 2.35, color: 'lime', code: 'E-03', subcode: 'CELLS' },

    // --- Western Crane Yard (under & beside the towering Grey Cargo-Lift Columns!) ---
    { id: 'uc_w1', x: -62, z: -356, y: 0, rotY: 0.12, length: 6.8, width: 2.85, height: 2.85, color: 'orange', code: 'W-01', subcode: 'CRANE' },
    { id: 'uc_w2', x: -62, z: -356, y: 2.85, rotY: 0.18, length: 5.8, width: 2.75, height: 2.7, color: 'carbon', code: 'K-90', subcode: 'UESC' },
    { id: 'uc_w3', x: -68, z: -366, y: 0, rotY: 0.34, length: 6.4, width: 2.8, height: 2.85, color: 'cobalt', code: 'F-44', subcode: 'FREIGHT', tiltZ: -0.15, damaged: true },
    { id: 'uc_w4', x: -34, z: -382, y: 0, rotY: 1.5, length: 6.4, width: 2.8, height: 2.85, color: 'white', code: '204', subcode: 'NUCALORIC' },

    // --- Northern & Eastern Tight Perimeter Stacks ---
    { id: 'uc_n1', x: -24, z: -414, y: 0, rotY: 0.1, length: 6.6, width: 2.8, height: 2.85, color: 'carbon', code: 'S-01', subcode: 'SPIRE OPS' },
    { id: 'uc_n2', x: 24, z: -414, y: 0, rotY: -0.14, length: 6.6, width: 2.8, height: 2.85, color: 'teal', code: 'S-05', subcode: 'TELEMETRY' },
    { id: 'uc_n3', x: 2, z: -418, y: 0, rotY: 0.25, length: 3.6, width: 2.4, height: 2.35, color: 'lime', code: 'L-07', subcode: 'BEACON' },

    // --- Wrecked Containers Tumbled Off the Ruined Concrete Edges Into Surrounding Mud/Dirt (Image 1!) ---
    { id: 'uc_wreck_sw', x: -42, z: -302, y: 0, rotY: 0.65, length: 6.2, width: 2.8, height: 2.85, color: 'crimson', code: 'R-05', subcode: 'DERELICT', tiltX: 0.18, tiltZ: -0.16, damaged: true },
    { id: 'uc_wreck_se', x: 42, z: -296, y: 0, rotY: -0.78, length: 6.0, width: 2.8, height: 2.85, color: 'carbon', code: 'S-77', subcode: 'WRECK', tiltX: -0.14, tiltZ: 0.2, damaged: true },
  ] as UescContainerDef[]
).map((c) => ({ ...c, x: c.x + UESC_SHIFT_X, z: c.z + UESC_SHIFT_Z }));

/**
 * Surviving breached brutalist blast-wall fragments hugging key edges of the shrunken asymmetric compound
 * (replacing the old uniform square perimeter box so the ruined concrete edges feel organic & shattered).
 */
export const UESC_PERIMETER_WALLS: UescPerimeterWallDef[] = (
  [
    // Breached concrete wall stubs flanking the Southern Loading Finger & SW corner
    { id: 'uw_sw1', x: -38, z: -314, rotY: 0.14, length: 18, height: 3.8, breached: true },
    { id: 'uw_w1', x: -74, z: -378, rotY: Math.PI / 2 - 0.08, length: 24, height: 4.0, breached: true },
    // Rear northern broken retaining blast walls behind Spire Annexes
    { id: 'uw_n1', x: -24, z: -420, rotY: 0.06, length: 20, height: 3.8 },
    { id: 'uw_n2', x: 24, z: -419, rotY: -0.1, length: 18, height: 3.8, breached: true },
    // Eastern surviving retaining wall fragment behind DRN STN
    { id: 'uw_e1', x: 93, z: -336, rotY: Math.PI / 2, length: 26, height: 4.0 },
  ] as UescPerimeterWallDef[]
).map((w) => ({ ...w, x: w.x + UESC_SHIFT_X, z: w.z + UESC_SHIFT_Z }));

/**
 * Towering Matte-Grey Cantilevered Cargo-Lift Column Poles / Overhead Hoist Rails (Image 2 & Image 1 right!).
 * Arranged in rhythmic loading-bay rows framing sightlines up toward the Central Spire, including a mid-air
 * suspended cargo container and damaged/bent crane arms.
 */
export const UESC_CARGO_LIFT_POLES: UescCargoLiftPoleDef[] = (
  [
    // Southern Loading Bay Colonnade (framing the main entry finger looking North toward the Spire!)
    { id: 'clp_s_w1', x: -20, z: -302, rotY: 0, height: 9.8, armLength: 10.5 },
    { id: 'clp_s_w2', x: -20, z: -315, rotY: 0, height: 9.8, armLength: 10.5, suspendedContainer: { color: 'orange', code: 'C-88' } },
    { id: 'clp_s_w3', x: -20, z: -328, rotY: 0, height: 9.8, armLength: 10.5 },
    { id: 'clp_s_e1', x: 22, z: -304, rotY: Math.PI, height: 9.8, armLength: 10.5 },
    { id: 'clp_s_e2', x: 22, z: -324, rotY: Math.PI, height: 9.8, armLength: 10.5 },

    // Western Freight Crane Colonnade (looking ENE up through twin grey arms straight at the Central Spire — Image 2!)
    { id: 'clp_w_1', x: -50, z: -374, rotY: 0.25, height: 10.6, armLength: 12.2 },
    { id: 'clp_w_2', x: -46, z: -362, rotY: 0.25, height: 10.6, armLength: 12.2 },
    { id: 'clp_w_3', x: -42, z: -350, rotY: 0.25, height: 10.6, armLength: 12.2, suspendedContainer: { color: 'teal', code: 'H-19' } },
    // Damaged/bent grey lift column leaning sharply onto the shattered western apron edge (Image 1 right!)
    { id: 'clp_w_dmg', x: -68, z: -362, rotY: -0.35, height: 9.2, armLength: 11.4, damaged: true },
    { id: 'clp_sw_dmg', x: -48, z: -324, rotY: -0.6, height: 9.0, armLength: 10.4, damaged: true },

    // Northern Ruined Apron Transfer Hoists overhanging the jagged northern drop-off
    { id: 'clp_n_w', x: -28, z: -414, rotY: -Math.PI * 0.42, height: 10.0, armLength: 11.0 },
    { id: 'clp_n_e', x: 28, z: -412, rotY: -Math.PI * 0.58, height: 10.0, armLength: 11.0, damaged: true },
  ] as UescCargoLiftPoleDef[]
).map((p) => ({ ...p, x: p.x + UESC_SHIFT_X, z: p.z + UESC_SHIFT_Z }));

/**
 * Fractured, tilted concrete approach ramps & snapped slab tongues jutting from the destroyed
 * compound edges down into the dark muddy earth (Image 1 bottom-left & bottom-right!).
 */
export const UESC_BROKEN_RAMPS: UescBrokenRampDef[] = (
  [
    { id: 'ubr_south_main', x: 2, z: -291, rotY: 0, width: 16.5, length: 12.0, style: 'striped', label: 'S-07' },
    { id: 'ubr_sw_pier', x: -34, z: -308, rotY: 0.62, width: 11.5, length: 12.5, style: 'cracked', label: 'W-2' },
    { id: 'ubr_se_chevron', x: 40, z: -305, rotY: -0.52, width: 10.5, length: 11.0, style: 'chevron', label: 'E-4' },
    { id: 'ubr_west_edge', x: -79, z: -374, rotY: Math.PI * 0.52, width: 12.0, length: 10.5, style: 'cracked' },
    { id: 'ubr_north_tongue', x: -2, z: -425, rotY: Math.PI + 0.14, width: 13.0, length: 11.0, style: 'striped', label: 'N-01' },
    { id: 'ubr_ne_bay', x: 66, z: -380, rotY: Math.PI - 0.45, width: 10.5, length: 10.0, style: 'chevron' },
  ] as UescBrokenRampDef[]
).map((r) => ({ ...r, x: r.x + UESC_SHIFT_X, z: r.z + UESC_SHIFT_Z }));

/** Twin vertical red distress smoke plumes rising from damaged UESC compound deck vents (Image 3). */
export const UESC_SMOKE_FLARES: UescSmokeFlareDef[] = (
  [
    { id: 'uf_red_1', x: 15, z: -352, color: 'crimson' },
    { id: 'uf_red_2', x: 24, z: -358, color: 'crimson' },
  ] as UescSmokeFlareDef[]
).map((f) => ({ ...f, x: f.x + UESC_SHIFT_X, z: f.z + UESC_SHIFT_Z }));

/**
 * 12 Colossal Ancient Titan Trees (40–54m tall, 32–46m wide canopies, mossy flared buttresses,
 * ochre bracket shelf fungi & twisting curled upper boughs) anchoring the Southern Titan Forest
 * and crowning its elevated outer cliff bluffs (Satisfactory Titan Forest reference!).
 */
export const TITAN_COLOSSUS_TREES: TitanColossusTreeDef[] = [
  // Inner lush mossy forest glade giants (visible right from the northern approach near spawn!)
  { id: 'tc_01', x: -34, z: 162, rotY: 0.4, scale: 1.05, canopyTone: 'emerald' },
  { id: 'tc_02', x: 18, z: 186, rotY: 1.7, scale: 1.12, canopyTone: 'sunlit' },
  { id: 'tc_03', x: -58, z: 204, rotY: 2.9, scale: 1.18, canopyTone: 'sage' },
  { id: 'tc_04', x: -6, z: 228, rotY: 4.1, scale: 1.24, canopyTone: 'emerald' },
  { id: 'tc_05', x: 46, z: 224, rotY: 5.2, scale: 1.08, canopyTone: 'sage' },
  { id: 'tc_06', x: -68, z: 256, rotY: 0.9, scale: 1.15, canopyTone: 'sunlit' },
  { id: 'tc_07', x: 12, z: 274, rotY: 2.3, scale: 1.2, canopyTone: 'emerald' },
  // Outer elevated cliff-bluff colossi crowning the dramatic grassy rock plateaus (Image 4!)
  { id: 'tc_cliff_w', x: -116, z: 238, rotY: 1.2, scale: 1.1, canopyTone: 'sage' },
  { id: 'tc_cliff_sw', x: -86, z: 316, rotY: 3.4, scale: 1.16, canopyTone: 'sunlit' },
  { id: 'tc_cliff_s1', x: -24, z: 334, rotY: 4.8, scale: 1.22, canopyTone: 'sage' },
  { id: 'tc_cliff_s2', x: 34, z: 326, rotY: 0.6, scale: 1.14, canopyTone: 'sunlit' },
  { id: 'tc_cliff_e', x: 88, z: 276, rotY: 2.1, scale: 1.1, canopyTone: 'emerald' },
];

/**
 * 16 Towering Monolithic Limestone, Olive-Slate & Dark-Charcoal Cliff Pillars:
 * - 4 iconic standalone cliff-front crag pillars standing dramatically in front of the sheer ~55m Spawn-facing escarpment wall!
 * - 12 high-altitude Maze Canyon & escarpment skyline monoliths rising out of the elevated Western Highland!
 */
export const CLIFF_MONOLITHS: CliffMonolithDef[] = [
  // 4 Hero Standalone Cliff-Front Monolith Crags jutting out in front of the sheer 55m Spawn-facing escarpment (Reference Image 2 right!)
  { id: 'cm_front_1', x: -214, z: -32, rotY: 0.35, width: 10.5, depth: 9.2, height: 32, tone: 'charcoal' },
  { id: 'cm_front_2', x: -236, z: 74, rotY: -0.42, width: 11.2, depth: 9.8, height: 38, tone: 'olive_slate' },
  { id: 'cm_front_3', x: -206, z: 148, rotY: 0.85, width: 10.8, depth: 9.4, height: 34, tone: 'charcoal' },
  { id: 'cm_front_4', x: -188, z: 268, rotY: -0.65, width: 11.6, depth: 10.2, height: 40, tone: 'charcoal' },
  // High-Altitude Maze Canyon interior monolith pillars (rising from the ~25m elevated canyon floor, flanking the skybridges!)
  { id: 'cm_hero_1', x: -365, z: -28, rotY: 0.22, width: 7.8, depth: 6.8, height: 36, tone: 'limestone' },
  { id: 'cm_hero_2', x: -348, z: -50, rotY: 0.85, width: 7.2, depth: 6.4, height: 40, tone: 'olive_slate' },
  { id: 'cm_hero_3', x: -396, z: -46, rotY: -0.45, width: 8.0, depth: 7.0, height: 42, tone: 'limestone' },
  { id: 'cm_hero_4', x: -332, z: -18, rotY: 1.25, width: 7.0, depth: 6.2, height: 34, tone: 'olive_slate' },
  // Highland Waterfall Amphitheater towering dark-charcoal flanking cliff bastions
  { id: 'cm_wf_north', x: -436, z: -42, rotY: 0.3, width: 11.5, depth: 10.0, height: 42, tone: 'charcoal' },
  { id: 'cm_wf_south', x: -438, z: -2, rotY: -0.22, width: 12.0, depth: 10.5, height: 40, tone: 'charcoal' },
  { id: 'cm_wf_outer', x: -408, z: -56, rotY: 0.65, width: 8.4, depth: 7.6, height: 36, tone: 'charcoal' },
  // North & South Highland plateau sentinel crags
  { id: 'cm_north_1', x: -354, z: -84, rotY: 0.4, width: 7.2, depth: 6.6, height: 36, tone: 'limestone' },
  { id: 'cm_north_2', x: -386, z: -98, rotY: 1.1, width: 7.6, depth: 6.8, height: 38, tone: 'olive_slate' },
  { id: 'cm_south_1', x: -362, z: 12, rotY: -0.6, width: 7.4, depth: 6.6, height: 34, tone: 'limestone' },
  { id: 'cm_south_2', x: -312, z: 68, rotY: 0.9, width: 8.6, depth: 7.6, height: 22, tone: 'olive_slate' },
  { id: 'cm_south_3', x: -392, z: 54, rotY: 2.1, width: 9.2, depth: 8.2, height: 24, tone: 'charcoal' },
];

/**
 * 5 Walkable Natural Weathered-Limestone Stone Canyon Skybridges anchored flush between opposing
 * elevated Western Highland Maze Canyon rims (~62–64m plateaus spanning ~39m over the ~24.5m canyon floor!).
 */
export const CLIFF_BRIDGES: CliffBridgeDef[] = [
  // 1. Hero central Maze Canyon natural stone skybridge spanning diagonally SW (-368,-4) to NE (-336,-50) across the central chasm!
  { id: 'cb_central_1', x: -352.0, z: -27.0, rotY: 0.963, length: 56.0, width: 5.6, deckY: 63.85, thickness: 3.4 },
  // 2. Western Gorge skybridge spanning NNW (-389,-71) to SSE (-374,-2) overlooking the Grand West Waterfall Amphitheater
  { id: 'cb_central_2', x: -381.5, z: -36.5, rotY: -1.3568, length: 70.6, width: 5.4, deckY: 63.0, thickness: 3.6 },
  // 3. North Gorge natural stone span crossing E-W across Canyon B from (-389,-75) to (-345,-75) facing the North Gorge Waterfall
  { id: 'cb_north_1', x: -367.0, z: -75.0, rotY: 0.0, length: 44.0, width: 5.2, deckY: 63.0, thickness: 3.2 },
  // 4. South Canyon natural stone span crossing E-W across Canyon B from (-366,4) to (-319,4)
  { id: 'cb_south_1', x: -342.5, z: 4.0, rotY: 0.0, length: 47.0, width: 5.2, deckY: 63.85, thickness: 3.2 },
  // 5. Eastern Highland canyon rim skybridge crossing N-S across East Canyon A from (-320,-47) to (-320,2)
  { id: 'cb_east_1', x: -320.0, z: -22.5, rotY: -Math.PI * 0.5, length: 49.0, width: 5.4, deckY: 63.85, thickness: 3.2 },
];

/**
 * 4 Roaring Multi-Tier Waterfalls:
 * - 2 MASSIVE ~52–54m Spawn-facing Escarpment Waterfalls plunging straight down the sheer Western Highland cliff wall into lowland plunge pools (Reference Images 2 & 3!)
 * - 2 High-Altitude Maze Canyon Cascades pouring off the ~60m western highland massif into elevated 24.5m turquoise canyon pools!
 */
export const CLIFF_WATERFALLS: CliffWaterfallDef[] = [
  // 1. Hero 54m Spawn-Facing North Escarpment Waterfall pouring East off the sheer Western Highland cliff rim into a misty lowland pool (Reference Image 2 & 3!)
  {
    id: 'wf_escarpment_north',
    x: -237,
    z: -62,
    rotY: Math.PI * 0.5,
    topY: 53.5,
    midShelfY: 27.5,
    bottomY: 0.55,
    width: 17.5,
    outReach: 16.0,
    poolX: -212,
    poolZ: -62,
    poolRx: 17.0,
    poolRz: 14.5,
  },
  // 2. Hero 52m Red Forest Escarpment Waterfall plunging East off the elevated Red Forest rim directly into the lowland Red Bamboo Crimson River pool!
  {
    id: 'wf_escarpment_red',
    x: -230,
    z: 214,
    rotY: Math.PI * 0.5,
    topY: 52.0,
    midShelfY: 26.5,
    bottomY: 0.78,
    width: 16.5,
    outReach: 16.0,
    poolX: -204,
    poolZ: 214,
    poolRx: 16.5,
    poolRz: 14.0,
  },
  // 3. Elevated Grand West Multi-Tier Waterfall pouring East inside the High-Altitude Maze Canyon (60m -> 24.5m pool!)
  {
    id: 'wf_grand_west',
    x: -438,
    z: -21,
    rotY: Math.PI * 0.5,
    topY: 60.0,
    midShelfY: 42.0,
    bottomY: 24.5,
    width: 17.0,
    outReach: 11.5,
    poolX: -412,
    poolZ: -21,
    poolRx: 16.0,
    poolRz: 13.5,
  },
  // 4. Elevated Northern Gorge Waterfall pouring South inside the High-Altitude Maze Canyon (56m -> 24.5m pool!)
  {
    id: 'wf_north_gorge',
    x: -368,
    z: -118,
    rotY: 0,
    topY: 56.0,
    midShelfY: 40.0,
    bottomY: 24.5,
    width: 13.0,
    outReach: 10.0,
    poolX: -368,
    poolZ: -95,
    poolRx: 12.5,
    poolRz: 9.5,
  },
];

/** Returns true if world (x, z) lies inside any Western Highland waterfall plunge pool. */
export function isPointInCliffPool(x: number, z: number, margin = 0): boolean {
  if (x < -460 || x > -170 || z < -150 || z > 250) return false;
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
  return 49 + 6 * Math.sin(ang * 2 + 0.45) + 4 * Math.cos(ang * 3 - 0.75) + 2.5 * Math.sin(ang * 5 + 1.2);
}

/** Returns true if world (x, z) lies inside the submerged central Blue Crater Lake water basin. */
export function isPointInBlueCraterLake(x: number, z: number, margin = 0): boolean {
  const dx = x - BLUE_CRATER_CENTER_X;
  const dz = z - BLUE_CRATER_CENTER_Z;
  const distSq = dx * dx + dz * dz;
  const maxR = 78 + margin;
  if (distSq > maxR * maxR) return false;
  const dist = Math.sqrt(distSq);
  const lakeR = getBlueCraterLakeRadius(Math.atan2(dz, dx)) + margin;
  // Keep emergent circular crater shoal island at (-569, -23) dry land!
  if (Math.hypot(x - (BLUE_CRATER_CENTER_X + 16), z - (BLUE_CRATER_CENTER_Z + 12)) < 11.5 - margin) {
    return false;
  }
  return dist < lakeR;
}

/**
 * 19 Raised Cantilevered Sedimentary Shale Platforms & Eroded Mushroom-Shale Skyline Towers
 * ringing the deep sunken Blue Crater Lake (water @ 14m) and seamlessly connecting into the
 * ~38m Western Cliff Massif of Cascade Maze Cliffs (Images 1 & 2!).
 */
export const CRATER_SHALE_PLATFORMS: CraterShalePlatformDef[] = [
  // Hero Eastern & Northeastern cantilevered shale overlooks jutting out from the Cliffs highland over the sunken lake (Image 2 left!)
  { id: 'csp_e_overlook', x: -522, z: -64, rotY: 0.45, rx: 16.5, rz: 11.5, topY: 31.0, tiers: 3 },
  { id: 'csp_e_cantilever', x: -514, z: -28, rotY: 0.12, rx: 15.5, rz: 10.5, topY: 28.5, tiers: 3 },
  { id: 'csp_se_ledge', x: -528, z: 10, rotY: -0.42, rx: 15.0, rz: 10.8, topY: 26.8, tiers: 2 },
  // Upper Eastern Dried-Coral Highland Shale Shelves bridging seamlessly to the 38m Cliffs plateau (Image 1 foreground!)
  { id: 'csp_high_e1', x: -494, z: -56, rotY: 0.62, rx: 14.5, rz: 10.0, topY: 37.2, tiers: 2 },
  { id: 'csp_high_e2', x: -486, z: -12, rotY: 0.18, rx: 15.0, rz: 10.5, topY: 38.4, tiers: 2 },
  { id: 'csp_high_se1', x: -502, z: 30, rotY: -0.35, rx: 14.0, rz: 9.8, topY: 35.8, tiers: 2 },
  // Northern stepped shale shelves stepping down toward the pale sandy beach
  { id: 'csp_n_low', x: -564, z: -98, rotY: 1.05, rx: 14.0, rz: 9.8, topY: 22.8, tiers: 2 },
  { id: 'csp_n_high', x: -592, z: -116, rotY: 0.3, rx: 16.0, rz: 11.2, topY: 33.5, tiers: 3 },
  { id: 'csp_nw_shelf', x: -638, z: -86, rotY: -0.58, rx: 16.5, rz: 11.0, topY: 32.0, tiers: 3 },
  // Far Western towering stacked shale bluffs overhanging the deep sapphire lake (Image 2 right!)
  { id: 'csp_w_high', x: -658, z: -42, rotY: -0.15, rx: 17.5, rz: 12.0, topY: 36.8, tiers: 3 },
  { id: 'csp_w_mid', x: -646, z: -8, rotY: 0.25, rx: 14.0, rz: 9.5, topY: 25.5, tiers: 2 },
  { id: 'csp_sw_bluff', x: -640, z: 24, rotY: 0.72, rx: 16.5, rz: 11.5, topY: 34.5, tiers: 3 },
  // Southern terraced rim shelves
  { id: 'csp_s_mid', x: -590, z: 38, rotY: 0.1, rx: 15.0, rz: 10.2, topY: 26.2, tiers: 2 },
  { id: 'csp_s_high', x: -556, z: 48, rotY: -0.28, rx: 15.5, rz: 10.8, topY: 33.8, tiers: 3 },
  // Iconic Eroded Mushroom-Shale Skyline Tables crowning the far rim & lake horizon (Image 1 background!)
  { id: 'csp_tower_1', x: -628, z: -124, rotY: 0.4, rx: 12.0, rz: 9.2, topY: 43.0, tiers: 2, towerColumn: true },
  { id: 'csp_tower_2', x: -676, z: -74, rotY: 1.1, rx: 13.0, rz: 10.0, topY: 45.5, tiers: 2, towerColumn: true },
  { id: 'csp_tower_3', x: -668, z: 16, rotY: -0.5, rx: 12.5, rz: 9.6, topY: 44.0, tiers: 2, towerColumn: true },
  { id: 'csp_tower_4', x: -540, z: 66, rotY: 0.85, rx: 11.8, rz: 9.0, topY: 41.5, tiers: 2, towerColumn: true },
  { id: 'csp_tower_5', x: -620, z: -48, rotY: 0.2, rx: 7.2, rz: 5.8, topY: 22.8, tiers: 2, towerColumn: true },
];

/**
 * 18 Colossal Fossilized / Dried Dark-Slate & Violet Branching Coral Monoliths (`8–18m` tall)
 * crowning the elevated shale platforms & dried prehistoric seabed around Blue Crater Lake (Images 1 & 2!).
 */
export const CRATER_CORAL_MONOLITHS: CraterCoralMonolithDef[] = [
  // Hero dried staghorn corals perched right on the Eastern/NE cantilevered shale overlooks (Image 1 & Image 2 left!)
  { id: 'ccm_01', x: -526, z: -68, rotY: 0.4, scale: 1.05, style: 'staghorn', baseYOverride: 30.9 },
  { id: 'ccm_02', x: -516, z: -60, rotY: 2.1, scale: 0.92, style: 'staghorn', baseYOverride: 30.9 },
  { id: 'ccm_03', x: -518, z: -31, rotY: 1.2, scale: 1.15, style: 'staghorn', baseYOverride: 28.4 },
  { id: 'ccm_04', x: -510, z: -24, rotY: 3.4, scale: 0.85, style: 'pillar_cluster', baseYOverride: 28.4 },
  // Upper Eastern dried seabed ancient coral forest bridging from Cascade Maze Cliffs (Image 1 foreground!)
  { id: 'ccm_05', x: -496, z: -54, rotY: 0.85, scale: 1.3, style: 'staghorn', baseYOverride: 37.1 },
  { id: 'ccm_06', x: -484, z: -36, rotY: 2.6, scale: 1.18, style: 'pillar_cluster' },
  { id: 'ccm_07', x: -504, z: -78, rotY: 4.1, scale: 1.22, style: 'staghorn' },
  { id: 'ccm_08', x: -486, z: -10, rotY: 1.7, scale: 1.35, style: 'reef_arch', baseYOverride: 38.3 },
  { id: 'ccm_09', x: -542, z: -92, rotY: 5.2, scale: 1.12, style: 'staghorn' },
  { id: 'ccm_10', x: -590, z: -114, rotY: 0.6, scale: 1.22, style: 'staghorn', baseYOverride: 33.4 },
  // West, NW & South upper crater rim dried reef giants
  { id: 'ccm_11', x: -636, z: -84, rotY: 2.3, scale: 1.18, style: 'staghorn', baseYOverride: 31.9 },
  { id: 'ccm_12', x: -656, z: -40, rotY: 3.8, scale: 1.32, style: 'staghorn', baseYOverride: 36.7 },
  { id: 'ccm_13', x: -644, z: -6, rotY: 1.1, scale: 1.05, style: 'pillar_cluster', baseYOverride: 25.4 },
  { id: 'ccm_14', x: -638, z: 22, rotY: 4.7, scale: 1.26, style: 'reef_arch', baseYOverride: 34.4 },
  { id: 'ccm_15', x: -588, z: 36, rotY: 2.9, scale: 1.16, style: 'staghorn', baseYOverride: 26.1 },
  { id: 'ccm_16', x: -528, z: 12, rotY: 0.3, scale: 1.2, style: 'staghorn', baseYOverride: 26.7 },
  { id: 'ccm_17', x: -502, z: 32, rotY: 5.5, scale: 1.18, style: 'pillar_cluster', baseYOverride: 35.7 },
  { id: 'ccm_18', x: -558, z: 46, rotY: 1.9, scale: 1.12, style: 'pillar_cluster', baseYOverride: 33.7 },
];

/**
 * Winding Lowland Crimson River flowing across the flat Red Bamboo Fields (`cryo_timber`),
 * fed directly by the roaring 52m Red Forest Escarpment Waterfall plunging off the elevated Red Forest plateau!
 */
export const RED_FOREST_RIVER_POINTS: ReadonlyArray<readonly [number, number]> = [
  [-206, 214], // Misty base plunge pool right beneath the 52m Red Forest escarpment waterfall!
  [-192, 198],
  [-176, 178],
  [-160, 154], // Heart of flat Red Bamboo Fields (Image 3!)
  [-146, 130],
  [-130, 108], // Reflective Red Bamboo Fields spring pond
];

/** Fast O(1)-AABB-guarded distance query to the lowland Red Bamboo Fields Crimson River. */
export function getRedRiverInfo(x: number, z: number): { dist: number; t: number; halfWidth: number } {
  if (x > -95 || x < -245 || z < 75 || z > 255) {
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
  // Red Bamboo Fields: just a few natural weathered mossy rock outcrops dotting the flat crimson meadows
  { id: 'rbo_b1', x: -178, z: 144, rotY: 0.4, rx: 5.5, rz: 4.2, height: 3.4, kind: 'bamboo_outcrop' },
  { id: 'rbo_b2', x: -224, z: 174, rotY: 1.2, rx: 6.2, rz: 4.6, height: 3.8, kind: 'bamboo_outcrop' },
  { id: 'rbo_b3', x: -194, z: 222, rotY: -0.6, rx: 5.8, rz: 4.5, height: 3.2, kind: 'bamboo_outcrop' },
  { id: 'rbo_b4', x: -258, z: 196, rotY: 0.85, rx: 6.8, rz: 5.0, height: 4.2, kind: 'bamboo_outcrop' },
  { id: 'rbo_b5', x: -154, z: 198, rotY: 2.1, rx: 5.2, rz: 4.0, height: 2.9, kind: 'bamboo_outcrop' },
  { id: 'rbo_b6', x: -248, z: 260, rotY: -1.1, rx: 6.0, rz: 4.8, height: 3.6, kind: 'bamboo_outcrop' },

  // Crimson Red Forest: towering stone pillars & dramatic overhanging cliff crags flanking the forest floor & plateaus (Images 1 & 2!)
  { id: 'rbo_f1', x: -348, z: 332, rotY: 0.35, rx: 6.8, rz: 5.8, height: 22.0, kind: 'red_cliff_monolith' },
  { id: 'rbo_f2', x: -384, z: 312, rotY: -0.45, rx: 8.5, rz: 6.4, height: 15.5, kind: 'red_cliff_overhang' },
  { id: 'rbo_f3', x: -362, z: 368, rotY: 1.15, rx: 7.4, rz: 6.2, height: 24.5, kind: 'red_cliff_monolith' },
  { id: 'rbo_f4', x: -414, z: 338, rotY: 0.72, rx: 9.2, rz: 6.8, height: 17.0, kind: 'red_cliff_overhang' },
  { id: 'rbo_f5', x: -322, z: 342, rotY: -0.82, rx: 7.6, rz: 5.8, height: 18.5, kind: 'red_cliff_overhang' },
  { id: 'rbo_f6', x: -428, z: 408, rotY: 2.05, rx: 7.2, rz: 6.4, height: 26.0, kind: 'red_cliff_monolith' },
  { id: 'rbo_f7', x: -458, z: 368, rotY: 0.2, rx: 8.8, rz: 6.5, height: 19.0, kind: 'red_cliff_overhang' },
  { id: 'rbo_f8', x: -396, z: 422, rotY: 1.55, rx: 6.6, rz: 5.8, height: 23.0, kind: 'red_cliff_monolith' },
];

/** Center X coordinate of the elongated Jade Lake Forest basin at world Z. */
export function getLakeForestAxisX(z: number): number {
  const dz = z - LAKE_FOREST_CENTER_Z;
  return LAKE_FOREST_CENTER_X + 9 * Math.sin(dz * 0.032) + 4 * Math.cos(dz * 0.055);
}

/** Organic half-width (m) of the elongated Jade Lake Forest water basin at world Z (0 outside dz ∈ [-92, +92]). */
export function getLakeForestHalfWidth(z: number): number {
  const dz = z - LAKE_FOREST_CENTER_Z;
  const endTaper = 1 - smoothstep(66, 94, Math.abs(dz));
  if (endTaper <= 0.001) return 0;
  const baseW = 31 + 7.5 * Math.cos(dz * 0.044 + 0.4) + 4.5 * Math.sin(dz * 0.082);
  return baseW * Math.sqrt(endTaper);
}

/** Returns true if world (x, z) lies inside the submerged Jade Lake Forest water basin. */
export function isPointInLakeForestWater(x: number, z: number, margin = 0): boolean {
  if (Math.abs(z - LAKE_FOREST_CENTER_Z) > 98 + margin || Math.abs(x - LAKE_FOREST_CENTER_X) > 65 + margin) {
    return false;
  }
  const w = getLakeForestHalfWidth(z);
  if (w <= 0.5) return false;
  return Math.abs(x - getLakeForestAxisX(z)) < w + margin;
}

/**
 * 5 Iconic Curved Pale-Stone Sweeping Arch Ribs rising straight out of the Jade Lake water
 * and curving high up onto the towering western cliff ledges (Reference Image left-center!).
 */
export const LAKE_ARCH_RIBS: LakeArchRibDef[] = [
  { id: 'lar_1', baseX: -179, baseZ: 492, topX: -214, topY: 26.5, topZ: 484, radius: 2.35 },
  { id: 'lar_2', baseX: -183, baseZ: 472, topX: -218, topY: 27.5, topZ: 466, radius: 2.15 },
  { id: 'lar_3', baseX: -194, baseZ: 512, topX: -222, topY: 23.0, topZ: 506, radius: 1.85 },
  { id: 'lar_4', baseX: -174, baseZ: 446, topX: -212, topY: 25.0, topZ: 440, radius: 2.05 },
  { id: 'lar_5', baseX: -132, baseZ: 526, topX: -102, topY: 24.0, topZ: 522, radius: 1.9 },
];

/**
 * 2 Tall Slender White-Water Cascades plunging down the steep Western Lake Forest cliff wall
 * directly into the glassy jade lake right beside the sweeping stone arch ribs (Reference Image upper-left!).
 */
export const LAKE_FOREST_WATERFALLS: LakeWaterfallDef[] = [
  { id: 'lwf_1', x: -206, z: 476, rotY: Math.PI * 0.5, topY: 25.5, bottomY: LAKE_FOREST_WATER_Y, width: 4.8 },
  { id: 'lwf_2', x: -204, z: 454, rotY: Math.PI * 0.5, topY: 24.8, bottomY: LAKE_FOREST_WATER_Y, width: 4.4 },
];

/**
 * 8 Eroded Weathered Grey Limestone Rim Pillars & Crags crowning the distant northern, western & eastern
 * Lake Forest cliff horizon (Reference Image skyline!).
 */
export const LAKE_CLIFF_PILLARS: LakeCliffPillarDef[] = [
  { id: 'lcp_1', x: -220, z: 442, rotY: 0.3, rx: 5.5, rz: 4.8, height: 14.5 },
  { id: 'lcp_2', x: -214, z: 422, rotY: 1.1, rx: 5.0, rz: 4.4, height: 16.0 },
  { id: 'lcp_3', x: -196, z: 404, rotY: -0.5, rx: 6.2, rz: 5.2, height: 13.5 },
  { id: 'lcp_4', x: -144, z: 392, rotY: 0.7, rx: 5.8, rz: 4.8, height: 15.0 },
  { id: 'lcp_5', x: -104, z: 416, rotY: -0.9, rx: 5.4, rz: 4.6, height: 14.0 },
  { id: 'lcp_6', x: -96, z: 458, rotY: 0.4, rx: 6.0, rz: 5.0, height: 12.5 },
  { id: 'lcp_7', x: -226, z: 504, rotY: 1.6, rx: 5.6, rz: 5.0, height: 13.0 },
  { id: 'lcp_8', x: -106, z: 518, rotY: -0.3, rx: 5.8, rz: 5.2, height: 14.5 },
];

/**
 * 13 Golden-Sand Tropical Islands, Emerald Jungle Cays & Terraced Coastal Headlands
 * forming the Northeast Spire Coral Coast archipelago leading straight out into the open ocean!
 */
export const COAST_ISLANDS: CoastIslandDef[] = [
  // Hero foreground & mid-archipelago golden sandy spits + lush emerald palm cays (Reference Image!)
  { id: 'ci_01', x: 382, z: -358, rx: 32, rz: 19, rotY: 0.42, peakY: 2.8, kind: 'sand_islet' },
  { id: 'ci_02', x: 432, z: -332, rx: 36, rz: 24, rotY: -0.35, peakY: 3.6, kind: 'jungle_cay' },
  { id: 'ci_03', x: 422, z: -404, rx: 40, rz: 24, rotY: 0.25, peakY: 3.4, kind: 'jungle_cay' },
  { id: 'ci_04', x: 486, z: -368, rx: 34, rz: 20, rotY: -0.52, peakY: 2.9, kind: 'sand_islet' },
  { id: 'ci_05', x: 360, z: -436, rx: 34, rz: 22, rotY: 0.65, peakY: 3.5, kind: 'jungle_cay' },
  { id: 'ci_06', x: 468, z: -454, rx: 38, rz: 22, rotY: -0.18, peakY: 3.2, kind: 'sand_islet' },
  { id: 'ci_07', x: 534, z: -416, rx: 36, rz: 21, rotY: 0.35, peakY: 2.6, kind: 'sand_islet' },
  { id: 'ci_08', x: 520, z: -492, rx: 30, rz: 18, rotY: -0.4, peakY: 2.4, kind: 'sand_islet' },
  { id: 'ci_09', x: 424, z: -502, rx: 34, rz: 22, rotY: 0.5, peakY: 3.4, kind: 'jungle_cay' },
  { id: 'ci_10', x: 568, z: -478, rx: 28, rz: 17, rotY: 0.15, peakY: 2.2, kind: 'sand_islet' },
  // Inland & flanking stepped green-topped coastal cliff headlands framing the bay & Waterfall Arch!
  { id: 'ci_head_w', x: 308, z: -386, rx: 42, rz: 28, rotY: 0.35, peakY: 16.5, kind: 'cliff_headland' },
  { id: 'ci_head_s', x: 416, z: -268, rx: 44, rz: 26, rotY: -0.4, peakY: 14.8, kind: 'cliff_headland' },
  { id: 'ci_head_n', x: 356, z: -512, rx: 46, rz: 28, rotY: 0.25, peakY: 17.2, kind: 'cliff_headland' },
];

/**
 * 10 Mossy Coastal Sea-Stacks & Flared Anvil Rock Spires rising dramatically out of the
 * turquoise Coral Coast shallows & sandy spits (zero alien coral — pure mossy slate spires & emerald tree crowns!).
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
];

/**
 * 30 Sculpted Spire Coast Rock Spires, Flared Anvil Sea-Stacks, Terraced Coastal Monoliths & Mushroom Bluffs
 * filling the entire NW Arm (east of UESC Base) and sweeping SE Coastal Wing surrounding Coral Coast!
 */
export const SPIRE_COAST_PILLARS: SpireCoastPillarDef[] = [
  // --- North-West Spire Arm (x ≈ 105..230, z ≈ -635..-260) ---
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
  { id: 'scp_nw_11', x: 172, z: -292, rotY: 2.4, rx: 8.4, rz: 7.4, height: 29.0, style: 'anvil_stack' },
  { id: 'scp_nw_12', x: 126, z: -268, rotY: -1.1, rx: 8.8, rz: 7.8, height: 33.0, style: 'twin_crag' },

  // --- Central Coastal Bend & Waterfall Arch Flanks (x ≈ 240..395, z ≈ -310..-175) ---
  { id: 'scp_mid_01', x: 262, z: -318, rotY: 0.48, rx: 9.6, rz: 8.4, height: 42.0, style: 'terraced_spire' },
  { id: 'scp_mid_02', x: 294, z: -272, rotY: -0.65, rx: 8.8, rz: 7.6, height: 35.0, style: 'anvil_stack' },
  { id: 'scp_mid_03', x: 358, z: -252, rotY: 1.25, rx: 9.4, rz: 8.2, height: 40.0, style: 'terraced_spire' },
  { id: 'scp_mid_04', x: 314, z: -214, rotY: 2.05, rx: 8.6, rz: 7.5, height: 31.0, style: 'mushroom_bluff' },
  { id: 'scp_mid_05', x: 384, z: -206, rotY: -0.4, rx: 9.8, rz: 8.4, height: 44.0, style: 'twin_crag' },

  // --- Sweeping South-East Spire Wing out to Eastern Rim (x ≈ 410..672, z ≈ -245..-12) ---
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
];

/**
 * 3 Monumental Natural Mossy Coastal Stone Arches framing the Spire Coast NW Arm & SE Wing
 * (complementing the 50m Hero COAST_WATERFALL_ARCH at (332, -312)!).
 */
export const SPIRE_COAST_ARCHES: SpireCoastArchDef[] = [
  // NW Spire Arm roaring 44m Waterfall Arch framing the northern coastal canyon
  { id: 'sca_nw', x: 158, z: -486, rotY: 0.55, archHeight: 44.0, archSpan: 24.0, hasWaterfall: true, waterfallWidth: 8.8 },
  // SE Spire Wing coastal sea-arch overlooking the turquoise Coral Coast bay (Reference Image 3 mid-horizon arch!)
  { id: 'sca_se', x: 522, z: -162, rotY: 0.42, archHeight: 38.0, archSpan: 24.0, hasWaterfall: false },
  // Far-East Spire Canyon natural stone arch near eastern rim
  { id: 'sca_east', x: 628, z: -74, rotY: -0.68, archHeight: 35.0, archSpan: 22.0, hasWaterfall: false },
];

/**
 * 8 Graceful Sweeping Slender Stone Rib-Arches looping overhead between the Spire Coast monoliths
 * (iconic Satisfactory Spire Coast silhouette from Reference Images 2 & 3!).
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
];

/** Angular mask (0..1) opening the far NE mountain rim smoothly into an endless turquoise ocean past r = 750m. */
export function getNeOceanCorridorMask(x: number, z: number): number {
  const distOrigin = Math.hypot(x, z);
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
  if (x < 170 || z > -130) return false;
  if (getBiomeWeights(x, z).coral_coast < 0.25) return false;
  return getTerrainHeight(x, z) < CORAL_COAST_WATER_Y + margin;
}

/**
 * Spatial progression factor across Dune Forest (`dune_forest`):
 * - `0.0` along the Eastern/NE edge touching Spire Coral Coast (wind-swept open sand dunes!)
 * - `1.0` moving inland West/Northwest toward UESC Base (stepped grey rocky hills, cliff ledges & lush mixed forest!)
 */
export function getDuneInlandFactor(x: number, z: number): number {
  // Distance inland away from Coral Coast's inner bay (390, -355):
  // ~155-220m = wide open wind-swept pale sand dunes touching Coral Coast;
  // ~245-320m = stepped grey limestone rocky hills & dense apricot/emerald forest toward UESC Base!
  const coastDist = Math.hypot(x - 390, z + 355);
  return smoothstep(155, 315, coastDist);
}

/**
 * Returns `1.0` inside the winding pale-sand dry-wash channels weaving inland from the coastal dunes
 * between stepped rocky cliff ledges (Reference Image center-left sandy corridors!).
 */
export function getDuneSandWashMask(x: number, z: number): number {
  // Primary wide braided dry wash curving WNW from coastal dunes (305,-235) past (200,-268) toward (120,-282)
  const zWash1 = -242 - (305 - x) * 0.24 + 24 * Math.sin(x * 0.032 + 0.4);
  const d1 = Math.abs(z - zWash1);
  const w1 = 1 - smoothstep(14.5, 28.0, d1);

  // Secondary branching sandy wash sweeping NW from coastal dunes (275,-305) toward UESC Base SE flank (130,-375)
  const zWash2 = -305 - (275 - x) * 0.44 + 18 * Math.cos(x * 0.036 - 0.5);
  const d2 = Math.abs(z - zWash2);
  const w2 = 1 - smoothstep(11.5, 23.0, d2);

  return Math.max(w1, w2);
}

/**
 * 10 Fractured Grey Limestone Cliff Crags & Wind-Carved Dune Rock Outcrops dotting the
 * Sunlit Dune Forest (`dune_forest`) from the coastal sand dunes inland toward UESC Base!
 */
export const DUNE_FOREST_OUTCROPS: DuneForestOutcropDef[] = [
  // Hero square/fractured rocky cliff crags overlooking the sandy dry-wash channels (Reference Image upper-center!)
  { id: 'dfo_1', x: 204, z: -264, rotY: 0.32, rx: 7.5, rz: 6.4, height: 11.5, kind: 'cliff_crag' },
  { id: 'dfo_2', x: 178, z: -318, rotY: -0.48, rx: 8.2, rz: 6.8, height: 13.0, kind: 'cliff_crag' },
  { id: 'dfo_3', x: 158, z: -222, rotY: 1.15, rx: 7.8, rz: 6.2, height: 12.0, kind: 'cliff_crag' },
  { id: 'dfo_4', x: 142, z: -368, rotY: 0.65, rx: 8.5, rz: 7.0, height: 14.5, kind: 'cliff_crag' },
  { id: 'dfo_5', x: 162, z: -385, rotY: -0.82, rx: 7.4, rz: 6.0, height: 11.0, kind: 'cliff_crag' },
  { id: 'dfo_6', x: 188, z: -192, rotY: 0.25, rx: 8.0, rz: 6.5, height: 13.5, kind: 'cliff_crag' },
  // Lower wind-carved rocky outcrops poking out of the coastal sand dunes bordering Coral Coast
  { id: 'dfo_7', x: 286, z: -232, rotY: 0.9, rx: 6.2, rz: 4.8, height: 4.8, kind: 'dune_rock' },
  { id: 'dfo_8', x: 258, z: -268, rotY: -0.35, rx: 6.8, rz: 5.2, height: 5.4, kind: 'dune_rock' },
  { id: 'dfo_9', x: 235, z: -310, rotY: 1.6, rx: 6.4, rz: 5.0, height: 5.0, kind: 'dune_rock' },
  { id: 'dfo_10', x: 264, z: -168, rotY: 0.5, rx: 6.0, rz: 4.6, height: 4.6, kind: 'dune_rock' },
];

/**
 * Spatial mask (0..1) of cracked flat terracotta sandstone rock-bench aprons across the NW Dune Desert.
 * High near rock outcrops and inner overlooks (where boulders, scrub grass, white pods & trumpet palms cluster),
 * zero across the vast open wind-swept barchan sand dune sea!
 */
export function getDesertRockPlateMask(x: number, z: number): number {
  const wave =
    0.5 +
    0.34 * Math.sin(x * 0.017 + 0.8) * Math.cos(z * 0.019 - 0.4) +
    0.22 * Math.cos((x - z) * 0.013 + 1.1);
  // Keep outer-NW central dune sea wide & open while rocky benches frame the inner/mid overlooks & mesas
  const distMid = Math.hypot(x + 440, z + 415);
  const openSeaSuppress = 1 - smoothstep(40, 145, distMid) * 0.0 + (distMid < 120 ? -0.25 : 0);
  return smoothstep(0.56, 0.78, wave + openSeaSuppress);
}

/**
 * 5 Colossal Tiered Terracotta Sandstone Mesas along the outer NW Dune Desert horizon, each crowned with
 * soaring curved thin stone arch-ribs looping high through the dusty desert sky (Reference Image upper-left skyline!).
 */
export const DESERT_MESA_ARCHES: DesertMesaArchDef[] = [
  { id: 'dma_1', x: -538, z: -508, rotY: 0.52, rx: 36, rz: 26, height: 34, archCount: 2 },
  { id: 'dma_2', x: -468, z: -568, rotY: -0.35, rx: 32, rz: 24, height: 38, archCount: 2 },
  { id: 'dma_3', x: -592, z: -422, rotY: 1.05, rx: 34, rz: 26, height: 32, archCount: 2 },
  { id: 'dma_4', x: -378, z: -582, rotY: 0.18, rx: 30, rz: 24, height: 30, archCount: 2 },
  { id: 'dma_5', x: -518, z: -348, rotY: -0.68, rx: 28, rz: 22, height: 27, archCount: 1 },
];

/**
 * 14 Chunky Fractured Terracotta Sandstone Boulder Crags & Cracked Flat Bedrock Slabs dotting the
 * NW Dune Desert (Reference Image foreground & midground!).
 */
export const DESERT_ROCK_OUTCROPS: DesertRockOutcropDef[] = [
  // Hero foreground rocky sandstone ridge overlooking the sweeping open barchan dune sea & distant horizon Arch-Mesas!
  { id: 'dro_1', x: -326, z: -332, rotY: 0.35, rx: 6.4, rz: 5.2, height: 5.8, kind: 'sandstone_crag' },
  { id: 'dro_2', x: -308, z: -348, rotY: -0.52, rx: 5.8, rz: 4.6, height: 4.8, kind: 'sandstone_crag' },
  { id: 'dro_3', x: -344, z: -346, rotY: 1.15, rx: 5.4, rz: 4.4, height: 4.4, kind: 'sandstone_crag' },
  { id: 'dro_4', x: -316, z: -318, rotY: 0.22, rx: 9.5, rz: 7.5, height: 1.5, kind: 'rock_slab' },
  // Mid-desert sandstone crags & flat shelves emerging from the orange sand dunes
  { id: 'dro_5', x: -378, z: -392, rotY: -0.78, rx: 7.2, rz: 5.8, height: 7.4, kind: 'sandstone_crag' },
  { id: 'dro_6', x: -428, z: -342, rotY: 0.62, rx: 6.8, rz: 5.4, height: 6.5, kind: 'sandstone_crag' },
  { id: 'dro_7', x: -268, z: -386, rotY: 1.42, rx: 7.6, rz: 6.0, height: 7.2, kind: 'sandstone_crag' },
  { id: 'dro_8', x: -332, z: -454, rotY: -0.25, rx: 8.0, rz: 6.4, height: 8.2, kind: 'sandstone_crag' },
  { id: 'dro_9', x: -468, z: -446, rotY: 0.88, rx: 7.4, rz: 5.8, height: 6.8, kind: 'sandstone_crag' },
  { id: 'dro_10', x: -242, z: -292, rotY: -1.05, rx: 6.6, rz: 5.2, height: 5.6, kind: 'sandstone_crag' },
  { id: 'dro_11', x: -404, z: -268, rotY: 0.44, rx: 7.0, rz: 5.6, height: 6.2, kind: 'sandstone_crag' },
  { id: 'dro_12', x: -292, z: -498, rotY: 1.72, rx: 8.4, rz: 6.6, height: 8.5, kind: 'sandstone_crag' },
  { id: 'dro_13', x: -362, z: -368, rotY: -0.4, rx: 10.5, rz: 8.0, height: 1.6, kind: 'rock_slab' },
  { id: 'dro_14', x: -442, z: -482, rotY: 0.92, rx: 11.0, rz: 8.5, height: 1.8, kind: 'rock_slab' },
];

/**
 * 3 Smaller Winding Desert Streams crisscrossing the Southeast Rocky Desert (`rocky_desert`):
 * North tributary + Central main stream converging mid-desert + Southern canyon stream!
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
      [212, 244],
      [252, 274],
      [296, 304],
      [342, 326],
      [388, 358],
      [432, 392],
      [482, 428],
      [536, 466],
    ],
  },
  {
    id: 'rd_river_center',
    halfWidth: 5.6,
    points: [
      [168, 368],
      [218, 386],
      [268, 378],
      [318, 364],
      [368, 362],
      [414, 382],
      [464, 418],
      [518, 456],
      [564, 498],
    ],
  },
  {
    id: 'rd_river_south',
    halfWidth: 4.5,
    points: [
      [196, 498],
      [252, 482],
      [308, 492],
      [366, 514],
      [424, 536],
      [482, 558],
      [538, 578],
    ],
  },
];

/** Fast O(1)-AABB-guarded distance query to the nearest of the 3 winding Southeast Rocky Desert streams. */
export function getRockyRiverInfo(x: number, z: number): { dist: number; halfWidth: number; riverIdx: number } {
  if (x < 130 || x > 610 || z < 210 || z > 615) {
    return { dist: 999, halfWidth: 5.0, riverIdx: -1 };
  }
  let bestDistSq = Infinity;
  let bestHalfW = 5.0;
  let bestIdx = -1;

  for (let rIdx = 0; rIdx < ROCKY_DESERT_RIVERS.length; rIdx++) {
    const rev = ROCKY_DESERT_RIVERS[rIdx];
    const pts = rev.points;
    for (let i = 0; i < pts.length - 1; i++) {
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
        bestHalfW = rev.halfWidth + 0.9 * Math.sin((i + proj) * 1.9);
        bestIdx = rIdx;
      }
    }
  }
  return { dist: Math.sqrt(bestDistSq), halfWidth: bestHalfW, riverIdx: bestIdx };
}

/** Returns true if world (x, z) lies inside any of the 3 winding Southeast Rocky Desert streams. */
export function isPointInRockyRiver(x: number, z: number, margin = 0): boolean {
  const info = getRockyRiverInfo(x, z);
  return info.dist < info.halfWidth + margin;
}

/**
 * 16 Cool Weathered Blue-Grey Fractured Rock Ledges, Stream-Bank Boulders & Stepped Desert Buttes
 * lining the 3 winding streams and pale sand plains of the SE Rocky Desert (Reference Image!).
 */
export const ROCKY_DESERT_OUTCROPS: RockyDesertOutcropDef[] = [
  // Hero foreground stream-bank boulders & stepped right-bank rock ledges along rd_river_center (Reference Image!)
  { id: 'rdo_1', x: 266, z: 382, rotY: 0.42, rx: 1.9, rz: 1.5, height: 1.7, kind: 'river_boulder' },
  { id: 'rdo_2', x: 274, z: 380, rotY: -0.65, rx: 1.6, rz: 1.3, height: 1.4, kind: 'river_boulder' },
  { id: 'rdo_3', x: 286, z: 388, rotY: 0.28, rx: 8.5, rz: 5.2, height: 2.6, kind: 'rock_ledge' },
  { id: 'rdo_4', x: 304, z: 384, rotY: -0.18, rx: 9.2, rz: 5.8, height: 3.4, kind: 'rock_ledge' },
  { id: 'rdo_5', x: 256, z: 368, rotY: 1.1, rx: 7.4, rz: 4.8, height: 2.2, kind: 'rock_ledge' },
  // Mid-desert weathered blue-grey ledges & stream-crossing granite boulders
  { id: 'rdo_6', x: 332, z: 348, rotY: 0.72, rx: 9.8, rz: 6.4, height: 4.2, kind: 'rock_ledge' },
  { id: 'rdo_7', x: 358, z: 374, rotY: -0.45, rx: 8.2, rz: 5.4, height: 3.1, kind: 'rock_ledge' },
  { id: 'rdo_8', x: 294, z: 296, rotY: 0.55, rx: 7.8, rz: 5.2, height: 3.5, kind: 'rock_ledge' },
  { id: 'rdo_9', x: 396, z: 352, rotY: -0.82, rx: 9.0, rz: 6.0, height: 4.0, kind: 'rock_ledge' },
  { id: 'rdo_10', x: 322, z: 484, rotY: 0.34, rx: 8.6, rz: 5.6, height: 3.6, kind: 'rock_ledge' },
  { id: 'rdo_11', x: 432, z: 416, rotY: 1.25, rx: 2.4, rz: 2.0, height: 2.1, kind: 'river_boulder' },
  { id: 'rdo_12', x: 382, z: 506, rotY: -0.5, rx: 2.2, rz: 1.8, height: 1.9, kind: 'river_boulder' },
  // 4 Sculpted outer-SE weathered rocky desert mesas/buttes framing the sunlit pale horizon!
  { id: 'rdo_13', x: 446, z: 322, rotY: 0.4, rx: 18.0, rz: 14.0, height: 16.5, kind: 'desert_butte' },
  { id: 'rdo_14', x: 498, z: 386, rotY: -0.6, rx: 21.0, rz: 15.5, height: 19.0, kind: 'desert_butte' },
  { id: 'rdo_15', x: 458, z: 492, rotY: 0.85, rx: 19.5, rz: 14.5, height: 17.5, kind: 'desert_butte' },
  { id: 'rdo_16', x: 356, z: 566, rotY: -0.25, rx: 17.0, rz: 13.5, height: 15.0, kind: 'desert_butte' },
];

export interface ToxicGasExposure {
  inGas: boolean;
  triggered: boolean;
  /** 0..1 gas density intensity (strongest near spire core) */
  intensity: number;
  damagePerSec: number;
  nearestSpire: ToxicSpireDef | null;
  dist: number;
}

/** Fast O(1)-guarded proximity check for Blighted Gas Marsh toxic spires. */
export function getToxicGasExposureAt(x: number, z: number): ToxicGasExposure {
  const dxCenter = x - TOXIC_MARSH_CENTER_X;
  const dzCenter = z - TOXIC_MARSH_CENTER_Z;
  if (dxCenter * dxCenter + dzCenter * dzCenter > (TOXIC_MARSH_RADIUS + 42) * (TOXIC_MARSH_RADIUS + 42)) {
    return { inGas: false, triggered: false, intensity: 0, damagePerSec: 0, nearestSpire: null, dist: Infinity };
  }

  let nearest: ToxicSpireDef | null = null;
  let bestDist = Infinity;
  let triggered = false;
  let maxIntensity = 0;
  let maxDamage = 0;

  for (const sp of TOXIC_SPIRES) {
    const d = Math.hypot(x - sp.x, z - sp.z);
    if (d < bestDist) {
      bestDist = d;
      nearest = sp;
    }
    if (d <= sp.triggerRadius) {
      triggered = true;
    }
    if (d <= sp.gasRadius) {
      const t = Math.max(0, Math.min(1, 1 - d / sp.gasRadius));
      const inten = Math.min(1, 0.35 + t * 0.85);
      if (inten > maxIntensity) maxIntensity = inten;
      if (sp.damagePerSec > maxDamage) maxDamage = sp.damagePerSec;
    }
  }

  return {
    inGas: maxDamage > 0,
    triggered,
    intensity: maxIntensity,
    damagePerSec: maxDamage,
    nearestSpire: nearest,
    dist: bestDist,
  };
}

/** Reflective shallow alien marsh pools across spawn, NE Wetland Lagoons, frontier basins & Blighted Gas Marsh. */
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

  // Mid-Map Blighted Gas Marsh — sprawling dark reflective swamp waters & rust-crimson mudflats
  { x: 258, z: 44, rx: 18.0, rz: 12.5, rot: 0.22, variant: 'toxic_marsh' },
  { x: 286, z: 84, rx: 20.5, rz: 13.0, rot: -0.35, variant: 'toxic_marsh' },
  { x: 294, z: 20, rx: 17.5, rz: 11.5, rot: 0.48, variant: 'toxic_marsh' },
  { x: 324, z: 54, rx: 22.0, rz: 14.5, rot: 0.15, variant: 'toxic_marsh' },
  { x: 342, z: 102, rx: 19.5, rz: 12.5, rot: -0.28, variant: 'toxic_marsh' },
  { x: 356, z: 16, rx: 18.5, rz: 12.0, rot: 0.36, variant: 'toxic_marsh' },
  { x: 374, z: 58, rx: 21.0, rz: 13.5, rot: -0.18, variant: 'toxic_marsh' },
  { x: 392, z: 106, rx: 17.0, rz: 11.5, rot: 0.42, variant: 'toxic_marsh' },
  { x: 416, z: 44, rx: 19.0, rz: 12.5, rot: -0.4, variant: 'toxic_marsh' },
  { x: 318, z: -18, rx: 16.5, rz: 10.8, rot: 0.3, variant: 'toxic_marsh' },
  { x: 378, z: -20, rx: 15.5, rz: 10.2, rot: -0.25, variant: 'toxic_marsh' },
  { x: 342, z: 148, rx: 16.0, rz: 10.5, rot: 0.12, variant: 'toxic_marsh' },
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
 * Smooth continuous biome weights across the 1.5 km Tau Ceti IV map:
 * - Center (r < 68m): Starter Meadow
 * - Mid-East Basin (~(340, 60), r ~148m): Blighted Gas Marsh (toxic spires & dark reflective swamp pools)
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

  // Organically contoured mid-map Blighted Gas Marsh basin centered at (340, 60)
  const mdx = x - TOXIC_MARSH_CENTER_X;
  const mdz = z - TOXIC_MARSH_CENTER_Z;
  const marshDist = Math.hypot(mdx, mdz);
  let toxicMarshW = 0;
  if (marshDist < TOXIC_MARSH_RADIUS + 42) {
    const ang = Math.atan2(mdz, mdx);
    const organicWarp =
      14 * Math.sin(ang * 3 + 0.6) + 9 * Math.cos(ang * 5 - 1.1) + 5 * Math.sin(x * 0.025 - z * 0.021);
    const effectiveR = TOXIC_MARSH_RADIUS + organicWarp;
    toxicMarshW = (1 - smoothstep(effectiveR - 34, effectiveR + 10, marshDist)) * outerW;
  }

  // Northern UESC Forward Base (`uesc_base`): compact asymmetric fractured industrial compound polygon
  let uescBaseW = 0;
  if (
    x >= UESC_BASE_CENTER_X - 120 &&
    x <= UESC_BASE_CENTER_X + 126 &&
    z >= UESC_BASE_CENTER_Z - 100 &&
    z <= UESC_BASE_CENTER_Z + 104
  ) {
    const polySdf = getUescConcreteSdf(x, z);
    const edgeWarp = 3.2 * Math.sin(x * 0.065 + z * 0.052) + 2.0 * Math.cos(x * 0.11 - z * 0.09);
    uescBaseW = (1 - smoothstep(-6, 18, polySdf + edgeWarp)) * outerW;
  }

  // Southern Ancient Titan Forest (`titan_forest`): lush safe mega-flora sanctuary close to spawn with elevated outer cliffs
  const tdx = x - TITAN_FOREST_CENTER_X;
  const tdz = z - TITAN_FOREST_CENTER_Z;
  const titanDist = Math.hypot(tdx, tdz);
  let titanForestW = 0;
  if (titanDist < TITAN_FOREST_RADIUS + 46) {
    const ang = Math.atan2(tdz, tdx);
    const organicWarp =
      14 * Math.sin(ang * 3 - 0.5) + 8 * Math.cos(ang * 5 + 0.9) + 5 * Math.sin(x * 0.022 + z * 0.024);
    const effectiveR = TITAN_FOREST_RADIUS + organicWarp;
    titanForestW = (1 - smoothstep(effectiveR - 32, effectiveR + 12, titanDist)) * outerW;
  }

  // Far-West Elevated Blue Crater Lake (`blue_crater`): deep sapphire crater lake, sandy beaches,
  // stepped sedimentary shale platforms & upper dried prehistoric coral seabed!
  const bdx = x - BLUE_CRATER_CENTER_X;
  const bdz = z - BLUE_CRATER_CENTER_Z;
  const craterDist = Math.hypot(bdx, bdz);
  let blueCraterW = 0;
  if (craterDist < BLUE_CRATER_RADIUS + 42) {
    const ang = Math.atan2(bdz, bdx);
    const organicWarp =
      12 * Math.sin(ang * 3 - 0.8) + 8 * Math.cos(ang * 4 + 0.5) + 4.5 * Math.sin(x * 0.023 + z * 0.021);
    const effectiveR = BLUE_CRATER_RADIUS + organicWarp;
    blueCraterW = (1 - smoothstep(effectiveR - 28, effectiveR + 12, craterDist)) * outerW;
  }

  // Far-SSW Jade Lake Forest (`lake_forest`): further out from spawn, edges touching BOTH Pink/Red Forest & Titan Forest!
  const ldx = x - LAKE_FOREST_CENTER_X;
  const ldz = z - LAKE_FOREST_CENTER_Z;
  const lakeDist = Math.hypot(ldx, ldz);
  let lakeForestW = 0;
  if (lakeDist < LAKE_FOREST_RADIUS + 44) {
    const ang = Math.atan2(ldz, ldx);
    const organicWarp =
      14 * Math.sin(ang * 3 - 0.4) + 9 * Math.cos(ang * 4 + 0.8) + 4.5 * Math.sin(x * 0.021 + z * 0.023);
    const effectiveR = LAKE_FOREST_RADIUS + organicWarp;
    lakeForestW = (1 - smoothstep(effectiveR - 34, effectiveR + 14, lakeDist)) * outerW;
  }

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
      // Organic internal border between Western Highland Cliffs (North) and Elevated Red Forest (South) around z ≈ 112
      const zSplit = 112 + 24 * Math.sin(x * 0.017 + 0.45) + 12 * Math.cos(x * 0.031 - 0.5);
      const redShare = smoothstep(zSplit - 28, zSplit + 28, z);
      spireCliffsW = highlandW * (1 - redShare) * (1 - Math.min(1, blueCraterW * 0.96));
      redForestW = highlandW * redShare * (1 - Math.min(1, lakeForestW * 0.96));
    }
  }

  // Northeast Tropical Coral Archipelago Coastline (`coral_coast`): sandy blue-palm islands, shallow coral sea & open NE ocean!
  const kdx = x - CORAL_COAST_CENTER_X;
  const kdz = z - CORAL_COAST_CENTER_Z;
  const coastDist = Math.hypot(kdx, kdz);
  let coralCoastW = 0;
  const neCorridor = getNeOceanCorridorMask(x, z);
  if (coastDist < CORAL_COAST_RADIUS + 48 || neCorridor > 0.01) {
    const ang = Math.atan2(kdz, kdx);
    const organicWarp =
      14 * Math.sin(ang * 3 + 0.6) + 9 * Math.cos(ang * 5 - 0.5) + 5 * Math.sin(x * 0.019 - z * 0.021);
    const effectiveR = CORAL_COAST_RADIUS + organicWarp;
    const pocketW = 1 - smoothstep(effectiveR - 36, effectiveR + 14, coastDist);
    coralCoastW = Math.max(pocketW, neCorridor) * outerW;
  }

  // Inland-NE Sunlit Dune Forest (`dune_forest`): coastal sand dunes touching Coral Coast -> inland rocky hills & apricot/emerald forest toward UESC Base!
  const ddx = (x - DUNE_FOREST_CENTER_X) / DUNE_FOREST_RX;
  const ddz = (z - DUNE_FOREST_CENTER_Z) / DUNE_FOREST_RZ;
  const duneNormDist = Math.hypot(ddx, ddz);
  let duneForestW = 0;
  if (duneNormDist < 1.32) {
    const ang = Math.atan2(ddz, ddx);
    const warp = 0.09 * Math.sin(ang * 3 - 0.4) + 0.06 * Math.cos(ang * 5 + 0.7);
    const eff = 1.0 + warp;
    // Let Coral Coast & UESC Base keep priority where edges kiss cleanly!
    const rawDuneW = (1 - smoothstep(eff - 0.24, eff + 0.08, duneNormDist)) * outerW;
    duneForestW = rawDuneW * (1 - Math.min(1, uescBaseW * 1.15)) * (1 - Math.min(1, coralCoastW * 0.92));
  }

  // Large Northwest Terracotta Dune Desert (`dune_desert`) weighted strongly toward the outer NW edge of the world!
  const dsdx = x - DUNE_DESERT_CENTER_X;
  const dsdz = z - DUNE_DESERT_CENTER_Z;
  const desertDist = Math.hypot(dsdx, dsdz);
  let duneDesertW = 0;
  if (desertDist < DUNE_DESERT_RADIUS + 54) {
    const ang = Math.atan2(dsdz, dsdx);
    const organicWarp =
      18 * Math.sin(ang * 3 + 0.4) + 12 * Math.cos(ang * 5 - 0.8) + 6 * Math.sin(x * 0.017 + z * 0.019);
    const effectiveR = DUNE_DESERT_RADIUS + organicWarp;
    const rawDesertW = (1 - smoothstep(effectiveR - 42, effectiveR + 18, desertDist)) * outerW;
    // Respect UESC Base, Cascade Maze Cliffs, and Blue Crater Lake cleanly along shared borders!
    const borderClamp =
      (1 - Math.min(1, uescBaseW * 1.15)) *
      (1 - Math.min(1, spireCliffsW * 0.95)) *
      (1 - Math.min(1, blueCraterW * 0.95));
    duneDesertW = rawDesertW * borderClamp;
  }

  // Southeast Pale-Sand Rocky Desert (`rocky_desert`) — fills the big open SE quadrant with pale blush sand,
  // weathered blue-grey rock ledges, 3 winding desert streams & vibrant alien cobalt-palm / crimson-rosette flora!
  const rsdx = x - ROCKY_DESERT_CENTER_X;
  const rsdz = z - ROCKY_DESERT_CENTER_Z;
  const rockyDist = Math.hypot(rsdx, rsdz);
  let rockyDesertW = 0;
  if (rockyDist < ROCKY_DESERT_RADIUS + 54) {
    const ang = Math.atan2(rsdz, rsdx);
    const organicWarp =
      18 * Math.sin(ang * 3 - 0.5) + 12 * Math.cos(ang * 5 + 0.6) + 6 * Math.sin(x * 0.018 - z * 0.016);
    const effectiveR = ROCKY_DESERT_RADIUS + organicWarp;
    const rawRockyW = (1 - smoothstep(effectiveR - 42, effectiveR + 18, rockyDist)) * outerW;
    // Respect Blighted Gas Marsh and Ancient Titan Forest cleanly along shared borders!
    const borderClamp = (1 - Math.min(1, toxicMarshW * 1.12)) * (1 - Math.min(1, titanForestW * 1.12));
    rockyDesertW = rawRockyW * borderClamp;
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
    rockyDesertW;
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
        nRockyDesert)
  );

  return {
    starter_meadow: starterW,
    basalt_ridge: nonPocketOuter * westT * northT,
    marsh_lagoon: nonPocketOuter * eastT * northT,
    amber_canyon: nonPocketOuter * eastT * southT,
    cryo_timber: nonPocketOuter * westT * southT,
    red_forest: nRedForest,
    lake_forest: nLakeForest,
    coral_coast: nCoralCoast,
    dune_forest: nDuneForest,
    dune_desert: nDuneDesert,
    rocky_desert: nRockyDesert,
    toxic_marsh: nToxic,
    uesc_base: nUesc,
    titan_forest: nTitan,
    spire_cliffs: nCliffs,
    blue_crater: nCrater,
  };
}

export function getBiomeAt(x: number, z: number): BiomeId {
  const w = getBiomeWeights(x, z);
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
    x < UESC_BASE_CENTER_X - 124 ||
    x > UESC_BASE_CENTER_X + 130 ||
    z < UESC_BASE_CENTER_Z - 104 ||
    z > UESC_BASE_CENTER_Z + 108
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

/**
 * Deterministic Tau Ceti IV 1.5 km-scale heightfield (1,500m playable diameter):
 * - Strictly flat (y = 0) inside the starter factory valley, marsh lagoons, and every outpost/structure pad.
 * - Distinct biome topography across the 4 quadrants:
 *   - NE Marsh Lagoons: low gentle wetland flats
 *   - NW Basalt Ridge: terraced volcanic plateaus & crags
 *   - SE Amber Canyon: broad stepped sandstone benches & valleys
 *   - SW Cryo-Mist Timberlands: rolling alpine ridges & gorges
 * - Dramatic outer mountain ring rising beyond r = 660m up to ~74m peaks framing the 1.5 km horizon.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distOrigin = Math.hypot(x, z);

  // Keep starter factory clearing & immediate starter deposits perfectly level (r < 28m),
  // then transition smoothly into mossy Titan Forest shelves & winding sunken trails
  const spawnBlend = smoothstep(28, 52, distOrigin);

  // Fast O(1) outer-basin short-circuit: skip pad-flattening scans when outside all placed pad bounds
  let padBlend = 1;
  if (distOrigin <= MAX_PAD_FEATURE_RADIUS) {
    // Flatten around every frontier Marathon outpost plateau so players can expand factories cleanly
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

    // Ensure every frontier resource deposit sits on a cleanly buildable flat clearing (never on a steep terrace riser).
    // Coastal sand islets & flat desert plains (`WORLD_ORE_NODE_FLAT_PADS` excludes them) already have gentle natural terrain
    // and must NOT be dragged down to y = 0 (which would flood islands below CORAL_COAST_WATER_Y = 0.65m!).
    for (const np of WORLD_ORE_NODE_FLAT_PADS) {
      const dx = x - np.x;
      const dz = z - np.z;
      if (dx > -13 && dx < 13 && dz > -13 && dz < 13) {
        const d = Math.hypot(dx, dz);
        if (d < 12.5) {
          padBlend = Math.min(padBlend, smoothstep(5.5, 12.5, d));
        }
      }
    }
  }

  // Keep marsh basins flat at waterline (y = 0)
  let marshBlend = 1;
  if (distOrigin <= MAX_MARSH_PAD_RADIUS) {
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
  }

  const valleyFlatMask = spawnBlend * padBlend * marshBlend;
  const bw = getBiomeWeights(x, z);

  // Base rolling mossy Titan Forest shelves & gentle valley trails
  const hillA = Math.sin(x * 0.024 + 0.6) * Math.cos(z * 0.022 - 0.4);
  const hillB = Math.sin((x + z) * 0.016 + 1.4) * 0.72;
  const hillC = Math.cos(x * 0.048 - z * 0.042) * 0.35;
  const meadowRaw = Math.max(0, (hillA + hillB + hillC + 0.38) * 4.4);
  const meadowHills = Math.floor(meadowRaw / 2.2) * 2.2 + smoothstep(0.12, 0.88, (meadowRaw % 2.2) / 2.2) * 2.2;

  // Winding sunken valley channel carving through outer highlands so elevated spires flank lush middle valleys
  const valleyWiggleA = Math.sin((x - z) * 0.024 + Math.sin((x + z) * 0.014) * 1.45);
  const valleyWiggleB = Math.sin((x + z) * 0.021 + Math.cos((x - z) * 0.013) * 1.35);
  const valleyCorridorMask = smoothstep(0.18, 0.68, Math.min(Math.abs(valleyWiggleA), Math.abs(valleyWiggleB)));

  // NW Obsidian Spire Highlands: towering terraced basalt ridges (up to ~14m) flanking misty pine valleys
  const basaltWave = Math.sin(x * 0.025 - 0.8) * Math.cos(z * 0.023 + 0.5) + 0.68;
  const basaltRaw = Math.max(0, basaltWave * 7.8) * (0.18 + 0.82 * valleyCorridorMask);
  const basaltTerrace = Math.floor(basaltRaw / 3.2) * 3.2 + smoothstep(0.08, 0.92, (basaltRaw % 3.2) / 3.2) * 3.2;

  // NE Spire Coast Lagoons: flat sandy-teal pools with stepped coastal limestone terraces rising between lagoons
  const marshWave = Math.sin(x * 0.028 + 0.5) * Math.cos(z * 0.026 - 0.3) + 0.42;
  const marshRaw = Math.max(0, marshWave * 3.6);
  const marshHills = Math.floor(marshRaw / 1.8) * 1.8 + smoothstep(0.1, 0.9, (marshRaw % 1.8) / 1.8) * 1.8;

  // SE Amber Spire Valleys: bold stepped ochre sandstone ledges & elevated mesas split by lush sunken canyon floors
  const canyonWave = Math.sin(x * 0.02 - z * 0.018 + 0.4) + 0.54 * Math.cos((x + z) * 0.016);
  const canyonRaw = Math.max(0, (canyonWave + 0.52) * 6.8) * (0.16 + 0.84 * valleyCorridorMask);
  const canyonBench = Math.floor(canyonRaw / 3.4) * 3.4 + smoothstep(0.08, 0.92, (canyonRaw % 3.4) / 3.4) * 3.4;

  // SW Red Bamboo Fields (`cryo_timber`): mostly flat sweeping crimson bamboo meadows (1.9..3.6m) with subtle gentle ripples!
  const bambooWave = Math.sin(x * 0.019 + 0.8) * Math.cos(z * 0.021 - 0.5) + 0.35 * Math.sin((x + z) * 0.014);
  const cryoHills = 2.4 + bambooWave * 0.85;

  // Elevated Outer-SW Crimson Red Forest (`red_forest`):
  // Monumental ~50–66m highland plateaus crowning the sheer Spawn/Bamboo-facing escarpment cliff wall
  // with pink & scarlet trees silhouetted against the sky (Reference Images 2 & 3!),
  // carved by winding interior forested highland valleys that dip to ~28–38m (NEVER down to ground level!).
  let redForestHills = 0;
  if (bw.red_forest > 0.001) {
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
    const zValA = 335 + 48 * Math.sin((x + 360) * 0.014) + 22 * Math.cos(x * 0.024);
    const dValA = Math.abs(z - zValA);
    const dipA = (1 - smoothstep(14, 48, dValA)) * 22.0;

    const xValB = -392 + 42 * Math.sin((z - 220) * 0.013 + 0.8);
    const dValB = Math.abs(x - xValB);
    const dipB = (1 - smoothstep(12, 42, dValB)) * 18.0;

    const valleyDip = Math.min(25.0, Math.max(dipA, dipB)) * inlandMask;
    const gentleFloorRipple = 1.6 * Math.sin(x * 0.032 + 0.3) * Math.cos(z * 0.028 - 0.6);

    // Guarantee Red Forest interior NEVER drops below ~28m highland valley floor!
    redForestHills = Math.max(28.0, highlandTop - valleyDip + gentleFloorRipple);
  }

  // Far-SSW Jade Lake Forest (`lake_forest`): elongated sunken jade lake valley with pale sandy beach coves,
  // flanking towering mossy limestone cliffs (22–28m) & scenic elevated southern overlook bluff!
  let lakeForestHills = 0;
  if (bw.lake_forest > 0.001) {
    const ldz = z - LAKE_FOREST_CENTER_Z;
    const axisX = getLakeForestAxisX(z);
    const lat = x - axisX; // <0 = West (Red/Pink Forest side with sandy beach + waterfalls), >0 = East (Titan Forest green cliff side)
    const absLat = Math.abs(lat);
    const halfW = getLakeForestHalfWidth(z);

    // 1. Sunken elongated jade lakebed (down to y = -0.6m below LAKE_FOREST_WATER_Y = 2.0m) + gentle sandy beach shelves!
    let basinY: number;
    if (halfW > 0.5) {
      const shoreT = smoothstep(halfW - 9, halfW + 4, absLat);
      basinY = -0.6 + 3.0 * shoreT;
    } else {
      // North & South valley saddles beyond the elongated lake ends
      basinY = 2.4 + smoothstep(92, 118, Math.abs(ldz)) * 9.5;
    }

    // 2. Wider gentle sandy blossom cove along the West shore (lat < 0, dz ∈ [-10, +58]) like the reference left shore!
    const westCoveBonus = lat < 0 ? 15.0 * (1 - smoothstep(0, 48, Math.abs(ldz - 22))) : 0;
    const beachWidth = halfW + 10 + westCoveBonus;
    const cliffStart = beachWidth + 2;
    const cliffEnd = cliffStart + 22;
    const cliffRise = smoothstep(cliffStart, cliffEnd, absLat);

    // Keep northern & southern ends of the lake valley slightly terraced so you can gaze down the full lake length!
    const sideMask = 1 - smoothstep(78, 108, Math.abs(ldz)) * 0.45;
    const rawCliff = cliffRise * sideMask * (24.5 + 3.5 * Math.sin(z * 0.038 + x * 0.025));
    const stepH = 7.4;
    const tIdx = Math.floor(rawCliff / stepH);
    const tFrac = (rawCliff - tIdx * stepH) / stepH;
    const steppedCliff = (tIdx + smoothstep(0.18, 0.82, tFrac)) * stepH;

    // Gentle sandy shore undulation (2.2..4.2m) before cliffs rise
    const shoreGentle = smoothstep(halfW, halfW + 14 + westCoveBonus * 0.6, absLat) * 1.85;
    // Scenic low-mid rocky southern overlook promontory at (-155, 566) (y ≈ 11m) gazing North straight down the lake!
    const southOverlook =
      (1 - smoothstep(8, 22, Math.hypot(x - (LAKE_FOREST_CENTER_X + 2), z - (LAKE_FOREST_CENTER_Z + 82)))) * 9.5;

    lakeForestHills = basinY + shoreGentle + steppedCliff + southOverlook;
  }

  // Northeast Tropical Coral Archipelago Coastline (`coral_coast`):
  // shallow crystal-turquoise seabed sloping down past r = 750m into endless ocean, punctuated by
  // golden sandy palm islands, lush emerald cays & inland stepped mossy cliff headlands!
  let coralCoastHills = 0;
  if (bw.coral_coast > 0.001) {
    // Shallow undulating turquoise coral reef floor (-1.3..+0.05m, deepening smoothly further NE toward open ocean!)
    const seaDepth = -0.95 - smoothstep(560, 740, distOrigin) * 1.65;
    const reefRipple = 0.35 * Math.sin(x * 0.052 + z * 0.044) * Math.cos(x * 0.036 - z * 0.048);
    let h = seaDepth + reefRipple;

    // Gentle inland coastal shelf rise on the SW side facing spawn (r < 420m) so players walk smoothly onto the beaches!
    const inlandShore = (1 - smoothstep(370, 445, distOrigin)) * 3.4;
    h = Math.max(h, seaDepth + inlandShore);

    // Sculpt each golden sandy island, emerald jungle cay & stepped coastal cliff headland cleanly out of the sea!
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
      const ed = Math.hypot(lx, lz) + wobble;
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
    coralCoastHills = h;
  }

  // Inland-NE Sunlit Dune Forest (`dune_forest`):
  // smooth wind-swept cream sand dunes along the Coral Coast edge transitioning inland into stepped
  // grey limestone rocky hills & grassy cliff ledges separated by winding sandy dry-wash channels!
  let duneForestHills = 0;
  if (bw.dune_forest > 0.001) {
    const inlandT = getDuneInlandFactor(x, z); // 0 = coastal sand dunes, 1 = rocky forested inland hills toward UESC Base
    const washMask = getDuneSandWashMask(x, z);

    // 1. Wind-swept asymmetric coastal sand dunes (smooth 2.2..8.6m sand waves near Coral Coast!)
    const dunePhase = x * 0.048 - z * 0.032 + 1.4 * Math.sin(z * 0.024);
    const duneCrest = Math.pow(0.5 + 0.5 * Math.sin(dunePhase), 1.45);
    const duneCross = 0.5 + 0.5 * Math.cos(x * 0.025 + z * 0.041);
    const sandDunes = 2.0 + (duneCrest * 5.2 + duneCross * 1.8) * (1 - washMask * 0.68);

    // 2. Stepped inland rocky cliff hills & grassy limestone terraces (rising to 12–23m as you move inland!)
    const hillWave =
      10.5 +
      6.8 * Math.sin(x * 0.027 + 0.4) * Math.cos(z * 0.026 - 0.5) +
      5.4 * Math.cos((x - z) * 0.021 + 0.9) +
      4.2 * Math.sin(z * 0.034);
    const rawHill = Math.max(4.0, Math.min(22.5, hillWave)) * (1 - washMask * 0.78);
    const stepH = 6.2;
    const tIdx = Math.floor(rawHill / stepH);
    const tFrac = (rawHill - tIdx * stepH) / stepH;
    // Crisp stepped rocky limestone ledges with flat grassy tabletops (Reference Image!)
    const rockyTerraces = 2.6 + (tIdx + smoothstep(0.14, 0.86, tFrac)) * stepH;

    // Smoothly blend coastal sand dunes -> inland rocky forested cliff hills!
    duneForestHills = sandDunes * (1 - inlandT) + rockyTerraces * inlandT;
  }

  // Large Northwest Terracotta Dune Desert (`dune_desert`):
  // vast sweeping sharp-crested crescent barchan sand dunes (3–16m) punctuated by flat cracked sandstone rock benches!
  let duneDesertHills = 0;
  if (bw.dune_desert > 0.001) {
    const rockPlate = getDesertRockPlateMask(x, z);
    // Sharp wind-sculpted barchan dune ridges (inverted abs(sin) creates crisp windward/leeward sand crests!)
    const phase1 = x * 0.023 + z * 0.017 + 1.35 * Math.sin(z * 0.013 - x * 0.009);
    const barchan1 = Math.pow(1 - Math.abs(Math.sin(phase1)), 1.65);
    const phase2 = x * 0.014 - z * 0.022 + 0.9 * Math.cos(x * 0.011 + z * 0.014);
    const barchan2 = Math.pow(1 - Math.abs(Math.sin(phase2)), 1.45);
    // Broad desert basin undulation so outer dunes rise gently toward the horizon Arch-Mesas
    const basinLift = 2.6 + 2.8 * (0.5 + 0.5 * Math.sin(x * 0.009 - 0.5) * Math.cos(z * 0.009 + 0.4));
    const sweepingDunes = basinLift + barchan1 * 9.8 + barchan2 * 4.2;
    // Flat eroded cracked terracotta sandstone rock-bench terrace (y ≈ 7.8–10.5m) for foreground boulder ridges!
    const rockBench = 8.4 + 1.4 * Math.sin(x * 0.02 + z * 0.018);
    duneDesertHills = sweepingDunes * (1 - rockPlate * 0.65) + rockBench * (rockPlate * 0.65);
  }

  // Southeast Pale-Sand Rocky Desert (`rocky_desert`):
  // gentle undulating pale cream-blush sand flats & stepped weathered grey rocky terraces (2.2–12.5m),
  // carved cleanly down to shallow streambeds (y ≈ 0.35m) along the 3 winding desert streams!
  let rockyDesertHills = 0;
  if (bw.rocky_desert > 0.001) {
    const gentleDunes =
      2.6 +
      2.4 * Math.sin(x * 0.024 + 0.5) * Math.cos(z * 0.021 - 0.3) +
      1.8 * Math.cos((x + z) * 0.017);
    const terraceRaw = Math.max(0, 5.2 + 4.8 * Math.sin(x * 0.016 - 0.8) * Math.sin(z * 0.018 + 0.4));
    const stepH = 3.6;
    const tIdx = Math.floor(terraceRaw / stepH);
    const tFrac = (terraceRaw - tIdx * stepH) / stepH;
    const rockySteps = (tIdx + smoothstep(0.16, 0.84, tFrac)) * stepH;
    rockyDesertHills = Math.max(2.1, gentleDunes * 0.55 + rockySteps * 0.72);
  }

  // Mid-Map Blighted Gas Marsh: low wet swamp flats with gentle mossy hummock islands (0..1.65m)
  const toxicWave =
    Math.sin(x * 0.042 + 0.8) * Math.cos(z * 0.038 - 0.5) + 0.45 * Math.sin((x - z) * 0.029);
  const toxicMarshHills = Math.max(0, (toxicWave + 0.12) * 1.15);

  // Southern Ancient Titan Forest: stepped mossy interior ledges & dramatic elevated outer cliff bluffs (14–22m plateaus!)
  let titanForestHills = 0;
  if (bw.titan_forest > 0.001) {
    const tdx = x - TITAN_FOREST_CENTER_X;
    const tdz = z - TITAN_FOREST_CENTER_Z;
    const tDist = Math.hypot(tdx, tdz);
    const tAng = Math.atan2(tdz, tdx);

    // Gentle stepped mossy forest floor ledges inside the glade (0..5.2m) with winding sunken trail channels
    const floorWave =
      Math.sin(x * 0.026 + 0.7) * Math.cos(z * 0.024 - 0.4) + 0.45 * Math.sin((x - z) * 0.019);
    const floorRaw = Math.max(0, (floorWave + 0.42) * 4.4) * (0.28 + 0.72 * valleyCorridorMask);
    const floorTerrace =
      Math.floor(floorRaw / 2.4) * 2.4 + smoothstep(0.14, 0.86, (floorRaw % 2.4) / 2.4) * 2.4;

    // Dramatic outer elevated flat-topped rocky cliff bluffs (Image 4!) along the S/SE/SW/W/E outer rim
    // Leaves the northern approach facing spawn (tdz < -42) open as a gentle valley entrance!
    const outerArcMask = smoothstep(-52, 6, tdz); // 0 on North spawn-facing side, 1 across E/S/W outer rim!
    const cliffNoise = 8 * Math.sin(tAng * 4 + 0.3) + 5 * Math.cos(tAng * 7 - 0.9);
    const cliffInnerEdge = 82 + cliffNoise;
    const cliffOuterEdge = 148 + cliffNoise * 0.5;
    // Crisp sheer cliff riser (12m run -> 23m vertical drop!) opening onto flat grassy plateau tabletops
    const cliffRise = smoothstep(cliffInnerEdge - 5, cliffInnerEdge + 8, tDist);
    const cliffDropOutside = 1 - smoothstep(cliffOuterEdge - 10, cliffOuterEdge + 14, tDist);
    // Occasional scenic canyon notches separating adjacent cliff headlands
    const bluffBreaks = smoothstep(0.12, 0.36, Math.abs(Math.sin(tAng * 3.0 + 0.5)));
    const cliffHeight =
      outerArcMask * cliffRise * cliffDropOutside * (0.45 + 0.55 * bluffBreaks) * (23.5 + 3.5 * Math.cos(tAng * 3));

    titanForestHills = floorTerrace + cliffHeight;
  }

  // Reworked Western Highland Cliffs (`spire_cliffs`):
  // Monumental ~50–65m sheer rocky highland escarpment towering above spawn ground level (Reference Images 2 & 3!):
  // - Substantial sweeping elevated rocky plateaus across the eastern rim, northern massif & southern Red Forest bridge
  // - Selective High-Altitude Maze Canyon sector in the NW/central interior (carved down to 24–30m — STILL high above spawn!)
  //   bridged by 45–49m stone skybridges & crowned with monolith spires
  // - Seamless transition westward into Blue Crater Lake's ~38–42m elevated rim!
  let spireCliffsHills = 0;
  if (bw.spire_cliffs > 0.001) {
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

    // 2. Selective High-Altitude Maze Canyon Sector (ONLY inside x ∈ [-438, -305], z ∈ [-118, +26]!)
    // Keeps the entire eastern Spawn-facing rim, north plateau, and southern cliff bridge substantial & solid!
    const mazeZoneX = (1 - smoothstep(-322, -296, x)) * smoothstep(-448, -424, x);
    const mazeZoneZ = smoothstep(-128, -104, z) * (1 - smoothstep(14, 38, z));
    const mazeZone = mazeZoneX * mazeZoneZ;

    let canyonCarve = 0; // 0 = full 54–64m highland plateau, 1 = carved down to 24.5m elevated canyon floor!
    if (mazeZone > 0.005) {
      // Main E-W high-altitude maze gorge
      const zCanyonA = -38 + 16 * Math.sin((x + 365) * 0.028);
      const wallA = smoothstep(11.0, 22.0, Math.abs(z - zCanyonA));
      // Cross N-S canyon connecting Northern Gorge Waterfall -> Center -> Southern Arch
      const xCanyonB = -358 + 15 * Math.sin((z + 35) * 0.028 + 0.45);
      const wallB = smoothstep(10.5, 21.0, Math.abs(x - xCanyonB));
      // Western Highland Waterfall Amphitheater around (-412, -21)
      const wallLinkW = smoothstep(13.0, 25.0, Math.hypot((x + 402) * 0.55, z + 21));

      let innerPoolWall = 1.0;
      for (const wf of CLIFF_WATERFALLS) {
        if (wf.bottomY < 10) continue; // lowland escarpment pools handled cleanly outside the highland!
        const pd = Math.hypot((x - wf.poolX) / (wf.poolRx + 2.5), (z - wf.poolZ) / (wf.poolRz + 2.5));
        innerPoolWall = Math.min(innerPoolWall, smoothstep(0.84, 1.18, pd));
      }
      const canyonFloorMask = Math.min(wallA, wallB, wallLinkW, innerPoolWall);
      canyonCarve = (1 - canyonFloorMask) * mazeZone;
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

    // 4. Smooth westward transition onto Blue Crater Lake's raised ~39m eastern shale rim (x < -432, z ∈ [-145, +55])
    const craterBridge = smoothstep(-432, -468, x) * (1 - smoothstep(75, 130, Math.abs(z + 35)));
    h = h * (1 - craterBridge * 0.34) + 39.5 * (craterBridge * 0.34);

    spireCliffsHills = h;
  }

  // Far-West Elevated Blue Crater Lake (`blue_crater`) sitting directly behind Cascade Maze Cliffs' 38m Western Massif:
  // raised 35–42m shale highland rims & dried ancient coral terraces plunging ~24m DOWN into a deep sunken sapphire lake (water @ 14.0m)!
  let blueCraterHills = 0;
  if (bw.blue_crater > 0.001) {
    const bdx = x - BLUE_CRATER_CENTER_X;
    const bdz = z - BLUE_CRATER_CENTER_Z;
    const r = Math.hypot(bdx, bdz);
    const ang = Math.atan2(bdz, bdx);
    const lakeR = getBlueCraterLakeRadius(ang);

    // 1. Deep sunken crater lake bowl (water surface at BLUE_CRATER_WATER_Y = 14.0m, lakebed drops to 10.2m!)
    const shoreT = smoothstep(lakeR - 14, lakeR + 4, r);
    const lakeBed = BLUE_CRATER_WATER_Y - 3.8 + 4.0 * shoreT;

    // Emergent circular crater shoal rock ring inside the lake around (+16, +12) (Image 2 mid-lake ring!)
    const shoalD = Math.hypot(bdx - 16, bdz - 12);
    const shoalRing =
      BLUE_CRATER_WATER_Y -
      3.8 +
      (1 - smoothstep(9.5, 14.5, shoalD)) * (5.2 - 1.5 * (1 - smoothstep(3.0, 7.2, shoalD)));
    const lakeWithShoal = Math.max(lakeBed, shoalRing);

    // 2. Dramatic Raised Shale & Dried Coral Highland Rim (r > lakeR -> climbs 22–26m ABOVE the sunken lake!)
    // Matches the ~38m Western Cliff Massif of `spire_cliffs` seamlessly on the East so the entire highland feels raised!
    const rimDist = Math.max(0, r - lakeR);
    // Sweeping wide pale sandy crescent beaches along the N/W/S shorelines before the steep shale rim climbs to 36–40m!
    const beachWidthBonus = 7.0 * smoothstep(-0.2, 0.75, Math.sin(ang + 0.8)); // Extra-wide crescent sand beaches like Image 2!
    const beachRise = smoothstep(lakeR - 4, lakeR + 12 + beachWidthBonus, r) * 1.85;
    const highlandTarget = 22.0 + 2.8 * Math.cos(ang) + 2.0 * Math.sin(ang * 3 + 0.5);
    const rawClimb = smoothstep(9 + beachWidthBonus, 40 + beachWidthBonus, rimDist) * highlandTarget;
    const stepH = 6.2;
    const tIdx = Math.floor(rawClimb / stepH);
    const tFrac = (rawClimb - tIdx * stepH) / stepH;
    const steppedClimb = (tIdx + smoothstep(0.16, 0.84, tFrac)) * stepH;

    blueCraterHills = lakeWithShoal + beachRise + steppedClimb;
  }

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
    blueCraterHills * bw.blue_crater;

  // Northern UESC Base sits on a graded, flat concrete compound pad (y = 0) with smooth outer slope transitions
  const uescPadFlatten = 1 - smoothstep(0.1, 0.58, bw.uesc_base);
  let hills = biomeHills * valleyFlatMask * uescPadFlatten;

  // Sculpt the Spire Coast Rock-Spire Surround (`COAST_SPIRE_RIM_POLYGON`) wrapping the West & South-East flanks
  // of Coral Coast into dramatic stepped mossy coastal cliff mesas separated by winding walkable sandy/lagoon corridors!
  const spireRimMask = getCoastSpireRimMask(x, z);
  if (spireRimMask > 0.005) {
    // Multi-lobe stepped coastal rock bluffs (14–28m mesas) carved by winding ground-level passes (~1.8–3.6m)!
    const lobeA = Math.sin(x * 0.032 + 0.5) * Math.cos(z * 0.029 - 0.7);
    const lobeB = Math.cos((x + z) * 0.024 + 1.1) * Math.sin((x - z) * 0.021 - 0.4);
    const rawBluff = smoothstep(0.06, 0.54, 0.52 + 0.42 * lobeA + 0.32 * lobeB);
    const bluffH = rawBluff * 24.0;
    const stepH = 6.0;
    const tIdx = Math.floor(bluffH / stepH);
    const tFrac = (bluffH - tIdx * stepH) / stepH;
    const steppedBluff = 2.0 + (tIdx + smoothstep(0.18, 0.82, tFrac)) * stepH;
    // Keep a walkable coastal basin around the Waterfall Arch plunge pool (332, -312) and NW Arch pool (158, -486)
    const archClearA = smoothstep(14, 34, Math.hypot(x - COAST_WATERFALL_ARCH.x, z - COAST_WATERFALL_ARCH.z));
    const archClearB = smoothstep(14, 34, Math.hypot(x - 158, z + 486));
    const targetSpireH = 1.6 + (steppedBluff - 1.6) * archClearA * archClearB;
    const blend = spireRimMask * uescPadFlatten * (1 - Math.min(1, bw.toxic_marsh * 1.2));
    hills = hills * (1 - blend) + Math.max(hills, targetSpireH) * blend;
  }

  // Carve the lowland winding Crimson River through flat Red Bamboo Fields (`cryo_timber`),
  // staying strictly off the elevated ~52m Red Forest escarpment!
  if (bw.cryo_timber > 0.12 && bw.red_forest < 0.35) {
    const rInfo = getRedRiverInfo(x, z);
    if (rInfo.dist < rInfo.halfWidth + 8.5) {
      const bankT = smoothstep(rInfo.halfWidth - 2.2, rInfo.halfWidth + 7.5, rInfo.dist);
      const bedY = 0.05 + 0.35 * smoothstep(0, rInfo.halfWidth - 2.0, rInfo.dist);
      hills = bedY + (hills - bedY) * bankT;
    }
  }

  // Carve shallow reflective plunge basins at the lowland foot of the 2 front-facing 52–54m Escarpment Waterfalls!
  if (x > -240 && x < -175 && z > -95 && z < 245) {
    for (const wf of CLIFF_WATERFALLS) {
      if (wf.bottomY >= 10) continue;
      const pd = Math.hypot((x - wf.poolX) / (wf.poolRx + 3.5), (z - wf.poolZ) / (wf.poolRz + 3.5));
      if (pd < 1.25) {
        const poolT = smoothstep(0.75, 1.22, pd);
        const bedY = wf.bottomY - 0.55;
        hills = bedY + (hills - bedY) * poolT;
      }
    }
  }

  // Carve the 3 smaller winding cerulean desert streams smoothly through the Southeast Rocky Desert (`rocky_desert`)!
  if (bw.rocky_desert > 0.08) {
    const rInfo = getRockyRiverInfo(x, z);
    if (rInfo.dist < rInfo.halfWidth + 11.5) {
      const bankT = smoothstep(rInfo.halfWidth - 1.5, rInfo.halfWidth + 10.5, rInfo.dist);
      const bedY = 0.28 + 0.42 * smoothstep(0, rInfo.halfWidth - 1.2, rInfo.dist);
      hills = bedY + (hills - bedY) * bankT;
    }
  }

  // Dramatic outer mountain ring rising beyond r = 660m up to ~74m jagged horizon peaks framing the 1.5 km basin
  // Prevent outer mountain ring from burying Blue Crater Lake, outer biomes, or the far-north UESC Sector 07 compound!
  const craterRimClear = Math.max(
    1 - smoothstep(100, 145, Math.hypot(x - BLUE_CRATER_CENTER_X, z - BLUE_CRATER_CENTER_Z)),
    1 - smoothstep(108, 152, Math.hypot(x - LAKE_FOREST_CENTER_X, z - LAKE_FOREST_CENTER_Z)) * 0.55,
    1 - smoothstep(235, 305, Math.hypot(x - DUNE_DESERT_CENTER_X, z - DUNE_DESERT_CENTER_Z)) * 0.65,
    1 - smoothstep(190, 265, Math.hypot(x - RED_FOREST_CENTER_X, z - RED_FOREST_CENTER_Z)) * 0.55
  );
  const uescRimClear = 1 - smoothstep(95, 165, Math.hypot(x - UESC_BASE_CENTER_X, z - UESC_BASE_CENTER_Z));
  const rimStartPush = Math.max(craterRimClear * 52, uescRimClear * 88);
  const rimEndPush = Math.max(craterRimClear * 32, uescRimClear * 52);
  const rimT = smoothstep(WORLD_BASIN_INTERIOR_RADIUS + rimStartPush, WORLD_RIM_OUTER_RADIUS + rimEndPush, distOrigin);
  const ridgeNoise =
    0.68 +
    0.34 * Math.sin(Math.atan2(z, x) * 14 + distOrigin * 0.022) +
    0.26 * Math.cos(x * 0.028) * Math.sin(z * 0.028);
  // Open the far Northeast mountain rim cleanly into the endless turquoise ocean of Spire Coral Coast!
  const neOpenSea = getNeOceanCorridorMask(x, z);
  const mountains = rimT * rimT * 74 * Math.max(0.35, ridgeNoise) * (1 - neOpenSea) * uescPadFlatten;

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

    // --- Layer 4 Synthetic Crude Oil Seepage Fields ---
    // Primary Golden-Sand Oil Cluster: 5 nodes tightly grouped in the golden sand of Spire Coral Coast (`coral_coast`, ci_01 + adjacent ci_02 sandbar)
    { gx: 185, gz: -179, resource: 'fld_crude', purity: 'pure' },
    { gx: 191, gz: -180, resource: 'fld_crude', purity: 'pure' },
    { gx: 196, gz: -177, resource: 'fld_crude', purity: 'normal' },
    { gx: 189, gz: -175, resource: 'fld_crude', purity: 'normal' },
    { gx: 206, gz: -169, resource: 'fld_crude', purity: 'pure' },
    // Secondary Desert Oil Deposits: 2 nodes in the flat pale sand of Southeast Rocky Desert (`rocky_desert`)
    { gx: 152, gz: 200, resource: 'fld_crude', purity: 'pure' },
    { gx: 184, gz: 198, resource: 'fld_crude', purity: 'normal' },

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

    // --- Far-North Sector 07 Frontier Ring (Early basic deposits near relocated UESC Base at (24, -655)) ---
    { gx: -38, gz: -294, resource: 'ore_ferrite', purity: 'normal' },
    { gx: 68, gz: -290, resource: 'ore_cuprite', purity: 'normal' },
    { gx: -8, gz: -268, resource: 'ore_carbonite', purity: 'normal' },
    { gx: 36, gz: -266, resource: 'ore_regolith', purity: 'normal' },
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

// Auto-computed outer bounding radii for O(1) short-circuiting of pad/marsh/clear-zone loops across the 1.5 km basin
const MAX_PAD_FEATURE_RADIUS = Math.max(
  ...MARATHON_OUTPOSTS.map((op) => Math.hypot(op.x, op.z) + 30),
  ...WORLD_STRUCTURES.map((st) => Math.hypot(st.x, st.z) + 26),
  ...WORLD_ORE_NODE_FLAT_PADS.map((np) => Math.hypot(np.x, np.z) + 15)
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
  Math.hypot(BLUE_CRATER_CENTER_X, BLUE_CRATER_CENTER_Z) + BLUE_CRATER_RADIUS + 20,
  Math.hypot(UESC_BASE_CENTER_X, UESC_BASE_CENTER_Z) + UESC_BASE_RADIUS + 20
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

  // 4. UESC Sector 07 Forward Base Garrison Squads (guarding breached south gate, freight yards & central spire!)
  const uescSquads: Array<{
    x: number;
    z: number;
    label: string;
    troopers: number;
    spiders: number;
  }> = [
    { x: -10, z: -318, label: 'UESC SOUTH YARD', troopers: 1, spiders: 2 },
    { x: -38, z: -326, label: 'UESC GANTRY YARD', troopers: 1, spiders: 1 },
    { x: 42, z: -326, label: 'UESC DRN COMMAND', troopers: 1, spiders: 2 },
    { x: 64, z: -334, label: 'DRN LOWER DEPOT', troopers: 1, spiders: 1 },
    { x: -13, z: -386, label: 'SPIRE WEST CORRIDOR', troopers: 1, spiders: 1 },
    { x: 13, z: -386, label: 'SPIRE EAST CORRIDOR', troopers: 1, spiders: 1 },
    { x: 4, z: -370, label: 'SPIRE CABLE TRENCH', troopers: 1, spiders: 1 },
    { x: 0, z: -404, label: 'SPIRE NORTH BREEZEWAY', troopers: 1, spiders: 1 },
    { x: -50, z: -424, label: 'UESC NORTH APRON', troopers: 1, spiders: 1 },
    { x: 52, z: -422, label: 'UESC NORTH APRON', troopers: 1, spiders: 1 },
  ].map((sq) => ({ ...sq, x: sq.x + UESC_SHIFT_X, z: sq.z + UESC_SHIFT_Z }));
  for (const sq of uescSquads) {
    for (let i = 0; i < sq.troopers; i++) {
      spawnUnit('trooper', sq.x + i * 5.2, sq.z, sq.x, sq.z, 6.5, sq.label);
    }
    for (let j = 0; j < sq.spiders; j++) {
      const ang = j * 2.2 + 0.7;
      spawnUnit(
        'spider_bot',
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
    style: 'umbrella' | 'pine' | 'crimson' | 'dead_snag';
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

      let style: 'umbrella' | 'pine' | 'crimson' | 'dead_snag' = 'umbrella';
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
        // Western Highland Cliffs: lush emerald/lime highland plateau trees + occasional pink/crimson Red Forest scouts
        // crowning the high ~55m escarpment rim near the southern Red Forest border (Reference Images 2 & 3!)
        if (slope > 0.38) continue;
        const nearRedSkyline = tz > 25 && ty > 44 && rand() < 0.38;
        if (nearRedSkyline) {
          style = 'crimson';
          tint = rand() < 0.55 ? 7 : 5; // Pastel sakura-pink & vivid scarlet highland skyline trees!
          height = 11.5 + rand() * 8.5;
          crownScale = 1.05 + rand() * 0.55;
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

  // --- 2. Dense Vertical Bamboo Stalk Thickets (extra-lush in Red Bamboo Fields, accent groves in Red Forest!) ---
  if (
    centerDist < WORLD_BASIN_INTERIOR_RADIUS + 18 &&
    (chunkBiome === 'cryo_timber' ||
      chunkBiome === 'red_forest' ||
      chunkBiome === 'starter_meadow' ||
      chunkBiome === 'marsh_lagoon')
  ) {
    const bambooCount =
      chunkBiome === 'cryo_timber'
        ? 30
        : chunkBiome === 'red_forest'
          ? 8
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
      if (by > (chunkBiome === 'red_forest' ? 76 : 13)) continue;
      const b = getBiomeAt(bx, bz);
      if (b !== 'cryo_timber' && b !== 'red_forest' && b !== 'marsh_lagoon' && rand() > 0.35) continue;

      bambooClusters.push({
        x: bx,
        y: by,
        z: bz,
        scaleX: 0.78 + rand() * 0.68,
        scaleY: b === 'cryo_timber' ? 1.05 + rand() * 0.95 : b === 'red_forest' ? 0.85 + rand() * 0.7 : 0.65 + rand() * 0.5,
        rotY: rand() * Math.PI * 2,
        tint: b === 'cryo_timber' || b === 'red_forest' ? (rand() < 0.68 ? 0 : 1) : 2,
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

  // --- 3e. Dual SW Red Bamboo Fields & Crimson Red Forest: Lush Red Bushes (ground + cliff plateaus!) & Riverside Pinwheel Stalks (Image 3!) ---
  if (centerDist < WORLD_CHUNK_PROP_MAX_RADIUS - 10 && (chunkBiome === 'cryo_timber' || chunkBiome === 'red_forest')) {
    const bushTarget = chunkBiome === 'red_forest' ? 18 : 10;
    for (let i = 0; i < bushTarget; i++) {
      const bx = minX + rand() * CHUNK_SIZE;
      const bz = minZ + rand() * CHUNK_SIZE;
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
      if (isGameplayClearZone(tx, tz, oreNodes, 1.0)) continue;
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
      if (isGameplayClearZone(px, pz, oreNodes, 0.5)) continue;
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
      if (isGameplayClearZone(px, pz, oreNodes, 1.0) || isPointInRockyRiver(px, pz, 0.8)) continue;
      if (getTerrainSlope(px, pz) > 0.44) continue;
      const py = getTerrainHeight(px, pz);
      if (py < ROCKY_RIVER_WATER_Y + 0.1 || py > 22) continue;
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
      if (isGameplayClearZone(tx, tz, oreNodes, 0.6) || isPointInRockyRiver(tx, tz, 0.5)) continue;
      if (getTerrainSlope(tx, tz) > 0.42) continue;
      const ty = getTerrainHeight(tx, tz);
      if (ty < ROCKY_RIVER_WATER_Y + 0.15 || ty > 22) continue;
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
      if (isGameplayClearZone(rx, rz, oreNodes, 0.4) || isPointInRockyRiver(rx, rz, 0.9)) continue;
      if (getTerrainSlope(rx, rz) > 0.48) continue;
      const ry = getTerrainHeight(rx, rz);
      if (ry < ROCKY_RIVER_WATER_Y + 0.15 || ry > 22) continue;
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
    if (gy > (chunkBiome === 'spire_cliffs' || chunkBiome === 'red_forest' ? 76 : chunkBiome === 'blue_crater' ? 48 : chunkBiome === 'titan_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest' ? 32 : 15)) continue;
    if ((chunkBiome === 'titan_forest' || chunkBiome === 'spire_cliffs' || chunkBiome === 'blue_crater' || chunkBiome === 'red_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest') && getTerrainSlope(gx, gz) > 0.52) continue;
    if (chunkBiome === 'dune_forest' && (getDuneSandWashMask(gx, gz) > 0.28 || getDuneInlandFactor(gx, gz) < 0.42 || rand() > getDuneInlandFactor(gx, gz))) continue;
    if (chunkBiome === 'dune_desert' && (getDesertRockPlateMask(gx, gz) < 0.25 || rand() > 0.55)) continue;
    if (chunkBiome === 'rocky_desert') continue;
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
    if (fy > (chunkBiome === 'spire_cliffs' || chunkBiome === 'red_forest' ? 76 : chunkBiome === 'blue_crater' ? 48 : chunkBiome === 'titan_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest' ? 32 : 14)) continue;
    if ((chunkBiome === 'titan_forest' || chunkBiome === 'spire_cliffs' || chunkBiome === 'blue_crater' || chunkBiome === 'red_forest' || chunkBiome === 'lake_forest' || chunkBiome === 'dune_forest') && getTerrainSlope(fx, fz) > 0.5) continue;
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
    chunkBiome === 'toxic_marsh'
  ) {
    // Low mossy forest floor rock outcrops for organic ground layering
    const outcropCount =
      chunkBiome === 'starter_meadow' ||
      chunkBiome === 'titan_forest' ||
      chunkBiome === 'cryo_timber' ||
      chunkBiome === 'toxic_marsh'
        ? 3
        : 2;
    for (let i = 0; i < outcropCount; i++) {
      const rx = minX + rand() * CHUNK_SIZE;
      const rz = minZ + rand() * CHUNK_SIZE;
      if (isGameplayClearZone(rx, rz, oreNodes, 1.5) || isPointInMarsh(rx, rz, -0.1)) continue;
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
        mossy: chunkBiome !== 'basalt_ridge' || rand() < 0.45,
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
 * - Elevated Blue Crater Lake (`BLUE_CRATER_WATER_Y = 14.0m`)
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
  if (Math.abs(z - LAKE_FOREST_CENTER_Z) <= 98 && Math.abs(x - LAKE_FOREST_CENTER_X) <= 140) {
    const axisX = getLakeForestAxisX(z);
    const halfW = getLakeForestHalfWidth(z) + 5.8;
    if (Math.abs(x - axisX) <= halfW && terrainY < LAKE_FOREST_WATER_Y - 0.01) {
      return {
        surfaceY: LAKE_FOREST_WATER_Y,
        kind: 'lake_forest',
        depth: LAKE_FOREST_WATER_Y - terrainY,
      };
    }
  }

  // 3. Coral Coast Tropical Ocean (NE archipelago & sea)
  const rOrigin = Math.hypot(x, z);
  if (rOrigin >= 285 && x > 0 && z < 0) {
    const ang = Math.atan2(z, x);
    if (ang >= -1.46 && ang <= -0.12 && terrainY < CORAL_COAST_WATER_Y - 0.01) {
      return {
        surfaceY: CORAL_COAST_WATER_Y,
        kind: 'coral_coast',
        depth: CORAL_COAST_WATER_Y - terrainY,
      };
    }
  }

  // 4. Red Forest / Crimson Bamboo River & Head/Tail Pools
  if (x >= -232 && x <= -104 && z >= 82 && z <= 242 && terrainY < RED_RIVER_WATER_Y - 0.01) {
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

  // 5. Rocky Desert Streams (SE winding cerulean streams)
  if (x >= 150 && x <= 585 && z >= 225 && z <= 600 && terrainY < ROCKY_RIVER_WATER_Y - 0.01) {
    const rd = getRockyRiverInfo(x, z);
    if (rd.dist <= rd.halfWidth + 1.5) {
      return {
        surfaceY: ROCKY_RIVER_WATER_Y,
        kind: 'rocky_river',
        depth: ROCKY_RIVER_WATER_Y - terrainY,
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
      const surfaceY = getTerrainHeight(p.x, p.z) + 0.024;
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
