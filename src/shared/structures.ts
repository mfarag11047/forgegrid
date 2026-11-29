import { Dir, dirDelta, StructureEntity, StructureType, TILE_SIZE, WorldState } from './types';
import { getTerrainHeight } from './worldGen';

/** Number of factory grid tiles spanned along X and Z by one architectural block (2×2 tiles = 4m × 4m). */
export const STRUCTURE_SPAN_TILES = 2;
/** World width & depth of one modular architectural block in meters (4.0m). */
export const STRUCTURE_SIZE = TILE_SIZE * STRUCTURE_SPAN_TILES;
/** Half-width of one modular architectural block in meters (2.0m). */
export const STRUCTURE_HALF = STRUCTURE_SIZE * 0.5;
/** Vertical height of one Foundation / Ramp level in meters (4m wide × 2m tall -> 26.57° Satisfactory ramp incline). */
export const FLOOR_HEIGHT = 2.0;
/** Vertical height of Factory Walls, Glass Windows, Blast Doors & Armored Fences in meters (2 floor levels = 4.0m). */
export const WALL_HEIGHT = 4.0;
/** AR-08 Armored Glass Perimeter Fence matches full wall height (4.0m). */
export const FENCE_HEIGHT = WALL_HEIGHT;
/** Maximum buildable architectural elevation level (48m above datum). */
export const MAX_STRUCTURE_LEVEL = 24;
/** Exact ramp incline angle in radians (`atan2(2, 4) ≈ 26.565°`). */
export const RAMP_PITCH_RAD = Math.atan2(FLOOR_HEIGHT, STRUCTURE_SIZE);
/** Hypotenuse stretch factor along a ramp (`sqrt(4^2 + 2^2) / 4 ≈ 1.11803`). */
export const RAMP_HYPOT_SCALE = Math.hypot(STRUCTURE_SIZE, FLOOR_HEIGHT) / STRUCTURE_SIZE;

/** Snaps any factory tile index to its owning 2×2 architectural cell origin (even integer). */
export function snapStructureGrid(g: number): number {
  return Math.floor(g / STRUCTURE_SPAN_TILES) * STRUCTURE_SPAN_TILES;
}

/** Returns the exact world XZ center of a 2×2 architectural block anchored at `(gx, gz)`. */
export function getStructureWorldCenter(gx: number, gz: number): { cx: number; cz: number } {
  return {
    cx: (gx + (STRUCTURE_SPAN_TILES - 1) * 0.5) * TILE_SIZE,
    cz: (gz + (STRUCTURE_SPAN_TILES - 1) * 0.5) * TILE_SIZE,
  };
}

/**
 * Returns the exact world-space target/anchor point for combat, splash damage, and HP bars on a structure:
 * - Floor blocks (AR-01, AR-02, AR-03) anchor at their 4m×4m cell center.
 * - Wall/Fence/Door blocks (AR-04..AR-08) anchor directly on their actual 4m edge line so enemies and HP bars align flush!
 */
export function getStructureHitPoint(s: StructureEntity): {
  x: number;
  y: number;
  z: number;
  baseY: number;
  radius: number;
} {
  const { cx, cz } = getStructureWorldCenter(s.gx, s.gz);
  if (isFloorStructure(s.type)) {
    const baseY = Math.max(getTerrainHeight(cx, cz), s.level * FLOOR_HEIGHT);
    return { x: cx, y: baseY + 1.15, z: cz, baseY, radius: STRUCTURE_HALF };
  }
  const { dx, dz } = dirDelta(s.dir);
  const wx = cx + dx * STRUCTURE_HALF;
  const wz = cz + dz * STRUCTURE_HALF;
  const baseY = Math.max(getTerrainHeight(wx, wz), s.level * FLOOR_HEIGHT);
  return { x: wx, y: baseY + 1.85, z: wz, baseY, radius: 1.15 };
}

/** Computes the snapped world-grid elevation level for placing a structure on natural terrain at `(gx, gz)`. */
export function getGroundStructureLevel(gx: number, gz: number): number {
  const { cx, cz } = getStructureWorldCenter(snapStructureGrid(gx), snapStructureGrid(gz));
  const ty = getTerrainHeight(cx, cz);
  return Math.max(0, Math.min(MAX_STRUCTURE_LEVEL, Math.floor(ty / FLOOR_HEIGHT)));
}

export const STRUCTURE_TYPES: readonly StructureType[] = [
  'foundation',
  'ramp',
  'glass_foundation',
  'wall',
  'window_wall',
  'ramp_wall',
  'blast_door',
  'armored_fence',
];

export function isStructureType(type: string): type is StructureType {
  return (STRUCTURE_TYPES as readonly string[]).includes(type);
}

export function isFloorStructure(type: StructureType): boolean {
  return type === 'foundation' || type === 'glass_foundation' || type === 'ramp';
}

export function isWallStructure(type: StructureType): boolean {
  return (
    type === 'wall' ||
    type === 'window_wall' ||
    type === 'ramp_wall' ||
    type === 'blast_door' ||
    type === 'armored_fence'
  );
}

/** Deterministic unique storage key for a structure entity in `WorldState.structures`. */
export function structureKey(
  gx: number,
  gz: number,
  level: number,
  slot: 'floor' | `edge_${Dir}`
): string {
  return `${gx},${gz},${level},${slot}`;
}

export function getStructureSlot(type: StructureType, dir: Dir): 'floor' | `edge_${Dir}` {
  return isFloorStructure(type) ? 'floor' : `edge_${dir}`;
}

/**
 * Computes inline neighbor join flags (`leftJoined`, `rightJoined`) for an `armored_fence`
 * at `(gx, gz, level, dir)` so directly adjacent inline fences hide their interior vertical
 * stanchions and merge into one continuous armored glass wall separated only by a slim metal seam.
 */
export function getArmoredFenceJoinState(
  structures: Record<string, StructureEntity>,
  gx: number,
  gz: number,
  level: number,
  dir: Dir
): { leftJoined: boolean; rightJoined: boolean; joinMask: number } {
  const rightDelta = dirDelta(((dir + 1) % 4) as Dir);
  const leftDelta = dirDelta(((dir + 3) % 4) as Dir);
  const slot = `edge_${dir}` as const;
  const rightNeighbor =
    structures[
      structureKey(
        gx + rightDelta.dx * STRUCTURE_SPAN_TILES,
        gz + rightDelta.dz * STRUCTURE_SPAN_TILES,
        level,
        slot
      )
    ];
  const leftNeighbor =
    structures[
      structureKey(
        gx + leftDelta.dx * STRUCTURE_SPAN_TILES,
        gz + leftDelta.dz * STRUCTURE_SPAN_TILES,
        level,
        slot
      )
    ];
  const leftJoined = leftNeighbor?.type === 'armored_fence';
  const rightJoined = rightNeighbor?.type === 'armored_fence';
  return {
    leftJoined,
    rightJoined,
    joinMask: (leftJoined ? 1 : 0) | (rightJoined ? 2 : 0),
  };
}

export interface FactorySurfaceInfo {
  /** World Y at the center of tile `(gx, gz)` (where buildings, belts & pipes seat). */
  centerY: number;
  /** Lowest Y of a ramp (equals `centerY` on flat ground or flat foundations). */
  lowY: number;
  /** Highest Y of a ramp (equals `centerY` on flat ground or flat foundations). */
  highY: number;
  /** Elevation level index of the topmost floor structure, or -1 if natural terrain. */
  topLevel: number;
  /** If the topmost floor is a Ramp, its ascending cardinal direction (`dir` points uphill). */
  rampDir?: Dir;
  /** Reference to the topmost floor structure if any. */
  topFloor?: StructureEntity;
}

/**
 * Returns the authoritative support surface height & optional ramp incline at tile `(gx, gz)`.
 * Used identically by headless simulation, player collision, and 3D conveyor/pipe ramp snapping.
 */
export function getFactorySurfaceInfo(state: WorldState, gx: number, gz: number): FactorySurfaceInfo {
  const wx = gx * TILE_SIZE;
  const wz = gz * TILE_SIZE;
  const terrainY = getTerrainHeight(wx, wz);

  let topFloor: StructureEntity | undefined;
  for (const s of Object.values(state.structures)) {
    if (!isFloorStructure(s.type)) continue;
    if (gx < s.gx || gx >= s.gx + STRUCTURE_SPAN_TILES || gz < s.gz || gz >= s.gz + STRUCTURE_SPAN_TILES) continue;
    if (!topFloor || s.level > topFloor.level) {
      topFloor = s;
    }
  }

  if (!topFloor) {
    return {
      centerY: terrainY,
      lowY: terrainY,
      highY: terrainY,
      topLevel: -1,
    };
  }

  const baseY = topFloor.level * FLOOR_HEIGHT;
  if (topFloor.type === 'ramp') {
    // Each 4m×2m ramp spans 2 factory tiles along its incline: sample exact tile sub-segment heights!
    const { dx, dz } = dirDelta(topFloor.dir);
    const halfTile = TILE_SIZE * 0.5;
    const centerY = getRampSurfaceYAtPoint(topFloor, wx, wz);
    const lowY = getRampSurfaceYAtPoint(topFloor, wx - dx * halfTile, wz - dz * halfTile);
    const highY = getRampSurfaceYAtPoint(topFloor, wx + dx * halfTile, wz + dz * halfTile);
    return {
      centerY,
      lowY,
      highY,
      topLevel: topFloor.level,
      rampDir: topFloor.dir,
      topFloor,
    };
  }

  const topY = baseY + FLOOR_HEIGHT;
  return {
    centerY: topY,
    lowY: topY,
    highY: topY,
    topLevel: topFloor.level,
    topFloor,
  };
}

/**
 * Returns the authoritative world-space base Y for a placed BuildingEntity, honoring
 * explicit elevated roof mounts (`baseYOverride`, e.g. Pinwheel wingtips at `y = 30.5m`)
 * without altering ground-level factory surfaces underneath cantilevered structures.
 */
export function getBuildingBaseY(
  state: WorldState,
  b: { gx: number; gz: number; baseYOverride?: number }
): number {
  if (b.baseYOverride !== undefined && Number.isFinite(b.baseYOverride)) {
    return b.baseYOverride;
  }
  return getFactorySurfaceInfo(state, b.gx, b.gz).centerY;
}

/**
 * Computes exact world Y along a 4m×2m Ramp structure at world point `(px, pz)`.
 * `t = 0` at the ramp's low back edge, `t = 1` at the ramp's high front edge (`ramp.dir`).
 */
export function getRampSurfaceYAtPoint(ramp: StructureEntity, px: number, pz: number): number {
  const { cx, cz } = getStructureWorldCenter(ramp.gx, ramp.gz);
  const baseY = ramp.level * FLOOR_HEIGHT;
  const { dx, dz } = dirDelta(ramp.dir);
  // Project local offset onto ramp uphill direction: -1 at back edge -> +1 at front edge
  const proj = ((px - cx) * dx + (pz - cz) * dz) / STRUCTURE_HALF;
  const t = Math.max(0, Math.min(1, (proj + 1) * 0.5));
  return baseY + t * FLOOR_HEIGHT;
}
