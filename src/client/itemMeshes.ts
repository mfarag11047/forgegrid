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
