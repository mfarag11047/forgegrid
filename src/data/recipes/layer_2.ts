import { RecipeDefinition } from '../schema';

/**
 * Layer 2: Tier 3–4 Thermal Power, Traxus Metallurgy & Orbital Phase 2 Recipes
 * Strict forward-only DAG referencing only Layer 0..2 item IDs.
 */
export const LAYER_2_RECIPES: readonly RecipeDefinition[] = [
  // Alloy Crucible (2 SOLID in -> 1 SOLID out)
  {
    id: 'rec_ingot_trax_steel',
    name: 'Traxus Steel Ingot',
    layer: 2,
    machine: 'alloy_crucible',
    cycleTimeSec: 4,
    inputs: [
      { itemId: 'ore_ferrite', amount: 3 },
      { itemId: 'ore_carbonite', amount: 3 },
    ],
    outputs: [{ itemId: 'ingot_trax_steel', amount: 3 }],
    unlockMilestoneId: 'tier3_traxus_metallurgy',
  },

  // Auto-Fabricator (1 SOLID in -> 1 SOLID out)
  {
    id: 'rec_part_trax_beam',
    name: 'Traxus I-Beam',
    layer: 2,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'ingot_trax_steel', amount: 4 }],
    outputs: [{ itemId: 'part_trax_beam', amount: 1 }],
    unlockMilestoneId: 'tier3_traxus_metallurgy',
  },
  {
    id: 'rec_part_press_cond',
    name: 'Pressurized Conduit',
    layer: 2,
    machine: 'auto_fabricator',
    cycleTimeSec: 6,
    inputs: [{ itemId: 'ingot_trax_steel', amount: 3 }],
    outputs: [{ itemId: 'part_press_cond', amount: 2 }],
    unlockMilestoneId: 'tier3_traxus_metallurgy',
  },
  {
    id: 'rec_ammo_kin_spike',
    name: 'Kinetic Spike',
    layer: 2,
    machine: 'auto_fabricator',
    cycleTimeSec: 4,
    inputs: [{ itemId: 'part_deimos_rod', amount: 1 }],
    outputs: [{ itemId: 'ammo_kin_spike', amount: 1 }],
    unlockMilestoneId: 'tier4_combat_ops',
  },

  // Dual-Feed Integrator (2 SOLID in -> 1 SOLID out)
  {
    id: 'rec_part_armor_beam',
    name: 'Armored Composite Beam',
    layer: 2,
    machine: 'dual_integrator',
    cycleTimeSec: 10,
    inputs: [
      { itemId: 'part_trax_beam', amount: 3 },
      { itemId: 'part_poly_conc', amount: 6 },
    ],
    outputs: [{ itemId: 'part_armor_beam', amount: 1 }],
    unlockMilestoneId: 'tier4_advanced_steel',
  },
  {
    id: 'rec_part_stator',
    name: 'Induction Stator',
    layer: 2,
    machine: 'dual_integrator',
    cycleTimeSec: 12,
    inputs: [
      { itemId: 'part_press_cond', amount: 3 },
      { itemId: 'part_alt_wire', amount: 8 },
    ],
    outputs: [{ itemId: 'part_stator', amount: 1 }],
    unlockMilestoneId: 'tier4_advanced_steel',
  },
  {
    id: 'rec_part_servo_motor',
    name: 'Servo Drive Motor',
    layer: 2,
    machine: 'dual_integrator',
    cycleTimeSec: 12,
    inputs: [
      { itemId: 'part_kin_rotor', amount: 2 },
      { itemId: 'part_stator', amount: 2 },
    ],
    outputs: [{ itemId: 'part_servo_motor', amount: 1 }],
    unlockMilestoneId: 'tier4_advanced_steel',
  },
  {
    id: 'rec_orb_exo_rig',
    name: 'Exoskeletal Rigging (P2)',
    layer: 2,
    machine: 'dual_integrator',
    cycleTimeSec: 24,
    inputs: [
      { itemId: 'part_struct_frame', amount: 1 },
      { itemId: 'part_trax_beam', amount: 12 },
    ],
    outputs: [{ itemId: 'orb_exo_rig', amount: 2 }],
    unlockMilestoneId: 'tier4_orbital_p2',
  },
  {
    id: 'rec_orb_wire_loom',
    name: 'Neural Wiring Loom (P2)',
    layer: 2,
    machine: 'dual_integrator',
    cycleTimeSec: 24,
    inputs: [
      { itemId: 'part_stator', amount: 1 },
      { itemId: 'part_cond_cable', amount: 20 },
    ],
    outputs: [{ itemId: 'orb_wire_loom', amount: 1 }],
    unlockMilestoneId: 'tier4_orbital_p2',
  },

  // Runner Shell Armory (up to 4 SOLID in -> 1 SOLID out)
  {
    id: 'rec_eq_arc_baton',
    name: 'Arc Baton',
    layer: 2,
    machine: 'shell_armory',
    cycleTimeSec: 60,
    inputs: [
      { itemId: 'part_struct_frame', amount: 5 },
      { itemId: 'part_deimos_rod', amount: 25 },
      { itemId: 'part_alt_wire', amount: 200 },
      { itemId: 'part_cond_cable', amount: 15 },
    ],
    outputs: [{ itemId: 'eq_arc_baton', amount: 1 }],
    unlockMilestoneId: 'tier4_combat_ops',
  },
  {
    id: 'rec_eq_spike_gun',
    name: 'Rail-Spike Launcher',
    layer: 2,
    machine: 'shell_armory',
    cycleTimeSec: 60,
    inputs: [
      { itemId: 'part_reinf_plate', amount: 6 },
      { itemId: 'part_deimos_rod', amount: 16 },
      { itemId: 'part_plasma_fil', amount: 100 },
    ],
    outputs: [{ itemId: 'eq_spike_gun', amount: 1 }],
    unlockMilestoneId: 'tier4_combat_ops',
  },
];
