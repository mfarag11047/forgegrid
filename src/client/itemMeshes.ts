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
// PLATES, SHEETS, PANELS & MESHES (9 Bespoke Structural Plate Models)
// ---------------------------------------------------------------------------

/**
 * #010 Deimos Plate (`part_deimos_plate`)
 * Machined blue-steel industrial structural plate with raised cross-rib boss,
 * 4 corner bolt sockets, and a matte dark edge latch bumper.
 */
function buildPartDeimosPlate(): THREE.Group {
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({
    color: '#8296b0',
    roughness: 0.28,
    metalness: 0.52,
    emissive: '#1b2432',
    emissiveIntensity: 0.16,
    flatShading: true,
  });
  const recessMat = new THREE.MeshStandardMaterial({
    color: '#5c6e85',
    roughness: 0.36,
    metalness: 0.5,
  });
  const boltMat = new THREE.MeshStandardMaterial({ color: '#242c38', roughness: 0.48, metalness: 0.5 });

  // Main beveled structural slab
  const slab = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.44, topW: 0.41, height: 0.056, botL: 0.44, topL: 0.41 }),
    plateMat
  );
  g.add(slab);

  // Recessed top pan + crisp raised diagonal X/cross stamping ribs
  const pan = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.008, 0.32), recessMat);
  pan.position.y = 0.056;
  g.add(pan);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.072), plateMat);
  rib1.position.y = 0.06;
  g.add(rib1);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.015, 0.34), plateMat);
  rib2.position.y = 0.06;
  g.add(rib2);
  const centerHub = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.017, 0.14), plateMat);
  centerHub.position.y = 0.061;
  centerHub.rotation.y = Math.PI / 4;
  g.add(centerHub);

  // 4 corner recessed bolt sockets
  for (const sx of [-0.155, 0.155]) {
    for (const sz of [-0.155, 0.155]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 8), boltMat);
      bolt.position.set(sx, 0.056, sz);
      g.add(bolt);
    }
  }
  // Matte dark rubber alignment bumper on front edge
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.064, 0.042), boltMat);
  bumper.position.set(0.08, 0.032, 0.215);
  g.add(bumper);

  return finalizeGroundedGroup(g);
}

/**
 * #016 Reinforced Chassis Plate (`part_reinf_plate`)
 * Heavy tactical cobalt-navy armored plate with 4 dark-charcoal bolted corner guards,
 * heavy truss ribbing, and glowing cobalt-blue recessed flank trim.
 */
function buildPartReinfPlate(): THREE.Group {
  const g = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    color: '#516999',
    roughness: 0.3,
    metalness: 0.5,
    emissive: '#162038',
    emissiveIntensity: 0.2,
    flatShading: true,
  });
  const recessMat = new THREE.MeshStandardMaterial({ color: '#334466', roughness: 0.42, metalness: 0.48 });
  const guardMat = new THREE.MeshStandardMaterial({ color: '#212733', roughness: 0.52, metalness: 0.44 });
  const trimGlowMat = new THREE.MeshStandardMaterial({
    color: '#4e8dff',
    emissive: '#2563eb',
    emissiveIntensity: 0.95,
    roughness: 0.25,
  });

  // Lower dark armor backing + glowing cobalt mid-seam + upper heavy plate
  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.42), guardMat);
  lower.position.y = 0.013;
  g.add(lower);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.016, 0.415), trimGlowMat);
  seam.position.y = 0.034;
  g.add(seam);
  const upper = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.43, topW: 0.395, height: 0.04, botL: 0.43, topL: 0.395 }),
    armorMat
  );
  upper.position.y = 0.04;
  g.add(upper);

  // Heavy recessed pocket + thick reinforced cross & diagonal braces
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.008, 0.31), recessMat);
  pocket.position.y = 0.08;
  g.add(pocket);
  for (const ang of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.016, 0.038), armorMat);
    brace.position.y = 0.084;
    brace.rotation.y = ang;
    g.add(brace);
  }
  const coreBoss = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.11), armorMat);
  coreBoss.position.y = 0.085;
  g.add(coreBoss);

  // 4 chunky dark bolted corner armor guards
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cg = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.088, 0.105), guardMat);
      cg.position.set(sx * 0.175, 0.045, sz * 0.175);
      cg.rotation.y = Math.PI / 4;
      g.add(cg);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #015 Polymer Concrete (`part_poly_conc`)
 * Two stacked speckled pale-grey hollow concrete cinder blocks bound tightly by
 * cross-wrapped black steel strapping with a silver buckle and yellow QA seal.
 */
function buildPartPolyConc(): THREE.Group {
  const g = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({
    color: '#cfd4d9',
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const concDarkMat = new THREE.MeshStandardMaterial({
    color: '#b5bcc4',
    roughness: 0.94,
    metalness: 0.02,
  });
  const holeMat = new THREE.MeshStandardMaterial({ color: '#6b737d', roughness: 0.96 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.55, metalness: 0.32 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: '#d4dce6', roughness: 0.28, metalness: 0.52 });
  const yellowTagMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#854d0e',
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  // Two stacked rectangular cinder blocks
  for (let i = 0; i < 2; i++) {
    const y = 0.068 + i * 0.138;
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.132, 0.44), i === 0 ? concDarkMat : concMat);
    block.position.y = y;
    g.add(block);
  }
  // Twin recessed hollow cinder cores on top face
  for (const sz of [-0.105, 0.105]) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.13), holeMat);
    core.position.set(0, 0.27, sz);
    g.add(core);
  }

  // Crossed black steel binding straps wrapping both blocks
  const strapX = new THREE.Mesh(new THREE.BoxGeometry(0.334, 0.282, 0.048), strapMat);
  strapX.position.y = 0.138;
  g.add(strapX);
  const strapZ = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.282, 0.454), strapMat);
  strapZ.position.y = 0.138;
  g.add(strapZ);

  // Silver top clasp buckle + bright yellow tensioning seal
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.075), buckleMat);
  buckle.position.y = 0.284;
  g.add(buckle);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.042), yellowTagMat);
  tag.position.set(0.075, 0.282, 0);
  g.add(tag);

  return finalizeGroundedGroup(g);
}

/**
 * #017 Cuprite Foil (`part_cuprite_foil`)
 * Gleaming rolled hammered-copper foil cylinder with dark hollow core tube
 * and a flat unrolled copper foil sheet extending cleanly across the belt deck.
 */
function buildPartCupriteFoil(): THREE.Group {
  const g = new THREE.Group();
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#ee9258',
    roughness: 0.18,
    metalness: 0.54,
    emissive: '#78340e',
    emissiveIntensity: 0.24,
  });
  const coreMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.72, metalness: 0.2 });

  // Main cylindrical copper foil roll
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.34, 24), copperMat);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 0.125, -0.07);
  g.add(roll);

  // Hollow dark cardboard/polymer inner spool ends
  for (const sx of [-1, 1]) {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 16), coreMat);
    core.rotation.z = Math.PI / 2;
    core.position.set(sx * 0.168, 0.125, -0.07);
    g.add(core);
  }

  // Unrolled gleaming flat copper sheet extending smoothly from bottom of roll
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.338, 0.012, 0.28), copperMat);
  sheet.position.set(0, 0.008, 0.1);
  g.add(sheet);

  // Subtle upturned curl at the leading sheet edge
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.338, 0.011, 0.065), copperMat);
  lip.position.set(0, 0.016, 0.25);
  lip.rotation.x = -0.22;
  g.add(lip);

  return finalizeGroundedGroup(g);
}

/**
 * #021 Syndicate Scrip (`curr_scrip`)
 * Two slightly staggered stacked heavy 24k gold machined metal Syndicate currency slabs
 * with dark beveled corner bumpers and stamped central recesses.
 */
function buildCurrScrip(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fad048',
    roughness: 0.18,
    metalness: 0.54,
    emissive: '#946600',
    emissiveIntensity: 0.3,
    flatShading: true,
  });
  const goldRecessMat = new THREE.MeshStandardMaterial({
    color: '#d4a11e',
    roughness: 0.28,
    metalness: 0.52,
  });
  const bumperMat = new THREE.MeshStandardMaterial({ color: '#21262e', roughness: 0.5, metalness: 0.38 });

  const makeSlab = (): THREE.Group => {
    const sg = new THREE.Group();
    const body = new THREE.Mesh(
      createTrapezoidBarGeo({ botW: 0.28, topW: 0.265, height: 0.048, botL: 0.44, topL: 0.425 }),
      goldMat
    );
    sg.add(body);
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.01, 0.28), goldRecessMat);
    inlay.position.y = 0.048;
    sg.add(inlay);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.16), goldMat);
    bar.position.y = 0.05;
    sg.add(bar);
    // Dark beveled corner edge guards
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.052, 0.06), bumperMat);
        cap.position.set(sx * 0.115, 0.026, sz * 0.195);
        cap.rotation.y = Math.PI / 4;
        sg.add(cap);
      }
    }
    return sg;
  };

  const botSlab = makeSlab();
  botSlab.position.set(0.025, 0, 0.02);
  botSlab.rotation.y = 0.06;
  g.add(botSlab);

  const topSlab = makeSlab();
  topSlab.position.set(-0.025, 0.054, -0.02);
  topSlab.rotation.y = -0.08;
  g.add(topSlab);

  return finalizeGroundedGroup(g);
}

/**
 * #022 Hull Plating Module P1 (`orb_hull_plate`)
 * Thick chalk-white rounded aerospace hull armor panel striped lengthwise by
 * twin recessed bio-teal channels and bolted perimeter latch lugs.
 */
function buildOrbHullPlate(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#edf2f7',
    roughness: 0.24,
    metalness: 0.12,
  });
  const tealMat = new THREE.MeshStandardMaterial({
    color: '#15d4b6',
    emissive: '#0a6e5e',
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#262e3a', roughness: 0.48, metalness: 0.45 });

  // Heavy lower dark mounting frame + thick white aerospace armor slab
  const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.46), darkMat);
  baseFrame.position.y = 0.015;
  g.add(baseFrame);

  const hullSlab = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.38, topW: 0.35, height: 0.075, botL: 0.48, topL: 0.45 }),
    whiteMat
  );
  hullSlab.position.y = 0.028;
  g.add(hullSlab);

  // Twin bold longitudinal bio-teal structural channel stripes
  for (const sx of [-0.095, 0.095]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.455), tealMat);
    stripe.position.set(sx, 0.102, 0);
    g.add(stripe);
  }

  // 4 teal perimeter latch lugs & recessed dark tie-down sockets
  for (const sx of [-1, 1]) {
    for (const sz of [-0.14, 0.14]) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.058), tealMat);
      lug.position.set(sx * 0.162, 0.098, sz);
      g.add(lug);
    }
    const port = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.08), darkMat);
    port.position.set(sx * 0.182, 0.058, 0);
    g.add(port);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #065 Tech-Polymer (`part_polymer`)
 * Vibrant cobalt-royal blue precision injection-molded industrial polymer module with
 * interlocking perimeter tabs and raised diagonal stiffening ribs.
 */
function buildPartPolymer(): THREE.Group {
  const g = new THREE.Group();
  const polyMat = new THREE.MeshStandardMaterial({
    color: '#3468db',
    roughness: 0.28,
    metalness: 0.12,
    emissive: '#102459',
    emissiveIntensity: 0.22,
    flatShading: true,
  });
  const polyDarkMat = new THREE.MeshStandardMaterial({
    color: '#2249a3',
    roughness: 0.36,
    metalness: 0.12,
  });
  const whiteInkMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 });

  // Lower skirt & upper molded stepped body
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.036, 0.44), polyDarkMat);
  base.position.y = 0.018;
  g.add(base);

  const upper = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.35, topW: 0.31, height: 0.054, botL: 0.41, topL: 0.37 }),
    polyMat
  );
  upper.position.y = 0.034;
  g.add(upper);

  // Molded raised stiffening ribs & interlocking perimeter lugs
  const centerRib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.26), polyMat);
  centerRib.position.y = 0.092;
  g.add(centerRib);
  for (const sz of [-0.145, 0.145]) {
    const crossRib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.014, 0.034), polyDarkMat);
    crossRib.position.set(0, 0.09, sz);
    g.add(crossRib);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-0.13, 0.13]) {
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.055), polyMat);
      tab.position.set(sx * 0.205, 0.02, sz);
      g.add(tab);
    }
  }
  // Crisp white micro-stencil label bar
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.008, 0.022), whiteInkMat);
  label.position.set(0.08, 0.098, 0.15);
  g.add(label);

  return finalizeGroundedGroup(g);
}

/**
 * #090 Clad Cetinite Plate (`part_clad_cet`)
 * Mirror-white aerospace cetinite armor sandwich plate with a gleaming copper-bronze
 * inner thermal core layer unmistakably visible all around its beveled perimeter edge.
 */
function buildPartCladCet(): THREE.Group {
  const g = new THREE.Group();
  const cetMat = new THREE.MeshStandardMaterial({
    color: '#eff5fc',
    roughness: 0.16,
    metalness: 0.48,
    emissive: '#3d4c5e',
    emissiveIntensity: 0.24,
  });
  const copperCoreMat = new THREE.MeshStandardMaterial({
    color: '#e88b50',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#75330d',
    emissiveIntensity: 0.24,
  });
  const screwMat = new THREE.MeshStandardMaterial({ color: '#6b7785', roughness: 0.35, metalness: 0.55 });

  // Bottom cetinite skin
  const botSkin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.016, 0.46), cetMat);
  botSkin.position.y = 0.008;
  g.add(botSkin);

  // Gleaming copper-clad thermal sandwich core layer
  const copperLayer = new THREE.Mesh(new THREE.BoxGeometry(0.366, 0.024, 0.466), copperCoreMat);
  copperLayer.position.y = 0.028;
  g.add(copperLayer);

  // Sleek top mirror-white aerospace cetinite cladding sheet
  const topSkin = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.362, topW: 0.348, height: 0.02, botL: 0.462, topL: 0.448 }),
    cetMat
  );
  topSkin.position.y = 0.04;
  g.add(topSkin);

  // 4 precision micro corner rivets
  for (const sx of [-0.145, 0.145]) {
    for (const sz of [-0.195, 0.195]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 8), screwMat);
      rivet.position.set(sx, 0.062, sz);
      g.add(rivet);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #141 Jjaro Structural Mesh (`part_jjaro_mesh`)
 * Dark gunmetal-violet perimeter frame enclosing a crisp geometric diagonal/triangular
 * lattice grid of iridescent violet Jjaro alloy struts.
 */
function buildPartJjaroMesh(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: '#3f365c',
    roughness: 0.26,
    metalness: 0.54,
    emissive: '#1c1436',
    emissiveIntensity: 0.28,
  });
  const latticeMat = new THREE.MeshStandardMaterial({
    color: '#886ec4',
    roughness: 0.22,
    metalness: 0.52,
    emissive: '#38206e',
    emissiveIntensity: 0.35,
  });

  const s = 0.44;
  const h = 0.042;
  const rim = 0.032;

  // Outer perimeter frame (4 sides)
  for (const sign of [-1, 1]) {
    const fX = new THREE.Mesh(new THREE.BoxGeometry(s, h, rim), frameMat);
    fX.position.set(0, h * 0.5, sign * (s * 0.5 - rim * 0.5));
    g.add(fX);
    const fZ = new THREE.Mesh(new THREE.BoxGeometry(rim, h, s - rim * 2), frameMat);
    fZ.position.set(sign * (s * 0.5 - rim * 0.5), h * 0.5, 0);
    g.add(fZ);
  }

  // Geometric orthogonal + diagonal lattice grid inside the open frame
  const inner = s - rim * 2;
  for (let i = -2; i <= 2; i++) {
    const off = i * 0.072;
    const bx = new THREE.Mesh(new THREE.BoxGeometry(inner, h * 0.72, 0.014), latticeMat);
    bx.position.set(0, h * 0.45, off);
    g.add(bx);
    const bz = new THREE.Mesh(new THREE.BoxGeometry(0.014, h * 0.72, inner), latticeMat);
    bz.position.set(off, h * 0.45, 0);
    g.add(bz);
  }
  // Diagonal iso-grid cross-struts
  for (let k = -2; k <= 2; k++) {
    const len = inner * (1.28 - Math.abs(k) * 0.24);
    if (len < 0.1) continue;
    const d1 = new THREE.Mesh(new THREE.BoxGeometry(len, h * 0.65, 0.012), latticeMat);
    d1.position.set(k * 0.055, h * 0.44, -k * 0.055);
    d1.rotation.y = Math.PI / 4;
    g.add(d1);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// RODS, STRUCTURAL BEAMS & NUCLEAR FUEL RODS (7 Bespoke Cylindrical/Linear Models)
// ---------------------------------------------------------------------------

/**
 * #011 Deimos Rod (`part_deimos_rod`)
 * Triangular bundled cluster of 3 machined brushed-steel cylindrical rods with chamfered tips,
 * cinched securely around the center by a matte black steel/rubber collar clamp.
 */
function buildPartDeimosRod(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c4cfdc',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#202936',
    emissiveIntensity: 0.18,
  });
  const grooveMat = new THREE.MeshStandardMaterial({ color: '#6b7788', roughness: 0.4, metalness: 0.52 });
  const clampMat = new THREE.MeshStandardMaterial({ color: '#1d222b', roughness: 0.55, metalness: 0.38 });

  const rodOffsets: Array<[number, number]> = [
    [-0.062, 0.06],
    [0.062, 0.06],
    [0, 0.158],
  ];

  for (const [rx, ry] of rodOffsets) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.5, 16), steelMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(rx, ry, 0);
    g.add(shaft);

    // Chamfered tapered tips on both ends
    for (const sz of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.054, 0.028, 16), steelMat);
      tip.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
      tip.position.set(rx, ry, sz * 0.264);
      g.add(tip);
    }
    // Machined thread-relief ring grooves near one end
    for (const gz of [-0.14, -0.175]) {
      const gr = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.005, 6, 16), grooveMat);
      gr.position.set(rx, ry, gz);
      g.add(gr);
    }
  }

  // Matte black waist clamp collar binding all 3 rods together
  const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.095, 16), clampMat);
  clamp.rotation.x = Math.PI / 2;
  clamp.scale.set(1.06, 1, 0.94);
  clamp.position.set(0, 0.105, 0);
  g.add(clamp);

  return finalizeGroundedGroup(g);
}

/**
 * #030 Traxus I-Beam (`part_trax_beam`)
 * Heavy machined gunmetal structural steel I-beam with wide top/bottom flanges
 * and 3 genuine see-through weight-reduction lightening openings along the vertical web.
 */
function buildPartTraxBeam(): THREE.Group {
  const g = new THREE.Group();
  const beamMat = new THREE.MeshStandardMaterial({
    color: '#7c899b',
    roughness: 0.28,
    metalness: 0.54,
    emissive: '#18202c',
    emissiveIntensity: 0.18,
  });
  const webMat = new THREE.MeshStandardMaterial({
    color: '#5a6678',
    roughness: 0.34,
    metalness: 0.54,
  });

  const len = 0.56;
  const w = 0.23;
  const h = 0.24;
  const fT = 0.034;

  // Bottom & top wide structural flanges
  const botFlange = new THREE.Mesh(new THREE.BoxGeometry(w, fT, len), beamMat);
  botFlange.position.y = fT * 0.5;
  g.add(botFlange);

  const topFlange = new THREE.Mesh(new THREE.BoxGeometry(w, fT, len), beamMat);
  topFlange.position.y = h - fT * 0.5;
  g.add(topFlange);

  // Center vertical web built with 4 piers + top/bottom ribs creating 3 real see-through lightening bays
  const webT = 0.036;
  const webH = h - fT * 2;
  for (const pz of [-0.245, -0.082, 0.082, 0.245]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(webT, webH, 0.068), webMat);
    pier.position.set(0, h * 0.5, pz);
    g.add(pier);
  }
  for (const wy of [fT + 0.018, h - fT - 0.018]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(webT, 0.036, len), webMat);
    rib.position.set(0, wy, 0);
    g.add(rib);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #032 Armored Composite Beam (`part_armor_beam`)
 * Heavy bolted dark-steel structural I-beam whose web channel is packed solid on both flanks
 * with a thick pale chalk-white polymer concrete composite core.
 */
function buildPartArmorBeam(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#6b788a',
    roughness: 0.3,
    metalness: 0.54,
    emissive: '#161d28',
    emissiveIntensity: 0.18,
  });
  const concCoreMat = new THREE.MeshStandardMaterial({
    color: '#d4d9df',
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const boltMat = new THREE.MeshStandardMaterial({ color: '#2b3340', roughness: 0.45, metalness: 0.55 });

  const len = 0.56;
  const w = 0.25;
  const h = 0.26;
  const fT = 0.038;

  // Heavy top & bottom steel I-beam flanges
  const botFlange = new THREE.Mesh(new THREE.BoxGeometry(w, fT, len), steelMat);
  botFlange.position.y = fT * 0.5;
  g.add(botFlange);
  const topFlange = new THREE.Mesh(new THREE.BoxGeometry(w, fT, len), steelMat);
  topFlange.position.y = h - fT * 0.5;
  g.add(topFlange);

  // Armored side retention lip rails
  for (const sx of [-1, 1]) {
    for (const wy of [fT + 0.014, h - fT - 0.014]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, len), steelMat);
      lip.position.set(sx * (w * 0.5 - 0.012), wy, 0);
      g.add(lip);
    }
  }

  // Thick solid chalk-white concrete composite core filling the I-beam cavity
  const core = new THREE.Mesh(new THREE.BoxGeometry(w - 0.044, h - fT * 2 + 0.01, len - 0.02), concCoreMat);
  core.position.y = h * 0.5;
  g.add(core);

  // Corner structural hex bolts along the steel lips
  for (const sx of [-1, 1]) {
    for (const sz of [-0.23, 0.23]) {
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 6), boltMat);
      b1.rotation.z = Math.PI / 2;
      b1.position.set(sx * (w * 0.5 + 0.002), h - fT - 0.014, sz);
      g.add(b1);
      const b2 = b1.clone();
      b2.position.y = fT + 0.014;
      g.add(b2);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #114 EM Regulator Rod (`part_em_rod`)
 * Precision cylindrical electromagnetic regulator shaft with machined steel end-caps,
 * twin copper inductive windings, chalk-white ceramic collars, and glowing cyan status rings.
 */
function buildPartEmRod(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c4cfdc',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#1f2836',
    emissiveIntensity: 0.18,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.24, metalness: 0.1 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#e88248',
    roughness: 0.24,
    metalness: 0.52,
    emissive: '#6e2e0c',
    emissiveIntensity: 0.22,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#4cf8e8',
    emissive: '#06d6c4',
    emissiveIntensity: 1.5,
    roughness: 0.16,
  });

  const y = 0.105;

  // Inner copper core shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.44, 20), copperMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.y = y;
  g.add(shaft);

  // Machined brushed-steel end caps
  for (const sz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.095, 20), steelMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, y, sz * 0.235);
    g.add(cap);
  }

  // 3 chalk-white ceramic insulator collars + 4 glowing cyan inductive rings
  for (const cz of [-0.125, 0, 0.125]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.055, 20), whiteMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, y, cz);
    g.add(collar);
  }
  for (const gz of [-0.18, -0.09, 0.09, 0.18]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.101, 0.011, 8, 20), cyanGlowMat);
    ring.position.set(0, y, gz);
    g.add(ring);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #124 Isotope Fuel Rod (`nuc_iso_rod`)
 * Hexagonal 6-tube brushed-steel cladding bundle framing a blazing radioactive acid-lime
 * nuclear core chamber with dark tactical spacer clamps.
 */
function buildNucIsoRod(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c2cdd9',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#1d2633',
    emissiveIntensity: 0.18,
  });
  const clampMat = new THREE.MeshStandardMaterial({ color: '#242b35', roughness: 0.46, metalness: 0.46 });
  const radGlowMat = new THREE.MeshStandardMaterial({
    color: '#b8ff33',
    emissive: '#76e600',
    emissiveIntensity: 1.75,
    roughness: 0.16,
  });

  const y = 0.115;

  // Glowing radioactive uranium center cylinder
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.26, 16), radGlowMat);
  core.rotation.x = Math.PI / 2;
  core.position.y = y;
  g.add(core);

  // 6 outer brushed-steel cladding rods arranged in a hex ring (leaving center window open on sides)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const rx = Math.cos(ang) * 0.075;
    const ry = y + Math.sin(ang) * 0.075;
    // End bundles protruding from both ends
    for (const sz of [-1, 1]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.19, 10), steelMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(rx, ry, sz * 0.2);
      g.add(tube);
    }
    // Thin longitudinal cage rails bridging across the glowing center section
    if (i % 2 === 0) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), steelMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(rx * 1.18, y + Math.sin(ang) * 0.088, 0);
      g.add(rail);
    }
  }

  // Twin heavy dark spacer clamps framing the glowing nuclear window
  for (const sz of [-1, 1]) {
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.044, 6), clampMat);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.set(0, y, sz * 0.125);
    g.add(clamp);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #129 Breeder Fuel Rod (`nuc_breed_rod`)
 * Fluted dark-steel nuclear breeder cartridge with an intense glowing ice-cyan Cherenkov
 * central chamber and a luminous cyan circular emitter nozzle on the end cap.
 */
function buildNucBreedRod(): THREE.Group {
  const g = new THREE.Group();
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#3c4657',
    roughness: 0.32,
    metalness: 0.54,
    emissive: '#101722',
    emissiveIntensity: 0.2,
  });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: '#9aa7b8',
    roughness: 0.26,
    metalness: 0.52,
  });
  const cyanCoreMat = new THREE.MeshStandardMaterial({
    color: '#7cf6ff',
    emissive: '#00c8ff',
    emissiveIntensity: 1.85,
    roughness: 0.14,
  });

  const y = 0.11;

  // Blazing ice-cyan Cherenkov core chamber
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 18), cyanCoreMat);
  core.rotation.x = Math.PI / 2;
  core.position.y = y;
  g.add(core);

  // Heavy dark fluted end housings
  for (const sz of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.165, 16), darkMetalMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, y, sz * 0.19);
    g.add(sleeve);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.026, 16), trimSteelMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, y, sz * 0.11);
    g.add(collar);
  }

  // Luminous cyan circular emitter port on front & back caps
  for (const sz of [-1, 1]) {
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.016, 16), cyanCoreMat);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(0, y, sz * 0.272);
    g.add(emitter);
  }

  // 4 sleek longitudinal containment ribs straddling the glowing center chamber
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.52), darkMetalMat);
    rib.position.set(Math.cos(a) * 0.102, y + Math.sin(a) * 0.102, 0);
    g.add(rib);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #151 Anomaly Fuel Rod (`nuc_anom_rod`)
 * Long cylindrical dark obsidian-titanium finned containment rod whose parallel longitudinal
 * cooling fins open along the full length to reveal a blazing neon violet-magenta plasma core.
 */
function buildNucAnomRod(): THREE.Group {
  const g = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#2c3042',
    roughness: 0.24,
    metalness: 0.52,
    emissive: '#140e26',
    emissiveIntensity: 0.26,
  });
  const violetCoreMat = new THREE.MeshStandardMaterial({
    color: '#ee8cff',
    emissive: '#b832ff',
    emissiveIntensity: 1.95,
    roughness: 0.12,
  });

  const y = 0.108;

  // Full-length blazing neon violet-magenta plasma core
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.46, 16), violetCoreMat);
  core.rotation.x = Math.PI / 2;
  core.position.y = y;
  g.add(core);

  // Dark obsidian end-cap nozzles
  for (const sz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.055, 16), obsidianMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, y, sz * 0.245);
    g.add(cap);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.036, 16), obsidianMat);
    tip.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
    tip.position.set(0, y, sz * 0.285);
    g.add(tip);
  }

  // 8 razor-crisp longitudinal dark obsidian radiator fins ringing the blazing plasma shaft
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.044, 0.44), obsidianMat);
    fin.position.set(Math.cos(a) * 0.086, y + Math.sin(a) * 0.086, 0);
    fin.rotation.z = a + Math.PI / 2;
    g.add(fin);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 04 — WIRES, CONDUITS, SEALS & ROTATING MOTORS (10 Models)
// ---------------------------------------------------------------------------

/**
 * #012 Plasma Filament (`part_plasma_fil`)
 * Chalk-white modular organizer tray with dark twin latch clasps holding a dense
 * precision array of 24 glowing ice-cyan plasma micro-filament pins.
 */
function buildPartPlasmaFil(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.26, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.5, metalness: 0.35 });
  const pinMetalMat = new THREE.MeshStandardMaterial({ color: '#a8b6c7', roughness: 0.26, metalness: 0.52 });
  const plasmaTipMat = new THREE.MeshStandardMaterial({
    color: '#7ef9ff',
    emissive: '#22d3ee',
    emissiveIntensity: 1.45,
    roughness: 0.16,
  });

  // Lower recessed dark tray insert + crisp chalk-white outer housing frame
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.088, 0.48), whiteMat);
  base.position.y = 0.044;
  g.add(base);

  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.025, 0.4), darkMat);
  cavity.position.y = 0.082;
  g.add(cavity);

  // Twin dark matte side latch clasps on front & back flanks
  for (const sx of [-1, 1]) {
    for (const sz of [-0.11, 0.11]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.068, 0.072), darkMat);
      latch.position.set(sx * 0.168, 0.046, sz);
      g.add(latch);
    }
  }

  // Dense 4×6 matrix of precision metallic filament pins with glowing cyan plasma tips
  const pinGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.028, 8);
  const tipGeo = new THREE.SphereGeometry(0.015, 8, 6);
  for (let ix = 0; ix < 4; ix++) {
    for (let iz = 0; iz < 6; iz++) {
      const px = -0.09 + ix * 0.06;
      const pz = -0.15 + iz * 0.06;
      const pin = new THREE.Mesh(pinGeo, pinMetalMat);
      pin.position.set(px, 0.1, pz);
      g.add(pin);

      const tip = new THREE.Mesh(tipGeo, plasmaTipMat);
      tip.position.set(px, 0.116, pz);
      g.add(tip);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #013 Alternator Wire (`part_alt_wire`)
 * Upright chalk-white industrial flanged spool with 4 dark perimeter bumper tabs
 * and 3-spoke center bore, tightly wound with gleaming warm copper magnet wire.
 */
function buildPartAltWire(): THREE.Group {
  const g = new THREE.Group();
  const flangeMat = new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.28, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e242d', roughness: 0.52, metalness: 0.35 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#e8834a',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#6e2d0c',
    emissiveIntensity: 0.22,
  });
  const wireGrooveMat = new THREE.MeshStandardMaterial({
    color: '#b85c28',
    roughness: 0.32,
    metalness: 0.52,
  });

  // Top & bottom chalk-white circular flanges
  for (const fy of [0.02, 0.26]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 24), flangeMat);
    flange.position.y = fy;
    g.add(flange);

    // 4 matte-black rubber perimeter tabs on each flange
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.044, 0.036), darkMat);
      tab.position.set(Math.cos(a) * 0.195, fy, Math.sin(a) * 0.195);
      tab.rotation.y = -a;
      g.add(tab);
    }
  }

  // Center spindle bore & 3-spoke hub detail on top flange
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.286, 16), darkMat);
  bore.position.y = 0.14;
  g.add(bore);
  const centerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.29, 14), flangeMat);
  centerHub.position.y = 0.14;
  g.add(centerHub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.022, 0.02), flangeMat);
    spoke.position.set(Math.cos(a) * 0.05, 0.278, Math.sin(a) * 0.05);
    spoke.rotation.y = -a;
    g.add(spoke);
  }

  // Tightly wound copper magnet wire drum + horizontal wind ridges
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.205, 24), copperMat);
  drum.position.y = 0.14;
  g.add(drum);
  for (let i = 0; i < 7; i++) {
    const wy = 0.058 + i * 0.027;
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.169, 0.006, 6, 24), wireGrooveMat);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = wy;
    g.add(ridge);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #014 Conductive Cable (`part_cond_cable`)
 * Layered coil of thick matte-black heavy-duty insulated power cable bound by a vivid
 * Traxus safety-orange zip-tie strap, with twin protruding stripped copper conductor tips.
 */
function buildPartCondCable(): THREE.Group {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({
    color: '#262c36',
    roughness: 0.62,
    metalness: 0.2,
  });
  const orangeStrapMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#9a3412',
    emissiveIntensity: 0.28,
    roughness: 0.32,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#ef8c4c',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#78320c',
    emissiveIntensity: 0.24,
  });

  // 4 slightly offset stacked coils of heavy black rubber cable
  const rings: Array<{ r: number; tube: number; y: number; ox: number; oz: number }> = [
    { r: 0.17, tube: 0.027, y: 0.027, ox: 0, oz: 0 },
    { r: 0.176, tube: 0.027, y: 0.074, ox: 0.008, oz: -0.006 },
    { r: 0.162, tube: 0.027, y: 0.12, ox: -0.006, oz: 0.005 },
    { r: 0.148, tube: 0.025, y: 0.048, ox: -0.004, oz: -0.004 },
  ];
  for (const rg of rings) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(rg.r, rg.tube, 10, 26), jacketMat);
    t.rotation.x = Math.PI / 2;
    t.position.set(rg.ox, rg.y, rg.oz);
    g.add(t);
  }

  // Vivid Traxus safety-orange cinch tie wrapping the right side of the coil bundle
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 16), orangeStrapMat);
  tie.position.set(0.165, 0.075, 0.02);
  tie.rotation.y = Math.PI / 2;
  tie.scale.set(0.9, 1.05, 1.35);
  g.add(tie);

  // Twin protruding free cable ends with stripped gleaming copper conductor tips
  const leads: Array<{ p: [number, number, number]; ry: number }> = [
    { p: [-0.05, 0.027, 0.205], ry: 0.35 },
    { p: [0.065, 0.027, 0.205], ry: -0.45 },
  ];
  for (const ld of leads) {
    const leadGrp = new THREE.Group();
    leadGrp.position.set(...ld.p);
    leadGrp.rotation.y = ld.ry;

    const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.025, 0.09, 10), jacketMat);
    sheath.rotation.x = Math.PI / 2;
    leadGrp.add(sheath);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.052, 10), copperMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.065;
    leadGrp.add(tip);

    g.add(leadGrp);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #042 Anomalous Wire (`part_anom_wire`)
 * Sleek matte-black tactical polymer reel lying horizontally, tightly wound with gleaming
 * pale 24k aurelite gold wire.
 */
function buildPartAnomWire(): THREE.Group {
  const g = new THREE.Group();
  const reelMat = new THREE.MeshStandardMaterial({
    color: '#20252f',
    roughness: 0.34,
    metalness: 0.44,
    emissive: '#0a0e14',
    emissiveIntensity: 0.16,
  });
  const hubMat = new THREE.MeshStandardMaterial({ color: '#11151b', roughness: 0.6 });
  const goldWireMat = new THREE.MeshStandardMaterial({
    color: '#f7d872',
    roughness: 0.18,
    metalness: 0.52,
    emissive: '#8f6b0a',
    emissiveIntensity: 0.28,
  });
  const goldGrooveMat = new THREE.MeshStandardMaterial({
    color: '#cca33b',
    roughness: 0.3,
    metalness: 0.5,
  });

  const y = 0.195;

  // Twin sleek matte-black circular side flanges lying horizontally
  for (const sz of [-0.125, 0.125]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.026, 24), reelMat);
    fl.rotation.x = Math.PI / 2;
    fl.position.set(0, y, sz);
    g.add(fl);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 8, 24), reelMat);
    rim.position.set(0, y, sz);
    g.add(rim);

    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.032, 14), hubMat);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(0, y, sz);
    g.add(bore);
  }

  // Gleaming pale gold aurelite wire winding drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.228, 24), goldWireMat);
  drum.rotation.x = Math.PI / 2;
  drum.position.y = y;
  g.add(drum);

  for (let i = -3; i <= 3; i++) {
    const gr = new THREE.Mesh(new THREE.TorusGeometry(0.156, 0.005, 6, 24), goldGrooveMat);
    gr.position.set(0, y, i * 0.03);
    g.add(gr);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #066 Elastomer Seal (`part_elastomer`)
 * Clustered assortment of dark satin-rubber industrial O-rings & double-lip pressure gaskets:
 * central vertical stack flanked by two leaning side gaskets.
 */
function buildPartElastomer(): THREE.Group {
  const g = new THREE.Group();
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#3a424f',
    roughness: 0.44,
    metalness: 0.18,
  });
  const rubberDarkMat = new THREE.MeshStandardMaterial({
    color: '#252b34',
    roughness: 0.56,
    metalness: 0.14,
  });

  // Central stack of 4 heavy elastomer pressure O-rings
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.025, 10, 22), i % 2 === 0 ? rubberMat : rubberDarkMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.01, 0.025 + i * 0.044, -0.04);
    g.add(ring);
  }

  // Medium double-lip gasket leaning against left front flank
  const leftOuter = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 10, 22), rubberMat);
  leftOuter.position.set(-0.145, 0.125, 0.09);
  leftOuter.rotation.set(-0.22, 0.55, 0.15);
  g.add(leftOuter);
  const leftInner = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 8, 20), rubberDarkMat);
  leftInner.position.set(-0.145, 0.125, 0.09);
  leftInner.rotation.set(-0.22, 0.55, 0.15);
  g.add(leftInner);

  // Smaller precision seal ring leaning on right front flank
  const rightOuter = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 10, 20), rubberMat);
  rightOuter.position.set(0.165, 0.095, 0.085);
  rightOuter.rotation.set(-0.25, -0.58, -0.15);
  g.add(rightOuter);
  const rightInner = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 8, 18), rubberDarkMat);
  rightInner.position.set(0.165, 0.095, 0.085);
  rightInner.rotation.set(-0.25, -0.58, -0.15);
  g.add(rightInner);

  return finalizeGroundedGroup(g);
}

/**
 * #031 Pressurized Conduit (`part_press_cond`)
 * Heavy machined steel flanged pressure pipe coupling with bolted end flanges,
 * corrugated stainless accordion expansion bellows, and a miniature top dial pressure gauge.
 */
function buildPartPressCond(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#8f9dad',
    roughness: 0.28,
    metalness: 0.54,
    emissive: '#1b222e',
    emissiveIntensity: 0.16,
  });
  const bellowsMat = new THREE.MeshStandardMaterial({
    color: '#bac6d4',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#202a38',
    emissiveIntensity: 0.16,
  });
  const boreMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.8 });
  const dialFaceMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3 });
  const needleMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.4 });

  const y = 0.145;

  // Inner pipe cylinder & hollow bore ends
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.48, 18), steelMat);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.y = y;
  g.add(pipe);

  // 8 corrugated stainless accordion expansion bellows rings along the middle
  for (let i = 0; i < 8; i++) {
    const bz = -0.115 + i * 0.033;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.014, 8, 20), bellowsMat);
    rib.position.set(0, y, bz);
    g.add(rib);
  }

  // Twin thick bolted circular mounting flanges at both ends
  for (const sz of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.036, 20), steelMat);
    fl.rotation.x = Math.PI / 2;
    fl.position.set(0, y, sz * 0.22);
    g.add(fl);

    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.042, 16), boreMat);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(0, y, sz * 0.222);
    g.add(bore);

    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.048, 6), bellowsMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(a) * 0.116, y + Math.sin(a) * 0.116, sz * 0.22);
      g.add(bolt);
    }
  }

  // Miniature analog dial pressure gauge perched on top collar
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.065, 8), steelMat);
  stem.position.set(-0.02, y + 0.105, -0.145);
  g.add(stem);
  const dialBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 14), steelMat);
  dialBody.rotation.z = Math.PI / 2;
  dialBody.position.set(-0.02, y + 0.155, -0.145);
  g.add(dialBody);
  const dialFace = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.027, 14), dialFaceMat);
  dialFace.rotation.z = Math.PI / 2;
  dialFace.position.set(-0.02, y + 0.155, -0.145);
  g.add(dialFace);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.026, 0.008), needleMat);
  needle.position.set(-0.02, y + 0.162, -0.142);
  needle.rotation.x = 0.4;
  g.add(needle);

  return finalizeGroundedGroup(g);
}

/**
 * #018 Kinetic Rotor (`part_kin_rotor`)
 * Upright bronze-and-steel flywheel turbine rotor with 14 angled peripheral impeller fins,
 * 6 inner gleaming copper induction coils, and a dark central ball-bearing race.
 */
function buildPartKinRotor(): THREE.Group {
  const g = new THREE.Group();
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#a8906e',
    roughness: 0.26,
    metalness: 0.54,
    emissive: '#2e2418',
    emissiveIntensity: 0.16,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#9aa7b8',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#1c2430',
    emissiveIntensity: 0.16,
  });
  const darkHubMat = new THREE.MeshStandardMaterial({ color: '#242b35', roughness: 0.42, metalness: 0.5 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#e88248',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#702e0c',
    emissiveIntensity: 0.22,
  });

  const y = 0.215;

  // Outer machined bronze flywheel shroud ring & rear steel backing disc
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 10, 24), bronzeMat);
  outerRing.position.set(0, y, 0.035);
  g.add(outerRing);

  const rearRim = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.185, 0.08, 24), steelMat);
  rearRim.rotation.x = Math.PI / 2;
  rearRim.position.set(0, y, -0.025);
  g.add(rearRim);

  // 14 angled radial steel impeller blades fanning around the rear rotor skirt
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.072, 0.055), steelMat);
    fin.position.set(Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, -0.055);
    fin.rotation.set(0.35, 0, a + Math.PI / 2);
    g.add(fin);
  }

  // Dark recessed interior stator cavity + 6 gleaming copper induction coils
  const cavity = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.06, 20), darkHubMat);
  cavity.rotation.x = Math.PI / 2;
  cavity.position.set(0, y, 0.012);
  g.add(cavity);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.045), copperMat);
    coil.position.set(Math.cos(a) * 0.125, y + Math.sin(a) * 0.125, 0.035);
    coil.rotation.z = a;
    g.add(coil);
  }

  // Central steel ball-bearing hub & inner bore
  const hubOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.12, 16), steelMat);
  hubOuter.rotation.x = Math.PI / 2;
  hubOuter.position.set(0, y, 0.02);
  g.add(hubOuter);
  const hubRace = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 16), darkHubMat);
  hubRace.position.set(0, y, 0.078);
  g.add(hubRace);
  const hubBore = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.135, 14), darkHubMat);
  hubBore.rotation.x = Math.PI / 2;
  hubBore.position.set(0, y, 0.02);
  g.add(hubBore);

  return finalizeGroundedGroup(g);
}

/**
 * #033 Induction Stator (`part_stator`)
 * Chalk-white & bio-teal Marathon cylindrical stator shell with laminated dark-steel
 * inner bore ringed internally by 10 gleaming wound copper electromagnetic pole coils.
 */
function buildPartStator(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.24, metalness: 0.1 });
  const tealMat = new THREE.MeshStandardMaterial({
    color: '#15d4b6',
    emissive: '#096355',
    emissiveIntensity: 0.32,
    roughness: 0.28,
    metalness: 0.16,
  });
  const ironCoreMat = new THREE.MeshStandardMaterial({ color: '#3b4452', roughness: 0.4, metalness: 0.5 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#e88248',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#702e0c',
    emissiveIntensity: 0.24,
  });

  const y = 0.2;

  // Hollow outer chalk-white cylindrical shell built from thick ring segments
  const outerShell = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.21, 24, 1, true), whiteMat);
  outerShell.rotation.x = Math.PI / 2;
  outerShell.position.y = y;
  g.add(outerShell);

  // Thick front & rear white/teal bezel rims enclosing the open hollow stator bore
  const frontRim = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.022, 10, 24), whiteMat);
  frontRim.position.set(0, y, 0.095);
  g.add(frontRim);
  const backRim = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.024, 10, 24), tealMat);
  backRim.position.set(0, y, -0.095);
  g.add(backRim);

  // 4 bio-teal Marathon structural mounting lugs around the outer circumference
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.068, 0.14), tealMat);
    lug.position.set(Math.cos(a) * 0.195, y + Math.sin(a) * 0.195, -0.015);
    lug.rotation.z = a;
    g.add(lug);
  }

  // Laminated dark-steel inner ring + 10 copper electromagnetic pole windings around the hollow bore
  const innerBore = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.18, 20, 1, true), ironCoreMat);
  innerBore.rotation.x = Math.PI / 2;
  innerBore.position.y = y;
  g.add(innerBore);

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.165), copperMat);
    pole.position.set(Math.cos(a) * 0.14, y + Math.sin(a) * 0.14, 0);
    pole.rotation.z = a;
    g.add(pole);

    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.178), ironCoreMat);
    tooth.position.set(Math.cos(a) * 0.115, y + Math.sin(a) * 0.115, 0);
    tooth.rotation.z = a;
    g.add(tooth);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #034 Servo Drive Motor (`part_servo_motor`)
 * Ribbed dark-charcoal rectangular electric servo motor body with vivid coral-red/orange
 * machined end-bells, bolted steel mounting flange, protruding splined drive shaft, and power lead.
 */
function buildPartServoMotor(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#2b323e', roughness: 0.44, metalness: 0.46 });
  const coralMat = new THREE.MeshStandardMaterial({
    color: '#e66550',
    roughness: 0.3,
    metalness: 0.24,
    emissive: '#5e1e14',
    emissiveIntensity: 0.2,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#b5c1d0',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#1c2430',
    emissiveIntensity: 0.16,
  });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.68, metalness: 0.18 });

  const cy = 0.125;

  // Finned dark charcoal rectangular stator housing
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.24), bodyMat);
  core.position.set(0, cy, -0.02);
  g.add(core);
  for (let i = -3; i <= 3; i++) {
    const finH = new THREE.Mesh(new THREE.BoxGeometry(0.244, 0.014, 0.22), bodyMat);
    finH.position.set(0, cy + i * 0.028, -0.02);
    g.add(finH);
    const finV = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.244, 0.22), bodyMat);
    finV.position.set(i * 0.028, cy, -0.02);
    g.add(finV);
  }

  // Vivid coral-terracotta machined front & rear end-bells
  const frontBell = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.246, 0.075), coralMat);
  frontBell.position.set(0, cy, 0.125);
  g.add(frontBell);
  const rearBell = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.246, 0.085), coralMat);
  rearBell.position.set(0, cy, -0.175);
  g.add(rearBell);

  // Heavy bolted brushed-steel front flange plate & circular pilot boss
  const flange = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.032), steelMat);
  flange.position.set(0, cy, 0.172);
  g.add(flange);
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.035, 18), bodyMat);
  boss.rotation.x = Math.PI / 2;
  boss.position.set(0, cy, 0.195);
  g.add(boss);

  // Protruding splined brushed-steel drive shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.115, 14), steelMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, cy, 0.245);
  g.add(shaft);

  // Flexible matte-black power pigtail cord & plug connector curving off the rear bell
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.06, -0.2),
    new THREE.Vector3(0.16, 0.045, -0.14),
    new THREE.Vector3(0.2, 0.03, -0.02),
    new THREE.Vector3(0.19, 0.028, 0.11),
  ]);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 12, 0.012, 8, false), cableMat);
  g.add(cord);
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.065, 10), bodyMat);
  plug.rotation.x = Math.PI / 2;
  plug.position.set(0.19, 0.028, 0.14);
  g.add(plug);

  return finalizeGroundedGroup(g);
}

/**
 * #111 Ballistic Turbine Motor (`part_turb_motor`)
 * High-thrust compact aerospace jet turbine core with bold Traxus safety-orange intake cowl,
 * 14 silver compressor fan blades around a pointed nose cone, multi-tier titanium exhaust,
 * and external braided fuel manifold lines.
 */
function buildPartTurbMotor(): THREE.Group {
  const g = new THREE.Group();
  const orangeCowlMat = new THREE.MeshStandardMaterial({
    color: '#ef6c16',
    roughness: 0.28,
    metalness: 0.16,
    emissive: '#6e2806',
    emissiveIntensity: 0.2,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#7d8a9c',
    roughness: 0.26,
    metalness: 0.54,
    emissive: '#18202c',
    emissiveIntensity: 0.18,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#252c38', roughness: 0.42, metalness: 0.5 });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#d4dde8',
    roughness: 0.2,
    metalness: 0.52,
    emissive: '#222c38',
    emissiveIntensity: 0.16,
  });

  const y = 0.185;

  // Bold Traxus safety-orange rounded intake cowl ring
  const cowlBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.185, 0.14, 24, 1, true), orangeCowlMat);
  cowlBody.rotation.x = Math.PI / 2;
  cowlBody.position.set(0, y, 0.14);
  g.add(cowlBody);
  const cowlLip = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.022, 10, 24), orangeCowlMat);
  cowlLip.position.set(0, y, 0.205);
  g.add(cowlLip);

  // Dark recessed intake backing & 14 gleaming silver angled compressor fan blades
  const intakeBack = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.06, 20), darkMetalMat);
  intakeBack.rotation.x = Math.PI / 2;
  intakeBack.position.set(0, y, 0.12);
  g.add(intakeBack);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.135, 0.042), bladeMat);
    blade.position.set(Math.cos(a) * 0.088, y + Math.sin(a) * 0.088, 0.162);
    blade.rotation.set(0, 0.42, a + Math.PI / 2);
    g.add(blade);
  }

  // Pointed aerodynamic silver spinner nose cone
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 16), bladeMat);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.set(0, y, 0.195);
  g.add(spinner);

  // Stepped machined titanium turbine core & tapered rear exhaust nozzle
  const midCore = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.174, 0.18, 22), titaniumMat);
  midCore.rotation.x = Math.PI / 2;
  midCore.position.set(0, y, -0.01);
  g.add(midCore);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 8, 22), darkMetalMat);
  collar.position.set(0, y, -0.095);
  g.add(collar);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.158, 0.14, 20), titaniumMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, y, -0.17);
  g.add(nozzle);

  // Twin external titanium fuel manifold tubes hugging both side flanks
  for (const sx of [-1, 1]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), bladeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(sx * 0.178, y - 0.03, 0.0);
    g.add(tube);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 05 — STRUCTURAL FRAMES, HOUSINGS, COOLING & POWDERS (10 Models)
// ---------------------------------------------------------------------------

/**
 * Helper: places a clean square-section structural strut connecting two 3D points.
 */
function addStrut(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  thickness: number,
  mat: THREE.Material
): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
}

/**
 * #019 Structural Frame (`part_struct_frame`)
 * Open hollow cobalt-blue tubular truss cube with 8 bolted matte-black corner brackets
 * and diagonal X-bracing across all faces.
 */
function buildPartStructFrame(): THREE.Group {
  const g = new THREE.Group();
  const blueStrutMat = new THREE.MeshStandardMaterial({
    color: '#3468d4',
    roughness: 0.3,
    metalness: 0.38,
    emissive: '#0e2254',
    emissiveIntensity: 0.2,
  });
  const cornerMat = new THREE.MeshStandardMaterial({ color: '#1d222c', roughness: 0.46, metalness: 0.48 });

  const h = 0.165;
  const cy = h + 0.025;
  const corners = (sx: number, sy: number, sz: number) => new THREE.Vector3(sx * h, cy + sy * h, sz * h);

  // 8 dark bolted corner gusset nodes
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const node = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.062), cornerMat);
        node.position.copy(corners(sx, sy, sz));
        g.add(node);
      }
    }
  }

  // 12 outer cobalt cube edge beams
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      addStrut(g, corners(-1, a, b), corners(1, a, b), 0.034, blueStrutMat);
      addStrut(g, corners(a, -1, b), corners(a, 1, b), 0.034, blueStrutMat);
      addStrut(g, corners(a, b, -1), corners(a, b, 1), 0.034, blueStrutMat);
    }
  }

  // Diagonal X-bracing struts across all 4 vertical faces + bottom face
  for (const sign of [-1, 1]) {
    // Front & back X
    addStrut(g, corners(-1, -1, sign), corners(1, 1, sign), 0.024, blueStrutMat);
    addStrut(g, corners(1, -1, sign), corners(-1, 1, sign), 0.024, blueStrutMat);
    // Left & right X
    addStrut(g, corners(sign, -1, -1), corners(sign, 1, 1), 0.024, blueStrutMat);
    addStrut(g, corners(sign, -1, 1), corners(sign, 1, -1), 0.024, blueStrutMat);
  }
  // Bottom X
  addStrut(g, corners(-1, -1, -1), corners(1, -1, 1), 0.022, blueStrutMat);
  addStrut(g, corners(1, -1, -1), corners(-1, -1, 1), 0.022, blueStrutMat);

  return finalizeGroundedGroup(g);
}

/**
 * #081 Heavy Exoskeletal Frame (`part_heavy_frame`)
 * Chunky dark slate-steel reinforced industrial truss cube with 8 bolted brushed-silver
 * corner armor caps and hub-joined X-braces across every face.
 */
function buildPartHeavyFrame(): THREE.Group {
  const g = new THREE.Group();
  const slateMat = new THREE.MeshStandardMaterial({
    color: '#4c596b',
    roughness: 0.34,
    metalness: 0.52,
    emissive: '#121822',
    emissiveIntensity: 0.18,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: '#9aa7b8',
    roughness: 0.28,
    metalness: 0.54,
    emissive: '#1b222e',
    emissiveIntensity: 0.16,
  });

  const h = 0.175;
  const cy = h + 0.03;
  const c = (sx: number, sy: number, sz: number) => new THREE.Vector3(sx * h, cy + sy * h, sz * h);

  // 8 heavy chamfered brushed-silver corner armor caps
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.088), capMat);
        cap.position.copy(c(sx, sy, sz));
        g.add(cap);
      }
    }
  }

  // Thick 12-edge dark steel beams
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      addStrut(g, c(-1, a, b), c(1, a, b), 0.044, slateMat);
      addStrut(g, c(a, -1, b), c(a, 1, b), 0.044, slateMat);
      addStrut(g, c(a, b, -1), c(a, b, 1), 0.044, slateMat);
    }
  }

  // Heavy X-bracing + central junction boss hub on all 6 faces
  for (const sign of [-1, 1]) {
    addStrut(g, c(-1, -1, sign), c(1, 1, sign), 0.026, slateMat);
    addStrut(g, c(1, -1, sign), c(-1, 1, sign), 0.026, slateMat);
    addStrut(g, c(sign, -1, -1), c(sign, 1, 1), 0.026, slateMat);
    addStrut(g, c(sign, -1, 1), c(sign, 1, -1), 0.026, slateMat);
    addStrut(g, c(-1, sign, -1), c(1, sign, 1), 0.026, slateMat);
    addStrut(g, c(1, sign, -1), c(-1, sign, 1), 0.026, slateMat);

    // Circular bolted center gusset hubs on each face
    const hubZ = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.036, 10), capMat);
    hubZ.rotation.x = Math.PI / 2;
    hubZ.position.set(0, cy, sign * h);
    g.add(hubZ);
    const hubX = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.036, 10), capMat);
    hubX.rotation.z = Math.PI / 2;
    hubX.position.set(sign * h, cy, 0);
    g.add(hubX);
    const hubY = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.036, 10), capMat);
    hubY.position.set(0, cy + sign * h, 0);
    g.add(hubY);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #110 Fused Cetinite Frame (`part_fused_frame`)
 * Sleek mirror-bright CNC-milled aerospace silver-white cetinite outer cube frame
 * housing thick recessed matte-carbon internal X-braces across all 6 faces.
 */
function buildPartFusedFrame(): THREE.Group {
  const g = new THREE.Group();
  const cetMat = new THREE.MeshStandardMaterial({
    color: '#e6edf6',
    roughness: 0.18,
    metalness: 0.48,
    emissive: '#364454',
    emissiveIntensity: 0.22,
  });
  const carbonBraceMat = new THREE.MeshStandardMaterial({
    color: '#232833',
    roughness: 0.56,
    metalness: 0.34,
  });

  const h = 0.165;
  const cy = h + 0.028;
  const c = (sx: number, sy: number, sz: number) => new THREE.Vector3(sx * h, cy + sy * h, sz * h);

  // Thick seamless CNC-milled silver-white outer structural cube beams
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      addStrut(g, c(-1, a, b), c(1, a, b), 0.056, cetMat);
      addStrut(g, c(a, -1, b), c(a, 1, b), 0.056, cetMat);
      addStrut(g, c(a, b, -1), c(a, b, 1), 0.056, cetMat);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.068), cetMat);
        corner.position.copy(c(sx, sy, sz));
        g.add(corner);
      }
    }
  }

  // Recessed thick matte-carbon internal X-bracing across all 6 faces
  const ih = h * 0.86;
  const ic = (sx: number, sy: number, sz: number) => new THREE.Vector3(sx * ih, cy + sy * ih, sz * ih);
  for (const sign of [-1, 1]) {
    addStrut(g, ic(-1, -1, sign), ic(1, 1, sign), 0.036, carbonBraceMat);
    addStrut(g, ic(1, -1, sign), ic(-1, 1, sign), 0.036, carbonBraceMat);
    addStrut(g, ic(sign, -1, -1), ic(sign, 1, 1), 0.036, carbonBraceMat);
    addStrut(g, ic(sign, -1, 1), ic(sign, 1, -1), 0.036, carbonBraceMat);
    addStrut(g, ic(-1, sign, -1), ic(1, sign, 1), 0.036, carbonBraceMat);
    addStrut(g, ic(1, sign, -1), ic(-1, sign, 1), 0.036, carbonBraceMat);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #091 Cetinite Housing (`part_cet_house`)
 * Hollow CNC-machined brushed-aluminum rectangular enclosure chassis with open top window,
 * hollow pass-through interior, screw holes, and angled side cooling louver vents.
 */
function buildPartCetHouse(): THREE.Group {
  const g = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({
    color: '#d4dde8',
    roughness: 0.22,
    metalness: 0.52,
    emissive: '#263242',
    emissiveIntensity: 0.2,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#8e9cad',
    roughness: 0.34,
    metalness: 0.5,
  });
  const ventMat = new THREE.MeshStandardMaterial({ color: '#242b35', roughness: 0.7 });

  const w = 0.27;
  const h = 0.145;
  const l = 0.46;
  const wall = 0.026;

  // Floor slab
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, wall, l), innerMat);
  floor.position.y = wall * 0.5;
  g.add(floor);

  // Left & right machined sidewalls
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(wall, h, l), aluMat);
    side.position.set(sx * (w * 0.5 - wall * 0.5), h * 0.5, 0);
    g.add(side);

    // 6 angled side cooling louver vents
    for (let i = 0; i < 6; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.068, 0.014), ventMat);
      vent.position.set(sx * (w * 0.5 + 0.001), h * 0.45, -0.07 + i * 0.032);
      vent.rotation.x = 0.32;
      g.add(vent);
    }
  }

  // Rear end-wall + open framed front bezel + open top perimeter rim
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w - wall * 2, h, wall), innerMat);
  backWall.position.set(0, h * 0.5, -l * 0.5 + wall * 0.5);
  g.add(backWall);

  const frontTopBar = new THREE.Mesh(new THREE.BoxGeometry(w, wall, 0.065), aluMat);
  frontTopBar.position.set(0, h - wall * 0.5, l * 0.5 - 0.0325);
  g.add(frontTopBar);
  const backTopBar = new THREE.Mesh(new THREE.BoxGeometry(w, wall, 0.065), aluMat);
  backTopBar.position.set(0, h - wall * 0.5, -l * 0.5 + 0.0325);
  g.add(backTopBar);

  // 4 corner precision screw holes along the top bezel
  for (const sx of [-0.11, 0.11]) {
    for (const sz of [-0.205, 0.205]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 8), ventMat);
      hole.position.set(sx, h + 0.001, sz);
      g.add(hole);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #096 Thermal Sink (`part_heat_sink`)
 * Heavy machined aluminum mounting baseplate topped with a dense array of 15 thin parallel
 * brushed-aluminum cooling fins pierced by twin gleaming U-shaped copper heatpipes.
 */
function buildPartHeatSink(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#c4cfdc',
    roughness: 0.26,
    metalness: 0.52,
    emissive: '#1e2836',
    emissiveIntensity: 0.16,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: '#aeb9c7',
    roughness: 0.3,
    metalness: 0.54,
    emissive: '#19212e',
    emissiveIntensity: 0.14,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#ee8a4c',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#75310c',
    emissiveIntensity: 0.22,
  });
  const screwMat = new THREE.MeshStandardMaterial({ color: '#333b48', roughness: 0.45, metalness: 0.5 });

  // Thick machined aluminum mounting flange baseplate
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.036, 0.39), baseMat);
  base.position.y = 0.018;
  g.add(base);

  for (const sx of [-0.16, 0.16]) {
    for (const sz of [-0.16, 0.16]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 8), screwMat);
      hole.position.set(sx, 0.02, sz);
      g.add(hole);
    }
  }

  // Dense parallel radiator fin stack (15 thin aluminum fins)
  for (let i = 0; i < 15; i++) {
    const fx = -0.14 + i * 0.02;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.21, 0.28), finMat);
    fin.position.set(fx, 0.14, 0);
    g.add(fin);
  }

  // Twin gleaming copper heatpipes curving out the front face into the baseplate
  for (const px of [-0.065, 0.065]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 0.035, 0.155),
      new THREE.Vector3(px, 0.075, 0.18),
      new THREE.Vector3(px, 0.125, 0.15),
      new THREE.Vector3(px, 0.125, -0.16),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 10, false), copperMat);
    g.add(pipe);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #109 Cryo-Cooling Module (`part_cryo_cool`)
 * Arachne dark-charcoal and vibrant violet-purple ribbed cryo heat-exchanger block
 * with 4 gleaming brushed-silver curved cryogen loop tubes arching across the front face.
 */
function buildPartCryoCool(): THREE.Group {
  const g = new THREE.Group();
  const purpleFinMat = new THREE.MeshStandardMaterial({
    color: '#a348db',
    roughness: 0.28,
    metalness: 0.3,
    emissive: '#47156b',
    emissiveIntensity: 0.28,
  });
  const darkHousingMat = new THREE.MeshStandardMaterial({
    color: '#252a36',
    roughness: 0.42,
    metalness: 0.46,
  });
  const cryoPipeMat = new THREE.MeshStandardMaterial({
    color: '#dce5f0',
    roughness: 0.2,
    metalness: 0.52,
    emissive: '#283547',
    emissiveIntensity: 0.18,
  });

  // Dark structural front & rear end-cap manifolds
  const frontCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.075), darkHousingMat);
  frontCap.position.set(0, 0.14, 0.11);
  g.add(frontCap);
  const rearCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.075), darkHousingMat);
  rearCap.position.set(0, 0.14, -0.16);
  g.add(rearCap);

  // Core radiator block + 8 vivid violet-purple parallel cryo radiator fins
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.2), darkHousingMat);
  core.position.set(0, 0.14, -0.025);
  g.add(core);
  for (let i = 0; i < 8; i++) {
    const fz = -0.115 + i * 0.026;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.328, 0.286, 0.015), purpleFinMat);
    fin.position.set(0, 0.145, fz);
    g.add(fin);
  }

  // 4 gleaming silver vertical U-loop cryogen coolant pipes arching cleanly across the front face
  for (let i = 0; i < 4; i++) {
    const px = -0.105 + i * 0.07;
    const loop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 0.055, 0.135),
      new THREE.Vector3(px, 0.065, 0.215),
      new THREE.Vector3(px, 0.225, 0.215),
      new THREE.Vector3(px, 0.235, 0.135),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(loop, 14, 0.02, 10, false), cryoPipeMat);
    g.add(tube);
  }

  // Side pressure gauge port fittings
  for (const sx of [-1, 1]) {
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12), cryoPipeMat);
    port.rotation.z = Math.PI / 2;
    port.position.set(sx * 0.165, 0.12, 0.11);
    g.add(port);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #113 Containment Pressure Cube (`part_press_cube`)
 * Heavy bolted dark-gunmetal armored pressure cube with circular recessed viewport rings
 * on all 5 visible faces glowing intensely with contained neon violet-magenta plasma.
 */
function buildPartPressCube(): THREE.Group {
  const g = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    color: '#282e3b',
    roughness: 0.36,
    metalness: 0.52,
    emissive: '#0e1118',
    emissiveIntensity: 0.18,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: '#465063',
    roughness: 0.3,
    metalness: 0.54,
  });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: '#ea85ff',
    emissive: '#b832f5',
    emissiveIntensity: 1.75,
    roughness: 0.12,
  });

  const s = 0.34;
  const cy = s * 0.5;

  // Heavy beveled armor block
  const body = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), armorMat);
  body.position.y = cy;
  g.add(body);

  // Corner bumper ribs
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.068), bezelMat);
        bolt.position.set(sx * (s * 0.5 - 0.025), cy + sy * (s * 0.5 - 0.025), sz * (s * 0.5 - 0.025));
        g.add(bolt);
      }
    }
  }

  // Circular armored porthole bezels + glowing violet-magenta plasma dome lenses on 5 visible faces
  const addPorthole = (pos: [number, number, number], rot: [number, number, number]) => {
    const pg = new THREE.Group();
    pg.position.set(...pos);
    pg.rotation.set(...rot);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 10, 20), bezelMat);
    pg.add(ring);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.098, 14, 10), plasmaMat);
    lens.scale.set(1, 1, 0.32);
    pg.add(lens);

    g.add(pg);
  };

  const fOff = s * 0.5 + 0.004;
  addPorthole([0, cy, fOff], [0, 0, 0]);
  addPorthole([0, cy, -fOff], [0, Math.PI, 0]);
  addPorthole([fOff, cy, 0], [0, Math.PI / 2, 0]);
  addPorthole([-fOff, cy, 0], [0, -Math.PI / 2, 0]);
  addPorthole([0, s + 0.004, 0], [-Math.PI / 2, 0, 0]);

  return finalizeGroundedGroup(g);
}

/**
 * #046 Refined Silica (`part_silica`)
 * Low-profile rectangular chalk-white Marathon lab containment tray filled with a heaped
 * mound of pure snow-white crystalline silica powder under a clear sealed specimen lid.
 */
function buildPartSilica(): THREE.Group {
  const g = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: '#e6ecf2', roughness: 0.3, metalness: 0.1 });
  const powderMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.94,
    metalness: 0.02,
    emissive: '#334155',
    emissiveIntensity: 0.14,
    flatShading: true,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: '#dcebf7',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.28,
  });
  const inkMat = new THREE.MeshStandardMaterial({ color: '#262d38', roughness: 0.5 });

  // Rectangular white tray base & raised lip walls
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.024, 0.45), trayMat);
  floor.position.y = 0.012;
  g.add(floor);
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.068, 0.45), trayMat);
    wall.position.set(sx * 0.163, 0.036, 0);
    g.add(wall);
  }
  for (const sz of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.068, 0.024), trayMat);
    wall.position.set(0, 0.036, sz * 0.213);
    g.add(wall);
  }
  // Micro barcode ticks along front rim
  for (const bx of [-0.08, -0.05, -0.02, 0.04, 0.07]) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.008), inkMat);
    tick.position.set(bx, 0.036, 0.228);
    g.add(tick);
  }

  // Heaped snow-white silica powder mound inside tray
  const mound = new THREE.Mesh(
    createRockGeo({ radius: 0.16, detail: 1, seed: 1401, sx: 0.92, sy: 0.38, sz: 1.18, crag: 0.14 }),
    powderMat
  );
  mound.position.set(0, 0.046, 0);
  g.add(mound);

  // Clear transparent top cover lid
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.44), lidMat);
  lid.position.y = 0.076;
  g.add(lid);

  return finalizeGroundedGroup(g);
}

/**
 * #063 Epoxy Resin (`part_epoxy`)
 * Round chalk-white graduated lab dish heaped full with a shimmering cluster of glossy
 * cobalt-royal blue translucent polymer resin pellets/beads.
 */
function buildPartEpoxy(): THREE.Group {
  const g = new THREE.Group();
  const dishMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.28, metalness: 0.08 });
  const tickMat = new THREE.MeshStandardMaterial({ color: '#333c4a', roughness: 0.5 });
  const beadMat1 = new THREE.MeshStandardMaterial({
    color: '#2563eb',
    roughness: 0.12,
    metalness: 0.18,
    emissive: '#102d7a',
    emissiveIntensity: 0.35,
  });
  const beadMat2 = new THREE.MeshStandardMaterial({
    color: '#4c88ff',
    roughness: 0.1,
    metalness: 0.16,
    emissive: '#173ca3',
    emissiveIntensity: 0.32,
  });

  // Circular chalk-white graduated laboratory bowl
  const bowlFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.195, 0.03, 24), dishMat);
  bowlFloor.position.y = 0.015;
  g.add(bowlFloor);
  const bowlWall = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.095, 24, 1, true), dishMat);
  bowlWall.position.y = 0.05;
  g.add(bowlWall);
  const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.206, 0.012, 8, 24), dishMat);
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.position.y = 0.098;
  g.add(bowlRim);

  // Subtle dark graduation marks around the white dish side
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.008, i % 3 === 0 ? 0.028 : 0.016, 0.008), tickMat);
    tick.position.set(Math.cos(a) * 0.208, 0.032, Math.sin(a) * 0.208);
    tick.rotation.y = -a;
    g.add(tick);
  }

  // Shimmering mound of glossy cobalt-blue resin pellets heaped in the bowl
  const coreMound = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 10), beadMat1);
  coreMound.scale.set(1, 0.44, 1);
  coreMound.position.y = 0.072;
  g.add(coreMound);

  const rand = mulberry32(1501);
  const beadGeo = new THREE.SphereGeometry(0.026, 8, 6);
  for (let i = 0; i < 36; i++) {
    const r = Math.sqrt(rand()) * 0.165;
    const a = rand() * Math.PI * 2;
    const hCurve = Math.max(0, 1 - (r / 0.185) ** 2);
    const bead = new THREE.Mesh(beadGeo, i % 2 === 0 ? beadMat2 : beadMat1);
    bead.position.set(Math.cos(a) * r, 0.088 + hCurve * 0.068, Math.sin(a) * r);
    bead.scale.set(1, 0.9, 1);
    g.add(bead);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #112 Micro-Cuprite Powder (`part_cup_powder`)
 * Matte-black anodized laboratory sample dish with clear glass rim holding a peaked
 * shimmering mound of fine metallic copper-bronze micro-powder.
 */
function buildPartCupPowder(): THREE.Group {
  const g = new THREE.Group();
  const dishMat = new THREE.MeshStandardMaterial({
    color: '#20252f',
    roughness: 0.42,
    metalness: 0.45,
  });
  const glassRimMat = new THREE.MeshStandardMaterial({
    color: '#dcebf7',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
  });
  const powderMat = new THREE.MeshStandardMaterial({
    color: '#e07a3c',
    roughness: 0.44,
    metalness: 0.48,
    emissive: '#6e2d0a',
    emissiveIntensity: 0.24,
    flatShading: true,
  });
  const sparkleMat = new THREE.MeshStandardMaterial({
    color: '#ffa86b',
    roughness: 0.22,
    metalness: 0.52,
    emissive: '#8f3f0e',
    emissiveIntensity: 0.28,
  });

  // Circular matte-black anodized base tray + clear glass perimeter collar
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.21, 0.056, 24), dishMat);
  base.position.y = 0.028;
  g.add(base);
  const rimGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.052, 24, 1, true), glassRimMat);
  rimGlass.position.y = 0.08;
  g.add(rimGlass);
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.008, 8, 24), glassRimMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 0.106;
  g.add(topRing);

  // Softly peaked conical mound of fine shimmering copper micro-powder
  const mound = new THREE.Mesh(new THREE.ConeGeometry(0.192, 0.09, 20), powderMat);
  mound.position.y = 0.095;
  g.add(mound);

  // Fine metallic copper glint grains across the surface of the powder cone
  const rand = mulberry32(1601);
  const grainGeo = new THREE.OctahedronGeometry(0.012, 0);
  for (let i = 0; i < 24; i++) {
    const r = Math.sqrt(rand()) * 0.15;
    const a = rand() * Math.PI * 2;
    const gy = 0.062 + (1 - r / 0.19) * 0.072;
    const grain = new THREE.Mesh(grainGeo, sparkleMat);
    grain.position.set(Math.cos(a) * r, gy, Math.sin(a) * r);
    grain.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    g.add(grain);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 06 — ELECTRONICS, CIRCUITS, COMPUTE & QUANTUM PROCESSORS (10 Models)
// ---------------------------------------------------------------------------

/**
 * #043 Logic Limiter (`elec_logic_lim`)
 * Chalk-white ceramic square micro-circuit substrate with centered black silicon die,
 * dual rows of gleaming gold DIP leg pins, and a glowing cyan micro status LED.
 */
function buildElecLogicLim(): THREE.Group {
  const g = new THREE.Group();
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.28, metalness: 0.1 });
  const siliconMat = new THREE.MeshStandardMaterial({ color: '#1d222c', roughness: 0.36, metalness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#805a00',
    emissiveIntensity: 0.24,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: '#5cf9f0',
    emissive: '#06d6c4',
    emissiveIntensity: 1.5,
    roughness: 0.16,
  });

  // Ceramic square chip carrier body lifted cleanly on gold DIP legs
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.052, 0.36), ceramicMat);
  body.position.y = 0.08;
  g.add(body);

  // Dark matte silicon IC die centered on top + tiny perimeter leads
  const die = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.022, 0.165), siliconMat);
  die.position.y = 0.114;
  g.add(die);

  // Glowing cyan micro status indicator strip
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.012, 0.11), ledMat);
  led.position.set(-0.125, 0.106, 0.04);
  g.add(led);

  // Two rows of 8 gleaming gold DIP leg pins along left & right flanks
  const pinGeo = new THREE.BoxGeometry(0.016, 0.072, 0.016);
  for (const sx of [-0.155, 0.155]) {
    for (let i = 0; i < 8; i++) {
      const pz = -0.14 + i * 0.04;
      const pin = new THREE.Mesh(pinGeo, goldMat);
      pin.position.set(sx, 0.036, pz);
      g.add(pin);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #047 Thoughtwave Oscillator (`elec_oscillator`)
 * Anodized matte-black aluminum housing with recessed top cradle exposing twin glowing
 * violet-magenta vacuum oscillator tubes and front gold terminal pins.
 */
function buildElecOscillator(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#232833',
    roughness: 0.36,
    metalness: 0.5,
    emissive: '#0b0e14',
    emissiveIntensity: 0.18,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#f2d4ff',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.36,
  });
  const filamentMat = new THREE.MeshStandardMaterial({
    color: '#f094ff',
    emissive: '#c026d3',
    emissiveIntensity: 1.85,
    roughness: 0.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f2c444',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#755000',
    emissiveIntensity: 0.22,
  });
  const silverCapMat = new THREE.MeshStandardMaterial({ color: '#b8c4d4', roughness: 0.24, metalness: 0.54 });

  // Lower dark aluminum chassis + raised side walls framing the recessed tube bay
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.115, 0.44), bodyMat);
  base.position.y = 0.058;
  g.add(base);
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.085, 0.44), bodyMat);
    wall.position.set(sx * 0.134, 0.145, 0);
    g.add(wall);
  }
  for (const sz of [-1, 1]) {
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.085, 0.042), bodyMat);
    endWall.position.set(0, 0.145, sz * 0.199);
    g.add(endWall);
  }

  // Twin horizontal glowing violet-magenta glass vacuum oscillator tubes
  for (const tx of [-0.062, 0.062]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.3, 16), glassMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(tx, 0.15, 0);
    g.add(tube);

    const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 12), filamentMat);
    fil.rotation.x = Math.PI / 2;
    fil.position.set(tx, 0.15, 0);
    g.add(fil);

    for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 14), silverCapMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(tx, 0.15, sz * 0.15);
      g.add(cap);
    }
  }

  // Front gleaming gold connector pin array
  for (const px of [-0.08, -0.04, 0.04, 0.08]) {
    for (const py of [0.05, 0.085]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.065, 8), goldMat);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(px, py, 0.245);
      g.add(pin);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #067 Fractal Circuit (`elec_fractal`)
 * Matte teal-green PCB expansion card with notched gleaming gold edge-connector fingers,
 * centered dark ASIC processor chip, SMD capacitors, and copper trace buses.
 */
function buildElecFractal(): THREE.Group {
  const g = new THREE.Group();
  const pcbMat = new THREE.MeshStandardMaterial({
    color: '#22665e',
    roughness: 0.42,
    metalness: 0.16,
    emissive: '#0a2622',
    emissiveIntensity: 0.2,
  });
  const icMat = new THREE.MeshStandardMaterial({ color: '#1e242e', roughness: 0.42, metalness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#7d5800',
    emissiveIntensity: 0.24,
  });
  const smdMat = new THREE.MeshStandardMaterial({ color: '#c4cfdc', roughness: 0.28, metalness: 0.5 });

  // Main matte teal PCB board
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.026, 0.42), pcbMat);
  board.position.set(0, 0.013, -0.025);
  g.add(board);

  // Notched gold edge-connector finger tabs along front edge
  const tabL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.068), goldMat);
  tabL.position.set(-0.08, 0.012, 0.215);
  g.add(tabL);
  const tabR = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.068), goldMat);
  tabR.position.set(0.122, 0.012, 0.215);
  g.add(tabR);

  // Central square ASIC processor chip + secondary memory chips
  const mainChip = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.026, 0.115), icMat);
  mainChip.position.set(0, 0.036, -0.02);
  g.add(mainChip);

  const subChips: Array<[number, number, number, number]> = [
    [-0.11, -0.13, 0.06, 0.08],
    [0.11, -0.12, 0.07, 0.06],
    [-0.11, 0.09, 0.065, 0.055],
    [0.11, 0.08, 0.055, 0.075],
  ];
  for (const [cx, cz, cw, cd] of subChips) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.018, cd), icMat);
    ch.position.set(cx, 0.032, cz);
    g.add(ch);
  }

  // Gold circuit trace buses & tiny metallic SMD capacitors
  for (const tx of [-0.04, 0.0, 0.04]) {
    const trace = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.006, 0.34), goldMat);
    trace.position.set(tx, 0.028, 0.0);
    g.add(trace);
  }
  for (let i = 0; i < 6; i++) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.028, 10), smdMat);
    cap.position.set(-0.13 + (i % 3) * 0.13, 0.038, i < 3 ? -0.185 : 0.145);
    g.add(cap);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #068 Synapse Connector (`elec_synapse`)
 * Chunky chalk-white & anodized cyan-teal Marathon industrial plug module with a knurled
 * rear locking collar and dense double row of gleaming gold precision bus pins.
 */
function buildElecSynapse(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.24, metalness: 0.1 });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: '#2aaad0',
    roughness: 0.26,
    metalness: 0.24,
    emissive: '#0c4a63',
    emissiveIntensity: 0.24,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1d232c', roughness: 0.5, metalness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#7d5800',
    emissiveIntensity: 0.24,
  });

  const y = 0.095;

  // Chalk-white central ergonomic plug chassis
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.24), whiteMat);
  body.position.set(0, y, -0.02);
  g.add(body);

  // Anodized cyan-teal front connector shroud hood
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.145, 0.12), cyanMat);
  shroud.position.set(0, y, 0.145);
  g.add(shroud);
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.1, 0.06), darkMat);
  cavity.position.set(0, y, 0.185);
  g.add(cavity);

  // Double row of 10 gleaming gold bus pins extending cleanly from the cyan shroud
  const pinGeo = new THREE.BoxGeometry(0.012, 0.012, 0.085);
  for (const py of [y - 0.022, y + 0.022]) {
    for (let i = 0; i < 10; i++) {
      const px = -0.108 + i * 0.024;
      const pin = new THREE.Mesh(pinGeo, goldMat);
      pin.position.set(px, py, 0.22);
      g.add(pin);
    }
  }

  // Knurled cylindrical cyan-teal & white rear cable locking collar
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.065, 18), whiteMat);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, y, -0.165);
  g.add(neck);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.085, 18), cyanMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, y, -0.225);
  g.add(collar);

  return finalizeGroundedGroup(g);
}

/**
 * #082 CyberAcme Compute Core (`elec_compute`)
 * Heavy chalk-white & matte-black modular CyberAcme server blade brick with dense top
 * radiator heatsink fins, glowing cyan LED front diagnostic matrix, and gold side pins.
 */
function buildElecCompute(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.24, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.44, metalness: 0.44 });
  const finMat = new THREE.MeshStandardMaterial({
    color: '#b8c4d4',
    roughness: 0.26,
    metalness: 0.54,
    emissive: '#1b2432',
    emissiveIntensity: 0.16,
  });
  const cyanLedMat = new THREE.MeshStandardMaterial({
    color: '#4af7e8',
    emissive: '#06d6c4',
    emissiveIntensity: 1.55,
    roughness: 0.16,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.2,
    metalness: 0.54,
  });

  // Main dark inner chassis core
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.23, 0.44), darkMat);
  core.position.y = 0.115;
  g.add(core);

  // Chalk-white front & rear armor cowls framing the recessed top heatsink
  const frontCowl = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.245, 0.12), whiteMat);
  frontCowl.position.set(0, 0.124, 0.145);
  g.add(frontCowl);
  const rearCowl = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.245, 0.12), whiteMat);
  rearCowl.position.set(0, 0.124, -0.145);
  g.add(rearCowl);
  // Lower white side skirts
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.12, 0.44), whiteMat);
    skirt.position.set(sx * 0.145, 0.068, 0);
    g.add(skirt);
  }

  // Dense brushed-aluminum top cooling fin array spanning the middle bay
  for (let i = 0; i < 11; i++) {
    const fx = -0.11 + i * 0.022;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.085, 0.2), finMat);
    fin.position.set(fx, 0.228, 0);
    g.add(fin);
  }

  // Front dark backplane face glowing with cyan LED diagnostic matrix dots + gold pin columns
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.2, 0.02), darkMat);
  frontPlate.position.set(0, 0.12, 0.215);
  g.add(frontPlate);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.014), cyanLedMat);
      dot.position.set(-0.048 + c * 0.032, 0.145 + r * 0.028, 0.226);
      g.add(dot);
    }
  }
  for (const sx of [-0.105, 0.105]) {
    const pinBar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.026), goldMat);
    pinBar.position.set(sx, 0.12, 0.226);
    g.add(pinBar);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #097 Telemetry Relay Unit (`elec_relay`)
 * Chalk-white & deep teal-blue rounded transceiver base unit with twin gold SMA coax ports,
 * green status LED, and a tilted diamond-shaped copper directional micro-dish antenna on top.
 */
function buildElecRelay(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.24, metalness: 0.1 });
  const tealBaseMat = new THREE.MeshStandardMaterial({
    color: '#176e7f',
    roughness: 0.3,
    metalness: 0.2,
    emissive: '#072c36',
    emissiveIntensity: 0.22,
  });
  const copperDishMat = new THREE.MeshStandardMaterial({
    color: '#f09c68',
    roughness: 0.2,
    metalness: 0.52,
    emissive: '#753810',
    emissiveIntensity: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.22,
    metalness: 0.54,
  });
  const greenLedMat = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    emissive: '#22c55e',
    emissiveIntensity: 1.5,
  });

  // Lower deep-teal transceiver chassis + upper chalk-white deck plate
  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.095, 0.34), tealBaseMat);
  lower.position.y = 0.048;
  g.add(lower);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.386, 0.036, 0.346), whiteMat);
  deck.position.y = 0.112;
  g.add(deck);

  // Twin gleaming gold SMA coax connectors on front face + tiny green LED
  for (const sx of [-0.095, 0.095]) {
    const coax = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 12), goldMat);
    coax.rotation.x = Math.PI / 2;
    coax.position.set(sx, 0.055, 0.19);
    g.add(coax);
  }
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.012), greenLedMat);
  led.position.set(0, 0.132, 0.115);
  g.add(led);

  // Articulated gimbal pedestal + tilted diamond-shaped hammered copper directional micro-dish
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.12), tealBaseMat);
  mount.position.set(0, 0.15, -0.02);
  g.add(mount);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.09, 12), copperDishMat);
  stalk.position.set(0, 0.205, -0.02);
  g.add(stalk);

  const dishGroup = new THREE.Group();
  dishGroup.position.set(0, 0.285, -0.01);
  dishGroup.rotation.set(0.32, Math.PI / 4, 0);

  // Concave diamond copper dish constructed from 4 angled petal facets around central feed horn
  const dishBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.24), copperDishMat);
  dishGroup.add(dishBase);
  const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.065, 10), whiteMat);
  feedHorn.position.y = 0.038;
  dishGroup.add(feedHorn);
  for (const sign of [-1, 1]) {
    const lipX = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.032, 0.02), copperDishMat);
    lipX.position.set(0, 0.018, sign * 0.12);
    lipX.rotation.x = sign * -0.35;
    dishGroup.add(lipX);
    const lipZ = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.032, 0.25), copperDishMat);
    lipZ.position.set(sign * 0.12, 0.018, 0);
    lipZ.rotation.z = sign * 0.35;
    dishGroup.add(lipZ);
  }
  g.add(dishGroup);

  return finalizeGroundedGroup(g);
}

/**
 * #098 Paradox Supercomputer (`elec_paradox`)
 * Iconic chalk-white chamfered exoskeleton cube housing gleaming 24k gold processor dies
 * surrounded by glowing cyan-blue circuit pin arrays embedded across all 5 visible faces.
 */
function buildElecParadox(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.22, metalness: 0.12 });
  const darkCoreMat = new THREE.MeshStandardMaterial({ color: '#1b202b', roughness: 0.48, metalness: 0.42 });
  const goldDieMat = new THREE.MeshStandardMaterial({
    color: '#fad048',
    roughness: 0.18,
    metalness: 0.54,
    emissive: '#8a6000',
    emissiveIntensity: 0.26,
  });
  const cyanBusMat = new THREE.MeshStandardMaterial({
    color: '#4cf0ff',
    emissive: '#08b8d8',
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  const s = 0.35;
  const h = s * 0.5;
  const cy = h;

  // Inner dark compute chassis cube
  const inner = new THREE.Mesh(new THREE.BoxGeometry(s * 0.88, s * 0.88, s * 0.88), darkCoreMat);
  inner.position.y = cy;
  g.add(inner);

  // Chalk-white 12-edge chamfered outer exoskeleton frame
  const b = 0.048;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const ex = new THREE.Mesh(new THREE.BoxGeometry(s, b, b), whiteMat);
      ex.position.set(0, cy + x * (h - b * 0.45), y * (h - b * 0.45));
      g.add(ex);
      const ey = new THREE.Mesh(new THREE.BoxGeometry(b, s, b), whiteMat);
      ey.position.set(x * (h - b * 0.45), cy, y * (h - b * 0.45));
      g.add(ey);
      const ez = new THREE.Mesh(new THREE.BoxGeometry(b, b, s), whiteMat);
      ez.position.set(x * (h - b * 0.45), cy + y * (h - b * 0.45), 0);
      g.add(ez);
    }
  }

  // Gold processor die + glowing cyan radial bus traces mounted on all 5 visible faces
  const addProcessorFace = (pos: [number, number, number], rot: [number, number, number]) => {
    const fg = new THREE.Group();
    fg.position.set(...pos);
    fg.rotation.set(...rot);

    // Glowing cyan pin trace grid backing
    const busH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.012), cyanBusMat);
    fg.add(busH);
    const busV = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.012), cyanBusMat);
    fg.add(busV);

    // Raised 24k gold processor die
    const die = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.135, 0.026), goldDieMat);
    die.position.z = 0.012;
    fg.add(die);

    g.add(fg);
  };

  const fOff = h - 0.022;
  addProcessorFace([0, cy, fOff], [0, 0, 0]);
  addProcessorFace([0, cy, -fOff], [0, Math.PI, 0]);
  addProcessorFace([fOff, cy, 0], [0, Math.PI / 2, 0]);
  addProcessorFace([-fOff, cy, 0], [0, -Math.PI / 2, 0]);
  addProcessorFace([0, s - 0.022, 0], [-Math.PI / 2, 0, 0]);

  return finalizeGroundedGroup(g);
}

/**
 * #135 Anomaly Fluctuator (`elec_fluctuator`)
 * Lavender-slate beveled circuit blade module with twin glowing violet-white circular
 * harmonic resonance rings and 4 gleaming gold edge contact pads at both ends.
 */
function buildElecFluctuator(): THREE.Group {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#9b8fb8',
    roughness: 0.3,
    metalness: 0.3,
    emissive: '#261e3d',
    emissiveIntensity: 0.22,
  });
  const bayMat = new THREE.MeshStandardMaterial({ color: '#39344f', roughness: 0.42, metalness: 0.4 });
  const glowRingMat = new THREE.MeshStandardMaterial({
    color: '#f2c8ff',
    emissive: '#b855f7',
    emissiveIntensity: 1.65,
    roughness: 0.14,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.2,
    metalness: 0.54,
  });

  // Sleek lavender-slate beveled chassis slab
  const body = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.29, topW: 0.265, height: 0.068, botL: 0.48, topL: 0.455 }),
    shellMat
  );
  g.add(body);

  // Recessed dark center bay
  const bay = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.012, 0.35), bayMat);
  bay.position.y = 0.066;
  g.add(bay);

  // Twin side-by-side glowing violet harmonic resonance emitters
  for (const rz of [-0.09, 0.09]) {
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 10, 22), glowRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.set(0, 0.076, rz);
    g.add(outerRing);

    const innerDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.014, 16), bayMat);
    innerDisk.position.set(0, 0.075, rz);
    g.add(innerDisk);

    const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 8, 16), glowRingMat);
    innerHalo.rotation.x = Math.PI / 2;
    innerHalo.position.set(0, 0.083, rz);
    g.add(innerHalo);
  }

  // 4 gleaming gold edge contact pads along front & rear nose edges
  for (const sz of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const px = -0.072 + i * 0.048;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.032), goldMat);
      pad.position.set(px, 0.032, sz * 0.238);
      g.add(pad);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #145 Superposition Resonator (`elec_super_res`)
 * Horizontal borosilicate glass vacuum cylinder capped by machined titanium end-bells,
 * housing a luminous violet-indigo triple-electrode quantum filament assembly inside.
 */
function buildElecSuperRes(): THREE.Group {
  const g = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#b8c4d4',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#1e2736',
    emissiveIntensity: 0.18,
  });
  const darkCapMat = new THREE.MeshStandardMaterial({ color: '#242936', roughness: 0.36, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dcc8ff',
    roughness: 0.08,
    metalness: 0.14,
    transparent: true,
    opacity: 0.34,
  });
  const plasmaFilMat = new THREE.MeshStandardMaterial({
    color: '#e6b8ff',
    emissive: '#9333ea',
    emissiveIntensity: 1.85,
    roughness: 0.12,
  });

  const y = 0.12;

  // Clear horizontal borosilicate glass chamber
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.34, 22), glassMat);
  glass.rotation.x = Math.PI / 2;
  glass.position.y = y;
  g.add(glass);

  // Twin stepped machined dark-titanium & silver end caps
  for (const sz of [-1, 1]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.042, 20), titaniumMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, y, sz * 0.185);
    g.add(collar);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.068, 20), darkCapMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, y, sz * 0.232);
    g.add(cap);

    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.025, 16), titaniumMat);
    boss.rotation.x = Math.PI / 2;
    boss.position.set(0, y, sz * 0.27);
    g.add(boss);
  }

  // Luminous violet-indigo triple parallel quantum filament electrodes suspended inside
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 10), plasmaFilMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(Math.cos(a) * 0.042, y + Math.sin(a) * 0.042, 0);
    g.add(rod);
  }
  const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.22, 14), plasmaFilMat);
  coreGlow.rotation.x = Math.PI / 2;
  coreGlow.position.y = y;
  coreGlow.scale.set(0.55, 1, 0.55);
  g.add(coreGlow);

  return finalizeGroundedGroup(g);
}

/**
 * #146 Neural-Quantum Core (`elec_nq_core`)
 * Chamfered cuboctahedron mirror-white & dark obsidian quantum processor core with
 * gold perimeter pins revealing a blazing violet-magenta neural energy lattice inside.
 */
function buildElecNqCore(): THREE.Group {
  const g = new THREE.Group();
  const whiteFrameMat = new THREE.MeshStandardMaterial({
    color: '#e6edf6',
    roughness: 0.22,
    metalness: 0.34,
    emissive: '#283242',
    emissiveIntensity: 0.18,
  });
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#1d212e',
    roughness: 0.32,
    metalness: 0.5,
  });
  const violetPlasmaMat = new THREE.MeshStandardMaterial({
    color: '#ee8cff',
    emissive: '#b832ff',
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f5ca48',
    roughness: 0.2,
    metalness: 0.54,
  });

  const cy = 0.185;

  // Blazing glowing neural-quantum octahedron plasma core inside
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), violetPlasmaMat);
  core.position.y = cy;
  g.add(core);

  // Dark inner structural ribs crisscrossing the glowing core
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 8, 16), obsidianMat);
    ring.position.y = cy;
    if (i === 0) ring.rotation.x = Math.PI / 2;
    if (i === 1) ring.rotation.y = Math.PI / 2;
    g.add(ring);
  }

  // Chamfered white exoskeleton outer cage (3 orthogonal octagonal collar hoops)
  for (let i = 0; i < 3; i++) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.025, 8, 8), whiteFrameMat);
    hoop.position.y = cy;
    if (i === 0) {
      hoop.rotation.x = Math.PI / 2;
      hoop.rotation.z = Math.PI / 8;
    } else if (i === 1) {
      hoop.rotation.y = Math.PI / 2;
      hoop.rotation.z = Math.PI / 8;
    } else {
      hoop.rotation.z = Math.PI / 8;
    }
    g.add(hoop);
  }

  // 8 dark obsidian chamfered corner armor nodes seated flush onto the white cuboctahedron vertices
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), obsidianMat);
        cap.position.set(sx * 0.098, cy + sy * 0.098, sz * 0.098);
        g.add(cap);
      }
    }
  }
  for (const sx of [-1, 1]) {
    const pinBar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.024), goldMat);
    pinBar.position.set(sx * 0.195, cy, 0);
    g.add(pinBar);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 07 — PACKAGED LIQUID PRESSURE CANISTERS & GAS CYLINDERS (10 Models)
// ---------------------------------------------------------------------------

interface CanisterSpec {
  bodyColor: string;
  bodyMetal?: number;
  bodyRough?: number;
  ribColor: string;
  accentColor: string;
  accentMetal?: number;
  capColor: string;
  capAccent?: string;
  capSilver?: boolean;
  fluidColor: string;
  fluidEmissive?: string;
  fluidEmissiveIntensity?: number;
  isEmpty?: boolean;
  sideWindow?: boolean;
  compactHandle?: boolean;
}

/**
 * Shared authentic Marathon ribbed pressure jerry-can builder with chamfered chassis,
 * recessed top carry handle, angled filler spout & knurled cap, horizontal grip ribs,
 * faction/fluid livery stripe, and illuminated vertical sight-glass level window.
 */
function buildMarathonCanister(spec: CanisterSpec): THREE.Group {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.bodyColor,
    roughness: spec.bodyRough ?? 0.3,
    metalness: spec.bodyMetal ?? 0.14,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: spec.ribColor,
    roughness: spec.bodyRough ?? 0.34,
    metalness: spec.bodyMetal ?? 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    roughness: 0.3,
    metalness: spec.accentMetal ?? 0.18,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: spec.capColor,
    roughness: spec.capSilver ? 0.22 : 0.48,
    metalness: spec.capSilver ? 0.54 : 0.34,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: '#1b2029',
    roughness: 0.48,
    metalness: 0.4,
  });
  const fluidMat = new THREE.MeshStandardMaterial({
    color: spec.fluidColor,
    emissive: spec.fluidEmissive ?? '#000000',
    emissiveIntensity: spec.fluidEmissiveIntensity ?? 0,
    roughness: spec.isEmpty ? 0.25 : 0.14,
    metalness: spec.isEmpty ? 0.2 : 0.08,
  });

  const w = 0.22;
  const h = 0.31;
  const d = 0.285;

  // Lower accent bumper skirt
  const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, 0.036, d + 0.008), accentMat);
  baseSkirt.position.y = 0.018;
  g.add(baseSkirt);

  // Main upright rectangular pressure canister torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  torso.position.y = 0.034 + h * 0.5;
  g.add(torso);

  // Molded upper shoulder deck sloping slightly toward front spout
  const shoulder = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: w, topW: w - 0.025, height: 0.042, botL: d, topL: d - 0.03 }),
    bodyMat
  );
  shoulder.position.y = 0.034 + h;
  g.add(shoulder);

  // Recessed rear upper carry handle arch
  const handlePostBack = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.042), spec.compactHandle ? bodyMat : accentMat);
  handlePostBack.position.set(0, 0.395, -0.105);
  g.add(handlePostBack);
  const handlePostMid = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.038), spec.compactHandle ? bodyMat : accentMat);
  handlePostMid.position.set(0, 0.395, 0.005);
  g.add(handlePostMid);
  const handleTopBar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.148), spec.compactHandle ? bodyMat : accentMat);
  handleTopBar.position.set(0, 0.422, -0.05);
  g.add(handleTopBar);

  // Bold vertical livery accent band wrapping rear/side flank
  const sideBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.016, h + 0.02, 0.068), accentMat);
  sideBand.position.set(0, 0.034 + h * 0.5, -0.055);
  g.add(sideBand);

  // 7 crisp horizontal molded grip ribs along both side flanks
  for (let i = 0; i < 7; i++) {
    const ry = 0.072 + i * 0.036;
    const ribF = new THREE.Mesh(new THREE.BoxGeometry(w + 0.018, 0.018, 0.115), ribMat);
    ribF.position.set(0, ry, 0.045);
    g.add(ribF);
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(w + 0.014, 0.016, 0.045), ribMat);
    ribB.position.set(0, ry, -0.112);
    g.add(ribB);
  }

  // Front angled filler neck collar & knurled screw-on pressure cap
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.045, 16), accentMat);
  neck.position.set(0, 0.392, 0.092);
  neck.rotation.x = 0.22;
  g.add(neck);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.038, 16), capMat);
  cap.position.set(0, 0.418, 0.098);
  cap.rotation.x = 0.22;
  g.add(cap);
  if (spec.capAccent) {
    const capTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.034, 0.012, 14),
      new THREE.MeshStandardMaterial({ color: spec.capAccent, roughness: 0.3 })
    );
    capTop.position.set(0, 0.438, 0.102);
    capTop.rotation.x = 0.22;
    g.add(capTop);
  }

  // Vertical recessed sight-glass fluid gauge window on front narrow face
  const frameF = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.205, 0.022), bezelMat);
  frameF.position.set(0, 0.195, d * 0.5 + 0.002);
  g.add(frameF);
  const glassF = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.178, 0.028), fluidMat);
  glassF.position.set(0, 0.195, d * 0.5 + 0.004);
  g.add(glassF);

  // Optional secondary glowing sight-glass panels on flanks (e.g. Coolant & Slurry canisters)
  if (spec.sideWindow) {
    for (const sx of [-1, 1]) {
      const frameS = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.19, 0.074), bezelMat);
      frameS.position.set(sx * (w * 0.5 + 0.004), 0.195, 0.045);
      g.add(frameS);
      const glassS = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.162, 0.048), fluidMat);
      glassS.position.set(sx * (w * 0.5 + 0.006), 0.195, 0.045);
      g.add(glassS);
    }
  }

  return finalizeGroundedGroup(g);
}

/** #071 Empty Pressure Canister (`pkg_canister`) */
function buildPkgCanister(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#c2ccd8',
    bodyMetal: 0.5,
    bodyRough: 0.26,
    ribColor: '#eef2f6',
    accentColor: '#9aa7b8',
    accentMetal: 0.48,
    capColor: '#222730',
    fluidColor: '#252c36',
    isEmpty: true,
    compactHandle: true,
  });
}

/** #072 Packaged Coolant Water (`pkg_coolant`) */
function buildPkgCoolant(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#eff3f8',
    ribColor: '#e6ecf2',
    accentColor: '#36b5f5',
    capColor: '#202630',
    fluidColor: '#78ebff',
    fluidEmissive: '#0ea5e9',
    fluidEmissiveIntensity: 1.45,
    sideWindow: true,
    compactHandle: true,
  });
}

/** #073 Packaged Synthetic Crude (`pkg_crude`) */
function buildPkgCrude(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#2c313b',
    bodyRough: 0.42,
    bodyMetal: 0.24,
    ribColor: '#22262f',
    accentColor: '#45283a',
    capColor: '#d0d9e4',
    capSilver: true,
    fluidColor: '#171022',
    fluidEmissive: '#2e1647',
    fluidEmissiveIntensity: 0.35,
  });
}

/** #074 Packaged Petro-Sludge (`pkg_sludge`) */
function buildPkgSludge(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#4d5462',
    bodyRough: 0.4,
    bodyMetal: 0.24,
    ribColor: '#3d434f',
    accentColor: '#6d28d9',
    capColor: '#1f242d',
    fluidColor: '#a855f7',
    fluidEmissive: '#7c3aed',
    fluidEmissiveIntensity: 1.35,
  });
}

/** #075 Packaged Combustion Fuel (`pkg_fuel`) */
function buildPkgFuel(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#eff3f8',
    ribColor: '#e4eaf0',
    accentColor: '#ea6c12',
    capColor: '#20252e',
    fluidColor: '#ffb338',
    fluidEmissive: '#ea580c',
    fluidEmissiveIntensity: 1.45,
  });
}

/** #076 Packaged Liquid Bio-Fuel (`pkg_biofuel`) */
function buildPkgBiofuel(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#eff3f8',
    ribColor: '#e4eaf0',
    accentColor: '#a3e617',
    capColor: '#20252e',
    capAccent: '#b8e617',
    fluidColor: '#ccff33',
    fluidEmissive: '#84cc16',
    fluidEmissiveIntensity: 1.5,
  });
}

/** #077 Packaged Hyper-Fuel (`pkg_hyperfuel`) */
function buildPkgHyperfuel(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#2b303a',
    bodyRough: 0.4,
    bodyMetal: 0.26,
    ribColor: '#20252e',
    accentColor: '#d41e2e',
    capColor: '#d2dbe6',
    capSilver: true,
    fluidColor: '#ff3b52',
    fluidEmissive: '#dc2626',
    fluidEmissiveIntensity: 1.6,
  });
}

/** #087 Packaged Cetinite Slurry (`pkg_cet_slurry`) */
function buildPkgCetSlurry(): THREE.Group {
  return buildMarathonCanister({
    bodyColor: '#768292',
    bodyRough: 0.34,
    bodyMetal: 0.34,
    ribColor: '#616d7d',
    accentColor: '#eef3f8',
    capColor: '#20252e',
    fluidColor: '#e8f0f8',
    fluidEmissive: '#94a3b8',
    fluidEmissiveIntensity: 0.45,
    sideWindow: true,
    compactHandle: true,
  });
}

/**
 * #092 Empty Gas Cylinder (`pkg_gas_cyl`)
 * Tall seamless brushed-aluminum high-pressure gas tank with domed shoulder,
 * gleaming brass micro-valve assembly, and black protective steel guard collar.
 */
function buildPkgGasCyl(): THREE.Group {
  const g = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({
    color: '#d8e1ec',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#263242',
    emissiveIntensity: 0.2,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#e8b343',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#6e4c08',
    emissiveIntensity: 0.2,
  });
  const guardMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.44, metalness: 0.48 });

  // Seamless cylindrical aluminum pressure vessel body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.31, 22), aluMat);
  body.position.y = 0.155;
  g.add(body);

  // Domed hemispherical upper shoulder
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.108, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), aluMat);
  dome.position.y = 0.31;
  g.add(dome);

  // Brass valve neck, stem, side outlet & handwheel
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.075, 12), brassMat);
  stem.position.y = 0.445;
  g.add(stem);
  const outlet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 10), brassMat);
  outlet.rotation.z = Math.PI / 2;
  outlet.position.set(0.025, 0.455, 0);
  g.add(outlet);

  // Protective matte-black cylindrical valve guard cage & twin side pillars
  const guardBase = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.082, 0.022, 16), guardMat);
  guardBase.position.y = 0.402;
  g.add(guardBase);
  const guardTop = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.013, 8, 18), guardMat);
  guardTop.rotation.x = Math.PI / 2;
  guardTop.position.y = 0.49;
  g.add(guardTop);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.026), guardMat);
    post.position.set(sx * 0.068, 0.445, 0);
    g.add(post);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #094 Packaged Acidic Reagent (`pkg_acid`)
 * Chunky ribbed dark-charcoal rubberized chemical containment bottle with bold hazard-yellow
 * bottom base & sight-glass bezel framing a blazing neon-yellow acid level window.
 */
function buildPkgAcid(): THREE.Group {
  const g = new THREE.Group();
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#323842',
    roughness: 0.46,
    metalness: 0.28,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.28,
    metalness: 0.14,
    emissive: '#785a00',
    emissiveIntensity: 0.24,
  });
  const acidGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef952',
    emissive: '#eab308',
    emissiveIntensity: 1.65,
    roughness: 0.14,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.48, metalness: 0.36 });

  // Vivid hazard-yellow tapered lower base boot
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.112, 0.075, 20), yellowMat);
  boot.position.y = 0.038;
  g.add(boot);

  // Dark charcoal cylindrical chemical flask body + 6 molded horizontal rubber grip ribs
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.25, 20), charcoalMat);
  body.position.y = 0.2;
  g.add(body);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.011, 8, 20), charcoalMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = 0.105 + i * 0.036;
    g.add(rib);
  }

  // Tapered dark shoulder collar with bright yellow hazard accent ring & top safety cap
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.132, 0.072, 20), charcoalMat);
  shoulder.position.y = 0.36;
  g.add(shoulder);
  const ringY = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.011, 8, 20), yellowMat);
  ringY.rotation.x = Math.PI / 2;
  ringY.position.y = 0.326;
  g.add(ringY);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.05, 16), capMat);
  cap.position.y = 0.42;
  g.add(cap);

  // Twin bright yellow vertical sight-glass frames exposing blazing neon-yellow acidic reagent
  for (const sz of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.24, 0.038), yellowMat);
    bezel.position.set(0, 0.198, sz * 0.124);
    g.add(bezel);
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.195, 0.044), acidGlowMat);
    window.position.set(0, 0.198, sz * 0.128);
    g.add(window);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 08 — PACKAGED GASES, MIDA ORDNANCE & CETINITE SCRAP (10 Models)
// ---------------------------------------------------------------------------

/**
 * #104 Packaged Cryo-Nitrogen (`pkg_cryo_n2`)
 * Two-tone high-pressure cryo gas cylinder (chalk-white upper frosted shell + soft
 * lilac-lavender lower cryogenic half) with steel micro-valve inside a black guard cage.
 */
function buildPkgCryoN2(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.28, metalness: 0.14 });
  const lilacMat = new THREE.MeshStandardMaterial({
    color: '#a385eb',
    roughness: 0.3,
    metalness: 0.18,
    emissive: '#3b2478',
    emissiveIntensity: 0.24,
  });
  const valveMat = new THREE.MeshStandardMaterial({ color: '#c4cfdc', roughness: 0.24, metalness: 0.54 });
  const guardMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.44, metalness: 0.48 });

  // Lower lilac-lavender half & upper frosted white half
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.11, 0.165, 22), lilacMat);
  lower.position.y = 0.083;
  g.add(lower);
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.15, 22), whiteMat);
  upper.position.y = 0.24;
  g.add(upper);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.112, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
  dome.position.y = 0.315;
  g.add(dome);

  // Valve neck & black protective steel guard cage
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.072, 12), valveMat);
  stem.position.y = 0.445;
  g.add(stem);
  const guardBase = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.084, 0.022, 16), guardMat);
  guardBase.position.y = 0.405;
  g.add(guardBase);
  const guardTop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.013, 8, 18), guardMat);
  guardTop.rotation.x = Math.PI / 2;
  guardTop.position.y = 0.49;
  g.add(guardTop);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.088, 0.026), guardMat);
    post.position.set(sx * 0.07, 0.448, 0);
    g.add(post);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #106 Packaged Nitric Oxidizer (`pkg_nitric`)
 * Ribbed dark-charcoal & vivid coral-crimson chemical pressure bottle with brushed silver
 * screw cap and blazing magenta-pink vertical oxidizer sight-glass.
 */
function buildPkgNitric(): THREE.Group {
  const g = new THREE.Group();
  const coralMat = new THREE.MeshStandardMaterial({
    color: '#e65555',
    roughness: 0.3,
    metalness: 0.16,
    emissive: '#5e1414',
    emissiveIntensity: 0.2,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({ color: '#2b313c', roughness: 0.48, metalness: 0.32 });
  const silverCapMat = new THREE.MeshStandardMaterial({
    color: '#d4dde8',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#222c38',
    emissiveIntensity: 0.16,
  });
  const nitricGlowMat = new THREE.MeshStandardMaterial({
    color: '#ff4da6',
    emissive: '#e60073',
    emissiveIntensity: 1.6,
    roughness: 0.14,
  });

  // Lower dark boot + coral lower & upper collar bands
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.098, 0.048, 20), charcoalMat);
  boot.position.y = 0.024;
  g.add(boot);
  const lowerCoral = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.118, 0.068, 20), coralMat);
  lowerCoral.position.y = 0.08;
  g.add(lowerCoral);

  // Dark ribbed central cylinder grip body
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.19, 20), charcoalMat);
  mid.position.y = 0.208;
  g.add(mid);
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.01, 8, 20), charcoalMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = 0.132 + i * 0.036;
    g.add(rib);
  }

  // Upper coral collar + dark tapered shoulder + brushed silver screw cap
  const upperCoral = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.122, 0.068, 20), coralMat);
  upperCoral.position.y = 0.335;
  g.add(upperCoral);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.118, 0.06, 20), charcoalMat);
  shoulder.position.y = 0.398;
  g.add(shoulder);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.052, 18), silverCapMat);
  cap.position.y = 0.452;
  g.add(cap);

  // Front & back coral bezel frames revealing blazing magenta-pink nitric sight-glass
  for (const sz of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.24, 0.036), coralMat);
    bezel.position.set(0, 0.21, sz * 0.116);
    g.add(bezel);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.195, 0.042), nitricGlowMat);
    glass.position.set(0, 0.21, sz * 0.12);
    g.add(glass);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #108 Packaged Rocket Propellant (`pkg_rocket_fuel`)
 * Aggressive MIDA crimson-red & matte-black high-pressure propellant cylinder ringed by
 * twin heavy black shock-bumper bands and topped with a protective steel valve cage.
 */
function buildPkgRocketFuel(): THREE.Group {
  const g = new THREE.Group();
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#d92626',
    roughness: 0.28,
    metalness: 0.2,
    emissive: '#590b0b',
    emissiveIntensity: 0.22,
  });
  const blackMat = new THREE.MeshStandardMaterial({ color: '#1e232c', roughness: 0.46, metalness: 0.42 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#c4cfdc', roughness: 0.24, metalness: 0.54 });

  // Matte-black lower base + two-tone crimson/black main tank shell
  const baseBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.104, 0.055, 22), blackMat);
  baseBoot.position.y = 0.028;
  g.add(baseBoot);

  const mainTank = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.265, 22), crimsonMat);
  mainTank.position.y = 0.188;
  g.add(mainTank);

  // Matte-black half-panel armor plate wrapping one flank (authentic MIDA split livery)
  const blackHalf = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.118, 0.21, 16, 1, false, Math.PI * 0.25, Math.PI * 0.95),
    blackMat
  );
  blackHalf.position.y = 0.185;
  g.add(blackHalf);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.115, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), crimsonMat);
  dome.position.y = 0.32;
  g.add(dome);

  // Twin thick matte-black rubber bumper clamping rings
  for (const ry of [0.105, 0.305]) {
    const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.017, 8, 22), blackMat);
    bumper.rotation.x = Math.PI / 2;
    bumper.position.y = ry;
    g.add(bumper);
  }

  // Steel valve + black protective cage
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.072, 12), steelMat);
  stem.position.y = 0.45;
  g.add(stem);
  const guardTop = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 18), blackMat);
  guardTop.rotation.x = Math.PI / 2;
  guardTop.position.y = 0.492;
  g.add(guardTop);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.09, 0.026), blackMat);
    post.position.set(sx * 0.068, 0.45, 0);
    g.add(post);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #149 Packaged Ionized Fuel (`pkg_ion_fuel`)
 * Sleek futuristic chalk-white & electric sky-cyan pill-shaped ion containment capsule
 * with twin matte-black clamping rings and glowing cyan vertical plasma level gauge.
 */
function buildPkgIonFuel(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.24, metalness: 0.12 });
  const skyBlueMat = new THREE.MeshStandardMaterial({
    color: '#18a8f0',
    roughness: 0.26,
    metalness: 0.18,
    emissive: '#074870',
    emissiveIntensity: 0.28,
  });
  const darkRingMat = new THREE.MeshStandardMaterial({ color: '#1e242e', roughness: 0.46, metalness: 0.45 });
  const plasmaGlowMat = new THREE.MeshStandardMaterial({
    color: '#7ef9ff',
    emissive: '#06d6f0',
    emissiveIntensity: 1.75,
    roughness: 0.14,
  });

  // Lower sky-blue end cap dome
  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.082, 22), skyBlueMat);
  botCap.position.y = 0.041;
  g.add(botCap);

  // Chalk-white central containment sleeve
  const midBody = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.26, 22), whiteMat);
  midBody.position.y = 0.212;
  g.add(midBody);

  // Upper sky-blue hemispherical dome & machined magnetic port crown
  const topDome = new THREE.Mesh(new THREE.SphereGeometry(0.105, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), skyBlueMat);
  topDome.position.y = 0.342;
  g.add(topDome);
  const topPort = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.024, 16), darkRingMat);
  topPort.position.y = 0.442;
  g.add(topPort);

  // Twin heavy dark structural clamping collar rings
  for (const ry of [0.092, 0.332]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.016, 8, 22), darkRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    g.add(ring);
  }

  // Front & back glowing cyan vertical ion plasma level windows
  for (const sz of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.175, 0.022), darkRingMat);
    bezel.position.set(0, 0.212, sz * 0.1);
    g.add(bezel);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.148, 0.028), plasmaGlowMat);
    slit.position.set(0, 0.212, sz * 0.104);
    g.add(slit);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #050 Volatile Compound (`ord_vol_comp`)
 * Squat matte-black chemical powder jar capped by a bold serrated hazard-yellow screw lid
 * with a pale-yellow vertical chemical sight-glass slit on its flank.
 */
function buildOrdVolComp(): THREE.Group {
  const g = new THREE.Group();
  const jarMat = new THREE.MeshStandardMaterial({
    color: '#252a33',
    roughness: 0.54,
    metalness: 0.24,
  });
  const yellowLidMat = new THREE.MeshStandardMaterial({
    color: '#f5cc1b',
    roughness: 0.3,
    metalness: 0.12,
    emissive: '#6e5600',
    emissiveIntensity: 0.2,
  });
  const powderSlitMat = new THREE.MeshStandardMaterial({
    color: '#f2e879',
    emissive: '#a89614',
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });

  // Heavy cylindrical matte-black chemical jar body + tapered shoulder
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.145, 0.25, 22), jarMat);
  body.position.y = 0.125;
  g.add(body);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.148, 0.048, 22), jarMat);
  shoulder.position.y = 0.274;
  g.add(shoulder);

  // Vivid hazard-yellow serrated wide screw-on cap
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.124, 0.072, 20), yellowLidMat);
  lid.position.y = 0.33;
  g.add(lid);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.016), yellowLidMat);
    grip.position.set(Math.cos(a) * 0.124, 0.33, Math.sin(a) * 0.124);
    grip.rotation.y = -a;
    g.add(grip);
  }

  // Pale-yellow vertical powder level sight-glass on front face
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.155, 0.022), powderSlitMat);
  slit.position.set(0, 0.125, 0.142);
  g.add(slit);

  return finalizeGroundedGroup(g);
}

/**
 * #051 Breach Charge (`ord_breach_chg`)
 * Chunky MIDA crimson-red & matte-black rectangular directional demolition charge pack
 * with a top armed LED progress strip and a folded steel wire pull-handle on the front end.
 */
function buildOrdBreachChg(): THREE.Group {
  const g = new THREE.Group();
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#c92a32',
    roughness: 0.3,
    metalness: 0.2,
    emissive: '#540d11',
    emissiveIntensity: 0.22,
  });
  const blackMat = new THREE.MeshStandardMaterial({ color: '#222732', roughness: 0.48, metalness: 0.38 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#c4cfdc', roughness: 0.24, metalness: 0.54 });
  const ledRedMat = new THREE.MeshStandardMaterial({
    color: '#ff4d5a',
    emissive: '#ef4444',
    emissiveIntensity: 1.5,
  });
  const ledWhiteMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    emissive: '#cbd5e1',
    emissiveIntensity: 0.85,
  });

  // Main dark demolition explosive chassis brick
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.42), blackMat);
  core.position.y = 0.09;
  g.add(core);

  // Crimson-red armored front, rear & top rib cowlings
  const topArmor = new THREE.Mesh(new THREE.BoxGeometry(0.256, 0.055, 0.43), crimsonMat);
  topArmor.position.y = 0.162;
  g.add(topArmor);
  for (const sz of [-0.17, 0.17]) {
    const endStrap = new THREE.Mesh(new THREE.BoxGeometry(0.262, 0.188, 0.088), crimsonMat);
    endStrap.position.set(0, 0.096, sz);
    g.add(endStrap);
  }

  // Recessed armed status LED bar inlaid along top ridge
  const ledTrack = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.21), blackMat);
  ledTrack.position.y = 0.192;
  g.add(ledTrack);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.022), i < 2 ? ledRedMat : ledWhiteMat);
    seg.position.set(0, 0.194, -0.075 + i * 0.03);
    g.add(seg);
  }

  // Steel wire arming/pull handle loop projecting cleanly from front end
  const handleLoop = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 16, Math.PI), steelMat);
  handleLoop.rotation.set(Math.PI / 2, 0, Math.PI);
  handleLoop.position.set(0, 0.085, 0.215);
  g.add(handleLoop);

  return finalizeGroundedGroup(g);
}

/**
 * #052 EMP Breach Charge (`ord_emp_chg`)
 * Thick disc-shaped electromagnetic pulse mine with chalk-white ceramic end plates,
 * electric sky-blue inner collars, exposed copper coil waist, dark bumpers, and glowing cyan top halo.
 */
function buildOrdEmpChg(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.24, metalness: 0.12 });
  const blueMat = new THREE.MeshStandardMaterial({
    color: '#2ca4f0',
    roughness: 0.28,
    metalness: 0.18,
    emissive: '#0c4370',
    emissiveIntensity: 0.25,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.48, metalness: 0.4 });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#e88348',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#75310c',
    emissiveIntensity: 0.24,
  });
  const haloGlowMat = new THREE.MeshStandardMaterial({
    color: '#80f4ff',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.75,
    roughness: 0.12,
  });

  // Bottom & top chalk-white ceramic armor caps
  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.185, 0.044, 24), whiteMat);
  botCap.position.y = 0.022;
  g.add(botCap);
  const botBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.192, 0.038, 24), blueMat);
  botBlue.position.y = 0.062;
  g.add(botBlue);

  // Recessed central copper electromagnetic induction coil waist
  const coilDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.166, 0.166, 0.115, 24), copperMat);
  coilDrum.position.y = 0.135;
  g.add(coilDrum);
  for (let i = 0; i < 4; i++) {
    const wire = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.009, 6, 24), copperMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.y = 0.095 + i * 0.026;
    g.add(wire);
  }

  // Upper sky-blue collar + chalk-white ceramic crown disc
  const topBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.19, 0.038, 24), blueMat);
  topBlue.position.y = 0.208;
  g.add(topBlue);
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.195, 0.046, 24), whiteMat);
  topCap.position.y = 0.248;
  g.add(topCap);

  // 4 matte-black rubber perimeter shock bumpers on top & bottom rims
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    for (const by of [0.04, 0.232]) {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.034, 0.026), darkMat);
      bumper.position.set(Math.cos(a) * 0.192, by, Math.sin(a) * 0.192);
      bumper.rotation.y = -a + Math.PI / 2;
      g.add(bumper);
    }
  }

  // Top recessed dark core button encircled by a bright glowing electric-blue EMP ring
  const topButton = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.014, 18), darkMat);
  topButton.position.y = 0.273;
  g.add(topButton);
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.015, 10, 24), haloGlowMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.276;
  g.add(glowRing);

  return finalizeGroundedGroup(g);
}

/**
 * #069 Refined Propellant (`ord_propellant`)
 * Horizontal tactical matte-black cylindrical propellant cartridge wrapped by a ribbed
 * MIDA crimson-red polymer grip sleeve and tipped with a machined brass primer nozzle.
 */
function buildOrdPropellant(): THREE.Group {
  const g = new THREE.Group();
  const blackMat = new THREE.MeshStandardMaterial({
    color: '#252b36',
    roughness: 0.36,
    metalness: 0.44,
    emissive: '#0b0e14',
    emissiveIntensity: 0.16,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#bd2b38',
    roughness: 0.34,
    metalness: 0.18,
    emissive: '#540d14',
    emissiveIntensity: 0.2,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d9ae4c',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#664a0a',
    emissiveIntensity: 0.2,
  });

  const y = 0.105;

  // Main sleek black cartridge cylinder lying horizontally
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.098, 0.4, 22), blackMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, y, -0.02);
  g.add(barrel);

  // Ribbed MIDA crimson-red central grip sleeve
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.145, 22), crimsonMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, y, 0.015);
  g.add(sleeve);
  for (const rz of [-0.038, 0, 0.038]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.008, 8, 22), crimsonMat);
    rib.position.set(0, y, 0.015 + rz);
    g.add(rib);
  }

  // Stepped machined brass-gold primer head protruding from the front nose
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.048, 20), blackMat);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, y, 0.195);
  g.add(neck);
  const brassHead = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.065, 20), brassMat);
  brassHead.rotation.x = Math.PI / 2;
  brassHead.position.set(0, y, 0.245);
  g.add(brassHead);
  const primerRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 16), blackMat);
  primerRing.position.set(0, y, 0.278);
  g.add(primerRing);

  return finalizeGroundedGroup(g);
}

export interface FirstPersonClusterChargeRig {
  group: THREE.Group;
  chargeBody: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
}

export interface WorldClusterChargeRig {
  group: THREE.Group;
  body: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  beaconRing: THREE.Mesh;
}

export interface FirstPersonDetonatorRig {
  group: THREE.Group;
  plungerGroup: THREE.Group;
  armedLedMat: THREE.MeshStandardMaterial;
  flashLight: THREE.PointLight;
}

/**
 * Shared #070 MIDA Cluster Charge (`ord_cluster`) core assembly:
 * Heavy hexagonal crimson-red & gunmetal multi-submunition cluster grenade surrounded by
 * 6 vertical beveled bomblet pods, topped with fuse assembly, blinking armed LED, spoon & pull-pin ring.
 */
function buildOrdClusterCore(): { root: THREE.Group; ledMat: THREE.MeshStandardMaterial } {
  const root = new THREE.Group();
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#c42736',
    roughness: 0.32,
    metalness: 0.22,
    emissive: '#4d0b11',
    emissiveIntensity: 0.22,
  });
  const podMat = new THREE.MeshStandardMaterial({
    color: '#465060',
    roughness: 0.38,
    metalness: 0.48,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#262d3a', roughness: 0.46, metalness: 0.44 });
  const ringMat = new THREE.MeshStandardMaterial({ color: '#c8d4e0', roughness: 0.24, metalness: 0.56 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: '#ff3355',
    emissive: '#ff1f44',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Central hexagonal crimson demolition core
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.31, 6), crimsonMat);
  core.position.y = 0.16;
  root.add(core);
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.138, 0.045, 6), crimsonMat);
  topCap.position.y = 0.335;
  root.add(topCap);

  // 6 vertical dark gunmetal bomblet submunition pods belted by crimson retention bands
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * 0.132;
    const pz = Math.sin(a) * 0.132;

    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.275, 0.072), podMat);
    pod.position.set(px, 0.15, pz);
    pod.rotation.y = -a;
    root.add(pod);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.088, 0.078), crimsonMat);
    band.position.set(px, 0.15, pz);
    band.rotation.y = -a;
    root.add(band);
  }

  // Tactical top fuse assembly, glowing armed beacon LED, hinged striker spoon & steel pull-pin ring
  const fuse = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.068, 0.075), darkMat);
  fuse.position.set(0, 0.385, 0);
  root.add(fuse);

  const armedLed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), ledMat);
  armedLed.position.set(0, 0.428, 0.024);
  root.add(armedLed);

  const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.115), podMat);
  spoon.position.set(0, 0.408, -0.032);
  spoon.rotation.x = 0.22;
  root.add(spoon);
  const pullRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 18), ringMat);
  pullRing.position.set(0.065, 0.375, 0.032);
  pullRing.rotation.set(0.35, 0.55, 0.2);
  root.add(pullRing);

  return { root, ledMat };
}

/**
 * #070 Cluster Charge (`ord_cluster`) — catalog icon & belt drop model.
 */
function buildOrdCluster(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildOrdClusterCore();
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person held Cluster Charge (`ord_cluster`) cradled cleanly in the Runner's right gloved hand.
 */
export function createFirstPersonClusterCharge(): FirstPersonClusterChargeRig {
  const group = new THREE.Group();
  const { root, ledMat } = buildOrdClusterCore();
  const chargeBody = new THREE.Group();
  chargeBody.scale.setScalar(0.62);
  chargeBody.rotation.set(0.18, -0.4, 0.08);
  root.position.set(0, -0.14, 0);
  chargeBody.add(root);
  group.add(chargeBody);
  return { group, chargeBody, ledMat };
}

/**
 * World-space thrown & deployed Cluster Charge with pulsing crimson armed beacon ring.
 */
export function createWorldClusterChargeMesh(): WorldClusterChargeRig {
  const group = new THREE.Group();
  const { root, ledMat } = buildOrdClusterCore();
  const body = new THREE.Group();
  body.scale.setScalar(1.05);
  root.position.set(0, -0.14, 0);
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  body.add(root);
  group.add(body);

  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.34, 20),
    new THREE.MeshBasicMaterial({
      color: '#ff3355',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = -0.11;
  group.add(beaconRing);

  return { group, body, ledMat, beaconRing };
}

/**
 * Compact MIDA left-hand remote thumb-plunger detonator for triggering all deployed Cluster Charges.
 */
export function createFirstPersonDetonator(): FirstPersonDetonatorRig {
  const group = new THREE.Group();

  const charcoalMat = new THREE.MeshStandardMaterial({ color: '#28303d', roughness: 0.54, metalness: 0.34 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#e6ecf2', roughness: 0.34, metalness: 0.12 });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#e62e4d',
    emissive: '#7f1224',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#b4c0ce', roughness: 0.28, metalness: 0.7 });
  const armedLedMat = new THREE.MeshStandardMaterial({
    color: '#ff3355',
    emissive: '#ff1f44',
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Ergonomic palm transceiver chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.13, 0.056), charcoalMat);
  chassis.position.set(0, 0.02, 0);
  group.add(chassis);

  // Crisp Marathon white face plate + crimson safety bezel
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.095, 0.012), whiteMat);
  face.position.set(0, 0.032, 0.03);
  group.add(face);

  const topCollar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.06), whiteMat);
  topCollar.position.set(0, 0.092, 0);
  group.add(topCollar);

  // Blinking armed status LED bar on face
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.008), armedLedMat);
  ledStrip.position.set(0, 0.06, 0.038);
  group.add(ledStrip);

  // Short steel telemetry whip antenna + glowing beacon tip
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.095, 8), steelMat);
  antenna.position.set(-0.022, 0.145, -0.012);
  group.add(antenna);

  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), armedLedMat);
  antTip.position.set(-0.022, 0.195, -0.012);
  group.add(antTip);

  // Depressible bright-crimson thumb plunger button
  const plungerGroup = new THREE.Group();
  plungerGroup.position.set(0.01, 0.112, 0.005);
  group.add(plungerGroup);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.026, 10), steelMat);
  plungerGroup.add(stem);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.018, 14), crimsonMat);
  cap.position.y = 0.018;
  plungerGroup.add(cap);

  const flashLight = new THREE.PointLight('#ff3355', 0, 2.2);
  flashLight.position.set(0, 0.16, 0.06);
  group.add(flashLight);

  group.scale.setScalar(1.08);
  return { group, plungerGroup, armedLedMat, flashLight };
}

/**
 * #088 Cetinite Scrap (`part_cet_scrap`)
 * Shimmering metallic heap of curled, twisted mirror-silver aerospace cetinite lathe shavings
 * and helical ribbon swarf piled naturally on the belt.
 */
function buildPartCetScrap(): THREE.Group {
  const g = new THREE.Group();
  const brightSilverMat = new THREE.MeshStandardMaterial({
    color: '#e8eff7',
    roughness: 0.18,
    metalness: 0.52,
    emissive: '#334155',
    emissiveIntensity: 0.24,
    side: THREE.DoubleSide,
  });
  const coolSilverMat = new THREE.MeshStandardMaterial({
    color: '#b8c4d4',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#222c3a',
    emissiveIntensity: 0.2,
    side: THREE.DoubleSide,
  });

  // Compact metallic scrap base core so the pile reads solid and grounded
  const core = new THREE.Mesh(
    createRockGeo({ radius: 0.14, detail: 1, seed: 1701, sx: 1.45, sy: 0.45, sz: 1.25, crag: 0.25 }),
    coolSilverMat
  );
  core.position.y = 0.055;
  g.add(core);

  // 26 curled mirror-silver lathe ribbon shavings piled organically across the mound
  const rand = mulberry32(1702);
  const curlGeo = new THREE.TorusGeometry(0.052, 0.011, 5, 12, Math.PI * 1.45);
  for (let i = 0; i < 26; i++) {
    const r = Math.sqrt(rand()) * 0.19;
    const a = rand() * Math.PI * 2;
    const hCurve = Math.max(0, 1 - (r / 0.22) ** 2);
    const curl = new THREE.Mesh(curlGeo, i % 2 === 0 ? brightSilverMat : coolSilverMat);
    curl.position.set(Math.cos(a) * r, 0.05 + hCurve * 0.115 + rand() * 0.025, Math.sin(a) * r);
    curl.rotation.set(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI);
    curl.scale.set(0.85 + rand() * 0.55, 0.55 + rand() * 0.45, 1.3 + rand() * 0.6);
    g.add(curl);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 09 — NUCLEAR CELLS, WASTE, OVERCLOCK CORE & CRYSTALS (10 Models)
// ---------------------------------------------------------------------------

/**
 * #123 Encased Isotope Cell (`nuc_iso_cell`)
 * Heavy octagonal armored gunmetal nuclear containment drum ringed by a hazard-yellow
 * stripe collar and topped with a recessed glowing acid-lime radioactive core window.
 */
function buildNucIsoCell(): THREE.Group {
  const g = new THREE.Group();
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#586270', roughness: 0.36, metalness: 0.5 });
  const darkCoreMat = new THREE.MeshStandardMaterial({ color: '#212730', roughness: 0.48, metalness: 0.42 });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    emissive: '#785600',
    emissiveIntensity: 0.28,
    roughness: 0.35,
  });
  const isoGlowMat = new THREE.MeshStandardMaterial({
    color: '#d4ff4d',
    emissive: '#84cc16',
    emissiveIntensity: 1.65,
    roughness: 0.16,
  });

  // Lower & upper octagonal armored flanges framing dark center cask
  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.168, 0.068, 8), gunmetalMat);
  botCap.position.y = 0.034;
  g.add(botCap);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.185, 8), darkCoreMat);
  waist.position.y = 0.16;
  g.add(waist);

  // Hazard yellow warning band collar
  const hazardRing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.024, 8), hazardMat);
  hazardRing.position.y = 0.258;
  g.add(hazardRing);

  // Upper octagonal collar bezel + glowing acid-lime top window & 4 glowing perimeter indicator pips
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.176, 0.082, 8), gunmetalMat);
  topCap.position.y = 0.31;
  g.add(topCap);
  const glowLens = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.016, 8), isoGlowMat);
  glowLens.position.y = 0.352;
  g.add(glowLens);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.014), isoGlowMat);
    pip.position.set(Math.cos(a) * 0.168, 0.326, Math.sin(a) * 0.168);
    pip.rotation.y = -a + Math.PI / 2;
    g.add(pip);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #125 Depleted Isotope Waste (`nuc_iso_waste`)
 * Weathered dark olive-charcoal radioactive steel storage barrel with bolted top lid,
 * rolling hoops, and bold hazard-yellow nuclear warning stripes at top & bottom.
 */
function buildNucIsoWaste(): THREE.Group {
  const g = new THREE.Group();
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#3c4532',
    roughness: 0.72,
    metalness: 0.28,
  });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#5f6956', roughness: 0.56, metalness: 0.38 });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    emissive: '#6e5200',
    emissiveIntensity: 0.22,
    roughness: 0.38,
  });
  const blackMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.52 });

  // Main corrugated olive-charcoal radioactive steel drum
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.375, 22), barrelMat);
  body.position.y = 0.19;
  g.add(body);

  // Rolling hoops around barrel waist
  for (const hy of [0.13, 0.25]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.144, 0.011, 8, 22), lidMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = hy;
    g.add(hoop);
  }

  // Alternating hazard-yellow & black warning bands at top and bottom rims
  for (const by of [0.042, 0.338]) {
    const darkBand = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.032, 22), blackMat);
    darkBand.position.y = by;
    g.add(darkBand);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.034, 0.016), yellowMat);
      stripe.position.set(Math.cos(a) * 0.145, by, Math.sin(a) * 0.145);
      stripe.rotation.set(0, -a + Math.PI / 2, 0.38);
      g.add(stripe);
    }
  }

  // Heavy bolted circular top containment flange lid
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.152, 0.032, 22), lidMat);
  lid.position.y = 0.382;
  g.add(lid);
  const lidCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 18), barrelMat);
  lidCenter.position.y = 0.398;
  g.add(lidCenter);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.016, 6), blackMat);
    bolt.position.set(Math.cos(a) * 0.132, 0.4, Math.sin(a) * 0.132);
    g.add(bolt);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #126 Fertile Isotope Powder (`nuc_fertile`)
 * Circular gunmetal-clamped laboratory dish with clear glass rim and 4 retaining clips
 * holding a peaked mound of pale glowing ice-cyan radioactive isotope powder.
 */
function buildNucFertile(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: '#3b4452', roughness: 0.42, metalness: 0.46 });
  const clipMat = new THREE.MeshStandardMaterial({ color: '#6b7788', roughness: 0.34, metalness: 0.52 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#d8f3ff',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.4,
  });
  const powderMat = new THREE.MeshStandardMaterial({
    color: '#c4f5ff',
    emissive: '#38bdf8',
    emissiveIntensity: 0.48,
    roughness: 0.86,
    flatShading: true,
  });

  // Circular steel base + clear glass bowl wall + 4 heavy rim clamp brackets
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.045, 24), baseMat);
  base.position.y = 0.0225;
  g.add(base);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.21, 0.072, 24, 1, true), glassMat);
  wall.position.y = 0.076;
  g.add(wall);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.008, 8, 24), glassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.112;
  g.add(rim);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.092, 0.028), clipMat);
    clip.position.set(Math.cos(a) * 0.212, 0.068, Math.sin(a) * 0.212);
    clip.rotation.y = -a + Math.PI / 2;
    g.add(clip);
  }

  // Softly peaked conical mound of pale glowing ice-blue fertile isotope powder
  const mound = new THREE.Mesh(
    createRockGeo({ radius: 0.185, detail: 1, seed: 1801, sx: 1.0, sy: 0.42, sz: 1.0, crag: 0.1 }),
    powderMat
  );
  mound.position.y = 0.075;
  g.add(mound);

  return finalizeGroundedGroup(g);
}

/**
 * #127 Breeder Pellet (`nuc_breed_pel`)
 * Sleek flat matte-black precision transport tray holding 3 upright gleaming anodized
 * cyan-blue metallic nuclear breeder fuel cylinders in a crisp linear row.
 */
function buildNucBreedPel(): THREE.Group {
  const g = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.42, metalness: 0.46 });
  const pelletSideMat = new THREE.MeshStandardMaterial({
    color: '#20a8d8',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#084c6b',
    emissiveIntensity: 0.34,
  });
  const pelletTopMat = new THREE.MeshStandardMaterial({
    color: '#9ce6f8',
    roughness: 0.18,
    metalness: 0.5,
    emissive: '#146282',
    emissiveIntensity: 0.28,
  });

  // Sleek beveled dark transport tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.024, 0.48), trayMat);
  tray.position.y = 0.012;
  g.add(tray);

  // 3 upright gleaming metallic cyan breeder pellets seated in recessed sockets
  for (const pz of [-0.145, 0, 0.145]) {
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.07, 0.016, 18), trayMat);
    socket.position.set(0, 0.026, pz);
    g.add(socket);

    const pellet = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.135, 20), pelletSideMat);
    pellet.position.set(0, 0.095, pz);
    g.add(pellet);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.014, 20), pelletTopMat);
    cap.position.set(0, 0.166, pz);
    g.add(cap);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #128 Encased Breeder Cell (`nuc_breed_cell`)
 * Heavy horizontal octagonal chalk-white & dark-gunmetal radiation-shielded cask
 * glowing intensely with a recessed ice-cyan Cherenkov core lens on both end faces.
 */
function buildNucBreedCell(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.26, metalness: 0.12 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#3b4452', roughness: 0.38, metalness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.5 });
  const cherenkovMat = new THREE.MeshStandardMaterial({
    color: '#7cf6ff',
    emissive: '#00c4ff',
    emissiveIntensity: 1.85,
    roughness: 0.12,
  });

  const y = 0.165;

  // Chalk-white octagonal main radiation shielding jacket
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.29, 8), whiteMat);
  shell.rotation.set(Math.PI / 2, Math.PI / 8, 0);
  shell.position.y = y;
  g.add(shell);

  // Dark gunmetal heavy octagonal end bezels + blazing ice-cyan Cherenkov viewport lenses
  for (const sz of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.178, 0.068, 8), gunmetalMat);
    bezel.rotation.set(Math.PI / 2, Math.PI / 8, 0);
    bezel.position.set(0, y, sz * 0.165);
    g.add(bezel);

    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 8, 18), darkMat);
    frame.position.set(0, y, sz * 0.198);
    g.add(frame);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), cherenkovMat);
    lens.scale.set(1, 1, 0.32);
    lens.position.set(0, y, sz * 0.195);
    g.add(lens);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #130 Spent Breeder Waste (`nuc_breed_waste`)
 * Horizontal dark-charcoal & muted crimson-red ribbed radiation cask with perimeter rivets
 * and glowing crimson-red thermal vent louver slits on its circular end-caps.
 */
function buildNucBreedWaste(): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: '#242a34', roughness: 0.44, metalness: 0.46 });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#b03434',
    roughness: 0.34,
    metalness: 0.28,
    emissive: '#470d0d',
    emissiveIntensity: 0.2,
  });
  const ventGlowMat = new THREE.MeshStandardMaterial({
    color: '#ff4252',
    emissive: '#e6001f',
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });

  const y = 0.145;

  // Heavy ribbed dark-charcoal cylindrical containment cask
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.4, 22), darkMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = y;
  g.add(body);

  // Crimson-red central armored heat collar + perimeter cooling ribs
  const redCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.18, 22), crimsonMat);
  redCollar.rotation.x = Math.PI / 2;
  redCollar.position.y = y;
  g.add(redCollar);

  for (const rz of [-0.15, -0.115, 0.115, 0.15]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.144, 0.011, 8, 22), darkMat);
    rib.position.set(0, y, rz);
    g.add(rib);
  }

  // Glowing crimson thermal exhaust louver slits on both circular end-caps
  for (const sz of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11 - Math.abs(i) * 0.018, 0.014), ventGlowMat);
      slit.position.set(i * 0.032, y, sz * 0.202);
      g.add(slit);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #150 Anomaly Isotope (`nuc_anom_iso`)
 * Upright hexagonal dark obsidian armored lantern-cage vessel enclosing a levitating,
 * radiant faceted neon-violet anomaly isotope crystal glowing through all 6 side windows.
 */
function buildNucAnomIso(): THREE.Group {
  const g = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#252936',
    roughness: 0.34,
    metalness: 0.5,
    emissive: '#0e0b1a',
    emissiveIntensity: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#d8b4fe',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.26,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#f0abfc',
    emissive: '#a855f7',
    emissiveIntensity: 1.95,
    roughness: 0.12,
    flatShading: true,
  });

  // Heavy bolted hexagonal bottom & top containment caps
  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.065, 6), obsidianMat);
  botCap.position.y = 0.0325;
  g.add(botCap);
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.158, 0.068, 6), obsidianMat);
  topCap.position.y = 0.365;
  g.add(topCap);

  // Inner translucent hexagonal glass chamber
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.275, 6), glassMat);
  chamber.position.y = 0.2;
  g.add(chamber);

  // 6 dark obsidian vertical corner cage pillars framing the glowing crystal windows
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.295, 0.032), obsidianMat);
    pillar.position.set(Math.cos(a) * 0.142, 0.2, Math.sin(a) * 0.142);
    pillar.rotation.y = -a;
    g.add(pillar);
  }

  // Radiant suspended faceted violet anomaly crystal shard glowing inside
  const crystal = new THREE.Mesh(
    createCrystalSpireGeo({ radiusBottom: 0.072, radiusTop: 0.056, height: 0.21, sides: 6, tipRatio: 0.35 }),
    crystalMat
  );
  crystal.position.y = 0.1;
  g.add(crystal);

  return finalizeGroundedGroup(g);
}

/**
 * #054 Overclock Core (`core_overclock`)
 * Iconic Sekiguchi chalk-white chamfered containment cube with twin gold-brass contact strips
 * wrapping the frame and a blazing emerald-green plasma crystal core inside.
 */
function buildCoreOverclock(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.22, metalness: 0.12 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.44, metalness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f2c444',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#755000',
    emissiveIntensity: 0.22,
  });
  const emeraldCoreMat = new THREE.MeshStandardMaterial({
    color: '#6effa0',
    emissive: '#10e658',
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#b8ffcf',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.26,
  });

  const s = 0.34;
  const h = s * 0.5;
  const cy = h;

  // Blazing emerald Sekiguchi overclock plasma core cube suspended inside
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.145, 0.145), emeraldCoreMat);
  core.position.y = cy;
  core.rotation.y = Math.PI / 4;
  g.add(core);

  // Subtle green-tinted inner containment glass cube
  const glass = new THREE.Mesh(new THREE.BoxGeometry(s * 0.78, s * 0.78, s * 0.78), glassMat);
  glass.position.y = cy;
  g.add(glass);

  // Chalk-white 12-edge chamfered outer housing frame + dark recessed inner trim
  const b = 0.054;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      const ex = new THREE.Mesh(new THREE.BoxGeometry(s, b, b), whiteMat);
      ex.position.set(0, cy + x * (h - b * 0.45), y * (h - b * 0.45));
      g.add(ex);
      const ey = new THREE.Mesh(new THREE.BoxGeometry(b, s, b), whiteMat);
      ey.position.set(x * (h - b * 0.45), cy, y * (h - b * 0.45));
      g.add(ey);
      const ez = new THREE.Mesh(new THREE.BoxGeometry(b, b, s), whiteMat);
      ez.position.set(x * (h - b * 0.45), cy + y * (h - b * 0.45), 0);
      g.add(ez);
    }
  }

  // Twin gleaming gold-brass Sekiguchi bus contact strips wrapping opposite white ribs
  for (const off of [-0.04, 0.04]) {
    const stripTop = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.058), goldMat);
    stripTop.position.set(off, s + 0.002, h - 0.025);
    g.add(stripTop);
    const stripBot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.058), goldMat);
    stripBot.position.set(off, s + 0.002, -(h - 0.025));
    g.add(stripBot);
    const stripSide = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.022, 0.012), goldMat);
    stripSide.position.set(h - 0.025, cy + off, h + 0.002);
    g.add(stripSide);
  }
  // Small dark corner fasteners
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 8), darkMat);
      screw.position.set(sx * (h - 0.026), s + 0.002, sz * (h - 0.026));
      g.add(screw);
    }
  }

  return finalizeGroundedGroup(g);
}

/**
 * #045 Optic Crystal (`part_opt_crys`)
 * Circular matte-black optical mounting pedestal supporting a gleaming translucent
 * magenta-orchid optical beam-splitter cube with an internal glowing faceted crystal prism.
 */
function buildPartOptCrys(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.36, metalness: 0.46 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#6b7788', roughness: 0.28, metalness: 0.54 });
  const outerCrystalMat = new THREE.MeshStandardMaterial({
    color: '#ee88eb',
    emissive: '#b832c4',
    emissiveIntensity: 0.42,
    roughness: 0.08,
    metalness: 0.14,
    transparent: true,
    opacity: 0.58,
  });
  const innerPrismMat = new THREE.MeshStandardMaterial({
    color: '#fbc4ff',
    emissive: '#d946ef',
    emissiveIntensity: 1.15,
    roughness: 0.1,
    flatShading: true,
  });

  // Heavy circular matte-black optical pedestal mount
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.195, 0.058, 24), baseMat);
  plinth.position.y = 0.029;
  g.add(plinth);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.022, 24), rimMat);
  collar.position.y = 0.068;
  g.add(collar);

  // Gleaming translucent magenta optical beam-splitter cube
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), outerCrystalMat);
  cube.position.y = 0.198;
  g.add(cube);

  // Radiant faceted octahedral beam-splitter refraction core suspended cleanly inside the cube
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), innerPrismMat);
  inner.position.y = 0.198;
  g.add(inner);

  return finalizeGroundedGroup(g);
}

/**
 * #138 Carbon-Diamond Lattice (`part_diamond`)
 * Sleek square matte-black laboratory mounting plinth topped by a crystal-clear gleaming
 * diamond-white transparent optical cube with crisp prismatic internal facets.
 */
function buildPartDiamond(): THREE.Group {
  const g = new THREE.Group();
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.36, metalness: 0.48 });
  const diamondOuterMat = new THREE.MeshStandardMaterial({
    color: '#f8fcff',
    emissive: '#bae6fd',
    emissiveIntensity: 0.38,
    roughness: 0.06,
    metalness: 0.2,
    transparent: true,
    opacity: 0.52,
  });
  const diamondCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.95,
    roughness: 0.08,
    flatShading: true,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#f0f9ff',
    emissiveIntensity: 0.75,
    roughness: 0.1,
  });

  // Square chamfered matte-black sample plinth
  const plinth = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.39, topW: 0.36, height: 0.036, botL: 0.39, topL: 0.36 }),
    plinthMat
  );
  g.add(plinth);

  // Gleaming transparent diamond-lattice cube seated on plinth
  const s = 0.25;
  const cy = 0.036 + s * 0.5;
  const cube = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), diamondOuterMat);
  cube.position.y = cy;
  g.add(cube);

  // Brilliant faceted prismatic inner diamond octahedron core
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.102, 0), diamondCoreMat);
  inner.position.y = cy;
  g.add(inner);

  // Razor-crisp bright specular top bevel edge lines
  for (const sign of [-1, 1]) {
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(s + 0.004, 0.008, 0.008), edgeMat);
    e1.position.set(0, 0.036 + s, sign * (s * 0.5));
    g.add(e1);
    const e2 = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, s + 0.004), edgeMat);
    e2.position.set(sign * (s * 0.5), 0.036 + s, 0);
    g.add(e2);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 10 — COMPILER RELICS, QUANTUM CRYSTALS & ORBITAL PAYLOADS (10 Models)
// ---------------------------------------------------------------------------

/**
 * #134 Stabilized Anomaly (`part_stab_anom`)
 * Slender matte-black carbon wireframe containment cube suspending a levitating,
 * glowing translucent purple-amethyst faceted anomaly crystal dead-center inside.
 */
function buildPartStabAnom(): THREE.Group {
  const g = new THREE.Group();
  const cageMat = new THREE.MeshStandardMaterial({ color: '#242936', roughness: 0.36, metalness: 0.52 });
  const crystalOuterMat = new THREE.MeshStandardMaterial({
    color: '#a855f7',
    emissive: '#7e22ce',
    emissiveIntensity: 1.05,
    roughness: 0.12,
    metalness: 0.14,
    transparent: true,
    opacity: 0.84,
    flatShading: true,
  });
  const crystalCoreMat = new THREE.MeshStandardMaterial({
    color: '#f3d4ff',
    emissive: '#c026d3',
    emissiveIntensity: 1.85,
    roughness: 0.1,
    flatShading: true,
  });

  const h = 0.175;
  const cy = h + 0.015;
  const c = (sx: number, sy: number, sz: number) => new THREE.Vector3(sx * h, cy + sy * h, sz * h);

  // Ultra-sleek 12-edge open carbon wireframe cube + tiny corner emitter brackets
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      addStrut(g, c(-1, a, b), c(1, a, b), 0.018, cageMat);
      addStrut(g, c(a, -1, b), c(a, 1, b), 0.018, cageMat);
      addStrut(g, c(a, b, -1), c(a, b, 1), 0.018, cageMat);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const node = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.032), cageMat);
        node.position.copy(c(sx, sy, sz));
        g.add(node);
      }
    }
  }

  // Suspended levitating faceted amethyst anomaly crystal + radiant core
  const outer = new THREE.Mesh(new THREE.IcosahedronGeometry(0.125, 0), crystalOuterMat);
  outer.position.y = cy;
  g.add(outer);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), crystalCoreMat);
  inner.position.y = cy;
  g.add(inner);

  return finalizeGroundedGroup(g);
}

/**
 * #136 Compiler Artifact (`art_compiler`)
 * Faceted dark iridescent obsidian icosahedron monolith whose recessed geometric grooves
 * glow with alien violet-purple Compiler energy seams.
 */
function buildArtCompiler(): THREE.Group {
  const g = new THREE.Group();
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#282c3d',
    roughness: 0.22,
    metalness: 0.52,
    emissive: '#140e24',
    emissiveIntensity: 0.28,
    flatShading: true,
  });
  const runeGlowMat = new THREE.MeshStandardMaterial({
    color: '#d988ff',
    emissive: '#9333ea',
    emissiveIntensity: 1.7,
    roughness: 0.16,
  });

  const cy = 0.21;

  // Inner glowing violet polyhedron core shining subtly through the armored facet seams
  const glowCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.184, 0), runeGlowMat);
  glowCore.position.y = cy;
  g.add(glowCore);

  // Dark obsidian faceted icosahedron armor shell + crisp overlaid geometric edge ribs
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), obsidianMat);
  shell.position.y = cy;
  shell.rotation.y = Math.PI / 5;
  g.add(shell);

  // Crisp beveled dark metallic triangular exoskeleton frame rings hugging the artifact
  for (let i = 0; i < 3; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.017, 6, 6), obsidianMat);
    band.position.y = cy;
    if (i === 0) band.rotation.set(Math.PI / 2, 0, 0);
    if (i === 1) band.rotation.set(Math.PI / 5, Math.PI / 3, 0);
    if (i === 2) band.rotation.set(-Math.PI / 5, -Math.PI / 3, 0);
    g.add(band);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #137 Resonance Loop (`art_res_loop`)
 * Sleek intertwined mirrored chrome-titanium torus knot loop illuminated continuously
 * along its recessed inner groove by a blazing neon magenta-pink plasma energy ribbon.
 */
function buildArtResLoop(): THREE.Group {
  const g = new THREE.Group();
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#cfd8e6',
    roughness: 0.16,
    metalness: 0.56,
    emissive: '#262f40',
    emissiveIntensity: 0.22,
  });
  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: '#465063',
    roughness: 0.24,
    metalness: 0.54,
  });
  const magentaPlasmaMat = new THREE.MeshStandardMaterial({
    color: '#ff70e0',
    emissive: '#e600b8',
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });

  const cy = 0.085;

  // Dual intertwined metallic loops forming a sculpted flat infinity/Möbius ring
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.034, 14, 32), chromeMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = cy;
  g.add(outerRing);

  const innerTwist = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.026, 12, 32), darkChromeMat);
  innerTwist.rotation.set(Math.PI / 2 + 0.14, 0.08, 0);
  innerTwist.position.y = cy + 0.018;
  g.add(innerTwist);

  // Blazing continuous neon magenta-pink plasma ribbon seated cleanly along the sculpted groove
  const plasmaTop = new THREE.Mesh(new THREE.TorusGeometry(0.174, 0.015, 10, 32), magentaPlasmaMat);
  plasmaTop.rotation.set(Math.PI / 2 - 0.06, -0.05, 0);
  plasmaTop.position.y = cy + 0.032;
  g.add(plasmaTop);

  const plasmaInner = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.012, 8, 32), magentaPlasmaMat);
  plasmaInner.rotation.x = Math.PI / 2;
  plasmaInner.position.y = cy + 0.012;
  g.add(plasmaInner);

  return finalizeGroundedGroup(g);
}

/**
 * #139 Chrono-Crystal (`part_chrono`)
 * Brushed-silver circular clamping collar cradling a dramatic tall radiating cluster of
 * 6 luminous icy glacier-blue translucent hexagonal crystal spires.
 */
function buildPartChrono(): THREE.Group {
  const g = new THREE.Group();
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#c2cdd9',
    roughness: 0.24,
    metalness: 0.54,
    emissive: '#1e2836',
    emissiveIntensity: 0.16,
  });
  const iceBrightMat = new THREE.MeshStandardMaterial({
    color: '#9ee8ff',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.92,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
  });
  const iceDeepMat = new THREE.MeshStandardMaterial({
    color: '#5cc4f5',
    emissive: '#0284c7',
    emissiveIntensity: 0.68,
    roughness: 0.14,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
    flatShading: true,
  });

  // Machined brushed-silver circular specimen collar base
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.132, 0.072, 22), collarMat);
  collar.position.y = 0.036;
  g.add(collar);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.012, 8, 22), collarMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.072;
  g.add(rim);

  // 6 tall radiating icy glacier-blue hexagonal crystal spires
  const spires: Array<{ rb: number; h: number; p: [number, number, number]; r: [number, number, number]; deep?: boolean }> = [
    { rb: 0.064, h: 0.44, p: [0, 0.04, 0], r: [0.04, 0.2, -0.05] },
    { rb: 0.054, h: 0.34, p: [-0.065, 0.04, 0.01], r: [0.08, 0.5, 0.36], deep: true },
    { rb: 0.052, h: 0.33, p: [0.068, 0.04, 0.02], r: [0.1, -0.4, -0.38] },
    { rb: 0.046, h: 0.29, p: [-0.03, 0.04, -0.06], r: [-0.28, 0.8, 0.2], deep: true },
    { rb: 0.044, h: 0.27, p: [0.05, 0.04, -0.05], r: [-0.32, -0.7, -0.25] },
    { rb: 0.042, h: 0.23, p: [0.01, 0.04, 0.065], r: [0.38, 0.1, 0.06], deep: true },
  ];
  for (const sp of spires) {
    const m = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: sp.rb, radiusTop: sp.rb * 0.86, height: sp.h, sides: 6, tipRatio: 0.24 }),
      sp.deep ? iceDeepMat : iceBrightMat
    );
    m.position.set(...sp.p);
    m.rotation.set(...sp.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #144 Dark-Space Crystal (`part_dark_crys`)
 * Dark obsidian-titanium spiked clamping collar cradling a razor-sharp tall cluster of
 * 6 deep cosmic indigo-violet translucent crystal spires.
 */
function buildPartDarkCrys(): THREE.Group {
  const g = new THREE.Group();
  const collarMat = new THREE.MeshStandardMaterial({ color: '#2b3040', roughness: 0.34, metalness: 0.52 });
  const darkCrysMat = new THREE.MeshStandardMaterial({
    color: '#5234f2',
    emissive: '#3b10c4',
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.9,
    flatShading: true,
  });
  const deepVoidMat = new THREE.MeshStandardMaterial({
    color: '#32189c',
    emissive: '#220a78',
    emissiveIntensity: 0.82,
    roughness: 0.16,
    metalness: 0.22,
    flatShading: true,
  });

  // Dark obsidian clamping ring collar with 4 perimeter lock tabs
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.125, 0.065, 16), collarMat);
  collar.position.y = 0.033;
  g.add(collar);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.075, 0.026), collarMat);
    lug.position.set(Math.cos(a) * 0.124, 0.038, Math.sin(a) * 0.124);
    lug.rotation.y = -a + Math.PI / 2;
    g.add(lug);
  }

  // 6 razor-sharp deep cosmic indigo-violet crystal spires
  const spires: Array<{ rb: number; h: number; p: [number, number, number]; r: [number, number, number]; deep?: boolean }> = [
    { rb: 0.066, h: 0.45, p: [0, 0.04, 0], r: [0.05, 0.3, -0.06] },
    { rb: 0.054, h: 0.34, p: [-0.062, 0.04, 0.02], r: [0.12, 0.6, 0.4], deep: true },
    { rb: 0.052, h: 0.32, p: [0.065, 0.04, 0.01], r: [0.1, -0.5, -0.42] },
    { rb: 0.046, h: 0.28, p: [-0.035, 0.04, -0.058], r: [-0.32, 0.9, 0.22], deep: true },
    { rb: 0.044, h: 0.26, p: [0.048, 0.04, -0.052], r: [-0.3, -0.8, -0.28] },
    { rb: 0.04, h: 0.22, p: [0.0, 0.04, 0.065], r: [0.42, 0.2, 0.08], deep: true },
  ];
  for (const sp of spires) {
    const m = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: sp.rb, radiusTop: sp.rb * 0.82, height: sp.h, sides: 5, tipRatio: 0.32 }),
      sp.deep ? deepVoidMat : darkCrysMat
    );
    m.position.set(...sp.p);
    m.rotation.set(...sp.r);
    g.add(m);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #147 Singularity Containment Cell (`part_sing_cell`)
 * Faceted dark obsidian magnetic icosahedral cage suspending a pitch-black micro-singularity
 * event horizon sphere encircled by a blazing white-violet gravitational lensing ring.
 */
function buildPartSingCell(): THREE.Group {
  const g = new THREE.Group();
  const cageMat = new THREE.MeshStandardMaterial({
    color: '#2c3242',
    roughness: 0.28,
    metalness: 0.54,
    emissive: '#100e1c',
    emissiveIntensity: 0.2,
  });
  const blackHoleMat = new THREE.MeshStandardMaterial({
    color: '#040508',
    roughness: 0.08,
    metalness: 0.1,
  });
  const accretionMat = new THREE.MeshStandardMaterial({
    color: '#f8e6ff',
    emissive: '#b855f7',
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const lensGlassMat = new THREE.MeshStandardMaterial({
    color: '#c4a8ff',
    roughness: 0.06,
    metalness: 0.15,
    transparent: true,
    opacity: 0.24,
  });

  const cy = 0.21;

  // Pitch-black micro-singularity event horizon sphere
  const singularity = new THREE.Mesh(new THREE.SphereGeometry(0.076, 18, 16), blackHoleMat);
  singularity.position.y = cy;
  g.add(singularity);

  // Blazing white-violet relativistic gravitational lensing accretion rings
  const diskH = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.013, 10, 28), accretionMat);
  diskH.rotation.x = Math.PI / 2 - 0.18;
  diskH.position.y = cy;
  g.add(diskH);

  const diskV = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.009, 8, 24), accretionMat);
  diskV.position.y = cy;
  g.add(diskV);

  // Translucent gravitational distortion containment field sphere
  const field = new THREE.Mesh(new THREE.SphereGeometry(0.142, 18, 14), lensGlassMat);
  field.position.y = cy;
  g.add(field);

  // Heavy dark obsidian geometric 3-ring hexagonal containment cage
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.02, 6, 6), cageMat);
    ring.position.y = cy;
    if (i === 0) ring.rotation.set(Math.PI / 2, 0, 0);
    if (i === 1) ring.rotation.set(Math.PI / 4, Math.PI / 3, 0);
    if (i === 2) ring.rotation.set(-Math.PI / 4, -Math.PI / 3, 0);
    g.add(ring);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #035 Exoskeletal Rigging P2 (`orb_exo_rig`)
 * Articulated twin-arm Traxus heavy industrial hydraulic rigging assembly with machined
 * gunmetal structural arms, crossbar pivot shaft, and twin safety-orange hydraulic pistons.
 */
function buildOrbExoRig(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: '#545f70',
    roughness: 0.34,
    metalness: 0.54,
    emissive: '#141a24',
    emissiveIntensity: 0.16,
  });
  const jointMat = new THREE.MeshStandardMaterial({ color: '#2b323e', roughness: 0.42, metalness: 0.5 });
  const orangeCylMat = new THREE.MeshStandardMaterial({
    color: '#ef6d16',
    roughness: 0.28,
    metalness: 0.18,
    emissive: '#6e2806',
    emissiveIntensity: 0.2,
  });
  const chromeRodMat = new THREE.MeshStandardMaterial({
    color: '#e2eaf4',
    roughness: 0.16,
    metalness: 0.54,
    emissive: '#263242',
    emissiveIntensity: 0.18,
  });

  // Heavy upper horizontal shoulder hinge crossbar connecting the two articulated legs
  const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.34, 16), jointMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.set(0, 0.31, -0.1);
  g.add(shoulderBar);

  for (const sx of [-0.14, 0.14]) {
    const pTop = new THREE.Vector3(sx, 0.31, -0.1);
    const pKnee = new THREE.Vector3(sx, 0.19, 0.04);
    const pFoot = new THREE.Vector3(sx, 0.042, 0.16);
    const pRear = new THREE.Vector3(sx, 0.055, -0.13);

    // Upper & lower articulated heavy gunmetal arm beams
    addStrut(g, pTop, pKnee, 0.046, frameMat);
    addStrut(g, pKnee, pFoot, 0.046, frameMat);
    addStrut(g, pTop, pRear, 0.042, frameMat);

    // Cylindrical shoulder, knee & ankle pivot bearings
    for (const jp of [pTop, pKnee, pFoot, pRear]) {
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.064, 14), jointMat);
      joint.rotation.z = Math.PI / 2;
      joint.position.copy(jp);
      g.add(joint);
    }

    // Bold Traxus safety-orange hydraulic actuator cylinder + gleaming chrome piston rod
    const pCylStart = new THREE.Vector3(sx, 0.275, -0.055);
    const pCylMid = new THREE.Vector3(sx, 0.165, 0.07);
    const pCylEnd = new THREE.Vector3(sx, 0.075, 0.145);
    addStrut(g, pCylStart, pCylMid, 0.036, orangeCylMat);
    addStrut(g, pCylMid, pCylEnd, 0.018, chromeRodMat);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #036 Neural Wiring Loom P2 (`orb_wire_loom`)
 * Bundled aerospace white-braided & glowing bio-teal striped neural cabling harness
 * terminating in one wide cyan-socketed rectangular bus plug and one circular avionics connector.
 */
function buildOrbWireLoom(): THREE.Group {
  const g = new THREE.Group();
  const braidMat = new THREE.MeshStandardMaterial({ color: '#e6edf5', roughness: 0.44, metalness: 0.08 });
  const tealMat = new THREE.MeshStandardMaterial({
    color: '#15d4b6',
    emissive: '#086355',
    emissiveIntensity: 0.42,
    roughness: 0.28,
  });
  const plugMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.44, metalness: 0.42 });

  // 3 parallel curved aerospace braided cables running cleanly across the belt
  const offsets: Array<{ x0: number; x1: number; r: number }> = [
    { x0: -0.1, x1: -0.06, r: 0.024 },
    { x0: 0.03, x1: 0.02, r: 0.02 },
    { x0: 0.095, x1: 0.085, r: 0.02 },
  ];
  for (const o of offsets) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(o.x0, 0.042, 0.14),
      new THREE.Vector3(o.x0 * 0.7, 0.048, 0.02),
      new THREE.Vector3(o.x1 + 0.04, 0.052, -0.1),
      new THREE.Vector3(o.x1 + 0.08, 0.055, -0.22),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, o.r, 10, false), braidMat);
    g.add(cable);

    // Bio-teal tracer collar bands along the white braided sheathing
    for (const t of [0.22, 0.55, 0.85]) {
      const pt = curve.getPoint(t);
      const band = new THREE.Mesh(new THREE.SphereGeometry(o.r + 0.004, 8, 8), tealMat);
      band.position.copy(pt);
      g.add(band);
    }
  }

  // Central dark harness binder clip clamping the twin right cables together
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.055, 0.048), plugMat);
  clip.position.set(0.065, 0.05, -0.04);
  clip.rotation.y = 0.2;
  g.add(clip);

  // Cylindrical round avionics plug on the left cable lead
  const roundPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.11, 16), plugMat);
  roundPlug.rotation.x = Math.PI / 2;
  roundPlug.position.set(-0.105, 0.046, 0.19);
  g.add(roundPlug);

  // Heavy rectangular multi-pin bus connector with glowing bio-teal pin socket face on right twin lead
  const rectPlug = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.068, 0.115), plugMat);
  rectPlug.position.set(0.065, 0.044, 0.19);
  g.add(rectPlug);
  const pinFace = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.042, 0.016), tealMat);
  pinFace.position.set(0.065, 0.044, 0.246);
  g.add(pinFace);

  return finalizeGroundedGroup(g);
}

/**
 * #083 Ballistic Drive Engine P3 (`orb_drive_eng`)
 * Horizontal orbital liquid-fuel rocket thruster featuring a wide flared titanium De Laval
 * bell nozzle, 8 curved silver propellant manifold pipes, bold Traxus safety-orange turbopump
 * collar, and a bolted silver rear mounting flange.
 */
function buildOrbDriveEng(): THREE.Group {
  const g = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#7c8899',
    roughness: 0.26,
    metalness: 0.54,
    emissive: '#18202c',
    emissiveIntensity: 0.18,
  });
  const nozzleInMat = new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.72, metalness: 0.3 });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: '#ef6d16',
    roughness: 0.28,
    metalness: 0.18,
    emissive: '#6e2806',
    emissiveIntensity: 0.2,
  });
  const pipeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#222b38',
    emissiveIntensity: 0.16,
  });

  const y = 0.155;

  // Rear bolted circular mounting flange & turbopump head
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.032, 22), pipeMat);
  flange.rotation.x = Math.PI / 2;
  flange.position.set(0, y, -0.22);
  g.add(flange);

  const orangeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.14, 0.095, 22), orangeMat);
  orangeCollar.rotation.x = Math.PI / 2;
  orangeCollar.position.set(0, y, -0.145);
  g.add(orangeCollar);

  // Combustion chamber throat + wide flared De Laval titanium exhaust bell nozzle
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.118, 0.14, 20), titaniumMat);
  chamber.rotation.x = Math.PI / 2;
  chamber.position.set(0, y, -0.025);
  g.add(chamber);

  const bellOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.082, 0.2, 24, 1, true), titaniumMat);
  bellOuter.rotation.x = Math.PI / 2;
  bellOuter.position.set(0, y, 0.145);
  g.add(bellOuter);
  const bellInner = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.074, 0.19, 20), nozzleInMat);
  bellInner.rotation.x = Math.PI / 2;
  bellInner.position.set(0, y, 0.14);
  g.add(bellInner);
  const bellLip = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.012, 8, 24), pipeMat);
  bellLip.position.set(0, y, 0.245);
  g.add(bellLip);

  // 8 braided silver curved propellant manifold feed pipes snaking from orange collar to throat
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.125, y + Math.sin(a) * 0.125, -0.11),
      new THREE.Vector3(Math.cos(a + 0.18) * 0.132, y + Math.sin(a + 0.18) * 0.132, -0.04),
      new THREE.Vector3(Math.cos(a) * 0.092, y + Math.sin(a) * 0.092, 0.045),
    ]);
    const p = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.014, 8, false), pipeMat);
    g.add(p);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #084 Predictive Control Unit P3 (`orb_pred_ctrl`)
 * Chunky chamfered chalk-white aerospace guidance cube with twin recessed dark stereo
 * optical sensor lenses glowing bio-teal, upper cyan visor, and brass coaxial ports.
 */
function buildOrbPredCtrl(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#eceee8', roughness: 0.26, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.44, metalness: 0.45 });
  const lensGlowMat = new THREE.MeshStandardMaterial({
    color: '#3cf5dc',
    emissive: '#0da892',
    emissiveIntensity: 1.5,
    roughness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#e6b84c',
    roughness: 0.22,
    metalness: 0.54,
  });

  // Main chunky chamfered chalk-white avionics guidance block
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.35), hullMat);
  body.position.y = 0.15;
  g.add(body);
  const topBevel = new THREE.Mesh(
    createTrapezoidBarGeo({ botW: 0.34, topW: 0.29, height: 0.032, botL: 0.34, topL: 0.29 }),
    hullMat
  );
  topBevel.position.y = 0.29;
  g.add(topBevel);

  // Recessed dark stereo optical visor housing on front face + twin glowing bio-teal sensor eyes
  const frontRecess = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.125, 0.024), darkMat);
  frontRecess.position.set(0, 0.155, 0.172);
  g.add(frontRecess);
  for (const sx of [-0.068, 0.068]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.028, 16), darkMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx, 0.155, 0.18);
    g.add(bezel);
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14), lensGlowMat);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(sx, 0.155, 0.182);
    g.add(eye);
  }
  // Upper crown telemetry optical window
  const topEye = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.036, 0.036), lensGlowMat);
  topEye.position.set(0, 0.275, 0.165);
  g.add(topEye);

  // Twin brass coaxial connectors on right flank + dark rubber feet
  for (const sz of [-0.065, 0.065]) {
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.036, 12), brassMat);
    port.rotation.z = Math.PI / 2;
    port.position.set(0.182, 0.095, sz);
    g.add(port);
  }
  for (const sx of [-0.12, 0.12]) {
    for (const sz of [-0.12, 0.12]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.055), darkMat);
      foot.position.set(sx, 0.01, sz);
      g.add(foot);
    }
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// BATCH 11 — PHASE 4–5 ENDGAME ORBITAL PAYLOADS & MUNITIONS (10 Models)
// ---------------------------------------------------------------------------

/**
 * #115 Director AI Array P4 (`orb_dir_ai`)
 * Tall upright chalk-white & matte-black CyberAcme AI mainframe monolith tower featuring
 * twin luminous cyan optical eye cores and vertical gold bus channels along its sides.
 */
function buildOrbDirAi(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff2ec', roughness: 0.24, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1f2530', roughness: 0.44, metalness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e8bc48',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#6e5008',
    emissiveIntensity: 0.2,
  });
  const cyanEyeMat = new THREE.MeshStandardMaterial({
    color: '#5cf9f0',
    emissive: '#06d6c4',
    emissiveIntensity: 1.75,
    roughness: 0.12,
  });

  // Tall beveled chalk-white monolith body + dark armored recessed spine
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.22), whiteMat);
  body.position.y = 0.225;
  g.add(body);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.2), darkMat);
  foot.position.y = 0.0125;
  g.add(foot);

  // Twin luminous glowing cyan optical eye cores on adjacent upper front faces
  const addEye = (pos: [number, number, number], rotY: number) => {
    const eg = new THREE.Group();
    eg.position.set(...pos);
    eg.rotation.y = rotY;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.13, 0.032), darkMat);
    eg.add(housing);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 18), cyanEyeMat);
    ring.position.z = 0.018;
    eg.add(ring);
    const pupil = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 14), darkMat);
    pupil.rotation.x = Math.PI / 2;
    pupil.position.z = 0.016;
    eg.add(pupil);
    g.add(eg);
  };
  addEye([0, 0.34, 0.108], 0);
  addEye([0.108, 0.34, 0], Math.PI / 2);
  addEye([0, 0.34, -0.108], Math.PI);
  addEye([-0.108, 0.34, 0], -Math.PI / 2);

  // Vertical recessed dark slots & gleaming gold vertical bus channels along lower flanks
  for (const sx of [-1, 1]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.22, 0.068), darkMat);
    slot.position.set(sx * 0.105, 0.145, 0);
    g.add(slot);
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.2, 0.022), goldMat);
    bus.position.set(sx * 0.112, 0.145, 0.016);
    g.add(bus);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #116 Containment Field Gen P4 (`orb_mag_gen`)
 * Multi-ring dark titanium & hammered-copper tokamak containment cage cradling twin
 * blazing neon violet-magenta plasma rings suspended inside.
 */
function buildOrbMagGen(): THREE.Group {
  const g = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#323846',
    roughness: 0.28,
    metalness: 0.54,
    emissive: '#10141c',
    emissiveIntensity: 0.2,
  });
  const silverRimMat = new THREE.MeshStandardMaterial({
    color: '#9aa7b8',
    roughness: 0.24,
    metalness: 0.54,
  });
  const copperCoilMat = new THREE.MeshStandardMaterial({
    color: '#e68c58',
    roughness: 0.22,
    metalness: 0.54,
    emissive: '#6e320e',
    emissiveIntensity: 0.22,
  });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: '#f294ff',
    emissive: '#c026d3',
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });

  const cy = 0.205;

  // 3 intersecting dark-titanium structural toroidal magnetic field arches
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 10, 26), titaniumMat);
    arch.position.y = cy;
    arch.rotation.y = a;
    g.add(arch);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.194, 0.008, 6, 26), silverRimMat);
    trim.position.y = cy;
    trim.rotation.y = a;
    g.add(trim);
  }

  // Twin horizontal hammered-copper equatorial induction coils
  for (const dy of [-0.038, 0.038]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.011, 8, 28), copperCoilMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = cy + dy;
    g.add(coil);
  }

  // Blazing suspended neon violet-magenta tokamak plasma rings inside the cage
  for (const dy of [-0.032, 0.032]) {
    const plasma = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 10, 24), plasmaMat);
    plasma.rotation.x = Math.PI / 2;
    plasma.position.y = cy + dy;
    g.add(plasma);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #117 Orbital Thruster Assy P4 (`orb_thruster`)
 * Heavy quad-nozzle vertical orbital rocket thruster cluster with 4 flared titanium
 * exhaust bells, 4 crimson-red turbopump housings, curved silver feed pipes, and a dark spine.
 */
function buildOrbThruster(): THREE.Group {
  const g = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#8895a6',
    roughness: 0.26,
    metalness: 0.54,
    emissive: '#18202c',
    emissiveIntensity: 0.18,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#bf2630',
    roughness: 0.3,
    metalness: 0.24,
    emissive: '#540c11',
    emissiveIntensity: 0.22,
  });
  const spineMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.44, metalness: 0.48 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: '#d4dde8', roughness: 0.2, metalness: 0.54 });

  // 4 corner vertical flared thruster bell nozzles + crimson upper turbopump housings
  for (const sx of [-0.105, 0.105]) {
    for (const sz of [-0.105, 0.105]) {
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.088, 0.155, 18), titaniumMat);
      bell.position.set(sx, 0.078, sz);
      g.add(bell);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.055, 16), spineMat);
      collar.position.set(sx, 0.175, sz);
      g.add(collar);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.11, 0.155), crimsonMat);
      housing.position.set(sx, 0.255, sz);
      g.add(housing);
      const topPort = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.025, 14), spineMat);
      topPort.position.set(sx, 0.315, sz);
      g.add(topPort);
    }
  }

  // Heavy central matte-black structural spine beam bridging all 4 thruster assemblies
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.15, 0.36), spineMat);
  spine.position.set(0, 0.275, 0);
  g.add(spine);
  const spineAccent = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.32), crimsonMat);
  spineAccent.position.set(0, 0.354, 0);
  g.add(spineAccent);

  // Curved silver propellant manifold bridge tubes linking left & right pump heads
  for (const sz of [-0.105, 0.105]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.105, 0.315, sz),
      new THREE.Vector3(-0.06, 0.365, sz),
      new THREE.Vector3(0.06, 0.365, sz),
      new THREE.Vector3(0.105, 0.315, sz),
    ]);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.015, 8, false), pipeMat);
    g.add(pipe);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #118 Degenerate Neutron Core P4/5 (`orb_neutron`)
 * Gleaming ultra-dense gunmetal-violet neutronium sphere suspended inside 3 nested
 * orthogonal machined titanium gyroscope gimbal rings.
 */
function buildOrbNeutron(): THREE.Group {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#b8c4d4',
    roughness: 0.2,
    metalness: 0.56,
    emissive: '#222b38',
    emissiveIntensity: 0.2,
  });
  const neutronMat = new THREE.MeshStandardMaterial({
    color: '#6b5c85',
    roughness: 0.12,
    metalness: 0.54,
    emissive: '#3b2466',
    emissiveIntensity: 0.55,
  });
  const haloMat = new THREE.MeshStandardMaterial({
    color: '#d8b4fe',
    emissive: '#9333ea',
    emissiveIntensity: 0.95,
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
  });

  const cy = 0.205;

  // Dense mirrored gunmetal-violet neutronium core sphere + subtle purple gravitational glow shell
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.112, 24, 20), neutronMat);
  core.position.y = cy;
  g.add(core);
  const aura = new THREE.Mesh(new THREE.SphereGeometry(0.126, 20, 16), haloMat);
  aura.position.y = cy;
  g.add(aura);

  // 3 nested orthogonal machined titanium gyroscope gimbal rings
  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.017, 10, 30), ringMat);
  ringOuter.position.y = cy;
  ringOuter.rotation.set(0.25, 0.4, 0);
  g.add(ringOuter);

  const ringMid = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.015, 10, 28), ringMat);
  ringMid.position.y = cy;
  ringMid.rotation.set(Math.PI / 2 - 0.2, 0.25, 0.35);
  g.add(ringMid);

  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.013, 8, 24), ringMat);
  ringInner.position.y = cy;
  ringInner.rotation.set(-0.45, Math.PI / 2, 0.2);
  g.add(ringInner);

  return finalizeGroundedGroup(g);
}

/**
 * #153 Biomata Sculptor P5 (`orb_bio_sculp`)
 * Upright Sekiguchi chalk-white & glass cylindrical bio-fabrication chamber housing a
 * luminous emerald-teal genetic hourglass lattice flanked by twin articulated white laser arms.
 */
function buildOrbBioSculp(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.22, metalness: 0.12 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#222833', roughness: 0.44, metalness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#c4f8ee',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.3,
  });
  const bioHoloMat = new THREE.MeshStandardMaterial({
    color: '#4cf8b8',
    emissive: '#10d988',
    emissiveIntensity: 1.7,
    roughness: 0.16,
  });

  // Chunky white Sekiguchi circular base & crown dome caps
  const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.118, 0.095, 22), whiteMat);
  baseCap.position.y = 0.048;
  g.add(baseCap);
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.132, 0.098, 22), whiteMat);
  topCap.position.y = 0.415;
  g.add(topCap);
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 18), darkMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 0.464;
  g.add(topRing);

  // Clear cylindrical bio-containment chamber
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.28, 22), glassMat);
  chamber.position.y = 0.232;
  g.add(chamber);

  // Luminous emerald-teal holographic bio-lattice hourglass suspended inside
  const emitterDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.016, 18), bioHoloMat);
  emitterDisc.position.y = 0.104;
  g.add(emitterDisc);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const py = 0.13 + t * 0.2;
    const r = 0.032 + Math.abs(t - 0.5) * 0.085;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 16), bioHoloMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = py;
    g.add(ring);
  }
  const helixCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.21, 8, 1, true), bioHoloMat);
  helixCore.position.y = 0.23;
  g.add(helixCore);

  // Twin articulated chalk-white external precision micro-sculpting emitter arms
  for (const sx of [-1, 1]) {
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.065, 10), darkMat);
    mount.rotation.z = Math.PI / 2;
    mount.position.set(sx * 0.135, 0.235, 0);
    g.add(mount);
    const armPod = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.044, 0.048), whiteMat);
    armPod.position.set(sx * 0.18, 0.235, 0.02);
    armPod.rotation.y = sx * -0.35;
    g.add(armPod);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #154 Compiler Expansion Server P5 (`orb_comp_srv`)
 * Tall 3-tier stacked modular dark-obsidian & chalk-white Phase-5 server tower separated by
 * blazing violet-purple horizontal optical interconnect fins and gold bottom bus blade pins.
 */
function buildOrbCompSrv(): THREE.Group {
  const g = new THREE.Group();
  const darkHullMat = new THREE.MeshStandardMaterial({
    color: '#232734',
    roughness: 0.34,
    metalness: 0.46,
  });
  const whiteHullMat = new THREE.MeshStandardMaterial({ color: '#eff3f8', roughness: 0.22, metalness: 0.12 });
  const violetGlowMat = new THREE.MeshStandardMaterial({
    color: '#d894ff',
    emissive: '#9333ea',
    emissiveIntensity: 1.6,
    roughness: 0.16,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f5ca48', roughness: 0.2, metalness: 0.54 });

  // 3 stacked modular server blade tiers (alternating obsidian front & chalk-white flank wrap)
  const tiers = [
    { y: 0.085, h: 0.135 },
    { y: 0.235, h: 0.115 },
    { y: 0.38, h: 0.125 },
  ];
  for (const t of tiers) {
    const darkBlock = new THREE.Mesh(new THREE.BoxGeometry(0.21, t.h, 0.22), darkHullMat);
    darkBlock.position.y = t.y;
    g.add(darkBlock);

    // Signature split Marathon chalk-white chassis cowl wrapping the right & rear flanks
    const whiteWrap = new THREE.Mesh(new THREE.BoxGeometry(0.125, t.h + 0.004, 0.224), whiteHullMat);
    whiteWrap.position.set(0.048, t.y, 0);
    g.add(whiteWrap);
  }

  // Blazing violet-purple horizontal optical radiator fin gaps between the 3 server tiers
  for (const gy of [0.165, 0.305]) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.028, 0.215), violetGlowMat);
    core.position.y = gy;
    g.add(core);
    for (const dy of [-0.01, 0.01]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.218, 0.006, 0.226), darkHullMat);
      fin.position.y = gy + dy;
      g.add(fin);
    }
  }

  // Bottom gleaming gold blade connector pins
  const busBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.16), goldMat);
  busBar.position.set(0.04, 0.011, 0);
  g.add(busBar);

  return finalizeGroundedGroup(g);
}

/**
 * #155 Ballistic Slipspace Drive P5 (`orb_slip_drv`)
 * Heavy upright concentric dark-chrome & gunmetal slipspace ring-turbine opening into a
 * blazing concentric violet-magenta-white slipspace warp aperture.
 */
function buildOrbSlipDrv(): THREE.Group {
  const g = new THREE.Group();
  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: '#465063',
    roughness: 0.18,
    metalness: 0.56,
    emissive: '#141824',
    emissiveIntensity: 0.24,
  });
  const polishedRimMat = new THREE.MeshStandardMaterial({
    color: '#aeb9c7',
    roughness: 0.14,
    metalness: 0.56,
    emissive: '#222b3a',
    emissiveIntensity: 0.22,
  });
  const darkCoreMat = new THREE.MeshStandardMaterial({ color: '#131620', roughness: 0.5 });
  const warpOuterMat = new THREE.MeshStandardMaterial({
    color: '#e878ff',
    emissive: '#b824e6',
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });
  const warpInnerMat = new THREE.MeshStandardMaterial({
    color: '#ffe8ff',
    emissive: '#f052ff',
    emissiveIntensity: 2.3,
    roughness: 0.08,
  });

  const y = 0.2;

  // Heavy stepped concentric outer slipspace turbine housing
  const outerBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.17, 28), darkChromeMat);
  outerBarrel.rotation.x = Math.PI / 2;
  outerBarrel.position.y = y;
  g.add(outerBarrel);

  // Gleaming polished stepped perimeter shroud rings
  for (const rz of [-0.075, -0.025, 0.025, 0.075]) {
    const r = Math.abs(rz) > 0.05 ? 0.182 : 0.198;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 10, 28), Math.abs(rz) > 0.05 ? polishedRimMat : darkChromeMat);
    ring.position.set(0, y, rz);
    g.add(ring);
  }

  // Deep concentric front & rear slipspace warp apertures blazing with magenta-white plasma rings
  for (const sz of [-1, 1]) {
    const recess = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.02, 24), darkCoreMat);
    recess.rotation.x = Math.PI / 2;
    recess.position.set(0, y, sz * 0.084);
    g.add(recess);

    const stepRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.015, 10, 26), polishedRimMat);
    stepRing.position.set(0, y, sz * 0.094);
    g.add(stepRing);

    const warpOuter = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.016, 10, 24), warpOuterMat);
    warpOuter.position.set(0, y, sz * 0.098);
    g.add(warpOuter);

    const warpInner = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 10, 22), warpInnerMat);
    warpInner.position.set(0, y, sz * 0.104);
    g.add(warpInner);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #039 Kinetic Spike (`ammo_kin_spike`)
 * Trio of 3 parallel gleaming brushed-steel heavy pneumatic rail-spikes with razor-sharp
 * tapered conical points and knurled MIDA crimson-red propellant primer caps.
 */
function buildAmmoKinSpike(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#d4dde8',
    roughness: 0.18,
    metalness: 0.54,
    emissive: '#222c38',
    emissiveIntensity: 0.18,
  });
  const crimsonCapMat = new THREE.MeshStandardMaterial({
    color: '#bf303c',
    roughness: 0.32,
    metalness: 0.24,
    emissive: '#540e14',
    emissiveIntensity: 0.2,
  });
  const darkRingMat = new THREE.MeshStandardMaterial({ color: '#212732', roughness: 0.48, metalness: 0.44 });

  const offsets = [
    { x: -0.105, z: -0.05 },
    { x: 0, z: 0 },
    { x: 0.105, z: 0.05 },
  ];
  for (const o of offsets) {
    const spike = new THREE.Group();
    spike.position.set(o.x, 0.036, o.z);

    // Main gleaming cylindrical steel kinetic dart shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.28, 14), steelMat);
    shaft.rotation.x = Math.PI / 2;
    spike.add(shaft);

    // Razor-sharp tapered penetrator nose cone
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.125, 14), steelMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.2;
    spike.add(tip);

    // MIDA crimson-red rear propellant primer cap & dark collar band
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.02, 14), darkRingMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = -0.145;
    spike.add(collar);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.062, 14), crimsonCapMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = -0.182;
    spike.add(cap);

    g.add(spike);
  }

  return finalizeGroundedGroup(g);
}

/**
 * Single live 3D Kinetic Spike (`ammo_kin_spike`) projectile mesh fired from the Rail-Spike Launcher.
 * Oriented with its razor-sharp brushed-steel penetrator nose pointing straight along `+Z`
 * so `mesh.lookAt(target)` aligns it naturally along flight trajectories and surface impalements.
 */
export function createKineticSpikeProjectile(): THREE.Group {
  const spike = new THREE.Group();
  spike.userData.isImpaledSpike = true;

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#dce4ee',
    roughness: 0.16,
    metalness: 0.72,
    emissive: '#1e293b',
    emissiveIntensity: 0.24,
  });
  const crimsonCapMat = new THREE.MeshStandardMaterial({
    color: '#d42e3c',
    roughness: 0.3,
    metalness: 0.24,
    emissive: '#6e1018',
    emissiveIntensity: 0.32,
  });
  const darkRingMat = new THREE.MeshStandardMaterial({
    color: '#1c222c',
    roughness: 0.45,
    metalness: 0.48,
  });

  // Heavy cylindrical brushed-steel rail-spike shaft (total length ~0.60m, tip at z = +0.34, tail cap at z = -0.26)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.022, 0.36, 12), steelMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.02;
  spike.add(shaft);

  // Tapered penetrator nose cone pointing along +Z
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.15, 12), steelMat);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 0.275;
  spike.add(tip);

  // Dark carbon compression collar + MIDA crimson-red propellant primer cap (high visibility when impaled!)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.026, 12), darkRingMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.172;
  spike.add(collar);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.075, 12), crimsonCapMat);
  cap.rotation.x = Math.PI / 2;
  cap.position.z = -0.222;
  spike.add(cap);

  // Subtle glowing primer ring on rear face so impaled spikes stay readable even in shadows
  const tailBead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.01, 10),
    new THREE.MeshBasicMaterial({ color: '#fb923c' })
  );
  tailBead.rotation.x = Math.PI / 2;
  tailBead.position.z = -0.262;
  spike.add(tailBead);

  return spike;
}

/**
 * #120 Pulse Rounds (`ammo_pulse`)
 * Upright matte-black & muted-crimson tactical rifle box magazine with a clear witness
 * window revealing stacked gleaming brass cartridges plus 2 top rounds seated in the feed lips.
 */
function buildAmmoPulse(): THREE.Group {
  const g = new THREE.Group();
  const magBodyMat = new THREE.MeshStandardMaterial({ color: '#242a34', roughness: 0.46, metalness: 0.36 });
  const crimsonTrimMat = new THREE.MeshStandardMaterial({
    color: '#b84c58',
    roughness: 0.36,
    metalness: 0.18,
    emissive: '#4d141c',
    emissiveIntensity: 0.18,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#f2c852',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#755408',
    emissiveIntensity: 0.22,
  });
  const copperTipMat = new THREE.MeshStandardMaterial({
    color: '#e58348',
    roughness: 0.22,
    metalness: 0.54,
  });

  // Main upright polymer magazine body + muted-crimson baseplate & upper feed-lip collar
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.24), magBodyMat);
  body.position.y = 0.175;
  g.add(body);
  const floorplate = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.036, 0.26), crimsonTrimMat);
  floorplate.position.y = 0.018;
  g.add(floorplate);
  const feedCollar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.052, 0.25), crimsonTrimMat);
  feedCollar.position.y = 0.34;
  g.add(feedCollar);

  // Side ammo witness window strips showing 6 stacked gleaming brass cartridges
  for (let i = 0; i < 6; i++) {
    const ry = 0.08 + i * 0.038;
    const round = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.022, 0.125), brassMat);
    round.position.set(0, ry, 0);
    g.add(round);
  }

  // Twin gleaming brass-and-copper cartridges seated visibly in the top magazine feed lips
  for (const sx of [-0.024, 0.024]) {
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), brassMat);
    casing.rotation.x = Math.PI / 2;
    casing.position.set(sx, 0.375, -0.02);
    g.add(casing);
    const bullet = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.068, 10), copperTipMat);
    bullet.rotation.x = Math.PI / 2;
    bullet.position.set(sx, 0.375, 0.082);
    g.add(bullet);
  }

  return finalizeGroundedGroup(g);
}

/**
 * #121 Smart-Guidance Rounds (`ammo_smart`)
 * Chalk-white & crimson-red 4-round tactical stripper clip carrier holding 4 upright heavy
 * gunmetal smart-guidance rounds tipped with glowing crimson optical seeker nose cones.
 */
function buildAmmoSmart(): THREE.Group {
  const g = new THREE.Group();
  const clipWhiteMat = new THREE.MeshStandardMaterial({ color: '#ecebe2', roughness: 0.28, metalness: 0.1 });
  const clipRedMat = new THREE.MeshStandardMaterial({
    color: '#b82834',
    roughness: 0.32,
    metalness: 0.2,
    emissive: '#4d0c12',
    emissiveIntensity: 0.2,
  });
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#3c4554',
    roughness: 0.28,
    metalness: 0.54,
    emissive: '#121822',
    emissiveIntensity: 0.16,
  });
  const seekerTipMat = new THREE.MeshStandardMaterial({
    color: '#ff4d5a',
    emissive: '#e60024',
    emissiveIntensity: 1.55,
    roughness: 0.14,
  });

  // Lower chalk-white & crimson-red 4-slot tactical stripper clip carrier
  const clipBase = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.38), clipRedMat);
  clipBase.position.y = 0.016;
  g.add(clipBase);
  const clipBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.145, 0.37), clipWhiteMat);
  clipBody.position.y = 0.105;
  g.add(clipBody);
  const clipTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.034, 0.38), clipRedMat);
  clipTopRail.position.y = 0.19;
  g.add(clipTopRail);

  // 4 upright heavy gunmetal smart-guidance rounds with glowing crimson optical seeker noses
  for (let i = 0; i < 4; i++) {
    const rz = -0.126 + i * 0.084;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.26, 14), shellMat);
    body.position.set(0, 0.165, rz);
    g.add(body);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.068, 14), shellMat);
    neck.position.set(0, 0.328, rz);
    g.add(neck);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.056, 14), seekerTipMat);
    tip.position.set(0, 0.39, rz);
    g.add(tip);
  }

  return finalizeGroundedGroup(g);
}

// ---------------------------------------------------------------------------
// Batch 12 — Handheld Runner Tools & Weapons (8 Models)
// ---------------------------------------------------------------------------

export interface FirstPersonDropDrillRig {
  group: THREE.Group;
  augerGroup: THREE.Group;
  statusLedMat: THREE.MeshStandardMaterial;
  fuelGlowMat: THREE.MeshStandardMaterial;
  deployLight: THREE.PointLight;
}

export interface WorldDropDrillRig {
  group: THREE.Group;
  augerGroup: THREE.Group;
  bodyCluster: THREE.Group;
  statusLed: THREE.Mesh;
  fuelGlowMat: THREE.MeshStandardMaterial;
  sparkGroup: THREE.Group;
}

let cachedDropDrillBodyTex: THREE.CanvasTexture | null = null;
function getDropDrillBodyTexture(): THREE.CanvasTexture | null {
  if (cachedDropDrillBodyTex) return cachedDropDrillBodyTex;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Crisp Marathon Safety-Orange base coat
  ctx.fillStyle = '#ee6e1e';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle top & bottom matte-carbon collar shadow seams
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillRect(0, 242, 1024, 14);

  // Four open 60-deg bays between the 6 vertical exocage rails (u = 1/6, 2/6, 4/6, 5/6)
  // Vertically centered in the unobstructed strip between the two horizontal mid-bands (y = 96..160)
  for (const u of [1 / 6, 4 / 6]) {
    const cx = Math.round(u * 1024);
    // Crisp chalk-white backing tablet + bold charcoal DD-01 supergraphic
    ctx.fillStyle = '#eceff2';
    ctx.fillRect(cx - 56, 100, 112, 56);
    ctx.fillStyle = '#14181f';
    ctx.fillRect(cx - 56, 100, 112, 8);
    ctx.font = 'bold 34px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DD-01', cx, 134);
  }
  for (const u of [2 / 6, 5 / 6]) {
    const cx = Math.round(u * 1024);
    // Clean Marathon charcoal diagonal hazard chevrons in alternating bays
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 48, 104, 96, 48);
    ctx.clip();
    ctx.fillStyle = '#161b22';
    ctx.fillRect(cx - 48, 104, 96, 48);
    ctx.fillStyle = '#b8e617';
    for (let sx = cx - 80; sx < cx + 80; sx += 22) {
      ctx.beginPath();
      ctx.moveTo(sx, 152);
      ctx.lineTo(sx + 11, 152);
      ctx.lineTo(sx + 27, 104);
      ctx.lineTo(sx + 16, 104);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cachedDropDrillBodyTex = tex;
  return tex;
}

/**
 * Shared Traxus Drop-Drill Unit (`eq_drop_drill`) core assembly built upright along `+Y`:
 * - Heavy safety-orange cylindrical motor body with Marathon `DD-01` bay supergraphics + matte-charcoal exocage + seated top carry bail
 * - 3 articulated tripod stabilizer legs with upper clevis-mounted hydraulic pistons, two-stage telescoping lower shins & flush `y = 0` footpads
 * - Caged glowing fuel-cell sight-glass, clearance-routed twin exhaust stacks, top status beacon LED, and spinning spiral-fluted steel auger bit
 */
function buildEqDropDrillCore(deployed: boolean): {
  root: THREE.Group;
  augerGroup: THREE.Group;
  bodyCluster: THREE.Group;
  statusLed: THREE.Mesh;
  statusLedMat: THREE.MeshStandardMaterial;
  fuelGlowMat: THREE.MeshStandardMaterial;
  sparkGroup: THREE.Group;
  deployLight: THREE.PointLight;
} {
  const root = new THREE.Group();

  const bodyTex = getDropDrillBodyTexture();
  const orangeBodyMat = new THREE.MeshStandardMaterial({
    color: bodyTex ? '#ffffff' : '#ee6e1e',
    map: bodyTex ?? undefined,
    roughness: 0.34,
    metalness: 0.14,
    emissive: '#2a0e02',
    emissiveIntensity: 0.12,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: '#ee6e1e',
    roughness: 0.34,
    metalness: 0.14,
    emissive: '#3d1503',
    emissiveIntensity: 0.14,
  });
  const darkRubberMat = new THREE.MeshStandardMaterial({
    color: '#2c333e',
    roughness: 0.66,
    metalness: 0.22,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: '#0c0f14',
    roughness: 0.9,
    metalness: 0.1,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c8d4e0',
    roughness: 0.22,
    metalness: 0.62,
    emissive: '#1e293b',
    emissiveIntensity: 0.18,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#5c6876',
    roughness: 0.32,
    metalness: 0.52,
    emissive: '#141a22',
    emissiveIntensity: 0.14,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: '#e6b817',
    roughness: 0.42,
    metalness: 0.18,
  });
  const statusLedMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#b8e617',
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const fuelGlowMat = new THREE.MeshStandardMaterial({
    color: '#fb923c',
    emissive: '#f97316',
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });

  // Vibrating upper motor + exocage cluster suspended above ground by the 3 tripod legs
  const bodyCluster = new THREE.Group();
  root.add(bodyCluster);

  const bodyCenterY = 0.39;

  // Main vertical cylindrical safety-orange motor body with curved Marathon DD-01 bay graphics
  const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.118, 0.27, 24), orangeBodyMat);
  mainBody.position.set(0, bodyCenterY, 0);
  bodyCluster.add(mainBody);

  // Top tapered orange motor crown + ribbed charcoal drive cap + top industrial carry handle
  const topTaper = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.114, 0.048, 22), orangeMat);
  topTaper.position.set(0, bodyCenterY + 0.158, 0);
  bodyCluster.add(topTaper);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.042, 20), darkRubberMat);
  topCap.position.set(0, bodyCenterY + 0.198, 0);
  bodyCluster.add(topCap);

  // Top status beacon collar + recessed steel bezel + central status LED dome
  const beaconCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.049, 0.026, 14), darkSteelMat);
  beaconCollar.position.set(0, bodyCenterY + 0.226, 0);
  bodyCluster.add(beaconCollar);

  const statusLed = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.033, 0.022, 14), statusLedMat);
  statusLed.position.set(0, bodyCenterY + 0.244, 0);
  bodyCluster.add(statusLed);

  // Seated charcoal top carry bail handle anchored solidly onto topCap inside r <= 0.074 (grip at y = 0.67 preserved for FPS!)
  for (const hx of [-0.062, 0.062]) {
    const baseSocket = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.032), darkSteelMat);
    baseSocket.position.set(hx, bodyCenterY + 0.214, 0);
    bodyCluster.add(baseSocket);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.068, 0.024), darkRubberMat);
    post.position.set(hx, bodyCenterY + 0.246, 0);
    bodyCluster.add(post);

    const cornerCap = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), darkRubberMat);
    cornerCap.position.set(hx, bodyCenterY + 0.28, 0);
    bodyCluster.add(cornerCap);
  }
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.124, 12), darkRubberMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, bodyCenterY + 0.28, 0);
  bodyCluster.add(handleBar);

  // Matte-charcoal protective exocage: upper & lower collars + 6 vertical bumper rails + mid rings
  for (const cy of [bodyCenterY - 0.112, bodyCenterY + 0.108]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.017, 10, 24), darkRubberMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, cy, 0);
    bodyCluster.add(collar);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.026), darkRubberMat);
    rail.position.set(Math.sin(a) * 0.121, bodyCenterY - 0.002, Math.cos(a) * 0.121);
    rail.rotation.y = a;
    bodyCluster.add(rail);
  }
  for (const by of [bodyCenterY - 0.044, bodyCenterY + 0.044]) {
    const midBand = new THREE.Mesh(new THREE.TorusGeometry(0.119, 0.0085, 8, 22), darkRubberMat);
    midBand.rotation.x = Math.PI / 2;
    midBand.position.set(0, by, 0);
    bodyCluster.add(midBand);
  }

  // Side multi-fuel combustion chamber caged sight-glass (+Z) & clearance-routed twin exhaust stacks (-Z)
  const fuelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.132, 0.044), darkSteelMat);
  fuelFrame.position.set(0, bodyCenterY, 0.128);
  bodyCluster.add(fuelFrame);

  const fuelGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.096, 12), fuelGlowMat);
  fuelGlass.position.set(0, bodyCenterY, 0.146);
  bodyCluster.add(fuelGlass);

  for (const capOff of [-0.052, 0.052]) {
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 12), darkRubberMat);
    gland.position.set(0, bodyCenterY + capOff, 0.146);
    bodyCluster.add(gland);
  }
  for (const barOff of [-0.022, 0.022]) {
    const guardBar = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.007, 0.008), darkRubberMat);
    guardBar.position.set(0, bodyCenterY + barOff, 0.163);
    bodyCluster.add(guardBar);
  }

  const exhaustBox = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.122, 0.046), darkSteelMat);
  exhaustBox.position.set(0, bodyCenterY + 0.005, -0.129);
  bodyCluster.add(exhaustBox);

  for (const ex of [-0.019, 0.019]) {
    // Base manifold flange seated on top of exhaustBox
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.016, 10), darkRubberMat);
    flange.position.set(ex, bodyCenterY + 0.068, -0.143);
    flange.rotation.x = -0.28;
    bodyCluster.add(flange);

    // Angled exhaust stack clearing the upper exocage collar (z = -0.139) with open dark bore
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.088, 10), steelMat);
    pipe.position.set(ex, bodyCenterY + 0.106, -0.155);
    pipe.rotation.x = -0.28;
    bodyCluster.add(pipe);

    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0082, 0.008, 10), boreMat);
    bore.position.set(ex, bodyCenterY + 0.148, -0.167);
    bore.rotation.x = -0.28;
    bodyCluster.add(bore);
  }

  // Lower tapered orange chuck nose cone + heavy steel chuck collar
  const noseCone = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.07, 0.078, 20), orangeMat);
  noseCone.position.set(0, bodyCenterY - 0.172, 0);
  bodyCluster.add(noseCone);

  const chuckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.074, 0.024, 18), darkSteelMat);
  chuckCollar.position.set(0, bodyCenterY - 0.215, 0);
  bodyCluster.add(chuckCollar);

  // --- 3 ARTICULATED HEAVY TRIPOD STABILIZER LEGS (hold Drop-Drill upright while drilling!) ---
  const hipY = bodyCenterY - 0.112; // 0.278
  const kneeRadius = deployed ? 0.245 : 0.215;
  const kneeY = deployed ? 0.215 : 0.205;
  const footRadius = deployed ? 0.295 : 0.245;
  const ankleY = 0.034;

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const legRoot = new THREE.Group();
    legRoot.rotation.y = ang;
    root.add(legRoot);

    // Lower shoulder hinge clevis anchored to the lower collar
    const hipMount = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.056, 0.068), darkSteelMat);
    hipMount.position.set(0, hipY, 0.132);
    legRoot.add(hipMount);

    const hipPin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.056, 10), steelMat);
    hipPin.rotation.z = Math.PI / 2;
    hipPin.position.set(0, hipY, 0.145);
    legRoot.add(hipPin);

    // Upper outward-angled shoulder strut (hip -> knee)
    const hipPos = new THREE.Vector3(0, hipY, 0.142);
    const kneePos = new THREE.Vector3(0, kneeY, kneeRadius);
    const upperDelta = kneePos.clone().sub(hipPos);
    const upperLen = upperDelta.length();
    const upperMid = hipPos.clone().add(kneePos).multiplyScalar(0.5);

    const upperStrut = new THREE.Mesh(new THREE.BoxGeometry(0.032, upperLen, 0.036), darkRubberMat);
    upperStrut.position.copy(upperMid);
    upperStrut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), upperDelta.clone().normalize());
    legRoot.add(upperStrut);

    // Bolted upper hydraulic clevis bracket + steel pivot pin anchored onto the exocage rail & mid-band
    const upperClevisY = bodyCenterY + 0.044;
    const pistonClevis = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.048), darkSteelMat);
    pistonClevis.position.set(0, upperClevisY, 0.134);
    legRoot.add(pistonClevis);

    const pistonPin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.046, 10), steelMat);
    pistonPin.rotation.z = Math.PI / 2;
    pistonPin.position.set(0, upperClevisY, 0.148);
    legRoot.add(pistonPin);

    // Safety-orange hydraulic stabilizer piston bracing upper clevis pin -> knee joint
    const pistonTop = new THREE.Vector3(0, upperClevisY, 0.148);
    const pistonDelta = kneePos.clone().sub(pistonTop);
    const pistonLen = pistonDelta.length();
    const pistonDir = pistonDelta.clone().normalize();
    const pistonMid = pistonTop.clone().add(kneePos).multiplyScalar(0.5);

    const pistonOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, pistonLen * 0.56, 10),
      orangeMat
    );
    pistonOuter.position.copy(pistonTop.clone().lerp(kneePos, 0.3));
    pistonOuter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pistonDir);
    legRoot.add(pistonOuter);

    // Machined dark-steel rod wiper seal ring at the lower mouth of the orange hydraulic barrel
    const pistonSeal = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.018, 0.014, 10), darkSteelMat);
    pistonSeal.position.copy(pistonTop.clone().lerp(kneePos, 0.58));
    pistonSeal.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pistonDir);
    legRoot.add(pistonSeal);

    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, pistonLen * 0.94, 8), steelMat);
    pistonRod.position.copy(pistonMid);
    pistonRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pistonDir);
    legRoot.add(pistonRod);

    // Articulated knee knuckle joint + central bolt
    const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.052, 12), darkSteelMat);
    kneeJoint.rotation.z = Math.PI / 2;
    kneeJoint.position.copy(kneePos);
    legRoot.add(kneeJoint);

    const kneeBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.058, 8), steelMat);
    kneeBolt.rotation.z = Math.PI / 2;
    kneeBolt.position.copy(kneePos);
    legRoot.add(kneeBolt);

    // Two-stage telescoping lower leg (upper matte-rubber shin housing -> wiper collar -> brushed-steel ankle rod, zero Z-fighting!)
    const anklePos = new THREE.Vector3(0, ankleY, footRadius);
    const lowerDelta = anklePos.clone().sub(kneePos);
    const lowerLen = lowerDelta.length();
    const lowerDir = lowerDelta.clone().normalize();

    const lowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.036, lowerLen * 0.56, 0.04), darkRubberMat);
    lowerSleeve.position.copy(kneePos.clone().lerp(anklePos, 0.28));
    lowerSleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lowerDir);
    legRoot.add(lowerSleeve);

    const shinCollar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.016, 0.046), darkSteelMat);
    shinCollar.position.copy(kneePos.clone().lerp(anklePos, 0.56));
    shinCollar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lowerDir);
    legRoot.add(shinCollar);

    const ankleRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, lowerLen * 0.5, 10), steelMat);
    ankleRod.position.copy(kneePos.clone().lerp(anklePos, 0.75));
    ankleRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lowerDir);
    legRoot.add(ankleRod);

    // Bolted ankle hinge clevis on top of the footpad
    const ankleClevis = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.026, 0.042), darkSteelMat);
    ankleClevis.position.set(0, 0.034, footRadius);
    legRoot.add(ankleClevis);

    const anklePin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.046, 8), steelMat);
    anklePin.rotation.z = Math.PI / 2;
    anklePin.position.set(0, 0.036, footRadius);
    legRoot.add(anklePin);

    // Heavy splayed industrial ground anchor footpad planted flush at y = 0.000 (zero sub-floor protrusions)
    const footSole = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.008, 0.094), darkSteelMat);
    footSole.position.set(0, 0.004, footRadius + 0.01);
    legRoot.add(footSole);

    const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.02, 0.1), darkRubberMat);
    footPad.position.set(0, 0.016, footRadius + 0.012);
    legRoot.add(footPad);

    const footHazardTip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.026), hazardYellowMat);
    footHazardTip.position.set(0, 0.026, footRadius + 0.044);
    legRoot.add(footHazardTip);
  }

  // --- SPINNING SPIRAL-FLUTED STEEL AUGER BIT (`augerGroup`, tip kisses y = 0.002 cleanly!) ---
  const augerGroup = new THREE.Group();
  augerGroup.position.set(0, bodyCenterY - 0.22, 0);
  bodyCluster.add(augerGroup);

  const augerCore = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.148, 16), darkSteelMat);
  augerCore.rotation.x = Math.PI;
  augerCore.position.set(0, -0.074, 0);
  augerGroup.add(augerCore);

  for (const phase of [0, Math.PI]) {
    const pts: THREE.Vector3[] = [];
    const steps = 38;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = -0.006 - t * 0.144;
      const r = (1 - t * 0.84) * 0.076;
      const ang = phase + t * Math.PI * 5.2;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const fluteCurve = new THREE.CatmullRomCurve3(pts);
    const fluteMesh = new THREE.Mesh(new THREE.TubeGeometry(fluteCurve, 40, 0.0125, 8, false), steelMat);
    augerGroup.add(fluteMesh);
  }

  const tipCap = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.032, 8), steelMat);
  tipCap.rotation.x = Math.PI;
  tipCap.position.set(0, -0.152, 0);
  augerGroup.add(tipCap);

  // Subtle drilling mineral spark burst ring at ground bore entry (`y = 0.04`)
  const sparkGroup = new THREE.Group();
  sparkGroup.position.set(0, 0.04, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.01, 0.01), sparkMat);
    chip.position.set(Math.cos(a) * 0.06, 0.015, Math.sin(a) * 0.06);
    chip.rotation.y = -a;
    chip.rotation.z = 0.45;
    sparkGroup.add(chip);
  }
  sparkGroup.visible = false;
  root.add(sparkGroup);

  const deployLight = new THREE.PointLight('#fb923c', 0, 2.4);
  deployLight.position.set(0, bodyCenterY, 0.18);
  root.add(deployLight);

  return {
    root,
    augerGroup,
    bodyCluster,
    statusLed,
    statusLedMat,
    fuelGlowMat,
    sparkGroup,
    deployLight,
  };
}

/**
 * Drop-Drill Unit (`eq_drop_drill`) — grounded 3/4 catalog icon & world drop model with tripod legs.
 */
function buildEqDropDrill(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqDropDrillCore(true);
  root.rotation.y = 0.35;
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the Drop-Drill Unit (`eq_drop_drill`),
 * carried upright by its top/side frame so the safety-orange body, 3 articulated tripod legs,
 * hydraulic pistons, glowing fuel cell, and spiral steel auger read clearly in the Runner's right hand.
 */
export function createFirstPersonDropDrill(): FirstPersonDropDrillRig {
  const group = new THREE.Group();
  const core = buildEqDropDrillCore(false);

  const mount = new THREE.Group();
  mount.scale.setScalar(0.8);
  // Rotate slightly so fuel sight-glass, orange body, 3 tripod legs & auger present heroically beneath the hand
  mount.rotation.set(0.14, -0.42, 0.06);
  // Seat the top arched carry handle (y = 0.67) cleanly inside the Runner's gloved fingers at (0, -0.02, 0)
  core.root.position.set(0, -0.66, -0.02);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    augerGroup: core.augerGroup,
    statusLedMat: core.statusLedMat,
    fuelGlowMat: core.fuelGlowMat,
    deployLight: core.deployLight,
  };
}

/**
 * Placed world 3D mesh for a deployed Drop-Drill Unit (`drop_drill`) standing firmly on its
 * 3 splayed tripod legs straddling the resource node with a live spinning vertical auger.
 */
export function createWorldDropDrillMesh(): WorldDropDrillRig {
  const group = new THREE.Group();
  const core = buildEqDropDrillCore(true);
  // Scale up to rugged ~1.95m industrial portable miner size on the ore node
  core.root.scale.setScalar(2.75);
  core.root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && !obj.parent?.userData?.noShadow) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  group.add(core.root);
  return {
    group,
    augerGroup: core.augerGroup,
    bodyCluster: core.bodyCluster,
    statusLed: core.statusLed,
    fuelGlowMat: core.fuelGlowMat,
    sparkGroup: core.sparkGroup,
  };
}

export interface FirstPersonChiselRig {
  group: THREE.Group;
  bladeGroup: THREE.Group;
  powerLedMat: THREE.MeshStandardMaterial;
  sparkBurstGroup: THREE.Group;
  tipAnchor: THREE.Object3D;
}

/**
 * Shared Kinetic Cutter / Chisel (`eq_kin_cutter`) core assembly.
 * Marathon crimson-red & gunmetal handheld reciprocating industrial cutter with
 * curved ergonomic rear grip, lanyard pommel, faceted red motor shroud, cooling vents,
 * Acid-Lime power conduits, brushed-steel guide bar, and 12 metallic reciprocating sawteeth.
 */
function buildEqKinCutterCore(bodyTiltZ: number): {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladeGroup: THREE.Group;
  powerLedMat: THREE.MeshStandardMaterial;
  sparkBurstGroup: THREE.Group;
  tipAnchor: THREE.Object3D;
} {
  const root = new THREE.Group();

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#a82230',
    roughness: 0.34,
    metalness: 0.24,
    emissive: '#2e070c',
    emissiveIntensity: 0.18,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#2b323d',
    roughness: 0.48,
    metalness: 0.36,
  });
  const darkGripMat = new THREE.MeshStandardMaterial({
    color: '#191e26',
    roughness: 0.76,
    metalness: 0.16,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: '#0c0f14',
    roughness: 0.88,
    metalness: 0.1,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#d0dce8',
    roughness: 0.18,
    metalness: 0.66,
    emissive: '#1e293b',
    emissiveIntensity: 0.2,
  });
  const powerLedMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#b8e617',
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });

  // Main faceted crimson-red blade shroud housing
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.17, 0);
  bodyGroup.rotation.z = bodyTiltZ;
  root.add(bodyGroup);

  const shroudMain = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.09, 0.062), crimsonMat);
  shroudMain.position.set(-0.04, 0.022, 0);
  bodyGroup.add(shroudMain);

  // Tapered front nose plate of crimson shroud
  const shroudFront = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.07, 0.056), crimsonMat);
  shroudFront.position.set(-0.178, 0.012, 0);
  shroudFront.rotation.z = 0.22;
  bodyGroup.add(shroudFront);

  // Dark charcoal nose guard & top rail trim
  const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.064), charcoalMat);
  noseGuard.position.set(-0.218, -0.015, 0);
  noseGuard.rotation.z = 0.15;
  bodyGroup.add(noseGuard);

  const topSpine = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.02, 0.05), charcoalMat);
  topSpine.position.set(-0.035, 0.072, 0);
  bodyGroup.add(topSpine);

  // Top Acid-Lime kinetic status ridge along the rear spine (clearly visible from FPS camera!)
  const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.01, 0.02), powerLedMat);
  topLed.position.set(0.025, 0.084, 0);
  bodyGroup.add(topLed);

  // Side rivets, recessed motor cooling louvers & glowing Acid-Lime kinetic conduit strips on BOTH sides
  for (const zSign of [-1, 1] as const) {
    for (const [bx, by] of [
      [-0.145, 0.022],
      [-0.02, 0.044],
      [0.058, 0.028],
      [-0.214, -0.012],
    ]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10), steelMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bx, by, zSign * 0.033);
      bodyGroup.add(bolt);
    }

    for (let vi = 0; vi < 3; vi++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.034, 0.007), boreMat);
      vent.position.set(-0.075 + vi * 0.028, 0.012, zSign * 0.032);
      vent.rotation.z = -0.25;
      bodyGroup.add(vent);
    }

    const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.01, 0.006), powerLedMat);
    sideLed.position.set(-0.11, -0.006, zSign * 0.032);
    bodyGroup.add(sideLed);
  }

  // Reciprocating brushed-steel guide bar + pointed kinetic chisel nose + 12 metallic sawteeth (`bladeGroup`)
  const bladeGroup = new THREE.Group();
  bodyGroup.add(bladeGroup);

  const guideBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.018), steelMat);
  guideBar.position.set(-0.12, -0.046, 0);
  bladeGroup.add(guideBar);

  // Tapered steel chisel tip extending cleanly past the nose guard
  const chiselTip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 4), steelMat);
  chiselTip.rotation.z = Math.PI / 2;
  chiselTip.scale.set(1.0, 1.0, 0.45);
  chiselTip.position.set(-0.272, -0.044, 0);
  bladeGroup.add(chiselTip);

  // Dark center groove slot on guide bar
  const barSlot = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.014, 0.023), darkGripMat);
  barSlot.position.set(-0.102, -0.042, 0);
  bladeGroup.add(barSlot);

  // Crisp row of 12 metallic sawteeth along the bottom cutting edge
  for (let i = 0; i < 12; i++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.0095, 0.02, 4), steelMat);
    tooth.rotation.z = Math.PI;
    tooth.position.set(-0.222 + i * 0.0185, -0.078, 0);
    bladeGroup.add(tooth);
  }

  // Rear angled ergonomic dark-charcoal handle, motor collar, trigger lever & lanyard pommel
  const neckCollar = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.076, 0.058), steelMat);
  neckCollar.position.set(0.088, 0.026, 0);
  bodyGroup.add(neckCollar);

  const handleNeck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.052), charcoalMat);
  handleNeck.position.set(0.12, 0.026, 0);
  handleNeck.rotation.z = -0.18;
  bodyGroup.add(handleNeck);

  // Rear-facing kinetic drive charge indicator facing the FPS camera!
  const rearLed = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.018, 0.036), powerLedMat);
  rearLed.position.set(0.172, 0.036, 0);
  rearLed.rotation.z = -0.18;
  bodyGroup.add(rearLed);

  const gripBar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.048), darkGripMat);
  gripBar.position.set(0.215, -0.018, 0);
  gripBar.rotation.z = -0.58;
  bodyGroup.add(gripBar);

  // Subtle crimson power trigger beneath handle neck
  const triggerLever = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.022), crimsonMat);
  triggerLever.position.set(0.135, -0.022, 0);
  triggerLever.rotation.z = -0.35;
  bodyGroup.add(triggerLever);

  // Pommel with lanyard notch
  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.064, 0.05), charcoalMat);
  pommel.position.set(0.275, -0.068, 0);
  pommel.rotation.z = -0.78;
  bodyGroup.add(pommel);

  // Subtle dark lower rubber footpad so the cutter sits balanced upright on belts
  const heelRest = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.064), darkGripMat);
  heelRest.position.set(0.268, -0.095, 0);
  heelRest.rotation.z = -0.24;
  bodyGroup.add(heelRest);

  // Leading tip anchor & multi-plane kinetic spark burst for mining strikes
  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(-0.305, -0.044, 0);
  bodyGroup.add(tipAnchor);

  const sparkBurstGroup = new THREE.Group();
  sparkBurstGroup.position.set(-0.295, -0.05, 0);
  sparkBurstGroup.visible = false;

  const sparkOuterMat = new THREE.MeshBasicMaterial({
    color: '#b8e617',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sparkCoreMat = new THREE.MeshBasicMaterial({
    color: '#f7fee7',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let si = 0; si < 3; si++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.075), sparkOuterMat);
    fin.rotation.x = (si * Math.PI) / 3;
    sparkBurstGroup.add(fin);
  }
  const sparkCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), sparkCoreMat);
  sparkBurstGroup.add(sparkCore);
  bodyGroup.add(sparkBurstGroup);

  return { root, bodyGroup, bladeGroup, powerLedMat, sparkBurstGroup, tipAnchor };
}

/**
 * Kinetic Cutter (`eq_kin_cutter`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqKinCutter(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqKinCutterCore(0.24);
  root.rotation.y = -0.22;
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the Kinetic Chisel / Cutter (`eq_kin_cutter`),
 * oriented straight forward along `-Z` with its curved ergonomic handle centered at `(0, 0, 0)`
 * so the Runner's gloved right hand grips it cleanly behind the faceted crimson motor shroud.
 */
export function createFirstPersonKineticChisel(): FirstPersonChiselRig {
  const group = new THREE.Group();
  const core = buildEqKinCutterCore(0.06);

  const mount = new THREE.Group();
  mount.rotation.y = -Math.PI / 2;
  mount.scale.setScalar(1.18);
  // Shift ergonomic grip center (x ≈ 0.19, y ≈ 0.16) cleanly to (0, 0, 0)
  core.root.position.set(-0.19, -0.155, 0);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    bladeGroup: core.bladeGroup,
    powerLedMat: core.powerLedMat,
    sparkBurstGroup: core.sparkBurstGroup,
    tipAnchor: core.tipAnchor,
  };
}

export interface FirstPersonPatchKitRig {
  group: THREE.Group;
  lidGroup: THREE.Group;
  statusLedMat: THREE.MeshStandardMaterial;
  gelTrayMat: THREE.MeshStandardMaterial;
  healBurstGroup: THREE.Group;
  healLight: THREE.PointLight;
}

/**
 * Shared Bio-Patch Kit (`eq_patch_kit`) core assembly.
 * Hard-shell Marathon white polymer medical field case framed by an acid-lime
 * perimeter bumper band, 4 ribbed matte-carbon corner shock caps, front latch
 * clasps, bold dark-slate medical cross on a hinged clamshell lid, and an
 * illuminated interior NuCaloric bio-gel ampoule tray revealed when opened.
 */
function buildEqPatchKitCore(): {
  root: THREE.Group;
  lidGroup: THREE.Group;
  statusLedMat: THREE.MeshStandardMaterial;
  gelTrayMat: THREE.MeshStandardMaterial;
  healBurstGroup: THREE.Group;
  healLight: THREE.PointLight;
} {
  const root = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#eceff2',
    roughness: 0.3,
    metalness: 0.1,
    emissive: '#1a2026',
    emissiveIntensity: 0.08,
  });
  const limeMat = new THREE.MeshStandardMaterial({
    color: '#c7ec24',
    roughness: 0.32,
    metalness: 0.12,
    emissive: '#587809',
    emissiveIntensity: 0.32,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#252c36',
    roughness: 0.68,
    metalness: 0.18,
  });
  const crossMat = new THREE.MeshStandardMaterial({
    color: '#3f4957',
    roughness: 0.38,
    metalness: 0.28,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#b8c7d8',
    roughness: 0.24,
    metalness: 0.68,
  });
  const statusLedMat = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    emissive: '#22c55e',
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const gelTrayMat = new THREE.MeshStandardMaterial({
    color: '#86efac',
    emissive: '#22c55e',
    emissiveIntensity: 1.65,
    roughness: 0.14,
    metalness: 0.08,
  });

  // Lower half of acid-lime outer perimeter bumper casing
  const lowerShell = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.082, 0.35), limeMat);
  lowerShell.position.set(0, 0.058, 0);
  root.add(lowerShell);

  // Subtle dark seam groove wrapping the clamshell midpoint
  const seamBand = new THREE.Mesh(new THREE.BoxGeometry(0.466, 0.014, 0.356), rubberMat);
  seamBand.position.set(0, 0.098, 0);
  root.add(seamBand);

  // White lower base plate
  const botBase = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.024, 0.3), whiteMat);
  botBase.position.set(0, 0.012, 0);
  root.add(botBase);

  // Interior NuCaloric glowing emerald-lime bio-gel patch tray & twin dermal vials (visible when lid flips open!)
  const trayBed = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.018, 0.25), rubberMat);
  trayBed.position.set(0, 0.092, 0);
  root.add(trayBed);

  for (const vx of [-0.085, 0.085]) {
    const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 12), gelTrayMat);
    vial.rotation.x = Math.PI / 2;
    vial.position.set(vx, 0.112, 0);
    root.add(vial);

    for (const cz of [-0.085, 0.085]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.018, 12), steelMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(vx, 0.112, cz);
      root.add(cap);
    }
  }
  const gelStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.15), gelTrayMat);
  gelStrip.position.set(0, 0.106, 0);
  root.add(gelStrip);

  // Hinged upper clamshell lid pivoted cleanly along rear edge (z = -0.175, y = 0.102)
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.102, -0.175);
  root.add(lidGroup);

  const upperLimeShell = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.062, 0.35), limeMat);
  upperLimeShell.position.set(0, 0.031, 0.175);
  lidGroup.add(upperLimeShell);

  const topLid = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.042, 0.29), whiteMat);
  topLid.position.set(0, 0.064, 0.175);
  lidGroup.add(topLid);

  // Recessed central white plaque panel on the lid
  const lidBezel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.01, 0.2), crossMat);
  lidBezel.position.set(0, 0.086, 0.175);
  lidGroup.add(lidBezel);

  const lidInset = new THREE.Mesh(new THREE.BoxGeometry(0.244, 0.012, 0.184), whiteMat);
  lidInset.position.set(0, 0.088, 0.175);
  lidGroup.add(lidInset);

  // Bold dark-slate medical cross (+) centered on the top lid + crisp lime center pin
  const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.011, 0.032), crossMat);
  crossA.position.set(0, 0.094, 0.175);
  lidGroup.add(crossA);
  const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.011, 0.098), crossMat);
  crossB.position.set(0, 0.094, 0.175);
  lidGroup.add(crossB);

  // Glowing side medical readiness LED strip on the front rim of the lid (emerald when ready, crimson when empty)
  const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.014), statusLedMat);
  statusLed.position.set(0, 0.038, 0.352);
  lidGroup.add(statusLed);

  // Upper half of the 4 corner shock caps mounted on the lid
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.082, 0.092), rubberMat);
      capTop.position.set(sx * 0.2, 0.038, 0.175 + sz * 0.145);
      lidGroup.add(capTop);
      const ribTop = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.012, 0.098), crossMat);
      ribTop.position.set(sx * 0.2, 0.044, 0.175 + sz * 0.145);
      lidGroup.add(ribTop);
    }
  }

  // Lower half of the 4 ribbed corner bumper shock caps
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const capBot = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.09, 0.092), rubberMat);
      capBot.position.set(sx * 0.2, 0.055, sz * 0.145);
      root.add(capBot);
      const ribBot = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.012, 0.098), crossMat);
      ribBot.position.set(sx * 0.2, 0.055, sz * 0.145);
      root.add(ribBot);
    }
  }

  // Dual front tactical latch clasps + front carry handle bar
  for (const lx of [-0.085, 0.085]) {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.086, 0.024), rubberMat);
    latch.position.set(lx, 0.094, 0.182);
    root.add(latch);
  }
  const frontHandle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.024), rubberMat);
  frontHandle.position.set(0, 0.094, 0.192);
  root.add(frontHandle);

  // Additive emerald-lime healing aura burst rising from the open tray when applying a Bio-Patch!
  const healBurstGroup = new THREE.Group();
  healBurstGroup.position.set(0, 0.16, 0);
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.16, 20), auraRingMat);
  auraRing.rotation.x = -Math.PI / 2;
  healBurstGroup.add(auraRing);

  const auraCrossMat = new THREE.MeshBasicMaterial({
    color: '#bef264',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowCrossA = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.04), auraCrossMat);
  glowCrossA.position.y = 0.08;
  healBurstGroup.add(glowCrossA);
  const glowCrossB = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.14), auraCrossMat);
  glowCrossB.position.y = 0.08;
  healBurstGroup.add(glowCrossB);
  healBurstGroup.visible = false;
  root.add(healBurstGroup);

  const healLight = new THREE.PointLight('#4ade80', 0, 2.8);
  healLight.position.set(0, 0.24, 0.05);
  root.add(healLight);

  return {
    root,
    lidGroup,
    statusLedMat,
    gelTrayMat,
    healBurstGroup,
    healLight,
  };
}

/**
 * Bio-Patch Kit (`eq_patch_kit`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqPatchKit(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqPatchKitCore();
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the NuCaloric Bio-Patch Kit (`eq_patch_kit`),
 * held tilted cleanly in the Runner's right hand so the chalk-white lid, bold medical cross,
 * acid-lime bumper frame, latches, and front readiness LED read unmistakably, with a hinged
 * clamshell lid that flips open to dispense glowing bio-gel on use.
 */
export function createFirstPersonPatchKit(): FirstPersonPatchKitRig {
  const group = new THREE.Group();
  const core = buildEqPatchKitCore();

  const mount = new THREE.Group();
  mount.rotation.order = 'YXZ';
  // Present the medical cross lid toward the player at a natural handheld palm angle
  mount.rotation.set(0.68, -0.32, 0.14);
  mount.scale.setScalar(0.62);
  // Center case palm underside cleanly above the right gloved hand
  core.root.position.set(0, -0.02, 0);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    lidGroup: core.lidGroup,
    statusLedMat: core.statusLedMat,
    gelTrayMat: core.gelTrayMat,
    healBurstGroup: core.healBurstGroup,
    healLight: core.healLight,
  };
}

export interface FirstPersonScannerRig {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  waveMat: THREE.MeshStandardMaterial;
  radarSweepBar: THREE.Mesh;
  antennaTipMat: THREE.MeshStandardMaterial;
  pulseRingPrimary: THREE.Mesh;
  pulseRingSecondary: THREE.Mesh;
  emitterLight: THREE.PointLight;
  sensorAnchor: THREE.Object3D;
}

/**
 * Shared Telemetry Scanner (`eq_scanner`) core assembly.
 * Rugged Marathon Chalk-White & Matte-Carbon handheld biometric/resource scanner with
 * waisted grip shell, ribbed side bumpers, dark recessed screen bezel, glowing cyan ECG
 * waveform, animated radar sweep line, three tactile control keys with status LEDs,
 * and angled top-right whip antenna with glowing transceiver tip.
 */
function buildEqScannerCore(): {
  root: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  waveMat: THREE.MeshStandardMaterial;
  radarSweepBar: THREE.Mesh;
  antennaTipMat: THREE.MeshStandardMaterial;
  pulseRingPrimary: THREE.Mesh;
  pulseRingSecondary: THREE.Mesh;
  emitterLight: THREE.PointLight;
  sensorAnchor: THREE.Object3D;
} {
  const root = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#eceff2',
    roughness: 0.32,
    metalness: 0.1,
    emissive: '#181f26',
    emissiveIntensity: 0.08,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#1c212a',
    roughness: 0.62,
    metalness: 0.24,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: '#2c3542',
    roughness: 0.4,
    metalness: 0.36,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c8d4e0',
    roughness: 0.22,
    metalness: 0.72,
  });
  const bioTealMat = new THREE.MeshStandardMaterial({
    color: '#15d4b6',
    emissive: '#0d9488',
    emissiveIntensity: 0.7,
    roughness: 0.24,
  });
  const limeDotMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#b8e617',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#0b2d38',
    roughness: 0.16,
    metalness: 0.2,
    emissive: '#0e4c5c',
    emissiveIntensity: 0.85,
  });
  const waveMat = new THREE.MeshStandardMaterial({
    color: '#67f8ff',
    emissive: '#22e6ff',
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  const antennaTipMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#38bdf8',
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });

  // Rugged dark-charcoal lower bumper chassis (upper display half + waisted lower grip half)
  const upperChassis = new THREE.Mesh(new THREE.BoxGeometry(0.278, 0.072, 0.248), chassisMat);
  upperChassis.position.set(0, 0.036, -0.095);
  root.add(upperChassis);

  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(0.236, 0.068, 0.242), chassisMat);
  lowerChassis.position.set(0, 0.034, 0.125);
  root.add(lowerChassis);

  // Side protective rubber rails + subtle tactile grip notches on lower waist
  for (const sx of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.064, 0.432), chassisMat);
    rail.position.set(sx * 0.132, 0.04, 0.015);
    root.add(rail);

    for (let gi = 0; gi < 4; gi++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.044, 0.016), bezelMat);
      rib.position.set(sx * 0.146, 0.04, 0.045 + gi * 0.036);
      root.add(rib);
    }
  }

  // Sculpted Chalk-White polycarbonate faceplates (upper bezel wrap + lower ergonomic palm deck)
  const upperFace = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.024, 0.226), whiteMat);
  upperFace.position.set(0, 0.076, -0.095);
  root.add(upperFace);

  const lowerFace = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.024, 0.224), whiteMat);
  lowerFace.position.set(0, 0.076, 0.122);
  root.add(lowerFace);

  // CyberAcme Bio-Teal accent header stripe along top faceplate edge + micro status dots
  const headerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.008, 0.014), bioTealMat);
  headerStripe.position.set(0, 0.089, -0.195);
  root.add(headerStripe);

  const powerLed = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.01, 0.012), limeDotMat);
  powerLed.position.set(-0.088, 0.09, -0.024);
  root.add(powerLed);

  const linkLed = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.01, 0.012), antennaTipMat);
  linkLed.position.set(0.088, 0.09, -0.024);
  root.add(linkLed);

  // Dark recessed screen bezel + backlit dark-teal telemetry glass + subtle grid hairlines
  const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.016, 0.172), bezelMat);
  screenBezel.position.set(0, 0.088, -0.098);
  root.add(screenBezel);

  const screenGlass = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.012, 0.128), screenMat);
  screenGlass.position.set(0, 0.094, -0.106);
  root.add(screenGlass);

  // Faint cyan oscilloscope reticle lines on the glass
  const gridMat = new THREE.MeshBasicMaterial({ color: '#15d4b6', transparent: true, opacity: 0.28 });
  for (const gz of [-0.142, -0.106, -0.07]) {
    const hLine = new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.002, 0.0025), gridMat);
    hLine.position.set(0, 0.101, gz);
    root.add(hLine);
  }
  for (const gx of [-0.055, 0, 0.055]) {
    const vLine = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.002, 0.12), gridMat);
    vLine.position.set(gx, 0.101, -0.106);
    root.add(vLine);
  }

  // Animated cyan radar sweep bar scanning smoothly left-to-right across the display
  const radarSweepBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.004, 0.122),
    new THREE.MeshBasicMaterial({ color: '#67f8ff', transparent: true, opacity: 0.65 })
  );
  radarSweepBar.position.set(0, 0.102, -0.106);
  root.add(radarSweepBar);

  // Glowing electric-cyan ECG / telemetry waveform line across the display
  const wavePts = [
    new THREE.Vector3(-0.074, 0.104, -0.104),
    new THREE.Vector3(-0.048, 0.104, -0.104),
    new THREE.Vector3(-0.036, 0.104, -0.126),
    new THREE.Vector3(-0.024, 0.104, -0.084),
    new THREE.Vector3(-0.008, 0.104, -0.146),
    new THREE.Vector3(0.009, 0.104, -0.066),
    new THREE.Vector3(0.024, 0.104, -0.124),
    new THREE.Vector3(0.038, 0.104, -0.09),
    new THREE.Vector3(0.052, 0.104, -0.106),
    new THREE.Vector3(0.074, 0.104, -0.106),
  ];
  for (let i = 0; i < wavePts.length - 1; i++) {
    addStrut(root, wavePts[i], wavePts[i + 1], 0.0048, waveMat);
  }

  // Three tactile angled charcoal control keys directly under the screen
  for (const bx of [-0.048, 0, 0.048]) {
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.022), chassisMat);
    btn.position.set(bx, 0.094, -0.024);
    root.add(btn);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.006), bx === 0 ? bioTealMat : steelMat);
    cap.position.set(bx, 0.103, -0.024);
    root.add(cap);
  }

  // Top forward sensor bar (emits telemetry waves) + top-right whip antenna stub with glowing transceiver tip
  const sensorEmitter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.022), bezelMat);
  sensorEmitter.position.set(-0.035, 0.054, -0.224);
  root.add(sensorEmitter);

  const sensorLens = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.014, 0.01), antennaTipMat);
  sensorLens.position.set(-0.035, 0.054, -0.236);
  root.add(sensorLens);

  const antennaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.038, 12), steelMat);
  antennaBase.rotation.x = Math.PI / 2;
  antennaBase.position.set(0.086, 0.054, -0.226);
  root.add(antennaBase);

  const antennaMast = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.015, 0.155, 10), chassisMat);
  antennaMast.rotation.x = Math.PI / 2 + 0.18;
  antennaMast.position.set(0.086, 0.07, -0.302);
  root.add(antennaMast);

  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), antennaTipMat);
  antennaTip.position.set(0.086, 0.085, -0.378);
  root.add(antennaTip);

  // Two concentric holographic cyan/Bio-Teal sonar pulse rings radiating cleanly from the top sensor bar
  const pulseRingPrimary = new THREE.Mesh(
    new THREE.TorusGeometry(0.085, 0.012, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0, depthWrite: false })
  );
  pulseRingPrimary.rotation.x = -0.65;
  pulseRingPrimary.position.set(0.01, 0.09, -0.23);
  pulseRingPrimary.visible = false;
  root.add(pulseRingPrimary);

  const pulseRingSecondary = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.009, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#15d4b6', transparent: true, opacity: 0, depthWrite: false })
  );
  pulseRingSecondary.rotation.x = -0.65;
  pulseRingSecondary.position.set(0.01, 0.09, -0.23);
  pulseRingSecondary.visible = false;
  root.add(pulseRingSecondary);

  const emitterLight = new THREE.PointLight('#38bdf8', 0, 2.2);
  emitterLight.position.set(0.02, 0.14, -0.24);
  root.add(emitterLight);

  const sensorAnchor = new THREE.Object3D();
  sensorAnchor.position.set(0.01, 0.08, -0.24);
  root.add(sensorAnchor);

  return {
    root,
    screenMat,
    waveMat,
    radarSweepBar,
    antennaTipMat,
    pulseRingPrimary,
    pulseRingSecondary,
    emitterLight,
    sensorAnchor,
  };
}

/**
 * Telemetry Scanner (`eq_scanner`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqScanner(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqScannerCore();
  // Gently pitched upward so the glowing cyan telemetry screen reads clearly from above
  root.rotation.set(0.24, -0.18, 0);
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the Telemetry Scanner (`eq_scanner`),
 * pitched cleanly upward toward the player's camera so the backlit cyan oscilloscope screen,
 * live radar sweep bar, control keys, and glowing whip antenna read crisply in hand.
 */
export function createFirstPersonScanner(): FirstPersonScannerRig {
  const group = new THREE.Group();
  const core = buildEqScannerCore();

  const mount = new THREE.Group();
  // Pitch screen cleanly toward player eyes (~50°) at sleek handheld field-scanner proportions
  mount.rotation.set(0.88, 0, 0);
  mount.scale.setScalar(0.74);
  // Seat waisted lower grip cleanly inside the Runner's gloved right palm at (0, 0, 0)
  core.root.position.set(0, -0.028, -0.145);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    screenMat: core.screenMat,
    waveMat: core.waveMat,
    radarSweepBar: core.radarSweepBar,
    antennaTipMat: core.antennaTipMat,
    pulseRingPrimary: core.pulseRingPrimary,
    pulseRingSecondary: core.pulseRingSecondary,
    emitterLight: core.emitterLight,
    sensorAnchor: core.sensorAnchor,
  };
}

export interface FirstPersonArcBatonRig {
  group: THREE.Group;
  arcMat: THREE.MeshStandardMaterial;
  arcCoreMat: THREE.MeshStandardMaterial;
  arcBoltA: THREE.Group;
  arcBoltB: THREE.Group;
  strikeBurstGroup: THREE.Group;
  arcLight: THREE.PointLight;
}

/**
 * Shared Arc Stun Baton (`eq_arc_baton`) core assembly.
 * Sleek ARACHNE matte-black Marathon tactical shock baton with ribbed handle shaft,
 * diagonal white-striped collar, metallic 5-ring capacitor shroud, glowing plasma status bar,
 * twin violet-magenta plasma arc prongs, and live alternating discharge filaments.
 */
function buildEqArcBatonCore(): {
  root: THREE.Group;
  arcMat: THREE.MeshStandardMaterial;
  arcCoreMat: THREE.MeshStandardMaterial;
  arcBoltA: THREE.Group;
  arcBoltB: THREE.Group;
  strikeBurstGroup: THREE.Group;
  arcLight: THREE.PointLight;
} {
  const root = new THREE.Group();

  const blackMat = new THREE.MeshStandardMaterial({
    color: '#20252e',
    roughness: 0.56,
    metalness: 0.3,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: '#171b22',
    roughness: 0.78,
    metalness: 0.16,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: '#c4d0de',
    roughness: 0.2,
    metalness: 0.66,
    emissive: '#1e2733',
    emissiveIntensity: 0.18,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#eceff2',
    roughness: 0.3,
    metalness: 0.12,
  });
  const arcMat = new THREE.MeshStandardMaterial({
    color: '#f7a8ff',
    emissive: '#d946ef',
    emissiveIntensity: 2.1,
    roughness: 0.14,
  });
  const arcCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#f0abfc',
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });

  // Main baton handle shaft along X axis + tactile rubber grip rings
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.033, 0.27, 18), gripMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0.145, 0.052, 0);
  root.add(handle);

  for (let gi = 0; gi < 4; gi++) {
    const gRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0045, 8, 18), blackMat);
    gRing.rotation.y = Math.PI / 2;
    gRing.position.set(0.075 + gi * 0.048, 0.052, 0);
    root.add(gRing);
  }

  // Flared pommel cap at rear with subtle metallic ring
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.043, 0.038, 18), blackMat);
  pommel.rotation.z = Math.PI / 2;
  pommel.position.set(0.288, 0.052, 0);
  root.add(pommel);

  const pommelTrim = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.004, 8, 18), silverMat);
  pommelTrim.rotation.y = Math.PI / 2;
  pommelTrim.position.set(0.272, 0.052, 0);
  root.add(pommelTrim);

  // Crisp banded white-and-black diagonal striped collar accent ring
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.048, 18), blackMat);
  collar.rotation.z = Math.PI / 2;
  collar.position.set(0.0, 0.052, 0);
  root.add(collar);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.011), stripeMat);
    stripe.position.set(0.0, 0.052 + Math.sin(a) * 0.043, Math.cos(a) * 0.043);
    stripe.rotation.set(-a, 0.38, 0);
    root.add(stripe);
  }

  // Stepped forward emitter shroud with 5 gleaming silver capacitor cooling rings + plasma charge strips
  const emitterBody = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.042, 0.16, 20), blackMat);
  emitterBody.rotation.z = Math.PI / 2;
  emitterBody.position.set(-0.096, 0.052, 0);
  root.add(emitterBody);

  for (let i = 0; i < 5; i++) {
    const rx = -0.044 - i * 0.027;
    const rr = 0.046 + i * 0.0023;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0065, 8, 22), silverMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(rx, 0.052, 0);
    root.add(ring);
  }

  // Glowing violet-magenta capacitor status rails embedded along top & bottom of emitter shroud
  for (const sy of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.008, 0.014), arcMat);
    rail.position.set(-0.098, 0.052 + sy * 0.049, 0);
    root.add(rail);
  }

  // Twin flared emitter collar + glowing violet-magenta arc prongs
  const headCap = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.026, 18), blackMat);
  headCap.rotation.z = Math.PI / 2;
  headCap.position.set(-0.184, 0.052, 0);
  root.add(headCap);

  for (const sz of [-1, 1] as const) {
    // Brushed-steel electrode post
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.022), silverMat);
    post.position.set(-0.208, 0.052, sz * 0.036);
    root.add(post);

    // Outer metallic guard cheek at prong root
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.028, 0.008), blackMat);
    guard.position.set(-0.222, 0.052, sz * 0.05);
    root.add(guard);

    // Glowing violet-magenta outer plasma prong
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.022, 0.023), arcMat);
    prong.position.set(-0.26, 0.052, sz * 0.038);
    prong.rotation.y = sz * 0.12;
    root.add(prong);

    // Bright white-violet inner core filament
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.012), arcCoreMat);
    core.position.set(-0.264, 0.052, sz * 0.034);
    core.rotation.y = sz * 0.12;
    root.add(core);
  }

  // Live alternating jagged plasma arcs snapping between the twin tips (`arcBoltA` & `arcBoltB`)
  const arcBoltA = new THREE.Group();
  const a1 = new THREE.Vector3(-0.285, 0.052, -0.028);
  const a2 = new THREE.Vector3(-0.302, 0.062, -0.008);
  const a3 = new THREE.Vector3(-0.292, 0.046, 0.01);
  const a4 = new THREE.Vector3(-0.285, 0.052, 0.028);
  addStrut(arcBoltA, a1, a2, 0.005, arcCoreMat);
  addStrut(arcBoltA, a2, a3, 0.0045, arcCoreMat);
  addStrut(arcBoltA, a3, a4, 0.005, arcCoreMat);
  root.add(arcBoltA);

  const arcBoltB = new THREE.Group();
  const b1 = new THREE.Vector3(-0.262, 0.052, -0.03);
  const b2 = new THREE.Vector3(-0.278, 0.042, -0.006);
  const b3 = new THREE.Vector3(-0.27, 0.064, 0.012);
  const b4 = new THREE.Vector3(-0.262, 0.052, 0.03);
  addStrut(arcBoltB, b1, b2, 0.0042, arcMat);
  addStrut(arcBoltB, b2, b3, 0.0042, arcCoreMat);
  addStrut(arcBoltB, b3, b4, 0.0042, arcMat);
  root.add(arcBoltB);

  // Multi-plane electric discharge burst at the twin prong tips (flares brightly on melee strike!)
  const strikeBurstGroup = new THREE.Group();
  strikeBurstGroup.position.set(-0.295, 0.052, 0);
  strikeBurstGroup.visible = false;

  const burstOuterMat = new THREE.MeshBasicMaterial({
    color: '#d946ef',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const burstCoreMat = new THREE.MeshBasicMaterial({
    color: '#fdf4ff',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let fi = 0; fi < 3; fi++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.11), burstOuterMat);
    fin.rotation.x = (fi * Math.PI) / 3;
    strikeBurstGroup.add(fin);
  }
  const coreSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), burstCoreMat);
  strikeBurstGroup.add(coreSpark);
  root.add(strikeBurstGroup);

  const arcLight = new THREE.PointLight('#e879f9', 0.45, 2.4);
  arcLight.position.set(-0.28, 0.08, 0);
  root.add(arcLight);

  return { root, arcMat, arcCoreMat, arcBoltA, arcBoltB, strikeBurstGroup, arcLight };
}

/**
 * Arc Baton (`eq_arc_baton`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqArcBaton(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqArcBatonCore();
  // Diagonal horizontal presentation across the belt deck
  root.rotation.set(0, -0.68, 0);
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the Arc Stun Baton (`eq_arc_baton`),
 * angled upward-forward in a tactical melee grip so the Runner's gloved hand wraps the
 * ribbed matte-black shaft beneath the striped collar, 5 silver capacitor rings, and live
 * crackling violet-magenta plasma prongs.
 */
export function createFirstPersonArcBaton(): FirstPersonArcBatonRig {
  const group = new THREE.Group();
  const core = buildEqArcBatonCore();

  const mount = new THREE.Group();
  // Point prongs straight forward along -Z, then pitch upward ~44° in heroic melee-ready angle
  mount.rotation.order = 'XYZ';
  mount.rotation.set(0.76, -Math.PI / 2, 0);
  mount.scale.setScalar(1.22);
  // Shift handle shaft grip center (0.145, 0.052, 0) cleanly to (0, 0, 0) inside right hand
  core.root.position.set(-0.145, -0.052, 0);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    arcMat: core.arcMat,
    arcCoreMat: core.arcCoreMat,
    arcBoltA: core.arcBoltA,
    arcBoltB: core.arcBoltB,
    strikeBurstGroup: core.strikeBurstGroup,
    arcLight: core.arcLight,
  };
}

export interface FirstPersonSpikeGunRig {
  group: THREE.Group;
  barrelPivotGroup: THREE.Group;
  slideGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  upperLedMat: THREE.MeshStandardMaterial;
  lowerLedMat: THREE.MeshStandardMaterial;
  upperFrontSpike: THREE.Group;
  lowerFrontSpike: THREE.Group;
  upperRearCap: THREE.Group;
  lowerRearCap: THREE.Group;
  insertSpikeGroup: THREE.Group;
  insertSpikeGripAnchor: THREE.Object3D;
  muzzleFlashGroup: THREE.Group;
  upperMuzzleAnchor: THREE.Object3D;
  lowerMuzzleAnchor: THREE.Object3D;
}

/**
 * Shared Rail-Spike Launcher (`eq_spike_gun`) core assembly.
 * Heavy industrial Marathon crimson-red & gunmetal twin over-under break-action rail-spike launcher
 * with hinged dual barrels (2-bolt capacity), visible seated steel spike tips & rear primer caps,
 * machined cooling louvers, fiber-optic iron sights, dual rear pneumatic charge bars, and crimson knuckle guard.
 */
function buildEqSpikeGunCore(): {
  root: THREE.Group;
  barrelPivotGroup: THREE.Group;
  slideGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  upperLedMat: THREE.MeshStandardMaterial;
  lowerLedMat: THREE.MeshStandardMaterial;
  upperFrontSpike: THREE.Group;
  lowerFrontSpike: THREE.Group;
  upperRearCap: THREE.Group;
  lowerRearCap: THREE.Group;
  insertSpikeGroup: THREE.Group;
  insertSpikeGripAnchor: THREE.Object3D;
  muzzleFlashGroup: THREE.Group;
  upperMuzzleAnchor: THREE.Object3D;
  lowerMuzzleAnchor: THREE.Object3D;
} {
  const root = new THREE.Group();

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#a82230',
    roughness: 0.34,
    metalness: 0.24,
    emissive: '#2e070c',
    emissiveIntensity: 0.18,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#232933',
    roughness: 0.48,
    metalness: 0.38,
  });
  const darkGripMat = new THREE.MeshStandardMaterial({
    color: '#171b22',
    roughness: 0.78,
    metalness: 0.15,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#d2dce6',
    roughness: 0.18,
    metalness: 0.68,
    emissive: '#1e293b',
    emissiveIntensity: 0.18,
  });
  const brightSpikeMat = new THREE.MeshStandardMaterial({
    color: '#e5eef7',
    roughness: 0.15,
    metalness: 0.78,
    emissive: '#243447',
    emissiveIntensity: 0.22,
  });
  const spikeCollarMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#c2410c',
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.35,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: '#0b0e13',
    roughness: 0.9,
    metalness: 0.08,
  });
  const sightGlowMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#b8e617',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const upperLedMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#b8e617',
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const lowerLedMat = new THREE.MeshStandardMaterial({
    color: '#b8e617',
    emissive: '#b8e617',
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // 1. Hinged break-action twin over-under barrel assembly (pivots downward at x=-0.052, y=0.180 during reload!)
  const HINGE_X = -0.052;
  const HINGE_Y = 0.18;
  const barrelPivotGroup = new THREE.Group();
  barrelPivotGroup.position.set(HINGE_X, HINGE_Y, 0);
  root.add(barrelPivotGroup);

  // Machined steel break-action hinge knuckle pin right beneath the breech seam
  const hingeKnuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.084, 14), steelMat);
  hingeKnuckle.rotation.x = Math.PI / 2;
  hingeKnuckle.position.set(HINGE_X, HINGE_Y, 0);
  root.add(hingeKnuckle);

  const hingeBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 6), charcoalMat);
  hingeBolt.rotation.x = Math.PI / 2;
  hingeBolt.position.set(HINGE_X, HINGE_Y, 0);
  root.add(hingeBolt);

  // Machined steel rear breech plate connecting the twin over-under barrels (visible when cracked open)
  const breechBlock = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.132, 0.066), charcoalMat);
  breechBlock.position.set(-0.009, 0.062, 0);
  barrelPivotGroup.add(breechBlock);

  const buildFrontSpikeTip = (byRel: number): THREE.Group => {
    const fg = new THREE.Group();
    fg.position.set(-0.236, byRel, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.028, 12), brightSpikeMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(-0.012, 0, 0);
    fg.add(shaft);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12), spikeCollarMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(-0.024, 0, 0);
    fg.add(collar);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0125, 0.048, 12), brightSpikeMat);
    tip.rotation.z = Math.PI / 2;
    tip.position.set(-0.052, 0, 0);
    fg.add(tip);
    return fg;
  };

  const buildRearSpikeCap = (byRel: number): THREE.Group => {
    const rg = new THREE.Group();
    rg.position.set(0.001, byRel, 0);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.007, 14), brightSpikeMat);
    flange.rotation.z = Math.PI / 2;
    rg.add(flange);
    const primer = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0026, 8, 14), spikeCollarMat);
    primer.rotation.y = Math.PI / 2;
    primer.position.set(0.0038, 0, 0);
    rg.add(primer);
    return rg;
  };

  const UPPER_BARREL_Y_REL = 0.275 - HINGE_Y; // +0.095
  const LOWER_BARREL_Y_REL = 0.21 - HINGE_Y; // +0.030

  for (const byRel of [UPPER_BARREL_Y_REL, LOWER_BARREL_Y_REL]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.03, 0.236, 20), steelMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(-0.12, byRel, 0);
    barrelPivotGroup.add(barrel);

    // Front machined muzzle crown bevel ring + dark bore
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.004, 8, 20), charcoalMat);
    crown.rotation.y = Math.PI / 2;
    crown.position.set(-0.236, byRel, 0);
    barrelPivotGroup.add(crown);

    const frontBore = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.014, 14), boreMat);
    frontBore.rotation.z = Math.PI / 2;
    frontBore.position.set(-0.234, byRel, 0);
    barrelPivotGroup.add(frontBore);

    // Rear open chamber chamfer ring + deep dark bore (stares straight at player when cracked open!)
    const rearRim = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.0045, 8, 18), steelMat);
    rearRim.rotation.y = Math.PI / 2;
    rearRim.position.set(0.0005, byRel, 0);
    barrelPivotGroup.add(rearRim);

    const rearBore = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.016, 16), boreMat);
    rearBore.rotation.z = Math.PI / 2;
    rearBore.position.set(-0.004, byRel, 0);
    barrelPivotGroup.add(rearBore);
  }

  const upperFrontSpike = buildFrontSpikeTip(UPPER_BARREL_Y_REL);
  const lowerFrontSpike = buildFrontSpikeTip(LOWER_BARREL_Y_REL);
  barrelPivotGroup.add(upperFrontSpike, lowerFrontSpike);

  const upperRearCap = buildRearSpikeCap(UPPER_BARREL_Y_REL);
  const lowerRearCap = buildRearSpikeCap(LOWER_BARREL_Y_REL);
  barrelPivotGroup.add(upperRearCap, lowerRearCap);

  // Animated 3D Kinetic Spike Bolt used during manual reload to visibly slide straight into each barrel!
  // Tail cap sits at local x = 0; shaft + glowing orange collar + razor tip extend along -X (length ~0.185m).
  const insertSpikeGroup = new THREE.Group();
  insertSpikeGroup.visible = false;
  const insCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.012, 14), brightSpikeMat);
  insCap.rotation.z = Math.PI / 2;
  insCap.position.set(-0.006, 0, 0);
  insertSpikeGroup.add(insCap);
  const insPrimer = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0032, 8, 14), spikeCollarMat);
  insPrimer.rotation.y = Math.PI / 2;
  insPrimer.position.set(0.001, 0, 0);
  insertSpikeGroup.add(insPrimer);
  const insShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.125, 14), brightSpikeMat);
  insShaft.rotation.z = Math.PI / 2;
  insShaft.position.set(-0.072, 0, 0);
  insertSpikeGroup.add(insShaft);
  const insCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.016, 14), spikeCollarMat);
  insCollar.rotation.z = Math.PI / 2;
  insCollar.position.set(-0.036, 0, 0);
  insertSpikeGroup.add(insCollar);
  const insTip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.052, 14), brightSpikeMat);
  insTip.rotation.z = Math.PI / 2;
  insTip.position.set(-0.16, 0, 0);
  insertSpikeGroup.add(insTip);

  // Anchor at rear-left of bolt tail so the Runner's gloved fingers pinch the tail while keeping the full steel bolt & tip visible
  const insertSpikeGripAnchor = new THREE.Object3D();
  insertSpikeGripAnchor.position.set(0.025, -0.01, 0.032);
  insertSpikeGroup.add(insertSpikeGripAnchor);
  barrelPivotGroup.add(insertSpikeGroup);

  // Center connecting rib + machined barrel clamp bridge + front iron sight post (moves with barrel assembly!)
  const barrelWeb = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.04, 0.034), charcoalMat);
  barrelWeb.position.set(-0.112, 0.242 - HINGE_Y, 0);
  barrelPivotGroup.add(barrelWeb);

  const muzzleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.128, 0.068), charcoalMat);
  muzzleClamp.position.set(-0.186, 0.242 - HINGE_Y, 0);
  barrelPivotGroup.add(muzzleClamp);

  const clampPin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.074, 8), steelMat);
  clampPin.rotation.x = Math.PI / 2;
  clampPin.position.set(-0.186, 0.242 - HINGE_Y, 0);
  barrelPivotGroup.add(clampPin);

  // Front raised blade sight with glowing Acid-Lime fiber-optic tip
  const frontSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.014), charcoalMat);
  frontSightBase.position.set(-0.186, 0.312 - HINGE_Y, 0);
  barrelPivotGroup.add(frontSightBase);

  const frontSightDot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.012), sightGlowMat);
  frontSightDot.position.set(-0.184, 0.324 - HINGE_Y, 0);
  barrelPivotGroup.add(frontSightDot);

  // 2. Faceted Marathon crimson-red mid receiver block with recessed side cooling louvers & twin breech striker pins
  const receiverFront = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.138, 0.086), crimsonMat);
  receiverFront.position.set(0.008, 0.242, 0);
  root.add(receiverFront);

  // Exposed twin pneumatic striker pins on receiver front face (revealed when twin barrels crack open!)
  for (const sy of [0.275, 0.21]) {
    const strikerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.008, 12), charcoalMat);
    strikerRing.rotation.z = Math.PI / 2;
    strikerRing.position.set(-0.053, sy, 0);
    root.add(strikerRing);
    const strikerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.011, 10), steelMat);
    strikerPin.rotation.z = Math.PI / 2;
    strikerPin.position.set(-0.055, sy, 0);
    root.add(strikerPin);
  }

  // Upper beveled receiver spine
  const receiverSpine = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.02, 0.066), charcoalMat);
  receiverSpine.position.set(0.008, 0.315, 0);
  root.add(receiverSpine);

  // Side cooling louvers + Marathon accent calibration tick + brushed steel hex pins on BOTH cheeks
  for (const zSign of [-1, 1] as const) {
    for (let vi = 0; vi < 3; vi++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.056, 0.008), boreMat);
      vent.position.set(-0.022 + vi * 0.026, 0.252, zSign * 0.044);
      vent.rotation.z = -0.22;
      root.add(vent);
    }

    const cheekStripe = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.01, 0.006), sightGlowMat);
    cheekStripe.position.set(0.016, 0.194, zSign * 0.044);
    root.add(cheekStripe);

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 6), steelMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(-0.036, 0.194, zSign * 0.045);
    root.add(pin);
  }

  // 3. Reciprocating dark charcoal rear breech slide (`slideGroup` kicks back along +X on fire!)
  const slideGroup = new THREE.Group();
  root.add(slideGroup);

  const breechRear = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.106, 0.078), charcoalMat);
  breechRear.position.set(0.128, 0.254, 0);
  slideGroup.add(breechRear);

  const breechTrim = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.034, 0.082), crimsonMat);
  breechTrim.position.set(0.124, 0.205, 0);
  slideGroup.add(breechTrim);

  // Machined rear slide serrations (grip ridges visible in first-person)
  for (const zSign of [-1, 1] as const) {
    for (let si = 0; si < 4; si++) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.068, 0.007), boreMat);
      ridge.position.set(0.138 + si * 0.014, 0.258, zSign * 0.04);
      slideGroup.add(ridge);
    }
  }

  // Rear protective open-ear iron sights with twin glowing Acid-Lime fiber-optic dots (crisp FPS sight picture!)
  for (const zSign of [-1, 1] as const) {
    const rearEar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.014), charcoalMat);
    rearEar.position.set(0.184, 0.316, zSign * 0.024);
    slideGroup.add(rearEar);

    const rearDot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.009, 0.009), sightGlowMat);
    rearDot.position.set(0.194, 0.318, zSign * 0.024);
    slideGroup.add(rearDot);
  }

  // Dual rear-facing pneumatic barrel status bars (upper bar = upper barrel, lower bar = lower barrel!)
  const chargeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.046, 0.056), boreMat);
  chargeHousing.position.set(0.202, 0.264, 0);
  slideGroup.add(chargeHousing);

  const upperChargeBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.013, 0.044), upperLedMat);
  upperChargeBar.position.set(0.207, 0.274, 0);
  slideGroup.add(upperChargeBar);

  const lowerChargeBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.013, 0.044), lowerLedMat);
  lowerChargeBar.position.set(0.207, 0.254, 0);
  slideGroup.add(lowerChargeBar);

  // Top break-action thumb release latch seated cleanly on rear tang
  const latchSlot = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.032), boreMat);
  latchSlot.position.set(0.108, 0.307, 0);
  slideGroup.add(latchSlot);

  const releaseLever = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.016, 0.02), steelMat);
  releaseLever.position.set(0.104, 0.315, 0);
  slideGroup.add(releaseLever);

  // 5. Angled dark ribbed pistol grip + bold crimson front knuckle-guard creating the signature skeletonized loop
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.175, 0.066), darkGripMat);
  grip.position.set(0.115, 0.11, 0);
  grip.rotation.z = 0.28;
  root.add(grip);

  const crimsonBackstrap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.155, 0.07), crimsonMat);
  crimsonBackstrap.position.set(0.145, 0.102, 0);
  crimsonBackstrap.rotation.z = 0.28;
  root.add(crimsonBackstrap);

  // Forward crimson trigger/knuckle guard strut + flat lower base bar
  const frontStrut = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.056), crimsonMat);
  frontStrut.position.set(0.012, 0.105, 0);
  frontStrut.rotation.z = 0.26;
  root.add(frontStrut);

  const gripBase = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.072), crimsonMat);
  gripBase.position.set(0.088, 0.022, 0);
  root.add(gripBase);

  // Trigger shoe inside guard
  const triggerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.042, 0.018), steelMat);
  triggerMesh.position.set(0.056, 0.165, 0);
  triggerMesh.rotation.z = 0.25;
  root.add(triggerMesh);

  // 6. Directional twin-barrel muzzle flash star + individual upper/lower world muzzle anchor points
  const upperMuzzleAnchor = new THREE.Object3D();
  upperMuzzleAnchor.position.set(-0.255, UPPER_BARREL_Y_REL, 0);
  barrelPivotGroup.add(upperMuzzleAnchor);

  const lowerMuzzleAnchor = new THREE.Object3D();
  lowerMuzzleAnchor.position.set(-0.255, LOWER_BARREL_Y_REL, 0);
  barrelPivotGroup.add(lowerMuzzleAnchor);

  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.set(-0.265, UPPER_BARREL_Y_REL, 0);
  muzzleFlashGroup.visible = false;

  const flashOuterMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const flashCoreMat = new THREE.MeshBasicMaterial({
    color: '#fef3c7',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let fi = 0; fi < 3; fi++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.085), flashOuterMat);
    fin.position.set(-0.06, 0, 0);
    fin.rotation.x = (fi * Math.PI) / 3;
    muzzleFlashGroup.add(fin);
  }
  const coreBurst = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), flashCoreMat);
  coreBurst.scale.set(1.8, 0.9, 0.9);
  coreBurst.position.set(-0.03, 0, 0);
  muzzleFlashGroup.add(coreBurst);
  barrelPivotGroup.add(muzzleFlashGroup);

  return {
    root,
    barrelPivotGroup,
    slideGroup,
    triggerMesh,
    upperLedMat,
    lowerLedMat,
    upperFrontSpike,
    lowerFrontSpike,
    upperRearCap,
    lowerRearCap,
    insertSpikeGroup,
    insertSpikeGripAnchor,
    muzzleFlashGroup,
    upperMuzzleAnchor,
    lowerMuzzleAnchor,
  };
}

/**
 * Rail-Spike Launcher (`eq_spike_gun`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqSpikeGun(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqSpikeGunCore();
  root.rotation.y = -0.26;
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the Rail-Spike Launcher (`eq_spike_gun`),
 * oriented straight forward along `-Z` with its pistol grip centered cleanly at `(0, 0, 0)`
 * so the Runner's gloved right hand wraps naturally inside the crimson knuckle guard.
 */
export function createFirstPersonSpikeGun(): FirstPersonSpikeGunRig {
  const group = new THREE.Group();
  const core = buildEqSpikeGunCore();

  // Rotate -90° around Y so weapon barrel axis (-X) points dead forward along -Z
  // and shift pistol grip center (0.115, 0.11, 0) cleanly to (0, 0, 0)
  const mount = new THREE.Group();
  mount.rotation.y = -Math.PI / 2;
  mount.scale.setScalar(1.12);
  core.root.position.set(-0.115, -0.11, 0);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    barrelPivotGroup: core.barrelPivotGroup,
    slideGroup: core.slideGroup,
    triggerMesh: core.triggerMesh,
    upperLedMat: core.upperLedMat,
    lowerLedMat: core.lowerLedMat,
    upperFrontSpike: core.upperFrontSpike,
    lowerFrontSpike: core.lowerFrontSpike,
    upperRearCap: core.upperRearCap,
    lowerRearCap: core.lowerRearCap,
    insertSpikeGroup: core.insertSpikeGroup,
    insertSpikeGripAnchor: core.insertSpikeGripAnchor,
    muzzleFlashGroup: core.muzzleFlashGroup,
    upperMuzzleAnchor: core.upperMuzzleAnchor,
    lowerMuzzleAnchor: core.lowerMuzzleAnchor,
  };
}

export interface FirstPersonZiplineRig {
  group: THREE.Group;
  pulleyWheelGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  pulleyGlowMat: THREE.MeshStandardMaterial;
  projectorMat: THREE.MeshStandardMaterial;
  statusLedMat: THREE.MeshStandardMaterial;
  projectorAnchor: THREE.Object3D;
  deployFlashGroup: THREE.Group;
  rideSparkGroup: THREE.Group;
  deployLight: THREE.PointLight;
}

/**
 * Shared high-detail Marathon ceramic-white & electric-teal Line-Zipper (`eq_zipline`) assembly.
 * Front pulley & holo-anchor projector face `-X`, grip rests at `(+0.098, +0.115, 0)`.
 */
function buildEqZiplineCore(): {
  root: THREE.Group;
  pulleyWheelGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  pulleyGlowMat: THREE.MeshStandardMaterial;
  projectorMat: THREE.MeshStandardMaterial;
  statusLedMat: THREE.MeshStandardMaterial;
  projectorAnchor: THREE.Object3D;
  deployFlashGroup: THREE.Group;
  rideSparkGroup: THREE.Group;
  deployLight: THREE.PointLight;
} {
  const root = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#e8edf2',
    roughness: 0.32,
    metalness: 0.1,
    emissive: '#171f26',
    emissiveIntensity: 0.08,
  });
  const tealMat = new THREE.MeshStandardMaterial({
    color: '#1da6b8',
    roughness: 0.28,
    metalness: 0.28,
    emissive: '#094552',
    emissiveIntensity: 0.32,
  });
  const pulleyGlowMat = new THREE.MeshStandardMaterial({
    color: '#38e4f5',
    roughness: 0.18,
    metalness: 0.38,
    emissive: '#109bb0',
    emissiveIntensity: 0.72,
  });
  const hubRingMat = new THREE.MeshStandardMaterial({
    color: '#e8fbff',
    emissive: '#7cf4ff',
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#2c3542',
    roughness: 0.56,
    metalness: 0.28,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#8e9ba8',
    roughness: 0.34,
    metalness: 0.72,
  });
  const projectorMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#22d3ee',
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const statusLedMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#22d3ee',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Prominent top-front spinning glowing cyan-teal grooved pulley wheel
  const wheelY = 0.305;
  const wheelX = -0.068;
  const pulleyWheelGroup = new THREE.Group();
  pulleyWheelGroup.position.set(wheelX, wheelY, 0);
  root.add(pulleyWheelGroup);

  for (const wz of [-0.036, 0.036]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.022, 26), pulleyGlowMat);
    flange.rotation.x = Math.PI / 2;
    flange.position.set(0, 0, wz);
    pulleyWheelGroup.add(flange);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.011, 10, 26), pulleyGlowMat);
    rim.position.set(0, 0, wz + (wz > 0 ? 0.008 : -0.008));
    pulleyWheelGroup.add(rim);

    // 6 machined radial rotor spokes on both faces so wheel spin reads vividly in first person
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.008), charcoalMat);
      spoke.position.set(Math.cos(ang) * 0.055, Math.sin(ang) * 0.055, wz + (wz > 0 ? 0.012 : -0.012));
      spoke.rotation.z = ang;
      pulleyWheelGroup.add(spoke);
    }
  }
  // Deep cable groove drum between the two pulley flanges
  const grooveDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.056, 22), tealMat);
  grooveDrum.rotation.x = Math.PI / 2;
  pulleyWheelGroup.add(grooveDrum);

  // Crisp glowing white axle ring + dark axle pin on both sides of wheel
  for (const wz of [-0.05, 0.05]) {
    const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 10, 20), hubRingMat);
    hubRing.position.set(wheelX, wheelY, wz);
    root.add(hubRing);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 14), steelMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(wheelX, wheelY, wz + (wz > 0 ? 0.004 : -0.004));
    root.add(axle);
  }

  // Fork yoke arms supporting the pulley axle cleanly from the ceramic housing
  for (const wz of [-0.049, 0.049]) {
    const yokeArm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.034, 0.014), steelMat);
    yokeArm.position.set(-0.02, 0.292, wz);
    yokeArm.rotation.z = -0.14;
    root.add(yokeArm);
  }

  // Sculpted white upper motor housing sweeping behind & around the pulley
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.145, 0.084), whiteMat);
  upperBody.position.set(0.068, 0.285, 0);
  upperBody.rotation.z = -0.22;
  root.add(upperBody);

  const rearCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.082, 18), whiteMat);
  rearCrown.rotation.x = Math.PI / 2;
  rearCrown.position.set(0.095, 0.34, 0);
  root.add(rearCrown);

  // Side cooling vent louvers & Marathon teal racing stripe on motor casing
  for (const side of [-1, 1]) {
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.006), tealMat);
    sideStripe.position.set(0.072, 0.308, side * 0.044);
    sideStripe.rotation.z = -0.22;
    root.add(sideStripe);

    for (let v = 0; v < 3; v++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.008), charcoalMat);
      vent.position.set(0.04 + v * 0.024, 0.265 - v * 0.005, side * 0.044);
      vent.rotation.z = -0.18;
      root.add(vent);
    }
  }

  // Rear-facing holographic lock/rangefinder status screen (+X face, clearly visible to player in FPS!)
  const rearBezel = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.062, 0.058), charcoalMat);
  rearBezel.position.set(0.154, 0.305, 0);
  rearBezel.rotation.z = -0.22;
  root.add(rearBezel);

  const rearStatusBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.044, 0.044), statusLedMat);
  rearStatusBar.position.set(0.162, 0.306, 0);
  rearStatusBar.rotation.z = -0.22;
  root.add(rearStatusBar);

  // Teal accent cowl under the rear housing
  const tealAccent = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.058, 0.088), tealMat);
  tealAccent.position.set(0.072, 0.215, 0);
  tealAccent.rotation.z = 0.2;
  root.add(tealAccent);

  // White front cheek bridge descending from beneath the pulley into the lower guard
  const frontCheek = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.125, 0.078), whiteMat);
  frontCheek.position.set(-0.078, 0.175, 0);
  root.add(frontCheek);

  // Front anchor-projector barrel & holographic rangefinder emitter ring (-X muzzle)
  const projectorBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.078, 16), charcoalMat);
  projectorBarrel.rotation.z = Math.PI / 2;
  projectorBarrel.position.set(-0.142, 0.186, 0);
  root.add(projectorBarrel);

  const projectorRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 18), projectorMat);
  projectorRing.rotation.y = Math.PI / 2;
  projectorRing.position.set(-0.182, 0.186, 0);
  root.add(projectorRing);

  const projectorLens = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 14), projectorMat);
  projectorLens.rotation.z = Math.PI / 2;
  projectorLens.position.set(-0.178, 0.186, 0);
  root.add(projectorLens);

  const lowerHook = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 8, 14), steelMat);
  lowerHook.position.set(-0.072, 0.105, 0);
  root.add(lowerHook);

  // Matte-charcoal ergonomic angled pistol grip + trigger button
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.17, 0.068), charcoalMat);
  grip.position.set(0.098, 0.115, 0);
  grip.rotation.z = 0.32;
  root.add(grip);

  const triggerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.036, 0.024), tealMat);
  triggerMesh.position.set(0.036, 0.172, 0);
  triggerMesh.rotation.z = 0.2;
  root.add(triggerMesh);

  // Signature white-and-teal closed lower D-loop knuckle guard frame
  const frontGuard = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.145, 0.066), whiteMat);
  frontGuard.position.set(-0.022, 0.088, 0);
  frontGuard.rotation.z = 0.32;
  root.add(frontGuard);

  const bottomGuard = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.038, 0.072), whiteMat);
  bottomGuard.position.set(0.058, 0.022, 0);
  root.add(bottomGuard);

  const tealGuardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.076), tealMat);
  tealGuardTrim.position.set(0.058, 0.036, 0);
  root.add(tealGuardTrim);

  // Live world-space anchor at the projector muzzle (-X)
  const projectorAnchor = new THREE.Object3D();
  projectorAnchor.position.set(-0.19, 0.186, 0);
  root.add(projectorAnchor);

  // Deploy launch flash burst (hidden until firing anchor pylon)
  const deployFlashGroup = new THREE.Group();
  deployFlashGroup.position.set(-0.195, 0.186, 0);
  const flashRingMat = new THREE.MeshBasicMaterial({
    color: '#38e4f5',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flashCoreMat = new THREE.MeshBasicMaterial({
    color: '#ecfeff',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashRing = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.078, 18), flashRingMat);
  flashRing.rotation.y = Math.PI / 2;
  deployFlashGroup.add(flashRing);
  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 8), flashRingMat);
  flashCone.rotation.z = Math.PI / 2;
  flashCone.position.set(-0.075, 0, 0);
  deployFlashGroup.add(flashCone);
  const flashOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), flashCoreMat);
  deployFlashGroup.add(flashOrb);
  deployFlashGroup.visible = false;
  root.add(deployFlashGroup);

  // Overhead pulley cable friction sparks (visible while riding a zipline!)
  const rideSparkGroup = new THREE.Group();
  rideSparkGroup.position.set(wheelX, wheelY + 0.088, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#7cf4ff',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.008, 0.008), sparkMat);
    fin.rotation.z = (i / 6) * Math.PI;
    fin.rotation.y = (i % 3) * 0.45 - 0.45;
    rideSparkGroup.add(fin);
  }
  rideSparkGroup.visible = false;
  root.add(rideSparkGroup);

  const deployLight = new THREE.PointLight('#22d3ee', 0, 3.0);
  deployLight.position.set(-0.2, 0.24, 0);
  root.add(deployLight);

  return {
    root,
    pulleyWheelGroup,
    triggerMesh,
    pulleyGlowMat,
    projectorMat,
    statusLedMat,
    projectorAnchor,
    deployFlashGroup,
    rideSparkGroup,
    deployLight,
  };
}

/**
 * Line-Zipper (`eq_zipline`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqZipline(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqZiplineCore();
  root.rotation.y = -0.22;
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the Line-Zipper (`eq_zipline`),
 * oriented straight forward along `-Z` with the ergonomic grip centered in the Runner's right hand.
 */
export function createFirstPersonZipline(): FirstPersonZiplineRig {
  const group = new THREE.Group();
  const core = buildEqZiplineCore();

  const mount = new THREE.Group();
  // Rotate -90 deg around Y so the front pulley & projector (-X) point straight downrange along -Z
  mount.rotation.y = -Math.PI / 2;
  mount.scale.setScalar(1.36);
  // Shift pistol grip center (0.098, 0.115, 0) cleanly into the Runner's right gloved hand
  core.root.position.set(-0.098, -0.115, 0);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    pulleyWheelGroup: core.pulleyWheelGroup,
    triggerMesh: core.triggerMesh,
    pulleyGlowMat: core.pulleyGlowMat,
    projectorMat: core.projectorMat,
    statusLedMat: core.statusLedMat,
    projectorAnchor: core.projectorAnchor,
    deployFlashGroup: core.deployFlashGroup,
    rideSparkGroup: core.rideSparkGroup,
    deployLight: core.deployLight,
  };
}

export interface FirstPersonPulseRifleRig {
  group: THREE.Group;
  boltGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  coilMat: THREE.MeshStandardMaterial;
  reticleMat: THREE.MeshStandardMaterial;
  chargeBarMat: THREE.MeshStandardMaterial;
  muzzleFlashGroup: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  muzzleLight: THREE.PointLight;
}

/**
 * Shared Pulse Rifle (`eq_pulse_rifle`) core assembly.
 * Signature Marathon MIDA matte-white & tactical-charcoal compact bullpup pulse rifle
 * with raised skeletonized carry-handle rail, reflex optic with glowing ocular reticle,
 * rear digital ammo-status bar, reciprocating brushed-steel bolt, crimson side accents,
 * vented plasma-coil handguard, fluted barrel + muzzle brake, thumbhole guard, and curved ribbed mag.
 */
function buildEqPulseRifleCore(): {
  root: THREE.Group;
  boltGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  coilMat: THREE.MeshStandardMaterial;
  reticleMat: THREE.MeshStandardMaterial;
  chargeBarMat: THREE.MeshStandardMaterial;
  muzzleFlashGroup: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  muzzleLight: THREE.PointLight;
} {
  const root = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#eceff2',
    roughness: 0.3,
    metalness: 0.1,
    emissive: '#171e25',
    emissiveIntensity: 0.08,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#2a323d',
    roughness: 0.5,
    metalness: 0.34,
  });
  const deepCarbonMat = new THREE.MeshStandardMaterial({
    color: '#1f2630',
    roughness: 0.58,
    metalness: 0.32,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#aebdce',
    roughness: 0.24,
    metalness: 0.62,
    emissive: '#1a232e',
    emissiveIntensity: 0.16,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#d42a3b',
    roughness: 0.32,
    metalness: 0.2,
    emissive: '#4a0912',
    emissiveIntensity: 0.26,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#38e8ff',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.15,
    roughness: 0.12,
  });
  const reticleMat = new THREE.MeshStandardMaterial({
    color: '#67f3ff',
    emissive: '#22d3ee',
    emissiveIntensity: 1.65,
    roughness: 0.15,
  });
  const coilMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    emissive: '#f43f5e',
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const chargeBarMat = new THREE.MeshStandardMaterial({
    color: '#38e8ff',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Main angular matte-white bullpup receiver chassis spanning forend to rear stock
  const receiverMain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.088, 0.076), whiteMat);
  receiverMain.position.set(0.01, 0.215, 0);
  root.add(receiverMain);

  // Subtle chamfered white upper/lower side armor cheeks for crisp FPS silhouette depth
  const sideShroud = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.064, 0.084), whiteMat);
  sideShroud.position.set(-0.04, 0.218, 0);
  root.add(sideShroud);

  // Rear tapered bullpup buttstock, matte-charcoal buttpad, and sculpted cheek rest
  const buttStock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.114, 0.072), whiteMat);
  buttStock.position.set(0.228, 0.195, 0);
  root.add(buttStock);

  const buttPad = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.128, 0.076), deepCarbonMat);
  buttPad.position.set(0.292, 0.192, 0);
  root.add(buttPad);

  const cheekRest = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.026, 0.068), charcoalMat);
  cheekRest.position.set(0.215, 0.264, 0);
  root.add(cheekRest);

  // Rear-facing Marathon digital ammo/charge status bar tucked cleanly into upper rear receiver (visible in FPS!)
  const rearDisplayFrame = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.036, 0.052), deepCarbonMat);
  rearDisplayFrame.position.set(0.165, 0.282, 0);
  rearDisplayFrame.rotation.z = -0.35;
  root.add(rearDisplayFrame);

  const rearChargeBar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.038), chargeBarMat);
  rearChargeBar.position.set(0.172, 0.285, 0);
  rearChargeBar.rotation.z = -0.35;
  root.add(rearChargeBar);

  // Dark charcoal upper receiver spine + picatinny top rail ribs
  const topReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.028, 0.064), charcoalMat);
  topReceiver.position.set(0.012, 0.267, 0);
  root.add(topReceiver);

  // Crimson MIDA tactical side accent strips + crisp steel fasteners along both flanks
  for (const sz of [-0.043, 0.043]) {
    const redTrim = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.017, 0.008), crimsonMat);
    redTrim.position.set(-0.04, 0.242, sz);
    root.add(redTrim);

    const lowerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.009, 0.006), charcoalMat);
    lowerStripe.position.set(0.095, 0.215, sz);
    root.add(lowerStripe);

    for (let vi = 0; vi < 4; vi++) {
      const ventSlot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.006), deepCarbonMat);
      ventSlot.position.set(-0.115 - vi * 0.022, 0.218, sz);
      ventSlot.rotation.z = 0.28;
      root.add(ventSlot);
    }
  }

  // Reciprocating brushed-steel bolt carrier & side charging handle (animates backward on every shot!)
  const boltGroup = new THREE.Group();
  const boltBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.024, 0.078), steelMat);
  boltBody.position.set(0.055, 0.242, 0);
  boltGroup.add(boltBody);

  const chargeKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.026, 8), steelMat);
  chargeKnob.rotation.x = Math.PI / 2;
  chargeKnob.position.set(0.045, 0.242, -0.046);
  boltGroup.add(chargeKnob);
  root.add(boltGroup);

  // Front handguard vent shroud + glowing crimson-rose MIDA plasma accelerator coils + fluted barrel & muzzle brake
  const handguardDark = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.048, 0.078), charcoalMat);
  handguardDark.position.set(-0.142, 0.194, 0);
  root.add(handguardDark);

  // Twin glowing MIDA pulse accelerator rails peeking through the handguard vents
  for (const sz of [-0.036, 0.036]) {
    const pulseRail = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.011, 0.009), coilMat);
    pulseRail.position.set(-0.145, 0.204, sz);
    root.add(pulseRail);
  }

  // Forward underbarrel tactical grip rib
  const underRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.042), deepCarbonMat);
  underRail.position.set(-0.14, 0.165, 0);
  root.add(underRail);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.125, 16), charcoalMat);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(-0.248, 0.222, 0);
  root.add(barrel);

  // Lower gas-block / pulse-capacitor return tube beneath primary barrel
  const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.095, 10), steelMat);
  gasTube.rotation.z = Math.PI / 2;
  gasTube.position.set(-0.236, 0.195, 0);
  root.add(gasTube);

  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.046, 12), steelMat);
  muzzleBrake.rotation.z = Math.PI / 2;
  muzzleBrake.position.set(-0.312, 0.222, 0);
  root.add(muzzleBrake);

  const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.004, 6, 14), crimsonMat);
  muzzleRing.rotation.y = Math.PI / 2;
  muzzleRing.position.set(-0.324, 0.222, 0);
  root.add(muzzleRing);

  // Raised dark-charcoal skeletonized carry-handle arch with top tactical rail ticks
  const handleTop = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.026, 0.05), charcoalMat);
  handleTop.position.set(-0.015, 0.328, 0);
  root.add(handleTop);

  const handleFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.07, 0.048), charcoalMat);
  handleFrontPost.position.set(-0.112, 0.294, 0);
  handleFrontPost.rotation.z = -0.35;
  root.add(handleFrontPost);

  const handleRearPost = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.07, 0.048), charcoalMat);
  handleRearPost.position.set(0.078, 0.294, 0);
  handleRearPost.rotation.z = 0.28;
  root.add(handleRearPost);

  // Compact cylindrical tactical reflex optic mounted atop the carry handle
  const scopeMount = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.036), steelMat);
  scopeMount.position.set(-0.015, 0.348, 0);
  root.add(scopeMount);

  const scopeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.105, 16), charcoalMat);
  scopeBody.rotation.z = Math.PI / 2;
  scopeBody.position.set(-0.015, 0.378, 0);
  root.add(scopeBody);

  // Optic elevation turret + crimson accent collar
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.018, 10), steelMat);
  turret.position.set(-0.015, 0.412, 0);
  root.add(turret);

  const scopeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.0315, 0.0315, 0.014, 16), crimsonMat);
  scopeCollar.rotation.z = Math.PI / 2;
  scopeCollar.position.set(-0.044, 0.378, 0);
  root.add(scopeCollar);

  // Front objective lens (-X) AND glowing rear ocular holo-reticle (+X, visible to player in FPS!)
  const scopeLensFront = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14), lensMat);
  scopeLensFront.rotation.z = Math.PI / 2;
  scopeLensFront.position.set(-0.068, 0.378, 0);
  root.add(scopeLensFront);

  const scopeLensRear = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.006, 14),
    new THREE.MeshStandardMaterial({
      color: '#102432',
      emissive: '#083344',
      emissiveIntensity: 0.75,
      roughness: 0.15,
    })
  );
  scopeLensRear.rotation.z = Math.PI / 2;
  scopeLensRear.position.set(0.038, 0.378, 0);
  root.add(scopeLensRear);

  // Crisp glowing cyan holo crosshair dot & ring inside the rear optic ocular
  const reticleRing = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0018, 6, 16), reticleMat);
  reticleRing.rotation.y = Math.PI / 2;
  reticleRing.position.set(0.042, 0.378, 0);
  root.add(reticleRing);

  const reticleDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), reticleMat);
  reticleDot.position.set(0.043, 0.378, 0);
  root.add(reticleDot);

  // Forward white thumbhole trigger-guard frame + dark pistol grip + crimson trigger
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.145, 0.056), charcoalMat);
  grip.position.set(0.038, 0.11, 0);
  grip.rotation.z = 0.24;
  root.add(grip);

  const frontTriggerStrut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.058), whiteMat);
  frontTriggerStrut.position.set(-0.052, 0.112, 0);
  frontTriggerStrut.rotation.z = 0.38;
  root.add(frontTriggerStrut);

  const guardBase = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.06), whiteMat);
  guardBase.position.set(0.004, 0.048, 0);
  root.add(guardBase);

  const triggerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, 0.016), crimsonMat);
  triggerMesh.position.set(-0.005, 0.155, 0);
  triggerMesh.rotation.z = 0.2;
  root.add(triggerMesh);

  // Rear curved matte-charcoal ribbed bullpup magazine extending down behind grip
  const magUpper = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.095, 0.052), charcoalMat);
  magUpper.position.set(0.145, 0.125, 0);
  magUpper.rotation.z = -0.1;
  root.add(magUpper);

  const magLower = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.098, 0.05), charcoalMat);
  magLower.position.set(0.128, 0.045, 0);
  magLower.rotation.z = -0.24;
  root.add(magLower);

  const magFloor = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.018, 0.058), steelMat);
  magFloor.position.set(0.116, 0.004, 0);
  magFloor.rotation.z = -0.24;
  root.add(magFloor);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.008, 0.056), steelMat);
    rib.position.set(0.141 - i * 0.006, 0.115 - i * 0.026, 0);
    rib.rotation.z = -0.18;
    root.add(rib);
  }

  // Live world-space muzzle anchor right in front of the vented brake (-X)
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(-0.355, 0.222, 0);
  root.add(muzzleAnchor);

  // Directional MIDA crimson-rose & hot cyan-white pulse star muzzle flash (hidden until firing)
  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.set(-0.355, 0.222, 0);
  const flashCoreMat = new THREE.MeshBasicMaterial({
    color: '#fff1f2',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashOuterMat = new THREE.MeshBasicMaterial({
    color: '#f43f5e',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashSpikeFwd = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.14, 6), flashOuterMat);
  flashSpikeFwd.rotation.z = Math.PI / 2;
  flashSpikeFwd.position.set(-0.07, 0, 0);
  muzzleFlashGroup.add(flashSpikeFwd);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.022), i % 2 === 0 ? flashCoreMat : flashOuterMat);
    fin.rotation.y = Math.PI / 2;
    fin.rotation.x = (i / 4) * Math.PI;
    fin.position.set(-0.02, 0, 0);
    muzzleFlashGroup.add(fin);
  }
  const flashCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), flashCoreMat);
  muzzleFlashGroup.add(flashCore);
  muzzleFlashGroup.visible = false;
  root.add(muzzleFlashGroup);

  const muzzleLight = new THREE.PointLight('#fb7185', 0, 3.2);
  muzzleLight.position.set(-0.36, 0.24, 0);
  root.add(muzzleLight);

  return {
    root,
    boltGroup,
    triggerMesh,
    coilMat,
    reticleMat,
    chargeBarMat,
    muzzleFlashGroup,
    muzzleAnchor,
    muzzleLight,
  };
}

/**
 * Pulse Rifle (`eq_pulse_rifle`) — grounded 3/4 showcase icon & world drop model.
 */
function buildEqPulseRifle(): THREE.Group {
  const g = new THREE.Group();
  const { root } = buildEqPulseRifleCore();
  root.rotation.y = -0.2;
  g.add(root);
  return finalizeGroundedGroup(g);
}

/**
 * First-person viewmodel rig for the MIDA Pulse Rifle (`eq_pulse_rifle`),
 * oriented straight forward along `-Z` with the pistol grip centered cleanly in the Runner's right hand.
 */
export function createFirstPersonPulseRifle(): FirstPersonPulseRifleRig {
  const group = new THREE.Group();
  const core = buildEqPulseRifleCore();

  const mount = new THREE.Group();
  // Rotate -90 deg around Y so the rifle's -X muzzle points straight downrange along -Z
  mount.rotation.y = -Math.PI / 2;
  mount.scale.setScalar(1.38);
  // Shift pistol grip center (0.038, 0.11, 0) cleanly into the Runner's right gloved hand
  core.root.position.set(-0.038, -0.11, 0);
  mount.add(core.root);
  group.add(mount);

  return {
    group,
    boltGroup: core.boltGroup,
    triggerMesh: core.triggerMesh,
    coilMat: core.coilMat,
    reticleMat: core.reticleMat,
    chargeBarMat: core.chargeBarMat,
    muzzleFlashGroup: core.muzzleFlashGroup,
    muzzleAnchor: core.muzzleAnchor,
    muzzleLight: core.muzzleLight,
  };
}

// ---------------------------------------------------------------------------
// Batch 13 — Runner Mobility Rigs, Masks & Hazmat Gear (Final 8 Models → 141/141)
// ---------------------------------------------------------------------------

/**
 * Kinetic Striders (`eq_striders`)
 * Pair of sleek carbon-black curved running-blade exoskeletal leg braces featuring
 * anodized violet-magenta hydraulic piston dampers and crisp off-white calf & ankle
 * strap cuffs standing side-by-side.
 */
function buildEqStriders(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.y = -0.25;
  g.add(root);

  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#252b34',
    roughness: 0.44,
    metalness: 0.36,
  });
  const whiteStrapMat = new THREE.MeshStandardMaterial({
    color: '#e6ebf0',
    roughness: 0.36,
    metalness: 0.1,
    emissive: '#171d24',
    emissiveIntensity: 0.08,
  });
  const violetMat = new THREE.MeshStandardMaterial({
    color: '#c42ee0',
    roughness: 0.24,
    metalness: 0.42,
    emissive: '#6e128a',
    emissiveIntensity: 0.48,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c0ccd8',
    roughness: 0.2,
    metalness: 0.52,
    emissive: '#1e2835',
    emissiveIntensity: 0.18,
  });

  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Group();
    leg.position.set(sx, 0, 0);
    root.add(leg);

    // Curved carbon-fiber running J-blade sweeping from flat toe pad up rear spine to knee cuff
    const bladeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.016, 0.115),
      new THREE.Vector3(0, 0.012, 0.02),
      new THREE.Vector3(0, 0.055, -0.055),
      new THREE.Vector3(0, 0.165, -0.088),
      new THREE.Vector3(0, 0.285, -0.055),
      new THREE.Vector3(0, 0.375, -0.025),
    ]);
    const bladeMesh = new THREE.Mesh(new THREE.TubeGeometry(bladeCurve, 32, 0.0155, 8, false), carbonMat);
    leg.add(bladeMesh);

    // Wide flat spring-blade ground sole runner pad
    const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.014, 0.125), carbonMat);
    footPad.position.set(0, 0.012, 0.048);
    leg.add(footPad);

    // Lower off-white contoured ankle cradle strap & buckle
    const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.013, 8, 18, Math.PI * 1.45), whiteStrapMat);
    ankleCuff.rotation.set(Math.PI / 2 - 0.18, 0, -Math.PI * 0.22);
    ankleCuff.position.set(0, 0.068, 0.006);
    leg.add(ankleCuff);

    const anklePad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.036, 0.028), whiteStrapMat);
    anklePad.position.set(0, 0.072, 0.042);
    leg.add(anklePad);

    // Upper knee/calf harness loop: dark collar band + white rear pad + buckle
    const calfRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 22), carbonMat);
    calfRing.rotation.x = Math.PI / 2 + 0.14;
    calfRing.position.set(0, 0.352, 0.012);
    leg.add(calfRing);

    const calfWhitePad = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.048, 0.022), whiteStrapMat);
    calfWhitePad.position.set(0, 0.358, -0.042);
    leg.add(calfWhitePad);

    // Front angled metallic strut + bold anodized violet-magenta hydraulic shock piston
    const upperJoint = new THREE.Vector3(0, 0.292, 0.015);
    const midJoint = new THREE.Vector3(0, 0.162, -0.024);
    const lowerJoint = new THREE.Vector3(0, 0.075, -0.032);
    addStrut(leg, upperJoint, midJoint, 0.019, violetMat);
    addStrut(leg, midJoint, lowerJoint, 0.01, steelMat);

    // Piston end-caps & hinge pivot pins
    for (const jp of [upperJoint, midJoint, lowerJoint]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.044, 12), steelMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.copy(jp);
      leg.add(pin);
    }

    // Upper brace arm tying piston top into knee cuff
    addStrut(leg, new THREE.Vector3(0, 0.355, -0.025), upperJoint, 0.012, carbonMat);
  }

  return finalizeGroundedGroup(g);
}

/**
 * Glide-Rig (`eq_gliderig`)
 * Marathon tactical emerald-green & ceramic-white twin-chute packed wing-rig
 * backpack with flanking cylindrical green chute canisters, sculpted white
 * central armor carapace, and curved matte-charcoal shoulder harness straps.
 */
function buildEqGliderig(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.y = 0.22;
  g.add(root);

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#e7ecf1',
    roughness: 0.34,
    metalness: 0.1,
    emissive: '#171f26',
    emissiveIntensity: 0.08,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: '#18784e',
    roughness: 0.56,
    metalness: 0.14,
    emissive: '#062919',
    emissiveIntensity: 0.18,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#252b34',
    roughness: 0.62,
    metalness: 0.24,
  });
  const accentBuckleMat = new THREE.MeshStandardMaterial({
    color: '#8f303a',
    roughness: 0.38,
    metalness: 0.24,
  });

  // Twin vertical emerald-green cylindrical packed chute pods left & right
  for (const sx of [-1, 1]) {
    const px = sx * 0.132;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.31, 18), emeraldMat);
    pod.position.set(px, 0.19, 0.02);
    root.add(pod);

    // Top and bottom dark charcoal cinch caps
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.052, 16), charcoalMat);
    topCap.position.set(px, 0.365, 0.02);
    root.add(topCap);

    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.042, 16), charcoalMat);
    botCap.position.set(px, 0.022, 0.02);
    root.add(botCap);

    // Horizontal retention webbing bands wrapping each green pod
    for (const ry of [0.11, 0.265]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.0085, 8, 18), charcoalMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(px, ry, 0.02);
      root.add(strap);
    }
  }

  // Dark inner chassis core & emerald padded center backing
  const innerBacking = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.34, 0.095), emeraldMat);
  innerBacking.position.set(0, 0.195, -0.01);
  root.add(innerBacking);

  const spineDark = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.35, 0.055), charcoalMat);
  spineDark.position.set(0, 0.19, -0.055);
  root.add(spineDark);

  // Signature sculpted matte-white central armored backplate carapace
  const plateMain = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.295, 0.052), whiteMat);
  plateMain.position.set(0, 0.205, 0.052);
  root.add(plateMain);

  const plateUpper = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.046), whiteMat);
  plateUpper.position.set(0, 0.315, 0.046);
  root.add(plateUpper);

  // Recessed central vertical vent channel on the white carapace
  const centerVent = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.115, 0.024), charcoalMat);
  centerVent.position.set(0, 0.22, 0.072);
  root.add(centerVent);

  // Four subtle crimson/dark-red tactical anchor tabs on the white shell corners
  for (const sx of [-1, 1]) {
    for (const sy of [0.095, 0.31]) {
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.022), accentBuckleMat);
      tab.position.set(sx * 0.075, sy, 0.074);
      root.add(tab);
    }
  }

  // Twin curved matte-charcoal shoulder harness straps looping behind the rig
  for (const sx of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.088, 0.35, 0.01),
      new THREE.Vector3(sx * 0.11, 0.39, -0.08),
      new THREE.Vector3(sx * 0.125, 0.26, -0.145),
      new THREE.Vector3(sx * 0.118, 0.09, -0.125),
      new THREE.Vector3(sx * 0.105, 0.055, -0.02),
    ]);
    const strapMesh = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 26, 0.017, 8, false), charcoalMat);
    root.add(strapMesh);
  }

  return finalizeGroundedGroup(g);
}

/**
 * Thruster Pack (`eq_thruster`)
 * Sleek armored Marathon matte-black & electric-magenta dual-nozzle rocket
 * jetpack with sculpted central shell, sweeping neon-magenta side trim plates,
 * twin flared brushed-steel exhaust bells, and curved tactical shoulder straps.
 */
function buildEqThruster(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.y = 0.24;
  g.add(root);

  const blackArmorMat = new THREE.MeshStandardMaterial({
    color: '#232832',
    roughness: 0.38,
    metalness: 0.36,
  });
  const harnessMat = new THREE.MeshStandardMaterial({
    color: '#1b2028',
    roughness: 0.68,
    metalness: 0.18,
  });
  const magentaMat = new THREE.MeshStandardMaterial({
    color: '#d938eb',
    roughness: 0.26,
    metalness: 0.28,
    emissive: '#86198f',
    emissiveIntensity: 0.55,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#c4d0dd',
    roughness: 0.2,
    metalness: 0.54,
    emissive: '#222d3b',
    emissiveIntensity: 0.2,
  });
  const throatMat = new THREE.MeshStandardMaterial({
    color: '#12161d',
    roughness: 0.8,
    metalness: 0.15,
  });

  // Main sleek armored tapered matte-black fuel carapace
  const coreBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.295, 0.125), blackArmorMat);
  coreBody.position.set(0, 0.235, 0.015);
  root.add(coreBody);

  // Rounded contoured upper cowl dome
  const topDome = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.115, 0.085, 16), blackArmorMat);
  topDome.scale.set(1.18, 1, 0.62);
  topDome.position.set(0, 0.385, 0.01);
  root.add(topDome);

  // Sculpted matte-black front center shield facet
  const centerRidge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.044), blackArmorMat);
  centerRidge.position.set(0, 0.245, 0.082);
  root.add(centerRidge);

  // Bold sweeping neon-magenta contoured armor wings flanking left & right
  for (const sx of [-1, 1]) {
    const upperWing = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.195, 0.092), magentaMat);
    upperWing.position.set(sx * 0.112, 0.275, 0.055);
    upperWing.rotation.z = sx * -0.14;
    root.add(upperWing);

    const lowerSweep = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.086), magentaMat);
    lowerSweep.position.set(sx * 0.088, 0.132, 0.058);
    lowerSweep.rotation.z = sx * 0.28;
    root.add(lowerSweep);
  }

  // Lower V-trim connecting both magenta flanks
  const lowerV = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.075), magentaMat);
  lowerV.position.set(0, 0.095, 0.062);
  root.add(lowerV);

  // Twin flared brushed-steel rocket exhaust nozzles angled outward at bottom
  for (const sx of [-1, 1]) {
    const nozzleGroup = new THREE.Group();
    nozzleGroup.position.set(sx * 0.092, 0.072, 0.045);
    nozzleGroup.rotation.set(0.28, 0, sx * 0.18);
    root.add(nozzleGroup);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.036, 18), blackArmorMat);
    collar.position.set(0, 0.032, 0);
    nozzleGroup.add(collar);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.056, 0.086, 20), steelMat);
    bell.position.set(0, -0.026, 0);
    nozzleGroup.add(bell);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.007, 8, 20), steelMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -0.068, 0);
    nozzleGroup.add(rim);

    const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 16), throatMat);
    throat.position.set(0, -0.066, 0);
    nozzleGroup.add(throat);
  }

  // Curved tactical shoulder harness loops behind the thruster pack
  for (const sx of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.08, 0.365, -0.02),
      new THREE.Vector3(sx * 0.105, 0.395, -0.105),
      new THREE.Vector3(sx * 0.12, 0.255, -0.16),
      new THREE.Vector3(sx * 0.11, 0.105, -0.13),
      new THREE.Vector3(sx * 0.09, 0.088, -0.02),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 26, 0.016, 8, false), harnessMat);
    root.add(strap);
  }

  return finalizeGroundedGroup(g);
}

/**
 * Atmospheric Gas Mask (`eq_gasmask`)
 * Tactical full-face matte-charcoal Marathon respirator with panoramic
 * iridescent-tinted visor, circular front speech diaphragm, twin emerald-green
 * cheek filter canisters, and rear head harness strap.
 */
function buildEqGasmask(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.y = -0.22;
  g.add(root);

  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#2c323c',
    roughness: 0.56,
    metalness: 0.22,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1b2028',
    roughness: 0.68,
    metalness: 0.22,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: '#4f7a8a',
    roughness: 0.14,
    metalness: 0.54,
    emissive: '#1f4552',
    emissiveIntensity: 0.36,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: '#1c965c',
    roughness: 0.38,
    metalness: 0.18,
    emissive: '#073b22',
    emissiveIntensity: 0.24,
  });

  // Main sculpted full-face matte-charcoal hood/shell
  const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.148, 22, 18), rubberMat);
  headShell.scale.set(0.96, 1.16, 0.94);
  headShell.position.set(0, 0.22, -0.01);
  root.add(headShell);

  // Brow hood overhang rim hugging the upper visor curve
  const browRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.136, 0.134, 0.026, 22, 1, false, -1.12, 2.24),
    rubberMat
  );
  browRim.position.set(0, 0.314, 0.032);
  root.add(browRim);

  // Wide panoramic iridescent-tinted wrap-around visor
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.124, 0.118, 24, 1, false, -1.05, 2.1), visorMat);
  visor.position.set(0, 0.252, 0.032);
  root.add(visor);

  // Visor frame gasket collar
  const visorGasket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.128, 0.018, 22, 1, false, -1.08, 2.16),
    darkTrimMat
  );
  visorGasket.position.set(0, 0.312, 0.03);
  root.add(visorGasket);

  // Tapered front nose/snout respirator housing + central circular voice grille
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.078, 0.115, 18), rubberMat);
  snout.rotation.x = Math.PI / 2 + 0.14;
  snout.position.set(0, 0.142, 0.118);
  root.add(snout);

  const grilleRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 10, 20), darkTrimMat);
  grilleRing.position.set(0, 0.136, 0.176);
  root.add(grilleRing);

  const grilleFace = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.014, 16), darkTrimMat);
  grilleFace.rotation.x = Math.PI / 2;
  grilleFace.position.set(0, 0.136, 0.172);
  root.add(grilleFace);

  // Chin exhaust valve housing beneath snout
  const chinValve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.046, 14), darkTrimMat);
  chinValve.position.set(0, 0.068, 0.11);
  root.add(chinValve);

  // Twin chunky emerald-green cylindrical cheek filter canisters left & right
  for (const sx of [-1, 1]) {
    const canGroup = new THREE.Group();
    canGroup.position.set(sx * 0.135, 0.128, 0.088);
    canGroup.rotation.set(0.18, sx * 0.72, sx * -0.15);
    root.add(canGroup);

    const mountNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.048, 16), darkTrimMat);
    mountNeck.rotation.z = Math.PI / 2;
    mountNeck.position.set(sx * -0.028, 0, 0);
    canGroup.add(mountNeck);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.082, 22), emeraldMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(sx * 0.025, 0, 0);
    canGroup.add(drum);

    const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.01, 10, 22), emeraldMat);
    capRim.rotation.y = Math.PI / 2;
    capRim.position.set(sx * 0.066, 0, 0);
    canGroup.add(capRim);

    const intakeHole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 14), darkTrimMat);
    intakeHole.rotation.z = Math.PI / 2;
    intakeHole.position.set(sx * 0.066, 0, 0);
    canGroup.add(intakeHole);
  }

  // Rear elastic head-strap band wrapping cleanly behind the mask
  const rearStrap = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.013, 8, 22, Math.PI * 1.1), darkTrimMat);
  rearStrap.rotation.set(Math.PI / 2, 0, Math.PI * 0.95);
  rearStrap.position.set(0, 0.255, -0.03);
  root.add(rearStrap);

  return finalizeGroundedGroup(g);
}

/**
 * Bio-Filter Cartridge (`eq_bio_filter`)
 * Oversized ceramic-white & mint-emerald cylindrical respirator filter drum with
 * louvered side intake vents, vibrant green contoured front/rear collars, and a
 * threaded matte-charcoal intake nozzle.
 */
function buildEqBioFilter(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.set(0, -0.52, 0);
  g.add(root);

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#eaf0f5',
    roughness: 0.3,
    metalness: 0.1,
    emissive: '#182028',
    emissiveIntensity: 0.08,
  });
  const mintGreenMat = new THREE.MeshStandardMaterial({
    color: '#19c97e',
    roughness: 0.34,
    metalness: 0.14,
    emissive: '#084e30',
    emissiveIntensity: 0.3,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#232831',
    roughness: 0.62,
    metalness: 0.22,
  });
  const meshInsetMat = new THREE.MeshStandardMaterial({
    color: '#20483a',
    roughness: 0.72,
    metalness: 0.18,
  });

  // Main stepped ceramic-white cylindrical body along X axis
  const mainDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.144, 0.23, 28), whiteMat);
  mainDrum.rotation.z = Math.PI / 2;
  mainDrum.position.set(0.035, 0.146, 0);
  root.add(mainDrum);

  // Rear emerald-mint base cap & center stud
  const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.138, 0.036, 26), whiteMat);
  rearCap.rotation.z = Math.PI / 2;
  rearCap.position.set(0.162, 0.146, 0);
  root.add(rearCap);

  const rearGreenDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.028, 22), mintGreenMat);
  rearGreenDisc.rotation.z = Math.PI / 2;
  rearGreenDisc.position.set(0.186, 0.146, 0);
  root.add(rearGreenDisc);

  // Louvered side intake vent panels around the white drum (4 quadrants)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const ventGroup = new THREE.Group();
    ventGroup.position.set(-0.01, 0.146, 0);
    ventGroup.rotation.x = a;
    root.add(ventGroup);

    const ventBg = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.012, 0.072), meshInsetMat);
    ventBg.position.set(0, 0.141, 0);
    ventGroup.add(ventBg);

    for (let j = -2; j <= 2; j++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.018, 0.076), whiteMat);
      slat.position.set(j * 0.018, 0.142, 0);
      ventGroup.add(slat);
    }
  }

  // Vibrant mint-emerald contoured front flange collar + locking tabs
  const frontCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.144, 0.068, 26), mintGreenMat);
  frontCollar.rotation.z = Math.PI / 2;
  frontCollar.position.set(-0.105, 0.146, 0);
  root.add(frontCollar);

  const frontRing = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.016, 10, 26), mintGreenMat);
  frontRing.rotation.y = Math.PI / 2;
  frontRing.position.set(-0.136, 0.146, 0);
  root.add(frontRing);

  // Interlocking green tongue tabs gripping into the white shell
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.022, 0.044), mintGreenMat);
    tab.position.set(-0.062, 0.146 + Math.sin(a) * 0.139, Math.cos(a) * 0.139);
    tab.rotation.x = -a;
    root.add(tab);
  }

  // Chunky matte-charcoal threaded screw-on intake nozzle + perforated inner bore
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.075, 22), charcoalMat);
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.set(-0.172, 0.146, 0);
  root.add(nozzle);

  for (const tx of [-0.155, -0.172, -0.189]) {
    const thread = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.0065, 8, 22), charcoalMat);
    thread.rotation.y = Math.PI / 2;
    thread.position.set(tx, 0.146, 0);
    root.add(thread);
  }

  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.018, 18), meshInsetMat);
  bore.rotation.z = Math.PI / 2;
  bore.position.set(-0.205, 0.146, 0);
  root.add(bore);

  return finalizeGroundedGroup(g);
}

/**
 * Mag-Lev Hover Rig (`eq_hover_rig`)
 * Sleek Marathon ceramic-white & matte-charcoal compact chest/back harness rig
 * featuring metallic shoulder buckle clips and twin angled circular electric-cyan
 * glowing mag-lev repulsor thruster rings at the base.
 */
function buildEqHoverRig(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.y = -0.22;
  g.add(root);

  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#e9eef3',
    roughness: 0.32,
    metalness: 0.1,
    emissive: '#182028',
    emissiveIntensity: 0.08,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#262d37',
    roughness: 0.56,
    metalness: 0.26,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: '#bcc8d6',
    roughness: 0.22,
    metalness: 0.5,
    emissive: '#1e2835',
    emissiveIntensity: 0.18,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#7ef9ff',
    emissive: '#06d6f0',
    emissiveIntensity: 2.0,
    roughness: 0.14,
  });
  const cyanCoreMat = new THREE.MeshStandardMaterial({
    color: '#104954',
    emissive: '#0891b2',
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  // Main matte-charcoal structural back chassis
  const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.115), charcoalMat);
  backCore.position.set(0, 0.245, 0);
  root.add(backCore);

  // Sculpted matte-white upper armored Y-carapace panels
  const upperArmor = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.14, 0.088), whiteMat);
  upperArmor.position.set(0, 0.295, 0.032);
  root.add(upperArmor);

  const lowerArmor = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.11, 0.084), whiteMat);
  lowerArmor.position.set(0, 0.185, 0.036);
  root.add(lowerArmor);

  // Signature recessed dark-charcoal center V-core plate on front of white carapace
  const centerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.036, 0.125, 4), charcoalMat);
  centerCore.rotation.y = Math.PI / 4;
  centerCore.scale.set(1.15, 1, 0.45);
  centerCore.position.set(0, 0.305, 0.078);
  root.add(centerCore);

  // Small dark lower waist bridge & metallic silver shoulder buckle latches
  const lowerV = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.072, 0.092), charcoalMat);
  lowerV.position.set(0, 0.165, 0.044);
  root.add(lowerV);

  for (const sx of [-1, 1]) {
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.038), silverMat);
    buckle.position.set(sx * 0.095, 0.375, 0.015);
    buckle.rotation.x = 0.28;
    root.add(buckle);

    // Curved dark shoulder harness straps arching back to waist
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.095, 0.382, 0.015),
      new THREE.Vector3(sx * 0.112, 0.405, -0.085),
      new THREE.Vector3(sx * 0.125, 0.265, -0.145),
      new THREE.Vector3(sx * 0.115, 0.145, -0.11),
      new THREE.Vector3(sx * 0.095, 0.135, -0.01),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 24, 0.015, 8, false), charcoalMat);
    root.add(strap);
  }

  // Twin angled open hollow circular mag-lev grav-repulsor rings with vibrant cyan plasma glow
  for (const sx of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(sx * 0.125, 0.068, 0.072);
    pod.rotation.set(0.26, 0, sx * -0.18);
    root.add(pod);

    // Compact angled mount neck connecting lower white armor into the outer thruster rim
    const mountNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.078, 14), whiteMat);
    mountNeck.position.set(sx * -0.024, 0.048, -0.024);
    mountNeck.rotation.set(0.32, 0, sx * 0.34);
    pod.add(mountNeck);

    // Sleek open hollow brushed-steel outer mag-lev ring shroud
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 12, 28), silverMat);
    outerRing.rotation.x = Math.PI / 2;
    pod.add(outerRing);

    // Upper & lower intense glowing electric-cyan levitation emitter halos visible from all angles
    const upperGlow = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0105, 10, 26), cyanGlowMat);
    upperGlow.rotation.x = Math.PI / 2;
    upperGlow.position.set(0, 0.008, 0);
    pod.add(upperGlow);

    const lowerGlow = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 10, 26), cyanGlowMat);
    lowerGlow.rotation.x = Math.PI / 2;
    lowerGlow.position.set(0, -0.014, 0);
    pod.add(lowerGlow);

    // Subtle glowing translucent-feel cyan core emitter disc recessed inside the hollow ring
    const coreField = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.01, 20), cyanCoreMat);
    pod.add(coreField);
  }

  return finalizeGroundedGroup(g);
}

/**
 * Hazard Suit (`eq_hazmat`)
 * Neatly folded safety-yellow industrial hazmat protection suit bound with
 * matte-charcoal cinch straps & shoulder valve plugs, topped with its rounded
 * yellow hazmat helmet and glossy smoked-gold bubble visor.
 */
function buildEqHazmat(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.y = -0.32;
  g.add(root);

  const hazmatYellowMat = new THREE.MeshStandardMaterial({
    color: '#dfb52c',
    roughness: 0.62,
    metalness: 0.08,
    emissive: '#382a04',
    emissiveIntensity: 0.14,
  });
  const helmetYellowMat = new THREE.MeshStandardMaterial({
    color: '#e5bc2e',
    roughness: 0.36,
    metalness: 0.14,
    emissive: '#382a05',
    emissiveIntensity: 0.14,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#282f38',
    roughness: 0.58,
    metalness: 0.24,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: '#3f4854',
    roughness: 0.66,
    metalness: 0.2,
  });
  const goldVisorMat = new THREE.MeshStandardMaterial({
    color: '#6b5a28',
    roughness: 0.12,
    metalness: 0.54,
    emissive: '#2c220a',
    emissiveIntensity: 0.34,
  });

  // Lower & upper folded pillowy yellow hazmat suit fabric layers
  const lowerFold = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.078, 0.33), hazmatYellowMat);
  lowerFold.position.set(0, 0.044, 0.01);
  root.add(lowerFold);

  const upperFold = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.082, 0.305), hazmatYellowMat);
  upperFold.position.set(0, 0.118, 0);
  root.add(upperFold);

  // Soft rounded fabric edge rolls along the front & sides so it reads as folded cloth
  for (const sz of [-0.158, 0.168]) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.365, 14), hazmatYellowMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.084, sz);
    root.add(roll);
  }
  for (const sx of [-0.185, 0.185]) {
    const sideRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.31, 14), hazmatYellowMat);
    sideRoll.rotation.x = Math.PI / 2;
    sideRoll.position.set(sx, 0.084, 0.005);
    root.add(sideRoll);
  }

  // Dark crease seam between the two folded layers
  const foldSeam = new THREE.Mesh(new THREE.BoxGeometry(0.388, 0.012, 0.34), charcoalMat);
  foldSeam.position.set(0, 0.082, 0.008);
  root.add(foldSeam);

  // Crossing matte-charcoal retention webbing straps & buckle clasps
  const strapZ = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.168, 0.358), strapMat);
  strapZ.position.set(-0.04, 0.084, 0.008);
  root.add(strapZ);

  const strapX = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.032, 0.034), strapMat);
  strapX.position.set(0, 0.145, 0.02);
  root.add(strapX);

  const frontBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.024), charcoalMat);
  frontBuckle.position.set(-0.04, 0.095, 0.188);
  root.add(frontBuckle);

  // Twin black shoulder air-valve plugs resting on the upper suit shoulders
  for (const [vx, vz] of [
    [-0.125, -0.055],
    [0.125, 0.02],
  ]) {
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.028, 14), charcoalMat);
    valve.position.set(vx, 0.168, vz);
    root.add(valve);
  }

  // Heavy dark-charcoal neck-seal ring collar + rounded yellow hazmat helmet perched on top
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.02, 10, 24), charcoalMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.set(0.015, 0.172, -0.02);
  root.add(neckRing);

  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.118, 22, 18), helmetYellowMat);
  helmetShell.scale.set(0.98, 0.96, 1.04);
  helmetShell.position.set(0.015, 0.268, -0.022);
  root.add(helmetShell);

  // Glossy smoked-gold panoramic bubble visor facing forward-upward
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.106, 20, 16), goldVisorMat);
  visor.scale.set(0.92, 0.84, 0.72);
  visor.position.set(0.015, 0.262, 0.045);
  root.add(visor);

  // Dark rubber visor gasket seal wrapping the smoked-gold bubble
  const visorSeal = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.013, 10, 22), charcoalMat);
  visorSeal.position.set(0.015, 0.262, 0.056);
  visorSeal.rotation.x = -0.18;
  root.add(visorSeal);

  return finalizeGroundedGroup(g);
}

/**
 * Rad-Shield Filter (`eq_rad_filter`)
 * Heavy cylindrical Marathon radiation scrubber cartridge featuring a ribbed
 * amber-orange accordion bellows core, matte-black radiation-badged shoulder
 * housings, and a gleaming chamfered brushed-brass intake mesh bezel.
 */
function buildEqRadFilter(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Group();
  root.rotation.set(0, -0.58, 0);
  g.add(root);

  const blackMat = new THREE.MeshStandardMaterial({
    color: '#242a33',
    roughness: 0.48,
    metalness: 0.3,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: '#ea8c1c',
    roughness: 0.34,
    metalness: 0.16,
    emissive: '#542a04',
    emissiveIntensity: 0.28,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4b86a',
    roughness: 0.22,
    metalness: 0.52,
    emissive: '#332810',
    emissiveIntensity: 0.22,
  });
  const meshMat = new THREE.MeshStandardMaterial({
    color: '#191e26',
    roughness: 0.78,
    metalness: 0.22,
  });
  const trefoilMat = new THREE.MeshStandardMaterial({
    color: '#f5b82e',
    emissive: '#a16207',
    emissiveIntensity: 0.42,
    roughness: 0.34,
  });

  // Central amber-orange ribbed accordion filter core along X axis
  const amberCore = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.155, 24), amberMat);
  amberCore.rotation.z = Math.PI / 2;
  amberCore.position.set(0.01, 0.128, 0);
  root.add(amberCore);

  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(new THREE.TorusGeometry(0.117, 0.0105, 8, 26), amberMat);
    fin.rotation.y = Math.PI / 2;
    fin.position.set(0.01 + i * 0.021, 0.128, 0);
    root.add(fin);
  }

  // Front and rear matte-black heavy shoulder housings
  const frontShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.095, 26), blackMat);
  frontShoulder.rotation.z = Math.PI / 2;
  frontShoulder.position.set(-0.118, 0.128, 0);
  root.add(frontShoulder);

  const rearShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.092, 26), blackMat);
  rearShoulder.rotation.z = Math.PI / 2;
  rearShoulder.position.set(0.135, 0.128, 0);
  root.add(rearShoulder);

  // Rear dark stepped lock cap
  const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.116, 0.036, 24), blackMat);
  rearCap.rotation.z = Math.PI / 2;
  rearCap.position.set(0.194, 0.128, 0);
  root.add(rearCap);

  // Gleaming chamfered brushed-brass front intake bezel ring + recessed dark filter mesh face
  const brassCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.122, 0.036, 26), brassMat);
  brassCollar.rotation.z = Math.PI / 2;
  brassCollar.position.set(-0.18, 0.128, 0);
  root.add(brassCollar);

  const brassRim = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.012, 10, 26), brassMat);
  brassRim.rotation.y = Math.PI / 2;
  brassRim.position.set(-0.196, 0.128, 0);
  root.add(brassRim);

  const intakeFace = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.012, 22), meshMat);
  intakeFace.rotation.z = Math.PI / 2;
  intakeFace.position.set(-0.195, 0.128, 0);
  root.add(intakeFace);

  // Subtle cross-mesh grid ribs across the dark intake disc
  for (let k = -2; k <= 2; k++) {
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.005, 0.155), blackMat);
    barH.position.set(-0.201, 0.128 + k * 0.026, 0);
    root.add(barH);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.155, 0.005), blackMat);
    barV.position.set(-0.201, 0.128, k * 0.026);
    root.add(barV);
  }

  // Crisp amber radiation trefoil emblem badges on both matte-black shoulder housings
  for (const bx of [-0.118, 0.135]) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 10), trefoilMat);
    hub.position.set(bx, 0.251, 0);
    root.add(hub);
    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.007, 0.015), trefoilMat);
      blade.position.set(bx + Math.cos(ba) * 0.019, 0.251, Math.sin(ba) * 0.019);
      blade.rotation.y = -ba;
      root.add(blade);
    }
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

  // All 16 Plates, Sheets, Structural Beams & Nuclear Fuel Rods (Layers 0–8)
  part_deimos_plate: buildPartDeimosPlate,
  part_reinf_plate: buildPartReinfPlate,
  part_poly_conc: buildPartPolyConc,
  part_cuprite_foil: buildPartCupriteFoil,
  curr_scrip: buildCurrScrip,
  orb_hull_plate: buildOrbHullPlate,
  part_polymer: buildPartPolymer,
  part_clad_cet: buildPartCladCet,
  part_jjaro_mesh: buildPartJjaroMesh,
  part_deimos_rod: buildPartDeimosRod,
  part_trax_beam: buildPartTraxBeam,
  part_armor_beam: buildPartArmorBeam,
  part_em_rod: buildPartEmRod,
  nuc_iso_rod: buildNucIsoRod,
  nuc_breed_rod: buildNucBreedRod,
  nuc_anom_rod: buildNucAnomRod,

  // Batch 04 — Wires, Conduits, Seals & Motors (10 Models)
  part_plasma_fil: buildPartPlasmaFil,
  part_alt_wire: buildPartAltWire,
  part_cond_cable: buildPartCondCable,
  part_anom_wire: buildPartAnomWire,
  part_elastomer: buildPartElastomer,
  part_press_cond: buildPartPressCond,
  part_kin_rotor: buildPartKinRotor,
  part_stator: buildPartStator,
  part_servo_motor: buildPartServoMotor,
  part_turb_motor: buildPartTurbMotor,

  // Batch 05 — Structural Frames, Housings, Cooling & Industrial Powders (10 Models)
  part_struct_frame: buildPartStructFrame,
  part_heavy_frame: buildPartHeavyFrame,
  part_fused_frame: buildPartFusedFrame,
  part_cet_house: buildPartCetHouse,
  part_heat_sink: buildPartHeatSink,
  part_cryo_cool: buildPartCryoCool,
  part_press_cube: buildPartPressCube,
  part_silica: buildPartSilica,
  part_epoxy: buildPartEpoxy,
  part_cup_powder: buildPartCupPowder,

  // Batch 06 — Electronics, Circuits, Compute & Quantum Processors (10 Models)
  elec_logic_lim: buildElecLogicLim,
  elec_oscillator: buildElecOscillator,
  elec_fractal: buildElecFractal,
  elec_synapse: buildElecSynapse,
  elec_compute: buildElecCompute,
  elec_relay: buildElecRelay,
  elec_paradox: buildElecParadox,
  elec_fluctuator: buildElecFluctuator,
  elec_super_res: buildElecSuperRes,
  elec_nq_core: buildElecNqCore,

  // Batch 07 — Packaged Pressure Canisters & Gas Cylinders (10 Models)
  pkg_canister: buildPkgCanister,
  pkg_coolant: buildPkgCoolant,
  pkg_crude: buildPkgCrude,
  pkg_sludge: buildPkgSludge,
  pkg_fuel: buildPkgFuel,
  pkg_biofuel: buildPkgBiofuel,
  pkg_hyperfuel: buildPkgHyperfuel,
  pkg_cet_slurry: buildPkgCetSlurry,
  pkg_gas_cyl: buildPkgGasCyl,
  pkg_acid: buildPkgAcid,

  // Batch 08 — Packaged Gases, MIDA Ordnance & Cetinite Scrap (10 Models)
  pkg_cryo_n2: buildPkgCryoN2,
  pkg_nitric: buildPkgNitric,
  pkg_rocket_fuel: buildPkgRocketFuel,
  pkg_ion_fuel: buildPkgIonFuel,
  ord_vol_comp: buildOrdVolComp,
  ord_breach_chg: buildOrdBreachChg,
  ord_emp_chg: buildOrdEmpChg,
  ord_propellant: buildOrdPropellant,
  ord_cluster: buildOrdCluster,
  part_cet_scrap: buildPartCetScrap,

  // Batch 09 — Nuclear Cells, Waste, Overclock Core & Crystals (10 Models)
  nuc_iso_cell: buildNucIsoCell,
  nuc_iso_waste: buildNucIsoWaste,
  nuc_fertile: buildNucFertile,
  nuc_breed_pel: buildNucBreedPel,
  nuc_breed_cell: buildNucBreedCell,
  nuc_breed_waste: buildNucBreedWaste,
  nuc_anom_iso: buildNucAnomIso,
  core_overclock: buildCoreOverclock,
  part_opt_crys: buildPartOptCrys,
  part_diamond: buildPartDiamond,

  // Batch 10 — Compiler Relics, Quantum Crystals & Orbital Payloads P2–P3 (10 Models)
  part_stab_anom: buildPartStabAnom,
  art_compiler: buildArtCompiler,
  art_res_loop: buildArtResLoop,
  part_chrono: buildPartChrono,
  part_dark_crys: buildPartDarkCrys,
  part_sing_cell: buildPartSingCell,
  orb_exo_rig: buildOrbExoRig,
  orb_wire_loom: buildOrbWireLoom,
  orb_drive_eng: buildOrbDriveEng,
  orb_pred_ctrl: buildOrbPredCtrl,

  // Batch 11 — Phase 4–5 Endgame Orbital Payloads & Munitions (10 Models)
  orb_dir_ai: buildOrbDirAi,
  orb_mag_gen: buildOrbMagGen,
  orb_thruster: buildOrbThruster,
  orb_neutron: buildOrbNeutron,
  orb_bio_sculp: buildOrbBioSculp,
  orb_comp_srv: buildOrbCompSrv,
  orb_slip_drv: buildOrbSlipDrv,
  ammo_kin_spike: buildAmmoKinSpike,
  ammo_pulse: buildAmmoPulse,
  ammo_smart: buildAmmoSmart,

  // Batch 12 — Handheld Runner Tools & Weapons (8 Models)
  eq_drop_drill: buildEqDropDrill,
  eq_kin_cutter: buildEqKinCutter,
  eq_patch_kit: buildEqPatchKit,
  eq_scanner: buildEqScanner,
  eq_arc_baton: buildEqArcBaton,
  eq_spike_gun: buildEqSpikeGun,
  eq_zipline: buildEqZipline,
  eq_pulse_rifle: buildEqPulseRifle,

  // Batch 13 — Runner Mobility Rigs, Masks & Hazmat Gear (Final 8 Models → 141/141)
  eq_striders: buildEqStriders,
  eq_gliderig: buildEqGliderig,
  eq_thruster: buildEqThruster,
  eq_gasmask: buildEqGasmask,
  eq_bio_filter: buildEqBioFilter,
  eq_hover_rig: buildEqHoverRig,
  eq_hazmat: buildEqHazmat,
  eq_rad_filter: buildEqRadFilter,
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
  const platesRodsSet = new Set<ItemId>([
    'part_deimos_plate',
    'part_reinf_plate',
    'part_poly_conc',
    'part_cuprite_foil',
    'curr_scrip',
    'orb_hull_plate',
    'part_polymer',
    'part_clad_cet',
    'part_jjaro_mesh',
    'part_deimos_rod',
    'part_trax_beam',
    'part_armor_beam',
    'part_em_rod',
    'nuc_iso_rod',
    'nuc_breed_rod',
    'nuc_anom_rod',
  ]);
  const batch04Set = new Set<ItemId>([
    'part_plasma_fil',
    'part_alt_wire',
    'part_cond_cable',
    'part_anom_wire',
    'part_elastomer',
    'part_press_cond',
    'part_kin_rotor',
    'part_stator',
    'part_servo_motor',
    'part_turb_motor',
  ]);
  const batch05Set = new Set<ItemId>([
    'part_struct_frame',
    'part_heavy_frame',
    'part_fused_frame',
    'part_cet_house',
    'part_heat_sink',
    'part_cryo_cool',
    'part_press_cube',
    'part_silica',
    'part_epoxy',
    'part_cup_powder',
  ]);
  const batch06Set = new Set<ItemId>([
    'elec_logic_lim',
    'elec_oscillator',
    'elec_fractal',
    'elec_synapse',
    'elec_compute',
    'elec_relay',
    'elec_paradox',
    'elec_fluctuator',
    'elec_super_res',
    'elec_nq_core',
  ]);
  const batch07Set = new Set<ItemId>([
    'pkg_canister',
    'pkg_coolant',
    'pkg_crude',
    'pkg_sludge',
    'pkg_fuel',
    'pkg_biofuel',
    'pkg_hyperfuel',
    'pkg_cet_slurry',
    'pkg_gas_cyl',
    'pkg_acid',
  ]);
  const batch08Set = new Set<ItemId>([
    'pkg_cryo_n2',
    'pkg_nitric',
    'pkg_rocket_fuel',
    'pkg_ion_fuel',
    'ord_vol_comp',
    'ord_breach_chg',
    'ord_emp_chg',
    'ord_propellant',
    'ord_cluster',
    'part_cet_scrap',
  ]);
  const batch09Set = new Set<ItemId>([
    'nuc_iso_cell',
    'nuc_iso_waste',
    'nuc_fertile',
    'nuc_breed_pel',
    'nuc_breed_cell',
    'nuc_breed_waste',
    'nuc_anom_iso',
    'core_overclock',
    'part_opt_crys',
    'part_diamond',
  ]);
  const batch10Set = new Set<ItemId>([
    'part_stab_anom',
    'art_compiler',
    'art_res_loop',
    'part_chrono',
    'part_dark_crys',
    'part_sing_cell',
    'orb_exo_rig',
    'orb_wire_loom',
    'orb_drive_eng',
    'orb_pred_ctrl',
  ]);
  const batch11Set = new Set<ItemId>([
    'orb_dir_ai',
    'orb_mag_gen',
    'orb_thruster',
    'orb_neutron',
    'orb_bio_sculp',
    'orb_comp_srv',
    'orb_slip_drv',
    'ammo_kin_spike',
    'ammo_pulse',
    'ammo_smart',
  ]);
  const batch12Set = new Set<ItemId>([
    'eq_drop_drill',
    'eq_kin_cutter',
    'eq_patch_kit',
    'eq_scanner',
    'eq_arc_baton',
    'eq_spike_gun',
    'eq_zipline',
    'eq_pulse_rifle',
  ]);
  const batch13Set = new Set<ItemId>([
    'eq_striders',
    'eq_gliderig',
    'eq_thruster',
    'eq_gasmask',
    'eq_bio_filter',
    'eq_hover_rig',
    'eq_hazmat',
    'eq_rad_filter',
  ]);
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
          : filter === 'plates_rods'
            ? allIds.filter((id) => platesRodsSet.has(id))
            : filter === 'batch04'
              ? allIds.filter((id) => batch04Set.has(id))
              : filter === 'batch05'
                ? allIds.filter((id) => batch05Set.has(id))
                : filter === 'batch06'
                  ? allIds.filter((id) => batch06Set.has(id))
                  : filter === 'batch07'
                    ? allIds.filter((id) => batch07Set.has(id))
                    : filter === 'batch08'
                      ? allIds.filter((id) => batch08Set.has(id))
                      : filter === 'batch09'
                        ? allIds.filter((id) => batch09Set.has(id))
                        : filter === 'batch10'
                          ? allIds.filter((id) => batch10Set.has(id))
                          : filter === 'batch11'
                            ? allIds.filter((id) => batch11Set.has(id))
                            : filter === 'batch12'
                              ? allIds.filter((id) => batch12Set.has(id))
                              : filter === 'batch13'
                                ? allIds.filter((id) => batch13Set.has(id))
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

  const cols = ids.length === 8 ? 4 : Math.min(5, Math.max(1, ids.length));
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
    const iconBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    el.innerHTML = `<img src="${iconBase}icons/${id}.png" style="width:22px;height:22px;object-fit:contain;" /><span>${id}</span>`;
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

// ---------------------------------------------------------------------------
// WORLD RESOURCE NODE CENTRAL OUTCROP BUILDERS (Hero Scale Protruding Core)
// ---------------------------------------------------------------------------

export interface ResourceNodeOutcropResult {
  group: THREE.Group;
  /** Primary gleaming mineral material used for nuggets peeking through the radial slab cracks */
  seamMat: THREE.MeshStandardMaterial;
  /** Secondary accent mineral material for crack variety (e.g. verdigris on copper, rust on iron) */
  accentMat: THREE.MeshStandardMaterial;
}

/**
 * Builds the unique, hero-scale central mineral outcrop that erupts straight out of the
 * fractured stone slab pit of a raw solid resource node, faithfully matching the unique
 * 3D visual identity of each raw ore in `itemMeshes.ts`.
 */
export function createResourceNodeCenterOutcrop(
  itemId: ItemId,
  seed: number,
  fallbackColor = '#9aa6b5'
): ResourceNodeOutcropResult {
  const g = new THREE.Group();
  const rand = mulberry32((seed ^ 0x5bf03635) >>> 0);
  const sBase = Math.abs(seed % 900) + 100;

  let seamMat: THREE.MeshStandardMaterial;
  let accentMat: THREE.MeshStandardMaterial;

  if (itemId === 'ore_ferrite') {
    // Iron-slate & rust-oxide upright core pierced by bold steel-blue metallic magnetite prisms
    const hostMat = new THREE.MeshStandardMaterial({
      color: '#48515e',
      roughness: 0.85,
      metalness: 0.22,
      flatShading: true,
    });
    const rustMat = new THREE.MeshStandardMaterial({
      color: '#7d4a2d',
      roughness: 0.88,
      metalness: 0.16,
      flatShading: true,
    });
    const magnetiteMat = new THREE.MeshStandardMaterial({
      color: '#9db4d1',
      roughness: 0.24,
      metalness: 0.72,
      emissive: '#1e2c40',
      emissiveIntensity: 0.24,
      flatShading: true,
    });
    seamMat = magnetiteMat;
    accentMat = rustMat;

    // Rugged central upright iron-slate column + flanking oxidized shoulders
    const core = new THREE.Mesh(
      createRockGeo({ radius: 0.34, detail: 1, seed: sBase + 1, sx: 1.12, sy: 1.55, sz: 1.05, crag: 0.34 }),
      hostMat
    );
    core.position.set(0, 0.32, 0);
    g.add(core);

    const shoulders: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rust?: boolean }> = [
      { p: [-0.26, 0.18, 0.16], r: 0.24, s: [1.15, 0.95, 0.96], rust: true },
      { p: [0.24, 0.24, -0.18], r: 0.25, s: [1.05, 1.15, 0.95] },
      { p: [0.16, 0.14, 0.25], r: 0.2, s: [1.1, 0.78, 1.0], rust: true },
      { p: [-0.18, 0.16, -0.22], r: 0.21, s: [1.0, 0.88, 1.05] },
    ];
    shoulders.forEach((sh, idx) => {
      const m = new THREE.Mesh(
        createRockGeo({ radius: sh.r, detail: 1, seed: sBase + 10 + idx, sx: sh.s[0], sy: sh.s[1], sz: sh.s[2], crag: 0.32 }),
        sh.rust ? rustMat : hostMat
      );
      m.position.set(...sh.p);
      g.add(m);
    });

    // 7 bold sharp steel-blue magnetite crystal blades bursting up & outward
    const blades: Array<{ rb: number; h: number; p: [number, number, number]; r: [number, number, number] }> = [
      { rb: 0.145, h: 0.82, p: [0.04, 0.28, -0.02], r: [-0.14, 0.35, -0.18] },
      { rb: 0.125, h: 0.68, p: [-0.14, 0.24, -0.04], r: [0.18, -0.45, 0.32] },
      { rb: 0.118, h: 0.6, p: [0.02, 0.2, 0.14], r: [0.44, 0.25, -0.14] },
      { rb: 0.105, h: 0.52, p: [0.22, 0.16, 0.08], r: [0.28, -0.25, -0.52] },
      { rb: 0.098, h: 0.48, p: [-0.24, 0.14, 0.06], r: [0.36, 0.65, 0.54] },
      { rb: 0.095, h: 0.54, p: [0.08, 0.2, -0.2], r: [-0.42, 0.15, -0.22] },
      { rb: 0.085, h: 0.44, p: [-0.12, 0.18, -0.18], r: [-0.38, -0.6, 0.38] },
    ];
    for (const b of blades) {
      const m = new THREE.Mesh(
        createCrystalSpireGeo({ radiusBottom: b.rb, radiusTop: b.rb * 0.8, height: b.h, sides: 4, tipRatio: 0.24 }),
        magnetiteMat
      );
      m.position.set(...b.p);
      m.rotation.set(...b.r);
      g.add(m);
    }
  } else if (itemId === 'ore_cuprite') {
    // Oxidized rust-shale outcrop shot through with gleaming metallic copper veins & turquoise verdigris pockets
    const shaleMat = new THREE.MeshStandardMaterial({
      color: '#6e3424',
      roughness: 0.86,
      metalness: 0.14,
      flatShading: true,
    });
    const darkOxideMat = new THREE.MeshStandardMaterial({
      color: '#4a2118',
      roughness: 0.9,
      metalness: 0.12,
      flatShading: true,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#f58d4e',
      roughness: 0.22,
      metalness: 0.72,
      emissive: '#75310d',
      emissiveIntensity: 0.28,
      flatShading: true,
    });
    const verdigrisMat = new THREE.MeshStandardMaterial({
      color: '#20d6b8',
      roughness: 0.45,
      metalness: 0.12,
      emissive: '#0a5e50',
      emissiveIntensity: 0.24,
      flatShading: true,
    });
    seamMat = copperMat;
    accentMat = verdigrisMat;

    const core = new THREE.Mesh(
      createRockGeo({ radius: 0.36, detail: 1, seed: sBase + 21, sx: 1.12, sy: 1.52, sz: 1.04, crag: 0.36 }),
      shaleMat
    );
    core.position.set(0, 0.32, 0);
    g.add(core);

    const ridgeA = new THREE.Mesh(
      createRockGeo({ radius: 0.26, detail: 1, seed: sBase + 22, sx: 1.08, sy: 1.35, sz: 0.96, crag: 0.32 }),
      darkOxideMat
    );
    ridgeA.position.set(0.22, 0.26, -0.14);
    g.add(ridgeA);

    const ridgeB = new THREE.Mesh(
      createRockGeo({ radius: 0.24, detail: 1, seed: sBase + 23, sx: 1.15, sy: 0.98, sz: 1.0, crag: 0.3 }),
      shaleMat
    );
    ridgeB.position.set(-0.24, 0.18, 0.15);
    g.add(ridgeB);

    // Bold protruding hammered-copper mineral veins & spires
    const veins: Array<{ p: [number, number, number]; s: [number, number, number]; r: [number, number, number]; seed: number }> = [
      { p: [0.06, 0.68, 0.04], s: [0.34, 0.24, 0.2], r: [0.18, 0.6, -0.32], seed: sBase + 31 },
      { p: [-0.14, 0.54, 0.16], s: [0.3, 0.2, 0.18], r: [-0.22, -0.4, 0.38], seed: sBase + 32 },
      { p: [-0.28, 0.36, -0.04], s: [0.26, 0.18, 0.18], r: [0.3, 0.2, 0.25], seed: sBase + 33 },
      { p: [0.3, 0.42, -0.06], s: [0.28, 0.2, 0.19], r: [-0.35, 0.8, 0.15], seed: sBase + 34 },
      { p: [0.0, 0.78, -0.1], s: [0.26, 0.26, 0.18], r: [0.1, -0.5, -0.2], seed: sBase + 35 },
      { p: [0.16, 0.34, 0.28], s: [0.24, 0.17, 0.17], r: [0.35, 0.2, -0.3], seed: sBase + 36 },
      { p: [-0.08, 0.48, -0.24], s: [0.24, 0.2, 0.16], r: [-0.3, -0.7, 0.24], seed: sBase + 37 },
    ];
    for (const v of veins) {
      const m = new THREE.Mesh(
        createRockGeo({ radius: 0.65, detail: 0, seed: v.seed, crag: 0.26, flattenBottom: false }),
        copperMat
      );
      m.position.set(...v.p);
      m.scale.set(...v.s);
      m.rotation.set(...v.r);
      g.add(m);
    }

    // Vibrant turquoise-verdigris malachite oxidation pockets tucked around the copper ribs
    const flecks: Array<[number, number, number, number]> = [
      [-0.04, 0.72, 0.08, 0.11],
      [0.24, 0.54, 0.16, 0.1],
      [-0.28, 0.42, 0.16, 0.095],
      [0.06, 0.36, 0.34, 0.095],
      [-0.14, 0.6, -0.18, 0.09],
      [0.34, 0.28, 0.08, 0.088],
      [-0.32, 0.24, -0.14, 0.09],
      [0.14, 0.66, -0.18, 0.085],
    ];
    flecks.forEach(([x, y, z, r], idx) => {
      const f = new THREE.Mesh(
        createRockGeo({ radius: r, detail: 0, seed: sBase + 50 + idx, crag: 0.28, flattenBottom: false }),
        verdigrisMat
      );
      f.position.set(x, y, z);
      g.add(f);
    });
  } else if (itemId === 'ore_regolith') {
    // Chalky pale limestone / lunar aggregate tiered monolith stack & crushed angular rubble
    const mats = [
      new THREE.MeshStandardMaterial({ color: '#d4cfc2', roughness: 0.92, metalness: 0.03, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#bbb4a6', roughness: 0.94, metalness: 0.03, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: '#a39c8e', roughness: 0.95, metalness: 0.02, flatShading: true }),
    ];
    seamMat = mats[0];
    accentMat = mats[1];

    const stones: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rot: [number, number, number]; mat: number }> = [
      { p: [0.02, 0.42, -0.04], r: 0.32, s: [1.1, 1.48, 0.98], rot: [0.12, 0.35, -0.1], mat: 0 },
      { p: [-0.22, 0.28, 0.14], r: 0.26, s: [1.08, 1.12, 0.95], rot: [-0.16, 1.1, 0.18], mat: 1 },
      { p: [0.24, 0.26, 0.12], r: 0.25, s: [1.12, 1.05, 0.96], rot: [0.22, -0.5, 0.12], mat: 2 },
      { p: [-0.04, 0.68, -0.02], r: 0.22, s: [1.02, 1.18, 0.9], rot: [-0.2, 0.7, 0.2], mat: 0 },
      { p: [0.16, 0.52, -0.18], r: 0.21, s: [1.06, 1.15, 0.92], rot: [0.18, -0.9, -0.18], mat: 1 },
      { p: [-0.34, 0.16, -0.08], r: 0.2, s: [1.15, 0.78, 0.94], rot: [0.1, 0.8, -0.2], mat: 0 },
      { p: [0.34, 0.15, -0.1], r: 0.19, s: [1.05, 0.75, 1.1], rot: [-0.2, -0.9, 0.15], mat: 1 },
      { p: [-0.14, 0.14, 0.34], r: 0.18, s: [1.2, 0.72, 0.9], rot: [0.25, 0.3, 0.1], mat: 0 },
      { p: [0.12, 0.14, 0.34], r: 0.17, s: [1.05, 0.7, 1.05], rot: [-0.1, 1.4, -0.2], mat: 2 },
      { p: [-0.12, 0.22, -0.3], r: 0.2, s: [1.15, 0.88, 0.92], rot: [-0.2, 0.5, -0.1], mat: 1 },
    ];
    stones.forEach((st, idx) => {
      const m = new THREE.Mesh(
        createRockGeo({ radius: st.r, detail: 0, seed: sBase + 60 + idx, sx: st.s[0], sy: st.s[1], sz: st.s[2], crag: 0.24 }),
        mats[st.mat]
      );
      m.position.set(...st.p);
      m.rotation.set(...st.rot);
      g.add(m);
    });
  } else if (itemId === 'ore_carbonite') {
    // Glossy jet-black anthracite coal / obsidian stepped cleavage monolith catching sharp highlights
    const anthraciteMat = new THREE.MeshStandardMaterial({
      color: '#252d38',
      roughness: 0.18,
      metalness: 0.4,
      emissive: '#0c1016',
      emissiveIntensity: 0.25,
      flatShading: true,
    });
    const gleamingFacetMat = new THREE.MeshStandardMaterial({
      color: '#3f4c5e',
      roughness: 0.14,
      metalness: 0.5,
      emissive: '#131924',
      emissiveIntensity: 0.24,
      flatShading: true,
    });
    const deepCoalMat = new THREE.MeshStandardMaterial({
      color: '#141820',
      roughness: 0.38,
      metalness: 0.22,
      flatShading: true,
    });
    seamMat = gleamingFacetMat;
    accentMat = deepCoalMat;

    const core = new THREE.Mesh(
      createRockGeo({ radius: 0.34, detail: 1, seed: sBase + 80, sx: 1.15, sy: 1.38, sz: 1.05, crag: 0.3 }),
      deepCoalMat
    );
    core.position.set(0, 0.28, 0);
    g.add(core);

    const facets: Array<{ p: [number, number, number]; s: [number, number, number]; r: [number, number, number]; sheen: number }> = [
      { p: [0.02, 0.64, -0.04], s: [0.34, 0.62, 0.3], r: [-0.14, 0.38, -0.16], sheen: 1 },
      { p: [-0.18, 0.48, 0.1], s: [0.32, 0.48, 0.28], r: [0.26, 0.52, -0.22], sheen: 1 },
      { p: [0.22, 0.5, -0.12], s: [0.3, 0.52, 0.28], r: [-0.22, -0.35, 0.32], sheen: 0 },
      { p: [0.1, 0.3, 0.26], s: [0.32, 0.34, 0.26], r: [0.42, 0.15, -0.18], sheen: 0 },
      { p: [-0.28, 0.26, -0.16], s: [0.28, 0.32, 0.28], r: [-0.32, 0.65, 0.25], sheen: 0 },
      { p: [0.3, 0.24, 0.14], s: [0.26, 0.28, 0.24], r: [0.2, -0.5, -0.32], sheen: 1 },
      { p: [-0.08, 0.72, -0.14], s: [0.26, 0.44, 0.24], r: [0.14, 0.9, 0.18], sheen: 1 },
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
  } else if (itemId === 'ore_aurelite') {
    // Dark charcoal-basalt pillar richly encrusted with chunky gleaming 24k gold nuggets & veins
    const basaltMat = new THREE.MeshStandardMaterial({
      color: '#2c313b',
      roughness: 0.88,
      metalness: 0.1,
      flatShading: true,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ffd54a',
      roughness: 0.18,
      metalness: 0.76,
      emissive: '#9c6800',
      emissiveIntensity: 0.36,
      flatShading: true,
    });
    seamMat = goldMat;
    accentMat = basaltMat;

    const host = new THREE.Mesh(
      createRockGeo({ radius: 0.36, detail: 1, seed: sBase + 101, sx: 1.12, sy: 1.5, sz: 1.04, crag: 0.34 }),
      basaltMat
    );
    host.position.set(0, 0.32, 0);
    g.add(host);

    const ridge = new THREE.Mesh(
      createRockGeo({ radius: 0.26, detail: 1, seed: sBase + 102, sx: 1.08, sy: 1.28, sz: 0.95, crag: 0.3 }),
      basaltMat
    );
    ridge.position.set(0.2, 0.28, -0.14);
    g.add(ridge);

    const flank = new THREE.Mesh(
      createRockGeo({ radius: 0.23, detail: 1, seed: sBase + 103, sx: 1.14, sy: 0.92, sz: 0.98, crag: 0.3 }),
      basaltMat
    );
    flank.position.set(-0.24, 0.18, 0.16);
    g.add(flank);

    // 12 chunky 24k gold nuggets & crystalline gold veins bursting from the dark basalt
    const nuggets: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rot: [number, number, number] }> = [
      { p: [0.06, 0.78, -0.02], r: 0.16, s: [1.25, 1.05, 1.0], rot: [0.2, 0.5, -0.2] },
      { p: [-0.16, 0.62, 0.12], r: 0.145, s: [1.25, 0.88, 1.0], rot: [-0.3, 0.8, 0.3] },
      { p: [0.28, 0.54, 0.1], r: 0.135, s: [1.2, 0.92, 0.95], rot: [0.4, -0.4, 0.2] },
      { p: [-0.04, 0.48, 0.32], r: 0.13, s: [1.25, 0.82, 0.9], rot: [0.2, 0.2, -0.4] },
      { p: [-0.34, 0.34, -0.06], r: 0.125, s: [1.15, 0.9, 1.1], rot: [-0.2, 1.1, 0.1] },
      { p: [0.2, 0.42, -0.3], r: 0.125, s: [1.3, 0.8, 0.95], rot: [0.3, -0.9, -0.2] },
      { p: [-0.14, 0.56, -0.22], r: 0.12, s: [1.15, 0.88, 1.05], rot: [-0.1, 0.4, 0.4] },
      { p: [0.36, 0.3, -0.12], r: 0.115, s: [1.05, 0.9, 0.95], rot: [0.1, -0.3, -0.3] },
      { p: [-0.26, 0.26, 0.26], r: 0.11, s: [1.2, 0.8, 0.9], rot: [0.4, 0.6, 0.2] },
      { p: [0.18, 0.28, 0.3], r: 0.11, s: [1.15, 0.84, 0.95], rot: [-0.2, -0.5, 0.3] },
      { p: [-0.02, 0.72, -0.2], r: 0.115, s: [1.2, 0.9, 0.9], rot: [0.25, 0.7, -0.15] },
      { p: [-0.28, 0.46, -0.14], r: 0.105, s: [1.1, 0.85, 1.0], rot: [-0.3, -0.2, 0.25] },
    ];
    nuggets.forEach((n, idx) => {
      const m = new THREE.Mesh(
        createRockGeo({ radius: n.r, detail: 0, seed: sBase + 120 + idx, sx: n.s[0], sy: n.s[1], sz: n.s[2], crag: 0.26, flattenBottom: false }),
        goldMat
      );
      m.position.set(...n.p);
      m.rotation.set(...n.rot);
      g.add(m);
    });
  } else if (itemId === 'ore_quartz') {
    // Granite collar erupting into a cathedral crown of tall hexagonal translucent rose-pink quartz spires
    const graniteMat = new THREE.MeshStandardMaterial({
      color: '#6b7178',
      roughness: 0.9,
      metalness: 0.06,
      flatShading: true,
    });
    const pinkCrystalMat = new THREE.MeshStandardMaterial({
      color: '#f5a6d6',
      roughness: 0.12,
      metalness: 0.1,
      emissive: '#d6479e',
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });
    const deepCrystalMat = new THREE.MeshStandardMaterial({
      color: '#db74b4',
      roughness: 0.16,
      metalness: 0.12,
      emissive: '#b83286',
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.92,
      flatShading: true,
    });
    seamMat = pinkCrystalMat;
    accentMat = deepCrystalMat;

    const baseRock = new THREE.Mesh(
      createRockGeo({ radius: 0.38, detail: 1, seed: sBase + 150, sx: 1.24, sy: 0.62, sz: 1.1, crag: 0.3 }),
      graniteMat
    );
    baseRock.position.set(0, 0.12, 0);
    g.add(baseRock);

    const spires: Array<{ rb: number; h: number; p: [number, number, number]; r: [number, number, number]; deep?: boolean }> = [
      { rb: 0.155, h: 1.18, p: [0.02, 0.1, -0.02], r: [0.06, 0.2, -0.08] },
      { rb: 0.13, h: 0.96, p: [-0.14, 0.09, 0.02], r: [0.12, 0.5, 0.36], deep: true },
      { rb: 0.125, h: 0.84, p: [0.18, 0.09, 0.04], r: [0.14, -0.4, -0.42] },
      { rb: 0.115, h: 0.78, p: [-0.1, 0.08, -0.16], r: [-0.32, 0.8, 0.22] },
      { rb: 0.11, h: 0.72, p: [0.16, 0.08, -0.14], r: [-0.36, -0.7, -0.26], deep: true },
      { rb: 0.105, h: 0.6, p: [-0.2, 0.06, 0.18], r: [0.46, 0.3, 0.42], deep: true },
      { rb: 0.1, h: 0.58, p: [0.14, 0.06, 0.2], r: [0.48, -0.2, -0.32] },
      { rb: 0.09, h: 0.52, p: [-0.02, 0.06, 0.24], r: [0.56, 0.1, 0.04] },
      { rb: 0.09, h: 0.5, p: [0.24, 0.05, -0.02], r: [0.06, -0.9, -0.58], deep: true },
    ];
    for (const sp of spires) {
      const m = new THREE.Mesh(
        createCrystalSpireGeo({ radiusBottom: sp.rb, radiusTop: sp.rb * 0.86, height: sp.h, sides: 6, tipRatio: 0.26 }),
        sp.deep ? deepCrystalMat : pinkCrystalMat
      );
      m.position.set(...sp.p);
      m.rotation.set(...sp.r);
      g.add(m);
    }
  } else if (itemId === 'ore_brimstone') {
    // Charred volcanic rock erupting with vivid canary-yellow waxy orthorhombic sulfur crystal clusters
    const volcanicMat = new THREE.MeshStandardMaterial({
      color: '#2b2f36',
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true,
    });
    const sulfurBrightMat = new THREE.MeshStandardMaterial({
      color: '#f5e633',
      roughness: 0.24,
      metalness: 0.05,
      emissive: '#c4a800',
      emissiveIntensity: 0.3,
      flatShading: true,
    });
    const sulfurDeepMat = new THREE.MeshStandardMaterial({
      color: '#d9be14',
      roughness: 0.28,
      metalness: 0.05,
      emissive: '#998200',
      emissiveIntensity: 0.22,
      flatShading: true,
    });
    seamMat = sulfurBrightMat;
    accentMat = sulfurDeepMat;

    const baseRock = new THREE.Mesh(
      createRockGeo({ radius: 0.38, detail: 1, seed: sBase + 170, sx: 1.2, sy: 0.72, sz: 1.05, crag: 0.28 }),
      volcanicMat
    );
    baseRock.position.set(0, 0.16, 0);
    g.add(baseRock);

    const chunks: Array<{ p: [number, number, number]; rb: number; h: number; r: [number, number, number]; deep?: boolean }> = [
      { p: [0.02, 0.14, -0.02], rb: 0.22, h: 0.92, r: [0.1, 0.3, -0.12] },
      { p: [-0.2, 0.12, 0.06], rb: 0.18, h: 0.74, r: [0.22, 0.9, 0.34], deep: true },
      { p: [0.24, 0.12, 0.08], rb: 0.175, h: 0.68, r: [0.28, -0.6, -0.38] },
      { p: [-0.04, 0.12, 0.22], rb: 0.165, h: 0.62, r: [0.42, 0.2, 0.12] },
      { p: [-0.28, 0.1, -0.12], rb: 0.155, h: 0.56, r: [-0.24, 1.2, 0.45], deep: true },
      { p: [0.16, 0.12, -0.2], rb: 0.16, h: 0.64, r: [-0.32, -0.4, -0.22], deep: true },
      { p: [0.32, 0.08, -0.08], rb: 0.135, h: 0.48, r: [-0.15, -1.1, -0.52] },
      { p: [-0.16, 0.08, 0.28], rb: 0.135, h: 0.46, r: [0.55, 0.5, 0.32], deep: true },
      { p: [0.1, 0.08, 0.3], rb: 0.13, h: 0.44, r: [0.52, -0.3, -0.26] },
    ];
    for (const c of chunks) {
      const m = new THREE.Mesh(
        createCrystalSpireGeo({ radiusBottom: c.rb, radiusTop: c.rb * 0.9, height: c.h, sides: 5, tipRatio: 0.32 }),
        c.deep ? sulfurDeepMat : sulfurBrightMat
      );
      m.position.set(...c.p);
      m.rotation.set(...c.r);
      g.add(m);
    }
  } else if (itemId === 'ore_cetinite') {
    // Craggy rust-terracotta laterite bauxite outcrop densely peppered with gleaming silver-aluminum nodules
    const lateriteMat = new THREE.MeshStandardMaterial({
      color: '#c95124',
      roughness: 0.86,
      metalness: 0.05,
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
      metalness: 0.72,
      emissive: '#4d5d70',
      emissiveIntensity: 0.3,
      flatShading: true,
    });
    seamMat = silverMat;
    accentMat = lateriteMat;

    const core = new THREE.Mesh(
      createRockGeo({ radius: 0.36, detail: 1, seed: sBase + 201, sx: 1.15, sy: 1.48, sz: 1.05, crag: 0.36 }),
      lateriteMat
    );
    core.position.set(0, 0.32, 0);
    g.add(core);

    const shoulder = new THREE.Mesh(
      createRockGeo({ radius: 0.27, detail: 1, seed: sBase + 202, sx: 1.12, sy: 1.15, sz: 0.96, crag: 0.34 }),
      deepClayMat
    );
    shoulder.position.set(-0.22, 0.24, 0.16);
    g.add(shoulder);

    const rearRidge = new THREE.Mesh(
      createRockGeo({ radius: 0.25, detail: 1, seed: sBase + 203, sx: 1.05, sy: 1.24, sz: 0.96, crag: 0.32 }),
      lateriteMat
    );
    rearRidge.position.set(0.22, 0.28, -0.14);
    g.add(rearRidge);

    const flecks: Array<[number, number, number, number]> = [
      [0.06, 0.78, -0.04, 0.1],
      [-0.16, 0.64, 0.12, 0.095],
      [0.24, 0.62, -0.1, 0.095],
      [-0.02, 0.56, 0.28, 0.09],
      [0.34, 0.44, 0.14, 0.09],
      [-0.32, 0.42, 0.08, 0.09],
      [0.16, 0.4, 0.34, 0.088],
      [-0.24, 0.34, 0.3, 0.085],
      [0.06, 0.64, -0.28, 0.09],
      [-0.2, 0.52, -0.24, 0.085],
      [0.38, 0.3, -0.08, 0.08],
      [-0.38, 0.26, -0.12, 0.085],
      [0.24, 0.3, -0.3, 0.08],
      [-0.06, 0.28, 0.38, 0.08],
      [0.18, 0.72, 0.12, 0.085],
      [-0.08, 0.74, -0.14, 0.08],
    ];
    flecks.forEach(([x, y, z, r], idx) => {
      const f = new THREE.Mesh(
        createRockGeo({ radius: r, detail: 0, seed: sBase + 230 + idx, sx: 1.25, sy: 0.8, sz: 1.0, crag: 0.24, flattenBottom: false }),
        silverMat
      );
      f.position.set(x, y, z);
      f.rotation.set(idx * 0.7, idx * 1.1, idx * 0.4);
      g.add(f);
    });
  } else if (itemId === 'ore_isotope') {
    // Pitch-black fractured uraninite monolith plates split open by glowing radioactive acid-lime veins
    const pitchblendeMat = new THREE.MeshStandardMaterial({
      color: '#20262e',
      roughness: 0.8,
      metalness: 0.25,
      flatShading: true,
    });
    const radVeinMat = new THREE.MeshStandardMaterial({
      color: '#88ff14',
      emissive: '#5ae600',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.06,
      flatShading: true,
    });
    seamMat = radVeinMat;
    accentMat = pitchblendeMat;

    const radCore = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: 0.28, radiusTop: 0.22, height: 0.96, sides: 6, tipRatio: 0.3 }),
      radVeinMat
    );
    radCore.position.set(0, 0.05, 0);
    g.add(radCore);

    const plates: Array<{ p: [number, number, number]; r: number; s: [number, number, number]; rot: [number, number, number] }> = [
      { p: [0.22, 0.44, -0.16], r: 0.26, s: [1.08, 1.38, 0.92], rot: [0.18, 0.3, -0.22] },
      { p: [-0.22, 0.42, -0.12], r: 0.25, s: [1.06, 1.34, 0.96], rot: [-0.18, 0.8, 0.22] },
      { p: [0.04, 0.34, 0.26], r: 0.24, s: [1.15, 1.18, 0.88], rot: [0.28, -0.4, 0.1] },
      { p: [-0.28, 0.24, 0.18], r: 0.22, s: [1.02, 0.96, 0.92], rot: [-0.1, 1.2, -0.2] },
      { p: [0.3, 0.24, 0.14], r: 0.22, s: [1.05, 0.94, 0.92], rot: [0.2, -0.9, 0.25] },
      { p: [-0.04, 0.64, -0.06], r: 0.19, s: [1.05, 0.92, 0.9], rot: [-0.15, 0.4, 0.15] },
    ];
    plates.forEach((pl, idx) => {
      const m = new THREE.Mesh(
        createRockGeo({ radius: pl.r, detail: 1, seed: sBase + 260 + idx, sx: pl.s[0], sy: pl.s[1], sz: pl.s[2], crag: 0.3 }),
        pitchblendeMat
      );
      m.position.set(...pl.p);
      m.rotation.set(...pl.rot);
      g.add(m);
    });

    // Protruding radioactive crystal ribs erupting from the surface clefts
    const ribs: Array<{ p: [number, number, number]; rb: number; h: number; r: [number, number, number] }> = [
      { p: [0.02, 0.56, 0.12], rb: 0.065, h: 0.44, r: [0.38, 0.45, -0.24] },
      { p: [-0.14, 0.48, 0.1], rb: 0.06, h: 0.38, r: [-0.26, -0.7, 0.48] },
      { p: [0.18, 0.46, 0.08], rb: 0.06, h: 0.4, r: [0.3, 0.8, -0.42] },
      { p: [-0.04, 0.5, -0.16], rb: 0.055, h: 0.38, r: [-0.45, 0.2, 0.14] },
    ];
    for (const rb of ribs) {
      const m = new THREE.Mesh(
        createCrystalSpireGeo({ radiusBottom: rb.rb, radiusTop: rb.rb * 0.78, height: rb.h, sides: 5, tipRatio: 0.3 }),
        radVeinMat
      );
      m.position.set(...rb.p);
      m.rotation.set(...rb.r);
      g.add(m);
    }
  } else if (itemId === 'ore_anomaly') {
    // Tall dark indigo-obsidian monolith cleaved apart by blazing electric-violet spatial rift crystals
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: '#252a3d',
      roughness: 0.2,
      metalness: 0.48,
      emissive: '#120e24',
      emissiveIntensity: 0.28,
      flatShading: true,
    });
    const riftMat = new THREE.MeshStandardMaterial({
      color: '#e5a3ff',
      emissive: '#a855f7',
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.1,
      flatShading: true,
    });
    seamMat = riftMat;
    accentMat = obsidianMat;

    const riftCore = new THREE.Mesh(
      createCrystalSpireGeo({ radiusBottom: 0.26, radiusTop: 0.2, height: 1.24, sides: 6, tipRatio: 0.34 }),
      riftMat
    );
    riftCore.position.set(0.02, 0.02, 0);
    riftCore.rotation.set(0.06, 0.35, -0.16);
    g.add(riftCore);

    const shards: Array<{ rb: number; h: number; sides: number; p: [number, number, number]; r: [number, number, number] }> = [
      { rb: 0.2, h: 0.62, sides: 6, p: [0.1, 0.54, -0.02], r: [0.08, 0.35, -0.2] },
      { rb: 0.24, h: 0.84, sides: 5, p: [-0.14, 0.02, 0.14], r: [0.16, -0.35, 0.2] },
      { rb: 0.22, h: 0.78, sides: 5, p: [0.2, 0.02, 0.12], r: [0.1, 0.55, -0.32] },
      { rb: 0.23, h: 0.94, sides: 5, p: [-0.1, 0.02, -0.16], r: [-0.12, 0.9, 0.16] },
      { rb: 0.21, h: 0.8, sides: 5, p: [0.18, 0.02, -0.14], r: [-0.16, -0.5, -0.28] },
    ];
    for (const sh of shards) {
      const m = new THREE.Mesh(
        createCrystalSpireGeo({ radiusBottom: sh.rb, radiusTop: sh.rb * 0.8, height: sh.h, sides: sh.sides, tipRatio: 0.35 }),
        obsidianMat
      );
      m.position.set(...sh.p);
      m.rotation.set(...sh.r);
      g.add(m);
    }
  } else {
    // Clean geological fallback for any future raw solid ore
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#4b525e',
      roughness: 0.88,
      metalness: 0.14,
      flatShading: true,
    });
    const oreMat = new THREE.MeshStandardMaterial({
      color: fallbackColor,
      roughness: 0.32,
      metalness: 0.56,
      emissive: fallbackColor,
      emissiveIntensity: 0.18,
      flatShading: true,
    });
    seamMat = oreMat;
    accentMat = rockMat;

    const core = new THREE.Mesh(
      createRockGeo({ radius: 0.34, detail: 1, seed: sBase + 300, sx: 1.15, sy: 1.4, sz: 1.05, crag: 0.32 }),
      rockMat
    );
    core.position.set(0, 0.28, 0);
    g.add(core);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + rand() * 0.4;
      const m = new THREE.Mesh(
        createCrystalSpireGeo({ radiusBottom: 0.11, radiusTop: 0.08, height: 0.55 + rand() * 0.3, sides: 5, tipRatio: 0.28 }),
        oreMat
      );
      m.position.set(Math.cos(ang) * 0.14, 0.18, Math.sin(ang) * 0.14);
      m.rotation.set((rand() - 0.5) * 0.6, ang, (rand() - 0.5) * 0.6);
      g.add(m);
    }
  }

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group: g, seamMat, accentMat };
}
