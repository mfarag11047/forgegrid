import { getScaledPhaseTarget, ORBITAL_DCON_PHASES } from '../data/config';
import { computeRatePerMin, FACTION_COLORS, ItemForm, MACHINE_PORT_LIMITS } from '../data/schema';
import {
  CradleFaction,
  getActiveHubMilestones,
  getBuildingUnlockMilestone,
  getCompletedOrbitalPhaseCount,
  getMaxUnlockedTier,
  HUB_MILESTONES_BY_ID,
  isBuildingUnlocked,
  isCradleTreeDiscovered,
  isMilestoneAvailable,
  isOnboardingComplete,
  isRecipeUnlocked,
  isSatelliteReconUnlocked,
  SATELLITE_RECON_MILESTONE_ID,
} from '../shared/milestones';
import {
  COMBAT_MATCHUP_CARDS,
  TIER0_STEPS,
  TUTORIAL_CARD_CATEGORIES,
  TUTORIAL_CARDS,
  TUTORIAL_CARDS_BY_ID,
  TutorialCardCategory,
  TutorialCardDef,
} from '../shared/tutorial';
import { AppChannel, formatPlaytime, SaveSlotMeta } from '../shared/saveState';
import {
  BODY_EQUIPMENT_SLOTS,
  createDefaultPlayerEquipment,
  EQUIPMENT_SLOT_HINTS,
  EQUIPMENT_SLOT_LABELS,
  getEquipmentSlotForItem,
  HAND_EQUIPMENT_SLOT_COUNT,
  isEquippableItem,
  StridersStepOutput,
} from '../shared/equipment';
import { JetpackStepOutput } from '../shared/jetpack';
import {
  ANY_FUEL_BURN_SECONDS,
  ANY_FUEL_PRIORITY,
  ALL_BUILDING_LIST,
  BELT_TIERS,
  BUILDING_CATEGORIES,
  BUILDING_LIST,
  BUILDINGS,
  CRADLE_RESEARCH_NODES,
  DROP_DRILL_MAX_BUFFER,
  FISSION_FUEL_RODS,
  FUEL_BURN_SECONDS,
  FUEL_PRIORITY,
  getBeltItemsPerMin,
  getBuildingAtTile,
  getBuildingWorldPorts,
  getDropDrillRatePerMin,
  getMinerBaseRatePerMin,
  getNextScripThreshold,
  getOverclockPowerMult,
  getOverclockSpeedMult,
  getPowerPoleRangeTiles,
  getRecipesForMachine,
  getUpgradeFamily,
  isBeltType,
  isMinerType,
  isOverclockable,
  isPowerPoleType,
  isProcessorBuilding,
  ITEMS,
  LAYER_LABELS,
  LIQUID_GENERATOR_FUELS,
  MAX_FLUID_BUFFER,
  PLAYER_INVENTORY_SLOTS,
  POWER_SPECS,
  RECIPES,
  RECIPES_BY_ID,
  THERMAL_FUEL_BURN_SECONDS,
} from '../shared/recipes';
import {
  getConnectedRailSegmentIds,
  STATION_FLUID_CAPACITY,
  STATION_SOLID_CAPACITY,
  TRAIN_LIQUID_CAR_CAPACITY,
  TRAIN_SOLID_CAR_CAPACITY,
} from '../shared/trainSystem';
import { GameTransport } from '../shared/transport';
import {
  BuildingCategory,
  BuildingDef,
  BuildingEntity,
  BuildingType,
  EnemyKind,
  FriendlyUnitOrderMode,
  ItemId,
  ItemStack,
  MachineCategory,
  RecipeDef,
  STORAGE_SLOT_COUNT,
  STORAGE_STACK_SIZE,
  TeamId,
  TILE_SIZE,
  tileKey,
  TrainConsistEntity,
  TrainTimetableStop,
  WorldState,
} from '../shared/types';
import { StreamingStats } from './chunkStreamer';
import { GamepadFrameState, InputMode } from './gamepad';
import {
  ARTILLERY_MAX_RANGE_M,
  ARTILLERY_MAX_SHELLS_PER_TYPE,
  ARTILLERY_MIN_RANGE_M,
  ARTILLERY_SHELL_PROFILES,
  CIWS_AMMO_PROFILES,
  CIWS_MAX_AMMO_PER_TYPE,
  CIWS_RADAR_RANGE_M,
  CIWS_RANGE_M,
  COMBAT_UNIT_SPECS,
  getActiveArtilleryBatteries,
  getActiveArtilleryShellProfile,
  getActiveCiwsAmmoProfile,
  getActiveMissileSilos,
  getActiveRadarTowers,
  getActiveShieldGenerators,
  getActiveTurretAmmoProfile,
  getArtilleryTotalShells,
  getBuildingMaxHp,
  getCiwsTotalAmmo,
  getMissileSiloFuelM3,
  getTurretTotalAmmo,
  getUnitTeam,
  isTurretType,
  MAX_FRIENDLY_ARMY_UNITS,
  MISSILE_FUEL_REQUIRED_M3,
  MISSILE_PREP_TIME_SEC,
  MISSILE_WARHEAD_ORDER,
  MISSILE_WARHEAD_SPECS,
  RADAR_AERIAL_DETECT_RANGE_M,
  RADAR_TOWER_RANGE_M,
  SHIELD_DEFAULT_RADIUS_M,
  SHIELD_MAX_RADIUS_M,
  SHIELD_MIN_RADIUS_M,
  SHIELD_RADIUS_STEP_M,
  SHIELD_SIZE_PRESETS,
  TURRET_SPECS,
  UESC_UNIT_ORDER,
  UNIT_BLUEPRINT_ORDER,
  clampShieldRadiusM,
  computeShieldMaxHp,
  computeShieldPowerMW,
  getUnitDisplayCode,
} from '../shared/combatUnits';
import { getBuildingCenterWorld } from '../shared/recipes';
import { countUescAssets, getUescRelayEfficiency } from '../shared/uescCommander';
import { getItemIcon } from './itemIcons';
import {
  getBiomeAt,
  getTerrainHeight,
  getToxicGasExposureAt,
  UESC_BASE_CENTER_X,
  UESC_BASE_CENTER_Z,
} from '../shared/worldGen';
import { computePlayerRadiationExposure, getPlayerRadiationShield } from '../shared/radiation';
import {
  BIOME_MAP_META,
  BIOME_ORDER,
  formatCompassBearing,
  MapWaypoint,
  WorldMapTracker,
} from '../shared/worldMap';
import { MapHoverInfo, MapLayerVisibility, MapWarOrderTargetMode, WorldMapRenderer } from './worldMapCanvas';
import { SatelliteToolMode } from './satelliteView';
import { AudioBus, audioEngine } from './audio';

export type RunnerHubTab = 'inventory' | 'map' | 'war' | 'saves' | 'milestones' | 'manual';

export interface SaveUiBridge {
  channel: AppChannel;
  buildCommit: string;
  buildTime: string;
  getPlaytimeSec: () => number;
  listSlots: () => SaveSlotMeta[];
  getStorageBytes: () => number;
  onQuickSave: () => void;
  onQuickLoad: () => void;
  onSaveNamed: (name: string) => void;
  onOverwriteSlot: (slotId: string) => void;
  onLoadSlot: (slotId: string) => void;
  onExportSlot: (slotId: string) => void;
  onDeleteSlot: (slotId: string) => void;
  onImportFile: (file: File) => void;
  onNewRun: (mode: 'survival' | 'sandbox') => void;
}

export type HandItemId =
  | 'chisel'
  | 'arc_baton'
  | 'spike_gun'
  | 'pulse_rifle'
  | 'patch_kit'
  | 'zipline'
  | 'drop_drill'
  | 'cluster_charge'
  | 'scanner';

export interface HandItemDef {
  id: HandItemId;
  name: string;
  shortName: string;
  role: 'UTILITY' | 'MELEE' | 'RANGED' | 'MEDICAL' | 'EXPLOSIVE' | 'SCANNER';
  color: string;
  desc: string;
  iconItemId: ItemId;
  iconSvg: string;
}

export const HAND_EQUIPMENT: readonly HandItemDef[] = [
  {
    id: 'chisel',
    name: 'Kinetic Chisel',
    shortName: 'Chisel',
    role: 'UTILITY',
    color: '#b8e617',
    desc: 'Mine ore veins, boulders & harvest flora',
    iconItemId: 'eq_kin_cutter',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M4 20l6-6M9 11l4 4M11 9l7-6 3 3-6 7-4-4z"/><path d="M14 6l4 4"/></svg>',
  },
  {
    id: 'arc_baton',
    name: 'Arc Stun Baton',
    shortName: 'Arc Baton',
    role: 'MELEE',
    color: '#15d4b6',
    desc: 'Electrified close-quarters stun baton',
    iconItemId: 'eq_arc_baton',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M5 19l8-8"/><path d="M12 8l3-5 1 4 4-1-5 5"/><path d="M15 11l3 3"/></svg>',
  },
  {
    id: 'spike_gun',
    name: 'Spike Carbine',
    shortName: 'Carbine',
    role: 'RANGED',
    color: '#f97316',
    desc: 'Twin-barrel pneumatic kinetic spike launcher (2-bolt capacity, [R] reload)',
    iconItemId: 'eq_spike_gun',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M2 11h14l3-2h3v4h-3l-2 2h-4l-1 4H9l1-4H5l-2 3H2v-7z"/><path d="M10 8h5"/></svg>',
  },
  {
    id: 'pulse_rifle',
    name: 'Pulse Rifle',
    shortName: 'Pulse Rifle',
    role: 'RANGED',
    color: '#f43f5e',
    desc: 'Rapid-fire MIDA bullpup energy pulse rifle',
    iconItemId: 'eq_pulse_rifle',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M2 11h16l3-1v3l-3 1H7l-1 4H3l1-4H2v-3z"/><path d="M8 8h6M14 14l1 4"/></svg>',
  },
  {
    id: 'patch_kit',
    name: 'Bio-Patch Kit',
    shortName: 'Bio-Patch',
    role: 'MEDICAL',
    color: '#4ade80',
    desc: 'Apply NuCaloric bio-gel medkit (+50 HP)',
    iconItemId: 'eq_patch_kit',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><rect x="3" y="6" width="18" height="13" rx="1"/><path d="M12 9v7M8.5 12.5h7"/></svg>',
  },
  {
    id: 'zipline',
    name: 'Line-Zipper',
    shortName: 'Zipline',
    role: 'UTILITY',
    color: '#22d3ee',
    desc: 'Project & deploy persistent 75m ziplines (above or below you), then press [E] to ride',
    iconItemId: 'eq_zipline',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M3 7l18 4"/><circle cx="12" cy="9" r="3"/><path d="M12 12v7M9 19h6"/></svg>',
  },
  {
    id: 'drop_drill',
    name: 'Drop-Drill Unit',
    shortName: 'Drop-Drill',
    role: 'UTILITY',
    color: '#ee6e1e',
    desc: 'Deploy tripod bore drill on any empty ore node — runs on any fuel',
    iconItemId: 'eq_drop_drill',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><rect x="8" y="4" width="8" height="9" rx="1"/><path d="M9 13l3 7 3-7"/><path d="M8 10L4 19M16 10l4 9"/></svg>',
  },
  {
    id: 'cluster_charge',
    name: 'Cluster Charge',
    shortName: 'Cluster',
    role: 'EXPLOSIVE',
    color: '#e62e4d',
    desc: 'LMB/RT throw short-range charge • RMB/LT detonate all deployed charges',
    iconItemId: 'ord_cluster',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><polygon points="12,3 19,7 19,17 12,21 5,17 5,7"/><circle cx="12" cy="12" r="3"/></svg>',
  },
  {
    id: 'scanner',
    name: 'Telemetry Scanner',
    shortName: 'Scanner',
    role: 'SCANNER',
    color: '#38bdf8',
    desc: 'Ping nearest ore, liquid & gas fissures',
    iconItemId: 'eq_scanner',
    iconSvg:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><circle cx="12" cy="12" r="3"/><path d="M7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 7.5a6.5 6.5 0 0 1 0 9"/><path d="M4.5 4.5a10.5 10.5 0 0 0 0 15M19.5 4.5a10.5 10.5 0 0 1 0 15"/></svg>',
  },
];

export const HAND_EQUIPMENT_BY_ID: Record<HandItemId, HandItemDef> = Object.fromEntries(
  HAND_EQUIPMENT.map((item) => [item.id, item])
) as Record<HandItemId, HandItemDef>;

export type ToolSelection = 'interact' | 'dismantle' | 'wire' | BuildingType;

export interface HotbarSlot {
  key: string;
  id: Exclude<ToolSelection, 'interact' | 'dismantle'>;
  label: string;
}

export const HOTBAR_TOOLS: HotbarSlot[] = [
  { key: '1', id: 'wire', label: 'Cable' },
  { key: '2', id: 'miner', label: 'Extractor' },
  { key: '3', id: 'belt', label: 'Belt' },
  { key: '4', id: 'pipe', label: 'Fluid Pipe' },
  { key: '5', id: 'smelter', label: 'Kiln' },
  { key: '6', id: 'constructor', label: 'Fabricator' },
  { key: '7', id: 'power_pole', label: 'Power Pole' },
  { key: '8', id: 'foundation', label: 'Foundation' },
];

export interface CompassPing {
  id: string;
  resource: ItemId;
  name: string;
  purity: 'impure' | 'normal' | 'pure';
  color: string;
  wx: number;
  wz: number;
  expiresAtSec: number;
}

export class GameUI {
  private hotbarEl = document.getElementById('hotbar')!;
  private handHudEl = document.getElementById('hand-equipment-hud')!;
  private buildModeBannerEl = document.getElementById('build-mode-banner')!;
  private compassTicksEl = document.getElementById('compass-ticks')!;
  private compassPingsEl = document.getElementById('compass-pings')!;
  private compassHeadingEl = document.getElementById('compass-heading-pill')!;
  private compassLockEl = document.getElementById('compass-lock-callout')!;
  private targetPromptEl = document.getElementById('target-prompt')!;
  private dismantleRingEl = document.getElementById('dismantle-ring')!;
  private dismantleRingFillEl = document.getElementById('dismantle-ring-fill') as unknown as SVGCircleElement;
  private controlsHelpEl = document.getElementById('controls-help')!;
  private channelBadgeEl = document.getElementById('channel-badge')!;
  private inputBadgeEl = document.getElementById('input-mode-badge')!;
  private toastEl = document.getElementById('toast')!;
  private statGasEl = document.getElementById('stat-gas')!;
  private statRadEl = document.getElementById('stat-rad')!;
  private statOrbitalEl = document.getElementById('stat-orbital')!;
  private lastRocketLaunchSeq = 0;
  private lastRocketPhase: string = 'docked';
  private statPowerEl = document.getElementById('stat-power')!;
  private statChunksEl = document.getElementById('stat-chunks')!;
  private statTickEl = document.getElementById('stat-tick')!;
  private statBuildingsEl = document.getElementById('stat-buildings')!;
  private statItemsEl = document.getElementById('stat-items')!;

  private buildModal = document.getElementById('build-modal')!;
  private buildCategoriesEl = document.getElementById('build-categories')!;
  private buildGridEl = document.getElementById('build-grid')!;
  private buildSearchEl = document.getElementById('build-search') as HTMLInputElement;
  private buildCountBadgeEl = document.getElementById('build-count-badge')!;

  private inspectorModal = document.getElementById('inspector-modal')!;
  private inspectorTitle = document.getElementById('inspector-title')!;
  private inspectorBody = document.getElementById('inspector-body')!;

  private craftModal = document.getElementById('craft-modal')!;
  private hubTabInventoryBtn = document.getElementById('btn-hub-tab-inventory') as HTMLButtonElement;
  private hubTabMapBtn = document.getElementById('btn-hub-tab-map') as HTMLButtonElement;
  private hubTabWarBtn = document.getElementById('btn-hub-tab-war') as HTMLButtonElement;
  private hubTabSavesBtn = document.getElementById('btn-hub-tab-saves') as HTMLButtonElement;
  private hubTabMilestonesBtn = document.getElementById('btn-hub-tab-milestones') as HTMLButtonElement;
  private hubTabManualBtn = document.getElementById('btn-hub-tab-manual') as HTMLButtonElement;
  private hubMapExploredBadgeEl = document.getElementById('hub-map-explored-badge')!;
  private hubWarBadgeEl = document.getElementById('hub-war-badge')!;
  private hubSavesCountBadgeEl = document.getElementById('hub-saves-count-badge')!;
  private hubMilestonesBadgeEl = document.getElementById('hub-milestones-badge')!;
  private hubManualBadgeEl = document.getElementById('hub-manual-badge')!;
  private hubViewInventoryEl = document.getElementById('hub-view-inventory')!;
  private hubViewMapEl = document.getElementById('hub-view-map')!;
  private hubViewWarEl = document.getElementById('hub-view-war')!;
  private hubViewSavesEl = document.getElementById('hub-view-saves')!;
  private hubViewMilestonesEl = document.getElementById('hub-view-milestones')!;
  private hubViewManualEl = document.getElementById('hub-view-manual')!;

  // War Room Command Center DOM & Interactive State (Streamlined 3-View 2-Pane Console)
  private warTelemetryStripEl = document.getElementById('war-room-telemetry-strip')!;
  private warSubTabFireBtn = document.getElementById('war-subtab-fire') as HTMLButtonElement;
  private warSubTabArmyBtn = document.getElementById('war-subtab-army') as HTMLButtonElement;
  private warSubTabDefenseBtn = document.getElementById('war-subtab-defense') as HTMLButtonElement;
  private warSubTabFireBadgeEl = document.getElementById('war-subtab-fire-badge')!;
  private warSubTabArmyBadgeEl = document.getElementById('war-subtab-army-badge')!;
  private warSubTabDefenseBadgeEl = document.getElementById('war-subtab-defense-badge')!;
  private warPaneLeftEl = document.getElementById('war-pane-left')!;
  private warPaneRightEl = document.getElementById('war-pane-right')!;
  private warSubTab: 'fire' | 'army' | 'defense' = 'fire';
  private warClassFilter: 'all' | EnemyKind = 'all';
  private warPatrolRadiusM = 25;
  private warArtySalvoCount = 3;
  private warArmedMissileKey: string | null = null;
  private warPendingRallyTile: { gx: number; gz: number } | null = null;
  private lastWarRoomSig = '';
  private satelliteBridge: {
    isOpen: () => boolean;
    open: (x: number, z: number, opts?: { altitude?: number; initialMode?: SatelliteToolMode }) => void;
    close: () => void;
  } | null = null;

  // Guided Onboarding, Objective Tracker, Briefing Pop-Up & Field Manual DOM
  private fieldManualBtnEl = document.getElementById('field-manual-btn') as HTMLButtonElement;
  private fieldManualUnreadEl = document.getElementById('field-manual-unread')!;
  private objectiveTrackerEl = document.getElementById('objective-tracker')!;
  private objHeadTitleEl = document.getElementById('obj-head-title')!;
  private objBodyEl = document.getElementById('objective-tracker-body')!;
  private objSkipBtnEl = document.getElementById('obj-btn-skip') as HTMLButtonElement;
  private objCollapseBtnEl = document.getElementById('obj-btn-collapse') as HTMLButtonElement;
  private briefingToastEl = document.getElementById('briefing-toast')!;
  private briefingToastStripeEl = document.getElementById('briefing-toast-stripe')!;
  private briefingToastCodeEl = document.getElementById('briefing-toast-code')!;
  private briefingToastTagEl = document.getElementById('briefing-toast-tag')!;
  private briefingToastTitleEl = document.getElementById('briefing-toast-title')!;
  private briefingToastSummaryEl = document.getElementById('briefing-toast-summary')!;
  private briefingModal = document.getElementById('briefing-modal')!;
  private briefingModalStripeEl = document.getElementById('briefing-modal-stripe')!;
  private briefingModalCodeEl = document.getElementById('briefing-modal-code')!;
  private briefingModalTitleEl = document.getElementById('briefing-modal-title')!;
  private briefingModalSubtitleEl = document.getElementById('briefing-modal-subtitle')!;
  private briefingModalBodyEl = document.getElementById('briefing-modal-body')!;
  private milestonesTierBadgeEl = document.getElementById('milestones-tier-badge')!;
  private milestonesCooldownPillEl = document.getElementById('milestones-cooldown-pill')!;
  private milestonesToggleGatingBtn = document.getElementById('btn-milestones-toggle-gating') as HTMLButtonElement;
  private milestonesTierListEl = document.getElementById('milestones-tier-list')!;
  private milestoneDetailTitleEl = document.getElementById('milestone-detail-title')!;
  private milestoneDetailCodeEl = document.getElementById('milestone-detail-code')!;
  private milestoneDetailBodyEl = document.getElementById('milestone-detail-body')!;
  private manualUnlockedBadgeEl = document.getElementById('manual-unlocked-badge')!;
  private manualTogglePopupsBtn = document.getElementById('btn-manual-toggle-popups') as HTMLButtonElement;
  private manualCatTabsEl = document.getElementById('manual-category-tabs')!;
  private manualCardListEl = document.getElementById('manual-card-list')!;
  private manualPreviewTitleEl = document.getElementById('manual-preview-title')!;
  private manualPreviewCodeEl = document.getElementById('manual-preview-code')!;
  private manualPreviewBodyEl = document.getElementById('manual-preview-body')!;
  private briefingOpenCardId: string | null = null;
  private activeToastCardId: string | null = null;
  private selectedMilestoneId: string | null = null;
  private selectedManualCardId: string = 'guide_drop_in';
  private manualCategory: 'all' | TutorialCardCategory = 'all';
  private objectiveCollapsed = false;
  private lastObjectiveSig = '';
  private lastBriefingSig = '';
  private startSpotlightShown = false;
  private savesChannelPillEl = document.getElementById('saves-channel-pill')!;
  private savesStorageMetaEl = document.getElementById('saves-storage-meta')!;
  private savesSlotNameInputEl = document.getElementById('input-save-slot-name') as HTMLInputElement;
  private savesImportFileInputEl = document.getElementById('input-import-save-file') as HTMLInputElement;
  private savesSlotListEl = document.getElementById('saves-slot-list')!;
  private savesSessionSummaryEl = document.getElementById('saves-session-summary')!;
  private savesChannelGuideEl = document.getElementById('saves-channel-guide')!;
  private saveBridge: SaveUiBridge | null = null;
  private victoryDismissed = false;
  private mapCanvasEl = document.getElementById('tactical-map-canvas') as HTMLCanvasElement;
  private mapHudBiomeEl = document.getElementById('map-hud-biome')!;
  private mapHudCoordsEl = document.getElementById('map-hud-coords')!;
  private mapHudExploredEl = document.getElementById('map-hud-explored')!;
  private mapHoverTooltipEl = document.getElementById('map-hover-tooltip')!;
  private mapViewportHintEl = document.getElementById('map-viewport-hint');
  private mapZoomHoldTimer = 0;
  private mapScannedCountEl = document.getElementById('map-scanned-count')!;
  private mapWaypointCardEl = document.getElementById('map-waypoint-card')!;
  private mapScannedListEl = document.getElementById('map-scanned-list')!;
  private mapBiomesLegendEl = document.getElementById('map-biomes-legend')!;
  private mapLayerTogglesEl = document.getElementById('map-layer-toggles')!;
  private compassWaypointLayerEl = document.getElementById('compass-waypoint-layer')!;
  private compassWaypointEl: HTMLDivElement | null = null;
  private compassWaypointDistEl: HTMLSpanElement | null = null;
  private mapRenderer!: WorldMapRenderer;

  private inventoryListEl = document.getElementById('inventory-list')!;
  private invSlotCountEl = document.getElementById('inv-slot-count')!;
  private equipShortcutsGridEl = document.getElementById('equip-shortcuts-grid')!;
  private equipHeadEl = document.getElementById('equip-slot-head')!;
  private equipBodyEl = document.getElementById('equip-slot-body')!;
  private equipHandsEl = document.getElementById('equip-slot-hands')!;
  private equipBackEl = document.getElementById('equip-slot-back')!;
  private equipLegsEl = document.getElementById('equip-slot-legs')!;
  private charStatsBarEl = document.getElementById('char-stats-bar')!;

  private directoryModal = document.getElementById('directory-modal')!;
  private directorySearchEl = document.getElementById('directory-search') as HTMLInputElement;
  private directoryCountBadgeEl = document.getElementById('directory-count-badge')!;
  private recipeListEl = document.getElementById('recipe-list')!;

  // Dev Sandbox Director HUD elements & local selection state (DEV • SANDBOX only)
  private devToolsBtnEl = document.getElementById('dev-tools-btn') as HTMLButtonElement;
  private devPassivePillEl = document.getElementById('dev-passive-pill')!;
  private devFactionPillEl = document.getElementById('dev-faction-pill')!;
  private devDirectorModal = document.getElementById('dev-director-modal')!;
  private devDirectorBody = document.getElementById('dev-director-body')!;
  private devDirectorOpen = false;
  private devSummonKind: EnemyKind = 'trooper';
  private devSummonCount: 1 | 3 | 5 = 3;
  private devSummonTeam: TeamId = 'uesc';
  private devSummonRaider = true;
  private devCrosshairPosProvider: (() => { x: number; z: number }) | null = null;
  private playerHpHudEl = document.getElementById('player-hp-hud')!;
  private playerHpTextEl = document.getElementById('player-hp-text')!;
  private playerHpFillEl = document.getElementById('player-hp-fill')!;
  private playerHpRegenCapEl = document.getElementById('player-hp-regen-cap')!;
  private jetpackHudEl = document.getElementById('jetpack-hud')!;
  private jetpackStatusEl = document.getElementById('jp-hud-status')!;
  private jetpackFillEl = document.getElementById('jp-hud-fill')!;
  private jetpackFuelEl = document.getElementById('jp-hud-fuel')!;
  private stridersHudEl = document.getElementById('striders-hud')!;
  private stridersStatusEl = document.getElementById('striders-hud-status')!;
  private stridersFillEl = document.getElementById('striders-hud-fill')!;
  private stridersSubEl = document.getElementById('striders-hud-sub')!;
  private damageVignetteEl = document.getElementById('damage-vignette')!;
  private healVignetteEl = document.getElementById('heal-vignette')!;
  private gasVignetteEl = document.getElementById('gas-vignette')!;
  private radVignetteEl = document.getElementById('rad-vignette')!;
  private damageFlashTimer: number | null = null;
  private healFlashTimer: number | null = null;
  private wasInToxicGas = false;
  private wasInRadiation = false;

  private toastTimer: number | null = null;
  private inspectedTile: { gx: number; gz: number } | null = null;
  private selectedTrainConsistId: string | null = null;
  private activeStationTab: 'storage' | 'schedule' = 'storage';
  private craftOpen = false;
  /** Remembers whichever terminal view ('inventory' | 'map') the player was on last across toggles */
  private activeHubTab: RunnerHubTab = 'inventory';
  private directoryOpen = false;
  private buildOpen = false;
  private buildCategory: 'all' | BuildingCategory = 'all';
  private buildSearchQuery = '';
  private directorySearchQuery = '';
  private inventorySortMode: 'default' | 'category' = 'default';
  private lastBuildInvSig = '';
  private lastInspectorSig = '';
  private lastCraftInvSig = '';
  private lastDirectorySig = '';
  private lastMapSidebarSig = '';
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private lastPlayerYaw = 0;
  private mapCenteredOnce = false;
  private lastSpikeAmmoCount = -1;
  private lastSpikeMagCount = -1;
  private lastPulseAmmoCount = -1;
  private lastPatchKitCount = -1;
  private lastDropDrillCount = -1;
  private lastClusterCount = -1;
  private lastDeployedClusterCount = -1;
  private inputMode: InputMode = 'kbm';
  private activeTool: ToolSelection = 'interact';
  private activeHandItem: HandItemId = 'chisel';
  private modalFocusIdx = 0;
  private compassTicks: Array<{ deg: number; el: HTMLDivElement }> = [];
  private compassPingEntries: Array<{ ping: CompassPing; el: HTMLDivElement; distEl: HTMLSpanElement }> = [];
  private lastCompassHeadingStr = '';
  private lastCompassLockHtml = '';
  private scanSweepRadiusM: number | null = null;
  private scanSweepRevealed = 0;

  constructor(
    private transport: GameTransport,
    private worldMap: WorldMapTracker,
    private onSelectTool: (tool: ToolSelection) => void,
    private onSelectHandItem: (item: HandItemId) => void,
    private onExitBuildMode: () => void,
    private onModalChange: (open: boolean) => void,
    private onRequestBuildCatalog: () => void,
    private getBuildingThumbnail: (type: BuildingType) => string
  ) {
    document.getElementById('build-close')!.addEventListener('click', () => this.closeModals());
    document.getElementById('inspector-close')!.addEventListener('click', () => this.closeModals());
    document.getElementById('craft-close')!.addEventListener('click', () => this.closeModals());
    document.getElementById('directory-close')!.addEventListener('click', () => this.closeModals());

    this.hubTabInventoryBtn.addEventListener('click', () => {
      this.setRunnerHubTab('inventory', this.transport.getWorldState());
    });
    this.hubTabMapBtn.addEventListener('click', () => {
      this.setRunnerHubTab('map', this.transport.getWorldState());
    });
    this.hubTabWarBtn.addEventListener('click', () => {
      this.setRunnerHubTab('war', this.transport.getWorldState());
    });
    const setWarSub = (sub: 'fire' | 'army' | 'defense') => {
      if (this.warSubTab === sub) return;
      this.warSubTab = sub;
      this.warArmedMissileKey = null;
      this.lastWarRoomSig = '';
      this.renderWarRoom(this.transport.getWorldState());
    };
    this.warSubTabFireBtn.addEventListener('click', () => setWarSub('fire'));
    this.warSubTabArmyBtn.addEventListener('click', () => setWarSub('army'));
    this.warSubTabDefenseBtn.addEventListener('click', () => setWarSub('defense'));
    this.hubTabSavesBtn.addEventListener('click', () => {
      this.setRunnerHubTab('saves', this.transport.getWorldState());
    });
    this.hubTabMilestonesBtn.addEventListener('click', () => {
      this.setRunnerHubTab('milestones', this.transport.getWorldState());
    });
    this.hubTabManualBtn.addEventListener('click', () => {
      this.setRunnerHubTab('manual', this.transport.getWorldState());
    });

    // Top-bar Guide button & Objective Tracker controls
    this.fieldManualBtnEl.addEventListener('click', () => {
      this.openGuideOrManual(this.transport.getWorldState());
    });
    document.getElementById('obj-btn-guide')!.addEventListener('click', () => {
      this.openGuideOrManual(this.transport.getWorldState());
    });
    this.objSkipBtnEl.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SKIP_ONBOARDING',
        playerId: this.transport.localPlayerId,
      });
      if (res.message) this.showToast(res.message);
      this.lastObjectiveSig = '';
    });
    this.objCollapseBtnEl.addEventListener('click', () => {
      this.objectiveCollapsed = !this.objectiveCollapsed;
      this.objectiveTrackerEl.classList.toggle('collapsed', this.objectiveCollapsed);
      this.objCollapseBtnEl.textContent = this.objectiveCollapsed ? '+' : '−';
    });

    // Slide-In Briefing Toast buttons
    document.getElementById('briefing-toast-open')!.addEventListener('click', () => {
      const st = this.transport.getWorldState();
      if (this.activeToastCardId) {
        this.openBriefingModal(this.activeToastCardId, st);
      } else {
        this.openGuideOrManual(st);
      }
    });
    document.getElementById('briefing-toast-dismiss')!.addEventListener('click', () => {
      if (this.activeToastCardId) {
        this.transport.sendCommand({
          type: 'ACK_TUTORIAL_CARD',
          playerId: this.transport.localPlayerId,
          cardId: this.activeToastCardId,
          markRead: false,
        });
        this.activeToastCardId = null;
        this.briefingToastEl.classList.add('hidden');
        this.lastBriefingSig = '';
      }
    });

    // Explanation Card Spotlight Modal buttons
    const closeSpotlight = () => {
      if (this.briefingOpenCardId) {
        this.transport.sendCommand({
          type: 'ACK_TUTORIAL_CARD',
          playerId: this.transport.localPlayerId,
          cardId: this.briefingOpenCardId,
          markRead: true,
        });
      }
      this.closeModals();
    };
    document.getElementById('briefing-modal-close')!.addEventListener('click', closeSpotlight);
    document.getElementById('briefing-modal-ack')!.addEventListener('click', closeSpotlight);
    document.getElementById('briefing-modal-open-manual')!.addEventListener('click', () => {
      const st = this.transport.getWorldState();
      const curCard = this.briefingOpenCardId;
      if (curCard) {
        this.selectedManualCardId = curCard;
        this.transport.sendCommand({
          type: 'ACK_TUTORIAL_CARD',
          playerId: this.transport.localPlayerId,
          cardId: curCard,
          markRead: true,
        });
      }
      this.closeModals();
      this.setRunnerHubTab('manual', st);
      this.toggleCraftModal(st);
    });

    // Milestones & Field Manual header controls
    this.milestonesToggleGatingBtn.addEventListener('click', () => {
      const st = this.transport.getWorldState();
      const nextUnlockAll = !st.progression.sandboxUnlockAll;
      const res = this.transport.sendCommand({
        type: 'SET_SANDBOX_UNLOCK_ALL',
        enabled: nextUnlockAll,
      });
      if (res.message) this.showToast(res.message);
      this.renderMilestonesHub(this.transport.getWorldState());
    });
    this.manualTogglePopupsBtn.addEventListener('click', () => {
      const st = this.transport.getWorldState();
      const cur = st.progression.tutorial?.popupsEnabled ?? !st.progression.sandboxUnlockAll;
      const res = this.transport.sendCommand({
        type: 'SET_TUTORIAL_POPUPS',
        playerId: this.transport.localPlayerId,
        enabled: !cur,
      });
      if (res.message) this.showToast(res.message);
      this.lastObjectiveSig = '';
      this.lastBriefingSig = '';
      this.renderFieldManualHub(this.transport.getWorldState());
    });
    document.getElementById('btn-manual-reset-hints')!.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'RESET_TUTORIAL_HINTS',
        playerId: this.transport.localPlayerId,
      });
      if (res.message) this.showToast(res.message);
      this.lastObjectiveSig = '';
      this.lastBriefingSig = '';
      this.renderFieldManualHub(this.transport.getWorldState());
    });

    document.getElementById('btn-save-quick')!.addEventListener('click', () => {
      this.saveBridge?.onQuickSave();
    });
    document.getElementById('btn-load-quick')!.addEventListener('click', () => {
      this.saveBridge?.onQuickLoad();
    });
    document.getElementById('btn-import-save')!.addEventListener('click', () => {
      this.savesImportFileInputEl.value = '';
      this.savesImportFileInputEl.click();
    });
    this.savesImportFileInputEl.addEventListener('change', () => {
      const file = this.savesImportFileInputEl.files?.[0];
      if (file) this.saveBridge?.onImportFile(file);
    });
    const submitNamedSave = () => {
      const val = this.savesSlotNameInputEl.value.trim();
      this.saveBridge?.onSaveNamed(val);
      this.savesSlotNameInputEl.value = '';
    };
    document.getElementById('btn-create-named-save')!.addEventListener('click', submitNamedSave);
    this.savesSlotNameInputEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitNamedSave();
      }
    });
    document.getElementById('btn-new-survival-run')!.addEventListener('click', () => {
      this.saveBridge?.onNewRun('survival');
    });
    document.getElementById('btn-new-sandbox-run')!.addEventListener('click', () => {
      this.saveBridge?.onNewRun('sandbox');
    });

    this.mapRenderer = new WorldMapRenderer(
      this.mapCanvasEl,
      this.worldMap,
      (info) => this.renderMapTooltip(info),
      (wp) => this.onMapWaypointChanged(wp),
      (unitIds, wx, wz) => {
        const res = this.transport.sendCommand({
          type: 'ORDER_UNITS',
          playerId: this.transport.localPlayerId,
          unitIds,
          targetX: wx,
          targetZ: wz,
        });
        if (res.ok) audioEngine.play('sfx_unit_select_order');
        if (res.message) this.showToast(res.message);
        this.lastMapSidebarSig = '';
        this.renderMapSidebar();
      },
      (selectedCount) => {
        if (selectedCount > 0) audioEngine.play('sfx_unit_select_order', { volume: 0.72, rate: 1.08 });
        this.updateMapSquadButtons(selectedCount);
        this.lastMapSidebarSig = '';
        this.renderMapSidebar();
      },
      (wx, wz) => {
        const res = this.transport.sendCommand({
          type: 'ORDER_ARTILLERY_STRIKE',
          playerId: this.transport.localPlayerId,
          targetX: wx,
          targetZ: wz,
          salvoCount: this.warArtySalvoCount,
        });
        if (res.ok) audioEngine.play('sfx_map_waypoint');
        if (res.message) this.showToast(res.message);
        this.lastMapSidebarSig = '';
        this.lastWarRoomSig = '';
        this.renderMapSidebar();
      },
      (artyMode) => {
        const artyBtn = document.getElementById('map-btn-arty-strike');
        if (artyBtn) {
          artyBtn.classList.toggle('active', artyMode);
        }
        this.updateMapSquadButtons();
      },
      (wx, wz, subTargets) => {
        const res = this.transport.sendCommand({
          type: 'LAUNCH_MISSILE',
          playerId: this.transport.localPlayerId,
          targetX: wx,
          targetZ: wz,
          subTargets,
        });
        if (res.message) this.showToast(res.message);
        if (res.ok) {
          audioEngine.play('sfx_map_waypoint');
          this.mapRenderer.setMissileTargetMode(false);
        }
        this.lastMapSidebarSig = '';
        this.lastWarRoomSig = '';
        this.renderMapSidebar();
      },
      (missileMode) => {
        const msBtn = document.getElementById('map-btn-missile-strike');
        if (msBtn) {
          msBtn.classList.toggle('active', missileMode);
        }
        this.updateMapSquadButtons();
      }
    );

    this.mapRenderer.setWarOrderCallbacks(
      (mode, wx, wz) => {
        const st = this.transport.getWorldState();
        if (mode === 'rally') {
          if (this.warPendingRallyTile) {
            const res = this.transport.sendCommand({
              type: 'SET_UNIT_RALLY',
              playerId: this.transport.localPlayerId,
              gx: this.warPendingRallyTile.gx,
              gz: this.warPendingRallyTile.gz,
              rallyX: wx,
              rallyZ: wz,
            });
            if (res.ok) audioEngine.play('sfx_map_waypoint');
            if (res.message) this.showToast(res.message);
            this.warPendingRallyTile = null;
          }
        } else {
          const unitIds = this.getWarTargetUnitIds(st);
          if (unitIds.length === 0) {
            this.showToast('No friendly combat units deployed yet — build a UF-01 Unit Fabricator Bay!');
          } else {
            const res = this.transport.sendCommand({
              type: 'ORDER_UNITS',
              playerId: this.transport.localPlayerId,
              unitIds,
              mode,
              targetX: wx,
              targetZ: wz,
              patrolRadius: mode === 'patrol' ? this.warPatrolRadiusM : undefined,
            });
            if (res.ok) audioEngine.play('sfx_unit_select_order');
            if (res.message) this.showToast(res.message);
          }
        }
        this.lastMapSidebarSig = '';
        this.lastWarRoomSig = '';
        this.renderControlsHelp();
        this.renderMapSidebar();
      },
      () => {
        this.renderControlsHelp();
      }
    );

    const victoryContinueBtn = document.getElementById('victory-continue-btn');
    if (victoryContinueBtn) {
      victoryContinueBtn.addEventListener('click', () => {
        this.victoryDismissed = true;
        document.getElementById('victory-modal')?.classList.add('hidden');
        this.onModalChange(this.isAnyModalOpen());
      });
    }

    // Compact Marathon Top-Bar Audio Mixer + Delegated UI Button Click Audio
    this.initAudioMixerUi();
    document.addEventListener(
      'click',
      (ev) => {
        const target = ev.target as HTMLElement | null;
        if (!target) return;
        const btn = target.closest('button, .hotbar-slot, .hand-eq-slot, .hub-tab-btn') as HTMLElement | null;
        if (!btn || btn.hasAttribute('disabled') || btn.classList.contains('recipe-action-btn')) return;
        audioEngine.play('sfx_ui_click');
      },
      { passive: true }
    );

    const boxSelectBtn = document.getElementById('map-btn-box-select');
    if (boxSelectBtn) {
      boxSelectBtn.addEventListener('click', () => {
        const next = !this.mapRenderer.boxSelectMode;
        this.mapRenderer.setBoxSelectMode(next);
        boxSelectBtn.classList.toggle('active', next);
        boxSelectBtn.textContent = next ? '☑ Box Select ON' : '☐ Box Select';
        this.showToast(next ? 'Box-Select Mode ON — Drag over friendly units, RMB to order' : 'Pan Mode ON (Shift+Drag to Box-Select)');
      });
    }
    const selectAllBtn = document.getElementById('map-btn-select-all');
    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', () => {
        const count = this.mapRenderer.selectAllFriendlyUnits();
        this.showToast(
          count > 0
            ? `Selected ${count} friendly unit${count === 1 ? '' : 's'} — Right-Click anywhere on the map to move/attack!`
            : 'No friendly combat units deployed yet — build a UF-01 Unit Fabricator Bay!'
        );
      });
    }
    const artyStrikeBtn = document.getElementById('map-btn-arty-strike');
    if (artyStrikeBtn) {
      artyStrikeBtn.addEventListener('click', () => {
        const next = !this.mapRenderer.artilleryTargetMode;
        this.mapRenderer.setArtilleryTargetMode(next);
        if (next && boxSelectBtn) {
          boxSelectBtn.classList.remove('active');
          boxSelectBtn.textContent = '☐ Box Select';
        }
        this.updateMapSquadButtons();
        this.showToast(
          next
            ? '🎯 Artillery Fire-Mission Mode ON — Left-Click inside an orange HT-155 range ring to fire a 3-round salvo (RMB to cancel)'
            : 'Artillery Fire-Mission Mode OFF'
        );
      });
    }
    const missileStrikeBtn = document.getElementById('map-btn-missile-strike');
    if (missileStrikeBtn) {
      missileStrikeBtn.addEventListener('click', () => {
        const next = !this.mapRenderer.missileTargetMode;
        this.mapRenderer.setMissileTargetMode(next);
        if (next && boxSelectBtn) {
          boxSelectBtn.classList.remove('active');
          boxSelectBtn.textContent = '☐ Box Select';
        }
        this.updateMapSquadButtons();
        this.showToast(
          next
            ? '🚀 Strategic Missile Targeting ON — Left-Click ANYWHERE on the map (auto-snaps to UESC HQ-07 / Rigs) to launch ICBM (RMB to cancel)'
            : 'Strategic Missile Targeting OFF'
        );
      });
    }

    const satViewMapBtn = document.getElementById('map-btn-sat-view');
    if (satViewMapBtn) {
      satViewMapBtn.addEventListener('click', () => {
        const st = this.transport.getWorldState();
        this.requestOpenSatelliteView(st, this.mapRenderer.centerX, this.mapRenderer.centerZ, {
          altitude: 120,
          initialMode: this.mapRenderer.artilleryTargetMode
            ? 'artillery'
            : this.mapRenderer.missileTargetMode
              ? 'missile'
              : 'scout',
        });
      });
    }

    document.getElementById('map-btn-zoom-in')!.addEventListener('click', () => {
      this.mapRenderer.zoomBy(1.3);
    });
    document.getElementById('map-btn-zoom-out')!.addEventListener('click', () => {
      this.mapRenderer.zoomBy(1 / 1.3);
    });
    document.getElementById('map-btn-center')!.addEventListener('click', () => {
      this.mapRenderer.centerOn(this.lastPlayerX, this.lastPlayerZ, Math.max(this.mapRenderer.zoom, 4.0));
    });
    document.getElementById('map-btn-reset')!.addEventListener('click', () => {
      this.mapRenderer.resetView();
    });

    document.getElementById('btn-switch-directory')!.addEventListener('click', () => {
      this.toggleDirectoryModal(this.transport.getWorldState());
    });
    document.getElementById('btn-switch-inventory')!.addEventListener('click', () => {
      this.toggleCraftModal(this.transport.getWorldState());
    });
    document.getElementById('btn-sort-inventory')!.addEventListener('click', () => {
      this.inventorySortMode = this.inventorySortMode === 'default' ? 'category' : 'default';
      this.lastCraftInvSig = '';
      this.renderCraftModal(this.transport.getWorldState());
      this.showToast(
        this.inventorySortMode === 'category' ? 'Inventory sorted by equipment & tier' : 'Inventory reset to default order'
      );
    });

    this.buildSearchEl.addEventListener('input', () => {
      this.buildSearchQuery = this.buildSearchEl.value.trim().toLowerCase();
      this.modalFocusIdx = 0;
      this.renderBuildCatalog(this.transport.getWorldState());
    });

    this.directorySearchEl.addEventListener('input', () => {
      this.directorySearchQuery = this.directorySearchEl.value.trim().toLowerCase();
      this.lastDirectorySig = '';
      this.renderDirectoryModal(this.transport.getWorldState());
    });

    // Dev Sandbox Director button, modal close & Tactical Map summon-location callback
    this.devToolsBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleDevDirector(this.transport.getWorldState());
    });
    document.getElementById('dev-director-close')!.addEventListener('click', () => {
      this.closeModals();
    });
    this.mapRenderer.setDevSummonCallbacks(
      (wx, wz) => {
        this.summonDevSquadAt(wx, wz);
      },
      (enabled) => {
        this.renderControlsHelp();
        if (!enabled) {
          this.showToast('Dev Unit Summon Targeting OFF');
        }
      }
    );

    this.initCompassTicks();
    this.renderMapLayerToggles();
    this.setInputMode('kbm');
  }

  private initCompassTicks(): void {
    this.compassTicksEl.innerHTML = '';
    this.compassTicks = [];
    const labels: Record<number, { text: string; cardinal?: boolean; north?: boolean }> = {
      0: { text: 'N', cardinal: true, north: true },
      45: { text: 'NE' },
      90: { text: 'E', cardinal: true },
      135: { text: 'SE' },
      180: { text: 'S', cardinal: true },
      225: { text: 'SW' },
      270: { text: 'W', cardinal: true },
      315: { text: 'NW' },
    };
    for (let deg = 0; deg < 360; deg += 15) {
      const info = labels[deg];
      const tick = document.createElement('div');
      tick.className = `compass-tick${info?.cardinal ? ' cardinal' : ''}${info?.north ? ' north' : ''}`;
      tick.innerHTML = `<div class="compass-tick-bar"></div>${info ? `<div class="compass-tick-label">${info.text}</div>` : ''}`;
      this.compassTicksEl.appendChild(tick);
      this.compassTicks.push({ deg, el: tick });
    }
  }

  /** Clears all active Telemetry Scanner pings from the top directional compass. */
  public clearScannerPings(): void {
    this.compassPingsEl.innerHTML = '';
    this.compassPingEntries = [];
    this.scanSweepRadiusM = null;
    this.scanSweepRevealed = 0;
  }

  /** Updates the live Telemetry Scanner expanding-wave status banner (pass null when sweep completes). */
  public setScanSweepStatus(radiusM: number | null, revealedCount: number): void {
    this.scanSweepRadiusM = radiusM;
    this.scanSweepRevealed = revealedCount;
  }

  /** Reveals a single resource deposit ping onto the top directional compass as the scan wave reaches it. */
  public addScannerPing(ping: CompassPing): void {
    const el = document.createElement('div');
    el.className = 'compass-ping just-revealed';
    el.innerHTML = `
      <div class="compass-ping-icon-wrap" style="border-color:${ping.color}">
        <img src="${getItemIcon(ping.resource)}" alt="${ping.name}" />
      </div>
      <span class="compass-ping-dist">0m</span>
    `;
    const distEl = el.querySelector<HTMLSpanElement>('.compass-ping-dist')!;
    this.compassPingsEl.appendChild(el);
    this.compassPingEntries.push({ ping, el, distEl });
  }

  /** Registers active Telemetry Scanner resource pings onto the top directional compass banner. */
  public setScannerPings(pings: CompassPing[]): void {
    this.clearScannerPings();
    for (const ping of pings) {
      this.addScannerPing(ping);
    }
  }

  /**
   * Updates the top directional compass tape, live Telemetry Scanner pings & Tactical Map Waypoint at 60 FPS.
   * `yaw = 0` faces North (-Z); turning right decreases `yaw` toward East (+X = 90°).
   */
  public updateCompass(playerX: number, playerZ: number, yaw: number, nowSec: number): void {
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this.lastPlayerYaw = yaw;

    const pxPerDeg = 3.2;
    const headingDeg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    const headingInt = Math.round(headingDeg) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dirLabel = dirs[Math.round(headingDeg / 45) % 8];
    const headingStr = `${dirLabel} • ${String(headingInt).padStart(3, '0')}°`;
    if (headingStr !== this.lastCompassHeadingStr) {
      this.lastCompassHeadingStr = headingStr;
      this.compassHeadingEl.textContent = headingStr;
    }

    // 1. Scroll cardinal / intercardinal / 15° ticks smoothly with camera yaw
    for (const t of this.compassTicks) {
      const delta = ((t.deg - headingDeg + 540) % 360) - 180;
      if (Math.abs(delta) > 84) {
        t.el.style.display = 'none';
      } else {
        t.el.style.display = '';
        t.el.style.transform = `translateX(calc(-50% + ${(delta * pxPerDeg).toFixed(1)}px))`;
      }
    }

    // 2. Update active Telemetry Scanner resource pings & detect when player faces a pinged material
    let bestAligned: { ping: CompassPing; dist: number; absDelta: number } | null = null;
    let maxRemainingSec = 0;

    for (let i = this.compassPingEntries.length - 1; i >= 0; i--) {
      const entry = this.compassPingEntries[i];
      const remaining = entry.ping.expiresAtSec - nowSec;
      if (remaining <= 0) {
        entry.el.remove();
        this.compassPingEntries.splice(i, 1);
        continue;
      }
      if (remaining > maxRemainingSec) maxRemainingSec = remaining;

      const dx = entry.ping.wx - playerX;
      const dz = entry.ping.wz - playerZ;
      const dist = Math.round(Math.hypot(dx, dz));
      const bearingDeg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      const delta = ((bearingDeg - headingDeg + 540) % 360) - 180;
      const absDelta = Math.abs(delta);

      const clampLimit = 66;
      const offAxis = absDelta > clampLimit;
      const clampedDelta = Math.max(-clampLimit, Math.min(clampLimit, delta));
      const aligned = absDelta <= 7.5;

      entry.el.style.transform = `translateX(calc(-50% + ${(clampedDelta * pxPerDeg).toFixed(1)}px))`;
      entry.el.classList.toggle('off-axis', offAxis);
      entry.el.classList.toggle('aligned', aligned);

      // Smooth fade-out in final 4 seconds of scan duration
      if (remaining < 4) {
        entry.el.style.opacity = String(Math.max(0.15, remaining / 4) * (offAxis ? 0.55 : 1));
      } else {
        entry.el.style.opacity = '';
      }

      const distLabel = offAxis ? (delta < 0 ? `◂${dist}m` : `${dist}m▸`) : `${dist}m`;
      if (entry.distEl.textContent !== distLabel) {
        entry.distEl.textContent = distLabel;
      }

      if (aligned && (!bestAligned || absDelta < bestAligned.absDelta)) {
        bestAligned = { ping: entry.ping, dist, absDelta };
      }
    }

    // 2b. Update active Tactical Map Waypoint pin on the compass
    const wp = this.worldMap.getWaypoint();
    let wpAligned: { wp: MapWaypoint; dist: number } | null = null;
    if (wp) {
      const dx = wp.wx - playerX;
      const dz = wp.wz - playerZ;
      const distExact = Math.hypot(dx, dz);
      if (distExact < 7.0 && !this.craftOpen) {
        this.worldMap.setWaypoint(null);
        this.lastMapSidebarSig = '';
        this.showToast(`◎ Arrived at waypoint: ${wp.label}`);
      } else {
        if (!this.compassWaypointEl) {
          const el = document.createElement('div');
          el.className = 'compass-waypoint-pin';
          el.innerHTML = `<div class="compass-waypoint-diamond"></div><span class="compass-waypoint-dist">0m</span>`;
          this.compassWaypointDistEl = el.querySelector<HTMLSpanElement>('.compass-waypoint-dist')!;
          this.compassWaypointLayerEl.appendChild(el);
          this.compassWaypointEl = el;
        }
        const dist = Math.round(distExact);
        const bearingDeg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
        const delta = ((bearingDeg - headingDeg + 540) % 360) - 180;
        const absDelta = Math.abs(delta);
        const clampLimit = 66;
        const offAxis = absDelta > clampLimit;
        const clampedDelta = Math.max(-clampLimit, Math.min(clampLimit, delta));
        const aligned = absDelta <= 8.0;

        this.compassWaypointEl.style.transform = `translate(calc(-50% + ${(clampedDelta * pxPerDeg).toFixed(1)}px), -50%)`;
        this.compassWaypointEl.classList.toggle('off-axis', offAxis);
        this.compassWaypointEl.classList.toggle('aligned', aligned);
        const distLabel = offAxis ? (delta < 0 ? `◂${dist}m` : `${dist}m▸`) : `${dist}m`;
        if (this.compassWaypointDistEl && this.compassWaypointDistEl.textContent !== distLabel) {
          this.compassWaypointDistEl.textContent = distLabel;
        }
        if (aligned) {
          wpAligned = { wp, dist };
        }
      }
    }
    if (!this.worldMap.getWaypoint() && this.compassWaypointEl) {
      this.compassWaypointEl.remove();
      this.compassWaypointEl = null;
      this.compassWaypointDistEl = null;
    }

    // 3. Render facing-alignment callout right beneath the compass needle
    let nextLockHtml = '';
    let isLocked = false;
    if (bestAligned) {
      isLocked = true;
      const p = bestAligned.ping;
      nextLockHtml = `<img src="${getItemIcon(p.resource)}" alt="${p.name}" /><span>◎ ${p.name} — ${bestAligned.dist}m (${p.purity.toUpperCase()})</span>`;
    } else if (wpAligned) {
      isLocked = true;
      const iconHtml = wpAligned.wp.resource
        ? `<img src="${getItemIcon(wpAligned.wp.resource)}" alt="${wpAligned.wp.label}" />`
        : '';
      nextLockHtml = `${iconHtml}<span>◎ PIN: ${wpAligned.wp.label} — ${wpAligned.dist}m</span>`;
    } else if (this.scanSweepRadiusM !== null) {
      const rInt = Math.round(this.scanSweepRadiusM);
      nextLockHtml = `<span>◎ TELEMETRY SWEEP — ${rInt}m • ${this.scanSweepRevealed} DEPOSIT${this.scanSweepRevealed === 1 ? '' : 'S'} DETECTED</span>`;
    } else if (this.compassPingEntries.length > 0) {
      nextLockHtml = `<span>SCAN ACTIVE • ${this.compassPingEntries.length} DEPOSITS ON COMPASS (${Math.ceil(maxRemainingSec)}s) — TURN TO ALIGN</span>`;
    }

    if (nextLockHtml !== this.lastCompassLockHtml) {
      this.lastCompassLockHtml = nextLockHtml;
      if (!nextLockHtml) {
        this.compassLockEl.className = 'compass-lock-callout hidden';
        this.compassLockEl.innerHTML = '';
      } else {
        this.compassLockEl.className = `compass-lock-callout${isLocked ? ' locked' : ''}`;
        this.compassLockEl.innerHTML = nextLockHtml;
      }
    }
  }

  public getInputMode(): InputMode {
    return this.inputMode;
  }

  public isBuildCatalogOpen(): boolean {
    return this.buildOpen;
  }

  public isCraftModalOpen(): boolean {
    return this.craftOpen;
  }

  public isMapViewOpen(): boolean {
    return this.craftOpen && this.activeHubTab === 'map';
  }

  public isCursorOverMapCanvas(clientX: number, clientY: number): boolean {
    return this.isMapViewOpen() && this.mapRenderer.isClientPointOverCanvas(clientX, clientY);
  }

  /**
   * Handles Xbox / standard controller input while Tactical Map view is active:
   * - RB: Zoom In (tap for crisp step or hold for smooth zoom toward cursor)
   * - LB: Zoom Out (tap for crisp step or hold for smooth zoom)
   * - X: Drop / toggle compass navigation pin at the virtual cursor's location on the map
   * - Y: Center map on Runner
   * - Right Stick: Smoothly pan the map while cursor is over the map viewport
   */
  public handleGamepadMapControls(
    dt: number,
    gp: GamepadFrameState,
    cursorX: number,
    cursorY: number,
    pulseCursor: () => void
  ): void {
    if (!this.isMapViewOpen()) return;

    // 1. Live hover tooltip tracking under the virtual gamepad cursor
    const overCanvas = this.mapRenderer.updateHoverFromClientPos(cursorX, cursorY);

    // 2. RB = Zoom In, LB = Zoom Out (supports both snappy single-tap and smooth continuous hold)
    if (gp.tabNextPressed) {
      this.mapZoomHoldTimer = 0;
      this.mapRenderer.zoomAtClientPos(1.26, cursorX, cursorY);
    } else if (gp.tabPrevPressed) {
      this.mapZoomHoldTimer = 0;
      this.mapRenderer.zoomAtClientPos(1 / 1.26, cursorX, cursorY);
    } else if (gp.rbHeld && !gp.lbHeld) {
      this.mapZoomHoldTimer += dt;
      if (this.mapZoomHoldTimer >= 0.22) {
        this.mapRenderer.zoomAtClientPos(Math.pow(2.4, dt), cursorX, cursorY);
      }
    } else if (gp.lbHeld && !gp.rbHeld) {
      this.mapZoomHoldTimer += dt;
      if (this.mapZoomHoldTimer >= 0.22) {
        this.mapRenderer.zoomAtClientPos(Math.pow(1 / 2.4, dt), cursorX, cursorY);
      }
    } else {
      this.mapZoomHoldTimer = 0;
    }

    // 3. X button = Drop or toggle compass pin at virtual cursor position on the map
    if (gp.rotatePressed) {
      if (this.mapRenderer.pinAtClientPos(cursorX, cursorY)) {
        pulseCursor();
        this.mapRenderer.updateHoverFromClientPos(cursorX, cursorY);
      }
    }

    // 4. Y button = Recenter map on Runner
    if (gp.inspectPressed) {
      this.mapRenderer.centerOn(this.lastPlayerX, this.lastPlayerZ, Math.max(this.mapRenderer.zoom, 3.6));
      pulseCursor();
    }

    // 5. Right Stick = Smooth pan when virtual cursor is over the map canvas
    if (overCanvas && (Math.abs(gp.lookX) > 0.04 || Math.abs(gp.lookY) > 0.04)) {
      const panSpeedPx = 560;
      this.mapRenderer.panByScreenDelta(gp.lookX * panSpeedPx * dt, -gp.lookY * panSpeedPx * dt);
    }
  }

  public getActiveHubTab(): RunnerHubTab {
    return this.activeHubTab;
  }

  public getActiveModalElement(): HTMLElement | null {
    if (this.briefingOpenCardId !== null) return this.briefingModal;
    if (this.buildOpen) return this.buildModal;
    if (this.inspectedTile) return this.inspectorModal;
    if (this.craftOpen) return this.craftModal;
    if (this.directoryOpen) return this.directoryModal;
    if (this.devDirectorOpen) return this.devDirectorModal;
    return null;
  }

  public isSearchFocused(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    return (
      el === this.buildSearchEl ||
      el === this.directorySearchEl ||
      el === this.savesSlotNameInputEl ||
      el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT'
    );
  }

  public openTrainConsistInspector(consistId: string, state: WorldState): boolean {
    this.selectedTrainConsistId = consistId;
    this.activeStationTab = 'schedule';
    const con = (state.trainConsists ?? []).find((c) => c.id === consistId);
    const segs = state.railSegments ?? [];
    const stations = Object.values(state.buildings).filter((b) => b.type === 'train_station');
    if (stations.length === 0) return false;
    let targetSt = stations[0];
    if (con && con.carOrder.length > 0) {
      const car = (state.trainCars ?? []).find((c) => c.id === con.carOrder[0]);
      if (car) {
        const connectedSegs = getConnectedRailSegmentIds(segs, car.railSegId);
        const connSt = stations.find((st) => {
          const stKey = tileKey(st.gx, st.gz);
          const stSeg = segs.find((s) => s.style === 'station' && s.stationKey === stKey);
          return Boolean(stSeg && connectedSegs.has(stSeg.id));
        });
        if (connSt) targetSt = connSt;
      }
    }
    this.openInspector(targetSt.gx, targetSt.gz, state);
    return true;
  }

  public setSaveBridge(bridge: SaveUiBridge): void {
    this.saveBridge = bridge;
    this.updateChannelBadge(this.transport.getWorldState());
    this.updateSavesCountBadge();
  }

  public updateChannelBadge(state: WorldState): void {
    const channel = this.saveBridge?.channel ?? 'dev';
    const mode = state.gameMode ?? (state.progression.sandboxUnlockAll ? 'sandbox' : 'survival');
    const commit = this.saveBridge?.buildCommit ?? 'dev-live';
    const label = `${channel === 'stable' ? 'STABLE' : 'DEV'} • ${mode === 'survival' ? 'SURVIVAL' : 'SANDBOX'}`;
    this.channelBadgeEl.textContent = label;
    this.channelBadgeEl.className = `badge channel-badge ${channel}`;
    this.channelBadgeEl.title =
      channel === 'stable'
        ? `Frozen Stable Playtest Build (${commit}) — Saves isolated on :5174`
        : `Live Dev Build (${commit}) — Immediate HMR updates on :5173`;
    this.savesChannelPillEl.textContent = label;
  }

  public updateSavesCountBadge(): void {
    const count = this.saveBridge ? this.saveBridge.listSlots().length : 0;
    this.hubSavesCountBadgeEl.textContent = String(count);
  }

  public resetAfterWorldLoad(state: WorldState): void {
    this.lastRocketLaunchSeq = state.progression.orbitalRocket?.launchSeq ?? 0;
    this.lastRocketPhase = state.progression.orbitalRocket?.phase ?? 'docked';
    this.lastCraftInvSig = '';
    this.lastInspectorSig = '';
    this.lastDirectorySig = '';
    this.lastMapSidebarSig = '';
    this.mapCenteredOnce = false;
    this.wasInToxicGas = false;
    this.wasInRadiation = false;
    this.updateChannelBadge(state);
    this.updateSavesCountBadge();
    if (this.craftOpen && this.activeHubTab === 'saves') {
      this.renderSavesPanel(state);
    }
  }

  public setInputMode(mode: InputMode): void {
    this.inputMode = mode;

    this.inputBadgeEl.textContent = mode === 'gamepad' ? 'XBOX CONTROLLER' : 'KB / MOUSE';
    this.inputBadgeEl.className = `badge input-badge ${mode}`;

    this.syncGuideInputLabels();
    this.lastObjectiveSig = '';
    this.lastBriefingSig = '';
    this.renderControlsHelp();
    this.renderHotbar(this.activeTool);
    this.renderHandEquipment(this.activeHandItem, this.activeTool);
    const curState = this.transport.getWorldState();
    this.updateGuidanceHud(curState);
    if (this.isAnyModalOpen()) {
      if (this.buildOpen) this.renderBuildCategories();
      if (this.briefingOpenCardId) this.openBriefingModal(this.briefingOpenCardId, curState);
      else if (this.craftOpen && this.activeHubTab === 'map') this.updateMapSquadButtons();
      else if (this.craftOpen && this.activeHubTab === 'war') {
        this.lastWarRoomSig = '';
        this.renderWarRoom(curState);
      } else if (this.craftOpen && this.activeHubTab === 'milestones') this.renderMilestonesHub(curState);
      else if (this.craftOpen && this.activeHubTab === 'manual') this.renderFieldManualHub(curState);
      this.applyModalFocus();
    }
  }

  private renderControlsHelp(): void {
    if (this.mapViewportHintEl) {
      if (this.mapRenderer?.warOrderTargetMode) {
        const m = this.mapRenderer.warOrderTargetMode;
        const label =
          m === 'patrol'
            ? `🛡 PATROL AREA (${this.mapRenderer.warOrderPatrolRadiusM}m)`
            : m === 'attack'
              ? '⚔ ATTACK-MOVE TARGET'
              : m === 'hold'
                ? '⚓ HOLD POSITION TARGET'
                : '🤖 UF-01 RALLY POINT';
        const color = m === 'patrol' ? '#15d4b6' : m === 'attack' ? '#f97316' : m === 'hold' ? '#38bdf8' : '#b8e617';
        this.mapViewportHintEl.innerHTML = `<strong style="color:${color}">${label}</strong> &nbsp;•&nbsp; <strong>LEFT-CLICK MAP</strong> Confirm Location &nbsp;•&nbsp; <strong>RIGHT-CLICK</strong> Cancel`;
      } else if (this.mapRenderer?.devSummonMode) {
        this.mapViewportHintEl.innerHTML = `<strong style="color:#ff4d6d">☠ DEV SUMMON MODE</strong> &nbsp;•&nbsp; <strong>LEFT-CLICK MAP</strong> Drop ${this.mapRenderer.devSummonLabel || 'UESC Squad'} &nbsp;•&nbsp; <strong>RIGHT-CLICK</strong> Cancel`;
      } else if (this.inputMode === 'gamepad') {
        this.mapViewportHintEl.innerHTML =
          '<span class="xb-shoulder">LS</span> Cursor &nbsp;•&nbsp; <span class="xb-shoulder">RS</span> Pan &nbsp;•&nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Zoom &nbsp;•&nbsp; <span class="xb-btn xb-x">X</span> Pin Location &nbsp;•&nbsp; <span class="xb-btn xb-y">Y</span> Center';
      } else {
        this.mapViewportHintEl.innerHTML =
          '<strong>DRAG</strong> Pan &nbsp;•&nbsp; <strong>SCROLL</strong> Zoom &nbsp;•&nbsp; <strong>CLICK</strong> Set Compass Pin &nbsp;•&nbsp; <strong>RMB</strong> Clear Pin';
      }
    }
    if (this.inputMode === 'gamepad') {
      if (this.briefingOpenCardId !== null) {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">D-Pad</span> Snap &nbsp; <span class="xb-btn xb-a">A</span>/<span class="xb-shoulder">RT</span> Equip Unit &nbsp; <span class="xb-btn xb-y">Y</span> Field Manual &nbsp; <span class="xb-btn xb-b">B</span> Continue</div>
        `;
      } else if (this.buildOpen) {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Move Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">D-Pad</span> Snap &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Category &nbsp; <span class="xb-btn xb-a">A</span>/<span class="xb-shoulder">RT</span> Select &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else if (this.craftOpen && this.activeHubTab === 'map') {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Cursor &nbsp; <span class="xb-shoulder">RS</span> Pan &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Zoom Out/In &nbsp; <span class="xb-btn xb-x">X</span> Pin Location &nbsp; <span class="xb-btn xb-y">Y</span> Center &nbsp; <span class="xb-shoulder">R3</span> Sat View &nbsp; <span class="xb-btn xb-a">A</span> Select &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else if (this.craftOpen && this.activeHubTab === 'war') {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Switch Tab &nbsp; <span class="xb-btn xb-x">X</span> Switch Section &nbsp; <span class="xb-shoulder">R3</span> Live Sat View &nbsp; <span class="xb-btn xb-a">A</span>/<span class="xb-shoulder">RT</span> Select &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else if (this.craftOpen && this.activeHubTab === 'milestones') {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Switch Tab &nbsp; <span class="xb-btn xb-x">X</span> Pin Milestone &nbsp; <span class="xb-btn xb-y">Y</span> Launch / Unlock &nbsp; <span class="xb-btn xb-a">A</span> Select &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else if (this.craftOpen && this.activeHubTab === 'manual') {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Switch Tab &nbsp; <span class="xb-btn xb-x">X</span> Next Category &nbsp; <span class="xb-btn xb-y">Y</span> Toggle Pop-Ups &nbsp; <span class="xb-btn xb-a">A</span> Select &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else if (this.craftOpen) {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Move Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Switch Tabs (01–06) &nbsp; <span class="xb-btn xb-a">A</span>/<span class="xb-shoulder">RT</span> Select &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else if (this.isAnyModalOpen()) {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-shoulder">LS</span> Move Cursor &nbsp; <span class="xb-shoulder">RS</span> Scroll &nbsp; <span class="xb-shoulder">D-Pad</span> Snap &nbsp; <span class="xb-btn xb-a">A</span>/<span class="xb-shoulder">RT</span> Click Slot / Craft &nbsp; <span class="xb-btn xb-b">B</span> Close</div>
        `;
      } else {
        this.controlsHelpEl.innerHTML = `
          <div><span class="xb-btn xb-b">B</span> Swap Weapon ↔ Build &nbsp; <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Cycle Bar &nbsp; <span class="xb-shoulder">D-Left</span> Weapons &nbsp; <span class="xb-shoulder">D-Right</span> Build &nbsp; <span class="xb-shoulder">D-Dn</span> Dismantle &nbsp; <span class="xb-shoulder">R3</span> Scan</div>
          <div><span class="xb-shoulder">RT</span> Use / Place &nbsp; <span class="xb-shoulder">HOLD LT</span> Dismantle &nbsp; <span class="xb-btn xb-x">X</span> Rotate / Reload &nbsp; <span class="xb-btn xb-y">Y</span> Inspect &nbsp; <span class="xb-shoulder">View</span> Build Menu &nbsp; <span class="xb-shoulder">Menu</span> Terminal &nbsp; <span class="xb-shoulder">D-Up</span> Guide (Hold: Dismiss)</div>
        `;
      }
    } else {
      this.controlsHelpEl.innerHTML = `
        <div><kbd>B</kbd> Swap Weapon ↔ Build &nbsp; <kbd>Scroll</kbd>/<kbd>Z</kbd> Swap Handheld &nbsp; <kbd>V</kbd> Scan &nbsp; <kbd>Q</kbd> Build Menu &nbsp; <kbd>F</kbd> Dismantle &nbsp; <kbd>Tab</kbd>/<kbd>I</kbd> Terminal &nbsp; <kbd>H</kbd> Guide &nbsp; <kbd>C</kbd> Directory</div>
        <div><kbd>1-8</kbd> Build Hotbar (<kbd>1</kbd> Cable) &nbsp; <kbd>LMB</kbd> Use / Place &nbsp; <kbd>R</kbd> Rotate / Reload &nbsp; <kbd>E</kbd> Inspect &nbsp; <kbd>ESC</kbd>/<kbd>RMB</kbd> Exit Build Gun</div>
      `;
    }
  }

  /** Syncs the Marathon Thruster Pack burst fuel bar & active propellant readout (visible when equipped in BACK slot). */
  public updateJetpackHud(jp: JetpackStepOutput): void {
    if (jp.status === 'unequipped') {
      this.jetpackHudEl.classList.add('hidden');
      return;
    }
    this.jetpackHudEl.classList.remove('hidden');

    const pct = Math.max(0, Math.min(100, Math.round(jp.charge * 100)));
    const fuelColor = jp.activeFuel?.color ?? '#f59e0b';
    this.jetpackFillEl.style.width = `${pct}%`;
    this.jetpackFillEl.style.background = jp.status === 'no_fuel' ? '#e62e4d' : fuelColor;

    this.jetpackHudEl.classList.toggle('thrusting', jp.status === 'thrusting');
    this.jetpackHudEl.classList.toggle('recharging', jp.status === 'recharging');
    this.jetpackHudEl.classList.toggle('empty', jp.status === 'no_fuel' || jp.status === 'empty_air');
    if (jp.status === 'thrusting' || jp.status === 'ready') {
      this.jetpackHudEl.style.borderLeftColor = fuelColor;
    } else {
      this.jetpackHudEl.style.borderLeftColor = '';
    }

    const statusLabel =
      jp.status === 'thrusting'
        ? `THRUST ▲ ${pct}%`
        : jp.status === 'recharging'
          ? `RECHARGE ↻ ${pct}%`
          : jp.status === 'empty_air'
            ? 'LAND TO RECHARGE'
            : jp.status === 'no_fuel'
              ? 'NO FUEL'
              : `READY ${pct}%`;
    this.jetpackStatusEl.textContent = statusLabel;

    if (jp.activeFuel) {
      this.jetpackFuelEl.textContent = `${jp.activeFuel.shortName} ×${jp.fuelCount}`;
    } else {
      this.jetpackFuelEl.textContent = 'NEED FUEL';
    }
  }

  /** Syncs the Kinetic Striders boosted-jump charge & cooldown gauge (visible when equipped in LEGS slot). */
  public updateStridersHud(st: StridersStepOutput): void {
    if (st.status === 'unequipped') {
      this.stridersHudEl.classList.add('hidden');
      return;
    }
    this.stridersHudEl.classList.remove('hidden');

    const pct = Math.max(0, Math.min(100, Math.round(st.charge * 100)));
    const isRecharging = st.status === 'recharging';
    this.stridersFillEl.style.width = `${pct}%`;
    this.stridersFillEl.style.background = isRecharging ? '#38bdf8' : '#d946ef';

    this.stridersHudEl.classList.toggle('ready', !isRecharging);
    this.stridersHudEl.classList.toggle('recharging', isRecharging);
    this.stridersHudEl.classList.toggle('boost-flash', st.didBoostJump || st.charge < 0.14);

    if (isRecharging) {
      this.stridersStatusEl.textContent = `RECHARGE ${st.cooldownRemaining.toFixed(1)}S`;
      this.stridersSubEl.textContent = 'NORMAL JUMP';
    } else {
      this.stridersStatusEl.textContent = 'READY 100%';
      this.stridersSubEl.textContent = 'POWER LEAP';
    }
  }

  public setDevCrosshairProvider(fn: () => { x: number; z: number }): void {
    this.devCrosshairPosProvider = fn;
  }

  public setSatelliteBridge(bridge: {
    isOpen: () => boolean;
    open: (x: number, z: number, opts?: { altitude?: number; initialMode?: SatelliteToolMode }) => void;
    close: () => void;
  }): void {
    this.satelliteBridge = bridge;
  }

  public getWarTargetUnitIdsForExternal(state: WorldState): string[] {
    return this.getWarTargetUnitIds(state);
  }

  public getWarArtySalvoCount(): number {
    return this.warArtySalvoCount;
  }

  public setWarArtySalvoCount(count: number): void {
    this.warArtySalvoCount = Math.max(1, Math.min(10, Math.floor(count)));
    this.lastWarRoomSig = '';
  }

  public notifyWarStateChanged(): void {
    this.lastWarRoomSig = '';
    this.lastMapSidebarSig = '';
  }

  public centerMapOn(wx: number, wz: number, zoom = 2.2): void {
    this.mapRenderer.centerOn(wx, wz, zoom);
  }

  public requestOpenSatelliteView(
    state: WorldState,
    targetX: number,
    targetZ: number,
    opts?: { altitude?: number; initialMode?: SatelliteToolMode }
  ): void {
    if (!isSatelliteReconUnlocked(state)) {
      this.showToast('🔒 SAT-07 Orbital Recon Satellite requires Tier 7 Milestone T7-SAT (Orbital Recon Satellite Uplink)');
      this.selectedMilestoneId = SATELLITE_RECON_MILESTONE_ID;
      if (!this.craftOpen) {
        this.toggleCraftModal(state);
      }
      this.setRunnerHubTab('milestones', state);
      return;
    }
    if (!this.satelliteBridge) return;
    if (this.isAnyModalOpen() && !this.satelliteBridge.isOpen()) {
      this.closeModals();
    }
    this.satelliteBridge.open(targetX, targetZ, opts);
    this.onModalChange(true);
  }

  public isAnyModalOpen(): boolean {
    return (
      this.briefingOpenCardId !== null ||
      this.inspectedTile !== null ||
      this.craftOpen ||
      this.directoryOpen ||
      this.buildOpen ||
      this.devDirectorOpen ||
      Boolean(this.satelliteBridge?.isOpen())
    );
  }

  public closeModals(): void {
    if (this.satelliteBridge?.isOpen()) {
      this.satelliteBridge.close();
    }
    this.briefingOpenCardId = null;
    this.inspectedTile = null;
    this.briefingOpenCardId = null;
    this.briefingModal.classList.add('hidden');
    this.craftOpen = false;
    this.directoryOpen = false;
    this.buildOpen = false;
    this.devDirectorOpen = false;
    this.modalFocusIdx = 0;
    this.buildSearchEl.blur();
    this.directorySearchEl.blur();
    this.briefingModal.classList.add('hidden');
    this.buildModal.classList.add('hidden');
    this.inspectorModal.classList.add('hidden');
    this.craftModal.classList.add('hidden');
    this.directoryModal.classList.add('hidden');
    this.devDirectorModal.classList.add('hidden');
    if (this.mapRenderer?.devSummonMode) {
      this.mapRenderer.setDevSummonMode(false);
    }
    this.renderControlsHelp();
    this.onModalChange(false);
  }

  public toggleDevDirector(state: WorldState): void {
    if (state.gameMode !== 'sandbox') {
      this.showToast('Dev Sandbox Director is only available in DEV • SANDBOX mode');
      return;
    }
    if (this.devDirectorOpen) {
      this.closeModals();
    } else {
      this.inspectedTile = null;
      this.craftOpen = false;
      this.directoryOpen = false;
      this.buildOpen = false;
      this.modalFocusIdx = 0;
      this.inspectorModal.classList.add('hidden');
      this.craftModal.classList.add('hidden');
      this.directoryModal.classList.add('hidden');
      this.buildModal.classList.add('hidden');
      this.devDirectorOpen = true;
      this.devDirectorModal.classList.remove('hidden');
      this.renderControlsHelp();
      this.onModalChange(true);
      this.renderDevDirectorModal(state);
    }
  }

  public toggleBuildCatalog(state: WorldState): void {
    if (this.buildOpen) {
      this.closeModals();
    } else {
      this.inspectedTile = null;
      this.craftOpen = false;
      this.directoryOpen = false;
      this.devDirectorOpen = false;
      this.modalFocusIdx = 0;
      this.inspectorModal.classList.add('hidden');
      this.craftModal.classList.add('hidden');
      this.directoryModal.classList.add('hidden');
      this.devDirectorModal.classList.add('hidden');
      this.buildOpen = true;
      this.buildModal.classList.remove('hidden');
      this.renderControlsHelp();
      this.onModalChange(true);
      this.renderBuildCatalog(state);
    }
  }

  public cycleBuildCategory(delta: -1 | 1, state: WorldState): void {
    if (!this.buildOpen) return;
    const idx = BUILDING_CATEGORIES.findIndex((c) => c.id === this.buildCategory);
    const next = (idx + delta + BUILDING_CATEGORIES.length) % BUILDING_CATEGORIES.length;
    this.buildCategory = BUILDING_CATEGORIES[next].id;
    this.modalFocusIdx = 0;
    this.renderBuildCatalog(state);
  }

  public toggleCraftModal(state: WorldState): void {
    if (this.craftOpen) {
      this.closeModals();
    } else {
      this.inspectedTile = null;
      this.buildOpen = false;
      this.directoryOpen = false;
      this.devDirectorOpen = false;
      this.modalFocusIdx = 0;
      this.inspectorModal.classList.add('hidden');
      this.buildModal.classList.add('hidden');
      this.directoryModal.classList.add('hidden');
      this.devDirectorModal.classList.add('hidden');
      this.craftOpen = true;
      this.lastCraftInvSig = '';
      this.lastMapSidebarSig = '';
      this.craftModal.classList.remove('hidden');
      this.applyHubTab(state);
      this.renderControlsHelp();
      this.onModalChange(true);
    }
  }

  /** Switches between Inventory & Tactical Map inside the unified Runner Terminal modal (remembered across toggles). */
  public setRunnerHubTab(tab: RunnerHubTab, state: WorldState): void {
    if (this.activeHubTab === tab && this.craftOpen) return;
    this.activeHubTab = tab;
    this.lastCraftInvSig = '';
    this.lastMapSidebarSig = '';
    this.lastWarRoomSig = '';
    if (tab !== 'war') this.warArmedMissileKey = null;
    if (this.craftOpen) {
      this.applyHubTab(state);
    }
  }

  public cycleRunnerHubTab(state: WorldState, delta: -1 | 1 = 1): void {
    if (!this.craftOpen) return;
    const order: RunnerHubTab[] = ['inventory', 'map', 'war', 'saves', 'milestones', 'manual'];
    const idx = order.indexOf(this.activeHubTab);
    this.setRunnerHubTab(order[(idx + delta + order.length) % order.length], state);
  }

  private applyHubTab(state: WorldState): void {
    const isInv = this.activeHubTab === 'inventory';
    const isMap = this.activeHubTab === 'map';
    const isWar = this.activeHubTab === 'war';
    const isSaves = this.activeHubTab === 'saves';
    const isMilestones = this.activeHubTab === 'milestones';
    const isManual = this.activeHubTab === 'manual';

    this.hubTabInventoryBtn.classList.toggle('active', isInv);
    this.hubTabInventoryBtn.setAttribute('aria-selected', String(isInv));
    this.hubTabMapBtn.classList.toggle('active', isMap);
    this.hubTabMapBtn.setAttribute('aria-selected', String(isMap));
    this.hubTabWarBtn.classList.toggle('active', isWar);
    this.hubTabWarBtn.setAttribute('aria-selected', String(isWar));
    this.hubTabSavesBtn.classList.toggle('active', isSaves);
    this.hubTabSavesBtn.setAttribute('aria-selected', String(isSaves));
    this.hubTabMilestonesBtn.classList.toggle('active', isMilestones);
    this.hubTabMilestonesBtn.setAttribute('aria-selected', String(isMilestones));
    this.hubTabManualBtn.classList.toggle('active', isManual);
    this.hubTabManualBtn.setAttribute('aria-selected', String(isManual));

    this.hubViewInventoryEl.classList.toggle('hidden', !isInv);
    this.hubViewMapEl.classList.toggle('hidden', !isMap);
    this.hubViewWarEl.classList.toggle('hidden', !isWar);
    this.hubViewSavesEl.classList.toggle('hidden', !isSaves);
    this.hubViewMilestonesEl.classList.toggle('hidden', !isMilestones);
    this.hubViewManualEl.classList.toggle('hidden', !isManual);
    this.mapHoverTooltipEl.classList.add('hidden');

    const pct = Math.round(this.worldMap.getExploredRatio() * 100);
    this.hubMapExploredBadgeEl.textContent = `${pct}%`;
    this.updateSavesCountBadge();
    this.updateTerminalProgressBadges(state);

    if (isMap) {
      if (!this.mapCenteredOnce) {
        this.mapCenteredOnce = true;
        this.mapRenderer.centerOn(this.lastPlayerX, this.lastPlayerZ, 3.4);
      }
      this.renderMapSidebar();
      this.updateMapLive(state, this.lastPlayerX, this.lastPlayerZ, this.lastPlayerYaw, performance.now() / 1000);
    } else if (isWar) {
      this.lastWarRoomSig = '';
      this.renderWarRoom(state);
    } else if (isSaves) {
      this.renderSavesPanel(state);
    } else if (isMilestones) {
      this.renderMilestonesHub(state);
    } else if (isManual) {
      this.renderFieldManualHub(state);
    } else {
      this.renderCraftModal(state);
    }
    this.renderControlsHelp();
  }

  public renderSavesPanel(state: WorldState): void {
    if (!this.saveBridge) return;
    const bridge = this.saveBridge;
    const slots = bridge.listSlots();
    const kb = Math.round(bridge.getStorageBytes() / 1024);
    const mode = state.gameMode ?? (state.progression.sandboxUnlockAll ? 'sandbox' : 'survival');

    this.updateChannelBadge(state);
    this.updateSavesCountBadge();
    this.savesStorageMetaEl.textContent = `${slots.length} SLOT${slots.length === 1 ? '' : 'S'} • ${kb} KB`;

    const commitDisplay = bridge.buildCommit || 'dev-live';
    const buildTimeStr = bridge.buildTime
      ? new Date(bridge.buildTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : 'Live HMR';

    this.savesSessionSummaryEl.innerHTML = `
      <div class="saves-kv">
        <div class="saves-kv-label">Channel</div>
        <div class="saves-kv-val" style="color:${bridge.channel === 'stable' ? '#b8e617' : '#f97316'}">${bridge.channel.toUpperCase()} (${bridge.channel === 'stable' ? ':5174' : ':5173'})</div>
      </div>
      <div class="saves-kv">
        <div class="saves-kv-label">Active Run Mode</div>
        <div class="saves-kv-val">${mode === 'survival' ? 'SURVIVAL (LIMITED)' : 'SANDBOX (DEV)'}</div>
      </div>
      <div class="saves-kv">
        <div class="saves-kv-label">Build Snapshot</div>
        <div class="saves-kv-val">${commitDisplay} • ${buildTimeStr}</div>
      </div>
      <div class="saves-kv">
        <div class="saves-kv-label">Session Playtime</div>
        <div class="saves-kv-val">${formatPlaytime(bridge.getPlaytimeSec())} • P${state.progression.orbitalPhase}</div>
      </div>
    `;

    this.savesChannelGuideEl.innerHTML =
      bridge.channel === 'stable'
        ? `<strong>STABLE PLAYTEST (:5174)</strong><br/>Frozen Survival build with isolated save states &amp; 2-min auto-save. Your saves auto-resume on launch and auto-migrate when you push updates from Dev.<br/><br/>To pull latest Dev updates into Stable:<br/><code>npm.cmd run promote:stable</code>`
        : `<strong>LIVE DEV SANDBOX (:5173)</strong><br/>Immediate HMR updates &amp; unlock-all Sandbox testing. Saves here are isolated from your Stable Survival runs.<br/><br/>When ready to push Dev updates to Stable (:5174):<br/><code>npm.cmd run promote:stable</code>`;

    this.savesSlotListEl.innerHTML = '';
    if (slots.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'saves-empty';
      empty.textContent = 'No save states yet. Press [F6] for Quick Save or create a named slot above.';
      this.savesSlotListEl.appendChild(empty);
      return;
    }

    for (const slot of slots) {
      const row = document.createElement('div');
      row.className = `save-slot-row${slot.isAutoSave ? ' autosave' : slot.isQuickSave ? ' quicksave' : ''}`;

      const info = document.createElement('div');
      info.className = 'save-slot-info';

      const savedDate = slot.savedAtIso
        ? new Date(slot.savedAtIso).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '—';

      const pills: string[] = [];
      if (slot.isAutoSave) pills.push('<span class="save-pill auto">AUTO</span>');
      if (slot.isQuickSave) pills.push('<span class="save-pill auto">QUICK</span>');
      pills.push(
        `<span class="save-pill ${slot.gameMode}">${slot.gameMode === 'survival' ? 'SURVIVAL' : 'SANDBOX'}</span>`
      );

      info.innerHTML = `
        <div class="save-slot-title-line">
          <span class="save-slot-name"></span>
          ${pills.join('')}
        </div>
        <div class="save-slot-stats">
          DCON-P${slot.orbitalPhase} • ${slot.buildingCount} Bldgs • ${slot.exploredPct}% Recon • ${formatPlaytime(slot.playtimeSec)} • ${savedDate} • ${slot.buildCommit}
        </div>
      `;
      info.querySelector('.save-slot-name')!.textContent = slot.name;

      const actions = document.createElement('div');
      actions.className = 'save-slot-actions';

      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn primary';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => bridge.onLoadSlot(slot.id));

      const overwriteBtn = document.createElement('button');
      overwriteBtn.className = 'btn secondary';
      overwriteBtn.textContent = 'Save';
      overwriteBtn.title = 'Overwrite this slot with current world state';
      overwriteBtn.addEventListener('click', () => bridge.onOverwriteSlot(slot.id));

      const exportBtn = document.createElement('button');
      exportBtn.className = 'btn secondary';
      exportBtn.textContent = 'JSON';
      exportBtn.title = 'Download .forgegrid.json backup file';
      exportBtn.addEventListener('click', () => bridge.onExportSlot(slot.id));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn danger';
      delBtn.textContent = 'Del';
      delBtn.title = 'Delete this save slot';
      delBtn.addEventListener('click', () => bridge.onDeleteSlot(slot.id));

      actions.append(loadBtn, overwriteBtn, exportBtn, delBtn);
      row.append(info, actions);
      this.savesSlotListEl.appendChild(row);
    }
  }

  /** Renders live 60 FPS Tactical Map canvas, scan wave animations, and Runner telemetry strip while map view is open. */
  public updateMapLive(
    state: WorldState,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    nowSec: number
  ): void {
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this.lastPlayerYaw = playerYaw;
    if (!this.craftOpen || this.activeHubTab !== 'map') return;

    this.mapRenderer.render(state, playerX, playerZ, playerYaw, nowSec);

    const biome = getBiomeAt(playerX, playerZ);
    const elev = getTerrainHeight(playerX, playerZ);
    const pct = Math.round(this.worldMap.getExploredRatio() * 100);
    this.hubMapExploredBadgeEl.textContent = `${pct}%`;
    this.mapHudBiomeEl.textContent = BIOME_MAP_META[biome].name.toUpperCase();
    this.mapHudCoordsEl.textContent = `X ${Math.round(playerX)} • Z ${Math.round(playerZ)} • ELEV ${elev.toFixed(0)}m`;
    this.mapHudExploredEl.textContent = `RECON ${pct}%`;
  }

  private initAudioMixerUi(): void {
    const btn = document.getElementById('audio-mixer-btn');
    const pop = document.getElementById('audio-popover');
    const muteBtn = document.getElementById('audio-mute-toggle');
    const masterEl = document.getElementById('vol-master') as HTMLInputElement | null;
    const masterVal = document.getElementById('vol-master-val');
    const busConfigs: Array<{ bus: AudioBus; inputId: string; valId: string }> = [
      { bus: 'sfx', inputId: 'vol-sfx', valId: 'vol-sfx-val' },
      { bus: 'machines', inputId: 'vol-machines', valId: 'vol-machines-val' },
      { bus: 'ambience', inputId: 'vol-ambience', valId: 'vol-ambience-val' },
      { bus: 'ui', inputId: 'vol-ui', valId: 'vol-ui-val' },
    ];

    const syncUi = () => {
      const s = audioEngine.getSettings();
      const masterPct = Math.round(s.master * 100);
      if (btn) {
        btn.textContent = s.muted ? '🔇 MUTE' : `🔊 ${masterPct}%`;
        btn.classList.toggle('muted', s.muted);
      }
      if (muteBtn) {
        muteBtn.textContent = s.muted ? 'UNMUTE [M]' : 'MUTE [M]';
        muteBtn.classList.toggle('muted', s.muted);
      }
      if (masterEl) masterEl.value = String(masterPct);
      if (masterVal) masterVal.textContent = `${masterPct}%`;
      for (const cfg of busConfigs) {
        const pct = Math.round(s[cfg.bus] * 100);
        const inp = document.getElementById(cfg.inputId) as HTMLInputElement | null;
        const val = document.getElementById(cfg.valId);
        if (inp) inp.value = String(pct);
        if (val) val.textContent = `${pct}%`;
      }
    };

    syncUi();
    audioEngine.onSettingsChange(syncUi);

    if (btn && pop) {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        audioEngine.unlock();
        pop.classList.toggle('hidden');
      });
      pop.addEventListener('click', (ev) => ev.stopPropagation());
      document.addEventListener('click', (ev) => {
        if (pop.classList.contains('hidden')) return;
        const t = ev.target as Node | null;
        if (t && !pop.contains(t) && t !== btn) {
          pop.classList.add('hidden');
        }
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        audioEngine.unlock();
        audioEngine.toggleMute();
      });
    }
    if (masterEl) {
      masterEl.addEventListener('input', () => {
        audioEngine.unlock();
        audioEngine.setMasterVolume(Number(masterEl.value) / 100);
      });
    }
    for (const cfg of busConfigs) {
      const inp = document.getElementById(cfg.inputId) as HTMLInputElement | null;
      if (inp) {
        inp.addEventListener('input', () => {
          audioEngine.unlock();
          audioEngine.setBusVolume(cfg.bus, Number(inp.value) / 100);
        });
      }
    }
  }

  private onMapWaypointChanged(wp: MapWaypoint | null): void {
    audioEngine.play('sfx_map_waypoint');
    this.lastMapSidebarSig = '';
    this.renderMapSidebar();
    if (wp) {
      const dist = Math.round(Math.hypot(wp.wx - this.lastPlayerX, wp.wz - this.lastPlayerZ));
      const { cardinal } = formatCompassBearing(wp.wx - this.lastPlayerX, wp.wz - this.lastPlayerZ);
      this.showToast(`◎ Waypoint set: ${wp.label} (${dist}m ${cardinal})`);
    } else {
      this.showToast('Waypoint cleared');
    }
  }

  private renderMapTooltip(info: MapHoverInfo | null): void {
    if (!info || !this.craftOpen || this.activeHubTab !== 'map') {
      this.mapHoverTooltipEl.classList.add('hidden');
      return;
    }

    this.mapHoverTooltipEl.classList.remove('hidden');
    this.mapHoverTooltipEl.style.borderLeftColor = info.accentColor;

    const iconHtml = info.iconUrl ? `<img src="${info.iconUrl}" alt="" />` : '';
    this.mapHoverTooltipEl.innerHTML = `
      <div class="map-tip-head">${iconHtml}<span class="map-tip-title">${info.title}</span></div>
      <div class="map-tip-sub">${info.subtitle}</div>
      <div class="map-tip-detail">${info.detail}</div>
    `;

    const wrapRect = this.mapCanvasEl.getBoundingClientRect();
    const tipW = 240;
    const tipH = 74;
    let left = info.screenX + 16;
    let top = info.screenY - 12;
    if (left + tipW > wrapRect.width - 8) left = Math.max(8, info.screenX - tipW - 14);
    if (top + tipH > wrapRect.height - 8) top = Math.max(8, wrapRect.height - tipH - 8);
    if (top < 8) top = 8;

    this.mapHoverTooltipEl.style.left = `${Math.round(left)}px`;
    this.mapHoverTooltipEl.style.top = `${Math.round(top)}px`;
  }

  private renderMapLayerToggles(): void {
    const defs: Array<{ key: keyof MapLayerVisibility; label: string }> = [
      { key: 'resources', label: 'Resources' },
      { key: 'factory', label: 'Factory' },
      { key: 'outposts', label: 'Outposts' },
      { key: 'contours', label: 'Contours' },
    ];
    this.mapLayerTogglesEl.innerHTML = '';
    for (const def of defs) {
      const btn = document.createElement('button');
      const active = this.mapRenderer.layers[def.key];
      btn.className = `map-layer-btn${active ? ' active' : ''}`;
      btn.textContent = `${active ? '● ' : '○ '}${def.label}`;
      btn.addEventListener('click', () => {
        this.mapRenderer.layers[def.key] = !this.mapRenderer.layers[def.key];
        this.renderMapLayerToggles();
        this.updateMapLive(
          this.transport.getWorldState(),
          this.lastPlayerX,
          this.lastPlayerZ,
          this.lastPlayerYaw,
          performance.now() / 1000
        );
      });
      this.mapLayerTogglesEl.appendChild(btn);
    }
  }

  private updateMapSquadButtons(selectedCount?: number): void {
    const state = this.transport.getWorldState();
    const totalAllies = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'player').length;
    const sel = selectedCount ?? this.mapRenderer.selectedUnitIds.size;
    const btn = document.getElementById('map-btn-select-all');
    if (btn) {
      btn.textContent = sel > 0 ? `★ Selected ${sel}/${totalAllies}` : `★ Select All (${totalAllies})`;
      btn.classList.toggle('active', sel > 0);
    }
    const artyBtn = document.getElementById('map-btn-arty-strike');
    if (artyBtn) {
      const readyBatteries = getActiveArtilleryBatteries(state, 'player').filter(
        (bat) => bat.building.powerStatus === 'powered' && getActiveArtilleryShellProfile(bat.building) !== null
      ).length;
      artyBtn.textContent = this.mapRenderer.artilleryTargetMode
        ? `🎯 FIRE MISSION (${readyBatteries})`
        : `🎯 Artillery (${readyBatteries})`;
      artyBtn.classList.toggle('active', this.mapRenderer.artilleryTargetMode);
    }
    const missileBtn = document.getElementById('map-btn-missile-strike');
    if (missileBtn) {
      const readySilos = getActiveMissileSilos(state, 'player').filter((s) => s.ready).length;
      missileBtn.textContent = this.mapRenderer.missileTargetMode
        ? `🚀 LAUNCH READY (${readySilos})`
        : `🚀 Missile (${readySilos})`;
      missileBtn.classList.toggle('active', this.mapRenderer.missileTargetMode);
    }
    const satBtn = document.getElementById('map-btn-sat-view');
    if (satBtn) {
      const satUnlocked = isSatelliteReconUnlocked(state);
      const keyTag = this.inputMode === 'gamepad' ? 'R3' : 'O';
      satBtn.textContent = satUnlocked ? `🛰 Sat View [${keyTag}]` : '🔒 Sat View [T7]';
      satBtn.classList.toggle('locked', !satUnlocked);
    }
  }

  private renderMapSidebar(): void {
    const scanned = this.worldMap.getScannedNodes();
    const wp = this.worldMap.getWaypoint();
    const discoveredBiomes = this.worldMap.getDiscoveredBiomes();
    const pxGrid = Math.round(this.lastPlayerX / 4);
    const pzGrid = Math.round(this.lastPlayerZ / 4);
    const state = this.transport.getWorldState();
    const war = state.warState;
    const assets = countUescAssets(state);
    const relay = getUescRelayEfficiency(state);
    const friendlyCount = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'player').length;
    const playerNodes = Object.values(state.buildings).filter(
      (b) => (b.teamId ?? 'player') === 'player' && (isMinerType(b.type) || b.type === 'fluid_extractor' || b.type === 'well_pressurizer')
    ).length;
    const armedSilos = getActiveMissileSilos(state, 'player').filter((s) => s.ready).length;
    const selectedUnits = this.mapRenderer.selectedUnitIds.size;
    this.updateMapSquadButtons(selectedUnits);
    const raidSecBucket = war ? Math.floor(war.nextRaidInSec / 5) : 0;
    const extractBucket = Math.round((assets.extractionPerMin ?? 0) / 10);
    const sig = `${this.worldMap.fogVersion}|${scanned.length}|${scanned.map((n) => `${n.id}:${n.scanCount}`).join(',')}|${wp ? `${wp.wx},${wp.wz},${wp.label}` : 'none'}|${discoveredBiomes.join(',')}|${pxGrid},${pzGrid}|${war?.uescDefeated ? 1 : 0}|${war?.escalationTier ?? 0}|${assets.claimedNodes}|${extractBucket}|${assets.fabricatorCount}|${war?.uescResourceStarved ? 1 : 0}|${playerNodes}|${armedSilos}|${relay.activeRelays}|${friendlyCount}|${selectedUnits}|${raidSecBucket}`;
    if (sig === this.lastMapSidebarSig) return;
    this.lastMapSidebarSig = sig;

    const pct = Math.round(this.worldMap.getExploredRatio() * 100);
    this.hubMapExploredBadgeEl.textContent = `${pct}%`;
    this.mapScannedCountEl.textContent = `${scanned.length} NODE${scanned.length === 1 ? '' : 'S'}`;

    const fmtCountdown = (sec: number): string => {
      const s = Math.max(0, Math.ceil(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${m}:${r.toString().padStart(2, '0')}`;
    };

    // 1. Waypoint + War Effort Telemetry Card
    const uescExtractBadge =
      assets.extractionPerMin <= 0
        ? `<strong style="color:#b8e617">0/m STARVED</strong>`
        : `<strong style="color:#ff6b81">${assets.extractionPerMin}/m</strong>`;
    const warHtml = war
      ? war.uescDefeated
        ? `<div class="map-wp-sub" style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(184,230,23,0.28);color:#b8e617;font-weight:700">★ MILITARY VICTORY — SECTOR 07 NEUTRALIZED • NODES: ${playerNodes} • ARMY: ${friendlyCount}</div>`
        : `<div class="map-wp-sub" style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(230,46,77,0.32)">
             <strong style="color:#ff6b81">WAR EFFORT (T${war.escalationTier})</strong> •
             ${war.elapsedSec < war.gracePeriodSec ? `<span style="color:#15d4b6">GRACE ${fmtCountdown(war.gracePeriodSec - war.elapsedSec)}</span>` : war.uescResourceStarved ? `<span style="color:#b8e617;font-weight:800">RAIDS STARVED</span>` : `<span style="color:#f97316">RAID ${fmtCountdown(war.nextRaidInSec)}</span>`}<br/>
             Nodes: <strong style="color:#b8e617">${playerNodes}</strong> vs <strong style="color:#ff6b81">${assets.claimedNodes}</strong> (${uescExtractBadge}) • UF-01: <strong>${assets.fabricatorCount}</strong> • Relays: <strong>${relay.activeRelays}/${relay.maxRelays}</strong><br/>
             Army: <strong style="color:#b8e617">${friendlyCount}</strong> • Silos: <strong style="color:#e62e4d">${armedSilos}</strong>${selectedUnits > 0 ? ` <span style="color:#b8e617;font-weight:800">[${selectedUnits} SEL]</span>` : ''}
           </div>`
      : '';

    if (wp) {
      const dx = wp.wx - this.lastPlayerX;
      const dz = wp.wz - this.lastPlayerZ;
      const dist = Math.round(Math.hypot(dx, dz));
      const { cardinal } = formatCompassBearing(dx, dz);
      this.mapWaypointCardEl.className = 'map-waypoint-card active';
      this.mapWaypointCardEl.innerHTML = `
        <div class="map-wp-row">
          <span class="map-wp-title">◎ ${wp.label}</span>
          <button id="map-clear-wp-btn" class="btn secondary btn-compact">Clear</button>
        </div>
        <div class="map-wp-sub">${dist}m ${cardinal} • X ${Math.round(wp.wx)}, Z ${Math.round(wp.wz)} (Tracked on Compass)</div>
        ${warHtml}
      `;
      this.mapWaypointCardEl.querySelector('#map-clear-wp-btn')?.addEventListener('click', () => {
        this.worldMap.setWaypoint(null);
        this.onMapWaypointChanged(null);
      });
    } else {
      this.mapWaypointCardEl.className = 'map-waypoint-card';
      this.mapWaypointCardEl.innerHTML = `
        <div class="map-wp-row"><strong>NO ACTIVE WAYPOINT</strong></div>
        <div class="map-wp-sub">Click any scanned node or terrain point on the map to pin it to your compass.</div>
        ${warHtml}
      `;
    }

    // 2. Scanned Resource Deposits List (sorted closest first)
    this.mapScannedListEl.innerHTML = '';
    if (scanned.length === 0) {
      this.mapScannedListEl.innerHTML = `
        <div class="map-scanned-empty">
          No resource deposits plotted yet.<br/>
          Press <strong>[V]</strong> (or fire Telemetry Scanner) to pulse-scan nearby deposits onto the map.
        </div>
      `;
    } else {
      const sorted = [...scanned]
        .map((node) => {
          const dx = node.wx - this.lastPlayerX;
          const dz = node.wz - this.lastPlayerZ;
          const dist = Math.hypot(dx, dz);
          const { cardinal } = formatCompassBearing(dx, dz);
          return { node, dist, cardinal };
        })
        .sort((a, b) => a.dist - b.dist);

      for (const { node, dist, cardinal } of sorted) {
        const isPinned =
          wp !== null && Math.abs(wp.wx - node.wx) < 0.5 && Math.abs(wp.wz - node.wz) < 0.5;
        const row = document.createElement('button');
        row.className = `map-scanned-row${isPinned ? ' pinned' : ''}`;
        row.style.borderLeftColor = node.purity === 'pure' ? '#b8e617' : node.color;
        const purityCls = `map-purity-${node.purity}`;
        row.innerHTML = `
          <img src="${getItemIcon(node.resource)}" alt="${node.name}" />
          <div class="map-scanned-info">
            <div class="map-scanned-name">${node.name}</div>
            <div class="map-scanned-meta">
              <span class="${purityCls}">${node.purity.toUpperCase()}</span>
              <span>X ${Math.round(node.wx)}, Z ${Math.round(node.wz)}</span>
            </div>
          </div>
          <span class="map-scanned-dist">${Math.round(dist)}m ${cardinal}</span>
        `;
        row.addEventListener('click', () => {
          const nextWp: MapWaypoint = {
            wx: node.wx,
            wz: node.wz,
            label: node.name,
            color: node.purity === 'pure' ? '#b8e617' : node.color,
            resource: node.resource,
            purity: node.purity,
          };
          this.worldMap.setWaypoint(nextWp);
          this.mapRenderer.centerOn(node.wx, node.wz, Math.max(this.mapRenderer.zoom, 3.2));
          this.onMapWaypointChanged(nextWp);
        });
        this.mapScannedListEl.appendChild(row);
      }
    }

    // 3. Discovered Biomes Legend (undiscovered sectors remain classified)
    this.mapBiomesLegendEl.innerHTML = '';
    for (const biomeId of BIOME_ORDER) {
      const discovered = this.worldMap.isBiomeDiscovered(biomeId);
      const meta = BIOME_MAP_META[biomeId];
      const item = document.createElement('div');
      item.className = `map-biome-item${discovered ? '' : ' locked'}`;
      item.innerHTML = `
        <span class="map-biome-swatch" style="background:${meta.color}"></span>
        <span>${discovered ? meta.name : '??? // UNEXPLORED SECTOR'}</span>
      `;
      this.mapBiomesLegendEl.appendChild(item);
    }
  }

  /** Returns currently selected friendly unit IDs, or all friendly units (optionally class-filtered) if none are selected. */
  private getWarTargetUnitIds(state: WorldState): string[] {
    const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
    const friendly = Object.values(state.enemies).filter((u) => getUnitTeam(u) === myTeam);
    const friendlyIds = new Set(friendly.map((u) => u.id));
    const selected: string[] = [];
    for (const id of [...this.mapRenderer.selectedUnitIds]) {
      if (friendlyIds.has(id)) selected.push(id);
      else this.mapRenderer.selectedUnitIds.delete(id);
    }
    if (selected.length > 0) return selected;
    if (this.warClassFilter !== 'all') {
      return friendly.filter((u) => u.kind === this.warClassFilter).map((u) => u.id);
    }
    return friendly.map((u) => u.id);
  }

  private getPlayerBaseCenter(state: WorldState): { x: number; z: number } {
    const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
    for (const b of Object.values(state.buildings)) {
      if ((b.teamId ?? 'player') !== myTeam) continue;
      if (b.type === 'orbital_uplink') {
        const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        return { x: c.cx, z: c.cz };
      }
    }
    return { x: 0, z: 0 };
  }

  private getPriorityUescTargets(
    state: WorldState
  ): Array<{ id: string; label: string; x: number; z: number; priority: number; hpPct: number }> {
    const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
    const targets: Array<{ id: string; label: string; x: number; z: number; priority: number; hpPct: number }> = [];
    for (const [key, b] of Object.entries(state.buildings)) {
      if ((b.teamId ?? 'player') === myTeam) continue;
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
      const hpPct = Math.max(0, Math.min(100, Math.round(((b.hp ?? maxHp) / Math.max(1, maxHp)) * 100)));
      let priority = 10;
      let label = BUILDINGS[b.type]?.name ?? b.type;
      if (b.type === 'uesc_command_core') {
        priority = 100;
        label = 'UESC Sector 07 Command Core';
      } else if (b.type === 'uesc_power_relay') {
        priority = 85;
        label = `UESC Power Relay (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (b.type === 'unit_fabricator') {
        priority = 75;
        label = `UESC Unit Fabricator (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (b.type === 'missile_silo') {
        priority = 72;
        label = `UESC Missile Silo (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (b.type === 'artillery_battery') {
        priority = 68;
        label = `UESC Artillery (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (b.type === 'uesc_node_extractor') {
        priority = 60;
        label = `UESC Resource Rig (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (b.type === 'point_defense') {
        priority = 50;
        label = `UESC CIWS-01 (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (b.type === 'shield_generator') {
        priority = 55;
        label = `UESC Shield Dome (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else if (isTurretType(b.type)) {
        priority = 35;
        label = `UESC Turret (${Math.round(c.cx)}, ${Math.round(c.cz)})`;
      } else {
        continue;
      }
      targets.push({ id: key, label, x: c.cx, z: c.cz, priority, hpPct });
    }
    targets.sort((a, b) => b.priority - a.priority || Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    return targets;
  }

  private openMapForWarOrder(
    mode: Exclude<MapWarOrderTargetMode, null>,
    state: WorldState,
    opts?: { patrolRadiusM?: number; rallyTile?: { gx: number; gz: number } }
  ): void {
    if (opts?.rallyTile) {
      this.warPendingRallyTile = opts.rallyTile;
    }
    this.setRunnerHubTab('map', state);
    this.mapRenderer.setWarOrderTargetMode(mode, {
      patrolRadiusM: opts?.patrolRadiusM ?? this.warPatrolRadiusM,
    });
    this.renderControlsHelp();
    const toastMsg =
      mode === 'patrol'
        ? `🛡 Patrol Area (${this.warPatrolRadiusM}m) — Left-Click anywhere on the Tactical Map (RMB to cancel)`
        : mode === 'attack'
          ? '⚔ Attack-Move Target — Left-Click anywhere on the map (auto-snaps to UESC targets; RMB to cancel)'
          : mode === 'hold'
            ? '⚓ Hold Position — Left-Click the ground position to guard (RMB to cancel)'
            : '🤖 UF-01 Rally Point — Left-Click anywhere on the map to set rally destination (RMB to cancel)';
    this.showToast(toastMsg);
  }

  /** Renders the streamlined 03 WAR ROOM command console (3 focused sub-views: Fire Control, Army Command, Defense & Production). */
  public renderWarRoom(state: WorldState): void {
    if (!this.craftOpen || this.activeHubTab !== 'war') return;

    const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
    const allUnits = Object.values(state.enemies);
    const friendlyUnits = allUnits.filter((u) => getUnitTeam(u) === myTeam);
    const hostileUnits = allUnits.filter((u) => getUnitTeam(u) !== myTeam);
    const batteries = getActiveArtilleryBatteries(state, myTeam);
    const silos = getActiveMissileSilos(state, myTeam);
    const shields = getActiveShieldGenerators(state, myTeam);
    const radars = getActiveRadarTowers(state, myTeam);
    const fabricators = Object.values(state.buildings).filter(
      (b) => b.type === 'unit_fabricator' && (b.teamId ?? 'player') === myTeam
    );
    const ciwsList = Object.values(state.buildings).filter(
      (b) => b.type === 'point_defense' && (b.teamId ?? 'player') === myTeam
    );
    const turrets = Object.values(state.buildings).filter(
      (b) => isTurretType(b.type) && (b.teamId ?? 'player') === myTeam
    );
    const salvageCrates = Object.values(state.salvageCrates ?? {});
    const war = state.warState;
    const assets = countUescAssets(state);
    const relay = getUescRelayEfficiency(state);
    const wp = this.worldMap.getWaypoint();
    const missilesInFlight = state.strategicMissiles ?? [];
    const shellsInFlight = state.artilleryShells ?? [];
    const satUnlocked = isSatelliteReconUnlocked(state);

    const readyBatteries = batteries.filter(
      (bat) =>
        bat.building.powerStatus === 'powered' &&
        (bat.building.empDisabledSec ?? 0) <= 0 &&
        getActiveArtilleryShellProfile(bat.building) !== null
    );
    const readySilos = silos.filter((s) => s.ready);
    const activeShields = shields.filter((s) => s.active);
    const onlineRadars = radars.filter((r) => r.building.powerStatus === 'powered' && (r.building.empDisabledSec ?? 0) <= 0);

    // Compact dedup signature so DOM stays smooth & flicker-free
    const raidBucket = war ? Math.floor(war.nextRaidInSec) : 0;
    const graceBucket = war ? Math.floor(Math.max(0, war.gracePeriodSec - war.elapsedSec)) : 0;
    const unitSig = friendlyUnits
      .map((u) => `${u.id}:${Math.round(u.hp)}:${u.orderMode ?? ''}:${u.orderX !== undefined ? 1 : 0}:${u.orderPatrolRadius ?? ''}`)
      .join(',');
    const selSig = [...this.mapRenderer.selectedUnitIds].sort().join(',');
    const batSig = batteries
      .map(
        (b) =>
          `${b.key}:${b.building.powerStatus}:${getArtilleryTotalShells(b.building)}:${b.building.artillerySalvoRemaining ?? 0}:${b.building.artilleryAutoFire !== false ? 1 : 0}:${Math.ceil(b.building.empDisabledSec ?? 0)}`
      )
      .join(',');
    const siloSig = silos
      .map(
        (s) =>
          `${s.key}:${s.ready ? 1 : 0}:${s.building.missileWarheadType ?? 'he'}:${Math.round(getMissileSiloFuelM3(s.building))}:${Math.round(s.building.craftProgress)}:${s.building.missilesLaunched ?? 0}:${Math.ceil(s.building.empDisabledSec ?? 0)}`
      )
      .join(',');
    const fabSig = fabricators
      .map(
        (f) =>
          `${f.gx},${f.gz}:${f.unitBlueprintId ?? 'spider_bot'}:${f.powerStatus}:${Math.round(f.craftProgress)}:${Math.round(f.unitRallyX ?? 0)},${Math.round(f.unitRallyZ ?? 0)}`
      )
      .join(',');
    const shieldSig = shields
      .map(
        (s) =>
          `${s.key}:${s.targetRadiusM}:${Math.round(s.building.shieldHp ?? 0)}:${Math.ceil(s.building.shieldRebootSec ?? 0)}:${s.active ? 1 : 0}:${s.building.shieldBlockedCount ?? 0}`
      )
      .join(',');
    const airSig = `${missilesInFlight.map((m) => `${m.id}:${Math.round(m.elapsedSec)}`).join(',')}${shellsInFlight.length}`;
    const sig = `${this.warSubTab}|${this.inputMode}|${satUnlocked ? 1 : 0}|${war?.escalationTier ?? 0}|${war?.uescDefeated ? 1 : 0}|${war?.uescResourceStarved ? 1 : 0}|${raidBucket}|${graceBucket}|${assets.claimedNodes}|${assets.extractionPerMin}|${relay.activeRelays}|${hostileUnits.length}|${this.warClassFilter}|${this.warPatrolRadiusM}|${this.warArtySalvoCount}|${this.warArmedMissileKey ?? ''}|${wp ? `${Math.round(wp.wx)},${Math.round(wp.wz)}` : ''}|${unitSig}|${selSig}|${batSig}|${siloSig}|${fabSig}|${shieldSig}|${onlineRadars.length}/${radars.length}|${ciwsList.length}|${turrets.length}|${salvageCrates.length}|${airSig}`;
    if (sig === this.lastWarRoomSig) return;
    this.lastWarRoomSig = sig;

    const prevLeftScroll = this.warPaneLeftEl.scrollTop;
    const prevRightScroll = this.warPaneRightEl.scrollTop;

    const fmtCountdown = (sec: number): string => {
      const s = Math.max(0, Math.ceil(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${m}:${r.toString().padStart(2, '0')}`;
    };

    const uescTargets = this.getPriorityUescTargets(state);
    this.updateTerminalProgressBadges(state);

    // Sync sub-tab active state & clean live counters
    this.warSubTabFireBtn.classList.toggle('active', this.warSubTab === 'fire');
    this.warSubTabFireBtn.setAttribute('aria-selected', String(this.warSubTab === 'fire'));
    this.warSubTabArmyBtn.classList.toggle('active', this.warSubTab === 'army');
    this.warSubTabArmyBtn.setAttribute('aria-selected', String(this.warSubTab === 'army'));
    this.warSubTabDefenseBtn.classList.toggle('active', this.warSubTab === 'defense');
    this.warSubTabDefenseBtn.setAttribute('aria-selected', String(this.warSubTab === 'defense'));

    const totalArmedOrdnance = readyBatteries.length + readySilos.length;
    this.warSubTabFireBadgeEl.textContent =
      readySilos.length > 0 && readyBatteries.length > 0
        ? `${readyBatteries.length} ARTY • ${readySilos.length} ICBM`
        : readySilos.length > 0
          ? `${readySilos.length} ICBM ARMED`
          : readyBatteries.length > 0
            ? `${readyBatteries.length} ARTY READY`
            : `${batteries.length + silos.length} BUILT`;
    this.warSubTabArmyBadgeEl.textContent = `${friendlyUnits.length} / ${MAX_FRIENDLY_ARMY_UNITS}`;
    this.warSubTabDefenseBadgeEl.textContent =
      onlineRadars.length > 0
        ? `IADS LINKED • ${activeShields.length} SG`
        : `${fabricators.length} UF • ${shields.length} SG`;

    // =========================================================================
    // 1. CLEAN TOP THEATER STATUS BAR
    // =========================================================================
    let statusCls = 'raid';
    let statusText = 'STANDBY';
    if (war?.uescDefeated) {
      statusCls = 'victory';
      statusText = '★ MILITARY VICTORY — SECTOR 07 NEUTRALIZED';
    } else if (war && war.elapsedSec < war.gracePeriodSec) {
      statusCls = 'grace';
      statusText = `GRACE PERIOD • ${fmtCountdown(war.gracePeriodSec - war.elapsedSec)}`;
    } else if (war?.uescResourceStarved) {
      statusCls = 'starved';
      statusText = 'UESC RAIDS STARVED (0/m)';
    } else if (war) {
      statusCls = 'raid';
      statusText = `NEXT UESC RAID • ${fmtCountdown(war.nextRaidInSec)}`;
    }

    let airborneHtml = '';
    if (missilesInFlight.length > 0 || shellsInFlight.length > 0) {
      const chips: string[] = [];
      for (const m of missilesInFlight) {
        const totalFlight = (m.launchPrepSec ?? 0) + m.flightDurationSec;
        const eta = Math.max(0, totalFlight - m.elapsedSec);
        const sideTag = m.teamId === myTeam ? 'FRIENDLY' : '⚠ HOSTILE';
        const col = m.teamId === myTeam ? m.color : '#ff2a55';
        chips.push(
          `<span style="color:${col};font-weight:800">[${sideTag} ${MISSILE_WARHEAD_SPECS[m.warheadType]?.code ?? 'ICBM'} → (${Math.round(m.targetX)},${Math.round(m.targetZ)}) ETA ${eta.toFixed(1)}s]</span>`
        );
      }
      if (shellsInFlight.length > 0) {
        chips.push(`<span style="color:#fb923c;font-weight:800">[${shellsInFlight.length}× 155mm SHELLS IN FLIGHT]</span>`);
      }
      airborneHtml = `<div class="war-airborne-banner"><span>⚡ AIRBORNE:</span> ${chips.join(' ')}</div>`;
    }

    const satKeyTag = this.inputMode === 'gamepad' ? 'R3' : 'O';
    this.warTelemetryStripEl.innerHTML = `
      <div class="war-tel-left">
        <span class="war-tel-status ${statusCls}">${statusText}</span>
        <div class="war-tel-meta">
          <span>UESC <strong>T${war?.escalationTier ?? 0}</strong></span>
          <span>•</span>
          <span>Enemy Nodes <strong>${assets.claimedNodes}</strong> (${assets.extractionPerMin}/m)</span>
          <span>•</span>
          <span>Relays <strong>${relay.activeRelays}/${relay.maxRelays}</strong></span>
        </div>
      </div>
      <div class="war-tel-right">
        <button id="war-btn-open-sat" class="war-btn sm ${satUnlocked ? 'teal' : ''}" type="button" title="${satUnlocked ? 'Open Live Top-Down SAT-07 Orbital Recon Satellite View' : 'Unlock Tier 7 Milestone T7-SAT to deploy SAT-07 Orbital Recon Satellite'}">${satUnlocked ? `🛰 SAT-07 LIVE FEED [${satKeyTag}]` : '🔒 SAT-07 [T7-SAT]'}</button>
      </div>
      ${airborneHtml}
    `;
    this.warTelemetryStripEl.querySelector('#war-btn-open-sat')?.addEventListener('click', () => {
      const curState = this.transport.getWorldState();
      const core = uescTargets.find((t) => t.priority >= 100);
      this.requestOpenSatelliteView(
        curState,
        core ? core.x : UESC_BASE_CENTER_X,
        core ? core.z : UESC_BASE_CENTER_Z,
        { altitude: 150, initialMode: 'scout' }
      );
    });

    this.warPaneLeftEl.innerHTML = '';
    this.warPaneRightEl.innerHTML = '';
    this.warPaneLeftEl.style.borderTop = '';
    this.warPaneRightEl.style.borderTop = '';

    // =========================================================================
    // SUB-VIEW 1: FIRE CONTROL (LEFT: HT-155 ARTILLERY | RIGHT: MS-01 MISSILES)
    // =========================================================================
    if (this.warSubTab === 'fire') {
      this.warPaneLeftEl.style.borderTop = '3px solid #f97316';
      this.warPaneRightEl.style.borderTop = '3px solid #e62e4d';

      // --- LEFT PANE: HT-155 HEAVY ARTILLERY ---
      const artyHead = document.createElement('div');
      artyHead.className = 'war-pane-head';
      artyHead.innerHTML = `
        <div>
          <h3 class="war-pane-title">// HT-155 ARTILLERY</h3>
          <div class="war-pane-sub">Range ${ARTILLERY_MIN_RANGE_M}m–${ARTILLERY_MAX_RANGE_M}m • 155mm Barrage</div>
        </div>
        <span class="badge" style="color:${readyBatteries.length > 0 ? '#fdba74' : '#9aa7b8'}">${readyBatteries.length} / ${batteries.length} READY</span>
      `;
      this.warPaneLeftEl.appendChild(artyHead);

      if (batteries.length === 0) {
        this.warPaneLeftEl.innerHTML += `
          <div class="war-empty-card">
            <div class="war-empty-title">NO ARTILLERY BATTERIES BUILT</div>
            <div class="war-empty-sub">Build an <strong>HT-155 Heavy Artillery Battery</strong> (45 MW) and feed Breach, Cluster, or EMP shells to unlock barrage fire missions.</div>
          </div>
        `;
      } else {
        const heroRow = document.createElement('div');
        heroRow.className = 'war-hero-row';

        const btnArtyMap = document.createElement('button');
        btnArtyMap.type = 'button';
        btnArtyMap.className = 'war-btn hero orange';
        btnArtyMap.textContent = `🎯 TARGET ON MAP (${this.warArtySalvoCount} RDS)`;
        btnArtyMap.disabled = readyBatteries.length === 0;
        btnArtyMap.addEventListener('click', () => {
          const curState = this.transport.getWorldState();
          this.setRunnerHubTab('map', curState);
          this.mapRenderer.setArtilleryTargetMode(true);
          this.updateMapSquadButtons();
          this.showToast(`🎯 Artillery Mode ON — Left-Click inside an orange HT-155 ring to fire ${this.warArtySalvoCount}-round salvo!`);
        });
        heroRow.appendChild(btnArtyMap);

        if (satUnlocked) {
          const btnArtySat = document.createElement('button');
          btnArtySat.type = 'button';
          btnArtySat.className = 'war-btn teal';
          btnArtySat.textContent = '🛰 Sat Target';
          btnArtySat.disabled = readyBatteries.length === 0;
          btnArtySat.addEventListener('click', () => {
            const curState = this.transport.getWorldState();
            this.requestOpenSatelliteView(curState, batteries[0].cx, batteries[0].cz, {
              altitude: 145,
              initialMode: 'artillery',
            });
          });
          heroRow.appendChild(btnArtySat);
        }
        this.warPaneLeftEl.appendChild(heroRow);

        // Compact Salvo Size + Global Controls Row
        const ctrlRow = document.createElement('div');
        ctrlRow.className = 'war-hero-row';
        ctrlRow.style.justifyContent = 'space-between';

        const salvoSeg = document.createElement('div');
        salvoSeg.className = 'war-seg';
        for (const cnt of [1, 3, 5, 10]) {
          const sb = document.createElement('button');
          sb.type = 'button';
          sb.className = `war-seg-btn${this.warArtySalvoCount === cnt ? ' active' : ''}`;
          sb.textContent = `${cnt} RD${cnt === 1 ? '' : 'S'}`;
          sb.addEventListener('click', () => {
            this.warArtySalvoCount = cnt;
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
          salvoSeg.appendChild(sb);
        }
        ctrlRow.appendChild(salvoSeg);

        const rightCtrls = document.createElement('div');
        rightCtrls.className = 'war-hero-row';
        const allAutoOn = batteries.every((b) => b.building.artilleryAutoFire !== false);
        const btnAutoAll = document.createElement('button');
        btnAutoAll.type = 'button';
        btnAutoAll.className = `war-btn sm${allAutoOn ? ' primary' : ''}`;
        btnAutoAll.textContent = allAutoOn ? 'Auto-Fire: ON' : 'Auto-Fire: OFF';
        btnAutoAll.addEventListener('click', () => {
          const nextAuto = !allAutoOn;
          for (const bat of batteries) {
            this.transport.sendCommand({
              type: 'SET_ARTILLERY_MODE',
              playerId: this.transport.localPlayerId,
              gx: bat.building.gx,
              gz: bat.building.gz,
              autoFire: nextAuto,
            });
          }
          this.showToast(`All HT-155 batteries set to ${nextAuto ? 'AUTO-FIRE ON' : 'MANUAL ONLY'}`);
          this.lastWarRoomSig = '';
          this.renderWarRoom(this.transport.getWorldState());
        });
        rightCtrls.appendChild(btnAutoAll);

        const activeSalvos = batteries.filter((b) => (b.building.artillerySalvoRemaining ?? 0) > 0).length;
        if (activeSalvos > 0) {
          const btnCease = document.createElement('button');
          btnCease.type = 'button';
          btnCease.className = 'war-btn sm crimson';
          btnCease.textContent = `Cease Fire (${activeSalvos})`;
          btnCease.addEventListener('click', () => {
            for (const bat of batteries) {
              if ((bat.building.artillerySalvoRemaining ?? 0) > 0) {
                this.transport.sendCommand({
                  type: 'SET_ARTILLERY_MODE',
                  playerId: this.transport.localPlayerId,
                  gx: bat.building.gx,
                  gz: bat.building.gz,
                  autoFire: bat.building.artilleryAutoFire !== false,
                  clearMission: true,
                });
              }
            }
            this.showToast('🛑 Cancelled active HT-155 salvos');
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
          rightCtrls.appendChild(btnCease);
        }
        ctrlRow.appendChild(rightCtrls);
        this.warPaneLeftEl.appendChild(ctrlRow);

        // Quick Fire Targets (Compass Pin + In-Range UESC Targets)
        const inRangeTargets = uescTargets
          .map((t) => ({
            ...t,
            inRangeCount: readyBatteries.filter((bat) => {
              const d = Math.hypot(t.x - bat.cx, t.z - bat.cz);
              return d >= ARTILLERY_MIN_RANGE_M && d <= ARTILLERY_MAX_RANGE_M;
            }).length,
          }))
          .filter((t) => t.inRangeCount > 0)
          .slice(0, 4);

        if (wp || inRangeTargets.length > 0) {
          const tSec = document.createElement('div');
          tSec.innerHTML = '<div class="war-section-label">QUICK FIRE TARGETS</div>';
          const tList = document.createElement('div');
          tList.className = 'war-list';

          if (wp && readyBatteries.length > 0) {
            const row = document.createElement('div');
            row.className = 'war-target-row';
            row.innerHTML = `<div class="war-target-info"><span class="war-target-name">◎ Compass Pin — ${wp.label}</span><span class="war-target-sub">X ${Math.round(wp.wx)}, Z ${Math.round(wp.wz)}</span></div>`;
            const fBtn = document.createElement('button');
            fBtn.type = 'button';
            fBtn.className = 'war-btn sm orange';
            fBtn.textContent = `FIRE ${this.warArtySalvoCount}`;
            fBtn.addEventListener('click', () => {
              const res = this.transport.sendCommand({
                type: 'ORDER_ARTILLERY_STRIKE',
                playerId: this.transport.localPlayerId,
                targetX: wp.wx,
                targetZ: wp.wz,
                salvoCount: this.warArtySalvoCount,
              });
              if (res.ok) audioEngine.play('sfx_map_waypoint');
              if (res.message) this.showToast(res.message);
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
            });
            row.appendChild(fBtn);
            tList.appendChild(row);
          }

          for (const tgt of inRangeTargets) {
            const row = document.createElement('div');
            row.className = 'war-target-row';
            row.innerHTML = `<div class="war-target-info"><span class="war-target-name">${tgt.label}</span><span class="war-target-sub">${tgt.hpPct}% HP • ${tgt.inRangeCount} battery in range</span></div>`;
            const fBtn = document.createElement('button');
            fBtn.type = 'button';
            fBtn.className = 'war-btn sm orange';
            fBtn.textContent = `FIRE ${this.warArtySalvoCount}`;
            fBtn.addEventListener('click', () => {
              const res = this.transport.sendCommand({
                type: 'ORDER_ARTILLERY_STRIKE',
                playerId: this.transport.localPlayerId,
                targetX: tgt.x,
                targetZ: tgt.z,
                salvoCount: this.warArtySalvoCount,
              });
              if (res.ok) audioEngine.play('sfx_map_waypoint');
              if (res.message) this.showToast(res.message);
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
            });
            row.appendChild(fBtn);
            tList.appendChild(row);
          }
          tSec.appendChild(tList);
          this.warPaneLeftEl.appendChild(tSec);
        }

        // Battery Status Cards
        const bSec = document.createElement('div');
        bSec.innerHTML = '<div class="war-section-label">DEPLOYED BATTERIES</div>';
        const bList = document.createElement('div');
        bList.className = 'war-list';
        batteries.forEach((bat, idx) => {
          const b = bat.building;
          const prof = getActiveArtilleryShellProfile(b);
          const totalShells = getArtilleryTotalShells(b);
          const salvoRem = b.artillerySalvoRemaining ?? 0;
          const autoOn = b.artilleryAutoFire !== false;
          const empSec = Math.ceil(b.empDisabledSec ?? 0);
          const statusStr =
            empSec > 0
              ? `<span class="war-status-chip teal">EMP ${empSec}s</span>`
              : b.powerStatus !== 'powered'
                ? '<span class="war-status-chip crimson">NO POWER</span>'
                : !prof
                  ? '<span class="war-status-chip warn">NO SHELLS</span>'
                  : salvoRem > 0
                    ? `<span class="war-status-chip orange">FIRING ${salvoRem} RDS</span>`
                    : '<span class="war-status-chip lime">READY</span>';
          const card = document.createElement('div');
          card.className = 'war-row-card accent-orange';
          card.innerHTML = `
            <div class="war-row-top">
              <div class="war-row-title-wrap">
                <span class="ui-icon-ph md" aria-hidden="true"></span>
                <span>HT-155 #${idx + 1}</span>
                <span class="war-ord-stripe" aria-hidden="true"></span>
              </div>
              <span>${statusStr}</span>
            </div>
            <div class="war-row-meta">${totalShells} shells (${prof ? prof.label : 'Empty'}) • Fired: ${b.artilleryShotsFired ?? 0}</div>
          `;
          const rowBtns = document.createElement('div');
          rowBtns.className = 'war-hero-row';
          const aBtn = document.createElement('button');
          aBtn.type = 'button';
          aBtn.className = 'war-btn sm';
          aBtn.textContent = autoOn ? 'Auto-Fire: ON' : 'Manual Only';
          aBtn.addEventListener('click', () => {
            this.transport.sendCommand({
              type: 'SET_ARTILLERY_MODE',
              playerId: this.transport.localPlayerId,
              gx: b.gx,
              gz: b.gz,
              autoFire: !autoOn,
            });
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
          rowBtns.appendChild(aBtn);
          if (salvoRem > 0) {
            const cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = 'war-btn sm crimson';
            cBtn.textContent = 'Cancel Salvo';
            cBtn.addEventListener('click', () => {
              this.transport.sendCommand({
                type: 'SET_ARTILLERY_MODE',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                autoFire: autoOn,
                clearMission: true,
              });
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
            });
            rowBtns.appendChild(cBtn);
          }
          card.appendChild(rowBtns);
          bList.appendChild(card);
        });
        bSec.appendChild(bList);
        this.warPaneLeftEl.appendChild(bSec);
      }

      // --- RIGHT PANE: MS-01 STRATEGIC MISSILE SILOS ---
      const siloHead = document.createElement('div');
      siloHead.className = 'war-pane-head';
      siloHead.innerHTML = `
        <div>
          <h3 class="war-pane-title">// MS-01 STRATEGIC MISSILES</h3>
          <div class="war-pane-sub">Map-Wide Strike • HE / EMP / Tactical Fission</div>
        </div>
        <span class="badge" style="color:${readySilos.length > 0 ? '#ff8093' : '#9aa7b8'}">${readySilos.length} / ${silos.length} ARMED</span>
      `;
      this.warPaneRightEl.appendChild(siloHead);

      if (silos.length === 0) {
        this.warPaneRightEl.innerHTML += `
          <div class="war-empty-card">
            <div class="war-empty-title">NO MISSILE SILOS BUILT</div>
            <div class="war-empty-sub">Build an <strong>MS-01 Strategic Missile Silo</strong> (85 MW), pipe Rocket/Hyper Fuel &amp; belt warhead parts for map-wide ICBM strikes.</div>
          </div>
        `;
      } else {
        const msHero = document.createElement('div');
        msHero.className = 'war-hero-row';

        const btnMsMap = document.createElement('button');
        btnMsMap.type = 'button';
        btnMsMap.className = 'war-btn hero crimson';
        btnMsMap.textContent = `🚀 TARGET STRIKE ON MAP (${readySilos.length})`;
        btnMsMap.disabled = readySilos.length === 0;
        btnMsMap.addEventListener('click', () => {
          const curState = this.transport.getWorldState();
          this.setRunnerHubTab('map', curState);
          this.mapRenderer.setMissileTargetMode(true);
          this.updateMapSquadButtons();
          this.showToast('🚀 Strategic Missile Targeting ON — Left-Click ANYWHERE on the map to launch ICBM!');
        });
        msHero.appendChild(btnMsMap);

        if (satUnlocked) {
          const btnMsSat = document.createElement('button');
          btnMsSat.type = 'button';
          btnMsSat.className = 'war-btn teal';
          btnMsSat.textContent = '🛰 Sat Strike';
          btnMsSat.disabled = readySilos.length === 0;
          btnMsSat.addEventListener('click', () => {
            const curState = this.transport.getWorldState();
            const core = uescTargets.find((t) => t.priority >= 100);
            this.requestOpenSatelliteView(
              curState,
              core ? core.x : UESC_BASE_CENTER_X,
              core ? core.z : UESC_BASE_CENTER_Z,
              { altitude: 150, initialMode: 'missile' }
            );
          });
          msHero.appendChild(btnMsSat);
        }
        this.warPaneRightEl.appendChild(msHero);

        const bindSafeLaunch = (btn: HTMLButtonElement, key: string, label: string, tx: number, tz: number) => {
          const armed = this.warArmedMissileKey === key;
          btn.textContent = armed ? '☢ CONFIRM LAUNCH' : label;
          btn.className = `war-btn sm ${armed ? 'crimson confirm-armed' : 'crimson'}`;
          btn.addEventListener('click', () => {
            if (this.warArmedMissileKey !== key) {
              this.warArmedMissileKey = key;
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
              return;
            }
            this.warArmedMissileKey = null;
            const res = this.transport.sendCommand({
              type: 'LAUNCH_MISSILE',
              playerId: this.transport.localPlayerId,
              targetX: tx,
              targetZ: tz,
            });
            if (res.ok) audioEngine.play('sfx_map_waypoint');
            if (res.message) this.showToast(res.message);
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
        };

        const strategicTargets = uescTargets.filter((t) => t.priority >= 60).slice(0, 4);
        if (readySilos.length > 0 && (strategicTargets.length > 0 || wp)) {
          const pSec = document.createElement('div');
          pSec.innerHTML = '<div class="war-section-label">PRIORITY TARGETS (2-CLICK SAFETY)</div>';
          const pList = document.createElement('div');
          pList.className = 'war-list';

          if (wp) {
            const row = document.createElement('div');
            row.className = 'war-target-row';
            row.innerHTML = `<div class="war-target-info"><span class="war-target-name">◎ Compass Pin — ${wp.label}</span><span class="war-target-sub">X ${Math.round(wp.wx)}, Z ${Math.round(wp.wz)}</span></div>`;
            const lBtn = document.createElement('button');
            lBtn.type = 'button';
            bindSafeLaunch(lBtn, 'pin', 'ARM STRIKE', wp.wx, wp.wz);
            row.appendChild(lBtn);
            pList.appendChild(row);
          }

          for (const tgt of strategicTargets) {
            const row = document.createElement('div');
            row.className = 'war-target-row';
            row.innerHTML = `<div class="war-target-info"><span class="war-target-name">${tgt.label}</span><span class="war-target-sub">${tgt.hpPct}% HP</span></div>`;
            const lBtn = document.createElement('button');
            lBtn.type = 'button';
            bindSafeLaunch(lBtn, `tgt:${tgt.id}`, 'ARM STRIKE', tgt.x, tgt.z);
            row.appendChild(lBtn);
            pList.appendChild(row);
          }
          pSec.appendChild(pList);
          this.warPaneRightEl.appendChild(pSec);
        }

        // Deployed Silo Roster with clean segmented Warhead Switcher
        const sSec = document.createElement('div');
        sSec.innerHTML = '<div class="war-section-label">DEPLOYED SILOS &amp; WARHEADS</div>';
        const sList = document.createElement('div');
        sList.className = 'war-list';
        silos.forEach((silo, idx) => {
          const b = silo.building;
          const wh = b.missileWarheadType ?? 'he';
          const spec = MISSILE_WARHEAD_SPECS[wh];
          const fuelM3 = getMissileSiloFuelM3(b);
          const prepPct = b.missileReady
            ? 100
            : Math.min(99, Math.round((b.craftProgress / Math.max(0.1, MISSILE_PREP_TIME_SEC)) * 100));
          const empSec = Math.ceil(b.empDisabledSec ?? 0);
          const statusHtml =
            empSec > 0
              ? `<span class="war-status-chip teal">EMP ${empSec}s</span>`
              : b.powerStatus !== 'powered'
                ? '<span class="war-status-chip crimson">NO POWER</span>'
                : silo.ready
                  ? '<span class="war-status-chip lime">🚀 ARMED</span>'
                  : `<span class="war-status-chip warn">PREP ${prepPct}%</span>`;

          const card = document.createElement('div');
          const siloAccentClass =
            wh === 'fission'
              ? 'accent-crimson'
              : wh === 'emp'
                ? 'accent-teal'
                : 'accent-orange';
          card.className = `war-row-card ${siloAccentClass}`;
          card.innerHTML = `
            <div class="war-row-top">
              <div class="war-row-title-wrap">
                <span class="ui-icon-ph md" aria-hidden="true"></span>
                <span>MS-01 #${idx + 1} • ${spec.name}</span>
                <span class="war-ord-stripe" aria-hidden="true"></span>
              </div>
              <span>${statusHtml}</span>
            </div>
            <div class="war-bar"><div class="war-bar-fill" style="width:${prepPct}%;background:${spec.accentColor}"></div></div>
            <div class="war-row-meta">Fuel: ${fuelM3.toFixed(1)}/${MISSILE_FUEL_REQUIRED_M3} m³ • Launched: ${b.missilesLaunched ?? 0}</div>
          `;

          const whSeg = document.createElement('div');
          whSeg.className = 'war-seg';
          for (const wt of MISSILE_WARHEAD_ORDER) {
            const ws = MISSILE_WARHEAD_SPECS[wt];
            const wb = document.createElement('button');
            wb.type = 'button';
            wb.className = `war-seg-btn${wt === wh ? ' active' : ''}`;
            wb.textContent = ws.code;
            wb.title = `${ws.name}: ${ws.summary}`;
            wb.addEventListener('click', () => {
              const res = this.transport.sendCommand({
                type: 'SET_MISSILE_WARHEAD',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                warheadType: wt,
              });
              if (res.message) this.showToast(res.message);
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
            });
            whSeg.appendChild(wb);
          }
          card.appendChild(whSeg);
          sList.appendChild(card);
        });
        sSec.appendChild(sList);
        this.warPaneRightEl.appendChild(sSec);
      }

    // =========================================================================
    // SUB-VIEW 2: ARMY COMMAND (LEFT: 4 TACTICAL ORDERS | RIGHT: FORCE ROSTER)
    // =========================================================================
    } else if (this.warSubTab === 'army') {
      this.warPaneLeftEl.style.borderTop = '3px solid #b8e617';
      this.warPaneRightEl.style.borderTop = '3px solid #15d4b6';

      const targetUnitIds = this.getWarTargetUnitIds(state);
      const hasExplicitSel = this.mapRenderer.selectedUnitIds.size > 0;

      const dispatchArmyOrder = (
        mode: FriendlyUnitOrderMode,
        opts?: { targetX?: number; targetZ?: number; patrolRadius?: number }
      ) => {
        const curState = this.transport.getWorldState();
        const ids = this.getWarTargetUnitIds(curState);
        if (ids.length === 0) {
          this.showToast('No friendly combat units deployed — build a UF-01 Unit Fabricator Bay!');
          return;
        }
        const res = this.transport.sendCommand({
          type: 'ORDER_UNITS',
          playerId: this.transport.localPlayerId,
          unitIds: ids,
          mode,
          targetX: opts?.targetX,
          targetZ: opts?.targetZ,
          patrolRadius: opts?.patrolRadius,
        });
        if (res.ok) audioEngine.play('sfx_unit_select_order');
        if (res.message) this.showToast(res.message);
        this.lastWarRoomSig = '';
        this.lastMapSidebarSig = '';
        this.renderWarRoom(this.transport.getWorldState());
      };

      // --- LEFT PANE: TACTICAL ORDERS ---
      const ordHead = document.createElement('div');
      ordHead.className = 'war-pane-head';
      const scopeLabel = hasExplicitSel
        ? `${targetUnitIds.length} SELECTED`
        : this.warClassFilter === 'all'
          ? `ALL ${targetUnitIds.length} UNITS`
          : `ALL ${targetUnitIds.length} ${COMBAT_UNIT_SPECS[this.warClassFilter].code}`;
      ordHead.innerHTML = `
        <div>
          <h3 class="war-pane-title">// TACTICAL ORDERS</h3>
          <div class="war-pane-sub">Applies to: <strong style="color:#b8e617">${scopeLabel}</strong></div>
        </div>
        <span class="badge">${friendlyUnits.length} / ${MAX_FRIENDLY_ARMY_UNITS}</span>
      `;
      this.warPaneLeftEl.appendChild(ordHead);

      if (friendlyUnits.length === 0) {
        this.warPaneLeftEl.innerHTML += `
          <div class="war-empty-card">
            <div class="war-empty-title">NO FRIENDLY UNITS DEPLOYED</div>
            <div class="war-empty-sub">Build a <strong>UF-01 Unit Fabricator Bay</strong> to manufacture SK-01, FG-02, SB-05 &amp; AM-08 robot armies, then command them here.</div>
          </div>
        `;
      } else {
        // 1. ATTACK ORDER CARD
        const atkCard = document.createElement('div');
        atkCard.className = 'war-order-card order-accent-lime';
        atkCard.innerHTML = `
          <div class="war-order-top">
            <div class="war-order-head-left">
              <span class="ui-icon-ph lg" aria-hidden="true"></span>
              <span class="war-order-name">⚔ ATTACK / ASSAULT</span>
            </div>
            <span class="war-order-desc">Engage hostiles en route</span>
          </div>
        `;
        const atkRow = document.createElement('div');
        atkRow.className = 'war-hero-row';

        const btnAtkMap = document.createElement('button');
        btnAtkMap.type = 'button';
        btnAtkMap.className = 'war-btn orange';
        btnAtkMap.textContent = '🗺 Attack on Map';
        btnAtkMap.addEventListener('click', () => this.openMapForWarOrder('attack', this.transport.getWorldState()));

        const btnAtkNear = document.createElement('button');
        btnAtkNear.type = 'button';
        btnAtkNear.className = 'war-btn sm';
        btnAtkNear.textContent = 'Nearest Threat';
        btnAtkNear.disabled = hostileUnits.length === 0 && uescTargets.length === 0;
        btnAtkNear.addEventListener('click', () => {
          let bx: number | null = null;
          let bz: number | null = null;
          let bd = Infinity;
          for (const h of hostileUnits) {
            const d = Math.hypot(h.x - this.lastPlayerX, h.z - this.lastPlayerZ);
            if (d < bd) { bd = d; bx = h.x; bz = h.z; }
          }
          for (const t of uescTargets) {
            const d = Math.hypot(t.x - this.lastPlayerX, t.z - this.lastPlayerZ);
            if (d < bd) { bd = d; bx = t.x; bz = t.z; }
          }
          if (bx !== null && bz !== null) dispatchArmyOrder('attack', { targetX: bx, targetZ: bz });
        });

        const coreTarget = uescTargets.find((t) => t.priority >= 100);
        const btnAtkHq = document.createElement('button');
        btnAtkHq.type = 'button';
        btnAtkHq.className = 'war-btn sm crimson';
        btnAtkHq.textContent = 'Sector 07 HQ';
        btnAtkHq.addEventListener('click', () => {
          dispatchArmyOrder('attack', {
            targetX: coreTarget ? coreTarget.x : UESC_BASE_CENTER_X,
            targetZ: coreTarget ? coreTarget.z : UESC_BASE_CENTER_Z + 45,
          });
        });

        atkRow.append(btnAtkMap, btnAtkNear, btnAtkHq);
        if (wp) {
          const btnAtkPin = document.createElement('button');
          btnAtkPin.type = 'button';
          btnAtkPin.className = 'war-btn sm';
          btnAtkPin.textContent = '◎ Pin';
          btnAtkPin.addEventListener('click', () => dispatchArmyOrder('attack', { targetX: wp.wx, targetZ: wp.wz }));
          atkRow.appendChild(btnAtkPin);
        }
        atkCard.appendChild(atkRow);
        this.warPaneLeftEl.appendChild(atkCard);

        // 2. FOLLOW PLAYER CARD
        const folCard = document.createElement('div');
        folCard.className = 'war-order-card';
        folCard.innerHTML = `
          <div class="war-order-top">
            <div class="war-order-head-left">
              <span class="ui-icon-ph lg" aria-hidden="true"></span>
              <span class="war-order-name">🏃 FOLLOW PLAYER</span>
            </div>
            <span class="war-order-desc">Escort you in dynamic formation</span>
          </div>
        `;
        const btnFollow = document.createElement('button');
        btnFollow.type = 'button';
        btnFollow.className = 'war-btn primary';
        btnFollow.textContent = `🏃 FOLLOW ME — ESCORT (${targetUnitIds.length} UNIT${targetUnitIds.length === 1 ? '' : 'S'})`;
        btnFollow.addEventListener('click', () => dispatchArmyOrder('follow'));
        folCard.appendChild(btnFollow);
        this.warPaneLeftEl.appendChild(folCard);

        // 3. PATROL AREA CARD
        const patCard = document.createElement('div');
        patCard.className = 'war-order-card';
        const patTop = document.createElement('div');
        patTop.className = 'war-order-top';
        patTop.innerHTML = '<div class="war-order-head-left"><span class="ui-icon-ph lg" aria-hidden="true"></span><span class="war-order-name">🛡 PATROL AREA</span></div>';

        const radSeg = document.createElement('div');
        radSeg.className = 'war-seg';
        for (const r of [15, 25, 40]) {
          const rb = document.createElement('button');
          rb.type = 'button';
          rb.className = `war-seg-btn${this.warPatrolRadiusM === r ? ' active' : ''}`;
          rb.textContent = `${r}m`;
          rb.addEventListener('click', () => {
            this.warPatrolRadiusM = r;
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
          radSeg.appendChild(rb);
        }
        patTop.appendChild(radSeg);
        patCard.appendChild(patTop);

        const patRow = document.createElement('div');
        patRow.className = 'war-hero-row';
        const btnPatMap = document.createElement('button');
        btnPatMap.type = 'button';
        btnPatMap.className = 'war-btn teal';
        btnPatMap.textContent = '🗺 Pick Zone';
        btnPatMap.addEventListener('click', () =>
          this.openMapForWarOrder('patrol', this.transport.getWorldState(), { patrolRadiusM: this.warPatrolRadiusM })
        );
        const btnPatMe = document.createElement('button');
        btnPatMe.type = 'button';
        btnPatMe.className = 'war-btn sm';
        btnPatMe.textContent = 'Around Me';
        btnPatMe.addEventListener('click', () =>
          dispatchArmyOrder('patrol', { targetX: this.lastPlayerX, targetZ: this.lastPlayerZ, patrolRadius: this.warPatrolRadiusM })
        );
        const btnPatBase = document.createElement('button');
        btnPatBase.type = 'button';
        btnPatBase.className = 'war-btn sm';
        btnPatBase.textContent = 'Patrol Base';
        btnPatBase.addEventListener('click', () => {
          const base = this.getPlayerBaseCenter(this.transport.getWorldState());
          dispatchArmyOrder('patrol', { targetX: base.x, targetZ: base.z, patrolRadius: this.warPatrolRadiusM });
        });
        patRow.append(btnPatMap, btnPatMe, btnPatBase);
        patCard.appendChild(patRow);
        this.warPaneLeftEl.appendChild(patCard);

        // 4. HOLD POSITION CARD
        const holdCard = document.createElement('div');
        holdCard.className = 'war-order-card';
        holdCard.innerHTML = `
          <div class="war-order-top">
            <div class="war-order-head-left">
              <span class="ui-icon-ph lg" aria-hidden="true"></span>
              <span class="war-order-name">⚓ HOLD POSITION</span>
            </div>
            <span class="war-order-desc">Guard spot without chasing</span>
          </div>
        `;
        const holdRow = document.createElement('div');
        holdRow.className = 'war-hero-row';
        const btnHoldSpot = document.createElement('button');
        btnHoldSpot.type = 'button';
        btnHoldSpot.className = 'war-btn sm';
        btnHoldSpot.textContent = 'Hold Current Spot';
        btnHoldSpot.addEventListener('click', () => dispatchArmyOrder('hold'));
        const btnHoldMap = document.createElement('button');
        btnHoldMap.type = 'button';
        btnHoldMap.className = 'war-btn sm';
        btnHoldMap.textContent = '🗺 Hold Point on Map';
        btnHoldMap.addEventListener('click', () => this.openMapForWarOrder('hold', this.transport.getWorldState()));
        holdRow.append(btnHoldSpot, btnHoldMap);
        holdCard.appendChild(holdRow);
        this.warPaneLeftEl.appendChild(holdCard);
      }

      // --- RIGHT PANE: FORCE ROSTER ---
      const rosHead = document.createElement('div');
      rosHead.className = 'war-pane-head';
      rosHead.innerHTML = `
        <div>
          <h3 class="war-pane-title">// FORCE ROSTER</h3>
          <div class="war-pane-sub">Click individual units to select a squad</div>
        </div>
      `;
      const selTools = document.createElement('div');
      selTools.className = 'war-hero-row';
      const btnSelAll = document.createElement('button');
      btnSelAll.type = 'button';
      btnSelAll.className = 'war-btn sm';
      btnSelAll.textContent = 'Select All';
      btnSelAll.disabled = friendlyUnits.length === 0;
      btnSelAll.addEventListener('click', () => {
        this.mapRenderer.selectedUnitIds.clear();
        for (const u of friendlyUnits) {
          if (this.warClassFilter === 'all' || u.kind === this.warClassFilter) this.mapRenderer.selectedUnitIds.add(u.id);
        }
        this.updateMapSquadButtons(this.mapRenderer.selectedUnitIds.size);
        this.lastWarRoomSig = '';
        this.renderWarRoom(this.transport.getWorldState());
      });
      const btnClearSel = document.createElement('button');
      btnClearSel.type = 'button';
      btnClearSel.className = 'war-btn sm';
      btnClearSel.textContent = 'Clear';
      btnClearSel.disabled = !hasExplicitSel;
      btnClearSel.addEventListener('click', () => {
        this.mapRenderer.clearUnitSelection();
        this.lastWarRoomSig = '';
        this.renderWarRoom(this.transport.getWorldState());
      });
      selTools.append(btnSelAll, btnClearSel);
      rosHead.appendChild(selTools);
      this.warPaneRightEl.appendChild(rosHead);

      // Quiet Class Filter Segmented Bar
      const classCounts: Record<'all' | EnemyKind, number> = {
        all: friendlyUnits.length,
        spider_bot: 0,
        trooper: 0,
        heavy_trooper: 0,
        siege_walker: 0,
        apex_mech: 0,
      };
      for (const u of friendlyUnits) classCounts[u.kind] = (classCounts[u.kind] ?? 0) + 1;

      const filterSeg = document.createElement('div');
      filterSeg.className = 'war-seg';
      const filters: Array<{ key: 'all' | EnemyKind; label: string }> = [
        { key: 'all', label: `ALL (${classCounts.all})` },
        ...UNIT_BLUEPRINT_ORDER.map((k) => ({ key: k as EnemyKind, label: `${COMBAT_UNIT_SPECS[k].code} (${classCounts[k]})` })),
      ];
      for (const f of filters) {
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = `war-seg-btn${this.warClassFilter === f.key ? ' active' : ''}`;
        fb.textContent = f.label;
        fb.addEventListener('click', () => {
          this.warClassFilter = f.key;
          this.lastWarRoomSig = '';
          this.renderWarRoom(this.transport.getWorldState());
        });
        filterSeg.appendChild(fb);
      }
      this.warPaneRightEl.appendChild(filterSeg);

      const filteredUnits =
        this.warClassFilter === 'all' ? friendlyUnits : friendlyUnits.filter((u) => u.kind === this.warClassFilter);

      if (filteredUnits.length === 0) {
        this.warPaneRightEl.innerHTML += `
          <div class="war-empty-card">
            <div class="war-empty-title">NO UNITS IN FILTER</div>
            <div class="war-empty-sub">Switch to <strong>DEFENSE &amp; PRODUCTION</strong> to configure your UF-01 Fabricator Bays.</div>
          </div>
        `;
      } else {
        const list = document.createElement('div');
        list.className = 'war-list';
        for (const u of filteredUnits) {
          const spec = COMBAT_UNIT_SPECS[u.kind] ?? COMBAT_UNIT_SPECS.trooper;
          const isSel = this.mapRenderer.selectedUnitIds.has(u.id);
          const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)));
          const distM = Math.round(Math.hypot(u.x - this.lastPlayerX, u.z - this.lastPlayerZ));
          const modeTag =
            u.orderMode === 'follow'
              ? { cls: 'follow', txt: '🏃 FOLLOW' }
              : u.orderMode === 'patrol'
                ? { cls: 'patrol', txt: `🛡 PATROL ${Math.round(u.orderPatrolRadius ?? u.patrolRadius)}m` }
                : u.orderMode === 'hold'
                  ? { cls: 'hold', txt: '⚓ HOLD' }
                  : u.orderMode === 'attack' || u.orderX !== undefined
                    ? { cls: 'attack', txt: '⚔ ATTACK' }
                    : { cls: '', txt: 'IDLE' };
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `war-unit-row${isSel ? ' selected' : ''}`;
          row.style.borderLeftColor = spec.accentColor;
          row.innerHTML = `
            <div class="war-unit-meta">
              <div class="war-unit-name">${isSel ? '☑ ' : '☐ '}${spec.code} • ${spec.playerName} • ${Math.round(u.hp)}/${u.maxHp} HP (${distM}m)</div>
              <div class="war-bar"><div class="war-bar-fill" style="width:${hpPct}%;background:${hpPct < 35 ? '#e62e4d' : spec.accentColor}"></div></div>
            </div>
            <span class="war-order-pill ${modeTag.cls}">${modeTag.txt}</span>
          `;
          row.addEventListener('click', () => {
            if (this.mapRenderer.selectedUnitIds.has(u.id)) this.mapRenderer.selectedUnitIds.delete(u.id);
            else this.mapRenderer.selectedUnitIds.add(u.id);
            this.updateMapSquadButtons(this.mapRenderer.selectedUnitIds.size);
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
          list.appendChild(row);
        }
        this.warPaneRightEl.appendChild(list);
      }

    // =========================================================================
    // SUB-VIEW 3: DEFENSE & PRODUCTION (LEFT: UF-01 & SG-01 | RIGHT: IADS & INTEL)
    // =========================================================================
    } else {
      this.warPaneLeftEl.style.borderTop = '3px solid #15d4b6';
      this.warPaneRightEl.style.borderTop = '3px solid #38bdf8';

      // --- LEFT PANE: UF-01 UNIT FABRICATORS & SG-01 DOME SHIELDS ---
      const prodHead = document.createElement('div');
      prodHead.className = 'war-pane-head';
      prodHead.innerHTML = `
        <div>
          <h3 class="war-pane-title">// PRODUCTION &amp; SHIELDS</h3>
          <div class="war-pane-sub">Remote blueprint, rally &amp; dome radius control</div>
        </div>
        <span class="badge">${fabricators.length} UF • ${shields.length} SG</span>
      `;
      this.warPaneLeftEl.appendChild(prodHead);

      // UF-01 Section
      const fabSec = document.createElement('div');
      fabSec.innerHTML = `<div class="war-section-label">UF-01 UNIT FABRICATOR BAYS (${fabricators.length})</div>`;
      if (fabricators.length === 0) {
        fabSec.innerHTML += `
          <div class="war-empty-card" style="padding:18px 16px">
            <div class="war-empty-title">NO UNIT FABRICATORS BUILT</div>
            <div class="war-empty-sub">Build a <strong>UF-01 Unit Fabricator Bay</strong> to manufacture SK-01, FG-02, SB-05 &amp; AM-08 units automatically.</div>
          </div>
        `;
      } else {
        const fList = document.createElement('div');
        fList.className = 'war-list';
        fabricators.forEach((b, idx) => {
          const bp: EnemyKind = b.unitBlueprintId ?? 'spider_bot';
          const spec = COMBAT_UNIT_SPECS[bp];
          const progPct = Math.min(100, Math.round((b.craftProgress / Math.max(0.1, spec.buildTimeSec)) * 100));
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const card = document.createElement('div');
          card.className = 'war-row-card';
          card.innerHTML = `
            <div class="war-row-top">
              <span>UF-01 #${idx + 1} • ${spec.playerName}</span>
              <span style="color:${b.powerStatus === 'powered' ? '#b8e617' : '#ff6b81'}">${b.powerStatus === 'powered' ? `${progPct}%` : 'NO POWER'}</span>
            </div>
            <div class="war-bar"><div class="war-bar-fill" style="width:${progPct}%;background:${spec.accentColor}"></div></div>
            <div class="war-row-meta">Rally Point: (${Math.round(b.unitRallyX ?? c.cx)}, ${Math.round(b.unitRallyZ ?? c.cz)})</div>
          `;
          const ctrl = document.createElement('div');
          ctrl.className = 'war-hero-row';
          ctrl.style.justifyContent = 'space-between';

          const bpSeg = document.createElement('div');
          bpSeg.className = 'war-seg';
          for (const kind of UNIT_BLUEPRINT_ORDER) {
            const ks = COMBAT_UNIT_SPECS[kind];
            const kb = document.createElement('button');
            kb.type = 'button';
            kb.className = `war-seg-btn${kind === bp ? ' active' : ''}`;
            kb.textContent = ks.code;
            kb.addEventListener('click', () => {
              const res = this.transport.sendCommand({
                type: 'SET_UNIT_BLUEPRINT',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                unitKind: kind,
              });
              if (res.message) this.showToast(res.message);
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
            });
            bpSeg.appendChild(kb);
          }

          const rBtns = document.createElement('div');
          rBtns.className = 'war-hero-row';
          const btnRMe = document.createElement('button');
          btnRMe.type = 'button';
          btnRMe.className = 'war-btn sm';
          btnRMe.textContent = 'Rally Here';
          btnRMe.addEventListener('click', () => {
            const res = this.transport.sendCommand({
              type: 'SET_UNIT_RALLY',
              playerId: this.transport.localPlayerId,
              gx: b.gx,
              gz: b.gz,
              rallyX: this.lastPlayerX,
              rallyZ: this.lastPlayerZ,
            });
            if (res.message) this.showToast(res.message);
            this.lastWarRoomSig = '';
            this.renderWarRoom(this.transport.getWorldState());
          });
          const btnRMap = document.createElement('button');
          btnRMap.type = 'button';
          btnRMap.className = 'war-btn sm';
          btnRMap.textContent = '🗺 Map';
          btnRMap.addEventListener('click', () =>
            this.openMapForWarOrder('rally', this.transport.getWorldState(), { rallyTile: { gx: b.gx, gz: b.gz } })
          );
          rBtns.append(btnRMe, btnRMap);
          ctrl.append(bpSeg, rBtns);
          card.appendChild(ctrl);
          fList.appendChild(card);
        });
        fabSec.appendChild(fList);
      }
      this.warPaneLeftEl.appendChild(fabSec);

      // SG-01 Dome Shields Section
      const totalShieldMw = shields.reduce((s, sh) => s + computeShieldPowerMW(sh.targetRadiusM), 0);
      const shSec = document.createElement('div');
      shSec.innerHTML = `<div class="war-section-label">SG-01 DOME SHIELDS (${activeShields.length}/${shields.length} UP • ${totalShieldMw} MW)</div>`;
      if (shields.length === 0) {
        shSec.innerHTML += `
          <div class="war-empty-card" style="padding:18px 16px">
            <div class="war-empty-title">NO DOME SHIELDS BUILT</div>
            <div class="war-empty-sub">Build an <strong>SG-01 Dome Shield Generator</strong> to intercept hostile gunfire, artillery shells &amp; strategic missiles.</div>
          </div>
        `;
      } else {
        const sList = document.createElement('div');
        sList.className = 'war-list';
        shields.forEach((sh, idx) => {
          const b = sh.building;
          const maxHp = b.shieldMaxHp ?? computeShieldMaxHp(sh.targetRadiusM);
          const curHp = Math.round(b.shieldHp ?? 0);
          const hpPct = Math.max(0, Math.min(100, Math.round((curHp / Math.max(1, maxHp)) * 100)));
          const mw = computeShieldPowerMW(sh.targetRadiusM);
          const empSec = Math.ceil(b.empDisabledSec ?? 0);
          const rebootSec = Math.ceil(b.shieldRebootSec ?? 0);
          const stHtml =
            empSec > 0
              ? `<span style="color:#38bdf8">EMP ${empSec}s</span>`
              : b.powerStatus !== 'powered'
                ? '<span style="color:#ff6b81">NO POWER</span>'
                : rebootSec > 0
                  ? `<span style="color:#fbbf24">REBOOT ${rebootSec}s</span>`
                  : `<span style="color:#15d4b6">ONLINE • ${sh.targetRadiusM}m</span>`;
          const card = document.createElement('div');
          card.className = 'war-row-card';
          card.innerHTML = `
            <div class="war-row-top">
              <span>SG-01 #${idx + 1} (${mw} MW)</span>
              <span>${stHtml}</span>
            </div>
            <div class="war-bar"><div class="war-bar-fill" style="width:${hpPct}%;background:#15d4b6"></div></div>
            <div class="war-row-meta">Dome: ${curHp}/${maxHp} HP • Intercepted: ${b.shieldBlockedCount ?? 0}</div>
          `;
          const radSeg = document.createElement('div');
          radSeg.className = 'war-seg';
          for (const p of SHIELD_SIZE_PRESETS) {
            const pb = document.createElement('button');
            pb.type = 'button';
            pb.className = `war-seg-btn${sh.targetRadiusM === p.radiusM ? ' active' : ''}`;
            pb.textContent = `${p.radiusM}m`;
            pb.title = `${p.label}: ${p.radiusM}m (${computeShieldPowerMW(p.radiusM)} MW)`;
            pb.addEventListener('click', () => {
              const res = this.transport.sendCommand({
                type: 'SET_SHIELD_RADIUS',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                radiusM: p.radiusM,
              });
              if (res.message) this.showToast(res.message);
              this.lastWarRoomSig = '';
              this.renderWarRoom(this.transport.getWorldState());
            });
            radSeg.appendChild(pb);
          }
          card.appendChild(radSeg);
          sList.appendChild(card);
        });
        shSec.appendChild(sList);
      }
      this.warPaneLeftEl.appendChild(shSec);

      // --- RIGHT PANE: IADS AIR DEFENSE, TURRETS, SALVAGE & UESC INTEL ---
      const armedCiws = ciwsList.filter(
        (b) => b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0 && getActiveCiwsAmmoProfile(b) !== null
      ).length;
      const lowAmmoCiws = ciwsList.filter((b) => getCiwsTotalAmmo(b) < 25).length;
      const armedTurrets = turrets.filter(
        (b) => b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0 && getActiveTurretAmmoProfile(b) !== null
      ).length;
      const lowAmmoTurrets = turrets.filter((b) => getTurretTotalAmmo(b) < 20).length;
      const damagedForts = Object.values(state.structures).filter(
        (s) => (s.teamId ?? 'player') === myTeam && s.hp !== undefined && s.maxHp !== undefined && s.hp < s.maxHp
      ).length;

      const iadsHead = document.createElement('div');
      iadsHead.className = 'war-pane-head';
      iadsHead.innerHTML = `
        <div>
          <h3 class="war-pane-title">// AIR DEFENSE &amp; INTEL</h3>
          <div class="war-pane-sub">IADS Radar Network, Perimeter Guns &amp; Salvage</div>
        </div>
        <span class="badge" style="color:${onlineRadars.length > 0 ? '#15d4b6' : '#fbbf24'}">${onlineRadars.length > 0 ? 'IADS LINKED' : 'STANDALONE'}</span>
      `;
      this.warPaneRightEl.appendChild(iadsHead);

      const banner = document.createElement('div');
      banner.className = `war-iads-banner${onlineRadars.length > 0 ? ' linked' : ''}`;
      banner.textContent =
        onlineRadars.length > 0
          ? `📡 RADAR DATA-LINK ACTIVE — CIWS ${CIWS_RADAR_RANGE_M}m ENGAGE • ${RADAR_AERIAL_DETECT_RANGE_M}m AERIAL DETECT`
          : `⚠ STANDALONE OPTICS — CIWS ${CIWS_RANGE_M}m (BUILD RD-01 RADAR FOR ${CIWS_RADAR_RANGE_M}m IADS)`;
      this.warPaneRightEl.appendChild(banner);

      const metrics = document.createElement('div');
      metrics.className = 'war-metric-grid';
      metrics.innerHTML = `
        <div class="war-metric-box">
          <div class="war-metric-lbl">RD-01 RADARS</div>
          <div class="war-metric-val" style="color:${onlineRadars.length > 0 ? '#15d4b6' : '#9aa4ae'}">${onlineRadars.length} / ${radars.length}</div>
          <div class="war-metric-sub">${onlineRadars.length > 0 ? 'Smart CIWS de-confliction ON' : 'Build RD-01 to link air defense'}</div>
        </div>
        <div class="war-metric-box">
          <div class="war-metric-lbl">CIWS-01 INTERCEPTORS</div>
          <div class="war-metric-val" style="color:${armedCiws > 0 ? '#38bdf8' : '#9aa4ae'}">${armedCiws} / ${ciwsList.length}</div>
          <div class="war-metric-sub">${lowAmmoCiws > 0 ? `<span style="color:#fbbf24">${lowAmmoCiws} low ammo</span>` : 'Point-defense nominal'}</div>
        </div>
        <div class="war-metric-box">
          <div class="war-metric-lbl">DT-01 / DT-02 TURRETS</div>
          <div class="war-metric-val" style="color:${armedTurrets > 0 ? '#b8e617' : '#9aa4ae'}">${armedTurrets} / ${turrets.length}</div>
          <div class="war-metric-sub">${lowAmmoTurrets > 0 ? `<span style="color:#fbbf24">${lowAmmoTurrets} low ammo</span>` : damagedForts > 0 ? `${damagedForts} damaged walls` : 'Perimeter secure'}</div>
        </div>
        <div class="war-metric-box">
          <div class="war-metric-lbl">50% SALVAGE DROPS</div>
          <div class="war-metric-val" style="color:${salvageCrates.length > 0 ? '#fbbf24' : '#9aa4ae'}">${salvageCrates.length}</div>
          <div class="war-metric-sub">${salvageCrates.length > 0 ? 'Unclaimed building salvage' : 'No destroyed buildings'}</div>
        </div>
      `;
      this.warPaneRightEl.appendChild(metrics);

      if (salvageCrates.length > 0) {
        const btnPinSalvage = document.createElement('button');
        btnPinSalvage.type = 'button';
        btnPinSalvage.className = 'war-btn primary';
        btnPinSalvage.textContent = `◎ Pin Nearest 50% Salvage Crate (${salvageCrates.length})`;
        btnPinSalvage.addEventListener('click', () => {
          let best = salvageCrates[0];
          let bestD = Infinity;
          for (const sc of salvageCrates) {
            const d = Math.hypot(sc.x - this.lastPlayerX, sc.z - this.lastPlayerZ);
            if (d < bestD) { bestD = d; best = sc; }
          }
          const nextWp: MapWaypoint = {
            wx: best.x,
            wz: best.z,
            label: `SLV-50 Salvage (${best.sourceBuildingName})`,
            color: '#fbbf24',
          };
          this.worldMap.setWaypoint(nextWp);
          this.onMapWaypointChanged(nextWp);
          this.showToast(`◎ Pinned nearest 50% Salvage Crate (${Math.round(bestD)}m away)`);
          this.lastWarRoomSig = '';
          this.renderWarRoom(this.transport.getWorldState());
        });
        this.warPaneRightEl.appendChild(btnPinSalvage);
      }

      // Concise Hostile UESC Status Card
      const intelCard = document.createElement('div');
      intelCard.className = 'war-row-card accent-crimson';
      intelCard.innerHTML = `
        <div class="war-row-top">
          <span>HOSTILE UESC SECTOR 07 INTEL</span>
          <span class="war-status-chip crimson">TIER T${war?.escalationTier ?? 0}</span>
        </div>
        <div class="war-row-meta">
          Claimed Nodes: <strong>${assets.claimedNodes}</strong> (${assets.extractionPerMin}/min) • Active Relays: <strong>${relay.activeRelays}/${relay.maxRelays}</strong> • UESC Fabricators: <strong>${assets.fabricatorCount}</strong>
        </div>
      `;
      this.warPaneRightEl.appendChild(intelCard);
    }

    this.warPaneLeftEl.scrollTop = prevLeftScroll;
    this.warPaneRightEl.scrollTop = prevRightScroll;
  }
  public toggleDirectoryModal(state: WorldState): void {
    if (this.directoryOpen) {
      this.closeModals();
    } else {
      this.briefingOpenCardId = null;
      this.briefingModal.classList.add('hidden');
      this.inspectedTile = null;
      this.buildOpen = false;
      this.craftOpen = false;
      this.devDirectorOpen = false;
      this.modalFocusIdx = 0;
      this.inspectorModal.classList.add('hidden');
      this.buildModal.classList.add('hidden');
      this.craftModal.classList.add('hidden');
      this.devDirectorModal.classList.add('hidden');
      this.directoryOpen = true;
      this.lastDirectorySig = '';
      this.directoryModal.classList.remove('hidden');
      this.renderControlsHelp();
      this.onModalChange(true);
      this.renderDirectoryModal(state);
    }
  }

  public openInspector(gx: number, gz: number, state: WorldState): void {
    const b = state.buildings[tileKey(gx, gz)];
    if (!b) return;
    this.briefingOpenCardId = null;
    this.briefingModal.classList.add('hidden');
    this.craftOpen = false;
    this.directoryOpen = false;
    this.buildOpen = false;
    this.devDirectorOpen = false;
    this.modalFocusIdx = 0;
    this.craftModal.classList.add('hidden');
    this.directoryModal.classList.add('hidden');
    this.buildModal.classList.add('hidden');
    this.devDirectorModal.classList.add('hidden');
    this.inspectedTile = { gx, gz };
    this.lastInspectorSig = '';
    this.inspectorModal.classList.remove('hidden');
    this.renderControlsHelp();
    this.onModalChange(true);
    this.renderInspector(state);
  }

  public navigateModal(delta: -1 | 1): void {
    const buttons = this.getModalActionButtons();
    if (buttons.length === 0) return;
    this.modalFocusIdx = (this.modalFocusIdx + delta + buttons.length) % buttons.length;
    this.applyModalFocus(true);
  }

  public confirmModalSelection(): void {
    const buttons = this.getModalActionButtons();
    if (buttons.length === 0) return;
    const clamped = Math.max(0, Math.min(this.modalFocusIdx, buttons.length - 1));
    buttons[clamped]?.click();
  }

  private getModalActionButtons(): HTMLButtonElement[] {
    if (this.buildOpen) {
      return Array.from(this.buildGridEl.querySelectorAll<HTMLButtonElement>('button.btn-equip'));
    }
    const root = this.inspectedTile
      ? this.inspectorBody
      : this.directoryOpen
        ? this.recipeListEl
        : this.craftOpen
          ? this.craftModal
          : null;
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  }

  private applyModalFocus(_scrollIntoView = false): void {
    // Menu focus & hover highlights are driven directly by VirtualGamepadCursor in gamepad mode
  }

  public renderHandEquipment(activeHandItem: HandItemId, activeTool: ToolSelection): void {
    this.activeHandItem = activeHandItem;
    this.activeTool = activeTool;
    const isBuildMode = activeTool !== 'interact';
    const isDismantleMode = activeTool === 'dismantle';

    const isGp = this.inputMode === 'gamepad';
    this.handHudEl.innerHTML = '';
    const hdr = document.createElement('div');
    hdr.className = `hand-hud-header${isDismantleMode ? ' locked-dismantle' : isBuildMode ? ' locked-build' : ''}`;
    hdr.innerHTML = isDismantleMode
      ? `<span>🔒 DISMANTLE GUN</span><span class="hand-hud-hint">${isGp ? '[B / D-DN] EXIT' : '[F / B / ESC] EXIT'}</span>`
      : isBuildMode
        ? `<span>🔒 BUILD GUN LOCKED</span><span class="hand-hud-hint">${isGp ? '[B / D-LEFT] EXIT' : '[B / ESC] EXIT'}</span>`
        : `<span>HANDHELD LOADOUT</span><span class="hand-hud-hint">${isGp ? 'LB/RB • [B] BUILD' : 'SCROLL/Z • [B] BUILD'}</span>`;
    this.handHudEl.appendChild(hdr);

    const localPlayer = this.transport.getWorldState().players[this.transport.localPlayerId];
    const spikeAmmo = localPlayer?.inventory.ammo_kin_spike ?? 0;
    const spikeMag = localPlayer?.spikeGunLoaded ?? 0;
    const pulseAmmo = localPlayer?.inventory.ammo_pulse ?? 0;
    const patchKits = localPlayer?.inventory.eq_patch_kit ?? 0;
    const dropDrills = localPlayer?.inventory.eq_drop_drill ?? 0;
    const clusterCharges = localPlayer?.inventory.ord_cluster ?? 0;
    const deployedClusters = (this.transport.getWorldState().clusterCharges ?? []).length;
    this.lastSpikeAmmoCount = spikeAmmo;
    this.lastSpikeMagCount = spikeMag;
    this.lastPulseAmmoCount = pulseAmmo;
    this.lastPatchKitCount = patchKits;
    this.lastDropDrillCount = dropDrills;
    this.lastClusterCount = clusterCharges;
    this.lastDeployedClusterCount = deployedClusters;

    for (const item of HAND_EQUIPMENT) {
      const isSelected = item.id === activeHandItem;
      const card = document.createElement('div');
      card.className = `hand-slot${isSelected ? ' active' : ''}${isBuildMode ? ' holstered' : ''}`;
      if (isSelected) card.style.borderLeftColor = item.color;
      card.title = `${item.name} (${item.role}) — ${item.desc}`;
      const badgeHtml = isSelected
        ? isBuildMode
          ? '<span class="hand-slot-badge standby">RETURN</span>'
          : '<span class="hand-slot-badge equipped">HELD</span>'
        : '';
      const spikeMagColor = spikeMag >= 2 ? '#b8e617' : spikeMag === 1 ? '#fbbf24' : '#e62e4d';
      const spikeRoleHtml =
        spikeMag === 0 && spikeAmmo === 0
          ? `${item.role} &nbsp;•&nbsp; <span style="color:#e62e4d;font-weight:800">0/2 • NO AMMO</span>`
          : spikeMag === 0
            ? `${item.role} &nbsp;•&nbsp; <span style="color:#e62e4d;font-weight:800">0/2 ${isGp ? '[X]' : '[R]'}</span> <span style="color:#9aa4ae">(${spikeAmmo})</span>`
            : `${item.role} &nbsp;•&nbsp; <span style="color:${spikeMagColor};font-weight:800">${spikeMag}/2</span> <span style="color:#9aa4ae">• ${spikeAmmo} RES</span>`;
      const roleHtml =
        item.id === 'spike_gun'
          ? spikeRoleHtml
          : item.id === 'pulse_rifle'
            ? `${item.role} &nbsp;•&nbsp; <span style="color:${pulseAmmo > 0 ? '#38e8ff' : '#e62e4d'};font-weight:800">${pulseAmmo > 0 ? `${pulseAmmo} PULSE` : 'NO AMMO'}</span>`
            : item.id === 'patch_kit'
              ? `${item.role} &nbsp;•&nbsp; <span style="color:${patchKits > 0 ? '#4ade80' : '#e62e4d'};font-weight:800">${patchKits > 0 ? `${patchKits} KITS` : 'EMPTY'}</span>`
              : item.id === 'drop_drill'
                ? `${item.role} &nbsp;•&nbsp; <span style="color:${dropDrills > 0 ? '#ee6e1e' : '#e62e4d'};font-weight:800">${dropDrills > 0 ? `${dropDrills} UNITS` : 'EMPTY'}</span>`
                : item.id === 'cluster_charge'
                  ? `${item.role} &nbsp;•&nbsp; <span style="color:${clusterCharges > 0 ? '#ff6b81' : '#9aa4ae'};font-weight:800">${clusterCharges > 0 ? `${clusterCharges}` : '0'}</span>${deployedClusters > 0 ? ` <span style="color:#facc15;font-weight:800">[${deployedClusters} ARMED]</span>` : ''}`
                  : item.role;
      card.innerHTML = `
        <div class="hand-slot-icon" style="color:${item.color};border-color:${isSelected ? item.color : 'rgba(236,239,242,0.16)'}">
          <img class="hand-slot-img" src="${getItemIcon(item.iconItemId)}" alt="${item.name}" />
        </div>
        <div class="hand-slot-info">
          <div class="hand-slot-name">${item.name}</div>
          <div class="hand-slot-role">${roleHtml}</div>
        </div>
        ${badgeHtml}
      `;
      card.addEventListener('click', () => this.onSelectHandItem(item.id));
      this.handHudEl.appendChild(card);
    }

    // Build Gun Mode Lock Pill right above the bottom-center building hotbar
    if (isBuildMode) {
      const returnDef = HAND_EQUIPMENT_BY_ID[activeHandItem];
      const modeTitle = isDismantleMode
        ? 'DISMANTLE MODE — BUILD GUN LOCKED'
        : activeTool === 'wire'
          ? 'BUILD GUN — POWER CABLE'
          : `BUILD GUN — ${BUILDINGS[activeTool].name.toUpperCase()}`;
      this.buildModeBannerEl.className = isDismantleMode ? 'dismantle' : '';
      this.buildModeBannerEl.innerHTML = `<span>${modeTitle}</span>`;
      const exitBtn = document.createElement('button');
      exitBtn.className = 'build-exit-btn';
      exitBtn.textContent = isGp ? `B / D-LEFT → ${returnDef.shortName}` : `B / ESC / RMB → ${returnDef.shortName}`;
      exitBtn.addEventListener('click', () => this.onExitBuildMode());
      this.buildModeBannerEl.appendChild(exitBtn);
    } else {
      this.buildModeBannerEl.className = 'hidden';
      this.buildModeBannerEl.innerHTML = '';
    }
  }

  public renderHotbar(activeTool: ToolSelection): void {
    this.activeTool = activeTool;
    this.hotbarEl.innerHTML = '';

    // Quick clickable Build Menu trigger on left of hotbar
    const catBtn = document.createElement('div');
    catBtn.className = 'hotbar-catalog-btn';
    catBtn.innerHTML = `
      <div class="slot-key">${this.inputMode === 'gamepad' ? 'VIEW' : '[Q]'}</div>
      <div class="slot-name">Build Menu</div>
      <div class="slot-cost">${BUILDING_LIST.length} Units</div>
    `;
    catBtn.addEventListener('click', () => this.onRequestBuildCatalog());
    this.hotbarEl.appendChild(catBtn);

    if (this.inputMode === 'gamepad') {
      const lb = document.createElement('div');
      lb.className = 'hotbar-bumper';
      lb.textContent = '◀ LB';
      this.hotbarEl.appendChild(lb);
    }

    for (const slot of HOTBAR_TOOLS) {
      const div = document.createElement('div');
      div.className = `hotbar-slot${slot.id === activeTool ? ' active' : ''}`;

      let titleName = slot.label;
      let costText = '1 Altered Wire';
      let thumbUrl = '';
      let isItemIcon = false;

      if (slot.id === 'wire') {
        titleName = 'Power Cable';
        thumbUrl = getItemIcon('part_cond_cable');
        isItemIcon = true;
      } else {
        const def = BUILDINGS[slot.id];
        titleName = def.name;
        thumbUrl = this.getBuildingThumbnail(slot.id);
        costText = def.costs
          .map((c) => {
            const words = ITEMS[c.item].name.split(' ');
            const shortName = words[words.length - 1];
            return `${c.amount} ${shortName}`;
          })
          .join(', ');
      }

      const keyLabel = this.inputMode === 'gamepad'
        ? (slot.id === activeTool ? 'ACTIVE' : '•')
        : `[${slot.key}]`;

      div.title = `${titleName} — ${costText}`;
      div.setAttribute('aria-label', `${titleName} ${keyLabel}`);
      div.innerHTML = `
        <img class="hotbar-slot-thumb${isItemIcon ? ' is-item' : ''}" src="${thumbUrl}" alt="${titleName}" />
        <span class="hotbar-slot-key">${keyLabel}</span>
      `;
      div.addEventListener('click', () => this.onSelectTool(slot.id));
      this.hotbarEl.appendChild(div);
    }

    if (this.inputMode === 'gamepad') {
      const rb = document.createElement('div');
      rb.className = 'hotbar-bumper';
      rb.textContent = 'RB ▶';
      this.hotbarEl.appendChild(rb);
    }

    // Dedicated [F] / [D-DN] Dismantle Mode toggle button on right of hotbar
    const disBtn = document.createElement('div');
    disBtn.className = `hotbar-dismantle-btn${activeTool === 'dismantle' ? ' active' : ''}`;
    disBtn.innerHTML = `
      <div class="slot-key">${this.inputMode === 'gamepad' ? 'D-DN' : '[F]'}</div>
      <div class="slot-name">Dismantle</div>
      <div class="slot-cost">${activeTool === 'dismantle' ? (this.inputMode === 'gamepad' ? 'RT Delete' : 'LMB Delete') : 'Build Gun'}</div>
    `;
    disBtn.addEventListener('click', () => {
      if (this.activeTool === 'dismantle') {
        this.onExitBuildMode();
      } else {
        this.onSelectTool('dismantle');
      }
    });
    this.hotbarEl.appendChild(disBtn);

    // Keep bottom-left handheld equipment panel & build-mode lock pill in sync
    this.renderHandEquipment(this.activeHandItem, this.activeTool);
  }

  public showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2000);
  }

  public flashDamage(): void {
    this.damageVignetteEl.classList.add('flash');
    if (this.damageFlashTimer) window.clearTimeout(this.damageFlashTimer);
    this.damageFlashTimer = window.setTimeout(() => {
      this.damageVignetteEl.classList.remove('flash');
    }, 180);
  }

  public setTargetPromptHtml(html: string | null, dismantling = false): void {
    if (!html) {
      this.targetPromptEl.classList.add('hidden');
      this.targetPromptEl.classList.remove('dismantling');
    } else {
      this.targetPromptEl.innerHTML = html;
      this.targetPromptEl.classList.remove('hidden');
      this.targetPromptEl.classList.toggle('dismantling', dismantling);
    }
  }

  public setDismantleRingProgress(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    if (clamped <= 0.001) {
      this.dismantleRingEl.classList.add('hidden');
      return;
    }
    const circumference = 2 * Math.PI * 19; // matches r="19" in index.html
    this.dismantleRingFillEl.style.strokeDasharray = `${circumference.toFixed(2)}`;
    this.dismantleRingFillEl.style.strokeDashoffset = `${(circumference * (1 - clamped)).toFixed(2)}`;
    this.dismantleRingEl.classList.remove('hidden');
  }

  public triggerHealFlash(): void {
    this.healVignetteEl.classList.add('flash');
    if (this.healFlashTimer) window.clearTimeout(this.healFlashTimer);
    this.healFlashTimer = window.setTimeout(() => {
      this.healVignetteEl.classList.remove('flash');
    }, 280);
  }

  public updateHUD(
    state: WorldState,
    streamStats?: StreamingStats,
    perfStats?: { fps: number; drawCalls: number; triangles: number }
  ): void {
    const buildings = Object.values(state.buildings);
    const inTransit = buildings.reduce((sum, b) => sum + b.beltItems.length, 0);

    // Aggregate player-team power generation & demand for top telemetry pill (exclude hostile UESC grids!)
    let totalCap = 0;
    let totalDemand = 0;
    let anyOverload = false;
    for (const b of buildings) {
      if ((b.teamId ?? 'player') !== 'player') continue;
      let draw = POWER_SPECS[b.type].demandMW;
      if (b.overclockCores > 0 && draw > 0) {
        draw = Math.round(draw * getOverclockPowerMult(b.overclockCores));
      }
      totalDemand += draw;
      if (b.type === 'solar_panel') {
        totalCap += POWER_SPECS[b.type].capacityMW;
      } else if (b.type === 'biomass_burner' && b.fuelBurnRemaining > 0) {
        totalCap += POWER_SPECS[b.type].capacityMW;
      } else if (b.type === 'coal_generator' && b.fuelBurnRemaining > 0 && (b.fluidBuffers.fld_coolant ?? 0) >= 0.05) {
        totalCap += POWER_SPECS[b.type].capacityMW;
      } else if (
        b.type === 'fuel_generator' &&
        Object.keys(LIQUID_GENERATOR_FUELS).some((fid) => (b.fluidBuffers[fid] ?? 0) >= 0.05)
      ) {
        totalCap += POWER_SPECS[b.type].capacityMW;
      } else if (b.type === 'fission_reactor' && b.fuelBurnRemaining > 0 && (b.fluidBuffers.fld_coolant ?? 0) >= 0.2) {
        totalCap += POWER_SPECS[b.type].capacityMW;
      }
      if (b.powerStatus === 'overloaded') anyOverload = true;
    }

    // Live Geiger radiation hazard detector (inventory + proximity to Isotope deposits or Fission Reactors)
    const localPlayer = state.players[this.transport.localPlayerId];
    if (localPlayer) {
      const hp = Math.ceil(localPlayer.hp ?? 100);
      const maxHp = Math.round(localPlayer.maxHp ?? 100);
      const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
      const regenCap = Math.min(maxHp, localPlayer.regenCapHp ?? maxHp);
      const regenCapPct = Math.max(hpPct, Math.min(100, (regenCap / Math.max(1, maxHp)) * 100));
      this.playerHpTextEl.textContent = `${hp} / ${maxHp}`;
      this.playerHpRegenCapEl.style.width = `${regenCapPct}%`;
      this.playerHpRegenCapEl.style.opacity = regenCap > localPlayer.hp + 0.5 ? '1' : '0';
      this.playerHpFillEl.style.width = `${hpPct}%`;
      this.playerHpFillEl.className = `hp-hud-fill${hpPct <= 30 ? ' low' : hpPct <= 60 ? ' mid' : ''}`;
      this.playerHpHudEl.classList.toggle('low', hpPct <= 30);
    }
    if (localPlayer) {
      const rad = computePlayerRadiationExposure(state, localPlayer);
      if (rad.inRadiation) {
        this.statRadEl.classList.remove('hidden');
        if (rad.shield.fullySealed) {
          this.statRadEl.textContent = `☢ RAD • ${rad.sourceLabel} (SUIT+HELMET SEALED)`;
          this.statRadEl.style.background = '#173026';
          this.statRadEl.style.color = '#15d4b6';
          this.statRadEl.style.borderColor = '#15d4b6';
          this.radVignetteEl.style.opacity = String((rad.intensity * 0.12).toFixed(2));
        } else {
          const dpsStr = rad.effectiveDamagePerSec.toFixed(1);
          const missingGear = !rad.shield.hasSuit && !rad.shield.hasHelmet
            ? 'EQUIP HAZARD SUIT + HELMET [TAB]'
            : !rad.shield.hasHelmet
              ? '65% SHIELD • EQUIP HELMET [TAB]'
              : '25% SHIELD • EQUIP HAZARD SUIT [TAB]';
          this.statRadEl.textContent = `☢ RAD -${dpsStr} HP/S (${rad.sourceLabel}) • ${missingGear}`;
          this.statRadEl.style.background = '#3f1d24';
          this.statRadEl.style.color = '#facc15';
          this.statRadEl.style.borderColor = '#e62e4d';
          const pulse = 0.85 + Math.sin(performance.now() * 0.008) * 0.15;
          const vigStrength = (0.28 + rad.intensity * 0.6) * (1 - rad.shield.shieldFraction * 0.45) * pulse;
          this.radVignetteEl.style.opacity = String(Math.min(0.9, vigStrength).toFixed(2));
          if (!this.wasInRadiation) {
            this.showToast(`☢ IONIZING RADIATION (${rad.sourceLabel})! Equip Hazard Suit + Helmet [Tab]`);
            this.transport.sendCommand({
              type: 'MARK_TUTORIAL_FLAG',
              playerId: this.transport.localPlayerId,
              flag: 'enteredRadiation',
            });
          }
        }
        this.wasInRadiation = true;
      } else {
        this.statRadEl.classList.add('hidden');
        this.radVignetteEl.style.opacity = '0';
        this.wasInRadiation = false;
      }
    } else {
      this.statRadEl.classList.add('hidden');
      this.radVignetteEl.style.opacity = '0';
      this.wasInRadiation = false;
    }

    // Live Toxic Spire spreading ground-fog detector (Blighted Gas Marsh & Crimson Fungal Ravine) & ramping corrosive screen vignette
    if (localPlayer) {
      const gas = getToxicGasExposureAt(localPlayer.x, localPlayer.z, state.toxicSpireFog, localPlayer.y);
      const isFungalGas = gas.nearestSpire?.variant === 'fungal_mycelium';
      const masked =
        localPlayer.equipment?.head === 'eq_gasmask' || localPlayer.equipment?.body === 'eq_hazmat';
      if (gas.inGas) {
        this.statGasEl.classList.remove('hidden');
        this.gasVignetteEl.classList.toggle('crimson', isFungalGas);
        if (masked) {
          this.statGasEl.textContent = isFungalGas
            ? '☣ CRIMSON SPORE FOG (FILTERED — SAFE)'
            : '☣ TOXIC FOG (FILTERED — SAFE)';
          this.statGasEl.style.background = '#173026';
          this.statGasEl.style.color = '#15d4b6';
          this.statGasEl.style.borderColor = '#15d4b6';
          this.gasVignetteEl.style.opacity = String((gas.intensity * 0.16).toFixed(2));
        } else {
          const dps = localPlayer.toxicDamagePerSec ?? 0;
          const expSec = localPlayer.toxicExposureSec ?? 0;
          if (dps >= 18) {
            this.statGasEl.textContent = `☣ LETHAL MIASMA (${dps.toFixed(1)} HP/s) — GET OUT!`;
            this.statGasEl.style.background = '#5c121e';
            this.statGasEl.style.color = '#fecdd3';
            this.statGasEl.style.borderColor = '#e02446';
          } else if (dps >= 7) {
            this.statGasEl.textContent = `☣ CORROSIVE BUILDUP (${dps.toFixed(1)} HP/s) — RETREAT OR MASK [TAB]`;
            this.statGasEl.style.background = '#4d2210';
            this.statGasEl.style.color = '#fde047';
            this.statGasEl.style.borderColor = '#f97316';
          } else if (isFungalGas) {
            this.statGasEl.textContent = `☣ CRIMSON SPORE FOG (${dps.toFixed(1)} HP/s) — EQUIP GAS MASK [TAB]`;
            this.statGasEl.style.background = '#471422';
            this.statGasEl.style.color = '#fda4af';
            this.statGasEl.style.borderColor = '#e62e4d';
          } else {
            this.statGasEl.textContent = `☣ TOXIC FOG (${dps.toFixed(1)} HP/s) — EQUIP GAS MASK [TAB]`;
            this.statGasEl.style.background = '#3b2d14';
            this.statGasEl.style.color = '#d9f99d';
            this.statGasEl.style.borderColor = '#a3e635';
          }
          const vig = Math.min(0.92, 0.28 + gas.intensity * 0.35 + Math.min(1, expSec / 4.0) * 0.32);
          this.gasVignetteEl.style.opacity = String(vig.toFixed(2));
          if (!this.wasInToxicGas) {
            this.showToast(
              isFungalGas
                ? '☣ CRIMSON SPORE FOG! Damage ramps quickly — retreat or equip Gas Mask [Tab]'
                : '☣ TOXIC SPIRE FOG! Damage ramps quickly — retreat or equip Gas Mask [Tab]'
            );
            this.transport.sendCommand({
              type: 'MARK_TUTORIAL_FLAG',
              playerId: this.transport.localPlayerId,
              flag: 'enteredToxicGas',
            });
          }
        }
        this.wasInToxicGas = true;
      } else {
        this.statGasEl.classList.add('hidden');
        this.gasVignetteEl.style.opacity = '0';
        this.gasVignetteEl.classList.remove('crimson');
        this.wasInToxicGas = false;
      }
    }

    this.statPowerEl.textContent = anyOverload
      ? `⚡ OVERLOAD ${totalDemand}/${totalCap} MW`
      : `⚡ ${totalDemand} / ${totalCap} MW`;
    this.statPowerEl.className = `power-stat${anyOverload || (totalDemand > 0 && totalCap === 0) ? ' warn' : ''}`;

    // Phase 6 Military Victory Ceremony trigger once UESC Sector 07 Command Core is destroyed!
    if (state.warState?.uescDefeated && !this.victoryDismissed) {
      const vicModal = document.getElementById('victory-modal');
      if (vicModal && vicModal.classList.contains('hidden')) {
        const statsEl = document.getElementById('victory-stats-grid');
        if (statsEl) {
          const allies = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'player').length;
          const missilesFired = Object.values(state.buildings).reduce((s, b) => s + (b.missilesLaunched ?? 0), 0);
          const artyFired = Object.values(state.buildings).reduce((s, b) => s + (b.artilleryShotsFired ?? 0), 0);
          statsEl.innerHTML = `
            <div class="storage-topbar"><div><div class="recipe-meta">UESC RAIDS REPELLED</div><strong>${state.warState.raidsLaunched}</strong></div></div>
            <div class="storage-topbar"><div><div class="recipe-meta">ACTIVE FRIENDLY ARMY</div><strong style="color:#b8e617">${allies} UNITS</strong></div></div>
            <div class="storage-topbar"><div><div class="recipe-meta">STRATEGIC MISSILES</div><strong style="color:#e62e4d">${missilesFired} LAUNCHED</strong></div></div>
            <div class="storage-topbar"><div><div class="recipe-meta">ARTILLERY SALVOS</div><strong style="color:#f97316">${artyFired} SHELLS</strong></div></div>
          `;
        }
        vicModal.classList.remove('hidden');
        this.onModalChange(true);
      }
    }

    const activePhase = ORBITAL_DCON_PHASES.find((ph) => ph.phase === state.progression.orbitalPhase);
    const rocket = state.progression.orbitalRocket;
    if (rocket) {
      if (rocket.launchSeq > this.lastRocketLaunchSeq) {
        this.lastRocketLaunchSeq = rocket.launchSeq;
        this.showToast(
          `🚀 DCON-P${rocket.launchedPhase} ROCKET LAUNCHING TO ORBIT — RETURNING IN ~30s`
        );
      } else if (rocket.phase === 'descending' && this.lastRocketPhase !== 'descending') {
        this.showToast(`🔥 DCON ROCKET DROPPING FROM ORBIT — RETRO-BURN LANDING ON PAD`);
      } else if (rocket.phase === 'docked' && this.lastRocketPhase === 'touchdown') {
        this.showToast(`✓ DCON ROCKET LANDED & LOCKED — READY FOR NEXT PAYLOAD`);
      }
      this.lastRocketPhase = rocket.phase;
    }

    if (rocket && rocket.phase !== 'docked') {
      const eta = Math.max(1, Math.ceil(rocket.returnEtaSec));
      if (rocket.phase === 'ignition') {
        this.statOrbitalEl.textContent = `🚀 DCON-P${rocket.launchedPhase} IGNITION`;
      } else if (rocket.phase === 'ascending') {
        this.statOrbitalEl.textContent = `🚀 DCON-P${rocket.launchedPhase} LIFTOFF`;
      } else if (rocket.phase === 'in_orbit') {
        this.statOrbitalEl.textContent = `🛰 ROCKET IN ORBIT • ${eta}s`;
      } else if (rocket.phase === 'descending') {
        this.statOrbitalEl.textContent = `🔥 ROCKET LANDING • ${eta}s`;
      } else {
        this.statOrbitalEl.textContent = `✓ DCON CLAMP LOCK`;
      }
    } else if (state.progression.charterCompleted) {
      this.statOrbitalEl.textContent = '★ CHARTER LAUNCHED';
    } else if (activePhase) {
      const doneCount = activePhase.requirements.reduce(
        (sum, r) => sum + Math.min(getScaledPhaseTarget(r.fullCharterCount), state.progression.phaseSubmitted[r.itemId] ?? 0),
        0
      );
      const totalReq = activePhase.requirements.reduce((sum, r) => sum + getScaledPhaseTarget(r.fullCharterCount), 0);
      this.statOrbitalEl.textContent = `${activePhase.code}: ${doneCount}/${totalReq}`;
    }

    if (streamStats) {
      const perfPart = perfStats
        ? ` • ${Math.round(perfStats.fps)} FPS • ${perfStats.drawCalls} DC`
        : '';
      this.statChunksEl.textContent = `View: ${streamStats.visibleChunks}/${streamStats.loadedChunks} Chunks${perfPart}`;
    }
    this.statTickEl.textContent = `Tick: ${state.tick}`;
    this.statBuildingsEl.textContent = `Buildings: ${buildings.length}`;
    this.statItemsEl.textContent = `On Belts: ${inTransit}`;

    const curSpikeAmmo = localPlayer?.inventory.ammo_kin_spike ?? 0;
    const curSpikeMag = localPlayer?.spikeGunLoaded ?? 0;
    const curPulseAmmo = localPlayer?.inventory.ammo_pulse ?? 0;
    const curPatchKits = localPlayer?.inventory.eq_patch_kit ?? 0;
    const curDropDrills = localPlayer?.inventory.eq_drop_drill ?? 0;
    const curClusters = localPlayer?.inventory.ord_cluster ?? 0;
    const curDeployedClusters = (state.clusterCharges ?? []).length;
    if (
      curSpikeAmmo !== this.lastSpikeAmmoCount ||
      curSpikeMag !== this.lastSpikeMagCount ||
      curPulseAmmo !== this.lastPulseAmmoCount ||
      curPatchKits !== this.lastPatchKitCount ||
      curDropDrills !== this.lastDropDrillCount ||
      curClusters !== this.lastClusterCount ||
      curDeployedClusters !== this.lastDeployedClusterCount
    ) {
      this.renderHandEquipment(this.activeHandItem, this.activeTool);
    }

    const isSandbox = state.gameMode === 'sandbox';
    const playerTeam: TeamId = localPlayer?.teamId ?? 'player';
    this.mapRenderer.setActiveTeamId(playerTeam);
    this.devToolsBtnEl.classList.toggle('hidden', !isSandbox);
    this.devToolsBtnEl.classList.toggle('uesc-mode', isSandbox && playerTeam === 'uesc');
    this.devPassivePillEl.classList.toggle('hidden', !(isSandbox && state.devEnemyAggression !== true));
    this.devFactionPillEl.classList.toggle('hidden', !(isSandbox && playerTeam === 'uesc'));

    // Update top-right Objective Tracker, Slide-In Briefing Pop-Up & Guide Unread Badge
    this.updateGuidanceHud(state);

    if (this.inspectedTile) {
      this.renderInspector(state);
    } else if (this.devDirectorOpen || this.briefingOpenCardId !== null) {
      // Dev director & spotlight briefing cards update on explicit button clicks
    } else if (this.craftOpen) {
      if (this.activeHubTab === 'map') {
        this.renderMapSidebar();
      } else if (this.activeHubTab === 'war') {
        this.renderWarRoom(state);
      } else if (this.activeHubTab === 'milestones' || this.activeHubTab === 'manual' || this.activeHubTab === 'saves') {
        this.updateTerminalProgressBadges(state);
      } else {
        const pct = Math.round(this.worldMap.getExploredRatio() * 100);
        this.hubMapExploredBadgeEl.textContent = `${pct}%`;
        this.renderCraftModal(state);
      }
    } else if (this.directoryOpen) {
      this.renderDirectoryModal(state);
    } else if (this.buildOpen) {
      const invSig = JSON.stringify(state.players[this.transport.localPlayerId]?.inventory ?? {});
      if (invSig !== this.lastBuildInvSig) {
        this.lastBuildInvSig = invSig;
        this.renderBuildCatalog(state);
      }
    }
  }

  private getAvailableBuildList(state: WorldState): BuildingDef[] {
    const player = state.players[this.transport.localPlayerId];
    if (state.gameMode === 'sandbox' && (player?.teamId ?? 'player') === 'uesc') {
      return ALL_BUILDING_LIST;
    }
    return BUILDING_LIST;
  }

  private renderBuildCategories(): void {
    const buildList = this.getAvailableBuildList(this.transport.getWorldState());
    this.buildCategoriesEl.innerHTML = '';

    if (this.inputMode === 'gamepad') {
      const lb = document.createElement('span');
      lb.className = 'xb-shoulder';
      lb.textContent = 'LB';
      this.buildCategoriesEl.appendChild(lb);
    }

    for (const cat of BUILDING_CATEGORIES) {
      const count = cat.id === 'all'
        ? buildList.length
        : buildList.filter((b) => b.category === cat.id).length;

      const btn = document.createElement('button');
      btn.className = `cat-tab${this.buildCategory === cat.id ? ' active' : ''}`;
      btn.textContent = `${cat.label} (${count})`;
      btn.addEventListener('click', () => {
        this.buildCategory = cat.id;
        this.modalFocusIdx = 0;
        this.renderBuildCatalog(this.transport.getWorldState());
      });
      this.buildCategoriesEl.appendChild(btn);
    }

    if (this.inputMode === 'gamepad') {
      const rb = document.createElement('span');
      rb.className = 'xb-shoulder';
      rb.textContent = 'RB';
      this.buildCategoriesEl.appendChild(rb);
    }
  }

  private renderBuildCatalog(state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    const buildList = this.getAvailableBuildList(state);
    this.lastBuildInvSig = JSON.stringify(player?.inventory ?? {});
    this.renderBuildCategories();

    const filtered = buildList
      .filter((b) => {
        if (this.buildCategory !== 'all' && b.category !== this.buildCategory) return false;
        if (this.buildSearchQuery) {
          const hay = `${b.name} ${b.code} ${b.category} ${b.specs} ${b.shortDesc}`.toLowerCase();
          return hay.includes(this.buildSearchQuery);
        }
        return true;
      })
      .sort((a, b) => {
        const ua = isBuildingUnlocked(state, a.type) ? 0 : 1;
        const ub = isBuildingUnlocked(state, b.type) ? 0 : 1;
        return ua - ub;
      });

    const unlockedCount = buildList.filter((b) => isBuildingUnlocked(state, b.type)).length;
    this.buildCountBadgeEl.textContent = state.progression.sandboxUnlockAll
      ? `${filtered.length} / ${buildList.length} UNITS`
      : `${unlockedCount} / ${buildList.length} UNLOCKED`;
    this.buildGridEl.innerHTML = '';

    if (filtered.length === 0) {
      this.buildGridEl.innerHTML = '<div class="recipe-meta">No blueprints match your filter.</div>';
      return;
    }

    for (const def of filtered) {
      const card = document.createElement('div');
      const unlocked = isBuildingUnlocked(state, def.type);
      const isEquipped = unlocked && this.activeTool === def.type;
      card.className = `build-card${isEquipped ? ' equipped' : ''}${unlocked ? '' : ' locked-blueprint'}`;

      const stripeColor = unlocked ? def.color : '#475569';
      const thumbUrl = this.getBuildingThumbnail(def.type);
      const reqMilestone = unlocked ? null : getBuildingUnlockMilestone(def.type);
      const costsHtml = def.costs
        .map((c) => {
          const have = player?.inventory[c.item] ?? 0;
          const ok = have >= c.amount;
          return `<span class="cost-chip ${ok ? 'ok' : 'short'}"><img class="cost-chip-icon" src="${getItemIcon(c.item)}" alt="${ITEMS[c.item].name}" />${ITEMS[c.item].name} ${have}/${c.amount}</span>`;
        })
        .join('');

      card.innerHTML = `
        <div class="build-card-stripe" style="background:${stripeColor}"></div>
        <div>
          <div class="build-card-top">
            <div class="build-name">${unlocked ? '' : '🔒 '}${def.name}</div>
            <span class="build-tier">T${def.tier}</span>
          </div>
          <div class="build-thumb-wrap">
            <img class="build-thumb" src="${thumbUrl}" alt="${def.name}" />
            <span class="build-thumb-code">${def.code}</span>
            <span class="build-thumb-cat">${def.category}</span>
          </div>
          <div class="build-specs">${def.specs}</div>
          <div class="build-desc">${def.shortDesc}</div>
        </div>
        <div class="build-costs">${costsHtml}</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'build-actions';

      if (unlocked) {
        const equipBtn = document.createElement('button');
        equipBtn.className = 'btn btn-equip';
        equipBtn.textContent = isEquipped ? 'Equipped — Place' : 'Equip & Place';
        equipBtn.addEventListener('click', () => {
          this.onSelectTool(def.type);
          this.closeModals();
          this.showToast(`Equipped ${def.name}`);
        });
        actions.appendChild(equipBtn);

        const pinBtn = document.createElement('button');
        pinBtn.className = 'btn secondary';
        const existingSlot = HOTBAR_TOOLS.find((s) => s.id === def.type);
        pinBtn.textContent = existingSlot ? `Slot ${existingSlot.key}` : 'Pin Slot';
        pinBtn.title = 'Pin this blueprint into your active build hotbar slot';
        pinBtn.addEventListener('click', () => {
          this.pinBuildingToHotbar(def.type);
          this.renderBuildCatalog(state);
        });
        actions.appendChild(pinBtn);
      } else {
        const lockBtn = document.createElement('button');
        lockBtn.className = 'btn secondary';
        lockBtn.style.width = '100%';
        lockBtn.style.whiteSpace = 'nowrap';
        lockBtn.style.overflow = 'hidden';
        lockBtn.style.textOverflow = 'ellipsis';
        lockBtn.textContent = reqMilestone
          ? `🔒 Unlock: ${reqMilestone.code} — ${reqMilestone.name}`
          : '🔒 Locked — View Milestones';
        lockBtn.title = lockBtn.textContent;
        lockBtn.addEventListener('click', () => {
          const st = this.transport.getWorldState();
          if (reqMilestone) this.selectedMilestoneId = reqMilestone.id;
          this.closeModals();
          this.setRunnerHubTab('milestones', st);
          this.toggleCraftModal(st);
        });
        actions.appendChild(lockBtn);
      }

      card.appendChild(actions);
      this.buildGridEl.appendChild(card);
    }

    this.applyModalFocus();
  }

  private pinBuildingToHotbar(type: BuildingType): void {
    const existing = HOTBAR_TOOLS.find((s) => s.id === type);
    if (existing) {
      this.onSelectTool(type);
      this.showToast(`${BUILDINGS[type].name} is on Slot [${existing.key}]`);
      return;
    }
    // Pin into active build slot (1..8), defaulting to slot 8 if not currently on a hotbar slot
    const activeIdx = HOTBAR_TOOLS.findIndex((s) => s.id === this.activeTool);
    const targetIdx = activeIdx >= 1 ? activeIdx : HOTBAR_TOOLS.length - 1;
    HOTBAR_TOOLS[targetIdx] = {
      key: HOTBAR_TOOLS[targetIdx].key,
      id: type,
      label: BUILDINGS[type].name.split(' ')[0],
    };
    this.onSelectTool(type);
    this.showToast(`Pinned ${BUILDINGS[type].name} to Slot [${HOTBAR_TOOLS[targetIdx].key}]`);
  }

  private bagToStacks(
    bag: Partial<Record<ItemId, number>>,
    slotCount: number,
    stackSize: number | 'item' = STORAGE_STACK_SIZE
  ): Array<ItemStack | null> {
    const slots: Array<ItemStack | null> = [];
    for (const [k, rawCount] of Object.entries(bag)) {
      let remaining = rawCount ?? 0;
      const item = k as ItemId;
      const maxPerSlot = stackSize === 'item' ? ITEMS[item]?.stackSize ?? STORAGE_STACK_SIZE : stackSize;
      while (remaining > 0 && slots.length < slotCount) {
        const count = Math.min(remaining, maxPerSlot);
        slots.push({ item, count });
        remaining -= count;
      }
    }
    while (slots.length < slotCount) {
      slots.push(null);
    }
    return slots;
  }

  /**
   * Builds a single visual icon slot for any grid inventory (Player, Crate, Smelter, Fabricator,
   * Assembler, Miner, or Biomass Burner) — picture + corner count + fill bar, zero cluttering words.
   */
  private createIconSlot(opts: {
    index: number;
    stack: ItemStack | null;
    maxStack?: number;
    ghostItem?: ItemId;
    disabled?: boolean;
    hint?: string;
    onClick?: () => void;
  }): HTMLElement {
    const maxStack = opts.maxStack ?? STORAGE_STACK_SIZE;
    const idxStr = String(opts.index + 1).padStart(2, '0');

    if (opts.stack && opts.stack.count > 0) {
      const def = ITEMS[opts.stack.item];
      const pct = Math.min(100, (opts.stack.count / maxStack) * 100);
      const isRad = Boolean(def.radiationLevel && def.radiationLevel !== 'NONE');
      const isHazard = isRad || def.category === 'nuclear' || def.category === 'ammo';
      const isEquip = isEquippableItem(def.id);
      const tierClass = isHazard
        ? 'tier-hazard'
        : def.isOrbitalPhasePart || def.category === 'quantum' || def.category === 'orbital' || def.layer >= 6
          ? 'tier-epic'
          : def.form !== 'SOLID' || def.category === 'electronics' || def.category === 'fuel' || def.layer >= 4
            ? 'tier-rare'
            : isEquip || def.category === 'equipment' || def.category === 'bio' || def.layer >= 2
              ? 'tier-uncommon'
              : 'tier-common';
      const headerTag = isRad
        ? 'RAD'
        : def.sinkPoints != null && def.sinkPoints > 0
          ? `◈${def.sinkPoints >= 1000 ? `${(def.sinkPoints / 1000).toFixed(1)}K` : def.sinkPoints}`
          : isEquip
            ? 'GEAR'
            : `T${def.layer}`;
      const el = document.createElement(opts.onClick ? 'button' : 'div');
      el.className = `${opts.onClick ? 'btn ' : ''}inv-slot filled ${tierClass}`;
      if (opts.onClick && opts.disabled) {
        (el as HTMLButtonElement).disabled = true;
      }
      el.title = `${def.name} (${opts.stack.count}/${maxStack})${opts.hint ? ` — ${opts.hint}` : ''}`;
      el.innerHTML = `
        <span class="slot-tier-bar"><span class="slot-tier-tag">${headerTag}</span><span class="slot-tier-pips" aria-hidden="true"></span></span>
        <img class="inv-slot-img" src="${getItemIcon(opts.stack.item)}" alt="${def.name}" />
        <span class="inv-slot-count">×${opts.stack.count}</span>
        <span class="storage-stack-bar"><span style="width:${pct}%"></span></span>
      `;
      if (opts.onClick) {
        el.addEventListener('click', opts.onClick);
      }
      return el;
    }

    const empty = document.createElement('div');
    empty.className = `inv-slot empty${opts.ghostItem ? ' has-ghost' : ''}`;
    if (opts.ghostItem) {
      const gDef = ITEMS[opts.ghostItem];
      empty.title = `Empty slot — accepts ${gDef.name}`;
      empty.innerHTML = `
        <span class="slot-idx">${idxStr}</span>
        <img class="inv-slot-img ghost" src="${getItemIcon(opts.ghostItem)}" alt="${gDef.name}" />
      `;
    } else {
      empty.innerHTML = `<span class="slot-idx">${idxStr}</span>`;
    }
    return empty;
  }

  private renderInspector(state: WorldState): void {
    if (!this.inspectedTile) return;
    const { gx, gz } = this.inspectedTile;
    const b = state.buildings[tileKey(gx, gz)];
    if (!b) {
      this.closeModals();
      return;
    }
    const def = BUILDINGS[b.type];
    this.inspectorTitle.textContent =
      b.type === 'train_station'
        ? `${b.stationName ?? 'STATION-01'} // ${def.name}`
        : `${def.name} (${gx}, ${gz})`;

    // Never tear down DOM while user is typing in a station/train name input!
    const activeEl = document.activeElement;
    if (activeEl && this.inspectorBody.contains(activeEl) && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT')) {
      return;
    }

    const player = state.players[this.transport.localPlayerId];
    const sig = JSON.stringify({
      type: b.type,
      recipeId: b.recipeId,
      inputs: b.inputs,
      outputs: b.outputs,
      fluidBuffers: Object.fromEntries(
        Object.entries(b.fluidBuffers).map(([k, v]) => [k, Math.round((v ?? 0) * 10)])
      ),
      storageSlots: b.storageSlots,
      fuelInventory: b.fuelInventory,
      powerStatus: b.powerStatus,
      gridCapacityMW: b.gridCapacityMW,
      gridDemandMW: b.gridDemandMW,
      fuelActive: b.fuelBurnRemaining > 0,
      powerLines: isPowerPoleType(b.type) ? state.powerLines.length : 0,
      overclockCores: b.overclockCores,
      trainStation:
        b.type === 'train_station'
          ? {
              stName: b.stationName,
              stMode: b.stationTransferMode,
              stTab: this.activeStationTab,
              dockAct: b.stationDockAction,
              dockActive: (b.stationDockProgress ?? 0) > 0.001 && Boolean(b.stationDockAction),
              dockId: b.stationDockedConsistId,
              selCon: this.selectedTrainConsistId,
              stations: Object.values(state.buildings)
                .filter((sb) => sb.type === 'train_station')
                .map((sb) => `${tileKey(sb.gx, sb.gz)}:${sb.stationName}:${sb.stationTransferMode}`),
              consists: (state.trainConsists ?? []).map((c) => ({
                id: c.id,
                n: c.trainNumber,
                nm: c.name,
                ap: c.autopilot,
                st: c.status,
                idx: c.currentStopIndex,
                tt: c.timetable,
                cars: c.carOrder.length,
              })),
            }
          : null,
      shield:
        b.type === 'shield_generator'
          ? {
              r: b.shieldRadiusM,
              curR: Math.round(b.shieldCurrentRadiusM ?? 0),
              hpBucket: Math.round((b.shieldHp ?? 0) / 25),
              reboot: Math.ceil(b.shieldRebootSec ?? 0),
              blocked: b.shieldBlockedCount ?? 0,
            }
          : null,
      progression:
        b.type === 'orbital_uplink'
          ? {
              orbitalPhase: state.progression.orbitalPhase,
              phaseSubmitted: state.progression.phaseSubmitted,
              charterCompleted: state.progression.charterCompleted,
              rocketPhase: state.progression.orbitalRocket?.phase ?? 'docked',
              rocketEta: Math.ceil(state.progression.orbitalRocket?.returnEtaSec ?? 0),
            }
          : b.type === 'sink' || b.type === 'telemetry_lab'
            ? state.progression
            : null,
      playerInv: player?.inventory ?? {},
    });

    // Update live progress/burn bars in-place without rebuilding DOM while user clicks slots
    if (sig === this.lastInspectorSig && this.inspectorBody.children.length > 0) {
      this.updateInspectorLiveBars(b, state);
      return;
    }
    this.lastInspectorSig = sig;

    const container = document.createElement('div');

    // Power status banner for powered production/extraction/defense/sink machines
    if (
      isMinerType(b.type) ||
      b.type === 'fluid_extractor' ||
      b.type === 'well_pressurizer' ||
      isProcessorBuilding(b.type) ||
      isTurretType(b.type) ||
      b.type === 'radar_tower' ||
      b.type === 'unit_fabricator' ||
      b.type === 'artillery_battery' ||
      b.type === 'missile_silo' ||
      b.type === 'point_defense' ||
      b.type === 'shield_generator' ||
      b.type === 'train_station' ||
      b.type === 'sink'
    ) {
      let baseMW =
        b.type === 'shield_generator'
          ? computeShieldPowerMW(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M)
          : POWER_SPECS[b.type].demandMW;
      const activeRec = b.recipeId ? RECIPES_BY_ID[b.recipeId] : null;
      const powerRangeTag = activeRec?.powerMW ? ` (${activeRec.powerMW.min}–${activeRec.powerMW.max} MW WAVE)` : '';
      if (activeRec?.powerMW && b.craftProgress > 0) {
        const phase = Math.min(1, b.craftProgress / Math.max(0.01, activeRec.craftTime));
        const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
        baseMW = Math.round(activeRec.powerMW.min + (activeRec.powerMW.max - activeRec.powerMW.min) * wave);
      }
      const drawMW = b.overclockCores > 0 ? Math.round(baseMW * getOverclockPowerMult(b.overclockCores)) : baseMW;
      const banner = document.createElement('div');
      const statusClass = b.powerStatus === 'powered' ? 'powered' : b.powerStatus === 'overloaded' ? 'overloaded' : 'unpowered';
      banner.className = `power-banner ${statusClass}`;
      const statusText =
        b.powerStatus === 'powered'
          ? `⚡ ONLINE • DRAW ${drawMW} MW${powerRangeTag}`
          : b.powerStatus === 'overloaded'
            ? `⚠ GRID OVERLOAD (${b.gridDemandMW}/${b.gridCapacityMW} MW)`
            : `⚠ NO POWER (${drawMW} MW REQ${powerRangeTag}) — WIRE WITH [2] CABLE`;
      banner.innerHTML = `<span>${statusText}</span><span>GRID ${b.gridDemandMW}/${b.gridCapacityMW} MW</span>`;
      container.appendChild(banner);
    }

    if (isOverclockable(b.type)) {
      this.renderOverclockBar(container, b, state);
    }

    if (isProcessorBuilding(b.type)) {
      this.renderProcessorPanel(container, b, state);
    } else if (b.type === 'storage') {
      this.renderStorageGrid(container, b, state);
    } else if (b.type === 'orbital_uplink') {
      this.renderOrbitalUplinkPanel(container, state);
    } else if (b.type === 'sink') {
      this.renderSinkPanel(container, b, state);
    } else if (b.type === 'shell_armory') {
      this.renderShellArmoryPanel(container, state);
    } else if (b.type === 'telemetry_lab') {
      this.renderTelemetryLabPanel(container, state);
    } else if (isTurretType(b.type)) {
      this.renderTurretPanel(container, b, state);
    } else if (b.type === 'radar_tower') {
      this.renderRadarTowerPanel(container, b, state);
    } else if (b.type === 'unit_fabricator') {
      this.renderUnitFabricatorPanel(container, b, state);
    } else if (b.type === 'artillery_battery') {
      this.renderArtilleryPanel(container, b, state);
    } else if (b.type === 'missile_silo') {
      this.renderMissileSiloPanel(container, b, state);
    } else if (b.type === 'point_defense') {
      this.renderCiwsPanel(container, b, state);
    } else if (b.type === 'shield_generator') {
      this.renderShieldGeneratorPanel(container, b, state);
    } else if (b.type === 'train_station') {
      this.renderTrainStationPanel(container, b, state);
    } else if (b.type === 'fluid_extractor' || b.type === 'well_pressurizer') {
      this.renderFluidExtractorPanel(container, b, state);
    } else if (b.type === 'pipe') {
      this.renderPipePanel(container, b);
    } else if (b.type === 'splitter' || b.type === 'merger') {
      this.renderLogisticsRouterPanel(container, b, state);
    } else if (b.type === 'coal_generator') {
      this.renderThermalGeneratorPanel(container, b, state);
    } else if (b.type === 'fuel_generator') {
      this.renderFuelGeneratorPanel(container, b);
    } else if (b.type === 'fission_reactor') {
      this.renderFissionReactorPanel(container, b, state);
    } else if (isMinerType(b.type)) {
      const node = state.nodes[tileKey(gx, gz)];
      if (node) {
        const speedMult = getOverclockSpeedMult(b.overclockCores);
        const basePerMin = getMinerBaseRatePerMin(b.type, node.purity);
        const actualPerMin = basePerMin * speedMult;
        const curOut = b.outputs[node.resource] ?? 0;
        const isFull = curOut >= 50;
        const status =
          b.powerStatus !== 'powered'
            ? { label: '⚡ NO POWER', tone: 'error' as const }
            : isFull
              ? { label: '⚠ OUTPUT FULL', tone: 'warn' as const }
              : { label: '● EXTRACTING 100%', tone: 'ok' as const };
        const card = document.createElement('div');
        card.innerHTML = this.buildThroughputCardHtml({
          eyebrow: `${BUILDINGS[b.type].name.toUpperCase()} • ${node.purity.toUpperCase()} DEPOSIT`,
          title: ITEMS[node.resource].name,
          subtitle: `Base ${basePerMin} items/min • Belt Out [GREEN]`,
          status,
          speedMult,
          inputsHtml: `<div class="tp-empty-note">⛏ RESOURCE DEPOSIT<br/><span>0 material input required</span></div>`,
          outputsHtml: this.buildThroughputItemRowHtml({
            itemId: node.resource,
            ratePerMin: actualPerMin,
            kind: 'out',
            subText: isFull ? `Buffer: ${curOut}/50 (FULL)` : `Buffer: ${curOut}/50`,
            alert: isFull,
          }),
        });
        container.appendChild(card);
      } else {
        const info = document.createElement('p');
        info.className = 'recipe-meta';
        info.style.marginBottom = '10px';
        info.textContent = 'No ore node detected beneath miner.';
        container.appendChild(info);
      }

      this.renderTierUpgradeBar(container, b);

      const outLabel = document.createElement('div');
      outLabel.className = 'section-label';
      outLabel.textContent = 'Output Slots (Click Icon to Collect)';
      container.appendChild(outLabel);

      const outGrid = document.createElement('div');
      outGrid.className = 'inv-grid cols-4';
      const outStacks = this.bagToStacks(b.outputs, 4, 50);
      outStacks.forEach((stack, i) => {
        outGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack,
            ghostItem: !stack && i === 0 && node ? node.resource : undefined,
            hint: 'Click to take',
            onClick: stack
              ? () => {
                  const res = this.transport.sendCommand({
                    type: 'TAKE_FROM_BUILDING',
                    playerId: this.transport.localPlayerId,
                    gx: b.gx,
                    gz: b.gz,
                    item: stack.item,
                    amount: stack.count,
                  });
                  if (res.message) this.showToast(res.message);
                  this.lastInspectorSig = '';
                  this.renderInspector(this.transport.getWorldState());
                }
              : undefined,
          })
        );
      });
      container.appendChild(outGrid);
    } else if (b.type === 'drop_drill') {
      this.renderDropDrillPanel(container, b, state);
    } else if (b.type === 'biomass_burner') {
      this.renderBiomassBurnerPanel(container, b, state);
    } else if (b.type === 'solar_panel') {
      this.renderSolarPanel(container, b, state);
    } else if (isPowerPoleType(b.type)) {
      this.renderPowerPolePanel(container, b, state);
    } else if (isBeltType(b.type)) {
      this.renderBeltPanel(container, b);
    } else {
      const p = document.createElement('p');
      p.className = 'recipe-meta';
      p.textContent = `Inspecting ${def.name}.`;
      container.appendChild(p);
    }

    this.inspectorBody.innerHTML = '';
    this.inspectorBody.appendChild(container);
    this.applyModalFocus();
  }

  private updateInspectorLiveBars(b: BuildingEntity, state?: WorldState): void {
    if (b.type === 'train_station') {
      const dockFill = this.inspectorBody.querySelector<HTMLElement>('[data-live-station-dock-fill]');
      const dockPctEl = this.inspectorBody.querySelector<HTMLElement>('[data-live-station-dock-pct]');
      if (dockFill && dockPctEl) {
        const dockPct = Math.round((b.stationDockProgress ?? 0) * 100);
        dockFill.style.width = `${dockPct}%`;
        dockPctEl.textContent = `${dockPct}%`;
      }
      if (state?.trainConsists) {
        for (const con of state.trainConsists) {
          const msgEl = this.inspectorBody.querySelector<HTMLElement>(`[data-live-consist-msg="${con.id}"]`);
          if (msgEl && msgEl.textContent !== con.statusMessage) {
            msgEl.textContent = con.statusMessage;
          }
        }
      }
      return;
    }

    const fill = this.inspectorBody.querySelector<HTMLElement>('[data-live-fill]');
    const label = this.inspectorBody.querySelector<HTMLElement>('[data-live-label]');
    if (!fill || !label) return;

    if (
      b.type === 'biomass_burner' ||
      b.type === 'coal_generator' ||
      b.type === 'fission_reactor' ||
      b.type === 'drop_drill'
    ) {
      const active = b.fuelBurnRemaining > 0;
      const pct = b.fuelBurnDuration > 0 ? Math.min(100, (b.fuelBurnRemaining / b.fuelBurnDuration) * 100) : 0;
      fill.style.width = `${pct}%`;
      label.textContent = `Active Fuel Burn — ${active ? `${b.fuelBurnRemaining.toFixed(1)}s remaining` : 'Empty'}`;
    } else if (isProcessorBuilding(b.type)) {
      const recipe = b.recipeId ? RECIPES_BY_ID[b.recipeId] : null;
      const pct = recipe ? Math.min(100, (b.craftProgress / recipe.craftTime) * 100) : 0;
      fill.style.width = `${pct}%`;
      label.textContent = `Crafting Progress ${recipe ? `— ${recipe.name} (${pct.toFixed(0)}%)` : '(Idle)'}`;
    }
  }

  private formatRateNumber(rate: number): string {
    const rounded = Math.round(rate * 100) / 100;
    if (Math.abs(rounded - Math.round(rounded)) < 0.005) return String(Math.round(rounded));
    return rounded.toFixed(2).replace(/\.?0+$/, '');
  }

  /**
   * Formats a continuous throughput rate using consistent units across every machine UI:
   * - Solids: `items/min` (or `/min` in compact badge form)
   * - Liquids & Gases: `m³/min`
   */
  private formatPerMin(rate: number, form: ItemForm, compact = false): string {
    const num = this.formatRateNumber(rate);
    if (form === 'SOLID') return compact ? `${num}/min` : `${num} items/min`;
    return `${num} m³/min`;
  }

  private buildThroughputItemRowHtml(opts: {
    itemId: ItemId;
    ratePerMin: number;
    kind: 'in' | 'out';
    subText?: string;
    alert?: boolean;
  }): string {
    const def = ITEMS[opts.itemId];
    const form: ItemForm = def?.form ?? 'SOLID';
    const rateLabel = this.formatPerMin(opts.ratePerMin, form, false);
    const formTag =
      form === 'LIQUID'
        ? '<span class="tp-form-tag liq">LIQ</span>'
        : form === 'GAS'
          ? '<span class="tp-form-tag gas">GAS</span>'
          : '';
    return `
      <div class="tp-item-row ${opts.kind}${opts.alert ? ' alert' : ''}">
        <div class="tp-item-icon-wrap">
          ${formTag}
          <img class="tp-item-icon" src="${getItemIcon(opts.itemId)}" alt="${def?.name ?? opts.itemId}" />
        </div>
        <div class="tp-item-info">
          <div class="tp-item-name">${def?.name ?? opts.itemId}</div>
          ${opts.subText ? `<div class="tp-item-sub">${opts.subText}</div>` : ''}
        </div>
        <div class="tp-rate-pill ${opts.kind}${opts.alert ? ' alert' : ''}">${rateLabel}</div>
      </div>
    `;
  }

  private buildThroughputCardHtml(opts: {
    eyebrow: string;
    title: string;
    subtitle?: string;
    factionBadge?: { code: string; color: string };
    status: { label: string; tone: 'ok' | 'warn' | 'error' };
    speedMult?: number;
    inputsHeader?: string;
    outputsHeader?: string;
    inputsHtml: string;
    outputsHtml: string;
    footerHtml?: string;
  }): string {
    const clockPct = Math.round((opts.speedMult ?? 1) * 100);
    const facHtml = opts.factionBadge
      ? `<span class="tp-faction" style="color:${opts.factionBadge.color}">[${opts.factionBadge.code}]</span>`
      : '';
    const arrowSvg = `<svg viewBox="0 0 40 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12H32M32 12L22 3M32 12L22 21" stroke="currentColor" stroke-width="4" stroke-linecap="square" stroke-linejoin="miter"/></svg>`;
    return `
      <div class="throughput-card">
        <div class="throughput-header">
          <div class="throughput-title-group">
            <div class="tp-eyebrow">${opts.eyebrow}</div>
            <div class="tp-title-line">
              <strong class="tp-title">${opts.title}</strong>
              ${facHtml}
              ${opts.subtitle ? `<span class="tp-subtitle">${opts.subtitle}</span>` : ''}
            </div>
          </div>
          <span class="tp-status-pill ${opts.status.tone}">${opts.status.label}</span>
        </div>
        <div class="throughput-flow">
          <div class="tp-col">
            <div class="tp-col-hdr in">${opts.inputsHeader ?? 'REQUIRED INPUT / MIN'}</div>
            <div class="tp-col-list">${opts.inputsHtml}</div>
          </div>
          <div class="tp-mid">
            <span class="tp-arrow" aria-hidden="true">${arrowSvg}</span>
            <span class="tp-clock-badge${clockPct > 100 ? ' oc' : ''}">${clockPct}%</span>
          </div>
          <div class="tp-col">
            <div class="tp-col-hdr out">${opts.outputsHeader ?? 'OUTPUT / MIN'}</div>
            <div class="tp-col-list">${opts.outputsHtml}</div>
          </div>
        </div>
        ${opts.footerHtml ? `<div class="tp-footer">${opts.footerHtml}</div>` : ''}
      </div>
    `;
  }

  private renderProcessorPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const recipe = b.recipeId ? RECIPES_BY_ID[b.recipeId] : null;
    const pct = recipe ? Math.min(100, (b.craftProgress / recipe.craftTime) * 100) : 0;
    const speedMult = getOverclockSpeedMult(b.overclockCores);

    // Active Recipe & Continuous Per-Minute Throughput Card (100% Uptime Requirements)
    if (recipe) {
      const outs = recipe.outputs && recipe.outputs.length > 0 ? recipe.outputs : [recipe.output];
      const effCycleSec = recipe.craftTime / speedMult;
      const outFaction = ITEMS[recipe.output.item].faction;
      const facColor = FACTION_COLORS[outFaction].primary;

      const hasAllInputs = recipe.inputs.every((ing) => {
        const isFluid = ITEMS[ing.item]?.form !== 'SOLID';
        return (isFluid ? b.fluidBuffers[ing.item] ?? 0 : b.inputs[ing.item] ?? 0) >= ing.amount;
      });
      const canStoreAllOutputs = outs.every((out) => {
        const isFluid = ITEMS[out.item]?.form !== 'SOLID';
        return isFluid
          ? (b.fluidBuffers[out.item] ?? 0) + out.amount <= MAX_FLUID_BUFFER
          : (b.outputs[out.item] ?? 0) + out.amount <= 50;
      });

      const status =
        b.powerStatus !== 'powered'
          ? { label: '⚡ NO POWER', tone: 'error' as const }
          : !canStoreAllOutputs
            ? { label: '⚠ OUTPUT FULL', tone: 'warn' as const }
            : !hasAllInputs
              ? { label: '⏸ INPUT STARVED', tone: 'warn' as const }
              : { label: '● RUNNING 100%', tone: 'ok' as const };

      const inputsHtml =
        recipe.inputs.length > 0
          ? recipe.inputs
              .map((ing) => {
                const def = ITEMS[ing.item];
                const isFluid = def?.form !== 'SOLID';
                const reqPerMin = computeRatePerMin(ing.amount, recipe.craftTime) * speedMult;
                const curBuf = isFluid ? b.fluidBuffers[ing.item] ?? 0 : b.inputs[ing.item] ?? 0;
                const starved = curBuf < ing.amount;
                const batchText = isFluid ? `${ing.amount}m³/cyc` : `×${ing.amount}/cyc`;
                const bufText = isFluid
                  ? `${curBuf.toFixed(0)}/${MAX_FLUID_BUFFER} m³`
                  : `${curBuf}/50`;
                return this.buildThroughputItemRowHtml({
                  itemId: ing.item,
                  ratePerMin: reqPerMin,
                  kind: 'in',
                  subText: `${batchText} • ${starved ? `Low ${bufText}` : `Buf ${bufText}`}`,
                  alert: starved,
                });
              })
              .join('')
          : `<div class="tp-empty-note">⚡ GRID POWER ONLY<br/><span>0 material input/min required</span></div>`;

      const outputsHtml = outs
        .map((out) => {
          const def = ITEMS[out.item];
          const isFluid = def?.form !== 'SOLID';
          const outPerMin = computeRatePerMin(out.amount, recipe.craftTime) * speedMult;
          const curBuf = isFluid ? b.fluidBuffers[out.item] ?? 0 : b.outputs[out.item] ?? 0;
          const isFull = isFluid ? curBuf + out.amount > MAX_FLUID_BUFFER : curBuf + out.amount > 50;
          const batchText = isFluid ? `${out.amount}m³/cyc` : `×${out.amount}/cyc`;
          const bufText = isFluid
            ? `${curBuf.toFixed(0)}/${MAX_FLUID_BUFFER} m³`
            : `${curBuf}/50`;
          return this.buildThroughputItemRowHtml({
            itemId: out.item,
            ratePerMin: outPerMin,
            kind: 'out',
            subText: `${batchText} • ${isFull ? 'FULL' : `Buf ${bufText}`}`,
            alert: isFull,
          });
        })
        .join('');

      const tpWrap = document.createElement('div');
      tpWrap.innerHTML = this.buildThroughputCardHtml({
        eyebrow: 'ACTIVE RECIPE • CONTINUOUS 100% UPTIME REQUIREMENT',
        title: recipe.name,
        factionBadge: { code: outFaction, color: facColor },
        subtitle: `${this.formatRateNumber(effCycleSec)}s cycle`,
        status,
        speedMult,
        inputsHtml,
        outputsHtml,
      });
      parent.appendChild(tpWrap);
    } else {
      const idleNotice = document.createElement('div');
      idleNotice.className = 'throughput-card';
      idleNotice.innerHTML = `<div class="tp-empty-note">No active recipe selected — choose a recipe below to view required input/min rates.</div>`;
      parent.appendChild(idleNotice);
    }

    // Live Crafting Progress Bar
    const progWrap = document.createElement('div');
    progWrap.innerHTML = `
      <div class="section-label" data-live-label>Crafting Progress ${recipe ? `— ${recipe.name} (${pct.toFixed(0)}%)` : '(Idle)'}</div>
      <div class="progress-bar"><div class="progress-fill" data-live-fill style="width:${pct}%"></div></div>
    `;
    parent.appendChild(progWrap);

    // Side-by-side Input Grid -> Output Grid (with ghosted expected item icons!)
    const ioRow = document.createElement('div');
    ioRow.className = 'machine-io-row';

    // Input Slots Grid
    const inCol = document.createElement('div');
    const inHeader = document.createElement('div');
    inHeader.className = 'section-label';
    inHeader.textContent = 'Input Buffers';
    inCol.appendChild(inHeader);

    const inGrid = document.createElement('div');
    inGrid.className = 'inv-grid cols-2';
    const inSlotCount = recipe ? Math.max(2, recipe.inputs.length) : 2;
    const inStacks = this.bagToStacks(b.inputs, inSlotCount, 50);
    // Align recipe inputs cleanly with ghost hints so player immediately sees which ore/part goes in!
    for (let i = 0; i < inSlotCount; i++) {
      const expectedItem = recipe?.inputs[i]?.item;
      let stack: ItemStack | null = null;
      if (expectedItem && (b.inputs[expectedItem] ?? 0) > 0) {
        stack = { item: expectedItem, count: b.inputs[expectedItem]! };
      } else if (!expectedItem) {
        stack = inStacks[i];
      }
      inGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack ? expectedItem : undefined,
        })
      );
    }
    inCol.appendChild(inGrid);
    ioRow.appendChild(inCol);

    const arrow = document.createElement('div');
    arrow.className = 'machine-io-arrow';
    arrow.textContent = '→';
    ioRow.appendChild(arrow);

    // Output Slots Grid (Click to collect!)
    const outCol = document.createElement('div');
    const outHeader = document.createElement('div');
    outHeader.className = 'section-label';
    outHeader.textContent = 'Output Buffers (Click to Take)';
    outCol.appendChild(outHeader);

    const outGrid = document.createElement('div');
    outGrid.className = 'inv-grid cols-2';
    const outStacks = this.bagToStacks(b.outputs, 2, 50);
    for (let i = 0; i < 2; i++) {
      const stack = outStacks[i];
      outGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack && i === 0 ? recipe?.output.item : undefined,
          hint: 'Click to collect',
          onClick: stack
            ? () => {
                const res = this.transport.sendCommand({
                  type: 'TAKE_FROM_BUILDING',
                  playerId: this.transport.localPlayerId,
                  gx: b.gx,
                  gz: b.gz,
                  item: stack.item,
                  amount: stack.count,
                });
                if (res.message) this.showToast(res.message);
                this.lastInspectorSig = '';
                this.renderInspector(this.transport.getWorldState());
              }
            : undefined,
        })
      );
    }
    outCol.appendChild(outGrid);
    ioRow.appendChild(outCol);
    parent.appendChild(ioRow);

    // Live Fluid/Gas I/O Tanks for Petro-Bio Separator, Canister Sealer & future fluid/gas processors
    if (recipe) {
      const outs = recipe.outputs && recipe.outputs.length > 0 ? recipe.outputs : [recipe.output];
      const fluidIds = Array.from(
        new Set([
          ...recipe.inputs.filter((i) => ITEMS[i.item]?.form !== 'SOLID').map((i) => i.item),
          ...outs.filter((o) => ITEMS[o.item]?.form !== 'SOLID').map((o) => o.item),
        ])
      );
      if (fluidIds.length > 0) {
        const tankLbl = document.createElement('div');
        tankLbl.className = 'section-label';
        tankLbl.style.marginTop = '10px';
        tankLbl.textContent = 'Pressurized Fluid / Gas Buffers (Pipe P-04)';
        parent.appendChild(tankLbl);

        for (const fid of fluidIds) {
          const fDef = ITEMS[fid];
          const amt = b.fluidBuffers[fid] ?? 0;
          const pctBuf = Math.min(100, (amt / MAX_FLUID_BUFFER) * 100);
          const outMatch = outs.find((o) => o.item === fid);
          const inMatch = recipe.inputs.find((i) => i.item === fid);
          const isOut = Boolean(outMatch);
          const flowRate = computeRatePerMin((outMatch ?? inMatch)?.amount ?? 0, recipe.craftTime) * speedMult;
          const stalled = isOut && amt >= MAX_FLUID_BUFFER - 1;
          const row = document.createElement('div');
          row.style.marginBottom = '6px';
          row.innerHTML = `
            <div class="recipe-meta">${isOut ? 'OUT' : 'IN'} • <strong>${fDef?.name ?? fid}</strong> (${this.formatRateNumber(flowRate)} m³/min): ${amt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³${stalled ? ' <span style="color:#ff6b81">⚠ BACKPRESSURE FULL</span>' : ''}</div>
            <div class="progress-bar"><div class="progress-fill" style="width:${pctBuf}%;background:${fDef?.color ?? '#38bdf8'}"></div></div>
          `;
          parent.appendChild(row);
        }
      }
    }

    // Quick Load from Player Inventory Visual Grid (click matching ore/part icon to feed into machine!)
    const player = state.players[this.transport.localPlayerId];
    const insertableIds = recipe
      ? recipe.inputs.map((ing) => ing.item).filter((id) => (player?.inventory[id] ?? 0) > 0)
      : [];
    if (insertableIds.length > 0 && player) {
      const feedLabel = document.createElement('div');
      feedLabel.className = 'section-label';
      feedLabel.style.marginTop = '10px';
      feedLabel.textContent = 'Load From Your Inventory (Click Icon to Insert)';
      parent.appendChild(feedLabel);

      const feedGrid = document.createElement('div');
      feedGrid.className = 'inv-grid cols-6';
      insertableIds.forEach((itemId, i) => {
        const count = player.inventory[itemId] ?? 0;
        feedGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack: { item: itemId, count },
            hint: 'Click to load into machine',
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'INSERT_INTO_BUILDING',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                item: itemId,
                amount: Math.min(count, 25),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(feedGrid);
    }

    // Recipe Picker with large visual-first component icons, bold arrow & per-minute required input/output rates
    const recHeader = document.createElement('div');
    recHeader.className = 'section-label';
    recHeader.style.marginTop = '14px';
    recHeader.textContent = `Select Recipe — Rates at ${Math.round(speedMult * 100)}% Clock (Required Input/min → Output/min)`;
    parent.appendChild(recHeader);

    const recipes = getRecipesForMachine(b.type as MachineCategory);
    for (const r of recipes) {
      const unlocked = isRecipeUnlocked(state, r);
      const row = document.createElement('div');
      row.className = `recipe-row visual-recipe-row${b.recipeId === r.id ? ' selected' : ''}`;
      if (!unlocked) row.style.opacity = '0.52';
      row.innerHTML = this.buildVisualRecipeFlowHtml(r, { showMachine: false, speedMult });
      const btn = document.createElement('button');
      btn.className = `btn recipe-action-btn${b.recipeId === r.id || !unlocked ? ' secondary' : ''}`;
      btn.textContent = !unlocked ? '🔒 Locked' : b.recipeId === r.id ? 'Active' : 'Select';
      btn.disabled = !unlocked;
      btn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'SET_RECIPE',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          recipeId: r.id,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      row.appendChild(btn);
      parent.appendChild(row);
    }
  }

  /**
   * Builds a visual-first icon-and-arrow recipe diagram (`[ICON + rate/min] + [ICON + rate/min] ━━▶ [OUTPUT + rate/min]`)
   * so players immediately read both the component icons and the exact per-minute input/output throughput required
   * to keep the machine running continuously at 100% uptime.
   */
  private buildVisualRecipeFlowHtml(
    r: RecipeDef,
    opts?: { playerInventory?: Partial<Record<ItemId, number>>; showMachine?: boolean; speedMult?: number }
  ): string {
    const inv = opts?.playerInventory;
    const speedMult = opts?.speedMult ?? 1;
    const effCycleSec = r.craftTime / speedMult;

    const renderNode = (itemId: ItemId, amount: number, isOutput: boolean, borderHex?: string): string => {
      const def = ITEMS[itemId];
      const form: ItemForm = def?.form ?? 'SOLID';
      const rate = computeRatePerMin(amount, r.craftTime) * speedMult;
      const rateBadgeText = this.formatPerMin(rate, form, true);
      const rateFullText = this.formatPerMin(rate, form, false);
      const formBadge =
        form === 'LIQUID'
          ? '<span class="recipe-node-form">LIQ</span>'
          : form === 'GAS'
            ? '<span class="recipe-node-form" style="color:#c084fc">GAS</span>'
            : '';
      let stockClass = '';
      let haveTip = '';
      if (!isOutput && inv && form === 'SOLID') {
        const have = inv[itemId] ?? 0;
        stockClass = have >= amount ? ' have-ok' : ' have-short';
        haveTip = ` • In Bag: ${have}`;
      }
      const styleAttr = isOutput && borderHex ? ` style="border-color:${borderHex}"` : '';
      const qtyText = form === 'SOLID' ? `×${amount}` : `${amount}m³`;
      const rateRoleLabel = isOutput ? 'Output' : 'Required Input';
      return `<span class="recipe-node-unit"><span class="recipe-node${isOutput ? ' out' : ' in'}${stockClass}"${styleAttr} title="${def.name} — ${rateRoleLabel}: ${rateFullText} (${qtyText} per ${this.formatRateNumber(effCycleSec)}s cycle${haveTip})">${formBadge}<img src="${getItemIcon(itemId)}" alt="${def.name}" /><span class="recipe-node-qty">${qtyText}</span></span><span class="recipe-node-rate ${isOutput ? 'out' : 'in'}">${rateBadgeText}</span></span>`;
    };

    const inNodes =
      r.inputs.length > 0
        ? r.inputs
            .map((i) => renderNode(i.item, i.amount, false))
            .join('<span class="recipe-op-plus" aria-hidden="true">+</span>')
        : '<span class="recipe-power-only" title="Powered directly by grid energy (0 material input/min)">⚡ POWER</span>';

    const outs = r.outputs && r.outputs.length > 0 ? r.outputs : [r.output];
    const outFaction = ITEMS[r.output.item].faction;
    const facColor = FACTION_COLORS[outFaction].primary;
    const outNodes = outs
      .map((o) => renderNode(o.item, o.amount, true, FACTION_COLORS[ITEMS[o.item].faction].primary))
      .join('<span class="recipe-op-plus" aria-hidden="true">+</span>');

    const arrowSvg = `<span class="recipe-flow-arrow" aria-hidden="true"><svg viewBox="0 0 40 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 12H32M32 12L22 3M32 12L22 21" stroke="currentColor" stroke-width="4" stroke-linecap="square" stroke-linejoin="miter"/></svg></span>`;

    const machineLabel = MACHINE_PORT_LIMITS[r.machineId]?.displayName ?? r.machine;
    const cycleLabel = `${this.formatRateNumber(effCycleSec)}s cycle`;
    const metaRight =
      opts?.showMachine === false
        ? `L${r.layer} • ${cycleLabel}${speedMult > 1 ? ` @ ${Math.round(speedMult * 100)}%` : ''}`
        : `${machineLabel} • ${cycleLabel}`;

    return `
      <div class="recipe-visual-col">
        <div class="recipe-flow">
          ${inNodes}
          ${arrowSvg}
          ${outNodes}
        </div>
        <div class="recipe-submeta">
          <span class="recipe-title-subtle">${r.name}</span>
          <span style="color:${facColor};font-weight:700">[${outFaction}]</span>
          <span>• ${metaRight}</span>
        </div>
      </div>
    `;
  }

  private renderDropDrillPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const node = state.nodes[tileKey(b.gx, b.gz)];
    const resourceId: ItemId | null = node?.resource ?? null;
    const resourceName = resourceId ? ITEMS[resourceId]?.name ?? resourceId : 'Unknown Deposit';
    const ratePerMin = node ? getDropDrillRatePerMin(node.purity) : 0;
    const storedOre = resourceId ? (b.outputs[resourceId] ?? 0) : 0;
    const isFull = storedOre >= DROP_DRILL_MAX_BUFFER;
    const isBurning = b.fuelBurnRemaining > 0;
    const isDrilling = isBurning && !isFull;

    const banner = document.createElement('div');
    banner.className = `power-banner ${isDrilling ? 'powered' : isFull ? 'overloaded' : 'unpowered'}`;
    banner.innerHTML = `
      <span>${
        isFull
          ? `⚠ HOPPER FULL (${storedOre}/${DROP_DRILL_MAX_BUFFER}) — COLLECT ORE`
          : isDrilling
            ? `⛏ DRILLING ${resourceName.toUpperCase()} (${ratePerMin}/MIN)`
            : '⚠ OFFLINE — LOAD ANY FUEL'
      }</span>
      <span>${node ? node.purity.toUpperCase() : 'NO NODE'} • ANY FUEL</span>
    `;
    parent.appendChild(banner);

    // Active fuel burn progress bar (live updated at 10 Hz via data-live-fill / data-live-label)
    const burnPct = b.fuelBurnDuration > 0 ? Math.min(100, (b.fuelBurnRemaining / b.fuelBurnDuration) * 100) : 0;
    const burnWrap = document.createElement('div');
    burnWrap.innerHTML = `
      <div class="section-label" data-live-label>Active Fuel Burn — ${isBurning ? `${b.fuelBurnRemaining.toFixed(1)}s remaining` : 'Empty'}</div>
      <div class="progress-bar"><div class="progress-fill" data-live-fill style="width:${burnPct}%"></div></div>
    `;
    parent.appendChild(burnWrap);

    // Internal Extracted Ore Inventory (2 stacks = 100 ore max) + Collect All button
    const outHeader = document.createElement('div');
    outHeader.style.display = 'flex';
    outHeader.style.justifyContent = 'space-between';
    outHeader.style.alignItems = 'center';
    outHeader.style.marginTop = '10px';
    const outLabel = document.createElement('div');
    outLabel.className = 'section-label';
    outLabel.style.margin = '0';
    outLabel.textContent = `Internal Ore Hopper (${storedOre} / ${DROP_DRILL_MAX_BUFFER})`;
    outHeader.appendChild(outLabel);

    if (resourceId && storedOre > 0) {
      const collectBtn = document.createElement('button');
      collectBtn.className = 'action-btn primary';
      collectBtn.style.padding = '4px 10px';
      collectBtn.style.fontSize = '11px';
      collectBtn.textContent = `Collect All ${resourceName} (+${storedOre})`;
      collectBtn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'TAKE_FROM_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: resourceId,
          amount: storedOre,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      outHeader.appendChild(collectBtn);
    }
    parent.appendChild(outHeader);

    const outGrid = document.createElement('div');
    outGrid.className = 'inv-grid cols-4';
    outGrid.style.margin = '6px 0 12px';
    const outStacks = this.bagToStacks(b.outputs, 2, 50);
    outStacks.forEach((stack, i) => {
      outGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack && resourceId ? resourceId : undefined,
          hint: stack ? `Click to collect ${stack.count}× ${ITEMS[stack.item]?.name ?? stack.item}` : 'Extracted ore slot',
          onClick: stack
            ? () => {
                const res = this.transport.sendCommand({
                  type: 'TAKE_FROM_BUILDING',
                  playerId: this.transport.localPlayerId,
                  gx: b.gx,
                  gz: b.gz,
                  item: stack.item,
                  amount: stack.count,
                });
                if (res.message) this.showToast(res.message);
                this.lastInspectorSig = '';
                this.renderInspector(this.transport.getWorldState());
              }
            : undefined,
        })
      );
    });
    parent.appendChild(outGrid);

    // Loaded Fuel Hopper Grid (4 slots)
    const qLabel = document.createElement('div');
    qLabel.className = 'section-label';
    qLabel.textContent = 'Multi-Fuel Combustion Hopper (Accepts Any Fuel)';
    parent.appendChild(qLabel);

    const hopperGrid = document.createElement('div');
    hopperGrid.className = 'inv-grid cols-4';
    hopperGrid.style.marginBottom = '12px';
    const fuelStacks = this.bagToStacks(b.fuelInventory, 4, 50);
    const ghostFuels: ItemId[] = ['bio_raw', 'ore_carbonite', 'pkg_fuel', 'nuc_iso_rod'];
    fuelStacks.forEach((stack, i) => {
      hopperGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack ? ghostFuels[i] : undefined,
        })
      );
    });
    parent.appendChild(hopperGrid);

    // Load ANY Fuel from player inventory (Bio, Coal/Carbon, Packaged Liquid/Rocket/Ion, Nuclear Rods!)
    const player = state.players[this.transport.localPlayerId];
    const fuelChoices = ANY_FUEL_PRIORITY.filter((id) => (player?.inventory[id] ?? 0) > 0);

    const addLabel = document.createElement('div');
    addLabel.className = 'section-label';
    addLabel.textContent = 'Load Any Fuel (Click Icon From Your Inventory)';
    parent.appendChild(addLabel);

    if (fuelChoices.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'recipe-meta';
      hint.textContent =
        'No fuel in inventory — load Biomass, Sparkleaf, Carbonite, Bio-Cells, Packaged Fuel, or Nuclear Rods.';
      parent.appendChild(hint);
    } else {
      const loadGrid = document.createElement('div');
      loadGrid.className = 'inv-grid cols-4';
      fuelChoices.forEach((fuelId, i) => {
        const have = player!.inventory[fuelId] ?? 0;
        const burnSec = ANY_FUEL_BURN_SECONDS[fuelId] ?? 4;
        loadGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack: { item: fuelId, count: have },
            hint: `Click to load up to 10 (${burnSec}s burn each)`,
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'ADD_FUEL',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                item: fuelId,
                amount: Math.min(have, 10),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(loadGrid);
    }
  }

  private renderBiomassBurnerPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const active = b.fuelBurnRemaining > 0;
    const banner = document.createElement('div');
    banner.className = `power-banner ${active && b.powerStatus === 'powered' ? 'powered' : b.powerStatus === 'overloaded' ? 'overloaded' : 'unpowered'}`;
    banner.innerHTML = `
      <span>${active ? '⚡ GENERATING 30 MW' : '⚠ OFFLINE — LOAD ORGANIC FUEL'}</span>
      <span>GRID ${b.gridDemandMW} / ${b.gridCapacityMW} MW</span>
    `;
    parent.appendChild(banner);

    const queuedFuel = FUEL_PRIORITY.find((fid) => (b.fuelInventory[fid] ?? 0) > 0) ?? 'bio_raw';
    const queuedBurnSec = FUEL_BURN_SECONDS[queuedFuel] ?? 4;
    const queuedPerMin = 60 / queuedBurnSec;
    const acceptedBioChips = FUEL_PRIORITY.slice(0, 6)
      .map((fid) => {
        const sec = FUEL_BURN_SECONDS[fid] ?? 4;
        return `<span class="tp-alt-chip"><img src="${getItemIcon(fid)}" alt="${ITEMS[fid].name}" />${ITEMS[fid].name}: <strong>${this.formatPerMin(60 / sec, 'SOLID', true)}</strong></span>`;
      })
      .join('');
    const bioTp = document.createElement('div');
    bioTp.innerHTML = this.buildThroughputCardHtml({
      eyebrow: 'POWER GENERATION • MAX 100% LOAD CONSUMPTION',
      title: 'Organic Combustion (30 MW)',
      subtitle: 'Scales down when grid load is light',
      status: active ? { label: '● ONLINE', tone: 'ok' } : { label: '⏸ NO FUEL', tone: 'warn' },
      inputsHeader: 'MAX FUEL / MIN (100% LOAD)',
      outputsHeader: 'POWER OUTPUT',
      inputsHtml: this.buildThroughputItemRowHtml({
        itemId: queuedFuel,
        ratePerMin: queuedPerMin,
        kind: 'in',
        subText: `${queuedBurnSec}s burn each • Hopper: ${b.fuelInventory[queuedFuel] ?? 0}`,
        alert: !active && (b.fuelInventory[queuedFuel] ?? 0) <= 0,
      }),
      outputsHtml: `<div class="tp-power-out"><strong>30 MW</strong><span>Electrical Output</span></div>`,
      footerHtml: `<div class="tp-alt-label">Accepted Bio-Fuels (at 100% load):</div><div class="tp-alt-list">${acceptedBioChips}</div>`,
    });
    parent.appendChild(bioTp);

    const burnPct = b.fuelBurnDuration > 0 ? Math.min(100, (b.fuelBurnRemaining / b.fuelBurnDuration) * 100) : 0;
    const burnWrap = document.createElement('div');
    burnWrap.innerHTML = `
      <div class="section-label" data-live-label>Active Fuel Burn — ${active ? `${b.fuelBurnRemaining.toFixed(1)}s remaining` : 'Empty'}</div>
      <div class="progress-bar"><div class="progress-fill" data-live-fill style="width:${burnPct}%"></div></div>
    `;
    parent.appendChild(burnWrap);

    // Visual 4-slot Fuel Hopper Grid
    const qLabel = document.createElement('div');
    qLabel.className = 'section-label';
    qLabel.textContent = 'Fuel Hopper Grid (Biomass / Sparkleaf / Unstable / Bio-Cell)';
    parent.appendChild(qLabel);

    const hopperGrid = document.createElement('div');
    hopperGrid.className = 'inv-grid cols-4';
    hopperGrid.style.marginBottom = '12px';
    const fuelStacks = this.bagToStacks(b.fuelInventory, 4, 50);
    const ghostFuels: ItemId[] = ['bio_raw', 'bio_sparkleaf', 'bio_unstable', 'fuel_biocell'];
    fuelStacks.forEach((stack, i) => {
      hopperGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack ? ghostFuels[i] : undefined,
        })
      );
    });
    parent.appendChild(hopperGrid);

    // Visual Organic Fuel Inventory Grid (Click fuel picture to load!)
    const player = state.players[this.transport.localPlayerId];
    const fuelChoices = (Object.keys(FUEL_BURN_SECONDS) as ItemId[]).filter(
      (id) => (player?.inventory[id] ?? 0) > 0
    );

    const addLabel = document.createElement('div');
    addLabel.className = 'section-label';
    addLabel.textContent = 'Load Bio-Fuel (Click Icon From Your Inventory)';
    parent.appendChild(addLabel);

    if (fuelChoices.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'recipe-meta';
      hint.textContent = 'No fuel in inventory — harvest nearby trees or Sparkleaf flora with [1] Mine to gather Biomass!';
      parent.appendChild(hint);
    } else {
      const loadGrid = document.createElement('div');
      loadGrid.className = 'inv-grid cols-4';
      fuelChoices.forEach((fuelId, i) => {
        const have = player!.inventory[fuelId] ?? 0;
        loadGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack: { item: fuelId, count: have },
            hint: `Click to load up to 10 (${FUEL_BURN_SECONDS[fuelId]}s burn each)`,
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'ADD_FUEL',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                item: fuelId,
                amount: Math.min(have, 10),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(loadGrid);
    }
  }

  private renderSolarPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const totalSolarArrays = Object.values(state.buildings).filter((ent) => ent.type === 'solar_panel').length;
    const totalSolarMW = totalSolarArrays * POWER_SPECS.solar_panel.capacityMW;
    const key = tileKey(b.gx, b.gz);
    const lines = state.powerLines.filter((l) => l.fromKey === key || l.toKey === key);
    const maxPorts = POWER_SPECS.solar_panel.maxConnections;

    const banner = document.createElement('div');
    banner.className = `power-banner ${b.powerStatus === 'overloaded' ? 'overloaded' : 'powered'}`;
    banner.innerHTML = `
      <span>☀ GENERATING +${POWER_SPECS.solar_panel.capacityMW} MW (FUEL-FREE SOLAR)</span>
      <span>GRID ${b.gridDemandMW} / ${b.gridCapacityMW} MW • PORTS ${lines.length}/${maxPorts}</span>
    `;
    parent.appendChild(banner);

    const farmSummary = document.createElement('p');
    farmSummary.className = 'recipe-meta';
    farmSummary.style.marginTop = '8px';
    farmSummary.innerHTML = `
      Total Solar Arrays deployed: <strong style="color:#38bdf8">${totalSolarArrays}</strong>
      (combined <strong style="color:#b8e617">+${totalSolarMW} MW</strong> renewable capacity).
      <br />
      Tip: Each Solar Array has <strong>2 power cable ports</strong> so you can daisy-chain rows together into a solar farm using <kbd>[2]</kbd> Power Cable.
    `;
    parent.appendChild(farmSummary);
  }

  private renderPowerPolePanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const key = tileKey(b.gx, b.gz);
    const lines = state.powerLines.filter((l) => l.fromKey === key || l.toKey === key);
    const maxPorts = POWER_SPECS[b.type].maxConnections;
    const spanMeters = getPowerPoleRangeTiles(b.type) * TILE_SIZE;

    const banner = document.createElement('div');
    banner.className = `power-banner ${b.powerStatus === 'powered' ? 'powered' : b.powerStatus === 'overloaded' ? 'overloaded' : 'unpowered'}`;
    banner.innerHTML = `
      <span>⚡ GRID ${b.powerStatus.toUpperCase()} • ${BUILDINGS[b.type].name.toUpperCase()}</span>
      <span>${b.gridDemandMW} / ${b.gridCapacityMW} MW • PORTS ${lines.length}/${maxPorts} • SPAN ${spanMeters}M</span>
    `;
    parent.appendChild(banner);

    this.renderTierUpgradeBar(parent, b);

    const loadPct = b.gridCapacityMW > 0 ? Math.min(100, (b.gridDemandMW / b.gridCapacityMW) * 100) : 0;
    const prog = document.createElement('div');
    prog.innerHTML = `
      <div class="section-label">Grid Load (${loadPct.toFixed(0)}%)</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${loadPct}%"></div></div>
    `;
    parent.appendChild(prog);

    const connLabel = document.createElement('div');
    connLabel.className = 'section-label';
    connLabel.textContent = `Connected Power Cables (${lines.length}/${maxPorts})`;
    parent.appendChild(connLabel);

    const list = document.createElement('div');
    list.className = 'item-grid';
    if (lines.length === 0) {
      list.innerHTML = '<div class="recipe-meta">No cables attached. Equip [1] Cable to connect generators and machines.</div>';
    } else {
      for (const line of lines) {
        const otherKey = line.fromKey === key ? line.toKey : line.fromKey;
        const other = state.buildings[otherKey];
        const row = document.createElement('div');
        row.className = 'item-pill';
        row.innerHTML = `<span>${other ? `${BUILDINGS[other.type].name} (${other.gx}, ${other.gz})` : otherKey}</span>`;
        const btn = document.createElement('button');
        btn.className = 'btn secondary';
        btn.textContent = 'Disconnect';
        btn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'DISCONNECT_POWER',
            playerId: this.transport.localPlayerId,
            lineId: line.id,
          });
          if (res.message) this.showToast(res.message);
        });
        row.appendChild(btn);
        list.appendChild(row);
      }
    }
    parent.appendChild(list);
  }

  private renderBeltPanel(parent: HTMLElement, b: BuildingEntity): void {
    const rate = getBeltItemsPerMin(b.type);
    const def = BUILDINGS[b.type];
    const tpCard = document.createElement('div');
    tpCard.innerHTML = this.buildThroughputCardHtml({
      eyebrow: `CONVEYOR LOGISTICS • ${def.code}`,
      title: def.name,
      subtitle: `${b.beltItems.length} item(s) currently riding this segment`,
      status: { label: `⚡ ${rate} ITEMS/MIN`, tone: 'ok' },
      inputsHeader: 'MAX THROUGHPUT CAPACITY',
      outputsHeader: 'UPGRADE BEHAVIOR',
      inputsHtml: `<div class="tp-power-out" style="border-left-color:${def.color};border-color:${def.color}66"><strong style="color:${def.color}">${rate} items/min</strong><span>Continuous Belt Speed</span></div>`,
      outputsHtml: `<div class="tp-empty-note">Upgrading preserves curves, ramp inclines, and all items on the belt.</div>`,
    });
    parent.appendChild(tpCard);

    this.renderTierUpgradeBar(parent, b);
  }

  /**
   * Renders a 1-click in-place tier selector inside Extractor (Mk.1–Mk.3), Conveyor Belt (Mk.1–Mk.5),
   * and Power Pole (Mk.1–Mk.3) inspectors, preserving cables, overclock cores, and items.
   */
  private renderTierUpgradeBar(parent: HTMLElement, b: BuildingEntity): void {
    const family = getUpgradeFamily(b.type);
    if (!family || family.length < 2) return;

    const wrap = document.createElement('div');
    wrap.className = 'tier-upgrade-box';

    const hdr = document.createElement('div');
    hdr.className = 'section-label';
    hdr.style.marginBottom = '6px';
    hdr.textContent = isBeltType(b.type)
      ? 'Upgrade Conveyor Tier In-Place (Segment or Full Connected Line)'
      : isPowerPoleType(b.type)
        ? 'Upgrade Power Pole Tier In-Place (Keeps All Connected Cables)'
        : 'Upgrade Extractor Tier In-Place (Keeps Cable & Overclock Cores)';
    wrap.appendChild(hdr);

    const row = document.createElement('div');
    row.className = 'tier-upgrade-row';

    for (const targetType of family) {
      const tDef = BUILDINGS[targetType];
      const isCurrent = b.type === targetType;
      const specShort = isBeltType(targetType)
        ? `${getBeltItemsPerMin(targetType)}/min`
        : isPowerPoleType(targetType)
          ? `${POWER_SPECS[targetType].maxConnections} Ports • ${getPowerPoleRangeTiles(targetType) * TILE_SIZE}m`
          : `${targetType === 'miner_mk3' ? '4×' : targetType === 'miner_mk2' ? '2×' : '1×'} • ${POWER_SPECS[targetType].demandMW} MW`;
      const costText = tDef.costs.map((c) => `${c.amount}× ${ITEMS[c.item]?.name ?? c.item}`).join(', ');
      const costChipsHtml = tDef.costs
        .map(
          (c) =>
            `<span class="tier-uc-cost-chip" title="${ITEMS[c.item]?.name ?? c.item}"><img src="${getItemIcon(c.item)}" alt="${ITEMS[c.item]?.name ?? c.item}" />${c.amount}</span>`
        )
        .join('');

      const card = document.createElement('div');
      card.className = `tier-upgrade-card${isCurrent ? ' active' : ''}`;
      card.style.borderTopColor = tDef.color;
      card.innerHTML = `
        <div class="tier-uc-title">${tDef.name.replace('Conveyor Belt ', 'Belt ')}</div>
        <div class="tier-uc-spec" style="color:${tDef.color}">${specShort}</div>
        <div class="tier-uc-cost" title="${costText}">${costChipsHtml}</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'tier-uc-actions';

      const segBtn = document.createElement('button');
      segBtn.className = `btn${isCurrent ? ' secondary' : ''}`;
      segBtn.textContent = isCurrent ? 'Current' : isBeltType(targetType) ? 'Segment' : 'Upgrade';
      segBtn.disabled = isCurrent;
      segBtn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'UPGRADE_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          targetType,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      actions.appendChild(segBtn);

      if (isBeltType(targetType)) {
        const lineBtn = document.createElement('button');
        lineBtn.className = 'btn secondary';
        lineBtn.textContent = 'Full Line';
        lineBtn.title = `Upgrade every connected belt in this conveyor line to ${tDef.name}`;
        lineBtn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'UPGRADE_BUILDING',
            playerId: this.transport.localPlayerId,
            gx: b.gx,
            gz: b.gz,
            targetType,
            network: true,
          });
          if (res.message) this.showToast(res.message);
          this.lastInspectorSig = '';
          this.renderInspector(this.transport.getWorldState());
        });
        actions.appendChild(lineBtn);
      }

      card.appendChild(actions);
      row.appendChild(card);
    }

    wrap.appendChild(row);
    parent.appendChild(wrap);
    void BELT_TIERS;
  }

  private renderLogisticsRouterPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const isSplitter = b.type === 'splitter';
    const ports = getBuildingWorldPorts(b);
    const dirNames = ['North (-Z)', 'East (+X)', 'South (+Z)', 'West (-X)'];
    const sideNames: Record<string, string> = {
      front: 'FRONT',
      back: 'BACK',
      left: 'LEFT',
      right: 'RIGHT',
    };

    const banner = document.createElement('div');
    banner.className = 'power-banner powered';
    banner.innerHTML = isSplitter
      ? '<span>⑂ L-06 CONVEYOR SPLITTER • 1 IN → 3 OUT (ROUND-ROBIN)</span><span>0 MW PASSIVE</span>'
      : '<span>⑃ L-07 CONVEYOR MERGER • 3 IN → 1 OUT (FAIR MERGE)</span><span>0 MW PASSIVE</span>';
    parent.appendChild(banner);

    const lbl = document.createElement('div');
    lbl.className = 'section-label';
    lbl.textContent = 'Live Port Connections';
    parent.appendChild(lbl);

    for (const wp of ports) {
      const nb = getBuildingAtTile(state.buildings, wp.outsideGx, wp.outsideGz);
      const isOut = wp.slot.kind === 'out';
      const badgeColor = isOut ? '#22c55e' : '#f97316';
      const badgeLabel = isOut ? 'OUT [GREEN]' : 'IN [ORANGE]';
      const connText = nb ? `Connected → ${BUILDINGS[nb.type].name}` : 'Open (No belt connected)';

      const row = document.createElement('div');
      row.className = 'recipe-row';
      row.innerHTML = `
        <div class="recipe-meta">
          <strong style="color:${badgeColor}">${sideNames[wp.slot.side] ?? wp.slot.side.toUpperCase()} • ${badgeLabel}</strong>
          <div>${dirNames[wp.outwardDir]} — ${connText}</div>
        </div>
      `;
      parent.appendChild(row);
    }

    const q = b.routerQueue ?? [];
    const qLbl = document.createElement('div');
    qLbl.className = 'section-label';
    qLbl.style.marginTop = '10px';
    qLbl.textContent = `Internal Pass-Through Buffer (${q.length} / 3)`;
    parent.appendChild(qLbl);

    const qRow = document.createElement('div');
    qRow.className = 'recipe-icons-line';
    if (q.length === 0) {
      qRow.innerHTML = '<span class="recipe-meta">Flowing clear — 0 items backed up</span>';
    } else {
      qRow.innerHTML = q
        .map((id) => `<span class="mini-item-chip"><img src="${getItemIcon(id)}" alt="${ITEMS[id]?.name ?? id}" />${ITEMS[id]?.name ?? id}</span>`)
        .join('');
    }
    parent.appendChild(qRow);
  }

  private renderStorageGrid(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const usedSlots = b.storageSlots.filter((s) => s !== null && s.count > 0).length;
    const totalItems = b.storageSlots.reduce((sum, s) => sum + (s?.count ?? 0), 0);
    const maxItems = STORAGE_SLOT_COUNT * STORAGE_STACK_SIZE;
    const fillPct = Math.min(100, (totalItems / maxItems) * 100);
    const isFull = totalItems >= maxItems;

    // Header stats + Take All button
    const topBar = document.createElement('div');
    topBar.className = 'storage-topbar';
    topBar.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          STORAGE GRID // ${usedSlots} / ${STORAGE_SLOT_COUNT} SLOTS
          ${isFull ? '<span class="storage-full-pill">FULL</span>' : ''}
        </div>
        <div class="recipe-meta">${totalItems} / ${maxItems} items (${STORAGE_STACK_SIZE} per stack)</div>
      </div>
    `;

    const takeAllBtn = document.createElement('button');
    takeAllBtn.className = 'btn';
    takeAllBtn.textContent = 'Take All';
    takeAllBtn.disabled = totalItems === 0;
    takeAllBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'TAKE_ALL_STORAGE',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });
    topBar.appendChild(takeAllBtn);
    parent.appendChild(topBar);

    const prog = document.createElement('div');
    prog.className = 'progress-bar';
    prog.innerHTML = `<div class="progress-fill" style="width:${fillPct}%"></div>`;
    parent.appendChild(prog);

    // 6x4 Visual Storage Slot Grid (pictures only + count badge)
    const grid = document.createElement('div');
    grid.className = 'inv-grid cols-6';

    for (let i = 0; i < STORAGE_SLOT_COUNT; i++) {
      const stack = b.storageSlots[i];
      grid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          hint: 'Click to take stack',
          onClick: stack
            ? () => {
                const res = this.transport.sendCommand({
                  type: 'TAKE_STORAGE_SLOT',
                  playerId: this.transport.localPlayerId,
                  gx: b.gx,
                  gz: b.gz,
                  slotIndex: i,
                });
                if (res.message) this.showToast(res.message);
                this.lastInspectorSig = '';
                this.renderInspector(this.transport.getWorldState());
              }
            : undefined,
        })
      );
    }
    parent.appendChild(grid);

    // Visual Player Inventory Grid below crate (scrollable expanded bag — click any icon to deposit up to 50!)
    const player = state.players[this.transport.localPlayerId];
    const playerStacks = this.bagToStacks(player?.inventory ?? {}, PLAYER_INVENTORY_SLOTS, 'item').filter(
      (s): s is ItemStack => s !== null
    );
    if (playerStacks.length > 0) {
      const depLabel = document.createElement('div');
      depLabel.className = 'section-label';
      depLabel.style.marginTop = '12px';
      depLabel.textContent = `Your Inventory (${playerStacks.length}/${PLAYER_INVENTORY_SLOTS} Slots — Click Icon to Deposit)`;
      parent.appendChild(depLabel);

      const depGrid = document.createElement('div');
      depGrid.className = 'inv-grid cols-6 crate-player-bag-scroll';
      playerStacks.forEach((stack, i) => {
        depGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack,
            maxStack: ITEMS[stack.item]?.stackSize ?? STORAGE_STACK_SIZE,
            disabled: isFull,
            hint: 'Click to deposit up to 50 into crate',
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'INSERT_INTO_BUILDING',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                item: stack.item,
                amount: Math.min(stack.count, STORAGE_STACK_SIZE),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(depGrid);
    }
  }

  private renderCraftModal(state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    if (!player) return;

    const eq = player.equipment ?? createDefaultPlayerEquipment();
    const sig = JSON.stringify({
      inv: player.inventory,
      eq,
      hp: player.hp,
      sort: this.inventorySortMode,
      activeHand: this.activeHandItem,
    });
    if (sig === this.lastCraftInvSig && this.inventoryListEl.children.length > 0) {
      return;
    }
    this.lastCraftInvSig = sig;

    const equipItemFromBag = (itemId: ItemId): void => {
      const res = this.transport.sendCommand({
        type: 'EQUIP_ITEM',
        playerId: this.transport.localPlayerId,
        itemId,
      });
      if (res.message) this.showToast(res.message);
      this.lastCraftInvSig = '';
      this.renderCraftModal(this.transport.getWorldState());
    };

    // 1. Equipment Shortcuts row (6 slots showing equippable gear currently in inventory)
    this.equipShortcutsGridEl.innerHTML = '';
    const equippableEntries = Object.entries(player.inventory)
      .filter(([id, count]) => (count ?? 0) > 0 && isEquippableItem(id))
      .sort(([a], [b]) => (ITEMS[a]?.tier ?? 0) - (ITEMS[b]?.tier ?? 0));

    for (let i = 0; i < 6; i++) {
      const entry = equippableEntries[i];
      if (entry) {
        const [itemId, count] = entry;
        const targetSlot = getEquipmentSlotForItem(itemId);
        const slotEl = this.createIconSlot({
          index: i,
          stack: { item: itemId, count: count ?? 1 },
          maxStack: ITEMS[itemId]?.stackSize ?? 1,
          hint: targetSlot
            ? `Click to equip into ${EQUIPMENT_SLOT_LABELS[targetSlot]}`
            : 'Click to equip',
          onClick: () => equipItemFromBag(itemId),
        });
        this.equipShortcutsGridEl.appendChild(slotEl);
      } else {
        this.equipShortcutsGridEl.appendChild(
          this.createIconSlot({
            index: i,
            stack: null,
            hint: 'Equipment shortcut slot',
          })
        );
      }
    }

    // 2. Main Inventory Grid (6 columns wide, scrollable)
    this.inventoryListEl.innerHTML = '';
    this.inventoryListEl.className = 'inv-grid cols-6 inv-main-grid';
    let invStacks = this.bagToStacks(player.inventory, PLAYER_INVENTORY_SLOTS, 'item');
    if (this.inventorySortMode === 'category') {
      const filled = invStacks.filter((s): s is ItemStack => s !== null);
      filled.sort((a, b) => {
        const eqDiff = Number(isEquippableItem(b.item)) - Number(isEquippableItem(a.item));
        if (eqDiff !== 0) return eqDiff;
        const tierDiff = (ITEMS[a.item]?.tier ?? 0) - (ITEMS[b.item]?.tier ?? 0);
        if (tierDiff !== 0) return tierDiff;
        return (ITEMS[a.item]?.name ?? a.item).localeCompare(ITEMS[b.item]?.name ?? b.item);
      });
      invStacks = [...filled, ...Array(Math.max(0, PLAYER_INVENTORY_SLOTS - filled.length)).fill(null)];
    }

    const filledCount = invStacks.filter((s) => s !== null).length;
    this.invSlotCountEl.textContent = `${filledCount} / ${PLAYER_INVENTORY_SLOTS}`;

    invStacks.forEach((stack, i) => {
      const eqSlot = stack ? getEquipmentSlotForItem(stack.item) : null;
      const slotEl = this.createIconSlot({
        index: i,
        stack,
        maxStack: stack ? ITEMS[stack.item]?.stackSize ?? STORAGE_STACK_SIZE : STORAGE_STACK_SIZE,
        hint: eqSlot ? `Click to equip into ${EQUIPMENT_SLOT_LABELS[eqSlot]}` : undefined,
        onClick: stack && eqSlot ? () => equipItemFromBag(stack.item) : undefined,
      });
      if (eqSlot) {
        slotEl.classList.add('equippable-item');
      }
      this.inventoryListEl.appendChild(slotEl);
    });

    // 3. Character Body Equipment Slots (HEAD / BODY / BACK / LEGS)
    const bodySlotContainers: Record<(typeof BODY_EQUIPMENT_SLOTS)[number], HTMLElement> = {
      head: this.equipHeadEl,
      body: this.equipBodyEl,
      back: this.equipBackEl,
      legs: this.equipLegsEl,
    };

    for (const slotId of BODY_EQUIPMENT_SLOTS) {
      const container = bodySlotContainers[slotId];
      container.innerHTML = '';
      const equippedId = eq[slotId];
      if (equippedId) {
        const el = this.createIconSlot({
          index: 0,
          stack: { item: equippedId, count: 1 },
          maxStack: 1,
          hint: `${EQUIPMENT_SLOT_LABELS[slotId]} • Click to unequip`,
          onClick: () => {
            const res = this.transport.sendCommand({
              type: 'UNEQUIP_ITEM',
              playerId: this.transport.localPlayerId,
              slot: slotId,
            });
            if (res.message) this.showToast(res.message);
            this.lastCraftInvSig = '';
            this.renderCraftModal(this.transport.getWorldState());
          },
        });
        container.appendChild(el);
      } else {
        const empty = document.createElement('div');
        empty.className = 'inv-slot empty';
        empty.title = `${EQUIPMENT_SLOT_LABELS[slotId]}: ${EQUIPMENT_SLOT_HINTS[slotId]}`;
        empty.innerHTML = `<span class="equip-slot-placeholder">${slotId}</span>`;
        container.appendChild(empty);
      }
    }

    // 4. HANDS Multi-Slot Cluster (3x2 = 6 slots)
    this.equipHandsEl.innerHTML = '';
    const activeHandIconId = HAND_EQUIPMENT_BY_ID[this.activeHandItem]?.iconItemId;
    for (let i = 0; i < HAND_EQUIPMENT_SLOT_COUNT; i++) {
      const handItemId = eq.hands[i] ?? null;
      if (handItemId) {
        const el = this.createIconSlot({
          index: i,
          stack: { item: handItemId, count: 1 },
          maxStack: 1,
          hint: `HANDS [${i + 1}] • Click to unequip`,
          onClick: () => {
            const res = this.transport.sendCommand({
              type: 'UNEQUIP_ITEM',
              playerId: this.transport.localPlayerId,
              slot: 'hands',
              handIndex: i,
            });
            if (res.message) this.showToast(res.message);
            this.lastCraftInvSig = '';
            this.renderCraftModal(this.transport.getWorldState());
          },
        });
        if (handItemId === activeHandIconId) {
          el.classList.add('hand-active');
        }
        this.equipHandsEl.appendChild(el);
      } else {
        const empty = document.createElement('div');
        empty.className = 'inv-slot empty';
        empty.title = `HANDS [${i + 1}]: ${EQUIPMENT_SLOT_HINTS.hands}`;
        this.equipHandsEl.appendChild(empty);
      }
    }

    // 5. Compact Runner Shell Loadout Telemetry Strip
    const radShield = getPlayerRadiationShield(player);
    const radSealText = radShield.fullySealed
      ? '100% SEALED'
      : radShield.hasSuit
        ? '65% (NEED HEAD)'
        : radShield.hasHelmet
          ? '25% (NEED SUIT)'
          : 'NONE';
    const backRig = eq.back ? ITEMS[eq.back]?.name ?? eq.back : 'NONE';
    const legRig = eq.legs ? ITEMS[eq.legs]?.name ?? eq.legs : 'STD';
    this.charStatsBarEl.innerHTML = `
      <span class="char-stat-pill">HP <strong>${Math.ceil(player.hp)}/${player.maxHp}</strong></span>
      <span class="char-stat-pill${radShield.fullySealed ? '' : ' inactive'}">RAD SEAL <strong>${radSealText}</strong></span>
      <span class="char-stat-pill${eq.back ? '' : ' inactive'}">RIG <strong>${backRig}</strong></span>
      <span class="char-stat-pill${eq.legs ? '' : ' inactive'}">LEGS <strong>${legRig}</strong></span>
    `;

    this.applyModalFocus();
  }

  private renderDirectoryModal(state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    if (!player) return;

    const sig = `${this.directorySearchQuery}|${JSON.stringify(player.inventory)}`;
    if (sig === this.lastDirectorySig && this.recipeListEl.children.length > 0) {
      return;
    }
    this.lastDirectorySig = sig;

    const q = this.directorySearchQuery;
    const matchesQuery = (r: RecipeDef): boolean => {
      if (!q) return true;
      const outName = ITEMS[r.output.item]?.name?.toLowerCase() ?? '';
      return (
        r.name.toLowerCase().includes(q) ||
        outName.includes(q) ||
        r.machine.toLowerCase().includes(q) ||
        r.inputs.some((i) => (ITEMS[i.item]?.name?.toLowerCase() ?? '').includes(q))
      );
    };

    const filteredRecipes = RECIPES.filter(matchesQuery);
    this.directoryCountBadgeEl.textContent = `${filteredRecipes.length} RECIPES`;

    this.recipeListEl.innerHTML = '';
    const activeLayers = Array.from(new Set(filteredRecipes.map((r) => r.layer))).sort((a, b) => a - b);
    if (activeLayers.length === 0) {
      this.recipeListEl.innerHTML = '<div class="recipe-meta" style="padding:16px">No matching items or recipes found.</div>';
      return;
    }

    for (const layer of activeLayers) {
      const layerRecipes = filteredRecipes.filter((r) => r.layer === layer);
      if (layerRecipes.length === 0) continue;

      const h = document.createElement('div');
      h.className = 'tier-heading';
      h.textContent = LAYER_LABELS[layer] ?? `Layer ${layer}`;
      this.recipeListEl.appendChild(h);

      for (const r of layerRecipes) {
        const unlocked = isRecipeUnlocked(state, r);
        const hasFluidIO =
          r.inputs.some((i) => ITEMS[i.item]?.form !== 'SOLID') ||
          (r.outputs ?? [r.output]).some((o) => ITEMS[o.item]?.form !== 'SOLID');
        const canCraft = unlocked && !hasFluidIO && r.inputs.every((ing) => (player.inventory[ing.item] ?? 0) >= ing.amount);
        const row = document.createElement('div');
        row.className = `recipe-row visual-recipe-row${canCraft ? ' can-craft' : ''}`;
        if (!unlocked) row.style.opacity = '0.52';
        row.innerHTML = this.buildVisualRecipeFlowHtml(r, {
          playerInventory: player.inventory,
          showMachine: true,
        });
        const btn = document.createElement('button');
        btn.className = `btn recipe-action-btn${!unlocked ? ' secondary' : ''}`;
        btn.textContent = !unlocked ? '🔒 Locked' : hasFluidIO ? 'Pipe Req' : 'Craft';
        btn.disabled = !canCraft;
        btn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'HAND_CRAFT',
            playerId: this.transport.localPlayerId,
            recipeId: r.id,
          });
          if (res.ok) audioEngine.play('sfx_hand_craft');
          if (res.message) this.showToast(res.message);
          this.lastDirectorySig = '';
          this.renderDirectoryModal(this.transport.getWorldState());
        });
        row.appendChild(btn);
        this.recipeListEl.appendChild(row);
      }
    }

    this.applyModalFocus();
  }

  private renderOrbitalUplinkPanel(parent: HTMLElement, state: WorldState): void {
    const prog = state.progression;
    const phaseDef = ORBITAL_DCON_PHASES.find((ph) => ph.phase === prog.orbitalPhase);
    const player = state.players[this.transport.localPlayerId];
    const rocket = prog.orbitalRocket;
    const rocketDocked = !rocket || rocket.phase === 'docked';
    const rocketEta = Math.max(1, Math.ceil(rocket?.returnEtaSec ?? 0));

    const banner = document.createElement('div');
    banner.className = 'power-banner powered';
    banner.innerHTML = `
      <span>${
        prog.charterCompleted
          ? '★ TAU CETI CHARTER COMPLETE — SLIPSPACE LAUNCHED ★'
          : `🛰 ${phaseDef ? `${phaseDef.code} // ${phaseDef.name}` : 'CHARTER COMPLETE'}`
      }</span>
      <span>${prog.sandboxUnlockAll ? 'PLAYTEST: ALL UNLOCKED' : 'PROGRESSION ACTIVE'}</span>
    `;
    parent.appendChild(banner);

    // Live Marathon Orbital Rocket Telemetry Banner
    const rocketBanner = document.createElement('div');
    rocketBanner.className = `power-banner ${rocketDocked ? 'powered' : 'overloaded'}`;
    rocketBanner.style.marginTop = '6px';
    const rocketStatusLabel =
      !rocket || rocket.phase === 'docked'
        ? '🚀 DCON-01 ROCKET: DOCKED & ARMED ON PAD'
        : rocket.phase === 'ignition'
          ? `🔥 DCON-P${rocket.launchedPhase} IGNITION — CLAMPS RETRACTING`
          : rocket.phase === 'ascending'
            ? `🚀 DCON-P${rocket.launchedPhase} ASCENDING TO ORBIT`
            : rocket.phase === 'in_orbit'
              ? `🛰 PAYLOAD TRANSIT IN ORBIT — RETURNING IN ${rocketEta}s`
              : rocket.phase === 'descending'
                ? `🔥 RETRO-BURN DESCENT — LANDING IN ${rocketEta}s`
                : '✓ TOUCHDOWN CONFIRMED — LOCKING GANTRY CLAMPS';
    rocketBanner.innerHTML = `
      <span>${rocketStatusLabel}</span>
      <span>${rocketDocked ? 'READY FOR PAYLOAD' : 'PAD LOCKED'}</span>
    `;
    parent.appendChild(rocketBanner);

    if (phaseDef && !prog.charterCompleted) {
      const meta = document.createElement('p');
      meta.className = 'recipe-meta';
      meta.style.marginBottom = '10px';
      meta.textContent = rocketDocked
        ? `Milestone Track: ${phaseDef.unlocksDescription}. Belt parts into the rear intake or deliver directly below — once complete, the DCON rocket blasts into orbit and returns ~30s later.`
        : `Rocket currently delivering DCON-P${rocket.launchedPhase} payload. Belts & manual loading resume automatically once the rocket lands back on the stand.`;
      parent.appendChild(meta);

      const reqHeader = document.createElement('div');
      reqHeader.className = 'section-label';
      reqHeader.textContent = 'Active Phase Charter Manifest';
      parent.appendChild(reqHeader);

      for (const req of phaseDef.requirements) {
        const target = getScaledPhaseTarget(req.fullCharterCount);
        const delivered = prog.phaseSubmitted[req.itemId] ?? 0;
        const pct = Math.min(100, (delivered / target) * 100);
        const def = ITEMS[req.itemId];
        const have = player?.inventory[req.itemId] ?? 0;
        const remaining = Math.max(0, target - delivered);

        const row = document.createElement('div');
        row.className = `recipe-row${delivered >= target ? ' selected' : ''}`;
        const iconHtml = def
          ? `<span class="mini-item-chip"><img src="${getItemIcon(req.itemId)}" alt="${def.name}" />${delivered}/${target}</span>`
          : `<span class="mini-item-chip">${req.itemId}: ${delivered}/${target}</span>`;

        row.innerHTML = `
          <div class="recipe-meta" style="flex:1">
            <strong>${def?.name ?? req.itemId}</strong> <span style="color:#94a3b8">(Full Charter: ${req.fullCharterCount})</span>
            <div class="recipe-icons-line" style="margin-top:4px">${iconHtml} <span style="color:#94a3b8">• In Bag: ${have}</span></div>
            <div class="progress-bar" style="margin-top:6px"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>
        `;

        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.textContent = !rocketDocked ? 'In Flight' : delivered >= target ? 'Done' : 'Deliver';
        btn.disabled = !rocketDocked || remaining <= 0 || have <= 0;
        btn.addEventListener('click', () => {
          const beforeSeq = this.transport.getWorldState().progression.orbitalRocket?.launchSeq ?? 0;
          const res = this.transport.sendCommand({
            type: 'SUBMIT_ORBITAL_PART',
            playerId: this.transport.localPlayerId,
            itemId: req.itemId,
            amount: Math.min(have, remaining),
          });
          if (res.message) this.showToast(res.message);
          const afterState = this.transport.getWorldState();
          const afterSeq = afterState.progression.orbitalRocket?.launchSeq ?? 0;
          if (afterSeq > beforeSeq) {
            this.lastRocketLaunchSeq = afterSeq;
            this.closeModals();
            return;
          }
          this.lastInspectorSig = '';
          this.renderInspector(afterState);
        });
        row.appendChild(btn);
        parent.appendChild(row);
      }
    }

    const roadLabel = document.createElement('div');
    roadLabel.className = 'section-label';
    roadLabel.style.marginTop = '12px';
    roadLabel.textContent = 'Tau Ceti Charter Roadmap (Phases 1–5)';
    parent.appendChild(roadLabel);

    for (const ph of ORBITAL_DCON_PHASES) {
      const done = prog.charterCompleted || ph.phase < prog.orbitalPhase;
      const active = !prog.charterCompleted && ph.phase === prog.orbitalPhase;
      const line = document.createElement('div');
      line.className = 'recipe-meta';
      line.style.marginBottom = '4px';
      line.innerHTML = `<strong style="color:${done ? '#b8e617' : active ? '#15d4b6' : '#94a3b8'}">${done ? '✓' : active ? '▶' : '•'} ${ph.code}</strong> — ${ph.unlocksDescription}`;
      parent.appendChild(line);
    }
  }

  private renderSinkPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const prog = state.progression;
    const nextThreshold = getNextScripThreshold(prog.scripEarned);
    const pct = Math.min(100, (prog.sinkPoints / nextThreshold) * 100);
    const availableScrip = Math.max(0, prog.scripEarned - prog.scripPrinted);

    const progWrap = document.createElement('div');
    progWrap.innerHTML = `
      <div class="section-label">Next Syndicate Scrip — ${prog.sinkPoints} / ${nextThreshold} pts (${pct.toFixed(0)}%)</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
    `;
    parent.appendChild(progWrap);

    const scripBar = document.createElement('div');
    scripBar.className = 'storage-topbar';
    scripBar.style.marginTop = '10px';
    scripBar.innerHTML = `
      <div>
        <div class="section-label inline-icon-label" style="margin-bottom:2px">
          <img class="inline-item-icon" src="${getItemIcon('curr_scrip')}" alt="Syndicate Scrip" />
          SYNDICATE SCRIP READY: ${availableScrip}
        </div>
        <div class="recipe-meta">Lifetime Minted: ${prog.scripEarned} • Belt surplus items into rear chute or click below</div>
      </div>
    `;
    const printBtn = document.createElement('button');
    printBtn.className = 'btn';
    printBtn.textContent = `Print ${availableScrip} Scrip`;
    printBtn.disabled = availableScrip <= 0;
    printBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'PRINT_SCRIP',
        playerId: this.transport.localPlayerId,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });
    scripBar.appendChild(printBtn);
    parent.appendChild(scripBar);

    const player = state.players[this.transport.localPlayerId];
    const sinkableIds = Object.keys(player?.inventory ?? {}).filter((id) => {
      const count = player?.inventory[id] ?? 0;
      const def = ITEMS[id];
      return count > 0 && def && def.sinkPoints !== null && def.sinkPoints > 0;
    });

    const invLabel = document.createElement('div');
    invLabel.className = 'section-label';
    invLabel.style.marginTop = '12px';
    invLabel.textContent = 'Deconstruct From Inventory (Click Icon to Shred up to 5)';
    parent.appendChild(invLabel);

    if (sinkableIds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'recipe-meta';
      empty.textContent = 'No sinkable items in inventory. Feed surplus parts via conveyor belt for automatic Scrip!';
      parent.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'inv-grid cols-6';
      sinkableIds.forEach((itemId, i) => {
        const count = player!.inventory[itemId] ?? 0;
        const pts = ITEMS[itemId].sinkPoints ?? 0;
        grid.appendChild(
          this.createIconSlot({
            index: i,
            stack: { item: itemId, count },
            disabled: b.powerStatus !== 'powered',
            hint: `Click to shred up to 5 (${pts} pts each)`,
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'SINK_ITEM',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                itemId,
                amount: Math.min(count, 5),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(grid);
    }
  }

  private renderShellArmoryPanel(parent: HTMLElement, state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    const banner = document.createElement('div');
    banner.className = 'power-banner powered';
    banner.innerHTML = `
      <span>⚙ ARACHNE SHELL ARMORY • 0 MW WORKBENCH</span>
      <span>RUNNER EQUIPMENT &amp; TOOLS</span>
    `;
    parent.appendChild(banner);

    const armoryRecipes = getRecipesForMachine('shell_armory');
    const hdr = document.createElement('div');
    hdr.className = 'section-label';
    hdr.textContent = `Available Equipment Schematics (${armoryRecipes.length})`;
    parent.appendChild(hdr);

    for (const r of armoryRecipes) {
      const canCraft = Boolean(player && r.inputs.every((ing) => (player.inventory[ing.item] ?? 0) >= ing.amount));
      const row = document.createElement('div');
      row.className = `recipe-row visual-recipe-row${canCraft ? ' can-craft' : ''}`;
      row.innerHTML = this.buildVisualRecipeFlowHtml(r, {
        playerInventory: player?.inventory,
        showMachine: false,
      });
      const btn = document.createElement('button');
      btn.className = 'btn recipe-action-btn';
      btn.textContent = 'Fabricate';
      btn.disabled = !canCraft;
      btn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'HAND_CRAFT',
          playerId: this.transport.localPlayerId,
          recipeId: r.id,
        });
        if (res.ok) audioEngine.play('sfx_hand_craft');
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      row.appendChild(btn);
      parent.appendChild(row);
    }
  }

  private renderFluidExtractorPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const node = state.nodes[tileKey(b.gx, b.gz)];
    const fallbackFluid: ItemId = b.type === 'well_pressurizer' ? 'gas_cryo_n2' : 'fld_coolant';
    const fluidId: ItemId = node && ITEMS[node.resource]?.form !== 'SOLID' ? node.resource : fallbackFluid;
    const fluidDef = ITEMS[fluidId];
    const amt = b.fluidBuffers[fluidId] ?? 0;
    const pct = Math.min(100, (amt / MAX_FLUID_BUFFER) * 100);
    const speedMult = getOverclockSpeedMult(b.overclockCores);
    const baseRate = b.type === 'well_pressurizer' ? 240 : 120;
    const actualRate = baseRate * speedMult;
    const isFull = amt >= MAX_FLUID_BUFFER - 0.5;
    const status =
      b.powerStatus !== 'powered'
        ? { label: '⚡ NO POWER', tone: 'error' as const }
        : isFull
          ? { label: '⚠ TANK FULL', tone: 'warn' as const }
          : { label: '● PUMPING 100%', tone: 'ok' as const };

    const tpWrap = document.createElement('div');
    tpWrap.innerHTML = this.buildThroughputCardHtml({
      eyebrow: b.type === 'well_pressurizer' ? 'ACTIVE GAS PRESSURIZATION' : 'ACTIVE FLUID EXTRACTION',
      title: fluidDef?.name ?? fluidId,
      subtitle:
        b.type === 'well_pressurizer'
          ? 'Zero Head-Lift Gas • Pipe Out [GREEN]'
          : 'Pressurized Liquid • Pipe Out [GREEN]',
      status,
      speedMult,
      inputsHtml: `<div class="tp-empty-note">💧 WELL / POOL SOURCE<br/><span>0 material input required</span></div>`,
      outputsHtml: this.buildThroughputItemRowHtml({
        itemId: fluidId,
        ratePerMin: actualRate,
        kind: 'out',
        subText: `${amt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³ buffered`,
        alert: isFull,
      }),
    });
    parent.appendChild(tpWrap);

    const tankWrap = document.createElement('div');
    tankWrap.innerHTML = `
      <div class="section-label">Internal Pressurized Tank — ${amt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${fluidDef?.color ?? '#38bdf8'}"></div></div>
    `;
    parent.appendChild(tankWrap);
  }

  private renderPipePanel(parent: HTMLElement, b: BuildingEntity): void {
    const entries = Object.entries(b.fluidBuffers).filter(([, amt]) => (amt ?? 0) > 0.01);
    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'recipe-meta';
      empty.textContent = 'Fluid Pipe P-04 (300 m³/min) — Empty. Connect directly to a powered Fluid Extractor FE-02.';
      parent.appendChild(empty);
      return;
    }
    const [fluidId, rawAmt] = entries[0];
    const amt = rawAmt ?? 0;
    const def = ITEMS[fluidId];
    const pct = Math.min(100, (amt / MAX_FLUID_BUFFER) * 100);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="recipe-icons-line" style="margin-bottom:8px">
        <span class="mini-item-chip"><img src="${getItemIcon(fluidId)}" alt="${def?.name ?? fluidId}" />${def?.name ?? fluidId}</span>
        <span class="recipe-meta">${amt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³ (Max 300 m³/min)</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${def?.color ?? '#38bdf8'}"></div></div>
    `;
    parent.appendChild(wrap);

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.marginTop = '10px';

    const flushSegBtn = document.createElement('button');
    flushSegBtn.className = 'btn secondary';
    flushSegBtn.textContent = 'Flush Segment';
    flushSegBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'FLUSH_PIPE',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        network: false,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });

    const flushNetBtn = document.createElement('button');
    flushNetBtn.className = 'btn';
    flushNetBtn.textContent = 'Flush Pipe Network';
    flushNetBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'FLUSH_PIPE',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        network: true,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });

    actions.appendChild(flushSegBtn);
    actions.appendChild(flushNetBtn);
    parent.appendChild(actions);
  }

  private renderThermalGeneratorPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const waterAmt = b.fluidBuffers.fld_coolant ?? 0;
    const hasWater = waterAmt >= 0.05;
    const active = b.fuelBurnRemaining > 0 && hasWater;

    const banner = document.createElement('div');
    banner.className = `power-banner ${active && b.powerStatus === 'powered' ? 'powered' : b.powerStatus === 'overloaded' ? 'overloaded' : 'unpowered'}`;
    banner.innerHTML = `
      <span>${
        active
          ? '⚡ GENERATING 75 MW'
          : !hasWater
            ? '⚠ NEEDS COOLANT WATER (PIPE P-04)'
            : '⚠ OFFLINE — LOAD CARBONITE ORE'
      }</span>
      <span>GRID ${b.gridDemandMW} / ${b.gridCapacityMW} MW</span>
    `;
    parent.appendChild(banner);

    const thermalOrder: ItemId[] = ['ore_carbonite', 'part_coke', 'fuel_comp_carb'];
    const activeSolidFuel = thermalOrder.find((fid) => (b.fuelInventory[fid] ?? 0) > 0) ?? 'ore_carbonite';
    const burnSec = THERMAL_FUEL_BURN_SECONDS[activeSolidFuel] ?? 4;
    const fuelPerMin = 60 / burnSec;
    const acceptedFuelChips = thermalOrder
      .map((fid) => {
        const sec = THERMAL_FUEL_BURN_SECONDS[fid] ?? 4;
        return `<span class="tp-alt-chip"><img src="${getItemIcon(fid)}" alt="${ITEMS[fid].name}" />${ITEMS[fid].name}: <strong>${this.formatPerMin(60 / sec, 'SOLID', true)}</strong></span>`;
      })
      .join('');
    const tpWrap = document.createElement('div');
    tpWrap.innerHTML = this.buildThroughputCardHtml({
      eyebrow: 'CONTINUOUS THERMAL OPERATION • 100% UPTIME',
      title: 'Thermal Steam Cycle (75 MW)',
      subtitle: 'Steady burn rate while online',
      status: active
        ? { label: '● GENERATING 75 MW', tone: 'ok' }
        : !hasWater
          ? { label: '⏸ LOW COOLANT', tone: 'warn' }
          : { label: '⏸ NO FUEL', tone: 'warn' },
      inputsHeader: 'REQUIRED INPUT / MIN',
      outputsHeader: 'POWER OUTPUT',
      inputsHtml:
        this.buildThroughputItemRowHtml({
          itemId: activeSolidFuel,
          ratePerMin: fuelPerMin,
          kind: 'in',
          subText: `${burnSec}s burn each • Hopper: ${b.fuelInventory[activeSolidFuel] ?? 0}`,
          alert: b.fuelBurnRemaining <= 0 && (b.fuelInventory[activeSolidFuel] ?? 0) <= 0,
        }) +
        this.buildThroughputItemRowHtml({
          itemId: 'fld_coolant',
          ratePerMin: 45,
          kind: 'in',
          subText: `Tank: ${waterAmt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³`,
          alert: !hasWater,
        }),
      outputsHtml: `<div class="tp-power-out"><strong>75 MW</strong><span>Continuous Power</span></div>`,
      footerHtml: `<div class="tp-alt-label">Accepted Solid Fuels (at 75 MW):</div><div class="tp-alt-list">${acceptedFuelChips}</div>`,
    });
    parent.appendChild(tpWrap);

    const burnPct = b.fuelBurnDuration > 0 ? Math.min(100, (b.fuelBurnRemaining / b.fuelBurnDuration) * 100) : 0;
    const burnWrap = document.createElement('div');
    burnWrap.innerHTML = `
      <div class="section-label" data-live-label>Active Fuel Burn — ${b.fuelBurnRemaining > 0 ? `${b.fuelBurnRemaining.toFixed(1)}s remaining` : 'Empty'}</div>
      <div class="progress-bar"><div class="progress-fill" data-live-fill style="width:${burnPct}%"></div></div>
    `;
    parent.appendChild(burnWrap);

    const waterPct = Math.min(100, (waterAmt / MAX_FLUID_BUFFER) * 100);
    const waterWrap = document.createElement('div');
    waterWrap.style.marginTop = '10px';
    waterWrap.innerHTML = `
      <div class="section-label">Coolant Water Tank (45 m³/min req) — ${waterAmt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${waterPct}%;background:#38bdf8"></div></div>
    `;
    parent.appendChild(waterWrap);

    const qLabel = document.createElement('div');
    qLabel.className = 'section-label';
    qLabel.style.marginTop = '12px';
    qLabel.textContent = 'Thermal Fuel Hopper (Belt or Load Carbonite Ore)';
    parent.appendChild(qLabel);

    const hopperGrid = document.createElement('div');
    hopperGrid.className = 'inv-grid cols-4';
    hopperGrid.style.marginBottom = '12px';
    const fuelStacks = this.bagToStacks(b.fuelInventory, 4, 50);
    fuelStacks.forEach((stack, i) => {
      hopperGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack && i === 0 ? 'ore_carbonite' : undefined,
        })
      );
    });
    parent.appendChild(hopperGrid);

    const player = state.players[this.transport.localPlayerId];
    const fuelChoices = (Object.keys(THERMAL_FUEL_BURN_SECONDS) as ItemId[]).filter(
      (id) => (player?.inventory[id] ?? 0) > 0
    );

    const addLabel = document.createElement('div');
    addLabel.className = 'section-label';
    addLabel.textContent = 'Load Thermal Fuel From Inventory';
    parent.appendChild(addLabel);

    if (fuelChoices.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'recipe-meta';
      hint.textContent = 'No Carbonite Ore in inventory — mine a Carbonite deposit (CB) or belt an Extractor directly into this generator!';
      parent.appendChild(hint);
    } else {
      const loadGrid = document.createElement('div');
      loadGrid.className = 'inv-grid cols-4';
      fuelChoices.forEach((fuelId, i) => {
        const have = player!.inventory[fuelId] ?? 0;
        loadGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack: { item: fuelId, count: have },
            hint: `Click to load up to 15 (${THERMAL_FUEL_BURN_SECONDS[fuelId]}s burn each)`,
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'ADD_FUEL',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                item: fuelId,
                amount: Math.min(have, 15),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(loadGrid);
    }
  }

  private renderFuelGeneratorPanel(parent: HTMLElement, b: BuildingEntity): void {
    const activeFuel = Object.keys(LIQUID_GENERATOR_FUELS).find((fid) => (b.fluidBuffers[fid] ?? 0) >= 0.05);
    const active = Boolean(activeFuel);

    const banner = document.createElement('div');
    banner.className = `power-banner ${active && b.powerStatus === 'powered' ? 'powered' : b.powerStatus === 'overloaded' ? 'overloaded' : 'unpowered'}`;
    banner.innerHTML = `
      <span>${active ? `⚡ GENERATING 250 MW (${ITEMS[activeFuel!]?.name ?? activeFuel})` : '⚠ OFFLINE — PIPE COMBUSTION OR HYPER-FUEL'}</span>
      <span>GRID ${b.gridDemandMW} / ${b.gridCapacityMW} MW</span>
    `;
    parent.appendChild(banner);

    const displayFuel: ItemId = (activeFuel as ItemId | undefined) ?? 'fld_fuel';
    const burnPerMin = (LIQUID_GENERATOR_FUELS[displayFuel] ?? 20 / 60) * 60;
    const amt = activeFuel ? b.fluidBuffers[activeFuel] ?? 0 : 0;
    const fDef = ITEMS[displayFuel];
    const acceptedChips = Object.entries(LIQUID_GENERATOR_FUELS)
      .map(([fid, perSec]) => {
        const def = ITEMS[fid];
        return `<span class="tp-alt-chip${fid === activeFuel ? ' active' : ''}"><img src="${getItemIcon(fid)}" alt="${def?.name ?? fid}" />${def?.name ?? fid}: <strong>${this.formatPerMin(perSec * 60, def?.form ?? 'LIQUID', true)}</strong></span>`;
      })
      .join('');
    const tpWrap = document.createElement('div');
    tpWrap.innerHTML = this.buildThroughputCardHtml({
      eyebrow: 'CONTINUOUS TURBINE OPERATION • 100% UPTIME',
      title: active ? `${fDef?.name ?? displayFuel} Combustion` : 'Liquid / Gas Fuel Turbine (250 MW)',
      subtitle: 'Pipe P-04 Intake [ORANGE]',
      status: active ? { label: '● GENERATING 250 MW', tone: 'ok' } : { label: '⏸ NO FUEL FLOW', tone: 'warn' },
      inputsHeader: 'REQUIRED FUEL / MIN',
      outputsHeader: 'POWER OUTPUT',
      inputsHtml: this.buildThroughputItemRowHtml({
        itemId: displayFuel,
        ratePerMin: burnPerMin,
        kind: 'in',
        subText: `Tank: ${amt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³`,
        alert: !active,
      }),
      outputsHtml: `<div class="tp-power-out"><strong>250 MW</strong><span>Continuous Power</span></div>`,
      footerHtml: `<div class="tp-alt-label">Accepted Turbine Fuels (at 250 MW):</div><div class="tp-alt-list">${acceptedChips}</div>`,
    });
    parent.appendChild(tpWrap);

    const pct = Math.min(100, (amt / MAX_FLUID_BUFFER) * 100);
    const tank = document.createElement('div');
    tank.innerHTML = `
      <div class="section-label">Turbine Fuel Tank — ${amt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:${fDef?.color ?? '#f59e0b'}"></div></div>
    `;
    parent.appendChild(tank);
  }

  private renderFissionReactorPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const waterAmt = b.fluidBuffers.fld_coolant ?? 0;
    const hasWater = waterAmt >= 0.2;
    const active = b.fuelBurnRemaining > 0 && hasWater;
    const wasteCount = Object.values(b.outputs).reduce<number>((s, n) => s + (n ?? 0), 0);

    const banner = document.createElement('div');
    banner.className = `power-banner ${active && b.powerStatus === 'powered' ? 'powered' : b.powerStatus === 'overloaded' ? 'overloaded' : 'unpowered'}`;
    banner.innerHTML = `
      <span>${
        active
          ? '☢ GENERATING 2,500 MW'
          : wasteCount >= 50
            ? '⚠ WASTE BUFFER FULL — BELT OUT WASTE'
            : !hasWater
              ? '⚠ NEEDS 240 m³/min COOLANT WATER (PIPE P-04)'
              : '⚠ OFFLINE — LOAD NUCLEAR FUEL RODS'
      }</span>
      <span>GRID ${b.gridDemandMW} / ${b.gridCapacityMW} MW</span>
    `;
    parent.appendChild(banner);

    const rodOrder: ItemId[] = ['nuc_iso_rod', 'nuc_breed_rod', 'nuc_anom_rod'];
    const activeRod: ItemId =
      (b.recipeId && FISSION_FUEL_RODS[b.recipeId] ? b.recipeId : null) ??
      rodOrder.find((id) => (b.fuelInventory[id] ?? 0) > 0) ??
      'nuc_iso_rod';
    const rodSpec = FISSION_FUEL_RODS[activeRod];
    const rodPerMin = 60 / rodSpec.burnSec;
    const wastePerMin = rodSpec.wasteItem && rodSpec.wasteAmount > 0 ? (rodSpec.wasteAmount / rodSpec.burnSec) * 60 : 0;
    const rodChips = rodOrder
      .map((rid) => {
        const spec = FISSION_FUEL_RODS[rid];
        const wRate = spec.wasteItem && spec.wasteAmount > 0 ? (spec.wasteAmount / spec.burnSec) * 60 : 0;
        const wStr = wRate > 0 ? ` → ${this.formatRateNumber(wRate)} waste/min` : ' → 0 waste';
        return `<span class="tp-alt-chip${rid === activeRod ? ' active' : ''}"><img src="${getItemIcon(rid)}" alt="${ITEMS[rid].name}" />${ITEMS[rid].name}: <strong>${this.formatPerMin(60 / spec.burnSec, 'SOLID', true)}</strong>${wStr}</span>`;
      })
      .join('');
    const fissionOutputsHtml =
      `<div class="tp-power-out"><strong>2,500 MW</strong><span>Nuclear Core Output</span></div>` +
      (rodSpec.wasteItem && wastePerMin > 0
        ? this.buildThroughputItemRowHtml({
            itemId: rodSpec.wasteItem,
            ratePerMin: wastePerMin,
            kind: 'out',
            subText: `Waste Buffer: ${wasteCount}/50`,
            alert: wasteCount >= 50,
          })
        : `<div class="tp-empty-note" style="margin-top:6px">✓ ZERO NUCLEAR WASTE</div>`);
    const tpWrap = document.createElement('div');
    tpWrap.innerHTML = this.buildThroughputCardHtml({
      eyebrow: 'CONTINUOUS FISSION CORE • 100% UPTIME',
      title: `${ITEMS[activeRod]?.name ?? activeRod} Burn`,
      subtitle: `${rodSpec.burnSec}s per rod`,
      status: active
        ? { label: '☢ GENERATING 2,500 MW', tone: 'ok' }
        : wasteCount >= 50
          ? { label: '⚠ WASTE FULL', tone: 'warn' }
          : !hasWater
            ? { label: '⏸ LOW COOLANT', tone: 'warn' }
            : { label: '⏸ NO RODS', tone: 'warn' },
      inputsHeader: 'REQUIRED INPUT / MIN',
      outputsHeader: 'POWER & WASTE / MIN',
      inputsHtml:
        this.buildThroughputItemRowHtml({
          itemId: activeRod,
          ratePerMin: rodPerMin,
          kind: 'in',
          subText: `${rodSpec.burnSec}s burn each • Hopper: ${b.fuelInventory[activeRod] ?? 0}`,
          alert: b.fuelBurnRemaining <= 0 && (b.fuelInventory[activeRod] ?? 0) <= 0,
        }) +
        this.buildThroughputItemRowHtml({
          itemId: 'fld_coolant',
          ratePerMin: 240,
          kind: 'in',
          subText: `Tank: ${waterAmt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³`,
          alert: !hasWater,
        }),
      outputsHtml: fissionOutputsHtml,
      footerHtml: `<div class="tp-alt-label">Accepted Fuel Rods (at 2,500 MW):</div><div class="tp-alt-list">${rodChips}</div>`,
    });
    parent.appendChild(tpWrap);

    const burnPct = b.fuelBurnDuration > 0 ? Math.min(100, (b.fuelBurnRemaining / b.fuelBurnDuration) * 100) : 0;
    const burnWrap = document.createElement('div');
    burnWrap.innerHTML = `
      <div class="section-label" data-live-label>Active Rod Burn — ${b.fuelBurnRemaining > 0 ? `${b.fuelBurnRemaining.toFixed(1)}s remaining` : 'Empty'}</div>
      <div class="progress-bar"><div class="progress-fill" data-live-fill style="width:${burnPct}%;background:#a3e635"></div></div>
    `;
    parent.appendChild(burnWrap);

    const waterPct = Math.min(100, (waterAmt / MAX_FLUID_BUFFER) * 100);
    const waterWrap = document.createElement('div');
    waterWrap.style.marginTop = '10px';
    waterWrap.innerHTML = `
      <div class="section-label">Coolant Water Core Flow (240 m³/min) — ${waterAmt.toFixed(1)} / ${MAX_FLUID_BUFFER} m³</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${waterPct}%;background:#38bdf8"></div></div>
    `;
    parent.appendChild(waterWrap);

    const wasteLabel = document.createElement('div');
    wasteLabel.className = 'section-label';
    wasteLabel.style.marginTop = '10px';
    wasteLabel.textContent = 'Radioactive Waste Output (Belt Out or Click to Collect)';
    parent.appendChild(wasteLabel);

    const wasteGrid = document.createElement('div');
    wasteGrid.className = 'inv-grid cols-4';
    const wasteStacks = this.bagToStacks(b.outputs, 4, 50);
    wasteStacks.forEach((stack, i) => {
      wasteGrid.appendChild(
        this.createIconSlot({
          index: i,
          stack,
          ghostItem: !stack && i === 0 ? 'nuc_iso_waste' : undefined,
          hint: 'Radioactive waste — reprocess in Phase-Mix Reactor',
          onClick: stack
            ? () => {
                const res = this.transport.sendCommand({
                  type: 'TAKE_FROM_BUILDING',
                  playerId: this.transport.localPlayerId,
                  gx: b.gx,
                  gz: b.gz,
                  item: stack.item,
                  amount: stack.count,
                });
                if (res.message) this.showToast(res.message);
                this.lastInspectorSig = '';
                this.renderInspector(this.transport.getWorldState());
              }
            : undefined,
        })
      );
    });
    parent.appendChild(wasteGrid);

    const player = state.players[this.transport.localPlayerId];
    const rodChoices = Object.keys(FISSION_FUEL_RODS).filter((id) => (player?.inventory[id] ?? 0) > 0);
    const loadLabel = document.createElement('div');
    loadLabel.className = 'section-label';
    loadLabel.style.marginTop = '10px';
    loadLabel.textContent = 'Load Nuclear Fuel Rods From Inventory';
    parent.appendChild(loadLabel);

    if (rodChoices.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'recipe-meta';
      hint.textContent = 'No Fuel Rods in bag — fabricate Isotope, Breeder, or Anomaly Fuel Rods (or belt them in).';
      parent.appendChild(hint);
    } else {
      const loadGrid = document.createElement('div');
      loadGrid.className = 'inv-grid cols-4';
      rodChoices.forEach((rodId, i) => {
        const have = player!.inventory[rodId] ?? 0;
        loadGrid.appendChild(
          this.createIconSlot({
            index: i,
            stack: { item: rodId, count: have },
            hint: `Click to load up to 5 (${FISSION_FUEL_RODS[rodId].burnSec}s burn each)`,
            onClick: () => {
              const res = this.transport.sendCommand({
                type: 'ADD_FUEL',
                playerId: this.transport.localPlayerId,
                gx: b.gx,
                gz: b.gz,
                item: rodId,
                amount: Math.min(have, 5),
              });
              if (res.message) this.showToast(res.message);
              this.lastInspectorSig = '';
              this.renderInspector(this.transport.getWorldState());
            },
          })
        );
      });
      parent.appendChild(loadGrid);
    }
  }

  private renderOverclockBar(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    const haveCores = player?.inventory.core_overclock ?? 0;
    const speedPct = Math.round(getOverclockSpeedMult(b.overclockCores) * 100);

    const bar = document.createElement('div');
    bar.className = 'storage-topbar';
    bar.style.marginBottom = '10px';
    bar.innerHTML = `
      <div>
        <div class="section-label inline-icon-label" style="margin-bottom:2px;color:#4ade80">
          <img class="inline-item-icon" src="${getItemIcon('core_overclock')}" alt="Overclock Core" />
          SEKIGUCHI OVERCLOCK // ${speedPct}% SPEED (${b.overclockCores}/3 CORES)
        </div>
        <div class="recipe-meta">Overclock Cores in Inventory: ${haveCores}</div>
      </div>
    `;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    const minusBtn = document.createElement('button');
    minusBtn.className = 'btn secondary';
    minusBtn.textContent = '- Core';
    minusBtn.disabled = b.overclockCores <= 0;
    minusBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_OVERCLOCK',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        delta: -1,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });

    const plusBtn = document.createElement('button');
    plusBtn.className = 'btn';
    plusBtn.textContent = '+ Core';
    plusBtn.disabled = b.overclockCores >= 3 || haveCores <= 0;
    plusBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_OVERCLOCK',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        delta: 1,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });

    actions.appendChild(minusBtn);
    actions.appendChild(plusBtn);
    bar.appendChild(actions);
    parent.appendChild(bar);
  }

  private renderTurretPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    if (!isTurretType(b.type)) return;
    const spec = TURRET_SPECS[b.type];
    const activeAmmo = getActiveTurretAmmoProfile(b);
    const totalAmmo = getTurretTotalAmmo(b);
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    const player = state.players[this.transport.localPlayerId];

    const statBox = document.createElement('div');
    statBox.className = 'storage-topbar';
    statBox.style.marginBottom = '10px';
    statBox.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          ${activeAmmo ? `🟢 ARMED • ${ITEMS[activeAmmo.itemId]?.name ?? activeAmmo.itemId} (${activeAmmo.damage} DMG)` : '🟠 OUT OF AMMO — BELT IN OR LOAD BELOW'}
        </div>
        <div class="recipe-meta">
          Range: ${spec.rangeM}m &nbsp;•&nbsp; Magazine: ${totalAmmo} rds &nbsp;•&nbsp; Integrity: ${curHp}/${maxHp} HP &nbsp;•&nbsp; Kills: ${b.turretKills ?? 0}
        </div>
      </div>
    `;
    parent.appendChild(statBox);

    const lbl = document.createElement('div');
    lbl.className = 'section-label';
    lbl.textContent = 'Compatible Ammunition (Belt-Fed Rear Port or Manual Load)';
    parent.appendChild(lbl);

    for (const prof of spec.ammoProfiles) {
      const loaded = b.inputs[prof.itemId] ?? 0;
      const invCount = player?.inventory[prof.itemId] ?? 0;
      const itemDef = ITEMS[prof.itemId];
      const row = document.createElement('div');
      row.className = 'storage-topbar';
      row.style.marginBottom = '6px';
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px">
          <img class="inline-item-icon" src="${getItemIcon(prof.itemId)}" alt="${itemDef?.name ?? prof.itemId}" />
          <div>
            <div style="font-weight:700;color:#eceff2">${itemDef?.name ?? prof.itemId}</div>
            <div class="recipe-meta">Loaded: ${loaded}/${spec.maxAmmoPerType} • ${prof.damage} DMG / ${(1 / prof.fireIntervalSec).toFixed(1)} rps • Inv: ${invCount}</div>
          </div>
        </div>
      `;
      const btnWrap = document.createElement('div');
      btnWrap.style.display = 'flex';
      btnWrap.style.gap = '6px';
      const load10 = document.createElement('button');
      load10.className = 'btn';
      load10.textContent = '+10';
      load10.disabled = invCount <= 0 || loaded >= spec.maxAmmoPerType;
      load10.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: prof.itemId,
          amount: 10,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      const loadAll = document.createElement('button');
      loadAll.className = 'btn';
      loadAll.textContent = 'Fill';
      loadAll.disabled = invCount <= 0 || loaded >= spec.maxAmmoPerType;
      loadAll.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: prof.itemId,
          amount: spec.maxAmmoPerType - loaded,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      btnWrap.append(load10, loadAll);
      row.appendChild(btnWrap);
      parent.appendChild(row);
    }
  }

  private renderRadarTowerPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    const myTeam = b.teamId ?? 'player';
    let hostilesInRange = 0;
    let alliesInRange = 0;
    for (const u of Object.values(state.enemies)) {
      if (Math.hypot(u.x - center.cx, u.z - center.cz) <= RADAR_TOWER_RANGE_M) {
        if (getUnitTeam(u) === myTeam) alliesInRange++;
        else hostilesInRange++;
      }
    }
    let linkedCiwsCount = 0;
    for (const ob of Object.values(state.buildings)) {
      if (ob.type === 'point_defense' && (ob.teamId ?? 'player') === myTeam && ob.powerStatus === 'powered') {
        linkedCiwsCount++;
      }
    }
    const online = b.powerStatus === 'powered' && (b.empDisabledSec ?? 0) <= 0;

    const card = document.createElement('div');
    card.className = 'storage-topbar';
    card.style.marginBottom = '10px';
    card.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          ${online ? `📡 ACTIVE SWEEP • ${RADAR_TOWER_RANGE_M}m GROUND / ${RADAR_AERIAL_DETECT_RANGE_M}m AIR-DEFENSE` : '⚠ RADAR OFFLINE — CONNECT 20 MW POWER'}
        </div>
        <div class="recipe-meta">
          Hostiles: <strong style="color:#ff3366">${hostilesInRange}</strong> &nbsp;•&nbsp; Friendly Units: <strong style="color:#b8e617">${alliesInRange}</strong> &nbsp;•&nbsp; Linked CIWS-01: <strong style="color:#38bdf8">${online ? linkedCiwsCount : 0}</strong> &nbsp;•&nbsp; Integrity: ${curHp}/${maxHp} HP
        </div>
        <div class="recipe-meta" style="margin-top:3px;color:${online ? '#18d8c0' : '#64748b'}">
          ${online ? `● SMART FIRE-CONTROL ACTIVE: Extends friendly CIWS-01 range to ${CIWS_RADAR_RANGE_M}m & splits multi-CIWS fire across separate incoming threats.` : '○ Offline — Friendly CIWS-01 turrets limited to 85m standalone LOS targeting.'}
        </div>
      </div>
    `;
    const openMapBtn = document.createElement('button');
    openMapBtn.className = 'btn';
    openMapBtn.textContent = 'Open Tactical Map';
    openMapBtn.addEventListener('click', () => {
      const nextState = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('map', nextState);
      this.toggleCraftModal(nextState);
    });
    card.appendChild(openMapBtn);
    parent.appendChild(card);

    const note = document.createElement('p');
    note.className = 'recipe-meta';
    note.textContent =
      'Powered RD-01 Radar Towers project live hostile squad telemetry and coverage rings onto 02 TACTICAL MAP — even through unexplored Fog of War.';
    parent.appendChild(note);
  }

  private renderTrainStationPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const stKey = tileKey(b.gx, b.gz);
    const stName = b.stationName ?? `STATION-${String(b.stationNumber ?? 1).padStart(2, '0')}`;
    const stMode: 'load' | 'unload' = b.stationTransferMode ?? 'load';
    const segs = state.railSegments ?? [];
    const thisStSeg = segs.find((s) => s.style === 'station' && s.stationKey === stKey);
    const connectedSegIds = thisStSeg ? getConnectedRailSegmentIds(segs, thisStSeg.id) : new Set<string>();

    const allStations = Object.values(state.buildings)
      .filter((sb) => sb.type === 'train_station')
      .sort((a, c) => (a.stationNumber ?? 999) - (c.stationNumber ?? 999));
    const allConsists = [...(state.trainConsists ?? [])].sort((a, c) => a.trainNumber - c.trainNumber);
    const allCars = state.trainCars ?? [];

    const isStationConnected = (sb: BuildingEntity): boolean => {
      const k = tileKey(sb.gx, sb.gz);
      if (k === stKey) return true;
      const seg = segs.find((s) => s.style === 'station' && s.stationKey === k);
      return Boolean(seg && connectedSegIds.has(seg.id));
    };

    const isConsistConnected = (con: TrainConsistEntity): boolean => {
      const firstCar = allCars.find((c) => con.carOrder.includes(c.id));
      return Boolean(firstCar && connectedSegIds.has(firstCar.railSegId));
    };

    const refresh = () => {
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    };

    // =========================================================================
    // 1. THIS STATION DESIGNATION, LOAD/UNLOAD SWITCH & DOCK TELEMETRY
    // =========================================================================
    const stCard = document.createElement('div');
    stCard.style.cssText =
      'background:#12171e;border:1px solid #263140;border-top:2px solid #b8e617;padding:10px;margin-bottom:10px;';

    const headerRow = document.createElement('div');
    headerRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;';

    const stTag = document.createElement('span');
    stTag.style.cssText =
      'background:#b8e617;color:#0e1217;font-weight:900;font-size:11px;padding:3px 7px;letter-spacing:0.6px;';
    stTag.textContent = `TS-01 #${String(b.stationNumber ?? 1).padStart(2, '0')}`;
    headerRow.appendChild(stTag);

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.value = stName;
    nameInput.maxLength = 24;
    nameInput.placeholder = 'STATION NAME...';
    nameInput.style.cssText =
      'flex:1;min-width:130px;background:#0c1016;border:1px solid #334155;color:#eceff2;font-family:Consolas,monospace;font-size:12px;font-weight:700;padding:4px 8px;text-transform:uppercase;outline:none;';
    const commitName = () => {
      const res = this.transport.sendCommand({
        type: 'SET_STATION_CONFIG',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        stationName: nameInput.value,
      });
      if (res.message) this.showToast(res.message);
      nameInput.blur();
      refresh();
    };
    nameInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') commitName();
    });
    headerRow.appendChild(nameInput);

    const saveNameBtn = document.createElement('button');
    saveNameBtn.className = 'btn';
    saveNameBtn.style.cssText = 'padding:4px 9px;font-size:11px;';
    saveNameBtn.textContent = 'RENAME';
    saveNameBtn.addEventListener('click', commitName);
    headerRow.appendChild(saveNameBtn);
    stCard.appendChild(headerRow);

    // Satisfactory-style Load / Unload Mode Toggle
    const modeRow = document.createElement('div');
    modeRow.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;';

    const loadBtn = document.createElement('button');
    loadBtn.className = 'btn';
    loadBtn.style.cssText =
      stMode === 'load'
        ? 'background:#b8e617;color:#0e1217;font-weight:900;border-color:#b8e617;padding:7px 8px;font-size:11px;'
        : 'background:#161c25;color:#94a3b8;border-color:#2b3646;padding:7px 8px;font-size:11px;';
    loadBtn.textContent = '▲ LOAD INTO TRAIN (BELT/PIPE IN)';
    loadBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_STATION_CONFIG',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        transferMode: 'load',
      });
      if (res.message) this.showToast(res.message);
      refresh();
    });

    const unloadBtn = document.createElement('button');
    unloadBtn.className = 'btn';
    unloadBtn.style.cssText =
      stMode === 'unload'
        ? 'background:#18d8c0;color:#0e1217;font-weight:900;border-color:#18d8c0;padding:7px 8px;font-size:11px;'
        : 'background:#161c25;color:#94a3b8;border-color:#2b3646;padding:7px 8px;font-size:11px;';
    unloadBtn.textContent = '▼ UNLOAD FROM TRAIN (BELT/PIPE OUT)';
    unloadBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_STATION_CONFIG',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        transferMode: 'unload',
      });
      if (res.message) this.showToast(res.message);
      refresh();
    });

    modeRow.appendChild(loadBtn);
    modeRow.appendChild(unloadBtn);
    stCard.appendChild(modeRow);

    // Live crane docking bar if a train is currently docked here
    const dockProg = b.stationDockProgress ?? 0;
    if (dockProg > 0.001 && b.stationDockAction) {
      const dockedCon = allConsists.find((c) => c.id === b.stationDockedConsistId);
      const dockPct = Math.round(dockProg * 100);
      const dockBanner = document.createElement('div');
      dockBanner.style.cssText =
        'background:#182422;border:1px solid #18d8c0;padding:6px 8px;margin-bottom:8px;font-size:11px;';
      dockBanner.innerHTML = `
        <div style="display:flex;justify-content:space-between;color:#b8e617;font-weight:800;margin-bottom:4px">
          <span>⚡ CRANE ${b.stationDockAction.toUpperCase()}ING — ${dockedCon?.name ?? 'MAGLEV CONSIST'}</span>
          <span data-live-station-dock-pct>${dockPct}%</span>
        </div>
        <div style="height:5px;background:#0f1720;overflow:hidden">
          <div data-live-station-dock-fill style="height:100%;width:${dockPct}%;background:#b8e617"></div>
        </div>
      `;
      stCard.appendChild(dockBanner);
    }

    // Station Storage summary counts for tab badges
    const slots = b.storageSlots ?? [];
    const usedSlots = slots.filter((s) => s !== null && s.count > 0).length;
    const totalSolidItems = slots.reduce((sum, s) => sum + (s?.count ?? 0), 0);
    const maxSolidItems = STORAGE_SLOT_COUNT * STORAGE_STACK_SIZE;
    const fluidEntries = Object.entries(b.fluidBuffers).filter(([, n]) => (n ?? 0) > 0.05);
    const totalFluid = fluidEntries.reduce((s, [, n]) => s + (n ?? 0), 0);

    // Crisp 2-Tab Switcher inside TS-01 Console: 01 STATION STORAGE & I/O | 02 TRAIN ROSTER & TIMETABLES
    const tabBar = document.createElement('div');
    tabBar.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;';

    const storageTabBtn = document.createElement('button');
    storageTabBtn.className = 'btn';
    storageTabBtn.style.cssText =
      this.activeStationTab === 'storage'
        ? 'background:#192630;color:#b8e617;border:1px solid #b8e617;font-weight:900;padding:7px 8px;font-size:11px;'
        : 'background:#0f141b;color:#94a3b8;border:1px solid #263140;padding:7px 8px;font-size:11px;';
    storageTabBtn.textContent = `01 STATION STORAGE (${usedSlots}/${STORAGE_SLOT_COUNT} • ${Math.round(totalFluid)}m³)`;
    storageTabBtn.addEventListener('click', () => {
      this.activeStationTab = 'storage';
      refresh();
    });

    const schedTabBtn = document.createElement('button');
    schedTabBtn.className = 'btn';
    schedTabBtn.style.cssText =
      this.activeStationTab === 'schedule'
        ? 'background:#14282b;color:#18d8c0;border:1px solid #18d8c0;font-weight:900;padding:7px 8px;font-size:11px;'
        : 'background:#0f141b;color:#94a3b8;border:1px solid #263140;padding:7px 8px;font-size:11px;';
    schedTabBtn.textContent = `02 TRAIN ROSTER & TIMETABLES (${allConsists.length})`;
    schedTabBtn.addEventListener('click', () => {
      this.activeStationTab = 'schedule';
      refresh();
    });

    tabBar.appendChild(storageTabBtn);
    tabBar.appendChild(schedTabBtn);
    stCard.appendChild(tabBar);
    parent.appendChild(stCard);

    // =========================================================================
    // TAB 1: FULL VIEWABLE STATION STORAGE INVENTORY (24-SLOT SOLID VAULT + 2,400m³ FLUID TANK + I/O PORTS)
    // =========================================================================
    if (this.activeStationTab === 'storage') {
      // Context banner explaining pickup vs offload state
      const stateNote = document.createElement('div');
      stateNote.style.cssText = `background:${stMode === 'load' ? '#162112' : '#102426'};border:1px solid ${
        stMode === 'load' ? '#4d6b18' : '#1b6d66'
      };padding:5px 8px;margin-bottom:6px;font-size:10.5px;color:${stMode === 'load' ? '#d4f57a' : '#7ef4e6'};`;
      stateNote.innerHTML =
        stMode === 'load'
          ? '<strong>▲ STAGED FOR TRAIN PICKUP (LOAD MODE):</strong> Left-side <strong>Belt IN (×2)</strong> &amp; <strong>Pipe IN (×2)</strong> fill these storage vaults. Arriving trains load directly from this inventory.'
          : '<strong>▼ OFFLOADED FROM TRAIN (UNLOAD MODE):</strong> Arriving trains deposit cargo here. Opposite-side <strong>Right Belt OUT (×2)</strong> &amp; <strong>Pipe OUT (×2)</strong> automatically feed your factory.';
      parent.appendChild(stateNote);

      // 1a. SOLID FREIGHT STORAGE VAULT (24-slot 6x4 Visual Grid!)
      const solidPct = Math.min(100, (totalSolidItems / Math.max(1, maxSolidItems)) * 100);
      const isSolidFull = totalSolidItems >= maxSolidItems;

      const solidTop = document.createElement('div');
      solidTop.className = 'storage-topbar';
      solidTop.innerHTML = `
        <div>
          <div class="section-label" style="margin-bottom:2px">
            SOLID FREIGHT VAULT // ${usedSlots} / ${STORAGE_SLOT_COUNT} SLOTS
            ${isSolidFull ? '<span class="storage-full-pill">FULL</span>' : ''}
          </div>
          <div class="recipe-meta">${totalSolidItems.toLocaleString()} / ${maxSolidItems.toLocaleString()} items (${
            stMode === 'load' ? 'Ready for pickup' : 'Ready for Belt OUT'
          })</div>
        </div>
      `;
      const takeAllBtn = document.createElement('button');
      takeAllBtn.className = 'btn';
      takeAllBtn.textContent = 'Take All';
      takeAllBtn.disabled = totalSolidItems === 0;
      takeAllBtn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'TAKE_ALL_STORAGE',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
        });
        if (res.message) this.showToast(res.message);
        refresh();
      });
      solidTop.appendChild(takeAllBtn);
      parent.appendChild(solidTop);

      const solidProg = document.createElement('div');
      solidProg.className = 'progress-bar';
      solidProg.innerHTML = `<div class="progress-fill" style="width:${solidPct}%"></div>`;
      parent.appendChild(solidProg);

      const grid = document.createElement('div');
      grid.className = 'inv-grid cols-6';
      for (let i = 0; i < STORAGE_SLOT_COUNT; i++) {
        const stack = slots[i] ?? null;
        grid.appendChild(
          this.createIconSlot({
            index: i,
            stack,
            hint: 'Click to take stack into inventory',
            onClick: stack
              ? () => {
                  const res = this.transport.sendCommand({
                    type: 'TAKE_STORAGE_SLOT',
                    playerId: this.transport.localPlayerId,
                    gx: b.gx,
                    gz: b.gz,
                    slotIndex: i,
                  });
                  if (res.message) this.showToast(res.message);
                  refresh();
                }
              : undefined,
          })
        );
      }
      parent.appendChild(grid);

      // Clickable solid items from player's pack to manually deposit straight into the Solid Vault
      const player = state.players[this.transport.localPlayerId];
      const solidPlayerStacks = this.bagToStacks(player?.inventory ?? {}, PLAYER_INVENTORY_SLOTS, 'item').filter(
        (s): s is ItemStack => s !== null && ITEMS[s.item]?.form === 'SOLID'
      );
      if (solidPlayerStacks.length > 0) {
        const depLbl = document.createElement('div');
        depLbl.className = 'section-label';
        depLbl.style.marginTop = '7px';
        depLbl.textContent = `DEPOSIT FROM YOUR PACK (CLICK ICON TO STORE UP TO ${STORAGE_STACK_SIZE})`;
        parent.appendChild(depLbl);

        const depGrid = document.createElement('div');
        depGrid.className = 'inv-grid cols-6';
        depGrid.style.maxHeight = '60px';
        depGrid.style.overflowY = 'auto';
        solidPlayerStacks.slice(0, 18).forEach((stack, idx) => {
          depGrid.appendChild(
            this.createIconSlot({
              index: idx,
              stack,
              maxStack: ITEMS[stack.item]?.stackSize ?? STORAGE_STACK_SIZE,
              disabled: isSolidFull,
              hint: `Click to store up to ${STORAGE_STACK_SIZE} in station vault`,
              onClick: () => {
                const res = this.transport.sendCommand({
                  type: 'INSERT_INTO_BUILDING',
                  playerId: this.transport.localPlayerId,
                  gx: b.gx,
                  gz: b.gz,
                  item: stack.item,
                  amount: Math.min(stack.count, STORAGE_STACK_SIZE),
                });
                if (res.message) this.showToast(res.message);
                refresh();
              },
            })
          );
        });
        parent.appendChild(depGrid);
      }

      // 1b. PRESSURIZED FLUID STORAGE CONTAINER (2,400 m³ Bio-Teal Tank Gauge!)
      const fluidPct = Math.min(100, (totalFluid / STATION_FLUID_CAPACITY) * 100);
      const fluidCard = document.createElement('div');
      fluidCard.style.cssText =
        'background:#0c1319;border:1px solid #1c3b42;border-left:3px solid #18d8c0;padding:7px 9px;margin-top:8px;';
      fluidCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
          <span style="color:#18d8c0;font-weight:900;font-size:11px;letter-spacing:0.5px">PRESSURIZED FLUID STORAGE CONTAINER</span>
          <span style="color:#eceff2;font-weight:800;font-size:11px">${Math.round(totalFluid).toLocaleString()} / ${STATION_FLUID_CAPACITY.toLocaleString()} m³ (${Math.round(fluidPct)}%)</span>
        </div>
        <div style="height:8px;background:#081016;border:1px solid #1d3640;overflow:hidden;margin-bottom:7px">
          <div style="height:100%;width:${fluidPct}%;background:linear-gradient(90deg,#0ea5a4,#18d8c0)"></div>
        </div>
      `;
      if (fluidEntries.length === 0) {
        fluidCard.innerHTML += `<div style="color:#64748b;font-size:11px">Container Empty — Connect Left Pipe IN (×2) for loading or Right Pipe OUT (×2) for unloading.</div>`;
      } else {
        const fList = document.createElement('div');
        fList.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
        for (const [fid, amt] of fluidEntries) {
          const itemDef = ITEMS[fid as ItemId];
          const chip = document.createElement('div');
          chip.className = 'mini-item-chip';
          chip.style.cssText = 'background:#112329;border:1px solid #1d5d61;color:#eceff2;padding:3px 7px;';
          chip.innerHTML = `<img src="${getItemIcon(fid as ItemId)}" alt="" /><span>${itemDef?.name ?? fid}</span> <strong style="color:#18d8c0">${Math.round(amt ?? 0)} m³</strong>`;
          fList.appendChild(chip);
        }
        fluidCard.appendChild(fList);
      }
      parent.appendChild(fluidCard);

      // 1c. OPPOSITE-SIDE PORT TELEMETRY (LEFT INBOUND vs RIGHT OUTBOUND)
      const worldPorts = getBuildingWorldPorts(b);
      const leftPorts = worldPorts.filter((wp) => wp.slot.side === 'left');
      const rightPorts = worldPorts.filter((wp) => wp.slot.side === 'right');

      const ioCard = document.createElement('div');
      ioCard.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:7px;font-size:10px;';
      const renderSideCol = (title: string, color: string, list: typeof worldPorts) => {
        const col = document.createElement('div');
        col.style.cssText = `background:#0e131a;border:1px solid #222d3a;border-top:2px solid ${color};padding:5px 7px;`;
        col.innerHTML = `<div style="color:${color};font-weight:900;margin-bottom:4px">${title}</div>`;
        for (const wp of list) {
          const nb = getBuildingAtTile(state.buildings, wp.outsideGx, wp.outsideGz);
          const mediaLabel = wp.slot.media === 'pipe' ? 'PIPE' : 'BELT';
          const statusTxt = nb ? `● ${BUILDINGS[nb.type].code}` : '○ OPEN';
          const statusCol = nb ? '#b8e617' : '#64748b';
          col.innerHTML += `<div style="display:flex;justify-content:space-between;color:#cbd5e1;margin-top:2px"><span>${mediaLabel} ${wp.slot.kind.toUpperCase()}</span><span style="color:${statusCol};font-weight:700">${statusTxt}</span></div>`;
        }
        return col;
      };
      ioCard.appendChild(renderSideCol('LEFT WING // INBOUND [IN]', '#ff6a13', leftPorts));
      ioCard.appendChild(renderSideCol('RIGHT WING // OUTBOUND [OUT]', '#22c55e', rightPorts));
      parent.appendChild(ioCard);
      return;
    }

    // =========================================================================
    // TAB 2: INDIVIDUAL CONNECTED TRAIN ROSTER (TRAIN-01, TRAIN-02, ...) & TIMETABLE
    // =========================================================================
    const rosterHeader = document.createElement('div');
    rosterHeader.className = 'section-label';
    rosterHeader.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;';
    rosterHeader.innerHTML = `
      <span>CONNECTED MAGLEV TRAIN ROSTER (${allConsists.length})</span>
      <span style="color:#18d8c0;font-weight:700">${allStations.filter(isStationConnected).length} / ${allStations.length} STATIONS LINKED</span>
    `;
    parent.appendChild(rosterHeader);

    if (allConsists.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.style.cssText =
        'background:#12171e;border:1px dashed #334155;padding:12px;color:#94a3b8;font-size:12px;text-align:center;';
      emptyMsg.textContent =
        'No Maglev trains on the rails yet. Place a TR-01 Locomotive (+ TR-02/TR-03 cargo cars) onto any TR-00 rail or TS-01 station to assign delivery routes!';
      parent.appendChild(emptyMsg);
      return;
    }

    // Auto-select the first connected consist if none is currently selected
    if (!this.selectedTrainConsistId || !allConsists.some((c) => c.id === this.selectedTrainConsistId)) {
      const firstConn = allConsists.find(isConsistConnected) ?? allConsists[0];
      this.selectedTrainConsistId = firstConn.id;
    }

    const rosterList = document.createElement('div');
    rosterList.style.cssText = 'display:flex;flex-direction:column;gap:5px;margin-bottom:10px;max-height:150px;overflow-y:auto;';

    for (const con of allConsists) {
      const selected = con.id === this.selectedTrainConsistId;
      const connected = isConsistConnected(con);
      const conCars = allCars.filter((c) => con.carOrder.includes(c.id));
      const locos = conCars.filter((c) => c.carType === 'train_locomotive').length;
      const solids = conCars.filter((c) => c.carType === 'train_solid_car').length;
      const liquids = conCars.filter((c) => c.carType === 'train_liquid_car').length;
      const compStr = [
        locos > 0 ? `${locos}×TR-01` : null,
        solids > 0 ? `${solids}×TR-02` : null,
        liquids > 0 ? `${liquids}×TR-03` : null,
      ]
        .filter(Boolean)
        .join(' + ');

      const row = document.createElement('div');
      row.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;cursor:pointer;background:${
        selected ? '#19242e' : '#11161d'
      };border:1px solid ${selected ? '#b8e617' : '#25303e'};`;

      const statusCol =
        con.status === 'en_route' || con.status === 'docking'
          ? '#18d8c0'
          : con.status === 'loading' || con.status === 'unloading'
            ? '#b8e617'
            : con.status === 'no_path' || con.status === 'no_loco'
              ? '#ff4d6d'
              : '#94a3b8';

      const info = document.createElement('div');
      info.style.cssText = 'flex:1;min-width:0;';
      info.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span style="background:${selected ? '#b8e617' : '#263344'};color:${selected ? '#0e1217' : '#eceff2'};font-weight:900;font-size:11px;padding:1px 6px">${con.name}</span>
          <span style="color:${connected ? '#b8e617' : '#64748b'};font-size:10px;font-weight:800">${connected ? '● LINKED' : '○ OTHER LINE'}</span>
          <span style="color:#cbd5e1;font-size:10px">${compStr}</span>
          <span style="color:#94a3b8;font-size:10px">• ${con.timetable.length} STOP${con.timetable.length === 1 ? '' : 'S'}</span>
        </div>
        <div data-live-consist-msg="${con.id}" style="color:${statusCol};font-size:11px;font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${con.statusMessage}</div>
      `;
      row.addEventListener('click', () => {
        this.selectedTrainConsistId = con.id;
        refresh();
      });
      row.appendChild(info);

      const apBtn = document.createElement('button');
      apBtn.className = 'btn';
      apBtn.style.cssText = con.autopilot
        ? 'background:#b8e617;color:#0e1217;font-weight:900;border-color:#b8e617;padding:4px 8px;font-size:10px;white-space:nowrap;'
        : 'background:#1a222d;color:#cbd5e1;border-color:#334155;padding:4px 8px;font-size:10px;white-space:nowrap;';
      apBtn.textContent = con.autopilot ? 'AUTO: ON' : 'AUTO: OFF';
      apBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = this.transport.sendCommand({
          type: 'SET_TRAIN_SCHEDULE',
          playerId: this.transport.localPlayerId,
          consistId: con.id,
          autopilot: !con.autopilot,
        });
        if (res.message) this.showToast(res.message);
        refresh();
      });
      row.appendChild(apBtn);
      rosterList.appendChild(row);
    }
    parent.appendChild(rosterList);

    // =========================================================================
    // 3. SELECTED TRAIN TIMETABLE EDITOR (ASSIGN STATIONS & DISPATCH)
    // =========================================================================
    const selCon = allConsists.find((c) => c.id === this.selectedTrainConsistId);
    if (!selCon) return;

    const ttCard = document.createElement('div');
    ttCard.style.cssText =
      'background:#10151c;border:1px solid #2b3849;border-top:2px solid #18d8c0;padding:10px;';

    // Header + Autopilot + Next Stop Dispatch
    const ttTop = document.createElement('div');
    ttTop.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;';
    ttTop.innerHTML = `
      <div>
        <div style="color:#18d8c0;font-weight:900;font-size:12px;letter-spacing:0.5px">${selCon.name} // AUTOMATIC DELIVERY SCHEDULE</div>
        <div style="color:#94a3b8;font-size:11px">${selCon.statusMessage}</div>
      </div>
    `;
    const ttActions = document.createElement('div');
    ttActions.style.cssText = 'display:flex;gap:6px;';

    const skipBtn = document.createElement('button');
    skipBtn.className = 'btn';
    skipBtn.style.cssText = 'padding:4px 8px;font-size:11px;';
    skipBtn.textContent = 'NEXT STOP ⏭';
    skipBtn.disabled = selCon.timetable.length === 0;
    skipBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_TRAIN_SCHEDULE',
        playerId: this.transport.localPlayerId,
        consistId: selCon.id,
        autopilot: true,
        skipToNextStop: true,
      });
      if (res.message) this.showToast(res.message);
      refresh();
    });
    ttActions.appendChild(skipBtn);

    const masterApBtn = document.createElement('button');
    masterApBtn.className = 'btn';
    masterApBtn.style.cssText = selCon.autopilot
      ? 'background:#b8e617;color:#0e1217;font-weight:900;border-color:#b8e617;padding:4px 10px;font-size:11px;'
      : 'background:#18d8c0;color:#0e1217;font-weight:900;border-color:#18d8c0;padding:4px 10px;font-size:11px;';
    masterApBtn.textContent = selCon.autopilot ? '■ PAUSE AUTOPILOT' : '▶ START AUTOPILOT';
    masterApBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_TRAIN_SCHEDULE',
        playerId: this.transport.localPlayerId,
        consistId: selCon.id,
        autopilot: !selCon.autopilot,
      });
      if (res.message) this.showToast(res.message);
      refresh();
    });
    ttActions.appendChild(masterApBtn);
    ttTop.appendChild(ttActions);
    ttCard.appendChild(ttTop);

    // Live Onboard Cargo Summary for Selected Train
    const selCars = allCars.filter((c) => selCon.carOrder.includes(c.id));
    const onboardSolids: Record<string, number> = {};
    const onboardFluids: Record<string, number> = {};
    let solidCap = 0;
    let fluidCap = 0;
    for (const c of selCars) {
      if (c.carType === 'train_solid_car') {
        solidCap += TRAIN_SOLID_CAR_CAPACITY;
        for (const [id, amt] of Object.entries(c.cargoItems ?? {})) {
          if (amt && amt > 0) onboardSolids[id] = (onboardSolids[id] ?? 0) + amt;
        }
      } else if (c.carType === 'train_liquid_car') {
        fluidCap += TRAIN_LIQUID_CAR_CAPACITY;
        for (const [id, amt] of Object.entries(c.cargoFluids ?? {})) {
          if (amt && amt > 0.05) onboardFluids[id] = (onboardFluids[id] ?? 0) + amt;
        }
      }
    }
    const cargoSum = document.createElement('div');
    cargoSum.style.cssText =
      'background:#0b0f14;border:1px solid #1e293b;padding:6px 8px;margin-bottom:8px;font-size:11px;color:#cbd5e1;';
    const solidText = Object.entries(onboardSolids)
      .map(([id, n]) => `${ITEMS[id as ItemId]?.name ?? id} ×${n}`)
      .join(', ');
    const fluidText = Object.entries(onboardFluids)
      .map(([id, n]) => `${ITEMS[id as ItemId]?.name ?? id} ${Math.round(n)}m³`)
      .join(', ');
    cargoSum.innerHTML = `<strong style="color:#94a3b8">ONBOARD CARGO:</strong> ${
      solidText || fluidText
        ? [solidText, fluidText].filter(Boolean).join(' &nbsp;•&nbsp; ')
        : `<span style="color:#64748b">Empty (Cap: ${solidCap} solids / ${fluidCap} m³ fluids)</span>`
    }`;
    ttCard.appendChild(cargoSum);

    const saveTimetable = (nextStops: TrainTimetableStop[]) => {
      const res = this.transport.sendCommand({
        type: 'SET_TRAIN_SCHEDULE',
        playerId: this.transport.localPlayerId,
        consistId: selCon.id,
        timetable: nextStops,
      });
      if (res.message) this.showToast(res.message);
      refresh();
    };

    // Ordered Stop List
    const stopsWrap = document.createElement('div');
    stopsWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-bottom:9px;';
    if (selCon.timetable.length === 0) {
      stopsWrap.innerHTML =
        '<div style="color:#64748b;font-size:11px;padding:8px;border:1px dashed #263242;text-align:center">No stations assigned yet — click stations below to add stops to this train\'s route.</div>';
    } else {
      selCon.timetable.forEach((stop, idx) => {
        const sb = state.buildings[stop.stationKey];
        const sbName = sb?.stationName ?? stop.stationKey;
        const sbMode = sb?.stationTransferMode ?? 'load';
        const effectiveAction = stop.action && stop.action !== 'station' ? stop.action : sbMode;
        const isCurrent = idx === selCon.currentStopIndex;

        const stopRow = document.createElement('div');
        stopRow.style.cssText = `display:flex;align-items:center;gap:6px;padding:5px 8px;background:${
          isCurrent ? '#17252b' : '#131922'
        };border:1px solid ${isCurrent ? '#18d8c0' : '#242f3d'};font-size:11px;`;

        const idxBadge = document.createElement('span');
        idxBadge.style.cssText = `font-weight:900;min-width:24px;color:${isCurrent ? '#b8e617' : '#64748b'};`;
        idxBadge.textContent = `${isCurrent ? '►' : ''}${String(idx + 1).padStart(2, '0')}`;
        stopRow.appendChild(idxBadge);

        const nm = document.createElement('span');
        nm.style.cssText = 'flex:1;font-weight:800;color:#eceff2;';
        nm.textContent = sbName;
        stopRow.appendChild(nm);

        const actBtn = document.createElement('button');
        actBtn.style.cssText = `background:${effectiveAction === 'load' ? '#243515' : '#123133'};color:${
          effectiveAction === 'load' ? '#b8e617' : '#18d8c0'
        };border:1px solid ${effectiveAction === 'load' ? '#5c7c1a' : '#1a7a70'};font-size:10px;font-weight:800;padding:2px 6px;cursor:pointer;font-family:Consolas,monospace;`;
        actBtn.title = 'Click to cycle stop mode: Station Default -> Load -> Unload';
        actBtn.textContent =
          !stop.action || stop.action === 'station'
            ? `AUTO (${effectiveAction.toUpperCase()})`
            : effectiveAction.toUpperCase();
        actBtn.addEventListener('click', () => {
          const next = selCon.timetable.map((s, i) => {
            if (i !== idx) return s;
            const cur = s.action ?? 'station';
            const nxt: 'station' | 'load' | 'unload' =
              cur === 'station' ? 'load' : cur === 'load' ? 'unload' : 'station';
            return { ...s, action: nxt };
          });
          saveTimetable(next);
        });
        stopRow.appendChild(actBtn);

        const upBtn = document.createElement('button');
        upBtn.className = 'btn';
        upBtn.style.cssText = 'padding:1px 5px;font-size:10px;';
        upBtn.textContent = '▲';
        upBtn.disabled = idx === 0;
        upBtn.addEventListener('click', () => {
          const next = [...selCon.timetable];
          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
          saveTimetable(next);
        });
        stopRow.appendChild(upBtn);

        const dnBtn = document.createElement('button');
        dnBtn.className = 'btn';
        dnBtn.style.cssText = 'padding:1px 5px;font-size:10px;';
        dnBtn.textContent = '▼';
        dnBtn.disabled = idx === selCon.timetable.length - 1;
        dnBtn.addEventListener('click', () => {
          const next = [...selCon.timetable];
          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
          saveTimetable(next);
        });
        stopRow.appendChild(dnBtn);

        const rmBtn = document.createElement('button');
        rmBtn.className = 'btn';
        rmBtn.style.cssText = 'padding:1px 6px;font-size:10px;color:#ff6b81;';
        rmBtn.textContent = '✕';
        rmBtn.addEventListener('click', () => {
          const next = selCon.timetable.filter((_, i) => i !== idx);
          saveTimetable(next);
        });
        stopRow.appendChild(rmBtn);

        stopsWrap.appendChild(stopRow);
      });
    }
    ttCard.appendChild(stopsWrap);

    // One-click "+ Add Station to Route" Picker (lists every designated station with link status!)
    const addLbl = document.createElement('div');
    addLbl.style.cssText = 'color:#94a3b8;font-size:10px;font-weight:800;margin-bottom:5px;letter-spacing:0.5px;';
    addLbl.textContent = 'ADD STATION TO ROUTE (DIRECTION-AGNOSTIC BI-DIRECTIONAL RAIL):';
    ttCard.appendChild(addLbl);

    const addGrid = document.createElement('div');
    addGrid.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;';
    for (const sb of allStations) {
      const k = tileKey(sb.gx, sb.gz);
      const linked = isStationConnected(sb);
      const sbMode = sb.stationTransferMode ?? 'load';
      const addBtn = document.createElement('button');
      addBtn.className = 'btn';
      addBtn.style.cssText = `padding:5px 8px;font-size:11px;display:flex;align-items:center;gap:5px;border-color:${
        linked ? '#2e4a44' : '#334155'
      };background:#151d27;`;
      addBtn.innerHTML = `
        <span style="color:#b8e617;font-weight:900">+</span>
        <span style="font-weight:800;color:#eceff2">${sb.stationName ?? k}</span>
        <span style="color:${sbMode === 'load' ? '#b8e617' : '#18d8c0'};font-size:10px">[${sbMode.toUpperCase()}]</span>
        <span style="color:${linked ? '#18d8c0' : '#f59e0b'};font-size:9px">${linked ? 'LINKED' : 'NO RAIL'}</span>
      `;
      addBtn.addEventListener('click', () => {
        saveTimetable([...selCon.timetable, { stationKey: k, action: 'station' }]);
      });
      addGrid.appendChild(addBtn);
    }
    ttCard.appendChild(addGrid);

    const hint = document.createElement('p');
    hint.className = 'recipe-meta';
    hint.style.cssText = 'margin-top:8px;margin-bottom:0;font-size:10px;';
    hint.textContent =
      'Bi-directional Maglev routing: trains enter & depart any TS-01 station from either end automatically (push-pull reversing included — no giant loops needed).';
    ttCard.appendChild(hint);

    parent.appendChild(ttCard);
  }

  private renderShieldGeneratorPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const targetR = clampShieldRadiusM(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M);
    const curR = Math.round(b.shieldCurrentRadiusM ?? 0);
    const reqMW = computeShieldPowerMW(targetR);
    const shieldMaxHp = b.shieldMaxHp ?? computeShieldMaxHp(targetR);
    const shieldHp = Math.round(b.shieldHp ?? 0);
    const shieldPct = shieldMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((shieldHp / shieldMaxHp) * 100))) : 0;
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    const empSec = b.empDisabledSec ?? 0;
    const rebootSec = b.shieldRebootSec ?? 0;
    const isActive = b.powerStatus === 'powered' && empSec <= 0 && rebootSec <= 0 && shieldHp > 0;

    const statusLine =
      empSec > 0
        ? `⚡ EMP DISRUPTED (${empSec.toFixed(1)}s)`
        : b.powerStatus === 'overloaded'
          ? `⚠ GRID OVERLOADED — REDUCE RADIUS OR ADD POWER (${reqMW} MW REQ)`
          : b.powerStatus !== 'powered'
            ? `⚠ SHIELD OFFLINE — CONNECT ${reqMW} MW POWER`
            : rebootSec > 0
              ? `🔄 REBOOTING CAPACITORS (${rebootSec.toFixed(1)}s)`
              : `🛡️ FORCE-FIELD DOME ACTIVE • ${curR}m / ${targetR}m RADIUS (${targetR * 2}m Ø)`;

    const statusColor = isActive ? '#18d8c0' : rebootSec > 0 ? '#f59e0b' : '#ff3366';

    const topCard = document.createElement('div');
    topCard.className = 'storage-topbar';
    topCard.style.marginBottom = '10px';
    topCard.innerHTML = `
      <div style="flex:1">
        <div class="section-label" style="margin-bottom:4px;color:${statusColor}">${statusLine}</div>
        <div class="recipe-meta">
          Field Integrity: <strong style="color:#18d8c0">${shieldHp.toLocaleString()}/${shieldMaxHp.toLocaleString()} HP</strong> (${shieldPct}%)
          &nbsp;•&nbsp; Attacks Blocked: <strong style="color:#b8e617">${b.shieldBlockedCount ?? 0}</strong>
          &nbsp;•&nbsp; Tower HP: ${curHp}/${maxHp}
        </div>
        <div style="margin-top:6px;height:6px;background:#1e2631;border:1px solid #2b3646;overflow:hidden">
          <div style="height:100%;width:${shieldPct}%;background:${isActive ? '#18d8c0' : '#f59e0b'};transition:width 0.15s"></div>
        </div>
      </div>
    `;
    const mapBtn = document.createElement('button');
    mapBtn.className = 'btn';
    mapBtn.textContent = 'View on Map';
    mapBtn.addEventListener('click', () => {
      const nextState = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('map', nextState);
      this.toggleCraftModal(nextState);
    });
    topCard.appendChild(mapBtn);
    parent.appendChild(topCard);

    // Adjustable Dome Radius & Scaling MW Power Control Card
    const tuningCard = document.createElement('div');
    tuningCard.style.cssText =
      'padding:12px;margin-bottom:10px;background:#12171f;border:1px solid #283546;border-top:2px solid #18d8c0';

    const tuningHeader = document.createElement('div');
    tuningHeader.style.cssText = 'display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px';
    tuningHeader.innerHTML = `
      <span class="section-label" style="margin:0;color:#eceff2">DOME PROJECTION RADIUS</span>
      <span style="font-family:Consolas,monospace;font-size:13px">
        <strong style="color:#18d8c0">${targetR}m RADIUS</strong> (${targetR * 2}m Ø)
        &nbsp;→&nbsp;
        <strong style="color:#b8e617">${reqMW} MW</strong>
      </span>
    `;
    tuningCard.appendChild(tuningHeader);

    const sliderRow = document.createElement('div');
    sliderRow.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:10px';

    const minLbl = document.createElement('span');
    minLbl.className = 'recipe-meta';
    minLbl.textContent = `${SHIELD_MIN_RADIUS_M}m`;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(SHIELD_MIN_RADIUS_M);
    slider.max = String(SHIELD_MAX_RADIUS_M);
    slider.step = String(SHIELD_RADIUS_STEP_M);
    slider.value = String(targetR);
    slider.style.cssText = 'flex:1;accent-color:#18d8c0;cursor:pointer';
    slider.addEventListener('change', () => {
      const nextR = Number(slider.value);
      const res = this.transport.sendCommand({
        type: 'SET_SHIELD_RADIUS',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        radiusM: nextR,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });
    slider.addEventListener('input', () => {
      const previewR = clampShieldRadiusM(Number(slider.value));
      const previewMW = computeShieldPowerMW(previewR);
      tuningHeader.innerHTML = `
        <span class="section-label" style="margin:0;color:#eceff2">DOME PROJECTION RADIUS</span>
        <span style="font-family:Consolas,monospace;font-size:13px">
          <strong style="color:#18d8c0">${previewR}m RADIUS</strong> (${previewR * 2}m Ø)
          &nbsp;→&nbsp;
          <strong style="color:#b8e617">${previewMW} MW</strong>
        </span>
      `;
    });

    const maxLbl = document.createElement('span');
    maxLbl.className = 'recipe-meta';
    maxLbl.textContent = `${SHIELD_MAX_RADIUS_M}m`;

    sliderRow.append(minLbl, slider, maxLbl);
    tuningCard.appendChild(sliderRow);

    // Quick-Select Preset Size Buttons (MINI / SMALL / MEDIUM / LARGE / MAX)
    const presetRow = document.createElement('div');
    presetRow.style.cssText = 'display:grid;grid-template-columns:repeat(5,1fr);gap:6px';
    for (const preset of SHIELD_SIZE_PRESETS) {
      const pMW = computeShieldPowerMW(preset.radiusM);
      const btn = document.createElement('button');
      btn.className = 'btn';
      const selected = preset.radiusM === targetR;
      btn.style.cssText = selected
        ? 'padding:6px 4px;border-color:#18d8c0;background:rgba(24,216,192,0.18);color:#eceff2;font-size:11px;line-height:1.25'
        : 'padding:6px 4px;font-size:11px;line-height:1.25';
      btn.innerHTML = `<strong>${preset.label}</strong><br><span style="color:#18d8c0">${preset.radiusM}m</span> • <span style="color:#b8e617">${pMW}MW</span>`;
      btn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'SET_SHIELD_RADIUS',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          radiusM: preset.radiusM,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      presetRow.appendChild(btn);
    }
    tuningCard.appendChild(presetRow);
    parent.appendChild(tuningCard);

    const note = document.createElement('p');
    note.className = 'recipe-meta';
    note.textContent =
      'SG-01 projects a one-way Bio-Teal geodesic dome: blocks incoming hostile gunfire, artillery shells & strategic missiles while allowing friendly fire outward. Larger domes draw quadratically higher grid power.';
    parent.appendChild(note);
  }

  private renderUnitFabricatorPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const bpKind = b.unitBlueprintId ?? 'spider_bot';
    const spec = COMBAT_UNIT_SPECS[bpKind];
    const player = state.players[this.transport.localPlayerId];
    const allyCount = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'player').length;
    const pct = Math.min(100, Math.round((b.craftProgress / Math.max(0.1, spec.buildTimeSec)) * 100));

    const header = document.createElement('div');
    header.className = 'storage-topbar';
    header.style.marginBottom = '10px';
    header.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          🤖 FABRICATING: <strong style="color:${spec.accentColor}">${spec.code} ${spec.playerName}</strong> (${pct}%)
        </div>
        <div class="recipe-meta">
          Army Cap: <strong>${allyCount}/${MAX_FRIENDLY_ARMY_UNITS}</strong> • Deployed: <strong>${b.unitsDeployed ?? 0}</strong> • Build Time: ${spec.buildTimeSec}s • 3 Rear Belt Inputs
        </div>
      </div>
    `;
    const mapBtn = document.createElement('button');
    mapBtn.className = 'btn';
    mapBtn.textContent = 'Command on Map';
    mapBtn.addEventListener('click', () => {
      const nextState = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('map', nextState);
      this.toggleCraftModal(nextState);
    });
    header.appendChild(mapBtn);
    parent.appendChild(header);

    const progBar = document.createElement('div');
    progBar.className = 'progress-bar';
    progBar.style.marginBottom = '12px';
    progBar.innerHTML = `<div class="progress-fill" style="width:${pct}%"></div>`;
    parent.appendChild(progBar);

    // 1. Select Unit Blueprint (4 Escalating Tiers)
    const bpTitle = document.createElement('div');
    bpTitle.className = 'section-label';
    bpTitle.textContent = 'Select Combat Robot Blueprint';
    parent.appendChild(bpTitle);

    const bpGrid = document.createElement('div');
    bpGrid.style.display = 'grid';
    bpGrid.style.gridTemplateColumns = '1fr 1fr';
    bpGrid.style.gap = '6px';
    bpGrid.style.marginBottom = '12px';
    for (const kind of UNIT_BLUEPRINT_ORDER) {
      const s = COMBAT_UNIT_SPECS[kind];
      const active = kind === bpKind;
      const card = document.createElement('button');
      card.className = `btn ${active ? '' : 'secondary'}`;
      card.style.textAlign = 'left';
      card.style.padding = '8px 10px';
      card.style.borderLeft = `3px solid ${s.accentColor}`;
      card.innerHTML = `
        <div style="font-weight:800;font-size:11px;color:${active ? '#0d1118' : '#eceff2'}">${s.code} ${s.playerName} (T${s.tier})</div>
        <div style="font-size:10px;opacity:0.85;margin-top:2px">${s.playerHp} HP • ${s.unitDamage} DMG (${s.buildingDamage} BLD) • ${s.buildTimeSec}s</div>
      `;
      card.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'SET_UNIT_BLUEPRINT',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          unitKind: kind,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      bpGrid.appendChild(card);
    }
    parent.appendChild(bpGrid);

    // 2. Active Blueprint Ingredients (Belt-Fed or Manual Load)
    const ingTitle = document.createElement('div');
    ingTitle.className = 'section-label';
    ingTitle.textContent = `Required War Materiel (${spec.playerName})`;
    parent.appendChild(ingTitle);

    for (const ing of spec.ingredients) {
      const buffered = b.inputs[ing.item] ?? 0;
      const invCount = player?.inventory[ing.item] ?? 0;
      const itemDef = ITEMS[ing.item];
      const row = document.createElement('div');
      row.className = 'storage-topbar';
      row.style.marginBottom = '6px';
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px">
          <img class="inline-item-icon" src="${getItemIcon(ing.item)}" alt="${itemDef?.name ?? ing.item}" />
          <div>
            <div style="font-weight:700;color:#eceff2">${itemDef?.name ?? ing.item}</div>
            <div class="recipe-meta">Buffered: <strong style="color:${buffered >= ing.amount ? '#b8e617' : '#f97316'}">${buffered}/${ing.amount}</strong> • In Inventory: ${invCount}</div>
          </div>
        </div>
      `;
      const btnWrap = document.createElement('div');
      btnWrap.style.display = 'flex';
      btnWrap.style.gap = '6px';
      const load1 = document.createElement('button');
      load1.className = 'btn';
      load1.textContent = `+${ing.amount}`;
      load1.disabled = invCount <= 0;
      load1.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: ing.item,
          amount: ing.amount,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      const load5 = document.createElement('button');
      load5.className = 'btn';
      load5.textContent = `+${ing.amount * 5}`;
      load5.disabled = invCount <= 0;
      load5.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: ing.item,
          amount: ing.amount * 5,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      btnWrap.append(load1, load5);
      row.appendChild(btnWrap);
      parent.appendChild(row);
    }
  }

  private renderArtilleryPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const activeShell = getActiveArtilleryShellProfile(b);
    const totalShells = getArtilleryTotalShells(b);
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    const autoFire = b.artilleryAutoFire !== false;
    const salvoRem = b.artillerySalvoRemaining ?? 0;
    const player = state.players[this.transport.localPlayerId];

    const statBox = document.createElement('div');
    statBox.className = 'storage-topbar';
    statBox.style.marginBottom = '10px';
    statBox.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          ${activeShell ? `🎯 ARMED • ${activeShell.label.toUpperCase()} (${activeShell.buildingDamage} BLD DMG)` : '🟠 EMPTY MAGAZINE — BELT OR LOAD SHELLS BELOW'}
        </div>
        <div class="recipe-meta">
          Range: ${ARTILLERY_MIN_RANGE_M}m–${ARTILLERY_MAX_RANGE_M}m &nbsp;•&nbsp; Shells: ${totalShells} &nbsp;•&nbsp; Fired: ${b.artilleryShotsFired ?? 0} &nbsp;•&nbsp; Integrity: ${curHp}/${maxHp} HP
          ${salvoRem > 0 && b.artilleryTargetX !== undefined && b.artilleryTargetZ !== undefined ? `<br/><strong style="color:#f97316">ACTIVE SALVO: ${salvoRem} rds → (${Math.round(b.artilleryTargetX)}, ${Math.round(b.artilleryTargetZ)})</strong>` : ''}
        </div>
      </div>
    `;

    const actionWrap = document.createElement('div');
    actionWrap.style.display = 'flex';
    actionWrap.style.gap = '6px';
    actionWrap.style.flexWrap = 'wrap';

    const mapBtn = document.createElement('button');
    mapBtn.className = 'btn';
    mapBtn.textContent = '🎯 Target on Map';
    mapBtn.addEventListener('click', () => {
      const nextState = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('map', nextState);
      this.toggleCraftModal(nextState);
      this.mapRenderer.setArtilleryTargetMode(true);
      this.updateMapSquadButtons();
      this.showToast('🎯 Left-Click inside an orange HT-155 range ring to fire a 3-round salvo!');
    });
    actionWrap.appendChild(mapBtn);

    const autoBtn = document.createElement('button');
    autoBtn.className = `btn ${autoFire ? '' : 'secondary'}`;
    autoBtn.textContent = autoFire ? 'Auto-Fire: ON' : 'Auto-Fire: OFF';
    autoBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_ARTILLERY_MODE',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        autoFire: !autoFire,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });
    actionWrap.appendChild(autoBtn);

    if (salvoRem > 0) {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn danger';
      cancelBtn.textContent = 'Cancel Salvo';
      cancelBtn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'SET_ARTILLERY_MODE',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          autoFire,
          clearMission: true,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      actionWrap.appendChild(cancelBtn);
    }

    statBox.appendChild(actionWrap);
    parent.appendChild(statBox);

    const lbl = document.createElement('div');
    lbl.className = 'section-label';
    lbl.textContent = 'Compatible 155mm Ordnance Shells (Rear Belt Port or Manual Load)';
    parent.appendChild(lbl);

    for (const prof of ARTILLERY_SHELL_PROFILES) {
      const loaded = b.inputs[prof.itemId] ?? 0;
      const invCount = player?.inventory[prof.itemId] ?? 0;
      const itemDef = ITEMS[prof.itemId];
      const row = document.createElement('div');
      row.className = 'storage-topbar';
      row.style.marginBottom = '6px';
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px">
          <img class="inline-item-icon" src="${getItemIcon(prof.itemId)}" alt="${itemDef?.name ?? prof.itemId}" />
          <div>
            <div style="font-weight:700;color:#eceff2">${itemDef?.name ?? prof.itemId} <span style="color:${prof.arcColor};font-size:10px">[${prof.label}]</span></div>
            <div class="recipe-meta">Loaded: ${loaded}/${ARTILLERY_MAX_SHELLS_PER_TYPE} • ${prof.unitDamage} UNIT / ${prof.buildingDamage} BLD • ${prof.splashRadiusM}m Blast${prof.empDurationSec ? ` • ${prof.empDurationSec}s EMP` : ''} • Inv: ${invCount}</div>
          </div>
        </div>
      `;
      const btnWrap = document.createElement('div');
      btnWrap.style.display = 'flex';
      btnWrap.style.gap = '6px';
      const load5 = document.createElement('button');
      load5.className = 'btn';
      load5.textContent = '+5';
      load5.disabled = invCount <= 0 || loaded >= ARTILLERY_MAX_SHELLS_PER_TYPE;
      load5.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: prof.itemId,
          amount: 5,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      const fillBtn = document.createElement('button');
      fillBtn.className = 'btn';
      fillBtn.textContent = 'Fill';
      fillBtn.disabled = invCount <= 0 || loaded >= ARTILLERY_MAX_SHELLS_PER_TYPE;
      fillBtn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: prof.itemId,
          amount: ARTILLERY_MAX_SHELLS_PER_TYPE - loaded,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      btnWrap.append(load5, fillBtn);
      row.appendChild(btnWrap);
      parent.appendChild(row);
    }
  }

  private renderMissileSiloPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const whType = b.missileWarheadType ?? 'he';
    const spec = MISSILE_WARHEAD_SPECS[whType];
    const fuelM3 = getMissileSiloFuelM3(b);
    const fuelPct = Math.min(100, Math.round((fuelM3 / MISSILE_FUEL_REQUIRED_M3) * 100));
    const prepPct = b.missileReady
      ? 100
      : Math.min(99, Math.round((b.craftProgress / Math.max(0.1, MISSILE_PREP_TIME_SEC)) * 100));
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    const player = state.players[this.transport.localPlayerId];

    const header = document.createElement('div');
    header.className = 'storage-topbar';
    header.style.marginBottom = '10px';
    header.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          ${b.missileReady ? `🚀 ARMED &amp; READY • <strong style="color:${spec.accentColor}">${spec.name.toUpperCase()}</strong>` : `⏳ PREPARING ${spec.name.toUpperCase()} (${prepPct}%)`}
        </div>
        <div class="recipe-meta">
          Range: MAP-WIDE • Fuel: <strong>${fuelM3.toFixed(1)}/${MISSILE_FUEL_REQUIRED_M3} m³</strong> • Launched: <strong>${b.missilesLaunched ?? 0}</strong> • Integrity: ${curHp}/${maxHp} HP
        </div>
      </div>
    `;

    const mapBtn = document.createElement('button');
    mapBtn.className = 'btn';
    mapBtn.textContent = b.missileReady ? '🚀 Launch on Map' : 'Open Tactical Map';
    mapBtn.addEventListener('click', () => {
      const nextState = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('map', nextState);
      this.toggleCraftModal(nextState);
      if (b.missileReady) {
        this.mapRenderer.setMissileTargetMode(true);
        this.updateMapSquadButtons();
        this.showToast('🚀 Left-Click ANYWHERE on the map (snaps to UESC HQ-07 / Rigs) to launch Strategic Missile!');
      }
    });
    header.appendChild(mapBtn);
    parent.appendChild(header);

    const progBar = document.createElement('div');
    progBar.className = 'progress-bar';
    progBar.style.marginBottom = '10px';
    progBar.innerHTML = `<div class="progress-fill" style="width:${prepPct}%;background:${spec.accentColor}"></div>`;
    parent.appendChild(progBar);

    // 1. Select Strategic Warhead Class (HE / EMP / Tactical Fission)
    const whLbl = document.createElement('div');
    whLbl.className = 'section-label';
    whLbl.textContent = 'Select Strategic Warhead Payload';
    parent.appendChild(whLbl);

    const whGrid = document.createElement('div');
    whGrid.style.display = 'grid';
    whGrid.style.gridTemplateColumns = '1fr 1fr 1fr';
    whGrid.style.gap = '6px';
    whGrid.style.marginBottom = '12px';
    for (const wt of MISSILE_WARHEAD_ORDER) {
      const s = MISSILE_WARHEAD_SPECS[wt];
      const active = wt === whType;
      const btn = document.createElement('button');
      btn.className = `btn ${active ? '' : 'secondary'}`;
      btn.style.textAlign = 'left';
      btn.style.padding = '8px 9px';
      btn.style.borderLeft = `3px solid ${s.accentColor}`;
      btn.innerHTML = `
        <div style="font-weight:800;font-size:11px;color:${active ? '#0d1118' : '#eceff2'}">${s.code} (T${s.tier})</div>
        <div style="font-size:9.5px;opacity:0.85;margin-top:2px">${s.buildingDamage} BLD • ${s.splashRadiusM}m${s.empDurationSec ? ' • EMP' : s.falloutDurationSec ? ' • ☢' : ''}</div>
      `;
      btn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'SET_MISSILE_WARHEAD',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          warheadType: wt,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      whGrid.appendChild(btn);
    }
    parent.appendChild(whGrid);

    // 2. Propellant Tank (Pipe P-04 Rocket/Ion/Hyper-Fuel or Manual Packaged Fuel Canisters)
    const fuelRow = document.createElement('div');
    fuelRow.className = 'storage-topbar';
    fuelRow.style.marginBottom = '8px';
    const pkgRocketInv = player?.inventory.pkg_rocket_fuel ?? 0;
    const pkgHyperInv = player?.inventory.pkg_hyperfuel ?? 0;
    const fuelItem: ItemId = pkgRocketInv > 0 ? 'pkg_rocket_fuel' : 'pkg_hyperfuel';
    const fuelInv = pkgRocketInv > 0 ? pkgRocketInv : pkgHyperInv;
    fuelRow.innerHTML = `
      <div>
        <div style="font-weight:700;color:#15d4b6">⛽ Propellant Tank (${fuelM3.toFixed(1)} / ${MISSILE_FUEL_REQUIRED_M3} m³ — ${fuelPct}%)</div>
        <div class="recipe-meta">Pipe in Rocket/Ion/Hyper-Fuel (Rear Pipe Port) or inject Packaged Canisters (Inv: ${fuelInv})</div>
      </div>
    `;
    const pumpBtn = document.createElement('button');
    pumpBtn.className = 'btn';
    pumpBtn.textContent = '+2 Canisters';
    pumpBtn.disabled = fuelInv <= 0 || fuelM3 >= MAX_FLUID_BUFFER - 0.5;
    pumpBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'INSERT_INTO_BUILDING',
        playerId: this.transport.localPlayerId,
        gx: b.gx,
        gz: b.gz,
        item: fuelItem,
        amount: 2,
      });
      if (res.message) this.showToast(res.message);
      this.lastInspectorSig = '';
      this.renderInspector(this.transport.getWorldState());
    });
    fuelRow.appendChild(pumpBtn);
    parent.appendChild(fuelRow);

    // 3. Belt-Fed Missile Hull, Guidance & Warhead Ingredients
    const ingLbl = document.createElement('div');
    ingLbl.className = 'section-label';
    ingLbl.textContent = `Required Assembly Components (${spec.name})`;
    parent.appendChild(ingLbl);

    for (const ing of spec.ingredients) {
      const buffered = b.inputs[ing.item] ?? 0;
      const invCount = player?.inventory[ing.item] ?? 0;
      const itemDef = ITEMS[ing.item];
      const row = document.createElement('div');
      row.className = 'storage-topbar';
      row.style.marginBottom = '6px';
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px">
          <img class="inline-item-icon" src="${getItemIcon(ing.item)}" alt="${itemDef?.name ?? ing.item}" />
          <div>
            <div style="font-weight:700;color:#eceff2">${itemDef?.name ?? ing.item}</div>
            <div class="recipe-meta">Buffered: <strong style="color:${buffered >= ing.amount ? '#b8e617' : '#f97316'}">${buffered}/${ing.amount}</strong> • In Inventory: ${invCount}</div>
          </div>
        </div>
      `;
      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn';
      loadBtn.textContent = `+${ing.amount}`;
      loadBtn.disabled = invCount <= 0;
      loadBtn.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: ing.item,
          amount: ing.amount,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      row.appendChild(loadBtn);
      parent.appendChild(row);
    }
  }

  private renderCiwsPanel(parent: HTMLElement, b: BuildingEntity, state: WorldState): void {
    const activeAmmo = getActiveCiwsAmmoProfile(b);
    const totalAmmo = getCiwsTotalAmmo(b);
    const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
    const curHp = b.hp ?? maxHp;
    const empSec = Math.ceil(b.empDisabledSec ?? 0);
    const player = state.players[this.transport.localPlayerId];

    const myTeam = b.teamId ?? 'player';
    const radarLinked = Boolean(b.ciwsRadarLinked) || getActiveRadarTowers(state, myTeam).length > 0;
    const effectiveRangeM = radarLinked ? CIWS_RADAR_RANGE_M : CIWS_RANGE_M;

    const statBox = document.createElement('div');
    statBox.className = 'storage-topbar';
    statBox.style.marginBottom = '10px';
    statBox.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:2px">
          ${empSec > 0 ? `⚡ EMP OFFLINE (${empSec}s)` : activeAmmo ? `🛡 AIR DEFENSE ACTIVE • ${ITEMS[activeAmmo.itemId]?.name ?? activeAmmo.itemId}` : '🟠 OUT OF AMMO — BELT IN OR LOAD BELOW'}
        </div>
        <div class="recipe-meta">
          Intercept Dome: <strong style="color:${radarLinked ? '#18d8c0' : '#eceff2'}">${effectiveRangeM}m LOS</strong> • Magazine: ${totalAmmo} rds • Intercepts: <strong style="color:#38bdf8">${b.ciwsIntercepts ?? 0}</strong> • Integrity: ${curHp}/${maxHp} HP
        </div>
        <div class="recipe-meta" style="margin-top:3px;color:${radarLinked ? '#b8e617' : '#94a3b8'}">
          ${radarLinked ? `📡 RD-01 RADAR DATA-LINK ONLINE — ${CIWS_RADAR_RANGE_M}m Extended Engagement + Smart Target De-Confliction` : `○ STANDALONE OPTICS (${CIWS_RANGE_M}m LOS) — Power an RD-01 Radar Tower for ${CIWS_RADAR_RANGE_M}m range & multi-CIWS target splitting`}
        </div>
      </div>
    `;
    parent.appendChild(statBox);

    const lbl = document.createElement('div');
    lbl.className = 'section-label';
    lbl.textContent = 'Compatible Flak / Smart Interceptor Rounds (Rear Belt Port)';
    parent.appendChild(lbl);

    for (const prof of CIWS_AMMO_PROFILES) {
      const loaded = b.inputs[prof.itemId] ?? 0;
      const invCount = player?.inventory[prof.itemId] ?? 0;
      const itemDef = ITEMS[prof.itemId];
      const row = document.createElement('div');
      row.className = 'storage-topbar';
      row.style.marginBottom = '6px';
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px">
          <img class="inline-item-icon" src="${getItemIcon(prof.itemId)}" alt="${itemDef?.name ?? prof.itemId}" />
          <div>
            <div style="font-weight:700;color:#eceff2">${itemDef?.name ?? prof.itemId}</div>
            <div class="recipe-meta">Loaded: ${loaded}/${CIWS_MAX_AMMO_PER_TYPE} • ${(1 / prof.fireIntervalSec).toFixed(1)} rps • Inv: ${invCount}</div>
          </div>
        </div>
      `;
      const load25 = document.createElement('button');
      load25.className = 'btn';
      load25.textContent = '+25';
      load25.disabled = invCount <= 0 || loaded >= CIWS_MAX_AMMO_PER_TYPE;
      load25.addEventListener('click', () => {
        const res = this.transport.sendCommand({
          type: 'INSERT_INTO_BUILDING',
          playerId: this.transport.localPlayerId,
          gx: b.gx,
          gz: b.gz,
          item: prof.itemId,
          amount: 25,
        });
        if (res.message) this.showToast(res.message);
        this.lastInspectorSig = '';
        this.renderInspector(this.transport.getWorldState());
      });
      row.appendChild(load25);
      parent.appendChild(row);
    }
  }

  private renderTelemetryLabPanel(parent: HTMLElement, state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    const completed = state.progression.unlockedResearch;

    const banner = document.createElement('div');
    banner.className = 'power-banner powered';
    banner.innerHTML = `
      <span>🧬 CRADLE TELEMETRY LAB • ${completed.length}/${CRADLE_RESEARCH_NODES.length} ANALYZED</span>
      <span>${state.progression.sandboxUnlockAll ? 'PLAYTEST: ALL UNLOCKED' : 'GATING ACTIVE'}</span>
    `;
    parent.appendChild(banner);

    const hint = document.createElement('p');
    hint.className = 'recipe-meta';
    hint.style.marginBottom = '10px';
    hint.textContent =
      'Analyze exotic samples from the 4 Megacorp Faction Trees. Use the Telemetry Scanner ([V] / R3) to locate Aurelite (SE Amber Canyon), Silicate Quartz (NW Basalt Ridge), Sulfuric Brimstone (SW Timberlands), Crude Oil (NE Marsh Lagoons), plus Sekiguchi Catalysts & UESC Salvage Pods across the frontier!';
    parent.appendChild(hint);

    const factions: Array<'CYBERACME' | 'ARACHNE' | 'MIDA' | 'SEKIGUCHI'> = [
      'CYBERACME',
      'ARACHNE',
      'MIDA',
      'SEKIGUCHI',
    ];

    const discoveryHints: Record<CradleFaction, string> = {
      CYBERACME: 'Harvest Aurelite Ore in SE Amber Spire Canyon to reveal this research tree.',
      ARACHNE: 'Harvest Silicate Quartz in NW Obsidian Basalt Ridge to reveal this research tree.',
      MIDA: 'Harvest Sulfuric Brimstone in SW Crimson Bamboo Basin to reveal this research tree.',
      SEKIGUCHI: 'Collect an Anomalous Catalyst or UESC Salvage Tissue in the wild to reveal this tree.',
    };

    for (const fac of factions) {
      const nodes = CRADLE_RESEARCH_NODES.filter((n) => n.faction === fac);
      const facColor = FACTION_COLORS[fac].primary;
      const discovered = isCradleTreeDiscovered(state, fac);
      const h = document.createElement('div');
      h.className = 'section-label';
      h.style.marginTop = '10px';
      h.style.color = discovered ? facColor : '#64748b';
      h.textContent = discovered ? `[${fac}] ${nodes[0]?.treeName ?? fac}` : `[${fac}] CLASSIFIED SPECIMEN TREE`;
      parent.appendChild(h);

      if (!discovered) {
        const lockedRow = document.createElement('div');
        lockedRow.className = 'recipe-row';
        lockedRow.style.opacity = '0.68';
        lockedRow.innerHTML = `<div class="recipe-meta">🔒 <strong>Undiscovered Branch</strong> — ${discoveryHints[fac]}</div>`;
        parent.appendChild(lockedRow);
        continue;
      }

      for (const node of nodes) {
        const isDone = completed.includes(node.id);
        const canAnalyze =
          !isDone && Boolean(player && node.costs.every((c) => (player.inventory[c.item] ?? 0) >= c.amount));
        const costBadges = node.costs
          .map(
            (c) =>
              `<span class="mini-item-chip" title="${ITEMS[c.item].name} (Have ${player?.inventory[c.item] ?? 0})"><img src="${getItemIcon(c.item)}" alt="${ITEMS[c.item].name}" />${player?.inventory[c.item] ?? 0}/${c.amount}</span>`
          )
          .join(' + ');

        const row = document.createElement('div');
        row.className = `recipe-row${isDone ? ' selected' : ''}`;
        row.innerHTML = `
          <div class="recipe-meta">
            <strong>${isDone ? '✓ ' : ''}${node.name}</strong> <span style="color:#94a3b8">— ${node.unlocksSummary}</span>
            <div class="recipe-icons-line">${costBadges}</div>
          </div>
        `;
        const btn = document.createElement('button');
        btn.className = `btn${isDone ? ' secondary' : ''}`;
        btn.textContent = isDone ? 'Analyzed' : 'Analyze';
        btn.disabled = isDone || !canAnalyze;
        btn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'COMPLETE_RESEARCH',
            playerId: this.transport.localPlayerId,
            researchId: node.id,
          });
          if (res.message) this.showToast(res.message);
          this.lastInspectorSig = '';
          this.renderInspector(this.transport.getWorldState());
        });
        row.appendChild(btn);
        parent.appendChild(row);
      }
    }
  }

  private summonDevSquadAt(wx: number, wz: number): void {
    const spec = COMBAT_UNIT_SPECS[this.devSummonKind];
    const count = this.devSummonCount;
    const team = this.devSummonTeam;
    const spacing = this.devSummonKind === 'apex_mech' ? 5.2 : 3.6;
    for (let i = 0; i < count; i++) {
      const ang = count === 1 ? 0 : (i / count) * Math.PI * 2;
      const dist = count === 1 ? 0 : spacing;
      this.transport.sendCommand({
        type: 'SPAWN_COMBAT_UNIT',
        playerId: this.transport.localPlayerId,
        kind: this.devSummonKind,
        teamId: team,
        x: wx + Math.cos(ang) * dist,
        z: wz + Math.sin(ang) * dist,
        isRaider: this.devSummonRaider,
        guardLabel: `DEV ${team.toUpperCase()} ${spec.code}`,
      });
    }
    const label = team === 'uesc' ? spec.uescName : spec.playerName;
    this.showToast(
      `☠ Summoned ${count}× ${label} (${team.toUpperCase()} • ${this.devSummonRaider ? 'RAIDER' : 'GUARD'}) @ (${Math.round(wx)}, ${Math.round(wz)})`
    );
  }

  private renderDevDirectorModal(state: WorldState): void {
    const player = state.players[this.transport.localPlayerId];
    const playerTeam: TeamId = player?.teamId ?? 'player';
    const aggressionOn = state.devEnemyAggression === true;
    const autoSupplyOn = state.devAutoSupplyUesc !== false;

    const uescCount = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'uesc').length;
    const allyCount = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'player').length;

    this.devDirectorBody.innerHTML = '';

    // =========================================================================
    // 1. SIMULATION, AGGRESSION & ACTIVE FACTION CONTROL
    // =========================================================================
    const simSec = document.createElement('div');
    simSec.className = `dev-section${playerTeam === 'uesc' ? ' uesc-accent' : ''}`;
    simSec.innerHTML = `
      <div class="dev-section-head">
        <span class="dev-section-title">01 // SIMULATION &amp; FACTION CONTROL</span>
        <span class="recipe-meta">Live Units: <strong style="color:#b8e617">${allyCount} Runner</strong> &nbsp;•&nbsp; <strong style="color:#ff4d6d">${uescCount} UESC</strong></span>
      </div>
    `;

    const row1 = document.createElement('div');
    row1.className = 'dev-row';
    row1.style.marginBottom = '10px';

    const aggBtn = document.createElement('button');
    aggBtn.className = `dev-chip ${aggressionOn ? 'active-lime' : 'active-amber'}`;
    aggBtn.textContent = aggressionOn ? '⚔ ENEMY AGGRESSION: ON' : '🕊 ENEMY AGGRESSION: OFF (PASSIVE)';
    aggBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_DEV_SANDBOX_CONFIG',
        playerId: this.transport.localPlayerId,
        enemyAggression: !aggressionOn,
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const runnerBtn = document.createElement('button');
    runnerBtn.className = `dev-chip ${playerTeam === 'player' ? 'active-lime' : ''}`;
    runnerBtn.textContent = '🟢 ACT AS RUNNER (PLAYER)';
    runnerBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_DEV_SANDBOX_CONFIG',
        playerId: this.transport.localPlayerId,
        playerTeamId: 'player',
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const uescBtn = document.createElement('button');
    uescBtn.className = `dev-chip ${playerTeam === 'uesc' ? 'active-uesc' : ''}`;
    uescBtn.textContent = '🔴 ACT AS UESC (HOSTILE)';
    uescBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_DEV_SANDBOX_CONFIG',
        playerId: this.transport.localPlayerId,
        playerTeamId: 'uesc',
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const supplyBtn = document.createElement('button');
    supplyBtn.className = `dev-chip ${autoSupplyOn ? 'active-teal' : ''}`;
    supplyBtn.textContent = autoSupplyOn ? '⚡ AUTO-POWER & ARM UESC BUILDS: ON' : '⚡ AUTO-POWER & ARM UESC BUILDS: OFF';
    supplyBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_DEV_SANDBOX_CONFIG',
        playerId: this.transport.localPlayerId,
        autoSupplyUesc: !autoSupplyOn,
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    row1.append(aggBtn, runnerBtn, uescBtn, supplyBtn);
    simSec.appendChild(row1);

    const row2 = document.createElement('div');
    row2.className = 'dev-row';

    const raidBtn = document.createElement('button');
    raidBtn.className = 'dev-chip';
    raidBtn.textContent = '⚠ Trigger UESC Raid Wave';
    raidBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'TRIGGER_UESC_STEP',
        playerId: this.transport.localPlayerId,
        action: 'raid',
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const clearRaidersBtn = document.createElement('button');
    clearRaidersBtn.className = 'dev-chip';
    clearRaidersBtn.textContent = '✕ Clear UESC Raiders';
    clearRaidersBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'CLEAR_DEV_UNITS',
        playerId: this.transport.localPlayerId,
        teamId: 'uesc',
        raidersOnly: true,
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const clearAllUescBtn = document.createElement('button');
    clearAllUescBtn.className = 'dev-chip';
    clearAllUescBtn.textContent = '✕ Clear All UESC Units';
    clearAllUescBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'CLEAR_DEV_UNITS',
        playerId: this.transport.localPlayerId,
        teamId: 'uesc',
        raidersOnly: false,
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    row2.append(raidBtn, clearRaidersBtn, clearAllUescBtn);
    simSec.appendChild(row2);

    const simNote = document.createElement('div');
    simNote.className = 'recipe-meta';
    simNote.style.marginTop = '8px';
    simNote.textContent =
      playerTeam === 'uesc'
        ? 'UESC MODE ACTIVE: Newly placed buildings & defenses belong to UESC, HQ-07 / PR-07 / EX-07 are unlocked in [Q] Build Menu, and 02 TACTICAL MAP commands UESC squads, artillery & ICBMs!'
        : 'RUNNER MODE ACTIVE: Turn Enemy Aggression OFF to build or stage test scenarios peacefully, or switch to ACT AS UESC to test enemy bases, turrets, artillery & raids.';
    simSec.appendChild(simNote);
    this.devDirectorBody.appendChild(simSec);

    // =========================================================================
    // 2. SUMMON SPECIFIC UESC (OR RUNNER) UNITS TO A SELECTED LOCATION
    // =========================================================================
    const summonSec = document.createElement('div');
    summonSec.className = 'dev-section uesc-accent';
    summonSec.innerHTML = `
      <div class="dev-section-head">
        <span class="dev-section-title">02 // SUMMON SPECIFIC UNITS TO LOCATION</span>
        <span class="recipe-meta">Drop right at your 3D crosshair or click anywhere on 02 TACTICAL MAP</span>
      </div>
    `;

    const summonOrder = this.devSummonTeam === 'uesc' ? UESC_UNIT_ORDER : UNIT_BLUEPRINT_ORDER;
    if (!summonOrder.includes(this.devSummonKind)) {
      this.devSummonKind = summonOrder[0];
    }

    const unitRow = document.createElement('div');
    unitRow.className = 'dev-row';
    unitRow.style.marginBottom = '8px';
    for (const kind of summonOrder) {
      const spec = COMBAT_UNIT_SPECS[kind];
      const btn = document.createElement('button');
      const selected = this.devSummonKind === kind;
      btn.className = `dev-chip ${selected ? (this.devSummonTeam === 'uesc' ? 'active-uesc' : 'active-lime') : ''}`;
      const displayName = this.devSummonTeam === 'uesc' ? spec.uescName : spec.playerName;
      const badgeCode = getUnitDisplayCode(kind, this.devSummonTeam);
      btn.textContent = `${badgeCode} ${displayName}`;
      btn.addEventListener('click', () => {
        this.devSummonKind = kind;
        this.renderDevDirectorModal(this.transport.getWorldState());
      });
      unitRow.appendChild(btn);
    }
    summonSec.appendChild(unitRow);

    const optsRow = document.createElement('div');
    optsRow.className = 'dev-row';
    optsRow.style.marginBottom = '10px';

    for (const cnt of [1, 3, 5] as const) {
      const b = document.createElement('button');
      b.className = `dev-chip ${this.devSummonCount === cnt ? 'active-teal' : ''}`;
      b.textContent = `SQUAD ×${cnt}`;
      b.addEventListener('click', () => {
        this.devSummonCount = cnt;
        this.renderDevDirectorModal(this.transport.getWorldState());
      });
      optsRow.appendChild(b);
    }

    const teamUescChip = document.createElement('button');
    teamUescChip.className = `dev-chip ${this.devSummonTeam === 'uesc' ? 'active-uesc' : ''}`;
    teamUescChip.textContent = 'TEAM: UESC';
    teamUescChip.addEventListener('click', () => {
      this.devSummonTeam = 'uesc';
      if (!UESC_UNIT_ORDER.includes(this.devSummonKind)) this.devSummonKind = 'trooper';
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const teamPlayerChip = document.createElement('button');
    teamPlayerChip.className = `dev-chip ${this.devSummonTeam === 'player' ? 'active-lime' : ''}`;
    teamPlayerChip.textContent = 'TEAM: RUNNER';
    teamPlayerChip.addEventListener('click', () => {
      this.devSummonTeam = 'player';
      if (!UNIT_BLUEPRINT_ORDER.includes(this.devSummonKind)) this.devSummonKind = 'trooper';
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const raiderChip = document.createElement('button');
    raiderChip.className = `dev-chip ${this.devSummonRaider ? 'active-amber' : ''}`;
    raiderChip.textContent = this.devSummonRaider ? 'AI: RAIDER (ASSAULT BASE)' : 'AI: GUARD (HOLD POSITION)';
    raiderChip.addEventListener('click', () => {
      this.devSummonRaider = !this.devSummonRaider;
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    optsRow.append(teamUescChip, teamPlayerChip, raiderChip);
    summonSec.appendChild(optsRow);

    const actionRow = document.createElement('div');
    actionRow.className = 'dev-row';

    const specSel = COMBAT_UNIT_SPECS[this.devSummonKind];
    const selName = this.devSummonTeam === 'uesc' ? specSel.uescName : specSel.playerName;

    const crosshairBtn = document.createElement('button');
    crosshairBtn.className = 'btn primary';
    crosshairBtn.textContent = `🎯 Summon ${this.devSummonCount}× ${getUnitDisplayCode(this.devSummonKind, this.devSummonTeam)} at Crosshair`;
    crosshairBtn.addEventListener('click', () => {
      const pos = this.devCrosshairPosProvider
        ? this.devCrosshairPosProvider()
        : { x: this.lastPlayerX + 14, z: this.lastPlayerZ };
      this.closeModals();
      this.summonDevSquadAt(pos.x, pos.z);
    });

    const mapPickBtn = document.createElement('button');
    mapPickBtn.className = 'btn';
    mapPickBtn.style.borderColor = '#ff4d6d';
    mapPickBtn.style.color = '#ffffff';
    mapPickBtn.textContent = `🗺 Pick Drop Location on Tactical Map`;
    mapPickBtn.addEventListener('click', () => {
      const nextState = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('map', nextState);
      this.toggleCraftModal(nextState);
      this.mapRenderer.setDevSummonMode(true, `${this.devSummonCount}× ${this.devSummonTeam.toUpperCase()} ${selName}`);
      this.showToast(`🗺 Click ANYWHERE on 02 TACTICAL MAP to summon ${this.devSummonCount}× ${selName} (RMB to exit)`);
    });

    actionRow.append(crosshairBtn, mapPickBtn);
    summonSec.appendChild(actionRow);
    this.devDirectorBody.appendChild(summonSec);

    // =========================================================================
    // 3. QUICK-BUILD UESC STRUCTURES & DEFENSES (AUTO-SWITCHES TO UESC FACTION)
    // =========================================================================
    const buildSec = document.createElement('div');
    buildSec.className = 'dev-section uesc-accent';
    buildSec.innerHTML = `
      <div class="dev-section-head">
        <span class="dev-section-title">03 // QUICK-BUILD UESC BUILDINGS &amp; DEFENSES</span>
        <span class="recipe-meta">Click any blueprint to switch to UESC &amp; equip its 3D Build Ghost immediately</span>
      </div>
    `;

    const uescBuildTypes: BuildingType[] = [
      'uesc_command_core',
      'uesc_power_relay',
      'uesc_node_extractor',
      'turret_kinetic',
      'turret_rail',
      'point_defense',
      'shield_generator',
      'artillery_battery',
      'missile_silo',
      'unit_fabricator',
      'blast_door',
      'armored_fence',
    ];

    const grid = document.createElement('div');
    grid.className = 'dev-build-grid';
    for (const bType of uescBuildTypes) {
      const def = BUILDINGS[bType];
      if (!def) continue;
      const card = document.createElement('button');
      card.className = 'dev-build-btn';
      card.innerHTML = `
        <span class="code">${def.code} // UESC</span>
        <span class="name">${def.name}</span>
        <span class="sub">${def.specs}</span>
      `;
      card.addEventListener('click', () => {
        if ((this.transport.getWorldState().players[this.transport.localPlayerId]?.teamId ?? 'player') !== 'uesc') {
          this.transport.sendCommand({
            type: 'SET_DEV_SANDBOX_CONFIG',
            playerId: this.transport.localPlayerId,
            playerTeamId: 'uesc',
          });
        }
        this.closeModals();
        this.onSelectTool(bType);
        this.showToast(`🔴 Building UESC ${def.name} — LMB to place • [R] Rotate`);
      });
      grid.appendChild(card);
    }
    buildSec.appendChild(grid);
    this.devDirectorBody.appendChild(buildSec);

    // =========================================================================
    // 4. PROGRESSION & GUIDED TUTORIAL PREVIEW (DEV SANDBOX TESTING)
    // =========================================================================
    const progSec = document.createElement('div');
    progSec.className = 'dev-section';
    const popupsOn = state.progression.tutorial?.popupsEnabled ?? false;
    progSec.innerHTML = `
      <div class="dev-section-head">
        <span class="dev-section-title">04 // PROGRESSION &amp; GUIDED TUTORIAL PREVIEW</span>
        <span class="recipe-meta">Preview Survival milestone gating &amp; periodic explanation cards right inside Sandbox</span>
      </div>
    `;
    const progRow = document.createElement('div');
    progRow.className = 'dev-row';

    const togglePopupsBtn = document.createElement('button');
    togglePopupsBtn.className = `dev-chip ${popupsOn ? 'active-lime' : ''}`;
    togglePopupsBtn.textContent = popupsOn ? '📘 Guided Pop-Ups: ON' : '📘 Guided Pop-Ups: OFF';
    togglePopupsBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_TUTORIAL_POPUPS',
        playerId: this.transport.localPlayerId,
        enabled: !popupsOn,
      });
      if (res.message) this.showToast(res.message);
      this.lastObjectiveSig = '';
      this.lastBriefingSig = '';
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const toggleGatingBtn = document.createElement('button');
    toggleGatingBtn.className = `dev-chip ${!state.progression.sandboxUnlockAll ? 'active-amber' : ''}`;
    toggleGatingBtn.textContent = state.progression.sandboxUnlockAll
      ? '🔓 Sandbox Unlock-All (Click to Test Gating)'
      : '🔒 Survival Gating Active (Click to Unlock All)';
    toggleGatingBtn.addEventListener('click', () => {
      const res = this.transport.sendCommand({
        type: 'SET_SANDBOX_UNLOCK_ALL',
        enabled: !state.progression.sandboxUnlockAll,
      });
      if (res.message) this.showToast(res.message);
      this.renderDevDirectorModal(this.transport.getWorldState());
    });

    const openMsBtn = document.createElement('button');
    openMsBtn.className = 'btn secondary';
    openMsBtn.textContent = '04 Milestones →';
    openMsBtn.addEventListener('click', () => {
      const st = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('milestones', st);
      this.toggleCraftModal(st);
    });

    const openManualBtn = document.createElement('button');
    openManualBtn.className = 'btn secondary';
    openManualBtn.textContent = '05 Field Manual [H] →';
    openManualBtn.addEventListener('click', () => {
      const st = this.transport.getWorldState();
      this.closeModals();
      this.setRunnerHubTab('manual', st);
      this.toggleCraftModal(st);
    });

    progRow.append(togglePopupsBtn, toggleGatingBtn, openMsBtn, openManualBtn);
    progSec.appendChild(progRow);
    this.devDirectorBody.appendChild(progSec);
  }

  // =========================================================================
  // GUIDED ONBOARDING, PERIODIC BRIEFING CARDS, MILESTONES & FIELD MANUAL
  // =========================================================================

  private updateTerminalProgressBadges(state: WorldState): void {
    const maxTier = getMaxUnlockedTier(state);
    this.hubMilestonesBadgeEl.textContent = state.progression.sandboxUnlockAll
      ? 'ALL'
      : isOnboardingComplete(state)
        ? `T${maxTier}`
        : `T0`;

    const tut = state.progression.tutorial;
    const unread = tut?.unreadCardIds?.length ?? 0;
    const seen = state.progression.sandboxUnlockAll ? TUTORIAL_CARDS.length : tut?.seenCardIds?.length ?? 0;
    this.hubManualBadgeEl.textContent = unread > 0 ? `${unread} NEW` : `${seen}/${TUTORIAL_CARDS.length}`;
    this.fieldManualUnreadEl.textContent = String(unread);
    this.fieldManualUnreadEl.classList.toggle('hidden', unread === 0);
    this.fieldManualBtnEl.classList.toggle('has-unread', unread > 0);

    // Live War Room tab badge: active friendly army count + armed silos
    const friendlyUnits = Object.values(state.enemies).filter((u) => getUnitTeam(u) === 'player').length;
    const readySilos = getActiveMissileSilos(state, 'player').filter((s) => s.ready).length;
    const airborne = (state.strategicMissiles?.length ?? 0) + (state.artilleryShells?.length ?? 0);
    this.hubWarBadgeEl.textContent =
      airborne > 0
        ? `⚡ ${airborne}`
        : readySilos > 0
          ? `${friendlyUnits} • 🚀${readySilos}`
          : String(friendlyUnits);
  }

  /** Adapts KB/M key hints inside guide text & objective tasks into Xbox Controller prompts when using a gamepad. */
  private adaptPromptText(text: string): string {
    if (this.inputMode !== 'gamepad') return text;
    return text
      .replace(/\[V\]/g, '[R3]')
      .replace(/\[Q\]/g, '[View]')
      .replace(/\[Tab\]/g, '[Menu]')
      .replace(/\[H\]/g, '[D-Up]')
      .replace(/\[E\]/g, '[Y]')
      .replace(/\[7\]/g, '[LB/RB]')
      .replace(/\[F\]\s*\/\s*Hold\s*\[?X\]?/gi, '[D-Dn / Hold LT]')
      .replace(/\[F\]/g, '[D-Dn]')
      .replace(/\[R\]/g, '[X]')
      .replace(/\[C\]/g, '[Menu → Directory]')
      .replace(/\bLMB\b/g, 'RT')
      .replace(/\bRMB\b/g, 'X / RT')
      .replace(/\bShift\+Drag\b/gi, 'LS + A');
  }

  /** Renders either a KB/M `<kbd>` or an authentic colored Xbox controller badge for Explanation Card hotkey pills. */
  private formatGuideKeyBadge(kbmKey: string): string {
    if (this.inputMode !== 'gamepad') {
      return `<kbd>${kbmKey}</kbd>`;
    }
    const map: Record<string, string> = {
      WASD: '<span class="xb-shoulder">LS</span>',
      V: '<span class="xb-shoulder">R3</span>',
      Q: '<span class="xb-shoulder">View</span>',
      Tab: '<span class="xb-shoulder">Menu</span>',
      H: '<span class="xb-shoulder">D-Up</span>',
      E: '<span class="xb-btn xb-y">Y</span>',
      '7': '<span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span>',
      R: '<span class="xb-btn xb-x">X</span>',
      C: '<span class="xb-shoulder">Menu</span>',
      F: '<span class="xb-shoulder">D-Dn</span>',
      'Hold X': '<span class="xb-shoulder">Hold LT</span>',
      '1-8': '<span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span>',
      'F6 / F9': '<span class="xb-shoulder">Menu → 03</span>',
      'Shift+Drag': '<span class="xb-shoulder">LS</span>+<span class="xb-btn xb-a">A</span>',
      RMB: '<span class="xb-btn xb-x">X</span>',
      '2× Space': '2× <span class="xb-btn xb-a">A</span>',
    };
    return map[kbmKey] ?? `<span class="xb-shoulder">${kbmKey}</span>`;
  }

  /** Keeps static HUD guide/briefing buttons synchronized between KB/M and Xbox Controller prompts. */
  private syncGuideInputLabels(): void {
    const isGp = this.inputMode === 'gamepad';
    const guideTextNode = this.fieldManualBtnEl.firstChild;
    if (guideTextNode && guideTextNode.nodeType === Node.TEXT_NODE) {
      guideTextNode.textContent = isGp ? '📘 GUIDE [D-UP] ' : '📘 GUIDE [H] ';
    }
    this.fieldManualBtnEl.title = isGp
      ? 'Guided Briefings & Field Manual [D-Up]'
      : 'Guided Briefings & Field Manual [H]';

    const toastOpen = document.getElementById('briefing-toast-open');
    const toastDismiss = document.getElementById('briefing-toast-dismiss');
    if (toastOpen) toastOpen.textContent = isGp ? 'OPEN CARD [D-UP]' : 'OPEN CARD [H]';
    if (toastDismiss) toastDismiss.textContent = isGp ? 'HOLD D-UP' : 'DISMISS';

    const modalManual = document.getElementById('briefing-modal-open-manual');
    const modalAck = document.getElementById('briefing-modal-ack');
    if (modalManual) {
      modalManual.textContent = isGp
        ? '[Y] All Guides & Matchups [05 FIELD MANUAL]'
        : '📘 All Guides & Matchups [05 FIELD MANUAL]';
    }
    if (modalAck) {
      modalAck.textContent = isGp ? '[B] Got It — Continue' : '✓ Got It — Continue [Esc]';
    }
  }

  public isBriefingModalOpen(): boolean {
    return this.briefingOpenCardId !== null;
  }

  public hasActiveBriefingToast(): boolean {
    return this.activeToastCardId !== null && !this.briefingToastEl.classList.contains('hidden');
  }

  public dismissActiveBriefingToast(): boolean {
    if (!this.activeToastCardId) return false;
    this.transport.sendCommand({
      type: 'ACK_TUTORIAL_CARD',
      playerId: this.transport.localPlayerId,
      cardId: this.activeToastCardId,
      markRead: false,
    });
    this.activeToastCardId = null;
    this.briefingToastEl.classList.add('hidden');
    this.lastBriefingSig = '';
    this.showToast('Briefing archived to 05 FIELD MANUAL [D-Up]');
    return true;
  }

  /** Marks active Briefing Spotlight Card read & closes cleanly (used by Xbox [B] and KB/M [Esc]). */
  public acknowledgeAndCloseBriefing(): void {
    if (this.briefingOpenCardId) {
      this.transport.sendCommand({
        type: 'ACK_TUTORIAL_CARD',
        playerId: this.transport.localPlayerId,
        cardId: this.briefingOpenCardId,
        markRead: true,
      });
    }
    this.closeModals();
  }

  /**
   * Xbox Controller shortcuts inside Briefing Spotlight Modal, 04 MILESTONES, and 05 FIELD MANUAL.
   * Returns true if a button press was handled so it doesn't fall through.
   */
  public handleGamepadModalShortcuts(gp: GamepadFrameState, state: WorldState): boolean {
    // 1. Briefing Spotlight Modal: [Y] jumps to 05 FIELD MANUAL
    if (this.briefingOpenCardId !== null) {
      if (gp.inspectPressed) {
        const curCard = this.briefingOpenCardId;
        this.selectedManualCardId = curCard;
        this.transport.sendCommand({
          type: 'ACK_TUTORIAL_CARD',
          playerId: this.transport.localPlayerId,
          cardId: curCard,
          markRead: true,
        });
        this.closeModals();
        this.setRunnerHubTab('manual', state);
        this.toggleCraftModal(state);
        return true;
      }
      return false;
    }

    // 1b. 02 TACTICAL MAP or 03 WAR ROOM: [R3] launches live SAT-07 Orbital Recon Satellite View; [X] in War Room cycles sub-views
    if (this.craftOpen && this.activeHubTab === 'war' && gp.rotatePressed) {
      const order: Array<'fire' | 'army' | 'defense'> = ['fire', 'army', 'defense'];
      this.warSubTab = order[(order.indexOf(this.warSubTab) + 1) % order.length];
      this.warArmedMissileKey = null;
      this.lastWarRoomSig = '';
      this.renderWarRoom(state);
      return true;
    }
    if (this.craftOpen && (this.activeHubTab === 'map' || this.activeHubTab === 'war') && gp.scanPressed) {
      if (this.activeHubTab === 'map') {
        this.requestOpenSatelliteView(state, this.mapRenderer.centerX, this.mapRenderer.centerZ, {
          altitude: 120,
          initialMode: this.mapRenderer.artilleryTargetMode
            ? 'artillery'
            : this.mapRenderer.missileTargetMode
              ? 'missile'
              : 'scout',
        });
      } else {
        const core = this.getPriorityUescTargets(state).find((t) => t.priority >= 100);
        this.requestOpenSatelliteView(
          state,
          core ? core.x : UESC_BASE_CENTER_X,
          core ? core.z : UESC_BASE_CENTER_Z,
          { altitude: 150, initialMode: 'scout' }
        );
      }
      return true;
    }

    // 2. 05 FIELD MANUAL: [X] cycles Category Filters, [Y] toggles Pop-Ups ON/OFF
    if (this.craftOpen && this.activeHubTab === 'manual') {
      if (gp.rotatePressed) {
        const idx = TUTORIAL_CARD_CATEGORIES.findIndex((c) => c.id === this.manualCategory);
        const next = TUTORIAL_CARD_CATEGORIES[(idx + 1) % TUTORIAL_CARD_CATEGORIES.length];
        this.manualCategory = next.id;
        this.renderFieldManualHub(state);
        return true;
      }
      if (gp.inspectPressed) {
        const cur = state.progression.tutorial?.popupsEnabled ?? !state.progression.sandboxUnlockAll;
        const res = this.transport.sendCommand({
          type: 'SET_TUTORIAL_POPUPS',
          playerId: this.transport.localPlayerId,
          enabled: !cur,
        });
        if (res.message) this.showToast(res.message);
        this.lastObjectiveSig = '';
        this.lastBriefingSig = '';
        this.renderFieldManualHub(this.transport.getWorldState());
        return true;
      }
      return false;
    }

    // 3. 04 MILESTONES: [X] Pins/Unpins selected milestone, [Y] Launches/Completes selected milestone (or Skips Tier 0)
    if (this.craftOpen && this.activeHubTab === 'milestones' && this.selectedMilestoneId) {
      const sel = HUB_MILESTONES_BY_ID[this.selectedMilestoneId];
      if (!sel) return false;
      const done = state.progression.unlockedMilestones.includes(sel.id);
      if (gp.rotatePressed && sel.tier > 0 && !done) {
        const isPinned = state.progression.activeMilestoneId === sel.id;
        const res = this.transport.sendCommand({
          type: 'SELECT_MILESTONE',
          playerId: this.transport.localPlayerId,
          milestoneId: isPinned ? null : sel.id,
        });
        if (res.message) this.showToast(res.message);
        this.lastObjectiveSig = '';
        this.renderMilestonesHub(this.transport.getWorldState());
        return true;
      }
      if (gp.inspectPressed && !done) {
        if (sel.tier === 0 && !isOnboardingComplete(state)) {
          const res = this.transport.sendCommand({
            type: 'SKIP_ONBOARDING',
            playerId: this.transport.localPlayerId,
          });
          if (res.message) this.showToast(res.message);
          this.lastObjectiveSig = '';
          this.renderMilestonesHub(this.transport.getWorldState());
          return true;
        }
        if (sel.tier > 0) {
          const res = this.transport.sendCommand({
            type: 'COMPLETE_MILESTONE',
            playerId: this.transport.localPlayerId,
            milestoneId: sel.id,
          });
          if (res.message) this.showToast(res.message);
          this.lastObjectiveSig = '';
          this.lastBriefingSig = '';
          this.renderMilestonesHub(this.transport.getWorldState());
          return true;
        }
      }
    }

    return false;
  }

  private updateGuidanceHud(state: WorldState): void {
    this.updateTerminalProgressBadges(state);
    const tut = state.progression.tutorial;
    const popupsOn = tut?.popupsEnabled ?? !state.progression.sandboxUnlockAll;

    // 1. Pinned Top-Right Objective Tracker
    if (!popupsOn) {
      this.objectiveTrackerEl.classList.add('hidden');
      this.briefingToastEl.classList.add('hidden');
      this.activeToastCardId = null;
      return;
    }

    this.objectiveTrackerEl.classList.remove('hidden');
    const onboardDone = isOnboardingComplete(state);
    this.objSkipBtnEl.classList.toggle('hidden', onboardDone || state.progression.sandboxUnlockAll);

    if (!onboardDone) {
      const stepIdx = Math.max(0, Math.min(TIER0_STEPS.length - 1, tut?.onboardingStepIndex ?? 0));
      const step = TIER0_STEPS[stepIdx];
      const tasks = step.evaluate(state, this.transport.localPlayerId);
      const sig = `t0|${this.inputMode}|${step.id}|${tasks.map((t) => `${t.done ? 1 : 0}:${t.progress ?? ''}`).join(',')}`;
      if (sig !== this.lastObjectiveSig) {
        this.lastObjectiveSig = sig;
        this.objHeadTitleEl.textContent = `// TIER 0 • STEP ${step.stepNum}/${TIER0_STEPS.length}`;
        const rowsHtml = tasks
          .map(
            (t) => `
              <div class="obj-task-row${t.done ? ' done' : ''}">
                <span>${t.done ? '✓' : '○'} ${this.adaptPromptText(t.label)}</span>
                ${t.progress ? `<span class="obj-task-prog">${t.progress}</span>` : ''}
              </div>
            `
          )
          .join('');
        this.objBodyEl.innerHTML = `
          <div class="obj-step-name">${step.title}</div>
          <div class="obj-step-hint">${this.adaptPromptText(step.hint)}</div>
          <div class="obj-task-list">${rowsHtml}</div>
        `;
      }
    } else {
      const activeId = state.progression.activeMilestoneId;
      const activeDef = activeId ? HUB_MILESTONES_BY_ID[activeId] : null;
      const player = state.players[this.transport.localPlayerId];
      const phaseDef = ORBITAL_DCON_PHASES.find((ph) => ph.phase === state.progression.orbitalPhase);
      const war = state.warState;
      const graceLeft = war && war.elapsedSec < war.gracePeriodSec ? Math.ceil((war.gracePeriodSec - war.elapsedSec) / 60) : 0;
      const activeSig = `t1|${this.inputMode}|${activeDef?.id ?? 'none'}|${(activeDef?.costs ?? [])
        .map((c) => `${(state.progression.milestoneSubmitted?.[c.item] ?? 0) + (player?.inventory[c.item] ?? 0)}`)
        .join(',')}|P${state.progression.orbitalPhase}|G${graceLeft}|C${Math.ceil(state.progression.milestoneCooldownSec ?? 0)}`;
      if (activeSig !== this.lastObjectiveSig) {
        this.lastObjectiveSig = activeSig;
        this.objHeadTitleEl.textContent = activeDef
          ? `// MILESTONE ${activeDef.code}`
          : `// ORBITAL ${phaseDef?.code ?? 'CHARTER'}`;

        let rowsHtml = '';
        if (activeDef && !state.progression.unlockedMilestones.includes(activeDef.id)) {
          rowsHtml = `
            <div class="obj-step-name">${activeDef.name}</div>
            <div class="obj-task-list">
              ${activeDef.costs
                .map((c) => {
                  const sub = state.progression.milestoneSubmitted?.[c.item] ?? 0;
                  const have = Math.min(c.amount, sub + (player?.inventory[c.item] ?? 0));
                  const ok = have >= c.amount;
                  return `<div class="obj-task-row${ok ? ' done' : ''}"><span>${ok ? '✓' : '○'} ${ITEMS[c.item]?.name ?? c.item}</span><span class="obj-task-prog">${have}/${c.amount}</span></div>`;
                })
                .join('')}
            </div>
          `;
        } else {
          rowsHtml = `
            <div class="obj-step-name">${phaseDef ? phaseDef.name : 'Tau Ceti Charter Complete!'}</div>
            <div class="obj-step-hint">${this.adaptPromptText(`Open [Tab] → 04 MILESTONES to pin your next Tier ${getMaxUnlockedTier(state)} upgrade.`)}</div>
          `;
        }

        const warLine = war?.uescDefeated
          ? '★ UESC NEUTRALIZED'
          : graceLeft > 0
            ? `🛡 GRACE: ${graceLeft}m`
            : `⚔ UESC T${war?.escalationTier ?? 1} (P${state.progression.orbitalPhase} CAP)`;

        const termKey = this.inputMode === 'gamepad' ? 'Menu' : 'Tab';
        this.objBodyEl.innerHTML = `
          ${rowsHtml}
          <div class="obj-phase-foot">
            <span><strong>${phaseDef?.code ?? 'DCON-DONE'}</strong> • Tier 0–${getMaxUnlockedTier(state)}</span>
            <span>${warLine}</span>
          </div>
          <button id="obj-open-ms-inline" class="btn secondary obj-open-milestones-btn" type="button">04 Milestones [${termKey}]</button>
        `;
        this.objBodyEl.querySelector('#obj-open-ms-inline')?.addEventListener('click', () => {
          const st = this.transport.getWorldState();
          this.setRunnerHubTab('milestones', st);
          if (!this.craftOpen) this.toggleCraftModal(st);
        });
      }
    }

    // 2. Slide-In Non-Blocking Briefing Pop-Up (with Combat-Safe Auto-Defer!)
    const queued = tut?.queuedCardIds ?? [];
    const nextCardId = queued[0] ?? null;
    if (!nextCardId || !TUTORIAL_CARDS_BY_ID[nextCardId]) {
      this.briefingToastEl.classList.add('hidden');
      this.activeToastCardId = null;
      return;
    }

    const card = TUTORIAL_CARDS_BY_ID[nextCardId];
    const player = state.players[this.transport.localPlayerId];
    const inCombat = Boolean(player && state.tick - player.lastDamagedTick < 140);

    // On a fresh Survival start (tick <= 80), open the welcome card cleanly once as a spotlight if no modal is open
    if (
      card.autoSpotlightOnStart &&
      !this.startSpotlightShown &&
      !state.progression.sandboxUnlockAll &&
      state.tick <= 80 &&
      !this.isAnyModalOpen() &&
      !inCombat
    ) {
      this.startSpotlightShown = true;
      this.openBriefingModal(card.id, state);
      return;
    }

    const toastSig = `${this.inputMode}|${card.id}|${inCombat ? 1 : 0}|${this.isAnyModalOpen() ? 1 : 0}`;
    if (toastSig !== this.lastBriefingSig) {
      this.lastBriefingSig = toastSig;
      this.activeToastCardId = card.id;
      this.briefingToastStripeEl.style.background = card.accentColor;
      this.briefingToastCodeEl.style.background = card.accentColor;
      this.briefingToastCodeEl.textContent = card.code;
      this.briefingToastTagEl.textContent = inCombat ? 'BRIEFING DEFERRED (COMBAT)' : 'NEW EXPLANATION CARD';
      this.briefingToastTitleEl.textContent = card.title;
      this.briefingToastSummaryEl.textContent = this.adaptPromptText(card.toastSummary);
      this.briefingToastEl.classList.toggle('combat-deferred', inCombat);
      this.briefingToastEl.classList.toggle('hidden', this.isAnyModalOpen());
    }
  }

  /** Triggered by `[H]` or clicking top-bar Guide button: opens active Briefing Card or 05 FIELD MANUAL. */
  public openGuideOrManual(state: WorldState): void {
    if (this.briefingOpenCardId !== null) {
      this.transport.sendCommand({
        type: 'ACK_TUTORIAL_CARD',
        playerId: this.transport.localPlayerId,
        cardId: this.briefingOpenCardId,
        markRead: true,
      });
      this.closeModals();
      return;
    }
    const queuedId = state.progression.tutorial?.queuedCardIds?.[0];
    if (queuedId && TUTORIAL_CARDS_BY_ID[queuedId]) {
      this.openBriefingModal(queuedId, state);
      return;
    }
    if (this.craftOpen && this.activeHubTab === 'manual') {
      this.closeModals();
      return;
    }
    this.setRunnerHubTab('manual', state);
    if (!this.craftOpen) {
      this.toggleCraftModal(state);
    }
  }

  public openBriefingModal(cardId: string, state: WorldState): void {
    const card = TUTORIAL_CARDS_BY_ID[cardId];
    if (!card) return;
    this.inspectedTile = null;
    this.buildOpen = false;
    this.craftOpen = false;
    this.directoryOpen = false;
    this.devDirectorOpen = false;
    this.inspectorModal.classList.add('hidden');
    this.buildModal.classList.add('hidden');
    this.craftModal.classList.add('hidden');
    this.directoryModal.classList.add('hidden');
    this.devDirectorModal.classList.add('hidden');
    this.briefingToastEl.classList.add('hidden');

    this.briefingOpenCardId = card.id;
    this.selectedManualCardId = card.id;
    this.briefingModalStripeEl.style.background = card.accentColor;
    this.briefingModalCodeEl.style.background = card.accentColor;
    this.briefingModalCodeEl.textContent = card.code;
    this.briefingModalTitleEl.textContent = card.title;
    this.briefingModalSubtitleEl.textContent = card.subtitle;
    this.briefingModalBodyEl.innerHTML = '';
    this.briefingModalBodyEl.appendChild(this.buildBriefingCardDom(card, state, true));
    this.briefingModal.classList.remove('hidden');
    this.renderControlsHelp();
    this.onModalChange(true);
    this.applyModalFocus();
  }

  private buildBriefingCardDom(card: TutorialCardDef, state: WorldState, insideSpotlight: boolean): HTMLElement {
    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '12px';

    // 1. Visual 3-Step Grid
    const stepsGrid = document.createElement('div');
    stepsGrid.className = 'briefing-steps-grid';
    for (const s of card.steps) {
      const box = document.createElement('div');
      box.className = 'briefing-step-box';
      box.style.borderTopColor = card.accentColor;
      box.innerHTML = `
        <div class="briefing-step-badge">STEP ${s.badge}</div>
        <div class="briefing-step-head">${this.adaptPromptText(s.heading)}</div>
        <div class="briefing-step-body">${this.adaptPromptText(s.body)}</div>
      `;
      stepsGrid.appendChild(box);
    }
    wrap.appendChild(stepsGrid);

    // 2. Explicit Hotkeys Strip (dynamically switches between KB/M <kbd> and Xbox buttons!)
    if (card.hotkeys.length > 0) {
      const hkRow = document.createElement('div');
      hkRow.className = 'briefing-hotkeys-row';
      hkRow.innerHTML = card.hotkeys
        .map((hk) => `<span class="briefing-hotkey-pill">${this.formatGuideKeyBadge(hk.key)}<span>${hk.label}</span></span>`)
        .join('');
      wrap.appendChild(hkRow);
    }

    // 3. Related Buildings Quick-Equip Strip
    if (card.relatedBuildings && card.relatedBuildings.length > 0) {
      const label = document.createElement('div');
      label.className = 'section-label';
      label.textContent =
        this.inputMode === 'gamepad'
          ? 'KEY UNITS & BLUEPRINTS (PRESS A / RT TO EQUIP)'
          : 'KEY UNITS & BLUEPRINTS (CLICK TO EQUIP)';
      wrap.appendChild(label);

      const relGrid = document.createElement('div');
      relGrid.className = 'briefing-related-grid';
      for (const bType of card.relatedBuildings) {
        const def = BUILDINGS[bType];
        if (!def) continue;
        const unlocked = isBuildingUnlocked(state, bType);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `briefing-bld-chip${unlocked ? '' : ' locked'}`;
        chip.innerHTML = `
          <div class="briefing-bld-thumb-wrap">
            <img src="${this.getBuildingThumbnail(bType)}" alt="${def.name}" />
            <span class="briefing-bld-code-tag">${def.code}</span>
          </div>
          <div class="briefing-bld-meta">
            <div class="briefing-bld-name">${unlocked ? '' : '🔒 '}${def.name}</div>
            <div class="briefing-bld-spec">${def.specs.split('•').slice(0, 2).join('•').trim()}</div>
          </div>
        `;
        if (unlocked) {
          chip.addEventListener('click', () => {
            if (insideSpotlight && this.briefingOpenCardId) {
              this.transport.sendCommand({
                type: 'ACK_TUTORIAL_CARD',
                playerId: this.transport.localPlayerId,
                cardId: this.briefingOpenCardId,
                markRead: true,
              });
            }
            this.onSelectTool(bType);
            this.closeModals();
            this.showToast(`Equipped ${def.name}`);
          });
        }
        relGrid.appendChild(chip);
      }
      wrap.appendChild(relGrid);
    }

    // 4. Pro-Tip Callout
    if (card.proTip) {
      const tip = document.createElement('div');
      tip.className = 'briefing-protip';
      tip.innerHTML = `<strong>PRO TIP //</strong> ${this.adaptPromptText(card.proTip)}`;
      wrap.appendChild(tip);
    }

    return wrap;
  }

  private renderMilestonesHub(state: WorldState): void {
    const allMilestones = getActiveHubMilestones();
    const maxTier = getMaxUnlockedTier(state);
    const completedPhases = getCompletedOrbitalPhaseCount(state);
    const cd = Math.ceil(state.progression.milestoneCooldownSec ?? 0);

    this.milestonesTierBadgeEl.textContent = state.progression.sandboxUnlockAll
      ? 'SANDBOX • ALL UNLOCKED'
      : `TIER 0–${maxTier} • PHASE ${state.progression.orbitalPhase}`;
    this.milestonesCooldownPillEl.classList.toggle('hidden', cd <= 0);
    this.milestonesCooldownPillEl.textContent = `FREIGHTER RETURN: ${cd}s`;
    this.milestonesToggleGatingBtn.classList.toggle('hidden', state.gameMode !== 'sandbox');
    this.milestonesToggleGatingBtn.textContent = state.progression.sandboxUnlockAll
      ? 'Test Survival Gating'
      : 'Restore Sandbox Unlock-All';

    // Pick a default selected milestone if none selected
    if (!this.selectedMilestoneId || !HUB_MILESTONES_BY_ID[this.selectedMilestoneId]) {
      this.selectedMilestoneId =
        state.progression.activeMilestoneId ??
        allMilestones.find((m) => isMilestoneAvailable(state, m.id))?.id ??
        allMilestones[0]?.id ??
        null;
    }

    const tierGroups: Array<{ label: string; tiers: number[]; reqPhase: number; gateText: string }> = [
      { label: 'TIER 0 // DROP-POD ONBOARDING (SEQUENTIAL)', tiers: [0], reqPhase: 0, gateText: isOnboardingComplete(state) ? '✓ COMPLETE' : 'IN PROGRESS' },
      { label: 'TIERS 1–2 // STARTER AUTOMATION & BASE DEFENSE', tiers: [1, 2], reqPhase: 0, gateText: isOnboardingComplete(state) ? 'OPEN' : 'LOCKED: TIER 0' },
      { label: 'TIERS 3–4 // THERMAL POWER, STEEL, MAGLEV & ARTILLERY', tiers: [3, 4], reqPhase: 1, gateText: completedPhases >= 1 ? 'OPEN (P1 ✓)' : 'GATE: DCON PHASE 1' },
      { label: 'TIERS 5–6 // PETRO-POLYMERS, IADS & ICBM SILOS', tiers: [5, 6], reqPhase: 2, gateText: completedPhases >= 2 ? 'OPEN (P2 ✓)' : 'GATE: DCON PHASE 2' },
      { label: 'TIERS 7–8 // CETINITE, CRYO-GASES & FISSION', tiers: [7, 8], reqPhase: 3, gateText: completedPhases >= 3 ? 'OPEN (P3 ✓)' : 'GATE: DCON PHASE 3' },
      { label: 'TIER 9 // ANOMALOUS COMPILER & JJARO ENDGAME', tiers: [9], reqPhase: 4, gateText: completedPhases >= 4 ? 'OPEN (P4 ✓)' : 'GATE: DCON PHASE 4' },
    ];

    this.milestonesTierListEl.innerHTML = '';
    for (const grp of tierGroups) {
      const items = allMilestones.filter((m) => grp.tiers.includes(m.tier));
      if (items.length === 0) continue;
      const unlockedGroup =
        state.progression.sandboxUnlockAll ||
        (grp.tiers[0] === 0 ? true : isOnboardingComplete(state) && completedPhases >= grp.reqPhase);

      const sec = document.createElement('div');
      sec.className = `ms-tier-group${unlockedGroup ? '' : ' locked'}`;
      sec.innerHTML = `
        <div class="ms-tier-head">
          <span>${grp.label}</span>
          <span class="ms-tier-gate${unlockedGroup ? '' : ' locked'}">${state.progression.sandboxUnlockAll ? 'SANDBOX OPEN' : grp.gateText}</span>
        </div>
      `;

      const grid = document.createElement('div');
      grid.className = 'ms-card-grid';
      for (const m of items) {
        const done = state.progression.unlockedMilestones.includes(m.id);
        const pinned = state.progression.activeMilestoneId === m.id;
        const selected = this.selectedMilestoneId === m.id;
        const avail = isMilestoneAvailable(state, m.id);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `ms-card${done ? ' completed' : ''}${pinned ? ' active-pin' : ''}${selected ? ' selected' : ''}`;
        card.innerHTML = `
          <div class="ms-card-top">
            <span class="ms-card-code">${m.code}</span>
            <span class="ms-card-status">${done ? '✓ DONE' : pinned ? '◎ PINNED' : avail ? 'READY' : 'LOCKED'}</span>
          </div>
          <div class="ms-card-name">${m.name}</div>
        `;
        card.addEventListener('click', () => {
          this.selectedMilestoneId = m.id;
          this.renderMilestonesHub(this.transport.getWorldState());
        });
        grid.appendChild(card);
      }
      sec.appendChild(grid);
      this.milestonesTierListEl.appendChild(sec);
    }

    // Render Right-Hand Selected Milestone Detail Panel
    this.milestoneDetailBodyEl.innerHTML = '';
    const sel = this.selectedMilestoneId ? HUB_MILESTONES_BY_ID[this.selectedMilestoneId] : null;
    if (!sel) {
      this.milestoneDetailTitleEl.textContent = '// SELECT A MILESTONE';
      this.milestoneDetailCodeEl.textContent = '--';
      return;
    }

    const done = state.progression.unlockedMilestones.includes(sel.id);
    const avail = isMilestoneAvailable(state, sel.id);
    const player = state.players[this.transport.localPlayerId];
    this.milestoneDetailTitleEl.textContent = `// ${sel.name.toUpperCase()}`;
    this.milestoneDetailCodeEl.textContent = `${sel.code} • T${sel.tier}`;

    const summary = document.createElement('p');
    summary.className = 'recipe-meta';
    summary.style.fontSize = '12.5px';
    summary.style.color = '#d6dde6';
    summary.textContent = sel.summary;
    this.milestoneDetailBodyEl.appendChild(summary);

    // Costs & Delivery Section
    if (sel.tier === 0) {
      const note = document.createElement('div');
      note.className = 'briefing-protip';
      note.innerHTML = done
        ? '<strong>COMPLETED //</strong> This Tier 0 hands-on onboarding step is complete.'
        : '<strong>HANDS-ON STEP //</strong> Complete the live checklist in your top-right Objective Tracker to unlock automatically (or click Skip Onboarding).';
      this.milestoneDetailBodyEl.appendChild(note);
      if (!done && !isOnboardingComplete(state)) {
        const skipBtn = document.createElement('button');
        skipBtn.className = 'btn secondary';
        skipBtn.textContent = 'Skip Tier 0 Onboarding (Unlock Tiers 1–2 Immediately)';
        skipBtn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'SKIP_ONBOARDING',
            playerId: this.transport.localPlayerId,
          });
          if (res.message) this.showToast(res.message);
          this.lastObjectiveSig = '';
          this.renderMilestonesHub(this.transport.getWorldState());
        });
        this.milestoneDetailBodyEl.appendChild(skipBtn);
      }
    } else {
      const costHead = document.createElement('div');
      costHead.className = 'section-label';
      costHead.textContent = 'DELIVERY REQUIREMENTS';
      this.milestoneDetailBodyEl.appendChild(costHead);

      const submittedMap = state.progression.activeMilestoneId === sel.id ? state.progression.milestoneSubmitted ?? {} : {};
      const costList = document.createElement('div');
      costList.className = 'ms-cost-list';
      let canCompleteNow = !done && (avail || state.progression.sandboxUnlockAll) && cd <= 0;

      for (const cost of sel.costs) {
        const sub = submittedMap[cost.item] ?? 0;
        const inv = player?.inventory[cost.item] ?? 0;
        const rem = Math.max(0, cost.amount - sub);
        if (rem > inv) canCompleteNow = false;

        const row = document.createElement('div');
        row.className = 'ms-cost-row';
        row.innerHTML = `
          <div class="ms-cost-left">
            <div class="ms-cost-icon-wrap">
              <img src="${getItemIcon(cost.item)}" alt="${ITEMS[cost.item]?.name ?? cost.item}" />
            </div>
            <div>
              <div style="font-size:12.5px;font-weight:700;color:#eceff2">${ITEMS[cost.item]?.name ?? cost.item}</div>
              <div style="font-family:Consolas,monospace;font-size:10.5px;color:#9aa4ae">In Inventory: ${inv}</div>
            </div>
          </div>
          <span class="ms-cost-prog">${done ? `${cost.amount}/${cost.amount} ✓` : `${sub}/${cost.amount}`}</span>
        `;

        if (!done && (avail || state.progression.sandboxUnlockAll) && rem > 0 && inv > 0) {
          const loadBtn = document.createElement('button');
          loadBtn.className = 'btn secondary btn-compact';
          loadBtn.textContent = `Load ${Math.min(rem, inv)}`;
          loadBtn.addEventListener('click', () => {
            const res = this.transport.sendCommand({
              type: 'SUBMIT_MILESTONE_PART',
              playerId: this.transport.localPlayerId,
              milestoneId: sel.id,
              itemId: cost.item,
              amount: Math.min(rem, inv),
            });
            if (res.message) this.showToast(res.message);
            this.lastObjectiveSig = '';
            this.renderMilestonesHub(this.transport.getWorldState());
          });
          row.appendChild(loadBtn);
        }
        costList.appendChild(row);
      }
      this.milestoneDetailBodyEl.appendChild(costList);

      // Action buttons: Pin to HUD + Launch/Complete Milestone
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';

      if (!done && (avail || state.progression.sandboxUnlockAll)) {
        const isPinned = state.progression.activeMilestoneId === sel.id;
        const pinBtn = document.createElement('button');
        pinBtn.className = 'btn secondary';
        pinBtn.textContent = isPinned ? '◎ Pinned to HUD' : 'Pin to HUD Tracker';
        pinBtn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'SELECT_MILESTONE',
            playerId: this.transport.localPlayerId,
            milestoneId: isPinned ? null : sel.id,
          });
          if (res.message) this.showToast(res.message);
          this.lastObjectiveSig = '';
          this.renderMilestonesHub(this.transport.getWorldState());
        });
        actions.appendChild(pinBtn);

        const completeBtn = document.createElement('button');
        completeBtn.className = 'btn primary';
        completeBtn.style.flex = '1';
        completeBtn.disabled = !canCompleteNow;
        completeBtn.textContent =
          cd > 0 && !state.progression.sandboxUnlockAll
            ? `Freighter Returning (${cd}s)...`
            : canCompleteNow
              ? `🚀 Launch & Unlock ${sel.code}`
              : 'Collect Required Parts';
        completeBtn.addEventListener('click', () => {
          const res = this.transport.sendCommand({
            type: 'COMPLETE_MILESTONE',
            playerId: this.transport.localPlayerId,
            milestoneId: sel.id,
          });
          if (res.message) this.showToast(res.message);
          this.lastObjectiveSig = '';
          this.lastBriefingSig = '';
          this.renderMilestonesHub(this.transport.getWorldState());
        });
        actions.appendChild(completeBtn);
      }
      this.milestoneDetailBodyEl.appendChild(actions);
    }

    // Unlocks Preview: Buildings
    if (sel.unlocksBuildings.length > 0) {
      const bHead = document.createElement('div');
      bHead.className = 'section-label';
      bHead.textContent = `UNLOCKS ${sel.unlocksBuildings.length} BUILDING BLUEPRINT(S)`;
      this.milestoneDetailBodyEl.appendChild(bHead);

      const bGrid = document.createElement('div');
      bGrid.className = 'briefing-related-grid';
      for (const bType of sel.unlocksBuildings) {
        const def = BUILDINGS[bType];
        if (!def) continue;
        const chip = document.createElement('div');
        chip.className = 'briefing-bld-chip';
        chip.style.cursor = 'default';
        chip.innerHTML = `
          <div class="briefing-bld-thumb-wrap">
            <img src="${this.getBuildingThumbnail(bType)}" alt="${def.name}" />
            <span class="briefing-bld-code-tag">${def.code}</span>
          </div>
          <div class="briefing-bld-meta">
            <div class="briefing-bld-name">${def.name}</div>
            <div class="briefing-bld-spec">${def.category.toUpperCase()} • ${def.specs.split('•')[0].trim()}</div>
          </div>
        `;
        bGrid.appendChild(chip);
      }
      this.milestoneDetailBodyEl.appendChild(bGrid);
    }

    // Unlocks Preview: Special System / Capability Upgrades (e.g. SAT-07 Orbital Recon Satellite)
    if (sel.unlocksCapabilities && sel.unlocksCapabilities.length > 0) {
      const cHead = document.createElement('div');
      cHead.className = 'section-label';
      cHead.textContent = `UNLOCKS ${sel.unlocksCapabilities.length} TACTICAL SYSTEM UPGRADE(S)`;
      this.milestoneDetailBodyEl.appendChild(cHead);

      const cBox = document.createElement('div');
      cBox.style.display = 'flex';
      cBox.style.flexDirection = 'column';
      cBox.style.gap = '6px';
      cBox.style.marginBottom = '10px';
      for (const cap of sel.unlocksCapabilities) {
        const row = document.createElement('div');
        row.className = 'briefing-protip';
        row.style.margin = '0';
        row.style.borderLeft = '3px solid #15d4b6';
        row.innerHTML = `<strong style="color:#7bf4e2">🛰 UPGRADE //</strong> ${cap}`;
        cBox.appendChild(row);
      }
      this.milestoneDetailBodyEl.appendChild(cBox);
    }

    // Unlocks Preview: Recipes
    const tagSet = new Set<string>([sel.id, ...(sel.grantsRecipeTags ?? [])]);
    const idSet = new Set<string>(sel.grantsRecipeIds ?? []);
    const unlockedRecipes = RECIPES.filter(
      (r) => (r.unlockMilestoneId && tagSet.has(r.unlockMilestoneId)) || idSet.has(r.id)
    );
    if (unlockedRecipes.length > 0) {
      const rHead = document.createElement('div');
      rHead.className = 'section-label';
      rHead.textContent = `UNLOCKS ${unlockedRecipes.length} PRODUCTION RECIPE(S)`;
      this.milestoneDetailBodyEl.appendChild(rHead);

      const rGrid = document.createElement('div');
      rGrid.className = 'ms-recipe-grid';
      rGrid.innerHTML = unlockedRecipes
        .slice(0, 14)
        .map(
          (r) =>
            `<div class="ms-recipe-chip" title="${r.name}"><div class="ms-recipe-icon-wrap"><img src="${getItemIcon(r.output.item)}" alt="${r.name}" /></div><span class="ms-recipe-name">${r.name}</span></div>`
        )
        .join('');
      if (unlockedRecipes.length > 14) {
        rGrid.innerHTML += `<span class="badge">+${unlockedRecipes.length - 14} more</span>`;
      }
      this.milestoneDetailBodyEl.appendChild(rGrid);
    }

    // Link to associated Explanation Card if present
    if (sel.guideCardId && TUTORIAL_CARDS_BY_ID[sel.guideCardId]) {
      const guideCard = TUTORIAL_CARDS_BY_ID[sel.guideCardId];
      const guideBtn = document.createElement('button');
      guideBtn.className = 'btn secondary';
      guideBtn.textContent = `📘 Read Guide: ${guideCard.code} ${guideCard.title}`;
      guideBtn.addEventListener('click', () => {
        this.openBriefingModal(guideCard.id, this.transport.getWorldState());
      });
      this.milestoneDetailBodyEl.appendChild(guideBtn);
    }
  }

  private renderFieldManualHub(state: WorldState): void {
    const tut = state.progression.tutorial;
    const seenIds = new Set(tut?.seenCardIds ?? []);
    const unreadIds = new Set(tut?.unreadCardIds ?? []);
    const popupsOn = tut?.popupsEnabled ?? !state.progression.sandboxUnlockAll;
    const allUnlocked = state.progression.sandboxUnlockAll;

    this.manualTogglePopupsBtn.textContent = popupsOn ? 'Pop-Ups: ON' : 'Pop-Ups: OFF';
    this.manualUnlockedBadgeEl.textContent = allUnlocked
      ? `${TUTORIAL_CARDS.length} / ${TUTORIAL_CARDS.length}`
      : `${seenIds.size} / ${TUTORIAL_CARDS.length}`;

    // Category tabs
    this.manualCatTabsEl.innerHTML = '';
    for (const cat of TUTORIAL_CARD_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-tab${this.manualCategory === cat.id ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.manualCategory = cat.id;
        this.renderFieldManualHub(this.transport.getWorldState());
      });
      this.manualCatTabsEl.appendChild(btn);
    }

    // Filtered card list
    const filteredCards = TUTORIAL_CARDS.filter(
      (c) => this.manualCategory === 'all' || c.category === this.manualCategory
    );
    this.manualCardListEl.innerHTML = '';

    for (const card of filteredCards) {
      const unlocked = allUnlocked || seenIds.has(card.id);
      const isUnread = unreadIds.has(card.id);
      const isSel = this.selectedManualCardId === card.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `manual-list-item${isSel ? ' selected' : ''}${unlocked ? '' : ' locked'}`;
      btn.style.borderLeftColor = unlocked ? card.accentColor : '#475569';
      btn.innerHTML = `
        <div class="manual-item-top">
          <span style="color:${unlocked ? card.accentColor : '#64748b'};font-weight:900">${card.code}</span>
          <span style="color:${isUnread ? '#b8e617' : '#9aa4ae'}">${isUnread ? '● NEW' : unlocked ? 'UNLOCKED' : '🔒 UNLOCK VIA PLAY'}</span>
        </div>
        <div class="manual-item-title">${card.title}</div>
        <div class="manual-item-sub">${card.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        this.selectedManualCardId = card.id;
        if (isUnread) {
          this.transport.sendCommand({
            type: 'ACK_TUTORIAL_CARD',
            playerId: this.transport.localPlayerId,
            cardId: card.id,
            markRead: true,
          });
        }
        this.renderFieldManualHub(this.transport.getWorldState());
      });
      this.manualCardListEl.appendChild(btn);
    }

    // Right preview pane: selected Explanation Card + Warfare Matchups
    const selCard = TUTORIAL_CARDS_BY_ID[this.selectedManualCardId] ?? TUTORIAL_CARDS[0];
    this.manualPreviewTitleEl.textContent = `// ${selCard.title.toUpperCase()}`;
    this.manualPreviewCodeEl.textContent = selCard.code;
    this.manualPreviewBodyEl.innerHTML = '';
    this.manualPreviewBodyEl.appendChild(this.buildBriefingCardDom(selCard, state, false));

    // Append concise War-Effort Unit & Defense Matchup Reference Cards
    const muHead = document.createElement('div');
    muHead.className = 'section-label';
    muHead.style.marginTop = '8px';
    muHead.textContent = 'WAR-EFFORT UNIT & DEFENSE MATCHUP CODEX';
    this.manualPreviewBodyEl.appendChild(muHead);

    for (const mu of COMBAT_MATCHUP_CARDS) {
      const mEl = document.createElement('div');
      mEl.className = 'matchup-card';
      mEl.style.borderLeftColor = mu.accentColor;
      mEl.innerHTML = `
        <div class="matchup-head">
          <span>${mu.code} // ${mu.name}</span>
          <span style="font-family:Consolas,monospace;font-size:10px;color:${mu.accentColor}">${mu.role}</span>
        </div>
        <div class="matchup-row"><strong>STRENGTH:</strong> ${mu.strengths}</div>
        <div class="matchup-row"><strong>COUNTERS:</strong> ${mu.counteredBy}</div>
        <div class="matchup-row"><strong>TACTIC:</strong> ${mu.tacticalNote}</div>
      `;
      this.manualPreviewBodyEl.appendChild(mEl);
    }
  }
}
