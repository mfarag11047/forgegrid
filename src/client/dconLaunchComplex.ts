import * as THREE from 'three';
import {
  createChamferedFrustumGeometry,
  createMarathonRocketFairingTexture,
  createRoundedBoxGeometry,
  MARATHON_PALETTE,
} from './marathonStyle';

export interface BuildOrbitalLaunchComplexOpts {
  cx: number;
  carbonMat: THREE.Material;
  chromeMat: THREE.Material;
  optimizeStaticGroup: (root: THREE.Group, preserveDynamic?: boolean) => void;
}

export interface OrbitalLaunchComplexResult {
  animPart: THREE.Object3D;
  led: THREE.Mesh;
  orbitalRocketRig: {
    rocketGroup: THREE.Group;
    baseX: number;
    baseY: number;
    baseZ: number;
    clampPivots: THREE.Group[];
    landingLegPivots: THREE.Group[];
    plumeGroup: THREE.Group;
    plumeInner: THREE.Mesh;
    plumeOuter: THREE.Mesh;
    plumeHalo: THREE.Mesh;
    engineGlowMat: THREE.MeshStandardMaterial;
    noseBeaconMat: THREE.MeshStandardMaterial;
    blastCloudGroup: THREE.Group;
    blastPuffs: Array<{ mesh: THREE.Mesh; angle: number; baseR: number; phase: number }>;
    blastDiscMat: THREE.MeshBasicMaterial;
    skyBeam: THREE.Mesh;
    skyBeamMat: THREE.MeshBasicMaterial;
  };
}

/**
 * Creates a fresh, non-shared seamless 1:1 45-degree diagonal stripe CanvasTexture
 * so each surface sets its exact world-proportional repeat without mutating shared caches.
 */
function createSeamless45StripeTexture(
  bgColor: string,
  stripeColor: string,
  stripeRatio: number,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);

  const w = size * stripeRatio;
  ctx.fillStyle = stripeColor;
  // Draw across [-size, +2*size] with exact slope dx/dy = -1 (true 45° seamless wrap)
  for (let offset = -size; offset <= size * 2; offset += size) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + w, 0);
    ctx.lineTo(offset + w - size, size);
    ctx.lineTo(offset - size, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Creates the razor-sharp flat vertical "DCON-01" stencil plate mounted flush on the
 * flat front (-Z) wall of the faceted octagonal matte-charcoal lower booster.
 */
function createDconBoosterFrontStencilTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#232831';
  ctx.fillRect(0, 0, W, H);

  // Subtle recessed vertical edge bevel borders matching the flat booster panel
  ctx.fillStyle = 'rgba(10, 13, 18, 0.42)';
  ctx.fillRect(0, 0, 12, H);
  ctx.fillRect(W - 12, 0, 12, H);
  ctx.fillRect(0, Math.round(H * 0.78), W, 6);

  // Crisp vertical Chalk-White "DCON-01" stencil centered in the upper-mid front facet
  ctx.save();
  ctx.translate(W * 0.5, H * 0.42);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 118px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DCON-01', 0, 0);
  ctx.restore();

  // Minimalist registration "+" marks cleanly flanking the stencil
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.46)';
    ctx.fillRect(px - 8, py - 2, 16, 4);
    ctx.fillRect(px - 2, py - 8, 4, 16);
  };
  drawPlus(W * 0.5 + 88, 135);
  drawPlus(W * 0.5 - 88, 135);
  drawPlus(W * 0.5 + 88, H - 155);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Builds an 8-sided 45°-chamfered rectangular slab extruded vertically from y = 0..height.
 */
function createChamferedSlabGeometry(
  width: number,
  depth: number,
  height: number,
  chamfer: number,
  bevel = 0.06
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const c = Math.min(chamfer, hw * 0.45, hd * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, height - bevel * 2),
    bevelEnabled: bevel > 0.001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the redesigned Bungie Marathon (2025) "Graphic Realism" DCON-01 Orbital Launch Complex
 * faithfully matching the approved 4-panel concept sheet proportions and details
 * (10x10 footprint: X [-1..+19], Z [-1..+19]):
 * - 45°-chamfered brutalist pale-concrete & matte-charcoal elevated launch pad (`y = 3.32m`) with
 *   vivid 45° Signal-Crimson/Acid-Lime perimeter hazard curb, concentric double-ring concrete blast pad,
 *   twin long glossy Bio-Teal pressurized cryo tanks on both flanks, two-flight Acid-Lime exterior staircase
 *   with mid-landing & catwalk on -X, and 4 chunky flush Safety-Orange rear belt intakes (`z = +19.005`).
 * - Chunky monolithic matte-charcoal + Z-Y 45°-chamfered Chalk-White (`DCON-01`) + Acid-Lime crown
 *   umbilical launch tower (`y = 3.32..25.8m`) with dual-level articulated Acid-Lime gantry bridge,
 *   wrap-around lower fairing arm, and 4 deep swooping matte-black catenary cables (`clampPivots`).
 * - Sculpted chunky `DCON-01` Heavy Orbital Cargo Rocket (`y = 3.32..24.47m`, `H/D ≈ 4.5`): matte-charcoal
 *   lower booster with single crisp front vertical `DCON-01`, true 45° black-on-Acid-Lime separation collar,
 *   smooth convex glossy Chalk-White spacecraft payload fairing with front-arc-only obsidian & Bio-Teal
 *   telemetry visor, smooth blunt-parabolic Safety-Orange nose dome cap, and 4 splayed landing-fin legs.
 */
export function populateOrbitalLaunchComplex(
  group: THREE.Group,
  opts: BuildOrbitalLaunchComplexOpts
): OrbitalLaunchComplexResult {
  const { cx, carbonMat, chromeMat, optimizeStaticGroup } = opts;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#bac2ca',
    roughness: 0.7,
    metalness: 0.06,
  });
  const concreteTrimMat = new THREE.MeshStandardMaterial({
    color: '#9ca6b0',
    roughness: 0.66,
    metalness: 0.1,
  });
  const deckDarkMat = new THREE.MeshStandardMaterial({
    color: '#1e232c',
    roughness: 0.62,
    metalness: 0.22,
  });
  const towerCharcoalMat = new THREE.MeshStandardMaterial({
    color: '#222730',
    roughness: 0.46,
    metalness: 0.26,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#2b333e', roughness: 0.34, metalness: 0.74 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#181d25', roughness: 0.44, metalness: 0.62 });
  const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#12151b', roughness: 0.82, metalness: 0.1 });
  const glossyWhiteMat = new THREE.MeshStandardMaterial({
    color: MARATHON_PALETTE.chalkWhite,
    roughness: 0.2,
    metalness: 0.08,
  });
  const glossyTealMat = new THREE.MeshStandardMaterial({
    color: '#14d8c0',
    roughness: 0.15,
    metalness: 0.1,
  });
  const glossyLimeMat = new THREE.MeshStandardMaterial({
    color: MARATHON_PALETTE.acidLime,
    roughness: 0.24,
    metalness: 0.08,
  });
  const orangeBodyMat = new THREE.MeshStandardMaterial({
    color: '#ff6a13',
    roughness: 0.22,
    metalness: 0.1,
  });
  const grateMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.44, metalness: 0.7 });
  const obsidianVisorMat = new THREE.MeshStandardMaterial({
    color: '#070b11',
    roughness: 0.08,
    metalness: 0.88,
  });
  const tealGlowMat = new THREE.MeshStandardMaterial({
    color: '#6ff7e6',
    emissive: MARATHON_PALETTE.bioTeal,
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });
  const engineGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffd27d',
    emissive: '#ff6a00',
    emissiveIntensity: 0.16,
    roughness: 0.2,
    metalness: 0.2,
  });
  const noseBeaconMat = new THREE.MeshStandardMaterial({
    color: '#ff9640',
    emissive: '#ff6a13',
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = group
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addRounded = (
    w: number,
    h: number,
    d: number,
    r: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = group
  ) => {
    const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 3), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addTube = (
    pts: THREE.Vector3[],
    radius: number,
    mat: THREE.Material,
    segs = 18,
    parent: THREE.Object3D = group
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // --- 1. 45°-CHAMFERED BRUTALIST PALE-CONCRETE & MATTE-CHARCOAL LAUNCH PAD (19.2m W x 19.18m D x 3.32m H) ---
  // Rear plinth face stops cleanly at z = +18.78 so the 4 standardized game belt input mouthpieces
  // (created by createStandardPortSlotMesh at lx=3,4,5,6 -> x=6,8,10,12, z=18.86..19.05) sit flush & unobstructed!
  const apronTopY = 3.32;
  const deckZ = 9.19;

  // Deep terrain anchor skirt so the 20m x 20m pad never floats on uneven ground
  const skirtMesh = new THREE.Mesh(createChamferedSlabGeometry(19.0, 18.98, 1.85, 1.0, 0), darkSteelMat);
  skirtMesh.position.set(cx, -1.72, deckZ);
  group.add(skirtMesh);

  // Subtle dark shadow reveal plinth base collar (y = 0.00..0.28m)
  const baseReveal = new THREE.Mesh(createChamferedSlabGeometry(19.22, 19.2, 0.28, 1.06, 0.03), darkSteelMat);
  baseReveal.position.set(cx, 0.0, deckZ);
  baseReveal.receiveShadow = true;
  group.add(baseReveal);

  // Main 45°-chamfered brutalist pale-concrete slab (y = 0.22..3.22m, z = -0.40..+18.78)
  const concretePlinth = new THREE.Mesh(createChamferedSlabGeometry(19.2, 19.18, 3.0, 1.05, 0.07), concreteMat);
  concretePlinth.position.set(cx, 0.22, deckZ);
  concretePlinth.castShadow = true;
  concretePlinth.receiveShadow = true;
  group.add(concretePlinth);

  // Dark matte-charcoal recessed launch deck leaving a clean pale-concrete architectural perimeter lip (y = 3.16..3.32m)
  const darkDeck = new THREE.Mesh(createChamferedSlabGeometry(16.9, 16.9, 0.16, 0.72, 0.02), deckDarkMat);
  darkDeck.position.set(cx, 3.16, deckZ);
  darkDeck.receiveShadow = true;
  group.add(darkDeck);

  // Crisp subtle white deck perimeter alignment hairlines
  for (const lz of [2.15, 17.24]) {
    addBox(15.2, 0.018, 0.07, cx, apronTopY + 0.006, lz, glossyWhiteMat);
  }
  for (const lx of [1.45, 16.55]) {
    addBox(0.07, 0.018, 15.05, lx, apronTopY + 0.006, 9.69, glossyWhiteMat);
  }

  // Vivid 45° Signal-Crimson & Acid-Lime raised hazard border strip along front (-Z) & front-flank pad corners
  const frontHazTex = createSeamless45StripeTexture(MARATHON_PALETTE.crimson, MARATHON_PALETTE.acidLime, 0.36, 7.5, 0.55);
  const frontHazMat = new THREE.MeshStandardMaterial({ map: frontHazTex, roughness: 0.32, metalness: 0.08 });
  const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.16, 1.14), frontHazMat);
  frontStrip.position.set(cx, apronTopY + 0.05, 1.18);
  frontStrip.castShadow = true;
  frontStrip.receiveShadow = true;
  group.add(frontStrip);
  // Crisp front bevel curb edge framing the Crimson/Lime border
  addBox(15.8, 0.08, 0.12, cx, apronTopY + 0.02, 0.58, darkSteelMat);

  const sideHazTex = createSeamless45StripeTexture(MARATHON_PALETTE.crimson, MARATHON_PALETTE.acidLime, 0.36, 0.55, 1.65);
  const sideHazMat = new THREE.MeshStandardMaterial({ map: sideHazTex, roughness: 0.32, metalness: 0.08 });
  for (const sx of [1.06, 16.94]) {
    const sStrip = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 3.36), sideHazMat);
    sStrip.position.set(sx, apronTopY + 0.05, 2.3);
    sStrip.castShadow = true;
    sStrip.receiveShadow = true;
    group.add(sStrip);
  }

  // --- 1b. DOUBLE-RING CONCENTRIC CONCRETE BLAST-DEFLECTOR PAD ---
  const rocketX = 9.8;
  const rocketZ = 7.8;

  // Outer raised pale-concrete circular ring (r_inner = 4.46, r_outer = 5.02)
  const outerRingProfile = [
    new THREE.Vector2(4.44, 0.0),
    new THREE.Vector2(4.48, 0.15),
    new THREE.Vector2(4.96, 0.15),
    new THREE.Vector2(5.06, 0.0),
  ];
  const outerRingMesh = new THREE.Mesh(new THREE.LatheGeometry(outerRingProfile, 48), concreteMat);
  outerRingMesh.position.set(rocketX, apronTopY, rocketZ);
  outerRingMesh.receiveShadow = true;
  outerRingMesh.castShadow = true;
  group.add(outerRingMesh);

  // Recessed matte-charcoal circular blast well
  const blastWell = new THREE.Mesh(new THREE.CylinderGeometry(4.46, 4.46, 0.04, 44), darkSteelMat);
  blastWell.position.set(rocketX, apronTopY + 0.015, rocketZ);
  blastWell.receiveShadow = true;
  group.add(blastWell);

  // Inner concentric pale-concrete landing-pad ring directly beneath the 4 corner landing feet (r = 2.94..3.62m)
  const innerRingProfile = [
    new THREE.Vector2(2.92, 0.0),
    new THREE.Vector2(2.96, 0.09),
    new THREE.Vector2(3.58, 0.09),
    new THREE.Vector2(3.64, 0.0),
  ];
  const innerRingMesh = new THREE.Mesh(new THREE.LatheGeometry(innerRingProfile, 44), concreteTrimMat);
  innerRingMesh.position.set(rocketX, apronTopY + 0.01, rocketZ);
  innerRingMesh.receiveShadow = true;
  group.add(innerRingMesh);

  // Central dark exhaust pit ring directly beneath the single massive central thruster bell
  const exhaustRing = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.09, 8, 36), gunmetalMat);
  exhaustRing.rotation.x = Math.PI / 2;
  exhaustRing.position.set(rocketX, apronTopY + 0.05, rocketZ);
  group.add(exhaustRing);

  // 4 crisp white cardinal alignment crosshair ticks extending outside the outer blast ring
  for (let ti = 0; ti < 4; ti++) {
    const a = (ti / 4) * Math.PI * 2;
    addBox(
      0.14,
      0.025,
      1.0,
      rocketX + Math.sin(a) * 5.66,
      apronTopY + 0.014,
      rocketZ + Math.cos(a) * 5.66,
      glossyWhiteMat,
      0,
      a,
      0
    );
  }

  // --- 2. REAR BULKHEAD PORT FRAME FOR THE 4 UNIFORM GAME BELT INPUT PORTS (x = 6, 8, 10, 12; z = +18.78) ---
  // Clean recessed dark-steel mounting plate flush with the rear concrete wall; renderer.ts attaches the 4 uniform
  // Satisfactory-style Marathon belt input mouthpieces (`createStandardPortSlotMesh`) directly onto this bay!
  addRounded(9.36, 2.28, 0.18, 0.05, cx, 1.18, 18.74, darkSteelMat);
  addBox(9.12, 0.12, 0.18, cx, 2.34, 18.78, gunmetalMat);
  // Twin chunky Safety-Orange rear outer corner bumpers wrapping cleanly around rear chamfered corners
  for (const bx of [-0.42, 18.42]) {
    addRounded(0.74, 1.92, 1.44, 0.14, bx, 1.22, 18.02, orangeBodyMat);
  }

  // --- 3. TWIN LONG GLOSSY BIO-TEAL PRESSURIZED CRYO-FUEL TANKS ON BOTH FLANKS ---
  for (const sideSign of [-1, 1] as const) {
    const tx = sideSign < 0 ? 0.92 : 17.08;
    const tz = 8.4;
    const tankCyl = new THREE.Mesh(new THREE.CapsuleGeometry(1.04, 7.6, 12, 24), glossyTealMat);
    tankCyl.rotation.x = Math.PI / 2;
    tankCyl.position.set(tx, apronTopY + 1.14, tz);
    tankCyl.castShadow = true;
    tankCyl.receiveShadow = true;
    group.add(tankCyl);
    // 3 heavy matte-charcoal retaining saddle cradles & clamping collars bolting each tank to the deck
    for (const zOff of [-2.85, 0, 2.85]) {
      addRounded(1.94, 0.62, 0.46, 0.06, tx, apronTopY + 0.3, tz + zOff, darkSteelMat);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.1, 10, 28), carbonMat);
      strap.position.set(tx, apronTopY + 1.14, tz + zOff);
      strap.castShadow = true;
      group.add(strap);
    }
    // Cryo feed pipe plunging from rear dome nozzle into a bolted deck manifold collar
    const rearNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.34, 12), gunmetalMat);
    rearNozzle.rotation.x = Math.PI / 2;
    rearNozzle.position.set(tx, apronTopY + 1.14, tz + 4.78);
    group.add(rearNozzle);
    const deckGland = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.22, 12), darkSteelMat);
    deckGland.position.set(tx, apronTopY + 0.1, tz + 5.48);
    group.add(deckGland);
    addTube(
      [
        new THREE.Vector3(tx, apronTopY + 1.14, tz + 4.86),
        new THREE.Vector3(tx, apronTopY + 1.1, tz + 5.36),
        new THREE.Vector3(tx, apronTopY + 0.14, tz + 5.48),
      ],
      0.2,
      rubberHoseMat,
      12
    );
  }

  // --- 4. TWO-FLIGHT ACID-LIME EXTERIOR STAIRCASE (WITH MID-LANDING) & CANTILEVERED CATWALK (-X FLANK) ---
  // Matches BUILDING_TRAVERSAL.orbital_uplink stairs (z: 2.6->5.4, landing 5.4..6.6, z: 6.6->9.4, catwalk 9.4..16.0)
  const stX = -1.26;
  const midY = apronTopY * 0.5; // 1.66m
  const buildFlight = (z0: number, z1: number, y0: number, y1: number, steps: number) => {
    const run = z1 - z0;
    const rise = y1 - y0;
    const midZ = (z0 + z1) * 0.5;
    const avgY = (y0 + y1) * 0.5;
    const ang = Math.atan2(rise, run);
    const len = Math.hypot(rise, run);

    for (let st = 0; st < steps; st++) {
      const f = (st + 0.5) / steps;
      addBox(1.08, 0.08, 0.38, stX, y0 + f * rise, z0 + f * run, grateMat);
    }
    // Twin sloped Acid-Lime stringers
    for (const sxOff of [-0.56, 0.56]) {
      addBox(0.1, 0.24, len, stX + sxOff, avgY - 0.04, midZ, glossyLimeMat, -ang, 0, 0);
    }
    // Outer Acid-Lime twin handrails
    addBox(0.07, 0.07, len, stX - 0.56, avgY + 0.94, midZ, glossyLimeMat, -ang, 0, 0);
    addBox(0.06, 0.06, len, stX - 0.56, avgY + 0.48, midZ, glossyLimeMat, -ang, 0, 0);
    for (let pi = 0; pi <= 2; pi++) {
      const f = pi / 2;
      addBox(0.08, 0.98, 0.08, stX - 0.56, y0 + f * rise + 0.49, z0 + f * run, glossyLimeMat);
    }
  };

  buildFlight(2.6, 5.4, 0.0, midY, 6);
  buildFlight(6.6, 9.4, midY, apronTopY, 6);

  // Mid-flight Acid-Lime horizontal landing platform (z = 5.4..6.6, y = 1.66m) grounded by twin vertical columns
  addBox(1.26, 0.16, 1.24, stX, midY - 0.08, 6.0, glossyLimeMat);
  addBox(1.08, 0.05, 1.08, stX, midY + 0.02, 6.0, grateMat);
  for (const lzCol of [5.46, 6.54]) {
    addBox(0.14, midY, 0.14, stX - 0.54, midY * 0.5, lzCol, glossyLimeMat);
  }
  for (const ry of [midY + 0.48, midY + 0.96]) {
    addBox(0.07, 0.07, 1.24, stX - 0.56, ry, 6.0, glossyLimeMat);
  }

  // Cantilevered Acid-Lime top catwalk deck wrapping along -X beside the monolithic tower (z = 9.4..16.0)
  addBox(1.46, 0.18, 6.64, -1.16, apronTopY - 0.08, 12.7, glossyLimeMat);
  addBox(1.26, 0.05, 6.4, -1.14, apronTopY + 0.02, 12.7, grateMat);
  // Inner bridge apron linking the catwalk seamlessly across concrete border into tower doorway
  addBox(1.82, 0.12, 3.6, 0.38, apronTopY - 0.02, 13.8, glossyLimeMat);
  addBox(1.66, 0.05, 3.4, 0.38, apronTopY + 0.04, 13.8, grateMat);
  // Slender Acid-Lime vertical support columns + diagonal knee braces grounding catwalk solidly to y = 0
  for (const czCol of [9.52, 12.7, 15.86]) {
    addBox(0.18, apronTopY, 0.18, -1.78, apronTopY * 0.5, czCol, glossyLimeMat);
    addBox(0.14, 0.14, 1.1, -1.16, apronTopY - 0.52, czCol, glossyLimeMat, 0, 0, 0.42);
  }
  // Catwalk perimeter Acid-Lime guardrails & stanchions (leaving inner launch-deck step-in open at z = 9.6..11.8!)
  for (const ry of [apronTopY + 0.48, apronTopY + 0.96]) {
    addBox(0.07, 0.07, 6.64, -1.84, ry, 12.7, glossyLimeMat);
    addBox(1.46, 0.07, 0.07, -1.16, ry, 15.96, glossyLimeMat);
    addBox(2.2, 0.07, 0.07, 0.62, ry, 15.96, glossyLimeMat);
  }
  for (const pz of [9.48, 11.1, 12.72, 14.34, 15.96]) {
    addBox(0.08, 1.0, 0.08, -1.84, apronTopY + 0.5, pz, glossyLimeMat);
  }
  addBox(0.08, 1.0, 0.08, -0.46, apronTopY + 0.5, 15.96, glossyLimeMat);
  addBox(0.08, 1.0, 0.08, 1.72, apronTopY + 0.5, 15.96, glossyLimeMat);

  // --- 5. TALL MONOLITHIC UMBILICAL LAUNCH TOWER (towerX = 4.6, towerZ = 13.8, y = 3.32..35.2m) ---
  const towerX = 4.6;
  const towerZ = 13.8;

  // Grounded matte-charcoal lower doorway service plinth supporting BOTH black core and Chalk-White side armor!
  addRounded(5.64, 2.38, 4.92, 0.1, towerX - 0.62, apronTopY + 1.18, towerZ, darkSteelMat);
  // Tall matte-charcoal brutalist monolith core (y = 3.32..28.62m)
  addRounded(4.42, 25.3, 4.92, 0.18, towerX, 15.97, towerZ, towerCharcoalMat);

  // Recessed lower tower service doorway facing -X catwalk with horizontal louver slats & recessed status LED header
  addBox(0.28, 2.02, 1.84, towerX - 3.38, apronTopY + 1.04, towerZ, gunmetalMat);
  addBox(0.18, 1.76, 1.44, towerX - 3.46, apronTopY + 0.98, towerZ, rubberHoseMat);
  for (let lv = 0; lv < 4; lv++) {
    addBox(0.08, 0.08, 1.32, towerX - 3.52, apronTopY + 0.45 + lv * 0.34, towerZ, darkSteelMat);
  }
  // Compact recessed Bio-Teal status LED bar (`dconLed`) cleanly integrated above tower doorway header
  addBox(0.22, 0.2, 1.76, towerX - 3.4, apronTopY + 2.16, towerZ, darkSteelMat);
  const dconLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 1.48),
    new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 1.6,
      roughness: 0.18,
    })
  );
  dconLed.position.set(towerX - 3.48, apronTopY + 2.16, towerZ);
  group.add(dconLed);

  // Iconic unbroken Acid-Lime (#b8e617) upper monolith crown block (y = 28.52..35.20m)
  addRounded(4.48, 6.68, 4.98, 0.22, towerX, 31.86, towerZ, glossyLimeMat);
  // Clean recessed dark matte-carbon top tray framed by thin bright Acid-Lime parapet lip (01 HERO 3/4)
  addRounded(3.72, 0.18, 4.22, 0.08, towerX, 35.18, towerZ, darkSteelMat);
  // Subtle crisp recessed inner dark-charcoal lip framing the front rocket-facing tower channel
  addBox(0.22, 21.8, 0.28, towerX + 2.16, 17.2, towerZ - 2.32, darkSteelMat);

  // Slender brushed-steel vertical corner telemetry antenna spire with bolted base collar & compact rotating puck (`animPart`)
  const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.18, 12), gunmetalMat);
  mastBase.position.set(towerX + 1.48, 35.32, towerZ + 1.62);
  group.add(mastBase);
  const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.25, 10), chromeMat);
  mastPole.position.set(towerX + 1.48, 35.96, towerZ + 1.62);
  group.add(mastPole);
  const orbitalRingGroup = new THREE.Group();
  orbitalRingGroup.userData.dynamic = true;
  orbitalRingGroup.position.set(towerX + 1.48, 36.6, towerZ + 1.62);
  const scanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 12), gunmetalMat);
  orbitalRingGroup.add(scanHub);
  const scanArm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.12), glossyLimeMat);
  scanArm.position.y = 0.06;
  orbitalRingGroup.add(scanArm);
  const scanTip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14), tealGlowMat);
  scanTip.position.set(0.3, 0.06, 0);
  orbitalRingGroup.add(scanTip);
  group.add(orbitalRingGroup);

  // Z-Y 45°-chamfered glossy Ceramic Chalk-White side armor monolith seated solidly on lower plinth (y = 5.65..28.05m)
  // Front-top (-Z, rocket-facing) corner is cleanly chamfered at 45° sloping UP toward the rear (+Z)!
  const whiteSlabShape = new THREE.Shape();
  whiteSlabShape.moveTo(-2.35, 0.0);
  whiteSlabShape.lineTo(2.35, 0.0);
  whiteSlabShape.lineTo(2.35, 22.4);
  whiteSlabShape.lineTo(-0.35, 22.4);
  whiteSlabShape.lineTo(-2.35, 20.4);
  whiteSlabShape.closePath();
  const whiteSlabGeo = new THREE.ExtrudeGeometry(whiteSlabShape, {
    depth: 1.24,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  // Map shape X -> +Z, shape Y -> +Y, extrude depth -> -X (sticking cleanly out on the -X flank!)
  whiteSlabGeo.rotateY(-Math.PI / 2);
  whiteSlabGeo.computeVertexNormals();
  const whiteSlab = new THREE.Mesh(whiteSlabGeo, glossyWhiteMat);
  whiteSlab.position.set(towerX - 2.18, 5.65, towerZ);
  whiteSlab.castShadow = true;
  whiteSlab.receiveShadow = true;
  group.add(whiteSlab);

  // Crisp flush "DCON-01" Swiss graphic panel mounted strictly inside the flat lower-mid outer -X face
  const towerSideTex = createMarathonRocketFairingTexture();
  const towerSideMat = new THREE.MeshStandardMaterial({ map: towerSideTex, roughness: 0.2, metalness: 0.06 });
  const towerSideSign = new THREE.Mesh(new THREE.PlaneGeometry(4.24, 18.8), towerSideMat);
  towerSideSign.position.set(towerX - 3.492, 15.65, towerZ);
  towerSideSign.rotation.y = -Math.PI / 2;
  group.add(towerSideSign);

  // --- 6. ELEVATED DUAL-LEVEL ARTICULATED ACID-LIME UMBILICAL GANTRY BRIDGE, LOWER WRAP ARM & 4 CATENARY CABLES ---
  const dxTR = rocketX - towerX; // +5.2
  const dzTR = rocketZ - towerZ; // -6.0
  const distTR = Math.hypot(dxTR, dzTR); // 7.9398m
  const dirX = dxTR / distTR;
  const dirZ = dzTR / distTR;
  // Orient local -Z along (dirX, dirZ) toward rocket so positive rotation.x swings the gantry UPWARD on liftoff!
  const armYaw = Math.atan2(-dirX, -dirZ);
  const pivotFromTower = 2.42;
  const pivotX = towerX + dirX * pivotFromTower;
  const pivotZ = towerZ + dirZ * pivotFromTower;
  const bridgeY = 23.85; // Meets tall Chalk-White payload fairing at local y = 20.53m (cleanly below visor!)
  const bridgeLen = distTR - pivotFromTower - 1.92; // ~3.60m reaching cleanly to the r=1.94m fairing!

  // Heavy dark-steel hinge turret & lower cable manifold box bolted cleanly onto rocket-facing tower face
  const hingeTurret = new THREE.Mesh(createRoundedBoxGeometry(1.75, 2.55, 1.32, 0.1, 3), darkSteelMat);
  hingeTurret.position.set(pivotX - dirX * 0.42, bridgeY - 0.5, pivotZ - dirZ * 0.42);
  hingeTurret.rotation.y = armYaw;
  hingeTurret.castShadow = true;
  hingeTurret.receiveShadow = true;
  group.add(hingeTurret);

  const cableManifold = new THREE.Mesh(createRoundedBoxGeometry(1.18, 0.9, 0.65, 0.08, 2), gunmetalMat);
  cableManifold.position.set(pivotX - dirX * 0.2, bridgeY - 2.75, pivotZ - dirZ * 0.2);
  cableManifold.rotation.y = armYaw;
  group.add(cableManifold);

  const clampPivots: THREE.Group[] = [];
  const clampAnchor = new THREE.Group();
  clampAnchor.userData.dynamic = true;
  clampAnchor.position.set(pivotX, bridgeY, pivotZ);
  clampAnchor.rotation.y = armYaw;

  const clampPivot = new THREE.Group();
  // 6a. Upper Acid-Lime Warren Open-Truss Gantry Bridge extending along -Z to the rocket fairing
  addBox(1.16, 0.14, bridgeLen, 0, -0.34, -bridgeLen * 0.5, grateMat, 0, 0, 0, clampPivot);
  for (const sx of [-0.58, 0.58]) {
    addBox(0.14, 0.16, bridgeLen, sx, 0.54, -bridgeLen * 0.5, glossyLimeMat, 0, 0, 0, clampPivot);
    addBox(0.15, 0.18, bridgeLen, sx, -0.36, -bridgeLen * 0.5, glossyLimeMat, 0, 0, 0, clampPivot);
    for (let bi = 0; bi <= 4; bi++) {
      const bz = -bi * (bridgeLen / 4);
      addBox(0.1, 0.92, 0.1, sx, 0.09, bz, glossyLimeMat, 0, 0, 0, clampPivot);
      if (bi < 4) {
        const zMid = bz - bridgeLen / 8;
        const diagLen = Math.hypot(bridgeLen / 4, 0.88);
        const diagAng = Math.atan2(0.88, bridgeLen / 4) * (bi % 2 === 0 ? 1 : -1);
        addBox(0.08, 0.08, diagLen, sx, 0.09, zMid, glossyLimeMat, diagAng, 0, 0, clampPivot);
      }
    }
  }
  // Heavy matte-charcoal mechanical docking knuckle clamped squarely onto the white fairing
  addRounded(1.56, 0.96, 0.58, 0.1, 0, 0.06, -bridgeLen + 0.02, darkSteelMat, clampPivot);
  addBox(1.36, 0.24, 0.22, 0, 0.06, -bridgeLen - 0.2, glossyLimeMat, 0, 0, 0, clampPivot);

  // 6b. Iconic Lower Acid-Lime Wrap-Around Stabilization Arm (drops from docking head & sweeps across front-hero white fairing!)
  addBox(0.28, 1.84, 0.3, -0.34, -1.16, -bridgeLen + 0.08, darkSteelMat, 0, 0, 0, clampPivot);
  addBox(0.26, 0.3, 1.84, -0.76, -1.94, -bridgeLen - 0.58, glossyLimeMat, 0, 0.54, 0, clampPivot);
  addRounded(0.44, 0.36, 0.5, 0.07, -1.28, -1.94, -bridgeLen - 1.32, glossyLimeMat, clampPivot);
  // Secondary dark hydraulic strut bracing the lower arm back into the truss underside
  addBox(0.14, 0.14, bridgeLen * 0.7, -0.34, -1.32, -bridgeLen * 0.56, darkSteelMat, -0.34, 0, 0, clampPivot);

  // 6c. 4 Deep Swooping Matte-Black Catenary Umbilical Cables looping generously beneath the bridge
  for (const [cxOff, droop, zAttach] of [
    [-0.36, 3.25, -bridgeLen * 0.88],
    [-0.12, 4.15, -bridgeLen * 0.82],
    [0.14, 3.75, -bridgeLen * 0.76],
    [0.36, 3.05, -bridgeLen * 0.68],
  ]) {
    addTube(
      [
        new THREE.Vector3(cxOff, -0.42, zAttach),
        new THREE.Vector3(cxOff, -droop, zAttach * 0.52),
        new THREE.Vector3(cxOff, -droop * 0.9, -0.25),
        new THREE.Vector3(cxOff, -2.58, 0.18),
      ],
      0.092,
      rubberHoseMat,
      18,
      clampPivot
    );
  }
  clampAnchor.add(clampPivot);
  group.add(clampAnchor);
  clampPivots.push(clampPivot);

  // --- 7. TALL FACETED "DCON-01" HEAVY ORBITAL CARGO ROCKET (y = 3.32..32.97m, 29.65m above deck!) ---
  // Matches reference sheet silhouette at monumental orbital scale: faceted chamfered-square matte-charcoal
  // lower booster, ONE single large central industrial engine bell framed by 4 heavy flared 45°-corner landing
  // buttresses, true 45° black-on-Acid-Lime separation collar, tall sleek straight-to-tapered glossy Chalk-White
  // spacecraft module with front-arc obsidian/Bio-Teal visor, and sleek tapered Safety-Orange nose cone cap.
  const rocketBaseY = apronTopY;
  const rocketGroup = new THREE.Group();
  rocketGroup.userData.dynamic = true;
  rocketGroup.position.set(rocketX, rocketBaseY, rocketZ);

  const rocketHullGroup = new THREE.Group();

  const boosterFacetMat = new THREE.MeshStandardMaterial({
    color: '#232831',
    roughness: 0.44,
    metalness: 0.28,
  });
  const boosterFrontStencilTex = createDconBoosterFrontStencilTexture();
  const boosterFrontStencilMat = new THREE.MeshStandardMaterial({
    map: boosterFrontStencilTex,
    roughness: 0.42,
    metalness: 0.24,
  });

  // Exact 45° black-on-Acid-Lime separation collar texture (circumference 11.69m / height 1.36m ≈ 8.6)
  const sepHazardTex = createSeamless45StripeTexture(MARATHON_PALETTE.carbon, MARATHON_PALETTE.acidLime, 0.42, 8.6, 1);
  const sepHazardMat = new THREE.MeshStandardMaterial({
    map: sepHazardTex,
    roughness: 0.34,
    metalness: 0.14,
  });

  // 7a. ONE SINGLE LARGE CENTRAL HEAVY PROPULSION THRUSTER NOZZLE BELL (y = 0.50..2.65m local)
  // Recessed dark-steel thrust bulkhead beneath the faceted octagonal lower booster
  const thrustBulkhead = new THREE.Mesh(
    createChamferedFrustumGeometry(3.64, 3.64, 3.92, 3.92, 0.66, 0.7, 0.68),
    darkSteelMat
  );
  thrustBulkhead.position.y = 2.02;
  thrustBulkhead.castShadow = true;
  thrustBulkhead.receiveShadow = true;
  rocketHullGroup.add(thrustBulkhead);

  const engineMountRing = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.38, 0.36, 24), gunmetalMat);
  engineMountRing.position.y = 2.02;
  rocketHullGroup.add(engineMountRing);

  // Single large heavy industrial parabolic thruster nozzle bell (r = 0.88 -> 1.54m, height = 1.60m)
  const singleBellProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.88, 2.12),
    new THREE.Vector2(1.1, 1.78),
    new THREE.Vector2(1.3, 1.36),
    new THREE.Vector2(1.46, 0.92),
    new THREE.Vector2(1.54, 0.52),
    new THREE.Vector2(1.44, 0.5),
    new THREE.Vector2(1.34, 0.9),
    new THREE.Vector2(0.8, 2.02),
  ];
  const singleMainBell = new THREE.Mesh(new THREE.LatheGeometry(singleBellProfile, 32), gunmetalMat);
  singleMainBell.castShadow = true;
  singleMainBell.receiveShadow = true;
  rocketHullGroup.add(singleMainBell);

  // 3 crisp external dark-steel cooling reinforcement rings + thick beveled nozzle exit collar
  for (const [ry, rr] of [
    [1.7, 1.15],
    [1.28, 1.35],
    [0.88, 1.48],
  ]) {
    const coolBand = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.048, 8, 32), darkSteelMat);
    coolBand.rotation.x = Math.PI / 2;
    coolBand.position.y = ry;
    rocketHullGroup.add(coolBand);
  }
  const bellExitLip = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.068, 10, 32), chromeMat);
  bellExitLip.rotation.x = Math.PI / 2;
  bellExitLip.position.y = 0.52;
  rocketHullGroup.add(bellExitLip);

  // Recessed glowing internal combustion chamber lining inside the single large nozzle bell
  const mainThroat = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.3, 1.24, 24), engineGlowMat);
  mainThroat.position.y = 1.28;
  rocketHullGroup.add(mainThroat);

  // 7b. TALL FACETED CHAMFERED-SQUARE / OCTAGONAL MATTE-CHARCOAL LOWER BOOSTER (y = 2.58..16.38m local)
  // 4 broad flat cardinal walls + 4 crisp 45° beveled corner faces with sharp flat-shaded architectural ridges!
  const boosterPrism = new THREE.Mesh(
    createChamferedFrustumGeometry(4.02, 4.02, 3.74, 3.74, 13.8, 0.68, 0.64),
    boosterFacetMat
  );
  boosterPrism.position.y = 2.58;
  boosterPrism.castShadow = true;
  boosterPrism.receiveShadow = true;
  rocketHullGroup.add(boosterPrism);

  // Flush vertical "DCON-01" stencil plate aligned cleanly to the sloped flat front (-Z) wall of the booster!
  const wallTilt = Math.atan2(0.14, 13.8);
  const frontStencilPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 11.8), boosterFrontStencilMat);
  frontStencilPlane.position.set(0, 9.48, -1.952);
  frontStencilPlane.rotation.set(wallTilt, Math.PI, 0);
  rocketHullGroup.add(frontStencilPlane);

  // Stepped dark-steel beveled transition collar bridging the faceted octagonal prism up into the hazard ring
  const interstageTransition = new THREE.Mesh(
    createChamferedFrustumGeometry(3.78, 3.78, 3.64, 3.64, 0.32, 0.68, 0.82),
    darkSteelMat
  );
  interstageTransition.position.y = 16.28;
  rocketHullGroup.add(interstageTransition);

  // 7c. Single Razor-Sharp True-45° Black-on-Acid-Lime Diagonal Hazard Separation Collar (y = 16.58..17.94m local)
  const sepCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.86, 1.87, 1.34, 28), sepHazardMat);
  sepCollar.position.y = 17.25;
  sepCollar.castShadow = true;
  rocketHullGroup.add(sepCollar);

  const sepTopRim = new THREE.Mesh(new THREE.CylinderGeometry(1.89, 1.89, 0.14, 28), darkSteelMat);
  sepTopRim.position.y = 17.94;
  rocketHullGroup.add(sepTopRim);

  // 7d. Tall Sleek Straight-to-Tapered Glossy Ceramic Chalk-White Upper Spacecraft Module (y = 17.96..25.16m local)
  // Crisp short lower bevel -> tall straight sleek hull walls (flush with booster!) -> clean conical-ogive upper taper!
  const fairingProfile: THREE.Vector2[] = [
    new THREE.Vector2(1.78, 17.96),
    new THREE.Vector2(1.95, 18.42),
    new THREE.Vector2(1.95, 20.35),
    new THREE.Vector2(1.91, 22.35),
    new THREE.Vector2(1.78, 23.38),
    new THREE.Vector2(1.6, 24.3),
    new THREE.Vector2(1.42, 25.16),
  ];
  const upperFairing = new THREE.Mesh(new THREE.LatheGeometry(fairingProfile, 32), glossyWhiteMat);
  upperFairing.castShadow = true;
  upperFairing.receiveShadow = true;
  rocketHullGroup.add(upperFairing);

  // Crisp subtle dark-steel separation seam ring where white upper hull meets orange nose cone
  const noseSeamRing = new THREE.Mesh(new THREE.TorusGeometry(1.425, 0.03, 8, 32), darkSteelMat);
  noseSeamRing.rotation.x = Math.PI / 2;
  noseSeamRing.position.y = 25.16;
  rocketHullGroup.add(noseSeamRing);

  // Subtle horizontal white-fairing panel seam groove near mid-lower wall
  const fairingMidSeam = new THREE.Mesh(new THREE.TorusGeometry(1.952, 0.015, 6, 32), concreteTrimMat);
  fairingMidSeam.rotation.x = Math.PI / 2;
  fairingMidSeam.position.y = 20.1;
  rocketHullGroup.add(fairingMidSeam);

  // Sleek Narrow Front-Arc-Only (115° centered on -Z!) Recessed Obsidian & Glowing Bio-Teal Telemetry Visor Slit
  const visorArc = Math.PI * 0.64;
  const visorStart = Math.PI - visorArc * 0.5;
  const visorBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(1.914, 1.934, 0.44, 22, 1, true, visorStart, visorArc),
    obsidianVisorMat
  );
  visorBezel.position.y = 22.05;
  rocketHullGroup.add(visorBezel);
  const visorTopLip = new THREE.Mesh(
    new THREE.CylinderGeometry(1.91, 1.918, 0.06, 22, 1, false, visorStart - 0.025, visorArc + 0.05),
    darkSteelMat
  );
  visorTopLip.position.y = 22.28;
  rocketHullGroup.add(visorTopLip);
  const visorBotLip = new THREE.Mesh(
    new THREE.CylinderGeometry(1.93, 1.938, 0.06, 22, 1, false, visorStart - 0.025, visorArc + 0.05),
    darkSteelMat
  );
  visorBotLip.position.y = 21.82;
  rocketHullGroup.add(visorBotLip);
  const opticArc = Math.PI * 0.56;
  const opticStart = Math.PI - opticArc * 0.5;
  const visorOptic = new THREE.Mesh(
    new THREE.CylinderGeometry(1.928, 1.94, 0.15, 20, 1, true, opticStart, opticArc),
    tealGlowMat
  );
  visorOptic.position.y = 22.05;
  rocketHullGroup.add(visorOptic);

  // 7e. Sleek Tapered Safety-Orange Nose Dome Cap + Delicate Pitot Spire (y = 25.16..29.66m local)
  const noseProfile: THREE.Vector2[] = [
    new THREE.Vector2(1.42, 25.16),
    new THREE.Vector2(1.2, 25.98),
    new THREE.Vector2(0.92, 26.82),
    new THREE.Vector2(0.6, 27.62),
    new THREE.Vector2(0.3, 28.28),
    new THREE.Vector2(0.14, 28.64),
    new THREE.Vector2(0.08, 28.76),
  ];
  const orangeNose = new THREE.Mesh(new THREE.LatheGeometry(noseProfile, 32), orangeBodyMat);
  orangeNose.castShadow = true;
  orangeNose.receiveShadow = true;
  rocketHullGroup.add(orangeNose);

  const noseCrownCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.19, 0.16, 16), darkSteelMat);
  noseCrownCap.position.y = 28.82;
  rocketHullGroup.add(noseCrownCap);
  const pitotNeedle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.052, 0.78, 10), chromeMat);
  pitotNeedle.position.y = 29.24;
  rocketHullGroup.add(pitotNeedle);
  const noseBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), noseBeaconMat);
  noseBeacon.position.y = 29.65;
  rocketHullGroup.add(noseBeacon);

  optimizeStaticGroup(rocketHullGroup, false);
  rocketGroup.add(rocketHullGroup);

  // 7f. 4 Heavy Flared Matte-Charcoal Corner Landing-Leg Buttresses (45°, 135°, 225°, 315°!)
  // Growing directly out of the taller booster's 4 beveled 45° corners so the single massive central thruster bell
  // sits proudly framed in the open center arch from Front, Side, Rear, and Hero 3/4!
  const legFinShape = new THREE.Shape();
  legFinShape.moveTo(-0.08, 0.65);
  legFinShape.lineTo(0.46, -0.4);
  legFinShape.lineTo(1.38, -4.68);
  legFinShape.lineTo(0.72, -4.68);
  legFinShape.lineTo(-0.08, -2.35);
  legFinShape.closePath();
  const legFinGeo = new THREE.ExtrudeGeometry(legFinShape, {
    depth: 0.82,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  legFinGeo.translate(0, 0, -0.41);
  // Rotate so shape +X points radially outward along +Z
  legFinGeo.rotateY(-Math.PI / 2);

  const landingLegPivots: THREE.Group[] = [];
  for (let li = 0; li < 4; li++) {
    const la = Math.PI / 4 + li * (Math.PI / 2);
    const legAnchor = new THREE.Group();
    // Anchored solidly inside the 45° corner bevel plane (d_corner ≈ 2.33m -> anchor at r = 2.12m)
    legAnchor.position.set(Math.sin(la) * 2.12, 5.38, Math.cos(la) * 2.12);
    legAnchor.rotation.y = la;

    const legPivot = new THREE.Group();
    // Heavy angular beveled matte-charcoal buttress fin blending seamlessly into the faceted booster corner
    const legMesh = new THREE.Mesh(legFinGeo, boosterFacetMat);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    legPivot.add(legMesh);

    // Chunky vertical dark-steel foot pylon & ankle collar connecting buttress tip down to landing pad
    const anklePylon = new THREE.Mesh(createRoundedBoxGeometry(0.58, 0.8, 0.64, 0.05, 2), gunmetalMat);
    anklePylon.position.set(0, -4.94, 1.14);
    anklePylon.castShadow = true;
    legPivot.add(anklePylon);

    // Inner diagonal structural hydraulic tie-strut bracing the ankle back into the lower thruster bulkhead
    const hA = new THREE.Vector3(0, -2.85, -0.2);
    const hB = new THREE.Vector3(0, -4.86, 1.02);
    const hD = hB.clone().sub(hA);
    const shockRod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, hD.length(), 10), chromeMat);
    shockRod.position.copy(hA).add(hB).multiplyScalar(0.5);
    shockRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hD.normalize());
    legPivot.add(shockRod);

    // Broad beveled dark-steel rectangular footpad seated flush on the inner concrete blast ring (r = 3.30m, local y = 0.00m)
    const footPad = new THREE.Mesh(createRoundedBoxGeometry(1.08, 0.22, 1.1, 0.06, 2), darkSteelMat);
    footPad.position.set(0, -5.27, 1.18);
    footPad.castShadow = true;
    footPad.receiveShadow = true;
    legPivot.add(footPad);

    legAnchor.add(legPivot);
    rocketGroup.add(legAnchor);
    landingLegPivots.push(legPivot);
  }

  // 7g. Multi-Layered Fiery Mach-Diamond Exhaust Plume (child of rocketGroup, scaled 1:1 in world meters!)
  const plumeGroup = new THREE.Group();
  plumeGroup.position.set(0, 0.55, 0);
  plumeGroup.visible = false;

  const plumeInnerGeo = new THREE.ConeGeometry(1.55, 20.0, 16, 1, true);
  plumeInnerGeo.rotateX(Math.PI);
  plumeInnerGeo.translate(0, -10.0, 0);
  const plumeInner = new THREE.Mesh(
    plumeInnerGeo,
    new THREE.MeshBasicMaterial({
      color: '#fff7d6',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  plumeGroup.add(plumeInner);

  const plumeOuterGeo = new THREE.ConeGeometry(2.6, 30.0, 18, 1, true);
  plumeOuterGeo.rotateX(Math.PI);
  plumeOuterGeo.translate(0, -15.0, 0);
  const plumeOuter = new THREE.Mesh(
    plumeOuterGeo,
    new THREE.MeshBasicMaterial({
      color: '#ff7b1c',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  plumeGroup.add(plumeOuter);

  const plumeHaloGeo = new THREE.ConeGeometry(3.8, 38.0, 18, 1, true);
  plumeHaloGeo.rotateX(Math.PI);
  plumeHaloGeo.translate(0, -19.0, 0);
  const plumeHalo = new THREE.Mesh(
    plumeHaloGeo,
    new THREE.MeshBasicMaterial({
      color: MARATHON_PALETTE.crimson,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  plumeGroup.add(plumeHalo);

  for (const [my, mr] of [
    [-4.4, 1.3],
    [-9.6, 1.0],
    [-14.8, 0.72],
  ]) {
    const mach = new THREE.Mesh(
      new THREE.SphereGeometry(mr, 10, 8),
      new THREE.MeshBasicMaterial({
        color: '#fffbeb',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mach.scale.set(1, 1.65, 1);
    mach.position.set(0, my, 0);
    plumeGroup.add(mach);
  }
  rocketGroup.add(plumeGroup);

  rocketGroup.traverse((child) => {
    child.frustumCulled = false;
  });
  group.add(rocketGroup);

  // --- 8. PAD BLAST-DEFLECTOR STEAM CLOUD & DYNAMIC ORBITAL GUIDANCE BEAM ---
  const blastCloudGroup = new THREE.Group();
  blastCloudGroup.userData.dynamic = true;
  blastCloudGroup.position.set(rocketX, apronTopY + 0.1, rocketZ);
  blastCloudGroup.scale.setScalar(2.25);
  blastCloudGroup.visible = false;

  const blastDiscMat = new THREE.MeshBasicMaterial({
    color: '#ff9e2c',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blastDisc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 24), blastDiscMat);
  blastDisc.rotation.x = -Math.PI / 2;
  blastDisc.position.y = 0.04;
  blastCloudGroup.add(blastDisc);

  const blastPuffs: Array<{ mesh: THREE.Mesh; angle: number; baseR: number; phase: number }> = [];
  const puffGeo = new THREE.DodecahedronGeometry(1.15, 1);
  for (let pi = 0; pi < 10; pi++) {
    const angle = (pi / 10) * Math.PI * 2 + (pi % 2) * 0.2;
    const puffMat = new THREE.MeshBasicMaterial({
      color: pi % 3 === 0 ? '#ffd7a8' : '#e2e8f0',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const puffMesh = new THREE.Mesh(puffGeo, puffMat);
    puffMesh.frustumCulled = false;
    blastCloudGroup.add(puffMesh);
    blastPuffs.push({
      mesh: puffMesh,
      angle,
      baseR: 1.55 + (pi % 3) * 0.45,
      phase: pi / 10,
    });
  }
  blastCloudGroup.traverse((child) => {
    child.frustumCulled = false;
  });
  group.add(blastCloudGroup);

  // Orbital guidance beam hidden by default so studio turnaround & idle silhouette stays 100% clean;
  // dynamically activated by renderer.ts when live uplink/launch beamOpacity > 0.01.
  const skyBeamMat = new THREE.MeshBasicMaterial({
    color: MARATHON_PALETTE.bioTeal,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const skyBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.44, 320, 16, 1, true), skyBeamMat);
  skyBeam.userData.dynamic = true;
  skyBeam.frustumCulled = false;
  skyBeam.visible = false;
  skyBeam.position.set(rocketX, 185.0, rocketZ);
  group.add(skyBeam);

  return {
    animPart: orbitalRingGroup,
    led: dconLed,
    orbitalRocketRig: {
      rocketGroup,
      baseX: rocketX,
      baseY: rocketBaseY,
      baseZ: rocketZ,
      clampPivots,
      landingLegPivots,
      plumeGroup,
      plumeInner,
      plumeOuter,
      plumeHalo,
      engineGlowMat,
      noseBeaconMat,
      blastCloudGroup,
      blastPuffs,
      blastDiscMat,
      skyBeam,
      skyBeamMat,
    },
  };
}
