import * as THREE from 'three';
import { ItemId } from '../shared/types';

/**
 * Modular Marathon 2025 PBR 3D Physical Item Model Factory.
 *
 * Every custom model built here is:
 *  - Strictly bottom-grounded at local `y = 0` so it rests flush on conveyor belt decks (`y = 0.70m`)
 *    and inside open production machine workbays (Auto-Fabricator anvil, Dual-Feed Integrator jig).
 *  - Sized to a bold, immediately readable conveyor-belt footprint (~0.46m–0.58m wide, 0.34m–0.50m tall)
 *    matching its photorealistic Marathon 2025 catalog icon (`public/icons/<item_id>.png`).
 *  - Cached once as a prototype `THREE.Group` with shared geometries & materials and cloned cheaply.
 */

type ItemBuilder = () => THREE.Group;

const templateCache = new Map<ItemId, THREE.Group>();

// ---------------------------------------------------------------------------
// Shared Deterministic Geometry & Material Helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a watertight, flat-faceted geological rock geometry with coherent 3D
 * displacement and a gently flattened underside so ore clusters sit naturally on belts.
 */
function createRockGeo(opts: {
  radius: number;
  detail?: number;
  seed: number;
  sx?: number;
  sy?: number;
  sz?: number;
  crag?: number;
  flattenBottom?: boolean;
}): THREE.BufferGeometry {
  const {
    radius,
    detail = 1,
    seed,
    sx = 1,
    sy = 1,
    sz = 1,
    crag = 0.28,
    flattenBottom = true,
  } = opts;

  const base = new THREE.IcosahedronGeometry(radius, detail);
  const pos = base.attributes.position;
  const rand = mulberry32(seed);
  const p1 = rand() * Math.PI * 2;
  const p2 = rand() * Math.PI * 2;
  const p3 = rand() * Math.PI * 2;
  const jitterCache = new Map<string, number>();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Quantize original position so shared vertices get identical displacement (100% watertight)
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let disp = jitterCache.get(key);
    if (disp === undefined) {
      const wave =
        Math.sin(x * 7.3 + p1) * Math.cos(y * 6.7 + p2) * 0.55 +
        Math.sin(z * 8.1 + p3) * Math.cos((x - z) * 5.2 + p1) * 0.35 +
        (rand() * 2 - 1) * 0.45;
      disp = 1 + wave * crag;
      jitterCache.set(key, disp);
    }

    let nx = x * disp * sx;
    let ny = y * disp * sy;
    let nz = z * disp * sz;

    if (flattenBottom && ny < -radius * sy * 0.46) {
      ny = -radius * sy * 0.46 + (ny + radius * sy * 0.46) * 0.25;
    }

    pos.setXYZ(i, nx, ny, nz);
  }

  const faceted = base.index ? base.toNonIndexed() : base;
  if (faceted !== base) base.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

/**
 * Creates a sharp hexagonal (or N-sided) terminated mineral crystal spire
 * anchored at its base (`y = 0`) with a chiseled pyramidal apex at `y = height`.
 */
function createCrystalSpireGeo(opts: {
  radiusBottom: number;
  radiusTop?: number;
  height: number;
  sides?: number;
  tipRatio?: number;
}): THREE.BufferGeometry {
  const { radiusBottom, radiusTop = radiusBottom * 0.86, height, sides = 6, tipRatio = 0.28 } = opts;
  const shaftH = height * (1 - tipRatio);
  const positions: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  const botRing: THREE.Vector3[] = [];
  const topRing: THREE.Vector3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    botRing.push(new THREE.Vector3(Math.cos(a) * radiusBottom, 0, Math.sin(a) * radiusBottom));
    topRing.push(new THREE.Vector3(Math.cos(a) * radiusTop, shaftH, Math.sin(a) * radiusTop));
  }
  const apex = new THREE.Vector3(0, height, 0);
  const baseCenter = new THREE.Vector3(0, 0, 0);

  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    // Side shaft quad (outward winding)
    pushTri(botRing[i], topRing[i], topRing[n]);
    pushTri(botRing[i], topRing[n], botRing[n]);
    // Terminated pyramidal apex facet
    pushTri(topRing[i], apex, topRing[n]);
    // Bottom cap
    pushTri(baseCenter, botRing[n], botRing[i]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Centers a group horizontally in X/Z, places its lowest vertex flush at `y = 0`,
 * and enables shadows on all child meshes.
 */
function finalizeGroundedGroup(group: THREE.Group, uniformScale = 1): THREE.Group {
  if (uniformScale !== 1) {
    group.scale.setScalar(uniformScale);
  }
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const centerX = (box.min.x + box.max.x) * 0.5;
  const centerZ = (box.min.z + box.max.z) * 0.5;
  const minY = box.min.y;

  const wrapper = new THREE.Group();
  group.position.set(-centerX, -minY, -centerZ);
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  wrapper.add(group);
  return wrapper;
}

// ---------------------------------------------------------------------------
// RAW ORES (10 Unique Geological 3D Specimens Matching Catalog Icons)
// ---------------------------------------------------------------------------

/**
 * #001 Ferrite Ore (`ore_ferrite`)
 * Weathered iron-slate jagged host rock with warm oxidized base crevices
 * and 5 bold, sharp steel-blue metallic magnetite crystal prisms jutting diagonally.
 */
function buildOreFerrite(): THREE.Group {
  const g = new THREE.Group();

  const hostMat = new THREE.MeshStandardMaterial({
    color: '#464f5c',
    roughness: 0.86,
    metalness: 0.18,
    flatShading: true,
  });
  const rustBaseMat = new THREE.MeshStandardMaterial({
    color: '#635344',
    roughness: 0.9,
    metalness: 0.12,
    flatShading: true,
  });
  const magnetiteMat = new THREE.MeshStandardMaterial({
    color: '#93aac7',
    roughness: 0.24,
    metalness: 0.52,
    emissive: '#1e2c40',
    emissiveIntensity: 0.22,
    flatShading: true,
  });

  // Primary jagged charcoal-slate rock mass + weathered lower iron-oxide flank
  const mainRock = new THREE.Mesh(
    createRockGeo({ radius: 0.22, detail: 1, seed: 101, sx: 1.24, sy: 0.78, sz: 1.06, crag: 0.34 }),
    hostMat
  );
  mainRock.position.set(0, 0.13, 0);
  g.add(mainRock);

  const shoulder = new THREE.Mesh(
    createRockGeo({ radius: 0.145, detail: 1, seed: 102, sx: 1.15, sy: 0.72, sz: 0.96, crag: 0.3 }),
    rustBaseMat
  );
  shoulder.position.set(-0.12, 0.08, 0.09);
  g.add(shoulder);

  const rearChunk = new THREE.Mesh(
    createRockGeo({ radius: 0.155, detail: 1, seed: 103, sx: 1.05, sy: 0.92, sz: 0.94, crag: 0.3 }),
    hostMat
  );
  rearChunk.position.set(0.11, 0.14, -0.09);
  g.add(rearChunk);

  // 5 bold sharp steel-blue magnetite crystal prisms/slabs jutting proudly out of the rock
  const slabs: Array<{ rb: number; h: number; p: [number, number, number]; r: [number, number, number] }> = [
    { rb: 0.085, h: 0.29, p: [0.06, 0.14, -0.04], r: [-0.28, 0.4, -0.34] },
    { rb: 0.075, h: 0.25, p: [-0.08, 0.13, -0.03], r: [0.22, -0.45, 0.42] },
    { rb: 0.072, h: 0.22, p: [0.0, 0.12, 0.08], r: [0.54, 0.25, -0.18] },
    { rb: 0.058, h: 0.19, p: [0.14, 0.1, 0.07], r: [0.34, -0.25, -0.58] },
    { rb: 0.052, h: 0.18, p: [-0.15, 0.1, 0.05], r: [0.42, 0.65, 0.56] },
  ];
  for (const s of slabs) {
    const slab = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: s.rb, radiusTop: s.rb * 0.82, height: s.h, sides: 4, tipRatio: 0.24 }),
      magnetiteMat
    );
    slab.position.set(...s.p);
    slab.rotation.set(...s.r);
    g.add(slab);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #002 Cuprite Ore (`ore_cuprite`)
 * Deep reddish-brown oxidized rust-shale rock shot through with bold gleaming copper
 * veins/nuggets and vibrant turquoise-verdigris malachite oxidation pockets.
 */
function buildOreCuprite(): THREE.Group {
  const g = new THREE.Group();

  const shaleMat = new THREE.MeshStandardMaterial({
    color: '#6b3224',
    roughness: 0.86,
    metalness: 0.14,
    flatShading: true,
  });
  const darkOxideMat = new THREE.MeshStandardMaterial({
    color: '#472119',
    roughness: 0.9,
    metalness: 0.12,
    flatShading: true,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#f28b4d',
    roughness: 0.22,
    metalness: 0.5,
    emissive: '#75310d',
    emissiveIntensity: 0.24,
    flatShading: true,
  });
  const verdigrisMat = new THREE.MeshStandardMaterial({
    color: '#20d6b8',
    roughness: 0.48,
    metalness: 0.08,
    emissive: '#0a5e50',
    emissiveIntensity: 0.16,
    flatShading: true,
  });

  const mainRock = new THREE.Mesh(
    createRockGeo({ radius: 0.21, detail: 1, seed: 201, sx: 1.24, sy: 0.82, sz: 1.04, crag: 0.34 }),
    shaleMat
  );
  mainRock.position.set(0, 0.14, 0);
  g.add(mainRock);

  const ridge = new THREE.Mesh(
    createRockGeo({ radius: 0.15, detail: 1, seed: 202, sx: 1.08, sy: 0.94, sz: 0.92, crag: 0.3 }),
    darkOxideMat
  );
  ridge.position.set(0.08, 0.16, -0.06);
  g.add(ridge);

  // Bold protruding metallic copper veins & jagged nuggets across the top & front ridges
  const veins: Array<{ p: [number, number, number]; s: [number, number, number]; r: [number, number, number]; seed: number }> = [
    { p: [0.05, 0.27, 0.03], s: [0.22, 0.095, 0.095], r: [0.22, 0.62, -0.35], seed: 211 },
    { p: [-0.08, 0.23, 0.12], s: [0.18, 0.09, 0.09], r: [-0.2, -0.4, 0.4], seed: 212 },
    { p: [-0.16, 0.17, -0.02], s: [0.15, 0.09, 0.095], r: [0.3, 0.2, 0.25], seed: 213 },
    { p: [0.17, 0.19, -0.04], s: [0.15, 0.085, 0.1], r: [-0.35, 0.8, 0.15], seed: 214 },
    { p: [0.0, 0.29, -0.09], s: [0.16, 0.08, 0.09], r: [0.1, -0.5, -0.2], seed: 215 },
    { p: [0.09, 0.17, 0.17], s: [0.14, 0.075, 0.08], r: [0.35, 0.2, -0.3], seed: 216 },
  ];
  for (const v of veins) {
    const m = new THREE.Mesh(createRockGeo({ radius: 0.68, detail: 0, seed: v.seed, crag: 0.24, flattenBottom: false }), copperMat);
    m.position.set(...v.p);
    m.scale.set(...v.s);
    m.rotation.set(...v.r);
    g.add(m);
  }

  // Prominent turquoise-verdigris malachite oxidation pockets tucked between copper seams
  const flecks: Array<[number, number, number, number]> = [
    [-0.03, 0.29, -0.01, 0.052],
    [0.14, 0.24, 0.1, 0.048],
    [-0.16, 0.21, 0.09, 0.046],
    [0.03, 0.19, 0.2, 0.046],
    [-0.08, 0.26, -0.12, 0.044],
    [0.2, 0.15, 0.05, 0.042],
    [-0.2, 0.13, -0.08, 0.044],
  ];
  flecks.forEach(([x, y, z, r], idx) => {
    const f = new THREE.Mesh(
      createRockGeo({ radius: r, detail: 0, seed: 240 + idx, crag: 0.25, flattenBottom: false }),
      verdigrisMat
    );
    f.position.set(x, y, z);
    g.add(f);
  });

  return finalizeGroundedGroup(g);
}

/**
 * #003 Regolith Aggregate (`ore_regolith`)
 * Chalky pale grey-beige lunar/limestone rubble mound made of varied angular crushed chunks
 * piled naturally into a dusty aggregate heap.
 */
function buildOreRegolith(): THREE.Group {
  const g = new THREE.Group();

  const mats = [
    new THREE.MeshStandardMaterial({ color: '#cbc6ba', roughness: 0.94, metalness: 0.02, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#b5afa2', roughness: 0.95, metalness: 0.02, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#9e988c', roughness: 0.96, metalness: 0.02, flatShading: true }),
  ];

  const stones: Array<{
    p: [number, number, number];
    r: number;
    s: [number, number, number];
    rot: [number, number, number];
    mat: number;
    seed: number;
  }> = [
    // Large central stacked core chunks
    { p: [0.02, 0.18, -0.03], r: 0.14, s: [1.15, 0.9, 1.05], rot: [0.2, 0.4, -0.15], mat: 0, seed: 301 },
    { p: [-0.07, 0.14, 0.05], r: 0.12, s: [1.05, 0.85, 0.95], rot: [-0.15, 1.1, 0.2], mat: 1, seed: 302 },
    { p: [0.11, 0.12, 0.06], r: 0.11, s: [1.1, 0.8, 1.0], rot: [0.3, -0.5, 0.1], mat: 2, seed: 303 },
    { p: [0.0, 0.26, -0.01], r: 0.095, s: [1.1, 0.85, 0.92], rot: [-0.25, 0.7, 0.25], mat: 0, seed: 304 },
    // Surrounding angular rubble stones
    { p: [-0.18, 0.08, -0.04], r: 0.09, s: [1.1, 0.75, 0.95], rot: [0.1, 0.8, -0.2], mat: 0, seed: 305 },
    { p: [0.19, 0.07, -0.05], r: 0.085, s: [1.0, 0.72, 1.1], rot: [-0.2, -0.9, 0.15], mat: 1, seed: 306 },
    { p: [-0.12, 0.07, 0.16], r: 0.08, s: [1.2, 0.7, 0.9], rot: [0.25, 0.3, 0.1], mat: 0, seed: 307 },
    { p: [0.04, 0.065, 0.18], r: 0.075, s: [1.0, 0.68, 1.05], rot: [-0.1, 1.4, -0.2], mat: 2, seed: 308 },
    { p: [0.17, 0.06, 0.14], r: 0.068, s: [1.15, 0.65, 0.85], rot: [0.2, -0.3, 0.2], mat: 1, seed: 309 },
    { p: [-0.04, 0.1, -0.16], r: 0.09, s: [1.15, 0.78, 0.92], rot: [-0.2, 0.5, -0.1], mat: 1, seed: 310 },
    { p: [0.1, 0.09, -0.15], r: 0.08, s: [1.05, 0.75, 0.95], rot: [0.15, -1.1, 0.2], mat: 0, seed: 311 },
    // Small loose pebble chips at mound perimeter
    { p: [-0.21, 0.04, 0.09], r: 0.05, s: [1.1, 0.65, 0.9], rot: [0.3, 0.2, 0.1], mat: 2, seed: 312 },
    { p: [-0.02, 0.04, 0.24], r: 0.046, s: [1.2, 0.6, 0.85], rot: [0.1, 1.2, -0.1], mat: 0, seed: 313 },
  ];

  for (const st of stones) {
    const m = new THREE.Mesh(
      createRockGeo({ radius: st.r, detail: 0, seed: st.seed, sx: st.s[0], sy: st.s[1], sz: st.s[2], crag: 0.22 }),
      mats[st.mat]
    );
    m.position.set(...st.p);
    m.rotation.set(...st.rot);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #027 Carbonite Ore (`ore_carbonite`)
 * Glossy jet-black anthracite coal / obsidian chunk with crisp stepped graphite-sheen
 * cleavage planes that catch sharp studio specular highlights.
 */
function buildOreCarbonite(): THREE.Group {
  const g = new THREE.Group();

  const anthraciteMat = new THREE.MeshStandardMaterial({
    color: '#29313d',
    roughness: 0.18,
    metalness: 0.36,
    emissive: '#0c1016',
    emissiveIntensity: 0.25,
    flatShading: true,
  });
  const gleamingFacetMat = new THREE.MeshStandardMaterial({
    color: '#414d5e',
    roughness: 0.14,
    metalness: 0.44,
    emissive: '#131924',
    emissiveIntensity: 0.22,
    flatShading: true,
  });
  const deepCoalMat = new THREE.MeshStandardMaterial({
    color: '#171b22',
    roughness: 0.42,
    metalness: 0.18,
    flatShading: true,
  });

  // Main dense glossy anthracite base mass
  const core = new THREE.Mesh(
    createRockGeo({ radius: 0.2, detail: 1, seed: 401, sx: 1.24, sy: 0.86, sz: 1.06, crag: 0.3 }),
    deepCoalMat
  );
  core.position.set(0, 0.14, 0);
  g.add(core);

  // Crisp overlapping stepped cleavage blocks & chiseled anthracite fracture plates
  const facets: Array<{ p: [number, number, number]; s: [number, number, number]; r: [number, number, number]; sheen: number }> = [
    { p: [-0.08, 0.23, 0.04], s: [0.2, 0.16, 0.15], r: [0.3, 0.42, -0.22], sheen: 1 },
    { p: [0.1, 0.26, -0.05], s: [0.18, 0.21, 0.16], r: [-0.24, -0.35, 0.34], sheen: 1 },
    { p: [0.04, 0.15, 0.13], s: [0.18, 0.14, 0.14], r: [0.44, 0.15, -0.18], sheen: 0 },
    { p: [-0.15, 0.12, -0.07], s: [0.16, 0.14, 0.15], r: [-0.32, 0.65, 0.25], sheen: 0 },
    { p: [0.17, 0.12, 0.07], s: [0.14, 0.12, 0.13], r: [0.2, -0.5, -0.32], sheen: 1 },
    { p: [-0.02, 0.28, -0.06], s: [0.15, 0.13, 0.14], r: [0.15, 0.9, 0.2], sheen: 0 },
  ];
  for (const f of facets) {
    const blk = new THREE.Mesh(
      new THREE.BoxGeometry(f.s[0], f.s[1], f.s[2]),
      f.sheen === 1 ? gleamingFacetMat : anthraciteMat
    );
    blk.position.set(...f.p);
    blk.rotation.set(...f.r);
    g.add(blk);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #040 Aurelite Ore (`ore_aurelite`)
 * Rough matte dark charcoal-basalt boulder densely studded with brilliant gleaming
 * 24k metallic gold nuggets and jagged veins proudly protruding across its upper faces.
 */
function buildOreAurelite(): THREE.Group {
  const g = new THREE.Group();

  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#2e333c',
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#ffd54a',
    roughness: 0.2,
    metalness: 0.52,
    emissive: '#946500',
    emissiveIntensity: 0.32,
    flatShading: true,
  });

  const host = new THREE.Mesh(
    createRockGeo({ radius: 0.21, detail: 1, seed: 501, sx: 1.24, sy: 0.84, sz: 1.04, crag: 0.32 }),
    basaltMat
  );
  host.position.set(0, 0.14, 0);
  g.add(host);

  const ridge = new THREE.Mesh(
    createRockGeo({ radius: 0.14, detail: 1, seed: 502, sx: 1.1, sy: 0.9, sz: 0.95, crag: 0.28 }),
    basaltMat
  );
  ridge.position.set(0.07, 0.18, -0.05);
  g.add(ridge);

  // 12 chunky gleaming 24k gold nuggets proudly crowning the basalt rock
  const nuggets: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rot: [number, number, number] }> = [
    { p: [0.06, 0.3, -0.02], r: 0.078, s: [1.3, 0.78, 1.0], rot: [0.2, 0.5, -0.2] },
    { p: [-0.09, 0.26, 0.06], r: 0.074, s: [1.25, 0.82, 1.0], rot: [-0.3, 0.8, 0.3] },
    { p: [0.17, 0.22, 0.06], r: 0.068, s: [1.2, 0.85, 0.95], rot: [0.4, -0.4, 0.2] },
    { p: [-0.02, 0.21, 0.19], r: 0.066, s: [1.25, 0.78, 0.9], rot: [0.2, 0.2, -0.4] },
    { p: [-0.2, 0.16, -0.03], r: 0.064, s: [1.15, 0.85, 1.1], rot: [-0.2, 1.1, 0.1] },
    { p: [0.12, 0.18, -0.17], r: 0.062, s: [1.3, 0.75, 0.95], rot: [0.3, -0.9, -0.2] },
    { p: [-0.08, 0.25, -0.12], r: 0.06, s: [1.15, 0.8, 1.05], rot: [-0.1, 0.4, 0.4] },
    { p: [0.21, 0.14, -0.06], r: 0.056, s: [1.05, 0.88, 0.95], rot: [0.1, -0.3, -0.3] },
    { p: [-0.15, 0.13, 0.14], r: 0.056, s: [1.2, 0.78, 0.9], rot: [0.4, 0.6, 0.2] },
    { p: [0.1, 0.13, 0.17], r: 0.054, s: [1.15, 0.8, 0.95], rot: [-0.2, -0.5, 0.3] },
    { p: [0.01, 0.29, -0.12], r: 0.052, s: [1.2, 0.75, 0.9], rot: [0.25, 0.7, -0.15] },
    { p: [-0.16, 0.22, -0.07], r: 0.05, s: [1.1, 0.8, 1.0], rot: [-0.3, -0.2, 0.25] },
  ];
  nuggets.forEach((n, idx) => {
    const m = new THREE.Mesh(
      createRockGeo({ radius: n.r, detail: 0, seed: 520 + idx, sx: n.s[0], sy: n.s[1], sz: n.s[2], crag: 0.26, flattenBottom: false }),
      goldMat
    );
    m.position.set(...n.p);
    m.rotation.set(...n.rot);
    g.add(m);
  });

  return finalizeGroundedGroup(g);
}

/**
 * #044 Silicate Quartz (`ore_quartz`)
 * Compact grey granite matrix base sprouting a dramatic radiating crown of 7 slender,
 * pointed hexagonal translucent rose-pink quartz crystal spires.
 */
function buildOreQuartz(): THREE.Group {
  const g = new THREE.Group();

  const graniteMat = new THREE.MeshStandardMaterial({
    color: '#6e747a',
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true,
  });
  const pinkCrystalMat = new THREE.MeshStandardMaterial({
    color: '#f29ed0',
    roughness: 0.12,
    metalness: 0.08,
    emissive: '#d6479e',
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
  });
  const deepCrystalMat = new THREE.MeshStandardMaterial({
    color: '#db74b4',
    roughness: 0.16,
    metalness: 0.1,
    emissive: '#b83286',
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.92,
    flatShading: true,
  });

  // Compact rough granite matrix base
  const baseRock = new THREE.Mesh(
    createRockGeo({ radius: 0.17, detail: 1, seed: 601, sx: 1.25, sy: 0.56, sz: 1.08, crag: 0.28 }),
    graniteMat
  );
  baseRock.position.set(0, 0.07, 0);
  g.add(baseRock);

  // 7 radiating hexagonal rose-pink quartz crystal spires
  const spires: Array<{
    rb: number;
    h: number;
    p: [number, number, number];
    r: [number, number, number];
    deep?: boolean;
  }> = [
    // Tall central hero spire
    { rb: 0.068, h: 0.4, p: [0.01, 0.08, -0.01], r: [0.06, 0.2, -0.08] },
    // Left angled tall spire
    { rb: 0.056, h: 0.33, p: [-0.06, 0.07, 0.01], r: [0.12, 0.5, 0.38], deep: true },
    // Right angled spire
    { rb: 0.054, h: 0.28, p: [0.08, 0.07, 0.02], r: [0.14, -0.4, -0.44] },
    // Rear-left spire
    { rb: 0.048, h: 0.27, p: [-0.04, 0.07, -0.07], r: [-0.32, 0.8, 0.22] },
    // Rear-right spire
    { rb: 0.046, h: 0.24, p: [0.07, 0.07, -0.06], r: [-0.36, -0.7, -0.26], deep: true },
    // Front low flanking crystals
    { rb: 0.044, h: 0.2, p: [-0.09, 0.06, 0.08], r: [0.44, 0.3, 0.42], deep: true },
    { rb: 0.042, h: 0.19, p: [0.06, 0.06, 0.09], r: [0.46, -0.2, -0.32] },
  ];
  for (const sp of spires) {
    const m = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: sp.rb, radiusTop: sp.rb * 0.88, height: sp.h, sides: 6, tipRatio: 0.26 }),
      sp.deep ? deepCrystalMat : pinkCrystalMat
    );
    m.position.set(...sp.p);
    m.rotation.set(...sp.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #048 Sulfuric Brimstone (`ore_brimstone`)
 * Vivid canary-yellow waxy translucent orthorhombic sulfur crystal mass built from
 * chunky interlocking blocky crystals with small dark volcanic host rock glimpses underneath.
 */
function buildOreBrimstone(): THREE.Group {
  const g = new THREE.Group();

  const volcanicMat = new THREE.MeshStandardMaterial({
    color: '#2d3138',
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const sulfurBrightMat = new THREE.MeshStandardMaterial({
    color: '#f5e633',
    roughness: 0.24,
    metalness: 0.04,
    emissive: '#c4a800',
    emissiveIntensity: 0.24,
    flatShading: true,
  });
  const sulfurDeepMat = new THREE.MeshStandardMaterial({
    color: '#d9be14',
    roughness: 0.28,
    metalness: 0.04,
    emissive: '#998200',
    emissiveIntensity: 0.16,
    flatShading: true,
  });

  // Peeking dark volcanic rock base core
  const baseRock = new THREE.Mesh(
    createRockGeo({ radius: 0.18, detail: 1, seed: 701, sx: 1.2, sy: 0.65, sz: 1.0, crag: 0.25 }),
    volcanicMat
  );
  baseRock.position.set(0, 0.1, 0);
  g.add(baseRock);

  // 9 chunky interlocking orthorhombic sulfur crystal blocks & truncated prisms
  const chunks: Array<{
    p: [number, number, number];
    rb: number;
    h: number;
    r: [number, number, number];
    deep?: boolean;
  }> = [
    { p: [0.02, 0.08, -0.02], rb: 0.11, h: 0.28, r: [0.12, 0.3, -0.14] },
    { p: [-0.09, 0.06, 0.03], rb: 0.095, h: 0.24, r: [0.22, 0.9, 0.34], deep: true },
    { p: [0.12, 0.06, 0.04], rb: 0.092, h: 0.22, r: [0.28, -0.6, -0.38] },
    { p: [-0.02, 0.07, 0.11], rb: 0.086, h: 0.21, r: [0.42, 0.2, 0.12] },
    { p: [-0.14, 0.05, -0.06], rb: 0.082, h: 0.19, r: [-0.24, 1.2, 0.45], deep: true },
    { p: [0.08, 0.07, -0.1], rb: 0.085, h: 0.22, r: [-0.32, -0.4, -0.22], deep: true },
    { p: [0.17, 0.04, -0.04], rb: 0.07, h: 0.17, r: [-0.15, -1.1, -0.52] },
    { p: [-0.08, 0.05, 0.13], rb: 0.07, h: 0.16, r: [0.55, 0.5, 0.32], deep: true },
    { p: [0.05, 0.05, 0.14], rb: 0.068, h: 0.15, r: [0.52, -0.3, -0.26] },
  ];
  for (const c of chunks) {
    const m = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: c.rb, radiusTop: c.rb * 0.92, height: c.h, sides: 5, tipRatio: 0.34 }),
      c.deep ? sulfurDeepMat : sulfurBrightMat
    );
    m.position.set(...c.p);
    m.rotation.set(...c.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #085 Cetinite Ore (`ore_cetinite`)
 * Craggy rust-terracotta red-orange laterite bauxite boulder peppered across its entire
 * upper face with gleaming bright silver-aluminum metallic cetinite nodules.
 */
function buildOreCetinite(): THREE.Group {
  const g = new THREE.Group();

  const lateriteMat = new THREE.MeshStandardMaterial({
    color: '#c95124',
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const deepClayMat = new THREE.MeshStandardMaterial({
    color: '#9c3a17',
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: '#eef5fc',
    roughness: 0.18,
    metalness: 0.48,
    emissive: '#4d5d70',
    emissiveIntensity: 0.28,
    flatShading: true,
  });

  const mainRock = new THREE.Mesh(
    createRockGeo({ radius: 0.21, detail: 1, seed: 801, sx: 1.24, sy: 0.82, sz: 1.04, crag: 0.36 }),
    lateriteMat
  );
  mainRock.position.set(0, 0.14, 0);
  g.add(mainRock);

  const shoulder = new THREE.Mesh(
    createRockGeo({ radius: 0.15, detail: 1, seed: 802, sx: 1.12, sy: 0.88, sz: 0.94, crag: 0.34 }),
    deepClayMat
  );
  shoulder.position.set(-0.1, 0.13, 0.07);
  g.add(shoulder);

  const rearRidge = new THREE.Mesh(
    createRockGeo({ radius: 0.14, detail: 1, seed: 803, sx: 1.05, sy: 0.92, sz: 0.96, crag: 0.32 }),
    lateriteMat
  );
  rearRidge.position.set(0.11, 0.15, -0.07);
  g.add(rearRidge);

  // 16 gleaming silver-white metallic cetinite nodules peppered proudly across the terracotta stone
  const flecks: Array<[number, number, number, number]> = [
    [0.03, 0.3, -0.02, 0.048],
    [-0.08, 0.26, 0.05, 0.045],
    [0.13, 0.26, -0.05, 0.044],
    [-0.01, 0.25, 0.13, 0.042],
    [0.18, 0.21, 0.07, 0.042],
    [-0.17, 0.2, 0.03, 0.042],
    [0.08, 0.2, 0.17, 0.04],
    [-0.12, 0.18, 0.16, 0.038],
    [0.03, 0.26, -0.15, 0.04],
    [-0.1, 0.23, -0.12, 0.038],
    [0.21, 0.15, -0.03, 0.036],
    [-0.22, 0.14, -0.05, 0.038],
    [0.13, 0.15, -0.15, 0.036],
    [-0.03, 0.14, 0.21, 0.036],
    [0.09, 0.28, 0.06, 0.038],
    [-0.04, 0.29, -0.08, 0.036],
  ];
  flecks.forEach(([x, y, z, r], idx) => {
    const f = new THREE.Mesh(
      createRockGeo({ radius: r, detail: 0, seed: 830 + idx, sx: 1.25, sy: 0.78, sz: 1.0, crag: 0.24, flattenBottom: false }),
      silverMat
    );
    f.position.set(x, y, z);
    f.rotation.set(idx * 0.7, idx * 1.1, idx * 0.4);
    g.add(f);
  });

  return finalizeGroundedGroup(g);
}

/**
 * #122 Isotope Ore (`ore_isotope`)
 * Pitch-black jagged uraninite rock split open by crisp, vivid branching radioactive
 * acid-lime crystalline fissure veins snaking between dark fractured rock chunks.
 */
function buildOreIsotope(): THREE.Group {
  const g = new THREE.Group();

  const pitchblendeMat = new THREE.MeshStandardMaterial({
    color: '#222830',
    roughness: 0.82,
    metalness: 0.22,
    flatShading: true,
  });
  const radVeinMat = new THREE.MeshStandardMaterial({
    color: '#88ff14',
    emissive: '#5ae600',
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.04,
    flatShading: true,
  });

  // Glowing radioactive core visible through crisp branching cracks between dark rock plates
  const radCore = new THREE.Mesh(
    createRockGeo({ radius: 0.188, detail: 1, seed: 901, sx: 1.12, sy: 0.86, sz: 1.0, crag: 0.24 }),
    radVeinMat
  );
  radCore.position.set(0, 0.14, 0);
  g.add(radCore);

  // 7 crisp jagged dark pitchblende rock plates framing the glowing chartreuse fissures
  const plates: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rot: [number, number, number] }> = [
    { p: [0.11, 0.2, -0.08], r: 0.125, s: [1.12, 0.92, 0.92], rot: [0.2, 0.3, -0.2] },
    { p: [-0.11, 0.19, -0.06], r: 0.122, s: [1.08, 0.9, 0.96], rot: [-0.2, 0.8, 0.2] },
    { p: [0.02, 0.14, 0.13], r: 0.12, s: [1.15, 0.84, 0.88], rot: [0.3, -0.4, 0.1] },
    { p: [-0.14, 0.11, 0.09], r: 0.108, s: [1.02, 0.82, 0.92], rot: [-0.1, 1.2, -0.2] },
    { p: [0.15, 0.11, 0.07], r: 0.108, s: [1.05, 0.8, 0.92], rot: [0.2, -0.9, 0.25] },
    { p: [-0.02, 0.26, -0.03], r: 0.095, s: [1.08, 0.68, 0.92], rot: [-0.15, 0.4, 0.15] },
    { p: [0.04, 0.15, -0.15], r: 0.105, s: [1.06, 0.84, 0.88], rot: [0.18, -0.2, 0.25] },
  ];
  plates.forEach((pl, idx) => {
    const m = new THREE.Mesh(
      createRockGeo({ radius: pl.r, detail: 1, seed: 910 + idx, sx: pl.s[0], sy: pl.s[1], sz: pl.s[2], crag: 0.3 }),
      pitchblendeMat
    );
    m.position.set(...pl.p);
    m.rotation.set(...pl.rot);
    g.add(m);
  });

  // Crisp glowing radioactive crystal veins nestled cleanly in the surface clefts
  const ribs: Array<{ p: [number, number, number]; s: [number, number, number]; r: [number, number, number] }> = [
    { p: [0.01, 0.27, 0.06], s: [0.15, 0.036, 0.036], r: [0.22, 0.45, -0.28] },
    { p: [-0.08, 0.24, 0.04], s: [0.14, 0.034, 0.034], r: [-0.32, -0.7, 0.42] },
    { p: [0.11, 0.22, 0.04], s: [0.13, 0.034, 0.034], r: [0.35, 0.8, -0.35] },
    { p: [0.03, 0.17, 0.19], s: [0.12, 0.032, 0.032], r: [0.1, 0.2, 0.55] },
  ];
  for (const rb of ribs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(rb.s[0], rb.s[1], rb.s[2]), radVeinMat);
    m.position.set(...rb.p);
    m.rotation.set(...rb.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #133 Anomalous Matter (`ore_anomaly`)
 * Tall, sharp-peaked jagged dark indigo-obsidian monolith cleaved by glowing electric-violet
 * geometric spatial rift fissures embedded flush between fractured obsidian plates.
 */
function buildOreAnomaly(): THREE.Group {
  const g = new THREE.Group();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#2a2f42',
    roughness: 0.2,
    metalness: 0.44,
    emissive: '#120e24',
    emissiveIntensity: 0.25,
    flatShading: true,
  });
  const riftMat = new THREE.MeshStandardMaterial({
    color: '#e096ff',
    emissive: '#a855f7',
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.08,
    flatShading: true,
  });

  // Glowing electric-violet inner rift crystal core peeking strictly through geometric cleavages
  const riftCore = new THREE.Mesh(
    createCrystalSpireGeo({ radiusBottom: 0.155, radiusTop: 0.122, height: 0.44, sides: 6, tipRatio: 0.36 }),
    riftMat
  );
  riftCore.position.set(0.01, 0.02, 0);
  riftCore.rotation.set(0.06, 0.35, -0.2);
  g.add(riftCore);

  // Fractured dark obsidian shell plates slightly separated around the glowing rift core
  // so sharp electric-violet spatial cracks shine cleanly through every cleavage line (zero sticking-out bars!)
  const shards: Array<{
    rb: number;
    h: number;
    sides: number;
    p: [number, number, number];
    r: [number, number, number];
  }> = [
    // Upper peak cap slightly offset along cleavage plane
    { rb: 0.115, h: 0.24, sides: 6, p: [0.055, 0.23, -0.01], r: [0.08, 0.35, -0.22] },
    // Front-left lower cleaved obsidian plate
    { rb: 0.13, h: 0.31, sides: 5, p: [-0.055, 0.015, 0.055], r: [0.14, -0.35, 0.16] },
    // Front-right cleaved obsidian plate
    { rb: 0.122, h: 0.29, sides: 5, p: [0.085, 0.015, 0.045], r: [0.08, 0.55, -0.3] },
    // Rear-left tall obsidian flank
    { rb: 0.125, h: 0.35, sides: 5, p: [-0.04, 0.015, -0.06], r: [-0.1, 0.9, 0.12] },
    // Rear-right obsidian shoulder
    { rb: 0.118, h: 0.3, sides: 5, p: [0.08, 0.015, -0.055], r: [-0.14, -0.5, -0.28] },
  ];
  for (const sh of shards) {
    const m = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: sh.rb, radiusTop: sh.rb * 0.82, height: sh.h, sides: sh.sides, tipRatio: 0.36 }),
      obsidianMat
    );
    m.position.set(...sh.p);
    m.rotation.set(...sh.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// Precision Industrial Bar / Extrusion Helpers
// ---------------------------------------------------------------------------

/**
 * Builds a cast-metal trapezoidal smelter ingot bar (wider flat base, angled side bevels,
 * narrower flat top deck) centered horizontally with its flat underside resting at `y = 0`.
 */
function createTrapezoidBarGeo(opts: {
  botW: number;
  topW: number;
  height: number;
  botL: number;
  topL: number;
}): THREE.BufferGeometry {
  const { botW, topW, height, botL, topL } = opts;
  const bw = botW * 0.5;
  const tw = topW * 0.5;
  const bl = botL * 0.5;
  const tl = topL * 0.5;

  // 8 corner vertices of the frustum bar
  const v = [
    new THREE.Vector3(-bw, 0, -bl), // 0: bot back-left
    new THREE.Vector3(bw, 0, -bl), // 1: bot back-right
    new THREE.Vector3(bw, 0, bl), // 2: bot front-right
    new THREE.Vector3(-bw, 0, bl), // 3: bot front-left
    new THREE.Vector3(-tw, height, -tl), // 4: top back-left
    new THREE.Vector3(tw, height, -tl), // 5: top back-right
    new THREE.Vector3(tw, height, tl), // 6: top front-right
    new THREE.Vector3(-tw, height, tl), // 7: top front-left
  ];

  const pos: number[] = [];
  const pushQuad = (a: number, b: number, c: number, d: number) => {
    const va = v[a], vb = v[b], vc = v[c], vd = v[d];
    pos.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z);
    pos.push(va.x, va.y, va.z, vc.x, vc.y, vc.z, vd.x, vd.y, vd.z);
  };

  pushQuad(4, 7, 6, 5); // Top (+Y)
  pushQuad(0, 1, 2, 3); // Bottom (-Y)
  pushQuad(3, 2, 6, 7); // Front (+Z)
  pushQuad(1, 0, 4, 5); // Back (-Z)
  pushQuad(2, 1, 5, 6); // Right (+X)
  pushQuad(0, 3, 7, 4); // Left (-X)

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// INGOTS (6 Bespoke Cast-Metal Marathon Smelter Bars)
// ---------------------------------------------------------------------------

/**
 * #008 Ferrite Ingot (`ingot_ferrite`)
 * Brushed cool silver-steel trapezoidal smelter bar with twin machined top recessed grooves.
 */
function buildIngotFerrite(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#bac6d4',
    roughness: 0.28,
    metalness: 0.5,
    emissive: '#222b38',
    emissiveIntensity: 0.16,
    flatShading: true,
  });
  const grooveMat = new THREE.MeshStandardMaterial({
    color: '#6d7a8a',
    roughness: 0.42,
    metalness: 0.48,
  });

  const bar = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.25, topW: 0.19, height: 0.135, botL: 0.54, topL: 0.48 }),
    steelMat
  );
  g.add(bar);

  // Twin longitudinal machined grooves across top deck
  for (const gz of [-0.11, 0.11]) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.014, 0.17), grooveMat);
    groove.position.set(0, 0.134, gz);
    g.add(groove);
  }
  const stamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.04), grooveMat);
  stamp.position.set(-0.04, 0.134, 0.2);
  g.add(stamp);

  return finalizeGroundedGroup(g);
}

/**
 * #009 Cuprite Ingot (`ingot_cuprite`)
 * Rich warm hammered copper trapezoidal bar bound around its waist by a matte black industrial strap.
 */
function buildIngotCuprite(): THREE.Group {
  const g = new THREE.Group();
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#e58852',
    roughness: 0.24,
    metalness: 0.52,
    emissive: '#6e2e0c',
    emissiveIntensity: 0.22,
    flatShading: true,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: '#1b1f26',
    roughness: 0.72,
    metalness: 0.18,
  });
  const markMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.4,
    metalness: 0.1,
  });

  const bar = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.26, topW: 0.195, height: 0.145, botL: 0.54, topL: 0.47 }),
    copperMat
  );
  g.add(bar);

  // Matte black waist band wrapping tightly over the trapezoidal cross-section
  const strap = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.272, topW: 0.207, height: 0.154, botL: 0.072, topL: 0.072 }),
    strapMat
  );
  g.add(strap);

  const crossMark = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.012), markMat);
  crossMark.position.set(0, 0.155, 0);
  g.add(crossMark);
  const crossMark2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.032), markMat);
  crossMark2.position.set(0, 0.155, 0);
  g.add(crossMark2);

  return finalizeGroundedGroup(g);
}

/**
 * #029 Traxus Steel Ingot (`ingot_trax_steel`)
 * Heavy dark blued-gunmetal steel ingot with a deep rectangular cast top trough
 * and Traxus safety-orange stencil mark on its beveled side flank.
 */
function buildIngotTraxSteel(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#637184',
    roughness: 0.3,
    metalness: 0.54,
    emissive: '#171e29',
    emissiveIntensity: 0.2,
    flatShading: true,
  });
  const troughMat = new THREE.MeshStandardMaterial({
    color: '#2c3440',
    roughness: 0.48,
    metalness: 0.48,
  });
  const traxOrangeMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#c2410c',
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });

  const bar = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.27, topW: 0.2, height: 0.15, botL: 0.56, topL: 0.48 }),
    steelMat
  );
  g.add(bar);

  // Raised perimeter rim framing the cast top trough
  const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.02, 0.36), steelMat);
  rimL.position.set(-0.075, 0.155, 0);
  g.add(rimL);
  const rimR = rimL.clone();
  rimR.position.x = 0.075;
  g.add(rimR);
  const rimF = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.035), steelMat);
  rimF.position.set(0, 0.155, 0.18);
  g.add(rimF);
  const rimB = rimF.clone();
  rimB.position.z = -0.18;
  g.add(rimB);

  const trough = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.32), troughMat);
  trough.position.set(0, 0.151, 0);
  g.add(trough);

  // Iconic Traxus orange flank stencil badges
  for (const sx of [-1, 1]) {
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, 0.048), traxOrangeMat);
    pip.position.set(sx * 0.122, 0.068, 0.16);
    pip.rotation.z = sx * 0.22;
    g.add(pip);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #041 Aurelite Ingot (`ingot_aurelite`)
 * Gleaming 24k metallic gold precision bullion bar with crisp beveled edges and sleek top facet.
 */
function buildIngotAurelite(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fad04c',
    roughness: 0.18,
    metalness: 0.54,
    emissive: '#8f6300',
    emissiveIntensity: 0.28,
    flatShading: true,
  });
  const bevelGoldMat = new THREE.MeshStandardMaterial({
    color: '#ffe07d',
    roughness: 0.14,
    metalness: 0.5,
    emissive: '#9c6d00',
    emissiveIntensity: 0.24,
    flatShading: true,
  });

  const bar = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.255, topW: 0.19, height: 0.142, botL: 0.55, topL: 0.48 }),
    goldMat
  );
  g.add(bar);

  const crown = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.18, topW: 0.155, height: 0.016, botL: 0.46, topL: 0.43 }),
    bevelGoldMat
  );
  crown.position.y = 0.142;
  g.add(crown);

  return finalizeGroundedGroup(g);
}

/**
 * #089 Cetinite Ingot (`ingot_cetinite`)
 * Bright aerospace anodized white-silver titanium/cetinite bar with precision recessed top slot.
 */
function buildIngotCetinite(): THREE.Group {
  const g = new THREE.Group();
  const cetMat = new THREE.MeshStandardMaterial({
    color: '#eef4fb',
    roughness: 0.18,
    metalness: 0.46,
    emissive: '#3e4c5e',
    emissiveIntensity: 0.24,
    flatShading: true,
  });
  const recessMat = new THREE.MeshStandardMaterial({
    color: '#a9b7c9',
    roughness: 0.34,
    metalness: 0.46,
  });

  const bar = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.255, topW: 0.19, height: 0.14, botL: 0.55, topL: 0.48 }),
    cetMat
  );
  g.add(bar);

  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.31), recessMat);
  slot.position.set(0, 0.139, -0.02);
  g.add(slot);

  return finalizeGroundedGroup(g);
}

/**
 * #140 Jjaro Alloy Ingot (`ingot_jjaro`)
 * Stepped iridescent dark violet-indigo metallic alien alloy monolith bar with
 * machined lower skirt flanges and razor-thin glowing violet-magenta trim lines.
 */
function buildIngotJjaro(): THREE.Group {
  const g = new THREE.Group();
  const jjaroTopMat = new THREE.MeshStandardMaterial({
    color: '#795ea8',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#2e1b52',
    emissiveIntensity: 0.32,
    flatShading: true,
  });
  const jjaroBaseMat = new THREE.MeshStandardMaterial({
    color: '#3c2e5c',
    roughness: 0.28,
    metalness: 0.52,
    emissive: '#1e1238',
    emissiveIntensity: 0.26,
    flatShading: true,
  });
  const glowTrimMat = new THREE.MeshStandardMaterial({
    color: '#e59cff',
    emissive: '#c040ff',
    emissiveIntensity: 1.55,
    roughness: 0.18,
  });

  // Stepped lower armor skirt
  const skirt = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.28, topW: 0.26, height: 0.068, botL: 0.57, topL: 0.55 }),
    jjaroBaseMat
  );
  g.add(skirt);

  // Upper beveled violet-metallic crown bar
  const crown = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.245, topW: 0.185, height: 0.095, botL: 0.53, topL: 0.46 }),
    jjaroTopMat
  );
  crown.position.y = 0.066;
  g.add(crown);

  // Glowing magenta-violet precision trim lines embedded along both side flanks
  for (const sx of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.49), glowTrimMat);
    trim.position.set(sx * 0.132, 0.068, 0);
    g.add(trim);
  }
  const endTrimF = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.014), glowTrimMat);
  endTrimF.position.set(0, 0.068, 0.278);
  g.add(endTrimF);

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BIOMASS & BIOTECH SPECIMENS (8 Unique Organic & NuCaloric/Sekiguchi Models)
// ---------------------------------------------------------------------------

/**
 * #004 Raw Biomass (`bio_raw`)
 * Tied bundle of gnarled dark woody branches cinched around the waist by a black zip-tie strap
 * with a crisp white industrial barcode tag.
 */
function buildBioRaw(): THREE.Group {
  const g = new THREE.Group();
  const woodMats = [
    new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92, metalness: 0.02, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#523927', roughness: 0.94, metalness: 0.02, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#7d5b40', roughness: 0.9, metalness: 0.02, flatShading: true }),
  ];
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.65, metalness: 0.2 });
  const tagMat = new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.42, metalness: 0.05 });

  // 11 varied gnarled woody sticks bundled together
  const sticks: Array<{ r: number; len: number; y: number; x: number; rx: number; rz: number; m: number }> = [
    { r: 0.032, len: 0.54, y: 0.065, x: 0.0, rx: 0.04, rz: 0.03, m: 0 },
    { r: 0.028, len: 0.52, y: 0.052, x: -0.055, rx: -0.05, rz: 0.08, m: 1 },
    { r: 0.03, len: 0.5, y: 0.055, x: 0.055, rx: 0.06, rz: -0.07, m: 2 },
    { r: 0.026, len: 0.49, y: 0.11, x: -0.032, rx: 0.08, rz: -0.06, m: 2 },
    { r: 0.027, len: 0.51, y: 0.115, x: 0.038, rx: -0.06, rz: 0.05, m: 1 },
    { r: 0.022, len: 0.48, y: 0.09, x: -0.085, rx: 0.1, rz: 0.11, m: 0 },
    { r: 0.023, len: 0.47, y: 0.092, x: 0.085, rx: -0.09, rz: -0.1, m: 1 },
    { r: 0.022, len: 0.53, y: 0.15, x: 0.0, rx: -0.04, rz: 0.02, m: 0 },
    { r: 0.019, len: 0.46, y: 0.145, x: -0.048, rx: 0.09, rz: 0.08, m: 2 },
    { r: 0.02, len: 0.47, y: 0.14, x: 0.052, rx: -0.08, rz: -0.09, m: 0 },
    { r: 0.024, len: 0.49, y: 0.035, x: 0.01, rx: 0.02, rz: -0.04, m: 1 },
  ];
  for (const st of sticks) {
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(st.r * 0.85, st.r, st.len, 6), woodMats[st.m]);
    twig.rotation.set(Math.PI / 2 + st.rx, st.rz, 0);
    twig.position.set(st.x, st.y, 0);
    g.add(twig);
  }

  // Black nylon cinch-strap binding the center of the bundle
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 16), strapMat);
  band.position.set(0, 0.098, 0);
  band.scale.set(1.08, 0.82, 1.35);
  g.add(band);

  // Crisp white Marathon barcode inventory tag hanging from the tie strap
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.09, 0.01), tagMat);
  tag.position.set(0.125, 0.068, 0.025);
  tag.rotation.set(0.15, 0.4, -0.35);
  g.add(tag);

  return finalizeGroundedGroup(g);
}

/**
 * #005 Sparkleaf Flora (`bio_sparkleaf`)
 * Bushy botanical Tau-Ceti leafy sprig with woody stem and layered pointed deep-emerald waxy leaves.
 */
function buildBioSparkleaf(): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: '#5c4732', roughness: 0.88 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: '#2f7a38', roughness: 0.36, metalness: 0.06, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: '#3f9646', roughness: 0.32, metalness: 0.06, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: '#21592a', roughness: 0.4, metalness: 0.05, side: THREE.DoubleSide }),
  ];

  // Pointed botanical leaf blade shape
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.068, 0.075, 0.052, 0.165);
  leafShape.quadraticCurveTo(0.022, 0.22, 0, 0.255);
  leafShape.quadraticCurveTo(-0.022, 0.22, -0.052, 0.165);
  leafShape.quadraticCurveTo(-0.068, 0.075, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: 0.008, bevelEnabled: false });
  leafGeo.center();
  leafGeo.translate(0, 0.12, 0);

  // Main angled woody stem
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.34, 6), stemMat);
  stem.position.set(0, 0.12, 0);
  stem.rotation.z = -0.35;
  g.add(stem);

  // 11 radiating pointed waxy leaves fanning upward and outward
  const leaves: Array<{ p: [number, number, number]; r: [number, number, number]; s: number; m: number }> = [
    { p: [0.02, 0.16, 0.0], r: [0.22, 0.1, -0.25], s: 1.05, m: 1 },
    { p: [-0.01, 0.14, 0.02], r: [0.58, -0.45, 0.55], s: 1.0, m: 0 },
    { p: [0.05, 0.13, -0.02], r: [-0.45, 0.65, -0.68], s: 0.96, m: 0 },
    { p: [-0.03, 0.11, -0.03], r: [-0.52, -0.8, 0.45], s: 0.95, m: 2 },
    { p: [0.04, 0.1, 0.04], r: [0.72, 0.55, -0.52], s: 0.92, m: 1 },
    { p: [-0.05, 0.08, 0.02], r: [0.85, -0.95, 0.8], s: 0.88, m: 2 },
    { p: [0.07, 0.08, -0.03], r: [-0.78, 0.95, -0.85], s: 0.88, m: 0 },
    { p: [0.0, 0.09, 0.06], r: [0.95, 0.12, 0.18], s: 0.85, m: 1 },
    { p: [-0.01, 0.09, -0.06], r: [-0.92, -0.18, -0.22], s: 0.84, m: 2 },
    { p: [0.06, 0.17, 0.02], r: [0.32, 0.85, -0.45], s: 0.82, m: 1 },
    { p: [-0.04, 0.16, 0.01], r: [0.28, -0.82, 0.48], s: 0.8, m: 0 },
  ];
  for (const lf of leaves) {
    const m = new THREE.Mesh(leafGeo, leafMats[lf.m]);
    m.position.set(...lf.p);
    m.rotation.set(...lf.r);
    m.scale.setScalar(lf.s);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #006 Unstable Biomass (`bio_unstable`)
 * Compressed dark olive-green organic mulch brick vacuum-sealed inside a glossy translucent
 * polymer pouch with crimped side seal flanges.
 */
function buildBioUnstable(): THREE.Group {
  const g = new THREE.Group();
  const mulchMat = new THREE.MeshStandardMaterial({
    color: '#384a22',
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const veinMat = new THREE.MeshStandardMaterial({
    color: '#88c425',
    emissive: '#4d7c0f',
    emissiveIntensity: 0.42,
    roughness: 0.6,
  });
  const filmMat = new THREE.MeshStandardMaterial({
    color: '#e6eff8',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.34,
  });
  const sealMat = new THREE.MeshStandardMaterial({
    color: '#dce6f0',
    roughness: 0.22,
    metalness: 0.1,
    transparent: true,
    opacity: 0.56,
  });

  // Compressed organic biomass block inside
  const block = new THREE.Mesh(
    createRockGeo({ radius: 0.18, detail: 1, seed: 1101, sx: 1.38, sy: 0.58, sz: 0.96, crag: 0.14 }),
    mulchMat
  );
  block.position.set(0, 0.095, 0);
  g.add(block);

  // Subtle fibrous acid-lime organic strands visible through the vacuum film
  for (let i = 0; i < 4; i++) {
    const strand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.018), veinMat);
    strand.position.set(0, 0.13 + (i % 2) * 0.022, -0.09 + i * 0.06);
    strand.rotation.y = (i - 1.5) * 0.18;
    g.add(strand);
  }

  // Glossy clear vacuum-film wrap hugging the brick
  const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.185, 0.34), filmMat);
  wrap.position.set(0, 0.095, 0);
  g.add(wrap);

  // Crimped heat-sealed film edge flanges on both ends
  for (const sx of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.012, 0.36), sealMat);
    flap.position.set(sx * 0.255, 0.055, 0);
    flap.rotation.z = sx * -0.18;
    g.add(flap);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #020 Biostrip Mesh (`part_biostrip`)
 * Folded pale acid-lime woven synthetic bio-fabric cloth pad clamped at the top edge
 * by a crisp chalk-white Swiss-labeled header strip.
 */
function buildPartBiostrip(): THREE.Group {
  const g = new THREE.Group();
  const fabricMat = new THREE.MeshStandardMaterial({
    color: '#a8cf5c',
    roughness: 0.78,
    metalness: 0.04,
  });
  const weaveDarkMat = new THREE.MeshStandardMaterial({
    color: '#82a83c',
    roughness: 0.82,
    metalness: 0.04,
  });
  const headerMat = new THREE.MeshStandardMaterial({
    color: '#edf2f7',
    roughness: 0.32,
    metalness: 0.08,
  });
  const inkMat = new THREE.MeshStandardMaterial({ color: '#1e242c', roughness: 0.5 });

  // Folded double-layer woven bio-mesh pad
  const padBot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.036, 0.44), weaveDarkMat);
  padBot.position.set(0, 0.018, 0.02);
  g.add(padBot);

  const padTop = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.038, 0.43), fabricMat);
  padTop.position.set(0, 0.056, 0.01);
  g.add(padTop);

  // Rounded folded cloth front crease
  const foldRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.375, 10), fabricMat);
  foldRoll.rotation.z = Math.PI / 2;
  foldRoll.position.set(0, 0.038, 0.225);
  g.add(foldRoll);

  // Subtle woven rib lines across top surface
  for (let i = -4; i <= 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.006, 0.01), weaveDarkMat);
    rib.position.set(0, 0.077, i * 0.042);
    g.add(rib);
  }

  // Crisp chalk-white Swiss barcode clamping header bar
  const header = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.055, 0.09), headerMat);
  header.position.set(0, 0.054, -0.195);
  g.add(header);

  for (const bx of [-0.11, -0.08, -0.05, 0.08, 0.11]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.04), inkMat);
    bar.position.set(bx, 0.084, -0.195);
    g.add(bar);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #053 Anomalous Catalyst (`bio_catalyst`)
 * Brushed-steel circular containment pedestal cradling a radiant cluster of 6 luminous
 * emerald-green translucent crystal spires.
 */
function buildBioCatalyst(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#b4c0cf',
    roughness: 0.28,
    metalness: 0.52,
    emissive: '#1e2836',
    emissiveIntensity: 0.15,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#525d6b',
    roughness: 0.38,
    metalness: 0.5,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#2cf57a',
    emissive: '#10b954',
    emissiveIntensity: 1.05,
    roughness: 0.14,
    metalness: 0.06,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
  });
  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: '#a7ffcb',
    emissive: '#22ff7a',
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });

  // Heavy machined circular titanium specimen pedestal
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.2, 0.085, 20), baseMat);
  plinth.position.y = 0.0425;
  g.add(plinth);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 20), baseMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.095;
  g.add(rim);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.04, 16), collarMat);
  socket.position.y = 0.085;
  g.add(socket);

  // Glowing inner heart crystal
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), coreGlowMat);
  heart.position.y = 0.22;
  g.add(heart);

  // 6 radiant emerald crystal spires sprouting from the pedestal
  const spires: Array<{ rb: number; h: number; p: [number, number, number]; r: [number, number, number] }> = [
    { rb: 0.072, h: 0.36, p: [0, 0.09, 0], r: [0.04, 0.2, -0.05] },
    { rb: 0.056, h: 0.28, p: [-0.07, 0.09, 0.03], r: [0.22, 0.5, 0.36] },
    { rb: 0.054, h: 0.26, p: [0.07, 0.09, 0.03], r: [0.18, -0.4, -0.38] },
    { rb: 0.052, h: 0.27, p: [-0.04, 0.09, -0.07], r: [-0.3, 0.9, 0.2] },
    { rb: 0.05, h: 0.25, p: [0.05, 0.09, -0.06], r: [-0.28, -0.7, -0.26] },
    { rb: 0.046, h: 0.21, p: [0.01, 0.09, 0.08], r: [0.42, 0.1, 0.05] },
  ];
  for (const sp of spires) {
    const m = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: sp.rb, radiusTop: sp.rb * 0.84, height: sp.h, sides: 6, tipRatio: 0.3 }),
      crystalMat
    );
    m.position.set(...sp.p);
    m.rotation.set(...sp.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #055 UESC Salvage Tissue (`bio_tissue`)
 * Clear medical vacuum specimen pouch with a crisp chalk-white top label header
 * containing a chunky dark forest-green organic tissue mass inside.
 */
function buildBioTissue(): THREE.Group {
  const g = new THREE.Group();
  const tissueMat = new THREE.MeshStandardMaterial({
    color: '#185e3a',
    roughness: 0.72,
    metalness: 0.06,
    flatShading: true,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: '#e8f1fa',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
  });
  const headerMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.34 });
  const inkMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.5 });

  // Outer flat translucent sterile specimen bag
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.052, 0.5), pouchMat);
  bag.position.set(0, 0.028, 0);
  g.add(bag);

  // White sealed top clinical header strip + barcode ticks
  const header = new THREE.Mesh(new THREE.BoxGeometry(0.422, 0.056, 0.1), headerMat);
  header.position.set(0, 0.03, -0.2);
  g.add(header);
  for (const bx of [-0.14, -0.1, -0.06, 0.09, 0.12, 0.15]) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.036), inkMat);
    mark.position.set(bx, 0.06, -0.2);
    g.add(mark);
  }

  // Bulging dark emerald organic tissue specimen inside the pouch
  const specimen = new THREE.Mesh(
    createRockGeo({ radius: 0.145, detail: 1, seed: 1201, sx: 1.15, sy: 0.45, sz: 1.12, crag: 0.24 }),
    tissueMat
  );
  specimen.position.set(0, 0.048, 0.045);
  g.add(specimen);

  return finalizeGroundedGroup(g);
}

/**
 * #056 Genetic Telemetry Capsule (`bio_dna_cap`)
 * Horizontal borosilicate glass containment tube with chunky white ceramic Marathon end-caps
 * revealing a luminous emerald-green double-helix DNA strand suspended inside.
 */
function buildBioDnaCap(): THREE.Group {
  const g = new THREE.Group();
  const whiteCapMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.26, metalness: 0.12 });
  const darkRingMat = new THREE.MeshStandardMaterial({ color: '#1e242e', roughness: 0.5, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#d8f8ee',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.32,
  });
  const dnaMat = new THREE.MeshStandardMaterial({
    color: '#34ff85',
    emissive: '#10d964',
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });

  // Horizontal containment cylinder along Z axis
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.38, 16), glassMat);
  tube.rotation.x = Math.PI / 2;
  tube.position.y = 0.115;
  g.add(tube);

  // Twin chunky white ceramic Marathon end-caps & dark rubber gaskets
  for (const sz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.09, 16), whiteCapMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, 0.115, sz * 0.22);
    g.add(cap);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.032, 16), darkRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.115, sz * 0.165);
    g.add(ring);
  }

  // Glowing emerald double-helix DNA rungs & twin helical strands inside the glass tube
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const t = (i / (steps - 1)) * 2 - 1;
    const z = t * 0.145;
    const angle = i * 0.68;
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.015, 0.015), dnaMat);
    rung.position.set(0, 0.115, z);
    rung.rotation.z = angle;
    g.add(rung);

    for (const side of [-1, 1]) {
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), dnaMat);
      node.position.set(Math.cos(angle) * side * 0.048, 0.115 + Math.sin(angle) * side * 0.048, z);
      g.add(node);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #057 Synthsilk Strand (`bio_synthsilk`)
 * Industrial chalk-white flanged bobbin spool tightly wound with glossy pale mint-sage
 * synthetic silk thread.
 */
function buildBioSynthsilk(): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.34, metalness: 0.08 });
  const holeMat = new THREE.MeshStandardMaterial({ color: '#242b34', roughness: 0.7 });
  const silkMat = new THREE.MeshStandardMaterial({
    color: '#a3d9bc',
    roughness: 0.32,
    metalness: 0.12,
    emissive: '#1e4231',
    emissiveIntensity: 0.14,
  });
  const silkRidgeMat = new THREE.MeshStandardMaterial({
    color: '#88c4a4',
    roughness: 0.38,
    metalness: 0.1,
  });

  // Slightly tilted industrial thread spool lying horizontally on belt
  const innerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.52, 16), coreMat);
  innerTube.rotation.x = Math.PI / 2;
  innerTube.position.y = 0.14;
  g.add(innerTube);

  for (const sz of [-1, 1]) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.015, 12), holeMat);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(0, 0.14, sz * 0.258);
    g.add(hole);
  }

  // Plump wound pale mint-sage synthsilk thread drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.138, 0.36, 20), silkMat);
  drum.rotation.x = Math.PI / 2;
  drum.position.y = 0.14;
  g.add(drum);

  // Subtle parallel thread-wind grooves
  for (let i = -3; i <= 3; i++) {
    const groove = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.008, 6, 20), silkRidgeMat);
    groove.position.set(0, 0.14, i * 0.048);
    g.add(groove);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// SOLID FUELS & POWER CELLS (5 Unique Marathon Energy Units)
// ---------------------------------------------------------------------------

/**
 * #007 Solid Biocell Fuel (`fuel_biocell`)
 * Sleek NuCaloric chalk-white & acid-lime rectangular fuel cell brick with matte dark louvered
 * end-caps and glowing acid-lime side charge strip.
 */
function buildFuelBiocell(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f7', roughness: 0.26, metalness: 0.1 });
  const limeMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    roughness: 0.28,
    metalness: 0.1,
    emissive: '#4d6b00',
    emissiveIntensity: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#d9ff4d',
    emissive: '#b8e617',
    emissiveIntensity: 1.5,
    roughness: 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#212730', roughness: 0.56, metalness: 0.35 });

  // Lower acid-lime NuCaloric chassis skirt
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.085, 0.44), limeMat);
  lowerBody.position.set(0, 0.044, 0);
  g.add(lowerBody);

  // Upper chalk-white glossy cowl
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.095, 0.43), whiteMat);
  upperBody.position.set(0, 0.125, 0);
  g.add(upperBody);

  // Dark louvered industrial end-caps
  for (const sz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.165, 0.065), darkMat);
    cap.position.set(0, 0.086, sz * 0.235);
    g.add(cap);
  }

  // Recessed glowing acid-lime charge slits on both side flanks
  for (const sx of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.24), darkMat);
    trim.position.set(sx * 0.136, 0.072, 0);
    g.add(trim);

    const led = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.02, 0.16), glowMat);
    led.position.set(sx * 0.139, 0.072, 0);
    g.add(led);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #049 Compacted Carbonite (`fuel_comp_carb`)
 * Heavy octagonal stack of 4 compressed dark charcoal-slate fuel wafers separated by
 * vivid crimson-red hazard spacer seams and bound tightly with matte black steel strapping.
 */
function buildFuelCompCarb(): THREE.Group {
  const g = new THREE.Group();
  const waferMat = new THREE.MeshStandardMaterial({
    color: '#434b57',
    roughness: 0.82,
    metalness: 0.16,
    flatShading: true,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#991b1b',
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#171b22', roughness: 0.45, metalness: 0.45 });

  // 4 stacked octagonal compressed carbonite wafers
  for (let i = 0; i < 4; i++) {
    const y = 0.036 + i * 0.074;
    const wafer = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.06, 8), waferMat);
    wafer.position.y = y;
    g.add(wafer);
    if (i < 3) {
      const seam = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.184, 0.016, 8), seamMat);
      seam.position.y = y + 0.037;
      g.add(seam);
    }
  }

  // Tight matte-black vertical strapping band binding the entire stack
  const strapTop = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.016, 0.39), strapMat);
  strapTop.position.y = 0.296;
  g.add(strapTop);
  for (const sz of [-1, 1]) {
    const strapSide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.305, 0.016), strapMat);
    strapSide.position.set(0, 0.148, sz * 0.186);
    g.add(strapSide);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #064 Carbide Coke (`part_coke`)
 * Clustered heap of porous, jagged dark graphite-charcoal metallurgical coke lumps.
 */
function buildPartCoke(): THREE.Group {
  const g = new THREE.Group();
  const mats = [
    new THREE.MeshStandardMaterial({ color: '#3b434f', roughness: 0.88, metalness: 0.18, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#2b323c', roughness: 0.9, metalness: 0.14, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#4d5766', roughness: 0.84, metalness: 0.22, flatShading: true }),
  ];

  const lumps: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rot: [number, number, number]; m: number; seed: number }> = [
    { p: [-0.04, 0.14, -0.04], r: 0.125, s: [1.1, 0.92, 1.0], rot: [0.2, 0.5, -0.2], m: 0, seed: 1301 },
    { p: [0.1, 0.12, -0.02], r: 0.115, s: [1.05, 0.88, 1.05], rot: [-0.2, -0.6, 0.2], m: 2, seed: 1302 },
    { p: [0.02, 0.1, 0.11], r: 0.11, s: [1.12, 0.86, 0.95], rot: [0.3, 0.8, 0.1], m: 1, seed: 1303 },
    { p: [-0.14, 0.08, 0.07], r: 0.095, s: [1.0, 0.82, 0.95], rot: [-0.1, 1.2, -0.2], m: 2, seed: 1304 },
    { p: [0.16, 0.07, 0.1], r: 0.085, s: [1.08, 0.78, 0.9], rot: [0.2, -0.4, 0.3], m: 0, seed: 1305 },
    { p: [0.0, 0.22, -0.01], r: 0.088, s: [1.05, 0.82, 0.95], rot: [-0.2, 0.3, 0.2], m: 1, seed: 1306 },
    { p: [-0.12, 0.07, -0.14], r: 0.085, s: [1.1, 0.76, 0.9], rot: [0.15, 0.9, -0.15], m: 0, seed: 1307 },
    { p: [0.08, 0.07, -0.15], r: 0.08, s: [1.0, 0.78, 1.0], rot: [-0.25, -0.9, 0.2], m: 1, seed: 1308 },
    { p: [-0.19, 0.05, -0.02], r: 0.068, s: [1.1, 0.72, 0.9], rot: [0.3, 0.1, 0.2], m: 2, seed: 1309 },
  ];
  for (const l of lumps) {
    const m = new THREE.Mesh(
      createRockGeo({ radius: l.r, detail: 1, seed: l.seed, sx: l.s[0], sy: l.s[1], sz: l.s[2], crag: 0.28 }),
      mats[l.m]
    );
    m.position.set(...l.p);
    m.rotation.set(...l.rot);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #095 Volt Battery (`fuel_volt_bat`)
 * Sleek CyberAcme chalk-white & gunmetal high-capacity industrial battery block with twin
 * gleaming copper terminal lugs and a segmented glowing cyan-teal charge bar on top.
 */
function buildFuelVoltBat(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.24, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#242b35', roughness: 0.45, metalness: 0.45 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#ee9248',
    roughness: 0.24,
    metalness: 0.52,
    emissive: '#6e330c',
    emissiveIntensity: 0.2,
  });
  const cyanLedMat = new THREE.MeshStandardMaterial({
    color: '#3cf2e3',
    emissive: '#06d6c4',
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });

  // Main sleek white & gunmetal battery housing
  const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.135, 0.44), darkMat);
  baseBlock.position.set(0, 0.068, -0.02);
  g.add(baseBlock);

  const whiteShell = new THREE.Mesh(new THREE.BoxGeometry(0.308, 0.125, 0.34), whiteMat);
  whiteShell.position.set(0, 0.075, -0.055);
  g.add(whiteShell);

  // Segmented glowing cyan-teal charge indicator bar inlaid along top deck
  const ledTrack = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.012, 0.25), darkMat);
  ledTrack.position.set(-0.065, 0.138, -0.055);
  g.add(ledTrack);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.014, 0.028), cyanLedMat);
    seg.position.set(-0.065, 0.141, -0.15 + i * 0.038);
    g.add(seg);
  }

  // Twin gleaming copper terminal lugs protruding out the front face
  for (const sx of [-0.082, 0.082]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.038, 0.095), copperMat);
    post.position.set(sx, 0.068, 0.22);
    g.add(post);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 10), copperMat);
    bolt.position.set(sx, 0.075, 0.245);
    g.add(bolt);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #152 Anomaly Power Matrix (`fuel_anom_mtx`)
 * Endgame chamfered dark obsidian & white structural containment cube housing a blazing
 * magenta-violet partitioned quantum energy core visible through all 6 windowed faces.
 */
function buildFuelAnomMtx(): THREE.Group {
  const g = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#1e222d',
    roughness: 0.32,
    metalness: 0.5,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: '#edf2f7',
    roughness: 0.24,
    metalness: 0.14,
  });
  const magentaCoreMat = new THREE.MeshStandardMaterial({
    color: '#f278ff',
    emissive: '#c026d3',
    emissiveIntensity: 1.75,
    roughness: 0.14,
  });

  const s = 0.36;
  const half = s * 0.5;
  const cy = half;

  // Blazing magenta-violet quantum core cube
  const core = new THREE.Mesh(new THREE.BoxGeometry(s * 0.78, s * 0.78, s * 0.78), magentaCoreMat);
  core.position.y = cy;
  g.add(core);

  // Dark obsidian 12-edge structural outer cage + white inner frame trim + face cross-mullions
  const bar = 0.052;
  const trim = 0.022;
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      // Vertical pillars
      const py = new THREE.Mesh(new THREE.BoxGeometry(bar, s, bar), obsidianMat);
      py.position.set(a * (half - bar * 0.45), cy, b * (half - bar * 0.45));
      g.add(py);
      // X-axis beams
      const px = new THREE.Mesh(new THREE.BoxGeometry(s, bar, bar), obsidianMat);
      px.position.set(0, cy + a * (half - bar * 0.45), b * (half - bar * 0.45));
      g.add(px);
      // Z-axis beams
      const pz = new THREE.Mesh(new THREE.BoxGeometry(bar, bar, s), obsidianMat);
      pz.position.set(a * (half - bar * 0.45), cy + b * (half - bar * 0.45), 0);
      g.add(pz);

      // Crisp chalk-white inner accent edge rails framing the glowing windows
      const wy = new THREE.Mesh(new THREE.BoxGeometry(trim, s * 0.84, trim), whiteTrimMat);
      wy.position.set(a * (half - bar * 0.78), cy, b * (half - bar * 0.78));
      g.add(wy);
      const wx = new THREE.Mesh(new THREE.BoxGeometry(s * 0.84, trim, trim), whiteTrimMat);
      wx.position.set(0, cy + a * (half - bar * 0.78), b * (half - bar * 0.78));
      g.add(wx);
      const wz = new THREE.Mesh(new THREE.BoxGeometry(trim, trim, s * 0.84), whiteTrimMat);
      wz.position.set(a * (half - bar * 0.78), cy + b * (half - bar * 0.78), 0);
      g.add(wz);
    }
  }

  // Fine dark cross-mullions subdividing each glowing magenta face into 4 quantum cells
  const mBar = 0.018;
  const mSpan = s * 0.82;
  for (const sign of [-1, 1]) {
    // Front/back crosses
    const fH = new THREE.Mesh(new THREE.BoxGeometry(mSpan, mBar, mBar), obsidianMat);
    fH.position.set(0, cy, sign * (half - 0.025));
    g.add(fH);
    const fV = new THREE.Mesh(new THREE.BoxGeometry(mBar, mSpan, mBar), obsidianMat);
    fV.position.set(0, cy, sign * (half - 0.025));
    g.add(fV);
    // Left/right crosses
    const sH = new THREE.Mesh(new THREE.BoxGeometry(mBar, mBar, mSpan), obsidianMat);
    sH.position.set(sign * (half - 0.025), cy, 0);
    g.add(sH);
    const sV = new THREE.Mesh(new THREE.BoxGeometry(mBar, mSpan, mBar), obsidianMat);
    sV.position.set(sign * (half - 0.025), cy, 0);
    g.add(sV);
  }
  // Top face cross-mullion
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(mSpan, mBar, mBar), obsidianMat);
  t1.position.set(0, s - 0.025, 0);
  g.add(t1);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(mBar, mBar, mSpan), obsidianMat);
  t2.position.set(0, s - 0.025, 0);
  g.add(t2);

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// Registry & Public API
// ---------------------------------------------------------------------------

const ITEM_BUILDERS: Partial<Record<ItemId, ItemBuilder>> = {
  // All 10 Raw Ores (Layers 0–8)
  ore_ferrite: buildOreFerrite,
  ore_cuprite: buildOreCuprite,
  ore_regolith: buildOreRegolith,
  ore_carbonite: buildOreCarbonite,
  ore_aurelite: buildOreAurelite,
  ore_quartz: buildOreQuartz,
  ore_brimstone: buildOreBrimstone,
  ore_cetinite: buildOreCetinite,
  ore_isotope: buildOreIsotope,
  ore_anomaly: buildOreAnomaly,

  // All 6 Cast-Metal Ingots (Layers 0–8)
  ingot_ferrite: buildIngotFerrite,
  ingot_cuprite: buildIngotCuprite,
  ingot_trax_steel: buildIngotTraxSteel,
  ingot_aurelite: buildIngotAurelite,
  ingot_cetinite: buildIngotCetinite,
  ingot_jjaro: buildIngotJjaro,

  // All 8 Biomass & Biotech Specimens (Layers 0–3)
  bio_raw: buildBioRaw,
  bio_sparkleaf: buildBioSparkleaf,
  bio_unstable: buildBioUnstable,
  part_biostrip: buildPartBiostrip,
  bio_catalyst: buildBioCatalyst,
  bio_tissue: buildBioTissue,
  bio_dna_cap: buildBioDnaCap,
  bio_synthsilk: buildBioSynthsilk,

  // All 5 Solid Fuels & Power Cells (Layers 0–8)
  fuel_biocell: buildFuelBiocell,
  fuel_comp_carb: buildFuelCompCarb,
  part_coke: buildPartCoke,
  fuel_volt_bat: buildFuelVoltBat,
  fuel_anom_mtx: buildFuelAnomMtx,
};

export function listCustomItemMeshIds(): ItemId[] {
  return Object.keys(ITEM_BUILDERS) as ItemId[];
}

export function hasCustomItemMesh(item: ItemId): boolean {
  return Boolean(ITEM_BUILDERS[item]);
}

/**
 * Returns a fresh cloned instance of a bespoke bottom-grounded (`y = 0`) 3D Marathon item mesh,
 * or `null` if the item still uses the legacy fallback primitive.
 */
export function createCustomItemMesh(item: ItemId): THREE.Group | null {
  let proto = templateCache.get(item);
  if (!proto) {
    const builder = ITEM_BUILDERS[item];
    if (!builder) return null;
    proto = builder();
    templateCache.set(item, proto);
  }
  return proto.clone(true);
}

/**
 * Opt-in 3D Studio Showcase (`?itemGallery=ores` or `?itemGallery=all`) for visually inspecting
 * every procedural 3D item mesh resting on dark Marathon conveyor belt tiles beside its 2D icon.
 */
export function mountItemShowcase(canvas: HTMLCanvasElement, filter: string): void {
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';

  const allIds = listCustomItemMeshIds();
  const ids =
    filter === 'ores'
      ? allIds.filter((id) => id.startsWith('ore_'))
      : filter === 'ingots'
        ? allIds.filter((id) => id.startsWith('ingot_'))
        : filter === 'ingots_bio_fuel'
          ? allIds.filter(
              (id) =>
                id.startsWith('ingot_') ||
                id.startsWith('bio_') ||
                id.startsWith('fuel_') ||
                id === 'part_biostrip' ||
                id === 'part_coke'
            )
          : filter && filter !== 'all'
            ? allIds.filter((id) => id.includes(filter))
            : allIds;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c1017');

  const cols = Math.min(5, Math.max(1, ids.length));
  const rows = Math.ceil(ids.length / cols);
  const spacingX = 1.15;
  const spacingZ = 1.25;

  // Crisp studio three-point lighting matching game world daylight + cool rim
  scene.add(new THREE.HemisphereLight('#d8e6ff', '#1e2530', 1.1));
  const key = new THREE.DirectionalLight('#fff5e4', 2.4);
  key.position.set(6, 11, 8);
  key.castShadow = true;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#60c5ff', 1.15);
  rim.position.set(-7, 5, -6);
  scene.add(rim);

  const beltMat = new THREE.MeshStandardMaterial({ color: '#1b212b', roughness: 0.72, metalness: 0.28 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#39424f', roughness: 0.35, metalness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#84cc16',
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });

  const labelOverlay = document.createElement('div');
  labelOverlay.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font-family:Consolas,monospace;color:#f1f5f9;z-index:20;';
  document.body.appendChild(labelOverlay);

  const title = document.createElement('div');
  title.textContent = `FORGEGRID // 3D ITEM MESH SHOWCASE (${ids.length} MODELS • FILTER: ${filter.toUpperCase()})`;
  title.style.cssText =
    'position:fixed;top:14px;left:18px;font-size:14px;font-weight:800;letter-spacing:0.08em;color:#b8e617;background:rgba(12,16,23,0.86);padding:6px 12px;border:1px solid rgba(184,230,23,0.45);';
  labelOverlay.appendChild(title);

  const entries: Array<{ id: ItemId; worldPos: THREE.Vector3; mesh: THREE.Group; el: HTMLDivElement }> = [];
  ids.forEach((id, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = (c - (cols - 1) * 0.5) * spacingX;
    const z = (r - (rows - 1) * 0.5) * spacingZ;

    // Mini conveyor belt deck pedestal so we verify exact grounding & belt scale
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.86), beltMat);
    deck.position.set(x, -0.04, z);
    deck.receiveShadow = true;
    scene.add(deck);
    for (const sx of [-0.45, 0.45]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.88), railMat);
      rail.position.set(x + sx, -0.015, z);
      scene.add(rail);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.015, 0.03), accentMat);
    strip.position.set(x, 0.002, z + 0.38);
    scene.add(strip);

    const mesh = createCustomItemMesh(id)!;
    mesh.position.set(x, 0.005, z);
    scene.add(mesh);

    const el = document.createElement('div');
    el.style.cssText =
      'position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;gap:6px;background:rgba(11,15,22,0.88);border:1px solid rgba(236,239,242,0.22);padding:3px 7px;border-radius:3px;font-size:11px;font-weight:700;white-space:nowrap;';
    el.innerHTML = `<img src="/icons/${id}.png" style="width:22px;height:22px;object-fit:contain;" /><span>${id}</span>`;
    labelOverlay.appendChild(el);
    entries.push({ id, worldPos: new THREE.Vector3(x, -0.04, z + 0.52), mesh, el });
  });

  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
  const span = Math.max(cols * spacingX, rows * spacingZ * 1.55);
  camera.position.set(0, span * 0.66, span * 0.84);
  camera.lookAt(0, 0.08, 0.08);

  const proj = new THREE.Vector3();
  const renderFrame = (t: number) => {
    const yaw = Math.sin(t * 0.0005) * 0.45 + 0.35;
    for (const e of entries) {
      e.mesh.rotation.y = yaw;
      proj.copy(e.worldPos).project(camera);
      const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      e.el.style.left = `${sx}px`;
      e.el.style.top = `${sy}px`;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(renderFrame);
  };
  requestAnimationFrame(renderFrame);
}
