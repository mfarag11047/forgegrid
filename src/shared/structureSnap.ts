import {
  FENCE_HEIGHT,
  FLOOR_HEIGHT,
  getGroundStructureLevel,
  getStructureSlot,
  isFloorStructure,
  MAX_STRUCTURE_LEVEL,
  structureKey,
  WALL_HEIGHT,
} from './structures';
import { Dir, dirDelta, StructureEntity, StructureType, TILE_SIZE, WorldState } from './types';

export interface AimRay3D {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface GroundRaycastHint {
  gx: number;
  gz: number;
  distance: number;
  isStructureHit?: boolean;
}

export interface ResolvedStructureSnap {
  gx: number;
  gz: number;
  level: number;
  dir: Dir;
  /** How the target was anchored (useful for HUD feedback and diagnostics). */
  snapMode: 'direct' | 'rim' | 'magnetic' | 'ground';
}

interface BoxHit {
  tEnter: number;
  tExit: number;
  nx: number;
  ny: number;
  nz: number;
}

interface Aabb3 {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

const CARDINAL_OFFSETS: readonly [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function intersectRayAabb(ray: AimRay3D, b: Aabb3): BoxHit | null {
  let tMin = -Infinity;
  let tMax = Infinity;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(ray.dx) < 1e-8) {
    if (ray.ox < b.minX || ray.ox > b.maxX) return null;
  } else {
    const inv = 1 / ray.dx;
    let t1 = (b.minX - ray.ox) * inv;
    let t2 = (b.maxX - ray.ox) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = sign;
      ny = 0;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(ray.dy) < 1e-8) {
    if (ray.oy < b.minY || ray.oy > b.maxY) return null;
  } else {
    const inv = 1 / ray.dy;
    let t1 = (b.minY - ray.oy) * inv;
    let t2 = (b.maxY - ray.oy) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = sign;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(ray.dz) < 1e-8) {
    if (ray.oz < b.minZ || ray.oz > b.maxZ) return null;
  } else {
    const inv = 1 / ray.dz;
    let t1 = (b.minZ - ray.oz) * inv;
    let t2 = (b.maxZ - ray.oz) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = 0;
      nz = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMax < 0) return null;
  return { tEnter: tMin, tExit: tMax, nx, ny, nz };
}

/**
 * Exact ray intersection against a Ramp's 26.57° convex triangular prism.
 * Ensures clean cardinal side-face normals AND accurate sloped top-face hits.
 */
function intersectRayRamp(ray: AimRay3D, s: StructureEntity): BoxHit | null {
  const cx = s.gx * TILE_SIZE;
  const cz = s.gz * TILE_SIZE;
  const baseY = s.level * FLOOR_HEIGHT;
  const boxHit = intersectRayAabb(ray, {
    minX: cx - 1,
    minY: baseY,
    minZ: cz - 1,
    maxX: cx + 1,
    maxY: baseY + FLOOR_HEIGHT,
    maxZ: cz + 1,
  });
  if (!boxHit) return null;

  // Clip against sloped plane: (y - baseY) - 0.5 * (1 + rdx*(x - cx) + rdz*(z - cz)) <= 0
  // Plane normal (unnormalized): n = (-0.5 * rdx, 1, -0.5 * rdz)
  const { dx: rdx, dz: rdz } = dirDelta(s.dir);
  const pnx = -0.5 * rdx;
  const pny = 1.0;
  const pnz = -0.5 * rdz;
  // f(P) = n . (P - P0) where P0 = (cx, baseY + 0.5, cz)
  const f0 = pnx * (ray.ox - cx) + pny * (ray.oy - (baseY + 0.5)) + pnz * (ray.oz - cz);
  const denom = pnx * ray.dx + pny * ray.dy + pnz * ray.dz;

  let tMin = boxHit.tEnter;
  let tMax = boxHit.tExit;
  let nx = boxHit.nx;
  let ny = boxHit.ny;
  let nz = boxHit.nz;

  if (Math.abs(denom) < 1e-8) {
    if (f0 > 0) return null;
  } else {
    const tPlane = -f0 / denom;
    if (denom < 0) {
      // Entering half-space f <= 0 from above
      if (tPlane > tMin) {
        tMin = tPlane;
        const invLen = 1 / Math.hypot(pnx, pny, pnz);
        nx = pnx * invLen;
        ny = pny * invLen;
        nz = pnz * invLen;
      }
    } else {
      // Exiting half-space f <= 0 upward
      if (tPlane < tMax) tMax = tPlane;
    }
    if (tMin > tMax || tMax < 0) return null;
  }

  return { tEnter: tMin, tExit: tMax, nx, ny, nz };
}

function getWallAabb(gx: number, gz: number, level: number, dir: Dir, type: StructureType, halfThick: number): Aabb3 {
  const cx = gx * TILE_SIZE;
  const cz = gz * TILE_SIZE;
  const baseY = level * FLOOR_HEIGHT;
  const h = type === 'ramp_wall' ? FLOOR_HEIGHT + 0.85 : type === 'armored_fence' ? FENCE_HEIGHT : WALL_HEIGHT;
  const { dx, dz } = dirDelta(dir);
  const edgeX = cx + dx * 0.89;
  const edgeZ = cz + dz * 0.89;
  const spanX = dx !== 0 ? halfThick : 1.0;
  const spanZ = dz !== 0 ? halfThick : 1.0;
  return {
    minX: edgeX - spanX,
    minY: baseY,
    minZ: edgeZ - spanZ,
    maxX: edgeX + spanX,
    maxY: baseY + h,
    maxZ: edgeZ + spanZ,
  };
}

function getCanonicalStructureHit(ray: AimRay3D, s: StructureEntity): BoxHit | null {
  if (s.type === 'ramp') {
    return intersectRayRamp(ray, s);
  }
  if (isFloorStructure(s.type)) {
    const cx = s.gx * TILE_SIZE;
    const cz = s.gz * TILE_SIZE;
    const baseY = s.level * FLOOR_HEIGHT;
    return intersectRayAabb(ray, {
      minX: cx - 1,
      minY: baseY,
      minZ: cz - 1,
      maxX: cx + 1,
      maxY: baseY + FLOOR_HEIGHT,
      maxZ: cz + 1,
    });
  }
  return intersectRayAabb(ray, getWallAabb(s.gx, s.gz, s.level, s.dir, s.type, 0.14));
}

function computeSideFloorLevel(
  anchor: StructureEntity,
  ox: number,
  oz: number,
  placingType: StructureType,
  placingDir: Dir
): number {
  if (anchor.type === 'ramp') {
    const rd = dirDelta(anchor.dir);
    if (ox === rd.dx && oz === rd.dz) {
      return placingType === 'ramp' ? anchor.level + 1 : anchor.level;
    }
    if (ox === -rd.dx && oz === -rd.dz) {
      return Math.max(0, anchor.level - 1);
    }
    return anchor.level;
  }
  if (placingType === 'ramp') {
    const bd = dirDelta(placingDir);
    // Climbing away from a Foundation starts flush on top of it; climbing into it meets its top edge
    return bd.dx === ox && bd.dz === oz ? anchor.level + 1 : anchor.level;
  }
  return anchor.level;
}

function isSlotEmpty(state: WorldState, gx: number, gz: number, level: number, type: StructureType, dir: Dir): boolean {
  if (level < 0 || level > MAX_STRUCTURE_LEVEL) return false;
  const slot = getStructureSlot(type, dir);
  return !state.structures[structureKey(gx, gz, level, slot)];
}

function rayToPointPerpDist(ray: AimRay3D, px: number, py: number, pz: number): { perp: number; along: number } {
  const vx = px - ray.ox;
  const vy = py - ray.oy;
  const vz = pz - ray.oz;
  const along = vx * ray.dx + vy * ray.dy + vz * ray.dz;
  const cx = vx - ray.dx * along;
  const cy = vy - ray.dy * along;
  const cz = vz - ray.dz * along;
  return { perp: Math.hypot(cx, cy, cz), along };
}

/**
 * 3-Tier Architectural Snap Resolver:
 * 1. Canonical Solid Structure Hit (clean cardinal normals, no hollow truss shoot-through,
 *    generous top-rim side-extension zone so bridging from atop elevated decks feels effortless).
 * 2. Magnetic Elevated Side-Snap Halo (tests candidate empty side/stack slots adjacent to placed
 *    structures along the aim ray with expanded vertical & horizontal catch tolerances — prevents
 *    the hologram from dropping to the terrain below or vanishing against the sky!).
 * 3. Ground Placement Fallback (only when aiming away from existing structures onto open terrain).
 */
export function resolveStructureSnap(
  state: WorldState,
  ray: AimRay3D,
  groundHint: GroundRaycastHint | null,
  structureType: StructureType,
  buildDir: Dir,
  maxReach = 28
): ResolvedStructureSnap | null {
  const structures = Object.values(state.structures);

  // =========================================================================
  // TIER 1: Direct hit against canonical solid bounding volumes of placed structures
  // =========================================================================
  let bestDirect: { s: StructureEntity; hit: BoxHit; t: number } | null = null;
  for (const s of structures) {
    // Broad-phase reject far structures
    const sx = s.gx * TILE_SIZE;
    const sy = s.level * FLOOR_HEIGHT + 0.5;
    const sz = s.gz * TILE_SIZE;
    const distSq = (sx - ray.ox) ** 2 + (sy - ray.oy) ** 2 + (sz - ray.oz) ** 2;
    if (distSq > (maxReach + 3.5) ** 2) continue;

    const hit = getCanonicalStructureHit(ray, s);
    if (!hit) continue;
    if (hit.tEnter <= 0.08 || hit.tEnter > maxReach) continue;
    if (!bestDirect || hit.tEnter < bestDirect.t) {
      bestDirect = { s, hit, t: hit.tEnter };
    }
  }

  // If a non-structure obstacle/ground is strictly closer than the structure hit, ignore occluded structure
  const nonStructureDist = groundHint && !groundHint.isStructureHit ? groundHint.distance : Infinity;
  if (bestDirect && bestDirect.t <= nonStructureDist + 0.05) {
    const { s, hit, t } = bestDirect;
    const hx = ray.ox + ray.dx * t;
    const hy = ray.oy + ray.dy * t;
    const hz = ray.oz + ray.dz * t;
    const lx = hx - s.gx * TILE_SIZE;
    const lz = hz - s.gz * TILE_SIZE;

    if (isFloorStructure(structureType)) {
      if (isFloorStructure(s.type)) {
        if (hit.ny > 0.55) {
          if (s.type === 'ramp') {
            const rd = dirDelta(s.dir);
            // Aiming near the lateral rim of a ramp widens it side-by-side if empty; otherwise extend off top!
            const perp = -rd.dz * lx + rd.dx * lz;
            if (Math.abs(perp) > 0.56) {
              const sideSign = Math.sign(perp);
              const ox = -rd.dz * sideSign;
              const oz = rd.dx * sideSign;
              if (isSlotEmpty(state, s.gx + ox, s.gz + oz, s.level, structureType, buildDir)) {
                return { gx: s.gx + ox, gz: s.gz + oz, level: s.level, dir: buildDir, snapMode: 'rim' };
              }
            }
            return {
              gx: s.gx + rd.dx,
              gz: s.gz + rd.dz,
              level: structureType === 'ramp' ? s.level + 1 : s.level,
              dir: buildDir,
              snapMode: 'direct',
            };
          }

          // Top face of a flat Foundation / Glass Foundation:
          // Generous outer rim (0.48m from any edge) snaps SIDEWAYS when that adjacent edge is exposed,
          // making bridging across elevated floors effortless while still stacking in the center!
          const maxAbs = Math.max(Math.abs(lx), Math.abs(lz));
          if (maxAbs > 0.52) {
            const ox = Math.abs(lx) >= Math.abs(lz) ? Math.sign(lx) : 0;
            const oz = Math.abs(lz) > Math.abs(lx) ? Math.sign(lz) : 0;
            const sideLevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
            if (isSlotEmpty(state, s.gx + ox, s.gz + oz, sideLevel, structureType, buildDir)) {
              return { gx: s.gx + ox, gz: s.gz + oz, level: sideLevel, dir: buildDir, snapMode: 'rim' };
            }
          }
          return { gx: s.gx, gz: s.gz, level: s.level + 1, dir: buildDir, snapMode: 'direct' };
        }

        if (hit.ny < -0.55) {
          // Underside of an elevated Foundation: outer rim expands sideways; center stacks downward
          const maxAbs = Math.max(Math.abs(lx), Math.abs(lz));
          if (maxAbs > 0.42) {
            const ox = Math.abs(lx) >= Math.abs(lz) ? Math.sign(lx) : 0;
            const oz = Math.abs(lz) > Math.abs(lx) ? Math.sign(lz) : 0;
            const sideLevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
            if (isSlotEmpty(state, s.gx + ox, s.gz + oz, sideLevel, structureType, buildDir)) {
              return { gx: s.gx + ox, gz: s.gz + oz, level: sideLevel, dir: buildDir, snapMode: 'rim' };
            }
          }
          if (s.level > 0) {
            return { gx: s.gx, gz: s.gz, level: s.level - 1, dir: buildDir, snapMode: 'direct' };
          }
        }

        // Direct side face snap (clean cardinal normal)
        const ox = Math.abs(hit.nx) >= Math.abs(hit.nz) ? Math.sign(hit.nx) : 0;
        const oz = Math.abs(hit.nz) > Math.abs(hit.nx) ? Math.sign(hit.nz) : 0;
        const sideLevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
        return { gx: s.gx + ox, gz: s.gz + oz, level: sideLevel, dir: buildDir, snapMode: 'direct' };
      }

      // Placing a Floor while aiming directly at a Wall: upper half snaps a ceiling/2nd-story deck on top!
      const wallTopLevel = s.type === 'ramp_wall' ? s.level + 1 : s.level + 2;
      if (
        hy > (s.level + 1.15) * FLOOR_HEIGHT &&
        isSlotEmpty(state, s.gx, s.gz, wallTopLevel, structureType, buildDir)
      ) {
        return { gx: s.gx, gz: s.gz, level: wallTopLevel, dir: buildDir, snapMode: 'direct' };
      }
      return { gx: s.gx, gz: s.gz, level: s.level, dir: buildDir, snapMode: 'direct' };
    }

    // Placing a Wall / Window Wall / Ramp Wall while hitting an existing structure:
    if (isFloorStructure(s.type)) {
      const level = s.type === 'ramp' ? s.level : s.level + 1;
      return { gx: s.gx, gz: s.gz, level, dir: buildDir, snapMode: 'direct' };
    }

    // Hitting an existing Wall: outer left/right edges extend horizontally at SAME level & dir; middle stacks vertically!
    const wd = dirDelta(s.dir);
    const tangX = -wd.dz;
    const tangZ = wd.dx;
    const along = lx * tangX + lz * tangZ;
    if (Math.abs(along) > 0.48) {
      const sideSign = Math.sign(along);
      const ngx = s.gx + tangX * sideSign;
      const ngz = s.gz + tangZ * sideSign;
      if (isSlotEmpty(state, ngx, ngz, s.level, structureType, s.dir)) {
        return { gx: ngx, gz: ngz, level: s.level, dir: s.dir, snapMode: 'rim' };
      }
    }
    return {
      gx: s.gx,
      gz: s.gz,
      level: s.level + (s.type === 'ramp_wall' ? 1 : 2),
      dir: s.dir,
      snapMode: 'direct',
    };
  }

  // =========================================================================
  // TIER 2: Magnetic Elevated Side-Snap Halo (Expanded Tolerance Catch Zone!)
  // Intersects aim ray against empty adjacent snap slots around placed structures
  // BEFORE falling through to distant terrain below or empty sky.
  // =========================================================================
  let bestMag: {
    gx: number;
    gz: number;
    level: number;
    dir: Dir;
    score: number;
  } | null = null;
  const visitedCandidates = new Set<string>();

  const evalFloorCandidate = (ngx: number, ngz: number, nlevel: number): void => {
    if (nlevel < 0 || nlevel > MAX_STRUCTURE_LEVEL) return;
    const key = `${ngx},${ngz},${nlevel}`;
    if (visitedCandidates.has(key)) return;
    visitedCandidates.add(key);

    if (!isSlotEmpty(state, ngx, ngz, nlevel, structureType, buildDir)) return;

    const cx = ngx * TILE_SIZE;
    const cz = ngz * TILE_SIZE;
    const baseY = nlevel * FLOOR_HEIGHT;
    const cy = baseY + FLOOR_HEIGHT * 0.5;

    // Broad-phase distance check
    if ((cx - ray.ox) ** 2 + (cy - ray.oy) ** 2 + (cz - ray.oz) ** 2 > (maxReach + 2.5) ** 2) return;

    // Generous magnetic halo: +0.22m horizontal, -0.55m below & +0.55m above (2.10m vertical catch window!)
    // Catches shallow forward-bridging angles from atop elevated decks AND distant side aiming from the ground.
    const haloBox: Aabb3 = {
      minX: cx - 1.22,
      minY: baseY - 0.55,
      minZ: cz - 1.22,
      maxX: cx + 1.22,
      maxY: baseY + FLOOR_HEIGHT + 0.55,
      maxZ: cz + 1.22,
    };
    const haloHit = intersectRayAabb(ray, haloBox);
    if (!haloHit) return;

    const tEnter = Math.max(0, haloHit.tEnter);
    const tMid = 0.5 * (tEnter + haloHit.tExit);
    if (tEnter > maxReach || tMid < 0.55) return;

    // Only beat the terrain if this elevated/adjacent slot is genuinely in front of the ground along the ray!
    if (nonStructureDist < Infinity && tEnter > nonStructureDist - 0.12) return;

    const coreBox: Aabb3 = {
      minX: cx - 1.0,
      minY: baseY,
      minZ: cz - 1.0,
      maxX: cx + 1.0,
      maxY: baseY + FLOOR_HEIGHT,
      maxZ: cz + 1.0,
    };
    const coreHit = intersectRayAabb(ray, coreBox) !== null;
    const { perp } = rayToPointPerpDist(ray, cx, cy, cz);
    if (!coreHit && perp > 1.75) return;

    const groundLevel = getGroundStructureLevel(ngx, ngz);
    const elevatedBonus = nlevel > groundLevel ? -0.7 : 0;
    const score = (coreHit ? 0 : 3.2) + perp * 1.75 + tMid * 0.22 + elevatedBonus;
    if (!bestMag || score < bestMag.score) {
      bestMag = { gx: ngx, gz: ngz, level: nlevel, dir: buildDir, score };
    }
  };

  const evalWallCandidate = (ngx: number, ngz: number, nlevel: number, ndir: Dir): void => {
    if (nlevel < 0 || nlevel > MAX_STRUCTURE_LEVEL) return;
    const key = `${ngx},${ngz},${nlevel},${ndir}`;
    if (visitedCandidates.has(key)) return;
    visitedCandidates.add(key);

    if (!isSlotEmpty(state, ngx, ngz, nlevel, structureType, ndir)) return;

    const coreBox = getWallAabb(ngx, ngz, nlevel, ndir, structureType, 0.24);
    const haloBox = getWallAabb(ngx, ngz, nlevel, ndir, structureType, 0.58);
    haloBox.minY -= 0.4;
    haloBox.maxY += 0.4;
    // Slight horizontal expansion along wall length
    const wd = dirDelta(ndir);
    if (wd.dx === 0) {
      haloBox.minX -= 0.22;
      haloBox.maxX += 0.22;
    } else {
      haloBox.minZ -= 0.22;
      haloBox.maxZ += 0.22;
    }

    const haloHit = intersectRayAabb(ray, haloBox);
    if (!haloHit) return;

    const tEnter = Math.max(0, haloHit.tEnter);
    const tMid = 0.5 * (tEnter + haloHit.tExit);
    if (tEnter > maxReach || tMid < 0.55) return;
    if (nonStructureDist < Infinity && tEnter > nonStructureDist - 0.12) return;

    const cx = 0.5 * (coreBox.minX + coreBox.maxX);
    const cy = 0.5 * (coreBox.minY + coreBox.maxY);
    const cz = 0.5 * (coreBox.minZ + coreBox.maxZ);
    const coreHit = intersectRayAabb(ray, coreBox) !== null;
    const { perp } = rayToPointPerpDist(ray, cx, cy, cz);
    if (!coreHit && perp > 1.75) return;

    const groundLevel = getGroundStructureLevel(ngx, ngz);
    const elevatedBonus = nlevel > groundLevel ? -0.7 : 0;
    const score = (coreHit ? 0 : 3.2) + perp * 1.75 + tMid * 0.22 + elevatedBonus;
    if (!bestMag || score < bestMag.score) {
      bestMag = { gx: ngx, gz: ngz, level: nlevel, dir: ndir, score };
    }
  };

  for (const s of structures) {
    const sx = s.gx * TILE_SIZE;
    const sy = s.level * FLOOR_HEIGHT + 0.5;
    const sz = s.gz * TILE_SIZE;
    if ((sx - ray.ox) ** 2 + (sy - ray.oy) ** 2 + (sz - ray.oz) ** 2 > (maxReach + 4.5) ** 2) continue;

    if (isFloorStructure(structureType)) {
      if (isFloorStructure(s.type)) {
        for (const [ox, oz] of CARDINAL_OFFSETS) {
          const nlevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
          evalFloorCandidate(s.gx + ox, s.gz + oz, nlevel);
        }
      } else {
        // Allow bridging a 2nd-story floor directly off the top of an existing wall
        const topLevel = s.type === 'ramp_wall' ? s.level + 1 : s.level + 2;
        evalFloorCandidate(s.gx, s.gz, topLevel);
      }
    } else {
      // Placing Wall / Window Wall / Ramp Wall
      if (!isFloorStructure(s.type)) {
        const wd = dirDelta(s.dir);
        const tangX = -wd.dz;
        const tangZ = wd.dx;
        // Horizontal wall chaining (both sides) + vertical wall stacking
        evalWallCandidate(s.gx + tangX, s.gz + tangZ, s.level, s.dir);
        evalWallCandidate(s.gx - tangX, s.gz - tangZ, s.level, s.dir);
        evalWallCandidate(s.gx, s.gz, s.level + (s.type === 'ramp_wall' ? 1 : 2), s.dir);
      } else if (structureType === 'ramp_wall' && s.type === 'ramp') {
        // Magnetic snap onto BOTH left & right side edges of any placed Ramp!
        evalWallCandidate(s.gx, s.gz, s.level, ((s.dir + 1) % 4) as Dir);
        evalWallCandidate(s.gx, s.gz, s.level, ((s.dir + 3) % 4) as Dir);
      } else if (s.type !== 'ramp') {
        // Magnetic snap along the active buildDir edge atop elevated Foundations
        evalWallCandidate(s.gx, s.gz, s.level + 1, buildDir);
      }
    }
  }

  if (bestMag) {
    const m = bestMag as { gx: number; gz: number; level: number; dir: Dir };
    return { gx: m.gx, gz: m.gz, level: m.level, dir: m.dir, snapMode: 'magnetic' };
  }

  // =========================================================================
  // TIER 3: Open Terrain Ground Placement Fallback
  // =========================================================================
  if (!groundHint) return null;
  return {
    gx: groundHint.gx,
    gz: groundHint.gz,
    level: getGroundStructureLevel(groundHint.gx, groundHint.gz),
    dir: buildDir,
    snapMode: 'ground',
  };
}
