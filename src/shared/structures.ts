import { Dir, dirDelta, StructureEntity, StructureType, TILE_SIZE, WorldState } from './types';
import { getTerrainHeight } from './worldGen';

/** Vertical height of one Foundation / Ramp level in meters (2m wide × 1m tall -> 26.57° Satisfactory ramp incline). */
export const FLOOR_HEIGHT = 1.0;
/** Vertical height of standard Factory Walls, Glass Windows & Blast Doors in meters (2 floor levels). */
export const WALL_HEIGHT = 2.0;
/** Vertical height of the AR-08 Armored Glass Perimeter Fence in meters (~1.42m defensive waist-to-shoulder barrier). */
export const FENCE_HEIGHT = 1.42;
/** Maximum buildable architectural elevation level (24m above datum). */
export const MAX_STRUCTURE_LEVEL = 24;
/** Exact ramp incline angle in radians (`atan2(1, 2) ≈ 26.565°`). */
export const RAMP_PITCH_RAD = Math.atan2(FLOOR_HEIGHT, TILE_SIZE);
/** Hypotenuse stretch factor along a ramp (`sqrt(2^2 + 1^2) / 2 ≈ 1.11803`). */
export const RAMP_HYPOT_SCALE = Math.hypot(TILE_SIZE, FLOOR_HEIGHT) / TILE_SIZE;

/** Computes the snapped world-grid elevation level for placing a structure on natural terrain at `(gx, gz)`. */
export function getGroundStructureLevel(gx: number, gz: number): number {
  const ty = getTerrainHeight(gx * TILE_SIZE, gz * TILE_SIZE);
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
    if (s.gx !== gx || s.gz !== gz || !isFloorStructure(s.type)) continue;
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
    const lowY = baseY;
    const highY = baseY + FLOOR_HEIGHT;
    return {
      centerY: baseY + FLOOR_HEIGHT * 0.5,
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
 * Computes exact world Y along a Ramp structure at world point `(px, pz)`.
 * `t = 0` at the ramp's low back edge, `t = 1` at the ramp's high front edge (`ramp.dir`).
 */
export function getRampSurfaceYAtPoint(ramp: StructureEntity, px: number, pz: number): number {
  const cx = ramp.gx * TILE_SIZE;
  const cz = ramp.gz * TILE_SIZE;
  const baseY = ramp.level * FLOOR_HEIGHT;
  const { dx, dz } = dirDelta(ramp.dir);
  // Project local offset onto ramp uphill direction: -1 at back edge -> +1 at front edge
  const proj = ((px - cx) * dx + (pz - cz) * dz) / (TILE_SIZE * 0.5);
  const t = Math.max(0, Math.min(1, (proj + 1) * 0.5));
  return baseY + t * FLOOR_HEIGHT;
}
