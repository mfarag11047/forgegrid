import {
  CHUNK_SIZE,
  CLIFF_BRIDGES,
  CLIFF_MONOLITHS,
  CLIFF_WATERFALLS,
  createSeededRandom,
  getBiomeWeights,
  getTerrainHeight,
  LAKE_FOREST_WATERFALLS,
} from './worldGen';

/** Shared terrain chunk grid subdivision count (matches WorldChunkStreamer TERRAIN_SEGMENTS = 12). */
export const CLIFF_TERRAIN_SEGMENTS = 12;

export interface CliffFacadePlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  wallW: number;
  halfH: number;
  wallD: number;
  tplIdx: number;
  shadeVar: number;
  /** Original terrain sample world coords for biome palette lookup */
  wx: number;
  wz: number;
}

export interface CliffShrubPlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  isBush: boolean;
  shadeVar: number;
}

export interface CliffTreePlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  canopyShade: number;
}

export interface CliffLedgePlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  ledgeW: number;
  ledgeH: number;
  ledgeD: number;
  tplIdx: number;
  rockShade: number;
  capShade: number;
  wx: number;
  wz: number;
  shrubs: CliffShrubPlacement[];
  tree: CliffTreePlacement | null;
}

export interface ChunkCliffPlacements {
  facades: CliffFacadePlacement[];
  ledges: CliffLedgePlacement[];
}

export interface CliffOBBSpec {
  cx: number;
  cz: number;
  halfX: number;
  halfZ: number;
  rotY: number;
  minY: number;
  maxY: number;
}

export interface MonolithLedgePlacement {
  cmIdx: number;
  tplIdx: number;
  /** Local coordinates inside the rotated monolith pillar group */
  lx: number;
  ly: number;
  lz: number;
  localRotY: number;
  sw: number;
  sh: number;
  sd: number;
  rockShade: number;
  bushRadius: number;
  bushBright: boolean;
}

export interface WaterfallGorgeRockPlacement {
  wfIdx: number;
  side: -1 | 1;
  flankH: number;
  flankSeed: number;
  flankShade: number;
  flankLocalX: number;
  flankLocalY: number;
  flankLocalZ: number;
  flankRotY: number;
  flankWidth: number;
  flankDepth: number;
  ledgeTplIdx: number;
  ledgeLocalX: number;
  ledgeLocalY: number;
  ledgeLocalZ: number;
  ledgeRotY: number;
  ledgeW: number;
  ledgeH: number;
  ledgeD: number;
  lowerTplIdx: number;
  lowerLocalX: number;
  lowerLocalY: number;
  lowerLocalZ: number;
  lowerRotY: number;
  lowerW: number;
  lowerHalfH: number;
  lowerD: number;
}

/**
 * Geometric envelope specs for the 3 mid-cliff ledge templates in `src/client/cliffGeometry.ts`
 * so headless collision matches the exact visual grassy shelf surface & tapered rock corbel!
 */
export const MID_CLIFF_LEDGE_SPECS = [
  { topRx: 1.08, topRzF: 1.02, topRzB: 1.18, keelDepth: 2.35 },
  { topRx: 1.16, topRzF: 0.94, topRzB: 1.15, keelDepth: 2.65 },
  { topRx: 1.02, topRzF: 1.12, topRzB: 1.22, keelDepth: 2.15 },
] as const;

function isBlockedByWaterfallOrBridge(wx: number, wz: number): boolean {
  for (const wf of CLIFF_WATERFALLS) {
    const dx = wx - wf.x;
    const dz = wz - wf.z;
    const cosR = Math.cos(-wf.rotY);
    const sinR = Math.sin(-wf.rotY);
    const lx = dx * cosR - dz * sinR;
    const lz = dx * sinR + dz * cosR;
    if (Math.abs(lx) < wf.width * 0.44 && lz > -4.5 && lz < wf.outReach + 4.0) return true;
  }
  for (const wf of LAKE_FOREST_WATERFALLS) {
    const dx = wx - wf.x;
    const dz = wz - wf.z;
    if (dx * dx + dz * dz < (wf.width * 0.72) ** 2) return true;
  }
  for (const cb of CLIFF_BRIDGES) {
    const dx = wx - cb.x;
    const dz = wz - cb.z;
    if (dx * dx + dz * dz < (cb.length * 0.55) ** 2) return true;
  }
  return false;
}

function getBiomeTreeChance(wx: number, wz: number): number {
  const bw = getBiomeWeights(wx, wz);
  let tc = 0;
  let wSum = 0;
  const add = (w: number, c: number) => {
    if (w <= 0.001) return;
    tc += c * w;
    wSum += w;
  };
  add(bw.spire_cliffs, 0.58);
  add(bw.titan_forest, 0.64);
  add(bw.starter_meadow, 0.5);
  add(bw.basalt_ridge, 0.45);
  add(bw.marsh_lagoon, 0.4);
  add(bw.amber_canyon, 0.18);
  add(bw.cryo_timber, 0.42);
  add(bw.red_forest, 0.46);
  add(bw.lake_forest, 0.52);
  add(bw.coral_coast, 0.48);
  add(bw.dune_forest, 0.38);
  add(bw.dune_desert, 0.12);
  add(bw.rocky_desert, 0.16);
  add(bw.blue_crater, 0.28);
  add(bw.toxic_marsh, 0.3);
  add(bw.fungal_mycelium, 0.28);
  return wSum > 0.001 ? tc / wSum : 0.4;
}

// Reusable scratch buffer for headless collision chunk height sampling (zero per-call allocation)
const sharedCliffHeightGrid = new Float32Array((CLIFF_TERRAIN_SEGMENTS + 3) * (CLIFF_TERRAIN_SEGMENTS + 3));

/**
 * Deterministic single-source-of-truth generator for per-chunk 3D rocky cliff facades and
 * cantilevered mid-cliff grassy rock ledges. Shared identically between `WorldChunkStreamer`
 * (rendering) and `collision.ts` (player/enemy collision + combat LOS raycasting).
 */
export function generateTerrainChunkCliffPlacements(
  cx: number,
  cz: number,
  precomputedGrid?: Float32Array,
  precomputedMinY?: number,
  precomputedMaxY?: number
): ChunkCliffPlacements {
  const step = CHUNK_SIZE / CLIFF_TERRAIN_SEGMENTS;
  const gridW = CLIFF_TERRAIN_SEGMENTS + 3;
  const baseOriginX = cx * CHUNK_SIZE;
  const baseOriginZ = cz * CHUNK_SIZE;

  let hGrid: Float32Array;
  let minY: number;
  let maxY: number;

  if (precomputedGrid && precomputedMinY !== undefined && precomputedMaxY !== undefined) {
    hGrid = precomputedGrid;
    minY = precomputedMinY;
    maxY = precomputedMaxY;
  } else {
    hGrid = sharedCliffHeightGrid;
    minY = Infinity;
    maxY = -Infinity;
    for (let gz = 0; gz < gridW; gz++) {
      const wz = baseOriginZ + (gz - 1) * step;
      const row = gz * gridW;
      for (let gx = 0; gx < gridW; gx++) {
        const y = getTerrainHeight(baseOriginX + (gx - 1) * step, wz);
        hGrid[row + gx] = y;
        if (gx >= 1 && gx < gridW - 1 && gz >= 1 && gz < gridW - 1) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  // Fast-path skip for flat/rolling terrain chunks
  if (maxY - minY < 4.8) {
    return { facades: [], ledges: [] };
  }

  const seed = ((cx * 73856093) ^ (cz * 19349663) ^ 0x51a7c3) >>> 0;
  const rand = createSeededRandom(seed);
  const invTwoStep = 1 / (2 * step);

  const facades: CliffFacadePlacement[] = [];
  const ledges: CliffLedgePlacement[] = [];
  const placedLedges: Array<{ x: number; y: number; z: number }> = [];

  for (let gz = 1; gz < gridW - 1; gz += 2) {
    for (let gx = 1; gx < gridW - 1; gx += 2) {
      const hIdx = gz * gridW + gx;
      const wy = hGrid[hIdx];
      const dhdx = (hGrid[hIdx + 1] - hGrid[hIdx - 1]) * invTwoStep;
      const dhdz = (hGrid[hIdx + gridW] - hGrid[hIdx - gridW]) * invTwoStep;
      const slopeMag = Math.hypot(dhdx, dhdz);

      // Only clad genuinely steep, tall unwalkable cliff walls (>= ~44° slope)
      if (slopeMag < 0.96) continue;

      const outX = -dhdx / slopeMag;
      const outZ = -dhdz / slopeMag;

      const stepGx = Math.round(outX * 2);
      const stepGz = Math.round(outZ * 2);
      const upGx = Math.max(0, Math.min(gridW - 1, gx - stepGx));
      const upGz = Math.max(0, Math.min(gridW - 1, gz - stepGz));
      const dnGx = Math.max(0, Math.min(gridW - 1, gx + stepGx));
      const dnGz = Math.max(0, Math.min(gridW - 1, gz + stepGz));
      const upY = hGrid[upGz * gridW + upGx];
      const dnY = hGrid[dnGz * gridW + dnGx];
      const localRelief = upY - dnY;
      const riseAbove = upY - wy;
      const dropBelow = wy - dnY;

      if (localRelief < 6.0 || riseAbove < 1.1) continue;

      const wx = baseOriginX + (gx - 1) * step;
      const wz = baseOriginZ + (gz - 1) * step;

      const bw = getBiomeWeights(wx, wz);
      if (bw.uesc_base > 0.16) continue;
      if (isBlockedByWaterfallOrBridge(wx, wz)) continue;

      const outYaw = Math.atan2(outX, outZ);

      // 1. Sculpted Angular Stratified Rock Cliff Facade Buttress
      const tplIdx = Math.floor(rand() * 4);
      const wallH = Math.min(11.0, Math.max(4.0, localRelief * (0.48 + rand() * 0.24)));
      const halfH = wallH * 0.54;
      const wallW = 2.7 + rand() * 2.1 + Math.min(1.8, localRelief * 0.08);
      const wallD = 1.55 + rand() * 1.25 + Math.min(0.95, slopeMag * 0.24);

      const embedOffset = wallD * 0.08 - 0.72;
      const clampedCenterY = Math.min(wy + (rand() - 0.5) * 0.9, upY - halfH - 0.55);
      const fx = wx + outX * embedOffset + (rand() - 0.5) * 1.0;
      const fz = wz + outZ * embedOffset + (rand() - 0.5) * 1.0;

      const cliffAngle = Math.atan(slopeMag);
      const pitch = -(Math.PI * 0.5 - cliffAngle) * 0.36 + (rand() - 0.5) * 0.12;
      const yaw = outYaw + (rand() - 0.5) * 0.42;
      const roll = (rand() - 0.5) * 0.14;
      const shadeVar = 0.88 + rand() * 0.28;

      facades.push({
        x: fx,
        y: clampedCenterY,
        z: fz,
        yaw,
        pitch,
        roll,
        wallW,
        halfH,
        wallD,
        tplIdx,
        shadeVar,
        wx,
        wz,
      });

      // 2. Cantilevered Stepped Mid-Cliff Rock Ledge ("Smaller Rock Land Partway Up the Cliff")
      const isMidCliff = riseAbove >= 2.4 && dropBelow >= 2.6 && localRelief >= 7.8 && slopeMag >= 0.98;
      if (isMidCliff && rand() < 0.58) {
        let tooClose = false;
        for (const pl of placedLedges) {
          if (Math.hypot(pl.x - wx, pl.z - wz) < 8.5 && Math.abs(pl.y - wy) < 6.5) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          const ledgeTplIdx = Math.floor(rand() * MID_CLIFF_LEDGE_SPECS.length);
          const ledgeW = 2.6 + rand() * 2.1;
          const ledgeD = 2.0 + rand() * 1.45;
          const ledgeH = 2.1 + rand() * 1.7;
          const jutOut = ledgeD * 0.48 + 0.55;
          const shelfX = wx + outX * jutOut;
          const shelfY = wy + 0.35 + (rand() - 0.5) * 0.8;
          const shelfZ = wz + outZ * jutOut;
          const shelfYaw = outYaw + (rand() - 0.5) * 0.5;
          const shelfPitch = (rand() - 0.5) * 0.06;
          const shelfRoll = (rand() - 0.5) * 0.06;
          const rockShade = 0.92 + rand() * 0.22;
          const capShade = 0.92 + rand() * 0.18;

          placedLedges.push({ x: shelfX, y: shelfY, z: shelfZ });

          const sideX = Math.cos(shelfYaw);
          const sideZ = -Math.sin(shelfYaw);
          const fwdX = Math.sin(shelfYaw);
          const fwdZ = Math.cos(shelfYaw);

          const shrubs: CliffShrubPlacement[] = [];
          const shrubCount = 2 + Math.floor(rand() * 3);
          for (let b = 0; b < shrubCount; b++) {
            const alongX = (rand() - 0.5) * ledgeW * 1.15;
            const alongZ = (rand() - 0.35) * ledgeD * 0.85;
            const bx = shelfX + sideX * alongX + fwdX * alongZ;
            const bz = shelfZ + sideZ * alongX + fwdZ * alongZ;
            const by = shelfY + 0.18 * ledgeH;
            const bScale = 0.72 + rand() * 0.85;
            shrubs.push({
              x: bx,
              y: by,
              z: bz,
              yaw: rand() * Math.PI * 2,
              scaleX: bScale,
              scaleY: bScale * (0.8 + rand() * 0.35),
              scaleZ: bScale,
              isBush: b % 2 === 0,
              shadeVar: 0.84 + rand() * 0.34,
            });
          }

          let tree: CliffTreePlacement | null = null;
          const treeChance = getBiomeTreeChance(wx, wz);
          if (ledgeW >= 3.2 && rand() < treeChance) {
            const tx = shelfX + sideX * ((rand() - 0.5) * ledgeW * 0.45) + fwdX * (ledgeD * 0.18);
            const tz = shelfZ + sideZ * ((rand() - 0.5) * ledgeW * 0.45) + fwdZ * (ledgeD * 0.18);
            const ty = shelfY + 0.2 * ledgeH;
            const tScale = 0.78 + rand() * 0.62;
            tree = {
              x: tx,
              y: ty,
              z: tz,
              yaw: rand() * Math.PI * 2,
              pitch: (rand() - 0.5) * 0.08,
              roll: (rand() - 0.5) * 0.08,
              scaleX: tScale,
              scaleY: tScale * (0.9 + rand() * 0.25),
              scaleZ: tScale,
              canopyShade: 0.95 + rand() * 0.24,
            };
          }

          ledges.push({
            x: shelfX,
            y: shelfY,
            z: shelfZ,
            yaw: shelfYaw,
            pitch: shelfPitch,
            roll: shelfRoll,
            ledgeW,
            ledgeH,
            ledgeD,
            tplIdx: ledgeTplIdx,
            rockShade,
            capShade,
            wx,
            wz,
            shrubs,
            tree,
          });
        }
      }
    }
  }

  return { facades, ledges };
}

/**
 * Converts a mid-cliff cantilevered rock shelf into 2 tight OBB colliders:
 * 1) Walkable upper shelf & grassy cap (solid footing all the way to the rocky rim + overhead bump)
 * 2) Tapered rocky corbel underside rooted into the cliff face below
 */
export function appendLedgeOBBs(
  out: CliffOBBSpec[],
  x: number,
  y: number,
  z: number,
  yaw: number,
  ledgeW: number,
  ledgeH: number,
  ledgeD: number,
  tplIdx: number
): void {
  const spec = MID_CLIFF_LEDGE_SPECS[tplIdx % MID_CLIFF_LEDGE_SPECS.length];
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Upper walkable grassy rock deck (local y = -0.55..+0.17 scaled by ledgeH)
  const localFront = spec.topRzF * 0.98 * ledgeD;
  const localBack = spec.topRzB * 1.04 * ledgeD;
  const localCenterZ = (localFront - localBack) * 0.5;
  const halfZ = (localFront + localBack) * 0.5;
  const halfX = spec.topRx * 0.96 * ledgeW;

  out.push({
    cx: x + sinY * localCenterZ,
    cz: z + cosY * localCenterZ,
    halfX,
    halfZ,
    rotY: yaw,
    minY: y - 0.55 * ledgeH,
    maxY: y + 0.17 * ledgeH,
  });

  // Lower tapered rocky corbel underside (local y = -keelDepth*0.86..-0.50)
  const keelShiftZ = localCenterZ - 0.24 * ledgeD;
  out.push({
    cx: x + sinY * keelShiftZ,
    cz: z + cosY * keelShiftZ,
    halfX: halfX * 0.72,
    halfZ: halfZ * 0.68,
    rotY: yaw,
    minY: y - spec.keelDepth * 0.86 * ledgeH,
    maxY: y - 0.5 * ledgeH,
  });
}

/**
 * Converts all cliff facades & mid-cliff ledges in a terrain chunk into OBB colliders.
 */
export function buildChunkCliffOBBs(cx: number, cz: number): CliffOBBSpec[] {
  const placements = generateTerrainChunkCliffPlacements(cx, cz);
  if (placements.facades.length === 0 && placements.ledges.length === 0) return [];

  const out: CliffOBBSpec[] = [];
  for (const f of placements.facades) {
    out.push({
      cx: f.x,
      cz: f.z,
      halfX: f.wallW * 0.92,
      halfZ: f.wallD * 0.88,
      rotY: f.yaw,
      minY: f.y - f.halfH * 0.98,
      maxY: f.y + f.halfH * 0.92,
    });
  }
  for (const l of placements.ledges) {
    appendLedgeOBBs(out, l.x, l.y, l.z, l.yaw, l.ledgeW, l.ledgeH, l.ledgeD, l.tplIdx);
  }
  return out;
}

/**
 * Deterministic static mid-pillar rock ledges on the 14 `CLIFF_MONOLITHS` spires,
 * shared identically by `initSpireCliffsFeatures()` and `buildStaticOBBs()`.
 */
export function generateStaticMonolithLedges(): MonolithLedgePlacement[] {
  const rand = createSeededRandom(9413);
  const out: MonolithLedgePlacement[] = [];
  for (let cmIdx = 0; cmIdx < CLIFF_MONOLITHS.length; cmIdx++) {
    const cm = CLIFF_MONOLITHS[cmIdx];
    const shelfCount = cm.height >= 36 ? 3 : 2;
    for (let s = 0; s < shelfCount; s++) {
      const sy = cm.height * (0.28 + s * 0.24) + (rand() - 0.5) * 2.5;
      const sideAng = (s / shelfCount) * Math.PI * 2 + rand() * 1.1;
      const lx = Math.sin(sideAng) * cm.width * 0.48;
      const lz = Math.cos(sideAng) * cm.depth * 0.48;
      const sw = 1.9 + rand() * 1.2;
      const sd = 1.5 + rand() * 0.95;
      const sh = 1.8 + rand() * 1.1;
      out.push({
        cmIdx,
        tplIdx: (cmIdx + s) % MID_CLIFF_LEDGE_SPECS.length,
        lx,
        ly: sy,
        lz,
        localRotY: sideAng,
        sw,
        sh,
        sd,
        rockShade: 0.92 + rand() * 0.16,
        bushRadius: 0.85 + rand() * 0.65,
        bushBright: s % 2 !== 0,
      });
    }
  }
  return out;
}

/**
 * Deterministic static waterfall gorge flanking crag shoulders, mid-gorge mossy ledges,
 * and lower buttresses for `CLIFF_WATERFALLS`, shared identically by rendering & collision.
 */
export function generateStaticWaterfallGorgeRocks(): WaterfallGorgeRockPlacement[] {
  const out: WaterfallGorgeRockPlacement[] = [];
  for (let wfIdx = 0; wfIdx < CLIFF_WATERFALLS.length; wfIdx++) {
    const wf = CLIFF_WATERFALLS[wfIdx];
    const lipZ = 2.6;
    const upperReach = Math.max(3.6, wf.outReach * 0.46);
    const midZ = lipZ + upperReach;
    for (const side of [-1, 1] as const) {
      const flankH = wf.topY + 4.5;
      out.push({
        wfIdx,
        side,
        flankH,
        flankSeed: 9701 + wfIdx * 71 + (side > 0 ? 19 : 7),
        flankShade: side < 0 ? 0.94 : 1.06,
        flankLocalX: side * (wf.width * 0.5 + 4.2),
        flankLocalY: -2.0,
        flankLocalZ: lipZ - 1.0,
        flankRotY: side * 0.18,
        flankWidth: 10.8,
        flankDepth: 12.2,
        ledgeTplIdx: (wfIdx + (side > 0 ? 1 : 0)) % MID_CLIFF_LEDGE_SPECS.length,
        ledgeLocalX: side * (wf.width * 0.5 + 3.4),
        ledgeLocalY: wf.midShelfY * (side < 0 ? 0.88 : 1.15),
        ledgeLocalZ: lipZ + 5.6,
        ledgeRotY: side * 0.32,
        ledgeW: 2.4,
        ledgeH: 2.2,
        ledgeD: 2.0,
        lowerTplIdx: (wfIdx + (side > 0 ? 2 : 0)) % 4,
        lowerLocalX: side * (wf.width * 0.54 + 2.6),
        lowerLocalY: wf.midShelfY * 0.42,
        lowerLocalZ: midZ + 0.5,
        lowerRotY: side * 0.35,
        lowerW: 3.4,
        lowerHalfH: wf.midShelfY * 0.36,
        lowerD: 3.2,
      });
    }
  }
  return out;
}

export const STATIC_MONOLITH_LEDGES: MonolithLedgePlacement[] = generateStaticMonolithLedges();
export const STATIC_WATERFALL_GORGE_ROCKS: WaterfallGorgeRockPlacement[] = generateStaticWaterfallGorgeRocks();

/**
 * Builds world-space OBB colliders for all static monolith mid-pillar rock ledges and
 * waterfall gorge flanking shoulders, mid-gorge ledges & lower buttresses.
 */
export function buildStaticCliffExtraOBBs(): CliffOBBSpec[] {
  const out: CliffOBBSpec[] = [];

  for (const ml of STATIC_MONOLITH_LEDGES) {
    const cm = CLIFF_MONOLITHS[ml.cmIdx];
    const baseY = getTerrainHeight(cm.x, cm.z);
    const c = Math.cos(cm.rotY);
    const s = Math.sin(cm.rotY);
    const wx = cm.x + ml.lx * c + ml.lz * s;
    const wz = cm.z - ml.lx * s + ml.lz * c;
    const wy = baseY + ml.ly;
    appendLedgeOBBs(out, wx, wy, wz, cm.rotY + ml.localRotY, ml.sw, ml.sh, ml.sd, ml.tplIdx);
  }

  for (const wg of STATIC_WATERFALL_GORGE_ROCKS) {
    const wf = CLIFF_WATERFALLS[wg.wfIdx];
    const c = Math.cos(wf.rotY);
    const s = Math.sin(wf.rotY);
    const toWorld = (lx: number, lz: number) => ({
      x: wf.x + lx * c + lz * s,
      z: wf.z - lx * s + lz * c,
    });

    // Sculpted flanking gorge shoulder pillar
    const fPos = toWorld(wg.flankLocalX, wg.flankLocalZ);
    out.push({
      cx: fPos.x,
      cz: fPos.z,
      halfX: wg.flankWidth * 0.48,
      halfZ: wg.flankDepth * 0.48,
      rotY: wf.rotY + wg.flankRotY,
      minY: wg.flankLocalY - 3.5,
      maxY: wg.flankLocalY + wg.flankH,
    });

    // Cantilevered mid-gorge mossy rock ledge
    const lPos = toWorld(wg.ledgeLocalX, wg.ledgeLocalZ);
    appendLedgeOBBs(
      out,
      lPos.x,
      wg.ledgeLocalY,
      lPos.z,
      wf.rotY + wg.ledgeRotY,
      wg.ledgeW,
      wg.ledgeH,
      wg.ledgeD,
      wg.ledgeTplIdx
    );

    // Lower waterfall gorge buttress
    const bPos = toWorld(wg.lowerLocalX, wg.lowerLocalZ);
    out.push({
      cx: bPos.x,
      cz: bPos.z,
      halfX: wg.lowerW * 0.9,
      halfZ: wg.lowerD * 0.88,
      rotY: wf.rotY + wg.lowerRotY,
      minY: wg.lowerLocalY - wg.lowerHalfH * 0.98,
      maxY: wg.lowerLocalY + wg.lowerHalfH * 0.92,
    });
  }

  return out;
}
