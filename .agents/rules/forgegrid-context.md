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
  - **Chassis & Structure:** Matte Charcoal-Black (`#16191e` / `#14181f`), Dark Slate (`#262e39` / `#343e4c`), Smooth Brutalist Concrete (`#9aa4ae` / `#c5ccd3`), Glossy Ceramic Chalk-White (`#eceff2`).
  - **High-Contrast Graphic Accents (Unbroken Flat Color-Blocking):**
    - **Acid Lime (`#b8e617`)** — Extractors, structural clamps/bumpers, diagonal zebra hazard collars, fin tips, active HUD/map waypoints, Runner markers.
    - **Signal Crimson (`#e02446` / `#e62e4d`) & Magenta (`#eb3678`)** — Thermal/fission modules, launch beacons, dismantle mode, hostile alerts.
    - **Cobalt Ultramarine Blue (`#183cd8`) + Signal Crimson (`#e02446`)** — Signature **hostile UESC** faction color-blocking (towers, hubs, enemy `UESC-01` missiles & combat drones, with stark white `UESC` lettering & crimson `DISPERSE ///` LEDs).
    - **Bio-Teal / Electric Cyan (`#18d8c0` / `#15d4b6`)** — Pressurized coolant/capacitor capsules, waterline pontoons, synthesis/shield emitter cores, telemetry slits, placement holograms.
    - **Safety Orange (`#ff6a13` / `#f97316`)** — Heavy armor ribs, `HE-01` warheads, belt intake chutes, power terminals, blast door bulkheads.
- **Surface & Graphic Language (True Marathon 2025 Feel):**
  - Clean, hyper-saturated **flat architectural color-blocking**, smooth matte & glossy ceramic industrial plastics, brutalist beveled slabs, faceted low-poly stealth geometry, and **zero rust, zero dirt/grime, zero messy fine greebles or exposed thin wire clutter**.
  - Crisp **Swiss-brutalist supergraphics** via `src/client/marathonStyle.ts`: oversized geometric unit codes (`M01`, `S09`, `C35`, `A77`, `ST-08`, `AR-01..AR-08`, `MS-01`, `HT-155`, `CIWS-01`, `UF-01`, `SG-01`), monospace corporate sub-labels (`TRAXUS`, `CYBERACME`, `SEKIGUCHI`, `NUCALORIC`, `MIDA`, `ARACHNE`, `COMPILER`), corner `+` registration crosshairs, bold black-on-Acid-Lime diagonal zebra bands, and dot-matrix tech glyphs.
- **Visual Style Reference Folder (`.agents/style-references/`):**
  - Always inspect these reference images via `read_file` when writing new image-generation prompts or building new 3D models so visual fidelity stays 100% consistent across chats:
    - `.agents/style-references/marathon_ref_01_uesc_cobalt_crimson.webp` (UESC Cobalt Blue + Signal Crimson + Acid-Lime visual language)
    - `.agents/style-references/marathon_ref_02_industrial_lime_teal_black.jpg` (Matte-black + Acid-Lime + Bio-Teal pontoon industrial architecture)
    - `.agents/style-references/marathon_ref_03_crimson_monolith_chevrons.jpg` (Signal-Crimson monolith + bold white stencils + crimson/lime hazard chevrons)
    - `.agents/style-references/marathon_ref_04_orange_blue_teal_outpost.webp` (Safety-Orange + Cobalt Blue + glossy Bio-Teal cylindrical tanks)
    - `.agents/style-references/concept_ms01_subterranean_silo.jpg` (Approved `MS-01` Subterranean Missile Silo concept sheet)
    - `.agents/style-references/concept_mida01_uesc01_missiles.jpg` (Approved `MIDA-01` & `UESC-01` Strategic Missile concept sheet)
- **Asset Concept Workflow:**
  - The user generates concept art sheets in Nano Banana before 3D implementation. Whenever asked for an image prompt, match the clean 4-panel studio concept sheet style of `concept_ms01_subterranean_silo.jpg` & `concept_mida01_uesc01_missiles.jpg` (flat neutral dark slate-navy studio backdrop `#2c3540`, crisp flat-blocked Marathon materials, Swiss stencil callouts, orthographic + hero 3/4 views).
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
- **Preview & Studio Inspector Query Params:** `?spawn=toxic_marsh`, `?spawn=war_effort`, `?spawn=missile_launch`, `?spawn=ciws_range`, `?spawn=army_bay`, `?modelInspect=<buildingType>`, `?modelInspect=unit:<kind>`, `?modelInspect=prop:salvage_crate|missile_friendly|missile_uesc` (supports `&az=<deg>` & `&warhead=he|emp|fission`), `?itemGallery=all`, `?buildingGallery=all`, `?nodeGallery=all`.

### Tactical World Map & Fog of War (`src/shared/worldMap.ts`, `src/client/worldMapCanvas.ts`, `src/client/ui.ts`)
- Unified **`Tab` / `I`** (gamepad `Menu`) Runner Terminal with top switcher tabs for **`01 INVENTORY & GEAR`** and **`02 TACTICAL MAP`** (`LB`/`RB` on gamepad). Remembers whichever view the player was on last across toggles.
- `1,600 m × 1,600 m` map with soft-feathered `200 × 200` fog-of-war grid (`52 m` core / `74 m` fade). Unexplored sectors render clean monochrome orbital topography; exploring reveals biome cartography, marsh pools, landmarks, outposts, and biome sector names.
- Firing a **Telemetry Pulse Scan (`V` / `R3`)** plots scanned resource deposits onto the map (including over unexplored topography) with item icons, purity halos, sonar ripples, and a click-to-pin **Navigation Waypoint** synced to the top directional compass.

### Modular 2× Architecture & Structural Health (`src/shared/structures.ts`, `src/shared/structureSnap.ts`, `src/shared/combatUnits.ts`)
- All 8 architectural blocks (`AR-01`–`AR-08`) occupy a **`2 × 2` tile (`4 m × 4 m`)** macro-grid (`FLOOR_HEIGHT = 2.0 m`, `WALL_HEIGHT = FENCE_HEIGHT = 4.0 m`) with 3-tier magnetic side-snapping and preserved ramp belt/pipe slopes.
- Includes **`AR-07` Armored Blast Door** (2-stage vertical hydraulic lift + dual-side illuminated push-button toggled with `[E]`, open/closed collision & LOS) and full-height **`AR-08` Armored Glass Perimeter Fence** (cyan-teal etched ballistic glass, clean button-free symmetrical posts).
- **Architectural HP & Field Repair:** Fortifications have 4–5× higher HP (`AR-07` Blast Door = `1,500 HP`, `AR-08` Armored Fence = `1,200 HP`) compared to regular architectural blocks (`AR-01..AR-06` = `160–300 HP`), with live crosshair HP readouts, floating damaged HP bars, 50% Salvage Box drops on destruction, and `[E]`/`[R]` field repair (`REPAIR_STRUCTURE`).

### Automated Industrial Warfare — War Effort Systems & 3D Hero Assets (`src/shared/combatUnits.ts`, `src/shared/simulation.ts`, `src/client/renderer.ts`)
- **All 15/15 War Effort 3D Hero Models Complete** (documented in `public/war_effort_ingame_models.pdf`):
  - **Player Defense & War Buildings:** `DT-01` Kinetic Auto-Turret, `DT-02` Railgun Defense Tower, `RD-01` Tactical Radar Tower, `UF-01` Unit Fabricator Bay (live clipping-plane 3D-printing robot hologram + articulated dual plasma welder arms & sparks), `HT-155` Heavy Artillery Battery (authoritative azimuth slewing, ballistic barrel elevation, hydraulic 155mm recoil & slotted muzzle-brake blast VFX), `CIWS-01` Point-Defense Interceptor (145m early radar tracking, 3D skyward pitch, spinning 6-barrel Gatling cluster & dense ~85 rps C-RAM tracer stream), and subterranean `MS-01` Strategic Missile Silo (ultra-low buried chassis, front crimson+lime chevron apron ramp, 4 corner crimson beacons, deep red-lit circular pit, slow dramatic ~2.5s twin Chalk-White heavy blast-door opening with mechanical rumble & steam venting).
  - **Marathon Strategic Missiles (`MIDA-01` & `UESC-01`):** Shared 8.4m hero mesh (`createStrategicMissileHeroMesh`) with 8-sided faceted stealth warhead (`HE-01` Safety Orange / `EMP-03` Electric Cyan / `FISS-68` Acid-Lime / `UESC` Chalk-White), recessed `ARMED ///` & `DISPERSE ///` visors, animated subterranean pit rise with world-space clipping plane, **unfolding cruciform tail fins** upon clearing the shaft, physical 3D parabolic sky arcs (`evaluateStrategicMissileArc`), growing contrail ribbon, ballistic axial roll, flickering multi-stage exhaust plume, and supersonic **re-entry plasma bow-shock sheath** during terminal dive.
  - **Autonomous Robot Army & Hostile UESC Sector 07:** `SK-01` Recon Skitter Drone, `FG-02` ForgeGuard Strider, `SB-05` Siege Breacher Walker, `AM-08` Compiler Apex Mech, `HQ-07` UESC Command Core, `PR-07` UESC Power Relay, `EX-07` UESC Forward Node Extractor, and `SLV-50` 50% Salvage Recovery Crate.

### Active Next Feature Handoff — Shield Generator (`SG-01`)
- **Status:** User is currently generating the concept art sheet in Nano Banana before 3D & simulation implementation.
- **Visual Direction:** Large, towering **`~12 m` tall (`4×4` / `8 m × 8 m` footprint)** *Marathon* fortress landmark featuring a **massive upward-facing segmented parabolic radar-dish shield projector** (`~7.5 m` wide), tall central glowing Bio-Teal (`#18d8c0`) feed-horn emitter spire on tripod struts with hovering focusing rings, four vertical rounded Bio-Teal capacitor cylinders around a heavy Matte-Black & Acid-Lime base plinth, Chalk-White monolithic tower with bold `SG-01` / `CYBERACME` supergraphics, and a rear Safety-Orange high-voltage power terminal (power-fed only).
- **Gameplay Design Spec:**
  - Projects a **domed force field** covering a player-selected radius (from a compact small minimum covering a few buildings up to a large maximum fortress dome).
  - **Power Scaling:** Power consumption (MW) scales dynamically with the selected dome radius (larger dome = higher MW draw; collapses/retracts if unpowered or overloaded).
  - **Combat Role:** Absorbs/blocks incoming hostile projectiles, artillery shells, and strategic missile damage across the protected dome perimeter, with live radius-responsive animations (dish hum/rotation, emitter spire glow, and scalable geodesic Bio-Teal dome).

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
