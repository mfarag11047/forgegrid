import { BodyEquipmentSlot, EquipmentSlotType, ItemId, PlayerEquipment } from './types';

export const HAND_EQUIPMENT_SLOT_COUNT = 9;

export const BODY_EQUIPMENT_SLOTS: readonly BodyEquipmentSlot[] = ['head', 'body', 'back', 'legs'];

export const EQUIPMENT_SLOT_LABELS: Record<EquipmentSlotType, string> = {
  head: 'HEAD',
  body: 'BODY',
  back: 'BACK',
  legs: 'LEGS',
  hands: 'HANDS',
};

export const EQUIPMENT_SLOT_HINTS: Record<EquipmentSlotType, string> = {
  head: 'Gas Mask / Hazard Helmet (seals Radiation with Suit)',
  body: 'Hazard Suit / Armor (seals Radiation with Helmet)',
  back: 'Glide / Thruster / Hover Rig',
  legs: 'Kinetic Striders',
  hands: 'Handheld Tools & Weapons',
};

/** Maps every equippable item ID to its target Runner body or hand slot. */
export const EQUIPMENT_ITEM_SLOT: Partial<Record<ItemId, EquipmentSlotType>> = {
  // HEAD
  eq_gasmask: 'head',
  // BODY
  eq_hazmat: 'body',
  // BACK
  eq_gliderig: 'back',
  eq_thruster: 'back',
  eq_hover_rig: 'back',
  // LEGS
  eq_striders: 'legs',
  // HANDS (tools, utilities & weapons)
  eq_kin_cutter: 'hands',
  eq_arc_baton: 'hands',
  eq_spike_gun: 'hands',
  eq_scanner: 'hands',
  eq_drop_drill: 'hands',
  eq_patch_kit: 'hands',
  eq_zipline: 'hands',
  eq_pulse_rifle: 'hands',
  ord_cluster: 'hands',
};

export function getEquipmentSlotForItem(itemId: ItemId): EquipmentSlotType | null {
  return EQUIPMENT_ITEM_SLOT[itemId] ?? null;
}

export function isEquippableItem(itemId: ItemId): boolean {
  return EQUIPMENT_ITEM_SLOT[itemId] !== undefined;
}

export function createDefaultPlayerEquipment(): PlayerEquipment {
  return {
    head: null,
    body: null,
    back: null,
    legs: null,
    hands: [
      'eq_kin_cutter',
      'eq_arc_baton',
      'eq_spike_gun',
      'eq_pulse_rifle',
      'eq_patch_kit',
      'eq_zipline',
      'eq_drop_drill',
      'ord_cluster',
      'eq_scanner',
    ],
  };
}
