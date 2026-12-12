import { FactionId, ItemCategory, ItemForm, MachineId } from '../data/schema';

/**
 * Shared serializable domain types.
 * Zero Three.js or DOM dependencies — safe to run identically in browser or Node.js authoritative server.
 */

export const TILE_SIZE = 2; // 2 meters per grid cell
export const SIM_TICK_RATE = 20; // 20 Hz deterministic tick
export const SIM_FIXED_DT = 1 / SIM_TICK_RATE;
export const STORAGE_SLOT_COUNT = 24; // 6 x 4 storage crate grid
export const STORAGE_STACK_SIZE = 50; // items per stack slot

export interface ItemStack {
  item: ItemId;
  count: number;
}

/** Cardinal grid facing: 0=North(-Z), 1=East(+X), 2=South(+Z), 3=West(-X) */
export type Dir = 0 | 1 | 2 | 3;

export function dirDelta(dir: Dir): { dx: number; dz: number } {
  switch (dir) {
    case 0: return { dx: 0, dz: -1 };
    case 1: return { dx: 1, dz: 0 };
    case 2: return { dx: 0, dz: 1 };
    case 3: return { dx: -1, dz: 0 };
  }
}

export function tileKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

/** Authoritative snake_case item ID validated by `src/data/items/layer_*.ts` + Zod */
export type ItemId = string;

export type StructureType =
  | 'foundation'
  | 'ramp'
  | 'glass_foundation'
  | 'wall'
  | 'window_wall'
  | 'ramp_wall'
  | 'blast_door'
  | 'armored_fence';

export type MinerBuildingType = 'miner' | 'miner_mk2' | 'miner_mk3';
export type BeltBuildingType = 'belt' | 'belt_mk2' | 'belt_mk3' | 'belt_mk4' | 'belt_mk5';
export type PowerPoleBuildingType = 'power_pole' | 'power_pole_mk2' | 'power_pole_mk3';
export type TrainCarType = 'train_locomotive' | 'train_solid_car' | 'train_liquid_car';

export type BuildingType =
  | MinerBuildingType
  | 'drop_drill'
  | 'fluid_extractor'
  | 'well_pressurizer'
  | BeltBuildingType
  | 'splitter'
  | 'merger'
  | 'pipe'
  | 'train_track'
  | 'train_station'
  | TrainCarType
  | 'smelter'
  | 'foundry'
  | 'constructor'
  | 'assembler'
  | 'manufacturer'
  | 'refinery'
  | 'packager'
  | 'blender'
  | 'synchrotron'
  | 'transmuter'
  | 'quantum_loom'
  | 'storage'
  | PowerPoleBuildingType
  | 'solar_panel'
  | 'biomass_burner'
  | 'coal_generator'
  | 'fuel_generator'
  | 'fission_reactor'
  | 'orbital_uplink'
  | 'sink'
  | 'shell_armory'
  | 'telemetry_lab'
  | 'turret_kinetic'
  | 'turret_rail'
  | 'radar_tower'
  | 'unit_fabricator'
  | 'artillery_battery'
  | 'missile_silo'
  | 'point_defense'
  | 'shield_generator'
  | 'uesc_command_core'
  | 'uesc_power_relay'
  | 'uesc_node_extractor'
  | StructureType;

export type MachineCategory =
  | 'smelter'
  | 'foundry'
  | 'constructor'
  | 'assembler'
  | 'manufacturer'
  | 'refinery'
  | 'packager'
  | 'blender'
  | 'synchrotron'
  | 'transmuter'
  | 'quantum_loom'
  | 'fission_reactor'
  | 'shell_armory';

export type PowerStatus = 'none' | 'powered' | 'unpowered' | 'overloaded';

/** Symmetric faction/team identifier (supports Single-Player vs UESC AI and future PvP teams). */
export type TeamId = 'player' | 'uesc';

export function areTeamsHostile(a?: TeamId, b?: TeamId): boolean {
  return (a ?? 'player') !== (b ?? 'player');
}

export interface SalvageCrateEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  sourceBuildingName: string;
  teamId: TeamId;
  items: Partial<Record<ItemId, number>>;
  createdTick: number;
}

export interface PowerLine {
  id: string;
  fromKey: string; // tileKey(gx, gz)
  toKey: string; // tileKey(gx, gz)
}

export interface ZiplineEntity {
  id: string;
  /** World base anchor position where player stood when confirming deployment */
  startX: number;
  startY: number;
  startZ: number;
  /** World base anchor position where player aimed (up to 25m away) when confirming deployment */
  endX: number;
  endY: number;
  endZ: number;
  ownerId?: string;
}

/** Smooth C1 Hermite spline segment for TR-00 Maglev Unirail tracks and TS-01 Station built-in rails. */
export interface RailSegmentEntity {
  id: string;
  startX: number;
  startY: number;
  startZ: number;
  startTx: number;
  startTz: number;
  endX: number;
  endY: number;
  endZ: number;
  endTx: number;
  endTz: number;
  style: 'ground' | 'viaduct' | 'station';
  /** Present when this rail segment is the built-in 18m guideway of a placed TS-01 Freight Station */
  stationKey?: string;
  teamId?: TeamId;
}

/** Placed TR-01 Locomotive, TR-02 Solid Cargo Car, or TR-03 Liquid Tanker Car snapped onto a Maglev Rail segment. */
export interface TrainCarEntity {
  id: string;
  carType: TrainCarType;
  railSegId: string;
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  facingSign: 1 | -1;
  teamId?: TeamId;
  consistId?: string;
  /** Solid freight stored inside TR-02 Solid Cargo Cars */
  cargoItems?: Partial<Record<ItemId, number>>;
  /** Pressurized fluids stored inside TR-03 Liquid Tanker Cars (m³) */
  cargoFluids?: Partial<Record<ItemId, number>>;
  /** Live 0..1 roof sliding hatch open factor for TR-02 when docking at TS-01 */
  hatchOpen?: number;
}

export interface TrainTimetableStop {
  /** Building tileKey(gx, gz) of the target TS-01 Maglev Freight Station */
  stationKey: string;
  /** Override transfer mode at this stop, or 'station' to obey the station's own LOAD/UNLOAD switch */
  action?: 'station' | 'load' | 'unload';
}

export interface TrainPathStep {
  segId: string;
  /** +1 traverses start->end, -1 traverses end->start */
  dirSign: 1 | -1;
  lengthM: number;
}

export type TrainConsistStatus =
  | 'idle'
  | 'en_route'
  | 'docking'
  | 'loading'
  | 'unloading'
  | 'no_path'
  | 'no_power'
  | 'no_loco';

/** An individual designated connected train consist (TRAIN-01, TRAIN-02, ...) with Satisfactory-style timetable. */
export interface TrainConsistEntity {
  id: string;
  trainNumber: number;
  name: string;
  autopilot: boolean;
  timetable: TrainTimetableStop[];
  currentStopIndex: number;
  status: TrainConsistStatus;
  statusMessage: string;
  speedMps: number;
  /** Ordered rail path steps toward the active destination station */
  path: TrainPathStep[];
  pathStepIndex: number;
  /** Distance (meters) traveled along path[pathStepIndex] by the consist's reference center */
  distAlongStepM: number;
  /** Target stop distance along the final path step (aligns freight car directly under TS-01 crane!) */
  targetStopDistM: number;
  /** Remaining seconds in active crane loading/unloading dock cycle */
  dockTimerSec: number;
  /** Total duration of active dock cycle (for 0..1 crane animation progress) */
  dockDurationSec: number;
  /** True once cargo transfer has executed at the peak of the crane cycle */
  dockTransferApplied?: boolean;
  /** Station tileKey where this consist is currently docked */
  dockedStationKey?: string;
  /** Ordered list of car IDs in physical chain order (from front to rear along initial rail) */
  carOrder: string[];
  /** Signed cumulative offsets (m) from consist reference point to each car in carOrder */
  carOffsetsM: number[];
  /** Relative orientation of each car (+1 aligned with chain forward, -1 flipped vs chain forward) */
  carChainFlip: Array<1 | -1>;
  /** Reference car position history along the traversed rail chain so trailing cars follow curves seamlessly */
  trail: Array<{ segId: string; dirSign: 1 | -1; lengthM: number }>;
  /** Distance along the last entry of `trail` where the consist reference point currently sits */
  trailHeadDistM: number;
  /** Current chain travel direction along `trail` (+1 forward along carOrder, -1 reversed push-pull) */
  chainDirSign: 1 | -1;
}

export interface DeployedClusterCharge {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  landed: boolean;
  stuckEnemyId?: string;
  ownerId?: string;
  placedTick: number;
}

export interface WorldExplosionEvent {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  createdTick: number;
  /** Optional accent color override (e.g. '#38bdf8' for EMP artillery blasts) */
  color?: string;
  /** Semantic detonation class so client VFX can spawn specialized effects (e.g. nuclear mushroom cloud) */
  kind?: 'standard' | 'emp' | 'fission';
}

export interface ArtilleryShellEntity {
  id: string;
  teamId: TeamId;
  ammoItemId: ItemId;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  peakHeightM: number;
  elapsedSec: number;
  /** Duration of pre-flight silo blast-door opening, ignition & vertical shaft liftoff sequence (sec) */
  launchPrepSec?: number;
  flightDurationSec: number;
  x: number;
  y: number;
  z: number;
  splashRadius: number;
  unitDamage: number;
  buildingDamage: number;
  empDurationSec?: number;
  /** Interception HP pool (CIWS-01 point-defense turrets must focus-fire this down to destroy the shell mid-air) */
  interceptHp?: number;
  color: string;
}

export type MissileWarheadType = 'he' | 'emp' | 'fission';

export interface StrategicMissileEntity {
  id: string;
  teamId: TeamId;
  warheadType: MissileWarheadType;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  peakHeightM: number;
  elapsedSec: number;
  /** Duration of pre-flight silo blast-door opening, ignition & vertical shaft liftoff sequence (sec) */
  launchPrepSec?: number;
  flightDurationSec: number;
  x: number;
  y: number;
  z: number;
  splashRadius: number;
  unitDamage: number;
  buildingDamage: number;
  empDurationSec?: number;
  falloutDurationSec?: number;
  falloutRadiusM?: number;
  /** Interception HP pool (CIWS-01 point-defense turrets chip this down to shoot missiles out of the sky!) */
  interceptHp: number;
  color: string;
  /** True for separated MIRV cluster submunitions diving independently onto individual precision targets */
  isSubmunition?: boolean;
  /** 0..3 submunition index for staggered separation & RV-1..RV-4 telemetry */
  submunitionIndex?: number;
  /** Up to 4 precise submunition ground targets carried by a MIRV Cluster booster prior to mid-flight split */
  subTargets?: Array<{ x: number; z: number }>;
  /** Normalized flight progress (0..1) at which a MIRV Cluster carrier separates into its 4 submunitions */
  splitFlightU?: number;
  /** Mid-air lateral separation fan offset (world meters) for MIRV submunitions */
  fanX?: number;
  fanZ?: number;
}

export interface FalloutZoneEntity {
  id: string;
  x: number;
  z: number;
  radius: number;
  remainingSec: number;
  maxDurationSec: number;
  teamId: TeamId;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  tier: number;
  layer: number;
  faction: FactionId;
  form: ItemForm;
  stackSize: number;
  color: string; // Hex color for rendering & UI
  shape: 'ore' | 'ingot' | 'plate' | 'rod' | 'coil' | 'board' | 'frame' | 'core';
  category?: ItemCategory;
  energyMJ?: number;
  radiationLevel?: 'NONE' | 'MODERATE' | 'HIGH' | 'EXTREME';
  sinkPoints: number | null;
  acquisition?: string;
  isOrbitalPhasePart?: 1 | 2 | 3 | 4 | 5;
}

export interface RecipeIngredient {
  item: ItemId;
  amount: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  tier: number;
  layer: number;
  machine: MachineCategory;
  /** Authoritative Project Tau Ceti machine class */
  machineId: MachineId;
  craftTime: number; // seconds
  inputs: RecipeIngredient[];
  output: RecipeIngredient;
  /** Optional multi-output list (enables byproduct backpressure when any output buffer fills) */
  outputs?: RecipeIngredient[];
  /** Optional variable oscillating power draw across craft cycle (Synchrotron / Quantum Loom) */
  powerMW?: { min: number; max: number };
  /** Optional progression milestone / research node ID */
  unlockMilestoneId?: string;
  /** Extensible flag for future Alternate Recipes */
  isAlternate?: boolean;
}

export type BuildingCategory =
  | 'extraction'
  | 'production'
  | 'logistics'
  | 'architecture'
  | 'storage'
  | 'power'
  | 'defense'
  | 'special';

export interface BuildingCost {
  item: ItemId;
  amount: number;
}

export interface BuildingDef {
  type: BuildingType;
  code: string;
  name: string;
  faction: FactionId;
  category: BuildingCategory;
  tier: number;
  specs: string;
  shortDesc: string;
  color: string;
  requiresNode?: boolean;
  requiresFluidNode?: boolean;
  requiresGasWell?: boolean;
  /** True for AI-faction-only infrastructure (destructible by player, excluded from player Build Menu) */
  aiOnly?: boolean;
  costs: BuildingCost[];
}

export interface ResourceNode {
  id: string;
  gx: number;
  gz: number;
  resource: ItemId;
  purity: 'impure' | 'normal' | 'pure';
}

export type FloraKind = 'tree' | 'bush' | 'stone' | 'catalyst' | 'salvage' | 'artifact' | 'res_loop';

export type ChunkPropKind = 'tree' | 'bamboo' | 'coral' | 'fern' | 'boulder';

export function chunkPropKey(cx: number, cz: number, kind: ChunkPropKind, index: number): string {
  return `${cx},${cz}:${kind}:${index}`;
}

export interface FloraEntity {
  id: string;
  kind: FloraKind;
  x: number;
  z: number;
  height: number;
  seed: number;
  hp: number;
  maxHp: number;
}

export interface BeltItem {
  id: string;
  item: ItemId;
  /** Progress along this belt tile from 0.0 (entry) to 1.0 (exit) */
  progress: number;
}

export interface BuildingEntity {
  id: string;
  type: BuildingType;
  gx: number;
  gz: number;
  dir: Dir;
  /**
   * For conveyor belts: cardinal side items ENTER this tile from (`(dir + 2) % 4` = straight,
   * `(dir + 3) % 4` = smooth left 90° curve, `(dir + 1) % 4` = smooth right 90° curve).
   */
  beltEntryDir?: Dir;
  /** Active recipe ID for smelter/constructor/assembler */
  recipeId: string | null;
  /** Crafting progress in seconds */
  craftProgress: number;
  /** Buffered input items inside machine */
  inputs: Partial<Record<ItemId, number>>;
  /** Buffered output items waiting to exit front port */
  outputs: Partial<Record<ItemId, number>>;
  /** Pressurized liquid/gas buffers in cubic meters (0..50 m³) for pipes, extractors & thermal/fluid machines */
  fluidBuffers: Partial<Record<ItemId, number>>;
  /** Items riding on conveyor belt */
  beltItems: BeltItem[];
  /** Round-robin port pointer for Conveyor Splitter (outputs) & Conveyor Merger (inputs) */
  routerIndex?: number;
  /** Compact internal pass-through buffer for Conveyor Splitter & Merger (prevents sub-tick drops) */
  routerQueue?: ItemId[];
  /** Slotted 6x4 storage grid (for storage crates) */
  storageSlots: Array<ItemStack | null>;
  /** Extraction timer for miners */
  extractTimer: number;
  /** Fuel inventory inside generators */
  fuelInventory: Partial<Record<ItemId, number>>;
  /** Remaining burn time (seconds) for current fuel unit */
  fuelBurnRemaining: number;
  /** Total burn time (seconds) of the currently burning fuel unit */
  fuelBurnDuration: number;
  /** Live electrical grid state computed every tick */
  powerStatus: PowerStatus;
  gridCapacityMW: number;
  gridDemandMW: number;
  /** Installed Sekiguchi Overclock Cores (0..3 -> 100%..250% production speed) */
  overclockCores: number;
  /** Faction team that owns this building ('player' or 'uesc') */
  teamId?: TeamId;
  /** Current structural integrity HP (0 triggers destruction + 50% salvage crate drop) */
  hp?: number;
  /** Maximum structural integrity HP for this building class */
  maxHp?: number;
  /** Live world-space turret head aim yaw (radians) for automated defense turrets */
  turretYaw?: number;
  /** Live turret barrel elevation pitch (radians, negative = elevated skyward) */
  turretPitch?: number;
  /** True on ticks when this defense turret has a live hostile target in LOS */
  turretHasTarget?: boolean;
  /** Seconds remaining before next automated turret shot */
  turretCooldown?: number;
  /** Simulation tick when this turret last fired (drives 3D tracer FX) */
  turretLastShotTick?: number;
  turretShotTargetX?: number;
  turretShotTargetY?: number;
  turretShotTargetZ?: number;
  /** Ammo item ID used on last shot (drives tracer color) */
  turretLastAmmo?: ItemId;
  /** Cumulative hostile units neutralized by this turret */
  turretKills?: number;
  /** Active combat unit blueprint selected in a belt-fed UF-01 Unit Fabricator */
  unitBlueprintId?: EnemyKind;
  /** Optional custom staging/rally world coordinates for newly fabricated friendly units */
  unitRallyX?: number;
  unitRallyZ?: number;
  /** Cumulative combat units deployed by this Unit Fabricator */
  unitsDeployed?: number;
  /** Active manual fire-mission target coordinates for HT-155 Artillery Battery */
  artilleryTargetX?: number;
  artilleryTargetZ?: number;
  /** Live barrel elevation pitch angle (radians, negative = elevated skyward) for HT-155 Artillery */
  artilleryPitch?: number;
  /** Remaining queued rounds in current manual artillery fire mission */
  artillerySalvoRemaining?: number;
  /** When true, HT-155 automatically shells spotted hostile structures/units in range */
  artilleryAutoFire?: boolean;
  /** Cumulative artillery shells fired by this HT-155 battery */
  artilleryShotsFired?: number;
  /** Selected warhead class for MS-01 Strategic Missile Silo ('he' | 'emp' | 'fission') */
  missileWarheadType?: MissileWarheadType;
  /** True once MS-01 has assembled & fueled a missile ready to launch from Tactical Map */
  missileReady?: boolean;
  /** Cumulative strategic missiles launched from this MS-01 silo */
  missilesLaunched?: number;
  /** Simulation tick when this MS-01 silo last launched (drives blast-door & smoke FX) */
  missileLastLaunchTick?: number;
  /** Cumulative hostile munitions intercepted by a CIWS-01 Point-Defense turret */
  ciwsIntercepts?: number;
  /** Live world coordinates of the aerial threat currently tracked/engaged by CIWS-01 */
  ciwsActiveTargetX?: number;
  ciwsActiveTargetY?: number;
  ciwsActiveTargetZ?: number;
  /** True when CIWS-01 has an incoming aerial target inside its 85m intercept fire dome and lock delay is complete */
  ciwsEngaging?: boolean;
  /** Entity ID of the aerial threat (missile or shell) this CIWS-01 turret is currently locked onto */
  ciwsTargetId?: string;
  /** Remaining radar re-acquisition delay (sec) when CIWS-01 switches from one target to another */
  ciwsTargetSwitchDelaySec?: number;
  /** True when this CIWS-01 is receiving an active friendly RD-01 Tactical Radar fire-control data-link (155m range + smart target de-confliction) */
  ciwsRadarLinked?: boolean;
  /** Remaining EMP system-shutdown seconds (disables turrets, CIWS, artillery, silos & shield domes) */
  empDisabledSec?: number;
  /** Target configured dome projection radius in meters for SG-01 Shield Generator (12m..64m) */
  shieldRadiusM?: number;
  /** Live smoothly interpolated dome radius in meters (0 when offline/collapsed) */
  shieldCurrentRadiusM?: number;
  /** Live force-field dome integrity HP */
  shieldHp?: number;
  /** Maximum force-field dome integrity HP for the active radius */
  shieldMaxHp?: number;
  /** Capacitor reboot lockout timer (seconds) after the dome is shattered by enemy fire */
  shieldRebootSec?: number;
  /** Simulation tick when the shield dome last absorbed an attack (drives ripple flash VFX) */
  shieldLastHitTick?: number;
  /** World-space point where the last hostile attack struck the shield dome shell */
  shieldHitX?: number;
  shieldHitY?: number;
  shieldHitZ?: number;
  /** Cumulative hostile shots/shells/missiles intercepted by this SG-01 Shield Generator */
  shieldBlockedCount?: number;
  /** Optional explicit world Y seating height for elevated roof-mounted structures (e.g. Pinwheel wing CIWS-01 at y = 30.5m) */
  baseYOverride?: number;
  /** Designated station index (1, 2, 3...) for TS-01 Maglev Freight Stations */
  stationNumber?: number;
  /** Editable designated station name (e.g. 'STATION-01', 'IRON-OUTPOST') */
  stationName?: string;
  /** Freight transfer direction when a train docks at this TS-01 station ('load' or 'unload') */
  stationTransferMode?: 'load' | 'unload';
  /** Live 0..1 overhead crane loading/unloading animation phase for TS-01 */
  stationDockProgress?: number;
  /** Active transfer direction while a train is docked at this TS-01 station */
  stationDockAction?: 'load' | 'unload' | null;
  /** Consist ID currently docked at this TS-01 station */
  stationDockedConsistId?: string;
}

export type EnemyKind = 'trooper' | 'heavy_trooper' | 'spider_bot' | 'siege_walker' | 'apex_mech';
export type EnemyAlertState = 'neutral' | 'suspicious' | 'combat';
export type FriendlyUnitOrderMode = 'attack' | 'follow' | 'patrol' | 'hold';

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  /** Faction team ('uesc' hostile or 'player' friendly robot); defaults to 'uesc' for legacy saves */
  teamId?: TeamId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  guardLabel: string;
  hp: number;
  maxHp: number;
  /** Deployable frontal hard-light energy shield HP (UESC-HVY Heavy Shield Trooper) */
  shieldHp?: number;
  /** Maximum deployable frontal energy shield HP (0 / undefined for unshielded units) */
  maxShieldHp?: number;
  /** Transient ballistic shield-impact flash timer (seconds) */
  shieldHitFlash?: number;
  /** Delay before out-of-combat shield regeneration resumes (seconds) */
  shieldRechargeDelay?: number;
  /** 0.0 (neutral white) -> 0.5..0.99 (suspicious yellow) -> 1.0 (full combat red + lens flare) */
  perception: number;
  alertState: EnemyAlertState;
  attackCooldown: number;
  hitFlash: number;
  attackAnim: number;
  /** Remaining electrical stun paralysis duration in seconds (immobilizes enemy & triggers shock VFX) */
  stunTimer: number;
  patrolPhase: number;
  strafeDir: 1 | -1;
  /** True when enemy hit its territorial leash boundary and is marching back to resume patrolling its guarded zone */
  returningHome?: boolean;
  /** Optional tactical move/attack-move destination ordered from the Tactical Map or AI Commander */
  orderX?: number;
  orderZ?: number;
  /** Explicit tactical order mode for friendly combat units ('attack' | 'follow' | 'patrol' | 'hold') */
  orderMode?: FriendlyUnitOrderMode;
  /** Target player ID to escort when orderMode === 'follow' */
  followPlayerId?: string;
  /** Patrol area radius in meters when orderMode === 'patrol' */
  orderPatrolRadius?: number;
  /** True for raiding squads that march directly toward hostile buildings without home-leash tether */
  isRaider?: boolean;
  lastShotTick: number;
  lastShotTargetX?: number;
  lastShotTargetY?: number;
  lastShotTargetZ?: number;
}

/** Alias reflecting symmetric friendly + hostile autonomous combat units. */
export type CombatUnitEntity = EnemyEntity;

export type BodyEquipmentSlot = 'head' | 'body' | 'back' | 'legs';
export type EquipmentSlotType = BodyEquipmentSlot | 'hands';

export interface PlayerEquipment {
  head: ItemId | null;
  body: ItemId | null;
  back: ItemId | null;
  legs: ItemId | null;
  hands: Array<ItemId | null>;
}

export const SPIKE_GUN_MAX_AMMO = 2;
export const DUNE_WEAVER_WEB_SNARE_SEC = 2.4;
export const DUNE_WEAVER_WEB_IMMUNITY_SEC = 6.5;

export interface PlayerState {
  id: string;
  name: string;
  /** Faction team ('player' by default; supports multi-team PvP) */
  teamId?: TeamId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  /** Maximum HP natural out-of-combat regeneration can recover to (post-damage HP + 20; medkits needed beyond this) */
  regenCapHp: number;
  /** Spike bolts currently chambered in the twin-barrel Rail-Spike Launcher (0..SPIKE_GUN_MAX_AMMO) */
  spikeGunLoaded: number;
  lastDamagedTick: number;
  inventory: Partial<Record<ItemId, number>>;
  equipment: PlayerEquipment;
  /** Remaining seconds immobilized by sticky Dune-Weaver detection web silk (0 when free) */
  webbedTimer?: number;
  /** Remaining seconds of post-snare immunity preventing instant re-webbing */
  webImmunityTimer?: number;
  /** ID of the Dune-Weaver den currently snaring this player (auto-clears if neutralized) */
  webbedByDenId?: string;
  /** Continuous unprotected seconds spent inside dense Toxic Spire fog (drives ramping damage) */
  toxicExposureSec?: number;
  /** Live authoritative ramping toxic gas DPS currently afflicting this player (0 when safe or masked) */
  toxicDamagePerSec?: number;
}

export interface ToxicSpireFogState {
  /** 0..1 smooth crown opening & spore-sac inflation blend */
  eruptAmount: number;
  /** 0..1 slowly spreading ground-hugging fog blanket radius factor */
  fogSpread01: number;
}

export type OrbitalRocketFlightPhase =
  | 'docked'
  | 'ignition'
  | 'ascending'
  | 'in_orbit'
  | 'descending'
  | 'touchdown';

export const ORBITAL_ROCKET_TIMING = {
  IGNITION_SEC: 2.8,
  ASCENT_SEC: 8.2,
  ORBIT_WAIT_SEC: 22.0,
  DESCENT_SEC: 8.5,
  TOUCHDOWN_SEC: 2.5,
} as const;

export interface OrbitalRocketState {
  phase: OrbitalRocketFlightPhase;
  /** Seconds elapsed inside the current flight phase */
  phaseTimer: number;
  /** Total seconds elapsed since launch was triggered */
  missionElapsed: number;
  /** Seconds remaining until the rocket lands back on the DCON stand (0 when docked/touchdown) */
  returnEtaSec: number;
  /** Which DCON phase (1..5) this launch is delivering */
  launchedPhase: 1 | 2 | 3 | 4 | 5;
  /** Monotonically increasing launch sequence counter */
  launchSeq: number;
}

export interface TutorialProgressState {
  /** Sequential Tier 0 onboarding step index (0..6, where 6 = onboarding complete) */
  onboardingStepIndex: number;
  /** True if player clicked "Skip Onboarding" (immediately completes Tier 0 -> unlocks Tiers 1–2) */
  onboardingSkipped: boolean;
  /** Whether periodic slide-in Briefing Pop-Ups & HUD Objective Tracker are shown (ON in Survival, OFF by default in Sandbox) */
  popupsEnabled: boolean;
  /** Ordered list of explanation card IDs already triggered / unlocked in the Field Manual */
  seenCardIds: string[];
  /** Pending explanation card IDs waiting to be presented cleanly to the player */
  queuedCardIds: string[];
  /** Unlocked cards the player hasn't opened/read yet (drives unread badge on [H] / Field Manual) */
  unreadCardIds: string[];
  /** Cradle Telemetry Lab faction trees discovered by harvesting/holding exotic specimens in Survival */
  discoveredFactions: Array<'CYBERACME' | 'ARACHNE' | 'MIDA' | 'SEKIGUCHI'>;
  /** Deterministic event flags recorded by gameplay actions (e.g. scannedNode, dismantledAny, probeSpawned) */
  trackedFlags: Record<string, boolean>;
}

export interface ProgressionState {
  orbitalPhase: 1 | 2 | 3 | 4 | 5;
  phaseSubmitted: Record<string, number>;
  /** Live state of the Marathon Orbital DCON delivery rocket */
  orbitalRocket: OrbitalRocketState;
  unlockedMilestones: string[];
  unlockedResearch: string[];
  /** Currently selected HUB Milestone pinned to the HUD Objective Tracker */
  activeMilestoneId?: string | null;
  /** Items already deposited toward the currently active HUB Milestone (`itemId -> count`) */
  milestoneSubmitted?: Record<string, number>;
  /** Soft pacing dispatch cooldown (seconds) after completing a HUB Milestone */
  milestoneCooldownSec?: number;
  /** Headless onboarding, discovery, and periodic explanation card state */
  tutorial?: TutorialProgressState;
  sinkPoints: number;
  scripEarned: number;
  scripPrinted: number;
  /** True once Orbital Phase 5 Slipspace Charter Launch requirements are fulfilled */
  charterCompleted?: boolean;
  /** Playtesting flag: tracks progression & completions while keeping all builds/recipes unlocked */
  sandboxUnlockAll: boolean;
}

export type StalkStriderMode = 'dormant' | 'waking' | 'stalking' | 'frozen' | 'attacking' | 'retracting';

/** Wild predatory xenobotanical ambush plant inhabiting the Red Bamboo Fields & Crimson Red Forest (`BIO-07`). */
export interface StalkStriderEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  mode: StalkStriderMode;
  /** 0 = fully dormant vertical Red Bamboo camouflage, 1 = fully transformed M-legged movement posture */
  transformProgress: number;
  /** Continuous tripod gait cycle accumulated strictly from ground distance moved (zero foot skating) */
  walkPhase: number;
  /** 0..1 active close-range attack lunge animation progress */
  attackAnimProgress: number;
  /** True once strike damage has been applied during the current attack lunge */
  attackDealtDamage: boolean;
  /** Cooldown (seconds) between close-range lunge strikes */
  attackCooldown: number;
  /** Seconds elapsed with no player inside leash/detection before retracting back into bamboo */
  calmTimer: number;
  /** Brief hit flash timer (seconds) when damaged by Runner weapons */
  hitFlash: number;
  /** Electrical stun timer (seconds) from Arc Stun Baton */
  stunTimer: number;
  /** True on the current tick when a player within detection/leash range is looking directly at it */
  observedByPlayer: boolean;
}

export type DuneWeaverBiomeVariant = 'terracotta' | 'pale_blush';

export type DuneWeaverMode =
  | 'hidden_peek'
  | 'erupting'
  | 'stalking'
  | 'bite_lunge'
  | 'scythe_swipe'
  | 'returning'
  | 'retreating';

/** Wild desert trapdoor ambush arachnid predator (`DW-097-X` // `BIO-08`) with biome-matched camouflage. */
export interface DuneWeaverEntity {
  id: string;
  biome: 'dune_desert' | 'rocky_desert';
  variant: DuneWeaverBiomeVariant;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeY: number;
  homeZ: number;
  /** Fixed world orientation of the camouflaged trapdoor den (spider erupts forward along +denYaw) */
  denYaw: number;
  /** Live facing yaw of the spider body */
  yaw: number;
  hp: number;
  maxHp: number;
  mode: DuneWeaverMode;
  /** 0..1 normalized progress for erupting, bite_lunge, scythe_swipe, and retreating */
  animProgress: number;
  /** Continuous alternating tetrapod walk cycle accumulated from ground distance moved */
  walkPhase: number;
  /** Active attack kind alternation ('bite_lunge' <-> 'scythe_swipe') */
  nextAttackKind: 'bite_lunge' | 'scythe_swipe';
  /** Bitmask of melee strike hits already applied in the current attack (bit 0 = first hit, bit 1 = second swipe) */
  attackHitMask: number;
  /** Cooldown (seconds) between melee attacks */
  attackCooldown: number;
  /** Seconds elapsed out of range / broken LOS before returning to burrow */
  calmTimer: number;
  /** Brief hit flash timer (seconds) on weapon impact */
  hitFlash: number;
  /** Electrical stun timer (seconds) from Arc Stun Baton */
  stunTimer: number;
  /** Specific detection tendril index (0..11) tripped by nearest Runner, or -1 if none */
  triggeredTendrilIndex: number;
  /** 0..1 ambient/alert glow intensity on the 12 radial detection tendrils */
  tendrilAlert01: number;
}

export type TetherUrchinWaterKind =
  | 'coral_coast'
  | 'lake_forest'
  | 'blue_crater'
  | 'lagoon'
  | 'toxic_marsh';

export type TetherUrchinMode =
  | 'dormant'
  | 'retracting'
  | 'armed'
  | 'inflating'
  | 'firing'
  | 'recharging';

/** Wild aquatic moored spine-mine organism (`BIO-11B` Tether-Urchin) living strictly in still water & ocean. */
export interface TetherUrchinEntity {
  id: string;
  waterKind: TetherUrchinWaterKind;
  x: number;
  /** Seabed anchor elevation (`getTerrainHeight(x, z)`) */
  bedY: number;
  z: number;
  /** Authoritative still-water or ocean surface elevation */
  waterSurfaceY: number;
  /** Water column depth (`waterSurfaceY - bedY >= 2.05m`) */
  waterDepth: number;
  /** Dynamic local orb center height above `bedY` (`waterDepth - 0.72m`) keeping the main body 100% submerged */
  bodyCenterOffsetY: number;
  yaw: number;
  hp: number;
  maxHp: number;
  mode: TetherUrchinMode;
  /** Normalized progress [0..1] inside the current animation phase */
  phaseProgress: number;
  /** Elapsed seconds inside the current phase */
  phaseTimeSec: number;
  /** True when returning to dormant from armed without firing (snorkel-only re-emergence) */
  reemergeOnly: boolean;
  /** Incremented on each 360° spike volley discharge so clients trigger burst SFX/VFX once */
  volleyCount: number;
  /** Brief hit flash timer (seconds) on weapon impact */
  hitFlash: number;
  /** Electrical stun timer (seconds) from Arc Stun Baton */
  stunTimer: number;
}

export type TickNestZone = 'spawn_entry' | 'dune_forest_edge' | 'interior';
export type TickNestWorldMount = 'ground' | 'wall';
export type TickNestWorldMode = 'dormant' | 'inflating' | 'rupturing' | 'cooldown' | 'destroyed';

/** Wild Crimson Fungal Ravine bio-organic spawner (`BIO-14B` Crimson Tick Brood Nest). */
export interface TickNestEntity {
  id: string;
  zone: TickNestZone;
  mountMode: TickNestWorldMount;
  x: number;
  y: number;
  z: number;
  /** Orientation yaw; for 'wall' nests, +Z (sin(yaw), cos(yaw)) points straight outward from the cliff wall */
  yaw: number;
  /** Precomputed safe floor landing point (m) in front of the nest where popping ticks touch down */
  landX: number;
  landY: number;
  landZ: number;
  hp: number;
  maxHp: number;
  mode: TickNestWorldMode;
  activeRuptureIndex: number;
  phaseTimeSec: number;
  phaseProgress: number;
  /** Incremented on every sac rupture pop so clients trigger rupture SFX once */
  spawnCount: number;
  /** Brief hit flash timer (seconds) on weapon impact */
  hitFlash: number;
  /** Electrical stun timer (seconds) from Arc Stun Baton */
  stunTimer: number;
}

export type SporeTickWorldMode = 'popping' | 'skittering' | 'coiling' | 'leaping' | 'exploding';

/** Volatile swarm xenofauna (`BIO-14A` Crimson Spore-Tick) spawned by Tick Brood Nests. */
export interface SporeTickEntity {
  id: string;
  nestId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  mode: SporeTickWorldMode;
  phaseTimeSec: number;
  phaseProgress: number;
  /** Continuous [0..1) 6-leg alternating tripod sprint cycle accumulated from distance moved */
  sprintPhase: number;
  /** Origin & target world coordinates for ballistic pop-out or homing leap arcs */
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetPlayerId?: string;
  ageSec: number;
  hitFlash: number;
  stunTimer: number;
  /** True once explosion splash damage has been applied during the 'exploding' VFX tail */
  exploded: boolean;
}

export interface StructureEntity {
  id: string;
  type: StructureType;
  gx: number;
  gz: number;
  /** Vertical elevation index (0 = ground level, 1 = +1m, 2 = +2m, ...) */
  level: number;
  /** Facing direction (uphill direction for ramps; edge side for walls/windows/ramp_walls). */
  dir: Dir;
  /** `'floor'` for decks/ramps, or `'edge_0'..'edge_3'` for perimeter walls, windows & blast doors. */
  slot: 'floor' | `edge_${Dir}`;
  /** True when an architectural `blast_door` is raised open via its wall button. */
  doorOpen?: boolean;
  /** Faction team that owns this architectural structure */
  teamId?: TeamId;
  /** Current structural HP */
  hp?: number;
  /** Max structural HP */
  maxHp?: number;
}

export type GameMode = 'sandbox' | 'survival';

export interface WarEffortState {
  /** Elapsed simulation seconds in this run (drives grace period & slow tiered escalation) */
  elapsedSec: number;
  /** Opening grace period (seconds) with zero UESC raids */
  gracePeriodSec: number;
  /** Escalation tier 0..4 driven strictly by time & UESC economy (never retaliatory!) */
  escalationTier: 0 | 1 | 2 | 3 | 4;
  /** UESC industrial stockpile produced by Sector 07 Core & active UESC Forward Extractors */
  uescStockpile: number;
  /** Countdown (seconds) until next periodic UESC raiding squad */
  nextRaidInSec: number;
  /** Countdown (seconds) until next slow UESC resource-node expansion check */
  nextExpansionInSec: number;
  /** Total periodic raiding squads launched so far */
  raidsLaunched: number;
  /** Live count of resource nodes currently occupied by UESC extractors (base + frontier) */
  uescClaimedNodes: number;
  /** Live total UESC resource extraction rate (units/min) driving unit production & raid power */
  uescExtractionPerMin?: number;
  /** Live count of surviving UESC UF-01 Unit Fabricator Bays */
  uescFabricators?: number;
  /** True when UESC extraction has been crippled and raid launches are starved */
  uescResourceStarved?: boolean;
  /** True once UESC Sector 07 Command Core is destroyed */
  uescDefeated: boolean;
  /** True once the UESC Sector 07 perimeter armored fence ring has been seeded (prevents respawning breached walls) */
  uescPerimeterSeeded?: boolean;
  /** True once the 4 cardinal UESC Armored Blast Door gates have been seeded on the compound perimeter */
  uescGatesSeeded?: boolean;
  /** True once the UESC Sector 07 starter industrial production yards have been seeded */
  uescFactorySeeded?: boolean;
  /** True once the 12 UESC perimeter defensive watchtowers (4 corners + 8 mid-wall) have been seeded */
  uescWatchtowersSeeded?: boolean;
  /** True once the 3 Pinwheel-wing rooftop CIWS-01 turrets have been mounted & legacy random plaza turrets removed */
  uescRoofCiwsSeeded?: boolean;
  /** Latest strategic alert banner for client toast / tactical log */
  lastAlertMessage?: string;
  lastAlertTick?: number;
}

export interface WorldState {
  /** Whether this run started in Sandbox (Dev) or Survival (Stable progression) mode */
  gameMode?: GameMode;
  tick: number;
  nextEntityId: number;
  nodes: Record<string, ResourceNode>; // keyed by tileKey(gx, gz)
  flora: Record<string, FloraEntity>; // harvestable trees, bushes & regolith boulders keyed by id
  /** Sparse remaining HP map for destructible streamed chunk trees, vegetation & ground rocks (0 = destroyed) */
  chunkPropHp: Record<string, number>;
  enemies: Record<string, EnemyEntity>; // Autonomous combat units (UESC hostiles + Player friendly bots)
  /** Wild Red Bamboo Forest / Red Forest ambush flora (`BIO-07` Stalk-Striders) */
  stalkStriders?: Record<string, StalkStriderEntity>;
  /** Wild desert trapdoor ambush predators (`DW-097-X` Dune-Weavers) with biome-matched camouflage */
  duneWeavers?: Record<string, DuneWeaverEntity>;
  /** Wild still-water & ocean ambush spine-mines (`BIO-11B` Tether-Urchins) with depth-adjusted seabed tethers */
  tetherUrchins?: Record<string, TetherUrchinEntity>;
  /** Wild Crimson Fungal Ravine bio-organic spawners (`BIO-14B` Crimson Tick Brood Nests) */
  tickNests?: Record<string, TickNestEntity>;
  /** Live volatile swarm Spore-Ticks (`BIO-14A`) spawned by Crimson Tick Brood Nests */
  sporeTicks?: Record<string, SporeTickEntity>;
  /** Sparse runtime state for active/dissipating Toxic Spore-Chimney (`BIO-09`) spreading ground fog */
  toxicSpireFog?: Record<string, ToxicSpireFogState>;
  buildings: Record<string, BuildingEntity>; // keyed by tileKey(gx, gz)
  structures: Record<string, StructureEntity>; // keyed by structureKey(gx, gz, level, slot)
  /** Physical 50%-refund salvage boxes dropped when buildings/structures are destroyed in combat */
  salvageCrates: SalvageCrateEntity[];
  powerLines: PowerLine[];
  ziplines: ZiplineEntity[];
  /** Placed TR-00 Maglev Unirail spline segments + TS-01 Freight Station built-in rails */
  railSegments: RailSegmentEntity[];
  /** Placed TR-01 / TR-02 / TR-03 Maglev Train cars snapped onto the rail network */
  trainCars: TrainCarEntity[];
  /** Individual designated connected train consists (TRAIN-01, TRAIN-02...) with automatic delivery timetables */
  trainConsists: TrainConsistEntity[];
  clusterCharges: DeployedClusterCharge[];
  /** Airborne ballistic artillery shells fired by HT-155 Batteries */
  artilleryShells: ArtilleryShellEntity[];
  /** Airborne strategic missiles launched by MS-01 Missile Silos */
  strategicMissiles: StrategicMissileEntity[];
  /** Temporary nuclear fallout radiation zones left by Tactical Fission warhead impacts */
  falloutZones: FalloutZoneEntity[];
  explosions: WorldExplosionEvent[];
  players: Record<string, PlayerState>;
  progression: ProgressionState;
  /** Live UESC Commander AI state (grace period, periodic raids, slow tiered expansion & victory) */
  warState?: WarEffortState;
  /** Dev Sandbox Director: toggle enemy/AI aggression on or off (Sandbox mode only; defaults to false / passive) */
  devEnemyAggression?: boolean;
  /** Dev Sandbox Director: auto-power & arm UESC defenses placed by developer (Sandbox mode only; defaults to true) */
  devAutoSupplyUesc?: boolean;
}

export interface BeltRunSegment {
  gx: number;
  gz: number;
  dir: Dir;
  entryDir: Dir;
}

/**
 * Typed Commands — every gameplay mutation flows through these serializable messages.
 * Local mode dispatches directly; multiplayer mode sends these over WebSockets to the server.
 */
export type GameCommand =
  | { type: 'JOIN_PLAYER'; playerId: string; name: string }
  | { type: 'PLAYER_MOVE'; playerId: string; x: number; y: number; z: number; yaw: number; pitch: number }
  | { type: 'HAND_MINE'; playerId: string; gx: number; gz: number }
  | { type: 'HARVEST_FLORA'; playerId: string; floraId: string }
  | { type: 'HARVEST_CHUNK_PROP'; playerId: string; propKey: string; kind: ChunkPropKind; maxHp: number }
  | {
      type: 'ATTACK_ENEMY';
      playerId: string;
      enemyId: string;
      damage: number;
      weapon: 'chisel' | 'arc_baton' | 'spike_gun' | 'pulse_rifle';
      knockbackX?: number;
      knockbackZ?: number;
    }
  | {
      type: 'PLACE_BUILDING';
      playerId: string;
      buildingType: BuildingType;
      gx: number;
      gz: number;
      dir: Dir;
      baseYOverride?: number;
    }
  | {
      type: 'PLACE_RAIL_SEGMENT';
      playerId: string;
      startX: number;
      startY: number;
      startZ: number;
      startTx: number;
      startTz: number;
      endX: number;
      endY: number;
      endZ: number;
      endTx: number;
      endTz: number;
      style: 'ground' | 'viaduct';
    }
  | { type: 'REMOVE_RAIL_SEGMENT'; playerId: string; railId: string }
  | {
      type: 'PLACE_TRAIN_CAR';
      playerId: string;
      carType: TrainCarType;
      worldX: number;
      worldY: number;
      worldZ: number;
      facingSign: 1 | -1;
    }
  | { type: 'REMOVE_TRAIN_CAR'; playerId: string; carId: string }
  | { type: 'PLACE_BELT_RUN'; playerId: string; segments: BeltRunSegment[]; beltType?: BeltBuildingType }
  | { type: 'UPGRADE_BUILDING'; playerId: string; gx: number; gz: number; targetType: BuildingType; network?: boolean }
  | { type: 'PLACE_PIPE_RUN'; playerId: string; segments: Array<{ gx: number; gz: number; dir: Dir }> }
  | { type: 'PLACE_STRUCTURE'; playerId: string; structureType: StructureType; gx: number; gz: number; level: number; dir: Dir }
  | { type: 'REMOVE_BUILDING'; playerId: string; gx: number; gz: number }
  | { type: 'REMOVE_STRUCTURE'; playerId: string; key: string }
  | { type: 'TOGGLE_STRUCTURE_DOOR'; playerId: string; key: string }
  | { type: 'FLUSH_PIPE'; playerId: string; gx: number; gz: number; network?: boolean }
  | { type: 'SET_RECIPE'; playerId: string; gx: number; gz: number; recipeId: string | null }
  | { type: 'HAND_CRAFT'; playerId: string; recipeId: string }
  | { type: 'TAKE_FROM_BUILDING'; playerId: string; gx: number; gz: number; item: ItemId; amount: number }
  | { type: 'TAKE_STORAGE_SLOT'; playerId: string; gx: number; gz: number; slotIndex: number }
  | { type: 'TAKE_ALL_STORAGE'; playerId: string; gx: number; gz: number }
  | { type: 'INSERT_INTO_BUILDING'; playerId: string; gx: number; gz: number; item: ItemId; amount: number }
  | { type: 'CONNECT_POWER'; playerId: string; fromGx: number; fromGz: number; toGx: number; toGz: number }
  | { type: 'DISCONNECT_POWER'; playerId: string; lineId: string }
  | { type: 'ADD_FUEL'; playerId: string; gx: number; gz: number; item: ItemId; amount: number }
  | { type: 'SUBMIT_ORBITAL_PART'; playerId: string; itemId: string; amount: number }
  | { type: 'SINK_ITEM'; playerId: string; gx: number; gz: number; itemId: ItemId; amount: number }
  | { type: 'PRINT_SCRIP'; playerId: string }
  | { type: 'SET_OVERCLOCK'; playerId: string; gx: number; gz: number; delta: 1 | -1 }
  | { type: 'COMPLETE_RESEARCH'; playerId: string; researchId: string }
  | { type: 'UNLOCK_MILESTONE'; playerId: string; milestoneId: string; kind: 'milestone' | 'research' }
  | { type: 'SELECT_MILESTONE'; playerId: string; milestoneId: string | null }
  | { type: 'SUBMIT_MILESTONE_PART'; playerId: string; milestoneId: string; itemId: ItemId; amount: number }
  | { type: 'COMPLETE_MILESTONE'; playerId: string; milestoneId: string }
  | { type: 'SKIP_ONBOARDING'; playerId: string }
  | { type: 'ACK_TUTORIAL_CARD'; playerId: string; cardId: string; markRead?: boolean }
  | { type: 'MARK_TUTORIAL_FLAG'; playerId: string; flag: string; value?: boolean }
  | { type: 'SET_TUTORIAL_POPUPS'; playerId: string; enabled: boolean }
  | { type: 'RESET_TUTORIAL_HINTS'; playerId: string }
  | { type: 'SET_SANDBOX_UNLOCK_ALL'; enabled: boolean }
  | { type: 'EQUIP_ITEM'; playerId: string; itemId: ItemId; handIndex?: number }
  | { type: 'UNEQUIP_ITEM'; playerId: string; slot: EquipmentSlotType; handIndex?: number }
  | { type: 'CONSUME_AMMO'; playerId: string; itemId: ItemId; amount: number }
  | { type: 'FIRE_SPIKE_GUN'; playerId: string }
  | { type: 'RELOAD_SPIKE_GUN'; playerId: string; amount?: number }
  | { type: 'CONSUME_JETPACK_FUEL'; playerId: string; itemId: ItemId; amount: number }
  | { type: 'USE_PATCH_KIT'; playerId: string }
  | {
      type: 'PLACE_ZIPLINE';
      playerId: string;
      startX: number;
      startY: number;
      startZ: number;
      endX: number;
      endY: number;
      endZ: number;
    }
  | { type: 'REMOVE_ZIPLINE'; playerId: string; ziplineId: string }
  | {
      type: 'THROW_CLUSTER_CHARGE';
      playerId: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
    }
  | { type: 'DETONATE_CLUSTER_CHARGES'; playerId: string }
  | { type: 'COLLECT_SALVAGE_CRATE'; playerId: string; crateId: string }
  | {
      type: 'ORDER_UNITS';
      playerId: string;
      unitIds: string[];
      mode?: FriendlyUnitOrderMode;
      targetX?: number;
      targetZ?: number;
      patrolRadius?: number;
    }
  | {
      type: 'SPAWN_COMBAT_UNIT';
      playerId: string;
      kind: EnemyKind;
      teamId: TeamId;
      x: number;
      z: number;
      orderX?: number;
      orderZ?: number;
      isRaider?: boolean;
      guardLabel?: string;
    }
  | { type: 'DAMAGE_BUILDING'; playerId: string; gx: number; gz: number; damage: number }
  | { type: 'DAMAGE_STRUCTURE'; playerId: string; key: string; damage: number }
  | { type: 'REPAIR_STRUCTURE'; playerId: string; key: string }
  | {
      type: 'ATTACK_BUILDING';
      playerId: string;
      gx: number;
      gz: number;
      damage: number;
      weapon: 'chisel' | 'arc_baton' | 'spike_gun' | 'pulse_rifle';
    }
  | {
      type: 'ATTACK_STRUCTURE';
      playerId: string;
      key: string;
      damage: number;
      weapon: 'chisel' | 'arc_baton' | 'spike_gun' | 'pulse_rifle';
    }
  | { type: 'TRIGGER_UESC_STEP'; playerId: string; action: 'expand' | 'raid' }
  | { type: 'SET_UNIT_BLUEPRINT'; playerId: string; gx: number; gz: number; unitKind: EnemyKind }
  | { type: 'SET_UNIT_RALLY'; playerId: string; gx: number; gz: number; rallyX: number; rallyZ: number }
  | {
      type: 'ORDER_ARTILLERY_STRIKE';
      playerId: string;
      targetX: number;
      targetZ: number;
      salvoCount?: number;
      batteryGx?: number;
      batteryGz?: number;
    }
  | {
      type: 'SET_ARTILLERY_MODE';
      playerId: string;
      gx: number;
      gz: number;
      autoFire: boolean;
      clearMission?: boolean;
    }
  | {
      type: 'SET_MISSILE_WARHEAD';
      playerId: string;
      gx: number;
      gz: number;
      warheadType: MissileWarheadType;
    }
  | {
      type: 'LAUNCH_MISSILE';
      playerId: string;
      targetX: number;
      targetZ: number;
      siloGx?: number;
      siloGz?: number;
      /** Optional 4 precise submunition strike coordinates for MIRV Cluster ICBM (WH-HE) */
      subTargets?: Array<{ x: number; z: number }>;
    }
  | {
      type: 'SET_SHIELD_RADIUS';
      playerId: string;
      gx: number;
      gz: number;
      radiusM: number;
    }
  | {
      type: 'SET_DEV_SANDBOX_CONFIG';
      playerId: string;
      enemyAggression?: boolean;
      playerTeamId?: TeamId;
      autoSupplyUesc?: boolean;
    }
  | {
      type: 'CLEAR_DEV_UNITS';
      playerId: string;
      teamId: TeamId;
      raidersOnly?: boolean;
    }
  | {
      type: 'SET_STATION_CONFIG';
      playerId: string;
      gx: number;
      gz: number;
      stationName?: string;
      transferMode?: 'load' | 'unload';
    }
  | {
      type: 'SET_TRAIN_SCHEDULE';
      playerId: string;
      consistId: string;
      name?: string;
      autopilot?: boolean;
      timetable?: TrainTimetableStop[];
      skipToNextStop?: boolean;
    }
  | {
      type: 'TRANSFER_STATION_CARGO';
      playerId: string;
      gx: number;
      gz: number;
      direction: 'deposit' | 'take';
      itemId: ItemId;
      amount: number;
    };

export interface CommandResult {
  ok: boolean;
  message?: string;
}
