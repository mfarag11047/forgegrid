# Project Tau Ceti (ForgeGrid) — Sprint Changelog

## Step 0 — Guardrails, Schema, DAG Harness & Engine Foundation
- Added root `AGENTS.md` and scoped `.agents/rules/crafting-dag.md` Antigravity invariants.
- Added headless Zod-validated data schema (`src/data/schema.ts`), feature & progression config (`src/data/config.ts`), and empty layer registries (`src/data/items/index.ts`, `src/data/recipes/index.ts`).
- Built executable 5-invariant DAG verification suite (`scripts/test-dag.ts`, `npm.cmd run test:dag`).
- Upgraded `src/shared/` headless simulation for multi-output recipes with byproduct backpressure, variable oscillating `powerMW` ranges, and `WorldState.progression` (with `sandboxUnlockAll: true` for playtesting).
- Added Marathon faction-colored procedural 128×128 icon generator in `src/client/itemIcons.ts` for future 155-item rendering.
