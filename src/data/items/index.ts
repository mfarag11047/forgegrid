import { ItemDefinition } from '../schema';
import { LAYER_0_ITEMS } from './layer_0';
import { LAYER_1_ITEMS } from './layer_1';
import { LAYER_2_ITEMS } from './layer_2';
import { LAYER_3_ITEMS } from './layer_3';
import { LAYER_4_ITEMS } from './layer_4';
import { LAYER_5_ITEMS } from './layer_5';
import { LAYER_6_ITEMS } from './layer_6';
import { LAYER_7_ITEMS } from './layer_7';

/**
 * Merged Project Tau Ceti Item Registry.
 * Populated layer-by-layer (layer_0.ts .. layer_8.ts) and gated by `npm run test:dag`.
 */
export const ITEM_LAYERS: readonly (readonly ItemDefinition[])[] = [
  LAYER_0_ITEMS,
  LAYER_1_ITEMS,
  LAYER_2_ITEMS,
  LAYER_3_ITEMS,
  LAYER_4_ITEMS,
  LAYER_5_ITEMS,
  LAYER_6_ITEMS,
  LAYER_7_ITEMS,
];

export const ALL_TAU_CETI_ITEMS: ItemDefinition[] = ITEM_LAYERS.flat();

export const TAU_CETI_ITEMS_BY_ID: Record<string, ItemDefinition> = Object.fromEntries(
  ALL_TAU_CETI_ITEMS.map((item) => [item.id, item])
);
