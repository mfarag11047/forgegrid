import { getBuildingMaxHp } from './combatUnits';
import { createDefaultPlayerEquipment } from './equipment';
import { GameMode, SPIKE_GUN_MAX_AMMO, tileKey, WorldState } from './types';
import { normalizeWarState } from './uescCommander';
import { getWorldOreNodes } from './worldGen';
import { FOG_GRID_SIZE, MAP_HALF_SPAN, WorldMapSnapshot, WorldMapTracker } from './worldMap';

/**
 * Headless Save-State Serialization, Validation & Forward-Migration Engine.
 * Strictly zero Three.js or DOM imports so saves can be tested and migrated headlessly.
 */

export const SAVE_STATE_FORMAT = 'forgegrid_save' as const;
export const CURRENT_SAVE_VERSION = 3;

export type AppChannel = 'dev' | 'stable';

export interface SaveSlotMeta {
  id: string;
  name: string;
  channel: AppChannel;
  gameMode: GameMode;
  saveVersion: number;
  savedAtIso: string;
  playtimeSec: number;
  tick: number;
  orbitalPhase: 1 | 2 | 3 | 4 | 5;
  buildingCount: number;
  structureCount: number;
  exploredPct: number;
  buildCommit: string;
  isAutoSave?: boolean;
  isQuickSave?: boolean;
}

export interface SavePlayerViewMeta {
  activeHandItem?: string;
}

export interface SaveStateEnvelope {
  format: typeof SAVE_STATE_FORMAT;
  saveVersion: number;
  meta: SaveSlotMeta;
  worldState: WorldState;
  mapState: WorldMapSnapshot;
  playerView?: SavePlayerViewMeta;
}

export type SaveMigrationResult =
  | {
      ok: true;
      envelope: SaveStateEnvelope;
      migratedFrom?: number;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

/** Deep-clones a plain JSON-serializable object cleanly without DOM/Three dependencies. */
function deepCloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Creates a clean, self-contained SaveStateEnvelope from the live simulation & Tactical Map state.
 * Strips ephemeral visual-only `explosions` events so blasts never replay upon loading.
 */
export function createSaveEnvelope(params: {
  slotId: string;
  slotName: string;
  channel: AppChannel;
  buildCommit: string;
  playtimeSec: number;
  worldState: WorldState;
  worldMap: WorldMapTracker;
  activeHandItem?: string;
  isAutoSave?: boolean;
  isQuickSave?: boolean;
}): SaveStateEnvelope {
  const clonedState = deepCloneJson(params.worldState);
  clonedState.explosions = [];
  if (!Array.isArray(clonedState.artilleryShells)) clonedState.artilleryShells = [];
  if (!Array.isArray(clonedState.strategicMissiles)) clonedState.strategicMissiles = [];
  if (!Array.isArray(clonedState.falloutZones)) clonedState.falloutZones = [];

  const gameMode: GameMode =
    clonedState.gameMode ?? (clonedState.progression?.sandboxUnlockAll ? 'sandbox' : 'survival');
  clonedState.gameMode = gameMode;

  const mapState = params.worldMap.exportSnapshot();
  const exploredPct = Math.round(params.worldMap.getExploredRatio() * 100);

  const meta: SaveSlotMeta = {
    id: params.slotId,
    name: params.slotName.trim() || 'Untitled Save',
    channel: params.channel,
    gameMode,
    saveVersion: CURRENT_SAVE_VERSION,
    savedAtIso: new Date().toISOString(),
    playtimeSec: Math.max(0, Math.round(params.playtimeSec)),
    tick: clonedState.tick ?? 0,
    orbitalPhase: clonedState.progression?.orbitalPhase ?? 1,
    buildingCount: Object.keys(clonedState.buildings ?? {}).length,
    structureCount: Object.keys(clonedState.structures ?? {}).length,
    exploredPct,
    buildCommit: params.buildCommit || 'local',
    isAutoSave: params.isAutoSave,
    isQuickSave: params.isQuickSave,
  };

  return {
    format: SAVE_STATE_FORMAT,
    saveVersion: CURRENT_SAVE_VERSION,
    meta,
    worldState: clonedState,
    mapState,
    playerView: params.activeHandItem ? { activeHandItem: params.activeHandItem } : undefined,
  };
}

/**
 * Validates and forward-migrates an arbitrary parsed JSON save object so older Stable saves
 * keep working seamlessly after promoting new Dev features to Stable.
 */
export function migrateAndValidateSaveEnvelope(
  raw: unknown,
  localPlayerId = 'player_local'
): SaveMigrationResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Save file is not a valid JSON object.' };
  }

  const obj = raw as Partial<SaveStateEnvelope>;
  if (obj.format !== SAVE_STATE_FORMAT) {
    return { ok: false, error: 'Unrecognized save format (expected forgegrid_save).' };
  }

  const sourceVersion = typeof obj.saveVersion === 'number' ? obj.saveVersion : 1;
  if (sourceVersion > CURRENT_SAVE_VERSION) {
    return {
      ok: false,
      error: `Save version v${sourceVersion} is newer than this build (supports up to v${CURRENT_SAVE_VERSION}). Promote Stable to load it.`,
    };
  }

  if (!obj.worldState || typeof obj.worldState !== 'object') {
    return { ok: false, error: 'Save payload is missing worldState.' };
  }

  const warnings: string[] = [];
  const state = deepCloneJson(obj.worldState) as WorldState;

  // --- Forward-compatible field backfills (keeps older saves alive across Dev -> Stable updates) ---
  if (!state.nodes || typeof state.nodes !== 'object') state.nodes = {};
  if (!state.flora || typeof state.flora !== 'object') state.flora = {};
  if (!state.chunkPropHp || typeof state.chunkPropHp !== 'object') state.chunkPropHp = {};
  if (!state.enemies || typeof state.enemies !== 'object') state.enemies = {};
  if (!state.sporeTicks || typeof state.sporeTicks !== 'object') state.sporeTicks = {};
  if (!state.buildings || typeof state.buildings !== 'object') state.buildings = {};
  if (!state.structures || typeof state.structures !== 'object') state.structures = {};
  if (!Array.isArray(state.salvageCrates)) state.salvageCrates = [];
  if (!Array.isArray(state.powerLines)) state.powerLines = [];
  if (!Array.isArray(state.ziplines)) state.ziplines = [];
  if (!Array.isArray(state.railSegments)) state.railSegments = [];
  if (!Array.isArray(state.trainCars)) state.trainCars = [];
  if (!Array.isArray(state.trainConsists)) state.trainConsists = [];
  if (!Array.isArray(state.clusterCharges)) state.clusterCharges = [];
  if (!Array.isArray(state.artilleryShells)) state.artilleryShells = [];
  if (!Array.isArray(state.strategicMissiles)) state.strategicMissiles = [];
  if (!Array.isArray(state.falloutZones)) state.falloutZones = [];
  state.explosions = []; // Never replay historical transient explosions on load
  if (!state.players || typeof state.players !== 'object') state.players = {};
  if (typeof state.tick !== 'number' || !Number.isFinite(state.tick)) state.tick = 0;
  if (typeof state.nextEntityId !== 'number' || !Number.isFinite(state.nextEntityId)) {
    state.nextEntityId = 10000;
  }

  // Phase 1 War Effort migration: backfill symmetric teamId & building/structure HP on v1 saves
  for (const b of Object.values(state.buildings)) {
    if (!b.teamId) b.teamId = 'player';
    const defMax = getBuildingMaxHp(b.type);
    if (typeof b.maxHp !== 'number' || !Number.isFinite(b.maxHp) || b.maxHp <= 0) b.maxHp = defMax;
    if (typeof b.hp !== 'number' || !Number.isFinite(b.hp)) b.hp = b.maxHp;
  }
  for (const s of Object.values(state.structures)) {
    if (!s.teamId) s.teamId = 'player';
    const defMax = getBuildingMaxHp(s.type);
    if (typeof s.maxHp !== 'number' || !Number.isFinite(s.maxHp) || s.maxHp <= 0) s.maxHp = defMax;
    if (typeof s.hp !== 'number' || !Number.isFinite(s.hp)) s.hp = s.maxHp;
  }
  for (const e of Object.values(state.enemies)) {
    if (!e.teamId) e.teamId = 'uesc';
  }
  normalizeWarState(state, state.gameMode ?? (state.progression?.sandboxUnlockAll ? 'sandbox' : 'survival'));

  // Progression & Orbital Rocket backfill
  if (!state.progression || typeof state.progression !== 'object') {
    state.progression = {
      orbitalPhase: 1,
      phaseSubmitted: {},
      orbitalRocket: {
        phase: 'docked',
        phaseTimer: 0,
        missionElapsed: 0,
        returnEtaSec: 0,
        launchedPhase: 1,
        launchSeq: 0,
      },
      unlockedMilestones: [],
      unlockedResearch: [],
      sinkPoints: 0,
      scripEarned: 0,
      scripPrinted: 0,
      sandboxUnlockAll: false,
    };
    warnings.push('Backfilled missing progression state.');
  }
  if (!state.progression.phaseSubmitted) state.progression.phaseSubmitted = {};
  if (!Array.isArray(state.progression.unlockedMilestones)) state.progression.unlockedMilestones = [];
  if (!Array.isArray(state.progression.unlockedResearch)) state.progression.unlockedResearch = [];
  if (!state.progression.orbitalRocket) {
    state.progression.orbitalRocket = {
      phase: 'docked',
      phaseTimer: 0,
      missionElapsed: 0,
      returnEtaSec: 0,
      launchedPhase: state.progression.orbitalPhase ?? 1,
      launchSeq: 0,
    };
    warnings.push('Backfilled Orbital DCON rocket telemetry.');
  }

  if (!state.gameMode) {
    state.gameMode = state.progression.sandboxUnlockAll ? 'sandbox' : 'survival';
  }
  if (!state.progression.milestoneSubmitted || typeof state.progression.milestoneSubmitted !== 'object') {
    state.progression.milestoneSubmitted = {};
  }
  if (typeof state.progression.milestoneCooldownSec !== 'number' || !Number.isFinite(state.progression.milestoneCooldownSec)) {
    state.progression.milestoneCooldownSec = 0;
  }
  if (!state.progression.tutorial || typeof state.progression.tutorial !== 'object') {
    const playerBuildingCount = Object.values(state.buildings).filter((b) => (b.teamId ?? 'player') === 'player').length;
    const isLegacyDevelopedSave = state.progression.sandboxUnlockAll || playerBuildingCount >= 3 || (state.progression.orbitalPhase ?? 1) > 1;
    state.progression.tutorial = {
      onboardingStepIndex: isLegacyDevelopedSave ? 6 : 0,
      onboardingSkipped: isLegacyDevelopedSave,
      popupsEnabled: !state.progression.sandboxUnlockAll,
      seenCardIds: isLegacyDevelopedSave ? ['guide_drop_in', 'guide_milestones_dcon'] : ['guide_drop_in'],
      queuedCardIds: isLegacyDevelopedSave ? [] : ['guide_drop_in'],
      unreadCardIds: [],
      discoveredFactions: [],
      trackedFlags: {},
    };
    if (isLegacyDevelopedSave && !state.progression.sandboxUnlockAll) {
      for (const mId of ['t0_scan_mine', 't0_basic_power', 't0_first_line', 't0_architecture', 't0_scripted_breach', 't0_orbital_uplink']) {
        if (!state.progression.unlockedMilestones.includes(mId)) {
          state.progression.unlockedMilestones.push(mId);
        }
      }
    }
    warnings.push('Backfilled guided progression & tutorial state.');
  }

  // Reconcile static map resource nodes: if a Dev -> Stable update added new ore/oil/gas nodes,
  // merge them cleanly into existing saves while keeping existing nodes & extractors untouched.
  const latestWorldNodes = getWorldOreNodes();
  let addedNodes = 0;
  for (const n of latestWorldNodes) {
    const k = tileKey(n.gx, n.gz);
    if (!state.nodes[k]) {
      state.nodes[k] = { id: `node_${state.nextEntityId++}`, ...n };
      addedNodes++;
    }
  }
  if (addedNodes > 0) {
    warnings.push(`Synced ${addedNodes} newly added world resource node(s) into save.`);
  }

  // Reconcile player equipment / HP fields for forward compatibility
  for (const p of Object.values(state.players)) {
    if (!p.teamId) p.teamId = 'player';
    if (!p.inventory || typeof p.inventory !== 'object') p.inventory = {};
    if (!p.equipment || typeof p.equipment !== 'object') {
      p.equipment = createDefaultPlayerEquipment();
    } else if (!Array.isArray(p.equipment.hands)) {
      p.equipment.hands = createDefaultPlayerEquipment().hands;
    }
    if (typeof p.hp !== 'number' || !Number.isFinite(p.hp)) p.hp = 100;
    if (typeof p.maxHp !== 'number' || !Number.isFinite(p.maxHp)) p.maxHp = 100;
    if (typeof p.regenCapHp !== 'number' || !Number.isFinite(p.regenCapHp)) p.regenCapHp = p.hp;
    if (typeof p.spikeGunLoaded !== 'number' || !Number.isFinite(p.spikeGunLoaded)) {
      p.spikeGunLoaded = 0;
    } else {
      p.spikeGunLoaded = Math.max(0, Math.min(SPIKE_GUN_MAX_AMMO, Math.floor(p.spikeGunLoaded)));
    }
    if (typeof p.lastDamagedTick !== 'number') p.lastDamagedTick = -1000;
  }

  // Ensure local player entry exists if a save was imported under a different playerId
  if (!state.players[localPlayerId]) {
    const firstExisting = Object.values(state.players)[0];
    if (firstExisting) {
      state.players[localPlayerId] = { ...deepCloneJson(firstExisting), id: localPlayerId };
      warnings.push('Remapped imported player profile to local Runner.');
    }
  }

  // Validate / repair map snapshot
  const mapState: WorldMapSnapshot =
    obj.mapState && Array.isArray(obj.mapState.fogRle)
      ? deepCloneJson(obj.mapState)
      : {
          gridSize: FOG_GRID_SIZE,
          mapHalfSpan: MAP_HALF_SPAN,
          fogRle: [],
          discoveredBiomes: [],
          scannedNodes: [],
          waypoint: null,
        };

  const rawMeta = (obj.meta ?? {}) as Partial<SaveSlotMeta>;
  const meta: SaveSlotMeta = {
    id: typeof rawMeta.id === 'string' && rawMeta.id ? rawMeta.id : `slot_${Date.now()}`,
    name: typeof rawMeta.name === 'string' && rawMeta.name.trim() ? rawMeta.name.trim() : 'Imported Save',
    channel: rawMeta.channel === 'stable' ? 'stable' : 'dev',
    gameMode: state.gameMode,
    saveVersion: CURRENT_SAVE_VERSION,
    savedAtIso: typeof rawMeta.savedAtIso === 'string' ? rawMeta.savedAtIso : new Date().toISOString(),
    playtimeSec: typeof rawMeta.playtimeSec === 'number' && Number.isFinite(rawMeta.playtimeSec) ? rawMeta.playtimeSec : 0,
    tick: state.tick,
    orbitalPhase: state.progression.orbitalPhase ?? 1,
    buildingCount: Object.keys(state.buildings).length,
    structureCount: Object.keys(state.structures).length,
    exploredPct: typeof rawMeta.exploredPct === 'number' ? rawMeta.exploredPct : 0,
    buildCommit: typeof rawMeta.buildCommit === 'string' ? rawMeta.buildCommit : 'unknown',
    isAutoSave: Boolean(rawMeta.isAutoSave),
    isQuickSave: Boolean(rawMeta.isQuickSave),
  };

  return {
    ok: true,
    envelope: {
      format: SAVE_STATE_FORMAT,
      saveVersion: CURRENT_SAVE_VERSION,
      meta,
      worldState: state,
      mapState,
      playerView: obj.playerView ? { ...obj.playerView } : undefined,
    },
    migratedFrom: sourceVersion < CURRENT_SAVE_VERSION ? sourceVersion : undefined,
    warnings,
  };
}

export function formatPlaytime(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}
