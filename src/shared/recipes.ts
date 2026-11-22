import { ALL_TAU_CETI_ITEMS } from '../data/items/index';
import { ALL_TAU_CETI_RECIPES } from '../data/recipes/index';
import { FACTION_COLORS, ItemDefinition, MachineId, RecipeDefinition } from '../data/schema';
import {
  BuildingCategory,
  BuildingDef,
  BuildingEntity,
  BuildingType,
  Dir,
  dirDelta,
  ItemDef,
  ItemId,
  MachineCategory,
  RecipeDef,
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
    type === 'fission_reactor'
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

export function isOverclockable(type: BuildingType): boolean {
  return (
    type === 'miner' ||
    type === 'fluid_extractor' ||
    type === 'well_pressurizer' ||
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
  pipe: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  storage: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  power_pole: { demandMW: 0, capacityMW: 0, maxConnections: 4 },
  biomass_burner: { demandMW: 0, capacityMW: 30, maxConnections: 1 },
  coal_generator: { demandMW: 0, capacityMW: 75, maxConnections: 1 },
  fuel_generator: { demandMW: 0, capacityMW: 250, maxConnections: 1 },
  fission_reactor: { demandMW: 0, capacityMW: 2500, maxConnections: 1 },
  orbital_uplink: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  sink: { demandMW: 10, capacityMW: 0, maxConnections: 1 },
  shell_armory: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  telemetry_lab: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
};

export function isPowerCapable(type: BuildingType): boolean {
  return POWER_SPECS[type].maxConnections > 0;
}

export const BUILDING_CATEGORIES: Array<{ id: 'all' | BuildingCategory; label: string }> = [
  { id: 'all', label: 'All Units' },
  { id: 'power', label: 'Power' },
  { id: 'extraction', label: 'Extraction' },
  { id: 'production', label: 'Production' },
  { id: 'logistics', label: 'Logistics' },
  { id: 'storage', label: 'Storage' },
  { id: 'special', label: 'Special / Ops' },
];

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  miner: {
    type: 'miner',
    code: 'M-01',
    name: 'Extractor M-01',
    faction: 'TRAXUS',
    category: 'extraction',
    tier: 0,
    specs: '5 MW • Node-Locked • 30/60/120/m',
    shortDesc: 'Place on a Tau Ceti Resource Node and wire to Power to extract raw ores automatically.',
    color: '#b8e617',
    requiresNode: true,
    costs: [{ item: 'part_deimos_plate', amount: 2 }],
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
    code: 'L-04',
    name: 'Conveyor L-04',
    faction: 'TRAXUS',
    category: 'logistics',
    tier: 0,
    specs: '0 MW • Elevated Pylon Belt',
    shortDesc: 'Transports solid items forward along the factory grid into belts, crates, or machines.',
    color: '#1b2028',
    costs: [{ item: 'part_deimos_plate', amount: 1 }],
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
    name: 'Power Pole P-01',
    faction: 'CYBERACME',
    category: 'power',
    tier: 0,
    specs: '4 Cable Ports • Grid Relay',
    shortDesc: 'Distributes electrical power across generators, poles, and machines via Altered Wire.',
    color: '#15d4b6',
    costs: [
      { item: 'part_deimos_rod', amount: 2 },
      { item: 'part_alt_wire', amount: 2 },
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
};

export const BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS);

/** Local side relative to a building's facing (`front` = `dir` = local -Z). */
export type LocalSide = 'front' | 'right' | 'back' | 'left';
export type BeltPortKind = 'in' | 'out';

export interface BuildingBeltPortSpec {
  inputs: LocalSide[];
  outputs: LocalSide[];
}

/**
 * Authoritative conveyor belt port layout for every building in ForgeGrid / Project Tau Ceti.
 * Shared by headless simulation (directional port validation) and 3D client (dedicated color-coded
 * IN/OUT docking slots + zero-gap magnetic belt snapping).
 */
export const BUILDING_BELT_PORTS: Record<BuildingType, BuildingBeltPortSpec> = {
  miner: { inputs: [], outputs: ['front'] },
  fluid_extractor: { inputs: [], outputs: [] },
  well_pressurizer: { inputs: [], outputs: [] },
  belt: { inputs: [], outputs: [] },
  pipe: { inputs: [], outputs: [] },
  smelter: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  foundry: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  constructor: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  assembler: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  manufacturer: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  refinery: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  packager: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  blender: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  synchrotron: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  transmuter: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  quantum_loom: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  storage: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  power_pole: { inputs: [], outputs: [] },
  biomass_burner: { inputs: ['front', 'back', 'left', 'right'], outputs: [] },
  coal_generator: { inputs: ['front', 'back', 'left', 'right'], outputs: [] },
  fuel_generator: { inputs: [], outputs: [] },
  fission_reactor: { inputs: ['back', 'left', 'right'], outputs: ['front'] },
  orbital_uplink: { inputs: ['front', 'back', 'left', 'right'], outputs: [] },
  sink: { inputs: ['front', 'back', 'left', 'right'], outputs: [] },
  shell_armory: { inputs: [], outputs: [] },
  telemetry_lab: { inputs: [], outputs: [] },
};

export function localSideToWorldDir(buildingDir: Dir, side: LocalSide): Dir {
  const offset = side === 'front' ? 0 : side === 'right' ? 1 : side === 'back' ? 2 : 3;
  return ((buildingDir + offset) % 4) as Dir;
}

export function worldDirToLocalSide(buildingDir: Dir, worldDir: Dir): LocalSide {
  const rel = (worldDir - buildingDir + 4) % 4;
  return rel === 0 ? 'front' : rel === 1 ? 'right' : rel === 2 ? 'back' : 'left';
}

export function getBuildingBeltPortOnWorldSide(
  b: { type: BuildingType; dir: Dir },
  worldSideDir: Dir
): BeltPortKind | null {
  const spec = BUILDING_BELT_PORTS[b.type];
  if (!spec) return null;
  const side = worldDirToLocalSide(b.dir, worldSideDir);
  if (spec.outputs.includes(side)) return 'out';
  if (spec.inputs.includes(side)) return 'in';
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

  // 1. Highest priority: snap directly to an adjacent machine OUTPUT port facing this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || nb.type === 'belt') continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (getBuildingBeltPortOnWorldSide(nb, facingMe) === 'out') {
      return { gx, gz, dir: facingMe, kind: 'out', sourceBuilding: nb };
    }
  }

  // 2. Second priority: snap directly into an adjacent machine INPUT port facing this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || nb.type === 'belt') continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (getBuildingBeltPortOnWorldSide(nb, facingMe) === 'in') {
      return { gx, gz, dir: d, kind: 'in', sourceBuilding: nb };
    }
  }

  // 3. Third priority: continue smoothly from an adjacent belt pointing into this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || nb.type !== 'belt') continue;
    const facingMe = ((d + 2) % 4) as Dir;
    if (nb.dir === facingMe) {
      return { gx, gz, dir: facingMe, kind: 'out', sourceBuilding: nb };
    }
  }

  // 4. Fourth priority: feed cleanly into the tail of an adjacent belt pointing away from this tile
  for (const d of allDirs) {
    const { dx, dz } = dirDelta(d);
    const nb = buildings[tileKey(gx + dx, gz + dz)];
    if (!nb || nb.type !== 'belt') continue;
    if (nb.dir === d) {
      return { gx, gz, dir: d, kind: 'in', sourceBuilding: nb };
    }
  }

  return null;
}

/**
 * When the player aims directly at a machine (or belt) while holding the Belt tool,
 * magnetically snaps the new belt onto the closest open INPUT or OUTPUT port side.
 */
export function findBeltSnapFromAimedBuilding(
  buildings: Record<string, BuildingEntity>,
  b: BuildingEntity,
  hitX?: number,
  hitZ?: number
): BeltSnapTarget | null {
  const candidates: Array<BeltSnapTarget & { distSq: number }> = [];
  const centerX = b.gx * TILE_SIZE;
  const centerZ = b.gz * TILE_SIZE;
  const hx = hitX ?? centerX;
  const hz = hitZ ?? centerZ;

  if (b.type === 'belt') {
    // Allow snapping straight ahead of a belt's front or behind its tail when aiming directly at a belt
    const frontDelta = dirDelta(b.dir);
    const fx = b.gx + frontDelta.dx;
    const fz = b.gz + frontDelta.dz;
    if (!buildings[tileKey(fx, fz)]) {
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
    if (!buildings[tileKey(bx, bz)]) {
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
    const spec = BUILDING_BELT_PORTS[b.type];
    if (!spec) return null;
    const allSides: Array<{ side: LocalSide; kind: BeltPortKind }> = [
      ...spec.outputs.map((side) => ({ side, kind: 'out' as const })),
      ...spec.inputs.map((side) => ({ side, kind: 'in' as const })),
    ];
    for (const { side, kind } of allSides) {
      const worldDir = localSideToWorldDir(b.dir, side);
      const { dx, dz } = dirDelta(worldDir);
      const ngx = b.gx + dx;
      const ngz = b.gz + dz;
      if (buildings[tileKey(ngx, ngz)]) continue;

      const portX = centerX + dx * (TILE_SIZE * 0.5);
      const portZ = centerZ + dz * (TILE_SIZE * 0.5);
      const beltDir = kind === 'out' ? worldDir : (((worldDir + 2) % 4) as Dir);
      candidates.push({
        gx: ngx,
        gz: ngz,
        dir: beltDir,
        kind,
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
