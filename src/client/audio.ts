import * as THREE from 'three';
import {
  getBuildingCenterWorld,
  isBeltType,
  isMinerType,
} from '../shared/recipes';
import {
  CLIFF_WATERFALLS,
  COAST_WATERFALL_ARCH,
  getTerrainHeight,
  LAKE_FOREST_WATERFALLS,
  TOXIC_SPIRES,
} from '../shared/worldGen';
import {
  evaluateStrategicMissileArc,
  getBuildingMaxHp,
  getUnitTeam,
} from '../shared/combatUnits';
import { getFactorySurfaceInfo } from '../shared/structures';
import {
  BuildingEntity,
  EnemyAlertState,
  EnemyKind,
  MissileWarheadType,
  TeamId,
  WorldState,
} from '../shared/types';

export type AudioBus = 'sfx' | 'machines' | 'ambience' | 'ui';

export interface AudioSettings {
  muted: boolean;
  master: number;
  sfx: number;
  machines: number;
  ambience: number;
  ui: number;
}

export interface SfxEntry {
  file: string;
  bus: AudioBus;
  gain: number;
  loop?: boolean;
  refDist?: number;
  maxDist?: number;
  minIntervalSec?: number;
  pitchJitter?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
}

/**
 * Complete 93-clip ForgeGrid Marathon SFX Library manifest mapped 1:1 to `public/audio/*.mp3`.
 */
export const SFX_MANIFEST = {
  // 1. Handheld Tools, Weapons, Build Gun & Repair
  sfx_chisel_mine_rock: { file: 'audio/sfx_chisel_mine_rock.mp3', bus: 'sfx', gain: 0.62, minIntervalSec: 0.12, pitchJitter: 0.08 },
  sfx_chisel_chop_wood: { file: 'audio/sfx_chisel_chop_wood.mp3', bus: 'sfx', gain: 0.62, minIntervalSec: 0.12, pitchJitter: 0.08 },
  sfx_baton_swing: { file: 'audio/sfx_baton_swing.mp3', bus: 'sfx', gain: 0.66, minIntervalSec: 0.14, pitchJitter: 0.07 },
  sfx_baton_shock_hit: { file: 'audio/sfx_baton_shock_hit.mp3', bus: 'sfx', gain: 0.78, refDist: 8, maxDist: 42, minIntervalSec: 0.12, pitchJitter: 0.06 },
  sfx_spike_fire: { file: 'audio/sfx_spike_fire.mp3', bus: 'sfx', gain: 0.8, minIntervalSec: 0.08, pitchJitter: 0.04 },
  sfx_spike_dry_fire: { file: 'audio/sfx_spike_dry_fire.mp3', bus: 'sfx', gain: 0.65, minIntervalSec: 0.14, pitchJitter: 0.03 },
  sfx_spike_reload_seat: { file: 'audio/sfx_spike_reload_seat.mp3', bus: 'sfx', gain: 0.68, minIntervalSec: 0.08, pitchJitter: 0.04 },
  sfx_spike_impact: { file: 'audio/sfx_spike_impact.mp3', bus: 'sfx', gain: 0.7, refDist: 10, maxDist: 55, minIntervalSec: 0.06, pitchJitter: 0.07 },
  sfx_pulse_fire: { file: 'audio/sfx_pulse_fire.mp3', bus: 'sfx', gain: 0.52, minIntervalSec: 0.055, pitchJitter: 0.05 },
  sfx_patch_heal: { file: 'audio/sfx_patch_heal.mp3', bus: 'sfx', gain: 0.72, minIntervalSec: 0.3 },
  sfx_zipline_deploy: { file: 'audio/sfx_zipline_deploy.mp3', bus: 'sfx', gain: 0.72, minIntervalSec: 0.2 },
  sfx_zipline_ride_loop: { file: 'audio/sfx_zipline_ride_loop.mp3', bus: 'sfx', gain: 0.44, loop: true },
  sfx_drop_drill_deploy: { file: 'audio/sfx_drop_drill_deploy.mp3', bus: 'sfx', gain: 0.76, refDist: 10, maxDist: 45, minIntervalSec: 0.2 },
  sfx_cluster_throw: { file: 'audio/sfx_cluster_throw.mp3', bus: 'sfx', gain: 0.7, minIntervalSec: 0.15, pitchJitter: 0.05 },
  sfx_cluster_detonator: { file: 'audio/sfx_cluster_detonator.mp3', bus: 'sfx', gain: 0.72, minIntervalSec: 0.15 },
  sfx_cluster_explosion: { file: 'audio/sfx_cluster_explosion.mp3', bus: 'sfx', gain: 0.92, refDist: 28, maxDist: 220, minIntervalSec: 0.08, pitchJitter: 0.06 },
  sfx_telemetry_scan: { file: 'audio/sfx_telemetry_scan.mp3', bus: 'sfx', gain: 0.68, minIntervalSec: 0.5 },
  sfx_build_place: { file: 'audio/sfx_build_place.mp3', bus: 'sfx', gain: 0.64, refDist: 10, maxDist: 40, minIntervalSec: 0.06, pitchJitter: 0.05 },
  sfx_build_snap: { file: 'audio/sfx_build_snap.mp3', bus: 'sfx', gain: 0.5, minIntervalSec: 0.045, pitchJitter: 0.06 },
  sfx_build_upgrade: { file: 'audio/sfx_build_upgrade.mp3', bus: 'sfx', gain: 0.72, minIntervalSec: 0.12, pitchJitter: 0.04 },
  sfx_build_dismantle: { file: 'audio/sfx_build_dismantle.mp3', bus: 'sfx', gain: 0.65, minIntervalSec: 0.08, pitchJitter: 0.05 },
  sfx_structure_repair: { file: 'audio/sfx_structure_repair.mp3', bus: 'sfx', gain: 0.72, refDist: 10, maxDist: 40, minIntervalSec: 0.18, pitchJitter: 0.05 },

  // 2. Player Movement, Suit & Survival
  sfx_footstep_dirt: { file: 'audio/sfx_footstep_dirt.mp3', bus: 'sfx', gain: 0.28, minIntervalSec: 0.3, pitchJitter: 0.1 },
  sfx_footstep_metal: { file: 'audio/sfx_footstep_metal.mp3', bus: 'sfx', gain: 0.3, minIntervalSec: 0.3, pitchJitter: 0.09 },
  sfx_player_jump: { file: 'audio/sfx_player_jump.mp3', bus: 'sfx', gain: 0.42, minIntervalSec: 0.15, pitchJitter: 0.05 },
  sfx_player_land: { file: 'audio/sfx_player_land.mp3', bus: 'sfx', gain: 0.52, minIntervalSec: 0.14, pitchJitter: 0.06 },
  sfx_ladder_step: { file: 'audio/sfx_ladder_step.mp3', bus: 'sfx', gain: 0.36, minIntervalSec: 0.16, pitchJitter: 0.08 },
  sfx_jetpack_loop: { file: 'audio/sfx_jetpack_loop.mp3', bus: 'sfx', gain: 0.46, loop: true },
  sfx_jetpack_burst: { file: 'audio/sfx_jetpack_burst.mp3', bus: 'sfx', gain: 0.58, minIntervalSec: 0.18, pitchJitter: 0.06 },
  sfx_player_hurt: { file: 'audio/sfx_player_hurt.mp3', bus: 'sfx', gain: 0.74, minIntervalSec: 0.22, pitchJitter: 0.05 },
  sfx_player_respawn: { file: 'audio/sfx_player_respawn.mp3', bus: 'sfx', gain: 0.76, minIntervalSec: 1.0 },

  // 3. Combat Robots (Friendly Army & Hostile UESC)
  sfx_enemy_suspicious: { file: 'audio/sfx_enemy_suspicious.mp3', bus: 'sfx', gain: 0.52, refDist: 10, maxDist: 48, minIntervalSec: 0.35, pitchJitter: 0.05 },
  sfx_enemy_alert_combat: { file: 'audio/sfx_enemy_alert_combat.mp3', bus: 'sfx', gain: 0.64, refDist: 14, maxDist: 65, minIntervalSec: 0.35, pitchJitter: 0.05 },
  sfx_trooper_shoot: { file: 'audio/sfx_trooper_shoot.mp3', bus: 'sfx', gain: 0.62, refDist: 14, maxDist: 85, minIntervalSec: 0.08, pitchJitter: 0.07 },
  sfx_spider_skitter_loop: { file: 'audio/sfx_spider_skitter_loop.mp3', bus: 'sfx', gain: 0.34, loop: true, refDist: 6, maxDist: 28 },
  sfx_spider_lunge: { file: 'audio/sfx_spider_lunge.mp3', bus: 'sfx', gain: 0.62, refDist: 10, maxDist: 45, minIntervalSec: 0.15, pitchJitter: 0.08 },
  sfx_siege_walker_shoot: { file: 'audio/sfx_siege_walker_shoot.mp3', bus: 'sfx', gain: 0.76, refDist: 20, maxDist: 120, minIntervalSec: 0.12, pitchJitter: 0.06 },
  sfx_apex_mech_shoot: { file: 'audio/sfx_apex_mech_shoot.mp3', bus: 'sfx', gain: 0.84, refDist: 26, maxDist: 155, minIntervalSec: 0.14, pitchJitter: 0.05 },
  sfx_mech_footstep: { file: 'audio/sfx_mech_footstep.mp3', bus: 'sfx', gain: 0.52, refDist: 10, maxDist: 52, minIntervalSec: 0.22, pitchJitter: 0.07 },
  sfx_enemy_hit: { file: 'audio/sfx_enemy_hit.mp3', bus: 'sfx', gain: 0.54, refDist: 12, maxDist: 60, minIntervalSec: 0.06, pitchJitter: 0.09 },
  sfx_enemy_death: { file: 'audio/sfx_enemy_death.mp3', bus: 'sfx', gain: 0.76, refDist: 18, maxDist: 95, minIntervalSec: 0.1, pitchJitter: 0.06 },
  sfx_unit_select_order: { file: 'audio/sfx_unit_select_order.mp3', bus: 'ui', gain: 0.66, minIntervalSec: 0.12, pitchJitter: 0.03 },

  // 4. Factory Machines, Logistics, Power Grid & Combat Salvage
  sfx_machine_miner_loop: { file: 'audio/sfx_machine_miner_loop.mp3', bus: 'machines', gain: 0.42, loop: true, refDist: 8, maxDist: 38 },
  sfx_machine_pump_loop: { file: 'audio/sfx_machine_pump_loop.mp3', bus: 'machines', gain: 0.38, loop: true, refDist: 8, maxDist: 36 },
  sfx_machine_smelter_loop: { file: 'audio/sfx_machine_smelter_loop.mp3', bus: 'machines', gain: 0.38, loop: true, refDist: 7, maxDist: 34 },
  sfx_machine_fabricator_loop: { file: 'audio/sfx_machine_fabricator_loop.mp3', bus: 'machines', gain: 0.34, loop: true, refDist: 7, maxDist: 32 },
  sfx_machine_refinery_loop: { file: 'audio/sfx_machine_refinery_loop.mp3', bus: 'machines', gain: 0.4, loop: true, refDist: 9, maxDist: 42 },
  sfx_machine_quantum_loop: { file: 'audio/sfx_machine_quantum_loop.mp3', bus: 'machines', gain: 0.46, loop: true, refDist: 12, maxDist: 58 },
  sfx_conveyor_loop: { file: 'audio/sfx_conveyor_loop.mp3', bus: 'machines', gain: 0.22, loop: true, refDist: 4, maxDist: 18 },
  sfx_power_gen_loop: { file: 'audio/sfx_power_gen_loop.mp3', bus: 'machines', gain: 0.4, loop: true, refDist: 8, maxDist: 38 },
  sfx_fission_reactor_loop: { file: 'audio/sfx_fission_reactor_loop.mp3', bus: 'machines', gain: 0.48, loop: true, refDist: 12, maxDist: 62 },
  sfx_power_connect: { file: 'audio/sfx_power_connect.mp3', bus: 'sfx', gain: 0.62, minIntervalSec: 0.08, pitchJitter: 0.05 },
  sfx_power_overload: { file: 'audio/sfx_power_overload.mp3', bus: 'sfx', gain: 0.78, minIntervalSec: 2.5 },
  sfx_building_destroyed: { file: 'audio/sfx_building_destroyed.mp3', bus: 'sfx', gain: 0.86, refDist: 26, maxDist: 180, minIntervalSec: 0.14, pitchJitter: 0.06 },
  sfx_salvage_pickup: { file: 'audio/sfx_salvage_pickup.mp3', bus: 'sfx', gain: 0.74, minIntervalSec: 0.15 },

  // 5. Architecture, Orbital DCON Rocket, Tactical Map & UI
  sfx_blast_door_open: { file: 'audio/sfx_blast_door_open.mp3', bus: 'sfx', gain: 0.72, refDist: 10, maxDist: 44, minIntervalSec: 0.2 },
  sfx_blast_door_close: { file: 'audio/sfx_blast_door_close.mp3', bus: 'sfx', gain: 0.72, refDist: 10, maxDist: 44, minIntervalSec: 0.2 },
  sfx_rocket_launch: { file: 'audio/sfx_rocket_launch.mp3', bus: 'sfx', gain: 0.94, refDist: 55, maxDist: 420, minIntervalSec: 2.0 },
  sfx_rocket_land: { file: 'audio/sfx_rocket_land.mp3', bus: 'sfx', gain: 0.9, refDist: 50, maxDist: 380, minIntervalSec: 2.0 },
  sfx_hand_craft: { file: 'audio/sfx_hand_craft.mp3', bus: 'ui', gain: 0.56, minIntervalSec: 0.1, pitchJitter: 0.05 },
  sfx_ui_click: { file: 'audio/sfx_ui_click.mp3', bus: 'ui', gain: 0.44, minIntervalSec: 0.04, pitchJitter: 0.03 },
  sfx_map_waypoint: { file: 'audio/sfx_map_waypoint.mp3', bus: 'ui', gain: 0.62, minIntervalSec: 0.1 },
  sfx_raid_warning: { file: 'audio/sfx_raid_warning.mp3', bus: 'ui', gain: 0.78, minIntervalSec: 6.0 },
  sfx_milestone_unlock: { file: 'audio/sfx_milestone_unlock.mp3', bus: 'ui', gain: 0.8, minIntervalSec: 1.0 },
  sfx_war_victory: { file: 'audio/sfx_war_victory.mp3', bus: 'ui', gain: 0.88, minIntervalSec: 3.0 },
  sfx_save_confirm: { file: 'audio/sfx_save_confirm.mp3', bus: 'ui', gain: 0.58, minIntervalSec: 0.35 },

  // 6. Environmental Hazards & World Ambience
  sfx_geiger_loop: { file: 'audio/sfx_geiger_loop.mp3', bus: 'ambience', gain: 0.58, loop: true },
  sfx_toxic_gas_loop: { file: 'audio/sfx_toxic_gas_loop.mp3', bus: 'ambience', gain: 0.52, loop: true, refDist: 8, maxDist: 32 },
  sfx_oil_geyser_loop: { file: 'audio/sfx_oil_geyser_loop.mp3', bus: 'ambience', gain: 0.38, loop: true, refDist: 6, maxDist: 28 },
  sfx_waterfall_loop: { file: 'audio/sfx_waterfall_loop.mp3', bus: 'ambience', gain: 0.56, loop: true, refDist: 16, maxDist: 75 },
  sfx_ambient_wind_loop: { file: 'audio/sfx_ambient_wind_loop.mp3', bus: 'ambience', gain: 0.24, loop: true },

  // 7. Automated Base Defense, Artillery, Shield Generator & Strategic Warfare
  sfx_turret_kinetic_fire: { file: 'audio/sfx_turret_kinetic_fire.mp3', bus: 'sfx', gain: 0.64, refDist: 16, maxDist: 110, minIntervalSec: 0.065, pitchJitter: 0.07 },
  sfx_turret_rail_fire: { file: 'audio/sfx_turret_rail_fire.mp3', bus: 'sfx', gain: 0.78, refDist: 22, maxDist: 155, minIntervalSec: 0.1, pitchJitter: 0.05 },
  sfx_turret_slew: { file: 'audio/sfx_turret_slew.mp3', bus: 'machines', gain: 0.42, refDist: 10, maxDist: 45, minIntervalSec: 0.45, pitchJitter: 0.06 },
  sfx_ciws_fire_loop: { file: 'audio/sfx_ciws_fire_loop.mp3', bus: 'sfx', gain: 0.72, loop: true, refDist: 20, maxDist: 145 },
  sfx_ciws_intercept: { file: 'audio/sfx_ciws_intercept.mp3', bus: 'sfx', gain: 0.74, refDist: 36, maxDist: 240, minIntervalSec: 0.14, pitchJitter: 0.08 },
  sfx_radar_loop: { file: 'audio/sfx_radar_loop.mp3', bus: 'machines', gain: 0.36, loop: true, refDist: 10, maxDist: 48 },
  sfx_unit_fab_weld_loop: { file: 'audio/sfx_unit_fab_weld_loop.mp3', bus: 'machines', gain: 0.44, loop: true, refDist: 9, maxDist: 44 },
  sfx_unit_fab_deploy: { file: 'audio/sfx_unit_fab_deploy.mp3', bus: 'sfx', gain: 0.74, refDist: 16, maxDist: 80, minIntervalSec: 0.25 },
  sfx_artillery_fire: { file: 'audio/sfx_artillery_fire.mp3', bus: 'sfx', gain: 0.92, refDist: 40, maxDist: 320, minIntervalSec: 0.18, pitchJitter: 0.05 },
  sfx_artillery_whistle: { file: 'audio/sfx_artillery_whistle.mp3', bus: 'sfx', gain: 0.68, refDist: 28, maxDist: 145, minIntervalSec: 0.45, pitchJitter: 0.06 },
  sfx_artillery_impact: { file: 'audio/sfx_artillery_impact.mp3', bus: 'sfx', gain: 0.92, refDist: 38, maxDist: 320, minIntervalSec: 0.12, pitchJitter: 0.06 },
  sfx_shield_hum_loop: { file: 'audio/sfx_shield_hum_loop.mp3', bus: 'machines', gain: 0.44, loop: true, refDist: 18, maxDist: 95 },
  sfx_shield_power_up: { file: 'audio/sfx_shield_power_up.mp3', bus: 'sfx', gain: 0.78, refDist: 24, maxDist: 150, minIntervalSec: 0.4 },
  sfx_shield_collapse: { file: 'audio/sfx_shield_collapse.mp3', bus: 'sfx', gain: 0.84, refDist: 30, maxDist: 190, minIntervalSec: 0.4 },
  sfx_shield_impact: { file: 'audio/sfx_shield_impact.mp3', bus: 'sfx', gain: 0.76, refDist: 24, maxDist: 160, minIntervalSec: 0.09, pitchJitter: 0.08 },
  sfx_silo_hatch_open: { file: 'audio/sfx_silo_hatch_open.mp3', bus: 'sfx', gain: 0.82, refDist: 24, maxDist: 160, minIntervalSec: 0.8 },
  sfx_icbm_launch: { file: 'audio/sfx_icbm_launch.mp3', bus: 'sfx', gain: 0.96, refDist: 55, maxDist: 450, minIntervalSec: 0.8 },
  sfx_icbm_flight_loop: { file: 'audio/sfx_icbm_flight_loop.mp3', bus: 'sfx', gain: 0.66, loop: true, refDist: 40, maxDist: 280 },
  sfx_icbm_impact_he: { file: 'audio/sfx_icbm_impact_he.mp3', bus: 'sfx', gain: 0.96, refDist: 65, maxDist: 550, minIntervalSec: 0.25 },
  sfx_icbm_impact_emp: { file: 'audio/sfx_icbm_impact_emp.mp3', bus: 'sfx', gain: 0.96, refDist: 70, maxDist: 550, minIntervalSec: 0.25 },
  sfx_icbm_impact_fission: { file: 'audio/sfx_icbm_impact_fission.mp3', bus: 'sfx', gain: 1.0, refDist: 95, maxDist: 750, minIntervalSec: 0.25 },
  sfx_uesc_core_loop: { file: 'audio/sfx_uesc_core_loop.mp3', bus: 'machines', gain: 0.5, loop: true, refDist: 18, maxDist: 95 },

  // 8. Crimson Fungal Ravine Xenofauna (BIO-14A/B Crimson Tick Brood Nest & Spore-Tick)
  sfx_tick_nest_alert: { file: 'audio/sfx_tick_nest_alert.mp3', bus: 'sfx', gain: 0.8, refDist: 14, maxDist: 58, minIntervalSec: 0.35, pitchJitter: 0.05, fadeInSec: 0.04, fadeOutSec: 0.16 },
  sfx_tick_sac_pop: { file: 'audio/sfx_tick_sac_pop.mp3', bus: 'sfx', gain: 0.88, refDist: 14, maxDist: 62, minIntervalSec: 0.14, pitchJitter: 0.07, fadeInSec: 0.025, fadeOutSec: 0.12 },
  sfx_spore_tick_shriek: { file: 'audio/sfx_spore_tick_shriek.mp3', bus: 'sfx', gain: 0.74, refDist: 11, maxDist: 52, minIntervalSec: 0.25, pitchJitter: 0.08, fadeInSec: 0.035, fadeOutSec: 0.18 },
  sfx_spore_tick_explode: { file: 'audio/sfx_spore_tick_explode.mp3', bus: 'sfx', gain: 0.95, refDist: 20, maxDist: 115, minIntervalSec: 0.08, pitchJitter: 0.06, fadeInSec: 0.02, fadeOutSec: 0.14 },
  sfx_tick_nest_destroy: { file: 'audio/sfx_tick_nest_destroy.mp3', bus: 'sfx', gain: 0.92, refDist: 18, maxDist: 90, minIntervalSec: 0.15, pitchJitter: 0.05, fadeInSec: 0.035, fadeOutSec: 0.22 },
} as const satisfies Record<string, SfxEntry>;

export type SfxId = keyof typeof SFX_MANIFEST;

const CORE_PRELOAD_IDS: readonly SfxId[] = [
  'sfx_chisel_mine_rock',
  'sfx_chisel_chop_wood',
  'sfx_baton_swing',
  'sfx_spike_fire',
  'sfx_pulse_fire',
  'sfx_patch_heal',
  'sfx_cluster_explosion',
  'sfx_telemetry_scan',
  'sfx_build_place',
  'sfx_build_snap',
  'sfx_build_dismantle',
  'sfx_footstep_dirt',
  'sfx_footstep_metal',
  'sfx_player_jump',
  'sfx_player_land',
  'sfx_player_hurt',
  'sfx_enemy_alert_combat',
  'sfx_trooper_shoot',
  'sfx_enemy_hit',
  'sfx_enemy_death',
  'sfx_hand_craft',
  'sfx_ui_click',
  'sfx_turret_kinetic_fire',
  'sfx_turret_rail_fire',
  'sfx_artillery_fire',
  'sfx_artillery_impact',
  'sfx_shield_impact',
  'sfx_icbm_launch',
  'sfx_building_destroyed',
  'sfx_ambient_wind_loop',
  'sfx_tick_nest_alert',
  'sfx_tick_sac_pop',
  'sfx_spore_tick_shriek',
  'sfx_spore_tick_explode',
  'sfx_tick_nest_destroy',
];

const AUDIO_STORAGE_KEY = 'forgegrid_audio_settings_v1';
const MAX_ACTIVE_VOICES = 38;

const DEFAULT_SETTINGS: AudioSettings = {
  muted: false,
  master: 0.78,
  sfx: 0.85,
  machines: 0.55,
  ambience: 0.5,
  ui: 0.7,
};

interface ManagedLoop {
  id: SfxId;
  spatial: boolean;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode;
  panner: PannerNode | null;
  targetGain: number;
  targetRate: number;
  x: number;
  y: number;
  z: number;
  started: boolean;
}

export interface PlayerMovementAudioState {
  x: number;
  y: number;
  z: number;
  onGround: boolean;
  velocityY: number;
  moveSpeed: number;
  climbingLadder: boolean;
  ridingZipline: boolean;
  ziplineSpeed: number;
  jetpackThrusting: boolean;
  striderBoostFired?: boolean;
  radiationIntensity: number; // 0..1
  inWater?: boolean;
  isSwimming?: boolean;
  isUnderwater?: boolean;
  waterDepth?: number;
  waterSplashImpulse?: number;
}

/** Precomputed world waterfall coordinates for 3D ambient waterfall audio. */
const ALL_WATERFALL_SITES: ReadonlyArray<{ x: number; y: number; z: number }> = [
  ...CLIFF_WATERFALLS.map((w) => ({ x: w.x, y: (w.topY + w.bottomY) * 0.5, z: w.z })),
  ...LAKE_FOREST_WATERFALLS.map((w) => ({ x: w.x, y: (w.topY + w.bottomY) * 0.5, z: w.z })),
  { x: COAST_WATERFALL_ARCH.x, y: 18, z: COAST_WATERFALL_ARCH.z },
];

/**
 * Web Audio + 3D Spatial Audio Engine for ForgeGrid (Project Tau Ceti).
 * Handles browser autoplay unlock, dynamic master compression, 4 persistent volume buses,
 * 3D HRTF/equalpower spatial one-shots, smooth fade-in/out spatial loops, and deterministic
 * WorldState diffing so simulation code remains 100% headless.
 */
export class ForgeGridAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private underwaterFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private swimStrokeDist = 0;
  private lastSplashTime = -10;
  private busGains: Record<AudioBus, GainNode | null> = {
    sfx: null,
    machines: null,
    ambience: null,
    ui: null,
  };

  private buffers = new Map<SfxId, AudioBuffer>();
  private loading = new Map<SfxId, Promise<AudioBuffer | null>>();
  private lastPlayedAt = new Map<SfxId, number>();
  private loops = new Map<string, ManagedLoop>();
  private activeVoices = 0;
  private unlocked = false;
  private settings: AudioSettings;
  private listeners: Array<(s: AudioSettings) => void> = [];

  // Reusable scratch vectors for zero-GC listener orientation sync
  private readonly camForward = new THREE.Vector3();
  private readonly camUp = new THREE.Vector3();

  // Player movement step tracking
  private footstepDist = 0;
  private ladderDist = 0;
  private prevOnGround = true;
  private prevVelY = 0;
  private prevJetpackThrusting = false;
  private prevPlayerX = 0;
  private prevPlayerY = 0;
  private prevPlayerZ = 0;
  private movementInitialized = false;

  // WorldState diff tracking
  private worldInitialized = false;
  private loopScanTimer = 0;
  private prevPlayerHp = 100;
  private prevGridOverloaded = false;
  private prevOrbitalPhase = 'docked';
  private prevMilestoneSig = '';
  private prevUescCoreAlive = true;
  private lastRaidWarningAt = -99;

  private trackedUnits = new Map<
    string,
    {
      kind: EnemyKind;
      team: TeamId;
      x: number;
      y: number;
      z: number;
      hp: number;
      shieldHp: number;
      alertState: EnemyAlertState;
      lastShotTick: number;
      lastAttackAnim: number;
      stepDist: number;
    }
  >();

  private trackedBuildings = new Map<
    string,
    {
      type: BuildingEntity['type'];
      team: TeamId;
      cx: number;
      cy: number;
      cz: number;
      hp: number;
      lastShotTick: number;
      lastTurretYaw: number;
      unitsDeployed: number;
      shieldActive: boolean;
      shieldRadiusM: number;
      shieldLastHitTick: number;
    }
  >();

  private trackedArtilleryShells = new Map<
    string,
    {
      x: number;
      y: number;
      z: number;
      targetX: number;
      targetY: number;
      targetZ: number;
      whistled: boolean;
      elapsedSec: number;
      flightDurationSec: number;
    }
  >();

  private trackedMissiles = new Map<
    string,
    {
      teamId: TeamId;
      warheadType: MissileWarheadType;
      x: number;
      y: number;
      z: number;
      startX: number;
      startY: number;
      startZ: number;
      targetX: number;
      targetY: number;
      targetZ: number;
      hatchPlayed: boolean;
      launchPlayed: boolean;
      interceptHp: number;
    }
  >();

  private trackedSalvageIds = new Set<string>();
  private trackedExplosionIds = new Set<string>();

  constructor() {
    this.settings = this.loadSettings();
    this.attachAutoUnlockHandlers();
  }

  private loadSettings(): AudioSettings {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioSettings>;
        return {
          muted: Boolean(parsed.muted),
          master: typeof parsed.master === 'number' ? THREE.MathUtils.clamp(parsed.master, 0, 1) : DEFAULT_SETTINGS.master,
          sfx: typeof parsed.sfx === 'number' ? THREE.MathUtils.clamp(parsed.sfx, 0, 1) : DEFAULT_SETTINGS.sfx,
          machines: typeof parsed.machines === 'number' ? THREE.MathUtils.clamp(parsed.machines, 0, 1) : DEFAULT_SETTINGS.machines,
          ambience: typeof parsed.ambience === 'number' ? THREE.MathUtils.clamp(parsed.ambience, 0, 1) : DEFAULT_SETTINGS.ambience,
          ui: typeof parsed.ui === 'number' ? THREE.MathUtils.clamp(parsed.ui, 0, 1) : DEFAULT_SETTINGS.ui,
        };
      }
    } catch {
      // Ignore storage failures in private browsing
    }
    return { ...DEFAULT_SETTINGS };
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage failures
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public onSettingsChange(cb: (s: AudioSettings) => void): () => void {
    this.listeners.push(cb);
    return () => {
      const idx = this.listeners.indexOf(cb);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  private emitSettings(): void {
    const snap = this.getSettings();
    for (const cb of this.listeners) cb(snap);
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.applyBusGains();
    this.saveSettings();
    this.emitSettings();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.settings.muted);
    return this.settings.muted;
  }

  public setMasterVolume(v: number): void {
    this.settings.master = THREE.MathUtils.clamp(v, 0, 1);
    if (this.settings.master > 0 && this.settings.muted) {
      this.settings.muted = false;
    }
    this.applyBusGains();
    this.saveSettings();
    this.emitSettings();
  }

  public setBusVolume(bus: AudioBus, v: number): void {
    this.settings[bus] = THREE.MathUtils.clamp(v, 0, 1);
    this.applyBusGains();
    this.saveSettings();
    this.emitSettings();
  }

  private attachAutoUnlockHandlers(): void {
    const unlock = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  /** Lazily initializes and resumes the Web AudioContext on the first user gesture. */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.16;

        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        // Smooth low-pass filter for world buses when player dives underwater (UI remains crisp!)
        this.underwaterFilter = this.ctx.createBiquadFilter();
        this.underwaterFilter.type = 'lowpass';
        this.underwaterFilter.frequency.value = 20000;
        this.underwaterFilter.Q.value = 0.85;
        this.underwaterFilter.connect(this.masterGain);

        for (const bus of ['sfx', 'machines', 'ambience', 'ui'] as const) {
          const g = this.ctx.createGain();
          g.connect(bus === 'ui' ? this.masterGain : this.underwaterFilter);
          this.busGains[bus] = g;
        }

        // Reusable 1s white-noise buffer for procedural water splashes & swim strokes
        const sampleRate = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sampleRate, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
        this.applyBusGains();
      } catch {
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      this.unlocked = true;
      // Kick off non-blocking background preload of high-frequency core clips
      for (const id of CORE_PRELOAD_IDS) {
        void this.loadBuffer(id);
      }
    }
  }

  private applyBusGains(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterVal = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.025);
    for (const bus of ['sfx', 'machines', 'ambience', 'ui'] as const) {
      const node = this.busGains[bus];
      if (node) {
        node.gain.setTargetAtTime(this.settings[bus], now, 0.025);
      }
    }
  }

  private loadBuffer(id: SfxId): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(id);
    if (existing) return Promise.resolve(existing);
    const inFlight = this.loading.get(id);
    if (inFlight) return inFlight;
    if (!this.ctx) return Promise.resolve(null);

    const entry = SFX_MANIFEST[id];
    const url = `${import.meta.env.BASE_URL}${entry.file}`;
    const p = fetch(url)
      .then((r) => {
        if (!r.ok) return null;
        return r.arrayBuffer();
      })
      .then((buf) => {
        if (!buf || !this.ctx) return null;
        return this.ctx.decodeAudioData(buf);
      })
      .then((decoded) => {
        if (decoded) {
          this.buffers.set(id, decoded);
        }
        this.loading.delete(id);
        return decoded;
      })
      .catch(() => {
        this.loading.delete(id);
        return null;
      });
    this.loading.set(id, p);
    return p;
  }

  /** Syncs Web Audio 3D listener position & facing vectors to Three.js camera every frame. */
  public updateListener(camera: THREE.Camera): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;
    const pos = camera.position;
    camera.getWorldDirection(this.camForward);
    this.camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    const now = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(pos.x, now, 0.015);
      listener.positionY.setTargetAtTime(pos.y, now, 0.015);
      listener.positionZ.setTargetAtTime(pos.z, now, 0.015);
      listener.forwardX.setTargetAtTime(this.camForward.x, now, 0.015);
      listener.forwardY.setTargetAtTime(this.camForward.y, now, 0.015);
      listener.forwardZ.setTargetAtTime(this.camForward.z, now, 0.015);
      listener.upX.setTargetAtTime(this.camUp.x, now, 0.015);
      listener.upY.setTargetAtTime(this.camUp.y, now, 0.015);
      listener.upZ.setTargetAtTime(this.camUp.z, now, 0.015);
    } else if (listener.setPosition) {
      listener.setPosition(pos.x, pos.y, pos.z);
      listener.setOrientation(
        this.camForward.x,
        this.camForward.y,
        this.camForward.z,
        this.camUp.x,
        this.camUp.y,
        this.camUp.z
      );
    }
  }

  /** Synthesizes a crisp, organic filtered-noise water splash / wading slosh / swim stroke. */
  public playWaterSplash(intensity = 0.6, heavy = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.busGains.sfx || this.settings.muted) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastSplashTime < (heavy ? 0.12 : 0.22)) return;
    this.lastSplashTime = now;

    const clamped = THREE.MathUtils.clamp(intensity, 0.15, 1.0);
    const dur = heavy ? 0.42 + clamped * 0.28 : 0.24 + clamped * 0.16;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = (heavy ? 0.72 : 0.96) + (Math.random() - 0.5) * 0.22;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 680 + clamped * 620 : 1150 + clamped * 550, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 240 : 420, now + dur);
    bp.Q.value = heavy ? 0.9 : 1.5;

    const gain = this.ctx.createGain();
    const peak = (heavy ? 0.34 : 0.18) * clamped;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + (heavy ? 0.02 : 0.035));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.busGains.sfx);
    src.start(now, Math.random() * 0.3, dur + 0.04);
  }

  /** Plays a crisp 2D non-spatialized sound (FPS weapons, footsteps, build gun, UI, global alerts). */
  public play(
    id: SfxId,
    opts?: {
      volume?: number;
      rate?: number;
      ignoreCooldown?: boolean;
      durationSec?: number;
      fadeInSec?: number;
      fadeOutSec?: number;
    }
  ): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;

    const entry: SfxEntry = SFX_MANIFEST[id];
    const now = this.ctx.currentTime;
    const minInt = opts?.ignoreCooldown ? 0 : (entry.minIntervalSec ?? 0);
    if (minInt > 0) {
      const prev = this.lastPlayedAt.get(id) ?? -999;
      if (now - prev < minInt) return;
    }
    this.lastPlayedAt.set(id, now);

    const buf = this.buffers.get(id);
    if (!buf) {
      void this.loadBuffer(id).then((loaded) => {
        if (loaded) this.spawnBufferVoice(id, loaded, null, opts);
      });
      return;
    }
    this.spawnBufferVoice(id, buf, null, opts);
  }

  /** Plays a 3D spatialized sound at world coordinates `(x, y, z)` with distance culling & inverse falloff. */
  public play3D(
    id: SfxId,
    x: number,
    y: number,
    z: number,
    opts?: {
      volume?: number;
      rate?: number;
      refDist?: number;
      maxDist?: number;
      ignoreCooldown?: boolean;
      durationSec?: number;
      fadeInSec?: number;
      fadeOutSec?: number;
    }
  ): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;

    const entry: SfxEntry = SFX_MANIFEST[id];
    const maxDist = opts?.maxDist ?? entry.maxDist ?? 75;
    const dx = x - this.prevPlayerX;
    const dy = y - this.prevPlayerY;
    const dz = z - this.prevPlayerZ;
    if (dx * dx + dy * dy + dz * dz > maxDist * maxDist) return;

    const now = this.ctx.currentTime;
    const minInt = opts?.ignoreCooldown ? 0 : (entry.minIntervalSec ?? 0);
    if (minInt > 0) {
      const prev = this.lastPlayedAt.get(id) ?? -999;
      if (now - prev < minInt) return;
    }
    this.lastPlayedAt.set(id, now);

    const pos = { x, y, z, refDist: opts?.refDist ?? entry.refDist ?? 12, maxDist };
    const buf = this.buffers.get(id);
    if (!buf) {
      void this.loadBuffer(id).then((loaded) => {
        if (loaded) this.spawnBufferVoice(id, loaded, pos, opts);
      });
      return;
    }
    this.spawnBufferVoice(id, buf, pos, opts);
  }

  private spawnBufferVoice(
    id: SfxId,
    buffer: AudioBuffer,
    spatial: { x: number; y: number; z: number; refDist: number; maxDist: number } | null,
    opts?: {
      volume?: number;
      rate?: number;
      durationSec?: number;
      fadeInSec?: number;
      fadeOutSec?: number;
    }
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const entry: SfxEntry = SFX_MANIFEST[id];
    const busNode = this.busGains[entry.bus];
    if (!busNode) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const jitter = entry.pitchJitter ?? 0;
    const baseRate = opts?.rate ?? 1.0;
    const randFactor = jitter > 0 ? 1 + (Math.random() * 2 - 1) * jitter : 1;
    src.playbackRate.value = Math.max(0.45, Math.min(2.2, baseRate * randFactor));

    const gain = this.ctx.createGain();
    const targetGain = Math.max(0.0001, entry.gain * (opts?.volume ?? 1.0));
    const now = this.ctx.currentTime;
    const naturalDur = buffer.duration / src.playbackRate.value;
    const playDur =
      opts?.durationSec && opts.durationSec > 0.04 ? Math.min(naturalDur, opts.durationSec) : naturalDur;
    const fadeIn = Math.max(0, opts?.fadeInSec ?? entry.fadeInSec ?? 0);
    const fadeOut = Math.max(0, opts?.fadeOutSec ?? entry.fadeOutSec ?? 0);

    if (fadeIn > 0.001) {
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(targetGain, now + Math.min(fadeIn, playDur * 0.45));
    } else {
      gain.gain.setValueAtTime(targetGain, now);
    }
    if (fadeOut > 0.001 && playDur > 0.05) {
      const fadeStart = now + Math.max(fadeIn, playDur - Math.min(fadeOut, playDur * 0.45));
      gain.gain.setValueAtTime(targetGain, fadeStart);
      gain.gain.linearRampToValueAtTime(0.0001, now + playDur);
    }

    if (spatial) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = spatial.refDist;
      panner.maxDistance = spatial.maxDist;
      panner.rolloffFactor = 1.15;
      panner.positionX.value = spatial.x;
      panner.positionY.value = spatial.y;
      panner.positionZ.value = spatial.z;
      src.connect(gain);
      gain.connect(panner);
      panner.connect(busNode);
    } else {
      src.connect(gain);
      gain.connect(busNode);
    }

    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      gain.disconnect();
    };
    src.start(now);
    if (opts?.durationSec && opts.durationSec < naturalDur) {
      src.stop(now + playDur + 0.015);
    }
  }

  /** Smoothly drives a persistent named loop (2D or 3D spatialized) with click-free gain & pitch ramps. */
  private setLoopState(
    key: string,
    id: SfxId,
    active: boolean,
    volumeScale: number,
    rate = 1.0,
    pos?: { x: number; y: number; z: number }
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const entry: SfxEntry = SFX_MANIFEST[id];
    const targetGain = active && !this.settings.muted ? entry.gain * Math.max(0, volumeScale) : 0;

    let loop = this.loops.get(key);
    if (!loop) {
      if (targetGain <= 0.001) return; // Don't allocate loop nodes until actually needed
      const busNode = this.busGains[entry.bus];
      if (!busNode) return;
      const gainNode = this.ctx.createGain();
      gainNode.gain.value = 0;

      let panner: PannerNode | null = null;
      if (pos) {
        panner = this.ctx.createPanner();
        panner.panningModel = 'equalpower';
        panner.distanceModel = 'inverse';
        panner.refDistance = entry.refDist ?? 10;
        panner.maxDistance = entry.maxDist ?? 48;
        panner.rolloffFactor = 1.25;
        panner.positionX.value = pos.x;
        panner.positionY.value = pos.y;
        panner.positionZ.value = pos.z;
        gainNode.connect(panner);
        panner.connect(busNode);
      } else {
        gainNode.connect(busNode);
      }

      loop = {
        id,
        spatial: Boolean(pos),
        source: null,
        gainNode,
        panner,
        targetGain,
        targetRate: rate,
        x: pos?.x ?? 0,
        y: pos?.y ?? 0,
        z: pos?.z ?? 0,
        started: false,
      };
      this.loops.set(key, loop);
      void this.ensureLoopSource(loop);
    }

    loop.targetGain = targetGain;
    loop.targetRate = Math.max(0.5, Math.min(2.0, rate));
    const now = this.ctx.currentTime;
    loop.gainNode.gain.setTargetAtTime(loop.targetGain, now, active ? 0.12 : 0.16);

    if (loop.source) {
      loop.source.playbackRate.setTargetAtTime(loop.targetRate, now, 0.1);
    } else if (targetGain > 0.002 && !loop.started) {
      void this.ensureLoopSource(loop);
    }

    if (pos && loop.panner) {
      loop.x = pos.x;
      loop.y = pos.y;
      loop.z = pos.z;
      loop.panner.positionX.setTargetAtTime(pos.x, now, 0.08);
      loop.panner.positionY.setTargetAtTime(pos.y, now, 0.08);
      loop.panner.positionZ.setTargetAtTime(pos.z, now, 0.08);
    }
  }

  private async ensureLoopSource(loop: ManagedLoop): Promise<void> {
    if (loop.started) return;
    loop.started = true;
    const buf = await this.loadBuffer(loop.id);
    if (!buf || !this.ctx || this.ctx.state !== 'running') {
      loop.started = false;
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // Start at random phase offset so identical nearby loops never phase-align
    const offset = Math.random() * Math.max(0.1, buf.duration - 0.1);
    src.playbackRate.value = loop.targetRate;
    src.connect(loop.gainNode);
    src.start(0, offset);
    loop.source = src;
  }

  /** Resets diff-tracking state cleanly when loading a Save State or starting a fresh run. */
  public resetWorldTracking(): void {
    this.worldInitialized = false;
    this.movementInitialized = false;
    this.trackedUnits.clear();
    this.trackedBuildings.clear();
    this.trackedArtilleryShells.clear();
    this.trackedMissiles.clear();
    this.trackedSalvageIds.clear();
    this.trackedExplosionIds.clear();
    this.lastRaidWarningAt = -99;

    // Fade all active world loops gently to 0
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const loop of this.loops.values()) {
        loop.targetGain = 0;
        loop.gainNode.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  /**
   * Synchronizes all player movement audio (footsteps on dirt vs metal, jump, landing thud,
   * ladder rungs, jetpack burst/loop, zipline ride loop) and all 3D spatial world audio
   * (factory machines, conveyors, War Effort defenses, SG-01 shield, HT-155 artillery,
   * CIWS-01 rotary streams, subterranean MS-01 silo & ICBMs, combat units, hazards, and ambience).
   */
  public syncWorldAudio(
    state: WorldState,
    localPlayerId: string,
    move: PlayerMovementAudioState,
    dt: number
  ): void {
    const px = move.x;
    const py = move.y;
    const pz = move.z;

    // 1. Player Movement & Suit Audio
    if (!this.movementInitialized) {
      this.prevPlayerX = px;
      this.prevPlayerY = py;
      this.prevPlayerZ = pz;
      this.prevOnGround = move.onGround;
      this.prevVelY = move.velocityY;
      this.prevJetpackThrusting = move.jetpackThrusting;
      this.movementInitialized = true;
    } else {
      const horizStep = Math.hypot(px - this.prevPlayerX, pz - this.prevPlayerZ);
      const vertStep = Math.abs(py - this.prevPlayerY);

      // Underwater low-pass muffling filter on world buses
      if (this.ctx && this.underwaterFilter) {
        const targetCutoff = move.isUnderwater ? 520 : 20000;
        this.underwaterFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, move.isUnderwater ? 0.06 : 0.08);
      }

      // Splashdown / leap-out burst audio
      if (move.waterSplashImpulse && move.waterSplashImpulse > 0.08) {
        this.playWaterSplash(move.waterSplashImpulse, true);
      }

      // Jump detection (with punchy boosted-jump audio layer when Kinetic Striders fire!)
      if (move.striderBoostFired) {
        this.play('sfx_player_jump', { volume: 1.15, rate: 0.84, ignoreCooldown: true });
        this.play('sfx_jetpack_burst', { volume: 0.55, rate: 1.38, ignoreCooldown: true });
      } else if (
        this.prevOnGround &&
        !move.onGround &&
        move.velocityY > 3.2 &&
        !move.climbingLadder &&
        !move.ridingZipline &&
        !move.isSwimming
      ) {
        this.play('sfx_player_jump');
      }
      // Landing thud scaled by impact speed (softened to a splash if landing into water)
      if (!this.prevOnGround && move.onGround && !move.climbingLadder && !move.ridingZipline && this.prevVelY < -3.8) {
        if (move.inWater) {
          this.playWaterSplash(THREE.MathUtils.clamp(-this.prevVelY / 12, 0.35, 1.0), true);
        } else {
          const impactScale = THREE.MathUtils.clamp((-this.prevVelY - 3.0) / 14.0, 0.38, 1.15);
          this.play('sfx_player_land', { volume: impactScale });
        }
        this.footstepDist = 0;
      }

      // Footsteps on terrain / factory metal decks OR wet wading splashes in shallow water
      if (move.onGround && !move.climbingLadder && !move.ridingZipline && !move.isSwimming && horizStep > 0.002 && horizStep < 2.5) {
        this.footstepDist += horizStep;
        const stepStride = move.moveSpeed > 9.5 ? 4.9 : 3.9;
        if (this.footstepDist >= stepStride) {
          this.footstepDist = 0;
          if (move.inWater) {
            const depthBoost = THREE.MathUtils.clamp(0.28 + (move.waterDepth ?? 0.25) * 0.45, 0.28, 0.72);
            this.playWaterSplash(depthBoost, false);
          } else {
            const feetY = py - 1.65;
            const terrY = getTerrainHeight(px, pz);
            const gx = Math.round(px / 2);
            const gz = Math.round(pz / 2);
            const surf = getFactorySurfaceInfo(state, gx, gz);
            const onMetal = feetY > terrY + 0.35 || surf.topLevel >= 0;
            const sprintBoost = move.moveSpeed > 9.5 ? 1.12 : 0.92;
            this.play(onMetal ? 'sfx_footstep_metal' : 'sfx_footstep_dirt', { volume: sprintBoost });
          }
        }
      }

      // Rhythmic swimming strokes when moving through deep water
      if (move.isSwimming && horizStep > 0.004 && horizStep < 2.5) {
        this.swimStrokeDist += horizStep;
        const strokeStride = move.moveSpeed > 6.8 ? 3.2 : 2.6;
        if (this.swimStrokeDist >= strokeStride) {
          this.swimStrokeDist = 0;
          this.playWaterSplash(move.isUnderwater ? 0.34 : 0.46, false);
        }
      }

      // Industrial ladder rungs (5.0 m/s climb ~3.0 rungs/s)
      if (move.climbingLadder && vertStep > 0.003 && vertStep < 1.5) {
        this.ladderDist += vertStep;
        if (this.ladderDist >= 1.65) {
          this.ladderDist = 0;
          this.play('sfx_ladder_step');
        }
      } else {
        this.ladderDist = 0;
      }

      // Jetpack tap-burst & continuous thruster loop
      if (move.jetpackThrusting && !this.prevJetpackThrusting) {
        this.play('sfx_jetpack_burst');
      }
      this.setLoopState('player_jetpack', 'sfx_jetpack_loop', move.jetpackThrusting, move.jetpackThrusting ? 1.0 : 0);

      // Zipline continuous pulley glide loop (pitch scales with boost speed!)
      const zipRate = move.ridingZipline ? THREE.MathUtils.clamp(0.85 + move.ziplineSpeed / 42, 0.85, 1.45) : 1.0;
      this.setLoopState('player_zipline', 'sfx_zipline_ride_loop', move.ridingZipline, move.ridingZipline ? 1.0 : 0, zipRate);

      this.prevPlayerX = px;
      this.prevPlayerY = py;
      this.prevPlayerZ = pz;
      this.prevOnGround = move.onGround;
      this.prevVelY = move.velocityY;
      this.prevJetpackThrusting = move.jetpackThrusting;
    }

    // 2. WorldState Event Diffing (1-shots)
    const nowSec = this.ctx ? this.ctx.currentTime : performance.now() / 1000;
    const player = state.players[localPlayerId];
    const milestoneSig = `${state.progression.orbitalPhase}|${state.progression.unlockedMilestones.length}|${state.progression.unlockedResearch.length}`;
    const uescCoreAlive = Object.values(state.buildings).some((b) => b.type === 'uesc_command_core');
    const anyOverloaded = Object.values(state.buildings).some((b) => b.powerStatus === 'overloaded');

    if (!this.worldInitialized) {
      // Seed baseline snapshots cleanly on first tick without firing phantom audio
      this.prevPlayerHp = player?.hp ?? 100;
      this.prevGridOverloaded = anyOverloaded;
      this.prevOrbitalPhase = state.progression.orbitalRocket?.phase ?? 'docked';
      this.prevMilestoneSig = milestoneSig;
      this.prevUescCoreAlive = uescCoreAlive;

      for (const e of Object.values(state.enemies)) {
        this.trackedUnits.set(e.id, {
          kind: e.kind,
          team: getUnitTeam(e),
          x: e.x,
          y: e.y,
          z: e.z,
          hp: e.hp,
          shieldHp: e.shieldHp ?? 0,
          alertState: e.alertState,
          lastShotTick: e.lastShotTick ?? -100,
          lastAttackAnim: e.attackAnim ?? 0,
          stepDist: 0,
        });
      }
      for (const [key, b] of Object.entries(state.buildings)) {
        const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        const cy = getTerrainHeight(c.cx, c.cz) + 1.5;
        this.trackedBuildings.set(key, {
          type: b.type,
          team: b.teamId ?? 'player',
          cx: c.cx,
          cy,
          cz: c.cz,
          hp: b.hp ?? getBuildingMaxHp(b.type),
          lastShotTick: b.turretLastShotTick ?? -100,
          lastTurretYaw: b.turretYaw ?? 0,
          unitsDeployed: b.unitsDeployed ?? 0,
          shieldActive: b.type === 'shield_generator' && (b.shieldCurrentRadiusM ?? 0) > 1.0 && (b.shieldHp ?? 0) > 0,
          shieldRadiusM: b.shieldRadiusM ?? 20,
          shieldLastHitTick: b.shieldLastHitTick ?? -100,
        });
      }
      for (const s of state.artilleryShells ?? []) {
        this.trackedArtilleryShells.set(s.id, {
          x: s.x,
          y: s.y,
          z: s.z,
          targetX: s.targetX,
          targetY: s.targetY,
          targetZ: s.targetZ,
          whistled: false,
          elapsedSec: s.elapsedSec,
          flightDurationSec: s.flightDurationSec,
        });
      }
      for (const m of state.strategicMissiles ?? []) {
        const prep = m.launchPrepSec ?? 0;
        this.trackedMissiles.set(m.id, {
          teamId: m.teamId,
          warheadType: m.warheadType,
          x: m.x,
          y: m.y,
          z: m.z,
          startX: m.startX,
          startY: m.startY,
          startZ: m.startZ,
          targetX: m.targetX,
          targetY: m.targetY,
          targetZ: m.targetZ,
          hatchPlayed: m.elapsedSec > 0.6,
          launchPlayed: prep <= 0 || m.elapsedSec > prep * 0.48,
          interceptHp: m.interceptHp,
        });
      }
      for (const cr of state.salvageCrates ?? []) this.trackedSalvageIds.add(cr.id);
      for (const ex of state.explosions ?? []) this.trackedExplosionIds.add(ex.id);
      this.worldInitialized = true;
    } else {
      // 2a. Player HP damage & respawn
      if (player) {
        if (player.hp < this.prevPlayerHp - 0.25) {
          this.play('sfx_player_hurt');
        } else if (this.prevPlayerHp <= 1 && player.hp >= player.maxHp * 0.8) {
          this.play('sfx_player_respawn');
        }
        this.prevPlayerHp = player.hp;
      }

      // 2b. Power Grid Overload trip
      if (anyOverloaded && !this.prevGridOverloaded) {
        this.play('sfx_power_overload');
      }
      this.prevGridOverloaded = anyOverloaded;

      // 2c. Progression Milestones / Techs / Orbital Phase
      if (milestoneSig !== this.prevMilestoneSig) {
        this.prevMilestoneSig = milestoneSig;
        this.play('sfx_milestone_unlock');
      }

      // 2d. Military Victory (HQ-07 UESC Command Core destroyed!)
      if (this.prevUescCoreAlive && !uescCoreAlive) {
        this.prevUescCoreAlive = false;
        this.play('sfx_war_victory');
      } else if (uescCoreAlive) {
        this.prevUescCoreAlive = true;
      }

      // 2e. Colossal 44m DCON-01 Orbital Rocket launch & retro-burn landing
      const curOrbitalPhase = state.progression.orbitalRocket?.phase ?? 'docked';
      if (curOrbitalPhase !== this.prevOrbitalPhase) {
        const uplink = Object.values(state.buildings).find((b) => b.type === 'orbital_uplink');
        if (uplink) {
          const c = getBuildingCenterWorld('orbital_uplink', uplink.gx, uplink.gz, uplink.dir);
          const cy = getTerrainHeight(c.cx, c.cz) + 4;
          if (curOrbitalPhase === 'ignition') {
            this.play3D('sfx_rocket_launch', c.cx, cy, c.cz);
          } else if (curOrbitalPhase === 'descending') {
            this.play3D('sfx_rocket_land', c.cx, cy + 16, c.cz);
          }
        }
        this.prevOrbitalPhase = curOrbitalPhase;
      }

      // 2f. Combat Units (Friendly Robot Army + Hostile UESC)
      const activeUnitIds = new Set<string>();
      for (const e of Object.values(state.enemies)) {
        activeUnitIds.add(e.id);
        const prev = this.trackedUnits.get(e.id);
        const team = getUnitTeam(e);
        if (!prev) {
          this.trackedUnits.set(e.id, {
            kind: e.kind,
            team,
            x: e.x,
            y: e.y,
            z: e.z,
            hp: e.hp,
            shieldHp: e.shieldHp ?? 0,
            alertState: e.alertState,
            lastShotTick: e.lastShotTick ?? -100,
            lastAttackAnim: e.attackAnim ?? 0,
            stepDist: 0,
          });
          continue;
        }

        // Alert transitions (hostile bots spotting player/units)
        if (team === 'uesc' && e.alertState !== prev.alertState) {
          if (e.alertState === 'suspicious' && prev.alertState === 'neutral') {
            this.play3D('sfx_enemy_suspicious', e.x, e.y + 1.4, e.z);
          } else if (e.alertState === 'combat') {
            this.play3D('sfx_enemy_alert_combat', e.x, e.y + 1.4, e.z);
          }
        }

        // Weapon fire / melee lunge per robot class
        const shotTick = e.lastShotTick ?? -100;
        if (shotTick > prev.lastShotTick) {
          const rate = team === 'player' ? 1.08 : 0.96;
          if (e.kind === 'apex_mech') {
            this.play3D('sfx_apex_mech_shoot', e.x, e.y + 3.2, e.z, { rate });
          } else if (e.kind === 'siege_walker') {
            this.play3D('sfx_siege_walker_shoot', e.x, e.y + 2.2, e.z, { rate });
          } else if (e.kind === 'spider_bot') {
            this.play3D('sfx_spider_lunge', e.x, e.y + 0.6, e.z, { rate });
          } else if (e.kind === 'heavy_trooper') {
            this.play3D('sfx_trooper_shoot', e.x, e.y + 1.65, e.z, { rate: 0.82, volume: 1.05 });
          } else {
            this.play3D('sfx_trooper_shoot', e.x, e.y + 1.5, e.z, { rate });
          }
        } else if (e.kind === 'spider_bot' && (e.attackAnim ?? 0) > prev.lastAttackAnim + 0.35) {
          this.play3D('sfx_spider_lunge', e.x, e.y + 0.6, e.z);
        }

        // Heavy mech hydraulic footsteps for UESC-HVY, SB-05 & AM-08
        if (e.kind === 'heavy_trooper' || e.kind === 'siege_walker' || e.kind === 'apex_mech') {
          const dMove = Math.hypot(e.x - prev.x, e.z - prev.z);
          if (dMove > 0.005 && dMove < 4) {
            prev.stepDist += dMove;
            const stride = e.kind === 'apex_mech' ? 2.6 : e.kind === 'siege_walker' ? 2.1 : 1.95;
            if (prev.stepDist >= stride) {
              prev.stepDist = 0;
              this.play3D('sfx_mech_footstep', e.x, e.y + 0.3, e.z, {
                rate: e.kind === 'apex_mech' ? 0.84 : e.kind === 'heavy_trooper' ? 0.92 : 1.0,
                volume: e.kind === 'apex_mech' ? 1.15 : e.kind === 'heavy_trooper' ? 0.82 : 0.9,
              });
            }
          }
        }

        // Shield impact & armor damage hit feedback
        const curShieldHp = e.shieldHp ?? 0;
        if (curShieldHp < prev.shieldHp - 0.5) {
          this.play3D('sfx_enemy_hit', e.x, e.y + 1.4, e.z, { rate: curShieldHp <= 0 ? 0.72 : 1.32 });
        } else if (e.hp < prev.hp - 0.5 && e.hp > 0) {
          this.play3D('sfx_enemy_hit', e.x, e.y + 1.2, e.z);
        }

        prev.x = e.x;
        prev.y = e.y;
        prev.z = e.z;
        prev.hp = e.hp;
        prev.shieldHp = curShieldHp;
        prev.alertState = e.alertState;
        prev.lastShotTick = shotTick;
        prev.lastAttackAnim = e.attackAnim ?? 0;
      }
      for (const [id, prev] of this.trackedUnits) {
        if (!activeUnitIds.has(id)) {
          this.play3D('sfx_enemy_death', prev.x, prev.y + 1.2, prev.z, {
            rate: prev.kind === 'apex_mech' ? 0.78 : prev.kind === 'siege_walker' ? 0.88 : 1.0,
          });
          this.trackedUnits.delete(id);
        }
      }

      // 2g. Buildings: Turrets, Artillery, Unit Fabricator, SG-01 Shield Generator, Base Under Attack
      const activeBuildingKeys = new Set<string>();
      for (const [key, b] of Object.entries(state.buildings)) {
        activeBuildingKeys.add(key);
        const prev = this.trackedBuildings.get(key);
        const curHp = b.hp ?? getBuildingMaxHp(b.type);
        const curShot = b.turretLastShotTick ?? -100;
        const curYaw = b.turretYaw ?? 0;
        const curDeployed = b.unitsDeployed ?? 0;
        const curShieldActive =
          b.type === 'shield_generator' && (b.shieldCurrentRadiusM ?? 0) > 1.0 && (b.shieldHp ?? 0) > 0;
        const curShieldRad = b.shieldRadiusM ?? 20;
        const curShieldHit = b.shieldLastHitTick ?? -100;

        if (!prev) {
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const cy = getTerrainHeight(c.cx, c.cz) + 1.5;
          this.trackedBuildings.set(key, {
            type: b.type,
            team: b.teamId ?? 'player',
            cx: c.cx,
            cy,
            cz: c.cz,
            hp: curHp,
            lastShotTick: curShot,
            lastTurretYaw: curYaw,
            unitsDeployed: curDeployed,
            shieldActive: curShieldActive,
            shieldRadiusM: curShieldRad,
            shieldLastHitTick: curShieldHit,
          });
          continue;
        }

        // Player building under attack warning (rate-limited so it never spams)
        if (prev.team === 'player' && curHp < prev.hp - 1 && nowSec - this.lastRaidWarningAt > 16) {
          this.lastRaidWarningAt = nowSec;
          this.play('sfx_raid_warning');
        }

        // Automated Turret & Artillery Firing
        if (curShot > prev.lastShotTick) {
          if (b.type === 'turret_kinetic') {
            this.play3D('sfx_turret_kinetic_fire', prev.cx, prev.cy + 1.8, prev.cz);
          } else if (b.type === 'turret_rail') {
            this.play3D('sfx_turret_rail_fire', prev.cx, prev.cy + 2.8, prev.cz);
          } else if (b.type === 'artillery_battery') {
            this.play3D('sfx_artillery_fire', prev.cx, prev.cy + 3.4, prev.cz);
          }
        }

        // Motorized turret / artillery slew servo
        if (
          b.type === 'artillery_battery' ||
          b.type === 'turret_rail' ||
          b.type === 'turret_kinetic' ||
          b.type === 'point_defense'
        ) {
          let yawDiff = Math.abs(curYaw - prev.lastTurretYaw);
          if (yawDiff > Math.PI) yawDiff = Math.PI * 2 - yawDiff;
          if (yawDiff > 0.42) {
            this.play3D('sfx_turret_slew', prev.cx, prev.cy + 1.8, prev.cz);
            prev.lastTurretYaw = curYaw;
          }
        }

        // UF-01 Unit Fabricator Bay rollout deployment
        if (b.type === 'unit_fabricator' && curDeployed > prev.unitsDeployed) {
          this.play3D('sfx_unit_fab_deploy', prev.cx, prev.cy + 1.5, prev.cz);
        }

        // SG-01 Variable-Radius Dome Shield Generator online / collapse / geodesic impact
        if (b.type === 'shield_generator') {
          if (curShieldActive && !prev.shieldActive) {
            this.play3D('sfx_shield_power_up', prev.cx, prev.cy + 6.0, prev.cz);
          } else if (!curShieldActive && prev.shieldActive) {
            this.play3D('sfx_shield_collapse', prev.cx, prev.cy + 6.0, prev.cz);
          } else if (curShieldActive && curShieldRad > prev.shieldRadiusM + 0.5) {
            this.play3D('sfx_shield_power_up', prev.cx, prev.cy + 6.0, prev.cz, { volume: 0.72, rate: 1.08 });
          }

          if (curShieldHit > prev.shieldLastHitTick) {
            const hx = b.shieldHitX ?? prev.cx;
            const hy = b.shieldHitY ?? prev.cy + 6.0;
            const hz = b.shieldHitZ ?? prev.cz;
            this.play3D('sfx_shield_impact', hx, hy, hz);
          }
        }

        prev.hp = curHp;
        prev.lastShotTick = curShot;
        prev.unitsDeployed = curDeployed;
        prev.shieldActive = curShieldActive;
        prev.shieldRadiusM = curShieldRad;
        prev.shieldLastHitTick = curShieldHit;
      }
      for (const key of this.trackedBuildings.keys()) {
        if (!activeBuildingKeys.has(key)) {
          this.trackedBuildings.delete(key);
        }
      }

      // 2h. Combat Building / Structure Destruction (newly dropped 50% Salvage Crates!)
      for (const cr of state.salvageCrates ?? []) {
        if (!this.trackedSalvageIds.has(cr.id)) {
          this.trackedSalvageIds.add(cr.id);
          this.play3D('sfx_building_destroyed', cr.x, cr.y + 1.8, cr.z);
        }
      }

      // 2i. Cluster Charge Explosions (world explosions not already covered by artillery/ICBM)
      for (const ex of state.explosions ?? []) {
        if (!this.trackedExplosionIds.has(ex.id)) {
          this.trackedExplosionIds.add(ex.id);
          if (ex.radius >= 4.0 && ex.radius <= 14.0) {
            this.play3D('sfx_cluster_explosion', ex.x, ex.y, ex.z);
          }
        }
      }

      // 2j. Artillery Shells (terminal descent whistle, impact boom, or CIWS flak intercept)
      const activeShellIds = new Set<string>();
      for (const s of state.artilleryShells ?? []) {
        activeShellIds.add(s.id);
        let prev = this.trackedArtilleryShells.get(s.id);
        if (!prev) {
          prev = {
            x: s.x,
            y: s.y,
            z: s.z,
            targetX: s.targetX,
            targetY: s.targetY,
            targetZ: s.targetZ,
            whistled: false,
            elapsedSec: s.elapsedSec,
            flightDurationSec: s.flightDurationSec,
          };
          this.trackedArtilleryShells.set(s.id, prev);
        }
        prev.x = s.x;
        prev.y = s.y;
        prev.z = s.z;
        prev.elapsedSec = s.elapsedSec;
        prev.flightDurationSec = s.flightDurationSec;

        const u = s.elapsedSec / Math.max(0.1, s.flightDurationSec);
        if (!prev.whistled && u > 0.68) {
          prev.whistled = true;
          this.play3D('sfx_artillery_whistle', s.targetX, s.targetY + 14, s.targetZ);
        }
      }
      for (const [id, prev] of this.trackedArtilleryShells) {
        if (!activeShellIds.has(id)) {
          const distToTarget = Math.hypot(prev.x - prev.targetX, prev.z - prev.targetZ);
          if (prev.elapsedSec < prev.flightDurationSec - 0.18 || distToTarget > 24) {
            this.play3D('sfx_ciws_intercept', prev.x, prev.y, prev.z);
          } else {
            this.play3D('sfx_artillery_impact', prev.targetX, prev.targetY + 1.0, prev.targetZ);
          }
          this.trackedArtilleryShells.delete(id);
        }
      }

      // 2k. Subterranean MS-01 Hatch Opening, MIDA-01 / UESC-01 ICBM Launch & HE/EMP/Fission Detonations
      const activeMissileIds = new Set<string>();
      for (const m of state.strategicMissiles ?? []) {
        activeMissileIds.add(m.id);
        const prep = m.launchPrepSec ?? 0;
        let prev = this.trackedMissiles.get(m.id);
        if (!prev) {
          prev = {
            teamId: m.teamId,
            warheadType: m.warheadType,
            x: m.x,
            y: m.y,
            z: m.z,
            startX: m.startX,
            startY: m.startY,
            startZ: m.startZ,
            targetX: m.targetX,
            targetY: m.targetY,
            targetZ: m.targetZ,
            hatchPlayed: Boolean(m.isSubmunition),
            launchPlayed: Boolean(m.isSubmunition) || (prep <= 0 && m.elapsedSec > 0.5),
            interceptHp: m.interceptHp,
          };
          this.trackedMissiles.set(m.id, prev);

          // Hostile UESC strategic launch alert!
          if (m.teamId === 'uesc' && nowSec - this.lastRaidWarningAt > 6) {
            this.lastRaidWarningAt = nowSec;
            this.play('sfx_raid_warning');
          }
        }

        if (!prev.hatchPlayed && prep > 0 && m.elapsedSec < prep * 0.5) {
          prev.hatchPlayed = true;
          this.play3D('sfx_silo_hatch_open', m.startX, m.startY, m.startZ);
        }
        if (!prev.launchPlayed && (prep <= 0 || m.elapsedSec >= prep * 0.44)) {
          prev.launchPlayed = true;
          this.play3D('sfx_icbm_launch', m.startX, m.startY + 2.0, m.startZ);
        }

        prev.x = m.x;
        prev.y = m.y;
        prev.z = m.z;
        prev.interceptHp = m.interceptHp;
      }
      for (const [id, prev] of this.trackedMissiles) {
        if (!activeMissileIds.has(id)) {
          const distToTarget = Math.hypot(prev.x - prev.targetX, prev.z - prev.targetZ);
          if (prev.interceptHp <= 0 || distToTarget > 38) {
            this.play3D('sfx_ciws_intercept', prev.x, prev.y, prev.z, { volume: 1.15 });
          } else if (prev.warheadType === 'fission') {
            this.play3D('sfx_icbm_impact_fission', prev.targetX, prev.targetY + 2, prev.targetZ);
          } else if (prev.warheadType === 'emp') {
            this.play3D('sfx_icbm_impact_emp', prev.targetX, prev.targetY + 2, prev.targetZ);
          } else {
            this.play3D('sfx_icbm_impact_he', prev.targetX, prev.targetY + 2, prev.targetZ);
          }
          this.trackedMissiles.delete(id);
        }
      }
    }

    // 3. Throttled Spatial Loop Resolver (~10 Hz) — zero-GC nearest-source tracking for all 21 world loops
    this.loopScanTimer += dt;
    if (this.loopScanTimer >= 0.1) {
      this.loopScanTimer = 0;
      this.syncSpatialLoops(state, px, py, pz, move.radiationIntensity);
    }
  }

  private syncSpatialLoops(
    state: WorldState,
    px: number,
    py: number,
    pz: number,
    playerRadIntensity: number
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;

    // Track nearest active building per acoustic family
    type BestMatch = { distSq: number; x: number; y: number; z: number; rate: number; vol: number };
    const best = new Map<string, BestMatch>();
    const consider = (
      key: string,
      x: number,
      y: number,
      z: number,
      maxDist: number,
      rate = 1.0,
      vol = 1.0
    ) => {
      const dx = x - px;
      const dy = y - py;
      const dz = z - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > maxDist * maxDist) return;
      const cur = best.get(key);
      if (!cur || d2 < cur.distSq) {
        best.set(key, { distSq: d2, x, y, z, rate, vol });
      }
    };

    for (const b of Object.values(state.buildings)) {
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const bx = c.cx;
      const bz = c.cz;
      const by = getTerrainHeight(bx, bz) + 1.6;
      const powered = b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0;
      const ocRate = THREE.MathUtils.clamp(1.0 + (b.overclockCores ?? 0) * 0.08, 1.0, 1.28);

      if (isMinerType(b.type) || b.type === 'drop_drill' || b.type === 'uesc_node_extractor') {
        const running = b.type === 'drop_drill' ? b.fuelBurnRemaining > 0 : powered || b.type === 'uesc_node_extractor';
        if (running) {
          const tierBoost = b.type === 'miner_mk3' ? 1.14 : b.type === 'miner_mk2' ? 1.06 : 1.0;
          consider('fam_miner', bx, by, bz, 40, tierBoost * ocRate, 1.0);
        }
      } else if (b.type === 'fluid_extractor' || b.type === 'well_pressurizer') {
        if (powered) consider('fam_pump', bx, by, bz, 38, ocRate, 1.0);
      } else if (b.type === 'smelter' || b.type === 'foundry') {
        if (powered && b.craftProgress > 0.01) consider('fam_smelter', bx, by, bz, 36, ocRate, 1.0);
      } else if (
        b.type === 'constructor' ||
        b.type === 'assembler' ||
        b.type === 'manufacturer' ||
        b.type === 'packager' ||
        b.type === 'sink'
      ) {
        if (powered && (b.craftProgress > 0.01 || b.type === 'sink')) {
          consider('fam_fab', bx, by, bz, 34, ocRate, 1.0);
        }
      } else if (b.type === 'refinery' || b.type === 'blender') {
        if (powered && b.craftProgress > 0.01) consider('fam_refinery', bx, by, bz, 44, ocRate, 1.0);
      } else if (b.type === 'synchrotron' || b.type === 'transmuter' || b.type === 'quantum_loom') {
        if (powered) consider('fam_quantum', bx, by + 2.2, bz, 60, ocRate, 1.0);
      } else if (isBeltType(b.type) || b.type === 'splitter' || b.type === 'merger') {
        if (b.beltItems.length > 0) {
          const bRate =
            b.type === 'belt_mk5' ? 1.28 : b.type === 'belt_mk4' ? 1.2 : b.type === 'belt_mk3' ? 1.12 : b.type === 'belt_mk2' ? 1.06 : 1.0;
          consider('fam_conveyor', bx, by - 0.6, bz, 18, bRate, 1.0);
        }
      } else if (
        b.type === 'biomass_burner' ||
        b.type === 'coal_generator' ||
        b.type === 'fuel_generator' ||
        b.type === 'uesc_power_relay'
      ) {
        if (b.fuelBurnRemaining > 0 || b.type === 'uesc_power_relay') {
          consider('fam_power_gen', bx, by, bz, 40, ocRate, 1.0);
        }
      } else if (b.type === 'fission_reactor') {
        if (b.fuelBurnRemaining > 0 || powered) consider('fam_fission', bx, by + 2.5, bz, 64, ocRate, 1.0);
      } else if (b.type === 'radar_tower') {
        if (powered && (b.empDisabledSec ?? 0) <= 0) consider('fam_radar', bx, by + 4.5, bz, 50, 1.0, 1.0);
      } else if (b.type === 'unit_fabricator') {
        if (powered && b.craftProgress > 0.01) consider('fam_unit_fab', bx, by + 1.5, bz, 46, 1.0, 1.0);
      } else if (b.type === 'point_defense') {
        const recentShot =
          b.ciwsEngaging || (b.turretLastShotTick !== undefined && state.tick - b.turretLastShotTick <= 10);
        if (powered && recentShot) consider('fam_ciws', bx, by + 2.2, bz, 148, 1.0, 1.0);
      } else if (b.type === 'shield_generator') {
        const curRad = b.shieldCurrentRadiusM ?? 0;
        if (curRad > 1.0 && (b.shieldHp ?? 0) > 0) {
          const radFrac = THREE.MathUtils.clamp((curRad - 12) / 52, 0, 1);
          const shieldRate = 0.85 + radFrac * 0.32;
          const shieldVol = 0.72 + radFrac * 0.45;
          consider('fam_shield', bx, by + 6.5, bz, Math.max(95, curRad + 35), shieldRate, shieldVol);
        }
      } else if (b.type === 'uesc_command_core') {
        consider('fam_uesc_core', bx, by + 5.0, bz, 98, 1.0, 1.0);
      }
    }

    // Nearest moving spider bot skittering
    for (const e of Object.values(state.enemies)) {
      if (e.kind !== 'spider_bot') continue;
      consider('fam_spider', e.x, e.y + 0.5, e.z, 28, 1.0, 1.0);
    }

    // Nearest airborne strategic ICBM in flight
    for (const m of state.strategicMissiles ?? []) {
      const pose = evaluateStrategicMissileArc(m, m.elapsedSec);
      if (pose.phase === 'flight' || pose.phase === 'liftoff') {
        const diveRate = pose.flightU > 0.65 ? 1.18 : 1.0;
        consider('fam_icbm_flight', pose.x, pose.y, pose.z, 285, diveRate, 1.0);
      }
    }

    // Nearest erupting Toxic Gas Spire (within 26m)
    for (const sp of TOXIC_SPIRES) {
      const sy = getTerrainHeight(sp.x, sp.z) + 1.8;
      consider('env_toxic_gas', sp.x, sy, sp.z, 28, 1.0, 1.0);
    }

    // Nearest Crude Oil Geyser fissure (within 28m)
    for (const node of Object.values(state.nodes)) {
      if (node.resource !== 'fld_crude') continue;
      const nx = node.gx * 2;
      const nz = node.gz * 2;
      const ny = getTerrainHeight(nx, nz) + 0.6;
      consider('env_oil_geyser', nx, ny, nz, 28, 1.0, 1.0);
    }

    // Nearest roaring Waterfall (cliff escarpment, lake forest, or coastal arch)
    for (const wf of ALL_WATERFALL_SITES) {
      consider('env_waterfall', wf.x, wf.y, wf.z, 76, 1.0, 1.0);
    }

    // Apply every spatial loop cleanly
    const loopBindings: ReadonlyArray<[string, SfxId]> = [
      ['fam_miner', 'sfx_machine_miner_loop'],
      ['fam_pump', 'sfx_machine_pump_loop'],
      ['fam_smelter', 'sfx_machine_smelter_loop'],
      ['fam_fab', 'sfx_machine_fabricator_loop'],
      ['fam_refinery', 'sfx_machine_refinery_loop'],
      ['fam_quantum', 'sfx_machine_quantum_loop'],
      ['fam_conveyor', 'sfx_conveyor_loop'],
      ['fam_power_gen', 'sfx_power_gen_loop'],
      ['fam_fission', 'sfx_fission_reactor_loop'],
      ['fam_radar', 'sfx_radar_loop'],
      ['fam_unit_fab', 'sfx_unit_fab_weld_loop'],
      ['fam_ciws', 'sfx_ciws_fire_loop'],
      ['fam_shield', 'sfx_shield_hum_loop'],
      ['fam_uesc_core', 'sfx_uesc_core_loop'],
      ['fam_spider', 'sfx_spider_skitter_loop'],
      ['fam_icbm_flight', 'sfx_icbm_flight_loop'],
      ['env_toxic_gas', 'sfx_toxic_gas_loop'],
      ['env_oil_geyser', 'sfx_oil_geyser_loop'],
      ['env_waterfall', 'sfx_waterfall_loop'],
    ];
    for (const [key, sfxId] of loopBindings) {
      const m = best.get(key);
      if (m) {
        this.setLoopState(key, sfxId, true, m.vol, m.rate, { x: m.x, y: m.y, z: m.z });
      } else {
        this.setLoopState(key, sfxId, false, 0);
      }
    }

    // Geiger counter loop: player radiation intensity OR proximity to a Tactical Fission Fallout Zone
    let falloutRad = 0;
    for (const fz of state.falloutZones ?? []) {
      const d = Math.hypot(px - fz.x, pz - fz.z);
      if (d < fz.radius * 1.15) {
        falloutRad = Math.max(falloutRad, 1 - d / (fz.radius * 1.15));
      }
    }
    const totalRad = Math.max(playerRadIntensity, falloutRad);
    this.setLoopState(
      'env_geiger',
      'sfx_geiger_loop',
      totalRad > 0.04,
      THREE.MathUtils.clamp(0.35 + totalRad * 0.85, 0, 1.15),
      THREE.MathUtils.clamp(0.85 + totalRad * 0.45, 0.85, 1.35)
    );

    // Subtle global Tau Ceti IV highland wind ambience (gently rises at mountain altitude)
    const altBoost = THREE.MathUtils.clamp(0.75 + Math.max(0, py - 10) / 70, 0.75, 1.45);
    this.setLoopState('env_wind', 'sfx_ambient_wind_loop', true, altBoost, 1.0);
  }
}

export const audioEngine = new ForgeGridAudioEngine();
