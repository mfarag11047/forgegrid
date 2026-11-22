import { DEFAULT_FEATURE_FLAGS, ORBITAL_DCON_PHASES } from '../src/data/config';
import { ALL_TAU_CETI_ITEMS } from '../src/data/items/index';
import { ALL_TAU_CETI_RECIPES } from '../src/data/recipes/index';
import {
  ItemDefinition,
  ItemDefinitionSchema,
  MACHINE_PORT_LIMITS,
  RecipeDefinition,
  RecipeDefinitionSchema,
} from '../src/data/schema';

/**
 * Project Tau Ceti — Automated 5-Invariant Crafting DAG Verifier (`npm run test:dag`).
 *
 * Asserts:
 *  1. Schema & Global ID Uniqueness (Zod validation + zero duplicate item/recipe IDs)
 *  2. Forward-Only Layer Dependencies (every input/output item exists at item.layer <= recipe.layer)
 *  3. Physical Machine Port Compliance (SOLID vs LIQUID/GAS inputs & outputs within MACHINE_PORT_LIMITS)
 *  4. Graph Reachability / No Orphans (crafted items produced; non-terminal items consumed)
 *  5. Acyclic Topological Sort (Kahn's algorithm ignoring isByproductLoop & isUnpackageInversion)
 */

interface ValidationReport {
  fissionEnabled: boolean;
  itemCount: number;
  recipeCount: number;
  errors: string[];
  warnings: string[];
}

function validateGraph(fissionEnabled: boolean): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const activeItemsRaw = ALL_TAU_CETI_ITEMS.filter(
    (item) => fissionEnabled || item.requiresFeatureFlag !== 'ENABLE_FISSION_MODULE'
  );
  const activeRecipesRaw = ALL_TAU_CETI_RECIPES.filter(
    (recipe) => fissionEnabled || recipe.requiresFeatureFlag !== 'ENABLE_FISSION_MODULE'
  );

  // ---------------------------------------------------------------------------
  // Invariant 1: Zod Schema & Global ID Uniqueness
  // ---------------------------------------------------------------------------
  const itemsById = new Map<string, ItemDefinition>();
  for (let i = 0; i < activeItemsRaw.length; i++) {
    const parsed = ItemDefinitionSchema.safeParse(activeItemsRaw[i]);
    if (!parsed.success) {
      errors.push(
        `[Invariant 1: Item Schema] index=${i} (${activeItemsRaw[i]?.id ?? 'unknown'}): ${parsed.error.issues
          .map((iss) => `${iss.path.join('.')}: ${iss.message}`)
          .join('; ')}`
      );
      continue;
    }
    const item = parsed.data;
    if (itemsById.has(item.id)) {
      errors.push(`[Invariant 1: Unique Item ID] Duplicate item id "${item.id}"`);
    } else {
      itemsById.set(item.id, item);
    }
  }

  const recipesById = new Map<string, RecipeDefinition>();
  for (let i = 0; i < activeRecipesRaw.length; i++) {
    const parsed = RecipeDefinitionSchema.safeParse(activeRecipesRaw[i]);
    if (!parsed.success) {
      errors.push(
        `[Invariant 1: Recipe Schema] index=${i} (${activeRecipesRaw[i]?.id ?? 'unknown'}): ${parsed.error.issues
          .map((iss) => `${iss.path.join('.')}: ${iss.message}`)
          .join('; ')}`
      );
      continue;
    }
    const recipe = parsed.data;
    if (recipesById.has(recipe.id)) {
      errors.push(`[Invariant 1: Unique Recipe ID] Duplicate recipe id "${recipe.id}"`);
    } else {
      recipesById.set(recipe.id, recipe);
    }
  }

  // ---------------------------------------------------------------------------
  // Invariant 2 & 3: Forward-Only Layer Dependencies + Physical Port Compliance
  // ---------------------------------------------------------------------------
  const producedItems = new Set<string>();
  const consumedItems = new Set<string>();

  for (const recipe of recipesById.values()) {
    const limit = MACHINE_PORT_LIMITS[recipe.machine];
    let solidIn = 0;
    let fluidIn = 0;
    let solidOut = 0;
    let fluidOut = 0;

    for (const inp of recipe.inputs) {
      const item = itemsById.get(inp.itemId);
      if (!item) {
        errors.push(
          `[Invariant 2: Missing Input] Recipe "${recipe.id}" (L${recipe.layer}) references unknown item "${inp.itemId}"`
        );
        continue;
      }
      if (item.layer > recipe.layer) {
        errors.push(
          `[Invariant 2: Forward-Only] Recipe "${recipe.id}" (L${recipe.layer}) consumes "${item.id}" from future layer L${item.layer}`
        );
      }
      consumedItems.add(item.id);
      if (item.form === 'SOLID') solidIn++;
      else fluidIn++;
    }

    for (const out of recipe.outputs) {
      const item = itemsById.get(out.itemId);
      if (!item) {
        errors.push(
          `[Invariant 2: Missing Output] Recipe "${recipe.id}" (L${recipe.layer}) outputs unknown item "${out.itemId}"`
        );
        continue;
      }
      if (item.layer > recipe.layer) {
        errors.push(
          `[Invariant 2: Forward-Only] Recipe "${recipe.id}" (L${recipe.layer}) outputs "${item.id}" from future layer L${item.layer}`
        );
      }
      producedItems.add(item.id);
      if (item.form === 'SOLID') solidOut++;
      else fluidOut++;
    }

    if (solidIn > limit.maxSolidIn || fluidIn > limit.maxFluidIn) {
      errors.push(
        `[Invariant 3: Input Port Overflow] Recipe "${recipe.id}" on ${recipe.machine} uses ${solidIn}S+${fluidIn}F in (limit ${limit.maxSolidIn}S+${limit.maxFluidIn}F)`
      );
    }
    if (solidOut > limit.maxSolidOut || fluidOut > limit.maxFluidOut) {
      errors.push(
        `[Invariant 3: Output Port Overflow] Recipe "${recipe.id}" on ${recipe.machine} uses ${solidOut}S+${fluidOut}F out (limit ${limit.maxSolidOut}S+${limit.maxFluidOut}F)`
      );
    }
    if (limit.maxTotalOut !== undefined && solidOut + fluidOut > limit.maxTotalOut) {
      errors.push(
        `[Invariant 3: Combined Output Limit] Recipe "${recipe.id}" on ${recipe.machine} uses ${solidOut + fluidOut} total outputs (limit ${limit.maxTotalOut})`
      );
    }
  }

  // Mark Orbital DCON Charter items as consumed by the Orbital DCON Uplink structure
  for (const phase of ORBITAL_DCON_PHASES) {
    for (const req of phase.requirements) {
      consumedItems.add(req.itemId);
    }
  }

  // ---------------------------------------------------------------------------
  // Invariant 4: Graph Reachability (No Orphans)
  // ---------------------------------------------------------------------------
  const maxPopulatedLayer = activeItemsRaw.reduce((max, it) => Math.max(max, it.layer), -1);

  for (const item of itemsById.values()) {
    const acq = item.acquisition ?? 'crafted';
    const isRawOrWorld =
      acq === 'raw_node' ||
      acq === 'fluid_node' ||
      acq === 'gas_well' ||
      acq === 'harvest' ||
      acq === 'exploration' ||
      acq === 'sink_currency';

    if (!isRawOrWorld && !producedItems.has(item.id)) {
      errors.push(
        `[Invariant 4: Unproducible Item] Crafted item "${item.id}" (L${item.layer}) has no producing recipe`
      );
    }

    const isImplicitTerminal =
      item.isTerminal === true ||
      item.isOrbitalPhasePart === 5 ||
      item.category === 'equipment' ||
      item.category === 'ammo' ||
      item.category === 'currency' ||
      item.energyMJ !== undefined;

    if (!isImplicitTerminal && !consumedItems.has(item.id)) {
      // During incremental layer sprints (before Layer 8 is complete), items consumed in later layers
      // (e.g. L0 Poly-Concrete consumed in L2, L1 Biostrip Mesh consumed in L3/L4) emit a frontier warning.
      // Once Layer 8 is present (maxPopulatedLayer === 8), any unconsumed non-terminal item is a hard error.
      if (maxPopulatedLayer < 8) {
        warnings.push(
          `[Frontier L${item.layer} -> >L${maxPopulatedLayer}] "${item.id}" is awaiting downstream consumer in a future layer`
        );
      } else {
        errors.push(
          `[Invariant 4: Dead-End Orphan] Non-terminal item "${item.id}" (L${item.layer}) is never consumed by any recipe, Orbital Phase, or generator`
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Invariant 5: Acyclic Topological Sort (Kahn's Algorithm)
  // ---------------------------------------------------------------------------
  const adj = new Map<string, Set<string>>();
  const inDegree = new Map<string, number>();

  for (const id of itemsById.keys()) {
    adj.set(id, new Set());
    inDegree.set(id, 0);
  }

  for (const recipe of recipesById.values()) {
    if (recipe.isByproductLoop || recipe.isUnpackageInversion) continue;

    for (const inp of recipe.inputs) {
      if (!itemsById.has(inp.itemId)) continue;
      for (const out of recipe.outputs) {
        if (!itemsById.has(out.itemId) || inp.itemId === out.itemId) continue;
        const targets = adj.get(inp.itemId)!;
        if (!targets.has(out.itemId)) {
          targets.add(out.itemId);
          inDegree.set(out.itemId, (inDegree.get(out.itemId) ?? 0) + 1);
        }
      }
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  let visited = 0;
  while (queue.length > 0) {
    const u = queue.shift()!;
    visited++;
    for (const v of adj.get(u) ?? []) {
      const nextDeg = (inDegree.get(v) ?? 0) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    }
  }

  if (visited !== itemsById.size) {
    const cycleNodes = [...inDegree.entries()].filter(([, d]) => d > 0).map(([id]) => id);
    errors.push(
      `[Invariant 5: Cycle Detected] Kahn's topological sort found unintended cycle involving: ${cycleNodes.join(', ')}`
    );
  }

  return {
    fissionEnabled,
    itemCount: itemsById.size,
    recipeCount: recipesById.size,
    errors,
    warnings,
  };
}

function main(): void {
  const envFlag = process.env.ENABLE_FISSION_MODULE;
  const modes: boolean[] =
    envFlag === 'true'
      ? [true]
      : envFlag === 'false'
        ? [false]
        : [DEFAULT_FEATURE_FLAGS.ENABLE_FISSION_MODULE, false].filter((v, i, a) => a.indexOf(v) === i);

  let hasErrors = false;
  for (const fissionEnabled of modes) {
    const report = validateGraph(fissionEnabled);
    const label = fissionEnabled ? 'ENABLE_FISSION_MODULE=true' : 'ENABLE_FISSION_MODULE=false';
    console.log(
      `\n[test:dag] Mode: ${label} | Items: ${report.itemCount} | Recipes: ${report.recipeCount}`
    );

    if (report.itemCount === 0 && report.recipeCount === 0) {
      console.log('  ✓ Step 0 scaffold verified (0 layers populated yet; all 5 invariant checks ready).');
    }

    for (const w of report.warnings) {
      console.log(`  ⚠ ${w}`);
    }

    if (report.errors.length > 0) {
      hasErrors = true;
      for (const err of report.errors) {
        console.error(`  ✗ ${err}`);
      }
    } else if (report.itemCount > 0) {
      console.log('  ✓ All 5 DAG invariants passed with 0 errors.');
    }
  }

  if (hasErrors) {
    process.exit(1);
  }
}

main();
