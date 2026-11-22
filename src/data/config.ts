/**
 * Project Tau Ceti — Global Feature Flags & Progression Configuration.
 * Pure headless data module (zero Three.js or DOM imports).
 */

export interface FeatureFlags {
  /** Optional Layer 7 Hazard Fission + Layer 8 zero-waste Anomaly Fission loop */
  ENABLE_FISSION_MODULE: boolean;
  /**
   * Playtesting mode: progression tracking, Orbital DCON Phases, and Cradle Telemetry
   * milestones still operate and record completions, but nothing is locked behind upgrades.
   */
  UNLOCK_ALL_PROGRESSION: boolean;
  /**
   * Multiplier applied to Orbital DCON Charter delivery counts (0.1 = Prototype scale,
   * 1.0 = Full Satisfactory 1.0 Charter scale).
   */
  ORBITAL_PHASE_SCALE: number;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  ENABLE_FISSION_MODULE: true,
  UNLOCK_ALL_PROGRESSION: true,
  ORBITAL_PHASE_SCALE: 0.1,
};

export interface OrbitalPhaseRequirement {
  itemId: string;
  /** Full Satisfactory 1.0 Charter target quantity */
  fullCharterCount: number;
}

export interface OrbitalPhaseDef {
  phase: 1 | 2 | 3 | 4 | 5;
  code: string;
  name: string;
  unlocksDescription: string;
  requirements: OrbitalPhaseRequirement[];
}

export const ORBITAL_DCON_PHASES: OrbitalPhaseDef[] = [
  {
    phase: 1,
    code: 'DCON-P1',
    name: 'Orbital Phase 1 — Initial Uplift',
    unlocksDescription: 'Tiers 3–4 (Thermal Power & Traxus Metallurgy)',
    requirements: [{ itemId: 'orb_hull_plate', fullCharterCount: 50 }],
  },
  {
    phase: 2,
    code: 'DCON-P2',
    name: 'Orbital Phase 2 — Industrial Scaling',
    unlocksDescription: 'Tiers 5–6 (Petro-Polymers & Quad-Core Assembly)',
    requirements: [
      { itemId: 'orb_hull_plate', fullCharterCount: 1000 },
      { itemId: 'orb_exo_rig', fullCharterCount: 1000 },
      { itemId: 'orb_wire_loom', fullCharterCount: 100 },
    ],
  },
  {
    phase: 3,
    code: 'DCON-P3',
    name: 'Orbital Phase 3 — Megacorporate Integration',
    unlocksDescription: 'Tiers 7–8 (Cetinite Closed-Loop & Cryo-Gases)',
    requirements: [
      { itemId: 'orb_exo_rig', fullCharterCount: 2500 },
      { itemId: 'orb_drive_eng', fullCharterCount: 500 },
      { itemId: 'orb_pred_ctrl', fullCharterCount: 100 },
    ],
  },
  {
    phase: 4,
    code: 'DCON-P4',
    name: 'Orbital Phase 4 — Deep-Space Containment',
    unlocksDescription: 'Tier 9 (Anomalous Compiler & Jjaro Endgame)',
    requirements: [
      { itemId: 'orb_dir_ai', fullCharterCount: 500 },
      { itemId: 'orb_mag_gen', fullCharterCount: 500 },
      { itemId: 'orb_thruster', fullCharterCount: 250 },
      { itemId: 'orb_neutron', fullCharterCount: 100 },
    ],
  },
  {
    phase: 5,
    code: 'DCON-P5',
    name: 'Orbital Phase 5 — Tau Ceti Charter Launch',
    unlocksDescription: 'Victory / Slipspace Charter Completion',
    requirements: [
      { itemId: 'orb_neutron', fullCharterCount: 1000 },
      { itemId: 'orb_bio_sculp', fullCharterCount: 1000 },
      { itemId: 'orb_comp_srv', fullCharterCount: 256 },
      { itemId: 'orb_slip_drv', fullCharterCount: 200 },
    ],
  },
];

export function getScaledPhaseTarget(
  fullCharterCount: number,
  scale = DEFAULT_FEATURE_FLAGS.ORBITAL_PHASE_SCALE
): number {
  return Math.max(1, Math.round(fullCharterCount * scale));
}
