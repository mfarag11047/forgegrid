# Project Tau Ceti (ForgeGrid) — Crafting & Production Invariants

## Architecture Rules
1. All Project Tau Ceti item definitions live in `src/data/items/layer_<N>.ts` and export a typed array validated by Zod against `ItemDefinitionSchema` in `src/data/schema.ts`.
2. All Project Tau Ceti recipe definitions live in `src/data/recipes/layer_<N>.ts` and reference ONLY `itemId` keys defined in layers `0..N`.
3. Never modify previously verified `layer_<k>.ts` files when implementing `layer_<N>` unless an explicit migration is approved in the implementation plan.
4. Keep `src/data/` and `src/shared/` 100% headless (zero Three.js or DOM imports) so the simulation remains server-authoritative and multiplayer-ready.
5. Keep progression & milestone infrastructure fully functional in simulation state (`WorldState.progression`), with `UNLOCK_ALL_PROGRESSION = true` (`sandboxUnlockAll: true`) enabled during playtesting so nothing is locked behind upgrades while iterating.

## Data Schema Invariants
- Every `id` (`itemId` and `recipe.id`) MUST be lowercase `snake_case` and globally unique across all layers.
- `form` MUST be `'SOLID' | 'LIQUID' | 'GAS'`.
- `stackSize` MUST be `50000` for `'LIQUID'` and `'GAS'`, and one of `[1, 50, 100, 200, 500]` for `'SOLID'`.
- Every recipe MUST specify `cycleTimeSec > 0` and obey the target machine's physical I/O port limits (`SOLID` belt inputs/outputs vs. `LIQUID | GAS` pipe inputs/outputs).
- Compute `ratePerMin = (60 / cycleTimeSec) * amount` deterministically via `computeRatePerMin()` — never hardcode conflicting rate fields.
- Intentional closed-loop byproducts (e.g., Coolant Water returned from Cetinite Scrap, Dark-Space Residue returned from Quantum Loom) MUST set `isByproductLoop: true`.
- Reversible fluid packaging/unpackaging inversions in `canister_sealer` MUST set `isUnpackageInversion: true` on the unpackaging recipe.
- Optional Hazard Fission items/recipes (Layer 7 and Layer 8's Anomaly Fission loop) MUST set `requiresFeatureFlag: 'ENABLE_FISSION_MODULE'`.

## Verification Gate (MANDATORY)
After adding or editing any layer file, run:
```bash
npm.cmd run test:dag
npm.cmd run build
```
Do NOT report a layer complete until all Zod schema, physical port-count, reachability, and Kahn's DAG integrity assertions pass with 0 errors (tested with `ENABLE_FISSION_MODULE` both enabled and disabled once Layer 7 is present) AND `tsc --noEmit && vite build` passes cleanly.
