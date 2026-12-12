/**
 * Headless spatial layout & exact OBB collision definitions for the Central Spire Complex
 * inside the Northern UESC Sector 07 Forward Base (`uesc_base`).
 *
 * Strictly zero Three.js or DOM imports so simulation, collision, combat LOS,
 * enemy navigation, and client 3D rendering all share identical geometry.
 */

import { UESC_BASE_CENTER_X, UESC_BASE_CENTER_Z } from './worldGen';

export const SPIRE_COMPLEX_X = UESC_BASE_CENTER_X - 6;
export const SPIRE_COMPLEX_Z = UESC_BASE_CENTER_Z - 26;

export interface SpireLocalBox {
  lx: number;
  lz: number;
  halfX: number;
  halfZ: number;
  minY: number;
  maxY: number;
  rotY?: number;
}

export interface SpireAnnexBuildingDef {
  id: string;
  code: string;
  subcode: string;
  /** Center relative to (SPIRE_COMPLEX_X, SPIRE_COMPLEX_Z) */
  lx: number;
  lz: number;
  width: number;  // X span
  depth: number;  // Z span
  height: number;
  accent: 'yellow' | 'cobalt' | 'orange' | 'lime' | 'teal';
  /** Which face(s) have a wide 3.4m enterable doorway */
  doors: Array<'north' | 'south' | 'east' | 'west'>;
  /** Decorative wall-mounted pipe manifold side */
  pipeSide?: 'west' | 'east' | 'south' | 'north';
  /** Has angled rooftop telemetry display monitors */
  hasRoofScreens?: boolean;
  /** Overgrown lush hedges & cascading vines on roof/walls */
  overgrown: boolean;
}

export interface SpireWallSegmentDef {
  id: string;
  lx: number;
  lz: number;
  length: number;
  thickness: number;
  height: number;
  rotY: number;
  style: 'white_cabinet' | 'concrete_parapet' | 'yellow_bulkhead';
  overgrown?: boolean;
  hasOverheadPoles?: boolean;
}

/**
 * 5 interconnected brutalist concrete buildings surrounding & tying directly into the Central Spire,
 * creating tight enclosed corridors, interior cover rooms, and overgrown walkable rooftops.
 */
export const SPIRE_ANNEX_BUILDINGS: SpireAnnexBuildingDef[] = [
  // West Yellow-Door Sub-Station ("A // 01") — directly below the massive overhead RDR gantry boom (Image 3 left!)
  {
    id: 'annex_west_a',
    code: 'A',
    subcode: 'SUB-STN // 01',
    lx: -24,
    lz: -1,
    width: 11.5,
    depth: 14.5,
    height: 5.4,
    accent: 'yellow',
    doors: ['east', 'south'],
    overgrown: true,
  },
  // East Pipe-Manifold Control Bunker ("R9K-03") — cobalt graphic stripe, exterior black pipes + rooftop displays (Image 3 right!)
  {
    id: 'annex_east_r9k',
    code: 'R9K-03',
    subcode: 'AC x 5878 // S-0',
    lx: 24,
    lz: 1,
    width: 12.5,
    depth: 15.5,
    height: 5.8,
    accent: 'cobalt',
    doors: ['west', 'south'],
    pipeSide: 'west',
    hasRoofScreens: true,
    overgrown: true,
  },
  // South-West Overgrown Gatehouse ("C-09") — encloses the southern approach into the West Gantry Corridor
  {
    id: 'annex_sw_gate',
    code: 'C-09',
    subcode: 'CHECKPOINT',
    lx: -20,
    lz: 21,
    width: 11.0,
    depth: 9.5,
    height: 4.8,
    accent: 'orange',
    doors: ['north', 'east'],
    overgrown: true,
  },
  // North-West Spire Generator Annex ("S-01") — frames the NW enclosed breezeway behind the Spire
  {
    id: 'annex_nw_s01',
    code: 'S-01',
    subcode: 'POWER CORE',
    lx: -15,
    lz: -22,
    width: 13.5,
    depth: 9.5,
    height: 5.4,
    accent: 'teal',
    doors: ['south', 'east'],
    pipeSide: 'south',
    overgrown: true,
  },
  // North-East Spire Telemetry Annex ("S-02") — frames the NE enclosed breezeway behind the Spire
  {
    id: 'annex_ne_s02',
    code: 'S-02',
    subcode: 'ARRAY OPS',
    lx: 16,
    lz: -22,
    width: 13.0,
    depth: 9.5,
    height: 5.4,
    accent: 'lime',
    doors: ['south', 'west'],
    hasRoofScreens: true,
    overgrown: true,
  },
];

/**
 * Enclosed brutalist corridor walls & perforated white cabinet monolith bays flanking the
 * South Cable-Trench Canyon (Image 4!), West Gantry Walkway (Image 3!), and East Pipe Alley.
 */
export const SPIRE_CORRIDOR_WALLS: SpireWallSegmentDef[] = [
  // --- South Cable-Trench Canyon Flanking White Perforated Cabinet Bays (Image 4!) ---
  // Left (West) canyon wall bays running from z = +10 to z = +31
  {
    id: 'cw_south_w1',
    lx: -9.8,
    lz: 14.5,
    length: 9.2,
    thickness: 2.2,
    height: 4.6,
    rotY: Math.PI / 2,
    style: 'white_cabinet',
    overgrown: true,
    hasOverheadPoles: true,
  },
  {
    id: 'cw_south_w2',
    lx: -9.8,
    lz: 25.5,
    length: 9.2,
    thickness: 2.2,
    height: 4.6,
    rotY: Math.PI / 2,
    style: 'white_cabinet',
    overgrown: true,
    hasOverheadPoles: true,
  },
  // Right (East) canyon wall bays running from z = +10 to z = +31 (thick cascading green moss curtains!)
  {
    id: 'cw_south_e1',
    lx: 10.6,
    lz: 14.5,
    length: 9.2,
    thickness: 2.2,
    height: 4.6,
    rotY: Math.PI / 2,
    style: 'white_cabinet',
    overgrown: true,
    hasOverheadPoles: true,
  },
  {
    id: 'cw_south_e2',
    lx: 10.6,
    lz: 25.5,
    length: 9.2,
    thickness: 2.2,
    height: 4.6,
    rotY: Math.PI / 2,
    style: 'white_cabinet',
    overgrown: true,
    hasOverheadPoles: true,
  },
  // South-East flanking concrete enclosure wall linking East canyon to R9K-03 bunker
  {
    id: 'cw_se_link',
    lx: 20.5,
    lz: 20.5,
    length: 11.5,
    thickness: 1.8,
    height: 4.2,
    rotY: 0,
    style: 'white_cabinet',
    overgrown: true,
  },
  // West corridor northern concrete parapet enclosing the path between A-01 and S-01
  {
    id: 'cw_nw_link',
    lx: -24.5,
    lz: -13.5,
    length: 8.5,
    thickness: 1.6,
    height: 4.4,
    rotY: Math.PI / 2,
    style: 'concrete_parapet',
    overgrown: true,
  },
  // East corridor northern concrete parapet enclosing the path between R9K-03 and S-02
  {
    id: 'cw_ne_link',
    lx: 25.5,
    lz: -13.0,
    length: 8.5,
    thickness: 1.6,
    height: 4.4,
    rotY: Math.PI / 2,
    style: 'concrete_parapet',
    overgrown: true,
  },
];

/**
 * Generates exact local OBB collision boxes for the entire Central Spire Complex:
 * - Spire stepped plinth & central shaft
 * - All 5 enterable annex buildings (perimeter walls split cleanly around 3.4m doorways + walkable rooftops)
 * - Enclosed corridor cabinet walls
 * - Twin waist-high white concrete Cable Trench curbs (Image 4!)
 * - Walk-under overhead RDR West Gantry Boom & East Pipe Transfer Bridge
 */
export function getUescSpireComplexLocalOBBs(): SpireLocalBox[] {
  const boxes: SpireLocalBox[] = [];

  // 1. Central Spire Core Plinth (16m x 16m, 3.6m high, walkable top) + Central Mast Base
  boxes.push({ lx: 0, lz: 0, halfX: 8.2, halfZ: 8.2, minY: -1.0, maxY: 3.65 });
  boxes.push({ lx: 0, lz: 0, halfX: 4.2, halfZ: 4.2, minY: 3.5, maxY: 36.0 });

  // S-03 overhanging orange power clamp head on South Spire face (walkable below, solid above y = 5.2)
  boxes.push({ lx: -2.0, lz: 9.2, halfX: 2.8, halfZ: 2.2, minY: 5.2, maxY: 9.8 });

  // 2. Twin Waist-High Concrete Cable Trench Curbs in South Canyon (Image 4: lx = -4.2 and lx = +0.2, lz = +8.5..+31)
  boxes.push({ lx: -4.4, lz: 19.8, halfX: 0.55, halfZ: 11.2, minY: 0, maxY: 1.18 });
  boxes.push({ lx: 0.4, lz: 19.8, halfX: 0.55, halfZ: 11.2, minY: 0, maxY: 1.18 });
  // Cable trench low floor cable bed (step-able over or jumpable)
  boxes.push({ lx: -2.0, lz: 19.8, halfX: 1.85, halfZ: 11.0, minY: 0, maxY: 0.52 });

  // 3. Overhead West RDR Gantry Boom & Support Pier (high walk-under clearance y = 7.4..12.2!)
  boxes.push({ lx: -12.5, lz: -1.5, halfX: 9.2, halfZ: 2.2, minY: 7.4, maxY: 11.8 });
  // Vertical gantry knee-brace pier beside the West walkway (clear walk-around)
  boxes.push({ lx: -15.8, lz: -5.8, halfX: 1.1, halfZ: 1.1, minY: 0, maxY: 8.0 });

  // 4. Overhead East Transfer Bridge spanning from Spire to R9K-03 (clear walk-under clearance y = 6.2..8.4!)
  boxes.push({ lx: 13.0, lz: 1.0, halfX: 7.8, halfZ: 2.4, minY: 6.2, maxY: 8.4 });

  // 5. All 5 Enterable Annex Buildings (split walls around 3.4m doorways + solid walkable roofs)
  const wallT = 0.55;
  const doorHalf = 1.75; // 3.5m wide clear doorway opening
  const doorTopY = 3.25;

  for (const b of SPIRE_ANNEX_BUILDINGS) {
    const hx = b.width * 0.5;
    const hz = b.depth * 0.5;

    // Walkable roof slab
    boxes.push({
      lx: b.lx,
      lz: b.lz,
      halfX: hx + 0.1,
      halfZ: hz + 0.1,
      minY: b.height - 0.55,
      maxY: b.height + 0.05,
    });

    // North & South walls (spanning X)
    for (const side of ['north', 'south'] as const) {
      const wz = b.lz + (side === 'north' ? -hz + wallT * 0.5 : hz - wallT * 0.5);
      if (b.doors.includes(side)) {
        const segLen = hx - doorHalf;
        if (segLen > 0.3) {
          boxes.push({ lx: b.lx - doorHalf - segLen * 0.5, lz: wz, halfX: segLen * 0.5, halfZ: wallT * 0.5, minY: 0, maxY: b.height });
          boxes.push({ lx: b.lx + doorHalf + segLen * 0.5, lz: wz, halfX: segLen * 0.5, halfZ: wallT * 0.5, minY: 0, maxY: b.height });
        }
        // Overhead doorway lintel
        boxes.push({ lx: b.lx, lz: wz, halfX: doorHalf + 0.1, halfZ: wallT * 0.5, minY: doorTopY, maxY: b.height });
      } else {
        boxes.push({ lx: b.lx, lz: wz, halfX: hx, halfZ: wallT * 0.5, minY: 0, maxY: b.height });
      }
    }

    // East & West walls (spanning Z)
    for (const side of ['west', 'east'] as const) {
      const wx = b.lx + (side === 'west' ? -hx + wallT * 0.5 : hx - wallT * 0.5);
      if (b.doors.includes(side)) {
        const segLen = hz - doorHalf;
        if (segLen > 0.3) {
          boxes.push({ lx: wx, lz: b.lz - doorHalf - segLen * 0.5, halfX: wallT * 0.5, halfZ: segLen * 0.5, minY: 0, maxY: b.height });
          boxes.push({ lx: wx, lz: b.lz + doorHalf + segLen * 0.5, halfX: wallT * 0.5, halfZ: segLen * 0.5, minY: 0, maxY: b.height });
        }
        // Overhead doorway lintel
        boxes.push({ lx: wx, lz: b.lz, halfX: wallT * 0.5, halfZ: doorHalf + 0.1, minY: doorTopY, maxY: b.height });
      } else {
        boxes.push({ lx: wx, lz: b.lz, halfX: wallT * 0.5, halfZ: hz, minY: 0, maxY: b.height });
      }
    }
  }

  // 6. Enclosed Corridor Flanking Cabinet Walls
  for (const cw of SPIRE_CORRIDOR_WALLS) {
    boxes.push({
      lx: cw.lx,
      lz: cw.lz,
      halfX: cw.length * 0.5,
      halfZ: cw.thickness * 0.5,
      minY: -0.5,
      maxY: cw.height,
      rotY: cw.rotY,
    });
  }

  return boxes;
}
