import { BUILDINGS, getBuildingAtTile, isBeltType, ITEMS } from './recipes';
import { getFactorySurfaceInfo } from './structures';
import { BeltBuildingType, BeltRunSegment, Dir, dirDelta, ItemId, TILE_SIZE, tileKey, WorldState } from './types';
import { getTerrainSlope } from './worldGen';

/** Maximum tiles in a single click-to-drag Satisfactory conveyor belt run (24 tiles = 48 meters). */
export const MAX_BELT_RUN_LENGTH = 24;
/** Maximum cumulative turning allowed in a single belt drag (2 × 90° = 180°). */
export const MAX_BELT_RUN_TURN_DEGREES = 180;
/** Maximum natural terrain slope (rise/run) for conveyor belts, pipes & poles (~53.5°). */
export const MAX_BELT_TERRAIN_SLOPE = 1.35;
/** Maximum natural terrain slope (rise/run) for standard factory machines (~33°). */
export const MAX_BUILDING_TERRAIN_SLOPE = 0.65;

export interface BeltAnchor {
  gx: number;
  gz: number;
  /** Desired flow direction through this tile (away from OUT port, or into IN port). */
  dir: Dir;
  /** True when attached to a machine port or existing belt whose axis must be matched flush. */
  locked: boolean;
  kind: 'out' | 'in' | 'ground';
  label?: string;
}

export interface BeltRunPlan {
  segments: BeltRunSegment[];
  valid: boolean;
  reason?: string;
  totalCostPlates: number;
  costSummary?: string;
  totalTurnDegrees: number;
  reversed: boolean;
  startLabel?: string;
  endLabel?: string;
}

function oppositeDir(d: Dir): Dir {
  return ((d + 2) % 4) as Dir;
}

function dirFromStep(dx: number, dz: number): Dir {
  if (dx === 1 && dz === 0) return 1;
  if (dx === -1 && dz === 0) return 3;
  if (dx === 0 && dz === 1) return 2;
  return 0;
}

/** Signed turn angle in degrees when entering from `entryDir` and exiting toward `exitDir`. */
export function getSegmentTurnDegrees(entryDir: Dir, exitDir: Dir): 0 | 90 | -90 | 180 {
  const incomingFlow = oppositeDir(entryDir);
  const rel = (exitDir - incomingFlow + 4) % 4;
  if (rel === 0) return 0;
  if (rel === 1) return 90; // Right turn
  if (rel === 3) return -90; // Left turn
  return 180; // Impossible same-tile hairpin reversal
}

function appendSteps(
  path: Array<{ gx: number; gz: number }>,
  dir: Dir,
  count: number
): void {
  if (count <= 0) return;
  const { dx, dz } = dirDelta(dir);
  for (let i = 0; i < count; i++) {
    const last = path[path.length - 1];
    path.push({ gx: last.gx + dx, gz: last.gz + dz });
  }
}

/**
 * Generates clean orthogonal tile waypoints from `A` to `B` respecting optional locked exit/entry axes
 * and supporting straight runs, smooth 90° L-bends, C1-continuous S-curves, and wide U-bends.
 */
function generateWaypoints(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  startDir: Dir,
  startLocked: boolean,
  endDir: Dir | null,
  curveFlip: 0 | 1
): Array<{ gx: number; gz: number }> {
  const path: Array<{ gx: number; gz: number }> = [{ gx: ax, gz: az }];
  if (ax === bx && az === bz) return path;

  const rightDir = ((startDir + 1) % 4) as Dir;
  const leftDir = ((startDir + 3) % 4) as Dir;
  const backDir = oppositeDir(startDir);

  const f = dirDelta(startDir);
  const r = dirDelta(rightDir);
  const df = (bx - ax) * f.dx + (bz - az) * f.dz;
  const dr = (bx - ax) * r.dx + (bz - az) * r.dz;
  const sideDir: Dir = dr >= 0 ? rightDir : leftDir;
  const absR = Math.abs(dr);

  // Case A: Free end (dragging to ground — no locked target port)
  if (endDir === null) {
    if (!startLocked) {
      // Free ground-to-ground drag: clean 0- or 1-turn L-path, flippable with R
      const xFirst = curveFlip === 0 ? Math.abs(bx - ax) >= Math.abs(bz - az) : Math.abs(bx - ax) < Math.abs(bz - az);
      const dx = bx - ax;
      const dz = bz - az;
      if (xFirst) {
        if (dx !== 0) appendSteps(path, dx > 0 ? 1 : 3, Math.abs(dx));
        if (dz !== 0) appendSteps(path, dz > 0 ? 2 : 0, Math.abs(dz));
      } else {
        if (dz !== 0) appendSteps(path, dz > 0 ? 2 : 0, Math.abs(dz));
        if (dx !== 0) appendSteps(path, dx > 0 ? 1 : 3, Math.abs(dx));
      }
      return path;
    }

    // Start locked to port/belt axis
    if (df >= 0) {
      if (absR === 0) {
        appendSteps(path, startDir, df);
      } else if (curveFlip === 0) {
        // Straight-first then 1 smooth 90° curve
        appendSteps(path, startDir, df);
        appendSteps(path, sideDir, absR);
      } else {
        // Turn-first (smooth curve right out of port, then straight forward)
        appendSteps(path, sideDir, absR);
        appendSteps(path, startDir, df);
      }
    } else {
      // Dragging behind the start port: sweep out sideways then bend backward (U-bend)
      const lead = curveFlip === 1 ? 1 : 0;
      const sweep = Math.max(1, absR);
      appendSteps(path, startDir, lead);
      appendSteps(path, sideDir, sweep);
      appendSteps(path, backDir, Math.abs(df) + lead);
      if (absR === 0) {
        // Return back to column 0 if target is straight behind
        appendSteps(path, oppositeDir(sideDir), sweep);
      }
    }
    return path;
  }

  // Case B: Snapping into a locked target port / belt (`endDir` specified)
  const relEnd = (endDir - startDir + 4) % 4;

  if (relEnd === 0) {
    // Parallel flow (e.g., East OUT -> East IN): Straight or smooth C1 S-Curve
    if (df >= 0 && absR === 0) {
      appendSteps(path, startDir, df);
    } else if (df >= 0) {
      // Smooth S-bend: split forward travel around the sideways shift
      const firstF = curveFlip === 0 ? Math.floor(df / 2) : Math.max(0, df - 1);
      const secondF = df - firstF;
      appendSteps(path, startDir, firstF);
      appendSteps(path, sideDir, absR);
      appendSteps(path, startDir, secondF);
    } else {
      // Target is behind start while facing the same way — wrap cleanly (will be curvature-checked)
      appendSteps(path, sideDir, Math.max(1, absR));
      appendSteps(path, backDir, Math.abs(df));
      if (absR === 0) appendSteps(path, oppositeDir(sideDir), 1);
    }
    return path;
  }

  if (relEnd === 1) {
    // Target faces +90° Right relative to startDir (e.g., East OUT -> South IN)
    if (df >= 0 && dr >= 0) {
      // Classic clean single 90° L-curve!
      appendSteps(path, startDir, df);
      appendSteps(path, rightDir, dr);
    } else if (df >= 0 && dr < 0) {
      // Target is on the left side but wants to enter heading right -> go forward then left, then final right turn
      appendSteps(path, startDir, df);
      appendSteps(path, leftDir, absR);
    } else {
      // Target is behind
      appendSteps(path, sideDir, Math.max(1, absR));
      appendSteps(path, backDir, Math.abs(df));
    }
    return path;
  }

  if (relEnd === 3) {
    // Target faces -90° Left relative to startDir (e.g., East OUT -> North IN)
    if (df >= 0 && dr <= 0) {
      // Classic clean single 90° L-curve!
      appendSteps(path, startDir, df);
      appendSteps(path, leftDir, absR);
    } else if (df >= 0 && dr > 0) {
      appendSteps(path, startDir, df);
      appendSteps(path, rightDir, dr);
    } else {
      appendSteps(path, sideDir, Math.max(1, absR));
      appendSteps(path, backDir, Math.abs(df));
    }
    return path;
  }

  // relEnd === 2: Opposite 180° U-bend (e.g., East OUT -> West IN)
  const apexF = Math.max(0, df) + (curveFlip === 1 ? 1 : 0);
  const returnF = apexF - df;
  const sweepR = absR === 0 ? 2 : absR;
  appendSteps(path, startDir, apexF);
  appendSteps(path, sideDir, sweepR);
  appendSteps(path, backDir, returnF);
  if (absR === 0) {
    appendSteps(path, oppositeDir(sideDir), sweepR);
  }
  return path;
}

/**
 * Computes a complete Satisfactory-style curved conveyor belt run from `start` to `end`,
 * automatically routing smooth 90° curves & S-bends, reversing polarity if dragging IN -> OUT,
 * and validating max length, max turnage, tight hairpin curves, obstacles, and plate cost.
 */
export function computeBeltRunPlan(
  state: WorldState,
  playerId: string,
  start: BeltAnchor,
  end: BeltAnchor,
  curveFlip: 0 | 1 = 0,
  beltType: BeltBuildingType = 'belt'
): BeltRunPlan {
  // Block invalid port-to-port polarity (OUT -> OUT or IN -> IN)
  if (start.kind === 'out' && end.kind === 'out' && (start.gx !== end.gx || start.gz !== end.gz)) {
    return {
      segments: [],
      valid: false,
      reason: 'Cannot connect OUT to OUT — aim at an Orange [IN] slot or ground',
      totalCostPlates: 0,
      totalTurnDegrees: 0,
      reversed: false,
      startLabel: start.label,
      endLabel: end.label,
    };
  }
  if (start.kind === 'in' && end.kind === 'in' && (start.gx !== end.gx || start.gz !== end.gz)) {
    return {
      segments: [],
      valid: false,
      reason: 'Cannot connect IN to IN — aim at a Green [OUT] slot or ground',
      totalCostPlates: 0,
      totalTurnDegrees: 0,
      reversed: false,
      startLabel: start.label,
      endLabel: end.label,
    };
  }

  // Automatically orient belt flow from OUT -> IN if the player started at an IN port and dragged to an OUT port/ground
  const reversed = start.kind === 'in' && (start.gx !== end.gx || start.gz !== end.gz);
  const from = reversed ? end : start;
  const to = reversed ? start : end;

  // Determine effective start exit direction & optional locked end direction
  let startDir: Dir = from.dir;
  if (!from.locked && (from.gx !== to.gx || from.gz !== to.gz)) {
    const dx = to.gx - from.gx;
    const dz = to.gz - from.gz;
    const preferX = curveFlip === 0 ? Math.abs(dx) >= Math.abs(dz) : Math.abs(dx) < Math.abs(dz);
    if (preferX && dx !== 0) startDir = dx > 0 ? 1 : 3;
    else if (dz !== 0) startDir = dz > 0 ? 2 : 0;
    else if (dx !== 0) startDir = dx > 0 ? 1 : 3;
  }

  const endDir: Dir | null = to.locked ? to.dir : null;

  const rawWaypoints = generateWaypoints(
    from.gx,
    from.gz,
    to.gx,
    to.gz,
    startDir,
    from.locked,
    endDir,
    curveFlip
  );

  // Deduplicate accidental overlaps & detect self-intersection
  const seen = new Set<string>();
  let selfIntersecting = false;
  const waypoints: Array<{ gx: number; gz: number }> = [];
  for (const wp of rawWaypoints) {
    const k = tileKey(wp.gx, wp.gz);
    if (seen.has(k)) {
      selfIntersecting = true;
      continue;
    }
    seen.add(k);
    waypoints.push(wp);
  }

  // Convert waypoints into directional BeltRunSegments (`entryDir` -> `dir`)
  const segments: BeltRunSegment[] = [];
  for (let i = 0; i < waypoints.length; i++) {
    const cur = waypoints[i];
    const prev = i > 0 ? waypoints[i - 1] : null;
    const next = i < waypoints.length - 1 ? waypoints[i + 1] : null;

    let exitDir: Dir;
    if (next) {
      exitDir = dirFromStep(next.gx - cur.gx, next.gz - cur.gz);
    } else if (endDir !== null) {
      exitDir = endDir;
    } else if (prev) {
      exitDir = dirFromStep(cur.gx - prev.gx, cur.gz - prev.gz);
    } else {
      exitDir = startDir;
    }

    let entryDir: Dir;
    if (prev) {
      entryDir = dirFromStep(prev.gx - cur.gx, prev.gz - cur.gz);
    } else if (from.locked) {
      entryDir = oppositeDir(from.dir);
    } else {
      entryDir = oppositeDir(exitDir);
    }

    segments.push({ gx: cur.gx, gz: cur.gz, dir: exitDir, entryDir });
  }

  // Curvature & max-turnage validation (Satisfactory "too sharp" / max turnage rules!)
  let totalTurnDegrees = 0;
  let invalidReason: string | undefined;

  if (selfIntersecting) {
    invalidReason = 'Belt path intersects itself — give curve more space';
  }

  let prevTurn: 0 | 90 | -90 | 180 = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const turn = getSegmentTurnDegrees(seg.entryDir, seg.dir);
    if (turn === 180) {
      invalidReason = invalidReason ?? 'Turn too sharp (180° kink) — drag further before turning';
      totalTurnDegrees += 180;
    } else if (turn !== 0) {
      totalTurnDegrees += 90;
      // Block cramped back-to-back SAME-direction 90° turns (zero-radius U-turn);
      // opposite-direction consecutive turns (Left then Right) are valid smooth C1 S-curves!
      if (prevTurn !== 0 && prevTurn === turn) {
        invalidReason = invalidReason ?? 'Turn too sharp — widen U-turn by at least 1 tile';
      }
    }
    prevTurn = turn;
  }

  if (!invalidReason && totalTurnDegrees > MAX_BELT_RUN_TURN_DEGREES) {
    invalidReason = `Exceeds max belt turnage (${totalTurnDegrees}° / ${MAX_BELT_RUN_TURN_DEGREES}° max)`;
  }

  if (!invalidReason && segments.length > MAX_BELT_RUN_LENGTH) {
    invalidReason = `Belt too long (${segments.length}/${MAX_BELT_RUN_LENGTH} segments max)`;
  }

  // Terrain, obstacle, node & building collision check across every segment in the run
  let newOrUpgradedCount = 0;
  const upgradeOldTypes: BeltBuildingType[] = [];
  if (!invalidReason) {
    for (const seg of segments) {
      const occ = getBuildingAtTile(state.buildings, seg.gx, seg.gz);
      if (occ) {
        if (isBeltType(occ.type)) {
          if (occ.type !== beltType) {
            newOrUpgradedCount++;
            upgradeOldTypes.push(occ.type);
          }
          continue;
        }
        invalidReason = `Path blocked by ${BUILDINGS[occ.type].name}`;
        break;
      }
      newOrUpgradedCount++;
      if (state.nodes[tileKey(seg.gx, seg.gz)]) {
        invalidReason = 'Path blocked by Resource Node';
        break;
      }
      const wx = seg.gx * TILE_SIZE;
      const wz = seg.gz * TILE_SIZE;
      const surf = getFactorySurfaceInfo(state, seg.gx, seg.gz);
      if (surf.topLevel < 0 && getTerrainSlope(wx, wz) > MAX_BELT_TERRAIN_SLOPE) {
        invalidReason = 'Terrain too steep along belt path';
        break;
      }
      if (surf.rampDir !== undefined) {
        const turn = getSegmentTurnDegrees(seg.entryDir, seg.dir);
        const aligned = seg.dir === surf.rampDir || seg.dir === oppositeDir(surf.rampDir);
        if (turn !== 0 || !aligned) {
          invalidReason = 'Belts on a Ramp must run straight up or down the ramp incline';
          break;
        }
      }
      const obs = Object.values(state.flora).find(
        (fl) =>
          (fl.kind === 'tree' || fl.kind === 'stone') &&
          Math.hypot(fl.x - wx, fl.z - wz) < (fl.kind === 'stone' ? Math.max(1.35, fl.height * 0.95) : 1.45)
      );
      if (obs) {
        invalidReason =
          obs.kind === 'stone'
            ? 'Path blocked by Regolith Boulder — mine with [1] first'
            : 'Path blocked by Tree — chop with [1] first';
        break;
      }
    }
  }

  // Total material cost check for selected belt tier (accounting for old-tier refunds on upgrades)
  const beltDef = BUILDINGS[beltType];
  const netCost: Partial<Record<ItemId, number>> = {};
  for (const c of beltDef.costs) {
    netCost[c.item] = (netCost[c.item] ?? 0) + c.amount * newOrUpgradedCount;
  }
  for (const oldT of upgradeOldTypes) {
    for (const oc of BUILDINGS[oldT].costs) {
      netCost[oc.item] = (netCost[oc.item] ?? 0) - oc.amount;
    }
  }
  const primaryCost = beltDef.costs[0];
  const totalCostPlates = Math.max(0, primaryCost ? netCost[primaryCost.item] ?? 0 : 0);
  const costSummary = primaryCost
    ? `${totalCostPlates}× ${ITEMS[primaryCost.item]?.name ?? primaryCost.item}`
    : `${newOrUpgradedCount}×`;

  const player = state.players[playerId];
  if (!invalidReason) {
    for (const [itemId, needed] of Object.entries(netCost)) {
      if ((needed ?? 0) > 0) {
        const have = player?.inventory[itemId] ?? 0;
        if (have < (needed ?? 0)) {
          invalidReason = `Need ${needed}× ${ITEMS[itemId]?.name ?? itemId} (have ${have})`;
          break;
        }
      }
    }
  }

  return {
    segments,
    valid: !invalidReason && segments.length > 0 && newOrUpgradedCount > 0,
    reason: invalidReason ?? (newOrUpgradedCount === 0 ? `Already ${beltDef.name}` : undefined),
    totalCostPlates,
    costSummary,
    totalTurnDegrees,
    reversed,
    startLabel: from.label,
    endLabel: to.label,
  };
}

/** Maximum tiles in a single click-to-drag Satisfactory fluid pipeline run (24 tiles = 48 meters). */
export const MAX_PIPE_RUN_LENGTH = 24;

/**
 * Computes a complete Satisfactory-style click-to-drag curved Fluid Pipe run from `start` to `end`.
 * Unlike directional belts, pressurized pipes are bidirectional (allowing manifolds, mergers, and T-branches
 * between any fluid ports or existing pipes) while still generating smooth 90° elbows & S-bends and enforcing
 * max length, curvature limits, obstacle checks, and material costs.
 */
export function computePipeRunPlan(
  state: WorldState,
  playerId: string,
  start: BeltAnchor,
  end: BeltAnchor,
  curveFlip: 0 | 1 = 0
): BeltRunPlan {
  const from = start;
  const to = end;

  let startDir: Dir = from.dir;
  if (!from.locked && (from.gx !== to.gx || from.gz !== to.gz)) {
    const dx = to.gx - from.gx;
    const dz = to.gz - from.gz;
    const preferX = curveFlip === 0 ? Math.abs(dx) >= Math.abs(dz) : Math.abs(dx) < Math.abs(dz);
    if (preferX && dx !== 0) startDir = dx > 0 ? 1 : 3;
    else if (dz !== 0) startDir = dz > 0 ? 2 : 0;
    else if (dx !== 0) startDir = dx > 0 ? 1 : 3;
  }

  // For pipes, if snapping into a port or existing pipe at `to`, align entry smoothly along that port's axis
  const endDir: Dir | null = to.locked
    ? to.kind === 'out'
      ? oppositeDir(to.dir)
      : to.dir
    : null;

  const rawWaypoints = generateWaypoints(
    from.gx,
    from.gz,
    to.gx,
    to.gz,
    startDir,
    from.locked,
    endDir,
    curveFlip
  );

  const seen = new Set<string>();
  let selfIntersecting = false;
  const waypoints: Array<{ gx: number; gz: number }> = [];
  for (const wp of rawWaypoints) {
    const k = tileKey(wp.gx, wp.gz);
    if (seen.has(k)) {
      selfIntersecting = true;
      continue;
    }
    seen.add(k);
    waypoints.push(wp);
  }

  const segments: BeltRunSegment[] = [];
  for (let i = 0; i < waypoints.length; i++) {
    const cur = waypoints[i];
    const prev = i > 0 ? waypoints[i - 1] : null;
    const next = i < waypoints.length - 1 ? waypoints[i + 1] : null;

    let exitDir: Dir;
    if (next) {
      exitDir = dirFromStep(next.gx - cur.gx, next.gz - cur.gz);
    } else if (endDir !== null) {
      exitDir = endDir;
    } else if (prev) {
      exitDir = dirFromStep(cur.gx - prev.gx, cur.gz - prev.gz);
    } else {
      exitDir = startDir;
    }

    let entryDir: Dir;
    if (prev) {
      entryDir = dirFromStep(prev.gx - cur.gx, prev.gz - cur.gz);
    } else if (from.locked) {
      entryDir = oppositeDir(from.dir);
    } else {
      entryDir = oppositeDir(exitDir);
    }

    segments.push({ gx: cur.gx, gz: cur.gz, dir: exitDir, entryDir });
  }

  let totalTurnDegrees = 0;
  let invalidReason: string | undefined;

  if (selfIntersecting) {
    invalidReason = 'Pipe path intersects itself — give bend more space';
  }

  let prevTurn: 0 | 90 | -90 | 180 = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const turn = getSegmentTurnDegrees(seg.entryDir, seg.dir);
    if (turn === 180) {
      invalidReason = invalidReason ?? 'Pipe bend too sharp (180° kink) — drag further before turning';
      totalTurnDegrees += 180;
    } else if (turn !== 0) {
      totalTurnDegrees += 90;
      if (prevTurn !== 0 && prevTurn === turn) {
        invalidReason = invalidReason ?? 'Pipe bend too sharp — widen U-turn by at least 1 tile';
      }
    }
    prevTurn = turn;
  }

  if (!invalidReason && totalTurnDegrees > MAX_BELT_RUN_TURN_DEGREES) {
    invalidReason = `Exceeds max pipe bend (${totalTurnDegrees}° / ${MAX_BELT_RUN_TURN_DEGREES}° max)`;
  }

  if (!invalidReason && segments.length > MAX_PIPE_RUN_LENGTH) {
    invalidReason = `Pipeline too long (${segments.length}/${MAX_PIPE_RUN_LENGTH} segments max)`;
  }

  if (!invalidReason) {
    for (const seg of segments) {
      const occ = getBuildingAtTile(state.buildings, seg.gx, seg.gz);
      if (occ) {
        invalidReason = `Path blocked by ${BUILDINGS[occ.type].name}`;
        break;
      }
      if (state.nodes[tileKey(seg.gx, seg.gz)]) {
        invalidReason = 'Path blocked by Resource Node';
        break;
      }
      const wx = seg.gx * TILE_SIZE;
      const wz = seg.gz * TILE_SIZE;
      const surf = getFactorySurfaceInfo(state, seg.gx, seg.gz);
      if (surf.topLevel < 0 && getTerrainSlope(wx, wz) > MAX_BELT_TERRAIN_SLOPE) {
        invalidReason = 'Terrain too steep along pipe path';
        break;
      }
      if (surf.rampDir !== undefined) {
        const turn = getSegmentTurnDegrees(seg.entryDir, seg.dir);
        const aligned = seg.dir === surf.rampDir || seg.dir === oppositeDir(surf.rampDir);
        if (turn !== 0 || !aligned) {
          invalidReason = 'Pipes on a Ramp must run straight up or down the ramp incline';
          break;
        }
      }
      const obs = Object.values(state.flora).find(
        (fl) =>
          (fl.kind === 'tree' || fl.kind === 'stone') &&
          Math.hypot(fl.x - wx, fl.z - wz) < (fl.kind === 'stone' ? Math.max(1.35, fl.height * 0.95) : 1.45)
      );
      if (obs) {
        invalidReason =
          obs.kind === 'stone'
            ? 'Path blocked by Regolith Boulder — mine with [1] first'
            : 'Path blocked by Tree — chop with [1] first';
        break;
      }
    }
  }

  const plateCostPerSeg = BUILDINGS.pipe.costs.find((c) => c.item === 'part_deimos_plate')?.amount ?? 2;
  const totalCostPlates = segments.length * plateCostPerSeg;
  const player = state.players[playerId];
  for (const cost of BUILDINGS.pipe.costs) {
    const needed = cost.amount * segments.length;
    const have = player?.inventory[cost.item] ?? 0;
    if (!invalidReason && have < needed) {
      invalidReason = `Need ${needed}x Deimosite Plate (have ${have})`;
    }
  }

  return {
    segments,
    valid: !invalidReason && segments.length > 0,
    reason: invalidReason,
    totalCostPlates,
    totalTurnDegrees,
    reversed: false,
    startLabel: from.label,
    endLabel: to.label,
  };
}
