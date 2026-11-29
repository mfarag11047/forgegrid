/**
 * Headless spatial layout & exact OBB collision definitions for the monumental
 * Marathon Outpost-inspired 3-pronged **UESC Pinwheel Base** centerpiece at Sector 07 (`X=24, Z=-655`).
 *
 * Strictly zero Three.js or DOM imports so simulation, player/enemy collision, gunfire LOS,
 * jetpack roof traversal, Tactical World Map rendering, and 3D meshes share identical geometry.
 */

export const PINWHEEL_CENTER_X = 24;
export const PINWHEEL_CENTER_Z = -655;

/** Ground clearance beneath all 3 soaring cantilevered arms (walk-under height for players, units & factories). */
export const PINWHEEL_ARM_BOTTOM_Y = 9.6;
/** Vertical structural thickness of each cantilevered monolithic cobalt arm (`9.6m -> 20.6m`). */
export const PINWHEEL_ARM_HEIGHT = 11.0;
export const PINWHEEL_ARM_TOP_Y = PINWHEEL_ARM_BOTTOM_Y + PINWHEEL_ARM_HEIGHT;

/** Horizontal reach from Pinwheel center to each arm's squared-off optical sensor array tip (m). */
export const PINWHEEL_ARM_LENGTH = 66.0;
/** Inner root width where each arm meets the central hub (m). */
export const PINWHEEL_ARM_ROOT_WIDTH = 15.2;
/** Outer tapered tip width at the optical sensor array end-cap (m). */
export const PINWHEEL_ARM_TIP_WIDTH = 10.6;

/** Height of the 3 monumental orbital-tether sky-pylons rising from the Pinwheel hub (m). */
export const PINWHEEL_PYLON_HEIGHT = 122.0;

/** Radius of the grounded dark-carbon / cobalt central rotary pedestal under the hub (m). */
export const PINWHEEL_PEDESTAL_RADIUS = 13.5;

export interface PinwheelArmDef {
  id: 'drone_wing' | 'north_wing' | 'command_wing';
  label: string;
  code: string;
  /** Direction angle in XZ plane (`dx = cos(angle), dz = sin(angle)`), matching Marathon Outpost top-down orientation. */
  angle: number;
  length: number;
  rootWidth: number;
  tipWidth: number;
}

/**
 * 3-pronged tri-symmetric Pinwheel wings matching the Marathon Outpost top-down footprint:
 * - West (`DRONE WING`): ~175° (pointing nearly due West, slightly tilted north)
 * - Northeast (`ORIENTATION WING`): -60° (pointing North-Northeast)
 * - Southeast (`COMMAND WING`): +60° (pointing South-Southeast)
 */
export const PINWHEEL_ARMS: readonly PinwheelArmDef[] = [
  {
    id: 'drone_wing',
    label: 'DRONE WING',
    code: 'U73-W',
    angle: Math.PI - 0.08, // ~175.4° (West / slightly WNW)
    length: PINWHEEL_ARM_LENGTH,
    rootWidth: PINWHEEL_ARM_ROOT_WIDTH,
    tipWidth: PINWHEEL_ARM_TIP_WIDTH,
  },
  {
    id: 'north_wing',
    label: 'ORIENTATION WING',
    code: 'U73-N',
    angle: -Math.PI / 3, // -60° (NNE)
    length: PINWHEEL_ARM_LENGTH,
    rootWidth: PINWHEEL_ARM_ROOT_WIDTH,
    tipWidth: PINWHEEL_ARM_TIP_WIDTH,
  },
  {
    id: 'command_wing',
    label: 'COMMAND WING',
    code: 'U73-S',
    angle: Math.PI / 3, // +60° (SSE)
    length: PINWHEEL_ARM_LENGTH,
    rootWidth: PINWHEEL_ARM_ROOT_WIDTH,
    tipWidth: PINWHEEL_ARM_TIP_WIDTH,
  },
] as const;

export interface PinwheelPylonDef {
  id: string;
  /** Offset from Pinwheel center in world X, Z */
  lx: number;
  lz: number;
  /** Facing angle around Y */
  angle: number;
  width: number;
  depth: number;
  height: number;
}

/** 3 soaring vertical cobalt tether pylons rising cleanly from the inner hub shoulders between the 3 arms. */
export const PINWHEEL_PYLONS: readonly PinwheelPylonDef[] = [0, 1, 2].map((i) => {
  // Position each pylon on the shoulder bisecting two adjacent arms (offset ~12.2m from center)
  const a0 = PINWHEEL_ARMS[i].angle;
  const a1 = PINWHEEL_ARMS[(i + 1) % 3].angle;
  const bx = Math.cos(a0) + Math.cos(a1);
  const bz = Math.sin(a0) + Math.sin(a1);
  const ang = Math.atan2(bz, bx);
  const r = 11.4;
  return {
    id: `pinwheel_pylon_${i}`,
    lx: Math.cos(ang) * r,
    lz: Math.sin(ang) * r,
    angle: ang,
    width: 3.6,
    depth: 2.6,
    height: PINWHEEL_PYLON_HEIGHT,
  };
});

export interface PinwheelWorldOBB {
  cx: number;
  cz: number;
  halfX: number;
  halfZ: number;
  rotY: number;
  minY: number;
  maxY: number;
}

/**
 * Generates exact headless world-space OBB colliders for the Pinwheel centerpiece:
 * - Grounded central rotary pedestal (`y = 0..10.2m`)
 * - Central elevated tri-hub core (`y = 9.4..22.6m`)
 * - All 3 cantilevered arms segmented into 3 tapered walk-under / roof-landable OBB spans (`y = 9.6..20.6m`)
 * - All 3 towering sky-pylon shafts (`y = 10.0..122.0m`)
 */
export function getUescPinwheelWorldOBBs(baseY = 0): PinwheelWorldOBB[] {
  const boxes: PinwheelWorldOBB[] = [];

  // 1. Grounded central cylindrical/octagonal mechanical pedestal (y = 0..10.2m)
  boxes.push({
    cx: PINWHEEL_CENTER_X,
    cz: PINWHEEL_CENTER_Z,
    halfX: 11.8,
    halfZ: 11.8,
    rotY: 0,
    minY: baseY - 1.0,
    maxY: baseY + 10.2,
  });
  boxes.push({
    cx: PINWHEEL_CENTER_X,
    cz: PINWHEEL_CENTER_Z,
    halfX: 11.8,
    halfZ: 11.8,
    rotY: Math.PI / 4,
    minY: baseY - 1.0,
    maxY: baseY + 10.2,
  });

  // 2. Elevated central tri-hub core block (y = 9.4..22.8m)
  boxes.push({
    cx: PINWHEEL_CENTER_X,
    cz: PINWHEEL_CENTER_Z,
    halfX: 14.8,
    halfZ: 14.8,
    rotY: 0,
    minY: baseY + PINWHEEL_ARM_BOTTOM_Y - 0.2,
    maxY: baseY + PINWHEEL_ARM_TOP_Y + 2.2,
  });
  boxes.push({
    cx: PINWHEEL_CENTER_X,
    cz: PINWHEEL_CENTER_Z,
    halfX: 14.8,
    halfZ: 14.8,
    rotY: Math.PI / 4,
    minY: baseY + PINWHEEL_ARM_BOTTOM_Y - 0.2,
    maxY: baseY + PINWHEEL_ARM_TOP_Y + 2.2,
  });

  // 3. Three colossal cantilevered monolithic wings (walkable underneath at y < 9.6m, landable on roof at y = 20.6m!)
  const innerStart = 12.0;
  const segCount = 3;
  for (const arm of PINWHEEL_ARMS) {
    const dx = Math.cos(arm.angle);
    const dz = Math.sin(arm.angle);
    // In Three.js local space, box local +X maps to (cos(rotY), -sin(rotY)) -> rotY = -arm.angle!
    const rotY = -arm.angle;
    const span = arm.length - innerStart;
    const segLen = span / segCount;

    for (let s = 0; s < segCount; s++) {
      const rMid = innerStart + (s + 0.5) * segLen;
      const frac = (rMid - innerStart) / span;
      const w = arm.rootWidth + (arm.tipWidth - arm.rootWidth) * frac;
      boxes.push({
        cx: PINWHEEL_CENTER_X + dx * rMid,
        cz: PINWHEEL_CENTER_Z + dz * rMid,
        halfX: segLen * 0.5 + 0.25,
        halfZ: w * 0.5,
        rotY,
        minY: baseY + PINWHEEL_ARM_BOTTOM_Y,
        maxY: baseY + PINWHEEL_ARM_TOP_Y,
      });
    }
  }

  // 4. Three soaring sky-pylon shafts
  for (const p of PINWHEEL_PYLONS) {
    boxes.push({
      cx: PINWHEEL_CENTER_X + p.lx,
      cz: PINWHEEL_CENTER_Z + p.lz,
      halfX: p.width * 0.5,
      halfZ: p.depth * 0.5,
      rotY: -p.angle,
      minY: baseY + PINWHEEL_ARM_BOTTOM_Y,
      maxY: baseY + p.height,
    });
  }

  return boxes;
}

/**
 * Returns the clean 2D world-space footprint polygon of one Pinwheel arm (4 corners) for Tactical Map drawing.
 */
export function getPinwheelArmPolygonXZ(arm: PinwheelArmDef): Array<[number, number]> {
  const dx = Math.cos(arm.angle);
  const dz = Math.sin(arm.angle);
  const px = -dz;
  const pz = dx;
  const r0 = 10.0;
  const r1 = arm.length;
  const hw0 = arm.rootWidth * 0.5;
  const hw1 = arm.tipWidth * 0.5;
  return [
    [PINWHEEL_CENTER_X + dx * r0 + px * hw0, PINWHEEL_CENTER_Z + dz * r0 + pz * hw0],
    [PINWHEEL_CENTER_X + dx * r1 + px * hw1, PINWHEEL_CENTER_Z + dz * r1 + pz * hw1],
    [PINWHEEL_CENTER_X + dx * r1 - px * hw1, PINWHEEL_CENTER_Z + dz * r1 - pz * hw1],
    [PINWHEEL_CENTER_X + dx * r0 - px * hw0, PINWHEEL_CENTER_Z + dz * r0 - pz * hw0],
  ];
}
