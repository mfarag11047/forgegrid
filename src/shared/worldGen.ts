import { FloraEntity, ResourceNode, TILE_SIZE } from './types';

export const CHUNK_SIZE = 32; // 32m x 32m spatial streaming chunks
export const WORLD_PLAYABLE_RADIUS = 162; // playable boundary inside outer mountains

export interface MarshPoolDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export interface OutpostDef {
  id: string;
  code: string;
  subcode: string;
  x: number;
  z: number;
  rotY: number;
  accent: 'crimson' | 'acidLime' | 'bioTeal';
  style: 'relay' | 'hydro' | 'depot' | 'camp' | 'overlook';
}

/** Sparse Marathon corporate frontier POI buildings scattered across the Tau Ceti IV valley. */
export const MARATHON_OUTPOSTS: OutpostDef[] = [
  {
    id: 'outpost_hub',
    code: 'H01',
    subcode: 'OPS HUB // SECTOR 01',
    x: 28,
    z: -36,
    rotY: -0.58,
    accent: 'acidLime',
    style: 'depot',
  },
  {
    id: 'outpost_nw',
    code: 'S02',
    subcode: 'RELAY // SECTOR 02',
    x: -66,
    z: -62,
    rotY: 0.45,
    accent: 'crimson',
    style: 'relay',
  },
  {
    id: 'outpost_ne',
    code: 'H05',
    subcode: 'HYDRO // LAGOON 05',
    x: 70,
    z: -56,
    rotY: -0.55,
    accent: 'bioTeal',
    style: 'hydro',
  },
  {
    id: 'outpost_e',
    code: 'C41',
    subcode: 'DEPOT // EAST RIDGE',
    x: 82,
    z: 36,
    rotY: -1.1,
    accent: 'acidLime',
    style: 'depot',
  },
  {
    id: 'outpost_w',
    code: 'N19',
    subcode: 'TIMBER // WEST BASIN',
    x: -76,
    z: 44,
    rotY: 0.9,
    accent: 'acidLime',
    style: 'camp',
  },
  {
    id: 'outpost_s',
    code: 'S08',
    subcode: 'OVERLOOK // SOUTH',
    x: 10,
    z: 84,
    rotY: Math.PI,
    accent: 'crimson',
    style: 'overlook',
  },
];

/** Reflective shallow alien marsh pools across spawn and the frontier valleys. */
export const MARSH_POOLS: MarshPoolDef[] = [
  // Spawn clearing pools
  { x: 14.5, z: -1.5, rx: 6.2, rz: 4.8, rot: 0.35 },
  { x: 19.5, z: 3.5, rx: 5.0, rz: 4.2, rot: -0.4 },
  { x: -17.5, z: -16.5, rx: 6.8, rz: 5.2, rot: 0.6 },
  { x: -13.0, z: -29.0, rx: 8.5, rz: 5.5, rot: -0.2 },
  { x: 20.0, z: -24.0, rx: 7.2, rz: 5.0, rot: 0.45 },
  // Frontier marsh lagoons & streams
  { x: 58, z: -64, rx: 11.5, rz: 7.8, rot: 0.25 },
  { x: 80, z: -44, rx: 8.5, rz: 6.0, rot: -0.5 },
  { x: -50, z: -42, rx: 9.0, rz: 6.2, rot: 0.4 },
  { x: -62, z: 22, rx: 8.2, rz: 5.5, rot: -0.35 },
  { x: 46, z: 54, rx: 9.5, rz: 6.8, rot: 0.5 },
  { x: -24, z: 68, rx: 10.0, rz: 6.0, rot: -0.15 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG helper for chunk & flora generation. */
export function createSeededRandom(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function isPointInMarsh(x: number, z: number, margin = 0): boolean {
  for (const p of MARSH_POOLS) {
    const dx = x - p.x;
    const dz = z - p.z;
    const c = Math.cos(-p.rot);
    const s = Math.sin(-p.rot);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const nx = lx / (p.rx + margin);
    const nz = lz / (p.rz + margin);
    if (nx * nx + nz * nz < 1) return true;
  }
  return false;
}

/**
 * Deterministic Tau Ceti IV heightfield:
 * - Strictly flat (y = 0) inside the starter factory valley, marsh pools, and every frontier outpost plateau.
 * - Gentle walkable rolling hills (2m–10m) across the mid-world valleys.
 * - Dramatic mountain ring (18m–52m) framing the outer horizon in all directions.
 */
export function getTerrainHeight(x: number, z: number): number {
  const distOrigin = Math.hypot(x, z);

  // Keep starter factory clearing & immediate nodes perfectly level
  const spawnBlend = smoothstep(32, 52, distOrigin);

  // Flatten around every frontier Marathon outpost plateau so players can expand factories there cleanly
  let outpostBlend = 1;
  for (const op of MARATHON_OUTPOSTS) {
    const d = Math.hypot(x - op.x, z - op.z);
    if (d < 26) {
      outpostBlend = Math.min(outpostBlend, smoothstep(14, 26, d));
    }
  }

  // Keep marsh basins flat at waterline (y = 0)
  let marshBlend = 1;
  for (const p of MARSH_POOLS) {
    const d = Math.hypot(x - p.x, z - p.z);
    const maxR = Math.max(p.rx, p.rz);
    if (d < maxR + 10) {
      marshBlend = Math.min(marshBlend, smoothstep(maxR + 1.5, maxR + 10, d));
    }
  }

  const valleyFlatMask = spawnBlend * outpostBlend * marshBlend;

  // Rolling mid-world grassy hills & knolls
  const hillA = Math.sin(x * 0.032 + 0.6) * Math.cos(z * 0.028 - 0.4);
  const hillB = Math.sin((x + z) * 0.021 + 1.4) * 0.65;
  const hillC = Math.cos(x * 0.065 - z * 0.052) * 0.35;
  const rawHills = Math.max(0, (hillA + hillB + hillC + 0.35) * 4.4);
  const hills = rawHills * valleyFlatMask;

  // Dramatic outer mountain range rising smoothly beyond r = 112m
  const rimT = smoothstep(112, 182, distOrigin);
  const ridgeNoise =
    0.65 +
    0.35 * Math.sin(Math.atan2(z, x) * 7 + distOrigin * 0.04) +
    0.25 * Math.cos(x * 0.055) * Math.sin(z * 0.055);
  const mountains = rimT * rimT * 46 * Math.max(0.35, ridgeNoise);

  return hills + mountains;
}

/** Approximate terrain slope magnitude (rise/run) for build validation and cliff physics. */
export function getTerrainSlope(x: number, z: number): number {
  const e = 1.0;
  const hx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
  const hz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
  return Math.hypot(hx, hz);
}

/** Starter + frontier mineral deposits spread across the expanded map to reward exploration. */
export function getWorldOreNodes(): Array<{
  gx: number;
  gz: number;
  resource: ResourceNode['resource'];
  purity: ResourceNode['purity'];
}> {
  return [
    // Starter valley deposits (Layer 0–2: Ferrite, Cuprite, Regolith, Carbonite & Coolant Water Basins)
    { gx: -4, gz: -6, resource: 'ore_ferrite', purity: 'normal' },
    { gx: -8, gz: -6, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -2, gz: -12, resource: 'ore_ferrite', purity: 'normal' },
    { gx: 4, gz: -6, resource: 'ore_cuprite', purity: 'normal' },
    { gx: 8, gz: -6, resource: 'ore_cuprite', purity: 'pure' },
    { gx: -6, gz: -12, resource: 'ore_regolith', purity: 'normal' },
    { gx: 5, gz: -1, resource: 'ore_regolith', purity: 'pure' },
    { gx: 0, gz: -16, resource: 'ore_carbonite', purity: 'normal' },
    { gx: 6, gz: -14, resource: 'ore_carbonite', purity: 'normal' },
    { gx: 7, gz: -1, resource: 'fld_coolant', purity: 'normal' },
    { gx: -8, gz: -8, resource: 'fld_coolant', purity: 'pure' },

    // Frontier deposits near the Marathon POIs & hills
    { gx: -30, gz: -26, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -36, gz: -34, resource: 'ore_carbonite', purity: 'pure' },
    { gx: -25, gz: -34, resource: 'ore_regolith', purity: 'pure' },
    { gx: -25, gz: -21, resource: 'fld_coolant', purity: 'pure' },
    { gx: 30, gz: -26, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 29, gz: -31, resource: 'fld_coolant', purity: 'pure' },
    { gx: 39, gz: -30, resource: 'ore_ferrite', purity: 'normal' },
    { gx: 34, gz: -20, resource: 'ore_regolith', purity: 'normal' },
    { gx: 38, gz: 14, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 44, gz: 22, resource: 'ore_ferrite', purity: 'pure' },
    { gx: 40, gz: 26, resource: 'ore_regolith', purity: 'pure' },
    { gx: -35, gz: 18, resource: 'ore_carbonite', purity: 'pure' },
    { gx: -42, gz: 24, resource: 'ore_ferrite', purity: 'pure' },
    { gx: -30, gz: 26, resource: 'ore_regolith', purity: 'normal' },
    { gx: 2, gz: 38, resource: 'ore_cuprite', purity: 'pure' },
    { gx: 9, gz: 44, resource: 'ore_carbonite', purity: 'pure' },

    // Layer 3 Faction Exotic Deposits (Aurelite, Silicate Quartz & Sulfuric Brimstone)
    { gx: -14, gz: -12, resource: 'ore_aurelite', purity: 'normal' },
    { gx: 14, gz: -14, resource: 'ore_quartz', purity: 'normal' },
    { gx: -12, gz: 8, resource: 'ore_brimstone', purity: 'normal' },
    { gx: 36, gz: -36, resource: 'ore_aurelite', purity: 'pure' },
    { gx: -40, gz: -22, resource: 'ore_quartz', purity: 'pure' },
    { gx: 24, gz: 36, resource: 'ore_brimstone', purity: 'pure' },

    // Layer 4 Synthetic Crude Oil Seepage Nodes (pumpable with Fluid Extractor FE-02)
    { gx: -16, gz: -2, resource: 'fld_crude', purity: 'normal' },
    { gx: 22, gz: -38, resource: 'fld_crude', purity: 'pure' },
    { gx: -38, gz: 12, resource: 'fld_crude', purity: 'pure' },
    { gx: 32, gz: 32, resource: 'fld_crude', purity: 'normal' },

    // Layer 5 High-Altitude / Frontier Cetinite Ore Nodes
    { gx: 18, gz: -6, resource: 'ore_cetinite', purity: 'normal' },
    { gx: -26, gz: -14, resource: 'ore_cetinite', purity: 'pure' },
    { gx: 46, gz: -12, resource: 'ore_cetinite', purity: 'pure' },
    { gx: -20, gz: 42, resource: 'ore_cetinite', purity: 'normal' },

    // Layer 6 Pressurized Cryo-Nitrogen Gas Wells (zero head-lift, extracted via Resource Well Pressurizer WP-150)
    { gx: 16, gz: 12, resource: 'gas_cryo_n2', purity: 'normal' },
    { gx: -32, gz: -32, resource: 'gas_cryo_n2', purity: 'pure' },
    { gx: 44, gz: -24, resource: 'gas_cryo_n2', purity: 'pure' },

    // Layer 7 Radioactive Isotope Ore Deposits (MIDA Hazard Fission)
    { gx: -28, gz: 34, resource: 'ore_isotope', purity: 'normal' },
    { gx: 52, gz: -32, resource: 'ore_isotope', purity: 'pure' },
    { gx: -44, gz: -46, resource: 'ore_isotope', purity: 'normal' },

    // Layer 8 Rare Anomalous Matter Deposits (Compiler / Jjaro Endgame)
    { gx: 32, gz: -44, resource: 'ore_anomaly', purity: 'normal' },
    { gx: -48, gz: 8, resource: 'ore_anomaly', purity: 'pure' },
    { gx: 18, gz: 48, resource: 'ore_anomaly', purity: 'normal' },
  ];
}

/** Checks if a world coordinate should remain clear of tall trees/boulders (starter pad, outposts, ore nodes). */
export function isGameplayClearZone(
  x: number,
  z: number,
  oreNodes: Array<{ gx: number; gz: number }>,
  pad = 2.0
): boolean {
  // Starter factory pad + burner/poles + spawn corridor
  if (x > -11.5 - pad && x < 7.5 + pad && z > -15.5 - pad && z < 8.5 + pad) return true;

  // Outpost POI pads (keep trees/boulders well clear of the 20x16m buildings & exterior stairs)
  for (const op of MARATHON_OUTPOSTS) {
    if (Math.hypot(x - op.x, z - op.z) < 14 + pad) return true;
  }

  // Ore deposits
  for (const n of oreNodes) {
    if (Math.hypot(x - n.gx * TILE_SIZE, z - n.gz * TILE_SIZE) < 3.6 + pad) return true;
  }
  return false;
}

/**
 * Generates authoritative harvestable trees & bushes across the entire Tau Ceti IV map.
 * Clients stream & frustum-cull their 3D meshes so only nearby viewed trees use GPU resources.
 */
export function generateWorldFlora(
  oreNodes: Array<{ gx: number; gz: number }>,
  allocId: () => string
): Record<string, FloraEntity> {
  const flora: Record<string, FloraEntity> = {};
  const rand = createSeededRandom(7331);

  const addFlora = (kind: FloraEntity['kind'], x: number, z: number, height: number) => {
    const id = allocId();
    const maxHp = kind === 'tree' ? 4 : kind === 'stone' ? 3 : 2;
    flora[id] = {
      id,
      kind,
      x,
      z,
      height,
      seed: Math.floor(rand() * 100000),
      hp: maxHp,
      maxHp,
    };
  };

  // Accessible edge trees & bushes right around the starter clearing perimeter
  const starterEdgeTrees: Array<[number, number, number]> = [
    [-13.5, -5.5, 12.5],
    [-12.5, 2.5, 11.2],
    [10.2, -7.2, 13.4],
    [9.5, 4.5, 11.8],
    [-6.5, 11.5, 13.0],
    [6.5, 12.0, 12.2],
  ];
  for (const [x, z, h] of starterEdgeTrees) {
    addFlora('tree', x, z, h);
  }

  const starterEdgeBushes: Array<[number, number]> = [
    [-11.2, -2.2],
    [-9.5, 3.2],
    [7.8, -2.5],
    [8.4, 2.4],
    [2.8, 1.5],
    [-5.2, 3.8],
    [10.5, -14.5],
    [-10.5, -17.0],
  ];
  for (const [x, z] of starterEdgeBushes) {
    addFlora('bush', x, z, 0.85 + rand() * 0.35);
  }

  // Forest groves distributed around spawn AND throughout the wider frontier valleys & foothills
  const groveClusters = [
    // Inner groves framing spawn
    { cx: 23, cz: -10, count: 14, spread: 9 },
    { cx: 26, cz: 6, count: 10, spread: 8 },
    { cx: -24, cz: -8, count: 12, spread: 9 },
    { cx: -26, cz: 8, count: 9, spread: 8 },
    { cx: -22, cz: -42, count: 12, spread: 12 },
    { cx: 18, cz: -44, count: 14, spread: 12 },
    { cx: 0, cz: 26, count: 10, spread: 14 },
    // Frontier wilderness forests across the wider map
    { cx: -52, cz: -20, count: 16, spread: 18 },
    { cx: -92, cz: -38, count: 18, spread: 20 },
    { cx: -42, cz: -84, count: 16, spread: 18 },
    { cx: 48, cz: -86, count: 16, spread: 18 },
    { cx: 96, cz: -18, count: 18, spread: 20 },
    { cx: 56, cz: 18, count: 15, spread: 16 },
    { cx: 64, cz: 76, count: 16, spread: 20 },
    { cx: -44, cz: 62, count: 16, spread: 18 },
    { cx: -96, cz: 14, count: 16, spread: 18 },
    { cx: -10, cz: 58, count: 12, spread: 15 },
    { cx: 2, cz: -88, count: 14, spread: 18 },
  ];

  for (const cluster of groveClusters) {
    for (let i = 0; i < cluster.count; i++) {
      const angle = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * cluster.spread;
      const tx = cluster.cx + Math.cos(angle) * rad;
      const tz = cluster.cz + Math.sin(angle) * rad;
      if (Math.hypot(tx, tz) > 128) continue;
      if (getTerrainSlope(tx, tz) > 0.45) continue;
      if (isGameplayClearZone(tx, tz, oreNodes, 1.4) || isPointInMarsh(tx, tz, -0.6)) continue;
      addFlora('tree', tx, tz, 10 + rand() * 8.5);
    }
  }

  // Wild harvestable bushes spread across meadows, hill edges & forest floors
  for (let i = 0; i < 130; i++) {
    const bx = (rand() - 0.5) * 230;
    const bz = (rand() - 0.5) * 230;
    if (Math.hypot(bx, bz) > 125) continue;
    if (getTerrainSlope(bx, bz) > 0.42) continue;
    if (isGameplayClearZone(bx, bz, oreNodes, 0.5) || isPointInMarsh(bx, bz, -0.2)) continue;
    addFlora('bush', bx, bz, 0.75 + rand() * 0.5);
  }

  // Mineable natural stones / boulders right near spawn perimeter AND across the valley & hills
  const starterStones: Array<[number, number, number]> = [
    [-9.5, -1.0, 0.95],
    [-12.2, -9.5, 1.15],
    [8.2, 1.8, 0.9],
    [11.5, -9.2, 1.25],
    [-4.5, 9.8, 1.05],
    [5.8, 9.2, 1.1],
  ];
  for (const [sx, sz, sc] of starterStones) {
    addFlora('stone', sx, sz, sc);
  }

  for (let i = 0; i < 115; i++) {
    const rx = (rand() - 0.5) * 235;
    const rz = (rand() - 0.5) * 235;
    if (Math.hypot(rx, rz) > 124) continue;
    if (getTerrainSlope(rx, rz) > 0.55) continue;
    if (isGameplayClearZone(rx, rz, oreNodes, 1.2) || isPointInMarsh(rx, rz, -0.3)) continue;
    addFlora('stone', rx, rz, 0.65 + rand() * 1.15);
  }

  // Layer 3 Sekiguchi Exploration Collectibles: Anomalous Catalyst crystal spires & crashed UESC Salvage Pods
  const catalystSpots: Array<[number, number]> = [
    [-10.5, 6.2],
    [11.2, -3.5],
    [16.5, -18.0],
    [-22.0, -24.0],
    [24.0, -40.0],
    [-46.0, -52.0],
    [54.0, -42.0],
    [62.0, 24.0],
    [-58.0, 32.0],
    [14.0, 56.0],
    [-18.0, 48.0],
    [42.0, 12.0],
  ];
  for (const [cx, cz] of catalystSpots) {
    addFlora('catalyst', cx, cz, 1.15);
  }

  const salvageSpots: Array<[number, number]> = [
    [9.8, 6.0],
    [-14.0, -14.5],
    [22.5, -28.0],
    [-34.0, -16.0],
    [60.0, -52.0],
    [-60.0, -56.0],
    [72.0, 30.0],
    [-68.0, 38.0],
    [4.0, 74.0],
    [-28.0, 14.0],
  ];
  for (const [sx, sz] of salvageSpots) {
    addFlora('salvage', sx, sz, 1.0);
  }

  // Layer 8 Compiler Exploration Artifacts & Resonance Loops
  const artifactSpots: Array<[number, number]> = [
    [24.0, -34.0],
    [-62.0, -58.0],
    [68.0, -52.0],
    [76.0, 32.0],
    [-70.0, 40.0],
    [12.0, 78.0],
  ];
  for (const [ax, az] of artifactSpots) {
    addFlora('artifact', ax, az, 1.25);
  }

  const resLoopSpots: Array<[number, number]> = [
    [-16.0, -26.0],
    [36.0, -24.0],
    [-38.0, 26.0],
    [48.0, 28.0],
    [-12.0, 62.0],
  ];
  for (const [rx, rz] of resLoopSpots) {
    addFlora('res_loop', rx, rz, 1.25);
  }

  return flora;
}

export interface ChunkContent {
  cx: number;
  cz: number;
  grass: Array<{ x: number; y: number; z: number; sx: number; sy: number; rotY: number; leanX: number; leanZ: number }>;
  ferns: Array<{ x: number; y: number; z: number; scale: number; rotY: number }>;
  boulders: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rotY: number; mossy: boolean }>;
  marshPools: MarshPoolDef[];
  outposts: OutpostDef[];
}

/**
 * Generates deterministic decorative content (grass, ferns, boulders, marsh pools, outposts)
 * strictly scoped to a single 32m x 32m chunk so the client only builds chunks in active view.
 */
export function generateChunkContent(
  cx: number,
  cz: number,
  oreNodes: Array<{ gx: number; gz: number }>
): ChunkContent {
  const minX = cx * CHUNK_SIZE;
  const maxX = minX + CHUNK_SIZE;
  const minZ = cz * CHUNK_SIZE;
  const maxZ = minZ + CHUNK_SIZE;

  // Deterministic hash seed unique to (cx, cz)
  const hashSeed = ((cx * 73856093) ^ (cz * 19349663) ^ 0x5f3759df) >>> 0;
  const rand = createSeededRandom(hashSeed);

  const grass: ChunkContent['grass'] = [];
  const ferns: ChunkContent['ferns'] = [];
  const boulders: ChunkContent['boulders'] = [];

  // Assign marsh pools and outposts whose center falls inside this chunk
  const marshPools = MARSH_POOLS.filter((p) => p.x >= minX && p.x < maxX && p.z >= minZ && p.z < maxZ);
  const outposts = MARATHON_OUTPOSTS.filter((op) => op.x >= minX && op.x < maxX && op.z >= minZ && op.z < maxZ);

  const centerDist = Math.hypot(minX + CHUNK_SIZE * 0.5, minZ + CHUNK_SIZE * 0.5);
  if (centerDist > 165) {
    return { cx, cz, grass, ferns, boulders, marshPools, outposts };
  }

  // Dense shoreline reeds around any marsh pools owned by this chunk
  for (const p of marshPools) {
    for (let i = 0; i < 36; i++) {
      const a = rand() * Math.PI * 2;
      const rf = 0.92 + rand() * 0.34;
      const lx = Math.cos(a) * p.rx * rf;
      const lz = Math.sin(a) * p.rz * rf;
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      const gx = p.x + lx * c - lz * s;
      const gz = p.z + lx * s + lz * c;
      if (isGameplayClearZone(gx, gz, oreNodes, 0.3)) continue;
      grass.push({
        x: gx,
        y: getTerrainHeight(gx, gz),
        z: gz,
        sx: 0.8 + rand() * 0.65,
        sy: 0.75 + rand() * 1.05,
        rotY: rand() * Math.PI * 2,
        leanX: (rand() - 0.5) * 0.3,
        leanZ: (rand() - 0.5) * 0.3,
      });
    }
  }

  // Meadow grass blades for this chunk
  const grassCount = centerDist < 120 ? 58 : 24;
  for (let i = 0; i < grassCount; i++) {
    const gx = minX + rand() * CHUNK_SIZE;
    const gz = minZ + rand() * CHUNK_SIZE;
    if (isGameplayClearZone(gx, gz, oreNodes, 0.2) || isPointInMarsh(gx, gz, -0.3)) continue;
    const gy = getTerrainHeight(gx, gz);
    if (gy > 11) continue; // rocky high peaks don't grow meadow grass
    grass.push({
      x: gx,
      y: gy,
      z: gz,
      sx: 0.7 + rand() * 0.85,
      sy: 0.45 + rand() * 0.85,
      rotY: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.28,
      leanZ: (rand() - 0.5) * 0.28,
    });
  }

  // Broad woodland ferns
  const fernCount = centerDist < 120 ? 16 : 6;
  for (let i = 0; i < fernCount; i++) {
    const fx = minX + rand() * CHUNK_SIZE;
    const fz = minZ + rand() * CHUNK_SIZE;
    if (isGameplayClearZone(fx, fz, oreNodes, 0.7) || isPointInMarsh(fx, fz, -0.2)) continue;
    const fy = getTerrainHeight(fx, fz);
    if (fy > 9.5) continue;
    ferns.push({
      x: fx,
      y: fy,
      z: fz,
      scale: 0.65 + rand() * 1.1,
      rotY: rand() * Math.PI * 2,
    });
  }

  // Distant mountain rim outcrops only (all playable valley boulders <= 124m are mineable WorldState.flora stones!)
  if (centerDist > 112) {
    const boulderCount = 6;
    for (let i = 0; i < boulderCount; i++) {
      const rx = minX + rand() * CHUNK_SIZE;
      const rz = minZ + rand() * CHUNK_SIZE;
      if (Math.hypot(rx, rz) <= 124) continue;
      const ry = getTerrainHeight(rx, rz);
      const baseScale = 1.4 + rand() * 2.4;
      boulders.push({
        x: rx,
        y: ry + baseScale * 0.22,
        z: rz,
        sx: baseScale * (1.0 + rand() * 0.5),
        sy: baseScale * (0.55 + rand() * 0.35),
        sz: baseScale * (0.9 + rand() * 0.5),
        rotY: rand() * Math.PI * 2,
        mossy: false,
      });
    }
  }

  return { cx, cz, grass, ferns, boulders, marshPools, outposts };
}
