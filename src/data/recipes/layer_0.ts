import { RecipeDefinition } from '../schema';

/**
 * Layer 0: Core Engine & Tier 0 Onboarding Recipes
 * Strict forward-only DAG referencing only Layer 0 item IDs.
 */
export const LAYER_0_RECIPES: readonly RecipeDefinition[] = [
  // Thermal Kiln (1 SOLID in -> 1 SOLID out)
  {
    id: 'rec_ingot_ferrite',
    name: 'Ferrite Ingot',
    layer: 0,
    machine: 'thermal_kiln',
    cycleTimeSec: 2,
    inputs: [{ itemId: 'ore_ferrite', amount: 1 }],
    outputs: [{ itemId: 'ingot_ferrite', amount: 1 }],
  },
  {
    id: 'rec_ingot_cuprite',
    name: 'Cuprite Ingot',
    layer: 0,
    machine: 'thermal_kiln',
    cycleTimeSec: 2,
    inputs: [{ itemId: 'ore_cuprite', amount: 1 }],
    outputs: [{ itemId: 'ingot_cuprite', amount: 1 }],
  },

  // Auto-Fabricator (1 SOLID in -> 1 SOLID out)
  {
    id: 'rec_bio_unstable_raw',
    name: 'Unstable Biomass (Biomass)',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'bio_raw', amount: 4 }],
    outputs: [{ itemId: 'bio_unstable', amount: 20 }],
  },
  {
    id: 'rec_bio_unstable_sparkleaf',
    name: 'Unstable Biomass (Sparkleaf)',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 5,
    inputs: [{ itemId: 'bio_sparkleaf', amount: 10 }],
    outputs: [{ itemId: 'bio_unstable', amount: 5 }],
  },
  {
    id: 'rec_fuel_biocell',
    name: 'Bio-Cell Briquette',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'bio_unstable', amount: 8 }],
    outputs: [{ itemId: 'fuel_biocell', amount: 4 }],
  },
  {
    id: 'rec_part_deimos_plate',
    name: 'Deimosite Plate',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 6,
    inputs: [{ itemId: 'ingot_ferrite', amount: 3 }],
    outputs: [{ itemId: 'part_deimos_plate', amount: 2 }],
  },
  {
    id: 'rec_part_deimos_rod',
    name: 'Deimosite Rod',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'ingot_ferrite', amount: 1 }],
    outputs: [{ itemId: 'part_deimos_rod', amount: 1 }],
  },
  {
    id: 'rec_part_plasma_fil',
    name: 'Plasma Filament',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 6,
    inputs: [{ itemId: 'part_deimos_rod', amount: 1 }],
    outputs: [{ itemId: 'part_plasma_fil', amount: 4 }],
  },
  {
    id: 'rec_part_alt_wire',
    name: 'Altered Wire',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'ingot_cuprite', amount: 1 }],
    outputs: [{ itemId: 'part_alt_wire', amount: 2 }],
  },
  {
    id: 'rec_part_cond_cable',
    name: 'Conduit Cable',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 2,
    inputs: [{ itemId: 'part_alt_wire', amount: 2 }],
    outputs: [{ itemId: 'part_cond_cable', amount: 1 }],
  },
  {
    id: 'rec_part_poly_conc',
    name: 'Poly-Concrete',
    layer: 0,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'ore_regolith', amount: 3 }],
    outputs: [{ itemId: 'part_poly_conc', amount: 1 }],
  },

  // Dual-Feed Integrator (2 SOLID in -> 1 SOLID out; hand-crafted in Tier 0 before automation)
  {
    id: 'rec_part_reinf_plate',
    name: 'Reinforced Chassis Plate',
    layer: 0,
    machine: 'dual_integrator',
    cycleTimeSec: 12,
    inputs: [
      { itemId: 'part_deimos_plate', amount: 6 },
      { itemId: 'part_plasma_fil', amount: 12 },
    ],
    outputs: [{ itemId: 'part_reinf_plate', amount: 1 }],
  },
];
