import { BuildingCost, BuildingType, EnemyEntity, EnemyKind, ItemId, TeamId } from './types';

/**
 * Headless War-Effort Phase 1 Combat, Building Durability & 50% Salvage Helpers.
 * Zero Three.js or browser DOM dependencies — runs identically on browser client or authoritative server.
 */

export function getUnitTeam(unit: Pick<EnemyEntity, 'teamId'>): TeamId {
  return unit.teamId ?? 'uesc';
}

export function getUnitDisplayName(unit: Pick<EnemyEntity, 'kind' | 'teamId'>): string {
  const team = getUnitTeam(unit);
  if (team === 'player') {
    return unit.kind === 'trooper' ? 'FORGEGUARD STRIDER' : 'RECON SKITTER DRONE';
  }
  return unit.kind === 'trooper' ? 'UESC SECURITY TROOPER' : 'ARACHNE SPIDER BOT';
}

export function getDefaultUnitMaxHp(kind: EnemyKind): number {
  return kind === 'trooper' ? 110 : 55;
}

/**
 * Authoritative structural HP pool for every factory building and modular architecture block.
 * Fortifications (Armored Walls, Blast Doors, Perimeter Fences) soak heavy fire so defensive perimeters matter.
 */
export function getBuildingMaxHp(type: BuildingType): number {
  switch (type) {
    // Fortified 2x2 Architecture (AR-01 .. AR-08)
    case 'blast_door':
      return 450;
    case 'wall':
      return 380;
    case 'armored_fence':
      return 340;
    case 'foundation':
      return 320;
    case 'ramp':
      return 280;
    case 'ramp_wall':
      return 260;
    case 'window_wall':
      return 240;
    case 'glass_foundation':
      return 240;

    // Monumental & Endgame Infrastructure
    case 'orbital_uplink':
      return 1200;
    case 'fission_reactor':
      return 750;
    case 'quantum_loom':
      return 620;
    case 'synchrotron':
      return 560;
    case 'transmuter':
      return 480;
    case 'manufacturer':
      return 420;
    case 'blender':
      return 400;
    case 'coal_generator':
    case 'fuel_generator':
      return 360;
    case 'refinery':
      return 340;

    // Extraction & Standard Production
    case 'miner_mk3':
    case 'well_pressurizer':
      return 340;
    case 'miner_mk2':
    case 'foundry':
    case 'assembler':
    case 'fluid_extractor':
      return 260;
    case 'storage':
    case 'shell_armory':
    case 'telemetry_lab':
    case 'sink':
      return 220;
    case 'miner':
    case 'smelter':
    case 'constructor':
    case 'packager':
    case 'biomass_burner':
      return 190;
    case 'solar_panel':
    case 'drop_drill':
      return 140;

    // Logistics & Power Distribution
    case 'power_pole_mk3':
      return 150;
    case 'power_pole_mk2':
      return 125;
    case 'splitter':
    case 'merger':
      return 115;
    case 'power_pole':
    case 'pipe':
      return 100;
    case 'belt':
    case 'belt_mk2':
    case 'belt_mk3':
    case 'belt_mk4':
    case 'belt_mk5':
      return 85;
  }
}

/**
 * Computes a deterministic 50% construction-material refund when a building or structure
 * is destroyed in combat.
 *
 * - Even quantities refund exact half (`4 -> 2`, `2 -> 1`).
 * - Odd quantities across multi-item costs alternate rounding so total returned items stay ~50%
 *   (e.g., `1 poly_conc + 1 deimos_plate` returns `1` item instead of `0`).
 * - Single-unit 1-cost tiles (e.g., 1 belt costing 1 plate) refund 1 half the time based on
 *   deterministic tile parity `paritySeed` so belt lines average exact 50% without crate spam.
 */
export function computeSalvageRefund(
  costs: readonly BuildingCost[],
  paritySeed = 0
): Partial<Record<ItemId, number>> {
  const refund: Partial<Record<ItemId, number>> = {};
  let oddCarry = Math.abs(Math.trunc(paritySeed)) % 2;

  for (const c of costs) {
    if (c.amount <= 0) continue;
    let qty = Math.floor(c.amount / 2);
    if (c.amount % 2 === 1) {
      if (oddCarry === 0) {
        qty += 1;
      }
      oddCarry = 1 - oddCarry;
    }
    if (qty > 0) {
      refund[c.item] = (refund[c.item] ?? 0) + qty;
    }
  }

  return refund;
}

export function hasSalvageItems(items: Partial<Record<ItemId, number>>): boolean {
  for (const count of Object.values(items)) {
    if (count && count > 0) return true;
  }
  return false;
}
