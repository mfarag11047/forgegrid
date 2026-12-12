/**
 * Headless spatial layout & exact OBB collision definitions for the Eastern DRN STN / NuCaloric
 * Elevated Catwalk Complex inside the Northern UESC Sector 07 Forward Base (`uesc_base`).
 *
 * Strictly zero Three.js or DOM imports so player traversal (auto-climbable stairs, walkable
 * multi-level catwalks, enterable elevated & lower buildings), enemy movement, gunfire cover,
 * Tactical Map rendering, and 3D meshes stay 100% synchronized.
 */

import { UESC_BASE_CENTER_X, UESC_BASE_CENTER_Z } from './worldGen';

export const DRN_COMPLEX_X = UESC_BASE_CENTER_X + 56;
export const DRN_COMPLEX_Z = UESC_BASE_CENTER_Z + 18;

export interface DrnLocalBox {
  lx: number;
  lz: number;
  halfX: number;
  halfZ: number;
  minY: number;
  maxY: number;
  rotY?: number;
}

export interface DrnStairFlightDef {
  id: string;
  /** Bottom step start in local (lx, lz) */
  startX: number;
  startZ: number;
  /** Top landing end in local (lx, lz) */
  endX: number;
  endZ: number;
  bottomY: number;
  topY: number;
  width: number;
  steps: number;
}

export interface DrnCatwalkDeckDef {
  id: string;
  lx: number;
  lz: number;
  width: number;  // X span
  depth: number;  // Z span
  y: number;      // Top walkable surface Y
  thickness: number;
  /** Which edges receive safety guardrails */
  rails: Array<'north' | 'south' | 'east' | 'west'>;
  /** Optional support pillars dropping to y = 0 at corners */
  hasPillars?: boolean;
  isHelipad?: boolean;
}

export interface DrnBuildingDef {
  id: string;
  code: string;
  subcode: string;
  lx: number;
  lz: number;
  width: number;
  depth: number;
  floorY: number;
  height: number; // Wall height above floorY
  style: 'drn_orange' | 'annex_orange' | 'cobalt_nu' | 'black_nu' | 'under_bay' | 'black_tower';
  doors: Array<{
    side: 'north' | 'south' | 'east' | 'west';
    /** Offset along the wall from center (0 = centered) */
    offset?: number;
    width?: number;
  }>;
  enterable: boolean;
}

/**
 * Multi-level elevated Signal-Orange catwalk & balcony network (y = 3.6m main grid + y = 6.0m DRN balcony).
 */
export const DRN_CATWALK_DECKS: DrnCatwalkDeckDef[] = [
  // 1. Main North-South Elevated Spine Catwalk (y = 3.6m) running across the whole eastern yard
  {
    id: 'cw_main_spine',
    lx: -8,
    lz: 4,
    width: 3.8,
    depth: 42.0,
    y: 3.6,
    thickness: 0.42,
    rails: ['west', 'east'],
    hasPillars: true,
  },
  // 2. West Branch Catwalk (y = 3.6m) leading out to the cantilevered Signal-Orange Helipad deck
  {
    id: 'cw_west_branch',
    lx: -17.5,
    lz: 5.0,
    width: 15.5,
    depth: 3.6,
    y: 3.6,
    thickness: 0.42,
    rails: ['north', 'south'],
    hasPillars: true,
  },
  // 3. Cantilevered Signal-Orange Helipad / Cargo Landing Pad (y = 3.6m, flanked by giant Bio-Teal pontoons!)
  {
    id: 'cw_west_helipad',
    lx: -29.5,
    lz: 5.0,
    width: 11.5,
    depth: 10.5,
    y: 3.6,
    thickness: 0.52,
    rails: ['north', 'west', 'south'],
    hasPillars: true,
    isHelipad: true,
  },
  // 4. East Branch Catwalk (y = 3.6m) crossing directly above the Bio-Teal lower supply yard toward Cobalt NuCaloric
  {
    id: 'cw_east_branch',
    lx: 6.0,
    lz: 10.0,
    width: 24.5,
    depth: 3.4,
    y: 3.6,
    thickness: 0.42,
    rails: ['north', 'south'],
    hasPillars: true,
  },
  // 5. Upper Elevated DRN STN Front/South Balcony Deck (y = 6.0m) serving both glowing upper doorways
  {
    id: 'cw_drn_balcony_s',
    lx: 4.9,
    lz: -1.7,
    width: 23.0,
    depth: 3.0,
    y: 6.0,
    thickness: 0.44,
    rails: ['south', 'east'],
    hasPillars: false,
  },
  // 6. Upper Elevated DRN STN West Side Balcony (y = 6.0m) linking stair landing to West doorway
  {
    id: 'cw_drn_balcony_w',
    lx: -5.3,
    lz: -10.2,
    width: 2.6,
    depth: 14.0,
    y: 6.0,
    thickness: 0.44,
    rails: ['west', 'north'],
    hasPillars: false,
  },
  // 7. Mid-Level Landing Platform off Main Spine feeding the upper DRN stairs (y = 3.6m)
  {
    id: 'cw_spine_stair_pad',
    lx: -4.85,
    lz: 5.0,
    width: 2.7,
    depth: 3.4,
    y: 3.6,
    thickness: 0.42,
    rails: ['south', 'east'],
    hasPillars: true,
  },
  // 8. Bridge connecting Matte-Black 'nU' Building roof (y = 3.6m) cleanly onto Main Spine Catwalk
  {
    id: 'cw_black_nu_bridge',
    lx: -11.3,
    lz: -8.0,
    width: 3.2,
    depth: 4.4,
    y: 3.6,
    thickness: 0.42,
    rails: ['north'],
    hasPillars: false,
  },
  // 9. Mid-Level East Annex Landing Deck (y = 4.2m) outside the '1 // NuCaloric' orange side annex
  {
    id: 'cw_east_annex_deck',
    lx: 20.0,
    lz: 0.5,
    width: 10.5,
    depth: 4.0,
    y: 4.2,
    thickness: 0.42,
    rails: ['south', 'east'],
    hasPillars: true,
  },
];

/**
 * 5 Smooth Auto-Climbable Stair Flights (step rise ~0.24–0.26m <= STEP_TOLERANCE 0.42m):
 * - South tarmac entry up to Main Spine (0 -> 3.6m)
 * - Main Spine up to DRN STN Upper Balcony (3.6 -> 6.0m)
 * - East Branch Catwalk down to ground yard beside Cobalt NuCaloric (0 -> 3.6m)
 * - Matte-black 'nU' Building exterior angled stairs up to West Catwalk roof level (0 -> 3.6m)
 * - East Annex Deck down to ground courtyard (0 -> 4.2m)
 */
export const DRN_STAIR_FLIGHTS: DrnStairFlightDef[] = [
  // 1. South Ground Entry Stairs -> Main Spine Catwalk (climbing North)
  {
    id: 'st_south_entry',
    startX: -8.0,
    startZ: 32.5,
    endX: -8.0,
    endZ: 25.0,
    bottomY: 0,
    topY: 3.6,
    width: 3.2,
    steps: 14,
  },
  // 2. Main Spine Side Landing (y=3.6) -> DRN STN Upper Balcony (y=6.0) (climbing North with 100% clear headroom!)
  {
    id: 'st_drn_upper',
    startX: -4.85,
    startZ: 3.3,
    endX: -4.85,
    endZ: -0.2,
    bottomY: 3.6,
    topY: 6.0,
    width: 2.5,
    steps: 10,
  },
  // 3. East Ground Yard -> East Branch Catwalk (climbing West right beside Cobalt NuCaloric!)
  {
    id: 'st_east_ground',
    startX: 25.2,
    startZ: 10.0,
    endX: 18.2,
    endZ: 10.0,
    bottomY: 0,
    topY: 3.6,
    width: 2.8,
    steps: 14,
  },
  // 4. Ground Yard -> Matte-Black 'nU' Building Roof / Bridge (climbing North along black 'nU' east flank!)
  {
    id: 'st_black_nu',
    startX: -11.4,
    startZ: 1.6,
    endX: -11.4,
    endZ: -5.8,
    bottomY: 0,
    topY: 3.6,
    width: 2.4,
    steps: 14,
  },
  // 5. East Courtyard -> East Annex '1 // NuCaloric' Landing (climbing North)
  {
    id: 'st_east_annex',
    startX: 23.0,
    startZ: 8.0,
    endX: 23.0,
    endZ: 2.5,
    bottomY: 0,
    topY: 4.2,
    width: 2.6,
    steps: 16,
  },
];

/**
 * Hero Elevated DRN STN Building, attached East Annex, and Smaller Lower Buildings
 * tucked underneath & flanking the Signal-Orange catwalk network (Images 2 & 3).
 */
export const DRN_BUILDINGS: DrnBuildingDef[] = [
  // 1. HERO ELEVATED BUILDING: Giant Signal Orange '2 // DRN STN' Command Hull (y = 6.0..14.5m, fully enterable!)
  {
    id: 'drn_main_upper',
    code: '2',
    subcode: 'DRN STN // nU',
    lx: 6.0,
    lz: -10.2,
    width: 20.0,
    depth: 14.0,
    floorY: 6.0,
    height: 8.4,
    style: 'drn_orange',
    doors: [
      { side: 'south', offset: -4.2, width: 3.2 },
      { side: 'south', offset: 4.8, width: 3.2 },
      { side: 'west', offset: 1.0, width: 3.2 },
    ],
    enterable: true,
  },
  // 2. Ground-Floor Under-Station Security Bay ('4 // DRN STN') directly underneath the eastern side of the orange giant!
  {
    id: 'drn_lower_underbay',
    code: '4',
    subcode: 'DRN STN // OPS',
    lx: 10.5,
    lz: -10.2,
    width: 11.0,
    depth: 11.0,
    floorY: 0,
    height: 5.4,
    style: 'under_bay',
    doors: [
      { side: 'south', offset: 0, width: 3.4 },
      { side: 'west', offset: 0, width: 3.2 },
    ],
    enterable: true,
  },
  // 3. Attached Stepped East Orange Annex ('1 // NuCaloric', y = 4.2..10.4m, enterable from East Annex Deck!)
  {
    id: 'drn_east_annex',
    code: '1',
    subcode: 'NuCaloric',
    lx: 21.5,
    lz: -8.2,
    width: 11.0,
    depth: 13.5,
    floorY: 4.2,
    height: 6.2,
    style: 'annex_orange',
    doors: [{ side: 'south', offset: -1.5, width: 3.0 }],
    enterable: true,
  },
  // 4. Lower Building — Iconic Cobalt-Blue 'NuCaloric' Ops Building (Image 3 foreground-right, enterable!)
  {
    id: 'drn_cobalt_nu',
    code: 'nU',
    subcode: 'NuCaloric',
    lx: 14.5,
    lz: 20.0,
    width: 13.0,
    depth: 11.0,
    floorY: 0,
    height: 5.0,
    style: 'cobalt_nu',
    doors: [
      { side: 'west', offset: 0, width: 3.4 },
      { side: 'north', offset: -2.0, width: 3.2 },
    ],
    enterable: true,
  },
  // 5. Lower Building — Matte-Black 'nU' Modular Building (roof flush at y = 3.6m with West Catwalk! Image 2 left!)
  {
    id: 'drn_black_nu',
    code: 'nU',
    subcode: 'STORAGE // 09',
    lx: -19.5,
    lz: -9.5,
    width: 13.5,
    depth: 7.5,
    floorY: 0,
    height: 3.6,
    style: 'black_nu',
    doors: [
      { side: 'south', offset: 0, width: 3.2 },
      { side: 'east', offset: 0, width: 3.0 },
    ],
    enterable: true,
  },
  // 6. Lower Building — Under-Catwalk Supply Shelter A (tucked directly beneath East Branch Catwalk, Bio-Teal tarp roof!)
  {
    id: 'drn_under_shelter_a',
    code: '425',
    subcode: 'DEPOT A',
    lx: 1.5,
    lz: 3.0,
    width: 10.0,
    depth: 6.4,
    floorY: 0,
    height: 2.8,
    style: 'under_bay',
    doors: [
      { side: 'south', offset: 0, width: 3.4 },
      { side: 'west', offset: 0, width: 3.0 },
    ],
    enterable: true,
  },
  // 7. Lower Building — Under-Catwalk Supply Shelter B (tucked right underneath the South-East catwalk span!)
  {
    id: 'drn_under_shelter_b',
    code: '587',
    subcode: 'DEPOT B',
    lx: 0.5,
    lz: 16.5,
    width: 9.0,
    depth: 6.2,
    floorY: 0,
    height: 2.8,
    style: 'under_bay',
    doors: [
      { side: 'north', offset: 0, width: 3.2 },
      { side: 'west', offset: 0, width: 3.0 },
    ],
    enterable: true,
  },
  // 8 & 9. Twin Dark-Carbon Monolith Silo Towers ('1' & '2', Image 2 center-left / Image 3 top-center)
  {
    id: 'drn_tower_1',
    code: '1',
    subcode: 'SILO',
    lx: -11.5,
    lz: -22.5,
    width: 6.2,
    depth: 6.2,
    floorY: 0,
    height: 8.4,
    style: 'black_tower',
    doors: [],
    enterable: false,
  },
  {
    id: 'drn_tower_2',
    code: '2',
    subcode: 'nU',
    lx: -19.5,
    lz: -22.5,
    width: 6.2,
    depth: 6.2,
    floorY: 0,
    height: 8.4,
    style: 'black_tower',
    doors: [],
    enterable: false,
  },
];

/** Giant Bio-Teal pressurized capsule pontoons nestled around the cantilevered West Helipad (Image 3 left). */
export const DRN_TEAL_PONTOONS: Array<{ lx: number; lz: number; rotY: number }> = [
  { lx: -29.5, lz: 12.2, rotY: 0 },
  { lx: -21.5, lz: 12.2, rotY: 0 },
  { lx: -29.5, lz: -2.2, rotY: 0 },
];

/**
 * Generates exact local OBB collision volumes for the entire Eastern DRN STN Complex:
 * - Walkable catwalk decks & guardrails (with full walk-under clearance!)
 * - Auto-climbable stepped stair flights (`stepRise <= 0.27m`)
 * - All enterable buildings (floor slabs, walkable roofs, and split walls around wide doorways)
 * - Support piers, twin monolith towers & Bio-Teal helipad pontoons
 */
export function getUescDrnComplexLocalOBBs(): DrnLocalBox[] {
  const boxes: DrnLocalBox[] = [];

  // 1. Walkable Catwalk Decks & Balconies (thin deck slab so players & enemies walk cleanly underneath!)
  for (const d of DRN_CATWALK_DECKS) {
    boxes.push({
      lx: d.lx,
      lz: d.lz,
      halfX: d.width * 0.5,
      halfZ: d.depth * 0.5,
      minY: d.y - d.thickness,
      maxY: d.y,
    });
  }

  // 2. Auto-Climbable Stair Steps (matching exact 3D step geometry!)
  for (const st of DRN_STAIR_FLIGHTS) {
    const dx = st.endX - st.startX;
    const dz = st.endZ - st.startZ;
    const horizLen = Math.hypot(dx, dz);
    const stepLen = horizLen / st.steps;
    const stepRise = (st.topY - st.bottomY) / st.steps;
    const dirX = dx / horizLen;
    const dirZ = dz / horizLen;
    const isAlongX = Math.abs(dirX) > Math.abs(dirZ);

    for (let i = 0; i < st.steps; i++) {
      const frac = (i + 0.5) / st.steps;
      const sx = st.startX + dx * frac;
      const sz = st.startZ + dz * frac;
      const topY = st.bottomY + (i + 1) * stepRise;
      boxes.push({
        lx: sx,
        lz: sz,
        halfX: isAlongX ? stepLen * 0.58 : st.width * 0.5,
        halfZ: isAlongX ? st.width * 0.5 : stepLen * 0.58,
        minY: Math.max(0, topY - 0.65),
        maxY: topY,
      });
    }
  }

  // 3. Enterable & Solid Buildings (exact doorway openings + walkable floors & roofs!)
  const wallT = 0.52;
  const doorTopH = 3.25;

  for (const b of DRN_BUILDINGS) {
    const hx = b.width * 0.5;
    const hz = b.depth * 0.5;

    if (!b.enterable) {
      boxes.push({
        lx: b.lx,
        lz: b.lz,
        halfX: hx,
        halfZ: hz,
        minY: b.floorY,
        maxY: b.floorY + b.height,
      });
      continue;
    }

    // Elevated floor slab (for buildings above y = 0)
    if (b.floorY > 0.1) {
      boxes.push({
        lx: b.lx,
        lz: b.lz,
        halfX: hx,
        halfZ: hz,
        minY: b.floorY - 0.55,
        maxY: b.floorY,
      });
    }

    // Walkable roof slab
    boxes.push({
      lx: b.lx,
      lz: b.lz,
      halfX: hx + 0.08,
      halfZ: hz + 0.08,
      minY: b.floorY + b.height - 0.48,
      maxY: b.floorY + b.height,
    });

    // Helper to split a horizontal wall interval [-halfSpan, +halfSpan] around 0..N doorways
    const addSplitWall = (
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
      for (const dr of sideDoors) {
        if (dr.min > cursor + 0.2) {
          const segHalf = (dr.min - cursor) * 0.5;
          const segMid = centerAlong + cursor + segHalf;
          boxes.push({
            lx: isNS ? segMid : fixedCoord,
            lz: isNS ? fixedCoord : segMid,
            halfX: isNS ? segHalf : wallT * 0.5,
            halfZ: isNS ? wallT * 0.5 : segHalf,
            minY: b.floorY,
            maxY: b.floorY + b.height,
          });
        }
        // Overhead doorway lintel (if building wall extends above doorway height)
        if (b.height > doorTopH + 0.2) {
          const dHalf = (dr.max - dr.min) * 0.5;
          const dMid = centerAlong + (dr.min + dr.max) * 0.5;
          boxes.push({
            lx: isNS ? dMid : fixedCoord,
            lz: isNS ? fixedCoord : dMid,
            halfX: isNS ? dHalf + 0.1 : wallT * 0.5,
            halfZ: isNS ? wallT * 0.5 : dHalf + 0.1,
            minY: b.floorY + doorTopH,
            maxY: b.floorY + b.height,
          });
        }
        cursor = Math.max(cursor, dr.max);
      }
      if (halfSpan > cursor + 0.2) {
        const segHalf = (halfSpan - cursor) * 0.5;
        const segMid = centerAlong + cursor + segHalf;
        boxes.push({
          lx: isNS ? segMid : fixedCoord,
          lz: isNS ? fixedCoord : segMid,
          halfX: isNS ? segHalf : wallT * 0.5,
          halfZ: isNS ? wallT * 0.5 : segHalf,
          minY: b.floorY,
          maxY: b.floorY + b.height,
        });
      }
    };

    addSplitWall('north', b.lz - hz + wallT * 0.5, b.lx, hx);
    addSplitWall('south', b.lz + hz - wallT * 0.5, b.lx, hx);
    addSplitWall('west', b.lx - hx + wallT * 0.5, b.lz, hz);
    addSplitWall('east', b.lx + hx - wallT * 0.5, b.lz, hz);
  }

  // 4. Support Stilts under Elevated DRN STN West Side & East Annex (clear walk-under spaces!)
  for (const [sx, sz, h] of [
    [-2.8, -15.6, 5.8],
    [-2.8, -4.6, 5.8],
    [25.5, -13.5, 4.2],
    [25.5, -2.5, 4.2],
  ]) {
    boxes.push({ lx: sx, lz: sz, halfX: 0.9, halfZ: 0.9, minY: 0, maxY: h });
  }

  // 5. Giant Bio-Teal Helipad Pontoons
  for (const p of DRN_TEAL_PONTOONS) {
    boxes.push({
      lx: p.lx,
      lz: p.lz,
      halfX: 3.4,
      halfZ: 1.65,
      rotY: p.rotY,
      minY: 0,
      maxY: 3.2,
    });
  }

  return boxes;
}
