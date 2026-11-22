import { RecipeDefinition } from '../schema';
import { LAYER_0_RECIPES } from './layer_0';
import { LAYER_1_RECIPES } from './layer_1';
import { LAYER_2_RECIPES } from './layer_2';
import { LAYER_3_RECIPES } from './layer_3';
import { LAYER_4_RECIPES } from './layer_4';
import { LAYER_5_RECIPES } from './layer_5';
import { LAYER_6_RECIPES } from './layer_6';
import { LAYER_7_RECIPES } from './layer_7';
import { LAYER_8_RECIPES } from './layer_8';

/**
 * Merged Project Tau Ceti Recipe Registry — All 9 Layers (150 Recipes Total).
 * Strictly validated by `npm run test:dag`.
 */
export const RECIPE_LAYERS: readonly (readonly RecipeDefinition[])[] = [
  LAYER_0_RECIPES,
  LAYER_1_RECIPES,
  LAYER_2_RECIPES,
  LAYER_3_RECIPES,
  LAYER_4_RECIPES,
  LAYER_5_RECIPES,
  LAYER_6_RECIPES,
  LAYER_7_RECIPES,
  LAYER_8_RECIPES,
];

export const ALL_TAU_CETI_RECIPES: RecipeDefinition[] = RECIPE_LAYERS.flat();

export const TAU_CETI_RECIPES_BY_ID: Record<string, RecipeDefinition> = Object.fromEntries(
  ALL_TAU_CETI_RECIPES.map((recipe) => [recipe.id, recipe])
);
