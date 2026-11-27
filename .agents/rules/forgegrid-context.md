---
trigger: always_on
description: "Core ForgeGrid (Project Tau Ceti) game vision (Satisfactory-style automation + automated industrial warfare vs expanding UESC AI / PvP), Marathon (2025) Graphic Realism art direction, implemented systems summary, dual-channel Dev/Stable workflow, and Windows/repo conventions."
---

# ForgeGrid (Project Tau Ceti) — Project Context & Style Guide

## 1. Game Vision & Core Gameplay Loop (Satisfactory × Automated Industrial Warfare)
**ForgeGrid** is a 3D first-person factory automation, exploration, frontier-survival, and **automated industrial warfare** game set on **Tau Ceti IV**, built with **Three.js + TypeScript + Vite** (`C:\Users\meric farag\.gemini\antigravity\scratch\factory-fps`).

The core gameplay loop evolves the *Satisfactory* progression model by giving factory production a live military & territorial **War Effort** objective:
1. **Explore & Scan:** Traverse a 1.5 km alien basin, uncover Fog of War on the Tactical World Map, and fire **Telemetry Pulse Scans (`V` / `R3`)** to locate Solid, Liquid, and Gas resource deposits.
2. **Extract & Route:** Place Miners (`Mk1–Mk3`), tripod Drop-Drills, Fluid Extractors, and Resource Well Pressurizers; connect machines via tiered Conveyor Belts (`Mk1–Mk5`), Splitters/Mergers, and Fluid Pipes (`300 m³/min`), powered by connected Biomass, Coal, Fuel, Solar, and Fission power grids.
3. **Automate & Scale:** Process materials through a 9-layer (`layer_0`–`layer_8`, 155 items / 150 recipes) production DAG into advanced parts, Runner equipment, munitions, autonomous combat units, and Orbital DCON Phase submissions.
4. **Build & Fortify:** Construct multi-story industrial complexes and defended perimeters using `4m × 4m` modular architectural blocks (`AR-01`–`AR-08`) that provide real player traversal, factory flooring, and enemy gunfire/LOS cover.
5. **Wage Automated Industrial War (Strategic Objective — Locked Design Rules):**
   - **Rival Faction, Grace Period & Slow Tiered Expansion (PvP-Ready):** The hostile **UESC** operates its own rival production base far from player spawn (anchored at **UESC Sector 07** in the North). There are **no attacks during the opening grace period**; afterward, UESC sends **periodic robot raiding squads** that target player buildings (and fight the player if attacked), with **no extra retaliation waves** triggered by defending against raids. UESC captures additional resource nodes **very slowly**, claiming only nearby northern nodes early and expanding outward to high-value/distant nodes only later in the game. Designing all combat/building/unit ownership around symmetric `teamId` factions keeps the headless simulation ready for both **vs. AI UESC** and future **PvP** multiplayer.
   - **Building Destruction & 50% Salvage Drops:** Player buildings destroyed by UESC are fully destroyed and must be rebuilt, dropping a physical **Salvage Box** on the ground that the player can pick up (`[E]`) to recover **50%** of that building's construction materials.
   - **Factory-Fed Warfare (Not Solo FPS Only):** Production lines directly manufacture war materiel — munitions, fuel, warheads, frames, and guidance electronics — feeding escalating automated military systems:
     - **Base Defense:** Belt-fed automated turrets & point-defense interceptors integrated with `AR-01`–`AR-08` walls/blast doors.
     - **Autonomous Robot Armies:** Belt-fed Unit Fabricators / Drone Bays that manufacture friendly robot soldiers (light swarmers → assault striders → siege breachers → endgame heavy mechs), commanded directly from **`02 TACTICAL MAP`** by selecting individual units or groups of units and sending them to specific locations.
     - **Long-Range Artillery Batteries:** Belt-fed howitzers shelling fortified UESC outposts, turrets, and resource rigs across the basin.
     - **Strategic Missile Silos:** Belt- and pipe-fed silos consuming rocket/ion fuel, guidance chips, and escalating warheads (HE/Cluster, EMP, Tactical Fission) to strike enemy industrial hubs map-wide.
   - **Economic Warfare:** Destroying enemy extractors, power plants, and war-factories starves their expansion and unit output, rewarding strategic targeting as well as direct assaults.
6. **Survive & Traverse:** Use handheld tools, weapons, mobility gear (Thruster Pack jetpack, `75 m` Line-Zipper ziplines), and protective equipment (Gas Mask, Hazard Suit) to scout, fight alongside your forces, and navigate hazardous biomes (toxic gas spires, isotope radiation).

> **Dual-Channel Workflow:** **Dev (`:5173`, `npm.cmd run dev`)** runs in **Sandbox Mode** (`UNLOCK_ALL_PROGRESSION = true`, `sandboxUnlockAll: true`) for immediate live iteration. **Stable (`:5174`, `npm.cmd run stable`, served from `dist-stable/`)** runs a frozen **Survival Mode** snapshot (`sandboxUnlockAll: false`, limited drop-pod kit, isolated `localStorage` Save States & `.forgegrid.json` export/import) and is only updated when explicitly promoted via `npm.cmd run promote:stable`.

---

## 2. Art Direction — Bungie *Marathon* (2025) "Graphic Realism"
Every 3D building, architectural block, weapon, item model, UI panel, and image-generation prompt MUST follow this visual identity (see also `src/client/marathonStyle.ts` and `ART_DIRECTION.md`):

- **Core Color Palette (`MARATHON_PALETTE`):**
  - **Chassis & Structure:** Matte Carbon (`#262e39` / `#14181f`), Dark Slate (`#343e4c`), Brutalist Concrete (`#6e7780` / `#9aa4ae`), Stark Chalk White (`#eceff2`).
  - **High-Contrast Graphic Accents:**
    - **Acid Lime (`#b8e617`)** — Extractors, structural clamps, conveyor chevrons, active HUD/map waypoints, Runner markers.
    - **Signal Crimson (`#e62e4d`) & Magenta (`#eb3678`)** — Thermal/fission modules, hazard accents, dismantle mode, hostile alerts.
    - **Bio-Teal (`#15d4b6`)** — Waterline pontoons, synthesis cores, placement holograms, telemetry scanner sweeps.
    - **Signal Orange (`#f97316`)** — Heavy armor ribs, hazard chevrons, blast door bulkheads, port collars.
- **Surface & Graphic Language:**
  - Crisp **Swiss-brutalist stencil graphics** via `createMarathonPanelTexture()`: bold geometric unit codes (`M01`, `S09`, `C35`, `A77`, `ST-08`, `AR-01..AR-08`), monospace corporate sub-labels (`TRAXUS`, `CYBERACME`, `SEKIGUCHI`, `NUCALORIC`, `MIDA`, `ARACHNE`, `COMPILER`), corner `+` registration crosshairs, diagonal hazard chevrons, and dot-matrix tech glyphs.
  - Strong contrast between matte dark carbon frames, glossy ceramic white shells, beveled chamfers, and exposed colored utility conduits.
- **Asset Concept Workflow:**
  - The user often generates concept art sheets in Nano Banana before 3D implementation. Whenever asked for an image prompt, explicitly inject this *Marathon* Graphic Realism style guide (matte carbon, chalk white, acid-lime/crimson/orange/teal accents, Swiss stencil typography, clean 3/4 + elevation views on a dark neutral studio backdrop).
- **UI Aesthetic:** Sharp `2px` chamfered corners, `#14181f` carbon panels, Acid Lime top accent bars, Consolas monospace technical typography.

---

## 3. Major Systems & Milestones Implemented So Far

### World, Biomes & Streaming (`src/shared/worldGen.ts`, `src/client/chunkStreamer.ts`, `src/client/renderer.ts`)
- **1.5 km Playable Basin:** `WORLD_PLAYABLE_RADIUS = 750` (`1,500 m` diameter), open interior out to `660 m`, outer mountain rim rising `660–790 m`, and camera-relative infinite skybox (ringed gas giant, pink moon, sun glow, orbital beam).
- **Seamless Optimized Chunk Streaming:** `32 m × 32 m` chunked terrain (pre-sampled padded `15 × 15` height grid for zero-seam normals and 3.75× faster generation) + GPU-instanced prop streaming with O(1) bounded GPU memory and zero per-frame culling GC allocations. All streamed trees, ferns, bamboo, coral, and interior ground boulders are destructible/mineable.
- **6 Biomes:**
  1. **Titan Forest Valley (`starter_meadow`)** — Spawn clearing (`76 m` hostile-free safe zone) with mossy forest & starter deposits.
  2. **Blighted Gas Marsh (`toxic_marsh`)** — Mid-map east basin around `(340, 60)` (`~148 m` organic radius) with 12 dark reflective swamp pools, rust-crimson mudbanks, gnarled dead snags, 8 towering stilt-root bulbous pod trees (`swamp_pod_tree`), olive swamp mist, and **16 proximity-triggered Toxic Gas Spires** (`TOXIC_SPIRES`: erupt yellow-green billowing gas at `17 m`, deal `9–10 HP/s` inside `13.5–14.5 m`, completely filtered by equipping `eq_gasmask` in `HEAD` or `eq_hazmat` in `BODY`).
  3. **Obsidian Basalt Ridge (`basalt_ridge`)** — NW volcanic terraced plateaus & alpine pines.
  4. **Spire Coast Lagoons (`marsh_lagoon`)** — NE sandy-teal lagoons & alien violet coral shelves.
  5. **Amber Spire Canyon (`amber_canyon`)** — SE ochre sandstone benches, arches & lush valley corridors.
  6. **Crimson Bamboo Basin (`cryo_timber`)** — SW towering crimson bamboo canopy & zen cairn groves.
- **Preview Query Params:** `?spawn=toxic_marsh`, `?itemGallery=all`, `?buildingGallery=all`, `?nodeGallery=all`.

### Tactical World Map & Fog of War (`src/shared/worldMap.ts`, `src/client/worldMapCanvas.ts`, `src/client/ui.ts`)
- Unified **`Tab` / `I`** (gamepad `Menu`) Runner Terminal with top switcher tabs for **`01 INVENTORY & GEAR`** and **`02 TACTICAL MAP`** (`LB`/`RB` on gamepad). Remembers whichever view the player was on last across toggles.
- `1,600 m × 1,600 m` map with soft-feathered `200 × 200` fog-of-war grid (`52 m` core / `74 m` fade). Unexplored sectors render clean monochrome orbital topography; exploring reveals biome cartography, marsh pools, landmarks, outposts, and biome sector names.
- Firing a **Telemetry Pulse Scan (`V` / `R3`)** plots scanned resource deposits onto the map (including over unexplored topography) with item icons, purity halos, sonar ripples, and a click-to-pin **Navigation Waypoint** synced to the top directional compass.

### Modular 2× Architecture (`src/shared/structures.ts`, `src/shared/structureSnap.ts`)
- All 8 architectural blocks (`AR-01`–`AR-08`) occupy a **`2 × 2` tile (`4 m × 4 m`)** macro-grid (`FLOOR_HEIGHT = 2.0 m`, `WALL_HEIGHT = FENCE_HEIGHT = 4.0 m`) with 3-tier magnetic side-snapping and preserved ramp belt/pipe slopes.
- Includes **`AR-07` Armored Blast Door** (2-stage vertical hydraulic lift + dual-side illuminated push-button toggled with `[E]`, open/closed collision & LOS) and full-height **`AR-08` Armored Glass Perimeter Fence** (cyan-teal etched ballistic glass, clean button-free symmetrical posts).

### Runner Equipment, Combat & Traversal (`src/client/viewmodel.ts`, `src/shared/equipment.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`)
- **Character Body Slots (`HEAD`, `BODY`, `BACK`, `LEGS`) + 9 Handheld Slots:** Kinetic Chisel, Arc Stun Baton (alternating melee + enemy shock stun), twin-barrel Rail-Spike Launcher (2-bolt capacity + manual `[R]` twin-barrel reload animation + sticking 3D projectiles), MIDA Pulse Rifle, Bio-Patch Kit (natural out-of-combat regen capped at `+20 HP`), Line-Zipper (`75 m` max span with above/below elevation targeting & persistent rideable ziplines), Drop-Drill Unit, throwable/remote-detonated Cluster Charges, Telemetry Scanner (expanding 3D circular wave), and fuel-powered Thruster Pack jetpack.
- **Combat Cover & Collision:** `raycastCombatObstacles()` and anti-tunneling `resolveEnemyMovement()` prevent enemies from shooting or walking through architectural builds/buildings/POIs/hills; opaque builds break enemy vision while glass lets enemies see without shooting through.
- **Controls:** Full KB/Mouse + Xbox Gamepad (with virtual cursor in modals) support.

---

## 4. Architecture & Development Workflow Rules
1. **Strict Headless Separation:** Never import Three.js or browser DOM APIs into `src/data/` or `src/shared/`. Keep simulation, collision, world generation, structures, and map tracking 100% headless and deterministic.
2. **Windows PowerShell Commands:** Always invoke npm via `npm.cmd` and separate commands with `;` (not `&&`). Run standalone TypeScript test scripts via `.\node_modules\.bin\tsx.cmd`.
3. **Mandatory Verification Before Finishing:**
   - Run `npm.cmd run build` (`tsc --noEmit && vite build`) and `npm.cmd run test:dag` with 0 errors.
   - Verify visual/UI changes on the live Vite dev server (`http://127.0.0.1:5173/`) and check for 0 console/WebGL errors.
4. **Git Commits:** Commit completed features cleanly on `master` using:
   `git -c user.name="ForgeGrid" -c user.email="forgegrid@local" commit -m "<concise summary>"`
