---
trigger: always_on
description: "Core ForgeGrid (Project Tau Ceti) game vision (Satisfactory-style automation + automated industrial warfare vs expanding UESC AI / PvP), Marathon (2025) Graphic Realism art direction, implemented systems summary, dual-channel Dev/Stable workflow, and Windows/repo conventions."
---

# ForgeGrid (Project Tau Ceti) — Project Context & Style Guide

## 1. Game Vision & Core Gameplay Loop (Satisfactory × Automated Industrial Warfare)
**ForgeGrid** is a 3D first-person factory automation, exploration, frontier-survival, and **automated industrial warfare** game set on **Tau Ceti IV**, built with **Three.js + TypeScript + Vite** (`C:\Users\meric farag\.gemini\antigravity\scratch\factory-fps`).

The core gameplay loop evolves the *Satisfactory* progression model by giving factory production a live military & territorial **War Effort** objective:
1. **Explore & Scan:** Traverse a 1.5 km alien basin, uncover Fog of War on the Tactical World Map, and fire **Telemetry Pulse Scans (`V` / `R3`)** to locate Solid, Liquid, and Gas resource deposits.
2. **Extract & Route:** Place Miners (`Mk1–Mk3`), tripod Drop-Drills, Fluid Extractors, and Resource Well Pressurizers; connect machines via tiered Conveyor Belts (`Mk1–Mk5`), Splitters/Mergers, Fluid Pipes (`300 m³/min`), and automated **Maglev Unirail Trains (`TR-00`–`TR-03`, `TS-01`)**, powered by connected Biomass, Coal, Fuel, Solar, and Fission power grids.
3. **Automate & Scale:** Process materials through a 9-layer (`layer_0`–`layer_8`, 155 items / 150 recipes) production DAG into advanced parts, Runner equipment, munitions, autonomous combat units, and Orbital DCON Phase submissions.
4. **Build & Fortify:** Construct multi-story industrial complexes and defended perimeters using `4m × 4m` modular architectural blocks (`AR-01`–`AR-08`) that provide real player traversal, factory flooring, and enemy gunfire/LOS cover.
5. **Wage Automated Industrial War (Strategic Objective — Locked Design Rules):**
   - **Rival Faction, Grace Period & Slow Tiered Expansion (PvP-Ready):** The hostile **UESC** operates its own rival production base far from player spawn (anchored at **UESC Sector 07** in the North). There are **no attacks during the opening grace period**; afterward, UESC sends **periodic robot raiding squads** that target player buildings (and fight the player if attacked), with **no extra retaliation waves** triggered by defending against raids. UESC captures additional resource nodes **very slowly**, claiming only nearby northern nodes early and expanding outward to high-value/distant nodes only later in the game. Designing all combat/building/unit ownership around symmetric `teamId` factions keeps the headless simulation ready for both **vs. AI UESC** and future **PvP** multiplayer.
   - **Building Destruction & 50% Salvage Drops:** Player buildings destroyed by UESC are fully destroyed and must be rebuilt, dropping a physical **Salvage Box** on the ground that the player can pick up (`[E]`) to recover **50%** of that building's construction materials.
   - **Factory-Fed Warfare (Not Solo FPS Only):** Production lines directly manufacture war materiel — munitions, fuel, warheads, frames, and guidance electronics — feeding escalating automated military systems:
     - **Base Defense:** Belt-fed automated turrets (`DT-01`, `DT-02`), Radar-linked `CIWS-01` point-defense interceptors (`RD-01` IADS), and power-scaling `SG-01` Dome Shield Generators integrated with `AR-01`–`AR-08` walls/blast doors.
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
  - Crisp **Swiss-brutalist supergraphics** via `src/client/marathonStyle.ts`: oversized geometric unit codes (`M01`, `S09`, `C35`, `A77`, `ST-08`, `AR-01..AR-08`, `MS-01`, `HT-155`, `CIWS-01`, `UF-01`, `SG-01`, `TR-00..TR-03`, `TS-01`), monospace corporate sub-labels (`TRAXUS`, `CYBERACME`, `SEKIGUCHI`, `NUCALORIC`, `MIDA`, `ARACHNE`, `COMPILER`), corner `+` registration crosshairs, bold black-on-Acid-Lime diagonal zebra bands, and dot-matrix tech glyphs.
- **Visual Style Reference Folder (`.agents/style-references/`):**
  - Always inspect these reference images via `read_file` when writing new image-generation prompts or building new 3D models so visual fidelity stays 100% consistent across chats:
    - `.agents/style-references/marathon_ref_01_uesc_cobalt_crimson.webp` (UESC Cobalt Blue + Signal Crimson + Acid-Lime visual language)
    - `.agents/style-references/marathon_ref_02_industrial_lime_teal_black.jpg` (Matte-black + Acid-Lime + Bio-Teal pontoon industrial architecture)
    - `.agents/style-references/marathon_ref_03_crimson_monolith_chevrons.jpg` (Signal-Crimson monolith + bold white stencils + crimson/lime hazard chevrons)
    - `.agents/style-references/marathon_ref_04_orange_blue_teal_outpost.webp` (Safety-Orange + Cobalt Blue + glossy Bio-Teal cylindrical tanks)
    - `.agents/style-references/concept_ms01_subterranean_silo.jpg` (Approved `MS-01` Subterranean Missile Silo concept sheet)
    - `.agents/style-references/concept_mida01_uesc01_missiles.jpg` (Approved `MIDA-01` & `UESC-01` Strategic Missile concept sheet)
    - `.agents/style-references/concept_sg01_shield_generator.jpg` (Approved `SG-01` Dome Shield Generator concept sheet)
    - `.agents/style-references/concept_tr00_maglev_track.jpg` (Approved `TR-00` Maglev Unirail Guideway & Viaduct concept sheet)
    - `.agents/style-references/concept_tr01_maglev_locomotive.jpg` (Approved `TR-01` Maglev Locomotive concept sheet)
    - `.agents/style-references/concept_tr02_maglev_solid_car.jpg` (Approved `TR-02` Solid Cargo Car concept sheet)
    - `.agents/style-references/concept_tr03_maglev_liquid_car.jpg` (Approved `TR-03` Liquid Tanker Car concept sheet)
    - `.agents/style-references/concept_ts01_maglev_station.jpg` (Approved `TS-01` Maglev Freight Station concept sheet)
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
- **Terrain, Water & Traversal Physics:** Enforced `48°` walkable terrain slope limit with steep cliff sliding; water interaction physics (swimming/wading, underwater optics, splash VFX), parabolic volumetric waterfalls, and Coral Coast ocean wedge trimmed cleanly clear of the UESC Sector 07 apron.
- **Preview & Studio Inspector Query Params:** `?spawn=toxic_marsh`, `?spawn=train_yard`, `?spawn=war_effort`, `?spawn=missile_launch`, `?spawn=ciws_range`, `?spawn=army_bay`, `?spawn=uesc_base`, `?spawn=uesc_pinwheel`, `?spawn=cliff_waterfall`, `?modelInspect=<buildingType>`, `?modelInspect=unit:<kind>`, `?modelInspect=prop:salvage_crate|missile_friendly|missile_uesc|train_locomotive|train_solid_car|train_liquid_car|train_station|maglev_track` (supports `&az=<deg>` & `&warhead=he|emp|fission`), `?itemGallery=all`, `?buildingGallery=all`, `?nodeGallery=all`.

### Tactical World Map, Runner Terminal & Fog of War (`src/shared/worldMap.ts`, `src/client/worldMapCanvas.ts`, `src/client/ui.ts`)
- Unified **`Tab` / `I`** (gamepad `Menu`) Runner Terminal with 5 top switcher tabs: **`01 INVENTORY & GEAR`**, **`02 TACTICAL MAP`**, **`03 SAVES`**, **`04 MILESTONES`**, and **`05 FIELD MANUAL`** (bidirectional `LB`/`RB` on gamepad). Remembers whichever view the player was on last across toggles.
- `1,600 m × 1,600 m` map with soft-feathered `200 × 200` fog-of-war grid (`52 m` core / `74 m` fade). Unexplored sectors render clean monochrome orbital topography; exploring reveals biome cartography, marsh pools, landmarks, outposts, and biome sector names.
- Firing a **Telemetry Pulse Scan (`V` / `R3`)** plots scanned resource deposits onto the map (including over unexplored topography) with item icons, purity halos, sonar ripples, and a click-to-pin **Navigation Waypoint** synced to the top directional compass.

### Progression Milestones, Guided Onboarding & Field Manual (`src/shared/milestones.ts`, `src/shared/tutorial.ts`, `src/client/ui.ts`, `src/client/gamepad.ts`)
- **Dual-Gate Tier 0–9 Progression (`4979143`):** 30 HUB Milestones covering 6 strictly sequential hands-on **Tier 0 Onboarding** steps (`T0-01`–`T0-06`, with veteran Skip option and a scripted low-risk Step 0.5 2× Skitter UESC Recon Probe) → **Paired Non-Linear Tiers 1–2**, followed by **Orbital DCON Phases 1–4** unlocking paired **Tiers 3–4**, **5–6**, **7–8**, and **Tier 9** with soft freighter cooldowns and immediate blueprint/recipe unlocks. Maps 100% of all 59 player buildings and 150 recipes; enforced in Survival (`sandboxUnlockAll: false`) while Dev Sandbox (`sandboxUnlockAll: true`) stays unlocked with live gating/popup preview toggles inside `⚙ DEV TOOLS [F8]`.
- **Discovery-Gated Cradle Lab & Phase-Capped UESC Ceilings:** In Survival mode, the 4 Cradle Telemetry Lab (`CTL-03`) faction research trees stay classified until the player harvests a specimen in the wild, and UESC `escalationTier` is capped by the player's current Orbital DCON Phase (`P1 → T1`, `P2 → T2`, `P3 → T3`, `P4+ → T4`).
- **Guided Pop-Ups, Explanation Cards & Field Manual (`70bb7a4`, `b5be483`):** Collapsible top-right **Objective Tracker**, combat-safe slide-in **Briefing Toast-Cards**, and **18 visual 3-step Explanation Cards** (`OPS-00`–`END-08`, plus **5 War-Effort Matchup Cards**) archived in `05 FIELD MANUAL` with `104×65 px` 16:10 building thumbnails and `44×44 px` / `36×36 px` framed item icons. Full KB/M + Xbox controller parity (`[H]` / `D-Up` open, Hold `D-Up` dismiss, `B`/`Y`/`X` modal shortcuts, and live dynamic Xbox button badges across all guide cards).

### Modular 2× Architecture & Structural Health (`src/shared/structures.ts`, `src/shared/structureSnap.ts`, `src/shared/combatUnits.ts`)
- All 8 architectural blocks (`AR-01`–`AR-08`) occupy a **`2 × 2` tile (`4 m × 4 m`)** macro-grid (`FLOOR_HEIGHT = 2.0 m`, `WALL_HEIGHT = FENCE_HEIGHT = 4.0 m`) with 3-tier magnetic side-snapping and preserved ramp belt/pipe slopes.
- Includes **`AR-07` Armored Blast Door** (2-stage vertical hydraulic lift + dual-side illuminated push-button toggled with `[E]`, open/closed collision & LOS) and full-height **`AR-08` Armored Glass Perimeter Fence** (cyan-teal etched ballistic glass, clean button-free symmetrical posts).
- **Architectural HP & Field Repair:** Fortifications have 4–5× higher HP (`AR-07` Blast Door = `1,500 HP`, `AR-08` Armored Fence = `1,200 HP`) compared to regular architectural blocks (`AR-01..AR-06` = `160–300 HP`), with live crosshair HP readouts, floating damaged HP bars, 50% Salvage Box drops on destruction, and `[E]`/`[R]` field repair (`REPAIR_STRUCTURE`).

### Maglev Unirail Fleet & Automated Logistics (`src/shared/trainSystem.ts`, `src/shared/simulation.ts`, `src/client/renderer.ts`, `src/client/ui.ts`)
- **Complete 5-Asset Marathon Maglev Suite:** `TR-00` Maglev Unirail Guideway & Elevated Viaduct (ground + curved elevated I-beam with Bio-Teal linear coil strips), `TR-01` Maglev Locomotive, `TR-02` Solid Cargo Car (animated twin top cargo hatches), `TR-03` Pressurized Bio-Teal Liquid Tanker Car, and `TS-01` Maglev Freight Station.
- **Station Footprint, Snapping & Consist Coupling:** `TS-01` occupies a symmetrical `9 × 9` tile (`18 m × 18 m`) footprint with its built-in rail centered at `lx = 4` (`TRAIN_STATION_RAIL_LOCAL_X = 8.0 m`). Normal `TR-00` splines snap flush onto station rail ends; placed cars snap onto track splines, auto-couple flush at magnetic clamp connectors with interlocking bridges, and auto-orient for bi-directional push-pull consists.
- **Standardized Opposite-Side I/O Ports & Station Storage:** Left Wing IN (`lx = 0`: `2× Belt IN` at `lz = 2, 3`, `2× Pipe IN` at `lz = 5, 6`) and Right Wing OUT (`lx = 8`: `2× Belt OUT` at `lz = 2, 3`, `2× Pipe OUT` at `lz = 5, 6`), rendered with the shared `createStandardPortSlotMesh()` standardized Belt/Pipe mouthpieces and aligned vertically via `getBuildingBaseY(state, bld)` in `sampleBeltBorder()`/`samplePipeBorder()`. Accompanied by 3D Solid Freight Vaults (24-slot `b.storageSlots`) and Bio-Teal Pressurized Fluid Containers (`2,400 m³` `b.fluidBuffers`).
- **Direction-Agnostic Automated Timetables & Station Console:** Satisfactory-style automated schedules with bi-directional pathfinding, station IDs, numbered train rosters (`TRAIN-01`, etc.), animated gantry crane & `TR-02` hatch loading/unloading cycles, and a tabbed Station Console (`01 STATION STORAGE` + `02 TRAIN ROSTER & TIMETABLES`).

### Automated Industrial Warfare — War Effort, Shield & Integrated Air Defense (`src/shared/combatUnits.ts`, `src/shared/simulation.ts`, `src/shared/uescCommander.ts`, `src/client/renderer.ts`)
- **War Effort 3D Hero Assets & Defenses:**
  - **Player Defense & War Buildings:** `DT-01` Kinetic Auto-Turret, `DT-02` Railgun Defense Tower, `RD-01` Tactical Radar Tower, `UF-01` Unit Fabricator Bay (live clipping-plane 3D-printing robot hologram + articulated dual plasma welder arms & sparks), `HT-155` Heavy Artillery Battery (authoritative azimuth slewing, ballistic barrel elevation, hydraulic 155mm recoil & slotted muzzle-brake blast VFX), `SG-01` Dome Shield Generator, `CIWS-01` Point-Defense Interceptor, and subterranean `MS-01` Strategic Missile Silo (silhouette-matched collision, stencil-portal subterranean launch shaft, front crimson+lime chevron apron ramp, 4 corner crimson beacons, slow ~2.5s twin Chalk-White heavy blast-door opening with rumble & steam).
  - **`SG-01` Dome Shield Generator (`1431524`, `f190971`):** Towering `4 × 4` Marathon fortress landmark with upward-facing segmented parabolic emitter dish, glowing Bio-Teal spire & 4 vertical capacitor cylinders. Projects a **liquid-glass near-complete spherical force field** with geodesic impact ripples, player-adjustable dome radius, dynamic MW power scaling (retracts if unpowered/overloaded), and live interception of hostile projectiles, artillery shells, and strategic missiles.
  - **`CIWS-01` + `RD-01` Integrated Air Defense (IADS) (`ed2d513`, `9c709e2`):**
    - *Sustained Focus-Fire & Switch Delay:* Incoming threats require sustained C-RAM fire (`CIWS_SHELL_INTERCEPT_HP = 6`, `CIWS_MISSILE_INTERCEPT_HP = 10`), sticky target lock (`ciwsTargetId`), and a `0.45 s` hold-fire slew/lock delay (`CIWS_TARGET_SWITCH_DELAY_SEC`) when switching targets.
    - *3D Line-of-Sight & Radar Data-Link:* True 3D LOS check via `raycastCombatObstacles(..., { ignoreGlass: false, ignoreBuildingId })`. Solo `CIWS-01` engages within `85 m` (`105 m` track); linking a powered, non-EMP'd friendly `RD-01` Radar (`RADAR_AERIAL_DETECT_RANGE_M = 320 m`) extends engagement to `155 m` (`230 m` pre-track) and activates **Smart Fire-Control target de-confliction** so multiple `CIWS-01` turrets split across separate incoming projectiles when available (converging if only 1 remains). EMP disables `RD-01` links until recovery.
  - **Marathon Strategic Missiles (`MIDA-01` & `UESC-01`):** Shared 8.4m hero mesh (`createStrategicMissileHeroMesh`) with 8-sided faceted stealth warhead (`HE-01` Safety Orange / `EMP-03` Electric Cyan / `FISS-68` Acid-Lime / `UESC` Chalk-White), recessed `ARMED ///` & `DISPERSE ///` visors, animated subterranean pit rise with world-space clipping plane, unfolding cruciform tail fins, physical 3D parabolic sky arcs (`evaluateStrategicMissileArc`), contrail ribbon, ballistic roll, flickering plume, and supersonic re-entry plasma bow-shock sheath.
  - **Hostile UESC Sector 07 Overhaul & War Economy (`src/shared/uescCommander.ts`, `uescPinwheel.ts`, `uescSpireComplex.ts`, `uescDrnComplex.ts`):** Relocated to `X:24, Z:-655` in a unified bluish-gray UESC palette, anchored by the Marathon Outpost Pinwheel centerpiece with wing-mounted `CIWS-01` turrets, full seamless `AR-08` perimeter fence + UESC-only `AR-07` blast doors on all 4 compound walls, 12 elevated `DT-01`/`DT-02` watchtowers (cached static structure batching), extraction-driven industrial production economy, and `SK-01` / `FG-02` / `SB-05` / `AM-08` combat units + `SLV-50` 50% Salvage Crates.
  - **Destruction Performance Optimization:** PointLight pooling, GPU-instanced sparks, and batched explosions/salvage drops eliminate lag spikes during heavy bombardment.

### 3D Spatial Audio & Dev Sandbox Director (`src/client/audio.ts`, `src/client/ui.ts`)
- **3D Spatial Web Audio Engine:** Full 93-clip Marathon SFX library, live HUD Audio Mixer, and walk/sprint/ladder-synced footstep & rung cadence.
- **Dev Sandbox Director UI:** Live sandbox controls for UESC aggression toggle, *Act as UESC* faction switching, instant unit summoner, and direct UESC building placement.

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
4. **Client UI & Port Rendering Invariants:**
   - Never include rapidly changing per-frame telemetry fields (progress bars, live status text) inside `renderInspector`'s rebuild `sig` hash in `src/client/ui.ts` — update them in-place via `updateInspectorLiveBars()` (`data-live-*`) so modal button/tab clicks are never swallowed by mid-click DOM rebuilds.
   - Multi-tile machines with belt/pipe I/O ports must use `createStandardPortSlotMesh()` and rely on `getBuildingBaseY(state, bld)` for snapped port elevation alignment.
5. **Git Commits:** Commit completed features cleanly on `master` using:
   `git -c user.name="ForgeGrid" -c user.email="forgegrid@local" commit -m "<concise summary>"`
