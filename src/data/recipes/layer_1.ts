import { RecipeDefinition } from '../schema';

/**
 * Layer 1: Tier 1–2 Automation, Sink Economy & Orbital Phase 1 Recipes
 * Strict forward-only DAG referencing only Layer 0..1 item IDs.
 */
export const LAYER_1_RECIPES: readonly RecipeDefinition[] = [
  // Auto-Fabricator (1 SOLID in -> 1 SOLID out)
  {
    id: 'rec_part_cuprite_foil',
    name: 'Cuprite Foil',
    layer: 1,
    machine: 'auto_fabricator',
    cycleTimeSec: 6,
    inputs: [{ itemId: 'ingot_cuprite', amount: 2 }],
    outputs: [{ itemId: 'part_cuprite_foil', amount: 1 }],
    unlockMilestoneId: 'tier2_part_assembly',
  },

  // Dual-Feed Integrator (2 SOLID in -> 1 SOLID out)
  {
    id: 'rec_part_kin_rotor',
    name: 'Kinetic Rotor',
    layer: 1,
    machine: 'dual_integrator',
    cycleTimeSec: 15,
    inputs: [
      { itemId: 'part_deimos_rod', amount: 5 },
      { itemId: 'part_plasma_fil', amount: 25 },
    ],
    outputs: [{ itemId: 'part_kin_rotor', amount: 1 }],
    unlockMilestoneId: 'tier2_part_assembly',
  },
  {
    id: 'rec_part_struct_frame',
    name: 'Structural Frame',
    layer: 1,
    machine: 'dual_integrator',
    cycleTimeSec: 60,
    inputs: [
      { itemId: 'part_reinf_plate', amount: 3 },
      { itemId: 'part_deimos_rod', amount: 12 },
    ],
    outputs: [{ itemId: 'part_struct_frame', amount: 2 }],
    unlockMilestoneId: 'tier2_part_assembly',
  },
  {
    id: 'rec_part_biostrip',
    name: 'Biostrip Mesh',
    layer: 1,
    machine: 'dual_integrator',
    cycleTimeSec: 4,
    inputs: [
      { itemId: 'bio_sparkleaf', amount: 1 },
      { itemId: 'bio_unstable', amount: 5 },
    ],
    outputs: [{ itemId: 'part_biostrip', amount: 1 }],
    unlockMilestoneId: 'tier1_bio_processing',
  },
  {
    id: 'rec_orb_hull_plate',
    name: 'Hull Plating Module (P1)',
    layer: 1,
    machine: 'dual_integrator',
    cycleTimeSec: 30,
    inputs: [
      { itemId: 'part_reinf_plate', amount: 1 },
      { itemId: 'part_kin_rotor', amount: 1 },
    ],
    outputs: [{ itemId: 'orb_hull_plate', amount: 1 }],
    unlockMilestoneId: 'tier2_orbital_p1',
  },

  // Runner Shell Armory (up to 4 SOLID in -> 1 SOLID out)
  {
    id: 'rec_eq_drop_drill',
    name: 'Drop-Drill Unit',
    layer: 1,
    machine: 'shell_armory',
    cycleTimeSec: 40,
    inputs: [
      { itemId: 'part_deimos_plate', amount: 2 },
      { itemId: 'part_deimos_rod', amount: 4 },
    ],
    outputs: [{ itemId: 'eq_drop_drill', amount: 1 }],
    unlockMilestoneId: 'tier1_field_ops',
  },
  {
    id: 'rec_eq_kin_cutter',
    name: 'Kinetic Cutter',
    layer: 1,
    machine: 'shell_armory',
    cycleTimeSec: 60,
    inputs: [
      { itemId: 'part_reinf_plate', amount: 5 },
      { itemId: 'part_deimos_rod', amount: 25 },
      { itemId: 'part_plasma_fil', amount: 160 },
      { itemId: 'part_cond_cable', amount: 15 },
    ],
    outputs: [{ itemId: 'eq_kin_cutter', amount: 1 }],
    unlockMilestoneId: 'tier2_runner_gear',
  },
  {
    id: 'rec_eq_patch_kit',
    name: 'Bio-Patch Kit',
    layer: 1,
    machine: 'shell_armory',
    cycleTimeSec: 20,
    inputs: [
      { itemId: 'bio_sparkleaf', amount: 10 },
      { itemId: 'bio_unstable', amount: 5 },
    ],
    outputs: [{ itemId: 'eq_patch_kit', amount: 1 }],
    unlockMilestoneId: 'tier1_bio_processing',
  },
  {
    id: 'rec_eq_scanner',
    name: 'Telemetry Scanner',
    layer: 1,
    machine: 'shell_armory',
    cycleTimeSec: 40,
    inputs: [
      { itemId: 'part_reinf_plate', amount: 4 },
      { itemId: 'part_alt_wire', amount: 20 },
      { itemId: 'part_plasma_fil', amount: 50 },
    ],
    outputs: [{ itemId: 'eq_scanner', amount: 1 }],
    unlockMilestoneId: 'tier2_runner_gear',
  },
];
