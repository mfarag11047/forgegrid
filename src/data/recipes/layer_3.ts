import { RecipeDefinition } from '../schema';

/**
 * Layer 3: Cradle Telemetry Lab — 4 Early Faction Side-Trees Recipes (13 Recipes)
 * Strict forward-only DAG referencing only Layer 0..3 item IDs.
 */
export const LAYER_3_RECIPES: readonly RecipeDefinition[] = [
  // CYBERACME — Aurelite Tree
  {
    id: 'rec_ingot_aurelite',
    name: 'Aurelite Ingot',
    layer: 3,
    machine: 'thermal_kiln',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'ore_aurelite', amount: 3 }],
    outputs: [{ itemId: 'ingot_aurelite', amount: 1 }],
    unlockMilestoneId: 'cradle_aurelite_ingots',
  },
  {
    id: 'rec_part_anom_wire',
    name: 'Anomalous Wire',
    layer: 3,
    machine: 'auto_fabricator',
    cycleTimeSec: 5,
    inputs: [{ itemId: 'ingot_aurelite', amount: 1 }],
    outputs: [{ itemId: 'part_anom_wire', amount: 5 }],
    unlockMilestoneId: 'cradle_aurelite_wire',
  },
  {
    id: 'rec_elec_logic_lim',
    name: 'Logic Limiter',
    layer: 3,
    machine: 'dual_integrator',
    cycleTimeSec: 12,
    inputs: [
      { itemId: 'part_cuprite_foil', amount: 5 },
      { itemId: 'part_anom_wire', amount: 20 },
    ],
    outputs: [{ itemId: 'elec_logic_lim', amount: 1 }],
    unlockMilestoneId: 'cradle_aurelite_limiter',
  },

  // ARACHNE — Silicate Quartz Tree
  {
    id: 'rec_part_opt_crys',
    name: 'Optic Crystal',
    layer: 3,
    machine: 'auto_fabricator',
    cycleTimeSec: 8,
    inputs: [{ itemId: 'ore_quartz', amount: 5 }],
    outputs: [{ itemId: 'part_opt_crys', amount: 3 }],
    unlockMilestoneId: 'cradle_quartz_crystal',
  },
  {
    id: 'rec_part_silica',
    name: 'Refined Silica',
    layer: 3,
    machine: 'auto_fabricator',
    cycleTimeSec: 8,
    inputs: [{ itemId: 'ore_quartz', amount: 3 }],
    outputs: [{ itemId: 'part_silica', amount: 5 }],
    unlockMilestoneId: 'cradle_quartz_silica',
  },
  {
    id: 'rec_elec_oscillator',
    name: 'Thoughtwave Oscillator',
    layer: 3,
    machine: 'quad_assembler',
    cycleTimeSec: 120,
    inputs: [
      { itemId: 'part_opt_crys', amount: 36 },
      { itemId: 'part_cond_cable', amount: 28 },
      { itemId: 'part_reinf_plate', amount: 5 },
    ],
    outputs: [{ itemId: 'elec_oscillator', amount: 2 }],
    unlockMilestoneId: 'cradle_quartz_oscillator',
  },

  // MIDA — Sulfuric Brimstone & Breach Charges Tree
  {
    id: 'rec_fuel_comp_carb',
    name: 'Compacted Carbonite',
    layer: 3,
    machine: 'dual_integrator',
    cycleTimeSec: 12,
    inputs: [
      { itemId: 'ore_carbonite', amount: 5 },
      { itemId: 'ore_brimstone', amount: 5 },
    ],
    outputs: [{ itemId: 'fuel_comp_carb', amount: 5 }],
    unlockMilestoneId: 'cradle_mida_fuel',
  },
  {
    id: 'rec_ord_vol_comp',
    name: 'Volatile Compound',
    layer: 3,
    machine: 'dual_integrator',
    cycleTimeSec: 4,
    inputs: [
      { itemId: 'ore_carbonite', amount: 1 },
      { itemId: 'ore_brimstone', amount: 1 },
    ],
    outputs: [{ itemId: 'ord_vol_comp', amount: 2 }],
    unlockMilestoneId: 'cradle_mida_ordnance',
  },
  {
    id: 'rec_ord_breach_chg',
    name: 'Breach Charge',
    layer: 3,
    machine: 'dual_integrator',
    cycleTimeSec: 6,
    inputs: [
      { itemId: 'ord_vol_comp', amount: 2 },
      { itemId: 'part_press_cond', amount: 2 },
    ],
    outputs: [{ itemId: 'ord_breach_chg', amount: 1 }],
    unlockMilestoneId: 'cradle_mida_breach',
  },
  {
    id: 'rec_ord_emp_chg',
    name: 'EMP Breach Charge',
    layer: 3,
    machine: 'dual_integrator',
    cycleTimeSec: 60,
    inputs: [
      { itemId: 'ord_breach_chg', amount: 5 },
      { itemId: 'elec_oscillator', amount: 1 },
    ],
    outputs: [{ itemId: 'ord_emp_chg', amount: 5 }],
    unlockMilestoneId: 'cradle_mida_emp',
  },

  // SEKIGUCHI — Catalysts, Overclocking & Synthsilk Tree
  {
    id: 'rec_core_overclock',
    name: 'Overclock Core',
    layer: 3,
    machine: 'auto_fabricator',
    cycleTimeSec: 8,
    inputs: [{ itemId: 'bio_catalyst', amount: 1 }],
    outputs: [{ itemId: 'core_overclock', amount: 1 }],
    unlockMilestoneId: 'cradle_sekiguchi_overclock',
  },
  {
    id: 'rec_bio_dna_cap',
    name: 'Genetic Telemetry Capsule',
    layer: 3,
    machine: 'auto_fabricator',
    cycleTimeSec: 6,
    inputs: [{ itemId: 'bio_tissue', amount: 1 }],
    outputs: [{ itemId: 'bio_dna_cap', amount: 1 }],
    unlockMilestoneId: 'cradle_sekiguchi_dna',
  },
  {
    id: 'rec_bio_synthsilk',
    name: 'Synthsilk Strand',
    layer: 3,
    machine: 'dual_integrator',
    cycleTimeSec: 6,
    inputs: [
      { itemId: 'part_biostrip', amount: 2 },
      { itemId: 'bio_tissue', amount: 1 },
    ],
    outputs: [{ itemId: 'bio_synthsilk', amount: 2 }],
    unlockMilestoneId: 'cradle_sekiguchi_synthsilk',
  },
];
