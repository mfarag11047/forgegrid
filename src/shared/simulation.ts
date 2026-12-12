import { DEFAULT_FEATURE_FLAGS, getScaledPhaseTarget, ORBITAL_DCON_PHASES } from '../data/config';
import {
  getBuildingUnlockMilestone,
  HUB_MILESTONES_BY_ID,
  isBuildingUnlocked,
  isMilestoneAvailable,
  isRecipeUnlocked,
} from './milestones';
import {
  acknowledgeTutorialCard,
  createInitialTutorialState,
  ensureTutorialState,
  evaluateTutorialTriggers,
  queueTutorialCard,
  skipTier0Onboarding,
} from './tutorial';
import {
  getSegmentTurnDegrees,
  MAX_BELT_RUN_LENGTH,
  MAX_BELT_TERRAIN_SLOPE,
  MAX_BUILDING_TERRAIN_SLOPE,
  MAX_PIPE_RUN_LENGTH,
} from './beltRouter';
import {
  createDefaultPlayerEquipment,
  EQUIPMENT_SLOT_LABELS,
  getEquipmentSlotForItem,
  HAND_EQUIPMENT_SLOT_COUNT,
} from './equipment';
import {
  applyConsistPoseAlongPath,
  computeStationBuiltInRail,
  ensureStationDesignations,
  evaluateRailSegment,
  findRailPathToStation,
  getRailSegmentLength,
  isTrainCarType,
  resolveTrainCarPlacement,
  STATION_FLUID_CAPACITY,
  STATION_SOLID_CAPACITY,
  syncTrainConsists,
  TRAIN_ACCEL_MPS2,
  TRAIN_BRAKE_MPS2,
  TRAIN_DOCK_DURATION_SEC,
  TRAIN_LIQUID_CAR_CAPACITY,
  TRAIN_MAX_SPEED_MPS,
  TRAIN_SOLID_CAR_CAPACITY,
} from './trainSystem';
import {
  PLAYER_EYE_HEIGHT,
  raycastCombatObstacles,
  resolveEnemyMovement,
} from './collision';
import {
  ARTILLERY_AIM_TOLERANCE_RAD,
  ARTILLERY_DEFAULT_PITCH_RAD,
  ARTILLERY_MAX_RANGE_M,
  ARTILLERY_MAX_SHELLS_PER_TYPE,
  ARTILLERY_MIN_RANGE_M,
  ARTILLERY_PITCH_SPEED_RAD_S,
  ARTILLERY_SLEW_SPEED_RAD_S,
  CIWS_MAX_AMMO_PER_TYPE,
  CIWS_MISSILE_INTERCEPT_HP,
  CIWS_RADAR_RANGE_M,
  CIWS_RADAR_TRACK_RANGE_M,
  CIWS_RANGE_M,
  CIWS_SHELL_INTERCEPT_HP,
  CIWS_SOLO_TRACK_RANGE_M,
  CIWS_TARGET_SWITCH_DELAY_SEC,
  CLUSTER_SPLIT_FLIGHT_U,
  CLUSTER_STRIKE_ZONE_RADIUS_M,
  CLUSTER_SUBMUNITION_COUNT,
  CLUSTER_SUBMUNITION_SPLASH_M,
  COMBAT_UNIT_SPECS,
  computeArtilleryBallisticPitch,
  computeArtilleryMuzzleWorldPos,
  computeSalvageRefund,
  evaluateStrategicMissileArc,
  getActiveArtilleryShellProfile,
  getActiveCiwsAmmoProfile,
  getActiveRadarTowers,
  getActiveTurretAmmoProfile,
  getBuildingMaxHp,
  getDefaultUnitMaxHp,
  getDefaultUnitMaxShieldHp,
  getMissileSiloFuelM3,
  getUnitAimHeight,
  getUnitDisplayName,
  getUnitTeam,
  hasSalvageItems,
  isArtilleryShellAccepted,
  isCiwsAmmoAccepted,
  isMissileSiloBeltIngredient,
  isPointInRadarCoverage,
  isTurretAmmoAccepted,
  isTurretType,
  isUnitFabricatorIngredient,
  MAX_FRIENDLY_ARMY_UNITS,
  MISSILE_FUEL_REQUIRED_M3,
  MISSILE_LAUNCH_PREP_SEC,
  MISSILE_MIN_RANGE_M,
  MISSILE_PACKAGED_FUEL_MAP,
  MISSILE_PIPE_FUELS,
  MISSILE_PREP_TIME_SEC,
  MISSILE_WARHEAD_SPECS,
  RADAR_AERIAL_DETECT_RANGE_M,
  SHIELD_DEFAULT_RADIUS_M,
  SHIELD_REBOOT_DURATION_SEC,
  TURRET_SPECS,
  clampShieldRadiusM,
  computeShieldMaxHp,
  computeShieldPowerMW,
  getActiveShieldGenerators,
} from './combatUnits';
import { computePlayerRadiationExposure } from './radiation';
import {
  createInitialWarState,
  ensureUescBaseInfrastructure,
  executeUescNodeExpansion,
  executeUescPeriodicRaid,
  normalizeWarState,
  tickUescCommander,
  UescCommanderCallbacks,
} from './uescCommander';
import {
  FLOOR_HEIGHT,
  getBuildingBaseY,
  getFactorySurfaceInfo,
  getStructureHitPoint,
  getStructureSlot,
  getStructureWorldCenter,
  isStructureType,
  MAX_STRUCTURE_LEVEL,
  snapStructureGrid,
  STRUCTURE_HALF,
  structureKey,
} from './structures';
import { validateZiplineSpan } from './zipline';
import {
  ANY_FUEL_BURN_SECONDS,
  ANY_FUEL_PRIORITY,
  BELT_ITEM_SPACING,
  BUILDINGS,
  canUpgradeBuildingInPlace,
  CRADLE_RESEARCH_NODES,
  DROP_DRILL_MAX_BUFFER,
  FISSION_FUEL_RODS,
  FUEL_BURN_SECONDS,
  FUEL_PRIORITY,
  getBeltItemsPerMin,
  getBeltSpeedTilesPerSec,
  getBuildingAtTile,
  getBuildingBeltPortAtTile,
  getBuildingCenterWorld,
  getBuildingOccupiedTiles,
  getBuildingPipePortAtTile,
  getBuildingWorldPorts,
  getDropDrillRatePerMin,
  getMinerBaseRatePerMin,
  getNextScripThreshold,
  getOverclockPowerMult,
  getOverclockSpeedMult,
  getPowerPoleRangeTiles,
  getRecipesForMachine,
  isBeltType,
  isElectronicallyEnabledBuilding,
  isMinerType,
  isOverclockable,
  isPowerCapable,
  isPowerPoleType,
  isProcessorBuilding,
  ITEMS,
  LIQUID_GENERATOR_FUELS,
  MAX_FLUID_BUFFER,
  PLAYTEST_CRAFTING_COMPONENT_IDS,
  POWER_SPECS,
  RECIPES_BY_ID,
  THERMAL_FUEL_BURN_SECONDS,
} from './recipes';
import {
  areTeamsHostile,
  ArtilleryShellEntity,
  BuildingEntity,
  BuildingType,
  chunkPropKey,
  CommandResult,
  Dir,
  dirDelta,
  EnemyEntity,
  FriendlyUnitOrderMode,
  GameCommand,
  GameMode,
  ItemId,
  ItemStack,
  MachineCategory,
  ORBITAL_ROCKET_TIMING,
  PlayerState,
  PowerStatus,
  SPIKE_GUN_MAX_AMMO,
  DUNE_WEAVER_WEB_SNARE_SEC,
  DUNE_WEAVER_WEB_IMMUNITY_SEC,
  StalkStriderEntity,
  DuneWeaverEntity,
  TetherUrchinEntity,
  TickNestEntity,
  SporeTickEntity,
  STORAGE_SLOT_COUNT,
  STORAGE_STACK_SIZE,
  StrategicMissileEntity,
  TeamId,
  TILE_SIZE,
  tileKey,
  WorldState,
} from './types';
import {
  CHUNK_SIZE,
  computeRampingToxicGasDps,
  generateChunkContent,
  generateWorldEnemies,
  generateWorldFlora,
  generateWorldStalkStriders,
  generateWorldDuneWeavers,
  generateWorldTetherUrchins,
  generateWorldTickNests,
  getTerrainHeight,
  getTerrainSlope,
  getToxicGasExposureAt,
  getWorldOreNodes,
  isChunkBoulderMineable,
  isPointInCoralCoastWater,
  isPointInMarsh,
  isPointInRedRiver,
  isPointInRockyRiver,
  isPointNearAnyToxicSpireZone,
  TOXIC_SPIRES,
  WORLD_PLAYABLE_RADIUS,
} from './worldGen';

const CLUSTER_BLAST_RADIUS = 9.5; // meters radius of MIDA Cluster Charge demolition blast

const MAX_MACHINE_BUFFER = 50;
const CABLE_ITEM_ID: ItemId = 'part_alt_wire';
const PIPE_FLOW_PER_SEC = 5.0; // 300 m³/min fluid pipe throughput
const FLUID_EXTRACTOR_PER_SEC = 2.0; // 120 m³/min Coolant Water extraction
const THERMAL_GEN_WATER_PER_SEC = 0.75; // 45 m³/min Coolant Water at 75 MW
const FISSION_WATER_PER_SEC = 4.0; // 240 m³/min Coolant Water at 2,500 MW
const THERMAL_FUEL_PRIORITY: ItemId[] = ['ore_carbonite', 'part_coke', 'fuel_comp_carb'];
const FISSION_FUEL_PRIORITY: ItemId[] = ['nuc_iso_rod', 'nuc_breed_rod', 'nuc_anom_rod'];

function itemLabel(itemId: ItemId): string {
  return ITEMS[itemId]?.name ?? itemId.replace(/_/g, ' ');
}

/**
 * Checks whether a milestone or Cradle Telemetry research node is accessible.
 * When `state.progression.sandboxUnlockAll` is true (default during playtesting),
 * everything remains unlocked while milestone completions are still tracked normally.
 */
export function isMilestoneUnlocked(state: WorldState, milestoneId?: string): boolean {
  if (!milestoneId || state.progression.sandboxUnlockAll) return true;
  return (
    state.progression.unlockedMilestones.includes(milestoneId) ||
    state.progression.unlockedResearch.includes(milestoneId)
  );
}

export interface FactorySimulationOptions {
  initialState?: WorldState;
  mode?: GameMode;
}

/**
 * Headless deterministic factory simulation with connected-component electrical power grids.
 * Runs identically inside a browser client (single-player prototype)
 * or inside a Node.js authoritative server (multiplayer).
 */
export class FactorySimulation {
  public state: WorldState;

  constructor(initialOrOptions?: WorldState | FactorySimulationOptions) {
    let initialState: WorldState | undefined;
    let mode: GameMode = DEFAULT_FEATURE_FLAGS.UNLOCK_ALL_PROGRESSION ? 'sandbox' : 'survival';

    if (initialOrOptions) {
      if ('nodes' in initialOrOptions && 'buildings' in initialOrOptions) {
        initialState = initialOrOptions;
      } else {
        const opts = initialOrOptions as FactorySimulationOptions;
        initialState = opts.initialState;
        if (opts.mode) mode = opts.mode;
      }
    }

    this.state = initialState ?? this.createDefaultWorld(mode);
    this.normalizeLoadedState();
  }

  private normalizeLoadedState(): void {
    if (!this.state.gameMode) {
      this.state.gameMode = this.state.progression?.sandboxUnlockAll ? 'sandbox' : 'survival';
    }
    if (this.state.gameMode === 'sandbox' && this.state.devEnemyAggression === undefined) {
      this.state.devEnemyAggression = false;
    }
    if (!Array.isArray(this.state.ziplines)) {
      this.state.ziplines = [];
    }
    if (!Array.isArray(this.state.clusterCharges)) {
      this.state.clusterCharges = [];
    }
    if (!Array.isArray(this.state.explosions)) {
      this.state.explosions = [];
    }
    if (!this.state.chunkPropHp) {
      this.state.chunkPropHp = {};
    }
    if (!this.state.structures) {
      this.state.structures = {};
    }
    if (!Array.isArray(this.state.salvageCrates)) {
      this.state.salvageCrates = [];
    }
    if (!Array.isArray(this.state.railSegments)) {
      this.state.railSegments = [];
    }
    if (!Array.isArray(this.state.trainCars)) {
      this.state.trainCars = [];
    }
    if (!Array.isArray(this.state.trainConsists)) {
      this.state.trainConsists = [];
    }
    for (const b of Object.values(this.state.buildings)) {
      if (b.type === 'train_station') {
        if (!Array.isArray(b.storageSlots) || b.storageSlots.length < STORAGE_SLOT_COUNT) {
          b.storageSlots = Array.from({ length: STORAGE_SLOT_COUNT }, (_, i) => b.storageSlots?.[i] ?? null);
        }
        // Migrate any legacy inputs/outputs solid buffers cleanly into the 24-slot station storage grid
        for (const buf of [b.inputs, b.outputs]) {
          for (const [id, amt] of Object.entries(buf)) {
            if (amt && amt > 0 && ITEMS[id as ItemId]?.form === 'SOLID') {
              const moved = this.insertIntoStorageSlots(b, id as ItemId, amt);
              if (moved > 0) this.removeItem(buf, id as ItemId, moved);
            }
          }
        }
      }
    }
    ensureStationDesignations(this.state);
    if (this.state.trainCars.length > 0) {
      syncTrainConsists(this.state);
    }
    for (const b of Object.values(this.state.buildings)) {
      if (!b.teamId) b.teamId = 'player';
      if (b.teamId === 'uesc' && b.type === 'unit_fabricator' && b.unitBlueprintId === 'spider_bot') {
        b.unitBlueprintId = 'trooper';
      }
      const defMax = getBuildingMaxHp(b.type);
      if (typeof b.maxHp !== 'number' || !Number.isFinite(b.maxHp) || b.maxHp <= 0) b.maxHp = defMax;
      if (typeof b.hp !== 'number' || !Number.isFinite(b.hp)) b.hp = b.maxHp;
    }
    for (const s of Object.values(this.state.structures)) {
      if (!s.teamId) s.teamId = 'player';
      const defMax = getBuildingMaxHp(s.type);
      if (typeof s.maxHp !== 'number' || !Number.isFinite(s.maxHp) || s.maxHp <= 0) {
        s.maxHp = defMax;
        if (typeof s.hp !== 'number' || !Number.isFinite(s.hp)) s.hp = defMax;
      } else if (s.maxHp !== defMax) {
        const ratio =
          typeof s.hp === 'number' && Number.isFinite(s.hp) ? Math.max(0, Math.min(1, s.hp / s.maxHp)) : 1;
        s.maxHp = defMax;
        s.hp = Math.max(1, Math.round(defMax * ratio));
      } else if (typeof s.hp !== 'number' || !Number.isFinite(s.hp)) {
        s.hp = s.maxHp;
      }
    }
    for (const p of Object.values(this.state.players)) {
      if (!p.teamId) p.teamId = 'player';
    }
    for (const e of Object.values(this.state.enemies)) {
      if (!e.teamId) e.teamId = 'uesc';
      // Retire legacy hostile Arachne Spider Bots -> Base UESC Security Troopers (preserve Player SK-01 Recon Skitter!)
      if (e.teamId === 'uesc' && e.kind === 'spider_bot') {
        const ratio = e.maxHp > 0 ? Math.max(0.1, Math.min(1, e.hp / e.maxHp)) : 1;
        e.kind = 'trooper';
        e.maxHp = getDefaultUnitMaxHp('trooper', 'uesc');
        e.hp = Math.max(1, Math.round(e.maxHp * ratio));
      }
      const defShield = getDefaultUnitMaxShieldHp(e.kind, e.teamId);
      if (defShield > 0) {
        if (typeof e.maxShieldHp !== 'number' || !Number.isFinite(e.maxShieldHp) || e.maxShieldHp <= 0) {
          e.maxShieldHp = defShield;
        }
        if (typeof e.shieldHp !== 'number' || !Number.isFinite(e.shieldHp)) {
          e.shieldHp = e.maxShieldHp;
        }
      }
    }
    if (!this.state.stalkStriders) {
      this.state.stalkStriders = generateWorldStalkStriders(
        Object.values(this.state.nodes),
        () => `stalker_${this.state.nextEntityId++}`
      );
    }
    if (!this.state.duneWeavers) {
      this.state.duneWeavers = generateWorldDuneWeavers(
        Object.values(this.state.nodes),
        () => `weaver_${this.state.nextEntityId++}`
      );
    }
    if (!this.state.tetherUrchins) {
      this.state.tetherUrchins = generateWorldTetherUrchins(
        Object.values(this.state.nodes),
        () => `urchin_${this.state.nextEntityId++}`
      );
    }
    if (!this.state.tickNests) {
      this.state.tickNests = generateWorldTickNests(
        Object.values(this.state.nodes),
        () => `tick_nest_${this.state.nextEntityId++}`
      );
    }
    if (!this.state.sporeTicks) {
      this.state.sporeTicks = {};
    }
    normalizeWarState(this.state, this.state.gameMode ?? 'survival');
    ensureUescBaseInfrastructure(this.state, this.getUescCallbacks());
    if (!this.state.progression.orbitalRocket) {
      this.state.progression.orbitalRocket = {
        phase: 'docked',
        phaseTimer: 0,
        missionElapsed: 0,
        returnEtaSec: 0,
        launchedPhase: this.state.progression.orbitalPhase,
        launchSeq: 0,
      };
    }
  }

  /** Replaces the entire live simulation state with a validated/migrated Save State snapshot. */
  public loadState(nextState: WorldState): void {
    this.state = nextState;
    this.normalizeLoadedState();
    this.solvePowerGrids(0);
  }

  private createEmptyStorageSlots(type: BuildingType): Array<ItemStack | null> {
    return type === 'storage' || type === 'train_station'
      ? Array.from({ length: STORAGE_SLOT_COUNT }, () => null)
      : [];
  }

  private getUescCallbacks(): UescCommanderCallbacks {
    return {
      createBuilding: (type, gx, gz, dir, teamId) => this.createBuildingEntity(this.state, type, gx, gz, dir, null, teamId),
      spawnUnit: (opts) => this.spawnCombatUnit(opts),
    };
  }

  private createBuildingEntity(
    state: WorldState,
    type: BuildingType,
    gx: number,
    gz: number,
    dir: Dir,
    recipeId: string | null = null,
    teamId: TeamId = 'player'
  ): BuildingEntity {
    const id = `bld_${state.nextEntityId++}`;
    const maxHp = getBuildingMaxHp(type);
    return {
      id,
      type,
      gx,
      gz,
      dir,
      recipeId,
      craftProgress: 0,
      inputs: {},
      outputs: {},
      fluidBuffers: {},
      beltItems: [],
      storageSlots: this.createEmptyStorageSlots(type),
      extractTimer: 0,
      fuelInventory: {},
      fuelBurnRemaining: 0,
      fuelBurnDuration: 0,
      powerStatus: isPowerCapable(type) ? 'unpowered' : 'none',
      gridCapacityMW: 0,
      gridDemandMW: 0,
      overclockCores: 0,
      teamId,
      hp: maxHp,
      maxHp,
      ...(type === 'unit_fabricator' ? { unitBlueprintId: 'spider_bot' as const, unitsDeployed: 0 } : {}),
      ...(type === 'artillery_battery'
        ? {
            artilleryAutoFire: true,
            artilleryShotsFired: 0,
            turretYaw: Math.PI - dir * (Math.PI / 2),
            artilleryPitch: ARTILLERY_DEFAULT_PITCH_RAD,
          }
        : {}),
      ...(type === 'missile_silo' ? { missileWarheadType: 'he' as const, missileReady: false, missilesLaunched: 0 } : {}),
      ...(type === 'point_defense' ? { ciwsIntercepts: 0, turretYaw: Math.PI - dir * (Math.PI / 2) } : {}),
      ...(type === 'shield_generator'
        ? {
            shieldRadiusM: SHIELD_DEFAULT_RADIUS_M,
            shieldCurrentRadiusM: 0,
            shieldHp: computeShieldMaxHp(SHIELD_DEFAULT_RADIUS_M),
            shieldMaxHp: computeShieldMaxHp(SHIELD_DEFAULT_RADIUS_M),
            shieldRebootSec: 0,
            shieldBlockedCount: 0,
          }
        : {}),
    };
  }

  private createDefaultWorld(mode: GameMode = 'sandbox'): WorldState {
    const isSandbox = mode === 'sandbox';
    const state: WorldState = {
      gameMode: mode,
      tick: 0,
      nextEntityId: 1,
      nodes: {},
      flora: {},
      chunkPropHp: {},
      enemies: {},
      stalkStriders: {},
      duneWeavers: {},
      tetherUrchins: {},
      tickNests: {},
      sporeTicks: {},
      buildings: {},
      structures: {},
      salvageCrates: [],
      powerLines: [],
      ziplines: [],
      railSegments: [],
      trainCars: [],
      trainConsists: [],
      clusterCharges: [],
      artilleryShells: [],
      strategicMissiles: [],
      falloutZones: [],
      explosions: [],
      players: {},
      warState: createInitialWarState(mode),
      devEnemyAggression: isSandbox ? false : true,
      progression: {
        orbitalPhase: 1,
        phaseSubmitted: {},
        orbitalRocket: {
          phase: 'docked',
          phaseTimer: 0,
          missionElapsed: 0,
          returnEtaSec: 0,
          launchedPhase: 1,
          launchSeq: 0,
        },
        unlockedMilestones: [],
        unlockedResearch: [],
        activeMilestoneId: null,
        milestoneSubmitted: {},
        milestoneCooldownSec: 0,
        tutorial: createInitialTutorialState(mode),
        sinkPoints: 0,
        scripEarned: 0,
        scripPrinted: 0,
        sandboxUnlockAll: isSandbox ? DEFAULT_FEATURE_FLAGS.UNLOCK_ALL_PROGRESSION : false,
      },
    };

    // Starter + frontier mineral ore nodes across the Tau Ceti IV map
    const worldNodes = getWorldOreNodes();
    for (const n of worldNodes) {
      const id = `node_${state.nextEntityId++}`;
      state.nodes[tileKey(n.gx, n.gz)] = { id, ...n };
    }

    // Populate authoritative harvestable Tau Ceti trees & organic bushes across spawn & frontier
    state.flora = generateWorldFlora(worldNodes, () => `flora_${state.nextEntityId++}`);

    // Populate AI security squads (UESC Security Troopers + Arachne Spider Bots) outside the 76m spawn safe zone
    state.enemies = generateWorldEnemies(worldNodes, () => `enemy_${state.nextEntityId++}`);

    // Populate wild Red Bamboo Forest & Crimson Red Forest ambush flora (BIO-07 Stalk-Striders)
    state.stalkStriders = generateWorldStalkStriders(worldNodes, () => `stalker_${state.nextEntityId++}`);

    // Populate wild Desert Trapdoor Predators (DW-097-X Dune-Weavers) across Dune Desert, Rocky Desert & Amber Canyon
    state.duneWeavers = generateWorldDuneWeavers(worldNodes, () => `weaver_${state.nextEntityId++}`);

    // Populate wild Still-Water & Ocean Spine-Mines (BIO-11B Tether-Urchins) with depth-adjusted seabed tethers
    state.tetherUrchins = generateWorldTetherUrchins(worldNodes, () => `urchin_${state.nextEntityId++}`);

    // Populate wild Crimson Fungal Ravine Tick Brood Nests (BIO-14B) guarding Spawn Canyon, Dune Forest edge & interior
    state.tickNests = generateWorldTickNests(worldNodes, () => `tick_nest_${state.nextEntityId++}`);

    const addInitial = (type: BuildingType, gx: number, gz: number, dir: Dir, recipeId: string | null = null) => {
      const ent = this.createBuildingEntity(state, type, gx, gz, dir, recipeId);
      state.buildings[tileKey(gx, gz)] = ent;
      return ent;
    };

    // Sandbox (Dev) spawns a ready-to-inspect starter line, Monumental DCON pad, Cradle Lab & 3 Dev Supply Crates.
    // Survival (Stable Save-State) drops the Runner into an untouched landing valley to build from scratch!
    if (isSandbox) {
      // Starter automation line (Project Tau Ceti Layer 0):
      // Extractor Mk.1 3x3 (-4,-6) -> Belt (-2,-6) -> Thermal Kiln 2x3 (anchor 1,-6) -> Belt (2,-6) -> Auto-Fabricator 2x3 (anchor 5,-6) -> Belt (6,-6) -> Crate 2x3 (anchor 9,-6)
      addInitial('miner', -4, -6, 1);
      addInitial('belt', -2, -6, 1);
      addInitial('smelter', 1, -6, 1, 'rec_ingot_ferrite');
      addInitial('belt', 2, -6, 1);
      addInitial('constructor', 5, -6, 1, 'rec_part_deimos_plate');
      addInitial('belt', 6, -6, 1);
      addInitial('storage', 9, -6, 1);

      // Pre-wired starter Power Grid: Biomass Burner 2x2 (-4,-3) -> Pole (-2,-4) -> Pole (3,-4) powering Extractor, Kiln & Fabricator
      const burner = addInitial('biomass_burner', -4, -3, 1);
      burner.fuelInventory.bio_raw = 25;
      burner.fuelInventory.fuel_biocell = 10;
      addInitial('power_pole', -2, -4, 0);
      addInitial('power_pole', 3, -4, 0);

      const addWire = (ax: number, az: number, bx: number, bz: number) => {
        state.powerLines.push({
          id: `wire_${state.nextEntityId++}`,
          fromKey: tileKey(ax, az),
          toKey: tileKey(bx, bz),
        });
      };

      addWire(-4, -3, -2, -4); // Burner -> Pole 1
      addWire(-2, -4, -4, -6); // Pole 1 -> Miner
      addWire(-2, -4, 1, -6);  // Pole 1 -> Thermal Kiln
      addWire(-2, -4, 3, -4);  // Pole 1 -> Pole 2
      addWire(3, -4, 5, -6);   // Pole 2 -> Fabricator

      // Pre-placed Monumental Orbital DCON Uplink (10x10 facing North so 4 Orange IN bays face the starter factory) & Cradle Telemetry Lab (3x2 facing South)
      addInitial('orbital_uplink', 0, -18, 0);
      addInitial('telemetry_lab', -3, -10, 2);
    }

    // Playtesting Dev Supply Crates right in front of spawn (only in Sandbox mode when UNLOCK_ALL_PROGRESSION is true)
    // Stocked with every machine construction part & core/endgame crafting ingredient for instant testing.
    if (isSandbox && DEFAULT_FEATURE_FLAGS.UNLOCK_ALL_PROGRESSION) {
      const stockCrate = (gx: number, gz: number, itemIds: ItemId[]) => {
        const crate = addInitial('storage', gx, gz, 0);
        let slotIdx = 0;
        for (const id of itemIds) {
          if (slotIdx >= STORAGE_SLOT_COUNT) break;
          if (!ITEMS[id] || ITEMS[id].form !== 'SOLID') continue;
          crate.storageSlots[slotIdx++] = { item: id, count: STORAGE_STACK_SIZE };
        }
      };

      // Crate 1 (-2, 0): Every unique construction ingredient required to build all 26 machines (50x each)
      const buildMaterialIds: ItemId[] = [];
      for (const def of Object.values(BUILDINGS)) {
        for (const c of def.costs) {
          if (!buildMaterialIds.includes(c.item)) buildMaterialIds.push(c.item);
        }
      }
      stockCrate(-2, 0, buildMaterialIds);

      // Crate 2 (-5, 0): Raw Ores, Ingots, Bio/Fuels, Overclock Cores & Early Components (Layers 0–3, 50x each)
      stockCrate(-5, 0, [
        'ore_ferrite',
        'ore_cuprite',
        'ore_regolith',
        'ore_carbonite',
        'ore_aurelite',
        'ore_quartz',
        'ore_brimstone',
        'ore_cetinite',
        'ore_anomaly',
        'ingot_ferrite',
        'ingot_cuprite',
        'ingot_trax_steel',
        'ingot_aurelite',
        'ingot_cetinite',
        'ingot_jjaro',
        'bio_raw',
        'bio_sparkleaf',
        'fuel_biocell',
        'bio_catalyst',
        'core_overclock',
        'part_struct_frame',
        'part_kin_rotor',
        'part_stator',
      ]);

      // Crate 3 (2, 0): Mid-to-Endgame Crafting Components, Canisters, Quantum & Fission Supplies (Layers 4–8, 50x each)
      stockCrate(2, 0, [
        'part_silica',
        'part_opt_crys',
        'part_anom_wire',
        'elec_logic_lim',
        'elec_oscillator',
        'part_epoxy',
        'part_coke',
        'elec_fractal',
        'elec_synapse',
        'pkg_canister',
        'pkg_gas_cyl',
        'part_heat_sink',
        'part_turb_motor',
        'part_cu_powder',
        'part_press_cube',
        'fuel_volt_bat',
        'fuel_comp_carb',
        'part_stab_anom',
        'part_diamond',
        'part_dark_crys',
        'elec_super_res',
        'elec_nq_core',
        'part_sing_cell',
      ]);

      // Pre-built Dev Sandbox Ordnance Test Yard (SSW open sunlit meadow, clear of Titan mega-trees) —
      // 3x powered & fully loaded HT-155 Artillery Batteries + 3x powered & ARMED MS-01 Strategic Missile Silos
      // (HE, EMP, Tactical Fission) + 500 MW Power Hub so War Room, Tactical Map & SAT-07 strike controls can be tested immediately!
      const addOrdnanceWire = (ax: number, az: number, bx: number, bz: number) => {
        state.powerLines.push({
          id: `wire_${state.nextEntityId++}`,
          fromKey: tileKey(ax, az),
          toKey: tileKey(bx, bz),
        });
      };

      // Central Power Pole Mk.3 Hub (10 connection slots) + 2x Fuel Generators (500 MW vs 390 MW ordnance demand)
      addInitial('power_pole_mk3', -12, 24, 0);
      for (const [fgx, fgz] of [
        [-20, 31],
        [-13, 31],
      ] as const) {
        const gen = addInitial('fuel_generator', fgx, fgz, 0);
        gen.fluidBuffers.gas_ion_fuel = MAX_FLUID_BUFFER;
        addOrdnanceWire(fgx, fgz, -12, 24);
      }

      // 3x HT-155 Heavy Artillery Batteries (4x4, fully loaded with Cluster, High-Explosive & EMP 155mm shells)
      // Start in Manual Only mode so they stay fully stocked at 120 shells until you fire or toggle Auto-Fire ON.
      for (const [agx, agz] of [
        [-19, 20],
        [-14, 20],
        [-9, 20],
      ] as const) {
        const arty = addInitial('artillery_battery', agx, agz, 0);
        arty.inputs.ord_cluster = ARTILLERY_MAX_SHELLS_PER_TYPE;
        arty.inputs.ord_breach_chg = ARTILLERY_MAX_SHELLS_PER_TYPE;
        arty.inputs.ord_emp_chg = ARTILLERY_MAX_SHELLS_PER_TYPE;
        arty.artilleryAutoFire = false;
        addOrdnanceWire(agx, agz, -12, 24);
      }

      // 3x MS-01 Strategic Missile Silos (5x5, ALL 3 pre-armed + extra fuel & warhead parts for repeated launches!)
      const sandboxSilos: ReadonlyArray<{ gx: number; gz: number; warhead: 'he' | 'emp' | 'fission' }> = [
        { gx: -20, gz: 25, warhead: 'he' },
        { gx: -14, gz: 25, warhead: 'emp' },
        { gx: -8, gz: 25, warhead: 'fission' },
      ];
      for (const sCfg of sandboxSilos) {
        const silo = addInitial('missile_silo', sCfg.gx, sCfg.gz, 0);
        silo.missileWarheadType = sCfg.warhead;
        silo.fluidBuffers.gas_rocket_fuel = 120; // 6 full launches (20 m3 each)
        const spec = MISSILE_WARHEAD_SPECS[sCfg.warhead];
        for (const ing of spec.ingredients) {
          silo.inputs[ing.item] = ing.amount * 5;
        }
        silo.craftProgress = MISSILE_PREP_TIME_SEC;
        silo.missileReady = true;
        addOrdnanceWire(sCfg.gx, sCfg.gz, -12, 24);
      }

      // Clear starter flora & streamed forest trees, bamboo, coral, ferns & boulders overlapping the SSW Sandbox Ordnance Test Yard so all 6 launchers are sunlit & unobstructed!
      const inOrdnancePad = (wx: number, wz: number, margin = 4) =>
        wx >= -42 - margin && wx <= -4 + margin && wz >= 38 - margin && wz <= 70 + margin;
      for (const [fId, f] of Object.entries(state.flora)) {
        if (inOrdnancePad(f.x, f.z, 9)) delete state.flora[fId];
      }
      for (let cx = -2; cx <= 1; cx++) {
        for (let cz = 0; cz <= 3; cz++) {
          const content = generateChunkContent(cx, cz, worldNodes);
          content.canopyTrees.forEach((t, i) => {
            if (inOrdnancePad(t.x, t.z, 8)) state.chunkPropHp[chunkPropKey(cx, cz, 'tree', i)] = 0;
          });
          content.bambooClusters.forEach((b, i) => {
            if (inOrdnancePad(b.x, b.z, 5)) state.chunkPropHp[chunkPropKey(cx, cz, 'bamboo', i)] = 0;
          });
          content.coralClusters.forEach((c, i) => {
            if (inOrdnancePad(c.x, c.z, 4)) state.chunkPropHp[chunkPropKey(cx, cz, 'coral', i)] = 0;
          });
          content.ferns.forEach((f, i) => {
            if (inOrdnancePad(f.x, f.z, 3)) state.chunkPropHp[chunkPropKey(cx, cz, 'fern', i)] = 0;
          });
          content.boulders.forEach((b, i) => {
            if (isChunkBoulderMineable(b) && inOrdnancePad(b.x, b.z, 4)) {
              state.chunkPropHp[chunkPropKey(cx, cz, 'boulder', i)] = 0;
            }
          });
        }
      }
    }

    // Seed UESC Sector 07 Command Core, Power Relays & Perimeter Turrets up North
    this.state = state;
    ensureUescBaseInfrastructure(state, this.getUescCallbacks());

    // Prune any harvestable flora/boulders overlapping pre-placed starter & UESC buildings
    const starterTiles: Array<{ wx: number; wz: number }> = [];
    for (const b of Object.values(state.buildings)) {
      for (const t of getBuildingOccupiedTiles(b.type, b.gx, b.gz, b.dir)) {
        starterTiles.push({ wx: t.gx * TILE_SIZE, wz: t.gz * TILE_SIZE });
      }
    }
    for (const [fId, f] of Object.entries(state.flora)) {
      const pad = f.kind === 'tree' ? 2.4 : 1.75;
      if (starterTiles.some((t) => Math.hypot(f.x - t.wx, f.z - t.wz) < pad)) {
        delete state.flora[fId];
      }
    }

    // Run one initial power evaluation so initial HUD/LED state is immediately accurate
    this.state = state;
    this.solvePowerGrids(0);
    return state;
  }

  public getConnectionCount(key: string): number {
    let count = 0;
    for (const line of this.state.powerLines) {
      if (line.fromKey === key || line.toKey === key) count++;
    }
    return count;
  }

  public dispatch(cmd: GameCommand): CommandResult {
    switch (cmd.type) {
      case 'JOIN_PLAYER': {
        if (!this.state.players[cmd.playerId]) {
          const isSurvival = this.state.gameMode === 'survival';
          // Survival starts with a realistic, tightly limited drop-pod kit so the player must scan,
          // hand-mine, harvest biomass, hand-craft early parts in [C], and build automation from scratch.
          const startingInventory: Partial<Record<ItemId, number>> = isSurvival
            ? {
                part_deimos_plate: 8,
                part_deimos_rod: 4,
                part_alt_wire: 8,
                bio_raw: 6,
                eq_patch_kit: 2,
                ammo_kin_spike: 8,
              }
            : {
                part_deimos_plate: 32,
                part_deimos_rod: 24,
                part_alt_wire: 40,
                part_cond_cable: 12,
                part_poly_conc: 20,
                part_reinf_plate: 8,
                bio_raw: 16,
                bio_sparkleaf: 20,
                ammo_kin_spike: 25,
                ammo_pulse: 60,
                eq_patch_kit: 5,
                eq_drop_drill: 3,
                ord_cluster: 8,
              };

          // Playtesting Sandbox mode: pre-fill the expanded player inventory with 1 full stack of every crafting component
          // plus 1 of each body/rig equipment piece so body slots & shortcuts are ready to test immediately
          if (!isSurvival && this.state.progression.sandboxUnlockAll) {
            for (const id of PLAYTEST_CRAFTING_COMPONENT_IDS) {
              const def = ITEMS[id];
              if (def) {
                startingInventory[id] = def.stackSize;
              }
            }
            for (const eqId of ['eq_gasmask', 'eq_hazmat', 'eq_thruster', 'eq_gliderig', 'eq_striders', 'eq_pulse_rifle'] as const) {
              if (ITEMS[eqId]) {
                startingInventory[eqId] = 1;
              }
            }
            if (ITEMS.ammo_kin_spike) {
              startingInventory.ammo_kin_spike = ITEMS.ammo_kin_spike.stackSize;
            }
            if (ITEMS.ammo_pulse) {
              startingInventory.ammo_pulse = ITEMS.ammo_pulse.stackSize;
            }
            if (ITEMS.eq_patch_kit) {
              startingInventory.eq_patch_kit = 15;
            }
            if (ITEMS.eq_drop_drill) {
              startingInventory.eq_drop_drill = 10;
            }
            if (ITEMS.ord_cluster) {
              startingInventory.ord_cluster = 25;
            }
            if (ITEMS.ord_breach_chg) {
              startingInventory.ord_breach_chg = 30;
            }
            if (ITEMS.ord_emp_chg) {
              startingInventory.ord_emp_chg = 20;
            }
            if (ITEMS.ammo_smart) {
              startingInventory.ammo_smart = 200;
            }
            if (ITEMS.pkg_rocket_fuel) {
              startingInventory.pkg_rocket_fuel = 20;
            }
            if (ITEMS.pkg_fuel) {
              startingInventory.pkg_fuel = 30;
            }
            if (ITEMS.fuel_biocell) {
              startingInventory.fuel_biocell = 50;
            }
            // Supply full Orbital DCON Phase 1 & Phase 2 charter materials so players can immediately test
            // both the DCON-P1 (5x orb_hull_plate) and DCON-P2 (100x orb_hull_plate, 100x orb_exo_rig, 10x orb_wire_loom) rocket launches
            if (ITEMS.orb_hull_plate) {
              startingInventory.orb_hull_plate = 105;
            }
            if (ITEMS.orb_exo_rig) {
              startingInventory.orb_exo_rig = 100;
            }
            if (ITEMS.orb_wire_loom) {
              startingInventory.orb_wire_loom = Math.max(startingInventory.orb_wire_loom ?? 0, 10);
            }
          }

          const initialSpikeReserve = startingInventory.ammo_kin_spike ?? 0;
          const initialSpikeLoaded = Math.min(SPIKE_GUN_MAX_AMMO, initialSpikeReserve);
          if (initialSpikeLoaded > 0) {
            const rem = initialSpikeReserve - initialSpikeLoaded;
            if (rem > 0) {
              startingInventory.ammo_kin_spike = rem;
            } else {
              delete startingInventory.ammo_kin_spike;
            }
          }

          this.state.players[cmd.playerId] = {
            id: cmd.playerId,
            name: cmd.name,
            teamId: 'player',
            x: 0,
            y: 1.7,
            z: 6,
            yaw: 0,
            pitch: -0.15,
            hp: 100,
            maxHp: 100,
            regenCapHp: 100,
            spikeGunLoaded: initialSpikeLoaded,
            lastDamagedTick: -1000,
            inventory: startingInventory,
            equipment: createDefaultPlayerEquipment(),
            webbedTimer: 0,
            webImmunityTimer: 0,
            toxicExposureSec: 0,
            toxicDamagePerSec: 0,
          };
        }
        return { ok: true };
      }

      case 'PLAYER_MOVE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const isNormalStep = Math.hypot(cmd.x - p.x, cmd.z - p.z) < 10.0;
        if ((p.webbedTimer ?? 0) > 0 && isNormalStep) {
          p.y = cmd.y;
          p.yaw = cmd.yaw;
          p.pitch = cmd.pitch;
        } else {
          p.x = cmd.x;
          p.y = cmd.y;
          p.z = cmd.z;
          p.yaw = cmd.yaw;
          p.pitch = cmd.pitch;
        }
        return { ok: true };
      }

      case 'HAND_MINE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const node = this.state.nodes[tileKey(cmd.gx, cmd.gz)];
        if (!node) return { ok: false, message: 'No ore deposit here' };
        if (ITEMS[node.resource]?.form !== 'SOLID') {
          const isGas = ITEMS[node.resource]?.form === 'GAS';
          return {
            ok: false,
            message: isGas
              ? `Use Resource Well Pressurizer WP-150 to extract ${itemLabel(node.resource)}`
              : `Use Fluid Extractor FE-02 to pump ${itemLabel(node.resource)}`,
          };
        }
        const yieldAmt = node.purity === 'pure' ? 3 : node.purity === 'normal' ? 2 : 1;
        this.addItem(p.inventory, node.resource, yieldAmt);
        ensureTutorialState(this.state).trackedFlags.handMinedOre = true;
        return { ok: true, message: `+${yieldAmt} ${itemLabel(node.resource)}` };
      }

      case 'HARVEST_FLORA': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const flora = this.state.flora[cmd.floraId];
        if (!flora) return { ok: false, message: 'Already cleared' };

        flora.hp = Math.max(0, flora.hp - 1);

        if (flora.kind === 'tree') {
          ensureTutorialState(this.state).trackedFlags.harvestedFlora = true;
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'bio_raw', 6);
            this.addItem(p.inventory, 'bio_sparkleaf', 4);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `Tree felled! +6 Tau-Ceti Biomass, +4 Raw Sparkleaf (Biomass: ${p.inventory.bio_raw ?? 0})`,
            };
          }
          this.addItem(p.inventory, 'bio_raw', 2);
          this.addItem(p.inventory, 'bio_sparkleaf', 1);
          return {
            ok: true,
            message: `+2 Tau-Ceti Biomass, +1 Raw Sparkleaf (${flora.hp}/${flora.maxHp} left)`,
          };
        } else if (flora.kind === 'stone') {
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'ore_regolith', 5);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `Regolith boulder cleared! +5 Regolith Aggregate (Total: ${p.inventory.ore_regolith ?? 0})`,
            };
          }
          this.addItem(p.inventory, 'ore_regolith', 2);
          return {
            ok: true,
            message: `+2 Regolith Aggregate (${flora.hp}/${flora.maxHp} left)`,
          };
        } else if (flora.kind === 'catalyst') {
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'bio_catalyst', 1);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `Collected +1 Anomalous Catalyst! (Total: ${p.inventory.bio_catalyst ?? 0})`,
            };
          }
          return {
            ok: true,
            message: `Extracting Anomalous Catalyst (${flora.hp}/${flora.maxHp} left)`,
          };
        } else if (flora.kind === 'salvage') {
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'bio_tissue', 2);
            this.addItem(p.inventory, 'part_deimos_plate', 2);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `UESC Pod salvaged! +2 Salvage Tissue, +2 Deimosite Plate`,
            };
          }
          this.addItem(p.inventory, 'bio_tissue', 1);
          return {
            ok: true,
            message: `+1 UESC Salvage Tissue (${flora.hp}/${flora.maxHp} left)`,
          };
        } else if (flora.kind === 'artifact') {
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'art_compiler', 1);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `Recovered +1 Compiler Artifact! (Total: ${p.inventory.art_compiler ?? 0})`,
            };
          }
          return {
            ok: true,
            message: `Stabilizing Compiler Artifact (${flora.hp}/${flora.maxHp} left)`,
          };
        } else if (flora.kind === 'res_loop') {
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'art_res_loop', 1);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `Recovered +1 Resonance Loop! (Total: ${p.inventory.art_res_loop ?? 0})`,
            };
          }
          return {
            ok: true,
            message: `Harmonizing Resonance Loop (${flora.hp}/${flora.maxHp} left)`,
          };
        } else {
          ensureTutorialState(this.state).trackedFlags.harvestedFlora = true;
          if (flora.hp <= 0) {
            this.addItem(p.inventory, 'bio_sparkleaf', 4);
            this.addItem(p.inventory, 'bio_raw', 1);
            delete this.state.flora[cmd.floraId];
            return {
              ok: true,
              message: `Flora cleared! +4 Raw Sparkleaf, +1 Tau-Ceti Biomass (Sparkleaf: ${p.inventory.bio_sparkleaf ?? 0})`,
            };
          }
          this.addItem(p.inventory, 'bio_sparkleaf', 3);
          return {
            ok: true,
            message: `+3 Raw Sparkleaf (${flora.hp}/${flora.maxHp} left)`,
          };
        }
      }

      case 'HARVEST_CHUNK_PROP': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!this.state.chunkPropHp) this.state.chunkPropHp = {};
        const maxHp = Math.max(1, Math.min(8, Math.round(cmd.maxHp)));
        const curHp = this.state.chunkPropHp[cmd.propKey] ?? maxHp;
        if (curHp <= 0) return { ok: false, message: 'Already cleared' };

        const nextHp = Math.max(0, curHp - 1);
        this.state.chunkPropHp[cmd.propKey] = nextHp;

        if (cmd.kind !== 'boulder') {
          ensureTutorialState(this.state).trackedFlags.harvestedFlora = true;
        }
        if (cmd.kind === 'boulder') {
          if (nextHp <= 0) {
            this.addItem(p.inventory, 'ore_regolith', 5);
            return {
              ok: true,
              message: `Rock outcrop mined! +5 Regolith Aggregate (Total: ${p.inventory.ore_regolith ?? 0})`,
            };
          }
          this.addItem(p.inventory, 'ore_regolith', 2);
          return {
            ok: true,
            message: `+2 Regolith Aggregate (${nextHp}/${maxHp} left)`,
          };
        } else if (cmd.kind === 'tree') {
          if (nextHp <= 0) {
            this.addItem(p.inventory, 'bio_raw', 4);
            this.addItem(p.inventory, 'bio_sparkleaf', 2);
            return {
              ok: true,
              message: `Tree felled! +4 Tau-Ceti Biomass, +2 Raw Sparkleaf (Biomass: ${p.inventory.bio_raw ?? 0})`,
            };
          }
          this.addItem(p.inventory, 'bio_raw', 2);
          this.addItem(p.inventory, 'bio_sparkleaf', 1);
          return {
            ok: true,
            message: `+2 Tau-Ceti Biomass, +1 Raw Sparkleaf (${nextHp}/${maxHp} left)`,
          };
        } else if (cmd.kind === 'bamboo') {
          if (nextHp <= 0) {
            this.addItem(p.inventory, 'bio_raw', 3);
            this.addItem(p.inventory, 'bio_sparkleaf', 2);
            return {
              ok: true,
              message: `Bamboo thicket cleared! +3 Tau-Ceti Biomass, +2 Raw Sparkleaf`,
            };
          }
          this.addItem(p.inventory, 'bio_raw', 1);
          this.addItem(p.inventory, 'bio_sparkleaf', 1);
          return {
            ok: true,
            message: `+1 Tau-Ceti Biomass, +1 Raw Sparkleaf (${nextHp}/${maxHp} left)`,
          };
        } else if (cmd.kind === 'coral') {
          if (nextHp <= 0) {
            this.addItem(p.inventory, 'bio_sparkleaf', 3);
            this.addItem(p.inventory, 'bio_raw', 2);
            return {
              ok: true,
              message: `Alien coral harvested! +3 Raw Sparkleaf, +2 Tau-Ceti Biomass`,
            };
          }
          this.addItem(p.inventory, 'bio_sparkleaf', 2);
          return {
            ok: true,
            message: `+2 Raw Sparkleaf (${nextHp}/${maxHp} left)`,
          };
        } else {
          // Woodland fern (1-hit crisp harvest)
          this.addItem(p.inventory, 'bio_sparkleaf', 3);
          return {
            ok: true,
            message: `Fern harvested! +3 Raw Sparkleaf (Total: ${p.inventory.bio_sparkleaf ?? 0})`,
          };
        }
      }

      case 'ATTACK_ENEMY': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const enemy = this.state.enemies[cmd.enemyId];
        if (!enemy) {
          const stalker = this.state.stalkStriders?.[cmd.enemyId];
          if (stalker) {
            const dmg = Math.max(1, Math.round(cmd.damage));
            stalker.hp = Math.max(0, stalker.hp - dmg);
            stalker.hitFlash = 0.2;
            stalker.calmTimer = 0;
            const distToAttacker = Math.hypot(p.x - stalker.x, p.z - stalker.z);
            if (!stalker.observedByPlayer || distToAttacker <= 5.4) {
              stalker.yaw = Math.atan2(p.x - stalker.x, p.z - stalker.z);
              if (stalker.mode === 'dormant' || stalker.mode === 'retracting') {
                stalker.mode = 'waking';
              }
            }
            let appliedStunSec = 0;
            if (cmd.weapon === 'arc_baton') {
              appliedStunSec = 2.2;
              stalker.stunTimer = Math.max(stalker.stunTimer, appliedStunSec);
              if (stalker.mode === 'attacking') {
                stalker.mode = 'frozen';
                stalker.attackAnimProgress = 0;
                stalker.attackDealtDamage = false;
              }
              stalker.attackCooldown = Math.max(stalker.attackCooldown, appliedStunSec + 0.4);
            }
            if (stalker.hp <= 0) {
              delete this.state.stalkStriders![cmd.enemyId];
              this.addItem(p.inventory, 'bio_raw', 6);
              this.addItem(p.inventory, 'bio_sparkleaf', 4);
              return {
                ok: true,
                message: 'Stalk-Strider neutralized! +6 Tau-Ceti Biomass, +4 Raw Sparkleaf',
              };
            }
            if (appliedStunSec > 0) {
              return {
                ok: true,
                message: `STUNNED Stalk-Strider (${appliedStunSec.toFixed(1)}s) -${dmg} HP (${stalker.hp}/${stalker.maxHp})`,
              };
            }
            return {
              ok: true,
              message: `Hit Stalk-Strider -${dmg} HP (${stalker.hp}/${stalker.maxHp})`,
            };
          }

          const weaver = this.state.duneWeavers?.[cmd.enemyId];
          if (!weaver) {
            const urchin = this.state.tetherUrchins?.[cmd.enemyId];
            if (!urchin) {
              const nest = this.state.tickNests?.[cmd.enemyId];
              if (nest) {
                if (nest.mode === 'destroyed') return { ok: false, message: 'Tick Nest already destroyed' };
                const dmgN = Math.max(1, Math.round(cmd.damage));
                nest.hp = Math.max(0, nest.hp - dmgN);
                nest.hitFlash = 0.22;
                let appliedStunN = 0;
                if (cmd.weapon === 'arc_baton') {
                  appliedStunN = 2.0;
                  nest.stunTimer = Math.max(nest.stunTimer, appliedStunN);
                  if (nest.mode === 'inflating') {
                    nest.mode = 'dormant';
                    nest.phaseTimeSec = 0;
                    nest.phaseProgress = 0;
                  }
                }
                if (nest.hp <= 0) {
                  nest.mode = 'destroyed';
                  nest.phaseTimeSec = 0;
                  nest.phaseProgress = 0;
                  this.addItem(p.inventory, 'bio_raw', 6);
                  this.addItem(p.inventory, 'bio_unstable', 3);
                  return {
                    ok: true,
                    message: 'Crimson Tick Nest destroyed! Spawning halted (+6 Tau-Ceti Biomass, +3 Unstable Biomass)',
                  };
                }
                if (appliedStunN > 0) {
                  return {
                    ok: true,
                    message: `STUNNED Crimson Tick Nest (${appliedStunN.toFixed(1)}s) -${dmgN} HP (${nest.hp}/${nest.maxHp})`,
                  };
                }
                return {
                  ok: true,
                  message: `Hit Crimson Tick Nest -${dmgN} HP (${nest.hp}/${nest.maxHp})`,
                };
              }

              const tick = this.state.sporeTicks?.[cmd.enemyId];
              if (tick) {
                if (tick.mode === 'exploding') return { ok: false, message: 'Spore-Tick already detonated' };
                const dmgT = Math.max(1, Math.round(cmd.damage));
                tick.hp = Math.max(0, tick.hp - dmgT);
                tick.hitFlash = 0.18;
                let appliedStunT = 0;
                if (cmd.weapon === 'arc_baton') {
                  appliedStunT = 1.5;
                  tick.stunTimer = Math.max(tick.stunTimer, appliedStunT);
                  if (tick.mode === 'coiling') {
                    tick.mode = 'skittering';
                    tick.phaseTimeSec = 0;
                    tick.phaseProgress = 0;
                  }
                }
                if (tick.hp <= 0) {
                  delete this.state.sporeTicks![cmd.enemyId];
                  this.addItem(p.inventory, 'bio_raw', 2);
                  this.addItem(p.inventory, 'bio_unstable', 1);
                  return {
                    ok: true,
                    message: 'Crimson Spore-Tick neutralized! +2 Tau-Ceti Biomass, +1 Unstable Biomass',
                  };
                }
                if (appliedStunT > 0) {
                  return {
                    ok: true,
                    message: `STUNNED Spore-Tick (${appliedStunT.toFixed(1)}s) -${dmgT} HP (${tick.hp}/${tick.maxHp})`,
                  };
                }
                return {
                  ok: true,
                  message: `Hit Crimson Spore-Tick -${dmgT} HP (${tick.hp}/${tick.maxHp})`,
                };
              }

              return { ok: false, message: 'Target already neutralized' };
            }
            const aggressionOnU = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);
            const dmgU = Math.max(1, Math.round(cmd.damage));
            urchin.hp = Math.max(0, urchin.hp - dmgU);
            urchin.hitFlash = 0.22;
            if (urchin.mode === 'dormant') {
              urchin.mode = 'retracting';
              urchin.phaseTimeSec = 0;
              urchin.phaseProgress = 0;
              urchin.reemergeOnly = false;
            } else if (aggressionOnU && urchin.mode === 'armed') {
              urchin.mode = 'inflating';
              urchin.phaseTimeSec = 0;
              urchin.phaseProgress = 0;
            }
            let appliedStunU = 0;
            if (cmd.weapon === 'arc_baton') {
              appliedStunU = 2.2;
              urchin.stunTimer = Math.max(urchin.stunTimer, appliedStunU);
              if (urchin.mode === 'inflating') {
                urchin.mode = 'recharging';
                urchin.phaseTimeSec = 0;
                urchin.phaseProgress = 0;
                urchin.reemergeOnly = false;
              }
            }
            if (urchin.hp <= 0) {
              delete this.state.tetherUrchins![cmd.enemyId];
              this.addItem(p.inventory, 'bio_raw', 5);
              this.addItem(p.inventory, 'bio_unstable', 3);
              return {
                ok: true,
                message: 'Tether-Urchin neutralized! +5 Tau-Ceti Biomass, +3 Unstable Biomass',
              };
            }
            if (appliedStunU > 0) {
              return {
                ok: true,
                message: `STUNNED Tether-Urchin (${appliedStunU.toFixed(1)}s) -${dmgU} HP (${urchin.hp}/${urchin.maxHp})`,
              };
            }
            return {
              ok: true,
              message: `Hit Tether-Urchin -${dmgU} HP (${urchin.hp}/${urchin.maxHp})`,
            };
          }
          const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);
          const dmg = Math.max(1, Math.round(cmd.damage * (weaver.mode === 'hidden_peek' ? 0.75 : 1.0)));
          weaver.hp = Math.max(0, weaver.hp - dmg);
          weaver.hitFlash = 0.22;
          weaver.calmTimer = 0;
          if (aggressionOn && (weaver.mode === 'hidden_peek' || weaver.mode === 'retreating')) {
            weaver.mode = 'erupting';
            weaver.animProgress = 0.24;
            weaver.triggeredTendrilIndex = 0;
            weaver.yaw = weaver.denYaw;
          }
          let appliedStunSec = 0;
          if (cmd.weapon === 'arc_baton' && weaver.mode !== 'hidden_peek') {
            appliedStunSec = 2.2;
            weaver.stunTimer = Math.max(weaver.stunTimer, appliedStunSec);
            if (weaver.mode === 'bite_lunge' || weaver.mode === 'scythe_swipe') {
              weaver.mode = 'stalking';
              weaver.animProgress = 0;
              weaver.attackHitMask = 0;
            }
            weaver.attackCooldown = Math.max(weaver.attackCooldown, 2.6);
          }
          if (weaver.hp <= 0) {
            delete this.state.duneWeavers![cmd.enemyId];
            this.addItem(p.inventory, 'bio_raw', 8);
            this.addItem(p.inventory, 'bio_unstable', 3);
            return {
              ok: true,
              message: 'Dune-Weaver neutralized! +8 Tau-Ceti Biomass, +3 Unstable Biomass',
            };
          }
          if (appliedStunSec > 0) {
            return {
              ok: true,
              message: `STUNNED Dune-Weaver (${appliedStunSec.toFixed(1)}s) -${dmg} HP (${weaver.hp}/${weaver.maxHp})`,
            };
          }
          return {
            ok: true,
            message: `Hit Dune-Weaver -${dmg} HP (${weaver.hp}/${weaver.maxHp})`,
          };
        }
        const enemyTeam = getUnitTeam(enemy);
        if (!areTeamsHostile(p.teamId ?? 'player', enemyTeam)) {
          return { ok: false, message: 'Friendly combat unit — ceasefire' };
        }

        const dmg = Math.max(1, Math.round(cmd.damage));
        const dmgRes = this.applyDamageToUnit(enemy, dmg, {
          sourceX: p.x,
          sourceZ: p.z,
          isEmpOrStun: cmd.weapon === 'arc_baton',
        });
        const maxChase = enemy.patrolRadius + (enemy.kind !== 'spider_bot' ? 12 : 10);
        const playerHomeDist = Math.hypot(p.x - enemy.homeX, p.z - enemy.homeZ);
        if (enemy.isRaider || playerHomeDist <= maxChase + (enemy.kind !== 'spider_bot' ? 8 : 5)) {
          enemy.returningHome = false;
          enemy.perception = 1.0;
          enemy.alertState = 'combat';
        }

        // Turn immediately toward attacker & apply knockback (extra stun punch on Arc Stun Baton!)
        enemy.yaw = Math.atan2(p.x - enemy.x, p.z - enemy.z);
        const kbMult =
          enemy.kind === 'spider_bot'
            ? cmd.weapon === 'arc_baton'
              ? 1.85
              : 0.85
            : enemy.kind === 'heavy_trooper'
              ? cmd.weapon === 'arc_baton'
                ? 0.42
                : 0.22
              : 0.45;
        if (cmd.knockbackX || cmd.knockbackZ) {
          const nx = enemy.x + (cmd.knockbackX ?? 0) * kbMult;
          const nz = enemy.z + (cmd.knockbackZ ?? 0) * kbMult;
          if (Math.hypot(nx, nz) < WORLD_PLAYABLE_RADIUS - 12 && getTerrainSlope(nx, nz) < 1.15) {
            enemy.x = nx;
            enemy.z = nz;
            enemy.y = getTerrainHeight(nx, nz);
          }
        }
        let appliedStunSec = 0;
        if (cmd.weapon === 'arc_baton') {
          // Electrical stun paralysis: knocks Heavy Trooper's energy shield offline while stunned!
          appliedStunSec = enemy.kind === 'spider_bot' ? 2.1 : enemy.kind === 'heavy_trooper' ? 1.4 : 1.65;
          enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, appliedStunSec);
          enemy.attackAnim = 0;
          enemy.attackCooldown = Math.max(enemy.attackCooldown, appliedStunSec + 0.35);
        }

        // Alert nearby same-team squadmates within 18m so security squads react cohesively
        for (const ally of Object.values(this.state.enemies)) {
          if (ally.id === enemy.id || getUnitTeam(ally) !== enemyTeam) continue;
          if (Math.hypot(ally.x - enemy.x, ally.z - enemy.z) <= 18) {
            ally.perception = Math.max(ally.perception, 0.78);
            ally.alertState = ally.perception >= 1 ? 'combat' : 'suspicious';
          }
        }

        const unitName = getUnitDisplayName(enemy);
        if (enemy.hp <= 0) {
          delete this.state.enemies[cmd.enemyId];
          if (enemy.kind === 'heavy_trooper') {
            this.addItem(p.inventory, 'part_reinf_plate', 3);
            this.addItem(p.inventory, 'part_heavy_frame', 2);
            this.addItem(p.inventory, 'elec_logic_lim', 2);
            return {
              ok: true,
              message: `${unitName} neutralized! +3 Reinf. Plate, +2 Heavy Frame, +2 Logic Limiter`,
            };
          } else if (enemy.kind === 'trooper') {
            this.addItem(p.inventory, 'part_reinf_plate', 2);
            this.addItem(p.inventory, 'part_cond_cable', 3);
            this.addItem(p.inventory, 'elec_logic_lim', 1);
            return {
              ok: true,
              message: `${unitName} neutralized! +2 Reinf. Plate, +3 Cable, +1 Logic Limiter`,
            };
          } else {
            this.addItem(p.inventory, 'part_alt_wire', 4);
            this.addItem(p.inventory, 'part_deimos_plate', 2);
            return {
              ok: true,
              message: `${unitName} destroyed! +4 Altered Wire, +2 Deimosite Plate`,
            };
          }
        }

        if (appliedStunSec > 0) {
          return {
            ok: true,
            message: `STUNNED ${unitName} (${appliedStunSec.toFixed(1)}s) -${dmg} (${enemy.hp}/${enemy.maxHp} HP${enemy.maxShieldHp ? `, ${Math.round(enemy.shieldHp ?? 0)}/${enemy.maxShieldHp} SHD` : ''})`,
          };
        }
        if (dmgRes.shieldDmg > 0 && dmgRes.hpDmg <= 0) {
          return {
            ok: true,
            message: `${dmgRes.shieldBroke ? 'SHIELD SHATTERED on ' : 'Shield hit on '}${unitName} -${dmgRes.shieldDmg} SHD (${Math.round(enemy.shieldHp ?? 0)}/${enemy.maxShieldHp ?? 0})`,
          };
        }

        return {
          ok: true,
          message: `Hit ${unitName} -${dmg} HP (${enemy.hp}/${enemy.maxHp})`,
        };
      }

      case 'PLACE_BUILDING': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (isStructureType(cmd.buildingType)) {
          return { ok: false, message: 'Use PLACE_STRUCTURE for architectural blocks' };
        }
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, cmd.buildingType)) {
          const reqM = getBuildingUnlockMilestone(cmd.buildingType);
          return {
            ok: false,
            message: reqM
              ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name} ([Tab] → 04 MILESTONES)`
              : `${BUILDINGS[cmd.buildingType].name} is locked`,
          };
        }
        const key = tileKey(cmd.gx, cmd.gz);
        const existingAtAnchor = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (existingAtAnchor && canUpgradeBuildingInPlace(existingAtAnchor.type, cmd.buildingType)) {
          return this.upgradeBuildingInPlace(p, existingAtAnchor, cmd.buildingType);
        }

        const def = BUILDINGS[cmd.buildingType];
        const footprintTiles = getBuildingOccupiedTiles(cmd.buildingType, cmd.gx, cmd.gz, cmd.dir);

        // Validate every occupied tile in single- or multi-tile footprint
        for (const ft of footprintTiles) {
          if (getBuildingAtTile(this.state.buildings, ft.gx, ft.gz)) {
            return { ok: false, message: 'Footprint blocked — tile already occupied' };
          }
          const twx = ft.gx * TILE_SIZE;
          const twz = ft.gz * TILE_SIZE;
          const ftSurf = getFactorySurfaceInfo(this.state, ft.gx, ft.gz);
          const maxSlope =
            isBeltType(cmd.buildingType) ||
            cmd.buildingType === 'splitter' ||
            cmd.buildingType === 'merger' ||
            cmd.buildingType === 'pipe' ||
            isPowerPoleType(cmd.buildingType)
              ? MAX_BELT_TERRAIN_SLOPE
              : MAX_BUILDING_TERRAIN_SLOPE;
          if (ftSurf.topLevel < 0 && getTerrainSlope(twx, twz) > maxSlope) {
            return { ok: false, message: 'Terrain too steep — build on flatter ground or Foundations' };
          }
          const blockingObstacle = Object.values(this.state.flora).find(
            (f) =>
              (f.kind === 'tree' || f.kind === 'stone') &&
              Math.hypot(f.x - twx, f.z - twz) < (f.kind === 'stone' ? Math.max(1.35, f.height * 0.95) : 1.45)
          );
          if (blockingObstacle) {
            return {
              ok: false,
              message:
                blockingObstacle.kind === 'stone'
                  ? 'Stone boulder in the way — mine it with [1] Mine first'
                  : 'Tree in the way — chop it down with [1] Mine first',
            };
          }
          const ftNode = this.state.nodes[tileKey(ft.gx, ft.gz)];
          if (ft.lx === 0 && ft.lz === 0) {
            const isMineralNode = Boolean(ftNode && ITEMS[ftNode.resource]?.acquisition === 'raw_node');
            const isFluidSource = Boolean(
              (ftNode && ITEMS[ftNode.resource]?.acquisition === 'fluid_node') || isPointInMarsh(twx, twz, 0.8)
            );
            const isGasWell = Boolean(ftNode && ITEMS[ftNode.resource]?.acquisition === 'gas_well');
            if (def.requiresNode && !isMineralNode) {
              return { ok: false, message: 'Extractor must be placed on a Solid Resource Node' };
            }
            if (def.requiresFluidNode && !isFluidSource) {
              return { ok: false, message: 'Fluid Extractor FE-02 must be placed on a Liquid Node or Marsh Pool' };
            }
            if (def.requiresGasWell && !isGasWell) {
              return { ok: false, message: 'Resource Well Pressurizer WP-150 must be placed on a Cryo-Nitrogen Gas Well (N2)' };
            }
            if (!def.requiresNode && !def.requiresFluidNode && !def.requiresGasWell && ftNode) {
              return { ok: false, message: 'Cannot place here — resource node on tile' };
            }
          } else if (ftNode) {
            return { ok: false, message: 'Cannot place here — resource node inside footprint' };
          }
        }
        for (const cost of def.costs) {
          if ((p.inventory[cost.item] ?? 0) < cost.amount) {
            return { ok: false, message: `Need ${cost.amount}x ${itemLabel(cost.item)}` };
          }
        }
        for (const cost of def.costs) {
          this.removeItem(p.inventory, cost.item, cost.amount);
        }

        let defaultRecipe: string | null = null;
        if (isProcessorBuilding(cmd.buildingType)) {
          const list = getRecipesForMachine(cmd.buildingType as MachineCategory);
          defaultRecipe = list[0]?.id ?? null;
        }

        const pTeam = p.teamId ?? 'player';
        const placed = this.createBuildingEntity(
          this.state,
          cmd.buildingType,
          cmd.gx,
          cmd.gz,
          cmd.dir,
          defaultRecipe,
          pTeam
        );
        // Dev Sandbox auto-supply: newly placed UESC defenses come pre-armed & fueled when enabled
        if (pTeam === 'uesc' && this.state.gameMode === 'sandbox' && this.state.devAutoSupplyUesc !== false) {
          if (placed.type === 'turret_kinetic') {
            placed.inputs.ammo_pulse = 80;
          } else if (placed.type === 'turret_rail') {
            placed.inputs.ammo_kin_spike = 60;
          } else if (placed.type === 'point_defense') {
            placed.inputs.ammo_smart = 120;
          } else if (placed.type === 'artillery_battery') {
            placed.inputs.ord_breach_chg = 25;
          } else if (placed.type === 'missile_silo') {
            placed.missileReady = true;
            placed.fluidBuffers.gas_rocket_fuel = 30;
          }
        }
        if (cmd.baseYOverride !== undefined) {
          placed.baseYOverride = cmd.baseYOverride;
        }
        this.state.buildings[key] = placed;
        // TS-01 Maglev Freight Station automatically registers its built-in 18m snap-ready TR-00 guideway rail!
        if (placed.type === 'train_station') {
          if (!Array.isArray(this.state.railSegments)) this.state.railSegments = [];
          this.state.railSegments = this.state.railSegments.filter((r) => r.stationKey !== key);
          const builtInRail = computeStationBuiltInRail(
            this.state,
            placed.gx,
            placed.gz,
            placed.dir,
            key,
            pTeam,
            placed.baseYOverride
          );
          // Seamlessly mate any adjacent open TR-00 rail endpoint (within 1.55m & aligned tangent) flush onto TS-01's built-in rail socket!
          for (const seg of this.state.railSegments) {
            if (seg.style === 'station') continue;
            const endToStStart = Math.hypot(seg.endX - builtInRail.startX, seg.endZ - builtInRail.startZ);
            const endToStEnd = Math.hypot(seg.endX - builtInRail.endX, seg.endZ - builtInRail.endZ);
            if (
              endToStStart <= 1.55 &&
              Math.abs(seg.endTx * builtInRail.startTx + seg.endTz * builtInRail.startTz) > 0.92
            ) {
              seg.endX = builtInRail.startX;
              seg.endY = builtInRail.startY;
              seg.endZ = builtInRail.startZ;
              seg.endTx = builtInRail.startTx;
              seg.endTz = builtInRail.startTz;
            } else if (
              endToStEnd <= 1.55 &&
              Math.abs(seg.endTx * builtInRail.endTx + seg.endTz * builtInRail.endTz) > 0.92
            ) {
              seg.endX = builtInRail.endX;
              seg.endY = builtInRail.endY;
              seg.endZ = builtInRail.endZ;
              seg.endTx = -builtInRail.endTx;
              seg.endTz = -builtInRail.endTz;
            }
            const startToStStart = Math.hypot(seg.startX - builtInRail.startX, seg.startZ - builtInRail.startZ);
            const startToStEnd = Math.hypot(seg.startX - builtInRail.endX, seg.startZ - builtInRail.endZ);
            if (
              startToStStart <= 1.55 &&
              Math.abs(seg.startTx * builtInRail.startTx + seg.startTz * builtInRail.startTz) > 0.92
            ) {
              seg.startX = builtInRail.startX;
              seg.startY = builtInRail.startY;
              seg.startZ = builtInRail.startZ;
              seg.startTx = -builtInRail.startTx;
              seg.startTz = -builtInRail.startTz;
            } else if (
              startToStEnd <= 1.55 &&
              Math.abs(seg.startTx * builtInRail.endTx + seg.startTz * builtInRail.endTz) > 0.92
            ) {
              seg.startX = builtInRail.endX;
              seg.startY = builtInRail.endY;
              seg.startZ = builtInRail.endZ;
              seg.startTx = builtInRail.endTx;
              seg.startTz = builtInRail.endTz;
            }
          }
          this.state.railSegments.push(builtInRail);
          ensureStationDesignations(this.state);
        }
        this.solvePowerGrids(0);
        return { ok: true, message: `Placed ${def.name}${pTeam === 'uesc' ? ' [UESC]' : ''}` };
      }

      case 'UPGRADE_BUILDING': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, cmd.targetType)) {
          const reqM = getBuildingUnlockMilestone(cmd.targetType);
          return {
            ok: false,
            message: reqM
              ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name}`
              : `${BUILDINGS[cmd.targetType].name} is locked`,
          };
        }
        const start = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!start) return { ok: false, message: 'No building at target tile' };
        if (!canUpgradeBuildingInPlace(start.type, cmd.targetType)) {
          return { ok: false, message: 'Cannot upgrade this unit to target tier' };
        }
        if (cmd.network && isBeltType(start.type) && isBeltType(cmd.targetType)) {
          // BFS across all directly connected Conveyor Belt segments and upgrade every belt of a different tier
          const visited = new Set<string>();
          const queue: BuildingEntity[] = [start];
          const toUpgrade: BuildingEntity[] = [];
          visited.add(tileKey(start.gx, start.gz));
          const dirs: Dir[] = [0, 1, 2, 3];
          while (queue.length > 0) {
            const cur = queue.shift()!;
            if (cur.type !== cmd.targetType) toUpgrade.push(cur);
            for (const d of dirs) {
              const { dx, dz } = dirDelta(d);
              const nk = tileKey(cur.gx + dx, cur.gz + dz);
              if (visited.has(nk)) continue;
              const nb = this.state.buildings[nk];
              if (nb && isBeltType(nb.type)) {
                visited.add(nk);
                queue.push(nb);
              }
            }
          }
          if (toUpgrade.length === 0) return { ok: false, message: 'Belt line is already at target tier' };

          // Check net cost across the whole line (including refunds from old belt tiers)
          const netDelta: Partial<Record<ItemId, number>> = {};
          const targetDef = BUILDINGS[cmd.targetType];
          for (const seg of toUpgrade) {
            for (const c of BUILDINGS[seg.type].costs) {
              netDelta[c.item] = (netDelta[c.item] ?? 0) - c.amount;
            }
            for (const c of targetDef.costs) {
              netDelta[c.item] = (netDelta[c.item] ?? 0) + c.amount;
            }
          }
          for (const [itemId, needed] of Object.entries(netDelta)) {
            if ((needed ?? 0) > 0 && (p.inventory[itemId] ?? 0) < (needed ?? 0)) {
              return { ok: false, message: `Need ${needed}x ${itemLabel(itemId)} to upgrade ${toUpgrade.length} belts` };
            }
          }
          for (const [itemId, delta] of Object.entries(netDelta)) {
            if ((delta ?? 0) > 0) this.removeItem(p.inventory, itemId, delta!);
            else if ((delta ?? 0) < 0) this.addItem(p.inventory, itemId, -delta!);
          }
          for (const seg of toUpgrade) {
            seg.type = cmd.targetType;
          }
          return {
            ok: true,
            message: `Upgraded ${toUpgrade.length}× belts to ${targetDef.name} (${getBeltItemsPerMin(cmd.targetType)}/min)`,
          };
        }
        return this.upgradeBuildingInPlace(p, start, cmd.targetType);
      }

      case 'PLACE_BELT_RUN': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const beltType = cmd.beltType && isBeltType(cmd.beltType) ? cmd.beltType : 'belt';
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, beltType)) {
          const reqM = getBuildingUnlockMilestone(beltType);
          return {
            ok: false,
            message: reqM ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name}` : `${BUILDINGS[beltType].name} is locked`,
          };
        }
        const segs = cmd.segments;
        if (!segs || segs.length === 0) return { ok: false, message: 'Empty belt run' };
        if (segs.length > MAX_BELT_RUN_LENGTH) {
          return { ok: false, message: `Belt too long (${segs.length}/${MAX_BELT_RUN_LENGTH} max)` };
        }

        const seen = new Set<string>();
        const newSegs: typeof segs = [];
        const upgradeSegs: BuildingEntity[] = [];

        for (const seg of segs) {
          const sk = tileKey(seg.gx, seg.gz);
          if (seen.has(sk)) return { ok: false, message: 'Belt path overlaps itself' };
          seen.add(sk);
          if (getSegmentTurnDegrees(seg.entryDir, seg.dir) === 180) {
            return { ok: false, message: 'Belt turn too sharp' };
          }
          const occ = getBuildingAtTile(this.state.buildings, seg.gx, seg.gz);
          if (occ) {
            if (isBeltType(occ.type)) {
              if (occ.type !== beltType) upgradeSegs.push(occ);
              continue;
            }
            return { ok: false, message: 'Belt path blocked by building' };
          }
          if (this.state.nodes[sk]) {
            return { ok: false, message: 'Belt path blocked by Resource Node' };
          }
          const wx = seg.gx * TILE_SIZE;
          const wz = seg.gz * TILE_SIZE;
          const segSurf = getFactorySurfaceInfo(this.state, seg.gx, seg.gz);
          if (segSurf.topLevel < 0 && getTerrainSlope(wx, wz) > MAX_BELT_TERRAIN_SLOPE) {
            return { ok: false, message: 'Terrain too steep along belt path' };
          }
          const obs = Object.values(this.state.flora).find(
            (f) =>
              (f.kind === 'tree' || f.kind === 'stone') &&
              Math.hypot(f.x - wx, f.z - wz) < (f.kind === 'stone' ? Math.max(1.35, f.height * 0.95) : 1.45)
          );
          if (obs) {
            return {
              ok: false,
              message:
                obs.kind === 'stone'
                  ? 'Path blocked by Regolith Boulder — mine with [1] first'
                  : 'Path blocked by Tree — chop with [1] first',
            };
          }
          newSegs.push(seg);
        }

        if (newSegs.length === 0 && upgradeSegs.length === 0) {
          return { ok: false, message: `Already ${BUILDINGS[beltType].name}` };
        }

        const beltDef = BUILDINGS[beltType];
        const netDelta: Partial<Record<ItemId, number>> = {};
        for (const cost of beltDef.costs) {
          netDelta[cost.item] = (netDelta[cost.item] ?? 0) + cost.amount * (newSegs.length + upgradeSegs.length);
        }
        for (const oldBelt of upgradeSegs) {
          for (const oldCost of BUILDINGS[oldBelt.type].costs) {
            netDelta[oldCost.item] = (netDelta[oldCost.item] ?? 0) - oldCost.amount;
          }
        }
        for (const [itemId, needed] of Object.entries(netDelta)) {
          if ((needed ?? 0) > 0 && (p.inventory[itemId] ?? 0) < (needed ?? 0)) {
            return { ok: false, message: `Need ${needed}x ${itemLabel(itemId)}` };
          }
        }
        for (const [itemId, delta] of Object.entries(netDelta)) {
          if ((delta ?? 0) > 0) this.removeItem(p.inventory, itemId, delta!);
          else if ((delta ?? 0) < 0) this.addItem(p.inventory, itemId, -delta!);
        }

        for (const oldBelt of upgradeSegs) {
          oldBelt.type = beltType;
        }
        for (const seg of newSegs) {
          const sk = tileKey(seg.gx, seg.gz);
          const ent = this.createBuildingEntity(this.state, beltType, seg.gx, seg.gz, seg.dir, null, p.teamId ?? 'player');
          ent.beltEntryDir = seg.entryDir;
          this.state.buildings[sk] = ent;
        }

        // If the final newly placed belt segment feeds cleanly into the side of an existing straight belt (with nothing behind it),
        // smoothly auto-curve that receiving belt so the two conveyor runs seamlessly blend into a single curved turn!
        if (newSegs.length > 0) {
          const lastSeg = newSegs[newSegs.length - 1];
          const ld = dirDelta(lastSeg.dir);
          const rx = lastSeg.gx + ld.dx;
          const rz = lastSeg.gz + ld.dz;
          const receiver = this.state.buildings[tileKey(rx, rz)];
          if (receiver && isBeltType(receiver.type)) {
            const incomingSide = ((lastSeg.dir + 2) % 4) as Dir;
            const receiverBack = ((receiver.dir + 2) % 4) as Dir;
            const backDelta = dirDelta(receiverBack);
            const behindReceiver = getBuildingAtTile(this.state.buildings, rx + backDelta.dx, rz + backDelta.dz);
            if (incomingSide !== receiver.dir && incomingSide !== receiverBack && !behindReceiver) {
              receiver.beltEntryDir = incomingSide;
            }
          }
        }

        const rateText = `${getBeltItemsPerMin(beltType)}/min`;
        if (newSegs.length === 0 && upgradeSegs.length > 0) {
          return {
            ok: true,
            message: `Upgraded ${upgradeSegs.length}× belt(s) to ${beltDef.name} (${rateText})`,
          };
        }
        if (upgradeSegs.length > 0) {
          return {
            ok: true,
            message: `Built ${newSegs.length}× & upgraded ${upgradeSegs.length}× ${beltDef.name} (${rateText})`,
          };
        }
        return {
          ok: true,
          message:
            newSegs.length === 1
              ? `Placed ${beltDef.name} (${rateText})`
              : `Built ${newSegs.length}× ${beltDef.name} run (${rateText})`,
        };
      }

      case 'PLACE_PIPE_RUN': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, 'pipe')) {
          const reqM = getBuildingUnlockMilestone('pipe');
          return {
            ok: false,
            message: reqM ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name}` : 'Fluid Pipe is locked',
          };
        }
        const segs = cmd.segments;
        if (!segs || segs.length === 0) return { ok: false, message: 'Empty pipeline run' };
        if (segs.length > MAX_PIPE_RUN_LENGTH) {
          return { ok: false, message: `Pipeline too long (${segs.length}/${MAX_PIPE_RUN_LENGTH} max)` };
        }

        const seen = new Set<string>();
        for (const seg of segs) {
          const sk = tileKey(seg.gx, seg.gz);
          if (seen.has(sk)) return { ok: false, message: 'Pipeline overlaps itself' };
          seen.add(sk);
          if (getBuildingAtTile(this.state.buildings, seg.gx, seg.gz)) {
            return { ok: false, message: 'Pipeline blocked by building' };
          }
          if (this.state.nodes[sk]) {
            return { ok: false, message: 'Pipeline blocked by Resource Node' };
          }
          const wx = seg.gx * TILE_SIZE;
          const wz = seg.gz * TILE_SIZE;
          const pipeSurf = getFactorySurfaceInfo(this.state, seg.gx, seg.gz);
          if (pipeSurf.topLevel < 0 && getTerrainSlope(wx, wz) > MAX_BELT_TERRAIN_SLOPE) {
            return { ok: false, message: 'Terrain too steep along pipeline' };
          }
          const obs = Object.values(this.state.flora).find(
            (f) =>
              (f.kind === 'tree' || f.kind === 'stone') &&
              Math.hypot(f.x - wx, f.z - wz) < (f.kind === 'stone' ? Math.max(1.35, f.height * 0.95) : 1.45)
          );
          if (obs) {
            return {
              ok: false,
              message:
                obs.kind === 'stone'
                  ? 'Path blocked by Regolith Boulder — mine with [1] first'
                  : 'Path blocked by Tree — chop with [1] first',
            };
          }
        }

        const pipeDef = BUILDINGS.pipe;
        for (const cost of pipeDef.costs) {
          const totalNeeded = cost.amount * segs.length;
          if ((p.inventory[cost.item] ?? 0) < totalNeeded) {
            return { ok: false, message: `Need ${totalNeeded}x ${itemLabel(cost.item)}` };
          }
        }
        for (const cost of pipeDef.costs) {
          this.removeItem(p.inventory, cost.item, cost.amount * segs.length);
        }

        for (const seg of segs) {
          const sk = tileKey(seg.gx, seg.gz);
          this.state.buildings[sk] = this.createBuildingEntity(
            this.state,
            'pipe',
            seg.gx,
            seg.gz,
            seg.dir,
            null,
            p.teamId ?? 'player'
          );
        }

        return {
          ok: true,
          message: segs.length === 1 ? 'Placed Fluid Pipe P-04' : `Built ${segs.length}× Fluid Pipe run`,
        };
      }

      case 'PLACE_STRUCTURE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, cmd.structureType)) {
          const reqM = getBuildingUnlockMilestone(cmd.structureType);
          return {
            ok: false,
            message: reqM
              ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name}`
              : `${BUILDINGS[cmd.structureType].name} is locked`,
          };
        }
        const level = Math.round(cmd.level);
        if (level < 0 || level > MAX_STRUCTURE_LEVEL) {
          return { ok: false, message: `Elevation out of range (0–${MAX_STRUCTURE_LEVEL})` };
        }
        const snappedGx = snapStructureGrid(cmd.gx);
        const snappedGz = snapStructureGrid(cmd.gz);
        const slot = getStructureSlot(cmd.structureType, cmd.dir);
        const sKey = structureKey(snappedGx, snappedGz, level, slot);
        if (this.state.structures[sKey]) {
          return { ok: false, message: 'Structure slot already occupied' };
        }
        const def = BUILDINGS[cmd.structureType];
        for (const cost of def.costs) {
          if ((p.inventory[cost.item] ?? 0) < cost.amount) {
            return { ok: false, message: `Need ${cost.amount}x ${itemLabel(cost.item)}` };
          }
        }
        for (const cost of def.costs) {
          this.removeItem(p.inventory, cost.item, cost.amount);
        }
        const stMaxHp = getBuildingMaxHp(cmd.structureType);
        this.state.structures[sKey] = {
          id: `str_${this.state.nextEntityId++}`,
          type: cmd.structureType,
          gx: snappedGx,
          gz: snappedGz,
          level,
          dir: cmd.dir,
          slot,
          teamId: p.teamId ?? 'player',
          hp: stMaxHp,
          maxHp: stMaxHp,
          ...(cmd.structureType === 'blast_door' ? { doorOpen: false } : {}),
        };
        return { ok: true, message: `Placed ${def.name}` };
      }

      case 'TOGGLE_STRUCTURE_DOOR': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const s = this.state.structures[cmd.key];
        if (!s || s.type !== 'blast_door') {
          return { ok: false, message: 'No armored door found' };
        }
        if ((s.teamId ?? 'player') !== (p.teamId ?? 'player')) {
          return {
            ok: false,
            message: 'ACCESS DENIED — UESC Security Lock (Opens for UESC units only)',
          };
        }
        s.doorOpen = !s.doorOpen;
        return {
          ok: true,
          message: s.doorOpen ? 'AR-07 Blast Door — OPEN' : 'AR-07 Blast Door — SEALED',
        };
      }

      case 'REMOVE_STRUCTURE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const s = this.state.structures[cmd.key];
        if (!s) return { ok: false, message: 'Nothing to dismantle' };
        if ((s.teamId ?? 'player') !== (p.teamId ?? 'player')) {
          return { ok: false, message: 'Cannot dismantle hostile UESC fortifications — breach with weapons or artillery' };
        }
        const def = BUILDINGS[s.type];
        for (const cost of def.costs) {
          this.addItem(p.inventory, cost.item, cost.amount);
        }
        ensureTutorialState(this.state).trackedFlags.dismantledAny = true;
        delete this.state.structures[cmd.key];
        ensureTutorialState(this.state).trackedFlags.dismantledAny = true;
        // Collapse any zipline whose anchor rested directly on this dismantled 4m×4m structure
        const { cx: stWx, cz: stWz } = getStructureWorldCenter(s.gx, s.gz);
        const stMinY = s.level * FLOOR_HEIGHT - 0.15;
        const stMaxY = (s.level + 2) * FLOOR_HEIGHT + 0.6;
        const stReach = STRUCTURE_HALF + 0.35;
        this.state.ziplines = this.state.ziplines.filter((zl) => {
          const startOn =
            Math.abs(zl.startX - stWx) <= stReach &&
            Math.abs(zl.startZ - stWz) <= stReach &&
            zl.startY >= stMinY &&
            zl.startY <= stMaxY;
          const endOn =
            Math.abs(zl.endX - stWx) <= stReach &&
            Math.abs(zl.endZ - stWz) <= stReach &&
            zl.endY >= stMinY &&
            zl.endY <= stMaxY;
          return !startOn && !endOn;
        });
        return { ok: true, message: `Dismantled ${def.name}` };
      }

      case 'FLUSH_PIPE': {
        const start = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!start || start.type !== 'pipe') {
          return { ok: false, message: 'Not a fluid pipe' };
        }
        if (!cmd.network) {
          start.fluidBuffers = {};
          return { ok: true, message: 'Flushed pipe segment' };
        }
        // BFS across all directly connected Fluid Pipe tiles
        const visited = new Set<string>();
        const queue: BuildingEntity[] = [start];
        visited.add(tileKey(start.gx, start.gz));
        const cardinalDirs: Dir[] = [0, 1, 2, 3];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          cur.fluidBuffers = {};
          for (const d of cardinalDirs) {
            const { dx, dz } = dirDelta(d);
            const nk = tileKey(cur.gx + dx, cur.gz + dz);
            if (visited.has(nk)) continue;
            const nb = this.state.buildings[nk];
            if (nb && nb.type === 'pipe') {
              visited.add(nk);
              queue.push(nb);
            }
          }
        }
        return { ok: true, message: `Flushed ${visited.size} connected pipe segment(s)` };
      }

      case 'REMOVE_BUILDING': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!b) return { ok: false, message: 'Nothing to dismantle' };
        if (areTeamsHostile(p.teamId ?? 'player', b.teamId ?? 'player')) {
          return { ok: false, message: `Cannot dismantle hostile ${BUILDINGS[b.type].name} — destroy it in combat!` };
        }
        const key = tileKey(b.gx, b.gz);

        const def = BUILDINGS[b.type];
        for (const cost of def.costs) {
          this.addItem(p.inventory, cost.item, cost.amount);
        }
        ensureTutorialState(this.state).trackedFlags.dismantledAny = true;
        for (const [item, count] of Object.entries(b.inputs)) {
          if (count) this.addItem(p.inventory, item as ItemId, count);
        }
        for (const [item, count] of Object.entries(b.outputs)) {
          if (count) this.addItem(p.inventory, item as ItemId, count);
        }
        for (const [item, count] of Object.entries(b.fuelInventory)) {
          if (count) this.addItem(p.inventory, item as ItemId, count);
        }
        for (const slot of b.storageSlots) {
          if (slot && slot.count > 0) this.addItem(p.inventory, slot.item, slot.count);
        }
        for (const bi of b.beltItems) {
          this.addItem(p.inventory, bi.item, 1);
        }
        if (b.overclockCores > 0) {
          this.addItem(p.inventory, 'core_overclock', b.overclockCores);
        }

        // Remove and refund any power cables connected to this building
        let refundedWires = 0;
        this.state.powerLines = this.state.powerLines.filter((line) => {
          if (line.fromKey === key || line.toKey === key) {
            refundedWires++;
            return false;
          }
          return true;
        });
        if (refundedWires > 0) {
          this.addItem(p.inventory, CABLE_ITEM_ID, refundedWires);
        }

        delete this.state.buildings[key];
        // Remove TS-01 Freight Station's built-in rail segment (and any cars stranded on it)
        if (b.type === 'train_station' && Array.isArray(this.state.railSegments)) {
          const removedIds = new Set(
            this.state.railSegments.filter((r) => r.stationKey === key).map((r) => r.id)
          );
          this.state.railSegments = this.state.railSegments.filter((r) => r.stationKey !== key);
          if (Array.isArray(this.state.trainCars) && removedIds.size > 0) {
            this.state.trainCars = this.state.trainCars.filter((c) => !removedIds.has(c.railSegId));
          }
          if (Array.isArray(this.state.trainConsists)) {
            for (const con of this.state.trainConsists) {
              con.timetable = con.timetable.filter((st) => st.stationKey !== key);
              if (con.dockedStationKey === key) {
                con.dockedStationKey = undefined;
                con.dockTimerSec = 0;
              }
              con.path = [];
            }
          }
          syncTrainConsists(this.state);
        }
        // Collapse any zipline anchored directly atop this dismantled building footprint
        const bTiles = getBuildingOccupiedTiles(b.type, b.gx, b.gz, b.dir);
        this.state.ziplines = this.state.ziplines.filter((zl) => {
          for (const t of bTiles) {
            const tx = t.gx * TILE_SIZE;
            const tz = t.gz * TILE_SIZE;
            const groundY = getTerrainHeight(tx, tz);
            const startOn =
              Math.abs(zl.startX - tx) <= TILE_SIZE * 0.6 &&
              Math.abs(zl.startZ - tz) <= TILE_SIZE * 0.6 &&
              zl.startY > groundY + 0.35;
            const endOn =
              Math.abs(zl.endX - tx) <= TILE_SIZE * 0.6 &&
              Math.abs(zl.endZ - tz) <= TILE_SIZE * 0.6 &&
              zl.endY > groundY + 0.35;
            if (startOn || endOn) return false;
          }
          return true;
        });
        this.solvePowerGrids(0);
        return { ok: true, message: `Dismantled ${def.name}` };
      }

      case 'CONNECT_POWER': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const a = getBuildingAtTile(this.state.buildings, cmd.fromGx, cmd.fromGz);
        const b = getBuildingAtTile(this.state.buildings, cmd.toGx, cmd.toGz);
        if (!a || !b) return { ok: false, message: 'Both endpoints must be valid buildings' };
        const fromKey = tileKey(a.gx, a.gz);
        const toKey = tileKey(b.gx, b.gz);
        if (fromKey === toKey) return { ok: false, message: 'Select a different building to connect' };
        if (!isPowerCapable(a.type) || !isPowerCapable(b.type)) {
          return { ok: false, message: 'This unit does not support power cables' };
        }

        const ca = getBuildingCenterWorld(a.type, a.gx, a.gz, a.dir);
        const cb = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        const originDist = Math.hypot(a.gx - b.gx, a.gz - b.gz);
        const centerDist = Math.hypot(ca.cx - cb.cx, ca.cz - cb.cz) / TILE_SIZE;
        const dist = Math.min(originDist, centerDist);
        const maxCableSpan = Math.max(getPowerPoleRangeTiles(a.type), getPowerPoleRangeTiles(b.type));
        if (dist > maxCableSpan) {
          return {
            ok: false,
            message: `Cable too long (max ${maxCableSpan * TILE_SIZE}m) — place a Power Pole closer or upgrade to Mk.2/Mk.3`,
          };
        }

        const already = this.state.powerLines.some(
          (l) => (l.fromKey === fromKey && l.toKey === toKey) || (l.fromKey === toKey && l.toKey === fromKey)
        );
        if (already) return { ok: false, message: 'Already connected by power cable' };

        const maxA = POWER_SPECS[a.type].maxConnections;
        const maxB = POWER_SPECS[b.type].maxConnections;
        if (this.getConnectionCount(fromKey) >= maxA) {
          return { ok: false, message: `${BUILDINGS[a.type].name} ports full (${maxA}/${maxA})` };
        }
        if (this.getConnectionCount(toKey) >= maxB) {
          return { ok: false, message: `${BUILDINGS[b.type].name} ports full (${maxB}/${maxB})` };
        }

        if ((p.inventory[CABLE_ITEM_ID] ?? 0) < 1) {
          return { ok: false, message: `Need 1x ${itemLabel(CABLE_ITEM_ID)} to run power cable` };
        }
        this.removeItem(p.inventory, CABLE_ITEM_ID, 1);

        this.state.powerLines.push({
          id: `wire_${this.state.nextEntityId++}`,
          fromKey,
          toKey,
        });
        this.solvePowerGrids(0);
        return { ok: true, message: `Connected ${BUILDINGS[a.type].code} ↔ ${BUILDINGS[b.type].code}` };
      }

      case 'DISCONNECT_POWER': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const idx = this.state.powerLines.findIndex((l) => l.id === cmd.lineId);
        if (idx === -1) return { ok: false, message: 'Cable not found' };
        this.state.powerLines.splice(idx, 1);
        this.addItem(p.inventory, CABLE_ITEM_ID, 1);
        this.solvePowerGrids(0);
        return { ok: true, message: `Disconnected power cable (+1 ${itemLabel(CABLE_ITEM_ID)})` };
      }

      case 'ADD_FUEL': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (
          !p ||
          !b ||
          (b.type !== 'biomass_burner' &&
            b.type !== 'coal_generator' &&
            b.type !== 'fission_reactor' &&
            b.type !== 'drop_drill')
        ) {
          return { ok: false, message: 'Target does not accept fuel' };
        }
        const validFuel =
          b.type === 'drop_drill'
            ? Boolean(ANY_FUEL_BURN_SECONDS[cmd.item])
            : b.type === 'fission_reactor'
              ? Boolean(FISSION_FUEL_RODS[cmd.item])
              : b.type === 'coal_generator'
                ? Boolean(THERMAL_FUEL_BURN_SECONDS[cmd.item])
                : Boolean(FUEL_BURN_SECONDS[cmd.item]);
        if (!validFuel) {
          return {
            ok: false,
            message:
              b.type === 'drop_drill'
                ? 'Drop-Drill Unit requires any combustible, packaged, or nuclear fuel'
                : b.type === 'fission_reactor'
                  ? 'Fission Reactor requires Isotope, Breeder, or Anomaly Fuel Rods'
                  : b.type === 'coal_generator'
                    ? 'Thermal Generator requires Carbonite Ore, Compacted Carbonite, or Carbide Coke'
                    : 'Not a valid organic/combustible fuel',
          };
        }
        const have = p.inventory[cmd.item] ?? 0;
        const amt = Math.min(have, cmd.amount);
        if (amt <= 0) return { ok: false, message: 'No fuel in inventory' };
        this.removeItem(p.inventory, cmd.item, amt);
        this.addItem(b.fuelInventory, cmd.item, amt);
        this.solvePowerGrids(0);
        return { ok: true, message: `Loaded ${amt}x ${itemLabel(cmd.item)} into ${BUILDINGS[b.type].name}` };
      }

      case 'SET_RECIPE': {
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!b) return { ok: false, message: 'No building found' };
        if (!isProcessorBuilding(b.type)) {
          return { ok: false, message: 'This building does not use recipes' };
        }
        if (cmd.recipeId !== null) {
          const recipe = RECIPES_BY_ID[cmd.recipeId];
          if (!recipe || recipe.machine !== b.type) {
            return { ok: false, message: 'Invalid recipe for this machine' };
          }
          if (!isRecipeUnlocked(this.state, recipe)) {
            return { ok: false, message: `Recipe locked — unlock via Milestones or Cradle Lab` };
          }
        }
        b.recipeId = cmd.recipeId;
        b.craftProgress = 0;
        return { ok: true, message: cmd.recipeId ? `Recipe set to ${RECIPES_BY_ID[cmd.recipeId].name}` : 'Recipe cleared' };
      }

      case 'HAND_CRAFT': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const recipe = RECIPES_BY_ID[cmd.recipeId];
        if (!recipe) return { ok: false, message: 'Unknown recipe' };
        if (!isRecipeUnlocked(this.state, recipe)) {
          return { ok: false, message: `Recipe locked — unlock via Milestones or Cradle Lab` };
        }
        const hasFluidIO =
          recipe.inputs.some((i) => ITEMS[i.item]?.form !== 'SOLID') ||
          (recipe.outputs ?? [recipe.output]).some((o) => ITEMS[o.item]?.form !== 'SOLID');
        if (hasFluidIO) {
          return { ok: false, message: 'Fluid/Gas recipes must be automated in Petro-Bio Separator / Canister Sealer' };
        }
        for (const ing of recipe.inputs) {
          if ((p.inventory[ing.item] ?? 0) < ing.amount) {
            return { ok: false, message: `Missing ${itemLabel(ing.item)}` };
          }
        }
        for (const ing of recipe.inputs) {
          this.removeItem(p.inventory, ing.item, ing.amount);
        }
        const outs = recipe.outputs && recipe.outputs.length > 0 ? recipe.outputs : [recipe.output];
        for (const out of outs) {
          this.addItem(p.inventory, out.item, out.amount);
        }
        return { ok: true, message: `Crafted ${recipe.output.amount}x ${itemLabel(recipe.output.item)}` };
      }

      case 'TAKE_FROM_BUILDING': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b) return { ok: false, message: 'Invalid target' };
        const available = b.outputs[cmd.item] ?? 0;
        const take = Math.min(available, cmd.amount);
        if (take <= 0) return { ok: false, message: 'No items to take' };
        this.removeItem(b.outputs, cmd.item, take);
        this.addItem(p.inventory, cmd.item, take);
        return { ok: true, message: `Took ${take}x ${itemLabel(cmd.item)}` };
      }

      case 'TAKE_STORAGE_SLOT': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b || (b.type !== 'storage' && b.type !== 'train_station')) {
          return { ok: false, message: 'Invalid storage unit' };
        }
        const slot = b.storageSlots[cmd.slotIndex];
        if (!slot || slot.count <= 0) return { ok: false, message: 'Slot is empty' };
        this.addItem(p.inventory, slot.item, slot.count);
        const msg = `Took ${slot.count}x ${itemLabel(slot.item)}`;
        b.storageSlots[cmd.slotIndex] = null;
        return { ok: true, message: msg };
      }

      case 'TAKE_ALL_STORAGE': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b || (b.type !== 'storage' && b.type !== 'train_station')) {
          return { ok: false, message: 'Invalid storage unit' };
        }
        let totalTaken = 0;
        for (let i = 0; i < b.storageSlots.length; i++) {
          const slot = b.storageSlots[i];
          if (slot && slot.count > 0) {
            this.addItem(p.inventory, slot.item, slot.count);
            totalTaken += slot.count;
            b.storageSlots[i] = null;
          }
        }
        return totalTaken > 0
          ? { ok: true, message: `Collected ${totalTaken} item(s)` }
          : { ok: false, message: 'Storage is empty' };
      }

      case 'INSERT_INTO_BUILDING': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b) return { ok: false, message: 'Invalid target' };
        const have = p.inventory[cmd.item] ?? 0;
        const amt = Math.min(have, cmd.amount);
        if (amt <= 0) return { ok: false, message: 'Not enough items' };

        if (b.type === 'storage' || b.type === 'train_station') {
          if (ITEMS[cmd.item]?.form !== 'SOLID') {
            return { ok: false, message: 'Only solid freight fits in the Solid Storage Vault' };
          }
          const inserted = this.insertIntoStorageSlots(b, cmd.item, amt);
          if (inserted <= 0) return { ok: false, message: 'Solid storage vault is full' };
          this.removeItem(p.inventory, cmd.item, inserted);
          return { ok: true, message: `Stored ${inserted}x ${itemLabel(cmd.item)}` };
        }

        if (isTurretType(b.type)) {
          if (!isTurretAmmoAccepted(b.type, cmd.item)) {
            return { ok: false, message: `${BUILDINGS[b.type].name} requires compatible turret ammunition` };
          }
          const maxPerType = TURRET_SPECS[b.type].maxAmmoPerType;
          const cur = b.inputs[cmd.item] ?? 0;
          const room = Math.max(0, maxPerType - cur);
          const loadAmt = Math.min(amt, room);
          if (loadAmt <= 0) return { ok: false, message: 'Turret magazine full' };
          this.removeItem(p.inventory, cmd.item, loadAmt);
          this.addItem(b.inputs, cmd.item, loadAmt);
          return { ok: true, message: `Loaded ${loadAmt}x ${itemLabel(cmd.item)} into ${BUILDINGS[b.type].name}` };
        }

        if (b.type === 'unit_fabricator') {
          const bpKind = b.unitBlueprintId ?? 'spider_bot';
          if (!isUnitFabricatorIngredient(bpKind, cmd.item)) {
            return { ok: false, message: `Current blueprint (${COMBAT_UNIT_SPECS[bpKind].playerName}) does not use ${itemLabel(cmd.item)}` };
          }
          const cur = b.inputs[cmd.item] ?? 0;
          const room = Math.max(0, MAX_MACHINE_BUFFER - cur);
          const loadAmt = Math.min(amt, room);
          if (loadAmt <= 0) return { ok: false, message: 'Fabricator input buffer full' };
          this.removeItem(p.inventory, cmd.item, loadAmt);
          this.addItem(b.inputs, cmd.item, loadAmt);
          return { ok: true, message: `Loaded ${loadAmt}x ${itemLabel(cmd.item)} into UF-01 Bay` };
        }

        if (b.type === 'artillery_battery') {
          if (!isArtilleryShellAccepted(cmd.item)) {
            return { ok: false, message: 'HT-155 requires Breach Charges, Cluster Charges, or EMP Charges' };
          }
          const cur = b.inputs[cmd.item] ?? 0;
          const room = Math.max(0, ARTILLERY_MAX_SHELLS_PER_TYPE - cur);
          const loadAmt = Math.min(amt, room);
          if (loadAmt <= 0) return { ok: false, message: 'Artillery shell magazine full' };
          this.removeItem(p.inventory, cmd.item, loadAmt);
          this.addItem(b.inputs, cmd.item, loadAmt);
          return { ok: true, message: `Loaded ${loadAmt}x ${itemLabel(cmd.item)} into HT-155 Battery` };
        }

        if (b.type === 'point_defense') {
          if (!isCiwsAmmoAccepted(cmd.item)) {
            return { ok: false, message: 'CIWS-01 requires Smart-Guidance Rounds or Pulse Rounds' };
          }
          const cur = b.inputs[cmd.item] ?? 0;
          const room = Math.max(0, CIWS_MAX_AMMO_PER_TYPE - cur);
          const loadAmt = Math.min(amt, room);
          if (loadAmt <= 0) return { ok: false, message: 'CIWS-01 magazine full' };
          this.removeItem(p.inventory, cmd.item, loadAmt);
          this.addItem(b.inputs, cmd.item, loadAmt);
          return { ok: true, message: `Loaded ${loadAmt}x ${itemLabel(cmd.item)} into CIWS-01` };
        }

        if (b.type === 'missile_silo') {
          const pkgFuel = MISSILE_PACKAGED_FUEL_MAP[cmd.item];
          if (pkgFuel) {
            const curFuel = b.fluidBuffers[pkgFuel.fluidId] ?? 0;
            const roomM3 = Math.max(0, MAX_FLUID_BUFFER - curFuel);
            const unitsFit = Math.min(amt, Math.ceil(roomM3 / pkgFuel.m3PerUnit));
            if (unitsFit <= 0 || roomM3 < 0.5) return { ok: false, message: 'Silo fuel tank is full' };
            this.removeItem(p.inventory, cmd.item, unitsFit);
            b.fluidBuffers[pkgFuel.fluidId] = Math.min(MAX_FLUID_BUFFER, curFuel + unitsFit * pkgFuel.m3PerUnit);
            return { ok: true, message: `Pumped ${unitsFit}x ${itemLabel(cmd.item)} into MS-01 fuel tank` };
          }
          const wh = b.missileWarheadType ?? 'he';
          if (!isMissileSiloBeltIngredient(wh, cmd.item)) {
            return { ok: false, message: `Active warhead (${MISSILE_WARHEAD_SPECS[wh].name}) does not use ${itemLabel(cmd.item)}` };
          }
          const cur = b.inputs[cmd.item] ?? 0;
          const room = Math.max(0, MAX_MACHINE_BUFFER - cur);
          const loadAmt = Math.min(amt, room);
          if (loadAmt <= 0) return { ok: false, message: 'Silo ordnance buffer full' };
          this.removeItem(p.inventory, cmd.item, loadAmt);
          this.addItem(b.inputs, cmd.item, loadAmt);
          return { ok: true, message: `Loaded ${loadAmt}x ${itemLabel(cmd.item)} into MS-01 Silo` };
        }

        if (
          b.type === 'biomass_burner' ||
          b.type === 'coal_generator' ||
          b.type === 'fission_reactor' ||
          b.type === 'drop_drill'
        ) {
          const validFuel =
            b.type === 'drop_drill'
              ? Boolean(ANY_FUEL_BURN_SECONDS[cmd.item])
              : b.type === 'fission_reactor'
                ? Boolean(FISSION_FUEL_RODS[cmd.item])
                : b.type === 'coal_generator'
                  ? Boolean(THERMAL_FUEL_BURN_SECONDS[cmd.item])
                  : Boolean(FUEL_BURN_SECONDS[cmd.item]);
          if (!validFuel) {
            return {
              ok: false,
              message:
                b.type === 'drop_drill'
                  ? 'Drop-Drill Unit accepts any solid, packaged, or nuclear fuel'
                  : b.type === 'fission_reactor'
                    ? 'Fission Reactor requires Nuclear Fuel Rods'
                    : b.type === 'coal_generator'
                      ? 'Thermal Generator requires Carbonite Ore or thermal solid fuel'
                      : 'Burner requires solid organic or combustible fuel',
            };
          }
          this.removeItem(p.inventory, cmd.item, amt);
          this.addItem(b.fuelInventory, cmd.item, amt);
          this.solvePowerGrids(0);
          return { ok: true, message: `Loaded ${amt}x ${itemLabel(cmd.item)}` };
        }

        this.removeItem(p.inventory, cmd.item, amt);
        this.addItem(b.inputs, cmd.item, amt);
        return { ok: true, message: `Inserted ${amt}x ${itemLabel(cmd.item)}` };
      }

      case 'SUBMIT_ORBITAL_PART': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (this.state.progression.charterCompleted) {
          return { ok: false, message: 'All Orbital DCON Phases already completed' };
        }
        const rocket = this.state.progression.orbitalRocket;
        if (rocket && rocket.phase !== 'docked') {
          const eta = Math.max(1, Math.ceil(rocket.returnEtaSec));
          return {
            ok: false,
            message:
              rocket.phase === 'touchdown'
                ? 'DCON rocket locking clamps — standby for reload'
                : `DCON rocket in flight — returning to pad in ${eta}s`,
          };
        }
        const phaseDef = ORBITAL_DCON_PHASES.find((ph) => ph.phase === this.state.progression.orbitalPhase);
        if (!phaseDef) return { ok: false, message: 'All Orbital DCON Phases already completed' };
        const req = phaseDef.requirements.find((r) => r.itemId === cmd.itemId);
        if (!req) return { ok: false, message: 'Not required for current Orbital DCON Phase' };

        const targetAmt = getScaledPhaseTarget(req.fullCharterCount);
        const already = this.state.progression.phaseSubmitted[cmd.itemId] ?? 0;
        const needed = Math.max(0, targetAmt - already);
        const have = p.inventory[cmd.itemId] ?? 0;
        const deliver = Math.min(needed, have, cmd.amount);
        if (deliver <= 0) return { ok: false, message: needed <= 0 ? 'Requirement already fulfilled' : 'Not enough items' };

        this.removeItem(p.inventory, cmd.itemId, deliver);
        const advancedMsg = this.recordOrbitalDelivery(cmd.itemId, deliver);
        return {
          ok: true,
          message: advancedMsg ?? `Delivered ${deliver}x ${itemLabel(cmd.itemId)} to ${phaseDef.code}`,
        };
      }

      case 'SINK_ITEM': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b || b.type !== 'sink') return { ok: false, message: 'Target is not a Black Market Deconstructor' };
        if (b.powerStatus !== 'powered') return { ok: false, message: 'Black Market Deconstructor requires 10 MW power' };
        const def = ITEMS[cmd.itemId];
        if (!def || def.sinkPoints === null || def.sinkPoints <= 0) {
          return { ok: false, message: `${itemLabel(cmd.itemId)} cannot be deconstructed` };
        }
        const have = p.inventory[cmd.itemId] ?? 0;
        const amt = Math.min(have, cmd.amount);
        if (amt <= 0) return { ok: false, message: 'Not enough items to deconstruct' };
        this.removeItem(p.inventory, cmd.itemId, amt);
        const pts = def.sinkPoints * amt;
        const minted = this.recordSinkPoints(pts);
        return {
          ok: true,
          message:
            minted > 0
              ? `Deconstructed ${amt}x ${def.name} (+${pts} pts • +${minted} Syndicate Scrip minted!)`
              : `Deconstructed ${amt}x ${def.name} (+${pts} pts)`,
        };
      }

      case 'PRINT_SCRIP': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const available = Math.max(0, this.state.progression.scripEarned - this.state.progression.scripPrinted);
        if (available <= 0) return { ok: false, message: 'No Syndicate Scrip ready to print' };
        this.state.progression.scripPrinted += available;
        this.addItem(p.inventory, 'curr_scrip', available);
        return { ok: true, message: `Printed ${available}x Syndicate Scrip` };
      }

      case 'SET_OVERCLOCK': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b || !isOverclockable(b.type)) {
          return { ok: false, message: 'This unit does not accept Overclock Cores' };
        }
        if (cmd.delta > 0) {
          if (b.overclockCores >= 3) return { ok: false, message: 'Max 3 Overclock Cores installed (250%)' };
          if ((p.inventory.core_overclock ?? 0) < 1) {
            return { ok: false, message: 'Need 1x Overclock Core (craft from Anomalous Catalyst)' };
          }
          this.removeItem(p.inventory, 'core_overclock', 1);
          b.overclockCores += 1;
          this.solvePowerGrids(0);
          return {
            ok: true,
            message: `Installed Overclock Core (${Math.round(getOverclockSpeedMult(b.overclockCores) * 100)}% speed)`,
          };
        } else {
          if (b.overclockCores <= 0) return { ok: false, message: 'No Overclock Cores installed' };
          b.overclockCores -= 1;
          this.addItem(p.inventory, 'core_overclock', 1);
          this.solvePowerGrids(0);
          return {
            ok: true,
            message: `Ejected Overclock Core (${Math.round(getOverclockSpeedMult(b.overclockCores) * 100)}% speed)`,
          };
        }
      }

      case 'COMPLETE_RESEARCH': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const node = CRADLE_RESEARCH_NODES.find((r) => r.id === cmd.researchId);
        if (!node) return { ok: false, message: 'Unknown Cradle research node' };
        if (this.state.progression.unlockedResearch.includes(node.id)) {
          return { ok: false, message: `${node.name} already researched` };
        }
        for (const cost of node.costs) {
          if ((p.inventory[cost.item] ?? 0) < cost.amount) {
            return { ok: false, message: `Need ${cost.amount}x ${itemLabel(cost.item)}` };
          }
        }
        for (const cost of node.costs) {
          this.removeItem(p.inventory, cost.item, cost.amount);
        }
        this.state.progression.unlockedResearch.push(node.id);
        return { ok: true, message: `Research Completed: ${node.name}` };
      }

      case 'UNLOCK_MILESTONE': {
        const list =
          cmd.kind === 'research'
            ? this.state.progression.unlockedResearch
            : this.state.progression.unlockedMilestones;
        if (!list.includes(cmd.milestoneId)) {
          list.push(cmd.milestoneId);
        }
        const mDef = HUB_MILESTONES_BY_ID[cmd.milestoneId];
        if (mDef?.guideCardId) {
          queueTutorialCard(this.state, mDef.guideCardId);
        }
        return { ok: true, message: `Recorded ${cmd.kind}: ${cmd.milestoneId}` };
      }

      case 'SELECT_MILESTONE': {
        if (cmd.milestoneId === null) {
          this.state.progression.activeMilestoneId = null;
          return { ok: true, message: 'Cleared active Milestone pin' };
        }
        const def = HUB_MILESTONES_BY_ID[cmd.milestoneId];
        if (!def) return { ok: false, message: 'Unknown Milestone' };
        if (this.state.progression.unlockedMilestones.includes(def.id)) {
          return { ok: false, message: `${def.name} is already completed` };
        }
        if (!this.state.progression.sandboxUnlockAll && !isMilestoneAvailable(this.state, def.id)) {
          return { ok: false, message: `Complete Orbital Phase ${def.requiredCompletedOrbitalPhase} to unlock Tier ${def.tier}` };
        }
        if (this.state.progression.activeMilestoneId !== def.id) {
          this.state.progression.activeMilestoneId = def.id;
          if (!this.state.progression.milestoneSubmitted) {
            this.state.progression.milestoneSubmitted = {};
          }
        }
        return { ok: true, message: `Pinned Milestone ${def.code}: ${def.name}` };
      }

      case 'SUBMIT_MILESTONE_PART': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const def = HUB_MILESTONES_BY_ID[cmd.milestoneId];
        if (!def) return { ok: false, message: 'Unknown Milestone' };
        if (this.state.progression.unlockedMilestones.includes(def.id)) {
          return { ok: false, message: `${def.name} already completed` };
        }
        if (!this.state.progression.sandboxUnlockAll && !isMilestoneAvailable(this.state, def.id)) {
          return { ok: false, message: `Milestone ${def.code} is not available yet` };
        }
        if ((this.state.progression.milestoneCooldownSec ?? 0) > 0 && !this.state.progression.sandboxUnlockAll) {
          const eta = Math.ceil(this.state.progression.milestoneCooldownSec ?? 0);
          return { ok: false, message: `Orbital freighter returning — ready in ${eta}s` };
        }
        const req = def.costs.find((c) => c.item === cmd.itemId);
        if (!req) return { ok: false, message: 'Item not required for this Milestone' };
        if (this.state.progression.activeMilestoneId !== def.id) {
          this.state.progression.activeMilestoneId = def.id;
          this.state.progression.milestoneSubmitted = {};
        }
        if (!this.state.progression.milestoneSubmitted) {
          this.state.progression.milestoneSubmitted = {};
        }
        const already = this.state.progression.milestoneSubmitted[cmd.itemId] ?? 0;
        const needed = Math.max(0, req.amount - already);
        const have = p.inventory[cmd.itemId] ?? 0;
        const deliver = Math.min(needed, have, Math.max(1, cmd.amount));
        if (deliver <= 0) return { ok: false, message: needed <= 0 ? 'Requirement already filled' : `Missing ${itemLabel(cmd.itemId)}` };
        this.removeItem(p.inventory, cmd.itemId, deliver);
        this.state.progression.milestoneSubmitted[cmd.itemId] = already + deliver;
        return { ok: true, message: `Loaded ${deliver}x ${itemLabel(cmd.itemId)} into ${def.code}` };
      }

      case 'COMPLETE_MILESTONE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const def = HUB_MILESTONES_BY_ID[cmd.milestoneId];
        if (!def) return { ok: false, message: 'Unknown Milestone' };
        if (this.state.progression.unlockedMilestones.includes(def.id)) {
          return { ok: false, message: `${def.name} already completed` };
        }
        if (!this.state.progression.sandboxUnlockAll && !isMilestoneAvailable(this.state, def.id)) {
          return { ok: false, message: `Milestone ${def.code} is locked behind Orbital Phase ${def.requiredCompletedOrbitalPhase}` };
        }
        if ((this.state.progression.milestoneCooldownSec ?? 0) > 0 && !this.state.progression.sandboxUnlockAll) {
          const eta = Math.ceil(this.state.progression.milestoneCooldownSec ?? 0);
          return { ok: false, message: `Orbital freighter returning — ready in ${eta}s` };
        }

        // Allow one-click launch using deposited parts + remaining inventory parts
        const submitted =
          this.state.progression.activeMilestoneId === def.id
            ? this.state.progression.milestoneSubmitted ?? {}
            : {};
        for (const cost of def.costs) {
          const already = submitted[cost.item] ?? 0;
          const remaining = Math.max(0, cost.amount - already);
          if (remaining > 0 && (p.inventory[cost.item] ?? 0) < remaining) {
            return {
              ok: false,
              message: `Need ${remaining} more ${itemLabel(cost.item)} for ${def.code}`,
            };
          }
        }
        for (const cost of def.costs) {
          const already = submitted[cost.item] ?? 0;
          const remaining = Math.max(0, cost.amount - already);
          if (remaining > 0) this.removeItem(p.inventory, cost.item, remaining);
        }

        this.state.progression.unlockedMilestones.push(def.id);
        this.state.progression.activeMilestoneId = null;
        this.state.progression.milestoneSubmitted = {};
        if (!this.state.progression.sandboxUnlockAll && def.cooldownSec > 0) {
          this.state.progression.milestoneCooldownSec = def.cooldownSec;
        }
        if (def.guideCardId) {
          queueTutorialCard(this.state, def.guideCardId);
        }
        return {
          ok: true,
          message: `★ MILESTONE UNLOCKED: ${def.code} ${def.name} ★`,
        };
      }

      case 'SKIP_ONBOARDING': {
        skipTier0Onboarding(this.state);
        return {
          ok: true,
          message: 'Tier 0 Onboarding skipped — Tiers 1–2 Milestones are now open!',
        };
      }

      case 'ACK_TUTORIAL_CARD': {
        acknowledgeTutorialCard(this.state, cmd.cardId, cmd.markRead);
        return { ok: true };
      }

      case 'MARK_TUTORIAL_FLAG': {
        const tut = ensureTutorialState(this.state);
        tut.trackedFlags[cmd.flag] = cmd.value ?? true;
        return { ok: true };
      }

      case 'SET_TUTORIAL_POPUPS': {
        const tut = ensureTutorialState(this.state);
        tut.popupsEnabled = cmd.enabled;
        return {
          ok: true,
          message: cmd.enabled ? 'Guided Pop-Ups & Objective Tracker ON' : 'Guided Pop-Ups OFF (Field Manual [H] always available)',
        };
      }

      case 'RESET_TUTORIAL_HINTS': {
        const tut = ensureTutorialState(this.state);
        tut.seenCardIds = ['guide_drop_in'];
        tut.queuedCardIds = ['guide_drop_in'];
        tut.unreadCardIds = ['guide_drop_in'];
        tut.popupsEnabled = true;
        return { ok: true, message: 'Tutorial explanation cards reset & re-enabled' };
      }

      case 'SET_SANDBOX_UNLOCK_ALL': {
        this.state.progression.sandboxUnlockAll = cmd.enabled;
        if (!cmd.enabled) {
          const tut = ensureTutorialState(this.state);
          tut.popupsEnabled = true;
        }
        return {
          ok: true,
          message: cmd.enabled
            ? 'Sandbox Unlock-All enabled (all tech unlocked for testing)'
            : 'Progression Milestone gating enabled (Guided Pop-Ups ON)',
        };
      }

      case 'EQUIP_ITEM': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!p.equipment) p.equipment = createDefaultPlayerEquipment();
        const targetSlot = getEquipmentSlotForItem(cmd.itemId);
        if (!targetSlot) {
          return { ok: false, message: `${itemLabel(cmd.itemId)} cannot be equipped` };
        }
        if ((p.inventory[cmd.itemId] ?? 0) < 1) {
          return { ok: false, message: `No ${itemLabel(cmd.itemId)} in inventory` };
        }

        if (targetSlot === 'hands') {
          while (p.equipment.hands.length < HAND_EQUIPMENT_SLOT_COUNT) {
            p.equipment.hands.push(null);
          }
          const idx =
            cmd.handIndex !== undefined && cmd.handIndex >= 0 && cmd.handIndex < HAND_EQUIPMENT_SLOT_COUNT
              ? cmd.handIndex
              : p.equipment.hands.findIndex((s) => s === null);
          if (idx < 0) {
            return { ok: false, message: 'All HANDS slots full — unequip a hand item first' };
          }
          const prev = p.equipment.hands[idx];
          this.removeItem(p.inventory, cmd.itemId, 1);
          p.equipment.hands[idx] = cmd.itemId;
          if (prev) this.addItem(p.inventory, prev, 1);
          return { ok: true, message: `Equipped ${itemLabel(cmd.itemId)} → HANDS` };
        }

        const prev = p.equipment[targetSlot];
        this.removeItem(p.inventory, cmd.itemId, 1);
        p.equipment[targetSlot] = cmd.itemId;
        if (prev) this.addItem(p.inventory, prev, 1);
        return { ok: true, message: `Equipped ${itemLabel(cmd.itemId)} → ${EQUIPMENT_SLOT_LABELS[targetSlot]}` };
      }

      case 'UNEQUIP_ITEM': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!p.equipment) p.equipment = createDefaultPlayerEquipment();

        if (cmd.slot === 'hands') {
          const idx = cmd.handIndex ?? 0;
          const prev = p.equipment.hands[idx] ?? null;
          if (!prev) return { ok: false };
          p.equipment.hands[idx] = null;
          this.addItem(p.inventory, prev, 1);
          return { ok: true, message: `Unequipped ${itemLabel(prev)} → Inventory` };
        }

        const prev = p.equipment[cmd.slot];
        if (!prev) return { ok: false };
        p.equipment[cmd.slot] = null;
        this.addItem(p.inventory, prev, 1);
        return { ok: true, message: `Unequipped ${itemLabel(prev)} → Inventory` };
      }

      case 'CONSUME_AMMO': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const needed = Math.max(1, Math.round(cmd.amount));
        const have = p.inventory[cmd.itemId] ?? 0;
        if (have < needed) {
          return {
            ok: false,
            message: `Out of ${itemLabel(cmd.itemId)}! Craft more in Directory [C]`,
          };
        }
        this.removeItem(p.inventory, cmd.itemId, needed);
        return { ok: true };
      }

      case 'FIRE_SPIKE_GUN': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const loaded = Math.max(0, Math.min(SPIKE_GUN_MAX_AMMO, p.spikeGunLoaded ?? 0));
        if (loaded <= 0) {
          const reserve = p.inventory.ammo_kin_spike ?? 0;
          return {
            ok: false,
            message:
              reserve > 0
                ? `Barrels empty (0/${SPIKE_GUN_MAX_AMMO}) — Press [R] to reload Spike Bolts`
                : 'Out of Kinetic Spikes! Craft ammo in Directory [C]',
          };
        }
        p.spikeGunLoaded = loaded - 1;
        return { ok: true };
      }

      case 'RELOAD_SPIKE_GUN': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const loaded = Math.max(0, Math.min(SPIKE_GUN_MAX_AMMO, p.spikeGunLoaded ?? 0));
        const missing = SPIKE_GUN_MAX_AMMO - loaded;
        if (missing <= 0) {
          return { ok: false, message: `Spike Launcher already loaded (${SPIKE_GUN_MAX_AMMO}/${SPIKE_GUN_MAX_AMMO})` };
        }
        const reserve = p.inventory.ammo_kin_spike ?? 0;
        if (reserve <= 0) {
          return { ok: false, message: 'Out of Kinetic Spikes! Craft ammo in Directory [C]' };
        }
        const requested = cmd.amount !== undefined ? Math.max(1, Math.round(cmd.amount)) : missing;
        const toLoad = Math.min(missing, reserve, requested);
        this.removeItem(p.inventory, 'ammo_kin_spike', toLoad);
        p.spikeGunLoaded = loaded + toLoad;
        return {
          ok: true,
          message: `Loaded ${p.spikeGunLoaded}/${SPIKE_GUN_MAX_AMMO} Spike Bolts`,
        };
      }

      case 'CONSUME_JETPACK_FUEL': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const needed = Math.max(1, Math.round(cmd.amount));
        const have = p.inventory[cmd.itemId] ?? 0;
        if (have < needed) {
          return {
            ok: false,
            message: `Out of jetpack fuel (${itemLabel(cmd.itemId)})!`,
          };
        }
        this.removeItem(p.inventory, cmd.itemId, needed);
        return { ok: true };
      }

      case 'USE_PATCH_KIT': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (p.hp >= p.maxHp) {
          return { ok: false, message: `Shell Integrity already full (${Math.round(p.hp)}/${p.maxHp})` };
        }
        const kits = p.inventory.eq_patch_kit ?? 0;
        if (kits < 1) {
          return { ok: false, message: 'Out of Bio-Patch Kits! Craft more in Directory [C]' };
        }
        this.removeItem(p.inventory, 'eq_patch_kit', 1);
        const beforeHp = p.hp;
        const healAmount = 50;
        p.hp = Math.min(p.maxHp, p.hp + healAmount);
        p.regenCapHp = Math.max(p.regenCapHp ?? p.hp, p.hp);
        const gained = Math.round(p.hp - beforeHp);
        return {
          ok: true,
          message: `Bio-Patch applied +${gained} HP (${Math.round(p.hp)}/${p.maxHp}) • ${p.inventory.eq_patch_kit ?? 0} kits left`,
        };
      }

      case 'PLACE_ZIPLINE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const check = validateZiplineSpan(
          { x: cmd.startX, y: cmd.startY, z: cmd.startZ },
          { x: cmd.endX, y: cmd.endY, z: cmd.endZ }
        );
        if (!check.valid) {
          return { ok: false, message: check.reason ?? 'Invalid zipline placement' };
        }
        if (!Array.isArray(this.state.ziplines)) {
          this.state.ziplines = [];
        }
        const id = `zip_${this.state.nextEntityId++}`;
        this.state.ziplines.push({
          id,
          startX: cmd.startX,
          startY: cmd.startY,
          startZ: cmd.startZ,
          endX: cmd.endX,
          endY: cmd.endY,
          endZ: cmd.endZ,
          ownerId: cmd.playerId,
        });
        return {
          ok: true,
          message: `Deployed Zipline (${check.distance.toFixed(1)}m)`,
        };
      }

      case 'REMOVE_ZIPLINE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!Array.isArray(this.state.ziplines)) {
          return { ok: false, message: 'Zipline not found' };
        }
        const idx = this.state.ziplines.findIndex((z) => z.id === cmd.ziplineId);
        if (idx === -1) return { ok: false, message: 'Zipline not found' };
        this.state.ziplines.splice(idx, 1);
        return { ok: true, message: 'Dismantled Zipline' };
      }

      case 'PLACE_RAIL_SEGMENT': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, 'train_track')) {
          const reqM = getBuildingUnlockMilestone('train_track');
          return {
            ok: false,
            message: reqM ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name}` : 'Maglev Unirail is locked',
          };
        }
        if (!Array.isArray(this.state.railSegments)) this.state.railSegments = [];
        const id = `rail_${this.state.nextEntityId++}`;
        const seg = {
          id,
          startX: cmd.startX,
          startY: cmd.startY,
          startZ: cmd.startZ,
          startTx: cmd.startTx,
          startTz: cmd.startTz,
          endX: cmd.endX,
          endY: cmd.endY,
          endZ: cmd.endZ,
          endTx: cmd.endTx,
          endTz: cmd.endTz,
          style: cmd.style,
          teamId: p.teamId ?? 'player',
        };
        const lenM = getRailSegmentLength(seg, 16);
        if (lenM < 5.5 || lenM > 70) {
          return { ok: false, message: 'Invalid TR-00 Maglev Rail span length' };
        }
        const units = Math.max(1, Math.ceil(lenM / 8));
        if (!this.state.progression.sandboxUnlockAll) {
          const needBeam = units * 2;
          const needPlate = units * 2;
          if ((p.inventory.part_trax_beam ?? 0) < needBeam || (p.inventory.part_deimos_plate ?? 0) < needPlate) {
            return { ok: false, message: `Requires ${needBeam} Traxus I-Beam & ${needPlate} Deimosite Plate` };
          }
          this.removeItem(p.inventory, 'part_trax_beam', needBeam);
          this.removeItem(p.inventory, 'part_deimos_plate', needPlate);
        }
        this.state.railSegments.push(seg);
        return {
          ok: true,
          message: `Built ${Math.round(lenM)}m TR-00 Maglev ${cmd.style === 'viaduct' ? 'Viaduct' : 'Unirail'}`,
        };
      }

      case 'REMOVE_RAIL_SEGMENT': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!Array.isArray(this.state.railSegments)) return { ok: false, message: 'Rail segment not found' };
        const idx = this.state.railSegments.findIndex((r) => r.id === cmd.railId);
        if (idx < 0) return { ok: false, message: 'Rail segment not found' };
        const seg = this.state.railSegments[idx];
        if (seg.style === 'station') {
          return { ok: false, message: 'Dismantle the TS-01 Freight Station to remove its built-in rail' };
        }
        const lenM = getRailSegmentLength(seg, 12);
        const units = Math.max(1, Math.ceil(lenM / 8));
        this.addItem(p.inventory, 'part_trax_beam', units * 2);
        this.addItem(p.inventory, 'part_deimos_plate', units * 2);
        ensureTutorialState(this.state).trackedFlags.dismantledAny = true;
        this.state.railSegments.splice(idx, 1);
        if (Array.isArray(this.state.trainCars)) {
          this.state.trainCars = this.state.trainCars.filter((c) => c.railSegId !== seg.id);
        }
        if (Array.isArray(this.state.trainConsists)) {
          for (const con of this.state.trainConsists) {
            con.path = [];
          }
        }
        syncTrainConsists(this.state);
        return { ok: true, message: 'Dismantled TR-00 Maglev Unirail' };
      }

      case 'PLACE_TRAIN_CAR': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!isTrainCarType(cmd.carType)) return { ok: false, message: 'Invalid train car type' };
        if ((p.teamId ?? 'player') === 'player' && !isBuildingUnlocked(this.state, cmd.carType)) {
          const reqM = getBuildingUnlockMilestone(cmd.carType);
          return {
            ok: false,
            message: reqM ? `Locked — Complete Milestone ${reqM.code}: ${reqM.name}` : `${BUILDINGS[cmd.carType].name} is locked`,
          };
        }
        const snap = resolveTrainCarPlacement(
          this.state,
          cmd.carType,
          cmd.worldX,
          cmd.worldY,
          cmd.worldZ,
          cmd.facingSign
        );
        if (!snap.valid) {
          return { ok: false, message: snap.reason ?? 'Cannot place train car here' };
        }
        const def = BUILDINGS[cmd.carType];
        if (!this.state.progression.sandboxUnlockAll) {
          for (const cost of def.costs) {
            if ((p.inventory[cost.item] ?? 0) < cost.amount) {
              return { ok: false, message: `Insufficient materials for ${def.name}` };
            }
          }
          for (const cost of def.costs) {
            this.removeItem(p.inventory, cost.item, cost.amount);
          }
        }
        if (!Array.isArray(this.state.trainCars)) this.state.trainCars = [];
        const coupledCar = snap.coupledToCarId
          ? this.state.trainCars.find((c) => c.id === snap.coupledToCarId)
          : undefined;
        const consistId = coupledCar?.consistId ?? `consist_${this.state.nextEntityId++}`;
        if (coupledCar && !coupledCar.consistId) coupledCar.consistId = consistId;
        const carId = `train_${this.state.nextEntityId++}`;
        this.state.trainCars.push({
          id: carId,
          carType: cmd.carType,
          railSegId: snap.railSegId,
          t: snap.t,
          x: snap.x,
          y: snap.y,
          z: snap.z,
          yaw: snap.yaw,
          pitch: snap.pitch,
          facingSign: snap.facingSign,
          teamId: p.teamId ?? 'player',
          consistId,
          cargoItems: {},
          cargoFluids: {},
          hatchOpen: 0,
        });
        syncTrainConsists(this.state);
        const syncedCon = (this.state.trainConsists ?? []).find((c) => c.carOrder.includes(carId));
        return {
          ok: true,
          message: snap.coupledToCarId
            ? `Placed ${def.name} — Coupled to ${syncedCon?.name ?? 'Maglev Consist'}`
            : `Placed ${def.name} (${syncedCon?.name ?? 'TRAIN'}) on ${snap.onStation ? 'TS-01 Station Rail' : 'TR-00 Maglev Rail'}`,
        };
      }

      case 'REMOVE_TRAIN_CAR': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!Array.isArray(this.state.trainCars)) return { ok: false, message: 'Train car not found' };
        const idx = this.state.trainCars.findIndex((c) => c.id === cmd.carId);
        if (idx < 0) return { ok: false, message: 'Train car not found' };
        const car = this.state.trainCars[idx];
        const def = BUILDINGS[car.carType];
        for (const cost of def.costs) {
          this.addItem(p.inventory, cost.item, cost.amount);
        }
        ensureTutorialState(this.state).trackedFlags.dismantledAny = true;
        if (car.cargoItems) {
          for (const [itemId, amt] of Object.entries(car.cargoItems)) {
            if (amt && amt > 0) this.addItem(p.inventory, itemId as ItemId, amt);
          }
        }
        this.state.trainCars.splice(idx, 1);
        syncTrainConsists(this.state);
        return { ok: true, message: `Dismantled ${def.name}` };
      }

      case 'SET_STATION_CONFIG': {
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!b || b.type !== 'train_station') return { ok: false, message: 'Train station not found' };
        ensureStationDesignations(this.state);
        if (cmd.stationName !== undefined) {
          const clean = cmd.stationName.trim().slice(0, 24).toUpperCase();
          if (clean.length > 0) {
            b.stationName = clean;
          }
        }
        if (cmd.transferMode === 'load' || cmd.transferMode === 'unload') {
          b.stationTransferMode = cmd.transferMode;
        }
        return {
          ok: true,
          message: `${b.stationName} set to ${(b.stationTransferMode ?? 'load').toUpperCase()} mode`,
        };
      }

      case 'SET_TRAIN_SCHEDULE': {
        syncTrainConsists(this.state);
        const con = (this.state.trainConsists ?? []).find((c) => c.id === cmd.consistId);
        if (!con) return { ok: false, message: 'Train consist not found' };
        if (cmd.name !== undefined) {
          const clean = cmd.name.trim().slice(0, 24).toUpperCase();
          if (clean.length > 0) con.name = clean;
        }
        if (cmd.timetable !== undefined) {
          con.timetable = cmd.timetable.filter((st) => {
            const sb = this.state.buildings[st.stationKey];
            return Boolean(sb && sb.type === 'train_station');
          });
          if (con.currentStopIndex >= con.timetable.length) {
            con.currentStopIndex = 0;
          }
          con.path = [];
          con.dockTimerSec = 0;
          con.dockedStationKey = undefined;
          con.dockTransferApplied = false;
        }
        if (cmd.autopilot !== undefined) {
          con.autopilot = cmd.autopilot;
          if (!con.autopilot) {
            con.speedMps = 0;
            con.status = 'idle';
            con.statusMessage = 'AUTOPILOT PAUSED';
          } else {
            con.path = [];
          }
        }
        if (cmd.skipToNextStop && con.timetable.length > 0) {
          con.currentStopIndex = (con.currentStopIndex + 1) % con.timetable.length;
          con.path = [];
          con.dockTimerSec = 0;
          con.dockedStationKey = undefined;
          con.dockTransferApplied = false;
        }
        return {
          ok: true,
          message: `${con.name}: ${con.autopilot ? 'AUTOPILOT ON' : 'AUTOPILOT OFF'} (${con.timetable.length} stop${con.timetable.length === 1 ? '' : 's'})`,
        };
      }

      case 'TRANSFER_STATION_CARGO': {
        const p = this.state.players[cmd.playerId];
        const b = this.state.buildings[tileKey(cmd.gx, cmd.gz)];
        if (!p || !b || b.type !== 'train_station') return { ok: false, message: 'Train station not found' };
        if (ITEMS[cmd.itemId]?.form !== 'SOLID') return { ok: false, message: 'Manual transfer supports solid cargo only' };
        const qty = Math.max(1, Math.floor(cmd.amount));
        if (cmd.direction === 'deposit') {
          const have = p.inventory[cmd.itemId] ?? 0;
          const move = this.insertIntoStorageSlots(b, cmd.itemId, Math.min(have, qty));
          if (move <= 0) return { ok: false, message: have <= 0 ? 'No items to deposit' : 'Station solid vault full' };
          this.removeItem(p.inventory, cmd.itemId, move);
          return { ok: true, message: `Stored ${move}× ${itemLabel(cmd.itemId)} in ${b.stationName ?? 'TS-01'}` };
        } else {
          let remaining = qty;
          for (let i = 0; i < b.storageSlots.length && remaining > 0; i++) {
            const slot = b.storageSlots[i];
            if (slot && slot.item === cmd.itemId && slot.count > 0) {
              const take = Math.min(remaining, slot.count);
              slot.count -= take;
              if (slot.count <= 0) b.storageSlots[i] = null;
              this.addItem(p.inventory, cmd.itemId, take);
              remaining -= take;
            }
          }
          const moved = qty - remaining;
          if (moved <= 0) return { ok: false, message: 'Nothing to take from station' };
          return { ok: true, message: `Took ${moved}× ${itemLabel(cmd.itemId)} from ${b.stationName ?? 'TS-01'}` };
        }
      }

      case 'THROW_CLUSTER_CHARGE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const have = p.inventory.ord_cluster ?? 0;
        if (have < 1) {
          return { ok: false, message: 'Out of Cluster Charges! Craft more in Directory [C]' };
        }
        this.removeItem(p.inventory, 'ord_cluster', 1);
        if (!Array.isArray(this.state.clusterCharges)) this.state.clusterCharges = [];
        const id = `chg_${this.state.nextEntityId++}`;
        this.state.clusterCharges.push({
          id,
          x: cmd.x,
          y: cmd.y,
          z: cmd.z,
          vx: cmd.vx,
          vy: cmd.vy,
          vz: cmd.vz,
          landed: false,
          ownerId: cmd.playerId,
          placedTick: this.state.tick,
        });
        return {
          ok: true,
          message: `Cluster Charge armed (${this.state.clusterCharges.length} deployed • ${p.inventory.ord_cluster ?? 0} left)`,
        };
      }

      case 'DETONATE_CLUSTER_CHARGES': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!Array.isArray(this.state.clusterCharges) || this.state.clusterCharges.length === 0) {
          return { ok: false, message: 'No deployed Cluster Charges to detonate' };
        }
        if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
        if (!this.state.chunkPropHp) this.state.chunkPropHp = {};

        const charges = [...this.state.clusterCharges];
        this.state.clusterCharges = [];

        const oreNodes = Object.values(this.state.nodes);
        let enemiesHit = 0;
        let enemiesKilled = 0;
        let propsCleared = 0;

        for (const chg of charges) {
          const ex = chg.x;
          const ey = chg.y;
          const ez = chg.z;

          this.state.explosions.push({
            id: `exp_${this.state.nextEntityId++}`,
            x: ex,
            y: ey,
            z: ez,
            radius: CLUSTER_BLAST_RADIUS,
            createdTick: this.state.tick,
          });

          // 1. Damage & knock back hostile combat units in blast radius (never friendly fire!)
          for (const [enemyId, enemy] of Object.entries(this.state.enemies)) {
            if (!areTeamsHostile(p.teamId ?? 'player', getUnitTeam(enemy))) continue;
            const dx = enemy.x - ex;
            const dy = enemy.y + 0.8 - ey;
            const dz = enemy.z - ez;
            const dist = Math.hypot(dx, dy, dz);
            if (dist > CLUSTER_BLAST_RADIUS) continue;
            const falloff = 1 - (dist / CLUSTER_BLAST_RADIUS) * 0.6;
            const dmg = Math.max(45, Math.round(145 * falloff));
            this.applyDamageToUnit(enemy, dmg, { sourceX: ex, sourceZ: ez });
            enemy.hitFlash = 0.25;
            enemy.perception = 1.0;
            enemy.alertState = 'combat';
            enemiesHit++;

            // Radial shockwave knockback
            const hDist = Math.max(0.15, Math.hypot(dx, dz));
            const kb = (enemy.kind === 'heavy_trooper' ? 1.2 : 2.4) * falloff;
            const nx = enemy.x + (dx / hDist) * kb;
            const nz = enemy.z + (dz / hDist) * kb;
            if (Math.hypot(nx, nz) < WORLD_PLAYABLE_RADIUS - 12 && getTerrainSlope(nx, nz) < 1.15) {
              enemy.x = nx;
              enemy.z = nz;
              enemy.y = getTerrainHeight(nx, nz);
            }

            if (enemy.hp <= 0) {
              enemiesKilled++;
              delete this.state.enemies[enemyId];
              if (enemy.kind === 'heavy_trooper') {
                this.addItem(p.inventory, 'part_reinf_plate', 3);
                this.addItem(p.inventory, 'part_heavy_frame', 2);
                this.addItem(p.inventory, 'elec_logic_lim', 2);
              } else if (enemy.kind === 'trooper') {
                this.addItem(p.inventory, 'part_reinf_plate', 2);
                this.addItem(p.inventory, 'part_cond_cable', 3);
                this.addItem(p.inventory, 'elec_logic_lim', 1);
              } else {
                this.addItem(p.inventory, 'part_alt_wire', 4);
                this.addItem(p.inventory, 'part_deimos_plate', 2);
              }
            }
          }

          // 1a. Damage wild Red Bamboo Stalk-Striders caught in Cluster Charge blast radius
          if (this.state.stalkStriders) {
            for (const [sid, stalker] of Object.entries(this.state.stalkStriders)) {
              const dx = stalker.x - ex;
              const dy = stalker.y + 3.0 - ey;
              const dz = stalker.z - ez;
              const dist = Math.hypot(dx, dy, dz);
              if (dist > CLUSTER_BLAST_RADIUS + 2.2) continue;
              const falloff = 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.2)) * 0.55;
              const dmg = Math.max(55, Math.round(160 * falloff));
              stalker.hp = Math.max(0, stalker.hp - dmg);
              stalker.hitFlash = 0.28;
              stalker.calmTimer = 0;
              if (
                (stalker.mode === 'dormant' || stalker.mode === 'retracting') &&
                (!stalker.observedByPlayer || Math.hypot(p.x - stalker.x, p.z - stalker.z) <= 5.4)
              ) {
                stalker.mode = 'waking';
              }
              enemiesHit++;
              if (stalker.hp <= 0) {
                enemiesKilled++;
                delete this.state.stalkStriders[sid];
                this.addItem(p.inventory, 'bio_raw', 6);
                this.addItem(p.inventory, 'bio_sparkleaf', 4);
              }
            }
          }

          // 1a2. Damage wild desert Dune-Weavers caught in Cluster Charge blast radius
          if (this.state.duneWeavers) {
            const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);
            for (const [wid, weaver] of Object.entries(this.state.duneWeavers)) {
              const dx = weaver.x - ex;
              const dy = weaver.y + 0.8 - ey;
              const dz = weaver.z - ez;
              const dist = Math.hypot(dx, dy, dz);
              if (dist > CLUSTER_BLAST_RADIUS + 2.4) continue;
              const falloff = 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.4)) * 0.55;
              const dmg = Math.max(55, Math.round(170 * falloff));
              weaver.hp = Math.max(0, weaver.hp - dmg);
              weaver.hitFlash = 0.28;
              weaver.calmTimer = 0;
              if (aggressionOn && (weaver.mode === 'hidden_peek' || weaver.mode === 'retreating')) {
                weaver.mode = 'erupting';
                weaver.animProgress = 0.24;
                weaver.triggeredTendrilIndex = 0;
                weaver.yaw = weaver.denYaw;
              }
              enemiesHit++;
              if (weaver.hp <= 0) {
                enemiesKilled++;
                delete this.state.duneWeavers[wid];
                this.addItem(p.inventory, 'bio_raw', 8);
                this.addItem(p.inventory, 'bio_unstable', 3);
              }
            }
          }

          // 1a3. Damage wild aquatic Tether-Urchins caught in Cluster Charge blast radius
          if (this.state.tetherUrchins) {
            for (const [uid, urchin] of Object.entries(this.state.tetherUrchins)) {
              const dx = urchin.x - ex;
              const dy = urchin.bedY + urchin.bodyCenterOffsetY - ey;
              const dz = urchin.z - ez;
              const dist = Math.hypot(dx, dy, dz);
              if (dist > CLUSTER_BLAST_RADIUS + 2.2) continue;
              const falloff = 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.2)) * 0.55;
              const dmg = Math.max(55, Math.round(165 * falloff));
              urchin.hp = Math.max(0, urchin.hp - dmg);
              urchin.hitFlash = 0.28;
              enemiesHit++;
              if (urchin.hp <= 0) {
                enemiesKilled++;
                delete this.state.tetherUrchins[uid];
                this.addItem(p.inventory, 'bio_raw', 5);
                this.addItem(p.inventory, 'bio_unstable', 3);
              }
            }
          }

          // 1a4. Damage wild Crimson Tick Brood Nests & Spore-Ticks caught in Cluster Charge blast radius
          if (this.state.tickNests) {
            for (const nest of Object.values(this.state.tickNests)) {
              if (nest.mode === 'destroyed') continue;
              const dx = nest.x - ex;
              const dy = nest.y + 0.7 - ey;
              const dz = nest.z - ez;
              const dist = Math.hypot(dx, dy, dz);
              if (dist > CLUSTER_BLAST_RADIUS + 2.4) continue;
              const falloff = 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.4)) * 0.55;
              const dmg = Math.max(60, Math.round(175 * falloff));
              nest.hp = Math.max(0, nest.hp - dmg);
              nest.hitFlash = 0.28;
              enemiesHit++;
              if (nest.hp <= 0) {
                enemiesKilled++;
                nest.mode = 'destroyed';
                nest.phaseTimeSec = 0;
                nest.phaseProgress = 0;
                this.addItem(p.inventory, 'bio_raw', 6);
                this.addItem(p.inventory, 'bio_unstable', 3);
              }
            }
          }
          if (this.state.sporeTicks) {
            for (const [tid, tick] of Object.entries(this.state.sporeTicks)) {
              if (tick.mode === 'exploding') continue;
              const dx = tick.x - ex;
              const dy = tick.y + 0.35 - ey;
              const dz = tick.z - ez;
              const dist = Math.hypot(dx, dy, dz);
              if (dist > CLUSTER_BLAST_RADIUS + 2.2) continue;
              const falloff = 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.2)) * 0.55;
              const dmg = Math.max(50, Math.round(150 * falloff));
              tick.hp = Math.max(0, tick.hp - dmg);
              tick.hitFlash = 0.22;
              enemiesHit++;
              if (tick.hp <= 0) {
                enemiesKilled++;
                delete this.state.sporeTicks[tid];
                this.addItem(p.inventory, 'bio_raw', 2);
                this.addItem(p.inventory, 'bio_unstable', 1);
              }
            }
          }

          // 1b. Damage hostile UESC buildings in Cluster Charge blast radius (demolition charges!)
          let anyClusterBuildingDestroyed = false;
          let clusterSecondaryPops = 0;
          for (const [bKey, b] of Object.entries(this.state.buildings)) {
            if (!areTeamsHostile(p.teamId ?? 'player', b.teamId ?? 'player')) continue;
            const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
            const dist = Math.hypot(c.cx - ex, c.cz - ez);
            if (dist > CLUSTER_BLAST_RADIUS + 2.5) continue;
            const falloff = Math.max(0.35, 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.5)) * 0.6);
            const bDmg = Math.round(220 * falloff);
            if (
              this.damageBuilding(bKey, bDmg, {
                deferPowerSolve: true,
                suppressExplosionVfx: clusterSecondaryPops >= 3,
              })
            ) {
              anyClusterBuildingDestroyed = true;
              clusterSecondaryPops++;
            }
          }

          // 1c. Damage hostile architectural structures in Cluster Charge blast radius
          for (const [sKey, st] of Object.entries(this.state.structures)) {
            if (!areTeamsHostile(p.teamId ?? 'player', st.teamId ?? 'player')) continue;
            const hit = getStructureHitPoint(st);
            const dist = Math.hypot(hit.x - ex, hit.z - ez);
            if (dist > CLUSTER_BLAST_RADIUS + 2.0) continue;
            const falloff = Math.max(0.35, 1 - (dist / (CLUSTER_BLAST_RADIUS + 2.0)) * 0.6);
            if (
              this.damageStructure(sKey, Math.round(220 * falloff), {
                suppressExplosionVfx: clusterSecondaryPops >= 3,
              })
            ) {
              clusterSecondaryPops++;
            }
          }
          if (anyClusterBuildingDestroyed) {
            this.solvePowerGrids(0);
          }

          // 2. Blast destructible state.flora (trees, bushes, stone boulders — keep rare collectibles safe!)
          for (const [floraId, flora] of Object.entries(this.state.flora)) {
            if (flora.kind !== 'tree' && flora.kind !== 'bush' && flora.kind !== 'stone') continue;
            if (Math.hypot(flora.x - ex, flora.z - ez) > CLUSTER_BLAST_RADIUS) continue;
            delete this.state.flora[floraId];
            propsCleared++;
            if (flora.kind === 'stone') {
              this.addItem(p.inventory, 'ore_regolith', 5);
            } else if (flora.kind === 'tree') {
              this.addItem(p.inventory, 'bio_raw', 4);
              this.addItem(p.inventory, 'bio_sparkleaf', 2);
            } else {
              this.addItem(p.inventory, 'bio_sparkleaf', 3);
            }
          }

          // 3. Blast ALL destructible streamed chunk trees, bamboo, coral, ferns & mineable ground rocks in radius!
          const minCx = Math.floor((ex - CLUSTER_BLAST_RADIUS) / CHUNK_SIZE);
          const maxCx = Math.floor((ex + CLUSTER_BLAST_RADIUS) / CHUNK_SIZE);
          const minCz = Math.floor((ez - CLUSTER_BLAST_RADIUS) / CHUNK_SIZE);
          const maxCz = Math.floor((ez + CLUSTER_BLAST_RADIUS) / CHUNK_SIZE);

          for (let cz = minCz; cz <= maxCz; cz++) {
            for (let cx = minCx; cx <= maxCx; cx++) {
              const content = generateChunkContent(cx, cz, oreNodes);

              content.canopyTrees.forEach((t, i) => {
                if (Math.hypot(t.x - ex, t.z - ez) > CLUSTER_BLAST_RADIUS) return;
                const k = chunkPropKey(cx, cz, 'tree', i);
                if (this.state.chunkPropHp[k] === 0) return;
                this.state.chunkPropHp[k] = 0;
                propsCleared++;
                this.addItem(p.inventory, 'bio_raw', 4);
                this.addItem(p.inventory, 'bio_sparkleaf', 2);
              });

              content.bambooClusters.forEach((b, i) => {
                if (Math.hypot(b.x - ex, b.z - ez) > CLUSTER_BLAST_RADIUS) return;
                const k = chunkPropKey(cx, cz, 'bamboo', i);
                if (this.state.chunkPropHp[k] === 0) return;
                this.state.chunkPropHp[k] = 0;
                propsCleared++;
                this.addItem(p.inventory, 'bio_raw', 3);
                this.addItem(p.inventory, 'bio_sparkleaf', 2);
              });

              content.coralClusters.forEach((c, i) => {
                if (Math.hypot(c.x - ex, c.z - ez) > CLUSTER_BLAST_RADIUS) return;
                const k = chunkPropKey(cx, cz, 'coral', i);
                if (this.state.chunkPropHp[k] === 0) return;
                this.state.chunkPropHp[k] = 0;
                propsCleared++;
                this.addItem(p.inventory, 'bio_sparkleaf', 3);
                this.addItem(p.inventory, 'bio_raw', 2);
              });

              content.ferns.forEach((f, i) => {
                if (Math.hypot(f.x - ex, f.z - ez) > CLUSTER_BLAST_RADIUS) return;
                const k = chunkPropKey(cx, cz, 'fern', i);
                if (this.state.chunkPropHp[k] === 0) return;
                this.state.chunkPropHp[k] = 0;
                propsCleared++;
                this.addItem(p.inventory, 'bio_sparkleaf', 2);
              });

              content.boulders.forEach((b, i) => {
                if (!isChunkBoulderMineable(b)) return;
                if (Math.hypot(b.x - ex, b.z - ez) > CLUSTER_BLAST_RADIUS + Math.max(b.sx, b.sz) * 0.4) return;
                const k = chunkPropKey(cx, cz, 'boulder', i);
                if (this.state.chunkPropHp[k] === 0) return;
                this.state.chunkPropHp[k] = 0;
                propsCleared++;
                this.addItem(p.inventory, 'ore_regolith', 5);
              });
            }
          }

          // 4. Sever any zipline whose anchor sits inside the blast radius
          if (Array.isArray(this.state.ziplines)) {
            this.state.ziplines = this.state.ziplines.filter((zl) => {
              const hitStart = Math.hypot(zl.startX - ex, zl.startZ - ez) <= CLUSTER_BLAST_RADIUS * 0.7;
              const hitEnd = Math.hypot(zl.endX - ex, zl.endZ - ez) <= CLUSTER_BLAST_RADIUS * 0.7;
              return !hitStart && !hitEnd;
            });
          }
        }

        const parts: string[] = [];
        if (enemiesKilled > 0) parts.push(`${enemiesKilled} hostiles neutralized`);
        else if (enemiesHit > 0) parts.push(`${enemiesHit} hostiles damaged`);
        if (propsCleared > 0) parts.push(`${propsCleared} trees/rocks cleared`);
        const detail = parts.length > 0 ? ` — ${parts.join(', ')}` : '';
        return {
          ok: true,
          message: `DETONATED ${charges.length} CLUSTER CHARGE${charges.length === 1 ? '' : 'S'}${detail}`,
        };
      }

      case 'COLLECT_SALVAGE_CRATE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        if (!Array.isArray(this.state.salvageCrates)) this.state.salvageCrates = [];
        const idx = this.state.salvageCrates.findIndex((c) => c.id === cmd.crateId);
        if (idx < 0) return { ok: false, message: 'Salvage box already collected' };
        const crate = this.state.salvageCrates[idx];
        const dist = Math.hypot(p.x - crate.x, p.z - crate.z);
        if (dist > 8.5) {
          return { ok: false, message: 'Move closer to pick up Salvage Box' };
        }
        const summary: string[] = [];
        for (const [itemId, count] of Object.entries(crate.items)) {
          if (!count || count <= 0) continue;
          this.addItem(p.inventory, itemId as ItemId, count);
          summary.push(`+${count} ${itemLabel(itemId as ItemId)}`);
        }
        this.state.salvageCrates.splice(idx, 1);
        return {
          ok: true,
          message:
            summary.length > 0
              ? `Salvaged ${crate.sourceBuildingName} (50%): ${summary.join(', ')}`
              : `Cleared empty salvage crate`,
        };
      }

      case 'ORDER_UNITS': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const pTeam = p.teamId ?? 'player';
        const validUnits: EnemyEntity[] = [];
        for (const uid of cmd.unitIds) {
          const u = this.state.enemies[uid];
          if (u && getUnitTeam(u) === pTeam) {
            validUnits.push(u);
          }
        }
        if (validUnits.length === 0) {
          return { ok: false, message: 'No friendly units selected' };
        }
        const mode: FriendlyUnitOrderMode = cmd.mode ?? 'attack';
        const total = validUnits.length;
        const unitLabel = `${total} unit${total === 1 ? '' : 's'}`;

        if (mode === 'follow') {
          validUnits.forEach((u) => {
            u.orderMode = 'follow';
            u.followPlayerId = cmd.playerId;
            u.orderX = undefined;
            u.orderZ = undefined;
            u.orderPatrolRadius = undefined;
            u.homeX = p.x;
            u.homeZ = p.z;
            u.patrolRadius = 5;
            u.returningHome = false;
          });
          return {
            ok: true,
            message: `🏃 ${unitLabel} set to FOLLOW PLAYER (Escort Formation)`,
          };
        }

        if (mode === 'hold') {
          const hasExplicitTarget = cmd.targetX !== undefined && cmd.targetZ !== undefined;
          const clampedX = hasExplicitTarget
            ? Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, cmd.targetX!))
            : undefined;
          const clampedZ = hasExplicitTarget
            ? Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, cmd.targetZ!))
            : undefined;
          validUnits.forEach((u, i) => {
            u.orderMode = 'hold';
            u.followPlayerId = undefined;
            u.orderPatrolRadius = undefined;
            u.patrolRadius = 2.5;
            u.returningHome = false;
            if (clampedX !== undefined && clampedZ !== undefined) {
              const ringRadius = total <= 1 ? 0 : 1.9 + Math.floor(i / 6) * 2.1;
              const angle = total <= 1 ? 0 : (i / Math.min(total, 6)) * Math.PI * 2;
              const destX = clampedX + Math.cos(angle) * ringRadius;
              const destZ = clampedZ + Math.sin(angle) * ringRadius;
              u.orderX = destX;
              u.orderZ = destZ;
              u.homeX = destX;
              u.homeZ = destZ;
            } else {
              u.orderX = undefined;
              u.orderZ = undefined;
              u.homeX = u.x;
              u.homeZ = u.z;
            }
          });
          return {
            ok: true,
            message:
              clampedX !== undefined && clampedZ !== undefined
                ? `⚓ ${unitLabel} ordered to HOLD POSITION at (${Math.round(clampedX)}, ${Math.round(clampedZ)})`
                : `⚓ ${unitLabel} HOLDING CURRENT POSITION`,
          };
        }

        const rawX = cmd.targetX ?? p.x;
        const rawZ = cmd.targetZ ?? p.z;
        const clampedX = Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, rawX));
        const clampedZ = Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, rawZ));

        if (mode === 'patrol') {
          const patrolR = Math.max(10, Math.min(60, Math.round(cmd.patrolRadius ?? 24)));
          validUnits.forEach((u, i) => {
            const phase = (i / Math.max(1, total)) * Math.PI * 2;
            u.orderMode = 'patrol';
            u.followPlayerId = undefined;
            u.homeX = clampedX;
            u.homeZ = clampedZ;
            u.patrolRadius = patrolR;
            u.orderPatrolRadius = patrolR;
            u.patrolPhase = phase;
            u.orderX = clampedX + Math.cos(phase) * patrolR;
            u.orderZ = clampedZ + Math.sin(phase) * patrolR;
            u.returningHome = false;
          });
          return {
            ok: true,
            message: `🛡 ${unitLabel} PATROLLING (${Math.round(clampedX)}, ${Math.round(clampedZ)}) • ${patrolR}m radius`,
          };
        }

        // Default: 'attack' (Assault / Attack-Move to coordinates)
        validUnits.forEach((u, i) => {
          const ringRadius = total <= 1 ? 0 : 1.9 + Math.floor(i / 6) * 2.1;
          const angle = total <= 1 ? 0 : (i / Math.min(total, 6)) * Math.PI * 2;
          u.orderMode = 'attack';
          u.followPlayerId = undefined;
          u.orderPatrolRadius = undefined;
          u.patrolRadius = 10;
          u.orderX = clampedX + Math.cos(angle) * ringRadius;
          u.orderZ = clampedZ + Math.sin(angle) * ringRadius;
          u.returningHome = false;
        });
        return {
          ok: true,
          message: `⚔ ${unitLabel} ATTACK-MOVING to (${Math.round(clampedX)}, ${Math.round(clampedZ)})`,
        };
      }

      case 'SPAWN_COMBAT_UNIT': {
        const clampedX = Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, cmd.x));
        const clampedZ = Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, cmd.z));
        const unit = this.spawnCombatUnit({
          kind: cmd.kind,
          teamId: cmd.teamId,
          x: clampedX,
          z: clampedZ,
          orderX: cmd.orderX,
          orderZ: cmd.orderZ,
          isRaider: cmd.isRaider,
          guardLabel: cmd.guardLabel,
        });
        return {
          ok: true,
          message: `Deployed ${getUnitDisplayName(unit)} (${unit.teamId?.toUpperCase()})`,
        };
      }

      case 'DAMAGE_BUILDING': {
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!b) return { ok: false, message: 'No building at target tile' };
        const destroyed = this.damageBuilding(tileKey(b.gx, b.gz), Math.max(1, Math.round(cmd.damage)));
        return {
          ok: true,
          message: destroyed
            ? `${BUILDINGS[b.type].name} destroyed — 50% Salvage Box dropped`
            : `${BUILDINGS[b.type].name} damaged (${b.hp}/${b.maxHp} HP)`,
        };
      }

      case 'DAMAGE_STRUCTURE': {
        const s = this.state.structures[cmd.key];
        if (!s) return { ok: false, message: 'No structure at target key' };
        const destroyed = this.damageStructure(cmd.key, Math.max(1, Math.round(cmd.damage)));
        return {
          ok: true,
          message: destroyed
            ? `${BUILDINGS[s.type].name} destroyed — 50% Salvage Box dropped`
            : `${BUILDINGS[s.type].name} damaged (${s.hp}/${s.maxHp} HP)`,
        };
      }

      case 'REPAIR_STRUCTURE': {
        const p = this.state.players[cmd.playerId];
        const s = this.state.structures[cmd.key];
        if (!p || !s) return { ok: false, message: 'No structure found to repair' };
        if (areTeamsHostile(p.teamId ?? 'player', s.teamId ?? 'player')) {
          return { ok: false, message: 'Cannot repair hostile fortification' };
        }
        const maxHp = s.maxHp ?? getBuildingMaxHp(s.type);
        const curHp = s.hp ?? maxHp;
        if (curHp >= maxHp) {
          return { ok: false, message: `${BUILDINGS[s.type].name} is already at full integrity` };
        }
        s.maxHp = maxHp;
        s.hp = maxHp;
        return {
          ok: true,
          message: `Repaired ${BUILDINGS[s.type].name} (${maxHp}/${maxHp} HP)`,
        };
      }

      case 'ATTACK_BUILDING': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!b) return { ok: false, message: 'No target building' };
        if (!areTeamsHostile(p.teamId ?? 'player', b.teamId ?? 'player')) {
          return { ok: false, message: 'Friendly building — ceasefire' };
        }
        const dmg = Math.max(1, Math.round(cmd.damage));
        const bName = BUILDINGS[b.type].name;
        const destroyed = this.damageBuilding(tileKey(b.gx, b.gz), dmg);
        return {
          ok: true,
          message: destroyed
            ? `★ DESTROYED ${bName}! Salvage Box dropped`
            : `Hit ${bName} -${dmg} HP (${b.hp}/${b.maxHp} HP)`,
        };
      }

      case 'ATTACK_STRUCTURE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const s = this.state.structures[cmd.key];
        if (!s) return { ok: false, message: 'No target structure' };
        if (!areTeamsHostile(p.teamId ?? 'player', s.teamId ?? 'player')) {
          return { ok: false, message: 'Friendly fortification — ceasefire' };
        }
        const dmg = Math.max(1, Math.round(cmd.damage));
        const sName = BUILDINGS[s.type].name;
        const destroyed = this.damageStructure(cmd.key, dmg);
        return {
          ok: true,
          message: destroyed
            ? `★ BREACHED ${sName}! Salvage Box dropped`
            : `Hit ${sName} -${dmg} HP (${s.hp}/${s.maxHp} HP)`,
        };
      }

      case 'TRIGGER_UESC_STEP': {
        if (cmd.action === 'expand') {
          const res = executeUescNodeExpansion(this.state, this.getUescCallbacks(), true);
          return res.expanded && res.node
            ? { ok: true, message: `UESC claimed ${res.node.resource} node at (${res.node.gx}, ${res.node.gz})` }
            : { ok: false, message: 'No eligible unclaimed node for UESC expansion' };
        } else {
          const res = executeUescPeriodicRaid(this.state, this.getUescCallbacks());
          return res.launched
            ? { ok: true, message: `UESC dispatched raid wave (${res.squadSize} units)` }
            : { ok: false, message: 'Could not launch UESC raid (no core or no player buildings)' };
        }
      }

      case 'SET_UNIT_BLUEPRINT': {
        const p = this.state.players[cmd.playerId];
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!p || !b || b.type !== 'unit_fabricator') {
          return { ok: false, message: 'Invalid Unit Fabricator Bay' };
        }
        if (areTeamsHostile(p.teamId ?? 'player', b.teamId ?? 'player')) {
          return { ok: false, message: 'Cannot configure hostile fabricator' };
        }
        // Refund any buffered ingredients cleanly back to player inventory when switching unit blueprints
        for (const [itemId, count] of Object.entries(b.inputs)) {
          if (count && count > 0) this.addItem(p.inventory, itemId as ItemId, count);
        }
        b.inputs = {};
        b.craftProgress = 0;
        b.unitBlueprintId = cmd.unitKind;
        return { ok: true, message: `UF-01 Blueprint set to ${COMBAT_UNIT_SPECS[cmd.unitKind].playerName}` };
      }

      case 'SET_UNIT_RALLY': {
        const p = this.state.players[cmd.playerId];
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!p || !b || b.type !== 'unit_fabricator') {
          return { ok: false, message: 'Invalid Unit Fabricator Bay' };
        }
        b.unitRallyX = Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, cmd.rallyX));
        b.unitRallyZ = Math.max(-WORLD_PLAYABLE_RADIUS + 20, Math.min(WORLD_PLAYABLE_RADIUS - 20, cmd.rallyZ));
        return {
          ok: true,
          message: `UF-01 Rally set to (${Math.round(b.unitRallyX)}, ${Math.round(b.unitRallyZ)})`,
        };
      }

      case 'ORDER_ARTILLERY_STRIKE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const myTeam = p.teamId ?? 'player';
        const tx = Math.max(-WORLD_PLAYABLE_RADIUS + 16, Math.min(WORLD_PLAYABLE_RADIUS - 16, cmd.targetX));
        const tz = Math.max(-WORLD_PLAYABLE_RADIUS + 16, Math.min(WORLD_PLAYABLE_RADIUS - 16, cmd.targetZ));
        const salvo = Math.max(1, Math.min(10, Math.floor(cmd.salvoCount ?? 3)));

        let assigned = 0;
        let outOfRangeCount = 0;
        let unreadyCount = 0;

        for (const b of Object.values(this.state.buildings)) {
          if (b.type !== 'artillery_battery') continue;
          if ((b.teamId ?? 'player') !== myTeam) continue;
          if (cmd.batteryGx !== undefined && cmd.batteryGz !== undefined) {
            if (b.gx !== cmd.batteryGx || b.gz !== cmd.batteryGz) continue;
          }
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const dist = Math.hypot(tx - c.cx, tz - c.cz);
          if (dist < ARTILLERY_MIN_RANGE_M || dist > ARTILLERY_MAX_RANGE_M) {
            outOfRangeCount++;
            continue;
          }
          if (b.powerStatus !== 'powered' || !getActiveArtilleryShellProfile(b)) {
            unreadyCount++;
            continue;
          }
          b.artilleryTargetX = tx;
          b.artilleryTargetZ = tz;
          b.artillerySalvoRemaining = salvo;
          // Initialize from resting chassis bearing if never aimed yet so cupola visibly slews onto target!
          if (b.turretYaw === undefined) {
            b.turretYaw = -b.dir * (Math.PI / 2);
          }
          if (b.artilleryPitch === undefined) {
            b.artilleryPitch = ARTILLERY_DEFAULT_PITCH_RAD;
          }
          assigned++;
        }

        if (assigned > 0) {
          return {
            ok: true,
            message: `🎯 Fire Mission locked (${Math.round(tx)}, ${Math.round(tz)}) — ${assigned} HT-155 batter${assigned === 1 ? 'y' : 'ies'} firing ${salvo}-round salvo!`,
          };
        }
        if (unreadyCount > 0) {
          return { ok: false, message: 'HT-155 in range needs 45 MW power & Breach/Cluster/EMP shells' };
        }
        if (outOfRangeCount > 0) {
          return { ok: false, message: `Target outside HT-155 range (${ARTILLERY_MIN_RANGE_M}m–${ARTILLERY_MAX_RANGE_M}m)` };
        }
        return { ok: false, message: 'Build an HT-155 Heavy Artillery Battery first' };
      }

      case 'SET_ARTILLERY_MODE': {
        const p = this.state.players[cmd.playerId];
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!p || !b || b.type !== 'artillery_battery') {
          return { ok: false, message: 'Invalid HT-155 Artillery Battery' };
        }
        if (areTeamsHostile(p.teamId ?? 'player', b.teamId ?? 'player')) {
          return { ok: false, message: 'Cannot configure hostile artillery' };
        }
        b.artilleryAutoFire = cmd.autoFire;
        if (cmd.clearMission) {
          b.artilleryTargetX = undefined;
          b.artilleryTargetZ = undefined;
          b.artillerySalvoRemaining = 0;
        }
        return {
          ok: true,
          message: cmd.clearMission
            ? 'HT-155 Fire Mission cancelled'
            : `HT-155 Auto-Fire ${cmd.autoFire ? 'ENABLED' : 'MANUAL ONLY'}`,
        };
      }

      case 'SET_MISSILE_WARHEAD': {
        const p = this.state.players[cmd.playerId];
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!p || !b || b.type !== 'missile_silo') {
          return { ok: false, message: 'Invalid Strategic Missile Silo' };
        }
        if (areTeamsHostile(p.teamId ?? 'player', b.teamId ?? 'player')) {
          return { ok: false, message: 'Cannot configure hostile missile silo' };
        }
        if (b.missileWarheadType !== cmd.warheadType) {
          // Refund buffered belt parts back to player cleanly when swapping warheads
          for (const [itemId, count] of Object.entries(b.inputs)) {
            if (count && count > 0) this.addItem(p.inventory, itemId as ItemId, count);
          }
          b.inputs = {};
          b.craftProgress = 0;
          b.missileReady = false;
          b.missileWarheadType = cmd.warheadType;
        }
        return { ok: true, message: `MS-01 Warhead set to ${MISSILE_WARHEAD_SPECS[cmd.warheadType].name}` };
      }

      case 'LAUNCH_MISSILE': {
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const myTeam = p.teamId ?? 'player';
        const tx = Math.max(-WORLD_PLAYABLE_RADIUS + 18, Math.min(WORLD_PLAYABLE_RADIUS - 18, cmd.targetX));
        const tz = Math.max(-WORLD_PLAYABLE_RADIUS + 18, Math.min(WORLD_PLAYABLE_RADIUS - 18, cmd.targetZ));

        let chosen: BuildingEntity | null = null;
        let sawUnready = false;
        let sawTooClose = false;
        let sawEmp = false;

        for (const b of Object.values(this.state.buildings)) {
          if (b.type !== 'missile_silo') continue;
          if ((b.teamId ?? 'player') !== myTeam) continue;
          if (cmd.siloGx !== undefined && cmd.siloGz !== undefined) {
            if (b.gx !== cmd.siloGx || b.gz !== cmd.siloGz) continue;
          }
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const dist = Math.hypot(tx - c.cx, tz - c.cz);
          if (dist < MISSILE_MIN_RANGE_M) {
            sawTooClose = true;
            continue;
          }
          if ((b.empDisabledSec ?? 0) > 0) {
            sawEmp = true;
            continue;
          }
          if (b.powerStatus !== 'powered' || !b.missileReady) {
            sawUnready = true;
            continue;
          }
          chosen = b;
          break;
        }

        if (!chosen) {
          if (sawEmp) return { ok: false, message: 'MS-01 Silo offline due to EMP disruption' };
          if (sawTooClose) return { ok: false, message: `Target inside ${MISSILE_MIN_RANGE_M}m safety perimeter` };
          if (sawUnready) return { ok: false, message: 'No armed MS-01 Missile Silo ready (needs 85 MW, fuel & warhead assembly)' };
          return { ok: false, message: 'Build an MS-01 Strategic Missile Silo first' };
        }

        const wh = chosen.missileWarheadType ?? 'he';
        const spec = MISSILE_WARHEAD_SPECS[wh];
        // Consume 20 m³ rocket/ion/hyper fuel from silo buffer
        let fuelNeeded = MISSILE_FUEL_REQUIRED_M3;
        for (const fid of MISSILE_PIPE_FUELS) {
          const avail = chosen.fluidBuffers[fid] ?? 0;
          if (avail <= 0) continue;
          const take = Math.min(avail, fuelNeeded);
          const rem = avail - take;
          if (rem <= 0.01) delete chosen.fluidBuffers[fid];
          else chosen.fluidBuffers[fid] = rem;
          fuelNeeded -= take;
          if (fuelNeeded <= 0.01) break;
        }
        for (const ing of spec.ingredients) {
          this.removeItem(chosen.inputs, ing.item, ing.amount);
        }

        chosen.missileReady = false;
        chosen.craftProgress = 0;
        chosen.missilesLaunched = (chosen.missilesLaunched ?? 0) + 1;
        chosen.missileLastLaunchTick = this.state.tick;

        const c = getBuildingCenterWorld(chosen.type, chosen.gx, chosen.gz, chosen.dir);
        const startY = Math.max(getTerrainHeight(c.cx, c.cz), getBuildingBaseY(this.state, chosen)) + 1.2;

        // Resolve 4 precise MIRV submunition targets when launching a Cluster ICBM (WH-HE)
        let resolvedSubTargets: Array<{ x: number; z: number }> | undefined;
        let aimX = tx;
        let aimZ = tz;
        if (wh === 'he') {
          const clampCoord = (v: number) => Math.max(-WORLD_PLAYABLE_RADIUS + 18, Math.min(WORLD_PLAYABLE_RADIUS - 18, v));
          const list: Array<{ x: number; z: number }> = [];
          if (Array.isArray(cmd.subTargets) && cmd.subTargets.length > 0) {
            for (const pt of cmd.subTargets.slice(0, CLUSTER_SUBMUNITION_COUNT)) {
              const px = clampCoord(pt.x);
              const pz = clampCoord(pt.z);
              // Keep submunitions inside the general strike zone (generous margin so snapped buildings on the edge still qualify)
              const dZone = Math.hypot(px - tx, pz - tz);
              if (dZone > CLUSTER_STRIKE_ZONE_RADIUS_M + 10) {
                const sc = (CLUSTER_STRIKE_ZONE_RADIUS_M + 10) / dZone;
                list.push({ x: clampCoord(tx + (px - tx) * sc), z: clampCoord(tz + (pz - tz) * sc) });
              } else {
                list.push({ x: px, z: pz });
              }
            }
          }
          // If fewer than 4 points were specified (e.g. quick-fire or War Room manual coords), auto-fill remaining onto nearby hostile structures or a tight 18m precision diamond
          if (list.length < CLUSTER_SUBMUNITION_COUNT) {
            const hostilePts: Array<{ x: number; z: number; d: number }> = [];
            for (const hb of Object.values(this.state.buildings)) {
              if (!areTeamsHostile(myTeam, hb.teamId ?? 'player')) continue;
              const hc = getBuildingCenterWorld(hb.type, hb.gx, hb.gz, hb.dir);
              const hd = Math.hypot(hc.cx - tx, hc.cz - tz);
              if (hd <= CLUSTER_STRIKE_ZONE_RADIUS_M) hostilePts.push({ x: hc.cx, z: hc.cz, d: hd });
            }
            hostilePts.sort((a, b) => a.d - b.d);
            for (const hp of hostilePts) {
              if (list.length >= CLUSTER_SUBMUNITION_COUNT) break;
              if (list.some((p) => Math.hypot(p.x - hp.x, p.z - hp.z) < 7)) continue;
              list.push({ x: clampCoord(hp.x), z: clampCoord(hp.z) });
            }
            const fallbackOffsets: ReadonlyArray<[number, number]> = [
              [-14, -10],
              [14, -10],
              [14, 12],
              [-14, 12],
            ];
            let fi = 0;
            while (list.length < CLUSTER_SUBMUNITION_COUNT && fi < fallbackOffsets.length) {
              const [ox, oz] = fallbackOffsets[fi++];
              const fx = clampCoord(tx + ox);
              const fz = clampCoord(tz + oz);
              if (!list.some((p) => Math.hypot(p.x - fx, p.z - fz) < 6)) {
                list.push({ x: fx, z: fz });
              }
            }
            while (list.length < CLUSTER_SUBMUNITION_COUNT) {
              list.push({ x: tx, z: tz });
            }
          }
          resolvedSubTargets = list;
          aimX = list.reduce((acc, p) => acc + p.x, 0) / list.length;
          aimZ = list.reduce((acc, p) => acc + p.z, 0) / list.length;
        }

        const targetY = getTerrainHeight(aimX, aimZ);
        const dist = Math.hypot(aimX - c.cx, aimZ - c.cz);
        const launchPrepSec = MISSILE_LAUNCH_PREP_SEC;
        const flightDurationSec = Math.max(4.4, Math.min(7.6, 2.2 + dist / 88));
        const peakHeightM = Math.max(startY, targetY) + Math.max(100, Math.min(235, dist * 0.44));

        if (!Array.isArray(this.state.strategicMissiles)) this.state.strategicMissiles = [];
        const missile: StrategicMissileEntity = {
          id: `icbm_${this.state.nextEntityId++}`,
          teamId: myTeam,
          warheadType: wh,
          startX: c.cx,
          startY,
          startZ: c.cz,
          targetX: aimX,
          targetY,
          targetZ: aimZ,
          peakHeightM,
          elapsedSec: 0,
          launchPrepSec,
          flightDurationSec,
          x: c.cx,
          y: startY - 3.8,
          z: c.cz,
          splashRadius: spec.splashRadiusM,
          unitDamage: spec.unitDamage,
          buildingDamage: spec.buildingDamage,
          empDurationSec: spec.empDurationSec,
          falloutDurationSec: spec.falloutDurationSec,
          falloutRadiusM: spec.falloutRadiusM,
          interceptHp: CIWS_MISSILE_INTERCEPT_HP,
          color: spec.accentColor,
          subTargets: resolvedSubTargets,
          splitFlightU: resolvedSubTargets ? CLUSTER_SPLIT_FLIGHT_U : undefined,
        };
        this.state.strategicMissiles.push(missile);

        const totalEta = launchPrepSec + flightDurationSec;
        return {
          ok: true,
          message: resolvedSubTargets
            ? `🚀 MIRV CLUSTER ICBM LAUNCHED (4× PRECISION SUBMUNITIONS) → (${Math.round(aimX)}, ${Math.round(aimZ)})! ETA ${totalEta.toFixed(1)}s`
            : `🚀 ${spec.name.toUpperCase()} LAUNCH SEQUENCE INITIATED → (${Math.round(aimX)}, ${Math.round(aimZ)})! ETA ${totalEta.toFixed(1)}s`,
        };
      }

      case 'SET_SHIELD_RADIUS': {
        const b = getBuildingAtTile(this.state.buildings, cmd.gx, cmd.gz);
        if (!b || b.type !== 'shield_generator') {
          return { ok: false, message: 'No SG-01 Shield Generator at tile' };
        }
        const player = this.state.players[cmd.playerId];
        if (areTeamsHostile(player?.teamId ?? 'player', b.teamId ?? 'player')) {
          return { ok: false, message: 'Cannot tune hostile SG-01 Shield Generator' };
        }
        const nextRadius = clampShieldRadiusM(cmd.radiusM);
        const prevMax = b.shieldMaxHp ?? computeShieldMaxHp(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M);
        const nextMax = computeShieldMaxHp(nextRadius);
        const ratio = prevMax > 0 ? Math.max(0, Math.min(1, (b.shieldHp ?? prevMax) / prevMax)) : 1;
        b.shieldRadiusM = nextRadius;
        b.shieldMaxHp = nextMax;
        b.shieldHp = Math.round(nextMax * ratio);
        this.solvePowerGrids(0);
        const mw = computeShieldPowerMW(nextRadius);
        return {
          ok: true,
          message: `SG-01 Dome tuned to ${nextRadius}m (${mw} MW)`,
        };
      }

      case 'SET_DEV_SANDBOX_CONFIG': {
        if (this.state.gameMode !== 'sandbox') {
          return { ok: false, message: 'Dev Sandbox tools are only available in DEV • SANDBOX mode' };
        }
        const p = this.state.players[cmd.playerId];
        if (!p) return { ok: false, message: 'Unknown player' };
        const notes: string[] = [];
        if (cmd.enemyAggression !== undefined) {
          this.state.devEnemyAggression = cmd.enemyAggression;
          if (!cmd.enemyAggression) {
            for (const u of Object.values(this.state.enemies)) {
              u.perception = 0;
              u.alertState = 'neutral';
            }
          }
          notes.push(`Enemy Aggression: ${cmd.enemyAggression ? 'ON' : 'OFF (PASSIVE)'}`);
        }
        if (cmd.playerTeamId !== undefined) {
          p.teamId = cmd.playerTeamId;
          notes.push(`Active Faction: ${cmd.playerTeamId === 'uesc' ? 'UESC (HOSTILE)' : 'RUNNER (PLAYER)'}`);
        }
        if (cmd.autoSupplyUesc !== undefined) {
          this.state.devAutoSupplyUesc = cmd.autoSupplyUesc;
          this.solvePowerGrids(0);
          notes.push(`Auto-Supply UESC: ${cmd.autoSupplyUesc ? 'ON' : 'OFF'}`);
        }
        return { ok: true, message: notes.join(' • ') || 'Dev Sandbox config updated' };
      }

      case 'CLEAR_DEV_UNITS': {
        if (this.state.gameMode !== 'sandbox') {
          return { ok: false, message: 'Dev Sandbox tools are only available in DEV • SANDBOX mode' };
        }
        let removed = 0;
        for (const [eid, u] of Object.entries(this.state.enemies)) {
          if (getUnitTeam(u) !== cmd.teamId) continue;
          if (cmd.raidersOnly && !u.isRaider) continue;
          delete this.state.enemies[eid];
          removed++;
        }
        return {
          ok: true,
          message: `Cleared ${removed} ${cmd.teamId.toUpperCase()} ${cmd.raidersOnly ? 'raider' : ''} unit(s)`,
        };
      }
    }
  }

  /** Advance simulation by one fixed step (dt in seconds). */
  public tick(dt: number): void {
    this.state.tick++;

    // 1. Solve connected electrical power networks & burn generator fuel
    this.solvePowerGrids(dt);

    // 2. Pump & equalize pressurized fluid/gas networks (Fluid Extractors -> Pipes -> Thermal Generators / Reactors)
    this.tickFluidNetwork(dt);

    const allBuildings = Object.values(this.state.buildings);

    // 3. Update Miners, Drop-Drills, Production Machines, Storage Crates, Routers, Unit Fabricators & Missile Silos
    for (const b of allBuildings) {
      if ((b.empDisabledSec ?? 0) > 0) {
        b.empDisabledSec = Math.max(0, (b.empDisabledSec ?? 0) - dt);
      }
      if (isMinerType(b.type)) {
        this.tickMiner(b, dt);
      } else if (b.type === 'drop_drill') {
        this.tickDropDrill(b, dt);
      } else if (isProcessorBuilding(b.type)) {
        this.tickProcessor(b, dt);
      } else if (b.type === 'storage') {
        this.tickStorage(b);
      } else if (b.type === 'splitter') {
        this.tickSplitter(b);
      } else if (b.type === 'merger') {
        this.tickMerger(b);
      } else if (b.type === 'fission_reactor') {
        this.tryPushOutput(b);
      } else if (b.type === 'unit_fabricator') {
        this.tickUnitFabricator(b, dt);
      } else if (b.type === 'missile_silo') {
        this.tickMissileSilo(b, dt);
      } else if (b.type === 'shield_generator') {
        this.tickShieldGenerator(b, dt);
      } else if (b.type === 'train_station') {
        // In UNLOAD mode, push stored solid freight out through BOTH opposite-side Green Belt OUT ports!
        if ((b.stationTransferMode ?? 'load') === 'unload') {
          this.tickStorage(b);
        }
      }
    }

    // 4. Update Conveyor Belts (Mk.1–Mk.5)
    for (const b of allBuildings) {
      if (isBeltType(b.type)) {
        this.tickBelt(b, dt);
      }
    }

    // 4b. Advance Automated Maglev Unirail Consists, Bi-Directional Routing & Station Freight Transfers
    this.tickTrainConsists(dt);

    // 5. Update Frontier AI Enemies (UESC Troopers + Spider Bots) & Player Health Regen
    this.tickEnemies(dt);
    this.tickStalkStriders(dt);
    this.tickDuneWeavers(dt);
    this.tickTetherUrchins(dt);
    this.tickTickNestsAndTicks(dt);

    // 5b. Update Belt-Fed Automated Defense Turrets (DT-01 Kinetic & DT-02 Heavy Rail)
    this.tickTurrets(dt);

    // 5c. Update Long-Range Artillery Batteries (HT-155), Point-Defense CIWS-01, Ballistic Shells, Strategic Missiles & Fallout Zones
    this.tickArtillery(dt);
    this.tickArtilleryShells(dt);
    this.tickPointDefense(dt);
    this.tickStrategicMissiles(dt);
    this.tickFalloutZones(dt);

    // 5d. Advance Living UESC Strategic Commander AI (Grace Period, Slow Expansion & Periodic Raids)
    tickUescCommander(this.state, dt, this.getUescCallbacks());

    // 6. Step airborne thrown Cluster Charges & expire transient explosion events
    this.tickClusterCharges(dt);

    // 7. Advance Orbital DCON rocket launch, orbital transit & retro-landing sequence
    this.tickOrbitalRocket(dt);

    // 8. Tick HUB Milestone dispatch cooldown & evaluate headless onboarding / explanation card triggers
    if ((this.state.progression.milestoneCooldownSec ?? 0) > 0) {
      this.state.progression.milestoneCooldownSec = Math.max(
        0,
        (this.state.progression.milestoneCooldownSec ?? 0) - dt
      );
    }
    if (this.state.tick % 10 === 0) {
      const playerIds = Object.keys(this.state.players);
      if (playerIds.length > 0) {
        const primaryPid = playerIds[0];
        evaluateTutorialTriggers(this.state, primaryPid, {
          spawnReconProbe: (targetX, targetZ) => {
            const cb = this.getUescCallbacks();
            for (const ox of [-4.5, 4.5]) {
              const probe = cb.spawnUnit({
                kind: 'trooper',
                teamId: 'uesc',
                x: targetX + ox,
                z: targetZ - 42,
                orderX: targetX + ox * 0.4,
                orderZ: targetZ - 6,
                isRaider: true,
                guardLabel: 'UESC Recon Probe',
              });
              probe.hp = 55;
              probe.maxHp = 55;
            }
            if (this.state.warState) {
              this.state.warState.lastAlertMessage =
                '⚠ UESC RECON PROBE (2× BASE TROOPERS) APPROACHING FROM NORTH — TEST YOUR DT-01 TURRET!';
              this.state.warState.lastAlertTick = this.state.tick;
            }
          },
        });
      }
    }
  }

  private tickTrainConsists(dt: number): void {
    const cars = this.state.trainCars ?? [];
    if (cars.length === 0) return;
    if (!Array.isArray(this.state.trainConsists) || this.state.trainConsists.length === 0) {
      syncTrainConsists(this.state);
    }
    const consists = this.state.trainConsists;
    const carById = new Map(cars.map((c) => [c.id, c]));
    const segById = new Map((this.state.railSegments ?? []).map((s) => [s.id, s]));

    // Reset live station dock telemetry before updating active docked consists
    for (const b of Object.values(this.state.buildings)) {
      if (b.type === 'train_station') {
        b.stationDockProgress = 0;
        b.stationDockAction = null;
        b.stationDockedConsistId = undefined;
      }
    }

    for (const con of consists) {
      const conCars = con.carOrder.map((id) => carById.get(id)).filter((c): c is NonNullable<typeof c> => Boolean(c));
      if (conCars.length === 0) continue;

      const hasLoco = conCars.some((c) => c.carType === 'train_locomotive');
      const setCarHatchTarget = (targetOpen: number) => {
        for (const c of conCars) {
          if (c.carType === 'train_solid_car') {
            const cur = c.hatchOpen ?? 0;
            const step = dt * 2.2;
            c.hatchOpen =
              Math.abs(targetOpen - cur) <= step
                ? targetOpen
                : cur + Math.sign(targetOpen - cur) * step;
          }
        }
      };

      // Prune any stations that were dismantled
      con.timetable = con.timetable.filter((st) => {
        const sb = this.state.buildings[st.stationKey];
        return Boolean(sb && sb.type === 'train_station');
      });

      if (!con.autopilot) {
        con.speedMps = Math.max(0, con.speedMps - TRAIN_BRAKE_MPS2 * dt);
        con.status = 'idle';
        con.statusMessage = con.timetable.length === 0 ? 'IDLE — ADD STOPS IN STATION MENU' : 'AUTOPILOT PAUSED';
        setCarHatchTarget(0);
        continue;
      }

      if (!hasLoco) {
        con.speedMps = 0;
        con.status = 'no_loco';
        con.statusMessage = 'NO LOCOMOTIVE — COUPLE A TR-01 ENGINE';
        setCarHatchTarget(0);
        continue;
      }

      if (con.timetable.length === 0) {
        con.speedMps = 0;
        con.status = 'idle';
        con.statusMessage = 'IDLE — ADD STATIONS TO SCHEDULE';
        setCarHatchTarget(0);
        continue;
      }

      con.currentStopIndex = con.currentStopIndex % con.timetable.length;
      const activeStop = con.timetable[con.currentStopIndex];
      const targetStation = this.state.buildings[activeStop.stationKey];
      if (!targetStation || targetStation.type !== 'train_station') {
        con.path = [];
        continue;
      }
      const stLabel = targetStation.stationName ?? `STATION-${targetStation.stationNumber ?? 1}`;
      const action: 'load' | 'unload' =
        activeStop.action && activeStop.action !== 'station'
          ? activeStop.action
          : targetStation.stationTransferMode ?? 'load';

      // A) Actively Docked at target station: animate crane + TR-02 hatches + execute freight transfer at mid-cycle!
      if (con.dockTimerSec > 0 && con.dockedStationKey === activeStop.stationKey) {
        con.speedMps = 0;
        con.dockTimerSec = Math.max(0, con.dockTimerSec - dt);
        const dur = Math.max(0.5, con.dockDurationSec || TRAIN_DOCK_DURATION_SEC);
        const progress = Math.max(0, Math.min(1, 1 - con.dockTimerSec / dur));

        targetStation.stationDockProgress = progress;
        targetStation.stationDockAction = action;
        targetStation.stationDockedConsistId = con.id;

        // Open TR-02 top hatches during middle 75% of the dock cycle so overhead crane drops cleanly inside!
        const hatchDesired = progress >= 0.12 && progress <= 0.86 ? 1 : 0;
        setCarHatchTarget(hatchDesired);

        if (!con.dockTransferApplied && progress >= 0.5) {
          this.executeTrainCargoTransfer(targetStation, conCars, action);
          con.dockTransferApplied = true;
        }

        const pwrNote = targetStation.powerStatus === 'powered' ? '' : ' [AUX BATTERY]';
        con.status = action === 'load' ? 'loading' : 'unloading';
        con.statusMessage = `${action === 'load' ? 'LOADING' : 'UNLOADING'} AT ${stLabel} (${con.dockTimerSec.toFixed(1)}s)${pwrNote}`;

        if (con.dockTimerSec <= 0) {
          con.dockedStationKey = undefined;
          con.dockTransferApplied = false;
          con.path = [];
          if (con.timetable.length > 1) {
            con.currentStopIndex = (con.currentStopIndex + 1) % con.timetable.length;
          } else {
            // Single-stop route: hold briefly in idle once transfer finishes
            con.status = 'idle';
            con.statusMessage = `DOCKED AT ${stLabel} — ADD 2ND STATION TO LOOP`;
            con.autopilot = false;
          }
        }
        continue;
      }

      setCarHatchTarget(0);

      // B) Plan bi-directional rail path if no active path
      if (con.path.length === 0) {
        const refIdx = con.carOffsetsM.findIndex((off) => Math.abs(off) < 0.01);
        const refCar = conCars[refIdx >= 0 ? refIdx : 0];
        const refFlip = con.carChainFlip[refIdx >= 0 ? refIdx : 0] ?? 1;
        const plan = findRailPathToStation(
          this.state.railSegments ?? [],
          refCar.railSegId,
          refCar.t,
          activeStop.stationKey
        );
        if (!plan) {
          con.speedMps = 0;
          con.status = 'no_path';
          con.statusMessage = `NO RAIL PATH TO ${stLabel}`;
          continue;
        }

        // Determine whether this path departs forward (+1) or push-pull reverse (-1) along physical carOrder
        const firstSeg = segById.get(plan.steps[0].segId);
        let chainDir: 1 | -1 = 1;
        if (firstSeg) {
          const p0 = evaluateRailSegment(firstSeg, refCar.t);
          const travelX = p0.tx * plan.steps[0].dirSign;
          const travelZ = p0.tz * plan.steps[0].dirSign;
          const chainFwdX = Math.sin(refCar.yaw) * refFlip;
          const chainFwdZ = Math.cos(refCar.yaw) * refFlip;
          chainDir = travelX * chainFwdX + travelZ * chainFwdZ >= 0 ? 1 : -1;
        }
        con.chainDirSign = chainDir;
        con.path = plan.steps;
        con.pathStepIndex = 0;
        con.distAlongStepM = plan.startDistAlongFirstM;
        con.targetStopDistM = plan.targetStopDistM;
      }

      // C) Advance smoothly along planned path with realistic Maglev acceleration & braking
      let remainingM = 0;
      if (con.pathStepIndex >= con.path.length - 1) {
        remainingM = Math.max(0, con.targetStopDistM - con.distAlongStepM);
      } else {
        remainingM = Math.max(0, con.path[con.pathStepIndex].lengthM - con.distAlongStepM);
        for (let i = con.pathStepIndex + 1; i < con.path.length - 1; i++) {
          remainingM += con.path[i].lengthM;
        }
        remainingM += con.targetStopDistM;
      }

      if (remainingM <= 0.18) {
        // Arrived cleanly dead-center inside destination TS-01 station!
        con.pathStepIndex = con.path.length - 1;
        con.distAlongStepM = con.targetStopDistM;
        con.speedMps = 0;
        applyConsistPoseAlongPath(this.state, con);
        const dockDur = targetStation.powerStatus === 'powered' ? TRAIN_DOCK_DURATION_SEC : 8.0;
        con.dockDurationSec = dockDur;
        con.dockTimerSec = dockDur;
        con.dockedStationKey = activeStop.stationKey;
        con.dockTransferApplied = false;
        con.status = action === 'load' ? 'loading' : 'unloading';
        con.statusMessage = `DOCKED AT ${stLabel} — ${action.toUpperCase()}ING`;
        continue;
      }

      // Smooth braking curve into the station bay
      const brakeDistM = (con.speedMps * con.speedMps) / (2 * TRAIN_BRAKE_MPS2);
      if (remainingM <= brakeDistM + 1.8) {
        const targetSpeed = Math.max(1.6, Math.sqrt(2 * TRAIN_BRAKE_MPS2 * remainingM));
        con.speedMps = Math.max(targetSpeed, con.speedMps - TRAIN_BRAKE_MPS2 * dt);
        con.status = 'docking';
      } else {
        con.speedMps = Math.min(TRAIN_MAX_SPEED_MPS, con.speedMps + TRAIN_ACCEL_MPS2 * dt);
        con.status = 'en_route';
      }

      let advanceM = Math.min(remainingM, con.speedMps * dt);
      while (advanceM > 1e-5 && con.pathStepIndex < con.path.length) {
        const curStep = con.path[con.pathStepIndex];
        const isLast = con.pathStepIndex === con.path.length - 1;
        const limitM = isLast ? con.targetStopDistM : curStep.lengthM;
        const roomM = Math.max(0, limitM - con.distAlongStepM);
        if (advanceM <= roomM + 1e-5 || isLast) {
          con.distAlongStepM = Math.min(limitM, con.distAlongStepM + advanceM);
          advanceM = 0;
        } else {
          advanceM -= roomM;
          con.pathStepIndex++;
          con.distAlongStepM = 0;
        }
      }

      applyConsistPoseAlongPath(this.state, con);
      const kmh = Math.round(con.speedMps * 3.6);
      con.statusMessage =
        con.status === 'docking'
          ? `DOCKING → ${stLabel} (${Math.round(remainingM)}m)`
          : `EN ROUTE → ${stLabel} (${Math.round(remainingM)}m • ${kmh} km/h)`;
    }
  }

  private executeTrainCargoTransfer(
    station: BuildingEntity,
    cars: Array<WorldState['trainCars'][number]>,
    action: 'load' | 'unload'
  ): void {
    const solidCars = cars.filter((c) => c.carType === 'train_solid_car');
    const liquidCars = cars.filter((c) => c.carType === 'train_liquid_car');

    if (action === 'load') {
      // 1. Transfer solid items from station 24-slot Solid Storage Vault -> TR-02 Solid Cargo Cars
      for (const car of solidCars) {
        if (!car.cargoItems) car.cargoItems = {};
        let carTotal = Object.values(car.cargoItems).reduce<number>((s, n) => s + (n ?? 0), 0);
        for (let si = 0; si < station.storageSlots.length; si++) {
          const slot = station.storageSlots[si];
          if (!slot || slot.count <= 0) continue;
          const room = Math.max(0, TRAIN_SOLID_CAR_CAPACITY - carTotal);
          if (room <= 0) break;
          const move = Math.min(slot.count, room);
          slot.count -= move;
          if (slot.count <= 0) station.storageSlots[si] = null;
          this.addItem(car.cargoItems, slot.item, move);
          carTotal += move;
        }
      }
      // 2. Transfer fluids from station Pressurized Fluid Tank -> TR-03 Liquid Tanker Cars
      for (const car of liquidCars) {
        if (!car.cargoFluids) car.cargoFluids = {};
        let carTotal = Object.values(car.cargoFluids).reduce<number>((s, n) => s + (n ?? 0), 0);
        for (const [fluidId, amt] of Object.entries(station.fluidBuffers)) {
          if (!amt || amt <= 0.01) continue;
          const room = Math.max(0, TRAIN_LIQUID_CAR_CAPACITY - carTotal);
          if (room <= 0.01) break;
          const move = Math.min(amt, room);
          const nextSrc = amt - move;
          if (nextSrc <= 0.01) delete station.fluidBuffers[fluidId as ItemId];
          else station.fluidBuffers[fluidId as ItemId] = nextSrc;
          car.cargoFluids[fluidId as ItemId] = (car.cargoFluids[fluidId as ItemId] ?? 0) + move;
          carTotal += move;
        }
      }
    } else {
      // UNLOAD:
      // 1. Transfer solid items from TR-02 Solid Cargo Cars -> station 24-slot Solid Storage Vault (feeds opposite-side Belt OUT!)
      for (const car of solidCars) {
        if (!car.cargoItems) continue;
        for (const [itemId, amt] of Object.entries(car.cargoItems)) {
          if (!amt || amt <= 0) continue;
          const moved = this.insertIntoStorageSlots(station, itemId as ItemId, amt);
          if (moved > 0) {
            this.removeItem(car.cargoItems, itemId as ItemId, moved);
          }
        }
      }
      // 2. Transfer fluids from TR-03 Liquid Tanker Cars -> station Pressurized Fluid Tank (feeds opposite-side Pipe OUT!)
      let stFluidTotal = Object.values(station.fluidBuffers).reduce<number>((s, n) => s + (n ?? 0), 0);
      for (const car of liquidCars) {
        if (!car.cargoFluids) continue;
        for (const [fluidId, amt] of Object.entries(car.cargoFluids)) {
          if (!amt || amt <= 0.01) continue;
          const room = Math.max(0, STATION_FLUID_CAPACITY - stFluidTotal);
          if (room <= 0.01) break;
          const move = Math.min(amt, room);
          const nextSrc = amt - move;
          if (nextSrc <= 0.01) delete car.cargoFluids[fluidId as ItemId];
          else car.cargoFluids[fluidId as ItemId] = nextSrc;
          station.fluidBuffers[fluidId as ItemId] = (station.fluidBuffers[fluidId as ItemId] ?? 0) + move;
          stFluidTotal += move;
        }
      }
    }
  }

  private triggerOrbitalRocketLaunch(launchedPhase: 1 | 2 | 3 | 4 | 5): void {
    const totalFlightSec =
      ORBITAL_ROCKET_TIMING.IGNITION_SEC +
      ORBITAL_ROCKET_TIMING.ASCENT_SEC +
      ORBITAL_ROCKET_TIMING.ORBIT_WAIT_SEC +
      ORBITAL_ROCKET_TIMING.DESCENT_SEC;
    const prevSeq = this.state.progression.orbitalRocket?.launchSeq ?? 0;
    this.state.progression.orbitalRocket = {
      phase: 'ignition',
      phaseTimer: 0,
      missionElapsed: 0,
      returnEtaSec: totalFlightSec,
      launchedPhase,
      launchSeq: prevSeq + 1,
    };
  }

  private tickOrbitalRocket(dt: number): void {
    const r = this.state.progression.orbitalRocket;
    if (!r || r.phase === 'docked') return;

    r.phaseTimer += dt;
    r.missionElapsed += dt;

    const totalTouchdownAt =
      ORBITAL_ROCKET_TIMING.IGNITION_SEC +
      ORBITAL_ROCKET_TIMING.ASCENT_SEC +
      ORBITAL_ROCKET_TIMING.ORBIT_WAIT_SEC +
      ORBITAL_ROCKET_TIMING.DESCENT_SEC;

    if (r.phase === 'ignition') {
      if (r.phaseTimer >= ORBITAL_ROCKET_TIMING.IGNITION_SEC) {
        r.phase = 'ascending';
        r.phaseTimer -= ORBITAL_ROCKET_TIMING.IGNITION_SEC;
      }
    } else if (r.phase === 'ascending') {
      if (r.phaseTimer >= ORBITAL_ROCKET_TIMING.ASCENT_SEC) {
        r.phase = 'in_orbit';
        r.phaseTimer -= ORBITAL_ROCKET_TIMING.ASCENT_SEC;
      }
    } else if (r.phase === 'in_orbit') {
      if (r.phaseTimer >= ORBITAL_ROCKET_TIMING.ORBIT_WAIT_SEC) {
        r.phase = 'descending';
        r.phaseTimer -= ORBITAL_ROCKET_TIMING.ORBIT_WAIT_SEC;
      }
    } else if (r.phase === 'descending') {
      if (r.phaseTimer >= ORBITAL_ROCKET_TIMING.DESCENT_SEC) {
        r.phase = 'touchdown';
        r.phaseTimer -= ORBITAL_ROCKET_TIMING.DESCENT_SEC;
      }
    } else if (r.phase === 'touchdown') {
      if (r.phaseTimer >= ORBITAL_ROCKET_TIMING.TOUCHDOWN_SEC) {
        r.phase = 'docked';
        r.phaseTimer = 0;
        r.missionElapsed = 0;
        r.returnEtaSec = 0;
        return;
      }
    }

    r.returnEtaSec = r.phase === 'touchdown' ? 0 : Math.max(0, totalTouchdownAt - r.missionElapsed);
  }

  private tickClusterCharges(dt: number): void {
    if (Array.isArray(this.state.explosions) && this.state.explosions.length > 0) {
      this.state.explosions = this.state.explosions.filter((e) => this.state.tick - e.createdTick <= 24);
    }
    if (!Array.isArray(this.state.clusterCharges) || this.state.clusterCharges.length === 0) return;

    for (const chg of this.state.clusterCharges) {
      if (chg.landed) {
        if (chg.stuckEnemyId) {
          const e = this.state.enemies[chg.stuckEnemyId];
          if (e) {
            chg.x = e.x;
            chg.y = e.y + getUnitAimHeight(e.kind);
            chg.z = e.z;
          } else {
            chg.stuckEnemyId = undefined;
            chg.landed = false;
            chg.vx = 0;
            chg.vy = 0;
            chg.vz = 0;
          }
        }
        continue;
      }

      // Parabolic short-throw arc with swept collision against ALL glass/walls/structures/buildings/POIs/terrain!
      const prevX = chg.x;
      const prevY = chg.y;
      const prevZ = chg.z;

      chg.vy -= 22 * dt;
      const nextX = prevX + chg.vx * dt;
      const nextY = prevY + chg.vy * dt;
      const nextZ = prevZ + chg.vz * dt;

      // Swept solid obstacle check (`ignoreGlass: false` blocks armored glass fences, window walls & glass foundations!)
      const obstacleHit = raycastCombatObstacles(this.state, prevX, prevY, prevZ, nextX, nextY, nextZ, {
        ignoreGlass: false,
      });

      // Check direct mid-air stick onto any enemy along the unoccluded portion of this step
      const stepEndX = obstacleHit ? obstacleHit.x : nextX;
      const stepEndY = obstacleHit ? obstacleHit.y : nextY;
      const stepEndZ = obstacleHit ? obstacleHit.z : nextZ;
      const segDx = stepEndX - prevX;
      const segDy = stepEndY - prevY;
      const segDz = stepEndZ - prevZ;
      const segLenSq = segDx * segDx + segDy * segDy + segDz * segDz;

      let stuck = false;
      for (const e of Object.values(this.state.enemies)) {
        const ey = e.y + getUnitAimHeight(e.kind);
        const tProj =
          segLenSq > 1e-6
            ? Math.max(0, Math.min(1, ((e.x - prevX) * segDx + (ey - prevY) * segDy + (e.z - prevZ) * segDz) / segLenSq))
            : 1;
        const cx = prevX + segDx * tProj;
        const cy = prevY + segDy * tProj;
        const cz = prevZ + segDz * tProj;
        if (Math.hypot(cx - e.x, cy - ey, cz - e.z) <= 1.15) {
          chg.landed = true;
          chg.stuckEnemyId = e.id;
          chg.vx = 0;
          chg.vy = 0;
          chg.vz = 0;
          chg.x = e.x;
          chg.y = ey;
          chg.z = e.z;
          stuck = true;
          break;
        }
      }
      if (stuck) continue;

      if (obstacleHit) {
        // Stick flush on the front face of the struck glass fence, window wall, wall, building, POI, or cliff
        const fullDx = nextX - prevX;
        const fullDy = nextY - prevY;
        const fullDz = nextZ - prevZ;
        const fullLen = Math.hypot(fullDx, fullDy, fullDz);
        const backOff = fullLen > 1e-4 ? Math.min(0.12, fullLen * obstacleHit.t) : 0;
        const invLen = fullLen > 1e-4 ? 1 / fullLen : 0;
        chg.x = obstacleHit.x - fullDx * invLen * backOff;
        chg.y = obstacleHit.y - fullDy * invLen * backOff;
        chg.z = obstacleHit.z - fullDz * invLen * backOff;
        chg.vx = 0;
        chg.vy = 0;
        chg.vz = 0;
        chg.landed = true;
        continue;
      }

      chg.x = nextX;
      chg.y = nextY;
      chg.z = nextZ;

      // Land cleanly on terrain or elevated structure deck
      const gx = Math.round(chg.x / TILE_SIZE);
      const gz = Math.round(chg.z / TILE_SIZE);
      const surf = getFactorySurfaceInfo(this.state, gx, gz);
      const terrainY = getTerrainHeight(chg.x, chg.z);
      const floorY = surf.topLevel >= 0 ? Math.max(terrainY, surf.centerY) : terrainY;

      if (chg.y <= floorY + 0.14) {
        chg.y = floorY + 0.14;
        chg.vx = 0;
        chg.vy = 0;
        chg.vz = 0;
        chg.landed = true;
      }
    }
  }

  /**
   * Authoritative damage router for combat units — intercepts frontal fire with the
   * UESC Heavy Shield Trooper's deployable hard-light shield (Blue -> Magenta -> Red -> Shatter),
   * while flanking attacks from directly behind bypass the front shield and hit armor HP directly!
   */
  private applyDamageToUnit(
    enemy: EnemyEntity,
    rawDmg: number,
    opts?: { sourceX?: number; sourceZ?: number; bypassShield?: boolean; isEmpOrStun?: boolean }
  ): { hpDmg: number; shieldDmg: number; shieldBroke: boolean } {
    const dmg = Math.max(0, Math.round(rawDmg));
    if (dmg <= 0) return { hpDmg: 0, shieldDmg: 0, shieldBroke: false };

    let remaining = dmg;
    let shieldDmg = 0;
    let shieldBroke = false;

    const shieldActive =
      !opts?.bypassShield &&
      enemy.kind === 'heavy_trooper' &&
      enemy.alertState === 'combat' &&
      (enemy.stunTimer ?? 0) <= 0 &&
      (enemy.shieldHp ?? 0) > 0;

    if (shieldActive) {
      // Check directional frontal hemisphere (~185°) when attacker coordinates are known
      let hitsFrontShield = true;
      if (opts?.sourceX !== undefined && opts?.sourceZ !== undefined) {
        const dx = opts.sourceX - enemy.x;
        const dz = opts.sourceZ - enemy.z;
        const len = Math.hypot(dx, dz);
        if (len > 0.25) {
          const fwdX = Math.sin(enemy.yaw);
          const fwdZ = Math.cos(enemy.yaw);
          const dot = (dx * fwdX + dz * fwdZ) / len;
          hitsFrontShield = dot >= -0.05;
        }
      }

      if (hitsFrontShield) {
        const curShield = enemy.shieldHp ?? 0;
        const effectiveShieldAttack = opts?.isEmpOrStun ? Math.round(remaining * 1.5) : remaining;
        if (curShield >= effectiveShieldAttack) {
          shieldDmg = effectiveShieldAttack;
          enemy.shieldHp = Math.max(0, curShield - effectiveShieldAttack);
          remaining = 0;
        } else {
          shieldDmg = curShield;
          const usedRaw = opts?.isEmpOrStun ? Math.ceil(curShield / 1.5) : curShield;
          remaining = Math.max(0, remaining - usedRaw);
          enemy.shieldHp = 0;
        }
        shieldBroke = curShield > 0 && (enemy.shieldHp ?? 0) <= 0;
        enemy.shieldHitFlash = 0.26;
        enemy.shieldRechargeDelay = shieldBroke ? 11.0 : 5.5;
      }
    }

    if (remaining > 0) {
      enemy.hp = Math.max(0, enemy.hp - remaining);
      enemy.hitFlash = Math.max(enemy.hitFlash, 0.18);
    }

    return { hpDmg: remaining, shieldDmg, shieldBroke };
  }

  public spawnCombatUnit(opts: {
    kind: EnemyEntity['kind'];
    teamId: TeamId;
    x: number;
    z: number;
    patrolRadius?: number;
    guardLabel?: string;
    orderX?: number;
    orderZ?: number;
    isRaider?: boolean;
  }): EnemyEntity {
    const id = `unit_${this.state.nextEntityId++}`;
    // Hostile UESC no longer fields Arachne Spider Bots — coerce any legacy UESC spider_bot spawn to Base Trooper!
    const kind: EnemyEntity['kind'] = opts.teamId === 'uesc' && opts.kind === 'spider_bot' ? 'trooper' : opts.kind;
    const maxHp = getDefaultUnitMaxHp(kind, opts.teamId);
    const maxShieldHp = getDefaultUnitMaxShieldHp(kind, opts.teamId);
    const unit: EnemyEntity = {
      id,
      kind,
      teamId: opts.teamId,
      x: opts.x,
      y: getTerrainHeight(opts.x, opts.z),
      z: opts.z,
      yaw: 0,
      homeX: opts.x,
      homeZ: opts.z,
      patrolRadius: opts.patrolRadius ?? (opts.teamId === 'player' ? 4.5 : 8.5),
      guardLabel:
        opts.guardLabel ??
        (opts.teamId === 'player' ? 'ForgeGrid Defense Squad' : opts.isRaider ? 'UESC Raid Squad' : 'UESC Patrol'),
      hp: maxHp,
      maxHp,
      ...(maxShieldHp > 0
        ? { shieldHp: maxShieldHp, maxShieldHp, shieldHitFlash: 0, shieldRechargeDelay: 0 }
        : {}),
      perception: opts.isRaider ? 1.0 : 0,
      alertState: opts.isRaider ? 'combat' : 'neutral',
      attackCooldown: 0.4,
      hitFlash: 0,
      attackAnim: 0,
      stunTimer: 0,
      patrolPhase: (this.state.nextEntityId * 1.37) % (Math.PI * 2),
      strafeDir: this.state.nextEntityId % 2 === 0 ? 1 : -1,
      orderX: opts.orderX,
      orderZ: opts.orderZ,
      isRaider: opts.isRaider,
      lastShotTick: -100,
    };
    this.state.enemies[id] = unit;
    return unit;
  }

  /**
   * Emits a bounded, spatially coalesced explosion event so mass simultaneous demolition
   * (artillery/ICBM/cluster strikes) never floods the renderer or audio engine with dozens
   * of overlapping identical fireballs on the same tick.
   */
  private pushExplosionEvent(x: number, y: number, z: number, radius: number, color?: string): void {
    if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
    const list = this.state.explosions;
    if (radius < 5.0) {
      let sameTickSmall = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const prev = list[i];
        const ageTicks = this.state.tick - prev.createdTick;
        if (ageTicks <= 2) {
          if (Math.hypot(prev.x - x, prev.z - z) < 5.0) {
            return;
          }
          if (ageTicks === 0 && prev.radius < 5.0) {
            sameTickSmall++;
            if (sameTickSmall >= 5) return;
          }
        }
      }
    }
    if (list.length >= 28) {
      list.splice(0, list.length - 27);
    }
    list.push({
      id: `exp_${this.state.nextEntityId++}`,
      x,
      y,
      z,
      radius,
      createdTick: this.state.tick,
      ...(color ? { color } : {}),
    });
  }

  /**
   * Drops a ground 50% Salvage Recovery Crate — or cleanly merges items into an adjacent
   * same-team crate created during the same destruction burst (within 5.5m & 15 ticks)
   * so wiping out a fortified wall/cluster produces tidy recovery crates instead of 30 overlapping boxes.
   */
  private dropSalvageCrate(
    x: number,
    y: number,
    z: number,
    sourceBuildingName: string,
    teamId: TeamId,
    refund: Partial<Record<ItemId, number>>
  ): void {
    if (!hasSalvageItems(refund)) return;
    if (!Array.isArray(this.state.salvageCrates)) this.state.salvageCrates = [];
    for (let i = this.state.salvageCrates.length - 1; i >= 0; i--) {
      const existing = this.state.salvageCrates[i];
      if ((existing.teamId ?? 'player') !== teamId) continue;
      if (this.state.tick - existing.createdTick > 15) continue;
      if (Math.hypot(existing.x - x, existing.z - z) <= 5.5) {
        for (const [itemKey, qty] of Object.entries(refund)) {
          if (!qty || qty <= 0) continue;
          const id = itemKey as ItemId;
          existing.items[id] = (existing.items[id] ?? 0) + qty;
        }
        if (!existing.sourceBuildingName.endsWith(' + Salvage')) {
          existing.sourceBuildingName = `${existing.sourceBuildingName} + Salvage`;
        }
        return;
      }
    }
    this.state.salvageCrates.push({
      id: `salv_${this.state.nextEntityId++}`,
      x,
      y,
      z,
      sourceBuildingName,
      teamId,
      items: refund,
      createdTick: this.state.tick,
    });
  }

  /**
   * Damages a placed factory building. At 0 HP it is fully destroyed (must be rebuilt),
   * emits an explosion event, disconnects power lines/ziplines, and drops a ground Salvage Box
   * containing a 50% refund of its construction resources.
   */
  public damageBuilding(
    key: string,
    amount: number,
    opts?: { deferPowerSolve?: boolean; suppressExplosionVfx?: boolean }
  ): boolean {
    const b = this.state.buildings[key];
    if (!b || amount <= 0) return false;
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    b.maxHp = maxHp;
    b.hp = Math.max(0, curHp - amount);
    if (b.hp > 0) return false;

    const def = BUILDINGS[b.type];
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const groundY = getTerrainHeight(center.cx, center.cz);

    // Emit crisp destruction explosion VFX (unless suppressed by a covering splash detonation)
    if (!opts?.suppressExplosionVfx) {
      this.pushExplosionEvent(center.cx, groundY + 1.2, center.cz, 3.6);
    }

    // Drop a ground Salvage Box refunding 50% of construction resources (merging simultaneous adjacent drops)
    const refund = computeSalvageRefund(def.costs, b.gx * 31 + b.gz * 17);
    this.dropSalvageCrate(center.cx, groundY, center.cz, def.name, b.teamId ?? 'player', refund);

    // Disconnect power cables cleanly
    this.state.powerLines = this.state.powerLines.filter((line) => line.fromKey !== key && line.toKey !== key);

    // Collapse any zipline anchored directly on this destroyed building
    const bTiles = getBuildingOccupiedTiles(b.type, b.gx, b.gz, b.dir);
    this.state.ziplines = this.state.ziplines.filter((zl) => {
      for (const t of bTiles) {
        const tx = t.gx * TILE_SIZE;
        const tz = t.gz * TILE_SIZE;
        const gY = getTerrainHeight(tx, tz);
        const startOn =
          Math.abs(zl.startX - tx) <= TILE_SIZE * 0.6 &&
          Math.abs(zl.startZ - tz) <= TILE_SIZE * 0.6 &&
          zl.startY > gY + 0.35;
        const endOn =
          Math.abs(zl.endX - tx) <= TILE_SIZE * 0.6 &&
          Math.abs(zl.endZ - tz) <= TILE_SIZE * 0.6 &&
          zl.endY > gY + 0.35;
        if (startOn || endOn) return false;
      }
      return true;
    });

    delete this.state.buildings[key];
    if (b.type === 'train_station' && Array.isArray(this.state.railSegments)) {
      const removedIds = new Set(this.state.railSegments.filter((r) => r.stationKey === key).map((r) => r.id));
      this.state.railSegments = this.state.railSegments.filter((r) => r.stationKey !== key);
      if (Array.isArray(this.state.trainCars) && removedIds.size > 0) {
        this.state.trainCars = this.state.trainCars.filter((c) => !removedIds.has(c.railSegId));
      }
      if (Array.isArray(this.state.trainConsists)) {
        for (const con of this.state.trainConsists) {
          con.timetable = con.timetable.filter((st) => st.stationKey !== key);
          if (con.dockedStationKey === key) {
            con.dockedStationKey = undefined;
            con.dockTimerSec = 0;
          }
          con.path = [];
        }
      }
      syncTrainConsists(this.state);
    }
    if (!opts?.deferPowerSolve) {
      this.solvePowerGrids(0);
    }
    return true;
  }

  /**
   * Damages a modular 2x2 architectural structure (Wall, Foundation, Blast Door, Armored Fence).
   * At 0 HP it is fully destroyed and drops a ground Salvage Box containing 50% of its construction costs.
   */
  public damageStructure(
    key: string,
    amount: number,
    opts?: { suppressExplosionVfx?: boolean }
  ): boolean {
    const s = this.state.structures[key];
    if (!s || amount <= 0) return false;
    const maxHp = s.maxHp ?? getBuildingMaxHp(s.type);
    const curHp = s.hp ?? maxHp;
    s.maxHp = maxHp;
    s.hp = Math.max(0, curHp - amount);
    if (s.hp > 0) return false;

    const def = BUILDINGS[s.type];
    const { cx, cz } = getStructureWorldCenter(s.gx, s.gz);
    const groundY = getTerrainHeight(cx, cz);

    if (!opts?.suppressExplosionVfx) {
      this.pushExplosionEvent(cx, Math.max(groundY, s.level * FLOOR_HEIGHT) + 1.4, cz, 3.4);
    }

    const refund = computeSalvageRefund(def.costs, s.gx * 29 + s.gz * 13 + s.level);
    this.dropSalvageCrate(cx, groundY, cz, def.name, s.teamId ?? 'player', refund);

    // Collapse any zipline anchored on this destroyed structure
    const stMinY = s.level * FLOOR_HEIGHT - 0.15;
    const stMaxY = (s.level + 2) * FLOOR_HEIGHT + 0.6;
    const stReach = STRUCTURE_HALF + 0.35;
    this.state.ziplines = this.state.ziplines.filter((zl) => {
      const startOn =
        Math.abs(zl.startX - cx) <= stReach &&
        Math.abs(zl.startZ - cz) <= stReach &&
        zl.startY >= stMinY &&
        zl.startY <= stMaxY;
      const endOn =
        Math.abs(zl.endX - cx) <= stReach &&
        Math.abs(zl.endZ - cz) <= stReach &&
        zl.endY >= stMinY &&
        zl.endY <= stMaxY;
      return !startOn && !endOn;
    });

    delete this.state.structures[key];
    return true;
  }

  /**
   * Advances server-authoritative spreading ground fog state for proximity-triggered Toxic Spore-Chimneys (`BIO-09`).
   * Sparse map stays empty when no spire is active or dissipating.
   */
  private tickToxicSpireFog(dt: number, players: PlayerState[]): void {
    if (!this.state.toxicSpireFog) this.state.toxicSpireFog = {};
    const fogMap = this.state.toxicSpireFog;
    const hasActiveEntries = Object.keys(fogMap).length > 0;
    const anyNearSpireZone = players.some(
      (p) => p.hp > 0 && isPointNearAnyToxicSpireZone(p.x, p.z)
    );
    if (!anyNearSpireZone && !hasActiveEntries) return;

    for (const sp of TOXIC_SPIRES) {
      const isTriggered = players.some(
        (p) => p.hp > 0 && Math.hypot(p.x - sp.x, p.z - sp.z) <= sp.triggerRadius
      );
      const barrierWarm =
        Boolean(sp.alwaysVenting) &&
        players.some((p) => p.hp > 0 && Math.hypot(p.x - sp.x, p.z - sp.z) <= 135);
      const cur = fogMap[sp.id];
      if (!isTriggered && !barrierWarm && !cur) continue;

      let eruptAmount = cur ? cur.eruptAmount : 0;
      let fogSpread01 = cur ? cur.fogSpread01 : 0;

      if (isTriggered) {
        if (sp.alwaysVenting) {
          // Entrance-barrier spires are already venting a dense crimson curtain on approach -> immediate lethal wall!
          eruptAmount = Math.max(0.84, eruptAmount);
          fogSpread01 = Math.max(0.86, fogSpread01);
        }
        // Crown head opens & spore sacs expand over ~1.47s
        eruptAmount = Math.min(1, eruptAmount + dt * 0.68);
        // Dense heavy gas settles onto the floor and spreads slowly outward (~9s to full radius)
        if (eruptAmount > 0.22) {
          const feed = Math.min(1, (eruptAmount - 0.15) / 0.65);
          fogSpread01 = Math.min(1, fogSpread01 + dt * 0.115 * feed);
        }
      } else if (barrierWarm) {
        // Hold entrance-barrier spires visibly open & shrouded in billowing crimson gas whenever a Runner is nearby!
        const baseErupt = 0.82;
        const baseSpread = 0.85;
        eruptAmount =
          eruptAmount < baseErupt
            ? Math.min(baseErupt, eruptAmount + dt * 1.4)
            : Math.max(baseErupt, eruptAmount - dt * 0.45);
        fogSpread01 =
          fogSpread01 < baseSpread
            ? Math.min(baseSpread, fogSpread01 + dt * 1.2)
            : Math.max(baseSpread, fogSpread01 - dt * 0.145);
      } else {
        // Threat cleared: crown reseals smoothly (~2.2s) and lingering ground fog slowly dissipates (~6.9s)
        eruptAmount = Math.max(0, eruptAmount - dt * 0.45);
        fogSpread01 = Math.max(0, fogSpread01 - dt * 0.145);
      }

      if (eruptAmount <= 0.002 && fogSpread01 <= 0.002) {
        delete fogMap[sp.id];
      } else {
        fogMap[sp.id] = { eruptAmount, fogSpread01 };
      }
    }
  }

  private tickEnemies(dt: number): void {
    const players = Object.values(this.state.players);

    // Advance spreading Toxic Spire ground fog before evaluating player exposure
    this.tickToxicSpireFog(dt, players);

    // Environmental toxic gas (slowly spreading ground fog + ramping damage) & ionizing radiation hazards
    for (const p of players) {
      const gas = getToxicGasExposureAt(p.x, p.z, this.state.toxicSpireFog, p.y);
      const gasProtected = p.equipment?.head === 'eq_gasmask' || p.equipment?.body === 'eq_hazmat';
      if (gas.inGas && !gasProtected) {
        const prevExp = p.toxicExposureSec ?? 0;
        const midExp = prevExp + dt * 0.5;
        const dps = computeRampingToxicGasDps(midExp, gas.damagePerSec, gas.intensity);
        p.toxicExposureSec = Math.min(12, prevExp + dt);
        p.toxicDamagePerSec = dps;
        this.damagePlayer(p, dps * dt);
      } else {
        const prevExp = p.toxicExposureSec ?? 0;
        p.toxicExposureSec = prevExp > 0 ? Math.max(0, prevExp - dt * 1.8) : 0;
        p.toxicDamagePerSec = 0;
      }

      const rad = computePlayerRadiationExposure(this.state, p);
      if (rad.inRadiation && rad.effectiveDamagePerSec > 0) {
        this.damagePlayer(p, rad.effectiveDamagePerSec * dt);
      }
    }

    // Capped out-of-combat natural Runner Shell regeneration (starts 6s after last damage;
    // recovers at most +20 HP above the post-damage floor so Bio-Patch Kits are required for full health!)
    for (const p of players) {
      const cap = Math.min(p.maxHp, p.regenCapHp ?? p.maxHp);
      if (p.hp < cap && this.state.tick - p.lastDamagedTick >= 120) {
        p.hp = Math.min(cap, p.hp + 8 * dt);
      }
    }

    const allUnits = Object.values(this.state.enemies);
    const hasFriendlyUnits = allUnits.some((u) => getUnitTeam(u) === 'player');
    const buildingEntries = Object.entries(this.state.buildings);
    const structureEntries = Object.entries(this.state.structures);
    let enemyDestroyedBuilding = false;

    for (const e of allUnits) {
      // Skip if destroyed earlier in this tick by another combat unit
      if (!this.state.enemies[e.id]) continue;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if ((e.shieldHitFlash ?? 0) > 0) e.shieldHitFlash = Math.max(0, (e.shieldHitFlash ?? 0) - dt);
      if ((e.shieldRechargeDelay ?? 0) > 0) e.shieldRechargeDelay = Math.max(0, (e.shieldRechargeDelay ?? 0) - dt);
      if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if ((e.stunTimer ?? 0) > 0) {
        e.stunTimer = Math.max(0, (e.stunTimer ?? 0) - dt);
        // Electrically stunned units are briefly paralyzed: cannot move, turn, chase, or attack
        continue;
      }
      if (
        (e.maxShieldHp ?? 0) > 0 &&
        (e.shieldHp ?? 0) < (e.maxShieldHp ?? 0) &&
        (e.shieldRechargeDelay ?? 0) <= 0
      ) {
        e.shieldHp = Math.min(e.maxShieldHp!, (e.shieldHp ?? 0) + 22 * dt);
      }

      const myTeam = getUnitTeam(e);
      const spec = COMBAT_UNIT_SPECS[e.kind] ?? COMBAT_UNIT_SPECS.trooper;
      const isTrooper = spec.ranged;
      const hasOrder = e.orderX !== undefined && e.orderZ !== undefined;
      const orderMode = e.orderMode;
      const isFollowMode = myTeam === 'player' && orderMode === 'follow';
      const isPatrolMode = myTeam === 'player' && orderMode === 'patrol';
      const isHoldMode = myTeam === 'player' && orderMode === 'hold';
      const isAttackMode = myTeam === 'player' && orderMode === 'attack';
      const isRaider = Boolean(e.isRaider);

      // Resolve escort target player when unit is in FOLLOW PLAYER mode
      let escortPlayer: PlayerState | null = null;
      let escortSlotX = e.x;
      let escortSlotZ = e.z;
      let escortDist = 0;
      if (isFollowMode) {
        escortPlayer =
          (e.followPlayerId ? this.state.players[e.followPlayerId] : null) ??
          players.find((pl) => (pl.teamId ?? 'player') === myTeam) ??
          null;
        if (escortPlayer) {
          e.homeX = escortPlayer.x;
          e.homeZ = escortPlayer.z;
          let idHash = 0;
          for (let ci = 0; ci < e.id.length; ci++) {
            idHash = (idHash * 31 + e.id.charCodeAt(ci)) | 0;
          }
          const slotIdx = Math.abs(idHash) % 12;
          const ring = Math.floor(slotIdx / 6);
          const spoke = slotIdx % 6;
          // Fan behind & flanking the player so escorts never crowd the player's crosshair
          const spreadAngle = escortPlayer.yaw + Math.PI + ((spoke - 2.5) / 3.0) * 1.15;
          const slotRadius = 4.6 + ring * 2.2;
          escortSlotX = Math.max(
            -WORLD_PLAYABLE_RADIUS + 16,
            Math.min(WORLD_PLAYABLE_RADIUS - 16, escortPlayer.x + Math.sin(spreadAngle) * slotRadius)
          );
          escortSlotZ = Math.max(
            -WORLD_PLAYABLE_RADIUS + 16,
            Math.min(WORLD_PLAYABLE_RADIUS - 16, escortPlayer.z + Math.cos(spreadAngle) * slotRadius)
          );
          escortDist = Math.hypot(escortPlayer.x - e.x, escortPlayer.z - e.z);
        }
      }

      const homeDist = Math.hypot(e.x - e.homeX, e.z - e.homeZ);
      const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);

      const moveStep = (mx: number, mz: number, maxSpeed: number) => {
        const len = Math.hypot(mx, mz);
        if (len < 0.001) return;
        const step = Math.min(len, maxSpeed * dt);
        const dirX = mx / len;
        const dirZ = mz / len;
        const rad = e.kind === 'heavy_trooper' ? 0.56 : isTrooper ? 0.46 : 0.42;
        const ht = e.kind === 'heavy_trooper' ? 2.25 : isTrooper ? 1.85 : 0.95;

        const tryDir = (
          dx: number,
          dz: number
        ): { x: number; y: number; z: number; moved: number; forward: number } | null => {
          const nx = e.x + dx * step;
          const nz = e.z + dz * step;
          if (Math.hypot(nx, nz) >= WORLD_PLAYABLE_RADIUS - 12 || getTerrainSlope(nx, nz) >= 1.15) return null;
          const res = resolveEnemyMovement(this.state, e.x, e.z, nx, nz, e.y, rad, ht);
          const rx = res.x - e.x;
          const rz = res.z - e.z;
          return { x: res.x, y: res.y, z: res.z, moved: Math.hypot(rx, rz), forward: rx * dx + rz * dz };
        };

        let best = tryDir(dirX, dirZ);
        if (!best || best.forward < step * 0.35) {
          // Steer around factory buildings, corners, walls & boulders when blocked head-on
          const detours: Array<[number, number, boolean]> = [
            [0.342, 0.9397 * e.strafeDir, false],   // +70 deg preferred side
            [0.342, -0.9397 * e.strafeDir, true],   // -70 deg flip side
            [-0.342, 0.9397 * e.strafeDir, false],  // +110 deg corner escape
            [-0.342, -0.9397 * e.strafeDir, true],  // -110 deg flip corner escape
          ];
          for (const [cA, sA, flip] of detours) {
            const alt = tryDir(dirX * cA - dirZ * sA, dirX * sA + dirZ * cA);
            if (alt && alt.forward >= step * 0.4) {
              best = alt;
              if (flip) e.strafeDir = e.strafeDir === 1 ? -1 : 1;
              break;
            }
          }
        }
        if (best) {
          e.x = best.x;
          e.z = best.z;
          e.y = best.y;
        }
      };

      // Dev Sandbox: when Enemy Aggression is OFF, units hold fire and calmly obey explicit move, follow, or patrol orders
      if (!aggressionOn) {
        e.perception = 0;
        e.alertState = 'neutral';
        if (isFollowMode && escortPlayer) {
          const fdx = escortSlotX - e.x;
          const fdz = escortSlotZ - e.z;
          const fdist = Math.hypot(fdx, fdz);
          if (fdist > 2.2) {
            e.yaw = Math.atan2(fdx, fdz);
            moveStep(fdx, fdz, spec.moveSpeed * (fdist > 12 ? 1.25 : 1.0));
          }
        } else if (hasOrder && e.orderX !== undefined && e.orderZ !== undefined) {
          const odx = e.orderX - e.x;
          const odz = e.orderZ - e.z;
          const odist = Math.hypot(odx, odz);
          if (odist <= 2.4) {
            if (!isPatrolMode) {
              e.homeX = e.x;
              e.homeZ = e.z;
            }
            e.orderX = undefined;
            e.orderZ = undefined;
          } else {
            e.yaw = Math.atan2(odx, odz);
            moveStep(odx, odz, spec.moveSpeed);
          }
        } else if (isPatrolMode) {
          const patrolSpeed = Math.min(spec.moveSpeed * 0.78, 4.4);
          e.patrolPhase += (patrolSpeed / Math.max(5, e.patrolRadius)) * dt;
          const goalX = e.homeX + Math.cos(e.patrolPhase) * e.patrolRadius;
          const goalZ = e.homeZ + Math.sin(e.patrolPhase) * e.patrolRadius;
          const pdx = goalX - e.x;
          const pdz = goalZ - e.z;
          if (Math.hypot(pdx, pdz) > 0.35) {
            e.yaw = Math.atan2(pdx, pdz);
            moveStep(pdx, pdz, patrolSpeed);
          }
        }
        continue;
      }

      // If escorting player and fallen far behind (>30m), sprint immediately back to player!
      if (isFollowMode && escortPlayer && escortDist > 30) {
        const fdx = escortSlotX - e.x;
        const fdz = escortSlotZ - e.z;
        e.yaw = Math.atan2(fdx, fdz);
        moveStep(fdx, fdz, spec.moveSpeed * 1.28);
        continue;
      }

      // Tight territorial tether for passive patrol guards; ordered squads & raiders roam freely!
      const detectRange = spec.detectRangeM;
      const maxChaseRadius = isHoldMode
        ? isTrooper
          ? 3.0
          : 6.5
        : isPatrolMode
          ? e.patrolRadius + 16
          : isFollowMode
            ? 24
            : e.patrolRadius + (isTrooper ? 12 : 10);
      const zoneAggroRadius = maxChaseRadius + (isTrooper ? 8 : 5);

      // Find nearest hostile player (for UESC units; or opposing PvP players)
      let targetPlayer: PlayerState | null = null;
      let bestPlayerDist = Infinity;
      for (const p of players) {
        if (!areTeamsHostile(myTeam, p.teamId ?? 'player')) continue;
        const d = Math.hypot(p.x - e.x, p.z - e.z);
        if (d < bestPlayerDist) {
          bestPlayerDist = d;
          targetPlayer = p;
        }
      }

      // Fast sleep check for distant idle UESC patrol guards when no player or friendly unit is nearby
      if (
        myTeam === 'uesc' &&
        !isRaider &&
        !hasOrder &&
        !e.returningHome &&
        homeDist <= e.patrolRadius + 2 &&
        bestPlayerDist > 95 &&
        !hasFriendlyUnits
      ) {
        continue;
      }

      // Find nearest hostile combat unit (symmetric friendly <-> hostile robot skirmishes!)
      let targetUnit: EnemyEntity | null = null;
      let bestUnitDist = Infinity;
      for (const other of allUnits) {
        if (other.id === e.id || !this.state.enemies[other.id]) continue;
        if (!areTeamsHostile(myTeam, getUnitTeam(other))) continue;
        const d = Math.hypot(other.x - e.x, other.z - e.z);
        if (d < bestUnitDist) {
          bestUnitDist = d;
          targetUnit = other;
        }
      }

      // Sleep distant idle patrol units if neither hostile players nor hostile units are within 95m
      if (
        !isRaider &&
        !hasOrder &&
        !isFollowMode &&
        !isPatrolMode &&
        !e.returningHome &&
        homeDist <= e.patrolRadius + 2 &&
        bestPlayerDist > 95 &&
        bestUnitDist > 95
      ) {
        continue;
      }

      // Find nearest hostile building or architectural structure when raiding, ordered, or friendly
      let targetBld: {
        kind: 'building' | 'structure';
        key: string;
        x: number;
        y: number;
        z: number;
        radius: number;
        dist: number;
      } | null = null;

      const scanHostileBuildings = isRaider || hasOrder || myTeam === 'player';
      if (scanHostileBuildings) {
        const maxBldScanDist = isRaider ? Infinity : isAttackMode ? 40 : isHoldMode ? spec.attackRangeM : 26;
        for (const [bKey, b] of buildingEntries) {
          if (!this.state.buildings[bKey]) continue;
          if (!areTeamsHostile(myTeam, b.teamId ?? 'player')) continue;
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const d = Math.hypot(c.cx - e.x, c.cz - e.z);
          if (d <= maxBldScanDist && (!targetBld || d < targetBld.dist)) {
            targetBld = {
              kind: 'building',
              key: bKey,
              x: c.cx,
              y: getTerrainHeight(c.cx, c.cz) + 1.15,
              z: c.cz,
              radius: 1.6,
              dist: d,
            };
          }
        }
        for (const [sKey, s] of structureEntries) {
          if (!this.state.structures[sKey]) continue;
          if (!areTeamsHostile(myTeam, s.teamId ?? 'player')) continue;
          const hit = getStructureHitPoint(s);
          const d = Math.hypot(hit.x - e.x, hit.z - e.z);
          if (d <= maxBldScanDist && (!targetBld || d < targetBld.dist)) {
            targetBld = {
              kind: 'structure',
              key: sKey,
              x: hit.x,
              y: hit.y,
              z: hit.z,
              radius: hit.radius,
              dist: d,
            };
          }
        }
      }

      const enemyEyeY = e.y + (e.kind === 'heavy_trooper' ? 1.88 : isTrooper ? 1.55 : 0.62);

      // Select primary mobile hostile target (hostile combat unit vs hostile player)
      // Raiders prioritize buildings first, engaging players only if attacked or blocking closely, while always fighting hostile combat bots!
      let mobileTargetKind: 'unit' | 'player' | null = null;
      let mobileTargetX = 0;
      let mobileTargetY = 0;
      let mobileTargetZ = 0;
      let mobileDist = Infinity;

      const playerProvokedRaider = !isRaider || e.hitFlash > 0 || bestPlayerDist <= 10;
      if (targetUnit && bestUnitDist <= detectRange) {
        mobileTargetKind = 'unit';
        mobileTargetX = targetUnit.x;
        mobileTargetY = targetUnit.y + getUnitAimHeight(targetUnit.kind);
        mobileTargetZ = targetUnit.z;
        mobileDist = bestUnitDist;
      }
      if (
        targetPlayer &&
        playerProvokedRaider &&
        bestPlayerDist <= detectRange &&
        bestPlayerDist < mobileDist
      ) {
        mobileTargetKind = 'player';
        mobileTargetX = targetPlayer.x;
        mobileTargetY = targetPlayer.y - 0.15;
        mobileTargetZ = targetPlayer.z;
        mobileDist = bestPlayerDist;
      }

      // Passive patrol leash enforcement (disabled for raiders & ordered squads!)
      if (!isRaider && !hasOrder) {
        const mobileDistFromHome =
          mobileTargetKind !== null ? Math.hypot(mobileTargetX - e.homeX, mobileTargetZ - e.homeZ) : Infinity;

        if (
          !e.returningHome &&
          (homeDist >= maxChaseRadius || (e.alertState !== 'neutral' && mobileDistFromHome > zoneAggroRadius))
        ) {
          e.returningHome = true;
          e.perception = 0;
          e.alertState = 'neutral';
        }

        if (e.returningHome) {
          const hdx = e.homeX - e.x;
          const hdz = e.homeZ - e.z;
          if (homeDist <= e.patrolRadius + 0.8) {
            e.returningHome = false;
          } else {
            e.perception = 0;
            e.alertState = 'neutral';
            e.yaw = Math.atan2(hdx, hdz);
            moveStep(hdx, hdz, Math.max(2.2, spec.moveSpeed * 0.92));
            continue;
          }
        }
      }

      // Visual line-of-sight check toward active mobile hostile target
      const withinAggroBubble =
        mobileTargetKind !== null &&
        mobileDist <= detectRange &&
        (isRaider ||
          hasOrder ||
          myTeam === 'player' ||
          Math.hypot(mobileTargetX - e.homeX, mobileTargetZ - e.homeZ) <= zoneAggroRadius);

      const canSeeMobile =
        withinAggroBubble &&
        (raycastCombatObstacles(
          this.state,
          e.x,
          enemyEyeY,
          e.z,
          mobileTargetX,
          mobileTargetY,
          mobileTargetZ,
          { ignoreGlass: true }
        ) === null ||
          raycastCombatObstacles(
            this.state,
            e.x,
            enemyEyeY,
            e.z,
            mobileTargetX,
            mobileTargetY - 0.3,
            mobileTargetZ,
            { ignoreGlass: true }
          ) === null);

      // Perception updates (instant combat lock for raiders & friendly units spotting hostiles)
      if (canSeeMobile) {
        const closeness = 1 - mobileDist / detectRange;
        const gainRate = (myTeam === 'player' || isRaider ? 2.4 : isTrooper ? 0.55 : 0.72) + closeness * 1.45;
        e.perception = Math.min(1, e.perception + gainRate * dt);
      } else if (isRaider && targetBld) {
        e.perception = 1;
      } else {
        e.perception = Math.max(0, e.perception - (withinAggroBubble ? 0.45 : 0.55) * dt);
      }

      if (e.perception >= 1) {
        e.alertState = 'combat';
      } else if (e.perception >= 0.5) {
        e.alertState = 'suspicious';
      } else {
        e.alertState = 'neutral';
      }

      const moveWithinZone = (mx: number, mz: number, maxSpeed: number) => {
        const len = Math.hypot(mx, mz);
        if (len < 0.001) return;
        const step = Math.min(len, maxSpeed * dt);
        const nx = e.x + (mx / len) * step;
        const nz = e.z + (mz / len) * step;
        if (!isRaider && !hasOrder && Math.hypot(nx - e.homeX, nz - e.homeZ) > maxChaseRadius) {
          e.returningHome = true;
          e.perception = 0;
          e.alertState = 'neutral';
          return;
        }
        moveStep(mx, mz, maxSpeed);
      };

      // --- COMBAT ENGAGEMENT vs. HOSTILE UNIT OR PLAYER ---
      if (e.alertState === 'combat' && mobileTargetKind !== null && canSeeMobile) {
        const dxToTarget = mobileTargetX - e.x;
        const dzToTarget = mobileTargetZ - e.z;
        e.yaw = Math.atan2(dxToTarget, dzToTarget);

        if (isTrooper) {
          if (this.state.tick % 90 === 0 && (e.id.charCodeAt(e.id.length - 1) + this.state.tick) % 2 === 0) {
            e.strafeDir = e.strafeDir === 1 ? -1 : 1;
          }
          const len = Math.max(0.01, mobileDist);
          const fx = dxToTarget / len;
          const fz = dzToTarget / len;
          const rx = -fz * e.strafeDir;
          const rz = fx * e.strafeDir;

          if (mobileDist > 19) {
            moveWithinZone(fx + rx * 0.35, fz + rz * 0.35, 4.0);
          } else if (mobileDist < 9.5) {
            moveWithinZone(-fx * 0.7 + rx * 0.65, -fz * 0.7 + rz * 0.65, 3.0);
          } else {
            moveWithinZone(rx, rz, 2.35);
          }

          if (mobileDist <= spec.attackRangeM && e.attackCooldown <= 0) {
            const torsoBlocked = raycastCombatObstacles(
              this.state,
              e.x,
              enemyEyeY,
              e.z,
              mobileTargetX,
              mobileTargetY - 0.1,
              mobileTargetZ,
              { ignoreGlass: false }
            );
            const headBlocked =
              torsoBlocked !== null
                ? raycastCombatObstacles(
                    this.state,
                    e.x,
                    enemyEyeY,
                    e.z,
                    mobileTargetX,
                    mobileTargetY + 0.12,
                    mobileTargetZ,
                    { ignoreGlass: false }
                  )
                : null;

            if (torsoBlocked === null || headBlocked === null) {
              e.attackCooldown = spec.attackCooldownSec;
              e.attackAnim = 0.28;
              e.lastShotTick = this.state.tick;
              const spread = mobileDist > 16 ? 0.45 : 0.18;
              const hash = Math.sin(this.state.tick * 12.9898 + e.x) * 43758.5453;
              const frac = hash - Math.floor(hash);
              const aimY = torsoBlocked === null ? mobileTargetY - 0.08 : mobileTargetY + 0.1;
              const shotX = mobileTargetX + (frac - 0.5) * spread;
              const shotY = aimY;
              const shotZ = mobileTargetZ + (0.5 - frac) * spread;

              const shotBlocked = raycastCombatObstacles(
                this.state,
                e.x,
                enemyEyeY,
                e.z,
                shotX,
                shotY,
                shotZ,
                { ignoreGlass: false }
              );

              if (shotBlocked) {
                e.lastShotTargetX = shotBlocked.x;
                e.lastShotTargetY = shotBlocked.y;
                e.lastShotTargetZ = shotBlocked.z;
              } else {
                const rawDmg =
                  mobileTargetKind === 'player'
                    ? Math.max(10, Math.round(spec.unitDamage * 0.75))
                    : spec.unitDamage;
                const shieldHit = this.interceptRangedAttackWithShield(
                  myTeam,
                  e.x,
                  enemyEyeY,
                  e.z,
                  shotX,
                  shotY,
                  shotZ,
                  rawDmg
                );
                if (shieldHit) {
                  e.lastShotTargetX = shieldHit.hitX;
                  e.lastShotTargetY = shieldHit.hitY;
                  e.lastShotTargetZ = shieldHit.hitZ;
                } else {
                  e.lastShotTargetX = shotX;
                  e.lastShotTargetY = shotY;
                  e.lastShotTargetZ = shotZ;
                  if (mobileTargetKind === 'player' && targetPlayer) {
                    if (mobileDist <= 18 || frac > 0.28) {
                      this.damagePlayer(targetPlayer, rawDmg);
                    }
                  } else if (mobileTargetKind === 'unit' && targetUnit && this.state.enemies[targetUnit.id]) {
                    if (mobileDist <= spec.attackRangeM || frac > 0.18) {
                      this.applyDamageToUnit(targetUnit, spec.unitDamage, { sourceX: e.x, sourceZ: e.z });
                      targetUnit.perception = 1.0;
                      targetUnit.alertState = 'combat';
                      if (targetUnit.hp <= 0) {
                        delete this.state.enemies[targetUnit.id];
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          // Spider Bot / Recon Skitter Drone: rapid close-quarters rush + melee lunge
          if (mobileDist > 2.1) {
            moveWithinZone(dxToTarget, dzToTarget, 6.2);
          }
          const targetFeetY =
            mobileTargetKind === 'player' && targetPlayer
              ? targetPlayer.y - PLAYER_EYE_HEIGHT
              : targetUnit
                ? targetUnit.y
                : e.y;
          if (
            mobileDist <= 2.75 &&
            Math.abs(targetFeetY - e.y) <= 2.1 &&
            e.attackCooldown <= 0 &&
            raycastCombatObstacles(
              this.state,
              e.x,
              enemyEyeY,
              e.z,
              mobileTargetX,
              mobileTargetY - 0.2,
              mobileTargetZ,
              { ignoreGlass: false }
            ) === null
          ) {
            e.attackCooldown = 1.0;
            e.attackAnim = 0.32;
            if (mobileTargetKind === 'player' && targetPlayer) {
              this.damagePlayer(targetPlayer, 8);
            } else if (mobileTargetKind === 'unit' && targetUnit && this.state.enemies[targetUnit.id]) {
              this.applyDamageToUnit(targetUnit, 12, { sourceX: e.x, sourceZ: e.z });
              targetUnit.perception = 1.0;
              targetUnit.alertState = 'combat';
              if (targetUnit.hp <= 0) {
                delete this.state.enemies[targetUnit.id];
              }
            }
          }
        }
        continue;
      }

      // --- ASSAULT HOSTILE BUILDINGS / STRUCTURES (Raiders, Siege Walkers & Assault Orders) ---
      if (targetBld && (isRaider || spec.prioritizeBuildings || targetBld.dist <= (isTrooper ? spec.attackRangeM : 12))) {
        const bdx = targetBld.x - e.x;
        const bdz = targetBld.z - e.z;
        e.yaw = Math.atan2(bdx, bdz);
        e.alertState = 'combat';
        const fireRange = isTrooper ? Math.max(17.5, spec.attackRangeM - 4) + targetBld.radius : targetBld.radius + 1.65;
        if (targetBld.dist > fireRange) {
          moveStep(bdx, bdz, spec.moveSpeed);
        } else if (e.attackCooldown <= 0) {
          e.attackCooldown = spec.attackCooldownSec;
          e.attackAnim = 0.3;
          const bldDmg = spec.buildingDamage;
          let blockedByShield = false;
          if (isTrooper) {
            e.lastShotTick = this.state.tick;
            const shieldHit = this.interceptRangedAttackWithShield(
              myTeam,
              e.x,
              enemyEyeY,
              e.z,
              targetBld.x,
              targetBld.y,
              targetBld.z,
              bldDmg
            );
            if (shieldHit) {
              e.lastShotTargetX = shieldHit.hitX;
              e.lastShotTargetY = shieldHit.hitY;
              e.lastShotTargetZ = shieldHit.hitZ;
              blockedByShield = true;
            } else {
              e.lastShotTargetX = targetBld.x;
              e.lastShotTargetY = targetBld.y;
              e.lastShotTargetZ = targetBld.z;
            }
          }
          if (!blockedByShield) {
            if (targetBld.kind === 'building') {
              if (this.damageBuilding(targetBld.key, bldDmg, { deferPowerSolve: true })) {
                enemyDestroyedBuilding = true;
              }
            } else {
              this.damageStructure(targetBld.key, bldDmg);
            }
          }
        }
        continue;
      }

      // --- MARCH TO TACTICAL MAP ORDER WAYPOINT ---
      if (hasOrder && e.orderX !== undefined && e.orderZ !== undefined) {
        const odx = e.orderX - e.x;
        const odz = e.orderZ - e.z;
        const odist = Math.hypot(odx, odz);
        if (odist <= 2.4) {
          if (!isPatrolMode) {
            e.homeX = e.x;
            e.homeZ = e.z;
          }
          e.orderX = undefined;
          e.orderZ = undefined;
        } else {
          e.yaw = Math.atan2(odx, odz);
          moveStep(odx, odz, spec.moveSpeed);
        }
        continue;
      }

      // --- FOLLOW PLAYER ESCORT FORMATION ---
      if (isFollowMode && escortPlayer) {
        const fdx = escortSlotX - e.x;
        const fdz = escortSlotZ - e.z;
        const fdist = Math.hypot(fdx, fdz);
        if (fdist > 2.2) {
          e.yaw = Math.atan2(fdx, fdz);
          moveStep(fdx, fdz, spec.moveSpeed * (fdist > 12 ? 1.22 : 1.0));
        } else {
          // Hold crisp guard orientation facing player's look heading
          e.yaw = escortPlayer.yaw;
        }
        continue;
      }

      // --- HOLD POSITION ANCHOR ---
      if (isHoldMode) {
        const hdx = e.homeX - e.x;
        const hdz = e.homeZ - e.z;
        if (Math.hypot(hdx, hdz) > 1.4) {
          e.yaw = Math.atan2(hdx, hdz);
          moveStep(hdx, hdz, spec.moveSpeed * 0.85);
        }
        continue;
      }

      // --- SUSPICIOUS / PATROL IDLE STATES ---
      if (e.alertState === 'suspicious' && mobileTargetKind !== null) {
        const dxToTarget = mobileTargetX - e.x;
        const dzToTarget = mobileTargetZ - e.z;
        e.yaw = Math.atan2(dxToTarget, dzToTarget);
        if (mobileDist > (isTrooper ? 14 : 8)) {
          moveWithinZone(dxToTarget, dzToTarget, isTrooper ? 1.6 : 2.6);
        }
      } else if (isPatrolMode) {
        const patrolSpeed = Math.min(spec.moveSpeed * 0.78, 4.4);
        e.patrolPhase += (patrolSpeed / Math.max(5, e.patrolRadius)) * dt;
        const goalX = e.homeX + Math.cos(e.patrolPhase) * e.patrolRadius;
        const goalZ = e.homeZ + Math.sin(e.patrolPhase) * e.patrolRadius;
        const pdx = goalX - e.x;
        const pdz = goalZ - e.z;
        if (Math.hypot(pdx, pdz) > 0.35) {
          e.yaw = Math.atan2(pdx, pdz);
          moveStep(pdx, pdz, patrolSpeed);
        }
      } else {
        e.patrolPhase += (isTrooper ? 0.34 : 0.75) * dt;
        const goalX = e.homeX + Math.cos(e.patrolPhase) * e.patrolRadius;
        const goalZ = e.homeZ + Math.sin(e.patrolPhase) * e.patrolRadius;
        const pdx = goalX - e.x;
        const pdz = goalZ - e.z;
        if (Math.hypot(pdx, pdz) > 0.35) {
          e.yaw = Math.atan2(pdx, pdz);
          moveStep(pdx, pdz, isTrooper ? 1.85 : 2.9);
        }
      }
    }
    if (enemyDestroyedBuilding) {
      this.solvePowerGrids(0);
    }
  }

  /**
   * Advances wild Red Bamboo Forest / Crimson Red Forest Stalk-Striders ("BIO-07"):
   *  - Dormant vertical Red Bamboo camouflage until a Runner enters detection range (30m).
   *  - Wakes via staggered 2-tripod transformation + flower opening (2.45s).
   *  - "Don't Look Away" stalking behavior: freezes tense in M-stance while observed by the Runner,
   *    and creeps slowly forward (`2.65 m/s`) only when the Runner turns away!
   *  - Close-range predatory lunge attack (`5.4m` trigger, `20 HP` strike at lunge impact frame `0.44`)
   *    fires regardless of gaze if the Runner gets too close.
   */
  private tickStalkStriders(dt: number): void {
    const striders = this.state.stalkStriders;
    if (!striders) return;

    const DETECT_RADIUS = 30.0;
    const CLOSE_STRIKE_RADIUS = 5.4;
    const STRIKE_HIT_RADIUS = 6.8;
    const LEASH_RADIUS = 52.0;
    const STALK_MOVE_SPEED = 2.65;
    const STRIKE_DAMAGE = 20;
    const ATTACK_COOLDOWN_SEC = 2.1;
    const TRANSFORM_DURATION_SEC = 2.45;
    const RETRACT_DURATION_SEC = 2.25;
    const ATTACK_DURATION_SEC = 1.15;
    const STRIDE_METERS_PER_CYCLE = 2.6;

    const players = Object.values(this.state.players);
    const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);

    const turnToward = (curYaw: number, targetYaw: number, maxDelta: number): number => {
      let diff = targetYaw - curYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= maxDelta) return targetYaw;
      return curYaw + Math.sign(diff) * maxDelta;
    };

    // Accurate widescreen camera-FOV frustum check (matches controller.ts YXZ 75° vertical / ~106° horizontal FOV)
    const isPlayerLookingAt = (p: PlayerState, s: StalkStriderEntity): boolean => {
      const sinY = Math.sin(p.yaw);
      const cosY = Math.cos(p.yaw);
      const sinP = Math.sin(p.pitch);
      const cosP = Math.cos(p.pitch);

      const fwdX = -sinY * cosP;
      const fwdY = sinP;
      const fwdZ = -cosY * cosP;

      const rightX = cosY;
      const rightZ = -sinY;

      const upX = sinY * sinP;
      const upY = cosP;
      const upZ = cosY * sinP;

      const sampleYs = [s.y + 1.8, s.y + 4.4, s.y + (s.mode === 'dormant' ? 8.8 : 6.4)];
      for (const sampleY of sampleYs) {
        const vx = s.x - p.x;
        const vy = sampleY - p.y;
        const vz = s.z - p.z;
        const depth = vx * fwdX + vy * fwdY + vz * fwdZ;
        if (depth <= 0.25) continue;

        const lateral = Math.max(0, Math.abs(vx * rightX + vz * rightZ) - 0.8);
        const vertical = Math.abs(vx * upX + vy * upY + vz * upZ);
        if (lateral / depth > 1.25 || vertical / depth > 0.82) continue;

        // Glass walls let you keep watching it; solid terrain/opaque walls break observation
        const losHit = raycastCombatObstacles(this.state, p.x, p.y, p.z, s.x, sampleY, s.z, {
          ignoreGlass: true,
        });
        if (losHit === null) return true;
      }
      return false;
    };

    for (const s of Object.values(striders)) {
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
      if (s.attackCooldown > 0) s.attackCooldown = Math.max(0, s.attackCooldown - dt);
      if (s.stunTimer > 0) {
        s.stunTimer = Math.max(0, s.stunTimer - dt);
        continue;
      }

      // Find nearest player within extended awareness range
      let nearestPlayer: PlayerState | null = null;
      let nearestDist = Infinity;
      let anyObserving = false;
      for (const p of players) {
        if (p.hp <= 0) continue;
        const d = Math.hypot(p.x - s.x, p.z - s.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestPlayer = p;
        }
        if (d <= LEASH_RADIUS + 8 && isPlayerLookingAt(p, s)) {
          anyObserving = true;
        }
      }
      s.observedByPlayer = anyObserving;

      if (!aggressionOn || !nearestPlayer) {
        if (s.mode !== 'dormant') {
          s.mode = 'retracting';
          s.attackAnimProgress = 0;
          s.attackDealtDamage = false;
          s.transformProgress = Math.max(0, s.transformProgress - dt / RETRACT_DURATION_SEC);
          if (s.transformProgress <= 0.001) {
            s.transformProgress = 0;
            s.mode = 'dormant';
          }
        }
        continue;
      }

      const homeDist = Math.hypot(s.x - s.homeX, s.z - s.homeZ);
      const playerHomeDist = Math.hypot(nearestPlayer.x - s.homeX, nearestPlayer.z - s.homeZ);
      const targetYaw = Math.atan2(nearestPlayer.x - s.x, nearestPlayer.z - s.z);

      if (s.mode === 'dormant') {
        s.transformProgress = 0;
        s.attackAnimProgress = 0;
        // Stay 100% motionless in Red Bamboo camouflage while in the Runner's active FOV!
        // Only begin waking behind their back (or if they walk right into melee strike range <= 5.4m).
        if (nearestDist <= DETECT_RADIUS && (!anyObserving || nearestDist <= CLOSE_STRIKE_RADIUS)) {
          const blocked = raycastCombatObstacles(
            this.state,
            s.x,
            s.y + 4.5,
            s.z,
            nearestPlayer.x,
            nearestPlayer.y,
            nearestPlayer.z,
            { ignoreGlass: false }
          );
          if (!blocked || nearestDist <= CLOSE_STRIKE_RADIUS + 2.0) {
            s.mode = 'waking';
            s.calmTimer = 0;
          }
        }
        continue;
      }

      if (s.mode === 'waking') {
        // Caught mid-transformation inside the player's FOV -> freeze dead-still like a weeping angel!
        if (anyObserving && nearestDist > CLOSE_STRIKE_RADIUS) {
          continue;
        }
        const wakeRate = nearestDist <= CLOSE_STRIKE_RADIUS + 1.2 ? 1.55 : 1.0;
        s.yaw = turnToward(s.yaw, targetYaw, 2.4 * dt);
        s.transformProgress = Math.min(1, s.transformProgress + (dt * wakeRate) / TRANSFORM_DURATION_SEC);
        if (s.transformProgress >= 1) {
          s.transformProgress = 1;
          if (nearestDist <= CLOSE_STRIKE_RADIUS && s.attackCooldown <= 0) {
            s.mode = 'attacking';
            s.attackAnimProgress = 0;
            s.attackDealtDamage = false;
          } else {
            s.mode = anyObserving ? 'frozen' : 'stalking';
          }
        }
        continue;
      }

      if (s.mode === 'retracting') {
        if (nearestDist <= DETECT_RADIUS && (!anyObserving || nearestDist <= CLOSE_STRIKE_RADIUS)) {
          s.mode = 'waking';
          s.calmTimer = 0;
          continue;
        }
        // Only fold back into bamboo when nobody is looking at it
        if (anyObserving) {
          continue;
        }
        s.transformProgress = Math.max(0, s.transformProgress - dt / RETRACT_DURATION_SEC);
        if (s.transformProgress <= 0.001) {
          s.transformProgress = 0;
          s.mode = 'dormant';
        }
        continue;
      }

      if (s.mode === 'attacking') {
        s.yaw = turnToward(s.yaw, targetYaw, 3.8 * dt);
        s.attackAnimProgress = Math.min(1, s.attackAnimProgress + dt / ATTACK_DURATION_SEC);
        if (!s.attackDealtDamage && s.attackAnimProgress >= 0.44) {
          s.attackDealtDamage = true;
          if (nearestDist <= STRIKE_HIT_RADIUS && Math.abs(nearestPlayer.y - (s.y + 3.2)) <= 5.2) {
            const blocked = raycastCombatObstacles(
              this.state,
              s.x,
              s.y + 3.8,
              s.z,
              nearestPlayer.x,
              nearestPlayer.y,
              nearestPlayer.z,
              { ignoreGlass: false }
            );
            if (!blocked) {
              this.damagePlayer(nearestPlayer, STRIKE_DAMAGE);
            }
          }
        }
        if (s.attackAnimProgress >= 1) {
          s.attackAnimProgress = 0;
          s.attackDealtDamage = false;
          s.attackCooldown = ATTACK_COOLDOWN_SEC;
          s.mode = anyObserving ? 'frozen' : 'stalking';
        }
        continue;
      }

      // Active alerted modes (`frozen` or `stalking`)
      s.transformProgress = 1;

      // Close-range strike fires regardless of whether the Runner is staring at it!
      if (nearestDist <= CLOSE_STRIKE_RADIUS && s.attackCooldown <= 0) {
        s.mode = 'attacking';
        s.attackAnimProgress = 0;
        s.attackDealtDamage = false;
        s.calmTimer = 0;
        continue;
      }

      // If player escaped outside leash/detection, wait briefly then retract back into bamboo camouflage
      if (nearestDist > DETECT_RADIUS + 14 || playerHomeDist > LEASH_RADIUS + 10) {
        s.calmTimer += dt;
        s.mode = 'frozen';
        if (s.calmTimer >= 4.5) {
          s.mode = 'retracting';
          s.calmTimer = 0;
        }
        continue;
      }
      s.calmTimer = 0;

      if (anyObserving) {
        // Runner is looking right at it -> statue-still freeze (zero movement, zero turning)!
        s.mode = 'frozen';
      } else {
        // Runner looked away -> slowly creep closer to strike range!
        s.mode = 'stalking';
        s.yaw = turnToward(s.yaw, targetYaw, 2.8 * dt);
        if (nearestDist > CLOSE_STRIKE_RADIUS - 0.6 && homeDist < LEASH_RADIUS) {
          const dirX = (nearestPlayer.x - s.x) / Math.max(0.01, nearestDist);
          const dirZ = (nearestPlayer.z - s.z) / Math.max(0.01, nearestDist);
          const stepDist = Math.min(STALK_MOVE_SPEED * dt, Math.max(0, nearestDist - (CLOSE_STRIKE_RADIUS - 0.8)));
          const candX = s.x + dirX * stepDist;
          const candZ = s.z + dirZ * stepDist;
          const nextHomeDist = Math.hypot(candX - s.homeX, candZ - s.homeZ);
          if (
            nextHomeDist <= LEASH_RADIUS &&
            Math.hypot(candX, candZ) < WORLD_PLAYABLE_RADIUS - 20 &&
            !isPointInRedRiver(candX, candZ, 0.8) &&
            getTerrainSlope(candX, candZ) <= 0.65
          ) {
            const resolved = resolveEnemyMovement(this.state, s.x, s.z, candX, candZ, s.y, 0.85, 5.5);
            const moved = Math.hypot(resolved.x - s.x, resolved.z - s.z);
            s.x = resolved.x;
            s.y = resolved.y;
            s.z = resolved.z;
            s.walkPhase = (s.walkPhase + moved / STRIDE_METERS_PER_CYCLE) % 1000;
          }
        }
      }
    }
  }

  /**
   * Wild Desert Dune-Weaver (`DW-097-X` // `BIO-08`) Trapdoor Ambush Predator AI:
   *  - Waits camouflaged inside its biome-colored burrow den (`hidden_peek`) with 12 radiating Bio-Teal detection tendrils.
   *  - Stepping onto the 6.2m detection web lights up the exact tripped tendril (`0..11`) and triggers an explosive ambush eruption (`1.65s`).
   *  - Pursues Runners across open desert dunes (`5.4 m/s`, leash `32 m`), alternating `bite_lunge` (24 HP) and `scythe_swipe` (14 HP x 2).
   *  - Retreats smoothly back into its burrow (`returning` -> `retreating` -> `hidden_peek`) when prey escapes or Sandbox hostility is toggled OFF.
   */
  private tickDuneWeavers(dt: number): void {
    const weavers = this.state.duneWeavers;
    if (!weavers) return;

    const WEB_TRIPWIRE_RADIUS = 6.2;
    const WEB_SENSE_RADIUS = 13.0;
    const MELEE_TRIGGER_RADIUS = 4.4;
    const BITE_HIT_RADIUS = 5.4;
    const BITE_DAMAGE = 24;
    const BITE_DURATION_SEC = 1.05;
    const SWIPE_HIT_RADIUS = 4.8;
    const SWIPE_DAMAGE = 14;
    const SWIPE_DURATION_SEC = 0.95;
    const ERUPT_DURATION_SEC = 1.65;
    const RETREAT_DURATION_SEC = 1.75;
    const CHASE_SPEED = 5.4;
    const RETURN_SPEED = 4.6;
    const LEASH_RADIUS = 32.0;
    const STRIDE_METERS_PER_CYCLE = 1.65;
    const ATTACK_COOLDOWN_SEC = 1.35;

    const players = Object.values(this.state.players);
    const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);

    // Tick down Runner webbed immobilization & post-snare immunity timers
    for (const p of players) {
      if (p.hp <= 0) {
        p.webbedTimer = 0;
        p.webbedByDenId = undefined;
        continue;
      }
      if ((p.webbedTimer ?? 0) > 0) {
        if (p.webbedByDenId && !weavers[p.webbedByDenId]) {
          // Neutralizing the snaring Dune-Weaver immediately frees the Runner
          p.webbedTimer = 0;
          p.webbedByDenId = undefined;
          p.webImmunityTimer = Math.max(p.webImmunityTimer ?? 0, DUNE_WEAVER_WEB_IMMUNITY_SEC);
        } else {
          p.webbedTimer = Math.max(0, (p.webbedTimer ?? 0) - dt);
          if (p.webbedTimer <= 0) {
            p.webbedTimer = 0;
            p.webbedByDenId = undefined;
            p.webImmunityTimer = Math.max(p.webImmunityTimer ?? 0, DUNE_WEAVER_WEB_IMMUNITY_SEC);
          }
        }
      } else if ((p.webImmunityTimer ?? 0) > 0) {
        p.webImmunityTimer = Math.max(0, (p.webImmunityTimer ?? 0) - dt);
      }
    }

    const turnToward = (curYaw: number, targetYaw: number, maxDelta: number): number => {
      let diff = targetYaw - curYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= maxDelta) return targetYaw;
      return curYaw + Math.sign(diff) * maxDelta;
    };

    const computeNearestTendrilIndex = (w: DuneWeaverEntity, px: number, pz: number): number => {
      // Local angle around den matching tendril azimuth az_i = (i / 12) * 2pi + 0.14
      const worldAng = Math.atan2(px - w.homeX, pz - w.homeZ);
      let localAng = worldAng - w.denYaw - 0.14;
      while (localAng < 0) localAng += Math.PI * 2;
      while (localAng >= Math.PI * 2) localAng -= Math.PI * 2;
      return Math.round((localAng / (Math.PI * 2)) * 12) % 12;
    };

    for (const w of Object.values(weavers)) {
      if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt);
      if (w.attackCooldown > 0) w.attackCooldown = Math.max(0, w.attackCooldown - dt);
      if (w.stunTimer > 0) {
        w.stunTimer = Math.max(0, w.stunTimer - dt);
        continue;
      }

      // Find nearest living player to spider and to den
      let nearestPlayer: PlayerState | null = null;
      let nearestDist = Infinity;
      let nearestDenPlayer: PlayerState | null = null;
      let nearestDenDist = Infinity;
      for (const p of players) {
        if (p.hp <= 0) continue;
        const dSpider = Math.hypot(p.x - w.x, p.z - w.z);
        if (dSpider < nearestDist) {
          nearestDist = dSpider;
          nearestPlayer = p;
        }
        const dDen = Math.hypot(p.x - w.homeX, p.z - w.homeZ);
        if (dDen < nearestDenDist) {
          nearestDenDist = dDen;
          nearestDenPlayer = p;
        }
      }

      if (w.mode === 'hidden_peek') {
        w.x = w.homeX;
        w.y = w.homeY;
        w.z = w.homeZ;
        w.yaw = w.denYaw;
        w.animProgress = 0;

        if (
          nearestDenPlayer &&
          nearestDenDist <= WEB_TRIPWIRE_RADIUS &&
          Math.abs(nearestDenPlayer.y - (w.homeY + 1.2)) <= 4.5
        ) {
          // Snare any un-immune living Runner stepping onto an armed camouflaged Dune-Weaver web!
          for (const p of players) {
            if (p.hp <= 0) continue;
            if ((p.webbedTimer ?? 0) > 0 || (p.webImmunityTimer ?? 0) > 0) continue;
            const dWeb = Math.hypot(p.x - w.homeX, p.z - w.homeZ);
            if (dWeb <= WEB_TRIPWIRE_RADIUS && Math.abs(p.y - (w.homeY + 1.2)) <= 4.5) {
              p.webbedTimer = DUNE_WEAVER_WEB_SNARE_SEC;
              p.webbedByDenId = w.id;
            }
          }
          w.triggeredTendrilIndex = computeNearestTendrilIndex(w, nearestDenPlayer.x, nearestDenPlayer.z);
          w.tendrilAlert01 = 0.95;
          if (aggressionOn) {
            w.mode = 'erupting';
            w.animProgress = 0;
            w.yaw = w.denYaw;
            w.calmTimer = 0;
          }
        } else if (nearestDenPlayer && nearestDenDist <= WEB_SENSE_RADIUS) {
          w.triggeredTendrilIndex = -1;
          const t = 1 - (nearestDenDist - WEB_TRIPWIRE_RADIUS) / (WEB_SENSE_RADIUS - WEB_TRIPWIRE_RADIUS);
          w.tendrilAlert01 = 0.34 + 0.36 * Math.max(0, Math.min(1, t));
        } else {
          w.triggeredTendrilIndex = -1;
          w.tendrilAlert01 = 0.34;
        }
        continue;
      }

      // If AI hostility is turned OFF while emerged, smoothly return underground
      if (!aggressionOn && w.mode !== 'returning' && w.mode !== 'retreating') {
        const homeDistNow = Math.hypot(w.x - w.homeX, w.z - w.homeZ);
        w.attackHitMask = 0;
        if (homeDistNow <= 0.85) {
          w.x = w.homeX;
          w.y = w.homeY;
          w.z = w.homeZ;
          w.mode = 'retreating';
          w.animProgress = 0;
        } else {
          w.mode = 'returning';
        }
        continue;
      }

      const homeDist = Math.hypot(w.x - w.homeX, w.z - w.homeZ);
      const playerHomeDist = nearestPlayer ? Math.hypot(nearestPlayer.x - w.homeX, nearestPlayer.z - w.homeZ) : Infinity;

      if (w.mode === 'erupting') {
        w.x = w.homeX;
        w.y = w.homeY;
        w.z = w.homeZ;
        w.animProgress = Math.min(1, w.animProgress + dt / ERUPT_DURATION_SEC);
        if (w.animProgress < 0.72) {
          w.yaw = w.denYaw;
        } else if (nearestPlayer) {
          const targetYaw = Math.atan2(nearestPlayer.x - w.x, nearestPlayer.z - w.z);
          w.yaw = turnToward(w.yaw, targetYaw, 5.5 * dt);
        }
        if (w.animProgress >= 1) {
          w.animProgress = 0;
          if (nearestPlayer && nearestDist <= MELEE_TRIGGER_RADIUS && w.attackCooldown <= 0) {
            w.mode = 'bite_lunge';
            w.nextAttackKind = 'scythe_swipe';
            w.attackHitMask = 0;
          } else {
            w.mode = 'stalking';
          }
        }
        continue;
      }

      if (w.mode === 'bite_lunge' || w.mode === 'scythe_swipe') {
        const isBite = w.mode === 'bite_lunge';
        const dur = isBite ? BITE_DURATION_SEC : SWIPE_DURATION_SEC;
        if (nearestPlayer && (!isBite || w.animProgress < 0.35)) {
          const targetYaw = Math.atan2(nearestPlayer.x - w.x, nearestPlayer.z - w.z);
          w.yaw = turnToward(w.yaw, targetYaw, 5.2 * dt);
        }
        w.animProgress = Math.min(1, w.animProgress + dt / dur);

        const tryApplyStrike = (bit: number, hitRadius: number, dmg: number) => {
          if ((w.attackHitMask & bit) !== 0) return;
          w.attackHitMask |= bit;
          if (!nearestPlayer) return;
          if (nearestDist <= hitRadius && Math.abs(nearestPlayer.y - (w.y + 1.1)) <= 3.6) {
            const blocked = raycastCombatObstacles(
              this.state,
              w.x,
              w.y + 0.9,
              w.z,
              nearestPlayer.x,
              nearestPlayer.y,
              nearestPlayer.z,
              { ignoreGlass: false }
            );
            if (!blocked) {
              this.damagePlayer(nearestPlayer, dmg);
            }
          }
        };

        if (isBite) {
          if (w.animProgress >= 0.44) tryApplyStrike(1, BITE_HIT_RADIUS, BITE_DAMAGE);
        } else {
          if (w.animProgress >= 0.28) tryApplyStrike(1, SWIPE_HIT_RADIUS, SWIPE_DAMAGE);
          if (w.animProgress >= 0.68) tryApplyStrike(2, SWIPE_HIT_RADIUS, SWIPE_DAMAGE);
        }

        if (w.animProgress >= 1) {
          w.animProgress = 0;
          w.attackHitMask = 0;
          w.attackCooldown = ATTACK_COOLDOWN_SEC;
          w.mode = 'stalking';
        }
        continue;
      }

      if (w.mode === 'stalking') {
        if (!nearestPlayer || playerHomeDist > LEASH_RADIUS + 4 || nearestDist > LEASH_RADIUS) {
          w.calmTimer += dt;
          if (w.calmTimer >= 3.2) {
            w.calmTimer = 0;
            w.mode = homeDist <= 0.85 ? 'retreating' : 'returning';
            w.animProgress = 0;
          }
          continue;
        }
        w.calmTimer = 0;

        const targetYaw = Math.atan2(nearestPlayer.x - w.x, nearestPlayer.z - w.z);
        w.yaw = turnToward(w.yaw, targetYaw, 4.8 * dt);

        if (nearestDist <= MELEE_TRIGGER_RADIUS && w.attackCooldown <= 0) {
          w.mode = w.nextAttackKind;
          w.nextAttackKind = w.nextAttackKind === 'bite_lunge' ? 'scythe_swipe' : 'bite_lunge';
          w.animProgress = 0;
          w.attackHitMask = 0;
          continue;
        }

        if (nearestDist > 2.4 && homeDist < LEASH_RADIUS) {
          const dirX = (nearestPlayer.x - w.x) / Math.max(0.01, nearestDist);
          const dirZ = (nearestPlayer.z - w.z) / Math.max(0.01, nearestDist);
          const stepDist = Math.min(CHASE_SPEED * dt, Math.max(0, nearestDist - 2.2));
          const candX = w.x + dirX * stepDist;
          const candZ = w.z + dirZ * stepDist;
          const nextHomeDist = Math.hypot(candX - w.homeX, candZ - w.homeZ);
          if (
            nextHomeDist <= LEASH_RADIUS &&
            Math.hypot(candX, candZ) < WORLD_PLAYABLE_RADIUS - 20 &&
            !isPointInRockyRiver(candX, candZ, 0.8) &&
            !isPointInCoralCoastWater(candX, candZ, 0.8) &&
            getTerrainSlope(candX, candZ) <= 0.72
          ) {
            const resolved = resolveEnemyMovement(this.state, w.x, w.z, candX, candZ, w.y, 1.15, 2.2);
            const moved = Math.hypot(resolved.x - w.x, resolved.z - w.z);
            w.x = resolved.x;
            w.y = resolved.y;
            w.z = resolved.z;
            w.walkPhase = (w.walkPhase + moved / STRIDE_METERS_PER_CYCLE) % 1000;
          }
        }
        continue;
      }

      if (w.mode === 'returning') {
        if (aggressionOn && nearestPlayer && nearestDist <= 10.5 && playerHomeDist <= LEASH_RADIUS - 4) {
          w.mode = 'stalking';
          w.calmTimer = 0;
          continue;
        }
        if (homeDist <= 0.85) {
          w.x = w.homeX;
          w.y = w.homeY;
          w.z = w.homeZ;
          w.mode = 'retreating';
          w.animProgress = 0;
          continue;
        }
        const dirX = (w.homeX - w.x) / Math.max(0.01, homeDist);
        const dirZ = (w.homeZ - w.z) / Math.max(0.01, homeDist);
        const homeYaw = Math.atan2(dirX, dirZ);
        w.yaw = turnToward(w.yaw, homeYaw, 5.0 * dt);
        const stepDist = Math.min(RETURN_SPEED * dt, homeDist);
        const candX = w.x + dirX * stepDist;
        const candZ = w.z + dirZ * stepDist;
        const resolved = resolveEnemyMovement(this.state, w.x, w.z, candX, candZ, w.y, 1.15, 2.2);
        const moved = Math.hypot(resolved.x - w.x, resolved.z - w.z);
        if (moved < 0.005 * dt) {
          // If blocked by newly placed player wall while trying to return, fold in cleanly
          w.x = w.homeX;
          w.y = w.homeY;
          w.z = w.homeZ;
          w.mode = 'retreating';
          w.animProgress = 0;
        } else {
          w.x = resolved.x;
          w.y = resolved.y;
          w.z = resolved.z;
          w.walkPhase = (w.walkPhase + moved / STRIDE_METERS_PER_CYCLE) % 1000;
        }
        continue;
      }

      if (w.mode === 'retreating') {
        w.x = w.homeX;
        w.y = w.homeY;
        w.z = w.homeZ;
        if (w.animProgress < 0.25) {
          w.yaw = turnToward(w.yaw, w.denYaw, 6.0 * dt);
        }
        w.animProgress = Math.min(1, w.animProgress + dt / RETREAT_DURATION_SEC);
        if (w.animProgress >= 1) {
          w.mode = 'hidden_peek';
          w.animProgress = 0;
          w.yaw = w.denYaw;
          w.triggeredTendrilIndex = -1;
          w.tendrilAlert01 = 0.34;
        }
      }
    }
  }

  /**
   * Simulates wild still-water & ocean Tether-Urchins (`BIO-11B`):
   *  - Outer proximity (`<= 9.0m`): rapidly retracts snorkel underwater (`retracting` -> `armed`)
   *  - Inner attack proximity (`<= 4.8m`, when hostility is enabled): inflates (`inflating` 1.456s)
   *    and discharges a 360° barbed venom spike volley (`firing`, 26 HP damage within 5.8m with LOS),
   *    then deflates back to its compact dormant base state to recharge (`recharging` 3.4s) before
   *    re-arming or cautiously re-extending its snorkel above the waterline!
   */
  private tickTetherUrchins(dt: number): void {
    const urchins = this.state.tetherUrchins;
    if (!urchins) return;

    const DETECT_RANGE_M = 9.0;
    const DISENGAGE_RANGE_M = 11.0;
    const ATTACK_RANGE_M = 4.8;
    const VOLLEY_HIT_RADIUS_M = 5.8;
    const VOLLEY_DAMAGE = 26;
    const RETRACT_DUR = 1.35;
    const INFLATE_FULL_DUR = 2.8;
    const INFLATE_WINDUP_DUR = INFLATE_FULL_DUR * 0.52;
    const FIRE_TAIL_DUR = INFLATE_FULL_DUR * 0.48;
    const RECHARGE_DUR = 3.4;
    const DORMANT_CYCLE_DUR = 4.2;
    const ARMED_CYCLE_DUR = 2.6;

    const players = Object.values(this.state.players);
    const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);

    for (const u of Object.values(urchins)) {
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
      if (u.stunTimer > 0) {
        u.stunTimer = Math.max(0, u.stunTimer - dt);
        continue;
      }

      const orbY = u.bedY + u.bodyCenterOffsetY;
      let nearestDist = Infinity;
      for (const p of players) {
        if (p.hp <= 0) continue;
        // Ignore players flying high overhead on jetpack well above the water surface
        if (Math.abs(p.y - u.waterSurfaceY) > 6.2) continue;
        const d = Math.hypot(p.x - u.x, p.z - u.z);
        if (d < nearestDist) nearestDist = d;
      }

      u.phaseTimeSec += dt;

      switch (u.mode) {
        case 'dormant': {
          u.phaseProgress = (u.phaseTimeSec / DORMANT_CYCLE_DUR) % 1;
          if (nearestDist <= DETECT_RANGE_M) {
            u.mode = 'retracting';
            u.phaseTimeSec = 0;
            u.phaseProgress = 0;
            u.reemergeOnly = false;
          }
          break;
        }
        case 'retracting': {
          u.phaseProgress = Math.min(1, u.phaseTimeSec / RETRACT_DUR);
          if (u.phaseTimeSec >= RETRACT_DUR) {
            if (aggressionOn && nearestDist <= ATTACK_RANGE_M) {
              u.mode = 'inflating';
              u.phaseTimeSec = 0;
              u.phaseProgress = 0;
            } else {
              u.mode = 'armed';
              u.phaseTimeSec = 0;
              u.phaseProgress = 0;
            }
          }
          break;
        }
        case 'armed': {
          u.phaseProgress = (u.phaseTimeSec / ARMED_CYCLE_DUR) % 1;
          if (aggressionOn && nearestDist <= ATTACK_RANGE_M) {
            u.mode = 'inflating';
            u.phaseTimeSec = 0;
            u.phaseProgress = 0;
          } else if (nearestDist >= DISENGAGE_RANGE_M) {
            u.mode = 'recharging';
            u.reemergeOnly = true;
            u.phaseTimeSec = RECHARGE_DUR * 0.7;
            u.phaseProgress = 0.7;
          }
          break;
        }
        case 'inflating': {
          if (!aggressionOn) {
            u.mode = 'recharging';
            u.reemergeOnly = false;
            u.phaseTimeSec = 0;
            u.phaseProgress = 0;
            break;
          }
          const localU = Math.min(1, u.phaseTimeSec / INFLATE_WINDUP_DUR);
          u.phaseProgress = localU * 0.52;
          if (u.phaseTimeSec >= INFLATE_WINDUP_DUR) {
            u.mode = 'firing';
            u.phaseTimeSec = 0;
            u.phaseProgress = 0.52;
            u.volleyCount += 1;

            // Discharge 360° barbed venom spike volley against every living player within 5.8m with LOS!
            for (const p of players) {
              if (p.hp <= 0) continue;
              const targetY = p.y - 0.55;
              const dist3D = Math.hypot(p.x - u.x, targetY - orbY, p.z - u.z);
              if (dist3D > VOLLEY_HIT_RADIUS_M) continue;
              const blocked = raycastCombatObstacles(
                this.state,
                u.x,
                orbY,
                u.z,
                p.x,
                targetY,
                p.z,
                { ignoreGlass: false }
              );
              if (!blocked) {
                this.damagePlayer(p, VOLLEY_DAMAGE);
              }
            }
          }
          break;
        }
        case 'firing': {
          const localU = Math.min(1, u.phaseTimeSec / FIRE_TAIL_DUR);
          u.phaseProgress = 0.52 + localU * 0.48;
          if (u.phaseTimeSec >= FIRE_TAIL_DUR) {
            u.mode = 'recharging';
            u.reemergeOnly = false;
            u.phaseTimeSec = 0;
            u.phaseProgress = 0;
          }
          break;
        }
        case 'recharging': {
          u.phaseProgress = Math.min(1, u.phaseTimeSec / RECHARGE_DUR);
          if (u.phaseTimeSec >= RECHARGE_DUR) {
            u.reemergeOnly = false;
            if (nearestDist <= DETECT_RANGE_M) {
              u.mode = 'armed';
              u.phaseTimeSec = 0;
              u.phaseProgress = 0;
            } else {
              u.mode = 'dormant';
              u.phaseTimeSec = 0;
              u.phaseProgress = 0;
            }
          }
          break;
        }
      }
    }
  }

  /**
   * Simulates wild Crimson Fungal Ravine Tick Brood Nests (`BIO-14B`) & volatile Spore-Ticks (`BIO-14A`):
   *  - Player enters 24m LOS detection range -> nest inflates a single brood sac (1.55s) -> ruptures & pops
   *    out a Spore-Tick (max 2 live per nest, 14 global cap)
   *  - Spore-Tick bursts onto open floor -> skitters rapidly toward the player (7.4 m/s, respecting walls/cliffs)
   *    -> coils within 2.65m -> executes a homing parabolic jump straight at the Runner's chest -> explodes for
   *    28 volatile crimson splash damage!
   *  - Destroying the Tick Nest collapses all brood pods over 2.2s and permanently halts spawning.
   */
  private tickTickNestsAndTicks(dt: number): void {
    const nests = this.state.tickNests;
    if (!this.state.sporeTicks) this.state.sporeTicks = {};
    const ticks = this.state.sporeTicks;
    if (!nests) return;

    const DETECT_RANGE_M = 24.0;
    const INFLATE_DUR = 1.55;
    const RUPTURE_DUR = 0.72;
    const COOLDOWN_DUR = 3.2;
    const DESTROY_COLLAPSE_DUR = 2.2;
    const MAX_TICKS_PER_NEST = 2;
    const MAX_GLOBAL_TICKS = 14;

    const POP_DUR = 0.68;
    const SPRINT_SPEED_MPS = 7.4;
    const JUMP_TRIGGER_DIST_M = 2.65;
    const COIL_DUR = 0.28;
    const LEAP_DUR = 0.50;
    const BLAST_VFX_DUR = 1.05;
    const BLAST_RADIUS_M = 3.6;
    const BLAST_DAMAGE = 28;
    const TICK_MAX_AGE_SEC = 20.0;
    const TICK_DESPAWN_DIST_M = 46.0;

    const players = Object.values(this.state.players);
    const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);

    const activeByNest = new Map<string, number>();
    let globalActiveTicks = 0;
    for (const t of Object.values(ticks)) {
      if (t.mode === 'exploding') continue;
      globalActiveTicks++;
      activeByNest.set(t.nestId, (activeByNest.get(t.nestId) ?? 0) + 1);
    }

    // 1. Update Tick Brood Nests
    const deleteNestIds: string[] = [];
    for (const nest of Object.values(nests)) {
      if (nest.hitFlash > 0) nest.hitFlash = Math.max(0, nest.hitFlash - dt);

      if (nest.mode === 'destroyed') {
        nest.phaseTimeSec += dt;
        nest.phaseProgress = Math.min(1, nest.phaseTimeSec / DESTROY_COLLAPSE_DUR);
        if (nest.phaseTimeSec >= DESTROY_COLLAPSE_DUR) {
          deleteNestIds.push(nest.id);
        }
        continue;
      }

      if (nest.stunTimer > 0) {
        nest.stunTimer = Math.max(0, nest.stunTimer - dt);
        continue;
      }

      let nearestPlayer: PlayerState | null = null;
      let nearestDist = Infinity;
      const eyeY = nest.y + (nest.mountMode === 'wall' ? 0.2 : 0.9);
      for (const p of players) {
        if (p.hp <= 0) continue;
        if (Math.abs(p.y - nest.y) > 14.0) continue;
        const d = Math.hypot(p.x - nest.x, p.z - nest.z);
        if (d > DETECT_RANGE_M || d >= nearestDist) continue;
        const blocked = raycastCombatObstacles(
          this.state,
          nest.x,
          eyeY,
          nest.z,
          p.x,
          p.y - 0.35,
          p.z,
          { ignoreGlass: true }
        );
        if (!blocked) {
          nearestDist = d;
          nearestPlayer = p;
        }
      }

      nest.phaseTimeSec += dt;
      const activeHere = activeByNest.get(nest.id) ?? 0;

      switch (nest.mode) {
        case 'dormant': {
          nest.phaseProgress = (nest.phaseTimeSec / 3.6) % 1;
          if (
            aggressionOn &&
            nearestPlayer &&
            activeHere < MAX_TICKS_PER_NEST &&
            globalActiveTicks < MAX_GLOBAL_TICKS
          ) {
            nest.mode = 'inflating';
            nest.phaseTimeSec = 0;
            nest.phaseProgress = 0;
          }
          break;
        }
        case 'inflating': {
          if (!aggressionOn) {
            nest.mode = 'dormant';
            nest.phaseTimeSec = 0;
            nest.phaseProgress = 0;
            break;
          }
          nest.phaseProgress = Math.min(1, nest.phaseTimeSec / INFLATE_DUR);
          if (nest.phaseTimeSec >= INFLATE_DUR) {
            nest.mode = 'rupturing';
            nest.phaseTimeSec = 0;
            nest.phaseProgress = 0;
            nest.spawnCount += 1;

            const fwdX = Math.sin(nest.yaw);
            const fwdZ = Math.cos(nest.yaw);
            const popStartX = nest.x + fwdX * (nest.mountMode === 'wall' ? 0.65 : 0.72);
            const popStartY = nest.y + (nest.mountMode === 'wall' ? -0.45 : 0.68);
            const popStartZ = nest.z + fwdZ * (nest.mountMode === 'wall' ? 0.65 : 0.72);

            let landX = nest.landX;
            let landZ = nest.landZ;
            if (nest.mountMode === 'ground' && nearestPlayer) {
              const pdx = nearestPlayer.x - nest.x;
              const pdz = nearestPlayer.z - nest.z;
              const pd = Math.hypot(pdx, pdz) || 1;
              const candX = nest.x + (pdx / pd) * 1.95;
              const candZ = nest.z + (pdz / pd) * 1.95;
              if (getTerrainSlope(candX, candZ) <= 0.65) {
                landX = candX;
                landZ = candZ;
              }
            }
            const landY = getTerrainHeight(landX, landZ);
            const tickYaw = Math.atan2(landX - popStartX, landZ - popStartZ);

            const tid = `spore_tick_${this.state.nextEntityId++}`;
            const spawnedTick: SporeTickEntity = {
              id: tid,
              nestId: nest.id,
              x: popStartX,
              y: popStartY,
              z: popStartZ,
              yaw: tickYaw,
              hp: 35,
              maxHp: 35,
              mode: 'popping',
              phaseTimeSec: 0,
              phaseProgress: 0,
              sprintPhase: 0,
              startX: popStartX,
              startY: popStartY,
              startZ: popStartZ,
              targetX: landX,
              targetY: landY,
              targetZ: landZ,
              targetPlayerId: nearestPlayer?.id,
              ageSec: 0,
              hitFlash: 0,
              stunTimer: 0,
              exploded: false,
            };
            ticks[tid] = spawnedTick;
            activeByNest.set(nest.id, activeHere + 1);
            globalActiveTicks++;
          }
          break;
        }
        case 'rupturing': {
          nest.phaseProgress = Math.min(1, nest.phaseTimeSec / RUPTURE_DUR);
          if (nest.phaseTimeSec >= RUPTURE_DUR) {
            nest.mode = 'cooldown';
            nest.phaseTimeSec = 0;
            nest.phaseProgress = 0;
          }
          break;
        }
        case 'cooldown': {
          nest.phaseProgress = Math.min(1, nest.phaseTimeSec / COOLDOWN_DUR);
          if (nest.phaseTimeSec >= COOLDOWN_DUR) {
            nest.activeRuptureIndex =
              nest.mountMode === 'wall'
                ? nest.activeRuptureIndex === 0
                  ? 1
                  : 0
                : (nest.activeRuptureIndex + 1) % 3;
            nest.mode = 'dormant';
            nest.phaseTimeSec = 0;
            nest.phaseProgress = 0;
          }
          break;
        }
      }
    }
    for (const id of deleteNestIds) {
      delete nests[id];
    }

    // 2. Update Live Spore-Ticks
    const deleteTickIds: string[] = [];
    for (const tick of Object.values(ticks)) {
      tick.ageSec += dt;
      if (tick.hitFlash > 0) tick.hitFlash = Math.max(0, tick.hitFlash - dt);

      if (tick.mode === 'exploding') {
        if (!tick.exploded) {
          tick.exploded = true;
          for (const p of players) {
            if (p.hp <= 0) continue;
            const targetY = p.y - 0.55;
            const d3 = Math.hypot(p.x - tick.x, targetY - (tick.y + 0.35), p.z - tick.z);
            if (d3 > BLAST_RADIUS_M) continue;
            const blocked = raycastCombatObstacles(
              this.state,
              tick.x,
              tick.y + 0.35,
              tick.z,
              p.x,
              targetY,
              p.z,
              { ignoreGlass: false }
            );
            if (!blocked) {
              const falloff = Math.max(0.42, 1 - (d3 / BLAST_RADIUS_M) * 0.58);
              this.damagePlayer(p, Math.round(BLAST_DAMAGE * falloff));
            }
          }
        }
        tick.phaseTimeSec += dt;
        tick.phaseProgress = Math.min(1, tick.phaseTimeSec / BLAST_VFX_DUR);
        if (tick.phaseTimeSec >= BLAST_VFX_DUR) {
          deleteTickIds.push(tick.id);
        }
        continue;
      }

      if (tick.stunTimer > 0) {
        tick.stunTimer = Math.max(0, tick.stunTimer - dt);
        continue;
      }

      tick.phaseTimeSec += dt;

      if (tick.mode === 'popping') {
        const u = Math.min(1, tick.phaseTimeSec / POP_DUR);
        tick.phaseProgress = u;
        const airU = Math.min(1, u / 0.78);
        const inv = 1 - airU;
        const midX = (tick.startX + tick.targetX) * 0.5;
        const midZ = (tick.startZ + tick.targetZ) * 0.5;
        const midY = Math.max(tick.startY, tick.targetY) + 0.62;
        tick.x = inv * inv * tick.startX + 2 * inv * airU * midX + airU * airU * tick.targetX;
        tick.z = inv * inv * tick.startZ + 2 * inv * airU * midZ + airU * airU * tick.targetZ;
        tick.y = Math.max(
          getTerrainHeight(tick.x, tick.z),
          inv * inv * tick.startY + 2 * inv * airU * midY + airU * airU * tick.targetY
        );
        if (tick.phaseTimeSec >= POP_DUR) {
          tick.x = tick.targetX;
          tick.z = tick.targetZ;
          tick.y = getTerrainHeight(tick.x, tick.z);
          tick.mode = 'skittering';
          tick.phaseTimeSec = 0;
          tick.phaseProgress = 0;
        }
        continue;
      }

      let targetPlayer: PlayerState | null = null;
      let targetDist = Infinity;
      for (const p of players) {
        if (p.hp <= 0) continue;
        const d = Math.hypot(p.x - tick.x, p.z - tick.z);
        if (d < targetDist) {
          targetDist = d;
          targetPlayer = p;
        }
      }

      if (tick.mode === 'skittering') {
        if (
          !aggressionOn ||
          !targetPlayer ||
          targetDist > TICK_DESPAWN_DIST_M ||
          tick.ageSec > TICK_MAX_AGE_SEC
        ) {
          tick.mode = 'exploding';
          tick.phaseTimeSec = 0;
          tick.phaseProgress = 0;
          continue;
        }

        const dx = targetPlayer.x - tick.x;
        const dz = targetPlayer.z - tick.z;
        const dist = Math.hypot(dx, dz) || 1;
        tick.yaw = Math.atan2(dx, dz);

        const stepDist = Math.min(dist, SPRINT_SPEED_MPS * dt);
        const wantX = tick.x + (dx / dist) * stepDist;
        const wantZ = tick.z + (dz / dist) * stepDist;
        const resolved = resolveEnemyMovement(this.state, tick.x, tick.z, wantX, wantZ, tick.y, 0.42, 0.72);
        const moved = Math.hypot(resolved.x - tick.x, resolved.z - tick.z);
        tick.x = resolved.x;
        tick.z = resolved.z;
        tick.y = resolved.y;
        tick.sprintPhase = (tick.sprintPhase + Math.max(moved * 0.62, dt * 1.45)) % 1;
        tick.phaseProgress = tick.sprintPhase;

        const postDist = Math.hypot(targetPlayer.x - tick.x, targetPlayer.z - tick.z);
        if (postDist <= JUMP_TRIGGER_DIST_M && Math.abs(targetPlayer.y - tick.y) <= 3.6) {
          const blocked = raycastCombatObstacles(
            this.state,
            tick.x,
            tick.y + 0.4,
            tick.z,
            targetPlayer.x,
            targetPlayer.y - 0.55,
            targetPlayer.z,
            { ignoreGlass: false }
          );
          if (!blocked) {
            tick.mode = 'coiling';
            tick.phaseTimeSec = 0;
            tick.phaseProgress = 0;
            tick.startX = tick.x;
            tick.startY = tick.y;
            tick.startZ = tick.z;
            tick.targetX = targetPlayer.x;
            tick.targetY = targetPlayer.y - 0.55;
            tick.targetZ = targetPlayer.z;
            tick.targetPlayerId = targetPlayer.id;
          }
        }
      } else if (tick.mode === 'coiling') {
        tick.phaseProgress = Math.min(1, tick.phaseTimeSec / COIL_DUR);
        if (targetPlayer) {
          tick.yaw = Math.atan2(targetPlayer.x - tick.x, targetPlayer.z - tick.z);
          tick.targetX = targetPlayer.x;
          tick.targetY = targetPlayer.y - 0.55;
          tick.targetZ = targetPlayer.z;
        }
        if (tick.phaseTimeSec >= COIL_DUR) {
          tick.mode = 'leaping';
          tick.phaseTimeSec = 0;
          tick.phaseProgress = 0;
          tick.startX = tick.x;
          tick.startY = tick.y;
          tick.startZ = tick.z;
        }
      } else if (tick.mode === 'leaping') {
        const u = Math.min(1, tick.phaseTimeSec / LEAP_DUR);
        tick.phaseProgress = u;
        const easeY = 1 - Math.pow(1 - u, 3);
        const nx = tick.startX + (tick.targetX - tick.startX) * u;
        const nz = tick.startZ + (tick.targetZ - tick.startZ) * u;
        const ny = tick.startY + (tick.targetY - tick.startY) * easeY + Math.sin(u * Math.PI) * 0.48;

        const wallHit = raycastCombatObstacles(
          this.state,
          tick.x,
          tick.y + 0.35,
          tick.z,
          nx,
          ny + 0.35,
          nz,
          { ignoreGlass: false }
        );
        if (wallHit) {
          tick.x = wallHit.x;
          tick.y = Math.max(getTerrainHeight(wallHit.x, wallHit.z), wallHit.y - 0.35);
          tick.z = wallHit.z;
          tick.mode = 'exploding';
          tick.phaseTimeSec = 0;
          tick.phaseProgress = 0;
        } else {
          tick.x = nx;
          tick.y = ny;
          tick.z = nz;
          if (u >= 1) {
            tick.mode = 'exploding';
            tick.phaseTimeSec = 0;
            tick.phaseProgress = 0;
          }
        }
      }
    }

    for (const id of deleteTickIds) {
      delete ticks[id];
    }
  }

  private tickTurrets(dt: number): void {
    const aggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);
    const units = Object.values(this.state.enemies);
    const players = Object.values(this.state.players);
    for (const b of Object.values(this.state.buildings)) {
      if (!isTurretType(b.type)) continue;
      b.turretHasTarget = false;
      if ((b.turretCooldown ?? 0) > 0) {
        b.turretCooldown = Math.max(0, (b.turretCooldown ?? 0) - dt);
      }
      if (!aggressionOn || b.powerStatus !== 'powered' || (b.empDisabledSec ?? 0) > 0) {
        b.turretPitch = undefined;
        continue;
      }
      const ammo = getActiveTurretAmmoProfile(b);
      if (!ammo) {
        b.turretPitch = undefined;
        continue;
      }

      const spec = TURRET_SPECS[b.type];
      const myTeam = b.teamId ?? 'player';
      const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const baseY = Math.max(getTerrainHeight(center.cx, center.cz), getBuildingBaseY(this.state, b));
      const muzzleY = baseY + spec.muzzleHeightM;
      const selfClearDist = b.type === 'turret_rail' ? 3.55 : 2.3;

      let bestUnit: EnemyEntity | null = null;
      let bestPlayer: PlayerState | null = null;
      let bestDist = Infinity;
      let bestTargetX = 0;
      let bestTargetY = 0;
      let bestTargetZ = 0;

      for (const u of units) {
        if (!this.state.enemies[u.id]) continue;
        if (!areTeamsHostile(myTeam, getUnitTeam(u))) continue;
        const dx = u.x - center.cx;
        const dz = u.z - center.cz;
        const dist = Math.hypot(dx, dz);
        if (dist > spec.rangeM || dist >= bestDist) continue;
        const aimY = u.y + getUnitAimHeight(u.kind);
        const startRatio = dist > selfClearDist + 0.25 ? selfClearDist / dist : 0;
        const sx = center.cx + dx * startRatio;
        const sy = muzzleY + (aimY - muzzleY) * startRatio;
        const sz = center.cz + dz * startRatio;
        const blocked = raycastCombatObstacles(this.state, sx, sy, sz, u.x, aimY, u.z, { ignoreGlass: false });
        if (blocked !== null) continue;
        bestDist = dist;
        bestUnit = u;
        bestPlayer = null;
        bestTargetX = u.x;
        bestTargetY = aimY;
        bestTargetZ = u.z;
      }

      // Hostile turrets (e.g., UESC perimeter/outpost turrets or PvP enemy turrets) also engage hostile Players!
      for (const p of players) {
        if (!areTeamsHostile(myTeam, p.teamId ?? 'player')) continue;
        const dx = p.x - center.cx;
        const dz = p.z - center.cz;
        const dist = Math.hypot(dx, dz);
        if (dist > spec.rangeM || dist >= bestDist) continue;
        const aimY = p.y - 0.2;
        const startRatio = dist > selfClearDist + 0.25 ? selfClearDist / dist : 0;
        const sx = center.cx + dx * startRatio;
        const sy = muzzleY + (aimY - muzzleY) * startRatio;
        const sz = center.cz + dz * startRatio;
        const blocked = raycastCombatObstacles(this.state, sx, sy, sz, p.x, aimY, p.z, { ignoreGlass: false });
        if (blocked !== null) continue;
        bestDist = dist;
        bestUnit = null;
        bestPlayer = p;
        bestTargetX = p.x;
        bestTargetY = aimY;
        bestTargetZ = p.z;
      }

      if (!bestUnit && !bestPlayer) {
        b.turretPitch = undefined;
        continue;
      }

      b.turretHasTarget = true;
      b.turretYaw = Math.atan2(bestTargetX - center.cx, bestTargetZ - center.cz);
      const horizDist = Math.max(0.5, Math.hypot(bestTargetX - center.cx, bestTargetZ - center.cz));
      const rawPitch = -Math.atan2(bestTargetY - muzzleY, horizDist);
      const maxDownPitch = b.type === 'turret_kinetic' ? 0.44 : 0.48;
      b.turretPitch = Math.max(-0.62, Math.min(maxDownPitch, rawPitch));

      if ((b.turretCooldown ?? 0) <= 0) {
        b.turretCooldown = ammo.fireIntervalSec;
        this.removeItem(b.inputs, ammo.itemId, 1);
        b.turretLastShotTick = this.state.tick;
        b.turretShotTargetX = bestTargetX;
        b.turretShotTargetY = bestTargetY;
        b.turretShotTargetZ = bestTargetZ;
        b.turretLastAmmo = ammo.itemId;

        const shieldHit = this.interceptRangedAttackWithShield(
          myTeam,
          center.cx,
          muzzleY,
          center.cz,
          bestTargetX,
          bestTargetY,
          bestTargetZ,
          ammo.damage
        );
        if (shieldHit) {
          b.turretShotTargetX = shieldHit.hitX;
          b.turretShotTargetY = shieldHit.hitY;
          b.turretShotTargetZ = shieldHit.hitZ;
        } else if (bestUnit) {
          this.applyDamageToUnit(bestUnit, ammo.damage, {
            sourceX: center.cx,
            sourceZ: center.cz,
            isEmpOrStun: Boolean(ammo.stunSec && ammo.stunSec > 0),
          });
          bestUnit.perception = 1.0;
          bestUnit.alertState = 'combat';
          if (ammo.stunSec && ammo.stunSec > 0) {
            bestUnit.stunTimer = Math.max(bestUnit.stunTimer ?? 0, ammo.stunSec);
          }
          if (bestUnit.hp <= 0) {
            delete this.state.enemies[bestUnit.id];
            b.turretKills = (b.turretKills ?? 0) + 1;
          }
        } else if (bestPlayer) {
          this.damagePlayer(bestPlayer, Math.max(6, Math.round(ammo.damage * 0.65)));
        }
      }
    }
  }

  private tickArtillery(dt: number): void {
    const allBuildings = Object.values(this.state.buildings);
    const allUnits = Object.values(this.state.enemies);
    if (!Array.isArray(this.state.artilleryShells)) this.state.artilleryShells = [];

    for (const b of allBuildings) {
      if (b.type !== 'artillery_battery') continue;
      b.turretHasTarget = false;
      if ((b.turretCooldown ?? 0) > 0) {
        b.turretCooldown = Math.max(0, (b.turretCooldown ?? 0) - dt);
      }
      if (b.powerStatus !== 'powered') continue;
      if ((b.empDisabledSec ?? 0) > 0) continue;
      const shellProf = getActiveArtilleryShellProfile(b);
      if (!shellProf) continue;

      const myTeam = b.teamId ?? 'player';
      const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const baseY = Math.max(getTerrainHeight(center.cx, center.cz), getBuildingBaseY(this.state, b));

      let targetX: number | null = null;
      let targetZ: number | null = null;
      let isManualMission = false;

      // 1. Priority: Active Manual Fire Mission ordered from Tactical Map
      if (
        (b.artillerySalvoRemaining ?? 0) > 0 &&
        b.artilleryTargetX !== undefined &&
        b.artilleryTargetZ !== undefined
      ) {
        const d = Math.hypot(b.artilleryTargetX - center.cx, b.artilleryTargetZ - center.cz);
        if (d >= ARTILLERY_MIN_RANGE_M && d <= ARTILLERY_MAX_RANGE_M) {
          targetX = b.artilleryTargetX;
          targetZ = b.artilleryTargetZ;
          isManualMission = true;
        } else {
          b.artillerySalvoRemaining = 0;
          b.artilleryTargetX = undefined;
          b.artilleryTargetZ = undefined;
        }
      }

      // 2. Fallback: Auto-Fire against spotted hostile UESC infrastructure or enemy squads in range
      const artilleryAggressionOn = !(this.state.gameMode === 'sandbox' && this.state.devEnemyAggression !== true);
      if (targetX === null && b.artilleryAutoFire !== false && artilleryAggressionOn) {
        let bestScore = Infinity;
        for (const hb of allBuildings) {
          if (!areTeamsHostile(myTeam, hb.teamId ?? 'player')) continue;
          const hc = getBuildingCenterWorld(hb.type, hb.gx, hb.gz, hb.dir);
          const dist = Math.hypot(hc.cx - center.cx, hc.cz - center.cz);
          if (dist < ARTILLERY_MIN_RANGE_M || dist > ARTILLERY_MAX_RANGE_M) continue;
          const spotted = dist <= 220 || isPointInRadarCoverage(this.state, hc.cx, hc.cz, myTeam);
          if (!spotted) continue;
          const priorityBonus =
            hb.type === 'uesc_node_extractor' || hb.type === 'turret_kinetic' || hb.type === 'turret_rail'
              ? -90
              : hb.type === 'uesc_power_relay'
                ? -60
                : hb.type === 'uesc_command_core'
                  ? -40
                  : 0;
          const score = dist + priorityBonus;
          if (score < bestScore) {
            bestScore = score;
            targetX = hc.cx;
            targetZ = hc.cz;
          }
        }

        if (targetX === null) {
          let bestUnitDist = Infinity;
          for (const u of allUnits) {
            if (!areTeamsHostile(myTeam, getUnitTeam(u))) continue;
            const dist = Math.hypot(u.x - center.cx, u.z - center.cz);
            if (dist < ARTILLERY_MIN_RANGE_M || dist > ARTILLERY_MAX_RANGE_M) continue;
            const spotted = dist <= 180 || isPointInRadarCoverage(this.state, u.x, u.z, myTeam);
            if (!spotted) continue;
            if (dist < bestUnitDist) {
              bestUnitDist = dist;
              targetX = u.x;
              targetZ = u.z;
            }
          }
        }
      }

      if (targetX === null || targetZ === null) continue;
      b.turretHasTarget = true;

      // Smoothly slew rotating 155mm howitzer cupola & elevate barrel toward directed target before releasing shell!
      const desiredYaw = Math.atan2(targetX - center.cx, targetZ - center.cz);
      const targetDist = Math.hypot(targetX - center.cx, targetZ - center.cz);
      const desiredPitch = computeArtilleryBallisticPitch(targetDist);

      const curYaw = b.turretYaw ?? (Math.PI - b.dir * (Math.PI / 2));
      let yawErr = desiredYaw - curYaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;
      const maxYawStep = ARTILLERY_SLEW_SPEED_RAD_S * dt;
      const nextYaw = Math.abs(yawErr) <= maxYawStep ? desiredYaw : curYaw + Math.sign(yawErr) * maxYawStep;
      b.turretYaw = nextYaw;

      const curPitch = b.artilleryPitch ?? ARTILLERY_DEFAULT_PITCH_RAD;
      const pitchErr = desiredPitch - curPitch;
      const maxPitchStep = ARTILLERY_PITCH_SPEED_RAD_S * dt;
      const nextPitch =
        Math.abs(pitchErr) <= maxPitchStep ? desiredPitch : curPitch + Math.sign(pitchErr) * maxPitchStep;
      b.artilleryPitch = nextPitch;

      const remainingYawErr = Math.abs(yawErr) <= maxYawStep ? 0 : Math.abs(yawErr) - maxYawStep;
      const remainingPitchErr = Math.abs(pitchErr) <= maxPitchStep ? 0 : Math.abs(pitchErr) - maxPitchStep;

      if (
        remainingYawErr <= ARTILLERY_AIM_TOLERANCE_RAD &&
        remainingPitchErr <= ARTILLERY_AIM_TOLERANCE_RAD &&
        (b.turretCooldown ?? 0) <= 0
      ) {
        b.turretCooldown = shellProf.reloadSec;
        this.removeItem(b.inputs, shellProf.itemId, 1);
        b.turretLastShotTick = this.state.tick;
        b.turretLastAmmo = shellProf.itemId;
        b.artilleryShotsFired = (b.artilleryShotsFired ?? 0) + 1;

        if (isManualMission) {
          const nextRem = Math.max(0, (b.artillerySalvoRemaining ?? 1) - 1);
          b.artillerySalvoRemaining = nextRem;
          if (nextRem <= 0) {
            b.artilleryTargetX = undefined;
            b.artilleryTargetZ = undefined;
          }
        }

        // Deterministic slight ballistic dispersion so salvos bracket the target area naturally
        const seed = Math.sin(this.state.tick * 17.31 + b.gx * 5.7 + b.gz * 3.1) * 43758.5453;
        const frac1 = seed - Math.floor(seed);
        const frac2 = (seed * 1.61803) - Math.floor(seed * 1.61803);
        const scatterAngle = frac1 * Math.PI * 2;
        const scatterRadius = frac2 * 2.8;
        const impactX = Math.max(
          -WORLD_PLAYABLE_RADIUS + 14,
          Math.min(WORLD_PLAYABLE_RADIUS - 14, targetX + Math.cos(scatterAngle) * scatterRadius)
        );
        const impactZ = Math.max(
          -WORLD_PLAYABLE_RADIUS + 14,
          Math.min(WORLD_PLAYABLE_RADIUS - 14, targetZ + Math.sin(scatterAngle) * scatterRadius)
        );
        const impactY = getTerrainHeight(impactX, impactZ);
        const muzzle = computeArtilleryMuzzleWorldPos(center.cx, baseY, center.cz, nextYaw, nextPitch);
        const dist = Math.hypot(impactX - muzzle.x, impactZ - muzzle.z);
        const flightDurationSec = Math.max(2.6, Math.min(7.2, dist / 62));
        const peakHeightM = Math.max(muzzle.y, impactY) + Math.max(42, Math.min(135, dist * 0.34));

        const shellEntity: ArtilleryShellEntity = {
          id: `shell_${this.state.nextEntityId++}`,
          teamId: myTeam,
          ammoItemId: shellProf.itemId,
          startX: muzzle.x,
          startY: muzzle.y,
          startZ: muzzle.z,
          targetX: impactX,
          targetY: impactY,
          targetZ: impactZ,
          peakHeightM,
          elapsedSec: 0,
          flightDurationSec,
          x: muzzle.x,
          y: muzzle.y,
          z: muzzle.z,
          splashRadius: shellProf.splashRadiusM,
          unitDamage: shellProf.unitDamage,
          buildingDamage: shellProf.buildingDamage,
          empDurationSec: shellProf.empDurationSec,
          interceptHp: CIWS_SHELL_INTERCEPT_HP,
          color: shellProf.arcColor,
        };
        this.state.artilleryShells.push(shellEntity);
      }
    }
  }

  private tickArtilleryShells(dt: number): void {
    const shells = this.state.artilleryShells;
    if (!Array.isArray(shells) || shells.length === 0) return;

    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.elapsedSec += dt;
      const u = Math.min(1, s.elapsedSec / Math.max(0.1, s.flightDurationSec));
      const arcLift = Math.max(24, s.peakHeightM - Math.max(s.startY, s.targetY));
      s.x = s.startX + (s.targetX - s.startX) * u;
      s.z = s.startZ + (s.targetZ - s.startZ) * u;
      s.y = s.startY + (s.targetY - s.startY) * u + 4 * arcLift * u * (1 - u);

      // SG-01 Shield Dome interception against incoming hostile artillery shells
      if (s.elapsedSec > 0.25) {
        const shieldHit = this.checkProjectileShieldDomeHit(
          s.teamId,
          s.x,
          s.y,
          s.z,
          Math.round(s.buildingDamage * (s.empDurationSec ? 1.5 : 0.85)),
          false
        );
        if (shieldHit) {
          if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
          this.state.explosions.push({
            id: `exp_${this.state.nextEntityId++}`,
            x: shieldHit.hitX,
            y: shieldHit.hitY,
            z: shieldHit.hitZ,
            radius: 4.8,
            createdTick: this.state.tick,
            color: '#18d8c0',
          });
          shells.splice(i, 1);
          continue;
        }
      }

      if (s.elapsedSec >= s.flightDurationSec) {
        this.detonateArtilleryShell(s);
        shells.splice(i, 1);
      }
    }
  }

  private detonateArtilleryShell(s: ArtilleryShellEntity): void {
    if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
    this.state.explosions.push({
      id: `exp_${this.state.nextEntityId++}`,
      x: s.targetX,
      y: s.targetY + 0.85,
      z: s.targetZ,
      radius: s.empDurationSec && s.empDurationSec > 0 ? s.splashRadius : Math.max(6.5, s.splashRadius * 0.72),
      createdTick: this.state.tick,
      color: s.color,
      kind: s.empDurationSec && s.empDurationSec > 0 ? 'emp' : 'standard',
    });

    const rad = s.splashRadius;

    // 1. Splash damage (+ EMP stun) against hostile combat units
    for (const [eid, e] of Object.entries(this.state.enemies)) {
      if (!areTeamsHostile(s.teamId, getUnitTeam(e))) continue;
      const d = Math.hypot(e.x - s.targetX, e.z - s.targetZ);
      if (d > rad) continue;
      const falloff = Math.max(0.4, 1 - (d / rad) * 0.6);
      const dmg = Math.round(s.unitDamage * falloff);
      this.applyDamageToUnit(e, dmg, {
        sourceX: s.targetX,
        sourceZ: s.targetZ,
        isEmpOrStun: Boolean(s.empDurationSec && s.empDurationSec > 0),
      });
      e.hitFlash = 0.28;
      e.perception = 1.0;
      e.alertState = 'combat';
      if (s.empDurationSec && s.empDurationSec > 0) {
        e.stunTimer = Math.max(e.stunTimer ?? 0, s.empDurationSec);
      }
      if (e.hp <= 0) {
        delete this.state.enemies[eid];
      }
    }

    // 2. Splash demolition (+ EMP disable & glitch on ALL electronically enabled machines in radius)
    let anyArtilleryBuildingDestroyed = false;
    let anyArtilleryEmpApplied = false;
    let artillerySecondaryPops = 0;
    for (const [bKey, b] of Object.entries(this.state.buildings)) {
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const d = Math.hypot(c.cx - s.targetX, c.cz - s.targetZ);
      if (d > rad + 2.5) continue;
      if (s.empDurationSec && s.empDurationSec > 0 && isElectronicallyEnabledBuilding(b.type)) {
        b.empDisabledSec = Math.max(b.empDisabledSec ?? 0, s.empDurationSec);
        b.turretCooldown = Math.max(b.turretCooldown ?? 0, s.empDurationSec);
        anyArtilleryEmpApplied = true;
      }
      if (!areTeamsHostile(s.teamId, b.teamId ?? 'player')) continue;
      const falloff = Math.max(0.45, 1 - (d / (rad + 2.5)) * 0.55);
      if (
        this.damageBuilding(bKey, Math.round(s.buildingDamage * falloff), {
          deferPowerSolve: true,
          suppressExplosionVfx: artillerySecondaryPops >= 3,
        })
      ) {
        anyArtilleryBuildingDestroyed = true;
        artillerySecondaryPops++;
      }
    }
    if (anyArtilleryEmpApplied && !anyArtilleryBuildingDestroyed) {
      this.solvePowerGrids(0);
    }

    // 3. Splash demolition against hostile modular structures
    for (const [sKey, st] of Object.entries(this.state.structures)) {
      if (!areTeamsHostile(s.teamId, st.teamId ?? 'player')) continue;
      const c = getStructureWorldCenter(st.gx, st.gz);
      const d = Math.hypot(c.cx - s.targetX, c.cz - s.targetZ);
      if (d > rad + 2.0) continue;
      const falloff = Math.max(0.45, 1 - (d / (rad + 2.0)) * 0.55);
      if (
        this.damageStructure(sKey, Math.round(s.buildingDamage * falloff), {
          suppressExplosionVfx: artillerySecondaryPops >= 3,
        })
      ) {
        artillerySecondaryPops++;
      }
    }
    if (anyArtilleryBuildingDestroyed) {
      this.solvePowerGrids(0);
    }

    // 4. Splash damage against hostile players (PvP-ready!)
    for (const p of Object.values(this.state.players)) {
      if (!areTeamsHostile(s.teamId, p.teamId ?? 'player')) continue;
      const d = Math.hypot(p.x - s.targetX, p.z - s.targetZ);
      if (d > rad) continue;
      const falloff = Math.max(0.35, 1 - (d / rad) * 0.65);
      this.damagePlayer(p, Math.round(65 * falloff));
    }
  }

  private tickMissileSilo(b: BuildingEntity, dt: number): void {
    if (b.missileReady) return;
    if (b.powerStatus !== 'powered' || (b.empDisabledSec ?? 0) > 0) return;

    const wh = b.missileWarheadType ?? 'he';
    const spec = MISSILE_WARHEAD_SPECS[wh];
    const hasFuel = getMissileSiloFuelM3(b) >= MISSILE_FUEL_REQUIRED_M3 - 0.01;
    const hasParts = spec.ingredients.every((ing) => (b.inputs[ing.item] ?? 0) >= ing.amount);

    if (!hasFuel || !hasParts) {
      b.craftProgress = Math.min(b.craftProgress, MISSILE_PREP_TIME_SEC * 0.99);
      return;
    }

    b.craftProgress += dt;
    if (b.craftProgress >= MISSILE_PREP_TIME_SEC) {
      b.craftProgress = MISSILE_PREP_TIME_SEC;
      b.missileReady = true;
    }
  }

  /**
   * Point-Defense Interceptor (CIWS-01):
   * - Standalone (no friendly RD-01 Radar): engages clear line-of-sight aerial threats within 85m (local optical track 105m).
   * - Radar-Linked (active friendly RD-01 Tactical Radar Tower): radar detects incoming missiles & shells up to 320m away,
   *   extending CIWS engagement range to 155m (clear LOS still required to fire, radar pre-tracks up to 230m) AND providing
   *   Smart Fire-Control target de-confliction so multiple radar-linked CIWS turrets split across separate incoming projectiles!
   */
  private tickPointDefense(dt: number): void {
    const shells = this.state.artilleryShells ?? [];
    const missiles = this.state.strategicMissiles ?? [];

    const radarsByTeam: Record<TeamId, ReturnType<typeof getActiveRadarTowers>> = {
      player: getActiveRadarTowers(this.state, 'player'),
      uesc: getActiveRadarTowers(this.state, 'uesc'),
    };
    const isThreatRadarDetected = (teamId: TeamId, x: number, z: number): boolean => {
      const towers = radarsByTeam[teamId];
      for (const r of towers) {
        if (Math.hypot(x - r.cx, z - r.cz) <= RADAR_AERIAL_DETECT_RANGE_M) return true;
      }
      return false;
    };

    // Track how many radar-linked friendly CIWS turrets are already assigned to each threat ID this tick
    const assignedCountsByTeam: Record<TeamId, Map<string, number>> = {
      player: new Map<string, number>(),
      uesc: new Map<string, number>(),
    };

    // Collect all CIWS-01 turrets; process turrets with an active sticky lock first so radar de-confliction is stable across ticks
    const ciwsList: BuildingEntity[] = [];
    for (const b of Object.values(this.state.buildings)) {
      if (b.type === 'point_defense') ciwsList.push(b);
    }
    ciwsList.sort((a, b) => {
      const aHasLock = a.ciwsTargetId ? 0 : 1;
      const bHasLock = b.ciwsTargetId ? 0 : 1;
      if (aHasLock !== bHasLock) return aHasLock - bHasLock;
      return a.id.localeCompare(b.id);
    });

    interface AerialCandidate {
      kind: 'missile' | 'shell';
      id: string;
      x: number;
      y: number;
      z: number;
      dist: number;
      radarDetected: boolean;
      inFireRange: boolean;
      hasLos: boolean;
    }

    for (const b of ciwsList) {
      if ((b.turretCooldown ?? 0) > 0) {
        b.turretCooldown = Math.max(0, (b.turretCooldown ?? 0) - dt);
      }
      if ((b.ciwsTargetSwitchDelaySec ?? 0) > 0) {
        b.ciwsTargetSwitchDelaySec = Math.max(0, (b.ciwsTargetSwitchDelaySec ?? 0) - dt);
      }
      const myTeam = b.teamId ?? 'player';
      const radarLinked = radarsByTeam[myTeam].length > 0;
      b.ciwsRadarLinked = radarLinked;

      if (b.powerStatus !== 'powered' || (b.empDisabledSec ?? 0) > 0) {
        b.ciwsActiveTargetX = undefined;
        b.ciwsActiveTargetY = undefined;
        b.ciwsActiveTargetZ = undefined;
        b.ciwsEngaging = false;
        b.ciwsTargetId = undefined;
        b.ciwsTargetSwitchDelaySec = 0;
        continue;
      }
      const ammo = getActiveCiwsAmmoProfile(b);
      if (!ammo || (shells.length === 0 && missiles.length === 0)) {
        b.ciwsActiveTargetX = undefined;
        b.ciwsActiveTargetY = undefined;
        b.ciwsActiveTargetZ = undefined;
        b.ciwsEngaging = false;
        b.ciwsTargetId = undefined;
        continue;
      }

      const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const trunnionY = Math.max(getTerrainHeight(center.cx, center.cz), getBuildingBaseY(this.state, b)) + 2.28;
      const losOriginY = trunnionY + 0.65;
      const prevTargetId = b.ciwsTargetId;
      const teamAssigned = assignedCountsByTeam[myTeam];

      const checkClearLos = (tx: number, ty: number, tz: number): boolean =>
        raycastCombatObstacles(this.state, center.cx, losOriginY, center.cz, tx, ty, tz, {
          ignoreGlass: false,
          ignoreBuildingId: b.id,
        }) === null;

      // 1. Gather all valid engageable & trackable hostile threats for this CIWS turret
      const engageCandidates: AerialCandidate[] = [];
      const trackCandidates: AerialCandidate[] = [];

      for (const m of missiles) {
        if (!areTeamsHostile(myTeam, m.teamId)) continue;
        const prep = m.launchPrepSec ?? 0;
        const u = (m.elapsedSec - prep) / Math.max(0.1, m.flightDurationSec);
        if (u < 0.08) continue;
        const d = Math.hypot(m.x - center.cx, m.z - center.cz);
        const radarDet = radarLinked && isThreatRadarDetected(myTeam, m.x, m.z);
        const maxTrack = radarDet ? CIWS_RADAR_TRACK_RANGE_M : CIWS_SOLO_TRACK_RANGE_M;
        if (d > maxTrack) continue;

        const maxFire = radarDet ? CIWS_RADAR_RANGE_M : CIWS_RANGE_M;
        const minFireU = radarDet ? 0.14 : 0.35;
        const canCheckFire = d <= maxFire && u >= minFireU;
        const hasLos = checkClearLos(m.x, m.y, m.z);

        // Standalone CIWS requires clear LOS even to detect/track; Radar-linked CIWS can pre-track radar-detected threats before cresting LOS
        if (!radarDet && !hasLos) continue;

        const cand: AerialCandidate = {
          kind: 'missile',
          id: m.id,
          x: m.x,
          y: m.y,
          z: m.z,
          dist: d,
          radarDetected: radarDet,
          inFireRange: canCheckFire && hasLos,
          hasLos,
        };
        if (cand.inFireRange) {
          engageCandidates.push(cand);
        } else {
          trackCandidates.push(cand);
        }
      }

      for (const sh of shells) {
        if (!areTeamsHostile(myTeam, sh.teamId)) continue;
        const u = sh.elapsedSec / Math.max(0.1, sh.flightDurationSec);
        if (u < 0.08) continue;
        const d = Math.hypot(sh.x - center.cx, sh.z - center.cz);
        const radarDet = radarLinked && isThreatRadarDetected(myTeam, sh.x, sh.z);
        const maxTrack = radarDet ? CIWS_RADAR_TRACK_RANGE_M : CIWS_SOLO_TRACK_RANGE_M;
        if (d > maxTrack) continue;

        const maxFire = radarDet ? CIWS_RADAR_RANGE_M : CIWS_RANGE_M;
        const minFireU = radarDet ? 0.15 : 0.4;
        const canCheckFire = d <= maxFire && u >= minFireU;
        const hasLos = checkClearLos(sh.x, sh.y, sh.z);

        if (!radarDet && !hasLos) continue;

        const cand: AerialCandidate = {
          kind: 'shell',
          id: sh.id,
          x: sh.x,
          y: sh.y,
          z: sh.z,
          dist: d,
          radarDetected: radarDet,
          inFireRange: canCheckFire && hasLos,
          hasLos,
        };
        if (cand.inFireRange) {
          engageCandidates.push(cand);
        } else {
          trackCandidates.push(cand);
        }
      }

      // 2. Smart Target Selection:
      //    - Prioritize Strategic Missiles over Artillery Shells.
      //    - If Radar-Linked (Smart Fire-Control): prefer UNENGAGED threats (lowest assigned count) so a second CIWS
      //      automatically splits onto a second projectile when available, instead of wasting fire on the same target!
      //    - Keep sticky focus-fire commitment on prevTargetId unless a higher-priority threat appears OR Radar Smart Control
      //      sees prevTargetId is already covered by another friendly CIWS while an unassigned threat is available.
      const pickBest = (list: AerialCandidate[]): AerialCandidate | null => {
        if (list.length === 0) return null;
        const missilesInList = list.filter((c) => c.kind === 'missile');
        const pool = missilesInList.length > 0 ? missilesInList : list;

        const sticky = prevTargetId ? pool.find((c) => c.id === prevTargetId) : undefined;
        if (sticky) {
          if (!radarLinked) {
            return sticky;
          }
          const stickyAssigned = teamAssigned.get(sticky.id) ?? 0;
          const hasUnassignedAlternative = pool.some(
            (c) => c.id !== sticky.id && c.radarDetected && (teamAssigned.get(c.id) ?? 0) === 0
          );
          if (stickyAssigned === 0 || !hasUnassignedAlternative) {
            return sticky;
          }
        }

        let best = pool[0];
        let bestAssigned = radarLinked && best.radarDetected ? (teamAssigned.get(best.id) ?? 0) : 0;
        for (let i = 1; i < pool.length; i++) {
          const c = pool[i];
          const cAssigned = radarLinked && c.radarDetected ? (teamAssigned.get(c.id) ?? 0) : 0;
          if (radarLinked && cAssigned !== bestAssigned) {
            if (cAssigned < bestAssigned) {
              best = c;
              bestAssigned = cAssigned;
            }
          } else if (c.dist < best.dist) {
            best = c;
            bestAssigned = cAssigned;
          }
        }
        return best;
      };

      const chosen = pickBest(engageCandidates) ?? pickBest(trackCandidates);

      if (!chosen) {
        b.ciwsActiveTargetX = undefined;
        b.ciwsActiveTargetY = undefined;
        b.ciwsActiveTargetZ = undefined;
        b.ciwsEngaging = false;
        b.ciwsTargetId = undefined;
        continue;
      }

      // Register this CIWS turret's target assignment in the team's Radar Smart Fire-Control map
      if (radarLinked && chosen.radarDetected) {
        teamAssigned.set(chosen.id, (teamAssigned.get(chosen.id) ?? 0) + 1);
      }

      // Apply radar re-acquisition delay whenever switching from a previous target to a different target!
      if (prevTargetId !== undefined && prevTargetId !== chosen.id) {
        b.ciwsTargetSwitchDelaySec = Math.max(b.ciwsTargetSwitchDelaySec ?? 0, CIWS_TARGET_SWITCH_DELAY_SEC);
      }
      b.ciwsTargetId = chosen.id;

      const switchingTarget = (b.ciwsTargetSwitchDelaySec ?? 0) > 0;
      const engaging = chosen.inFireRange && !switchingTarget;

      const horizDist = Math.hypot(chosen.x - center.cx, chosen.z - center.cz);
      b.turretYaw = Math.atan2(chosen.x - center.cx, chosen.z - center.cz);
      b.turretPitch = Math.max(-1.38, Math.min(0.18, -Math.atan2(chosen.y - trunnionY, Math.max(0.5, horizDist))));
      b.ciwsActiveTargetX = chosen.x;
      b.ciwsActiveTargetY = chosen.y;
      b.ciwsActiveTargetZ = chosen.z;
      b.ciwsEngaging = engaging;

      if (!engaging) continue;

      if ((b.turretCooldown ?? 0) <= 0) {
        b.turretCooldown = ammo.fireIntervalSec;
        this.removeItem(b.inputs, ammo.itemId, 1);
        b.turretLastShotTick = this.state.tick;
        b.turretShotTargetX = chosen.x;
        b.turretShotTargetY = chosen.y;
        b.turretShotTargetZ = chosen.z;
        b.turretLastAmmo = ammo.itemId;

        if (chosen.kind === 'missile') {
          const mIdx = missiles.findIndex((m) => m.id === chosen.id);
          if (mIdx >= 0) {
            const m = missiles[mIdx];
            m.interceptHp -= ammo.damage;
            if (m.interceptHp <= 0) {
              if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
              this.state.explosions.push({
                id: `exp_${this.state.nextEntityId++}`,
                x: m.x,
                y: m.y,
                z: m.z,
                radius: 5.5,
                createdTick: this.state.tick,
                color: '#38bdf8',
              });
              missiles.splice(mIdx, 1);
              b.ciwsIntercepts = (b.ciwsIntercepts ?? 0) + 1;
              b.turretKills = (b.turretKills ?? 0) + 1;
              // Impose target-switch lock delay before slewing and opening fire on the next threat
              b.ciwsTargetSwitchDelaySec = CIWS_TARGET_SWITCH_DELAY_SEC;
            }
          }
        } else {
          const sIdx = shells.findIndex((sh) => sh.id === chosen.id);
          if (sIdx >= 0) {
            const sh = shells[sIdx];
            sh.interceptHp = (sh.interceptHp ?? CIWS_SHELL_INTERCEPT_HP) - ammo.damage;
            if (sh.interceptHp <= 0) {
              if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
              this.state.explosions.push({
                id: `exp_${this.state.nextEntityId++}`,
                x: sh.x,
                y: sh.y,
                z: sh.z,
                radius: 3.5,
                createdTick: this.state.tick,
                color: '#38bdf8',
              });
              shells.splice(sIdx, 1);
              b.ciwsIntercepts = (b.ciwsIntercepts ?? 0) + 1;
              b.turretKills = (b.turretKills ?? 0) + 1;
              // Impose target-switch lock delay before slewing and opening fire on the next threat
              b.ciwsTargetSwitchDelaySec = CIWS_TARGET_SWITCH_DELAY_SEC;
            }
          }
        }
      }
    }
  }

  private tickStrategicMissiles(dt: number): void {
    const missiles = this.state.strategicMissiles;
    if (!Array.isArray(missiles) || missiles.length === 0) return;

    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.elapsedSec += dt;
      const prep = m.launchPrepSec ?? 0;
      const pose = evaluateStrategicMissileArc(m, m.elapsedSec);
      m.x = pose.x;
      m.y = pose.y;
      m.z = pose.z;

      // SG-01 Shield Dome interception against incoming hostile strategic missiles during flight/descent
      if (pose.phase === 'flight' && pose.flightU > 0.15) {
        const impactDmg = m.warheadType === 'emp' ? 1800 : m.buildingDamage;
        const shieldHit = this.checkProjectileShieldDomeHit(
          m.teamId,
          m.x,
          m.y,
          m.z,
          impactDmg,
          m.warheadType === 'emp'
        );
        if (shieldHit) {
          if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
          if (!shieldHit.shattered) {
            // Dome completely vaporized the strategic missile on its outer shell!
            this.state.explosions.push({
              id: `exp_${this.state.nextEntityId++}`,
              x: shieldHit.hitX,
              y: shieldHit.hitY,
              z: shieldHit.hitZ,
              radius: 12.5,
              createdTick: this.state.tick,
              color: '#18d8c0',
            });
            missiles.splice(i, 1);
            continue;
          } else {
            // Dome shattered under overwhelming warhead energy but dampened residual yield
            const dampen = Math.max(0.35, 1 - shieldHit.absorbed / Math.max(1, impactDmg));
            m.unitDamage = Math.round(m.unitDamage * dampen);
            m.buildingDamage = Math.round(m.buildingDamage * dampen);
          }
        }
      }

      // Mid-flight MIRV Cluster Stage Separation: halfway along trajectory, carrier breaks apart into 4 independent precision submunitions!
      if (
        !m.isSubmunition &&
        m.subTargets &&
        m.subTargets.length > 0 &&
        pose.phase === 'flight' &&
        pose.flightU >= (m.splitFlightU ?? CLUSTER_SPLIT_FLIGHT_U)
      ) {
        if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
        this.state.explosions.push({
          id: `exp_${this.state.nextEntityId++}`,
          x: m.x,
          y: m.y,
          z: m.z,
          radius: 7.5,
          createdTick: this.state.tick,
          color: '#fb923c',
          kind: 'standard',
        });

        const remDur = Math.max(1.8, m.flightDurationSec * (1 - pose.flightU));
        const subInterceptHp = Math.max(3, Math.round(CIWS_MISSILE_INTERCEPT_HP * 0.45));
        const count = m.subTargets.length;
        for (let si = 0; si < count; si++) {
          const st = m.subTargets[si];
          const stY = getTerrainHeight(st.x, st.z);
          // Compute radial peel-out fan vector so all 4 submunitions visibly burst apart from the carrier bus before diving!
          const ang = (si / Math.max(1, count)) * Math.PI * 2 + Math.PI * 0.25;
          const dxT = st.x - m.targetX;
          const dzT = st.z - m.targetZ;
          const dLen = Math.hypot(dxT, dzT);
          const fanMag = 14.0;
          const fanX = dLen > 2 ? (dxT / dLen) * fanMag * 0.65 + Math.cos(ang) * fanMag * 0.45 : Math.cos(ang) * fanMag;
          const fanZ = dLen > 2 ? (dzT / dLen) * fanMag * 0.65 + Math.sin(ang) * fanMag * 0.45 : Math.sin(ang) * fanMag;

          missiles.push({
            id: `mirv_${this.state.nextEntityId++}`,
            teamId: m.teamId,
            warheadType: m.warheadType,
            startX: m.x,
            startY: m.y,
            startZ: m.z,
            targetX: st.x,
            targetY: stY,
            targetZ: st.z,
            peakHeightM: m.y + 12 + (si % 2) * 5,
            elapsedSec: 0,
            launchPrepSec: 0,
            flightDurationSec: remDur * (0.9 + si * 0.065),
            x: m.x,
            y: m.y,
            z: m.z,
            splashRadius: CLUSTER_SUBMUNITION_SPLASH_M,
            unitDamage: m.unitDamage,
            buildingDamage: m.buildingDamage,
            interceptHp: subInterceptHp,
            color: m.color,
            isSubmunition: true,
            submunitionIndex: si,
            fanX,
            fanZ,
          });
        }
        missiles.splice(i, 1);
        continue;
      }

      if (m.elapsedSec >= prep + m.flightDurationSec) {
        this.detonateStrategicMissile(m);
        missiles.splice(i, 1);
      }
    }
  }

  private tickShieldGenerator(b: BuildingEntity, dt: number): void {
    const targetR = clampShieldRadiusM(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M);
    const maxHp = computeShieldMaxHp(targetR);
    b.shieldRadiusM = targetR;
    b.shieldMaxHp = maxHp;
    if (b.shieldHp === undefined) b.shieldHp = maxHp;

    const online = b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0;
    if (!online) {
      const retractRate = Math.max(24, targetR * 1.4);
      b.shieldCurrentRadiusM = Math.max(0, (b.shieldCurrentRadiusM ?? 0) - retractRate * dt);
      b.shieldHp = Math.max(0, (b.shieldHp ?? 0) - maxHp * 0.25 * dt);
      return;
    }

    if ((b.shieldRebootSec ?? 0) > 0) {
      b.shieldRebootSec = Math.max(0, (b.shieldRebootSec ?? 0) - dt);
      b.shieldCurrentRadiusM = Math.max(0, (b.shieldCurrentRadiusM ?? 0) - Math.max(28, targetR * 1.8) * dt);
      if (b.shieldRebootSec <= 0) {
        b.shieldHp = Math.round(maxHp * 0.35);
      }
      return;
    }

    if ((b.shieldHp ?? 0) <= 0) {
      b.shieldHp = 0;
      b.shieldRebootSec = SHIELD_REBOOT_DURATION_SEC;
      return;
    }

    // Smoothly expand or contract active dome toward target configured radius
    const curR = b.shieldCurrentRadiusM ?? 0;
    const diff = targetR - curR;
    if (Math.abs(diff) <= 0.05) {
      b.shieldCurrentRadiusM = targetR;
    } else {
      const step = Math.max(18, Math.abs(diff) * 2.6) * dt;
      b.shieldCurrentRadiusM = curR + Math.sign(diff) * Math.min(Math.abs(diff), step);
    }

    // Capacitor recharge (8%/s out of combat, 1.5%/s under active fire)
    if ((b.shieldHp ?? 0) < maxHp) {
      const ticksSinceHit = this.state.tick - (b.shieldLastHitTick ?? -9999);
      const rate = ticksSinceHit >= 60 ? 0.08 : 0.015;
      b.shieldHp = Math.min(maxHp, (b.shieldHp ?? 0) + maxHp * rate * dt);
    }
  }

  private absorbShieldDamage(
    b: BuildingEntity,
    dmg: number,
    hitX: number,
    hitY: number,
    hitZ: number,
    empCollapse: boolean
  ): { absorbed: number; shattered: boolean } {
    const curHp = Math.max(0, b.shieldHp ?? 0);
    const absorbed = Math.min(curHp, Math.max(0, dmg));
    b.shieldHp = Math.max(0, curHp - dmg);
    b.shieldLastHitTick = this.state.tick;
    b.shieldHitX = hitX;
    b.shieldHitY = hitY;
    b.shieldHitZ = hitZ;
    b.shieldBlockedCount = (b.shieldBlockedCount ?? 0) + 1;

    if (empCollapse || b.shieldHp <= 0) {
      b.shieldHp = 0;
      b.shieldRebootSec = SHIELD_REBOOT_DURATION_SEC;
      b.shieldCurrentRadiusM = 0;
      if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
      this.state.explosions.push({
        id: `exp_${this.state.nextEntityId++}`,
        x: hitX,
        y: hitY,
        z: hitZ,
        radius: 9.5,
        createdTick: this.state.tick,
        color: '#18d8c0',
      });
      return { absorbed, shattered: true };
    }
    return { absorbed, shattered: false };
  }

  private interceptRangedAttackWithShield(
    attackerTeam: TeamId,
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endY: number,
    endZ: number,
    damage: number
  ): { hitX: number; hitY: number; hitZ: number } | null {
    const shields = getActiveShieldGenerators(this.state);
    if (shields.length === 0) return null;

    const dx = endX - startX;
    const dy = endY - startY;
    const dz = endZ - startZ;
    const segLenSq = dx * dx + dy * dy + dz * dz;
    if (segLenSq < 1e-6) return null;

    let bestT = Infinity;
    let bestHit: { shield: BuildingEntity; hitX: number; hitY: number; hitZ: number } | null = null;

    for (const sg of shields) {
      if (!sg.active) continue;
      if (!areTeamsHostile(attackerTeam, sg.teamId)) continue;
      const baseY = getFactorySurfaceInfo(this.state, sg.building.gx, sg.building.gz).centerY;
      const r = sg.currentRadiusM;
      const ox = startX - sg.cx;
      const oy = startY - baseY;
      const oz = startZ - sg.cz;
      const startDistSq = ox * ox + oy * oy + oz * oz;
      // Shots originating from inside the dome can hit targets inside; outer shell blocks external fire!
      if (startDistSq <= r * r) continue;

      const bCoeff = 2 * (ox * dx + oy * dy + oz * dz);
      const cCoeff = startDistSq - r * r;
      const disc = bCoeff * bCoeff - 4 * segLenSq * cCoeff;
      if (disc < 0) continue;

      const t = (-bCoeff - Math.sqrt(disc)) / (2 * segLenSq);
      if (t >= 0 && t <= 1 && t < bestT) {
        const hx = startX + dx * t;
        const hy = startY + dy * t;
        const hz = startZ + dz * t;
        if (hy >= baseY - r * 0.92) {
          bestT = t;
          bestHit = { shield: sg.building, hitX: hx, hitY: hy, hitZ: hz };
        }
      }
    }

    if (!bestHit) return null;
    this.absorbShieldDamage(bestHit.shield, damage, bestHit.hitX, bestHit.hitY, bestHit.hitZ, false);
    return { hitX: bestHit.hitX, hitY: bestHit.hitY, hitZ: bestHit.hitZ };
  }

  private checkProjectileShieldDomeHit(
    attackerTeam: TeamId,
    px: number,
    py: number,
    pz: number,
    damage: number,
    empCollapse: boolean
  ): { hitX: number; hitY: number; hitZ: number; absorbed: number; shattered: boolean } | null {
    const shields = getActiveShieldGenerators(this.state);
    for (const sg of shields) {
      if (!sg.active) continue;
      if (!areTeamsHostile(attackerTeam, sg.teamId)) continue;
      const baseY = getFactorySurfaceInfo(this.state, sg.building.gx, sg.building.gz).centerY;
      if (py < baseY - sg.currentRadiusM * 0.92) continue;
      const rx = px - sg.cx;
      const ry = py - baseY;
      const rz = pz - sg.cz;
      const dist = Math.hypot(rx, ry, rz);
      if (dist <= sg.currentRadiusM) {
        const inv = dist > 1e-4 ? sg.currentRadiusM / dist : 1;
        const hitX = sg.cx + rx * inv;
        const hitY = baseY + ry * inv;
        const hitZ = sg.cz + rz * inv;
        const res = this.absorbShieldDamage(sg.building, damage, hitX, hitY, hitZ, empCollapse);
        return { hitX, hitY, hitZ, absorbed: res.absorbed, shattered: res.shattered };
      }
    }
    return null;
  }

  private detonateStrategicMissile(m: StrategicMissileEntity): void {
    if (!Array.isArray(this.state.explosions)) this.state.explosions = [];
    this.state.explosions.push({
      id: `exp_${this.state.nextEntityId++}`,
      x: m.targetX,
      y: m.targetY + 1.4,
      z: m.targetZ,
      radius: m.warheadType === 'emp'
        ? m.splashRadius
        : m.isSubmunition
          ? Math.max(9.5, m.splashRadius * 0.95)
          : Math.max(14, m.splashRadius * 0.65),
      createdTick: this.state.tick,
      color: m.color,
      kind: m.warheadType === 'fission' ? 'fission' : m.warheadType === 'emp' ? 'emp' : 'standard',
    });

    const rad = m.splashRadius;

    // 1. Massive strategic blast against hostile combat units (+ EMP paralysis)
    for (const [eid, e] of Object.entries(this.state.enemies)) {
      if (!areTeamsHostile(m.teamId, getUnitTeam(e))) continue;
      const d = Math.hypot(e.x - m.targetX, e.z - m.targetZ);
      if (d > rad) continue;
      const falloff = Math.max(0.4, 1 - (d / rad) * 0.6);
      this.applyDamageToUnit(e, Math.round(m.unitDamage * falloff), {
        sourceX: m.targetX,
        sourceZ: m.targetZ,
        isEmpOrStun: Boolean(m.empDurationSec && m.empDurationSec > 0),
      });
      e.hitFlash = 0.35;
      e.perception = 1.0;
      e.alertState = 'combat';
      if (m.empDurationSec && m.empDurationSec > 0) {
        e.stunTimer = Math.max(e.stunTimer ?? 0, Math.min(20, m.empDurationSec));
      }
      if (e.hp <= 0) {
        delete this.state.enemies[eid];
      }
    }

    // 2. Strategic demolition (+ 45s EMP shutdown & glitch on ALL electronically enabled machines in AOE!)
    let anyMissileBuildingDestroyed = false;
    let anyMissileEmpApplied = false;
    let missileSecondaryPops = 0;
    for (const [bKey, b] of Object.entries(this.state.buildings)) {
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const d = Math.hypot(c.cx - m.targetX, c.cz - m.targetZ);
      if (d > rad + 4.0) continue;
      if (m.empDurationSec && m.empDurationSec > 0 && isElectronicallyEnabledBuilding(b.type)) {
        b.empDisabledSec = Math.max(b.empDisabledSec ?? 0, m.empDurationSec);
        b.turretCooldown = Math.max(b.turretCooldown ?? 0, m.empDurationSec);
        anyMissileEmpApplied = true;
      }
      if (!areTeamsHostile(m.teamId, b.teamId ?? 'player')) continue;
      const falloff = Math.max(0.5, 1 - (d / (rad + 4.0)) * 0.5);
      if (
        this.damageBuilding(bKey, Math.round(m.buildingDamage * falloff), {
          deferPowerSolve: true,
          suppressExplosionVfx: missileSecondaryPops >= 4,
        })
      ) {
        anyMissileBuildingDestroyed = true;
        missileSecondaryPops++;
      }
    }

    // 3. Strategic demolition against hostile modular structures
    for (const [sKey, st] of Object.entries(this.state.structures)) {
      if (!areTeamsHostile(m.teamId, st.teamId ?? 'player')) continue;
      const c = getStructureWorldCenter(st.gx, st.gz);
      const d = Math.hypot(c.cx - m.targetX, c.cz - m.targetZ);
      if (d > rad + 3.0) continue;
      const falloff = Math.max(0.5, 1 - (d / (rad + 3.0)) * 0.5);
      if (
        this.damageStructure(sKey, Math.round(m.buildingDamage * falloff), {
          suppressExplosionVfx: missileSecondaryPops >= 4,
        })
      ) {
        missileSecondaryPops++;
      }
    }
    if (anyMissileBuildingDestroyed || anyMissileEmpApplied) {
      this.solvePowerGrids(0);
    }

    // 4. Spawn temporary Tactical Fission Fallout Zone (reuses src/shared/radiation.ts!)
    if (m.falloutDurationSec && m.falloutDurationSec > 0 && m.falloutRadiusM && m.falloutRadiusM > 0) {
      if (!Array.isArray(this.state.falloutZones)) this.state.falloutZones = [];
      this.state.falloutZones.push({
        id: `fallout_${this.state.nextEntityId++}`,
        x: m.targetX,
        z: m.targetZ,
        radius: m.falloutRadiusM,
        remainingSec: m.falloutDurationSec,
        maxDurationSec: m.falloutDurationSec,
        teamId: m.teamId,
      });
    }

    // 5. Splash damage against hostile players (PvP-ready!)
    for (const p of Object.values(this.state.players)) {
      if (!areTeamsHostile(m.teamId, p.teamId ?? 'player')) continue;
      const d = Math.hypot(p.x - m.targetX, p.z - m.targetZ);
      if (d > rad) continue;
      const falloff = Math.max(0.35, 1 - (d / rad) * 0.65);
      this.damagePlayer(p, Math.round(95 * falloff));
    }
  }

  private tickFalloutZones(dt: number): void {
    const zones = this.state.falloutZones;
    if (!Array.isArray(zones) || zones.length === 0) return;

    for (let i = zones.length - 1; i >= 0; i--) {
      const fz = zones[i];
      fz.remainingSec -= dt;
      if (fz.remainingSec <= 0) {
        zones.splice(i, 1);
        continue;
      }

      // Continuous ionizing radiation damage to combat units lingering inside fallout zone
      const fade = Math.min(1, fz.remainingSec / 10);
      for (const [eid, e] of Object.entries(this.state.enemies)) {
        const d = Math.hypot(e.x - fz.x, e.z - fz.z);
        if (d > fz.radius) continue;
        const falloff = Math.max(0.3, 1 - d / fz.radius);
        e.hp = Math.max(0, e.hp - 14 * falloff * fade * dt);
        if (e.hp <= 0) {
          delete this.state.enemies[eid];
        }
      }
    }
  }

  private damagePlayer(p: PlayerState, amount: number): void {
    p.hp = Math.max(0, p.hp - amount);
    p.lastDamagedTick = this.state.tick;
    // Natural regen can only recover +20 HP from the damaged floor — medkits required beyond that!
    p.regenCapHp = Math.min(p.maxHp, p.hp + 20);
    if (p.hp <= 0) {
      // Safe Runner Shell reboot back at Starter Drop Zone with 100% inventory preserved!
      p.hp = p.maxHp;
      p.regenCapHp = p.maxHp;
      p.x = 0;
      p.y = 1.7;
      p.z = 6;
      p.webbedTimer = 0;
      p.webImmunityTimer = 0;
      p.webbedByDenId = undefined;
      p.toxicExposureSec = 0;
      p.toxicDamagePerSec = 0;
      for (const e of Object.values(this.state.enemies)) {
        e.perception = 0;
        e.alertState = 'neutral';
      }
    }
  }

  /**
   * Upgrades (or swaps tier on) an existing Extractor, Conveyor Belt, or Power Pole in-place,
   * preserving orientation, belt items, curves, overclock cores, buffers, and connected power cables.
   */
  private upgradeBuildingInPlace(p: PlayerState, existing: BuildingEntity, targetType: BuildingType): CommandResult {
    const oldDef = BUILDINGS[existing.type];
    const newDef = BUILDINGS[targetType];

    // Prevent downgrading a Power Pole below its currently wired connection count
    if (isPowerPoleType(existing.type) && isPowerPoleType(targetType)) {
      const key = tileKey(existing.gx, existing.gz);
      const currentConns = this.getConnectionCount(key);
      const targetMax = POWER_SPECS[targetType].maxConnections;
      if (currentConns > targetMax) {
        return {
          ok: false,
          message: `Disconnect ${currentConns - targetMax} cable(s) first (${currentConns}/${targetMax} ports)`,
        };
      }
    }

    // If upgrading between different footprint sizes, ensure no other building blocks the target footprint
    const targetTiles = getBuildingOccupiedTiles(targetType, existing.gx, existing.gz, existing.dir);
    for (const ft of targetTiles) {
      const occ = getBuildingAtTile(this.state.buildings, ft.gx, ft.gz);
      if (occ && occ.id !== existing.id) {
        return { ok: false, message: 'Upgrade blocked — clear adjacent building inside footprint first' };
      }
    }

    // Compute net material delta (refunding old tier costs while charging new tier costs)
    const netDelta: Partial<Record<ItemId, number>> = {};
    for (const c of oldDef.costs) {
      netDelta[c.item] = (netDelta[c.item] ?? 0) - c.amount;
    }
    for (const c of newDef.costs) {
      netDelta[c.item] = (netDelta[c.item] ?? 0) + c.amount;
    }
    for (const [itemId, needed] of Object.entries(netDelta)) {
      if ((needed ?? 0) > 0 && (p.inventory[itemId] ?? 0) < (needed ?? 0)) {
        return { ok: false, message: `Need ${needed}x ${itemLabel(itemId)} to upgrade to ${newDef.name}` };
      }
    }
    for (const [itemId, delta] of Object.entries(netDelta)) {
      if ((delta ?? 0) > 0) this.removeItem(p.inventory, itemId, delta!);
      else if ((delta ?? 0) < 0) this.addItem(p.inventory, itemId, -delta!);
    }

    const prevMax = existing.maxHp ?? getBuildingMaxHp(existing.type);
    const prevHp = existing.hp ?? prevMax;
    const hpRatio = prevMax > 0 ? Math.max(0.05, Math.min(1, prevHp / prevMax)) : 1;
    const nextMax = getBuildingMaxHp(targetType);
    existing.type = targetType;
    existing.maxHp = nextMax;
    existing.hp = Math.max(1, Math.round(nextMax * hpRatio));
    this.solvePowerGrids(0);
    return { ok: true, message: `Upgraded ${oldDef.name} → ${newDef.name}` };
  }

  private solvePowerGrids(dt: number): void {
    // 1. Prime any biomass burner or thermal generator that has fuel (and coolant water for thermal) queued
    for (const b of Object.values(this.state.buildings)) {
      if (b.type === 'biomass_burner' && b.fuelBurnRemaining <= 0) {
        for (const fuelId of FUEL_PRIORITY) {
          const count = b.fuelInventory[fuelId] ?? 0;
          const dur = FUEL_BURN_SECONDS[fuelId];
          if (count > 0 && dur) {
            this.removeItem(b.fuelInventory, fuelId, 1);
            b.fuelBurnDuration = dur;
            b.fuelBurnRemaining = dur;
            break;
          }
        }
      } else if (b.type === 'coal_generator' && b.fuelBurnRemaining <= 0) {
        const hasWater = (b.fluidBuffers.fld_coolant ?? 0) >= 0.05;
        if (hasWater) {
          for (const fuelId of THERMAL_FUEL_PRIORITY) {
            const count = b.fuelInventory[fuelId] ?? 0;
            const dur = THERMAL_FUEL_BURN_SECONDS[fuelId];
            if (count > 0 && dur) {
              this.removeItem(b.fuelInventory, fuelId, 1);
              b.fuelBurnDuration = dur;
              b.fuelBurnRemaining = dur;
              break;
            }
          }
        }
      } else if (b.type === 'fission_reactor' && b.fuelBurnRemaining <= 0) {
        const hasWater = (b.fluidBuffers.fld_coolant ?? 0) >= 0.2;
        const wasteCount = Object.values(b.outputs).reduce<number>((s, n) => s + (n ?? 0), 0);
        if (hasWater && wasteCount < MAX_MACHINE_BUFFER) {
          for (const rodId of FISSION_FUEL_PRIORITY) {
            const count = b.fuelInventory[rodId] ?? 0;
            const spec = FISSION_FUEL_RODS[rodId];
            if (count > 0 && spec) {
              this.removeItem(b.fuelInventory, rodId, 1);
              b.fuelBurnDuration = spec.burnSec;
              b.fuelBurnRemaining = spec.burnSec;
              b.recipeId = rodId; // tracks active rod type so waste output matches
              if (spec.wasteItem && spec.wasteAmount > 0) {
                this.addItem(b.outputs, spec.wasteItem, Math.min(spec.wasteAmount, MAX_MACHINE_BUFFER - wasteCount));
              }
              break;
            }
          }
        }
      }
    }

    // 2. Build undirected adjacency map across powerLines
    const adj = new Map<string, string[]>();
    for (const [key, b] of Object.entries(this.state.buildings)) {
      if (isPowerCapable(b.type)) {
        adj.set(key, []);
      } else {
        b.powerStatus = 'none';
        b.gridCapacityMW = 0;
        b.gridDemandMW = 0;
      }
    }

    for (const line of this.state.powerLines) {
      if (adj.has(line.fromKey) && adj.has(line.toKey)) {
        adj.get(line.fromKey)!.push(line.toKey);
        adj.get(line.toKey)!.push(line.fromKey);
      }
    }

    // 3. BFS over each independent connected electrical grid
    const visited = new Set<string>();
    for (const startKey of adj.keys()) {
      if (visited.has(startKey)) continue;

      const component: BuildingEntity[] = [];
      const queue = [startKey];
      visited.add(startKey);

      while (queue.length > 0) {
        const curr = queue.shift()!;
        const b = this.state.buildings[curr];
        if (b) component.push(b);
        for (const nb of adj.get(curr) ?? []) {
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        }
      }

      let capacityMW = 0;
      let demandMW = 0;

      for (const b of component) {
        const spec = POWER_SPECS[b.type];
        let machineDemand = spec.demandMW;
        if (b.type === 'shield_generator') {
          machineDemand = computeShieldPowerMW(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M);
        }
        // Support variable oscillating power loads (Synchrotron Collider / Quantum Loom)
        if (b.recipeId) {
          const activeRec = RECIPES_BY_ID[b.recipeId];
          if (activeRec?.powerMW && b.craftProgress > 0) {
            const phase = Math.min(1, b.craftProgress / Math.max(0.01, activeRec.craftTime));
            const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
            machineDemand = Math.round(activeRec.powerMW.min + (activeRec.powerMW.max - activeRec.powerMW.min) * wave);
          }
        }
        if (b.overclockCores > 0 && machineDemand > 0) {
          machineDemand = Math.round(machineDemand * getOverclockPowerMult(b.overclockCores));
        }
        const empOffline = (b.empDisabledSec ?? 0) > 0;
        if (!empOffline) {
          demandMW += machineDemand;
          if (b.type === 'solar_panel') {
            capacityMW += spec.capacityMW;
          } else if (b.type === 'biomass_burner' && b.fuelBurnRemaining > 0) {
            capacityMW += spec.capacityMW;
          } else if (b.type === 'coal_generator' && b.fuelBurnRemaining > 0 && (b.fluidBuffers.fld_coolant ?? 0) >= 0.05) {
            capacityMW += spec.capacityMW;
          } else if (b.type === 'fuel_generator') {
            const activeFuel = Object.keys(LIQUID_GENERATOR_FUELS).find((fid) => (b.fluidBuffers[fid] ?? 0) >= 0.05);
            if (activeFuel) capacityMW += spec.capacityMW;
          } else if (b.type === 'fission_reactor' && b.fuelBurnRemaining > 0 && (b.fluidBuffers.fld_coolant ?? 0) >= 0.2) {
            capacityMW += spec.capacityMW;
          } else if (b.type === 'uesc_command_core' || b.type === 'uesc_power_relay') {
            capacityMW += spec.capacityMW;
          }
        }
      }

      // Standalone UESC perimeter/watchtower defenses draw wireless relay power from Sector 07 Core / PR-07 Relays
      if (
        capacityMW <= 0 &&
        component.length === 1 &&
        (component[0].teamId ?? 'player') === 'uesc'
      ) {
        const b0 = component[0];
        const isUescDefense =
          b0.type === 'turret_kinetic' || b0.type === 'turret_rail' || b0.type === 'point_defense';
        if (this.state.gameMode === 'sandbox' && this.state.devAutoSupplyUesc !== false) {
          capacityMW = Math.max(demandMW, 100);
        } else if (isUescDefense && !this.state.warState?.uescDefeated) {
          const hasRelay = Object.values(this.state.buildings).some(
            (rb) => rb.type === 'uesc_power_relay' && (rb.teamId ?? 'uesc') === 'uesc'
          );
          if (b0.type === 'turret_kinetic' || hasRelay) {
            capacityMW = Math.max(demandMW, 60);
          }
        }
      }

      const status: PowerStatus =
        capacityMW <= 0 ? 'unpowered' : demandMW > capacityMW ? 'overloaded' : 'powered';

      const loadFactor =
        status === 'powered' && capacityMW > 0 ? Math.max(0.15, Math.min(1, demandMW / capacityMW)) : 0;

      for (const b of component) {
        b.powerStatus = status;
        b.gridCapacityMW = capacityMW;
        b.gridDemandMW = demandMW;
        if ((b.empDisabledSec ?? 0) > 0) continue;

        // Burn active generator fuel proportionally to grid load
        if (dt > 0 && b.type === 'biomass_burner' && b.fuelBurnRemaining > 0 && status === 'powered') {
          b.fuelBurnRemaining = Math.max(0, b.fuelBurnRemaining - dt * loadFactor);
        } else if (
          dt > 0 &&
          b.type === 'coal_generator' &&
          b.fuelBurnRemaining > 0 &&
          (b.fluidBuffers.fld_coolant ?? 0) >= 0.05 &&
          status === 'powered'
        ) {
          // Thermal Generators run continuously at steady thermal rate while online (45 m³/min water, 15 Carbonite/min)
          b.fuelBurnRemaining = Math.max(0, b.fuelBurnRemaining - dt);
          const nextWater = Math.max(0, (b.fluidBuffers.fld_coolant ?? 0) - THERMAL_GEN_WATER_PER_SEC * dt);
          if (nextWater <= 0.001) delete b.fluidBuffers.fld_coolant;
          else b.fluidBuffers.fld_coolant = nextWater;
        } else if (dt > 0 && b.type === 'fuel_generator' && status === 'powered') {
          const activeFuel = Object.keys(LIQUID_GENERATOR_FUELS).find((fid) => (b.fluidBuffers[fid] ?? 0) >= 0.05);
          if (activeFuel) {
            const burnPerSec = LIQUID_GENERATOR_FUELS[activeFuel];
            const nextFuel = Math.max(0, (b.fluidBuffers[activeFuel] ?? 0) - burnPerSec * dt);
            if (nextFuel <= 0.001) delete b.fluidBuffers[activeFuel];
            else b.fluidBuffers[activeFuel] = nextFuel;
          }
        } else if (
          dt > 0 &&
          b.type === 'fission_reactor' &&
          b.fuelBurnRemaining > 0 &&
          (b.fluidBuffers.fld_coolant ?? 0) >= 0.2 &&
          status === 'powered'
        ) {
          b.fuelBurnRemaining = Math.max(0, b.fuelBurnRemaining - dt);
          const nextWater = Math.max(0, (b.fluidBuffers.fld_coolant ?? 0) - FISSION_WATER_PER_SEC * dt);
          if (nextWater <= 0.001) delete b.fluidBuffers.fld_coolant;
          else b.fluidBuffers.fld_coolant = nextWater;
        }
      }
    }
  }

  /**
   * Pumps Fluid Extractors (120 m³/min), drains fluid outputs strictly from dedicated Green [OUT]
   * pipe ports of Refineries/Packagers/Blenders/etc., equalizes connected Fluid Pipes (300 m³/min),
   * and feeds fluid strictly into dedicated Orange [IN] pipe ports of consuming machines.
   */
  private tickFluidNetwork(dt: number): void {
    const cardinalDirs: Dir[] = [0, 1, 2, 3];
    const allBuildings = Object.values(this.state.buildings);

    // 1. Pump Fluid Extractors & Gas Well Pressurizers and push fluid/gas outputs strictly out of Green [OUT] pipe ports
    for (const b of allBuildings) {
      if (b.type === 'fluid_extractor' || b.type === 'well_pressurizer') {
        const node = this.state.nodes[tileKey(b.gx, b.gz)];
        const fallbackFluid: ItemId = b.type === 'well_pressurizer' ? 'gas_cryo_n2' : 'fld_coolant';
        const fluidId: ItemId = node && ITEMS[node.resource]?.form !== 'SOLID' ? node.resource : fallbackFluid;
        const baseRate = b.type === 'well_pressurizer' ? FLUID_EXTRACTOR_PER_SEC * 2 : FLUID_EXTRACTOR_PER_SEC; // 240 m³/min vs 120 m³/min

        if (b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0) {
          const cur = b.fluidBuffers[fluidId] ?? 0;
          const speedMult = getOverclockSpeedMult(b.overclockCores);
          b.fluidBuffers[fluidId] = Math.min(MAX_FLUID_BUFFER, cur + baseRate * speedMult * dt);
        }

        const avail = b.fluidBuffers[fluidId] ?? 0;
        if (avail <= 0.001) continue;
        const outPipePorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'pipe' && wp.slot.kind === 'out');
        for (const wp of outPipePorts) {
          const nb = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
          if (!nb || nb.id === b.id) continue;
          const entrySideOnTarget = ((wp.outwardDir + 2) % 4) as Dir;
          const canReceiveDirect =
            nb.type === 'pipe' ||
            (getBuildingPipePortAtTile(nb, wp.outsideGx, wp.outsideGz, entrySideOnTarget) === 'in' &&
              this.buildingAcceptsFluid(nb, fluidId));
          if (canReceiveDirect) {
            this.transferFluid(b, nb, fluidId, PIPE_FLOW_PER_SEC * dt);
          }
        }
      } else if (isProcessorBuilding(b.type) && b.recipeId) {
        // Push recipe output fluids (e.g., Heavy Petro-Sludge, Combustion Fuel, unpacked fluids)
        // STRICTLY through dedicated Green [OUT] pipe ports — never backwards out of Orange [IN] ports!
        const rec = RECIPES_BY_ID[b.recipeId];
        if (!rec) continue;
        const outs = rec.outputs && rec.outputs.length > 0 ? rec.outputs : [rec.output];
        const outPipePorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'pipe' && wp.slot.kind === 'out');
        if (outPipePorts.length === 0) continue;

        for (const out of outs) {
          if (ITEMS[out.item]?.form === 'SOLID') continue;
          if ((b.fluidBuffers[out.item] ?? 0) <= 0.001) continue;
          for (const wp of outPipePorts) {
            const nb = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
            if (!nb || nb.id === b.id) continue;
            const entrySideOnTarget = ((wp.outwardDir + 2) % 4) as Dir;
            const canReceiveDirect =
              nb.type === 'pipe' ||
              (getBuildingPipePortAtTile(nb, wp.outsideGx, wp.outsideGz, entrySideOnTarget) === 'in' &&
                this.buildingAcceptsFluid(nb, out.item));
            if (canReceiveDirect) {
              this.transferFluid(b, nb, out.item, PIPE_FLOW_PER_SEC * dt);
            }
          }
        }
      } else if (b.type === 'train_station' && (b.stationTransferMode ?? 'load') === 'unload') {
        // Pump unloaded pressurized fluids from TS-01 out through its Green [OUT] pipe port!
        const outPipePorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'pipe' && wp.slot.kind === 'out');
        if (outPipePorts.length === 0) continue;
        const fluidEntries = Object.entries(b.fluidBuffers).filter(([, amt]) => (amt ?? 0) > 0.001);
        for (const [fid] of fluidEntries) {
          const fluidId = fid as ItemId;
          for (const wp of outPipePorts) {
            const nb = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
            if (!nb || nb.id === b.id) continue;
            const entrySideOnTarget = ((wp.outwardDir + 2) % 4) as Dir;
            const canReceiveDirect =
              nb.type === 'pipe' ||
              (getBuildingPipePortAtTile(nb, wp.outsideGx, wp.outsideGz, entrySideOnTarget) === 'in' &&
                this.buildingAcceptsFluid(nb, fluidId));
            if (canReceiveDirect) {
              this.transferFluid(b, nb, fluidId, PIPE_FLOW_PER_SEC * dt);
            }
          }
        }
      }
    }

    // 2. Equalize Fluid Pipes with neighboring pipes & feed strictly into dedicated Orange [IN] pipe ports of consumers
    for (const b of allBuildings) {
      if (b.type !== 'pipe') continue;
      const entries = Object.entries(b.fluidBuffers).filter(([, amt]) => (amt ?? 0) > 0.001);
      if (entries.length === 0) continue;
      const [fluidId] = entries[0];

      for (const d of cardinalDirs) {
        const { dx, dz } = dirDelta(d);
        const ngx = b.gx + dx;
        const ngz = b.gz + dz;
        const nb = getBuildingAtTile(this.state.buildings, ngx, ngz);
        if (!nb || nb.id === b.id) continue;
        if (nb.type === 'pipe') {
          const srcAmt = b.fluidBuffers[fluidId] ?? 0;
          const dstAmt = nb.fluidBuffers[fluidId] ?? 0;
          if (srcAmt > dstAmt + 0.01) {
            const diff = (srcAmt - dstAmt) * 0.5;
            this.transferFluid(b, nb, fluidId, Math.min(diff, PIPE_FLOW_PER_SEC * dt));
          }
        } else {
          const entrySideOnTarget = ((d + 2) % 4) as Dir;
          if (
            getBuildingPipePortAtTile(nb, ngx, ngz, entrySideOnTarget) === 'in' &&
            this.buildingAcceptsFluid(nb, fluidId)
          ) {
            this.transferFluid(b, nb, fluidId, PIPE_FLOW_PER_SEC * dt);
          }
        }
      }
    }
  }

  private buildingAcceptsFluid(b: BuildingEntity, fluidId: ItemId): boolean {
    if (b.type === 'coal_generator' || b.type === 'fission_reactor') return fluidId === 'fld_coolant';
    if (b.type === 'fuel_generator') return LIQUID_GENERATOR_FUELS[fluidId] !== undefined;
    if (b.type === 'missile_silo') return MISSILE_PIPE_FUELS.includes(fluidId);
    if (b.type === 'train_station') {
      return (b.stationTransferMode ?? 'load') === 'load' && ITEMS[fluidId]?.form !== 'SOLID';
    }
    if (isProcessorBuilding(b.type) && b.recipeId) {
      const rec = RECIPES_BY_ID[b.recipeId];
      if (!rec) return false;
      return rec.inputs.some((inp) => inp.item === fluidId && ITEMS[inp.item]?.form !== 'SOLID');
    }
    return false;
  }

  private transferFluid(from: BuildingEntity, to: BuildingEntity, fluidId: ItemId, maxAmt: number): void {
    const srcAmt = from.fluidBuffers[fluidId] ?? 0;
    if (srcAmt <= 0.001) return;
    // Prevent mixing two different fluids in the same pipe segment
    if (to.type === 'pipe') {
      const existingFluid = Object.keys(to.fluidBuffers).find((k) => (to.fluidBuffers[k] ?? 0) > 0.01);
      if (existingFluid && existingFluid !== fluidId) return;
    }
    const dstAmt = to.fluidBuffers[fluidId] ?? 0;
    const cap = to.type === 'train_station' ? STATION_FLUID_CAPACITY : MAX_FLUID_BUFFER;
    const room = Math.max(0, cap - dstAmt);
    const move = Math.min(srcAmt, room, maxAmt);
    if (move <= 0.0001) return;

    const nextSrc = srcAmt - move;
    if (nextSrc <= 0.0001) delete from.fluidBuffers[fluidId];
    else from.fluidBuffers[fluidId] = nextSrc;
    to.fluidBuffers[fluidId] = dstAmt + move;
  }

  /**
   * Enforces Satisfactory-style dedicated conveyor belt port directionality:
   * - Prevents pushing backward into a belt pointing straight at the source.
   * - Ensures belts/machines only feed into exact tile slots of `target` that host a dedicated INPUT belt port.
   */
  private canPushIntoTile(
    pushDir: Dir,
    target: BuildingEntity,
    targetGx: number,
    targetGz: number
  ): boolean {
    const entrySideOnTarget = ((pushDir + 2) % 4) as Dir;
    if (isBeltType(target.type)) {
      if (target.dir === entrySideOnTarget) return false;
      return true;
    }
    return getBuildingBeltPortAtTile(target, targetGx, targetGz, entrySideOnTarget) === 'in';
  }

  private tickDropDrill(b: BuildingEntity, dt: number): void {
    const node = this.state.nodes[tileKey(b.gx, b.gz)];
    if (!node) return;

    const currentOut = b.outputs[node.resource] ?? 0;
    // Pause fuel consumption automatically once the 100-ore internal hopper is full!
    if (currentOut >= DROP_DRILL_MAX_BUFFER) {
      b.extractTimer = 0;
      return;
    }

    // Consume any loaded fuel item (bio, coal, packaged liquid/rocket/ion, or nuclear rod)
    if (b.fuelBurnRemaining <= 0) {
      let ignitedFuel: ItemId | null = null;
      for (const fuelId of ANY_FUEL_PRIORITY) {
        if ((b.fuelInventory[fuelId] ?? 0) > 0 && ANY_FUEL_BURN_SECONDS[fuelId]) {
          ignitedFuel = fuelId;
          break;
        }
      }
      if (!ignitedFuel) return;
      const dur = ANY_FUEL_BURN_SECONDS[ignitedFuel]!;
      this.removeItem(b.fuelInventory, ignitedFuel, 1);
      b.fuelBurnRemaining = dur;
      b.fuelBurnDuration = dur;
    }

    b.fuelBurnRemaining = Math.max(0, b.fuelBurnRemaining - dt);

    const basePerMin = getDropDrillRatePerMin(node.purity);
    const interval = 60 / basePerMin;
    b.extractTimer += dt;
    while (b.extractTimer >= interval) {
      const stored = b.outputs[node.resource] ?? 0;
      if (stored < DROP_DRILL_MAX_BUFFER) {
        b.extractTimer -= interval;
        this.addItem(b.outputs, node.resource, 1);
      } else {
        b.extractTimer = 0;
        break;
      }
    }
  }

  private tickMiner(b: BuildingEntity, dt: number): void {
    const node = this.state.nodes[tileKey(b.gx, b.gz)];
    if (!node) return;

    if (b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0) {
      // Tiered Extractor rates (Mk.1: 30/60/120, Mk.2: 60/120/240, Mk.3: 120/240/480 /min), boosted by Overclock Cores
      const basePerMin = getMinerBaseRatePerMin(b.type, node.purity);
      const interval = 60 / basePerMin;
      b.extractTimer += dt * getOverclockSpeedMult(b.overclockCores);
      while (b.extractTimer >= interval) {
        const currentOut = b.outputs[node.resource] ?? 0;
        if (currentOut < MAX_MACHINE_BUFFER) {
          b.extractTimer -= interval;
          this.addItem(b.outputs, node.resource, 1);
        } else {
          b.extractTimer = interval;
          break;
        }
      }
    }

    this.tryPushOutput(b);
  }

  private tickUnitFabricator(b: BuildingEntity, dt: number): void {
    // UESC UF-01 Unit Fabricator Bays are driven by tickUescCommander (tied to live UESC resource extraction & raid cadence)
    if ((b.teamId ?? 'player') === 'uesc') return;
    if (b.powerStatus !== 'powered') return;
    const bpKind = b.unitBlueprintId ?? 'spider_bot';
    const spec = COMBAT_UNIT_SPECS[bpKind];
    if (!spec) return;

    const myTeam = b.teamId ?? 'player';
    let teamUnitCount = 0;
    for (const u of Object.values(this.state.enemies)) {
      if (getUnitTeam(u) === myTeam) teamUnitCount++;
    }
    if (teamUnitCount >= MAX_FRIENDLY_ARMY_UNITS) {
      b.craftProgress = Math.min(b.craftProgress, spec.buildTimeSec * 0.99);
      return;
    }

    const hasInputs = spec.ingredients.every((ing) => (b.inputs[ing.item] ?? 0) >= ing.amount);
    if (!hasInputs) {
      b.craftProgress = Math.min(b.craftProgress, spec.buildTimeSec);
      return;
    }

    b.craftProgress += dt * getOverclockSpeedMult(b.overclockCores);
    if (b.craftProgress >= spec.buildTimeSec) {
      b.craftProgress -= spec.buildTimeSec;
      for (const ing of spec.ingredients) {
        this.removeItem(b.inputs, ing.item, ing.amount);
      }

      // Deploy physical combat robot straight out of the front bay exit ramp (-Z local)
      const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const fwd = dirDelta(b.dir);
      const right = dirDelta(((b.dir + 1) % 4) as Dir);
      const deployedIdx = b.unitsDeployed ?? 0;
      const spreadLat = ((deployedIdx % 5) - 2) * 1.45;
      const spawnX = center.cx + fwd.dx * 6.2 + right.dx * spreadLat;
      const spawnZ = center.cz + fwd.dz * 6.2 + right.dz * spreadLat;

      const rallyX = b.unitRallyX ?? spawnX + fwd.dx * 3.5;
      const rallyZ = b.unitRallyZ ?? spawnZ + fwd.dz * 3.5;

      this.spawnCombatUnit({
        kind: bpKind,
        teamId: myTeam,
        x: spawnX,
        z: spawnZ,
        orderX: rallyX,
        orderZ: rallyZ,
        guardLabel: `${spec.code} Fabricated Unit`,
      });
      b.unitsDeployed = deployedIdx + 1;
    }
  }

  private tickProcessor(b: BuildingEntity, dt: number): void {
    const recipe = b.recipeId ? RECIPES_BY_ID[b.recipeId] : null;
    if (recipe && b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0) {
      const outputs = recipe.outputs && recipe.outputs.length > 0 ? recipe.outputs : [recipe.output];
      // Multi-output backpressure across BOTH solid and fluid/gas outputs: if ANY buffer is full, machine stalls cleanly
      const canStoreAllOutputs = outputs.every((out) => {
        if (ITEMS[out.item]?.form !== 'SOLID') {
          return (b.fluidBuffers[out.item] ?? 0) + out.amount <= MAX_FLUID_BUFFER;
        }
        return (b.outputs[out.item] ?? 0) + out.amount <= MAX_MACHINE_BUFFER;
      });
      const hasInputs = recipe.inputs.every((ing) => {
        if (ITEMS[ing.item]?.form !== 'SOLID') {
          return (b.fluidBuffers[ing.item] ?? 0) >= ing.amount;
        }
        return (b.inputs[ing.item] ?? 0) >= ing.amount;
      });

      if (hasInputs && canStoreAllOutputs) {
        b.craftProgress += dt * getOverclockSpeedMult(b.overclockCores);
        if (b.craftProgress >= recipe.craftTime) {
          b.craftProgress -= recipe.craftTime;
          for (const ing of recipe.inputs) {
            if (ITEMS[ing.item]?.form !== 'SOLID') {
              const rem = (b.fluidBuffers[ing.item] ?? 0) - ing.amount;
              if (rem <= 0.001) delete b.fluidBuffers[ing.item];
              else b.fluidBuffers[ing.item] = rem;
            } else {
              this.removeItem(b.inputs, ing.item, ing.amount);
            }
          }
          for (const out of outputs) {
            if (ITEMS[out.item]?.form !== 'SOLID') {
              b.fluidBuffers[out.item] = Math.min(MAX_FLUID_BUFFER, (b.fluidBuffers[out.item] ?? 0) + out.amount);
            } else {
              this.addItem(b.outputs, out.item, out.amount);
            }
          }
        }
      } else {
        b.craftProgress = Math.min(b.craftProgress, recipe.craftTime);
      }
    }

    this.tryPushOutput(b);
  }

  private tickStorage(b: BuildingEntity): void {
    const outPorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'belt' && wp.slot.kind === 'out');
    for (const wp of outPorts) {
      const front = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
      if (!front || !this.canPushIntoTile(wp.outwardDir, front, wp.outsideGx, wp.outsideGz)) continue;

      for (let i = b.storageSlots.length - 1; i >= 0; i--) {
        const slot = b.storageSlots[i];
        if (slot && slot.count > 0) {
          if (this.tryAcceptItem(front, slot.item)) {
            slot.count--;
            if (slot.count <= 0) b.storageSlots[i] = null;
            return;
          }
        }
      }
    }
  }

  /** Routes one item out of a Conveyor Splitter in fair round-robin order across its 3 output sides. */
  private tryRouteSplitterItem(b: BuildingEntity, item: ItemId, depth = 0): boolean {
    if (depth > 8) return false;
    const outPorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'belt' && wp.slot.kind === 'out');
    if (outPorts.length === 0) return false;
    const startIdx = ((b.routerIndex ?? 0) % outPorts.length + outPorts.length) % outPorts.length;
    for (let k = 0; k < outPorts.length; k++) {
      const idx = (startIdx + k) % outPorts.length;
      const wp = outPorts[idx];
      const target = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
      if (!target || !this.canPushIntoTile(wp.outwardDir, target, wp.outsideGx, wp.outsideGz)) continue;
      if (this.tryAcceptItem(target, item, depth + 1)) {
        b.routerIndex = (idx + 1) % outPorts.length;
        return true;
      }
    }
    return false;
  }

  /** Pushes one item out of a Conveyor Merger's single front output port. */
  private tryPushMergerOutput(b: BuildingEntity, item: ItemId, depth = 0): boolean {
    if (depth > 8) return false;
    const outPort = getBuildingWorldPorts(b).find((wp) => wp.slot.media === 'belt' && wp.slot.kind === 'out');
    if (!outPort) return false;
    const target = getBuildingAtTile(this.state.buildings, outPort.outsideGx, outPort.outsideGz);
    if (!target || !this.canPushIntoTile(outPort.outwardDir, target, outPort.outsideGx, outPort.outsideGz)) {
      return false;
    }
    return this.tryAcceptItem(target, item, depth + 1);
  }

  private tickSplitter(b: BuildingEntity): void {
    const queue = b.routerQueue;
    if (!queue || queue.length === 0) return;
    while (queue.length > 0) {
      if (this.tryRouteSplitterItem(b, queue[0])) {
        queue.shift();
      } else {
        break;
      }
    }
  }

  private tickMerger(b: BuildingEntity): void {
    const queue = (b.routerQueue ??= []);
    // 1. Flush any internally buffered items out the front output port first
    while (queue.length > 0) {
      if (this.tryPushMergerOutput(b, queue[0])) {
        queue.shift();
      } else {
        break;
      }
    }

    // 2. Fair round-robin pull from all 3 input belts (back, left, right) so no input lane ever starves!
    const inPorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'belt' && wp.slot.kind === 'in');
    if (inPorts.length === 0) return;

    const maxPulls = 3;
    for (let pull = 0; pull < maxPulls; pull++) {
      const startIdx = ((b.routerIndex ?? 0) % inPorts.length + inPorts.length) % inPorts.length;
      let pulled = false;
      for (let k = 0; k < inPorts.length; k++) {
        const idx = (startIdx + k) % inPorts.length;
        const wp = inPorts[idx];
        const src = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
        if (!src || !isBeltType(src.type) || src.beltItems.length === 0) continue;
        // Belt must point directly into this merger input port
        const intoMergerDir = ((wp.outwardDir + 2) % 4) as Dir;
        if (src.dir !== intoMergerDir) continue;
        src.beltItems.sort((a, c) => c.progress - a.progress);
        const lead = src.beltItems[0];
        if (!lead || lead.progress < 0.999) continue;

        if (queue.length === 0 && this.tryPushMergerOutput(b, lead.item)) {
          src.beltItems.shift();
          b.routerIndex = (idx + 1) % inPorts.length;
          pulled = true;
          break;
        } else if (queue.length < 3) {
          queue.push(lead.item);
          src.beltItems.shift();
          b.routerIndex = (idx + 1) % inPorts.length;
          pulled = true;
          break;
        }
      }
      if (!pulled) break;
    }
  }

  private tickBelt(b: BuildingEntity, dt: number): void {
    b.beltItems.sort((a, c) => c.progress - a.progress);

    const { dx, dz } = dirDelta(b.dir);
    const frontGx = b.gx + dx;
    const frontGz = b.gz + dz;
    const front = getBuildingAtTile(this.state.buildings, frontGx, frontGz);
    const beltSpeed = getBeltSpeedTilesPerSec(b.type);

    for (let i = 0; i < b.beltItems.length; i++) {
      const item = b.beltItems[i];
      const maxProgress = i === 0 ? 1.0 : Math.max(0, b.beltItems[i - 1].progress - BELT_ITEM_SPACING);
      item.progress = Math.min(maxProgress, item.progress + beltSpeed * dt);

      if (i === 0 && item.progress >= 0.999 && front && this.canPushIntoTile(b.dir, front, frontGx, frontGz)) {
        if (this.tryAcceptItem(front, item.item)) {
          b.beltItems.shift();
          i--;
        }
      }
    }
  }

  private tryPushOutput(b: BuildingEntity): void {
    const outPorts = getBuildingWorldPorts(b).filter((wp) => wp.slot.media === 'belt' && wp.slot.kind === 'out');
    for (const wp of outPorts) {
      const front = getBuildingAtTile(this.state.buildings, wp.outsideGx, wp.outsideGz);
      if (!front || !this.canPushIntoTile(wp.outwardDir, front, wp.outsideGx, wp.outsideGz)) continue;

      for (const [itemKey, count] of Object.entries(b.outputs)) {
        if (count && count > 0) {
          const item = itemKey as ItemId;
          if (this.tryAcceptItem(front, item)) {
            this.removeItem(b.outputs, item, 1);
            return;
          }
        }
      }
    }
  }

  private insertIntoStorageSlots(b: BuildingEntity, item: ItemId, amount: number): number {
    let remaining = amount;

    for (let i = 0; i < b.storageSlots.length && remaining > 0; i++) {
      const slot = b.storageSlots[i];
      if (slot && slot.item === item && slot.count < STORAGE_STACK_SIZE) {
        const add = Math.min(remaining, STORAGE_STACK_SIZE - slot.count);
        slot.count += add;
        remaining -= add;
      }
    }

    for (let i = 0; i < b.storageSlots.length && remaining > 0; i++) {
      if (b.storageSlots[i] === null) {
        const add = Math.min(remaining, STORAGE_STACK_SIZE);
        b.storageSlots[i] = { item, count: add };
        remaining -= add;
      }
    }

    return amount - remaining;
  }

  private tryAcceptItem(target: BuildingEntity, item: ItemId, depth = 0): boolean {
    if (depth > 8) return false;
    if (isBeltType(target.type)) {
      const hasRoom = target.beltItems.every((bi) => bi.progress >= BELT_ITEM_SPACING - 1e-6);
      if (!hasRoom || target.beltItems.length >= 3) return false;
      // Preserve sub-tick fractional carry-over relative to trailing item so 20Hz ticks hit exact 60/120/270/480/780 /min!
      let startProgress = 0.0;
      if (target.beltItems.length > 0) {
        let minProg = 1.0;
        for (const bi of target.beltItems) {
          if (bi.progress < minProg) minProg = bi.progress;
        }
        startProgress = Math.max(0, Math.min(0.35, minProg - BELT_ITEM_SPACING));
      }
      target.beltItems.push({
        id: `bi_${this.state.nextEntityId++}`,
        item,
        progress: startProgress,
      });
      return true;
    }

    if (target.type === 'splitter') {
      const queue = (target.routerQueue ??= []);
      if (queue.length === 0 && this.tryRouteSplitterItem(target, item, depth + 1)) {
        return true;
      }
      if (queue.length < 3) {
        queue.push(item);
        return true;
      }
      return false;
    }

    if (target.type === 'merger') {
      const queue = (target.routerQueue ??= []);
      if (queue.length === 0 && this.tryPushMergerOutput(target, item, depth + 1)) {
        return true;
      }
      if (queue.length < 3) {
        queue.push(item);
        return true;
      }
      return false;
    }

    if (target.type === 'storage') {
      return this.insertIntoStorageSlots(target, item, 1) === 1;
    }

    if (target.type === 'train_station') {
      if ((target.stationTransferMode ?? 'load') !== 'load') return false;
      if (ITEMS[item]?.form !== 'SOLID') return false;
      return this.insertIntoStorageSlots(target, item, 1) === 1;
    }

    if (target.type === 'biomass_burner' || target.type === 'coal_generator' || target.type === 'fission_reactor') {
      const valid =
        target.type === 'fission_reactor'
          ? Boolean(FISSION_FUEL_RODS[item])
          : target.type === 'coal_generator'
            ? Boolean(THERMAL_FUEL_BURN_SECONDS[item])
            : Boolean(FUEL_BURN_SECONDS[item]);
      if (!valid) return false;
      const current = target.fuelInventory[item] ?? 0;
      if (current >= MAX_MACHINE_BUFFER) return false;
      this.addItem(target.fuelInventory, item, 1);
      return true;
    }

    if (target.type === 'orbital_uplink') {
      if (this.state.progression.charterCompleted) return false;
      if (this.state.progression.orbitalRocket && this.state.progression.orbitalRocket.phase !== 'docked') {
        return false;
      }
      const phaseDef = ORBITAL_DCON_PHASES.find((ph) => ph.phase === this.state.progression.orbitalPhase);
      if (!phaseDef) return false;
      const req = phaseDef.requirements.find((r) => r.itemId === item);
      if (!req) return false;
      const targetAmt = getScaledPhaseTarget(req.fullCharterCount);
      const already = this.state.progression.phaseSubmitted[item] ?? 0;
      if (already >= targetAmt) return false;
      this.recordOrbitalDelivery(item, 1);
      return true;
    }

    if (target.type === 'sink') {
      if (target.powerStatus !== 'powered') return false;
      const def = ITEMS[item];
      if (!def || def.sinkPoints === null || def.sinkPoints <= 0) return false;
      this.recordSinkPoints(def.sinkPoints);
      return true;
    }

    if (isTurretType(target.type)) {
      if (!isTurretAmmoAccepted(target.type, item)) return false;
      const maxPerType = TURRET_SPECS[target.type].maxAmmoPerType;
      const current = target.inputs[item] ?? 0;
      if (current >= maxPerType) return false;
      this.addItem(target.inputs, item, 1);
      return true;
    }

    if (target.type === 'unit_fabricator') {
      const bpKind = target.unitBlueprintId ?? 'spider_bot';
      if (!isUnitFabricatorIngredient(bpKind, item)) return false;
      const current = target.inputs[item] ?? 0;
      if (current >= MAX_MACHINE_BUFFER) return false;
      this.addItem(target.inputs, item, 1);
      return true;
    }

    if (target.type === 'artillery_battery') {
      if (!isArtilleryShellAccepted(item)) return false;
      const current = target.inputs[item] ?? 0;
      if (current >= ARTILLERY_MAX_SHELLS_PER_TYPE) return false;
      this.addItem(target.inputs, item, 1);
      return true;
    }

    if (target.type === 'point_defense') {
      if (!isCiwsAmmoAccepted(item)) return false;
      const current = target.inputs[item] ?? 0;
      if (current >= CIWS_MAX_AMMO_PER_TYPE) return false;
      this.addItem(target.inputs, item, 1);
      return true;
    }

    if (target.type === 'missile_silo') {
      const pkgFuel = MISSILE_PACKAGED_FUEL_MAP[item];
      if (pkgFuel) {
        const curFuel = target.fluidBuffers[pkgFuel.fluidId] ?? 0;
        if (curFuel >= MAX_FLUID_BUFFER - 0.5) return false;
        target.fluidBuffers[pkgFuel.fluidId] = Math.min(MAX_FLUID_BUFFER, curFuel + pkgFuel.m3PerUnit);
        return true;
      }
      const wh = target.missileWarheadType ?? 'he';
      if (!isMissileSiloBeltIngredient(wh, item)) return false;
      const current = target.inputs[item] ?? 0;
      if (current >= MAX_MACHINE_BUFFER) return false;
      this.addItem(target.inputs, item, 1);
      return true;
    }

    if (isProcessorBuilding(target.type)) {
      const recipe = target.recipeId ? RECIPES_BY_ID[target.recipeId] : null;
      if (!recipe) return false;
      const accepts = recipe.inputs.some((ing) => ing.item === item && ITEMS[ing.item]?.form === 'SOLID');
      if (!accepts) return false;
      const current = target.inputs[item] ?? 0;
      if (current >= MAX_MACHINE_BUFFER) return false;
      this.addItem(target.inputs, item, 1);
      return true;
    }

    return false;
  }

  private recordOrbitalDelivery(itemId: ItemId, amount: number): string | null {
    const phaseDef = ORBITAL_DCON_PHASES.find((ph) => ph.phase === this.state.progression.orbitalPhase);
    if (!phaseDef) return null;
    this.state.progression.phaseSubmitted[itemId] =
      (this.state.progression.phaseSubmitted[itemId] ?? 0) + amount;

    const phaseDone = phaseDef.requirements.every(
      (r) => (this.state.progression.phaseSubmitted[r.itemId] ?? 0) >= getScaledPhaseTarget(r.fullCharterCount)
    );
    if (phaseDone) {
      const completed = this.state.progression.orbitalPhase;
      this.triggerOrbitalRocketLaunch(completed);
      if (completed < 5) {
        this.state.progression.orbitalPhase = (completed + 1) as 1 | 2 | 3 | 4 | 5;
        this.state.progression.phaseSubmitted = {};
        const tierUnlockNote =
          completed === 1
            ? 'Tiers 3–4 Milestones Unlocked!'
            : completed === 2
              ? 'Tiers 5–6 Milestones Unlocked!'
              : completed === 3
                ? 'Tiers 7–8 Milestones Unlocked!'
                : 'Tier 9 Endgame Milestones Unlocked!';
        return `🚀 DCON-P${completed} LAUNCHING TO ORBIT! ${tierUnlockNote}`;
      } else if (!this.state.progression.charterCompleted) {
        this.state.progression.charterCompleted = true;
        return `★ ORBITAL PHASE 5 ROCKET LAUNCHING — TAU CETI CHARTER COMPLETE! ★`;
      }
    }
    return null;
  }

  private recordSinkPoints(points: number): number {
    this.state.progression.sinkPoints += points;
    let minted = 0;
    while (this.state.progression.sinkPoints >= getNextScripThreshold(this.state.progression.scripEarned)) {
      this.state.progression.sinkPoints -= getNextScripThreshold(this.state.progression.scripEarned);
      this.state.progression.scripEarned += 1;
      minted += 1;
    }
    return minted;
  }

  public getPlayer(playerId: string): PlayerState | undefined {
    return this.state.players[playerId];
  }

  public getSnapshot(): WorldState {
    return this.state;
  }

  private addItem(bag: Partial<Record<ItemId, number>>, item: ItemId, amount: number): void {
    bag[item] = (bag[item] ?? 0) + amount;
  }

  private removeItem(bag: Partial<Record<ItemId, number>>, item: ItemId, amount: number): void {
    const next = (bag[item] ?? 0) - amount;
    if (next <= 0) {
      delete bag[item];
    } else {
      bag[item] = next;
    }
  }
}
