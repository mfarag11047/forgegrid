import { ZiplineEntity } from './types';

/**
 * Pure headless Zipline (`eq_zipline` / Line-Zipper) geometry, validation & traversal math.
 * Zero Three.js or DOM imports so it runs identically in browser client, Node server, and unit tests.
 */

export const ZIPLINE_ITEM_ID = 'eq_zipline';
export const ZIPLINE_MIN_LENGTH = 3.0; // meters minimum anchor-to-anchor span
export const ZIPLINE_MAX_LENGTH = 75.0; // meters maximum anchor-to-anchor 3D span (level, uphill, or downhill)
export const ZIPLINE_POST_HEIGHT = 2.35; // meters above anchor base where the overhead cable attaches
export const ZIPLINE_RIDE_SPEED = 14.5; // m/s cruise speed along cable
export const ZIPLINE_BOOST_SPEED = 18.5; // m/s sprint-boost speed along cable
export const ZIPLINE_ATTACH_RADIUS = 3.0; // meters proximity to grab an anchor post or cable
export const ZIPLINE_PLAYER_HANG_OFFSET = 0.52; // camera eye hangs cleanly beneath the overhead cable

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ZiplineValidationResult {
  valid: boolean;
  distance: number;
  reason?: string;
}

export function validateZiplineSpan(start: Vec3Like, end: Vec3Like): ZiplineValidationResult {
  if (
    !Number.isFinite(start.x) ||
    !Number.isFinite(start.y) ||
    !Number.isFinite(start.z) ||
    !Number.isFinite(end.x) ||
    !Number.isFinite(end.y) ||
    !Number.isFinite(end.z)
  ) {
    return { valid: false, distance: 0, reason: 'Invalid zipline coordinates' };
  }
  const dist = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
  if (dist < ZIPLINE_MIN_LENGTH) {
    return {
      valid: false,
      distance: dist,
      reason: `Target too close (min ${ZIPLINE_MIN_LENGTH.toFixed(0)}m)`,
    };
  }
  if (dist > ZIPLINE_MAX_LENGTH + 0.05) {
    return {
      valid: false,
      distance: dist,
      reason: `Out of range (max ${ZIPLINE_MAX_LENGTH.toFixed(0)}m)`,
    };
  }
  return { valid: true, distance: dist };
}

export function getZiplineCableEndpoints(zl: Pick<ZiplineEntity, 'startX' | 'startY' | 'startZ' | 'endX' | 'endY' | 'endZ'>): {
  a: Vec3Like;
  b: Vec3Like;
  length: number;
} {
  const a: Vec3Like = {
    x: zl.startX,
    y: zl.startY + ZIPLINE_POST_HEIGHT,
    z: zl.startZ,
  };
  const b: Vec3Like = {
    x: zl.endX,
    y: zl.endY + ZIPLINE_POST_HEIGHT,
    z: zl.endZ,
  };
  const length = Math.max(0.001, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  return { a, b, length };
}

/**
 * Samples a world point along the overhead zipline cable at normalized parameter `t` in `[0, 1]`.
 * Includes a subtle natural tension sag so rendered TubeGeometry and player ride height match identically.
 */
export function sampleZiplineCablePoint(
  zl: Pick<ZiplineEntity, 'startX' | 'startY' | 'startZ' | 'endX' | 'endY' | 'endZ'>,
  t: number
): Vec3Like {
  const clamped = Math.max(0, Math.min(1, t));
  const { a, b, length } = getZiplineCableEndpoints(zl);
  const maxSag = Math.min(0.48, length * 0.0085);
  const sag = maxSag * 4 * clamped * (1 - clamped);
  return {
    x: a.x + (b.x - a.x) * clamped,
    y: a.y + (b.y - a.y) * clamped - sag,
    z: a.z + (b.z - a.z) * clamped,
  };
}

export interface NearestZiplineHit {
  zipline: ZiplineEntity;
  t: number;
  distance: number;
  cablePoint: Vec3Like;
  length: number;
  /** +1 means riding start -> end, -1 means riding end -> start */
  direction: 1 | -1;
}

/**
 * Finds the nearest rideable zipline to the player's eye position (checking both anchor posts and full cable span).
 * Chooses initial travel direction automatically: away from an endpoint if boarding near a post,
 * or aligned with camera look vector if boarding mid-cable.
 */
export function findNearestZipline(
  ziplines: readonly ZiplineEntity[],
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  lookDirX: number,
  lookDirZ: number,
  maxRadius = ZIPLINE_ATTACH_RADIUS
): NearestZiplineHit | null {
  let best: NearestZiplineHit | null = null;

  for (const zl of ziplines) {
    const { a, b, length } = getZiplineCableEndpoints(zl);
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    if (abLenSq < 0.01) continue;

    // Project eye point (shifted slightly up toward cable hang point) onto the 3D cable segment
    const probeY = eyeY + ZIPLINE_PLAYER_HANG_OFFSET;
    const apx = eyeX - a.x;
    const apy = probeY - a.y;
    const apz = eyeZ - a.z;
    const rawT = (apx * abx + apy * aby + apz * abz) / abLenSq;
    const t = Math.max(0, Math.min(1, rawT));

    const pt = sampleZiplineCablePoint(zl, t);
    const cableDist = Math.hypot(eyeX - pt.x, probeY - pt.y, eyeZ - pt.z);

    // Also allow grabbing comfortably when standing right next to either vertical anchor post
    const startPostDist = Math.hypot(eyeX - zl.startX, eyeY - (zl.startY + 1.2), eyeZ - zl.startZ);
    const endPostDist = Math.hypot(eyeX - zl.endX, eyeY - (zl.endY + 1.2), eyeZ - zl.endZ);

    let effectiveDist = cableDist;
    let attachT = t;
    if (startPostDist < effectiveDist) {
      effectiveDist = startPostDist;
      attachT = Math.min(0.08, 0.7 / length);
    }
    if (endPostDist < effectiveDist) {
      effectiveDist = endPostDist;
      attachT = Math.max(0.92, 1 - 0.7 / length);
    }

    if (effectiveDist > maxRadius) continue;
    if (best && effectiveDist >= best.distance) continue;

    // Decide natural ride direction:
    // Near start post -> ride toward end (+1); near end post -> ride toward start (-1);
    // Mid-span -> ride in whichever horizontal direction matches where player is looking!
    let direction: 1 | -1;
    if (attachT <= 0.18) {
      direction = 1;
    } else if (attachT >= 0.82) {
      direction = -1;
    } else {
      const dot = abx * lookDirX + abz * lookDirZ;
      direction = dot >= 0 ? 1 : -1;
    }

    best = {
      zipline: zl,
      t: attachT,
      distance: effectiveDist,
      cablePoint: sampleZiplineCablePoint(zl, attachT),
      length,
      direction,
    };
  }

  return best;
}
