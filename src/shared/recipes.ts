import { BuildingCategory, BuildingDef, BuildingType, ItemDef, ItemId, MachineCategory, RecipeDef } from './types';

export const ITEMS: Record<ItemId, ItemDef> = {
  // Tier 0 — Raw Resources & Organic Biomass (true-to-material colors for instant ground recognition)
  iron_ore: { id: 'iron_ore', name: 'Iron Ore', tier: 0, color: '#8f9aa8', shape: 'ore' },
  copper_ore: { id: 'copper_ore', name: 'Copper Ore', tier: 0, color: '#d97336', shape: 'ore' },
  coal: { id: 'coal', name: 'Coal', tier: 0, color: '#1b1e24', shape: 'ore' },
  stone: { id: 'stone', name: 'Stone', tier: 0, color: '#b5b1a4', shape: 'ore' },
  leaves: { id: 'leaves', name: 'Leaves', tier: 0, color: '#5fa832', shape: 'plate' },
  wood: { id: 'wood', name: 'Wood', tier: 0, color: '#7c5333', shape: 'rod' },
  biomass: { id: 'biomass', name: 'Biomass', tier: 1, color: '#8ec422', shape: 'ingot' },
  concrete: { id: 'concrete', name: 'Concrete', tier: 1, color: '#cfd4d8', shape: 'plate' },

  // Tier 1 — Refined Ingots
  iron_ingot: { id: 'iron_ingot', name: 'Iron Ingot', tier: 1, color: '#a8b3c2', shape: 'ingot' },
  copper_ingot: { id: 'copper_ingot', name: 'Copper Ingot', tier: 1, color: '#e07b42', shape: 'ingot' },
  steel_ingot: { id: 'steel_ingot', name: 'Steel Ingot', tier: 1, color: '#5c6b7a', shape: 'ingot' },

  // Tier 2 — Basic Parts
  iron_plate: { id: 'iron_plate', name: 'Iron Plate', tier: 2, color: '#8f9fb3', shape: 'plate' },
  iron_rod: { id: 'iron_rod', name: 'Iron Rod', tier: 2, color: '#78889c', shape: 'rod' },
  screw: { id: 'screw', name: 'Screws', tier: 2, color: '#6199d6', shape: 'rod' },
  copper_wire: { id: 'copper_wire', name: 'Copper Wire', tier: 2, color: '#f0944d', shape: 'coil' },
  cable: { id: 'cable', name: 'Insulated Cable', tier: 2, color: '#2b323d', shape: 'coil' },

  // Tier 3 — Combined Parts
  reinforced_plate: { id: 'reinforced_plate', name: 'Reinforced Plate', tier: 3, color: '#5b728f', shape: 'plate' },
  rotor: { id: 'rotor', name: 'Rotor', tier: 3, color: '#d49a3a', shape: 'frame' },
  circuit_board: { id: 'circuit_board', name: 'Circuit Board', tier: 3, color: '#2eb872', shape: 'board' },

  // Tier 4 — Complex Assemblies
  modular_frame: { id: 'modular_frame', name: 'Modular Frame', tier: 4, color: '#4c88c4', shape: 'frame' },
  motor: { id: 'motor', name: 'Electric Motor', tier: 4, color: '#e05a47', shape: 'frame' },
  computer: { id: 'computer', name: 'Computer', tier: 4, color: '#9c6ade', shape: 'board' },

  // Tier 5 — Advanced Endgame Parts
  quantum_core: { id: 'quantum_core', name: 'Quantum Core', tier: 5, color: '#22d3ee', shape: 'core' },
  adaptive_unit: { id: 'adaptive_unit', name: 'Adaptive Control Unit', tier: 5, color: '#facc15', shape: 'core' },
};

export const RECIPES: RecipeDef[] = [
  // Tier 1 — Smelter
  {
    id: 'smelt_iron',
    name: 'Iron Ingot',
    tier: 1,
    machine: 'smelter',
    craftTime: 1.8,
    inputs: [{ item: 'iron_ore', amount: 1 }],
    output: { item: 'iron_ingot', amount: 1 },
  },
  {
    id: 'smelt_copper',
    name: 'Copper Ingot',
    tier: 1,
    machine: 'smelter',
    craftTime: 1.8,
    inputs: [{ item: 'copper_ore', amount: 1 }],
    output: { item: 'copper_ingot', amount: 1 },
  },

  // Tier 2 — Constructor
  {
    id: 'make_biomass_leaves',
    name: 'Biomass (Leaves)',
    tier: 1,
    machine: 'constructor',
    craftTime: 1.5,
    inputs: [{ item: 'leaves', amount: 4 }],
    output: { item: 'biomass', amount: 2 },
  },
  {
    id: 'make_biomass_wood',
    name: 'Biomass (Wood)',
    tier: 1,
    machine: 'constructor',
    craftTime: 1.8,
    inputs: [{ item: 'wood', amount: 2 }],
    output: { item: 'biomass', amount: 4 },
  },
  {
    id: 'make_concrete',
    name: 'Concrete',
    tier: 1,
    machine: 'constructor',
    craftTime: 2.0,
    inputs: [{ item: 'stone', amount: 3 }],
    output: { item: 'concrete', amount: 1 },
  },
  {
    id: 'make_iron_plate',
    name: 'Iron Plate',
    tier: 2,
    machine: 'constructor',
    craftTime: 2.0,
    inputs: [{ item: 'iron_ingot', amount: 2 }],
    output: { item: 'iron_plate', amount: 1 },
  },
  {
    id: 'make_iron_rod',
    name: 'Iron Rod',
    tier: 2,
    machine: 'constructor',
    craftTime: 1.6,
    inputs: [{ item: 'iron_ingot', amount: 1 }],
    output: { item: 'iron_rod', amount: 1 },
  },
  {
    id: 'make_screw',
    name: 'Screws',
    tier: 2,
    machine: 'constructor',
    craftTime: 1.5,
    inputs: [{ item: 'iron_rod', amount: 1 }],
    output: { item: 'screw', amount: 4 },
  },
  {
    id: 'make_copper_wire',
    name: 'Copper Wire',
    tier: 2,
    machine: 'constructor',
    craftTime: 1.5,
    inputs: [{ item: 'copper_ingot', amount: 1 }],
    output: { item: 'copper_wire', amount: 2 },
  },
  {
    id: 'make_cable',
    name: 'Insulated Cable',
    tier: 2,
    machine: 'constructor',
    craftTime: 2.0,
    inputs: [{ item: 'copper_wire', amount: 2 }],
    output: { item: 'cable', amount: 1 },
  },

  // Tier 3 — Assembler (2-input combining)
  {
    id: 'alloy_steel',
    name: 'Steel Ingot',
    tier: 3,
    machine: 'assembler',
    craftTime: 2.4,
    inputs: [
      { item: 'iron_ore', amount: 2 },
      { item: 'coal', amount: 1 },
    ],
    output: { item: 'steel_ingot', amount: 1 },
  },
  {
    id: 'make_reinforced_plate',
    name: 'Reinforced Plate',
    tier: 3,
    machine: 'assembler',
    craftTime: 3.0,
    inputs: [
      { item: 'iron_plate', amount: 2 },
      { item: 'screw', amount: 4 },
    ],
    output: { item: 'reinforced_plate', amount: 1 },
  },
  {
    id: 'make_rotor',
    name: 'Rotor',
    tier: 3,
    machine: 'assembler',
    craftTime: 3.0,
    inputs: [
      { item: 'iron_rod', amount: 2 },
      { item: 'screw', amount: 4 },
    ],
    output: { item: 'rotor', amount: 1 },
  },
  {
    id: 'make_circuit_board',
    name: 'Circuit Board',
    tier: 3,
    machine: 'assembler',
    craftTime: 3.0,
    inputs: [
      { item: 'iron_plate', amount: 2 },
      { item: 'copper_wire', amount: 4 },
    ],
    output: { item: 'circuit_board', amount: 1 },
  },

  // Tier 4 — Complex Assemblies
  {
    id: 'make_modular_frame',
    name: 'Modular Frame',
    tier: 4,
    machine: 'assembler',
    craftTime: 4.0,
    inputs: [
      { item: 'reinforced_plate', amount: 2 },
      { item: 'iron_rod', amount: 4 },
    ],
    output: { item: 'modular_frame', amount: 1 },
  },
  {
    id: 'make_motor',
    name: 'Electric Motor',
    tier: 4,
    machine: 'assembler',
    craftTime: 4.0,
    inputs: [
      { item: 'rotor', amount: 2 },
      { item: 'cable', amount: 2 },
    ],
    output: { item: 'motor', amount: 1 },
  },
  {
    id: 'make_computer',
    name: 'Computer',
    tier: 4,
    machine: 'assembler',
    craftTime: 4.5,
    inputs: [
      { item: 'circuit_board', amount: 2 },
      { item: 'cable', amount: 2 },
    ],
    output: { item: 'computer', amount: 1 },
  },

  // Tier 5 — Advanced Assemblies
  {
    id: 'make_quantum_core',
    name: 'Quantum Core',
    tier: 5,
    machine: 'assembler',
    craftTime: 6.0,
    inputs: [
      { item: 'modular_frame', amount: 1 },
      { item: 'computer', amount: 1 },
    ],
    output: { item: 'quantum_core', amount: 1 },
  },
  {
    id: 'make_adaptive_unit',
    name: 'Adaptive Control Unit',
    tier: 5,
    machine: 'assembler',
    craftTime: 6.0,
    inputs: [
      { item: 'motor', amount: 1 },
      { item: 'computer', amount: 1 },
    ],
    output: { item: 'adaptive_unit', amount: 1 },
  },
];

export const RECIPES_BY_ID: Record<string, RecipeDef> = Object.fromEntries(
  RECIPES.map((r) => [r.id, r])
);

export function getRecipesForMachine(machine: MachineCategory): RecipeDef[] {
  return RECIPES.filter((r) => r.machine === machine);
}

export const FUEL_BURN_SECONDS: Partial<Record<ItemId, number>> = {
  leaves: 4,
  wood: 12,
  biomass: 24,
  coal: 36,
};

export interface PowerSpec {
  demandMW: number;
  capacityMW: number;
  maxConnections: number;
}

export const POWER_SPECS: Record<BuildingType, PowerSpec> = {
  miner: { demandMW: 5, capacityMW: 0, maxConnections: 1 },
  smelter: { demandMW: 4, capacityMW: 0, maxConnections: 1 },
  constructor: { demandMW: 4, capacityMW: 0, maxConnections: 1 },
  assembler: { demandMW: 15, capacityMW: 0, maxConnections: 1 },
  belt: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  storage: { demandMW: 0, capacityMW: 0, maxConnections: 0 },
  power_pole: { demandMW: 0, capacityMW: 0, maxConnections: 4 },
  biomass_burner: { demandMW: 0, capacityMW: 30, maxConnections: 1 },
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
];

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  miner: {
    type: 'miner',
    code: 'M-01',
    name: 'Miner M-01',
    category: 'extraction',
    tier: 1,
    specs: '5 MW • Node-Locked • 28–66/min',
    shortDesc: 'Place on an Ore Node and wire to Power to extract raw resources automatically.',
    color: '#b8e617',
    requiresNode: true,
    costs: [{ item: 'iron_plate', amount: 2 }],
  },
  belt: {
    type: 'belt',
    code: 'L-04',
    name: 'Conveyor L-04',
    category: 'logistics',
    tier: 1,
    specs: '0 MW • Elevated Pylon Belt',
    shortDesc: 'Moves items forward along the grid into belts or machines.',
    color: '#1b2028',
    costs: [{ item: 'iron_plate', amount: 1 }],
  },
  smelter: {
    type: 'smelter',
    code: 'S-09',
    name: 'Smelter S-09',
    category: 'production',
    tier: 1,
    specs: '4 MW • 1 Input • Tier 1 Ingots',
    shortDesc: 'Refines raw ore into Tier 1 ingots. Requires power cable connection.',
    color: '#e62e4d',
    costs: [
      { item: 'iron_plate', amount: 3 },
      { item: 'iron_rod', amount: 2 },
    ],
  },
  constructor: {
    type: 'constructor',
    code: 'C-35',
    name: 'Fabricator C-35',
    category: 'production',
    tier: 2,
    specs: '4 MW • 1 Input • Tier 2 Parts',
    shortDesc: 'Shapes ingots into Tier 2 basic parts. Requires power cable connection.',
    color: '#eceff2',
    costs: [
      { item: 'iron_plate', amount: 4 },
      { item: 'copper_wire', amount: 4 },
    ],
  },
  assembler: {
    type: 'assembler',
    code: 'A-77',
    name: 'Assembler A-77',
    category: 'production',
    tier: 3,
    specs: '15 MW • 2 Inputs • Tier 3–5 Synth',
    shortDesc: 'Combines 2 part streams into Tier 3–5 complex parts. Requires power.',
    color: '#15d4b6',
    costs: [
      { item: 'reinforced_plate', amount: 2 },
      { item: 'copper_wire', amount: 6 },
    ],
  },
  storage: {
    type: 'storage',
    code: 'ST-08',
    name: 'Crate ST-08',
    category: 'storage',
    tier: 1,
    specs: '24 Slots (50/stack) • 1,200 Max',
    shortDesc: 'Stores stacked items in a 6×4 grid and feeds forward if belted.',
    color: '#d9e2ec',
    costs: [{ item: 'iron_plate', amount: 4 }],
  },
  power_pole: {
    type: 'power_pole',
    code: 'P-01',
    name: 'Power Pole P-01',
    category: 'power',
    tier: 1,
    specs: '4 Cable Ports • Grid Relay',
    shortDesc: 'Distributes electrical power across generators, poles, and machines via cables.',
    color: '#15d4b6',
    costs: [
      { item: 'iron_rod', amount: 2 },
      { item: 'copper_wire', amount: 2 },
    ],
  },
  biomass_burner: {
    type: 'biomass_burner',
    code: 'G-01',
    name: 'Biomass Burner G-01',
    category: 'power',
    tier: 1,
    specs: '30 MW Output • Burns Leaves/Wood',
    shortDesc: 'Burns organic Leaves, Wood, Biomass, or Coal to generate 30 MW of grid power.',
    color: '#b8e617',
    costs: [
      { item: 'iron_plate', amount: 4 },
      { item: 'copper_wire', amount: 4 },
    ],
  },
};

export const BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS);
