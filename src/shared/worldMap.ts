import {
  BiomeId,
  BLUE_CRATER_CENTER_X,
  BLUE_CRATER_CENTER_Z,
  CORAL_COAST_CENTER_X,
  CORAL_COAST_CENTER_Z,
  FUNGAL_MYCELIUM_CENTER_X,
  FUNGAL_MYCELIUM_CENTER_Z,
  getBiomeAt,
  LAKE_FOREST_CENTER_X,
  LAKE_FOREST_CENTER_Z,
  RED_FOREST_CENTER_X,
  RED_FOREST_CENTER_Z,
  ROCKY_DESERT_CENTER_X,
  ROCKY_DESERT_CENTER_Z,
  TITAN_FOREST_CENTER_X,
  TITAN_FOREST_CENTER_Z,
  TOXIC_MARSH_CENTER_X,
  TOXIC_MARSH_CENTER_Z,
  UESC_BASE_CENTER_X,
  UESC_BASE_CENTER_Z,
  WORLD_PLAYABLE_RADIUS,
} from './worldGen';

/**
 * Headless Tactical World Map state:
 * - Soft-edged Fog of War exploration grid across the 3.0 km Tau Ceti IV basin
 * - Biome discovery tracking (unlocks biome names & regional detail as player explores)
 * - Pulse-scanned resource node markers (persist on map & animate during active scan pulses)
 * - Optional player navigation waypoint synced with the HUD directional compass
 *
 * Strictly zero Three.js or DOM dependencies so headless tests can verify all logic directly.
 */

export const MAP_HALF_SPAN = WORLD_PLAYABLE_RADIUS + 100; // covers [-1600m, +1600m] in X and Z (encloses 3.0 km playable basin + outer rim)
export const MAP_WORLD_SPAN = MAP_HALF_SPAN * 2; // 3200m
export const FOG_GRID_SIZE = 400; // 8m per fog cell (400 x 400 = 160,000 bytes; exact 8.0m resolution preserved)
export const FOG_CELL_SIZE = MAP_WORLD_SPAN / FOG_GRID_SIZE; // 8.0m

export const EXPLORE_CORE_RADIUS = 52; // Full 100% clarity radius around the Runner
export const EXPLORE_FADE_RADIUS = 74; // Outer soft feather falloff radius for organic fog edges

export interface BiomeMapMeta {
  id: BiomeId;
  name: string;
  shortName: string;
  color: string;
  anchorX: number;
  anchorZ: number;
}

export const BIOME_MAP_META: Record<BiomeId, BiomeMapMeta> = {
  starter_meadow: {
    id: 'starter_meadow',
    name: 'Emerald Landing Valley',
    shortName: 'LANDING VALLEY',
    color: '#8fb877',
    anchorX: 0,
    anchorZ: 22,
  },
  titan_forest: {
    id: 'titan_forest',
    name: 'Ancient Titan Forest',
    shortName: 'TITAN FOREST',
    color: '#4ea854',
    anchorX: TITAN_FOREST_CENTER_X,
    anchorZ: TITAN_FOREST_CENTER_Z,
  },
  basalt_ridge: {
    id: 'basalt_ridge',
    name: 'Obsidian Basalt Ridge',
    shortName: 'BASALT RIDGE',
    color: '#5f6b78',
    anchorX: -340,
    anchorZ: -320,
  },
  marsh_lagoon: {
    id: 'marsh_lagoon',
    name: 'Spire Coast Lagoons',
    shortName: 'SPIRE LAGOONS',
    color: '#5ea89b',
    anchorX: 300,
    anchorZ: -75,
  },
  amber_canyon: {
    id: 'amber_canyon',
    name: 'Amber Spire Canyon',
    shortName: 'AMBER CANYON',
    color: '#d48b55',
    anchorX: 320,
    anchorZ: 300,
  },
  cryo_timber: {
    id: 'cryo_timber',
    name: 'Red Bamboo Fields',
    shortName: 'BAMBOO FIELDS',
    color: '#c4767a',
    anchorX: -295,
    anchorZ: 215,
  },
  red_forest: {
    id: 'red_forest',
    name: 'Crimson Red Forest',
    shortName: 'RED FOREST',
    color: '#b83e4e',
    anchorX: RED_FOREST_CENTER_X,
    anchorZ: RED_FOREST_CENTER_Z,
  },
  lake_forest: {
    id: 'lake_forest',
    name: 'Jade Lake Forest',
    shortName: 'LAKE FOREST',
    color: '#5a9477',
    anchorX: LAKE_FOREST_CENTER_X,
    anchorZ: LAKE_FOREST_CENTER_Z,
  },
  toxic_marsh: {
    id: 'toxic_marsh',
    name: 'Blighted Gas Marsh',
    shortName: 'BLIGHTED MARSH',
    color: '#7a8f44',
    anchorX: TOXIC_MARSH_CENTER_X,
    anchorZ: TOXIC_MARSH_CENTER_Z,
  },
  uesc_base: {
    id: 'uesc_base',
    name: 'UESC Sector 07 Base',
    shortName: 'UESC BASE',
    color: '#f26419',
    anchorX: UESC_BASE_CENTER_X,
    anchorZ: UESC_BASE_CENTER_Z,
  },
  spire_cliffs: {
    id: 'spire_cliffs',
    name: 'Cascade Maze Cliffs',
    shortName: 'MAZE CLIFFS',
    color: '#8f9c88',
    anchorX: -725,
    anchorZ: -30,
  },
  blue_crater: {
    id: 'blue_crater',
    name: 'Blue Crater Lake',
    shortName: 'BLUE CRATER',
    color: '#3f6ec9',
    anchorX: BLUE_CRATER_CENTER_X,
    anchorZ: BLUE_CRATER_CENTER_Z,
  },
  coral_coast: {
    id: 'coral_coast',
    name: 'Spire Coral Coast',
    shortName: 'CORAL COAST',
    color: '#2eb8b0',
    anchorX: CORAL_COAST_CENTER_X,
    anchorZ: CORAL_COAST_CENTER_Z,
  },
  dune_forest: {
    id: 'dune_forest',
    name: 'Sunlit Dune Forest',
    shortName: 'DUNE FOREST',
    color: '#c7b87a',
    anchorX: 75,
    anchorZ: -660,
  },
  dune_desert: {
    id: 'dune_desert',
    name: 'Terracotta Dune Desert',
    shortName: 'DUNE DESERT',
    color: '#df7b47',
    anchorX: -820,
    anchorZ: -640,
  },
  rocky_desert: {
    id: 'rocky_desert',
    name: 'Pale-Sand Rocky Desert',
    shortName: 'ROCKY DESERT',
    color: '#e5cdc2',
    anchorX: ROCKY_DESERT_CENTER_X,
    anchorZ: ROCKY_DESERT_CENTER_Z,
  },
  fungal_mycelium: {
    id: 'fungal_mycelium',
    name: 'Crimson Fungal Ravine',
    shortName: 'FUNGAL RAVINE',
    color: '#d42244',
    anchorX: FUNGAL_MYCELIUM_CENTER_X,
    anchorZ: FUNGAL_MYCELIUM_CENTER_Z,
  },
};

export const BIOME_ORDER: BiomeId[] = [
  'starter_meadow',
  'titan_forest',
  'spire_cliffs',
  'blue_crater',
  'coral_coast',
  'dune_forest',
  'dune_desert',
  'fungal_mycelium',
  'rocky_desert',
  'uesc_base',
  'toxic_marsh',
  'basalt_ridge',
  'marsh_lagoon',
  'amber_canyon',
  'cryo_timber',
  'red_forest',
  'lake_forest',
];

export interface ScannedMapNode {
  id: string;
  resource: string;
  name: string;
  purity: 'impure' | 'normal' | 'pure';
  color: string;
  wx: number;
  wz: number;
  lastScannedAtSec: number;
  scanCount: number;
}

export interface MapScanWaveState {
  originX: number;
  originZ: number;
  currentRadius: number;
  maxRadius: number;
  active: boolean;
  completedAtSec: number | null;
}

export interface MapWaypoint {
  wx: number;
  wz: number;
  label: string;
  color: string;
  resource?: string;
  purity?: 'impure' | 'normal' | 'pure';
}

export function worldToFogCell(wx: number, wz: number): { cx: number; cz: number } {
  const cx = Math.floor((wx + MAP_HALF_SPAN) / FOG_CELL_SIZE);
  const cz = Math.floor((wz + MAP_HALF_SPAN) / FOG_CELL_SIZE);
  return { cx, cz };
}

export function fogCellCenterToWorld(cx: number, cz: number): { wx: number; wz: number } {
  return {
    wx: -MAP_HALF_SPAN + (cx + 0.5) * FOG_CELL_SIZE,
    wz: -MAP_HALF_SPAN + (cz + 0.5) * FOG_CELL_SIZE,
  };
}

export function formatCompassBearing(dx: number, dz: number): { deg: number; cardinal: string } {
  const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = dirs[Math.round(deg / 45) % 8];
  return { deg, cardinal };
}

export class WorldMapTracker {
  /** Soft-feathered 0..255 reveal mask for each 8m x 8m fog cell */
  public readonly fogGrid = new Uint8Array(FOG_GRID_SIZE * FOG_GRID_SIZE);
  public fogVersion = 0;

  private readonly playableCellCount: number;
  private exploredPlayableCells = 0;
  private readonly discoveredBiomes = new Set<BiomeId>();
  private readonly scannedNodes = new Map<string, ScannedMapNode>();
  private scanWave: MapScanWaveState | null = null;
  private waypoint: MapWaypoint | null = null;

  private lastRevealX = Number.NaN;
  private lastRevealZ = Number.NaN;

  constructor() {
    let playable = 0;
    const playableR = WORLD_PLAYABLE_RADIUS - 14; // interior navigable basin (~310m radius)
    for (let cz = 0; cz < FOG_GRID_SIZE; cz++) {
      for (let cx = 0; cx < FOG_GRID_SIZE; cx++) {
        const { wx, wz } = fogCellCenterToWorld(cx, cz);
        if (Math.hypot(wx, wz) <= playableR) playable++;
      }
    }
    this.playableCellCount = Math.max(1, playable);
  }

  /**
   * Reveals fog-of-war around world position `(wx, wz)` with a smooth feathered edge.
   * Skips redundant full stamps if the player moved less than `minStepM` since the last reveal.
   * Returns `true` if any fog cells increased in visibility.
   */
  public revealAround(
    wx: number,
    wz: number,
    coreRadius = EXPLORE_CORE_RADIUS,
    fadeRadius = EXPLORE_FADE_RADIUS,
    minStepM = 2.0
  ): boolean {
    if (
      !Number.isNaN(this.lastRevealX) &&
      minStepM > 0 &&
      Math.hypot(wx - this.lastRevealX, wz - this.lastRevealZ) < minStepM
    ) {
      return false;
    }
    this.lastRevealX = wx;
    this.lastRevealZ = wz;

    const minCx = Math.max(0, Math.floor((wx - fadeRadius + MAP_HALF_SPAN) / FOG_CELL_SIZE));
    const maxCx = Math.min(FOG_GRID_SIZE - 1, Math.floor((wx + fadeRadius + MAP_HALF_SPAN) / FOG_CELL_SIZE));
    const minCz = Math.max(0, Math.floor((wz - fadeRadius + MAP_HALF_SPAN) / FOG_CELL_SIZE));
    const maxCz = Math.min(FOG_GRID_SIZE - 1, Math.floor((wz + fadeRadius + MAP_HALF_SPAN) / FOG_CELL_SIZE));

    const playableR = WORLD_PLAYABLE_RADIUS - 14;
    const featherSpan = Math.max(0.001, fadeRadius - coreRadius);
    let changed = false;

    // Discover the biome the player is standing in (plus immediate sightline edge)
    this.discoveredBiomes.add(getBiomeAt(wx, wz));

    for (let cz = minCz; cz <= maxCz; cz++) {
      const cellZ = -MAP_HALF_SPAN + (cz + 0.5) * FOG_CELL_SIZE;
      const dz = cellZ - wz;
      const rowOffset = cz * FOG_GRID_SIZE;

      for (let cx = minCx; cx <= maxCx; cx++) {
        const cellX = -MAP_HALF_SPAN + (cx + 0.5) * FOG_CELL_SIZE;
        const dx = cellX - wx;
        const dist = Math.hypot(dx, dz);
        if (dist >= fadeRadius) continue;

        let alpha = 1;
        if (dist > coreRadius) {
          const t = (dist - coreRadius) / featherSpan;
          // Smoothstep falloff for soft organic fog edge
          alpha = 1 - t * t * (3 - 2 * t);
        }
        const nextVal = Math.max(0, Math.min(255, Math.round(alpha * 255)));
        const idx = rowOffset + cx;
        const prevVal = this.fogGrid[idx];
        if (nextVal > prevVal) {
          this.fogGrid[idx] = nextVal;
          changed = true;
          // Count cell once it crosses the 35% explored visibility threshold
          if (prevVal < 90 && nextVal >= 90) {
            if (Math.hypot(cellX, cellZ) <= playableR) {
              this.exploredPlayableCells++;
            }
            if (dist <= coreRadius * 0.92) {
              this.discoveredBiomes.add(getBiomeAt(cellX, cellZ));
            }
          }
        }
      }
    }

    if (changed) {
      this.fogVersion++;
    }
    return changed;
  }

  /** Bilinear-interpolated visibility in `[0, 1]` at world coordinate `(wx, wz)`. */
  public getVisibilityAt(wx: number, wz: number): number {
    const fx = (wx + MAP_HALF_SPAN) / FOG_CELL_SIZE - 0.5;
    const fz = (wz + MAP_HALF_SPAN) / FOG_CELL_SIZE - 0.5;
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const tx = fx - x0;
    const tz = fz - z0;

    const sample = (cx: number, cz: number): number => {
      if (cx < 0 || cz < 0 || cx >= FOG_GRID_SIZE || cz >= FOG_GRID_SIZE) return 0;
      return this.fogGrid[cz * FOG_GRID_SIZE + cx] / 255;
    };

    const v00 = sample(x0, z0);
    const v10 = sample(x0 + 1, z0);
    const v01 = sample(x0, z0 + 1);
    const v11 = sample(x0 + 1, z0 + 1);

    const vx0 = v00 + (v10 - v00) * tx;
    const vx1 = v01 + (v11 - v01) * tx;
    return vx0 + (vx1 - vx0) * tz;
  }

  public isExplored(wx: number, wz: number, threshold = 0.3): boolean {
    return this.getVisibilityAt(wx, wz) >= threshold;
  }

  public getExploredRatio(): number {
    return Math.max(0, Math.min(1, this.exploredPlayableCells / this.playableCellCount));
  }

  public isBiomeDiscovered(biome: BiomeId): boolean {
    return this.discoveredBiomes.has(biome);
  }

  public getDiscoveredBiomes(): BiomeId[] {
    return BIOME_ORDER.filter((b) => this.discoveredBiomes.has(b));
  }

  /** Registers or refreshes a resource node revealed by a Telemetry Scanner pulse wave. */
  public recordScannedNode(node: {
    id: string;
    resource: string;
    name: string;
    purity: 'impure' | 'normal' | 'pure';
    color: string;
    wx: number;
    wz: number;
    scannedAtSec: number;
  }): ScannedMapNode {
    const existing = this.scannedNodes.get(node.id);
    if (existing) {
      existing.lastScannedAtSec = Math.max(existing.lastScannedAtSec, node.scannedAtSec);
      existing.scanCount += 1;
      existing.color = node.color;
      existing.name = node.name;
      return existing;
    }
    const created: ScannedMapNode = {
      id: node.id,
      resource: node.resource,
      name: node.name,
      purity: node.purity,
      color: node.color,
      wx: node.wx,
      wz: node.wz,
      lastScannedAtSec: node.scannedAtSec,
      scanCount: 1,
    };
    this.scannedNodes.set(node.id, created);
    return created;
  }

  public getScannedNodes(): ScannedMapNode[] {
    return Array.from(this.scannedNodes.values());
  }

  public hasScannedNode(id: string): boolean {
    return this.scannedNodes.has(id);
  }

  public getScannedNodeCount(): number {
    return this.scannedNodes.size;
  }

  public updateScanWave(wave: MapScanWaveState | null): void {
    this.scanWave = wave;
  }

  public getScanWave(): MapScanWaveState | null {
    return this.scanWave;
  }

  public setWaypoint(wp: MapWaypoint | null): void {
    this.waypoint = wp;
  }

  public getWaypoint(): MapWaypoint | null {
    return this.waypoint;
  }

  /** Clears all exploration fog, discovered biomes, scanned nodes, and active waypoint (for New Game). */
  public reset(): void {
    this.fogGrid.fill(0);
    this.exploredPlayableCells = 0;
    this.discoveredBiomes.clear();
    this.scannedNodes.clear();
    this.scanWave = null;
    this.waypoint = null;
    this.lastRevealX = Number.NaN;
    this.lastRevealZ = Number.NaN;
    this.fogVersion++;
  }

  /** Serializes Fog of War (compact RLE), discovered biomes, scanned nodes, and waypoint for Save States. */
  public exportSnapshot(): WorldMapSnapshot {
    const fogRle: number[] = [];
    const grid = this.fogGrid;
    const len = grid.length;
    let i = 0;
    while (i < len) {
      const val = grid[i];
      let run = 1;
      while (i + run < len && grid[i + run] === val) {
        run++;
      }
      fogRle.push(run, val);
      i += run;
    }
    return {
      gridSize: FOG_GRID_SIZE,
      mapHalfSpan: MAP_HALF_SPAN,
      fogRle,
      discoveredBiomes: this.getDiscoveredBiomes(),
      scannedNodes: this.getScannedNodes().map((n) => ({ ...n })),
      waypoint: this.waypoint ? { ...this.waypoint } : null,
    };
  }

  /** Restores Fog of War, discovered biomes, scanned nodes, and waypoint from a Save State snapshot. */
  public importSnapshot(snap: WorldMapSnapshot | null | undefined): void {
    this.reset();
    if (!snap) return;

    const grid = this.fogGrid;
    const maxLen = grid.length;
    if (
      Array.isArray(snap.fogRle) &&
      snap.gridSize === FOG_GRID_SIZE &&
      (snap.mapHalfSpan === undefined || snap.mapHalfSpan === MAP_HALF_SPAN)
    ) {
      let cursor = 0;
      for (let idx = 0; idx + 1 < snap.fogRle.length && cursor < maxLen; idx += 2) {
        const count = Math.max(0, Math.floor(Number(snap.fogRle[idx]) || 0));
        const val = Math.max(0, Math.min(255, Math.floor(Number(snap.fogRle[idx + 1]) || 0)));
        const end = Math.min(maxLen, cursor + count);
        grid.fill(val, cursor, end);
        cursor = end;
      }
    } else if (
      Array.isArray(snap.fogRle) &&
      typeof snap.gridSize === 'number' &&
      Number.isInteger(snap.gridSize) &&
      snap.gridSize > 0 &&
      snap.gridSize <= 2048
    ) {
      // Lossless spatial remapping for legacy map grids (e.g. 200x200 [-800,+800] -> 400x400 [-1600,+1600])
      const oldSize = snap.gridSize;
      const oldLen = oldSize * oldSize;
      const oldGrid = new Uint8Array(oldLen);
      let cursor = 0;
      for (let idx = 0; idx + 1 < snap.fogRle.length && cursor < oldLen; idx += 2) {
        const count = Math.max(0, Math.floor(Number(snap.fogRle[idx]) || 0));
        const val = Math.max(0, Math.min(255, Math.floor(Number(snap.fogRle[idx + 1]) || 0)));
        const end = Math.min(oldLen, cursor + count);
        oldGrid.fill(val, cursor, end);
        cursor = end;
      }
      const oldHalfSpan =
        typeof snap.mapHalfSpan === 'number' && snap.mapHalfSpan > 0
          ? snap.mapHalfSpan
          : oldSize === 200
            ? 800
            : MAP_HALF_SPAN;
      const oldCellSize = (oldHalfSpan * 2) / oldSize;
      const offsetCells = (MAP_HALF_SPAN - oldHalfSpan) / FOG_CELL_SIZE;
      if (Math.abs(oldCellSize - FOG_CELL_SIZE) < 1e-6 && Number.isInteger(offsetCells)) {
        for (let oz = 0; oz < oldSize; oz++) {
          const nz = oz + offsetCells;
          if (nz < 0 || nz >= FOG_GRID_SIZE) continue;
          const oldRow = oz * oldSize;
          const newRow = nz * FOG_GRID_SIZE;
          for (let ox = 0; ox < oldSize; ox++) {
            const nx = ox + offsetCells;
            if (nx < 0 || nx >= FOG_GRID_SIZE) continue;
            grid[newRow + nx] = oldGrid[oldRow + ox];
          }
        }
      } else {
        for (let cz = 0; cz < FOG_GRID_SIZE; cz++) {
          const wz = -MAP_HALF_SPAN + (cz + 0.5) * FOG_CELL_SIZE;
          const oz = Math.floor((wz + oldHalfSpan) / oldCellSize);
          if (oz < 0 || oz >= oldSize) continue;
          const oldRow = oz * oldSize;
          const newRow = cz * FOG_GRID_SIZE;
          for (let cx = 0; cx < FOG_GRID_SIZE; cx++) {
            const wx = -MAP_HALF_SPAN + (cx + 0.5) * FOG_CELL_SIZE;
            const ox = Math.floor((wx + oldHalfSpan) / oldCellSize);
            if (ox < 0 || ox >= oldSize) continue;
            grid[newRow + cx] = oldGrid[oldRow + ox];
          }
        }
      }
    }

    // Recompute exploredPlayableCells cleanly from the restored fog grid
    const playableR = WORLD_PLAYABLE_RADIUS - 14;
    let explored = 0;
    for (let cz = 0; cz < FOG_GRID_SIZE; cz++) {
      const rowOffset = cz * FOG_GRID_SIZE;
      for (let cx = 0; cx < FOG_GRID_SIZE; cx++) {
        if (grid[rowOffset + cx] >= 90) {
          const { wx, wz } = fogCellCenterToWorld(cx, cz);
          if (Math.hypot(wx, wz) <= playableR) explored++;
        }
      }
    }
    this.exploredPlayableCells = explored;

    if (Array.isArray(snap.discoveredBiomes)) {
      for (const b of snap.discoveredBiomes) {
        if (BIOME_MAP_META[b]) this.discoveredBiomes.add(b);
      }
    }
    if (Array.isArray(snap.scannedNodes)) {
      for (const n of snap.scannedNodes) {
        if (n && typeof n.id === 'string') {
          this.scannedNodes.set(n.id, { ...n });
        }
      }
    }
    if (snap.waypoint && Number.isFinite(snap.waypoint.wx) && Number.isFinite(snap.waypoint.wz)) {
      this.waypoint = { ...snap.waypoint };
    }
    this.fogVersion++;
  }
}

export interface WorldMapSnapshot {
  gridSize: number;
  /** World half-span (m) covered by `fogRle` (defaults to 800 on legacy 200x200 saves) */
  mapHalfSpan?: number;
  /** Flat alternating [runLength, byteValue, ...] RLE array for the fog grid */
  fogRle: number[];
  discoveredBiomes: BiomeId[];
  scannedNodes: ScannedMapNode[];
  waypoint: MapWaypoint | null;
}
