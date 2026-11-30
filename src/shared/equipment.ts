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
  legs: 'Kinetic Striders (Boosted Jump + 1.75s Recharge)',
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

/** Item ID for Kinetic Striders leg exosuit equipment. */
export const STRIDERS_ITEM_ID: ItemId = 'eq_striders';
/** Cooldown duration (seconds) before the next Kinetic Striders boosted jump is ready. */
export const STRIDERS_COOLDOWN_SEC = 1.75;
/** Baseline ground jump vertical velocities (m/s) under gravity = 18 m/s². */
export const NORMAL_JUMP_VELOCITY = 7.2;
export const NORMAL_WADE_JUMP_VELOCITY = 6.4;
/** Boosted Kinetic Striders jump vertical velocities (m/s) -> ~4.84m apex dry (vs 1.44m normal). */
export const STRIDERS_JUMP_VELOCITY = 13.2;
export const STRIDERS_WADE_JUMP_VELOCITY = 10.8;

export interface StridersRuntimeState {
  cooldownRemaining: number;
}

export interface StridersStepInput {
  dt: number;
  equipped: boolean;
  /** True on the exact frame a ground jump is initiated. */
  triggerGroundJump: boolean;
  /** True when jumping out of knee/waist-deep water. */
  isWading: boolean;
}

export interface StridersStepOutput {
  equipped: boolean;
  /** Normalized recharge progress `0..1` (`1` = ready to fire boosted jump). */
  charge: number;
  cooldownRemaining: number;
  status: 'unequipped' | 'ready' | 'recharging';
  /** True on the exact launch frame when Kinetic Striders fired a boosted jump. */
  didBoostJump: boolean;
  /** Resulting vertical launch velocity if `triggerGroundJump` is true (otherwise 0). */
  jumpVelocity: number;
}

export function createStridersRuntimeState(): StridersRuntimeState {
  return { cooldownRemaining: 0 };
}

/**
 * Pure deterministic Kinetic Striders step:
 * - While equipped, smoothly recharges cooldown over `STRIDERS_COOLDOWN_SEC` (1.75s).
 * - On ground jump while fully charged, fires a powerful kinetic leap and starts recharge cooldown.
 * - Normal ground jumps continue working while recharging so movement is never blocked.
 */
export function stepKineticStriders(
  state: StridersRuntimeState,
  input: StridersStepInput
): StridersStepOutput {
  const safeDt = Math.max(0, Math.min(0.1, input.dt));

  if (!input.equipped) {
    state.cooldownRemaining = 0;
    return {
      equipped: false,
      charge: 0,
      cooldownRemaining: 0,
      status: 'unequipped',
      didBoostJump: false,
      jumpVelocity: input.triggerGroundJump
        ? input.isWading
          ? NORMAL_WADE_JUMP_VELOCITY
          : NORMAL_JUMP_VELOCITY
        : 0,
    };
  }

  if (state.cooldownRemaining > 0) {
    state.cooldownRemaining = Math.max(0, state.cooldownRemaining - safeDt);
  }

  let didBoostJump = false;
  let jumpVelocity = 0;

  if (input.triggerGroundJump) {
    if (state.cooldownRemaining <= 1e-4) {
      didBoostJump = true;
      state.cooldownRemaining = STRIDERS_COOLDOWN_SEC;
      jumpVelocity = input.isWading ? STRIDERS_WADE_JUMP_VELOCITY : STRIDERS_JUMP_VELOCITY;
    } else {
      jumpVelocity = input.isWading ? NORMAL_WADE_JUMP_VELOCITY : NORMAL_JUMP_VELOCITY;
    }
  }

  const charge = Math.max(0, Math.min(1, 1 - state.cooldownRemaining / STRIDERS_COOLDOWN_SEC));
  const status = state.cooldownRemaining > 1e-4 ? 'recharging' : 'ready';

  return {
    equipped: true,
    charge,
    cooldownRemaining: state.cooldownRemaining,
    status,
    didBoostJump,
    jumpVelocity,
  };
}
