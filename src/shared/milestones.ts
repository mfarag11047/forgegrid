import { DEFAULT_FEATURE_FLAGS } from '../data/config';
import { FactionId } from '../data/schema';
import { BuildingType, ItemId, RecipeDef, WorldState } from './types';

/**
 * Headless Progression & Milestone Catalog for ForgeGrid (Project Tau Ceti).
 * Strictly zero Three.js or DOM imports.
 *
 * Implements Satisfactory's Dual-Gate Asymmetric Linearity:
 * - Tier 0 (Onboarding): 6 strictly sequential hands-on steps (`t0_*`).
 * - Tiers 1–2: Unlocked simultaneously upon Tier 0 completion (non-linear choice).
 * - Tiers 3–4: Unlocked simultaneously by completing Orbital DCON Phase 1.
 * - Tiers 5–6: Unlocked simultaneously by completing Orbital DCON Phase 2.
 * - Tiers 7–8: Unlocked simultaneously by completing Orbital DCON Phase 3.
 * - Tier 9: Unlocked by completing Orbital DCON Phase 4 (leading to Phase 5 Charter Launch).
 */

export type CradleFaction = 'CYBERACME' | 'ARACHNE' | 'MIDA' | 'SEKIGUCHI';

export interface MilestoneCost {
  item: ItemId;
  amount: number;
}

export interface HubMilestoneDef {
  id: string;
  code: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  /** Minimum Orbital DCON phase completed before this tier opens (0 = Tier 0 complete, 1 = P1 done -> orbitalPhase >= 2, etc.) */
  requiredCompletedOrbitalPhase: 0 | 1 | 2 | 3 | 4;
  name: string;
  faction: FactionId;
  category: 'onboarding' | 'industrial' | 'logistics' | 'warfare' | 'orbital';
  summary: string;
  costs: MilestoneCost[];
  /** Buildings unlocked immediately upon completing this milestone */
  unlocksBuildings: BuildingType[];
  /** Special non-building command/system upgrades unlocked by this milestone (e.g. SAT-07 Orbital Recon Satellite) */
  unlocksCapabilities?: string[];
  /** Additional recipe `unlockMilestoneId` tags granted by this milestone (in addition to its own `id`) */
  grantsRecipeTags?: string[];
  /** Specific individual recipe IDs granted early by this milestone (e.g., Kinetic Spike at Tier 0.5) */
  grantsRecipeIds?: string[];
  /** Optional Explanation Card ID queued upon unlocking this milestone */
  guideCardId?: string;
  /** Soft dispatch cooldown (seconds) before next milestone launch (buildings unlock immediately) */
  cooldownSec: number;
  /** Optional feature flag required (e.g. ENABLE_FISSION_MODULE) */
  requiresFeatureFlag?: 'ENABLE_FISSION_MODULE';
}

/** Buildings available from tick 0 in Survival mode before completing any Tier 0 step */
export const STARTER_BUILDINGS: ReadonlySet<BuildingType> = new Set<BuildingType>([
  'drop_drill',
  'storage',
]);

/**
 * Reconciles all 13 `cradle_*` recipe tags in `src/data/recipes/layer_3.ts`
 * to the 8 authoritative Cradle Telemetry Lab nodes in `CRADLE_RESEARCH_NODES`.
 */
export const CRADLE_RESEARCH_TAG_ALIASES: Record<string, string> = {
  cradle_aurelite_ingots: 'cradle_aurelite_ingots',
  cradle_aurelite_wire: 'cradle_aurelite_ingots',
  cradle_aurelite_limiter: 'cradle_aurelite_limiter',
  cradle_quartz_crystal: 'cradle_quartz_crystal',
  cradle_quartz_silica: 'cradle_quartz_crystal',
  cradle_quartz_oscillator: 'cradle_quartz_oscillator',
  cradle_mida_fuel: 'cradle_mida_fuel',
  cradle_mida_ordnance: 'cradle_mida_fuel',
  cradle_mida_breach: 'cradle_mida_breach',
  cradle_mida_emp: 'cradle_mida_breach',
  cradle_sekiguchi_overclock: 'cradle_sekiguchi_overclock',
  cradle_sekiguchi_dna: 'cradle_sekiguchi_synthsilk',
  cradle_sekiguchi_synthsilk: 'cradle_sekiguchi_synthsilk',
};

/** Discovery-gated specimen items that reveal each Cradle Telemetry Lab faction branch in Survival mode */
export const CRADLE_DISCOVERY_ITEMS: Record<CradleFaction, readonly ItemId[]> = {
  CYBERACME: ['ore_aurelite', 'ingot_aurelite', 'part_anom_wire'],
  ARACHNE: ['ore_quartz', 'part_opt_crys', 'part_silica'],
  MIDA: ['ore_brimstone', 'ord_vol_comp'],
  SEKIGUCHI: ['bio_catalyst', 'bio_tissue', 'core_overclock'],
};

/** Tier 0 sequential onboarding milestone IDs (unlocked automatically as each Tier 0 step completes) */
export const TIER0_MILESTONE_IDS = [
  't0_scan_mine',
  't0_basic_power',
  't0_first_line',
  't0_architecture',
  't0_scripted_breach',
  't0_orbital_uplink',
] as const;

export type Tier0MilestoneId = (typeof TIER0_MILESTONE_IDS)[number];

/**
 * Authoritative Tier 0–9 HUB Milestones catalog.
 * Tier 0 entries are completed sequentially via hands-on onboarding (or skipped by veterans).
 * Tier 1–9 entries are completed in any order within their unlocked paired tier via the `04 MILESTONES` terminal.
 */
export const HUB_MILESTONES: HubMilestoneDef[] = [
  // =========================================================================
  // TIER 0 — SEQUENTIAL DROP-POD ONBOARDING (Hands-On Scaffolding)
  // =========================================================================
  {
    id: 't0_scan_mine',
    code: 'T0-01',
    tier: 0,
    requiredCompletedOrbitalPhase: 0,
    name: 'Drop-Pod Survey & Harvest',
    faction: 'TRAXUS',
    category: 'onboarding',
    summary: 'Pulse-scan nearby deposits with [V], hand-mine Ferrite/Cuprite ore, and harvest Tau-Ceti Biomass.',
    costs: [],
    unlocksBuildings: ['biomass_burner', 'power_pole'],
    guideCardId: 'guide_power_grid',
    cooldownSec: 0,
  },
  {
    id: 't0_basic_power',
    code: 'T0-02',
    tier: 0,
    requiredCompletedOrbitalPhase: 0,
    name: 'First Power Grid',
    faction: 'NUCALORIC',
    category: 'onboarding',
    summary: 'Place a Biomass Burner (G-01), load bio-fuel, place a Power Pole (P-01), and connect a power cable.',
    costs: [],
    unlocksBuildings: ['miner', 'belt', 'smelter', 'constructor', 'splitter', 'merger'],
    guideCardId: 'guide_first_automation',
    cooldownSec: 0,
  },
  {
    id: 't0_first_line',
    code: 'T0-03',
    tier: 0,
    requiredCompletedOrbitalPhase: 0,
    name: 'First Automated Line',
    faction: 'TRAXUS',
    category: 'onboarding',
    summary: 'Automate Ferrite extraction → Thermal Kiln (S-09) → Auto-Fabricator (C-35) via Conveyor Belts.',
    costs: [],
    unlocksBuildings: ['foundation', 'ramp', 'wall', 'ramp_wall'],
    guideCardId: 'guide_architecture_refund',
    cooldownSec: 0,
  },
  {
    id: 't0_architecture',
    code: 'T0-04',
    tier: 0,
    requiredCompletedOrbitalPhase: 0,
    name: 'Foundations & 100% Refund',
    faction: 'TRAXUS',
    category: 'onboarding',
    summary: 'Snap a 4m × 4m Foundation Deck (AR-01) and test dismantling ([F] / Hold X) for a 100% material refund.',
    costs: [],
    unlocksBuildings: ['turret_kinetic', 'armored_fence', 'blast_door'],
    grantsRecipeIds: ['rec_ammo_kin_spike'],
    guideCardId: 'guide_base_defense',
    cooldownSec: 0,
  },
  {
    id: 't0_scripted_breach',
    code: 'T0-05',
    tier: 0,
    requiredCompletedOrbitalPhase: 0,
    name: 'First Contact: Automated Defense',
    faction: 'MIDA',
    category: 'onboarding',
    summary: 'Deploy a belt-fed Kinetic Auto-Turret (DT-01) and neutralize the incoming UESC recon probe.',
    costs: [],
    unlocksBuildings: ['orbital_uplink', 'shell_armory'],
    guideCardId: 'guide_milestones_dcon',
    cooldownSec: 0,
  },
  {
    id: 't0_orbital_uplink',
    code: 'T0-06',
    tier: 0,
    requiredCompletedOrbitalPhase: 0,
    name: 'Orbital Charter Online',
    faction: 'CYBERACME',
    category: 'onboarding',
    summary: 'Construct the Orbital DCON Uplink (DCON-01) to open Paired Tiers 1–2 and begin the Tau Ceti Charter.',
    costs: [],
    unlocksBuildings: [],
    cooldownSec: 0,
  },

  // =========================================================================
  // TIERS 1–2 — STARTER AUTOMATION, LOGISTICS, BASE DEFENSE & DCON PHASE 1
  // (Unlocked simultaneously once Tier 0 finishes)
  // =========================================================================
  {
    id: 'tier1_bio_processing',
    code: 'T1-BIO',
    tier: 1,
    requiredCompletedOrbitalPhase: 0,
    name: 'Renewable Bio & Solar Grid',
    faction: 'NUCALORIC',
    category: 'industrial',
    summary: 'Unlocks fuel-free Solar Arrays (SP-12), glass observation blocks, Bio-Cell Briquettes & Bio-Patch Kits.',
    costs: [
      { item: 'part_deimos_plate', amount: 25 },
      { item: 'part_alt_wire', amount: 30 },
      { item: 'bio_raw', amount: 20 },
    ],
    unlocksBuildings: ['solar_panel', 'glass_foundation', 'window_wall'],
    cooldownSec: 15,
  },
  {
    id: 'tier1_field_ops',
    code: 'T1-LOG',
    tier: 1,
    requiredCompletedOrbitalPhase: 0,
    name: 'Logistics Mk.2 & Cradle Lab',
    faction: 'CYBERACME',
    category: 'logistics',
    summary: 'Unlocks 120/min Belt Mk.2 (in-place upgrade), Black Market Deconstructor (BM-09) & Cradle Telemetry Lab (CTL-03).',
    costs: [
      { item: 'part_deimos_plate', amount: 30 },
      { item: 'part_deimos_rod', amount: 30 },
      { item: 'part_cond_cable', amount: 15 },
    ],
    unlocksBuildings: ['belt_mk2', 'sink', 'telemetry_lab'],
    guideCardId: 'guide_ergonomics_upgrades',
    cooldownSec: 15,
  },
  {
    id: 'tier2_part_assembly',
    code: 'T2-ASM',
    tier: 2,
    requiredCompletedOrbitalPhase: 0,
    name: 'Dual-Feed Part Assembly',
    faction: 'CYBERACME',
    category: 'industrial',
    summary: 'Unlocks the Dual-Feed Integrator (A-77), Cuprite Foil, Kinetic Rotors, and Structural Frames.',
    costs: [
      { item: 'part_deimos_plate', amount: 40 },
      { item: 'part_reinf_plate', amount: 8 },
      { item: 'part_cond_cable', amount: 25 },
    ],
    unlocksBuildings: ['assembler'],
    cooldownSec: 20,
  },
  {
    id: 'tier2_runner_gear',
    code: 'T2-WAR',
    tier: 2,
    requiredCompletedOrbitalPhase: 0,
    name: 'Tactical Recon & Robot Army',
    faction: 'TRAXUS',
    category: 'warfare',
    summary: 'Unlocks Unit Fabricator Bay (UF-01), Tactical Radar Tower (RD-01), Kinetic Cutter & Telemetry Scanner.',
    costs: [
      { item: 'part_reinf_plate', amount: 12 },
      { item: 'part_kin_rotor', amount: 8 },
      { item: 'part_cond_cable', amount: 25 },
    ],
    unlocksBuildings: ['radar_tower', 'unit_fabricator'],
    guideCardId: 'guide_robot_army',
    cooldownSec: 20,
  },
  {
    id: 'tier2_orbital_p1',
    code: 'T2-P1',
    tier: 2,
    requiredCompletedOrbitalPhase: 0,
    name: 'Orbital Phase 1 Blueprints',
    faction: 'CYBERACME',
    category: 'orbital',
    summary: 'Unlocks Orbital Hull Plating (P1) assembly required to launch DCON Phase 1 and unlock Tiers 3–4.',
    costs: [
      { item: 'part_reinf_plate', amount: 10 },
      { item: 'part_kin_rotor', amount: 10 },
      { item: 'part_poly_conc', amount: 30 },
    ],
    unlocksBuildings: [],
    cooldownSec: 20,
  },

  // =========================================================================
  // TIERS 3–4 — THERMAL POWER, TRAXUS STEEL, MAGLEV TRAINS & ARTILLERY
  // (Unlocked by completing Orbital DCON Phase 1)
  // =========================================================================
  {
    id: 'tier3_thermal_power',
    code: 'T3-PWR',
    tier: 3,
    requiredCompletedOrbitalPhase: 1,
    name: 'Pressurized Fluids & Thermal Power',
    faction: 'NUCALORIC',
    category: 'industrial',
    summary: 'First fully automated power! Unlocks Fluid Extractor (FE-02), Fluid Pipes (P-04) & 75 MW Thermal Generator (TG-75).',
    costs: [
      { item: 'part_reinf_plate', amount: 15 },
      { item: 'part_cuprite_foil', amount: 20 },
      { item: 'part_kin_rotor', amount: 10 },
    ],
    unlocksBuildings: ['fluid_extractor', 'pipe', 'coal_generator'],
    guideCardId: 'guide_fluids_thermal',
    cooldownSec: 25,
  },
  {
    id: 'tier3_traxus_metallurgy',
    code: 'T3-STL',
    tier: 3,
    requiredCompletedOrbitalPhase: 1,
    name: 'Traxus Steel & Heavy Extraction',
    faction: 'TRAXUS',
    category: 'industrial',
    summary: 'Unlocks Alloy Crucible (AC-16), Extractor Mk.2 (M-02), Belt Mk.3 (270/min), Power Pole Mk.2 & Traxus Steel.',
    costs: [
      { item: 'part_struct_frame', amount: 12 },
      { item: 'part_kin_rotor', amount: 12 },
      { item: 'part_poly_conc', amount: 50 },
    ],
    unlocksBuildings: ['foundry', 'miner_mk2', 'belt_mk3', 'power_pole_mk2'],
    cooldownSec: 25,
  },
  {
    id: 'tier4_advanced_steel',
    code: 'T4-TRN',
    tier: 4,
    requiredCompletedOrbitalPhase: 1,
    name: 'Advanced Steel & Maglev Unirail',
    faction: 'TRAXUS',
    category: 'logistics',
    summary: 'Unlocks Armored Composite Beams, Servo Drive Motors, and the complete TR-00..03 / TS-01 Maglev Train Fleet.',
    costs: [
      { item: 'part_trax_beam', amount: 30 },
      { item: 'part_press_cond', amount: 30 },
      { item: 'part_struct_frame', amount: 15 },
    ],
    unlocksBuildings: ['train_track', 'train_station', 'train_locomotive', 'train_solid_car', 'train_liquid_car'],
    guideCardId: 'guide_maglev_trains',
    cooldownSec: 30,
  },
  {
    id: 'tier4_combat_ops',
    code: 'T4-WAR',
    tier: 4,
    requiredCompletedOrbitalPhase: 1,
    name: 'Heavy Artillery, Railguns & Shields',
    faction: 'MIDA',
    category: 'warfare',
    summary: 'Unlocks HT-155 Heavy Artillery Battery, DT-02 Heavy Rail Turret, SG-01 Dome Shield Generator & Combat Munitions.',
    costs: [
      { item: 'part_trax_beam', amount: 25 },
      { item: 'part_press_cond', amount: 25 },
      { item: 'part_reinf_plate', amount: 20 },
    ],
    unlocksBuildings: ['artillery_battery', 'turret_rail', 'shield_generator'],
    guideCardId: 'guide_artillery',
    cooldownSec: 30,
  },
  {
    id: 'tier4_orbital_p2',
    code: 'T4-P2',
    tier: 4,
    requiredCompletedOrbitalPhase: 1,
    name: 'Orbital Phase 2 Blueprints',
    faction: 'CYBERACME',
    category: 'orbital',
    summary: 'Unlocks Exoskeletal Rigging & Neural Wire Loom assembly required for DCON Phase 2 (opens Tiers 5–6).',
    costs: [
      { item: 'part_armor_beam', amount: 15 },
      { item: 'part_servo_motor', amount: 10 },
      { item: 'part_cond_cable', amount: 50 },
    ],
    unlocksBuildings: [],
    cooldownSec: 30,
  },

  // =========================================================================
  // TIERS 5–6 — PETRO-POLYMERS, FUEL POWER, QUAD ASSEMBLY, IADS & ICBM SILOS
  // (Unlocked by completing Orbital DCON Phase 2)
  // =========================================================================
  {
    id: 'tier5_petro_processing',
    code: 'T5-OIL',
    tier: 5,
    requiredCompletedOrbitalPhase: 2,
    name: 'Petro-Polymer Refining & Fuel Power',
    faction: 'NUCALORIC',
    category: 'industrial',
    summary: 'Unlocks Petro-Bio Separator (PB-30), 250 MW Fuel Generator (FG-250), Belt Mk.4 (480/min), Polymer & Elastomer.',
    costs: [
      { item: 'part_servo_motor', amount: 15 },
      { item: 'part_armor_beam', amount: 25 },
      { item: 'part_press_cond', amount: 40 },
    ],
    unlocksBuildings: ['refinery', 'fuel_generator', 'belt_mk4'],
    guideCardId: 'guide_petro_byproducts',
    cooldownSec: 35,
  },
  {
    id: 'tier5_packaging',
    code: 'T5-PKG',
    tier: 5,
    requiredCompletedOrbitalPhase: 2,
    name: 'Fluid Packaging & Hyper-Fuel',
    faction: 'NUCALORIC',
    category: 'logistics',
    summary: 'Unlocks Canister Sealer (CS-10) for reversible fluid packaging and high-density Hyper-Fuel refining.',
    costs: [
      { item: 'part_polymer', amount: 40 },
      { item: 'part_elastomer', amount: 30 },
      { item: 'part_trax_beam', amount: 25 },
    ],
    unlocksBuildings: ['packager'],
    grantsRecipeTags: ['tier5_hyperfuel'],
    cooldownSec: 35,
  },
  {
    id: 'tier5_industrial_mfg',
    code: 'T5-MFG',
    tier: 5,
    requiredCompletedOrbitalPhase: 2,
    name: 'Quad-Core Assembly & Mobility',
    faction: 'CYBERACME',
    category: 'industrial',
    summary: 'Unlocks 4-input Quad-Core Assembler (QA-55), Power Pole Mk.3, Compute Cores & Runner Mobility Gear.',
    costs: [
      { item: 'part_polymer', amount: 40 },
      { item: 'part_elastomer', amount: 40 },
      { item: 'part_servo_motor', amount: 20 },
    ],
    unlocksBuildings: ['manufacturer', 'power_pole_mk3'],
    grantsRecipeTags: ['tier5_mobility_gear'],
    cooldownSec: 35,
  },
  {
    id: 'tier5_mida_munitions',
    code: 'T5-IADS',
    tier: 5,
    requiredCompletedOrbitalPhase: 2,
    name: 'MIDA Munitions & CIWS Air Defense',
    faction: 'CYBERACME',
    category: 'warfare',
    summary: 'Unlocks CIWS-01 Point-Defense Interceptor (links with RD-01 Radar) and advanced MIDA pulse/smart munitions.',
    costs: [
      { item: 'part_armor_beam', amount: 25 },
      { item: 'part_polymer', amount: 30 },
      { item: 'part_servo_motor', amount: 15 },
    ],
    unlocksBuildings: ['point_defense'],
    guideCardId: 'guide_iads_air_defense',
    cooldownSec: 35,
  },
  {
    id: 'tier6_quad_assembly',
    code: 'T6-MIX',
    tier: 6,
    requiredCompletedOrbitalPhase: 2,
    name: 'Phase-Mix Reactors, Mk.3 Drills & Jetpacks',
    faction: 'SEKIGUCHI',
    category: 'industrial',
    summary: 'Unlocks Phase-Mix Reactor (PM-75), Extractor Mk.3 (M-03), Heavy Frames, Supercomputers & Thruster Pack.',
    costs: [
      { item: 'elec_compute', amount: 12 },
      { item: 'part_heavy_frame', amount: 10 },
      { item: 'part_polymer', amount: 50 },
    ],
    unlocksBuildings: ['blender', 'miner_mk3'],
    grantsRecipeTags: ['tier6_thruster_gear'],
    cooldownSec: 40,
  },
  {
    id: 'tier6_combat_ops',
    code: 'T6-ICBM',
    tier: 6,
    requiredCompletedOrbitalPhase: 2,
    name: 'Strategic Missile Silo (MS-01)',
    faction: 'MIDA',
    category: 'warfare',
    summary: 'Unlocks subterranean MS-01 Strategic Missile Silo for map-wide HE, EMP, and Tactical Fission strikes.',
    costs: [
      { item: 'part_heavy_frame', amount: 12 },
      { item: 'elec_compute', amount: 12 },
      { item: 'part_armor_beam', amount: 30 },
    ],
    unlocksBuildings: ['missile_silo'],
    guideCardId: 'guide_missile_silo',
    cooldownSec: 40,
  },
  {
    id: 'tier6_orbital_p3',
    code: 'T6-P3',
    tier: 6,
    requiredCompletedOrbitalPhase: 2,
    name: 'Orbital Phase 3 Blueprints',
    faction: 'CYBERACME',
    category: 'orbital',
    summary: 'Unlocks Orbital Drive Engines & Predictive Control Systems for DCON Phase 3 (opens Tiers 7–8).',
    costs: [
      { item: 'part_heavy_frame', amount: 15 },
      { item: 'elec_compute', amount: 15 },
      { item: 'part_servo_motor', amount: 25 },
    ],
    unlocksBuildings: [],
    cooldownSec: 40,
  },

  // =========================================================================
  // TIERS 7–8 — CETINITE LOOP, CRYO-GASES, SYNCHROTRON & HAZARD FISSION
  // (Unlocked by completing Orbital DCON Phase 3)
  // =========================================================================
  {
    id: 'tier7_cetinite_refining',
    code: 'T7-CET',
    tier: 7,
    requiredCompletedOrbitalPhase: 3,
    name: 'Cetinite Closed-Loop & Belt Mk.5',
    faction: 'SEKIGUCHI',
    category: 'industrial',
    summary: 'Unlocks 780/min Mag-Lev Belt Mk.5, Cetinite refining loops, Acid synthesis & Volt Batteries.',
    costs: [
      { item: 'part_heavy_frame', amount: 20 },
      { item: 'elec_compute', amount: 20 },
      { item: 'part_polymer', amount: 60 },
    ],
    unlocksBuildings: ['belt_mk5'],
    grantsRecipeTags: ['tier7_acid_batteries'],
    cooldownSec: 45,
  },
  {
    id: 'tier7_control_systems',
    code: 'T7-HAZ',
    tier: 7,
    requiredCompletedOrbitalPhase: 3,
    name: 'Paradox Control & Hazard Suits',
    faction: 'ARACHNE',
    category: 'industrial',
    summary: 'Unlocks Paradox Compute systems, Cryo-Cooling assemblies, and radiation-proof Runner Hazard Suits.',
    costs: [
      { item: 'part_clad_cet', amount: 30 },
      { item: 'elec_compute', amount: 20 },
      { item: 'part_heavy_frame', amount: 15 },
    ],
    unlocksBuildings: [],
    grantsRecipeTags: ['tier7_hazard_gear'],
    cooldownSec: 45,
  },
  {
    id: 'tier7_orbital_recon_sat',
    code: 'T7-SAT',
    tier: 7,
    requiredCompletedOrbitalPhase: 3,
    name: 'Orbital Recon Satellite Uplink (SAT-07)',
    faction: 'CYBERACME',
    category: 'warfare',
    summary:
      'Deploys live top-down SAT-07 Orbital Recon Satellite optics with real-time 3D battlefield picture, FLIR thermal mode, live enemy brackets, and pinpoint Artillery/ICBM/Army targeting.',
    costs: [
      { item: 'elec_compute', amount: 15 },
      { item: 'part_opt_crys', amount: 30 },
      { item: 'part_clad_cet', amount: 25 },
    ],
    unlocksBuildings: [],
    unlocksCapabilities: [
      'SAT-07 Live Top-Down 3D Orbital Satellite Feed ([O] / Map / War Room)',
      'Optical & FLIR Thermal Modes + Real-Time Hostile Unit & UESC Structure Tracking Brackets',
      'Pinpoint Live Targeting for HT-155 Artillery, MS-01 Strategic Missiles & Friendly Army Orders',
    ],
    cooldownSec: 45,
  },
  {
    id: 'tier8_cryo_gases',
    code: 'T8-SYNC',
    tier: 8,
    requiredCompletedOrbitalPhase: 3,
    name: 'Cryo-Nitrogen, Rocket Fuel & Synchrotron',
    faction: 'ARACHNE',
    category: 'industrial',
    summary: 'Unlocks Well Pressurizer (WP-150), Synchrotron Collider (SC-500), Rocket Propulsion, Endgame Munitions & Hover Rig.',
    costs: [
      { item: 'part_fused_frame', amount: 12 },
      { item: 'part_cryo_cool', amount: 20 },
      { item: 'elec_paradox', amount: 12 },
    ],
    unlocksBuildings: ['well_pressurizer', 'synchrotron'],
    grantsRecipeTags: ['tier8_rocket_propulsion', 'tier8_synchrotron', 'tier8_munitions', 'tier8_hover_rig'],
    guideCardId: 'guide_endgame_fission_quantum',
    cooldownSec: 50,
  },
  {
    id: 'tier8_hazard_fission',
    code: 'T8-NUC',
    tier: 8,
    requiredCompletedOrbitalPhase: 3,
    name: 'Hazard Fission Power & Reprocessing',
    faction: 'MIDA',
    category: 'industrial',
    summary: 'Unlocks 2,500 MW Fission Reactor (FR-2500), Isotope/Breeder Fuel Rods, and radioactive waste reprocessing.',
    costs: [
      { item: 'part_fused_frame', amount: 10 },
      { item: 'elec_paradox', amount: 10 },
      { item: 'part_em_rod', amount: 20 },
    ],
    unlocksBuildings: ['fission_reactor'],
    grantsRecipeTags: ['tier8_waste_reprocessing'],
    requiresFeatureFlag: 'ENABLE_FISSION_MODULE',
    cooldownSec: 50,
  },
  {
    id: 'tier8_orbital_p4',
    code: 'T8-P4',
    tier: 8,
    requiredCompletedOrbitalPhase: 3,
    name: 'Orbital Phase 4 Blueprints',
    faction: 'CYBERACME',
    category: 'orbital',
    summary: 'Unlocks Deep-Space Containment payloads required to complete DCON Phase 4 and open Tier 9.',
    costs: [
      { item: 'part_fused_frame', amount: 15 },
      { item: 'elec_paradox', amount: 15 },
      { item: 'part_cryo_cool', amount: 25 },
    ],
    unlocksBuildings: [],
    cooldownSec: 50,
  },

  // =========================================================================
  // TIER 9 — ANOMALOUS COMPILER, JJARO ALLOYS & SLIPSPACE CHARTER FINALE
  // (Unlocked by completing Orbital DCON Phase 4)
  // =========================================================================
  {
    id: 'tier9_matter_conversion',
    code: 'T9-ANOM',
    tier: 9,
    requiredCompletedOrbitalPhase: 4,
    name: 'Anomalous Matter Conversion & Jjaro Alloys',
    faction: 'COMPILER',
    category: 'industrial',
    summary: 'Unlocks Anomaly Transmuter (AT-250), Photonic Gas, Chrono-Crystals, and Jjaro Alloy forging.',
    costs: [
      { item: 'part_fused_frame', amount: 20 },
      { item: 'elec_paradox', amount: 20 },
      { item: 'part_cryo_cool', amount: 30 },
    ],
    unlocksBuildings: ['transmuter'],
    grantsRecipeTags: ['tier9_jjaro_alloys'],
    cooldownSec: 60,
  },
  {
    id: 'tier9_quantum_encoding',
    code: 'T9-QLM',
    tier: 9,
    requiredCompletedOrbitalPhase: 4,
    name: 'Quantum Loom & Slipspace Charter Finale',
    faction: 'COMPILER',
    category: 'orbital',
    summary: 'Unlocks Quantum Loom (QL-1000), Ionized Propulsion, zero-waste Anomaly Fission & Phase 5 Slipspace Launch.',
    costs: [
      { item: 'part_jjaro_mesh', amount: 20 },
      { item: 'part_chrono', amount: 15 },
      { item: 'elec_fluctuator', amount: 15 },
    ],
    unlocksBuildings: ['quantum_loom'],
    grantsRecipeTags: ['tier9_ionized_propulsion', 'tier9_anomaly_fission', 'tier9_orbital_p5'],
    cooldownSec: 60,
  },
];

export const HUB_MILESTONES_BY_ID: Record<string, HubMilestoneDef> = Object.fromEntries(
  HUB_MILESTONES.map((m) => [m.id, m])
);

/** Returns all active HUB milestones (respecting optional feature flags such as ENABLE_FISSION_MODULE). */
export function getActiveHubMilestones(
  enableFission = DEFAULT_FEATURE_FLAGS.ENABLE_FISSION_MODULE
): HubMilestoneDef[] {
  return HUB_MILESTONES.filter(
    (m) => !m.requiresFeatureFlag || (m.requiresFeatureFlag === 'ENABLE_FISSION_MODULE' && enableFission)
  );
}

/** True once all 6 Tier 0 onboarding steps are done or the player clicked Skip Onboarding. */
export function isOnboardingComplete(state: WorldState): boolean {
  if (state.progression.sandboxUnlockAll) return true;
  const tut = state.progression.tutorial;
  if (tut?.onboardingSkipped) return true;
  if ((tut?.onboardingStepIndex ?? 0) >= TIER0_MILESTONE_IDS.length) return true;
  return state.progression.unlockedMilestones.includes('t0_orbital_uplink');
}

/** Number of Orbital DCON Phases fully completed (0..5). */
export function getCompletedOrbitalPhaseCount(state: WorldState): number {
  if (state.progression.charterCompleted) return 5;
  return Math.max(0, (state.progression.orbitalPhase ?? 1) - 1);
}

/** Highest paired Tier currently open to the player (0 during onboarding, 2 after T0, 4 after P1, 6 after P2, 8 after P3, 9 after P4). */
export function getMaxUnlockedTier(state: WorldState): number {
  if (state.progression.sandboxUnlockAll) return 9;
  if (!isOnboardingComplete(state)) return 0;
  const completedPhases = getCompletedOrbitalPhaseCount(state);
  if (completedPhases >= 4) return 9;
  if (completedPhases === 3) return 8;
  if (completedPhases === 2) return 6;
  if (completedPhases === 1) return 4;
  return 2;
}

/** True when a HUB Milestone is unlocked for selection & delivery (its paired Tier is open and it isn't finished yet). */
export function isMilestoneAvailable(state: WorldState, milestoneId: string): boolean {
  const def = HUB_MILESTONES_BY_ID[milestoneId];
  if (!def) return false;
  if (def.requiresFeatureFlag === 'ENABLE_FISSION_MODULE' && !DEFAULT_FEATURE_FLAGS.ENABLE_FISSION_MODULE) {
    return false;
  }
  if (state.progression.unlockedMilestones.includes(milestoneId)) return false;
  if (def.tier === 0) {
    const idx = TIER0_MILESTONE_IDS.indexOf(milestoneId as Tier0MilestoneId);
    const cur = state.progression.tutorial?.onboardingStepIndex ?? 0;
    return idx === cur;
  }
  if (!isOnboardingComplete(state)) return false;
  return getCompletedOrbitalPhaseCount(state) >= def.requiredCompletedOrbitalPhase;
}

/** Precomputed lookup: which milestone unlocks each player-buildable building. */
const BUILDING_UNLOCK_MILESTONE_MAP: Partial<Record<BuildingType, string>> = (() => {
  const map: Partial<Record<BuildingType, string>> = {};
  for (const m of HUB_MILESTONES) {
    for (const b of m.unlocksBuildings) {
      map[b] = m.id;
    }
  }
  return map;
})();

export function getBuildingUnlockMilestone(type: BuildingType): HubMilestoneDef | null {
  const id = BUILDING_UNLOCK_MILESTONE_MAP[type];
  return id ? HUB_MILESTONES_BY_ID[id] ?? null : null;
}

export const SATELLITE_RECON_MILESTONE_ID = 'tier7_orbital_recon_sat';

/**
 * Authoritative check: has the player unlocked the late-game SAT-07 Orbital Recon Satellite upgrade?
 * Always true in Sandbox (`sandboxUnlockAll === true`); in Survival requires Tier 7 Milestone `T7-SAT`.
 */
export function isSatelliteReconUnlocked(state: WorldState): boolean {
  if (state.progression.sandboxUnlockAll) return true;
  return state.progression.unlockedMilestones.includes(SATELLITE_RECON_MILESTONE_ID);
}

/**
 * Authoritative check: can the player place/use `buildingType` right now?
 * Always true in Sandbox (`sandboxUnlockAll === true`).
 * In Survival, starter buildings are always available; all other buildings require their Milestone unlocked.
 */
export function isBuildingUnlocked(state: WorldState, type: BuildingType): boolean {
  if (state.progression.sandboxUnlockAll) return true;
  if (STARTER_BUILDINGS.has(type)) return true;
  const reqId = BUILDING_UNLOCK_MILESTONE_MAP[type];
  if (!reqId) return true; // AI-only or unmapped structural fallback
  return state.progression.unlockedMilestones.includes(reqId);
}

/**
 * Authoritative check: can the player craft/select `recipe` right now?
 * Always true in Sandbox (`sandboxUnlockAll === true`) or when `recipe.unlockMilestoneId` is unset (Layer 0).
 * In Survival, checks:
 * 1. Direct `unlockedMilestones` or `unlockedResearch` match
 * 2. Alias match for Cradle Telemetry Lab faction nodes (`CRADLE_RESEARCH_TAG_ALIASES`)
 * 3. `grantsRecipeTags` or `grantsRecipeIds` on any completed HUB Milestone
 */
export function isRecipeUnlocked(state: WorldState, recipe: RecipeDef): boolean {
  if (state.progression.sandboxUnlockAll) return true;
  const tag = recipe.unlockMilestoneId;
  if (!tag) return true;

  const unlockedM = state.progression.unlockedMilestones;
  const unlockedR = state.progression.unlockedResearch;

  if (unlockedM.includes(tag) || unlockedR.includes(tag)) return true;

  const cradleAlias = CRADLE_RESEARCH_TAG_ALIASES[tag];
  if (cradleAlias && unlockedR.includes(cradleAlias)) return true;

  for (const mId of unlockedM) {
    const def = HUB_MILESTONES_BY_ID[mId];
    if (!def) continue;
    if (def.grantsRecipeTags?.includes(tag)) return true;
    if (def.grantsRecipeIds?.includes(recipe.id)) return true;
  }

  return false;
}

/**
 * Discovery-gated visibility check for Cradle Telemetry Lab (`CTL-03`) faction branches.
 * In Sandbox (`sandboxUnlockAll === true`), all 4 trees are visible immediately.
 * In Survival, each tree remains classified until the player discovers/harvests a specimen (or completes a node in it).
 */
export function isCradleTreeDiscovered(state: WorldState, faction: CradleFaction): boolean {
  if (state.progression.sandboxUnlockAll) return true;
  const discovered = state.progression.tutorial?.discoveredFactions ?? [];
  if (discovered.includes(faction)) return true;

  // Also count as discovered if player already researched any node in that faction
  const facPrefix =
    faction === 'CYBERACME'
      ? 'cradle_aurelite'
      : faction === 'ARACHNE'
        ? 'cradle_quartz'
        : faction === 'MIDA'
          ? 'cradle_mida'
          : 'cradle_sekiguchi';
  return state.progression.unlockedResearch.some((r) => r.startsWith(facPrefix));
}
