import {
  FENCE_HEIGHT,
  FLOOR_HEIGHT,
  getGroundStructureLevel,
  getStructureSlot,
  getStructureWorldCenter,
  isFloorStructure,
  MAX_STRUCTURE_LEVEL,
  snapStructureGrid,
  STRUCTURE_HALF,
  STRUCTURE_SPAN_TILES,
  structureKey,
  WALL_HEIGHT,
} from './structures';
import { Dir, dirDelta, StructureEntity, StructureType, WorldState } from './types';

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
  const { cx, cz } = getStructureWorldCenter(s.gx, s.gz);
  const baseY = s.level * FLOOR_HEIGHT;
  const boxHit = intersectRayAabb(ray, {
    minX: cx - STRUCTURE_HALF,
    minY: baseY,
    minZ: cz - STRUCTURE_HALF,
    maxX: cx + STRUCTURE_HALF,
    maxY: baseY + FLOOR_HEIGHT,
    maxZ: cz + STRUCTURE_HALF,
  });
  if (!boxHit) return null;

  // Clip against sloped plane: (y - baseY) - (FLOOR_HEIGHT * 0.5) * (1 + (rdx*(x - cx) + rdz*(z - cz)) / STRUCTURE_HALF) <= 0
  // Since FLOOR_HEIGHT / (2 * STRUCTURE_HALF) = 2 / 4 = 0.5, plane normal is (-0.5 * rdx, 1, -0.5 * rdz)
  const { dx: rdx, dz: rdz } = dirDelta(s.dir);
  const slope = (FLOOR_HEIGHT * 0.5) / STRUCTURE_HALF;
  const pnx = -slope * rdx;
  const pny = 1.0;
  const pnz = -slope * rdz;
  const f0 = pnx * (ray.ox - cx) + pny * (ray.oy - (baseY + FLOOR_HEIGHT * 0.5)) + pnz * (ray.oz - cz);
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
      if (tPlane > tMin) {
        tMin = tPlane;
        const invLen = 1 / Math.hypot(pnx, pny, pnz);
        nx = pnx * invLen;
        ny = pny * invLen;
        nz = pnz * invLen;
      }
    } else {
      if (tPlane < tMax) tMax = tPlane;
    }
    if (tMin > tMax || tMax < 0) return null;
  }

  return { tEnter: tMin, tExit: tMax, nx, ny, nz };
}

function getWallAabb(gx: number, gz: number, level: number, dir: Dir, type: StructureType, halfThick: number): Aabb3 {
  const { cx, cz } = getStructureWorldCenter(gx, gz);
  const baseY = level * FLOOR_HEIGHT;
  const h = type === 'ramp_wall' ? FLOOR_HEIGHT + 1.15 : type === 'armored_fence' ? FENCE_HEIGHT : WALL_HEIGHT;
  const { dx, dz } = dirDelta(dir);
  const edgeOffset = STRUCTURE_HALF - 0.24;
  const edgeX = cx + dx * edgeOffset;
  const edgeZ = cz + dz * edgeOffset;
  const spanX = dx !== 0 ? halfThick : STRUCTURE_HALF;
  const spanZ = dz !== 0 ? halfThick : STRUCTURE_HALF;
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
    const { cx, cz } = getStructureWorldCenter(s.gx, s.gz);
    const baseY = s.level * FLOOR_HEIGHT;
    return intersectRayAabb(ray, {
      minX: cx - STRUCTURE_HALF,
      minY: baseY,
      minZ: cz - STRUCTURE_HALF,
      maxX: cx + STRUCTURE_HALF,
      maxY: baseY + FLOOR_HEIGHT,
      maxZ: cz + STRUCTURE_HALF,
    });
  }
  return intersectRayAabb(ray, getWallAabb(s.gx, s.gz, s.level, s.dir, s.type, 0.24));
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

  const step = STRUCTURE_SPAN_TILES;

  // =========================================================================
  // TIER 1: Direct hit against canonical solid bounding volumes of placed structures
  // =========================================================================
  let bestDirect: { s: StructureEntity; hit: BoxHit; t: number } | null = null;
  for (const s of structures) {
    const { cx: sx, cz: sz } = getStructureWorldCenter(s.gx, s.gz);
    const sy = s.level * FLOOR_HEIGHT + FLOOR_HEIGHT * 0.5;
    const distSq = (sx - ray.ox) ** 2 + (sy - ray.oy) ** 2 + (sz - ray.oz) ** 2;
    if (distSq > (maxReach + 6.5) ** 2) continue;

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
    const { cx: scx, cz: scz } = getStructureWorldCenter(s.gx, s.gz);
    const lx = hx - scx;
    const lz = hz - scz;

    if (isFloorStructure(structureType)) {
      if (isFloorStructure(s.type)) {
        if (hit.ny > 0.55) {
          if (s.type === 'ramp') {
            const rd = dirDelta(s.dir);
            const perp = -rd.dz * lx + rd.dx * lz;
            if (Math.abs(perp) > STRUCTURE_HALF * 0.56) {
              const sideSign = Math.sign(perp);
              const ox = -rd.dz * sideSign;
              const oz = rd.dx * sideSign;
              if (isSlotEmpty(state, s.gx + ox * step, s.gz + oz * step, s.level, structureType, buildDir)) {
                return { gx: s.gx + ox * step, gz: s.gz + oz * step, level: s.level, dir: buildDir, snapMode: 'rim' };
              }
            }
            return {
              gx: s.gx + rd.dx * step,
              gz: s.gz + rd.dz * step,
              level: structureType === 'ramp' ? s.level + 1 : s.level,
              dir: buildDir,
              snapMode: 'direct',
            };
          }

          // Top face of a flat 4m×4m Foundation / Glass Foundation:
          // Outer rim snaps SIDEWAYS onto adjacent 4m×4m cell; center stacks vertically!
          const maxAbs = Math.max(Math.abs(lx), Math.abs(lz));
          if (maxAbs > STRUCTURE_HALF * 0.52) {
            const ox = Math.abs(lx) >= Math.abs(lz) ? Math.sign(lx) : 0;
            const oz = Math.abs(lz) > Math.abs(lx) ? Math.sign(lz) : 0;
            const sideLevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
            if (isSlotEmpty(state, s.gx + ox * step, s.gz + oz * step, sideLevel, structureType, buildDir)) {
              return { gx: s.gx + ox * step, gz: s.gz + oz * step, level: sideLevel, dir: buildDir, snapMode: 'rim' };
            }
          }
          return { gx: s.gx, gz: s.gz, level: s.level + 1, dir: buildDir, snapMode: 'direct' };
        }

        if (hit.ny < -0.55) {
          const maxAbs = Math.max(Math.abs(lx), Math.abs(lz));
          if (maxAbs > STRUCTURE_HALF * 0.42) {
            const ox = Math.abs(lx) >= Math.abs(lz) ? Math.sign(lx) : 0;
            const oz = Math.abs(lz) > Math.abs(lx) ? Math.sign(lz) : 0;
            const sideLevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
            if (isSlotEmpty(state, s.gx + ox * step, s.gz + oz * step, sideLevel, structureType, buildDir)) {
              return { gx: s.gx + ox * step, gz: s.gz + oz * step, level: sideLevel, dir: buildDir, snapMode: 'rim' };
            }
          }
          if (s.level > 0) {
            return { gx: s.gx, gz: s.gz, level: s.level - 1, dir: buildDir, snapMode: 'direct' };
          }
        }

        const ox = Math.abs(hit.nx) >= Math.abs(hit.nz) ? Math.sign(hit.nx) : 0;
        const oz = Math.abs(hit.nz) > Math.abs(hit.nx) ? Math.sign(hit.nz) : 0;
        const sideLevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
        return { gx: s.gx + ox * step, gz: s.gz + oz * step, level: sideLevel, dir: buildDir, snapMode: 'direct' };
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

    // Placing a Wall / Window Wall / Ramp Wall / Blast Door / Armored Fence while hitting an existing structure:
    if (isFloorStructure(s.type)) {
      const level = s.type === 'ramp' ? s.level : s.level + 1;
      return { gx: s.gx, gz: s.gz, level, dir: buildDir, snapMode: 'direct' };
    }

    // Hitting an existing Wall: outer left/right edges extend horizontally at SAME level & dir; middle stacks vertically!
    const wd = dirDelta(s.dir);
    const tangX = -wd.dz;
    const tangZ = wd.dx;
    const along = lx * tangX + lz * tangZ;
    if (Math.abs(along) > STRUCTURE_HALF * 0.48) {
      const sideSign = Math.sign(along);
      const ngx = s.gx + tangX * sideSign * step;
      const ngz = s.gz + tangZ * sideSign * step;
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

    const { cx, cz } = getStructureWorldCenter(ngx, ngz);
    const baseY = nlevel * FLOOR_HEIGHT;
    const cy = baseY + FLOOR_HEIGHT * 0.5;

    if ((cx - ray.ox) ** 2 + (cy - ray.oy) ** 2 + (cz - ray.oz) ** 2 > (maxReach + 5.0) ** 2) return;

    const haloPad = 0.35;
    const haloYPad = 0.8;
    const haloBox: Aabb3 = {
      minX: cx - (STRUCTURE_HALF + haloPad),
      minY: baseY - haloYPad,
      minZ: cz - (STRUCTURE_HALF + haloPad),
      maxX: cx + (STRUCTURE_HALF + haloPad),
      maxY: baseY + FLOOR_HEIGHT + haloYPad,
      maxZ: cz + (STRUCTURE_HALF + haloPad),
    };
    const haloHit = intersectRayAabb(ray, haloBox);
    if (!haloHit) return;

    const tEnter = Math.max(0, haloHit.tEnter);
    const tMid = 0.5 * (tEnter + haloHit.tExit);
    if (tEnter > maxReach || tMid < 0.55) return;

    if (nonStructureDist < Infinity && tEnter > nonStructureDist - 0.12) return;

    const coreBox: Aabb3 = {
      minX: cx - STRUCTURE_HALF,
      minY: baseY,
      minZ: cz - STRUCTURE_HALF,
      maxX: cx + STRUCTURE_HALF,
      maxY: baseY + FLOOR_HEIGHT,
      maxZ: cz + STRUCTURE_HALF,
    };
    const coreHit = intersectRayAabb(ray, coreBox) !== null;
    const { perp } = rayToPointPerpDist(ray, cx, cy, cz);
    if (!coreHit && perp > 3.1) return;

    const groundLevel = getGroundStructureLevel(ngx, ngz);
    const elevatedBonus = nlevel > groundLevel ? -0.8 : 0;
    const score = (coreHit ? 0 : 3.2) + perp * 1.45 + tMid * 0.22 + elevatedBonus;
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

    const coreBox = getWallAabb(ngx, ngz, nlevel, ndir, structureType, 0.34);
    const haloBox = getWallAabb(ngx, ngz, nlevel, ndir, structureType, 0.85);
    haloBox.minY -= 0.6;
    haloBox.maxY += 0.6;
    const wd = dirDelta(ndir);
    if (wd.dx === 0) {
      haloBox.minX -= 0.35;
      haloBox.maxX += 0.35;
    } else {
      haloBox.minZ -= 0.35;
      haloBox.maxZ += 0.35;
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
    if (!coreHit && perp > 3.1) return;

    const groundLevel = getGroundStructureLevel(ngx, ngz);
    const elevatedBonus = nlevel > groundLevel ? -0.8 : 0;
    const score = (coreHit ? 0 : 3.2) + perp * 1.45 + tMid * 0.22 + elevatedBonus;
    if (!bestMag || score < bestMag.score) {
      bestMag = { gx: ngx, gz: ngz, level: nlevel, dir: ndir, score };
    }
  };

  for (const s of structures) {
    const { cx: sx, cz: sz } = getStructureWorldCenter(s.gx, s.gz);
    const sy = s.level * FLOOR_HEIGHT + FLOOR_HEIGHT * 0.5;
    if ((sx - ray.ox) ** 2 + (sy - ray.oy) ** 2 + (sz - ray.oz) ** 2 > (maxReach + 7.5) ** 2) continue;

    if (isFloorStructure(structureType)) {
      if (isFloorStructure(s.type)) {
        for (const [ox, oz] of CARDINAL_OFFSETS) {
          const nlevel = computeSideFloorLevel(s, ox, oz, structureType, buildDir);
          evalFloorCandidate(s.gx + ox * step, s.gz + oz * step, nlevel);
        }
      } else {
        const topLevel = s.type === 'ramp_wall' ? s.level + 1 : s.level + 2;
        evalFloorCandidate(s.gx, s.gz, topLevel);
      }
    } else {
      if (!isFloorStructure(s.type)) {
        const wd = dirDelta(s.dir);
        const tangX = -wd.dz;
        const tangZ = wd.dx;
        evalWallCandidate(s.gx + tangX * step, s.gz + tangZ * step, s.level, s.dir);
        evalWallCandidate(s.gx - tangX * step, s.gz - tangZ * step, s.level, s.dir);
        evalWallCandidate(s.gx, s.gz, s.level + (s.type === 'ramp_wall' ? 1 : 2), s.dir);
      } else if (structureType === 'ramp_wall' && s.type === 'ramp') {
        evalWallCandidate(s.gx, s.gz, s.level, ((s.dir + 1) % 4) as Dir);
        evalWallCandidate(s.gx, s.gz, s.level, ((s.dir + 3) % 4) as Dir);
      } else if (s.type !== 'ramp') {
        evalWallCandidate(s.gx, s.gz, s.level + 1, buildDir);
      }
    }
  }

  if (bestMag) {
    const m = bestMag as { gx: number; gz: number; level: number; dir: Dir };
    return { gx: m.gx, gz: m.gz, level: m.level, dir: m.dir, snapMode: 'magnetic' };
  }

  // =========================================================================
  // TIER 3: Open Terrain Ground Placement Fallback (snapped cleanly to 2×2 architectural macro-grid!)
  // =========================================================================
  if (!groundHint) return null;
  const snappedGx = snapStructureGrid(groundHint.gx);
  const snappedGz = snapStructureGrid(groundHint.gz);
  return {
    gx: snappedGx,
    gz: snappedGz,
    level: getGroundStructureLevel(snappedGx, snappedGz),
    dir: buildDir,
    snapMode: 'ground',
  };
}
