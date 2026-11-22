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
