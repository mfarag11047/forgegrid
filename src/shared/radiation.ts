/**
 * Project Tau Ceti — Headless Isotope & Nuclear Radiation Exposure Model.
 * Pure simulation logic (zero Three.js or DOM imports) shared by server/local simulation and HUD.
 *
 * Radiation sources:
 *   1. Proximity to radioactive resource deposits (`ore_isotope` nodes)
 *   2. Radioactive items carried directly in the Runner's inventory (`ore_isotope`, nuclear cells/rods/waste)
 *   3. Proximity to production machines, miners, belts, routers, storage crates, or active Fission Reactors
 *      holding or processing radioactive materials
 *
 * Shielding:
 *   - Full 100% radiation negation requires BOTH Hazard Suit (`eq_hazmat` in BODY) AND Helmet/Gas Mask (`eq_gasmask` in HEAD).
 *   - Wearing only Hazard Suit (BODY) provides 65% attenuation; wearing only Helmet/Gas Mask (HEAD) provides 25% attenuation.
 */
import { getBuildingCenterWorld, ITEMS } from './recipes';
import { BuildingEntity, PlayerState, TILE_SIZE, WorldState } from './types';

export type RadiationSourceKind = 'none' | 'node' | 'inventory' | 'machine' | 'reactor' | 'fallout';

export interface PlayerRadiationShield {
  hasSuit: boolean;
  hasHelmet: boolean;
  /** Fraction of radiation damage negated (0, 0.25, 0.65, or 1.0) */
  shieldFraction: number;
  /** True only when BOTH Hazard Suit (BODY) and Helmet/Gas Mask (HEAD) are equipped */
  fullySealed: boolean;
}

export interface PlayerRadiationExposure {
  inRadiation: boolean;
  /** Normalized 0..1 exposure intensity (independent of shielding, drives Geiger meter & visuals) */
  intensity: number;
  /** Unshielded radiation damage per second (HP/s) */
  rawDamagePerSec: number;
  /** Net HP/s applied to the player after Hazard Suit + Helmet shielding */
  effectiveDamagePerSec: number;
  /** Dominant source currently irradiating the player */
  primarySource: RadiationSourceKind;
  /** Human-readable HUD source label */
  sourceLabel: string;
  /** Active Runner body/head radiation seal state */
  shield: PlayerRadiationShield;
}

export function getItemRadiationWeight(itemId: string): number {
  const lvl = ITEMS[itemId]?.radiationLevel;
  if (!lvl || lvl === 'NONE') return 0;
  if (lvl === 'EXTREME') return 2.8;
  if (lvl === 'HIGH') return 1.8;
  return 1.0; // MODERATE (e.g. ore_isotope, nuc_iso_cell)
}

export function getPlayerRadiationShield(player: PlayerState): PlayerRadiationShield {
  const hasSuit = player.equipment?.body === 'eq_hazmat';
  const hasHelmet = player.equipment?.head === 'eq_gasmask';
  const fullySealed = hasSuit && hasHelmet;
  const shieldFraction = fullySealed ? 1.0 : hasSuit ? 0.65 : hasHelmet ? 0.25 : 0.0;
  return { hasSuit, hasHelmet, shieldFraction, fullySealed };
}

function getBuildingRadioactiveWeight(b: BuildingEntity): number {
  let weight = 0;

  for (const [id, count] of Object.entries(b.inputs)) {
    if (!count || count <= 0) continue;
    const w = getItemRadiationWeight(id);
    if (w > 0) weight += count * w;
  }

  for (const [id, count] of Object.entries(b.outputs)) {
    if (!count || count <= 0) continue;
    const w = getItemRadiationWeight(id);
    if (w > 0) weight += count * w;
  }

  for (const [id, count] of Object.entries(b.fuelInventory)) {
    if (!count || count <= 0) continue;
    const w = getItemRadiationWeight(id);
    if (w > 0) weight += count * w;
  }

  if (b.beltItems.length > 0) {
    for (const bi of b.beltItems) {
      const w = getItemRadiationWeight(bi.item);
      if (w > 0) weight += w * 1.5;
    }
  }

  if (b.routerQueue && b.routerQueue.length > 0) {
    for (const id of b.routerQueue) {
      const w = getItemRadiationWeight(id);
      if (w > 0) weight += w * 1.5;
    }
  }

  if (b.storageSlots.length > 0) {
    for (const slot of b.storageSlots) {
      if (!slot || slot.count <= 0) continue;
      const w = getItemRadiationWeight(slot.item);
      if (w > 0) weight += slot.count * w;
    }
  }

  if (b.type === 'fission_reactor' && b.fuelBurnRemaining > 0) {
    weight += 30;
  }

  return weight;
}

export function computePlayerRadiationExposure(
  state: WorldState,
  player: PlayerState
): PlayerRadiationExposure {
  const shield = getPlayerRadiationShield(player);
  const px = player.x;
  const pz = player.z;

  // 1. Proximity to radioactive resource deposits (Isotope Ore nodes)
  let nodeDps = 0;
  for (const n of Object.values(state.nodes)) {
    const w = getItemRadiationWeight(n.resource);
    if (w <= 0) continue;
    const nx = n.gx * TILE_SIZE;
    const nz = n.gz * TILE_SIZE;
    const radius = n.purity === 'pure' ? 16.0 : n.purity === 'normal' ? 13.5 : 11.0;
    const dx = px - nx;
    const dz = pz - nz;
    if (Math.abs(dx) > radius || Math.abs(dz) > radius) continue;
    const dist = Math.hypot(dx, dz);
    if (dist >= radius) continue;
    const falloff = Math.pow(Math.max(0, 1 - dist / radius), 1.35);
    const baseDps = n.purity === 'pure' ? 12.0 : n.purity === 'normal' ? 10.0 : 8.5;
    nodeDps += baseDps * w * falloff;
  }

  // 2. Radioactive materials carried in the Runner's inventory
  let invWeight = 0;
  for (const [itemId, count] of Object.entries(player.inventory)) {
    if (!count || count <= 0) continue;
    const w = getItemRadiationWeight(itemId);
    if (w > 0) invWeight += count * w;
  }
  const invDps = invWeight > 0 ? Math.min(16.0, 4.8 + Math.log1p(invWeight) * 2.4) : 0;

  // 3. Proximity to production machines, miners, belts, routers, storage crates & active Fission Reactors
  let machineDps = 0;
  let reactorDps = 0;
  for (const b of Object.values(state.buildings)) {
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const dx = px - center.cx;
    const dz = pz - center.cz;
    const maxCheckRadius = 15.5;
    if (Math.abs(dx) > maxCheckRadius || Math.abs(dz) > maxCheckRadius) continue;

    const bWeight = getBuildingRadioactiveWeight(b);
    if (bWeight <= 0) continue;

    const radius = Math.min(15.0, 8.0 + Math.log1p(bWeight) * 1.45);
    const dist = Math.hypot(dx, dz);
    if (dist >= radius) continue;

    const falloff = Math.pow(Math.max(0, 1 - dist / radius), 1.35);
    const dps = Math.min(15.0, 4.5 + Math.log1p(bWeight) * 2.0) * falloff;
    if (b.type === 'fission_reactor') {
      reactorDps += dps;
    } else {
      machineDps += dps;
    }
  }

  // 4. Temporary Tactical Fission Fallout Zones (from MS-01 Fission Warhead strikes!)
  let falloutDps = 0;
  for (const fz of state.falloutZones ?? []) {
    if (fz.remainingSec <= 0) continue;
    const dx = px - fz.x;
    const dz = pz - fz.z;
    if (Math.abs(dx) > fz.radius || Math.abs(dz) > fz.radius) continue;
    const dist = Math.hypot(dx, dz);
    if (dist >= fz.radius) continue;
    const falloff = Math.pow(Math.max(0, 1 - dist / fz.radius), 1.1);
    const fade = Math.min(1, fz.remainingSec / 10);
    falloutDps += 18.0 * falloff * fade;
  }

  const rawDamagePerSec = Math.min(24.0, nodeDps + invDps + machineDps + reactorDps + falloutDps);
  const inRadiation = rawDamagePerSec > 0.15;

  let primarySource: RadiationSourceKind = 'none';
  let sourceLabel = '';
  if (inRadiation) {
    const candidates: Array<{ kind: RadiationSourceKind; label: string; dps: number }> = [
      { kind: 'fallout', label: 'FISSION FALLOUT', dps: falloutDps },
      { kind: 'inventory', label: 'INVENTORY', dps: invDps },
      { kind: 'node', label: 'ISOTOPE DEPOSIT', dps: nodeDps },
      { kind: 'machine', label: 'PRODUCTION MACHINE', dps: machineDps },
      { kind: 'reactor', label: 'FISSION REACTOR', dps: reactorDps },
    ];
    candidates.sort((a, b) => b.dps - a.dps);
    primarySource = candidates[0].kind;
    sourceLabel = candidates[0].label;
  }

  const intensity = inRadiation ? Math.min(1, rawDamagePerSec / 12.0) : 0;
  const effectiveDamagePerSec = inRadiation ? rawDamagePerSec * (1 - shield.shieldFraction) : 0;

  return {
    inRadiation,
    intensity,
    rawDamagePerSec,
    effectiveDamagePerSec,
    primarySource,
    sourceLabel,
    shield,
  };
}
