import { ALL_TAU_CETI_ITEMS } from '../data/items/index';
import { ALL_TAU_CETI_RECIPES } from '../data/recipes/index';
import { FACTION_COLORS, ItemDefinition, MachineId, RecipeDefinition } from '../data/schema';
import {
  BeltBuildingType,
  BuildingCategory,
  BuildingDef,
  BuildingEntity,
  BuildingType,
  Dir,
  dirDelta,
  ItemDef,
  ItemId,
  MachineCategory,
  MinerBuildingType,
  PowerPoleBuildingType,
  RecipeDef,
  ResourceNode,
  TILE_SIZE,
  tileKey,
} from './types';

export const LAYER_LABELS: Record<number, string> = {
  0: 'Layer 0 — Tier 0 Onboarding',
  1: 'Layer 1 — Tier 1–2 Automation & Orbital Phase 1',
  2: 'Layer 2 — Tier 3–4 Thermal Power & Traxus Metallurgy',
  3: 'Layer 3 — Cradle Telemetry Lab (Faction Trees)',
  4: 'Layer 4 — Tier 5 Petro-Polymer Refining & Packaging',
  5: 'Layer 5 — Tier 6–7 Quad-Core Assembly & Cetinite Loop',
  6: 'Layer 6 — Tier 8 Cryo-Gases & Synchrotron',
  7: 'Layer 7 — Hazard Fission Power & Reprocessing',
  8: 'Layer 8 — Tier 9 Anomalous Compiler & Orbital Phase 5',
};

function inferBeltShape(item: ItemDefinition): ItemDef['shape'] {
  if (item.id.includes('rod') || item.id.includes('plasma_fil') || item.id === 'bio_raw') return 'rod';
  if (item.id.includes('wire') || item.id.includes('cable')) return 'coil';
  if (item.id.includes('frame') || item.id.includes('rotor') || item.id.includes('motor')) return 'frame';
  if (item.id.includes('plate') || item.id.includes('conc') || item.id.includes('sparkleaf')) return 'plate';
  switch (item.category) {
    case 'ore':
      return 'ore';
    case 'ingot':
    case 'fuel':
      return 'ingot';
    case 'electronics':
      return 'board';
    case 'quantum':
    case 'orbital':
      return 'core';
    default:
      return 'plate';
  }
}

function mapMachineIdToCategory(machineId: MachineId): MachineCategory {
  switch (machineId) {
    case 'thermal_kiln':
      return 'smelter';
    case 'alloy_crucible':
      return 'foundry';
    case 'auto_fabricator':
      return 'constructor';
    case 'quad_assembler':
      return 'manufacturer';
    case 'petro_separator':
      return 'refinery';
    case 'canister_sealer':
      return 'packager';
    case 'phase_reactor':
      return 'blender';
    case 'synchrotron':
      return 'synchrotron';
    case 'transmuter':
      return 'transmuter';
    case 'quantum_loom':
      return 'quantum_loom';
    case 'fission_reactor':
      return 'fission_reactor';
    case 'shell_armory':
      return 'shell_armory';
    default:
      return 'assembler';
  }
}

/**
 * Authoritative runtime item catalog derived directly from the Zod-validated Project Tau Ceti layers.
 */
export const ITEMS: Record<ItemId, ItemDef> = Object.fromEntries(
  ALL_TAU_CETI_ITEMS.map((item): [ItemId, ItemDef] => [
    item.id,
    {
      id: item.id,
      name: item.name,
      tier: item.layer,
      layer: item.layer,
      faction: item.faction,
      form: item.form,
      stackSize: item.stackSize,
      color: item.color ?? FACTION_COLORS[item.faction].primary,
      shape: inferBeltShape(item),
      category: item.category,
      energyMJ: item.energyMJ,
      radiationLevel: item.radiationLevel,
      sinkPoints: item.sinkPoints,
      acquisition: item.acquisition,
      isOrbitalPhasePart: item.isOrbitalPhasePart,
    },
  ])
);

/**
 * Authoritative runtime recipe list derived directly from `src/data/recipes/layer_*.ts`.
 */
export const RECIPES: RecipeDef[] = ALL_TAU_CETI_RECIPES.map((r: RecipeDefinition): RecipeDef => {
  const outputs = r.outputs.map((o) => ({ item: o.itemId, amount: o.amount }));
  return {
    id: r.id,
    name: r.name,
    tier: r.layer,
    layer: r.layer,
    machine: mapMachineIdToCategory(r.machine),
    machineId: r.machine,
    craftTime: r.cycleTimeSec,
    inputs: r.inputs.map((i) => ({ item: i.itemId, amount: i.amount })),
    output: outputs[0],
    outputs,
    powerMW: r.powerMW,
    unlockMilestoneId: r.unlockMilestoneId,
    isAlternate: r.isAlternate,
  };
});

export const RECIPES_BY_ID: Record<string, RecipeDef> = Object.fromEntries(
  RECIPES.map((r) => [r.id, r])
);

export function getRecipesForMachine(machine: MachineCategory): RecipeDef[] {
  return RECIPES.filter((r) => r.machine === machine);
}

/**
 * Solid combustible burn durations derived deterministically from each item's `energyMJ`.
 * Higher-density refined fuels (Unstable Biomass 180 MJ, Bio-Cell Briquette 450 MJ) burn proportionally longer.
 */
export const FUEL_BURN_SECONDS: Partial<Record<ItemId, number>> = Object.fromEntries(
  ALL_TAU_CETI_ITEMS.filter(
    (item) => item.form === 'SOLID' && typeof item.energyMJ === 'number' && item.energyMJ > 0 && item.category !== 'nuclear'
  ).map((item) => [item.id, Math.max(2, Math.round(item.energyMJ! / 15))])
);

/** Burn order: consume low-density raw flora before high-density refined Bio-Cell Briquettes. */
export const FUEL_PRIORITY: ItemId[] = ALL_TAU_CETI_ITEMS.filter(
  (item) => FUEL_BURN_SECONDS[item.id] !== undefined
)
  .sort((a, b) => (a.energyMJ ?? 0) - (b.energyMJ ?? 0))
  .map((item) => item.id);

/**
 * Universal fuel burn durations for the portable Drop-Drill Unit (`drop_drill`):
 * accepts ANY fuel item holdable in inventory (Bio, Carbonite, Packaged Liquid/Rocket/Ion Fuels & Nuclear Rods).
 */
export const ANY_FUEL_BURN_SECONDS: Partial<Record<ItemId, number>> = Object.fromEntries(
  ALL_TAU_CETI_ITEMS.filter(
    (item) => item.form === 'SOLID' && typeof item.energyMJ === 'number' && item.energyMJ > 0
  ).map((item) => [item.id, Math.max(4, Math.min(3600, Math.round(item.energyMJ! / 10)))])
);

export const ANY_FUEL_PRIORITY: ItemId[] = ALL_TAU_CETI_ITEMS.filter(
  (item) => ANY_FUEL_BURN_SECONDS[item.id] !== undefined
)
  .sort((a, b) => (a.energyMJ ?? 0) - (b.energyMJ ?? 0))
  .map((item) => item.id);

/** Internal ore hopper capacity of a deployed portable Drop-Drill Unit (2 stacks of 50). */
export const DROP_DRILL_MAX_BUFFER = 100;

export function getDropDrillRatePerMin(purity: 'impure' | 'normal' | 'pure'): number {
  return purity === 'pure' ? 90 : purity === 'normal' ? 60 : 30;
}

/** Escalating Black Market Deconstructor point threshold per Syndicate Scrip minted */
export function getNextScripThreshold(scripEarned: number): number {
  return 100 * (scripEarned + 1);
}

/** Maximum pressurized fluid buffer per pipe/extractor/fluid machine (in m³) */
export const MAX_FLUID_BUFFER = 50;

/** Thermal Generator (75 MW) solid fuel burn times (4s = 15 Carbonite/min at 100% load) */
export const THERMAL_FUEL_BURN_SECONDS: Partial<Record<ItemId, number>> = {
  ore_carbonite: 4,
  fuel_comp_carb: 8.4,
  part_coke: 2.4,
};

export function isFluidBuilding(type: BuildingType): boolean {
  return (
    type === 'fluid_extractor' ||
    type === 'well_pressurizer' ||
    type === 'pipe' ||
    type === 'coal_generator' ||
    type === 'refinery' ||
    type === 'packager' ||
    type === 'blender' ||
    type === 'synchrotron' ||
    type === 'transmuter' ||
    type === 'quantum_loom' ||
    type === 'fuel_generator' ||
    type === 'fission_reactor' ||
    type === 'missile_silo'
  );
}

export function isProcessorBuilding(type: BuildingType): boolean {
  return (
    type === 'smelter' ||
    type === 'foundry' ||
    type === 'constructor' ||
    type === 'assembler' ||
    type === 'manufacturer' ||
    type === 'refinery' ||
    type === 'packager' ||
    type === 'blender' ||
    type === 'synchrotron' ||
    type === 'transmuter' ||
    type === 'quantum_loom'
  );
}

export const MINER_TIERS: readonly MinerBuildingType[] = ['miner', 'miner_mk2', 'miner_mk3'];
export const BELT_TIERS: readonly BeltBuildingType[] = ['belt', 'belt_mk2', 'belt_mk3', 'belt_mk4', 'belt_mk5'];
export const POWER_POLE_TIERS: readonly PowerPoleBuildingType[] = ['power_pole', 'power_pole_mk2', 'power_pole_mk3'];

/** Canonical spacing between consecutive solid items riding a conveyor belt tile (0.40 tiles = 0.8m). */
export const BELT_ITEM_SPACING = 0.4;

export function isMinerType(type: BuildingType): type is MinerBuildingType {
  return type === 'miner' || type === 'miner_mk2' || type === 'miner_mk3';
}

export function isBeltType(type: BuildingType): type is BeltBuildingType {
  return (
    type === 'belt' ||
    type === 'belt_mk2' ||
    type === 'belt_mk3' ||
    type === 'belt_mk4' ||
    type === 'belt_mk5'
  );
}

export function isPowerPoleType(type: BuildingType): type is PowerPoleBuildingType {
  return type === 'power_pole' || type === 'power_pole_mk2' || type === 'power_pole_mk3';
}

export function getMinerTier(type: BuildingType): 1 | 2 | 3 {
  if (type === 'miner_mk3') return 3;
  if (type === 'miner_mk2') return 2;
  return 1;
}

/** Base items/min extracted at 100% clock before Sekiguchi Overclock Cores (Mk.1: 30/60/120, Mk.2: 60/120/240, Mk.3: 120/240/480). */
export function getMinerBaseRatePerMin(type: BuildingType, purity: ResourceNode['purity']): number {
  const purityBase = purity === 'pure' ? 120 : purity === 'normal' ? 60 : 30;
  const mult = type === 'miner_mk3' ? 4 : type === 'miner_mk2' ? 2 : 1;
  return purityBase * mult;
}

export function getBeltTier(type: BuildingType): 1 | 2 | 3 | 4 | 5 {
  if (type === 'belt_mk5') return 5;
  if (type === 'belt_mk4') return 4;
  if (type === 'belt_mk3') return 3;
  if (type === 'belt_mk2') return 2;
  return 1;
}

/** Deterministic conveyor throughput capacity in items/min across Mk.1–Mk.5. */
export function getBeltItemsPerMin(type: BuildingType): number {
  switch (type) {
    case 'belt_mk2':
      return 120;
    case 'belt_mk3':
      return 270;
    case 'belt_mk4':
      return 480;
    case 'belt_mk5':
      return 780;
    default:
      return 60;
  }
}

/** Conveyor belt travel speed in tiles/sec derived exactly so throughput = speed / BELT_ITEM_SPACING * 60 = items/min. */
export function getBeltSpeedTilesPerSec(type: BuildingType): number {
  return (getBeltItemsPerMin(type) / 60) * BELT_ITEM_SPACING;
}

export function getPowerPoleTier(type: BuildingType): 1 | 2 | 3 {
  if (type === 'power_pole_mk3') return 3;
  if (type === 'power_pole_mk2') return 2;
  return 1;
}

/** Maximum cable span in grid tiles (1 tile = 2m): Mk.1 = 16 (32m), Mk.2 = 20 (40m), Mk.3 = 26 (52m). */
export function getPowerPoleRangeTiles(type: BuildingType): number {
  if (type === 'power_pole_mk3') return 26;
  if (type === 'power_pole_mk2') return 20;
  return 16;
}

export function getUpgradeFamily(type: BuildingType): readonly BuildingType[] | null {
  if (isMinerType(type)) return MINER_TIERS;
  if (isBeltType(type)) return BELT_TIERS;
  if (isPowerPoleType(type)) return POWER_POLE_TIERS;
  return null;
}

export function canUpgradeBuildingInPlace(fromType: BuildingType, toType: BuildingType): boolean {
  if (fromType === toType) return false;
  if (isMinerType(fromType) && isMinerType(toType)) return true;
  if (isBeltType(fromType) && isBeltType(toType)) return true;
  if (isPowerPoleType(fromType) && isPowerPoleType(toType)) return true;
  return false;
}

export function isOverclockable(type: BuildingType): boolean {
  return (
    isMinerType(type) ||
    type === 'fluid_extractor' ||
    type === 'well_pressurizer' ||
    type === 'unit_fabricator' ||
    isProcessorBuilding(type)
  );
}

/** Fission Reactor (2,500 MW) fuel rod profiles (burn time + waste output; zero waste for Layer 8 Anomaly Rod) */
export const FISSION_FUEL_RODS: Record<
  ItemId,
  { burnSec: number; wasteItem: ItemId | null; wasteAmount: number }
> = {
  nuc_iso_rod: { burnSec: 300, wasteItem: 'nuc_iso_waste', wasteAmount: 50 },
  nuc_breed_rod: { burnSec: 600, wasteItem: 'nuc_breed_waste', wasteAmount: 10 },
  nuc_anom_rod: { burnSec: 60, wasteItem: null, wasteAmount: 0 },
};
export const LIQUID_GENERATOR_FUELS: Record<ItemId, number> = {
  fld_fuel: 20 / 60,       // 750 MJ -> 20 m³/min
  fld_biofuel: 20 / 60,    // 750 MJ -> 20 m³/min
  fld_hyperfuel: 7.5 / 60, // 2000 MJ -> 7.5 m³/min
  gas_rocket_fuel: 4.167 / 60, // 3600 MJ -> ~4.17 m³/min (Layer 6 ready)
  gas_ion_fuel: 3 / 60,    // 5000 MJ -> 3 m³/min (Layer 8 ready)
};

/** Each Sekiguchi Overclock Core adds +50% speed (0..3 -> 100%, 150%, 200%, 250%). */
export function getOverclockSpeedMult(cores: number): number {
  const clamped = Math.max(0, Math.min(3, Math.floor(cores)));
  return 1 + clamped * 0.5;
}

/** Realistic non-linear overclock power draw exponent (clock^1.3219). */
export function getOverclockPowerMult(cores: number): number {
  return Math.pow(getOverclockSpeedMult(cores), 1.3219);
}

export interface CradleResearchNode {
  id: string;
  name: string;
  faction: 'CYBERACME' | 'ARACHNE' | 'MIDA' | 'SEKIGUCHI';
  treeName: string;
  unlocksSummary: string;
  costs: Array<{ item: ItemId; amount: number }>;
}

/** Layer 3 Cradle Telemetry Lab — 4 Early Faction Side-Trees */
export const CRADLE_RESEARCH_NODES: CradleResearchNode[] = [
  // CYBERACME Aurelite Tree
  {
    id: 'cradle_aurelite_ingots',
    name: 'Aurelite Metallurgy',
    faction: 'CYBERACME',
    treeName: 'Aurelite Electronics',
    unlocksSummary: 'Aurelite Ingots & Anomalous Wire',
    costs: [{ item: 'ore_aurelite', amount: 10 }],
  },
  {
    id: 'cradle_aurelite_limiter',
    name: 'Logic Limiter Architecture',
    faction: 'CYBERACME',
    treeName: 'Aurelite Electronics',
    unlocksSummary: 'Logic Limiters & Smart Telemetry',
    costs: [
      { item: 'part_anom_wire', amount: 25 },
      { item: 'part_cuprite_foil', amount: 10 },
    ],
  },
  // ARACHNE Silicate Quartz Tree
  {
    id: 'cradle_quartz_crystal',
    name: 'Optic Lattice Cutting',
    faction: 'ARACHNE',
    treeName: 'Silicate Quartz',
    unlocksSummary: 'Optic Crystals & Refined Silica',
    costs: [{ item: 'ore_quartz', amount: 10 }],
  },
  {
    id: 'cradle_quartz_oscillator',
    name: 'Thoughtwave Resonance',
    faction: 'ARACHNE',
    treeName: 'Silicate Quartz',
    unlocksSummary: 'Thoughtwave Oscillators',
    costs: [
      { item: 'part_opt_crys', amount: 15 },
      { item: 'part_silica', amount: 20 },
    ],
  },
  // MIDA Sulfuric Brimstone Tree
  {
    id: 'cradle_mida_fuel',
    name: 'Compacted Thermal Fuel',
    faction: 'MIDA',
    treeName: 'Sulfuric Ordnance',
    unlocksSummary: 'Compacted Carbonite (630 MJ) & Volatile Compound',
    costs: [
      { item: 'ore_brimstone', amount: 10 },
      { item: 'ore_carbonite', amount: 10 },
    ],
  },
  {
    id: 'cradle_mida_breach',
    name: 'Breach & EMP Demolitions',
    faction: 'MIDA',
    treeName: 'Sulfuric Ordnance',
    unlocksSummary: 'Breach Charges & EMP Breach Charges',
    costs: [
      { item: 'ord_vol_comp', amount: 15 },
      { item: 'part_press_cond', amount: 10 },
    ],
  },
  // SEKIGUCHI Catalysts & Overclocking Tree
  {
    id: 'cradle_sekiguchi_overclock',
    name: 'Catalyst Overclocking',
    faction: 'SEKIGUCHI',
    treeName: 'Xenobiology & Overclock',
    unlocksSummary: 'Overclock Cores (+50%–+150% Machine Clock)',
    costs: [{ item: 'bio_catalyst', amount: 1 }],
  },
  {
    id: 'cradle_sekiguchi_synthsilk',
    name: 'Salvage Tissue & Synthsilk',
    faction: 'SEKIGUCHI',
    treeName: 'Xenobiology & Overclock',
    unlocksSummary: 'Genetic Telemetry Capsules (1,000 Sink Pts) & Synthsilk',
    costs: [{ item: 'bio_tissue', amount: 2 }],
  },
];

export interface PowerSpec {
  demandMW: number;
  capacityMW: number;
  maxConnections: number;
}

export const POWER_SPECS: Record<BuildingType, PowerSpec> = {
  miner: { demandMW: 5, capacityMW: 0, maxConnections: 1 },
  miner_mk2: { demandMW: 15, capacityMW: 0, maxConnections: 1 },
  miner_mk3: { demandMW: 45, capacityMW: 0, maxConnections: 1 },
  drop_drill: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  fluid_extractor: { demandMW: 20, capacityMW: 0, maxConnections: 1 },
  well_pressurizer: { demandMW: 150, capacityMW: 0, maxConnections: 1 },
  smelter: { demandMW: 4, capacityMW: 0, maxConnections: 1 },
  foundry: { demandMW: 16, capacityMW: 0, maxConnections: 1 },
  constructor: { demandMW: 4, capacityMW: 0, maxConnections: 1 },
  assembler: { demandMW: 15, capacityMW: 0, maxConnections: 1 },
  manufacturer: { demandMW: 55, capacityMW: 0, maxConnections: 1 },
  refinery: { demandMW: 30, capacityMW: 0, maxConnections: 1 },
  packager: { demandMW: 10, capacityMW: 0, maxConnections: 1 },
  blender: { demandMW: 75, capacityMW: 0, maxConnections: 1 },
  synchrotron: { demandMW: 500, capacityMW: 0, maxConnections: 1 },
  transmuter: { demandMW: 250, capacityMW: 0, maxConnections: 1 },
  quantum_loom: { demandMW: 1000, capacityMW: 0, maxConnections: 1 },
  belt: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  belt_mk2: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  belt_mk3: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  belt_mk4: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  belt_mk5: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  splitter: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  merger: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  train_track: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  train_station: { demandMW: 50, capacityMW: 0, maxConnections: 2 },
  train_locomotive: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  train_solid_car: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  train_liquid_car: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  pipe: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  storage: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  power_pole: { demandMW: 0, capacityMW: 0, maxConnections: 4 },
  power_pole_mk2: { demandMW: 0, capacityMW: 0, maxConnections: 7 },
  power_pole_mk3: { demandMW: 0, capacityMW: 0, maxConnections: 10 },
  solar_panel: { demandMW: 0, capacityMW: 12, maxConnections: 2 },
  biomass_burner: { demandMW: 0, capacityMW: 30, maxConnections: 1 },
  coal_generator: { demandMW: 0, capacityMW: 75, maxConnections: 1 },
  fuel_generator: { demandMW: 0, capacityMW: 250, maxConnections: 1 },
  fission_reactor: { demandMW: 0, capacityMW: 2500, maxConnections: 1 },
  orbital_uplink: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  sink: { demandMW: 10, capacityMW: 0, maxConnections: 1 },
  shell_armory: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  telemetry_lab: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  turret_kinetic: { demandMW: 8, capacityMW: 0, maxConnections: 1 },
  turret_rail: { demandMW: 28, capacityMW: 0, maxConnections: 1 },
  radar_tower: { demandMW: 20, capacityMW: 0, maxConnections: 1 },
  unit_fabricator: { demandMW: 35, capacityMW: 0, maxConnections: 1 },
  artillery_battery: { demandMW: 45, capacityMW: 0, maxConnections: 1 },
  missile_silo: { demandMW: 85, capacityMW: 0, maxConnections: 1 },
  point_defense: { demandMW: 30, capacityMW: 0, maxConnections: 1 },
  shield_generator: { demandMW: 28, capacityMW: 0, maxConnections: 1 },
  uesc_command_core: { demandMW: 0, capacityMW: 500, maxConnections: 6 },
  uesc_power_relay: { demandMW: 0, capacityMW: 250, maxConnections: 6 },
  uesc_node_extractor: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  foundation: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  ramp: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  glass_foundation: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  wall: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  window_wall: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  ramp_wall: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  blast_door: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  armored_fence: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
};

export function isPowerCapable(type: BuildingType): boolean {
  return POWER_SPECS[type].maxConnections > 0;
}

/** True for any building with active electronics, power generation/consumption, or grid wiring (susceptible to EMP shutdown & glitching). */
export function isElectronicallyEnabledBuilding(type: BuildingType): boolean {
  const spec = POWER_SPECS[type];
  return (
    spec.demandMW > 0 ||
    spec.capacityMW > 0 ||
    spec.maxConnections > 0 ||
    type === 'uesc_node_extractor' ||
    type === 'orbital_uplink' ||
    type === 'telemetry_lab' ||
    type === 'shell_armory'
  );
}

export const BUILDING_CATEGORIES: Array<{ id: 'all' | BuildingCategory; label: string }> = [
  { id: 'all', label: 'All Units' },
  { id: 'power', label: 'Power' },
  { id: 'extraction', label: 'Extraction' },
  { id: 'production', label: 'Production' },
  { id: 'logistics', label: 'Logistics' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'defense', label: 'Defense / War' },
  { id: 'storage', label: 'Storage' },
  { id: 'special', label: 'Special / Ops' },
];

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  miner: {
    type: 'miner',
    code: 'M-01',
    name: 'Extractor Mk.1',
    faction: 'TRAXUS',
    category: 'extraction',
    tier: 0,
    specs: '5 MW • Node-Locked • 30/60/120 /min',
    shortDesc: 'Tier 1 ore drill. Place on a Resource Node (or upgrade in-place to Mk.2 / Mk.3).',
    color: '#b8e617',
    requiresNode: true,
    costs: [{ item: 'part_deimos_plate', amount: 2 }],
  },
  miner_mk2: {
    type: 'miner_mk2',
    code: 'M-02',
    name: 'Extractor Mk.2',
    faction: 'CYBERACME',
    category: 'extraction',
    tier: 3,
    specs: '15 MW • 2× Output • 60/120/240 /min',
    shortDesc: 'Double-speed industrial bore drill. Click an existing Mk.1 Extractor to upgrade in-place.',
    color: '#15d4b6',
    requiresNode: true,
    costs: [
      { item: 'part_trax_beam', amount: 4 },
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'part_kin_rotor', amount: 2 },
    ],
  },
  miner_mk3: {
    type: 'miner_mk3',
    code: 'M-03',
    name: 'Extractor Mk.3',
    faction: 'ARACHNE',
    category: 'extraction',
    tier: 6,
    specs: '45 MW • 4× Output • 120/240/480 /min',
    shortDesc: 'Apex plasma-core deep extractor delivering up to 480 items/min (1,200/min at 250% OC). Upgrades in-place.',
    color: '#d946ef',
    requiresNode: true,
    costs: [
      { item: 'part_heavy_frame', amount: 4 },
      { item: 'part_servo_motor', amount: 4 },
      { item: 'elec_paradox', amount: 2 },
    ],
  },
  drop_drill: {
    type: 'drop_drill',
    code: 'DD-01',
    name: 'Drop-Drill Unit',
    faction: 'TRAXUS',
    category: 'extraction',
    tier: 0,
    specs: 'Any Fuel • Internal 100-Ore Hopper • 30/60/90 /min',
    shortDesc: 'Portable tripod bore drill. Deploy on any empty ore node, load any fuel, and collect extracted ore.',
    color: '#ee6e1e',
    requiresNode: true,
    costs: [{ item: 'eq_drop_drill', amount: 1 }],
  },
  fluid_extractor: {
    type: 'fluid_extractor',
    code: 'FE-02',
    name: 'Fluid Extractor FE-02',
    faction: 'NUCALORIC',
    category: 'extraction',
    tier: 2,
    specs: '20 MW • Basin/Fluid Node • 120 m³/m',
    shortDesc: 'Place on a Coolant Water Basin, Oil Seepage, or marsh pool to pump pressurized liquid.',
    color: '#38bdf8',
    requiresFluidNode: true,
    costs: [
      { item: 'part_cuprite_foil', amount: 4 },
      { item: 'part_reinf_plate', amount: 2 },
    ],
  },
  well_pressurizer: {
    type: 'well_pressurizer',
    code: 'WP-150',
    name: 'Resource Well Pressurizer WP-150',
    faction: 'ARACHNE',
    category: 'extraction',
    tier: 6,
    specs: '150 MW • Gas Well • 240 m³/m Zero-Lift',
    shortDesc: 'Place on a Cryo-Nitrogen Gas Well (N2) to pump zero-head-lift gas straight into Fluid Pipes.',
    color: '#c084fc',
    requiresGasWell: true,
    costs: [
      { item: 'elec_relay', amount: 2 },
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'part_servo_motor', amount: 4 },
    ],
  },
  belt: {
    type: 'belt',
    code: 'L-01',
    name: 'Conveyor Belt Mk.1',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 0,
    specs: '0 MW • 60 items/min • Auto-Curve & Ramp Snap',
    shortDesc: 'Baseline elevated conveyor moving 60 items/min. Drag over existing belts to upgrade tiers in-place.',
    color: '#b8e617',
    costs: [{ item: 'part_deimos_plate', amount: 1 }],
  },
  belt_mk2: {
    type: 'belt_mk2',
    code: 'L-02',
    name: 'Conveyor Belt Mk.2',
    faction: 'CYBERACME',
    category: 'logistics',
    tier: 1,
    specs: '0 MW • 120 items/min • 2× Speed',
    shortDesc: 'Reinforced Bio-Teal conveyor moving 120 items/min. Drag over Mk.1 belts to upgrade in-place.',
    color: '#15d4b6',
    costs: [{ item: 'part_reinf_plate', amount: 1 }],
  },
  belt_mk3: {
    type: 'belt_mk3',
    code: 'L-03',
    name: 'Conveyor Belt Mk.3',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 2,
    specs: '0 MW • 270 items/min • Steel Track',
    shortDesc: 'High-speed Traxus Steel conveyor moving 270 items/min for mid-game smelters and Mk.2 extractors.',
    color: '#f97316',
    costs: [{ item: 'part_trax_beam', amount: 1 }],
  },
  belt_mk4: {
    type: 'belt_mk4',
    code: 'L-04',
    name: 'Conveyor Belt Mk.4',
    faction: 'CYBERACME',
    category: 'logistics',
    tier: 4,
    specs: '0 MW • 480 items/min • Armored Rail',
    shortDesc: 'Armored Cyan high-throughput conveyor moving 480 items/min, matching a Pure Mk.3 Extractor.',
    color: '#38bdf8',
    costs: [{ item: 'part_armor_beam', amount: 1 }],
  },
  belt_mk5: {
    type: 'belt_mk5',
    code: 'L-05',
    name: 'Conveyor Belt Mk.5',
    faction: 'SEKIGUCHI',
    category: 'logistics',
    tier: 6,
    specs: '0 MW • 780 items/min • Mag-Lev Track',
    shortDesc: 'Apex Cetinite mag-lev conveyor moving 780 items/min for overclocked endgame megafactories.',
    color: '#d946ef',
    costs: [{ item: 'part_clad_cet', amount: 1 }],
  },
  splitter: {
    type: 'splitter',
    code: 'L-06',
    name: 'Conveyor Splitter L-06',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 0,
    specs: '0 MW • 1 IN → 3 OUT • Round-Robin',
    shortDesc: 'Splits 1 incoming conveyor belt evenly across up to 3 outputs (front, left, right), skipping full or disconnected ports.',
    color: '#b8e617',
    costs: [
      { item: 'part_deimos_plate', amount: 2 },
      { item: 'part_cond_cable', amount: 2 },
    ],
  },
  merger: {
    type: 'merger',
    code: 'L-07',
    name: 'Conveyor Merger L-07',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 0,
    specs: '0 MW • 3 IN → 1 OUT • Fair Merge',
    shortDesc: 'Merges up to 3 incoming conveyor belts (back, left, right) cleanly into 1 outgoing belt in fair round-robin order.',
    color: '#15d4b6',
    costs: [
      { item: 'part_deimos_plate', amount: 2 },
      { item: 'part_cond_cable', amount: 2 },
    ],
  },
  pipe: {
    type: 'pipe',
    code: 'P-04',
    name: 'Fluid Pipe P-04',
    faction: 'NUCALORIC',
    category: 'logistics',
    tier: 2,
    specs: '0 MW • 300 m³/min • Auto-Connect',
    shortDesc: 'Carries pressurized Coolant Water, fuels, and gases between extractors, generators, and reactors.',
    color: '#38bdf8',
    costs: [{ item: 'part_deimos_plate', amount: 2 }],
  },
  train_track: {
    type: 'train_track',
    code: 'TR-00',
    name: 'Maglev Unirail TR-00',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 3,
    specs: '0 MW • Ground & Viaduct Spline • Auto-Snap',
    shortDesc: 'Click start and end to lay smooth straight or curved Maglev Unirail guideways. Snaps cleanly to rail ends and TS-01 stations.',
    color: '#18d8c0',
    costs: [
      { item: 'part_trax_beam', amount: 2 },
      { item: 'part_deimos_plate', amount: 2 },
    ],
  },
  train_station: {
    type: 'train_station',
    code: 'TS-01',
    name: 'Maglev Freight Station TS-01',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 3,
    specs: '50 MW • 9×9 Portal • Dual-Side Solid Vault & Fluid Tank (2+2 Belt, 2+2 Pipe)',
    shortDesc: 'Monumental drive-through Maglev Freight Terminal with overhead cargo lifting arm, opposite-side Belt IN/OUT & Pipe IN/OUT ports, dedicated Solid Vault & Fluid Tank, and snap-ready built-in rail.',
    color: '#b8e617',
    costs: [
      { item: 'part_trax_beam', amount: 18 },
      { item: 'part_poly_conc', amount: 24 },
      { item: 'part_cond_cable', amount: 12 },
    ],
  },
  train_locomotive: {
    type: 'train_locomotive',
    code: 'TR-01',
    name: 'Maglev Locomotive TR-01',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 3,
    specs: 'Push-Pull Engine • Snaps to TR-00 & TS-01 Rail',
    shortDesc: 'Autonomous bi-directional Maglev Unirail locomotive. Aim at any TR-00 rail or TS-01 station to snap and couple.',
    color: '#ff6a13',
    costs: [
      { item: 'part_trax_beam', amount: 12 },
      { item: 'part_reinf_plate', amount: 10 },
      { item: 'part_cond_cable', amount: 10 },
    ],
  },
  train_solid_car: {
    type: 'train_solid_car',
    code: 'TR-02',
    name: 'Solid Cargo Car TR-02',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 3,
    specs: 'Bulk Solid Vault • Auto-Couples to Consists',
    shortDesc: 'Armored solid-freight Maglev railcar with top sliding cargo hatches. Snaps onto TR-00 rail and auto-couples next to TR-01.',
    color: '#eceff2',
    costs: [
      { item: 'part_trax_beam', amount: 8 },
      { item: 'part_deimos_plate', amount: 12 },
    ],
  },
  train_liquid_car: {
    type: 'train_liquid_car',
    code: 'TR-03',
    name: 'Liquid Tanker Car TR-03',
    faction: 'NUCALORIC',
    category: 'logistics',
    tier: 3,
    specs: 'Pressurized Fluid Tank • Auto-Couples to Consists',
    shortDesc: 'Pressurized Bio-Teal Maglev fluid tanker car. Snaps onto TR-00 rail and auto-couples flush with existing train cars.',
    color: '#18d8c0',
    costs: [
      { item: 'part_trax_beam', amount: 8 },
      { item: 'part_deimos_plate', amount: 10 },
    ],
  },
  smelter: {
    type: 'smelter',
    code: 'S-09',
    name: 'Thermal Kiln S-09',
    faction: 'TRAXUS',
    category: 'production',
    tier: 0,
    specs: '4 MW • 1 Solid In • Ore Smelting',
    shortDesc: 'Refines raw Ferrite & Cuprite Ore into Traxus ingots. Requires power cable connection.',
    color: '#e62e4d',
    costs: [
      { item: 'part_deimos_plate', amount: 3 },
      { item: 'part_deimos_rod', amount: 2 },
    ],
  },
  foundry: {
    type: 'foundry',
    code: 'AC-16',
    name: 'Alloy Crucible AC-16',
    faction: 'TRAXUS',
    category: 'production',
    tier: 2,
    specs: '16 MW • 2 Solid In • Traxus Steel',
    shortDesc: 'Fuses two solid streams (Ferrite + Carbonite) into Traxus Steel and advanced alloy ingots.',
    color: '#f97316',
    costs: [
      { item: 'part_poly_conc', amount: 6 },
      { item: 'part_deimos_rod', amount: 6 },
    ],
  },
  constructor: {
    type: 'constructor',
    code: 'C-35',
    name: 'Auto-Fabricator C-35',
    faction: 'TRAXUS',
    category: 'production',
    tier: 0,
    specs: '4 MW • 1 Solid In • Basic Parts',
    shortDesc: 'Fabricates plates, rods, filaments, wire, cable, poly-concrete, and bio-cells.',
    color: '#eceff2',
    costs: [
      { item: 'part_deimos_plate', amount: 4 },
      { item: 'part_alt_wire', amount: 4 },
    ],
  },
  assembler: {
    type: 'assembler',
    code: 'A-77',
    name: 'Dual-Feed Integrator A-77',
    faction: 'CYBERACME',
    category: 'production',
    tier: 1,
    specs: '15 MW • 2 Solid In • Multi-Part',
    shortDesc: 'Combines two solid streams into Reinforced Chassis Plates and advanced sub-assemblies.',
    color: '#15d4b6',
    costs: [
      { item: 'part_reinf_plate', amount: 2 },
      { item: 'part_alt_wire', amount: 6 },
    ],
  },
  refinery: {
    type: 'refinery',
    code: 'PB-30',
    name: 'Petro-Bio Separator PB-30',
    faction: 'NUCALORIC',
    category: 'production',
    tier: 4,
    specs: '30 MW • 1S+1F In → 1S+1F Out',
    shortDesc: 'Refines Synthetic Crude into Polymer, Elastomer & Fuel with live byproduct backpressure.',
    color: '#7e22ce',
    costs: [
      { item: 'part_press_cond', amount: 6 },
      { item: 'part_cuprite_foil', amount: 6 },
      { item: 'part_reinf_plate', amount: 4 },
    ],
  },
  packager: {
    type: 'packager',
    code: 'CS-10',
    name: 'Canister Sealer CS-10',
    faction: 'NUCALORIC',
    category: 'production',
    tier: 4,
    specs: '10 MW • Reversible Fluid Packaging',
    shortDesc: 'Seals piped liquids into belt-ready Pressure Canisters or unpacks canisters back to pipes.',
    color: '#38bdf8',
    costs: [
      { item: 'part_trax_beam', amount: 4 },
      { item: 'part_polymer', amount: 6 },
    ],
  },
  manufacturer: {
    type: 'manufacturer',
    code: 'QA-55',
    name: 'Quad-Core Assembler QA-55',
    faction: 'CYBERACME',
    category: 'production',
    tier: 5,
    specs: '55 MW • 4 Solid In • Supercomputers',
    shortDesc: 'Combines up to 4 solid streams into Heavy Frames, Compute Cores, Supercomputers & Phase 3–5 drives.',
    color: '#06b6d4',
    costs: [
      { item: 'part_servo_motor', amount: 2 },
      { item: 'part_polymer', amount: 10 },
      { item: 'part_cond_cable', amount: 12 },
    ],
  },
  blender: {
    type: 'blender',
    code: 'PM-75',
    name: 'Phase-Mix Reactor PM-75',
    faction: 'SEKIGUCHI',
    category: 'production',
    tier: 5,
    specs: '75 MW • 2S+2F In → 1S+1F Out',
    shortDesc: 'High-pressure multi-phase mixer for Volt Batteries, Cryo-Cooling, Rocket Fuel & Isotope cells.',
    color: '#22c55e',
    costs: [
      { item: 'part_heavy_frame', amount: 2 },
      { item: 'elec_compute', amount: 2 },
      { item: 'part_clad_cet', amount: 8 },
    ],
  },
  synchrotron: {
    type: 'synchrotron',
    code: 'SC-500',
    name: 'Synchrotron Collider SC-500',
    faction: 'ARACHNE',
    category: 'production',
    tier: 6,
    specs: '250–1,500 MW Oscillating • 2S+1F In',
    shortDesc: 'High-energy particle accelerator synthesizing Neutron Cores, Carbon-Diamonds & Dark-Space Crystals.',
    color: '#d946ef',
    costs: [
      { item: 'part_fused_frame', amount: 2 },
      { item: 'part_cryo_cool', amount: 4 },
      { item: 'elec_paradox', amount: 2 },
    ],
  },
  transmuter: {
    type: 'transmuter',
    code: 'AT-250',
    name: 'Anomaly Transmuter AT-250',
    faction: 'COMPILER',
    category: 'production',
    tier: 8,
    specs: '250 MW • 0–2 Solid In → 1 Out',
    shortDesc: 'Compiler matter converter exciting power-only Photonic Gas, Dark-Space Residue, Chrono-Crystals & Jjaro Alloy.',
    color: '#8b5cf6',
    costs: [
      { item: 'part_fused_frame', amount: 2 },
      { item: 'elec_fluctuator', amount: 4 },
      { item: 'elec_paradox', amount: 2 },
    ],
  },
  quantum_loom: {
    type: 'quantum_loom',
    code: 'QL-1000',
    name: 'Quantum Loom QL-1000',
    faction: 'COMPILER',
    category: 'production',
    tier: 8,
    specs: '0–2,000 MW Surges • 3S+1G In → 1S+1G Out',
    shortDesc: 'Apex Jjaro quantum encoder forging Neural-Quantum Cores, Anomaly Rods, Synthetic Overclock Cores & Phase 5 Payloads.',
    color: '#ec4899',
    costs: [
      { item: 'part_jjaro_mesh', amount: 8 },
      { item: 'part_chrono', amount: 6 },
      { item: 'elec_fluctuator', amount: 4 },
      { item: 'part_cryo_cool', amount: 4 },
    ],
  },
  storage: {
    type: 'storage',
    code: 'ST-08',
    name: 'Crate ST-08',
    faction: 'TRAXUS',
    category: 'storage',
    tier: 0,
    specs: '24 Slots (50/stack) • 1,200 Max',
    shortDesc: 'Stores stacked items in a 6×4 Marathon cargo grid and feeds forward if belted.',
    color: '#d9e2ec',
    costs: [{ item: 'part_deimos_plate', amount: 4 }],
  },
  power_pole: {
    type: 'power_pole',
    code: 'P-01',
    name: 'Power Pole Mk.1',
    faction: 'CYBERACME',
    category: 'power',
    tier: 0,
    specs: '4 Cable Ports • 32m Span',
    shortDesc: 'Standard 4-port grid relay. Aim Mk.2/Mk.3 poles directly at this pole to upgrade while keeping wires.',
    color: '#15d4b6',
    costs: [
      { item: 'part_deimos_rod', amount: 2 },
      { item: 'part_alt_wire', amount: 2 },
    ],
  },
  power_pole_mk2: {
    type: 'power_pole_mk2',
    code: 'P-02',
    name: 'Power Pole Mk.2',
    faction: 'TRAXUS',
    category: 'power',
    tier: 2,
    specs: '7 Cable Ports • 40m Span',
    shortDesc: 'Upgraded heavy distribution mast accepting 7 simultaneous cables across longer 40m spans.',
    color: '#facc15',
    costs: [
      { item: 'part_trax_beam', amount: 2 },
      { item: 'part_poly_conc', amount: 2 },
      { item: 'part_cond_cable', amount: 4 },
    ],
  },
  power_pole_mk3: {
    type: 'power_pole_mk3',
    code: 'P-03',
    name: 'Power Pole Mk.3',
    faction: 'CYBERACME',
    category: 'power',
    tier: 5,
    specs: '10 Cable Ports • 52m Span',
    shortDesc: 'High-voltage corporate pylon supporting 10 cable connections across long 52m frontier spans.',
    color: '#38bdf8',
    costs: [
      { item: 'part_armor_beam', amount: 4 },
      { item: 'part_cond_cable', amount: 6 },
      { item: 'elec_fractal', amount: 2 },
    ],
  },
  biomass_burner: {
    type: 'biomass_burner',
    code: 'G-01',
    name: 'Biomass Burner G-01',
    faction: 'NUCALORIC',
    category: 'power',
    tier: 0,
    specs: '30 MW Output • NuCaloric Bio-Fuel',
    shortDesc: 'Burns Tau-Ceti Biomass, Raw Sparkleaf, Unstable Biomass, or Bio-Cell Briquettes for 30 MW.',
    color: '#b8e617',
    costs: [
      { item: 'part_deimos_plate', amount: 4 },
      { item: 'part_alt_wire', amount: 4 },
    ],
  },
  solar_panel: {
    type: 'solar_panel',
    code: 'SP-12',
    name: 'Solar Array SP-12',
    faction: 'CYBERACME',
    category: 'power',
    tier: 1,
    specs: '+12 MW Output • Fuel-Free • 2 Cable Ports',
    shortDesc: 'Low-output renewable photovoltaic array. Daisy-chain panels together to build a large fuel-free solar farm.',
    color: '#38bdf8',
    costs: [
      { item: 'part_deimos_plate', amount: 4 },
      { item: 'part_cuprite_foil', amount: 2 },
      { item: 'part_alt_wire', amount: 6 },
    ],
  },
  coal_generator: {
    type: 'coal_generator',
    code: 'TG-75',
    name: 'Thermal Generator TG-75',
    faction: 'TRAXUS',
    category: 'power',
    tier: 2,
    specs: '75 MW Output • Carbonite + 45 m³/m H2O',
    shortDesc: 'Automated thermal plant burning Carbonite Ore + piped Coolant Water for 75 MW continuous power.',
    color: '#f97316',
    costs: [
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'part_cond_cable', amount: 6 },
      { item: 'part_poly_conc', amount: 8 },
    ],
  },
  fuel_generator: {
    type: 'fuel_generator',
    code: 'FG-250',
    name: 'Fuel-Powered Generator FG-250',
    faction: 'NUCALORIC',
    category: 'power',
    tier: 4,
    specs: '250 MW Output • Combustion / Hyper-Fuel',
    shortDesc: 'High-output liquid/gas turbine burning piped Combustion Fuel, Bio-Fuel, or Hyper-Fuel for 250 MW.',
    color: '#f59e0b',
    costs: [
      { item: 'part_servo_motor', amount: 2 },
      { item: 'part_armor_beam', amount: 4 },
      { item: 'part_elastomer', amount: 6 },
    ],
  },
  fission_reactor: {
    type: 'fission_reactor',
    code: 'FR-2500',
    name: 'Fission Reactor FR-2500',
    faction: 'MIDA',
    category: 'power',
    tier: 7,
    specs: '2,500 MW Output • Fuel Rods + 240 m³/m H2O',
    shortDesc: 'Hazard nuclear reactor burning Isotope, Breeder, or zero-waste Anomaly Rods. Ejects radioactive waste.',
    color: '#a3e635',
    costs: [
      { item: 'part_poly_conc', amount: 25 },
      { item: 'part_heavy_frame', amount: 4 },
      { item: 'elec_paradox', amount: 2 },
      { item: 'part_em_rod', amount: 6 },
    ],
  },
  orbital_uplink: {
    type: 'orbital_uplink',
    code: 'DCON-01',
    name: 'Orbital DCON Uplink',
    faction: 'CYBERACME',
    category: 'special',
    tier: 1,
    specs: '0 MW • Belt & Manual Charter Delivery',
    shortDesc: 'Delivers Orbital Phase 1–5 parts to complete the Tau Ceti Charter. Accepts belts or manual loads.',
    color: '#15d4b6',
    costs: [
      { item: 'part_poly_conc', amount: 10 },
      { item: 'part_deimos_plate', amount: 8 },
      { item: 'part_cond_cable', amount: 4 },
    ],
  },
  sink: {
    type: 'sink',
    code: 'BM-09',
    name: 'Black Market Deconstructor',
    faction: 'TRAXUS',
    category: 'special',
    tier: 1,
    specs: '10 MW • Surplus Shredder → Scrip',
    shortDesc: 'Shreds surplus solid items fed by belt or hand to generate Syndicate Scrip (curr_scrip).',
    color: '#f97316',
    costs: [
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'part_cond_cable', amount: 6 },
      { item: 'part_poly_conc', amount: 8 },
    ],
  },
  shell_armory: {
    type: 'shell_armory',
    code: 'SA-04',
    name: 'Runner Shell Armory',
    faction: 'ARACHNE',
    category: 'special',
    tier: 1,
    specs: '0 MW • Up to 4 Inputs • Runner Gear',
    shortDesc: 'Fabricates Drop-Drills, Kinetic Cutters, Bio-Patch Kits, Telemetry Scanners, and suits.',
    color: '#d946ef',
    costs: [
      { item: 'part_deimos_plate', amount: 6 },
      { item: 'part_deimos_rod', amount: 6 },
    ],
  },
  telemetry_lab: {
    type: 'telemetry_lab',
    code: 'CTL-03',
    name: 'Cradle Telemetry Lab',
    faction: 'SEKIGUCHI',
    category: 'special',
    tier: 3,
    specs: '0 MW • 4 Faction Research Trees',
    shortDesc: 'Analyzes Aurelite, Silicate Quartz, Brimstone, and Sekiguchi Catalysts across faction research trees.',
    color: '#22c55e',
    costs: [
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'part_cond_cable', amount: 6 },
      { item: 'part_alt_wire', amount: 12 },
    ],
  },
  turret_kinetic: {
    type: 'turret_kinetic',
    code: 'DT-01',
    name: 'Kinetic Auto-Turret DT-01',
    faction: 'MIDA',
    category: 'defense',
    tier: 1,
    specs: '8 MW • Belt-Fed Ammo • 38m Range',
    shortDesc: 'Automated base-defense turret. Belt in Kinetic Spikes or Pulse Ammo and wire power to shred incoming UESC raiders.',
    color: '#b8e617',
    costs: [
      { item: 'part_reinf_plate', amount: 4 },
      { item: 'part_kin_rotor', amount: 4 },
      { item: 'part_alt_wire', amount: 6 },
    ],
  },
  turret_rail: {
    type: 'turret_rail',
    code: 'DT-02',
    name: 'Heavy Rail Turret DT-02',
    faction: 'CYBERACME',
    category: 'defense',
    tier: 4,
    specs: '28 MW • Armor-Piercing Rail • 60m Range',
    shortDesc: 'High-voltage railgun defense turret with shock-stun impact. Belt in Kinetic Spikes, Pulse Ammo, or Cluster Charges.',
    color: '#38bdf8',
    costs: [
      { item: 'part_trax_beam', amount: 6 },
      { item: 'part_servo_motor', amount: 4 },
      { item: 'elec_logic_lim', amount: 4 },
    ],
  },
  radar_tower: {
    type: 'radar_tower',
    code: 'RD-01',
    name: 'Tactical Radar Tower RD-01',
    faction: 'CYBERACME',
    category: 'defense',
    tier: 2,
    specs: '20 MW • 240m Ground / 320m Air-Defense Data-Link',
    shortDesc: 'Tall rotating telemetry dish revealing hostile squads across 240m AND cueing friendly CIWS-01 turrets to 155m range with smart multi-target de-confliction.',
    color: '#15d4b6',
    costs: [
      { item: 'part_reinf_plate', amount: 6 },
      { item: 'part_cond_cable', amount: 8 },
      { item: 'part_kin_rotor', amount: 2 },
    ],
  },
  unit_fabricator: {
    type: 'unit_fabricator',
    code: 'UF-01',
    name: 'Unit Fabricator Bay UF-01',
    faction: 'TRAXUS',
    category: 'defense',
    tier: 2,
    specs: '35 MW • 3 Belt In • Autonomous Robot Army',
    shortDesc: 'Belt-fed robotics hangar manufacturing Skitter Drones, ForgeGuard Striders, Siege Breachers & Compiler Apex Mechs. Command squads from 02 TACTICAL MAP.',
    color: '#b8e617',
    costs: [
      { item: 'part_reinf_plate', amount: 6 },
      { item: 'part_trax_beam', amount: 4 },
      { item: 'part_kin_rotor', amount: 4 },
      { item: 'part_cond_cable', amount: 8 },
    ],
  },
  artillery_battery: {
    type: 'artillery_battery',
    code: 'HT-155',
    name: 'Heavy Artillery Battery HT-155',
    faction: 'MIDA',
    category: 'defense',
    tier: 3,
    specs: '45 MW • Belt-Fed Shells • 45–420m Range',
    shortDesc: 'Colossal 155mm rotating howitzer firing parabolic HE, Cluster, or EMP barrages across 420m. Target fire missions from 02 TACTICAL MAP or enable Auto-Fire.',
    color: '#f97316',
    costs: [
      { item: 'part_trax_beam', amount: 8 },
      { item: 'part_reinf_plate', amount: 8 },
      { item: 'part_kin_rotor', amount: 6 },
      { item: 'part_press_cond', amount: 6 },
    ],
  },
  missile_silo: {
    type: 'missile_silo',
    code: 'MS-01',
    name: 'Strategic Missile Silo MS-01',
    faction: 'MIDA',
    category: 'defense',
    tier: 5,
    specs: '85 MW • 3 Belt + 1 Pipe • Map-Wide Strike',
    shortDesc: 'Armored vertical ICBM launch silo fueled by piped Rocket/Ion/Hyper-Fuel and belted Hull + Guidance + HE/EMP/Fission Warheads. Launch map-wide strikes from 02 TACTICAL MAP.',
    color: '#e62e4d',
    costs: [
      { item: 'part_heavy_frame', amount: 6 },
      { item: 'elec_compute', amount: 4 },
      { item: 'part_armor_beam', amount: 10 },
      { item: 'part_poly_conc', amount: 20 },
    ],
  },
  point_defense: {
    type: 'point_defense',
    code: 'CIWS-01',
    name: 'Point-Defense Interceptor CIWS-01',
    faction: 'CYBERACME',
    category: 'defense',
    tier: 5,
    specs: '30 MW • 85m LOS / 155m w/ RD-01 Radar Link',
    shortDesc: 'High-rate-of-fire rotary flak interceptor engaging clear-LOS shells & missiles within 85m solo, or up to 155m with smart multi-target splitting when linked to a friendly RD-01 Radar Tower.',
    color: '#38bdf8',
    costs: [
      { item: 'part_clad_cet', amount: 6 },
      { item: 'part_servo_motor', amount: 4 },
      { item: 'elec_compute', amount: 2 },
    ],
  },
  shield_generator: {
    type: 'shield_generator',
    code: 'SG-01',
    name: 'Dome Shield Generator SG-01',
    faction: 'CYBERACME',
    category: 'defense',
    tier: 4,
    specs: '15–224 MW • Adjustable 12–64m Dome',
    shortDesc: 'Projects an adjustable Bio-Teal geodesic force-field dome blocking hostile fire, artillery & missiles. Press [E] to tune dome radius — larger domes require more MW.',
    color: '#18d8c0',
    costs: [
      { item: 'part_heavy_frame', amount: 4 },
      { item: 'part_clad_cet', amount: 4 },
      { item: 'elec_compute', amount: 2 },
      { item: 'part_cond_cable', amount: 12 },
    ],
  },
  uesc_command_core: {
    type: 'uesc_command_core',
    code: 'HQ-07',
    name: 'UESC Sector 07 Command Core',
    faction: 'MIDA',
    category: 'defense',
    tier: 9,
    specs: '3,500 HP • Primary UESC War Objective',
    shortDesc: 'Central command bastion of UESC Sector 07. Destroying it neutralizes all UESC raids and territory expansion.',
    color: '#e62e4d',
    aiOnly: true,
    costs: [
      { item: 'part_heavy_frame', amount: 12 },
      { item: 'elec_compute', amount: 8 },
      { item: 'part_trax_beam', amount: 16 },
    ],
  },
  uesc_power_relay: {
    type: 'uesc_power_relay',
    code: 'PR-07',
    name: 'UESC Sector 07 Power Relay',
    faction: 'MIDA',
    category: 'defense',
    tier: 9,
    specs: '420 HP • UESC Grid Efficiency Node',
    shortDesc: 'Powers UESC Sector 07 military operations. Destroying relays slows UESC raid production and expansion.',
    color: '#e62e4d',
    aiOnly: true,
    costs: [
      { item: 'part_reinf_plate', amount: 8 },
      { item: 'part_cond_cable', amount: 12 },
      { item: 'elec_logic_lim', amount: 4 },
    ],
  },
  uesc_node_extractor: {
    type: 'uesc_node_extractor',
    code: 'EX-07',
    name: 'UESC Forward Node Extractor',
    faction: 'MIDA',
    category: 'defense',
    tier: 9,
    specs: '500 HP • Locks Contested Resource Node',
    shortDesc: 'Hostile UESC extraction rig occupying a resource deposit. Destroy it to reclaim the node and starve UESC income.',
    color: '#e62e4d',
    aiOnly: true,
    costs: [
      { item: 'part_reinf_plate', amount: 6 },
      { item: 'part_trax_beam', amount: 4 },
      { item: 'part_kin_rotor', amount: 4 },
    ],
  },
  foundation: {
    type: 'foundation',
    code: 'AR-01',
    name: 'Foundation Deck AR-01',
    faction: 'TRAXUS',
    category: 'architecture',
    tier: 0,
    specs: '260 HP • 4m × 2m × 4m • Heavy 2×2 Floor Deck',
    shortDesc: 'Monumental ribbed poly-concrete 2×2 floor block. Snap flat factory levels across uneven terrain and stack multi-story floors.',
    color: '#525b66',
    costs: [{ item: 'part_poly_conc', amount: 2 }],
  },
  ramp: {
    type: 'ramp',
    code: 'AR-02',
    name: 'Ramp Block AR-02',
    faction: 'TRAXUS',
    category: 'architecture',
    tier: 0,
    specs: '220 HP • 4m × 2m • 26.6° Incline • Belt & Pipe Snap',
    shortDesc: 'Wide 2×2 industrial incline ramp with traction treads. Belts and pipes automatically tilt to hug the ramp slope.',
    color: '#6b7280',
    costs: [{ item: 'part_poly_conc', amount: 2 }],
  },
  glass_foundation: {
    type: 'glass_foundation',
    code: 'AR-03',
    name: 'Glass Foundation AR-03',
    faction: 'CYBERACME',
    category: 'architecture',
    tier: 1,
    specs: '160 HP • 4m × 2m × 4m • Observation Deck',
    shortDesc: 'Steel-framed 2×2 armored glass floor deck with amber truss underside for multi-level factory skybridges.',
    color: '#38bdf8',
    costs: [
      { item: 'part_deimos_plate', amount: 2 },
      { item: 'part_poly_conc', amount: 1 },
    ],
  },
  wall: {
    type: 'wall',
    code: 'AR-04',
    name: 'Factory Wall AR-04',
    faction: 'TRAXUS',
    category: 'architecture',
    tier: 0,
    specs: '300 HP • 4m × 4m • Standard Edge-Snapped Wall',
    shortDesc: 'Monumental amber-orange structural factory wall that snaps flush to 2×2 foundation edges and stacks vertically.',
    color: '#f59e0b',
    costs: [
      { item: 'part_poly_conc', amount: 1 },
      { item: 'part_deimos_plate', amount: 1 },
    ],
  },
  window_wall: {
    type: 'window_wall',
    code: 'AR-05',
    name: 'Glass Window Wall AR-05',
    faction: 'CYBERACME',
    category: 'architecture',
    tier: 1,
    specs: '160 HP • 4m × 4m • Mullioned Panoramic Glass',
    shortDesc: 'Full-scale dark-framed architectural glass wall panel for enclosed observation halls, catwalks, and skyboxes.',
    color: '#60a5fa',
    costs: [
      { item: 'part_deimos_plate', amount: 2 },
      { item: 'part_poly_conc', amount: 1 },
    ],
  },
  ramp_wall: {
    type: 'ramp_wall',
    code: 'AR-06',
    name: 'Ramp Wall AR-06',
    faction: 'TRAXUS',
    category: 'architecture',
    tier: 0,
    specs: '200 HP • 4m × 2m • Sloped Ramp Side Enclosure',
    shortDesc: 'Angled side-wall and railing wedge matching the 4m × 2m ramp incline to seal stairwells and elevated ramps.',
    color: '#f59e0b',
    costs: [{ item: 'part_deimos_plate', amount: 1 }],
  },
  blast_door: {
    type: 'blast_door',
    code: 'AR-07',
    name: 'Armored Blast Door AR-07',
    faction: 'TRAXUS',
    category: 'architecture',
    tier: 0,
    specs: '1,500 HP • 4m × 4m • Fortified Bulkhead • [E]',
    shortDesc:
      'Heavy military vertical-lift armored bulkhead door with 5× standard wall integrity. Seals out enemy fire when closed and raises cleanly overhead when opened.',
    color: '#b8e617',
    costs: [
      { item: 'part_deimos_plate', amount: 3 },
      { item: 'part_poly_conc', amount: 1 },
      { item: 'part_alt_wire', amount: 1 },
    ],
  },
  armored_fence: {
    type: 'armored_fence',
    code: 'AR-08',
    name: 'Armored Perimeter Fence AR-08',
    faction: 'TRAXUS',
    category: 'architecture',
    tier: 0,
    specs: '1,200 HP • 4m × 4m • Heavy Ballistic Perimeter',
    shortDesc:
      'Fortified full wall-height ballistic-glass perimeter barrier with 4× standard wall integrity. Soaks heavy UESC fire while preserving sightlines.',
    color: '#15d4b6',
    costs: [
      { item: 'part_deimos_plate', amount: 2 },
      { item: 'part_poly_conc', amount: 1 },
    ],
  },
};

export const BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS).filter((b) => !b.aiOnly);
export const ALL_BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS);

/**
 * Every solid crafting, building, ore, ingot, fuel, electronics, packaged, nuclear, quantum & orbital
 * component in the game (excludes handheld gear/ammo/currency). Used to size & pre-stock the
 * playtesting player inventory with one full stack of every crafting component.
 */
export const PLAYTEST_CRAFTING_COMPONENT_IDS: ItemId[] = ALL_TAU_CETI_ITEMS.filter(
  (item) =>
    item.form === 'SOLID' &&
    item.category !== 'equipment' &&
    item.category !== 'ammo' &&
    item.category !== 'currency' &&
    (!item.radiationLevel || item.radiationLevel === 'NONE')
).map((item) => item.id);

/** Expanded playtesting player inventory slot count (fits 1 full stack of every crafting component + spare slots). */
export const PLAYER_INVENTORY_SLOTS = Math.max(
  24,
  Math.ceil((PLAYTEST_CRAFTING_COMPONENT_IDS.length + 12) / 4) * 4
);

/** Local side relative to a building's facing (`front` = `dir` = local -Z). */
export type LocalSide = 'front' | 'right' | 'back' | 'left';
export type BeltPortKind = 'in' | 'out';
export type PortMedia = 'belt' | 'pipe';

export interface BuildingFootprint {
  /** Number of grid tiles along local +X (right) — scales so parallel belts/pipes sit side-by-side. */
  width: number;
  /** Number of grid tiles along local +Z (back). */
  depth: number;
  /**
   * When true, the building's anchor `(gx, gz)` is its center tile instead of front-left `(0, 0)`:
   * `lx` spans `[-Math.floor(width / 2) .. Math.floor((width - 1) / 2)]` and
   * `lz` spans `[-Math.floor(depth / 2) .. Math.floor((depth - 1) / 2)]` (`-lz` = front, `+lz` = back).
   * Keeps ore extractors anchored dead-center over resource nodes with centered front output chutes.
   */
  centered?: boolean;
}

export interface BuildingPortSlot {
  /** Cardinal local side of the building hosting this port (`front`=-Z, `back`=+Z, `left`=-X, `right`=+X). */
  side: LocalSide;
  /** Local tile column index along width (`0 .. width - 1`, or centered `lx` when `footprint.centered` is true). */
  lx: number;
  /** Optional local tile row index along depth for `left`/`right` side ports (defaults to `0`). */
  lz?: number;
  kind: BeltPortKind;
  media: PortMedia;
}

/**
 * Authoritative multi-tile footprints matching each machine's real-world scale & port budget.
 */
export const BUILDING_FOOTPRINTS: Record<BuildingType, BuildingFootprint> = {
  miner: { width: 3, depth: 3, centered: true },
  miner_mk2: { width: 3, depth: 3, centered: true },
  miner_mk3: { width: 3, depth: 3, centered: true },
  drop_drill: { width: 1, depth: 1 },
  fluid_extractor: { width: 3, depth: 3, centered: true },
  well_pressurizer: { width: 3, depth: 3, centered: true },
  belt: { width: 1, depth: 1 },
  belt_mk2: { width: 1, depth: 1 },
  belt_mk3: { width: 1, depth: 1 },
  belt_mk4: { width: 1, depth: 1 },
  belt_mk5: { width: 1, depth: 1 },
  splitter: { width: 1, depth: 1 },
  merger: { width: 1, depth: 1 },
  pipe: { width: 1, depth: 1 },
  train_track: { width: 2, depth: 4 },
  train_station: { width: 9, depth: 9 },
  train_locomotive: { width: 2, depth: 6 },
  train_solid_car: { width: 2, depth: 6 },
  train_liquid_car: { width: 2, depth: 6 },
  smelter: { width: 2, depth: 3 },
  foundry: { width: 4, depth: 4 },
  constructor: { width: 2, depth: 3 },
  assembler: { width: 4, depth: 4 },
  manufacturer: { width: 6, depth: 6 },
  refinery: { width: 4, depth: 5 },
  packager: { width: 3, depth: 3 },
  blender: { width: 6, depth: 5 },
  synchrotron: { width: 7, depth: 6 },
  transmuter: { width: 4, depth: 5 },
  quantum_loom: { width: 8, depth: 6 },
  storage: { width: 2, depth: 3 },
  power_pole: { width: 1, depth: 1 },
  power_pole_mk2: { width: 1, depth: 1 },
  power_pole_mk3: { width: 1, depth: 1 },
  solar_panel: { width: 2, depth: 2 },
  biomass_burner: { width: 2, depth: 2 },
  coal_generator: { width: 4, depth: 6 },
  fuel_generator: { width: 4, depth: 4 },
  fission_reactor: { width: 7, depth: 7 },
  orbital_uplink: { width: 10, depth: 10 },
  sink: { width: 3, depth: 3 },
  shell_armory: { width: 3, depth: 2 },
  telemetry_lab: { width: 3, depth: 2 },
  turret_kinetic: { width: 2, depth: 2 },
  turret_rail: { width: 3, depth: 3 },
  radar_tower: { width: 3, depth: 3 },
  unit_fabricator: { width: 4, depth: 5 },
  artillery_battery: { width: 4, depth: 4 },
  missile_silo: { width: 5, depth: 5 },
  point_defense: { width: 2, depth: 2 },
  shield_generator: { width: 4, depth: 4 },
  uesc_command_core: { width: 4, depth: 4 },
  uesc_power_relay: { width: 2, depth: 2 },
  uesc_node_extractor: { width: 3, depth: 3, centered: true },
  foundation: { width: 2, depth: 2 },
  ramp: { width: 2, depth: 2 },
  glass_foundation: { width: 2, depth: 2 },
  wall: { width: 2, depth: 2 },
  window_wall: { width: 2, depth: 2 },
  ramp_wall: { width: 2, depth: 2 },
  blast_door: { width: 2, depth: 2 },
  armored_fence: { width: 2, depth: 2 },
};

/**
 * Authoritative Satisfactory-style side-by-side I/O port layout for every building.
 * Every input sits on `back` (+Z) and every output sits on `front` (-Z), each aligned dead-center
 * to its own grid tile column (`lx`) so parallel conveyor belts & pipes fit cleanly side-by-side.
 */
export const BUILDING_PORTS: Record<BuildingType, readonly BuildingPortSlot[]> = {
  miner: [{ side: 'front', lx: 0, kind: 'out', media: 'belt' }],
  miner_mk2: [{ side: 'front', lx: 0, kind: 'out', media: 'belt' }],
  miner_mk3: [{ side: 'front', lx: 0, kind: 'out', media: 'belt' }],
  drop_drill: [],
  fluid_extractor: [{ side: 'front', lx: 0, kind: 'out', media: 'pipe' }],
  well_pressurizer: [{ side: 'front', lx: 0, kind: 'out', media: 'pipe' }],
  belt: [],
  belt_mk2: [],
  belt_mk3: [],
  belt_mk4: [],
  belt_mk5: [],
  splitter: [
    { side: 'back', lx: 0, kind: 'in', media: 'belt' },
    { side: 'front', lx: 0, kind: 'out', media: 'belt' },
    { side: 'left', lx: 0, kind: 'out', media: 'belt' },
    { side: 'right', lx: 0, kind: 'out', media: 'belt' },
  ],
  merger: [
    { side: 'back', lx: 0, kind: 'in', media: 'belt' },
    { side: 'left', lx: 0, kind: 'in', media: 'belt' },
    { side: 'right', lx: 0, kind: 'in', media: 'belt' },
    { side: 'front', lx: 0, kind: 'out', media: 'belt' },
  ],
  pipe: [],
  train_track: [],
  train_station: [
    // LEFT WING (INBOUND — Orange): Solid Freight Vault (2× Belt IN) + Fluid Storage Tank (2× Pipe IN)
    { side: 'left', lx: 0, lz: 2, kind: 'in', media: 'belt' },
    { side: 'left', lx: 0, lz: 3, kind: 'in', media: 'belt' },
    { side: 'left', lx: 0, lz: 5, kind: 'in', media: 'pipe' },
    { side: 'left', lx: 0, lz: 6, kind: 'in', media: 'pipe' },
    // RIGHT WING (OPPOSITE SIDE, OUTBOUND — Green): Solid Freight Vault (2× Belt OUT) + Fluid Storage Tank (2× Pipe OUT)
    { side: 'right', lx: 8, lz: 2, kind: 'out', media: 'belt' },
    { side: 'right', lx: 8, lz: 3, kind: 'out', media: 'belt' },
    { side: 'right', lx: 8, lz: 5, kind: 'out', media: 'pipe' },
    { side: 'right', lx: 8, lz: 6, kind: 'out', media: 'pipe' },
  ],
  train_locomotive: [],
  train_solid_car: [],
  train_liquid_car: [],
  smelter: [
    { side: 'back', lx: 0, kind: 'in', media: 'belt' },
    { side: 'front', lx: 0, kind: 'out', media: 'belt' },
  ],
  foundry: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'front', lx: 1, kind: 'out', media: 'belt' },
  ],
  constructor: [
    { side: 'back', lx: 0, kind: 'in', media: 'belt' },
    { side: 'front', lx: 0, kind: 'out', media: 'belt' },
  ],
  assembler: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'front', lx: 1, kind: 'out', media: 'belt' },
  ],
  manufacturer: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 3, kind: 'in', media: 'belt' },
    { side: 'back', lx: 4, kind: 'in', media: 'belt' },
    { side: 'front', lx: 2, kind: 'out', media: 'belt' },
  ],
  refinery: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'pipe' },
    { side: 'front', lx: 1, kind: 'out', media: 'belt' },
    { side: 'front', lx: 2, kind: 'out', media: 'pipe' },
  ],
  packager: [
    { side: 'back', lx: 0, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'pipe' },
    { side: 'front', lx: 0, kind: 'out', media: 'belt' },
    { side: 'front', lx: 2, kind: 'out', media: 'pipe' },
  ],
  blender: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 3, kind: 'in', media: 'pipe' },
    { side: 'back', lx: 4, kind: 'in', media: 'pipe' },
    { side: 'front', lx: 2, kind: 'out', media: 'belt' },
    { side: 'front', lx: 3, kind: 'out', media: 'pipe' },
  ],
  synchrotron: [
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 3, kind: 'in', media: 'belt' },
    { side: 'back', lx: 4, kind: 'in', media: 'pipe' },
    { side: 'front', lx: 3, kind: 'out', media: 'belt' },
  ],
  transmuter: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'front', lx: 1, kind: 'out', media: 'belt' },
    { side: 'front', lx: 2, kind: 'out', media: 'pipe' },
  ],
  quantum_loom: [
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 3, kind: 'in', media: 'belt' },
    { side: 'back', lx: 4, kind: 'in', media: 'belt' },
    { side: 'back', lx: 5, kind: 'in', media: 'pipe' },
    { side: 'front', lx: 3, kind: 'out', media: 'belt' },
    { side: 'front', lx: 4, kind: 'out', media: 'pipe' },
  ],
  storage: [
    { side: 'back', lx: 0, kind: 'in', media: 'belt' },
    { side: 'front', lx: 0, kind: 'out', media: 'belt' },
  ],
  power_pole: [],
  power_pole_mk2: [],
  power_pole_mk3: [],
  solar_panel: [],
  biomass_burner: [{ side: 'back', lx: 0, kind: 'in', media: 'belt' }],
  coal_generator: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'pipe' },
  ],
  fuel_generator: [{ side: 'back', lx: 1, kind: 'in', media: 'pipe' }],
  fission_reactor: [
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 4, kind: 'in', media: 'pipe' },
    { side: 'front', lx: 3, kind: 'out', media: 'belt' },
  ],
  orbital_uplink: [
    { side: 'back', lx: 3, kind: 'in', media: 'belt' },
    { side: 'back', lx: 4, kind: 'in', media: 'belt' },
    { side: 'back', lx: 5, kind: 'in', media: 'belt' },
    { side: 'back', lx: 6, kind: 'in', media: 'belt' },
  ],
  sink: [{ side: 'back', lx: 1, kind: 'in', media: 'belt' }],
  shell_armory: [],
  telemetry_lab: [],
  turret_kinetic: [{ side: 'back', lx: 0, kind: 'in', media: 'belt' }],
  turret_rail: [{ side: 'back', lx: 1, kind: 'in', media: 'belt' }],
  radar_tower: [],
  unit_fabricator: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 3, kind: 'in', media: 'belt' },
  ],
  artillery_battery: [{ side: 'back', lx: 2, kind: 'in', media: 'belt' }],
  missile_silo: [
    { side: 'back', lx: 1, kind: 'in', media: 'belt' },
    { side: 'back', lx: 2, kind: 'in', media: 'belt' },
    { side: 'back', lx: 3, kind: 'in', media: 'belt' },
    { side: 'back', lx: 4, kind: 'in', media: 'pipe' },
  ],
  point_defense: [{ side: 'back', lx: 0, kind: 'in', media: 'belt' }],
  shield_generator: [],
  uesc_command_core: [],
  uesc_power_relay: [],
  uesc_node_extractor: [],
  foundation: [],
  ramp: [],
  glass_foundation: [],
  wall: [],
  window_wall: [],
  ramp_wall: [],
  blast_door: [],
  armored_fence: [],
};

export function localSideToWorldDir(buildingDir: Dir, side: LocalSide): Dir {
  const offset = side === 'front' ? 0 : side === 'right' ? 1 : side === 'back' ? 2 : 3;
  return ((buildingDir + offset) % 4) as Dir;
}

/** Returns the inclusive local tile bounds `[lxMin..lxMax]` and `[lzMin..lzMax]` for a building footprint. */
export function getFootprintLocalBounds(fp: BuildingFootprint): {
  lxMin: number;
  lxMax: number;
  lzMin: number;
  lzMax: number;
} {
  const lxMin = fp.centered ? -Math.floor(fp.width / 2) : 0;
  const lzMin = fp.centered ? -Math.floor(fp.depth / 2) : 0;
  return {
    lxMin,
    lxMax: lxMin + fp.width - 1,
    lzMin,
    lzMax: lzMin + fp.depth - 1,
  };
}

/** Returns every grid tile occupied by a building anchored at `(gx, gz)` facing `dir`. */
export function getBuildingOccupiedTiles(
  type: BuildingType,
  gx: number,
  gz: number,
  dir: Dir
): Array<{ gx: number; gz: number; lx: number; lz: number }> {
  const fp = BUILDING_FOOTPRINTS[type] ?? { width: 1, depth: 1 };
  const { lxMin, lxMax, lzMin, lzMax } = getFootprintLocalBounds(fp);
  const right = dirDelta(((dir + 1) % 4) as Dir);
  const back = dirDelta(((dir + 2) % 4) as Dir);
  const tiles: Array<{ gx: number; gz: number; lx: number; lz: number }> = [];
  for (let lz = lzMin; lz <= lzMax; lz++) {
    for (let lx = lxMin; lx <= lxMax; lx++) {
      tiles.push({
        gx: gx + right.dx * lx + back.dx * lz,
        gz: gz + right.dz * lx + back.dz * lz,
        lx,
        lz,
      });
    }
  }
  return tiles;
}

/** Returns the world-space geometric center `(cx, cz)` of a building's footprint. */
export function getBuildingCenterWorld(
  type: BuildingType,
  gx: number,
  gz: number,
  dir: Dir
): { cx: number; cz: number } {
  const fp = BUILDING_FOOTPRINTS[type] ?? { width: 1, depth: 1 };
  const { lxMin, lxMax, lzMin, lzMax } = getFootprintLocalBounds(fp);
  const right = dirDelta(((dir + 1) % 4) as Dir);
  const back = dirDelta(((dir + 2) % 4) as Dir);
  const midRight = ((lxMin + lxMax) / 2) * TILE_SIZE;
  const midBack = ((lzMin + lzMax) / 2) * TILE_SIZE;
  return {
    cx: gx * TILE_SIZE + right.dx * midRight + back.dx * midBack,
    cz: gz * TILE_SIZE + right.dz * midRight + back.dz * midBack,
  };
}

/** Resolves any tile inside a single- or multi-tile building's footprint back to its authoritative BuildingEntity. */
export function getBuildingAtTile(
  buildings: Record<string, BuildingEntity>,
  gx: number,
  gz: number
): BuildingEntity | null {
  const direct = buildings[tileKey(gx, gz)];
  if (direct) return direct;
  for (const b of Object.values(buildings)) {
    const fp = BUILDING_FOOTPRINTS[b.type];
    if (!fp || (fp.width === 1 && fp.depth === 1)) continue;
    if (Math.abs(b.gx - gx) > 10 || Math.abs(b.gz - gz) > 10) continue;
    const occupied = getBuildingOccupiedTiles(b.type, b.gx, b.gz, b.dir);
    if (occupied.some((t) => t.gx === gx && t.gz === gz)) {
      return b;
    }
  }
  return null;
}

export interface WorldPortInfo {
  slot: BuildingPortSlot;
  /** The tile inside the machine hosting this port. */
  hostGx: number;
  hostGz: number;
  /** The adjacent tile directly outside this port where a belt/pipe snaps flush. */
  outsideGx: number;
  outsideGz: number;
  /** Cardinal direction pointing outward from the port into `(outsideGx, outsideGz)`. */
  outwardDir: Dir;
}

/** Computes exact world-space coordinates for every belt & pipe port on building `b`. */
export function getBuildingWorldPorts(b: {
  type: BuildingType;
  gx: number;
  gz: number;
  dir: Dir;
}): WorldPortInfo[] {
  const slots = BUILDING_PORTS[b.type];
  if (!slots || slots.length === 0) return [];
  const fp = BUILDING_FOOTPRINTS[b.type] ?? { width: 1, depth: 1 };
  const { lxMin, lxMax, lzMin, lzMax } = getFootprintLocalBounds(fp);
  const right = dirDelta(((b.dir + 1) % 4) as Dir);
  const back = dirDelta(((b.dir + 2) % 4) as Dir);

  return slots.map((slot) => {
    const lx = slot.side === 'left' ? lxMin : slot.side === 'right' ? lxMax : slot.lx;
    const lz = slot.side === 'front' ? lzMin : slot.side === 'back' ? lzMax : (slot.lz ?? 0);
    const hostGx = b.gx + right.dx * lx + back.dx * lz;
    const hostGz = b.gz + right.dz * lx + back.dz * lz;
    const outwardDir = localSideToWorldDir(b.dir, slot.side);
    const outDelta = dirDelta(outwardDir);
    return {
      slot,
      hostGx,
      hostGz,
      outsideGx: hostGx + outDelta.dx,
      outsideGz: hostGz + outDelta.dz,
      outwardDir,
    };
  });
}

/** Checks if tile `(hostGx, hostGz)` of building `b` has a conveyor belt port facing `outwardWorldDir`. */
export function getBuildingBeltPortAtTile(
  b: { type: BuildingType; gx: number; gz: number; dir: Dir },
  hostGx: number,
  hostGz: number,
  outwardWorldDir: Dir
): BeltPortKind | null {
  for (const wp of getBuildingWorldPorts(b)) {
    if (
      wp.slot.media === 'belt' &&
      wp.hostGx === hostGx &&
      wp.hostGz === hostGz &&
      wp.outwardDir === outwardWorldDir
    ) {
      return wp.slot.kind;
    }
  }
  return null;
}

export interface BeltSnapTarget {
  gx: number;
  gz: number;
  dir: Dir;
  kind: BeltPortKind;
  sourceBuilding: BuildingEntity;
}

/**
 * Finds the best automatic conveyor belt direction for an empty tile `(gx, gz)`
 * based on neighboring machine OUTPUT/INPUT slots (highest priority) or neighboring belts.
 */
export function findBeltSnapForTile(
  buildings: Record<string, BuildingEntity>,
  gx: number,
  gz: number
): BeltSnapTarget | null {
  const allDirs: Dir[] = [0, 1, 2, 3];

  // 1. Highest priority: snap directly to an adjacent machine OUTPUT belt port facing this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = getBuildingAtTile(buildings, gx + dx, gz + dz);
    if (!nb || isBeltType(nb.type)) continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (getBuildingBeltPortAtTile(nb, gx + dx, gz + dz, facingMe) === 'out') {
      return { gx, gz, dir: facingMe, kind: 'out', sourceBuilding: nb };
    }
  }

  // 2. Second priority: snap directly into an adjacent machine INPUT belt port facing this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = getBuildingAtTile(buildings, gx + dx, gz + dz);
    if (!nb || isBeltType(nb.type)) continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (getBuildingBeltPortAtTile(nb, gx + dx, gz + dz, facingMe) === 'in') {
      return { gx, gz, dir: d, kind: 'in', sourceBuilding: nb };
    }
  }

  // 3. Third priority: continue smoothly from an adjacent belt pointing into this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || !isBeltType(nb.type)) continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (nb.dir === facingMe) {
      return { gx, gz, dir: facingMe, kind: 'out', sourceBuilding: nb };
    }
  }

  // 4. Fourth priority: feed cleanly into the tail of an adjacent belt pointing away from this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || !isBeltType(nb.type)) continue;
    if (nb.dir === d) {
      return { gx, gz, dir: d, kind: 'in', sourceBuilding: nb };
    }
  }

  return null;
}

/**
 * When the player aims directly at a machine (single- or multi-tile) or belt while holding the Belt tool,
 * magnetically snaps the new belt onto the closest open INPUT or OUTPUT belt slot.
 */
export function findBeltSnapFromAimedBuilding(
  buildings: Record<string, BuildingEntity>,
  b: BuildingEntity,
  hitX?: number,
  hitZ?: number
): BeltSnapTarget | null {
  const candidates: Array<BeltSnapTarget & { distSq: number }> = [];
  const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
  const hx = hitX ?? center.cx;
  const hz = hitZ ?? center.cz;

  if (isBeltType(b.type)) {
    const centerX = b.gx * TILE_SIZE;
    const centerZ = b.gz * TILE_SIZE;
    const frontDelta = dirDelta(b.dir);
    const fx = b.gx + frontDelta.dx;
    const fz = b.gz + frontDelta.dz;
    if (!getBuildingAtTile(buildings, fx, fz)) {
      const portX = centerX + frontDelta.dx * (TILE_SIZE * 0.5);
      const portZ = centerZ + frontDelta.dz * (TILE_SIZE * 0.5);
      candidates.push({
        gx: fx,
        gz: fz,
        dir: b.dir,
        kind: 'out',
        sourceBuilding: b,
        distSq: (hx - portX) ** 2 + (hz - portZ) ** 2,
      });
    }
    const backDelta = dirDelta(((b.dir + 2) % 4) as Dir);
    const bx = b.gx + backDelta.dx;
    const bz = b.gz + backDelta.dz;
    if (!getBuildingAtTile(buildings, bx, bz)) {
      const portX = centerX + backDelta.dx * (TILE_SIZE * 0.5);
      const portZ = centerZ + backDelta.dz * (TILE_SIZE * 0.5);
      candidates.push({
        gx: bx,
        gz: bz,
        dir: b.dir,
        kind: 'in',
        sourceBuilding: b,
        distSq: (hx - portX) ** 2 + (hz - portZ) ** 2,
      });
    }
  } else {
    for (const wp of getBuildingWorldPorts(b)) {
      if (wp.slot.media !== 'belt') continue;
      if (getBuildingAtTile(buildings, wp.outsideGx, wp.outsideGz)) continue;

      const outD = dirDelta(wp.outwardDir);
      const portX = wp.hostGx * TILE_SIZE + outD.dx * (TILE_SIZE * 0.5);
      const portZ = wp.hostGz * TILE_SIZE + outD.dz * (TILE_SIZE * 0.5);
      const beltDir = wp.slot.kind === 'out' ? wp.outwardDir : (((wp.outwardDir + 2) % 4) as Dir);
      candidates.push({
        gx: wp.outsideGx,
        gz: wp.outsideGz,
        dir: beltDir,
        kind: wp.slot.kind,
        sourceBuilding: b,
        distSq: (hx - portX) ** 2 + (hz - portZ) ** 2,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, c) => a.distSq - c.distSq);
  const best = candidates[0];
  return {
    gx: best.gx,
    gz: best.gz,
    dir: best.dir,
    kind: best.kind,
    sourceBuilding: best.sourceBuilding,
  };
}

/** Checks if tile `(hostGx, hostGz)` of building `b` has a fluid/gas pipe port facing `outwardWorldDir`. */
export function getBuildingPipePortAtTile(
  b: { type: BuildingType; gx: number; gz: number; dir: Dir },
  hostGx: number,
  hostGz: number,
  outwardWorldDir: Dir
): BeltPortKind | null {
  for (const wp of getBuildingWorldPorts(b)) {
    if (
      wp.slot.media === 'pipe' &&
      wp.hostGx === hostGx &&
      wp.hostGz === hostGz &&
      wp.outwardDir === outwardWorldDir
    ) {
      return wp.slot.kind;
    }
  }
  return null;
}

/**
 * Finds the best automatic fluid pipe connection direction for an empty tile `(gx, gz)`
 * based on neighboring machine PIPE ports or neighboring pipes (bidirectional pressurized network).
 */
export function findPipeSnapForTile(
  buildings: Record<string, BuildingEntity>,
  gx: number,
  gz: number
): BeltSnapTarget | null {
  const allDirs: Dir[] = [0, 1, 2, 3];

  // 1. Snap to adjacent machine PIPE OUT port facing this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = getBuildingAtTile(buildings, gx + dx, gz + dz);
    if (!nb || nb.type === 'pipe') continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (getBuildingPipePortAtTile(nb, gx + dx, gz + dz, facingMe) === 'out') {
      return { gx, gz, dir: facingMe, kind: 'out', sourceBuilding: nb };
    }
  }

  // 2. Snap to adjacent machine PIPE IN port facing this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = getBuildingAtTile(buildings, gx + dx, gz + dz);
    if (!nb || nb.type === 'pipe') continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (getBuildingPipePortAtTile(nb, gx + dx, gz + dz, facingMe) === 'in') {
      return { gx, gz, dir: d, kind: 'in', sourceBuilding: nb };
    }
  }

  // 3. Snap to any adjacent existing Fluid Pipe (enabling seamless straight continuations, elbows & T-junctions)
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || nb.type !== 'pipe') continue;
    const awayFromPipe = ((d + 2) % 4) as Dir;
    return { gx, gz, dir: awayFromPipe, kind: 'out', sourceBuilding: nb };
  }

  return null;
}

/**
 * When aiming directly at a fluid machine or existing pipe while holding `Fluid Pipe P-04`,
 * magnetically snaps the pipeline start/end onto the closest open pipe port or pipe branch tile.
 */
export function findPipeSnapFromAimedBuilding(
  buildings: Record<string, BuildingEntity>,
  b: BuildingEntity,
  hitX?: number,
  hitZ?: number
): BeltSnapTarget | null {
  const candidates: Array<BeltSnapTarget & { distSq: number }> = [];
  const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
  const hx = hitX ?? center.cx;
  const hz = hitZ ?? center.cz;

  if (b.type === 'pipe') {
    const allDirs: Dir[] = [0, 1, 2, 3];
    for (const d of allDirs) {
      const { dx, dz } = dirDelta(d);
      const ngx = b.gx + dx;
      const ngz = b.gz + dz;
      if (getBuildingAtTile(buildings, ngx, ngz)) continue;
      const portX = b.gx * TILE_SIZE + dx * (TILE_SIZE * 0.5);
      const portZ = b.gz * TILE_SIZE + dz * (TILE_SIZE * 0.5);
      candidates.push({
        gx: ngx,
        gz: ngz,
        dir: d,
        kind: 'out',
        sourceBuilding: b,
        distSq: (hx - portX) ** 2 + (hz - portZ) ** 2,
      });
    }
  } else {
    for (const wp of getBuildingWorldPorts(b)) {
      if (wp.slot.media !== 'pipe') continue;
      if (getBuildingAtTile(buildings, wp.outsideGx, wp.outsideGz)) continue;
      const outD = dirDelta(wp.outwardDir);
      const portX = wp.hostGx * TILE_SIZE + outD.dx * (TILE_SIZE * 0.5);
      const portZ = wp.hostGz * TILE_SIZE + outD.dz * (TILE_SIZE * 0.5);
      const pipeDir = wp.slot.kind === 'out' ? wp.outwardDir : (((wp.outwardDir + 2) % 4) as Dir);
      candidates.push({
        gx: wp.outsideGx,
        gz: wp.outsideGz,
        dir: pipeDir,
        kind: wp.slot.kind,
        sourceBuilding: b,
        distSq: (hx - portX) ** 2 + (hz - portZ) ** 2,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, c) => a.distSq - c.distSq);
  const best = candidates[0];
  return {
    gx: best.gx,
    gz: best.gz,
    dir: best.dir,
    kind: best.kind,
    sourceBuilding: best.sourceBuilding,
  };
}
