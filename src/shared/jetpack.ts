import { ItemId } from './types';

/**
 * Headless Jetpack (Thruster Pack `eq_thruster`) fuel registry, burst-charge state machine,
 * and vertical thrust physics — zero Three.js or DOM imports so it can be unit-tested directly.
 */

export const JETPACK_ITEM_ID: ItemId = 'eq_thruster';

export interface JetpackFuelSpec {
  id: ItemId;
  shortName: string;
  color: string;
  /** Seconds of continuous burn per full 100% burst tank */
  burnDurationSec: number;
  /** Upward thruster acceleration in m/s² (overcomes 18 m/s² gravity) */
  thrustAccel: number;
  /** Maximum upward climb speed in m/s while holding thrust */
  maxClimbSpeed: number;
  /** Crisp upward impulse on tap-thrust ignition (for short hops & fall-arrest feathering) */
  tapBoostVel: number;
  /** Seconds on the ground to recharge from 0% to 100% */
  rechargeSec: number;
}

/**
 * Compatible jetpack fuels in priority order (best energy density / thrust first).
 * Every ID matches an authoritative item in `src/data/items/`.
 */
export const JETPACK_FUELS: readonly JetpackFuelSpec[] = [
  {
    id: 'pkg_ion_fuel',
    shortName: 'ION FUEL',
    color: '#38bdf8',
    burnDurationSec: 5.2,
    thrustAccel: 31.5,
    maxClimbSpeed: 8.8,
    tapBoostVel: 3.8,
    rechargeSec: 1.05,
  },
  {
    id: 'pkg_rocket_fuel',
    shortName: 'ROCKET FUEL',
    color: '#f43f5e',
    burnDurationSec: 4.5,
    thrustAccel: 35.0,
    maxClimbSpeed: 9.8,
    tapBoostVel: 4.4,
    rechargeSec: 1.15,
  },
  {
    id: 'pkg_hyperfuel',
    shortName: 'HYPER-FUEL',
    color: '#ef4444',
    burnDurationSec: 4.0,
    thrustAccel: 30.0,
    maxClimbSpeed: 8.4,
    tapBoostVel: 3.6,
    rechargeSec: 1.15,
  },
  {
    id: 'pkg_fuel',
    shortName: 'COMB. FUEL',
    color: '#f59e0b',
    burnDurationSec: 3.4,
    thrustAccel: 27.5,
    maxClimbSpeed: 7.4,
    tapBoostVel: 3.3,
    rechargeSec: 1.2,
  },
  {
    id: 'pkg_biofuel',
    shortName: 'LIQ. BIO',
    color: '#84cc16',
    burnDurationSec: 3.8,
    thrustAccel: 25.5,
    maxClimbSpeed: 6.8,
    tapBoostVel: 3.0,
    rechargeSec: 1.2,
  },
  {
    id: 'fuel_biocell',
    shortName: 'BIO-CELL',
    color: '#b8e617',
    burnDurationSec: 2.7,
    thrustAccel: 24.5,
    maxClimbSpeed: 6.4,
    tapBoostVel: 2.9,
    rechargeSec: 1.25,
  },
];

export const JETPACK_FUEL_BY_ID: Record<ItemId, JetpackFuelSpec> = Object.fromEntries(
  JETPACK_FUELS.map((f) => [f.id, f])
);

export const DEFAULT_JETPACK_FUEL: JetpackFuelSpec = JETPACK_FUEL_BY_ID.pkg_fuel;

export function findBestJetpackFuel(
  inventory: Partial<Record<ItemId, number>>
): { spec: JetpackFuelSpec; count: number } | null {
  for (const spec of JETPACK_FUELS) {
    const count = inventory[spec.id] ?? 0;
    if (count > 0) {
      return { spec, count };
    }
  }
  return null;
}

export type JetpackStatus = 'unequipped' | 'ready' | 'thrusting' | 'recharging' | 'empty_air' | 'no_fuel';

export interface JetpackRuntimeState {
  /** Current pressurized burst fuel gauge (0.0 .. 1.0). Only recharges while grounded! */
  charge: number;
  /** Paid fuel credit remaining from the last consumed inventory fuel item (0.0 .. 1.0) */
  fuelCredit: number;
  /** Fuel spec currently loaded in the pressurized tank */
  loadedFuelId: ItemId | null;
  /** True while thrusters are actively firing this frame */
  isThrusting: boolean;
  /** True while grounded and actively refilling burst pressure */
  isRecharging: boolean;
  /** True after jumping from the ground until the player releases Jump (enables double-tap Jump in air) */
  mustReleaseJump: boolean;
  /** Prevents accidental ground bunny-hop on the exact frame a player lands while still holding thrust */
  suppressGroundJumpUntilRelease: boolean;
}

export function createJetpackRuntimeState(): JetpackRuntimeState {
  return {
    charge: 0,
    fuelCredit: 0,
    loadedFuelId: null,
    isThrusting: false,
    isRecharging: false,
    mustReleaseJump: false,
    suppressGroundJumpUntilRelease: false,
  };
}

export interface JetpackStepInput {
  dt: number;
  equipped: boolean;
  onGround: boolean;
  climbingLadder: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  velocityY: number;
  inventory: Partial<Record<ItemId, number>>;
}

export interface JetpackStepOutput {
  velocityY: number;
  isThrusting: boolean;
  didTapBurst: boolean;
  isRecharging: boolean;
  /** Set to an ItemId when 1 fuel item should be deducted from authoritative player inventory */
  consumedFuelId: ItemId | null;
  activeFuel: JetpackFuelSpec | null;
  fuelCount: number;
  status: JetpackStatus;
  charge: number;
}

/**
 * Advances jetpack burst-charge, ground-only fuel recharging, and airborne thrust/tap-burst physics.
 * Gravity (`18 m/s²`) is still applied by the caller right after this step.
 */
export function stepJetpack(state: JetpackRuntimeState, input: JetpackStepInput): JetpackStepOutput {
  const { dt, equipped, onGround, climbingLadder, jumpHeld, jumpJustPressed, inventory } = input;
  let velocityY = input.velocityY;
  let consumedFuelId: ItemId | null = null;
  let didTapBurst = false;

  if (!jumpHeld) {
    state.mustReleaseJump = false;
    state.suppressGroundJumpUntilRelease = false;
  }

  const bestInvFuel = findBestJetpackFuel(inventory);
  const loadedSpec = state.loadedFuelId ? (JETPACK_FUEL_BY_ID[state.loadedFuelId] ?? null) : null;
  const activeFuel = loadedSpec ?? bestInvFuel?.spec ?? null;
  const displayFuelCount =
    (loadedSpec ? (inventory[loadedSpec.id] ?? 0) : 0) || bestInvFuel?.count || 0;

  if (!equipped) {
    state.isThrusting = false;
    state.isRecharging = false;
    return {
      velocityY,
      isThrusting: false,
      didTapBurst: false,
      isRecharging: false,
      consumedFuelId: null,
      activeFuel,
      fuelCount: displayFuelCount,
      status: 'unequipped',
      charge: state.charge,
    };
  }

  if (climbingLadder) {
    state.isThrusting = false;
    state.isRecharging = false;
    return {
      velocityY,
      isThrusting: false,
      didTapBurst: false,
      isRecharging: false,
      consumedFuelId: null,
      activeFuel,
      fuelCount: displayFuelCount,
      status: state.charge > 0.01 ? 'ready' : bestInvFuel ? 'recharging' : 'no_fuel',
      charge: state.charge,
    };
  }

  // 1. GROUNDED: Thrusters off; recharge pressurized burst tank over a short duration using inventory fuel
  if (onGround) {
    state.isThrusting = false;
    state.isRecharging = false;

    if (state.charge < 0.999) {
      // Pick which fuel spec governs this recharge (prefer best available fuel when drawing a fresh unit)
      const refillSpec = state.fuelCredit > 0.001 && loadedSpec ? loadedSpec : (bestInvFuel?.spec ?? loadedSpec);
      if (refillSpec) {
        const desiredAdd = Math.min(1 - state.charge, dt / refillSpec.rechargeSec);
        if (state.fuelCredit < desiredAdd - 0.0001 && bestInvFuel) {
          // Consume 1 unit of fuel from inventory to replenish internal fuel credit (1 item = 1 full 100% tank!)
          consumedFuelId = bestInvFuel.spec.id;
          state.loadedFuelId = bestInvFuel.spec.id;
          state.fuelCredit += 1.0;
        }
        const actualAdd = Math.min(desiredAdd, state.fuelCredit, 1 - state.charge);
        if (actualAdd > 1e-6) {
          state.charge = Math.min(1, state.charge + actualAdd);
          if (1 - state.charge < 1e-6) state.charge = 1;
          state.fuelCredit = Math.max(0, state.fuelCredit - actualAdd);
          if (state.fuelCredit < 1e-6) state.fuelCredit = 0;
          state.isRecharging = state.charge < 0.999;
        } else if (state.fuelCredit < 1e-6) {
          state.fuelCredit = 0;
        }
      }
    }

    const updatedSpec = state.loadedFuelId ? (JETPACK_FUEL_BY_ID[state.loadedFuelId] ?? null) : bestInvFuel?.spec ?? null;
    const invCountAfter =
      (updatedSpec ? Math.max(0, (inventory[updatedSpec.id] ?? 0) - (consumedFuelId === updatedSpec.id ? 1 : 0)) : 0) ||
      (bestInvFuel ? Math.max(0, bestInvFuel.count - (consumedFuelId === bestInvFuel.spec.id ? 1 : 0)) : 0);

    const status: JetpackStatus = state.isRecharging
      ? 'recharging'
      : state.charge > 0.01
        ? 'ready'
        : 'no_fuel';

    return {
      velocityY,
      isThrusting: false,
      didTapBurst: false,
      isRecharging: state.isRecharging,
      consumedFuelId,
      activeFuel: updatedSpec,
      fuelCount: invCountAfter,
      status,
      charge: state.charge,
    };
  }

  // 2. AIRBORNE: Never recharges! Pressing Jump again after jumping (or pressing Jump while already in the air)
  // fires either a snappy tap-burst / fall-arrest impulse or continuous upward thrust until burst charge depletes.
  state.isRecharging = false;
  const spec = loadedSpec ?? bestInvFuel?.spec ?? DEFAULT_JETPACK_FUEL;

  const canActivate = !state.mustReleaseJump && jumpHeld && state.charge > 0.001;
  if (canActivate) {
    state.isThrusting = true;
    state.suppressGroundJumpUntilRelease = true;

    // Crisp tap-thrust ignition impulse: lets players tap Jump for short hops or to arrest a steep fall
    if (jumpJustPressed) {
      didTapBurst = true;
      if (velocityY < -1.8) {
        velocityY = Math.max(velocityY + spec.tapBoostVel * 1.55, -1.2);
      } else {
        velocityY = Math.min(spec.maxClimbSpeed, Math.max(velocityY + spec.tapBoostVel, 3.6));
      }
      state.charge = Math.max(0, state.charge - 0.04);
    }

    if (state.charge > 0.001) {
      // Extra fall-arrest braking while descending + steady upward thrust overcoming 18 m/s² gravity
      const fallBrake = velocityY < 0 ? 10.5 : 0;
      velocityY = Math.min(spec.maxClimbSpeed, velocityY + (spec.thrustAccel + fallBrake) * dt);
      state.charge = Math.max(0, state.charge - dt / spec.burnDurationSec);
    }

    if (state.charge <= 0.001) {
      state.charge = 0;
      state.isThrusting = false;
    }
  } else {
    state.isThrusting = false;
  }

  const status: JetpackStatus = state.isThrusting
    ? 'thrusting'
    : state.charge > 0.01
      ? 'ready'
      : bestInvFuel || state.fuelCredit > 0.01
        ? 'empty_air'
        : 'no_fuel';

  return {
    velocityY,
    isThrusting: state.isThrusting,
    didTapBurst,
    isRecharging: false,
    consumedFuelId: null,
    activeFuel: loadedSpec ?? bestInvFuel?.spec ?? null,
    fuelCount: displayFuelCount,
    status,
    charge: state.charge,
  };
}
