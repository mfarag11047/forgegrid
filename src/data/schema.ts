import { z } from 'zod';

/**
 * Project Tau Ceti — Authoritative Zod Schema & Domain Contracts.
 * Pure headless TypeScript (zero Three.js or DOM imports).
 */

export const ItemFormSchema = z.enum(['SOLID', 'LIQUID', 'GAS']);
export type ItemForm = z.infer<typeof ItemFormSchema>;

export const FactionIdSchema = z.enum([
  'TRAXUS',
  'CYBERACME',
  'SEKIGUCHI',
  'NUCALORIC',
  'MIDA',
  'ARACHNE',
  'COMPILER',
]);
export type FactionId = z.infer<typeof FactionIdSchema>;

export const MachineIdSchema = z.enum([
  'extractor',
  'fluid_extractor',
  'well_pressurizer',
  'thermal_kiln',
  'auto_fabricator',
  'alloy_crucible',
  'dual_integrator',
  'petro_separator',
  'canister_sealer',
  'quad_assembler',
  'phase_reactor',
  'synchrotron',
  'transmuter',
  'quantum_loom',
  'shell_armory',
  'fission_reactor',
]);
export type MachineId = z.infer<typeof MachineIdSchema>;

export const RadiationLevelSchema = z.enum(['NONE', 'MODERATE', 'HIGH', 'EXTREME']);
export type RadiationLevel = z.infer<typeof RadiationLevelSchema>;

export const ItemAcquisitionSchema = z.enum([
  'crafted',
  'raw_node',
  'fluid_node',
  'gas_well',
  'harvest',
  'exploration',
  'sink_currency',
]);
export type ItemAcquisition = z.infer<typeof ItemAcquisitionSchema>;

export const ItemCategorySchema = z.enum([
  'ore',
  'fluid',
  'gas',
  'ingot',
  'part',
  'electronics',
  'fuel',
  'packaged',
  'nuclear',
  'quantum',
  'orbital',
  'equipment',
  'ammo',
  'bio',
  'currency',
]);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const FeatureFlagKeySchema = z.enum(['ENABLE_FISSION_MODULE']);
export type FeatureFlagKey = z.infer<typeof FeatureFlagKeySchema>;

export const SOLID_STACK_SIZES = [1, 50, 100, 200, 500] as const;
export const FLUID_BUFFER_STACK_SIZE = 50000;

const SNAKE_CASE_REGEX = /^[a-z][a-z0-9_]*$/;

export const ItemDefinitionSchema = z
  .object({
    id: z.string().regex(SNAKE_CASE_REGEX, 'id must be lowercase snake_case'),
    name: z.string().min(1),
    layer: z.number().int().min(0).max(8),
    faction: FactionIdSchema,
    form: ItemFormSchema,
    stackSize: z.number().int().positive(),
    energyMJ: z.number().positive().optional(),
    radiationLevel: RadiationLevelSchema.optional(),
    sinkPoints: z.number().int().nonnegative().nullable(),
    isOrbitalPhasePart: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
    acquisition: ItemAcquisitionSchema.optional(),
    category: ItemCategorySchema.optional(),
    /** Explicit terminal sink/end-product marker (e.g., Spent Breeder Waste, Equipment, Ammo, Scrip, P5 parts) */
    isTerminal: z.boolean().optional(),
    requiresFeatureFlag: FeatureFlagKeySchema.optional(),
    /** Optional hex tint override; defaults to FACTION_COLORS[faction] */
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  })
  .superRefine((item, ctx) => {
    if (item.form === 'LIQUID' || item.form === 'GAS') {
      if (item.stackSize !== FLUID_BUFFER_STACK_SIZE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stackSize'],
          message: `LIQUID/GAS items must use stackSize=${FLUID_BUFFER_STACK_SIZE} (got ${item.stackSize})`,
        });
      }
    } else if (!(SOLID_STACK_SIZES as readonly number[]).includes(item.stackSize)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['stackSize'],
        message: `SOLID items must use stackSize in [${SOLID_STACK_SIZES.join(', ')}] (got ${item.stackSize})`,
      });
    }
  });

export type ItemDefinition = z.infer<typeof ItemDefinitionSchema>;

export const RecipeIOSchema = z.object({
  itemId: z.string().regex(SNAKE_CASE_REGEX, 'itemId must be lowercase snake_case'),
  amount: z.number().positive(),
});
export type RecipeIO = z.infer<typeof RecipeIOSchema>;

export const PowerRangeSchema = z
  .object({
    min: z.number().nonnegative(),
    max: z.number().positive(),
  })
  .refine((p) => p.max >= p.min, { message: 'powerMW.max must be >= powerMW.min' });

export const RecipeDefinitionSchema = z.object({
  id: z.string().regex(SNAKE_CASE_REGEX, 'recipe id must be lowercase snake_case'),
  name: z.string().min(1),
  layer: z.number().int().min(0).max(8),
  machine: MachineIdSchema,
  cycleTimeSec: z.number().positive(),
  inputs: z.array(RecipeIOSchema),
  outputs: z.array(RecipeIOSchema).min(1),
  powerMW: PowerRangeSchema.optional(),
  /** Marks intentional closed-loop byproducts (e.g., Coolant Water from Cetinite Scrap, Dark-Space Residue from Quantum Loom) */
  isByproductLoop: z.boolean().optional(),
  /** Marks reversible canister_sealer unpackaging recipes ignored by Kahn's cycle check */
  isUnpackageInversion: z.boolean().optional(),
  requiresFeatureFlag: FeatureFlagKeySchema.optional(),
  /** Optional milestone/research ID — tracked even when UNLOCK_ALL_PROGRESSION is true */
  unlockMilestoneId: z.string().optional(),
  /** Extensible flag for future Alternate Recipes without refactoring the simulation engine */
  isAlternate: z.boolean().optional(),
});

export type RecipeDefinition = z.infer<typeof RecipeDefinitionSchema>;

export interface MachinePortLimit {
  maxSolidIn: number;
  maxFluidIn: number;
  maxSolidOut: number;
  maxFluidOut: number;
  /** Optional combined output cap (e.g., Anomaly Transmuter: 1 SOLID OR 1 FLUID/GAS out) */
  maxTotalOut?: number;
  basePowerMW: number;
  faction: FactionId;
  displayName: string;
}

/**
 * Physical machine port budgets & baseline power profiles enforced by `npm run test:dag`.
 */
export const MACHINE_PORT_LIMITS: Record<MachineId, MachinePortLimit> = {
  extractor: {
    maxSolidIn: 0,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 5,
    faction: 'TRAXUS',
    displayName: 'Extractor',
  },
  fluid_extractor: {
    maxSolidIn: 0,
    maxFluidIn: 0,
    maxSolidOut: 0,
    maxFluidOut: 1,
    basePowerMW: 20,
    faction: 'NUCALORIC',
    displayName: 'Fluid Extractor',
  },
  well_pressurizer: {
    maxSolidIn: 0,
    maxFluidIn: 0,
    maxSolidOut: 0,
    maxFluidOut: 1,
    basePowerMW: 150,
    faction: 'ARACHNE',
    displayName: 'Resource Well Pressurizer',
  },
  thermal_kiln: {
    maxSolidIn: 1,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 4,
    faction: 'TRAXUS',
    displayName: 'Thermal Kiln',
  },
  auto_fabricator: {
    maxSolidIn: 1,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 4,
    faction: 'TRAXUS',
    displayName: 'Auto-Fabricator',
  },
  alloy_crucible: {
    maxSolidIn: 2,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 16,
    faction: 'TRAXUS',
    displayName: 'Alloy Crucible',
  },
  dual_integrator: {
    maxSolidIn: 2,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 15,
    faction: 'CYBERACME',
    displayName: 'Dual-Feed Integrator',
  },
  petro_separator: {
    maxSolidIn: 1,
    maxFluidIn: 1,
    maxSolidOut: 1,
    maxFluidOut: 1,
    basePowerMW: 30,
    faction: 'NUCALORIC',
    displayName: 'Petro-Bio Separator',
  },
  canister_sealer: {
    maxSolidIn: 1,
    maxFluidIn: 1,
    maxSolidOut: 1,
    maxFluidOut: 1,
    basePowerMW: 10,
    faction: 'NUCALORIC',
    displayName: 'Canister Sealer',
  },
  quad_assembler: {
    maxSolidIn: 4,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 55,
    faction: 'CYBERACME',
    displayName: 'Quad-Core Assembler',
  },
  phase_reactor: {
    maxSolidIn: 2,
    maxFluidIn: 2,
    maxSolidOut: 1,
    maxFluidOut: 1,
    basePowerMW: 75,
    faction: 'SEKIGUCHI',
    displayName: 'Phase-Mix Reactor',
  },
  synchrotron: {
    maxSolidIn: 2,
    maxFluidIn: 1,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 500,
    faction: 'ARACHNE',
    displayName: 'Synchrotron Collider',
  },
  transmuter: {
    maxSolidIn: 2,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 1,
    maxTotalOut: 1,
    basePowerMW: 250,
    faction: 'COMPILER',
    displayName: 'Anomaly Transmuter',
  },
  quantum_loom: {
    maxSolidIn: 3,
    maxFluidIn: 1,
    maxSolidOut: 1,
    maxFluidOut: 1,
    basePowerMW: 1000,
    faction: 'COMPILER',
    displayName: 'Quantum Loom',
  },
  shell_armory: {
    maxSolidIn: 4,
    maxFluidIn: 0,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 0,
    faction: 'ARACHNE',
    displayName: 'Runner Shell Armory',
  },
  fission_reactor: {
    maxSolidIn: 1,
    maxFluidIn: 1,
    maxSolidOut: 1,
    maxFluidOut: 0,
    basePowerMW: 0, // generates 2,500 MW
    faction: 'MIDA',
    displayName: 'Fission Reactor',
  },
};

/** Marathon Graphic Realism faction signature colors */
export const FACTION_COLORS: Record<FactionId, { primary: string; secondary: string; ink: string }> = {
  TRAXUS: { primary: '#f97316', secondary: '#3f4550', ink: '#14181f' },
  NUCALORIC: { primary: '#b8e617', secondary: '#263318', ink: '#14181f' },
  CYBERACME: { primary: '#15d4b6', secondary: '#eceff2', ink: '#0b1c1a' },
  SEKIGUCHI: { primary: '#22c55e', secondary: '#143326', ink: '#0a1f16' },
  MIDA: { primary: '#e62e4d', secondary: '#2b1218', ink: '#ffffff' },
  ARACHNE: { primary: '#d946ef', secondary: '#27142e', ink: '#ffffff' },
  COMPILER: { primary: '#8b5cf6', secondary: '#1a1630', ink: '#ffffff' },
};

/** Deterministic throughput helper: items/min (SOLID) or m^3/min (LIQUID/GAS) at 100% clock. */
export function computeRatePerMin(amount: number, cycleTimeSec: number): number {
  return (60 / cycleTimeSec) * amount;
}
