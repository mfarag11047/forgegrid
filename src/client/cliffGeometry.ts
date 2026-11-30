import * as THREE from 'three';
import { createSeededRandom } from '../shared/worldGen';

export interface MidCliffLedgeTemplate {
  rockGeo: THREE.BufferGeometry;
  capGeo: THREE.BufferGeometry;
}

export interface CliffFoliageTemplates {
  bushGeo: THREE.BufferGeometry;
  grassTuftGeo: THREE.BufferGeometry;
  cliffTreeCanopyGeo: THREE.BufferGeometry;
  cliffTreeTrunkGeo: THREE.BufferGeometry;
}

/**
 * Builds a faceted, horizontally stratified angular rock volume from a stack of irregular
 * polygonal rings. Produces non-indexed flat-faceted normals (crisp craggy rock planes),
 * triplanar-friendly world-scale UVs, and per-vertex crevice/edge AO shading in `color`.
 */
function buildStratifiedRockMass(opts: {
  seed: number;
  sides: number;
  rings: Array<{
    y: number;
    rx: number;
    rzFront: number;
    rzBack: number;
    shiftX?: number;
    shiftZ?: number;
    ao?: number;
    jaggedness?: number;
  }>;
  topCap?: boolean;
  bottomCap?: boolean;
  uvScale?: number;
}): THREE.BufferGeometry {
  const rand = createSeededRandom(opts.seed);
  const { sides, rings } = opts;
  const uvScale = opts.uvScale ?? 0.22;

  // Deterministic per-angle radial rib profile so vertical rock buttresses & fracture ribs carry across rings
  const ribFactors: number[] = [];
  const angleOffsets: number[] = [];
  for (let s = 0; s < sides; s++) {
    ribFactors.push(0.82 + rand() * 0.36);
    angleOffsets.push((rand() - 0.5) * ((Math.PI * 2) / sides) * 0.32);
  }

  // Generate 3D ring vertices
  const ringPts: Array<Array<{ x: number; y: number; z: number; ao: number }>> = [];
  for (let r = 0; r < rings.length; r++) {
    const spec = rings[r];
    const jag = spec.jaggedness ?? 0.14;
    const shiftX = spec.shiftX ?? 0;
    const shiftZ = spec.shiftZ ?? 0;
    const baseAo = spec.ao ?? 0.9;
    const pts: Array<{ x: number; y: number; z: number; ao: number }> = [];

    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + angleOffsets[s] + (rand() - 0.5) * 0.08;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const localNoise = 1 + (rand() - 0.5) * jag * 2;
      const rib = ribFactors[s] * localNoise;
      const rz = sinA >= 0 ? spec.rzFront : spec.rzBack;
      const x = cosA * spec.rx * rib + shiftX;
      const z = sinA * rz * rib + shiftZ;
      const y = spec.y + (rand() - 0.5) * 0.06;
      // Protruding ribs catch slightly more light; recessed grooves stay darker
      const ao = Math.max(0.42, Math.min(1.12, baseAo * (0.88 + (rib - 0.82) * 0.42)));
      pts.push({ x, y, z, ao });
    }
    ringPts.push(pts);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];

  const pushTri = (
    p0: { x: number; y: number; z: number; ao: number },
    p1: { x: number; y: number; z: number; ao: number },
    p2: { x: number; y: number; z: number; ao: number },
    isCap = false
  ) => {
    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    // Compute face normal to choose crisp non-stretched box/triplanar UVs
    const ax = p1.x - p0.x;
    const ay = p1.y - p0.y;
    const az = p1.z - p0.z;
    const bx = p2.x - p0.x;
    const by = p2.y - p0.y;
    const bz = p2.z - p0.z;
    const nx = Math.abs(ay * bz - az * by);
    const ny = Math.abs(az * bx - ax * bz);
    const nz = Math.abs(ax * by - ay * bx);

    const pushUv = (p: { x: number; y: number; z: number }) => {
      if (isCap || (ny >= nx && ny >= nz)) {
        uvs.push(p.x * uvScale, p.z * uvScale);
      } else if (nx >= nz) {
        uvs.push(p.z * uvScale, p.y * uvScale * 1.15);
      } else {
        uvs.push(p.x * uvScale, p.y * uvScale * 1.15);
      }
    };
    pushUv(p0);
    pushUv(p1);
    pushUv(p2);

    // Subtle per-face tonal variation so individual fractured facets read crisply
    const faceShade = isCap ? 1.04 : 0.94 + ((Math.sin(p0.x * 7.3 + p1.y * 11.1 + p2.z * 5.7) * 0.5 + 0.5) * 0.14);
    for (const p of [p0, p1, p2]) {
      const c = Math.min(1.15, p.ao * faceShade);
      colors.push(c, c, c);
    }
  };

  // Side walls between adjacent rings (counter-clockwise outward winding)
  for (let r = 0; r < ringPts.length - 1; r++) {
    const low = ringPts[r];
    const high = ringPts[r + 1];
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      const p00 = low[s];
      const p10 = low[next];
      const p01 = high[s];
      const p11 = high[next];
      // Alternate diagonal split to avoid artificial grid striations
      if ((r + s) % 2 === 0) {
        pushTri(p00, p01, p11);
        pushTri(p00, p11, p10);
      } else {
        pushTri(p00, p01, p10);
        p10 && pushTri(p10, p01, p11);
      }
    }
  }

  // Top cap
  if (opts.topCap !== false) {
    const topRing = ringPts[ringPts.length - 1];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const p of topRing) {
      cx += p.x;
      cy += p.y;
      cz += p.z;
    }
    const center = {
      x: cx / sides,
      y: cy / sides + 0.06,
      z: cz / sides,
      ao: 1.05,
    };
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      pushTri(center, topRing[next], topRing[s], true);
    }
  }

  // Bottom cap
  if (opts.bottomCap) {
    const botRing = ringPts[0];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const p of botRing) {
      cx += p.x;
      cy += p.y;
      cz += p.z;
    }
    const center = {
      x: cx / sides,
      y: cy / sides - 0.08,
      z: cz / sides,
      ao: 0.52,
    };
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      pushTri(center, botRing[s], botRing[next], true);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 4 distinct sculpted cliff-wall rock facade buttress templates (local +Z faces outward downhill,
 * local -Z anchors deep into the heightfield cliff, centered vertically around y = -1..+1).
 */
export function createCliffFacadeTemplates(): THREE.BufferGeometry[] {
  // 0: Tall stratified crag buttress with recessed horizontal strata seams & slight brow overhang
  const buttress = buildStratifiedRockMass({
    seed: 1401,
    sides: 8,
    rings: [
      { y: -1.12, rx: 1.18, rzFront: 0.82, rzBack: 1.15, ao: 0.66, jaggedness: 0.16 },
      { y: -0.68, rx: 1.12, rzFront: 1.04, rzBack: 1.12, ao: 0.88, jaggedness: 0.17 },
      { y: -0.44, rx: 0.96, rzFront: 0.78, rzBack: 1.08, ao: 0.64, jaggedness: 0.12 }, // recessed strata groove
      { y: 0.08, rx: 1.15, rzFront: 1.08, rzBack: 1.12, shiftX: 0.08, ao: 0.96, jaggedness: 0.18 },
      { y: 0.34, rx: 0.98, rzFront: 0.84, rzBack: 1.06, ao: 0.68, jaggedness: 0.14 }, // upper strata notch
      { y: 0.82, rx: 1.08, rzFront: 1.06, rzBack: 1.02, shiftZ: 0.12, ao: 1.04, jaggedness: 0.17 }, // overhanging brow
      { y: 1.04, rx: 0.86, rzFront: 0.76, rzBack: 0.96, ao: 1.02, jaggedness: 0.14 },
    ],
    uvScale: 0.45,
  });

  // 1: Jagged vertical basalt crag spur (tall chisel-edged vertical rib breaking flat slopes)
  const spur = buildStratifiedRockMass({
    seed: 2477,
    sides: 7,
    rings: [
      { y: -1.14, rx: 1.14, rzFront: 1.12, rzBack: 1.18, ao: 0.65, jaggedness: 0.2 },
      { y: -0.52, rx: 1.04, rzFront: 1.05, rzBack: 1.12, shiftX: -0.1, ao: 0.86, jaggedness: 0.19 },
      { y: -0.18, rx: 0.88, rzFront: 0.82, rzBack: 1.08, ao: 0.68, jaggedness: 0.15 },
      { y: 0.36, rx: 0.98, rzFront: 0.96, rzBack: 1.06, shiftX: 0.06, ao: 0.98, jaggedness: 0.2 },
      { y: 0.86, rx: 0.84, rzFront: 0.8, rzBack: 0.96, ao: 1.04, jaggedness: 0.18 },
      { y: 1.08, rx: 0.58, rzFront: 0.52, rzBack: 0.84, ao: 1.02, jaggedness: 0.15 },
    ],
    uvScale: 0.45,
  });

  // 2: Stepped double-tier rock overhang slab (bold horizontal cleavage step)
  const overhang = buildStratifiedRockMass({
    seed: 3583,
    sides: 8,
    rings: [
      { y: -1.1, rx: 1.06, rzFront: 0.72, rzBack: 1.15, ao: 0.6, jaggedness: 0.15 },
      { y: -0.35, rx: 1.2, rzFront: 1.02, rzBack: 1.15, ao: 0.92, jaggedness: 0.17 },
      { y: -0.12, rx: 1.02, rzFront: 0.74, rzBack: 1.1, ao: 0.58, jaggedness: 0.14 },
      { y: 0.52, rx: 1.24, rzFront: 1.18, rzBack: 1.12, shiftZ: 0.16, ao: 1.04, jaggedness: 0.18 },
      { y: 0.92, rx: 1.1, rzFront: 1.02, rzBack: 1.04, shiftZ: 0.1, ao: 1.06, jaggedness: 0.15 },
      { y: 1.08, rx: 0.86, rzFront: 0.76, rzBack: 0.95, ao: 1.02, jaggedness: 0.12 },
    ],
    uvScale: 0.45,
  });

  // 3: Wide grounded cliff-foot rock wedge / angular talus outcrop
  const talus = buildStratifiedRockMass({
    seed: 4691,
    sides: 8,
    rings: [
      { y: -1.08, rx: 1.38, rzFront: 1.28, rzBack: 1.22, ao: 0.72, jaggedness: 0.19 },
      { y: -0.42, rx: 1.26, rzFront: 1.12, rzBack: 1.16, ao: 0.9, jaggedness: 0.18 },
      { y: 0.08, rx: 1.06, rzFront: 0.88, rzBack: 1.08, ao: 0.82, jaggedness: 0.16 },
      { y: 0.58, rx: 0.98, rzFront: 0.9, rzBack: 1.02, shiftZ: -0.05, ao: 0.98, jaggedness: 0.18 },
      { y: 1.02, rx: 0.72, rzFront: 0.58, rzBack: 0.88, ao: 1.04, jaggedness: 0.14 },
    ],
    uvScale: 0.45,
  });

  return [buttress, spur, overhang, talus];
}

/**
 * 3 distinct cantilevered mid-cliff rock-shelf ("smaller rock land partway up the cliff") templates!
 * Origin (0, 0, 0) sits right on the flat mossy top shelf surface; +Z juts outward over the drop,
 * while -Z and the tapered rocky corbel underside (-Y) anchor deep into the cliff wall below.
 */
export function createMidCliffLedgeTemplates(): MidCliffLedgeTemplate[] {
  const configs = [
    { seed: 5107, sides: 8, topRx: 1.08, topRzF: 1.02, topRzB: 1.18, keelDepth: 2.35 },
    { seed: 6219, sides: 7, topRx: 1.16, topRzF: 0.94, topRzB: 1.15, keelDepth: 2.65 },
    { seed: 7331, sides: 9, topRx: 1.02, topRzF: 1.12, topRzB: 1.22, keelDepth: 2.15 },
  ];

  return configs.map((cfg) => {
    const rockGeo = buildStratifiedRockMass({
      seed: cfg.seed,
      sides: cfg.sides,
      rings: [
        // Tapered rocky corbel root deep into the cliff face below (zero floating undersides!)
        { y: -cfg.keelDepth, rx: cfg.topRx * 0.42, rzFront: 0.2, rzBack: cfg.topRzB * 1.18, shiftZ: -0.58, ao: 0.52, jaggedness: 0.18 },
        { y: -cfg.keelDepth * 0.62, rx: cfg.topRx * 0.76, rzFront: cfg.topRzF * 0.58, rzBack: cfg.topRzB * 1.16, shiftZ: -0.32, ao: 0.68, jaggedness: 0.19 },
        { y: -cfg.keelDepth * 0.34, rx: cfg.topRx * 0.92, rzFront: cfg.topRzF * 0.84, rzBack: cfg.topRzB * 1.14, shiftZ: -0.14, ao: 0.76, jaggedness: 0.16 },
        // Deep shadow lip just underneath the protruding rock shelf
        { y: -0.46, rx: cfg.topRx * 0.96, rzFront: cfg.topRzF * 0.94, rzBack: cfg.topRzB * 1.12, ao: 0.72, jaggedness: 0.15 },
        // Bold chiseled rocky rim ringing the flat top shelf
        { y: -0.1, rx: cfg.topRx * 1.08, rzFront: cfg.topRzF * 1.06, rzBack: cfg.topRzB * 1.1, ao: 1.04, jaggedness: 0.15 },
        { y: 0.04, rx: cfg.topRx * 0.98, rzFront: cfg.topRzF * 0.96, rzBack: cfg.topRzB * 1.06, ao: 1.06, jaggedness: 0.12 },
      ],
      topCap: true,
      bottomCap: true,
      uvScale: 0.38,
    });

    // Organic biome-colored turf/moss cap sitting cleanly atop the shelf (inset slightly so jagged rock rim shows!)
    const capGeo = buildStratifiedRockMass({
      seed: cfg.seed + 17,
      sides: cfg.sides,
      rings: [
        { y: -0.02, rx: cfg.topRx * 0.94, rzFront: cfg.topRzF * 0.92, rzBack: cfg.topRzB * 1.02, ao: 0.82, jaggedness: 0.12 },
        { y: 0.13, rx: cfg.topRx * 0.86, rzFront: cfg.topRzF * 0.84, rzBack: cfg.topRzB * 0.96, ao: 1.02, jaggedness: 0.11 },
        { y: 0.22, rx: cfg.topRx * 0.56, rzFront: cfg.topRzF * 0.54, rzBack: cfg.topRzB * 0.68, ao: 1.08, jaggedness: 0.08 },
      ],
      topCap: true,
      bottomCap: false,
      uvScale: 0.5,
    });

    return { rockGeo, capGeo };
  });
}

/**
 * Merges an array of local BufferGeometries (with position + normal + color) into one lightweight template.
 */
function mergeColoredParts(parts: Array<{ geo: THREE.BufferGeometry; shade: number }>): THREE.BufferGeometry {
  const nonIndexed = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    return { g, shade: p.shade };
  });
  let total = 0;
  for (const item of nonIndexed) total += item.g.attributes.position.count;

  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  let off = 0;
  for (const { g, shade } of nonIndexed) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    positions.set(pos.array as Float32Array, off);
    normals.set(norm.array as Float32Array, off);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const lift = Math.max(0.65, Math.min(1.16, shade + y * 0.12));
      colors[off + i * 3] = lift;
      colors[off + i * 3 + 1] = lift;
      colors[off + i * 3 + 2] = lift;
    }
    off += pos.count * 3;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Lightweight low-poly foliage templates perched atop mid-cliff rock shelves
 * (scrub bushes, grass clumps, and hardy cliffside trees).
 */
export function createCliffFoliageTemplates(): CliffFoliageTemplates {
  // Multi-lobe cliffside shrub
  const b1 = new THREE.DodecahedronGeometry(0.65, 0);
  b1.scale(1.25, 0.72, 1.15);
  b1.translate(0, 0.36, 0);
  const b2 = new THREE.DodecahedronGeometry(0.48, 0);
  b2.scale(1.1, 0.68, 1.05);
  b2.translate(0.45, 0.28, 0.25);
  const b3 = new THREE.DodecahedronGeometry(0.44, 0);
  b3.scale(1.15, 0.65, 1.0);
  b3.translate(-0.42, 0.25, -0.2);
  const bushGeo = mergeColoredParts([
    { geo: b1, shade: 0.98 },
    { geo: b2, shade: 0.86 },
    { geo: b3, shade: 0.9 },
  ]);
  b1.dispose();
  b2.dispose();
  b3.dispose();

  // Radiating 4-frond grass/scrub tuft
  const tuftParts: Array<{ geo: THREE.BufferGeometry; shade: number }> = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const blade = new THREE.ConeGeometry(0.22, 0.95, 3);
    blade.scale(1.0, 1.0, 0.35);
    blade.rotateX(0.52);
    blade.rotateY(a);
    blade.translate(Math.sin(a) * 0.22, 0.36, Math.cos(a) * 0.22);
    tuftParts.push({ geo: blade, shade: i % 2 === 0 ? 1.04 : 0.88 });
  }
  const grassTuftGeo = mergeColoredParts(tuftParts);
  for (const p of tuftParts) p.geo.dispose();

  // Hardy windswept cliffside tree (trunk + broad stepped crown like Satisfactory reference images)
  const tr1 = new THREE.CylinderGeometry(0.14, 0.32, 2.8, 6);
  tr1.rotateZ(0.12);
  tr1.translate(0.15, 1.32, 0);
  const tr2 = new THREE.CylinderGeometry(0.08, 0.16, 1.4, 5);
  tr2.rotateZ(-0.42);
  tr2.translate(-0.22, 2.35, 0.12);
  const cliffTreeTrunkGeo = mergeColoredParts([
    { geo: tr1, shade: 0.88 },
    { geo: tr2, shade: 0.82 },
  ]);
  tr1.dispose();
  tr2.dispose();

  const c1 = new THREE.DodecahedronGeometry(1.65, 0);
  c1.scale(1.32, 0.44, 1.24);
  c1.translate(0.28, 2.95, 0);
  const c2 = new THREE.DodecahedronGeometry(1.22, 0);
  c2.scale(1.22, 0.42, 1.18);
  c2.translate(-0.72, 2.55, 0.45);
  const c3 = new THREE.DodecahedronGeometry(1.15, 0);
  c3.scale(1.18, 0.4, 1.15);
  c3.translate(0.85, 2.48, -0.52);
  const cliffTreeCanopyGeo = mergeColoredParts([
    { geo: c1, shade: 1.04 },
    { geo: c2, shade: 0.9 },
    { geo: c3, shade: 0.94 },
  ]);
  c1.dispose();
  c2.dispose();
  c3.dispose();

  return { bushGeo, grassTuftGeo, cliffTreeCanopyGeo, cliffTreeTrunkGeo };
}

/**
 * Builds a sculpted, faceted, stratified rock monolith spire (replacing plain BoxGeometry shafts
 * on `CLIFF_MONOLITHS` & `LAKE_CLIFF_PILLARS`) while staying faithfully aligned to collision bounds.
 */
export function createSculptedMonolithPillarGeo(
  width: number,
  depth: number,
  height: number,
  seed: number
): THREE.BufferGeometry {
  const rx = width * 0.56;
  const rz = depth * 0.56;
  const rand = createSeededRandom(seed);
  const tierCount = Math.max(5, Math.min(8, Math.round(height / 5.5)));
  const rings: Array<{
    y: number;
    rx: number;
    rzFront: number;
    rzBack: number;
    shiftX?: number;
    shiftZ?: number;
    ao?: number;
    jaggedness?: number;
  }> = [];

  // Sink -4.5m into ground so sloped canyon pillars never float
  rings.push({
    y: -4.5,
    rx: rx * 1.18,
    rzFront: rz * 1.18,
    rzBack: rz * 1.18,
    ao: 0.64,
    jaggedness: 0.16,
  });

  for (let t = 0; t <= tierCount; t++) {
    const frac = t / tierCount;
    const y = frac * height;
    // Slight natural cliff-stack silhouette: slightly flared summit cap & recessed mid-strata grooves
    const isGroove = t > 0 && t < tierCount && t % 2 === 1;
    const flare = frac > 0.72 ? 1.06 : 1.0 - frac * 0.08;
    const grooveScale = isGroove ? 0.88 : 1.04 + (rand() - 0.45) * 0.12;
    rings.push({
      y,
      rx: rx * flare * grooveScale,
      rzFront: rz * flare * grooveScale,
      rzBack: rz * flare * grooveScale,
      shiftX: (rand() - 0.5) * width * 0.08,
      shiftZ: (rand() - 0.5) * depth * 0.08,
      ao: isGroove ? 0.66 : 0.92 + frac * 0.14,
      jaggedness: isGroove ? 0.14 : 0.19,
    });
  }

  return buildStratifiedRockMass({
    seed,
    sides: 8,
    rings,
    topCap: true,
    bottomCap: false,
    uvScale: 0.14,
  });
}
