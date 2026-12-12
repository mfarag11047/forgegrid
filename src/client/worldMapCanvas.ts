import {
  CIWS_RANGE_M,
  CLUSTER_STRIKE_ZONE_RADIUS_M,
  CLUSTER_SUBMUNITION_COUNT,
  CLUSTER_SUBMUNITION_SPLASH_M,
  getActiveArtilleryBatteries,
  getActiveArtilleryShellProfile,
  getActiveMissileSilos,
  getActiveRadarTowers,
  getArtilleryTotalShells,
  getUnitTeam,
  isPointInRadarCoverage,
  MISSILE_WARHEAD_SPECS,
  SHIELD_DEFAULT_RADIUS_M,
  clampShieldRadiusM,
} from '../shared/combatUnits';
import { BUILDINGS, getBuildingCenterWorld } from '../shared/recipes';
import { getStructureWorldCenter, STRUCTURE_SIZE } from '../shared/structures';
import { TeamId, TILE_SIZE, WorldState } from '../shared/types';
import {
  getPinwheelArmPolygonXZ,
  PINWHEEL_ARMS,
  PINWHEEL_CENTER_X,
  PINWHEEL_CENTER_Z,
  PINWHEEL_PYLONS,
} from '../shared/uescPinwheel';
import {
  DRN_BUILDINGS,
  DRN_CATWALK_DECKS,
  DRN_COMPLEX_X,
  DRN_COMPLEX_Z,
} from '../shared/uescDrnComplex';
import {
  SPIRE_ANNEX_BUILDINGS,
  SPIRE_COMPLEX_X,
  SPIRE_COMPLEX_Z,
  SPIRE_CORRIDOR_WALLS,
} from '../shared/uescSpireComplex';
import {
  BLUE_CRATER_CENTER_X,
  BLUE_CRATER_CENTER_Z,
  BLUE_CRATER_WATER_Y,
  CLIFF_BRIDGES,
  CLIFF_MONOLITHS,
  CLIFF_WATERFALLS,
  COAST_SEA_STACKS,
  COAST_WATERFALL_ARCH,
  CORAL_COAST_WATER_Y,
  SPIRE_COAST_ARCHES,
  SPIRE_COAST_PILLARS,
  CRATER_SHALE_PLATFORMS,
  createEmptyBiomeWeights,
  DESERT_MESA_ARCHES,
  DESERT_ROCK_OUTCROPS,
  DUNE_FOREST_OUTCROPS,
  FUNGAL_BASALT_OUTCROPS,
  FUNGAL_HERO_GROVES,
  getBiomeAt,
  getBiomeWeightsInto,
  getBlueCraterLakeRadius,
  getDesertRockPlateMask,
  getDuneInlandFactor,
  getDuneSandWashMask,
  getFungalCanyonFloorMask,
  getFungalCanyonRockMask,
  getFungalWetTrailMask,
  getLakeForestAxisX,
  getLakeForestHalfWidth,
  getRockyRiverHalfWidthAt,
  getRockyRiverWaterYAt,
  getTerrainHeight,
  LAKE_FOREST_CENTER_Z,
  LAKE_FOREST_LAKE_HALF_LEN,
  LAKE_FOREST_WATER_Y,
  MARATHON_OUTPOSTS,
  MARSH_POOLS,
  OutpostDef,
  RED_BIOME_OUTCROPS,
  RED_FOREST_RIVER_POINTS,
  ROCKY_DESERT_OUTCROPS,
  ROCKY_DESERT_RIVERS,
  TITAN_COLOSSUS_TREES,
  TOXIC_SPIRES,
  UESC_BROKEN_RAMPS,
  UESC_CARGO_LIFT_POLES,
  UESC_CONCRETE_POLYGON,
  UESC_CONTAINERS,
  UESC_PERIMETER_WALLS,
  UESC_STRUCTURES,
  WORLD_LANDMARKS,
  WORLD_PLAYABLE_RADIUS,
  WORLD_STRUCTURES,
} from '../shared/worldGen';
import {
  BIOME_MAP_META,
  BIOME_ORDER,
  FOG_GRID_SIZE,
  formatCompassBearing,
  MAP_HALF_SPAN,
  MAP_WORLD_SPAN,
  MapWaypoint,
  ScannedMapNode,
  WorldMapTracker,
} from '../shared/worldMap';
import { getItemIcon } from './itemIcons';

const BAKE_SIZE = 640;

export interface MapLayerVisibility {
  resources: boolean;
  factory: boolean;
  outposts: boolean;
  contours: boolean;
}

export type MapWarOrderTargetMode = null | 'attack' | 'patrol' | 'hold' | 'rally';

export interface MapHoverInfo {
  screenX: number;
  screenY: number;
  wx: number;
  wz: number;
  elevation: number;
  explored: boolean;
  biomeName: string;
  title: string;
  subtitle: string;
  detail: string;
  accentColor: string;
  iconUrl?: string;
  distanceM: number;
  cardinal: string;
  kind: 'node' | 'outpost' | 'waypoint' | 'terrain';
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

const ACCENT_HEX: Record<OutpostDef['accent'] | 'magenta', string> = {
  crimson: '#e62e4d',
  acidLime: '#b8e617',
  bioTeal: '#15d4b6',
  magenta: '#d946ef',
};

/**
 * Interactive 2D Marathon-styled Tactical World Map Canvas Renderer:
 * - Lazily bakes two 640x640 offscreen cartography maps:
 *   1) Unexplored Topographic Relief (general elevation contours & ridges visible everywhere)
 *   2) Explored Biome & Detail Cartography (biome colors, lagoons, cliffs, landmarks & derelict structures)
 * - Soft-feathered Fog-of-War compositing (re-composited only when fogVersion advances)
 * - Live crisp 60fps vector overlay: player arrow & FOV cone, factory structures/machines/wires/ziplines,
 *   revealed outposts, biome names, pulse-scanned resource nodes, active scan wave & compass waypoints.
 */
export class WorldMapRenderer {
  private baked = false;
  private unexploredCanvas!: HTMLCanvasElement;
  private exploredCanvas!: HTMLCanvasElement;
  private exploredNoContourCanvas!: HTMLCanvasElement;
  private unexploredNoContourCanvas!: HTMLCanvasElement;
  private fogMaskCanvas!: HTMLCanvasElement;
  private fogMaskCtx!: CanvasRenderingContext2D;
  private fogMaskImgData!: ImageData;
  private fogFrontierImgData!: ImageData;
  private scratchExploredCanvas!: HTMLCanvasElement;
  private scratchExploredCtx!: CanvasRenderingContext2D;
  private compositeCanvas!: HTMLCanvasElement;
  private compositeCtx!: CanvasRenderingContext2D;

  private lastFogVersion = -1;
  private lastContoursLayer = true;

  // Camera state in world coordinates (center of viewport) + zoom multiplier (1.0 = full 3.2 km map fits)
  public centerX = 0;
  public centerZ = 0;
  public zoom = 2.6;
  public readonly minZoom = 1.0;
  public readonly maxZoom = 20.0;

  public layers: MapLayerVisibility = {
    resources: true,
    factory: true,
    outposts: true,
    contours: true,
  };

  // Drag / pointer interaction state
  private isDragging = false;
  private isBoxSelecting = false;
  private boxStartX = 0;
  private boxStartY = 0;
  private boxCurX = 0;
  private boxCurY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginCenterX = 0;
  private dragOriginCenterZ = 0;
  private dragMovedPx = 0;

  // Phase 4–6 RTS Squad Selection, Artillery Fire-Mission, Strategic Missile Strike & Dev Summon state
  public activeTeamId: TeamId = 'player';
  public selectedUnitIds = new Set<string>();
  public boxSelectMode = false;
  public artilleryTargetMode = false;
  public missileTargetMode = false;
  /** Active 2-step MIRV Cluster strike plan (Step 1: 65m general zone -> Step 2: 4 precision submunition pins) */
  public clusterPlan: { zoneX: number; zoneZ: number; subTargets: Array<{ x: number; z: number }> } | null = null;
  public devSummonMode = false;
  public devSummonLabel = '';
  public warOrderTargetMode: MapWarOrderTargetMode = null;
  public warOrderPatrolRadiusM = 24;
  public warOrderLabel = '';
  private hoverCursorScreen: { sx: number; sy: number } | null = null;
  private onDevSummonOrdered?: (wx: number, wz: number) => void;
  private onDevSummonModeChange?: (enabled: boolean) => void;
  private onWarOrderPicked?: (mode: Exclude<MapWarOrderTargetMode, null>, wx: number, wz: number) => void;
  private onWarOrderModeChange?: (mode: MapWarOrderTargetMode) => void;
  private orderPulse: { wx: number; wz: number; startedAt: number } | null = null;
  private artilleryPulse: { wx: number; wz: number; startedAt: number } | null = null;
  private missilePulse: { wx: number; wz: number; startedAt: number } | null = null;

  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private lastPlayerYaw = 0;
  private lastWorldState: WorldState | null = null;
  private lastNowSec = 0;

  // Cached HTMLImageElements for resource node icons
  private iconCache = new Map<string, HTMLImageElement>();

  constructor(
    private canvas: HTMLCanvasElement,
    private tracker: WorldMapTracker,
    private onHoverChange: (info: MapHoverInfo | null) => void,
    private onWaypointChange: (wp: MapWaypoint | null) => void,
    private onUnitsOrdered?: (unitIds: string[], wx: number, wz: number) => void,
    private onSelectionChange?: (selectedCount: number) => void,
    private onArtilleryOrdered?: (wx: number, wz: number) => void,
    private onArtilleryModeChange?: (enabled: boolean) => void,
    private onMissileOrdered?: (wx: number, wz: number, subTargets?: Array<{ x: number; z: number }>) => void,
    private onMissileModeChange?: (enabled: boolean) => void
  ) {
    this.bindEvents();
  }

  public setActiveTeamId(teamId: TeamId): void {
    if (this.activeTeamId === teamId) return;
    this.activeTeamId = teamId;
    this.clearUnitSelection();
    this.redrawImmediate();
  }

  public setDevSummonCallbacks(
    onOrdered: (wx: number, wz: number) => void,
    onModeChange?: (enabled: boolean) => void
  ): void {
    this.onDevSummonOrdered = onOrdered;
    this.onDevSummonModeChange = onModeChange;
  }

  public setWarOrderCallbacks(
    onPicked: (mode: Exclude<MapWarOrderTargetMode, null>, wx: number, wz: number) => void,
    onModeChange?: (mode: MapWarOrderTargetMode) => void
  ): void {
    this.onWarOrderPicked = onPicked;
    this.onWarOrderModeChange = onModeChange;
  }

  public setWarOrderTargetMode(
    mode: MapWarOrderTargetMode,
    opts?: { patrolRadiusM?: number; label?: string }
  ): void {
    this.warOrderTargetMode = mode;
    if (opts?.patrolRadiusM !== undefined) {
      this.warOrderPatrolRadiusM = Math.max(10, Math.min(60, Math.round(opts.patrolRadiusM)));
    }
    this.warOrderLabel = opts?.label ?? '';
    if (mode !== null) {
      if (this.boxSelectMode) this.boxSelectMode = false;
      if (this.devSummonMode) {
        this.devSummonMode = false;
        this.onDevSummonModeChange?.(false);
      }
      if (this.artilleryTargetMode) {
        this.artilleryTargetMode = false;
        this.onArtilleryModeChange?.(false);
      }
      if (this.missileTargetMode) {
        this.missileTargetMode = false;
        this.onMissileModeChange?.(false);
      }
    }
    this.canvas.style.cursor = 'crosshair';
    this.onWarOrderModeChange?.(mode);
    this.redrawImmediate();
  }

  public setDevSummonMode(enabled: boolean, label = ''): void {
    this.devSummonMode = enabled;
    this.devSummonLabel = label;
    if (enabled) {
      if (this.boxSelectMode) this.boxSelectMode = false;
      if (this.warOrderTargetMode !== null) {
        this.warOrderTargetMode = null;
        this.onWarOrderModeChange?.(null);
      }
      if (this.artilleryTargetMode) {
        this.artilleryTargetMode = false;
        this.onArtilleryModeChange?.(false);
      }
      if (this.missileTargetMode) {
        this.missileTargetMode = false;
        this.onMissileModeChange?.(false);
      }
    }
    this.canvas.style.cursor = enabled ? 'crosshair' : 'crosshair';
    this.onDevSummonModeChange?.(enabled);
    this.redrawImmediate();
  }

  public setBoxSelectMode(enabled: boolean): void {
    this.boxSelectMode = enabled;
    if (enabled && this.warOrderTargetMode !== null) {
      this.warOrderTargetMode = null;
      this.onWarOrderModeChange?.(null);
    }
    if (enabled && this.devSummonMode) {
      this.devSummonMode = false;
      this.onDevSummonModeChange?.(false);
    }
    if (enabled && this.artilleryTargetMode) {
      this.artilleryTargetMode = false;
      this.onArtilleryModeChange?.(false);
    }
    if (enabled && this.missileTargetMode) {
      this.missileTargetMode = false;
      this.onMissileModeChange?.(false);
    }
    this.canvas.style.cursor = enabled ? 'cell' : 'crosshair';
  }

  public setArtilleryTargetMode(enabled: boolean): void {
    this.artilleryTargetMode = enabled;
    if (enabled && this.warOrderTargetMode !== null) {
      this.warOrderTargetMode = null;
      this.onWarOrderModeChange?.(null);
    }
    if (enabled && this.devSummonMode) {
      this.devSummonMode = false;
      this.onDevSummonModeChange?.(false);
    }
    if (enabled && this.boxSelectMode) {
      this.boxSelectMode = false;
    }
    if (enabled && this.missileTargetMode) {
      this.missileTargetMode = false;
      this.onMissileModeChange?.(false);
    }
    this.canvas.style.cursor = 'crosshair';
    this.onArtilleryModeChange?.(enabled);
    this.redrawImmediate();
  }

  public setMissileTargetMode(enabled: boolean): void {
    this.missileTargetMode = enabled;
    this.clusterPlan = null;
    if (enabled && this.warOrderTargetMode !== null) {
      this.warOrderTargetMode = null;
      this.onWarOrderModeChange?.(null);
    }
    if (enabled && this.devSummonMode) {
      this.devSummonMode = false;
      this.onDevSummonModeChange?.(false);
    }
    if (enabled && this.boxSelectMode) {
      this.boxSelectMode = false;
    }
    if (enabled && this.artilleryTargetMode) {
      this.artilleryTargetMode = false;
      this.onArtilleryModeChange?.(false);
    }
    this.canvas.style.cursor = 'crosshair';
    this.onMissileModeChange?.(enabled);
    this.redrawImmediate();
  }

  public selectAllFriendlyUnits(): number {
    this.selectedUnitIds.clear();
    if (this.lastWorldState) {
      for (const u of Object.values(this.lastWorldState.enemies)) {
        if (getUnitTeam(u) === this.activeTeamId) {
          this.selectedUnitIds.add(u.id);
        }
      }
    }
    this.onSelectionChange?.(this.selectedUnitIds.size);
    this.redrawImmediate();
    return this.selectedUnitIds.size;
  }

  public clearUnitSelection(): void {
    if (this.selectedUnitIds.size === 0) return;
    this.selectedUnitIds.clear();
    this.onSelectionChange?.(0);
    this.redrawImmediate();
  }

  private pruneDeadSelectedUnits(): void {
    if (!this.lastWorldState || this.selectedUnitIds.size === 0) return;
    let changed = false;
    for (const uid of [...this.selectedUnitIds]) {
      const u = this.lastWorldState.enemies[uid];
      if (!u || getUnitTeam(u) !== this.activeTeamId) {
        this.selectedUnitIds.delete(uid);
        changed = true;
      }
    }
    if (changed) this.onSelectionChange?.(this.selectedUnitIds.size);
  }

  private bindEvents(): void {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = this.screenToWorld(sx, sy, rect.width, rect.height);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));
      const after = this.screenToWorld(sx, sy, rect.width, rect.height);
      this.centerX += before.wx - after.wx;
      this.centerZ += before.wz - after.wz;
      this.clampCamera();
      this.redrawImmediate();
    }, { passive: false });

    this.canvas.addEventListener('mousedown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (e.button === 2) {
        e.preventDefault();
        if (this.warOrderTargetMode !== null) {
          this.setWarOrderTargetMode(null);
          return;
        }
        if (this.devSummonMode) {
          this.setDevSummonMode(false);
          return;
        }
        if (this.missileTargetMode) {
          if (this.clusterPlan) {
            if (this.clusterPlan.subTargets.length > 0) {
              this.clusterPlan.subTargets.pop();
            } else {
              this.clusterPlan = null;
            }
            this.redrawImmediate();
            return;
          }
          this.setMissileTargetMode(false);
          return;
        }
        if (this.artilleryTargetMode) {
          this.setArtilleryTargetMode(false);
          return;
        }
        this.pruneDeadSelectedUnits();
        if (this.selectedUnitIds.size > 0 && this.onUnitsOrdered) {
          let { wx, wz } = this.screenToWorld(sx, sy, rect.width, rect.height);
          // Snap neatly onto a hostile UESC Core/Rig if right-clicking directly near it
          if (this.lastWorldState) {
            for (const b of Object.values(this.lastWorldState.buildings)) {
              if ((b.teamId ?? 'player') !== 'uesc') continue;
              if (b.type !== 'uesc_command_core' && b.type !== 'uesc_node_extractor') continue;
              const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
              const bp = this.worldToScreen(c.cx, c.cz, rect.width, rect.height);
              if (Math.hypot(bp.sx - sx, bp.sy - sy) <= 18) {
                wx = c.cx;
                wz = c.cz;
                break;
              }
            }
          }
          const clampedX = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wx));
          const clampedZ = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wz));
          this.orderPulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
          this.onUnitsOrdered([...this.selectedUnitIds], clampedX, clampedZ);
          this.redrawImmediate();
          return;
        }
        if (this.tracker.getWaypoint()) {
          this.tracker.setWaypoint(null);
          this.onWaypointChange(null);
          this.redrawImmediate();
        }
        return;
      }
      if (e.button !== 0) return;

      if (this.boxSelectMode || e.shiftKey) {
        this.isBoxSelecting = true;
        this.boxStartX = sx;
        this.boxStartY = sy;
        this.boxCurX = sx;
        this.boxCurY = sy;
        this.dragMovedPx = 0;
        return;
      }

      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOriginCenterX = this.centerX;
      this.dragOriginCenterZ = this.centerZ;
      this.dragMovedPx = 0;
      this.canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (this.isBoxSelecting) {
        const sx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const sy = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
        this.boxCurX = sx;
        this.boxCurY = sy;
        this.dragMovedPx = Math.max(this.dragMovedPx, Math.hypot(sx - this.boxStartX, sy - this.boxStartY));
        this.redrawImmediate();
        return;
      }

      if (this.isDragging) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        this.dragMovedPx = Math.max(this.dragMovedPx, Math.hypot(dx, dy));
        const pxPerMeter = this.getPixelsPerMeter(rect.width, rect.height);
        this.centerX = this.dragOriginCenterX - dx / pxPerMeter;
        this.centerZ = this.dragOriginCenterZ - dy / pxPerMeter;
        this.clampCamera();
        this.redrawImmediate();
        return;
      }

      if (e.target !== this.canvas) {
        this.hoverCursorScreen = null;
        this.onHoverChange(null);
        return;
      }

      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height) {
        this.hoverCursorScreen = { sx, sy };
        const hover = this.hitTest(sx, sy, rect.width, rect.height);
        this.onHoverChange(hover);
        if (this.warOrderTargetMode !== null) {
          this.redrawImmediate();
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.isBoxSelecting && e.button === 0) {
        this.isBoxSelecting = false;
        const rect = this.canvas.getBoundingClientRect();
        if (this.dragMovedPx >= 8 && this.lastWorldState) {
          const minX = Math.min(this.boxStartX, this.boxCurX);
          const maxX = Math.max(this.boxStartX, this.boxCurX);
          const minY = Math.min(this.boxStartY, this.boxCurY);
          const maxY = Math.max(this.boxStartY, this.boxCurY);
          if (!e.shiftKey) this.selectedUnitIds.clear();
          for (const u of Object.values(this.lastWorldState.enemies)) {
            if (getUnitTeam(u) !== this.activeTeamId) continue;
            const p = this.worldToScreen(u.x, u.z, rect.width, rect.height);
            if (p.sx >= minX && p.sx <= maxX && p.sy >= minY && p.sy <= maxY) {
              this.selectedUnitIds.add(u.id);
            }
          }
          this.onSelectionChange?.(this.selectedUnitIds.size);
        } else {
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          if (sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height) {
            this.handleMapClick(sx, sy, rect.width, rect.height, e.shiftKey);
          }
        }
        this.redrawImmediate();
        return;
      }

      if (!this.isDragging || e.button !== 0) return;
      this.isDragging = false;
      this.canvas.style.cursor = this.boxSelectMode ? 'cell' : 'crosshair';

      if (this.dragMovedPx < 6) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        if (sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height) {
          this.handleMapClick(sx, sy, rect.width, rect.height, e.shiftKey);
        }
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (!this.isDragging) {
        this.onHoverChange(null);
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public setZoom(nextZoom: number): void {
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, nextZoom));
    this.clampCamera();
    this.redrawImmediate();
  }

  public zoomBy(factor: number): void {
    this.setZoom(this.zoom * factor);
  }

  public isClientPointOverCanvas(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  /** Zooms smoothly anchored at a viewport client coordinate (used by controller RB/LB zoom toward virtual cursor). */
  public zoomAtClientPos(factor: number, clientX?: number, clientY?: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (
      clientX !== undefined &&
      clientY !== undefined &&
      rect.width > 0 &&
      rect.height > 0 &&
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const before = this.screenToWorld(sx, sy, rect.width, rect.height);
      this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));
      const after = this.screenToWorld(sx, sy, rect.width, rect.height);
      this.centerX += before.wx - after.wx;
      this.centerZ += before.wz - after.wz;
      this.clampCamera();
      this.redrawImmediate();
      return;
    }
    this.zoomBy(factor);
  }

  /** Pans the map camera smoothly by screen pixels (used by controller Right Stick pan). */
  public panByScreenDelta(dxPx: number, dyPx: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ppm = this.getPixelsPerMeter(rect.width, rect.height);
    if (ppm <= 1e-6) return;
    this.centerX += dxPx / ppm;
    this.centerZ += dyPx / ppm;
    this.clampCamera();
    this.redrawImmediate();
  }

  /** Evaluates hover tooltip directly from a viewport client point (used by controller virtual cursor). */
  public updateHoverFromClientPos(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      this.onHoverChange(null);
      return false;
    }
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) {
      this.onHoverChange(null);
      return false;
    }
    const under = document.elementFromPoint(clientX, clientY);
    if (under && under !== this.canvas) {
      this.onHoverChange(null);
      return false;
    }
    const hover = this.hitTest(sx, sy, rect.width, rect.height);
    this.onHoverChange(hover);
    return true;
  }

  /** Pins (or toggles off) a compass waypoint at a viewport client point (used by controller X button). */
  public pinAtClientPos(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) return false;
    this.handleMapClick(sx, sy, rect.width, rect.height);
    return true;
  }

  /** Clears the active compass waypoint if one is set. */
  public clearWaypoint(): boolean {
    if (!this.tracker.getWaypoint()) return false;
    this.tracker.setWaypoint(null);
    this.onWaypointChange(null);
    this.redrawImmediate();
    return true;
  }

  public centerOn(wx: number, wz: number, targetZoom?: number): void {
    this.centerX = wx;
    this.centerZ = wz;
    if (targetZoom !== undefined) {
      this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, targetZoom));
    }
    this.clampCamera();
    this.redrawImmediate();
  }

  public resetView(): void {
    this.centerX = 0;
    this.centerZ = 0;
    this.zoom = 1.0;
    this.clampCamera();
    this.redrawImmediate();
  }

  private clampCamera(): void {
    const maxOffset = MAP_HALF_SPAN * (1 - 0.5 / this.zoom);
    this.centerX = Math.max(-maxOffset, Math.min(maxOffset, this.centerX));
    this.centerZ = Math.max(-maxOffset, Math.min(maxOffset, this.centerZ));
  }

  private getPixelsPerMeter(viewW: number, viewH: number): number {
    const baseSize = Math.min(viewW, viewH);
    return (baseSize * this.zoom) / MAP_WORLD_SPAN;
  }

  public worldToScreen(wx: number, wz: number, viewW: number, viewH: number): { sx: number; sy: number } {
    const ppm = this.getPixelsPerMeter(viewW, viewH);
    return {
      sx: viewW * 0.5 + (wx - this.centerX) * ppm,
      sy: viewH * 0.5 + (wz - this.centerZ) * ppm,
    };
  }

  public screenToWorld(sx: number, sy: number, viewW: number, viewH: number): { wx: number; wz: number } {
    const ppm = this.getPixelsPerMeter(viewW, viewH);
    return {
      wx: this.centerX + (sx - viewW * 0.5) / ppm,
      wz: this.centerZ + (sy - viewH * 0.5) / ppm,
    };
  }

  /** Lazily generates both 640x640 offscreen terrain base textures once. */
  private ensureBaked(): void {
    if (this.baked) return;
    this.baked = true;

    this.unexploredCanvas = document.createElement('canvas');
    this.unexploredCanvas.width = BAKE_SIZE;
    this.unexploredCanvas.height = BAKE_SIZE;

    this.unexploredNoContourCanvas = document.createElement('canvas');
    this.unexploredNoContourCanvas.width = BAKE_SIZE;
    this.unexploredNoContourCanvas.height = BAKE_SIZE;

    this.exploredCanvas = document.createElement('canvas');
    this.exploredCanvas.width = BAKE_SIZE;
    this.exploredCanvas.height = BAKE_SIZE;

    this.exploredNoContourCanvas = document.createElement('canvas');
    this.exploredNoContourCanvas.width = BAKE_SIZE;
    this.exploredNoContourCanvas.height = BAKE_SIZE;

    this.fogMaskCanvas = document.createElement('canvas');
    this.fogMaskCanvas.width = FOG_GRID_SIZE;
    this.fogMaskCanvas.height = FOG_GRID_SIZE;
    this.fogMaskCtx = this.fogMaskCanvas.getContext('2d')!;
    this.fogMaskImgData = this.fogMaskCtx.createImageData(FOG_GRID_SIZE, FOG_GRID_SIZE);
    this.fogFrontierImgData = this.fogMaskCtx.createImageData(FOG_GRID_SIZE, FOG_GRID_SIZE);

    this.scratchExploredCanvas = document.createElement('canvas');
    this.scratchExploredCanvas.width = BAKE_SIZE;
    this.scratchExploredCanvas.height = BAKE_SIZE;
    this.scratchExploredCtx = this.scratchExploredCanvas.getContext('2d')!;

    this.compositeCanvas = document.createElement('canvas');
    this.compositeCanvas.width = BAKE_SIZE;
    this.compositeCanvas.height = BAKE_SIZE;
    this.compositeCtx = this.compositeCanvas.getContext('2d')!;

    // Heightfield grid for clean contour + hillshade computation
    const heights = new Float32Array(BAKE_SIZE * BAKE_SIZE);
    const step = MAP_WORLD_SPAN / BAKE_SIZE;

    for (let py = 0; py < BAKE_SIZE; py++) {
      const wz = -MAP_HALF_SPAN + (py + 0.5) * step;
      const row = py * BAKE_SIZE;
      for (let px = 0; px < BAKE_SIZE; px++) {
        const wx = -MAP_HALF_SPAN + (px + 0.5) * step;
        heights[row + px] = getTerrainHeight(wx, wz);
      }
    }

    // Palette matching chunkStreamer.ts 3D world biomes
    const colStarter = hexToRgb('#8bb673');    // Titan Forest Valley mossy emerald
    const colBasalt = hexToRgb('#596470');     // NW Obsidian Basalt Ridge
    const colMarsh = hexToRgb('#71ae9e');      // NE Spire Coast sandy-teal
    const colAmber = hexToRgb('#d48952');      // SE Amber Spire Canyon ochre
    const colCryo = hexToRgb('#a66c71');       // SW Crimson Bamboo Jungle warm crimson-loam
    const colToxicMarsh = hexToRgb('#7a6d54'); // Mid-Map Blighted Gas Marsh peat mudflat
    const colToxicMud = hexToRgb('#6c2f26');   // Rust-crimson iron-oxide marsh banks
    const colToxicMoss = hexToRgb('#4a6935');  // Mossy olive marsh hummock islands
    const colUescBase = hexToRgb('#59636e');   // Northern UESC Forward Base poured concrete tarmac
    const colTitanForest = hexToRgb('#5a9c4e'); // Southern Ancient Titan Forest rich emerald canopy floor
    const colTitanCliff = hexToRgb('#343f3c');  // Steep outer Titan Forest granite cliff walls
    const colSpireLimestone = hexToRgb('#9ea498'); // Pale stepped Cascade Maze Cliffs limestone plateaus
    const colSpireCliff = hexToRgb('#474e47');  // Steep Maze Cliffs canyon walls
    const colSpireCharcoal = hexToRgb('#2e3338'); // Towering dark Western Waterfall massif
    const colSpireSand = hexToRgb('#c2b38f');   // Sandy deep canyon floor
    const colCraterMoss = hexToRgb('#5577bd');  // Upper Blue Crater cobalt-blue dried seabed moss
    const colCraterBeach = hexToRgb('#e2cac5'); // Crescent pale pink-cream lake beaches
    const colCraterShale = hexToRgb('#4a5363'); // Raised dark slate-blue sedimentary shale rims
    const colCraterWater = hexToRgb('#1f54bd'); // Deep sapphire Blue Crater Lake water
    const colRedForest = hexToRgb('#b65b68');   // Crimson Red Forest rose-scarlet floor
    const colRedCliff = hexToRgb('#58444b');    // Red Forest steep rock cliff walls
    const colLakeGrass = hexToRgb('#6f965c');   // Jade Lake Forest lush mossy shores
    const colLakeSand = hexToRgb('#e2d3b2');    // Pale sandy Lake Forest beaches
    const colLakeWater = hexToRgb('#4f8266');   // Glassy jade-emerald valley lake
    const colLakeCliff = hexToRgb('#636a60');   // Flanking mossy grey limestone cliffs
    const colCoastOcean = hexToRgb('#34b4b0');  // Open NE turquoise coral ocean
    const colCoastSand = hexToRgb('#eed8b0');   // Golden sandy archipelago spits
    const colCoastGrass = hexToRgb('#59a34c');  // Tropical island emerald canopies
    const colDuneSand = hexToRgb('#ede0bd');    // Sunlit cream coastal sand dunes & dry washes
    const colDuneGrass = hexToRgb('#7aad5e');   // Bright sage-emerald Dune Forest cliff terraces
    const colDuneCliff = hexToRgb('#656860');   // Fractured grey limestone rocky cliff hills
    const colDesertSand = hexToRgb('#df7d46');  // NW Terracotta Dune Desert sweeping orange barchan dunes
    const colDesertCrest = hexToRgb('#f09d65'); // Sunlit apricot-copper dune ridges
    const colDesertRock = hexToRgb('#944c30');  // Cracked terracotta sandstone slabs & crags
    const colRockySand = hexToRgb('#edd9cf');   // SE Pale-Sand Rocky Desert sunlit blush-ivory sand
    const colRockyStone = hexToRgb('#7a828c');  // Cool weathered blue-grey desert rock ledges
    const colRockyWater = hexToRgb('#4c7da6');  // Cerulean-slate desert streams
    const colFungalCarpet = hexToRgb('#a81c36'); // NNW Crimson Fungal Ravine deep crimson fungal floor
    const colFungalGlow = hexToRgb('#de284a');   // Glowing ruby-crimson fungal bloom patches
    const colFungalBasalt = hexToRgb('#28303a'); // Wet dark obsidian basalt trails & steep ravine cliffs
    const colValleyLush = hexToRgb('#7da667'); // Sunken valley floor green
    const colHill = hexToRgb('#7f8a72');
    const colMountain = hexToRgb('#4f5c66');
    const colPeak = hexToRgb('#9aa9b2');

    // Unexplored topographic monochrome tactical slate ramp
    const fogLow = hexToRgb('#121821');
    const fogMid = hexToRgb('#1d2734');
    const fogHigh = hexToRgb('#2d3b4d');
    const fogPeak = hexToRgb('#45586d');

    const unexpCtx = this.unexploredCanvas.getContext('2d')!;
    const unexpNoCtx = this.unexploredNoContourCanvas.getContext('2d')!;
    const expCtx = this.exploredCanvas.getContext('2d')!;
    const expNoCtx = this.exploredNoContourCanvas.getContext('2d')!;

    const unexpImg = unexpCtx.createImageData(BAKE_SIZE, BAKE_SIZE);
    const unexpNoImg = unexpNoCtx.createImageData(BAKE_SIZE, BAKE_SIZE);
    const expImg = expCtx.createImageData(BAKE_SIZE, BAKE_SIZE);
    const expNoImg = expNoCtx.createImageData(BAKE_SIZE, BAKE_SIZE);

    const uData = unexpImg.data;
    const uNoData = unexpNoImg.data;
    const eData = expImg.data;
    const eNoData = expNoImg.data;
    const bw = createEmptyBiomeWeights();

    for (let py = 0; py < BAKE_SIZE; py++) {
      const wz = -MAP_HALF_SPAN + (py + 0.5) * step;
      const py0 = Math.max(0, py - 1);
      const py1 = Math.min(BAKE_SIZE - 1, py + 1);
      const row = py * BAKE_SIZE;

      for (let px = 0; px < BAKE_SIZE; px++) {
        const wx = -MAP_HALF_SPAN + (px + 0.5) * step;
        const px0 = Math.max(0, px - 1);
        const px1 = Math.min(BAKE_SIZE - 1, px + 1);

        const h = heights[row + px];
        const hL = heights[row + px0];
        const hR = heights[row + px1];
        const hU = heights[py0 * BAKE_SIZE + px];
        const hD = heights[py1 * BAKE_SIZE + px];

        const dhdx = (hR - hL) / (2 * step);
        const dhdz = (hD - hU) / (2 * step);
        const slope = Math.hypot(dhdx, dhdz);

        // Directional NW sun hillshade (-0.65, 0.85, -0.55)
        const nx = -dhdx;
        const ny = 1.0;
        const nz = -dhdz;
        const invLen = 1 / Math.hypot(nx, ny, nz);
        const dot = (nx * -0.58 + ny * 0.72 + nz * -0.52) * invLen;
        const shade = Math.max(0.68, Math.min(1.26, 0.58 + dot * 0.62));

        // Topographic contour crossing test (robust across steep & gentle slopes)
        const minorInterval = 3.0;
        const majorInterval = 9.0;
        const bC = Math.floor(h / minorInterval);
        const bR = Math.floor(hR / minorInterval);
        const bD = Math.floor(hD / minorInterval);
        const isMinorContour = h > 0.35 && (bC !== bR || bC !== bD);

        const mC = Math.floor(h / majorInterval);
        const mR = Math.floor(hR / majorInterval);
        const mD = Math.floor(hD / majorInterval);
        const isMajorContour = h > 0.35 && (mC !== mR || mC !== mD);

        // --- 1. Unexplored General Topography Layer ---
        let uCol: RGB;
        if (h < 10) {
          uCol = lerpRgb(fogLow, fogMid, h / 10);
        } else if (h < 28) {
          uCol = lerpRgb(fogMid, fogHigh, (h - 10) / 18);
        } else {
          uCol = lerpRgb(fogHigh, fogPeak, Math.min(1, (h - 28) / 38));
        }

        const uShade = 0.82 + (shade - 0.68) * 0.52;
        let ur = uCol.r * uShade;
        let ug = uCol.g * uShade;
        let ub = uCol.b * uShade;

        const off = (row + px) * 4;
        uNoData[off] = clampByte(ur);
        uNoData[off + 1] = clampByte(ug);
        uNoData[off + 2] = clampByte(ub);
        uNoData[off + 3] = 255;

        if (isMajorContour) {
          ur = ur * 0.52 + 124 * 0.48;
          ug = ug * 0.52 + 178 * 0.48;
          ub = ub * 0.52 + 196 * 0.48;
        } else if (isMinorContour) {
          ur = ur * 0.78 + 98 * 0.22;
          ug = ug * 0.78 + 144 * 0.22;
          ub = ub * 0.78 + 162 * 0.22;
        }

        uData[off] = clampByte(ur);
        uData[off + 1] = clampByte(ug);
        uData[off + 2] = clampByte(ub);
        uData[off + 3] = 255;

        // --- 2. Explored Full-Detail Biome Layer ---
        getBiomeWeightsInto(wx, wz, bw);
        let eCol: RGB = {
          r:
            colStarter.r * bw.starter_meadow +
            colBasalt.r * bw.basalt_ridge +
            colMarsh.r * bw.marsh_lagoon +
            colAmber.r * bw.amber_canyon +
            colCryo.r * bw.cryo_timber +
            colRedForest.r * bw.red_forest +
            colLakeGrass.r * bw.lake_forest +
            colCoastGrass.r * bw.coral_coast +
            colDuneGrass.r * bw.dune_forest +
            colDesertSand.r * bw.dune_desert +
            colRockySand.r * bw.rocky_desert +
            colToxicMarsh.r * bw.toxic_marsh +
            colUescBase.r * bw.uesc_base +
            colTitanForest.r * bw.titan_forest +
            colSpireLimestone.r * bw.spire_cliffs +
            colCraterMoss.r * bw.blue_crater +
            colFungalCarpet.r * bw.fungal_mycelium,
          g:
            colStarter.g * bw.starter_meadow +
            colBasalt.g * bw.basalt_ridge +
            colMarsh.g * bw.marsh_lagoon +
            colAmber.g * bw.amber_canyon +
            colCryo.g * bw.cryo_timber +
            colRedForest.g * bw.red_forest +
            colLakeGrass.g * bw.lake_forest +
            colCoastGrass.g * bw.coral_coast +
            colDuneGrass.g * bw.dune_forest +
            colDesertSand.g * bw.dune_desert +
            colRockySand.g * bw.rocky_desert +
            colToxicMarsh.g * bw.toxic_marsh +
            colUescBase.g * bw.uesc_base +
            colTitanForest.g * bw.titan_forest +
            colSpireLimestone.g * bw.spire_cliffs +
            colCraterMoss.g * bw.blue_crater +
            colFungalCarpet.g * bw.fungal_mycelium,
          b:
            colStarter.b * bw.starter_meadow +
            colBasalt.b * bw.basalt_ridge +
            colMarsh.b * bw.marsh_lagoon +
            colAmber.b * bw.amber_canyon +
            colCryo.b * bw.cryo_timber +
            colRedForest.b * bw.red_forest +
            colLakeGrass.b * bw.lake_forest +
            colCoastGrass.b * bw.coral_coast +
            colDuneGrass.b * bw.dune_forest +
            colDesertSand.b * bw.dune_desert +
            colRockySand.b * bw.rocky_desert +
            colToxicMarsh.b * bw.toxic_marsh +
            colUescBase.b * bw.uesc_base +
            colTitanForest.b * bw.titan_forest +
            colSpireLimestone.b * bw.spire_cliffs +
            colCraterMoss.b * bw.blue_crater +
            colFungalCarpet.b * bw.fungal_mycelium,
        };

        if (bw.red_forest > 0.15 && slope > 0.42) {
          eCol = lerpRgb(eCol, colRedCliff, Math.min(0.88, (slope - 0.42) * 1.15) * bw.red_forest);
        }
        if (bw.lake_forest > 0.15) {
          if (h < LAKE_FOREST_WATER_Y - 0.1) {
            eCol = lerpRgb(eCol, colLakeWater, bw.lake_forest * 0.92);
          } else if (h < LAKE_FOREST_WATER_Y + 1.6 && slope < 0.55) {
            eCol = lerpRgb(eCol, colLakeSand, bw.lake_forest * 0.88);
          } else if (slope > 0.4) {
            eCol = lerpRgb(eCol, colLakeCliff, Math.min(0.9, (slope - 0.4) * 1.15) * bw.lake_forest);
          }
        }
        if (bw.coral_coast > 0.15) {
          if (h < CORAL_COAST_WATER_Y) {
            eCol = lerpRgb(eCol, colCoastOcean, bw.coral_coast * 0.94);
          } else if (h < CORAL_COAST_WATER_Y + 1.6 && slope < 0.48) {
            eCol = lerpRgb(eCol, colCoastSand, bw.coral_coast * 0.9);
          }
        }
        if (bw.dune_forest > 0.15) {
          const inlandT = getDuneInlandFactor(wx, wz);
          const wash = getDuneSandWashMask(wx, wz);
          if (slope > 0.38 && inlandT > 0.18) {
            eCol = lerpRgb(eCol, colDuneCliff, Math.min(0.92, (slope - 0.38) * 1.2) * bw.dune_forest);
          } else {
            const coastalSand = Math.max(0, 1 - inlandT * 1.38);
            const sandT = Math.min(1, Math.max(coastalSand * 1.12, wash * 0.92)) * bw.dune_forest;
            if (sandT > 0.04) {
              eCol = lerpRgb(eCol, colDuneSand, sandT);
            }
          }
        }
        if (bw.dune_desert > 0.15) {
          const rockPlate = getDesertRockPlateMask(wx, wz);
          if (slope > 0.42 || rockPlate > 0.55) {
            eCol = lerpRgb(eCol, colDesertRock, Math.min(0.88, Math.max((slope - 0.42) * 1.15, (rockPlate - 0.55) * 1.4)) * bw.dune_desert);
          } else if (h > 8.5) {
            eCol = lerpRgb(eCol, colDesertCrest, Math.min(0.75, (h - 8.5) / 8.0) * bw.dune_desert);
          }
        }
        if (bw.rocky_desert > 0.15) {
          if (h < getRockyRiverWaterYAt(wz)) {
            eCol = lerpRgb(eCol, colRockyWater, bw.rocky_desert * 0.92);
          } else if (slope > 0.36) {
            eCol = lerpRgb(eCol, colRockyStone, Math.min(0.88, (slope - 0.36) * 1.25) * bw.rocky_desert);
          }
        }

        if (bw.titan_forest > 0.2 && slope > 0.45) {
          eCol = lerpRgb(eCol, colTitanCliff, Math.min(0.88, (slope - 0.45) * 1.1) * bw.titan_forest);
        }
        if (bw.spire_cliffs > 0.15) {
          if (slope > 0.45) {
            const darkW = slope > 0.82;
            eCol = lerpRgb(eCol, darkW ? colSpireCharcoal : colSpireCliff, Math.min(0.92, (slope - 0.45) * 1.15) * bw.spire_cliffs);
          } else if (h < 2.8) {
            eCol = lerpRgb(eCol, colSpireSand, (1 - h / 2.8) * bw.spire_cliffs * 0.72);
          } else if (wz > 75 && h > 36) {
            const redT = Math.min(1, (wz - 75) / 160) * 0.42 * bw.spire_cliffs;
            eCol = lerpRgb(eCol, colRedForest, redT);
          }
        }
        if (bw.blue_crater > 0.15) {
          if (h < BLUE_CRATER_WATER_Y - 0.1) {
            eCol = lerpRgb(eCol, colCraterWater, bw.blue_crater * 0.92);
          } else if (h < BLUE_CRATER_WATER_Y + 2.0 && slope < 0.38) {
            eCol = lerpRgb(eCol, colCraterBeach, bw.blue_crater * 0.88);
          } else if (slope > 0.38) {
            eCol = lerpRgb(eCol, colCraterShale, Math.min(0.9, (slope - 0.38) * 1.2) * bw.blue_crater);
          }
        }

        if (bw.toxic_marsh > 0.15) {
          if (h < 0.58) {
            eCol = lerpRgb(eCol, colToxicMud, (1 - h / 0.58) * bw.toxic_marsh * 0.78);
          } else if (h > 0.72) {
            eCol = lerpRgb(eCol, colToxicMoss, Math.min(1, (h - 0.72) / 0.9) * bw.toxic_marsh * 0.62);
          }
        }

        const fungalCanyonRock = wx < 295 && wz < -195 ? getFungalCanyonRockMask(wx, wz) : 0;
        const fungalCanyonFloor = fungalCanyonRock > 0.02 ? getFungalCanyonFloorMask(wx, wz) : 0;
        if (bw.fungal_mycelium > 0.12 || fungalCanyonRock > 0.08) {
          const trail = bw.fungal_mycelium > 0.12 ? getFungalWetTrailMask(wx, wz) : 0;
          if (fungalCanyonRock > 0.08 && (slope > 0.34 || fungalCanyonFloor > 0.28)) {
            const darkT = Math.max(Math.min(0.92, (slope - 0.34) * 1.35) * fungalCanyonRock, fungalCanyonFloor * 0.85);
            eCol = lerpRgb(eCol, colFungalBasalt, darkT);
          } else if (bw.fungal_mycelium > 0.12) {
            if (slope > 0.36 || trail > 0.36) {
              const darkT = Math.min(0.9, Math.max((slope - 0.36) * 1.25, (trail - 0.36) * 1.4)) * bw.fungal_mycelium;
              eCol = lerpRgb(eCol, colFungalBasalt, darkT);
            } else {
              const glowPatch =
                0.5 + 0.5 * Math.sin(wx * 0.075 + wz * 0.065) * Math.cos(wx * 0.045 - wz * 0.08);
              eCol = lerpRgb(eCol, colFungalGlow, glowPatch * 0.48 * bw.fungal_mycelium);
            }
          }
        }

        if (h < 4.2 && (bw.amber_canyon > 0.25 || bw.basalt_ridge > 0.25)) {
          const valleyGreenT = (1 - h / 4.2) * Math.min(1, bw.amber_canyon * 0.65 + bw.basalt_ridge * 0.45);
          eCol = lerpRgb(eCol, colValleyLush, valleyGreenT);
        }

        const mapMtnScale = Math.max(
          0,
          1 - bw.blue_crater * 0.72 - Math.max(bw.fungal_mycelium, fungalCanyonRock) * 0.72
        );
        if (h >= 8 && h < 20) {
          eCol = lerpRgb(eCol, colHill, ((h - 8) / 12) * 0.42 * mapMtnScale);
        } else if (h >= 20 && h < 42) {
          eCol = lerpRgb(eCol, colMountain, ((h - 20) / 22) * mapMtnScale);
        } else if (h >= 42) {
          const mtnCol = lerpRgb(colMountain, colPeak, Math.min(1, (h - 42) / 26));
          eCol = lerpRgb(eCol, mtnCol, mapMtnScale);
        }

        // Clean directional hillshaded biome cartography (zero periodic wave/moiré artifacts)
        let er = eCol.r * shade;
        let eg = eCol.g * shade;
        let eb = eCol.b * shade;

        // Steep cliff darkening for clear readable ledges
        if (slope > 0.48) {
          const cliffT = Math.min(0.32, (slope - 0.48) * 0.45);
          er *= 1 - cliffT;
          eg *= 1 - cliffT;
          eb *= 1 - cliffT;
        }

        eNoData[off] = clampByte(er);
        eNoData[off + 1] = clampByte(eg);
        eNoData[off + 2] = clampByte(eb);
        eNoData[off + 3] = 255;

        if (isMajorContour) {
          er *= 0.68;
          eg *= 0.72;
          eb *= 0.74;
        } else if (isMinorContour) {
          er *= 0.87;
          eg *= 0.89;
          eb *= 0.9;
        }

        eData[off] = clampByte(er);
        eData[off + 1] = clampByte(eg);
        eData[off + 2] = clampByte(eb);
        eData[off + 3] = 255;
      }
    }

    unexpCtx.putImageData(unexpImg, 0, 0);
    unexpNoCtx.putImageData(unexpNoImg, 0, 0);
    expCtx.putImageData(expImg, 0, 0);
    expNoCtx.putImageData(expNoImg, 0, 0);

    // Paint subtle playable boundary ring on both unexplored canvases
    for (const ctx of [unexpCtx, unexpNoCtx]) {
      this.paintBoundaryRing(ctx, 'rgba(138, 178, 198, 0.28)');
    }

    // Paint high-detail explored features (Marsh Pools, Landmarks, Derelict Structures) onto both explored canvases
    for (const ctx of [expCtx, expNoCtx]) {
      this.paintExploredCartographyDetails(ctx);
      this.paintBoundaryRing(ctx, 'rgba(184, 230, 23, 0.36)');
    }
  }

  private paintBoundaryRing(ctx: CanvasRenderingContext2D, stroke: string): void {
    const cx = BAKE_SIZE * 0.5;
    const cy = BAKE_SIZE * 0.5;
    const rPx = (WORLD_PLAYABLE_RADIUS / MAP_WORLD_SPAN) * BAKE_SIZE;
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private paintExploredCartographyDetails(ctx: CanvasRenderingContext2D): void {
    const toPx = (wx: number, wz: number) => ({
      x: ((wx + MAP_HALF_SPAN) / MAP_WORLD_SPAN) * BAKE_SIZE,
      y: ((wz + MAP_HALF_SPAN) / MAP_WORLD_SPAN) * BAKE_SIZE,
    });
    const scale = BAKE_SIZE / MAP_WORLD_SPAN;

    // 1. Marsh Lagoon & Blighted Swamp Water Pools
    for (const pool of MARSH_POOLS) {
      const p = toPx(pool.x, pool.z);
      const rx = pool.rx * scale;
      const rz = pool.rz * scale;
      const isToxic = pool.variant === 'toxic_marsh';
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(pool.rot);

      // Outer damp shoreline halo (rust-crimson mud bank in Blighted Gas Marsh)
      ctx.fillStyle = isToxic ? 'rgba(116, 44, 34, 0.78)' : 'rgba(42, 92, 88, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + (isToxic ? 2.4 : 1.8), rz + (isToxic ? 2.4 : 1.8), 0, 0, Math.PI * 2);
      ctx.fill();

      // Main shallow water fill
      ctx.fillStyle = isToxic ? '#1c3038' : '#268996';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rz, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deeper center bathymetry
      ctx.fillStyle = isToxic ? '#111e25' : '#186475';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.62, rz * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shoreline edge accent
      ctx.strokeStyle = isToxic ? 'rgba(148, 62, 48, 0.72)' : 'rgba(130, 232, 224, 0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rz, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Natural Landmarks (Titan mega-trees, tiered spires, mesas, arches, crystal spires, coral shelves)
    for (const lm of WORLD_LANDMARKS) {
      const p = toPx(lm.x, lm.z);
      const r = Math.max(2.4, 4.2 * lm.scale * scale);
      ctx.save();
      ctx.translate(p.x, p.y);
      if (lm.kind === 'titan_tree') {
        ctx.fillStyle = 'rgba(26, 66, 30, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(116, 174, 82, 0.65)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else if (lm.kind === 'tiered_spire' || lm.kind === 'mesa_butte') {
        ctx.fillStyle = lm.kind === 'mesa_butte' ? 'rgba(176, 102, 52, 0.8)' : 'rgba(64, 78, 86, 0.78)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(236, 239, 242, 0.42)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else if (lm.kind === 'crystal_spire') {
        ctx.fillStyle = 'rgba(56, 218, 240, 0.85)';
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.78, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.78, 0);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === 'coral_reef_shelf') {
        ctx.fillStyle = 'rgba(148, 84, 188, 0.76)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === 'crimson_cairn_grove') {
        ctx.fillStyle = 'rgba(176, 54, 74, 0.74)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === 'basalt_columns') {
        ctx.fillStyle = 'rgba(42, 48, 56, 0.82)';
        ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      } else if (lm.kind === 'rock_arch') {
        ctx.rotate(lm.rotY);
        ctx.strokeStyle = 'rgba(230, 210, 178, 0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 1.2, 0);
        ctx.lineTo(r * 1.2, 0);
        ctx.stroke();
      } else if (lm.kind === 'swamp_pod_tree') {
        ctx.fillStyle = 'rgba(24, 38, 48, 0.88)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(94, 194, 207, 0.8)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2b. Toxic Gas Spires (chartreuse gas halo in Blighted Gas Marsh, crimson spore halo in Crimson Fungal Ravine)
    for (const sp of TOXIC_SPIRES) {
      const p = toPx(sp.x, sp.z);
      const gasR = Math.max(3.5, sp.gasRadius * scale);
      const isFungal = sp.variant === 'fungal_mycelium';
      ctx.save();
      const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, gasR);
      if (isFungal) {
        grad.addColorStop(0, 'rgba(238, 48, 82, 0.74)');
        grad.addColorStop(0.55, 'rgba(192, 24, 56, 0.36)');
        grad.addColorStop(1, 'rgba(148, 16, 42, 0)');
      } else {
        grad.addColorStop(0, 'rgba(196, 238, 62, 0.72)');
        grad.addColorStop(0.55, 'rgba(154, 204, 36, 0.34)');
        grad.addColorStop(1, 'rgba(130, 178, 26, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, gasR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isFungal ? '#e8d8dd' : '#cfd4bf';
      ctx.strokeStyle = isFungal ? '#6e1226' : '#364522';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2c. Far-North UESC Sector 07 Pinwheel Base (clean concrete apron + iconic 3-pronged cobalt Pinwheel centerpiece!)
    {
      ctx.save();
      ctx.fillStyle = 'rgba(54, 68, 86, 0.78)';
      ctx.strokeStyle = 'rgba(56, 118, 255, 0.78)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < UESC_CONCRETE_POLYGON.length; i++) {
        const pt = toPx(UESC_CONCRETE_POLYGON[i][0], UESC_CONCRETE_POLYGON[i][1]);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 3-Pronged Marathon Outpost Pinwheel Cantilevered Cobalt Wings (exact top-down silhouette!)
      ctx.save();
      ctx.fillStyle = 'rgba(26, 78, 232, 0.9)';
      ctx.strokeStyle = 'rgba(176, 212, 255, 0.9)';
      ctx.lineWidth = 1.1;
      for (const arm of PINWHEEL_ARMS) {
        const polyPts = getPinwheelArmPolygonXZ(arm);
        ctx.beginPath();
        for (let i = 0; i < polyPts.length; i++) {
          const p = toPx(polyPts[i][0], polyPts[i][1]);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Central hexagonal Pinwheel Hub Core + 3 Sky-Pylon markers
      const hubPx = toPx(PINWHEEL_CENTER_X, PINWHEEL_CENTER_Z);
      const hubR = Math.max(5.5, 21.5 * scale);
      ctx.fillStyle = '#182234';
      ctx.strokeStyle = '#b8e617';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const hx = hubPx.x + Math.cos(a) * hubR;
        const hy = hubPx.y + Math.sin(a) * hubR;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#eef4ff';
      for (const py of PINWHEEL_PYLONS) {
        const pp = toPx(PINWHEEL_CENTER_X + py.lx, PINWHEEL_CENTER_Z + py.lz);
        ctx.fillRect(pp.x - 1.5, pp.y - 1.5, 3, 3);
      }
      ctx.restore();
    }

    // 2d. Southern Ancient Titan Forest Colossal Mega-Tree Canopies
    for (const tc of TITAN_COLOSSUS_TREES) {
      const p = toPx(tc.x, tc.z);
      const r = Math.max(4.5, 14.5 * tc.scale * scale);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(34, 92, 42, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(134, 212, 114, 0.82)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(132, 168, 255, 0.7)';
      ctx.beginPath();
      ctx.arc(r * 0.42, r * 0.34, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2e. Western Cascade Maze Cliffs: Waterfall Plunge Pools, Cascades, Natural Stone Bridges & Monolith Pillars
    for (const wf of CLIFF_WATERFALLS) {
      const pp = toPx(wf.poolX, wf.poolZ);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.fillStyle = 'rgba(38, 168, 178, 0.82)';
      ctx.strokeStyle = 'rgba(195, 244, 255, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(3.5, wf.poolRx * scale), Math.max(3.5, wf.poolRz * scale), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const lp = toPx(wf.x, wf.z);
      ctx.save();
      ctx.strokeStyle = 'rgba(235, 250, 255, 0.92)';
      ctx.lineWidth = Math.max(2.0, wf.width * 0.22 * scale);
      ctx.beginPath();
      ctx.moveTo(lp.x, lp.y);
      ctx.lineTo(pp.x, pp.y);
      ctx.stroke();
      ctx.restore();
    }
    for (const cb of CLIFF_BRIDGES) {
      const bp = toPx(cb.x, cb.z);
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(-cb.rotY);
      const bwPx = Math.max(5.5, cb.length * scale);
      const bhPx = Math.max(2.2, cb.width * scale);
      ctx.fillStyle = 'rgba(186, 192, 180, 0.9)';
      ctx.strokeStyle = 'rgba(42, 48, 44, 0.9)';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx);
      ctx.strokeRect(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx);
      ctx.restore();
    }
    for (const cm of CLIFF_MONOLITHS) {
      const mp = toPx(cm.x, cm.z);
      ctx.save();
      ctx.translate(mp.x, mp.y);
      ctx.rotate(-cm.rotY);
      const mw = Math.max(3.2, cm.width * scale);
      const md = Math.max(3.2, cm.depth * scale);
      ctx.fillStyle = cm.tone === 'charcoal' ? 'rgba(48, 54, 60, 0.92)' : 'rgba(142, 148, 134, 0.92)';
      ctx.strokeStyle = 'rgba(92, 152, 72, 0.78)';
      ctx.lineWidth = 0.85;
      ctx.fillRect(-mw * 0.5, -md * 0.5, mw, md);
      ctx.strokeRect(-mw * 0.5, -md * 0.5, mw, md);
      ctx.restore();
    }

    // 2f. Far-West Elevated Blue Crater Lake: Sapphire Lake Basin & Raised Cantilevered Shale Platforms
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const ang = (i / 64) * Math.PI * 2;
      const r = getBlueCraterLakeRadius(ang);
      const lp = toPx(BLUE_CRATER_CENTER_X + Math.cos(ang) * r, BLUE_CRATER_CENTER_Z + Math.sin(ang) * r);
      if (i === 0) ctx.moveTo(lp.x, lp.y);
      else ctx.lineTo(lp.x, lp.y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(32, 92, 206, 0.72)';
    ctx.strokeStyle = 'rgba(226, 202, 197, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    for (const sp of CRATER_SHALE_PLATFORMS) {
      const pp = toPx(sp.x, sp.z);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(-sp.rotY);
      ctx.fillStyle = 'rgba(92, 102, 118, 0.82)';
      ctx.strokeStyle = 'rgba(176, 194, 214, 0.72)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(2.6, sp.rx * scale), Math.max(2.0, sp.rz * scale), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2g. Dual SW Red Bamboo Fields -> Crimson Red Forest Winding River & Cliff Monoliths
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < RED_FOREST_RIVER_POINTS.length; i++) {
      const rp = toPx(RED_FOREST_RIVER_POINTS[i][0], RED_FOREST_RIVER_POINTS[i][1]);
      if (i === 0) ctx.moveTo(rp.x, rp.y);
      else ctx.lineTo(rp.x, rp.y);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(205, 168, 158, 0.55)';
    ctx.lineWidth = Math.max(4.5, 18 * scale);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(138, 56, 76, 0.88)';
    ctx.lineWidth = Math.max(2.6, 13 * scale);
    ctx.stroke();
    ctx.restore();

    for (const ro of RED_BIOME_OUTCROPS) {
      if (ro.kind === 'bamboo_outcrop') continue;
      const op = toPx(ro.x, ro.z);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(-ro.rotY);
      ctx.fillStyle = 'rgba(92, 66, 74, 0.88)';
      ctx.strokeStyle = 'rgba(222, 92, 112, 0.78)';
      ctx.lineWidth = 0.8;
      const rw = Math.max(3.2, ro.rx * 1.4 * scale);
      const rd = Math.max(3.0, ro.rz * 1.4 * scale);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }

    // 2m. NNW Crimson Fungal Ravine Wet Basalt Monoliths & Hero Fungal Spire Cathedral Groves
    for (const fbo of FUNGAL_BASALT_OUTCROPS) {
      const op = toPx(fbo.x, fbo.z);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(-fbo.rotY);
      ctx.fillStyle = fbo.kind === 'basalt_monolith' ? 'rgba(26, 32, 42, 0.92)' : 'rgba(42, 48, 58, 0.84)';
      ctx.strokeStyle = 'rgba(232, 42, 78, 0.85)';
      ctx.lineWidth = 0.9;
      const rw = Math.max(2.6, fbo.rx * 1.45 * scale);
      const rd = Math.max(2.4, fbo.rz * 1.45 * scale);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }
    for (const fhg of FUNGAL_HERO_GROVES) {
      const gp = toPx(fhg.x, fhg.z);
      ctx.save();
      ctx.fillStyle = 'rgba(238, 240, 246, 0.72)';
      ctx.strokeStyle = 'rgba(242, 52, 92, 0.92)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, Math.max(2.0, 3.2 * fhg.scale * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2h. Far-SSW Jade Lake Forest Elongated Valley Lake Outline
    ctx.save();
    ctx.beginPath();
    const lfSteps = 56;
    const lfHalfSpan = LAKE_FOREST_LAKE_HALF_LEN - 2;
    for (let i = 0; i <= lfSteps; i++) {
      const z = LAKE_FOREST_CENTER_Z - lfHalfSpan + (i / lfSteps) * (lfHalfSpan * 2);
      const lp = toPx(getLakeForestAxisX(z) - getLakeForestHalfWidth(z), z);
      if (i === 0) ctx.moveTo(lp.x, lp.y);
      else ctx.lineTo(lp.x, lp.y);
    }
    for (let i = lfSteps; i >= 0; i--) {
      const z = LAKE_FOREST_CENTER_Z - lfHalfSpan + (i / lfSteps) * (lfHalfSpan * 2);
      const rp = toPx(getLakeForestAxisX(z) + getLakeForestHalfWidth(z), z);
      ctx.lineTo(rp.x, rp.y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(79, 134, 104, 0.76)';
    ctx.strokeStyle = 'rgba(226, 211, 178, 0.88)';
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2i. Northeast Spire Coral Coast Waterfall Stone Arch & Mossy Sea-Stacks
    {
      const ap = toPx(COAST_WATERFALL_ARCH.x, COAST_WATERFALL_ARCH.z);
      ctx.save();
      ctx.translate(ap.x, ap.y);
      ctx.rotate(-COAST_WATERFALL_ARCH.rotY);
      ctx.fillStyle = 'rgba(92, 166, 75, 0.85)';
      ctx.strokeStyle = 'rgba(225, 250, 255, 0.92)';
      ctx.lineWidth = 1.2;
      const aw = Math.max(7.5, COAST_WATERFALL_ARCH.archSpan * scale);
      ctx.fillRect(-aw * 0.5, -2.8, aw, 5.6);
      ctx.strokeRect(-aw * 0.5, -2.8, aw, 5.6);
      ctx.restore();
    }
    for (const ss of COAST_SEA_STACKS) {
      const sp = toPx(ss.x, ss.z);
      ctx.save();
      ctx.fillStyle = 'rgba(84, 118, 86, 0.88)';
      ctx.strokeStyle = 'rgba(180, 240, 236, 0.72)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(2.2, ss.rx * 0.65 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    for (const sp of SPIRE_COAST_PILLARS) {
      const pp = toPx(sp.x, sp.z);
      ctx.save();
      ctx.fillStyle = 'rgba(72, 108, 76, 0.9)';
      ctx.strokeStyle = 'rgba(156, 214, 146, 0.78)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, Math.max(2.6, sp.rx * 0.72 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    for (const sa of SPIRE_COAST_ARCHES) {
      const ap = toPx(sa.x, sa.z);
      ctx.save();
      ctx.translate(ap.x, ap.y);
      ctx.rotate(-sa.rotY);
      ctx.fillStyle = 'rgba(82, 148, 74, 0.88)';
      ctx.strokeStyle = sa.hasWaterfall ? 'rgba(225, 250, 255, 0.92)' : 'rgba(176, 218, 168, 0.88)';
      ctx.lineWidth = 1.1;
      const aw = Math.max(6.8, sa.archSpan * scale);
      ctx.fillRect(-aw * 0.5, -2.5, aw, 5.0);
      ctx.strokeRect(-aw * 0.5, -2.5, aw, 5.0);
      ctx.restore();
    }

    // 2j. Inland-NE Sunlit Dune Forest Fractured Limestone Cliff Crags & Dune Boulders
    for (const oc of DUNE_FOREST_OUTCROPS) {
      const op = toPx(oc.x, oc.z);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(-oc.rotY);
      ctx.fillStyle = oc.kind === 'cliff_crag' ? 'rgba(104, 108, 98, 0.88)' : 'rgba(148, 144, 128, 0.78)';
      ctx.strokeStyle = oc.kind === 'cliff_crag' ? 'rgba(235, 160, 94, 0.78)' : 'rgba(237, 224, 189, 0.78)';
      ctx.lineWidth = 0.8;
      const rw = Math.max(2.6, oc.rx * 1.5 * scale);
      const rd = Math.max(2.4, oc.rz * 1.5 * scale);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }

    // 2m. NNW Crimson Fungal Ravine Wet Basalt Monoliths & Hero Fungal Spire Cathedral Groves
    for (const fbo of FUNGAL_BASALT_OUTCROPS) {
      const op = toPx(fbo.x, fbo.z);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(-fbo.rotY);
      ctx.fillStyle = fbo.kind === 'basalt_monolith' ? 'rgba(26, 32, 42, 0.92)' : 'rgba(42, 48, 58, 0.84)';
      ctx.strokeStyle = 'rgba(232, 42, 78, 0.85)';
      ctx.lineWidth = 0.9;
      const rw = Math.max(2.6, fbo.rx * 1.45 * scale);
      const rd = Math.max(2.4, fbo.rz * 1.45 * scale);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }
    for (const fhg of FUNGAL_HERO_GROVES) {
      const gp = toPx(fhg.x, fhg.z);
      ctx.save();
      ctx.fillStyle = 'rgba(238, 240, 246, 0.72)';
      ctx.strokeStyle = 'rgba(242, 52, 92, 0.92)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, Math.max(2.0, 3.2 * fhg.scale * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2k. Northwest Terracotta Dune Desert Horizon Arch-Mesas & Sandstone Crags
    for (const dm of DESERT_MESA_ARCHES) {
      const mp = toPx(dm.x, dm.z);
      ctx.save();
      ctx.translate(mp.x, mp.y);
      ctx.rotate(-dm.rotY);
      ctx.fillStyle = 'rgba(156, 82, 52, 0.88)';
      ctx.strokeStyle = 'rgba(246, 178, 122, 0.92)';
      ctx.lineWidth = 1.1;
      const mw = Math.max(5.5, dm.rx * 1.6 * scale);
      const md = Math.max(4.5, dm.rz * 1.6 * scale);
      ctx.fillRect(-mw * 0.5, -md * 0.5, mw, md);
      ctx.strokeRect(-mw * 0.5, -md * 0.5, mw, md);
      ctx.restore();
    }
    for (const dr of DESERT_ROCK_OUTCROPS) {
      if (dr.kind === 'rock_slab') continue;
      const rp = toPx(dr.x, dr.z);
      ctx.save();
      ctx.fillStyle = 'rgba(138, 68, 42, 0.85)';
      ctx.strokeStyle = 'rgba(242, 168, 108, 0.72)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(2.0, dr.rx * 0.6 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2l. Southeast Pale-Sand Rocky Desert Winding Cerulean Streams, Estuary Mouth & Blue-Grey Ledges/Buttes
    for (let rIdx = 0; rIdx < ROCKY_DESERT_RIVERS.length; rIdx++) {
      const rev = ROCKY_DESERT_RIVERS[rIdx];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Pale-sand riverbank halo (kept inland of z > -415 so no sandy collar draws on open turquoise ocean!)
      for (let i = 0; i < rev.points.length - 1; i++) {
        const [ax, az] = rev.points[i];
        const [bx, bz] = rev.points[i + 1];
        const midX = (ax + bx) * 0.5;
        const midZ = (az + bz) * 0.5;
        if (midZ <= -415) continue;
        const hw = getRockyRiverHalfWidthAt(rev.halfWidth, midX, midZ, rIdx);
        const pa = toPx(ax, az);
        const pb = toPx(bx, bz);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = 'rgba(235, 212, 202, 0.58)';
        ctx.lineWidth = Math.max(3.6, (hw * 2 + 4) * scale);
        ctx.stroke();
      }
      // Cerulean river channel widening smoothly behind Blighted Marsh into the Coral Coast estuary
      for (let i = 0; i < rev.points.length - 1; i++) {
        const [ax, az] = rev.points[i];
        const [bx, bz] = rev.points[i + 1];
        const midX = (ax + bx) * 0.5;
        const midZ = (az + bz) * 0.5;
        const hw = getRockyRiverHalfWidthAt(rev.halfWidth, midX, midZ, rIdx);
        const pa = toPx(ax, az);
        const pb = toPx(bx, bz);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = midZ < -390 ? 'rgba(54, 152, 186, 0.88)' : 'rgba(72, 134, 186, 0.9)';
        ctx.lineWidth = Math.max(2.0, hw * 2 * scale);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const rdo of ROCKY_DESERT_OUTCROPS) {
      if (rdo.kind === 'river_boulder') continue;
      const op = toPx(rdo.x, rdo.z);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(-rdo.rotY);
      ctx.fillStyle = rdo.kind === 'desert_butte' ? 'rgba(108, 116, 128, 0.88)' : 'rgba(130, 138, 148, 0.82)';
      ctx.strokeStyle = 'rgba(66, 168, 232, 0.72)';
      ctx.lineWidth = 0.8;
      const rw = Math.max(2.8, rdo.rx * 1.45 * scale);
      const rd = Math.max(2.4, rdo.rz * 1.45 * scale);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }

    // 2m. NNW Crimson Fungal Ravine Wet Basalt Monoliths & Hero Fungal Spire Cathedral Groves
    for (const fbo of FUNGAL_BASALT_OUTCROPS) {
      const op = toPx(fbo.x, fbo.z);
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(-fbo.rotY);
      ctx.fillStyle = fbo.kind === 'basalt_monolith' ? 'rgba(26, 32, 42, 0.92)' : 'rgba(42, 48, 58, 0.84)';
      ctx.strokeStyle = 'rgba(232, 42, 78, 0.85)';
      ctx.lineWidth = 0.9;
      const rw = Math.max(2.6, fbo.rx * 1.45 * scale);
      const rd = Math.max(2.4, fbo.rz * 1.45 * scale);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.strokeRect(-rw * 0.5, -rd * 0.5, rw, rd);
      ctx.restore();
    }
    for (const fhg of FUNGAL_HERO_GROVES) {
      const gp = toPx(fhg.x, fhg.z);
      ctx.save();
      ctx.fillStyle = 'rgba(238, 240, 246, 0.72)';
      ctx.strokeStyle = 'rgba(242, 52, 92, 0.92)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, Math.max(2.0, 3.2 * fhg.scale * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Major Derelict World Structures (Viaducts, Comms Arrays, Crash Hulls, Monolith Gates, Silos)
    for (const st of WORLD_STRUCTURES) {
      const p = toPx(st.x, st.z);
      const accent = ACCENT_HEX[st.accent];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(st.rotY);
      ctx.fillStyle = 'rgba(20, 24, 31, 0.82)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 0.9;
      if (st.kind === 'crash_hull') {
        ctx.fillRect(-4.5, -2.0, 9.0, 4.0);
        ctx.strokeRect(-4.5, -2.0, 9.0, 4.0);
      } else if (st.kind === 'monolith_gate') {
        ctx.beginPath();
        ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(-2.8, -2.8, 5.6, 5.6);
        ctx.strokeRect(-2.8, -2.8, 5.6, 5.6);
      }
      ctx.restore();
    }
  }

  /** Recomposites the Unexplored Topography + Explored Biome layers through the soft Fog-of-War mask. */
  private ensureComposite(): void {
    this.ensureBaked();
    if (
      this.lastFogVersion === this.tracker.fogVersion &&
      this.lastContoursLayer === this.layers.contours
    ) {
      return;
    }
    this.lastFogVersion = this.tracker.fogVersion;
    this.lastContoursLayer = this.layers.contours;

    // 1. Update pre-allocated FOG_GRID_SIZE x FOG_GRID_SIZE fog alpha mask (zero per-update GC allocations)
    const maskImg = this.fogMaskImgData;
    const md = maskImg.data;
    const fg = this.tracker.fogGrid;
    for (let i = 0; i < fg.length; i++) {
      const o = i * 4;
      md[o] = 255;
      md[o + 1] = 255;
      md[o + 2] = 255;
      md[o + 3] = fg[i];
    }
    this.fogMaskCtx.putImageData(maskImg, 0, 0);

    // 2. Mask explored biome map with bilinearly smoothed fog alpha
    const sCtx = this.scratchExploredCtx;
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.clearRect(0, 0, BAKE_SIZE, BAKE_SIZE);
    sCtx.imageSmoothingEnabled = true;
    sCtx.drawImage(
      this.layers.contours ? this.exploredCanvas : this.exploredNoContourCanvas,
      0,
      0
    );
    sCtx.globalCompositeOperation = 'destination-in';
    sCtx.drawImage(this.fogMaskCanvas, 0, 0, BAKE_SIZE, BAKE_SIZE);
    sCtx.globalCompositeOperation = 'source-over';

    // 3. Draw unexplored general topography base, then composite revealed biomes on top
    const cCtx = this.compositeCtx;
    cCtx.globalCompositeOperation = 'source-over';
    cCtx.drawImage(
      this.layers.contours ? this.unexploredCanvas : this.unexploredNoContourCanvas,
      0,
      0
    );
    cCtx.drawImage(this.scratchExploredCanvas, 0, 0);

    // 4. Paint a subtle tactical recon frontier ring along the fog boundary (reusing pre-allocated buffer)
    const frontierImg = this.fogFrontierImgData;
    const fd = frontierImg.data;
    for (let i = 0; i < fg.length; i++) {
      const v = fg[i];
      const o = i * 4;
      if (v > 32 && v < 195) {
        const edgeStrength = 1 - Math.abs(v - 114) / 82;
        fd[o] = 21;   // Bio-Teal recon frontier tint
        fd[o + 1] = 212;
        fd[o + 2] = 182;
        fd[o + 3] = clampByte(edgeStrength * 72);
      } else {
        fd[o + 3] = 0;
      }
    }
    this.fogMaskCtx.putImageData(frontierImg, 0, 0);
    cCtx.save();
    cCtx.imageSmoothingEnabled = true;
    cCtx.drawImage(this.fogMaskCanvas, 0, 0, BAKE_SIZE, BAKE_SIZE);
    cCtx.restore();
  }

  private getCachedIcon(resourceId: string): HTMLImageElement {
    let img = this.iconCache.get(resourceId);
    if (!img) {
      img = new Image();
      img.src = getItemIcon(resourceId);
      this.iconCache.set(resourceId, img);
    }
    return img;
  }

  private redrawImmediate(): void {
    if (!this.lastWorldState) return;
    this.render(
      this.lastWorldState,
      this.lastPlayerX,
      this.lastPlayerZ,
      this.lastPlayerYaw,
      performance.now() / 1000
    );
  }

  /** Renders the full tactical map into the viewport canvas. */
  public render(
    state: WorldState,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    nowSec: number
  ): void {
    this.lastWorldState = state;
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this.lastPlayerYaw = playerYaw;
    this.lastNowSec = nowSec;

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 4 || rect.height <= 4) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.ensureComposite();

    const ctx = this.canvas.getContext('2d')!;
    ctx.save();
    ctx.scale(dpr, dpr);

    const viewW = rect.width;
    const viewH = rect.height;
    const ppm = this.getPixelsPerMeter(viewW, viewH);

    // 0. Background tactical void
    ctx.fillStyle = '#0d1118';
    ctx.fillRect(0, 0, viewW, viewH);

    // 1. Draw composited Topography + Fog-of-War + Explored Biomes
    const topLeft = this.worldToScreen(-MAP_HALF_SPAN, -MAP_HALF_SPAN, viewW, viewH);
    const mapPxSize = MAP_WORLD_SPAN * ppm;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.compositeCanvas, topLeft.sx, topLeft.sy, mapPxSize, mapPxSize);

    // 2. Subtle tactical 50m coordinate grid overlay
    this.drawCoordinateGrid(ctx, viewW, viewH, ppm);

    // 3. Discovered Biome Region Labels (fade in cleanly once explored!)
    this.drawBiomeLabels(ctx, viewW, viewH);

    // 4. Player Factory Infrastructure (structures, machines, belts, power lines, ziplines)
    if (this.layers.factory) {
      this.drawFactoryOverlay(ctx, state, viewW, viewH, ppm);
    }

    // 5. Explored Marathon Corporate Outposts
    if (this.layers.outposts) {
      this.drawOutpostsOverlay(ctx, viewW, viewH);
    }

    // 6. Active Expanding Telemetry Pulse Scan Wave
    this.drawScanWaveOverlay(ctx, viewW, viewH, ppm, nowSec);

    // 7. Pulse-Scanned Resource Nodes (ALWAYS visible once scanned, even over unexplored topo!)
    if (this.layers.resources) {
      this.drawScannedNodesOverlay(ctx, viewW, viewH, nowSec);
    }

    // 7b. Active Tactical Radar Coverage Rings (RD-01), Live Combat Units & Dropped Salvage Boxes
    this.drawTacticalWarOverlay(ctx, state, playerX, playerZ, viewW, viewH, ppm, nowSec);

    // 8. Active Tactical Waypoint + dashed heading vector from Runner
    this.drawWaypointOverlay(ctx, playerX, playerZ, viewW, viewH, nowSec);

    // 9. Runner Position Marker + Forward View Cone
    this.drawRunnerMarker(ctx, playerX, playerZ, playerYaw, viewW, viewH);

    // 10. Dynamic scale bar & N-up indicator drawn cleanly on canvas corners
    this.drawScaleBar(ctx, viewW, viewH, ppm);

    ctx.restore();
  }

  private drawCoordinateGrid(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    ppm: number
  ): void {
    const gridStepM = ppm >= 2.2 ? 25 : ppm >= 1.1 ? 50 : ppm >= 0.45 ? 100 : 250;
    const minWorld = this.screenToWorld(0, 0, viewW, viewH);
    const maxWorld = this.screenToWorld(viewW, viewH, viewW, viewH);
    const startX = Math.max(-MAP_HALF_SPAN, Math.floor(minWorld.wx / gridStepM) * gridStepM);
    const endX = Math.min(MAP_HALF_SPAN, Math.ceil(maxWorld.wx / gridStepM) * gridStepM);
    const startZ = Math.max(-MAP_HALF_SPAN, Math.floor(minWorld.wz / gridStepM) * gridStepM);
    const endZ = Math.min(MAP_HALF_SPAN, Math.ceil(maxWorld.wz / gridStepM) * gridStepM);

    ctx.save();
    ctx.strokeStyle = 'rgba(210, 228, 240, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let wx = startX; wx <= endX; wx += gridStepM) {
      const { sx } = this.worldToScreen(wx, 0, viewW, viewH);
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, viewH);
    }
    for (let wz = startZ; wz <= endZ; wz += gridStepM) {
      const { sy } = this.worldToScreen(0, wz, viewW, viewH);
      ctx.moveTo(0, sy);
      ctx.lineTo(viewW, sy);
    }
    ctx.stroke();

    // Subtle origin crosshair at (0,0)
    const origin = this.worldToScreen(0, 0, viewW, viewH);
    if (origin.sx > -20 && origin.sx < viewW + 20 && origin.sy > -20 && origin.sy < viewH + 20) {
      ctx.strokeStyle = 'rgba(184, 230, 23, 0.25)';
      ctx.beginPath();
      ctx.moveTo(origin.sx - 6, origin.sy);
      ctx.lineTo(origin.sx + 6, origin.sy);
      ctx.moveTo(origin.sx, origin.sy - 6);
      ctx.lineTo(origin.sx, origin.sy + 6);
      ctx.stroke();
    }

    // Cardinal direction labels along edges
    if (ppm > 0) {
      ctx.font = '700 10px Consolas, monospace';
      ctx.fillStyle = 'rgba(184, 230, 23, 0.72)';
      ctx.textAlign = 'center';
      ctx.fillText('N', viewW * 0.5, 14);
      ctx.fillStyle = 'rgba(200, 214, 228, 0.52)';
      ctx.fillText('S', viewW * 0.5, viewH - 6);
      ctx.textAlign = 'left';
      ctx.fillText('W', 8, viewH * 0.5 + 3);
      ctx.textAlign = 'right';
      ctx.fillText('E', viewW - 8, viewH * 0.5 + 3);
    }
    ctx.restore();
  }

  private drawBiomeLabels(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    ctx.save();
    ctx.font = '700 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const biomeId of BIOME_ORDER) {
      if (!this.tracker.isBiomeDiscovered(biomeId)) continue;
      const meta = BIOME_MAP_META[biomeId];
      const pos = this.worldToScreen(meta.anchorX, meta.anchorZ, viewW, viewH);
      if (pos.sx < -80 || pos.sx > viewW + 80 || pos.sy < -30 || pos.sy > viewH + 30) continue;

      const text = meta.shortName;
      const w = ctx.measureText(text).width + 14;
      ctx.fillStyle = 'rgba(13, 18, 25, 0.68)';
      ctx.strokeStyle = `${meta.color}88`;
      ctx.lineWidth = 1;
      ctx.fillRect(pos.sx - w * 0.5, pos.sy - 9, w, 18);
      ctx.strokeRect(pos.sx - w * 0.5, pos.sy - 9, w, 18);

      ctx.fillStyle = '#e8eef5';
      ctx.fillText(text, pos.sx, pos.sy + 0.5);
    }
    ctx.restore();
  }

  private drawFactoryOverlay(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    viewW: number,
    viewH: number,
    ppm: number
  ): void {
    ctx.save();

    // 1. Architectural Structures (4m x 4m footprints)
    const structSizePx = Math.max(2.5, STRUCTURE_SIZE * ppm);
    for (const st of Object.values(state.structures)) {
      const center = getStructureWorldCenter(st.gx, st.gz);
      const p = this.worldToScreen(center.cx, center.cz, viewW, viewH);
      if (p.sx < -20 || p.sx > viewW + 20 || p.sy < -20 || p.sy > viewH + 20) continue;

      if (st.slot === 'floor') {
        ctx.fillStyle =
          st.type === 'glass_foundation'
            ? 'rgba(56, 189, 248, 0.32)'
            : st.type === 'ramp'
              ? 'rgba(148, 163, 184, 0.42)'
              : 'rgba(100, 116, 139, 0.45)';
        ctx.fillRect(p.sx - structSizePx * 0.5, p.sy - structSizePx * 0.5, structSizePx, structSizePx);
        if (structSizePx >= 6) {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
          ctx.lineWidth = 0.7;
          ctx.strokeRect(p.sx - structSizePx * 0.5, p.sy - structSizePx * 0.5, structSizePx, structSizePx);
        }
      } else {
        ctx.strokeStyle =
          st.type === 'blast_door'
            ? '#f97316'
            : st.type === 'armored_fence'
              ? '#22d3ee'
              : '#dce4ec';
        ctx.lineWidth = Math.max(1.2, structSizePx * 0.14);
        const h = structSizePx * 0.5;
        ctx.beginPath();
        if (st.dir === 0) {
          ctx.moveTo(p.sx - h, p.sy - h);
          ctx.lineTo(p.sx + h, p.sy - h);
        } else if (st.dir === 1) {
          ctx.moveTo(p.sx + h, p.sy - h);
          ctx.lineTo(p.sx + h, p.sy + h);
        } else if (st.dir === 2) {
          ctx.moveTo(p.sx - h, p.sy + h);
          ctx.lineTo(p.sx + h, p.sy + h);
        } else {
          ctx.moveTo(p.sx - h, p.sy - h);
          ctx.lineTo(p.sx - h, p.sy + h);
        }
        ctx.stroke();
      }
    }

    // 2. Power Lines (glowing Acid-Lime network cables)
    ctx.strokeStyle = 'rgba(184, 230, 23, 0.65)';
    ctx.lineWidth = Math.max(1, Math.min(2, ppm * 0.45));
    ctx.beginPath();
    for (const line of state.powerLines) {
      const a = state.buildings[line.fromKey];
      const b = state.buildings[line.toKey];
      if (!a || !b) continue;
      const pa = this.worldToScreen(a.gx * TILE_SIZE, a.gz * TILE_SIZE, viewW, viewH);
      const pb = this.worldToScreen(b.gx * TILE_SIZE, b.gz * TILE_SIZE, viewW, viewH);
      ctx.moveTo(pa.sx, pa.sy);
      ctx.lineTo(pb.sx, pb.sy);
    }
    ctx.stroke();

    // 3. Ziplines (bright tactical cyan traversal lines)
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = Math.max(1.2, Math.min(2.4, ppm * 0.5));
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (const z of state.ziplines) {
      const pa = this.worldToScreen(z.startX, z.startZ, viewW, viewH);
      const pb = this.worldToScreen(z.endX, z.endZ, viewW, viewH);
      ctx.moveTo(pa.sx, pa.sy);
      ctx.lineTo(pb.sx, pb.sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. Factory Machines, Belts, Pipes & Storage
    const tilePx = Math.max(2.2, TILE_SIZE * ppm);
    for (const b of Object.values(state.buildings)) {
      const p = this.worldToScreen(b.gx * TILE_SIZE, b.gz * TILE_SIZE, viewW, viewH);
      if (p.sx < -16 || p.sx > viewW + 16 || p.sy < -16 || p.sy > viewH + 16) continue;

      const def = BUILDINGS[b.type];
      const cat = def?.category;
      let fill = '#e2e8f0';
      let size = tilePx * 1.15;

      if (b.type.startsWith('belt') || b.type === 'pipe' || b.type === 'splitter' || b.type === 'merger') {
        fill = b.type === 'pipe' ? '#38bdf8' : '#94a3b8';
        size = Math.max(1.8, tilePx * 0.72);
      } else if (cat === 'power') {
        fill = '#b8e617';
        size = Math.max(3, tilePx * 1.25);
      } else if (cat === 'extraction') {
        fill = '#f97316';
        size = Math.max(3.5, tilePx * 1.45);
      } else if (cat === 'special') {
        fill = '#e62e4d';
        size = Math.max(4.5, tilePx * 1.8);
      } else if (cat === 'storage') {
        fill = '#f8fafc';
        size = Math.max(3.2, tilePx * 1.3);
      } else {
        fill = '#15d4b6';
        size = Math.max(3.5, tilePx * 1.45);
      }

      ctx.fillStyle = fill;
      ctx.fillRect(p.sx - size * 0.5, p.sy - size * 0.5, size, size);
      if (size >= 5) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(p.sx - size * 0.5, p.sy - size * 0.5, size, size);
      }
    }

    ctx.restore();
  }

  private drawOutpostsOverlay(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    ctx.save();
    ctx.font = '700 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const op of MARATHON_OUTPOSTS) {
      if (!this.tracker.isExplored(op.x, op.z, 0.25)) continue;
      const p = this.worldToScreen(op.x, op.z, viewW, viewH);
      if (p.sx < -30 || p.sx > viewW + 30 || p.sy < -30 || p.sy > viewH + 30) continue;

      const accent = ACCENT_HEX[op.accent];
      // Outpost bunker square
      ctx.fillStyle = 'rgba(16, 20, 28, 0.9)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.fillRect(p.sx - 7, p.sy - 7, 14, 14);
      ctx.strokeRect(p.sx - 7, p.sy - 7, 14, 14);

      // Inner accent corner dot
      ctx.fillStyle = accent;
      ctx.fillRect(p.sx - 2, p.sy - 2, 4, 4);

      // Callsign pill below outpost
      ctx.fillStyle = 'rgba(13, 18, 26, 0.86)';
      ctx.fillRect(p.sx - 14, p.sy + 9, 28, 12);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(op.code, p.sx, p.sy + 15.5);
    }
    ctx.restore();
  }

  private drawScanWaveOverlay(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    ppm: number,
    nowSec: number
  ): void {
    const wave = this.tracker.getScanWave();
    if (!wave) return;

    let alpha = 0.78;
    if (!wave.active && wave.completedAtSec !== null) {
      const elapsed = nowSec - wave.completedAtSec;
      if (elapsed > 3.5) return;
      alpha = Math.max(0, 1 - elapsed / 3.5) * 0.45;
    }

    const origin = this.worldToScreen(wave.originX, wave.originZ, viewW, viewH);
    const radiusPx = wave.currentRadius * ppm;
    if (radiusPx < 2) return;

    ctx.save();
    const grad = ctx.createRadialGradient(
      origin.sx,
      origin.sy,
      Math.max(0, radiusPx - 26),
      origin.sx,
      origin.sy,
      radiusPx
    );
    grad.addColorStop(0, 'rgba(21, 212, 182, 0)');
    grad.addColorStop(0.75, `rgba(21, 212, 182, ${(alpha * 0.18).toFixed(3)})`);
    grad.addColorStop(1, `rgba(184, 230, 23, ${(alpha * 0.55).toFixed(3)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(origin.sx, origin.sy, radiusPx, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(origin.sx, origin.sy, radiusPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawScannedNodesOverlay(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    nowSec: number
  ): void {
    const nodes = this.tracker.getScannedNodes();
    if (nodes.length === 0) return;

    ctx.save();
    for (const node of nodes) {
      const p = this.worldToScreen(node.wx, node.wz, viewW, viewH);
      if (p.sx < -28 || p.sx > viewW + 28 || p.sy < -28 || p.sy > viewH + 28) continue;

      const age = Math.max(0, nowSec - node.lastScannedAtSec);
      const isFresh = age < 45;

      // Animated sonar pulse ripple for freshly scanned nodes
      if (isFresh) {
        const phase = ((nowSec * 1.15 + node.wx * 0.03) % 1);
        const rippleR = 9 + phase * 15;
        const rippleAlpha = (1 - phase) * 0.72;
        ctx.strokeStyle = node.color;
        ctx.globalAlpha = rippleAlpha;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, rippleR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Outer hexagonal tactical beacon frame
      const r = isFresh ? 10.5 : 8.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const hx = p.sx + Math.cos(ang) * r;
        const hy = p.sy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(13, 18, 25, 0.92)';
      ctx.fill();
      ctx.strokeStyle = node.purity === 'pure' ? '#b8e617' : node.color;
      ctx.lineWidth = node.purity === 'pure' ? 2.0 : 1.5;
      ctx.stroke();

      // Item icon inside hex beacon (fallback to crisp colored dot while image loads)
      const img = this.getCachedIcon(node.resource);
      if (img.complete && img.naturalWidth > 0) {
        const iconSize = isFresh ? 13 : 11;
        ctx.drawImage(img, p.sx - iconSize * 0.5, p.sy - iconSize * 0.5, iconSize, iconSize);
      } else {
        ctx.fillStyle = node.color;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Purity pip in top-right of badge
      if (node.purity === 'pure') {
        ctx.fillStyle = '#b8e617';
        ctx.beginPath();
        ctx.arc(p.sx + r * 0.7, p.sy - r * 0.7, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Compact name label when zoomed in or freshly scanned
      if (this.zoom >= 1.85 || (isFresh && age < 22)) {
        const label = node.name.replace(/\s+(Ore|Vein|Deposit)$/i, '').toUpperCase();
        ctx.font = '700 8.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(12, 16, 22, 0.84)';
        ctx.fillRect(p.sx - tw * 0.5, p.sy + r + 2, tw, 12);
        ctx.fillStyle = '#eef2f6';
        ctx.fillText(label, p.sx, p.sy + r + 4);
      }
    }
    ctx.restore();
  }

  private drawTacticalWarOverlay(
    ctx: CanvasRenderingContext2D,
    state: WorldState,
    playerX: number,
    playerZ: number,
    viewW: number,
    viewH: number,
    ppm: number,
    nowSec: number
  ): void {
    ctx.save();

    // 1. Powered RD-01 Tactical Radar Tower 240m coverage rings + rotating sweep beam
    const radars = getActiveRadarTowers(state, 'player');
    for (const r of radars) {
      const p = this.worldToScreen(r.cx, r.cz, viewW, viewH);
      const radPx = r.rangeM * ppm;

      ctx.fillStyle = 'rgba(21, 212, 182, 0.065)';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, radPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(21, 212, 182, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, radPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating radar sweep line
      const angle = (nowSec * 1.15) % (Math.PI * 2);
      ctx.strokeStyle = 'rgba(21, 212, 182, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(p.sx + Math.cos(angle) * radPx, p.sy + Math.sin(angle) * radPx);
      ctx.stroke();

      // Tower center diamond badge
      ctx.fillStyle = '#15d4b6';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0d1118';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 1a. Friendly HT-155 Heavy Artillery Battery Range Rings (45m–420m) & Active Fire Mission Lines
    const batteries = getActiveArtilleryBatteries(state, this.activeTeamId);
    for (const bat of batteries) {
      const p = this.worldToScreen(bat.cx, bat.cz, viewW, viewH);
      const maxPx = bat.maxRangeM * ppm;
      const minPx = bat.minRangeM * ppm;
      const powered = bat.building.powerStatus === 'powered';
      const armed = powered && getActiveArtilleryShellProfile(bat.building) !== null;
      const shells = getArtilleryTotalShells(bat.building);

      ctx.fillStyle = this.artilleryTargetMode
        ? armed
          ? 'rgba(249, 115, 22, 0.11)'
          : 'rgba(148, 163, 184, 0.05)'
        : 'rgba(249, 115, 22, 0.045)';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, maxPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = armed
        ? this.artilleryTargetMode
          ? 'rgba(249, 115, 22, 0.88)'
          : 'rgba(249, 115, 22, 0.52)'
        : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = this.artilleryTargetMode ? 1.8 : 1.25;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, maxPx, 0, Math.PI * 2);
      ctx.stroke();

      // Inner minimum-range deadzone ring
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, minPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Active manual fire mission vector + pulsing target crosshairs
      if (
        (bat.building.artillerySalvoRemaining ?? 0) > 0 &&
        bat.building.artilleryTargetX !== undefined &&
        bat.building.artilleryTargetZ !== undefined
      ) {
        const tp = this.worldToScreen(bat.building.artilleryTargetX, bat.building.artilleryTargetZ, viewW, viewH);
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        ctx.lineTo(tp.sx, tp.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        const retR = 9 + Math.sin(nowSec * 8) * 2;
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tp.sx, tp.sy, retR, 0, Math.PI * 2);
        ctx.moveTo(tp.sx - retR - 4, tp.sy);
        ctx.lineTo(tp.sx + retR + 4, tp.sy);
        ctx.moveTo(tp.sx, tp.sy - retR - 4);
        ctx.lineTo(tp.sx, tp.sy + retR + 4);
        ctx.stroke();
      }

      // Battery center orange icon badge
      ctx.fillStyle = armed ? '#f97316' : '#64748b';
      ctx.strokeStyle = '#0d1118';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (this.artilleryTargetMode || this.zoom >= 1.55) {
        const lbl = `HT-155 [${shells}]`;
        ctx.font = '700 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tw = ctx.measureText(lbl).width + 8;
        ctx.fillStyle = 'rgba(14, 18, 26, 0.88)';
        ctx.fillRect(p.sx - tw * 0.5, p.sy + 7, tw, 12);
        ctx.fillStyle = armed ? '#fb923c' : '#94a3b8';
        ctx.fillText(lbl, p.sx, p.sy + 9);
      }
    }

    // 1a-ii. Live In-Flight Parabolic Artillery Shells
    for (const sh of state.artilleryShells ?? []) {
      const sp = this.worldToScreen(sh.startX, sh.startZ, viewW, viewH);
      const tp = this.worldToScreen(sh.targetX, sh.targetZ, viewW, viewH);
      const cp = this.worldToScreen(sh.x, sh.z, viewW, viewH);
      const col = sh.color || '#f97316';

      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(sp.sx, sp.sy);
      ctx.lineTo(tp.sx, tp.sy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Splash impact zone preview circle
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(tp.sx, tp.sy, Math.max(5, sh.splashRadius * ppm), 0, Math.PI * 2);
      ctx.stroke();

      // Moving shell comet blip
      ctx.fillStyle = '#fff7ed';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cp.sx, cp.sy, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 1a-iii. Friendly MS-01 Strategic Missile Silos, CIWS-01 85m Anti-Air Domes, In-Flight ICBMs & Fallout Zones
    const silos = getActiveMissileSilos(state, this.activeTeamId);
    for (const silo of silos) {
      const p = this.worldToScreen(silo.cx, silo.cz, viewW, viewH);
      const wh = MISSILE_WARHEAD_SPECS[silo.building.missileWarheadType ?? 'he'];
      ctx.fillStyle = silo.ready ? wh.accentColor : '#64748b';
      ctx.strokeStyle = '#0d1118';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy - 7.5);
      ctx.lineTo(p.sx + 6.5, p.sy + 5.5);
      ctx.lineTo(p.sx - 6.5, p.sy + 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (silo.ready || this.missileTargetMode || this.zoom >= 1.45) {
        const lbl = silo.ready ? `MS-01 [${wh.code} ARMED]` : `MS-01 [PREP]`;
        ctx.font = '700 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tw = ctx.measureText(lbl).width + 8;
        ctx.fillStyle = 'rgba(14, 18, 26, 0.9)';
        ctx.fillRect(p.sx - tw * 0.5, p.sy + 7, tw, 12);
        ctx.fillStyle = silo.ready ? wh.accentColor : '#94a3b8';
        ctx.fillText(lbl, p.sx, p.sy + 9);
      }
    }

    // CIWS-01 Point-Defense 85m Anti-Air Intercept Domes (Player = Cyan, UESC = Crimson when visible)
    for (const b of Object.values(state.buildings)) {
      if (b.type !== 'point_defense') continue;
      const isFriendly = (b.teamId ?? 'player') === 'player';
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      if (!isFriendly && !this.tracker.isExplored(c.cx, c.cz, 0.2) && !isPointInRadarCoverage(state, c.cx, c.cz, 'player')) {
        continue;
      }
      const p = this.worldToScreen(c.cx, c.cz, viewW, viewH);
      const rPx = CIWS_RANGE_M * ppm;
      const empOff = (b.empDisabledSec ?? 0) > 0;
      ctx.strokeStyle = empOff
        ? 'rgba(148, 163, 184, 0.35)'
        : isFriendly
          ? 'rgba(56, 189, 248, 0.52)'
          : 'rgba(255, 42, 85, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // SG-01 Shield Generator Adjustable Force-Field Domes (Bio-Teal translucent fill + perimeter ring)
    for (const b of Object.values(state.buildings)) {
      if (b.type !== 'shield_generator') continue;
      const isFriendly = (b.teamId ?? 'player') === 'player';
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      if (!isFriendly && !this.tracker.isExplored(c.cx, c.cz, 0.2) && !isPointInRadarCoverage(state, c.cx, c.cz, 'player')) {
        continue;
      }
      const p = this.worldToScreen(c.cx, c.cz, viewW, viewH);
      const targetR = clampShieldRadiusM(b.shieldRadiusM ?? SHIELD_DEFAULT_RADIUS_M);
      const activeR = (b.shieldCurrentRadiusM ?? 0) >= 6 ? b.shieldCurrentRadiusM! : targetR;
      const isOnline =
        b.powerStatus === 'powered' &&
        (b.empDisabledSec ?? 0) <= 0 &&
        (b.shieldRebootSec ?? 0) <= 0 &&
        (b.shieldHp ?? 0) > 0;
      const rPx = activeR * ppm;
      if (isOnline) {
        ctx.fillStyle = isFriendly ? 'rgba(24, 216, 192, 0.13)' : 'rgba(224, 36, 70, 0.13)';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isFriendly ? 'rgba(24, 216, 192, 0.85)' : 'rgba(255, 51, 92, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, rPx, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (rPx >= 14) {
        ctx.fillStyle = isOnline ? '#38f5e0' : '#94a3b8';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SG-01 ${targetR}m`, p.sx, p.sy - rPx - 4);
      }
    }

    // In-Flight Strategic Missiles (ICBM arcs + MIRV branching trajectories + blast radius rings!)
    for (const m of state.strategicMissiles ?? []) {
      const sp = this.worldToScreen(m.startX, m.startZ, viewW, viewH);
      const tp = this.worldToScreen(m.targetX, m.targetZ, viewW, viewH);
      const cp = this.worldToScreen(m.x, m.z, viewW, viewH);
      const col = m.color || '#e62e4d';
      const hasSubs = !m.isSubmunition && Array.isArray(m.subTargets) && m.subTargets.length > 0;

      if (hasSubs && m.subTargets) {
        const splitX = m.startX + (m.targetX - m.startX) * (m.splitFlightU ?? 0.5);
        const splitZ = m.startZ + (m.targetZ - m.startZ) * (m.splitFlightU ?? 0.5);
        const splitP = this.worldToScreen(splitX, splitZ, viewW, viewH);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(sp.sx, sp.sy);
        ctx.lineTo(splitP.sx, splitP.sy);
        ctx.stroke();

        ctx.lineWidth = 1.6;
        for (const st of m.subTargets) {
          const stp = this.worldToScreen(st.x, st.z, viewW, viewH);
          ctx.beginPath();
          ctx.moveTo(splitP.sx, splitP.sy);
          ctx.lineTo(stp.sx, stp.sy);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        const subPx = Math.max(5, CLUSTER_SUBMUNITION_SPLASH_M * ppm);
        for (let si = 0; si < m.subTargets.length; si++) {
          const stp = this.worldToScreen(m.subTargets[si].x, m.subTargets[si].z, viewW, viewH);
          ctx.fillStyle = `${col}26`;
          ctx.beginPath();
          ctx.arc(stp.sx, stp.sy, subPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(stp.sx, stp.sy, subPx, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = col;
        ctx.lineWidth = m.isSubmunition ? 1.8 : 2.4;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(sp.sx, sp.sy);
        ctx.lineTo(tp.sx, tp.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target blast radius & pulsing crosshair
        const blastPx = Math.max(m.isSubmunition ? 5 : 8, m.splashRadius * ppm);
        ctx.fillStyle = `${col}22`;
        ctx.beginPath();
        ctx.arc(tp.sx, tp.sy, blastPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tp.sx, tp.sy, blastPx, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Moving ICBM / MIRV submunition marker
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = col;
      ctx.lineWidth = m.isSubmunition ? 1.9 : 2.4;
      ctx.beginPath();
      ctx.arc(cp.sx, cp.sy, m.isSubmunition ? 3.8 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Active Tactical Fission Fallout Zones (glowing pulsing Acid-Lime hazard domes!)
    for (const fz of state.falloutZones ?? []) {
      const fp = this.worldToScreen(fz.x, fz.z, viewW, viewH);
      const rPx = fz.radius * ppm;
      const pulse = 0.75 + 0.25 * Math.sin(nowSec * 4.5);
      ctx.fillStyle = `rgba(184, 230, 23, ${(0.14 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(fp.sx, fp.sy, rPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(184, 230, 23, ${(0.75 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(fp.sx, fp.sy, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const lbl = `☢ FALLOUT ${Math.ceil(fz.remainingSec)}s`;
      ctx.font = '700 8.5px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#b8e617';
      ctx.fillText(lbl, fp.sx, fp.sy);
    }

    // 1b. Hostile UESC Sector 07 HQ & Forward Extractor Territory Rings (Signal Crimson!)
    for (const b of Object.values(state.buildings)) {
      if ((b.teamId ?? 'player') !== 'uesc') continue;
      if (b.type !== 'uesc_command_core' && b.type !== 'uesc_node_extractor') continue;
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const isCore = b.type === 'uesc_command_core';
      const visible =
        isCore ||
        this.tracker.isExplored(c.cx, c.cz, 0.2) ||
        isPointInRadarCoverage(state, c.cx, c.cz, 'player');
      if (!visible) continue;

      const p = this.worldToScreen(c.cx, c.cz, viewW, viewH);
      const radiusM = isCore ? 120 : 52;
      const radPx = radiusM * ppm;

      ctx.fillStyle = isCore ? 'rgba(230, 46, 77, 0.11)' : 'rgba(230, 46, 77, 0.08)';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, radPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isCore ? 'rgba(255, 42, 85, 0.72)' : 'rgba(230, 46, 77, 0.55)';
      ctx.lineWidth = isCore ? 1.8 : 1.2;
      ctx.setLineDash(isCore ? [8, 4] : [4, 4]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, radPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crimson HQ / Extractor diamond icon + label
      const r = isCore ? 7.5 : 5.2;
      ctx.fillStyle = '#ff2a55';
      ctx.strokeStyle = '#0d1118';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy - r);
      ctx.lineTo(p.sx + r, p.sy);
      ctx.lineTo(p.sx, p.sy + r);
      ctx.lineTo(p.sx - r, p.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isCore || this.zoom >= 1.45) {
        const lbl = isCore ? 'HQ-07 // UESC SECTOR 07' : 'EX-07 // UESC RIG';
        ctx.font = '700 8.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const tw = ctx.measureText(lbl).width + 10;
        ctx.fillStyle = 'rgba(20, 10, 14, 0.88)';
        ctx.strokeStyle = 'rgba(255, 42, 85, 0.7)';
        ctx.lineWidth = 1;
        ctx.fillRect(p.sx - tw * 0.5, p.sy + r + 3, tw, 13);
        ctx.strokeRect(p.sx - tw * 0.5, p.sy + r + 3, tw, 13);
        ctx.fillStyle = '#ff6b81';
        ctx.fillText(lbl, p.sx, p.sy + r + 5);
      }
    }

    // 2. Dropped 50% Salvage Boxes (Signal Orange square markers)
    for (const crate of state.salvageCrates ?? []) {
      const p = this.worldToScreen(crate.x, crate.z, viewW, viewH);
      if (p.sx < -12 || p.sx > viewW + 12 || p.sy < -12 || p.sy > viewH + 12) continue;
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#0d1118';
      ctx.lineWidth = 1.4;
      ctx.fillRect(p.sx - 4, p.sy - 4, 8, 8);
      ctx.strokeRect(p.sx - 4, p.sy - 4, 8, 8);
    }

    // 3. Live Combat Units: Active-team units ALWAYS visible; opposing units visible in Radar coverage, within 68m, or in Dev Summon/UESC Sandbox view
    const drawnPatrolZones = new Set<string>();
    const pxPerMeterForOrders = this.getPixelsPerMeter(viewW, viewH);
    const playerScreenPos = this.worldToScreen(playerX, playerZ, viewW, viewH);
    for (const u of Object.values(state.enemies)) {
      const team = getUnitTeam(u);
      const isFriendly = team === 'player';
      const isControlled = team === this.activeTeamId;
      const nearPlayer = Math.hypot(u.x - playerX, u.z - playerZ) <= 68;
      const inRadar =
        isFriendly ||
        isControlled ||
        this.devSummonMode ||
        nearPlayer ||
        isPointInRadarCoverage(state, u.x, u.z, this.activeTeamId);
      if (!inRadar) continue;

      const p = this.worldToScreen(u.x, u.z, viewW, viewH);
      if (p.sx < -16 || p.sx > viewW + 16 || p.sy < -16 || p.sy > viewH + 16) continue;

      if (isFriendly) {
        const isSelected = this.selectedUnitIds.has(u.id);
        // Draw active Patrol Area perimeter ring (deduplicated per center+radius)
        if (u.orderMode === 'patrol') {
          const pRad = Math.max(10, u.orderPatrolRadius ?? u.patrolRadius ?? 24);
          const pzKey = `${Math.round(u.homeX / 2)},${Math.round(u.homeZ / 2)},${Math.round(pRad)}`;
          if (!drawnPatrolZones.has(pzKey)) {
            drawnPatrolZones.add(pzKey);
            const ctr = this.worldToScreen(u.homeX, u.homeZ, viewW, viewH);
            const rPx = pRad * pxPerMeterForOrders;
            ctx.fillStyle = 'rgba(21, 212, 182, 0.08)';
            ctx.beginPath();
            ctx.arc(ctr.sx, ctr.sy, rPx, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(21, 212, 182, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.arc(ctr.sx, ctr.sy, rPx, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(21, 212, 182, 0.9)';
            ctx.font = 'bold 9px Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`PATROL ${Math.round(pRad)}m`, ctr.sx, ctr.sy - rPx - 4);
          }
        } else if (u.orderMode === 'follow') {
          // Subtle Acid-Lime escort tether toward player
          ctx.strokeStyle = isSelected ? 'rgba(184, 230, 23, 0.65)' : 'rgba(184, 230, 23, 0.28)';
          ctx.lineWidth = isSelected ? 1.5 : 1.0;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(playerScreenPos.sx, playerScreenPos.sy);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (u.orderMode === 'hold') {
          // Cyan hold-position anchor ticks
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 9.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Draw active order vector if marching to a waypoint
        if (u.orderX !== undefined && u.orderZ !== undefined) {
          const dest = this.worldToScreen(u.orderX, u.orderZ, viewW, viewH);
          const isAtk = u.orderMode === 'attack' || !u.orderMode;
          ctx.strokeStyle = isAtk
            ? isSelected
              ? 'rgba(249, 115, 22, 0.92)'
              : 'rgba(249, 115, 22, 0.52)'
            : isSelected
              ? 'rgba(21, 212, 182, 0.88)'
              : 'rgba(21, 212, 182, 0.48)';
          ctx.lineWidth = isSelected ? 1.8 : 1.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(dest.sx, dest.sy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = isAtk ? '#f97316' : '#15d4b6';
          ctx.beginPath();
          ctx.arc(dest.sx, dest.sy, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        const unitRad =
          u.kind === 'apex_mech'
            ? 6.8
            : u.kind === 'siege_walker'
              ? 5.8
              : u.kind === 'heavy_trooper'
                ? 5.4
                : u.kind === 'trooper'
                  ? 4.8
                  : 3.9;
        if (isSelected) {
          const pulse = 1 + 0.18 * Math.sin(nowSec * 8.0);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, (unitRad + 4.2) * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#b8e617';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, unitRad + 2.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle =
          u.kind === 'apex_mech' ? '#38bdf8' : u.kind === 'siege_walker' ? '#f97316' : '#b8e617';
        ctx.strokeStyle = '#0d1118';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, unitRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Hostile UESC diamond blip (pulses in combat; shows selection ring & order vector when controlled in Dev UESC mode!)
        const isSelected = this.selectedUnitIds.has(u.id);
        if (isSelected && u.orderX !== undefined && u.orderZ !== undefined) {
          const dest = this.worldToScreen(u.orderX, u.orderZ, viewW, viewH);
          ctx.strokeStyle = 'rgba(255, 51, 92, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(dest.sx, dest.sy);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const r =
          u.kind === 'apex_mech'
            ? 7.0
            : u.kind === 'siege_walker'
              ? 6.2
              : u.kind === 'heavy_trooper'
                ? 5.7
                : u.kind === 'trooper'
                  ? 4.7
                  : 4.1;
        if (isSelected) {
          const pulse = 1 + 0.18 * Math.sin(nowSec * 8.0);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, (r + 4.2) * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (u.kind === 'heavy_trooper' && (u.shieldHp ?? 0) > 0) {
          const sRatio = (u.shieldHp ?? 0) / Math.max(1, u.maxShieldHp ?? 180);
          ctx.strokeStyle = sRatio > 0.68 ? '#3b82f6' : sRatio > 0.28 ? '#ec4899' : '#ff1744';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r + 2.4, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (u.alertState === 'combat') {
          const pulse = 1 + 0.35 * Math.sin(nowSec * 7.5);
          ctx.strokeStyle = 'rgba(255, 42, 85, 0.6)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r * 1.6 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#ff2a55';
        ctx.strokeStyle = '#0d1118';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy - r);
        ctx.lineTo(p.sx + r, p.sy);
        ctx.lineTo(p.sx, p.sy + r);
        ctx.lineTo(p.sx - r, p.sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // 4. Expanding Acid-Lime Order Confirmation Pulse when units are dispatched
    if (this.orderPulse) {
      const age = nowSec - this.orderPulse.startedAt;
      if (age >= 0 && age <= 1.2) {
        const u = age / 1.2;
        const p = this.worldToScreen(this.orderPulse.wx, this.orderPulse.wz, viewW, viewH);
        ctx.strokeStyle = `rgba(184, 230, 23, ${(1 - u) * 0.92})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 6 + u * 26, 0, Math.PI * 2);
        ctx.stroke();
      } else if (age > 1.2) {
        this.orderPulse = null;
      }
    }

    // 4b. Expanding Signal-Orange Fire Mission Confirmation Pulse
    if (this.artilleryPulse) {
      const age = nowSec - this.artilleryPulse.startedAt;
      if (age >= 0 && age <= 1.4) {
        const u = age / 1.4;
        const p = this.worldToScreen(this.artilleryPulse.wx, this.artilleryPulse.wz, viewW, viewH);
        ctx.strokeStyle = `rgba(249, 115, 22, ${(1 - u) * 0.95})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 8 + u * 34, 0, Math.PI * 2);
        ctx.stroke();
      } else if (age > 1.4) {
        this.artilleryPulse = null;
      }
    }

    // 4c. Expanding Crimson Strategic Missile Launch Target Pulse
    if (this.missilePulse) {
      const age = nowSec - this.missilePulse.startedAt;
      if (age >= 0 && age <= 1.6) {
        const u = age / 1.6;
        const p = this.worldToScreen(this.missilePulse.wx, this.missilePulse.wz, viewW, viewH);
        ctx.strokeStyle = `rgba(230, 46, 77, ${(1 - u) * 0.98})`;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 10 + u * 44, 0, Math.PI * 2);
        ctx.stroke();
      } else if (age > 1.6) {
        this.missilePulse = null;
      }
    }

    // 4d. Live Cursor Preview Ring when placing a War Room Attack / Patrol / Hold / Rally order
    if (this.warOrderTargetMode !== null && this.hoverCursorScreen) {
      const { sx, sy } = this.hoverCursorScreen;
      const pxPerM = this.getPixelsPerMeter(viewW, viewH);
      if (this.warOrderTargetMode === 'patrol') {
        const rPx = this.warOrderPatrolRadiusM * pxPerM;
        ctx.fillStyle = 'rgba(21, 212, 182, 0.14)';
        ctx.beginPath();
        ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#15d4b6';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#15d4b6';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`CLICK TO SET PATROL (${this.warOrderPatrolRadiusM}m)`, sx, sy - rPx - 6);
      } else {
        const accent =
          this.warOrderTargetMode === 'attack'
            ? '#f97316'
            : this.warOrderTargetMode === 'hold'
              ? '#38bdf8'
              : '#b8e617';
        const tag =
          this.warOrderTargetMode === 'attack'
            ? 'CLICK TO ATTACK-MOVE'
            : this.warOrderTargetMode === 'hold'
              ? 'CLICK TO HOLD POSITION'
              : 'CLICK TO SET UF-01 RALLY';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(sx, sy, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx - 20, sy);
        ctx.lineTo(sx - 7, sy);
        ctx.moveTo(sx + 7, sy);
        ctx.lineTo(sx + 20, sy);
        ctx.moveTo(sx, sy - 20);
        ctx.lineTo(sx, sy - 7);
        ctx.moveTo(sx, sy + 7);
        ctx.lineTo(sx, sy + 20);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, sx, sy - 22);
      }
    }

    // 4e. Active 2-Step MIRV Cluster Strike Zone & 4 Precision Submunition Pins + Cursor Preview
    if (this.missileTargetMode) {
      const pxPerM = this.getPixelsPerMeter(viewW, viewH);
      const readySilos = this.lastWorldState
        ? getActiveMissileSilos(this.lastWorldState, this.activeTeamId).filter((s) => s.ready)
        : [];
      const nextWh = readySilos[0]?.building.missileWarheadType ?? 'he';

      if (this.clusterPlan) {
        const zp = this.worldToScreen(this.clusterPlan.zoneX, this.clusterPlan.zoneZ, viewW, viewH);
        const zonePx = CLUSTER_STRIKE_ZONE_RADIUS_M * pxPerM;
        ctx.save();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.10)';
        ctx.beginPath();
        ctx.arc(zp.sx, zp.sy, zonePx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff6a13';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([9, 5]);
        ctx.beginPath();
        ctx.arc(zp.sx, zp.sy, zonePx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const subPx = Math.max(6, CLUSTER_SUBMUNITION_SPLASH_M * pxPerM);
        this.clusterPlan.subTargets.forEach((pt, idx) => {
          const sp = this.worldToScreen(pt.x, pt.z, viewW, viewH);
          ctx.fillStyle = 'rgba(249, 115, 22, 0.26)';
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, subPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff6a13';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, subPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fed7aa';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`RV-${idx + 1}`, sp.sx, sp.sy + 3.5);
        });

        ctx.fillStyle = '#fdba74';
        ctx.font = 'bold 10.5px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `🎯 MIRV CLUSTER [${this.clusterPlan.subTargets.length}/${CLUSTER_SUBMUNITION_COUNT}] — CLICK ${CLUSTER_SUBMUNITION_COUNT - this.clusterPlan.subTargets.length} PRECISION TARGETS INSIDE 65m ZONE (RMB UNDO)`,
          zp.sx,
          zp.sy - zonePx - 8
        );
        ctx.restore();
      }

      if (this.hoverCursorScreen) {
        const { sx, sy } = this.hoverCursorScreen;
        ctx.save();
        if (nextWh === 'he' && this.clusterPlan) {
          const hw = this.screenToWorld(sx, sy, viewW, viewH);
          const inZone =
            Math.hypot(hw.wx - this.clusterPlan.zoneX, hw.wz - this.clusterPlan.zoneZ) <=
            CLUSTER_STRIKE_ZONE_RADIUS_M + 4;
          const rPx = Math.max(6, CLUSTER_SUBMUNITION_SPLASH_M * pxPerM);
          ctx.fillStyle = inZone ? 'rgba(249, 115, 22, 0.22)' : 'rgba(230, 46, 77, 0.18)';
          ctx.beginPath();
          ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = inZone ? '#ff6a13' : '#ff3355';
          ctx.lineWidth = 1.9;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = inZone ? '#fdba74' : '#ff8093';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            inZone
              ? `MARK RV-${this.clusterPlan.subTargets.length + 1}/${CLUSTER_SUBMUNITION_COUNT}`
              : 'OUTSIDE 65m ZONE',
            sx,
            sy - rPx - 6
          );
        } else if (nextWh === 'he') {
          const rPx = CLUSTER_STRIKE_ZONE_RADIUS_M * pxPerM;
          ctx.fillStyle = 'rgba(249, 115, 22, 0.10)';
          ctx.beginPath();
          ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff6a13';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fdba74';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`CLICK TO SET ${CLUSTER_STRIKE_ZONE_RADIUS_M}m MIRV CLUSTER ZONE`, sx, sy - rPx - 6);
        }
        ctx.restore();
      }
    }

    // 5. Active RTS Box-Selection Drag Rectangle
    if (this.isBoxSelecting && this.dragMovedPx >= 4) {
      const bx = Math.min(this.boxStartX, this.boxCurX);
      const by = Math.min(this.boxStartY, this.boxCurY);
      const bw = Math.abs(this.boxCurX - this.boxStartX);
      const bh = Math.abs(this.boxCurY - this.boxStartY);
      ctx.fillStyle = 'rgba(184, 230, 23, 0.16)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#b8e617';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawWaypointOverlay(
    ctx: CanvasRenderingContext2D,
    playerX: number,
    playerZ: number,
    viewW: number,
    viewH: number,
    nowSec: number
  ): void {
    const wp = this.tracker.getWaypoint();
    if (!wp) return;

    const pPlayer = this.worldToScreen(playerX, playerZ, viewW, viewH);
    const pWp = this.worldToScreen(wp.wx, wp.wz, viewW, viewH);
    const dist = Math.round(Math.hypot(wp.wx - playerX, wp.wz - playerZ));
    const { cardinal } = formatCompassBearing(wp.wx - playerX, wp.wz - playerZ);

    ctx.save();
    // Dashed navigation bearing line from Runner to Waypoint
    ctx.strokeStyle = 'rgba(184, 230, 23, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(pPlayer.sx, pPlayer.sy);
    ctx.lineTo(pWp.sx, pWp.sy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pulsing target reticle diamond around waypoint
    const pulse = 1 + 0.18 * Math.sin(nowSec * 5.0);
    const r = 13 * pulse;
    ctx.strokeStyle = '#b8e617';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pWp.sx, pWp.sy - r);
    ctx.lineTo(pWp.sx + r, pWp.sy);
    ctx.lineTo(pWp.sx, pWp.sy + r);
    ctx.lineTo(pWp.sx - r, pWp.sy);
    ctx.closePath();
    ctx.stroke();

    // Label pill above waypoint
    const text = `◎ ${wp.label.toUpperCase()} • ${dist}m ${cardinal}`;
    ctx.font = '700 9.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const tw = ctx.measureText(text).width + 12;
    ctx.fillStyle = 'rgba(14, 19, 27, 0.92)';
    ctx.strokeStyle = '#b8e617';
    ctx.lineWidth = 1;
    ctx.fillRect(pWp.sx - tw * 0.5, pWp.sy - r - 18, tw, 15);
    ctx.strokeRect(pWp.sx - tw * 0.5, pWp.sy - r - 18, tw, 15);
    ctx.fillStyle = '#b8e617';
    ctx.fillText(text, pWp.sx, pWp.sy - r - 6);
    ctx.restore();
  }

  private drawRunnerMarker(
    ctx: CanvasRenderingContext2D,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    viewW: number,
    viewH: number
  ): void {
    const p = this.worldToScreen(playerX, playerZ, viewW, viewH);
    // yaw = 0 faces North (-Z = up on map); turning right decreases yaw toward East (+X = right)
    const headingRad = -playerYaw;

    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(headingRad);

    // Subtle forward FOV cone
    const coneLen = 34;
    const halfFov = 0.44;
    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneLen);
    coneGrad.addColorStop(0, 'rgba(184, 230, 23, 0.34)');
    coneGrad.addColorStop(1, 'rgba(184, 230, 23, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, coneLen, -Math.PI * 0.5 - halfFov, -Math.PI * 0.5 + halfFov);
    ctx.closePath();
    ctx.fill();

    // Crisp tactical Runner chevron arrow
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fillStyle = '#b8e617';
    ctx.fill();
    ctx.strokeStyle = '#0d1118';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  private drawScaleBar(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    ppm: number
  ): void {
    // Pick a clean round scale length (25m..1 km) that spans ~52..130px
    const candidates = [25, 50, 100, 200, 250, 500, 1000];
    let meters = 250;
    for (const c of candidates) {
      if (c * ppm >= 52 && c * ppm <= 130) {
        meters = c;
        break;
      }
    }
    const barPx = meters * ppm;
    const x = 16;
    const y = viewH - 18;

    ctx.save();
    ctx.fillStyle = 'rgba(12, 16, 22, 0.78)';
    ctx.fillRect(x - 6, y - 16, barPx + 14, 22);
    ctx.strokeStyle = '#b8e617';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x, y);
    ctx.lineTo(x + barPx, y);
    ctx.lineTo(x + barPx, y - 4);
    ctx.stroke();

    ctx.font = '700 9.5px Consolas, monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    const label = meters >= 1000 ? `${meters / 1000} km` : `${meters}m`;
    ctx.fillText(label, x + 2, y - 4);
    ctx.restore();
  }

  private hitTest(sx: number, sy: number, viewW: number, viewH: number): MapHoverInfo {
    const { wx, wz } = this.screenToWorld(sx, sy, viewW, viewH);
    const elev = getTerrainHeight(wx, wz);
    const explored = this.tracker.isExplored(wx, wz, 0.25);
    const biomeId = getBiomeAt(wx, wz);
    const biomeName = explored ? BIOME_MAP_META[biomeId].name : 'Unexplored Sector';

    // 1. Check pulse-scanned resource nodes first (priority hit target!)
    if (this.layers.resources) {
      let bestNode: ScannedMapNode | null = null;
      let bestDistPx = 15;
      for (const node of this.tracker.getScannedNodes()) {
        const p = this.worldToScreen(node.wx, node.wz, viewW, viewH);
        const d = Math.hypot(p.sx - sx, p.sy - sy);
        if (d < bestDistPx) {
          bestDistPx = d;
          bestNode = node;
        }
      }
      if (bestNode) {
        const dx = bestNode.wx - this.lastPlayerX;
        const dz = bestNode.wz - this.lastPlayerZ;
        const distanceM = Math.round(Math.hypot(dx, dz));
        const { cardinal } = formatCompassBearing(dx, dz);
        return {
          screenX: sx,
          screenY: sy,
          wx: bestNode.wx,
          wz: bestNode.wz,
          elevation: getTerrainHeight(bestNode.wx, bestNode.wz),
          explored: this.tracker.isExplored(bestNode.wx, bestNode.wz, 0.25),
          biomeName: this.tracker.isExplored(bestNode.wx, bestNode.wz, 0.25)
            ? BIOME_MAP_META[getBiomeAt(bestNode.wx, bestNode.wz)].name
            : 'Unexplored Sector',
          title: bestNode.name,
          subtitle: `${bestNode.purity.toUpperCase()} DEPOSIT • ${distanceM}m ${cardinal}`,
          detail: 'Click to set compass waypoint',
          accentColor: bestNode.purity === 'pure' ? '#b8e617' : bestNode.color,
          iconUrl: getItemIcon(bestNode.resource),
          distanceM,
          cardinal,
          kind: 'node',
        };
      }
    }

    // 2. Check revealed Marathon Outposts
    if (this.layers.outposts) {
      let bestOp: OutpostDef | null = null;
      let bestDistPx = 14;
      for (const op of MARATHON_OUTPOSTS) {
        if (!this.tracker.isExplored(op.x, op.z, 0.25)) continue;
        const p = this.worldToScreen(op.x, op.z, viewW, viewH);
        const d = Math.hypot(p.sx - sx, p.sy - sy);
        if (d < bestDistPx) {
          bestDistPx = d;
          bestOp = op;
        }
      }
      if (bestOp) {
        const dx = bestOp.x - this.lastPlayerX;
        const dz = bestOp.z - this.lastPlayerZ;
        const distanceM = Math.round(Math.hypot(dx, dz));
        const { cardinal } = formatCompassBearing(dx, dz);
        return {
          screenX: sx,
          screenY: sy,
          wx: bestOp.x,
          wz: bestOp.z,
          elevation: getTerrainHeight(bestOp.x, bestOp.z),
          explored: true,
          biomeName: BIOME_MAP_META[getBiomeAt(bestOp.x, bestOp.z)].name,
          title: `OUTPOST ${bestOp.code}`,
          subtitle: `${bestOp.subcode} • ${distanceM}m ${cardinal}`,
          detail: 'Click to set compass waypoint',
          accentColor: ACCENT_HEX[bestOp.accent],
          distanceM,
          cardinal,
          kind: 'outpost',
        };
      }
    }

    // 3. Generic terrain hover
    const dx = wx - this.lastPlayerX;
    const dz = wz - this.lastPlayerZ;
    const distanceM = Math.round(Math.hypot(dx, dz));
    const { cardinal } = formatCompassBearing(dx, dz);
    return {
      screenX: sx,
      screenY: sy,
      wx,
      wz,
      elevation: elev,
      explored,
      biomeName,
      title: explored ? biomeName : 'FOG OF WAR // TOPOGRAPHY ONLY',
      subtitle: `X ${Math.round(wx)} • Z ${Math.round(wz)} • ELEV ${elev.toFixed(1)}m`,
      detail: `${distanceM}m ${cardinal} — Click to drop nav pin`,
      accentColor: explored ? BIOME_MAP_META[biomeId].color : '#64748b',
      distanceM,
      cardinal,
      kind: 'terrain',
    };
  }

  private handleMapClick(sx: number, sy: number, viewW: number, viewH: number, shiftHeld = false): void {
    // -2. Active War Room Order Target Picker (Attack / Patrol Area / Hold Position / UF-01 Rally)!
    if (this.warOrderTargetMode !== null && this.onWarOrderPicked) {
      let { wx, wz } = this.screenToWorld(sx, sy, viewW, viewH);
      if (this.warOrderTargetMode === 'attack' && this.lastWorldState) {
        for (const b of Object.values(this.lastWorldState.buildings)) {
          if ((b.teamId ?? 'player') !== 'uesc') continue;
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const bp = this.worldToScreen(c.cx, c.cz, viewW, viewH);
          if (Math.hypot(bp.sx - sx, bp.sy - sy) <= 22) {
            wx = c.cx;
            wz = c.cz;
            break;
          }
        }
      }
      const clampedX = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wx));
      const clampedZ = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wz));
      const pickedMode = this.warOrderTargetMode;
      this.orderPulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
      this.warOrderTargetMode = null;
      this.onWarOrderModeChange?.(null);
      this.onWarOrderPicked(pickedMode, clampedX, clampedZ);
      this.redrawImmediate();
      return;
    }

    // -1. Active Dev Sandbox UESC Summon Location Picker!
    if (this.devSummonMode && this.onDevSummonOrdered) {
      const { wx, wz } = this.screenToWorld(sx, sy, viewW, viewH);
      const clampedX = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wx));
      const clampedZ = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wz));
      this.missilePulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
      this.onDevSummonOrdered(clampedX, clampedZ);
      this.redrawImmediate();
      return;
    }

    // 0. Active MS-01 Strategic Missile Map-Wide Strike Mode!
    if (this.missileTargetMode && this.onMissileOrdered) {
      let { wx, wz } = this.screenToWorld(sx, sy, viewW, viewH);
      if (this.lastWorldState) {
        for (const b of Object.values(this.lastWorldState.buildings)) {
          if ((b.teamId ?? 'player') !== 'uesc') continue;
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const bp = this.worldToScreen(c.cx, c.cz, viewW, viewH);
          if (Math.hypot(bp.sx - sx, bp.sy - sy) <= 24) {
            wx = c.cx;
            wz = c.cz;
            break;
          }
        }
      }
      const clampedX = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wx));
      const clampedZ = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wz));

      const readySilos = this.lastWorldState
        ? getActiveMissileSilos(this.lastWorldState, this.activeTeamId).filter((s) => s.ready)
        : [];
      const nextWh = readySilos[0]?.building.missileWarheadType ?? 'he';

      // 2-Step MIRV Cluster ICBM on Tactical Map: Click 1 sets 65m zone -> Clicks 2..5 pick 4 precise targets!
      if (nextWh === 'he') {
        if (!this.clusterPlan) {
          this.clusterPlan = { zoneX: clampedX, zoneZ: clampedZ, subTargets: [] };
          this.missilePulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
          if (this.zoom < 3.2) {
            this.centerOn(clampedX, clampedZ, 3.5);
          }
          this.redrawImmediate();
          return;
        }
        const dZone = Math.hypot(clampedX - this.clusterPlan.zoneX, clampedZ - this.clusterPlan.zoneZ);
        if (dZone > CLUSTER_STRIKE_ZONE_RADIUS_M + 4) {
          this.redrawImmediate();
          return;
        }
        this.clusterPlan.subTargets.push({ x: clampedX, z: clampedZ });
        this.missilePulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
        if (this.clusterPlan.subTargets.length >= CLUSTER_SUBMUNITION_COUNT) {
          const plan = this.clusterPlan;
          this.clusterPlan = null;
          this.onMissileOrdered(plan.zoneX, plan.zoneZ, plan.subTargets);
        }
        this.redrawImmediate();
        return;
      }

      this.missilePulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
      this.onMissileOrdered(clampedX, clampedZ);
      this.redrawImmediate();
      return;
    }

    // 0a. Active HT-155 Artillery Fire-Mission Targeting Mode!
    if (this.artilleryTargetMode && this.onArtilleryOrdered) {
      let { wx, wz } = this.screenToWorld(sx, sy, viewW, viewH);
      // Auto-snap fire mission directly onto nearby hostile UESC buildings if clicked close!
      if (this.lastWorldState) {
        for (const b of Object.values(this.lastWorldState.buildings)) {
          if ((b.teamId ?? 'player') !== 'uesc') continue;
          const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
          const bp = this.worldToScreen(c.cx, c.cz, viewW, viewH);
          if (Math.hypot(bp.sx - sx, bp.sy - sy) <= 20) {
            wx = c.cx;
            wz = c.cz;
            break;
          }
        }
      }
      const clampedX = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wx));
      const clampedZ = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, wz));
      this.artilleryPulse = { wx: clampedX, wz: clampedZ, startedAt: this.lastNowSec };
      this.onArtilleryOrdered(clampedX, clampedZ);
      this.redrawImmediate();
      return;
    }

    // 0b. Check if clicking directly on a friendly combat unit to select/toggle it!
    if (this.lastWorldState) {
      let clickedUnitId: string | null = null;
      let bestDistPx = 15;
      for (const u of Object.values(this.lastWorldState.enemies)) {
        if (getUnitTeam(u) !== this.activeTeamId) continue;
        const p = this.worldToScreen(u.x, u.z, viewW, viewH);
        const d = Math.hypot(p.sx - sx, p.sy - sy);
        if (d < bestDistPx) {
          bestDistPx = d;
          clickedUnitId = u.id;
        }
      }
      if (clickedUnitId) {
        if (shiftHeld) {
          if (this.selectedUnitIds.has(clickedUnitId)) this.selectedUnitIds.delete(clickedUnitId);
          else this.selectedUnitIds.add(clickedUnitId);
        } else {
          this.selectedUnitIds.clear();
          this.selectedUnitIds.add(clickedUnitId);
        }
        this.onSelectionChange?.(this.selectedUnitIds.size);
        this.redrawImmediate();
        return;
      } else if (this.boxSelectMode) {
        this.clearUnitSelection();
        return;
      }
    }

    const hover = this.hitTest(sx, sy, viewW, viewH);

    // If clicking right on an existing waypoint, toggle it off
    const curWp = this.tracker.getWaypoint();
    if (curWp) {
      const pWp = this.worldToScreen(curWp.wx, curWp.wz, viewW, viewH);
      if (Math.hypot(pWp.sx - sx, pWp.sy - sy) < 13 && hover.kind === 'terrain') {
        this.tracker.setWaypoint(null);
        this.onWaypointChange(null);
        this.redrawImmediate();
        return;
      }
    }

    if (hover.kind === 'node') {
      // Find exact node record
      const hitNode = this.tracker.getScannedNodes().find(
        (n) => Math.abs(n.wx - hover.wx) < 0.5 && Math.abs(n.wz - hover.wz) < 0.5
      );
      const wp: MapWaypoint = {
        wx: hover.wx,
        wz: hover.wz,
        label: hitNode ? hitNode.name : hover.title,
        color: hover.accentColor,
        resource: hitNode?.resource,
        purity: hitNode?.purity,
      };
      this.tracker.setWaypoint(wp);
      this.onWaypointChange(wp);
    } else if (hover.kind === 'outpost') {
      const wp: MapWaypoint = {
        wx: hover.wx,
        wz: hover.wz,
        label: hover.title,
        color: hover.accentColor,
      };
      this.tracker.setWaypoint(wp);
      this.onWaypointChange(wp);
    } else {
      const clampedX = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, hover.wx));
      const clampedZ = Math.max(-MAP_HALF_SPAN, Math.min(MAP_HALF_SPAN, hover.wz));
      const wp: MapWaypoint = {
        wx: clampedX,
        wz: clampedZ,
        label: `NAV (${Math.round(clampedX)}, ${Math.round(clampedZ)})`,
        color: '#b8e617',
      };
      this.tracker.setWaypoint(wp);
      this.onWaypointChange(wp);
    }

    this.redrawImmediate();
  }
}
