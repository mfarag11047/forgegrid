---
trigger: glob
globs: "src/data/items/*.ts, src/data/recipes/*.ts"
description: "Enforce Marathon crafting graph schema, machine port limits, faction tags, and deterministic rate math when editing game items or recipes."
---

# Crafting Graph Validation Guidelines

1. Compute `ratePerMin = (60 / cycleTimeSec) * amount` deterministically using `computeRatePerMin()` — never hardcode conflicting rate fields.
2. Verify machine physical port constraints before saving any recipe:
   - `thermal_kiln` & `auto_fabricator`: max 1 SOLID in, 1 SOLID out.
   - `alloy_crucible` & `dual_integrator`: max 2 SOLID in, 1 SOLID out.
   - `petro_separator` & `canister_sealer`: max 1 SOLID + 1 FLUID/GAS in, 1 SOLID + 1 FLUID/GAS out.
   - `quad_assembler`: max 4 SOLID in, 1 SOLID out.
   - `phase_reactor`: max 2 SOLID + 2 FLUID/GAS in, 1 SOLID + 1 FLUID/GAS out.
   - `synchrotron`: max 2 SOLID + 1 FLUID/GAS in, 1 SOLID out.
   - `transmuter`: max 2 SOLID in, max 1 total out (1 SOLID *or* 1 FLUID/GAS out).
   - `quantum_loom`: max 3 SOLID + 1 FLUID/GAS in, 1 SOLID + 1 FLUID/GAS out.
   - `shell_armory`: max 4 SOLID in, 1 SOLID out.
   - `fission_reactor`: max 1 SOLID + 1 FLUID/GAS in, 1 SOLID out.
3. Keep faction tags strictly within:
   `TRAXUS | CYBERACME | SEKIGUCHI | NUCALORIC | MIDA | ARACHNE | COMPILER`.
4. Always run `npm.cmd run test:dag` after editing any item or recipe layer file.
