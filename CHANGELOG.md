# Project Tau Ceti (ForgeGrid) — Sprint Changelog

## Step 0 — Guardrails, Schema, DAG Harness & Engine Foundation
- Added root `AGENTS.md` and scoped `.agents/rules/crafting-dag.md` Antigravity invariants.
- Added headless Zod-validated data schema (`src/data/schema.ts`), feature & progression config (`src/data/config.ts`), and empty layer registries (`src/data/items/index.ts`, `src/data/recipes/index.ts`).
- Built executable 5-invariant DAG verification suite (`scripts/test-dag.ts`, `npm.cmd run test:dag`).
- Upgraded `src/shared/` headless simulation for multi-output recipes with byproduct backpressure, variable oscillating `powerMW` ranges, and `WorldState.progression` (with `sandboxUnlockAll: true` for playtesting).
- Added Marathon faction-colored procedural 128×128 icon generator in `src/client/itemIcons.ts` for future 155-item rendering.


## Step 1 — Layer 0: Core Engine & Tier 0 Onboarding (16 Items, 12 Recipes)
- Added `src/data/items/layer_0.ts` with all 16 authoritative Layer 0 items (`ore_ferrite`, `ore_cuprite`, `ore_regolith`, `bio_raw`, `bio_sparkleaf`, `bio_unstable`, `fuel_biocell`, `ingot_ferrite`, `ingot_cuprite`, `part_deimos_plate`, `part_deimos_rod`, `part_plasma_fil`, `part_alt_wire`, `part_cond_cable`, `part_poly_conc`, `part_reinf_plate`) and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_0.ts` with 12 forward-only Layer 0 recipes across `thermal_kiln`, `auto_fabricator`, and `dual_integrator` (hand-craftable in Tier 0) and registered in `src/data/recipes/index.ts`.
- Bridged `src/shared/recipes.ts`, `src/shared/types.ts`, `src/shared/simulation.ts`, and `src/shared/worldGen.ts` directly to the Zod-validated Project Tau Ceti registry so runtime items, recipes, burn times (`energyMJ`-scaled), Mk.1 Extractor rates (`30/60/120 / min`), and world deposits (`FE`, `CU`, `RG`) derive automatically with zero duplicate tables.
- Mapped mineable boulders to `ore_regolith`, trees to `bio_raw` + `bio_sparkleaf`, and bushes to `bio_sparkleaf` + `bio_raw`.
- Upgraded `src/client/itemIcons.ts`, `src/client/renderer.ts`, `src/client/ui.ts`, and `src/client/main.ts` with Marathon faction-badged 128×128 icons, Marathon machine names (`Extractor M-01`, `Thermal Kiln S-09`, `Auto-Fabricator C-35`, `Dual-Feed Integrator A-77`, `Biomass Burner G-01`), and deterministic `/min` throughput displays.
- Verified with `npm.cmd run test:dag` (0 errors in both `ENABLE_FISSION_MODULE=true` and `false` modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 2 — Layer 1: Tier 1–2 Automation, Sink Economy & Orbital Phase 1 (10 Items, 9 Recipes)
- Added `src/data/items/layer_1.ts` with all 10 authoritative Layer 1 items (`part_cuprite_foil`, `part_kin_rotor`, `part_struct_frame`, `part_biostrip`, `curr_scrip`, `orb_hull_plate`, `eq_drop_drill`, `eq_kin_cutter`, `eq_patch_kit`, `eq_scanner`) and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_1.ts` with 9 forward-only Layer 1 recipes across `auto_fabricator`, `dual_integrator`, and `shell_armory` and registered in `src/data/recipes/index.ts`.
- Added 3 playable Marathon 3D structures (`Special / Ops` tab in Build Catalog):
  - **Orbital DCON Uplink (`DCON-01`, `CYBERACME`)**: Pre-placed in the starter valley at `(6, -10)` and buildable anywhere; accepts both conveyor-belted and hand-delivered Orbital Phase 1–5 parts (`SUBMIT_ORBITAL_PART`), with live top HUD tracker (`DCON-P1: X/Y`) and Phase 1–5 roadmap inspector.
  - **Black Market Deconstructor (`BM-09`, `TRAXUS`, 10 MW)**: Shreds surplus belted or hand-fed solid items into escalating sink points and mints **Syndicate Scrip (`curr_scrip`)** via `SINK_ITEM` and `PRINT_SCRIP`.
  - **Runner Shell Armory (`SA-04`, `ARACHNE`, 0 MW)**: Dedicated Runner equipment workbench fabricating `Drop-Drill Unit`, `Kinetic Cutter`, `Bio-Patch Kit`, `Telemetry Scanner`, and all upcoming Layer 2–7 gear.
- Added bespoke Marathon 128×128 icons for all 10 Layer 1 items in `src/client/itemIcons.ts` and custom 3D meshes + animations in `src/client/renderer.ts`.
- Verified with `npm.cmd run test:dag` (26 items, 21 recipes, 0 errors in both fission modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 3 — Layer 2: Tier 3–4 Thermal Power, Traxus Metallurgy & Orbital Phase 2 (13 Items, 11 Recipes)
- Added `src/data/items/layer_2.ts` with all 13 authoritative Layer 2 items (`ore_carbonite`, `fld_coolant`, `ingot_trax_steel`, `part_trax_beam`, `part_press_cond`, `part_armor_beam`, `part_stator`, `part_servo_motor`, `orb_exo_rig`, `orb_wire_loom`, `eq_arc_baton`, `eq_spike_gun`, `ammo_kin_spike`) and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_2.ts` with 11 forward-only Layer 2 recipes across `alloy_crucible`, `auto_fabricator`, `dual_integrator`, and `shell_armory` and registered in `src/data/recipes/index.ts`.
- Implemented the headless pressurized fluid network (`BuildingEntity.fluidBuffers`, `tickFluidNetwork`) supporting 120 m³/min fluid extraction, 300 m³/min bidirectional pipe equalization without fluid cross-contamination, and 45 m³/min continuous coolant consumption.
- Added 4 new playable Marathon 3D structures (`15` total units in `[Q]` Build Catalog):
  - **Fluid Extractor FE-02 (`NUCALORIC`, 20 MW)**: Placeable on Coolant Water Basins (`H2O`) or any marsh pool (`isPointInMarsh`), pumping 120 m³/min Coolant Water.
  - **Fluid Pipe P-04 (`NUCALORIC`, 0 MW)**: Auto-connecting pressurized conduit with a glowing fluid-colored sight glass (`#38bdf8` cyan when carrying Coolant Water).
  - **Thermal Generator TG-75 (`TRAXUS`, 75 MW output)**: First fully automated thermal power plant burning belted/loaded Carbonite Ore (15/min) + piped Coolant Water (45 m³/min).
  - **Alloy Crucible AC-16 (`TRAXUS`, 16 MW)**: Dedicated 2-solid-input smelter fusing Ferrite + Carbonite into Traxus Steel Ingots.
- Added **Carbonite Ore (`CB`)** and **Coolant Water Basin (`H2O`)** deposits across the starter valley and frontier in `src/shared/worldGen.ts`, plus bespoke 128×128 icons for all 13 Layer 2 items in `src/client/itemIcons.ts`.
- Verified with `npm.cmd run test:dag` (39 items, 32 recipes, 0 errors in both fission modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 4 — Layer 3: Cradle Telemetry Lab — 4 Early Faction Side-Trees (18 Items, 13 Recipes)
- Added `src/data/items/layer_3.ts` with all 18 authoritative Layer 3 items across `CYBERACME` (`ore_aurelite`, `ingot_aurelite`, `part_anom_wire`, `elec_logic_lim`), `ARACHNE` (`ore_quartz`, `part_opt_crys`, `part_silica`, `elec_oscillator`), `MIDA` (`ore_brimstone`, `fuel_comp_carb`, `ord_vol_comp`, `ord_breach_chg`, `ord_emp_chg`), and `SEKIGUCHI` (`bio_catalyst`, `core_overclock`, `bio_tissue`, `bio_dna_cap`, `bio_synthsilk`), registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_3.ts` with 13 forward-only Layer 3 recipes (including hand-craftable `Thoughtwave Oscillator` on `quad_assembler`) and registered in `src/data/recipes/index.ts`.
- Added **Cradle Telemetry Lab (`CTL-03`, `SEKIGUCHI`, 0 MW)** (`16` total units in `[Q]` Build Catalog), pre-placed at `(-6, -10)` opposite the Orbital DCON Uplink, featuring an interactive 4-Faction Research Tree UI (`COMPLETE_RESEARCH`) and field deposit coordinate guide.
- Implemented **Sekiguchi Overclocking (`core_overclock` slots)** on all extractors, smelters, crucibles, fabricators, and integrators (`SET_OVERCLOCK`: 0–3 cores → 100%–250% speed with `clock^1.3219` power draw scaling, refunded on dismantle).
- Added world deposits for **Aurelite (`AU`)**, **Silicate Quartz (`QZ`)**, and **Sulfuric Brimstone (`BR`)**, plus harvestable glowing **Anomalous Catalyst** crystal spires and crashed **UESC Salvage Pods** in `src/shared/worldGen.ts` and `src/client/renderer.ts`.
- Verified with `npm.cmd run test:dag` (57 items, 45 recipes, 0 errors in both fission modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 5 — Layer 4: Tier 5 Petro-Polymer Refining, Byproduct Loops & Packaging (23 Items, 29 Recipes)
- Added `src/data/items/layer_4.ts` with all 23 authoritative Layer 4 items (`fld_crude`, `fld_sludge`, `fld_fuel`, `fld_biofuel`, `fld_hyperfuel`, `part_epoxy`, `part_coke`, `part_polymer`, `part_elastomer`, `elec_fractal`, `elec_synapse`, `ord_propellant`, `ord_cluster`, `pkg_canister`, `pkg_coolant`, `pkg_crude`, `pkg_sludge`, `pkg_fuel`, `pkg_biofuel`, `pkg_hyperfuel`, `eq_striders`, `eq_gliderig`, `eq_zipline`) and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_4.ts` with 29 forward-only Layer 4 recipes (10 Petro-Bio Separator recipes including multi-output crude cracking & residual recycling, 6 reversible Canister Sealer packaging/unpackaging pairs with `isUnpackageInversion: true`, electronics/ordnance, and 3 mobility Runner gear schematics), registered in `src/data/recipes/index.ts`.
- Upgraded `tickProcessor()` and `tickFluidNetwork()` in `src/shared/simulation.ts` for mixed SOLID + FLUID/GAS I/O with live byproduct backpressure (stalls if ANY solid or fluid output buffer reaches capacity) and automatic fluid routing between pipes, refineries, packagers, and generators.
- Added 3 new playable Marathon 3D structures (`19` total units in `[Q]` Build Catalog):
  - **Petro-Bio Separator PB-30 (`NUCALORIC`, 30 MW)**: Tall twin-column chemical fractionator with live fluid I/O buffer gauges & backpressure alerts.
  - **Canister Sealer CS-10 (`NUCALORIC`, 10 MW)**: Reversible pneumatic fluid packaging & unpackaging station.
  - **Fuel-Powered Generator FG-250 (`NUCALORIC`, 250 MW output)**: High-output liquid/gas turbine burning piped Combustion Fuel, Liquid Bio-Fuel, Hyper-Fuel (and Layer 6/8 Rocket & Ionized Plasma Fuels).
- Added 4 **Synthetic Crude Oil (`OIL`)** seepage nodes in `src/shared/worldGen.ts` (pumpable via `Fluid Extractor FE-02`).
- Verified with `npm.cmd run test:dag` (80 items, 74 recipes, 0 errors in both fission modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 6 — Layer 5: Tier 6–7 Quad-Core Assembly, Cetinite Closed-Loop & Orbital Phase 3 (22 Items, 23 Recipes)
- Added `src/data/items/layer_5.ts` with all 22 authoritative Layer 5 items (`part_heavy_frame`, `elec_compute`, `orb_drive_eng`, `orb_pred_ctrl`, `ore_cetinite`, `fld_cet_slurry`, `pkg_cet_slurry`, `part_cet_scrap`, `ingot_cetinite`, `part_clad_cet`, `part_cet_house`, `pkg_gas_cyl`, `fld_acid`, `pkg_acid`, `fuel_volt_bat`, `part_heat_sink`, `elec_relay`, `elec_paradox`, `eq_thruster`, `eq_gasmask`, `eq_bio_filter`, `eq_pulse_rifle`) and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_5.ts` with 23 forward-only Layer 5 recipes including closed-loop water recycling (`rec_part_cet_scrap` and `rec_fuel_volt_bat` marked `isByproductLoop: true`), reversible Slurry & Acid packaging (`isUnpackageInversion: true`), Phase 3 Orbital payloads, and Tier 6–7 tactical Runner gear.
- Added 2 new playable Marathon 3D structures (`21` total units in `[Q]` Build Catalog):
  - **Quad-Core Assembler QA-55 (`CYBERACME`, 55 MW)**: 4-solid-input robotic assembly core automating Heavy Frames, Compute Cores, Supercomputers, and Orbital Drives.
  - **Phase-Mix Reactor PM-75 (`SEKIGUCHI`, 75 MW)**: 2-solid + 2-fluid high-pressure mixer automating Volt Batteries with closed-loop water return (and ready for Layer 6–7 Cryo/Isotope mixes).
- Added 4 **Cetinite Ore (`CT`)** high-altitude/frontier deposits in `src/shared/worldGen.ts` and `src/client/renderer.ts`.
- Verified with `npm.cmd run test:dag` (102 items, 97 recipes, 0 errors in both fission modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 7 — Layer 6: Tier 8 Cryo-Gases, Synchrotron Mechanics & Orbital Phase 4 (19 Items, 21 Recipes)
- Added `src/data/items/layer_6.ts` with all 19 authoritative Layer 6 items (`gas_cryo_n2`, `pkg_cryo_n2`, `fld_nitric`, `pkg_nitric`, `gas_rocket_fuel`, `pkg_rocket_fuel`, `part_cryo_cool`, `part_fused_frame`, `part_turb_motor`, `part_cup_powder`, `part_press_cube`, `part_em_rod`, `orb_dir_ai`, `orb_mag_gen`, `orb_thruster`, `orb_neutron`, `eq_hover_rig`, `ammo_pulse`, `ammo_smart`) and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_6.ts` with 21 forward-only Layer 6 recipes including zero-head-lift Cryo-Nitrogen Gas processing, Rocket Propellant (`isByproductLoop: true`), reversible Gas Cylinder packaging (`isUnpackageInversion: true`), Synchrotron oscillating `500–1,500 MW` Degenerate Neutron Core synthesis, Orbital Phase 4 payloads, and Mag-Lev Hover Rig / Pulse & Smart munitions.
- Added 2 new playable Marathon 3D structures (`23` total units in `[Q]` Build Catalog):
  - **Resource Well Pressurizer WP-150 (`ARACHNE`, 150 MW)**: Extracts 240 m³/min zero-head-lift Cryo-Nitrogen Gas straight into Fluid Pipes (`P-04`).
  - **Synchrotron Collider SC-500 (`ARACHNE`, 250–1,500 MW oscillating)**: High-energy particle accelerator torus with live oscillating MW sine-wave load display.
- Added 3 **Cryo-Nitrogen Gas Wells (`N2`)** across the valley perimeter & frontier in `src/shared/worldGen.ts` and `src/client/renderer.ts`.
- Verified with `npm.cmd run test:dag` (121 items, 118 recipes, 0 errors in both fission modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 8 — Layer 7: Optional Module — Hazard Fission Power & Waste Reprocessing (11 Items, 10 Recipes)
- Added `src/data/items/layer_7.ts` with all 11 authoritative Layer 7 items (`ore_isotope`, `nuc_iso_cell`, `nuc_iso_rod`, `nuc_iso_waste`, `nuc_fertile`, `nuc_breed_pel`, `nuc_breed_cell`, `nuc_breed_rod`, `nuc_breed_waste`, `eq_hazmat`, `eq_rad_filter`), all gated by `requiresFeatureFlag: 'ENABLE_FISSION_MODULE'`, and registered in `src/data/items/index.ts`.
- Added `src/data/recipes/layer_7.ts` with 10 forward-only Layer 7 recipes including `fission_reactor` Isotope & Breeder burn curves, closed-loop reprocessing (`rec_nuc_iso_cell` and `rec_nuc_fertile` with `isByproductLoop: true`), `250–750 MW` Synchrotron Breeder Pellets, Hazard Suit (woven with Synthsilk), and Rad-Shield Filters.
- Added **Fission Reactor FR-2500 (`MIDA`, 2,500 MW output)** (`24` total units in `[Q]` Build Catalog): towering hyperbolic nuclear cooling stack burning Isotope, Breeder, or zero-waste Anomaly Fuel Rods + 240 m³/min piped Coolant Water, with live radioactive waste ejection & waste-buffer backpressure.
- Added 3 **Isotope Ore (`ISO`)** frontier deposits in `src/shared/worldGen.ts` and a live top-HUD **Geiger Radiation Hazard Detector** (`#stat-rad`) reacting to radioactive inventory items, Isotope deposits, and active Fission Reactors (recognizing Hazard Suit shielding).
- Verified with `npm.cmd run test:dag` (0 errors in BOTH `ENABLE_FISSION_MODULE=true` [132 items / 128 recipes] and `ENABLE_FISSION_MODULE=false` [121 items / 118 recipes] modes), `npm.cmd run build`, and live browser testing at `http://127.0.0.1:5173/`.


## Step 9 — Layer 8: Tier 9 Anomalous Compiler / Jjaro Endgame & Orbital Phase 5 Victory (23 Items, 22 Recipes)
- Added `src/data/items/layer_8.ts` with the final 23 authoritative Layer 8 items (`ore_anomaly`, `part_stab_anom`, `elec_fluctuator`, `art_compiler`, `art_res_loop`, `part_diamond`, `part_chrono`, `ingot_jjaro`, `part_jjaro_mesh`, `gas_photonic`, `gas_darkspace`, `part_dark_crys`, `elec_super_res`, `elec_nq_core`, `part_sing_cell`, `gas_ion_fuel`, `pkg_ion_fuel`, `nuc_anom_iso`, `nuc_anom_rod`, `fuel_anom_mtx`, `orb_bio_sculp`, `orb_comp_srv`, `orb_slip_drv`), completing all **155 items** across Layers 0–8.
- Added `src/data/recipes/layer_8.ts` with 22 forward-only Layer 8 recipes including 0-input power-only `Excited Photonic Gas`, `0–2,000 MW` Quantum Loom oscillating surges with `Dark-Space Residue` recycling (`isByproductLoop: true`), `Synthetic Overclock Core` automation, optional zero-waste `Anomaly Fuel Rod` (`ENABLE_FISSION_MODULE`), and Orbital Phase 5 Slipspace Charter payloads.
- Added the final 2 apex Marathon 3D machines (`26` total units in `[Q]` Build Catalog — all 16 Project Tau Ceti machine classes playable):
  - **Anomaly Transmuter AT-250 (`COMPILER`, 250 MW)**: Obsidian & violet prism monolith supporting 0-input power-only photonic excitation, Chrono-Crystals, Dark-Space Residue, and Jjaro Alloy Ingots.
  - **Quantum Loom QL-1000 (`COMPILER`, 0–2,000 MW surges)**: Multi-ring Jjaro singularity encoder forging Neural-Quantum Cores, Anomaly Power Matrices, Synthetic Overclock Cores, and Phase 5 Payloads.
- Added **Anomalous Matter (`AN`)** frontier nodes, levitating collectible **Compiler Artifacts** & **Resonance Loops**, and the **Orbital Phase 5 Charter Launch Victory (`charterCompleted`)** banner in the HUD and Orbital DCON Uplink terminal.
- **Final Verification Gate Passed:**
  - `npm.cmd run test:dag`: **0 errors & 0 warnings** (100% strict zero-orphan) in BOTH `ENABLE_FISSION_MODULE=true` (**155 items / 150 recipes**) and `ENABLE_FISSION_MODULE=false` (**142 items / 138 recipes**).
  - `npm.cmd run build`: `tsc --noEmit && vite build` passed with **0 errors**.
  - Live browser test at `http://127.0.0.1:5173/`: **0 console errors**, all `26 / 26` Build Catalog units and all 22 Layer 8 recipes verified live.


## Visual Polish — Ground-Emerged Liquid & Gas Fissure Mounds
- Redesigned liquid (`fld_coolant`, `fld_crude`) and gas (`gas_cryo_n2`) resource nodes in `src/client/renderer.ts` (`createFluidFissureNodeMesh`) so they emerge organically from the ground as sculpted, slightly elevated earthen mounds split open by a branching fissure crack instead of solid ore clusters.
- Each fissure reveals the specific liquid/gas resource color inside the carved crack with wet mineral-stained rims, fractured rock crust lips, gentle animated seepage swell & concentric liquid surface ripples (or rising cryo-vapor rings for gas wells), and an offset Marathon survey stake (`H2O`, `OIL`, `N2`).
- Updated `src/client/chunkStreamer.ts` to keep marsh lily pads and lotus buds clear of fluid fissure mound perimeters, and updated crosshair prompts in `src/client/main.ts` to describe them as fissures.
- Verified with `npm.cmd run test:dag`, `npm.cmd run build`, and live browser inspection at `http://127.0.0.1:5173/` (0 console errors).


## Logistics Polish — Uniform Conveyor I/O Docking Slots & Zero-Gap Belt Snapping
- Added authoritative `BUILDING_BELT_PORTS`, directional port helpers (`getBuildingBeltPortOnWorldSide`), and magnetic snap solvers (`findBeltSnapForTile`, `findBeltSnapFromAimedBuilding`) in `src/shared/recipes.ts`, and enforced directional belt port validation inside `src/shared/simulation.ts` (`canPushDirectionally`).
- Added uniform color-coded conveyor docking slots (`BELT_PORT_COLORS`: **Signal Orange `#ff8a00` = IN**, **Marathon Acid-Lime `#b8e617` = OUT**) with crisp directional `IN` / `OUT` stencil plates (`createBeltPortBadgeTexture` in `src/client/marathonStyle.ts`) across all 18 belt-capable buildings in `src/client/renderer.ts`, reaching flush to the tile edge (`±1.02m`) with zero gap against adjacent belts.
- Preserved translucent **Orange (`IN`)** and **Acid-Lime (`OUT`)** port colors directly on building placement holograms (`syncGhost`) so players can preview flow orientation before placing any machine.
- Upgraded `belt` segments with zero-gap docking overlaps and dynamic 90-degree side intake bridges (`beltSpurs`) whenever an adjacent machine output or perpendicular belt feeds from the side.
- Wired magnetic belt placement snapping in `src/client/main.ts` (`resolveBeltPlacement`) and `src/client/controller.ts` / `renderer.ts` (`raycastTile` `'buildings'` mode with hit coordinates) so aiming at a machine port or adjacent tile automatically snaps and aligns conveyor belts cleanly (`LMB Snap Belt → [Unit] [IN/OUT]`).
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live visual inspection at `http://127.0.0.1:5173/` (0 console errors).


## Logistics Redesign — Satisfactory-Style Side-by-Side I/O Ports & Multi-Tile Machine Footprints
- Replaced multi-side ports with strict **Satisfactory linear flow** (`BUILDING_PORTS` & `BUILDING_FOOTPRINTS` in `src/shared/recipes.ts`): all inputs sit side-by-side on the machine's **Back (`+Z`)** face and all outputs sit side-by-side on the **Front (`-Z`)** face, with clean solid left/right hull walls.
- Scaled multi-input & dual belt+pipe machines to full **multi-tile footprints** so parallel belts and pipes fit cleanly side-by-side without overlapping:
  - `1×1` (2m): `Extractor M-01`, `Thermal Kiln S-09`, `Auto-Fabricator C-35`, `Crate ST-08`, `Biomass Burner G-01`, `Black Market Deconstructor BM-09`.
  - `2×1` (4m): `Alloy Crucible AC-16` (2× Belt IN), `Dual-Feed Integrator A-77` (2× Belt IN), `Orbital DCON Uplink DCON-01` (2× Belt IN), `Petro-Bio Separator PB-30` (Belt + Pipe IN/OUT), `Canister Sealer CS-10` (Belt + Pipe IN/OUT), `Thermal Generator TG-75` (Belt + Pipe IN), `Fission Reactor FR-2500` (Belt + Pipe IN, Belt OUT), `Anomaly Transmuter AT-250` (2× Belt IN, Belt + Pipe OUT).
  - `3×1` (6m): `Synchrotron Collider SC-500` (2× Belt + Pipe IN, centered Belt OUT).
  - `4×1` (8m): `Quad-Core Assembler QA-55` (4× Belt IN), `Phase-Mix Reactor PM-75` (2× Belt + 2× Pipe IN, Belt + Pipe OUT), `Quantum Loom QL-1000` (3× Belt + Pipe IN, Belt + Pipe OUT).
- Upgraded `src/shared/simulation.ts` (`PLACE_BUILDING`, `REMOVE_BUILDING`, `tickBelt`, `tryPushOutput`, `tickStorage`, `tickFluidNetwork`), `src/shared/collision.ts` (full-width rotated OBB colliders), and `src/client/main.ts` (full-footprint validation & per-slot magnetic belt snapping) for true multi-tile buildings.
- Redesigned 3D port housings in `src/client/renderer.ts` (`addPortSlot`) with brushed-steel beveled frames, grounded hazard-chevron anchor feet, recessed matte-black chute tunnels, circular flanged pipe sockets, and uniform **Signal Orange (`#ff8a00` = IN)** / **Emerald Green (`#22e568` = OUT)** directional brackets.
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live visual inspection at `http://127.0.0.1:5173/` (0 console errors).


## Logistics Overhaul — Satisfactory-Style Click-to-Drag Curved Conveyor Belts
- Added headless conveyor path & curvature router (`src/shared/beltRouter.ts`, `computeBeltRunPlan`) supporting up to **24 tiles (48m)** per drag, automatic smooth 90° L-bends, C¹-continuous S-curves, wide U-bends, automatic `OUT → IN` polarity orientation, and strict max-turnage validation (`180°` max per run + blocking cramped hairpin/zero-radius U-turns).
- Extended `BuildingEntity` (`beltEntryDir?: Dir`) and `GameCommand` (`PLACE_BELT_RUN`) in `src/shared/types.ts` and `src/shared/simulation.ts` to atomically validate and build entire multi-segment belt runs at once, plus automatically curve an existing straight belt when a new conveyor run feeds into its side.
- Upgraded `src/client/renderer.ts` with smooth swept quarter-circle curved conveyor geometry (`createArcRibbonGeometry`, arc-aligned scrolling Marathon chevrons, curved carbon/acid-lime side rails, centered radial pylons), smooth arc-following & tangent-rotating item movement on curved belts, and a real-time multi-segment holographic drag preview (`syncBeltRunPreview`) with start/end anchor rings.
- Wired 2-click Satisfactory belt building in `src/client/main.ts` (`LMB` anchor start → live curved hologram preview with segment count, Plate cost, and curve angle → `R` flip curve → `LMB` build entire run at once, `ESC` / `RMB` cancel).
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live end-to-end curved drag & build testing at `http://127.0.0.1:5173/` (0 console errors).


## Playtesting Convenience — Spawn Dev Supply Crates
- Added 3 pre-stocked Playtesting Supply Crates (`Crate ST-08`) right in front of spawn in `src/shared/simulation.ts` (`createDefaultWorld`, gated by `DEFAULT_FEATURE_FLAGS.UNLOCK_ALL_PROGRESSION`) leaving the center walkway clear:
  - `(-2, 1)`: All **24** unique building construction materials (`50×` each — 1,200 items total) required to build any of the 26 machines in `[Q]` Build Catalog.
  - `(-4, 1)`: **24** stacks (`50×` each) of raw ores, ingots, biomass/fuels, Overclock Cores, and early components (Layers 0–3).
  - `(2, 1)`: **24** stacks (`50×` each) of mid-to-endgame crafting components, canisters, quantum parts, and fission fuel rods (Layers 4–8).
- Verified with `npm.cmd run test:dag`, `npm.cmd run build`, and live inspection + `Take All` testing at `http://127.0.0.1:5173/` (0 console errors).


## Fluid Logistics Overhaul — Satisfactory-Style Click-to-Drag Curved Pipelines & Sight-Glass Flow Indicators
- Added magnetic pipe port snapping (`getBuildingPipePortAtTile`, `findPipeSnapForTile`, `findPipeSnapFromAimedBuilding` in `src/shared/recipes.ts`), headless curved pipeline path & curvature routing (`computePipeRunPlan`, up to 24 tiles / 48m per drag, 180° max bend in `src/shared/beltRouter.ts`), and atomic multi-segment `PLACE_PIPE_RUN` command handling in `src/shared/types.ts` and `src/shared/simulation.ts`.
- Replaced static 4-way cross pipes in `src/client/renderer.ts` with dynamic auto-connecting 3D pipelines (`computePipeMask`, `createConnectedPipeMesh`, `syncPipeRunPreview`) styled in warm industrial burnt-orange steel with matte-carbon bolted flanges and grounded support stanchions:
  - Smooth swept quarter-circle 3D curved pipe elbows (`TorusGeometry`) on 90° bends,
  - Heavy bolted T-junction and 4-way manifold hubs with sealed caps on unused sides (zero stray stubs),
  - Periodic Satisfactory-style **sight-glass fluid flow indicator sections** every 2nd straight segment (plus standalone 1-tile bridges) bracketed by bolted collars and 3 chrome rings that light up in the exact color of the liquid or gas passing through and gently pulse while flowing.
- Wired 2-click Satisfactory pipeline dragging in `src/client/main.ts` (`LMB` anchor start → live curved holographic pipeline preview with segment count, Plate cost, and bend angle → `R` flip bend → `LMB` build entire run at once, `ESC` / `RMB` cancel).
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live end-to-end curved pipe drag, flip & build testing at `http://127.0.0.1:5173/` (0 console errors).


## Renewable Power — Solar Array SP-12 (Daisy-Chainable Solar Farms)
- Added **Solar Array SP-12** (`solar_panel`, `CYBERACME`, Tier 1, `27` total units in `[Q]` Build Catalog → `Power`) across `src/shared/types.ts`, `src/shared/recipes.ts`, `src/shared/collision.ts`, and `src/shared/simulation.ts`:
  - Generates a modest, steady **`+12 MW`** of fuel-free renewable power per array so players can scale up sprawling multi-panel solar farms (e.g., 10 panels = `+120 MW`).
  - Equipped with **`2` daisy-chainable power cable ports** (`maxConnections: 2`) so rows of solar arrays can be wired directly panel-to-panel into a factory grid without needing a Power Pole for every unit.
  - Affordable build cost (`4 Deimosite Plate, 2 Cuprite Foil, 6 Altered Wire`), all stocked in the Spawn Dev Supply Crate `(-2, 1)`.
- Added procedural monocrystalline sapphire-blue solar cell texture (`createSolarCellTexture` in `src/client/marathonStyle.ts`), Marathon-styled tilted 3D Solar Array with gentle sun-tracking motion & overhead blue diamond cable pin (`src/client/renderer.ts`), and dedicated Solar Array Telemetry Inspector + top-HUD power total (`src/client/ui.ts`).
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live 3-panel daisy-chained solar farm testing (`30 MW → 66 MW`) at `http://127.0.0.1:5173/` (0 console errors).


## Architecture Building Kit & Automatic 26.6° Ramp Incline Snapping (Belts & Pipes)
- Added a 6-piece Satisfactory-style **Architecture** building kit under a new **`Architecture`** tab in `[Q]` Build Catalog (`33` total buildable units) across `src/shared/structures.ts`, `src/shared/types.ts`, `src/shared/recipes.ts`, `src/shared/simulation.ts`, `src/shared/collision.ts`, `src/client/controller.ts`, `src/client/renderer.ts`, and `src/client/main.ts`:
  - **Foundation Deck AR-01 (`foundation`)**: Stackable `2m × 1m × 2m` ribbed concrete/carbon factory floor deck snapping to a global vertical world grid (`FLOOR_HEIGHT = 1.0m`) across rolling terrain.
  - **Ramp Block AR-02 (`ramp`)**: Walkable `26.57°` (`atan2(1, 2)`) industrial incline ramp with metallic side traction treads and seamless multi-level chaining.
  - **Glass Foundation AR-03 (`glass_foundation`)**: Steel-framed `2×2` mullioned transparent observation deck with Traxus amber-orange underside trusses.
  - **Factory Wall AR-04 (`wall`)**: Bold amber-orange `2m × 2m × 0.24m` edge-snapped perimeter factory wall that stacks vertically.
  - **Glass Window Wall AR-05 (`window_wall`)**: Dark-mullioned `2m × 2m × 0.20m` panoramic glass curtain wall.
  - **Ramp Wall AR-06 (`ramp_wall`)**: Sloped triangular amber side-wall + angled glass balustrade that automatically mirrors to match both the left and right sides of any Ramp Block.
- Stored structures in a dedicated `WorldState.structures` layer (`PLACE_STRUCTURE` / `REMOVE_STRUCTURE`, with Hold-`X` dismantling & 100% material refund) so machines, conveyor belts, fluid pipes, and perimeter walls coexist cleanly on elevated multi-story Foundations & Ramps.
- Implemented **Automatic Ramp Incline Snapping** for both **Conveyor Belts** and **Fluid Pipes**:
  - Hovering or click-dragging a Conveyor Belt or Fluid Pipe across a Ramp automatically aligns to the ramp axis (`↗ RAMP SNAP (26.6°)`), tilts both the live holographic preview and placed 3D belt/pipe (plus sight-glass gauges, support pylons, and riding items!) by `±26.57°`, and stretches by `1.118×` (`hypot(2,1)/2`) to connect lower ground seamlessly to upper Foundation decks with zero gaps.
- Upgraded player collision (`src/shared/collision.ts`) for smooth continuous ramp climbing/descending, walkable multi-story foundations, and crisp wall collisions.
- Verified with `npm.cmd run test:dag` (0 errors in both fission modes), `npm.cmd run build` (0 errors), and live end-to-end showcase & inclined belt/pipe placement at `http://127.0.0.1:5173/` (0 console errors).


## UI Polish — Visual-First Item Crafting Directory (Large Component Icons & Bold Flow Arrows)
- Upgraded the Item Crafting Directory (`Tab` / `C`), Machine Recipe Picker, and Runner Shell Armory in `src/client/ui.ts`, `src/client/style.css`, and `index.html` (`buildVisualRecipeFlowHtml`):
  - Replaced tiny 18px inline badges + text-heavy headers with a **visual-first icon flow** (`56×56px` input tiles with `42×42px` icons, bold `+` operators, a `38×24px` glowing Acid-Lime SVG flow arrow, and prominent `62×62px` faction-bordered output tiles with `48×48px` icons).
  - Added instant **green/lime vs. subtle red inventory readiness borders & quantity badges** on every ingredient icon tile so players can tell at a glance what they have and what is missing.
  - Tucked recipe names, faction tags, machine names, and `/min` rates into a quiet secondary micro-caption beneath the visual flow, and pinned the modal header + 4×6 player inventory grid alongside the independently scrollable recipe directory.
- Verified with `npm.cmd run build` (0 errors) and live browser inspection & hand-crafting tests at `http://127.0.0.1:5173/` (0 console errors).


## UX Overhaul — Dual-Mode Tool Inventory, Bottom-Left Handheld Loadout & Pure Building Hotbar
- Reworked the hotbar and equipment system across `index.html`, `src/client/style.css`, `src/client/ui.ts`, `src/client/viewmodel.ts`, and `src/client/main.ts` to match Satisfactory's crisp two-mode workflow:
  - **Default Handheld Weapon / Utility Mode (`interact`)**: Players spawn holding a usable handheld tool by default, with all 4 available handheld items displayed in a dedicated **bottom-left `HANDHELD LOADOUT` panel** (`#hand-equipment-hud`) — **Kinetic Chisel** (Utility), **Arc Stun Baton** (Melee), **Spike Carbine** (Ranged), and **Telemetry Scanner** (Resource Ping Radar) — each with its own bespoke 3D Marathon first-person viewmodel mesh, action animation (`mine`, `fire`, `scan`), crosshair accent color, and `Scroll` / `Z` / click swapping.
  - **Pure Bottom-Center Building Hotbar (`[Q]` + `[1]–[8]` + `[F]`)**: Removed `Mine / Use` from the building hotbar so slots `[1]–[8]` are dedicated pure buildables (`Cable`, `Extractor`, `Belt`, `Fluid Pipe`, `Kiln`, `Fabricator`, `Power Pole`, `Foundation`), flanked by **`[Q]` Build Menu** and **`[F]` Dismantle Mode**.
  - **Locked Build Gun Mode & Automatic Swap-Back**: Selecting any blueprint (`[1]–[8]` or `[Q]`) or toggling **`[F]` Dismantle Mode** locks the player's right hand exclusively to the **Holographic Build Gun** (Bio-Teal/blueprint-tinted for building, Crimson laser projector for 1-click dismantling), dims the bottom-left loadout with a `🔒 BUILD GUN LOCKED` / `RETURN` indicator, and displays a `#build-mode-banner` pill above the hotbar. Exiting Build or Dismantle Mode (`ESC`, `RMB`, pressing the active key again, or clicking the exit button) **automatically swaps back to the exact handheld weapon or utility item** held previously.
- Verified with `npm.cmd run build` (0 errors) and full live end-to-end verification of all 4 handheld items, Telemetry Scanner ping, Build Mode lock, Dismantle Mode lock, and automatic return to `Spike Carbine` at `http://127.0.0.1:5173/` (0 console errors).


## Navigation & Exploration — Top Directional Compass Banner & Telemetry Scanner Resource Pings
- Added a real-time 60 FPS **Top-Center Directional Compass Banner** (`#compass-banner`) across `index.html`, `src/client/style.css`, `src/client/ui.ts`, and `src/client/main.ts`:
  - Continuously scrolls cardinal (`N`, `E`, `S`, `W`), intercardinal (`NE`, `SE`, `SW`, `NW`), and 15° degree ticks smoothly as the player turns, accompanied by a live central Acid-Lime heading readout (`N • 000°` → `NE • 049°`, etc.).
  - Integrated directly with the **Telemetry Scanner** (`LMB` with Scanner equipped or `[V]` quick-scan shortcut): scanning pins up to **8 nearest distinct resource deposits** (solid ores, liquid fissures, and gas wells within 165m) onto the compass tape for 45 seconds using their real item icons, color-coded borders, and live updating distances (`13m`, `16m`, etc., with `◂` / `▸` directional edge indicators when off-axis).
  - Turning to face any pinged deposit (`±7.5°` of the center needle) highlights and scales up that resource icon and illuminates a glowing Acid-Lime alignment callout beneath the compass (`◎ REGOLITH AGGREGATE — 13M (PURE)`).
- Verified with `npm.cmd run build` (0 errors) and live rotation, scanner ping, and compass lock verification at `http://127.0.0.1:5173/` (0 console errors).


## Controller & KB/M Ergonomics — 1-Button Weapon ↔ Build Hotbar Swap (`B` / `D-Pad Left` / `D-Pad Right`)
- Added dedicated 1-button swapping between the bottom-left **Handheld Weapon/Utility Loadout** and bottom-center **Build Hotbar** across `src/client/gamepad.ts`, `src/client/main.ts`, and `src/client/ui.ts`:
  - **Controller**: Press **`B`** to instantly toggle between your Handheld Weapon Loadout and your last-used Build Hotbar slot (and cancel drags/exit Dismantle Mode); use **`D-Pad Left`** for Handheld Weapons, **`D-Pad Right`** for the Build Hotbar, **`LB` / `RB`** to cycle within whichever bar is active, **`D-Pad Down`** to toggle Crimson Dismantle Mode, and **`R3`** (Right Stick Click) for a quick Telemetry Scanner compass ping.
  - **Keyboard / Mouse**: Press **`B`** as a matching 1-button toggle between Handheld Mode and your last-used Build Hotbar blueprint (in addition to `1–8`, `Q`, `F`, `ESC`, and `RMB`).
- Updated all on-screen Controller & KB/M HUD hints (`#hand-equipment-hud`, `#build-mode-banner`, `#hotbar`, `#controls-help`) to display the exact swap controls dynamically.


## Playtesting Convenience — Expanded Pre-Stocked Player Inventory (1 Full Stack of Every Crafting Component)
- Added `PLAYTEST_CRAFTING_COMPONENT_IDS` (all **118** solid crafting, ore, ingot, fuel, electronics, packaged, nuclear, quantum & orbital components) and `PLAYER_INVENTORY_SLOTS` (**132** slots = 118 component slots + 14 spare slots) in `src/shared/recipes.ts`.
- Updated `JOIN_PLAYER` in `src/shared/simulation.ts` (gated by `DEFAULT_FEATURE_FLAGS.UNLOCK_ALL_PROGRESSION`) to spawn the player with **1 full authentic stack** (`def.stackSize`: `50`–`500`) of every crafting component so all **33** buildable structures/machines and all **87** solid crafting recipes are immediately usable at spawn.
- Updated `src/client/ui.ts` and `src/client/style.css` (`bagToStacks(..., 'item')`, scrollable `#inventory-list` & crate deposit bag, live `Your Inventory (118 / 132 Slots)` counter, accurate per-item stack bars).
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live browser testing at `http://127.0.0.1:5173/` (0 console errors).


## Bug Fix — Strict Directional Pipe I/O Ports for Refineries & Fluid Machines (+ Pipe Flush)
- Fixed `tickFluidNetwork` in `src/shared/simulation.ts` so fluid/gas transfers strictly respect each machine's dedicated `BUILDING_PORTS` (`media: 'pipe'`):
  - Fluid Extractors, Resource Well Pressurizers, Refineries (`PB-30`), Packagers, Blenders, Transmuters, and Quantum Looms now push output liquids/gases **exclusively out of their Green `[OUT]` pipe ports** (fixing chained Refineries leaking output Combustion Fuel backwards out of their Orange `[IN]` intake port!).
  - Fluid Pipes now feed liquids/gases **exclusively into dedicated Orange `[IN]` pipe ports** of consuming machines (preventing reverse flow into output ports or through solid machine walls).
- Added a `FLUSH_PIPE` command (`src/shared/types.ts`, `src/shared/simulation.ts`) and **Flush Segment / Flush Pipe Network** buttons in the Fluid Pipe inspector (`E`, `src/client/ui.ts`) so players can clear residual fluid from any pipe line after changing machine recipes.
- Verified with `npm.cmd run test:dag`, `npm.cmd run build`, and a 1,600-tick headless chained Refinery test (`rec_part_polymer` → Heavy Petro-Sludge pipe → `rec_fld_fuel_residual` → Combustion Fuel output pipe) confirming zero backward fuel leakage.


## Machine UI — Continuous Per-Minute Input & Output Throughput Readouts (Active Recipe & All Recipes)
- Added consistent per-minute throughput units (**`items/min`** for solids and **`m³/min`** for liquids/gases) across every continuous machine inspector and recipe picker in `src/client/ui.ts`, `src/client/style.css`, and `index.html`:
  - **Active Recipe • Continuous 100% Uptime Requirement Card**: Every processor machine (Kiln, Crucible, Fabricator, Integrator, Quad-Core Assembler, Petro-Bio Separator, Canister Sealer, Phase-Mix Reactor, Synchrotron, Transmuter, Quantum Loom) now prominently displays the active recipe, effective cycle duration, live operational state (`● RUNNING 100%`, `⏸ INPUT STARVED`, `⚠ OUTPUT FULL`, `⚡ NO POWER`), every **Required Input / min** (Orange), and every **Output / min** (Acid-Lime), all automatically scaled by **Sekiguchi Overclock** (`100%` / `150%` / `200%` / `250%`).
  - **Per-Recipe Rate Badges**: Every recipe row in **Select Recipe** (and the global Crafting Directory) now renders color-coded `/min` and `m³/min` badges directly underneath every input and output icon tile, dynamically scaling with the machine's current Overclock multiplier.
  - **Extractors & Continuous Power Generators**: Added matching throughput cards to Solid Extractors (`30` / `60` / `120 items/min` × OC), Fluid Extractors (`120 m³/min` × OC), Resource Well Pressurizers (`240 m³/min` × OC), Biomass Burners, Thermal Generators (`15 items/min` Carbonite + `45 m³/min` Water → `75 MW`), Combustion Fuel Generators (`20` / `7.5` / `4.17` / `3 m³/min` → `250 MW`), and Fission Reactors (`0.2` / `0.1` / `1 items/min` rods + `240 m³/min` Water → `2,500 MW` + waste/min).
- Verified with `npm.cmd run build` (0 errors) and live browser inspection of an overclocked Petro-Bio Separator PB-30 (`100%` → `150%`) at `http://127.0.0.1:5173/` (0 console errors).


## World Expansion — Doubled 648m Map, 5 Distinct Biomes, Spread Resource Progression & Frontier Landmarks
- **Doubled Playable Map Dimensions** (`src/shared/worldGen.ts`, `src/client/renderer.ts`):
  - Doubled `WORLD_PLAYABLE_RADIUS` from `162m` → **`324m`** (`648m` diameter — **4× total playable area**), expanded the sculpted terrain mesh from `384m` → **`768m`** (`224×224` segments), pushed the outer mountain ring out to `248m–356m` (up to `74m` jagged peaks), softened atmospheric fog (`0.0082`), and expanded camera far plane (`650m`).
  - Added **5 Distinct Biomes** (`getBiomeWeights`, `getBiomeAt`) with unique terrain topography, vertex tinting, and flora densities: **Starter Meadow** (center), **NW Obsidian Basalt Ridge** (volcanic stepped plateaus), **NE Bio-Teal Marsh Lagoons** (sprawling interconnected wetlands), **SE Amber Canyon Badlands** (terracotta stepped benches & mesas), and **SW Cryo-Mist Timberlands** (dense towering pine forests & crystalline gorges).
- **Spread-Out Resource Deposits (57 Nodes, 0 Slope/Overlap Issues)**:
  - Kept starter valley (`r < 36m`) focused on Layer 0–1 essentials (`Ferrite`, `Cuprite`, `Regolith`, `Coolant Water`, preserving the starter factory line), while spreading mid-tier & endgame deposits (`Carbonite`, `Aurelite`, `Quartz`, `Brimstone`, `Synthetic Crude`, `Cetinite`, `Cryo-Nitrogen Gas Wells`, `Isotope`, and `Anomalous Matter`) cleanly across `80m`–`280m` in their thematic biomes.
  - Expanded Telemetry Scanner sweep radius in `src/client/main.ts` (`165m` → **`360m`**) so scanning from anywhere pings frontier deposits onto the Top Compass Banner.
- **Populated Frontier Structures & Unique Environmental Geometry** (`src/shared/worldGen.ts`, `src/client/chunkStreamer.ts`, `src/shared/collision.ts`):
  - Doubled enterable two-story **Marathon Outposts** from `6` → **`12`** across inner & outer frontier rings.
  - Added **19 Man-Made Frontier Structures** across 6 visual archetypes with full collision: **Broken Transit Viaducts** (walk-under piers + elevated deck), **Deep-Space Comms Arrays** (24m lattice tower + dish + beacon), **Industrial Silo Farms**, **Derelict UESC Crash Hulls**, **Abandoned Solar Ruins**, and **Compiler Monolith Gates** (walk-through alien obelisks).
  - Added **19 Natural Geological Landmarks** across 4 archetypes with collision: **Walk-Under Stone Arches**, **Hexagonal Volcanic Basalt Columns**, **Translucent Glowing Cryo/Violet Crystal Spires**, and **Layered Ochre Sandstone Mesa Buttes**.
  - Added player-following quantized directional shadow frustum tracking (`src/client/renderer.ts`) so crisp shadows follow the player everywhere across the 648m world, and deep cliff-anchor plinths under horizon megastructures.
- Verified with `npm.cmd run test:dag`, `npm.cmd run build`, headless 57-node slope/overlap audit (`Issues: 0`), and live frontier exploration at `http://127.0.0.1:5173/` (0 console errors).


## Tiered Logistics, Extraction & Power Distribution — Extractors Mk.1–3, Belts Mk.1–5, Power Poles Mk.1–3 (+ In-Place Upgrades)
- Added **8 new tiered industrial units** (`41` total units in `[Q]` Build Menu) across `src/shared/types.ts`, `src/shared/recipes.ts`, `src/shared/simulation.ts`, `src/shared/beltRouter.ts`, `src/shared/collision.ts`, `src/client/marathonStyle.ts`, `src/client/renderer.ts`, `src/client/main.ts`, and `src/client/ui.ts`:
  - **Extractors (`Mk.1`–`Mk.3`)**: `Extractor Mk.1` (`M-01`, `5 MW`, `30/60/120 /min`), `Extractor Mk.2` (`M-02`, `15 MW`, `60/120/240 /min`, Bio-Teal twin-pipe rig), and `Extractor Mk.3` (`M-03`, `45 MW`, `120/240/480 /min` — up to `1,200 /min` at `250%` OC, Hyper-Magenta plasma-core bore drill).
  - **Conveyor Belts (`Mk.1`–`Mk.5`)**: `Mk.1` (`60 items/min`, Acid-Lime), `Mk.2` (`120 items/min`, Bio-Teal), `Mk.3` (`270 items/min`, Traxus Amber + side ribs), `Mk.4` (`480 items/min`, Cyan armored rail), and `Mk.5` (`780 items/min`, Hyper-Magenta mag-lev track), each with tier-scaled scrolling chevron textures and sub-tick fractional carry-over in `tryAcceptItem` so 20Hz ticks hit exact `60 / 120 / 270 / 480 / 780 items/min`.
  - **Power Poles (`Mk.1`–`Mk.3`)**: `Power Pole Mk.1` (`4 Ports • 32m` span), `Power Pole Mk.2` (`7 Ports • 40m` span, taller gold dual-crossarm mast), and `Power Pole Mk.3` (`10 Ports • 52m` span, towering cyan quad-arm pylon with plasma stabilization rings).
- **Satisfactory-Style In-Place Upgrades** (`UPGRADE_BUILDING` + direct Build Gun placement + inspector Upgrade Bars):
  - Aim any higher/different-tier Extractor, Conveyor Belt, or Power Pole at an existing one and click `LMB` (or drag belts over existing belts, or click **Upgrade** / **Full Line** inside the `[E]` inspector) to upgrade **in-place** with automatic old-tier material refund while preserving orientation, curves, ramp inclines, belt items, overclock cores, and every connected power cable.
- Verified with `npm.cmd run test:dag`, `npm.cmd run build`, headless 60-second throughput benchmarks (`60`, `120`, `270`, `480`, `780 items/min` exact), and live browser verification of Build Menu thumbnails & live 3D in-place upgrades at `http://127.0.0.1:5173/` (0 console errors).


## Frontier Combat & AI Enemies — UESC Security Troopers, Arachne Spider Bots & Runner Health HUD
- Added two distinct AI combatant archetypes with 3-stage Marathon perception & full weapon combat across `src/shared/types.ts`, `src/shared/worldGen.ts`, `src/shared/simulation.ts`, `src/client/renderer.ts`, `src/client/controller.ts`, `src/client/main.ts`, `src/client/ui.ts`, `src/client/style.css`, and `index.html`:
  - **UESC Security Trooper (`trooper`, 120 HP — Stronger Humanoid Combatant)**: Heavy navy-blue & matte-carbon Marathon armor, white crosshair stencils, cantilevered boxy `UESC` head unit, articulated stride legs, and a tactical pulse rifle firing visible streaking crimson plasma bolts (`12 dmg`) while strafing at `11m–22m` range. Features the 3-stage perception eye sigil (**White** patrol → **Flickering Yellow** suspicious → **Blazing Red + Horizontal Crimson Anamorphic Lens Flare** in full combat!). Drops `+2 Reinforced Chassis Plate`, `+3 Conductive Cable`, and `+1 Logic Limiter`.
  - **Arachne Spider Bot (`spider_bot`, 45 HP — Faster Weaker Swarm Unit)**: Sleek weathered chalk-white & carbon-black 6-legged mechanical spider bot with twin angled front mandible pods, glowing status eye, and alternating tripod skitter gait (`6.4 m/s`) that rushes in for close melee lunges (`8 dmg`). Drops `+4 Altered Wire` and `+2 Deimosite Plate`.
- **Peaceful Starter Safe Zone (`ENEMY_SPAWN_SAFE_RADIUS = 76m`)**: Zero enemies spawn anywhere inside the starter valley; `100+` security units guard all 12 frontier Marathon Outposts, derelict UESC Crash Hulls, Industrial Silo Farms, Compiler Monolith Gates, and valuable mid-to-endgame resource deposits (`Carbonite`, `Aurelite`, `Quartz`, `Brimstone`, `Synthetic Crude`, `Cetinite`, `Cryo-Nitrogen`, `Isotope`, `Anomalous Matter`).
- **Handheld Weapon Combat & Runner Shell Integrity HUD**:
  - Wired **Spike Carbine** (`26 dmg`, `58m` range, Acid-Lime kinetic tracer beam + impact sparks), **Arc Stun Baton** (`36 dmg`, `4.4m` melee arc cone, cyan electric zap + knockback stun), and **Kinetic Chisel** (`14 dmg` emergency melee) via `ATTACK_ENEMY` + `raycastEnemy`.
  - Added bottom-left **SHELL INTEGRITY (`100 / 100`)** HP bar with automatic out-of-combat regeneration (`+8 HP/sec` after `6s`), crimson damage vignette flash, tactical enemy HUD target readouts, and safe Drop Zone reboot (preserving `100%` of inventory) if HP hits `0`.
- Verified with `npm.cmd run test:dag`, `npm.cmd run build`, headless AI safe-zone/perception/kill tests, and live Outpost H01 combat verification at `http://127.0.0.1:5173/` (0 console errors).


## AI Combat Polish — Tight Territorial Leash & Return-to-Patrol Behavior
- Tightened territorial guarding zones for both **UESC Security Troopers** and **Arachne Spider Bots** in `src/shared/types.ts` and `src/shared/simulation.ts`:
  - Reduced detection (`26m` Trooper / `22m` Spider Bot) and hard chase leash radii (`patrolRadius + 12m` for Troopers, `patrolRadius + 10m` for Spider Bots — ~`17–19m` from their guarded node/outpost).
  - Added an explicit `returningHome` state: once an enemy reaches its territorial boundary or the player retreats outside the guarded zone, it immediately drops combat aggro (visor resets to White), marches/skitters directly back inside its patrol ring, and seamlessly resumes patrolling its protected node/base.
- Verified with `npm.cmd run build` (0 errors) and a headless pull-and-leash test proving enemies strictly stop at `<= 18.5m`, drop aggro, and return to patrolling their guarded zone.



## AI Enemy Locomotion Polish — Smooth Interpolation & Independent Articulated Gaits
- Eliminated 20Hz simulation-to-render judder and binary frame-to-frame leg snapping in `src/client/renderer.ts`:
  - Added smooth exponential frame-rate-independent visual interpolation (`renderX`, `renderY`, `renderZ`, shortest-angle `renderYaw`) plus low-pass filtered ground speed (`smoothedSpeed`) and eased `moveBlend` transitions so enemies glide smoothly at 60–144Hz and settle cleanly when stopping or pivoting.
  - Tied leg stride cadence directly to actual visual ground distance covered (plus angular turn travel) instead of fixed high-frequency timers.
- **Arachne Spider Bot — 6-Leg Independent Articulated Metachronal Wave Gait (`createSpiderBotMesh`, `syncEnemies`)**:
  - Split each of the 6 legs into separate **hip** (preserving each leg's splayed `baseYaw` + forward/backward sweep + femur lift) and **knee** (steel hinge drum articulating lower tibia + foot tip) pivots.
  - Replaced vibrating alternating tripod locking with 6 staggered wave phase offsets (`0.00, 0.16, 0.33, 0.50, 0.66, 0.83`) and an asymmetric biomechanical swing (`36%` lifted reach-forward) vs. planted stance (`64%` grounded propulsion push) curve, plus subtle chassis suspension sway.
- **UESC Security Trooper — Articulated Bipedal Walk & Combat Jog (`createTrooperMesh`, `syncEnemies`)**:
  - Added separate **hip** and **knee** hinges on both legs (natural backward knee flexion peaking mid-swing, extending cleanly into heel-strike, plus subtle weight-acceptance cushion), a waist **upperBody** pivot for torso counter-twist and athletic forward lean, opposite-phase left support arm swing (blending into a braced combat hold), double-frequency vertical stride bob, and smoothly damped pulse-rifle aiming.
- Verified with `npm.cmd run build` (0 errors) and live Outpost H01 browser verification at `http://127.0.0.1:5173/` (0 console errors, smooth independent leg stepping confirmed).



## Dense Forest Biomes, Elevated Terraced Spires & Winding Valleys
- Dramatically increased natural forest density, vertical sightline variation, and Satisfactory-inspired biome richness across `src/shared/worldGen.ts`, `src/shared/collision.ts`, `src/client/chunkStreamer.ts`, and `src/client/renderer.ts`:
  - **Dense Titan Forest Spawn Perimeter (`starter_meadow`)**: Surrounded the flat starter factory clearing (`r < 28m`, keeping starter machines & deposits unobstructed) with dense multi-layered umbrella canopy trees, pastel rose & lavender flowering understory trees, radiating 5-frond woodland ferns, mossy forest floor outcrops, denser harvestable perimeter timber, and **12 Monumental Ancient Titan Mega-Trees (`titan_tree`)** (`22m–30m` tall flared buttress-rooted giants with sweeping limbs, cathedral foliage crowns, and hanging moss vines).
  - **SW Crimson Bamboo Canopy Jungle (`cryo_timber`)**: Transformed into a dense vertical sightline-blocking jungle packed with pale-bark stilt-rooted crimson/coral/sakura canopy trees, GPU-instanced **7-stalk vertical bamboo thickets**, crimson understory ferns, and **4 Zen Cairn Groves (`crimson_cairn_grove`)** featuring stacked smooth river-stone cairns crowned with glowing emerald crystal shards beside stilt-rooted canopy giants.
  - **NE Spire Coast Coral Lagoons (`marsh_lagoon`)**: Added **5 Elevated Terraced Coastal Spires (`tiered_spire`)** crowned with violet coral, **5 Cantilevered Coastal Limestone Reef Shelves (`coral_reef_shelf`)**, and GPU-instanced **alien violet/orchid/indigo branching coral clusters** lining the sandy-teal lagoon shores.
  - **SE Spire Valleys (`amber_canyon`) & NW Obsidian Spire Highlands (`basalt_ridge`)**: Sculpted winding sunken valleys carved between stepped elevated cliff benches (`valleyCorridorMask`) flanked by **11 towering terraced rock spires** crowned with windswept spire-top trees, with height-reactive foliage packing lush green/blossom groves and dark alpine conifers down inside the winding valleys while keeping high spire ledges dramatic and rocky.
  - **GPU-Instanced Performance & Spatial Safety**: Merged multi-part canopy/pine/stilt-root/bamboo/coral/fern geometries into single-draw-call `THREE.InstancedMesh` chunk batches with per-instance `setColorAt` palette variation and cached chunk trunk/coral collision in `src/shared/collision.ts`, plus flat buildable pads under all 57 frontier resource deposits (`Total Landmarks: 56, Issues: 0`).
- Verified with `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), spatial landmark/node audit (`Issues: 0`), and live browser verification across the Spawn Titan Forest, SW Crimson Bamboo Jungle, and NE Spire Coast at `http://127.0.0.1:5173/` (0 console errors).



## Steep Terrain Traversal & Sloped Natural-Terrain Conveyor Belts
- **Steeper Slope Walking & Jump Vaulting (`src/shared/collision.ts`, `src/shared/simulation.ts`)**:
  - Fixed the steep-cliff invisible-wall bug in `resolvePlayerCollisions`: raised walkable terrain slope tolerance from `0.95` (~43.5°) to **`1.85` (~61.6°)**, checked player vertical altitude (`feetY` / jump clearance / elevated Foundations & Ramps) so jumping over steep ledges and walking on foundations is never blocked horizontally, and raised `STEP_TOLERANCE` (`0.36` → `0.42m`) & `DOWNHILL_SNAP_MAX` (`0.50` → `0.72m`) for silky uphill/downhill traversal and responsive jumping.
  - Raised AI enemy slope tolerance (`0.70` → `1.15`) so patrols traverse terraced forest shelves cleanly.
- **Conveyor Belts & Pipes on Natural Upward/Downward Terrain Slopes (`src/shared/beltRouter.ts`, `src/shared/simulation.ts`, `src/client/main.ts`, `src/client/renderer.ts`)**:
  - Raised natural terrain slope limits from `0.44` (~23.7°) to **`MAX_BELT_TERRAIN_SLOPE = 1.35` (~53.5°)** for Conveyor Belts (Mk.1–Mk.5), Fluid Pipes, and Power Poles, and **`MAX_BUILDING_TERRAIN_SLOPE = 0.65` (~33°)** for standard factory machines, plus extended active belt/pipe/wire drag reach (`26m` → **`46m`**).
  - Upgraded conveyor belt geometry, single-tile ghosts, multi-segment drag holograms, and riding belt items (`computeBeltRiseDeltaY` in `src/client/renderer.ts`) to **continuously pitch and stretch along natural terrain slopes** with extended terrain-anchored steel support legs so uphill/downhill belts connect flush without floating or clipping.
- Verified with `npm.cmd run build` (0 errors) and headless steep-slope traversal (`6.57m` climb up a `52.6°` hillside at full speed) + uphill 7-segment `PLACE_BELT_RUN` placement tests.



## Seamless C1-Continuous Sloped & Curved Conveyor Belt Ribbons
- Replaced rigid flat/tilted belt boxes on sloped terrain with a unified **C1-continuous 3D Hermite swept ribbon builder** in `src/client/renderer.ts` (`sampleBeltBorder`, `computeBeltElevationProfile`, `evalBeltRibbonFrame`, `createBeltRibbonGeometry`):
  - Computes identical shared-border elevation (`edgeY`) and crossing vertical tangent (`slope = dy/ds`) at every tile boundary so adjacent belt tiles match **C0 position** and **C1 vertical slope** to 0mm—eliminating all stair-step gaps and kinks across flat-to-uphill transitions, valley troughs, hill crests, foundations/ramps, and **90° horizontal curves climbing/descending hills**.
  - Sweeps the full belt cross-section (chevron-mapped deck, carbon side rails, neon tier trim caps, and Mk.5 mag-lev strips) using an orthogonal slope-aligned frame along the Hermite spline, paired with centered adaptive-height vertical steel support pylons anchored solidly into the hillside underneath.
  - Updated live built belts, single-tile ghosts (`syncGhost`), multi-segment drag holograms (`syncBeltRunPreview`), and items riding on belts (`evalBeltRibbonFrame`) to share the exact same continuous 3D Hermite curve.
- Verified with `npm.cmd run build` (0 errors) and live hillside build verification of an 11-segment uphill + 90° curved conveyor run at `http://127.0.0.1:5173/` (0 console errors, single unbroken curving ribbon confirmed in `final_step_1107.png`).



## Machine Visual & Sizing Overhaul (Batch 1: Extractor Mk.1 `M-01` & Extractor Mk.2 `M-02`)
- **Centered `3×3` Extractor Footprint & Port Architecture (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`, `src/client/main.ts`)**:
  - Extended `BuildingFootprint` with `centered?: boolean` and `getFootprintLocalBounds`, upgrading `miner` (`M-01`) and `miner_mk2` (`M-02`) to **`3×3` centered footprints** (`6m × 6m`, anchored dead-center over the ore node `(gx, gz)` with centered front-face belt output port at `lz = -1`).
  - Updated `getBuildingCollider` to support tight physical multi-tile collision bounds (`miner`: `4.16m × 4.36m × 6.0m`, `miner_mk2`: `4.90m × 4.76m × 8.0m`), shifted the starter automation line by +1 tile East to accommodate the grander 6m starter extractor, and enabled full-footprint in-place upgrading (`M-01 → M-02`) with dynamic power-cable height refresh in `syncPowerLines`.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/marathonStyle.ts`, `src/client/renderer.ts`)**:
  - Added reusable `createRoundedBoxGeometry` (chunky inflated bubbly rounded-corner polymer casings), `createMarathonBannerTexture`, and `createMarathonColumnTexture` (crisp Swiss stencil codes, `+` crosshairs, micro dot-matrix blocks, and diagonal acid-lime/black hazard slashes).
  - Rebuilt **Extractor Mk.1 (`M-01`)** to ~6m tall × 4m wide: matte-carbon rectangular gantry frame (`M-01`, `TRAXUS // EXT`, hazard slashes), bubbly glossy acid-lime motor housing, horizontal chalk-white hydraulic pill tank, central spinning rotary bore column with ribbed dark hydraulic pistons & draped black conduits, chalk-white lower waist cradle framing a glowing emerald-green square OUTPUT chute docking flush to conveyors, and right-side steel maintenance ladder.
  - Rebuilt **Extractor Mk.2 (`M-02`)** to ~8m tall × 4.5m footpad stance: four splayed matte-carbon hydraulic legs & armored footpads with articulated chrome shock pistons, towering armored steel frame (`M-02`, `CYBERACME // MK2`), oversized bubbly bio-teal polymer dome-cap, twin vertical chalk-white pill stabilizer tanks with acid-lime collar rings and sweeping dark braided conduits, heavy twin-piston rotary bore core with bio-teal glow ring, sculpted bio-teal & glowing emerald-green square OUTPUT chute, and elevated right-side mini-catwalk with acid-lime safety railings & descending steel ladder.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless full-map ore-node placement audit (`0` blocked mineral nodes, seamless in-place `M-01 → M-02` upgrade), and live browser inspection at `http://127.0.0.1:5173/` (`0` console errors, verified in `final_step_1133.png`).



## Machine Visual & Sizing Overhaul (Batch 2: Extractor Mk.3 `M-03` & Fluid Extractor `FE-02`)
- **Centered `3×3` Footprints, Collision & Power Pin Alignment (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Upgraded `miner_mk3` (`M-03`) and `fluid_extractor` (`FE-02`) to **`3×3` centered footprints** (`6m × 6m`, anchored dead-center on resource nodes / liquid basins so all three extractor tiers `M-01 → M-02 → M-03` upgrade in-place with zero belt or footprint disruption).
  - Updated tight physical OBB collision extents (`miner_mk3`: `5.44m × 5.36m × 10.5m`, `fluid_extractor`: `4.96m × 5.04m × 6.5m`), power cable pin positions (`M-03` at `10.56m`, `FE-02` at `6.52m`), and `FE-02`'s vertical reciprocating plunge piston animation.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Extractor Mk.3 (`M-03`, ~10.5m tall × 5.5m wide)**: Monumental matte-black brutalist base plinth & X-braced exoskeleton tower (`M-03` / `ARACHNE // APEX` banners, vertical acid-lime hazard slashes, glowing vertical bio-teal status strips), blazing hot-magenta plasma-core resonance bore with animated spinning containment cage, three stacked chunky inflated hot-magenta & chalk-white capacitor pods curving out on both flanks, exposed dark ribbed cooling ducts, twin overhead bio-teal telemetry fins, and a centered glowing emerald-green square conveyor `OUTPUT` chute docked flush at `z = -3.005m`.
  - **Fluid Extractor (`FE-02`, ~6.5m tall × 5m wide)**: Amphibious NuCaloric hydro-pump floating on twin chunky inflated bio-teal pontoon bladders with matte-carbon cinch straps, boxy matte-carbon & chalk-white spine pump deck (`FE-02` / `NUCALORIC // HYDRO`), bubbly hot-magenta & cobalt-blue side modules wrapped by sweeping curved acid-lime & black ribbed external pipes, giant horizontal pill-shaped bio-teal & chalk-white rooftop pressure accumulator tank, animated vertical reciprocating intake plunge cylinder, and a front flanged metallic `PIPE OUTPUT` nozzle with glowing cyan pressure ring docking flush to `Fluid Pipe P-04`.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless audit (`M-01 → M-02 → M-03` in-place upgrade, `10/10` fluid nodes clear, pressurized `fld_coolant` transfer into connected `Fluid Pipe P-04`), and live browser verification at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1169.png`).



## Machine Visual & Sizing Overhaul (Batch 3: Resource Well Pressurizer `WP-150` & Thermal Kiln `S-09`)
- **Footprints, Starter Layout, Collision & Power Pins (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`, `src/shared/worldGen.ts`, `src/client/renderer.ts`)**:
  - Upgraded `well_pressurizer` (`WP-150`) to a **`3×3` centered footprint** (`6m × 6m`, anchored dead-center over Cryo-Nitrogen Gas Wells with front-center gas `PIPE OUTPUT` port) and `smelter` (`S-09`) to a **`2×3` footprint** (`4m` wide × `6m` long, with aligned linear back `IN` / front `OUT` chutes on column `lx = 0` so rows of Thermal Kilns pack neatly at 4m pitch).
  - Updated tight OBB collision bounds (`WP-150`: `5.36m × 5.36m × 11.0m`, `S-09`: `3.88m × 5.80m × 5.5m`), power cable pins (`11.08m` / `4.92m`), starter automation line (`S-09` anchored at `(1, -6)` feeding Belt `(2, -6)` → Constructor `(3, -6)` → Storage `(5, -6)`), and expanded starter clearing east bound to `x < 11.5`.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Resource Well Pressurizer (`WP-150`, ~11m tall × 6m wide)**: Heavy angular matte-black octagonal base (`WP-150` / `ARACHNE // CRYO-N2` banners, twin glowing violet pressure gauges), dramatic tall bubbly glossy electric-violet & chalk-white cryo-compressor capsule tower, four dark steel hammer-piston struts with three concentric restraint rings & an animated reciprocating pneumatic pressurizer ring, frosty cyan cryo-condenser tubes, chunky glossy acid-lime rooftop service crown ring, and a heavy bolted circular gas `PIPE OUTPUT` manifold.
  - **Thermal Kiln (`S-09`, ~5.5m tall × 4m wide × 6m long)**: Boxy matte-carbon lower chassis wrapped in crisp chalk-white architectural ribs & draped dark umbilical hoses, massive chunky bubbly rounded-corner crimson-red overhanging furnace cowl (`S-09 / TRAXUS // KILN`, `+ DANGER +`), glowing orange molten-slag viewport slits, tall squared-off matte-black exhaust stack with acid-lime roof collar, orange recessed back `INPUT` chute, and emerald-green front `OUTPUT` chute.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless full-map audit (`4/4` gas wells clear, starter `M-01 → S-09 → C-35` ingot smelting verified), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1192.png`).



## Machine Visual & Sizing Overhaul (Batch 4: Alloy Crucible `AC-16` & Auto-Fabricator `C-35`)
- **Footprints, Ports, Starter Line, Collision & Power Pins (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`, `src/shared/worldGen.ts`, `src/client/renderer.ts`)**:
  - Upgraded `foundry` (`AC-16`) to a **`4×4` footprint** (`8m × 8m`, with 2 symmetrically centered back `INPUT` chutes at `lx = 1, 2` and 1 front `OUTPUT` chute at `lx = 1`) and `constructor` (`C-35`) to a **`2×3` footprint** (`4m × 6m`, linear back `IN` / front `OUT` on column `lx = 0` matching `S-09`'s 4m manifold pitch).
  - Updated physical OBB collision bounds (`AC-16`: `7.30m × 7.30m × 7.5m`, `C-35`: `4.10m × 5.76m × 5.5m`), power cable attachment heights (`7.56m` / `5.56m`), shifted starter `C-35` to anchor `(5, -6)` feeding Belt `(6, -6)` → Storage `(7, -6)` (with Power Pole 2 at `(3, -4)` and expanded east starter clearing `x < 16.5`), and upgraded `createMarathonBannerTexture` in `src/client/marathonStyle.ts` with automatic `measureText` auto-fit scaling so stencil codes never clip or collide with diagonal hazard stripes.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Alloy Crucible (`AC-16`, ~7.5m tall × 7m × 7m)**: Wide twin-bay matte-black brutalist blast deck with bio-teal front & hot-magenta rear corner pill bumpers and bold orange `AC-16 / TRAXUS // ALLOY` stencil panels, sloped chalk-white buttressed blast walls framing two massive glossy bubbly industrial-orange & dark-charcoal smelting drums tilted inward over a glowing molten mixing hearth with animated crucible stirrer, chalk-white overhead exhaust manifold with twin angled chimneys, elevated acid-lime catwalk with tubular safety railings, 2 side-by-side orange back `INPUT` chutes, and 1 emerald-green front `OUTPUT` chute.
  - **Auto-Fabricator (`C-35`, ~5.5m tall × 4.5m × 6.5m)**: Crisp chalk-white & matte-carbon industrial shell (`C-35 / TRAXUS // FAB`, acid-lime hazard slashes) featuring an illuminated open recessed central fabrication bay housing an animated precision robotic stamping/laser arm over a machined anvil, chunky glossy bubbly acid-lime rear rooftop cowling hood, sweeping matte-black articulated rear power cables, orange back `INPUT` chute, and emerald-green front `OUTPUT` chute.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless end-to-end starter automation test (`M-01 → S-09 → C-35 → ST-08` crafting Deimos Plates cleanly + `AC-16` 3-port verification), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1261.png`).



## Machine Visual & Sizing Overhaul (Batch 5: Dual-Feed Integrator `A-77` & Quad-Core Assembler `QA-55`)
- **Footprints, Ports, Collision, Animations & Banner Stencils (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/marathonStyle.ts`, `src/client/renderer.ts`)**:
  - Upgraded `assembler` (`A-77`) to a **`4×4` footprint** (`8m × 8m`, 2 centered back `INPUT` chutes at `lx = 1, 2` + 1 front `OUTPUT` chute at `lx = 1`) and `manufacturer` (`QA-55`) to a **`6×6` footprint** (`12m × 12m`, 4 side-by-side back `INPUT` chutes at `lx = 1..4` + 1 front `OUTPUT` chute at `lx = 2`).
  - Updated physical OBB collision bounds (`A-77`: `7.56m × 7.76m × 7.05m`, `QA-55`: `11.50m × 10.90m × 10.2m`), rooftop power cable attachment heights (`7.12m` / `10.28m`), dedicated articulated welding/quad-arm animations, and enhanced `createMarathonBannerTexture` so subcode-only technical plates (`CYBERACME // QUAD`, `CYBERACME // INT`, `TRAXUS // FAB`, `CYBERACME // MK2`) render crisp centered monospace lettering.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Dual-Feed Integrator (`A-77`, ~7m tall × 7.5m × 8m)**: Broad matte-carbon base platform with horizontal chalk-white/bio-teal/magenta pill tanks, translucent glass-framed illuminated central assembly chamber housing twin synchronized articulated robotic welding arms over a machined jig table, four oversized chunky bubbly bio-teal & chalk-white polymer corner pods with looping black hoses, `A-77` bio-teal upper fascia, cantilevered cobalt-blue overhead control bridge crowned with an acid-lime safety catwalk & handrails, 2 orange back `INPUT` chutes, and 1 emerald-green front `OUTPUT` chute.
  - **Quad-Core Assembler (`QA-55`, ~10m tall × 12m × 11m)**: Monumental matte-black & chalk-white factory-hall superstructure featuring a wide illuminated multi-arm robotic assembly bay with 4 animated synchronized robotic arms, four towering sculpted bubbly cobalt-blue & bio-teal corner polymer logic towers, wrap-around acid-lime mid-level service catwalks with exterior steel stairs, upper chalk-white `QA-55 / CYBERACME // QUAD` billboard parapet, colossal horizontal hot-magenta & matte-black pill coolant drum on the gridded roof, 4 orange back `INPUT` chutes, and 1 emerald-green front `OUTPUT` chute.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless placement & multi-port belt-snapping audit (`3/3` ports on `A-77`, `5/5` ports on `QA-55`), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1342.png`).



## Machine Visual & Sizing Overhaul (Batch 6: Petro-Bio Separator `PB-30` & Canister Sealer `CS-10`)
- **Footprints, Mixed Solid/Fluid Ports, Collision & Banner Stencil Fit (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/marathonStyle.ts`, `src/client/renderer.ts`)**:
  - Upgraded `refinery` (`PB-30`) to a **`4×5` footprint** (`8m × 10m`, 1 belt IN + 1 pipe IN on back `lx = 1, 2` and 1 belt OUT + 1 pipe OUT on front `lx = 1, 2`) and `packager` (`CS-10`) to a **`3×3` footprint** (`6m × 6m`, split-half layout with solid belt IN/OUT on `lx = 0` and fluid pipe IN/OUT on `lx = 2`).
  - Updated physical OBB collision extents (`PB-30`: `7.56m × 9.24m × 14.0m`, `CS-10`: `5.84m × 5.76m × 6.05m`), rooftop power pins (`14.05m` / `6.08m`), reciprocating press animation, and reserved `dotCluster` margin in `createMarathonBannerTexture` so micro dot-matrix blocks never overlap machine codes.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Petro-Bio Separator (`PB-30`, ~14m tall × 7.5m × 9m)**: Boxy matte-black industrial base (`PB-30 / NUCALORIC // REF`, rear vertical riser pipes), two towering glossy bubbly pill-shaped vertical fractionating capsule towers (hot-magenta/matte-black + chalk-white/acid-lime), thick bent bright-magenta & acid-lime overhead pressure arches rising to 14m, elevated gridded steel catwalk wrapping both towers with brushed-steel railings, glowing bio-teal chemical sight-glass vat with animated spinning vortex rotor, and 4 flush mixed belt/pipe ports.
  - **Canister Sealer (`CS-10`, ~6m tall × 6m × 6m)**: Split-half chalk-white & matte-carbon chassis pairing a glossy bubbly sky-teal fluid pressure dome (`CS-10 / NUCALORIC // PKG`, glowing vertical liquid sight glass, crimson lower meter bay) with an open mechanical canister-filling press (bright acid-lime pneumatic actuators, animated stamping press head, gleaming silver canisters lined along the fill track), crowned by a rooftop hot-magenta/black horizontal buffer pill tank and 4 flush belt/pipe ports.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless mixed-port audit (`4/4` ports connected on both `PB-30` and `CS-10`), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1420.png`).



## Machine Visual & Sizing Overhaul (Batch 7: Phase-Mix Reactor `PM-75` & Synchrotron Collider `SC-500`)
- **Footprints, Mixed I/O Ports, Collision & Animations (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Upgraded `blender` (`PM-75`) to a **`6×5` footprint** (`12m × 10m`, 2 belt IN + 2 pipe IN across back `lx = 1..4` and 1 belt OUT + 1 pipe OUT on front `lx = 2, 3`) and `synchrotron` (`SC-500`) to a **`7×6` footprint** (`14m × 12m`, 2 belt IN + 1 pipe IN on back `lx = 2..4` and 1 centered belt OUT on front `lx = 3`).
  - Updated physical OBB collision extents (`PM-75`: `10.96m × 9.36m × 11.0m`, `SC-500`: `13.44m × 11.24m × 12.0m`), rooftop power pins (`11.06m` / `12.08m`), and `SC-500`'s Z-axis vertical plasma chamber spin.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Phase-Mix Reactor (`PM-75`, ~11m tall × 11m × 10m)**: Heavy matte-carbon cradle frame (`PM-75 / SEKIGUCHI // MIX`) framing a massive glossy emerald-green spherical mixing chamber with 4 flared sculpted acid-lime polymer buttress pillars, glowing crimson/white equatorial seam bands, animated upper orbital impeller ring, twin angled chalk-white cryo-condenser pill drums with heavy looping dark overhead conduits, and 6 flush belt/pipe ports.
  - **Synchrotron Collider (`SC-500`, ~12m tall × 14m × 12m)**: Monumental matte-carbon chamfered gantry arch with overhead brushed-steel observation bridge & railings, crisp chalk-white front anchor buttresses (`SC-500 / ARACHNE // SYNC`), colossal upright accelerator ring wrapped in 16 tangent-aligned alternating glossy hot-magenta, chalk-white & matte-black superconducting magnet coils, glowing electric-violet spinning central plasma collision chamber & core, heavy diagonal cable harnesses, and 4 flush mixed ports.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless mixed-port audit (`6/6` ports on `PM-75`, `4/4` ports on `SC-500`), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1606.png`).



## Machine Visual & Sizing Overhaul (Batch 8: Anomaly Transmuter `AT-250` & Quantum Loom `QL-1000`)
- **Footprints, Mixed I/O Ports, Collision & Animations (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Upgraded `transmuter` (`AT-250`) to a **`4×5` footprint** (`8m × 10m`, 2 belt IN on back `lx = 1, 2` and 1 belt OUT + 1 pipe OUT on front `lx = 1, 2`) and `quantum_loom` (`QL-1000`) to an **`8×6` footprint** (`16m × 12m`, 3 belt IN + 1 gas pipe IN across back `lx = 2..5` and 1 belt OUT + 1 gas pipe OUT on front `lx = 3, 4`), and bumped `getBuildingAtTile` bounding-box check from `8` to `10`.
  - Updated physical OBB collision extents (`AT-250`: `7.64m × 9.24m × 11.0m`, `QL-1000`: `14.90m × 11.50m × 15.0m`), rooftop power pins (`11.06m` / `15.06m`), levitating geometric prism animation for `AT-250`, and smooth gyroscopic ring rotation for `QL-1000`.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Anomaly Transmuter (`AT-250`, ~11m tall × 8m × 9m)**: Stark obsidian matte-black monolithic twin towers angled slightly inward (`AT-250 / COMPILER // XMT`, white magnetic field projector lenses) framing a levitating glowing violet geometric prism & geodesic lattice suspended between upper/lower magnetic containment platters, clamped along the sides with stacked inflated glossy chalk-white, cobalt-blue, bio-teal & hot-magenta field-stabilizer pods over an acid-lime chevron base deck and 4 flush mixed ports.
  - **Quantum Loom (`QL-1000`, ~15m tall × 15m × 12m)**: Cathedral-scale matte-black & chalk-white architectural gantry (`QL-1000 / COMPILER // LOOM`) framing three concentric spinning metallic & blazing hot-magenta quantum encoder rings suspended over a dark reflective obsidian chamber pool, anchored by four huge bubbly sculpted glossy bio-teal & crimson-pink corner harmonic dampener towers, a sweeping circular white/crimson perimeter walkway ring, acid-lime & cobalt-blue lower bays, and 6 flush mixed ports.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless mixed-port audit (`4/4` ports on `AT-250`, `6/6` ports on `QL-1000`), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1844.png`).



## Machine Visual & Sizing Overhaul (Batch 9: Biomass Burner `G-01` & Solar Array `SP-12`)
- **Footprints, Starter Valley Layout, Collision & Power Pins (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`, `src/client/renderer.ts`)**:
  - Upgraded both `biomass_burner` (`G-01`) and `solar_panel` (`SP-12`) to **`2×2` footprints** (`4m × 4m`).
  - Updated physical OBB collision extents (`G-01`: `3.92m × 4.16m × 4.55m`, `SP-12`: `3.88m × 3.12m × 3.50m`) and exact rooftop power cable pin offsets (`G-01`: `4.56m` on rear-left mast, `SP-12`: `3.52m` between ceramic insulators).
  - Relocated the pre-placed starter `biomass_burner` in `src/shared/simulation.ts` to `(-4, -3)` (`dir = 1`, wired to pole `(-2, -4)`) to keep a clean 2m walkway between `M-01` and `G-01` with zero overlap.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Biomass Burner (`G-01`, ~4.5m tall × 3.8m × 4.5m)**: Compact matte-carbon & chalk-white ribbed generator base with a chunky bubbly acid-lime fuel hopper bulging on the right flank (`G-01 / NUCALORIC // BIO`), glowing green combustion vent louvers, stubby angled black exhaust muffler with crimson collar ring, top recessed cooling fan, insulated brushed-copper & bio-teal corner power terminal mast, and a flush rear orange `INPUT` belt chute (`lx = 0`).
  - **Solar Array (`SP-12`, ~3.5m tall × 4m wide)**: Wide matte-carbon & chalk-white A-frame pedestal (`SP-12 / CYBERACME // SOL`) cradling a bubbly rounded chalk-white & cobalt-blue battery pack underneath, twin brushed-aluminum tracking struts with draped cables, wide tilted monocrystalline dark cobalt-blue solar wing with acid-lime L-shaped corner brackets, and twin top ceramic insulator pins.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless starter layout audit (`0` overlaps, `G-01` powered, `SP-12` placeable), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1900.png`).



## Machine Visual & Sizing Overhaul (Batch 10: Thermal Generator `TG-75` & Fuel-Powered Generator `FG-250`)
- **Footprints, I/O Ports, Collision, Animations & Power Pins (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Upgraded `coal_generator` (`TG-75`) to a **`4×6` footprint** (`8m × 12m`, rear belt IN on `lx = 1` + rear water pipe IN on `lx = 2`) and `fuel_generator` (`FG-250`) to a **`4×4` footprint** (`8m × 8m`, rear fuel pipe IN on `lx = 1`).
  - Updated physical OBB collision extents (`TG-75`: `7.76m × 11.24m × 14.0m`, `FG-250`: `6.90m × 6.90m × 13.0m`), elevated power cable pins (`TG-75`: `14.05m` on insulated lattice pylon, `FG-250`: `13.08m` atop overhead chalk-white exhaust shroud), and dedicated Z-axis front jet-turbine intake fan spin for `FG-250`.
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Thermal Generator (`TG-75`, ~14m tall × 8m × 11m)**: Long brutalist matte-black & chalk-white ribbed turbine hall deck (`+ TG-75 / TRAXUS // PWR`, ember slit), huge two-tone bubbly pill-shaped glossy crimson-and-black horizontal boiler drum with clamping saddles & hoses, twin towering angular chalk-white & orange-striped steam exhaust smokestacks, glossy bio-teal `H2O CONDENSER` side pod with cyan sight glass, acid-lime upper turbine fascia & wrap-around rooftop service catwalk with maintenance ladder & spinning cooling fan, open-truss insulated power pylon, and flush side-by-side rear orange belt + bolted cyan water-pipe ports.
  - **Fuel-Powered Generator (`FG-250`, ~13m tall × 7m wide)**: Heavy four-legged splayed matte-carbon gantry base suspending a ribbed central vertical jet-turbine core wrapped in 4 organically curving glossy bubbly amber-yellow, hot-magenta & acid-lime pressurized fuel-injection pods (`FG-250 / NUCALORIC // TURB`), crowned by a sharp rectilinear chalk-white overhead exhaust shroud with recessed illuminated 8-blade spinning jet-turbine intake fan, triple looping black rear fuel hoses, and a rear bolted amber-ringed fuel pipe input manifold.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless port & power generation audit (`TG-75`: 2/2 ports snapped, 75 MW powered; `FG-250`: 1/1 pipe snapped, 250 MW powered), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_1945.png`).



## Machine Visual & Sizing Overhaul (Batch 11: Fission Reactor `FR-2500`)
- **Footprint, I/O Ports, Collision & Power Pin (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Upgraded `fission_reactor` (`FR-2500`) to a monumental **`7×7` footprint** (`14m × 14m`, rear orange fuel-rod belt IN on `lx = 2`, rear large water pipe IN on `lx = 4`, front emerald-green nuclear-waste belt OUT on `lx = 3`).
  - Updated physical OBB collision extents (`13.64m × 13.64m × 20.0m`) and elevated the insulated 2.5 GW power cable mast pin to `15.65m` (`ox = -3.6, oz = -4.2`) atop the front-left reactor hall roof.
- **Monumental Marathon Graphic Realism 3D Model (`src/client/renderer.ts`)**:
  - **Fission Reactor (`FR-2500`, ~20m tall × 14m × 14m)**: Brutalist matte-black & chalk-white reinforced nuclear containment fortress combining a massive ribbed circular cooling-tower drum and boxy armored reactor hall (`FR-2500 / MIDA // FISSION`, glowing neon-green Cherenkov core slits behind vertical radiation louvers, MIDA downward-chevron blast doors with crimson lintels, rooftop control-rod containment hatches), crowned by a sculpted 20m `LatheGeometry` hyperbolic cooling tower split between glossy dark-slate lower skirt and vivid flared glossy acid-lime upper bell with rolled torus lip and spinning Cherenkov core ring (`animPart`), flanked by 4 chunky rounded crimson-and-white radiation-shielded coolant capsule tanks, multi-level wrap-around steel & acid-lime catwalks + exterior staircase, and 3 flush I/O ports (`FUEL-ROD IN`, bolted `WATER PIPE IN`, and front `WASTE OUTPUT`).
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless 3-port & 2,500 MW simulation audit (`fuelSnap: in`, `waterSnap: in`, `wasteSnap: out`, `capMW: 2500`), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2051.png`).



## Machine Visual & Sizing Overhaul (Batch 12: Power Poles Mk.1 / Mk.2 / Mk.3 — `P-01`, `P-02`, `P-03`)
- **Colliders & Power Cable Crown Pins (`src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Updated OBB collision heights & extents for all three `1×1` tiers (`P-01`: `5.0m`, `P-02`: `6.5m`, `P-03`: `8.5m`) and aligned `getPowerPinPos` cable attachment heights cleanly to each crown (`4.92m`, `6.38m`, `8.38m`).
- **High-Detail Escalating Marathon 3D Lineup (`src/client/renderer.ts`)**:
  - **Power Pole Mk.1 (`P-01`, ~5m tall)**: Matte-carbon & chalk-white square column (`P-01` stencil + diagonal hazard stripes), chunky bubbly bio-teal base transformer capacitor pod with rubber conduit jumper, and compact 4-pin stacked chalk-white ceramic insulator crown.
  - **Power Pole Mk.2 (`P-02`, ~6.5m tall)**: Split matte-carbon/white base pedestal (`P-02`), 5-bay X-braced open steel truss shaft with central cable bundle, two-tone bubbly acid-lime & amber mid-shaft voltage regulator capsule, and dual crossarms carrying 7 glowing acid-lime stacked insulator lugs.
  - **Power Pole Mk.3 (`P-03`, ~8.5m tall)**: Flared matte-carbon brutalist pylon base (`P-03`), 6-bay tapered steel lattice tower, twin flanking bubbly cobalt-blue & chalk-white harmonic capacitor drums with jumper hoses, and heavy quad-arm high-voltage crown with 10 glowing cyan cable anchor nodes.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless in-place upgrade audit (`P-01 → P-02 → P-03` preserving all power lines & powered state), and live browser side-by-side wired lineup check at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2163.png`).



## Machine Visual & Sizing Overhaul (Batch 13: Conveyor Belts Mk.1–Mk.5 — `L-01` to `L-05`)
- **Tier-Specific Belt Textures & Collision (`src/client/marathonStyle.ts`, `src/shared/collision.ts`)**:
  - Upgraded `createMarathonBeltTexture` with distinct scrolling tread designs across all 5 tiers: matte-black ribbed rubber chevron (`L-01`/`L-02`), heavy brushed-steel articulated roller slats (`L-03`), precision cobalt/cyan dual-channel track (`L-04`), and obsidian mag-lev induction deck with glowing magenta flux rails (`L-05`).
  - Widened belt OBB collision half-width from `0.56m` to `0.60m` (`1.20m` width, `0.88m` height) to match the new 1.2m rail silhouettes while keeping the exact `0.70m` item ride height.
- **5-Tier Marathon Evolution 3D Models (`src/client/renderer.ts`)**:
  - Rebuilt both flat straight segments and C1-continuous 3D curved/sloped ribbons + side spurs with sleek centered matte-carbon telescopic/architectural pylons and glowing trim collars:
    - **`L-01` (Mk.1)**: Matte-black rubber chevron track, beveled acid-lime rail caps, chalk-white & carbon `"L-01"` hazard stencil skirts, cylindrical telescopic pylon.
    - **`L-02` (Mk.2)**: Reinforced glossy bio-teal side bumpers with recessed chalk-white `"L-02"` stencil plates & chamfered carbon architectural stanchion.
    - **`L-03` (Mk.3)**: Heavy industrial-orange armored side ribs clamping exposed brushed-steel roller housings over a brutalist carbon stanchion.
    - **`L-04` (Mk.4)**: Glossy cobalt-blue semi-shrouded rounded polymer rails overhanging the track edges with glowing cyan inner guide strips & telescopic pylon.
    - **`L-05` (Mk.5)**: Apex hot-magenta & chalk-white aerodynamic mag-lev cowlings (`"L-05"`), floating glowing magenta inner guide strips & glowing magenta pylon collar.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless `L-01 → L-05` in-place upgrade audit, and live browser 5-tier lineup + curve inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2341.png`).



## Machine Visual & Sizing Overhaul (Batch 14: Fluid Pipe `P-04`)
- **Scale, Port Alignment & Collision (`src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Raised pipeline centerline to `y = 0.72m` (flush with every redesigned machine's circular pipe nozzle) and thickened tube radius to `0.30m` (`~0.84m` across pressure couplings), updating OBB collision to `0.96m × 0.96m × 1.12m`.
- **Modular Marathon Pressurized Pipeline Kit (`src/client/renderer.ts`)**:
  - Rebuilt straight segments, ramp inclines, smooth 90° swept elbows, and 3-/4-way manifold junctions in `createConnectedPipeMesh`:
    - Glossy industrial copper-orange pressure tubes clad with matte-carbon `"P-04 / NUCALORIC // PIPE"` armor sleeves and hazard stripes.
    - Chunky bubbly rounded chalk-white pressure-collar couplings with 6 radial chrome bolts and acid-lime flow indicator bands.
    - Recessed glowing fluid-color sight-glass windows (and manifold top sight domes) encircled by pulsing acid-lime & brushed-steel flow rings.
    - Sturdy matte-carbon twin-pillar A-frame support brackets with brushed-steel cradle saddles.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), and live browser inspection of straight, 90° elbow, and T-junction assemblies at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2374.png`).



## Machine Visual & Sizing Overhaul (Batch 15: Storage Crate `ST-08`)
- **Footprint, Starter Layout, Flora Pruning & Collision (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`)**:
  - Upgraded `storage` (`ST-08`) to a **`2×3` footprint** (`4m × 6m`, linear `lx = 0` back orange belt IN + front emerald belt OUT) with physical OBB collision `4.12m × 5.96m × 4.48m`.
  - Repositioned the starter automation line's end crate to `(9, -6)` (`dir = 1`, docking flush to belt `(6, -6)`) and spaced the three Dev Supply Crates along `(-5, 0)`, `(-2, 0)`, and `(2, 0)` with a clean central avenue from spawn.
  - Added automatic starter flora/boulder pruning in `createDefaultWorld` so zero rocks or bushes ever intersect pre-placed starter buildings or supply crates.
- **High-Detail Marathon Cargo Container 3D Model (`src/client/renderer.ts`)**:
  - **Storage Crate (`ST-08`, ~4.5m tall × 4.5m wide × 6m long)**: Rectilinear chalk-white & matte-carbon armored shipping container shell with 6 upper/lower structural side ribs, bold `"ST-08 / TRAXUS // CARGO"` + orange hazard-striped side panels, chunky rounded bubbly bio-teal polymer corner bumpers across all 4 vertical corners, recessed dual-flank segmented vertical LED fill-level bar strips dynamically reflecting live fill state, overhead acid-lime crane lifting frame with steel hoist rings & shock cables, and flush rear orange `INPUT` + front emerald-green `OUTPUT` conveyor chutes.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless starter audit (`0` overlaps, `0` flora hits, live belt delivery into `(9, -6)`), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2425.png`).



## Machine Visual & Sizing Overhaul (Batch 16: Orbital DCON Uplink `DCON-01`)
- **Monumental Scale, Ports, Collision & Starter Valley Placement (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`)**:
  - Upgraded `orbital_uplink` (`DCON-01`) to a **`6×6` footprint** (`12m × 12m`, physical deck `11.2m × 11.4m`, height `16.2m` + `60m` sky-tether beam) with `11.28m × 11.48m × 16.2m` OBB collision.
  - Centered its twin side-by-side rear orange belt INPUT chutes at `lx = 2, 3` (`z = +11.005`) and positioned the pre-placed starter `DCON-01` at `(2, -14)` (`dir = 0`, facing North so both cargo inputs face South toward the starter factory across a clean 4m highway).
- **High-Detail Marathon Charter Space Elevator Launch Pad (`src/client/renderer.ts`)**:
  - Built a brutalist matte-black & chalk-white launch deck (`DCON-01 / CHARTER ORBITAL PAD` & `CYBERACME // ORBITAL` plaques, red-and-lime diagonal floor chevrons, exterior steel staircase, acid-lime safety catwalks, 4 chunky corner telemetry domes), three 14.8m tapered launch-guide pylons clamping a sculpted `LatheGeometry` bubbly bio-teal & chalk-white orbital cargo drop-capsule, a rotating upper telemetry ring (`animPart`) & luminous 60m vertical sky-tether beam, and twin flush rear orange `CARGO INPUT` chutes paired with upper rear-deck orange loading hoppers.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless starter audit (`0` overlaps, `0` flora hits, `2/2` belt ports snapping), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2574.png`).



## Machine Visual & Sizing Overhaul (Batch 17: Black Market Deconstructor `BM-09` & Runner Shell Armory `SA-04`)
- **Footprints, Ports, Collision & Power Pin (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/client/renderer.ts`)**:
  - Upgraded `sink` (`BM-09`) to a **`3×3` footprint** (`6m × 6m`, centered back orange belt IN on `lx = 1`, OBB `5.56m × 6.0m × 6.5m`, rooftop insulated power mast at `6.52m`) and `shell_armory` (`SA-04`) to a **`3×2` footprint** (`6m × 4m`, OBB `4.56m × 3.48m × 4.05m`).
- **High-Detail Marathon Graphic Realism 3D Models (`src/client/renderer.ts`)**:
  - **Black Market Deconstructor (`BM-09`, ~6.5m tall × 5.5m × 6.5m)**: Boxy matte-carbon & chalk-white crusher bunker (`BM-09 / TRAXUS // DECON`, vertical black/acid-lime hazard pillar strips, twin bubbly acid-lime lower hydraulic canisters), exposed tilted armored top shredder hopper with massive spinning brushed-steel grinder tooth drum (`animPart`), chunky bubbly crimson-and-black side hopper shroud with corrugated hoses, glowing orange Syndicate Scrip printer kiosk terminal built into the front flank, and flush rear orange `SURPLUS INPUT` chute.
  - **Runner Shell Armory (`SA-04`, ~4m tall × 4.5m × 3.5m)**: Matte-carbon & chalk-white walk-up workbench canopy crowned by a chunky bubbly hot-magenta & cobalt-blue overhead fabrication hood (`SA-04`, `+ ARACHNE // ARMORY`, drooping dark power cables), illuminated recessed horizontal weapon display bay framing a sculpted 3D Spike Carbine rifle with twin articulated micro-caliper robotic arms & floating wireframe reticle, glowing cyan touch-display console screen, bubbly magenta/cobalt lower corner bumpers, and modular gear drawers below.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless placement & belt-snap audit, and live browser side-by-side inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2798.png`).



## Machine Visual & Sizing Overhaul (Batch 18 — Final: Cradle Telemetry Lab `CTL-03`)
- **Footprint, Collision & Starter Valley Placement (`src/shared/recipes.ts`, `src/shared/collision.ts`, `src/shared/simulation.ts`)**:
  - Upgraded `telemetry_lab` (`CTL-03`) to a **`3×2` footprint** (`6m × 4m`, OBB `5.30m × 3.96m × 4.65m`) and placed the pre-placed starter lab at `(-3, -10)` (`dir = 2`, facing South toward the starter factory across a 4m corridor, framing the NW horizon opposite `DCON-01`).
- **High-Detail Marathon Xenobiology Lab 3D Model (`src/client/renderer.ts`)**:
  - **Cradle Telemetry Lab (`CTL-03`, ~4.5m tall × 5m × 4m)**: Crisp chalk-white & matte-carbon modular field-lab wings (`CTL-03 / SEKIGUCHI // LAB`, diagonal hazard stripes, recessed lower horizontal acid-lime & bio-teal pressure tanks), prominent transparent cylindrical glass bio-containment chamber framed by inflated acid-lime containment cushion collars and glowing emerald stasis rings revealing a rotating faceted emerald-green crystal specimen (`animPart`), twin-lobe glossy bubbly acid-lime & bio-teal optical sensor pods with conduit hoses, compact angled rooftop parabolic satellite telemetry dish, and a cantilevered multi-screen walk-up research desk with 3 glowing monitors in front.
- **Milestone Complete**: All 5 sections (Extraction, Production, Power Generation & Distribution, Logistics & Storage, and Special / Ops & Research) from the 31-page `ForgeGrid — Machine & Logistics Concept Art Reference` are now 100% rebuilt, sized, port-aligned, and live-verified.
- Verified via `npm.cmd run test:dag` (0 errors), `npm.cmd run build` (0 errors), headless starter audit (`0` overlaps, `0` flora hits across all 15 starter structures), and live browser inspection at `http://127.0.0.1:5173/` (`0` console/WebGL errors, verified in `final_step_2857.png`).



## Progression Milestones, Guided Onboarding Pop-Ups, Field Manual Codex & Xbox Parity (`4979143`, `70bb7a4`, `b5be483`)
- **Headless Tier 0–9 Milestone & Gating Engine (`src/shared/milestones.ts`, `src/shared/types.ts`, `src/shared/simulation.ts`, `src/shared/saveState.ts`)**:
  - Implemented Satisfactory-inspired dual-gate asymmetric linearity with **30 HUB Milestones**: 6 strictly sequential hands-on **Tier 0 Onboarding** steps (`T0-01`–`T0-06`, with veteran `SKIP_ONBOARDING` support) unlocking **Paired Non-Linear Tiers 1–2**, followed by **Orbital DCON Phases 1–4** unlocking paired **Tiers 3–4**, **Tiers 5–6**, **Tiers 7–8**, and **Tier 9** with soft freighter dispatch cooldowns while unlocking buildings and recipes immediately.
  - Mapped 100% of all 59 player-buildable buildings and 150 recipes (reconciling all 13 `cradle_*` recipe tags and honoring `ENABLE_FISSION_MODULE`), enforcing Survival gating (`sandboxUnlockAll: false`) while keeping Dev Sandbox (`sandboxUnlockAll: true`) fully open.
  - Added **discovery-gated Cradle Telemetry Lab (`CTL-03`)** branches in Survival mode so the 4 Megacorp faction trees remain classified until the player harvests a specimen in the wild.
  - Backfilled `WorldState.progression.tutorial`, `activeMilestoneId`, `milestoneSubmitted`, and `milestoneCooldownSec` gracefully for legacy saves (auto-completing Tier 0 for already-developed worlds) and fixed `part_trax_beam` material checks on `TR-00` Maglev Rail placement/removal.
- **Progression-Capped UESC Threat Ceilings (`src/shared/uescCommander.ts`)**:
  - Capped Survival `warState.escalationTier` to the player's active Orbital DCON Phase (`Phase 1 → T1`, `Phase 2 → T2`, `Phase 3 → T3`, `Phase 4+ → T4`), preserving the 15-minute grace period, slow periodic raids, and zero retaliation waves while giving players breathing room between macro phases.
- **Headless Tutorial Director & 18 Periodic Explanation Cards (`src/shared/tutorial.ts`)**:
  - Added **18 visual 3-step Marathon Explanation Cards** (`OPS-00`–`END-08`) covering drop-in basics, power grids, belts/ports, 100% dismantle refunds, base defense & salvage, in-place upgrades, Cradle discovery, robot armies, pressurized fluids/thermal power, Maglev Unirail & timetables, artillery, dome shields, refinery byproduct backpressure, `RD-01`+`CIWS-01` IADS, missile silos, environmental hazards, and endgame megawatt surges, plus **5 War-Effort Unit & Defense Matchup Codex cards** (`SK-01`, `FG-02`, `SB-05`, `AM-08`, `IADS`).
  - Added the scripted low-risk **Step 0.5 UESC Recon Probe** (2× Skitter Drones) when deploying the first `DT-01` Kinetic Auto-Turret.
- **Marathon HUD Tracker, Briefing Pop-Ups, Runner Terminal Tabs & High-Res Icons (`index.html`, `src/client/style.css`, `src/client/ui.ts`, `src/client/main.ts`)**:
  - Added the collapsible top-right **Objective Tracker**, hybrid non-blocking slide-in **Briefing Toast-Card** (auto-deferred during combat), and centered **Explanation Card Spotlight Modal** (`[H]` quick-open; OFF by default in Sandbox with live toggle inside `⚙ DEV TOOLS [F8]`, ON by default in Survival).
  - Extended the unified Runner Terminal (`[Tab]`) with **`04 MILESTONES`** and **`05 FIELD MANUAL`** tabs, updated `[Q]` Build Catalog with Survival locked-blueprint preview cards, and sized building preview tiles (`104×65 px` 16:10 with code badges), milestone cost icons (`44×44 px`), and unlocked recipe icons (`36×36 px`) cleanly.
- **Full Xbox Controller Parity (`src/client/gamepad.ts`, `src/client/main.ts`, `src/client/ui.ts`)**:
  - Added `D-Up` tap (open active Briefing / `05 FIELD MANUAL`) and `D-Up` hold `0.42s` (dismiss active Briefing Toast), bidirectional `LB`/`RB` tab cycling across all 5 Runner Terminal tabs, modal shortcuts (`B` ack & close, `Y` jump to Field Manual / launch milestone / toggle pop-ups, `X` pin milestone / cycle manual categories), and live dynamic Xbox button badge translation across all explanation cards, tracker prompts, and controls help bars.
- Verified via `npm.cmd run test:dag` (0 errors in both fission modes), `npm.cmd run build` (0 errors), headless progression & reachability suite (30 milestones, 59/59 buildings, 150/150 recipes), and live browser verification across Survival & Sandbox modes (`0` console/network/WebGL errors).
