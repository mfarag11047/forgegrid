import * as THREE from 'three';
import { getPoiDoorWorldPos, POI_DOOR_TRIGGER_RADIUS, POI_ROOF_Y } from '../shared/poiLayout';
import { ChunkPropKind, chunkPropKey, TILE_SIZE, ToxicSpireFogState } from '../shared/types';
import { createToxicSpireMesh, type ToxicSpireRig } from './toxicSpireMesh';
import { applyToxicSpireLiveState } from './toxicSpireAnim';
import { createFungalFanFernMesh } from './fungalFanFernMesh';
import { createScarletShelfCanopyMesh } from './scarletShelfCanopyMesh';
import { createVeiledBellCapMesh } from './veiledBellCapMesh';
import {
  createBleedingChaliceCupsMesh,
  createCrimsonToadstoolColonyMesh,
  createScarletCoralAntlerMesh,
  createStarVentPuffballsMesh,
} from './fungalMicroFloraMesh';
import {
  DRN_BUILDINGS,
  DRN_CATWALK_DECKS,
  DRN_COMPLEX_X,
  DRN_COMPLEX_Z,
  DRN_STAIR_FLIGHTS,
  DRN_TEAL_PONTOONS,
  DrnBuildingDef,
  DrnCatwalkDeckDef,
  DrnStairFlightDef,
} from '../shared/uescDrnComplex';
import {
  SPIRE_ANNEX_BUILDINGS,
  SPIRE_COMPLEX_X,
  SPIRE_COMPLEX_Z,
  SPIRE_CORRIDOR_WALLS,
  SpireAnnexBuildingDef,
  SpireWallSegmentDef,
} from '../shared/uescSpireComplex';
import {
  BLUE_CRATER_CENTER_X,
  BLUE_CRATER_CENTER_Z,
  BLUE_CRATER_SHOAL_OFFSET_X,
  BLUE_CRATER_SHOAL_OFFSET_Z,
  BLUE_CRATER_WATER_Y,
  CHUNK_SIZE,
  CLIFF_BRIDGES,
  CLIFF_MONOLITHS,
  CLIFF_WATERFALLS,
  CliffMonolithDef,
  getCliffBridgeEndSteps,
  COAST_SEA_STACKS,
  COAST_WATERFALL_ARCH,
  computeToxicSpireFogRadius,
  CORAL_COAST_CENTER_X,
  CORAL_COAST_CENTER_Z,
  CORAL_COAST_WATER_Y,
  getCoastSpireRimMask,
  SPIRE_COAST_ARCHES,
  SPIRE_COAST_PILLARS,
  SPIRE_COAST_RIBS,
  SPIRE_COAST_RIM_CENTER_X,
  SPIRE_COAST_RIM_CENTER_Z,
  CRATER_CORAL_MONOLITHS,
  CRATER_SHALE_PLATFORMS,
  createEmptyBiomeWeights,
  createSeededRandom,
  DESERT_MESA_ARCHES,
  DESERT_ROCK_OUTCROPS,
  DUNE_DESERT_CENTER_X,
  DUNE_DESERT_CENTER_Z,
  DUNE_FOREST_OUTCROPS,
  FUNGAL_BASALT_OUTCROPS,
  FUNGAL_HERO_GROVES,
  generateChunkContent,
  getBiomeAt,
  getBiomeWeights,
  getBiomeWeightsInto,
  getBlueCraterLakeRadius,
  getChunkPropMaxHp,
  getDesertRockPlateMask,
  getDuneInlandFactor,
  getDuneSandWashMask,
  getFungalCanyonFloorMask,
  getFungalCanyonRockMask,
  getFungalWetTrailMask,
  getLakeForestAxisX,
  getLakeForestHalfWidth,
  getRockyRiverHalfWidthAt,
  getRockyRiverInfo,
  getRockyRiverWaterYAt,
  getTerrainHeight,
  getRedRiverInfo,
  isChunkBoulderMineable,
  isDeepStillMarshPool,
  LAKE_ARCH_RIBS,
  LAKE_CLIFF_PILLARS,
  LAKE_FOREST_CENTER_Z,
  LAKE_FOREST_LAKE_HALF_LEN,
  LAKE_FOREST_WATER_Y,
  LAKE_FOREST_WATERFALLS,
  MARSH_POOLS,
  NaturalLandmarkDef,
  OutpostDef,
  RED_BIOME_OUTCROPS,
  RED_FOREST_CENTER_X,
  RED_FOREST_CENTER_Z,
  RED_FOREST_RIVER_POINTS,
  RED_RIVER_WATER_Y,
  ROCKY_DESERT_CENTER_X,
  ROCKY_DESERT_CENTER_Z,
  ROCKY_DESERT_OUTCROPS,
  ROCKY_DESERT_RIVERS,
  SPIRE_CLIFFS_CENTER_X,
  SPIRE_CLIFFS_CENTER_Z,
  TITAN_COLOSSUS_TREES,
  TITAN_FOREST_CENTER_X,
  TITAN_FOREST_CENTER_Z,
  TitanColossusTreeDef,
  ToxicSpireDef,
  UESC_BASE_CENTER_X,
  UESC_BASE_CENTER_Z,
  UESC_BROKEN_RAMPS,
  UESC_CONCRETE_POLYGON,
  UESC_STRUCTURES,
  UescBrokenRampDef,
  UescCargoLiftPoleDef,
  UescContainerColor,
  UescContainerDef,
  UescPerimeterWallDef,
  UescSmokeFlareDef,
  UescStructureDef,
  WORLD_PLAYABLE_RADIUS,
  WorldStructureDef,
} from '../shared/worldGen';
import {
  PINWHEEL_ARM_BOTTOM_Y,
  PINWHEEL_ARM_HEIGHT,
  PINWHEEL_ARM_TOP_Y,
  PINWHEEL_ARMS,
  PINWHEEL_CENTER_X,
  PINWHEEL_CENTER_Z,
  PINWHEEL_PEDESTAL_RADIUS,
  PINWHEEL_PYLONS,
} from '../shared/uescPinwheel';
import {
  createCliffRockBumpTexture,
  createCliffRockTexture,
  createHazardChevronTexture,
  createMarathonDeckTexture,
  createMarathonPanelTexture,
  createNaturalTerrainTexture,
  createPinwheelArmSideTexture,
  createPinwheelArmUndersideTexture,
  createPinwheelHubFasciaTexture,
  createPinwheelPylonTexture,
  createSolarCellTexture,
  MARATHON_PALETTE,
} from './marathonStyle';
import {
  generateTerrainChunkCliffPlacements,
  STATIC_MONOLITH_LEDGES,
  STATIC_WATERFALL_GORGE_ROCKS,
} from '../shared/cliffCladding';
import {
  CliffFoliageTemplates,
  createCliffFacadeTemplates,
  createCliffFoliageTemplates,
  createMidCliffLedgeTemplates,
  createSculptedMonolithPillarGeo,
  MidCliffLedgeTemplate,
} from './cliffGeometry';

const LOAD_RADIUS_CHUNKS = 5; // ~160-180m around player across doubled map
const DETAIL_LOD_DIST = 104;  // grass, ferns, lily pads & fine understory props visible <= 104m
const MACRO_LOD_DIST = 195;   // forest canopies, spires, titan trees, outposts & lagoons visible <= 195m
const UNLOAD_DIST = 215;      // prop chunks beyond 215m are disposed from GPU memory
const MAX_CHUNKS_PER_FRAME = 2; // frame-budgeted streaming to prevent frame hitches

// Seamless Chunk-Streamed Terrain Mesh constants (scales effortlessly to 1.5 km+ worlds with zero seams!)
const TERRAIN_SEGMENTS = 12;          // 2.67m vertex spacing (sharper than old 3.43m monolithic terrain!)
const TERRAIN_LOAD_RADIUS_CHUNKS = 9; // ~288m horizon coverage (well beyond exponential fog curtain)
const TERRAIN_SYNC_RADIUS = 104;      // 360° immediate synchronous load radius -> zero ground holes near player
const TERRAIN_LOAD_DIST = 290;
const TERRAIN_UNLOAD_DIST = 325;
const MAX_TERRAIN_CHUNKS_PER_FRAME = 6; // smooth frame-budgeted streaming during fast jetpack/zipline travel

/** Merges multiple primitive BufferGeometries into a single GPU-instantiable BufferGeometry (1 draw call!). */
function mergeStaticGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  let totalVerts = 0;
  for (const p of parts) totalVerts += p.attributes.position.count;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const p of parts) {
    const pos = p.attributes.position as THREE.BufferAttribute;
    const norm = p.attributes.normal as THREE.BufferAttribute;
    positions.set(pos.array as Float32Array, offset);
    normals.set(norm.array as Float32Array, offset);
    offset += pos.count * 3;
    p.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

/** Merges BufferGeometries while preserving position, normal, and UV attributes (for textured instanced flora). */
function mergeStaticGeosWithUv(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  let totalVerts = 0;
  for (const p of parts) totalVerts += p.attributes.position.count;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  let vOff = 0;
  for (const p of parts) {
    const pos = p.attributes.position as THREE.BufferAttribute;
    const norm = p.attributes.normal as THREE.BufferAttribute;
    const uv = p.attributes.uv as THREE.BufferAttribute | undefined;
    positions.set(pos.array as Float32Array, vOff * 3);
    normals.set(norm.array as Float32Array, vOff * 3);
    if (uv) {
      uvs.set(uv.array as Float32Array, vOff * 2);
    }
    vOff += pos.count;
    p.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

interface BakedInstancedTemplatePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
}

interface BakedInstancedTemplate {
  parts: BakedInstancedTemplatePart[];
}

/**
 * Bakes any static hierarchical `THREE.Group` (including multi-material BufferGeometries, UVs, and
 * vertex colors) into a minimal set of material-bucketed static `BufferGeometry` parts ready for
 * blazing-fast per-chunk GPU `InstancedMesh` rendering!
 *
 * Automatically merges untextured opaque `MeshStandardMaterial`s into shared vertex-colored
 * materials (preserving exact linear RGB colors) to cut per-chunk draw calls by ~50–60%.
 */
function bakeGroupToInstancedTemplate(
  root: THREE.Object3D,
  sharedOpaqueMats?: Map<string, THREE.MeshStandardMaterial>
): BakedInstancedTemplate {
  root.updateMatrixWorld(true);
  const opaqueCache = sharedOpaqueMats ?? new Map<string, THREE.MeshStandardMaterial>();

  const extractGroupNonIndexed = (
    src: THREE.BufferGeometry,
    start: number,
    count: number
  ): THREE.BufferGeometry => {
    const idxAttr = src.index;
    const posAttr = src.attributes.position as THREE.BufferAttribute;
    const normAttr = src.attributes.normal as THREE.BufferAttribute | undefined;
    const uvAttr = src.attributes.uv as THREE.BufferAttribute | undefined;
    const colAttr = src.attributes.color as THREE.BufferAttribute | undefined;
    const pos = new Float32Array(count * 3);
    const norm = normAttr ? new Float32Array(count * 3) : null;
    const uv = uvAttr ? new Float32Array(count * 2) : null;
    const col = colAttr ? new Float32Array(count * 3) : null;
    for (let k = 0; k < count; k++) {
      const vi = idxAttr ? idxAttr.getX(start + k) : start + k;
      pos[k * 3] = posAttr.getX(vi);
      pos[k * 3 + 1] = posAttr.getY(vi);
      pos[k * 3 + 2] = posAttr.getZ(vi);
      if (norm && normAttr) {
        norm[k * 3] = normAttr.getX(vi);
        norm[k * 3 + 1] = normAttr.getY(vi);
        norm[k * 3 + 2] = normAttr.getZ(vi);
      }
      if (uv && uvAttr) {
        uv[k * 2] = uvAttr.getX(vi);
        uv[k * 2 + 1] = uvAttr.getY(vi);
      }
      if (col && colAttr) {
        col[k * 3] = colAttr.getX(vi);
        col[k * 3 + 1] = colAttr.getY(vi);
        col[k * 3 + 2] = colAttr.getZ(vi);
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (norm) out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!norm) out.computeVertexNormals();
    return out;
  };

  const bakeColorIntoGeometry = (
    g: THREE.BufferGeometry,
    color: THREE.Color,
    useExistingVertexColors: boolean
  ): void => {
    const cnt = g.attributes.position.count;
    const existing = useExistingVertexColors
      ? (g.attributes.color as THREE.BufferAttribute | undefined)
      : undefined;
    const arr = new Float32Array(cnt * 3);
    const cr = color.r;
    const cg = color.g;
    const cb = color.b;
    if (existing) {
      for (let i = 0; i < cnt; i++) {
        arr[i * 3] = existing.getX(i) * cr;
        arr[i * 3 + 1] = existing.getY(i) * cg;
        arr[i * 3 + 2] = existing.getZ(i) * cb;
      }
    } else {
      for (let i = 0; i < cnt; i++) {
        arr[i * 3] = cr;
        arr[i * 3 + 1] = cg;
        arr[i * 3 + 2] = cb;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  };

  const resolveBucketMaterial = (mat: THREE.Material, g: THREE.BufferGeometry): THREE.Material => {
    const std = mat as THREE.MeshStandardMaterial;
    const isUntexturedOpaque =
      std.isMeshStandardMaterial &&
      !std.map &&
      !std.alphaMap &&
      !std.emissiveMap &&
      !std.normalMap &&
      !std.roughnessMap &&
      !std.bumpMap &&
      !std.transparent &&
      (!std.alphaTest || std.alphaTest <= 0);
    if (!isUntexturedOpaque) return mat;

    const emSum = (std.emissive.r + std.emissive.g + std.emissive.b) * std.emissiveIntensity;
    if (emSum <= 0.04) {
      const key = `opaque_flat_${std.side}`;
      let shared = opaqueCache.get(key);
      if (!shared) {
        shared = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          vertexColors: true,
          roughness: 0.72,
          metalness: 0.04,
          side: std.side,
        });
        opaqueCache.set(key, shared);
      }
      bakeColorIntoGeometry(g, std.color, Boolean(std.vertexColors));
      return shared;
    }
    if (emSum <= 0.35 && std.emissive.r >= std.emissive.g && std.emissive.r >= std.emissive.b) {
      const key = `opaque_em_crimson_${std.side}`;
      let shared = opaqueCache.get(key);
      if (!shared) {
        shared = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          vertexColors: true,
          emissive: new THREE.Color('#5a0c1c'),
          emissiveIntensity: 0.22,
          roughness: 0.32,
          metalness: 0.05,
          side: std.side,
        });
        opaqueCache.set(key, shared);
      }
      bakeColorIntoGeometry(g, std.color, Boolean(std.vertexColors));
      return shared;
    }
    return mat;
  };

  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const sourceGeos = new Set<THREE.BufferGeometry>();

  const pushToBucket = (mat: THREE.Material, g: THREE.BufferGeometry) => {
    const bucketMat = resolveBucketMaterial(mat, g);
    let list = buckets.get(bucketMat);
    if (!list) {
      list = [];
      buckets.set(bucketMat, list);
    }
    list.push(g);
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
    const srcGeo = mesh.geometry;
    sourceGeos.add(srcGeo);

    if (Array.isArray(mesh.material) && srcGeo.groups.length > 0) {
      for (const grp of srcGeo.groups) {
        const mat = mesh.material[grp.materialIndex ?? 0];
        if (!mat || grp.count <= 0) continue;
        const sub = extractGroupNonIndexed(srcGeo, grp.start, grp.count);
        sub.applyMatrix4(mesh.matrixWorld);
        pushToBucket(mat, sub);
      }
    } else {
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (!mat) return;
      const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(mesh.matrixWorld);
      pushToBucket(mat, g);
    }
  });

  const parts: BakedInstancedTemplatePart[] = [];
  for (const [material, geos] of buckets) {
    let totalVerts = 0;
    let hasUv = false;
    let hasColor = Boolean((material as THREE.MeshStandardMaterial).vertexColors);
    for (const g of geos) {
      totalVerts += g.attributes.position.count;
      if (g.attributes.uv) hasUv = true;
      if (g.attributes.color) hasColor = true;
    }
    if (totalVerts === 0) continue;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
    const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
    let vOff = 0;
    for (const g of geos) {
      const posAttr = g.attributes.position as THREE.BufferAttribute;
      const normAttr = g.attributes.normal as THREE.BufferAttribute;
      const uvAttr = g.attributes.uv as THREE.BufferAttribute | undefined;
      const colAttr = g.attributes.color as THREE.BufferAttribute | undefined;
      const cnt = posAttr.count;
      positions.set(posAttr.array as Float32Array, vOff * 3);
      normals.set(normAttr.array as Float32Array, vOff * 3);
      if (uvs && uvAttr) {
        uvs.set(uvAttr.array as Float32Array, vOff * 2);
      }
      if (colors) {
        if (colAttr) {
          colors.set(colAttr.array as Float32Array, vOff * 3);
        } else {
          colors.fill(1, vOff * 3, (vOff + cnt) * 3);
        }
      }
      vOff += cnt;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.computeBoundingSphere();

    const stdMat = material as THREE.MeshStandardMaterial;
    parts.push({
      geometry: merged,
      material,
      castShadow: !stdMat.transparent && (!stdMat.alphaTest || stdMat.alphaTest <= 0),
    });
  }

  for (const g of sourceGeos) g.dispose();
  return { parts };
}

/** Builds a curved, fluted tubular fungal stalk with jagged flared tulip-crown prongs & glowing spore tips. */
function appendCurvedFungalStalk(
  stalkOut: THREE.BufferGeometry[],
  tipOut: THREE.BufferGeometry[],
  opts: {
    baseX: number;
    baseZ: number;
    height: number;
    baseR: number;
    midR: number;
    neckR: number;
    leanX: number;
    leanZ: number;
    bendX: number;
    bendZ: number;
    prongCount: number;
    prongScaleH: number;
    prongScaleR: number;
    seed: number;
  }
): void {
  const rand = createSeededRandom(opts.seed);
  const rings = 8;
  const segs = 8;
  const ringPts: Array<{ cx: number; cy: number; cz: number; r: number; v: number }> = [];

  for (let ir = 0; ir <= rings; ir++) {
    const t = ir / rings;
    // Graceful S-curve lean + subtle organic sway
    const curve = t * t * (1.25 - 0.25 * t);
    const sBend = Math.sin(t * Math.PI) * 0.55;
    const cx = opts.baseX + opts.leanX * curve + opts.bendX * sBend;
    const cz = opts.baseZ + opts.leanZ * curve + opts.bendZ * sBend;
    const cy = t * opts.height * 0.84;

    // Flared root skirt -> slender organic waist -> flared fleshy chalice neck
    let r: number;
    if (t < 0.22) {
      const u = t / 0.22;
      r = opts.baseR * (1.42 - 0.42 * u * u);
    } else if (t < 0.65) {
      const u = (t - 0.22) / 0.43;
      r = opts.baseR + (opts.midR - opts.baseR) * Math.sin(u * Math.PI * 0.5);
    } else {
      const u = (t - 0.65) / 0.35;
      r = opts.midR + (opts.neckR - opts.midR) * (u * u);
    }
    ringPts.push({ cx, cy, cz, r, v: t * 0.78 });
  }

  // Build fluted tubular shaft BufferGeometry with explicit position + uv
  const posArr: number[] = [];
  const uvArr: number[] = [];
  const flutePhase = rand() * Math.PI * 2;
  const getRingVert = (ir: number, is: number): [number, number, number, number, number] => {
    const rp = ringPts[ir];
    const ang = (is / segs) * Math.PI * 2;
    const flute = 1 + 0.11 * Math.cos(ang * 4 + flutePhase + ir * 0.14);
    const rr = rp.r * flute;
    return [rp.cx + Math.cos(ang) * rr, rp.cy, rp.cz + Math.sin(ang) * rr, is / segs, rp.v];
  };

  for (let ir = 0; ir < rings; ir++) {
    for (let is = 0; is < segs; is++) {
      const p00 = getRingVert(ir, is);
      const p10 = getRingVert(ir, is + 1);
      const p01 = getRingVert(ir + 1, is);
      const p11 = getRingVert(ir + 1, is + 1);
      // Outward-facing CCW triangles
      posArr.push(
        p00[0], p00[1], p00[2],
        p01[0], p01[1], p01[2],
        p10[0], p10[1], p10[2],
        p10[0], p10[1], p10[2],
        p01[0], p01[1], p01[2],
        p11[0], p11[1], p11[2]
      );
      uvArr.push(
        p00[3], p00[4],
        p01[3], p01[4],
        p10[3], p10[4],
        p10[3], p10[4],
        p01[3], p01[4],
        p11[3], p11[4]
      );
    }
  }
  const shaftGeo = new THREE.BufferGeometry();
  shaftGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  shaftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  shaftGeo.computeVertexNormals();
  stalkOut.push(shaftGeo);

  // Flared jagged crimson tulip-crown petal prongs & luminous pale-pink spore tips!
  const top = ringPts[rings];
  const prev = ringPts[rings - 1];
  const dirX = top.cx - prev.cx;
  const dirY = Math.max(0.001, top.cy - prev.cy);
  const dirZ = top.cz - prev.cz;
  const dirLen = Math.hypot(dirX, dirY, dirZ);
  const upX = dirX / dirLen;
  const upZ = dirZ / dirLen;

  const setConeUvBand = (geo: THREE.BufferGeometry, vMin: number, vMax: number) => {
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, vMin + uvAttr.getY(i) * (vMax - vMin));
    }
  };

  for (let p = 0; p < opts.prongCount; p++) {
    const ang = (p / opts.prongCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const pLen = opts.prongScaleH * (0.82 + rand() * 0.44);
    const pRad = opts.prongScaleR * (0.85 + rand() * 0.3);
    const flareTilt = 0.28 + rand() * 0.28;

    const prong = new THREE.ConeGeometry(pRad, pLen, 4);
    prong.scale(1.15, 1.0, 0.48);
    setConeUvBand(prong, 0.76, 1.0);
    prong.translate(0, pLen * 0.46, 0);
    prong.rotateZ(flareTilt);
    prong.rotateY(ang);
    const rimR = top.r * 0.72;
    const px = top.cx + Math.cos(ang) * rimR;
    const pz = top.cz - Math.sin(ang) * rimR;
    prong.translate(px, top.cy - opts.prongScaleH * 0.08, pz);
    stalkOut.push(prong);

    // Glowing pale-pink/violet-white spore-tip bead perched at each jagged crown prong apex!
    const tipDist = pLen * 0.92;
    const tipOutR = Math.sin(flareTilt) * tipDist;
    const tipUpY = Math.cos(flareTilt) * tipDist;
    const tipX = px - Math.cos(ang) * tipOutR + upX * 0.04;
    const tipY = top.cy - opts.prongScaleH * 0.08 + tipUpY;
    const tipZ = pz + Math.sin(ang) * tipOutR + upZ * 0.04;
    const bead = new THREE.OctahedronGeometry(opts.prongScaleR * 0.42, 0);
    bead.scale(0.85, 1.45, 0.85);
    bead.translate(tipX, tipY, tipZ);
    tipOut.push(bead);
  }

  // Glowing inner chalice spore filament core
  const coreGlow = new THREE.ConeGeometry(top.r * 0.62, opts.prongScaleH * 0.58, 5);
  coreGlow.translate(top.cx, top.cy + opts.prongScaleH * 0.16, top.cz);
  tipOut.push(coreGlow);

  // 4 sharp upward-pointing crimson petal-bract spurs clinging to the upper 30% of each stalk
  for (let b = 0; b < 4; b++) {
    const rIdx = rings - 1 - (b % 2);
    const rp = ringPts[rIdx];
    const ang = (b / 4) * Math.PI * 2 + flutePhase;
    const bLen = opts.prongScaleH * (0.48 + rand() * 0.24);
    const bract = new THREE.ConeGeometry(opts.prongScaleR * 0.62, bLen, 4);
    bract.scale(1.0, 1.0, 0.42);
    setConeUvBand(bract, 0.68, 0.96);
    bract.translate(0, bLen * 0.42, 0);
    bract.rotateZ(0.38 + rand() * 0.16);
    bract.rotateY(ang);
    bract.translate(rp.cx + Math.cos(ang) * rp.r * 0.8, rp.cy, rp.cz - Math.sin(ang) * rp.r * 0.8);
    stalkOut.push(bract);
  }
}

/**
 * Merges all static child THREE.Meshes inside a group by
 * `(material, castShadow, receiveShadow, hasUv, hasColor, renderOrder)` into
 * a single batched mesh per bucket, baking transforms in group-local space
 * (so non-zero group.position/rotation/scale is preserved without double-applying!).
 * Preserves Sprites, InstancedMeshes, Lights, and shared Material instances.
 */
export function optimizeStaticGroup(group: THREE.Group, freezeGroupTransform = true): void {
  group.updateMatrixWorld(true);
  const invGroupWorld = group.matrixWorld.clone().invert();
  const localMat = new THREE.Matrix4();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    hasUv: boolean;
    hasColor: boolean;
    renderOrder: number;
    geos: THREE.BufferGeometry[];
  }

  const buckets = new Map<string, Bucket>();
  const preserved: Array<
    | { obj: THREE.Object3D; direct: true }
    | { obj: THREE.Object3D; direct: false; pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3 }
  > = [];

  const collect = (node: THREE.Object3D): void => {
    if (node !== group) {
      if (node.userData.dynamic) {
        if (node.parent === group) {
          // Direct children of `group` already carry exact local position/Euler/scale; keep untouched so rotation.y = Math.PI never decomposes to Euler(π, 0, π)!
          preserved.push({ obj: node, direct: true });
        } else {
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          const scale = new THREE.Vector3();
          localMat.multiplyMatrices(invGroupWorld, node.matrixWorld);
          localMat.decompose(pos, quat, scale);
          preserved.push({ obj: node, direct: false, pos, quat, scale });
        }
        return; // keep entire dynamic subtree (Group or Mesh) intact!
      }
      const asMesh = node as THREE.Mesh;
      const isInst = Boolean((node as THREE.InstancedMesh).isInstancedMesh);
      if (
        asMesh.isMesh &&
        !isInst &&
        !Array.isArray(asMesh.material) &&
        asMesh.geometry
      ) {
        const mat = asMesh.material as THREE.Material;
        const srcGeo = asMesh.geometry;
        const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        localMat.multiplyMatrices(invGroupWorld, asMesh.matrixWorld);
        g.applyMatrix4(localMat);

        // If transform has negative determinant (mirrored scale), flip triangle winding so culling stays accurate
        if (localMat.determinant() < 0) {
          const flipAttr = (attr: THREE.BufferAttribute | undefined, itemSize: number) => {
            if (!attr) return;
            const arr = attr.array as Float32Array;
            for (let i = 0; i + 2 < attr.count; i += 3) {
              for (let c = 0; c < itemSize; c++) {
                const i1 = (i + 1) * itemSize + c;
                const i2 = (i + 2) * itemSize + c;
                const tmp = arr[i1];
                arr[i1] = arr[i2];
                arr[i2] = tmp;
              }
            }
          };
          flipAttr(g.attributes.position as THREE.BufferAttribute | undefined, 3);
          flipAttr(g.attributes.normal as THREE.BufferAttribute | undefined, 3);
          flipAttr(g.attributes.uv as THREE.BufferAttribute | undefined, 2);
          flipAttr(g.attributes.color as THREE.BufferAttribute | undefined, 3);
        }

        const hasUv = Boolean(g.attributes.uv);
        const hasColor = Boolean(g.attributes.color);
        const key = `${mat.uuid}|${asMesh.castShadow ? 1 : 0}|${asMesh.receiveShadow ? 1 : 0}|${hasUv ? 1 : 0}|${hasColor ? 1 : 0}|${asMesh.renderOrder}`;
        let b = buckets.get(key);
        if (!b) {
          b = {
            material: mat,
            castShadow: asMesh.castShadow,
            receiveShadow: asMesh.receiveShadow,
            hasUv,
            hasColor,
            renderOrder: asMesh.renderOrder,
            geos: [],
          };
          buckets.set(key, b);
        }
        b.geos.push(g);
      } else if (
        (node as THREE.Sprite).isSprite ||
        (node as THREE.Light).isLight ||
        isInst ||
        (asMesh.isMesh && (Array.isArray(asMesh.material) || Boolean(node.userData.dynamic)))
      ) {
        if (node.parent === group) {
          preserved.push({ obj: node, direct: true });
        } else {
          const pos = new THREE.Vector3();
          const quat = new THREE.Quaternion();
          const scale = new THREE.Vector3();
          localMat.multiplyMatrices(invGroupWorld, node.matrixWorld);
          localMat.decompose(pos, quat, scale);
          preserved.push({ obj: node, direct: false, pos, quat, scale });
        }
        return; // keep preserved subtree intact
      }
    }
    for (const child of node.children) {
      collect(child);
    }
  };

  collect(group);

  // Clear old un-merged hierarchy
  while (group.children.length > 0) {
    group.remove(group.children[group.children.length - 1]);
  }

  const shadowMeshes: THREE.Mesh[] = [];

  for (const b of buckets.values()) {
    let totalVerts = 0;
    for (const g of b.geos) totalVerts += g.attributes.position.count;
    if (totalVerts === 0) continue;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = b.hasUv ? new Float32Array(totalVerts * 2) : null;
    const colors = b.hasColor ? new Float32Array(totalVerts * 3) : null;

    let off3 = 0;
    let off2 = 0;
    for (const g of b.geos) {
      const pos = g.attributes.position as THREE.BufferAttribute;
      const norm = g.attributes.normal as THREE.BufferAttribute;
      positions.set(pos.array as Float32Array, off3);
      normals.set(norm.array as Float32Array, off3);
      if (uvs && g.attributes.uv) {
        uvs.set((g.attributes.uv as THREE.BufferAttribute).array as Float32Array, off2);
      }
      if (colors && g.attributes.color) {
        colors.set((g.attributes.color as THREE.BufferAttribute).array as Float32Array, off3);
      }
      off3 += pos.count * 3;
      off2 += pos.count * 2;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.renderOrder = b.renderOrder;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    if (b.castShadow) shadowMeshes.push(mesh);
  }

  for (const p of preserved) {
    if (!p.direct) {
      p.obj.position.copy(p.pos);
      p.obj.quaternion.copy(p.quat);
      p.obj.scale.copy(p.scale);
    }
    group.add(p.obj);
  }

  group.userData.shadowMeshes = shadowMeshes;
  group.userData.shadowsEnabled = true;
  if (freezeGroupTransform) {
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    group.updateMatrixWorld(true);
  }
}

function setStaticGroupShadows(group: THREE.Group, enabled: boolean): void {
  if (group.userData.shadowsEnabled === enabled) return;
  group.userData.shadowsEnabled = enabled;
  const meshes = group.userData.shadowMeshes as THREE.Mesh[] | undefined;
  if (!meshes) return;
  for (let i = 0; i < meshes.length; i++) {
    meshes[i].castShadow = enabled;
  }
}

const CANOPY_TINT_PALETTE = [
  new THREE.Color('#254624'), // 0: Deep Titan Forest emerald
  new THREE.Color('#39632c'), // 1: Lush canopy mid-green
  new THREE.Color('#5a8436'), // 2: Sunlit moss lime
  new THREE.Color('#df8ba4'), // 3: Pastel rose blossom understory
  new THREE.Color('#8e7ec8'), // 4: Soft lavender understory
  new THREE.Color('#db4c6c'), // 5: Vibrant crimson jungle canopy
  new THREE.Color('#b53349'), // 6: Deep autumn scarlet canopy
  new THREE.Color('#f092a8'), // 7: Pale sakura rose canopy
  new THREE.Color('#1d3a2c'), // 8: Dark alpine pine
  new THREE.Color('#294f47'), // 9: Blue-spruce / coastal cypress
  new THREE.Color('#6f7d55'), // 10: Pale swamp moss draped on dead snags
  new THREE.Color('#eba05e'), // 11: Sunlit apricot-orange Dune Forest flat canopy
  new THREE.Color('#d97d42'), // 12: Warm burnt-peach Dune Forest canopy
  new THREE.Color('#9e1a36'), // 13: Crimson fungal bracket lichen on charred ravine snags
];

const FERN_TINT_PALETTE = [
  new THREE.Color('#375c28'), // 0: Emerald forest fern
  new THREE.Color('#7a3235'), // 1: Crimson bamboo understory fern
  new THREE.Color('#2c6654'), // 2: Coastal spire teal fern
  new THREE.Color('#7b6d36'), // 3: Arid golden scrub
  new THREE.Color('#285ea8'), // 4: Electric cobalt-blue Titan Forest alien fern
  new THREE.Color('#6f3c8c'), // 5: Deep orchid-violet Titan Forest fern
  new THREE.Color('#c81c3a'), // 6: Glowing scarlet-crimson fungal frond fern
];

const VIOLET_PLANT_TINT_PALETTE = [
  new THREE.Color('#3d2463'), // 0: Deep indigo-violet broad-leafed megaplant
  new THREE.Color('#5a2f7a'), // 1: Royal plum alien palm
  new THREE.Color('#7d3e8f'), // 2: Orchid-magenta understory megaplant
];

const GIANT_FERN_TINT_PALETTE = [
  new THREE.Color('#38205c'), // 0: Deep indigo-violet giant Titan fern (reference centerpiece!)
  new THREE.Color('#5c2a75'), // 1: Royal plum-violet giant fern
  new THREE.Color('#963a5c'), // 2: Sunlit crimson-rose ledge giant fern (upper-left reference!)
  new THREE.Color('#275c38'), // 3: Deep emerald giant jungle fern
];

const BAMBOO_TINT_PALETTE = [
  new THREE.Color('#7d3228'), // 0: Burnt rust crimson bamboo
  new THREE.Color('#4d2621'), // 1: Deep umber bamboo culms
  new THREE.Color('#4a6636'), // 2: Wetland reed bamboo
];

const CORAL_TINT_PALETTE = [
  new THREE.Color('#6646a8'), // 0: Indigo-violet alien coral
  new THREE.Color('#9a489c'), // 1: Orchid-magenta coral
  new THREE.Color('#4d70b5'), // 2: Coastal blue-violet coral
];

interface AnimatedPoiDoor {
  worldX: number;
  worldZ: number;
  leftLeaf: THREE.Mesh;
  rightLeaf: THREE.Mesh;
  statusMat: THREE.MeshStandardMaterial;
  interiorLight: THREE.PointLight;
  holoMesh: THREE.Mesh;
  openAmount: number;
}

export interface ChunkPropHitMeta {
  propKey: string;
  kind: ChunkPropKind;
  maxHp: number;
  label: string;
  x: number;
  y: number;
  z: number;
}

interface CanopyPoint {
  x: number;
  z: number;
  radius: number;
  weight: number;
  propKey?: string;
}

interface AnimatedToxicSpire {
  id: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotY: number;
  scale: number;
  triggerRadius: number;
  gasRadius: number;
  phaseOffset: number;
  rig: ToxicSpireRig;
  /** 8 dense heavy-gas puffs pouring out of the top anemone mouth & cascading down under gravity */
  mouthPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    angle: number;
    phase: number;
    speed: number;
    baseScale: number;
    spreadDist: number;
  }>;
  /** 8 dense fog streams anchored 1-to-1 onto each green spore sac, venting outward & sinking down */
  sacPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    sacIndex: number;
    originX: number;
    originY: number;
    originZ: number;
    outX: number;
    outZ: number;
    phase: number;
    speed: number;
    baseScale: number;
  }>;
  /** 16 large terrain-hugging dense fog clouds slowly settling & creeping outward across the ground */
  groundPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    angle: number;
    radialFrac: number;
    revealStart: number;
    phase: number;
    swirlSpeed: number;
    baseScale: number;
    heightOffset: number;
    baseOpacity: number;
  }>;
  eruptAmount: number;
  fogSpread01: number;
  animTime: number;
  alwaysVenting: boolean;
}

interface AnimatedSmokeFlare {
  worldX: number;
  worldY: number;
  worldZ: number;
  animTime: number;
  puffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    phase: number;
    speed: number;
    baseScale: number;
    driftX: number;
    driftZ: number;
  }>;
}

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  bounds: THREE.Box3;
  root: THREE.Group;
  macroGroup: THREE.Group;
  detailGroup: THREE.Group;
  doors: AnimatedPoiDoor[];
  toxicSpires: AnimatedToxicSpire[];
  smokeFlares: AnimatedSmokeFlare[];
  harvestableMeshes: THREE.InstancedMesh[];
  ziplineSurfaces: THREE.Object3D[];
  shadowCasters: THREE.Mesh[];
  castsShadow: boolean;
  propInstances: Map<string, Array<{ mesh: THREE.InstancedMesh; index: number }>>;
  appliedDestroyed: Set<string>;
  canopyPoints: CanopyPoint[];
  disposables: Array<THREE.BufferGeometry | THREE.InstancedMesh | THREE.Material>;
}

interface LoadedTerrainChunk {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  bounds: THREE.Box3;
  mesh: THREE.Mesh;
  cliffGroup: THREE.Group | null;
  cliffGeos: THREE.BufferGeometry[];
  cliffShadowMeshes: THREE.Mesh[];
  cliffSolidMeshes: THREE.Mesh[];
}

export interface StreamingStats {
  loadedChunks: number;
  visibleChunks: number;
  detailChunks: number;
}

/**
 * First-principles spatial world chunk streamer with active view-frustum loading,
 * seamless chunked heightfield terrain, frustum visibility culling, 2-tier distance LOD,
 * shared geometry/material pools, and automatic GPU disposal for distant chunks.
 */
export class WorldChunkStreamer {
  private chunks = new Map<string, LoadedChunk>();
  private terrainChunks = new Map<string, LoadedTerrainChunk>();
  private terrainMat: THREE.MeshStandardMaterial;
  private cliffRockMat: THREE.MeshStandardMaterial;
  private cliffCapMat: THREE.MeshStandardMaterial;
  private cliffFoliageMat: THREE.MeshStandardMaterial;
  private cliffFacadeGeos: THREE.BufferGeometry[];
  private cliffLedgeTemplates: MidCliffLedgeTemplate[];
  private cliffFoliageTemplates: CliffFoliageTemplates;
  private frustum = new THREE.Frustum();
  private projScreenMatrix = new THREE.Matrix4();
  private scratchBox = new THREE.Box3();
  private scratchMin = new THREE.Vector3();
  private scratchMax = new THREE.Vector3();
  private dummy = new THREE.Object3D();
  private zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  // Reusable terrain chunk scratch buffers & biome colors (zero GC churn during 1.5 km traversal)
  private readonly terrainHeightGrid = new Float32Array((TERRAIN_SEGMENTS + 3) * (TERRAIN_SEGMENTS + 3));
  private readonly colStarter = new THREE.Color('#a4bf8d');
  private readonly colBasalt = new THREE.Color('#5f6974');
  private readonly colMarsh = new THREE.Color('#8bb8aa');
  private readonly colAmber = new THREE.Color('#d89460');
  private readonly colValleyLush = new THREE.Color('#88ab72');
  private readonly colCryo = new THREE.Color('#b09686');
  private readonly colToxicMarsh = new THREE.Color('#7f7158');
  private readonly colToxicMud = new THREE.Color('#6b2e26');
  private readonly colToxicMoss = new THREE.Color('#476533');
  private readonly colUescConcrete = new THREE.Color('#5a636d');
  private readonly colTitanForest = new THREE.Color('#6fa354');
  private readonly colTitanCliff = new THREE.Color('#323c3b');
  private readonly colSpireLimestone = new THREE.Color('#bcc2b4');
  private readonly colSpireCliffOlive = new THREE.Color('#697264');
  private readonly colSpireCliffCharcoal = new THREE.Color('#383e43');
  private readonly colSpireSand = new THREE.Color('#d8c9a5');
  private readonly colSpireMoss = new THREE.Color('#74a852');
  private readonly colCraterBlueMoss = new THREE.Color('#5a7cc2');
  private readonly colCraterBeachSand = new THREE.Color('#e3ccc7');
  private readonly colCraterLakeBed = new THREE.Color('#1d3a82');
  private readonly colCraterShaleCliff = new THREE.Color('#4d5666');
  private readonly colRedForestFloor = new THREE.Color('#b86d78');
  private readonly colRedForestCliff = new THREE.Color('#5a484e');
  private readonly colRedRiverBank = new THREE.Color('#cba89c');
  private readonly colLakeForestGrass = new THREE.Color('#6f965c');
  private readonly colLakeForestSand = new THREE.Color('#e3d4b4');
  private readonly colLakeForestCliff = new THREE.Color('#666c63');
  private readonly colLakeForestBed = new THREE.Color('#345e49');
  // Linear-compensated through #475938 naturalTerrainTex so Coral Coast beaches glow luminous warm golden sand!
  private readonly colCoastSand = new THREE.Color().setRGB(6.1, 2.85, 3.85);
  private readonly colCoastGrass = new THREE.Color('#64b852');
  private readonly colCoastReefBed = new THREE.Color('#3098cf');
  private readonly colCoastCliff = new THREE.Color('#667568');
  // Linear-compensated through #475938 naturalTerrainTex so sunlit sand renders luminous pale cream-ivory
  // and fractured cliff faces render crisp neutral weathered grey limestone (Reference Image!)
  private readonly colDuneSand = new THREE.Color().setRGB(5.8, 3.1, 5.4);
  private readonly colDuneGrass = new THREE.Color().setRGB(1.35, 1.55, 1.15);
  private readonly colDuneCliff = new THREE.Color().setRGB(1.85, 1.12, 2.55);
  // Northwest Terracotta Dune Desert linear-compensated through #475938 naturalTerrainTex
  private readonly colDesertSand = new THREE.Color().setRGB(7.2, 1.95, 1.65);
  private readonly colDesertCrest = new THREE.Color().setRGB(8.6, 2.75, 2.15);
  private readonly colDesertRock = new THREE.Color().setRGB(3.2, 0.92, 0.96);
  // Southeast Pale-Sand Rocky Desert linear-compensated through #475938 naturalTerrainTex -> luminous ivory-blush sand & cool blue-grey stone!
  private readonly colRockySand = new THREE.Color().setRGB(6.4, 3.35, 6.55);
  private readonly colRockyStone = new THREE.Color().setRGB(2.05, 1.32, 3.45);
  private readonly colRockyRiverbed = new THREE.Color().setRGB(1.15, 1.28, 2.85);
  // NNW Crimson Fungal Ravine linear-compensated through #475938 naturalTerrainTex -> deep saturated crimson fungal floor,
  // glowing ruby-scarlet bloom patches & dark glossy wet volcanic basalt trails/slopes!
  private readonly colFungalCarpet = new THREE.Color().setRGB(5.4, 0.18, 0.82);
  private readonly colFungalGlow = new THREE.Color().setRGB(8.2, 0.28, 1.25);
  private readonly colFungalBasalt = new THREE.Color().setRGB(0.62, 0.42, 1.28);
  private readonly colHill = new THREE.Color('#8c967c');
  private readonly colMountain = new THREE.Color('#5a666f');
  private readonly colPeak = new THREE.Color('#9aa8b0');
  private readonly tmpColor = new THREE.Color();

  // Shared geometry & material pools (allocated once, reused across every streamed chunk)
  private bladeGeo: THREE.BufferGeometry;
  private grassMat: THREE.MeshStandardMaterial;
  private fernGeo: THREE.BufferGeometry;
  private fernMat: THREE.MeshStandardMaterial;
  private boulderGeo: THREE.BufferGeometry;
  private rockMat: THREE.MeshStandardMaterial;
  private mossCapGeo: THREE.BufferGeometry;
  private mossCapMat: THREE.MeshStandardMaterial;
  // Shared GPU-instanced dense forest, crimson bamboo, swamp dead snags & alien coral pools
  private umbrellaTrunkGeo: THREE.BufferGeometry;
  private umbrellaCrownGeo: THREE.BufferGeometry;
  private pineTrunkGeo: THREE.BufferGeometry;
  private pineCrownGeo: THREE.BufferGeometry;
  private crimsonTrunkGeo: THREE.BufferGeometry;
  private crimsonCrownGeo: THREE.BufferGeometry;
  private deadSnagTrunkGeo: THREE.BufferGeometry;
  private deadSnagCrownGeo: THREE.BufferGeometry;
  private bambooGeo: THREE.BufferGeometry;
  private coralGeo: THREE.BufferGeometry;
  private shroomStemGeo: THREE.BufferGeometry;
  private shroomCapGeo: THREE.BufferGeometry;
  private shroomGillGeo: THREE.BufferGeometry;
  private violetPlantGeo: THREE.BufferGeometry;
  private giantFernGeo: THREE.BufferGeometry;
  private shroomStemMat: THREE.MeshStandardMaterial;
  private shroomCapMat: THREE.MeshStandardMaterial;
  private shroomGillMat: THREE.MeshStandardMaterial;
  private violetPlantMat: THREE.MeshStandardMaterial;
  private giantFernMat: THREE.MeshStandardMaterial;
  private titanColossiGroup: THREE.Group | null = null;
  // Western Cascade Maze Cliffs shared exotic flora & animated waterfall pools
  private bluePalmTrunkGeo: THREE.BufferGeometry;
  private bluePalmCrownGeo: THREE.BufferGeometry;
  private peachLanternGeo: THREE.BufferGeometry;
  private coralAgaveGeo: THREE.BufferGeometry;
  private bluePalmTrunkMat: THREE.MeshStandardMaterial;
  private bluePalmCrownMat: THREE.MeshStandardMaterial;
  private peachLanternMat: THREE.MeshStandardMaterial;
  private coralAgaveMat: THREE.MeshStandardMaterial;
  private spireCliffsGroup: THREE.Group | null = null;
  private cliffWaterfallTex: THREE.CanvasTexture | null = null;
  private cliffWaterfallVeilTex: THREE.CanvasTexture | null = null;
  private cliffMistTex: THREE.CanvasTexture | null = null;
  private waterNormalTex: THREE.CanvasTexture;
  private worldScaleWaterNormalTex: THREE.CanvasTexture;
  private cliffMistPuffs: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    originX: number;
    originY: number;
    originZ: number;
    phase: number;
    speed: number;
    riseH: number;
    driftX: number;
    driftZ: number;
    baseScale: number;
  }> = [];
  private cliffAnimTime = 0;
  // Far-Southeast Blue Crater Lake shared dried coral & shoreline pinwheel flora
  private driedFanCoralGeo: THREE.BufferGeometry;
  private driedCupCoralGeo: THREE.BufferGeometry;
  private driedTubeCoralGeo: THREE.BufferGeometry;
  private craterUmbrellaGeo: THREE.BufferGeometry;
  private driedFanCoralMat: THREE.MeshStandardMaterial;
  private driedCupCoralMat: THREE.MeshStandardMaterial;
  private driedTubeCoralMat: THREE.MeshStandardMaterial;
  private craterUmbrellaMat: THREE.MeshStandardMaterial;
  private blueCraterGroup: THREE.Group | null = null;
  private blueCraterWaterTex: THREE.CanvasTexture | null = null;
  // Dual SW Red Bamboo Fields & Crimson Red Forest shared flowering bushes, river & cliff outcrops
  private redBushGeo: THREE.BufferGeometry;
  private redBushMat: THREE.MeshStandardMaterial;
  private redBiomesGroup: THREE.Group | null = null;
  private redRiverTex: THREE.CanvasTexture | null = null;
  private lakeForestGroup: THREE.Group | null = null;
  private lakeForestWaterTex: THREE.CanvasTexture | null = null;
  private readonly terrainBwScratch = createEmptyBiomeWeights();
  private coralCoastGroup: THREE.Group | null = null;
  private coralOceanGroup: THREE.Group | null = null;
  private spireCoastRimGroup: THREE.Group | null = null;
  private coralCoastWaterTex: THREE.CanvasTexture | null = null;
  private duneForestGroup: THREE.Group | null = null;
  // Northwest Terracotta Dune Desert shared banded violet-gold trumpet palms, perforated white pods & horizon arch-mesas
  private desertTrumpetStemGeo: THREE.BufferGeometry;
  private desertTrumpetConeGeo: THREE.BufferGeometry;
  private desertTrumpetBloomGeo: THREE.BufferGeometry;
  private desertPodGeo: THREE.BufferGeometry;
  private desertTrumpetStemMat: THREE.MeshStandardMaterial;
  private desertTrumpetConeMat: THREE.MeshStandardMaterial;
  private desertTrumpetBloomMat: THREE.MeshStandardMaterial;
  private desertPodMat: THREE.MeshStandardMaterial;
  private duneDesertGroup: THREE.Group | null = null;
  // Southeast Pale-Sand Rocky Desert shared striped pink-cyan totem stalks, crimson-magenta rosettes & 3 winding streams
  private rockyTotemGeo: THREE.BufferGeometry;
  private rockyRosetteGeo: THREE.BufferGeometry;
  private rockyTotemMat: THREE.MeshStandardMaterial;
  private rockyRosetteMat: THREE.MeshStandardMaterial;
  private rockyDesertGroup: THREE.Group | null = null;
  private rockyRiverTex: THREE.CanvasTexture | null = null;
  // NNW Crimson Fungal Ravine shared glowing crimson grass, white micro-spore buds, tangled charcoal brambles,
  // charred black snags, towering white-to-crimson spiked fungal spire clusters, wet basalt monoliths & drifting spores!
  private fungalGrassGeo: THREE.BufferGeometry;
  private fungalGrassMat: THREE.MeshStandardMaterial;
  private fungalWhiteBudGeo: THREE.BufferGeometry;
  private fungalWhiteBudMat: THREE.MeshStandardMaterial;
  private fungalBrambleGeo: THREE.BufferGeometry;
  private fungalBrambleMat: THREE.MeshStandardMaterial;
  private fungalSnagBarkMat: THREE.MeshStandardMaterial;
  private fungalSnagCollarGeo: THREE.BufferGeometry;
  private fungalStalkMat: THREE.MeshStandardMaterial;
  private fungalWebBaseMat: THREE.MeshStandardMaterial;
  private fungalTipGlowMat: THREE.MeshStandardMaterial;
  private fungalClusterStalkGeos: [THREE.BufferGeometry, THREE.BufferGeometry];
  private fungalClusterBaseGeos: [THREE.BufferGeometry, THREE.BufferGeometry];
  private fungalClusterTipGeos: [THREE.BufferGeometry, THREE.BufferGeometry];
  private fungalFanFernTemplate: BakedInstancedTemplate;
  private fungalShelfCanopyTemplate: BakedInstancedTemplate;
  private fungalBellCapTemplate: BakedInstancedTemplate;
  private fungalMicroFloraTemplates: [
    BakedInstancedTemplate,
    BakedInstancedTemplate,
    BakedInstancedTemplate,
    BakedInstancedTemplate,
  ];
  private fungalMyceliumGroup: THREE.Group | null = null;
  private fungalSporePoints: THREE.Points | null = null;
  private fungalSporeMat: THREE.PointsMaterial | null = null;
  private fungalSporeSeeds: Float32Array | null = null;
  private fungalSporeTime = 0;
  private readonly fungalSporeBwScratch = createEmptyBiomeWeights();
  private barkDarkMat: THREE.MeshStandardMaterial;
  private barkPaleMat: THREE.MeshStandardMaterial;
  private foliageTintMat: THREE.MeshStandardMaterial;
  private bambooTintMat: THREE.MeshStandardMaterial;
  private coralTintMat: THREE.MeshStandardMaterial;
  private coastalRockMat: THREE.MeshStandardMaterial;
  private coastalRockDarkMat: THREE.MeshStandardMaterial;
  private cairnStoneMat: THREE.MeshStandardMaterial;
  private vineMat: THREE.MeshStandardMaterial;
  private bankGeo: THREE.BufferGeometry;
  private bankRingGeo: THREE.BufferGeometry;
  private bankMat: THREE.MeshStandardMaterial;
  private swampBankMat: THREE.MeshStandardMaterial;
  private waterGeo: THREE.BufferGeometry;
  private waterMat: THREE.MeshStandardMaterial;
  private swampWaterMat: THREE.MeshStandardMaterial;
  private toxicSpireRockMat: THREE.MeshStandardMaterial;
  private toxicSpireBaseMat: THREE.MeshStandardMaterial;
  private toxicSpirePoreMat: THREE.MeshStandardMaterial;
  private toxicGasCloudTex: THREE.CanvasTexture;
  private crimsonGasCloudTex: THREE.CanvasTexture;
  private swampPodSacMat: THREE.MeshStandardMaterial;
  private swampPodVeinMat: THREE.MeshStandardMaterial;
  private lilyPadGeo: THREE.BufferGeometry;
  private lilyMat: THREE.MeshStandardMaterial;
  private lotusGeo: THREE.BufferGeometry;
  private lotusMat: THREE.MeshStandardMaterial;

  // Shared Marathon outpost materials
  private carbonMat: THREE.MeshStandardMaterial;
  private slateInteriorMat: THREE.MeshStandardMaterial;
  private whiteMat: THREE.MeshStandardMaterial;
  private limeMat: THREE.MeshStandardMaterial;
  private crimsonMat: THREE.MeshStandardMaterial;
  private magentaMat: THREE.MeshStandardMaterial;
  private tealMat: THREE.MeshStandardMaterial;
  private glassMat: THREE.MeshStandardMaterial;
  private doorHazardMat: THREE.MeshStandardMaterial;
  private hazardMat: THREE.MeshStandardMaterial;
  private concreteMat: THREE.MeshStandardMaterial;
  private basaltMat: THREE.MeshStandardMaterial;
  private sandstoneMat: THREE.MeshStandardMaterial;
  private sandstoneDarkMat: THREE.MeshStandardMaterial;
  private crystalMat: THREE.MeshStandardMaterial;
  private crystalVioletMat: THREE.MeshStandardMaterial;
  private solarPanelMat: THREE.MeshStandardMaterial;
  private scorchedHullMat: THREE.MeshStandardMaterial;

  // Shared Northern UESC Base ("Graphic Realism" Marathon Compound) materials & persistent horizon landmarks
  private uescOrangeMat: THREE.MeshStandardMaterial;
  private uescCobaltMat: THREE.MeshStandardMaterial;
  private uescTealTarpMat: THREE.MeshStandardMaterial;
  private uescBlackCableMat: THREE.MeshStandardMaterial;
  private uescDarkSteelMat: THREE.MeshStandardMaterial;
  private uescStripeMat: THREE.MeshStandardMaterial;
  private uescCrosshairMat: THREE.MeshStandardMaterial;
  private uescRedSmokeTex: THREE.CanvasTexture;
  private uescHeroGroup: THREE.Group | null = null;
  private uescDrnGroup: THREE.Group | null = null;
  private uescTarmacGroup: THREE.Group | null = null;
  private uescBeaconMat: THREE.MeshStandardMaterial | null = null;
  private uescBeaconTime = 0;

  public stats: StreamingStats = { loadedChunks: 0, visibleChunks: 0, detailChunks: 0 };

  constructor(private scene: THREE.Scene) {
    const terrainTex = createNaturalTerrainTexture();
    terrainTex.wrapS = THREE.RepeatWrapping;
    terrainTex.wrapT = THREE.RepeatWrapping;
    terrainTex.repeat.set(1, 1);
    const cliffRockTex = createCliffRockTexture();
    const cliffRockBumpTex = createCliffRockBumpTexture();

    this.terrainMat = new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.03,
    });
    this.terrainMat.customProgramCacheKey = () => 'forgegrid_terrain_triplanar_cliff_v1';
    this.terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCliffRockMap = { value: cliffRockTex };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vCliffWorldPos;
varying vec3 vCliffWorldNormal;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
vCliffWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vCliffWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uCliffRockMap;
varying vec3 vCliffWorldPos;
varying vec3 vCliffWorldNormal;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
vec3 cWorldNorm = normalize(vCliffWorldNormal);
float cliffSlope = 1.0 - abs(cWorldNorm.y);
float cliffBlend = smoothstep(0.18, 0.44, cliffSlope);
float cliffBumpHeight = 0.0;
if (cliffBlend > 0.005) {
  vec3 cNAbs = abs(cWorldNorm);
  float cWx = cNAbs.x / max(0.0001, cNAbs.x + cNAbs.z);
  float cWz = 1.0 - cWx;
  vec2 cUvX = vec2(vCliffWorldPos.z * 0.062, vCliffWorldPos.y * 0.078);
  vec2 cUvZ = vec2(vCliffWorldPos.x * 0.062, vCliffWorldPos.y * 0.078);
  vec3 cTex = texture2D(uCliffRockMap, cUvX).rgb * cWx + texture2D(uCliffRockMap, cUvZ).rgb * cWz;
  float strataWave = 0.84 + 0.16 * sin(vCliffWorldPos.y * 0.52 + sin(vCliffWorldPos.x * 0.07 + vCliffWorldPos.z * 0.07) * 1.5);
  float curLum = max(0.0001, dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));
  float rockLum = clamp(curLum * 2.15, 0.062, 0.36);
  vec3 rockHue = mix(vec3(1.0), clamp(diffuseColor.rgb / curLum, 0.55, 1.55), 0.72);
  vec3 rockAlbedo = rockHue * rockLum * (cTex * 1.88) * strataWave;
  diffuseColor.rgb = mix(diffuseColor.rgb, rockAlbedo, cliffBlend);
  cliffBumpHeight = dot(cTex, vec3(0.3333)) * strataWave;
}`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
if (cliffBlend > 0.02) {
  vec3 dPosX = dFdx(-vViewPosition);
  vec3 dPosY = dFdy(-vViewPosition);
  float dHx = dFdx(cliffBumpHeight);
  float dHy = dFdy(cliffBumpHeight);
  vec3 r1 = cross(dPosY, normal);
  vec3 r2 = cross(normal, dPosX);
  float det = dot(dPosX, r1);
  if (abs(det) > 1e-6) {
    vec3 surfGrad = sign(det) * (dHx * r1 + dHy * r2);
    float gradLen = length(surfGrad);
    if (gradLen > 2.0) surfGrad *= (2.0 / gradLen);
    normal = normalize(normal - surfGrad * (cliffBlend * 0.45));
  }
}`
        );
    };

    this.cliffRockMat = new THREE.MeshStandardMaterial({
      map: cliffRockTex,
      bumpMap: cliffRockBumpTex,
      bumpScale: 0.72,
      vertexColors: true,
      roughness: 0.91,
      metalness: 0.05,
    });
    this.cliffCapMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });
    this.cliffFoliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
    });
    this.cliffFacadeGeos = createCliffFacadeTemplates();
    this.cliffLedgeTemplates = createMidCliffLedgeTemplates();
    this.cliffFoliageTemplates = createCliffFoliageTemplates();

    this.bladeGeo = new THREE.ConeGeometry(0.11, 0.95, 3);
    this.bladeGeo.translate(0, 0.45, 0);
    this.grassMat = new THREE.MeshStandardMaterial({ color: '#567534', roughness: 0.88 });

    // Multi-frond radiating woodland fern rosette (5 angled fronds merged into 1 draw call!)
    const frondParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.26, 1.05, 4);
      frond.scale(1.0, 1.0, 0.24);
      frond.rotateX(0.95);
      frond.rotateY(a);
      frond.translate(Math.sin(a) * 0.32, 0.28, Math.cos(a) * 0.32);
      frondParts.push(frond);
    }
    this.fernGeo = mergeStaticGeos(frondParts);
    for (const p of frondParts) p.dispose();
    this.fernMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.84 });

    // Shared GPU-instanced dense canopy & understory tree geometries (normalized height = 1.0)
    const uTrunkParts: THREE.BufferGeometry[] = [];
    const uStem = new THREE.CylinderGeometry(0.16, 0.36, 0.88, 7);
    uStem.translate(0, 0.44, 0);
    uTrunkParts.push(uStem);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const root = new THREE.CylinderGeometry(0.08, 0.22, 0.34, 5);
      root.rotateZ(0.42);
      root.rotateY(a);
      root.translate(Math.cos(a) * 0.24, 0.14, -Math.sin(a) * 0.24);
      uTrunkParts.push(root);
    }
    this.umbrellaTrunkGeo = mergeStaticGeos(uTrunkParts);
    for (const p of uTrunkParts) p.dispose();

    const uCrownParts: THREE.BufferGeometry[] = [];
    const uCap1 = new THREE.DodecahedronGeometry(2.6, 0);
    uCap1.scale(1.25, 0.38, 1.18);
    uCap1.translate(0, 0.2, 0);
    const uCap2 = new THREE.DodecahedronGeometry(2.0, 0);
    uCap2.scale(1.2, 0.36, 1.15);
    uCap2.translate(1.3, -0.55, 0.85);
    const uCap3 = new THREE.DodecahedronGeometry(1.85, 0);
    uCap3.scale(1.18, 0.35, 1.15);
    uCap3.translate(-1.25, -0.4, -0.75);
    uCrownParts.push(uCap1, uCap2, uCap3);
    this.umbrellaCrownGeo = mergeStaticGeos(uCrownParts);
    for (const p of uCrownParts) p.dispose();

    // Tall Alpine Conifer / Pine (3 stacked flared tiers)
    this.pineTrunkGeo = new THREE.CylinderGeometry(0.11, 0.32, 0.85, 6);
    this.pineTrunkGeo.translate(0, 0.42, 0);
    const pCrownParts: THREE.BufferGeometry[] = [];
    const pTier1 = new THREE.ConeGeometry(2.35, 3.2, 7);
    pTier1.translate(0, -1.2, 0);
    const pTier2 = new THREE.ConeGeometry(1.85, 2.9, 7);
    pTier2.translate(0, 0.65, 0);
    const pTier3 = new THREE.ConeGeometry(1.2, 2.5, 6);
    pTier3.translate(0, 2.35, 0);
    pCrownParts.push(pTier1, pTier2, pTier3);
    this.pineCrownGeo = mergeStaticGeos(pCrownParts);
    for (const p of pCrownParts) p.dispose();

    // Crimson Bamboo Canopy Giant (pale trunk + 5 arched exposed stilt/prop roots + high billowing canopy!)
    const cTrunkParts: THREE.BufferGeometry[] = [];
    const cStem = new THREE.CylinderGeometry(0.22, 0.34, 0.92, 7);
    cStem.translate(0, 0.46, 0);
    cTrunkParts.push(cStem);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const stilt = new THREE.CylinderGeometry(0.07, 0.14, 0.34, 5);
      stilt.rotateZ(0.55);
      stilt.rotateY(a);
      stilt.translate(Math.cos(a) * 0.42, 0.13, -Math.sin(a) * 0.42);
      cTrunkParts.push(stilt);
    }
    this.crimsonTrunkGeo = mergeStaticGeos(cTrunkParts);
    for (const p of cTrunkParts) p.dispose();

    const cCrownParts: THREE.BufferGeometry[] = [];
    const cDome1 = new THREE.DodecahedronGeometry(2.75, 0);
    cDome1.scale(1.22, 0.68, 1.18);
    cDome1.translate(0, 0.4, 0);
    const cDome2 = new THREE.DodecahedronGeometry(2.1, 0);
    cDome2.scale(1.15, 0.6, 1.12);
    cDome2.translate(1.45, -0.5, 0.95);
    const cDome3 = new THREE.DodecahedronGeometry(1.95, 0);
    cDome3.scale(1.12, 0.58, 1.15);
    cDome3.translate(-1.35, -0.25, -1.05);
    cCrownParts.push(cDome1, cDome2, cDome3);
    this.crimsonCrownGeo = mergeStaticGeos(cCrownParts);
    for (const p of cCrownParts) p.dispose();

    // 4) Gnarled Bare Dead Swamp Snag (crooked forked deadwood branches + hanging pale swamp lichen)
    const snagParts: THREE.BufferGeometry[] = [];
    const snagStem = new THREE.CylinderGeometry(0.11, 0.34, 1.0, 6);
    snagStem.translate(0, 0.5, 0);
    snagParts.push(snagStem);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const limb = new THREE.CylinderGeometry(0.03, 0.095, 0.56, 5);
      limb.rotateZ(0.72 + (i % 2) * 0.25);
      limb.rotateY(a);
      limb.translate(Math.cos(a) * 0.24, 0.62 + (i % 2) * 0.16, -Math.sin(a) * 0.24);
      snagParts.push(limb);
    }
    this.deadSnagTrunkGeo = mergeStaticGeos(snagParts);
    for (const p of snagParts) p.dispose();

    const snagMossParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.2;
      const drape = new THREE.ConeGeometry(0.45, 1.15, 5);
      drape.rotateX(Math.PI);
      drape.translate(Math.cos(a) * 0.95, -0.25, Math.sin(a) * 0.95);
      snagMossParts.push(drape);
    }
    this.deadSnagCrownGeo = mergeStaticGeos(snagMossParts);
    for (const p of snagMossParts) p.dispose();

    // Dense Bamboo Reed Stalk Cluster (7 slender tall vertical culms + upper leaf tufts -> 1 draw call!)
    const bmParts: THREE.BufferGeometry[] = [];
    const bmOffsets: Array<[number, number, number, number, number]> = [
      [0, 0, 9.6, 0.03, -0.02],
      [0.42, 0.28, 8.4, -0.05, 0.04],
      [-0.38, 0.32, 10.2, 0.04, 0.05],
      [0.24, -0.45, 7.8, -0.04, -0.05],
      [-0.44, -0.26, 9.0, 0.06, -0.03],
      [0.62, -0.1, 6.8, -0.07, 0.03],
      [-0.14, 0.58, 7.5, 0.02, 0.06],
    ];
    for (const [ox, oz, h, rx, rz] of bmOffsets) {
      const stalk = new THREE.CylinderGeometry(0.055, 0.095, h, 5);
      stalk.rotateX(rx);
      stalk.rotateZ(rz);
      stalk.translate(ox, h * 0.5, oz);
      bmParts.push(stalk);

      const tuft = new THREE.ConeGeometry(0.42, 1.35, 5);
      tuft.translate(ox + rz * h * 0.3, h * 0.88, oz - rx * h * 0.3);
      bmParts.push(tuft);
    }
    this.bambooGeo = mergeStaticGeos(bmParts);
    for (const p of bmParts) p.dispose();

    // Alien Branching Violet/Indigo Coral Cluster (6 radiating antler prongs -> 1 draw call!)
    const coralParts: THREE.BufferGeometry[] = [];
    const coralBase = new THREE.DodecahedronGeometry(0.62, 0);
    coralBase.scale(1.2, 0.55, 1.2);
    coralBase.translate(0, 0.22, 0);
    coralParts.push(coralBase);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      const len = 1.4 + (i % 3) * 0.45;
      const branch = new THREE.CylinderGeometry(0.11, 0.24, len, 5);
      branch.rotateZ(0.48 + (i % 2) * 0.18);
      branch.rotateY(a);
      branch.translate(Math.cos(a) * (len * 0.36), len * 0.48, -Math.sin(a) * (len * 0.36));
      coralParts.push(branch);

      const fork = new THREE.CylinderGeometry(0.07, 0.14, len * 0.52, 5);
      fork.rotateZ(-0.35);
      fork.rotateY(a + 0.3);
      fork.translate(Math.cos(a) * (len * 0.55), len * 0.72, -Math.sin(a) * (len * 0.55));
      coralParts.push(fork);
    }
    this.coralGeo = mergeStaticGeos(coralParts);
    for (const p of coralParts) p.dispose();

    this.barkDarkMat = new THREE.MeshStandardMaterial({ color: '#3b3328', roughness: 0.94 });
    this.barkPaleMat = new THREE.MeshStandardMaterial({ color: '#787d72', roughness: 0.9 });
    this.foliageTintMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.84 });
    this.bambooTintMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86 });
    this.coralTintMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.58,
      metalness: 0.08,
      emissive: '#221038',
      emissiveIntensity: 0.22,
    });
    this.coastalRockMat = new THREE.MeshStandardMaterial({ color: '#4c6564', roughness: 0.9, metalness: 0.08 });
    this.coastalRockDarkMat = new THREE.MeshStandardMaterial({ color: '#35484a', roughness: 0.94, metalness: 0.1 });
    this.cairnStoneMat = new THREE.MeshStandardMaterial({ color: '#8f9694', roughness: 0.86, metalness: 0.05 });
    this.vineMat = new THREE.MeshStandardMaterial({ color: '#3b5f2c', roughness: 0.9 });

    this.boulderGeo = new THREE.DodecahedronGeometry(1, 0);
    this.rockMat = new THREE.MeshStandardMaterial({ color: '#465047', roughness: 0.92, metalness: 0.05 });

    this.mossCapGeo = new THREE.SphereGeometry(0.65, 6, 4);
    this.mossCapMat = new THREE.MeshStandardMaterial({ color: '#4a6334', roughness: 0.95 });

    this.bankGeo = new THREE.CircleGeometry(1, 18);
    this.bankGeo.rotateX(-Math.PI / 2);
    this.bankRingGeo = new THREE.RingGeometry(0.86, 1.0, 24);
    this.bankRingGeo.rotateX(-Math.PI / 2);
    this.bankMat = new THREE.MeshStandardMaterial({ color: '#313325', roughness: 0.96 });
    this.swampBankMat = new THREE.MeshStandardMaterial({ color: '#6b2c23', roughness: 0.94, metalness: 0.04 });

    this.waterNormalTex = this.createWaterNormalTexture(2.6);
    this.worldScaleWaterNormalTex = this.waterNormalTex.clone();
    this.worldScaleWaterNormalTex.repeat.set(0.085, 0.085);
    this.worldScaleWaterNormalTex.needsUpdate = true;

    this.waterGeo = new THREE.CircleGeometry(1, 18);
    this.waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.waterTint,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughness: 0.09,
      metalness: 0.56,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.swampWaterMat = new THREE.MeshStandardMaterial({
      color: '#192930',
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.12,
      metalness: 0.42,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
    });

    this.toxicSpireRockMat = new THREE.MeshStandardMaterial({
      color: '#9aa08c',
      roughness: 0.92,
      metalness: 0.04,
    });
    this.toxicSpireBaseMat = new THREE.MeshStandardMaterial({
      color: '#6d725e',
      roughness: 0.95,
      metalness: 0.04,
    });
    this.toxicSpirePoreMat = new THREE.MeshStandardMaterial({
      color: '#202918',
      roughness: 0.98,
    });
    this.toxicGasCloudTex = this.createToxicGasCloudTexture();
    this.crimsonGasCloudTex = this.createCrimsonGasCloudTexture();
    this.swampPodSacMat = new THREE.MeshStandardMaterial({
      color: '#1c2a34',
      roughness: 0.42,
      metalness: 0.22,
    });
    this.swampPodVeinMat = new THREE.MeshStandardMaterial({
      color: '#6ad1de',
      emissive: '#38a3b8',
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });

    this.lilyPadGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.025, 8, 1, false, 0, Math.PI * 1.82);
    this.lilyMat = new THREE.MeshStandardMaterial({ color: '#709938', roughness: 0.65 });

    this.lotusGeo = new THREE.ConeGeometry(0.14, 0.18, 5);
    this.lotusGeo.rotateX(Math.PI);
    this.lotusMat = new THREE.MeshStandardMaterial({
      color: '#d9468f',
      emissive: '#7a194a',
      emissiveIntensity: 0.25,
      roughness: 0.45,
    });

    this.carbonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.55, metalness: 0.45 });
    this.slateInteriorMat = new THREE.MeshStandardMaterial({ color: '#27303b', roughness: 0.72, metalness: 0.25 });
    this.whiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.45, metalness: 0.15 });
    this.limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.4, metalness: 0.2 });
    this.crimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.45, metalness: 0.18 });
    this.magentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.38, metalness: 0.2 });
    this.tealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.35, metalness: 0.22 });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: '#173842',
      roughness: 0.12,
      metalness: 0.75,
      transparent: true,
      opacity: 0.36,
    });

    const doorTex = createHazardChevronTexture(MARATHON_PALETTE.carbon, '#2b333f');
    doorTex.repeat.set(2, 2);
    this.doorHazardMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.48, metalness: 0.5 });

    const hazardTex = createHazardChevronTexture();
    hazardTex.repeat.set(4, 1);
    this.hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65 });

    this.concreteMat = new THREE.MeshStandardMaterial({ color: '#7d848a', roughness: 0.88, metalness: 0.08 });
    this.basaltMat = new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.9, metalness: 0.14 });
    this.sandstoneMat = new THREE.MeshStandardMaterial({ color: '#b56e45', roughness: 0.92, metalness: 0.04 });
    this.sandstoneDarkMat = new THREE.MeshStandardMaterial({ color: '#87492b', roughness: 0.94, metalness: 0.04 });
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#0891b2',
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    });
    this.crystalVioletMat = new THREE.MeshStandardMaterial({
      color: '#c084fc',
      emissive: '#7e22ce',
      emissiveIntensity: 0.48,
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    });
    const solarTex = createSolarCellTexture().clone();
    solarTex.needsUpdate = true;
    solarTex.repeat.set(2, 1);
    this.solarPanelMat = new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.55 });
    this.scorchedHullMat = new THREE.MeshStandardMaterial({ color: '#39414a', roughness: 0.72, metalness: 0.42 });

    // Shared Northern UESC Base materials (Marathon Signal Orange, Cobalt Freight, Teal Weather Tarps, Cables & Graphics)
    this.uescOrangeMat = new THREE.MeshStandardMaterial({ color: '#f26419', roughness: 0.42, metalness: 0.22 });
    this.uescCobaltMat = new THREE.MeshStandardMaterial({ color: '#2554c7', roughness: 0.44, metalness: 0.22 });
    this.uescTealTarpMat = new THREE.MeshStandardMaterial({
      color: '#18bfa6',
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.uescBlackCableMat = new THREE.MeshStandardMaterial({ color: '#14181e', roughness: 0.66, metalness: 0.28 });
    this.uescDarkSteelMat = new THREE.MeshStandardMaterial({ color: '#1d242d', roughness: 0.54, metalness: 0.52 });
    const bwStripeTex = createHazardChevronTexture(MARATHON_PALETTE.chalkWhite, '#151a21');
    bwStripeTex.repeat.set(2, 3);
    this.uescStripeMat = new THREE.MeshStandardMaterial({ map: bwStripeTex, roughness: 0.52, metalness: 0.2 });
    this.uescCrosshairMat = new THREE.MeshStandardMaterial({
      map: this.createUescCrosshairPlateTexture(),
      roughness: 0.45,
      metalness: 0.3,
    });
    this.uescRedSmokeTex = this.createRedSmokeTexture();

    // Ancient Titan Forest Exotic Mega-Flora Shared Geometries & Materials (Images 2 & 3!)
    // 1) Tall slender bioluminescent periwinkle-blue giant umbrella mushroom (stem + fluted glowing cap)
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05, 0.38, 0.03),
      new THREE.Vector3(-0.04, 0.75, -0.02),
      new THREE.Vector3(0, 1.0, 0),
    ]);
    this.shroomStemGeo = new THREE.TubeGeometry(stemCurve, 8, 0.095, 6, false);

    const capParts: THREE.BufferGeometry[] = [];
    const capDome = new THREE.SphereGeometry(0.95, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
    capDome.scale(1.0, 0.62, 1.0);
    capParts.push(capDome);
    const capRim = new THREE.TorusGeometry(0.86, 0.14, 5, 10);
    capRim.rotateX(Math.PI / 2);
    capRim.translate(0, 0.06, 0);
    capParts.push(capRim);
    this.shroomCapGeo = mergeStaticGeos(capParts);
    for (const p of capParts) p.dispose();

    // Solid sculpted underside gill plate + protruding radial gill ribs so caps are 100% opaque & detailed from below!
    const gillParts: THREE.BufferGeometry[] = [];
    const underDisc = new THREE.ConeGeometry(0.88, 0.28, 12, 1, false);
    underDisc.translate(0, 0.22, 0);
    gillParts.push(underDisc);
    const stemCollar = new THREE.CylinderGeometry(0.22, 0.13, 0.11, 8);
    stemCollar.translate(0, 0.03, 0);
    gillParts.push(stemCollar);
    for (let g = 0; g < 16; g++) {
      const ga = (g / 16) * Math.PI * 2;
      const rib = new THREE.BoxGeometry(0.80, 0.09, 0.035);
      rib.translate(0.42, 0.035, 0);
      rib.rotateY(ga);
      gillParts.push(rib);
    }
    this.shroomGillGeo = mergeStaticGeos(gillParts);
    for (const p of gillParts) p.dispose();

    this.shroomStemMat = new THREE.MeshStandardMaterial({
      color: '#cfd8f5',
      emissive: '#4d65b8',
      emissiveIntensity: 0.24,
      roughness: 0.45,
    });
    this.shroomCapMat = new THREE.MeshStandardMaterial({
      color: '#9ebfff',
      emissive: '#4a70f0',
      emissiveIntensity: 0.62,
      roughness: 0.32,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.shroomGillMat = new THREE.MeshStandardMaterial({
      color: '#6b88eb',
      emissive: '#3550cc',
      emissiveIntensity: 0.48,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });

    // 2) Giant Broad-Leafed Deep-Violet / Indigo Alien Megaplant (4.5–9m tall radiating paddle-leaf palm!)
    const vpParts: THREE.BufferGeometry[] = [];
    const vpStems = 5;
    for (let s = 0; s < vpStems; s++) {
      const a = (s / vpStems) * Math.PI * 2 + 0.3;
      const stemH = 2.6 + (s % 3) * 1.1;
      const stalk = new THREE.CylinderGeometry(0.08, 0.18, stemH, 5);
      stalk.rotateZ(0.28 + (s % 2) * 0.14);
      stalk.rotateY(a);
      stalk.translate(Math.cos(a) * 0.45, stemH * 0.46, -Math.sin(a) * 0.45);
      vpParts.push(stalk);

      // 4 broad glossy paddle leaves fanning out along each arching stalk (low-poly faceted paddles -> 6x fewer tris!)
      for (let lf = 0; lf < 4; lf++) {
        const frac = 0.42 + lf * 0.2;
        const leaf = new THREE.OctahedronGeometry(0.75, 0);
        leaf.scale(1.55, 0.14, 0.72);
        const la = a + (lf % 2 === 0 ? 0.55 : -0.55);
        leaf.rotateZ(0.45 - lf * 0.12);
        leaf.rotateY(la);
        leaf.translate(
          Math.cos(a) * (0.9 + frac * 1.35),
          stemH * frac + 0.25,
          -Math.sin(a) * (0.9 + frac * 1.35)
        );
        vpParts.push(leaf);
      }
    }
    this.violetPlantGeo = mergeStaticGeos(vpParts);
    for (const p of vpParts) p.dispose();

    this.violetPlantMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.48,
      metalness: 0.06,
      emissive: '#1e0d33',
      emissiveIntensity: 0.22,
    });

    // 3) Gigantically Proportioned Towering Alien Titan Fern (8–15m tall lush sweeping multi-frond arches!)
    // Optimized low-poly faceted diamond pinnae (~540 tris instead of 3,710 tris -> 7x faster GPU rasterization!)
    const gfParts: THREE.BufferGeometry[] = [];
    const frondCount = 6;
    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.18;
      const dirX = Math.cos(ang);
      const dirZ = Math.sin(ang);
      const perpX = -dirZ;
      const perpZ = dirX;
      const tall = 6.4 + (f % 3) * 1.7;
      const reach = 4.8 + (f % 2) * 1.45;

      // Sweeping curved frond spine rising high then arching gracefully outward so players can walk beneath!
      const spinePts = [
        new THREE.Vector3(dirX * 0.22, 0.0, dirZ * 0.22),
        new THREE.Vector3(dirX * (reach * 0.26), tall * 0.54, dirZ * (reach * 0.26)),
        new THREE.Vector3(dirX * (reach * 0.66), tall * 0.96, dirZ * (reach * 0.66)),
        new THREE.Vector3(dirX * reach, tall * 0.84, dirZ * reach),
      ];
      const spineCurve = new THREE.CatmullRomCurve3(spinePts);
      const rachis = new THREE.TubeGeometry(spineCurve, 5, 0.15, 4, false);
      gfParts.push(rachis);

      // 6 pairs of lush, overlapping broad paddle-pinnae along both flanks of each towering arching frond!
      for (let p = 0; p < 6; p++) {
        const t = 0.22 + p * 0.145;
        const pt = spineCurve.getPoint(t);
        const taper = 1.0 - Math.abs(t - 0.52) * 0.72;
        const bladeLen = (2.15 + (f % 2) * 0.30) * taper;
        const bladeWid = 0.96 * taper;

        for (const side of [-1, 1]) {
          const pinna = new THREE.OctahedronGeometry(1, 0);
          pinna.scale(bladeLen, 0.12, bladeWid);
          const leafYaw = -ang + side * (Math.PI * 0.38);
          pinna.rotateZ(0.32 - t * 0.56);
          pinna.rotateY(leafYaw);
          pinna.translate(
            pt.x + perpX * side * (bladeLen * 0.58) + dirX * 0.22,
            pt.y + 0.08,
            pt.z + perpZ * side * (bladeLen * 0.58) + dirZ * 0.22
          );
          gfParts.push(pinna);
        }
      }
      // Broad terminal tip frond at the arching apex
      const tipPt = spineCurve.getPoint(0.98);
      const tipLeaf = new THREE.OctahedronGeometry(1, 0);
      tipLeaf.scale(1.5, 0.12, 0.76);
      tipLeaf.rotateZ(-0.28);
      tipLeaf.rotateY(-ang);
      tipLeaf.translate(tipPt.x + dirX * 0.82, tipPt.y - 0.12, tipPt.z + dirZ * 0.82);
      gfParts.push(tipLeaf);
    }
    this.giantFernGeo = mergeStaticGeos(gfParts);
    for (const p of gfParts) p.dispose();

    this.giantFernMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.52,
      metalness: 0.06,
      emissive: '#1a0c2e',
      emissiveIntensity: 0.2,
      side: THREE.DoubleSide,
    });

    // Western Cascade Maze Cliffs Exotic Flora Geometries & Materials (Images 1 & 2!)
    // 1) Electric-Blue Starburst Palm: slender ringed golden-tan trunk + vivid spiky cyan-cobalt crown!
    const palmTrunkPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, 0.35, 0.02),
      new THREE.Vector3(-0.04, 0.72, -0.03),
      new THREE.Vector3(0, 1.0, 0),
    ];
    this.bluePalmTrunkGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(palmTrunkPts), 7, 0.13, 6, false);
    this.bluePalmTrunkMat = new THREE.MeshStandardMaterial({ color: '#b89e74', roughness: 0.82 });

    const palmCrownParts: THREE.BufferGeometry[] = [];
    // 16 radiating electric-blue sword fronds forming a dramatic starburst crown (Image 2 bottom!)
    for (let f = 0; f < 16; f++) {
      const tier = f < 8 ? 0 : f < 13 ? 1 : 2;
      const countInTier = tier === 0 ? 8 : tier === 1 ? 5 : 3;
      const idx = tier === 0 ? f : tier === 1 ? f - 8 : f - 13;
      const a = (idx / countInTier) * Math.PI * 2 + tier * 0.42;
      const pitch = tier === 0 ? 1.05 : tier === 1 ? 0.62 : 0.22;
      const len = tier === 0 ? 1.65 : tier === 1 ? 1.48 : 1.18;
      const frond = new THREE.ConeGeometry(0.24, len, 4);
      frond.scale(1.0, 1.0, 0.35);
      frond.translate(0, len * 0.5, 0);
      frond.rotateX(pitch);
      frond.rotateY(a);
      palmCrownParts.push(frond);
    }
    this.bluePalmCrownGeo = mergeStaticGeos(palmCrownParts);
    for (const p of palmCrownParts) p.dispose();
    this.bluePalmCrownMat = new THREE.MeshStandardMaterial({
      color: '#20a4f3',
      emissive: '#0c4e94',
      emissiveIntensity: 0.28,
      roughness: 0.42,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    // 2) Glowing Peach-Amber Lantern Blossoms (Image 1 bottom-left foreground!)
    const lanternParts: THREE.BufferGeometry[] = [];
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.3;
      const r = b === 0 ? 0.05 : 0.36;
      const h = b === 0 ? 1.05 : 0.68 + b * 0.14;
      const stem = new THREE.CylinderGeometry(0.035, 0.055, h, 5);
      stem.translate(Math.cos(a) * r, h * 0.5, Math.sin(a) * r);
      lanternParts.push(stem);
      const bulb = new THREE.DodecahedronGeometry(b === 0 ? 0.32 : 0.24, 1);
      bulb.scale(1.05, 0.85, 1.05);
      bulb.translate(Math.cos(a) * r, h + 0.14, Math.sin(a) * r);
      lanternParts.push(bulb);
    }
    this.peachLanternGeo = mergeStaticGeos(lanternParts);
    for (const p of lanternParts) p.dispose();
    this.peachLanternMat = new THREE.MeshStandardMaterial({
      color: '#ffba7a',
      emissive: '#eb7a34',
      emissiveIntensity: 0.44,
      roughness: 0.4,
    });

    // 3) Coral-Salmon Spiky Canyon Agave Rosettes (Images 1 & 2 ground flora!)
    const agaveParts: THREE.BufferGeometry[] = [];
    for (let s = 0; s < 10; s++) {
      const a = (s / 10) * Math.PI * 2;
      const blade = new THREE.ConeGeometry(0.18, 0.95 + (s % 2) * 0.25, 4);
      blade.scale(1.0, 1.0, 0.32);
      blade.translate(0, 0.48, 0);
      blade.rotateX(0.75 + (s % 2) * 0.35);
      blade.rotateY(a);
      agaveParts.push(blade);
    }
    this.coralAgaveGeo = mergeStaticGeos(agaveParts);
    for (const p of agaveParts) p.dispose();
    this.coralAgaveMat = new THREE.MeshStandardMaterial({
      color: '#d97664',
      emissive: '#4d1f19',
      emissiveIntensity: 0.16,
      roughness: 0.58,
      side: THREE.DoubleSide,
    });

    this.initUescCompoundHorizonAssets();
    this.initTitanForestColossi();
    this.initSpireCliffsFeatures();

    // Far-Southeast Blue Crater Lake Exotic Dried Coral & Shoreline Umbrella Geometries (Images 1 & 2!)
    // 1) Sun-bleached pale-pink branching sea-fan coral clusters (Image 1 foreground!)
    const fanParts: THREE.BufferGeometry[] = [];
    for (let b = 0; b < 7; b++) {
      const a = (b / 7) * Math.PI * 2 + 0.2;
      const h = 1.05 + (b % 3) * 0.48;
      const arm = new THREE.CylinderGeometry(0.06, 0.14, h, 5);
      arm.translate(0, h * 0.5, 0);
      arm.rotateZ(0.32 + (b % 2) * 0.24);
      arm.rotateY(a);
      fanParts.push(arm);
      const fork = new THREE.CylinderGeometry(0.04, 0.08, h * 0.55, 5);
      fork.translate(0, h * 0.28, 0);
      fork.rotateZ(-0.38);
      fork.translate(Math.sin(0.38) * h * 0.55, h * 0.52, 0);
      fork.rotateY(a);
      fanParts.push(fork);
    }
    this.driedFanCoralGeo = mergeStaticGeos(fanParts);
    for (const p of fanParts) p.dispose();
    this.driedFanCoralMat = new THREE.MeshStandardMaterial({
      color: '#ebc2c0',
      emissive: '#4d2e36',
      emissiveIntensity: 0.16,
      roughness: 0.78,
    });

    // 2) Fluted pale-peach / bone-cream dried giant cup-coral & rosette bowl reefs (Image 1 center!)
    const cupParts: THREE.BufferGeometry[] = [];
    for (let c = 0; c < 3; c++) {
      const rTop = c === 0 ? 1.15 : 0.72 + c * 0.12;
      const cup = new THREE.CylinderGeometry(rTop, rTop * 0.42, c === 0 ? 1.1 : 0.78, 9, 1, true);
      cup.translate(c === 0 ? 0 : Math.cos(c * 2.2) * 0.85, c === 0 ? 0.55 : 0.38, c === 0 ? 0 : Math.sin(c * 2.2) * 0.85);
      cupParts.push(cup);
    }
    const cupBase = new THREE.DodecahedronGeometry(0.85, 0);
    cupBase.scale(1.3, 0.52, 1.3);
    cupBase.translate(0, 0.22, 0);
    cupParts.push(cupBase);
    this.driedCupCoralGeo = mergeStaticGeos(cupParts);
    for (const p of cupParts) p.dispose();
    this.driedCupCoralMat = new THREE.MeshStandardMaterial({
      color: '#eed6c6',
      emissive: '#423029',
      emissiveIntensity: 0.14,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });

    // 3) Chalky bone-white / lavender-rose fossilized organ-pipe tube coral clusters
    const tubeParts: THREE.BufferGeometry[] = [];
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2;
      const rad = t === 0 ? 0 : 0.34 + (t % 2) * 0.14;
      const h = 0.85 + (t % 3) * 0.55;
      const pipe = new THREE.CylinderGeometry(0.11, 0.15, h, 6);
      pipe.translate(Math.cos(a) * rad, h * 0.5, Math.sin(a) * rad);
      tubeParts.push(pipe);
    }
    this.driedTubeCoralGeo = mergeStaticGeos(tubeParts);
    for (const p of tubeParts) p.dispose();
    this.driedTubeCoralMat = new THREE.MeshStandardMaterial({
      color: '#d8c2ca',
      roughness: 0.8,
    });

    // 4) Iconic Shoreline Pink-and-White Radial Pinwheel Umbrella Stalk (Image 2 sandy shore!)
    const umbParts: THREE.BufferGeometry[] = [];
    const umbStem = new THREE.CylinderGeometry(0.08, 0.13, 1.0, 6);
    umbStem.translate(0, 0.5, 0);
    umbParts.push(umbStem);
    const umbHub = new THREE.CylinderGeometry(0.32, 0.2, 0.14, 8);
    umbHub.translate(0, 1.0, 0);
    umbParts.push(umbHub);
    for (let s = 0; s < 10; s++) {
      const a = (s / 10) * Math.PI * 2;
      const spoke = new THREE.BoxGeometry(1.45, 0.08, 0.14);
      spoke.translate(0.76, 1.02, 0);
      spoke.rotateZ(0.06);
      spoke.rotateY(a);
      umbParts.push(spoke);
    }
    this.craterUmbrellaGeo = mergeStaticGeos(umbParts);
    for (const p of umbParts) p.dispose();
    this.craterUmbrellaMat = new THREE.MeshStandardMaterial({
      color: '#f2b8c6',
      emissive: '#a83e5d',
      emissiveIntensity: 0.28,
      roughness: 0.45,
    });

    this.initBlueCraterFeatures();

    // Dual SW Red Bamboo Fields & Crimson Red Forest Lush Flowering Bushes (Images 1, 2 & 3!)
    const rbParts: THREE.BufferGeometry[] = [];
    for (let l = 0; l < 6; l++) {
      const a = (l / 6) * Math.PI * 2 + (l % 2) * 0.25;
      const r = l === 0 ? 0 : 0.42 + (l % 2) * 0.24;
      const rad = l === 0 ? 0.72 : 0.48 + (l % 3) * 0.14;
      const puff = new THREE.DodecahedronGeometry(rad, 1);
      puff.scale(1.22, 0.78, 1.18);
      puff.translate(Math.cos(a) * r, rad * 0.58 + (l === 0 ? 0.22 : 0.05), Math.sin(a) * r);
      rbParts.push(puff);
    }
    this.redBushGeo = mergeStaticGeos(rbParts);
    for (const p of rbParts) p.dispose();
    this.redBushMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.76,
      metalness: 0.04,
      emissive: '#3b0e18',
      emissiveIntensity: 0.18,
    });

    this.initRedBiomesFeatures();
    this.initLakeForestFeatures();
    this.initCoralCoastFeatures();
    this.initSpireCoastRimFeatures();
    this.initDuneForestFeatures();

    // Northwest Terracotta Dune Desert Alien Flora: Banded Violet-Gold Trumpet Palms & Perforated White Pods (Reference Image!)
    {
      // 1. Striped terracotta-and-cream banded woody stem + dark basal ring root
      const stemCanvas = document.createElement('canvas');
      stemCanvas.width = 16;
      stemCanvas.height = 64;
      const sctx = stemCanvas.getContext('2d')!;
      for (let y = 0; y < 64; y += 8) {
        sctx.fillStyle = (y / 8) % 2 === 0 ? '#c96528' : '#e8caa4';
        sctx.fillRect(0, y, 16, 8);
      }
      const stemTex = new THREE.CanvasTexture(stemCanvas);
      stemTex.wrapS = THREE.RepeatWrapping;
      stemTex.wrapT = THREE.RepeatWrapping;
      stemTex.colorSpace = THREE.SRGBColorSpace;

      const dtStemParts: THREE.BufferGeometry[] = [];
      const mainStalk = new THREE.CylinderGeometry(0.11, 0.22, 1.0, 7);
      mainStalk.translate(0, 0.5, 0);
      dtStemParts.push(mainStalk);
      const baseRing = new THREE.TorusGeometry(0.32, 0.09, 5, 10);
      baseRing.rotateX(Math.PI * 0.5);
      baseRing.translate(0, 0.06, 0);
      dtStemParts.push(baseRing);
      this.desertTrumpetStemGeo = mergeStaticGeos(dtStemParts);
      for (const p of dtStemParts) p.dispose();
      this.desertTrumpetStemMat = new THREE.MeshStandardMaterial({
        map: stemTex,
        color: '#f2b885',
        roughness: 0.78,
      });

      // 2. Radiating cluster of 6 fluted deep indigo-violet & magenta-tipped trumpet cones
      const coneParts: THREE.BufferGeometry[] = [];
      const bloomParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + (i % 2) * 0.18;
        const tilt = i === 0 ? 0.12 : 0.48 + (i % 2) * 0.16;
        const coneH = i === 0 ? 1.15 : 0.98 + (i % 3) * 0.1;
        const cone = new THREE.CylinderGeometry(0.42, 0.1, coneH, 7);
        cone.translate(0, coneH * 0.5, 0);
        cone.rotateZ(tilt);
        cone.rotateY(a);
        coneParts.push(cone);

        // Glowing golden-amber marigold flower cluster bursting right out of each trumpet cone mouth!
        const tipR = Math.sin(tilt) * (coneH + 0.08);
        const tipY = Math.cos(tilt) * (coneH + 0.08);
        const bloom = new THREE.DodecahedronGeometry(0.46, 1);
        bloom.scale(1.18, 0.78, 1.18);
        bloom.translate(Math.cos(-a) * -tipR, tipY, Math.sin(-a) * -tipR);
        bloomParts.push(bloom);
      }
      this.desertTrumpetConeGeo = mergeStaticGeos(coneParts);
      this.desertTrumpetBloomGeo = mergeStaticGeos(bloomParts);
      for (const p of coneParts) p.dispose();
      for (const p of bloomParts) p.dispose();

      this.desertTrumpetConeMat = new THREE.MeshStandardMaterial({
        color: '#4b2a7d',
        emissive: '#381552',
        emissiveIntensity: 0.32,
        roughness: 0.58,
      });
      this.desertTrumpetBloomMat = new THREE.MeshStandardMaterial({
        color: '#f2ac24',
        emissive: '#b85d0b',
        emissiveIntensity: 0.42,
        roughness: 0.52,
      });

      // 3. Perforated Pale Bone-White Alien Geode Pod (crisp dark circular pores on pale ivory shell!)
      const podCanvas = document.createElement('canvas');
      podCanvas.width = 128;
      podCanvas.height = 128;
      const pctx = podCanvas.getContext('2d')!;
      pctx.fillStyle = '#ece8de';
      pctx.fillRect(0, 0, 128, 128);
      const podRand = createSeededRandom(5519);
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 6; col++) {
          const cx = ((col + (row % 2) * 0.5) / 6) * 128;
          const cy = ((row + 0.5) / 5) * 128;
          const rad = 5.8 + podRand() * 2.4;
          pctx.fillStyle = '#25211d';
          pctx.beginPath();
          pctx.arc(cx, cy, rad, 0, Math.PI * 2);
          pctx.fill();
          pctx.strokeStyle = '#9c9586';
          pctx.lineWidth = 1.6;
          pctx.stroke();
        }
      }
      const podTex = new THREE.CanvasTexture(podCanvas);
      podTex.colorSpace = THREE.SRGBColorSpace;
      this.desertPodGeo = new THREE.IcosahedronGeometry(0.68, 1);
      this.desertPodMat = new THREE.MeshStandardMaterial({
        map: podTex,
        color: '#f5f2eb',
        roughness: 0.72,
      });
    }

    this.initDuneDesertFeatures();

    // Southeast Pale-Sand Rocky Desert Weird Alien Flora: Striped Pink-Cyan Totem Stalks & Crimson-Magenta Spiky Rosettes (Reference Image!)
    {
      // 1. Striped fleshy coral-pink & pale-cyan ribbed alien totem cactus stalk (Reference Image far-left!)
      const totCanvas = document.createElement('canvas');
      totCanvas.width = 32;
      totCanvas.height = 64;
      const tctx = totCanvas.getContext('2d')!;
      for (let y = 0; y < 64; y += 8) {
        const band = (y / 8) % 3;
        tctx.fillStyle = band === 0 ? '#c44b6d' : band === 1 ? '#8ec8e2' : '#d67588';
        tctx.fillRect(0, y, 32, 8);
      }
      const totTex = new THREE.CanvasTexture(totCanvas);
      totTex.wrapS = THREE.RepeatWrapping;
      totTex.wrapT = THREE.RepeatWrapping;
      totTex.colorSpace = THREE.SRGBColorSpace;

      const totParts: THREE.BufferGeometry[] = [];
      const colMain = new THREE.CylinderGeometry(0.18, 0.28, 1.0, 7);
      colMain.translate(0, 0.5, 0);
      totParts.push(colMain);
      const colTip = new THREE.SphereGeometry(0.18, 6, 5);
      colTip.translate(0, 1.0, 0);
      totParts.push(colTip);
      const colArm = new THREE.CylinderGeometry(0.11, 0.16, 0.45, 6);
      colArm.rotateZ(0.32);
      colArm.translate(-0.18, 0.42, 0.08);
      totParts.push(colArm);
      this.rockyTotemGeo = mergeStaticGeos(totParts);
      for (const p of totParts) p.dispose();
      this.rockyTotemMat = new THREE.MeshStandardMaterial({
        map: totTex,
        color: '#f2c8d4',
        roughness: 0.7,
      });

      // 2. Spiky radiating magenta-crimson alien broad-leafed rosette shrub (10 splayed blade fronds in 2 tiers!)
      const rosParts: THREE.BufferGeometry[] = [];
      for (let tier = 0; tier < 2; tier++) {
        const blades = tier === 0 ? 7 : 5;
        for (let b = 0; b < blades; b++) {
          const a = (b / blades) * Math.PI * 2 + tier * 0.4;
          const len = tier === 0 ? 1.15 : 0.78;
          const leaf = new THREE.ConeGeometry(0.28, len, 4);
          leaf.scale(1.15, 1.0, 0.25);
          leaf.translate(0, len * 0.5, 0);
          leaf.rotateX(tier === 0 ? 1.02 : 0.55);
          leaf.rotateY(a);
          rosParts.push(leaf);
        }
      }
      this.rockyRosetteGeo = mergeStaticGeos(rosParts);
      for (const p of rosParts) p.dispose();
      this.rockyRosetteMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#38091b',
        emissiveIntensity: 0.22,
        roughness: 0.68,
      });
    }

    this.initRockyDesertFeatures();

    // NNW Crimson Fungal Ravine (`fungal_mycelium`) Procedural Flora & Textures (Reference Images 2, 3 & 4!)
    {
      // 1. Vertical chalk-white-to-crimson veined stalk texture + glowing crown emissive map
      const stalkCanvas = document.createElement('canvas');
      stalkCanvas.width = 128;
      stalkCanvas.height = 256;
      const stCtx = stalkCanvas.getContext('2d')!;
      const emCanvas = document.createElement('canvas');
      emCanvas.width = 128;
      emCanvas.height = 256;
      const emCtx = emCanvas.getContext('2d')!;

      // Base vertical gradient (y=255 -> UV v=0 chalk-white base; y=0 -> UV v=1 crimson-rose flared crown!)
      const colGrad = stCtx.createLinearGradient(0, 256, 0, 0);
      colGrad.addColorStop(0.0, '#e8ebef');
      colGrad.addColorStop(0.38, '#d4d9e2');
      colGrad.addColorStop(0.56, '#c86076');
      colGrad.addColorStop(0.72, '#c81c3e');
      colGrad.addColorStop(0.9, '#e8345c');
      colGrad.addColorStop(1.0, '#f7749c');
      stCtx.fillStyle = colGrad;
      stCtx.fillRect(0, 0, 128, 256);

      const emGrad = emCtx.createLinearGradient(0, 256, 0, 0);
      emGrad.addColorStop(0.0, '#000000');
      emGrad.addColorStop(0.5, '#000000');
      emGrad.addColorStop(0.72, '#6e0c24');
      emGrad.addColorStop(0.9, '#c8204c');
      emGrad.addColorStop(1.0, '#ff8ac4');
      emCtx.fillStyle = emGrad;
      emCtx.fillRect(0, 0, 128, 256);

      // Organic vertical fibrous flutes & creeping downward crimson-scarlet veins into chalk-white lower stalk!
      const texRand = createSeededRandom(9241);
      for (let i = 0; i < 42; i++) {
        const vx = texRand() * 128;
        const w = 1.5 + texRand() * 4.5;
        const reachY = 120 + texRand() * 96; // creeps down into white zone
        const vGrad = stCtx.createLinearGradient(0, 0, 0, reachY);
        vGrad.addColorStop(0.0, 'rgba(130, 10, 34, 0.55)');
        vGrad.addColorStop(0.6, 'rgba(196, 28, 62, 0.62)');
        vGrad.addColorStop(1.0, 'rgba(196, 28, 62, 0.0)');
        stCtx.fillStyle = vGrad;
        stCtx.fillRect(vx, 0, w, reachY);

        if (i % 2 === 0) {
          const eGrad = emCtx.createLinearGradient(0, 0, 0, reachY * 0.85);
          eGrad.addColorStop(0.0, 'rgba(255, 110, 175, 0.55)');
          eGrad.addColorStop(1.0, 'rgba(180, 20, 60, 0.0)');
          emCtx.fillStyle = eGrad;
          emCtx.fillRect(vx, 0, w * 0.7, reachY * 0.85);
        }
      }
      // Subtle pale ivory vertical fiber ridges along lower white stem
      for (let i = 0; i < 36; i++) {
        const fx = texRand() * 128;
        stCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(115, 125, 142, 0.22)';
        stCtx.fillRect(fx, 115 + texRand() * 30, 1.4 + texRand() * 2.2, 140);
      }

      const stalkTex = new THREE.CanvasTexture(stalkCanvas);
      stalkTex.wrapS = THREE.RepeatWrapping;
      stalkTex.wrapT = THREE.ClampToEdgeWrapping;
      stalkTex.colorSpace = THREE.SRGBColorSpace;
      const stalkEmTex = new THREE.CanvasTexture(emCanvas);
      stalkEmTex.wrapS = THREE.RepeatWrapping;
      stalkEmTex.wrapT = THREE.ClampToEdgeWrapping;
      stalkEmTex.colorSpace = THREE.SRGBColorSpace;

      this.fungalStalkMat = new THREE.MeshStandardMaterial({
        map: stalkTex,
        emissiveMap: stalkEmTex,
        emissive: '#ffffff',
        emissiveIntensity: 0.72,
        roughness: 0.44,
        metalness: 0.04,
      });

      // 2. Lacy chalk-white porous mycelium web root-mat texture (Image 2 bottom-right!)
      const webCanvas = document.createElement('canvas');
      webCanvas.width = 256;
      webCanvas.height = 256;
      const wCtx = webCanvas.getContext('2d')!;
      wCtx.clearRect(0, 0, 256, 256);
      const rg = wCtx.createRadialGradient(128, 128, 18, 128, 128, 122);
      rg.addColorStop(0.0, 'rgba(242, 244, 248, 0.98)');
      rg.addColorStop(0.58, 'rgba(224, 229, 236, 0.92)');
      rg.addColorStop(0.84, 'rgba(205, 212, 222, 0.55)');
      rg.addColorStop(1.0, 'rgba(205, 212, 222, 0.0)');
      wCtx.fillStyle = rg;
      wCtx.beginPath();
      wCtx.arc(128, 128, 122, 0, Math.PI * 2);
      wCtx.fill();

      // Punch lacy organic mycelium web pores out of outer web skirt
      const webRand = createSeededRandom(6631);
      wCtx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 88; i++) {
        const ang = webRand() * Math.PI * 2;
        const dist = 34 + webRand() * 82;
        const rad = 3.2 + webRand() * 7.8;
        wCtx.beginPath();
        wCtx.ellipse(
          128 + Math.cos(ang) * dist,
          128 + Math.sin(ang) * dist,
          rad,
          rad * (0.55 + webRand() * 0.55),
          ang,
          0,
          Math.PI * 2
        );
        wCtx.fill();
      }
      wCtx.globalCompositeOperation = 'source-over';
      // Reinforce pale fibrous radiating mycelium root strands
      wCtx.strokeStyle = 'rgba(246, 248, 252, 0.85)';
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2 + (webRand() - 0.5) * 0.14;
        wCtx.lineWidth = 2.0 + webRand() * 2.4;
        wCtx.beginPath();
        wCtx.moveTo(128, 128);
        wCtx.quadraticCurveTo(
          128 + Math.cos(ang + 0.15) * 62,
          128 + Math.sin(ang + 0.15) * 62,
          128 + Math.cos(ang) * (95 + webRand() * 28),
          128 + Math.sin(ang) * (95 + webRand() * 28)
        );
        wCtx.stroke();
      }
      const webTex = new THREE.CanvasTexture(webCanvas);
      webTex.colorSpace = THREE.SRGBColorSpace;
      this.fungalWebBaseMat = new THREE.MeshStandardMaterial({
        map: webTex,
        color: '#eff2f7',
        emissive: '#342c3c',
        emissiveIntensity: 0.16,
        roughness: 0.78,
        metalness: 0.02,
        transparent: true,
        alphaTest: 0.22,
        side: THREE.DoubleSide,
      });

      this.fungalTipGlowMat = new THREE.MeshStandardMaterial({
        color: '#ffe2f3',
        emissive: '#ff70b8',
        emissiveIntensity: 1.55,
        roughness: 0.24,
        metalness: 0.02,
      });

      // 3. Build 2 normalized (height = 1.0) 4-stalk multi-spire cluster templates for chunk-streamed fungal trees!
      const buildFungalClusterVariant = (variantSeed: number): [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry] => {
        const stalkParts: THREE.BufferGeometry[] = [];
        const baseParts: THREE.BufferGeometry[] = [];
        const tipParts: THREE.BufferGeometry[] = [];
        const r = createSeededRandom(variantSeed);

        // Lacy chalk-white ruffled mycelium web root apron draping cleanly down into volcanic soil
        const webCone = new THREE.ConeGeometry(1.75, 0.18, 12, 1, true);
        webCone.translate(0, 0.06, 0);
        baseParts.push(webCone);
        const webCap = new THREE.CircleGeometry(1.65, 12);
        webCap.rotateX(-Math.PI * 0.5);
        webCap.translate(0, 0.03, 0);
        baseParts.push(webCap);
        // 5 flared chalk-white fibrous buttress root tendons hugging stalk cluster base
        for (let b = 0; b < 5; b++) {
          const a = (b / 5) * Math.PI * 2 + variantSeed * 0.3;
          const root = new THREE.CylinderGeometry(0.08, 0.22, 0.22, 5);
          root.rotateZ(0.65);
          root.rotateY(a);
          root.translate(Math.cos(a) * 0.52, 0.07, -Math.sin(a) * 0.52);
          baseParts.push(root);
        }

        // 4 curved organic stalks (1 hero + 1 tall companion + 2 shorter outward-splaying flanking stalks)
        const specs: Array<{ bx: number; bz: number; h: number; br: number; mr: number; nr: number; lx: number; lz: number; prongs: number }> = [
          { bx: 0.05, bz: -0.04, h: 1.0, br: 0.36, mr: 0.23, nr: 0.42, lx: 0.42, lz: 0.18, prongs: 6 },
          { bx: -0.42, bz: 0.26, h: 0.78, br: 0.29, mr: 0.19, nr: 0.34, lx: -0.68, lz: 0.42, prongs: 5 },
          { bx: 0.48, bz: 0.34, h: 0.56, br: 0.24, mr: 0.15, nr: 0.28, lx: 0.85, lz: 0.52, prongs: 5 },
          { bx: -0.18, bz: -0.46, h: 0.44, br: 0.2, mr: 0.13, nr: 0.24, lx: -0.35, lz: -0.82, prongs: 5 },
        ];
        for (let i = 0; i < specs.length; i++) {
          const sp = specs[i];
          const flip = variantSeed % 2 === 0 ? 1 : -1;
          appendCurvedFungalStalk(stalkParts, tipParts, {
            baseX: sp.bx * flip,
            baseZ: sp.bz,
            height: sp.h,
            baseR: sp.br,
            midR: sp.mr,
            neckR: sp.nr,
            leanX: sp.lx * flip + (r() - 0.5) * 0.22,
            leanZ: sp.lz + (r() - 0.5) * 0.22,
            bendX: (r() - 0.5) * 0.32,
            bendZ: (r() - 0.5) * 0.32,
            prongCount: sp.prongs,
            prongScaleH: 0.18 * sp.h,
            prongScaleR: sp.nr * 0.36,
            seed: variantSeed + i * 197,
          });
        }

        const stalkGeo = mergeStaticGeosWithUv(stalkParts);
        const baseGeo = mergeStaticGeosWithUv(baseParts);
        const tipGeo = mergeStaticGeos(tipParts);
        for (const p of stalkParts) p.dispose();
        for (const p of baseParts) p.dispose();
        for (const p of tipParts) p.dispose();
        return [stalkGeo, baseGeo, tipGeo];
      };

      const [st0, bs0, tp0] = buildFungalClusterVariant(4102);
      const [st1, bs1, tp1] = buildFungalClusterVariant(7719);
      this.fungalClusterStalkGeos = [st0, st1];
      this.fungalClusterBaseGeos = [bs0, bs1];
      this.fungalClusterTipGeos = [tp0, tp1];

      // 4. Glowing Crimson Fungal Grass Tuft (9 slender splayed curved blades in 1 lush instanced clump!)
      const fgParts: THREE.BufferGeometry[] = [];
      const fgRand = createSeededRandom(3181);
      for (let b = 0; b < 9; b++) {
        const a = (b / 9) * Math.PI * 2 + (fgRand() - 0.5) * 0.35;
        const h = 0.42 + fgRand() * 0.52;
        const rad = 0.042 + fgRand() * 0.025;
        const blade = new THREE.ConeGeometry(rad, h, 3);
        blade.translate(0, h * 0.48, 0);
        blade.rotateZ(0.16 + fgRand() * 0.34);
        blade.rotateY(a);
        const offR = b === 0 ? 0 : 0.08 + fgRand() * 0.22;
        blade.translate(Math.cos(a) * offR, 0, Math.sin(a) * offR);
        fgParts.push(blade);
      }
      this.fungalGrassGeo = mergeStaticGeos(fgParts);
      for (const p of fgParts) p.dispose();
      this.fungalGrassMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#d61438',
        emissiveIntensity: 0.65,
        roughness: 0.56,
        metalness: 0.04,
      });

      // 5. Tiny Chalk-White / Pale-Blush Micro-Spore Fruiting Flecks speckling the red grass (Images 2 & 3!)
      const wbParts: THREE.BufferGeometry[] = [];
      const wbRand = createSeededRandom(5107);
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2 + wbRand() * 0.4;
        const rOff = s === 0 ? 0 : 0.14 + wbRand() * 0.24;
        const h = 0.16 + wbRand() * 0.22;
        const sx = Math.cos(a) * rOff;
        const sz = Math.sin(a) * rOff;
        const stem = new THREE.CylinderGeometry(0.014, 0.02, h, 4);
        stem.translate(sx, h * 0.5, sz);
        wbParts.push(stem);
        const cap = new THREE.OctahedronGeometry(0.045 + wbRand() * 0.026, 0);
        cap.scale(1.15, 0.85, 1.15);
        cap.translate(sx, h + 0.02, sz);
        wbParts.push(cap);
      }
      this.fungalWhiteBudGeo = mergeStaticGeos(wbParts);
      for (const p of wbParts) p.dispose();
      this.fungalWhiteBudMat = new THREE.MeshStandardMaterial({
        color: '#f7eef2',
        emissive: '#ff96c0',
        emissiveIntensity: 0.52,
        roughness: 0.42,
      });

      // 6. Dark Obsidian-Charcoal Tangled Briar / Thorn-Scrub Mound (Images 2 & 3 foreground!)
      const brParts: THREE.BufferGeometry[] = [];
      const brRand = createSeededRandom(8429);
      for (let t = 0; t < 20; t++) {
        const a = (t / 20) * Math.PI * 2 + (brRand() - 0.5) * 0.25;
        const len = 0.85 + brRand() * 0.95;
        const tilt = 0.48 + brRand() * 0.72;
        const twig = new THREE.CylinderGeometry(0.012, 0.036, len, 4);
        twig.translate(0, len * 0.5, 0);
        twig.rotateZ(tilt);
        twig.rotateY(a);
        const baseR = brRand() * 0.42;
        twig.translate(Math.cos(a) * baseR, 0.04, Math.sin(a) * baseR);
        brParts.push(twig);
        if (t % 2 === 0) {
          const fork = new THREE.CylinderGeometry(0.008, 0.02, len * 0.52, 4);
          fork.translate(0, len * 0.26, 0);
          fork.rotateZ(tilt - 0.36);
          fork.rotateY(a + 0.52);
          fork.translate(
            Math.cos(a) * (baseR + Math.sin(tilt) * len * 0.35),
            Math.cos(tilt) * len * 0.48,
            Math.sin(a) * (baseR + Math.sin(tilt) * len * 0.35)
          );
          brParts.push(fork);
        }
      }
      this.fungalBrambleGeo = mergeStaticGeos(brParts);
      for (const p of brParts) p.dispose();
      this.fungalBrambleMat = new THREE.MeshStandardMaterial({
        color: '#1b1f27',
        roughness: 0.92,
        metalness: 0.04,
      });

      // 7. Stark Charcoal-Black Skeletal Dead Snag bark & crimson root-collar brackets
      this.fungalSnagBarkMat = new THREE.MeshStandardMaterial({
        color: '#161a21',
        roughness: 0.92,
        metalness: 0.06,
      });
      const collarParts: THREE.BufferGeometry[] = [];
      for (let c = 0; c < 4; c++) {
        const a = (c / 4) * Math.PI * 2 + 0.4;
        const shelf = new THREE.DodecahedronGeometry(0.42, 0);
        shelf.scale(1.4, 0.32, 1.1);
        shelf.translate(Math.cos(a) * 0.45, 0.12 + (c % 2) * 0.26, Math.sin(a) * 0.45);
        collarParts.push(shelf);
      }
      this.fungalSnagCollarGeo = mergeStaticGeos(collarParts);
      for (const p of collarParts) p.dispose();

      // 8. Bake GPU-instanced world-LOD templates for BIO-15 Fan-Fern, BIO-16 Shelf-Canopy, BIO-17 Bell-Cap & BIO-18 Micro-Flora!
      const microSharedOpaqueMats = new Map<string, THREE.MeshStandardMaterial>();
      this.fungalFanFernTemplate = bakeGroupToInstancedTemplate(
        createFungalFanFernMesh({ includeGroundPatch: false, includeScaleRunner: false, lod: 'world' }).root
      );
      this.fungalShelfCanopyTemplate = bakeGroupToInstancedTemplate(
        createScarletShelfCanopyMesh({ includeGroundPatch: true, includeScaleRunner: false, lod: 'world' }).root
      );
      this.fungalBellCapTemplate = bakeGroupToInstancedTemplate(
        createVeiledBellCapMesh({
          includeGroundPatch: true,
          includeScaleRunner: false,
          includeBiolumLight: false,
          lod: 'world',
        }).root
      );
      this.fungalMicroFloraTemplates = [
        bakeGroupToInstancedTemplate(
          createScarletCoralAntlerMesh({ includeGroundPatch: true, lod: 'world' }),
          microSharedOpaqueMats
        ),
        bakeGroupToInstancedTemplate(
          createBleedingChaliceCupsMesh({ includeGroundPatch: true, lod: 'world' }),
          microSharedOpaqueMats
        ),
        bakeGroupToInstancedTemplate(
          createCrimsonToadstoolColonyMesh({ includeGroundPatch: true, lod: 'world' }),
          microSharedOpaqueMats
        ),
        bakeGroupToInstancedTemplate(
          createStarVentPuffballsMesh({ includeGroundPatch: true, showSporeMist: false, lod: 'world' }),
          microSharedOpaqueMats
        ),
      ];
    }

    this.initFungalMyceliumFeatures();
    this.initFungalSporeField();

    // Batch-merge all 15 static extended-horizon biome landmark groups by material & freeze static matrices!
    // Cuts ~2,495 individual draw calls down to ~100 merged draw calls with identical 3D visuals & animations.
    for (const g of [
      this.uescTarmacGroup,
      this.uescHeroGroup,
      this.uescDrnGroup,
      this.titanColossiGroup,
      this.spireCliffsGroup,
      this.blueCraterGroup,
      this.redBiomesGroup,
      this.lakeForestGroup,
      this.coralCoastGroup,
      this.coralOceanGroup,
      this.spireCoastRimGroup,
      this.duneForestGroup,
      this.duneDesertGroup,
      this.rockyDesertGroup,
      this.fungalMyceliumGroup,
    ]) {
      if (g) optimizeStaticGroup(g);
    }
  }

  public getFrustum(camera: THREE.PerspectiveCamera): THREE.Frustum {
    camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
    return this.frustum;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    oreNodes: Array<{ gx: number; gz: number }>,
    dt = 0.016,
    chunkPropHp?: Record<string, number>,
    toxicSpireFog?: Record<string, ToxicSpireFogState>
  ): void {
    const frustum = this.getFrustum(camera);
    const px = camera.position.x;
    const pz = camera.position.z;
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);

    // 0. Seamless chunk-streamed terrain tiles (360° immediate preload <= 104m, fog-horizon stream out to 290m)
    this.updateTerrainChunks(px, pz, pcx, pcz, frustum);

    // 0b. Extended-horizon biome landmark visibility + shadow-range culling
    // Visibility radii match actual fog sightlines so distant unseen biomes behind the fog cost 0 draw calls,
    // and shadows only cast when the player is close enough for the ±58m directional shadow box to touch the biome!
    const uescDist = Math.hypot(px - UESC_BASE_CENTER_X, pz - UESC_BASE_CENTER_Z);
    if (this.uescHeroGroup) {
      // Keep the monumental 122m Pinwheel sky-pylons & cobalt wings visible from far across the basin!
      const vis = uescDist <= 950;
      this.uescHeroGroup.visible = vis;
      if (vis) setStaticGroupShadows(this.uescHeroGroup, uescDist <= 190);
    }
    if (this.uescDrnGroup) {
      const vis = uescDist <= 310;
      this.uescDrnGroup.visible = vis;
      if (vis) setStaticGroupShadows(this.uescDrnGroup, uescDist <= 165);
    }
    if (this.uescTarmacGroup) {
      const vis = uescDist <= 420;
      this.uescTarmacGroup.visible = vis;
      if (vis) setStaticGroupShadows(this.uescTarmacGroup, false);
    }
    if (this.uescBeaconMat && uescDist <= 950) {
      this.uescBeaconTime += dt;
      const pulse = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(this.uescBeaconTime * 3.8), 2);
      this.uescBeaconMat.emissiveIntensity = 0.5 + pulse * 1.9;
    }
    if (this.titanColossiGroup) {
      const titanDist = Math.hypot(px - TITAN_FOREST_CENTER_X, pz - TITAN_FOREST_CENTER_Z);
      const vis = titanDist <= 640;
      this.titanColossiGroup.visible = vis;
      if (vis) setStaticGroupShadows(this.titanColossiGroup, titanDist <= 460);
    }
    // Animate global water ripple normal maps every frame so ALL lakes, oceans, rivers & pools shimmer dynamically
    this.waterNormalTex.offset.x = (this.waterNormalTex.offset.x + dt * 0.028) % 1;
    this.waterNormalTex.offset.y = (this.waterNormalTex.offset.y + dt * 0.021) % 1;
    this.worldScaleWaterNormalTex.offset.x = (this.worldScaleWaterNormalTex.offset.x + dt * 0.024) % 1;
    this.worldScaleWaterNormalTex.offset.y = (this.worldScaleWaterNormalTex.offset.y + dt * 0.017) % 1;

    let anyWaterfallVisible = false;
    if (this.spireCliffsGroup) {
      const visible = px >= -1280 && px <= -140 && pz >= -520 && pz <= 620;
      this.spireCliffsGroup.visible = visible;
      if (visible) {
        setStaticGroupShadows(
          this.spireCliffsGroup,
          px >= -1160 && px <= -220 && pz >= -420 && pz <= 500
        );
        anyWaterfallVisible = true;
      }
    }
    if (this.blueCraterGroup) {
      const craterDist = Math.hypot(px - BLUE_CRATER_CENTER_X, pz - BLUE_CRATER_CENTER_Z);
      const visible = craterDist <= 460;
      this.blueCraterGroup.visible = visible;
      if (visible) {
        setStaticGroupShadows(this.blueCraterGroup, craterDist <= 310);
        if (this.blueCraterWaterTex) {
          this.blueCraterWaterTex.offset.x = (this.blueCraterWaterTex.offset.x + dt * 0.012) % 1;
          this.blueCraterWaterTex.offset.y = (this.blueCraterWaterTex.offset.y + dt * 0.009) % 1;
        }
      }
    }
    if (this.redBiomesGroup) {
      const redDist = Math.hypot(px - (RED_FOREST_CENTER_X + 90), pz - (RED_FOREST_CENTER_Z - 70));
      const visible = redDist <= 460;
      this.redBiomesGroup.visible = visible;
      if (visible) {
        setStaticGroupShadows(this.redBiomesGroup, redDist <= 280);
        if (this.redRiverTex) {
          // Gentle downstream flow from Red Bamboo Fields into Red Forest!
          this.redRiverTex.offset.y = (this.redRiverTex.offset.y - dt * 0.14 + 1) % 1;
        }
      }
    }
    if (this.lakeForestGroup) {
      const visible = px >= -780 && px <= 80 && pz >= 220 && pz <= 1360;
      this.lakeForestGroup.visible = visible;
      if (visible) {
        setStaticGroupShadows(
          this.lakeForestGroup,
          px >= -650 && px <= -30 && pz >= 340 && pz <= 1220
        );
        anyWaterfallVisible = true;
        if (this.lakeForestWaterTex) {
          this.lakeForestWaterTex.offset.x = (this.lakeForestWaterTex.offset.x + dt * 0.008) % 1;
          this.lakeForestWaterTex.offset.y = (this.lakeForestWaterTex.offset.y + dt * 0.011) % 1;
        }
      }
    }
    let coralCoastVisible = false;
    if (this.coralCoastGroup) {
      const ccDist = Math.hypot(px - CORAL_COAST_CENTER_X, pz - CORAL_COAST_CENTER_Z);
      const visible = px > 40 && pz < 180 && Math.hypot(px, pz) >= 180;
      this.coralCoastGroup.visible = visible;
      coralCoastVisible = visible;
      if (visible) {
        setStaticGroupShadows(this.coralCoastGroup, ccDist <= 780);
        anyWaterfallVisible = true;
      }
    }
    let coralOceanVisible = false;
    if (this.coralOceanGroup) {
      coralOceanVisible = px > -40 && pz < 180 && Math.hypot(px, pz) >= 120;
      this.coralOceanGroup.visible = coralOceanVisible;
    }
    if ((coralOceanVisible || coralCoastVisible) && this.coralCoastWaterTex) {
      this.coralCoastWaterTex.offset.x = (this.coralCoastWaterTex.offset.x + dt * 0.011) % 1;
      this.coralCoastWaterTex.offset.y = (this.coralCoastWaterTex.offset.y + dt * 0.011) % 1;
    }
    if (this.spireCoastRimGroup) {
      const scDist = Math.hypot(px - SPIRE_COAST_RIM_CENTER_X, pz - SPIRE_COAST_RIM_CENTER_Z);
      const visible = px > -40 && pz < 140 && Math.hypot(px, pz) >= 150;
      this.spireCoastRimGroup.visible = visible;
      if (visible) {
        setStaticGroupShadows(this.spireCoastRimGroup, scDist <= 880);
        anyWaterfallVisible = true;
      }
    }

    if (anyWaterfallVisible) {
      this.cliffAnimTime += dt;
      if (this.cliffWaterfallTex) {
        this.cliffWaterfallTex.offset.y = (this.cliffAnimTime * 0.78) % 1;
      }
      if (this.cliffWaterfallVeilTex) {
        this.cliffWaterfallVeilTex.offset.y = (this.cliffAnimTime * 1.12) % 1;
        this.cliffWaterfallVeilTex.offset.x = Math.sin(this.cliffAnimTime * 0.7) * 0.04;
      }
      for (const puff of this.cliffMistPuffs) {
        if (Math.abs(puff.originX - px) > 300 || Math.abs(puff.originZ - pz) > 300) continue;
        const cycle = (this.cliffAnimTime * puff.speed + puff.phase) % 1;
        puff.sprite.position.set(
          puff.originX + puff.driftX * cycle,
          puff.originY + puff.riseH * cycle,
          puff.originZ + puff.driftZ * cycle
        );
        const s = puff.baseScale * (0.72 + cycle * 1.18);
        puff.sprite.scale.set(s, s * 0.82, 1);
        puff.mat.opacity = Math.sin(cycle * Math.PI) * 0.54;
      }
    }
    if (this.duneForestGroup) {
      const vis = px >= -340 && px <= 540 && pz >= -1380 && pz <= -120;
      this.duneForestGroup.visible = vis;
      if (vis) {
        setStaticGroupShadows(
          this.duneForestGroup,
          px >= -220 && px <= 420 && pz >= -1260 && pz <= -200
        );
      }
    }
    if (this.duneDesertGroup) {
      // Keep colossal NW Dune Desert horizon Arch-Mesas visible across the sweeping dunes while turning off past fog!
      const vis = px >= -1680 && px <= -80 && pz >= -1460 && pz <= 60;
      this.duneDesertGroup.visible = vis;
      if (vis) {
        setStaticGroupShadows(
          this.duneDesertGroup,
          px >= -1520 && px <= -220 && pz >= -1300 && pz <= -80
        );
      }
    }
    if (this.rockyDesertGroup) {
      const visible = px >= 120 && px <= 1650 && pz >= -680 && pz <= 1320;
      this.rockyDesertGroup.visible = visible;
      if (visible) {
        setStaticGroupShadows(
          this.rockyDesertGroup,
          px >= 190 && px <= 1560 && pz >= -580 && pz <= 1220
        );
        if (this.rockyRiverTex) {
          this.rockyRiverTex.offset.y = (this.rockyRiverTex.offset.y - dt * 0.16 + 1) % 1;
        }
      }
    }
    if (this.fungalMyceliumGroup) {
      const vis = px >= -1150 && px <= 180 && pz >= -1650 && pz <= -100;
      this.fungalMyceliumGroup.visible = vis;
      if (vis) {
        setStaticGroupShadows(
          this.fungalMyceliumGroup,
          px >= -980 && px <= 80 && pz >= -1500 && pz <= -200
        );
      }
    }
    this.updateFungalSporeField(px, camera.position.y, pz, dt);

    // 1. Identify candidate chunks in active view frustum (or immediate proximity) not yet loaded
    const toLoad: Array<{ cx: number; cz: number; dist: number; inView: boolean }> = [];

    for (let dz = -LOAD_RADIUS_CHUNKS; dz <= LOAD_RADIUS_CHUNKS; dz++) {
      for (let dx = -LOAD_RADIUS_CHUNKS; dx <= LOAD_RADIUS_CHUNKS; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        if (this.chunks.has(key)) continue;

        const centerX = (cx + 0.5) * CHUNK_SIZE;
        const centerZ = (cz + 0.5) * CHUNK_SIZE;
        const dist = Math.hypot(centerX - px, centerZ - pz);
        if (dist > MACRO_LOD_DIST) continue;

        this.scratchBox.set(
          this.scratchMin.set(cx * CHUNK_SIZE - 8, -4, cz * CHUNK_SIZE - 8),
          this.scratchMax.set((cx + 1) * CHUNK_SIZE + 8, 118, (cz + 1) * CHUNK_SIZE + 8)
        );
        const inView = frustum.intersectsBox(this.scratchBox);

        // Only stream in chunks actively viewed by the player (plus immediate ring <= 44m around player)
        if (inView || dist <= 44) {
          toLoad.push({ cx, cz, dist, inView });
        }
      }
    }

    // Load closest actively-viewed chunks first, capped per frame for zero stutter
    if (toLoad.length > 0) {
      toLoad.sort((a, b) => (a.inView !== b.inView ? (a.inView ? -1 : 1) : a.dist - b.dist));
      const budget = Math.min(MAX_CHUNKS_PER_FRAME, toLoad.length);
      for (let i = 0; i < budget; i++) {
        this.loadChunk(toLoad[i].cx, toLoad[i].cz, oreNodes, chunkPropHp);
      }
    }

    // 1b. Hide any newly destroyed trees, vegetation, or ground rocks inside loaded chunks in O(1)
    if (chunkPropHp) {
      this.syncDestroyedProps(chunkPropHp);
    }

    // 2. Frustum cull, apply 2-tier distance LOD, and unload distant chunks
    let visibleChunks = 0;
    let detailChunks = 0;

    for (const [key, chunk] of this.chunks) {
      const dist = Math.hypot(chunk.centerX - px, chunk.centerZ - pz);
      if (dist > UNLOAD_DIST) {
        this.unloadChunk(key, chunk);
        continue;
      }

      const inView = frustum.intersectsBox(chunk.bounds);
      chunk.root.visible = inView;
      if (inView) {
        visibleChunks++;
        chunk.macroGroup.visible = dist <= MACRO_LOD_DIST;
        const showDetail = dist <= DETAIL_LOD_DIST;
        chunk.detailGroup.visible = showDetail;
        if (showDetail) detailChunks++;

        // Only cast directional shadows for chunks that actually overlap the ±58m sun shadow box!
        // Chunks beyond 76m are mathematically outside the shadow frustum -> skips ~80% of shadow draw calls!
        const shouldCastShadow = dist <= 76;
        if (chunk.castsShadow !== shouldCastShadow) {
          chunk.castsShadow = shouldCastShadow;
          for (let i = 0; i < chunk.shadowCasters.length; i++) {
            chunk.shadowCasters[i].castShadow = shouldCastShadow;
          }
        }
      }

      // Animate proximity sliding doors & interior holo-tables for nearby POIs
      for (const door of chunk.doors) {
        const doorDist = Math.hypot(door.worldX - px, door.worldZ - pz);
        const targetOpen = doorDist < POI_DOOR_TRIGGER_RADIUS ? 1 : 0;
        const speed = targetOpen > door.openAmount ? 7.5 : 4.5;
        door.openAmount += (targetOpen - door.openAmount) * Math.min(1, dt * speed);
        if (Math.abs(door.openAmount - targetOpen) < 0.005) door.openAmount = targetOpen;

        // Slide left & right pneumatic door leaves smoothly apart into wall pockets
        const slideOffset = door.openAmount * 1.38;
        door.leftLeaf.position.x = -0.74 - slideOffset;
        door.rightLeaf.position.x = 0.74 + slideOffset;

        // Flip overhead bulkhead status LED: Acid-Lime when open/approaching, Bio-Teal standby
        const isOpen = door.openAmount > 0.25;
        door.statusMat.color.set(isOpen ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.bioTeal);
        door.statusMat.emissive.set(isOpen ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.bioTeal);

        // Modulate interior PointLight intensity instead of .visible so NUM_POINT_LIGHTS stays constant (zero shader recompiles!)
        door.interiorLight.intensity = inView && doorDist < 34 ? 3.4 : 0;

        // Subtle rotation on interior tactical holo-table display
        if (inView && doorDist < 45) {
          door.holoMesh.rotation.y += dt * 0.9;
        }
      }

      // Animate proximity-triggered BIO-09 Toxic Spore-Chimneys (opening head + swelling green sacs + dense cascading & ground-spreading fog!)
      for (const spire of chunk.toxicSpires) {
        const spDist = Math.hypot(spire.worldX - px, spire.worldZ - pz);
        if (toxicSpireFog !== undefined) {
          const auth = toxicSpireFog[spire.id];
          const targetErupt = auth ? auth.eruptAmount : 0;
          const targetSpread = auth ? auth.fogSpread01 : 0;
          const syncRate = Math.min(1, dt * 8.0);
          spire.eruptAmount += (targetErupt - spire.eruptAmount) * syncRate;
          spire.fogSpread01 += (targetSpread - spire.fogSpread01) * syncRate;
          if (Math.abs(spire.eruptAmount - targetErupt) < 0.002) spire.eruptAmount = targetErupt;
          if (Math.abs(spire.fogSpread01 - targetSpread) < 0.002) spire.fogSpread01 = targetSpread;
        } else {
          const isTriggered = spDist <= spire.triggerRadius;
          const barrierWarm = spire.alwaysVenting && spDist <= 135;
          if (isTriggered) {
            if (spire.alwaysVenting) {
              spire.eruptAmount = Math.max(0.84, spire.eruptAmount);
              spire.fogSpread01 = Math.max(0.86, spire.fogSpread01);
            }
            spire.eruptAmount = Math.min(1, spire.eruptAmount + dt * 0.68);
            if (spire.eruptAmount > 0.22) {
              const feed = Math.min(1, (spire.eruptAmount - 0.15) / 0.65);
              spire.fogSpread01 = Math.min(1, spire.fogSpread01 + dt * 0.115 * feed);
            }
          } else if (barrierWarm) {
            spire.eruptAmount =
              spire.eruptAmount < 0.82
                ? Math.min(0.82, spire.eruptAmount + dt * 1.4)
                : Math.max(0.82, spire.eruptAmount - dt * 0.45);
            spire.fogSpread01 =
              spire.fogSpread01 < 0.85
                ? Math.min(0.85, spire.fogSpread01 + dt * 1.2)
                : Math.max(0.85, spire.fogSpread01 - dt * 0.145);
          } else {
            spire.eruptAmount = Math.max(0, spire.eruptAmount - dt * 0.45);
            spire.fogSpread01 = Math.max(0, spire.fogSpread01 - dt * 0.145);
          }
        }

        const e = spire.eruptAmount;
        const spread = spire.fogSpread01;
        const activeFog = e > 0.01 || spread > 0.01;

        if (!inView && !activeFog) {
          continue;
        }

        spire.animTime += dt * (0.75 + e * 0.65);

        // Animate segmented BIO-09 rig (idle respiration within 95m or whenever erupting)
        if (spDist <= 95 || e > 0.01) {
          applyToxicSpireLiveState(spire.rig, {
            eruptAmount: e,
            animTimeSec: spire.animTime,
            phaseOffset: spire.phaseOffset,
            showGasPlume: false,
          });
        }

        // Layer 1: Dense heavy gas billowing from the top anemone mouth and cascading down toward the ground
        const mouthBaseY = spire.worldY + 4.75 * spire.scale;
        for (let i = 0; i < spire.mouthPuffs.length; i++) {
          const mp = spire.mouthPuffs[i];
          if (e < 0.04 && i >= 3) {
            mp.sprite.visible = false;
            continue;
          }
          mp.sprite.visible = true;
          const rate = mp.speed * (0.45 + e * 0.85);
          const c = (spire.animTime * rate + mp.phase) % 1;
          const swirl = mp.angle + c * (0.9 + e * 0.7) + Math.sin(spire.animTime * 0.7 + i) * 0.22;

          if (e < 0.04) {
            // Subtle dormant wisp curling lazily right above closed bud
            const wr = 0.25 + c * 0.75;
            mp.sprite.position.set(
              spire.worldX + Math.cos(swirl) * wr,
              mouthBaseY + 0.5 + c * 1.45,
              spire.worldZ + Math.sin(swirl) * wr
            );
            const ws = (1.1 + c * 0.9) * spire.scale;
            mp.sprite.scale.set(ws, ws * 0.86, 1);
            mp.mat.opacity = Math.sin(c * Math.PI) * 0.13;
          } else {
            // Heavy gas arches gently up from the open mouth (c: 0..0.32), then sinks heavily onto the ground (0.32..1.0)!
            const outR = (0.28 + Math.pow(c, 0.82) * mp.spreadDist * (0.55 + spread * 0.65)) * spire.scale;
            const wx = spire.worldX + Math.cos(swirl) * outR;
            const wz = spire.worldZ + Math.sin(swirl) * outR;
            const groundY = getTerrainHeight(wx, wz);
            const riseArc = Math.sin(Math.min(1, c / 0.42) * Math.PI * 0.5) * 1.35 * spire.scale;
            const fallT = Math.max(0, (c - 0.24) / 0.76);
            const settleEase = fallT * fallT * (3 - 2 * fallT);
            const wy = (mouthBaseY + riseArc) * (1 - settleEase) + (groundY + 1.15) * settleEase;

            mp.sprite.position.set(wx, wy, wz);
            const sc = mp.baseScale * (0.46 + c * 0.95) * (0.65 + e * 0.45);
            mp.sprite.scale.set(sc * (1 + settleEase * 0.28), sc * (0.92 - settleEase * 0.2), 1);
            mp.mat.opacity = Math.sin(c * Math.PI) * (0.14 + e * 0.48);
          }
        }

        // Layer 2: Dense chartreuse gas venting directly from all 8 swollen green spore sacs & sinking onto the ground
        const showSacs = e > 0.1;
        for (let i = 0; i < spire.sacPuffs.length; i++) {
          const spPuff = spire.sacPuffs[i];
          if (!showSacs) {
            spPuff.sprite.visible = false;
            continue;
          }
          spPuff.sprite.visible = true;
          const sacVis = Math.min(1, (e - 0.1) / 0.35);
          const sacScaleZ = spire.rig.sporeSacs[spPuff.sacIndex]?.sacGroup.scale.z ?? 1.0;
          const sacPulseBoost = 0.85 + Math.max(0, sacScaleZ - 0.86) * 0.95;
          const c = (spire.animTime * spPuff.speed * (0.65 + e * 0.65) + spPuff.phase) % 1;

          const outDist = (0.12 + Math.pow(c, 0.78) * 2.85 * (0.65 + spread * 0.55)) * spire.scale;
          const lateralWobble = Math.sin(spire.animTime * 1.4 + spPuff.phase * 9) * 0.28 * c;
          const wx = spPuff.originX + spPuff.outX * outDist - spPuff.outZ * lateralWobble;
          const wz = spPuff.originZ + spPuff.outZ * outDist + spPuff.outX * lateralWobble;
          const groundY = getTerrainHeight(wx, wz);

          // Heavy gas pours out of the sac and sinks steadily downward into the ground fog carpet!
          const sinkT = c * c * (3 - 2 * c);
          const wy = spPuff.originY * (1 - sinkT) + (groundY + 0.88) * sinkT;

          spPuff.sprite.position.set(wx, wy, wz);
          const sc = spPuff.baseScale * (0.42 + c * 0.92) * sacPulseBoost;
          spPuff.sprite.scale.set(sc * (1 + sinkT * 0.32), sc * (0.9 - sinkT * 0.2), 1);
          spPuff.mat.opacity = Math.min(0.62, Math.sin(c * Math.PI) * 0.52 * sacVis * sacPulseBoost);
        }

        // Layer 3: Thick terrain-hugging ground fog blanket creeping slowly outward (2.4m -> full gasRadius)
        const curRadius = computeToxicSpireFogRadius(spire.gasRadius, spread);
        const showGround = curRadius > 0.1 && spread > 0.02;
        for (let i = 0; i < spire.groundPuffs.length; i++) {
          const gp = spire.groundPuffs[i];
          if (!showGround) {
            gp.sprite.visible = false;
            continue;
          }
          const ringVis = Math.max(0, Math.min(1, (spread - gp.revealStart) / 0.28));
          if (ringVis <= 0.01) {
            gp.sprite.visible = false;
            continue;
          }
          gp.sprite.visible = true;

          const swirl = gp.angle + spire.animTime * gp.swirlSpeed;
          const radialBreath = 1 + Math.sin(spire.animTime * 0.85 + gp.phase * 6.28) * 0.06;
          const distR = curRadius * gp.radialFrac * radialBreath;
          const wx = spire.worldX + Math.cos(swirl) * distR;
          const wz = spire.worldZ + Math.sin(swirl) * distR;
          const groundY = getTerrainHeight(wx, wz);
          const bob = Math.sin(spire.animTime * 0.72 + gp.phase * 6.28) * 0.18;

          gp.sprite.position.set(wx, groundY + gp.heightOffset * (0.65 + 0.35 * spread) + bob, wz);

          // Flattened wide billowing banks so it reads unmistakably as heavy ground-settling fog!
          const sc = gp.baseScale * (0.58 + 0.48 * ringVis) * (0.78 + 0.26 * spread);
          gp.sprite.scale.set(sc * 1.36, sc * 0.72, 1);
          const shimmer = 0.88 + 0.12 * Math.sin(spire.animTime * 1.1 + gp.phase * 12);
          gp.mat.opacity = Math.min(0.72, gp.baseOpacity * ringVis * (0.52 + 0.48 * spread) * shimmer);
        }
      }

      // Animate Northern UESC Base red distress smoke flares (tall vertical drifting crimson smoke plumes!)
      for (const flare of chunk.smokeFlares) {
        flare.animTime += dt;
        if (!inView) continue;
        for (const puff of flare.puffs) {
          const cycle = (flare.animTime * puff.speed + puff.phase) % 1;
          const riseY = 0.8 + cycle * 21.0;
          const sway = Math.sin(flare.animTime * 1.1 + puff.phase * 6.2) * (0.35 + cycle * 1.4);
          puff.sprite.position.set(
            flare.worldX + puff.driftX * cycle * 3.2 + sway,
            flare.worldY + riseY,
            flare.worldZ + puff.driftZ * cycle * 3.2 + sway * 0.45
          );
          const sc = puff.baseScale * (0.48 + cycle * 1.42);
          puff.sprite.scale.set(sc, sc * 1.18, 1);
          const env = Math.sin(cycle * Math.PI);
          puff.mat.opacity = env * (0.62 - cycle * 0.24);
        }
      }
    }

    this.stats.loadedChunks = this.chunks.size;
    this.stats.visibleChunks = visibleChunks;
    this.stats.detailChunks = detailChunks;
  }

  /**
   * Computes a smooth 0..1 overhead forest/jungle canopy density factor around `(wx, wz)`.
   * Automatically ignores trees/bamboo that the player has chopped down or blasted away!
   */
  public getLocalCanopyDensity(wx: number, wz: number, chunkPropHp?: Record<string, number>): number {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcz = Math.floor(wz / CHUNK_SIZE);
    let cover = 0;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const chunk = this.chunks.get(`${pcx + dx},${pcz + dz}`);
        if (!chunk || chunk.canopyPoints.length === 0) continue;
        for (const pt of chunk.canopyPoints) {
          if (pt.propKey && chunkPropHp?.[pt.propKey] === 0) continue;
          const dist = Math.hypot(pt.x - wx, pt.z - wz);
          if (dist >= pt.radius) continue;
          const u = 1 - dist / pt.radius;
          cover += u * u * pt.weight;
        }
      }
    }

    return Math.min(1, cover / 1.05);
  }

  /** Immediately preloads all terrain chunks within 104m around `(wx, wz)` (called on startup for zero frame-0 delay). */
  public preloadTerrainAround(wx: number, wz: number): void {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcz = Math.floor(wz / CHUNK_SIZE);
    const rChunks = Math.ceil(TERRAIN_SYNC_RADIUS / CHUNK_SIZE);
    for (let dz = -rChunks; dz <= rChunks; dz++) {
      for (let dx = -rChunks; dx <= rChunks; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        if (this.terrainChunks.has(key)) continue;
        const centerX = (cx + 0.5) * CHUNK_SIZE;
        const centerZ = (cz + 0.5) * CHUNK_SIZE;
        if (Math.hypot(centerX - wx, centerZ - wz) <= TERRAIN_SYNC_RADIUS + CHUNK_SIZE * 0.5) {
          this.loadTerrainChunk(cx, cz);
        }
      }
    }
  }

  /** Returns only the streamed terrain chunk meshes near `(px, pz)` for ~100x faster CPU ground raycasting! */
  public getNearbyTerrainMeshes(px: number, pz: number, maxRange = 48): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const cutoff = maxRange + CHUNK_SIZE * 0.9;
    for (const tc of this.terrainChunks.values()) {
      if (Math.hypot(tc.centerX - px, tc.centerZ - pz) <= cutoff) {
        out.push(tc.mesh);
      }
    }
    return out;
  }

  /**
   * Returns nearby solid streamed terrain + macro world surfaces (outpost roofs/catwalks, viaducts,
   * rock arches, mesas, boulders, Titan Mega-Trees) within `maxRange` so the Line-Zipper can lock cleanly
   * onto elevated or lower surfaces without snagging on grass/ferns or tree leaves.
   */
  public getNearbyZiplineSurfaces(px: number, pz: number, maxRange = 80): THREE.Object3D[] {
    const out: THREE.Object3D[] = this.getNearbyTerrainMeshes(px, pz, maxRange);
    const cliffCutoff = maxRange + CHUNK_SIZE * 0.9;
    for (const tc of this.terrainChunks.values()) {
      if (tc.cliffSolidMeshes.length === 0 || !tc.cliffGroup?.visible) continue;
      if (Math.hypot(tc.centerX - px, tc.centerZ - pz) <= cliffCutoff) {
        for (const m of tc.cliffSolidMeshes) out.push(m);
      }
    }
    if (this.uescHeroGroup && this.uescHeroGroup.visible && Math.hypot(px - PINWHEEL_CENTER_X, pz - PINWHEEL_CENTER_Z) <= maxRange + 105) {
      out.push(this.uescHeroGroup);
    }
    if (this.uescDrnGroup && this.uescDrnGroup.visible && Math.hypot(px - DRN_COMPLEX_X, pz - DRN_COMPLEX_Z) <= maxRange + 68) {
      out.push(this.uescDrnGroup);
    }
    if (
      this.titanColossiGroup &&
      this.titanColossiGroup.visible &&
      Math.hypot(px - TITAN_FOREST_CENTER_X, pz - TITAN_FOREST_CENTER_Z) <= maxRange + 410
    ) {
      out.push(this.titanColossiGroup);
    }
    if (
      this.spireCliffsGroup &&
      this.spireCliffsGroup.visible &&
      px >= -1100 - maxRange &&
      px <= -320 + maxRange &&
      pz >= -340 - maxRange &&
      pz <= 420 + maxRange
    ) {
      out.push(this.spireCliffsGroup);
    }
    if (
      this.blueCraterGroup &&
      this.blueCraterGroup.visible &&
      Math.hypot(px - BLUE_CRATER_CENTER_X, pz - BLUE_CRATER_CENTER_Z) <= maxRange + 265
    ) {
      out.push(this.blueCraterGroup);
    }
    if (
      this.redBiomesGroup &&
      this.redBiomesGroup.visible &&
      Math.hypot(px - (RED_FOREST_CENTER_X + 90), pz - (RED_FOREST_CENTER_Z - 70)) <= maxRange + 320
    ) {
      out.push(this.redBiomesGroup);
    }
    if (
      this.lakeForestGroup &&
      this.lakeForestGroup.visible &&
      px >= -520 - maxRange &&
      px <= -140 + maxRange &&
      pz >= 360 - maxRange &&
      pz <= 1120 + maxRange
    ) {
      out.push(this.lakeForestGroup);
    }
    if (
      this.coralCoastGroup &&
      this.coralCoastGroup.visible &&
      Math.hypot(px - CORAL_COAST_CENTER_X, pz - CORAL_COAST_CENTER_Z) <= maxRange + 920
    ) {
      out.push(this.coralCoastGroup);
    }
    if (
      this.spireCoastRimGroup &&
      this.spireCoastRimGroup.visible &&
      Math.hypot(px - SPIRE_COAST_RIM_CENTER_X, pz - SPIRE_COAST_RIM_CENTER_Z) <= maxRange + 1020
    ) {
      out.push(this.spireCoastRimGroup);
    }
    if (
      this.duneForestGroup &&
      this.duneForestGroup.visible &&
      px >= -60 - maxRange &&
      px <= 280 + maxRange &&
      pz >= -1140 - maxRange &&
      pz <= -300 + maxRange
    ) {
      out.push(this.duneForestGroup);
    }
    if (
      this.duneDesertGroup &&
      this.duneDesertGroup.visible &&
      px >= -1360 - maxRange &&
      px <= -360 + maxRange &&
      pz >= -1120 - maxRange &&
      pz <= -200 + maxRange
    ) {
      out.push(this.duneDesertGroup);
    }
    if (
      this.rockyDesertGroup &&
      this.rockyDesertGroup.visible &&
      px >= 180 - maxRange &&
      px <= 1520 + maxRange &&
      pz >= -520 - maxRange &&
      pz <= 1180 + maxRange
    ) {
      out.push(this.rockyDesertGroup);
    }
    if (
      this.fungalMyceliumGroup &&
      this.fungalMyceliumGroup.visible &&
      px >= -960 - maxRange &&
      px <= 60 + maxRange &&
      pz >= -1500 - maxRange &&
      pz <= -220 + maxRange
    ) {
      out.push(this.fungalMyceliumGroup);
    }
    const cutoff = maxRange + CHUNK_SIZE * 1.1;
    for (const chunk of this.chunks.values()) {
      if (!chunk.root.visible) continue;
      if (Math.hypot(chunk.centerX - px, chunk.centerZ - pz) > cutoff) continue;
      for (const obj of chunk.ziplineSurfaces) {
        out.push(obj);
      }
    }
    return out;
  }

  private updateTerrainChunks(px: number, pz: number, pcx: number, pcz: number, frustum: THREE.Frustum): void {
    const farQueue: Array<{ cx: number; cz: number; dist: number; inView: boolean }> = [];

    for (let dz = -TERRAIN_LOAD_RADIUS_CHUNKS; dz <= TERRAIN_LOAD_RADIUS_CHUNKS; dz++) {
      for (let dx = -TERRAIN_LOAD_RADIUS_CHUNKS; dx <= TERRAIN_LOAD_RADIUS_CHUNKS; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        if (this.terrainChunks.has(key)) continue;

        const centerX = (cx + 0.5) * CHUNK_SIZE;
        const centerZ = (cz + 0.5) * CHUNK_SIZE;
        const dist = Math.hypot(centerX - px, centerZ - pz);
        if (dist > TERRAIN_LOAD_DIST) continue;

        // Every terrain chunk within 104m around the player loads synchronously -> zero ground gaps ever!
        if (dist <= TERRAIN_SYNC_RADIUS) {
          this.loadTerrainChunk(cx, cz);
          continue;
        }

        this.scratchBox.set(
          this.scratchMin.set(cx * CHUNK_SIZE - 2, -22, cz * CHUNK_SIZE - 2),
          this.scratchMax.set((cx + 1) * CHUNK_SIZE + 2, 118, (cz + 1) * CHUNK_SIZE + 2)
        );
        const inView = frustum.intersectsBox(this.scratchBox);
        farQueue.push({ cx, cz, dist, inView });
      }
    }

    if (farQueue.length > 0) {
      farQueue.sort((a, b) => (a.inView !== b.inView ? (a.inView ? -1 : 1) : a.dist - b.dist));
      const budget = Math.min(MAX_TERRAIN_CHUNKS_PER_FRAME, farQueue.length);
      for (let i = 0; i < budget; i++) {
        this.loadTerrainChunk(farQueue[i].cx, farQueue[i].cz);
      }
    }

    // Frustum-cull & GPU-dispose far terrain chunks beyond TERRAIN_UNLOAD_DIST
    for (const [key, tc] of this.terrainChunks) {
      const dist = Math.hypot(tc.centerX - px, tc.centerZ - pz);
      if (dist > TERRAIN_UNLOAD_DIST) {
        this.scene.remove(tc.mesh);
        tc.mesh.geometry.dispose();
        if (tc.cliffGroup) {
          this.scene.remove(tc.cliffGroup);
          for (const g of tc.cliffGeos) g.dispose();
        }
        this.terrainChunks.delete(key);
        continue;
      }
      const visible = dist <= TERRAIN_SYNC_RADIUS || frustum.intersectsBox(tc.bounds);
      tc.mesh.visible = visible;
      if (tc.cliffGroup) {
        tc.cliffGroup.visible = visible;
        const cast = visible && dist <= 185;
        for (const sm of tc.cliffShadowMeshes) sm.castShadow = cast;
      }
    }
  }

  private loadTerrainChunk(cx: number, cz: number): void {
    const key = `${cx},${cz}`;
    const centerX = (cx + 0.5) * CHUNK_SIZE;
    const centerZ = (cz + 0.5) * CHUNK_SIZE;

    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const normals = new Float32Array(pos.count * 3);
    const colors = new Float32Array(pos.count * 3);

    const colStarter = this.colStarter;
    const colBasalt = this.colBasalt;
    const colMarsh = this.colMarsh;
    const colAmber = this.colAmber;
    const colValleyLush = this.colValleyLush;
    const colCryo = this.colCryo;
    const colToxicMarsh = this.colToxicMarsh;
    const colToxicMud = this.colToxicMud;
    const colToxicMoss = this.colToxicMoss;
    const colUescConcrete = this.colUescConcrete;
    const colTitanForest = this.colTitanForest;
    const colTitanCliff = this.colTitanCliff;
    const colHill = this.colHill;
    const colMountain = this.colMountain;
    const colPeak = this.colPeak;
    const tmp = this.tmpColor;

    // Pre-sample padded (TERRAIN_SEGMENTS + 3)^2 height grid once (225 samples instead of 845 -> 3.75x faster!)
    // Guarantees bit-for-bit identical central-difference normals across every shared chunk border (zero seams).
    const step = CHUNK_SIZE / TERRAIN_SEGMENTS;
    const gridW = TERRAIN_SEGMENTS + 3;
    const baseOriginX = cx * CHUNK_SIZE;
    const baseOriginZ = cz * CHUNK_SIZE;
    const hGrid = this.terrainHeightGrid;
    for (let gz = 0; gz < gridW; gz++) {
      const wz = baseOriginZ + (gz - 1) * step;
      const row = gz * gridW;
      for (let gx = 0; gx < gridW; gx++) {
        hGrid[row + gx] = getTerrainHeight(baseOriginX + (gx - 1) * step, wz);
      }
    }

    let minY = Infinity;
    let maxY = -Infinity;
    const invTwoStep = 1 / (2 * step);
    const uvScale = 76 / 768; // matches original natural terrain texture repeat scale seamlessly

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = lx + centerX;
      const wz = lz + centerZ;
      const gx = Math.round((lx + CHUNK_SIZE * 0.5) / step) + 1;
      const gz = Math.round((lz + CHUNK_SIZE * 0.5) / step) + 1;
      const hIdx = gz * gridW + gx;
      const wy = hGrid[hIdx];

      pos.setXYZ(i, wx, wy, wz);
      uv.setXY(i, wx * uvScale, -wz * uvScale);

      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;

      const dhdx = (hGrid[hIdx + 1] - hGrid[hIdx - 1]) * invTwoStep;
      const dhdz = (hGrid[hIdx + gridW] - hGrid[hIdx - gridW]) * invTwoStep;
      const invLen = 1 / Math.hypot(-dhdx, 1, -dhdz);
      normals[i * 3] = -dhdx * invLen;
      normals[i * 3 + 1] = invLen;
      normals[i * 3 + 2] = -dhdz * invLen;

      // Smooth biome-blended base turf color (zero-allocation hot path)
      const bw = getBiomeWeightsInto(wx, wz, this.terrainBwScratch);
      tmp.setRGB(
        colStarter.r * bw.starter_meadow +
          colBasalt.r * bw.basalt_ridge +
          colMarsh.r * bw.marsh_lagoon +
          colAmber.r * bw.amber_canyon +
          colCryo.r * bw.cryo_timber +
          this.colRedForestFloor.r * bw.red_forest +
          this.colLakeForestGrass.r * bw.lake_forest +
          this.colCoastGrass.r * bw.coral_coast +
          this.colDuneGrass.r * bw.dune_forest +
          this.colDesertSand.r * bw.dune_desert +
          this.colRockySand.r * bw.rocky_desert +
          colToxicMarsh.r * bw.toxic_marsh +
          colUescConcrete.r * bw.uesc_base +
          colTitanForest.r * bw.titan_forest +
          this.colSpireLimestone.r * bw.spire_cliffs +
          this.colCraterBlueMoss.r * bw.blue_crater +
          this.colFungalCarpet.r * bw.fungal_mycelium,
        colStarter.g * bw.starter_meadow +
          colBasalt.g * bw.basalt_ridge +
          colMarsh.g * bw.marsh_lagoon +
          colAmber.g * bw.amber_canyon +
          colCryo.g * bw.cryo_timber +
          this.colRedForestFloor.g * bw.red_forest +
          this.colLakeForestGrass.g * bw.lake_forest +
          this.colCoastGrass.g * bw.coral_coast +
          this.colDuneGrass.g * bw.dune_forest +
          this.colDesertSand.g * bw.dune_desert +
          this.colRockySand.g * bw.rocky_desert +
          colToxicMarsh.g * bw.toxic_marsh +
          colUescConcrete.g * bw.uesc_base +
          colTitanForest.g * bw.titan_forest +
          this.colSpireLimestone.g * bw.spire_cliffs +
          this.colCraterBlueMoss.g * bw.blue_crater +
          this.colFungalCarpet.g * bw.fungal_mycelium,
        colStarter.b * bw.starter_meadow +
          colBasalt.b * bw.basalt_ridge +
          colMarsh.b * bw.marsh_lagoon +
          colAmber.b * bw.amber_canyon +
          colCryo.b * bw.cryo_timber +
          this.colRedForestFloor.b * bw.red_forest +
          this.colLakeForestGrass.b * bw.lake_forest +
          this.colCoastGrass.b * bw.coral_coast +
          this.colDuneGrass.b * bw.dune_forest +
          this.colDesertSand.b * bw.dune_desert +
          this.colRockySand.b * bw.rocky_desert +
          colToxicMarsh.b * bw.toxic_marsh +
          colUescConcrete.b * bw.uesc_base +
          colTitanForest.b * bw.titan_forest +
          this.colSpireLimestone.b * bw.spire_cliffs +
          this.colCraterBlueMoss.b * bw.blue_crater +
          this.colFungalCarpet.b * bw.fungal_mycelium
      );

      // Ancient Titan Forest: dark mossy granite cliff risers framing bright emerald grassy tabletops (Image 4!)
      if (bw.titan_forest > 0.15) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (slopeMag > 0.42) {
          const cliffRockT = Math.min(0.92, (slopeMag - 0.42) * 1.15) * bw.titan_forest;
          tmp.lerp(colTitanCliff, cliffRockT);
        }
      }

      // Western Highland Cliffs: sheer dark-charcoal Spawn-facing escarpment walls, craggy olive-slate canyon walls,
      // lush mossy highland tabletops & warm sandy canyon floors!
      if (bw.spire_cliffs > 0.08) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (slopeMag > 0.38) {
          // Sheer rock cliff walls: dramatic dark craggy charcoal on steep escarpment drops & east face
          const cliffWallT = Math.min(0.98, (slopeMag - 0.38) * 1.15) * Math.min(1, bw.spire_cliffs * 1.6);
          const isSheerEscarpment = slopeMag > 0.88 || wx > SPIRE_CLIFFS_CENTER_X + 77;
          tmp.lerp(isSheerEscarpment ? this.colSpireCliffCharcoal : this.colSpireCliffOlive, cliffWallT);
        } else if (wy < 2.8 || (wy > 23.0 && wy < 26.8)) {
          // Warm sandy canyon floor & reflective waterfall pool shores (both lowland & elevated 24.5m canyon floor)
          const sandT = (wy < 2.8 ? 1 - wy / 2.8 : 1 - Math.abs(wy - 24.8) / 2.0) * bw.spire_cliffs * 0.68;
          tmp.lerp(this.colSpireSand, Math.max(0, sandT));
        } else if (wy > 38) {
          // Patchy sunlit mossy grass clinging to flat elevated highland tabletops, transitioning to crimson Red Forest moss in SW lobe
          const mossPatch = 0.5 + 0.5 * Math.sin(wx * 0.08 + wz * 0.07) * Math.cos(wx * 0.05 - wz * 0.09);
          tmp.lerp(this.colSpireMoss, mossPatch * 0.62 * bw.spire_cliffs);
          if (wz > 55) {
            const redMossT = Math.max(0, Math.min(1, (wz - 55) / 170)) * 0.58 * bw.spire_cliffs;
            tmp.lerp(this.colRedForestFloor, redMossT * (0.45 + 0.55 * mossPatch));
          }
        }
      }

      // Far-Southeast Blue Crater Lake: deep sapphire lakebed, warm pale-pink crescent beaches,
      // cobalt-blue ancient dried seabed moss & dark weathered shale rims (Images 1 & 2!)
      if (bw.blue_crater > 0.12) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (wy < BLUE_CRATER_WATER_Y - 0.18) {
          // Deep indigo-sapphire submerged lakebed
          const bedT = Math.min(1, (BLUE_CRATER_WATER_Y - wy) / 2.2) * bw.blue_crater;
          tmp.lerp(this.colCraterLakeBed, bedT);
        } else if (wy < BLUE_CRATER_WATER_Y + 3.2 && slopeMag < 0.72) {
          // Sweeping pearl-pink & cream sandy beaches ringing the crater lake shoreline (Image 2!)
          const beachBand = 1 - Math.abs(wy - (BLUE_CRATER_WATER_Y + 1.05)) / 2.25;
          const sandT = Math.max(0, Math.min(1, beachBand)) * bw.blue_crater * 0.96;
          tmp.lerp(this.colCraterBeachSand, sandT);
        } else if (slopeMag > 0.36) {
          // Stepped dark slate-blue sedimentary shale risers
          const shaleT = Math.min(0.95, (slopeMag - 0.36) * 1.25) * bw.blue_crater;
          tmp.lerp(this.colCraterShaleCliff, shaleT);
        }
      }

      // Dual SW Red Bamboo Fields & Elevated Crimson Red Forest: dark sheer escarpment rock walls + warm sandy riverbanks!
      if (bw.red_forest > 0.08 || bw.cryo_timber > 0.15) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (bw.red_forest > 0.08 && slopeMag > 0.38) {
          const cliffT = Math.min(0.96, (slopeMag - 0.38) * 1.15) * Math.min(1, bw.red_forest * 1.6);
          const cliffCol = slopeMag > 0.95 ? this.colSpireCliffCharcoal : this.colRedForestCliff;
          tmp.lerp(cliffCol, cliffT);
        } else if (bw.cryo_timber > 0.15 && wy < RED_RIVER_WATER_Y + 0.95) {
          const bankT = Math.max(0, Math.min(1, 1 - Math.abs(wy - RED_RIVER_WATER_Y) / 1.1)) * bw.cryo_timber;
          tmp.lerp(this.colRedRiverBank, bankT * 0.72);
        }
      }

      // Far-SSW Jade Lake Forest: deep emerald lakebed, warm pale-cream sandy shoreline strips & mossy grey flanking cliffs!
      if (bw.lake_forest > 0.12) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (wy < LAKE_FOREST_WATER_Y - 0.15) {
          const bedT = Math.min(1, (LAKE_FOREST_WATER_Y - wy) / 2.0) * bw.lake_forest;
          tmp.lerp(this.colLakeForestBed, bedT);
        } else if (wy < LAKE_FOREST_WATER_Y + 1.8 && slopeMag < 0.65) {
          const band = 1 - Math.abs(wy - (LAKE_FOREST_WATER_Y + 0.55)) / 1.35;
          const sandT = Math.max(0, Math.min(1, band)) * bw.lake_forest * 0.94;
          tmp.lerp(this.colLakeForestSand, sandT);
        } else if (slopeMag > 0.38) {
          const cliffT = Math.min(0.92, (slopeMag - 0.38) * 1.15) * bw.lake_forest;
          tmp.lerp(this.colLakeForestCliff, cliffT);
        }
      }

      // Northeast Spire Coral Coast: shimmering cobalt-turquoise reef seabed, bright golden sandy beaches, emerald island interiors & mossy headland cliffs!
      if (bw.coral_coast > 0.12) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (wy < CORAL_COAST_WATER_Y - 0.18) {
          const reefT = Math.min(1, (CORAL_COAST_WATER_Y - wy) / 1.4) * bw.coral_coast;
          tmp.lerp(this.colCoastReefBed, reefT);
        } else if (wy < CORAL_COAST_WATER_Y + 3.25 && slopeMag < 0.55) {
          const sandFade = Math.max(0, Math.min(1, (CORAL_COAST_WATER_Y + 3.25 - wy) / 1.15));
          tmp.lerp(this.colCoastSand, sandFade * bw.coral_coast * 0.98);
        } else if (slopeMag > 0.38) {
          const cliffT = Math.min(0.92, (slopeMag - 0.38) * 1.15) * bw.coral_coast;
          tmp.lerp(this.colCoastCliff, cliffT);
        }
      }

      // Spire Coast Rock-Spire Surround (`COAST_SPIRE_RIM_POLYGON`): weathered slate coastal cliff walls,
      // lush mossy emerald terrace tabletops & warm golden sandy valleys weaving between towering spires!
      const spireRimT = getCoastSpireRimMask(wx, wz);
      if (spireRimT > 0.12 && bw.coral_coast < 0.55) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        if (slopeMag > 0.32) {
          const cliffT = Math.min(0.94, (slopeMag - 0.32) * 1.25) * spireRimT;
          tmp.lerp(this.colCoastCliff, cliffT);
        } else if (wy < 3.4) {
          const sandT = Math.max(0, Math.min(1, (3.4 - wy) / 1.8)) * spireRimT * 0.85;
          tmp.lerp(this.colCoastSand, sandT);
        } else {
          tmp.lerp(this.colCoastGrass, spireRimT * 0.78);
        }
      }

      // Inland-NE Sunlit Dune Forest: wind-swept pale cream coastal sand dunes & braided sandy dry-wash channels
      // transitioning inland into stepped weathered grey limestone cliff walls topped with bright sage-emerald grass!
      if (bw.dune_forest > 0.12) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        const inlandT = getDuneInlandFactor(wx, wz);
        const wash = getDuneSandWashMask(wx, wz);
        if (slopeMag > 0.34 && inlandT > 0.28) {
          const cliffT = Math.min(0.96, (slopeMag - 0.34) * 1.35) * bw.dune_forest;
          tmp.lerp(this.colDuneCliff, cliffT);
        } else {
          // Wide coastal dune belt (inlandT < 0.48) + braided inland sandy dry washes glow bright pale cream sand!
          const coastalSand = 1 - Math.max(0, Math.min(1, (inlandT - 0.22) / 0.34));
          const washSand = Math.max(0, Math.min(1, (wash - 0.15) / 0.45));
          const sandT = Math.min(1, Math.max(coastalSand, washSand)) * bw.dune_forest;
          if (sandT > 0.02) {
            tmp.lerp(this.colDuneSand, sandT);
          }
        }
      }

      // Northwest Terracotta Dune Desert: luminous peach-copper barchan dune crests & cracked rust-brown sandstone rock plates!
      if (bw.dune_desert > 0.12) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        const rockPlate = getDesertRockPlateMask(wx, wz);
        if (slopeMag > 0.42 || rockPlate > 0.55) {
          const rockT = Math.min(0.92, Math.max((slopeMag - 0.42) * 1.15, (rockPlate - 0.55) * 1.5)) * bw.dune_desert;
          tmp.lerp(this.colDesertRock, rockT);
        } else if (wy > 8.5) {
          const crestT = Math.min(0.85, (wy - 8.5) / 8.0) * bw.dune_desert;
          tmp.lerp(this.colDesertCrest, crestT);
        }
      }

      // Southeast Pale-Sand Rocky Desert: cool slate-blue stream beds & weathered blue-grey rocky cliff ledges!
      if (bw.rocky_desert > 0.12) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        const rwY = getRockyRiverWaterYAt(wz);
        if (wy < rwY - 0.05) {
          const bedT = Math.min(1, (rwY - wy) / 0.85) * bw.rocky_desert;
          tmp.lerp(this.colRockyRiverbed, bedT);
        } else if (slopeMag > 0.34) {
          const stoneT = Math.min(0.92, (slopeMag - 0.34) * 1.3) * bw.rocky_desert;
          tmp.lerp(this.colRockyStone, stoneT);
        }
      }

      // Blighted Gas Marsh: rust-crimson iron-oxide shoreline mudflats & lush mossy olive hummocks
      if (bw.toxic_marsh > 0.15) {
        if (wy < 0.58) {
          const mudT = (1 - wy / 0.58) * bw.toxic_marsh * 0.78;
          tmp.lerp(colToxicMud, mudT);
        } else if (wy > 0.72) {
          const mossT = Math.min(1, (wy - 0.72) / 0.9) * bw.toxic_marsh * 0.62;
          tmp.lerp(colToxicMoss, mossT);
        }
      }

      // NNW Crimson Fungal Ravine: dark wet obsidian-basalt steep slopes & winding ravine trails contrasted
      // against vivid glowing ruby-crimson fungal bloom patches (Reference Images 2, 3 & 4!)
      const fungalCanyonRock = wx < 295 && wz < -195 ? getFungalCanyonRockMask(wx, wz) : 0;
      const fungalCanyonFloor = fungalCanyonRock > 0.02 ? getFungalCanyonFloorMask(wx, wz) : 0;
      if (bw.fungal_mycelium > 0.08 || fungalCanyonRock > 0.05) {
        const slopeMag = Math.hypot(dhdx, dhdz);
        const trail = bw.fungal_mycelium > 0.08 ? getFungalWetTrailMask(wx, wz) : 0;
        if (fungalCanyonRock > 0.05 && (slopeMag > 0.32 || fungalCanyonFloor > 0.25)) {
          const wallT = Math.min(0.96, (slopeMag - 0.32) * 1.45) * fungalCanyonRock;
          const floorT = fungalCanyonFloor * 0.88;
          tmp.lerp(this.colFungalBasalt, Math.max(wallT, floorT));
        } else if (bw.fungal_mycelium > 0.08) {
          if (slopeMag > 0.36 || trail > 0.35) {
            const darkT =
              Math.min(0.95, Math.max((slopeMag - 0.36) * 1.35, (trail - 0.35) * 1.55)) * bw.fungal_mycelium;
            tmp.lerp(this.colFungalBasalt, darkT);
          } else {
            const glowPatch =
              0.5 + 0.5 * Math.sin(wx * 0.075 + wz * 0.065) * Math.cos(wx * 0.045 - wz * 0.08);
            tmp.lerp(this.colFungalGlow, glowPatch * 0.58 * bw.fungal_mycelium);
          }
        }
      }

      if (wy < 4.2 && (bw.amber_canyon > 0.25 || bw.basalt_ridge > 0.25)) {
        const valleyGreenT = (1 - wy / 4.2) * Math.min(1, bw.amber_canyon * 0.65 + bw.basalt_ridge * 0.45);
        tmp.lerp(colValleyLush, valleyGreenT);
      }

      const mtnTintScale = Math.max(
        0,
        1 -
          bw.spire_cliffs * 0.96 -
          bw.blue_crater * 0.88 -
          bw.red_forest * 0.96 -
          bw.lake_forest * 0.78 -
          bw.coral_coast * 0.82 -
          bw.dune_forest * 0.8 -
          bw.dune_desert * 0.88 -
          bw.rocky_desert * 0.88 -
          Math.max(bw.fungal_mycelium, fungalCanyonRock) * 0.88
      );
      if (wy >= 8 && wy < 20) {
        tmp.lerp(colHill, ((wy - 8) / 12) * 0.45 * mtnTintScale);
      } else if (wy >= 20 && wy < 42) {
        tmp.lerp(colMountain, ((wy - 20) / 22) * mtnTintScale);
      } else if (wy >= 42) {
        tmp.lerp(colPeak, Math.min(1, (wy - 42) / 26) * mtnTintScale);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // managed directly by WorldChunkStreamer bounds
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);

    const bounds = new THREE.Box3(
      new THREE.Vector3(cx * CHUNK_SIZE - 5, minY - 6, cz * CHUNK_SIZE - 5),
      new THREE.Vector3((cx + 1) * CHUNK_SIZE + 5, maxY + 8, (cz + 1) * CHUNK_SIZE + 5)
    );

    const cliffCladding = this.buildTerrainChunkCliffCladding(cx, cz, hGrid, minY, maxY);
    if (cliffCladding) {
      this.scene.add(cliffCladding.group);
    }

    this.terrainChunks.set(key, {
      key,
      cx,
      cz,
      centerX,
      centerZ,
      bounds,
      mesh,
      cliffGroup: cliffCladding ? cliffCladding.group : null,
      cliffGeos: cliffCladding ? cliffCladding.geos : [],
      cliffShadowMeshes: cliffCladding ? cliffCladding.shadowMeshes : [],
      cliffSolidMeshes: cliffCladding ? cliffCladding.solidMeshes : [],
    });
  }

  /**
   * Computes biome-matched cliff rock, mid-cliff grassy shelf cap, and cliffside foliage colors
   * for any world coordinate `(wx, wz)`.
   */
  private sampleCliffPalette(
    wx: number,
    wz: number
  ): { rock: THREE.Color; cap: THREE.Color; foliage: THREE.Color; trunk: THREE.Color; treeChance: number } {
    const bw = getBiomeWeights(wx, wz);
    const spireRimT = getCoastSpireRimMask(wx, wz);

    // Weighted sRGB blend of native geological rock & turf tones across all biomes
    let rr = 0;
    let rg = 0;
    let rb = 0;
    let cr = 0;
    let cg = 0;
    let cb = 0;
    let fr = 0;
    let fg = 0;
    let fb = 0;
    let wSum = 0;
    let treeChance = 0;

    const add = (
      w: number,
      rockHex: [number, number, number],
      capHex: [number, number, number],
      folHex: [number, number, number],
      tc: number
    ) => {
      if (w <= 0.001) return;
      rr += rockHex[0] * w;
      rg += rockHex[1] * w;
      rb += rockHex[2] * w;
      cr += capHex[0] * w;
      cg += capHex[1] * w;
      cb += capHex[2] * w;
      fr += folHex[0] * w;
      fg += folHex[1] * w;
      fb += folHex[2] * w;
      treeChance += tc * w;
      wSum += w;
    };

    const isDarkEscarpment = wx < -410 || wx > -278;
    add(
      bw.spire_cliffs,
      isDarkEscarpment ? [0.54, 0.58, 0.62] : [0.64, 0.68, 0.61],
      [0.36, 0.59, 0.27],
      [0.26, 0.52, 0.24],
      0.58
    );
    add(bw.titan_forest, [0.48, 0.54, 0.52], [0.34, 0.58, 0.27], [0.22, 0.48, 0.22], 0.64);
    add(bw.starter_meadow, [0.55, 0.59, 0.58], [0.41, 0.59, 0.3], [0.28, 0.51, 0.24], 0.5);
    add(bw.basalt_ridge, [0.5, 0.54, 0.6], [0.37, 0.48, 0.33], [0.24, 0.42, 0.26], 0.45);
    add(bw.marsh_lagoon, [0.5, 0.56, 0.54], [0.38, 0.56, 0.42], [0.24, 0.46, 0.34], 0.4);
    add(bw.amber_canyon, [0.72, 0.48, 0.33], [0.64, 0.49, 0.32], [0.42, 0.48, 0.26], 0.18);
    add(bw.cryo_timber, [0.52, 0.44, 0.46], [0.58, 0.38, 0.42], [0.56, 0.26, 0.3], 0.42);
    add(bw.red_forest, [0.48, 0.4, 0.44], [0.62, 0.36, 0.42], [0.64, 0.25, 0.3], 0.46);
    add(bw.lake_forest, [0.54, 0.58, 0.53], [0.34, 0.52, 0.29], [0.22, 0.44, 0.24], 0.52);
    add(bw.coral_coast + spireRimT * 0.4, [0.56, 0.62, 0.57], [0.36, 0.6, 0.28], [0.24, 0.5, 0.23], 0.48);
    add(bw.dune_forest, [0.66, 0.68, 0.65], [0.44, 0.58, 0.32], [0.32, 0.48, 0.24], 0.38);
    add(bw.dune_desert, [0.74, 0.46, 0.34], [0.72, 0.56, 0.4], [0.48, 0.46, 0.26], 0.12);
    add(bw.rocky_desert, [0.55, 0.6, 0.66], [0.58, 0.58, 0.48], [0.38, 0.46, 0.3], 0.16);
    add(bw.blue_crater, [0.43, 0.49, 0.59], [0.3, 0.45, 0.7], [0.24, 0.44, 0.62], 0.28);
    add(bw.toxic_marsh, [0.46, 0.47, 0.42], [0.34, 0.45, 0.24], [0.26, 0.38, 0.2], 0.3);
    add(bw.fungal_mycelium, [0.18, 0.21, 0.26], [0.72, 0.14, 0.22], [0.58, 0.14, 0.22], 0.28);
    const fungalWallM = wx < 295 && wz < -195 ? getFungalCanyonRockMask(wx, wz) : 0;
    if (fungalWallM > 0.02) {
      add(fungalWallM * 1.85, [0.16, 0.19, 0.24], [0.68, 0.14, 0.22], [0.54, 0.14, 0.22], 0.22);
    }

    if (wSum < 0.001) {
      wSum = 1;
      rr = 0.5;
      rg = 0.54;
      rb = 0.56;
      cr = 0.35;
      cg = 0.52;
      cb = 0.28;
      fr = 0.25;
      fg = 0.46;
      fb = 0.22;
      treeChance = 0.4;
    }

    const inv = 1 / wSum;
    const rock = new THREE.Color().setRGB(rr * inv, rg * inv, rb * inv, THREE.SRGBColorSpace);
    const cap = new THREE.Color().setRGB(cr * inv, cg * inv, cb * inv, THREE.SRGBColorSpace);
    const foliage = new THREE.Color().setRGB(fr * inv, fg * inv, fb * inv, THREE.SRGBColorSpace);
    const trunk = new THREE.Color('#4d3b2d');
    return { rock, cap, foliage, trunk, treeChance: treeChance * inv };
  }

  /**
   * Appends a transformed, biome-tinted copy of a template BufferGeometry into a flat geometry accumulator
   * (zero intermediate THREE.Mesh allocation, baked into 1 static draw call per material bucket!).
   */
  private appendStampedGeo(
    target: { pos: number[]; norm: number[]; uv: number[]; col: number[]; hasUv: boolean },
    src: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    tint: THREE.Color
  ): void {
    const posAttr = src.attributes.position as THREE.BufferAttribute;
    const normAttr = src.attributes.normal as THREE.BufferAttribute;
    const uvAttr = src.attributes.uv as THREE.BufferAttribute | undefined;
    const colAttr = src.attributes.color as THREE.BufferAttribute | undefined;

    const e = matrix.elements;
    const normalMat = new THREE.Matrix3().getNormalMatrix(matrix);
    const ne = normalMat.elements;
    const tr = tint.r;
    const tg = tint.g;
    const tb = tint.b;

    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      target.pos.push(
        e[0] * px + e[4] * py + e[8] * pz + e[12],
        e[1] * px + e[5] * py + e[9] * pz + e[13],
        e[2] * px + e[6] * py + e[10] * pz + e[14]
      );

      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      let tnx = ne[0] * nx + ne[3] * ny + ne[6] * nz;
      let tny = ne[1] * nx + ne[4] * ny + ne[7] * nz;
      let tnz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const nLen = Math.hypot(tnx, tny, tnz) || 1;
      target.norm.push(tnx / nLen, tny / nLen, tnz / nLen);

      if (target.hasUv) {
        if (uvAttr) target.uv.push(uvAttr.getX(i), uvAttr.getY(i));
        else target.uv.push(0, 0);
      }

      if (colAttr) {
        target.col.push(colAttr.getX(i) * tr, colAttr.getY(i) * tg, colAttr.getZ(i) * tb);
      } else {
        target.col.push(tr, tg, tb);
      }
    }
  }

  /**
   * Builds Satisfactory-style craggy 3D cliff-wall rock cladding and cantilevered mid-cliff grassy
   * rock shelves ("smaller rock land partway up the cliff") with perched scrub/trees for any
   * terrain chunk containing tall steep cliffs. Flat chunks exit immediately with zero overhead!
   */
  private buildTerrainChunkCliffCladding(
    cx: number,
    cz: number,
    hGrid: Float32Array,
    minY: number,
    maxY: number
  ): {
    group: THREE.Group;
    geos: THREE.BufferGeometry[];
    shadowMeshes: THREE.Mesh[];
    solidMeshes: THREE.Mesh[];
  } | null {
    // Fast-path skip for flat/gently rolling chunks (~80%+ of the map = 0 extra meshes & 0 draw calls!)
    if (maxY - minY < 4.8) return null;

    const placements = generateTerrainChunkCliffPlacements(cx, cz, hGrid, minY, maxY);
    if (placements.facades.length === 0 && placements.ledges.length === 0) return null;

    const rockBuf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], col: [] as number[], hasUv: true };
    const capBuf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], col: [] as number[], hasUv: false };
    const folBuf = { pos: [] as number[], norm: [] as number[], uv: [] as number[], col: [] as number[], hasUv: false };

    const mat4 = new THREE.Matrix4();
    const posV = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    const scaleV = new THREE.Vector3();
    const tint = new THREE.Color();

    for (const f of placements.facades) {
      const palette = this.sampleCliffPalette(f.wx, f.wz);
      const facadeGeo = this.cliffFacadeGeos[f.tplIdx % this.cliffFacadeGeos.length];
      posV.set(f.x, f.y, f.z);
      euler.set(f.pitch, f.yaw, f.roll, 'YXZ');
      quat.setFromEuler(euler);
      scaleV.set(f.wallW, f.halfH, f.wallD);
      mat4.compose(posV, quat, scaleV);
      tint.copy(palette.rock).multiplyScalar(f.shadeVar);
      this.appendStampedGeo(rockBuf, facadeGeo, mat4, tint);
    }

    for (const l of placements.ledges) {
      const palette = this.sampleCliffPalette(l.wx, l.wz);
      const ledgeTpl = this.cliffLedgeTemplates[l.tplIdx % this.cliffLedgeTemplates.length];

      posV.set(l.x, l.y, l.z);
      euler.set(l.pitch, l.yaw, l.roll, 'YXZ');
      quat.setFromEuler(euler);
      scaleV.set(l.ledgeW, l.ledgeH, l.ledgeD);
      mat4.compose(posV, quat, scaleV);

      tint.copy(palette.rock).multiplyScalar(l.rockShade);
      this.appendStampedGeo(rockBuf, ledgeTpl.rockGeo, mat4, tint);

      tint.copy(palette.cap).multiplyScalar(l.capShade);
      this.appendStampedGeo(capBuf, ledgeTpl.capGeo, mat4, tint);

      for (const sh of l.shrubs) {
        posV.set(sh.x, sh.y, sh.z);
        euler.set(0, sh.yaw, 0, 'YXZ');
        quat.setFromEuler(euler);
        scaleV.set(sh.scaleX, sh.scaleY, sh.scaleZ);
        mat4.compose(posV, quat, scaleV);
        tint.copy(palette.foliage).multiplyScalar(sh.shadeVar);
        this.appendStampedGeo(
          folBuf,
          sh.isBush ? this.cliffFoliageTemplates.bushGeo : this.cliffFoliageTemplates.grassTuftGeo,
          mat4,
          tint
        );
      }

      if (l.tree) {
        posV.set(l.tree.x, l.tree.y, l.tree.z);
        euler.set(l.tree.pitch, l.tree.yaw, l.tree.roll, 'YXZ');
        quat.setFromEuler(euler);
        scaleV.set(l.tree.scaleX, l.tree.scaleY, l.tree.scaleZ);
        mat4.compose(posV, quat, scaleV);

        this.appendStampedGeo(folBuf, this.cliffFoliageTemplates.cliffTreeTrunkGeo, mat4, palette.trunk);
        tint.copy(palette.foliage).multiplyScalar(l.tree.canopyShade);
        this.appendStampedGeo(folBuf, this.cliffFoliageTemplates.cliffTreeCanopyGeo, mat4, tint);
      }
    }

    if (rockBuf.pos.length === 0) return null;

    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    const geos: THREE.BufferGeometry[] = [];
    const shadowMeshes: THREE.Mesh[] = [];
    const solidMeshes: THREE.Mesh[] = [];

    const finalizeBucket = (
      buf: { pos: number[]; norm: number[]; uv: number[]; col: number[]; hasUv: boolean },
      mat: THREE.Material,
      castShadow: boolean,
      isSolid: boolean
    ) => {
      if (buf.pos.length === 0) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
      if (buf.hasUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
      g.computeBoundingSphere();
      geos.push(g);

      const m = new THREE.Mesh(g, mat);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      group.add(m);
      if (castShadow) shadowMeshes.push(m);
      if (isSolid) solidMeshes.push(m);
    };

    finalizeBucket(rockBuf, this.cliffRockMat, true, true);
    finalizeBucket(capBuf, this.cliffCapMat, false, true);
    finalizeBucket(folBuf, this.cliffFoliageMat, false, false);

    return { group, geos, shadowMeshes, solidMeshes };
  }

  /** Returns destructible InstancedMeshes from chunks near `(px, pz)` for fast 60 FPS harvest raycasting. */
  public getNearbyHarvestableMeshes(px: number, pz: number, maxRange = 64): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [];
    const cutoff = maxRange + CHUNK_SIZE * 0.9;
    for (const chunk of this.chunks.values()) {
      if (!chunk.root.visible) continue;
      if (Math.hypot(chunk.centerX - px, chunk.centerZ - pz) > cutoff) continue;
      for (const m of chunk.harvestableMeshes) {
        if (m.parent?.visible !== false) out.push(m);
      }
    }
    return out;
  }

  private syncDestroyedProps(chunkPropHp: Record<string, number>): void {
    const dirtyMeshes = new Set<THREE.InstancedMesh>();
    for (const [propKey, hp] of Object.entries(chunkPropHp)) {
      if (hp > 0) continue;
      const colonIdx = propKey.indexOf(':');
      if (colonIdx <= 0) continue;
      const chunkKey = propKey.slice(0, colonIdx);
      const chunk = this.chunks.get(chunkKey);
      if (!chunk || chunk.appliedDestroyed.has(propKey)) continue;
      chunk.appliedDestroyed.add(propKey);
      const bindings = chunk.propInstances.get(propKey);
      if (!bindings) continue;
      for (const b of bindings) {
        b.mesh.setMatrixAt(b.index, this.zeroMatrix);
        const metas = b.mesh.userData.chunkPropMeta as Array<ChunkPropHitMeta | null> | undefined;
        if (metas) metas[b.index] = null;
        dirtyMeshes.add(b.mesh);
      }
    }
    for (const mesh of dirtyMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private loadChunk(
    cx: number,
    cz: number,
    oreNodes: Array<{ gx: number; gz: number }>,
    chunkPropHp?: Record<string, number>
  ): void {
    const key = `${cx},${cz}`;
    const content = generateChunkContent(cx, cz, oreNodes);

    const root = new THREE.Group();
    const macroGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(macroGroup);
    root.add(detailGroup);
    const disposables: Array<THREE.BufferGeometry | THREE.InstancedMesh | THREE.Material> = [];
    const harvestableMeshes: THREE.InstancedMesh[] = [];
    const ziplineSurfaces: THREE.Object3D[] = [];
    const propInstances = new Map<string, Array<{ mesh: THREE.InstancedMesh; index: number }>>();
    const appliedDestroyed = new Set<string>();
    const canopyPoints: CanopyPoint[] = [];

    for (let i = 0; i < content.canopyTrees.length; i++) {
      const t = content.canopyTrees[i];
      canopyPoints.push({
        x: t.x,
        z: t.z,
        radius: 8.5 + t.crownScale * 4.8,
        weight: 0.48,
        propKey: chunkPropKey(cx, cz, 'tree', i),
      });
    }
    for (let i = 0; i < content.bambooClusters.length; i++) {
      const b = content.bambooClusters[i];
      canopyPoints.push({
        x: b.x,
        z: b.z,
        radius: 7.5 + b.scaleX * 3.6,
        weight: 0.4,
        propKey: chunkPropKey(cx, cz, 'bamboo', i),
      });
    }
    for (const lm of content.landmarks) {
      if (lm.kind === 'titan_tree') {
        canopyPoints.push({
          x: lm.x,
          z: lm.z,
          radius: 19 * (lm.scale || 1),
          weight: 0.85,
        });
      } else if (lm.kind === 'crimson_cairn_grove') {
        canopyPoints.push({
          x: lm.x,
          z: lm.z,
          radius: 15 * (lm.scale || 1),
          weight: 0.65,
        });
      }
    }

    const registerPropBinding = (pKey: string, mesh: THREE.InstancedMesh, index: number) => {
      let arr = propInstances.get(pKey);
      if (!arr) {
        arr = [];
        propInstances.set(pKey, arr);
      }
      arr.push({ mesh, index });
    };

    const isDestroyed = (pKey: string): boolean => {
      if (chunkPropHp && chunkPropHp[pKey] === 0) {
        appliedDestroyed.add(pKey);
        return true;
      }
      return false;
    };

    // --- Detail LOD: Batched Instanced Grass Blades (1 draw call for the whole chunk!) ---
    if (content.grass.length > 0) {
      const grassInst = new THREE.InstancedMesh(this.bladeGeo, this.grassMat, content.grass.length);
      for (let i = 0; i < content.grass.length; i++) {
        const g = content.grass[i];
        this.dummy.position.set(g.x, g.y, g.z);
        this.dummy.rotation.set(g.leanX, g.rotY, g.leanZ);
        this.dummy.scale.set(g.sx, g.sy, g.sx);
        this.dummy.updateMatrix();
        grassInst.setMatrixAt(i, this.dummy.matrix);
      }
      grassInst.instanceMatrix.needsUpdate = true;
      grassInst.frustumCulled = false;
      detailGroup.add(grassInst);
      disposables.push(grassInst);
    }

    // --- Detail LOD: Batched Instanced Multi-Frond Ferns (1 draw call with biome tinting — ALL harvestable!) ---
    if (content.ferns.length > 0) {
      const fernInst = new THREE.InstancedMesh(this.fernGeo, this.fernMat, content.ferns.length);
      const fernMeta: Array<ChunkPropHitMeta | null> = new Array(content.ferns.length);
      for (let i = 0; i < content.ferns.length; i++) {
        const f = content.ferns[i];
        const pKey = chunkPropKey(cx, cz, 'fern', i);
        if (isDestroyed(pKey)) {
          fernInst.setMatrixAt(i, this.zeroMatrix);
          fernMeta[i] = null;
        } else {
          this.dummy.position.set(f.x, f.y, f.z);
          this.dummy.rotation.set(0, f.rotY, 0);
          this.dummy.scale.set(f.scale, f.scale * 0.9, f.scale);
          this.dummy.updateMatrix();
          fernInst.setMatrixAt(i, this.dummy.matrix);
          fernMeta[i] = {
            propKey: pKey,
            kind: 'fern',
            maxHp: getChunkPropMaxHp('fern', f.scale),
            label: 'Woodland Fern',
            x: f.x,
            y: f.y,
            z: f.z,
          };
          registerPropBinding(pKey, fernInst, i);
        }
        fernInst.setColorAt(i, FERN_TINT_PALETTE[f.tint % FERN_TINT_PALETTE.length]);
      }
      fernInst.instanceMatrix.needsUpdate = true;
      if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
      fernInst.computeBoundingSphere();
      fernInst.frustumCulled = false;
      fernInst.userData.chunkPropMeta = fernMeta;
      detailGroup.add(fernInst);
      harvestableMeshes.push(fernInst);
      disposables.push(fernInst);
    }

    // --- Macro LOD: GPU-Instanced Dense Forest Canopy & Understory Trees (by species — ALL destructible!) ---
    if (content.canopyTrees.length > 0) {
      const indexedTrees = content.canopyTrees.map((t, origIdx) => ({ t, origIdx }));
      const umbrellaList = indexedTrees.filter((e) => e.t.style === 'umbrella');
      const pineList = indexedTrees.filter((e) => e.t.style === 'pine');
      const crimsonList = indexedTrees.filter((e) => e.t.style === 'crimson');
      const snagList = indexedTrees.filter((e) => e.t.style === 'dead_snag');
      const fungalSnagList = indexedTrees.filter((e) => e.t.style === 'fungal_snag');

      const spawnTreeBatch = (
        list: typeof indexedTrees,
        trunkGeo: THREE.BufferGeometry,
        crownGeo: THREE.BufferGeometry,
        barkMat: THREE.MeshStandardMaterial,
        crownHeightFrac: number,
        speciesLabel: string
      ) => {
        if (list.length === 0) return;
        const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
        const crowns = new THREE.InstancedMesh(crownGeo, this.foliageTintMat, list.length);
        const trunkMeta: Array<ChunkPropHitMeta | null> = new Array(list.length);
        const crownMeta: Array<ChunkPropHitMeta | null> = new Array(list.length);
        for (let i = 0; i < list.length; i++) {
          const { t, origIdx } = list[i];
          const pKey = chunkPropKey(cx, cz, 'tree', origIdx);
          if (isDestroyed(pKey)) {
            trunks.setMatrixAt(i, this.zeroMatrix);
            crowns.setMatrixAt(i, this.zeroMatrix);
            trunkMeta[i] = null;
            crownMeta[i] = null;
          } else {
            const trunkW = Math.max(0.8, t.height / 11.5);
            this.dummy.position.set(t.x, t.y - 0.15, t.z);
            this.dummy.rotation.set(0, t.rotY, 0);
            this.dummy.scale.set(trunkW, t.height, trunkW);
            this.dummy.updateMatrix();
            trunks.setMatrixAt(i, this.dummy.matrix);

            this.dummy.position.set(t.x, t.y + t.height * crownHeightFrac, t.z);
            this.dummy.rotation.set(0, t.rotY * 1.37, 0);
            this.dummy.scale.set(t.crownScale, t.crownScale, t.crownScale);
            this.dummy.updateMatrix();
            crowns.setMatrixAt(i, this.dummy.matrix);

            const meta: ChunkPropHitMeta = {
              propKey: pKey,
              kind: 'tree',
              maxHp: getChunkPropMaxHp('tree', t.height),
              label: speciesLabel,
              x: t.x,
              y: t.y,
              z: t.z,
            };
            trunkMeta[i] = meta;
            crownMeta[i] = meta;
            registerPropBinding(pKey, trunks, i);
            registerPropBinding(pKey, crowns, i);
          }
          crowns.setColorAt(i, CANOPY_TINT_PALETTE[t.tint % CANOPY_TINT_PALETTE.length]);
        }
        trunks.instanceMatrix.needsUpdate = true;
        trunks.computeBoundingSphere();
        trunks.castShadow = true;
        trunks.receiveShadow = true;
        trunks.frustumCulled = false;
        trunks.userData.chunkPropMeta = trunkMeta;
        macroGroup.add(trunks);
        harvestableMeshes.push(trunks);
        disposables.push(trunks);

        crowns.instanceMatrix.needsUpdate = true;
        if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
        crowns.computeBoundingSphere();
        crowns.castShadow = true;
        crowns.receiveShadow = true;
        crowns.frustumCulled = false;
        crowns.userData.chunkPropMeta = crownMeta;
        macroGroup.add(crowns);
        harvestableMeshes.push(crowns);
        disposables.push(crowns);
      };

      spawnTreeBatch(umbrellaList, this.umbrellaTrunkGeo, this.umbrellaCrownGeo, this.barkDarkMat, 0.84, 'Canopy Tree');
      spawnTreeBatch(pineList, this.pineTrunkGeo, this.pineCrownGeo, this.barkDarkMat, 0.68, 'Alpine Pine');
      spawnTreeBatch(crimsonList, this.crimsonTrunkGeo, this.crimsonCrownGeo, this.barkPaleMat, 0.88, 'Crimson Tree');
      spawnTreeBatch(snagList, this.deadSnagTrunkGeo, this.deadSnagCrownGeo, this.barkDarkMat, 0.72, 'Marsh Snag');
      spawnTreeBatch(
        fungalSnagList,
        this.deadSnagTrunkGeo,
        this.fungalSnagCollarGeo,
        this.fungalSnagBarkMat,
        0.04,
        'Charred Ravine Snag'
      );
    }

    // --- Macro/Detail LOD: Dense Vertical Crimson Bamboo Stalk Thickets (ALL destructible!) ---
    if (content.bambooClusters.length > 0) {
      const bmInst = new THREE.InstancedMesh(this.bambooGeo, this.bambooTintMat, content.bambooClusters.length);
      const bmMeta: Array<ChunkPropHitMeta | null> = new Array(content.bambooClusters.length);
      for (let i = 0; i < content.bambooClusters.length; i++) {
        const b = content.bambooClusters[i];
        const pKey = chunkPropKey(cx, cz, 'bamboo', i);
        if (isDestroyed(pKey)) {
          bmInst.setMatrixAt(i, this.zeroMatrix);
          bmMeta[i] = null;
        } else {
          this.dummy.position.set(b.x, b.y - 0.1, b.z);
          this.dummy.rotation.set(0, b.rotY, 0);
          this.dummy.scale.set(b.scaleX, b.scaleY, b.scaleX);
          this.dummy.updateMatrix();
          bmInst.setMatrixAt(i, this.dummy.matrix);
          bmMeta[i] = {
            propKey: pKey,
            kind: 'bamboo',
            maxHp: getChunkPropMaxHp('bamboo', b.scaleY),
            label: 'Bamboo Thicket',
            x: b.x,
            y: b.y,
            z: b.z,
          };
          registerPropBinding(pKey, bmInst, i);
        }
        bmInst.setColorAt(i, BAMBOO_TINT_PALETTE[b.tint % BAMBOO_TINT_PALETTE.length]);
      }
      bmInst.instanceMatrix.needsUpdate = true;
      if (bmInst.instanceColor) bmInst.instanceColor.needsUpdate = true;
      bmInst.computeBoundingSphere();
      bmInst.castShadow = true;
      bmInst.frustumCulled = false;
      bmInst.userData.chunkPropMeta = bmMeta;
      macroGroup.add(bmInst);
      harvestableMeshes.push(bmInst);
      disposables.push(bmInst);
    }

    // --- Macro/Detail LOD: Alien Branching Violet/Indigo Coral Clusters (ALL destructible!) ---
    if (content.coralClusters.length > 0) {
      const crInst = new THREE.InstancedMesh(this.coralGeo, this.coralTintMat, content.coralClusters.length);
      const crMeta: Array<ChunkPropHitMeta | null> = new Array(content.coralClusters.length);
      for (let i = 0; i < content.coralClusters.length; i++) {
        const c = content.coralClusters[i];
        const pKey = chunkPropKey(cx, cz, 'coral', i);
        if (isDestroyed(pKey)) {
          crInst.setMatrixAt(i, this.zeroMatrix);
          crMeta[i] = null;
        } else {
          this.dummy.position.set(c.x, c.y - 0.08, c.z);
          this.dummy.rotation.set(c.leanX, c.rotY, c.leanZ);
          this.dummy.scale.setScalar(c.scale);
          this.dummy.updateMatrix();
          crInst.setMatrixAt(i, this.dummy.matrix);
          crMeta[i] = {
            propKey: pKey,
            kind: 'coral',
            maxHp: getChunkPropMaxHp('coral', c.scale),
            label: 'Alien Coral Cluster',
            x: c.x,
            y: c.y,
            z: c.z,
          };
          registerPropBinding(pKey, crInst, i);
        }
        crInst.setColorAt(i, CORAL_TINT_PALETTE[c.tint % CORAL_TINT_PALETTE.length]);
      }
      crInst.instanceMatrix.needsUpdate = true;
      if (crInst.instanceColor) crInst.instanceColor.needsUpdate = true;
      crInst.computeBoundingSphere();
      crInst.castShadow = true;
      crInst.frustumCulled = false;
      crInst.userData.chunkPropMeta = crMeta;
      macroGroup.add(crInst);
      harvestableMeshes.push(crInst);
      disposables.push(crInst);
    }

    // --- Ancient Titan Forest: GPU-Instanced Bioluminescent Blue Giant Mushrooms (Solid Gilled Undersides!) ---
    if (content.blueShrooms.length > 0) {
      const stemInst = new THREE.InstancedMesh(this.shroomStemGeo, this.shroomStemMat, content.blueShrooms.length);
      const capInst = new THREE.InstancedMesh(this.shroomCapGeo, this.shroomCapMat, content.blueShrooms.length);
      const gillInst = new THREE.InstancedMesh(this.shroomGillGeo, this.shroomGillMat, content.blueShrooms.length);
      for (let i = 0; i < content.blueShrooms.length; i++) {
        const sh = content.blueShrooms[i];
        this.dummy.position.set(sh.x, sh.y - 0.08, sh.z);
        this.dummy.rotation.set(sh.leanX, sh.rotY, sh.leanZ);
        this.dummy.scale.set(sh.capScale * 0.9, sh.height, sh.capScale * 0.9);
        this.dummy.updateMatrix();
        stemInst.setMatrixAt(i, this.dummy.matrix);

        // Place fluted glowing cap + solid sculpted underside gills cleanly at top of tilted stalk
        const topX = sh.x + Math.sin(sh.leanZ) * -sh.height * 0.95;
        const topZ = sh.z + Math.sin(sh.leanX) * sh.height * 0.95;
        const topY = sh.y + sh.height * Math.cos(Math.hypot(sh.leanX, sh.leanZ)) - 0.14;
        this.dummy.position.set(topX, topY, topZ);
        this.dummy.rotation.set(sh.leanX * 0.7, sh.rotY, sh.leanZ * 0.7);
        this.dummy.scale.setScalar(sh.capScale);
        this.dummy.updateMatrix();
        capInst.setMatrixAt(i, this.dummy.matrix);
        gillInst.setMatrixAt(i, this.dummy.matrix);
      }
      stemInst.instanceMatrix.needsUpdate = true;
      stemInst.computeBoundingSphere();
      stemInst.frustumCulled = false;
      capInst.instanceMatrix.needsUpdate = true;
      capInst.computeBoundingSphere();
      capInst.castShadow = true;
      capInst.frustumCulled = false;
      gillInst.instanceMatrix.needsUpdate = true;
      gillInst.computeBoundingSphere();
      gillInst.frustumCulled = false;
      macroGroup.add(stemInst);
      macroGroup.add(capInst);
      macroGroup.add(gillInst);
      disposables.push(stemInst, capInst, gillInst);
    }

    // --- Ancient Titan Forest: GPU-Instanced Giant Deep-Violet Broad-Leafed Alien Megaplants ---
    if (content.violetPlants.length > 0) {
      const vpInst = new THREE.InstancedMesh(this.violetPlantGeo, this.violetPlantMat, content.violetPlants.length);
      for (let i = 0; i < content.violetPlants.length; i++) {
        const vp = content.violetPlants[i];
        this.dummy.position.set(vp.x, vp.y - 0.15, vp.z);
        this.dummy.rotation.set(0, vp.rotY, 0);
        this.dummy.scale.setScalar(vp.scale);
        this.dummy.updateMatrix();
        vpInst.setMatrixAt(i, this.dummy.matrix);
        vpInst.setColorAt(i, VIOLET_PLANT_TINT_PALETTE[vp.tint % VIOLET_PLANT_TINT_PALETTE.length]);
      }
      vpInst.instanceMatrix.needsUpdate = true;
      if (vpInst.instanceColor) vpInst.instanceColor.needsUpdate = true;
      vpInst.computeBoundingSphere();
      vpInst.castShadow = true;
      vpInst.receiveShadow = true;
      vpInst.frustumCulled = false;
      macroGroup.add(vpInst);
      disposables.push(vpInst);
    }

    // --- Ancient Titan Forest: GPU-Instanced Gigantically Proportioned Sweeping Alien Titan Ferns (8–14.5m tall!) ---
    if (content.giantFerns.length > 0) {
      const gfInst = new THREE.InstancedMesh(this.giantFernGeo, this.giantFernMat, content.giantFerns.length);
      for (let i = 0; i < content.giantFerns.length; i++) {
        const gf = content.giantFerns[i];
        this.dummy.position.set(gf.x, gf.y - 0.18, gf.z);
        this.dummy.rotation.set(0, gf.rotY, 0);
        this.dummy.scale.setScalar(gf.scale);
        this.dummy.updateMatrix();
        gfInst.setMatrixAt(i, this.dummy.matrix);
        gfInst.setColorAt(i, GIANT_FERN_TINT_PALETTE[gf.tint % GIANT_FERN_TINT_PALETTE.length]);
      }
      gfInst.instanceMatrix.needsUpdate = true;
      if (gfInst.instanceColor) gfInst.instanceColor.needsUpdate = true;
      gfInst.computeBoundingSphere();
      gfInst.castShadow = true;
      gfInst.receiveShadow = true;
      gfInst.frustumCulled = false;
      macroGroup.add(gfInst);
      disposables.push(gfInst);
    }

    // --- Western Cascade Maze Cliffs: GPU-Instanced Electric-Blue Starburst Palms (Image 2!) ---
    if (content.bluePalms.length > 0) {
      const trunkInst = new THREE.InstancedMesh(this.bluePalmTrunkGeo, this.bluePalmTrunkMat, content.bluePalms.length);
      const crownInst = new THREE.InstancedMesh(this.bluePalmCrownGeo, this.bluePalmCrownMat, content.bluePalms.length);
      for (let i = 0; i < content.bluePalms.length; i++) {
        const bp = content.bluePalms[i];
        this.dummy.position.set(bp.x, bp.y - 0.12, bp.z);
        this.dummy.rotation.set(bp.leanX, bp.rotY, bp.leanZ);
        this.dummy.scale.set(bp.crownScale * 0.92, bp.height, bp.crownScale * 0.92);
        this.dummy.updateMatrix();
        trunkInst.setMatrixAt(i, this.dummy.matrix);

        const topX = bp.x + Math.sin(bp.leanZ) * -bp.height * 0.95;
        const topZ = bp.z + Math.sin(bp.leanX) * bp.height * 0.95;
        const topY = bp.y + bp.height * Math.cos(Math.hypot(bp.leanX, bp.leanZ)) - 0.15;
        this.dummy.position.set(topX, topY, topZ);
        this.dummy.rotation.set(bp.leanX * 0.65, bp.rotY, bp.leanZ * 0.65);
        this.dummy.scale.setScalar(bp.crownScale);
        this.dummy.updateMatrix();
        crownInst.setMatrixAt(i, this.dummy.matrix);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      trunkInst.castShadow = true;
      trunkInst.frustumCulled = false;
      crownInst.instanceMatrix.needsUpdate = true;
      crownInst.computeBoundingSphere();
      crownInst.castShadow = true;
      crownInst.frustumCulled = false;
      macroGroup.add(trunkInst);
      macroGroup.add(crownInst);
      disposables.push(trunkInst, crownInst);
    }

    // --- Western Cascade Maze Cliffs: Glowing Peach-Amber Lantern Blossoms & Coral Agaves (Images 1 & 2!) ---
    if (content.cliffBlossoms.length > 0) {
      const lanterns = content.cliffBlossoms.filter((c) => c.kind === 'peach_lantern');
      const agaves = content.cliffBlossoms.filter((c) => c.kind === 'coral_agave');
      if (lanterns.length > 0) {
        const lInst = new THREE.InstancedMesh(this.peachLanternGeo, this.peachLanternMat, lanterns.length);
        for (let i = 0; i < lanterns.length; i++) {
          const item = lanterns[i];
          this.dummy.position.set(item.x, item.y - 0.05, item.z);
          this.dummy.rotation.set(0, item.rotY, 0);
          this.dummy.scale.setScalar(item.scale);
          this.dummy.updateMatrix();
          lInst.setMatrixAt(i, this.dummy.matrix);
        }
        lInst.instanceMatrix.needsUpdate = true;
        lInst.computeBoundingSphere();
        lInst.frustumCulled = false;
        detailGroup.add(lInst);
        disposables.push(lInst);
      }
      if (agaves.length > 0) {
        const aInst = new THREE.InstancedMesh(this.coralAgaveGeo, this.coralAgaveMat, agaves.length);
        for (let i = 0; i < agaves.length; i++) {
          const item = agaves[i];
          this.dummy.position.set(item.x, item.y - 0.05, item.z);
          this.dummy.rotation.set(0, item.rotY, 0);
          this.dummy.scale.setScalar(item.scale);
          this.dummy.updateMatrix();
          aInst.setMatrixAt(i, this.dummy.matrix);
        }
        aInst.instanceMatrix.needsUpdate = true;
        aInst.computeBoundingSphere();
        aInst.frustumCulled = false;
        detailGroup.add(aInst);
        disposables.push(aInst);
      }
    }

    // --- Far-Southeast Blue Crater Lake: GPU-Instanced Sun-Bleached Dried Coral Beds (Image 1!) ---
    if (content.driedCorals.length > 0) {
      const fans = content.driedCorals.filter((c) => c.kind === 'bleached_fan');
      const cups = content.driedCorals.filter((c) => c.kind === 'cup_coral');
      const tubes = content.driedCorals.filter((c) => c.kind === 'dried_tube');
      const addCoralBatch = (
        items: typeof content.driedCorals,
        geo: THREE.BufferGeometry,
        mat: THREE.MeshStandardMaterial
      ) => {
        if (items.length === 0) return;
        const inst = new THREE.InstancedMesh(geo, mat, items.length);
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          this.dummy.position.set(item.x, item.y - 0.06, item.z);
          this.dummy.rotation.set(0, item.rotY, 0);
          this.dummy.scale.setScalar(item.scale);
          this.dummy.updateMatrix();
          inst.setMatrixAt(i, this.dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        macroGroup.add(inst);
        disposables.push(inst);
      };
      addCoralBatch(fans, this.driedFanCoralGeo, this.driedFanCoralMat);
      addCoralBatch(cups, this.driedCupCoralGeo, this.driedCupCoralMat);
      addCoralBatch(tubes, this.driedTubeCoralGeo, this.driedTubeCoralMat);
    }

    // --- Far-Southeast Blue Crater Lake: Pink-and-White Shoreline Pinwheel Umbrella Stalks (Image 2!) ---
    if (content.craterUmbrellas.length > 0) {
      const uInst = new THREE.InstancedMesh(
        this.craterUmbrellaGeo,
        this.craterUmbrellaMat,
        content.craterUmbrellas.length
      );
      for (let i = 0; i < content.craterUmbrellas.length; i++) {
        const u = content.craterUmbrellas[i];
        this.dummy.position.set(u.x, u.y - 0.1, u.z);
        this.dummy.rotation.set(0, u.rotY, 0);
        this.dummy.scale.set(u.scale, u.height, u.scale);
        this.dummy.updateMatrix();
        uInst.setMatrixAt(i, this.dummy.matrix);
      }
      uInst.instanceMatrix.needsUpdate = true;
      uInst.computeBoundingSphere();
      uInst.castShadow = true;
      uInst.frustumCulled = false;
      macroGroup.add(uInst);
      disposables.push(uInst);
    }

    // --- Dual SW Red Bamboo Fields & Crimson Red Forest: Lush Rosy-Pink & Scarlet Flowering Bushes (Images 1, 2 & 3!) ---
    if (content.redBushes.length > 0) {
      const rbInst = new THREE.InstancedMesh(this.redBushGeo, this.redBushMat, content.redBushes.length);
      const redBushPalette = [
        new THREE.Color('#cf3042'), // Crimson scarlet
        new THREE.Color('#eb758c'), // Rosy sakura-pink
        new THREE.Color('#e05b46'), // Sunset coral-red
      ];
      for (let i = 0; i < content.redBushes.length; i++) {
        const rb = content.redBushes[i];
        this.dummy.position.set(rb.x, rb.y - 0.08, rb.z);
        this.dummy.rotation.set(0, rb.rotY, 0);
        this.dummy.scale.setScalar(rb.scale);
        this.dummy.updateMatrix();
        rbInst.setMatrixAt(i, this.dummy.matrix);
        rbInst.setColorAt(i, redBushPalette[rb.tint % redBushPalette.length]);
      }
      rbInst.instanceMatrix.needsUpdate = true;
      if (rbInst.instanceColor) rbInst.instanceColor.needsUpdate = true;
      rbInst.computeBoundingSphere();
      rbInst.castShadow = true;
      rbInst.receiveShadow = true;
      rbInst.frustumCulled = false;
      macroGroup.add(rbInst);
      disposables.push(rbInst);
    }

    // --- Northwest Terracotta Dune Desert: Banded Violet-Gold Trumpet Palms & Perforated White Pods (Reference Image!) ---
    if (content.desertTrumpets.length > 0) {
      const stemInst = new THREE.InstancedMesh(
        this.desertTrumpetStemGeo,
        this.desertTrumpetStemMat,
        content.desertTrumpets.length
      );
      const coneInst = new THREE.InstancedMesh(
        this.desertTrumpetConeGeo,
        this.desertTrumpetConeMat,
        content.desertTrumpets.length
      );
      const bloomInst = new THREE.InstancedMesh(
        this.desertTrumpetBloomGeo,
        this.desertTrumpetBloomMat,
        content.desertTrumpets.length
      );
      for (let i = 0; i < content.desertTrumpets.length; i++) {
        const dt = content.desertTrumpets[i];
        this.dummy.position.set(dt.x, dt.y - 0.08, dt.z);
        this.dummy.rotation.set(0, dt.rotY, 0);
        this.dummy.scale.set(dt.scale, dt.height, dt.scale);
        this.dummy.updateMatrix();
        stemInst.setMatrixAt(i, this.dummy.matrix);

        this.dummy.position.set(dt.x, dt.y + dt.height - 0.14, dt.z);
        this.dummy.rotation.set(0, dt.rotY, 0);
        this.dummy.scale.setScalar(dt.scale);
        this.dummy.updateMatrix();
        coneInst.setMatrixAt(i, this.dummy.matrix);
        bloomInst.setMatrixAt(i, this.dummy.matrix);
      }
      for (const inst of [stemInst, coneInst, bloomInst]) {
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.castShadow = true;
        inst.frustumCulled = false;
        macroGroup.add(inst);
        disposables.push(inst);
      }
    }

    if (content.desertPods.length > 0) {
      const podInst = new THREE.InstancedMesh(this.desertPodGeo, this.desertPodMat, content.desertPods.length);
      for (let i = 0; i < content.desertPods.length; i++) {
        const dp = content.desertPods[i];
        this.dummy.position.set(dp.x, dp.y + dp.scale * 0.42, dp.z);
        this.dummy.rotation.set(0.25, dp.rotY, 0.18);
        this.dummy.scale.setScalar(dp.scale);
        this.dummy.updateMatrix();
        podInst.setMatrixAt(i, this.dummy.matrix);
      }
      podInst.instanceMatrix.needsUpdate = true;
      podInst.computeBoundingSphere();
      podInst.castShadow = false;
      podInst.receiveShadow = true;
      podInst.frustumCulled = false;
      detailGroup.add(podInst);
      disposables.push(podInst);
    }

    // --- Southeast Pale-Sand Rocky Desert: Striped Pink-Cyan Alien Cactus Totems & Crimson-Magenta Spiky Rosettes ---
    if (content.rockyTotems.length > 0) {
      const totInst = new THREE.InstancedMesh(this.rockyTotemGeo, this.rockyTotemMat, content.rockyTotems.length);
      for (let i = 0; i < content.rockyTotems.length; i++) {
        const rt = content.rockyTotems[i];
        this.dummy.position.set(rt.x, rt.y - 0.06, rt.z);
        this.dummy.rotation.set(0, rt.rotY, 0);
        this.dummy.scale.set(rt.scale, rt.height, rt.scale);
        this.dummy.updateMatrix();
        totInst.setMatrixAt(i, this.dummy.matrix);
      }
      totInst.instanceMatrix.needsUpdate = true;
      totInst.computeBoundingSphere();
      totInst.castShadow = true;
      totInst.frustumCulled = false;
      macroGroup.add(totInst);
      disposables.push(totInst);
    }

    if (content.rockyRosettes.length > 0) {
      const rosInst = new THREE.InstancedMesh(this.rockyRosetteGeo, this.rockyRosetteMat, content.rockyRosettes.length);
      const rosettePalette = [
        new THREE.Color('#b8234c'), // Deep crimson-magenta rosette
        new THREE.Color('#e06478'), // Sunlit coral-rose alien agave
        new THREE.Color('#8f2d68'), // Rich plum-magenta desert shrub
      ];
      for (let i = 0; i < content.rockyRosettes.length; i++) {
        const rr = content.rockyRosettes[i];
        this.dummy.position.set(rr.x, rr.y - 0.06, rr.z);
        this.dummy.rotation.set(0, rr.rotY, 0);
        this.dummy.scale.setScalar(rr.scale);
        this.dummy.updateMatrix();
        rosInst.setMatrixAt(i, this.dummy.matrix);
        rosInst.setColorAt(i, rosettePalette[rr.tint % rosettePalette.length]);
      }
      rosInst.instanceMatrix.needsUpdate = true;
      if (rosInst.instanceColor) rosInst.instanceColor.needsUpdate = true;
      rosInst.computeBoundingSphere();
      rosInst.castShadow = false;
      rosInst.receiveShadow = true;
      rosInst.frustumCulled = false;
      detailGroup.add(rosInst);
      disposables.push(rosInst);
    }

    // --- NNW Crimson Fungal Ravine: Glowing Red Fungus Grass, White Micro-Spore Flecks, Dark Tangled Brambles & Harvestable Fungal Spire Trees! ---
    if (content.fungalGrass.length > 0) {
      const fgInst = new THREE.InstancedMesh(this.fungalGrassGeo, this.fungalGrassMat, content.fungalGrass.length);
      const fungalGrassPalette = [
        new THREE.Color('#b00c28'), // Deep ruby-crimson
        new THREE.Color('#dc183a'), // Vivid glowing scarlet
        new THREE.Color('#f5244a'), // Bright luminous coral-crimson
        new THREE.Color('#8f0c26'), // Rich dark blood-crimson
      ];
      for (let i = 0; i < content.fungalGrass.length; i++) {
        const g = content.fungalGrass[i];
        this.dummy.position.set(g.x, g.y - 0.14, g.z);
        this.dummy.rotation.set(g.leanX, g.rotY, g.leanZ);
        this.dummy.scale.set(g.sx, g.sy, g.sx);
        this.dummy.updateMatrix();
        fgInst.setMatrixAt(i, this.dummy.matrix);
        fgInst.setColorAt(i, fungalGrassPalette[g.tint % fungalGrassPalette.length]);
      }
      fgInst.instanceMatrix.needsUpdate = true;
      if (fgInst.instanceColor) fgInst.instanceColor.needsUpdate = true;
      fgInst.frustumCulled = false;
      detailGroup.add(fgInst);
      disposables.push(fgInst);
    }

    if (content.fungalWhiteBuds.length > 0) {
      const wbInst = new THREE.InstancedMesh(
        this.fungalWhiteBudGeo,
        this.fungalWhiteBudMat,
        content.fungalWhiteBuds.length
      );
      for (let i = 0; i < content.fungalWhiteBuds.length; i++) {
        const wb = content.fungalWhiteBuds[i];
        this.dummy.position.set(wb.x, wb.y - 0.08, wb.z);
        this.dummy.rotation.set(0, wb.rotY, 0);
        this.dummy.scale.setScalar(wb.scale);
        this.dummy.updateMatrix();
        wbInst.setMatrixAt(i, this.dummy.matrix);
      }
      wbInst.instanceMatrix.needsUpdate = true;
      wbInst.frustumCulled = false;
      detailGroup.add(wbInst);
      disposables.push(wbInst);
    }

    if (content.fungalBrambles.length > 0) {
      const brInst = new THREE.InstancedMesh(
        this.fungalBrambleGeo,
        this.fungalBrambleMat,
        content.fungalBrambles.length
      );
      for (let i = 0; i < content.fungalBrambles.length; i++) {
        const br = content.fungalBrambles[i];
        this.dummy.position.set(br.x, br.y - 0.08, br.z);
        this.dummy.rotation.set(0, br.rotY, 0);
        this.dummy.scale.setScalar(br.scale);
        this.dummy.updateMatrix();
        brInst.setMatrixAt(i, this.dummy.matrix);
      }
      brInst.instanceMatrix.needsUpdate = true;
      brInst.computeBoundingSphere();
      brInst.castShadow = true;
      brInst.receiveShadow = true;
      brInst.frustumCulled = false;
      macroGroup.add(brInst);
      disposables.push(brInst);
    }

    if (content.fungalTrees.length > 0) {
      const treeIndexOffset = content.canopyTrees.length;
      for (let v = 0; v < 2; v++) {
        const list = content.fungalTrees
          .map((ft, idx) => ({ ft, origIdx: treeIndexOffset + idx }))
          .filter((e) => e.ft.variant === v);
        if (list.length === 0) continue;

        const stalkInst = new THREE.InstancedMesh(this.fungalClusterStalkGeos[v], this.fungalStalkMat, list.length);
        const baseInst = new THREE.InstancedMesh(this.fungalClusterBaseGeos[v], this.fungalWebBaseMat, list.length);
        const tipInst = new THREE.InstancedMesh(this.fungalClusterTipGeos[v], this.fungalTipGlowMat, list.length);
        const hitMeta: Array<ChunkPropHitMeta | null> = new Array(list.length);

        for (let i = 0; i < list.length; i++) {
          const { ft, origIdx } = list[i];
          const pKey = chunkPropKey(cx, cz, 'tree', origIdx);
          canopyPoints.push({
            x: ft.x,
            z: ft.z,
            radius: 6.5 + ft.scaleXZ * 3.5,
            weight: 0.42,
            propKey: pKey,
          });
          if (isDestroyed(pKey)) {
            stalkInst.setMatrixAt(i, this.zeroMatrix);
            baseInst.setMatrixAt(i, this.zeroMatrix);
            tipInst.setMatrixAt(i, this.zeroMatrix);
            hitMeta[i] = null;
          } else {
            this.dummy.position.set(ft.x, ft.y - 0.16, ft.z);
            this.dummy.rotation.set(ft.leanX, ft.rotY, ft.leanZ);
            this.dummy.scale.set(ft.scaleXZ, ft.height, ft.scaleXZ);
            this.dummy.updateMatrix();
            stalkInst.setMatrixAt(i, this.dummy.matrix);
            baseInst.setMatrixAt(i, this.dummy.matrix);
            tipInst.setMatrixAt(i, this.dummy.matrix);

            const meta: ChunkPropHitMeta = {
              propKey: pKey,
              kind: 'tree',
              maxHp: getChunkPropMaxHp('tree', ft.height),
              label: 'Crimson Fungal Spire',
              x: ft.x,
              y: ft.y,
              z: ft.z,
            };
            hitMeta[i] = meta;
            registerPropBinding(pKey, stalkInst, i);
            registerPropBinding(pKey, baseInst, i);
            registerPropBinding(pKey, tipInst, i);
          }
        }
        for (const inst of [stalkInst, baseInst, tipInst]) {
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          inst.frustumCulled = false;
          macroGroup.add(inst);
          disposables.push(inst);
        }
        stalkInst.castShadow = true;
        stalkInst.receiveShadow = true;
        stalkInst.userData.chunkPropMeta = hitMeta;
        baseInst.receiveShadow = true;
        baseInst.userData.chunkPropMeta = hitMeta;
        harvestableMeshes.push(stalkInst);
      }
    }

    // --- BIO-16 Scarlet Shelf-Canopy Fungi (monumental wide horizontal sightline-breaking bracket trees, harvestable!) ---
    if (content.fungalShelfCanopies.length > 0 && this.fungalShelfCanopyTemplate.parts.length > 0) {
      const shelfOffset = content.canopyTrees.length + content.fungalTrees.length;
      const count = content.fungalShelfCanopies.length;
      const partInsts = this.fungalShelfCanopyTemplate.parts.map(
        (part) => new THREE.InstancedMesh(part.geometry, part.material, count)
      );
      const hitMeta: Array<ChunkPropHitMeta | null> = new Array(count);

      for (let i = 0; i < count; i++) {
        const sc = content.fungalShelfCanopies[i];
        const pKey = chunkPropKey(cx, cz, 'tree', shelfOffset + i);
        canopyPoints.push({
          x: sc.x,
          z: sc.z,
          radius: 4.5 * sc.scale,
          weight: 0.45,
          propKey: pKey,
        });
        if (isDestroyed(pKey)) {
          for (const inst of partInsts) inst.setMatrixAt(i, this.zeroMatrix);
          hitMeta[i] = null;
        } else {
          this.dummy.position.set(sc.x, sc.y - 0.08, sc.z);
          this.dummy.rotation.set(sc.leanX, sc.rotY, sc.leanZ);
          this.dummy.scale.setScalar(sc.scale);
          this.dummy.updateMatrix();
          for (const inst of partInsts) {
            inst.setMatrixAt(i, this.dummy.matrix);
            registerPropBinding(pKey, inst, i);
          }
          hitMeta[i] = {
            propKey: pKey,
            kind: 'tree',
            maxHp: 4,
            label: 'Scarlet Shelf-Canopy',
            x: sc.x,
            y: sc.y,
            z: sc.z,
          };
        }
      }

      for (let pi = 0; pi < partInsts.length; pi++) {
        const inst = partInsts[pi];
        const part = this.fungalShelfCanopyTemplate.parts[pi];
        const stdMat = part.material as THREE.MeshStandardMaterial;
        const castsPrimaryShadow =
          part.castShadow && ((stdMat.emissiveIntensity ?? 0) < 0.35);
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.frustumCulled = false;
        inst.castShadow = castsPrimaryShadow;
        inst.receiveShadow = true;
        if (castsPrimaryShadow) {
          inst.userData.chunkPropMeta = hitMeta;
          harvestableMeshes.push(inst);
        }
        macroGroup.add(inst);
        disposables.push(inst);
      }
    }

    // --- BIO-15 Crimson Mycelium Fan-Ferns (wide eye-level sightline-breaking pleated fungal ferns, harvestable!) ---
    if (content.fungalFanFerns.length > 0 && this.fungalFanFernTemplate.parts.length > 0) {
      const fernOffset = content.ferns.length;
      const count = content.fungalFanFerns.length;
      const partInsts = this.fungalFanFernTemplate.parts.map(
        (part) => new THREE.InstancedMesh(part.geometry, part.material, count)
      );
      const hitMeta: Array<ChunkPropHitMeta | null> = new Array(count);

      for (let i = 0; i < count; i++) {
        const ff = content.fungalFanFerns[i];
        const pKey = chunkPropKey(cx, cz, 'fern', fernOffset + i);
        canopyPoints.push({
          x: ff.x,
          z: ff.z,
          radius: 2.8 * ff.scale,
          weight: 0.28,
          propKey: pKey,
        });
        if (isDestroyed(pKey)) {
          for (const inst of partInsts) inst.setMatrixAt(i, this.zeroMatrix);
          hitMeta[i] = null;
        } else {
          this.dummy.position.set(ff.x, ff.y - 0.08, ff.z);
          this.dummy.rotation.set(ff.leanX, ff.rotY, ff.leanZ);
          this.dummy.scale.setScalar(ff.scale);
          this.dummy.updateMatrix();
          for (const inst of partInsts) {
            inst.setMatrixAt(i, this.dummy.matrix);
            registerPropBinding(pKey, inst, i);
          }
          hitMeta[i] = {
            propKey: pKey,
            kind: 'fern',
            maxHp: 2,
            label: 'Crimson Mycelium Fan-Fern',
            x: ff.x,
            y: ff.y,
            z: ff.z,
          };
        }
      }

      let castUpperFrondShadow = false;
      for (let pi = 0; pi < partInsts.length; pi++) {
        const inst = partInsts[pi];
        const part = this.fungalFanFernTemplate.parts[pi];
        const stdMat = part.material as THREE.MeshStandardMaterial;
        const isFirstFrontAlphaPart =
          !castUpperFrondShadow &&
          Boolean(stdMat.alphaTest && stdMat.alphaTest > 0) &&
          stdMat.side === THREE.FrontSide;
        if (isFirstFrontAlphaPart) castUpperFrondShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.frustumCulled = false;
        inst.castShadow = part.castShadow || isFirstFrontAlphaPart;
        inst.receiveShadow = true;
        if (part.castShadow || isFirstFrontAlphaPart) {
          inst.userData.chunkPropMeta = hitMeta;
          harvestableMeshes.push(inst);
        }
        macroGroup.add(inst);
        disposables.push(inst);
      }
    }

    // --- BIO-17 Veiled Lantern Bell-Caps (bioluminescent arched crimson bell clusters in detailGroup <= 104m!) ---
    if (content.fungalBellCaps.length > 0 && this.fungalBellCapTemplate.parts.length > 0) {
      const bellOffset = content.ferns.length + content.fungalFanFerns.length;
      const count = content.fungalBellCaps.length;
      const partInsts = this.fungalBellCapTemplate.parts.map(
        (part) => new THREE.InstancedMesh(part.geometry, part.material, count)
      );
      const hitMeta: Array<ChunkPropHitMeta | null> = new Array(count);

      for (let i = 0; i < count; i++) {
        const bc = content.fungalBellCaps[i];
        const pKey = chunkPropKey(cx, cz, 'fern', bellOffset + i);
        if (isDestroyed(pKey)) {
          for (const inst of partInsts) inst.setMatrixAt(i, this.zeroMatrix);
          hitMeta[i] = null;
        } else {
          this.dummy.position.set(bc.x, bc.y - 0.05, bc.z);
          this.dummy.rotation.set(0, bc.rotY, 0);
          this.dummy.scale.setScalar(bc.scale);
          this.dummy.updateMatrix();
          for (const inst of partInsts) {
            inst.setMatrixAt(i, this.dummy.matrix);
            registerPropBinding(pKey, inst, i);
          }
          hitMeta[i] = {
            propKey: pKey,
            kind: 'fern',
            maxHp: 2,
            label: 'Veiled Lantern Bell-Cap',
            x: bc.x,
            y: bc.y,
            z: bc.z,
          };
        }
      }

      for (let pi = 0; pi < partInsts.length; pi++) {
        const inst = partInsts[pi];
        const part = this.fungalBellCapTemplate.parts[pi];
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.frustumCulled = false;
        inst.castShadow = false;
        inst.receiveShadow = true;
        if (part.castShadow && pi < 2) {
          inst.userData.chunkPropMeta = hitMeta;
          harvestableMeshes.push(inst);
        }
        detailGroup.add(inst);
        disposables.push(inst);
      }
    }

    // --- BIO-18 4-Species Understory Micro-Flora (static per-chunk material-batched detailGroup meshes!) ---
    if (content.fungalMicroFlora.length > 0) {
      const matBuckets = new Map<
        THREE.Material,
        Array<{ geo: THREE.BufferGeometry; mat4: THREE.Matrix4 }>
      >();
      for (let i = 0; i < content.fungalMicroFlora.length; i++) {
        const mf = content.fungalMicroFlora[i];
        const tmpl = this.fungalMicroFloraTemplates[mf.kind];
        if (!tmpl || tmpl.parts.length === 0) continue;
        this.dummy.position.set(mf.x, mf.y - 0.035, mf.z);
        this.dummy.rotation.set(0, mf.rotY, 0);
        this.dummy.scale.setScalar(mf.scale);
        this.dummy.updateMatrix();
        const m4 = this.dummy.matrix.clone();
        for (const part of tmpl.parts) {
          let list = matBuckets.get(part.material);
          if (!list) {
            list = [];
            matBuckets.set(part.material, list);
          }
          list.push({ geo: part.geometry, mat4: m4 });
        }
      }

      for (const [material, entries] of matBuckets) {
        let totalVerts = 0;
        let hasUv = false;
        let hasColor = Boolean((material as THREE.MeshStandardMaterial).vertexColors);
        for (const e of entries) {
          totalVerts += e.geo.attributes.position.count;
          if (e.geo.attributes.uv) hasUv = true;
          if (e.geo.attributes.color) hasColor = true;
        }
        if (totalVerts === 0) continue;

        const positions = new Float32Array(totalVerts * 3);
        const normals = new Float32Array(totalVerts * 3);
        const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
        const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
        const vPos = new THREE.Vector3();
        const vNorm = new THREE.Vector3();
        const normMat = new THREE.Matrix3();
        let vOff = 0;

        for (const { geo, mat4 } of entries) {
          const posAttr = geo.attributes.position as THREE.BufferAttribute;
          const normAttr = geo.attributes.normal as THREE.BufferAttribute;
          const uvAttr = geo.attributes.uv as THREE.BufferAttribute | undefined;
          const colAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
          const cnt = posAttr.count;
          normMat.getNormalMatrix(mat4);

          for (let k = 0; k < cnt; k++) {
            vPos.set(posAttr.getX(k), posAttr.getY(k), posAttr.getZ(k)).applyMatrix4(mat4);
            positions[(vOff + k) * 3] = vPos.x;
            positions[(vOff + k) * 3 + 1] = vPos.y;
            positions[(vOff + k) * 3 + 2] = vPos.z;

            vNorm.set(normAttr.getX(k), normAttr.getY(k), normAttr.getZ(k)).applyMatrix3(normMat).normalize();
            normals[(vOff + k) * 3] = vNorm.x;
            normals[(vOff + k) * 3 + 1] = vNorm.y;
            normals[(vOff + k) * 3 + 2] = vNorm.z;
          }
          if (uvs && uvAttr) {
            uvs.set(uvAttr.array as Float32Array, vOff * 2);
          }
          if (colors) {
            if (colAttr) {
              colors.set(colAttr.array as Float32Array, vOff * 3);
            } else {
              colors.fill(1, vOff * 3, (vOff + cnt) * 3);
            }
          }
          vOff += cnt;
        }

        const mergedGeo = new THREE.BufferGeometry();
        mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        if (uvs) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        if (colors) mergedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        mergedGeo.computeBoundingSphere();

        const mesh = new THREE.Mesh(mergedGeo, material);
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        detailGroup.add(mesh);
        disposables.push(mergedGeo);
      }
    }

    // --- Macro/Detail: Batched Ground Boulders & Moss Caps (all playable ground rocks mineable!) ---
    if (content.boulders.length > 0) {
      const rockInst = new THREE.InstancedMesh(this.boulderGeo, this.rockMat, content.boulders.length);
      const rockMeta: Array<ChunkPropHitMeta | null> = new Array(content.boulders.length);
      const mossyEntries: Array<{ b: (typeof content.boulders)[number]; origIdx: number }> = [];
      let anyMineableBoulder = false;

      for (let i = 0; i < content.boulders.length; i++) {
        const b = content.boulders[i];
        const mineable = isChunkBoulderMineable(b);
        const pKey = chunkPropKey(cx, cz, 'boulder', i);
        if (mineable && isDestroyed(pKey)) {
          rockInst.setMatrixAt(i, this.zeroMatrix);
          rockMeta[i] = null;
        } else {
          this.dummy.position.set(b.x, b.y, b.z);
          this.dummy.rotation.set(0.15, b.rotY, 0.12);
          this.dummy.scale.set(b.sx, b.sy, b.sz);
          this.dummy.updateMatrix();
          rockInst.setMatrixAt(i, this.dummy.matrix);
          if (mineable) {
            anyMineableBoulder = true;
            rockMeta[i] = {
              propKey: pKey,
              kind: 'boulder',
              maxHp: getChunkPropMaxHp('boulder', Math.max(b.sx, b.sz)),
              label: 'Rock Outcrop',
              x: b.x,
              y: b.y,
              z: b.z,
            };
            registerPropBinding(pKey, rockInst, i);
          } else {
            rockMeta[i] = null;
          }
          if (b.mossy) {
            mossyEntries.push({ b, origIdx: i });
          }
        }
      }
      rockInst.instanceMatrix.needsUpdate = true;
      rockInst.computeBoundingSphere();
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      rockInst.frustumCulled = false;
      rockInst.userData.chunkPropMeta = rockMeta;
      macroGroup.add(rockInst);
      ziplineSurfaces.push(rockInst);
      if (anyMineableBoulder) harvestableMeshes.push(rockInst);
      disposables.push(rockInst);

      if (mossyEntries.length > 0) {
        const mossInst = new THREE.InstancedMesh(this.mossCapGeo, this.mossCapMat, mossyEntries.length);
        const mossMeta: Array<ChunkPropHitMeta | null> = new Array(mossyEntries.length);
        for (let i = 0; i < mossyEntries.length; i++) {
          const { b, origIdx } = mossyEntries[i];
          const pKey = chunkPropKey(cx, cz, 'boulder', origIdx);
          this.dummy.position.set(b.x, b.y + b.sy * 0.55, b.z);
          this.dummy.rotation.set(0, b.rotY, 0);
          this.dummy.scale.set(b.sx * 0.9, b.sy * 0.45, b.sz * 0.9);
          this.dummy.updateMatrix();
          mossInst.setMatrixAt(i, this.dummy.matrix);
          if (isChunkBoulderMineable(b)) {
            mossMeta[i] = rockMeta[origIdx];
            registerPropBinding(pKey, mossInst, i);
          } else {
            mossMeta[i] = null;
          }
        }
        mossInst.instanceMatrix.needsUpdate = true;
        mossInst.computeBoundingSphere();
        mossInst.frustumCulled = false;
        mossInst.userData.chunkPropMeta = mossMeta;
        detailGroup.add(mossInst);
        harvestableMeshes.push(mossInst);
        disposables.push(mossInst);
      }
    }

    // --- Marsh Pools (Macro water + Detail lily pads & lotus blooms) ---
    if (content.marshPools.length > 0) {
      const rand = createSeededRandom(((cx * 919) ^ (cz * 313)) + 51);
      const padMatrices: THREE.Matrix4[] = [];
      const lotusMatrices: THREE.Matrix4[] = [];

      for (const p of content.marshPools) {
        const poolIdx = MARSH_POOLS.indexOf(p);
        const isDeep = poolIdx >= 0 && isDeepStillMarshPool(poolIdx);
        const y = isDeep ? 0.0 : getTerrainHeight(p.x, p.z);
        const isToxicSwamp = p.variant === 'toxic_marsh';
        const bank = new THREE.Mesh(
          isDeep ? this.bankRingGeo : this.bankGeo,
          isToxicSwamp ? this.swampBankMat : this.bankMat
        );
        bank.rotation.y = -p.rot;
        bank.scale.set(p.rx + (isToxicSwamp ? 2.1 : 0.9), 1, p.rz + (isToxicSwamp ? 2.1 : 0.9));
        bank.position.set(p.x, y + 0.012, p.z);
        bank.receiveShadow = true;
        macroGroup.add(bank);

        const water = new THREE.Mesh(this.waterGeo, isToxicSwamp ? this.swampWaterMat : this.waterMat);
        water.rotation.y = -p.rot;
        water.scale.set(p.rx, 1, p.rz);
        water.position.set(p.x, y + 0.024, p.z);
        water.receiveShadow = true;
        macroGroup.add(water);

        const padCount = Math.round(p.rx * p.rz * (isToxicSwamp ? 0.24 : 0.72));
        for (let i = 0; i < padCount; i++) {
          const a = rand() * Math.PI * 2;
          const r = Math.sqrt(rand()) * 0.84;
          const lx = Math.cos(a) * r * p.rx;
          const lz = Math.sin(a) * r * p.rz;
          const c = Math.cos(p.rot);
          const s = Math.sin(p.rot);
          const wx = p.x + lx * c - lz * s;
          const wz = p.z + lx * s + lz * c;

          // Keep lily pads clear of elevated liquid fissure mounds inside marsh pools
          if (oreNodes.some((n) => Math.hypot(wx - n.gx * TILE_SIZE, wz - n.gz * TILE_SIZE) < 1.95)) {
            continue;
          }

          const sc = 0.65 + rand() * 1.2;
          this.dummy.position.set(wx, y + 0.038, wz);
          this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          this.dummy.scale.set(sc, 1, sc);
          this.dummy.updateMatrix();
          padMatrices.push(this.dummy.matrix.clone());

          if (!isToxicSwamp && rand() < 0.14) {
            this.dummy.position.set(wx, y + 0.11, wz);
            this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();
            lotusMatrices.push(this.dummy.matrix.clone());
          }
        }
      }

      if (padMatrices.length > 0) {
        const padInst = new THREE.InstancedMesh(this.lilyPadGeo, this.lilyMat, padMatrices.length);
        for (let i = 0; i < padMatrices.length; i++) padInst.setMatrixAt(i, padMatrices[i]);
        padInst.instanceMatrix.needsUpdate = true;
        padInst.frustumCulled = false;
        detailGroup.add(padInst);
        disposables.push(padInst);
      }
      if (lotusMatrices.length > 0) {
        const lotusInst = new THREE.InstancedMesh(this.lotusGeo, this.lotusMat, lotusMatrices.length);
        for (let i = 0; i < lotusMatrices.length; i++) lotusInst.setMatrixAt(i, lotusMatrices[i]);
        lotusInst.instanceMatrix.needsUpdate = true;
        lotusInst.frustumCulled = false;
        detailGroup.add(lotusInst);
        disposables.push(lotusInst);
      }
    }

    // --- Enterable Marathon POI Buildings (interiors, proximity sliding doors, stairs, catwalks & railings) ---
    const doors: AnimatedPoiDoor[] = [];
    for (const op of content.outposts) {
      const { macro, detail, door } = this.buildMarathonOutpost(op);
      macroGroup.add(macro);
      detailGroup.add(detail);
      ziplineSurfaces.push(macro);
      doors.push(door);
    }

    // --- Man-Made Frontier Infrastructure (Viaducts, Comms Arrays, Silo Farms, Crash Hulls, Solar Ruins, Monolith Gates) ---
    for (const st of content.structures) {
      const { macro, detail } = this.buildWorldStructure(st);
      optimizeStaticGroup(macro);
      optimizeStaticGroup(detail);
      macroGroup.add(macro);
      detailGroup.add(detail);
      ziplineSurfaces.push(macro);
      macro.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) disposables.push((o as THREE.Mesh).geometry);
      });
      detail.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) disposables.push((o as THREE.Mesh).geometry);
      });
    }

    // --- Unique Natural Environmental Geometry (Stone Arches, Basalt Columns, Crystal Spires, Sandstone Mesas, Pod Trees) ---
    for (const lm of content.landmarks) {
      const { macro, detail } = this.buildNaturalLandmark(lm);
      optimizeStaticGroup(macro);
      optimizeStaticGroup(detail);
      macroGroup.add(macro);
      detailGroup.add(detail);
      ziplineSurfaces.push(macro);
      macro.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) disposables.push((o as THREE.Mesh).geometry);
      });
      detail.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) disposables.push((o as THREE.Mesh).geometry);
      });
    }

    // --- Blighted Gas Marsh Toxic Spore-Chimneys (`BIO-09` organic animated spires + dense spreading ground fog) ---
    const toxicSpires: AnimatedToxicSpire[] = [];
    for (const sp of content.toxicSpires) {
      const { group, anim, disposables: spireDisp } = this.buildToxicSpire(sp);
      macroGroup.add(group);
      ziplineSurfaces.push(group);
      toxicSpires.push(anim);
      for (const d of spireDisp) disposables.push(d);
    }

    // --- Northern UESC Sector 07 Forward Base: Hero Structures, Colorful Shipping Containers, Blast Walls & Smoke Flares ---
    for (const us of content.uescStructures) {
      const { macro, detail } = this.buildUescStructure(us);
      macroGroup.add(macro);
      detailGroup.add(detail);
      ziplineSurfaces.push(macro);
    }

    for (const uc of content.uescContainers) {
      const mesh = this.buildUescContainer(uc);
      macroGroup.add(mesh);
      ziplineSurfaces.push(mesh);
    }

    for (const uw of content.uescPerimeterWalls) {
      const mesh = this.buildUescPerimeterWall(uw);
      macroGroup.add(mesh);
      ziplineSurfaces.push(mesh);
    }

    for (const cp of content.uescCargoLiftPoles) {
      const mesh = this.buildUescCargoLiftPole(cp);
      macroGroup.add(mesh);
      ziplineSurfaces.push(mesh);
    }

    const smokeFlares: AnimatedSmokeFlare[] = [];
    for (const uf of content.uescSmokeFlares) {
      const { group, anim, mats } = this.buildUescSmokeFlare(uf);
      macroGroup.add(group);
      smokeFlares.push(anim);
      for (const m of mats) disposables.push(m);
    }

    const minX = cx * CHUNK_SIZE - 12;
    const maxX = (cx + 1) * CHUNK_SIZE + 12;
    const minZ = cz * CHUNK_SIZE - 12;
    const maxZ = (cz + 1) * CHUNK_SIZE + 12;
    const bounds = new THREE.Box3(new THREE.Vector3(minX, -4, minZ), new THREE.Vector3(maxX, 118, maxZ));

    // Collect all shadow-casting meshes in this chunk so update() toggles castShadow ONLY within ±76m of player!
    // Also freeze matrixAutoUpdate on static chunk InstancedMeshes to skip per-frame matrix recomputation.
    const shadowCasters: THREE.Mesh[] = [];
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        if (m.castShadow) shadowCasters.push(m);
        if ((m as THREE.InstancedMesh).isInstancedMesh) {
          m.matrixAutoUpdate = false;
          m.updateMatrix();
        }
      }
    });

    this.scene.add(root);
    this.chunks.set(key, {
      key,
      cx,
      cz,
      centerX: (cx + 0.5) * CHUNK_SIZE,
      centerZ: (cz + 0.5) * CHUNK_SIZE,
      bounds,
      root,
      macroGroup,
      detailGroup,
      doors,
      toxicSpires,
      smokeFlares,
      harvestableMeshes,
      ziplineSurfaces,
      shadowCasters,
      castsShadow: true,
      propInstances,
      appliedDestroyed,
      canopyPoints,
      disposables,
    });
  }

  /** Unloads all streamed chunks so loading an older/newer save state cleanly restores exact tree/rock destruction. */
  public resetAllChunks(): void {
    for (const [key, chunk] of Array.from(this.chunks.entries())) {
      this.unloadChunk(key, chunk);
    }
    this.stats.loadedChunks = 0;
    this.stats.visibleChunks = 0;
    this.stats.detailChunks = 0;
  }

  private unloadChunk(key: string, chunk: LoadedChunk): void {
    this.scene.remove(chunk.root);
    for (const d of chunk.disposables) {
      if (d instanceof THREE.InstancedMesh) {
        d.dispose();
      } else {
        d.dispose();
      }
    }
    this.chunks.delete(key);
  }

  /**
   * Builds a fully enterable, two-story Marathon POI building matching the exact physical
   * layout in src/shared/poiLayout.ts: concrete dock, hazard ramp, ground-floor lit interior,
   * automatic proximity sliding doors, panoramic tinted glass windows, server racks & holo-table,
   * 16-step exterior staircase, cantilevered catwalk, safety railings, and rooftop machinery.
   */
  private buildMarathonOutpost(op: OutpostDef): { macro: THREE.Group; detail: THREE.Group; door: AnimatedPoiDoor } {
    const macro = new THREE.Group();
    const detail = new THREE.Group();
    const y = getTerrainHeight(op.x, op.z);

    macro.position.set(op.x, y, op.z);
    macro.rotation.y = op.rotY;
    detail.position.set(op.x, y, op.z);
    detail.rotation.y = op.rotY;

    const accentHex =
      op.accent === 'crimson'
        ? MARATHON_PALETTE.crimson
        : op.accent === 'bioTeal'
          ? MARATHON_PALETTE.bioTeal
          : MARATHON_PALETTE.acidLime;
    const accentMat =
      op.accent === 'crimson'
        ? this.crimsonMat
        : op.accent === 'bioTeal'
          ? this.tealMat
          : this.limeMat;
    const stairRailMat = op.accent === 'crimson' ? this.crimsonMat : this.limeMat;

    // 1. Concrete Foundation Deck (20m x 16m) + Carbon Curb + Hazard Approach Ramp
    const deckTex = createMarathonDeckTexture();
    deckTex.repeat.set(10, 8);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.08, 16),
      new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.84 })
    );
    pad.position.y = 0.02;
    pad.receiveShadow = true;
    macro.add(pad);

    const curb = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.06, 16.5), this.carbonMat);
    curb.position.y = 0.01;
    macro.add(curb);

    // Iconic Marathon Crimson/Acid-Lime hazard chevron ramp along front dock edge
    const hazard = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.3), this.hazardMat);
    hazard.rotation.x = -Math.PI / 2;
    hazard.position.set(0, 0.065, 7.2);
    detail.add(hazard);

    // Interior painted floor slab + guiding Acid-Lime entry walkway stripe
    const intFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(11.7, 7.7),
      new THREE.MeshStandardMaterial({ color: '#1e252e', roughness: 0.68, metalness: 0.2 })
    );
    intFloor.rotation.x = -Math.PI / 2;
    intFloor.position.set(0, 0.068, -2.0);
    intFloor.receiveShadow = true;
    detail.add(intFloor);

    const entryStripe = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), accentMat);
    entryStripe.rotation.x = -Math.PI / 2;
    entryStripe.position.set(0, 0.072, 0.2);
    detail.add(entryStripe);

    // 2. Ground Floor Architectural Shell (x: -6..+6, z: -6..+2, height: 3.84m)
    const hullBg = op.style === 'relay' || op.style === 'overlook' ? accentHex : MARATHON_PALETTE.carbon;
    const hullFg = op.style === 'relay' || op.style === 'overlook' ? MARATHON_PALETTE.chalkWhite : accentHex;
    const wallTex = createMarathonPanelTexture({
      bg: hullBg,
      fg: hullFg,
      accent: MARATHON_PALETTE.carbon,
      code: op.code,
      subcode: op.subcode,
      stripes: true,
      dotGrid: true,
    });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.48, metalness: 0.22 });

    // Back solid wall (z = -6)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12.3, POI_ROOF_Y, 0.42), wallMat);
    backWall.position.set(0, POI_ROOF_Y / 2, -6.0);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    macro.add(backWall);

    // Left & Right walls with panoramic tinted glass observation bands (x = ±6)
    for (const sx of [-6.0, 6.0]) {
      // Lower solid bulkhead (y: 0..1.25)
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 8.2), wallMat);
      lower.position.set(sx, 0.625, -2.0);
      lower.castShadow = true;
      lower.receiveShadow = true;
      macro.add(lower);

      // Upper header fascia (y: 2.95..3.84)
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.9, 8.2), accentMat);
      upper.position.set(sx, 3.39, -2.0);
      upper.castShadow = true;
      macro.add(upper);

      // Corner & mid structural window mullions
      for (const mz of [-5.8, -3.2, -0.8, 1.8]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.75, 0.24), this.carbonMat);
        mullion.position.set(sx, 2.1, mz);
        macro.add(mullion);
      }

      // Panoramic tinted glass pane (y: 1.25..2.95)
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 7.6), this.glassMat);
      glass.position.set(sx, 2.1, -2.0);
      detail.add(glass);
    }

    // Front wall split cleanly around the 3.0m center sliding-door opening (z = +2)
    for (const fx of [-3.85, 3.85]) {
      const fWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, POI_ROOF_Y, 0.44), wallMat);
      fWall.position.set(fx, POI_ROOF_Y / 2, 2.0);
      fWall.castShadow = true;
      fWall.receiveShadow = true;
      macro.add(fWall);
    }
    // Overhead doorway lintel (y = 3.0..3.84)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.84, 0.48), this.carbonMat);
    lintel.position.set(0, 3.42, 2.0);
    macro.add(lintel);

    // Doorway heavy bulkhead frame posts
    for (const dx of [-1.56, 1.56]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.05, 0.56), accentMat);
      jamb.position.set(dx, 1.52, 2.0);
      macro.add(jamb);
    }

    // Overhead glowing door status bar (flips Bio-Teal -> Acid-Lime when player triggers open!)
    const statusMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 1.1,
    });
    const doorStatusBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.54), statusMat);
    doorStatusBar.position.set(0, 3.12, 2.0);
    macro.add(doorStatusBar);

    // Animated Split Pneumatic Sliding Door Leaves (left & right slide smoothly apart!)
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.94, 0.16), this.doorHazardMat);
    leftLeaf.position.set(-0.74, 1.5, 2.0);
    leftLeaf.castShadow = true;
    macro.add(leftLeaf);

    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.94, 0.16), this.doorHazardMat);
    rightLeaf.position.set(0.74, 1.5, 2.0);
    rightLeaf.castShadow = true;
    macro.add(rightLeaf);

    // Vertical glowing door seam strips
    const seamMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.7,
    });
    const lSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.7, 0.2), seamMat);
    lSeam.position.set(0.7, 0, 0);
    leftLeaf.add(lSeam);
    const rSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.7, 0.2), seamMat);
    rSeam.position.set(-0.7, 0, 0);
    rightLeaf.add(rSeam);

    // 3. Second-Floor Rooftop Deck & Cantilevered Front Catwalk (y = 3.68..3.96)
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.28, 10.4), this.carbonMat);
    roofSlab.position.set(0, POI_ROOF_Y - 0.02, -1.1);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    macro.add(roofSlab);

    // Bright Acid-Lime / Accent cantilevered catwalk edge fascia (Image 2 signature!)
    const catwalkTrim = new THREE.Mesh(new THREE.BoxGeometry(12.7, 0.22, 0.22), accentMat);
    catwalkTrim.position.set(0, POI_ROOF_Y - 0.02, 4.1);
    macro.add(catwalkTrim);

    // Cantilever diagonal support struts under the front balcony
    for (const sx of [-4.8, 0, 4.8]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.3), this.carbonMat);
      strut.position.set(sx, 3.25, 3.0);
      strut.rotation.x = 0.42;
      macro.add(strut);
    }

    // 4. Walkable 16-Step Exterior Steel Staircase + Handrails (exact match to poiLayout.ts!)
    const stepCount = 16;
    const totalRise = POI_ROOF_Y + 0.12;
    const stepRise = totalRise / stepCount;
    const startZ = 4.4;
    const endZ = -1.6;
    const stepDepth = (startZ - endZ) / stepCount;

    for (let i = 0; i < stepCount; i++) {
      const sz = startZ - (i + 0.5) * stepDepth;
      const topY = (i + 1) * stepRise;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, stepDepth * 1.05), this.slateInteriorMat);
      tread.position.set(7.4, topY - 0.06, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      macro.add(tread);
    }

    // Angled Crimson / Acid-Lime steel stair stringers & elevated handrails
    const stairLen = Math.hypot(startZ - endZ, totalRise);
    const stairAngle = Math.atan2(totalRise, startZ - endZ);
    const midZ = (startZ + endZ) / 2;
    const midY = totalRise / 2;

    for (const sx of [6.3, 8.5]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, stairLen), stairRailMat);
      stringer.position.set(sx, midY - 0.1, midZ);
      stringer.rotation.x = stairAngle;
      macro.add(stringer);

      // Handrail bar parallel to staircase (+1.0m above treads)
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen), stairRailMat);
      handrail.position.set(sx, midY + 0.92, midZ);
      handrail.rotation.x = stairAngle;
      detail.add(handrail);

      // Vertical stair railing posts
      for (let p = 0; p <= 4; p++) {
        const f = p / 4;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.02, 0.07), this.carbonMat);
        post.position.set(sx, f * totalRise + 0.48, startZ - f * (startZ - endZ));
        detail.add(post);
      }
    }

    // Upper stair landing bridge connecting cleanly to rooftop deck (z = -4.2..-1.6)
    const landing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 2.7), this.carbonMat);
    landing.position.set(7.4, POI_ROOF_Y - 0.02, -2.9);
    landing.castShadow = true;
    landing.receiveShadow = true;
    macro.add(landing);

    const landingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.74), stairRailMat);
    landingTrim.position.set(8.55, POI_ROOF_Y - 0.02, -2.9);
    macro.add(landingTrim);

    // 5. Elevated Catwalk & Rooftop Safety Railings (detailGroup, exact match to poiLayout.ts!)
    const railBaseY = POI_ROOF_Y + 0.12;
    const addRailingSegment = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const rot = Math.atan2(x2 - x1, z2 - z1);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, len), stairRailMat);
      topBar.position.set(mx, railBaseY + 1.0, mz);
      topBar.rotation.y = rot;
      detail.add(topBar);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, len), this.carbonMat);
      midBar.position.set(mx, railBaseY + 0.52, mz);
      midBar.rotation.y = rot;
      detail.add(midBar);

      const postCount = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < postCount; i++) {
        const t = i / (postCount - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.04, 0.075), this.carbonMat);
        post.position.set(x1 + (x2 - x1) * t, railBaseY + 0.52, z1 + (z2 - z1) * t);
        detail.add(post);
      }
    };

    addRailingSegment(-6.15, 4.02, 6.15, 4.02);   // Front cantilevered catwalk
    addRailingSegment(-6.15, 4.02, -6.15, -6.15); // Left roof edge
    addRailingSegment(-6.15, -6.15, 6.15, -6.15); // Back roof edge
    addRailingSegment(6.15, 4.02, 6.15, -1.55);   // Right front edge (stops cleanly at stair opening!)
    addRailingSegment(6.15, -4.2, 6.15, -6.15);   // Right rear edge
    addRailingSegment(8.5, -1.55, 8.5, -4.2);     // Outer stair landing rail
    addRailingSegment(6.15, -4.2, 8.5, -4.2);     // Back stair landing rail

    // 6. Lit Interior Furnishings (Server Racks, Glowing Screens, Holo-Table & Ceiling Pipes!)
    // Ceiling recessed LED light panels
    const ledMat = new THREE.MeshBasicMaterial({ color: '#e2f7ff' });
    for (const lx of [-3.2, 3.2]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.35), ledMat);
      strip.position.set(lx, POI_ROOF_Y - 0.18, -2.0);
      detail.add(strip);
    }

    const interiorLight = new THREE.PointLight('#d6f5ff', 3.4, 15, 1.4);
    interiorLight.position.set(0, 3.2, -2.0);
    interiorLight.visible = false;
    detail.add(interiorLight);

    // Twin Marathon Server Racks + Glowing Telemetry Screens along back wall (z = -5.1)
    const screenMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 0.95,
    });
    for (const sx of [-3.6, 3.6]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.2, 1.0), this.carbonMat);
      rack.position.set(sx, 1.1, -5.1);
      rack.castShadow = true;
      detail.add(rack);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 1.04), accentMat);
      trim.position.set(sx, 2.15, -5.1);
      detail.add(trim);

      const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.08), screenMat);
      monitor.position.set(sx, 1.45, -4.56);
      detail.add(monitor);
    }

    // Central Tactical Sector Holo-Table inside room (0, -2.5)
    const tableBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.96, 1.25), this.slateInteriorMat);
    tableBase.position.set(0, 0.48, -2.5);
    tableBase.castShadow = true;
    detail.add(tableBase);

    const tableRim = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.08, 1.3), accentMat);
    tableRim.position.set(0, 0.98, -2.5);
    detail.add(tableRim);

    const holoMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 1),
      new THREE.MeshBasicMaterial({ color: MARATHON_PALETTE.bioTeal, wireframe: true, transparent: true, opacity: 0.85 })
    );
    holoMesh.position.set(0, 1.58, -2.5);
    detail.add(holoMesh);

    // Exposed overhead colored conduit pipes running along interior ceiling
    const ceilingPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 11.4, 8), this.limeMat);
    ceilingPipe.rotation.z = Math.PI / 2;
    ceilingPipe.position.set(0, 3.35, -4.2);
    detail.add(ceilingPipe);

    // 7. Rooftop Mechanical Silhouette (Two-Tone Pressurized Tank, HVAC Vents, Spires & Beacon)
    const tankA = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.1, 12), this.limeMat);
    tankA.rotation.z = Math.PI / 2;
    tankA.position.set(-4.0, railBaseY + 1.05, -3.6);
    tankA.castShadow = true;
    macro.add(tankA);

    const tankB = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.1, 12), this.magentaMat);
    tankB.rotation.z = Math.PI / 2;
    tankB.position.set(-1.9, railBaseY + 1.05, -3.6);
    tankB.castShadow = true;
    macro.add(tankB);

    // Tall twin telemetry antenna spires on rear roof corners
    for (const sx of [-4.8, 4.8]) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 7.5, 6), this.carbonMat);
      spire.position.set(sx, railBaseY + 3.75, -5.2);
      macro.add(spire);
    }

    // Glowing rooftop sector beacon bar (visible across hills!)
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.3, 0.3),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 1.0 })
    );
    beacon.position.set(2.4, railBaseY + 0.45, -5.5);
    macro.add(beacon);

    // Exterior side conduit pipe wrapping down the left facade
    const extPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.0, 8), accentMat);
    extPipe.position.set(-6.35, 2.0, -4.4);
    detail.add(extPipe);

    // 8. Exterior Stacked White C35 Cargo Crates + Hydro Bio-Teal Pontoons
    const crateTex = createMarathonPanelTexture({
      bg: MARATHON_PALETTE.chalkWhite,
      fg: MARATHON_PALETTE.carbon,
      accent: accentHex,
      code: 'C35',
      subcode: op.code,
    });
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.5 });
    for (const [cx, cy, cz, ry] of [
      [-7.8, 0.7, 4.8, 0.18],
      [-7.8, 0.7, 2.8, -0.2],
      [-7.8, 1.9, 2.8, -0.2],
    ]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), crateMat);
      crate.position.set(cx, cy, cz);
      crate.rotation.y = ry;
      crate.castShadow = true;
      detail.add(crate);
    }

    if (op.style === 'hydro') {
      for (const px of [-5.2, 5.2]) {
        const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 4.0, 6, 10), this.tealMat);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(px, 0.55, 8.2);
        macro.add(tube);
      }
    }

    const doorTrigger = getPoiDoorWorldPos(op);
    return {
      macro,
      detail,
      door: {
        worldX: doorTrigger.worldX,
        worldZ: doorTrigger.worldZ,
        leftLeaf,
        rightLeaf,
        statusMat,
        interiorLight,
        holoMesh,
        openAmount: 0,
      },
    };
  }

  /**
   * Builds one of 6 unique Marathon / UESC frontier infrastructure landmarks:
   * broken transit viaduct spans, deep-space comms arrays, industrial silo clusters,
   * derelict orbital dropship wrecks, abandoned megacorp solar ruins & Compiler monolith gates.
   */
  private buildWorldStructure(st: WorldStructureDef): { macro: THREE.Group; detail: THREE.Group } {
    const macro = new THREE.Group();
    const detail = new THREE.Group();
    const y = getTerrainHeight(st.x, st.z);

    macro.position.set(st.x, y, st.z);
    macro.rotation.y = st.rotY;
    macro.scale.setScalar(st.scale);
    detail.position.set(st.x, y, st.z);
    detail.rotation.y = st.rotY;
    detail.scale.setScalar(st.scale);

    const accentHex =
      st.accent === 'crimson'
        ? MARATHON_PALETTE.crimson
        : st.accent === 'bioTeal'
          ? MARATHON_PALETTE.bioTeal
          : st.accent === 'magenta'
            ? MARATHON_PALETTE.magenta
            : MARATHON_PALETTE.acidLime;
    const accentMat =
      st.accent === 'crimson'
        ? this.crimsonMat
        : st.accent === 'bioTeal'
          ? this.tealMat
          : st.accent === 'magenta'
            ? this.magentaMat
            : this.limeMat;

    const beaconMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.15,
      roughness: 0.35,
    });

    if (st.kind === 'viaduct_pylon') {
      // Twin massive brutalist piers with clear walk-under arch + fractured elevated transit deck
      for (const px of [-5.8, 5.8]) {
        const footing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 5.0), this.carbonMat);
        footing.position.set(px, 0.5, 0);
        footing.castShadow = true;
        footing.receiveShadow = true;
        macro.add(footing);

        const pier = new THREE.Mesh(new THREE.BoxGeometry(2.1, 10.6, 3.8), this.concreteMat);
        pier.position.set(px, 5.8, 0);
        pier.castShadow = true;
        pier.receiveShadow = true;
        macro.add(pier);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 3.9), accentMat);
        stripe.position.set(px, 8.8, 0);
        macro.add(stripe);

        // Angled concrete capital flares under the bridge deck
        const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 4.6), this.carbonMat);
        cap.position.set(px, 10.6, 0);
        macro.add(cap);
      }

      // Elevated fractured concrete road/rail deck (19.5m long x 5.6m wide)
      const deckTex = createMarathonDeckTexture();
      deckTex.repeat.set(9, 3);
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(19.5, 1.15, 5.6),
        new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 })
      );
      deck.position.set(0, 11.4, 0);
      deck.castShadow = true;
      deck.receiveShadow = true;
      macro.add(deck);

      // Guardrails & bright Marathon side trims along the viaduct deck
      for (const rz of [-2.7, 2.7]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.72, 0.24), this.carbonMat);
        rail.position.set(0, 12.25, rz);
        macro.add(rail);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.22, 0.28), accentMat);
        trim.position.set(0, 11.55, rz);
        macro.add(trim);
      }

      // Overhead steel gantry arch + exposed broken steel I-beams jutting from ends
      for (const gx of [-5.8, 5.8]) {
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.8, 0.28), this.carbonMat);
        postL.position.set(gx, 13.8, -2.55);
        detail.add(postL);
        const postR = postL.clone();
        postR.position.z = 2.55;
        detail.add(postR);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 5.4), accentMat);
        cross.position.set(gx, 15.6, 0);
        detail.add(cross);
      }
      for (const side of [-1, 1]) {
        for (const bz of [-1.6, 0, 1.6]) {
          const girder = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.24), this.scorchedHullMat);
          girder.position.set(side * 10.6, 11.25, bz);
          girder.rotation.z = side * -0.18;
          detail.add(girder);
        }
      }
    } else if (st.kind === 'comms_array') {
      // Heavy concrete bunker base + 24m steel lattice mast + giant tilted parabolic dish + beacon
      const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 2.6, 8), this.concreteMat);
      base.position.y = 1.1;
      base.castShadow = true;
      base.receiveShadow = true;
      macro.add(base);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.55, 0.42, 8), accentMat);
      collar.position.y = 2.25;
      macro.add(collar);

      // 4 tapered steel lattice corner legs rising to 22m
      const legOffsets: Array<[number, number]> = [
        [-1.9, -1.9],
        [1.9, -1.9],
        [-1.9, 1.9],
        [1.9, 1.9],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 21.5, 6), this.carbonMat);
        leg.position.set(lx * 0.62, 12.6, lz * 0.62);
        leg.rotation.z = lx > 0 ? 0.065 : -0.065;
        leg.rotation.x = lz > 0 ? -0.065 : 0.065;
        leg.castShadow = true;
        macro.add(leg);
      }

      // Horizontal steel cross-platforms up the tower
      for (const ty of [6.5, 11.5, 16.5, 21.5]) {
        const span = 3.8 - (ty / 22) * 1.4;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.26, span), this.slateInteriorMat);
        deck.position.y = ty;
        macro.add(deck);
      }

      // Giant tilted deep-space parabolic relay dish at y = 23.5m
      const dishGroup = new THREE.Group();
      dishGroup.position.set(0, 23.4, 0.6);
      dishGroup.rotation.x = -0.52;
      const dishShell = new THREE.Mesh(
        new THREE.CylinderGeometry(4.6, 1.2, 1.5, 16, 1, true),
        new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.42, metalness: 0.22, side: THREE.DoubleSide })
      );
      dishShell.rotation.x = Math.PI / 2;
      dishGroup.add(dishShell);

      const dishRim = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.16, 8, 24), accentMat);
      dishRim.position.z = 0.72;
      dishGroup.add(dishRim);

      const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.6, 8), this.carbonMat);
      feedHorn.rotation.x = Math.PI / 2;
      feedHorn.position.z = 2.0;
      dishGroup.add(feedHorn);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), beaconMat);
      beacon.position.z = 3.9;
      dishGroup.add(beacon);
      macro.add(dishGroup);
    } else if (st.kind === 'silo_cluster') {
      // Concrete industrial pad + 3 towering cylindrical chemical silos + overhead pipe bridge
      const pad = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.5, 11.5), this.concreteMat);
      pad.position.y = 0.15;
      pad.receiveShadow = true;
      macro.add(pad);

      const siloSpecs: Array<[number, number, number]> = [
        [-4.8, 10.2, 2.3],
        [0, 12.8, 2.6],
        [4.8, 9.2, 2.2],
      ];
      for (let i = 0; i < siloSpecs.length; i++) {
        const [sx, sh, sr] = siloSpecs[i];
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(sr, sr, sh, 16),
          i === 1 ? this.whiteMat : this.carbonMat
        );
        body.position.set(sx, sh / 2 + 0.35, 0);
        body.castShadow = true;
        body.receiveShadow = true;
        macro.add(body);

        const dome = new THREE.Mesh(new THREE.SphereGeometry(sr, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.carbonMat);
        dome.position.set(sx, sh + 0.35, 0);
        macro.add(dome);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(sr + 0.08, sr + 0.08, 1.1, 16), accentMat);
        band.position.set(sx, sh * 0.68, 0);
        macro.add(band);

        // Glowing vertical fluid level strip on front of each silo
        const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.28, sh * 0.52, 0.2), beaconMat);
        gauge.position.set(sx, sh * 0.45, sr + 0.02);
        detail.add(gauge);
      }

      // Elevated connecting pipe manifold bridge between silos
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.35, 1.3), this.slateInteriorMat);
      bridge.position.set(0, 8.8, 0);
      macro.add(bridge);

      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 12.0, 10), accentMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 9.5, 0.4);
      detail.add(pipe);
    } else if (st.kind === 'crash_hull') {
      // Massive angled derelict UESC orbital dropship fuselage + swept delta wing half-buried in dirt
      const hullTex = createMarathonPanelTexture({
        bg: '#48525c',
        fg: MARATHON_PALETTE.chalkWhite,
        accent: accentHex,
        code: st.code,
        subcode: 'UESC // DERELICT',
        stripes: true,
      });
      const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.62, metalness: 0.38 });

      const wreck = new THREE.Group();
      wreck.position.set(0, 1.6, 0);
      wreck.rotation.set(0.22, 0, -0.34);

      const fuselage = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.4, 15.5), hullMat);
      fuselage.castShadow = true;
      fuselage.receiveShadow = true;
      wreck.add(fuselage);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.8, 4), this.scorchedHullMat);
      nose.rotation.x = Math.PI / 2;
      nose.rotation.y = Math.PI / 4;
      nose.position.set(0, -0.2, 10.4);
      wreck.add(nose);

      // Swept starboard delta wing jutting dramatically skyward!
      const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.72, 6.4), this.whiteMat);
      wing.position.set(6.8, 0.9, -1.2);
      wing.rotation.z = 0.24;
      wing.rotation.y = -0.28;
      wing.castShadow = true;
      wreck.add(wing);

      const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.78, 1.15), accentMat);
      wingStripe.position.set(6.8, 0.92, 0.2);
      wingStripe.rotation.z = 0.24;
      wingStripe.rotation.y = -0.28;
      wreck.add(wingStripe);

      // Twin scorched rear thruster bells
      for (const ex of [-1.7, 1.7]) {
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 2.4, 12), this.carbonMat);
        bell.rotation.x = Math.PI / 2;
        bell.position.set(ex, 0.1, -8.6);
        wreck.add(bell);
      }

      // Flickering damaged hull emergency beacon
      const emBeacon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 0.5), beaconMat);
      emBeacon.position.set(0, 2.32, 3.2);
      wreck.add(emBeacon);

      macro.add(wreck);

      // Scorched impact earth berm around wreck
      const berm = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 8.8, 1.1, 10), this.basaltMat);
      berm.position.set(-1.2, 0.2, -1.5);
      macro.add(berm);
    } else if (st.kind === 'solar_ruin') {
      // Abandoned megacorp solar collector array ribs on concrete mesa pad
      const pad = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.42, 10.0), this.concreteMat);
      pad.position.y = 0.12;
      pad.receiveShadow = true;
      macro.add(pad);

      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * 4.8;
        const brokenTilt = i === 2 ? 0.34 : 0;
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.4, 0.65), this.carbonMat);
        pylon.position.set(sx, 2.2, 0);
        pylon.rotation.z = brokenTilt * 0.5;
        pylon.castShadow = true;
        macro.add(pylon);

        const sail = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.16, 6.2), this.solarPanelMat);
        sail.position.set(sx, 4.35 - brokenTilt * 1.4, 0);
        sail.rotation.x = 0.44;
        sail.rotation.z = brokenTilt;
        sail.castShadow = true;
        macro.add(sail);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.12, 0.22), accentMat);
        frame.position.set(sx, 5.7 - brokenTilt * 1.4, -2.7);
        frame.rotation.z = brokenTilt;
        detail.add(frame);
      }
    } else if (st.kind === 'monolith_gate') {
      // Towering Compiler / Jjaro alien obelisk archway guarding far Anomaly zones
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 21.5, 4.4), this.basaltMat);
        pillar.position.set(side * 5.8, 10.2, 0);
        pillar.rotation.z = side * 0.08;
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        macro.add(pillar);

        // Glowing geometric energy conduit etched down the inner face
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 18.0, 0.65), beaconMat);
        seam.position.set(side * 4.15, 9.8, 0);
        seam.rotation.z = side * 0.08;
        macro.add(seam);
      }

      // Floating split obsidian lintel crowning the gate
      const lintelL = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 3.6), this.basaltMat);
      lintelL.position.set(-3.2, 21.6, 0);
      lintelL.castShadow = true;
      macro.add(lintelL);

      const lintelR = lintelL.clone();
      lintelR.position.x = 3.2;
      macro.add(lintelR);

      const coreDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), beaconMat);
      coreDiamond.position.set(0, 21.6, 0);
      macro.add(coreDiamond);
    }

    return { macro, detail };
  }

  /**
   * Builds unique natural geological formations so each outer biome has an unmistakable silhouette:
   * walk-under sandstone/slate rock arches, volcanic hexagonal basalt columns, glowing cryo crystal spires & layered mesas.
   */
  private buildNaturalLandmark(lm: NaturalLandmarkDef): { macro: THREE.Group; detail: THREE.Group } {
    const macro = new THREE.Group();
    const detail = new THREE.Group();
    const y = getTerrainHeight(lm.x, lm.z);

    macro.position.set(lm.x, y, lm.z);
    macro.rotation.y = lm.rotY;
    macro.scale.setScalar(lm.scale);
    detail.position.set(lm.x, y, lm.z);
    detail.rotation.y = lm.rotY;
    detail.scale.setScalar(lm.scale);

    const biome = getBiomeAt(lm.x, lm.z);

    if (lm.kind === 'rock_arch') {
      const rockMain = biome === 'basalt_ridge' ? this.basaltMat : this.sandstoneMat;
      const rockTrim = biome === 'basalt_ridge' ? this.rockMat : this.sandstoneDarkMat;

      // Left & right wide stone buttresses with clear ~9m wide x 7.5m tall walk-under passage
      for (const side of [-1, 1]) {
        const base = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 0), rockTrim);
        base.scale.set(1.15, 1.35, 1.15);
        base.position.set(side * 6.8, 2.8, 0);
        base.castShadow = true;
        base.receiveShadow = true;
        macro.add(base);

        const mid = new THREE.Mesh(new THREE.DodecahedronGeometry(2.7, 0), rockMain);
        mid.scale.set(1.0, 1.45, 1.0);
        mid.position.set(side * 5.6, 6.4, 0);
        mid.rotation.z = side * 0.34;
        mid.castShadow = true;
        macro.add(mid);
      }

      // Sculpted overhead curved rock bridge segments
      const crownGeo = new THREE.DodecahedronGeometry(2.4, 0);
      const segments: Array<[number, number, number]> = [
        [-3.0, 9.2, 0.25],
        [0, 9.8, 0],
        [3.0, 9.2, -0.25],
      ];
      for (const [ax, ay, rz] of segments) {
        const block = new THREE.Mesh(crownGeo, rockMain);
        block.scale.set(1.45, 0.72, 1.05);
        block.position.set(ax, ay, 0);
        block.rotation.z = rz;
        block.castShadow = true;
        block.receiveShadow = true;
        macro.add(block);
      }
    } else if (lm.kind === 'basalt_columns') {
      // Tightly packed hexagonal volcanic basalt pillar cluster (staggered heights 2.8m -> 13.5m)
      const cols: Array<[number, number, number, number]> = [
        [0, 0, 1.75, 13.2],
        [2.5, 0.7, 1.55, 10.4],
        [-2.4, 1.1, 1.6, 9.2],
        [1.1, -2.4, 1.5, 11.4],
        [-1.8, -2.1, 1.45, 7.6],
        [3.8, -1.6, 1.35, 6.2],
        [-3.9, -0.6, 1.4, 5.4],
        [0.4, 2.8, 1.45, 6.8],
        [2.9, 2.7, 1.3, 4.1],
        [-2.8, 3.1, 1.25, 3.4],
        [-0.4, -4.1, 1.3, 4.6],
      ];
      for (let i = 0; i < cols.length; i++) {
        const [cx, cz, cr, ch] = cols[i];
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(cr, cr * 1.04, ch, 6),
          i % 3 === 0 ? this.rockMat : this.basaltMat
        );
        col.position.set(cx, ch / 2 - 0.5, cz);
        col.castShadow = true;
        col.receiveShadow = true;
        macro.add(col);
      }
    } else if (lm.kind === 'crystal_spire') {
      // Dark crystalline rock base + dramatic angled glowing translucent cryo/violet crystal prisms
      const rockBase = new THREE.Mesh(new THREE.DodecahedronGeometry(3.6, 0), this.basaltMat);
      rockBase.scale.set(1.35, 0.65, 1.25);
      rockBase.position.set(0, 1.2, 0);
      rockBase.castShadow = true;
      rockBase.receiveShadow = true;
      macro.add(rockBase);

      const useViolet = biome === 'marsh_lagoon' || lm.x > 0;
      const crysMat = useViolet ? this.crystalVioletMat : this.crystalMat;

      const shards: Array<[number, number, number, number, number, number]> = [
        [0, 0, 1.25, 14.2, 0.08, -0.06],
        [2.2, 1.1, 0.92, 10.6, 0.28, -0.24],
        [-2.1, 1.4, 0.88, 9.4, 0.24, 0.3],
        [1.5, -2.0, 0.82, 8.8, -0.26, -0.22],
        [-1.9, -1.7, 0.78, 7.6, -0.32, 0.26],
        [3.4, -0.5, 0.62, 6.2, 0.14, -0.44],
        [-3.2, 0.2, 0.65, 5.8, -0.1, 0.42],
      ];
      for (const [sx, sz, sr, sh, rx, rz] of shards) {
        const shard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, sr, sh, 6), crysMat);
        shard.position.set(sx, sh / 2 + 0.4, sz);
        shard.rotation.set(rx, 0.4, rz);
        shard.castShadow = true;
        macro.add(shard);
      }
    } else if (lm.kind === 'mesa_butte') {
      // Layered flat-topped ochre sandstone canyon mesa stack
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.4, 3.8, 9), this.sandstoneDarkMat);
      tier1.position.y = 1.6;
      tier1.castShadow = true;
      tier1.receiveShadow = true;
      macro.add(tier1);

      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.3, 3.4, 9), this.sandstoneMat);
      tier2.position.set(0.4, 5.0, -0.3);
      tier2.castShadow = true;
      tier2.receiveShadow = true;
      macro.add(tier2);

      const tier3 = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.6, 2.8, 8), this.sandstoneDarkMat);
      tier3.position.set(0.2, 8.0, -0.2);
      tier3.castShadow = true;
      macro.add(tier3);

      // Broad overhanging sandstone caprock slab
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 4.6, 1.5, 9), this.sandstoneMat);
      cap.position.set(0.2, 10.0, -0.2);
      cap.castShadow = true;
      cap.receiveShadow = true;
      macro.add(cap);
    } else if (lm.kind === 'titan_tree') {
      // Monumental Ancient Titan Mega-Tree (flared mossy buttress roots, gnarled limbs, cathedral canopy & hanging vines!)
      const mossBarkMat = new THREE.MeshStandardMaterial({ color: '#39462d', roughness: 0.94 });
      const canopyDeepMat = new THREE.MeshStandardMaterial({ color: '#214221', roughness: 0.86 });
      const canopyMidMat = new THREE.MeshStandardMaterial({ color: '#38642b', roughness: 0.84 });
      const canopySunMat = new THREE.MeshStandardMaterial({ color: '#588535', roughness: 0.82 });

      // Massive deeply-anchored tapering column trunk
      const mainTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.85, 22.5, 9), mossBarkMat);
      mainTrunk.position.y = 9.8;
      mainTrunk.castShadow = true;
      mainTrunk.receiveShadow = true;
      macro.add(mainTrunk);

      // 6 flaring ancient root buttresses gripping the forest floor
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        const buttress = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.45, 7.2, 6), mossBarkMat);
        buttress.position.set(Math.cos(a) * 2.55, 2.2, Math.sin(a) * 2.55);
        buttress.rotation.set(Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42);
        buttress.castShadow = true;
        buttress.receiveShadow = true;
        macro.add(buttress);
      }

      // 5 sweeping colossal canopy limbs + broad layered cathedral foliage crowns
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const reach = 6.2 + (i % 2) * 2.2;
        const limbY = 18.2 + (i % 3) * 1.4;
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.95, reach, 6), this.barkDarkMat);
        limb.position.set(Math.cos(a) * (reach * 0.45), limbY, Math.sin(a) * (reach * 0.45));
        limb.rotation.set(Math.sin(a) * 0.82, 0, -Math.cos(a) * 0.82);
        limb.castShadow = true;
        macro.add(limb);

        const pad = new THREE.Mesh(
          new THREE.DodecahedronGeometry(4.6 + (i % 2) * 1.1, 0),
          i % 3 === 0 ? canopySunMat : i % 2 === 0 ? canopyMidMat : canopyDeepMat
        );
        pad.scale.set(1.38, 0.44, 1.32);
        pad.position.set(Math.cos(a) * (reach * 0.88), limbY + 2.8, Math.sin(a) * (reach * 0.88));
        pad.castShadow = true;
        pad.receiveShadow = true;
        macro.add(pad);

        // Hanging forest vine tendrils draping beneath major canopy boughs
        const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 5.2 + (i % 3) * 1.4, 4), this.vineMat);
        vine.position.set(Math.cos(a) * (reach * 0.72), limbY - 0.8, Math.sin(a) * (reach * 0.72));
        detail.add(vine);
      }

      // Towering central cathedral crown cap
      const crownCap = new THREE.Mesh(new THREE.DodecahedronGeometry(6.2, 0), canopyMidMat);
      crownCap.scale.set(1.32, 0.46, 1.28);
      crownCap.position.set(0, 23.6, 0);
      crownCap.castShadow = true;
      macro.add(crownCap);
    } else if (lm.kind === 'tiered_spire') {
      // Dramatic Satisfactory-style Elevated Terraced Rock Spire with cantilevered stone strata shelves!
      const isCoast = biome === 'marsh_lagoon';
      const isBasalt = biome === 'basalt_ridge';
      const isCrimson = biome === 'cryo_timber';
      const mainRock = isCoast
        ? this.coastalRockMat
        : isBasalt
          ? this.basaltMat
          : isCrimson
            ? this.cairnStoneMat
            : this.sandstoneMat;
      const darkRock = isCoast
        ? this.coastalRockDarkMat
        : isBasalt
          ? this.rockMat
          : isCrimson
            ? this.rockMat
            : this.sandstoneDarkMat;

      // Deep anchor plinth + 6 irregular cantilevered rock shelf strata rising to ~23m!
      const tiers: Array<[number, number, number, number, number, number]> = [
        // [ox, oz, y, topR, botR, h]
        [0, 0, 0.6, 5.8, 7.6, 5.6],
        [0.6, -0.4, 5.2, 6.4, 4.9, 3.6],
        [-0.4, 0.5, 8.8, 4.8, 5.6, 3.8],
        [0.7, 0.2, 12.6, 5.9, 4.3, 3.4],
        [-0.5, -0.4, 16.2, 4.2, 4.9, 3.8],
        [0.2, 0.3, 19.8, 5.4, 3.9, 3.2],
      ];
      for (let i = 0; i < tiers.length; i++) {
        const [ox, oz, ty, tr, br, th] = tiers[i];
        const slab = new THREE.Mesh(
          new THREE.CylinderGeometry(tr, br, th, 8),
          i % 2 === 0 ? darkRock : mainRock
        );
        slab.position.set(ox, ty, oz);
        slab.rotation.y = i * 0.55;
        slab.castShadow = true;
        slab.receiveShadow = true;
        macro.add(slab);
      }

      // Spire crown: lush mossy top cap + dramatic spire-top gnarled canopy tree (no alien violet coral!)
      {
        const mossCap = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.4, 0.7, 8), this.mossCapMat);
        mossCap.position.set(0.2, 21.6, 0.3);
        macro.add(mossCap);

        const topTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 6.2, 7), this.barkPaleMat);
        topTrunk.position.set(0.2, 24.4, 0.3);
        topTrunk.castShadow = true;
        macro.add(topTrunk);

        const topLeafMat = new THREE.MeshStandardMaterial({
          color: isCrimson ? '#d95272' : isBasalt ? '#224436' : isCoast ? '#3c8f42' : '#3d692e',
          roughness: 0.84,
        });
        const topCrown = new THREE.Mesh(this.umbrellaCrownGeo, topLeafMat);
        topCrown.position.set(0.2, 27.6, 0.3);
        topCrown.scale.setScalar(1.9);
        topCrown.castShadow = true;
        macro.add(topCrown);
      }
    } else if (lm.kind === 'coral_reef_shelf') {
      // NE Spire Coast Cantilevered Coastal Limestone Shelves + Dense Alien Violet/Magenta Coral Outcrop (Image 3 left!)
      const shelves: Array<[number, number, number, number, number]> = [
        [0, 0, 1.0, 5.2, 2.4],
        [1.1, 0.4, 3.0, 4.4, 1.6],
        [-0.9, -0.6, 4.4, 3.2, 1.3],
      ];
      for (let i = 0; i < shelves.length; i++) {
        const [sx, sz, sy, sr, sh] = shelves[i];
        const shelf = new THREE.Mesh(
          new THREE.CylinderGeometry(sr * 1.12, sr * 0.78, sh, 8),
          i % 2 === 0 ? this.coastalRockDarkMat : this.coastalRockMat
        );
        shelf.position.set(sx, sy, sz);
        shelf.rotation.y = i * 0.8;
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        macro.add(shelf);
      }

      const coralA = new THREE.MeshStandardMaterial({
        color: '#6b47b5',
        emissive: '#2a1259',
        emissiveIntensity: 0.28,
        roughness: 0.52,
      });
      const coralB = new THREE.MeshStandardMaterial({
        color: '#a34a9e',
        emissive: '#421247',
        emissiveIntensity: 0.3,
        roughness: 0.52,
      });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = 1.6 + (i % 2) * 1.4;
        const cMesh = new THREE.Mesh(this.coralGeo, i % 2 === 0 ? coralA : coralB);
        cMesh.position.set(Math.cos(a) * r, i < 3 ? 2.1 : 3.7, Math.sin(a) * r);
        cMesh.scale.setScalar(1.05 + (i % 3) * 0.35);
        cMesh.rotation.y = a;
        cMesh.castShadow = true;
        macro.add(cMesh);
      }
    } else if (lm.kind === 'crimson_cairn_grove') {
      // SW Crimson Bamboo Zen Cairn Grove (Stacked Smooth River-Stone Cairn + Glowing Emerald Shard + Stilt-Root Giant!)
      const pebbleBed = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.38, 12), this.rockMat);
      pebbleBed.position.y = 0.14;
      pebbleBed.receiveShadow = true;
      macro.add(pebbleBed);

      // 4 smoothly balanced stacked river stones (Image 2 centerpiece!)
      const stones: Array<[number, number, number]> = [
        [2.05, 0.85, 0.82],
        [1.35, 0.62, 1.98],
        [0.95, 0.48, 2.86],
        [1.45, 0.32, 3.46],
      ];
      for (const [rx, ry, sy] of stones) {
        const stone = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), this.cairnStoneMat);
        stone.scale.set(rx, ry, rx * 0.92);
        stone.position.y = sy;
        stone.castShadow = true;
        stone.receiveShadow = true;
        macro.add(stone);
      }

      // Luminous pale-emerald mineral cluster crowning the stacked zen cairn
      const cairnGlowMat = new THREE.MeshStandardMaterial({
        color: '#a7f3d0',
        emissive: '#34d399',
        emissiveIntensity: 0.72,
        roughness: 0.2,
      });
      const crownCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), cairnGlowMat);
      crownCrystal.scale.set(1.25, 0.85, 1.1);
      crownCrystal.position.y = 4.05;
      macro.add(crownCrystal);

      // Towering stilt-rooted Crimson Canopy Giant standing watch right beside the cairn
      const giantTrunk = new THREE.Mesh(this.crimsonTrunkGeo, this.barkPaleMat);
      giantTrunk.position.set(-4.6, -0.1, -1.2);
      giantTrunk.scale.set(2.4, 21.0, 2.4);
      giantTrunk.castShadow = true;
      giantTrunk.receiveShadow = true;
      macro.add(giantTrunk);

      const giantLeafMat = new THREE.MeshStandardMaterial({ color: '#df5676', roughness: 0.84 });
      const giantCrown = new THREE.Mesh(this.crimsonCrownGeo, giantLeafMat);
      giantCrown.position.set(-4.6, 18.4, -1.2);
      giantCrown.scale.setScalar(2.25);
      giantCrown.castShadow = true;
      macro.add(giantCrown);
    } else if (lm.kind === 'swamp_pod_tree') {
      // Towering Blighted Marsh Bulbous Pod Tree (splayed mangrove stilt-roots + dark ribbed spore sac with cyan veins!)
      const rootBark = this.barkDarkMat;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 6.2, 6), rootBark);
        stilt.position.set(Math.cos(a) * 1.85, 2.3, Math.sin(a) * 1.85);
        stilt.rotation.z = -Math.cos(a) * 0.44;
        stilt.rotation.x = Math.sin(a) * 0.44;
        stilt.castShadow = true;
        stilt.receiveShadow = true;
        macro.add(stilt);
      }

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.85, 13.8, 8), rootBark);
      stem.position.y = 7.4;
      stem.castShadow = true;
      stem.receiveShadow = true;
      macro.add(stem);

      // Giant bulbous ovoid dark obsidian-slate spore pod crowning the stilt trunk
      const pod = new THREE.Mesh(new THREE.DodecahedronGeometry(3.35, 1), this.swampPodSacMat);
      pod.scale.set(0.95, 1.24, 0.95);
      pod.position.y = 16.4;
      pod.castShadow = true;
      macro.add(pod);

      // Pale bio-cyan fissure veins glowing across the pod shell
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.09, 6, 16), this.swampPodVeinMat);
        ring.position.y = 16.4;
        ring.rotation.set(0.35 + i * 0.65, i * 0.95, 0.25);
        macro.add(ring);
      }

      // Dark woody tendrils clutching the underside of the pod
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const tendril = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 3.8, 5), rootBark);
        tendril.position.set(Math.cos(a) * 1.45, 13.8, Math.sin(a) * 1.45);
        tendril.rotation.z = -Math.cos(a) * 0.55;
        tendril.rotation.x = Math.sin(a) * 0.55;
        macro.add(tendril);
      }
    }

    return { macro, detail };
  }

  /** Creates a lush, dense, multi-lobed volumetric toxic miasma fog cloud texture (allocated once). */
  private createToxicGasCloudTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    // Rich layered soft fog lobes (thick chartreuse-olive core feathering seamlessly to 0 at edges!)
    const lobes: Array<[number, number, number, string, string]> = [
      [128, 128, 114, 'rgba(196, 238, 62, 0.88)', 'rgba(140, 192, 32, 0.42)'],
      [94, 112, 82, 'rgba(218, 250, 88, 0.74)', 'rgba(154, 206, 38, 0.34)'],
      [162, 118, 80, 'rgba(168, 214, 42, 0.72)', 'rgba(124, 174, 28, 0.32)'],
      [124, 156, 78, 'rgba(148, 198, 34, 0.68)', 'rgba(112, 160, 24, 0.28)'],
      [104, 148, 64, 'rgba(182, 226, 48, 0.56)', 'rgba(128, 178, 30, 0.24)'],
      [154, 150, 62, 'rgba(176, 222, 46, 0.54)', 'rgba(122, 172, 28, 0.22)'],
    ];
    for (const [cx, cy, r, coreCol, midCol] of lobes) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
      g.addColorStop(0.0, coreCol);
      g.addColorStop(0.48, midCol);
      g.addColorStop(0.82, 'rgba(116, 164, 26, 0.08)');
      g.addColorStop(1.0, 'rgba(104, 150, 24, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /** Creates a lush, dense, multi-lobed volumetric crimson fungal spore-gas cloud texture (allocated once). */
  private createCrimsonGasCloudTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    const lobes: Array<[number, number, number, string, string]> = [
      [128, 128, 114, 'rgba(235, 52, 84, 0.88)', 'rgba(176, 22, 50, 0.44)'],
      [94, 112, 82, 'rgba(255, 88, 116, 0.74)', 'rgba(194, 28, 58, 0.36)'],
      [162, 118, 80, 'rgba(216, 36, 68, 0.72)', 'rgba(158, 18, 44, 0.32)'],
      [124, 156, 78, 'rgba(198, 28, 58, 0.68)', 'rgba(142, 16, 40, 0.28)'],
      [104, 148, 64, 'rgba(230, 48, 78, 0.56)', 'rgba(164, 22, 48, 0.24)'],
      [154, 150, 62, 'rgba(222, 42, 74, 0.54)', 'rgba(154, 20, 44, 0.22)'],
    ];
    for (const [cx, cy, r, coreCol, midCol] of lobes) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
      g.addColorStop(0.0, coreCol);
      g.addColorStop(0.48, midCol);
      g.addColorStop(0.82, 'rgba(136, 16, 38, 0.08)');
      g.addColorStop(1.0, 'rgba(116, 14, 34, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Builds a segmented organic BIO-09 Toxic Spore-Chimney with 3-layer dense heavy miasma fog:
   *  1. Top anemone crown mouth cascading plumes (8 sprites)
   *  2. Spore-sac vent streams anchored directly to all 8 trunk sacs (8 sprites)
   *  3. Slowly settling & outward-spreading terrain-hugging dense ground fog blanket (16 sprites)
   */
  private buildToxicSpire(sp: ToxicSpireDef): {
    group: THREE.Group;
    anim: AnimatedToxicSpire;
    disposables: Array<THREE.BufferGeometry | THREE.Material>;
  } {
    const group = new THREE.Group();
    const y = getTerrainHeight(sp.x, sp.z);
    const isFungal = sp.variant === 'fungal_mycelium';
    const cloudTex = isFungal ? this.crimsonGasCloudTex : this.toxicGasCloudTex;

    // Instantiate our segmented organic BIO-09 Toxic Spore-Chimney (marsh or crimson-fungus-infected palette)
    const rig = createToxicSpireMesh({
      pose: 'dormant',
      variant: sp.variant ?? 'marsh',
      scale: sp.scale,
      includeGroundPatch: false,
      includeScaleRunner: false,
      showGasPlume: false,
      castShadows: true,
    });
    rig.root.position.set(sp.x, y - 0.04, sp.z);
    rig.root.rotation.y = sp.rotY;
    group.add(rig.root);

    // Collect per-instance geometries & materials for clean chunk disposal (cached CanvasTextures remain untouched!)
    const dispSet = new Set<THREE.BufferGeometry | THREE.Material>();
    rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry) dispSet.add(mesh.geometry);
        if (Array.isArray(mesh.material)) {
          for (const m of mesh.material) dispSet.add(m);
        } else if (mesh.material) {
          dispSet.add(mesh.material);
        }
      }
      const spr = obj as THREE.Sprite;
      if (spr.isSprite && spr.material) {
        dispSet.add(spr.material);
      }
    });

    // Compute exact world-space positions & outward unit vectors for all 8 green spore sacs
    rig.root.updateMatrixWorld(true);
    const tmpSacWorld = new THREE.Vector3();

    // Layer 1: 8 Top Crown Mouth Cascading Plume Sprites
    const mouthPuffs: AnimatedToxicSpire['mouthPuffs'] = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: isFungal ? (i % 2 === 0 ? '#ff5c78' : '#d92446') : i % 2 === 0 ? '#d8ff4c' : '#b2e428',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      dispSet.add(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(sp.x, y + 4.8 * sp.scale, sp.z);
      sprite.scale.set(2.0 * sp.scale, 1.8 * sp.scale, 1);
      sprite.visible = i < 3;
      group.add(sprite);
      mouthPuffs.push({
        sprite,
        mat,
        angle: (i / 8) * Math.PI * 2 + sp.rotY,
        phase: i / 8,
        speed: 0.25 + (i % 3) * 0.045,
        baseScale: (3.2 + (i % 3) * 0.55) * sp.scale,
        spreadDist: 3.1 + (i % 3) * 0.85,
      });
    }

    // Layer 2: 8 Spore-Sac Vent Stream Sprites (1 anchored directly on each glowing green spore sac!)
    const sacPuffs: AnimatedToxicSpire['sacPuffs'] = [];
    for (let i = 0; i < rig.sporeSacs.length; i++) {
      const sac = rig.sporeSacs[i];
      sac.pivot.getWorldPosition(tmpSacWorld);
      const dx = tmpSacWorld.x - sp.x;
      const dz = tmpSacWorld.z - sp.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const outX = dx / dLen;
      const outZ = dz / dLen;

      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: isFungal ? (i % 2 === 0 ? '#ff4868' : '#c91c3e') : i % 2 === 0 ? '#c8f538' : '#a8dc24',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      dispSet.add(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(tmpSacWorld);
      sprite.scale.set(1.6 * sp.scale, 1.4 * sp.scale, 1);
      sprite.visible = false;
      group.add(sprite);
      sacPuffs.push({
        sprite,
        mat,
        sacIndex: i,
        originX: tmpSacWorld.x,
        originY: tmpSacWorld.y,
        originZ: tmpSacWorld.z,
        outX,
        outZ,
        phase: ((i * 0.37) % 1 + 1) % 1,
        speed: 0.32 + (i % 3) * 0.055,
        baseScale: (2.8 + (i % 3) * 0.42) * sp.scale,
      });
    }

    // Layer 3: 16 Large Overlapping Ground-Settling Dense Fog Bank Sprites (3 concentric creeping rings!)
    const groundPuffs: AnimatedToxicSpire['groundPuffs'] = [];
    const ringSpecs: Array<{ count: number; rMin: number; rMax: number; reveal: number; sc: number; op: number; h: number }> = [
      // Inner pooling core around roots & dripping sacs (reveals immediately as gas settles!)
      { count: 5, rMin: 0.16, rMax: 0.38, reveal: 0.02, sc: 5.8, op: 0.62, h: 1.25 },
      // Mid dense fog carpet creeping outward across the marsh
      { count: 5, rMin: 0.42, rMax: 0.7, reveal: 0.22, sc: 6.9, op: 0.56, h: 1.38 },
      // Outer creeping heavy fog wall marking the expanding toxic hazard frontier
      { count: 6, rMin: 0.72, rMax: 0.96, reveal: 0.48, sc: 7.8, op: 0.48, h: 1.42 },
    ];
    let gpIdx = 0;
    for (const rs of ringSpecs) {
      for (let j = 0; j < rs.count; j++) {
        const frac = j / rs.count;
        const mat = new THREE.SpriteMaterial({
          map: cloudTex,
          color: isFungal
            ? gpIdx % 3 === 0
              ? '#eb3254'
              : gpIdx % 3 === 1
                ? '#c41c3c'
                : '#961430'
            : gpIdx % 3 === 0
              ? '#c4ee3a'
              : gpIdx % 3 === 1
                ? '#9ed424'
                : '#7cb820',
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        });
        dispSet.add(mat);
        const sprite = new THREE.Sprite(mat);
        sprite.position.set(sp.x, y + rs.h, sp.z);
        sprite.scale.set(rs.sc * 1.35, rs.sc * 0.72, 1);
        sprite.visible = false;
        group.add(sprite);
        groundPuffs.push({
          sprite,
          mat,
          angle: frac * Math.PI * 2 + rs.reveal * 2.1 + sp.rotY,
          radialFrac: rs.rMin + ((gpIdx * 37) % 100) / 100 * (rs.rMax - rs.rMin),
          revealStart: rs.reveal + (j % 2) * 0.07,
          phase: ((gpIdx * 0.29) % 1 + 1) % 1,
          swirlSpeed: (gpIdx % 2 === 0 ? 1 : -1) * (0.065 + (gpIdx % 3) * 0.022),
          baseScale: (rs.sc + (gpIdx % 3) * 0.65) * Math.min(1.22, 0.85 + sp.scale * 0.2),
          heightOffset: rs.h + (gpIdx % 3) * 0.22,
          baseOpacity: rs.op,
        });
        gpIdx++;
      }
    }

    return {
      group,
      disposables: Array.from(dispSet),
      anim: {
        id: sp.id,
        worldX: sp.x,
        worldY: y,
        worldZ: sp.z,
        rotY: sp.rotY,
        scale: sp.scale,
        triggerRadius: sp.triggerRadius,
        gasRadius: sp.gasRadius,
        phaseOffset: ((sp.x * 0.13 + sp.z * 0.17) % 6.28 + 6.28) % 6.28,
        rig,
        mouthPuffs,
        sacPuffs,
        groundPuffs,
        eruptAmount: sp.alwaysVenting ? 0.82 : 0,
        fogSpread01: sp.alwaysVenting ? 0.85 : 0,
        animTime: (sp.x * 0.13 + sp.z * 0.17) % 10,
        alwaysVenting: Boolean(sp.alwaysVenting),
      },
    };
  }

  /** Creates a matte-black Marathon technical endplate with a crisp oversized white '+' crosshair (Image 2). */
  private createUescCrosshairPlateTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#12161c';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#38424d';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    // Bold white central crosshair "+"
    ctx.fillStyle = '#eceff2';
    ctx.fillRect(size * 0.5 - 3, 46, 6, size - 92);
    ctx.fillRect(46, size * 0.5 - 3, size - 92, 6);
    // Corner registration bolts
    ctx.fillStyle = '#8b96a3';
    for (const bx of [28, size - 28]) {
      for (const by of [28, size - 28]) {
        ctx.fillRect(bx - 5, by - 5, 10, 10);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Creates a weathered industrial UESC compound concrete tarmac slab texture with expansion joints & damp mottling. */
  private createUescTarmacTexture(): THREE.CanvasTexture {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#4e5761';
    ctx.fillRect(0, 0, size, size);

    // Subtle rain-damp asphalt/concrete weathering patches
    const rand = createSeededRandom(37107);
    for (let i = 0; i < 120; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 48;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(20, 26, 34, 0.14)' : 'rgba(138, 150, 162, 0.08)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp 2x2 concrete expansion joints
    ctx.strokeStyle = 'rgba(18, 22, 28, 0.62)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.stroke();

    // Subtle pale concrete micro-bevels & registration "+" ticks
    ctx.strokeStyle = 'rgba(220, 228, 236, 0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, size * 0.5 - 20, size * 0.5 - 20);
    ctx.strokeRect(size * 0.5 + 10, size * 0.5 + 10, size * 0.5 - 20, size * 0.5 - 20);
    ctx.fillStyle = 'rgba(236, 239, 242, 0.24)';
    ctx.fillRect(size * 0.5 - 10, size * 0.5 - 2, 20, 4);
    ctx.fillRect(size * 0.5 - 2, size * 0.5 - 10, 4, 20);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  /** Creates a soft billowing crimson distress smoke puff sprite texture (Image 3 twin red smoke plumes). */
  private createRedSmokeTexture(): THREE.CanvasTexture {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    const lobes: Array<[number, number, number, string]> = [
      [64, 64, 54, 'rgba(230, 38, 56, 0.72)'],
      [50, 52, 36, 'rgba(248, 62, 74, 0.58)'],
      [78, 56, 36, 'rgba(196, 28, 46, 0.52)'],
      [62, 78, 34, 'rgba(168, 22, 38, 0.44)'],
    ];
    for (const [cx, cy, r, col] of lobes) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      g.addColorStop(0, col);
      g.addColorStop(0.55, 'rgba(210, 32, 48, 0.24)');
      g.addColorStop(1, 'rgba(180, 20, 36, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Builds the clean, operational Marathon Outpost-inspired **UESC Pinwheel Base** centerpiece at (24, -655):
   * 1) Clean intact chamfered octagonal poured-concrete industrial compound apron with beveled curbs & tactical rings
   * 2) Monumental 3-pronged **UESC Pinwheel Centerpiece** (`DRONE WING`, `ORIENTATION WING`, `COMMAND WING`):
   *    - Grounded heavy dark-carbon & cobalt rotary pedestal (`y = 0..10.2m`) with Acid-Lime under-hub reactor glow
   *    - 3 soaring 66m cantilevered monolithic Cobalt Ultramarine wings (`y = 9.6..20.6m`) with `UESC`/`U73` stencils
   *      and matte-black 4×3 `OPTICAL SYSTEM ARRAY` end-caps (walkable underneath, landable on top!)
   *    - 3 towering 122m Cobalt orbital sky-pylons with tension cables & pulsing crimson aviation beacons
   *    - Sweeping heavy Acid-Lime insulated power umbilical conduits plunging from hub to concrete apron
   */
  private initUescCompoundHorizonAssets(): void {
    // 1. Clean Intact Octagonal Brutalist Concrete Compound Apron (exact match with UESC_CONCRETE_POLYGON!)
    const tarmacGroup = new THREE.Group();
    const poly = UESC_CONCRETE_POLYGON;
    const shape = new THREE.Shape();
    for (let i = 0; i < poly.length; i++) {
      const wx = poly[i][0];
      const wz = poly[i][1];
      if (i === 0) shape.moveTo(wx, -wz);
      else shape.lineTo(wx, -wz);
    }
    shape.closePath();

    const slabGeo = new THREE.ShapeGeometry(shape);
    slabGeo.rotateX(-Math.PI / 2);
    const posAttr = slabGeo.attributes.position as THREE.BufferAttribute;
    const uvAttr = slabGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(i, posAttr.getX(i) / 14, posAttr.getZ(i) / 14);
    }

    const tarmacMat = new THREE.MeshStandardMaterial({
      map: this.createUescTarmacTexture(),
      color: '#cfd8e4',
      roughness: 0.84,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const slabMesh = new THREE.Mesh(slabGeo, tarmacMat);
    slabMesh.position.y = 0.036;
    slabMesh.receiveShadow = true;
    tarmacGroup.add(slabMesh);

    // Clean intact beveled steel-concrete perimeter retaining curb along all 8 apron edges
    const curbMat = new THREE.MeshStandardMaterial({ color: '#273344', roughness: 0.72, metalness: 0.32 });
    const curbStripeMat = new THREE.MeshStandardMaterial({ color: '#1b41c8', roughness: 0.45, metalness: 0.28 });
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz);
      const midX = (a[0] + b[0]) * 0.5;
      const midZ = (a[1] + b[1]) * 0.5;
      const rotY = -Math.atan2(dz, dx);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.36, 0.9), curbMat);
      curb.position.set(midX, 0.12, midZ);
      curb.rotation.y = rotY;
      curb.receiveShadow = true;
      tarmacGroup.add(curb);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(segLen * 0.98, 0.08, 0.24), curbStripeMat);
      trim.position.set(midX, 0.31, midZ);
      trim.rotation.y = rotY;
      tarmacGroup.add(trim);
    }

    // Crisp concentric tactical alignment rings & approach lane markings centered on the Pinwheel hub
    const paintWhiteMat = new THREE.MeshStandardMaterial({
      color: '#cfd9e6',
      roughness: 0.78,
      metalness: 0.06,
    });
    const paintBlueMat = new THREE.MeshStandardMaterial({
      color: '#1b43d4',
      roughness: 0.62,
      metalness: 0.14,
    });
    for (const [rIn, rOut, mat] of [
      [23.5, 24.4, paintBlueMat],
      [54.0, 54.7, paintWhiteMat],
      [86.0, 86.75, paintBlueMat],
    ] as const) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 56), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(PINWHEEL_CENTER_X, 0.052, PINWHEEL_CENTER_Z);
      tarmacGroup.add(ring);
    }

    // Soft bright floodlight floor-wash pools directly under the 3 Pinwheel wing roots (Image 1 & 3 glare!)
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 128;
    poolCanvas.height = 128;
    const pCtx = poolCanvas.getContext('2d')!;
    const pGrad = pCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    pGrad.addColorStop(0, 'rgba(225, 242, 255, 0.52)');
    pGrad.addColorStop(0.45, 'rgba(185, 222, 255, 0.22)');
    pGrad.addColorStop(1, 'rgba(140, 195, 255, 0)');
    pCtx.fillStyle = pGrad;
    pCtx.fillRect(0, 0, 128, 128);
    const poolTex = new THREE.CanvasTexture(poolCanvas);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (const arm of PINWHEEL_ARMS) {
      const fx = PINWHEEL_CENTER_X + Math.cos(arm.angle) * 28.5;
      const fz = PINWHEEL_CENTER_Z + Math.sin(arm.angle) * 28.5;
      const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), poolMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(fx, 0.062, fz);
      tarmacGroup.add(poolMesh);
    }

    this.scene.add(tarmacGroup);
    this.uescTarmacGroup = tarmacGroup;

    // 2. Monumental 3-Pronged Marathon Outpost Pinwheel Centerpiece!
    const pinwheelGroup = this.buildUescPinwheelCenterpiece();
    this.scene.add(pinwheelGroup);
    this.uescHeroGroup = pinwheelGroup;
    this.uescDrnGroup = null;
  }

  /**
   * Builds a colossal tapered 3D monolithic beveled cantilever arm (`BufferGeometry`) extending along local `+X`
   * from `r0` to `r1`, tapering horizontally from `w0` to `w1` with crisp UV mapping on both side walls,
   * stepped upper/lower armor ribs, recessed mechanical bays, rooftop glowing hatch vents & optical turret pod,
   * cavernous under-wing gantry lighting, volumetric under-hub floodlight cones, and squared-off end-cap.
   */
  private createPinwheelArmBodyGroup(
    r0: number,
    r1: number,
    w0: number,
    w1: number,
    yBot: number,
    yTop: number,
    sideMat: THREE.Material,
    sideMatFlipped: THREE.Material,
    underMat: THREE.Material,
    roofMat: THREE.Material,
    darkMat: THREE.Material,
    cobaltMat: THREE.Material,
    cobaltDarkMat: THREE.Material,
    accentLimeMat: THREE.Material,
    beaconMat: THREE.Material,
    greenLedMat: THREE.Material,
    floodWhiteMat: THREE.Material,
    warmRoofGlowMat: THREE.Material,
    floodConeMat: THREE.Material,
    hasLimeRootShroud: boolean
  ): THREE.Group {
    const armGrp = new THREE.Group();
    const len = r1 - r0;
    const h = yTop - yBot;
    const hw0 = w0 * 0.5;
    const hw1 = w1 * 0.5;
    const yMid = (yBot + yTop) * 0.5;

    // Helper to build a single oriented quad from 4 3D vertices with exact [0..1] UVs
    const makeQuad = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number],
      mat: THREE.Material
    ): THREE.Mesh => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p3], 3)
      );
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // +Z outer side wall (left-to-right from hub root r0 -> tip r1)
    armGrp.add(
      makeQuad([r0, yBot, hw0], [r1, yBot, hw1], [r1, yTop, hw1], [r0, yTop, hw0], sideMat)
    );
    // -Z outer side wall (left-to-right from tip r1 -> hub root r0, facing -Z outward with flipped layout!)
    armGrp.add(
      makeQuad([r1, yBot, -hw1], [r0, yBot, -hw0], [r0, yTop, -hw0], [r1, yTop, -hw1], sideMatFlipped)
    );
    // Underside belly (facing -Y downward, towering 14.0m overhead!)
    armGrp.add(
      makeQuad([r0, yBot, -hw0], [r1, yBot, -hw1], [r1, yBot, hw1], [r0, yBot, hw0], underMat)
    );
    // Roof deck (facing +Y upward, landable via Jetpack or Zipline at y = 30.5m!)
    armGrp.add(
      makeQuad([r0, yTop, hw0], [r1, yTop, hw1], [r1, yTop, -hw1], [r0, yTop, -hw0], roofMat)
    );
    // Inner root bulkhead cap
    armGrp.add(
      makeQuad([r0, yBot, -hw0], [r0, yBot, hw0], [r0, yTop, hw0], [r0, yTop, -hw0], darkMat)
    );

    // Stepped upper & lower horizontal armor bevel fascia ribs running full wing length (Images 1–3!)
    const sideSlopeAng = Math.atan2(hw0 - hw1, len);
    const midHw = (hw0 + hw1) * 0.5;
    for (const side of [-1, 1]) {
      // Heavy upper Cobalt roof parapet shoulder
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(len * 0.96, 1.45, 2.2), cobaltMat);
      parapet.position.set(r0 + len * 0.5, yTop + 0.68, side * (midHw - 1.15));
      parapet.rotation.y = side * sideSlopeAng;
      parapet.castShadow = true;
      parapet.receiveShadow = true;
      armGrp.add(parapet);

      // Subtle recessed dark-carbon upper armor reveal groove & lower chin bumper rail along flank
      const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(len * 0.94, 0.9, 0.65), cobaltDarkMat);
      lowerRail.position.set(r0 + len * 0.5, yBot + 0.45, side * (midHw + 0.16));
      lowerRail.rotation.y = side * sideSlopeAng;
      armGrp.add(lowerRail);

      // Recessed dark-carbon technical maintenance hatch cleanly tucked along lower mid-flank (clear of U73 & UESC!)
      const bayFrac = 0.07;
      const bayX = r0 + len * bayFrac;
      const bayHw = hw0 + (hw1 - hw0) * bayFrac;
      const alcove = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.8, 0.55), darkMat);
      alcove.position.set(bayX, yBot + 4.2, side * (bayHw + 0.1));
      alcove.rotation.y = side * sideSlopeAng;
      armGrp.add(alcove);

      const alcoveTrim = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.34, 0.65), accentLimeMat);
      alcoveTrim.position.set(bayX, yBot + 6.75, side * (bayHw + 0.12));
      alcoveTrim.rotation.y = side * sideSlopeAng;
      armGrp.add(alcoveTrim);
    }

    // Iconic Marathon Acid-Lime stepped hub-root armor shroud & upper collar fairing (exact Image 1 & 3 left wing!)
    if (hasLimeRootShroud) {
      const shroudLen = 11.2;
      const shroudX = r0 + shroudLen * 0.44;
      const limeTopHood = new THREE.Mesh(new THREE.BoxGeometry(shroudLen, 1.9, w0 * 0.94), accentLimeMat);
      limeTopHood.position.set(shroudX, yTop + 0.95, 0);
      limeTopHood.castShadow = true;
      armGrp.add(limeTopHood);

      for (const side of [-1, 1]) {
        const limeCheek = new THREE.Mesh(new THREE.BoxGeometry(8.2, h * 0.58, 0.85), accentLimeMat);
        limeCheek.position.set(r0 + 4.1, yMid + 1.5, side * (hw0 - 0.1));
        limeCheek.rotation.y = side * sideSlopeAng;
        limeCheek.castShadow = true;
        armGrp.add(limeCheek);
      }
    }

    // Rooftop 4-piece glowing warm Acid-Lime / yellow thermal exhaust hatch vents (Image 1 right wing roof!)
    for (const [rxOff, rzOff] of [
      [0.44, -2.4],
      [0.44, 2.4],
      [0.54, -2.4],
      [0.54, 2.4],
    ]) {
      const ventX = r0 + len * rxOff;
      const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 2.8), darkMat);
      ventFrame.position.set(ventX, yTop + 0.22, rzOff);
      armGrp.add(ventFrame);
      const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 1.8), warmRoofGlowMat);
      ventGlow.position.set(ventX, yTop + 0.46, rzOff);
      armGrp.add(ventGlow);
    }

    // Rooftop stepped mechanical spine boxes & slender industrial comms whip masts near inner hub shoulder
    const spineBox = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.4, 5.2), darkMat);
    spineBox.position.set(r0 + len * 0.24, yTop + 0.7, 0);
    spineBox.castShadow = true;
    armGrp.add(spineBox);
    for (const mz of [-2.0, 2.0]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 11.5, 6), darkMat);
      mast.position.set(r0 + len * 0.26, yTop + 6.5, mz);
      armGrp.add(mast);
      const mastTip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), beaconMat);
      mastTip.position.set(r0 + len * 0.26, yTop + 12.2, mz);
      armGrp.add(mastTip);
    }

    // Cobalt rooftop optical/comms sensor turret housing pod near outer quarter (Image 3 upper-right detail!)
    const roofPod = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.1, 4.4), cobaltMat);
    roofPod.position.set(r1 - 14.5, yTop + 1.55, (hw1 + 0.4) * 0.42);
    roofPod.castShadow = true;
    armGrp.add(roofPod);
    const roofPodVisor = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.65, 3.2), darkMat);
    roofPodVisor.position.set(r1 - 14.5, yTop + 2.25, (hw1 + 0.4) * 0.42);
    armGrp.add(roofPodVisor);
    const roofPodLed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 2.2), floodWhiteMat);
    roofPodLed.position.set(r1 - 11.0, yTop + 2.25, (hw1 + 0.4) * 0.42);
    armGrp.add(roofPodLed);

    // Underside heavy structural dark-carbon keel ribs, overhead gantry tracks & cool-white ceiling flood bars!
    for (let k = 0; k < 5; k++) {
      const frac = 0.14 + k * 0.19;
      const kx = r0 + len * frac;
      const kw = w0 + (w1 - w0) * frac;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, kw * 0.94), darkMat);
      rib.position.set(kx, yBot - 0.35, 0);
      armGrp.add(rib);

      // Spaced cool-white industrial ceiling floodlight bars illuminating the cavernous 14m underside!
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 1.35), floodWhiteMat);
      strip.position.set(kx + 4.4, yBot - 0.14, 0);
      armGrp.add(strip);
    }

    // Twin overhead steel crane rails running under the wing belly
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len * 0.86, 0.42, 0.48), darkMat);
      rail.position.set(r0 + len * 0.48, yBot - 0.42, side * 3.8);
      armGrp.add(rail);
    }

    // Intense Under-Hub Wing-Root Architectural Floodlight Bank + Volumetric Down-Wash Cone + Real PointLight (Image 1 & 3!)
    const floodBank = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.55, 8.8), floodWhiteMat);
    floodBank.position.set(r0 + 8.5, yBot - 0.25, 0);
    armGrp.add(floodBank);

    const underLight = new THREE.PointLight('#dff0ff', 135, 62, 1.6);
    underLight.position.set(r0 + 9.5, yBot - 1.4, 0);
    armGrp.add(underLight);

    const coneH = yBot + 0.4;
    const floodCone = new THREE.Mesh(new THREE.ConeGeometry(13.5, coneH, 20, 1, true), floodConeMat);
    floodCone.position.set(r0 + 10.5, coneH * 0.5 - 0.1, 0);
    armGrp.add(floodCone);

    // Squared-off Matte-Black "OPTICAL SYSTEM ARRAY" End-Cap at arm tip (`r1`, exact Image 1 & 3 tip!)
    const capPlate = new THREE.Mesh(new THREE.BoxGeometry(1.85, h - 0.8, w1 - 0.6), darkMat);
    capPlate.position.set(r1 + 0.5, yMid, 0);
    capPlate.castShadow = true;
    armGrp.add(capPlate);

    // Flanking cobalt armored bumper cheeks framing the recessed optical cell grid
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(2.8, h * 0.9, 1.25), cobaltMat);
      cheek.position.set(r1 + 0.78, yMid, side * (hw1 - 0.42));
      cheek.castShadow = true;
      armGrp.add(cheek);

      // Corner glowing emerald & Signal Crimson navigation markers on the tip bumper (Image 3 bottom-right!)
      const lowerLed = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.6), beaconMat);
      lowerLed.position.set(r1 + 1.65, yBot + 1.5, side * (hw1 - 0.35));
      armGrp.add(lowerLed);

      const upperLed = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.72, 0.6), greenLedMat);
      upperLed.position.set(r1 + 1.65, yTop - 1.5, side * (hw1 - 0.35));
      armGrp.add(upperLed);
    }

    // 4×3 deep recessed dark optical emitter array cells with crisp metallic louver frames across end face
    const cellMat = new THREE.MeshStandardMaterial({ color: '#080c14', roughness: 0.24, metalness: 0.82 });
    const cellCols = 4;
    const cellRows = 3;
    for (let row = 0; row < cellRows; row++) {
      for (let col = 0; col < cellCols; col++) {
        const cz = ((col + 0.5) / cellCols - 0.5) * (w1 - 3.6);
        const cy = yBot + 2.2 + ((row + 0.5) / cellRows) * (h - 4.4);
        const cell = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.1, 2.35), cellMat);
        cell.position.set(r1 + 1.42, cy, cz);
        armGrp.add(cell);
      }
    }

    // Heavy Acid-Lime diagonal tension guy-cables anchoring the upper outer wing down to concrete anchor blocks
    for (const side of [-1, 1]) {
      const topZ = side * (hw0 + (hw1 - hw0) * 0.64 + 0.3);
      const topX = r0 + len * 0.64;
      const botX = r1 + 7.5;
      const botZ = side * (hw1 + 7.4);
      for (let c = 0; c < 2; c++) {
        const cableCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(topX - c * 1.8, yTop - 0.4, topZ),
          new THREE.Vector3((topX + botX) * 0.5 - c * 0.9, yTop * 0.46, (topZ + botZ) * 0.5),
          new THREE.Vector3(botX - c * 1.4, 0.45, botZ),
        ]);
        const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 14, 0.18, 6, false), accentLimeMat);
        armGrp.add(cable);
      }
      const anchorBlock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 2.3), darkMat);
      anchorBlock.position.set(botX - 0.7, 0.58, botZ);
      armGrp.add(anchorBlock);
    }

    return armGrp;
  }

  /**
   * Builds the colossal Marathon Outpost-inspired 3-pronged **UESC Pinwheel Base** centerpiece at (24, -655):
   * - Towering 14.0m walk-under clearance / 30.5m roof deck / 84m cantilevered wings / 168m sky-pylons
   * - Heavy rotary drive-drum pedestal, ribbed vertical lift columns & Acid-Lime 01/02/03 hub shrouds
   * - Sinuous clamped Acid-Lime umbilical cascades, rooftop glowing deck louvers, volumetric floodlight cones
   *   and real under-hub & crown architectural lighting.
   */
  private buildUescPinwheelCenterpiece(): THREE.Group {
    const root = new THREE.Group();
    const baseY = getTerrainHeight(PINWHEEL_CENTER_X, PINWHEEL_CENTER_Z);
    root.position.set(PINWHEEL_CENTER_X, baseY, PINWHEEL_CENTER_Z);

    const cobaltMat = new THREE.MeshStandardMaterial({
      color: '#163cd2',
      roughness: 0.36,
      metalness: 0.24,
    });
    const cobaltDarkMat = new THREE.MeshStandardMaterial({
      color: '#0e258c',
      roughness: 0.44,
      metalness: 0.36,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#141a24',
      roughness: 0.52,
      metalness: 0.56,
    });
    const steelRibMat = new THREE.MeshStandardMaterial({
      color: '#2d3748',
      roughness: 0.46,
      metalness: 0.66,
    });
    const slateRoofMat = new THREE.MeshStandardMaterial({
      color: '#1d2738',
      roughness: 0.58,
      metalness: 0.38,
    });
    const acidLimeMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      roughness: 0.4,
      metalness: 0.16,
    });
    const limePipeMat = new THREE.MeshStandardMaterial({
      color: '#c4de26',
      roughness: 0.36,
      metalness: 0.14,
    });
    const coreGlowMat = new THREE.MeshStandardMaterial({
      color: '#5cff6e',
      emissive: '#38e858',
      emissiveIntensity: 2.2,
      roughness: 0.18,
    });
    const greenLedMat = new THREE.MeshStandardMaterial({
      color: '#4dff88',
      emissive: '#22e564',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#ff2b55',
      emissive: '#e62e4d',
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    const floodWhiteMat = new THREE.MeshStandardMaterial({
      color: '#eef8ff',
      emissive: '#d4ecff',
      emissiveIntensity: 2.6,
      roughness: 0.12,
    });
    const warmRoofGlowMat = new THREE.MeshStandardMaterial({
      color: '#e8ff66',
      emissive: '#d8f028',
      emissiveIntensity: 2.4,
      roughness: 0.18,
    });
    const catenaryGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe878',
      emissive: '#f5d442',
      emissiveIntensity: 1.85,
      roughness: 0.22,
    });
    this.uescBeaconMat = beaconMat;

    // Volumetric soft additive floodlight cone texture (vertical gradient: bright fixture -> soft fade at ground)
    const coneCanvas = document.createElement('canvas');
    coneCanvas.width = 64;
    coneCanvas.height = 128;
    const cCtx = coneCanvas.getContext('2d')!;
    const cGrad = cCtx.createLinearGradient(0, 0, 0, 128);
    cGrad.addColorStop(0, 'rgba(225, 244, 255, 0.36)');
    cGrad.addColorStop(0.45, 'rgba(185, 224, 255, 0.14)');
    cGrad.addColorStop(1, 'rgba(140, 200, 255, 0)');
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(0, 0, 64, 128);
    const coneTex = new THREE.CanvasTexture(coneCanvas);
    coneTex.colorSpace = THREE.SRGBColorSpace;
    const floodConeMat = new THREE.MeshBasicMaterial({
      map: coneTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const underMat = new THREE.MeshStandardMaterial({
      map: createPinwheelArmUndersideTexture(),
      roughness: 0.54,
      metalness: 0.44,
    });
    const hubFascia01Mat = new THREE.MeshStandardMaterial({
      map: createPinwheelHubFasciaTexture('01'),
      roughness: 0.44,
      metalness: 0.36,
    });
    const hubFascia03Mat = new THREE.MeshStandardMaterial({
      map: createPinwheelHubFasciaTexture('03'),
      roughness: 0.44,
      metalness: 0.36,
    });
    const pylonFaceMat = new THREE.MeshStandardMaterial({
      map: createPinwheelPylonTexture(false),
      roughness: 0.36,
      metalness: 0.24,
    });
    const pylonLimeMat = new THREE.MeshStandardMaterial({
      map: createPinwheelPylonTexture(true),
      roughness: 0.34,
      metalness: 0.22,
    });

    // =========================================================================
    // 1. COLOSSAL GROUNDED MECHANICAL ROTARY PEDESTAL (y = 0 .. 14.4m, r = 18.5m)
    // =========================================================================
    const groundFooting = new THREE.Mesh(
      new THREE.CylinderGeometry(PINWHEEL_PEDESTAL_RADIUS * 1.04, PINWHEEL_PEDESTAL_RADIUS * 1.12, 2.2, 12),
      carbonMat
    );
    groundFooting.position.y = 1.1;
    groundFooting.castShadow = true;
    groundFooting.receiveShadow = true;
    root.add(groundFooting);

    const rotaryCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(PINWHEEL_PEDESTAL_RADIUS * 0.9, PINWHEEL_PEDESTAL_RADIUS * 0.96, 7.6, 12),
      cobaltDarkMat
    );
    rotaryCollar.position.y = 6.0;
    rotaryCollar.castShadow = true;
    rotaryCollar.receiveShadow = true;
    root.add(rotaryCollar);

    const upperNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(PINWHEEL_PEDESTAL_RADIUS * 0.84, PINWHEEL_PEDESTAL_RADIUS * 0.9, 4.8, 12),
      carbonMat
    );
    upperNeck.position.y = 12.2;
    upperNeck.castShadow = true;
    root.add(upperNeck);

    // Massive horizontal Cobalt drive-drum rollers, armored buttresses & glowing reactor core vents (Image 1 & 3!)
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const clamp = new THREE.Group();
      clamp.rotation.y = -ang;
      root.add(clamp);

      const buttress = new THREE.Mesh(new THREE.BoxGeometry(5.6, 12.6, 4.8), i % 2 === 0 ? cobaltMat : carbonMat);
      buttress.position.set(PINWHEEL_PEDESTAL_RADIUS * 0.86, 6.5, 0);
      buttress.castShadow = true;
      clamp.add(buttress);

      // Iconic oversized cylindrical blue/steel drive-drum tucked into the pedestal socket (exact Image 1 & 3!)
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 4.4, 16), i % 2 === 0 ? cobaltMat : steelRibMat);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(PINWHEEL_PEDESTAL_RADIUS * 0.96, 3.2, 0);
      roller.castShadow = true;
      clamp.add(roller);
      const rollerHub = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 4.65, 12), carbonMat);
      rollerHub.rotation.x = Math.PI / 2;
      rollerHub.position.set(PINWHEEL_PEDESTAL_RADIUS * 0.96, 3.2, 0);
      clamp.add(rollerHub);

      // Glowing emerald/acid-lime vertical core vents
      const glowVent = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.2, 1.8), coreGlowMat);
      glowVent.position.set(PINWHEEL_PEDESTAL_RADIUS * 0.94, 8.8, 2.75);
      clamp.add(glowVent);
    }

    // 3 Ribbed Vertical Steel Lift/Accordion Columns directly beneath the Acid-Lime 01/02/03 hub pods (Image 1 & 3!)
    for (let i = 0; i < PINWHEEL_PYLONS.length; i++) {
      const p = PINWHEEL_PYLONS[i];
      const colGrp = new THREE.Group();
      colGrp.position.set(p.lx * 1.16, 0, p.lz * 1.16);
      colGrp.rotation.y = -p.angle;
      root.add(colGrp);

      const colCore = new THREE.Mesh(new THREE.BoxGeometry(3.4, PINWHEEL_ARM_BOTTOM_Y, 4.2), steelRibMat);
      colCore.position.y = PINWHEEL_ARM_BOTTOM_Y * 0.5;
      colCore.castShadow = true;
      colGrp.add(colCore);

      // Horizontal machined accordion ribs up the lift column
      for (let ry = 1.4; ry < PINWHEEL_ARM_BOTTOM_Y - 0.6; ry += 1.35) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.45, 4.65), carbonMat);
        rib.position.y = ry;
        colGrp.add(rib);
      }
    }

    // Soft emerald/lime reactor core ambient bounce light near ground pedestal
    const pedestalGlowLight = new THREE.PointLight('#52ff78', 48, 34, 1.8);
    pedestalGlowLight.position.set(0, 5.2, 0);
    root.add(pedestalGlowLight);

    // =========================================================================
    // 2. MASSIVE ELEVATED CENTRAL TRI-HUB CORE (y = 13.6 .. 36.2m, r = 21.8m)
    // =========================================================================
    const hubCoreH = PINWHEEL_ARM_HEIGHT + 2.8;
    const hubCore = new THREE.Mesh(
      new THREE.CylinderGeometry(21.8, 21.0, hubCoreH, 6),
      [hubFascia01Mat, slateRoofMat, carbonMat]
    );
    hubCore.position.y = PINWHEEL_ARM_BOTTOM_Y + hubCoreH * 0.5 - 0.4;
    hubCore.rotation.y = Math.PI / 6;
    hubCore.castShadow = true;
    hubCore.receiveShadow = true;
    root.add(hubCore);

    // Three heavy protruding Matte-Carbon & Acid-Lime hub corner pods ("01", "02", "03" from Images 1–3!)
    for (let i = 0; i < PINWHEEL_PYLONS.length; i++) {
      const p = PINWHEEL_PYLONS[i];
      const pod = new THREE.Group();
      pod.position.set(p.lx * 1.18, PINWHEEL_ARM_BOTTOM_Y + PINWHEEL_ARM_HEIGHT * 0.48, p.lz * 1.18);
      pod.rotation.y = -p.angle;
      root.add(pod);

      const podBody = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, PINWHEEL_ARM_HEIGHT * 0.86, 11.4),
        [i % 2 === 0 ? hubFascia01Mat : hubFascia03Mat, carbonMat, acidLimeMat, carbonMat, carbonMat, carbonMat]
      );
      podBody.castShadow = true;
      podBody.receiveShadow = true;
      pod.add(podBody);

      // Lower glowing Acid-Lime numbered lip block + downward white task floodlight
      const lipBlock = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.4, 11.8), acidLimeMat);
      lipBlock.position.y = -PINWHEEL_ARM_HEIGHT * 0.42;
      pod.add(lipBlock);

      const podFlood = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 5.2), floodWhiteMat);
      podFlood.position.set(2.4, -PINWHEEL_ARM_HEIGHT * 0.5 - 0.1, 0);
      pod.add(podFlood);
    }

    // Acid-Lime chamfered waist collar + stepped mechanical crown housing & warm golden-lime roof glow (Image 1 & 2!)
    const hubBelt = new THREE.Mesh(new THREE.CylinderGeometry(22.4, 22.4, 1.35, 6), acidLimeMat);
    hubBelt.position.y = PINWHEEL_ARM_BOTTOM_Y + 0.8;
    hubBelt.rotation.y = Math.PI / 6;
    root.add(hubBelt);

    const crownDeck = new THREE.Mesh(new THREE.CylinderGeometry(18.6, 20.4, 3.6, 6), carbonMat);
    crownDeck.position.y = PINWHEEL_ARM_TOP_Y + 2.8;
    crownDeck.rotation.y = Math.PI / 6;
    crownDeck.castShadow = true;
    root.add(crownDeck);

    // Illuminated warm Acid-Lime/golden perimeter crown ring glowing around the pylon bases (Image 1 & 2 top!)
    const crownGlowRing = new THREE.Mesh(new THREE.TorusGeometry(14.8, 0.55, 8, 36), warmRoofGlowMat);
    crownGlowRing.rotation.x = Math.PI / 2;
    crownGlowRing.position.y = PINWHEEL_ARM_TOP_Y + 4.7;
    root.add(crownGlowRing);

    const crownCobaltRing = new THREE.Mesh(new THREE.TorusGeometry(11.4, 1.15, 8, 24), cobaltMat);
    crownCobaltRing.rotation.x = Math.PI / 2;
    crownCobaltRing.position.y = PINWHEEL_ARM_TOP_Y + 5.2;
    root.add(crownCobaltRing);

    // Warm golden-lime crown PointLight illuminating the central hub roof & lower sky-pylons!
    const crownLight = new THREE.PointLight('#e8ff5c', 120, 68, 1.5);
    crownLight.position.set(0, PINWHEEL_ARM_TOP_Y + 8.5, 0);
    root.add(crownLight);

    // =========================================================================
    // 3. THREE COLOSSAL CANTILEVERED COBALT MONOLITHIC ARMS (84m long, 16.5m tall!)
    // =========================================================================
    for (const arm of PINWHEEL_ARMS) {
      const armSideMat = new THREE.MeshStandardMaterial({
        map: createPinwheelArmSideTexture(arm.code, false),
        roughness: 0.36,
        metalness: 0.22,
      });
      const armSideMatFlipped = new THREE.MeshStandardMaterial({
        map: createPinwheelArmSideTexture(arm.code, true),
        roughness: 0.36,
        metalness: 0.22,
      });
      const armPivot = new THREE.Group();
      armPivot.rotation.y = -arm.angle; // aligns local +X with (cos(arm.angle), sin(arm.angle))
      root.add(armPivot);

      const armBody = this.createPinwheelArmBodyGroup(
        15.2,
        arm.length,
        arm.rootWidth,
        arm.tipWidth,
        PINWHEEL_ARM_BOTTOM_Y,
        PINWHEEL_ARM_TOP_Y,
        armSideMat,
        armSideMatFlipped,
        underMat,
        slateRoofMat,
        carbonMat,
        cobaltMat,
        cobaltDarkMat,
        acidLimeMat,
        beaconMat,
        greenLedMat,
        floodWhiteMat,
        warmRoofGlowMat,
        floodConeMat,
        arm.id === 'drone_wing'
      );
      armPivot.add(armBody);

      // Iconic Sinuous Multi-Loop Thick Acid-Lime Umbilical Cable Cascades hugging the hub-root collar cleanly clear of U73 (Image 2!)
      for (const side of [-1, 1]) {
        const sideHw = arm.rootWidth * 0.5;
        // Primary thick sinusoidal S-wave cascade draped cleanly along the root shoulder & down onto the apron
        const waveCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(15.2, PINWHEEL_ARM_TOP_Y + 0.8, side * (sideHw - 0.8)),
          new THREE.Vector3(18.8, PINWHEEL_ARM_TOP_Y - 2.0, side * (sideHw + 1.8)),
          new THREE.Vector3(21.4, PINWHEEL_ARM_BOTTOM_Y + 8.8, side * (sideHw + 2.1)),
          new THREE.Vector3(24.2, PINWHEEL_ARM_BOTTOM_Y + 11.4, side * (sideHw + 1.8)),
          new THREE.Vector3(26.4, PINWHEEL_ARM_BOTTOM_Y + 3.4, side * (sideHw + 1.9)),
          new THREE.Vector3(24.0, PINWHEEL_ARM_BOTTOM_Y - 1.5, side * (sideHw + 1.2)),
          new THREE.Vector3(21.5, 1.0, side * (sideHw + 0.9)),
          new THREE.Vector3(32.0, 0.82, side * (sideHw + 9.5)),
          new THREE.Vector3(50.0, 0.78, side * (sideHw + 18.0)),
        ]);
        const primaryUmbilical = new THREE.Mesh(new THREE.TubeGeometry(waveCurve, 40, 0.82, 8, false), limePipeMat);
        primaryUmbilical.castShadow = true;
        primaryUmbilical.receiveShadow = true;
        armPivot.add(primaryUmbilical);

        // Secondary twin parallel umbilical hose running beside the primary wave
        const innerCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(14.8, PINWHEEL_ARM_TOP_Y - 1.2, side * (sideHw + 0.9)),
          new THREE.Vector3(18.0, PINWHEEL_ARM_BOTTOM_Y + 9.0, side * (sideHw + 2.5)),
          new THREE.Vector3(21.6, PINWHEEL_ARM_BOTTOM_Y + 4.0, side * (sideHw + 2.1)),
          new THREE.Vector3(19.2, 0.9, side * (sideHw - 1.0)),
          new THREE.Vector3(29.5, 0.74, side * (sideHw + 6.5)),
          new THREE.Vector3(44.0, 0.7, side * (sideHw + 14.5)),
        ]);
        const secondaryUmbilical = new THREE.Mesh(new THREE.TubeGeometry(innerCurve, 32, 0.56, 8, false), limePipeMat);
        secondaryUmbilical.castShadow = true;
        armPivot.add(secondaryUmbilical);

        // Dark matte-carbon cable clamp collars anchoring the umbilical loops to the Cobalt wall
        for (const [cx, cy] of [
          [18.8, PINWHEEL_ARM_TOP_Y - 2.0],
          [24.2, PINWHEEL_ARM_BOTTOM_Y + 11.4],
          [26.4, PINWHEEL_ARM_BOTTOM_Y + 3.4],
        ]) {
          const clampMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 2.0), carbonMat);
          clampMesh.position.set(cx, cy, side * (sideHw + 1.25));
          armPivot.add(clampMesh);
        }
      }

      // Secondary heavy dark matte-carbon ground power trunk running out from the pedestal beneath the wing
      const darkTrunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(16.5, 6.2, 3.2),
        new THREE.Vector3(24.0, 0.78, 7.2),
        new THREE.Vector3(40.0, 0.66, 17.5),
        new THREE.Vector3(60.0, 0.62, 28.0),
      ]);
      const darkTrunk = new THREE.Mesh(new THREE.TubeGeometry(darkTrunkCurve, 20, 0.66, 8, false), carbonMat);
      darkTrunk.receiveShadow = true;
      armPivot.add(darkTrunk);
    }

    // =========================================================================
    // 4. THREE SOARING 168m VERTICAL COBALT SKY-PYLONS & GLOWING CATENARIES (Images 1–3!)
    // =========================================================================
    for (let i = 0; i < PINWHEEL_PYLONS.length; i++) {
      const p = PINWHEEL_PYLONS[i];
      const pylonGrp = new THREE.Group();
      pylonGrp.position.set(p.lx, PINWHEEL_ARM_BOTTOM_Y, p.lz);
      pylonGrp.rotation.y = -p.angle;
      root.add(pylonGrp);

      const shaftH = p.height - PINWHEEL_ARM_BOTTOM_Y;
      // Rear pylon (`i === 1`) sports the bright Acid-Lime inner spine accent seen in Images 1 & 3!
      const faceMat = i === 1 ? pylonLimeMat : pylonFaceMat;
      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(p.depth, shaftH, p.width),
        [faceMat, faceMat, cobaltDarkMat, cobaltDarkMat, faceMat, faceMat]
      );
      shaft.position.y = shaftH * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pylonGrp.add(shaft);

      // Matte-carbon inner structural spine rail & stepped mechanical collars up the shaft
      const spine = new THREE.Mesh(new THREE.BoxGeometry(1.35, shaftH * 0.96, 1.95), carbonMat);
      spine.position.set(-p.depth * 0.55, shaftH * 0.48, 0);
      pylonGrp.add(spine);

      for (const cFrac of [0.16, 0.36, 0.62]) {
        const collar = new THREE.Mesh(new THREE.BoxGeometry(p.depth + 0.9, 1.6, p.width + 0.9), carbonMat);
        collar.position.y = shaftH * cFrac;
        pylonGrp.add(collar);
      }

      // Pulsing Signal Crimson aviation beacons near 50% & 98% elevation
      for (const bFrac of [0.5, 0.97]) {
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(p.depth + 0.5, 1.5, p.width + 0.5), beaconMat);
        beacon.position.y = shaftH * bFrac;
        pylonGrp.add(beacon);
      }

      // 3 Tiers of Warm Glowing Golden-Lime Catenary Light-Cables drooping cleanly between adjacent pylons (Images 1–3!)
      const nextP = PINWHEEL_PYLONS[(i + 1) % PINWHEEL_PYLONS.length];
      for (const [hLevel, sag] of [
        [46, 3.6],
        [54, 4.2],
        [82, 4.8],
      ]) {
        const sagCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(p.lx, hLevel, p.lz),
          new THREE.Vector3((p.lx + nextP.lx) * 0.5, hLevel - sag, (p.lz + nextP.lz) * 0.5),
          new THREE.Vector3(nextP.lx, hLevel, nextP.lz),
        ]);
        const sagCable = new THREE.Mesh(new THREE.TubeGeometry(sagCurve, 14, 0.18, 6, false), catenaryGlowMat);
        root.add(sagCable);
      }
    }

    return root;
  }

  /**
   * Builds the iconic ~66m leaning brutalist UESC Spire Core:
   * - Stepped concrete/white base plinth (16.4m x 16.4m x 3.65m) with glowing emerald intake louvers
   * - 6 sloped white buttresses & draped bright Bio-Teal weather tarps
   * - Canted dark-carbon & chalk-white girder spire with horizontal cross-arms ('B' / '↑' markings)
   * - Huge cantilevered Signal Orange gantry pod with matte-black '+' crosshair endplate
   * - Upper aerostat telemetry lattice with 9 suspended chalk-white pod-buoys & pulsing crimson beacons
   */
  private buildUescTallSpire(us: UescStructureDef): THREE.Group {
    const group = new THREE.Group();
    const baseY = getTerrainHeight(us.x, us.z);
    group.position.set(us.x, baseY, us.z);
    group.rotation.y = us.rotY;
    group.scale.setScalar(us.scale);

    const beaconMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.crimson,
      emissive: MARATHON_PALETTE.crimson,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    this.uescBeaconMat = beaconMat;

    // 1. Stepped Chalk-White & Matte Carbon Base Plinth (16.4m x 16.4m, 3.65m high — exact collision match!)
    const lowerBase = new THREE.Mesh(new THREE.BoxGeometry(16.4, 1.85, 16.4), this.uescDarkSteelMat);
    lowerBase.position.y = 0.92;
    lowerBase.castShadow = true;
    lowerBase.receiveShadow = true;
    group.add(lowerBase);

    const upperPlinth = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.8, 15.6), this.whiteMat);
    upperPlinth.position.y = 2.75;
    upperPlinth.castShadow = true;
    upperPlinth.receiveShadow = true;
    group.add(upperPlinth);

    // Glowing emerald-green cooling vent grilles recessed into the Spire's lower base flanks (Image 4!)
    const neonGreenMat = new THREE.MeshStandardMaterial({
      color: '#34f56b',
      emissive: '#18e04e',
      emissiveIntensity: 1.35,
      roughness: 0.3,
    });
    for (const [gx, gz, gw, gd] of [
      [-1.8, 7.95, 5.2, 0.22],
      [4.2, 7.95, 3.0, 0.22],
      [-7.95, 0.5, 0.22, 5.6],
      [7.95, -0.5, 0.22, 5.6],
      [0, -7.95, 5.8, 0.22],
    ]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(gw, 1.45, gd), neonGreenMat);
      vent.position.set(gx, 2.5, gz);
      group.add(vent);
    }

    // Plinth perimeter carbon curb & safety railing bar
    for (const side of [-1, 1]) {
      const railX = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.14, 0.14), this.uescDarkSteelMat);
      railX.position.set(0, 4.55, side * 7.7);
      group.add(railX);
      const railZ = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 15.8), this.uescDarkSteelMat);
      railZ.position.set(side * 7.7, 4.55, 0);
      group.add(railZ);
    }

    // Access ladder up the south-east plinth face
    for (const lx of [5.4, 6.1]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.8, 0.08), this.whiteMat);
      stile.position.set(lx, 1.9, 8.28);
      group.add(stile);
    }
    for (let ry = 0.5; ry <= 3.6; ry += 0.55) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.06), this.whiteMat);
      rung.position.set(5.75, ry, 8.28);
      group.add(rung);
    }

    // 2. Six Sloped Chalk-White Brutalist Structural Buttress Housings + Draped Bio-Teal Weather Tarps
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.2, 3.0), this.whiteMat);
      buttress.position.set(Math.cos(a) * 5.2, 6.0, Math.sin(a) * 5.2);
      buttress.rotation.y = -a;
      buttress.rotation.z = 0.32;
      buttress.castShadow = true;
      buttress.receiveShadow = true;
      group.add(buttress);

      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 8.4, 8), this.carbonMat);
      strut.position.set(Math.cos(a + 0.2) * 4.8, 6.8, Math.sin(a + 0.2) * 4.8);
      strut.rotation.y = -(a + 0.2);
      strut.rotation.z = 0.28;
      group.add(strut);

      if (i % 2 === 0) {
        const tarp = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 3.5), this.uescTealTarpMat);
        tarp.position.set(Math.cos(a + 0.38) * 5.7, 5.4, Math.sin(a + 0.38) * 5.7);
        tarp.rotation.set(0.18, -a - 0.38, -0.26);
        tarp.castShadow = true;
        group.add(tarp);
      }
    }

    // 3. Canted Main Brutalist Spire Column (tilted dramatically ~7°, rising to ~44m!)
    const mastGroup = new THREE.Group();
    mastGroup.position.set(0, 4.2, 0);
    mastGroup.rotation.z = -0.115;
    mastGroup.rotation.x = 0.04;
    group.add(mastGroup);

    // Core dark-carbon structural spine
    const coreSpine = new THREE.Mesh(new THREE.BoxGeometry(3.8, 40.5, 4.4), this.uescDarkSteelMat);
    coreSpine.position.y = 20.2;
    coreSpine.castShadow = true;
    coreSpine.receiveShadow = true;
    mastGroup.add(coreSpine);

    // Brushed Chalk-White chamfered front & rear armor fairings up the column
    const whiteFairing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 34.0, 1.4), this.whiteMat);
    whiteFairing.position.set(0, 18.5, 1.9);
    whiteFairing.castShadow = true;
    mastGroup.add(whiteFairing);

    const sideGirderL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 39.0, 5.2), this.carbonMat);
    sideGirderL.position.set(-2.2, 19.8, 0);
    mastGroup.add(sideGirderL);
    const sideGirderR = sideGirderL.clone();
    sideGirderR.position.x = 2.2;
    mastGroup.add(sideGirderR);

    // Iconic Cobalt-Blue & Acid-Lime thick power conduits curving up the Spire's western shaft (Image 2 center!)
    const spireBlueCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.6, 5.5, 1.8),
      new THREE.Vector3(-3.4, 14.0, 2.5),
      new THREE.Vector3(-2.6, 24.5, 2.2),
      new THREE.Vector3(-2.4, 34.0, 1.4),
    ]);
    const spireLimeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.1, 5.2, 2.2),
      new THREE.Vector3(-2.9, 13.8, 2.8),
      new THREE.Vector3(-2.1, 24.2, 2.5),
      new THREE.Vector3(-1.9, 32.0, 1.7),
    ]);
    mastGroup.add(new THREE.Mesh(new THREE.TubeGeometry(spireBlueCurve, 18, 0.34, 7, false), this.uescCobaltMat));
    mastGroup.add(new THREE.Mesh(new THREE.TubeGeometry(spireLimeCurve, 18, 0.24, 7, false), this.limeMat));

    // Bold black horizontal stencil cross-arms ("B" / "↑" industrial signage — Image 2!)
    const crossArmTex = createMarathonPanelTexture({
      bg: '#161b22',
      fg: MARATHON_PALETTE.chalkWhite,
      accent: '#f26419',
      code: 'B',
      subcode: 'UESC-07',
    });
    const crossArmMat = new THREE.MeshStandardMaterial({ map: crossArmTex, roughness: 0.5, metalness: 0.35 });
    for (const [cy, span] of [
      [19.5, 13.5],
      [29.5, 16.5],
      [37.5, 18.0],
    ]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(span, 1.55, 0.95), crossArmMat);
      arm.position.set(0, cy, 0.4);
      arm.castShadow = true;
      mastGroup.add(arm);

      // Orange end-tip registration tabs
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.6, 1.05), this.uescOrangeMat);
        cap.position.set(sx * (span * 0.5 + 0.25), cy, 0.4);
        mastGroup.add(cap);
      }
    }

    // 4. Massive Cantilevered Signal-Orange Gantry Pod with Black '+' Crosshair Faceplate (Image 2 Hero!)
    const podGroup = new THREE.Group();
    podGroup.position.set(5.4, 17.5, 5.2);
    podGroup.rotation.set(0.38, 0.32, -0.18);
    group.add(podGroup);

    const podTex = createMarathonPanelTexture({
      bg: '#f26419',
      fg: '#151a21',
      accent: MARATHON_PALETTE.chalkWhite,
      code: '07',
      subcode: 'UESC // B-07',
      stripes: true,
    });
    const podSideMat = new THREE.MeshStandardMaterial({ map: podTex, roughness: 0.42, metalness: 0.22 });
    const podMats = [
      podSideMat,
      podSideMat,
      this.uescOrangeMat,
      this.uescDarkSteelMat,
      this.uescCrosshairMat, // front +Z black faceplate with crisp white '+' crosshair!
      this.uescDarkSteelMat,
    ];
    const orangePod = new THREE.Mesh(new THREE.BoxGeometry(5.0, 5.2, 11.8), podMats);
    orangePod.castShadow = true;
    orangePod.receiveShadow = true;
    podGroup.add(orangePod);

    // Side carbon grab-rails & clamp plate along the cantilevered orange pod
    const podRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 9.6), this.uescDarkSteelMat);
    podRail.position.set(2.95, 0.4, 0.5);
    podGroup.add(podRail);
    const podClamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.8, 2.4), this.uescDarkSteelMat);
    podClamp.position.set(-2.6, 0.2, 2.2);
    podGroup.add(podClamp);

    // Connecting steel truss boom attaching orange pod back into main mast
    const podBoom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 6.5), this.uescOrangeMat);
    podBoom.position.set(0, -1.6, -7.2);
    podGroup.add(podBoom);

    // 5. Upper Aerostat Telemetry Mast & 9 Suspended Pale Chalk-White Ovoid Buoy Pods (Image 3 Hero!)
    const upperMast = new THREE.Group();
    upperMast.position.set(-4.5, 43.0, 1.5);
    group.add(upperMast);

    const tealMastMat = new THREE.MeshStandardMaterial({ color: '#2b7a72', roughness: 0.48, metalness: 0.4 });
    const upperSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.15, 21.0, 8), tealMastMat);
    upperSpine.position.y = 10.5;
    upperSpine.castShadow = true;
    upperMast.add(upperSpine);

    // 3 tiers of cross-spars holding suspended white telemetry pod-buoys (visible against the sky & mountains!)
    const buoyGeo = new THREE.CapsuleGeometry(1.05, 1.8, 6, 10);
    const tiers: Array<{ y: number; r: number; count: number }> = [
      { y: 6.5, r: 5.4, count: 3 },
      { y: 12.2, r: 6.2, count: 3 },
      { y: 17.8, r: 5.0, count: 3 },
    ];
    for (let t = 0; t < tiers.length; t++) {
      const tier = tiers[t];
      for (let k = 0; k < tier.count; k++) {
        const ang = (k / tier.count) * Math.PI * 2 + t * 0.65;
        const bx = Math.cos(ang) * tier.r;
        const bz = Math.sin(ang) * tier.r;

        // Horizontal steel support spar
        const spar = new THREE.Mesh(new THREE.BoxGeometry(tier.r, 0.16, 0.16), this.uescDarkSteelMat);
        spar.position.set(bx * 0.5, tier.y, bz * 0.5);
        spar.rotation.y = -ang;
        upperMast.add(spar);

        // Suspended pale chalk-white ovoid telemetry pod
        const buoy = new THREE.Mesh(buoyGeo, this.whiteMat);
        buoy.position.set(bx, tier.y + 1.85, bz);
        buoy.castShadow = true;
        upperMast.add(buoy);

        // Dark collar ring around buoy waist
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.32, 10), this.uescDarkSteelMat);
        collar.position.set(bx, tier.y + 1.85, bz);
        upperMast.add(collar);
      }
    }

    // Twin pulsing Signal Crimson aviation warning beacons crowning the ~65m spire peak
    const peakBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 10), beaconMat);
    peakBeacon.position.set(0, 21.4, 0);
    upperMast.add(peakBeacon);

    const midBeacon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.45), beaconMat);
    midBeacon.position.set(0, 38.6, 2.2);
    mastGroup.add(midBeacon);

    return group;
  }

  /** Creates weathered chalk-white perforated brutalist concrete cabinet texture (Image 4 flanking canyon walls). */
  private createUescWhiteCabinetTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#dfe4e9';
    ctx.fillRect(0, 0, size, size);

    // Subtle vertical dark rain-weathering streaks from the roof edge
    for (let i = 0; i < 28; i++) {
      const sx = (i * 37) % size;
      const sh = 40 + ((i * 53) % 130);
      ctx.fillStyle = 'rgba(28, 36, 44, 0.09)';
      ctx.fillRect(sx, 0, 4 + (i % 6), sh);
    }

    // Recessed architectural panel frame
    ctx.strokeStyle = 'rgba(32, 40, 50, 0.32)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    // Perforated square cooling dot-grid in upper-middle bay (Image 4 signature!)
    ctx.fillStyle = 'rgba(34, 42, 52, 0.42)';
    for (let gy = 48; gy <= 162; gy += 12) {
      for (let gx = 46; gx <= size - 46; gx += 12) {
        ctx.fillRect(gx, gy, 4, 4);
      }
    }

    // Thin crisp Signal Orange trim accent strip near the bottom
    ctx.fillStyle = '#f26419';
    ctx.fillRect(24, size - 34, 48, 8);
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(size - 64, size - 34, 38, 8);

    // Registration "+" mark
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(size * 0.5 - 8, 24, 16, 3);
    ctx.fillRect(size * 0.5 - 1.5, 17, 3, 16);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Creates matte-carbon bumper plate stamped with a bold blocky white Marathon pixel-diamond glyph (Image 4!). */
  private createPixelDiamondTexture(): THREE.CanvasTexture {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#192028';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#323d4a';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    // Blocky white hollow pixel diamond
    ctx.fillStyle = '#eceff2';
    const b = 16;
    const cells: Array<[number, number]> = [
      [3, 1], [4, 1],
      [2, 2], [5, 2],
      [1, 3], [6, 3],
      [1, 4], [6, 4],
      [2, 5], [5, 5],
      [3, 6], [4, 6],
    ];
    for (const [gx, gy] of cells) {
      ctx.fillRect(gx * b, gy * b, b - 1, b - 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Creates a bright Safety-Yellow 'A' bulkhead panel texture with black technical striping (Image 3 left!). */
  private createYellowDoorTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#dfd626';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#161b22';
    // Horizontal graphic technical ribs
    for (let y = 18; y < size; y += 34) {
      ctx.fillRect(12, y, size - 24, 5);
    }
    ctx.fillRect(14, 14, 12, size - 28);
    ctx.fillRect(size - 26, 14, 12, size - 28);
    // Bold stencil "A"
    ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
    ctx.fillText('A', size - 108, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Creates angled rooftop dark tactical reticle display texture (Image 3 center-right!). */
  private createTelemetryScreenTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#141a21';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#eceff2';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    // Crosshair + reticle rings
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 28);
    ctx.lineTo(size * 0.5, size - 28);
    ctx.moveTo(28, size * 0.5);
    ctx.lineTo(size - 28, size * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, 42, 0, Math.PI * 2);
    ctx.stroke();
    // Acid-yellow corner clamp indicators
    ctx.fillStyle = '#e4f022';
    ctx.fillRect(6, 26, 10, 44);
    ctx.fillRect(size - 16, 26, 10, 44);
    ctx.fillRect(6, size - 70, 10, 44);
    ctx.fillRect(size - 16, size - 70, 10, 44);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds the dense, enclosed, overgrown Central Spire Complex directly surrounding & connected
   * to the Hero Tall Spire (inspired directly by reference close-ups Images 3 & 4):
   * - South 'S-03' Signal-Orange Power Clamp Head plunging 6 thick cables into a twin-curb Concrete Cable Trench
   * - West massive overhead 'RDR' Signal-Orange & Carbon Gantry Boom with sagging black/yellow cables & curved hoses
   * - East overhead Orange Transfer Bridge & Pipe Manifold
   * - North overgrown Steel Pergola Breezeway
   * - 5 enterable flanking concrete Annex Buildings ('A', 'R9K-03', 'C-09', 'S-01', 'S-02')
   * - Flanking perforated white cabinet canyon walls with overhead strung wire masts
   * - GPU-instanced cascading emerald ivy curtains, rooftop hedges, grass tufts & scarlet alien wildflowers
   */
  private buildUescSpireComplex(root: THREE.Group): void {
    const rand = createSeededRandom(50399);

    const whiteCabMat = new THREE.MeshStandardMaterial({
      map: this.createUescWhiteCabinetTexture(),
      roughness: 0.72,
      metalness: 0.12,
    });
    const pixelDiamondMat = new THREE.MeshStandardMaterial({
      map: this.createPixelDiamondTexture(),
      roughness: 0.5,
      metalness: 0.25,
    });
    const yellowDoorMat = new THREE.MeshStandardMaterial({
      map: this.createYellowDoorTexture(),
      roughness: 0.46,
      metalness: 0.18,
    });
    const screenMat = new THREE.MeshStandardMaterial({
      map: this.createTelemetryScreenTexture(),
      roughness: 0.3,
      metalness: 0.35,
    });
    const neonGreenMat = new THREE.MeshStandardMaterial({
      color: '#34f56b',
      emissive: '#18e04e',
      emissiveIntensity: 1.45,
      roughness: 0.28,
    });
    const yellowCableMat = new THREE.MeshStandardMaterial({
      color: '#e5f224',
      emissive: '#94a80e',
      emissiveIntensity: 0.28,
      roughness: 0.4,
    });
    const concreteCurbMat = new THREE.MeshStandardMaterial({
      color: '#d4dadf',
      roughness: 0.82,
      metalness: 0.08,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({
      color: '#1b222b',
      roughness: 0.85,
      metalness: 0.2,
    });

    // Batched instance transform collectors for all lush overgrown nature around the Central Spire Complex
    const ivyMatrices: THREE.Matrix4[] = [];
    const shrubMatrices: THREE.Matrix4[] = [];
    const grassMatrices: THREE.Matrix4[] = [];
    const flowerMatrices: THREE.Matrix4[] = [];
    const pushInst = (
      list: THREE.Matrix4[],
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(rx, ry, rz);
      this.dummy.scale.set(sx, sy, sz);
      this.dummy.updateMatrix();
      list.push(this.dummy.matrix.clone());
    };

    const addIvyCurtain = (x: number, topY: number, z: number, dropH: number, width: number, rotY = 0) => {
      const strands = Math.max(3, Math.round(width * 1.65));
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      for (let i = 0; i < strands; i++) {
        const off = ((i + 0.5) / strands - 0.5) * width;
        const strandDrop = dropH * (0.45 + rand() * 0.55);
        const segs = Math.max(3, Math.round(strandDrop * 1.45));
        for (let k = 0; k < segs; k++) {
          const t = k / Math.max(1, segs - 1);
          const taper = 1 - t * 0.55;
          const jitterX = (rand() - 0.5) * 0.24;
          const jitterZ = (rand() - 0.5) * 0.24;
          const w = (0.34 + rand() * 0.26) * taper;
          const h = (0.42 + rand() * 0.34) * (0.85 + (1 - t) * 0.35);
          const d = (0.2 + rand() * 0.14) * taper;
          pushInst(
            ivyMatrices,
            x + (off + jitterX) * c,
            topY - t * strandDrop - 0.15,
            z - (off + jitterZ) * s,
            w,
            h,
            d,
            (rand() - 0.5) * 0.45,
            rotY + (rand() - 0.5) * 0.85,
            (rand() - 0.5) * 0.45
          );
        }
      }
    };

    const addRoofGreenery = (cx: number, roofY: number, cz: number, w: number, d: number, count: number) => {
      for (let i = 0; i < count; i++) {
        // Favor perimeter parapet edges so greenery visibly spills over corridor rooflines from ground level!
        const edgeMode = rand() < 0.72;
        let gx = cx + (rand() - 0.5) * (w - 0.8);
        let gz = cz + (rand() - 0.5) * (d - 0.8);
        if (edgeMode) {
          if (rand() < 0.5) {
            gx = cx + (rand() < 0.5 ? -1 : 1) * (w * 0.5 - 0.65);
          } else {
            gz = cz + (rand() < 0.5 ? -1 : 1) * (d * 0.5 - 0.65);
          }
        }
        const sc = 0.85 + rand() * 1.15;
        pushInst(
          shrubMatrices,
          gx,
          roofY + sc * 0.42,
          gz,
          sc * (1.05 + rand() * 0.4),
          sc * (0.68 + rand() * 0.45),
          sc * (1.05 + rand() * 0.4),
          0,
          rand() * Math.PI * 2,
          0
        );
      }
    };

    // =========================================================================
    // 1. SOUTH 'S-03' POWER CLAMP HEAD & TWIN-CURB CONCRETE CABLE TRENCH (Image 4!)
    // =========================================================================
    const s03Head = new THREE.Group();
    s03Head.position.set(-2.0, 7.5, 9.2);
    root.add(s03Head);

    const s03Tex = createMarathonPanelTexture({
      bg: '#161b22',
      fg: MARATHON_PALETTE.chalkWhite,
      accent: '#f26419',
      code: 'S-03',
      subcode: 'CORE FEED',
    });
    const s03TopMat = new THREE.MeshStandardMaterial({ map: s03Tex, roughness: 0.45, metalness: 0.35 });
    const s03Housing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.3, 4.2), s03TopMat);
    s03Housing.position.y = 1.05;
    s03Housing.castShadow = true;
    s03Head.add(s03Housing);

    const s03OrangeCore = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 3.8), this.uescOrangeMat);
    s03OrangeCore.position.y = -0.85;
    s03OrangeCore.castShadow = true;
    s03Head.add(s03OrangeCore);

    // Diagonal B&W hazard cheek plates flanking the orange S-03 jaws
    for (const sx of [-2.45, 2.45]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.85, 2.6), this.uescStripeMat);
      cheek.position.set(sx, -0.8, 0.7);
      s03Head.add(cheek);
    }
    // Crisp white cross badge on front face of S-03 orange clamp
    const crossBadge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.16), this.uescCrosshairMat);
    crossBadge.position.set(0, -1.0, 1.94);
    s03Head.add(crossBadge);

    // 6 Thick Vertical Glossy Black Umbilical Cables plunging from S-03 straight into the South Cable Trench!
    for (let i = 0; i < 6; i++) {
      const cx = -3.4 + i * 0.56;
      const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 5.2, 8), this.uescBlackCableMat);
      drop.position.set(cx, 3.1, 9.15 + (i % 2) * 0.25);
      drop.castShadow = true;
      root.add(drop);
    }
    // Orange clamp bar binding the vertical cables mid-drop
    const midClamp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 0.85), this.uescOrangeMat);
    midClamp.position.set(-2.0, 3.4, 9.25);
    root.add(midClamp);

    // Twin Waist-High Chalk-White Concrete Cable Trench Curbs (exact match with collision.ts!)
    for (const cx of [-4.4, 0.4]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.18, 22.4), concreteCurbMat);
      curb.position.set(cx, 0.59, 19.8);
      curb.castShadow = true;
      curb.receiveShadow = true;
      root.add(curb);

      // Dark pixel-diamond Marathon bumper blocks along the curb flanks (Image 4!)
      for (const pz of [11.5, 16.5, 21.5, 26.5, 30.2]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.92, 1.18), pixelDiamondMat);
        block.position.set(cx, 0.52, pz);
        root.add(block);
      }
    }
    // 5 Thick Parallel Glossy Black Heavy Power Cables running the full 22m trench length
    for (let i = 0; i < 5; i++) {
      const cableX = -3.3 + i * 0.65;
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 22.2, 8), this.uescBlackCableMat);
      cable.rotation.x = Math.PI / 2;
      cable.position.set(cableX, 0.34 + (i % 2) * 0.12, 19.8);
      cable.castShadow = true;
      root.add(cable);
    }
    // 3 Transverse White Concrete Trench Clamp Bridges with Acid-Yellow Lock Latches
    for (const bz of [10.6, 19.5, 28.4]) {
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 1.55), this.whiteMat);
      bridge.position.set(-2.0, 0.98, bz);
      bridge.castShadow = true;
      root.add(bridge);
      const latch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.8), yellowCableMat);
      latch.position.set(-2.0, 1.32, bz);
      root.add(latch);
    }

    // Overgrown Runner Walkway Floor along the right side of the South Canyon (lx: +1.5..+9.2, lz: +9..+31)
    for (const gz of [13.2, 23.8]) {
      const floorGrate = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 3.6), neonGreenMat);
      floorGrate.position.set(6.8, 0.05, gz);
      root.add(floorGrate);
      const grateFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.11, 4.0), this.uescDarkSteelMat);
      grateFrame.position.set(6.8, 0.04, gz);
      root.add(grateFrame);
    }

    // Lush damp grass & vibrant scarlet wildflower clusters along the South Cable-Trench walkway (Image 4 bottom-right!)
    for (let i = 0; i < 65; i++) {
      const gx = 1.4 + rand() * 7.8;
      const gz = 9.0 + rand() * 21.5;
      const h = 0.65 + rand() * 0.85;
      pushInst(grassMatrices, gx, 0.05, gz, 0.7 + rand() * 0.65, h, 0.7 + rand() * 0.65, 0, rand() * Math.PI * 2, 0);
      if (rand() < 0.38 && gx > 2.6) {
        pushInst(
          flowerMatrices,
          gx + (rand() - 0.5) * 0.45,
          0.26 + rand() * 0.24,
          gz + (rand() - 0.5) * 0.45,
          0.55 + rand() * 0.45,
          0.55 + rand() * 0.35,
          0.55 + rand() * 0.45,
          0,
          rand() * Math.PI * 2,
          0
        );
      }
    }
    // Small tufts of grass & red flowers creeping inside the cable trench crevices too!
    for (let i = 0; i < 20; i++) {
      const gx = -3.7 + rand() * 3.4;
      const gz = 11.5 + rand() * 18.5;
      pushInst(grassMatrices, gx, 0.12, gz, 0.55 + rand() * 0.45, 0.45 + rand() * 0.45, 0.55 + rand() * 0.45, 0, rand() * Math.PI * 2, 0);
      if (rand() < 0.3) {
        pushInst(flowerMatrices, gx, 0.36, gz, 0.48, 0.42, 0.48, 0, rand() * Math.PI * 2, 0);
      }
    }

    // =========================================================================
    // 2. WEST MASSIVE OVERHEAD 'RDR' GANTRY BOOM & FESTONING CABLES (Image 3!)
    // =========================================================================
    const rdrBoomTex = createMarathonPanelTexture({
      bg: '#f26419',
      fg: '#141920',
      accent: MARATHON_PALETTE.chalkWhite,
      code: 'RDR',
      subcode: 'M-528 // FULL RANGE',
    });
    const rdrBoomMat = new THREE.MeshStandardMaterial({ map: rdrBoomTex, roughness: 0.4, metalness: 0.24 });

    // Massive overhead orange gantry beam spanning directly from Spire to West Building A-01
    const rdrTop = new THREE.Mesh(new THREE.BoxGeometry(20.5, 2.3, 3.6), rdrBoomMat);
    rdrTop.position.set(-12.5, 10.6, -1.5);
    rdrTop.castShadow = true;
    root.add(rdrTop);

    const rdrRail = new THREE.Mesh(new THREE.BoxGeometry(21.2, 1.35, 4.0), this.uescDarkSteelMat);
    rdrRail.position.set(-12.5, 8.85, -1.5);
    rdrRail.castShadow = true;
    root.add(rdrRail);

    // Angled carbon knee-brace strut ('EM / A-GK') bracing the boom down toward the Spire
    const kneeBrace = new THREE.Mesh(new THREE.BoxGeometry(1.75, 8.8, 2.1), this.uescDarkSteelMat);
    kneeBrace.position.set(-8.2, 5.8, -1.5);
    kneeBrace.rotation.z = 0.58;
    kneeBrace.castShadow = true;
    root.add(kneeBrace);
    const kneeStripe = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.2, 2.2), this.uescStripeMat);
    kneeStripe.position.set(-8.9, 6.6, -1.5);
    kneeStripe.rotation.z = 0.58;
    root.add(kneeStripe);

    // Vertical support pier beside the West Corridor, thickly wrapped in climbing emerald vines!
    const westPier = new THREE.Mesh(new THREE.BoxGeometry(2.1, 8.2, 2.1), this.uescDarkSteelMat);
    westPier.position.set(-15.8, 4.1, -5.8);
    westPier.castShadow = true;
    root.add(westPier);
    addIvyCurtain(-14.6, 8.2, -5.8, 7.0, 2.0, Math.PI / 2);
    addIvyCurtain(-15.8, 8.2, -4.6, 6.6, 2.0, 0);

    // 7 Heavy Sagging Black + Acid-Yellow Festoon Power Cable Loops hanging beneath the RDR Boom (Image 3!)
    const loopGeo = new THREE.TorusGeometry(1.85, 0.15, 6, 14, Math.PI);
    const thinLoopGeo = new THREE.TorusGeometry(1.55, 0.06, 5, 12, Math.PI);
    for (let i = 0; i < 7; i++) {
      const fx = -19.2 + i * 2.1;
      const bLoop = new THREE.Mesh(loopGeo, this.uescBlackCableMat);
      bLoop.position.set(fx, 8.2, -0.35);
      bLoop.rotation.z = Math.PI;
      root.add(bLoop);
      if (i % 2 === 0) {
        const yLoop = new THREE.Mesh(thinLoopGeo, yellowCableMat);
        yLoop.position.set(fx + 0.35, 8.1, -2.2);
        yLoop.rotation.z = Math.PI;
        root.add(yLoop);
      }
    }

    // Twin dramatic curved thick diagonal umbilical hoses sweeping from the RDR Boom down to the West Corridor floor!
    for (const [offsetZ, rad] of [
      [0.3, 0.24],
      [-0.7, 0.2],
    ]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-12.2, 8.3, -1.5 + offsetZ),
        new THREE.Vector3(-11.4, 5.1, 1.4 + offsetZ),
        new THREE.Vector3(-10.2, 2.0, 4.6 + offsetZ),
        new THREE.Vector3(-9.6, 0.25, 7.8 + offsetZ),
      ]);
      const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, rad, 7, false), this.uescBlackCableMat);
      hose.castShadow = true;
      root.add(hose);
    }

    // West Corridor raised white-and-carbon steel grating walkway deck + lush side planter hedges & red flowers (Image 3 foreground!)
    const westDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 24.0), this.whiteMat);
    westDeck.position.set(-13.2, 0.08, 1.5);
    westDeck.receiveShadow = true;
    root.add(westDeck);
    for (const rz of [-8.0, 0.0, 8.0]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.48, 0.16, 0.35), this.uescDarkSteelMat);
      strip.position.set(-13.2, 0.09, rz);
      root.add(strip);
    }
    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? -16.4 : -9.8;
      const pz = -9.5 + (i / 24) * 23.0;
      const sc = 0.72 + rand() * 0.68;
      pushInst(shrubMatrices, side + (rand() - 0.5) * 0.9, sc * 0.45, pz, sc * 1.1, sc * 0.85, sc * 1.1, 0, rand() * Math.PI * 2, 0);
      if (rand() < 0.45) {
        pushInst(flowerMatrices, side + (side < -12 ? 0.8 : -0.8), 0.36 + rand() * 0.25, pz, 0.42, 0.3, 0.42, 0, rand() * Math.PI * 2, 0);
      }
    }

    // =========================================================================
    // 3. EAST OVERHEAD ORANGE TRANSFER BRIDGE & NORTH OVERGROWN PERGOLA BREEZEWAY
    // =========================================================================
    const eastBridge = new THREE.Mesh(new THREE.BoxGeometry(15.8, 1.85, 4.4), this.uescOrangeMat);
    eastBridge.position.set(13.0, 7.2, 1.0);
    eastBridge.castShadow = true;
    root.add(eastBridge);
    const eastBridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.45, 4.6), this.uescDarkSteelMat);
    eastBridgeTrim.position.set(13.0, 6.25, 1.0);
    root.add(eastBridgeTrim);
    // Twin thick conduits & yellow cables running atop the East Bridge + hanging vines
    for (const pz of [0.1, 1.9]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 15.6, 8), this.uescBlackCableMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(13.0, 8.45, pz);
      root.add(pipe);
    }
    addIvyCurtain(13.0, 6.3, 3.25, 3.8, 9.0, 0);
    addIvyCurtain(13.0, 6.3, -1.25, 3.5, 8.0, Math.PI);

    // North Overgrown Steel Pergola Breezeway connecting Spire to North Annexes S-01 & S-02
    for (const bx of [-14, -7, 0, 7, 14]) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 11.2), this.uescDarkSteelMat);
      rafter.position.set(bx, 5.45, -12.6);
      rafter.castShadow = true;
      root.add(rafter);
    }
    for (const bz of [-16.6, -9.2]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(34.0, 0.55, 0.55), this.uescOrangeMat);
      beam.position.set(0, 5.75, bz);
      root.add(beam);
    }
    addRoofGreenery(0, 5.75, -12.6, 30.0, 9.0, 26);
    addIvyCurtain(-6, 5.6, -9.0, 3.8, 12.0, 0);
    addIvyCurtain(7, 5.6, -16.8, 3.8, 12.0, Math.PI);

    // =========================================================================
    // 4. FIVE ENTERABLE CONNECTED ANNEX BUILDINGS (Exact Collision Match!)
    // =========================================================================
    const wallT = 0.55;
    const doorHalf = 1.75;
    const doorTopY = 3.25;

    const buildAnnexBuilding = (b: SpireAnnexBuildingDef) => {
      const hx = b.width * 0.5;
      const hz = b.depth * 0.5;
      const accentHex =
        b.accent === 'yellow'
          ? '#e5dc28'
          : b.accent === 'cobalt'
            ? '#2554c7'
            : b.accent === 'teal'
              ? MARATHON_PALETTE.bioTeal
              : b.accent === 'lime'
                ? MARATHON_PALETTE.acidLime
                : '#f26419';
      const accentMat =
        b.accent === 'yellow'
          ? yellowDoorMat
          : b.accent === 'cobalt'
            ? this.uescCobaltMat
            : b.accent === 'teal'
              ? this.tealMat
              : b.accent === 'lime'
                ? this.limeMat
                : this.uescOrangeMat;

      // Dark interior floor slab + glowing interior strip light + interior equipment crate
      const intFloor = new THREE.Mesh(new THREE.PlaneGeometry(b.width - 1.0, b.depth - 1.0), darkInteriorMat);
      intFloor.rotation.x = -Math.PI / 2;
      intFloor.position.set(b.lx, 0.06, b.lz);
      intFloor.receiveShadow = true;
      root.add(intFloor);

      const intLight = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.55, 0.14, 0.42), neonGreenMat);
      intLight.position.set(b.lx, b.height - 0.65, b.lz);
      root.add(intLight);

      // Walkable concrete roof slab + dark parapet fascia
      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.2, 0.58, b.depth + 0.2), this.uescDarkSteelMat);
      roof.position.set(b.lx, b.height - 0.28, b.lz);
      roof.castShadow = true;
      roof.receiveShadow = true;
      root.add(roof);

      // Branded graphic facade panel material
      const panelTex = createMarathonPanelTexture({
        bg: '#e0e5ea',
        fg: '#161b22',
        accent: accentHex,
        code: b.code,
        subcode: b.subcode,
        stripes: b.accent === 'orange' || b.accent === 'cobalt',
      });
      const brandedMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.64, metalness: 0.16 });

      // North & South walls
      for (const side of ['north', 'south'] as const) {
        const wz = b.lz + (side === 'north' ? -hz + wallT * 0.5 : hz - wallT * 0.5);
        const wMat = side === 'south' ? brandedMat : whiteCabMat;
        if (b.doors.includes(side)) {
          const segLen = hx - doorHalf;
          if (segLen > 0.3) {
            for (const sgn of [-1, 1]) {
              const seg = new THREE.Mesh(new THREE.BoxGeometry(segLen, b.height, wallT), wMat);
              seg.position.set(b.lx + sgn * (doorHalf + segLen * 0.5), b.height * 0.5, wz);
              seg.castShadow = true;
              seg.receiveShadow = true;
              root.add(seg);
            }
          }
          const lintelH = b.height - doorTopY;
          const lintel = new THREE.Mesh(
            new THREE.BoxGeometry(doorHalf * 2 + 0.2, lintelH, wallT + 0.08),
            b.accent === 'yellow' ? yellowDoorMat : accentMat
          );
          lintel.position.set(b.lx, doorTopY + lintelH * 0.5, wz);
          lintel.castShadow = true;
          root.add(lintel);
        } else {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, wallT), wMat);
          wall.position.set(b.lx, b.height * 0.5, wz);
          wall.castShadow = true;
          wall.receiveShadow = true;
          root.add(wall);
        }
      }

      // East & West walls
      for (const side of ['west', 'east'] as const) {
        const wx = b.lx + (side === 'west' ? -hx + wallT * 0.5 : hx - wallT * 0.5);
        const isYellowDoor = b.accent === 'yellow' && side === 'east';
        const wMat = isYellowDoor ? yellowDoorMat : side === 'west' && b.accent === 'cobalt' ? brandedMat : whiteCabMat;
        if (b.doors.includes(side)) {
          const segLen = hz - doorHalf;
          if (segLen > 0.3) {
            for (const sgn of [-1, 1]) {
              const seg = new THREE.Mesh(new THREE.BoxGeometry(wallT, b.height, segLen), wMat);
              seg.position.set(wx, b.height * 0.5, b.lz + sgn * (doorHalf + segLen * 0.5));
              seg.castShadow = true;
              seg.receiveShadow = true;
              root.add(seg);
            }
          }
          const lintelH = b.height - doorTopY;
          const lintel = new THREE.Mesh(
            new THREE.BoxGeometry(wallT + 0.08, lintelH, doorHalf * 2 + 0.2),
            isYellowDoor ? yellowDoorMat : accentMat
          );
          lintel.position.set(wx, doorTopY + lintelH * 0.5, b.lz);
          lintel.castShadow = true;
          root.add(lintel);
        } else {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(wallT, b.height, b.depth), wMat);
          wall.position.set(wx, b.height * 0.5, b.lz);
          wall.castShadow = true;
          wall.receiveShadow = true;
          root.add(wall);
        }
      }

      // Cobalt graphic vertical accent band for R9K-03 (Image 3 right!)
      if (b.accent === 'cobalt') {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.18, b.height * 0.78, 3.4), this.uescCobaltMat);
        band.position.set(b.lx - hx - 0.06, b.height * 0.45, b.lz - 4.2);
        root.add(band);
      }

      // Heavy Protruding Exterior Black Elbow Pipe Manifold + Neon-Yellow Tie Cables (Image 3 right!)
      if (b.pipeSide === 'west' || b.pipeSide === 'south') {
        const isWest = b.pipeSide === 'west';
        const px = isWest ? b.lx - hx - 0.58 : b.lx;
        const pz = isWest ? b.lz + 3.6 : b.lz + hz + 0.58;
        const hPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 5.2, 10), this.uescBlackCableMat);
        if (isWest) hPipe.rotation.x = Math.PI / 2;
        else hPipe.rotation.z = Math.PI / 2;
        hPipe.position.set(px, 3.6, pz);
        hPipe.castShadow = true;
        root.add(hPipe);

        const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 3.6, 10), this.uescBlackCableMat);
        vPipe.position.set(px, 1.9, pz);
        root.add(vPipe);

        // Glowing neon-green intake grill behind the black pipe manifold + bright yellow vertical tie cables!
        const gSlot = new THREE.Mesh(
          new THREE.BoxGeometry(isWest ? 0.14 : 2.2, 1.6, isWest ? 2.2 : 0.14),
          neonGreenMat
        );
        gSlot.position.set(isWest ? b.lx - hx - 0.05 : px, 2.2, isWest ? pz : b.lz + hz + 0.05);
        root.add(gSlot);

        for (const off of [-1.4, 0, 1.4]) {
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.9, 5), yellowCableMat);
          tie.position.set(isWest ? px - 0.35 : px + off, 2.1, isWest ? pz + off : pz + 0.35);
          root.add(tie);
        }
      }

      // Angled Rooftop Reticle Telemetry Display Monitors (Image 3 center-right!)
      if (b.hasRoofScreens) {
        for (const off of [-2.4, 2.4]) {
          const scr = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.65), [
            this.uescDarkSteelMat,
            this.uescDarkSteelMat,
            this.uescDarkSteelMat,
            this.uescDarkSteelMat,
            screenMat,
            screenMat,
          ]);
          scr.position.set(b.lx + off * 0.3, b.height + 1.25, b.lz + off);
          scr.rotation.y = b.lx > 0 ? -Math.PI * 0.45 : 0;
          scr.rotation.x = -0.18;
          scr.castShadow = true;
          root.add(scr);
        }
      }

      // Overgrown Rooftop Hedges & Cascading Emerald Ivy Curtains pouring over walls (framing doorways cleanly!)
      if (b.overgrown) {
        addRoofGreenery(b.lx, b.height, b.lz, b.width, b.depth, 18);
        addIvyCurtain(b.lx - b.width * 0.28, b.height, b.lz + hz + 0.16, b.height * 0.65, b.width * 0.32, 0);
        addIvyCurtain(b.lx + b.width * 0.28, b.height, b.lz + hz + 0.16, b.height * 0.58, b.width * 0.32, 0);
        addIvyCurtain(b.lx, b.height, b.lz - hz - 0.16, b.height * 0.68, b.width * 0.55, Math.PI);
        addIvyCurtain(b.lx - hx - 0.16, b.height, b.lz, b.height * 0.72, b.depth * 0.55, -Math.PI / 2);
        // Frame the bright yellow 'A' doorway cleanly on both flanks without covering the stencil lettering
        if (b.accent === 'yellow') {
          addIvyCurtain(b.lx + hx + 0.16, b.height, b.lz - hz * 0.58, b.height * 0.72, b.depth * 0.28, Math.PI / 2);
          addIvyCurtain(b.lx + hx + 0.16, b.height, b.lz + hz * 0.58, b.height * 0.65, b.depth * 0.28, Math.PI / 2);
        } else {
          addIvyCurtain(b.lx + hx + 0.16, b.height, b.lz, b.height * 0.72, b.depth * 0.58, Math.PI / 2);
        }
      }
    };

    for (const b of SPIRE_ANNEX_BUILDINGS) {
      buildAnnexBuilding(b);
    }

    // =========================================================================
    // 5. ENCLOSED CORRIDOR WHITE CABINET WALLS & OVERHEAD WIRE MASTS (Image 4!)
    // =========================================================================
    const buildCorridorWall = (cw: SpireWallSegmentDef) => {
      const wg = new THREE.Group();
      wg.position.set(cw.lx, 0, cw.lz);
      wg.rotation.y = cw.rotY;
      root.add(wg);

      // Segmented perforated chalk-white cabinet bays (3 monolith modules with crisp expansion grooves)
      const bays = cw.style === 'white_cabinet' ? 3 : 2;
      const bayLen = cw.length / bays;
      for (let i = 0; i < bays; i++) {
        const bx = -cw.length * 0.5 + (i + 0.5) * bayLen;
        const bay = new THREE.Mesh(
          new THREE.BoxGeometry(bayLen - 0.16, cw.height, cw.thickness),
          cw.style === 'white_cabinet' ? whiteCabMat : this.concreteMat
        );
        bay.position.set(bx, cw.height * 0.5, 0);
        bay.castShadow = true;
        bay.receiveShadow = true;
        wg.add(bay);
      }

      // Dark carbon top roof cap rail
      const cap = new THREE.Mesh(new THREE.BoxGeometry(cw.length + 0.1, 0.24, cw.thickness + 0.18), this.uescDarkSteelMat);
      cap.position.y = cw.height + 0.1;
      wg.add(cap);

      // Overhead double-arm steel utility masts rising above the canyon walls (Image 4 top!)
      if (cw.hasOverheadPoles) {
        for (const px of [-cw.length * 0.34, cw.length * 0.34]) {
          const mast = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), this.uescDarkSteelMat);
          mast.position.set(px, cw.height + 1.65, 0);
          wg.add(mast);
          const whiteCollar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), this.whiteMat);
          whiteCollar.position.set(px, cw.height + 1.15, 0);
          wg.add(whiteCollar);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.4), this.uescDarkSteelMat);
          arm.position.set(px, cw.height + 2.95, 0);
          wg.add(arm);
        }
      }

      // Lush rooftop greenery & thick cascading moss/ivy drapes spilling down both corridor faces!
      if (cw.overgrown) {
        const c = Math.cos(cw.rotY);
        const s = Math.sin(cw.rotY);
        for (let i = 0; i < 7; i++) {
          const off = ((i + 0.5) / 7 - 0.5) * (cw.length - 0.8);
          const wx = cw.lx + off * c;
          const wz = cw.lz - off * s;
          const sc = 0.78 + rand() * 0.85;
          pushInst(shrubMatrices, wx, cw.height + 0.38, wz, sc * 1.1, sc * 0.72, sc * 1.1, 0, rand() * Math.PI * 2, 0);
        }
        // Thick dramatic emerald curtains facing inward into the South Canyon (Image 4 right!)
        const inwardSign = cw.lx > 0 ? -1 : 1;
        const nx = cw.rotY === 0 ? 0 : inwardSign * (cw.thickness * 0.5 + 0.22);
        const nz = cw.rotY === 0 ? (cw.thickness * 0.5 + 0.22) : 0;
        addIvyCurtain(cw.lx + nx, cw.height + 0.1, cw.lz + nz, cw.height * 0.88, cw.length * 0.82, cw.rotY);
      }
    };

    for (const cw of SPIRE_CORRIDOR_WALLS) {
      buildCorridorWall(cw);
    }

    // Strung Overhead Power Wires spanning across the South Cable-Trench Canyon between opposing wall masts (Image 4 top!)
    for (const wz of [12.0, 17.5, 23.0, 28.5]) {
      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-9.8, 7.5, wz),
        new THREE.Vector3(0.4, 6.95, wz),
        new THREE.Vector3(10.6, 7.5, wz),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 12, 0.045, 4, false), this.uescBlackCableMat);
      root.add(wire);
      // Small organic moss clumps hanging off the flanks of the overhead wires (kept clear of S-03 centerpiece!)
      pushInst(shrubMatrices, wz % 2 === 0 ? 5.2 : -6.4, 7.12, wz, 0.42, 0.34, 0.42, 0, rand() * Math.PI * 2, 0);
    }

    // =========================================================================
    // 6. FINALIZE GPU-INSTANCED OVERGROWN NATURE POOLS (4 Draw Calls Total!)
    // =========================================================================
    const ivyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    const corridorGrassMat = new THREE.MeshStandardMaterial({ color: '#2e6b35', roughness: 0.88 });
    const redFlowerMat = new THREE.MeshStandardMaterial({
      color: '#eb3d2e',
      emissive: '#78140b',
      emissiveIntensity: 0.28,
      roughness: 0.68,
    });

    const foliageShades = [
      new THREE.Color('#1f5732'),
      new THREE.Color('#286939'),
      new THREE.Color('#347a3c'),
      new THREE.Color('#1d4b31'),
    ];

    const buildInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      mats: THREE.Matrix4[],
      castShadow = false,
      tintShades?: THREE.Color[]
    ) => {
      if (mats.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, mats.length);
      for (let i = 0; i < mats.length; i++) {
        inst.setMatrixAt(i, mats[i]);
        if (tintShades) inst.setColorAt(i, tintShades[i % tintShades.length]);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = castShadow;
      inst.receiveShadow = true;
      root.add(inst);
    };

    const ivyGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const shrubGeo = new THREE.DodecahedronGeometry(0.85, 1);
    // Delicate 3-blossom alien wildflower cluster geometry (1 merged draw call!)
    const petalParts: THREE.BufferGeometry[] = [];
    for (let p = 0; p < 3; p++) {
      const a = (p / 3) * Math.PI * 2;
      const blossom = new THREE.ConeGeometry(0.18, 0.14, 5);
      blossom.rotateX(Math.PI);
      blossom.translate(Math.cos(a) * 0.18, p * 0.04, Math.sin(a) * 0.18);
      petalParts.push(blossom);
    }
    const flowerGeo = mergeStaticGeos(petalParts);
    for (const p of petalParts) p.dispose();

    buildInst(ivyGeo, ivyMat, ivyMatrices, false, foliageShades);
    buildInst(shrubGeo, shrubMat, shrubMatrices, true, foliageShades);
    buildInst(this.bladeGeo, corridorGrassMat, grassMatrices, false);
    buildInst(flowerGeo, redFlowerMat, flowerMatrices, false);
  }

  /**
   * Builds the Eastern DRN STN / NuCaloric Elevated Catwalk & Lower-Yard Complex (Reference Images 2 & 3):
   * - Hero enterable elevated Signal-Orange '2 // DRN STN' main building (y = 6.0..14.4m) with interior consoles/lights
   * - Connected stepped East Orange Annex ('1 // NuCaloric') with panoramic glass & thin orange rooftop antenna frame
   * - Multi-level Signal-Orange catwalk spine, West Helipad with giant Bio-Teal pontoons, East catwalk & 5 climbable stair flights
   * - Smaller lower buildings tucked beneath & flanking the catwalks: Cobalt-Blue 'NuCaloric' building, Matte-Black 'nU'
   *   building, under-catwalk Bio-Teal tarp supply shelters, twin carbon '1'/'2' silo towers with arching teal cables,
   *   and dense Acid-Lime + Chalk-White cargo crate clusters.
   */
  private buildUescDrnComplex(): THREE.Group {
    const root = new THREE.Group();
    const baseY = getTerrainHeight(DRN_COMPLEX_X, DRN_COMPLEX_Z);
    root.position.set(DRN_COMPLEX_X, baseY, DRN_COMPLEX_Z);

    const warmDoorGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff4c2',
      emissive: '#f7d154',
      emissiveIntensity: 1.45,
      roughness: 0.25,
    });
    const tealGlowMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 1.05,
      roughness: 0.28,
    });
    const darkFloorMat = new THREE.MeshStandardMaterial({
      color: '#1b222c',
      roughness: 0.78,
      metalness: 0.25,
    });
    const orangeDeckMat = new THREE.MeshStandardMaterial({
      color: '#ef5f17',
      roughness: 0.56,
      metalness: 0.22,
    });
    const tealTarpRoofMat = new THREE.MeshStandardMaterial({
      color: '#19d4ba',
      roughness: 0.45,
      metalness: 0.12,
    });
    const helipadTex = createMarathonPanelTexture({
      bg: '#ef5f17',
      fg: MARATHON_PALETTE.chalkWhite,
      accent: '#182028',
      code: 'H',
      subcode: 'DRN // PAD',
      dotGrid: true,
    });
    const helipadMat = new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.58, metalness: 0.2 });

    // =========================================================================
    // 1. MULTI-LEVEL SIGNAL-ORANGE CATWALK DECKS, GUARDRAILS & HELIPAD (Images 2 & 3!)
    // =========================================================================
    const addRailingSegment = (x1: number, z1: number, x2: number, z2: number, y: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.4) return;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      const rotY = -Math.atan2(dz, dx);

      for (const ry of [0.55, 1.05]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.07), this.uescDarkSteelMat);
        bar.position.set(mx, y + ry, mz);
        bar.rotation.y = rotY;
        root.add(bar);
      }
      const posts = Math.max(2, Math.round(len / 3.2) + 1);
      for (let i = 0; i < posts; i++) {
        const t = i / (posts - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.08, 0.08), this.uescDarkSteelMat);
        post.position.set(x1 + dx * t, y + 0.54, z1 + dz * t);
        root.add(post);
      }
    };

    const buildCatwalkDeck = (d: DrnCatwalkDeckDef) => {
      const deckMat = d.isHelipad
        ? [orangeDeckMat, orangeDeckMat, helipadMat, this.uescDarkSteelMat, orangeDeckMat, orangeDeckMat]
        : orangeDeckMat;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.thickness, d.depth), deckMat);
      slab.position.set(d.lx, d.y - d.thickness * 0.5, d.lz);
      slab.castShadow = true;
      slab.receiveShadow = true;
      root.add(slab);

      // Matte-carbon structural steel fascia trim hugging the lower edge of the orange catwalk
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(d.width + 0.14, 0.16, d.depth + 0.14),
        this.uescDarkSteelMat
      );
      trim.position.set(d.lx, d.y - d.thickness + 0.06, d.lz);
      root.add(trim);

      // Steel support columns dropping down to concrete tarmac
      if (d.hasPillars) {
        const colCoords: Array<[number, number]> =
          d.id === 'cw_main_spine'
            ? [
                [d.lx, d.lz - 16],
                [d.lx, d.lz - 4],
                [d.lx, d.lz + 10],
                [d.lx, d.lz + 20],
              ]
            : d.id === 'cw_east_branch'
              ? [
                  [d.lx - 6, d.lz],
                  [d.lx + 6, d.lz],
                  [d.lx + 11.5, d.lz],
                ]
              : [
                  [d.lx - d.width * 0.38, d.lz - d.depth * 0.34],
                  [d.lx + d.width * 0.38, d.lz + d.depth * 0.34],
                ];
        for (const [cx, cz] of colCoords) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, d.y - d.thickness, 0.68), this.uescOrangeMat);
          col.position.set(cx, (d.y - d.thickness) * 0.5, cz);
          col.castShadow = true;
          col.receiveShadow = true;
          root.add(col);
        }
      }

      // Guardrails along exposed edges (keeping branch junctions & stair tops cleanly open!)
      const minX = d.lx - d.width * 0.5 + 0.1;
      const maxX = d.lx + d.width * 0.5 - 0.1;
      const minZ = d.lz - d.depth * 0.5 + 0.1;
      const maxZ = d.lz + d.depth * 0.5 - 0.1;

      if (d.id === 'cw_main_spine') {
        // West rail split cleanly around West Branch (z: 3.2..6.8) and Black nU Bridge (z: -10.2..-5.8)
        addRailingSegment(minX, minZ, minX, -10.3, d.y);
        addRailingSegment(minX, -5.7, minX, 3.1, d.y);
        addRailingSegment(minX, 6.9, minX, maxZ, d.y);
        // East rail split cleanly around Stair Landing (z: 3.3..6.7) and East Branch (z: 8.3..11.7)
        addRailingSegment(maxX, minZ, maxX, 3.2, d.y);
        addRailingSegment(maxX, 6.8, maxX, 8.2, d.y);
        addRailingSegment(maxX, 11.8, maxX, maxZ, d.y);
      } else if (d.id === 'cw_drn_balcony_s') {
        // South rail split cleanly around the Upper DRN Stair top opening (x: -6.1..-3.6)
        addRailingSegment(-3.5, maxZ, maxX, maxZ, d.y);
        addRailingSegment(maxX, minZ, maxX, maxZ, d.y);
      } else {
        if (d.rails.includes('north')) addRailingSegment(minX, minZ, maxX, minZ, d.y);
        if (d.rails.includes('south')) addRailingSegment(minX, maxZ, maxX, maxZ, d.y);
        if (d.rails.includes('west')) addRailingSegment(minX, minZ, minX, maxZ, d.y);
        if (d.rails.includes('east')) addRailingSegment(maxX, minZ, maxX, maxZ, d.y);
      }
    };

    for (const d of DRN_CATWALK_DECKS) {
      buildCatwalkDeck(d);
    }

    // Thick draped black utility hoses looping along the underside & side edge of the Main Spine Catwalk (Images 2 & 3!)
    for (const [z0, z1] of [
      [-12, 0],
      [6, 20],
    ]) {
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-9.9, 3.2, z0),
        new THREE.Vector3(-10.5, 2.25, (z0 + z1) * 0.5),
        new THREE.Vector3(-9.9, 3.2, z1),
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 12, 0.2, 6, false), this.uescBlackCableMat);
      root.add(cable);
    }

    // =========================================================================
    // 2. FIVE SMOOTH CLIMBABLE STAIR FLIGHTS WITH ORANGE STRINGERS & RAILS
    // =========================================================================
    const buildStairFlight = (st: DrnStairFlightDef) => {
      const dx = st.endX - st.startX;
      const dz = st.endZ - st.startZ;
      const horizLen = Math.hypot(dx, dz);
      const stepLen = horizLen / st.steps;
      const stepRise = (st.topY - st.bottomY) / st.steps;
      const isAlongX = Math.abs(dx) > Math.abs(dz);

      // Matte-carbon individual treads (1:1 match with collision steps!)
      for (let i = 0; i < st.steps; i++) {
        const frac = (i + 0.5) / st.steps;
        const sx = st.startX + dx * frac;
        const sz = st.startZ + dz * frac;
        const topY = st.bottomY + (i + 1) * stepRise;
        const tread = new THREE.Mesh(
          new THREE.BoxGeometry(isAlongX ? stepLen * 1.12 : st.width, 0.24, isAlongX ? st.width : stepLen * 1.12),
          this.uescDarkSteelMat
        );
        tread.position.set(sx, topY - 0.12, sz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        root.add(tread);
      }

      // Twin angled Signal-Orange side stringer beams + dark steel stair handrails (Image 2 left-center!)
      const totalRise = st.topY - st.bottomY;
      const slopeLen = Math.hypot(horizLen, totalRise);
      const pitch = Math.atan2(totalRise, horizLen);
      const yaw = Math.atan2(dx, dz);
      const perpX = -dz / horizLen;
      const perpZ = dx / horizLen;

      for (const side of [-1, 1]) {
        const ox = side * (st.width * 0.5 + 0.12) * perpX;
        const oz = side * (st.width * 0.5 + 0.12) * perpZ;
        const mx = (st.startX + st.endX) * 0.5 + ox;
        const mz = (st.startZ + st.endZ) * 0.5 + oz;
        const my = (st.bottomY + st.topY) * 0.5;

        const sg = new THREE.Group();
        sg.position.set(mx, my, mz);
        sg.rotation.y = yaw;
        root.add(sg);

        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, slopeLen + 0.2), this.uescOrangeMat);
        stringer.rotation.x = -pitch;
        stringer.castShadow = true;
        sg.add(stringer);

        const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, slopeLen + 0.2), this.uescOrangeMat);
        handrail.position.y = 1.0;
        handrail.rotation.x = -pitch;
        sg.add(handrail);
      }
    };

    for (const st of DRN_STAIR_FLIGHTS) {
      buildStairFlight(st);
    }

    // =========================================================================
    // 3. HERO ELEVATED DRN BUILDING, ANNEX & LOWER UNDER-CATWALK BUILDINGS
    // =========================================================================
    const wallT = 0.52;
    const doorTopH = 3.25;

    const buildDrnBuilding = (b: DrnBuildingDef) => {
      const hx = b.width * 0.5;
      const hz = b.depth * 0.5;

      // Choose graphic Marathon facade material per building style
      const stylePalette: Record<
        DrnBuildingDef['style'],
        { bg: string; fg: string; accent: string; stripes?: boolean; roofMat: THREE.Material }
      > = {
        drn_orange: {
          bg: '#f26419',
          fg: MARATHON_PALETTE.chalkWhite,
          accent: '#151a21',
          stripes: true,
          roofMat: this.uescDarkSteelMat,
        },
        annex_orange: {
          bg: '#e85b14',
          fg: MARATHON_PALETTE.chalkWhite,
          accent: '#151a21',
          stripes: true,
          roofMat: this.uescDarkSteelMat,
        },
        cobalt_nu: {
          bg: '#2554c7',
          fg: MARATHON_PALETTE.chalkWhite,
          accent: '#141a24',
          roofMat: this.uescCobaltMat,
        },
        black_nu: {
          bg: '#1c232d',
          fg: MARATHON_PALETTE.chalkWhite,
          accent: MARATHON_PALETTE.bioTeal,
          roofMat: this.uescDarkSteelMat,
        },
        under_bay: {
          bg: '#222a34',
          fg: MARATHON_PALETTE.chalkWhite,
          accent: MARATHON_PALETTE.bioTeal,
          roofMat: b.floorY === 0 && b.height < 3.5 ? tealTarpRoofMat : this.uescDarkSteelMat,
        },
        black_tower: {
          bg: '#1c232d',
          fg: '#f26419',
          accent: MARATHON_PALETTE.chalkWhite,
          roofMat: this.uescDarkSteelMat,
        },
      };
      const pal = stylePalette[b.style];
      const wallTex = createMarathonPanelTexture({
        bg: pal.bg,
        fg: pal.fg,
        accent: pal.accent,
        code: b.code,
        subcode: b.subcode,
        stripes: pal.stripes,
        dotGrid: b.style === 'drn_orange' || b.style === 'cobalt_nu',
      });
      const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.44, metalness: 0.24 });
      const plainWallMat =
        b.style === 'drn_orange' || b.style === 'annex_orange'
          ? this.uescOrangeMat
          : b.style === 'cobalt_nu'
            ? this.uescCobaltMat
            : this.uescDarkSteelMat;

      if (!b.enterable) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), wallMat);
        block.position.set(b.lx, b.floorY + b.height * 0.5, b.lz);
        block.castShadow = true;
        block.receiveShadow = true;
        root.add(block);
        return;
      }

      // Floor slab + dark matte-carbon interior shell backdrop so open doorways read crisply from afar!
      if (b.floorY > 0.1) {
        const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.55, b.depth), this.uescDarkSteelMat);
        floorSlab.position.set(b.lx, b.floorY - 0.275, b.lz);
        floorSlab.castShadow = true;
        floorSlab.receiveShadow = true;
        root.add(floorSlab);
      }
      const intFloor = new THREE.Mesh(new THREE.PlaneGeometry(b.width - 0.8, b.depth - 0.8), darkFloorMat);
      intFloor.rotation.x = -Math.PI / 2;
      intFloor.position.set(b.lx, b.floorY + 0.04, b.lz);
      intFloor.receiveShadow = true;
      root.add(intFloor);

      // Matte-carbon inner back-wall liner so looking through bright orange/blue doorways reveals a deep lit interior
      const backLiner = new THREE.Mesh(
        new THREE.PlaneGeometry(b.width - 1.1, b.height - 0.6),
        this.slateInteriorMat
      );
      backLiner.position.set(b.lx, b.floorY + b.height * 0.5, b.lz - hz + wallT + 0.04);
      root.add(backLiner);
      const eastLiner = new THREE.Mesh(
        new THREE.PlaneGeometry(b.depth - 1.1, b.height - 0.6),
        this.slateInteriorMat
      );
      eastLiner.rotation.y = -Math.PI / 2;
      eastLiner.position.set(b.lx + hx - wallT - 0.04, b.floorY + b.height * 0.5, b.lz);
      root.add(eastLiner);

      const ceilingLight = new THREE.Mesh(
        new THREE.BoxGeometry(b.width * 0.52, 0.16, 0.52),
        b.style === 'drn_orange' || b.style === 'annex_orange' ? warmDoorGlowMat : tealGlowMat
      );
      ceilingLight.position.set(b.lx, b.floorY + b.height - 0.58, b.lz);
      root.add(ceilingLight);

      // Walkable roof slab (Bio-Teal weather-tarp canopy on under-catwalk shelters!)
      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.18, 0.48, b.depth + 0.18), pal.roofMat);
      roof.position.set(b.lx, b.floorY + b.height - 0.24, b.lz);
      roof.castShadow = true;
      roof.receiveShadow = true;
      root.add(roof);

      // Split exterior walls around every wide enterable doorway (1:1 match with collision.ts!)
      const addVisualWall = (
        side: 'north' | 'south' | 'east' | 'west',
        fixedCoord: number,
        centerAlong: number,
        halfSpan: number
      ) => {
        const sideDoors = b.doors
          .filter((d) => d.side === side)
          .map((d) => {
            const hw = (d.width ?? 3.2) * 0.5;
            const off = d.offset ?? 0;
            return { min: off - hw, max: off + hw };
          })
          .sort((a, c) => a.min - c.min);

        const isNS = side === 'north' || side === 'south';
        let cursor = -halfSpan;
        let segIdx = 0;
        for (const dr of sideDoors) {
          if (dr.min > cursor + 0.2) {
            const segLen = dr.min - cursor;
            const segMid = centerAlong + cursor + segLen * 0.5;
            // Apply bold stencil branding to the widest hero panel only (keeps clean Marathon graphic balance!)
            const segMat = segLen >= 4.2 && segIdx === 1 ? wallMat : sideDoors.length === 0 ? wallMat : plainWallMat;
            const seg = new THREE.Mesh(
              new THREE.BoxGeometry(isNS ? segLen : wallT, b.height, isNS ? wallT : segLen),
              segMat
            );
            seg.position.set(isNS ? segMid : fixedCoord, b.floorY + b.height * 0.5, isNS ? fixedCoord : segMid);
            seg.castShadow = true;
            seg.receiveShadow = true;
            root.add(seg);
            segIdx++;
          }
          // Glowing illuminated doorway jamb & header frame (Image 2 bright glowing doors on orange '2' wall!)
          const dLen = dr.max - dr.min;
          const dMid = centerAlong + (dr.min + dr.max) * 0.5;
          const frameGlow = b.style === 'drn_orange' || b.style === 'annex_orange' ? warmDoorGlowMat : tealGlowMat;
          const headerBar = new THREE.Mesh(
            new THREE.BoxGeometry(isNS ? dLen + 0.3 : wallT + 0.14, 0.22, isNS ? wallT + 0.14 : dLen + 0.3),
            frameGlow
          );
          headerBar.position.set(isNS ? dMid : fixedCoord, b.floorY + doorTopH - 0.06, isNS ? fixedCoord : dMid);
          root.add(headerBar);

          // Dark matte-carbon doorway frame jamb posts for unmistakable enterable door contrast
          for (const jSign of [-1, 1]) {
            const jambCoord = dMid + jSign * (dLen * 0.5 + 0.04);
            const jamb = new THREE.Mesh(
              new THREE.BoxGeometry(isNS ? 0.24 : wallT + 0.1, doorTopH, isNS ? wallT + 0.1 : 0.24),
              this.uescDarkSteelMat
            );
            jamb.position.set(
              isNS ? jambCoord : fixedCoord,
              b.floorY + doorTopH * 0.5,
              isNS ? fixedCoord : jambCoord
            );
            root.add(jamb);
          }

          if (b.height > doorTopH + 0.2) {
            const lintelH = b.height - doorTopH;
            const lintel = new THREE.Mesh(
              new THREE.BoxGeometry(isNS ? dLen + 0.16 : wallT, lintelH, isNS ? wallT : dLen + 0.16),
              plainWallMat
            );
            lintel.position.set(isNS ? dMid : fixedCoord, b.floorY + doorTopH + lintelH * 0.5, isNS ? fixedCoord : dMid);
            lintel.castShadow = true;
            root.add(lintel);
          }
          cursor = Math.max(cursor, dr.max);
        }
        if (halfSpan > cursor + 0.2) {
          const segLen = halfSpan - cursor;
          const segMid = centerAlong + cursor + segLen * 0.5;
          const segMat = sideDoors.length === 0 || segIdx === 0 ? wallMat : plainWallMat;
          const seg = new THREE.Mesh(
            new THREE.BoxGeometry(isNS ? segLen : wallT, b.height, isNS ? wallT : segLen),
            segMat
          );
          seg.position.set(isNS ? segMid : fixedCoord, b.floorY + b.height * 0.5, isNS ? fixedCoord : segMid);
          seg.castShadow = true;
          seg.receiveShadow = true;
          root.add(seg);
        }
      };

      addVisualWall('north', b.lz - hz + wallT * 0.5, b.lx, hx);
      addVisualWall('south', b.lz + hz - wallT * 0.5, b.lx, hx);
      addVisualWall('west', b.lx - hx + wallT * 0.5, b.lz, hz);
      addVisualWall('east', b.lx + hx - wallT * 0.5, b.lz, hz);

      // --- Hero Details & Interiors Per Building ---
      if (b.id === 'drn_main_upper') {
        // Chamfered matte-black underbelly hull skirting underneath the cantilevered orange block (Image 2!)
        const underSkirt = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.85, 11.8), this.uescDarkSteelMat);
        underSkirt.position.set(b.lx, b.floorY - 1.2, b.lz);
        root.add(underSkirt);

        // Tall Rooftop 'DRN STN' Dark-Carbon Radar / Billboard Tower (Image 2 top!)
        const signTex = createMarathonPanelTexture({
          bg: '#161d26',
          fg: MARATHON_PALETTE.chalkWhite,
          accent: MARATHON_PALETTE.acidLime,
          code: 'DRN',
          subcode: 'STN // 02',
          dotGrid: true,
        });
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.44, metalness: 0.35 });
        const billboard = new THREE.Mesh(new THREE.BoxGeometry(9.6, 6.2, 1.2), signMat);
        billboard.position.set(b.lx - 1.5, b.floorY + b.height + 3.1, b.lz - 3.2);
        billboard.castShadow = true;
        root.add(billboard);
        for (const fx of [-6.8, 3.8]) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.6, 2.4), this.uescOrangeMat);
          fin.position.set(b.lx + fx - 1.5, b.floorY + b.height + 3.2, b.lz - 3.2);
          root.add(fin);
        }

        // Rich Enterable Command Interior (tactical holo-console table, 4 server racks & glowing monitors!)
        const holoBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 2.2), this.uescDarkSteelMat);
        holoBase.position.set(b.lx, b.floorY + 0.55, b.lz);
        root.add(holoBase);
        const holoTop = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.6), tealGlowMat);
        holoTop.position.set(b.lx, b.floorY + 1.12, b.lz);
        root.add(holoTop);

        for (const rx of [-6.8, -4.4, 4.4, 6.8]) {
          const rack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.8, 1.2), this.uescDarkSteelMat);
          rack.position.set(b.lx + rx, b.floorY + 1.4, b.lz - 4.8);
          root.add(rack);
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.08), this.limeMat);
          led.position.set(b.lx + rx, b.floorY + 2.35, b.lz - 4.16);
          root.add(led);
        }
      } else if (b.id === 'drn_east_annex') {
        // Panoramic tinted upper observation window strip + thin orange rooftop aerial frame (Image 3 right!)
        const winBand = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.6, 0.24), this.glassMat);
        winBand.position.set(b.lx, b.floorY + b.height - 1.7, b.lz + hz + 0.04);
        root.add(winBand);

        const roofY = b.floorY + b.height + 2.2;
        for (const [ax, az, aw, ad] of [
          [b.lx, b.lz - 4.8, 9.6, 0.14],
          [b.lx, b.lz + 4.8, 9.6, 0.14],
          [b.lx - 4.8, b.lz, 0.14, 9.6],
          [b.lx + 4.8, b.lz, 0.14, 9.6],
        ]) {
          const frameBar = new THREE.Mesh(new THREE.BoxGeometry(aw, 0.14, ad), this.uescOrangeMat);
          frameBar.position.set(ax, roofY, az);
          root.add(frameBar);
        }
        for (const cx of [-4.6, 4.6]) {
          for (const cz of [-4.6, 4.6]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), this.uescOrangeMat);
            post.position.set(b.lx + cx, roofY - 1.1, b.lz + cz);
            root.add(post);
          }
        }
      } else if (b.id === 'drn_cobalt_nu') {
        // 4 Detailed Matte-Black Rooftop HVAC / Condenser Banks on the Cobalt Blue NuCaloric roof (Image 3 bottom-right!)
        for (const rx of [-3.2, 3.2]) {
          for (const rz of [-2.4, 2.4]) {
            const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 2.6), this.uescDarkSteelMat);
            hvac.position.set(b.lx + rx, b.floorY + b.height + 0.45, b.lz + rz);
            hvac.castShadow = true;
            root.add(hvac);
          }
        }
      } else if (b.id === 'drn_black_nu') {
        // Chalk-white cargo crates resting on the flush y=3.6m rooftop deck (Image 2 left-center!)
        for (const [cx, cz] of [
          [-3.2, 0.6],
          [-1.5, 0.8],
        ]) {
          const crate = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 1.35), this.whiteMat);
          crate.position.set(b.lx + cx, b.height + 0.58, b.lz + cz);
          crate.castShadow = true;
          root.add(crate);
        }
      }
    };

    for (const b of DRN_BUILDINGS) {
      buildDrnBuilding(b);
    }

    // Support stilts under Elevated DRN West Side & East Annex (exact match with collision.ts!)
    for (const [sx, sz, h] of [
      [-2.8, -15.6, 5.8],
      [-2.8, -4.6, 5.8],
      [25.5, -13.5, 4.2],
      [25.5, -2.5, 4.2],
    ]) {
      const stilt = new THREE.Mesh(new THREE.BoxGeometry(1.75, h, 1.75), this.uescDarkSteelMat);
      stilt.position.set(sx, h * 0.5, sz);
      stilt.castShadow = true;
      stilt.receiveShadow = true;
      root.add(stilt);
    }

    // =========================================================================
    // 4. TWIN ARCHING BIO-TEAL CABLES, HELIPAD PONTOONS & LIME/WHITE CARGO CLUSTERS
    // =========================================================================
    // Arching Bio-Teal umbilical cables linking the twin matte-black '1' & '2' towers (Images 2 & 3!)
    for (const zOff of [-1.2, 1.2]) {
      const arcCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-11.5, 8.2, -22.5 + zOff),
        new THREE.Vector3(-15.5, 10.6, -22.5 + zOff),
        new THREE.Vector3(-19.5, 8.2, -22.5 + zOff),
      ]);
      const arc = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 14, 0.24, 7, false), this.tealMat);
      arc.castShadow = true;
      root.add(arc);
    }

    // 3 Giant Glossy Bio-Teal Pressurized Capsule Pontoons flanking the West Helipad (Image 3 far-left!)
    const pontoonGeo = new THREE.CapsuleGeometry(1.6, 4.0, 8, 12);
    for (const p of DRN_TEAL_PONTOONS) {
      const pod = new THREE.Mesh(pontoonGeo, this.tealMat);
      pod.rotation.z = Math.PI / 2;
      pod.rotation.y = p.rotY;
      pod.position.set(p.lx, 1.65, p.lz);
      pod.castShadow = true;
      pod.receiveShadow = true;
      root.add(pod);
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.68, 0.55, 12), this.uescDarkSteelMat);
      strap.rotation.z = Math.PI / 2;
      strap.position.set(p.lx, 1.65, p.lz);
      root.add(strap);
    }

    // Dense Acid-Lime & Chalk-White Supply Crate Clusters tucked under the catwalks (Images 2 & 3 center!)
    const crateClusters: Array<[number, number, number, 'lime' | 'white']> = [
      [8.5, 0.65, 2.2, 'lime'],
      [10.2, 0.65, 2.5, 'lime'],
      [9.3, 1.9, 2.3, 'lime'],
      [10.5, 0.65, 4.4, 'lime'],
      [8.4, 0.65, 4.6, 'white'],
      [6.2, 0.65, 11.4, 'white'],
      [4.5, 0.65, 11.8, 'white'],
      [5.4, 1.85, 11.6, 'lime'],
      [-14.2, 0.65, 11.2, 'white'],
      [-12.4, 0.65, 11.5, 'white'],
      [-13.2, 1.85, 11.4, 'white'],
    ];
    for (const [cx, cy, cz, kind] of crateClusters) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 1.25, 1.45),
        kind === 'lime' ? this.limeMat : this.whiteMat
      );
      box.position.set(cx, cy, cz);
      box.rotation.y = (cx * 0.37 + cz * 0.19) % 0.6;
      box.castShadow = true;
      box.receiveShadow = true;
      root.add(box);
    }

    return root;
  }

  /**
   * Builds the large Pass-1 UESC Compound landmarks:
   * - `uesc_gantry_boom`: Damaged Signal Orange overhead boom ('371'), sagging black festoon cables & toppled orange blocks (Image 1)
   * - `uesc_command_block`: Elevated Signal Orange modular command block ('2 // DRN STN') on dark stilts (Image 3)
   * - `uesc_hangar_ruin`: Breached Carbon & Chalk-White logistics bay with B&W stripe bulkhead & teal tarp (Image 2)
   * - `uesc_conduit_bridge`: Elevated Signal Orange utility viaducts ('G'/'A'/'D') with undulating black conduits (Image 3)
   * - `uesc_tank_skid`: NuCaloric raised orange platform with glossy white cylindrical pressure tank ('<- 751') (Image 3)
   */
  private buildUescStructure(us: UescStructureDef): { macro: THREE.Group; detail: THREE.Group } {
    const macro = new THREE.Group();
    const detail = new THREE.Group();
    const y = getTerrainHeight(us.x, us.z);
    macro.position.set(us.x, y, us.z);
    macro.rotation.y = us.rotY;
    macro.scale.setScalar(us.scale);
    detail.position.set(us.x, y, us.z);
    detail.rotation.y = us.rotY;
    detail.scale.setScalar(us.scale);

    if (us.kind === 'uesc_gantry_boom') {
      // Main heavy white & carbon pylon tower housing (Image 1 center-left)
      const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(7.8, 5.2, 6.8), this.whiteMat);
      baseBlock.position.set(-11.5, 2.6, 0);
      baseBlock.castShadow = true;
      baseBlock.receiveShadow = true;
      macro.add(baseBlock);

      const stripeCorner = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.8, 7.0), this.uescStripeMat);
      stripeCorner.position.set(-14.2, 2.5, 0);
      macro.add(stripeCorner);

      const upperTower = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.6, 5.4), this.uescDarkSteelMat);
      upperTower.position.set(-11.5, 8.2, 0);
      upperTower.castShadow = true;
      macro.add(upperTower);

      // Angled secondary crane mast strut shooting diagonally up behind the pylon (Image 1)
      const craneMast = new THREE.Mesh(new THREE.BoxGeometry(2.8, 19.5, 3.2), this.uescOrangeMat);
      craneMast.position.set(-12.5, 16.5, -1.8);
      craneMast.rotation.z = -0.34;
      craneMast.castShadow = true;
      macro.add(craneMast);
      const craneMastSpine = new THREE.Mesh(new THREE.BoxGeometry(1.4, 20.5, 3.6), this.uescDarkSteelMat);
      craneMastSpine.position.set(-13.4, 16.5, -1.8);
      craneMastSpine.rotation.z = -0.34;
      macro.add(craneMastSpine);

      // Far A-frame steel support pier at x = +11.8
      const farPier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 10.2, 4.8), this.uescDarkSteelMat);
      farPier.position.set(11.8, 5.1, 0);
      farPier.castShadow = true;
      macro.add(farPier);

      // Massive Overhead Horizontal Signal Orange & Carbon Boom Girder ("371" — Image 1!)
      const boomTex = createMarathonPanelTexture({
        bg: '#f26419',
        fg: '#151a21',
        accent: MARATHON_PALETTE.chalkWhite,
        code: us.code,
        subcode: 'TRAXUS // CRANE',
        stripes: false,
      });
      const boomMat = new THREE.MeshStandardMaterial({ map: boomTex, roughness: 0.42, metalness: 0.25 });
      const boomTop = new THREE.Mesh(new THREE.BoxGeometry(26.5, 2.0, 2.4), boomMat);
      boomTop.position.set(0.2, 10.6, 0);
      boomTop.rotation.z = us.damaged ? -0.05 : 0;
      boomTop.castShadow = true;
      macro.add(boomTop);

      const boomRail = new THREE.Mesh(new THREE.BoxGeometry(27.0, 1.0, 2.6), this.uescDarkSteelMat);
      boomRail.position.set(0.2, 9.2, 0);
      boomRail.rotation.z = us.damaged ? -0.05 : 0;
      macro.add(boomRail);

      // 6 Heavy Sagging Black Festoon Power Cable Loops hanging below the boom (Image 1 signature detail!)
      const festoonGeo = new THREE.TorusGeometry(1.65, 0.16, 6, 14, Math.PI);
      for (let i = 0; i < 6; i++) {
        const fx = -6.8 + i * 2.85;
        const loop = new THREE.Mesh(festoonGeo, this.uescBlackCableMat);
        loop.position.set(fx, 8.6 - i * 0.12, 0.45);
        loop.rotation.z = Math.PI;
        detail.add(loop);
      }
      // Twin thick vertical umbilical drop cables falling to the tarmac
      for (const ux of [6.4, 9.2]) {
        const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 8.8, 8), this.uescBlackCableMat);
        drop.position.set(ux, 4.4, 0.8);
        detail.add(drop);
      }

      // Cluster of Toppled & Leaning Signal Orange Barrier/Battery Monoliths on the concrete below (Image 1 foreground!)
      const blocks: Array<[number, number, number, number, number, number]> = [
        [-6.0, 1.4, 4.2, 0.12, 0.2, 0.35],
        [-3.8, 1.5, 4.5, -0.06, 0.08, -0.14],
        [-1.8, 1.35, 4.2, 0.18, -0.1, 0.22],
        [-4.2, 0.55, 6.4, 1.48, 0.35, 0.15], // knocked flat on concrete!
        [-0.4, 0.9, 5.6, 0.42, -0.45, -0.68], // leaning at steep damaged angle!
      ];
      for (const [bx, by, bz, rx, ry, rz] of blocks) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 1.85), this.uescOrangeMat);
        b.position.set(bx, by, bz);
        b.rotation.set(rx, ry, rz);
        b.castShadow = true;
        b.receiveShadow = true;
        macro.add(b);
      }
      // Small white technical equipment crate beside the orange blocks
      const smBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.4), this.whiteMat);
      smBox.position.set(1.8, 0.65, 4.6);
      smBox.rotation.y = 0.22;
      smBox.castShadow = true;
      detail.add(smBox);
    } else if (us.kind === 'uesc_command_block') {
      // 4 Chamfered Carbon Steel Stilts (4.5m walk-under clearance — Image 3 left!)
      for (const sx of [-6.4, 6.4]) {
        for (const sz of [-4.4, 4.4]) {
          const stilt = new THREE.Mesh(new THREE.BoxGeometry(1.9, 4.8, 1.9), this.uescDarkSteelMat);
          stilt.position.set(sx, 2.4, sz);
          stilt.castShadow = true;
          stilt.receiveShadow = true;
          macro.add(stilt);
        }
      }
      // Angled matte-black underbelly structural fairing
      const underBelly = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.6, 10.6), this.uescDarkSteelMat);
      underBelly.position.set(0, 4.8, 0);
      macro.add(underBelly);

      // Massive Elevated Signal Orange Command/Hangar Block ("2 // DRN STN")
      const hullTex = createMarathonPanelTexture({
        bg: '#f26419',
        fg: MARATHON_PALETTE.chalkWhite,
        accent: '#151a21',
        code: us.code,
        subcode: 'DRN STN // UESC',
        stripes: true,
        dotGrid: true,
      });
      const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.42, metalness: 0.2 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(16.2, 7.6, 12.0), hullMat);
      hull.position.set(0, 8.8, 0);
      hull.castShadow = true;
      hull.receiveShadow = true;
      macro.add(hull);

      // Rooftop dark-carbon communications billboard / radar array rack ("DRN STN")
      const signTex = createMarathonPanelTexture({
        bg: '#161c24',
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'DRN',
        subcode: 'STN // 02',
        dotGrid: true,
      });
      const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.46, metalness: 0.35 });
      const billboard = new THREE.Mesh(new THREE.BoxGeometry(8.8, 5.2, 0.9), signMat);
      billboard.position.set(-2.6, 15.2, -2.0);
      billboard.castShadow = true;
      macro.add(billboard);

      // Orange roof fin ribs behind the radar billboard
      for (const rx of [-7.4, 2.2]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.8, 2.2), this.uescOrangeMat);
        fin.position.set(rx, 15.2, -2.0);
        macro.add(fin);
      }

      // Battle damage: scorched sheared front-left corner patch + fallen orange armor panel on tarmac
      if (us.damaged) {
        const scorch = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.6, 1.4), this.scorchedHullMat);
        scorch.position.set(-6.5, 7.4, 5.6);
        macro.add(scorch);

        const fallenPanel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 3.2), this.uescOrangeMat);
        fallenPanel.position.set(-8.6, 0.35, 8.4);
        fallenPanel.rotation.set(0.14, 0.42, -0.08);
        fallenPanel.castShadow = true;
        detail.add(fallenPanel);
      }
    } else if (us.kind === 'uesc_hangar_ruin') {
      // Enterable Breached Logistics Bay with bold Black/White Diagonal Stripe Bulkhead (Image 2 left!)
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(18.4, 7.6, 1.2), this.carbonMat);
      backWall.position.set(0, 3.8, -6.4);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      macro.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.6, 13.6), this.whiteMat);
      leftWall.position.set(-8.8, 3.8, 0);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;
      macro.add(leftWall);

      // Iconic black-and-white diagonal Marathon stripe bulkhead along front-left corner
      const stripeWall = new THREE.Mesh(new THREE.BoxGeometry(1.35, 7.4, 6.4), this.uescStripeMat);
      stripeWall.position.set(-8.82, 3.8, 3.5);
      macro.add(stripeWall);

      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.2, 13.6), this.carbonMat);
      rightWall.position.set(8.8, 3.6, 0);
      rightWall.castShadow = true;
      rightWall.receiveShadow = true;
      macro.add(rightWall);

      // Partial intact roof slab on west half + exposed breached steel rafters on east half
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.85, 13.6), this.uescDarkSteelMat);
      roof.position.set(-3.6, 7.6, 0);
      roof.castShadow = true;
      macro.add(roof);

      for (const rz of [-4.2, -0.6, 3.0]) {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.32, 0.36), this.uescOrangeMat);
        rafter.position.set(5.4, 7.2, rz);
        rafter.rotation.z = -0.18;
        macro.add(rafter);
      }

      // Bright Bio-Teal weather tarp draped over interior supply stack
      const interiorTarp = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.2, 4.4), this.uescTealTarpMat);
      interiorTarp.position.set(-3.2, 1.1, -1.8);
      interiorTarp.rotation.y = 0.14;
      detail.add(interiorTarp);
    } else if (us.kind === 'uesc_conduit_bridge') {
      // Twin Signal Orange Steel Support Pylons ("G" / "A" / "D") — Image 3!
      const pylonTex = createMarathonPanelTexture({
        bg: '#f26419',
        fg: MARATHON_PALETTE.chalkWhite,
        accent: '#151a21',
        code: us.code,
        subcode: 'CONDUIT',
      });
      const pylonMat = new THREE.MeshStandardMaterial({ map: pylonTex, roughness: 0.44, metalness: 0.24 });

      for (const px of [-11.5, 11.5]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.1, 6.2, 2.6), pylonMat);
        pylon.position.set(px, 3.1, 0);
        pylon.castShadow = true;
        pylon.receiveShadow = true;
        macro.add(pylon);
      }

      // Elevated Orange Gantry Deck Span (y = 5.8m — clear walk-under height!)
      const span = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.95, 2.8), this.uescOrangeMat);
      span.position.set(0, 5.95, 0);
      span.castShadow = true;
      span.receiveShadow = true;
      macro.add(span);

      // Thick Undulating Black Utility Conduits snaking along the viaduct (Image 3!)
      for (const cz of [-0.65, 0.65]) {
        const segCount = 6;
        for (let i = 0; i < segCount; i++) {
          const sx = -10.5 + i * 4.2;
          const waveY = 6.7 + (i % 2 === 0 ? 0.32 : -0.18);
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.4, 8), this.uescBlackCableMat);
          tube.rotation.z = Math.PI / 2 + (i % 2 === 0 ? -0.14 : 0.14);
          tube.position.set(sx, waveY, cz);
          detail.add(tube);
        }
      }

      // Damaged span: broken conduit end sagging down toward the tarmac
      if (us.damaged) {
        const sagPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 6.4, 8), this.uescBlackCableMat);
        sagPipe.position.set(6.2, 3.4, 1.3);
        sagPipe.rotation.z = 0.58;
        detail.add(sagPipe);
      }
    } else if (us.kind === 'uesc_tank_skid') {
      // NuCaloric Pressurized White Cylindrical Tank on Raised Signal Orange Deck ("<- 751" — Image 3!)
      const baseSkid = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.8, 5.2), this.uescDarkSteelMat);
      baseSkid.position.y = 0.9;
      baseSkid.castShadow = true;
      baseSkid.receiveShadow = true;
      macro.add(baseSkid);

      const orangeDeck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.45, 6.4), this.uescOrangeMat);
      orangeDeck.position.y = 2.02;
      orangeDeck.castShadow = true;
      orangeDeck.receiveShadow = true;
      macro.add(orangeDeck);

      // Horizontal Glossy Chalk-White Pressurized Cylinder ("751")
      const tankTex = createMarathonPanelTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: '#1b222c',
        accent: MARATHON_PALETTE.bioTeal,
        code: us.code,
        subcode: 'NUCALORIC',
      });
      const tankMat = new THREE.MeshStandardMaterial({ map: tankTex, roughness: 0.32, metalness: 0.18 });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 5.8, 16), tankMat);
      cyl.rotation.z = Math.PI / 2;
      cyl.position.set(0.4, 3.65, 0);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      macro.add(cyl);

      // Slate-grey cradle frame endplates & Bio-Teal manifold coupler
      for (const fx of [-2.8, 3.4]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 3.2), this.concreteMat);
        frame.position.set(fx, 3.6, 0);
        frame.castShadow = true;
        macro.add(frame);
      }
      const tealCoupler = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 2.2, 12), this.tealMat);
      tealCoupler.position.set(-1.95, 3.3, 0.65);
      macro.add(tealCoupler);

      // Looping Bio-Teal umbilical hose resting on the orange service deck
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 6, 14), this.tealMat);
      hose.rotation.x = Math.PI / 2;
      hose.position.set(-3.2, 2.32, 1.2);
      detail.add(hose);
    }

    return { macro, detail };
  }

  /** Builds a colorful Marathon-styled UESC shipping container (corrugated ribs, carbon bumper frame & stencil code). */
  private buildUescContainer(uc: UescContainerDef): THREE.Group {
    const group = new THREE.Group();
    const baseY = getTerrainHeight(uc.x, uc.z);
    group.position.set(uc.x, baseY + uc.y, uc.z);
    group.rotation.set(uc.tiltX ?? 0, uc.rotY, uc.tiltZ ?? 0);

    const paletteMap: Record<UescContainerColor, { bg: string; fg: string; accent: string }> = {
      orange: { bg: '#f26419', fg: MARATHON_PALETTE.chalkWhite, accent: '#151a21' },
      teal: { bg: '#15bfa6', fg: '#141a21', accent: MARATHON_PALETTE.chalkWhite },
      white: { bg: '#e6eaee', fg: '#181e26', accent: '#f26419' },
      carbon: { bg: '#222a34', fg: MARATHON_PALETTE.chalkWhite, accent: MARATHON_PALETTE.acidLime },
      cobalt: { bg: '#2554c7', fg: MARATHON_PALETTE.chalkWhite, accent: '#f26419' },
      lime: { bg: '#a8d818', fg: '#14181f', accent: '#14181f' },
      crimson: { bg: '#d92b48', fg: MARATHON_PALETTE.chalkWhite, accent: '#14181f' },
    };
    const pal = paletteMap[uc.color];
    const sideTex = createMarathonPanelTexture({
      bg: pal.bg,
      fg: pal.fg,
      accent: pal.accent,
      code: uc.code,
      subcode: uc.subcode ?? 'UESC',
      stripes: uc.color === 'carbon' || uc.color === 'orange',
    });
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.48, metalness: 0.24 });

    // Main corrugated container hull
    const body = new THREE.Mesh(new THREE.BoxGeometry(uc.length - 0.16, uc.height - 0.14, uc.width - 0.14), sideMat);
    body.position.y = uc.height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Matte Carbon structural ISO corner rails (top/bottom longitudinal + end bumper frames)
    const railH = 0.18;
    for (const ry of [railH * 0.5, uc.height - railH * 0.5]) {
      for (const rz of [-uc.width * 0.5 + 0.08, uc.width * 0.5 - 0.08]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(uc.length, railH, 0.16), this.uescDarkSteelMat);
        rail.position.set(0, ry, rz);
        group.add(rail);
      }
    }
    for (const rx of [-uc.length * 0.5 + 0.09, uc.length * 0.5 - 0.09]) {
      const endFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, uc.height, uc.width), this.uescDarkSteelMat);
      endFrame.position.set(rx, uc.height * 0.5, 0);
      group.add(endFrame);
    }

    // Scorched battle-damage patch on slightly destroyed / tilted containers
    if (uc.damaged) {
      const scorch = new THREE.Mesh(
        new THREE.BoxGeometry(uc.length * 0.34, uc.height * 0.55, uc.width + 0.06),
        this.scorchedHullMat
      );
      scorch.position.set(uc.length * 0.18, uc.height * 0.52, 0);
      group.add(scorch);
    }

    return group;
  }

  /** Builds a heavy brutalist UESC compound perimeter blast wall segment (intact or blasted/tilted breach). */
  private buildUescPerimeterWall(uw: UescPerimeterWallDef): THREE.Group {
    const group = new THREE.Group();
    const baseY = getTerrainHeight(uw.x, uw.z);
    group.position.set(uw.x, baseY, uw.z);
    group.rotation.set(uw.breached ? 0.14 : 0, uw.rotY, uw.breached ? 0.06 : 0);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(uw.length, uw.height, 1.45), this.concreteMat);
    wall.position.y = uw.height * 0.5 - 0.1;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Matte Carbon top armor cap & Signal Orange UESC hazard band
    const cap = new THREE.Mesh(new THREE.BoxGeometry(uw.length + 0.2, 0.52, 1.75), this.uescDarkSteelMat);
    cap.position.y = uw.height - 0.2;
    group.add(cap);

    const band = new THREE.Mesh(new THREE.BoxGeometry(uw.length + 0.08, 0.34, 1.54), this.uescOrangeMat);
    band.position.y = uw.height * 0.72;
    group.add(band);

    // Brutalist concrete buttress ribs every ~10m
    const ribCount = Math.max(2, Math.floor(uw.length / 10));
    for (let i = 0; i <= ribCount; i++) {
      const rx = -uw.length * 0.46 + (i / ribCount) * uw.length * 0.92;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, uw.height * 0.85, 2.35), this.uescDarkSteelMat);
      rib.position.set(rx, uw.height * 0.4, 0);
      rib.castShadow = true;
      group.add(rib);
    }

    return group;
  }

  /**
   * Builds a towering Matte-Grey Cantilevered Cargo-Lift Column Pole & Overhead Crane Rail Boom (Image 2 & Image 1 right!):
   * - Heavy chamfered gunmetal-grey vertical column with stepped shoulder collars & recessed mechanical bolt slots
   * - Long twin-flange cantilevered overhead crane rail beam with underside trolley track & end-stop bumper
   * - Supports bent/collapsed damage state OR a mid-air suspended Marathon shipping container hanging on hoist cables
   */
  private buildUescCargoLiftPole(cp: UescCargoLiftPoleDef): THREE.Group {
    const group = new THREE.Group();
    const baseY = getTerrainHeight(cp.x, cp.z);
    group.position.set(cp.x, baseY, cp.z);
    group.rotation.y = cp.rotY;

    const greyPoleMat = new THREE.MeshStandardMaterial({ color: '#586472', roughness: 0.56, metalness: 0.42 });
    const greyDarkMat = new THREE.MeshStandardMaterial({ color: '#333d48', roughness: 0.62, metalness: 0.48 });

    // 1. Heavy Concrete & Carbon Anchor Plinth Base
    const footing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.6), greyDarkMat);
    footing.position.y = 0.6;
    footing.castShadow = true;
    footing.receiveShadow = true;
    group.add(footing);

    // 2. Towering Stepped Matte-Grey Vertical Cargo-Lift Column Shaft
    const lowerShaft = new THREE.Mesh(new THREE.BoxGeometry(1.75, cp.height * 0.55, 1.9), greyPoleMat);
    lowerShaft.position.y = cp.height * 0.275 + 0.8;
    lowerShaft.castShadow = true;
    lowerShaft.receiveShadow = true;
    group.add(lowerShaft);

    // Mid-shaft stepped mechanical collar + crisp dark recessed slot windows (Image 2 signature!)
    const midCollar = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.9, 2.25), greyDarkMat);
    midCollar.position.y = cp.height * 0.56;
    group.add(midCollar);

    const upperShaft = new THREE.Mesh(new THREE.BoxGeometry(1.45, cp.height * 0.48, 1.65), greyPoleMat);
    upperShaft.position.y = cp.height * 0.78;
    upperShaft.castShadow = true;
    group.add(upperShaft);

    // Recessed dark mechanical bolt slots on shaft faces
    for (const sy of [cp.height * 0.35, cp.height * 0.75]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.65, 0.48), this.uescDarkSteelMat);
      slot.position.set(0, sy, 0);
      group.add(slot);
    }

    // 3. Heavy Cantilevered Overhead Cargo-Lift Rail Boom (tilted steeply downward if damaged!)
    const armPivot = new THREE.Group();
    armPivot.position.set(0, cp.height, 0);
    if (cp.damaged) {
      armPivot.rotation.z = -0.34;
      armPivot.rotation.x = 0.09;
    } else {
      armPivot.rotation.z = 0.04; // subtle upward cantilever rake like Image 2!
    }
    group.add(armPivot);

    // Heavy twin-flange matte-grey overhead crane girder extending from x = -1.8 to +armLength
    const totalArm = cp.armLength + 2.2;
    const armCenterX = cp.armLength * 0.5 - 0.9;
    const topGirder = new THREE.Mesh(new THREE.BoxGeometry(totalArm, 1.15, 1.25), greyPoleMat);
    topGirder.position.set(armCenterX, 0.45, 0);
    topGirder.castShadow = true;
    topGirder.receiveShadow = true;
    armPivot.add(topGirder);

    const bottomTrack = new THREE.Mesh(new THREE.BoxGeometry(totalArm - 0.4, 0.42, 1.55), greyDarkMat);
    bottomTrack.position.set(armCenterX, -0.25, 0);
    armPivot.add(bottomTrack);

    // Side dark recessed technical cutouts & end-stop bumper cap along the crane rail (Image 2!)
    for (const bx of [cp.armLength * 0.25, cp.armLength * 0.68]) {
      const cutout = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 1.32), this.uescDarkSteelMat);
      cutout.position.set(bx, 0.45, 0);
      armPivot.add(cutout);
    }
    const endStop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 1.65), this.uescDarkSteelMat);
    endStop.position.set(cp.armLength + 0.2, 0.3, 0);
    armPivot.add(endStop);
    const tipAccent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, 1.7), this.uescOrangeMat);
    tipAccent.position.set(cp.armLength + 0.45, 0.3, 0);
    armPivot.add(tipAccent);

    // Diagonal under-boom steel knee-gusset bracing the cantilever into the column
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.95), greyDarkMat);
    gusset.position.set(1.55, -1.65, 0);
    gusset.rotation.z = -0.72;
    armPivot.add(gusset);

    // Hoist trolley carriage + steel cables (or dangling mid-air suspended Marathon shipping container!)
    const hoistX = cp.armLength * 0.62;
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 1.8), this.uescDarkSteelMat);
    trolley.position.set(hoistX, -0.65, 0);
    armPivot.add(trolley);

    if (cp.suspendedContainer && !cp.damaged) {
      // 4 Taut Steel Hoist Cables suspending a colorful shipping container mid-air!
      const dropH = cp.height - 7.1;
      for (const cx of [-1.1, 1.1]) {
        for (const cz of [-2.4, 2.4]) {
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, dropH, 5), this.uescBlackCableMat);
          cable.position.set(hoistX + cx * 0.75, -0.8 - dropH * 0.5, cz * 0.85);
          armPivot.add(cable);
        }
      }
      // Mid-air suspended container (slightly canted for kinetic weight!)
      const susp = this.buildUescContainer({
        id: `${cp.id}_susp`,
        x: 0,
        z: 0,
        y: 0,
        rotY: Math.PI / 2,
        length: 6.0,
        width: 2.75,
        height: 2.75,
        color: cp.suspendedContainer.color,
        code: cp.suspendedContainer.code,
        subcode: 'HOIST',
      });
      susp.position.set(hoistX, 4.45, 0);
      susp.rotation.z = 0.06;
      group.add(susp);
    } else {
      // Empty heavy steel hoist cable + twin cargo hook block hanging below the trolley
      const chainLen = cp.damaged ? 3.8 : 3.2;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, chainLen, 5), this.uescBlackCableMat);
      chain.position.set(hoistX, -0.8 - chainLen * 0.5, 0);
      armPivot.add(chain);
      const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), this.uescOrangeMat);
      hookBlock.position.set(hoistX, -0.9 - chainLen, 0);
      armPivot.add(hookBlock);
    }

    return group;
  }

  /** Builds a glowing crimson distress smoke flare emitting a tall billowing vertical red smoke column (Image 3). */
  private buildUescSmokeFlare(uf: UescSmokeFlareDef): {
    group: THREE.Group;
    anim: AnimatedSmokeFlare;
    mats: THREE.Material[];
  } {
    const group = new THREE.Group();
    const y = getTerrainHeight(uf.x, uf.z);

    // Glowing flare canister on tarmac
    const emitterMat = new THREE.MeshStandardMaterial({
      color: '#ff2844',
      emissive: '#ff1f3d',
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });
    const mats: THREE.Material[] = [emitterMat];
    const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 8), this.uescDarkSteelMat);
    canister.position.set(uf.x, y + 0.28, uf.z);
    group.add(canister);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), emitterMat);
    glow.position.set(uf.x, y + 0.58, uf.z);
    group.add(glow);

    const puffs: AnimatedSmokeFlare['puffs'] = [];
    const puffCount = 10;
    for (let i = 0; i < puffCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.uescRedSmokeTex,
        color: i % 2 === 0 ? '#f43f5e' : '#dc2626',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      mats.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(uf.x, y + 2 + i * 2, uf.z);
      sprite.scale.set(3.2, 3.8, 1);
      group.add(sprite);
      puffs.push({
        sprite,
        mat,
        phase: i / puffCount,
        speed: 0.16 + (i % 3) * 0.025,
        baseScale: 3.4 + (i % 4) * 0.75,
        driftX: 0.35 + ((i * 19) % 10) * 0.04,
        driftZ: -0.25 + ((i * 31) % 10) * 0.04,
      });
    }

    return {
      group,
      mats,
      anim: {
        worldX: uf.x,
        worldY: y,
        worldZ: uf.z,
        animTime: (uf.x * 0.19 + uf.z * 0.11) % 10,
        puffs,
      },
    };
  }

  /**
   * Builds all 12 Colossal Ancient Titan Trees (40–54m tall, 32–46m wide canopies) as an extended-horizon
   * landmark group visible across the southern skyline right from spawn (Satisfactory Titan Forest Images 1–4!).
   */
  private initTitanForestColossi(): void {
    const group = new THREE.Group();
    const mossyBarkMat = new THREE.MeshStandardMaterial({ color: '#4d5f3d', roughness: 0.9, metalness: 0.03 });
    const shelfFungiMat = new THREE.MeshStandardMaterial({ color: '#d48d3b', roughness: 0.72 });
    const vineRibbonMat = new THREE.MeshStandardMaterial({
      color: '#2d572a',
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const canopyMats: Record<TitanColossusTreeDef['canopyTone'], THREE.MeshStandardMaterial> = {
      emerald: new THREE.MeshStandardMaterial({ color: '#2b5e2e', roughness: 0.86 }),
      sage: new THREE.MeshStandardMaterial({ color: '#619963', roughness: 0.84 }),
      sunlit: new THREE.MeshStandardMaterial({ color: '#7db56c', roughness: 0.84 }),
    };
    const subCanopyMat = new THREE.MeshStandardMaterial({ color: '#437d41', roughness: 0.86 });

    for (const tc of TITAN_COLOSSUS_TREES) {
      const tree = new THREE.Group();
      const baseY = getTerrainHeight(tc.x, tc.z);
      tree.position.set(tc.x, baseY, tc.z);
      tree.rotation.y = tc.rotY;
      tree.scale.setScalar(tc.scale);
      group.add(tree);

      // 1. Massive Flared Mossy Buttress Roots (6 giant root fins sinking -3m so cliffside trees never float!)
      for (let r = 0; r < 6; r++) {
        const a = (r / 6) * Math.PI * 2 + (r % 2) * 0.18;
        const rootFin = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.35, 11.5, 7), mossyBarkMat);
        rootFin.position.set(Math.cos(a) * 3.1, 2.8, Math.sin(a) * 3.1);
        rootFin.rotation.z = Math.cos(a) * 0.34;
        rootFin.rotation.x = -Math.sin(a) * 0.34;
        rootFin.castShadow = true;
        rootFin.receiveShadow = true;
        tree.add(rootFin);
      }

      // 2. Colossal Gnarled Mossy Trunk Shaft (rising 28m up before splitting into curling boughs!)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 4.35, 29.0, 10), mossyBarkMat);
      trunk.position.y = 13.5;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      // Ochre/Amber Bracket Shelf Fungi stepping up the lower mossy bark (Image 1 bottom-right!)
      for (let f = 0; f < 10; f++) {
        const fa = f * 1.15 + 0.4;
        const fy = 1.6 + f * 0.85;
        const fr = 4.15 - (fy / 28) * 1.5;
        const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.55 + (f % 3) * 0.22, 0.32, 0.18, 7), shelfFungiMat);
        shelf.position.set(Math.cos(fa) * fr, fy, Math.sin(fa) * fr);
        shelf.scale.set(1.25, 1, 0.85);
        tree.add(shelf);
      }

      // 3. Six Massive Curling / Twisting Gnarled Upper Boughs (Images 1, 2 & 3 silhouette!)
      const primaryMat = canopyMats[tc.canopyTone];
      for (let b = 0; b < 6; b++) {
        const ba = (b / 6) * Math.PI * 2 + 0.3;
        const dirX = Math.cos(ba);
        const dirZ = Math.sin(ba);
        const perpX = -dirZ;
        const perpZ = dirX;
        const reach = 13.5 + (b % 3) * 3.2;
        const topH = 31.5 + (b % 2) * 4.5;

        const boughCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dirX * 1.8, 22.5, dirZ * 1.8),
          new THREE.Vector3(dirX * (reach * 0.55) + perpX * 2.2, 26.8, dirZ * (reach * 0.55) + perpZ * 2.2),
          new THREE.Vector3(dirX * (reach * 0.92) - perpX * 1.4, topH - 1.5, dirZ * (reach * 0.92) - perpZ * 1.4),
          new THREE.Vector3(dirX * reach, topH + 1.8, dirZ * reach),
        ]);
        const bough = new THREE.Mesh(new THREE.TubeGeometry(boughCurve, 10, 0.92, 6, false), mossyBarkMat);
        bough.castShadow = true;
        tree.add(bough);

        // Wide Feathery Canopy Lobe crowning each bough tip (creating a gigantic 36–46m canopy roof!)
        const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(9.2 + (b % 2) * 2.2, 1), b % 2 === 0 ? primaryMat : subCanopyMat);
        lobe.scale.set(1.38, 0.42, 1.32);
        lobe.position.set(dirX * (reach * 0.88), topH + 2.8, dirZ * (reach * 0.88));
        lobe.castShadow = true;
        lobe.receiveShadow = true;
        tree.add(lobe);

        // Graceful hanging aerial vines trailing down beneath the colossal boughs
        const vine = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 9.5 + (b % 3) * 2.8), vineRibbonMat);
        vine.position.set(dirX * (reach * 0.65), 22.0, dirZ * (reach * 0.65));
        vine.rotation.y = ba + 0.6;
        tree.add(vine);
      }

      // 4. Enormous Central Crown Dome uniting the sprawling canopy roof (Image 4!)
      const centerCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(14.5, 1), primaryMat);
      centerCrown.scale.set(1.35, 0.36, 1.35);
      centerCrown.position.y = 37.8;
      centerCrown.castShadow = true;
      centerCrown.receiveShadow = true;
      tree.add(centerCrown);
    }

    this.scene.add(group);
    this.titanColossiGroup = group;
  }

  /** Generates a seamless tileable tangent-space water ripple normal map for live animated specular wave shimmer. */
  private createWaterNormalTexture(repeatScale = 2.6): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const tau = Math.PI * 2;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Multi-directional crossing periodic wave octaves (100% seamless tiling)
        const h =
          Math.sin(tau * (u * 2 + v * 1) + 0.4) * 0.42 +
          Math.sin(tau * (u * -3 + v * 2) + 1.7) * 0.28 +
          Math.cos(tau * (u * 1 + v * 4) + 2.5) * 0.22 +
          Math.sin(tau * (u * 5 + v * -4) + 0.9) * 0.14 +
          Math.cos(tau * (u * 7 + v * 6) + 3.1) * 0.08;
        heights[y * size + x] = h;
      }
    }

    const strength = 2.4;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
        const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
        const invLen = 1 / Math.hypot(dx, dy, 1);
        const nx = -dx * invLen;
        const ny = -dy * invLen;
        const nz = invLen;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatScale, repeatScale);
    return tex;
  }

  /** Generates a soft-feathered seamless foaming white-water cascade texture (zero hard straight vertical edges!). */
  private createWaterfallTexture(variant: 'core' | 'veil' = 'core'): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 160, 256);

    // Smoothly feathered horizontal alpha profile fading completely to 0.0 at left & right edges
    const grad = ctx.createLinearGradient(0, 0, 160, 0);
    if (variant === 'core') {
      grad.addColorStop(0.0, 'rgba(210, 244, 252, 0.0)');
      grad.addColorStop(0.11, 'rgba(218, 246, 254, 0.52)');
      grad.addColorStop(0.24, 'rgba(232, 250, 255, 0.88)');
      grad.addColorStop(0.5, 'rgba(248, 253, 255, 0.96)');
      grad.addColorStop(0.76, 'rgba(232, 250, 255, 0.88)');
      grad.addColorStop(0.89, 'rgba(218, 246, 254, 0.52)');
      grad.addColorStop(1.0, 'rgba(210, 244, 252, 0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(225, 248, 255, 0.0)');
      grad.addColorStop(0.18, 'rgba(235, 250, 255, 0.34)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.58)');
      grad.addColorStop(0.82, 'rgba(235, 250, 255, 0.34)');
      grad.addColorStop(1.0, 'rgba(225, 248, 255, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 160, 256);

    // Organic feathered rushing foam plumes & turquoise aeration troughs (tiled seamlessly along Y)
    const rand = createSeededRandom(variant === 'core' ? 4409 : 7193);
    const plumeCount = variant === 'core' ? 56 : 42;
    for (let i = 0; i < plumeCount; i++) {
      const cx = 18 + rand() * 124;
      const rx = (variant === 'core' ? 4 : 6) + rand() * 11;
      const cy = rand() * 256;
      const ry = 26 + rand() * 58;
      const bright = rand() > 0.28;
      const edgeFade = Math.sin(Math.min(1, Math.max(0, (cx - 10) / 140)) * Math.PI);
      const alpha = (bright ? (variant === 'core' ? 0.56 : 0.48) : 0.34) * edgeFade;
      const drawPlume = (offsetY: number) => {
        ctx.save();
        ctx.translate(cx, cy + offsetY);
        ctx.scale(1, ry / rx);
        const rg = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        rg.addColorStop(0, bright ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(116,196,216,${alpha.toFixed(3)})`);
        rg.addColorStop(1, 'rgba(220,248,255,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawPlume(0);
      if (cy - ry < 0) drawPlume(256);
      if (cy + ry > 256) drawPlume(-256);
    }

    // Soft frothy cascade billows breaking up vertical uniformity
    for (let i = 0; i < 24; i++) {
      const cx = 24 + rand() * 112;
      const cy = rand() * 256;
      const r = 8 + rand() * 16;
      const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
      rg.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
      rg.addColorStop(1, 'rgba(240, 252, 255, 0.0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, variant === 'core' ? 2.1 : 1.7);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds a true 3D volumetric curved parabolic waterfall ribbon (`BufferGeometry`) that:
   * - Arcs gracefully forward over the cliff lip under gravity (`z(t)` parabolic trajectory) instead of a straight diagonal plane
   * - Has a curved cylindrical cross-section (`bowDepth`) so it looks full and volumetric from 360° (never a thin straight line from the side!)
   * - Gently flares and ripples horizontally toward the plunge pool for organic natural silhouette
   */
  private createParabolicCascadeGeometry(
    topY: number,
    bottomY: number,
    lipZ: number,
    outReach: number,
    widthTop: number,
    widthBottom: number,
    bowDepth: number,
    seed = 1
  ): THREE.BufferGeometry {
    const segsX = 10;
    const segsY = 16;
    const dropH = Math.max(2, topY - bottomY);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segsY; iy++) {
      const t = iy / segsY; // 0 = cliff crest lip, 1 = plunge pool impact
      // Ballistic gravity curve: rounds smoothly over the lip, then accelerates cleanly downward
      const y = topY - dropH * Math.pow(t, 1.48);
      const baseZ = lipZ + outReach * Math.pow(t, 0.64);
      const halfW = (widthTop + (widthBottom - widthTop) * Math.pow(t, 0.85)) * 0.5;
      // Subtle organic billowing along the falling sheet
      const billow = Math.sin(t * Math.PI * 2.5 + seed) * (bowDepth * 0.16) * Math.sin(t * Math.PI);

      for (let ix = 0; ix <= segsX; ix++) {
        const u = ix / segsX; // 0..1
        const s = u * 2 - 1; // -1..1
        // Rounded volumetric bow across the width + slight organic rib flutes
        const arch = Math.cos(s * Math.PI * 0.5);
        const flute = Math.sin(s * Math.PI * 3 + seed * 1.7 + t * 2.2) * (bowDepth * 0.12) * arch;
        const x = s * halfW;
        const z = baseZ + arch * bowDepth + billow + flute;
        positions.push(x, y, z);
        uvs.push(u, 1 - t);
      }
    }

    const row = segsX + 1;
    for (let iy = 0; iy < segsY; iy++) {
      for (let ix = 0; ix < segsX; ix++) {
        const a = iy * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /** Ensures shared waterfall textures + mist sprite texture exist and returns paired core & translucent spray veil materials. */
  private getWaterfallMaterials(): {
    coreMat: THREE.MeshStandardMaterial;
    veilMat: THREE.MeshStandardMaterial;
    foamMat: THREE.MeshStandardMaterial;
    mistTex: THREE.CanvasTexture;
  } {
    if (!this.cliffWaterfallTex) {
      this.cliffWaterfallTex = this.createWaterfallTexture('core');
    }
    if (!this.cliffWaterfallVeilTex) {
      this.cliffWaterfallVeilTex = this.createWaterfallTexture('veil');
    }
    if (!this.cliffMistTex) {
      this.cliffMistTex = this.createWaterfallMistTexture();
    }
    const coreMat = new THREE.MeshStandardMaterial({
      map: this.cliffWaterfallTex,
      color: '#f2fcff',
      emissive: '#88d4e8',
      emissiveIntensity: 0.34,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const veilMat = new THREE.MeshStandardMaterial({
      map: this.cliffWaterfallVeilTex,
      color: '#ffffff',
      emissive: '#bceeff',
      emissiveIntensity: 0.38,
      roughness: 0.28,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: '#f4fdff',
      emissive: '#b4e8f5',
      emissiveIntensity: 0.38,
      roughness: 0.38,
      transparent: true,
      opacity: 0.78,
    });
    return { coreMat, veilMat, foamMat, mistTex: this.cliffMistTex };
  }

  /** Adds a sculpted cluster of overlapping frothy foam puffs (replacing stiff donut toruses / rigid bars). */
  private addOrganicFoamCluster(
    parent: THREE.Object3D,
    centerX: number,
    centerY: number,
    centerZ: number,
    width: number,
    depth: number,
    mat: THREE.Material,
    seed: number
  ): void {
    const rand = createSeededRandom(seed);
    const count = Math.max(5, Math.min(10, Math.round(width * 0.85)));
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const r = (0.95 + rand() * 0.85) * Math.min(1.6, Math.max(0.75, width * 0.15));
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      puff.scale.set(1.25 + rand() * 0.45, 0.42 + rand() * 0.25, (0.9 + rand() * 0.5) * (depth / Math.max(1.5, r * 2)));
      puff.position.set(
        centerX + frac * width * 0.95 + (rand() - 0.5) * 0.8,
        centerY + (rand() - 0.35) * 0.35,
        centerZ + (rand() - 0.5) * depth * 0.65
      );
      puff.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
      parent.add(puff);
    }
  }

  /** Registers animated rising waterfall mist sprites in world space for any waterfall plunge pool. */
  private registerWaterfallMistPlume(
    worldGroup: THREE.Group,
    originX: number,
    originY: number,
    originZ: number,
    rotY: number,
    width: number,
    count: number,
    mistTex: THREE.CanvasTexture,
    seed: number,
    scaleMul = 1.0
  ): void {
    const rand = createSeededRandom(seed);
    const dirX = Math.sin(rotY);
    const dirZ = Math.cos(rotY);
    const perpX = Math.cos(rotY);
    const perpZ = -Math.sin(rotY);
    for (let i = 0; i < count; i++) {
      const spread = (count > 1 ? i / (count - 1) - 0.5 : 0) * width * 0.9;
      const ox = originX + perpX * spread;
      const oz = originZ + perpZ * spread;
      const mat = new THREE.SpriteMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(ox, originY, oz);
      worldGroup.add(sprite);
      this.cliffMistPuffs.push({
        sprite,
        mat,
        originX: ox,
        originY,
        originZ: oz,
        phase: rand(),
        speed: 0.24 + rand() * 0.2,
        riseH: (4.2 + rand() * 3.8) * scaleMul,
        driftX: (dirX * (1.8 + rand() * 1.6) + (rand() - 0.5) * 2.0) * scaleMul,
        driftZ: (dirZ * (1.8 + rand() * 1.6) + (rand() - 0.5) * 2.0) * scaleMul,
        baseScale: (3.8 + rand() * 2.6) * scaleMul,
      });
    }
  }

  /** Soft glowing white-cyan radial spray puff texture for roaring waterfall plunge mist. */
  private createWaterfallMistTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
    g.addColorStop(0.0, 'rgba(242, 252, 255, 0.92)');
    g.addColorStop(0.45, 'rgba(205, 238, 248, 0.52)');
    g.addColorStop(1.0, 'rgba(180, 224, 240, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds extended-horizon landmarks for the Western Cascade Maze Cliffs (`spire_cliffs`):
   * - 14 Towering chiseled limestone, olive-slate & dark-charcoal monolithic cliff pillars with clinging moss & bushy tops (Image 1!)
   * - 5 Walkable weathered pale-limestone natural stone canyon skybridges spanning deep chasms (Image 1!)
   * - 4 Roaring multi-tier animated white-water waterfalls with mid-cliff splitting rocks, rising spray mist & reflective turquoise plunge pools (Image 2!)
   */
  private initSpireCliffsFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(6129);

    const monolithTints: Record<CliffMonolithDef['tone'], THREE.Color> = {
      limestone: new THREE.Color('#979e92'),
      olive_slate: new THREE.Color('#70796d'),
      charcoal: new THREE.Color('#535b63'),
    };
    const tintGeoColors = (geo: THREE.BufferGeometry, tint: THREE.Color): THREE.BufferGeometry => {
      const col = geo.attributes.color as THREE.BufferAttribute | undefined;
      if (col) {
        const arr = col.array as Float32Array;
        for (let i = 0; i < col.count; i++) {
          arr[i * 3] *= tint.r;
          arr[i * 3 + 1] *= tint.g;
          arr[i * 3 + 2] *= tint.b;
        }
        col.needsUpdate = true;
      }
      return geo;
    };
    const mossCapTint = new THREE.Color('#4f8539');
    const cliffTrunkMat = new THREE.MeshStandardMaterial({ color: '#4d3b2d', roughness: 0.92 });
    const bridgeTopMat = new THREE.MeshStandardMaterial({ color: '#a8ada2', roughness: 0.86, metalness: 0.03 });
    const bridgeUnderMat = new THREE.MeshStandardMaterial({ color: '#636b5f', roughness: 0.92, metalness: 0.05 });
    const sandPatchMat = new THREE.MeshStandardMaterial({ color: '#d4c39c', roughness: 0.92 });
    const bushMat = new THREE.MeshStandardMaterial({ color: '#2d5c28', roughness: 0.86 });
    const bushBrightMat = new THREE.MeshStandardMaterial({ color: '#589c3b', roughness: 0.84 });

    // 1. 14 Towering Sculpted Stratified Cliff Monolith Spires with mid-height rock ledges & foliage!
    for (let cmIdx = 0; cmIdx < CLIFF_MONOLITHS.length; cmIdx++) {
      const cm = CLIFF_MONOLITHS[cmIdx];
      const pillar = new THREE.Group();
      const baseY = getTerrainHeight(cm.x, cm.z);
      pillar.position.set(cm.x, baseY, cm.z);
      pillar.rotation.y = cm.rotY;
      group.add(pillar);

      const rockTint = monolithTints[cm.tone];
      const shaftGeo = tintGeoColors(
        createSculptedMonolithPillarGeo(cm.width, cm.depth, cm.height, 9101 + cmIdx * 137),
        rockTint
      );
      const shaft = new THREE.Mesh(shaftGeo, this.cliffRockMat);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pillar.add(shaft);

      // 2-3 cantilevered mid-pillar rocky ledges ("rock land partway up") synced 1:1 with STATIC_MONOLITH_LEDGES colliders!
      for (const ml of STATIC_MONOLITH_LEDGES) {
        if (ml.cmIdx !== cmIdx) continue;
        const ledgeTpl = this.cliffLedgeTemplates[ml.tplIdx % this.cliffLedgeTemplates.length];

        const ledgeRock = new THREE.Mesh(
          tintGeoColors(ledgeTpl.rockGeo.clone(), rockTint.clone().multiplyScalar(ml.rockShade)),
          this.cliffRockMat
        );
        ledgeRock.position.set(ml.lx, ml.ly, ml.lz);
        ledgeRock.rotation.y = ml.localRotY;
        ledgeRock.scale.set(ml.sw, ml.sh, ml.sd);
        ledgeRock.castShadow = true;
        ledgeRock.receiveShadow = true;
        pillar.add(ledgeRock);

        const ledgeCap = new THREE.Mesh(
          tintGeoColors(ledgeTpl.capGeo.clone(), mossCapTint),
          this.cliffCapMat
        );
        ledgeCap.position.set(ml.lx, ml.ly, ml.lz);
        ledgeCap.rotation.y = ml.localRotY;
        ledgeCap.scale.set(ml.sw, ml.sh, ml.sd);
        ledgeCap.receiveShadow = true;
        pillar.add(ledgeCap);

        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(ml.bushRadius, 0),
          ml.bushBright ? bushBrightMat : bushMat
        );
        bush.scale.set(1.25, 0.72, 1.15);
        bush.position.set(
          ml.lx + Math.sin(ml.localRotY) * ml.sd * 0.35,
          ml.ly + 0.25 * ml.sh + 0.45,
          ml.lz + Math.cos(ml.localRotY) * ml.sd * 0.35
        );
        pillar.add(bush);
      }

      // Organic mossy turf cap crowning the sculpted summit!
      const summitCapTpl = this.cliffLedgeTemplates[cmIdx % this.cliffLedgeTemplates.length];
      const summitCap = new THREE.Mesh(
        tintGeoColors(summitCapTpl.capGeo.clone(), mossCapTint),
        this.cliffCapMat
      );
      summitCap.position.y = cm.height - 0.1;
      summitCap.scale.set(cm.width * 0.56, 1.8, cm.depth * 0.56);
      summitCap.receiveShadow = true;
      pillar.add(summitCap);

      // Hardy cliffside tree + lush bushes crowning the monolith summit
      const trunk = new THREE.Mesh(this.cliffFoliageTemplates.cliffTreeTrunkGeo, cliffTrunkMat);
      const tScale = 1.05 + rand() * 0.55;
      trunk.position.set((rand() - 0.5) * cm.width * 0.25, cm.height + 0.1, (rand() - 0.5) * cm.depth * 0.25);
      trunk.rotation.y = rand() * Math.PI * 2;
      trunk.scale.setScalar(tScale);
      trunk.castShadow = true;
      pillar.add(trunk);

      const canopy = new THREE.Mesh(this.cliffFoliageTemplates.cliffTreeCanopyGeo, bushBrightMat);
      canopy.position.copy(trunk.position);
      canopy.rotation.copy(trunk.rotation);
      canopy.scale.copy(trunk.scale);
      canopy.castShadow = true;
      pillar.add(canopy);

      for (let b = 0; b < 3; b++) {
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.1 + rand() * 0.9, 0),
          b % 2 === 0 ? bushMat : bushBrightMat
        );
        bush.scale.set(1.25, 0.72, 1.15);
        bush.position.set(
          (rand() - 0.5) * cm.width * 0.58,
          cm.height + 0.55,
          (rand() - 0.5) * cm.depth * 0.58
        );
        bush.castShadow = true;
        pillar.add(bush);
      }
    }

    // 2. 10 Walkable Natural Weathered-Limestone Canyon Skybridges (Image 1 center bridge!)
    for (const cb of CLIFF_BRIDGES) {
      const bridge = new THREE.Group();
      bridge.position.set(cb.x, cb.deckY, cb.z);
      bridge.rotation.y = cb.rotY;
      group.add(bridge);

      // Walkable flat pale-limestone top slab matching collision.ts OBB exactly
      const deck = new THREE.Mesh(new THREE.BoxGeometry(cb.length, cb.thickness * 0.55, cb.width), bridgeTopMat);
      deck.position.y = -cb.thickness * 0.275;
      deck.castShadow = true;
      deck.receiveShadow = true;
      bridge.add(deck);

      // Rough cantilevered fractured rock underside ribs & tapered arch abutments at both ends
      const underCore = new THREE.Mesh(
        new THREE.BoxGeometry(cb.length * 0.94, cb.thickness * 0.55, cb.width * 0.86),
        bridgeUnderMat
      );
      underCore.position.y = -cb.thickness * 0.78;
      underCore.castShadow = true;
      bridge.add(underCore);

      const haunchLen = Math.min(13.5, cb.length * 0.26);
      for (const endSign of [-1, 1]) {
        // Tapered rocky arch brackets anchoring each bridge end deep into opposing sheer canyon walls
        const haunch = new THREE.Mesh(
          new THREE.BoxGeometry(haunchLen, cb.thickness * 2.8, cb.width * 1.08),
          bridgeUnderMat
        );
        haunch.position.set(endSign * (cb.length * 0.5 - haunchLen * 0.42), -cb.thickness * 2.05, 0);
        haunch.rotation.z = endSign * 0.24;
        haunch.castShadow = true;
        bridge.add(haunch);
      }

      // Stepped natural limestone threshold slabs when a headland rim sits slightly below the level deck
      for (const st of getCliffBridgeEndSteps(cb)) {
        const stepMesh = new THREE.Mesh(
          new THREE.BoxGeometry(st.length, st.height, st.width),
          bridgeTopMat
        );
        stepMesh.position.set(st.localX, st.topY - cb.deckY - st.height * 0.5, 0);
        stepMesh.castShadow = true;
        stepMesh.receiveShadow = true;
        bridge.add(stepMesh);
      }

      // Warm sandy dust clearing patch on top of the pale limestone bridge (Image 1 detail!)
      const sand = new THREE.Mesh(new THREE.CylinderGeometry(cb.width * 0.34, cb.width * 0.36, 0.08, 9), sandPatchMat);
      sand.position.set(0.5, 0.03, 0);
      sand.scale.set(1.4, 1, 0.85);
      bridge.add(sand);

      // Low dark-green mossy bushes clinging along the outer stone bridge rims
      for (let b = 0; b < 6; b++) {
        const bx = -cb.length * 0.38 + (b / 5) * cb.length * 0.76;
        const side = b % 2 === 0 ? 1 : -1;
        const rimBush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.65 + (b % 3) * 0.18, 0),
          b % 3 === 0 ? bushBrightMat : bushMat
        );
        rimBush.scale.set(1.2, 0.65, 0.95);
        rimBush.position.set(bx, 0.25, side * (cb.width * 0.44));
        bridge.add(rimBush);
      }
    }

    // 3. 4 Roaring Multi-Tier Parabolic Volumetric Waterfalls & Reflective Turquoise Plunge Pools
    const { coreMat: waterfallMat, veilMat: waterfallVeilMat, foamMat, mistTex } = this.getWaterfallMaterials();
    const cliffPoolWaterMat = new THREE.MeshStandardMaterial({
      color: '#2b8f94',
      emissive: '#104952',
      emissiveIntensity: 0.28,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.12,
      metalness: 0.36,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const splitRockMat = new THREE.MeshStandardMaterial({ color: '#394048', roughness: 0.93, metalness: 0.06 });
    const wfCharcoalTint = new THREE.Color('#535c64');

    for (let wfIdx = 0; wfIdx < CLIFF_WATERFALLS.length; wfIdx++) {
      const wf = CLIFF_WATERFALLS[wfIdx];
      const wfGroup = new THREE.Group();
      wfGroup.position.set(wf.x, 0, wf.z);
      wfGroup.rotation.y = wf.rotY;
      group.add(wfGroup);

      const dirX = Math.sin(wf.rotY);
      const dirZ = Math.cos(wf.rotY);
      const lipZ = 2.6; // Project lip cleanly clear of sheer terrain cliff riser!
      const upperReach = Math.max(3.6, wf.outReach * 0.46);
      const midZ = lipZ + upperReach;
      const lowerHoriz = Math.max(3.8, wf.outReach * 0.52);
      const impactZ = midZ + 1.6 + lowerHoriz;

      // Sculpted craggy stratified gorge shoulders framing both sides of the cascade (synced 1:1 with collision!)
      for (const wg of STATIC_WATERFALL_GORGE_ROCKS) {
        if (wg.wfIdx !== wfIdx) continue;
        const flankGeo = tintGeoColors(
          createSculptedMonolithPillarGeo(wg.flankWidth, wg.flankDepth, wg.flankH, wg.flankSeed),
          wfCharcoalTint.clone().multiplyScalar(wg.flankShade)
        );
        const flank = new THREE.Mesh(flankGeo, this.cliffRockMat);
        flank.position.set(wg.flankLocalX, wg.flankLocalY, wg.flankLocalZ);
        flank.rotation.y = wg.flankRotY;
        flank.castShadow = true;
        flank.receiveShadow = true;
        wfGroup.add(flank);

        // Mid-gorge mossy rock ledge jutting out beside the cascade
        const ledgeTpl = this.cliffLedgeTemplates[wg.ledgeTplIdx % this.cliffLedgeTemplates.length];
        const ledgeRock = new THREE.Mesh(
          tintGeoColors(ledgeTpl.rockGeo.clone(), wfCharcoalTint),
          this.cliffRockMat
        );
        ledgeRock.position.set(wg.ledgeLocalX, wg.ledgeLocalY, wg.ledgeLocalZ);
        ledgeRock.rotation.y = wg.ledgeRotY;
        ledgeRock.scale.set(wg.ledgeW, wg.ledgeH, wg.ledgeD);
        ledgeRock.castShadow = true;
        ledgeRock.receiveShadow = true;
        wfGroup.add(ledgeRock);

        const ledgeCap = new THREE.Mesh(
          tintGeoColors(ledgeTpl.capGeo.clone(), mossCapTint),
          this.cliffCapMat
        );
        ledgeCap.position.set(wg.ledgeLocalX, wg.ledgeLocalY, wg.ledgeLocalZ);
        ledgeCap.rotation.y = wg.ledgeRotY;
        ledgeCap.scale.set(wg.ledgeW, wg.ledgeH, wg.ledgeD);
        ledgeCap.receiveShadow = true;
        wfGroup.add(ledgeCap);

        const lowerGeo = tintGeoColors(
          this.cliffFacadeGeos[wg.lowerTplIdx % this.cliffFacadeGeos.length].clone(),
          wfCharcoalTint.clone().multiplyScalar(0.88)
        );
        const lowerButtress = new THREE.Mesh(lowerGeo, this.cliffRockMat);
        lowerButtress.scale.set(wg.lowerW, wg.lowerHalfH, wg.lowerD);
        lowerButtress.position.set(wg.lowerLocalX, wg.lowerLocalY, wg.lowerLocalZ);
        lowerButtress.rotation.y = wg.lowerRotY;
        lowerButtress.castShadow = true;
        lowerButtress.receiveShadow = true;
        wfGroup.add(lowerButtress);
      }

      // Solid dark cliff backwall directly behind both waterfall tiers so no terrain slope pokes through!
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(wf.width * 1.15, wf.topY + 2.0, 5.5),
        splitRockMat
      );
      backWall.position.set(0, wf.topY * 0.5 - 1.0, lipZ - 3.0);
      backWall.receiveShadow = true;
      wfGroup.add(backWall);

      // Upper gleaming feeder pool behind the cliff lip
      const upperPool = new THREE.Mesh(new THREE.CircleGeometry(wf.width * 0.56, 12), cliffPoolWaterMat);
      upperPool.rotation.x = -Math.PI * 0.5;
      upperPool.position.set(0, wf.topY + 0.12, lipZ - wf.width * 0.42);
      wfGroup.add(upperPool);

      // Tier 1: Curved 3D Volumetric Parabolic Upper Cascade + outer frothy spray veil!
      const upperCore = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          wf.topY + 0.1,
          wf.midShelfY - 0.3,
          lipZ - 0.3,
          upperReach + 1.4,
          wf.width * 0.92,
          wf.width * 1.14,
          1.35,
          wfIdx * 13 + 3
        ),
        waterfallMat
      );
      wfGroup.add(upperCore);

      const upperVeil = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          wf.topY + 0.05,
          wf.midShelfY - 0.1,
          lipZ + 0.1,
          upperReach + 1.85,
          wf.width * 1.04,
          wf.width * 1.3,
          1.85,
          wfIdx * 13 + 7
        ),
        waterfallVeilMat
      );
      wfGroup.add(upperVeil);

      // Mid-cliff dark wet basalt rock shelf + iconic dark boulder splitting the roaring cascade
      const midShelf = new THREE.Mesh(
        new THREE.BoxGeometry(wf.width * 1.18, 3.2, 6.0),
        splitRockMat
      );
      midShelf.position.set(0, wf.midShelfY - 1.4, midZ - 0.6);
      midShelf.castShadow = true;
      midShelf.receiveShadow = true;
      wfGroup.add(midShelf);

      const splitBoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.35, 0), splitRockMat);
      splitBoulder.scale.set(0.95, 1.4, 0.95);
      splitBoulder.position.set(wf.width * 0.14, wf.midShelfY + 1.15, midZ + 1.3);
      splitBoulder.castShadow = true;
      wfGroup.add(splitBoulder);

      // Mid-shelf sculpted churning white-water crash foam cluster
      this.addOrganicFoamCluster(wfGroup, 0, wf.midShelfY + 0.25, midZ + 1.6, wf.width * 1.06, 2.8, foamMat, 510 + wfIdx * 31);

      // Tier 2: Curved 3D Volumetric Parabolic Lower Cascade + outer spray veil!
      const lowerCore = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          wf.midShelfY + 0.15,
          wf.bottomY - 0.2,
          midZ + 1.2,
          lowerHoriz + 0.6,
          wf.width * 1.04,
          wf.width * 1.28,
          1.55,
          wfIdx * 19 + 11
        ),
        waterfallMat
      );
      wfGroup.add(lowerCore);

      const lowerVeil = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          wf.midShelfY + 0.1,
          wf.bottomY - 0.1,
          midZ + 1.6,
          lowerHoriz + 1.1,
          wf.width * 1.16,
          wf.width * 1.44,
          2.1,
          wfIdx * 19 + 17
        ),
        waterfallVeilMat
      );
      wfGroup.add(lowerVeil);

      // Sculpted organic plunge-pool impact foam billows at the base of the falls
      this.addOrganicFoamCluster(wfGroup, 0, wf.bottomY + 0.2, impactZ, wf.width * 1.3, 3.8, foamMat, 820 + wfIdx * 37);

      // Reflective Turquoise Canyon Plunge Pool (world-positioned ellipse with sandy/pebble shore collar!)
      const poolMesh = new THREE.Mesh(new THREE.CircleGeometry(1, 22), cliffPoolWaterMat);
      poolMesh.rotation.x = -Math.PI * 0.5;
      poolMesh.scale.set(wf.poolRx, wf.poolRz, 1);
      poolMesh.position.set(wf.poolX, wf.bottomY, wf.poolZ);
      poolMesh.receiveShadow = true;
      group.add(poolMesh);

      const poolShore = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.14, 22), sandPatchMat);
      poolShore.rotation.x = -Math.PI * 0.5;
      poolShore.scale.set(wf.poolRx, wf.poolRz, 1);
      poolShore.position.set(wf.poolX, wf.bottomY - 0.08, wf.poolZ);
      group.add(poolShore);

      // Animated rising waterfall mist puffs at both the bottom splash pool & mid-shelf crash!
      const impactWorldX = wf.x + dirX * impactZ;
      const impactWorldZ = wf.z + dirZ * impactZ;
      const midWorldX = wf.x + dirX * (midZ + 1.6);
      const midWorldZ = wf.z + dirZ * (midZ + 1.6);
      this.registerWaterfallMistPlume(group, impactWorldX, wf.bottomY + 1.2, impactWorldZ, wf.rotY, wf.width, 5, mistTex, 400 + wfIdx * 17, 1.35);
      this.registerWaterfallMistPlume(group, midWorldX, wf.midShelfY + 0.8, midWorldZ, wf.rotY, wf.width * 0.85, 3, mistTex, 450 + wfIdx * 23, 1.0);
    }

    this.scene.add(group);
    this.spireCliffsGroup = group;
  }

  /** Subtle shimmering sapphire lake surface texture for the central Blue Crater Lake. */
  private createBlueCraterWaterTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#2059c2';
    ctx.fillRect(0, 0, 256, 256);

    const rand = createSeededRandom(8231);
    for (let i = 0; i < 140; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 14 + rand() * 34;
      const h = 3 + rand() * 6;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(130, 190, 255, 0.22)' : 'rgba(14, 42, 118, 0.24)';
      ctx.fillRect(x, y, w, h);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    // ShapeGeometry UVs are in world meters — repeat 0.045 = 1 crisp caustic tile every ~22m!
    tex.repeat.set(0.045, 0.045);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds extended-horizon landmarks for the Far-Southeast Blue Crater Lake (`blue_crater`):
   * - Vast deep sapphire-cobalt reflective crater lake water plane contoured seamlessly to the shoreline
   * - 19 Raised Cantilevered Dark-Slate Sedimentary Shale Platforms & Eroded Mushroom-Shale Skyline Towers (Images 1 & 2!)
   * - 18 Colossal Fossilized / Dried Dark-Purple & Charcoal Branching Coral Monoliths (`8–18m` tall) across the upper ancient seabed (Image 1!)
   */
  private initBlueCraterFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(9147);

    // 1. Vast Organic Deep Sapphire-Cobalt Crater Lake Water Surface (y = BLUE_CRATER_WATER_Y = -6.0m!)
    this.blueCraterWaterTex = this.createBlueCraterWaterTexture();
    const lakeShape = new THREE.Shape();
    const lakeSegs = 80;
    for (let i = 0; i <= lakeSegs; i++) {
      const ang = (i / lakeSegs) * Math.PI * 2;
      const r = getBlueCraterLakeRadius(ang) + 9.5; // Tuck cleanly beneath gentle sandy beaches with zero edge seams!
      const lx = Math.cos(ang) * r;
      const lz = Math.sin(ang) * r;
      if (i === 0) lakeShape.moveTo(lx, -lz);
      else lakeShape.lineTo(lx, -lz);
    }
    const lakeGeo = new THREE.ShapeGeometry(lakeShape, 1);
    lakeGeo.rotateX(-Math.PI * 0.5);
    const lakeMat = new THREE.MeshStandardMaterial({
      map: this.blueCraterWaterTex,
      normalMap: this.worldScaleWaterNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: '#2560cc',
      emissive: '#10317a',
      emissiveIntensity: 0.3,
      roughness: 0.11,
      metalness: 0.4,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
    });
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.set(BLUE_CRATER_CENTER_X, BLUE_CRATER_WATER_Y, BLUE_CRATER_CENTER_Z);
    lakeMesh.receiveShadow = true;
    group.add(lakeMesh);

    // Subtle white-blue lapping foam ring framing the emergent circular crater shoal islet at (+21, +15) (Image 2!)
    const shoalFoamMat = new THREE.MeshStandardMaterial({
      color: '#cfe2ff',
      emissive: '#6898e6',
      emissiveIntensity: 0.3,
      roughness: 0.4,
      transparent: true,
      opacity: 0.55,
    });
    const shoalFoam = new THREE.Mesh(new THREE.RingGeometry(13.5, 16.2, 28), shoalFoamMat);
    shoalFoam.rotation.x = -Math.PI * 0.5;
    shoalFoam.position.set(
      BLUE_CRATER_CENTER_X + BLUE_CRATER_SHOAL_OFFSET_X,
      BLUE_CRATER_WATER_Y + 0.06,
      BLUE_CRATER_CENTER_Z + BLUE_CRATER_SHOAL_OFFSET_Z
    );
    group.add(shoalFoam);

    // 2. 19 Raised Cantilevered Sedimentary Shale Platforms & Mushroom-Shale Skyline Towers (Images 1 & 2!)
    const shaleTopMat = new THREE.MeshStandardMaterial({ color: '#69727f', roughness: 0.88, metalness: 0.06 });
    const shaleDarkMat = new THREE.MeshStandardMaterial({ color: '#3f4754', roughness: 0.92, metalness: 0.08 });
    const shaleMidMat = new THREE.MeshStandardMaterial({ color: '#535c6b', roughness: 0.9, metalness: 0.06 });
    const lichenMat = new THREE.MeshStandardMaterial({ color: '#97aba1', roughness: 0.92 });
    const bleachedAccentMat = new THREE.MeshStandardMaterial({ color: '#e3c0c4', roughness: 0.82 });

    for (const sp of CRATER_SHALE_PLATFORMS) {
      const plat = new THREE.Group();
      plat.position.set(sp.x, sp.topY, sp.z);
      plat.rotation.y = sp.rotY;
      group.add(plat);

      const baseGroundY = getTerrainHeight(sp.x, sp.z);

      // Stacked flat sedimentary shale rock discs (wide overhanging top shelf + recessed lower shale ledges!)
      for (let t = 0; t < sp.tiers; t++) {
        const frac = 1 - t * 0.18;
        const slabH = t === 0 ? 1.55 : 1.75;
        const slabGeo = new THREE.CylinderGeometry(
          1.0 * frac,
          0.88 * frac,
          slabH,
          9
        );
        const slab = new THREE.Mesh(slabGeo, t === 0 ? shaleTopMat : t === 1 ? shaleMidMat : shaleDarkMat);
        slab.scale.set(sp.rx, 1, sp.rz);
        slab.position.set(
          t === 0 ? 0 : (rand() - 0.5) * sp.rx * 0.22,
          -slabH * 0.5 - t * 1.45,
          t === 0 ? 0 : (rand() - 0.5) * sp.rz * 0.22
        );
        slab.rotation.y = t * 0.35;
        slab.castShadow = true;
        slab.receiveShadow = true;
        plat.add(slab);
      }

      // Eroded sedimentary column pedestal anchoring the cantilevered shale shelf cleanly down into the ground/lakebed!
      const dropH = Math.max(4.5, sp.topY - baseGroundY + 4.0);
      const pedTopR = sp.towerColumn ? 0.32 : 0.62;
      const pedBotR = sp.towerColumn ? 0.44 : 0.78;
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(pedTopR, pedBotR, dropH, 8),
        shaleDarkMat
      );
      pedestal.scale.set(sp.rx, 1, sp.rz);
      pedestal.position.y = -sp.tiers * 1.35 - dropH * 0.5 + 1.2;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      plat.add(pedestal);

      // Crusty pale sage-grey lichen patches & small bleached coral crumbs scattered across the flat shale tabletop (Image 1 foreground!)
      const lichenCount = sp.towerColumn ? 3 : 6;
      for (let l = 0; l < lichenCount; l++) {
        const la = rand() * Math.PI * 2;
        const lr = 0.2 + rand() * 0.58;
        const patch = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0 + rand() * 1.6, 1.1 + rand() * 1.6, 0.08, 7),
          l === 0 ? bleachedAccentMat : lichenMat
        );
        patch.scale.set(1.3, 1, 0.78);
        patch.position.set(Math.cos(la) * sp.rx * lr, 0.03, Math.sin(la) * sp.rz * lr);
        patch.rotation.y = rand() * Math.PI;
        plat.add(patch);
      }
    }

    // 3. 18 Colossal Fossilized / Dried Dark-Purple & Charcoal Branching Coral Monoliths (8–18m tall — Images 1 & 2!)
    const coralDarkMat = new THREE.MeshStandardMaterial({ color: '#2b2d3b', roughness: 0.88, metalness: 0.06 });
    const coralPlumMat = new THREE.MeshStandardMaterial({ color: '#453b54', roughness: 0.86, metalness: 0.05 });
    const coralTealEncrustMat = new THREE.MeshStandardMaterial({
      color: '#349ea6',
      emissive: '#134e59',
      emissiveIntensity: 0.26,
      roughness: 0.7,
    });
    const coralPinkTipMat = new THREE.MeshStandardMaterial({ color: '#b57b8e', roughness: 0.82 });

    for (const cc of CRATER_CORAL_MONOLITHS) {
      const coral = new THREE.Group();
      const baseY = cc.baseYOverride ?? getTerrainHeight(cc.x, cc.z);
      coral.position.set(cc.x, baseY - 0.35, cc.z);
      coral.rotation.y = cc.rotY;
      coral.scale.setScalar(cc.scale);
      group.add(coral);

      if (cc.style === 'staghorn') {
        // Towering gnarled branching prehistoric staghorn coral tree (Image 1 center & Image 2 left shelf!)
        const trunkPts = [
          new THREE.Vector3(0, -1.0, 0),
          new THREE.Vector3(0.35, 3.2, 0.15),
          new THREE.Vector3(-0.25, 7.2, -0.2),
          new THREE.Vector3(0.2, 11.4, 0.1),
        ];
        const trunk = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trunkPts), 8, 0.72, 6, false),
          coralDarkMat
        );
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        coral.add(trunk);

        // 6 Thick Sweeping Knobby Staghorn Branches radiating upward & outward
        for (let b = 0; b < 6; b++) {
          const ba = (b / 6) * Math.PI * 2 + (b % 2) * 0.28;
          const dirX = Math.cos(ba);
          const dirZ = Math.sin(ba);
          const startY = 2.2 + (b % 4) * 1.9;
          const reach = 2.8 + (b % 3) * 1.15;
          const topY = startY + 3.2 + (b % 2) * 1.8;
          const bPts = [
            new THREE.Vector3(dirX * 0.35, startY, dirZ * 0.35),
            new THREE.Vector3(dirX * (reach * 0.65), startY + 1.4, dirZ * (reach * 0.65)),
            new THREE.Vector3(dirX * reach, topY, dirZ * reach),
          ];
          const limb = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bPts), 6, 0.44 - (b % 2) * 0.08, 6, false),
            b % 2 === 0 ? coralDarkMat : coralPlumMat
          );
          limb.castShadow = true;
          coral.add(limb);

          // Chalky faded rose-pink dried coral cap nodule at each branch tip
          const tip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), coralPinkTipMat);
          tip.position.set(dirX * reach, topY + 0.12, dirZ * reach);
          coral.add(tip);
        }
      } else if (cc.style === 'pillar_cluster') {
        // Tall vertical organ-pipe / cactus-coral stalks encrusted with dried turquoise sea-mineral veins (Image 1 right!)
        const count = 4;
        for (let p = 0; p < count; p++) {
          const pa = (p / count) * Math.PI * 2 + 0.4;
          const dist = p === 0 ? 0 : 1.05 + (p % 2) * 0.45;
          const h = p === 0 ? 11.2 : 6.4 + (p % 3) * 2.1;
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, h, 7), coralDarkMat);
          stalk.position.set(Math.cos(pa) * dist, h * 0.5 - 0.6, Math.sin(pa) * dist);
          stalk.rotation.z = p === 0 ? 0.04 : (p % 2 === 0 ? 0.12 : -0.1);
          stalk.castShadow = true;
          coral.add(stalk);

          // Dried turquoise polyp nodules clinging vertically along the fossilized stalk
          for (let n = 0; n < 4; n++) {
            const nod = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), coralTealEncrustMat);
            const na = pa + n * 1.4;
            nod.position.set(
              Math.cos(pa) * dist + Math.cos(na) * 0.52,
              1.6 + n * (h * 0.2),
              Math.sin(pa) * dist + Math.sin(na) * 0.52
            );
            coral.add(nod);
          }
        }
      } else {
        // Sweeping bleached ancient reef rib arch rising from the upper dried seabed
        const archPts = [
          new THREE.Vector3(-4.2, -0.8, 0),
          new THREE.Vector3(-2.6, 5.4, 0.4),
          new THREE.Vector3(0.0, 8.2, 0.0),
          new THREE.Vector3(2.8, 5.2, -0.3),
          new THREE.Vector3(4.2, -0.8, 0),
        ];
        const arch = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 12, 0.65, 6, false),
          coralPlumMat
        );
        arch.castShadow = true;
        coral.add(arch);
        for (let k = -2; k <= 2; k++) {
          const spur = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.4, 5), coralDarkMat);
          spur.position.set(k * 1.3, 6.2 + (2 - Math.abs(k)) * 1.2, 0);
          spur.rotation.z = -k * 0.22;
          coral.add(spur);
        }
      }
    }

    this.scene.add(group);
    this.blueCraterGroup = group;
  }

  /** Animated shimmering crimson-mirror river surface texture flowing from Red Bamboo Fields into Red Forest. */
  private createRedRiverTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0.0, 'rgba(130, 68, 78, 0.52)');
    grad.addColorStop(0.18, 'rgba(116, 52, 68, 0.88)');
    grad.addColorStop(0.5, 'rgba(150, 66, 82, 0.94)');
    grad.addColorStop(0.82, 'rgba(116, 52, 68, 0.88)');
    grad.addColorStop(1.0, 'rgba(130, 68, 78, 0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);

    const rand = createSeededRandom(5519);
    for (let i = 0; i < 65; i++) {
      const x = 10 + rand() * 108;
      const y = rand() * 256;
      const w = 2 + rand() * 6;
      const h = 24 + rand() * 68;
      ctx.fillStyle = rand() > 0.4 ? 'rgba(245, 190, 185, 0.28)' : 'rgba(65, 24, 38, 0.30)';
      ctx.fillRect(x, y, w, h);
      if (y + h > 256) ctx.fillRect(x, y - 256, w, h);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 22);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds extended-horizon features for the Dual SW Red Biomes:
   * 1) Continuous winding Crimson River ribbon flowing smoothly through the flat Red Bamboo Fields
   *    straight into the towering cliff-lined Crimson Red Forest (Image 3!)
   * 2) Sculpted mossy-rose rock outcrops in Red Bamboo Fields + dramatic flat-topped Red Forest cliff
   *    monoliths & overhanging crags crowned with lush crimson bushes (Images 1 & 2!)
   */
  private initRedBiomesFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(7733);

    // 1. Continuous Winding Crimson River Water Ribbon (following RED_FOREST_RIVER_POINTS smoothly!)
    const splinePts = RED_FOREST_RIVER_POINTS.map(([x, z]) => new THREE.Vector3(x, RED_RIVER_WATER_Y, z));
    const riverCurve = new THREE.CatmullRomCurve3(splinePts);
    const samples = 76;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const pt = riverCurve.getPoint(t);
      const tan = riverCurve.getTangent(t).normalize();
      const perp = new THREE.Vector3().crossVectors(up, tan).normalize();
      const info = getRedRiverInfo(pt.x, pt.z);
      const w = info.halfWidth + 2.4; // Tuck water edges cleanly beneath riverbanks with zero gaps!

      const lx = pt.x - perp.x * w;
      const lz = pt.z - perp.z * w;
      const rx = pt.x + perp.x * w;
      const rz = pt.z + perp.z * w;
      positions.push(lx, RED_RIVER_WATER_Y, lz, rx, RED_RIVER_WATER_Y, rz);
      uvs.push(0, t, 1, t);

      if (i < samples) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    riverGeo.setIndex(indices);
    riverGeo.computeVertexNormals();

    this.redRiverTex = this.createRedRiverTexture();
    const riverMat = new THREE.MeshStandardMaterial({
      map: this.redRiverTex,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.38, 0.38),
      color: '#9c4e5e',
      emissive: '#3d1522',
      emissiveIntensity: 0.24,
      roughness: 0.11,
      metalness: 0.42,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.receiveShadow = true;
    group.add(riverMesh);

    // Reflective headwater spring pond & Red Forest river terminus basin pools
    const headPt = RED_FOREST_RIVER_POINTS[0];
    const tailPt = RED_FOREST_RIVER_POINTS[RED_FOREST_RIVER_POINTS.length - 1];
    const headPool = new THREE.Mesh(new THREE.CircleGeometry(14.5, 20), riverMat);
    headPool.rotation.x = -Math.PI * 0.5;
    headPool.position.set(headPt[0], RED_RIVER_WATER_Y - 0.01, headPt[1]);
    group.add(headPool);
    const tailPool = new THREE.Mesh(new THREE.CircleGeometry(18.5, 22), riverMat);
    tailPool.rotation.x = -Math.PI * 0.5;
    tailPool.position.set(tailPt[0], RED_RIVER_WATER_Y - 0.01, tailPt[1]);
    group.add(tailPool);

    // 2. Sculpted Bamboo Field Rock Outcrops & Tall Red Forest Cliff Monoliths / Overhangs (Images 1 & 2!)
    const rockWarmMat = new THREE.MeshStandardMaterial({ color: '#6b555a', roughness: 0.9, metalness: 0.05 });
    const rockDarkMat = new THREE.MeshStandardMaterial({ color: '#4d3c42', roughness: 0.92, metalness: 0.06 });
    const rockCapMat = new THREE.MeshStandardMaterial({ color: '#8a6c72', roughness: 0.86, metalness: 0.04 });
    const bushCrimsonMat = new THREE.MeshStandardMaterial({ color: '#cf3245', roughness: 0.78 });
    const bushPinkMat = new THREE.MeshStandardMaterial({ color: '#ea758c', roughness: 0.78 });

    for (const ro of RED_BIOME_OUTCROPS) {
      const outcrop = new THREE.Group();
      const baseY = getTerrainHeight(ro.x, ro.z);
      outcrop.position.set(ro.x, baseY, ro.z);
      outcrop.rotation.y = ro.rotY;
      group.add(outcrop);

      if (ro.kind === 'bamboo_outcrop') {
        // Low weathered flat-topped rock outcrop dotting the flat Red Bamboo Fields
        const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockDarkMat);
        base.scale.set(ro.rx, ro.height * 0.65, ro.rz);
        base.position.y = ro.height * 0.25;
        base.castShadow = true;
        base.receiveShadow = true;
        outcrop.add(base);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(ro.rx * 0.85, ro.rx * 0.96, ro.height * 0.45, 7), rockCapMat);
        cap.scale.set(1, 1, ro.rz / ro.rx);
        cap.position.y = ro.height * 0.72;
        cap.castShadow = true;
        cap.receiveShadow = true;
        outcrop.add(cap);

        // 2 scarlet/pink flowering bushes perched on the rock shoulder
        for (let b = 0; b < 2; b++) {
          const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), b === 0 ? bushCrimsonMat : bushPinkMat);
          bush.scale.set(1.2, 0.7, 1.1);
          bush.position.set((b === 0 ? -1 : 1) * ro.rx * 0.35, ro.height + 0.35, (rand() - 0.5) * ro.rz * 0.4);
          outcrop.add(bush);
        }
      } else {
        // Towering Red Forest flat-topped stone monolith or cantilevered cliff overhang (Images 1 & 2!)
        const isOverhang = ro.kind === 'red_cliff_overhang';
        const shaftH = ro.height + 3.5;
        const shaft = new THREE.Mesh(
          new THREE.BoxGeometry(ro.rx * (isOverhang ? 1.55 : 1.7), shaftH, ro.rz * (isOverhang ? 1.55 : 1.7)),
          rockDarkMat
        );
        shaft.position.y = ro.height * 0.5 - 1.75;
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        outcrop.add(shaft);

        // Stepped sedimentary cliff strata bands + protruding top overhang ledge (Image 2 right!)
        for (let s = 0; s < 3; s++) {
          const sy = (s + 1) * (ro.height * 0.28);
          const expand = isOverhang && s === 2 ? 1.24 : 1.05 + (s % 2) * 0.08;
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(ro.rx * 1.75 * expand, ro.height * 0.24, ro.rz * 1.75 * expand),
            s === 2 ? rockCapMat : rockWarmMat
          );
          slab.position.set(isOverhang && s === 2 ? ro.rx * 0.24 : 0, sy, 0);
          slab.rotation.y = (rand() - 0.5) * 0.16;
          slab.castShadow = true;
          slab.receiveShadow = true;
          outcrop.add(slab);
        }

        // Lush crimson & rosy-pink bushes crowning the high cliff monolith / overhang top!
        for (let b = 0; b < 4; b++) {
          const bush = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.35 + rand() * 0.85, 1),
            b % 2 === 0 ? bushCrimsonMat : bushPinkMat
          );
          bush.scale.set(1.35, 0.72, 1.25);
          bush.position.set((rand() - 0.5) * ro.rx * 1.1, ro.height + 0.65, (rand() - 0.5) * ro.rz * 1.1);
          bush.castShadow = true;
          outcrop.add(bush);
        }
      }
    }

    this.scene.add(group);
    this.redBiomesGroup = group;
  }

  /** Calm shimmering jade-emerald valley lake texture for Lake Forest. */
  private createLakeForestWaterTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#538268';
    ctx.fillRect(0, 0, 256, 256);

    const rand = createSeededRandom(3187);
    for (let i = 0; i < 120; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 16 + rand() * 38;
      const h = 3 + rand() * 6;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(176, 214, 188, 0.20)' : 'rgba(32, 68, 52, 0.22)';
      ctx.fillRect(x, y, w, h);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    // ShapeGeometry UVs are in world meters — 0.042 = 1 crisp shimmering tile every ~24m
    tex.repeat.set(0.042, 0.042);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds extended-horizon landmarks for the Far-SSW Jade Lake Forest (`lake_forest`):
   * - Elongated glassy jade-emerald lake water surface contoured cleanly to the pale sandy beaches
   * - 5 Iconic Curved Pale-Stone Sweeping Arch Ribs rising out of the water onto the towering flanking cliffs
   * - 2 Tall Slender Animated Western Cliff Waterfalls pouring directly into the jade lake
   * - Exposed pale-grey shoreline boulder clusters & 8 Eroded Limestone Skyline Rim Pillars (Reference Image!)
   */
  private initLakeForestFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(6641);

    // 1. Elongated Glassy Jade-Emerald Lake Water Polygon (y = LAKE_FOREST_WATER_Y = 2.0m!)
    this.lakeForestWaterTex = this.createLakeForestWaterTexture();
    const leftPts: Array<[number, number]> = [];
    const rightPts: Array<[number, number]> = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const z = LAKE_FOREST_CENTER_Z - LAKE_FOREST_LAKE_HALF_LEN + t * (LAKE_FOREST_LAKE_HALF_LEN * 2);
      const axisX = getLakeForestAxisX(z);
      const w = getLakeForestHalfWidth(z) + 6.5; // Tuck seamlessly under sandy shorelines!
      leftPts.push([axisX - w, z]);
      rightPts.push([axisX + w, z]);
    }
    const lakeShape = new THREE.Shape();
    for (let i = 0; i < leftPts.length; i++) {
      const [lx, lz] = leftPts[i];
      if (i === 0) lakeShape.moveTo(lx, -lz);
      else lakeShape.lineTo(lx, -lz);
    }
    for (let i = rightPts.length - 1; i >= 0; i--) {
      const [rx, rz] = rightPts[i];
      lakeShape.lineTo(rx, -rz);
    }
    lakeShape.closePath();

    const lakeGeo = new THREE.ShapeGeometry(lakeShape, 1);
    lakeGeo.rotateX(-Math.PI * 0.5);
    const lakeMat = new THREE.MeshStandardMaterial({
      map: this.lakeForestWaterTex,
      normalMap: this.worldScaleWaterNormalTex,
      normalScale: new THREE.Vector2(0.42, 0.42),
      color: '#5a8f72',
      emissive: '#1e4232',
      emissiveIntensity: 0.26,
      roughness: 0.09,
      metalness: 0.42,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
    });
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
    lakeMesh.position.y = LAKE_FOREST_WATER_Y;
    lakeMesh.receiveShadow = true;
    group.add(lakeMesh);

    // 2. 5 Iconic Sweeping Curved Pale-Stone Arch Ribs rising from shallow water onto high cliff ledges!
    const ribStoneMat = new THREE.MeshStandardMaterial({ color: '#9ca396', roughness: 0.86, metalness: 0.05 });
    const ribDarkMat = new THREE.MeshStandardMaterial({ color: '#6b7368', roughness: 0.9, metalness: 0.05 });
    const ribMossMat = new THREE.MeshStandardMaterial({ color: '#5c824c', roughness: 0.88 });

    for (const rib of LAKE_ARCH_RIBS) {
      const midX = (rib.baseX + rib.topX) * 0.5 + (rib.topX < rib.baseX ? 6.5 : -6.5);
      const midZ = (rib.baseZ + rib.topZ) * 0.5;
      const midY = rib.topY * 0.56;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rib.baseX, -1.5, rib.baseZ),
        new THREE.Vector3(rib.baseX + (rib.topX - rib.baseX) * 0.15, rib.topY * 0.25, rib.baseZ + (rib.topZ - rib.baseZ) * 0.15),
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(rib.topX, rib.topY, rib.topZ),
      ]);
      const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, rib.radius, 7, false), ribStoneMat);
      ribMesh.castShadow = true;
      ribMesh.receiveShadow = true;
      group.add(ribMesh);

      // Flared mossy wet rock footing rising out of the jade water
      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(rib.radius * 1.1, rib.radius * 1.65, 5.2, 7),
        ribMossMat
      );
      foot.position.set(rib.baseX, 1.2, rib.baseZ);
      foot.castShadow = true;
      group.add(foot);

      // 3 sculpted eroded stone ring ribs along the curving arch
      for (const f of [0.32, 0.58, 0.82]) {
        const pt = curve.getPoint(f);
        const collar = new THREE.Mesh(new THREE.DodecahedronGeometry(rib.radius * 1.25, 0), ribDarkMat);
        collar.scale.set(1.15, 0.72, 1.15);
        collar.position.copy(pt);
        group.add(collar);
      }
    }

    // 3. 2 Tall Sculpted Parabolic Volumetric Western Cliff Waterfalls pouring directly into the jade lake!
    const { coreMat: wfMat, veilMat: wfVeilMat, foamMat: wfFoamMat, mistTex: wfMistTex } = this.getWaterfallMaterials();

    for (let li = 0; li < LAKE_FOREST_WATERFALLS.length; li++) {
      const lwf = LAKE_FOREST_WATERFALLS[li];
      const wfGroup = new THREE.Group();
      wfGroup.position.set(lwf.x, 0, lwf.z);
      wfGroup.rotation.y = lwf.rotY;
      group.add(wfGroup);

      const dropH = lwf.topY - lwf.bottomY;
      const reach = 7.8;

      // Sculpted dark wet cliff gorge backing & flanking rock shoulders (organic multi-slab, not a flat box)
      const back = new THREE.Mesh(new THREE.BoxGeometry(lwf.width + 5.5, dropH + 4, 4.5), ribDarkMat);
      back.position.set(0, (lwf.topY + lwf.bottomY) * 0.5, -1.2);
      wfGroup.add(back);
      for (const side of [-1, 1]) {
        const crag = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 0), ribDarkMat);
        crag.scale.set(0.85, (dropH * 0.48) / 3.4, 0.95);
        crag.position.set(side * (lwf.width * 0.56 + 1.4), (lwf.topY + lwf.bottomY) * 0.48, 0.6);
        wfGroup.add(crag);
      }

      // Parabolic volumetric cascade ribbon + outer frothy spray veil (never collapses to a straight line!)
      const coreMesh = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          lwf.topY + 0.1,
          lwf.bottomY - 0.15,
          0.9,
          reach,
          lwf.width * 0.88,
          lwf.width * 1.28,
          1.25,
          310 + li * 17
        ),
        wfMat
      );
      wfGroup.add(coreMesh);

      const veilMesh = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          lwf.topY + 0.05,
          lwf.bottomY - 0.05,
          1.25,
          reach + 0.5,
          lwf.width * 1.02,
          lwf.width * 1.46,
          1.75,
          310 + li * 29
        ),
        wfVeilMat
      );
      wfGroup.add(veilMesh);

      this.addOrganicFoamCluster(wfGroup, 0, lwf.bottomY + 0.15, 0.9 + reach, lwf.width * 1.35, 3.4, wfFoamMat, 620 + li * 23);

      const impactX = lwf.x + Math.sin(lwf.rotY) * (0.9 + reach);
      const impactZ = lwf.z + Math.cos(lwf.rotY) * (0.9 + reach);
      this.registerWaterfallMistPlume(group, impactX, lwf.bottomY + 1.0, impactZ, lwf.rotY, lwf.width, 4, wfMistTex, 680 + li * 19, 0.95);
    }

    // 4. Iconic Pale-Grey Shoreline Boulder Clusters poking out of the shallow jade water (parametrically tucked inside enlarged lake shores!)
    const paleRockMat = new THREE.MeshStandardMaterial({ color: '#b8beb6', roughness: 0.85, metalness: 0.04 });
    const shoreBoulderSpecs: Array<[number, number, number, number]> = [
      // [dz, side (-1 west, +1 east), insetFromShore, radius]
      [-118, -1, 5.5, 2.2],
      [-102, 1, 6.0, 2.0],
      [-82, -1, 8.5, 2.4],
      [-76, -1, 5.0, 1.6],
      [-52, 1, 7.5, 2.3],
      [-46, 1, 4.5, 1.5],
      [-16, -1, 9.5, 2.5],
      [14, 1, 8.0, 2.2],
      [42, -1, 7.0, 2.1],
      [48, -1, 10.5, 1.7],
      [68, 1, 6.5, 2.0],
      [92, -1, 8.0, 2.3],
      [112, 1, 6.5, 2.1],
      [124, -1, 5.5, 1.9],
    ];
    for (const [dz, side, inset, bs] of shoreBoulderSpecs) {
      const bz = LAKE_FOREST_CENTER_Z + dz;
      const hw = Math.max(8, getLakeForestHalfWidth(bz));
      const bx = getLakeForestAxisX(bz) + side * Math.max(4, hw - inset);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(bs, 1), paleRockMat);
      rock.scale.set(1.25, 0.72, 1.1);
      rock.position.set(bx, LAKE_FOREST_WATER_Y + bs * 0.25, bz);
      rock.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }

    // 5. 8 Eroded Weathered Grey Limestone Skyline Pillars crowning the far Lake Forest cliff rims!
    const pillarCapMat = new THREE.MeshStandardMaterial({ color: '#8f968a', roughness: 0.88 });
    for (const lp of LAKE_CLIFF_PILLARS) {
      const pil = new THREE.Group();
      const baseY = getTerrainHeight(lp.x, lp.z);
      pil.position.set(lp.x, baseY, lp.z);
      pil.rotation.y = lp.rotY;
      group.add(pil);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(lp.rx * 0.88, lp.rx * 0.72, lp.height + 3.0, 7),
        ribDarkMat
      );
      shaft.scale.set(1, 1, lp.rz / lp.rx);
      shaft.position.y = lp.height * 0.5 - 1.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pil.add(shaft);

      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(lp.rx * 1.08, lp.rx * 0.86, 2.8, 7),
        pillarCapMat
      );
      crown.scale.set(1, 1, lp.rz / lp.rx);
      crown.position.y = lp.height - 0.8;
      crown.castShadow = true;
      pil.add(crown);
    }

    this.scene.add(group);
    this.lakeForestGroup = group;
  }

  /** Sparkling turquoise-aqua tropical ocean & reef channel texture for Spire Coral Coast. */
  private createCoralCoastWaterTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#42bcb8';
    ctx.fillRect(0, 0, 256, 256);

    const rand = createSeededRandom(4917);
    // Soft seamless turquoise-aqua caustic blotches & deep azure reef currents
    for (let i = 0; i < 90; i++) {
      const cx = rand() * 256;
      const cy = rand() * 256;
      const rx = 14 + rand() * 28;
      const ry = 10 + rand() * 22;
      const roll = rand();
      const col =
        roll < 0.42
          ? 'rgba(205, 248, 245, 0.22)'
          : roll < 0.76
            ? 'rgba(38, 128, 206, 0.24)'
            : 'rgba(24, 162, 156, 0.22)';
      const drawSoftPatch = (ox: number, oy: number) => {
        ctx.save();
        ctx.translate(cx + ox, cy + oy);
        ctx.scale(1, ry / rx);
        const rg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        rg.addColorStop(0, col);
        rg.addColorStop(1, 'rgba(66, 188, 184, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawSoftPatch(0, 0);
      if (cx - rx < 0) drawSoftPatch(256, 0);
      if (cx + rx > 256) drawSoftPatch(-256, 0);
      if (cy - ry < 0) drawSoftPatch(0, 256);
      if (cy + ry > 256) drawSoftPatch(0, -256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    // ShapeGeometry UVs are in world meters — 0.03 = 1 soft turquoise caustic swell tile every ~33m
    tex.repeat.set(0.03, 0.03);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds extended-horizon landmarks for the Northeast Tropical Coral Archipelago Coastline (`coral_coast`):
   * 1) Endless sparkling turquoise ocean plane extending smoothly past the NE map boundary out to r = 2,600m!
   * 2) 7 Hazy Distant Horizon Volcanic Sea-Mountain Peaks floating on the open NE ocean beyond the boundary!
   * 3) Colossal ~42m Mossy Stone Waterfall Arch Cliff pouring a roaring white-water cascade straight through its center arch!
   * 4) 10 Mossy Coastal Sea-Stacks with overhanging magenta-plum mushroom coral shelves (Reference Image!)
   */
  private initCoralCoastFeatures(): void {
    const group = new THREE.Group();
    const oceanGroup = new THREE.Group();
    const rand = createSeededRandom(8823);

    // 1. Endless Sparkling Turquoise Tropical Ocean Plane extending far past the NE 3.0 km map edge (r = 290m -> 3,300m!)
    this.coralCoastWaterTex = this.createCoralCoastWaterTexture();
    const oceanShape = new THREE.Shape();
    const angMin = -1.33; // NNE headland (stays strictly east of UESC Sector 07 base apron!)
    const angMax = -0.24; // ENE headland (covers 100% of Coral Coast + estuary without sitting under inland desert canyon!)
    const innerR = 290;
    const outerR = WORLD_PLAYABLE_RADIUS + 1800; // Continues visually past the playable boundary all the way to the misty sea horizon!
    const arcSegs = 28;
    for (let i = 0; i <= arcSegs; i++) {
      const a = angMin + (i / arcSegs) * (angMax - angMin);
      const wx = Math.cos(a) * innerR;
      const wz = Math.sin(a) * innerR;
      if (i === 0) oceanShape.moveTo(wx, -wz);
      else oceanShape.lineTo(wx, -wz);
    }
    for (let i = arcSegs; i >= 0; i--) {
      const a = angMin + (i / arcSegs) * (angMax - angMin);
      const wx = Math.cos(a) * outerR;
      const wz = Math.sin(a) * outerR;
      oceanShape.lineTo(wx, -wz);
    }
    oceanShape.closePath();

    const oceanGeo = new THREE.ShapeGeometry(oceanShape, 1);
    oceanGeo.rotateX(-Math.PI * 0.5);
    const oceanMat = new THREE.MeshStandardMaterial({
      map: this.coralCoastWaterTex,
      normalMap: this.worldScaleWaterNormalTex,
      normalScale: new THREE.Vector2(0.46, 0.46),
      color: '#46c4be',
      emissive: '#17666b',
      emissiveIntensity: 0.28,
      roughness: 0.11,
      metalness: 0.36,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.y = CORAL_COAST_WATER_Y;
    oceanMesh.receiveShadow = true;
    oceanGroup.add(oceanMesh);

    // 2. 7 Hazy Distant Volcanic Sea-Mountain Peaks rising out of the endless NE ocean beyond the playable boundary!
    const horizonPeakMat = new THREE.MeshStandardMaterial({
      color: '#6e8c96',
      roughness: 0.92,
      metalness: 0.04,
    });
    const horizonPeaks: Array<{ ang: number; dist: number; r: number; h: number }> = [
      { ang: -1.16, dist: WORLD_PLAYABLE_RADIUS + 270, r: 95, h: 165 },
      { ang: -1.04, dist: WORLD_PLAYABLE_RADIUS + 370, r: 85, h: 140 },
      { ang: -0.92, dist: WORLD_PLAYABLE_RADIUS + 430, r: 105, h: 180 },
      { ang: -0.78, dist: WORLD_PLAYABLE_RADIUS + 510, r: 90, h: 135 },
      { ang: -0.62, dist: WORLD_PLAYABLE_RADIUS + 390, r: 110, h: 170 },
      { ang: -0.46, dist: WORLD_PLAYABLE_RADIUS + 310, r: 88, h: 145 },
      { ang: -0.32, dist: WORLD_PLAYABLE_RADIUS + 230, r: 96, h: 155 },
    ];
    for (const pk of horizonPeaks) {
      const px = Math.cos(pk.ang) * pk.dist;
      const pz = Math.sin(pk.ang) * pk.dist;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(pk.r, pk.h, 7), horizonPeakMat);
      peak.position.set(px, pk.h * 0.44 - 4, pz);
      peak.rotation.y = rand() * Math.PI;
      oceanGroup.add(peak);
    }
    this.scene.add(oceanGroup);
    this.coralOceanGroup = oceanGroup;

    // 3. Colossal 50m Mossy Stone Waterfall Arch Cliff (Hero Landmark — Reference Images 2 & 3!)
    const cliffStoneMat = new THREE.MeshStandardMaterial({ color: '#5b675f', roughness: 0.9, metalness: 0.04 });
    const cliffDarkMat = new THREE.MeshStandardMaterial({ color: '#424d47', roughness: 0.92, metalness: 0.05 });
    const mossCapMat = new THREE.MeshStandardMaterial({ color: '#58a347', roughness: 0.86 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#378a3d', roughness: 0.84 });
    const canopyBrightMat = new THREE.MeshStandardMaterial({ color: '#4da348', roughness: 0.82 });

    {
      const a = COAST_WATERFALL_ARCH;
      const archGroup = new THREE.Group();
      const baseY = Math.max(0, getTerrainHeight(a.x, a.z));
      archGroup.position.set(a.x, baseY, a.z);
      archGroup.rotation.y = a.rotY;
      group.add(archGroup);

      // Massive Twin Terraced Mossy Rock Pillars flanking the 50m waterfall opening
      for (const side of [-1, 1]) {
        const px = side * (a.archSpan * 0.52);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(14.2, a.archHeight + 5, 15.2), cliffStoneMat);
        pillar.position.set(px, a.archHeight * 0.5 - 2.5, 0);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        archGroup.add(pillar);

        // 5 Stepped grassy rock terrace shelves wrapping outward around each tower with tropical cliff trees!
        for (let s = 0; s < 5; s++) {
          const sy = 7 + s * 8.6;
          const shelfW = 17.5 - s * 1.3;
          const shelf = new THREE.Mesh(
            new THREE.BoxGeometry(shelfW, 2.8, 17.2 - s * 1.1),
            s % 2 === 0 ? cliffDarkMat : cliffStoneMat
          );
          shelf.position.set(px + side * (2.8 - s * 0.35), sy, s % 2 === 0 ? 1.6 : -1.1);
          shelf.castShadow = true;
          shelf.receiveShadow = true;
          archGroup.add(shelf);

          const grassTop = new THREE.Mesh(new THREE.BoxGeometry(shelfW * 0.96, 0.75, 16.4 - s * 1.1), mossCapMat);
          grassTop.position.set(px + side * (2.8 - s * 0.35), sy + 1.55, s % 2 === 0 ? 1.6 : -1.1);
          archGroup.add(grassTop);

          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(3.3, 1), s % 2 === 0 ? canopyMat : canopyBrightMat);
          puff.scale.set(1.45, 0.54, 1.32);
          puff.position.set(px + side * (4.8 - s * 0.3), sy + 3.8, 5.4);
          puff.castShadow = true;
          archGroup.add(puff);
        }
      }

      // Colossal Curved Mossy Stone Arch Span bridging across the top
      const bridgeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-a.archSpan * 0.56, a.archHeight - 3.8, 0),
        new THREE.Vector3(-a.archSpan * 0.22, a.archHeight + 0.9, 0),
        new THREE.Vector3(0, a.archHeight + 1.8, 0),
        new THREE.Vector3(a.archSpan * 0.22, a.archHeight + 0.9, 0),
        new THREE.Vector3(a.archSpan * 0.56, a.archHeight - 3.8, 0),
      ]);
      const archBeam = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 14, 4.1, 7, false), cliffStoneMat);
      archBeam.scale.set(1, 0.88, 1.38);
      archBeam.castShadow = true;
      archBeam.receiveShadow = true;
      archGroup.add(archBeam);

      const archMoss = new THREE.Mesh(new THREE.BoxGeometry(a.archSpan * 1.16, 1.5, 9.2), mossCapMat);
      archMoss.position.set(0, a.archHeight + 2.3, 0);
      archGroup.add(archMoss);

      // Iconic crowning sentinel rock peak rising above the Waterfall Arch crest (Reference Image 3 upper-left!)
      const crownSpire = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.6, 16.5, 7), cliffDarkMat);
      crownSpire.position.set(2.4, a.archHeight + 9.5, -1.8);
      crownSpire.castShadow = true;
      archGroup.add(crownSpire);
      const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.6, 1.1, 7), mossCapMat);
      crownCap.position.set(2.4, a.archHeight + 17.8, -1.8);
      archGroup.add(crownCap);

      // Graceful Slender Sweeping Stone Rib-Arch curving off the left cliff shoulder (Reference Images 2 & 3!)
      const sideArchCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-a.archSpan * 0.58, 34, 2),
        new THREE.Vector3(-a.archSpan * 1.18, 44, 6),
        new THREE.Vector3(-a.archSpan * 1.62, 26, 10),
        new THREE.Vector3(-a.archSpan * 1.82, 2, 12),
      ]);
      const sideArch = new THREE.Mesh(new THREE.TubeGeometry(sideArchCurve, 16, 1.15, 6, false), cliffDarkMat);
      sideArch.castShadow = true;
      archGroup.add(sideArch);

      // Roaring 48m Tall Parabolic Volumetric White-Water Waterfall plunging gracefully off the stone arch!
      const { coreMat: wfMat, veilMat: wfVeilMat, foamMat, mistTex } = this.getWaterfallMaterials();

      const mainTopY = a.archHeight - 0.6;
      const mainBotY = CORAL_COAST_WATER_Y - 0.15;
      const mainReach = 8.4;
      const wfMainCore = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          mainTopY,
          mainBotY,
          1.2,
          mainReach,
          a.waterfallWidth * 0.9,
          a.waterfallWidth * 1.32,
          1.75,
          901
        ),
        wfMat
      );
      archGroup.add(wfMainCore);

      const wfMainVeil = new THREE.Mesh(
        this.createParabolicCascadeGeometry(
          mainTopY - 0.2,
          mainBotY,
          1.7,
          mainReach + 0.7,
          a.waterfallWidth * 1.05,
          a.waterfallWidth * 1.5,
          2.35,
          907
        ),
        wfVeilMat
      );
      archGroup.add(wfMainVeil);

      // Secondary curved parabolic waterfall tumbling down the left flanking cliff ledge
      const sideReach = 5.4;
      const wfSideCore = new THREE.Mesh(
        this.createParabolicCascadeGeometry(23.5, mainBotY, 8.0, sideReach, 2.9, 4.4, 0.9, 919),
        wfMat
      );
      wfSideCore.position.x = -a.archSpan * 0.95;
      archGroup.add(wfSideCore);

      const wfSideVeil = new THREE.Mesh(
        this.createParabolicCascadeGeometry(23.3, mainBotY, 8.35, sideReach + 0.4, 3.4, 5.1, 1.25, 923),
        wfVeilMat
      );
      wfSideVeil.position.x = -a.archSpan * 0.95;
      archGroup.add(wfSideVeil);

      // Sculpted churning plunge pool impact foam billows + rising sea spray mist
      this.addOrganicFoamCluster(archGroup, 0, CORAL_COAST_WATER_Y + 0.22, 1.2 + mainReach, a.waterfallWidth * 1.45, 4.5, foamMat, 941);
      this.addOrganicFoamCluster(archGroup, -a.archSpan * 0.95, CORAL_COAST_WATER_Y + 0.16, 8.0 + sideReach, 4.8, 2.8, foamMat, 953);

      const archImpactX = a.x + Math.sin(a.rotY) * (1.2 + mainReach);
      const archImpactZ = a.z + Math.cos(a.rotY) * (1.2 + mainReach);
      this.registerWaterfallMistPlume(group, archImpactX, CORAL_COAST_WATER_Y + 1.4, archImpactZ, a.rotY, a.waterfallWidth * 1.1, 6, mistTex, 967, 1.4);
    }

    // 4. 10 Sculpted Coral-Free Mossy Coastal Sea-Stacks & Flared Anvil Spires (Reference Images 2 & 3!)
    for (const ss of COAST_SEA_STACKS) {
      const stack = new THREE.Group();
      const baseY = Math.min(0, getTerrainHeight(ss.x, ss.z));
      stack.position.set(ss.x, baseY, ss.z);
      stack.rotation.y = ss.rotY;
      group.add(stack);

      const isAnvil = ss.style === 'anvil';
      // Flared inverted-cone anvil rock silhouette (Image 3 right!) vs. rugged tapered coastal pillar
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(
          isAnvil ? ss.rx * 1.24 : ss.rx * 0.82,
          isAnvil ? ss.rx * 0.62 : ss.rx * 1.12,
          ss.height + 3.0,
          7
        ),
        isAnvil ? cliffDarkMat : cliffStoneMat
      );
      core.scale.set(1, 1, ss.rz / ss.rx);
      core.position.y = ss.height * 0.5 - 1.5;
      core.castShadow = true;
      core.receiveShadow = true;
      stack.add(core);

      // Cantilevered mid-height mossy rock terrace ledge wrapping the sea-stack flank (replaces alien coral!)
      const ledgeH = ss.height * (0.46 + rand() * 0.16);
      const ledge = new THREE.Mesh(
        new THREE.CylinderGeometry(ss.rx * 1.18, ss.rx * 0.82, 2.2, 7),
        cliffStoneMat
      );
      ledge.scale.set(1, 1, ss.rz / ss.rx);
      ledge.position.set(ss.rx * 0.24, ledgeH, 0);
      ledge.castShadow = true;
      stack.add(ledge);
      const ledgeMoss = new THREE.Mesh(
        new THREE.CylinderGeometry(ss.rx * 1.16, ss.rx * 1.12, 0.6, 7),
        mossCapMat
      );
      ledgeMoss.scale.set(1, 1, ss.rz / ss.rx);
      ledgeMoss.position.set(ss.rx * 0.24, ledgeH + 1.2, 0);
      stack.add(ledgeMoss);

      // Lush emerald mossy tabletop crown + multi-tree tropical canopy cluster perched atop the sea-stack!
      const topR = isAnvil ? ss.rx * 1.32 : ss.rx * 0.92;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(topR, topR * 0.9, 1.5, 7), mossCapMat);
      cap.scale.set(1, 1, ss.rz / ss.rx);
      cap.position.y = ss.height - 0.3;
      stack.add(cap);

      const treeCount = isAnvil ? 3 : 2;
      for (let t = 0; t < treeCount; t++) {
        const ang = (t / treeCount) * Math.PI * 2 + 0.5;
        const dist = treeCount > 1 ? topR * 0.38 : 0;
        const tx = Math.cos(ang) * dist;
        const tz = Math.sin(ang) * dist * (ss.rz / ss.rx);
        const trunkH = 2.6 + (t % 2) * 1.2;
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.44, trunkH, 5), cliffDarkMat);
        tr.position.set(tx, ss.height + trunkH * 0.5, tz);
        stack.add(tr);
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(ss.rx * (0.48 + (t % 2) * 0.1), 1),
          t % 2 === 0 ? canopyMat : canopyBrightMat
        );
        crown.scale.set(1.38, 0.52, 1.28);
        crown.position.set(tx, ss.height + trunkH + 0.7, tz);
        crown.castShadow = true;
        stack.add(crown);
      }
    }

    this.scene.add(group);
    this.coralCoastGroup = group;
  }

  /**
   * Builds the sculpted Spire Coast Rock-Spire Surround (`COAST_SPIRE_RIM_POLYGON`) wrapping the
   * North-West & South-East flanks of Coral Coast (Reference Images 1, 2 & 3!):
   * - 30 Towering Mossy-Capped Rock Spires (flared anvil sea-stacks, multi-tiered shelf monoliths, twin crags & mushroom bluffs)
   * - 3 Monumental Natural Coastal Stone Arches (including a roaring 44m NW Arch Waterfall!)
   * - 8 Sweeping Slender Curved Overhead Stone Rib-Arches looping gracefully across the skyline!
   * All static geometry is merged by material via `optimizeStaticGroup()` for ~5 draw calls at locked 60 FPS!
   */
  private initSpireCoastRimFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(9417);

    const spireStoneMat = new THREE.MeshStandardMaterial({ color: '#58645d', roughness: 0.9, metalness: 0.04 });
    const spireDarkMat = new THREE.MeshStandardMaterial({ color: '#3f4a44', roughness: 0.93, metalness: 0.05 });
    const spireLightMat = new THREE.MeshStandardMaterial({ color: '#6c776e', roughness: 0.88, metalness: 0.03 });
    const mossCapMat = new THREE.MeshStandardMaterial({ color: '#54a145', roughness: 0.85 });
    const canopyDeepMat = new THREE.MeshStandardMaterial({ color: '#2f7c37', roughness: 0.84 });
    const canopyBrightMat = new THREE.MeshStandardMaterial({ color: '#4ba346', roughness: 0.82 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d4137', roughness: 0.92 });

    // Helper: add a tropical flat-topped umbrella tree cluster atop a mossy spire crown or ledge
    const addCrownTrees = (parent: THREE.Group, topY: number, radiusX: number, radiusZ: number, count: number): void => {
      for (let t = 0; t < count; t++) {
        const ang = (t / Math.max(1, count)) * Math.PI * 2 + rand() * 0.8;
        const rFrac = count === 1 ? 0 : 0.25 + rand() * 0.42;
        const tx = Math.cos(ang) * radiusX * rFrac;
        const tz = Math.sin(ang) * radiusZ * rFrac;
        const trunkH = 3.2 + rand() * 2.8;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, trunkH, 5), trunkMat);
        trunk.position.set(tx, topY + trunkH * 0.5 - 0.2, tz);
        trunk.rotation.set((rand() - 0.5) * 0.12, 0, (rand() - 0.5) * 0.12);
        parent.add(trunk);

        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(2.8 + rand() * 1.6, 1),
          t % 2 === 0 ? canopyDeepMat : canopyBrightMat
        );
        crown.scale.set(1.48, 0.48, 1.36);
        crown.position.set(tx, topY + trunkH + 0.5, tz);
        crown.castShadow = true;
        parent.add(crown);
      }
    };

    // 1. 30 Sculpted Coastal Rock Spires across NW Arm & SE Wing
    for (const sp of SPIRE_COAST_PILLARS) {
      const spire = new THREE.Group();
      const baseY = getTerrainHeight(sp.x, sp.z);
      spire.position.set(sp.x, baseY, sp.z);
      spire.rotation.y = sp.rotY;
      group.add(spire);

      const zRatio = sp.rz / sp.rx;

      if (sp.style === 'anvil_stack') {
        // Iconic flared inverted-cone Spire Coast sea-stack (narrow eroded stem flaring into wide mossy flat tabletop!)
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 1.32, sp.rx * 0.58, sp.height + 4.0, 8),
          spireDarkMat
        );
        stem.scale.set(1, 1, zRatio);
        stem.position.y = sp.height * 0.5 - 2.0;
        stem.castShadow = true;
        stem.receiveShadow = true;
        spire.add(stem);

        // Wide flared rock rim slab & lush emerald tabletop
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 1.48, sp.rx * 1.05, 4.2, 8),
          spireStoneMat
        );
        rim.scale.set(1, 1, zRatio);
        rim.position.y = sp.height - 1.6;
        rim.castShadow = true;
        rim.receiveShadow = true;
        spire.add(rim);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 1.44, sp.rx * 1.38, 1.1, 8),
          mossCapMat
        );
        cap.scale.set(1, 1, zRatio);
        cap.position.y = sp.height + 0.7;
        spire.add(cap);

        addCrownTrees(spire, sp.height + 1.1, sp.rx * 1.15, sp.rz * 1.15, 4);
      } else if (sp.style === 'terraced_spire') {
        // Towering rugged coastal spire ringed with 4 cantilevered mossy rock shelves & cliff trees (Image 2 left!)
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 0.72, sp.rx * 1.14, sp.height + 5.0, 8),
          spireStoneMat
        );
        shaft.scale.set(1, 1, zRatio);
        shaft.position.y = sp.height * 0.5 - 2.5;
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        spire.add(shaft);

        const shelfCount = 4;
        for (let s = 0; s < shelfCount; s++) {
          const frac = 0.24 + (s / shelfCount) * 0.62;
          const sy = sp.height * frac;
          const ang = s * 1.68 + rand() * 0.5;
          const shelfR = sp.rx * (1.28 - s * 0.1);
          const offX = Math.cos(ang) * sp.rx * 0.36;
          const offZ = Math.sin(ang) * sp.rz * 0.36;

          const shelf = new THREE.Mesh(
            new THREE.CylinderGeometry(shelfR, shelfR * 0.72, 2.6, 7),
            s % 2 === 0 ? spireDarkMat : spireLightMat
          );
          shelf.scale.set(1, 1, zRatio);
          shelf.position.set(offX, sy, offZ);
          shelf.castShadow = true;
          shelf.receiveShadow = true;
          spire.add(shelf);

          const sMoss = new THREE.Mesh(
            new THREE.CylinderGeometry(shelfR * 0.96, shelfR * 0.92, 0.65, 7),
            mossCapMat
          );
          sMoss.scale.set(1, 1, zRatio);
          sMoss.position.set(offX, sy + 1.45, offZ);
          spire.add(sMoss);

          // Miniature lush canopy puff sprouting right off the cantilevered shelf!
          const puff = new THREE.Mesh(
            new THREE.DodecahedronGeometry(2.6, 1),
            s % 2 === 0 ? canopyDeepMat : canopyBrightMat
          );
          puff.scale.set(1.4, 0.5, 1.3);
          puff.position.set(offX + Math.cos(ang) * shelfR * 0.42, sy + 2.9, offZ + Math.sin(ang) * shelfR * 0.42);
          puff.castShadow = true;
          spire.add(puff);
        }

        const topCap = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 0.84, sp.rx * 0.76, 1.3, 8),
          mossCapMat
        );
        topCap.scale.set(1, 1, zRatio);
        topCap.position.y = sp.height + 0.3;
        spire.add(topCap);
        addCrownTrees(spire, sp.height + 0.8, sp.rx * 0.65, sp.rz * 0.65, 3);
      } else if (sp.style === 'twin_crag') {
        // Dramatic paired towering spire needles with a narrow cleft between them & emerald crowns!
        for (const side of [-1, 1]) {
          const h = side === -1 ? sp.height : sp.height * 0.76;
          const r = side === -1 ? sp.rx * 0.72 : sp.rx * 0.58;
          const ox = side * sp.rx * 0.42;
          const oz = side * sp.rz * 0.16;
          const needle = new THREE.Mesh(
            new THREE.CylinderGeometry(r * 0.86, r * 1.12, h + 5.0, 7),
            side === -1 ? spireStoneMat : spireDarkMat
          );
          needle.position.set(ox, h * 0.5 - 2.5, oz);
          needle.castShadow = true;
          needle.receiveShadow = true;
          spire.add(needle);

          const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.86, 1.2, 7), mossCapMat);
          cap.position.set(ox, h + 0.3, oz);
          spire.add(cap);

          const puff = new THREE.Mesh(
            new THREE.DodecahedronGeometry(r * 0.78, 1),
            side === -1 ? canopyDeepMat : canopyBrightMat
          );
          puff.scale.set(1.35, 0.54, 1.25);
          puff.position.set(ox, h + 2.6, oz);
          puff.castShadow = true;
          spire.add(puff);
        }
      } else {
        // 'mushroom_bluff': wide layered coastal bluff mesa with overhanging horizontal stone ledges & dense jungle top!
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 0.92, sp.rx * 1.18, sp.height * 0.62 + 4.0, 8),
          spireDarkMat
        );
        base.scale.set(1, 1, zRatio);
        base.position.y = sp.height * 0.31 - 2.0;
        base.castShadow = true;
        base.receiveShadow = true;
        spire.add(base);

        const mid = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 1.28, sp.rx * 0.88, sp.height * 0.44, 8),
          spireStoneMat
        );
        mid.scale.set(1, 1, zRatio);
        mid.position.y = sp.height * 0.78;
        mid.castShadow = true;
        mid.receiveShadow = true;
        spire.add(mid);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(sp.rx * 1.26, sp.rx * 1.22, 1.3, 8),
          mossCapMat
        );
        cap.scale.set(1, 1, zRatio);
        cap.position.y = sp.height + 0.3;
        spire.add(cap);

        addCrownTrees(spire, sp.height + 0.8, sp.rx * 1.05, sp.rz * 1.05, 4);
      }
    }

    // 2. 3 Monumental Natural Mossy Coastal Stone Arches (NW Waterfall Arch + SE Coastal Sea-Arch + East Arch!)
    const { coreMat: wfMat, veilMat: wfVeilMat, foamMat, mistTex } = this.getWaterfallMaterials();

    for (const sa of SPIRE_COAST_ARCHES) {
      const arch = new THREE.Group();
      const baseY = getTerrainHeight(sa.x, sa.z);
      arch.position.set(sa.x, baseY, sa.z);
      arch.rotation.y = sa.rotY;
      group.add(arch);

      for (const side of [-1, 1]) {
        const px = side * (sa.archSpan * 0.52);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(12.2, sa.archHeight + 6, 13.0), spireStoneMat);
        pillar.position.set(px, sa.archHeight * 0.5 - 3, 0);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        arch.add(pillar);

        for (let s = 0; s < 3; s++) {
          const sy = 8 + s * 9.5;
          const shelf = new THREE.Mesh(
            new THREE.BoxGeometry(14.6 - s * 1.2, 2.5, 14.4 - s * 1.0),
            s % 2 === 0 ? spireDarkMat : spireLightMat
          );
          shelf.position.set(px + side * 2.1, sy, s % 2 === 0 ? 1.2 : -1.0);
          shelf.castShadow = true;
          arch.add(shelf);
          const sMoss = new THREE.Mesh(new THREE.BoxGeometry(14.0 - s * 1.2, 0.7, 13.8 - s * 1.0), mossCapMat);
          sMoss.position.set(px + side * 2.1, sy + 1.45, s % 2 === 0 ? 1.2 : -1.0);
          arch.add(sMoss);
        }
      }

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-sa.archSpan * 0.56, sa.archHeight - 3.5, 0),
        new THREE.Vector3(-sa.archSpan * 0.22, sa.archHeight + 0.8, 0),
        new THREE.Vector3(0, sa.archHeight + 1.6, 0),
        new THREE.Vector3(sa.archSpan * 0.22, sa.archHeight + 0.8, 0),
        new THREE.Vector3(sa.archSpan * 0.56, sa.archHeight - 3.5, 0),
      ]);
      const span = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 3.6, 7, false), spireStoneMat);
      span.scale.set(1, 0.85, 1.32);
      span.castShadow = true;
      span.receiveShadow = true;
      arch.add(span);

      const topMoss = new THREE.Mesh(new THREE.BoxGeometry(sa.archSpan * 1.15, 1.4, 8.2), mossCapMat);
      topMoss.position.set(0, sa.archHeight + 2.0, 0);
      arch.add(topMoss);
      addCrownTrees(arch, sa.archHeight + 2.5, sa.archSpan * 0.42, 3.2, 3);

      if (sa.hasWaterfall) {
        const w = sa.waterfallWidth ?? 8.8;
        const reach = 7.4;
        const wfCore = new THREE.Mesh(
          this.createParabolicCascadeGeometry(sa.archHeight - 0.6, 0.2, 1.1, reach, w * 0.9, w * 1.32, 1.55, 1103),
          wfMat
        );
        arch.add(wfCore);

        const wfVeil = new THREE.Mesh(
          this.createParabolicCascadeGeometry(sa.archHeight - 0.8, 0.2, 1.55, reach + 0.6, w * 1.06, w * 1.5, 2.1, 1117),
          wfVeilMat
        );
        arch.add(wfVeil);

        this.addOrganicFoamCluster(arch, 0, 0.45, 1.1 + reach, w * 1.4, 4.0, foamMat, 1129);
        const saImpactX = sa.x + Math.sin(sa.rotY) * (1.1 + reach);
        const saImpactZ = sa.z + Math.cos(sa.rotY) * (1.1 + reach);
        this.registerWaterfallMistPlume(group, saImpactX, baseY + 1.4, saImpactZ, sa.rotY, w, 5, mistTex, 1151, 1.3);
      }
    }

    // 3. 8 Graceful Sweeping Slender Overhead Stone Rib-Arches (Reference Images 2 & 3 iconic skyline!)
    for (const rib of SPIRE_COAST_RIBS) {
      const y1 = getTerrainHeight(rib.x1, rib.z1) + 4.0;
      const y2 = getTerrainHeight(rib.x2, rib.z2) + 4.0;
      const mx = (rib.x1 + rib.x2) * 0.5;
      const mz = (rib.z1 + rib.z2) * 0.5;
      const q1x = rib.x1 + (rib.x2 - rib.x1) * 0.25;
      const q1z = rib.z1 + (rib.z2 - rib.z1) * 0.25;
      const q2x = rib.x1 + (rib.x2 - rib.x1) * 0.75;
      const q2z = rib.z1 + (rib.z2 - rib.z1) * 0.75;
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rib.x1, y1, rib.z1),
        new THREE.Vector3(q1x, rib.peakY * 0.84, q1z),
        new THREE.Vector3(mx, rib.peakY, mz),
        new THREE.Vector3(q2x, rib.peakY * 0.84, q2z),
        new THREE.Vector3(rib.x2, y2, rib.z2),
      ]);
      const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 18, rib.radius, 6, false), spireDarkMat);
      ribMesh.castShadow = true;
      group.add(ribMesh);
    }

    this.scene.add(group);
    this.spireCoastRimGroup = group;
  }

  /**
   * Builds fractured grey limestone cliff crags & wind-carved coastal dune boulders for the
   * Inland-NE Sunlit Dune Forest (`dune_forest`, Reference Image!):
   * - `cliff_crag`: blocky stratified grey limestone outcrops rising out of braided sandy washes with sage grass & emerald/apricot foliage crowns.
   * - `dune_rock`: lower weathered limestone slabs half-buried in coastal wind-swept sand dunes.
   */
  private initDuneForestFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(7391);

    const cragRockMat = new THREE.MeshStandardMaterial({ color: '#6b6e66', roughness: 0.92, metalness: 0.04 });
    const cragDarkMat = new THREE.MeshStandardMaterial({ color: '#4c4f48', roughness: 0.95, metalness: 0.05 });
    const sageCapMat = new THREE.MeshStandardMaterial({ color: '#78ad5b', roughness: 0.88 });
    const emeraldBushMat = new THREE.MeshStandardMaterial({ color: '#3f7634', roughness: 0.84 });
    const apricotBushMat = new THREE.MeshStandardMaterial({ color: '#e89958', roughness: 0.82 });

    for (const oc of DUNE_FOREST_OUTCROPS) {
      const crag = new THREE.Group();
      const baseY = getTerrainHeight(oc.x, oc.z);
      crag.position.set(oc.x, baseY, oc.z);
      crag.rotation.y = oc.rotY;
      group.add(crag);

      const w = oc.rx * 2;
      const d = oc.rz * 2;
      const h = oc.height;

      // Primary fractured limestone block core sunk 2.5m into hillside/dune so zero gaps show on slopes
      const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h + 2.5, d * 0.92), cragRockMat);
      core.position.y = h * 0.5 - 1.25;
      core.castShadow = true;
      core.receiveShadow = true;
      crag.add(core);

      if (oc.kind === 'cliff_crag') {
        // Horizontal sedimentary strata ledges & jutting fractured rock buttresses (Reference Image square crag!)
        const tiers = 3;
        for (let t = 0; t < tiers; t++) {
          const ty = h * (0.22 + t * 0.28);
          const ox = (rand() - 0.5) * w * 0.24;
          const oz = (rand() - 0.5) * d * 0.24;
          const shelf = new THREE.Mesh(
            new THREE.BoxGeometry(w * (1.06 - t * 0.06), h * 0.26, d * (1.04 - t * 0.05)),
            t % 2 === 0 ? cragDarkMat : cragRockMat
          );
          shelf.position.set(ox, ty, oz);
          shelf.rotation.y = (rand() - 0.5) * 0.14;
          shelf.castShadow = true;
          shelf.receiveShadow = true;
          crag.add(shelf);
        }

        // Bright sage-green grass tabletop cap crowning the crag
        const grassCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.9, d * 0.96), sageCapMat);
        grassCap.position.y = h + 0.2;
        grassCap.receiveShadow = true;
        crag.add(grassCap);

        // 2-3 lush emerald & apricot-orange flat canopy shrubs perched on the crag summit & shoulder
        const bushCount = 3;
        for (let b = 0; b < bushCount; b++) {
          const useApricot = b === 0 && rand() < 0.48;
          const bRad = Math.min(oc.rx, oc.rz) * (0.34 + rand() * 0.18);
          const bush = new THREE.Mesh(
            new THREE.DodecahedronGeometry(bRad, 1),
            useApricot ? apricotBushMat : emeraldBushMat
          );
          bush.scale.set(1.35, 0.52, 1.25);
          bush.position.set(
            (rand() - 0.5) * w * 0.55,
            h + 0.95 + (useApricot ? 0.65 : 0.15),
            (rand() - 0.5) * d * 0.55
          );
          bush.castShadow = true;
          crag.add(bush);
        }
      } else {
        // Low wind-sculpted weathered limestone dune rock half-buried in coastal sand
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, h * 0.55, d * 0.85), cragDarkMat);
        slab.position.set(w * 0.12, h * 0.28, -d * 0.08);
        slab.rotation.z = -0.14;
        slab.castShadow = true;
        slab.receiveShadow = true;
        crag.add(slab);

        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.min(oc.rx, oc.rz) * 0.36, 1), emeraldBushMat);
        tuft.scale.set(1.25, 0.55, 1.15);
        tuft.position.set(-w * 0.18, h + 0.25, d * 0.12);
        crag.add(tuft);
      }
    }

    this.scene.add(group);
    this.duneForestGroup = group;
  }

  /**
   * Builds extended-horizon landmarks for the Northwest Terracotta Dune Desert (`dune_desert`, Reference Image!):
   * 1) 5 Colossal Tiered Terracotta Sandstone Mesas along the outer NW rim crowned with 9 soaring curved stone arch-ribs!
   * 2) 14 Chunky Fractured Terracotta Sandstone Boulder Crags & Wide Flat Cracked Bedrock Slabs emerging from the sand!
   */
  private initDuneDesertFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(6143);

    const sandstoneMainMat = new THREE.MeshStandardMaterial({ color: '#a85936', roughness: 0.9, metalness: 0.03, flatShading: true });
    const sandstoneDarkMat = new THREE.MeshStandardMaterial({ color: '#783c24', roughness: 0.94, metalness: 0.04, flatShading: true });
    const sandstoneWarmMat = new THREE.MeshStandardMaterial({ color: '#cc784c', roughness: 0.88, metalness: 0.02, flatShading: true });
    const archStoneMat = new THREE.MeshStandardMaterial({ color: '#8f4d35', roughness: 0.92, metalness: 0.04 });

    // 1. 5 Colossal Tiered Sandstone Mesas crowned with dramatic soaring curved thin stone arch-ribs (Reference Image skyline!)
    for (const dm of DESERT_MESA_ARCHES) {
      const mesa = new THREE.Group();
      const baseY = getTerrainHeight(dm.x, dm.z);
      mesa.position.set(dm.x, baseY, dm.z);
      mesa.rotation.y = dm.rotY;
      group.add(mesa);

      // 4 stepped terraced craggy polygonal terracotta sandstone tiers tapering skyward
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const frac = 1 - t * 0.18;
        const tierH = dm.height * (0.32 - t * 0.03);
        const ty = t * (dm.height * 0.24) + tierH * 0.5 - 3.5;
        const slab = new THREE.Mesh(
          new THREE.CylinderGeometry(dm.rx * frac * 0.92, dm.rx * frac * 1.08, tierH + 4.0, 7),
          t % 2 === 0 ? sandstoneMainMat : sandstoneDarkMat
        );
        slab.scale.set(1, 1, dm.rz / dm.rx);
        slab.position.set((rand() - 0.5) * 3.5, ty, (rand() - 0.5) * 3.0);
        slab.rotation.y = (rand() - 0.5) * 0.4;
        slab.castShadow = true;
        slab.receiveShadow = true;
        mesa.add(slab);
      }

      // Colossal graceful curved thin stone arch-ribs soaring high above each sandstone mesa!
      for (let a = 0; a < dm.archCount; a++) {
        const span = dm.rx * (2.6 + a * 0.9);
        const peakY = dm.height + 24 + a * 14 + rand() * 8;
        const yawA = a * 0.72 - 0.35;
        const c = Math.cos(yawA);
        const s = Math.sin(yawA);
        const pt = (lx: number, ly: number, lz: number) =>
          new THREE.Vector3(lx * c - lz * s, ly, lx * s + lz * c);

        const curve = new THREE.CatmullRomCurve3([
          pt(-span * 0.52, -4, 0),
          pt(-span * 0.38, peakY * 0.68, 4),
          pt(0, peakY, 0),
          pt(span * 0.38, peakY * 0.68, -4),
          pt(span * 0.52, -4, 0),
        ]);
        const archMesh = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 22, 1.55 - a * 0.22, 7, false),
          archStoneMat
        );
        archMesh.castShadow = true;
        mesa.add(archMesh);
      }
    }

    // 2. 14 Sculpted Faceted Terracotta Sandstone Boulder Crags & Cracked Bedrock Slabs (Reference Image foreground!)
    for (const dr of DESERT_ROCK_OUTCROPS) {
      const rock = new THREE.Group();
      const baseY = getTerrainHeight(dr.x, dr.z);
      rock.position.set(dr.x, baseY, dr.z);
      rock.rotation.y = dr.rotY;
      group.add(rock);

      const h = dr.height;

      if (dr.kind === 'sandstone_crag') {
        // Organic polygonal flat-topped cracked sandstone bedrock apron underneath the boulder crag
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(dr.rx * 1.25, dr.rx * 1.42, 2.0, 7), sandstoneWarmMat);
        plinth.scale.set(1, 1, dr.rz / dr.rx);
        plinth.position.y = -0.35;
        plinth.receiveShadow = true;
        rock.add(plinth);

        // Sculpted jagged fractured sandstone boulder core (flat-shaded dodecahedron -> natural rocky facets!)
        const core = new THREE.Mesh(new THREE.DodecahedronGeometry(dr.rx * 0.92, 0), sandstoneMainMat);
        core.scale.set(1.0, (h * 0.72) / (dr.rx * 0.92), dr.rz / dr.rx);
        core.position.y = h * 0.42;
        core.rotation.set(0.18, rand() * Math.PI, -0.12);
        core.castShadow = true;
        core.receiveShadow = true;
        rock.add(core);

        // 4 interlocking fissured vertical rock shoulders & split boulder chunks around the core
        for (let f = 0; f < 4; f++) {
          const ang = (f / 4) * Math.PI * 2 + rand() * 0.5;
          const rad = dr.rx * (0.45 + rand() * 0.26);
          const chunkH = h * (0.48 + rand() * 0.36);
          const chunk = new THREE.Mesh(
            new THREE.DodecahedronGeometry(rad, 0),
            f % 2 === 0 ? sandstoneDarkMat : sandstoneWarmMat
          );
          chunk.scale.set(1.05, chunkH / Math.max(1.2, rad * 1.4), 0.92);
          chunk.position.set(
            Math.cos(ang) * dr.rx * 0.44,
            chunkH * 0.36,
            Math.sin(ang) * dr.rz * 0.44
          );
          chunk.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
          chunk.castShadow = true;
          chunk.receiveShadow = true;
          rock.add(chunk);
        }
      } else {
        // Wide low flat eroded cracked polygonal desert bedrock shelf partially buried in orange sand
        const mainSlab = new THREE.Mesh(new THREE.CylinderGeometry(dr.rx * 0.96, dr.rx * 1.12, h + 1.4, 7), sandstoneWarmMat);
        mainSlab.scale.set(1, 1, dr.rz / dr.rx);
        mainSlab.position.y = h * 0.5 - 0.7;
        mainSlab.receiveShadow = true;
        rock.add(mainSlab);

        const stepSlab = new THREE.Mesh(new THREE.CylinderGeometry(dr.rx * 0.62, dr.rx * 0.76, h * 0.75, 6), sandstoneMainMat);
        stepSlab.scale.set(1, 1, dr.rz / dr.rx);
        stepSlab.position.set(dr.rx * 0.22, h * 0.78, -dr.rz * 0.16);
        stepSlab.rotation.y = 0.45;
        stepSlab.receiveShadow = true;
        rock.add(stepSlab);
      }
    }

    // 3. Guaranteed foreground hero clusters of Banded Violet-Gold Trumpet Palms & Perforated White Pods (center-relative!)
    const heroTrumpets: Array<[number, number, number, number]> = [
      [DUNE_DESERT_CENTER_X + 119, DUNE_DESERT_CENTER_Z + 102, 3.8, 1.05],
      [DUNE_DESERT_CENTER_X + 123, DUNE_DESERT_CENTER_Z + 98, 4.6, 1.15],
      [DUNE_DESERT_CENTER_X + 109, DUNE_DESERT_CENTER_Z + 91, 3.4, 0.92],
      [DUNE_DESERT_CENTER_X + 104, DUNE_DESERT_CENTER_Z + 83, 4.1, 0.98],
    ];
    for (const [tx, tz, th, ts] of heroTrumpets) {
      const ty = getTerrainHeight(tx, tz);
      const stem = new THREE.Mesh(this.desertTrumpetStemGeo, this.desertTrumpetStemMat);
      stem.position.set(tx, ty - 0.08, tz);
      stem.scale.set(ts, th, ts);
      stem.castShadow = true;
      group.add(stem);

      const cones = new THREE.Mesh(this.desertTrumpetConeGeo, this.desertTrumpetConeMat);
      cones.position.set(tx, ty + th - 0.14, tz);
      cones.scale.setScalar(ts);
      cones.castShadow = true;
      group.add(cones);

      const blooms = new THREE.Mesh(this.desertTrumpetBloomGeo, this.desertTrumpetBloomMat);
      blooms.position.set(tx, ty + th - 0.14, tz);
      blooms.scale.setScalar(ts);
      blooms.castShadow = true;
      group.add(blooms);
    }

    const heroPods: Array<[number, number, number]> = [
      [DUNE_DESERT_CENTER_X + 116, DUNE_DESERT_CENTER_Z + 105, 0.92],
      [DUNE_DESERT_CENTER_X + 113, DUNE_DESERT_CENTER_Z + 101, 0.78],
      [DUNE_DESERT_CENTER_X + 119, DUNE_DESERT_CENTER_Z + 106, 0.65],
      [DUNE_DESERT_CENTER_X + 110, DUNE_DESERT_CENTER_Z + 98, 0.85],
    ];
    for (const [px, pz, ps] of heroPods) {
      const py = getTerrainHeight(px, pz);
      const pod = new THREE.Mesh(this.desertPodGeo, this.desertPodMat);
      pod.position.set(px, py + ps * 0.42, pz);
      pod.scale.setScalar(ps);
      pod.rotation.set(0.25, px * 0.4, 0.18);
      pod.castShadow = true;
      pod.receiveShadow = true;
      group.add(pod);
    }

    this.scene.add(group);
    this.duneDesertGroup = group;
  }

  /** Animated cool sky-reflecting cerulean-slate desert stream texture for SE Rocky Desert. */
  private createRockyRiverTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#48769e';
    ctx.fillRect(0, 0, 128, 256);

    const rand = createSeededRandom(3197);
    for (let i = 0; i < 90; i++) {
      const x = rand() * 128;
      const y = rand() * 256;
      const w = 6 + rand() * 14;
      const h = 24 + rand() * 44;
      ctx.fillStyle = rand() < 0.55 ? 'rgba(176, 218, 245, 0.28)' : 'rgba(34, 62, 92, 0.25)';
      ctx.fillRect(x, y, w, h);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds extended-horizon landmarks for the Southeast Pale-Sand Rocky Desert (`rocky_desert`, Reference Image!):
   * 1) 3 Smaller Animated Winding Cerulean Desert Streams ribbon meshes (`ROCKY_DESERT_RIVERS`, y = 1.15m)!
   * 2) 16 Sculpted Weathered Blue-Grey Fractured Rock Ledges, Angular Stream-Bank Boulders & Desert Buttes!
   * 3) Guaranteed foreground framing cluster of tall electric-cobalt spiky palms, striped pink-cyan totems & crimson rosettes right beside the center stream!
   */
  private initRockyDesertFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(9421);

    // 1. 3 Animated Winding Cerulean-Slate Desert Streams
    this.rockyRiverTex = this.createRockyRiverTexture();
    const riverMat = new THREE.MeshStandardMaterial({
      map: this.rockyRiverTex,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.38, 0.38),
      color: '#5a8eb8',
      emissive: '#1c4266',
      emissiveIntensity: 0.24,
      roughness: 0.11,
      metalness: 0.38,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    for (let rIdx = 0; rIdx < ROCKY_DESERT_RIVERS.length; rIdx++) {
      const rev = ROCKY_DESERT_RIVERS[rIdx];
      const pts3 = rev.points.map(([x, z]) => new THREE.Vector3(x, getRockyRiverWaterYAt(z), z));
      const curve = new THREE.CatmullRomCurve3(pts3);
      const segs = Math.max(64, Math.round(curve.getLength() / 6.5));
      const verts: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const sampled = curve.getPoints(segs);
      let arcLen = 0;

      for (let i = 0; i <= segs; i++) {
        const p = sampled[i];
        if (i > 0) {
          arcLen += p.distanceTo(sampled[i - 1]);
        }
        const prev = sampled[Math.max(0, i - 1)];
        const next = sampled[Math.min(segs, i + 1)];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const tLen = Math.hypot(tx, tz) || 1;
        const nx = -tz / tLen;
        const nz = tx / tLen;
        const hw = getRockyRiverHalfWidthAt(rev.halfWidth, p.x, p.z, rIdx) + 1.6;
        let wy = getRockyRiverWaterYAt(p.z);
        if (rIdx === 1 && p.z < -445) {
          const tipT = Math.max(0, Math.min(1, (-p.z - 445) / 43));
          wy -= tipT * tipT * (3 - 2 * tipT) * 0.035;
        }

        verts.push(p.x - nx * hw, wy, p.z - nz * hw);
        verts.push(p.x + nx * hw, wy, p.z + nz * hw);
        const vCoord = arcLen / 26.0;
        uvs.push(0, vCoord, 1, vCoord);

        if (i < segs) {
          const base = i * 2;
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const riverMesh = new THREE.Mesh(geo, riverMat);
      riverMesh.receiveShadow = true;
      group.add(riverMesh);
    }

    // 2. 16 Cool Weathered Blue-Grey Fractured Rock Ledges, Angular Stream-Bank Boulders & Stepped Desert Buttes
    const stoneLightMat = new THREE.MeshStandardMaterial({ color: '#8f97a0', roughness: 0.88, metalness: 0.04, flatShading: true });
    const stoneMidMat = new THREE.MeshStandardMaterial({ color: '#6b727c', roughness: 0.92, metalness: 0.05, flatShading: true });
    const stoneDarkMat = new THREE.MeshStandardMaterial({ color: '#4d525c', roughness: 0.94, metalness: 0.05, flatShading: true });
    const paleSandCapMat = new THREE.MeshStandardMaterial({ color: '#ead5ca', roughness: 0.92 });

    for (const rdo of ROCKY_DESERT_OUTCROPS) {
      const rock = new THREE.Group();
      const baseY = getTerrainHeight(rdo.x, rdo.z);
      rock.position.set(rdo.x, baseY, rdo.z);
      rock.rotation.y = rdo.rotY;
      group.add(rock);

      if (rdo.kind === 'river_boulder') {
        // Angular weathered pale-grey granite stream-bank boulder (Reference Image foreground center!)
        const bld = new THREE.Mesh(new THREE.DodecahedronGeometry(rdo.rx, 0), stoneLightMat);
        bld.scale.set(1.0, rdo.height / (rdo.rx * 1.45), rdo.rz / rdo.rx);
        bld.position.y = rdo.height * 0.36;
        bld.rotation.set(0.24, rand() * Math.PI, -0.18);
        bld.castShadow = true;
        bld.receiveShadow = true;
        rock.add(bld);
      } else if (rdo.kind === 'rock_ledge') {
        // Low horizontal fractured slate-grey riverside rock shelf dusted with pale sand on top (Reference Image right bank!)
        const baseLedge = new THREE.Mesh(
          new THREE.CylinderGeometry(rdo.rx * 0.94, rdo.rx * 1.08, rdo.height + 1.4, 7),
          stoneMidMat
        );
        baseLedge.scale.set(1, 1, rdo.rz / rdo.rx);
        baseLedge.position.y = rdo.height * 0.5 - 0.7;
        baseLedge.castShadow = true;
        baseLedge.receiveShadow = true;
        rock.add(baseLedge);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(rdo.rx * 0.88, rdo.rx * 0.92, 0.38, 7),
          paleSandCapMat
        );
        cap.scale.set(1, 1, rdo.rz / rdo.rx);
        cap.position.y = rdo.height + 0.08;
        cap.receiveShadow = true;
        rock.add(cap);

        // 2 secondary fractured angular grey rock outcrops flanking the ledge
        for (let k = 0; k < 2; k++) {
          const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(rdo.rx * 0.38, 0), stoneDarkMat);
          chunk.scale.set(1.1, 0.65, 0.9);
          chunk.position.set((k === 0 ? -0.45 : 0.42) * rdo.rx, rdo.height * 0.45, (k === 0 ? 0.3 : -0.28) * rdo.rz);
          chunk.castShadow = true;
          rock.add(chunk);
        }
      } else {
        // Sculpted terraced weathered blue-grey & rose-blush desert mesa/butte on the outer SE horizon
        for (let t = 0; t < 3; t++) {
          const frac = 1 - t * 0.22;
          const th = rdo.height * (0.42 - t * 0.05);
          const tier = new THREE.Mesh(
            new THREE.CylinderGeometry(rdo.rx * frac * 0.88, rdo.rx * frac * 1.06, th + 3.0, 7),
            t % 2 === 0 ? stoneMidMat : stoneDarkMat
          );
          tier.scale.set(1, 1, rdo.rz / rdo.rx);
          tier.position.set((rand() - 0.5) * 2.5, t * (rdo.height * 0.28) + th * 0.5 - 2.0, (rand() - 0.5) * 2.2);
          tier.castShadow = true;
          tier.receiveShadow = true;
          rock.add(tier);
        }
      }
    }

    // 3. Hero foreground alien vegetation cluster framing the center stream overlook (center-relative!)
    const heroPalms: Array<[number, number, number, number]> = [
      [ROCKY_DESERT_CENTER_X - 95, ROCKY_DESERT_CENTER_Z - 21, 8.8, 1.38],
      [ROCKY_DESERT_CENTER_X - 99, ROCKY_DESERT_CENTER_Z - 39, 6.8, 1.12],
      [ROCKY_DESERT_CENTER_X - 81, ROCKY_DESERT_CENTER_Z - 40, 7.6, 1.2],
      [ROCKY_DESERT_CENTER_X - 70, ROCKY_DESERT_CENTER_Z - 44, 8.2, 1.25],
      [ROCKY_DESERT_CENTER_X - 93, ROCKY_DESERT_CENTER_Z - 36, 2.3, 0.68],
    ];
    for (const [px, pz, ph, ps] of heroPalms) {
      const py = getTerrainHeight(px, pz);
      const trunk = new THREE.Mesh(this.bluePalmTrunkGeo, this.bluePalmTrunkMat);
      trunk.position.set(px, py - 0.1, pz);
      trunk.scale.set(ps * 0.92, ph, ps * 0.92);
      trunk.castShadow = true;
      group.add(trunk);

      const crown = new THREE.Mesh(this.bluePalmCrownGeo, this.bluePalmCrownMat);
      crown.position.set(px, py + ph - 0.15, pz);
      crown.scale.setScalar(ps);
      crown.castShadow = true;
      group.add(crown);
    }

    const heroTotems: Array<[number, number, number]> = [
      [ROCKY_DESERT_CENTER_X - 104, ROCKY_DESERT_CENTER_Z - 39, 2.6],
      [ROCKY_DESERT_CENTER_X - 102, ROCKY_DESERT_CENTER_Z - 36, 2.1],
      [ROCKY_DESERT_CENTER_X - 89, ROCKY_DESERT_CENTER_Z - 19, 2.4],
    ];
    for (const [tx, tz, th] of heroTotems) {
      const ty = getTerrainHeight(tx, tz);
      const tot = new THREE.Mesh(this.rockyTotemGeo, this.rockyTotemMat);
      tot.position.set(tx, ty - 0.06, tz);
      tot.scale.set(1.05, th, 1.05);
      tot.castShadow = true;
      group.add(tot);
    }

    const heroRosMat = new THREE.MeshStandardMaterial({ color: '#c42b56', emissive: '#38091b', emissiveIntensity: 0.22, roughness: 0.68 });
    const heroRosettes: Array<[number, number, number]> = [
      [ROCKY_DESERT_CENTER_X - 100, ROCKY_DESERT_CENTER_Z - 37, 1.25],
      [ROCKY_DESERT_CENTER_X - 97, ROCKY_DESERT_CENTER_Z - 35, 1.05],
      [ROCKY_DESERT_CENTER_X - 94, ROCKY_DESERT_CENTER_Z - 22, 1.35],
      [ROCKY_DESERT_CENTER_X - 90, ROCKY_DESERT_CENTER_Z - 24, 1.15],
      [ROCKY_DESERT_CENTER_X - 103, ROCKY_DESERT_CENTER_Z - 38, 0.95],
    ];
    for (const [rx, rz, rs] of heroRosettes) {
      const ry = getTerrainHeight(rx, rz);
      const ros = new THREE.Mesh(this.rockyRosetteGeo, heroRosMat);
      ros.position.set(rx, ry - 0.05, rz);
      ros.scale.setScalar(rs);
      ros.rotation.y = rx * 0.7;
      ros.castShadow = true;
      group.add(ros);
    }

    this.scene.add(group);
    this.rockyDesertGroup = group;
  }

  /**
   * Builds extended-horizon landmarks for the NNW Crimson Fungal Ravine (`fungal_mycelium`):
   * 1) 18 Wet Glossy Dark Obsidian Basalt Monoliths & Crimson-Capped Ravine Crags (Image 3 centerpiece!)
   * 2) 18 Monumental 16–24m Multi-Stalk White-and-Crimson Fungal Spire Cathedral Groves draped in
   *    lacy chalk-white mycelium root webs & luminous pale-pink/violet crown tips (Images 2 & 4!)
   */
  private initFungalMyceliumFeatures(): void {
    const group = new THREE.Group();
    const rand = createSeededRandom(9473);

    // Glossy damp dark volcanic obsidian-basalt materials (catching wet sheen like Image 3!)
    const basaltWetDarkMat = new THREE.MeshStandardMaterial({
      color: '#1b2029',
      roughness: 0.46,
      metalness: 0.16,
      flatShading: true,
    });
    const basaltWetMidMat = new THREE.MeshStandardMaterial({
      color: '#29313d',
      roughness: 0.52,
      metalness: 0.14,
      flatShading: true,
    });
    const fungalCarpetCapMat = new THREE.MeshStandardMaterial({
      color: '#cf1c3c',
      emissive: '#940d28',
      emissiveIntensity: 0.48,
      roughness: 0.64,
    });
    const fungalVeinLichenMat = new THREE.MeshStandardMaterial({
      color: '#e8264c',
      emissive: '#b51236',
      emissiveIntensity: 0.56,
      roughness: 0.56,
    });

    // 1. Sculpted Wet Dark Obsidian Basalt Monoliths & Crimson-Capped Ravine Crags
    for (const oc of FUNGAL_BASALT_OUTCROPS) {
      const rock = new THREE.Group();
      const baseY = getTerrainHeight(oc.x, oc.z);
      rock.position.set(oc.x, baseY, oc.z);
      rock.rotation.y = oc.rotY;
      group.add(rock);

      const w = oc.rx * 2;
      const d = oc.rz * 2;
      const h = oc.height;

      if (oc.kind === 'basalt_monolith') {
        // Towering stratified wet black basalt monolith core sunk 2.8m into sloped ravine terrain
        const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h + 2.8, d * 0.88), basaltWetDarkMat);
        core.position.y = h * 0.5 - 1.4;
        core.castShadow = true;
        core.receiveShadow = true;
        rock.add(core);

        // Layered stepped fractured horizontal volcanic basalt ledges & jutting buttress slabs
        for (let t = 0; t < 4; t++) {
          const frac = 1.06 - t * 0.06;
          const tierH = h * (0.28 - t * 0.02);
          const ty = h * (0.14 + t * 0.24);
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(w * frac, tierH, d * (frac * 0.96)),
            t % 2 === 0 ? basaltWetMidMat : basaltWetDarkMat
          );
          slab.position.set((rand() - 0.5) * w * 0.16, ty, (rand() - 0.5) * d * 0.16);
          slab.rotation.y = (rand() - 0.5) * 0.18;
          slab.castShadow = true;
          slab.receiveShadow = true;
          rock.add(slab);
        }

        // Glowing crimson fungal carpet crowning the flat basalt summit (Image 3 top of cliff!)
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.85, d * 0.86), fungalCarpetCapMat);
        cap.position.y = h + 0.18;
        cap.receiveShadow = true;
        rock.add(cap);

        // Creeping crimson fungal moss blobs & dark tangled brambles perched along summit rim & lower flanks
        for (let m = 0; m < 4; m++) {
          const sideA = (m / 4) * Math.PI * 2 + rand() * 0.5;
          const mRad = Math.min(oc.rx, oc.rz) * (0.28 + rand() * 0.18);
          const lichen = new THREE.Mesh(new THREE.DodecahedronGeometry(mRad, 1), fungalVeinLichenMat);
          lichen.scale.set(1.3, 0.45, 1.15);
          lichen.position.set(
            Math.cos(sideA) * oc.rx * 0.65,
            m < 2 ? h + 0.55 : h * (0.22 + rand() * 0.35),
            Math.sin(sideA) * oc.rz * 0.65
          );
          rock.add(lichen);
        }
        for (let b = 0; b < 2; b++) {
          const br = new THREE.Mesh(this.fungalBrambleGeo, this.fungalBrambleMat);
          br.position.set((rand() - 0.5) * w * 0.48, h + 0.52, (rand() - 0.5) * d * 0.48);
          br.rotation.y = rand() * Math.PI * 2;
          br.scale.setScalar(1.0 + rand() * 0.5);
          rock.add(br);
        }
      } else {
        // Jagged low wet volcanic basalt crag draped in glowing crimson moss & lichen
        const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.max(oc.rx, oc.rz) * 0.95, 1), basaltWetDarkMat);
        slab.scale.set(oc.rx / Math.max(oc.rx, oc.rz), h / (Math.max(oc.rx, oc.rz) * 1.45), oc.rz / Math.max(oc.rx, oc.rz));
        slab.position.y = h * 0.36 - 0.8;
        slab.castShadow = true;
        slab.receiveShadow = true;
        rock.add(slab);

        const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.min(oc.rx, oc.rz) * 0.82, 1), fungalCarpetCapMat);
        cap.scale.set(1.2, 0.32, 1.12);
        cap.position.y = h * 0.86;
        rock.add(cap);
      }
    }

    // 2. Monumental 16–24m Cathedral White-and-Red Fungal Spire Groves (Images 2 & 4!)
    for (let gIdx = 0; gIdx < FUNGAL_HERO_GROVES.length; gIdx++) {
      const groveDef = FUNGAL_HERO_GROVES[gIdx];
      const grove = new THREE.Group();
      const baseY = getTerrainHeight(groveDef.x, groveDef.z);
      grove.position.set(groveDef.x, baseY, groveDef.z);
      grove.rotation.y = groveDef.rotY;
      group.add(grove);

      const sc = groveDef.scale;

      // Dark wet basalt boulder mound anchoring the grove cleanly on sloped ground
      const rockMound = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4 * sc, 1), basaltWetDarkMat);
      rockMound.scale.set(1.25, 0.52, 1.18);
      rockMound.position.y = 0.25 * sc;
      rockMound.castShadow = true;
      rockMound.receiveShadow = true;
      grove.add(rockMound);

      // Giant chalk-white lacy porous mycelium web apron draped over the dark basalt mound (Image 2 bottom-right!)
      const webSkirt = new THREE.Mesh(new THREE.ConeGeometry(4.8 * sc, 2.1 * sc, 14, 1, true), this.fungalWebBaseMat);
      webSkirt.position.y = 1.05 * sc;
      webSkirt.receiveShadow = true;
      grove.add(webSkirt);

      const webCap = new THREE.Mesh(new THREE.CircleGeometry(4.6 * sc, 14), this.fungalWebBaseMat);
      webCap.rotation.x = -Math.PI * 0.5;
      webCap.position.y = 0.55 * sc;
      grove.add(webCap);

      // Build 5–7 monumental curved white-to-crimson spiked stalks per hero grove!
      const stalkParts: THREE.BufferGeometry[] = [];
      const tipParts: THREE.BufferGeometry[] = [];
      for (let s = 0; s < groveDef.stalkCount; s++) {
        const isHero = s === 0;
        const a = isHero ? 0 : ((s - 1) / (groveDef.stalkCount - 1)) * Math.PI * 2 + (rand() - 0.5) * 0.3;
        const ringDist = isHero ? 0.25 * sc : (0.95 + rand() * 1.45) * sc;
        const h = (isHero ? 18.5 + rand() * 4.5 : 9.5 + rand() * 9.5) * sc;
        const leanDist = (isHero ? 1.2 + rand() * 1.2 : 2.0 + rand() * 2.4) * sc;
        const baseR = (isHero ? 0.92 : 0.48 + rand() * 0.32) * sc;
        const midR = baseR * 0.62;
        const neckR = baseR * 1.18;

        appendCurvedFungalStalk(stalkParts, tipParts, {
          baseX: Math.cos(a) * ringDist,
          baseZ: Math.sin(a) * ringDist,
          height: h,
          baseR,
          midR,
          neckR,
          leanX: Math.cos(a) * leanDist,
          leanZ: Math.sin(a) * leanDist,
          bendX: (rand() - 0.5) * 1.2 * sc,
          bendZ: (rand() - 0.5) * 1.2 * sc,
          prongCount: isHero ? 7 : 5 + (s % 2),
          prongScaleH: (isHero ? 3.4 : 2.1 + rand() * 1.1) * sc,
          prongScaleR: neckR * 0.38,
          seed: 15000 + gIdx * 97 + s * 31,
        });
      }

      const mergedStalks = mergeStaticGeosWithUv(stalkParts);
      const mergedTips = mergeStaticGeos(tipParts);
      for (const p of stalkParts) p.dispose();
      for (const p of tipParts) p.dispose();

      const stalkMesh = new THREE.Mesh(mergedStalks, this.fungalStalkMat);
      stalkMesh.position.y = 0.2 * sc;
      stalkMesh.castShadow = true;
      stalkMesh.receiveShadow = true;
      grove.add(stalkMesh);

      const tipMesh = new THREE.Mesh(mergedTips, this.fungalTipGlowMat);
      tipMesh.position.y = 0.2 * sc;
      grove.add(tipMesh);

      // Ring of dark charcoal brambles around the base of each cathedral grove for dramatic contrast!
      for (let b = 0; b < 3; b++) {
        const ba = (b / 3) * Math.PI * 2 + rand() * 0.8;
        const br = new THREE.Mesh(this.fungalBrambleGeo, this.fungalBrambleMat);
        br.position.set(Math.cos(ba) * 3.4 * sc, 0.05, Math.sin(ba) * 3.4 * sc);
        br.rotation.y = rand() * Math.PI * 2;
        br.scale.setScalar((1.05 + rand() * 0.55) * sc);
        grove.add(br);
      }
    }

    this.scene.add(group);
    this.fungalMyceliumGroup = group;
  }

  /**
   * Initializes a lightweight camera-following GPU Points field of 240 soft drifting bioluminescent
   * pale-white & rose-pink spores (visible exclusively inside the Crimson Fungal Ravine, Image 2!).
   */
  private initFungalSporeField(): void {
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4); // [phaseX, phaseZ, speedY, driftAmp]
    const rand = createSeededRandom(3793);
    const cTmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 52;
      positions[i * 3 + 1] = (rand() - 0.5) * 22;
      positions[i * 3 + 2] = (rand() - 0.5) * 52;

      const roll = rand();
      if (roll < 0.55) cTmp.set('#fff2f8'); // luminous pale-white spore
      else if (roll < 0.86) cTmp.set('#ff8ec0'); // soft rose-pink bioluminescent spore
      else cTmp.set('#ff426a'); // glowing crimson ember-spore
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;

      seeds[i * 4] = rand() * 52;
      seeds[i * 4 + 1] = rand() * 52;
      seeds[i * 4 + 2] = 0.28 + rand() * 0.45;
      seeds[i * 4 + 3] = 0.6 + rand() * 1.1;
    }

    const sporeCanvas = document.createElement('canvas');
    sporeCanvas.width = 32;
    sporeCanvas.height = 32;
    const sCtx = sporeCanvas.getContext('2d')!;
    const rg = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
    rg.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    rg.addColorStop(0.45, 'rgba(255, 210, 232, 0.72)');
    rg.addColorStop(1.0, 'rgba(255, 140, 190, 0.0)');
    sCtx.fillStyle = rg;
    sCtx.fillRect(0, 0, 32, 32);
    const sporeTex = new THREE.CanvasTexture(sporeCanvas);
    sporeTex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      map: sporeTex,
      size: 0.28,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    this.scene.add(pts);
    this.fungalSporePoints = pts;
    this.fungalSporeMat = mat;
    this.fungalSporeSeeds = seeds;
  }

  /** Smoothly animates camera-local drifting glowing spores when inside Crimson Fungal Ravine (zero GC churn). */
  private updateFungalSporeField(px: number, py: number, pz: number, dt: number): void {
    if (!this.fungalSporePoints || !this.fungalSporeMat || !this.fungalSporeSeeds) return;
    if (px > 295 || pz > -200) {
      this.fungalSporePoints.visible = false;
      return;
    }
    const bw = getBiomeWeightsInto(px, pz, this.fungalSporeBwScratch);
    const fw = bw.fungal_mycelium;
    if (fw <= 0.02) {
      this.fungalSporePoints.visible = false;
      return;
    }
    this.fungalSporePoints.visible = true;
    this.fungalSporeMat.opacity = Math.min(0.82, fw * 0.82);
    this.fungalSporeTime += dt;

    const posAttr = this.fungalSporePoints.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const seeds = this.fungalSporeSeeds;
    const count = posAttr.count;
    const t = this.fungalSporeTime;
    const spanXZ = 52;
    const spanY = 22;
    const halfXZ = spanXZ * 0.5;
    const halfY = spanY * 0.5;

    for (let i = 0; i < count; i++) {
      const s0 = seeds[i * 4];
      const s1 = seeds[i * 4 + 1];
      const spdY = seeds[i * 4 + 2];
      const amp = seeds[i * 4 + 3];

      const wx = s0 + Math.sin(t * 0.45 + s1) * amp + t * 0.32;
      const wy = (s0 * 0.7 + s1 * 0.4) + t * spdY;
      const wz = s1 + Math.cos(t * 0.38 + s0) * amp - t * 0.24;

      const rx = ((((wx - px + halfXZ) % spanXZ) + spanXZ) % spanXZ) - halfXZ;
      const ry = ((((wy - py + halfY) % spanY) + spanY) % spanY) - halfY;
      const rz = ((((wz - pz + halfXZ) % spanXZ) + spanXZ) % spanXZ) - halfXZ;

      arr[i * 3] = px + rx;
      arr[i * 3 + 1] = py + ry + 1.5;
      arr[i * 3 + 2] = pz + rz;
    }
    posAttr.needsUpdate = true;
  }
}
