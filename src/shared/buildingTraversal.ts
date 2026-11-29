import { BuildingType } from './types';

/**
 * Authoritative headless (zero Three.js) traversal geometry for all climbable & multi-level
 * factory buildings in ForgeGrid.
 *
 * Every coordinate is in the EXACT local mesh space used by `WorldRenderer.createBuildingMesh()`
 * where building origin is `(b.gx * TILE_SIZE, baseY, b.gz * TILE_SIZE)` and `rotY = -b.dir * (Math.PI / 2)`.
 *
 * Both `src/shared/collision.ts` (walkable decks, stairs, climbable ladders) and
 * `src/client/renderer.ts` (procedurally mounted service ladders) read from this single source of truth
 * so visual rungs and physics climb volumes stay aligned to the millimeter.
 */

export interface LocalBoxSpec {
  lx: number;
  lz: number;
  halfX: number;
  halfZ: number;
  minY: number;
  maxY: number;
}

export interface LocalStairSpec {
  /** Axis along which the staircase ascends in local building space */
  axis: 'x' | 'z';
  /** Center along the perpendicular local axis */
  centerPerp: number;
  /** Half-width perpendicular to travel direction */
  halfWidth: number;
  /** Local coordinate along `axis` at the bottom of the stairs */
  startCoord: number;
  /** Local coordinate along `axis` at the top landing of the stairs */
  endCoord: number;
  /** Local Y at the bottom of the stairs */
  bottomY: number;
  /** Local Y at the top landing of the stairs */
  topY: number;
}

export interface LocalLadderSpec {
  /** Local X, Z of the ladder's center rungs mounted on the building face */
  lx: number;
  lz: number;
  /** Outward unit normal in local XZ pointing AWAY from the wall toward the climber */
  nx: number;
  nz: number;
  /** Ladder rung width (default 0.52m) */
  width?: number;
  /** Local bottom Y where the ladder starts (0.0 for ground) */
  bottomY: number;
  /** Local top Y of the walkable deck/catwalk/roof the player steps onto */
  topY: number;
  /** Inward mantle distance along (-nx, -nz) from (lx, lz) onto the deck at top (default 0.68m) */
  topStepIn?: number;
  /** When true, `renderer.ts` renders a matching Marathon industrial steel ladder at this exact position */
  renderMesh: boolean;
  /** Accent trim color for mounting brackets & rooftop safety grab-hoops */
  accent?: 'lime' | 'teal' | 'steel';
}

export interface BuildingTraversalSpec {
  /** Multi-tier solid/walkable boxes replacing the monolithic bounding brick */
  colliders: LocalBoxSpec[];
  /** Smoothly walkable inclined staircases (auto-ascend & descend like ramps) */
  stairs?: LocalStairSpec[];
  /** Climbable vertical ladders (existing handcrafted + added service ladders) */
  ladders?: LocalLadderSpec[];
}

function boxFromBounds(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number
): LocalBoxSpec {
  return {
    lx: (minX + maxX) * 0.5,
    lz: (minZ + maxZ) * 0.5,
    halfX: (maxX - minX) * 0.5,
    halfZ: (maxZ - minZ) * 0.5,
    minY,
    maxY,
  };
}

export const BUILDING_TRAVERSAL: Partial<Record<BuildingType, BuildingTraversalSpec>> = {
  // =========================================================================
  // EXTRACTORS
  // =========================================================================
  miner: {
    // M-01 Extractor Mk.1 (3x3 centered): existing right-flank ladder (ladX=2.08, z=-0.5, y=0..4.58)
    colliders: [
      boxFromBounds(-1.94, 1.94, -1.9, 1.9, 0, 4.58),
      boxFromBounds(-1.18, 1.18, -1.15, 1.15, 4.58, 6.02),
    ],
    ladders: [
      {
        lx: 2.08,
        lz: -0.5,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 4.58,
        topStepIn: 0.72,
        renderMesh: false,
      },
    ],
  },

  miner_mk2: {
    // M-02 Extractor Mk.2 (3x3 centered): existing front-right ladder (x=2.4, z=-1.12) -> Acid-Lime balcony (y=2.82)
    // + upper service ladder from balcony up to tower crown (y=6.72)
    colliders: [
      boxFromBounds(-1.36, 1.36, -1.42, 1.42, 0, 6.72),
      // Elevated right-side Acid-Lime mini-catwalk balcony (open underneath!)
      boxFromBounds(1.34, 2.78, -1.04, 1.24, 2.65, 2.82),
      // Top Bio-Teal dome cap
      boxFromBounds(-1.05, 1.05, -1.05, 1.05, 6.72, 8.04),
    ],
    ladders: [
      {
        lx: 2.4,
        lz: -1.12,
        nx: 0,
        nz: -1,
        bottomY: 0,
        topY: 2.82,
        topStepIn: 0.7,
        renderMesh: false,
      },
      {
        lx: 1.44,
        lz: 0.35,
        nx: 1,
        nz: 0,
        bottomY: 2.82,
        topY: 6.72,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  miner_mk3: {
    // M-03 Extractor Mk.3 (3x3 centered): two-stage rear ladder up to base plinth (y=2.15) & tall crown (y=9.88)
    colliders: [
      boxFromBounds(-2.55, 2.55, -2.55, 2.55, 0, 2.15),
      boxFromBounds(-1.62, 1.62, -1.62, 1.62, 2.15, 9.88),
    ],
    ladders: [
      {
        lx: 0,
        lz: 2.62,
        nx: 0,
        nz: 1,
        bottomY: 0,
        topY: 2.15,
        topStepIn: 0.58,
        renderMesh: true,
        accent: 'teal',
      },
      {
        lx: 0,
        lz: 1.68,
        nx: 0,
        nz: 1,
        bottomY: 2.15,
        topY: 9.88,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'teal',
      },
    ],
  },

  fluid_extractor: {
    // FE-02 Fluid Extractor (3x3 centered): pontoon base + walkable pump deck (y=4.65)
    colliders: [
      boxFromBounds(-2.45, 2.45, -2.45, 2.45, 0, 1.52),
      boxFromBounds(-1.85, 1.85, -1.85, 1.85, 1.52, 4.65),
      boxFromBounds(-1.35, 1.35, -0.95, 0.95, 4.65, 6.48),
    ],
    ladders: [
      {
        lx: 1.92,
        lz: 0.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 4.65,
        topStepIn: 0.68,
        renderMesh: true,
        accent: 'teal',
      },
    ],
  },

  // =========================================================================
  // PRODUCTION MACHINES
  // =========================================================================
  smelter: {
    // S-09 Thermal Kiln (2x3): walkable rooftop deck (y=4.35) with right-flank service ladder
    colliders: [
      boxFromBounds(-0.94, 2.94, -0.9, 4.9, 0, 4.35),
      boxFromBounds(-0.45, 0.6, 3.25, 4.45, 4.35, 5.52),
    ],
    ladders: [
      {
        lx: 3.0,
        lz: 2.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 4.35,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  constructor: {
    // C-35 Auto-Fabricator (2x3): walkable upper roof (y=4.58) with left-flank service ladder
    colliders: [
      boxFromBounds(-1.02, 3.02, -0.88, 4.88, 0, 4.58),
      boxFromBounds(-0.8, 2.8, 2.55, 4.72, 4.58, 5.52),
    ],
    ladders: [
      {
        lx: -1.08,
        lz: 1.35,
        nx: -1,
        nz: 0,
        bottomY: 0,
        topY: 4.58,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  assembler: {
    // A-77 Dual-Feed Integrator (4x4): mid-roof deck (y=4.55) + existing Acid-Lime railed balcony (y=6.43)
    colliders: [
      boxFromBounds(-0.75, 6.75, -0.85, 6.85, 0, 4.55),
      boxFromBounds(0.45, 5.55, 3.18, 6.12, 4.55, 6.0),
      // Existing Acid-Lime rooftop balcony crowning the cobalt bridge
      boxFromBounds(0.84, 5.16, 0.41, 3.63, 5.25, 6.43),
    ],
    ladders: [
      {
        lx: 6.82,
        lz: 2.02,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 4.55,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
      {
        lx: 5.22,
        lz: 2.02,
        nx: 1,
        nz: 0,
        bottomY: 4.55,
        topY: 6.43,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  foundry: {
    // AC-16 Alloy Crucible (4x4): existing Acid-Lime front roof brow catwalk (y=5.57) + upper manifold
    colliders: [
      boxFromBounds(-0.65, 6.65, -0.65, 6.65, 0, 5.45),
      boxFromBounds(-0.42, 6.42, 1.04, 2.22, 5.36, 5.57),
      boxFromBounds(0.3, 5.7, 2.35, 5.25, 5.45, 7.5),
    ],
    ladders: [
      {
        lx: 6.46,
        lz: 1.62,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 5.57,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  packager: {
    // CS-10 Canister Sealer (3x3): walkable rooftop deck (y=4.92) + rooftop magenta buffer tank
    colliders: [
      boxFromBounds(-0.9, 4.9, -0.86, 4.86, 0, 4.92),
      boxFromBounds(0.2, 3.8, 1.2, 2.8, 4.92, 6.02),
    ],
    ladders: [
      {
        lx: -0.96,
        lz: 2.0,
        nx: -1,
        nz: 0,
        bottomY: 0,
        topY: 4.92,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  refinery: {
    // PB-30 Petro-Bio Separator (4x5): base deck (y=4.25) + existing 4-sided steel catwalk (y=8.54) wrapping both towers!
    colliders: [
      boxFromBounds(-0.74, 6.74, -0.58, 8.58, 0, 4.25),
      // 4-sided elevated gridded steel catwalk ring (y=8.54m)
      boxFromBounds(-0.78, 6.78, 0.95, 2.1, 8.36, 8.54),
      boxFromBounds(-0.78, 6.78, 6.2, 7.35, 8.36, 8.54),
      boxFromBounds(-0.78, 0.37, 0.95, 7.35, 8.36, 8.54),
      boxFromBounds(5.63, 6.78, 0.95, 7.35, 8.36, 8.54),
      // Inner fractionating towers (walk AROUND them on the catwalk!)
      boxFromBounds(0.55, 2.85, 2.35, 5.95, 4.25, 12.5),
      boxFromBounds(3.15, 5.45, 2.35, 5.95, 4.25, 12.5),
    ],
    ladders: [
      {
        lx: 6.84,
        lz: 4.15,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 8.54,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  manufacturer: {
    // QA-55 Quad-Core Assembler (6x6):
    // - New ground-to-mid-catwalk ladder on right front flank (0 -> 5.73m)
    // - Existing 4-sided wrap-around Acid-Lime mid-catwalk (y=5.73m)
    // - Existing right-flank exterior staircase (z=3.2..6.2, y=5.73 -> 8.69m)
    // - Walkable upper gridded roof deck (y=8.69m) around the rooftop magenta drum!
    colliders: [
      boxFromBounds(-0.65, 10.65, -0.55, 10.55, 0, 5.45),
      // 4-sided wrap-around mid-level Acid-Lime catwalk (y=5.73m)
      boxFromBounds(-0.82, 10.82, -0.68, 0.52, 5.51, 5.73),
      boxFromBounds(-0.82, 10.82, 9.48, 10.68, 5.51, 5.73),
      boxFromBounds(-0.82, 0.38, -0.68, 10.68, 5.51, 5.73),
      boxFromBounds(9.58, 10.82, -0.68, 10.68, 5.51, 5.73),
      // Upper penthouse hall + gridded walkable roof deck (y=8.69m)
      boxFromBounds(0.42, 9.58, 0.88, 9.42, 5.73, 8.69),
      // Flush upper stair landing bridge connecting top stair step (z=6.20) cleanly onto the roof deck
      boxFromBounds(9.42, 10.72, 6.2, 7.48, 8.52, 8.69),
      // Rooftop magenta coolant drum
      boxFromBounds(2.4, 7.6, 4.45, 6.25, 8.69, 10.24),
    ],
    stairs: [
      {
        axis: 'z',
        centerPerp: 10.18,
        halfWidth: 0.52,
        startCoord: 2.95,
        endCoord: 6.25,
        bottomY: 5.73,
        topY: 8.69,
      },
    ],
    ladders: [
      {
        lx: 10.88,
        lz: 1.65,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 5.73,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  blender: {
    // PM-75 Phase-Mix Reactor (6x5): walkable mid-cradle deck (y=5.85) framing the central mixing sphere
    colliders: [
      boxFromBounds(-0.45, 10.45, -0.65, 8.65, 0, 5.85),
      boxFromBounds(2.2, 7.8, 1.2, 6.8, 5.85, 10.8),
    ],
    ladders: [
      {
        lx: 10.52,
        lz: 4.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 5.85,
        topStepIn: 0.75,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  synchrotron: {
    // SC-500 Synchrotron Collider (7x6): mid-deck (y=5.2) + walkable gantry arch crown (y=11.8)
    colliders: [
      boxFromBounds(-0.7, 12.7, -0.6, 10.6, 0, 5.2),
      boxFromBounds(-0.5, 12.5, 2.2, 8.2, 5.2, 11.8),
    ],
    ladders: [
      {
        lx: 12.76,
        lz: 5.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 11.8,
        topStepIn: 0.85,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  transmuter: {
    // AT-250 Anomaly Transmuter (4x5): obsidian base + twin monolith towers with ladder to right tower crown (y=10.85)
    colliders: [
      boxFromBounds(-0.8, 6.8, -0.6, 8.6, 0, 2.1),
      boxFromBounds(-0.6, 1.85, 1.2, 6.8, 2.1, 10.85),
      boxFromBounds(4.15, 6.6, 1.2, 6.8, 2.1, 10.85),
    ],
    ladders: [
      {
        lx: 6.86,
        lz: 4.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 10.85,
        topStepIn: 0.85,
        renderMesh: true,
        accent: 'teal',
      },
    ],
  },

  quantum_loom: {
    // QL-1000 Quantum Loom (8x6): elevated crimson/white circular perimeter walkway (y=5.35) around central helix!
    colliders: [
      boxFromBounds(-0.4, 14.4, -0.7, 10.7, 0, 5.35),
      // Central spinning quantum helix core (walk around it on the 5.35m walkway!)
      boxFromBounds(4.2, 9.8, 2.2, 7.8, 5.35, 14.2),
    ],
    ladders: [
      {
        lx: 14.48,
        lz: 5.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 5.35,
        topStepIn: 0.85,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  // =========================================================================
  // LOGISTICS / STORAGE & MAGLEV RAIL
  // =========================================================================
  train_station: {
    // TS-01 Maglev Freight Station (9×9 tiles = 18m wide × 18m long, ~11.6m tall):
    // Central drive-through unirail portal (lx: 4.5..11.5, y: 0..8.6) stays completely OPEN for trains & players!
    colliders: [
      // Left concrete apron deck (walkable at y=0.72)
      boxFromBounds(-1.0, 6.4, -1.0, 17.0, 0, 0.72),
      // Right concrete apron deck (walkable at y=0.72)
      boxFromBounds(9.6, 17.0, -1.0, 17.0, 0, 0.72),
      // Left monolithic portal pillar leg (x around railX - 4.35 = 3.65, z around midZ = 8.0)
      boxFromBounds(2.6, 4.7, 6.6, 9.4, 0.72, 11.2),
      // Right monolithic portal pillar leg (x around railX + 4.35 = 12.35, z around midZ = 8.0)
      boxFromBounds(11.3, 13.4, 6.6, 9.4, 0.72, 11.2),
      // Overhead portal crossbeam arch (clears 8.6m high above rail!)
      boxFromBounds(2.6, 13.4, 6.6, 9.4, 8.6, 11.2),
      // Left Wing (-X, INBOUND): Solid Freight Vault + Pressurized Fluid Tank
      boxFromBounds(-0.9, 2.9, 1.0, 7.4, 0.72, 5.3),
      boxFromBounds(-0.9, 2.9, 8.6, 15.0, 0.72, 5.1),
      // Right Wing (+X, OUTBOUND — opposite side): Solid Freight Vault + Pressurized Fluid Tank
      boxFromBounds(13.1, 16.9, 1.0, 7.4, 0.72, 5.3),
      boxFromBounds(13.1, 16.9, 8.6, 15.0, 0.72, 5.1),
    ],
    ladders: [],
  },
  storage: {
    // ST-08 Storage Crate (2x3): walkable rooftop deck (y=4.02) inside the overhead Acid-Lime crane frame
    colliders: [boxFromBounds(-1.02, 3.02, -0.96, 4.96, 0, 4.02)],
    ladders: [
      {
        lx: 3.08,
        lz: 3.85,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 4.02,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  // =========================================================================
  // POWER GENERATORS
  // =========================================================================
  biomass_burner: {
    // G-01 Biomass Burner (2x2): walkable roof (y=3.55) with left-flank ladder (away from lime hopper on +X)
    colliders: [boxFromBounds(-0.65, 2.85, -0.95, 2.95, 0, 3.55)],
    ladders: [
      {
        lx: -0.72,
        lz: 1.0,
        nx: -1,
        nz: 0,
        bottomY: 0,
        topY: 3.55,
        topStepIn: 0.68,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  coal_generator: {
    // TG-75 Thermal Generator (4x6):
    // - New ground-to-deck ladder on right flank (0 -> 2.38m turbine hall deck)
    // - Existing exterior maintenance ladder (x=4.41, z=4.70, y=2.38 -> 8.92m Acid-Lime rooftop catwalk!)
    colliders: [
      // Lower turbine hall deck (walkable!)
      boxFromBounds(-0.84, 6.84, -0.42, 11.02, 0, 2.38),
      // Front crimson horizontal boiler drum
      boxFromBounds(-0.5, 5.2, 0.75, 4.15, 2.38, 6.1),
      // Central turbine hall + bio-teal side condenser
      boxFromBounds(0.35, 6.45, 4.75, 9.25, 2.38, 8.76),
      // Existing Acid-Lime rooftop service catwalk (y=8.92m)
      boxFromBounds(0.28, 5.12, 4.28, 9.22, 8.76, 8.92),
      // Twin tall smokestacks
      boxFromBounds(0.8, 5.2, 9.25, 10.65, 2.38, 14.0),
    ],
    ladders: [
      {
        lx: 6.9,
        lz: 4.55,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 2.38,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
      {
        lx: 4.41,
        lz: 4.25,
        nx: 0,
        nz: -1,
        bottomY: 2.38,
        topY: 8.92,
        topStepIn: 0.72,
        renderMesh: false,
      },
    ],
  },

  fuel_generator: {
    // FG-250 Fuel-Powered Generator (4x4): ladder up right flank to walkable top exhaust shroud (y=12.95)
    colliders: [
      boxFromBounds(0.15, 5.85, 0.15, 5.85, 0, 2.2),
      boxFromBounds(0.55, 5.45, 0.55, 5.45, 2.2, 10.35),
      boxFromBounds(1.0, 5.0, 1.0, 5.0, 10.35, 12.95),
    ],
    ladders: [
      {
        lx: 5.52,
        lz: 3.0,
        nx: 1,
        nz: 0,
        bottomY: 0,
        topY: 12.95,
        topStepIn: 0.92,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  fission_reactor: {
    // FR-2500 Fission Reactor (7x7):
    // - Exterior diagonal steel staircase mounted cleanly outside the left tanks (x=-1.34, z=5.35 -> 0.08, y=0 -> 4.50m)
    // - Extended front mid-level catwalk gallery (x=-1.86..12.35, y=4.50m) receiving the stairs flush!
    // - Inter-level ladders from 4.50m gallery up to 7.36m Cherenkov service bridge AND 11.40m reactor hall roof!
    colliders: [
      // Containment foundation
      boxFromBounds(-0.05, 12.3, 0.1, 12.6, 0, 4.42),
      // Extended front mid-level catwalk gallery (y=4.50m) receiving the left exterior stairs flush at x=-1.86..-0.82
      boxFromBounds(-1.86, 12.35, -0.95, 0.15, 4.34, 4.5),
      // Upper Cherenkov service bridge catwalk (y=7.36m)
      boxFromBounds(1.2, 10.8, -0.78, 0.22, 7.2, 7.36),
      // Reactor hall fortress (walkable roof at y=11.40m!)
      boxFromBounds(1.65, 10.35, 0.12, 7.2, 4.5, 11.4),
      // Rear 20m hyperbolic cooling tower
      boxFromBounds(1.6, 10.4, 3.8, 12.4, 4.5, 20.0),
    ],
    stairs: [
      {
        axis: 'z',
        centerPerp: -1.34,
        halfWidth: 0.54,
        startCoord: 5.45,
        endCoord: 0.05,
        bottomY: 0,
        topY: 4.5,
      },
    ],
    ladders: [
      {
        lx: 10.1,
        lz: -0.82,
        nx: 0,
        nz: -1,
        bottomY: 4.5,
        topY: 7.36,
        topStepIn: 0.65,
        renderMesh: true,
        accent: 'lime',
      },
      {
        lx: 10.42,
        lz: 1.85,
        nx: 1,
        nz: 0,
        bottomY: 4.5,
        topY: 11.4,
        topStepIn: 0.78,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  // =========================================================================
  // CHARTER & SPECIAL TERMINALS
  // =========================================================================
  orbital_uplink: {
    // DCON-01 Monumental Orbital DCON Uplink (10x10 — 20m x 20m launch pad + 44m towering Marathon rocket & 2.5x gantry):
    // - Exterior brushed-steel staircase mounted cleanly outside right flank (x=19.18, z=12.4 -> 9.4, y=0 -> 3.20m)
    // - Flush top landing bridge (x=18.35..19.68, z=8.35..9.45) entering the open launch deck railing gate!
    // - Expansive walkable chevron launch deck (y=3.20m) wrapping all around the colossal 2.5x rocket & gantry towers!
    colliders: [
      boxFromBounds(-0.65, 18.65, -0.45, 18.85, 0, 3.2),
      boxFromBounds(18.35, 19.68, 8.32, 9.48, 3.0, 3.2),
      // Central 2.5x Marathon rocket + 3 colossal launch-guide towers (walkable perimeter catwalk wraps all around on the 3.20m deck!)
      boxFromBounds(2.15, 15.85, 1.55, 15.25, 3.2, 44.5),
    ],
    stairs: [
      {
        axis: 'z',
        centerPerp: 19.18,
        halfWidth: 0.56,
        startCoord: 12.45,
        endCoord: 9.35,
        bottomY: 0,
        topY: 3.2,
      },
    ],
  },

  sink: {
    // BM-09 Black Market Deconstructor (3x3): walkable roof deck (y=4.82) overlooking the spinning grinder
    colliders: [boxFromBounds(-0.72, 4.72, -0.92, 4.92, 0, 4.82)],
    ladders: [
      {
        lx: -0.78,
        lz: 2.6,
        nx: -1,
        nz: 0,
        bottomY: 0,
        topY: 4.82,
        topStepIn: 0.72,
        renderMesh: true,
        accent: 'lime',
      },
    ],
  },

  // =========================================================================
  // WAR EFFORT / STRATEGIC SILOS
  // =========================================================================
  missile_silo: {
    // MS-01 Subterranean Strategic Missile Silo (5x5 buried bunker cap, ~1.16m collar + 1.27m hatch slabs):
    // Exact silhouette colliders so players can walk smoothly up the front concrete chevron apron ramp
    // or either sloped Acid-Lime side bumper wedge straight onto the walkable bunker collar & blast doors!
    colliders: [
      // Front-left & front-right matte-black armored shoulder piers flanking the front blast ramp
      boxFromBounds(-0.27, 1.35, -0.26, 0.92, 0, 1.16),
      boxFromBounds(6.65, 8.27, -0.26, 0.92, 0, 1.16),
      // Main buried collar, recessed concrete deck well & twin sliding blast hatch top (y=0..1.18m)
      boxFromBounds(-0.27, 8.27, 0.92, 8.38, 0, 1.18),
      // Rear pale-concrete utility bulkhead (3 safety-orange belt chutes + bio-teal fuel capsule)
      boxFromBounds(0.88, 8.32, 8.38, 9.08, 0, 1.08),
      // 4 compact corner Signal-Crimson launch warning beacon pods (y=1.16..1.52m)
      boxFromBounds(0.0, 0.72, 0.0, 0.88, 1.16, 1.52),
      boxFromBounds(7.28, 8.0, 0.0, 0.88, 1.16, 1.52),
      boxFromBounds(0.0, 0.72, 7.28, 8.16, 1.16, 1.52),
      boxFromBounds(7.28, 8.0, 7.28, 8.16, 1.16, 1.52),
    ],
    stairs: [
      // Front sloped pale-concrete chevron blast apron ramp (-Z -> +Z onto the 1.16m bunker deck)
      {
        axis: 'z',
        centerPerp: 4.0,
        halfWidth: 2.72,
        startCoord: -1.42,
        endCoord: 0.94,
        bottomY: 0.0,
        topY: 1.12,
      },
      // Left (-X) sloped Acid-Lime side armor wedge bumper
      {
        axis: 'x',
        centerPerp: 4.1,
        halfWidth: 2.78,
        startCoord: -1.1,
        endCoord: -0.22,
        bottomY: 0.0,
        topY: 1.02,
      },
      // Right (+X) sloped Acid-Lime side armor wedge bumper
      {
        axis: 'x',
        centerPerp: 4.1,
        halfWidth: 2.78,
        startCoord: 9.1,
        endCoord: 8.22,
        bottomY: 0.0,
        topY: 1.02,
      },
    ],
  },
};
