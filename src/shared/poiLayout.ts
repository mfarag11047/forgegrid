import { getTerrainHeight, OutpostDef } from './worldGen';

export interface LocalBoxDef {
  lx: number;
  lz: number;
  halfX: number;
  halfZ: number;
  minY: number;
  maxY: number;
  rotOffset?: number;
  /** If true, this collider belongs to an automatic proximity sliding door */
  isSlidingDoor?: boolean;
}

export interface PoiDoorTrigger {
  id: string;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export const POI_DOOR_TRIGGER_RADIUS = 5.2;
export const POI_ROOF_Y = 3.84;

/**
 * Single source of truth for the physical layout of every enterable Marathon POI facility
 * (walls, doorway, animated sliding doors, interior consoles, 16-step walkable exterior staircase,
 * elevated cantilevered catwalk, safety railings, exterior crates & hydro pontoons).
 * Shared identically by both the 3D builder (chunkStreamer.ts) and physics (collision.ts).
 */
export function getPoiLocalBoxes(op: OutpostDef): LocalBoxDef[] {
  const boxes: LocalBoxDef[] = [];

  // --- 1. Ground Floor Walls (Room: x = -6..+6, z = -6..+2, height = 3.84m) ---
  // Back solid wall (z = -6)
  boxes.push({ lx: 0, lz: -6.0, halfX: 6.15, halfZ: 0.22, minY: 0, maxY: POI_ROOF_Y });
  // Left wall with panoramic window (x = -6)
  boxes.push({ lx: -6.0, lz: -2.0, halfX: 0.22, halfZ: 4.15, minY: 0, maxY: POI_ROOF_Y });
  // Right wall with panoramic window (x = +6)
  boxes.push({ lx: 6.0, lz: -2.0, halfX: 0.22, halfZ: 4.15, minY: 0, maxY: POI_ROOF_Y });

  // Front wall split around the 3.0m center sliding-door opening (x = -1.5..+1.5)
  boxes.push({ lx: -3.85, lz: 2.0, halfX: 2.35, halfZ: 0.24, minY: 0, maxY: POI_ROOF_Y });
  boxes.push({ lx: 3.85, lz: 2.0, halfX: 2.35, halfZ: 0.24, minY: 0, maxY: POI_ROOF_Y });
  // Doorway overhead lintel (y = 3.0..3.84)
  boxes.push({ lx: 0, lz: 2.0, halfX: 1.6, halfZ: 0.24, minY: 3.0, maxY: POI_ROOF_Y });

  // Automatic proximity sliding door barrier (opens smoothly when player approaches!)
  boxes.push({
    lx: 0,
    lz: 2.0,
    halfX: 1.5,
    halfZ: 0.14,
    minY: 0,
    maxY: 3.0,
    isSlidingDoor: true,
  });

  // --- 2. Second-Floor Rooftop Deck & Cantilevered Front Catwalk (y = 3.72..3.96) ---
  boxes.push({ lx: 0, lz: -1.1, halfX: 6.3, halfZ: 5.2, minY: 3.68, maxY: POI_ROOF_Y + 0.12 });

  // --- 3. Walkable Exterior Steel Staircase (x = +6.3..+8.5, rising from z = +4.4 to z = -1.6) ---
  const stepCount = 16;
  const totalRise = POI_ROOF_Y + 0.12;
  const stepRise = totalRise / stepCount; // 0.2475m per step (auto-climbable smoothly!)
  const startZ = 4.4;
  const endZ = -1.6;
  const stepDepth = (startZ - endZ) / stepCount; // 0.375m

  for (let i = 0; i < stepCount; i++) {
    const sz = startZ - (i + 0.5) * stepDepth;
    const topY = (i + 1) * stepRise;
    boxes.push({
      lx: 7.4,
      lz: sz,
      halfX: 1.15,
      halfZ: stepDepth * 0.58,
      minY: 0,
      maxY: topY,
    });
  }

  // Upper stair landing platform connecting stairs cleanly onto the rooftop deck (z = -4.2..-1.6)
  boxes.push({
    lx: 7.4,
    lz: -2.9,
    halfX: 1.2,
    halfZ: 1.35,
    minY: POI_ROOF_Y - 0.16,
    maxY: POI_ROOF_Y + 0.12,
  });

  // --- 4. Rooftop & Catwalk Safety Railings (waist-high y = 3.96..5.05) ---
  const railMin = POI_ROOF_Y + 0.12;
  const railMax = railMin + 1.05;
  // Front catwalk railing (z = +4.0)
  boxes.push({ lx: 0, lz: 4.02, halfX: 6.2, halfZ: 0.12, minY: railMin, maxY: railMax });
  // Left rooftop railing (x = -6.15)
  boxes.push({ lx: -6.15, lz: -1.1, halfX: 0.12, halfZ: 5.1, minY: railMin, maxY: railMax });
  // Back rooftop railing (z = -6.15)
  boxes.push({ lx: 0, lz: -6.15, halfX: 6.2, halfZ: 0.12, minY: railMin, maxY: railMax });
  // Right rooftop railing (split cleanly around the stair landing entrance z = -4.1..-1.6!)
  boxes.push({ lx: 6.15, lz: 1.25, halfX: 0.12, halfZ: 2.8, minY: railMin, maxY: railMax });
  boxes.push({ lx: 6.15, lz: -5.2, halfX: 0.12, halfZ: 1.05, minY: railMin, maxY: railMax });
  // Outer landing railing on stair top landing
  boxes.push({ lx: 8.5, lz: -2.9, halfX: 0.12, halfZ: 1.35, minY: railMin, maxY: railMax });
  boxes.push({ lx: 7.4, lz: -4.2, halfX: 1.2, halfZ: 0.12, minY: railMin, maxY: railMax });

  // --- 5. Interior Props (Server Racks & Telemetry Consoles along Back Wall) ---
  boxes.push({ lx: -3.6, lz: -5.1, halfX: 1.4, halfZ: 0.55, minY: 0, maxY: 2.2 });
  boxes.push({ lx: 3.6, lz: -5.1, halfX: 1.4, halfZ: 0.55, minY: 0, maxY: 2.2 });
  // Central holo-table inside room
  boxes.push({ lx: 0, lz: -2.5, halfX: 1.15, halfZ: 0.65, minY: 0, maxY: 1.02 });

  // --- 6. Rooftop Machinery / Pressurized Tanks (solid on roof deck!) ---
  boxes.push({ lx: -3.0, lz: -3.6, halfX: 2.1, halfZ: 1.15, minY: railMin, maxY: railMin + 2.1 });

  // --- 7. Exterior Cargo Crates & Hydro Pontoons on Pad ---
  boxes.push({ lx: -7.8, lz: 4.8, halfX: 0.72, halfZ: 0.72, minY: 0, maxY: 1.32, rotOffset: 0.18 });
  boxes.push({ lx: -7.8, lz: 2.8, halfX: 0.75, halfZ: 0.75, minY: 0, maxY: 2.5, rotOffset: -0.2 });

  if (op.style === 'hydro') {
    for (const px of [-5.2, 5.2]) {
      boxes.push({ lx: px, lz: 8.2, halfX: 2.6, halfZ: 0.65, minY: 0, maxY: 1.15 });
    }
  }

  return boxes;
}

export function getPoiDoorWorldPos(op: OutpostDef): PoiDoorTrigger {
  const c = Math.cos(op.rotY);
  const s = Math.sin(op.rotY);
  // Front doorway center is local (0, 2.0)
  const wx = op.x + 2.0 * s;
  const wz = op.z + 2.0 * c;
  return {
    id: `${op.id}_door`,
    worldX: wx,
    worldY: getTerrainHeight(op.x, op.z),
    worldZ: wz,
  };
}
