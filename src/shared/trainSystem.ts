import { Dir, RailSegmentEntity, TeamId, TILE_SIZE, TrainCarEntity, TrainCarType, WorldState } from './types';
import { getFactorySurfaceInfo } from './structures';
import { getTerrainHeight, getTerrainSlope } from './worldGen';

/**
 * Headless Maglev Unirail Network, Sizing & Magnetic Snapping Engine (100% pure TypeScript — zero Three.js/DOM).
 *
 * All rail cars (`TR-01`, `TR-02`, `TR-03`), ground tracks (`TR-00`), viaducts, and the monumental
 * `TS-01` Freight Station share these exact physical constants so every rail joint, station portal,
 * crane clearance envelope, and train C-clamp hover gap matches to the millimeter.
 */

/** Vertical offset from ground/foundation/station base Y to the bottom of the 1.24m TR-00 concrete I-beam. */
export const RAIL_BEAM_OFFSET_Y = 0.42;

/** Height of the concrete TR-00 I-beam cross-section itself (beam spans [baseY + 0.42 .. baseY + 1.66]). */
export const RAIL_BEAM_HEIGHT_M = 1.24;

/** Monumental TS-01 Freight Station footprint (8 × 9 tiles = 16m wide × 18m long, ~11.6m tall). */
export const TRAIN_STATION_WIDTH_TILES = 8;
export const TRAIN_STATION_DEPTH_TILES = 9;
export const TRAIN_STATION_LENGTH_M = TRAIN_STATION_DEPTH_TILES * TILE_SIZE; // 18.0 m built-in rail
export const TRAIN_STATION_WIDTH_M = TRAIN_STATION_WIDTH_TILES * TILE_SIZE; // 16.0 m total width

/**
 * Local X offset (in meters, relative to building anchor tile (gx, gz) at lx=0, lz=0) of TS-01's built-in central rail.
 * With width = 8 tiles (local X spans [-1.0 .. +15.0], center = +7.0), placing the rail centerline at localX = +8.0
 * (tile column lx = 4) leaves 9.0m on the left (-X) for the side logistics buffer vault + portal leg and 7.0m on the
 * right (+X) for the BAY-01 apron + portal leg, while keeping the rail dead-center on a grid column!
 */
export const TRAIN_STATION_RAIL_LOCAL_X = 8.0; // tile lx = 4 (exact grid column center!)
export const TRAIN_STATION_RAIL_START_LOCAL_Z = -1.0; // front edge of tile lz = 0
export const TRAIN_STATION_RAIL_END_LOCAL_Z = TRAIN_STATION_DEPTH_TILES * TILE_SIZE - 1.0; // +17.0 (back edge of lz = 8)

/** Default nominal center-to-center coupler spacing (TR-02 <-> TR-03 = 10.48m, TR-01 <-> TR-02/03 = 10.58m). */
export const TRAIN_CAR_SPACING_M = 10.52;

/** Minimum center-to-center distance between any two cars on the rail network before overlap is rejected. */
export const TRAIN_CAR_MIN_CLEARANCE_M = 9.4;

/** Local height of the magnetic clamp coupler centerline above railBaseY (car base sits at y + RAIL_BEAM_OFFSET_Y). */
export const TRAIN_COUPLER_LOCAL_Y = 1.94;

export interface TrainCarCouplerSpec {
  /** Local +Z distance from car origin to front clamp connector mating face (meters). */
  frontM: number;
  /** Local -Z distance from car origin to rear clamp connector mating face (meters). */
  rearM: number;
  /** Whether the +Z front end carries an active magnetic clamp coupler (false on TR-01 aerodynamic nose). */
  hasFrontCoupler: boolean;
  /** Whether the -Z rear end carries an active magnetic clamp coupler (true on all cars). */
  hasRearCoupler: boolean;
}

/**
 * Exact per-car magnetic clamp coupler offsets derived 1:1 from the 3D models in renderer.ts:
 * - TR-01: rear magnetic knuckle drum at local z = -5.34m (front nose cowcatcher at +5.45m has no coupler).
 * - TR-02: front receiver block face at +5.24m (block spans 4.74..5.30m), rear knuckle drum at -5.24m.
 * - TR-03: symmetrical front/rear receiver block faces at ±5.24m (blocks span ±4.74..±5.30m).
 * Mating at `offsetA + offsetB` seats each knuckle drum 0.06m inside the opposing receiver pocket with ZERO air gap!
 */
export const TRAIN_CAR_COUPLER_SPECS: Record<TrainCarType, TrainCarCouplerSpec> = {
  train_locomotive: { frontM: 5.45, rearM: 5.34, hasFrontCoupler: false, hasRearCoupler: true },
  train_solid_car: { frontM: 5.24, rearM: 5.24, hasFrontCoupler: true, hasRearCoupler: true },
  train_liquid_car: { frontM: 5.24, rearM: 5.24, hasFrontCoupler: true, hasRearCoupler: true },
};

/** Computes exact center-to-center arc-length spacing so the two clamp connectors physically lock together. */
export function getTrainCarCouplerSpacingM(
  carTypeA: TrainCarType,
  endA: 'front' | 'rear',
  carTypeB: TrainCarType,
  endB: 'front' | 'rear'
): number {
  const specA = TRAIN_CAR_COUPLER_SPECS[carTypeA];
  const specB = TRAIN_CAR_COUPLER_SPECS[carTypeB];
  const offA = endA === 'front' ? specA.frontM : specA.rearM;
  const offB = endB === 'front' ? specB.frontM : specB.rearM;
  return offA + offB;
}

/** Computes exact 3D world position of a car's front (+Z) or rear (-Z) clamp connector socket. */
export function getTrainCarCouplerWorldPos(
  car: Pick<TrainCarEntity, 'carType' | 'x' | 'y' | 'z' | 'yaw' | 'pitch'>,
  end: 'front' | 'rear'
): { x: number; y: number; z: number } {
  const spec = TRAIN_CAR_COUPLER_SPECS[car.carType];
  const localZ = end === 'front' ? spec.frontM : -spec.rearM;
  const localY = TRAIN_COUPLER_LOCAL_Y;
  // Matches Three.js Euler rotation.order = 'YXZ' with rotation.y = yaw, rotation.x = pitch
  const sy = Math.sin(car.yaw);
  const cy = Math.cos(car.yaw);
  const sp = Math.sin(car.pitch);
  const cp = Math.cos(car.pitch);
  const fx = sy * cp;
  const fy = -sp;
  const fz = cy * cp;
  const ux = sy * sp;
  const uy = cp;
  const uz = cy * sp;
  return {
    x: car.x + fx * localZ + ux * localY,
    y: car.y + RAIL_BEAM_OFFSET_Y + fy * localZ + uy * localY,
    z: car.z + fz * localZ + uz * localY,
  };
}

export interface CoupledCarJoint {
  id: string;
  carAId: string;
  carBId: string;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
}

/** Finds every pair of placed train cars whose active clamp connectors are physically locked together. */
export function findCoupledCarPairs(cars: TrainCarEntity[]): CoupledCarJoint[] {
  const joints: CoupledCarJoint[] = [];
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    const specA = TRAIN_CAR_COUPLER_SPECS[a.carType];
    const endsA: Array<'front' | 'rear'> = [];
    if (specA.hasFrontCoupler) endsA.push('front');
    if (specA.hasRearCoupler) endsA.push('rear');
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      // Fast coarse distance filter
      if (Math.hypot(a.x - b.x, a.z - b.z) > 13.0) continue;
      const specB = TRAIN_CAR_COUPLER_SPECS[b.carType];
      const endsB: Array<'front' | 'rear'> = [];
      if (specB.hasFrontCoupler) endsB.push('front');
      if (specB.hasRearCoupler) endsB.push('rear');
      let bestDist = 0.85;
      let bestPair: { pa: { x: number; y: number; z: number }; pb: { x: number; y: number; z: number } } | null = null;
      for (const ea of endsA) {
        const pa = getTrainCarCouplerWorldPos(a, ea);
        for (const eb of endsB) {
          const pb = getTrainCarCouplerWorldPos(b, eb);
          const d = Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
          if (d < bestDist) {
            bestDist = d;
            bestPair = { pa, pb };
          }
        }
      }
      if (bestPair) {
        joints.push({
          id: `${a.id}__${b.id}`,
          carAId: a.id,
          carBId: b.id,
          ax: bestPair.pa.x,
          ay: bestPair.pa.y,
          az: bestPair.pa.z,
          bx: bestPair.pb.x,
          by: bestPair.pb.y,
          bz: bestPair.pb.z,
        });
      }
    }
  }
  return joints;
}

/** Minimum & maximum length of a single placed TR-00 rail segment. */
export const RAIL_MIN_LENGTH_M = 6.0;
export const RAIL_MAX_LENGTH_M = 68.0;

/** Magnetic snap radius for rail-to-rail and rail-to-station endpoints. */
export const RAIL_ENDPOINT_SNAP_RADIUS_M = 5.5;

/** Magnetic snap radius for placing a TS-01 station onto an open TR-00 rail endpoint. */
export const STATION_RAIL_SNAP_RADIUS_M = 7.5;

/** Magnetic snap radius for placing a TR-01/TR-02/TR-03 train car onto any rail segment. */
export const TRAIN_CAR_RAIL_SNAP_RADIUS_M = 9.0;

export function isTrainCarType(t: string): t is TrainCarType {
  return t === 'train_locomotive' || t === 'train_solid_car' || t === 'train_liquid_car';
}

export function isTrainSystemType(t: string): boolean {
  return t === 'train_track' || t === 'train_station' || isTrainCarType(t);
}

/** Converts a cardinal Dir (0=+Z, 1=-X, 2=-Z, 3=+X — matching ForgeGrid rotation `-dir * PI/2`) to a unit XZ vector. */
export function dirToForwardXZ(dir: Dir): { fx: number; fz: number } {
  const rotY = -dir * (Math.PI / 2);
  // Local +Z rotated by rotY around Y: (sin(rotY), cos(rotY))
  return { fx: Math.round(Math.sin(rotY)), fz: Math.round(Math.cos(rotY)) };
}

/** Transforms a TS-01 station local coordinate (lxMeters, lzMeters) relative to anchor (gx, gz, dir) into world XZ. */
export function stationLocalToWorldXZ(
  gx: number,
  gz: number,
  dir: Dir,
  localX: number,
  localZ: number
): { x: number; z: number } {
  const rotY = -dir * (Math.PI / 2);
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const anchorX = gx * TILE_SIZE;
  const anchorZ = gz * TILE_SIZE;
  return {
    x: anchorX + localX * c + localZ * s,
    z: anchorZ - localX * s + localZ * c,
  };
}

/** Computes the exact world-space built-in 18m rail segment for a TS-01 Freight Station placed at (gx, gz, dir). */
export function computeStationBuiltInRail(
  state: WorldState,
  gx: number,
  gz: number,
  dir: Dir,
  stationKey: string,
  teamId: TeamId = 'player',
  baseYOverride?: number
): RailSegmentEntity {
  const startW = stationLocalToWorldXZ(gx, gz, dir, TRAIN_STATION_RAIL_LOCAL_X, TRAIN_STATION_RAIL_START_LOCAL_Z);
  const endW = stationLocalToWorldXZ(gx, gz, dir, TRAIN_STATION_RAIL_LOCAL_X, TRAIN_STATION_RAIL_END_LOCAL_Z);
  const midW = stationLocalToWorldXZ(
    gx,
    gz,
    dir,
    TRAIN_STATION_RAIL_LOCAL_X,
    (TRAIN_STATION_RAIL_START_LOCAL_Z + TRAIN_STATION_RAIL_END_LOCAL_Z) * 0.5
  );
  const surf = getFactorySurfaceInfo(state, gx, gz);
  const anchorX = gx * TILE_SIZE;
  const anchorZ = gz * TILE_SIZE;
  const baseY =
    baseYOverride !== undefined
      ? baseYOverride
      : surf.topLevel >= 0
        ? surf.centerY
        : getTerrainHeight(anchorX, anchorZ);

  const dx = endW.x - startW.x;
  const dz = endW.z - startW.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const tx = dx / len;
  const tz = dz / len;

  return {
    id: `rail_st_${stationKey}`,
    startX: startW.x,
    startY: baseY,
    startZ: startW.z,
    startTx: tx,
    startTz: tz,
    endX: endW.x,
    endY: baseY,
    endZ: endW.z,
    endTx: tx,
    endTz: tz,
    style: 'station',
    stationKey,
    teamId,
  };
}

export interface RailPose {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  /** World Y rotation such that local +Z aligns with (tx, tz) */
  yaw: number;
  /** Pitch around local X (positive pitches nose down, matching Three.js lookAt along +Z) */
  pitch: number;
}

/**
 * Evaluates a cubic Hermite rail segment at parameter `t ∈ [0, 1]`.
 * Guarantees C1 continuity across snapped rail-to-rail and rail-to-station joints!
 */
export function evaluateRailSegment(seg: RailSegmentEntity, tRaw: number): RailPose {
  const t = Math.max(0, Math.min(1, tRaw));
  const dx = seg.endX - seg.startX;
  const dy = seg.endY - seg.startY;
  const dz = seg.endZ - seg.startZ;
  const chord = Math.max(0.1, Math.hypot(dx, dy, dz));
  const handle = chord * 0.42;

  const m0x = seg.startTx * handle;
  const m0y = dy * 0.42;
  const m0z = seg.startTz * handle;
  const m1x = seg.endTx * handle;
  const m1y = dy * 0.42;
  const m1z = seg.endTz * handle;

  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const x = h00 * seg.startX + h10 * m0x + h01 * seg.endX + h11 * m1x;
  const y = h00 * seg.startY + h10 * m0y + h01 * seg.endY + h11 * m1y;
  const z = h00 * seg.startZ + h10 * m0z + h01 * seg.endZ + h11 * m1z;

  const dh00 = 6 * t2 - 6 * t;
  const dh10 = 3 * t2 - 4 * t + 1;
  const dh01 = -6 * t2 + 6 * t;
  const dh11 = 3 * t2 - 2 * t;

  let vx = dh00 * seg.startX + dh10 * m0x + dh01 * seg.endX + dh11 * m1x;
  let vy = dh00 * seg.startY + dh10 * m0y + dh01 * seg.endY + dh11 * m1y;
  let vz = dh00 * seg.startZ + dh10 * m0z + dh01 * seg.endZ + dh11 * m1z;
  const vLen = Math.hypot(vx, vy, vz);
  if (vLen > 1e-5) {
    vx /= vLen;
    vy /= vLen;
    vz /= vLen;
  } else {
    vx = seg.startTx;
    vy = 0;
    vz = seg.startTz;
  }

  const horiz = Math.hypot(vx, vz);
  const yaw = Math.atan2(vx, vz);
  const pitch = -Math.atan2(vy, Math.max(1e-4, horiz));
  return { x, y, z, tx: vx, ty: vy, tz: vz, yaw, pitch };
}

/** Computes approximate arc length of a rail segment in meters. */
export function getRailSegmentLength(seg: RailSegmentEntity, steps = 20): number {
  let len = 0;
  let prev = evaluateRailSegment(seg, 0);
  for (let i = 1; i <= steps; i++) {
    const cur = evaluateRailSegment(seg, i / steps);
    len += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    prev = cur;
  }
  return len;
}

export interface RailEndpoint {
  segId: string;
  which: 'start' | 'end';
  x: number;
  y: number;
  z: number;
  /** Outward-pointing unit tangent (leaving this segment into the next segment) */
  outTx: number;
  outTz: number;
  isStation: boolean;
}

/** Lists all endpoints across every placed TR-00 rail and TS-01 built-in station rail. */
export function collectRailEndpoints(segments: RailSegmentEntity[]): RailEndpoint[] {
  const out: RailEndpoint[] = [];
  for (const seg of segments) {
    const isStation = seg.style === 'station';
    out.push({
      segId: seg.id,
      which: 'start',
      x: seg.startX,
      y: seg.startY,
      z: seg.startZ,
      outTx: -seg.startTx,
      outTz: -seg.startTz,
      isStation,
    });
    out.push({
      segId: seg.id,
      which: 'end',
      x: seg.endX,
      y: seg.endY,
      z: seg.endZ,
      outTx: seg.endTx,
      outTz: seg.endTz,
      isStation,
    });
  }
  return out;
}

export interface RailAnchorSnap {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  snapped: boolean;
  snapKind: 'none' | 'station' | 'rail';
  snapLabel: string;
  snappedSegId?: string;
}

/**
 * Resolves a rail start/end anchor in world space:
 * magnetically snaps to any nearby TS-01 Station built-in rail socket or TR-00 Rail endpoint within 5.5m!
 */
export function resolveRailAnchor(
  state: WorldState,
  worldX: number,
  worldY: number,
  worldZ: number,
  fallbackDir: Dir,
  excludeSegId?: string
): RailAnchorSnap {
  const segments = state.railSegments ?? [];
  const endpoints = collectRailEndpoints(segments);
  let best: RailEndpoint | null = null;
  let bestDist = RAIL_ENDPOINT_SNAP_RADIUS_M;

  for (const ep of endpoints) {
    if (excludeSegId && ep.segId === excludeSegId) continue;
    const d = Math.hypot(ep.x - worldX, ep.z - worldZ);
    if (d < bestDist && Math.abs(ep.y - worldY) < 6.0) {
      bestDist = d;
      best = ep;
    }
  }

  if (best) {
    return {
      x: best.x,
      y: best.y,
      z: best.z,
      tx: best.outTx,
      tz: best.outTz,
      snapped: true,
      snapKind: best.isStation ? 'station' : 'rail',
      snapLabel: best.isStation ? 'TS-01 STATION RAIL' : 'TR-00 RAIL END',
      snappedSegId: best.segId,
    };
  }

  // Free placement: snap cleanly to the 2m grid and rest on terrain or elevated foundation deck
  const gx = Math.round(worldX / TILE_SIZE);
  const gz = Math.round(worldZ / TILE_SIZE);
  const sx = gx * TILE_SIZE;
  const sz = gz * TILE_SIZE;
  const surf = getFactorySurfaceInfo(state, gx, gz);
  const sy = surf.topLevel >= 0 ? surf.centerY : getTerrainHeight(sx, sz);
  const fwd = dirToForwardXZ(fallbackDir);

  return {
    x: sx,
    y: sy,
    z: sz,
    tx: fwd.fx,
    tz: fwd.fz,
    snapped: false,
    snapKind: 'none',
    snapLabel: `(${gx}, ${gz})`,
  };
}

export interface RailPlanResult {
  valid: boolean;
  reason?: string;
  segment: RailSegmentEntity;
  lengthM: number;
  plateCost: number;
  beamCost: number;
  startSnapped: boolean;
  endSnapped: boolean;
  snapSummary?: string;
}

/**
 * Plans a smooth Hermite TR-00 Maglev Rail segment between a start anchor and an end cursor anchor.
 * Automatically aligns tangents to snapped rail/station sockets, validates curvature & slope, and picks
 * 'ground' vs 'viaduct' automatically (or obeys manual style override).
 */
export function computeRailPlan(
  state: WorldState,
  start: RailAnchorSnap,
  end: RailAnchorSnap,
  styleOverride: 'auto' | 'ground' | 'viaduct' = 'auto',
  teamId: TeamId = 'player'
): RailPlanResult {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;
  const chord = Math.hypot(dx, dz);
  const dirX = chord > 1e-4 ? dx / chord : start.tx;
  const dirZ = chord > 1e-4 ? dz / chord : start.tz;

  // Start tangent: strictly lock to snapped rail/station outward tangent; otherwise aim straight toward cursor!
  const startTx = start.snapped ? start.tx : dirX;
  const startTz = start.snapped ? start.tz : dirZ;

  // End tangent: if snapped to a rail/station endpoint, ENTER opposite its outward tangent;
  // otherwise compute a natural smooth curve exit tangent reflected across the chord!
  let endTx: number;
  let endTz: number;
  if (end.snapped) {
    endTx = -end.tx;
    endTz = -end.tz;
  } else if (start.snapped) {
    // Smooth circular-arc-like exit tangent: reflect start tangent across chord perpendicular
    const dot = startTx * dirX + startTz * dirZ;
    endTx = 2 * dot * dirX - startTx;
    endTz = 2 * dot * dirZ - startTz;
    const eLen = Math.hypot(endTx, endTz);
    if (eLen > 1e-4) {
      endTx /= eLen;
      endTz /= eLen;
    } else {
      endTx = dirX;
      endTz = dirZ;
    }
  } else {
    endTx = dirX;
    endTz = dirZ;
  }

  // Evaluate terrain clearance along mid-span to auto-choose 'viaduct' vs 'ground'
  const draft: RailSegmentEntity = {
    id: 'preview_rail',
    startX: start.x,
    startY: start.y,
    startZ: start.z,
    startTx,
    startTz,
    endX: end.x,
    endY: end.y,
    endZ: end.z,
    endTx,
    endTz,
    style: 'ground',
    teamId,
  };

  let maxClearance = 0;
  let minClearance = Infinity;
  let maxCurvatureSin = 0;
  let prevPose = evaluateRailSegment(draft, 0);
  let totalLen = 0;
  const samples = 20;
  for (let i = 1; i <= samples; i++) {
    const p = evaluateRailSegment(draft, i / samples);
    const stepLen = Math.hypot(p.x - prevPose.x, p.y - prevPose.y, p.z - prevPose.z);
    totalLen += stepLen;
    const gY = getTerrainHeight(p.x, p.z);
    const clearance = p.y - gY;
    if (clearance > maxClearance) maxClearance = clearance;
    if (clearance < minClearance) minClearance = clearance;
    // Check horizontal angular turn rate per meter using yaw delta (prevents false curvature triggers on straight slopes!)
    let dYaw = p.yaw - prevPose.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const turnPerM = stepLen > 0.05 ? Math.abs(dYaw) / stepLen : 0;
    if (turnPerM > maxCurvatureSin) maxCurvatureSin = turnPerM;
    prevPose = p;
  }

  const chosenStyle: 'ground' | 'viaduct' =
    styleOverride !== 'auto'
      ? styleOverride
      : maxClearance > 1.35 || Math.abs(dy) > 2.0
        ? 'viaduct'
        : 'ground';
  draft.style = chosenStyle;

  let valid = true;
  let reason: string | undefined;

  if (totalLen < RAIL_MIN_LENGTH_M) {
    valid = false;
    reason = `Rail too short (min ${RAIL_MIN_LENGTH_M} m)`;
  } else if (totalLen > RAIL_MAX_LENGTH_M) {
    valid = false;
    reason = `Rail too long (max ${RAIL_MAX_LENGTH_M} m per span)`;
  } else if (start.snapped && startTx * dirX + startTz * dirZ < 0.25) {
    valid = false;
    reason = 'Turn too sharp from snapped rail socket — drag further forward';
  } else if (end.snapped && endTx * dirX + endTz * dirZ < 0.25) {
    valid = false;
    reason = 'Entry angle too sharp for target rail/station socket';
  } else if (maxCurvatureSin > 0.145) {
    // Min curve radius ~7m (comfortable for 11m maglev cars)
    valid = false;
    reason = 'Curve radius too tight for Maglev Unirail';
  } else if (Math.abs(dy) / Math.max(1, totalLen) > 0.30) {
    valid = false;
    reason = 'Slope too steep for Maglev Unirail (max 30%)';
  } else if (minClearance < -2.2) {
    valid = false;
    reason = 'Rail clips underground — raise elevation or use shorter span';
  }

  const segUnits = Math.max(1, Math.ceil(totalLen / 8));
  const plateCost = segUnits * 2;
  const beamCost = segUnits * 2;
  const snapParts: string[] = [];
  if (start.snapped) snapParts.push(start.snapLabel);
  if (end.snapped) snapParts.push(end.snapLabel);

  return {
    valid,
    reason,
    segment: draft,
    lengthM: totalLen,
    plateCost,
    beamCost,
    startSnapped: start.snapped,
    endSnapped: end.snapped,
    snapSummary: snapParts.length > 0 ? snapParts.join(' → ') : undefined,
  };
}

/**
 * When placing a TS-01 Maglev Freight Station, magnetically snaps its (gx, gz, dir) if aiming near
 * any open TR-00 rail endpoint so the station's built-in 18m rail aligns flush with the existing track!
 */
export function resolveStationRailSnap(
  state: WorldState,
  rawGx: number,
  rawGz: number,
  fallbackDir: Dir
): { gx: number; gz: number; dir: Dir; snapped: boolean; snapLabel?: string; baseYOverride?: number } {
  const segments = (state.railSegments ?? []).filter((s) => s.style !== 'station');
  if (segments.length === 0) {
    return { gx: rawGx, gz: rawGz, dir: fallbackDir, snapped: false };
  }

  const endpoints = collectRailEndpoints(segments);
  const rawCenter = stationLocalToWorldXZ(
    rawGx,
    rawGz,
    fallbackDir,
    TRAIN_STATION_RAIL_LOCAL_X,
    (TRAIN_STATION_RAIL_START_LOCAL_Z + TRAIN_STATION_RAIL_END_LOCAL_Z) * 0.5
  );

  // Check if either built-in rail end of the candidate station OR the cursor itself is near an open rail endpoint
  const rawStart = stationLocalToWorldXZ(rawGx, rawGz, fallbackDir, TRAIN_STATION_RAIL_LOCAL_X, TRAIN_STATION_RAIL_START_LOCAL_Z);
  const rawEnd = stationLocalToWorldXZ(rawGx, rawGz, fallbackDir, TRAIN_STATION_RAIL_LOCAL_X, TRAIN_STATION_RAIL_END_LOCAL_Z);
  const cursorX = rawGx * TILE_SIZE;
  const cursorZ = rawGz * TILE_SIZE;

  let bestEp: RailEndpoint | null = null;
  let bestDist = STATION_RAIL_SNAP_RADIUS_M;

  for (const ep of endpoints) {
    const d = Math.min(
      Math.hypot(ep.x - cursorX, ep.z - cursorZ),
      Math.hypot(ep.x - rawStart.x, ep.z - rawStart.z),
      Math.hypot(ep.x - rawEnd.x, ep.z - rawEnd.z),
      Math.hypot(ep.x - rawCenter.x, ep.z - rawCenter.z)
    );
    if (d < bestDist) {
      bestDist = d;
      bestEp = ep;
    }
  }

  if (!bestEp) {
    return { gx: rawGx, gz: rawGz, dir: fallbackDir, snapped: false };
  }

  // Pick the cardinal Dir (0..3) whose forward vector best aligns with the rail endpoint's outward tangent
  let bestDir: Dir = fallbackDir;
  let bestDot = -2;
  for (const d of [0, 1, 2, 3] as Dir[]) {
    const f = dirToForwardXZ(d);
    const dot = f.fx * bestEp.outTx + f.fz * bestEp.outTz;
    if (dot > bestDot) {
      bestDot = dot;
      bestDir = d;
    }
  }

  // Solve for anchor (gx, gz) such that stationLocalToWorldXZ(gx, gz, bestDir, RAIL_LOCAL_X, RAIL_START_LOCAL_Z) == (bestEp.x, bestEp.z)!
  const rotY = -bestDir * (Math.PI / 2);
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const offX = TRAIN_STATION_RAIL_LOCAL_X * c + TRAIN_STATION_RAIL_START_LOCAL_Z * s;
  const offZ = -TRAIN_STATION_RAIL_LOCAL_X * s + TRAIN_STATION_RAIL_START_LOCAL_Z * c;
  const snappedGx = Math.round((bestEp.x - offX) / TILE_SIZE);
  const snappedGz = Math.round((bestEp.z - offZ) / TILE_SIZE);

  // Also check if terrain slope is reasonable
  if (getTerrainSlope(bestEp.x, bestEp.z) > 1.2) {
    return { gx: rawGx, gz: rawGz, dir: fallbackDir, snapped: false };
  }

  return {
    gx: snappedGx,
    gz: snappedGz,
    dir: bestDir,
    snapped: true,
    snapLabel: 'SNAPPED TO TR-00 MAGLEV RAIL',
    baseYOverride: bestEp.y,
  };
}

/**
 * Walks `signedDistM` meters along a connected chain of rail segments starting from `(startSegId, startT)`.
 * Seamlessly crosses connected rail-to-rail AND rail-to-station joints!
 */
export function walkRailNetwork(
  segments: RailSegmentEntity[],
  startSegId: string,
  startT: number,
  signedDistM: number
): { segId: string; t: number; pose: RailPose; dirSign: 1 | -1; reachedEnd: boolean } | null {
  let curSeg = segments.find((s) => s.id === startSegId);
  if (!curSeg) return null;

  let curT = Math.max(0, Math.min(1, startT));
  let remaining = Math.abs(signedDistM);
  let travelSign: 1 | -1 = signedDistM >= 0 ? 1 : -1;
  const visited = new Set<string>();

  for (let hops = 0; hops < 12; hops++) {
    // True arc-length march along curSeg from curT toward 1 (travelSign > 0) or 0 (travelSign < 0)
    const steps = 48;
    const endT = travelSign > 0 ? 1 : 0;
    let prevT = curT;
    let prevP = evaluateRailSegment(curSeg, prevT);
    let walkedOnSeg = 0;
    let reachedTarget = false;
    let targetT = endT;

    if (Math.abs(endT - curT) > 1e-5) {
      for (let i = 1; i <= steps; i++) {
        const candT = curT + ((endT - curT) * i) / steps;
        const candP = evaluateRailSegment(curSeg, candT);
        const stepM = Math.hypot(candP.x - prevP.x, candP.y - prevP.y, candP.z - prevP.z);
        if (walkedOnSeg + stepM >= remaining - 1e-4) {
          const frac = stepM > 1e-5 ? Math.max(0, Math.min(1, (remaining - walkedOnSeg) / stepM)) : 0;
          targetT = prevT + (candT - prevT) * frac;
          reachedTarget = true;
          break;
        }
        walkedOnSeg += stepM;
        prevT = candT;
        prevP = candP;
      }
    }

    if (reachedTarget) {
      return {
        segId: curSeg.id,
        t: targetT,
        pose: evaluateRailSegment(curSeg, targetT),
        dirSign: travelSign,
        reachedEnd: false,
      };
    }

    // Cross the joint at curT = 1 (if travelSign > 0) or curT = 0 (if travelSign < 0)
    remaining = Math.max(0, remaining - walkedOnSeg);
    const exitX = travelSign > 0 ? curSeg.endX : curSeg.startX;
    const exitY = travelSign > 0 ? curSeg.endY : curSeg.startY;
    const exitZ = travelSign > 0 ? curSeg.endZ : curSeg.startZ;
    const exitTx = travelSign > 0 ? curSeg.endTx : -curSeg.startTx;
    const exitTz = travelSign > 0 ? curSeg.endTz : -curSeg.startTz;

    visited.add(curSeg.id);
    let nextSeg: RailSegmentEntity | null = null;
    let nextEntryT = 0;
    let nextTravelSign: 1 | -1 = 1;
    let bestScore = -1;

    for (const cand of segments) {
      if (cand.id === curSeg.id || visited.has(cand.id)) continue;
      // Check cand.start
      const dStart = Math.hypot(cand.startX - exitX, cand.startZ - exitZ);
      if (dStart < 0.85 && Math.abs(cand.startY - exitY) < 0.85) {
        const align = exitTx * cand.startTx + exitTz * cand.startTz;
        if (align > 0.65 && align > bestScore) {
          bestScore = align;
          nextSeg = cand;
          nextEntryT = 0;
          nextTravelSign = 1;
        }
      }
      // Check cand.end
      const dEnd = Math.hypot(cand.endX - exitX, cand.endZ - exitZ);
      if (dEnd < 0.85 && Math.abs(cand.endY - exitY) < 0.85) {
        const align = exitTx * -cand.endTx + exitTz * -cand.endTz;
        if (align > 0.65 && align > bestScore) {
          bestScore = align;
          nextSeg = cand;
          nextEntryT = 1;
          nextTravelSign = -1;
        }
      }
    }

    if (!nextSeg) {
      const clampedT = travelSign > 0 ? 1 : 0;
      return {
        segId: curSeg.id,
        t: clampedT,
        pose: evaluateRailSegment(curSeg, clampedT),
        dirSign: travelSign,
        reachedEnd: true,
      };
    }

    curSeg = nextSeg;
    curT = nextEntryT;
    travelSign = nextTravelSign;
  }

  return {
    segId: curSeg.id,
    t: curT,
    pose: evaluateRailSegment(curSeg, curT),
    dirSign: travelSign,
    reachedEnd: true,
  };
}

export interface TrainCarSnapResult {
  valid: boolean;
  reason?: string;
  carType: TrainCarType;
  railSegId: string;
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  facingSign: 1 | -1;
  onStation: boolean;
  coupledToCarId?: string;
  coupledJointPos?: { x: number; y: number; z: number };
  snapLabel: string;
}

/**
 * Projects a player's build-cursor world coordinate onto the nearest TR-00 Maglev Rail or TS-01 Station built-in rail,
 * aligns the train car strictly onto the track centerline & elevation, and magnetically snaps clamp-to-clamp
 * onto any open coupler socket of an adjacent locomotive or cargo car (exact per-car spacing, zero air gap)!
 */
export function resolveTrainCarPlacement(
  state: WorldState,
  carType: TrainCarType,
  worldX: number,
  worldY: number,
  worldZ: number,
  facingSign: 1 | -1 = 1
): TrainCarSnapResult {
  const segments = state.railSegments ?? [];
  const existingCars = state.trainCars ?? [];

  let bestSeg: RailSegmentEntity | null = null;
  let bestT = 0.5;
  let bestPose: RailPose | null = null;
  let bestDist = TRAIN_CAR_RAIL_SNAP_RADIUS_M;

  for (const seg of segments) {
    const samples = Math.max(12, Math.ceil(getRailSegmentLength(seg, 8) / 1.5));
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = evaluateRailSegment(seg, t);
      const d = Math.hypot(p.x - worldX, p.z - worldZ);
      if (d < bestDist && Math.abs(p.y + RAIL_BEAM_OFFSET_Y - worldY) < 9.0) {
        bestDist = d;
        bestSeg = seg;
        bestT = t;
        bestPose = p;
      }
    }
  }

  if (!bestSeg || !bestPose) {
    return {
      valid: false,
      reason: 'Aim at a TR-00 Maglev Unirail or TS-01 Station track to place',
      carType,
      railSegId: '',
      t: 0.5,
      x: worldX,
      y: worldY,
      z: worldZ,
      yaw: 0,
      pitch: 0,
      facingSign,
      onStation: false,
      snapLabel: 'NO RAIL TARGET',
    };
  }

  // Refine closest point locally around bestT
  const refineSpan = 0.06;
  for (let i = -8; i <= 8; i++) {
    const tCand = Math.max(0, Math.min(1, bestT + (i / 8) * refineSpan));
    const p = evaluateRailSegment(bestSeg, tCand);
    const d = Math.hypot(p.x - worldX, p.z - worldZ);
    if (d < bestDist) {
      bestDist = d;
      bestT = tCand;
      bestPose = p;
    }
  }

  let finalSegId = bestSeg.id;
  let finalT = bestT;
  let finalPose = bestPose;
  let effectiveFacingSign: 1 | -1 = facingSign;
  let coupledToCarId: string | undefined;
  let coupledJointPos: { x: number; y: number; z: number } | undefined;

  // Magnetic Clamp-to-Clamp Consist Auto-Coupling:
  // Inspect every open active coupler socket on nearby placed cars and snap the new car's clamp flush against it!
  const newSpec = TRAIN_CAR_COUPLER_SPECS[carType];
  interface CouplerCandidate {
    other: TrainCarEntity;
    otherEnd: 'front' | 'rear';
    newEnd: 'front' | 'rear';
    stepSign: 1 | -1;
    spacingM: number;
    socketWorld: { x: number; y: number; z: number };
    cursorDist: number;
  }
  let bestCandidate: CouplerCandidate | null = null;

  for (const car of existingCars) {
    if (Math.hypot(car.x - bestPose.x, car.z - bestPose.z) > 19.5) continue;
    const carSeg = segments.find((s) => s.id === car.railSegId);
    if (!carSeg) continue;
    const carSpec = TRAIN_CAR_COUPLER_SPECS[car.carType];
    const ends: Array<'front' | 'rear'> = [];
    if (carSpec.hasFrontCoupler) ends.push('front');
    if (carSpec.hasRearCoupler) ends.push('rear');

    for (const otherEnd of ends) {
      const socketWorld = getTrainCarCouplerWorldPos(car, otherEnd);
      // Skip sockets that are already occupied by another coupled car
      const alreadyOccupied = existingCars.some((otherCar) => {
        if (otherCar.id === car.id) return false;
        const os = TRAIN_CAR_COUPLER_SPECS[otherCar.carType];
        const checkEnds: Array<'front' | 'rear'> = [];
        if (os.hasFrontCoupler) checkEnds.push('front');
        if (os.hasRearCoupler) checkEnds.push('rear');
        return checkEnds.some((oe) => {
          const p = getTrainCarCouplerWorldPos(otherCar, oe);
          return Math.hypot(p.x - socketWorld.x, p.y - socketWorld.y, p.z - socketWorld.z) < 1.25;
        });
      });
      if (alreadyOccupied) continue;

      // Determine which spline direction (+1 or -1) moves OUTWARD from `car` through `otherEnd`:
      // car's +Z ('front') points along car.facingSign; car's -Z ('rear') points along -car.facingSign
      const stepSign: 1 | -1 = otherEnd === 'front' ? car.facingSign : (car.facingSign > 0 ? -1 : 1);
      // Determine which end of the NEW car locks onto `otherEnd`:
      // - TR-01 Locomotive only has a rear clamp ('rear'), so we always lock its rear clamp inward (nose outward!)
      // - Cargo cars (TR-02 / TR-03) have clamps on both ends; pick the end facing back toward `car`!
      const newEnd: 'front' | 'rear' = !newSpec.hasFrontCoupler
        ? 'rear'
        : facingSign === stepSign
          ? 'rear'
          : 'front';
      const spacingM = getTrainCarCouplerSpacingM(car.carType, otherEnd, carType, newEnd);
      const dToSocket = Math.hypot(bestPose.x - socketWorld.x, bestPose.z - socketWorld.z);
      if (dToSocket > 12.5) continue;

      if (!bestCandidate || dToSocket < bestCandidate.cursorDist) {
        bestCandidate = {
          other: car,
          otherEnd,
          newEnd,
          stepSign,
          spacingM,
          socketWorld,
          cursorDist: dToSocket,
        };
      }
    }
  }

  if (bestCandidate) {
    const stepped = walkRailNetwork(
      segments,
      bestCandidate.other.railSegId,
      bestCandidate.other.t,
      bestCandidate.stepSign * bestCandidate.spacingM
    );
    if (stepped && !stepped.reachedEnd) {
      finalSegId = stepped.segId;
      finalT = stepped.t;
      finalPose = stepped.pose;
      coupledToCarId = bestCandidate.other.id;
      // Auto-orient TR-01 Locomotive so its rear magnetic clamp locks into the target car & its nose faces outward!
      if (!newSpec.hasFrontCoupler) {
        effectiveFacingSign = stepped.dirSign;
      } else {
        effectiveFacingSign = facingSign;
      }
      const previewYaw = effectiveFacingSign > 0 ? finalPose.yaw : finalPose.yaw + Math.PI;
      const previewPitch = effectiveFacingSign > 0 ? finalPose.pitch : -finalPose.pitch;
      const actualNewEnd: 'front' | 'rear' = !newSpec.hasFrontCoupler
        ? 'rear'
        : effectiveFacingSign === stepped.dirSign
          ? 'rear'
          : 'front';
      const newSocketWorld = getTrainCarCouplerWorldPos(
        {
          carType,
          x: finalPose.x,
          y: finalPose.y,
          z: finalPose.z,
          yaw: previewYaw,
          pitch: previewPitch,
        },
        actualNewEnd
      );
      coupledJointPos = {
        x: (bestCandidate.socketWorld.x + newSocketWorld.x) * 0.5,
        y: (bestCandidate.socketWorld.y + newSocketWorld.y) * 0.5,
        z: (bestCandidate.socketWorld.z + newSocketWorld.z) * 0.5,
      };
    }
  }

  const finalYaw = effectiveFacingSign > 0 ? finalPose.yaw : finalPose.yaw + Math.PI;
  const finalPitch = effectiveFacingSign > 0 ? finalPose.pitch : -finalPose.pitch;

  // Reject overlap with any existing placed train car
  for (const car of existingCars) {
    const d = Math.hypot(car.x - finalPose.x, car.z - finalPose.z);
    if (d < TRAIN_CAR_MIN_CLEARANCE_M) {
      return {
        valid: false,
        reason: 'Track space occupied by another train car',
        carType,
        railSegId: finalSegId,
        t: finalT,
        x: finalPose.x,
        y: finalPose.y,
        z: finalPose.z,
        yaw: finalYaw,
        pitch: finalPitch,
        facingSign: effectiveFacingSign,
        onStation: bestSeg.style === 'station',
        coupledToCarId,
        coupledJointPos,
        snapLabel: 'OCCUPIED',
      };
    }
  }

  // Ensure both ends of the 11m car sit safely on connected track (don't overhang off a dead end by more than 2.5m)
  const frontCheck = walkRailNetwork(segments, finalSegId, finalT, 3.2);
  const rearCheck = walkRailNetwork(segments, finalSegId, finalT, -3.2);
  if (frontCheck?.reachedEnd || rearCheck?.reachedEnd) {
    return {
      valid: false,
      reason: 'Extend TR-00 Maglev Rail further — car overhangs track end',
      carType,
      railSegId: finalSegId,
      t: finalT,
      x: finalPose.x,
      y: finalPose.y,
      z: finalPose.z,
      yaw: finalYaw,
      pitch: finalPitch,
      facingSign: effectiveFacingSign,
      onStation: bestSeg.style === 'station',
      coupledToCarId,
      coupledJointPos,
      snapLabel: 'RAIL TOO SHORT',
    };
  }

  const finalSeg = segments.find((s) => s.id === finalSegId) ?? bestSeg;
  const onStation = finalSeg.style === 'station';

  return {
    valid: true,
    carType,
    railSegId: finalSegId,
    t: finalT,
    x: finalPose.x,
    y: finalPose.y,
    z: finalPose.z,
    yaw: finalYaw,
    pitch: finalPitch,
    facingSign: effectiveFacingSign,
    onStation,
    coupledToCarId,
    coupledJointPos,
    snapLabel: coupledToCarId
      ? 'CLAMP LOCKED TO CONSIST'
      : onStation
        ? 'SNAPPED TO TS-01 STATION RAIL'
        : 'SNAPPED TO TR-00 MAGLEV RAIL',
  };
}
