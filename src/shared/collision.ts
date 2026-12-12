import { BUILDING_TRAVERSAL, LocalStairSpec } from './buildingTraversal';
import { buildChunkCliffOBBs, buildStaticCliffExtraOBBs } from './cliffCladding';
import { getPoiLocalBoxes, POI_DOOR_TRIGGER_RADIUS } from './poiLayout';
import { BUILDING_FOOTPRINTS, getBuildingCenterWorld } from './recipes';
import {
  FENCE_HEIGHT,
  FLOOR_HEIGHT,
  getBuildingBaseY,
  getRampSurfaceYAtPoint,
  getStructureWorldCenter,
  STRUCTURE_HALF,
  WALL_HEIGHT,
} from './structures';
import { BuildingEntity, chunkPropKey, dirDelta, StructureEntity, TILE_SIZE, tileKey, WorldState } from './types';
import { DRN_COMPLEX_X, DRN_COMPLEX_Z, getUescDrnComplexLocalOBBs } from './uescDrnComplex';
import { getUescPinwheelWorldOBBs, PINWHEEL_CENTER_X, PINWHEEL_CENTER_Z } from './uescPinwheel';
import { getUescSpireComplexLocalOBBs, SPIRE_COMPLEX_X, SPIRE_COMPLEX_Z } from './uescSpireComplex';
import {
  CHUNK_SIZE,
  CLIFF_BRIDGES,
  CLIFF_MONOLITHS,
  getCliffBridgeEndSteps,
  COAST_SEA_STACKS,
  COAST_WATERFALL_ARCH,
  SPIRE_COAST_ARCHES,
  SPIRE_COAST_PILLARS,
  CRATER_CORAL_MONOLITHS,
  CRATER_SHALE_PLATFORMS,
  DESERT_MESA_ARCHES,
  DESERT_ROCK_OUTCROPS,
  DUNE_FOREST_OUTCROPS,
  FUNGAL_BASALT_OUTCROPS,
  FUNGAL_HERO_GROVES,
  ROCKY_DESERT_OUTCROPS,
  generateChunkContent,
  getTerrainHeight,
  isChunkBoulderMineable,
  LAKE_ARCH_RIBS,
  LAKE_CLIFF_PILLARS,
  MARATHON_OUTPOSTS,
  RED_BIOME_OUTCROPS,
  TITAN_COLOSSUS_TREES,
  TOXIC_SPIRES,
  UESC_CARGO_LIFT_POLES,
  UESC_CONTAINERS,
  UESC_PERIMETER_WALLS,
  UESC_STRUCTURES,
  WORLD_LANDMARKS,
  WORLD_PLAYABLE_RADIUS,
  WORLD_STRUCTURES,
} from './worldGen';

export const PLAYER_RADIUS = 0.38;
export const PLAYER_EYE_HEIGHT = 1.7;
export const PLAYER_HEIGHT = 1.85;
const STEP_TOLERANCE = 0.42; // auto-climbable 0.25m POI stairs + clean landing on belts, crates, boulders & low ledges
const DOWNHILL_SNAP_MAX = 0.72; // keeps player smoothly glued to steeper downhill slopes so jumping always works
/** Maximum walkable terrain slope angle in degrees (48°: allows reasonably steep hills while blocking extreme cliff walls). */
export const MAX_WALKABLE_TERRAIN_SLOPE_DEG = 48;
/** tan(48°) ≈ 1.1106 — terrain steeper than this blocks uphill traversal on foot. */
export const MAX_WALKABLE_TERRAIN_SLOPE = Math.tan((MAX_WALKABLE_TERRAIN_SLOPE_DEG * Math.PI) / 180);
/** Small hysteresis margin (~49°) above MAX_WALKABLE_TERRAIN_SLOPE before gravity slides the player downhill off sheer rock. */
const STEEP_TERRAIN_SLIDE_SLOPE = MAX_WALKABLE_TERRAIN_SLOPE + 0.04;

/** Evaluates analytic terrain gradient and slope magnitude (`tan(angle)`) around the player's footprint. */
export function sampleTerrainSlope(x: number, z: number): { gradX: number; gradZ: number; slope: number } {
  const eps = 0.4;
  const gradX = (getTerrainHeight(x + eps, z) - getTerrainHeight(x - eps, z)) / (2 * eps);
  const gradZ = (getTerrainHeight(x, z + eps) - getTerrainHeight(x, z - eps)) / (2 * eps);
  return { gradX, gradZ, slope: Math.hypot(gradX, gradZ) };
}

export interface OBBCollider {
  cx: number;
  cz: number;
  halfX: number;
  halfZ: number;
  rotY: number; // matches Three.js rotation.y
  minY: number;
  maxY: number;
  /** Automatic proximity sliding door collider — opens cleanly when player approaches */
  isSlidingDoor?: boolean;
}

export interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  /** Optional deterministic chunk prop key; skipped automatically once destroyed (`chunkPropHp[key] === 0`) */
  propKey?: string;
}

export interface WorldStairVolume {
  buildingKey: string;
  originX: number;
  originZ: number;
  rotY: number;
  baseY: number;
  spec: LocalStairSpec;
}

export interface WorldLadder {
  buildingKey: string;
  /** World center of the ladder face */
  wx: number;
  wz: number;
  /** World outward unit normal pointing AWAY from the building wall toward the climber */
  nx: number;
  nz: number;
  /** World tangent unit vector along the ladder rungs */
  tx: number;
  tz: number;
  halfWidth: number;
  bottomY: number;
  topY: number;
  /** Inward step distance from (wx, wz) onto the top deck when finishing a climb */
  topStepIn: number;
}

/** Transforms a local point inside a Three.js Y-rotated group into world (x, z). */
function localToWorldXZ(
  originX: number,
  originZ: number,
  rotY: number,
  lx: number,
  lz: number
): { x: number; z: number } {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return {
    x: originX + lx * c + lz * s,
    z: originZ - lx * s + lz * c,
  };
}

function worldToLocalXZ(
  originX: number,
  originZ: number,
  rotY: number,
  wx: number,
  wz: number
): { lx: number; lz: number } {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const dx = wx - originX;
  const dz = wz - originZ;
  return {
    lx: dx * c - dz * s,
    lz: dx * s + dz * c,
  };
}

/** Evaluates stair surface Y at world (wx, wz) if the player is within the stair flight footprint. */
function sampleWorldStairY(stair: WorldStairVolume, wx: number, wz: number): number | null {
  const { lx, lz } = worldToLocalXZ(stair.originX, stair.originZ, stair.rotY, wx, wz);
  const s = stair.spec;
  const coord = s.axis === 'z' ? lz : lx;
  const perp = s.axis === 'z' ? lx : lz;
  if (Math.abs(perp - s.centerPerp) > s.halfWidth + PLAYER_RADIUS * 0.45) {
    return null;
  }
  const minC = Math.min(s.startCoord, s.endCoord);
  const maxC = Math.max(s.startCoord, s.endCoord);
  if (coord < minC - 0.35 || coord > maxC + 0.35) {
    return null;
  }
  const span = s.endCoord - s.startCoord;
  const t = Math.abs(span) > 1e-5 ? Math.max(0, Math.min(1, (coord - s.startCoord) / span)) : 0;
  return stair.baseY + s.bottomY + t * (s.topY - s.bottomY);
}

/** Finds a climbable building ladder near world (px, feetY, pz), if any. */
export function findNearbyLadder(
  state: WorldState,
  px: number,
  feetY: number,
  pz: number
): { ladder: WorldLadder; distOut: number; lateral: number } | null {
  let best: { ladder: WorldLadder; distOut: number; lateral: number; score: number } | null = null;
  for (const b of Object.values(state.buildings)) {
    const trav = BUILDING_TRAVERSAL[b.type];
    if (!trav?.ladders || trav.ladders.length === 0) continue;
    const fp = BUILDING_FOOTPRINTS[b.type] ?? { width: 1, depth: 1 };
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const maxSpan = Math.max(fp.width, fp.depth) * TILE_SIZE + 3.0;
    if (Math.abs(center.cx - px) > maxSpan || Math.abs(center.cz - pz) > maxSpan) continue;

    const originX = b.gx * TILE_SIZE;
    const originZ = b.gz * TILE_SIZE;
    const rotY = -b.dir * (Math.PI / 2);
    const baseY = getBuildingBaseY(state, b);
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const bKey = tileKey(b.gx, b.gz);

    for (const l of trav.ladders) {
      const wp = localToWorldXZ(originX, originZ, rotY, l.lx, l.lz);
      const wnx = l.nx * c + l.nz * s;
      const wnz = -l.nx * s + l.nz * c;
      const wtx = -wnz;
      const wtz = wnx;
      const dx = px - wp.x;
      const dz = pz - wp.z;
      const distOut = dx * wnx + dz * wnz;
      const lateral = dx * wtx + dz * wtz;
      const halfWidth = (l.width ?? 0.52) * 0.5;
      const bottomY = baseY + l.bottomY;
      const topY = baseY + l.topY;

      if (feetY < bottomY - 0.55 || feetY > topY + 0.42) continue;
      if (Math.abs(lateral) > halfWidth + 0.34) continue;
      if (distOut < -0.45 || distOut > 0.78) continue;

      const score = Math.abs(distOut - 0.44) + Math.abs(lateral) * 0.6;
      if (!best || score < best.score) {
        best = {
          ladder: {
            buildingKey: bKey,
            wx: wp.x,
            wz: wp.z,
            nx: wnx,
            nz: wnz,
            tx: wtx,
            tz: wtz,
            halfWidth,
            bottomY,
            topY,
            topStepIn: l.topStepIn ?? 0.68,
          },
          distOut,
          lateral,
          score,
        };
      }
    }
  }
  return best ? { ladder: best.ladder, distOut: best.distOut, lateral: best.lateral } : null;
}

function buildStaticOBBs(): OBBCollider[] {
  const list: OBBCollider[] = [];

  // 1. Starter salvage crate at (-14.5, -2.5), box 2.2 x 1.6, rotY = 0.42
  list.push({
    cx: -14.5,
    cz: -2.5,
    halfX: 1.1,
    halfZ: 0.8,
    rotY: 0.42,
    minY: 0,
    maxY: 1.38,
  });

  // 2. Starter striped concrete barrier at (-14.5 - 2.4, -2.5 - 2.2), box 4.2 x 0.48, rotY = 0.55
  list.push({
    cx: -16.9,
    cz: -4.7,
    halfX: 2.1,
    halfZ: 0.28,
    rotY: 0.55,
    minY: 0,
    maxY: 1.18,
  });

  // 3. Trio of towering Acid-Lime-capped grey monoliths framing the northern valley vista
  for (let i = 0; i < 3; i++) {
    const mx = -16 + i * 11.5;
    const mz = -116 - i * 4;
    const mh = 36 + (i === 1 ? 4 : 0);
    const by = getTerrainHeight(mx, mz);
    list.push({
      cx: mx,
      cz: mz,
      halfX: 3.15,
      halfZ: 2.35,
      rotY: 0,
      minY: by - 2,
      maxY: by + mh,
    });
  }

  // 4. All Enterable Marathon POI Buildings (walls, openable sliding doors, 16-step stairs, catwalks, railings, interior consoles & rooftop tanks)
  for (const op of MARATHON_OUTPOSTS) {
    const baseY = getTerrainHeight(op.x, op.z);
    for (const box of getPoiLocalBoxes(op)) {
      const worldPos = localToWorldXZ(op.x, op.z, op.rotY, box.lx, box.lz);
      list.push({
        cx: worldPos.x,
        cz: worldPos.z,
        halfX: box.halfX,
        halfZ: box.halfZ,
        rotY: op.rotY + (box.rotOffset ?? 0),
        minY: baseY + box.minY,
        maxY: baseY + box.maxY,
        isSlidingDoor: box.isSlidingDoor,
      });
    }
  }

  // 5. Man-Made Frontier Infrastructure (walk-under viaducts, comms arrays, silos, crash hulls, solar ruins, walk-through monolith gates)
  const pushLocalOBB = (
    ox: number,
    oz: number,
    rotY: number,
    scale: number,
    baseY: number,
    lx: number,
    lz: number,
    halfX: number,
    halfZ: number,
    minY: number,
    maxY: number
  ) => {
    const wp = localToWorldXZ(ox, oz, rotY, lx * scale, lz * scale);
    list.push({
      cx: wp.x,
      cz: wp.z,
      halfX: halfX * scale,
      halfZ: halfZ * scale,
      rotY,
      minY: baseY + minY * scale,
      maxY: baseY + maxY * scale,
    });
  };

  for (const st of WORLD_STRUCTURES) {
    const baseY = getTerrainHeight(st.x, st.z);
    if (st.kind === 'viaduct_pylon') {
      // Two solid concrete piers with clear walk-under passage between them + walkable elevated deck
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, -5.8, 0, 1.55, 2.35, -1, 11.2);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 5.8, 0, 1.55, 2.35, -1, 11.2);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 0, 0, 9.8, 2.85, 10.8, 12.0);
    } else if (st.kind === 'comms_array') {
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 0, 0, 4.4, 4.4, -1, 2.5);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 0, 0, 2.2, 2.2, 2.4, 22.0);
    } else if (st.kind === 'silo_cluster') {
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, -4.8, 0, 2.3, 2.3, 0, 11.2);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 0, 0, 2.6, 2.6, 0, 14.0);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 4.8, 0, 2.2, 2.2, 0, 10.2);
    } else if (st.kind === 'crash_hull') {
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 0, 0.5, 3.2, 8.2, -1, 5.2);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 6.2, -1.0, 4.8, 2.8, 0.4, 4.2);
    } else if (st.kind === 'solar_ruin') {
      for (const sx of [-4.8, 0, 4.8]) {
        pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, sx, 0, 1.8, 2.4, 0, 5.2);
      }
    } else if (st.kind === 'monolith_gate') {
      // Walk-through central gate with two towering obsidian pillars
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, -5.8, 0, 1.9, 2.3, -1, 21.5);
      pushLocalOBB(st.x, st.z, st.rotY, st.scale, baseY, 5.8, 0, 1.9, 2.3, -1, 21.5);
    }
  }

  // 6. Natural Environmental Landmarks (walk-under stone arches, basalt columns, crystal spires, sandstone mesas)
  for (const lm of WORLD_LANDMARKS) {
    const baseY = getTerrainHeight(lm.x, lm.z);
    if (lm.kind === 'rock_arch') {
      // Two solid rock buttresses with clear walk-under arch passage in center
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, -6.8, 0, 3.1, 3.1, -1, 8.5);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 6.8, 0, 3.1, 3.1, -1, 8.5);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 5.2, 2.2, 8.2, 11.2);
    } else if (lm.kind === 'basalt_columns') {
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 4.4, 4.2, -1, 13.0);
    } else if (lm.kind === 'crystal_spire') {
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 3.8, 3.6, -1, 14.0);
    } else if (lm.kind === 'mesa_butte') {
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 7.2, 7.2, -1, 4.0);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0.3, -0.2, 5.4, 5.4, 3.8, 10.8);
    } else if (lm.kind === 'titan_tree') {
      // Monumental ancient Titan Mega-Tree flared buttress base & soaring trunk
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 3.4, 3.4, -1.5, 4.8);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 2.35, 2.35, 4.6, 22.0);
    } else if (lm.kind === 'tiered_spire') {
      // Elevated terraced rock spire with stepped walkable lower plinth & towering cantilevered shaft
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 5.6, 5.2, -1.5, 5.2);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0.4, -0.2, 4.2, 3.9, 5.0, 14.5);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, -0.3, 0.3, 3.5, 3.3, 14.2, 23.0);
    } else if (lm.kind === 'coral_reef_shelf') {
      // Cantilevered coastal limestone shelf + alien coral outcrop
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 4.8, 3.6, -1.0, 3.2);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0.8, 0.2, 3.6, 2.8, 3.0, 6.4);
    } else if (lm.kind === 'crimson_cairn_grove') {
      // Zen stacked river-stone cairn in center + towering stilt-rooted crimson giant beside it
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 2.2, 2.2, -1.0, 4.6);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, -4.6, -1.2, 2.1, 2.1, -1.0, 18.5);
    } else if (lm.kind === 'swamp_pod_tree') {
      // Towering Blighted Marsh stilt-root trunk supporting the high bulbous spore sac
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 2.1, 2.1, -1.0, 4.0);
      pushLocalOBB(lm.x, lm.z, lm.rotY, lm.scale, baseY, 0, 0, 1.35, 1.35, 3.8, 17.0);
    }
  }

  // 7. Blighted Gas Marsh Toxic Spore-Chimneys (`BIO-09` — gnarled mangrove root skirt + fluted fungal trunk)
  for (const sp of TOXIC_SPIRES) {
    const baseY = getTerrainHeight(sp.x, sp.z);
    pushLocalOBB(sp.x, sp.z, sp.rotY, sp.scale, baseY, 0, 0, 1.55, 1.55, -1.0, 1.45);
    pushLocalOBB(sp.x, sp.z, sp.rotY, sp.scale, baseY, 0, 0, 0.85, 0.85, 1.4, 5.7);
  }

  // 7b. Southern Ancient Titan Forest Colossal Mega-Tree Trunks & Flared Buttress Roots (40–54m giants!)
  for (const tc of TITAN_COLOSSUS_TREES) {
    const baseY = getTerrainHeight(tc.x, tc.z);
    pushLocalOBB(tc.x, tc.z, tc.rotY, tc.scale, baseY, 0, 0, 4.4, 4.4, -2.5, 5.2);
    pushLocalOBB(tc.x, tc.z, tc.rotY, tc.scale, baseY, 0, 0, 3.1, 3.1, 4.8, 28.0);
  }

  // 7c. Western Cascade Maze Cliffs Monolithic Rock Pillars & Walkable Natural Stone Canyon Skybridges!
  for (const cm of CLIFF_MONOLITHS) {
    const baseY = getTerrainHeight(cm.x, cm.z);
    list.push({
      cx: cm.x,
      cz: cm.z,
      halfX: cm.width * 0.5,
      halfZ: cm.depth * 0.5,
      rotY: cm.rotY,
      minY: baseY - 3.5,
      maxY: baseY + cm.height,
    });
  }
  for (const cb of CLIFF_BRIDGES) {
    list.push({
      cx: cb.x,
      cz: cb.z,
      halfX: cb.length * 0.5,
      halfZ: cb.width * 0.5,
      rotY: cb.rotY,
      minY: cb.deckY - cb.thickness,
      maxY: cb.deckY,
    });
    for (const st of getCliffBridgeEndSteps(cb)) {
      const wp = localToWorldXZ(cb.x, cb.z, cb.rotY, st.localX, 0);
      list.push({
        cx: wp.x,
        cz: wp.z,
        halfX: st.length * 0.5,
        halfZ: st.width * 0.5,
        rotY: cb.rotY,
        minY: st.topY - st.height,
        maxY: st.topY,
      });
    }
  }

  // 7d. Far-Southeast Blue Crater Lake Walkable Cantilevered Shale Platforms & Giant Dried Coral Monoliths!
  for (const sp of CRATER_SHALE_PLATFORMS) {
    // Walkable flat upper sedimentary shale disc + lower support pedestal/column
    list.push({
      cx: sp.x,
      cz: sp.z,
      halfX: sp.rx * 0.88,
      halfZ: sp.rz * 0.88,
      rotY: sp.rotY,
      minY: sp.topY - (sp.towerColumn ? 2.4 : 4.2),
      maxY: sp.topY,
    });
    if (sp.towerColumn) {
      const baseY = getTerrainHeight(sp.x, sp.z);
      list.push({
        cx: sp.x,
        cz: sp.z,
        halfX: sp.rx * 0.34,
        halfZ: sp.rz * 0.34,
        rotY: sp.rotY,
        minY: baseY - 3.0,
        maxY: sp.topY - 2.0,
      });
    }
  }
  for (const cc of CRATER_CORAL_MONOLITHS) {
    const baseY = cc.baseYOverride ?? getTerrainHeight(cc.x, cc.z);
    pushLocalOBB(cc.x, cc.z, cc.rotY, cc.scale, baseY, 0, 0, 2.2, 2.2, -1.5, 11.5);
  }

  // 7e. Dual SW Red Bamboo Fields Rock Outcrops & Crimson Red Forest Cliff Monoliths / Overhangs!
  for (const ro of RED_BIOME_OUTCROPS) {
    const baseY = getTerrainHeight(ro.x, ro.z);
    list.push({
      cx: ro.x,
      cz: ro.z,
      halfX: ro.rx * 0.88,
      halfZ: ro.rz * 0.88,
      rotY: ro.rotY,
      minY: baseY - 3.0,
      maxY: baseY + ro.height,
    });
  }

  // 7f. Far-SSW Jade Lake Forest Skyline Limestone Pillars & Sweeping Stone Arch Rib Footings
  for (const lp of LAKE_CLIFF_PILLARS) {
    const baseY = getTerrainHeight(lp.x, lp.z);
    list.push({
      cx: lp.x,
      cz: lp.z,
      halfX: lp.rx * 0.85,
      halfZ: lp.rz * 0.85,
      rotY: lp.rotY,
      minY: baseY - 3.0,
      maxY: baseY + lp.height,
    });
  }
  for (const rib of LAKE_ARCH_RIBS) {
    list.push({
      cx: rib.baseX,
      cz: rib.baseZ,
      halfX: rib.radius * 1.05,
      halfZ: rib.radius * 1.05,
      rotY: 0,
      minY: -2.0,
      maxY: 8.5,
    });
  }

  // 7g. Northeast Spire Coral Coast Sea-Stacks, Colossal Waterfall Stone Arch & Surrounding Spire Coast Pillars/Arches
  for (const ss of COAST_SEA_STACKS) {
    const baseY = getTerrainHeight(ss.x, ss.z);
    list.push({
      cx: ss.x,
      cz: ss.z,
      halfX: ss.rx * 0.85,
      halfZ: ss.rz * 0.85,
      rotY: ss.rotY,
      minY: baseY - 3.0,
      maxY: baseY + ss.height,
    });
  }
  {
    const a = COAST_WATERFALL_ARCH;
    const baseY = getTerrainHeight(a.x, a.z);
    // Twin massive mossy rock cliff pillars flanking the 50m arch waterfall
    pushLocalOBB(a.x, a.z, a.rotY, 1.0, baseY, -a.archSpan * 0.52, 0, 7.6, 8.6, -3.0, a.archHeight);
    pushLocalOBB(a.x, a.z, a.rotY, 1.0, baseY, a.archSpan * 0.52, 0, 7.6, 8.6, -3.0, a.archHeight);
    // Walkable upper mossy stone arch bridge spanning across the top of the waterfall!
    pushLocalOBB(a.x, a.z, a.rotY, 1.0, baseY, 0, 0, a.archSpan * 0.65, 5.4, a.archHeight - 5.5, a.archHeight + 1.4);
  }
  for (const sp of SPIRE_COAST_PILLARS) {
    const baseY = getTerrainHeight(sp.x, sp.z);
    const coreScale = sp.style === 'anvil_stack' ? 0.68 : 0.84;
    list.push({
      cx: sp.x,
      cz: sp.z,
      halfX: sp.rx * coreScale,
      halfZ: sp.rz * coreScale,
      rotY: sp.rotY,
      minY: baseY - 4.0,
      maxY: baseY + sp.height,
    });
    if (sp.style === 'anvil_stack') {
      // Walkable wide flared mossy tabletop crown atop the anvil sea-stack!
      list.push({
        cx: sp.x,
        cz: sp.z,
        halfX: sp.rx * 1.15,
        halfZ: sp.rz * 1.15,
        rotY: sp.rotY,
        minY: baseY + sp.height - 5.5,
        maxY: baseY + sp.height + 0.5,
      });
    }
  }
  for (const sa of SPIRE_COAST_ARCHES) {
    const baseY = getTerrainHeight(sa.x, sa.z);
    pushLocalOBB(sa.x, sa.z, sa.rotY, 1.0, baseY, -sa.archSpan * 0.52, 0, 6.8, 7.6, -4.0, sa.archHeight);
    pushLocalOBB(sa.x, sa.z, sa.rotY, 1.0, baseY, sa.archSpan * 0.52, 0, 6.8, 7.6, -4.0, sa.archHeight);
    pushLocalOBB(sa.x, sa.z, sa.rotY, 1.0, baseY, 0, 0, sa.archSpan * 0.62, 4.8, sa.archHeight - 5.0, sa.archHeight + 1.2);
  }

  // 7h. Inland-NE Sunlit Dune Forest Fractured Limestone Cliff Crags & Wind-Carved Dune Rocks
  for (const df of DUNE_FOREST_OUTCROPS) {
    const baseY = getTerrainHeight(df.x, df.z);
    list.push({
      cx: df.x,
      cz: df.z,
      halfX: df.rx * 0.88,
      halfZ: df.rz * 0.88,
      rotY: df.rotY,
      minY: baseY - 3.0,
      maxY: baseY + df.height,
    });
  }

  // 7i. Northwest Terracotta Dune Desert Horizon Arch-Mesas & Chunky Sandstone Outcrops
  for (const dm of DESERT_MESA_ARCHES) {
    const baseY = getTerrainHeight(dm.x, dm.z);
    list.push({
      cx: dm.x,
      cz: dm.z,
      halfX: dm.rx * 0.88,
      halfZ: dm.rz * 0.88,
      rotY: dm.rotY,
      minY: baseY - 4.0,
      maxY: baseY + dm.height,
    });
  }
  for (const dr of DESERT_ROCK_OUTCROPS) {
    const baseY = getTerrainHeight(dr.x, dr.z);
    list.push({
      cx: dr.x,
      cz: dr.z,
      halfX: dr.rx * 0.88,
      halfZ: dr.rz * 0.88,
      rotY: dr.rotY,
      minY: baseY - 2.5,
      maxY: baseY + dr.height,
    });
  }

  // 7j. Southeast Pale-Sand Rocky Desert Weathered Blue-Grey Rock Ledges, River Boulders & Buttes
  for (const rdo of ROCKY_DESERT_OUTCROPS) {
    const baseY = getTerrainHeight(rdo.x, rdo.z);
    list.push({
      cx: rdo.x,
      cz: rdo.z,
      halfX: rdo.rx * 0.88,
      halfZ: rdo.rz * 0.88,
      rotY: rdo.rotY,
      minY: baseY - 2.5,
      maxY: baseY + rdo.height,
    });
  }

  // 7k. NNW Crimson Fungal Ravine Wet Obsidian Basalt Monoliths, Crags & Hero Fungal Spire Groves
  for (const fbo of FUNGAL_BASALT_OUTCROPS) {
    const baseY = getTerrainHeight(fbo.x, fbo.z);
    list.push({
      cx: fbo.x,
      cz: fbo.z,
      halfX: fbo.rx * 0.88,
      halfZ: fbo.rz * 0.88,
      rotY: fbo.rotY,
      minY: baseY - 2.5,
      maxY: baseY + fbo.height,
    });
  }
  for (const fhg of FUNGAL_HERO_GROVES) {
    const baseY = getTerrainHeight(fhg.x, fhg.z);
    list.push({
      cx: fhg.x,
      cz: fhg.z,
      halfX: 2.2 * fhg.scale,
      halfZ: 2.2 * fhg.scale,
      rotY: fhg.rotY,
      minY: baseY - 2.0,
      maxY: baseY + 12.0 * fhg.scale,
    });
  }

  // 8. Northern UESC Sector 07 Forward Base — Shipping Containers, Perimeter Blast Walls & Hero Structures
  for (const uc of UESC_CONTAINERS) {
    const baseY = getTerrainHeight(uc.x, uc.z);
    list.push({
      cx: uc.x,
      cz: uc.z,
      halfX: uc.length * 0.5,
      halfZ: uc.width * 0.5,
      rotY: uc.rotY,
      minY: baseY + uc.y,
      maxY: baseY + uc.y + uc.height,
    });
  }

  for (const uw of UESC_PERIMETER_WALLS) {
    const baseY = getTerrainHeight(uw.x, uw.z);
    list.push({
      cx: uw.x,
      cz: uw.z,
      halfX: uw.length * 0.5,
      halfZ: 0.95,
      rotY: uw.rotY,
      minY: baseY - 0.5,
      maxY: baseY + uw.height,
    });
  }

  for (const cp of UESC_CARGO_LIFT_POLES) {
    const baseY = getTerrainHeight(cp.x, cp.z);
    // Solid heavy matte-grey vertical column pylon
    pushLocalOBB(cp.x, cp.z, cp.rotY, 1.0, baseY, 0, 0, 1.15, 1.15, -0.5, cp.height + 1.2);
    // Elevated overhead cantilevered rail beam (clear walk-under height underneath intact cranes!)
    if (!cp.damaged) {
      pushLocalOBB(
        cp.x,
        cp.z,
        cp.rotY,
        1.0,
        baseY,
        cp.armLength * 0.48,
        0,
        cp.armLength * 0.52,
        0.95,
        cp.height - 0.6,
        cp.height + 1.3
      );
      if (cp.suspendedContainer) {
        // Mid-air suspended container dangling beneath hoist cables (walkable underneath!)
        pushLocalOBB(cp.x, cp.z, cp.rotY, 1.0, baseY, cp.armLength * 0.62, 0, 1.5, 3.1, 4.4, 7.2);
      }
    }
  }

  // 8b. Monumental 3-Pronged UESC Pinwheel Base Centerpiece (grounded pedestal, walk-under / landable cantilevered wings & 122m pylons)
  const pinwheelBaseY = getTerrainHeight(PINWHEEL_CENTER_X, PINWHEEL_CENTER_Z);
  for (const pBox of getUescPinwheelWorldOBBs(pinwheelBaseY)) {
    list.push(pBox);
  }

  for (const us of UESC_STRUCTURES) {
    const baseY = getTerrainHeight(us.x, us.z);
    if (us.kind === 'uesc_tall_spire') {
      // Full Central Spire Complex: plinth, mast, S-03 clamp, 5 enterable annex buildings, corridor walls, cable trench & overhead booms
      const spireBaseY = getTerrainHeight(SPIRE_COMPLEX_X, SPIRE_COMPLEX_Z);
      for (const box of getUescSpireComplexLocalOBBs()) {
        list.push({
          cx: SPIRE_COMPLEX_X + box.lx,
          cz: SPIRE_COMPLEX_Z + box.lz,
          halfX: box.halfX,
          halfZ: box.halfZ,
          rotY: box.rotY ?? 0,
          minY: spireBaseY + box.minY,
          maxY: spireBaseY + box.maxY,
        });
      }
    } else if (us.kind === 'uesc_gantry_boom') {
      // Main crane housing pylon, far gantry support pier & toppled orange monolith barricade cluster
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, -11.5, 0, 4.2, 3.8, -1.0, 11.2);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 11.8, 0, 1.5, 2.8, -1.0, 10.2);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, -3.2, 4.4, 3.8, 1.9, 0, 2.5);
    } else if (us.kind === 'uesc_command_block') {
      // Full Eastern DRN STN / NuCaloric Elevated Catwalk & Lower-Yard Complex (stairs, catwalks, enterable upper & lower buildings!)
      const drnBaseY = getTerrainHeight(DRN_COMPLEX_X, DRN_COMPLEX_Z);
      for (const box of getUescDrnComplexLocalOBBs()) {
        list.push({
          cx: DRN_COMPLEX_X + box.lx,
          cz: DRN_COMPLEX_Z + box.lz,
          halfX: box.halfX,
          halfZ: box.halfZ,
          rotY: box.rotY ?? 0,
          minY: drnBaseY + box.minY,
          maxY: drnBaseY + box.maxY,
        });
      }
    } else if (us.kind === 'uesc_hangar_ruin') {
      // Enterable breached logistics bay: back wall, left/right side walls, and partial roof deck
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 0, -6.4, 9.2, 0.7, -0.5, 7.6);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, -8.8, 0, 0.7, 6.8, -0.5, 7.6);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 8.8, 0, 0.7, 6.8, -0.5, 7.6);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, -2.0, -1.0, 7.2, 5.8, 7.2, 8.2);
    } else if (us.kind === 'uesc_conduit_bridge') {
      // Twin orange support pylons + overhead walkable conduit walkway (clear walk-under span!)
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, -11.5, 0, 1.15, 1.45, -1.0, 5.8);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 11.5, 0, 1.15, 1.45, -1.0, 5.8);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 0, 0, 12.8, 1.55, 5.4, 6.8);
    } else if (us.kind === 'uesc_tank_skid') {
      // Elevated orange steel deck + horizontal white NuCaloric pressurized tank
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 0, 0, 4.8, 3.2, 0, 2.25);
      pushLocalOBB(us.x, us.z, us.rotY, us.scale, baseY, 0, 0, 3.8, 1.7, 2.2, 5.1);
    }
  }

  // 9. Sculpted monolith mid-pillar rock ledges & waterfall gorge cliff shoulders/ledges
  for (const extra of buildStaticCliffExtraOBBs()) {
    list.push(extra);
  }

  return list;
}

const STATIC_OBB_COLLIDERS: OBBCollider[] = buildStaticOBBs();

/** Lightweight LRU cache of deterministic per-chunk 3D cliff facade & mid-cliff rock ledge OBBs. */
const chunkCliffOBBCache = new Map<string, OBBCollider[]>();

function getChunkCliffOBBs(cx: number, cz: number): OBBCollider[] {
  const key = `${cx},${cz}`;
  const cached = chunkCliffOBBCache.get(key);
  if (cached) return cached;

  const colliders: OBBCollider[] = buildChunkCliffOBBs(cx, cz);
  if (chunkCliffOBBCache.size > 96) {
    const oldest = chunkCliffOBBCache.keys().next().value;
    if (oldest) chunkCliffOBBCache.delete(oldest);
  }
  chunkCliffOBBCache.set(key, colliders);
  return colliders;
}

function collectNearbyChunkCliffOBBs(px: number, pz: number, margin: number, out: OBBCollider[]): void {
  const pcx = Math.floor(px / CHUNK_SIZE);
  const pcz = Math.floor(pz / CHUNK_SIZE);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cMinX = (pcx + dx) * CHUNK_SIZE;
      const cMinZ = (pcz + dz) * CHUNK_SIZE;
      if (
        px < cMinX - margin ||
        px > cMinX + CHUNK_SIZE + margin ||
        pz < cMinZ - margin ||
        pz > cMinZ + CHUNK_SIZE + margin
      ) {
        continue;
      }
      const cliffOBBs = getChunkCliffOBBs(pcx + dx, pcz + dz);
      for (const co of cliffOBBs) {
        const maxR = Math.hypot(co.halfX, co.halfZ) + 2.0;
        if (Math.abs(co.cx - px) <= maxR && Math.abs(co.cz - pz) <= maxR) {
          out.push(co);
        }
      }
    }
  }
}

/** Lightweight cache of deterministic boulder, canopy tree & coral colliders per 32m chunk (matches WorldChunkStreamer). */
const chunkBoulderCache = new Map<string, CylinderCollider[]>();

function getChunkBoulders(cx: number, cz: number, state: WorldState): CylinderCollider[] {
  const key = `${cx},${cz}`;
  const cached = chunkBoulderCache.get(key);
  if (cached) return cached;

  const oreNodes = Object.values(state.nodes);
  const content = generateChunkContent(cx, cz, oreNodes);
  const colliders: CylinderCollider[] = content.boulders.map((b, i) => ({
    x: b.x,
    z: b.z,
    radius: Math.max(b.sx, b.sz) * 0.72,
    minY: b.y - b.sy,
    maxY: b.y + b.sy * 0.72,
    propKey: isChunkBoulderMineable(b) ? chunkPropKey(cx, cz, 'boulder', i) : undefined,
  }));

  content.canopyTrees.forEach((t, i) => {
    colliders.push({
      x: t.x,
      z: t.z,
      radius: t.style === 'crimson' ? 0.56 : 0.42,
      minY: t.y - 0.5,
      maxY: t.y + t.height * 0.78,
      propKey: chunkPropKey(cx, cz, 'tree', i),
    });
  });

  content.bambooClusters.forEach((bm, i) => {
    colliders.push({
      x: bm.x,
      z: bm.z,
      radius: 0.45 * bm.scaleX,
      minY: bm.y - 0.5,
      maxY: bm.y + 8.5 * bm.scaleY,
      propKey: chunkPropKey(cx, cz, 'bamboo', i),
    });
  });

  content.coralClusters.forEach((cr, i) => {
    colliders.push({
      x: cr.x,
      z: cr.z,
      radius: 0.78 * cr.scale,
      minY: cr.y - 0.5,
      maxY: cr.y + 2.4 * cr.scale,
      propKey: chunkPropKey(cx, cz, 'coral', i),
    });
  });

  // BIO-16 Scarlet Shelf-Canopy Fungus solid twin-trunk colliders (synced with harvestable propKeys!)
  const shelfTreeOffset = content.canopyTrees.length + content.fungalTrees.length;
  content.fungalShelfCanopies.forEach((sc, i) => {
    colliders.push({
      x: sc.x,
      z: sc.z,
      radius: 0.68 * sc.scale,
      minY: sc.y - 0.5,
      maxY: sc.y + 4.6 * sc.scale,
      propKey: chunkPropKey(cx, cz, 'tree', shelfTreeOffset + i),
    });
  });

  // BIO-15 Crimson Mycelium Fan-Fern compact core stem-bundle colliders (outer overhanging fronds stay brush-past!)
  const fanFernOffset = content.ferns.length;
  content.fungalFanFerns.forEach((ff, i) => {
    colliders.push({
      x: ff.x,
      z: ff.z,
      radius: 0.48 * ff.scale,
      minY: ff.y - 0.4,
      maxY: ff.y + 1.5 * ff.scale,
      propKey: chunkPropKey(cx, cz, 'fern', fanFernOffset + i),
    });
  });

  // Cap cache size cleanly so memory stays tiny during huge exploration
  if (chunkBoulderCache.size > 48) {
    const oldest = chunkBoulderCache.keys().next().value;
    if (oldest) chunkBoulderCache.delete(oldest);
  }
  chunkBoulderCache.set(key, colliders);
  return colliders;
}

function getBuildingCollider(b: BuildingEntity, state: WorldState): OBBCollider {
  const fp = BUILDING_FOOTPRINTS[b.type] ?? { width: 1, depth: 1 };
  const isMultiTile = fp.width > 1 || fp.depth > 1;
  const center = isMultiTile
    ? getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir)
    : { cx: b.gx * TILE_SIZE, cz: b.gz * TILE_SIZE };
  const cx = center.cx;
  const cz = center.cz;
  const baseY = getBuildingBaseY(state, b);

  let halfX = (fp.width * TILE_SIZE) / 2 - 0.06;
  let halfZ = (fp.depth * TILE_SIZE) / 2 - 0.06;
  let useCustomHalfExtents = false;
  let height = 1.7;

  switch (b.type) {
    case 'belt':
    case 'belt_mk2':
    case 'belt_mk3':
    case 'belt_mk4':
    case 'belt_mk5': {
      const northSouth = b.dir === 0 || b.dir === 2;
      halfX = northSouth ? 0.61 : 1.0;
      halfZ = northSouth ? 1.0 : 0.61;
      height = 0.9;
      break;
    }
    case 'power_pole':
      halfX = 0.56;
      halfZ = 0.48;
      height = 5.0;
      break;
    case 'power_pole_mk2':
      halfX = 0.62;
      halfZ = 0.56;
      height = 6.5;
      break;
    case 'power_pole_mk3':
      halfX = 0.78;
      halfZ = 0.74;
      height = 8.5;
      break;
    case 'solar_panel':
      halfX = 1.94;
      halfZ = 1.56;
      useCustomHalfExtents = true;
      height = 3.5;
      break;
    case 'miner':
      halfX = 2.08;
      halfZ = 2.18;
      useCustomHalfExtents = true;
      height = 6.0;
      break;
    case 'miner_mk2':
      halfX = 2.45;
      halfZ = 2.38;
      useCustomHalfExtents = true;
      height = 8.0;
      break;
    case 'miner_mk3':
      halfX = 2.72;
      halfZ = 2.68;
      useCustomHalfExtents = true;
      height = 10.5;
      break;
    case 'smelter':
      halfX = 1.94;
      halfZ = 2.9;
      useCustomHalfExtents = true;
      height = 5.5;
      break;
    case 'foundry':
      halfX = 3.65;
      halfZ = 3.65;
      useCustomHalfExtents = true;
      height = 7.5;
      break;
    case 'fluid_extractor':
      halfX = 2.48;
      halfZ = 2.52;
      useCustomHalfExtents = true;
      height = 6.5;
      break;
    case 'pipe':
      halfX = 0.52;
      halfZ = 0.52;
      height = 1.32;
      break;
    case 'splitter':
    case 'merger':
      halfX = 0.98;
      halfZ = 0.98;
      height = 2.54;
      break;
    case 'coal_generator':
      halfX = 3.88;
      halfZ = 5.62;
      useCustomHalfExtents = true;
      height = 14.0;
      break;
    case 'fuel_generator':
      halfX = 3.45;
      halfZ = 3.45;
      useCustomHalfExtents = true;
      height = 13.0;
      break;
    case 'fission_reactor':
      halfX = 6.82;
      halfZ = 6.82;
      useCustomHalfExtents = true;
      height = 20.0;
      break;
    case 'refinery':
      halfX = 3.78;
      halfZ = 4.62;
      useCustomHalfExtents = true;
      height = 14.0;
      break;
    case 'packager':
      halfX = 2.92;
      halfZ = 2.88;
      useCustomHalfExtents = true;
      height = 6.05;
      break;
    case 'manufacturer':
      halfX = 5.75;
      halfZ = 5.45;
      useCustomHalfExtents = true;
      height = 10.2;
      break;
    case 'blender':
      halfX = 5.48;
      halfZ = 4.68;
      useCustomHalfExtents = true;
      height = 11.0;
      break;
    case 'well_pressurizer':
      halfX = 2.68;
      halfZ = 2.68;
      useCustomHalfExtents = true;
      height = 11.0;
      break;
    case 'synchrotron':
      halfX = 6.72;
      halfZ = 5.62;
      useCustomHalfExtents = true;
      height = 12.0;
      break;
    case 'transmuter':
      halfX = 3.82;
      halfZ = 4.62;
      useCustomHalfExtents = true;
      height = 11.0;
      break;
    case 'quantum_loom':
      halfX = 7.45;
      halfZ = 5.75;
      useCustomHalfExtents = true;
      height = 15.0;
      break;
    case 'constructor':
      halfX = 2.05;
      halfZ = 2.88;
      useCustomHalfExtents = true;
      height = 5.5;
      break;
    case 'assembler':
      halfX = 3.78;
      halfZ = 3.88;
      useCustomHalfExtents = true;
      height = 7.05;
      break;
    case 'storage':
      halfX = 2.06;
      halfZ = 2.98;
      useCustomHalfExtents = true;
      height = 4.48;
      break;
    case 'biomass_burner':
      halfX = 1.96;
      halfZ = 2.08;
      useCustomHalfExtents = true;
      height = 4.55;
      break;
    case 'drop_drill':
      halfX = 0.72;
      halfZ = 0.72;
      useCustomHalfExtents = true;
      height = 2.05;
      break;
    case 'orbital_uplink':
      halfX = 9.65;
      halfZ = 9.75;
      useCustomHalfExtents = true;
      height = 44.5;
      break;
    case 'sink':
      halfX = 2.78;
      halfZ = 3.0;
      useCustomHalfExtents = true;
      height = 6.5;
      break;
    case 'shell_armory':
      halfX = 2.28;
      halfZ = 1.74;
      useCustomHalfExtents = true;
      height = 4.05;
      break;
    case 'telemetry_lab':
      halfX = 2.65;
      halfZ = 1.98;
      useCustomHalfExtents = true;
      height = 4.65;
      break;
    case 'turret_kinetic':
      halfX = 1.48;
      halfZ = 1.48;
      useCustomHalfExtents = true;
      height = 3.38;
      break;
    case 'turret_rail':
      halfX = 2.35;
      halfZ = 2.35;
      useCustomHalfExtents = true;
      height = 4.25;
      break;
    case 'radar_tower':
      halfX = 2.58;
      halfZ = 2.58;
      useCustomHalfExtents = true;
      height = 13.0;
      break;
    case 'unit_fabricator':
      halfX = 3.6;
      halfZ = 4.4;
      useCustomHalfExtents = true;
      height = 6.2;
      break;
    case 'artillery_battery':
      halfX = 3.55;
      halfZ = 3.55;
      useCustomHalfExtents = true;
      height = 5.4;
      break;
    case 'missile_silo':
      halfX = 4.65;
      halfZ = 4.65;
      useCustomHalfExtents = true;
      height = 1.24;
      break;
    case 'point_defense':
      halfX = 1.65;
      halfZ = 1.65;
      useCustomHalfExtents = true;
      height = 3.8;
      break;
    case 'shield_generator':
      halfX = 3.6;
      halfZ = 3.6;
      useCustomHalfExtents = true;
      height = 11.6;
      break;
    case 'uesc_command_core':
      halfX = 3.65;
      halfZ = 3.65;
      useCustomHalfExtents = true;
      height = 9.5;
      break;
    case 'uesc_power_relay':
      halfX = 1.65;
      halfZ = 1.65;
      useCustomHalfExtents = true;
      height = 5.8;
      break;
    case 'uesc_node_extractor':
      halfX = 2.45;
      halfZ = 2.45;
      useCustomHalfExtents = true;
      height = 6.4;
      break;
  }

  const finalHalfX = isMultiTile && !useCustomHalfExtents ? (fp.width * TILE_SIZE) / 2 - 0.06 : halfX;
  const finalHalfZ = isMultiTile && !useCustomHalfExtents ? (fp.depth * TILE_SIZE) / 2 - 0.06 : halfZ;
  const rotY = isMultiTile ? -b.dir * (Math.PI / 2) : 0;

  return {
    cx,
    cz,
    halfX: finalHalfX,
    halfZ: finalHalfZ,
    rotY,
    minY: baseY,
    maxY: baseY + height,
  };
}

/** Resolves horizontal circle vs oriented 2D box cleanly in the box's local space. */
function pushCircleOutOfOBB(
  px: number,
  pz: number,
  radius: number,
  obb: OBBCollider
): { x: number; z: number } {
  const c = Math.cos(obb.rotY);
  const s = Math.sin(obb.rotY);
  const dx = px - obb.cx;
  const dz = pz - obb.cz;

  // World -> local OBB coordinates
  let lx = dx * c - dz * s;
  let lz = dx * s + dz * c;

  const closestX = Math.max(-obb.halfX, Math.min(lx, obb.halfX));
  const closestZ = Math.max(-obb.halfZ, Math.min(lz, obb.halfZ));
  const ox = lx - closestX;
  const oz = lz - closestZ;
  const distSq = ox * ox + oz * oz;

  if (distSq >= radius * radius) {
    return { x: px, z: pz };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    lx += (ox / dist) * overlap;
    lz += (oz / dist) * overlap;
  } else {
    // Center inside box: eject via nearest face
    const penL = Math.abs(lx + obb.halfX);
    const penR = Math.abs(obb.halfX - lx);
    const penF = Math.abs(lz + obb.halfZ);
    const penB = Math.abs(obb.halfZ - lz);
    const m = Math.min(penL, penR, penF, penB);
    if (m === penL) lx = -obb.halfX - radius;
    else if (m === penR) lx = obb.halfX + radius;
    else if (m === penF) lz = -obb.halfZ - radius;
    else lz = obb.halfZ + radius;
  }

  // Local -> world coordinates
  return {
    x: obb.cx + lx * c + lz * s,
    z: obb.cz - lx * s + lz * c,
  };
}

function isCircleOverOBB(px: number, pz: number, radius: number, obb: OBBCollider): boolean {
  const c = Math.cos(obb.rotY);
  const s = Math.sin(obb.rotY);
  const dx = px - obb.cx;
  const dz = pz - obb.cz;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const closestX = Math.max(-obb.halfX, Math.min(lx, obb.halfX));
  const closestZ = Math.max(-obb.halfZ, Math.min(lz, obb.halfZ));
  const ox = lx - closestX;
  const oz = lz - closestZ;
  return ox * ox + oz * oz < radius * radius;
}

export interface PlayerMotionResult {
  x: number;
  y: number; // eye height (feetY + PLAYER_EYE_HEIGHT)
  z: number;
  velocityY: number;
  onGround: boolean;
}

/** Evaluates the highest walkable non-terrain support surface (foundations, ramps, buildings, stairs, bridges, boulders). */
function computeNonTerrainSupportY(
  px: number,
  pz: number,
  prevFeetY: number,
  feetY: number,
  obbs: readonly OBBCollider[],
  nearbyRamps: readonly StructureEntity[],
  nearbyStairs: readonly WorldStairVolume[],
  cylinders: readonly CylinderCollider[]
): number {
  let structY = -Infinity;

  for (const obb of obbs) {
    if (isCircleOverOBB(px, pz, PLAYER_RADIUS * 0.9, obb)) {
      if (prevFeetY >= obb.maxY - STEP_TOLERANCE && feetY <= obb.maxY + 0.12) {
        structY = Math.max(structY, obb.maxY);
      }
    }
  }

  // Smooth continuous ramp climbing & descending across chained 26.6° Ramps (4m × 2m)
  for (const ramp of nearbyRamps) {
    const { cx: rx, cz: rz } = getStructureWorldCenter(ramp.gx, ramp.gz);
    const margin = STRUCTURE_HALF + PLAYER_RADIUS * 0.55;
    if (Math.abs(px - rx) <= margin && Math.abs(pz - rz) <= margin) {
      const rampY = getRampSurfaceYAtPoint(ramp, px, pz);
      if (prevFeetY >= rampY - 0.65 && feetY <= rampY + 0.45) {
        structY = Math.max(structY, rampY);
      }
    }
  }

  // Smooth continuous walking up & down exterior factory machine staircases (Orbital Uplink, Manufacturer, Fission Reactor)
  for (const st of nearbyStairs) {
    const stairY = sampleWorldStairY(st, px, pz);
    if (stairY !== null && prevFeetY >= stairY - 0.65 && feetY <= stairY + 0.45) {
      structY = Math.max(structY, stairY);
    }
  }

  for (const cyl of cylinders) {
    const distSq = (px - cyl.x) * (px - cyl.x) + (pz - cyl.z) * (pz - cyl.z);
    const standR = cyl.radius + PLAYER_RADIUS * 0.65;
    if (distSq < standR * standR && cyl.maxY < getTerrainHeight(cyl.x, cyl.z) + 4) {
      if (prevFeetY >= cyl.maxY - STEP_TOLERANCE && feetY <= cyl.maxY + 0.12) {
        structY = Math.max(structY, cyl.maxY);
      }
    }
  }

  return structY;
}

/** Resolves horizontal circle push-out against OBBs, sloped ramps, and tree/boulder cylinders. */
function pushOutHorizontalObstacles(
  startX: number,
  startZ: number,
  prevX: number,
  prevZ: number,
  prevFeetY: number,
  feetY: number,
  activeStairTopY: number,
  obbs: readonly OBBCollider[],
  nearbyRamps: readonly StructureEntity[],
  cylinders: readonly CylinderCollider[],
  passes = 2
): { x: number; z: number } {
  let px = startX;
  let pz = startZ;

  for (let pass = 0; pass < passes; pass++) {
    for (const obb of obbs) {
      if (prevFeetY >= obb.maxY - STEP_TOLERANCE && feetY >= obb.maxY - STEP_TOLERANCE) {
        continue;
      }
      if (activeStairTopY > -Infinity && obb.maxY <= activeStairTopY + 0.18 && feetY >= activeStairTopY - 1.35) {
        continue;
      }
      if (feetY >= obb.maxY || feetY + PLAYER_HEIGHT <= obb.minY) continue;
      const pushed = pushCircleOutOfOBB(px, pz, PLAYER_RADIUS, obb);
      px = pushed.x;
      pz = pushed.z;
    }

    for (const ramp of nearbyRamps) {
      const rampMinY = ramp.level * FLOOR_HEIGHT;
      const rampSurfaceY = getRampSurfaceYAtPoint(ramp, px, pz);
      if (prevFeetY >= rampSurfaceY - 0.55) continue;
      if (feetY >= rampSurfaceY || feetY + PLAYER_HEIGHT <= rampMinY) continue;
      const pushed = pushCircleOutOfOBB(px, pz, PLAYER_RADIUS, {
        cx: ramp.gx * TILE_SIZE,
        cz: ramp.gz * TILE_SIZE,
        halfX: TILE_SIZE * 0.5,
        halfZ: TILE_SIZE * 0.5,
        rotY: 0,
        minY: rampMinY,
        maxY: rampMinY + FLOOR_HEIGHT,
      });
      px = pushed.x;
      pz = pushed.z;
    }

    for (const cyl of cylinders) {
      if (prevFeetY >= cyl.maxY - STEP_TOLERANCE && feetY >= cyl.maxY - STEP_TOLERANCE) {
        continue;
      }
      if (feetY >= cyl.maxY || feetY + PLAYER_HEIGHT <= cyl.minY) continue;
      const dx = px - cyl.x;
      const dz = pz - cyl.z;
      const minDist = PLAYER_RADIUS + cyl.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = minDist - dist;
          px += (dx / dist) * overlap;
          pz += (dz / dist) * overlap;
        } else {
          const bdx = prevX - cyl.x || 1;
          const bdz = prevZ - cyl.z;
          const len = Math.hypot(bdx, bdz) || 1;
          px = cyl.x + (bdx / len) * minDist;
          pz = cyl.z + (bdz / len) * minDist;
        }
      }
    }
  }

  return { x: px, z: pz };
}

/**
 * Resolves physical player collisions against:
 * - Rolling Tau Ceti hills (walkable up to 48°, with downhill ground snapping so movement is smooth and jump always works)
 * - Extreme steep terrain cliffs (> 48°: frame-rate independent uphill blocking, contour sliding & gravity slide-off)
 * - Placed factory buildings (exact AABBs, jumpable tops)
 * - Frontier Marathon outposts, stacked crates, hydro pontoons & valley monoliths (exact rotated OBBs)
 * - Standing tree trunks & streamed boulders (smooth cylinder sliding + jumpable boulders)
 */
export function resolvePlayerCollisions(
  state: WorldState,
  prevX: number,
  prevEyeY: number,
  prevZ: number,
  nextX: number,
  nextEyeY: number,
  nextZ: number,
  velocityY: number,
  wasOnGround: boolean,
  dt = 1 / 60
): PlayerMotionResult {
  let px = nextX;
  let pz = nextZ;
  const safeDt = Math.max(0.001, Math.min(0.05, dt));

  const prevFeetY = prevEyeY - PLAYER_EYE_HEIGHT;
  let feetY = nextEyeY - PLAYER_EYE_HEIGHT;

  // Keep player smoothly inside the outer mountain valley boundary
  const distFromOrigin = Math.hypot(px, pz);
  if (distFromOrigin > WORLD_PLAYABLE_RADIUS) {
    const scale = WORLD_PLAYABLE_RADIUS / distFromOrigin;
    px *= scale;
    pz *= scale;
  }

  // 1. Gather nearby OBBs (buildings + enterable POI structures + valley monoliths + salvage props)
  const obbs: OBBCollider[] = [];
  for (const sb of STATIC_OBB_COLLIDERS) {
    // Automatic proximity sliding doors open smoothly when player is within trigger range
    if (sb.isSlidingDoor) {
      const doorDist = Math.hypot(sb.cx - px, sb.cz - pz);
      if (doorDist < POI_DOOR_TRIGGER_RADIUS) continue;
    }
    const maxR = Math.hypot(sb.halfX, sb.halfZ) + 2;
    if (Math.abs(sb.cx - px) <= maxR && Math.abs(sb.cz - pz) <= maxR) {
      obbs.push(sb);
    }
  }
  // 1a. Gather nearby procedural 3D cliff facade & mid-cliff rock shelf OBBs
  collectNearbyChunkCliffOBBs(px, pz, 11.0, obbs);
  const nearbyStairs: WorldStairVolume[] = [];
  for (const b of Object.values(state.buildings)) {
    const fp = BUILDING_FOOTPRINTS[b.type] ?? { width: 1, depth: 1 };
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const maxSpan = Math.max(fp.width, fp.depth) * TILE_SIZE + 3.0;
    if (Math.abs(center.cx - px) <= maxSpan && Math.abs(center.cz - pz) <= maxSpan) {
      const trav = BUILDING_TRAVERSAL[b.type];
      if (trav) {
        const originX = b.gx * TILE_SIZE;
        const originZ = b.gz * TILE_SIZE;
        const rotY = -b.dir * (Math.PI / 2);
        const baseY = getBuildingBaseY(state, b);
        const bKey = tileKey(b.gx, b.gz);
        for (const box of trav.colliders) {
          const wp = localToWorldXZ(originX, originZ, rotY, box.lx, box.lz);
          obbs.push({
            cx: wp.x,
            cz: wp.z,
            halfX: box.halfX,
            halfZ: box.halfZ,
            rotY,
            minY: baseY + box.minY,
            maxY: baseY + box.maxY,
          });
        }
        if (trav.stairs) {
          for (const st of trav.stairs) {
            nearbyStairs.push({
              buildingKey: bKey,
              originX,
              originZ,
              rotY,
              baseY,
              spec: st,
            });
          }
        }
      } else {
        obbs.push(getBuildingCollider(b, state));
      }
    }
  }

  // 1b. Gather nearby architectural structures (4m×4m Foundations, Glass Foundations, Walls, Windows, Doors, Fences & Ramps)
  const nearbyRamps: StructureEntity[] = [];
  for (const s of Object.values(state.structures)) {
    const { cx: sx, cz: sz } = getStructureWorldCenter(s.gx, s.gz);
    if (Math.abs(sx - px) > 6.5 || Math.abs(sz - pz) > 6.5) continue;
    const minY = s.level * FLOOR_HEIGHT;
    if (s.type === 'foundation' || s.type === 'glass_foundation') {
      obbs.push({
        cx: sx,
        cz: sz,
        halfX: STRUCTURE_HALF,
        halfZ: STRUCTURE_HALF,
        rotY: 0,
        minY,
        maxY: minY + FLOOR_HEIGHT,
      });
    } else if (s.type === 'ramp') {
      nearbyRamps.push(s);
    } else if (s.type === 'blast_door' && s.doorOpen) {
      // Raised 4m×4m AR-07 Armored Blast Door: solid left/right armored stanchions leaving a 3.08m walk-through portal!
      const { dx, dz } = dirDelta(s.dir);
      const edgeOffset = STRUCTURE_HALF - 0.24;
      const rotY = -s.dir * (Math.PI / 2);
      const c = Math.cos(rotY);
      const sn = Math.sin(rotY);
      const cxBase = sx + dx * edgeOffset;
      const czBase = sz + dz * edgeOffset;
      for (const sideSign of [-1, 1] as const) {
        const lx = sideSign * 1.77;
        obbs.push({
          cx: cxBase + lx * c,
          cz: czBase - lx * sn,
          halfX: 0.23,
          halfZ: 0.28,
          rotY,
          minY,
          maxY: minY + WALL_HEIGHT,
        });
      }
    } else {
      // Wall, Glass Window Wall, Ramp Wall, Armored Fence, or Closed Blast Door snapped along tile edge `s.dir`
      const { dx, dz } = dirDelta(s.dir);
      const edgeOffset = STRUCTURE_HALF - 0.24;
      obbs.push({
        cx: sx + dx * edgeOffset,
        cz: sz + dz * edgeOffset,
        halfX: STRUCTURE_HALF,
        halfZ: 0.24,
        rotY: -s.dir * (Math.PI / 2),
        minY,
        maxY:
          minY +
          (s.type === 'ramp_wall' ? FLOOR_HEIGHT : s.type === 'armored_fence' ? FENCE_HEIGHT : WALL_HEIGHT),
      });
    }
  }

  // 2. Gather nearby Cylinders (standing trees + mineable stone boulders + outer rim boulders)
  const cylinders: CylinderCollider[] = [];
  for (const f of Object.values(state.flora)) {
    if (f.kind === 'tree') {
      if (Math.abs(f.x - px) <= 3.5 && Math.abs(f.z - pz) <= 3.5) {
        const ty = getTerrainHeight(f.x, f.z);
        cylinders.push({ x: f.x, z: f.z, radius: 0.38, minY: ty, maxY: ty + f.height });
      }
    } else if (f.kind === 'stone') {
      const r = f.height * 0.88;
      if (Math.abs(f.x - px) <= r + 2.2 && Math.abs(f.z - pz) <= r + 2.2) {
        const ty = getTerrainHeight(f.x, f.z);
        cylinders.push({ x: f.x, z: f.z, radius: r, minY: ty, maxY: ty + f.height * 0.72 });
      }
    }
  }

  // Query deterministic chunk boulders for the player's chunk + immediate bordering chunks
  const pcx = Math.floor(px / CHUNK_SIZE);
  const pcz = Math.floor(pz / CHUNK_SIZE);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cMinX = (pcx + dx) * CHUNK_SIZE;
      const cMinZ = (pcz + dz) * CHUNK_SIZE;
      if (px < cMinX - 5 || px > cMinX + CHUNK_SIZE + 5 || pz < cMinZ - 5 || pz > cMinZ + CHUNK_SIZE + 5) {
        continue;
      }
      const boulders = getChunkBoulders(pcx + dx, pcz + dz, state);
      const propHp = state.chunkPropHp;
      for (const b of boulders) {
        if (b.propKey && propHp && propHp[b.propKey] === 0) continue;
        if (Math.abs(b.x - px) <= b.radius + 2 && Math.abs(b.z - pz) <= b.radius + 2) {
          cylinders.push(b);
        }
      }
    }
  }

  // 2b. Steep terrain cliff blocking & smooth contour sliding (frame-rate independent!)
  // Walkable hills up to 48° climb freely; sheer cliffs (> 48°) block uphill walking and slide sideways cleanly.
  // Never interferes when supported by a structure (foundation, ramp, building, stair, bridge, boulder)
  // or when jumping/jetpacking clear above the terrain surface.
  const terrainAtPrev = getTerrainHeight(prevX, prevZ);
  const prevStructY = computeNonTerrainSupportY(
    prevX,
    prevZ,
    prevFeetY,
    prevFeetY,
    obbs,
    nearbyRamps,
    nearbyStairs,
    cylinders
  );
  const nextStructY = computeNonTerrainSupportY(
    px,
    pz,
    prevFeetY,
    feetY,
    obbs,
    nearbyRamps,
    nearbyStairs,
    cylinders
  );
  const onNonTerrainSurface =
    (prevStructY > -Infinity && prevStructY >= terrainAtPrev - 0.15 && prevFeetY >= prevStructY - 0.35) ||
    (nextStructY > -Infinity && nextStructY >= getTerrainHeight(px, pz) - 0.15);

  if (!onNonTerrainSurface) {
    const startSupportY = Math.max(prevFeetY, terrainAtPrev);
    for (let pass = 0; pass < 2; pass++) {
      const mvx = px - prevX;
      const mvz = pz - prevZ;
      const moveDist = Math.hypot(mvx, mvz);
      if (moveDist < 1e-5) break;

      const terrainAtNext = getTerrainHeight(px, pz);
      // Only block when feet are actually contacting/entering the steep terrain (not soaring clear above it)
      if (feetY > terrainAtNext + 0.1) break;

      const nextSlope = sampleTerrainSlope(px, pz);
      const midSlope = sampleTerrainSlope((prevX + px) * 0.5, (prevZ + pz) * 0.5);
      const steepInfo = midSlope.slope > nextSlope.slope ? midSlope : nextSlope;
      const stepSlope = (terrainAtNext - terrainAtPrev) / moveDist;

      if (steepInfo.slope > MAX_WALKABLE_TERRAIN_SLOPE || stepSlope > MAX_WALKABLE_TERRAIN_SLOPE) {
        if (steepInfo.slope > 1e-5) {
          const nx = steepInfo.gradX / steepInfo.slope;
          const nz = steepInfo.gradZ / steepInfo.slope;
          const uphillDot = mvx * nx + mvz * nz;
          if (uphillDot > 0) {
            px -= nx * uphillDot;
            pz -= nz * uphillDot;
          } else {
            break;
          }
        }
      } else {
        break;
      }
    }

    // Anti-wiggle guard for concave cliff corners: never let sideways sliding creep upward on unwalkable cliffs
    const postSlideTerrainY = getTerrainHeight(px, pz);
    const postSlideSlope = sampleTerrainSlope(px, pz);
    if (
      feetY <= postSlideTerrainY + 0.1 &&
      postSlideSlope.slope > MAX_WALKABLE_TERRAIN_SLOPE &&
      postSlideTerrainY > startSupportY + 0.02
    ) {
      px = prevX;
      pz = prevZ;
    }
  }

  // 3. Horizontal collision push-out (2 iterations for silky corner sliding)
  // Pre-check if player is currently climbing/descending a machine exterior staircase so the adjacent
  // deck wall does not block stepping cleanly onto the stair landing.
  let activeStairTopY = -Infinity;
  for (const st of nearbyStairs) {
    const sy = sampleWorldStairY(st, px, pz);
    if (sy !== null && prevFeetY >= sy - 0.65 && feetY <= sy + 0.55) {
      activeStairTopY = Math.max(activeStairTopY, st.baseY + st.spec.topY);
    }
  }

  const pushedHoriz = pushOutHorizontalObstacles(
    px,
    pz,
    prevX,
    prevZ,
    prevFeetY,
    feetY,
    activeStairTopY,
    obbs,
    nearbyRamps,
    cylinders,
    2
  );
  px = pushedHoriz.x;
  pz = pushedHoriz.z;

  // 4. Vertical terrain + machine/crate/boulder top landing + steep cliff gravity slide-off + downhill ground snapping!
  let terrainY = getTerrainHeight(px, pz);
  let structSupportY = computeNonTerrainSupportY(
    px,
    pz,
    prevFeetY,
    feetY,
    obbs,
    nearbyRamps,
    nearbyStairs,
    cylinders
  );
  let supportY = Math.max(terrainY, structSupportY);
  const supportedByRawTerrain = terrainY > structSupportY + 0.01;
  const finalSlope = supportedByRawTerrain ? sampleTerrainSlope(px, pz) : { gradX: 0, gradZ: 0, slope: 0 };
  const onSteepTerrain = supportedByRawTerrain && finalSlope.slope > STEEP_TERRAIN_SLIDE_SLOPE;

  let onGround = false;
  let nextVelY = velocityY;

  if (feetY <= supportY + (onSteepTerrain ? 0.08 : 0)) {
    if (onSteepTerrain) {
      // Unwalkable steep cliff face (> ~49°): deny ground-jumping (onGround = false) and slide smoothly downhill
      // along the 3D incline whenever not actively rising via jump/jetpack thrust!
      if (velocityY <= 0.1 && finalSlope.slope > 1e-5) {
        const nx = finalSlope.gradX / finalSlope.slope;
        const nz = finalSlope.gradZ / finalSlope.slope;
        const steepFactor = Math.min(1, (finalSlope.slope - MAX_WALKABLE_TERRAIN_SLOPE) / 1.8);
        const slideAlongSlopeSpeed = 5.0 + steepFactor * 9.0; // 5 m/s near 49° up to 14 m/s on sheer 80° cliffs
        const cosTheta = 1 / Math.sqrt(1 + finalSlope.slope * finalSlope.slope);
        const slideHoriz = slideAlongSlopeSpeed * cosTheta * safeDt;
        let slideX = px - nx * slideHoriz;
        let slideZ = pz - nz * slideHoriz;

        const slideDist = Math.hypot(slideX, slideZ);
        if (slideDist > WORLD_PLAYABLE_RADIUS) {
          const scale = WORLD_PLAYABLE_RADIUS / slideDist;
          slideX *= scale;
          slideZ *= scale;
        }

        const slidPushed = pushOutHorizontalObstacles(
          slideX,
          slideZ,
          px,
          pz,
          prevFeetY,
          feetY,
          activeStairTopY,
          obbs,
          nearbyRamps,
          cylinders,
          1
        );
        px = slidPushed.x;
        pz = slidPushed.z;

        terrainY = getTerrainHeight(px, pz);
        structSupportY = computeNonTerrainSupportY(
          px,
          pz,
          prevFeetY,
          feetY,
          obbs,
          nearbyRamps,
          nearbyStairs,
          cylinders
        );
        supportY = Math.max(terrainY, structSupportY);
        if (feetY <= supportY + 0.35) {
          feetY = supportY;
        }

        const landedOnWalkable =
          structSupportY >= terrainY - 0.01 || sampleTerrainSlope(px, pz).slope <= MAX_WALKABLE_TERRAIN_SLOPE;
        if (landedOnWalkable && feetY <= supportY + 0.02) {
          feetY = supportY;
          nextVelY = 0;
          onGround = true;
        } else {
          onGround = false;
          // Keep downward velocity smoothly bounded while sliding along rock so short slides don't trigger false fall thuds
          nextVelY = Math.max(velocityY, -3.2);
        }
      } else {
        // Actively lifting off a cliff via jetpack/jump
        feetY = Math.max(feetY, supportY);
        onGround = false;
      }
    } else {
      // Landed cleanly on walkable terrain / machine / foundation / boulder
      feetY = supportY;
      nextVelY = 0;
      onGround = true;
    }
  } else if (
    wasOnGround &&
    velocityY <= 0 &&
    !onSteepTerrain &&
    feetY - supportY <= DOWNHILL_SNAP_MAX
  ) {
    // Smooth downhill ground-snap on walkable slopes (keeps player planted when sprinting downhill, jump always works!)
    feetY = supportY;
    nextVelY = 0;
    onGround = true;
  }

  return {
    x: px,
    y: feetY + PLAYER_EYE_HEIGHT,
    z: pz,
    velocityY: nextVelY,
    onGround,
  };
}

export interface CombatRayHit {
  /** Normalized distance along segment A -> B (`0..1`). */
  t: number;
  x: number;
  y: number;
  z: number;
  kind: 'structure' | 'building' | 'poi' | 'terrain';
  /** Present when `kind === 'structure'`, identifying the exact struck architectural structure key. */
  structureKey?: string;
}

function intersectSegmentOBB(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  obb: OBBCollider,
  padXZ = 0
): number | null {
  const c = Math.cos(obb.rotY);
  const s = Math.sin(obb.rotY);
  const oDx = ax - obb.cx;
  const oDz = az - obb.cz;
  const ox = oDx * c - oDz * s;
  const oz = oDx * s + oDz * c;

  const wdx = bx - ax;
  const wdy = by - ay;
  const wdz = bz - az;
  const dx = wdx * c - wdz * s;
  const dz = wdx * s + wdz * c;

  const hx = obb.halfX + padXZ;
  const hz = obb.halfZ + padXZ;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ox < -hx || ox > hx) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (-hx - ox) * inv;
    let t2 = (hx - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(wdy) < 1e-8) {
    if (ay < obb.minY || ay > obb.maxY) return null;
  } else {
    const inv = 1 / wdy;
    let t1 = (obb.minY - ay) * inv;
    let t2 = (obb.maxY - ay) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < -hz || oz > hz) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (-hz - oz) * inv;
    let t2 = (hz - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

/** Exact segment intersection against a sloped architectural Ramp wedge. */
function intersectSegmentRamp(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  ramp: StructureEntity
): number | null {
  const { cx, cz } = getStructureWorldCenter(ramp.gx, ramp.gz);
  const baseY = ramp.level * FLOOR_HEIGHT;
  const half = STRUCTURE_HALF + 0.02;

  const wdx = bx - ax;
  const wdy = by - ay;
  const wdz = bz - az;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(wdx) < 1e-8) {
    if (ax < cx - half || ax > cx + half) return null;
  } else {
    const inv = 1 / wdx;
    let t1 = (cx - half - ax) * inv;
    let t2 = (cx + half - ax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(wdy) < 1e-8) {
    if (ay < baseY || ay > baseY + FLOOR_HEIGHT) return null;
  } else {
    const inv = 1 / wdy;
    let t1 = (baseY - ay) * inv;
    let t2 = (baseY + FLOOR_HEIGHT - ay) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(wdz) < 1e-8) {
    if (az < cz - half || az > cz + half) return null;
  } else {
    const inv = 1 / wdz;
    let t1 = (cz - half - az) * inv;
    let t2 = (cz + half - az) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Inside the tile AABB, the top ramp surface y = rampSurfaceY(x, z) is linear in t:
  // test f(t) = y(t) - rampSurfaceY(x(t), z(t)) <= 0 over [tMin, tMax].
  const x0 = ax + wdx * tMin;
  const y0 = ay + wdy * tMin;
  const z0 = az + wdz * tMin;
  const f0 = y0 - getRampSurfaceYAtPoint(ramp, x0, z0);
  if (f0 <= 0.02) return tMin;

  const x1 = ax + wdx * tMax;
  const y1 = ay + wdy * tMax;
  const z1 = az + wdz * tMax;
  const f1 = y1 - getRampSurfaceYAtPoint(ramp, x1, z1);
  if (f1 <= 0.02) {
    const denom = f0 - f1;
    if (Math.abs(denom) < 1e-8) return tMin;
    const u = Math.max(0, Math.min(1, f0 / denom));
    return tMin + (tMax - tMin) * u;
  }

  return null;
}

/**
 * Headless 3D line-of-sight & ballistic occlusion check between world points `A` and `B`.
 * Blocks shots & enemy vision against player-built Architectural Blocks (Foundations, Glass Foundations,
 * Walls, Window Walls, Ramps, Ramp Walls), Factory Buildings, Marathon POI Buildings/Walls, and Terrain Hills.
 * Pass `ignoreGlass: true` for visual perception so enemies can see through glass windows without shooting through them.
 */
export function raycastCombatObstacles(
  state: WorldState,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  options?: { ignoreGlass?: boolean; ignoreBuildingId?: string }
): CombatRayHit | null {
  const ignoreGlass = options?.ignoreGlass ?? false;
  const ignoreBuildingId = options?.ignoreBuildingId;
  const segMinX = Math.min(ax, bx) - 1.5;
  const segMaxX = Math.max(ax, bx) + 1.5;
  const segMinZ = Math.min(az, bz) - 1.5;
  const segMaxZ = Math.max(az, bz) + 1.5;
  const segMinY = Math.min(ay, by) - 0.5;
  const segMaxY = Math.max(ay, by) + 0.5;

  let bestT = Infinity;
  let bestKind: CombatRayHit['kind'] | null = null;
  let bestStructureKey: string | undefined;

  const recordHit = (t: number | null, kind: CombatRayHit['kind'], sKey?: string) => {
    if (t !== null && t < bestT) {
      bestT = t;
      bestKind = kind;
      bestStructureKey = kind === 'structure' ? sKey : undefined;
    }
  };

  // 1. Player-built Architectural Structures (4m×4m Foundations, Glass Foundations, Walls, Windows, Ramps, Ramp Walls, Blast Doors, Armored Fences)
  for (const [sKey, s] of Object.entries(state.structures)) {
    if (ignoreGlass && (s.type === 'window_wall' || s.type === 'glass_foundation' || s.type === 'armored_fence')) {
      continue;
    }
    const { cx: sx, cz: sz } = getStructureWorldCenter(s.gx, s.gz);
    if (sx < segMinX - 2.4 || sx > segMaxX + 2.4 || sz < segMinZ - 2.4 || sz > segMaxZ + 2.4) {
      continue;
    }
    const minY = s.level * FLOOR_HEIGHT;
    const maxY =
      minY +
      (s.type === 'wall' || s.type === 'window_wall' || s.type === 'blast_door'
        ? WALL_HEIGHT
        : s.type === 'armored_fence'
          ? FENCE_HEIGHT
          : FLOOR_HEIGHT);
    if (maxY < segMinY || minY > segMaxY) continue;

    if (s.type === 'foundation' || s.type === 'glass_foundation') {
      recordHit(
        intersectSegmentOBB(
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          { cx: sx, cz: sz, halfX: STRUCTURE_HALF, halfZ: STRUCTURE_HALF, rotY: 0, minY, maxY },
          0.02
        ),
        'structure',
        sKey
      );
    } else if (s.type === 'ramp') {
      recordHit(intersectSegmentRamp(ax, ay, az, bx, by, bz, s), 'structure', sKey);
    } else if (s.type === 'blast_door' && s.doorOpen) {
      // Open 4m×4m AR-07 Blast Door: only the armored side stanchions & overhead header block sight/shots; center portal is open!
      const { dx, dz } = dirDelta(s.dir);
      const edgeOffset = STRUCTURE_HALF - 0.24;
      const rotY = -s.dir * (Math.PI / 2);
      const c = Math.cos(rotY);
      const sn = Math.sin(rotY);
      const cxBase = sx + dx * edgeOffset;
      const czBase = sz + dz * edgeOffset;
      for (const sideSign of [-1, 1] as const) {
        const lx = sideSign * 1.77;
        recordHit(
          intersectSegmentOBB(
            ax,
            ay,
            az,
            bx,
            by,
            bz,
            {
              cx: cxBase + lx * c,
              cz: czBase - lx * sn,
              halfX: 0.23,
              halfZ: 0.28,
              rotY,
              minY,
              maxY,
            },
            0.01
          ),
          'structure',
          sKey
        );
      }
      // Overhead lift header housing
      recordHit(
        intersectSegmentOBB(
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          {
            cx: cxBase,
            cz: czBase,
            halfX: STRUCTURE_HALF,
            halfZ: 0.3,
            rotY,
            minY: minY + 3.64,
            maxY: minY + WALL_HEIGHT + 0.12,
          },
          0.01
        ),
        'structure',
        sKey
      );
    } else {
      const { dx, dz } = dirDelta(s.dir);
      const edgeOffset = STRUCTURE_HALF - 0.24;
      recordHit(
        intersectSegmentOBB(
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          {
            cx: sx + dx * edgeOffset,
            cz: sz + dz * edgeOffset,
            halfX: STRUCTURE_HALF,
            halfZ: 0.24,
            rotY: -s.dir * (Math.PI / 2),
            minY,
            maxY,
          },
          0.02
        ),
        'structure',
        sKey
      );
    }
  }

  // 2. Player-built Factory Buildings (Storage Crates, Smelters, Constructors, Burners, etc.)
  for (const b of Object.values(state.buildings)) {
    if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
    const fp = BUILDING_FOOTPRINTS[b.type] ?? { width: 1, depth: 1 };
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const maxSpan = Math.max(fp.width, fp.depth) * TILE_SIZE * 0.65 + 1.2;
    if (
      center.cx + maxSpan < segMinX ||
      center.cx - maxSpan > segMaxX ||
      center.cz + maxSpan < segMinZ ||
      center.cz - maxSpan > segMaxZ
    ) {
      continue;
    }
    const trav = BUILDING_TRAVERSAL[b.type];
    if (trav) {
      const originX = b.gx * TILE_SIZE;
      const originZ = b.gz * TILE_SIZE;
      const rotY = -b.dir * (Math.PI / 2);
      const baseY = getBuildingBaseY(state, b);
      for (const box of trav.colliders) {
        const wp = localToWorldXZ(originX, originZ, rotY, box.lx, box.lz);
        recordHit(
          intersectSegmentOBB(ax, ay, az, bx, by, bz, {
            cx: wp.x,
            cz: wp.z,
            halfX: box.halfX,
            halfZ: box.halfZ,
            rotY,
            minY: baseY + box.minY,
            maxY: baseY + box.maxY,
          }),
          'building'
        );
      }
    } else {
      recordHit(intersectSegmentOBB(ax, ay, az, bx, by, bz, getBuildingCollider(b, state)), 'building');
    }
  }

  // 3. Static Marathon POI Buildings & World Obstacles
  const players = Object.values(state.players);
  for (const sb of STATIC_OBB_COLLIDERS) {
    const r = Math.hypot(sb.halfX, sb.halfZ);
    if (sb.cx + r < segMinX || sb.cx - r > segMaxX || sb.cz + r < segMinZ || sb.cz - r > segMaxZ) {
      continue;
    }
    if (sb.maxY < segMinY || sb.minY > segMaxY) continue;
    if (sb.isSlidingDoor) {
      let doorOpen = false;
      for (const p of players) {
        if (Math.hypot(sb.cx - p.x, sb.cz - p.z) < POI_DOOR_TRIGGER_RADIUS) {
          doorOpen = true;
          break;
        }
      }
      if (doorOpen) continue;
    }
    recordHit(intersectSegmentOBB(ax, ay, az, bx, by, bz, sb), 'poi');
  }

  // 3b. Procedural 3D cliff rock facades & mid-cliff rock ledges along the segment AABB
  const minCx = Math.floor((segMinX - 8) / CHUNK_SIZE);
  const maxCx = Math.floor((segMaxX + 8) / CHUNK_SIZE);
  const minCz = Math.floor((segMinZ - 8) / CHUNK_SIZE);
  const maxCz = Math.floor((segMaxZ + 8) / CHUNK_SIZE);
  if ((maxCx - minCx + 1) * (maxCz - minCz + 1) <= 64) {
    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const cliffOBBs = getChunkCliffOBBs(cx, cz);
        for (const co of cliffOBBs) {
          const r = Math.hypot(co.halfX, co.halfZ);
          if (co.cx + r < segMinX || co.cx - r > segMaxX || co.cz + r < segMinZ || co.cz - r > segMaxZ) {
            continue;
          }
          if (co.maxY < segMinY || co.minY > segMaxY) continue;
          recordHit(intersectSegmentOBB(ax, ay, az, bx, by, bz, co), 'terrain');
        }
      }
    }
  }

  // 4. Natural Terrain Hills (sample along segment up to current closest obstacle hit)
  const segLen = Math.hypot(bx - ax, by - ay, bz - az);
  if (segLen > 1.2) {
    const maxSampleT = Math.min(1, bestT);
    const steps = Math.max(2, Math.ceil((segLen * maxSampleT) / 0.85));
    for (let i = 1; i < steps; i++) {
      const t = (i / steps) * maxSampleT;
      if (t * segLen < 0.45 || (1 - t) * segLen < 0.45) continue;
      const sx = ax + (bx - ax) * t;
      const sy = ay + (by - ay) * t;
      const sz = az + (bz - az) * t;
      if (getTerrainHeight(sx, sz) > sy + 0.12) {
        recordHit(t, 'terrain');
        break;
      }
    }
  }

  if (bestKind === null || !Number.isFinite(bestT)) return null;
  return {
    t: bestT,
    x: ax + (bx - ax) * bestT,
    y: ay + (by - ay) * bestT,
    z: az + (bz - az) * bestT,
    kind: bestKind,
    structureKey: bestStructureKey,
  };
}

/**
 * Resolves enemy horizontal movement against player-built Architectural Structures, Factory Buildings,
 * and Marathon POI obstacles so AI combatants slide along walls instead of walking through builds.
 */
export function resolveEnemyMovement(
  state: WorldState,
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  feetY: number,
  radius = 0.48,
  height = 1.8
): { x: number; y: number; z: number } {
  let px = nextX;
  let pz = nextZ;

  const obbs: OBBCollider[] = [];
  const nearbyRamps: StructureEntity[] = [];

  for (const s of Object.values(state.structures)) {
    const { cx: sx, cz: sz } = getStructureWorldCenter(s.gx, s.gz);
    if (Math.abs(sx - px) > 5.8 || Math.abs(sz - pz) > 5.8) continue;
    const minY = s.level * FLOOR_HEIGHT;
    if (s.type === 'foundation' || s.type === 'glass_foundation') {
      obbs.push({
        cx: sx,
        cz: sz,
        halfX: STRUCTURE_HALF,
        halfZ: STRUCTURE_HALF,
        rotY: 0,
        minY,
        maxY: minY + FLOOR_HEIGHT,
      });
    } else if (s.type === 'ramp') {
      nearbyRamps.push(s);
    } else if (s.type === 'blast_door' && s.doorOpen) {
      const { dx, dz } = dirDelta(s.dir);
      const edgeOffset = STRUCTURE_HALF - 0.24;
      const rotY = -s.dir * (Math.PI / 2);
      const c = Math.cos(rotY);
      const sn = Math.sin(rotY);
      const cxBase = sx + dx * edgeOffset;
      const czBase = sz + dz * edgeOffset;
      for (const sideSign of [-1, 1] as const) {
        const lx = sideSign * 1.77;
        obbs.push({
          cx: cxBase + lx * c,
          cz: czBase - lx * sn,
          halfX: 0.23,
          halfZ: 0.28,
          rotY,
          minY,
          maxY: minY + WALL_HEIGHT,
        });
      }
    } else {
      const { dx, dz } = dirDelta(s.dir);
      const edgeOffset = STRUCTURE_HALF - 0.24;
      obbs.push({
        cx: sx + dx * edgeOffset,
        cz: sz + dz * edgeOffset,
        halfX: STRUCTURE_HALF,
        halfZ: 0.24,
        rotY: -s.dir * (Math.PI / 2),
        minY,
        maxY:
          minY +
          (s.type === 'ramp_wall' ? FLOOR_HEIGHT : s.type === 'armored_fence' ? FENCE_HEIGHT : WALL_HEIGHT),
      });
    }
  }

  for (const b of Object.values(state.buildings)) {
    const fp = BUILDING_FOOTPRINTS[b.type] ?? { width: 1, depth: 1 };
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const maxSpan = Math.max(fp.width, fp.depth) * TILE_SIZE + 2.2;
    if (Math.abs(center.cx - px) <= maxSpan && Math.abs(center.cz - pz) <= maxSpan) {
      const trav = BUILDING_TRAVERSAL[b.type];
      if (trav) {
        const originX = b.gx * TILE_SIZE;
        const originZ = b.gz * TILE_SIZE;
        const rotY = -b.dir * (Math.PI / 2);
        const baseY = getBuildingBaseY(state, b);
        for (const box of trav.colliders) {
          const wp = localToWorldXZ(originX, originZ, rotY, box.lx, box.lz);
          obbs.push({
            cx: wp.x,
            cz: wp.z,
            halfX: box.halfX,
            halfZ: box.halfZ,
            rotY,
            minY: baseY + box.minY,
            maxY: baseY + box.maxY,
          });
        }
      } else {
        obbs.push(getBuildingCollider(b, state));
      }
    }
  }

  for (const sb of STATIC_OBB_COLLIDERS) {
    if (sb.isSlidingDoor) continue;
    const maxR = Math.hypot(sb.halfX, sb.halfZ) + 1.8;
    if (Math.abs(sb.cx - px) <= maxR && Math.abs(sb.cz - pz) <= maxR) {
      obbs.push(sb);
    }
  }
  collectNearbyChunkCliffOBBs(px, pz, 11.0, obbs);

  // Anti-tunneling guard for thin architectural walls: if direct step crosses a solid OBB,
  // clamp back to the pre-crossing side before smooth push-out so fast enemies never jump through thin walls!
  const midY = feetY + Math.min(0.65, height * 0.5);
  let earliestBlockT = Infinity;
  for (const obb of obbs) {
    if (feetY >= obb.maxY - 0.55 || feetY + height <= obb.minY) continue;
    const hitT = intersectSegmentOBB(prevX, midY, prevZ, px, midY, pz, obb, 0.02);
    if (hitT !== null && hitT < earliestBlockT) {
      earliestBlockT = hitT;
    }
  }
  if (Number.isFinite(earliestBlockT)) {
    const safeT = Math.max(0, earliestBlockT - 0.05);
    px = prevX + (px - prevX) * safeT;
    pz = prevZ + (pz - prevZ) * safeT;
  }

  for (let pass = 0; pass < 2; pass++) {
    for (const obb of obbs) {
      if (feetY >= obb.maxY - 0.55 || feetY + height <= obb.minY) continue;
      const pushed = pushCircleOutOfOBB(px, pz, radius, obb);
      px = pushed.x;
      pz = pushed.z;
    }
  }

  // Keep enemy grounded on terrain or walkable foundation/ramp surfaces within gentle step height
  let supportY = getTerrainHeight(px, pz);
  for (const obb of obbs) {
    if (isCircleOverOBB(px, pz, radius * 0.85, obb) && feetY >= obb.maxY - 0.55 && obb.maxY <= feetY + 0.6) {
      supportY = Math.max(supportY, obb.maxY);
    }
  }
  for (const ramp of nearbyRamps) {
    const { cx: rx, cz: rz } = getStructureWorldCenter(ramp.gx, ramp.gz);
    if (Math.abs(px - rx) <= STRUCTURE_HALF + 0.25 && Math.abs(pz - rz) <= STRUCTURE_HALF + 0.25) {
      const rampY = getRampSurfaceYAtPoint(ramp, px, pz);
      if (feetY >= rampY - 0.65 && rampY <= feetY + 0.65) {
        supportY = Math.max(supportY, rampY);
      }
    }
  }

  // Safety guard: never teleport wildly if wedged between two blocks
  if (!Number.isFinite(px) || !Number.isFinite(pz) || Math.hypot(px - prevX, pz - prevZ) > 3.5) {
    return { x: prevX, y: feetY, z: prevZ };
  }

  return { x: px, y: supportY, z: pz };
}
