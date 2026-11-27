import * as THREE from 'three';
import { BUILDING_TRAVERSAL } from '../shared/buildingTraversal';
import {
  BELT_TIERS,
  BeltPortKind,
  BUILDING_FOOTPRINTS,
  BUILDING_PORTS,
  BuildingPortSlot,
  BUILDINGS,
  DROP_DRILL_MAX_BUFFER,
  getBeltSpeedTilesPerSec,
  getBeltTier,
  getBuildingAtTile,
  getBuildingBeltPortAtTile,
  getBuildingCenterWorld,
  getBuildingPipePortAtTile,
  getFootprintLocalBounds,
  getMinerTier,
  getPowerPoleTier,
  isBeltType,
  isMinerType,
  isPowerPoleType,
  isProcessorBuilding,
  ITEMS,
  LIQUID_GENERATOR_FUELS,
  localSideToWorldDir,
  RECIPES_BY_ID,
} from '../shared/recipes';
import {
  FENCE_HEIGHT,
  FLOOR_HEIGHT,
  getFactorySurfaceInfo,
  getRampSurfaceYAtPoint,
  getStructureWorldCenter,
  isStructureType,
  RAMP_HYPOT_SCALE,
  RAMP_PITCH_RAD,
  STRUCTURE_SIZE,
  STRUCTURE_SPAN_TILES,
  WALL_HEIGHT,
} from '../shared/structures';
import {
  ARTILLERY_MUZZLE_HEIGHT_M,
  getArtilleryTotalShells,
  getBuildingMaxHp,
  getCiwsTotalAmmo,
  getTurretTotalAmmo,
  getUnitTeam,
  isTurretType,
  MISSILE_WARHEAD_SPECS,
  TURRET_SPECS,
} from '../shared/combatUnits';
import {
  BeltBuildingType,
  BeltRunSegment,
  BuildingEntity,
  BuildingType,
  Dir,
  dirDelta,
  EnemyEntity,
  FloraEntity,
  FloraKind,
  ItemId,
  ORBITAL_ROCKET_TIMING,
  ResourceNode,
  STORAGE_SLOT_COUNT,
  STORAGE_STACK_SIZE,
  StructureType,
  TeamId,
  TILE_SIZE,
  tileKey,
  WorldState,
  ZiplineEntity,
} from '../shared/types';
import { getBiomeAt, getBiomeWeights, getTerrainHeight } from '../shared/worldGen';
import { sampleZiplineCablePoint, ZIPLINE_MAX_LENGTH, ZIPLINE_POST_HEIGHT } from '../shared/zipline';
import { ChunkPropHitMeta, optimizeStaticGroup, WorldChunkStreamer } from './chunkStreamer';
import type { StructureHitInfo } from './controller';
import {
  createCustomItemMesh,
  createKineticSpikeProjectile,
  createResourceNodeCenterOutcrop,
  createWorldClusterChargeMesh,
  createWorldDropDrillMesh,
  WorldClusterChargeRig,
} from './itemMeshes';
import {
  BELT_PORT_COLORS,
  createArmoredFenceGlassTexture,
  createBeltPortBadgeTexture,
  createBlastDoorFasciaTexture,
  createBlastDoorLowerHazardTexture,
  createBuildHoloGridTexture,
  createChamferedFrustumGeometry,
  createDT01BaseFaceTexture,
  createDT01CowlTexture,
  createDT01SideCradleTexture,
  createDT02BreechCheekTexture,
  createDT02PlinthFaceTexture,
  createRD01BunkerFaceTexture,
  createUF01SideWallTexture,
  createFactoryWallFasciaTexture,
  createFoundationSideFasciaTexture,
  createFoundationTopTexture,
  createGlassDeckEtchTexture,
  createGlassFoundationFasciaTexture,
  createHazardChevronTexture,
  createPerforatedBarrelTexture,
  createRampDeckTexture,
  createRampSideFasciaTexture,
  createRampWallGlassTexture,
  createRampWallPanelTexture,
  createResourceNodeDirtTexture,
  createResourceSlabTexture,
  createMarathonBannerTexture,
  createMarathonBeltTexture,
  createMarathonColumnTexture,
  createMarathonDeckTexture,
  createMarathonPanelTexture,
  createMarathonRocketFairingTexture,
  createMarathonRocketHullTexture,
  createNaturalTerrainTexture,
  createPlanetTexture,
  createRoundedBoxGeometry,
  createSolarCellTexture,
  createSolarGlassOverlayTexture,
  createWindowWallGlassTexture,
  createWindowWallPlaqueTexture,
  MARATHON_PALETTE,
} from './marathonStyle';
import { FirstPersonViewmodel } from './viewmodel';

export interface ScanWaveTarget {
  id: string;
  wx: number;
  wz: number;
  dist: number;
  color: string;
  durationSec: number;
}

export interface ScanWaveLaunchOptions {
  origin: THREE.Vector3;
  maxRadius: number;
  targets: ScanWaveTarget[];
  onRevealTarget: (target: ScanWaveTarget) => void;
  onProgress?: (radiusM: number, revealedCount: number, totalCount: number) => void;
  onComplete?: (revealedCount: number) => void;
}

export interface GhostPreview {
  buildingType: BuildingType;
  gx: number;
  gz: number;
  dir: Dir;
  valid: boolean;
}

export interface WirePreview {
  fromGx: number;
  fromGz: number;
  toGx: number;
  toGz: number;
  valid: boolean;
}

export interface BeltRunPreview {
  segments: BeltRunSegment[];
  valid: boolean;
  startGx: number;
  startGz: number;
  beltType?: BeltBuildingType;
}

export interface PipeRunPreview {
  segments: BeltRunSegment[];
  valid: boolean;
  startGx: number;
  startGz: number;
}

export interface StructureGhostPreview {
  structureType: StructureType;
  gx: number;
  gz: number;
  level: number;
  dir: Dir;
  valid: boolean;
}

export interface ZiplinePreview {
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  distance: number;
  valid: boolean;
  reason?: string;
}

type BeltCurveKind = 'straight' | 'left' | 'right';

interface BeltElevationProfile {
  /** Entry edge Y offset relative to tile baseY. */
  ry0: number;
  /** Exit edge Y offset relative to tile baseY. */
  ry1: number;
  /** Vertical slope (dy/ds) at entry edge in flow direction. */
  slope0: number;
  /** Vertical slope (dy/ds) at exit edge in flow direction. */
  slope1: number;
  /** Stable signature for mesh rebuild checks. */
  sig: string;
  /** True when completely horizontal with zero slope or elevation delta. */
  isFlat: boolean;
}

const FLAT_BELT_PROFILE: BeltElevationProfile = {
  ry0: 0,
  ry1: 0,
  slope0: 0,
  slope1: 0,
  sig: 'flat',
  isFlat: true,
};

interface PipeElevationProfile {
  /** Border elevation offsets relative to tile baseY for N(0), E(1), S(2), W(3). */
  ry: [number, number, number, number];
  /** Outward vertical slope (dy/ds moving outward from tile center toward each border) for N(0), E(1), S(2), W(3). */
  slopeOut: [number, number, number, number];
  /** Local ground elevation offset relative to tile baseY under the tile's support bracket. */
  supportGroundRelY: number;
  /** Stable signature for mesh rebuild checks. */
  sig: string;
  /** True when all active borders are completely flat and level. */
  isFlat: boolean;
}

const FLAT_PIPE_PROFILE: PipeElevationProfile = {
  ry: [0, 0, 0, 0],
  slopeOut: [0, 0, 0, 0],
  supportGroundRelY: 0,
  sig: 'flat',
  isFlat: true,
};

type PipeStraightStyle = 'plain' | 'gauge' | 'junction';

/**
 * Exact C1-continuous 3D cubic-Hermite curve for a Fluid Pipe segment:
 * - `'linear'`: straight horizontal path (full tile or junction arm) with vertical Hermite bending
 * - `'elbow'`: quarter-circle 90° horizontal arc with vertical Hermite bending
 * Supports tiny linear tangent extensions beyond `t ∈ [0, 1]` so adjacent `TubeGeometry` segments
 * overlap collinearly across tile boundaries with zero gap or crease.
 */
class PipeSplineCurve extends THREE.Curve<THREE.Vector3> {
  private readonly kind: 'linear' | 'elbow';
  private readonly x0: number;
  private readonly z0: number;
  private readonly x1: number;
  private readonly z1: number;
  private readonly y0: number;
  private readonly y1: number;
  private readonly m0: number;
  private readonly m1: number;
  private readonly tMin: number;
  private readonly tMax: number;

  constructor(opts: {
    kind: 'linear' | 'elbow';
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    y0: number;
    y1: number;
    m0: number;
    m1: number;
    tMin?: number;
    tMax?: number;
  }) {
    super();
    this.kind = opts.kind;
    this.x0 = opts.x0;
    this.z0 = opts.z0;
    this.x1 = opts.x1;
    this.z1 = opts.z1;
    this.y0 = opts.y0;
    this.y1 = opts.y1;
    this.m0 = opts.m0;
    this.m1 = opts.m1;
    this.tMin = opts.tMin ?? 0;
    this.tMax = opts.tMax ?? 1;
  }

  public evalPosAtT(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    let x: number;
    let z: number;
    if (this.kind === 'linear') {
      x = this.x0 + (this.x1 - this.x0) * t;
      z = this.z0 + (this.z1 - this.z0) * t;
    } else {
      const halfPi = Math.PI * 0.5;
      if (t < 0) {
        x = this.x0 - this.x0 * halfPi * t;
        z = this.z0 - this.z0 * halfPi * t;
      } else if (t > 1) {
        x = this.x1 + this.x1 * halfPi * (t - 1);
        z = this.z1 + this.z1 * halfPi * (t - 1);
      } else {
        const a = t * halfPi;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const cx = this.x0 + this.x1;
        const cz = this.z0 + this.z1;
        x = cx - this.x1 * ca - this.x0 * sa;
        z = cz - this.z1 * ca - this.z0 * sa;
      }
    }

    let y: number;
    if (t < 0) {
      y = this.y0 + this.m0 * t;
    } else if (t > 1) {
      y = this.y1 + this.m1 * (t - 1);
    } else {
      const t2 = t * t;
      const t3 = t2 * t;
      y =
        (2 * t3 - 3 * t2 + 1) * this.y0 +
        (t3 - 2 * t2 + t) * this.m0 +
        (-2 * t3 + 3 * t2) * this.y1 +
        (t3 - t2) * this.m1;
    }
    return target.set(x, y, z);
  }

  public evalTangentAtT(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    let dxdt: number;
    let dzdt: number;
    if (this.kind === 'linear') {
      dxdt = this.x1 - this.x0;
      dzdt = this.z1 - this.z0;
    } else {
      const halfPi = Math.PI * 0.5;
      if (t < 0) {
        dxdt = -this.x0 * halfPi;
        dzdt = -this.z0 * halfPi;
      } else if (t > 1) {
        dxdt = this.x1 * halfPi;
        dzdt = this.z1 * halfPi;
      } else {
        const a = t * halfPi;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        dxdt = (this.x1 * sa - this.x0 * ca) * halfPi;
        dzdt = (this.z1 * sa - this.z0 * ca) * halfPi;
      }
    }

    let dydt: number;
    if (t < 0) {
      dydt = this.m0;
    } else if (t > 1) {
      dydt = this.m1;
    } else {
      const t2 = t * t;
      dydt =
        (6 * t2 - 6 * t) * this.y0 +
        (3 * t2 - 4 * t + 1) * this.m0 +
        (-6 * t2 + 6 * t) * this.y1 +
        (3 * t2 - 2 * t) * this.m1;
    }
    return target.set(dxdt, dydt, dzdt).normalize();
  }

  public subCurve(tMin: number, tMax: number): PipeSplineCurve {
    return new PipeSplineCurve({
      kind: this.kind,
      x0: this.x0,
      z0: this.z0,
      x1: this.x1,
      z1: this.z1,
      y0: this.y0,
      y1: this.y1,
      m0: this.m0,
      m1: this.m1,
      tMin,
      tMax,
    });
  }

  override getPoint(u: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const t = this.tMin + u * (this.tMax - this.tMin);
    return this.evalPosAtT(t, optionalTarget);
  }

  override getTangent(u: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const t = this.tMin + u * (this.tMax - this.tMin);
    return this.evalTangentAtT(t, optionalTarget);
  }
}

/** Orients a local +Z-aligned pipe attachment (coupling, ring, decal) along a 3D pipe tangent while keeping +Y upright. */
function orientObjectAlongPipeTangent(obj: THREE.Object3D, tangent: THREE.Vector3): void {
  const zAxis = tangent.clone().normalize();
  const worldUp = Math.abs(zAxis.y) > 0.96 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3().crossVectors(worldUp, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  obj.quaternion.setFromRotationMatrix(basis);
}

function getBeltCurveKind(dir: Dir, entryDir?: Dir): BeltCurveKind {
  if (entryDir === undefined) return 'straight';
  const rel = (entryDir - dir + 4) % 4;
  if (rel === 3) return 'left';
  if (rel === 1) return 'right';
  return 'straight';
}

/**
 * Pure presentation layer styled in Marathon's "Graphic Realism" aesthetic:
 * stark carbon/chalk-white industrial blocks, hyper-saturated acid-lime/crimson/bio-teal accents,
 * bold Swiss stencil graphics, hazy Tau Ceti atmosphere, and planetary backdrop.
 */
export class WorldRenderer {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly viewmodel: FirstPersonViewmodel;
  public readonly chunkStreamer: WorldChunkStreamer;
  private sceneBgColor: THREE.Color;
  private sceneFog: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private playerFillLight: THREE.PointLight;
  private currentCanopy = 0;
  private readonly atmoColorScratch = new THREE.Color();
  private readonly atmoSkyScratch = new THREE.Color();
  private readonly atmoGroundScratch = new THREE.Color();
  private readonly atmoSunScratch = new THREE.Color();

  private nodeMeshes = new Map<string, THREE.Group>();
  private skyGroup: THREE.Group | null = null;
  private floraMeshes = new Map<
    string,
    { group: THREE.Group; kind: FloraKind; x: number; y: number; z: number; radius: number; hp: number; shakeTimer: number }
  >();
  private floraSphere = new THREE.Sphere();
  private scratchVec3 = new THREE.Vector3();
  private fallingFlora: Array<{
    group: THREE.Group;
    kind: FloraKind;
    fallAxis: THREE.Vector3;
    timer: number;
  }> = [];
  private lastSyncTime = 0;
  private buildingMeshes = new Map<
    string,
    {
      group: THREE.Group;
      type: BuildingType;
      animPart?: THREE.Object3D;
      led?: THREE.Mesh;
      beltSpurs?: { left: THREE.Group; right: THREE.Group };
      beltCurve?: BeltCurveKind;
      beltProfileSig?: string;
      pipeSig?: string;
      flowRings?: THREE.Mesh[];
      workbayAnchor?: THREE.Group;
      workbayItemId?: ItemId | null;
      workbayMesh?: THREE.Object3D | null;
      lastTurretShotTick?: number;
    }
  >();
  private structureMeshes = new Map<string, THREE.Group>();
  private structureGhostGroup: THREE.Group | null = null;
  private structureGhostType: StructureType | null = null;
  private beltItemMeshes = new Map<string, THREE.Object3D>();
  private powerLineMeshes = new Map<string, THREE.Mesh>();
  private wirePreviewMesh: THREE.Mesh | null = null;
  private lastWirePreviewSig = '';
  private beltRunPreviewGroup: THREE.Group | null = null;
  private lastBeltRunPreviewSig = '';
  private pipeRunPreviewGroup: THREE.Group | null = null;
  private lastPipeRunPreviewSig = '';
  private remotePlayerMeshes = new Map<string, THREE.Group>();
  private enemyMeshes = new Map<
    string,
    {
      group: THREE.Group;
      kind: EnemyEntity['kind'];
      teamId: TeamId;
      eyeMat: THREE.MeshBasicMaterial;
      flareMesh?: THREE.Mesh;
      weaponArm?: THREE.Object3D;
      leftArm?: THREE.Object3D;
      upperBody?: THREE.Object3D;
      muzzleObj?: THREE.Object3D;
      leftLeg?: { hip: THREE.Group; knee: THREE.Group };
      rightLeg?: { hip: THREE.Group; knee: THREE.Group };
      spiderLegs?: Array<{
        hip: THREE.Group;
        knee: THREE.Group;
        side: -1 | 1;
        baseYaw: number;
        phaseOffset: number;
      }>;
      bodyPivot: THREE.Object3D;
      hpBarGroup: THREE.Group;
      hpFill: THREE.Mesh;
      hpFillMat: THREE.MeshBasicMaterial;
      stunBadge: THREE.Mesh;
      stunVfxGroup: THREE.Group;
      stunArcs: THREE.Group[];
      stunRing: THREE.Mesh;
      stunLight: THREE.PointLight;
      armorMats: THREE.MeshStandardMaterial[];
      renderX: number;
      renderY: number;
      renderZ: number;
      renderYaw: number;
      smoothedSpeed: number;
      moveBlend: number;
      aimAngle: number;
      stridePhase: number;
      phaseSeed: number;
      lastRenderedShotTick: number;
    }
  >();
  private salvageCrateMeshes = new Map<
    string,
    {
      group: THREE.Group;
      ring: THREE.Mesh;
      beam: THREE.Mesh;
      beaconMat: THREE.MeshBasicMaterial;
      phase: number;
    }
  >();
  private artilleryShellMeshes = new Map<
    string,
    {
      group: THREE.Group;
      prevX: number;
      prevY: number;
      prevZ: number;
      nextSmokeAt: number;
    }
  >();
  private strategicMissileMeshes = new Map<
    string,
    {
      group: THREE.Group;
      prevX: number;
      prevY: number;
      prevZ: number;
      nextTrailAt: number;
    }
  >();
  private falloutZoneMeshes = new Map<
    string,
    {
      group: THREE.Group;
      ringMat: THREE.MeshBasicMaterial;
      discMat: THREE.MeshBasicMaterial;
    }
  >();
  private damagedHpBars = new Map<
    string,
    {
      group: THREE.Group;
      fill: THREE.Mesh;
      fillMat: THREE.MeshBasicMaterial;
      nextSmokeTime: number;
    }
  >();
  private combatVfx: Array<{
    mesh: THREE.Object3D;
    vel?: THREE.Vector3;
    expandRate?: number;
    age: number;
    maxAge: number;
    fadeMat?: THREE.Material;
  }> = [];
  private activeSpikes: Array<{
    mesh: THREE.Group;
    state: 'flying' | 'stuck';
    start: THREE.Vector3;
    end: THREE.Vector3;
    dir: THREE.Vector3;
    flightAge: number;
    flightDuration: number;
    arcHeight: number;
    hasImpactSurface: boolean;
    stickEnemyId?: string;
    enemyLocalHitOffset?: THREE.Vector3;
    stuckAge: number;
    maxStuckAge: number;
    baseQuat?: THREE.Quaternion;
    shudderAxis?: THREE.Vector3;
  }> = [];
  private activeScanWave: {
    origin: THREE.Vector3;
    age: number;
    radius: number;
    maxRadius: number;
    segments: number;
    group: THREE.Group;
    groundGeo: THREE.BufferGeometry;
    wallGeo: THREE.BufferGeometry;
    echoGeo: THREE.BufferGeometry;
    groundMat: THREE.MeshBasicMaterial;
    wallMat: THREE.MeshBasicMaterial;
    echoMat: THREE.MeshBasicMaterial;
    pendingTargets: ScanWaveTarget[];
    revealedCount: number;
    totalCount: number;
    onRevealTarget: (target: ScanWaveTarget) => void;
    onProgress?: (radiusM: number, revealedCount: number, totalCount: number) => void;
    onComplete?: (revealedCount: number) => void;
  } | null = null;
  private activeScanBeacons: Array<{
    group: THREE.Group;
    diamond: THREE.Mesh;
    shockRing: THREE.Mesh;
    beamMat: THREE.MeshBasicMaterial;
    diamondMat: THREE.MeshBasicMaterial;
    shockMat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
  }> = [];

  private ghostGroup: THREE.Group | null = null;
  private ghostType: BuildingType | null = null;
  private ghostBeltSig = 'flat';
  private ziplineMeshes = new Map<string, THREE.Group>();
  private clusterChargeMeshes = new Map<string, WorldClusterChargeRig>();
  private seenExplosionIds = new Set<string>();
  private activeExplosions: Array<{
    group: THREE.Group;
    core: THREE.Mesh;
    coreMat: THREE.MeshBasicMaterial;
    fireball: THREE.Mesh;
    fireballMat: THREE.MeshBasicMaterial;
    shockRing: THREE.Mesh;
    shockMat: THREE.MeshBasicMaterial;
    light: THREE.PointLight;
    subBlasts: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      delay: number;
      maxRadius: number;
      sparked: boolean;
      worldPos: THREE.Vector3;
    }>;
    radius: number;
    age: number;
    maxAge: number;
  }> = [];
  private ziplinePreviewGroup: THREE.Group | null = null;
  private ziplinePreviewStartPost: THREE.Group | null = null;
  private ziplinePreviewEndPost: THREE.Group | null = null;
  private ziplinePreviewEndRing: THREE.Mesh | null = null;
  private ziplinePreviewEndBeacon: THREE.Mesh | null = null;
  private ziplinePreviewCable: THREE.Mesh | null = null;
  private ziplinePreviewPulses: THREE.Mesh[] = [];
  private ziplinePreviewHoloMat: THREE.MeshBasicMaterial | null = null;
  private ziplinePreviewWireMat: THREE.MeshBasicMaterial | null = null;
  private ziplinePreviewPulseMat: THREE.MeshBasicMaterial | null = null;
  private lastZiplinePreviewSig = '';
  private buildGridOverlay: THREE.Mesh;
  private itemGeoCache = new Map<string, THREE.BufferGeometry>();
  private itemMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private thumbnailCache = new Map<BuildingType, string>();
  private beltSurfaceTexByTier: Record<BeltBuildingType, THREE.CanvasTexture>;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.sceneBgColor = new THREE.Color(MARATHON_PALETTE.fogColor);
    this.scene.background = this.sceneBgColor;
    this.sceneFog = new THREE.FogExp2(MARATHON_PALETTE.fogColor, 0.0155);
    this.scene.fog = this.sceneFog;

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 650);
    this.viewmodel = new FirstPersonViewmodel();
    this.camera.add(this.viewmodel.root);

    // Subtle short-range suit bounce light (falls off cleanly past ~14m) so dark carbon machinery,
    // rocks, and crevices stay crisp up close while forest corridors & distant shadows remain moody!
    this.playerFillLight = new THREE.PointLight('#dceef2', 1.35, 14, 1.15);
    this.playerFillLight.position.set(0, 0.12, -0.45);
    this.camera.add(this.playerFillLight);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    // Moody high-contrast Tau Ceti IV PBR Environment Map (IBL): feeds crisp metallic & dark-carbon
    // specular/Fresnel edge reflections without flooding forest shadows with milky diffuse wash!
    const envMap = this.createOutdoorEnvironmentMap();
    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.68;

    this.beltSurfaceTexByTier = {
      belt: createMarathonBeltTexture(MARATHON_PALETTE.acidLime, 1),
      belt_mk2: createMarathonBeltTexture(MARATHON_PALETTE.bioTeal, 2),
      belt_mk3: createMarathonBeltTexture('#f97316', 3),
      belt_mk4: createMarathonBeltTexture('#38bdf8', 4),
      belt_mk5: createMarathonBeltTexture(MARATHON_PALETTE.magenta, 5),
    };

    // Moody Tau Ceti overcast mist sky over rich pine-moss shadow floor (deep shadows without black crush)
    const hemi = new THREE.HemisphereLight('#b4cec8', '#334538', 0.86);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    // Warm low-angle Tau Ceti sun slicing long dramatic shadows across factory decks & forest canopies
    const sun = new THREE.DirectionalLight('#ffe4ba', 1.68);
    sun.position.set(48, 33, -30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 170;
    const d = 58;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Opposite-angle Marathon cool teal rim light for crisp silhouette & form separation on dark carbon metal
    const rim = new THREE.DirectionalLight('#7ecbd0', 0.36);
    rim.position.set(-28, 18, 24);
    this.scene.add(rim);
    this.rimLight = rim;

    // Spatial active-view chunk streamer (seamless chunk-streamed terrain + grass, ferns, rocks, marsh lagoons & frontier outposts)
    this.chunkStreamer = new WorldChunkStreamer(this.scene);
    this.chunkStreamer.preloadTerrainAround(0, 6);

    // Local holographic placement grid — appears ONLY under cursor in Build Mode
    this.buildGridOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(5 * TILE_SIZE, 5 * TILE_SIZE),
      new THREE.MeshBasicMaterial({
        map: createBuildHoloGridTexture(),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    this.buildGridOverlay.rotation.x = -Math.PI / 2;
    this.buildGridOverlay.position.y = 0.035;
    this.buildGridOverlay.visible = false;
    this.scene.add(this.buildGridOverlay);

    // Build starter concrete outpost pad, salvage props, skybox planets & distant horizon silhouettes
    this.buildMarathonWilderness();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  /**
   * Generates a lightweight procedural outdoor Tau Ceti IV PBR environment map via PMREMGenerator.
   * Supplies realistic sky/horizon/mossy-ground IBL reflections so metallic and dark matte-carbon
   * textures retain crisp bevel, rib, and surface detail instead of reflecting pure black.
   */
  private createOutdoorEnvironmentMap(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#5f7671');

    // Moody overcast Tau Ceti sky dome + deep pine-earth lower hemisphere so metallic & dark carbon
    // surfaces catch crisp grazing speculars while shadows keep rich forest contrast
    const skyGeo = new THREE.SphereGeometry(20, 24, 16);
    const skyPos = skyGeo.attributes.position;
    const skyCols = new Float32Array(skyPos.count * 3);
    const cZenith = new THREE.Color('#536e7c');
    const cHorizon = new THREE.Color('#95ada6');
    const cGround = new THREE.Color('#304237');
    const tmp = new THREE.Color();
    for (let i = 0; i < skyPos.count; i++) {
      const ny = skyPos.getY(i) / 20;
      if (ny >= 0) {
        tmp.copy(cHorizon).lerp(cZenith, Math.pow(ny, 0.72));
      } else {
        tmp.copy(cHorizon).lerp(cGround, Math.pow(-ny, 0.52));
      }
      skyCols[i * 3] = tmp.r;
      skyCols[i * 3 + 1] = tmp.g;
      skyCols[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCols, 3));
    const skyDome = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
    );
    envScene.add(skyDome);

    // Focused golden sun disc aligned with low-angle sun (48, 33, -30) for crisp specular glints on metal/carbon
    const sunCard = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 20),
      new THREE.MeshBasicMaterial({ color: '#fff3d8', side: THREE.DoubleSide })
    );
    sunCard.position.set(12.0, 8.2, -7.5);
    sunCard.lookAt(0, 0, 0);
    envScene.add(sunCard);

    // Compact cool grazing rim cards so dark carbon bevels & machine ribs separate cleanly without washing out matte shadows
    const fillCardA = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 6.2),
      new THREE.MeshBasicMaterial({ color: '#a8cfd4', side: THREE.DoubleSide })
    );
    fillCardA.position.set(-10.5, 6.0, 9.5);
    fillCardA.lookAt(0, 0, 0);
    envScene.add(fillCardA);

    const fillCardB = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 5.6),
      new THREE.MeshBasicMaterial({ color: '#b2c6be', side: THREE.DoubleSide })
    );
    fillCardB.position.set(8.5, 4.8, 11.0);
    fillCardB.lookAt(0, 0, 0);
    envScene.add(fillCardB);

    const envRT = pmrem.fromScene(envScene, 0.04);
    skyGeo.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  private buildMarathonWilderness(): void {
    // Starter factory concrete outpost pad + weathered salvage ruins
    this.addIndustrialOutpostPad(-2, -12, 16, 5.2, true);
    this.addSalvageRuins(-14.5, -2.5);

    // Skybox planets, orbital beam & outer-horizon megastructure silhouettes
    this.buildSkyAndHorizon();
  }

  private addIndustrialOutpostPad(x: number, z: number, width: number, depth: number, withDetails: boolean): void {
    const group = new THREE.Group();
    const deckTex = createMarathonDeckTexture();
    deckTex.repeat.set(Math.round(width / TILE_SIZE), Math.round(depth / TILE_SIZE));

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.06, depth),
      new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85, metalness: 0.08 })
    );
    slab.position.y = 0.015;
    slab.receiveShadow = true;
    group.add(slab);

    // Dark carbon curb framing the concrete pad
    const curbMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.7 });
    const curb = new THREE.Mesh(new THREE.BoxGeometry(width + 0.32, 0.05, depth + 0.32), curbMat);
    curb.position.y = 0.005;
    group.add(curb);

    if (withDetails) {
      // Crimson + Acid-Lime hazard chevron strip along front dock edge
      const hazardTex = createHazardChevronTexture();
      hazardTex.repeat.set(4, 1);
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(width * 0.45, 0.65),
        new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65 })
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.048, depth / 2 - 0.38);
      group.add(strip);

      // Bio-teal containment bumper tubes tucked neatly on one back edge
      const tealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.35 });
      const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 3.2, 6, 10), tealMat);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(width / 2 - 2.4, 0.26, -depth / 2 - 0.35);
      tube.castShadow = true;
      group.add(tube);
    }

    group.position.set(x, getTerrainHeight(x, z), z);
    this.scene.add(group);
  }

  private addSalvageRuins(x: number, z: number): void {
    // Half-reclaimed Marathon salvage crate + striped concrete barrier peeking out of ferns (Image 2!)
    const g = new THREE.Group();

    const crateTex = createMarathonPanelTexture({
      bg: MARATHON_PALETTE.chalkWhite,
      fg: MARATHON_PALETTE.carbon,
      accent: MARATHON_PALETTE.carbon,
      code: '21',
      subcode: 'TAU CETI // LOG',
      dotGrid: true,
    });
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.5, 1.6),
      new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.58 })
    );
    crate.position.set(0, 0.62, 0);
    crate.rotation.set(0.08, 0.42, -0.1);
    crate.castShadow = true;
    crate.receiveShadow = true;
    g.add(crate);

    // Striped hazard concrete barrier partially angled into the grass
    const barrierTex = createHazardChevronTexture(MARATHON_PALETTE.chalkWhite, MARATHON_PALETTE.carbon);
    barrierTex.repeat.set(3, 1);
    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.15, 0.45),
      new THREE.MeshStandardMaterial({ map: barrierTex, roughness: 0.72 })
    );
    barrier.position.set(-2.4, 0.48, -2.2);
    barrier.rotation.y = 0.55;
    barrier.castShadow = true;
    barrier.receiveShadow = true;
    g.add(barrier);

    const crimsonTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.22, 0.14, 0.48),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.5 })
    );
    crimsonTop.position.set(-2.4, 1.08, -2.2);
    crimsonTop.rotation.y = 0.55;
    g.add(crimsonTop);

    g.position.set(x, getTerrainHeight(x, z), z);
    this.scene.add(g);
  }

  private buildSkyAndHorizon(): void {
    const skyGroup = new THREE.Group();

    // Giant faint ringed gas planet + pink moon looming in the hazy sky (scaled for doubled 648m map)
    const giantPlanet = new THREE.Mesh(
      new THREE.SphereGeometry(88, 32, 24),
      new THREE.MeshBasicMaterial({
        map: createPlanetTexture('#9bb0b8', '#687e88', '#d6e3df'),
        transparent: true,
        opacity: 0.32,
        fog: false,
      })
    );
    giantPlanet.position.set(-160, 145, -365);
    skyGroup.add(giantPlanet);

    const planetRing = new THREE.Mesh(
      new THREE.RingGeometry(102, 134, 64),
      new THREE.MeshBasicMaterial({
        color: '#dce8e0',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.18,
        fog: false,
      })
    );
    planetRing.position.copy(giantPlanet.position);
    planetRing.rotation.set(1.25, 0.35, -0.25);
    skyGroup.add(planetRing);

    const pinkMoon = new THREE.Mesh(
      new THREE.SphereGeometry(26, 28, 20),
      new THREE.MeshBasicMaterial({
        map: createPlanetTexture('#d48aa9', '#7d739e', '#f3c6d8'),
        transparent: true,
        opacity: 0.78,
        fog: false,
      })
    );
    pinkMoon.position.set(-48, 120, -320);
    skyGroup.add(pinkMoon);

    // Warm golden haze sun peeking softly behind the eastern mist horizon
    const sunGlow = new THREE.Mesh(
      new THREE.SphereGeometry(28, 20, 16),
      new THREE.MeshBasicMaterial({
        color: '#ffe6b5',
        transparent: true,
        opacity: 0.34,
        fog: false,
      })
    );
    sunGlow.position.set(190, 82, -260);
    skyGroup.add(sunGlow);

    // Diagonal glowing orbital sky beam piercing the mist
    const orbitalBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 1.4, 420, 8),
      new THREE.MeshBasicMaterial({
        color: '#d8f8ff',
        transparent: true,
        opacity: 0.36,
        fog: false,
      })
    );
    orbitalBeam.position.set(-10, 180, -295);
    orbitalBeam.rotation.z = 0.22;
    skyGroup.add(orbitalBeam);

    this.skyGroup = skyGroup;
    this.scene.add(skyGroup);

    // Iconic trio of towering sloped grey monoliths with Acid-Lime top caps framing the northern vista
    const monolithMat = new THREE.MeshStandardMaterial({ color: '#6b7578', roughness: 0.8 });
    const limeCapMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      emissive: MARATHON_PALETTE.acidLime,
      emissiveIntensity: 0.25,
      roughness: 0.45,
    });
    for (let i = 0; i < 3; i++) {
      const mx = -16 + i * 11.5;
      const mz = -116 - i * 4;
      const by = getTerrainHeight(mx, mz);
      const mh = 36 + (i === 1 ? 4 : 0);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(6.2, mh, 4.6), monolithMat);
      tower.position.set(mx, by + mh / 2 - 2, mz);
      this.scene.add(tower);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.4, 4.7), limeCapMat);
      cap.position.set(mx, by + mh - 1.5, mz);
      this.scene.add(cap);
    }

    // Distant corporate colony megastructures perched along the outer 1.5 km mountain rim (~710m radius)
    this.addColonyMonolith(-520, -490, 26, 42, 22, MARATHON_PALETTE.crimson, '#eceff2', 'S09', 'SED-09 // NW');
    this.addColonyComplex(525, -470);
    this.addColonyMonolith(510, 485, 24, 38, 20, MARATHON_PALETTE.acidLime, MARATHON_PALETTE.carbon, 'M40', 'AMBER // SE');
    this.addColonyMonolith(-505, 490, 24, 40, 20, MARATHON_PALETTE.bioTeal, MARATHON_PALETTE.carbon, 'K12', 'CRYO // SW');
  }

  private addColonyMonolith(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    bg: string,
    fg: string,
    code: string,
    subcode: string
  ): void {
    const group = new THREE.Group();
    const tex = createMarathonPanelTexture({
      bg,
      fg,
      accent: MARATHON_PALETTE.carbon,
      code,
      subcode,
      stripes: true,
      dotGrid: true,
    });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.2 })
    );
    body.position.y = h / 2 - 0.5;
    group.add(body);

    // Deep concrete cliff-anchor plinth so ridge megastructures sit solidly embedded into steep mountain slopes
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.06, 28, d * 1.06),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.85, metalness: 0.15 })
    );
    plinth.position.y = -14.2;
    group.add(plinth);

    // Rooftop antenna spires
    const spireMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, metalness: 0.7 });
    for (const sx of [-w * 0.25, w * 0.25]) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 12, 6), spireMat);
      spire.position.set(sx, h + 5.5, 0);
      group.add(spire);
    }

    group.position.set(x, getTerrainHeight(x, z), z);
    this.scene.add(group);
  }

  private addColonyComplex(x: number, z: number): void {
    const g = new THREE.Group();
    const hullTex = createMarathonPanelTexture({
      bg: MARATHON_PALETTE.carbon,
      fg: MARATHON_PALETTE.chalkWhite,
      accent: MARATHON_PALETTE.acidLime,
      code: 'C35',
      subcode: 'UNIT 01 // 02 // 03',
      stripes: true,
      dotGrid: true,
    });
    const main = new THREE.Mesh(
      new THREE.BoxGeometry(26, 11, 12),
      new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.55, metalness: 0.25 })
    );
    main.position.y = 5;
    g.add(main);

    // Deep concrete cliff-anchor plinth so the complex sits solidly grounded on mountain ridges
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(27, 26, 13),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.85, metalness: 0.15 })
    );
    plinth.position.y = -13.2;
    g.add(plinth);

    // Acid-Lime catwalk band wrapping the front facade (Image 1)
    const limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(27, 1.3, 1.4), limeMat);
    band.position.set(0, 4.2, 6.2);
    g.add(band);

    // Iconic two-tone Magenta + Acid-Lime pressurized rooftop tank (Image 1!)
    const tankLeft = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 5.2, 16),
      limeMat
    );
    tankLeft.rotation.z = Math.PI / 2;
    tankLeft.position.set(-4.5, 12.6, 0);
    g.add(tankLeft);

    const tankRight = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 5.2, 16),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.35 })
    );
    tankRight.rotation.z = Math.PI / 2;
    tankRight.position.set(0.7, 12.6, 0);
    g.add(tankRight);

    g.position.set(x, getTerrainHeight(x, z), z);
    this.scene.add(g);
  }

  // Pre-allocated atmospheric biome & canopy palette constants (zero per-frame allocations)
  private static readonly ATMO_FOG_MEADOW = new THREE.Color('#667b75');
  private static readonly ATMO_FOG_MARSH = new THREE.Color('#425d5b');
  private static readonly ATMO_FOG_CRYO = new THREE.Color('#8e6472');
  private static readonly ATMO_FOG_RED_FOREST = new THREE.Color('#9c6e7f');
  private static readonly ATMO_FOG_LAKE_FOREST = new THREE.Color('#95b0a2');
  private static readonly ATMO_FOG_CORAL_COAST = new THREE.Color('#78c9c2');
  private static readonly ATMO_FOG_DUNE_FOREST = new THREE.Color('#a4b8a6');
  private static readonly ATMO_FOG_DUNE_DESERT = new THREE.Color('#d4a590');
  private static readonly ATMO_FOG_ROCKY_DESERT = new THREE.Color('#a4c2de');
  private static readonly ATMO_FOG_BASALT = new THREE.Color('#505f6c');
  private static readonly ATMO_FOG_AMBER = new THREE.Color('#6b584b');
  private static readonly ATMO_FOG_TOXIC_MARSH = new THREE.Color('#5a674d');
  private static readonly ATMO_FOG_UESC_BASE = new THREE.Color('#6a818f');
  private static readonly ATMO_FOG_TITAN_FOREST = new THREE.Color('#73947d');
  private static readonly ATMO_FOG_SPIRE_CLIFFS = new THREE.Color('#8cb4cf');
  private static readonly ATMO_FOG_BLUE_CRATER = new THREE.Color('#6a8bc4');
  private static readonly ATMO_FOG_CANOPY = new THREE.Color('#344842');
  private static readonly ATMO_SKY_OPEN = new THREE.Color('#b4cec8');
  private static readonly ATMO_SKY_CANOPY = new THREE.Color('#6a8c80');
  private static readonly ATMO_GROUND_OPEN = new THREE.Color('#334538');
  private static readonly ATMO_GROUND_CANOPY = new THREE.Color('#223228');
  private static readonly ATMO_SUN_OPEN = new THREE.Color('#ffe4ba');
  private static readonly ATMO_SUN_CANOPY = new THREE.Color('#d4e1c2');

  /**
   * Smoothly adapts atmospheric mist density, horizon tint, filtered canopy sunlight,
   * and close-range suit fill based on local biome weights and live overhead tree canopy.
   * Stepping into dense forest/jungle deepens shadows & brings fog closer; clearing trees
   * naturally opens the canopy and restores warm sunlight.
   */
  private updateAtmosphere(state: WorldState, dt: number): void {
    const px = this.camera.position.x;
    const pz = this.camera.position.z;

    // 1. Live overhead canopy density from streamed trees/bamboo/mega-trees + nearby starter flora trees
    let targetCanopy = this.chunkStreamer.getLocalCanopyDensity(px, pz, state.chunkPropHp);
    if (targetCanopy < 1) {
      let floraCover = 0;
      for (const f of Object.values(state.flora)) {
        if (f.kind !== 'tree') continue;
        const d = Math.hypot(f.x - px, f.z - pz);
        if (d < 11) {
          const u = 1 - d / 11;
          floraCover += u * u * 0.42;
        }
      }
      targetCanopy = Math.min(1, targetCanopy + floraCover);
    }

    const blendRate = Math.min(1, Math.max(0.02, dt * 2.2));
    this.currentCanopy += (targetCanopy - this.currentCanopy) * blendRate;
    const c = this.currentCanopy;

    // 2. Smoothly blend biome fog color & base distance haze
    const w = getBiomeWeights(px, pz);
    this.atmoColorScratch.setRGB(
      WorldRenderer.ATMO_FOG_MEADOW.r * w.starter_meadow +
        WorldRenderer.ATMO_FOG_MARSH.r * w.marsh_lagoon +
        WorldRenderer.ATMO_FOG_CRYO.r * w.cryo_timber +
        WorldRenderer.ATMO_FOG_RED_FOREST.r * w.red_forest +
        WorldRenderer.ATMO_FOG_LAKE_FOREST.r * w.lake_forest +
        WorldRenderer.ATMO_FOG_CORAL_COAST.r * w.coral_coast +
        WorldRenderer.ATMO_FOG_DUNE_FOREST.r * w.dune_forest +
        WorldRenderer.ATMO_FOG_DUNE_DESERT.r * w.dune_desert +
        WorldRenderer.ATMO_FOG_ROCKY_DESERT.r * w.rocky_desert +
        WorldRenderer.ATMO_FOG_BASALT.r * w.basalt_ridge +
        WorldRenderer.ATMO_FOG_AMBER.r * w.amber_canyon +
        WorldRenderer.ATMO_FOG_TOXIC_MARSH.r * w.toxic_marsh +
        WorldRenderer.ATMO_FOG_UESC_BASE.r * w.uesc_base +
        WorldRenderer.ATMO_FOG_TITAN_FOREST.r * w.titan_forest +
        WorldRenderer.ATMO_FOG_SPIRE_CLIFFS.r * w.spire_cliffs +
        WorldRenderer.ATMO_FOG_BLUE_CRATER.r * w.blue_crater,
      WorldRenderer.ATMO_FOG_MEADOW.g * w.starter_meadow +
        WorldRenderer.ATMO_FOG_MARSH.g * w.marsh_lagoon +
        WorldRenderer.ATMO_FOG_CRYO.g * w.cryo_timber +
        WorldRenderer.ATMO_FOG_RED_FOREST.g * w.red_forest +
        WorldRenderer.ATMO_FOG_LAKE_FOREST.g * w.lake_forest +
        WorldRenderer.ATMO_FOG_CORAL_COAST.g * w.coral_coast +
        WorldRenderer.ATMO_FOG_DUNE_FOREST.g * w.dune_forest +
        WorldRenderer.ATMO_FOG_DUNE_DESERT.g * w.dune_desert +
        WorldRenderer.ATMO_FOG_ROCKY_DESERT.g * w.rocky_desert +
        WorldRenderer.ATMO_FOG_BASALT.g * w.basalt_ridge +
        WorldRenderer.ATMO_FOG_AMBER.g * w.amber_canyon +
        WorldRenderer.ATMO_FOG_TOXIC_MARSH.g * w.toxic_marsh +
        WorldRenderer.ATMO_FOG_UESC_BASE.g * w.uesc_base +
        WorldRenderer.ATMO_FOG_TITAN_FOREST.g * w.titan_forest +
        WorldRenderer.ATMO_FOG_SPIRE_CLIFFS.g * w.spire_cliffs +
        WorldRenderer.ATMO_FOG_BLUE_CRATER.g * w.blue_crater,
      WorldRenderer.ATMO_FOG_MEADOW.b * w.starter_meadow +
        WorldRenderer.ATMO_FOG_MARSH.b * w.marsh_lagoon +
        WorldRenderer.ATMO_FOG_CRYO.b * w.cryo_timber +
        WorldRenderer.ATMO_FOG_RED_FOREST.b * w.red_forest +
        WorldRenderer.ATMO_FOG_LAKE_FOREST.b * w.lake_forest +
        WorldRenderer.ATMO_FOG_CORAL_COAST.b * w.coral_coast +
        WorldRenderer.ATMO_FOG_DUNE_FOREST.b * w.dune_forest +
        WorldRenderer.ATMO_FOG_DUNE_DESERT.b * w.dune_desert +
        WorldRenderer.ATMO_FOG_ROCKY_DESERT.b * w.rocky_desert +
        WorldRenderer.ATMO_FOG_BASALT.b * w.basalt_ridge +
        WorldRenderer.ATMO_FOG_AMBER.b * w.amber_canyon +
        WorldRenderer.ATMO_FOG_TOXIC_MARSH.b * w.toxic_marsh +
        WorldRenderer.ATMO_FOG_UESC_BASE.b * w.uesc_base +
        WorldRenderer.ATMO_FOG_TITAN_FOREST.b * w.titan_forest +
        WorldRenderer.ATMO_FOG_SPIRE_CLIFFS.b * w.spire_cliffs +
        WorldRenderer.ATMO_FOG_BLUE_CRATER.b * w.blue_crater
    );

    const biomeFogDensity =
      0.0155 * w.starter_meadow +
      0.0195 * w.marsh_lagoon +
      0.0085 * w.cryo_timber +
      0.0092 * w.red_forest +
      0.0058 * w.lake_forest +
      0.0036 * w.coral_coast +
      0.0056 * w.dune_forest +
      0.0034 * w.dune_desert +
      0.0044 * w.rocky_desert +
      0.0165 * w.basalt_ridge +
      0.016 * w.amber_canyon +
      0.0185 * w.toxic_marsh +
      0.0056 * w.uesc_base +
      0.0108 * w.titan_forest +
      0.0054 * w.spire_cliffs +
      0.0056 * w.blue_crater;

    // Deepen fog tint & pull mist closer under dense forest / jungle canopy (crisp tropical sea horizon in Coral Coast!)
    const canopyShadeMul = Math.max(
      0.12,
      1 -
        w.titan_forest * 0.62 -
        w.spire_cliffs * 0.78 -
        w.blue_crater * 0.85 -
        (w.cryo_timber + w.red_forest) * 0.65 -
        w.lake_forest * 0.75 -
        w.coral_coast * 0.88 -
        w.dune_forest * 0.72 -
        w.dune_desert * 0.92 -
        w.rocky_desert * 0.85
    );
    this.atmoColorScratch.lerp(WorldRenderer.ATMO_FOG_CANOPY, c * 0.62 * canopyShadeMul);
    const targetFogDensity = biomeFogDensity + c * 0.0095 * canopyShadeMul;

    this.sceneFog.color.lerp(this.atmoColorScratch, blendRate);
    this.sceneBgColor.copy(this.sceneFog.color);
    this.sceneFog.density += (targetFogDensity - this.sceneFog.density) * blendRate;

    // 3. Modulate filtered sunlight, shadow hemisphere, IBL, exposure & close-range suit fill
    this.atmoSunScratch.copy(WorldRenderer.ATMO_SUN_OPEN).lerp(WorldRenderer.ATMO_SUN_CANOPY, c * canopyShadeMul);
    this.sunLight.color.copy(this.atmoSunScratch);
    this.sunLight.intensity = 1.68 - c * 0.58 * canopyShadeMul;

    this.atmoSkyScratch.copy(WorldRenderer.ATMO_SKY_OPEN).lerp(WorldRenderer.ATMO_SKY_CANOPY, c);
    this.atmoGroundScratch.copy(WorldRenderer.ATMO_GROUND_OPEN).lerp(WorldRenderer.ATMO_GROUND_CANOPY, c);
    this.hemiLight.color.copy(this.atmoSkyScratch);
    this.hemiLight.groundColor.copy(this.atmoGroundScratch);
    this.hemiLight.intensity = 0.86 - c * 0.24;

    this.rimLight.intensity = 0.36 - c * 0.08;
    this.scene.environmentIntensity = 0.68 - c * 0.14;
    this.renderer.toneMappingExposure = 1.0 - c * 0.09;

    // Gently boost close-range suit readability fill in deep canopy so dark machinery/rocks up close never disappear
    this.playerFillLight.intensity = 1.35 + c * 0.4;
  }

  /** Clears streamed chunks and transient explosion VFX before syncing a freshly loaded Save State. */
  public resetForWorldReload(): void {
    this.chunkStreamer.resetAllChunks();
    this.seenExplosionIds.clear();
    for (const ex of this.activeExplosions) {
      this.scene.remove(ex.group);
      ex.core.geometry.dispose();
      ex.coreMat.dispose();
      ex.fireball.geometry.dispose();
      ex.fireballMat.dispose();
      ex.shockRing.geometry.dispose();
      ex.shockMat.dispose();
    }
    this.activeExplosions.length = 0;
    for (const entry of this.salvageCrateMeshes.values()) {
      this.scene.remove(entry.group);
    }
    this.salvageCrateMeshes.clear();
    for (const entry of this.artilleryShellMeshes.values()) {
      this.scene.remove(entry.group);
    }
    this.artilleryShellMeshes.clear();
    for (const entry of this.strategicMissileMeshes.values()) {
      this.scene.remove(entry.group);
    }
    this.strategicMissileMeshes.clear();
    for (const entry of this.falloutZoneMeshes.values()) {
      this.scene.remove(entry.group);
    }
    this.falloutZoneMeshes.clear();
    for (const entry of this.damagedHpBars.values()) {
      this.scene.remove(entry.group);
    }
    this.damagedHpBars.clear();
  }

  public sync(
    state: WorldState,
    localPlayerId: string,
    ghost: GhostPreview | null,
    timeSec: number,
    wirePreview: WirePreview | null = null,
    dismantleTarget: { key: string; progress: number } | null = null,
    beltRunPreview: BeltRunPreview | null = null,
    pipeRunPreview: PipeRunPreview | null = null,
    structureGhost: StructureGhostPreview | null = null,
    ziplinePreview: ZiplinePreview | null = null
  ): void {
    // Animate scrolling Marathon chevron belt textures proportionally to each tier's physical speed!
    const syncDt = this.lastSyncTime > 0 ? Math.min(0.1, Math.max(0, timeSec - this.lastSyncTime)) : 0.016;
    this.lastSyncTime = timeSec;
    for (const bt of BELT_TIERS) {
      const tex = this.beltSurfaceTexByTier[bt];
      tex.offset.y = -(timeSec * getBeltSpeedTilesPerSec(bt)) % 1;
    }

    // Keep directional sunlight shadow frustum & infinite skybox centered around player across the entire 1.5 km map
    const snapX = Math.round(this.camera.position.x / 2) * 2;
    const snapZ = Math.round(this.camera.position.z / 2) * 2;
    const snapY = Math.round(this.camera.position.y / 2) * 2;
    this.sunLight.target.position.set(snapX, snapY, snapZ);
    this.sunLight.position.set(snapX + 48, snapY + 33, snapZ - 30);
    if (this.skyGroup) {
      this.skyGroup.position.set(this.camera.position.x, 0, this.camera.position.z);
    }

    // 0. Stream & frustum-cull world chunks + animate proximity POI sliding doors + hide destroyed trees/rocks
    const oreList = Object.values(state.nodes);
    this.chunkStreamer.update(this.camera, oreList, syncDt, state.chunkPropHp);
    const viewFrustum = this.chunkStreamer.getFrustum(this.camera);

    // 0b. Dynamic Forest Canopy & Biome Atmospheric Lighting / Fog
    this.updateAtmosphere(state, syncDt);

    // 1. Sync resource nodes (solid mineral deposits & ground liquid/gas fissures + frustum culled)
    for (const [key, node] of Object.entries(state.nodes)) {
      let mesh = this.nodeMeshes.get(key);
      const wx = node.gx * TILE_SIZE;
      const wz = node.gz * TILE_SIZE;
      const dist = Math.hypot(wx - this.camera.position.x, wz - this.camera.position.z);
      if (!mesh && dist <= 165) {
        mesh = this.createNodeMesh(node);
        mesh.position.set(wx, getTerrainHeight(wx, wz), wz);
        mesh.userData.tile = { gx: node.gx, gz: node.gz };
        this.scene.add(mesh);
        this.nodeMeshes.set(key, mesh);
      }
      if (mesh) {
        this.floraSphere.set(mesh.position, 3.6);
        mesh.visible = dist <= 165 && viewFrustum.intersectsSphere(this.floraSphere);

        // Animate liquid seepage swell / surface ripples, crude oil spurt geyser, or gas vent mist rings
        const fluidAnim = mesh.userData.fluidAnim as
          | {
              isGas: boolean;
              isOil?: boolean;
              phase: number;
              liquidMesh: THREE.Mesh;
              liquidBaseY: number;
              liquidMat: THREE.MeshStandardMaterial;
              baseEmissive: number;
              ripples: THREE.Mesh[];
              oilSpurtGroup?: THREE.Group;
              oilCoreMesh?: THREE.Mesh;
              oilSheathMesh?: THREE.Mesh;
              oilCollarMesh?: THREE.Mesh;
              oilDrops?: Array<{ mesh: THREE.Mesh; angle: number; speed: number; reach: number; peakH: number; offset: number }>;
            }
          | undefined;
        if (mesh.visible && fluidAnim) {
          fluidAnim.liquidMesh.position.y =
            fluidAnim.liquidBaseY + Math.sin(timeSec * 2.1 + fluidAnim.phase) * 0.011;
          fluidAnim.liquidMat.emissiveIntensity =
            fluidAnim.baseEmissive + Math.sin(timeSec * 1.85 + fluidAnim.phase) * (fluidAnim.isOil ? 0.04 : 0.14);

          fluidAnim.ripples.forEach((rMesh, idx) => {
            const mat = rMesh.material as THREE.MeshBasicMaterial;
            if (fluidAnim.isGas) {
              const t = (timeSec * 0.34 + fluidAnim.phase * 0.25 + idx / fluidAnim.ripples.length) % 1;
              rMesh.position.y = 0.24 + t * 1.32;
              rMesh.scale.setScalar(0.5 + t * 1.35);
              mat.opacity = Math.sin(t * Math.PI) * 0.42;
            } else if (fluidAnim.isOil) {
              const t = (timeSec * 0.46 + fluidAnim.phase * 0.25 + idx / fluidAnim.ripples.length) % 1;
              rMesh.position.y = 0.305 + fluidAnim.liquidMesh.position.y;
              rMesh.scale.setScalar(0.55 + t * 1.85);
              mat.opacity = (1 - t) * (1 - t) * 0.26;
            } else {
              const t = (timeSec * 0.4 + fluidAnim.phase * 0.25 + idx / fluidAnim.ripples.length) % 1;
              rMesh.position.y = 0.256 + fluidAnim.liquidMesh.position.y;
              rMesh.scale.setScalar(0.38 + t * 1.25);
              mat.opacity = (1 - t) * (1 - t) * 0.52;
            }
          });

          // Animate pulsing crude oil geyser spurt & splashing droplets (hidden when capped by an extractor)
          if (fluidAnim.oilSpurtGroup) {
            const cappedByExtractor = Boolean(state.buildings[key]);
            fluidAnim.oilSpurtGroup.visible = !cappedByExtractor;
            if (!cappedByExtractor) {
              const p = fluidAnim.phase;
              const pulse1 = Math.sin(timeSec * 5.4 + p) * 0.11 + Math.sin(timeSec * 11.2 + p * 1.7) * 0.05;
              const pulse2 = Math.cos(timeSec * 4.3 + p * 1.3) * 0.12;
              if (fluidAnim.oilCoreMesh) {
                fluidAnim.oilCoreMesh.scale.set(1.0 - pulse1 * 0.35, 0.96 + pulse1, 1.0 - pulse1 * 0.35);
                fluidAnim.oilCoreMesh.rotation.y = timeSec * 1.45 + p;
              }
              if (fluidAnim.oilSheathMesh) {
                fluidAnim.oilSheathMesh.scale.set(1.0 + pulse2 * 0.25, 0.92 + pulse2 * 1.15, 1.0 + pulse2 * 0.25);
                fluidAnim.oilSheathMesh.rotation.y = -timeSec * 2.1 + p;
              }
              if (fluidAnim.oilCollarMesh) {
                const cs = 0.96 + Math.sin(timeSec * 6.8 + p) * 0.09;
                fluidAnim.oilCollarMesh.scale.set(cs, 0.9 + Math.cos(timeSec * 7.4 + p) * 0.14, cs);
              }
              if (fluidAnim.oilDrops) {
                for (const d of fluidAnim.oilDrops) {
                  const t = (timeSec * d.speed + d.offset) % 1;
                  const arcY = 4 * t * (1 - t) * d.peakH;
                  const rad = 0.08 + t * d.reach;
                  d.mesh.position.set(Math.cos(d.angle) * rad, 0.06 + arcY, Math.sin(d.angle) * rad);
                  const vy = 4 * (1 - 2 * t) * d.peakH;
                  const stretch = 1.0 + Math.min(0.85, Math.abs(vy) * 0.22);
                  const sizeFade = Math.sin(t * Math.PI);
                  d.mesh.scale.set(sizeFade * 0.9, sizeFade * stretch, sizeFade * 0.9);
                }
              }
            }
          }
        }
        // Animate eerie pulsing radioactive shimmer aura & rising ionizing motes over Isotope Ore deposits
        const radAura = mesh.userData.radAura as
          | {
              phase: number;
              domeMat: THREE.MeshBasicMaterial;
              ringMesh: THREE.Mesh;
              ringMat: THREE.MeshBasicMaterial;
              motes: Array<{ mesh: THREE.Mesh; angle: number; radius: number; speed: number; offset: number }>;
            }
          | undefined;
        if (mesh.visible && radAura) {
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.1 + radAura.phase);
          radAura.domeMat.opacity = 0.07 + pulse * 0.08;
          const rCycle = (timeSec * 0.38 + radAura.phase * 0.15) % 1;
          radAura.ringMesh.scale.setScalar(0.65 + rCycle * 2.15);
          radAura.ringMat.opacity = Math.sin(rCycle * Math.PI) * 0.34;
          for (const m of radAura.motes) {
            const t = (timeSec * m.speed + m.offset) % 1;
            const ang = m.angle + timeSec * 0.45;
            const rad = m.radius * (0.85 + 0.25 * Math.sin(t * Math.PI));
            m.mesh.position.set(Math.cos(ang) * rad, 0.22 + t * 2.45, Math.sin(ang) * rad);
            const s = Math.sin(t * Math.PI) * 0.95;
            m.mesh.scale.setScalar(Math.max(0.01, s));
          }
        }
      }
    }

    // 1b. Stream & frustum-cull harvestable trees & bushes + animate chop-shake and felled tree collapse
    this.syncFlora(state, localPlayerId, syncDt, viewFrustum);

    // 1c. Sync architectural structures (Foundations, Ramps, Glass Decks, Walls, Windows & Ramp Walls)
    const activeStructureKeys = new Set(Object.keys(state.structures));
    for (const [sKey, sGroup] of this.structureMeshes) {
      if (!activeStructureKeys.has(sKey)) {
        this.scene.remove(sGroup);
        this.structureMeshes.delete(sKey);
      }
    }
    for (const [sKey, s] of Object.entries(state.structures)) {
      let sGroup = this.structureMeshes.get(sKey);
      const { cx: swx, cz: swz } = getStructureWorldCenter(s.gx, s.gz);
      const sBaseY = s.level * FLOOR_HEIGHT;
      // Auto-match Ramp Wall slope direction to the left OR right side of any Ramp on the same tile!
      let mirrorRampWall = false;
      if (s.type === 'ramp_wall') {
        const floorOnTile = state.structures[`${s.gx},${s.gz},${s.level},floor`];
        if (floorOnTile && floorOnTile.type === 'ramp' && ((floorOnTile.dir + 1) % 4) === s.dir) {
          mirrorRampWall = true;
        }
      }
      if (sGroup && s.type === 'ramp_wall' && Boolean(sGroup.userData.mirrorRampWall) !== mirrorRampWall) {
        this.scene.remove(sGroup);
        this.structureMeshes.delete(sKey);
        sGroup = undefined;
      }
      if (!sGroup) {
        sGroup = this.createStructureMesh(s.type, mirrorRampWall);
        sGroup.position.set(swx, sBaseY, swz);
        sGroup.rotation.y = -s.dir * (Math.PI / 2);
        sGroup.userData.mirrorRampWall = mirrorRampWall;
        sGroup.userData.structureKey = sKey;
        sGroup.userData.structureMeta = {
          key: sKey,
          gx: s.gx,
          gz: s.gz,
          level: s.level,
          type: s.type,
          dir: s.dir,
        };
        this.scene.add(sGroup);
        this.structureMeshes.set(sKey, sGroup);
      }

      // Smooth vertical hydraulic lift & overhead status LED animation for AR-07 Armored Blast Doors!
      const doorRig = sGroup.userData.doorRig as
        | {
            openProgress: number;
            upperLeaf: THREE.Group;
            lowerLeaf: THREE.Group;
            statusLedMat: THREE.MeshStandardMaterial;
            buttonMat: THREE.MeshStandardMaterial;
          }
        | undefined;
      if (doorRig && s.type === 'blast_door') {
        const targetOpen = s.doorOpen ? 1 : 0;
        const step = Math.min(1, syncDt * 2.1);
        if (doorRig.openProgress < targetOpen) {
          doorRig.openProgress = Math.min(targetOpen, doorRig.openProgress + step);
        } else if (doorRig.openProgress > targetOpen) {
          doorRig.openProgress = Math.max(targetOpen, doorRig.openProgress - step);
        }
        const p = doorRig.openProgress;
        const ease = p * p * (3 - 2 * p);

        // Two-stage vertical hydraulic telescoping into the chunky overhead motor housing:
        // Stage 1: lower Signal-Orange ribbed panel glides upward behind the white AR-07 slab.
        // Stage 2: both panels rise & telescope cleanly into the header (clear 1.84m portal, zero roof poke-through!).
        const lowerLiftPhase = Math.min(1, ease / 0.55);
        const lowerEase = lowerLiftPhase * lowerLiftPhase * (3 - 2 * lowerLiftPhase);
        const headerTuckPhase = Math.max(0, (ease - 0.32) / 0.68);
        const headerEase = headerTuckPhase * headerTuckPhase * (3 - 2 * headerTuckPhase);

        // Upper AR-07 Chalk-White bulkhead leaf (pivots cleanly at top y = 1.84m)
        const upperScaleY = THREE.MathUtils.lerp(1.0, 0.14, headerEase);
        doorRig.upperLeaf.scale.set(1, upperScaleY, 1);
        doorRig.upperLeaf.position.y = THREE.MathUtils.lerp(1.8, 1.97, headerEase);

        // Lower Signal-Orange ribbed armor leaf slides up behind upperLeaf, then tucks inside header
        const lowerScaleY = THREE.MathUtils.lerp(1.0, 0.12, headerEase);
        doorRig.lowerLeaf.scale.set(1, lowerScaleY, 1);
        doorRig.lowerLeaf.position.y =
          THREE.MathUtils.lerp(0.92, 1.76, lowerEase) + headerEase * 0.2;
        doorRig.lowerLeaf.visible = ease < 0.96;

        // Overhead horizontal LED strip transitions smoothly: Crimson (Sealed) <-> Acid-Lime (Open)
        const ledColor = p > 0.5 ? '#b8e617' : '#ff2a4b';
        doorRig.statusLedMat.color.set(ledColor);
        doorRig.statusLedMat.emissive.set(ledColor);
        doorRig.statusLedMat.emissiveIntensity = 1.9 + Math.sin(timeSec * (p > 0.05 && p < 0.95 ? 16 : 3.2)) * 0.35;

        // Tactile wall push-button gently breathes Acid-Lime (bright flare while actuating)
        doorRig.buttonMat.emissiveIntensity =
          p > 0.02 && p < 0.98 ? 2.6 : 1.45 + Math.sin(timeSec * 3.8) * 0.25;
      }

      if (dismantleTarget && dismantleTarget.key === sKey && dismantleTarget.progress > 0.01) {
        const amp = 0.02 + dismantleTarget.progress * 0.045;
        sGroup.position.set(swx + Math.sin(timeSec * 58) * amp, sBaseY, swz + Math.cos(timeSec * 52) * amp);
      } else {
        sGroup.position.set(swx, sBaseY, swz);
      }
    }

    // 2. Sync buildings
    const activeBuildingKeys = new Set(Object.keys(state.buildings));
    for (const [key, entry] of this.buildingMeshes) {
      if (!activeBuildingKeys.has(key)) {
        this.scene.remove(entry.group);
        this.buildingMeshes.delete(key);
      }
    }

    const activeBeltItemIds = new Set<string>();

    for (const [key, b] of Object.entries(state.buildings)) {
      let entry = this.buildingMeshes.get(key);
      const bwx = b.gx * TILE_SIZE;
      const bwz = b.gz * TILE_SIZE;
      const surf = getFactorySurfaceInfo(state, b.gx, b.gz);
      const baseY = surf.centerY;
      const desiredCurve: BeltCurveKind = isBeltType(b.type) ? getBeltCurveKind(b.dir, b.beltEntryDir) : 'straight';
      const beltEntryDir: Dir = b.beltEntryDir ?? (((b.dir + 2) % 4) as Dir);
      const desiredBeltProfile = isBeltType(b.type)
        ? this.computeBeltElevationProfile(state, b.gx, b.gz, b.dir, beltEntryDir, surf)
        : FLAT_BELT_PROFILE;
      let desiredPipeSig: string | undefined;
      let desiredPipeMask = 0;
      let desiredPipeStyle: PipeStraightStyle = 'plain';
      let desiredPipeProfile: PipeElevationProfile = FLAT_PIPE_PROFILE;
      if (b.type === 'pipe') {
        desiredPipeMask = this.computePipeMask(state, b.gx, b.gz);
        desiredPipeStyle = this.getPipeStraightStyle(desiredPipeMask, b.gx, b.gz, state);
        desiredPipeProfile = this.computePipeElevationProfile(state, b.gx, b.gz, desiredPipeMask, b.dir, surf);
        desiredPipeSig = `${desiredPipeMask}|${desiredPipeStyle}|${b.dir}|${desiredPipeProfile.sig}`;
      }
      if (
        entry &&
        (entry.type !== b.type ||
          (isBeltType(b.type) &&
            (entry.beltCurve !== desiredCurve || (entry.beltProfileSig ?? 'flat') !== desiredBeltProfile.sig)) ||
          (b.type === 'pipe' && entry.pipeSig !== desiredPipeSig))
      ) {
        this.scene.remove(entry.group);
        this.buildingMeshes.delete(key);
        entry = undefined;
      }
      if (!entry) {
        if (b.type === 'pipe') {
          const builtPipe = this.createConnectedPipeMesh(
            desiredPipeMask,
            b.dir,
            desiredPipeStyle,
            undefined,
            desiredPipeProfile
          );
          entry = {
            group: builtPipe.group,
            type: 'pipe',
            led: builtPipe.led,
            pipeSig: desiredPipeSig,
            flowRings: builtPipe.flowRings,
          };
          entry.group.position.set(bwx, baseY, bwz);
          entry.group.rotation.y = 0; // Connected pipe meshes are world-oriented by mask
        } else {
          entry = this.createBuildingMesh(b.type, desiredCurve, desiredBeltProfile);
          if (b.type !== 'drop_drill') {
            if (entry.led) entry.led.userData.dynamic = true;
            if (entry.animPart) entry.animPart.userData.dynamic = true;
            if (entry.workbayAnchor) entry.workbayAnchor.userData.dynamic = true;
            if (entry.beltSpurs) {
              entry.beltSpurs.left.userData.dynamic = true;
              entry.beltSpurs.right.userData.dynamic = true;
            }
            if (entry.flowRings) {
              for (const r of entry.flowRings) r.userData.dynamic = true;
            }
            optimizeStaticGroup(entry.group, false);
          }
          entry.group.position.set(bwx, baseY, bwz);
          entry.group.rotation.y = -b.dir * (Math.PI / 2);
        }
        entry.group.userData.tile = { gx: b.gx, gz: b.gz };
        this.scene.add(entry.group);
        this.buildingMeshes.set(key, entry);
      }

      // Distance + frustum visibility culling for buildings so distant factories cost 0 GPU draw calls
      // Keep the colossal 44m Orbital DCON megastructure visible from anywhere across the Tau Ceti basin!
      const bDist = Math.hypot(bwx - this.camera.position.x, bwz - this.camera.position.z);
      const bVisRange = b.type === 'orbital_uplink' ? 1450 : 225;
      const bVis = bDist <= bVisRange;
      entry.group.visible = bVis;
      if (!bVis) continue;

      // Subtle tactile tremor while the player holds Dismantle on this building
      if (dismantleTarget && dismantleTarget.key === key && dismantleTarget.progress > 0.01) {
        const amp = 0.02 + dismantleTarget.progress * 0.045;
        entry.group.position.set(
          bwx + Math.sin(timeSec * 58) * amp,
          baseY,
          bwz + Math.cos(timeSec * 52) * amp
        );
      } else {
        entry.group.position.set(bwx, baseY, bwz);
      }

      const isWorking = this.isBuildingActive(b);
      if (entry.led) {
        const mat = entry.led.material as THREE.MeshStandardMaterial;
        if (b.type === 'storage') {
          const totalStored = b.storageSlots.reduce((sum, s) => sum + (s?.count ?? 0), 0);
          const maxCap = STORAGE_SLOT_COUNT * STORAGE_STACK_SIZE;
          const fillColor =
            totalStored === 0
              ? '#475569'
              : totalStored >= maxCap
                ? MARATHON_PALETTE.crimson
                : totalStored >= maxCap * 0.5
                  ? MARATHON_PALETTE.acidLime
                  : MARATHON_PALETTE.bioTeal;
          mat.emissive.set(fillColor);
          mat.color.set(fillColor);
        } else if (
          isPowerPoleType(b.type) ||
          b.type === 'solar_panel' ||
          b.type === 'biomass_burner' ||
          b.type === 'coal_generator' ||
          b.type === 'fuel_generator' ||
          b.type === 'fission_reactor'
        ) {
          const ledColor =
            b.powerStatus === 'powered'
              ? MARATHON_PALETTE.acidLime
              : b.powerStatus === 'overloaded'
                ? MARATHON_PALETTE.crimson
                : '#475569';
          mat.emissive.set(ledColor);
          mat.color.set(ledColor);
        } else if (b.type === 'pipe') {
          const fluidEntry = Object.entries(b.fluidBuffers).find(([, amt]) => (amt ?? 0) > 0.05);
          const hasFluid = Boolean(fluidEntry);
          const fluidId = fluidEntry?.[0];
          const pipeColor =
            fluidId === 'fld_crude'
              ? '#9333ea'
              : fluidEntry
                ? ITEMS[fluidEntry[0]]?.color ?? '#38bdf8'
                : '#1e293b';
          mat.emissive.set(pipeColor);
          mat.color.set(pipeColor);
          mat.emissiveIntensity = hasFluid ? 0.92 : 0.15;

          // Subtle Satisfactory-style pulsing flow indicator rings when liquid/gas is flowing through the pipe
          if (entry.flowRings && entry.flowRings.length > 0) {
            entry.flowRings.forEach((ring, idx) => {
              const pulse = hasFluid ? 1.0 + Math.max(0, Math.sin(timeSec * 4.2 - idx * 1.1)) * 0.11 : 1.0;
              ring.scale.set(pulse, pulse, 1);
            });
          }
        } else if (b.type === 'drop_drill') {
          const node = state.nodes[tileKey(b.gx, b.gz)];
          const stored = node ? (b.outputs[node.resource] ?? 0) : 0;
          const isFull = stored >= DROP_DRILL_MAX_BUFFER;
          const ddColor = isFull
            ? '#f59e0b'
            : b.fuelBurnRemaining > 0
              ? MARATHON_PALETTE.acidLime
              : MARATHON_PALETTE.crimson;
          mat.emissive.set(ddColor);
          mat.color.set(ddColor);
        } else if (b.type === 'orbital_uplink') {
          const rPhase = state.progression.orbitalRocket?.phase ?? 'docked';
          const blink = Math.sin(timeSec * 10) > 0;
          const dconColor =
            rPhase === 'ignition' || rPhase === 'ascending'
              ? blink
                ? '#ff7b29'
                : MARATHON_PALETTE.crimson
              : rPhase === 'in_orbit'
                ? '#f59e0b'
                : rPhase === 'descending'
                  ? blink
                    ? MARATHON_PALETTE.acidLime
                    : '#ff9e2c'
                  : rPhase === 'touchdown'
                    ? MARATHON_PALETTE.acidLime
                    : MARATHON_PALETTE.bioTeal;
          mat.emissive.set(dconColor);
          mat.color.set(dconColor);
        } else if (b.type === 'shell_armory') {
          mat.emissive.set('#d946ef');
          mat.color.set('#d946ef');
        } else if (b.type === 'telemetry_lab') {
          mat.emissive.set('#22c55e');
          mat.color.set('#22c55e');
        } else {
          const ledColor =
            b.powerStatus !== 'powered'
              ? MARATHON_PALETTE.crimson
              : isWorking
                ? MARATHON_PALETTE.acidLime
                : MARATHON_PALETTE.bioTeal;
          mat.emissive.set(ledColor);
          mat.color.set(ledColor);
        }
      }
      if (b.type === 'drop_drill') {
        const node = state.nodes[tileKey(b.gx, b.gz)];
        const stored = node ? (b.outputs[node.resource] ?? 0) : 0;
        const ddDrilling = b.fuelBurnRemaining > 0 && stored < DROP_DRILL_MAX_BUFFER;
        const ddAnim = entry.group.userData.dropDrillAnim as
          | {
              bodyCluster: THREE.Group;
              fuelGlowMat: THREE.MeshStandardMaterial;
              sparkGroup: THREE.Group;
            }
          | undefined;
        if (entry.animPart && ddDrilling) {
          entry.animPart.rotation.y = timeSec * 15.5;
        }
        if (ddAnim) {
          ddAnim.bodyCluster.position.y = ddDrilling ? Math.sin(timeSec * 34) * 0.008 : 0;
          ddAnim.fuelGlowMat.emissiveIntensity = ddDrilling
            ? 1.55 + Math.sin(timeSec * 12) * 0.35
            : b.fuelBurnRemaining > 0
              ? 0.85
              : 0.18;
          ddAnim.sparkGroup.visible = ddDrilling;
          if (ddDrilling) {
            ddAnim.sparkGroup.rotation.y = timeSec * 18;
            ddAnim.sparkGroup.scale.setScalar(0.85 + Math.sin(timeSec * 28) * 0.25);
          }
        }
      } else if (entry.animPart && isWorking) {
        if (isMinerType(b.type)) {
          const spinSpeed = b.type === 'miner_mk3' ? 11.5 : b.type === 'miner_mk2' ? 7.8 : 5.2;
          entry.animPart.rotation.y = timeSec * spinSpeed;
        } else if (b.type === 'fluid_extractor') {
          entry.animPart.position.y = 1.12 + Math.sin(timeSec * 4.6) * 0.28;
        } else if (b.type === 'well_pressurizer') {
          entry.animPart.position.y = 5.45 + Math.sin(timeSec * 3.8) * 0.42;
        } else if (b.type === 'constructor') {
          entry.animPart.position.y = 2.52 + Math.sin(timeSec * 5.2) * 0.24;
          entry.animPart.rotation.y = Math.sin(timeSec * 2.6) * 0.35;
        } else if (b.type === 'foundry' || b.type === 'refinery' || b.type === 'blender') {
          entry.animPart.rotation.y = timeSec * 3.2;
        } else if (b.type === 'synchrotron') {
          entry.animPart.rotation.z = timeSec * 6.5;
        } else if (b.type === 'transmuter') {
          entry.animPart.rotation.y = timeSec * 1.8;
          entry.animPart.position.y = 6.35 + Math.sin(timeSec * 2.6) * 0.24;
        } else if (b.type === 'quantum_loom') {
          entry.animPart.rotation.y = timeSec * 2.4;
          entry.animPart.rotation.z = Math.sin(timeSec * 1.5) * 0.14;
        } else if (b.type === 'packager') {
          entry.animPart.position.y = 2.82 + Math.sin(timeSec * 6.5) * 0.24;
        } else if (b.type === 'assembler') {
          entry.animPart.rotation.y = Math.sin(timeSec * 2.4) * 0.42;
          entry.animPart.position.y = 2.68 + Math.sin(timeSec * 4.8) * 0.16;
        } else if (b.type === 'manufacturer') {
          entry.animPart.rotation.y = timeSec * 1.15;
          entry.animPart.position.y = 2.75 + Math.sin(timeSec * 3.6) * 0.18;
        } else if (b.type === 'biomass_burner' || b.type === 'coal_generator' || b.type === 'fission_reactor') {
          entry.animPart.rotation.y = timeSec * 7.5;
        } else if (b.type === 'fuel_generator') {
          entry.animPart.rotation.z = timeSec * 11.5;
        } else if (b.type === 'orbital_uplink') {
          const rocketState = state.progression.orbitalRocket;
          const rPhase = rocketState?.phase ?? 'docked';
          const ringSpeed =
            rPhase === 'ignition' || rPhase === 'ascending' || rPhase === 'descending'
              ? 3.2
              : rPhase === 'in_orbit'
                ? 1.8
                : 0.85;
          entry.animPart.rotation.y = timeSec * ringSpeed;

          const rig = entry.group.userData.orbitalRocketRig as
            | {
                rocketGroup: THREE.Group;
                baseX: number;
                baseY: number;
                baseZ: number;
                clampPivots: THREE.Group[];
                landingLegPivots: THREE.Group[];
                plumeGroup: THREE.Group;
                plumeInner: THREE.Mesh;
                plumeOuter: THREE.Mesh;
                plumeHalo: THREE.Mesh;
                engineGlowMat: THREE.MeshStandardMaterial;
                noseBeaconMat: THREE.MeshStandardMaterial;
                thrustLight: THREE.PointLight;
                blastCloudGroup: THREE.Group;
                blastPuffs: Array<{ mesh: THREE.Mesh; angle: number; baseR: number; phase: number }>;
                blastDiscMat: THREE.MeshBasicMaterial;
                skyBeam: THREE.Mesh;
                skyBeamMat: THREE.MeshBasicMaterial;
              }
            | undefined;

          if (rig) {
            const smooth = (edge0: number, edge1: number, x: number): number => {
              const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
              return t * t * (3 - 2 * t);
            };

            let rocketVisible = true;
            let rocketY = 0;
            let jitterAmp = 0;
            let clampOpen = 0;
            let legFold = 0;
            let thrust = 0;
            let steamStrength = 0;
            let beamOpacity = 0.14;
            let beamScaleXZ = 0.72;
            let beamColor: string = MARATHON_PALETTE.bioTeal;

            const pt = rocketState?.phaseTimer ?? 0;

            if (rPhase === 'ignition') {
              const p = Math.min(1, pt / ORBITAL_ROCKET_TIMING.IGNITION_SEC);
              clampOpen = smooth(0.0, 0.52, p);
              thrust = smooth(0.22, 1.0, p);
              jitterAmp = thrust * 0.14;
              steamStrength = smooth(0.2, 0.9, p);
              beamOpacity = 0.22 + thrust * 0.28;
              beamScaleXZ = 0.9 + thrust * 0.55;
              beamColor = '#ff9e2c';
            } else if (rPhase === 'ascending') {
              const p = Math.min(1, pt / ORBITAL_ROCKET_TIMING.ASCENT_SEC);
              clampOpen = 1;
              thrust = 1.0;
              rocketY = 1350 * Math.pow(p, 2.75);
              legFold = smooth(0.18, 0.44, p);
              jitterAmp = Math.max(0, 1 - rocketY / 85) * 0.12;
              steamStrength = Math.max(0, 1 - rocketY / 115);
              beamOpacity = Math.max(0.08, 0.46 * (1 - p * 0.75));
              beamScaleXZ = 1.25 - p * 0.45;
              beamColor = '#ff9e2c';
            } else if (rPhase === 'in_orbit') {
              rocketVisible = false;
              clampOpen = 1;
              legFold = 1;
              thrust = 0;
              steamStrength = 0;
              beamOpacity = 0.18 + Math.sin(timeSec * 3.4) * 0.08;
              beamScaleXZ = 0.85;
              beamColor = MARATHON_PALETTE.acidLime;
            } else if (rPhase === 'descending') {
              const p = Math.min(1, pt / ORBITAL_ROCKET_TIMING.DESCENT_SEC);
              clampOpen = 1;
              rocketY = 1350 * Math.pow(1 - p, 2.65);
              // SpaceX/Marathon retro-propulsive suicide burn kicking in around ~340m altitude
              thrust = smooth(0.3, 0.54, p) * (1 - 0.14 * smooth(0.92, 1.0, p));
              legFold = 1 - smooth(0.62, 0.88, p);
              jitterAmp = rocketY < 60 ? (1 - rocketY / 60) * 0.095 * thrust : 0;
              steamStrength = rocketY < 105 ? (1 - rocketY / 105) * thrust : 0;
              beamOpacity = 0.26 + Math.sin(timeSec * 6.0) * 0.09;
              beamScaleXZ = 1.15;
              beamColor = MARATHON_PALETTE.acidLime;
            } else if (rPhase === 'touchdown') {
              const p = Math.min(1, pt / ORBITAL_ROCKET_TIMING.TOUCHDOWN_SEC);
              rocketY = 0;
              legFold = 0;
              thrust = Math.max(0, 1 - p * 3.4);
              steamStrength = Math.max(0, (1 - p) * 0.92);
              clampOpen = 1 - smooth(0.24, 0.86, p);
              beamOpacity = 0.22 - p * 0.08;
              beamScaleXZ = 0.85;
              beamColor = MARATHON_PALETTE.bioTeal;
            }

            rig.rocketGroup.visible = rocketVisible;
            if (rocketVisible) {
              const jx = jitterAmp > 0 ? Math.sin(timeSec * 63) * jitterAmp : 0;
              const jz = jitterAmp > 0 ? Math.cos(timeSec * 57) * jitterAmp : 0;
              const jy = jitterAmp > 0 ? Math.sin(timeSec * 71) * jitterAmp * 0.35 : 0;
              rig.rocketGroup.position.set(rig.baseX + jx, rig.baseY + rocketY + jy, rig.baseZ + jz);
            }

            // Articulated gantry clamp arms retracting for flight & locking back on touchdown
            for (const cp of rig.clampPivots) {
              cp.rotation.x = clampOpen * 1.15;
            }

            // Deployable tripod landing legs folding flush during ascent & snapping down for landing
            for (const lp of rig.landingLegPivots) {
              lp.rotation.x = -legFold * 2.64;
            }

            // Engine bells glow & multi-layered fiery exhaust plume
            rig.engineGlowMat.emissiveIntensity = 0.16 + thrust * 4.4;
            rig.noseBeaconMat.emissiveIntensity = 1.1 + Math.sin(timeSec * (thrust > 0.1 ? 14 : 4.2)) * 0.65;
            rig.plumeGroup.visible = rocketVisible && thrust > 0.02;
            if (rig.plumeGroup.visible) {
              const flicker = 0.9 + Math.sin(timeSec * 48) * 0.12 + Math.cos(timeSec * 31) * 0.06;
              const altBoost = rPhase === 'ascending' ? 1.18 : rPhase === 'descending' ? 0.92 : 0.68;
              const sy = Math.max(0.2, thrust * altBoost * flicker);
              const sxz = 0.72 + thrust * 0.42;
              rig.plumeInner.scale.set(sxz * 0.92, sy * 1.05, sxz * 0.92);
              rig.plumeOuter.scale.set(sxz * 1.08, sy * 1.12, sxz * 1.08);
              rig.plumeHalo.scale.set(sxz * 1.25, sy * 1.0, sxz * 1.25);
              rig.plumeGroup.rotation.y = timeSec * 12;
            }

            // Fiery PointLight illuminating launch pad, gantry & surrounding valley during burn
            rig.thrustLight.intensity = rocketVisible && thrust > 0.02
              ? thrust * (42 + Math.sin(timeSec * 41) * 6)
              : 0;

            // Pad blast-deflector steam & smoke billows expanding radially across the launch deck
            rig.blastCloudGroup.visible = steamStrength > 0.02;
            if (rig.blastCloudGroup.visible) {
              rig.blastDiscMat.opacity = steamStrength * 0.55;
              for (const puff of rig.blastPuffs) {
                const cycle = (timeSec * 1.35 + puff.phase) % 1;
                const rad = puff.baseR + cycle * 4.8 * (0.55 + steamStrength * 0.6);
                const rise = cycle * 2.1 + Math.sin(cycle * Math.PI) * 0.75;
                const scale = (0.65 + cycle * 1.75) * (0.5 + steamStrength * 0.65);
                puff.mesh.position.set(Math.cos(puff.angle) * rad, rise, Math.sin(puff.angle) * rad);
                puff.mesh.scale.setScalar(scale);
                const pm = puff.mesh.material as THREE.MeshBasicMaterial;
                pm.opacity = Math.sin(cycle * Math.PI) * steamStrength * 0.52;
              }
            }

            // Orbital guidance beam responding to mission state
            rig.skyBeamMat.opacity = beamOpacity;
            rig.skyBeamMat.color.set(beamColor);
            rig.skyBeam.scale.set(beamScaleXZ, 1, beamScaleXZ);
          }
        } else if (b.type === 'sink') {
          entry.animPart.rotation.x = timeSec * 8.0;
        } else if (b.type === 'shell_armory' || b.type === 'telemetry_lab') {
          entry.animPart.rotation.y = timeSec * 1.8;
        } else if (b.type === 'radar_tower') {
          if (b.powerStatus === 'powered') {
            entry.animPart.rotation.y = timeSec * 1.15;
          }
        } else if (b.type === 'uesc_command_core') {
          entry.animPart.rotation.y = timeSec * 1.45;
          entry.animPart.position.y = 4.6 + Math.sin(timeSec * 2.6) * 0.24;
        } else if (b.type === 'uesc_node_extractor') {
          entry.animPart.rotation.y = timeSec * 6.5;
        } else if (b.type === 'unit_fabricator') {
          if (b.powerStatus === 'powered') {
            entry.animPart.position.z = 3.5 + Math.sin(timeSec * 1.45) * 1.9;
          }
        } else if (b.type === 'artillery_battery') {
          const bRotY = -b.dir * (Math.PI / 2);
          if (b.turretYaw !== undefined) {
            const targetLocal = b.turretYaw - bRotY;
            let diff = targetLocal - entry.animPart.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            entry.animPart.rotation.y += diff * Math.min(1, syncDt * 4.5);
          } else if (b.powerStatus === 'powered' && getArtilleryTotalShells(b) > 0) {
            entry.animPart.rotation.y = Math.sin(timeSec * 0.35 + b.gx * 0.5) * 0.45;
          }
          if (
            b.turretLastShotTick !== undefined &&
            b.turretLastShotTick > (entry.lastTurretShotTick ?? -100)
          ) {
            entry.lastTurretShotTick = b.turretLastShotTick;
            const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
            const surf = getFactorySurfaceInfo(state, b.gx, b.gz);
            const baseY = Math.max(getTerrainHeight(c.cx, c.cz), surf.centerY);
            const yaw = b.turretYaw ?? bRotY;
            const muzzlePos = new THREE.Vector3(
              c.cx + Math.sin(yaw) * 3.2,
              baseY + ARTILLERY_MUZZLE_HEIGHT_M + 1.15,
              c.cz + Math.cos(yaw) * 3.2
            );
            const skyBurst = new THREE.Vector3(
              muzzlePos.x + Math.sin(yaw) * 7.5,
              muzzlePos.y + 6.8,
              muzzlePos.z + Math.cos(yaw) * 7.5
            );
            const flashCol = b.turretLastAmmo === 'ord_emp_chg' ? '#38bdf8' : '#f97316';
            this.spawnWeaponTracer(muzzlePos, skyBurst, flashCol, 0.22);
            this.spawnImpactSparks(muzzlePos, flashCol, 16);
            this.spawnImpactSparks(muzzlePos, '#fef08a', 10);
          }
        } else if (b.type === 'missile_silo') {
          const targetElev = b.missileReady ? 3.2 : -1.8;
          entry.animPart.position.y += (targetElev - entry.animPart.position.y) * Math.min(1, syncDt * 3.5);
          if (
            b.missileLastLaunchTick !== undefined &&
            b.missileLastLaunchTick > (entry.lastTurretShotTick ?? -100)
          ) {
            entry.lastTurretShotTick = b.missileLastLaunchTick;
            const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
            const surf = getFactorySurfaceInfo(state, b.gx, b.gz);
            const baseY = Math.max(getTerrainHeight(c.cx, c.cz), surf.centerY);
            const padTop = new THREE.Vector3(c.cx, baseY + 5.2, c.cz);
            const whCol = MISSILE_WARHEAD_SPECS[b.missileWarheadType ?? 'he'].accentColor;
            this.spawnImpactSparks(padTop, whCol, 24);
            this.spawnImpactSparks(padTop, '#fff7ed', 14);
          }
        } else if (b.type === 'point_defense') {
          const bRotY = -b.dir * (Math.PI / 2);
          if (b.turretYaw !== undefined) {
            const targetLocal = b.turretYaw - bRotY;
            let diff = targetLocal - entry.animPart.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            entry.animPart.rotation.y += diff * Math.min(1, syncDt * 14);
          } else if (b.powerStatus === 'powered' && getCiwsTotalAmmo(b) > 0 && (b.empDisabledSec ?? 0) <= 0) {
            entry.animPart.rotation.y += syncDt * 2.2;
          }
          if (
            b.turretLastShotTick !== undefined &&
            b.turretLastShotTick > (entry.lastTurretShotTick ?? -100) &&
            b.turretShotTargetX !== undefined &&
            b.turretShotTargetY !== undefined &&
            b.turretShotTargetZ !== undefined
          ) {
            entry.lastTurretShotTick = b.turretLastShotTick;
            const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
            const surf = getFactorySurfaceInfo(state, b.gx, b.gz);
            const baseY = Math.max(getTerrainHeight(c.cx, c.cz), surf.centerY);
            const muzzlePos = new THREE.Vector3(c.cx, baseY + 3.1, c.cz);
            const aimTarget = new THREE.Vector3(b.turretShotTargetX, b.turretShotTargetY, b.turretShotTargetZ);
            const col = (b.teamId ?? 'player') === 'uesc' ? '#ff2255' : '#38bdf8';
            this.spawnWeaponTracer(muzzlePos, aimTarget, col, 0.08);
            this.spawnImpactSparks(muzzlePos, col, 6);
          }
        } else if (isTurretType(b.type)) {
          const bRotY = -b.dir * (Math.PI / 2);
          if (b.turretYaw !== undefined) {
            // Convert world yaw (0 = +Z) to local turret head rotation (0 = +Z) relative to building rotation
            const targetLocal = b.turretYaw - bRotY;
            let diff = targetLocal - entry.animPart.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            entry.animPart.rotation.y += diff * Math.min(1, syncDt * 12);
          } else if (b.powerStatus === 'powered' && getTurretTotalAmmo(b) > 0) {
            entry.animPart.rotation.y = Math.sin(timeSec * 0.85 + b.gx * 0.7) * 0.75;
          }
          if (
            b.turretLastShotTick !== undefined &&
            b.turretLastShotTick > (entry.lastTurretShotTick ?? -100) &&
            b.turretShotTargetX !== undefined &&
            b.turretShotTargetY !== undefined &&
            b.turretShotTargetZ !== undefined
          ) {
            entry.lastTurretShotTick = b.turretLastShotTick;
            const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
            const surf = getFactorySurfaceInfo(state, b.gx, b.gz);
            const baseY = Math.max(getTerrainHeight(c.cx, c.cz), surf.centerY);
            const spec = TURRET_SPECS[b.type];
            const muzzlePos = new THREE.Vector3(c.cx, baseY + spec.muzzleHeightM, c.cz);
            const aimTarget = new THREE.Vector3(b.turretShotTargetX, b.turretShotTargetY, b.turretShotTargetZ);
            const prof = spec.ammoProfiles.find((p) => p.itemId === b.turretLastAmmo) ?? spec.ammoProfiles[0];
            const shotColor = (b.teamId ?? 'player') === 'uesc' ? '#ff2255' : prof.tracerColor;
            this.spawnWeaponTracer(muzzlePos, aimTarget, shotColor, b.type === 'turret_rail' ? 0.095 : 0.055);
            this.spawnImpactSparks(muzzlePos, shotColor, b.type === 'turret_rail' ? 8 : 5);
          }
        } else if (b.type === 'solar_panel') {
          entry.animPart.rotation.x = 0.44 + Math.sin(timeSec * 0.45 + b.gx * 0.7 + b.gz * 0.4) * 0.03;
        }
      }

      if (entry.workbayAnchor) {
        const rec = b.recipeId ? RECIPES_BY_ID[b.recipeId] : null;
        let displayItem: ItemId | null = null;
        if (rec) {
          const solidIn = rec.inputs.find((i) => ITEMS[i.item]?.form === 'SOLID')?.item ?? null;
          const solidOut = (rec.outputs ?? [rec.output]).find((o) => ITEMS[o.item]?.form === 'SOLID')?.item ?? null;
          const hasActivity =
            b.craftProgress > 0.01 ||
            Object.values(b.inputs).some((v) => (v ?? 0) > 0) ||
            Object.values(b.outputs).some((v) => (v ?? 0) > 0);
          if (hasActivity) {
            const halfCycle = b.craftProgress >= rec.craftTime * 0.5;
            displayItem = halfCycle ? (solidOut ?? solidIn) : (solidIn ?? solidOut);
          }
        }
        if (displayItem) {
          entry.workbayAnchor.visible = true;
          if (entry.workbayItemId !== displayItem) {
            if (entry.workbayMesh) {
              entry.workbayAnchor.remove(entry.workbayMesh);
            }
            const mesh = this.createItemMesh(displayItem);
            if (!mesh.userData.grounded) {
              mesh.position.y = 0.14;
            }
            entry.workbayAnchor.add(mesh);
            entry.workbayMesh = mesh;
            entry.workbayItemId = displayItem;
          }
          if (isWorking) {
            entry.workbayAnchor.rotation.y = timeSec * 0.75;
          }
        } else {
          entry.workbayAnchor.visible = false;
        }
      }

      if (isBeltType(b.type)) {
        const curve = entry.beltCurve ?? 'straight';
        // Dynamically bridge 90-degree side connections on straight belts when a perpendicular belt/machine feeds into them
        if (entry.beltSpurs && curve === 'straight') {
          const checkSideFeeder = (side: 'left' | 'right'): boolean => {
            const worldDir = localSideToWorldDir(b.dir, side);
            const nd = dirDelta(worldDir);
            const ngx = b.gx + nd.dx;
            const ngz = b.gz + nd.dz;
            const nb = getBuildingAtTile(state.buildings, ngx, ngz);
            if (!nb) return false;
            const facingThisBelt = ((worldDir + 2) % 4) as Dir;
            if (isBeltType(nb.type)) return nb.dir === facingThisBelt;
            return getBuildingBeltPortAtTile(nb, ngx, ngz, facingThisBelt) === 'out';
          };
          entry.beltSpurs.left.visible = checkSideFeeder('left');
          entry.beltSpurs.right.visible = checkSideFeeder('right');
        } else if (entry.beltSpurs) {
          entry.beltSpurs.left.visible = false;
          entry.beltSpurs.right.visible = false;
        }

        const { dx, dz } = dirDelta(b.dir);
        const rotY = -b.dir * (Math.PI / 2);
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);

        for (const bi of b.beltItems) {
          activeBeltItemIds.add(bi.id);
          let itemMesh = this.beltItemMeshes.get(bi.id);
          if (!itemMesh) {
            itemMesh = this.createItemMesh(bi.item);
            // Deterministic natural resting yaw per belt item ID so adjacent ores/parts feel organic
            let h = 2166136261;
            for (let ci = 0; ci < bi.id.length; ci++) {
              h ^= bi.id.charCodeAt(ci);
              h = Math.imul(h, 16777619);
            }
            itemMesh.userData.baseYaw = ((h >>> 0) % 360) * (Math.PI / 180);
            this.scene.add(itemMesh);
            this.beltItemMeshes.set(bi.id, itemMesh);
          }
          const t = Math.max(0, Math.min(1, bi.progress));
          const pt = this.evalBeltRibbonFrame(curve, desiredBeltProfile, t);
          const wxOff = pt.x * cosR + pt.z * sinR;
          const wzOff = -pt.x * sinR + pt.z * cosR;
          const isGrounded = Boolean(itemMesh.userData.grounded);
          const deckOffset = isGrounded ? 0.71 : 0.85;
          itemMesh.position.set(bwx + wxOff, baseY + pt.relY + deckOffset, bwz + wzOff);

          // Align naturally to belt slope & curve tangent without arcade spinning
          const localYaw =
            curve === 'left'
              ? -(Math.PI / 2) * (1 - t)
              : curve === 'right'
                ? (Math.PI / 2) * (1 - t)
                : 0;
          const baseYaw = isGrounded ? (itemMesh.userData.baseYaw as number) ?? 0 : 0;
          const upWorld = new THREE.Vector3(
            pt.ux * cosR + pt.uz * sinR,
            pt.uy,
            -pt.ux * sinR + pt.uz * cosR
          ).normalize();
          const tiltQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), upWorld);
          const yawQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            isGrounded ? rotY + localYaw + baseYaw : curve === 'straight' ? timeSec * 1.4 : rotY + localYaw
          );
          itemMesh.quaternion.copy(tiltQuat).multiply(yawQuat);
        }
      }
    }

    for (const [id, mesh] of this.beltItemMeshes) {
      if (!activeBeltItemIds.has(id)) {
        this.scene.remove(mesh);
        this.beltItemMeshes.delete(id);
      }
    }

    // 3. Sync remote players (Marathon Runner silhouettes for multiplayer!)
    const activeRemoteIds = new Set<string>();
    for (const p of Object.values(state.players)) {
      if (p.id === localPlayerId) continue;
      activeRemoteIds.add(p.id);
      let mesh = this.remotePlayerMeshes.get(p.id);
      if (!mesh) {
        mesh = this.createRemotePlayerMesh();
        this.scene.add(mesh);
        this.remotePlayerMeshes.set(p.id, mesh);
      }
      mesh.position.set(p.x, p.y - 1.7, p.z);
      mesh.rotation.y = p.yaw;
    }
    for (const [id, mesh] of this.remotePlayerMeshes) {
      if (!activeRemoteIds.has(id)) {
        this.scene.remove(mesh);
        this.remotePlayerMeshes.delete(id);
      }
    }

    // 3b. Sync Autonomous Combat Units (UESC Hostiles + Player Friendly Bots) + Combat VFX
    this.syncEnemies(state, timeSec, syncDt, viewFrustum);
    this.syncSalvageCrates(state, timeSec);
    this.syncDamagedBuildingHpBars(state, timeSec);
    this.updateCombatVfx(syncDt);

    // 4. Sync 3D catenary power cables + live wire drag preview
    this.syncPowerLines(state, wirePreview);

    // 4b. Sync persistent world ziplines + live 25m Line-Zipper preview hologram
    this.syncZiplines(state, ziplinePreview, timeSec, dismantleTarget);

    // 4c. Sync deployed Cluster Charges + multi-stage MIDA cluster explosion VFX
    this.syncClusterCharges(state, timeSec, syncDt);
    this.syncArtilleryShells(state, timeSec);
    this.syncStrategicMissiles(state, timeSec);
    this.syncFalloutZones(state, timeSec);

    // 5. Sync ghost placement holograms + live multi-segment curved belt & pipe drag holograms
    this.syncGhost(state, beltRunPreview || pipeRunPreview || structureGhost ? null : ghost);
    this.syncStructureGhost(state, structureGhost);
    this.syncBeltRunPreview(state, beltRunPreview);
    this.syncPipeRunPreview(state, pipeRunPreview);
  }

  private getPowerPinPos(b: BuildingEntity, state: WorldState): THREE.Vector3 {
    const heights: Record<BuildingType, number> = {
      power_pole: 4.92,
      power_pole_mk2: 6.38,
      power_pole_mk3: 8.38,
      solar_panel: 3.52,
      biomass_burner: 4.56,
      coal_generator: 14.05,
      fuel_generator: 13.08,
      fission_reactor: 15.65,
      miner: 6.08,
      miner_mk2: 8.12,
      miner_mk3: 10.56,
      drop_drill: 1.95,
      fluid_extractor: 6.52,
      well_pressurizer: 11.08,
      smelter: 4.92,
      foundry: 7.56,
      constructor: 5.56,
      assembler: 7.12,
      manufacturer: 10.28,
      refinery: 14.05,
      packager: 6.08,
      blender: 11.06,
      synchrotron: 12.08,
      transmuter: 11.06,
      quantum_loom: 15.06,
      belt: 0.8,
      belt_mk2: 0.8,
      belt_mk3: 0.8,
      belt_mk4: 0.8,
      belt_mk5: 0.8,
      splitter: 2.02,
      merger: 2.02,
      pipe: 1.12,
      storage: 4.5,
      orbital_uplink: 44.5,
      sink: 6.52,
      shell_armory: 4.05,
      telemetry_lab: 4.65,
      turret_kinetic: 2.15,
      turret_rail: 2.95,
      radar_tower: 10.6,
      unit_fabricator: 6.05,
      artillery_battery: 5.2,
      missile_silo: 8.2,
      point_defense: 3.4,
      uesc_command_core: 9.2,
      uesc_power_relay: 5.5,
      uesc_node_extractor: 6.1,
      foundation: FLOOR_HEIGHT,
      ramp: FLOOR_HEIGHT,
      glass_foundation: FLOOR_HEIGHT,
      wall: WALL_HEIGHT,
      window_wall: WALL_HEIGHT,
      ramp_wall: FLOOR_HEIGHT,
      blast_door: WALL_HEIGHT,
      armored_fence: FENCE_HEIGHT,
    };
    const center = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
    const baseY = getFactorySurfaceInfo(state, b.gx, b.gz).centerY;
    let ox = 0;
    let oz = 0;
    if (b.type === 'miner') {
      ox = -1.18;
      oz = 1.15;
    } else if (b.type === 'miner_mk2') {
      ox = -1.12;
      oz = 0.95;
    } else if (b.type === 'miner_mk3') {
      ox = -1.25;
      oz = 1.18;
    } else if (b.type === 'fluid_extractor') {
      ox = -1.25;
      oz = 1.38;
    } else if (b.type === 'well_pressurizer') {
      ox = -1.08;
      oz = 1.08;
    } else if (b.type === 'smelter') {
      ox = -1.05;
      oz = 1.68;
    } else if (b.type === 'foundry') {
      ox = -2.35;
      oz = 0.35;
    } else if (b.type === 'constructor') {
      ox = -1.15;
      oz = 1.72;
    } else if (b.type === 'assembler') {
      ox = -1.65;
      oz = -1.15;
    } else if (b.type === 'manufacturer') {
      ox = -3.45;
      oz = 0.25;
    } else if (b.type === 'refinery') {
      ox = -2.45;
      oz = 1.65;
    } else if (b.type === 'packager') {
      ox = -1.65;
      oz = 1.45;
    } else if (b.type === 'blender') {
      ox = -3.85;
      oz = 1.45;
    } else if (b.type === 'synchrotron') {
      ox = -4.25;
      oz = 1.25;
    } else if (b.type === 'transmuter') {
      ox = -2.45;
      oz = 0.65;
    } else if (b.type === 'quantum_loom') {
      ox = -4.35;
      oz = 1.15;
    } else if (b.type === 'biomass_burner') {
      ox = -1.25;
      oz = 1.38;
    } else if (b.type === 'solar_panel') {
      ox = 0.0;
      oz = -0.82;
    } else if (b.type === 'coal_generator') {
      ox = 1.35;
      oz = 2.95;
    } else if (b.type === 'fuel_generator') {
      ox = 0.0;
      oz = 0.65;
    } else if (b.type === 'fission_reactor') {
      ox = -3.6;
      oz = -4.2;
    } else if (b.type === 'sink') {
      ox = -1.65;
      oz = 1.45;
    }
    if (ox !== 0 || oz !== 0) {
      const rotY = -b.dir * (Math.PI / 2);
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      return new THREE.Vector3(center.cx + ox * c + oz * s, baseY + heights[b.type], center.cz - ox * s + oz * c);
    }
    return new THREE.Vector3(center.cx, baseY + heights[b.type], center.cz);
  }

  private createCableGeometry(start: THREE.Vector3, end: THREE.Vector3, radius = 0.032): THREE.TubeGeometry {
    const mid = start.clone().lerp(end, 0.5);
    const dist = start.distanceTo(end);
    // Natural catenary droop proportional to cable span
    mid.y -= Math.min(1.6, 0.25 + dist * 0.08);
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    return new THREE.TubeGeometry(curve, 14, radius, 6, false);
  }

  private syncPowerLines(state: WorldState, wirePreview: WirePreview | null): void {
    const activeIds = new Set<string>();

    for (const line of state.powerLines) {
      const a = state.buildings[line.fromKey];
      const b = state.buildings[line.toKey];
      if (!a || !b) continue;
      activeIds.add(line.id);

      let mesh = this.powerLineMeshes.get(line.id);
      const endpointTypeSig = `${a.type}|${b.type}`;
      if (!mesh) {
        const geo = this.createCableGeometry(this.getPowerPinPos(a, state), this.getPowerPinPos(b, state), 0.034);
        const mat = new THREE.MeshStandardMaterial({
          color: '#1e293b',
          emissive: '#000000',
          emissiveIntensity: 0.5,
          roughness: 0.4,
          metalness: 0.5,
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.userData.typeSig = endpointTypeSig;
        this.scene.add(mesh);
        this.powerLineMeshes.set(line.id, mesh);
      } else if (mesh.userData.typeSig !== endpointTypeSig) {
        mesh.geometry.dispose();
        mesh.geometry = this.createCableGeometry(this.getPowerPinPos(a, state), this.getPowerPinPos(b, state), 0.034);
        mesh.userData.typeSig = endpointTypeSig;
      }

      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (a.powerStatus === 'powered' || b.powerStatus === 'powered') {
        mat.color.set('#273322');
        mat.emissive.set(MARATHON_PALETTE.acidLime);
        mat.emissiveIntensity = 0.35;
      } else if (a.powerStatus === 'overloaded' || b.powerStatus === 'overloaded') {
        mat.color.set('#471923');
        mat.emissive.set(MARATHON_PALETTE.crimson);
        mat.emissiveIntensity = 0.7;
      } else {
        mat.color.set('#1e242c');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    }

    for (const [id, mesh] of this.powerLineMeshes) {
      if (!activeIds.has(id)) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        this.scene.remove(mesh);
        this.powerLineMeshes.delete(id);
      }
    }

    // Live interactive cable drag preview
    if (!wirePreview) {
      if (this.wirePreviewMesh) {
        this.wirePreviewMesh.visible = false;
      }
      this.lastWirePreviewSig = '';
      return;
    }

    const fromB = state.buildings[`${wirePreview.fromGx},${wirePreview.fromGz}`];
    if (!fromB) return;

    const toB = state.buildings[`${wirePreview.toGx},${wirePreview.toGz}`];
    const sig = `${wirePreview.fromGx},${wirePreview.fromGz}->${wirePreview.toGx},${wirePreview.toGz}|${wirePreview.valid}|${toB?.type ?? 'ground'}`;

    if (sig !== this.lastWirePreviewSig) {
      this.lastWirePreviewSig = sig;
      if (this.wirePreviewMesh) {
        this.wirePreviewMesh.geometry.dispose();
        this.scene.remove(this.wirePreviewMesh);
      }
      const startPos = this.getPowerPinPos(fromB, state);
      const endPos = toB
        ? this.getPowerPinPos(toB, state)
        : new THREE.Vector3(
            wirePreview.toGx * TILE_SIZE,
            getFactorySurfaceInfo(state, wirePreview.toGx, wirePreview.toGz).centerY + 0.8,
            wirePreview.toGz * TILE_SIZE
          );
      const geo = this.createCableGeometry(startPos, endPos, 0.042);
      const color = wirePreview.valid ? MARATHON_PALETTE.bioTeal : MARATHON_PALETTE.crimson;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
      this.wirePreviewMesh = new THREE.Mesh(geo, mat);
      this.scene.add(this.wirePreviewMesh);
    }
    if (this.wirePreviewMesh) this.wirePreviewMesh.visible = true;
  }

  private createZiplineCableGeo(
    zl: Pick<ZiplineEntity, 'startX' | 'startY' | 'startZ' | 'endX' | 'endY' | 'endZ'>,
    radius: number,
    segments = 20
  ): THREE.TubeGeometry {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const p = sampleZiplineCablePoint(zl, i / segments);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, segments, radius, 8, false);
  }

  private createZiplinePylonMesh(isHologram: boolean, holoMat?: THREE.Material): THREE.Group {
    const g = new THREE.Group();

    const baseMat =
      isHologram && holoMat
        ? holoMat
        : new THREE.MeshStandardMaterial({
            color: '#2c3542',
            roughness: 0.54,
            metalness: 0.42,
          });
    const whiteMat =
      isHologram && holoMat
        ? holoMat
        : new THREE.MeshStandardMaterial({
            color: '#e6ecf2',
            roughness: 0.34,
            metalness: 0.14,
          });
    const tealMat =
      isHologram && holoMat
        ? holoMat
        : new THREE.MeshStandardMaterial({
            color: '#1da6b8',
            roughness: 0.28,
            metalness: 0.32,
            emissive: '#094552',
            emissiveIntensity: 0.4,
          });
    const glowMat =
      isHologram && holoMat
        ? holoMat
        : new THREE.MeshStandardMaterial({
            color: '#38e4f5',
            emissive: '#22d3ee',
            emissiveIntensity: 1.45,
            roughness: 0.18,
          });

    // Heavy octagonal industrial anchor plate + 3 angled ground stakes
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.14, 8), baseMat);
    basePlate.position.y = 0.07;
    if (!isHologram) {
      basePlate.castShadow = true;
      basePlate.receiveShadow = true;
    }
    g.add(basePlate);

    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.11), baseMat);
      leg.position.set(Math.cos(ang) * 0.3, 0.25, Math.sin(ang) * 0.3);
      leg.rotation.y = -ang;
      leg.rotation.z = 0.46;
      if (!isHologram) leg.castShadow = true;
      g.add(leg);
    }

    // Lower armored collar + Marathon ceramic-white vertical mast up to ZIPLINE_POST_HEIGHT (2.35m)
    const lowerCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.48, 10), baseMat);
    lowerCollar.position.y = 0.36;
    if (!isHologram) lowerCollar.castShadow = true;
    g.add(lowerCollar);

    const mastHeight = ZIPLINE_POST_HEIGHT - 0.55;
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.16, mastHeight, 0.18), whiteMat);
    mast.position.y = 0.5 + mastHeight * 0.5;
    if (!isHologram) {
      mast.castShadow = true;
      mast.receiveShadow = true;
    }
    g.add(mast);

    // Teal structural tension rib facing along +Z (toward opposite pylon)
    const tealRib = new THREE.Mesh(new THREE.BoxGeometry(0.08, mastHeight * 0.88, 0.22), tealMat);
    tealRib.position.y = 0.55 + mastHeight * 0.46;
    g.add(tealRib);

    // Rear angled tension buttress strut bracing opposite cable pull (-Z)
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.55, 0.1), baseMat);
    brace.position.set(0, 0.82, -0.34);
    brace.rotation.x = 0.36;
    if (!isHologram) brace.castShadow = true;
    g.add(brace);

    // Overhead winch pulley head centered cleanly at y = ZIPLINE_POST_HEIGHT
    const headHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.38), whiteMat);
    headHousing.position.set(0, ZIPLINE_POST_HEIGHT - 0.04, 0.04);
    if (!isHologram) headHousing.castShadow = true;
    g.add(headHousing);

    const pulleyRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 10, 22), glowMat);
    pulleyRing.rotation.y = Math.PI / 2;
    pulleyRing.position.set(0, ZIPLINE_POST_HEIGHT, 0.16);
    g.add(pulleyRing);

    const topBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 12), glowMat);
    topBeacon.position.set(0, ZIPLINE_POST_HEIGHT + 0.19, 0.02);
    g.add(topBeacon);

    return g;
  }

  private createZiplineWorldMesh(zl: ZiplineEntity): THREE.Group {
    const group = new THREE.Group();
    group.userData.ziplineId = zl.id;

    const dx = zl.endX - zl.startX;
    const dz = zl.endZ - zl.startZ;
    const yawToEnd = Math.atan2(dx, dz);

    const startPost = this.createZiplinePylonMesh(false);
    startPost.position.set(zl.startX, zl.startY, zl.startZ);
    startPost.rotation.y = yawToEnd;
    group.add(startPost);

    const endPost = this.createZiplinePylonMesh(false);
    endPost.position.set(zl.endX, zl.endY, zl.endZ);
    endPost.rotation.y = yawToEnd + Math.PI;
    group.add(endPost);

    // High-tension metallic braided overhead cable with conductive cyan guide sheen
    const spanLen = Math.hypot(dx, zl.endY - zl.startY, dz);
    const cableSegs = Math.max(22, Math.min(52, Math.round(spanLen * 0.7)));
    const cableGeo = this.createZiplineCableGeo(zl, 0.038, cableSegs);
    const cableMat = new THREE.MeshStandardMaterial({
      color: '#324152',
      emissive: '#128599',
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.68,
    });
    const cableMesh = new THREE.Mesh(cableGeo, cableMat);
    cableMesh.castShadow = true;
    group.add(cableMesh);

    // Generous invisible raycast collider sleeve along the cable so aiming at the wire to ride/dismantle is effortless
    const hitSleeveGeo = this.createZiplineCableGeo(zl, 0.24, Math.max(14, Math.min(32, Math.round(spanLen * 0.42))));
    const hitSleeveMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hitSleeve = new THREE.Mesh(hitSleeveGeo, hitSleeveMat);
    hitSleeve.userData.isRaycastProxy = true;
    group.add(hitSleeve);

    // Subtle glowing guide collars spaced along the cable for crisp visual readability against misty sky/forest
    const nodeCount = Math.max(2, Math.min(15, Math.floor(spanLen / 5.0)));
    const beadMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#22d3ee',
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    for (let i = 1; i <= nodeCount; i++) {
      const t = i / (nodeCount + 1);
      const pt = sampleZiplineCablePoint(zl, t);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), beadMat);
      bead.position.set(pt.x, pt.y, pt.z);
      group.add(bead);
    }

    return group;
  }

  private ensureZiplinePreviewObjects(): void {
    if (this.ziplinePreviewGroup) return;
    this.ziplinePreviewGroup = new THREE.Group();
    this.ziplinePreviewHoloMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ziplinePreviewWireMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.ziplinePreviewPulseMat = new THREE.MeshBasicMaterial({
      color: '#cffafe',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.ziplinePreviewStartPost = this.createZiplinePylonMesh(true, this.ziplinePreviewHoloMat);
    this.ziplinePreviewEndPost = this.createZiplinePylonMesh(true, this.ziplinePreviewHoloMat);
    this.ziplinePreviewGroup.add(this.ziplinePreviewStartPost);
    this.ziplinePreviewGroup.add(this.ziplinePreviewEndPost);

    // Crisp rotating holographic landing target ring around the projected end point
    this.ziplinePreviewEndRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.ziplinePreviewEndRing.rotation.x = -Math.PI / 2;
    this.ziplinePreviewGroup.add(this.ziplinePreviewEndRing);

    // Floating holographic diamond beacon above the end pylon so long-range aim pops cleanly
    this.ziplinePreviewEndBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      this.ziplinePreviewPulseMat
    );
    this.ziplinePreviewGroup.add(this.ziplinePreviewEndBeacon);

    // 8 animated directional energy pulses streaming start -> end along up to 75m projected cables
    this.ziplinePreviewPulses = [];
    for (let i = 0; i < 8; i++) {
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), this.ziplinePreviewPulseMat);
      this.ziplinePreviewGroup.add(orb);
      this.ziplinePreviewPulses.push(orb);
    }

    this.ziplinePreviewGroup.visible = false;
    this.scene.add(this.ziplinePreviewGroup);
  }

  private syncZiplines(
    state: WorldState,
    preview: ZiplinePreview | null,
    timeSec: number,
    dismantleTarget: { key: string; progress: number } | null
  ): void {
    const activeIds = new Set<string>();
    const list = state.ziplines ?? [];

    for (const zl of list) {
      activeIds.add(zl.id);
      let group = this.ziplineMeshes.get(zl.id);
      if (!group) {
        group = this.createZiplineWorldMesh(zl);
        this.scene.add(group);
        this.ziplineMeshes.set(zl.id, group);
      }

      // Highlight crimson when player is actively dismantling this zipline
      const isDismantling = dismantleTarget?.key === zl.id;
      const wasDismantling = Boolean(group.userData.wasDismantling);
      if (isDismantling || wasDismantling) {
        group.userData.wasDismantling = isDismantling;
        const pulse = isDismantling ? 0.55 + Math.sin(timeSec * 18) * 0.35 : 0;
        group.traverse((obj) => {
          if (obj.userData?.isRaycastProxy) return;
          const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (!m || !('emissive' in m)) return;
          if (!obj.userData.baseEmissiveHex) {
            obj.userData.baseEmissiveHex = m.emissive.getHex();
            obj.userData.baseEmissiveIntensity = m.emissiveIntensity;
          }
          if (isDismantling) {
            m.emissive.set(MARATHON_PALETTE.crimson);
            m.emissiveIntensity = 0.7 + pulse;
          } else {
            m.emissive.setHex(obj.userData.baseEmissiveHex as number);
            m.emissiveIntensity = obj.userData.baseEmissiveIntensity as number;
          }
        });
      }
    }

    for (const [id, group] of this.ziplineMeshes) {
      if (!activeIds.has(id)) {
        group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (mesh.material) {
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
            else mesh.material.dispose();
          }
        });
        this.scene.remove(group);
        this.ziplineMeshes.delete(id);
      }
    }

    // Live 25m holographic preview when Line-Zipper is equipped
    if (!preview) {
      if (this.ziplinePreviewGroup) {
        this.ziplinePreviewGroup.visible = false;
      }
      this.lastZiplinePreviewSig = '';
      return;
    }

    this.ensureZiplinePreviewObjects();
    if (
      !this.ziplinePreviewGroup ||
      !this.ziplinePreviewStartPost ||
      !this.ziplinePreviewEndPost ||
      !this.ziplinePreviewEndRing ||
      !this.ziplinePreviewEndBeacon ||
      !this.ziplinePreviewHoloMat ||
      !this.ziplinePreviewWireMat ||
      !this.ziplinePreviewPulseMat
    ) {
      return;
    }

    this.ziplinePreviewGroup.visible = true;
    const tint = preview.valid ? '#22d3ee' : MARATHON_PALETTE.crimson;
    const pulseTint = preview.valid ? '#cffafe' : '#fecdd3';
    this.ziplinePreviewHoloMat.color.set(tint);
    this.ziplinePreviewHoloMat.opacity = preview.valid
      ? 0.38 + Math.sin(timeSec * 5.2) * 0.08
      : 0.34 + Math.sin(timeSec * 10) * 0.1;
    this.ziplinePreviewWireMat.color.set(tint);
    this.ziplinePreviewPulseMat.color.set(pulseTint);
    (this.ziplinePreviewEndRing.material as THREE.MeshBasicMaterial).color.set(tint);

    const dx = preview.endX - preview.startX;
    const dz = preview.endZ - preview.startZ;
    const yawToEnd = Math.atan2(dx, dz);

    this.ziplinePreviewStartPost.position.set(preview.startX, preview.startY, preview.startZ);
    this.ziplinePreviewStartPost.rotation.y = yawToEnd;

    this.ziplinePreviewEndPost.position.set(preview.endX, preview.endY, preview.endZ);
    this.ziplinePreviewEndPost.rotation.y = yawToEnd + Math.PI;

    this.ziplinePreviewEndRing.position.set(preview.endX, preview.endY + 0.06, preview.endZ);
    this.ziplinePreviewEndRing.rotation.z = timeSec * (preview.valid ? 1.8 : 4.2);
    const distBoost = 1 + Math.min(1.05, preview.distance / 55);
    const ringScale = (0.94 + Math.sin(timeSec * 6) * 0.08) * distBoost;
    this.ziplinePreviewEndRing.scale.set(ringScale, ringScale, 1);

    this.ziplinePreviewEndBeacon.position.set(
      preview.endX,
      preview.endY + ZIPLINE_POST_HEIGHT + 0.65 + Math.sin(timeSec * 4.5) * 0.12,
      preview.endZ
    );
    this.ziplinePreviewEndBeacon.rotation.y = timeSec * 2.6;
    this.ziplinePreviewEndBeacon.scale.setScalar(distBoost);

    // Rebuild holographic catenary cable whenever either endpoint shifts appreciably (> 3cm)
    const sig = `${Math.round(preview.startX * 30)},${Math.round(preview.startY * 30)},${Math.round(preview.startZ * 30)}->${Math.round(preview.endX * 30)},${Math.round(preview.endY * 30)},${Math.round(preview.endZ * 30)}`;
    if (sig !== this.lastZiplinePreviewSig) {
      this.lastZiplinePreviewSig = sig;
      if (this.ziplinePreviewCable) {
        this.ziplinePreviewCable.geometry.dispose();
        this.ziplinePreviewGroup.remove(this.ziplinePreviewCable);
      }
      const previewSegs = Math.max(18, Math.min(44, Math.round(preview.distance * 0.6)));
      const geo = this.createZiplineCableGeo(preview, 0.048, previewSegs);
      this.ziplinePreviewCable = new THREE.Mesh(geo, this.ziplinePreviewWireMat);
      this.ziplinePreviewGroup.add(this.ziplinePreviewCable);
    }

    // Stream directional pulse beads along the projected cable from start -> end
    for (let i = 0; i < this.ziplinePreviewPulses.length; i++) {
      const orb = this.ziplinePreviewPulses[i];
      const t = ((timeSec * 0.65 + i / this.ziplinePreviewPulses.length) % 1 + 1) % 1;
      const pt = sampleZiplineCablePoint(preview, t);
      orb.position.set(pt.x, pt.y, pt.z);
      orb.rotation.y = timeSec * 4 + i;
      const edgeFade = Math.sin(t * Math.PI);
      orb.scale.setScalar(0.55 + edgeFade * 0.75);
    }
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public getPerfStats(): { drawCalls: number; triangles: number } {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  private spawnClusterExplosionVfx(x: number, y: number, z: number, radius: number, accentColor?: string): void {
    const group = new THREE.Group();
    group.position.set(x, y + 0.35, z);
    const isEmp = accentColor === '#38bdf8';
    const isNuc = accentColor === '#b8e617';

    const coreMat = new THREE.MeshBasicMaterial({
      color: isEmp ? '#e0f2fe' : isNuc ? '#f7fee7' : '#fff7ed',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), coreMat);
    group.add(core);

    const fireballMat = new THREE.MeshBasicMaterial({
      color: isEmp ? '#38bdf8' : isNuc ? '#b8e617' : '#ff451a',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fireball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), fireballMat);
    group.add(fireball);

    const shockMat = new THREE.MeshBasicMaterial({
      color: isEmp ? '#06b6d4' : isNuc ? '#a3e635' : '#ff2e4d',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 32), shockMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = -0.2;
    group.add(shockRing);

    const light = new THREE.PointLight(isEmp ? '#38bdf8' : isNuc ? '#b8e617' : '#ff5522', radius >= 14 ? 24 : 14, radius * 2.8);
    light.position.set(0, 1.8, 0);
    group.add(light);

    // 5 staggered secondary cluster submunition pops around the main blast!
    const subBlasts: (typeof this.activeExplosions)[number]['subBlasts'] = [];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + (x * 0.37 + z * 0.23);
      const dist = 2.1 + (i % 3) * 1.15;
      const sx = Math.cos(ang) * dist;
      const sz = Math.sin(ang) * dist;
      const subMat = new THREE.MeshBasicMaterial({
        color: isEmp
          ? i % 2 === 0
            ? '#7dd3fc'
            : '#06b6d4'
          : isNuc
            ? i % 2 === 0
              ? '#d9f99d'
              : '#b8e617'
            : i % 2 === 0
              ? '#fb923c'
              : '#ff2e4d',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const subMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), subMat);
      subMesh.position.set(sx, 0.25 + (i % 2) * 0.45, sz);
      subMesh.visible = false;
      group.add(subMesh);
      subBlasts.push({
        mesh: subMesh,
        mat: subMat,
        delay: 0.07 + i * 0.045,
        maxRadius: 2.2 + (i % 2) * 0.65,
        sparked: false,
        worldPos: new THREE.Vector3(x + sx, y + 0.5, z + sz),
      });
    }

    this.scene.add(group);
    this.spawnImpactSparks(new THREE.Vector3(x, y + 0.4, z), isEmp ? '#38bdf8' : isNuc ? '#b8e617' : '#ff6b1a', 18);
    this.spawnImpactSparks(new THREE.Vector3(x, y + 0.5, z), isEmp ? '#e0f2fe' : isNuc ? '#f7fee7' : '#fef08a', 12);

    this.activeExplosions.push({
      group,
      core,
      coreMat,
      fireball,
      fireballMat,
      shockRing,
      shockMat,
      light,
      subBlasts,
      radius,
      age: 0,
      maxAge: 0.85,
    });
  }

  private syncClusterCharges(state: WorldState, timeSec: number, dt: number): void {
    const activeIds = new Set<string>();
    const list = state.clusterCharges ?? [];

    for (const chg of list) {
      activeIds.add(chg.id);
      let rig = this.clusterChargeMeshes.get(chg.id);
      if (!rig) {
        rig = createWorldClusterChargeMesh();
        this.scene.add(rig.group);
        this.clusterChargeMeshes.set(chg.id, rig);
      }
      rig.group.position.set(chg.x, chg.y, chg.z);
      if (!chg.landed) {
        rig.body.rotation.x += dt * 9.5;
        rig.body.rotation.z += dt * 6.2;
        rig.beaconRing.visible = false;
      } else {
        rig.body.rotation.set(0.12, (chg.x * 1.7 + chg.z * 2.3) % (Math.PI * 2), 0.08);
        rig.beaconRing.visible = true;
        const pulse = 0.85 + Math.sin(timeSec * 12) * 0.25;
        rig.beaconRing.scale.set(pulse, pulse, 1);
      }
      const blink = Math.sin(timeSec * 14 + chg.placedTick) > -0.15;
      rig.ledMat.emissiveIntensity = blink ? 3.2 : 0.35;
    }

    for (const [id, rig] of this.clusterChargeMeshes) {
      if (!activeIds.has(id)) {
        rig.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
        this.scene.remove(rig.group);
        this.clusterChargeMeshes.delete(id);
      }
    }

    // Spawn 3D VFX once for each authoritative simulation explosion event
    for (const exp of state.explosions ?? []) {
      if (this.seenExplosionIds.has(exp.id)) continue;
      this.seenExplosionIds.add(exp.id);
      this.spawnClusterExplosionVfx(exp.x, exp.y, exp.z, exp.radius, exp.color);
      if (this.seenExplosionIds.size > 128) {
        const oldest = this.seenExplosionIds.values().next().value;
        if (oldest) this.seenExplosionIds.delete(oldest);
      }
    }

    // Animate & dispose active cluster explosion fireballs, shockwaves & staggered submunition pops
    for (let i = this.activeExplosions.length - 1; i >= 0; i--) {
      const ex = this.activeExplosions[i];
      ex.age += dt;
      const t = Math.min(1, ex.age / ex.maxAge);

      const coreScale = 0.6 + Math.pow(t, 0.45) * (ex.radius * 0.38);
      ex.core.scale.setScalar(coreScale);
      ex.coreMat.opacity = Math.max(0, 1 - t * 2.1);

      const fbScale = 0.8 + Math.pow(t, 0.52) * (ex.radius * 0.56);
      ex.fireball.scale.setScalar(fbScale);
      ex.fireball.rotation.y += dt * 3.8;
      ex.fireball.rotation.x += dt * 2.4;
      ex.fireballMat.opacity = Math.max(0, (1 - t) * 0.88);

      const ringScale = 0.8 + Math.pow(t, 0.55) * ex.radius;
      ex.shockRing.scale.set(ringScale, ringScale, 1);
      ex.shockMat.opacity = Math.max(0, (1 - t) * 0.85);

      ex.light.intensity = Math.max(0, (1 - t * 1.45) * 14);

      for (const sub of ex.subBlasts) {
        const subAge = ex.age - sub.delay;
        if (subAge <= 0) continue;
        if (!sub.sparked) {
          sub.sparked = true;
          this.spawnImpactSparks(sub.worldPos, '#ff451a', 10);
        }
        const st = Math.min(1, subAge / 0.45);
        sub.mesh.visible = st < 1;
        sub.mesh.scale.setScalar(0.45 + Math.pow(st, 0.5) * sub.maxRadius);
        sub.mesh.rotation.y += dt * 5;
        sub.mat.opacity = Math.max(0, (1 - st) * 0.9);
      }

      if (ex.age >= ex.maxAge) {
        ex.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
        this.scene.remove(ex.group);
        this.activeExplosions.splice(i, 1);
      }
    }
  }

  /** Renders arcing 155mm artillery warhead darts, glowing comet tails & sky-arc tracer streaks. */
  private syncArtilleryShells(state: WorldState, timeSec: number): void {
    const activeIds = new Set<string>();
    const shells = state.artilleryShells ?? [];

    for (const s of shells) {
      activeIds.add(s.id);
      let entry = this.artilleryShellMeshes.get(s.id);
      if (!entry) {
        const g = new THREE.Group();
        const col = s.color || '#f97316';
        // Elongated glowing 155mm warhead dart pointing along +Z
        const shellBody = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 1.85, 8),
          new THREE.MeshBasicMaterial({ color: '#fff7ed' })
        );
        shellBody.rotation.x = Math.PI / 2;
        g.add(shellBody);

        // Glowing plasma comet sheath & long sky-visible tracer tail
        const glowMat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 7.2, 8), glowMat);
        tail.rotation.x = -Math.PI / 2;
        tail.position.z = -4.2;
        g.add(tail);

        const flare = new THREE.Mesh(
          new THREE.SphereGeometry(0.68, 10, 8),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        g.add(flare);

        g.position.set(s.x, s.y, s.z);
        this.scene.add(g);
        entry = { group: g, prevX: s.x, prevY: s.y, prevZ: s.z, nextSmokeAt: timeSec };
        this.artilleryShellMeshes.set(s.id, entry);
      }

      const dx = s.x - entry.prevX;
      const dy = s.y - entry.prevY;
      const dz = s.z - entry.prevZ;
      entry.group.position.set(s.x, s.y, s.z);
      if (dx * dx + dy * dy + dz * dz > 1e-4) {
        entry.group.lookAt(s.x + dx * 4, s.y + dy * 4, s.z + dz * 4);
      }

      // Periodically emit glowing sky-arc tracer segments so the full parabolic arc reads vividly from across the valley!
      if (timeSec >= entry.nextSmokeAt) {
        entry.nextSmokeAt = timeSec + 0.085;
        if (Math.hypot(dx, dy, dz) > 0.25) {
          this.spawnWeaponTracer(
            new THREE.Vector3(entry.prevX, entry.prevY, entry.prevZ),
            new THREE.Vector3(s.x, s.y, s.z),
            s.color || '#f97316',
            0.22
          );
        }
        entry.prevX = s.x;
        entry.prevY = s.y;
        entry.prevZ = s.z;
      }
    }

    for (const [id, entry] of this.artilleryShellMeshes) {
      if (!activeIds.has(id)) {
        entry.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
        this.scene.remove(entry.group);
        this.artilleryShellMeshes.delete(id);
      }
    }
  }

  /** Renders towering 3D Strategic Missiles climbing, cruising across the stratosphere, and diving onto Sector 07. */
  private syncStrategicMissiles(state: WorldState, timeSec: number): void {
    const activeIds = new Set<string>();
    const missiles = state.strategicMissiles ?? [];

    for (const m of missiles) {
      activeIds.add(m.id);
      let entry = this.strategicMissileMeshes.get(m.id);
      if (!entry) {
        const g = new THREE.Group();
        const col = m.color || '#f97316';
        // Towering 6m white-carbon Marathon ICBM fuselage pointing along +Z
        const fuselage = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.52, 4.8, 12),
          new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.3, metalness: 0.25 })
        );
        fuselage.rotation.x = Math.PI / 2;
        g.add(fuselage);

        // Warhead nosecone tinted by warhead type (Orange HE, Cyan EMP, Acid-Lime Fission)
        const nose = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 1.8, 12),
          new THREE.MeshBasicMaterial({ color: col })
        );
        nose.rotation.x = Math.PI / 2;
        nose.position.z = 3.3;
        g.add(nose);

        // Blazing rocket engine plume trailing behind (-Z)
        const plume = new THREE.Mesh(
          new THREE.ConeGeometry(0.85, 11.5, 10),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        plume.rotation.x = -Math.PI / 2;
        plume.position.z = -7.8;
        g.add(plume);

        const coreGlow = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 10, 8),
          new THREE.MeshBasicMaterial({
            color: '#fff7ed',
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        coreGlow.position.z = -2.6;
        g.add(coreGlow);

        g.position.set(m.x, m.y, m.z);
        this.scene.add(g);
        entry = { group: g, prevX: m.x, prevY: m.y, prevZ: m.z, nextTrailAt: timeSec };
        this.strategicMissileMeshes.set(m.id, entry);
      }

      const dx = m.x - entry.prevX;
      const dy = m.y - entry.prevY;
      const dz = m.z - entry.prevZ;
      entry.group.position.set(m.x, m.y, m.z);
      if (dx * dx + dy * dy + dz * dz > 1e-4) {
        entry.group.lookAt(m.x + dx * 4, m.y + dy * 4, m.z + dz * 4);
      }

      if (timeSec >= entry.nextTrailAt) {
        entry.nextTrailAt = timeSec + 0.08;
        if (Math.hypot(dx, dy, dz) > 0.3) {
          this.spawnWeaponTracer(
            new THREE.Vector3(entry.prevX, entry.prevY, entry.prevZ),
            new THREE.Vector3(m.x, m.y, m.z),
            m.color || '#f97316',
            0.38
          );
        }
        entry.prevX = m.x;
        entry.prevY = m.y;
        entry.prevZ = m.z;
      }
    }

    for (const [id, entry] of this.strategicMissileMeshes) {
      if (!activeIds.has(id)) {
        entry.group.traverse((o) => {
          const obj = o as THREE.Mesh;
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((mm) => mm.dispose());
            else obj.material.dispose();
          }
        });
        this.scene.remove(entry.group);
        this.strategicMissileMeshes.delete(id);
      }
    }
  }

  /** Renders pulsing yellow-green ionizing radiation fallout domes left by Tactical Fission warheads. */
  private syncFalloutZones(state: WorldState, timeSec: number): void {
    const activeIds = new Set<string>();
    const zones = state.falloutZones ?? [];

    for (const fz of zones) {
      activeIds.add(fz.id);
      let entry = this.falloutZoneMeshes.get(fz.id);
      if (!entry) {
        const g = new THREE.Group();
        const groundY = getTerrainHeight(fz.x, fz.z) + 0.5;
        g.position.set(fz.x, groundY, fz.z);

        const ringMat = new THREE.MeshBasicMaterial({
          color: '#b8e617',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(fz.radius * 0.92, fz.radius, 48), ringMat);
        ring.rotation.x = -Math.PI / 2;
        g.add(ring);

        const discMat = new THREE.MeshBasicMaterial({
          color: '#a3e635',
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const disc = new THREE.Mesh(new THREE.CircleGeometry(fz.radius, 36), discMat);
        disc.rotation.x = -Math.PI / 2;
        g.add(disc);

        this.scene.add(g);
        entry = { group: g, ringMat, discMat };
        this.falloutZoneMeshes.set(fz.id, entry);
      }

      const fade = Math.min(1, fz.remainingSec / 12);
      const pulse = 0.78 + 0.22 * Math.sin(timeSec * 3.5);
      entry.ringMat.opacity = 0.52 * fade * pulse;
      entry.discMat.opacity = 0.14 * fade * pulse;
    }

    for (const [id, entry] of this.falloutZoneMeshes) {
      if (!activeIds.has(id)) {
        entry.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
        this.scene.remove(entry.group);
        this.falloutZoneMeshes.delete(id);
      }
    }
  }

  /**
   * Raycasts directly against 3D building & resource node meshes first (so tall units like
   * Biomass Burners and Power Poles can be aimed at eye-level!), falling back to the ground grid.
   */
  private syncFlora(state: WorldState, localPlayerId: string, dt: number, frustum: THREE.Frustum): void {
    const activeIds = new Set(Object.keys(state.flora));
    const localPlayer = state.players[localPlayerId];
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;

    const FLORA_LOAD_DIST = 88;
    const FLORA_UNLOAD_DIST = 104;
    let spawnedThisFrame = 0;
    const MAX_FLORA_PER_FRAME = 16;

    // 1. Stream in nearby viewed flora (budgeted per frame), update chop-shake & frustum visibility
    for (const f of Object.values(state.flora)) {
      const dist = Math.hypot(f.x - camX, f.z - camZ);
      let entry = this.floraMeshes.get(f.id);

      if (!entry) {
        if (dist > FLORA_LOAD_DIST || spawnedThisFrame >= MAX_FLORA_PER_FRAME) continue;
        const fy = getTerrainHeight(f.x, f.z);
        const radius = f.kind === 'tree' ? f.height * 0.72 : f.kind === 'stone' ? Math.max(1.8, f.height * 1.45) : 1.8;
        this.floraSphere.set(this.scratchVec3.set(f.x, fy + radius * 0.5, f.z), radius);
        if (dist > 36 && !frustum.intersectsSphere(this.floraSphere)) continue;

        const group = this.createFloraMesh(f);
        group.position.set(f.x, fy, f.z);
        group.userData.floraId = f.id;
        this.scene.add(group);
        entry = { group, kind: f.kind, x: f.x, y: fy, z: f.z, radius, hp: f.hp, shakeTimer: 0 };
        this.floraMeshes.set(f.id, entry);
        spawnedThisFrame++;
      } else {
        if (dist > FLORA_UNLOAD_DIST) {
          this.scene.remove(entry.group);
          this.floraMeshes.delete(f.id);
          continue;
        }

        if (f.hp < entry.hp) {
          entry.shakeTimer = 0.24;
          entry.hp = f.hp;
        }
        if (entry.shakeTimer > 0) {
          entry.shakeTimer = Math.max(0, entry.shakeTimer - dt);
          const amp = (entry.shakeTimer / 0.24) * (entry.kind === 'tree' ? 0.065 : entry.kind === 'stone' ? 0.095 : 0.14);
          entry.group.rotation.z = Math.sin(entry.shakeTimer * 52) * amp;
          entry.group.rotation.x = Math.cos(entry.shakeTimer * 44) * amp * 0.6;
        } else {
          entry.group.rotation.z = 0;
          entry.group.rotation.x = 0;
        }

        // Active camera frustum culling so trees behind the player cost zero GPU work,
        // plus distance shadow culling so flora outside the ±58m directional shadow frustum skip the shadow pass!
        this.floraSphere.set(this.scratchVec3.set(entry.x, entry.y + entry.radius * 0.5, entry.z), entry.radius);
        const visible = frustum.intersectsSphere(this.floraSphere);
        entry.group.visible = visible;
        if (visible) {
          const wantShadow = dist <= 72;
          if (entry.group.userData.shadowsOn !== wantShadow) {
            entry.group.userData.shadowsOn = wantShadow;
            entry.group.traverse((ch) => {
              if ((ch as THREE.Mesh).isMesh) {
                (ch as THREE.Mesh).castShadow = wantShadow;
              }
            });
          }
        }
      }
    }

    // 2. Move felled/cleared flora into falling animation queue so trees topple and disappear cleanly
    for (const [id, entry] of this.floraMeshes) {
      if (!activeIds.has(id)) {
        delete entry.group.userData.floraId;
        entry.group.visible = true;
        entry.group.rotation.set(0, 0, 0);

        // Fall away from the player for dramatic timber felling
        const dx = localPlayer ? entry.x - localPlayer.x : 1;
        const dz = localPlayer ? entry.z - localPlayer.z : 0;
        const dir = new THREE.Vector3(dx, 0, dz);
        if (dir.lengthSq() < 0.001) dir.set(1, 0, 0);
        dir.normalize();
        const fallAxis = new THREE.Vector3(0, 1, 0).cross(dir).normalize();

        this.fallingFlora.push({
          group: entry.group,
          kind: entry.kind,
          fallAxis,
          timer: 0,
        });
        this.floraMeshes.delete(id);
      }
    }

    // 3. Step falling & disappearing animations
    for (let i = this.fallingFlora.length - 1; i >= 0; i--) {
      const f = this.fallingFlora[i];
      f.timer += dt;

      if (f.kind === 'tree') {
        const fallDur = 1.15;
        const settleDur = 0.25;
        const fadeDur = 0.55;
        if (f.timer < fallDur) {
          const t = f.timer / fallDur;
          const ease = t < 0.88 ? Math.pow(t / 0.88, 2.2) : 1.0 - Math.sin(((t - 0.88) / 0.12) * Math.PI) * 0.04;
          f.group.setRotationFromAxisAngle(f.fallAxis, ease * (Math.PI * 0.485));
        } else if (f.timer < fallDur + settleDur) {
          f.group.setRotationFromAxisAngle(f.fallAxis, Math.PI * 0.485);
        } else {
          const ft = Math.min(1, (f.timer - fallDur - settleDur) / fadeDur);
          const sc = Math.max(0.01, 1 - ft * ft);
          f.group.setRotationFromAxisAngle(f.fallAxis, Math.PI * 0.485);
          f.group.scale.setScalar(sc);
          f.group.position.y -= dt * 0.55;
          if (ft >= 1) {
            this.scene.remove(f.group);
            this.fallingFlora.splice(i, 1);
          }
        }
      } else if (f.kind === 'stone') {
        // Crisp rock fracture & crumble animation into the soil
        const dur = 0.42;
        const t = Math.min(1, f.timer / dur);
        const wobble = (1 - t) * 0.18;
        f.group.rotation.z = Math.sin(f.timer * 48) * wobble;
        f.group.rotation.x = Math.cos(f.timer * 42) * wobble;
        const spread = 1 + t * 0.22;
        const shrink = Math.max(0.01, 1 - t * t);
        f.group.scale.set(shrink * spread, shrink * 0.55, shrink * spread);
        f.group.position.y -= dt * 0.75;
        if (t >= 1) {
          this.scene.remove(f.group);
          this.fallingFlora.splice(i, 1);
        }
      } else {
        const dur = 0.35;
        const t = Math.min(1, f.timer / dur);
        const sc = Math.max(0.01, 1 - t * t);
        f.group.scale.set(sc * 1.1, sc * 0.7, sc * 1.1);
        f.group.position.y -= dt * 0.4;
        if (t >= 1) {
          this.scene.remove(f.group);
          this.fallingFlora.splice(i, 1);
        }
      }
    }
  }

  private createFloraMesh(f: FloraEntity): THREE.Group {
    let s = f.seed + 17;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    if (f.kind === 'tree') {
      const g = new THREE.Group();
      const biome = getBiomeAt(f.x, f.z);

      // Cached shared flora materials by biome palette (zero per-tree material leaks!)
      const matCache = this.itemMatCache;
      const getMat = (key: string, color: string, roughness = 0.85) => {
        let m = matCache.get(key);
        if (!m) {
          m = new THREE.MeshStandardMaterial({ color, roughness });
          matCache.set(key, m);
        }
        return m;
      };

      const isCrimson = biome === 'cryo_timber';
      const isPine = biome === 'basalt_ridge';
      const isBlossom = biome === 'starter_meadow' && rand() < 0.14;

      const trunkMat = isCrimson
        ? getMat('flora_bark_pale', '#787c70', 0.92)
        : getMat('flora_bark_dark', '#3b2e23', 0.92);

      const leafDark = isCrimson
        ? getMat('flora_leaf_crimson_dark', '#b5344b', 0.84)
        : isPine
          ? getMat('flora_leaf_pine_dark', '#1c382b', 0.86)
          : isBlossom
            ? getMat('flora_leaf_blossom_dark', '#c77591', 0.82)
            : getMat('flora_leaf_emerald_dark', '#254524', 0.85);
      const leafBright = isCrimson
        ? getMat('flora_leaf_crimson_bright', '#e86684', 0.82)
        : isPine
          ? getMat('flora_leaf_pine_bright', '#2c5446', 0.84)
          : isBlossom
            ? getMat('flora_leaf_blossom_bright', '#e89bb4', 0.8)
            : getMat('flora_leaf_emerald_bright', '#4c7532', 0.82);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(isCrimson ? 0.22 : 0.17, isCrimson ? 0.4 : 0.38, f.height, 7),
        trunkMat
      );
      trunk.position.y = f.height / 2;
      trunk.rotation.z = (rand() - 0.5) * 0.06;
      trunk.rotation.x = (rand() - 0.5) * 0.06;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      g.add(trunk);

      // Flared buttress / stilt roots anchoring harvestable trees organically to the mossy forest floor
      const rootCount = isCrimson ? 4 : 3;
      for (let r = 0; r < rootCount; r++) {
        const a = (r / rootCount) * Math.PI * 2 + rand() * 0.4;
        const root = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.2, isCrimson ? 3.2 : 2.2, 5),
          trunkMat
        );
        root.position.set(Math.cos(a) * (isCrimson ? 0.58 : 0.36), isCrimson ? 1.1 : 0.8, Math.sin(a) * (isCrimson ? 0.58 : 0.36));
        root.rotation.set(Math.sin(a) * 0.46, 0, -Math.cos(a) * 0.46);
        g.add(root);
      }

      if (isPine) {
        // Multi-tier conifer pine silhouette
        for (let i = 0; i < 3; i++) {
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(2.6 - i * 0.55, 3.8 - i * 0.4, 7),
            i === 2 ? leafBright : leafDark
          );
          cone.position.y = f.height * (0.56 + i * 0.22);
          cone.rotation.y = rand() * Math.PI * 2;
          cone.castShadow = true;
          g.add(cone);
        }
      } else {
        // Layered broad umbrella / crimson billowing canopy clusters
        const clusterCount = 4 + Math.floor(rand() * 2);
        for (let i = 0; i < clusterCount; i++) {
          const rad = 2.1 + rand() * 2.2;
          const mat = i >= clusterCount - 2 ? leafBright : leafDark;
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), mat);
          crown.scale.set(1.32, isCrimson ? 0.62 + rand() * 0.18 : 0.42 + rand() * 0.18, 1.24);
          crown.position.set(
            (rand() - 0.5) * 2.8,
            f.height * (0.74 + i * 0.08),
            (rand() - 0.5) * 2.8
          );
          crown.rotation.y = rand() * Math.PI * 2;
          crown.castShadow = true;
          g.add(crown);
        }
      }
      optimizeStaticGroup(g, false);
      return g;
    }

    if (f.kind === 'stone') {
      // Natural Tau Ceti IV mineable granite/limestone boulder with layered rock facets & occasional moss
      const g = new THREE.Group();
      const matCache = this.itemMatCache;
      const getStoneMat = (key: string, color: string, roughness = 0.9, metalness = 0.06) => {
        let m = matCache.get(key);
        if (!m) {
          m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
          matCache.set(key, m);
        }
        return m;
      };
      const shadeRoll = rand();
      const baseHex = shadeRoll < 0.33 ? '#6f736b' : shadeRoll < 0.66 ? '#7b7870' : '#656968';
      const subHex = shadeRoll < 0.5 ? '#5b5e57' : '#8a867c';
      const rockMat = getStoneMat(`flora_stone_${baseHex}`, baseHex, 0.9, 0.06);
      const subMat = getStoneMat(`flora_stone_${subHex}`, subHex, 0.92, 0.05);

      const main = new THREE.Mesh(new THREE.DodecahedronGeometry(f.height, 0), rockMat);
      main.scale.set(1.06 + rand() * 0.34, 0.58 + rand() * 0.24, 0.96 + rand() * 0.34);
      main.position.y = f.height * 0.3;
      main.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
      main.castShadow = true;
      main.receiveShadow = true;
      g.add(main);

      // Secondary buttress stone chunk nestled at the base so boulders feel naturally grounded
      const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(f.height * (0.48 + rand() * 0.16), 0), subMat);
      const ang = rand() * Math.PI * 2;
      sub.scale.set(1.1, 0.65, 0.95);
      sub.position.set(Math.cos(ang) * f.height * 0.62, f.height * 0.18, Math.sin(ang) * f.height * 0.62);
      sub.rotation.set(rand(), rand() * 3, rand());
      sub.castShadow = true;
      sub.receiveShadow = true;
      g.add(sub);

      // Subtle lichen / moss patch on larger boulders
      if (f.height > 0.85 && rand() > 0.35) {
        const moss = new THREE.Mesh(
          new THREE.DodecahedronGeometry(f.height * 0.45, 0),
          getStoneMat('flora_stone_moss', '#4d6636', 0.95, 0.02)
        );
        moss.scale.set(1.25, 0.22, 1.1);
        moss.position.set(0, f.height * 0.72, 0);
        moss.rotation.y = rand() * Math.PI;
        g.add(moss);
      }

      optimizeStaticGroup(g, false);
      return g;
    }

    if (f.kind === 'catalyst') {
      // Glowing Sekiguchi emerald Anomalous Catalyst crystal spire
      const g = new THREE.Group();
      const baseMat = new THREE.MeshStandardMaterial({ color: '#1b2b22', roughness: 0.85 });
      const crystalMat = new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 1.15,
        roughness: 0.18,
        metalness: 0.2,
      });
      const baseRock = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.24, 7), baseMat);
      baseRock.position.y = 0.12;
      g.add(baseRock);

      const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
      mainCrystal.scale.set(0.65, 1.85, 0.65);
      mainCrystal.position.y = 0.82;
      mainCrystal.castShadow = true;
      g.add(mainCrystal);

      for (const [ox, oz, rot] of [[-0.26, 0.18, 0.35], [0.24, -0.16, -0.32]]) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
        shard.scale.set(0.6, 1.6, 0.6);
        shard.position.set(ox, 0.48, oz);
        shard.rotation.z = rot;
        g.add(shard);
      }
      return g;
    }

    if (f.kind === 'salvage') {
      // Crashed UESC Salvage Pod with blinking Sekiguchi lime telemetry beacon
      const g = new THREE.Group();
      const podMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.45 });
      const accentMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 0.9,
      });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.78), podMat);
      hull.position.y = 0.32;
      hull.rotation.set(0.14, rand() * Math.PI, -0.18);
      hull.castShadow = true;
      g.add(hull);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 8), accentMat);
      beacon.position.set(0, 0.68, 0);
      g.add(beacon);
      return g;
    }

    if (f.kind === 'artifact' || f.kind === 'res_loop') {
      // Levitating Jjaro / Compiler Relic Artifact or Resonance Loop
      const g = new THREE.Group();
      const isLoop = f.kind === 'res_loop';
      const relicMat = new THREE.MeshStandardMaterial({
        color: isLoop ? '#f472b6' : '#c084fc',
        emissive: isLoop ? '#ec4899' : '#8b5cf6',
        emissiveIntensity: 1.5,
        roughness: 0.12,
        metalness: 0.45,
      });
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.52, 0.24, 6),
        new THREE.MeshStandardMaterial({ color: '#1a1630', roughness: 0.65 })
      );
      plinth.position.y = 0.12;
      g.add(plinth);

      if (isLoop) {
        const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 10, 20), relicMat);
        ringA.position.y = 1.0;
        g.add(ringA);
        const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 10, 18), relicMat);
        ringB.rotation.y = Math.PI / 2;
        ringB.position.y = 1.0;
        g.add(ringB);
      } else {
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), relicMat);
        orb.position.y = 1.05;
        g.add(orb);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 8, 20), relicMat);
        halo.rotation.x = Math.PI / 3;
        halo.position.y = 1.05;
        g.add(halo);
      }
      return g;
    }

    // Natural harvestable Tau Ceti woodland bush (rich olive/emerald leafy clusters + woody stems)
    const g = new THREE.Group();
    const leafA = new THREE.MeshStandardMaterial({ color: '#3f6e27', roughness: 0.8 });
    const leafB = new THREE.MeshStandardMaterial({ color: '#5c8c2e', roughness: 0.76 });
    const stemMat = new THREE.MeshStandardMaterial({ color: '#4a3828', roughness: 0.9 });

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.35 * f.height, 5), stemMat);
    stem.position.y = 0.16 * f.height;
    g.add(stem);

    const puffs = [
      [0, 0.48 * f.height, 0, 0.58 * f.height],
      [-0.36 * f.height, 0.34 * f.height, 0.24 * f.height, 0.42 * f.height],
      [0.34 * f.height, 0.36 * f.height, -0.22 * f.height, 0.44 * f.height],
      [0.16 * f.height, 0.32 * f.height, 0.36 * f.height, 0.36 * f.height],
    ];
    puffs.forEach(([x, y, z, r], idx) => {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), idx % 2 === 0 ? leafA : leafB);
      puff.scale.set(1.15, 0.78, 1.15);
      puff.position.set(x, y, z);
      puff.rotation.set(rand(), rand() * 3, rand());
      puff.castShadow = true;
      puff.receiveShadow = true;
      g.add(puff);
    });

    return g;
  }

  public raycastTile(
    raycaster: THREE.Raycaster,
    includeEntities: boolean | 'buildings',
    maxReach = 26
  ): {
    gx: number;
    gz: number;
    distance: number;
    floraId?: string;
    chunkProp?: ChunkPropHitMeta;
    ziplineId?: string;
    structureKey?: string;
    structureHit?: StructureHitInfo;
    hitX?: number;
    hitY?: number;
    hitZ?: number;
  } | null {
    const targets: THREE.Object3D[] = [];
    // Always raycast architectural structures so foundations, ramps & walls can be aimed at in ANY mode
    for (const sGroup of this.structureMeshes.values()) targets.push(sGroup);
    if (includeEntities) {
      for (const entry of this.buildingMeshes.values()) targets.push(entry.group);
      for (const zGroup of this.ziplineMeshes.values()) targets.push(zGroup);
      if (includeEntities === true) {
        for (const nodeMesh of this.nodeMeshes.values()) targets.push(nodeMesh);
        for (const floraEntry of this.floraMeshes.values()) targets.push(floraEntry.group);
        for (const instMesh of this.chunkStreamer.getNearbyHarvestableMeshes(
          raycaster.ray.origin.x,
          raycaster.ray.origin.z,
          Math.min(maxReach, 20)
        )) {
          targets.push(instMesh);
        }
      }
    }

    if (targets.length > 0) {
      const entityHits = raycaster.intersectObjects(targets, true);
      for (const hit of entityHits) {
        if (hit.distance > maxReach) break;
        // Fast path: GPU-instanced destructible chunk tree, bamboo, coral, fern, or ground boulder
        if (hit.instanceId !== undefined && hit.object.userData?.chunkPropMeta) {
          const metas = hit.object.userData.chunkPropMeta as Array<ChunkPropHitMeta | null>;
          const meta = metas[hit.instanceId];
          if (meta && hit.distance <= 15) {
            return {
              gx: Math.round(hit.point.x / TILE_SIZE),
              gz: Math.round(hit.point.z / TILE_SIZE),
              distance: hit.distance,
              chunkProp: meta,
              hitX: hit.point.x,
              hitY: hit.point.y,
              hitZ: hit.point.z,
            };
          }
          continue;
        }
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (cur.userData?.ziplineId) {
            return {
              gx: Math.round(hit.point.x / TILE_SIZE),
              gz: Math.round(hit.point.z / TILE_SIZE),
              distance: hit.distance,
              ziplineId: cur.userData.ziplineId as string,
              hitX: hit.point.x,
              hitY: hit.point.y,
              hitZ: hit.point.z,
            };
          }
          if (cur.userData?.tile) {
            const { gx, gz } = cur.userData.tile as { gx: number; gz: number };
            return {
              gx,
              gz,
              distance: hit.distance,
              hitX: hit.point.x,
              hitY: hit.point.y,
              hitZ: hit.point.z,
            };
          }
          if (cur.userData?.structureMeta) {
            const meta = cur.userData.structureMeta as {
              key: string;
              gx: number;
              gz: number;
              level: number;
              type: StructureType;
              dir: Dir;
            };
            const worldNormal = new THREE.Vector3(0, 1, 0);
            if (hit.face) {
              worldNormal
                .copy(hit.face.normal)
                .transformDirection(hit.object.matrixWorld)
                .normalize();
            }
            return {
              gx: meta.gx,
              gz: meta.gz,
              distance: hit.distance,
              structureKey: meta.key,
              structureHit: {
                ...meta,
                hitY: hit.point.y,
                normalX: worldNormal.x,
                normalY: worldNormal.y,
                normalZ: worldNormal.z,
              },
              hitX: hit.point.x,
              hitY: hit.point.y,
              hitZ: hit.point.z,
            };
          }
          if (cur.userData?.floraId) {
            // Only allow chopping trees/bushes within comfortable melee/chisel reach (15m)
            if (hit.distance <= 15) {
              return {
                gx: Math.round(hit.point.x / TILE_SIZE),
                gz: Math.round(hit.point.z / TILE_SIZE),
                distance: hit.distance,
                floraId: cur.userData.floraId as string,
                hitX: hit.point.x,
                hitY: hit.point.y,
                hitZ: hit.point.z,
              };
            }
            break;
          }
          cur = cur.parent;
        }
      }
    }

    const terrainMeshes = this.chunkStreamer.getNearbyTerrainMeshes(
      raycaster.ray.origin.x,
      raycaster.ray.origin.z,
      maxReach
    );
    if (terrainMeshes.length === 0) return null;
    const groundHits = raycaster.intersectObjects(terrainMeshes, false);
    if (groundHits.length === 0) return null;
    const gHit = groundHits[0];
    if (gHit.distance > maxReach) return null;
    return {
      gx: Math.round(gHit.point.x / TILE_SIZE),
      gz: Math.round(gHit.point.z / TILE_SIZE),
      distance: gHit.distance,
      hitX: gHit.point.x,
      hitY: gHit.point.y,
      hitZ: gHit.point.z,
    };
  }

  /**
   * Projects the Line-Zipper endpoint hologram up to `maxSpan` (75m) from `startFoot` along the player's 3D aim ray.
   * Supports valid anchor selection at elevations both ABOVE and BELOW the player:
   * - Snaps directly onto terrain, cliffs, hills, foundations/ramps/walls, factory rooftops, Marathon outposts,
   *   viaducts, landmarks, node slabs, and boulders within `maxSpan`.
   * - When aiming across terrain farther than `maxSpan` (uphill OR downhill), uses exact 3D-distance binary search
   *   to clamp cleanly onto the terrain rim within `maxSpan`.
   */
  public raycastZiplineEndpoint(
    raycaster: THREE.Raycaster,
    startFoot: THREE.Vector3,
    maxSpan = ZIPLINE_MAX_LENGTH
  ): { point: THREE.Vector3; distance: number; hitSurface: boolean } {
    const origin = raycaster.ray.origin;
    const dir = raycaster.ray.direction;

    const targets: THREE.Object3D[] = [
      ...this.chunkStreamer.getNearbyZiplineSurfaces(origin.x, origin.z, maxSpan + 42),
    ];
    for (const sGroup of this.structureMeshes.values()) targets.push(sGroup);
    for (const entry of this.buildingMeshes.values()) targets.push(entry.group);
    for (const nodeMesh of this.nodeMeshes.values()) targets.push(nodeMesh);
    for (const floraEntry of this.floraMeshes.values()) targets.push(floraEntry.group);

    const hits = raycaster.intersectObjects(targets, true);
    let closestHit: THREE.Intersection | null = null;
    for (const h of hits) {
      if (h.distance < 0.65) continue;
      if (h.object.userData?.isRaycastProxy) continue;
      closestHit = h;
      break;
    }

    // 1. Direct solid 3D surface hit within 75m (any elevation above OR below the player!)
    if (closestHit) {
      const spanDist = closestHit.point.distanceTo(startFoot);
      if (spanDist <= maxSpan) {
        return {
          point: closestHit.point.clone(),
          distance: spanDist,
          hitSurface: true,
        };
      }
    }

    // 2. Analytical terrain raymarch up to maxSpan (catches rising hillsides/cliffs ABOVE or plunging valleys BELOW player)
    const stepSize = 1.0;
    const maxRayT = maxSpan + 4.0;
    let prevT = 1.5;
    let prevClearance = origin.y + dir.y * prevT - getTerrainHeight(origin.x + dir.x * prevT, origin.z + dir.z * prevT);
    for (let t = prevT + stepSize; t <= maxRayT; t += stepSize) {
      const rx = origin.x + dir.x * t;
      const ry = origin.y + dir.y * t;
      const rz = origin.z + dir.z * t;
      const clearance = ry - getTerrainHeight(rx, rz);
      if (prevClearance >= 0 && clearance <= 0) {
        // Refine exact terrain crossing via binary search
        let lo = prevT;
        let hi = t;
        for (let iter = 0; iter < 6; iter++) {
          const mid = (lo + hi) * 0.5;
          const mx = origin.x + dir.x * mid;
          const my = origin.y + dir.y * mid;
          const mz = origin.z + dir.z * mid;
          if (my - getTerrainHeight(mx, mz) > 0) lo = mid;
          else hi = mid;
        }
        const hitX = origin.x + dir.x * hi;
        const hitZ = origin.z + dir.z * hi;
        const hitPt = new THREE.Vector3(hitX, getTerrainHeight(hitX, hitZ), hitZ);
        const d = hitPt.distanceTo(startFoot);
        if (d <= maxSpan) {
          return { point: hitPt, distance: d, hitSurface: true };
        }
        break;
      }
      prevT = t;
      prevClearance = clearance;
    }

    // Helper: exact 3D-distance binary search onto terrain along horizontal direction (ux, uz),
    // ensuring steep uphill/downhill slopes NEVER exceed maxSpan!
    const clampOntoTerrainRim = (ux: number, uz: number): { point: THREE.Vector3; distance: number } | null => {
      const targetDist = maxSpan - 0.15;
      let lo = 0.5;
      let hi = targetDist;
      const probe = new THREE.Vector3();
      // Check if even lo is valid; if terrain at hi is already <= targetDist, use hi directly
      probe.set(startFoot.x + ux * hi, getTerrainHeight(startFoot.x + ux * hi, startFoot.z + uz * hi), startFoot.z + uz * hi);
      let hiDist = probe.distanceTo(startFoot);
      if (hiDist <= maxSpan) {
        return { point: probe.clone(), distance: hiDist };
      }
      for (let iter = 0; iter < 12; iter++) {
        const mid = (lo + hi) * 0.5;
        const mx = startFoot.x + ux * mid;
        const mz = startFoot.z + uz * mid;
        probe.set(mx, getTerrainHeight(mx, mz), mz);
        if (probe.distanceTo(startFoot) > targetDist) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      const fx = startFoot.x + ux * lo;
      const fz = startFoot.z + uz * lo;
      const pt = new THREE.Vector3(fx, getTerrainHeight(fx, fz), fz);
      const d = pt.distanceTo(startFoot);
      return d <= maxSpan ? { point: pt, distance: d } : null;
    };

    // 3. Distant surface hit beyond 75m (uphill ridge, downhill valley, distant cliff): clamp cleanly to 75m terrain rim
    if (closestHit) {
      const dx = closestHit.point.x - startFoot.x;
      const dz = closestHit.point.z - startFoot.z;
      const hLen = Math.hypot(dx, dz);
      if (hLen > 0.01) {
        const clamped = clampOntoTerrainRim(dx / hLen, dz / hLen);
        if (clamped) {
          return { point: clamped.point, distance: clamped.distance, hitSurface: true };
        }
      }
    }

    // 4. Aiming gently up/level/down past horizon terrain without hitting a mesh: clamp cleanly onto 75m terrain rim
    if (dir.y <= 0.35) {
      const hLen = Math.hypot(dir.x, dir.z);
      if (hLen > 0.01) {
        const clamped = clampOntoTerrainRim(dir.x / hLen, dir.z / hLen);
        if (clamped) {
          return { point: clamped.point, distance: clamped.distance, hitSurface: true };
        }
      }
    }

    // 5. Aiming high into open sky with no solid surface within 75m: show invalid crimson marker at 75m
    const skyPt = origin.clone().addScaledVector(dir, maxSpan);
    return {
      point: skyPt,
      distance: skyPt.distanceTo(startFoot),
      hitSurface: false,
    };
  }

  private isBuildingActive(b: BuildingEntity): boolean {
    if (b.type === 'solar_panel') return true;
    if (b.type === 'drop_drill') return b.fuelBurnRemaining > 0;
    if (b.type === 'biomass_burner') return b.fuelBurnRemaining > 0;
    if (b.type === 'coal_generator') return b.fuelBurnRemaining > 0 && (b.fluidBuffers.fld_coolant ?? 0) >= 0.05;
    if (b.type === 'fuel_generator') {
      return Object.keys(LIQUID_GENERATOR_FUELS).some((fid) => (b.fluidBuffers[fid] ?? 0) >= 0.05);
    }
    if (b.type === 'fission_reactor') {
      return b.fuelBurnRemaining > 0 && (b.fluidBuffers.fld_coolant ?? 0) >= 0.2;
    }
    if (b.type === 'orbital_uplink' || b.type === 'shell_armory' || b.type === 'telemetry_lab') return true;
    if (isMinerType(b.type) || b.type === 'fluid_extractor' || b.type === 'well_pressurizer' || b.type === 'sink') {
      return b.powerStatus === 'powered';
    }
    if (isProcessorBuilding(b.type)) {
      if (b.powerStatus !== 'powered') return false;
      const recipe = b.recipeId ? RECIPES_BY_ID[b.recipeId] : null;
      if (!recipe) return false;
      return (
        recipe.inputs.every((i) =>
          ITEMS[i.item]?.form !== 'SOLID' ? (b.fluidBuffers[i.item] ?? 0) >= i.amount : (b.inputs[i.item] ?? 0) >= i.amount
        ) || b.craftProgress > 0.01
      );
    }
    return false;
  }

  /**
   * Deterministic shared-border height & vertical slope sampler for conveyor belts.
   * Depends ONLY on the shared world tile-border midpoint `(edgeX, edgeZ)` and crossing `flowDir`,
   * guaranteeing exact C0 position matching and C1 slope continuity across every adjacent belt tile
   * (straight, uphill/downhill, valley troughs, hill crests, foundations, ramps, and 90° curves!).
   */
  private sampleBeltBorder(
    state: WorldState,
    edgeX: number,
    edgeZ: number,
    flowDir: Dir
  ): { edgeY: number; slope: number } {
    const { dx: fx, dz: fz } = dirDelta(flowDir);
    const bGx = Math.round((edgeX - fx) / TILE_SIZE);
    const bGz = Math.round((edgeZ - fz) / TILE_SIZE);
    const aGx = Math.round((edgeX + fx) / TILE_SIZE);
    const aGz = Math.round((edgeZ + fz) / TILE_SIZE);

    const bSurf = getFactorySurfaceInfo(state, bGx, bGz);
    const aSurf = getFactorySurfaceInfo(state, aGx, aGz);

    const structHeightAt = (surf: ReturnType<typeof getFactorySurfaceInfo>): number | null => {
      if (surf.topLevel < 0) return null;
      if (surf.rampDir !== undefined && surf.topFloor) {
        return getRampSurfaceYAtPoint(surf.topFloor, edgeX, edgeZ);
      }
      return surf.centerY;
    };

    const bBld = getBuildingAtTile(state.buildings, bGx, bGz);
    const aBld = getBuildingAtTile(state.buildings, aGx, aGz);
    const bMachineY = bBld && !isBeltType(bBld.type) ? bSurf.centerY : null;
    const aMachineY = aBld && !isBeltType(aBld.type) ? aSurf.centerY : null;

    const hB = structHeightAt(bSurf);
    const hA = structHeightAt(aSurf);

    let edgeY: number;
    if (hB !== null && hA !== null) edgeY = Math.max(hB, hA);
    else if (hB !== null) edgeY = hB;
    else if (hA !== null) edgeY = hA;
    else if (bMachineY !== null && aMachineY !== null) edgeY = (bMachineY + aMachineY) * 0.5;
    else if (bMachineY !== null) edgeY = bMachineY;
    else if (aMachineY !== null) edgeY = aMachineY;
    else edgeY = getTerrainHeight(edgeX, edgeZ);

    let slope = 0;
    const bFlatStruct = bSurf.topLevel >= 0 && bSurf.rampDir === undefined;
    const aFlatStruct = aSurf.topLevel >= 0 && aSurf.rampDir === undefined;
    const bAlignedRamp = bSurf.rampDir !== undefined && (bSurf.rampDir === flowDir || ((bSurf.rampDir + 2) % 4) === flowDir);
    const aAlignedRamp = aSurf.rampDir !== undefined && (aSurf.rampDir === flowDir || ((aSurf.rampDir + 2) % 4) === flowDir);

    if (bMachineY !== null || aMachineY !== null || bFlatStruct || aFlatStruct) {
      // Plug dead-horizontal into machine chutes and flat foundations, curving smoothly away onto hills!
      slope = 0;
    } else if (bAlignedRamp && aAlignedRamp) {
      slope = bSurf.rampDir === flowDir ? FLOOR_HEIGHT / STRUCTURE_SIZE : -FLOOR_HEIGHT / STRUCTURE_SIZE;
    } else if (bAlignedRamp || aAlignedRamp) {
      const rDir = bAlignedRamp ? bSurf.rampDir! : aSurf.rampDir!;
      slope = rDir === flowDir ? FLOOR_HEIGHT / STRUCTURE_SIZE : -FLOOR_HEIGHT / STRUCTURE_SIZE;
    } else {
      const yPrev = getTerrainHeight(edgeX - fx * 1.0, edgeZ - fz * 1.0);
      const yNext = getTerrainHeight(edgeX + fx * 1.0, edgeZ + fz * 1.0);
      const rawSlope = (yNext - yPrev) / 2.0;
      slope = Math.abs(rawSlope) < 0.015 ? 0 : Math.max(-1.35, Math.min(1.35, rawSlope));
    }

    return { edgeY, slope };
  }

  /**
   * Computes the full C1-continuous Hermite elevation profile for any conveyor belt tile (straight OR 90° curved).
   */
  private computeBeltElevationProfile(
    state: WorldState,
    gx: number,
    gz: number,
    dir: Dir,
    entryDir: Dir,
    surf: ReturnType<typeof getFactorySurfaceInfo>
  ): BeltElevationProfile {
    const wx = gx * TILE_SIZE;
    const wz = gz * TILE_SIZE;
    const half = TILE_SIZE * 0.5;

    const e0d = dirDelta(entryDir);
    const inFlowDir = ((entryDir + 2) % 4) as Dir;
    const b0 = this.sampleBeltBorder(state, wx + e0d.dx * half, wz + e0d.dz * half, inFlowDir);

    const e1d = dirDelta(dir);
    const b1 = this.sampleBeltBorder(state, wx + e1d.dx * half, wz + e1d.dz * half, dir);

    const baseY = surf.centerY;
    const ry0 = b0.edgeY - baseY;
    const ry1 = b1.edgeY - baseY;
    const slope0 = b0.slope;
    const slope1 = b1.slope;

    const isFlat =
      Math.abs(ry0) < 0.012 &&
      Math.abs(ry1) < 0.012 &&
      Math.abs(slope0) < 0.015 &&
      Math.abs(slope1) < 0.015;

    if (isFlat) return FLAT_BELT_PROFILE;

    const sig = `${Math.round(ry0 * 100)},${Math.round(ry1 * 100)},${Math.round(slope0 * 100)},${Math.round(slope1 * 100)}`;
    return { ry0, ry1, slope0, slope1, sig, isFlat: false };
  }

  /**
   * Evaluates the exact local position, vertical Hermite elevation, horizontal right vector,
   * and 3D perpendicular up vector along a straight or 90° curved belt at `t ∈ [0, 1]`.
   */
  private evalBeltRibbonFrame(
    curve: BeltCurveKind,
    profile: BeltElevationProfile,
    t: number
  ): {
    x: number;
    z: number;
    relY: number;
    tx: number;
    tz: number;
    rx: number;
    rz: number;
    ux: number;
    uy: number;
    uz: number;
  } {
    let x: number;
    let z: number;
    let tx: number;
    let tz: number;
    let rx: number;
    let rz: number;
    let arcLen: number;

    if (curve === 'left') {
      const a = (Math.PI / 2) * (1 - t);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      x = -1 + ca;
      z = -1 + sa;
      tx = sa;
      tz = -ca;
      rx = ca;
      rz = sa;
      arcLen = Math.PI / 2;
    } else if (curve === 'right') {
      const a = (Math.PI / 2) * (1 + t);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      x = 1 + ca;
      z = -1 + sa;
      tx = -sa;
      tz = ca;
      rx = -ca;
      rz = -sa;
      arcLen = Math.PI / 2;
    } else {
      x = 0;
      z = 1 - 2 * t;
      tx = 0;
      tz = -1;
      rx = 1;
      rz = 0;
      arcLen = TILE_SIZE;
    }

    const t2 = t * t;
    const t3 = t2 * t;
    const m0 = profile.slope0 * arcLen;
    const m1 = profile.slope1 * arcLen;

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const relY = h00 * profile.ry0 + h10 * m0 + h01 * profile.ry1 + h11 * m1;

    const dh00 = 6 * t2 - 6 * t;
    const dh10 = 3 * t2 - 4 * t + 1;
    const dh01 = -6 * t2 + 6 * t;
    const dh11 = 3 * t2 - 2 * t;
    const dyDs = (dh00 * profile.ry0 + dh10 * m0 + dh01 * profile.ry1 + dh11 * m1) / arcLen;

    const invLen = 1 / Math.sqrt(1 + dyDs * dyDs);
    const ux = -tx * dyDs * invLen;
    const uy = invLen;
    const uz = -tz * dyDs * invLen;

    return { x, z, relY, tx, tz, rx, rz, ux, uy, uz };
  }

  private syncGhost(state: WorldState, ghost: GhostPreview | null): void {
    if (!ghost) {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      this.buildGridOverlay.visible = false;
      return;
    }
    const ghostSurf = getFactorySurfaceInfo(state, ghost.gx, ghost.gz);
    const ghostEntryDir = ((ghost.dir + 2) % 4) as Dir;
    const desiredGhostProfile = isBeltType(ghost.buildingType)
      ? this.computeBeltElevationProfile(state, ghost.gx, ghost.gz, ghost.dir, ghostEntryDir, ghostSurf)
      : FLAT_BELT_PROFILE;
    if (
      this.ghostType !== ghost.buildingType ||
      !this.ghostGroup ||
      (isBeltType(ghost.buildingType) && this.ghostBeltSig !== desiredGhostProfile.sig)
    ) {
      if (this.ghostGroup) this.scene.remove(this.ghostGroup);
      const created = this.createBuildingMesh(ghost.buildingType, 'straight', desiredGhostProfile);
      this.ghostGroup = created.group;
      this.ghostGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          m.material = new THREE.MeshStandardMaterial({
            color: MARATHON_PALETTE.bioTeal,
            transparent: true,
            opacity: 0.48,
            emissive: MARATHON_PALETTE.bioTeal,
            emissiveIntensity: 0.55,
          });
        }
      });
      this.ghostType = ghost.buildingType;
      this.ghostBeltSig = desiredGhostProfile.sig;
      this.scene.add(this.ghostGroup);
    }

    const wx = ghost.gx * TILE_SIZE;
    const wz = ghost.gz * TILE_SIZE;
    const gy = ghostSurf.centerY;
    const center = getBuildingCenterWorld(ghost.buildingType, ghost.gx, ghost.gz, ghost.dir);
    const fp = BUILDING_FOOTPRINTS[ghost.buildingType] ?? { width: 1, depth: 1 };

    this.ghostGroup.visible = true;
    this.ghostGroup.position.set(wx, gy + 0.03, wz);
    this.ghostGroup.rotation.y = -ghost.dir * (Math.PI / 2);

    // Show subtle local holographic snap grid centered beneath the full building footprint
    this.buildGridOverlay.visible = true;
    const gridScale = Math.max(1, Math.max(fp.width, fp.depth) * 0.48);
    this.buildGridOverlay.scale.set(gridScale, gridScale, 1);
    this.buildGridOverlay.position.set(center.cx, gy + 0.055, center.cz);

    const tint = ghost.valid ? MARATHON_PALETTE.bioTeal : MARATHON_PALETTE.crimson;
    this.ghostGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const mat = m.material as THREE.MeshStandardMaterial;
        const portKind = m.userData?.portKind as BeltPortKind | undefined;
        if (ghost.valid && portKind === 'in') {
          mat.color.set(BELT_PORT_COLORS.in);
          mat.emissive.set(BELT_PORT_COLORS.inEmissive);
          mat.opacity = 0.86;
          mat.emissiveIntensity = 0.95;
        } else if (ghost.valid && portKind === 'out') {
          mat.color.set(BELT_PORT_COLORS.out);
          mat.emissive.set(BELT_PORT_COLORS.outEmissive);
          mat.opacity = 0.88;
          mat.emissiveIntensity = 1.0;
        } else {
          mat.color.set(tint);
          mat.emissive.set(tint);
          mat.opacity = 0.48;
          mat.emissiveIntensity = 0.55;
        }
      }
    });
  }

  private syncStructureGhost(state: WorldState, ghost: StructureGhostPreview | null): void {
    if (!ghost) {
      if (this.structureGhostGroup) this.structureGhostGroup.visible = false;
      return;
    }
    let mirrorRampWall = false;
    if (ghost.structureType === 'ramp_wall') {
      const floorOnTile = state.structures[`${ghost.gx},${ghost.gz},${ghost.level},floor`];
      if (floorOnTile && floorOnTile.type === 'ramp' && ((floorOnTile.dir + 1) % 4) === ghost.dir) {
        mirrorRampWall = true;
      }
    }
    if (
      this.structureGhostType !== ghost.structureType ||
      !this.structureGhostGroup ||
      Boolean(this.structureGhostGroup.userData.mirrorRampWall) !== mirrorRampWall
    ) {
      if (this.structureGhostGroup) this.scene.remove(this.structureGhostGroup);
      this.structureGhostGroup = this.createStructureMesh(ghost.structureType, mirrorRampWall);
      this.structureGhostGroup.userData.mirrorRampWall = mirrorRampWall;
      this.structureGhostGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          m.material = new THREE.MeshStandardMaterial({
            color: MARATHON_PALETTE.bioTeal,
            transparent: true,
            opacity: 0.5,
            emissive: MARATHON_PALETTE.bioTeal,
            emissiveIntensity: 0.6,
          });
        }
      });
      this.structureGhostType = ghost.structureType;
      this.scene.add(this.structureGhostGroup);
    }

    const { cx: wx, cz: wz } = getStructureWorldCenter(ghost.gx, ghost.gz);
    const baseY = ghost.level * FLOOR_HEIGHT;
    this.structureGhostGroup.visible = true;
    this.structureGhostGroup.position.set(wx, baseY + 0.015, wz);
    this.structureGhostGroup.rotation.y = -ghost.dir * (Math.PI / 2);

    this.buildGridOverlay.visible = true;
    this.buildGridOverlay.scale.set(STRUCTURE_SPAN_TILES, STRUCTURE_SPAN_TILES, 1);
    this.buildGridOverlay.position.set(wx, baseY + 0.04, wz);

    const tint = ghost.valid ? MARATHON_PALETTE.bioTeal : MARATHON_PALETTE.crimson;
    this.structureGhostGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.color.set(tint);
        mat.emissive.set(tint);
        mat.opacity = 0.5;
        mat.emissiveIntensity = 0.6;
      }
    });
  }

  /**
   * Renders the full multi-segment Satisfactory-style click-to-drag holographic belt run preview
   * (straight + smooth 90° curved belts + automatic 26.6° Ramp incline snapping, plus anchor rings).
   */
  private syncBeltRunPreview(state: WorldState, preview: BeltRunPreview | null): void {
    if (!preview || preview.segments.length === 0) {
      if (this.beltRunPreviewGroup) {
        this.beltRunPreviewGroup.visible = false;
      }
      this.lastBeltRunPreviewSig = '';
      return;
    }

    const sig = `${preview.valid ? 1 : 0}|${preview.startGx},${preview.startGz}|${preview.segments
      .map((s) => {
        const surf = getFactorySurfaceInfo(state, s.gx, s.gz);
        const prof = this.computeBeltElevationProfile(state, s.gx, s.gz, s.dir, s.entryDir, surf);
        return `${s.gx},${s.gz},${s.dir},${s.entryDir},${surf.topLevel},${surf.rampDir ?? -1},${prof.sig}`;
      })
      .join(';')}`;

    if (sig !== this.lastBeltRunPreviewSig || !this.beltRunPreviewGroup) {
      this.lastBeltRunPreviewSig = sig;
      if (this.beltRunPreviewGroup) {
        this.scene.remove(this.beltRunPreviewGroup);
      }

      const root = new THREE.Group();
      const beltType: BeltBuildingType = preview.beltType ?? 'belt';
      const tint = preview.valid ? MARATHON_PALETTE.bioTeal : MARATHON_PALETTE.crimson;
      const holoMat = new THREE.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.54,
        roughness: 0.3,
      });
      const holoDeckMat = new THREE.MeshStandardMaterial({
        map: this.beltSurfaceTexByTier[beltType],
        color: tint,
        emissive: tint,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.72,
        roughness: 0.35,
      });

      for (const seg of preview.segments) {
        const curve = getBeltCurveKind(seg.dir, seg.entryDir);
        const surf = getFactorySurfaceInfo(state, seg.gx, seg.gz);
        const segProfile = this.computeBeltElevationProfile(state, seg.gx, seg.gz, seg.dir, seg.entryDir, surf);
        const created = this.createBuildingMesh(beltType, curve, segProfile);
        const wx = seg.gx * TILE_SIZE;
        const wz = seg.gz * TILE_SIZE;
        const gy = surf.centerY;
        created.group.position.set(wx, gy + 0.03, wz);
        created.group.rotation.y = -seg.dir * (Math.PI / 2);
        created.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.castShadow = false;
            m.receiveShadow = false;
            m.material = m.userData?.isBeltDeck ? holoDeckMat : holoMat;
          }
        });
        root.add(created.group);
      }

      // Glowing start-anchor ring & end-anchor ring so the drag endpoints pop crisply
      const makeAnchorRing = (gx: number, gz: number, colorHex: string) => {
        const ax = gx * TILE_SIZE;
        const az = gz * TILE_SIZE;
        const ay = getFactorySurfaceInfo(state, gx, gz).centerY;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.84, 0.06, 8, 24),
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(ax, ay + 0.14, az);
        root.add(ring);
      };
      const firstSeg = preview.segments[0];
      const lastSeg = preview.segments[preview.segments.length - 1];
      makeAnchorRing(firstSeg.gx, firstSeg.gz, preview.valid ? BELT_PORT_COLORS.out : MARATHON_PALETTE.crimson);
      if (preview.segments.length > 1) {
        makeAnchorRing(lastSeg.gx, lastSeg.gz, preview.valid ? BELT_PORT_COLORS.in : MARATHON_PALETTE.crimson);
      }

      this.beltRunPreviewGroup = root;
      this.scene.add(root);
    }

    this.beltRunPreviewGroup.visible = true;
    const endSeg = preview.segments[preview.segments.length - 1];
    const ex = endSeg.gx * TILE_SIZE;
    const ez = endSeg.gz * TILE_SIZE;
    this.buildGridOverlay.visible = true;
    this.buildGridOverlay.scale.set(1, 1, 1);
    this.buildGridOverlay.position.set(ex, getFactorySurfaceInfo(state, endSeg.gx, endSeg.gz).centerY + 0.055, ez);
  }

  /**
   * Computes a symmetric shared border elevation (`edgeY`) and outward vertical slope (`slope = dy/ds`)
   * at the world boundary `(edgeX, edgeZ)` between two adjacent tiles along `outDir`.
   * Because both adjacent tiles sample the identical `(edgeX, edgeZ)` with opposite `outDir`,
   * they receive identical `edgeY` (C0 continuity) and exact opposite `slope` (C1 tangent continuity)
   * across hills, ramps, foundations, and machine pipe ports!
   */
  private samplePipeBorder(
    state: WorldState,
    edgeX: number,
    edgeZ: number,
    outDir: Dir
  ): { edgeY: number; slope: number } {
    const { dx: fx, dz: fz } = dirDelta(outDir);
    const oppDir = ((outDir + 2) % 4) as Dir;
    const bGx = Math.round((edgeX - fx) / TILE_SIZE);
    const bGz = Math.round((edgeZ - fz) / TILE_SIZE);
    const aGx = Math.round((edgeX + fx) / TILE_SIZE);
    const aGz = Math.round((edgeZ + fz) / TILE_SIZE);

    const bSurf = getFactorySurfaceInfo(state, bGx, bGz);
    const aSurf = getFactorySurfaceInfo(state, aGx, aGz);

    const structHeightAt = (surf: ReturnType<typeof getFactorySurfaceInfo>): number | null => {
      if (surf.topLevel < 0) return null;
      if (surf.rampDir !== undefined && surf.topFloor) {
        return getRampSurfaceYAtPoint(surf.topFloor, edgeX, edgeZ);
      }
      return surf.centerY;
    };

    const bBld = getBuildingAtTile(state.buildings, bGx, bGz);
    const aBld = getBuildingAtTile(state.buildings, aGx, aGz);
    const bMachineY =
      bBld && bBld.type !== 'pipe' && getBuildingPipePortAtTile(bBld, bGx, bGz, outDir) !== null
        ? getFactorySurfaceInfo(state, bBld.gx, bBld.gz).centerY
        : null;
    const aMachineY =
      aBld && aBld.type !== 'pipe' && getBuildingPipePortAtTile(aBld, aGx, aGz, oppDir) !== null
        ? getFactorySurfaceInfo(state, aBld.gx, aBld.gz).centerY
        : null;

    const hB = structHeightAt(bSurf);
    const hA = structHeightAt(aSurf);

    let edgeY: number;
    if (bMachineY !== null && aMachineY !== null) edgeY = (bMachineY + aMachineY) * 0.5;
    else if (bMachineY !== null) edgeY = bMachineY;
    else if (aMachineY !== null) edgeY = aMachineY;
    else if (hB !== null && hA !== null) edgeY = Math.max(hB, hA);
    else if (hB !== null) edgeY = hB;
    else if (hA !== null) edgeY = hA;
    else edgeY = getTerrainHeight(edgeX, edgeZ);

    let slope = 0;
    const bFlatStruct = bSurf.topLevel >= 0 && bSurf.rampDir === undefined;
    const aFlatStruct = aSurf.topLevel >= 0 && aSurf.rampDir === undefined;
    const bAlignedRamp =
      bSurf.rampDir !== undefined && (bSurf.rampDir === outDir || ((bSurf.rampDir + 2) % 4) === outDir);
    const aAlignedRamp =
      aSurf.rampDir !== undefined && (aSurf.rampDir === outDir || ((aSurf.rampDir + 2) % 4) === outDir);
    const rampSlopeMag = FLOOR_HEIGHT / STRUCTURE_SIZE;

    if (bMachineY !== null || aMachineY !== null || bFlatStruct || aFlatStruct) {
      // Dock dead-horizontal into machine pipe flanges and flat foundations, curving smoothly away onto hills!
      slope = 0;
    } else if (bAlignedRamp && aAlignedRamp) {
      const sB = bSurf.rampDir === outDir ? rampSlopeMag : -rampSlopeMag;
      const sA = aSurf.rampDir === outDir ? rampSlopeMag : -rampSlopeMag;
      slope = (sB + sA) * 0.5;
    } else if (bAlignedRamp || aAlignedRamp) {
      const rDir = bAlignedRamp ? bSurf.rampDir! : aSurf.rampDir!;
      slope = rDir === outDir ? rampSlopeMag : -rampSlopeMag;
    } else {
      const yPrev = getTerrainHeight(edgeX - fx * 1.0, edgeZ - fz * 1.0);
      const yNext = getTerrainHeight(edgeX + fx * 1.0, edgeZ + fz * 1.0);
      const rawSlope = (yNext - yPrev) / 2.0;
      slope = Math.abs(rawSlope) < 0.015 ? 0 : Math.max(-1.35, Math.min(1.35, rawSlope));
    }

    return { edgeY, slope };
  }

  /**
   * Computes the full C1-continuous 4-border Hermite elevation profile for any Fluid Pipe tile
   * (straight, 90° curved elbow, end-cap, T-junction, or 4-way cross).
   */
  private computePipeElevationProfile(
    state: WorldState,
    gx: number,
    gz: number,
    mask: number,
    fallbackDir: Dir,
    surf: ReturnType<typeof getFactorySurfaceInfo>
  ): PipeElevationProfile {
    const wx = gx * TILE_SIZE;
    const wz = gz * TILE_SIZE;
    const half = TILE_SIZE * 0.5;
    const baseY = surf.centerY;

    // Effective active borders for elevation sampling (isolated pipes follow fallbackDir axis)
    let activeMask = mask;
    if (activeMask === 0) {
      activeMask = fallbackDir === 0 || fallbackDir === 2 ? 5 : 10;
    }

    const ry: [number, number, number, number] = [0, 0, 0, 0];
    const slopeOut: [number, number, number, number] = [0, 0, 0, 0];
    let isFlat = true;

    for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
      if ((activeMask & (1 << d)) === 0) continue;
      const { dx, dz } = dirDelta(d);
      const sample = this.samplePipeBorder(state, wx + dx * half, wz + dz * half, d);
      const dRy = sample.edgeY - baseY;
      ry[d] = dRy;
      slopeOut[d] = sample.slope;
      if (Math.abs(dRy) >= 0.012 || Math.abs(sample.slope) >= 0.015) {
        isFlat = false;
      }
    }

    // For 90° elbows, sample exact local ground offset underneath the elbow midpoint support bracket
    let supportGroundRelY = 0;
    if (mask === 3 || mask === 6 || mask === 12 || mask === 9) {
      const pair: [Dir, Dir] =
        mask === 3 ? [0, 1] : mask === 6 ? [1, 2] : mask === 12 ? [2, 3] : [3, 0];
      const u0 = dirDelta(pair[0]);
      const u1 = dirDelta(pair[1]);
      const midX = (u0.dx + u1.dx) * (1 - Math.SQRT1_2);
      const midZ = (u0.dz + u1.dz) * (1 - Math.SQRT1_2);
      if (surf.topLevel >= 0) {
        supportGroundRelY =
          surf.rampDir !== undefined && surf.topFloor
            ? getRampSurfaceYAtPoint(surf.topFloor, wx + midX, wz + midZ) - baseY
            : 0;
      } else {
        supportGroundRelY = getTerrainHeight(wx + midX, wz + midZ) - baseY;
      }
      if (Math.abs(supportGroundRelY) >= 0.012) isFlat = false;
    }

    if (isFlat) return FLAT_PIPE_PROFILE;

    const parts: string[] = [];
    for (let d = 0; d < 4; d++) {
      if ((activeMask & (1 << d)) === 0) continue;
      parts.push(`${d}:${Math.round(ry[d] * 100)},${Math.round(slopeOut[d] * 100)}`);
    }
    if (Math.abs(supportGroundRelY) >= 0.012) {
      parts.push(`g:${Math.round(supportGroundRelY * 100)}`);
    }
    return {
      ry,
      slopeOut,
      supportGroundRelY,
      sig: parts.join(';'),
      isFlat: false,
    };
  }

  /**
   * Computes a 4-bit cardinal connection mask (N=1, E=2, S=4, W=8) for a Fluid Pipe tile,
   * connecting to neighboring pipes, preview pipe tiles, and machine circular pipe ports.
   */
  private computePipeMask(
    state: WorldState,
    gx: number,
    gz: number,
    extraPipeKeys?: Set<string>
  ): number {
    let mask = 0;
    const checks: Array<{ dir: Dir; bit: number }> = [
      { dir: 0, bit: 1 }, // N (-Z)
      { dir: 1, bit: 2 }, // E (+X)
      { dir: 2, bit: 4 }, // S (+Z)
      { dir: 3, bit: 8 }, // W (-X)
    ];
    for (const { dir, bit } of checks) {
      const { dx, dz } = dirDelta(dir);
      const ngx = gx + dx;
      const ngz = gz + dz;
      const nKey = tileKey(ngx, ngz);
      if (extraPipeKeys?.has(nKey)) {
        mask |= bit;
        continue;
      }
      const nb = getBuildingAtTile(state.buildings, ngx, ngz);
      if (!nb) continue;
      if (nb.type === 'pipe') {
        mask |= bit;
      } else {
        const facingMe = ((dir + 2) % 4) as Dir;
        if (getBuildingPipePortAtTile(nb, ngx, ngz, facingMe) !== null) {
          mask |= bit;
        }
      }
    }
    return mask;
  }

  /**
   * Determines the visual cadence along straight Fluid Pipe runs so long pipelines look sleek and
   * uncluttered instead of spamming collars & legs on every 2m tile:
   * - Every 8 tiles (16m) along the travel axis:
   *   - `phase === 0`: `'gauge'` (glowing liquid sight-glass window + bolted couplings + A-frame support)
   *   - `phase === 4`: `'junction'` (matte-carbon `P-04` junction sleeve + bolted couplings + A-frame support)
   *   - `phase === 1,2,3,5,6,7`: `'plain'` (clean uninterrupted copper-orange 3D spline pipe — 6m clear span!)
   * - Standalone 1-tile straight bridges & isolated pipes always show `'gauge'` so fluid color is clearly visible.
   */
  private getPipeStraightStyle(
    mask: number,
    gx: number,
    gz: number,
    state: WorldState,
    extraPipeKeys?: Set<string>
  ): PipeStraightStyle {
    // 90-degree smooth elbows stay sleek solid curved copper-orange tubes
    if (mask === 3 || mask === 6 || mask === 12 || mask === 9) return 'plain';
    // Straight N-S (5) or E-W (10): spaced 8-tile (16m) cycle with 6m clean spans between hardware nodes
    if (mask === 5 || mask === 10) {
      const dA: Dir = mask === 5 ? 0 : 1;
      const dB: Dir = mask === 5 ? 2 : 3;
      const hasPipeNeighbor = (d: Dir) => {
        const { dx, dz } = dirDelta(d);
        const k = tileKey(gx + dx, gz + dz);
        return Boolean(extraPipeKeys?.has(k) || state.buildings[k]?.type === 'pipe');
      };
      if (!hasPipeNeighbor(dA) && !hasPipeNeighbor(dB)) return 'gauge';

      const axisCoord = mask === 5 ? gz : gx;
      const phase = ((axisCoord % 8) + 8) % 8;
      if (phase === 0) return 'gauge';
      if (phase === 4) return 'junction';
      return 'plain';
    }
    // Isolated (0), End-cap (1,2,4,8), or Manifold Junction (3+ connections)
    return 'gauge';
  }

  /**
   * Builds a Marathon Graphic Realism modular Fluid Pipe (P-04) tile (world-oriented by 4-bit `mask`)
   * using C1-continuous 3D cubic-Hermite `TubeGeometry` splines (`PipeElevationProfile`) so pipelines
   * flow together as one unbroken continuous unit across hills, slopes, ramps, turns, and machine ports:
   * - Thick glossy industrial copper-orange / matte-carbon clad tubes aligned to `y = 0.72m` (flush with machine ports),
   * - Spaced chalk-white pressure-collar couplings with acid-lime flow bands & bolted flanges,
   * - Periodic glowing fluid-color sight-glass window tubes with tangent-aligned pulsing flow indicator rings,
   * - Sleek 3D swept 90° elbows, armored T-junction / 4-way manifolds, and height-adaptive A-frame support brackets.
   */
  private createConnectedPipeMesh(
    mask: number,
    fallbackDir: Dir,
    straightStyle: PipeStraightStyle,
    previewFluidColor?: string,
    profile: PipeElevationProfile = FLAT_PIPE_PROFILE
  ): { group: THREE.Group; led?: THREE.Mesh; flowRings: THREE.Mesh[] } {
    const group = new THREE.Group();
    const pipeY = 0.8;
    const pipeR = 0.42;

    // Glossy copper-orange pressure tube + matte-carbon armor cladding + bubbly chalk-white couplings (Page 26)
    const pipeMat = new THREE.MeshStandardMaterial({ color: '#d96226', roughness: 0.2, metalness: 0.58 });
    const carbonCladMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.44, metalness: 0.42 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.46, metalness: 0.62 });
    const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.18, metalness: 0.08 });
    const acidLimeMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      emissive: MARATHON_PALETTE.acidLime,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.1,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cfd8e3', roughness: 0.24, metalness: 0.82 });
    const glassColor = previewFluidColor ?? '#1e293b';
    const glassMat = new THREE.MeshStandardMaterial({
      color: glassColor,
      emissive: glassColor,
      emissiveIntensity: previewFluidColor ? 0.95 : 0.18,
      roughness: 0.12,
      metalness: 0.1,
    });

    const pipeCladTex = createMarathonBannerTexture({
      bg: MARATHON_PALETTE.carbon,
      fg: MARATHON_PALETTE.chalkWhite,
      accent: '#d96226',
      code: 'P-04',
      subcode: 'NUCALORIC // PIPE',
      leftPlus: true,
      hazardRight: true,
      width: 512,
      height: 160,
    });
    const pipeCladStencilMat = new THREE.MeshStandardMaterial({
      map: pipeCladTex,
      roughness: 0.34,
      metalness: 0.28,
    });

    let led: THREE.Mesh | undefined;
    const flowRings: THREE.Mesh[] = [];

    // Height-adaptive matte-carbon twin-pillar A-frame pipe support bracket seated cleanly on any terrain or slope
    const addSupportBracket = (
      sx = 0,
      sz = 0,
      rotY = 0,
      pipeCenterY = pipeY,
      groundRelY = 0
    ) => {
      const saddleY = pipeCenterY - pipeR + 0.04;
      const spanH = saddleY - groundRelY;
      if (spanH < 0.08) return;

      const brk = new THREE.Group();
      brk.position.set(sx, 0, sz);
      brk.rotation.y = rotY;

      // Wide bolted matte-carbon base footpad (slightly recessed into slopes so corners never float)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, 0.38), darkSteelMat);
      foot.position.y = groundRelY + 0.015;
      foot.castShadow = true;
      foot.receiveShadow = true;
      brk.add(foot);

      // Twin angled matte-carbon A-frame support pillars spanning cleanly from footpad to cradle saddle
      const legBottomY = groundRelY + 0.05;
      const legTopY = saddleY - 0.02;
      const legH = Math.max(0.12, legTopY - legBottomY);
      const legMidY = legBottomY + legH * 0.5;
      const legTilt = Math.min(0.22, 0.09 / Math.max(0.32, legH));

      for (const lx of [-0.35, 0.35]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, legH + 0.04, 0.28), carbonCladMat);
        leg.position.set(lx, legMidY, 0);
        leg.rotation.z = lx < 0 ? -legTilt : legTilt;
        leg.castShadow = true;
        brk.add(leg);
      }

      // Cross tie bar + brushed-steel pipe cradle saddle
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.2), darkSteelMat);
      tie.position.y = legBottomY + legH * 0.44;
      brk.add(tie);

      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.13, 0.3), chromeMat);
      saddle.position.y = saddleY;
      saddle.castShadow = true;
      brk.add(saddle);

      group.add(brk);
    };

    // Chunky bubbly rounded chalk-white pressure-collar coupling oriented flush along any 3D pipe tangent
    const addPressureCouplingAt = (
      pos: THREE.Vector3,
      tangent: THREE.Vector3,
      limeDir: -1 | 1 = 1
    ) => {
      const cGrp = new THREE.Group();
      cGrp.position.copy(pos);
      orientObjectAlongPipeTangent(cGrp, tangent);

      // Inflated bubbly chalk-white collar body (cylinder + dual rounded torus bevel shoulders)
      const whiteCore = new THREE.Mesh(new THREE.CylinderGeometry(pipeR + 0.12, pipeR + 0.12, 0.19, 20), glossyWhiteMat);
      whiteCore.rotation.x = Math.PI / 2;
      whiteCore.castShadow = true;
      cGrp.add(whiteCore);
      for (const ez of [-0.088, 0.088]) {
        const bevel = new THREE.Mesh(new THREE.TorusGeometry(pipeR + 0.09, 0.042, 8, 20), glossyWhiteMat);
        bevel.position.z = ez;
        cGrp.add(bevel);
      }

      // Matte-carbon flange collar + crisp acid-lime pressure indicator ring right beside the white coupling
      const darkNeck = new THREE.Mesh(new THREE.CylinderGeometry(pipeR + 0.078, pipeR + 0.078, 0.11, 18), darkSteelMat);
      darkNeck.rotation.x = Math.PI / 2;
      darkNeck.position.z = limeDir * 0.135;
      cGrp.add(darkNeck);

      const limeBand = new THREE.Mesh(new THREE.CylinderGeometry(pipeR + 0.09, pipeR + 0.09, 0.055, 18), acidLimeMat);
      limeBand.rotation.x = Math.PI / 2;
      limeBand.position.z = limeDir * 0.16;
      cGrp.add(limeBand);

      // 8 radial industrial flange bolts around the chalk-white coupling face
      for (let bi = 0; bi < 8; bi++) {
        const a = (bi / 8) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.26, 6), chromeMat);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(Math.cos(a) * (pipeR + 0.088), Math.sin(a) * (pipeR + 0.088), 0);
        cGrp.add(bolt);
      }

      group.add(cGrp);
    };

    const addTubeSegment = (
      curve: PipeSplineCurve,
      tMin: number,
      tMax: number,
      radius: number,
      tubularSegments: number,
      radialSegments: number,
      mat: THREE.Material,
      castShadow = true
    ): THREE.Mesh => {
      const sub = curve.subCurve(tMin, tMax);
      const geo = new THREE.TubeGeometry(sub, tubularSegments, radius, radialSegments, false);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    // Case 1: Smooth 90-degree 3D swept quarter-circle elbow (N|E=3, E|S=6, S|W=12, W|N=9)
    // Seamlessly climbs hills, slopes, ramps, and foundation steps while maintaining C1 tangent continuity!
    if (mask === 3 || mask === 6 || mask === 12 || mask === 9) {
      const pair: [Dir, Dir] =
        mask === 3 ? [0, 1] : mask === 6 ? [1, 2] : mask === 12 ? [2, 3] : [3, 0];
      const [d0, d1] = pair;
      const u0 = dirDelta(d0);
      const u1 = dirDelta(d1);
      const arcLen = Math.PI * 0.5;

      const elbowCurve = new PipeSplineCurve({
        kind: 'elbow',
        x0: u0.dx,
        z0: u0.dz,
        x1: u1.dx,
        z1: u1.dz,
        y0: pipeY + profile.ry[d0],
        y1: pipeY + profile.ry[d1],
        m0: -profile.slopeOut[d0] * arcLen,
        m1: profile.slopeOut[d1] * arcLen,
      });

      // Continuous 3D curved pipe tube extended slightly past both tile borders for watertight seams
      addTubeSegment(elbowCurve, -0.02, 1.02, pipeR, 22, 20, pipeMat);

      // Height-adaptive support bracket seated under the exact elbow midpoint (clean sleek bend without double collars)
      const midPos = elbowCurve.evalPosAtT(0.5);
      const midTan = elbowCurve.evalTangentAtT(0.5);
      addSupportBracket(midPos.x, midPos.z, Math.atan2(midTan.x, midTan.z), midPos.y, profile.supportGroundRelY);
      return { group, led, flowRings };
    }

    // Case 2: Straight N-S (5), Straight E-W (10), or Isolated (0 -> follows fallbackDir)
    const isStraightZ = mask === 5 || (mask === 0 && (fallbackDir === 0 || fallbackDir === 2));
    const isStraightX = mask === 10 || (mask === 0 && (fallbackDir === 1 || fallbackDir === 3));
    if (isStraightZ || isStraightX) {
      const d0: Dir = isStraightZ ? 0 : 3; // N (-Z) or W (-X)
      const d1: Dir = isStraightZ ? 2 : 1; // S (+Z) or E (+X)
      const u0 = dirDelta(d0);
      const u1 = dirDelta(d1);

      const straightCurve = new PipeSplineCurve({
        kind: 'linear',
        x0: u0.dx,
        z0: u0.dz,
        x1: u1.dx,
        z1: u1.dz,
        y0: pipeY + profile.ry[d0],
        y1: pipeY + profile.ry[d1],
        m0: -profile.slopeOut[d0] * TILE_SIZE,
        m1: profile.slopeOut[d1] * TILE_SIZE,
      });

      const tubeSegs = profile.isFlat ? 6 : 18;
      if (straightStyle === 'gauge') {
        // Two continuous copper-orange barrels meeting a smoothly curved central glowing sight-glass tube
        addTubeSegment(straightCurve, -0.018, 0.34, pipeR, Math.max(4, Math.round(tubeSegs * 0.4)), 20, pipeMat);
        addTubeSegment(straightCurve, 0.66, 1.018, pipeR, Math.max(4, Math.round(tubeSegs * 0.4)), 20, pipeMat);

        const win = addTubeSegment(straightCurve, 0.31, 0.69, pipeR + 0.018, 10, 20, glassMat, false);
        win.userData.isFluidWindow = true;
        led = win;

        // Bubbly chalk-white pressure-collar couplings framing both ends of the sight glass
        addPressureCouplingAt(straightCurve.evalPosAtT(0.26), straightCurve.evalTangentAtT(0.26), 1);
        addPressureCouplingAt(straightCurve.evalPosAtT(0.74), straightCurve.evalTangentAtT(0.74), -1);

        // 3 tangent-aligned pulsing flow-indicator rings encircling the glass window
        const ringTs = [0.395, 0.5, 0.605];
        ringTs.forEach((rt, idx) => {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(pipeR + 0.052, idx === 1 ? 0.042 : 0.032, 8, 20),
            idx === 1 ? acidLimeMat : chromeMat
          );
          ring.position.copy(straightCurve.evalPosAtT(rt));
          orientObjectAlongPipeTangent(ring, straightCurve.evalTangentAtT(rt));
          group.add(ring);
          flowRings.push(ring);
        });
      } else if (straightStyle === 'junction') {
        // Periodic matte-carbon "P-04" junction collar + chalk-white pressure couplings
        addTubeSegment(straightCurve, -0.018, 1.018, pipeR, tubeSegs, 18, pipeMat);
        addTubeSegment(straightCurve, 0.265, 0.735, pipeR + 0.055, Math.max(6, Math.round(tubeSegs * 0.6)), 18, carbonCladMat);

        // Upright side stencil decals mounted flush on the matte-carbon cladding sleeve at tile center
        const midFrame = new THREE.Group();
        midFrame.position.copy(straightCurve.evalPosAtT(0.5));
        orientObjectAlongPipeTangent(midFrame, straightCurve.evalTangentAtT(0.5));
        for (const sSign of [-1, 1]) {
          const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.34), pipeCladStencilMat);
          decal.position.set(sSign * (pipeR + 0.062), 0.02, 0);
          decal.rotation.y = sSign > 0 ? Math.PI / 2 : -Math.PI / 2;
          midFrame.add(decal);
        }
        group.add(midFrame);

        // Bubbly chalk-white pressure-collar couplings framing the armor sleeve
        addPressureCouplingAt(straightCurve.evalPosAtT(0.21), straightCurve.evalTangentAtT(0.21), 1);
        addPressureCouplingAt(straightCurve.evalPosAtT(0.79), straightCurve.evalTangentAtT(0.79), -1);
      } else {
        // Clean, sleek, uninterrupted copper-orange 3D spline pipe span (no collars or legs!)
        addTubeSegment(straightCurve, -0.018, 1.018, pipeR, tubeSegs, 20, pipeMat);
      }

      if (mask === 0) {
        // Bolted end-caps on isolated single pipe
        addPressureCouplingAt(straightCurve.evalPosAtT(0.06), straightCurve.evalTangentAtT(0.06), 1);
        addPressureCouplingAt(straightCurve.evalPosAtT(0.94), straightCurve.evalTangentAtT(0.94), -1);
      }

      // Grounded A-frame supports sit only under spaced hardware nodes (every 8m along straight runs) or isolated pipes
      if (straightStyle !== 'plain' || mask === 0) {
        const midPos = straightCurve.evalPosAtT(0.5);
        addSupportBracket(0, 0, isStraightX ? Math.PI / 2 : 0, midPos.y, 0);
      }
      return { group, led, flowRings };
    }

    // Case 3: Single-connection capped end (1,2,4,8) OR T-Junction (3-way) OR 4-Way Cross Manifold (Page 26!)
    const arms: Array<{ dir: Dir; bit: number; dx: number; dz: number; axis: 'x' | 'z' }> = [
      { dir: 0, bit: 1, dx: 0, dz: -1, axis: 'z' }, // N
      { dir: 1, bit: 2, dx: 1, dz: 0, axis: 'x' },  // E
      { dir: 2, bit: 4, dx: 0, dz: 1, axis: 'z' },  // S
      { dir: 3, bit: 8, dx: -1, dz: 0, axis: 'x' }, // W
    ];

    let rySum = 0;
    let connCount = 0;
    for (const arm of arms) {
      if (mask & arm.bit) {
        rySum += profile.ry[arm.dir];
        connCount++;
      }
    }
    const avgRy = connCount > 0 ? rySum / connCount : 0;
    const hubY = Math.max(0.62, pipeY + avgRy);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(pipeR + 0.16, pipeR + 0.16, pipeR * 2.1, 20), carbonCladMat);
    hub.position.set(0, hubY, 0);
    hub.castShadow = true;
    hub.receiveShadow = true;
    group.add(hub);

    // Top circular glowing fluid-color pressure sight dome/window on the manifold hub
    const lensBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.15, 20), glossyWhiteMat);
    lensBezel.position.set(0, hubY + pipeR + 0.08, 0);
    lensBezel.castShadow = true;
    group.add(lensBezel);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.13, 18), glassMat);
    lens.position.set(0, hubY + pipeR + 0.15, 0);
    lens.userData.isFluidWindow = true;
    group.add(lens);
    led = lens;

    const lensRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 8, 20), acidLimeMat);
    lensRim.rotation.x = Math.PI / 2;
    lensRim.position.set(0, hubY + pipeR + 0.19, 0);
    group.add(lensRim);
    flowRings.push(lensRim);

    for (const arm of arms) {
      if (mask & arm.bit) {
        const armCurve = new PipeSplineCurve({
          kind: 'linear',
          x0: 0,
          z0: 0,
          x1: arm.dx,
          z1: arm.dz,
          y0: hubY,
          y1: pipeY + profile.ry[arm.dir],
          m0: 0,
          m1: profile.slopeOut[arm.dir],
        });
        addTubeSegment(armCurve, 0.15, 1.03, pipeR, profile.isFlat ? 5 : 12, 18, pipeMat);
        addPressureCouplingAt(armCurve.evalPosAtT(0.66), armCurve.evalTangentAtT(0.66), -1);
      } else {
        // Bolted copper/carbon circular blind cover plate sealing the unused port on the T-junction manifold
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(pipeR + 0.045, pipeR + 0.065, 0.11, 16), darkSteelMat);
        if (arm.axis === 'z') cap.rotation.x = Math.PI / 2;
        else cap.rotation.z = Math.PI / 2;
        cap.position.set(arm.dx * 0.56, hubY, arm.dz * 0.56);
        group.add(cap);
      }
    }

    addSupportBracket(0, 0, 0, hubY, 0);
    return { group, led, flowRings };
  }

  /**
   * Renders the live multi-segment Satisfactory-style curved holographic pipeline drag preview,
   * automatically previewing smooth 3D terrain-following tubes, 90° elbows, periodic flow gauges, and T-junctions!
   */
  private syncPipeRunPreview(state: WorldState, preview: PipeRunPreview | null): void {
    if (!preview || preview.segments.length === 0) {
      if (this.pipeRunPreviewGroup) {
        this.pipeRunPreviewGroup.visible = false;
      }
      this.lastPipeRunPreviewSig = '';
      return;
    }

    const previewSet = new Set(preview.segments.map((s) => tileKey(s.gx, s.gz)));
    const segInfos = preview.segments.map((seg) => {
      const surf = getFactorySurfaceInfo(state, seg.gx, seg.gz);
      const mask = this.computePipeMask(state, seg.gx, seg.gz, previewSet);
      const profile = this.computePipeElevationProfile(state, seg.gx, seg.gz, mask, seg.dir, surf);
      return { seg, surf, mask, profile };
    });

    const sig = `${preview.valid ? 1 : 0}|${preview.startGx},${preview.startGz}|${segInfos
      .map(({ seg, surf, mask, profile }) => `${seg.gx},${seg.gz},${seg.dir},${mask},${surf.topLevel},${profile.sig}`)
      .join(';')}`;

    if (sig !== this.lastPipeRunPreviewSig || !this.pipeRunPreviewGroup) {
      this.lastPipeRunPreviewSig = sig;
      if (this.pipeRunPreviewGroup) {
        this.scene.remove(this.pipeRunPreviewGroup);
      }

      const root = new THREE.Group();
      const tint = preview.valid ? MARATHON_PALETTE.bioTeal : MARATHON_PALETTE.crimson;
      const holoMat = new THREE.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: 0.62,
        transparent: true,
        opacity: 0.54,
        roughness: 0.3,
      });
      const holoGlassMat = new THREE.MeshStandardMaterial({
        color: preview.valid ? '#38bdf8' : MARATHON_PALETTE.crimson,
        emissive: preview.valid ? '#0284c7' : MARATHON_PALETTE.crimson,
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0.78,
        roughness: 0.2,
      });

      for (const { seg, surf, mask, profile } of segInfos) {
        const straightStyle = this.getPipeStraightStyle(mask, seg.gx, seg.gz, state, previewSet);
        const built = this.createConnectedPipeMesh(mask, seg.dir, straightStyle, undefined, profile);
        const wx = seg.gx * TILE_SIZE;
        const wz = seg.gz * TILE_SIZE;
        const gy = surf.centerY;
        built.group.position.set(wx, gy + 0.03, wz);
        built.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.castShadow = false;
            m.receiveShadow = false;
            m.material = m.userData?.isFluidWindow ? holoGlassMat : holoMat;
          }
        });
        root.add(built.group);
      }

      const makeAnchorRing = (gx: number, gz: number, colorHex: string) => {
        const ax = gx * TILE_SIZE;
        const az = gz * TILE_SIZE;
        const ay = getFactorySurfaceInfo(state, gx, gz).centerY;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.84, 0.06, 8, 24),
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(ax, ay + 0.14, az);
        root.add(ring);
      };
      const firstSeg = preview.segments[0];
      const lastSeg = preview.segments[preview.segments.length - 1];
      makeAnchorRing(firstSeg.gx, firstSeg.gz, preview.valid ? '#38bdf8' : MARATHON_PALETTE.crimson);
      if (preview.segments.length > 1) {
        makeAnchorRing(lastSeg.gx, lastSeg.gz, preview.valid ? BELT_PORT_COLORS.in : MARATHON_PALETTE.crimson);
      }

      this.pipeRunPreviewGroup = root;
      this.scene.add(root);
    }

    this.pipeRunPreviewGroup.visible = true;
    const endSeg = preview.segments[preview.segments.length - 1];
    const ex = endSeg.gx * TILE_SIZE;
    const ez = endSeg.gz * TILE_SIZE;
    this.buildGridOverlay.visible = true;
    this.buildGridOverlay.scale.set(1, 1, 1);
    this.buildGridOverlay.position.set(ex, getFactorySurfaceInfo(state, endSeg.gx, endSeg.gz).centerY + 0.055, ez);
  }

  /**
   * Builds a C1-continuous 3D swept conveyor belt ribbon prism along any straight OR 90° curved path
   * with smooth Hermite vertical elevation bending (`BeltElevationProfile`), guaranteed outward normals,
   * and seamless chevron-aligned scrolling UVs matching across every tile boundary!
   */
  private createBeltRibbonGeometry(
    curve: BeltCurveKind,
    profile: BeltElevationProfile,
    sideLeft: number,
    sideRight: number,
    upBottom: number,
    upTop: number,
    steps = 12
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];

    const pushTri = (
      ax: number, ay: number, az: number, au: number, av: number,
      bx: number, by: number, bz: number, bu: number, bv: number,
      cx: number, cy: number, cz: number, cu: number, cv: number
    ) => {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      uvs.push(au, av, bu, bv, cu, cv);
    };

    const pushQuadOriented = (
      p0: [number, number, number], u0: [number, number],
      p1: [number, number, number], u1: [number, number],
      p2: [number, number, number], u2: [number, number],
      p3: [number, number, number], u3: [number, number],
      nxRef: number, nyRef: number, nzRef: number
    ) => {
      const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
      const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
      const cx = e1y * e2z - e1z * e2y;
      const cy = e1z * e2x - e1x * e2z;
      const cz = e1x * e2y - e1y * e2x;
      if (cx * nxRef + cy * nyRef + cz * nzRef >= 0) {
        pushTri(p0[0], p0[1], p0[2], u0[0], u0[1], p1[0], p1[1], p1[2], u1[0], u1[1], p2[0], p2[1], p2[2], u2[0], u2[1]);
        pushTri(p0[0], p0[1], p0[2], u0[0], u0[1], p2[0], p2[1], p2[2], u2[0], u2[1], p3[0], p3[1], p3[2], u3[0], u3[1]);
      } else {
        pushTri(p0[0], p0[1], p0[2], u0[0], u0[1], p2[0], p2[1], p2[2], u2[0], u2[1], p1[0], p1[1], p1[2], u1[0], u1[1]);
        pushTri(p0[0], p0[1], p0[2], u0[0], u0[1], p3[0], p3[1], p3[2], u3[0], u3[1], p2[0], p2[1], p2[2], u2[0], u2[1]);
      }
    };

    const datumY = 0.62;
    const vScale = curve === 'straight' ? 1.0 : Math.PI / 4;

    const sampleVert = (
      f: ReturnType<WorldRenderer['evalBeltRibbonFrame']>,
      s: number,
      u: number
    ): [number, number, number] => [
      f.x + f.rx * s + f.ux * u,
      f.relY + datumY + f.uy * u,
      f.z + f.rz * s + f.uz * u,
    ];

    let f0 = this.evalBeltRibbonFrame(curve, profile, 0);
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const f1 = this.evalBeltRibbonFrame(curve, profile, t1);

      const l0Top = sampleVert(f0, sideLeft, upTop);
      const r0Top = sampleVert(f0, sideRight, upTop);
      const r1Top = sampleVert(f1, sideRight, upTop);
      const l1Top = sampleVert(f1, sideLeft, upTop);

      const l0Bot = sampleVert(f0, sideLeft, upBottom);
      const r0Bot = sampleVert(f0, sideRight, upBottom);
      const r1Bot = sampleVert(f1, sideRight, upBottom);
      const l1Bot = sampleVert(f1, sideLeft, upBottom);

      const v0 = t0 * vScale;
      const v1 = t1 * vScale;

      const umx = (f0.ux + f1.ux) * 0.5;
      const umy = (f0.uy + f1.uy) * 0.5;
      const umz = (f0.uz + f1.uz) * 0.5;
      const rmx = (f0.rx + f1.rx) * 0.5;
      const rmz = (f0.rz + f1.rz) * 0.5;

      // Top face (+U)
      pushQuadOriented(l0Top, [0, v0], r0Top, [1, v0], r1Top, [1, v1], l1Top, [0, v1], umx, umy, umz);
      // Bottom face (-U)
      pushQuadOriented(l0Bot, [0, v0], r0Bot, [1, v0], r1Bot, [1, v1], l1Bot, [0, v1], -umx, -umy, -umz);
      // Right outer wall (+R)
      pushQuadOriented(r0Bot, [0, v0], r0Top, [1, v0], r1Top, [1, v1], r1Bot, [0, v1], rmx, 0, rmz);
      // Left outer wall (-R)
      pushQuadOriented(l0Bot, [0, v0], l0Top, [1, v0], l1Top, [1, v1], l1Bot, [0, v1], -rmx, 0, -rmz);

      f0 = f1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Builds a solid, chiseled, flat-faceted radial pie-wedge stone slab with beveled top lip
   * and steep ambient-occluded vertical fracture walls (watertight, outward-facing normals).
   */
  private createFracturedSlabWedgeGeometry(opts: {
    aStart: number;
    aEnd: number;
    rIn: number;
    rOut: number;
    topHInner: number;
    topHOuter: number;
    seed: number;
  }): THREE.BufferGeometry {
    const { aStart, aEnd, rIn, rOut, topHInner, topHOuter, seed } = opts;
    let s = (seed ^ 0x9e3779b9) >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    // Build clockwise perimeter (viewed from +Y):
    // left radial edge (rIn -> rOut) -> outer rim (aStart -> aEnd) -> right radial edge (rOut -> rIn) -> inner rim (aEnd -> aStart)
    const perim: Array<{ x: number; z: number; r: number }> = [];

    const pushPolar = (r: number, ang: number, tangentJitter = 0) => {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const x = ca * r - sa * tangentJitter;
      const z = sa * r + ca * tangentJitter;
      perim.push({ x, z, r });
    };

    const radSegs = 3;
    for (let i = 0; i < radSegs; i++) {
      const t = i / radSegs;
      const r = rIn + (rOut - rIn) * t;
      const jit = i === 0 ? 0 : (rand() - 0.5) * 0.055;
      pushPolar(r, aStart, jit);
    }

    const outerSegs = 5;
    for (let i = 0; i <= outerSegs; i++) {
      const t = i / outerSegs;
      const ang = aStart + (aEnd - aStart) * t;
      // Organic broken stone rim (slightly shorter at corners, jagged along the arc)
      const edgeTaper = Math.sin(t * Math.PI);
      const rVar = rOut + (rand() - 0.45) * 0.14 + edgeTaper * 0.07;
      pushPolar(rVar, ang, 0);
    }

    for (let i = 1; i < radSegs; i++) {
      const t = 1 - i / radSegs;
      const r = rIn + (rOut - rIn) * t;
      const jit = (rand() - 0.5) * 0.055;
      pushPolar(r, aEnd, jit);
    }

    const innerSegs = 2;
    for (let i = 0; i < innerSegs; i++) {
      const t = 1 - i / innerSegs;
      const ang = aStart + (aEnd - aStart) * t;
      const rVar = rIn + (rand() - 0.5) * 0.04;
      pushPolar(rVar, ang, 0);
    }

    const n = perim.length;
    let cx = 0;
    let cz = 0;
    for (const p of perim) {
      cx += p.x;
      cz += p.z;
    }
    cx /= n;
    cz /= n;

    const uOff = rand() * 0.7;
    const vOff = rand() * 0.7;
    const uvScale = 0.34;

    const slabY = (r: number, jitter: number) => {
      const t = Math.max(0, Math.min(1, (r - rIn) / Math.max(0.1, rOut - rIn)));
      return topHInner + (topHOuter - topHInner) * t + jitter;
    };

    const centerR = Math.hypot(cx, cz);
    const centerPt = new THREE.Vector3(cx, slabY(centerR, 0.018), cz);

    const topRing: THREE.Vector3[] = [];
    const bevelRing: THREE.Vector3[] = [];
    const botRing: THREE.Vector3[] = [];

    for (let i = 0; i < n; i++) {
      const p = perim[i];
      const dx = p.x - cx;
      const dz = p.z - cz;
      const topRipple = (rand() - 0.5) * 0.022;
      const yTop = slabY(p.r, topRipple);

      // Inset top deck slightly for a crisp sunlit chiseled bevel shoulder
      topRing.push(new THREE.Vector3(cx + dx * 0.92, yTop, cz + dz * 0.92));
      bevelRing.push(new THREE.Vector3(p.x, yTop - 0.045, p.z));
      botRing.push(new THREE.Vector3(cx + dx * 1.03, -0.06, cz + dz * 1.03));
    }

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];

    const pushVert = (v: THREE.Vector3, u: number, vv: number, shade: number) => {
      positions.push(v.x, v.y, v.z);
      uvs.push(u, vv);
      colors.push(shade, shade, shade);
    };

    const pushTri = (
      a: THREE.Vector3,
      ua: number,
      va: number,
      sa: number,
      b: THREE.Vector3,
      ub: number,
      vb: number,
      sb: number,
      c: THREE.Vector3,
      uc: number,
      vc: number,
      sc: number
    ) => {
      pushVert(a, ua, va, sa);
      pushVert(b, ub, vb, sb);
      pushVert(c, uc, vc, sc);
    };

    const cu = centerPt.x * uvScale + uOff;
    const cv = centerPt.z * uvScale + vOff;

    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const ti = topRing[i];
      const tn = topRing[next];
      const bi = bevelRing[i];
      const bn = bevelRing[next];
      const li = botRing[i];
      const ln = botRing[next];

      // 1. Flat-faceted weathered top slab face (outward +Y winding: center, next, i)
      const faceTint = 0.95 + ((i * 37 + seed) % 11) * 0.01;
      pushTri(
        centerPt, cu, cv, 1.02,
        tn, tn.x * uvScale + uOff, tn.z * uvScale + vOff, faceTint,
        ti, ti.x * uvScale + uOff, ti.z * uvScale + vOff, faceTint
      );

      // 2. Chiseled stone bevel rim (outward winding: ti, tn, bn & ti, bn, bi)
      pushTri(
        ti, ti.x * uvScale + uOff, ti.z * uvScale + vOff, 0.92,
        tn, tn.x * uvScale + uOff, tn.z * uvScale + vOff, 0.92,
        bn, bn.x * uvScale + uOff, bn.z * uvScale + vOff, 0.72
      );
      pushTri(
        ti, ti.x * uvScale + uOff, ti.z * uvScale + vOff, 0.92,
        bn, bn.x * uvScale + uOff, bn.z * uvScale + vOff, 0.72,
        bi, bi.x * uvScale + uOff, bi.z * uvScale + vOff, 0.72
      );

      // 3. Steep dark fractured vertical cliff wall plunging into the dirt apron
      const segU0 = (i / n) * 2.2 + uOff;
      const segU1 = ((i + 1) / n) * 2.2 + uOff;
      pushTri(
        bi, segU0, 0.78, 0.62,
        bn, segU1, 0.78, 0.62,
        ln, segU1, 0.12, 0.34
      );
      pushTri(
        bi, segU0, 0.78, 0.62,
        ln, segU1, 0.12, 0.34,
        li, segU0, 0.12, 0.34
      );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /** Public preview helper used by `?nodeGallery` showcase mode. */
  public buildPreviewNodeMesh(
    resource: ItemId,
    purity: ResourceNode['purity'] = 'pure',
    seedIndex = 0
  ): THREE.Group {
    return this.createNodeMesh({
      id: `preview_${resource}_${seedIndex}`,
      gx: seedIndex * 7 + 3,
      gz: seedIndex * 11 - 5,
      resource,
      purity,
    });
  }

  /** Renders an interactive sunlit overhead gallery of solid raw resource nodes on mossy terrain (`?nodeGallery`). */
  public mountNodeGallery(filter: string): void {
    const allSolidOres: ItemId[] = [
      'ore_ferrite',
      'ore_cuprite',
      'ore_regolith',
      'ore_carbonite',
      'ore_aurelite',
      'ore_quartz',
      'ore_brimstone',
      'ore_cetinite',
      'ore_isotope',
      'ore_anomaly',
    ];
    const list =
      filter === 'all' || !filter
        ? allSolidOres
        : filter
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

    const hud = document.getElementById('hud');
    if (hud) hud.style.display = 'none';

    const previewScene = new THREE.Scene();
    previewScene.background = new THREE.Color('#7ca8c9');
    previewScene.add(new THREE.HemisphereLight(0xeef6ff, 0x4c5938, 1.15));
    const sun = new THREE.DirectionalLight(0xfff5e0, 2.35);
    sun.position.set(16, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.bias = -0.0005;
    previewScene.add(sun);

    const grassTex = createNaturalTerrainTexture();
    grassTex.repeat.set(14, 14);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ map: grassTex, color: '#c4d4ad', roughness: 0.94, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    previewScene.add(ground);

    const cols = list.length <= 2 ? list.length : Math.min(5, list.length);
    const rows = Math.ceil(list.length / cols);
    const spacingX = 6.4;
    const spacingZ = 6.6;

    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;pointer-events:none;font-family:Consolas,monospace;color:#eceff2;z-index:20;';
    document.body.appendChild(overlay);

    const labels: Array<{ pos: THREE.Vector3; el: HTMLDivElement }> = [];
    list.forEach((res, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = (c - (cols - 1) * 0.5) * spacingX;
      const z = (r - (rows - 1) * 0.5) * spacingZ;
      const nodeMesh = this.buildPreviewNodeMesh(res, 'pure', idx + 1);
      nodeMesh.position.set(x, 0, z);
      previewScene.add(nodeMesh);

      const def = ITEMS[res];
      const el = document.createElement('div');
      el.style.cssText =
        'position:absolute;transform:translate(-50%,-50%);background:rgba(11,15,22,0.88);border:1px solid rgba(236,239,242,0.28);padding:3px 8px;border-radius:3px;font-size:11px;font-weight:700;letter-spacing:0.04em;white-space:nowrap;';
      el.textContent = `${def?.name ?? res} (${res})`;
      overlay.appendChild(el);
      labels.push({ pos: new THREE.Vector3(x, 0.12, z + 2.85), el });
    });

    const cam = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 200);
    const spanX = cols * spacingX;
    const spanZ = rows * spacingZ;
    const dist = Math.max(spanX * 0.84, spanZ * 1.22, 7.6);
    cam.position.set(0, dist * 0.74, dist * 0.82);
    cam.lookAt(0, 0.22, 0.25);

    this.renderer.shadowMap.enabled = true;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.render(previewScene, cam);

    const proj = new THREE.Vector3();
    const updateLabels = () => {
      for (const l of labels) {
        proj.copy(l.pos).project(cam);
        l.el.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
        l.el.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
      }
    };
    updateLabels();
    window.addEventListener('resize', () => {
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.render(previewScene, cam);
      updateLabels();
    });
  }

  private createNodeMesh(node: ResourceNode): THREE.Group {
    const group = new THREE.Group();

    // True-to-mineral visual profiles for Tau Ceti deposits (slab stone palette + ore stain + Marathon badge)
    const profiles: Record<
      string,
      {
        rockBase: string;
        oreColor: string;
        metalness: number;
        roughness: number;
        emissive: string;
        badge: string;
        label: string;
        darkSign?: boolean;
        slabStone?: string;
        slabLight?: string;
        slabDark?: string;
        slabStain?: string;
        slabAccent?: string;
        stainStrength?: number;
      }
    > = {
      ore_ferrite: {
        rockBase: '#4c535e',
        oreColor: '#9aa6b5',
        metalness: 0.78,
        roughness: 0.32,
        emissive: '#2a3442',
        badge: '#b8c4d4',
        label: 'FE',
        slabStone: '#9b9182',
        slabLight: '#bfb5a4',
        slabDark: '#565047',
        slabStain: '#c8602c',
        slabAccent: '#963f1a',
        stainStrength: 0.85,
      },
      ore_cuprite: {
        rockBase: '#5c4234',
        oreColor: '#e07638',
        metalness: 0.72,
        roughness: 0.28,
        emissive: '#4d2208',
        badge: '#f08c4b',
        label: 'CU',
        slabStone: '#8c7462',
        slabLight: '#ad9480',
        slabDark: '#4d392d',
        slabStain: '#d96b2e',
        slabAccent: '#25bfa5',
        stainStrength: 0.82,
      },
      ore_regolith: {
        rockBase: '#69665e',
        oreColor: '#bdb9ac',
        metalness: 0.1,
        roughness: 0.86,
        emissive: '#3d3b34',
        badge: '#d6d2c4',
        label: 'RG',
        slabStone: '#bdb6a8',
        slabLight: '#dcd6c8',
        slabDark: '#7a7468',
        slabStain: '#d4cebf',
        slabAccent: '#9c9586',
        stainStrength: 0.62,
      },
      ore_carbonite: {
        rockBase: '#2a2c30',
        oreColor: '#15171b',
        metalness: 0.18,
        roughness: 0.42,
        emissive: '#050608',
        badge: '#525866',
        label: 'CB',
        darkSign: true,
        slabStone: '#535861',
        slabLight: '#707782',
        slabDark: '#23272e',
        slabStain: '#20252d',
        slabAccent: '#3e4857',
        stainStrength: 0.78,
      },
      fld_coolant: {
        rockBase: '#1b3b4b',
        oreColor: '#38bdf8',
        metalness: 0.15,
        roughness: 0.12,
        emissive: '#0284c7',
        badge: '#7dd3fc',
        label: 'H2O',
      },
      ore_aurelite: {
        rockBase: '#4f4222',
        oreColor: '#f5c842',
        metalness: 0.85,
        roughness: 0.24,
        emissive: '#b45309',
        badge: '#fde047',
        label: 'AU',
        slabStone: '#645f55',
        slabLight: '#857f72',
        slabDark: '#33302b',
        slabStain: '#d9a524',
        slabAccent: '#f5ce47',
        stainStrength: 0.75,
      },
      ore_quartz: {
        rockBase: '#3c2542',
        oreColor: '#e879f9',
        metalness: 0.3,
        roughness: 0.16,
        emissive: '#a21caf',
        badge: '#f5d0fe',
        label: 'QZ',
        slabStone: '#8c8894',
        slabLight: '#b3aebd',
        slabDark: '#4f4a57',
        slabStain: '#d67cb4',
        slabAccent: '#f0a6d4',
        stainStrength: 0.7,
      },
      ore_brimstone: {
        rockBase: '#4a4318',
        oreColor: '#eab308',
        metalness: 0.15,
        roughness: 0.65,
        emissive: '#a16207',
        badge: '#fef08a',
        label: 'BR',
        slabStone: '#6c685c',
        slabLight: '#8c8879',
        slabDark: '#36342e',
        slabStain: '#dec826',
        slabAccent: '#b89f12',
        stainStrength: 0.8,
      },
      fld_crude: {
        rockBase: '#1a1b1e',
        oreColor: '#121418',
        metalness: 0.62,
        roughness: 0.04,
        emissive: '#0c1b1d',
        badge: '#475569',
        label: 'OIL',
        darkSign: true,
      },
      ore_cetinite: {
        rockBase: '#5c3428',
        oreColor: '#d97757',
        metalness: 0.48,
        roughness: 0.42,
        emissive: '#9a3412',
        badge: '#fdba74',
        label: 'CT',
        slabStone: '#996c57',
        slabLight: '#ba8b75',
        slabDark: '#593627',
        slabStain: '#cc5225',
        slabAccent: '#d9e3ed',
        stainStrength: 0.82,
      },
      gas_cryo_n2: {
        rockBase: '#2d1c3d',
        oreColor: '#c084fc',
        metalness: 0.25,
        roughness: 0.14,
        emissive: '#7e22ce',
        badge: '#e9d5ff',
        label: 'N2',
      },
      ore_isotope: {
        rockBase: '#273619',
        oreColor: '#a3e635',
        metalness: 0.32,
        roughness: 0.25,
        emissive: '#65a30d',
        badge: '#d9f99d',
        label: 'ISO',
        slabStone: '#4b5049',
        slabLight: '#686e65',
        slabDark: '#242923',
        slabStain: '#6ac926',
        slabAccent: '#99ff24',
        stainStrength: 0.68,
      },
      ore_anomaly: {
        rockBase: '#1b1430',
        oreColor: '#8b5cf6',
        metalness: 0.65,
        roughness: 0.15,
        emissive: '#7c3aed',
        badge: '#ddd6fe',
        label: 'AN',
        darkSign: true,
        slabStone: '#454359',
        slabLight: '#63607d',
        slabDark: '#201e2e',
        slabStain: '#7f4ae0',
        slabAccent: '#c48aff',
        stainStrength: 0.72,
      },
    };
    const itemDef = ITEMS[node.resource];
    const prof = profiles[node.resource] ?? {
      rockBase: '#3f4550',
      oreColor: itemDef?.color ?? '#9aa6b5',
      metalness: 0.55,
      roughness: 0.4,
      emissive: itemDef?.color ?? '#222831',
      badge: itemDef?.color ?? '#b8c4d4',
      label: (itemDef?.name ?? node.resource).slice(0, 2).toUpperCase(),
    };

    // Liquid & Gas resource nodes emerge organically from the ground as a slightly elevated
    // cracked mound revealing the specific fluid color inside the fissure (not solid ore rocks).
    const resourceForm = itemDef?.form ?? 'SOLID';
    if (resourceForm === 'LIQUID' || resourceForm === 'GAS') {
      return this.createFluidFissureNodeMesh(node, prof, resourceForm === 'GAS');
    }

    // Deterministic per-node PRNG so every deposit has unique organic slab fracture geometry
    const baseSeed = Math.abs((node.gx * 73856093) ^ (node.gz * 19349663) ^ (node.resource.length * 83492791)) >>> 0;
    let rngState = baseSeed || 1337;
    const rand = () => {
      rngState = (rngState * 1664525 + 1013904223) >>> 0;
      return rngState / 4294967296;
    };

    const nodeRoot = new THREE.Group();
    const rootYaw = rand() * Math.PI * 2;
    nodeRoot.rotation.y = rootYaw;
    group.add(nodeRoot);

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // 1. Compacted Rocky Dirt & Scree Apron Blending Seamlessly into Surrounding Grass
    const apronGeo = new THREE.PlaneGeometry(5.9, 5.9, 28, 28);
    apronGeo.rotateX(-Math.PI / 2);
    const aPos = apronGeo.attributes.position;
    const aColors = new Float32Array(aPos.count * 3);
    const phaseA = rand() * Math.PI * 2;
    const phaseB = rand() * Math.PI * 2;

    const colPit = new THREE.Color('#3b3732').lerp(new THREE.Color(prof.oreColor), 0.14);
    const colDirt = new THREE.Color('#c2b69d');
    const colOuterEarth = new THREE.Color('#6f8054');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < aPos.count; i++) {
      const vx = aPos.getX(i);
      const vz = aPos.getZ(i);
      const r = Math.hypot(vx, vz);
      const ang = Math.atan2(vz, vx);
      const organicEdge =
        2.58 +
        0.24 * Math.sin(ang * 3 + phaseA) +
        0.15 * Math.cos(ang * 5 - phaseB) +
        0.09 * Math.sin(ang * 7 + phaseA * 1.6);

      // Gentle compacted earth pad tapering smoothly into surrounding grass with zero steep ridge
      let vy: number;
      if (r < 0.62) {
        vy = 0.018 + 0.032 * smoothstep(0.25, 0.62, r);
      } else if (r < organicEdge - 0.82) {
        vy = 0.05 + 0.012 * Math.sin(ang * 4 + r * 3.1);
      } else {
        const edgeT = smoothstep(organicEdge - 0.82, organicEdge + 0.28, r);
        vy = 0.05 * (1 - edgeT) - 0.025 * edgeT;
      }
      aPos.setY(i, vy);

      if (r < 0.78) {
        tmpCol.copy(colPit).lerp(colDirt, smoothstep(0.32, 0.78, r));
      } else {
        tmpCol.copy(colDirt).lerp(colOuterEarth, smoothstep(1.65, organicEdge + 0.05, r));
      }
      aColors[i * 3] = tmpCol.r;
      aColors[i * 3 + 1] = tmpCol.g;
      aColors[i * 3 + 2] = tmpCol.b;
    }
    apronGeo.setAttribute('color', new THREE.BufferAttribute(aColors, 3));
    apronGeo.computeVertexNormals();

    const dirtApron = new THREE.Mesh(
      apronGeo,
      new THREE.MeshStandardMaterial({
        map: createResourceNodeDirtTexture(),
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.03,
      })
    );
    dirtApron.receiveShadow = true;
    nodeRoot.add(dirtApron);

    // 2. Iconic Radially-Fractured Stone Pie-Wedge Slabs Separated by Crisp Dark Fissures
    const slabTex = createResourceSlabTexture({
      key: node.resource,
      stoneBase: prof.slabStone ?? '#928b7e',
      stoneLight: prof.slabLight ?? '#b5aea0',
      stoneDark: prof.slabDark ?? '#4d4841',
      mineralStain: prof.slabStain ?? prof.oreColor,
      mineralAccent: prof.slabAccent ?? prof.badge,
      stainStrength: prof.stainStrength ?? 0.65,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      map: slabTex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    });

    const slabCount = 7 + (baseSeed % 2); // 7 or 8 bold fractured pie-wedge slabs
    const weights: number[] = [];
    let weightSum = 0;
    for (let i = 0; i < slabCount; i++) {
      const w = 0.72 + rand() * 0.56;
      weights.push(w);
      weightSum += w;
    }

    const crackAngles: number[] = [];
    let cursorAng = 0;
    for (let i = 0; i < slabCount; i++) {
      const span = (weights[i] / weightSum) * Math.PI * 2;
      // Distinct deep radial crack gap between neighboring slabs (wider on 1-2 major fault splits)
      const isMajorFault = i === 1 || i === Math.floor(slabCount / 2) + 1;
      const crackGap = isMajorFault ? 0.145 + rand() * 0.055 : 0.088 + rand() * 0.045;
      const halfGap = Math.min(crackGap * 0.5, span * 0.26);

      const aStart = cursorAng + halfGap;
      const aEnd = cursorAng + span - halfGap;
      crackAngles.push(cursorAng);

      const rIn = 0.36 + rand() * 0.11;
      const rOut = 1.92 + rand() * 0.36;
      const topHInner = 0.195 + rand() * 0.055;
      const topHOuter = 0.135 + rand() * 0.045;

      const slabGeo = this.createFracturedSlabWedgeGeometry({
        aStart,
        aEnd,
        rIn,
        rOut,
        topHInner,
        topHOuter,
        seed: baseSeed + i * 97 + 13,
      });
      const slabMesh = new THREE.Mesh(slabGeo, slabMat);
      // Tiny per-slab upheaval pitch/roll so each wedge feels cracked loose from bedrock
      const midAng = (aStart + aEnd) * 0.5;
      const tilt = (rand() - 0.35) * 0.032;
      slabMesh.rotation.set(Math.sin(midAng) * tilt, 0, -Math.cos(midAng) * tilt);
      slabMesh.castShadow = true;
      slabMesh.receiveShadow = true;
      nodeRoot.add(slabMesh);

      cursorAng += span;
    }

    // 3. Unique Hero Central Ore Outcrop Erupting Directly Out of the Middle Fracture Pit
    const outcropResult = createResourceNodeCenterOutcrop(node.resource, baseSeed, prof.oreColor);
    const purityScale = node.purity === 'pure' ? 1.14 : node.purity === 'impure' ? 0.88 : 1.0;
    outcropResult.group.scale.setScalar(purityScale);
    outcropResult.group.position.set(0, 0.03, 0);
    nodeRoot.add(outcropResult.group);

    // 4. Gleaming Mineral Seam Nuggets Peeking Out Between the Inner Radial Slab Cracks
    const nuggetGeo = new THREE.DodecahedronGeometry(1, 0);
    const crackDepthCount = node.purity === 'pure' ? 3 : node.purity === 'normal' ? 2 : 1;
    crackAngles.forEach((cAng, idx) => {
      for (let step = 0; step < crackDepthCount; step++) {
        const dist = 0.48 + step * 0.24 + (rand() - 0.5) * 0.06;
        const jitterAng = cAng + (rand() - 0.5) * 0.05;
        const nRad = (0.095 - step * 0.016) * (0.85 + rand() * 0.35);
        const useAccent = (idx + step) % 4 === 2;
        const nug = new THREE.Mesh(nuggetGeo, useAccent ? outcropResult.accentMat : outcropResult.seamMat);
        nug.scale.set(nRad * (1.1 + rand() * 0.35), nRad * (0.68 + rand() * 0.32), nRad * (0.95 + rand() * 0.35));
        nug.position.set(Math.cos(jitterAng) * dist, 0.075 + (crackDepthCount - step) * 0.016, Math.sin(jitterAng) * dist);
        nug.rotation.set(rand() * 2.5, jitterAng + rand(), rand() * 2.5);
        nug.castShadow = true;
        nug.receiveShadow = true;
        nodeRoot.add(nug);
      }
    });

    // 5. Scattered Loose Perimeter Boulders Resting Along the Outer Dirt Skirt
    const boulderMat = new THREE.MeshStandardMaterial({
      color: prof.slabDark ?? '#4b4740',
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    const boulderCount = 5 + (baseSeed % 3);
    for (let i = 0; i < boulderCount; i++) {
      const bAng = (i / boulderCount) * Math.PI * 2 + (rand() - 0.5) * 0.55;
      const bDist = 2.18 + rand() * 0.52;
      const bRad = 0.14 + rand() * 0.16;
      const boulder = new THREE.Mesh(nuggetGeo, boulderMat);
      boulder.scale.set(bRad * (1.05 + rand() * 0.4), bRad * (0.52 + rand() * 0.36), bRad * (0.9 + rand() * 0.4));
      boulder.position.set(Math.cos(bAng) * bDist, bRad * 0.24, Math.sin(bAng) * bDist);
      boulder.rotation.set(rand() * 1.4, rand() * 3.1, rand() * 1.4);
      boulder.castShadow = true;
      boulder.receiveShadow = true;
      nodeRoot.add(boulder);
    }

    // 6. Clean Marathon Survey Stake Positioned at Outer Rim (Clear of Slabs & Miner Gantry Legs)
    const stakeX = 2.15;
    const stakeZ = 1.42;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.026, 0.92, 6),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, metalness: 0.62, roughness: 0.42 })
    );
    pole.position.set(stakeX, 0.44, stakeZ);
    pole.castShadow = true;
    group.add(pole);

    const signTex = createMarathonPanelTexture({
      bg: prof.oreColor,
      fg: prof.darkSign ? MARATHON_PALETTE.chalkWhite : MARATHON_PALETTE.carbon,
      accent: MARATHON_PALETTE.carbon,
      code: prof.label,
      subcode: node.purity.toUpperCase(),
    });
    const signPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.26, 0.04),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    signPlate.position.set(stakeX, 0.88, stakeZ);
    signPlate.rotation.y = -0.35;
    signPlate.castShadow = true;
    group.add(signPlate);

    // 7. Ionizing Radiation Shimmer Dome, Pulse Ring & Rising Lime-Amber Motes on Radioactive Isotope Ore Deposits
    if (node.resource === 'ore_isotope') {
      const auraDomeMat = new THREE.MeshBasicMaterial({
        color: '#b8e617',
        transparent: true,
        opacity: 0.11,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const auraDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        auraDomeMat
      );
      auraDome.position.y = 0.04;
      group.add(auraDome);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#a3e635',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 24), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.16;
      group.add(ringMesh);

      const moteGeo = new THREE.OctahedronGeometry(0.055, 0);
      const moteMat = new THREE.MeshBasicMaterial({
        color: '#d9f99d',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const motes: Array<{ mesh: THREE.Mesh; angle: number; radius: number; speed: number; offset: number }> = [];
      for (let mi = 0; mi < 10; mi++) {
        const mm = new THREE.Mesh(moteGeo, moteMat);
        group.add(mm);
        motes.push({
          mesh: mm,
          angle: (mi / 10) * Math.PI * 2,
          radius: 0.45 + (mi % 4) * 0.42,
          speed: 0.28 + (mi % 3) * 0.1,
          offset: mi / 10,
        });
      }

      group.userData.radAura = {
        phase: (baseSeed % 628) / 100,
        domeMat: auraDomeMat,
        ringMesh,
        ringMat,
        motes,
      };
    }

    return group;
  }

  /**
   * Bespoke Satisfactory-inspired Crude Oil seepage node:
   * - Slightly elevated ground-integrated rocky mound split radially by 6 deep angular cracks
   *   conforming smoothly to the local terrain slope and biome sand/earth tint.
   * - Deep, glossy jet-black crude oil pooled down inside the central crater & radial cracks.
   * - Animated pulsing crude oil spurt geyser & splashing glistening oil droplets erupting
   *   from the center (automatically suppressed when capped by an Oil Extractor).
   */
  private createCrudeOilNodeMesh(
    node: ResourceNode,
    prof: {
      rockBase: string;
      oreColor: string;
      metalness: number;
      roughness: number;
      emissive: string;
      badge: string;
      label: string;
      darkSign?: boolean;
    }
  ): THREE.Group {
    const group = new THREE.Group();
    const moundRoot = new THREE.Group();

    const seed = Math.abs((node.gx * 73856093) ^ (node.gz * 19349663)) % 997;
    const phase = (seed % 628) / 100;
    const rotY = (seed % 360) * (Math.PI / 180);
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    moundRoot.rotation.y = rotY;
    group.add(moundRoot);

    const wx = node.gx * TILE_SIZE;
    const wz = node.gz * TILE_SIZE;
    const centerH = getTerrainHeight(wx, wz);
    const biome = getBiomeAt(wx, wz);

    // Sample exact local terrain slope under any rotated local (lx, lz) point so the mound integrates seamlessly
    const terrainDelta = (lx: number, lz: number): number => {
      const dwx = lx * cosR + lz * sinR;
      const dwz = -lx * sinR + lz * cosR;
      return getTerrainHeight(wx + dwx, wz + dwz) - centerH;
    };

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / Math.max(0.0001, e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // Seeded deterministic PRNG for organic fracture angles & stone wedge variations
    let s = (seed + 131) * 16807;
    const rand = (): number => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    // 6 irregular radial fracture ray angles splitting the rocky mound into chunky angular slabs
    const wedgeCount = 6;
    const crackAngles: number[] = [];
    for (let i = 0; i < wedgeCount; i++) {
      const baseAng = (i / wedgeCount) * Math.PI * 2;
      crackAngles.push(baseAng + (rand() - 0.5) * 0.26);
    }

    // Build 6 jagged radial crack segments radiating out from the central oil pit
    const crackSegments: Array<[number, number, number, number, number, number]> = [];
    for (let i = 0; i < wedgeCount; i++) {
      const a0 = crackAngles[i];
      const midR = 0.85 + rand() * 0.25;
      const outerR = 1.65 + rand() * 0.45;
      const bend = (rand() - 0.5) * 0.22;
      const mx = Math.cos(a0) * midR;
      const mz = Math.sin(a0) * midR;
      const ox = Math.cos(a0 + bend) * outerR;
      const oz = Math.sin(a0 + bend) * outerR;
      crackSegments.push([0, 0, mx, mz, 0.24, 0.14]);
      crackSegments.push([mx, mz, ox, oz, 0.14, 0.045]);
    }

    const getCrackFactor = (px: number, pz: number): number => {
      let minFactor = Math.hypot(px, pz) / 0.46;
      for (const [ax, az, bx, bz, wa, wb] of crackSegments) {
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
        const cx = ax + dx * t;
        const cz = az + dz * t;
        const dist = Math.hypot(px - cx, pz - cz);
        const halfW = wa + (wb - wa) * t;
        const f = dist / halfW;
        if (f < minFactor) minFactor = f;
      }
      return minFactor;
    };

    const getSkirtMoundOffset = (vx: number, vz: number): number => {
      const r = Math.hypot(vx, vz);
      const nr = Math.min(1, r / 2.65);
      const bell = Math.pow(Math.max(0, 1 - nr * nr), 1.65);
      const ang = Math.atan2(vz, vx);
      const lump = 1 + 0.08 * Math.sin(ang * 3 + phase) + 0.05 * Math.cos(ang * 5 - phase * 1.2);
      // Low ground-blending apron so the chunky fractured rock slabs rise cleanly out of it
      return -0.03 + 0.19 * bell * lump;
    };

    // 1. Seamless Ground-Integrated Outer Mound Skirt (HDR vertex colors matched 1:1 to chunkStreamer biome ground!)
    const isCoralSand = biome === 'coral_coast' || biome === 'dune_forest';
    const isDesertSand = biome === 'dune_desert';
    const isRockyDesert = biome === 'rocky_desert';
    const colOuterGround = new THREE.Color();
    if (isCoralSand) {
      colOuterGround.setRGB(6.1, 2.85, 3.85);
    } else if (isRockyDesert) {
      colOuterGround.setRGB(6.4, 3.35, 6.55);
    } else if (isDesertSand) {
      colOuterGround.setRGB(7.2, 1.95, 1.65);
    } else {
      colOuterGround.set('#c6d2b8');
    }
    const colMidEarth = colOuterGround.clone().multiplyScalar(0.68);
    const colOilStain = new THREE.Color('#202226');
    const colTarWall = new THREE.Color('#07080a');
    const tmpCol = new THREE.Color();

    const skirtGeo = new THREE.PlaneGeometry(5.6, 5.6, 30, 30);
    skirtGeo.rotateX(-Math.PI / 2);
    const sPos = skirtGeo.attributes.position;
    const sColors = new Float32Array(sPos.count * 3);

    for (let i = 0; i < sPos.count; i++) {
      const vx = sPos.getX(i);
      const vz = sPos.getZ(i);
      const r = Math.hypot(vx, vz);
      const td = terrainDelta(vx, vz);
      const baseOff = getSkirtMoundOffset(vx, vz);
      const cf = getCrackFactor(vx, vz);

      let localY = baseOff;
      if (cf < 1.15) {
        const wallT = smoothstep(0.55, 1.15, cf);
        const floorY = 0.02;
        localY = floorY + (baseOff - floorY) * wallT;
      }
      // Smoothly taper outer rim directly into terrain with zero step or floating edge
      const outerFade = smoothstep(2.0, 2.72, r);
      const vy = td + localY * (1 - outerFade) - 0.03 * outerFade;
      sPos.setY(i, vy);

      if (cf < 1.05) {
        tmpCol.copy(colTarWall);
      } else if (cf < 1.45) {
        tmpCol.copy(colOilStain).lerp(colMidEarth, smoothstep(1.05, 1.45, cf));
      } else {
        tmpCol.copy(colMidEarth).lerp(colOuterGround, smoothstep(1.15, 2.25, r));
      }
      sColors[i * 3] = tmpCol.r;
      sColors[i * 3 + 1] = tmpCol.g;
      sColors[i * 3 + 2] = tmpCol.b;
    }
    skirtGeo.setAttribute('color', new THREE.BufferAttribute(sColors, 3));
    skirtGeo.computeVertexNormals();

    const skirtMat = new THREE.MeshStandardMaterial({
      map: createNaturalTerrainTexture(),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.03,
    });
    const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
    skirtMesh.receiveShadow = true;
    moundRoot.add(skirtMesh);

    // 2. Six Chunky Fractured Stone Mound Wedges Separated by Deep Cracks (Merged into 1 Static Group!)
    const staticStoneGroup = new THREE.Group();
    const isSandy = isCoralSand || isRockyDesert || isDesertSand;
    const slabTex = createResourceSlabTexture({
      key: isSandy ? 'crude_oil_sand_slab_v2' : 'crude_oil_loam_slab_v2',
      stoneBase: isSandy ? '#b5ad9c' : '#96968e',
      stoneLight: isSandy ? '#d8d0c0' : '#b8b8b0',
      stoneDark: '#47433c',
      mineralStain: '#1c1e22',
      mineralAccent: '#090a0c',
      stainStrength: 0.24,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      map: slabTex,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.06,
    });

    const colStoneTop = new THREE.Color('#f4efe4');
    const colStoneLipOil = new THREE.Color('#191b1f');
    const colStoneOuterBlend = new THREE.Color(isCoralSand ? '#e5d4b0' : isRockyDesert ? '#dfd0b4' : '#c0c7b4');

    for (let i = 0; i < wedgeCount; i++) {
      const aStart = crackAngles[i];
      const aEndRaw = crackAngles[(i + 1) % wedgeCount];
      const aEnd = aEndRaw <= aStart ? aEndRaw + Math.PI * 2 : aEndRaw;
      const span = aEnd - aStart;
      // Wide, crisp jagged radial cracks separating every chunky stone wedge!
      const halfCrackGap = 0.115 + rand() * 0.045;
      const wa0 = aStart + halfCrackGap;
      const wa1 = aEnd - halfCrackGap;
      if (wa1 - wa0 < 0.22) continue;

      const innerR = 0.42 + rand() * 0.14;
      const midR = 1.32 + rand() * 0.24;
      const outerR = 2.08 + rand() * 0.34;
      const wedgeHeightBoost = (rand() - 0.45) * 0.16;

      const shape = new THREE.Shape();
      // Inner jagged fracture edge facing the central crude oil pit
      const midAng = (wa0 + wa1) * 0.5;
      const p0x = Math.cos(wa0) * innerR;
      const p0z = Math.sin(wa0) * innerR;
      const p1x = Math.cos(midAng) * (innerR + (rand() - 0.4) * 0.12);
      const p1z = Math.sin(midAng) * (innerR + (rand() - 0.4) * 0.12);
      const p2x = Math.cos(wa1) * innerR;
      const p2z = Math.sin(wa1) * innerR;
      // Outer faceted stone edge sloping into the surrounding sand/earth
      const p3x = Math.cos(wa1 + 0.03) * midR;
      const p3z = Math.sin(wa1 + 0.03) * midR;
      const p4x = Math.cos(wa1 - span * 0.18) * outerR;
      const p4z = Math.sin(wa1 - span * 0.18) * outerR;
      const p5x = Math.cos(midAng) * (outerR + 0.16);
      const p5z = Math.sin(midAng) * (outerR + 0.16);
      const p6x = Math.cos(wa0 + span * 0.18) * outerR;
      const p6z = Math.sin(wa0 + span * 0.18) * outerR;
      const p7x = Math.cos(wa0 - 0.03) * midR;
      const p7z = Math.sin(wa0 - 0.03) * midR;

      shape.moveTo(p0x, -p0z);
      shape.lineTo(p1x, -p1z);
      shape.lineTo(p2x, -p2z);
      shape.lineTo(p3x, -p3z);
      shape.lineTo(p4x, -p4z);
      shape.lineTo(p5x, -p5z);
      shape.lineTo(p6x, -p6z);
      shape.lineTo(p7x, -p7z);
      shape.closePath();

      const wGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.9,
        bevelEnabled: true,
        bevelThickness: 0.075,
        bevelSize: 0.06,
        bevelSegments: 2,
        curveSegments: 2,
      });
      wGeo.rotateX(-Math.PI / 2);

      // Sculpt each wedge into a prominent sun-baked domed stone slab sloping seamlessly into the ground!
      const pos = wGeo.attributes.position;
      const uv = wGeo.attributes.uv;
      const cols = new Float32Array(pos.count * 3);

      for (let vi = 0; vi < pos.count; vi++) {
        const vx = pos.getX(vi);
        const origY = pos.getY(vi);
        const vz = pos.getZ(vi);
        const r = Math.hypot(vx, vz);
        const td = terrainDelta(vx, vz);

        const hFrac = Math.max(0, Math.min(1, (origY + 0.075) / 1.05));
        // Prominent 0.74-0.90m cracked rock mound crown tapering gently all the way into the sand at r~2.35m
        const radialSlope = Math.pow(Math.max(0, 1 - Math.max(0, r - 0.42) / 2.02), 1.02);
        const microBump =
          Math.sin(vx * 3.7 + phase) * 0.025 + Math.cos(vz * 4.1 - phase) * 0.02;
        const crownY = td + (0.78 + wedgeHeightBoost) * radialSlope + microBump - 0.04 * (1 - radialSlope);
        const baseY = td - 0.28;
        const finalY = baseY + (crownY - baseY) * hFrac;
        pos.setY(vi, finalY);

        if (uv) {
          uv.setXY(vi, vx * 0.36 + 0.5, vz * 0.36 + 0.5);
        }

        // Crisp sun-baked pale sandstone across top faces, wet glossy dark oil stain deep down inside the crack walls!
        const wallDark = (1 - smoothstep(0.18, 0.72, hFrac)) * 0.72;
        const innerOilLip = (1 - smoothstep(0.42, 0.82, r)) * (1 - hFrac * 0.65) * 0.65;
        const outerSandBlend = smoothstep(1.65, 2.32, r) * 0.45;
        tmpCol.copy(colStoneTop).lerp(colStoneOuterBlend, outerSandBlend);
        tmpCol.lerp(colStoneLipOil, Math.min(0.86, Math.max(wallDark, innerOilLip)));
        cols[vi * 3] = tmpCol.r;
        cols[vi * 3 + 1] = tmpCol.g;
        cols[vi * 3 + 2] = tmpCol.b;
      }

      wGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      wGeo.computeVertexNormals();

      const wMesh = new THREE.Mesh(wGeo, slabMat);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      staticStoneGroup.add(wMesh);
    }

    // Scattered half-buried weathered cobbles blending the outer stone mound seamlessly into surrounding sand/earth
    const cobbleMat = new THREE.MeshStandardMaterial({
      color: isSandy ? '#b2a896' : '#8a8c84',
      roughness: 0.88,
      metalness: 0.05,
    });
    for (let ci = 0; ci < 8; ci++) {
      const ca = (ci / 8) * Math.PI * 2 + rand() * 0.45;
      const cr = 1.98 + rand() * 0.58;
      const cx = Math.cos(ca) * cr;
      const cz = Math.sin(ca) * cr;
      const cobble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 + rand() * 0.13, 0), cobbleMat);
      cobble.scale.set(1.25 + rand() * 0.4, 0.38 + rand() * 0.18, 0.95 + rand() * 0.35);
      cobble.position.set(cx, terrainDelta(cx, cz) + 0.01, cz);
      cobble.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      cobble.castShadow = true;
      cobble.receiveShadow = true;
      staticStoneGroup.add(cobble);
    }

    optimizeStaticGroup(staticStoneGroup, false);
    moundRoot.add(staticStoneGroup);

    // 3. Deep Jet-Black Glossy Crude Oil Pool Seated Down Inside the Central Fissure & Radial Cracks
    const liquidGeo = new THREE.PlaneGeometry(4.0, 4.0, 26, 26);
    liquidGeo.rotateX(-Math.PI / 2);
    const lPos = liquidGeo.attributes.position;

    for (let i = 0; i < lPos.count; i++) {
      const vx = lPos.getX(i);
      const vz = lPos.getZ(i);
      const r = Math.hypot(vx, vz);
      const td = terrainDelta(vx, vz);
      const cf = getCrackFactor(vx, vz);
      if (cf < 1.55 && r < 2.0) {
        // Sit visibly deep inside the fractured rock cracks (~0.45m below the elevated stone lips)
        const poolY = td + 0.28 - smoothstep(0.65, 1.9, r) * 0.14;
        lPos.setY(i, poolY);
      } else {
        lPos.setY(i, td - 0.18);
      }
    }
    liquidGeo.computeVertexNormals();

    const baseEmissive = 0.08;
    const liquidMat = new THREE.MeshStandardMaterial({
      color: '#030405',
      emissive: '#061012',
      emissiveIntensity: baseEmissive,
      roughness: 0.03,
      metalness: 0.72,
    });
    const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    liquidMesh.receiveShadow = true;
    moundRoot.add(liquidMesh);

    // Subtle dark glossy surface ripples across the black crude oil pool
    const ripples: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.09, 0.13, 20),
        new THREE.MeshBasicMaterial({
          color: '#223136',
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.295;
      moundRoot.add(ring);
      ripples.push(ring);
    }

    // 4. Little Animated Pulsing Jet-Black Crude Oil Spurt & Splashing Droplets Erupting Out of the Middle!
    const oilSpurtGroup = new THREE.Group();
    oilSpurtGroup.position.set(0, 0.27, 0);

    // Glossy pitch-black crude oil with a subtle iridescent dark petrol-emerald sheen on the geyser crest
    const spurtCoreMat = new THREE.MeshStandardMaterial({
      color: '#030405',
      emissive: '#08201a',
      emissiveIntensity: 0.2,
      roughness: 0.025,
      metalness: 0.88,
    });

    const coreProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.105, 0.14),
      new THREE.Vector2(0.075, 0.34),
      new THREE.Vector2(0.105, 0.56),
      new THREE.Vector2(0.085, 0.74),
      new THREE.Vector2(0.135, 0.92),
      new THREE.Vector2(0.085, 1.04),
      new THREE.Vector2(0.015, 1.12),
    ];
    const oilCoreMesh = new THREE.Mesh(new THREE.LatheGeometry(coreProfile, 14), spurtCoreMat);
    oilCoreMesh.castShadow = true;
    oilSpurtGroup.add(oilCoreMesh);

    // Frothy bubbling obsidian oil swell collar right where the little spurt erupts from the fissure pool
    const oilCollarMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), spurtCoreMat);
    oilCollarMesh.scale.set(1.15, 0.36, 1.15);
    oilCollarMesh.position.y = 0.03;
    oilSpurtGroup.add(oilCollarMesh);

    // 10 small glistening dark crude oil droplets arcing upward & splashing back into the dark cracks
    const oilDrops: Array<{ mesh: THREE.Mesh; angle: number; speed: number; reach: number; peakH: number; offset: number }> = [];
    const dropGeo = new THREE.SphereGeometry(0.044, 8, 6);
    for (let di = 0; di < 10; di++) {
      const dm = new THREE.Mesh(dropGeo, spurtCoreMat);
      oilSpurtGroup.add(dm);
      oilDrops.push({
        mesh: dm,
        angle: (di / 10) * Math.PI * 2 + (di % 3) * 0.28,
        speed: 0.82 + (di % 4) * 0.15,
        reach: 0.16 + (di % 3) * 0.13,
        peakH: 0.68 + (di % 4) * 0.18,
        offset: di / 10,
      });
    }
    moundRoot.add(oilSpurtGroup);

    // 5. Low-Profile Marathon Survey Stake (OIL + Purity) anchored cleanly on the outer rim
    const stakeX = 2.02;
    const stakeZ = 1.54;
    const stakeGroundY = getTerrainHeight(wx + stakeX, wz + stakeZ) - centerH;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, metalness: 0.6 })
    );
    pole.position.set(stakeX, stakeGroundY + 0.42, stakeZ);
    group.add(pole);

    const signTex = createMarathonPanelTexture({
      bg: '#14171c',
      fg: MARATHON_PALETTE.chalkWhite,
      accent: MARATHON_PALETTE.acidLime,
      code: prof.label,
      subcode: node.purity.toUpperCase(),
    });
    const signPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.04),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    signPlate.position.set(stakeX, stakeGroundY + 0.82, stakeZ);
    signPlate.rotation.y = -0.35;
    group.add(signPlate);

    group.userData.fluidAnim = {
      isGas: false,
      isOil: true,
      phase,
      liquidMesh,
      liquidBaseY: 0,
      liquidMat,
      baseEmissive,
      ripples,
      oilSpurtGroup,
      oilCoreMesh,
      oilCollarMesh,
      oilDrops,
    };

    return group;
  }

  /**
   * Sculpted elevated earthen ground mound split open by a branching fissure crack
   * revealing the glossy colored liquid (Water, Synthetic Crude Oil, etc.) or pressurized gas beneath.
   */
  private createFluidFissureNodeMesh(
    node: ResourceNode,
    prof: {
      rockBase: string;
      oreColor: string;
      metalness: number;
      roughness: number;
      emissive: string;
      badge: string;
      label: string;
      darkSign?: boolean;
    },
    isGas: boolean
  ): THREE.Group {
    if (node.resource === 'fld_crude') {
      return this.createCrudeOilNodeMesh(node, prof);
    }
    const group = new THREE.Group();
    const moundRoot = new THREE.Group();

    // Deterministic per-node organic seed & rotation so each ground fissure looks unique
    const seed = Math.abs((node.gx * 73856093) ^ (node.gz * 19349663)) % 997;
    const phase = (seed % 628) / 100;
    moundRoot.rotation.y = (seed % 360) * (Math.PI / 180);
    group.add(moundRoot);

    // Branching 3-arm + 1-spur tectonic fissure skeleton inside local XZ coordinates
    // [ax, az, bx, bz, halfWidthA, halfWidthB]
    const crackSegments: Array<[number, number, number, number, number, number]> = [
      [0.0, 0.0, 0.4, 0.12, 0.19, 0.115],
      [0.4, 0.12, 0.82, 0.04, 0.115, 0.04],
      [0.0, 0.0, -0.3, 0.36, 0.19, 0.11],
      [-0.3, 0.36, -0.7, 0.58, 0.11, 0.04],
      [0.0, 0.0, -0.24, -0.4, 0.19, 0.11],
      [-0.24, -0.4, -0.52, -0.74, 0.11, 0.04],
      [0.4, 0.12, 0.6, -0.26, 0.095, 0.038],
    ];

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const getCrackFactor = (px: number, pz: number): number => {
      // Central seepage chamber where all cracks converge
      let minFactor = Math.hypot(px, pz) / 0.27;
      for (const [ax, az, bx, bz, wa, wb] of crackSegments) {
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
        const cx = ax + dx * t;
        const cz = az + dz * t;
        const dist = Math.hypot(px - cx, pz - cz);
        const halfW = wa + (wb - wa) * t;
        const f = dist / halfW;
        if (f < minFactor) minFactor = f;
      }
      return minFactor;
    };

    const getBaseMoundY = (vx: number, vz: number): number => {
      const r = Math.hypot(vx, vz);
      const nr = Math.min(1, r / 1.56);
      const bell = Math.pow(Math.max(0, 1 - nr * nr), 1.45);
      const ang = Math.atan2(vz, vx);
      const lump =
        1 +
        0.11 * Math.sin(ang * 3 + phase) +
        0.065 * Math.cos(ang * 5 - phase * 1.3);
      return -0.045 + 0.44 * bell * lump;
    };

    // 1. Sculpted Elevated Ground Mound with Deep Carved Crack Channel
    const moundGeo = new THREE.PlaneGeometry(3.2, 3.2, 44, 44);
    moundGeo.rotateX(-Math.PI / 2);
    const mPos = moundGeo.attributes.position;
    const mColors = new Float32Array(mPos.count * 3);

    // Note: vertexColors multiply against createNaturalTerrainTexture(), so use bright terrain-matched
    // tint values (matching createSculptedTerrainMesh) so the mound reads clearly in daylight!
    const colTurf = new THREE.Color('#cfdcc2');
    const colSoil = new THREE.Color('#c2bfa6');
    const colWetRock = new THREE.Color('#747b7e');
    const colFluidTint = new THREE.Color(node.resource === 'fld_crude' ? '#8b5cf6' : prof.oreColor);
    const colRimStain = colWetRock.clone().lerp(colFluidTint, 0.24);
    const colWallGlow = new THREE.Color('#3b4248').lerp(new THREE.Color(prof.emissive), 0.36);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < mPos.count; i++) {
      const vx = mPos.getX(i);
      const vz = mPos.getZ(i);
      const r = Math.hypot(vx, vz);
      const baseY = getBaseMoundY(vx, vz);
      const cf = getCrackFactor(vx, vz);

      let vy = baseY;
      if (cf < 1.08) {
        // Carve steep rocky fissure walls straight down into the mound
        const wallT = smoothstep(0.58, 1.08, cf);
        const floorY = 0.055;
        vy = floorY + (baseY - floorY) * wallT;
      } else if (cf < 1.7 && r < 1.3) {
        // Slightly heaved fractured earth lip bordering the crack
        const lipWave = Math.sin(((cf - 1.08) / 0.62) * Math.PI);
        vy = baseY + 0.055 * lipWave * Math.max(0, 1 - r / 1.3);
      }
      mPos.setY(i, vy);

      // Blend mossy Tau Ceti turf at the outer skirt -> earthy stone -> wet stained fissure lip
      if (cf < 1.02) {
        tmpCol.copy(colWallGlow);
      } else if (cf < 1.55) {
        const t = smoothstep(1.02, 1.55, cf);
        tmpCol.copy(colRimStain).lerp(colSoil, t);
      } else {
        const slopeT = smoothstep(0.55, 1.35, r);
        tmpCol.copy(colSoil).lerp(colTurf, slopeT);
      }
      mColors[i * 3] = tmpCol.r;
      mColors[i * 3 + 1] = tmpCol.g;
      mColors[i * 3 + 2] = tmpCol.b;
    }

    moundGeo.setAttribute('color', new THREE.BufferAttribute(mColors, 3));
    moundGeo.computeVertexNormals();

    const terrainTex = createNaturalTerrainTexture();
    const moundMat = new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.05,
    });
    const moundMesh = new THREE.Mesh(moundGeo, moundMat);
    moundMesh.castShadow = true;
    moundMesh.receiveShadow = true;
    moundRoot.add(moundMesh);

    // 2. Resource-Colored Liquid / Gas Surface Seated Inside the Cracked Fissure
    const liquidGeo = new THREE.PlaneGeometry(2.4, 2.4, 42, 42);
    liquidGeo.rotateX(-Math.PI / 2);
    const lPos = liquidGeo.attributes.position;

    for (let i = 0; i < lPos.count; i++) {
      const vx = lPos.getX(i);
      const vz = lPos.getZ(i);
      const cf = getCrackFactor(vx, vz);
      const baseY = getBaseMoundY(vx, vz);

      if (cf < 1.18) {
        // Sit visibly recessed inside the carved crack, always cleanly below the fractured mound lip
        const surfaceY = Math.max(0.085, Math.min(0.245, baseY - 0.075));
        lPos.setY(i, surfaceY);
      } else {
        // Tuck cleanly beneath the earthen mound outside the crack (zero poke-through)
        lPos.setY(i, -0.07);
      }
    }
    liquidGeo.computeVertexNormals();

    // Rich resource-specific fluid shader appearance so Water, Crude Oil, and Cryo-N2 read unmistakably
    const isOil = node.resource === 'fld_crude';
    const isWater = node.resource === 'fld_coolant';
    const liquidColor = isOil ? '#231136' : isWater ? '#38bdf8' : prof.oreColor;
    const liquidEmissive = isOil ? '#7e22ce' : isWater ? '#0284c7' : prof.emissive;
    const baseEmissive = isGas ? 0.95 : isOil ? 0.85 : isWater ? 0.72 : 0.7;

    const liquidMat = new THREE.MeshStandardMaterial({
      color: liquidColor,
      emissive: liquidEmissive,
      emissiveIntensity: baseEmissive,
      roughness: isGas ? 0.14 : isOil ? 0.04 : 0.07,
      metalness: isOil ? 0.74 : isGas ? 0.2 : 0.14,
    });
    const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    liquidMesh.receiveShadow = true;
    moundRoot.add(liquidMesh);

    // 3. Subtle Fractured Earth/Crust Rim Plates Tilted Outward Along the Fissure Lips
    const crustMat = new THREE.MeshStandardMaterial({
      color: '#5c6055',
      roughness: 0.88,
      metalness: 0.06,
    });
    const crustRimShards: Array<[number, number, number, number]> = [
      [0.34, 0.34, 0.21, 0.4],
      [-0.48, 0.18, 0.2, 1.9],
      [-0.08, -0.42, 0.19, 3.2],
      [0.42, -0.18, 0.17, -0.9],
      [-0.44, -0.34, 0.18, 2.5],
      [0.06, 0.42, 0.17, 1.1],
    ];
    for (const [sx, sz, sr, srot] of crustRimShards) {
      const shard = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 0), crustMat);
      const sy = Math.max(0.14, getBaseMoundY(sx, sz) - 0.02);
      shard.scale.set(1.25, 0.32, 0.82);
      shard.position.set(sx, sy, sz);
      // Tilt slightly outward away from the central fissure
      const outAng = Math.atan2(sz, sx);
      shard.rotation.set(Math.sin(outAng) * 0.28, srot, -Math.cos(outAng) * 0.28);
      shard.castShadow = true;
      shard.receiveShadow = true;
      moundRoot.add(shard);
    }

    // 4. Subtle Living Seepage Ripples (Liquids) or Rising Cryo-Vapor Rings (Gas)
    const ripples: THREE.Mesh[] = [];
    const rippleColor = isOil ? '#c084fc' : prof.badge;
    if (isGas) {
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.2, 0.032, 8, 18),
          new THREE.MeshBasicMaterial({
            color: rippleColor,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.28 + i * 0.4;
        moundRoot.add(ring);
        ripples.push(ring);
      }
    } else {
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.08, 0.125, 20),
          new THREE.MeshBasicMaterial({
            color: rippleColor,
            transparent: true,
            opacity: 0.48,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.26;
        moundRoot.add(ring);
        ripples.push(ring);
      }
    }

    // 5. Offset Marathon Survey Stake (H2O / OIL / N2 + Purity) on the mound's outer shoulder
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, metalness: 0.6 })
    );
    pole.position.set(1.02, 0.42, 0.92);
    group.add(pole);

    const signTex = createMarathonPanelTexture({
      bg: prof.oreColor,
      fg: prof.darkSign ? MARATHON_PALETTE.chalkWhite : MARATHON_PALETTE.carbon,
      accent: MARATHON_PALETTE.carbon,
      code: prof.label,
      subcode: node.purity.toUpperCase(),
    });
    const signPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.04),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    signPlate.position.set(1.02, 0.82, 0.92);
    signPlate.rotation.y = -0.35;
    group.add(signPlate);

    group.userData.fluidAnim = {
      isGas,
      phase,
      liquidMesh,
      liquidBaseY: 0,
      liquidMat,
      baseEmissive,
      ripples,
    };

    return group;
  }

  /**
   * Builds Satisfactory × Marathon 3D architectural building blocks:
   * - `foundation` (2m×1m×2m ribbed dark concrete deck with carbon trim)
   * - `ramp` (26.6° ribbed metallic incline ramp with bright perforated side treads)
   * - `glass_foundation` (steel-framed observation deck with translucent glass & amber underside trusses)
   * - `wall` (2m×2m×0.24m bold amber-orange factory perimeter wall)
   * - `window_wall` (2m×2m×0.20m dark-mullioned panoramic glass wall)
   * - `ramp_wall` (2m×1m sloped amber-orange side wedge + angled glass railing)
   */
  private createStructureMesh(type: StructureType, mirrorX = false): THREE.Group {
    const root = new THREE.Group();
    const inner = this.buildStructureMeshCanonical(type, mirrorX);
    inner.scale.setScalar(STRUCTURE_SPAN_TILES);
    root.add(inner);
    if (inner.userData.doorRig) {
      root.userData.doorRig = inner.userData.doorRig;
    }
    return root;
  }

  /**
   * Builds each architectural block in canonical unit-grid coordinates (2m × 1m floors/ramps,
   * 2m × 2m walls/windows/blast doors/armored glass fences), then uniformly scaled ×2 by
   * `createStructureMesh` into monumental 4m × 4m × 2m decks and 4m × 4m walls!
   */
  private buildStructureMeshCanonical(type: StructureType, mirrorX = false): THREE.Group {
    const FLOOR_HEIGHT = 1.0;
    const WALL_HEIGHT = 2.0;
    const FENCE_HEIGHT = 2.0;
    const group = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({
      map: createMarathonDeckTexture(),
      color: '#aeb6bf',
      roughness: 0.78,
      metalness: 0.14,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#222831',
      roughness: 0.52,
      metalness: 0.52,
    });
    const ribSteelMat = new THREE.MeshStandardMaterial({
      color: '#343c47',
      roughness: 0.62,
      metalness: 0.42,
    });
    const treadMat = new THREE.MeshStandardMaterial({
      color: '#8f9aa6',
      roughness: 0.42,
      metalness: 0.68,
    });
    const amberWallMat = new THREE.MeshStandardMaterial({
      color: '#eba33a',
      roughness: 0.46,
      metalness: 0.16,
    });
    const amberTrimMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.44,
      metalness: 0.25,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#9ad0ec',
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.18,
      reflectivity: 0.85,
      side: THREE.DoubleSide,
    });

    if (type === 'foundation') {
      // =========================================================================
      // AR-01 FOUNDATION DECK (TRAXUS) — 2m × 1m × 2m Marathon Graphic Realism Slab
      // Matches Architectural Refresh Concept Catalog:
      //  - Matte slate poly-concrete top deck (#525b66) with 4 recessed chalk-white
      //    ceramic corner alignment pads ("+"), brushed-steel center expansion seam,
      //    flush matte-carbon perimeter frame, and 4 subtle acid-lime top-corner tabs
      //  - All 4 vertical sides feature a recessed Chalk-White Swiss fascia strip
      //    ("AR-01", "+ TRAXUS // DECK", diagonal hazard slashes) over a ribbed
      //    matte-carbon structural skirt & bottom interlocking plinth rail
      //  - Chunky rounded glossy Acid-Lime (#b8e617) molded polymer corner bumpers
      //    wrapped in black rubber cinch bands at all 4 vertical corners
      // =========================================================================
      const arCarbonMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.carbon,
        roughness: 0.48,
        metalness: 0.36,
      });
      const arDarkRubberMat = new THREE.MeshStandardMaterial({
        color: '#0e1116',
        roughness: 0.84,
        metalness: 0.1,
      });
      const arRibMat = new THREE.MeshStandardMaterial({
        color: '#252c36',
        roughness: 0.46,
        metalness: 0.54,
      });
      const arLimeMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        roughness: 0.22,
        metalness: 0.08,
      });
      const arTopMat = new THREE.MeshStandardMaterial({
        map: createFoundationTopTexture(),
        roughness: 0.72,
        metalness: 0.16,
      });
      const arFasciaMat = new THREE.MeshStandardMaterial({
        map: createFoundationSideFasciaTexture(),
        roughness: 0.3,
        metalness: 0.08,
      });

      // 1. Solid inner matte-carbon structural core (strictly inside 2.0m bounds so sides sit in crisp 3D relief)
      const core = new THREE.Mesh(new THREE.BoxGeometry(1.92, FLOOR_HEIGHT - 0.08, 1.92), arCarbonMat);
      core.position.y = (FLOOR_HEIGHT - 0.08) * 0.5;
      core.castShadow = true;
      core.receiveShadow = true;
      group.add(core);

      // 2. Flush walkable slate poly-concrete top deck (top dead-flush at y = FLOOR_HEIGHT = 1.00m)
      const topPlate = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 1.86), arTopMat);
      topPlate.position.y = FLOOR_HEIGHT - 0.03;
      topPlate.receiveShadow = true;
      group.add(topPlate);

      // Flush matte-carbon anodized perimeter frame rails wrapping all 4 top deck edges
      for (const s of [-0.96, 0.96]) {
        const railX = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.01, 0.095, 0.078), arCarbonMat);
        railX.position.set(0, FLOOR_HEIGHT - 0.048, s);
        railX.receiveShadow = true;
        group.add(railX);

        const railZ = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.095, TILE_SIZE - 0.01), arCarbonMat);
        railZ.position.set(s, FLOOR_HEIGHT - 0.048, 0);
        railZ.receiveShadow = true;
        group.add(railZ);
      }

      // 4 crisp Acid-Lime top-corner alignment micro-pads flush on the upper deck perimeter
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const topTab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.14), arLimeMat);
          topTab.position.set(sx * 0.915, FLOOR_HEIGHT - 0.004, sz * 0.915);
          group.add(topTab);
        }
      }

      // 3. All 4 sculpted vertical side faces (upper Swiss fascia + ribbed matte-carbon lower skirt + bottom plinth)
      for (let fi = 0; fi < 4; fi++) {
        const face = new THREE.Group();
        face.rotation.y = fi * (Math.PI / 2);

        // Upper recessed Swiss graphic fascia housing & crisp AR-01 / + TRAXUS // DECK banner
        const fasciaBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 0.055), arDarkRubberMat);
        fasciaBack.position.set(0, 0.67, 0.958);
        face.add(fasciaBack);

        const fasciaPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.39), arFasciaMat);
        fasciaPlate.position.set(0, 0.67, 0.988);
        face.add(fasciaPlate);

        // Lower recessed structural rib bay with 5 vertical steel reinforcement ribs
        for (const rx of [-0.64, -0.32, 0, 0.32, 0.64]) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.35, 0.055), arRibMat);
          rib.position.set(rx, 0.275, 0.965);
          rib.castShadow = true;
          rib.receiveShadow = true;
          face.add(rib);
        }

        // Horizontal structural divider bar between upper fascia and lower ribbed skirt
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.045, 0.055), arRibMat);
        midRail.position.set(0, 0.455, 0.968);
        face.add(midRail);

        // Flush interlocking bottom steel plinth flange (clean shadow seam when stacked multi-story)
        const baseFlange = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.085, 0.06), arDarkRubberMat);
        baseFlange.position.set(0, 0.0425, 0.965);
        face.add(baseFlange);

        group.add(face);
      }

      // 4. Chunky glossy Acid-Lime molded polymer corner bumpers & matte-carbon corner pillars at all 4 corners
      const botBumperGeo = createRoundedBoxGeometry(0.145, 0.165, 0.145, 0.036, 2);
      const topBumperGeo = createRoundedBoxGeometry(0.145, 0.115, 0.145, 0.03, 2);
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const cxCorner = sx * 0.925;
          const czCorner = sz * 0.925;

          // Matte-carbon vertical corner bumper spine
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.56, 0.135), arCarbonMat);
          col.position.set(cxCorner, 0.52, czCorner);
          group.add(col);

          // Lower glossy Acid-Lime molded corner bumper pod + black rubber cinch collar
          const botPod = new THREE.Mesh(botBumperGeo, arLimeMat);
          botPod.position.set(cxCorner, 0.155, czCorner);
          botPod.castShadow = true;
          group.add(botPod);

          const cinch = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.032, 0.152), arDarkRubberMat);
          cinch.position.set(cxCorner, 0.245, czCorner);
          group.add(cinch);

          // Upper glossy Acid-Lime molded corner bumper cap
          const topPod = new THREE.Mesh(topBumperGeo, arLimeMat);
          topPod.position.set(cxCorner, 0.86, czCorner);
          topPod.castShadow = true;
          group.add(topPod);
        }
      }

      return group;
    }

    if (type === 'ramp') {
      // =========================================================================
      // AR-02 RAMP BLOCK (TRAXUS) — 2m × 1m × 2m (26.57° Incline) Marathon Graphic Realism
      // Matches Architectural Refresh Concept Catalog:
      //  - Solid matte-carbon right-triangle wedge rising from y=0 at +Z to y=1.0 at -Z
      //  - Sloped walkable top deck: matte slate poly-concrete center tread with horizontal
      //    expansion ribs + bright perforated brushed-aluminum side traction grates +
      //    sleek glossy Acid-Lime (#b8e617) molded polymer side curb rails
      //  - Triangular side faces with recessed structural truss ribs, sloped Chalk-White
      //    Swiss graphic fascia ("AR-02" + hazard slashes + "+ TRAXUS // RAMP"), and
      //    glossy Acid-Lime corner bumper caps matching AR-01 foundations seamlessly
      // =========================================================================
      const arCarbonMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.carbon,
        roughness: 0.48,
        metalness: 0.36,
      });
      const arDarkRubberMat = new THREE.MeshStandardMaterial({
        color: '#0e1116',
        roughness: 0.84,
        metalness: 0.1,
      });
      const arRibMat = new THREE.MeshStandardMaterial({
        color: '#252c36',
        roughness: 0.46,
        metalness: 0.54,
      });
      const arLimeMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        roughness: 0.22,
        metalness: 0.08,
      });
      const arRampDeckMat = new THREE.MeshStandardMaterial({
        map: createRampDeckTexture(),
        roughness: 0.58,
        metalness: 0.28,
      });
      const arRampSideMat = new THREE.MeshStandardMaterial({
        map: createRampSideFasciaTexture(),
        roughness: 0.3,
        metalness: 0.08,
      });

      // 1. Solid inner matte-carbon triangular chassis wedge (strictly recessed slightly for 3D side relief)
      const wedgeShape = new THREE.Shape();
      wedgeShape.moveTo(-0.98, 0);
      wedgeShape.lineTo(0.98, 0);
      wedgeShape.lineTo(0.98, FLOOR_HEIGHT - 0.06);
      wedgeShape.closePath();
      const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
        depth: TILE_SIZE - 0.08,
        bevelEnabled: false,
      });
      wedgeGeo.rotateY(Math.PI / 2);
      wedgeGeo.translate(-(TILE_SIZE - 0.08) * 0.5, 0, 0);
      const wedge = new THREE.Mesh(wedgeGeo, arCarbonMat);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      group.add(wedge);

      // 2. Sloped walkable ramp deck + bright perforated aluminum side grates + glossy Acid-Lime curb rails
      const slopeLen = Math.hypot(TILE_SIZE, FLOOR_HEIGHT);
      const slopeGroup = new THREE.Group();
      slopeGroup.position.set(0, FLOOR_HEIGHT * 0.5, 0);
      slopeGroup.rotation.x = RAMP_PITCH_RAD;

      // Primary textured sloped ramp deck (slate poly-concrete center + perforated aluminum grates!)
      const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.14, 0.075, slopeLen), arRampDeckMat);
      mainDeck.position.set(0, -0.0375, 0);
      mainDeck.castShadow = true;
      mainDeck.receiveShadow = true;
      slopeGroup.add(mainDeck);

      // Flush dark matte-carbon outer structural slope beams & sleek glossy Acid-Lime side curb rails
      for (const sxSign of [-1, 1] as const) {
        const outerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, slopeLen), arCarbonMat);
        outerBeam.position.set(sxSign * 0.96, -0.048, 0);
        outerBeam.castShadow = true;
        slopeGroup.add(outerBeam);

        // Signature glossy Acid-Lime molded polymer curb rail running flush along the ramp edge
        const limeCurb = new THREE.Mesh(
          createRoundedBoxGeometry(0.068, 0.048, slopeLen - 0.06, 0.014, 2),
          arLimeMat
        );
        limeCurb.position.set(sxSign * 0.945, 0.012, 0);
        limeCurb.castShadow = true;
        slopeGroup.add(limeCurb);
      }

      // Low-profile horizontal dark-steel tactile expansion ribs across the slope
      for (const rz of [-0.56, 0, 0.56]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.16, 0.016, 0.042), arDarkRubberMat);
        bar.position.set(0, 0.002, rz);
        slopeGroup.add(bar);
      }
      group.add(slopeGroup);

      // 3. Sculpted triangular side faces (-X left and +X right): truss ribs, sloped AR-02 Swiss fascia, plinth & corner pods
      for (const sideSign of [-1, 1] as const) {
        const sideX = sideSign * 0.968;

        // Bottom interlocking dark plinth rail along the base of the wedge
        const baseRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 1.94), arDarkRubberMat);
        baseRail.position.set(sideX, 0.0425, 0);
        group.add(baseRail);

        // Vertical structural steel truss ribs stepping up cleanly under the 26.6° ramp hypotenuse
        const ribSpecs: Array<{ z: number; h: number }> = [
          { z: -0.72, h: 0.72 },
          { z: -0.36, h: 0.55 },
          { z: 0.0, h: 0.38 },
          { z: 0.36, h: 0.22 },
        ];
        for (const r of ribSpecs) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, r.h, 0.105), arRibMat);
          rib.position.set(sideX, 0.08 + r.h * 0.5, r.z);
          rib.castShadow = true;
          group.add(rib);
        }

        // Angled Chalk-White Swiss graphic fascia plate ("AR-02" + hazard slashes + "+ TRAXUS // RAMP")
        // Mounted cleanly inside the upper-mid triangle parallel to the 26.6° incline (clear of outerBeam!)
        const fasciaPivot = new THREE.Group();
        fasciaPivot.position.set(sideSign * 0.985, 0.44, -0.38);
        fasciaPivot.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        fasciaPivot.rotation.z = sideSign > 0 ? RAMP_PITCH_RAD : -RAMP_PITCH_RAD;

        const fasciaBack = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.25, 0.03), arDarkRubberMat);
        fasciaBack.position.z = -0.01;
        fasciaPivot.add(fasciaBack);

        const fasciaDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.225), arRampSideMat);
        fasciaDecal.position.z = 0.008;
        fasciaPivot.add(fasciaDecal);
        group.add(fasciaPivot);
      }

      // 4. Rear vertical face (z = -0.968, 1m tall back of wedge) with vertical ribs matching AR-01
      const rearBase = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.085, 0.055), arDarkRubberMat);
      rearBase.position.set(0, 0.0425, -0.968);
      group.add(rearBase);
      for (const rx of [-0.64, -0.32, 0, 0.32, 0.64]) {
        const rearRib = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.78, 0.055), arRibMat);
        rearRib.position.set(rx, 0.48, -0.968);
        group.add(rearRib);
      }

      // 5. Glossy Acid-Lime molded corner bumper caps at high-heel (-Z) & low-toe (+Z) corners (matches AR-01!)
      const heelBotGeo = createRoundedBoxGeometry(0.14, 0.16, 0.14, 0.035, 2);
      const heelTopGeo = createRoundedBoxGeometry(0.14, 0.11, 0.14, 0.03, 2);
      const toeGeo = createRoundedBoxGeometry(0.13, 0.095, 0.13, 0.025, 2);
      for (const sx of [-1, 1] as const) {
        const cxCorner = sx * 0.925;
        // High-end (-Z) lower & upper Acid-Lime corner pods
        const hBot = new THREE.Mesh(heelBotGeo, arLimeMat);
        hBot.position.set(cxCorner, 0.15, -0.925);
        hBot.castShadow = true;
        group.add(hBot);

        const hCinch = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.03, 0.148), arDarkRubberMat);
        hCinch.position.set(cxCorner, 0.24, -0.925);
        group.add(hCinch);

        const hTop = new THREE.Mesh(heelTopGeo, arLimeMat);
        hTop.position.set(cxCorner, 0.855, -0.925);
        hTop.castShadow = true;
        group.add(hTop);

        // Low-end (+Z) toe corner bumper tab
        const toePod = new THREE.Mesh(toeGeo, arLimeMat);
        toePod.position.set(cxCorner, 0.055, 0.925);
        toePod.castShadow = true;
        group.add(toePod);
      }

      return group;
    }

    if (type === 'glass_foundation') {
      // =========================================================================
      // AR-03 GLASS FOUNDATION (CYBERACME) — 2m × 1m × 2m Observation Skybridge Deck
      // Matches Architectural Refresh Concept Catalog:
      //  - Matte-carbon anodized upper perimeter fascia beams ("AR-03 // OPTIC DECK",
      //    "+ CYBERACME", Bio-Teal & Hot-Magenta trim) framing a crisp 2×2 mullion grid
      //  - Flush crystal-clear cyan-tinted armored glass slab with etched corner optical
      //    measurement brackets & "+" registration marks (top dead-flush at y = 1.00m)
      //  - Open see-through sculpted structural underside trusses in Glossy Bio-Teal
      //    (#15d4b6) polymer and Chalk-White (#eceff2) diagonal braces, clamped with
      //    Hot-Magenta (#eb3678) rubber gasket collars & exposed brushed-chrome bolts
      // =========================================================================
      const arCarbonMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.carbon,
        roughness: 0.44,
        metalness: 0.44,
      });
      const arDarkRubberMat = new THREE.MeshStandardMaterial({
        color: '#0e1116',
        roughness: 0.84,
        metalness: 0.1,
      });
      const arTealMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.bioTeal,
        roughness: 0.2,
        metalness: 0.12,
      });
      const arWhiteMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.chalkWhite,
        roughness: 0.26,
        metalness: 0.08,
      });
      const arMagentaMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.magenta,
        roughness: 0.24,
        metalness: 0.1,
      });
      const arChromeMat = new THREE.MeshStandardMaterial({
        color: '#d4dde8',
        roughness: 0.24,
        metalness: 0.8,
      });
      const arGlassDeckMat = new THREE.MeshPhysicalMaterial({
        map: createGlassDeckEtchTexture(),
        color: '#b8e6ff',
        transparent: true,
        opacity: 0.88,
        roughness: 0.06,
        metalness: 0.12,
        reflectivity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const arGlassFasciaMat = new THREE.MeshStandardMaterial({
        map: createGlassFoundationFasciaTexture(),
        roughness: 0.34,
        metalness: 0.22,
      });

      // 1. Heavy matte-carbon upper structural perimeter fascia beams (y = 0.72..1.00m) + 2×2 cross mullions
      const beamH = 0.28;
      const beamY = FLOOR_HEIGHT - beamH * 0.5;
      for (const s of [-0.935, 0.935]) {
        const beamX = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.01, beamH, 0.125), arCarbonMat);
        beamX.position.set(0, beamY, s);
        beamX.castShadow = true;
        beamX.receiveShadow = true;
        group.add(beamX);

        const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.125, beamH, TILE_SIZE - 0.01), arCarbonMat);
        beamZ.position.set(s, beamY, 0);
        beamZ.castShadow = true;
        beamZ.receiveShadow = true;
        group.add(beamZ);
      }

      // Crisp 2×2 inner anodized cross-mullions supporting the 4 armored glass panes
      const mullionX = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.24, 0.11, 0.075), arCarbonMat);
      mullionX.position.set(0, FLOOR_HEIGHT - 0.065, 0);
      group.add(mullionX);
      const mullionZ = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, TILE_SIZE - 0.24), arCarbonMat);
      mullionZ.position.set(0, FLOOR_HEIGHT - 0.065, 0);
      group.add(mullionZ);

      // Center chrome hub cap at the 2×2 mullion intersection (with subtle Hot-Magenta gasket collar below)
      const centerHub = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.16), arCarbonMat);
      centerHub.position.set(0, FLOOR_HEIGHT - 0.08, 0);
      group.add(centerHub);
      const centerMagenta = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.18), arMagentaMat);
      centerMagenta.position.set(0, FLOOR_HEIGHT - 0.155, 0);
      group.add(centerMagenta);

      // Flush tempered optical glass top slab (top surface dead-flush at y = 1.00m)
      const glassTop = new THREE.Mesh(new THREE.PlaneGeometry(TILE_SIZE - 0.24, TILE_SIZE - 0.24), arGlassDeckMat);
      glassTop.rotation.x = -Math.PI / 2;
      glassTop.position.set(0, FLOOR_HEIGHT - 0.012, 0);
      group.add(glassTop);

      // 2. All 4 sculpted sides: CYBERACME Swiss fascia strip + Glossy Bio-Teal angled corner gussets + open truss window
      const gussetShape = new THREE.Shape();
      gussetShape.moveTo(0, 0);
      gussetShape.lineTo(0.68, 0);
      gussetShape.lineTo(0.68, 0.16);
      gussetShape.lineTo(0.22, 0.62);
      gussetShape.lineTo(0, 0.62);
      gussetShape.closePath();
      const sideGussetGeo = new THREE.ExtrudeGeometry(gussetShape, {
        depth: 0.085,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.014,
        bevelSegments: 2,
      });
      sideGussetGeo.translate(0, 0, -0.0425);

      for (let fi = 0; fi < 4; fi++) {
        const face = new THREE.Group();
        face.rotation.y = fi * (Math.PI / 2);

        // Crisp "AR-03 // OPTIC DECK" Swiss graphic fascia plaque mounted flush on the upper carbon beam
        const fascia = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.255), arGlassFasciaMat);
        fascia.position.set(0, beamY, 0.999);
        face.add(fascia);

        // Left & Right sculpted Glossy Bio-Teal diagonal corner gusset brackets beneath the upper beam
        const leftG = new THREE.Mesh(sideGussetGeo, arTealMat);
        leftG.position.set(-0.92, 0.08, 0.91);
        leftG.castShadow = true;
        face.add(leftG);

        const rightG = new THREE.Mesh(sideGussetGeo, arTealMat);
        rightG.scale.x = -1;
        rightG.position.set(0.92, 0.08, 0.91);
        rightG.castShadow = true;
        face.add(rightG);

        // Chalk-White inner diagonal truss struts framing the open architectural truss window
        for (const sSign of [-1, 1] as const) {
          const whiteBrace = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.075, 0.09), arWhiteMat);
          whiteBrace.position.set(sSign * 0.42, 0.42, 0.89);
          whiteBrace.rotation.z = sSign * 0.72;
          whiteBrace.castShadow = true;
          face.add(whiteBrace);

          // Exposed brushed-chrome mounting bolts on the bio-teal gusset cheeks
          for (const [bx, by] of [
            [sSign * 0.84, 0.62],
            [sSign * 0.84, 0.2],
            [sSign * 0.36, 0.16],
          ]) {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 6), arChromeMat);
            bolt.rotation.x = Math.PI / 2;
            bolt.position.set(bx, by, 0.96);
            face.add(bolt);
          }
        }

        // Sleek matte-carbon lower horizontal edge tie-beam (with Hot-Magenta center lock tab)
        const botBeam = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.1), arCarbonMat);
        botBeam.position.set(0, 0.04, 0.92);
        face.add(botBeam);

        const botAccent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.115), arMagentaMat);
        botAccent.position.set(0, 0.045, 0.92);
        face.add(botAccent);

        group.add(face);
      }

      // 3. Underside interior X-truss beams (Chalk-White + Bio-Teal sleeves) visible right through the glass top!
      const diagLen = Math.hypot(1.56, 1.56);
      for (const rotY of [Math.PI / 4, -Math.PI / 4]) {
        const underWhite = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.085, 0.095), arWhiteMat);
        underWhite.position.set(0, 0.56, 0);
        underWhite.rotation.y = rotY;
        underWhite.castShadow = true;
        group.add(underWhite);

        const underTeal = new THREE.Mesh(new THREE.BoxGeometry(diagLen * 0.56, 0.105, 0.115), arTealMat);
        underTeal.position.set(0, 0.56, 0);
        underTeal.rotation.y = rotY;
        group.add(underTeal);
      }

      // 4. Corner vertical structural columns with Glossy Bio-Teal bumper pods & Hot-Magenta gasket rings
      const tealCornerGeo = createRoundedBoxGeometry(0.145, 0.15, 0.145, 0.032, 2);
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const cxCorner = sx * 0.925;
          const czCorner = sz * 0.925;

          const post = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.68, 0.125), arCarbonMat);
          post.position.set(cxCorner, 0.38, czCorner);
          group.add(post);

          const footCap = new THREE.Mesh(tealCornerGeo, arTealMat);
          footCap.position.set(cxCorner, 0.115, czCorner);
          footCap.castShadow = true;
          group.add(footCap);

          const gasket = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.032, 0.152), arMagentaMat);
          gasket.position.set(cxCorner, 0.705, czCorner);
          group.add(gasket);

          // Tiny flush Bio-Teal top corner alignment pad matching AR-01's corner rhythm
          const topCornerPad = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.016, 0.13), arTealMat);
          topCornerPad.position.set(sx * 0.92, FLOOR_HEIGHT - 0.004, sz * 0.92);
          group.add(topCornerPad);

          const botRubber = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), arDarkRubberMat);
          botRubber.position.set(cxCorner, 0.02, czCorner);
          group.add(botRubber);
        }
      }

      return group;
    }

    if (type === 'wall') {
      // =========================================================================
      // AR-04 FACTORY WALL (TRAXUS) — 2m × 2m × 0.24m Marathon Graphic Realism Armor Wall
      // Matches Architectural Refresh Concept Catalog (Page 1 & Page 2):
      //  - Heavy matte-carbon (#14181f) top coping beam, bolted bottom plinth rail,
      //    and ribbed black rubber vertical expansion gasket seams on both edges
      //  - Upper recessed Chalk-White ceramic Swiss fascia ("AR-04", "+ TRAXUS // WALL",
      //    diagonal hazard slashes, dot-matrix cluster) with sculpted Glossy Acid-Lime
      //    (#b8e617) recessed corner lock-tab in the upper-left corner
      //  - Lower sculpted vertical fluted Glossy Signal-Orange (#ea6c12) & matte-carbon
      //    structural armor ribs on both sides so interiors & exteriors look iconic
      // =========================================================================
      const zEdge = -(TILE_SIZE * 0.5 - 0.12);
      const arCarbonMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.carbon,
        roughness: 0.48,
        metalness: 0.38,
      });
      const arDarkRubberMat = new THREE.MeshStandardMaterial({
        color: '#0e1116',
        roughness: 0.85,
        metalness: 0.1,
      });
      const arRibCarbonMat = new THREE.MeshStandardMaterial({
        color: '#202630',
        roughness: 0.44,
        metalness: 0.5,
      });
      const arOrangeMat = new THREE.MeshStandardMaterial({
        color: '#ea6c12',
        roughness: 0.24,
        metalness: 0.14,
      });
      const arLimeMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        roughness: 0.2,
        metalness: 0.08,
      });
      const arWhiteMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.chalkWhite,
        roughness: 0.28,
        metalness: 0.06,
      });
      const arChromeMat = new THREE.MeshStandardMaterial({
        color: '#cfd8e3',
        roughness: 0.26,
        metalness: 0.78,
      });
      const arWallFasciaMat = new THREE.MeshStandardMaterial({
        map: createFactoryWallFasciaTexture(),
        roughness: 0.28,
        metalness: 0.06,
      });

      // 1. Solid inner matte-carbon armor wall core (2.0m × 2.0m × 0.18m)
      const wallCore = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.06, WALL_HEIGHT - 0.12, 0.17), arCarbonMat);
      wallCore.position.set(0, WALL_HEIGHT * 0.5, zEdge);
      wallCore.castShadow = true;
      wallCore.receiveShadow = true;
      group.add(wallCore);

      // Heavy matte-carbon bottom bolted plinth rail & top coping beam (stackable multi-story seam)
      const baseBeam = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.15, 0.25), arCarbonMat);
      baseBeam.position.set(0, 0.075, zEdge);
      baseBeam.castShadow = true;
      baseBeam.receiveShadow = true;
      group.add(baseBeam);

      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.14, 0.25), arCarbonMat);
      topBeam.position.set(0, WALL_HEIGHT - 0.07, zEdge);
      topBeam.castShadow = true;
      topBeam.receiveShadow = true;
      group.add(topBeam);

      // Horizontal structural belt beam separating upper Chalk-White fascia & lower fluted Signal-Orange bay
      const midBeam = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.08, 0.075, 0.235), arRibCarbonMat);
      midBeam.position.set(0, 1.19, zEdge);
      midBeam.castShadow = true;
      group.add(midBeam);

      // 2. Ribbed black rubber vertical expansion gasket seams down BOTH left & right outer edges
      for (const sx of [-1, 1] as const) {
        const edgePost = new THREE.Mesh(new THREE.BoxGeometry(0.095, WALL_HEIGHT - 0.24, 0.235), arCarbonMat);
        edgePost.position.set(sx * 0.952, WALL_HEIGHT * 0.5, zEdge);
        edgePost.castShadow = true;
        group.add(edgePost);

        // Molded horizontal rubber expansion gasket ribs along outer side edge
        for (let gi = 0; gi < 9; gi++) {
          const gy = 0.24 + gi * 0.19;
          const gRib = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.255), arDarkRubberMat);
          gRib.position.set(sx * 0.985, gy, zEdge);
          group.add(gRib);
        }
      }

      // 3. Sculpted Dual-Side Hero Armor Faces (front -Z outward & rear +Z inward so wall looks iconic from both sides!)
      const orangeRibGeo = createRoundedBoxGeometry(0.285, 0.98, 0.058, 0.018, 2);
      const limeTabGeo = createRoundedBoxGeometry(0.155, 0.22, 0.036, 0.014, 2);

      for (const faceSign of [-1, 1] as const) {
        const faceGroup = new THREE.Group();
        faceGroup.position.set(0, 0, zEdge);
        if (faceSign < 0) faceGroup.rotation.y = Math.PI; // -Z exterior face points outward; +Z interior points inward

        // Upper recessed Chalk-White ceramic Swiss fascia slab (y = 1.24..1.84m)
        const whitePlate = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.61, 0.042), arWhiteMat);
        whitePlate.position.set(0, 1.54, 0.094);
        whitePlate.castShadow = true;
        whitePlate.receiveShadow = true;
        faceGroup.add(whitePlate);

        const fasciaDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.585), arWallFasciaMat);
        fasciaDecal.position.set(0, 1.54, 0.118);
        faceGroup.add(fasciaDecal);

        // Signature Glossy Acid-Lime recessed corner lock-tab in the upper-left corner of the white fascia!
        const limeWell = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.26, 0.024), arDarkRubberMat);
        limeWell.position.set(-0.74, 1.67, 0.114);
        faceGroup.add(limeWell);

        const limeTab = new THREE.Mesh(limeTabGeo, arLimeMat);
        limeTab.position.set(-0.74, 1.67, 0.122);
        limeTab.castShadow = true;
        faceGroup.add(limeTab);

        // Lower bay: 4 bold sculpted vertical fluted Signal-Orange (#ea6c12) armor ribs separated by dark carbon flutes!
        for (const ox of [-0.63, -0.21, 0.21, 0.63]) {
          const rib = new THREE.Mesh(orangeRibGeo, arOrangeMat);
          rib.position.set(ox, 0.665, 0.098);
          rib.castShadow = true;
          rib.receiveShadow = true;
          faceGroup.add(rib);
        }

        // Raised matte-carbon vertical dividers framing the fluted orange ribs
        for (const dx of [-0.84, -0.42, 0, 0.42, 0.84]) {
          const div = new THREE.Mesh(new THREE.BoxGeometry(0.068, 1.01, 0.045), arRibCarbonMat);
          div.position.set(dx, 0.665, 0.094);
          faceGroup.add(div);
        }

        // Subtle exposed chrome structural bolts along bottom plinth & top coping beam
        for (const bx of [-0.76, 0, 0.76]) {
          for (const by of [0.075, WALL_HEIGHT - 0.07]) {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.028, 6), arChromeMat);
            bolt.rotation.x = Math.PI / 2;
            bolt.position.set(bx, by, 0.128);
            faceGroup.add(bolt);
          }
        }

        group.add(faceGroup);
      }

      return group;
    }

    if (type === 'window_wall') {
      // =========================================================================
      // AR-05 GLASS WINDOW WALL (CYBERACME) — 2m × 2m × 0.20m Marathon Curtain Wall
      // Matches Architectural Refresh Concept Catalog (Page 1 & Page 2):
      //  - Sleek matte-carbon (#14181f) structural outer curtain-wall frame with
      //    chunky beveled corner stanchions, heavy lower kick-plate sill, upper lintel
      //    with recessed glowing cyan micro-LED seam, and crisp central vertical mullion
      //  - Crystal-clear cyan-tinted armored glass panes with etched frosted-white "+"
      //    registration crosshairs & mid-height safety-vision micro-stripe
      //  - Sculpted Glossy Bio-Teal (#15d4b6) molded polymer clamping brackets at all
      //    4 corners + crisp Chalk-White ceramic header plaque ("AR-05 / + CYBERACME // VIEW")
      // =========================================================================
      const zEdge = -(TILE_SIZE * 0.5 - 0.1);
      const arCarbonMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.carbon,
        roughness: 0.44,
        metalness: 0.44,
      });
      const arDarkRubberMat = new THREE.MeshStandardMaterial({
        color: '#0e1116',
        roughness: 0.84,
        metalness: 0.1,
      });
      const arTealMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.bioTeal,
        roughness: 0.2,
        metalness: 0.12,
      });
      const arChromeMat = new THREE.MeshStandardMaterial({
        color: '#d4dde8',
        roughness: 0.24,
        metalness: 0.8,
      });
      const arCyanLedMat = new THREE.MeshStandardMaterial({
        color: '#67e8f9',
        emissive: '#06b6d4',
        emissiveIntensity: 1.55,
        roughness: 0.18,
      });
      const arWinGlassMat = new THREE.MeshPhysicalMaterial({
        map: createWindowWallGlassTexture(),
        color: '#b8e8ff',
        transparent: true,
        opacity: 0.86,
        roughness: 0.06,
        metalness: 0.12,
        reflectivity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const arPlaqueMat = new THREE.MeshStandardMaterial({
        map: createWindowWallPlaqueTexture(),
        roughness: 0.26,
        metalness: 0.08,
      });

      // 1. Heavy matte-carbon lower kick-plate sill (y = 0..0.17m) & upper structural lintel (y = 1.84..2.00m)
      const bottomSill = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.17, 0.22), arCarbonMat);
      bottomSill.position.set(0, 0.085, zEdge);
      bottomSill.castShadow = true;
      bottomSill.receiveShadow = true;
      group.add(bottomSill);

      const topHeader = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.16, 0.22), arCarbonMat);
      topHeader.position.set(0, WALL_HEIGHT - 0.08, zEdge);
      topHeader.castShadow = true;
      topHeader.receiveShadow = true;
      group.add(topHeader);

      // Thin glowing cyan micro-LED status seam recessed along BOTH faces of the upper lintel
      for (const zSign of [-1, 1] as const) {
        const ledSeam = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.024, 0.02), arCyanLedMat);
        ledSeam.position.set(0, WALL_HEIGHT - 0.155, zEdge + zSign * 0.108);
        group.add(ledSeam);
      }

      // 2. Chunky matte-carbon outer corner stanchions + sleek central vertical anodized mullion
      for (const sx of [-1, 1] as const) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.145, WALL_HEIGHT - 0.28, 0.215), arCarbonMat);
        post.position.set(sx * 0.928, WALL_HEIGHT * 0.5, zEdge);
        post.castShadow = true;
        group.add(post);

        // Subtle inner black rubber glazing gasket strip running vertically along each stanchion
        const gasket = new THREE.Mesh(new THREE.BoxGeometry(0.032, WALL_HEIGHT - 0.32, 0.11), arDarkRubberMat);
        gasket.position.set(sx * 0.842, WALL_HEIGHT * 0.5, zEdge);
        group.add(gasket);
      }

      // Clean single center vertical mullion dividing the panoramic window into 2 tall symmetrical glass bays
      const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.068, WALL_HEIGHT - 0.3, 0.135), arCarbonMat);
      centerMullion.position.set(0, WALL_HEIGHT * 0.5, zEdge);
      centerMullion.castShadow = true;
      group.add(centerMullion);

      // 3. Sculpted Glossy Bio-Teal (#15d4b6) molded polymer clamping brackets at all 4 corners!
      const clampGeo = createRoundedBoxGeometry(0.145, 0.24, 0.245, 0.028, 2);
      for (const sx of [-1, 1] as const) {
        for (const cy of [0.29, WALL_HEIGHT - 0.29]) {
          const clamp = new THREE.Mesh(clampGeo, arTealMat);
          clamp.position.set(sx * 0.865, cy, zEdge);
          clamp.castShadow = true;
          group.add(clamp);

          // Tiny dark rubber cinch collar + exposed chrome clamp bolts on both faces
          const cinch = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.035, 0.255), arDarkRubberMat);
          cinch.position.set(sx * 0.865, cy, zEdge);
          group.add(cinch);

          for (const zSign of [-1, 1] as const) {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.028, 6), arChromeMat);
            bolt.rotation.x = Math.PI / 2;
            bolt.position.set(sx * 0.865, cy + 0.065, zEdge + zSign * 0.125);
            group.add(bolt);
          }
        }
      }

      // 4. Full-height crystal-clear cyan-tinted armored glass pane with etched "+" crosshairs
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(TILE_SIZE - 0.3, WALL_HEIGHT - 0.33), arWinGlassMat);
      pane.position.set(0, WALL_HEIGHT * 0.5, zEdge);
      group.add(pane);

      // 5. Crisp Chalk-White ceramic header plaque ("AR-05 / + CYBERACME // VIEW") mounted in upper-left bay (both faces!)
      const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.195, 0.068), arCarbonMat);
      plaqueFrame.position.set(-0.43, WALL_HEIGHT - 0.33, zEdge);
      plaqueFrame.castShadow = true;
      group.add(plaqueFrame);

      for (const zSign of [-1, 1] as const) {
        const plaqueDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.175), arPlaqueMat);
        plaqueDecal.position.set(-0.43, WALL_HEIGHT - 0.33, zEdge + zSign * 0.037);
        if (zSign < 0) plaqueDecal.rotation.y = Math.PI;
        group.add(plaqueDecal);
      }

      return group;
    }

    if (type === 'blast_door') {
      // =========================================================================
      // AR-07 ARMORED BLAST DOOR (TRAXUS // BULKHEAD) — Marathon (2025) Graphic Realism
      // Exact 3D realization of the user's Nano Banana concept sheet:
      //  - Heavy matte-carbon stepped side stanchions + exposed gleaming stainless
      //    vertical hydraulic guide tracks + chunky overhead lift-motor header box
      //  - 4 glossy molded Acid-Lime (#b8e617) L-shaped corner clamping brackets
      //  - Overhead horizontal status LED bar (Crimson = Sealed / Acid-Lime = Open)
      //  - Two-stage vertical-lift armored bulkhead leaf:
      //      * Upper Chalk-White ceramic armor plate ("AR-07 / TRAXUS // BULKHEAD",
      //        "+" crosshairs, 4 recessed dark mechanical latch pockets)
      //      * Lower dark slate-carbon ballistic plate with 2 bold Signal-Orange
      //        ribbed vertical armor bumper bars, diagonal hazard chevrons & floor lugs
      //  - Wall-mounted push-button actuator console on the right jamb (both faces!)
      // =========================================================================
      const zEdge = -(TILE_SIZE * 0.5 - 0.12);

      const frameCarbonMat = new THREE.MeshStandardMaterial({
        color: '#222832',
        roughness: 0.44,
        metalness: 0.42,
      });
      const darkSteelMat = new THREE.MeshStandardMaterial({
        color: '#161b22',
        roughness: 0.58,
        metalness: 0.48,
      });
      const railChromeMat = new THREE.MeshStandardMaterial({
        color: '#cdd8e4',
        roughness: 0.22,
        metalness: 0.86,
      });
      const whiteArmorMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.chalkWhite,
        roughness: 0.28,
        metalness: 0.08,
      });
      const fasciaDecalMat = new THREE.MeshStandardMaterial({
        map: createBlastDoorFasciaTexture(),
        roughness: 0.28,
        metalness: 0.06,
      });
      const lowerHazardMat = new THREE.MeshStandardMaterial({
        map: createBlastDoorLowerHazardTexture(),
        roughness: 0.42,
        metalness: 0.32,
      });
      const orangeRibMat = new THREE.MeshStandardMaterial({
        color: '#ea6c12',
        roughness: 0.32,
        metalness: 0.16,
      });
      const limeClampMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        roughness: 0.22,
        metalness: 0.08,
        emissive: '#3a4d06',
        emissiveIntensity: 0.18,
      });
      const statusLedMat = new THREE.MeshStandardMaterial({
        color: '#ff2a4b',
        emissive: '#ff2a4b',
        emissiveIntensity: 2.1,
        roughness: 0.15,
      });
      const buttonMat = new THREE.MeshStandardMaterial({
        color: '#b8e617',
        emissive: '#9be212',
        emissiveIntensity: 1.6,
        roughness: 0.18,
      });
      const microLedMat = new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });

      // 1. Heavy Stepped Matte-Carbon Side Stanchions + Exposed Brushed-Steel Vertical Lift Rails
      for (const side of [-1, 1] as const) {
        const postX = side * 0.885;
        const mainPost = new THREE.Mesh(
          createRoundedBoxGeometry(0.23, WALL_HEIGHT, 0.26, 0.018, 2),
          frameCarbonMat
        );
        mainPost.position.set(postX, WALL_HEIGHT * 0.5, zEdge);
        mainPost.castShadow = true;
        mainPost.receiveShadow = true;
        group.add(mainPost);

        // Flared lower armored kick-base step on outer stanchion
        const kickBase = new THREE.Mesh(
          createRoundedBoxGeometry(0.25, 0.72, 0.29, 0.016, 2),
          frameCarbonMat
        );
        kickBase.position.set(postX, 0.36, zEdge);
        kickBase.castShadow = true;
        group.add(kickBase);

        // Exposed gleaming stainless-steel vertical hydraulic guide rail along inner doorway jamb
        const guideChannel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.82, 0.16), darkSteelMat);
        guideChannel.position.set(side * 0.765, 0.91, zEdge);
        group.add(guideChannel);

        for (const rz of [-0.045, 0.045]) {
          const steelRail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.8, 0.026), railChromeMat);
          steelRail.position.set(side * 0.752, 0.91, zEdge + rz);
          group.add(steelRail);
        }
      }

      // 2. Chunky Overhead Hydraulic Lift-Motor Header Housing
      const lintelCore = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.27), darkSteelMat);
      lintelCore.position.set(0, 1.91, zEdge);
      lintelCore.castShadow = true;
      group.add(lintelCore);

      const headerBox = new THREE.Mesh(
        createRoundedBoxGeometry(1.44, 0.22, 0.36, 0.022, 2),
        frameCarbonMat
      );
      headerBox.position.set(0, 1.95, zEdge);
      headerBox.castShadow = true;
      headerBox.receiveShadow = true;
      group.add(headerBox);

      // Subtle beveled top cap ridge on header box
      const headerCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.3), darkSteelMat);
      headerCap.position.set(0, 2.06, zEdge);
      group.add(headerCap);

      // Floor recessed dark steel threshold channel strip
      const thresholdStrip = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.024, 0.22), darkSteelMat);
      thresholdStrip.position.set(0, 0.012, zEdge);
      group.add(thresholdStrip);

      // 3. Four Iconic Glossy Molded Acid-Lime (#b8e617) Corner Clamping Brackets (BOTH sides!)
      const clampArmH = createRoundedBoxGeometry(0.145, 0.062, 0.055, 0.012, 2);
      const clampArmV = createRoundedBoxGeometry(0.062, 0.16, 0.055, 0.012, 2);
      for (const faceSign of [-1, 1] as const) {
        const cz = zEdge + faceSign * 0.135;
        for (const sx of [-1, 1] as const) {
          // Upper inner-corner L-clamp
          const upH = new THREE.Mesh(clampArmH, limeClampMat);
          upH.position.set(sx * 0.74, 1.795, cz);
          group.add(upH);
          const upV = new THREE.Mesh(clampArmV, limeClampMat);
          upV.position.set(sx * 0.785, 1.745, cz);
          group.add(upV);

          // Lower inner-corner L-clamp
          const loH = new THREE.Mesh(clampArmH, limeClampMat);
          loH.position.set(sx * 0.74, 0.045, cz);
          group.add(loH);
          const loV = new THREE.Mesh(clampArmV, limeClampMat);
          loV.position.set(sx * 0.785, 0.1, cz);
          group.add(loV);
        }

        // 4. Overhead Horizontal Glowing Status LED Bar (Crimson when Sealed -> Acid-Lime when Open!)
        const ledBezel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.066, 0.036), darkSteelMat);
        ledBezel.position.set(0, 1.825, zEdge + faceSign * 0.165);
        group.add(ledBezel);

        const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.038, 0.024), statusLedMat);
        ledStrip.position.set(0, 1.825, zEdge + faceSign * 0.178);
        group.add(ledStrip);

        // 5. Tactile Wall-Mounted Manual Push-Button Actuator Console on the right-hand jamb of EACH face!
        // Placed at canonical y = 0.72 -> 1.44m world chest/hand height on the monumental 4m × 4m bulkhead!
        const consoleGroup = new THREE.Group();
        const btnX = faceSign > 0 ? 0.885 : -0.885;
        consoleGroup.position.set(btnX, 0.72, zEdge + faceSign * 0.145);
        if (faceSign < 0) consoleGroup.rotation.y = Math.PI;

        const shroud = new THREE.Mesh(
          createRoundedBoxGeometry(0.145, 0.23, 0.068, 0.014, 2),
          darkSteelMat
        );
        shroud.castShadow = true;
        consoleGroup.add(shroud);

        const plateFace = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.185, 0.018), frameCarbonMat);
        plateFace.position.set(0, 0, 0.032);
        consoleGroup.add(plateFace);

        // Glowing circular Acid-Lime actuator button
        const btnRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 8, 18), railChromeMat);
        btnRing.position.set(0, 0.016, 0.044);
        consoleGroup.add(btnRing);

        const btnCap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.022, 16), buttonMat);
        btnCap.rotation.x = Math.PI / 2;
        btnCap.position.set(0, 0.016, 0.048);
        consoleGroup.add(btnCap);

        // 3 tiny green status micro-LEDs beneath the push-button
        for (let li = -1; li <= 1; li++) {
          const dot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.012), microLedMat);
          dot.position.set(li * 0.024, -0.056, 0.044);
          consoleGroup.add(dot);
        }

        // Crisp mini white stencil tags above & below button housing
        const tagTop = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.01), whiteArmorMat);
        tagTop.position.set(0, 0.14, -0.005);
        consoleGroup.add(tagTop);
        const tagBot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.01), whiteArmorMat);
        tagBot.position.set(0, -0.14, -0.005);
        consoleGroup.add(tagBot);

        group.add(consoleGroup);
      }

      // 6. Animated Two-Stage Vertical-Lift Armored Bulkhead Door Leaves
      // Upper Chalk-White Ceramic Plate ("AR-07 / TRAXUS // BULKHEAD") — pivoted at top y = 1.80m
      const upperLeaf = new THREE.Group();
      upperLeaf.position.set(0, 1.8, zEdge);

      const upperSlab = new THREE.Mesh(
        createRoundedBoxGeometry(1.48, 0.9, 0.145, 0.018, 2),
        whiteArmorMat
      );
      upperSlab.position.set(0, -0.45, 0);
      upperSlab.castShadow = true;
      upperSlab.receiveShadow = true;
      upperLeaf.add(upperSlab);

      for (const faceSign of [-1, 1] as const) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.85), fasciaDecalMat);
        decal.position.set(0, -0.45, faceSign * 0.075);
        if (faceSign < 0) decal.rotation.y = Math.PI;
        upperLeaf.add(decal);

        // 4 recessed matte-carbon mechanical latch pockets along the bottom edge of the white plate
        for (const lx of [-0.56, -0.34, 0.34, 0.56]) {
          const pocketW = Math.abs(lx) > 0.45 ? 0.115 : 0.12;
          const pocket = new THREE.Mesh(new THREE.BoxGeometry(pocketW, 0.115, 0.022), darkSteelMat);
          pocket.position.set(lx, -0.78, faceSign * 0.072);
          upperLeaf.add(pocket);
          const latchPin = new THREE.Mesh(new THREE.BoxGeometry(pocketW * 0.55, 0.032, 0.024), railChromeMat);
          latchPin.position.set(lx, -0.76, faceSign * 0.074);
          upperLeaf.add(latchPin);
        }
      }
      group.add(upperLeaf);

      // Lower Dark Slate-Carbon + Signal-Orange Ribbed Armor Plate — pivoted at top y = 0.92m
      // Slightly inset behind upperLeaf's ±0.076m ceramic face so it telescopes cleanly UP behind AR-07 with zero clipping!
      const lowerLeaf = new THREE.Group();
      lowerLeaf.position.set(0, 0.92, zEdge);

      const lowerSlab = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.9, 0.088), frameCarbonMat);
      lowerSlab.position.set(0, -0.45, 0);
      lowerSlab.castShadow = true;
      lowerSlab.receiveShadow = true;
      lowerLeaf.add(lowerSlab);

      const ribGeo = createRoundedBoxGeometry(0.135, 0.84, 0.032, 0.011, 2);
      for (const faceSign of [-1, 1] as const) {
        const lowerFace = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.88), lowerHazardMat);
        lowerFace.position.set(0, -0.45, faceSign * 0.046);
        if (faceSign < 0) lowerFace.rotation.y = Math.PI;
        lowerLeaf.add(lowerFace);

        // 2 bold vertical Signal-Orange ribbed bumper bars with horizontal machined grooves (total extent ±0.066 < upperLeaf ±0.076!)
        for (const rx of [-0.34, 0.34]) {
          const rib = new THREE.Mesh(ribGeo, orangeRibMat);
          rib.position.set(rx, -0.44, faceSign * 0.05);
          rib.castShadow = true;
          lowerLeaf.add(rib);

          for (let gi = 0; gi < 7; gi++) {
            const groove = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.026, 0.008), darkSteelMat);
            groove.position.set(rx, -0.14 - gi * 0.095, faceSign * 0.064);
            lowerLeaf.add(groove);
          }

          // Heavy steel bottom floor locking lug beneath each orange bar
          const lug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.032), darkSteelMat);
          lug.position.set(rx, -0.855, faceSign * 0.05);
          lowerLeaf.add(lug);
          const lugPin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.036), railChromeMat);
          lugPin.position.set(rx, -0.865, faceSign * 0.052);
          lowerLeaf.add(lugPin);
        }
      }
      group.add(lowerLeaf);

      group.userData.doorRig = {
        openProgress: 0,
        upperLeaf,
        lowerLeaf,
        statusLedMat,
        buttonMat,
      };

      return group;
    }

    if (type === 'armored_fence') {
      // =========================================================================
      // AR-08 ARMORED PERIMETER FENCE (TRAXUS // PERIMETER) — Marathon (2025)
      // Faithful 3D realization of the user's armored-glass concept sheet
      // (symmetrical clean side stanchions with NO side push-button box):
      //  - Heavy bolted matte-carbon stepped base plinth with dual tie-down notches
      //    & exposed chrome hex anchor bolts
      //  - Symmetrical matte-carbon vertical end stanchions with 4 glossy molded
      //    Acid-Lime (#b8e617) wrap-around clamping collars
      //  - Heavy top rail with centered glowing warm amber/orange-red crown LED bar
      //  - Thick cyan-teal etched ballistic glass panel ("AR-08 / TRAXUS // PERIMETER",
      //    micro-grid, hex mesh, "+" crosshairs, lower-left WARNING hazard badge)
      // =========================================================================
      const zEdge = -(TILE_SIZE * 0.5 - 0.12);
      const fh = FENCE_HEIGHT; // 1.42m

      const frameCarbonMat = new THREE.MeshStandardMaterial({
        color: '#222832',
        roughness: 0.44,
        metalness: 0.42,
      });
      const darkSteelMat = new THREE.MeshStandardMaterial({
        color: '#161b22',
        roughness: 0.56,
        metalness: 0.48,
      });
      const chromeBoltMat = new THREE.MeshStandardMaterial({
        color: '#cdd8e4',
        roughness: 0.22,
        metalness: 0.86,
      });
      const limeClampMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        roughness: 0.22,
        metalness: 0.08,
        emissive: '#3a4d06',
        emissiveIntensity: 0.18,
      });
      const crownLedMat = new THREE.MeshStandardMaterial({
        color: '#ff6a1a',
        emissive: '#ff4810',
        emissiveIntensity: 2.1,
        roughness: 0.16,
      });
      const fenceGlassMat = new THREE.MeshPhysicalMaterial({
        map: createArmoredFenceGlassTexture(),
        color: '#9ee8ee',
        transparent: true,
        opacity: 0.88,
        roughness: 0.07,
        metalness: 0.12,
        reflectivity: 0.92,
        depthWrite: false,
      });

      // 1. Heavy Bolted Matte-Carbon Base Plinth with dual underside tie-down cutouts
      const plinthTop = new THREE.Mesh(
        createRoundedBoxGeometry(TILE_SIZE, 0.075, 0.25, 0.014, 2),
        frameCarbonMat
      );
      plinthTop.position.set(0, 0.105, zEdge);
      plinthTop.castShadow = true;
      plinthTop.receiveShadow = true;
      group.add(plinthTop);

      // 3 lower base foot blocks creating the two crisp underside cutout notches
      const footCenter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.072, 0.24), darkSteelMat);
      footCenter.position.set(0, 0.036, zEdge);
      footCenter.castShadow = true;
      group.add(footCenter);

      for (const sx of [-1, 1] as const) {
        const footOuter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.072, 0.24), darkSteelMat);
        footOuter.position.set(sx * 0.84, 0.036, zEdge);
        footOuter.castShadow = true;
        group.add(footOuter);

        // Exposed chrome hex anchor bolts on front & rear of each outer plinth foot
        for (const bz of [-0.09, 0.09]) {
          for (const bxOff of [-0.055, 0.055]) {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 6), chromeBoltMat);
            bolt.position.set(sx * 0.87 + bxOff, 0.15, zEdge + bz);
            group.add(bolt);
          }
        }

        // Compact recessed lower glass sill clamp lugs along bottom sill (x = ±0.56)
        const sillClamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.145), darkSteelMat);
        sillClamp.position.set(sx * 0.56, 0.16, zEdge);
        group.add(sillClamp);
      }

      // 2. Symmetrical Heavy Matte-Carbon Vertical Stanchions + 4 Acid-Lime Wrap-Around Collars (NO side button!)
      const collarGeo = createRoundedBoxGeometry(0.215, 0.125, 0.225, 0.018, 2);
      for (const side of [-1, 1] as const) {
        const postX = side * 0.89;
        const post = new THREE.Mesh(
          createRoundedBoxGeometry(0.18, fh - 0.11, 0.2, 0.016, 2),
          frameCarbonMat
        );
        post.position.set(postX, 0.11 + (fh - 0.11) * 0.5, zEdge);
        post.castShadow = true;
        post.receiveShadow = true;
        group.add(post);

        // Subtle outer vertical machined recessed flute channel along stanchion edge
        const outerFlute = new THREE.Mesh(new THREE.BoxGeometry(0.025, fh - 0.24, 0.095), darkSteelMat);
        outerFlute.position.set(side * 0.975, 0.12 + (fh - 0.24) * 0.5, zEdge);
        group.add(outerFlute);

        // Upper & lower glossy Acid-Lime (#b8e617) wrap-around clamping collars
        for (const cy of [0.34, fh - 0.19]) {
          const collar = new THREE.Mesh(collarGeo, limeClampMat);
          collar.position.set(postX, cy, zEdge);
          collar.castShadow = true;
          group.add(collar);
        }
      }

      // 3. Heavy Upper Cross-Beam + Centered Glowing Warm Amber-Orange Crown Light Bar
      const topRail = new THREE.Mesh(
        createRoundedBoxGeometry(1.66, 0.088, 0.165, 0.014, 2),
        frameCarbonMat
      );
      topRail.position.set(0, fh - 0.075, zEdge);
      topRail.castShadow = true;
      group.add(topRail);

      const bottomSill = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.052, 0.13), darkSteelMat);
      bottomSill.position.set(0, 0.165, zEdge);
      group.add(bottomSill);

      // Centered proud dark light-bar housing sitting atop the upper rail
      const lightHousing = new THREE.Mesh(
        createRoundedBoxGeometry(0.68, 0.076, 0.145, 0.014, 2),
        darkSteelMat
      );
      lightHousing.position.set(0, fh - 0.012, zEdge);
      lightHousing.castShadow = true;
      group.add(lightHousing);

      for (const faceSign of [-1, 1] as const) {
        const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.036, 0.022), crownLedMat);
        ledBar.position.set(0, fh - 0.012, zEdge + faceSign * 0.072);
        group.add(ledBar);
      }

      // 4. Recessed Inner Dark Glass Retaining Channel + Thick Dual-Face Cyan-Teal Armored Glass Pane
      // Spans full wall height (canonical 1.70m -> 3.40m tall laminated armored glass inside 4m×4m frame!)
      const glassCenterY = 0.165 + (fh - 0.115 - 0.165) * 0.5;
      const glassW = 1.59;
      const glassH = fh - 0.3;
      for (const sx of [-1, 1] as const) {
        const sideTrack = new THREE.Mesh(new THREE.BoxGeometry(0.03, glassH + 0.04, 0.09), darkSteelMat);
        sideTrack.position.set(sx * 0.79, glassCenterY, zEdge);
        group.add(sideTrack);
      }

      // Dual-face armored glass planes (separated cleanly by 0.024m for realistic thick laminated glass depth,
      // and oriented so "AR-08 / TRAXUS // PERIMETER" reads cleanly left-to-right from BOTH sides!)
      for (const faceSign of [-1, 1] as const) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(glassW, glassH), fenceGlassMat);
        pane.position.set(0, glassCenterY, zEdge + faceSign * 0.012);
        if (faceSign < 0) pane.rotation.y = Math.PI;
        group.add(pane);
      }

      return group;
    }

    // =========================================================================
    // AR-06 RAMP WALL (TRAXUS) — Marathon (2025) Graphic Realism
    // 26.6° matte-carbon triangular side-wall wedge with recessed Chalk-White
    // ceramic panel ("AR-06 // + TRAXUS // RAMP"), TRAXUS Signal-Orange lower
    // accent bar, and angled glossy Acid-Lime handrail over two vertical-sided
    // cyan armored glass guard bays with brushed-chrome clamping brackets.
    // `mirrorX` cleanly mirrors the slope for BOTH left and right Ramp edges
    // while keeping Swiss stencil text readable left-to-right on every face!
    // =========================================================================
    const sx = mirrorX ? -1 : 1;
    const zEdge = -(TILE_SIZE * 0.5 - 0.11);
    const ySlope = (x: number): number => 0.5 * (1 + sx * x) * FLOOR_HEIGHT;

    const arCarbonMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.carbon,
      roughness: 0.44,
      metalness: 0.44,
    });
    const arDarkRubberMat = new THREE.MeshStandardMaterial({
      color: '#0e1116',
      roughness: 0.85,
      metalness: 0.1,
    });
    const arWhiteMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.chalkWhite,
      roughness: 0.26,
      metalness: 0.06,
    });
    const arOrangeMat = new THREE.MeshStandardMaterial({
      color: '#ea6c12',
      roughness: 0.32,
      metalness: 0.14,
    });
    const arLimeMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      roughness: 0.22,
      metalness: 0.08,
    });
    const arChromeMat = new THREE.MeshStandardMaterial({
      color: '#d4dde8',
      roughness: 0.22,
      metalness: 0.84,
    });
    const arPanelDecalMat = new THREE.MeshStandardMaterial({
      map: createRampWallPanelTexture(),
      transparent: true,
      alphaTest: 0.02,
      roughness: 0.28,
      metalness: 0.05,
    });
    const arGuardGlassMat = new THREE.MeshPhysicalMaterial({
      map: createRampWallGlassTexture(),
      color: '#b8e8ff',
      transparent: true,
      opacity: 0.84,
      roughness: 0.06,
      metalness: 0.12,
      reflectivity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Helper: extrude a 2D polygon symmetrically centered on zEdge
    const addExtrudedPoly = (
      pts: Array<[number, number]>,
      depth: number,
      mat: THREE.Material,
      cast = true
    ): THREE.Mesh => {
      const shape = new THREE.Shape();
      // Keep positive winding order regardless of mirrorX
      const ordered = sx > 0 ? pts : [...pts].reverse();
      shape.moveTo(ordered[0][0], ordered[0][1]);
      for (let i = 1; i < ordered.length; i++) {
        shape.lineTo(ordered[i][0], ordered[i][1]);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 0, zEdge - depth * 0.5);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    // 1. Heavy Matte-Carbon base plinth (y = 0..0.115m) + outer triangular core chassis
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.115, 0.235), arCarbonMat);
    basePlinth.position.set(0, 0.0575, zEdge);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    group.add(basePlinth);

    const floorGasket = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.04, 0.026, 0.244), arDarkRubberMat);
    floorGasket.position.set(0, 0.013, zEdge);
    group.add(floorGasket);

    // Full right-triangle dark carbon inner chassis backing (depth 0.17m)
    addExtrudedPoly(
      [
        [-sx * 1.0, 0],
        [sx * 1.0, 0],
        [sx * 1.0, FLOOR_HEIGHT],
      ],
      0.17,
      arCarbonMat,
      true
    );

    // 2. Recessed Chalk-White ceramic triangular infill panel (depth 0.196m, framed by outer 0.23m carbon frame)
    addExtrudedPoly(
      [
        [-sx * 0.57, 0.115],
        [sx * 0.885, 0.115],
        [sx * 0.885, ySlope(sx * 0.885) - 0.085],
      ],
      0.196,
      arWhiteMat,
      false
    );

    // 3. Sleek TRAXUS Signal-Orange (#ea6c12) lower horizontal accent trim bar along the base of the white panel
    addExtrudedPoly(
      [
        [-sx * 0.57, 0.115],
        [sx * 0.885, 0.115],
        [sx * 0.885, 0.18],
        [-sx * 0.44, 0.18],
      ],
      0.204,
      arOrangeMat,
      false
    );

    // 4. Crisp Swiss stencil overlay ("AR-06 //// + TRAXUS // RAMP") on BOTH faces, guaranteed unclipped & readable!
    for (const zSign of [-1, 1] as const) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.275), arPanelDecalMat);
      decal.position.set(sx * 0.505, 0.328, zEdge + zSign * 0.102);
      if (zSign < 0) decal.rotation.y = Math.PI;
      group.add(decal);
    }

    // 5. Sloped Matte-Carbon glazing shoe (lower rail) & slim upper glass cap bar along the 26.6° ramp slope
    const slopeLen = Math.hypot(TILE_SIZE, FLOOR_HEIGHT);
    const railGroup = new THREE.Group();
    railGroup.position.set(0, FLOOR_HEIGHT * 0.5, zEdge);
    railGroup.rotation.z = sx * RAMP_PITCH_RAD;

    const lowerShoe = new THREE.Mesh(new THREE.BoxGeometry(slopeLen - 0.02, 0.088, 0.226), arCarbonMat);
    lowerShoe.position.set(0, 0.0, 0);
    lowerShoe.castShadow = true;
    lowerShoe.receiveShadow = true;
    railGroup.add(lowerShoe);

    const lowerGasket = new THREE.Mesh(new THREE.BoxGeometry(slopeLen - 0.12, 0.028, 0.096), arDarkRubberMat);
    lowerGasket.position.set(0, 0.048, 0);
    railGroup.add(lowerGasket);

    // Account for railGroup's rotation when positioning the raised upper glazing bar so it terminates
    // strictly flush between the low-end (-sx*0.89) and high-end (+sx*0.89) vertical stanchions!
    const upperGlazingBar = new THREE.Mesh(new THREE.BoxGeometry(1.99, 0.044, 0.095), arCarbonMat);
    upperGlazingBar.position.set(sx * 0.3275, 0.655, 0);
    upperGlazingBar.castShadow = true;
    railGroup.add(upperGlazingBar);
    group.add(railGroup);

    // Subtle vertical standoff posts centered over each glass bay supporting the floating Acid-Lime handrail
    for (const xPost of [-sx * 0.465, sx * 0.465]) {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.09, 10), arDarkRubberMat);
      standoff.position.set(xPost, ySlope(xPost) + 0.77, zEdge);
      group.add(standoff);
    }

    // 6. Vertical Matte-Carbon stanchions (Low-end, Mid-span divider, High-end)
    const lowPost = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.64, 0.215), arCarbonMat);
    lowPost.position.set(-sx * 0.942, 0.32, zEdge);
    lowPost.castShadow = true;
    lowPost.receiveShadow = true;
    group.add(lowPost);

    // Rubber gasket cuff atop low-end stanchion receiving the curved Acid-Lime handrail return
    const lowCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.056, 14), arDarkRubberMat);
    lowCuff.position.set(-sx * 0.942, 0.655, zEdge);
    group.add(lowCuff);

    // Mid-span vertical mullion dividing the glass guard into 2 symmetrical bays
    const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.79, 0.165), arCarbonMat);
    midPost.position.set(0, 0.895, zEdge);
    midPost.castShadow = true;
    group.add(midPost);

    const midCradle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.12), arDarkRubberMat);
    midCradle.position.set(0, 1.295, zEdge);
    midCradle.rotation.z = sx * RAMP_PITCH_RAD;
    group.add(midCradle);

    // High-end full-height vertical corner stanchion + chamfered top cap + handrail rubber collar
    const highPost = new THREE.Mesh(new THREE.BoxGeometry(0.115, FLOOR_HEIGHT + 0.855, 0.22), arCarbonMat);
    highPost.position.set(sx * 0.942, (FLOOR_HEIGHT + 0.855) * 0.5, zEdge);
    highPost.castShadow = true;
    highPost.receiveShadow = true;
    group.add(highPost);

    const highCap = new THREE.Mesh(createRoundedBoxGeometry(0.135, 0.065, 0.236, 0.014, 2), arCarbonMat);
    highCap.position.set(sx * 0.942, FLOOR_HEIGHT + 0.86, zEdge);
    group.add(highCap);

    const highCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.062, 14), arDarkRubberMat);
    highCollar.position.set(sx * 0.885, ySlope(sx * 0.885) + 0.82, zEdge);
    highCollar.rotation.z = Math.PI / 2 + sx * RAMP_PITCH_RAD;
    group.add(highCollar);

    // 7. Two crisp vertical-sided parallelogram Cyan Armored Glass guard panes + Brushed-Chrome clamps
    const glassBays: Array<[number, number]> = [
      [-sx * 0.882, -sx * 0.048],
      [sx * 0.048, sx * 0.882],
    ];
    for (const [xa, xb] of glassBays) {
      const xMin = Math.min(xa, xb);
      const xMax = Math.max(xa, xb);
      const yMinBot = ySlope(xMin) + 0.048;
      const yMaxBot = ySlope(xMax) + 0.048;
      const yMinTop = ySlope(xMin) + 0.728;
      const yMaxTop = ySlope(xMax) + 0.728;

      const quadGeo = new THREE.BufferGeometry();
      const positions = new Float32Array([
        xMin, yMinBot, zEdge,
        xMax, yMaxBot, zEdge,
        xMax, yMaxTop, zEdge,
        xMin, yMinTop, zEdge,
      ]);
      const uvs = new Float32Array([
        0, 0,
        1, 0,
        1, 1,
        0, 1,
      ]);
      quadGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      quadGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      quadGeo.setIndex([0, 1, 2, 0, 2, 3]);
      quadGeo.computeVertexNormals();
      group.add(new THREE.Mesh(quadGeo, arGuardGlassMat));

      // Brushed-chrome glass clamping brackets (2 per vertical edge, 4 per glass bay)
      for (const xEdge of [xMin, xMax]) {
        const inward = xEdge === xMin ? 0.032 : -0.032;
        for (const dy of [0.19, 0.56]) {
          const cy = ySlope(xEdge) + dy;
          const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.09, 0.086), arChromeMat);
          clamp.position.set(xEdge + inward, cy, zEdge);
          clamp.castShadow = true;
          group.add(clamp);

          for (const zSign of [-1, 1] as const) {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 6), arDarkRubberMat);
            bolt.rotation.x = Math.PI / 2;
            bolt.position.set(xEdge + inward, cy, zEdge + zSign * 0.045);
            group.add(bolt);
          }
        }
      }
    }

    // 8. Signature Glossy Acid-Lime (#b8e617) molded cylindrical top handrail with curved low-end return!
    const cosSlope = Math.cos(RAMP_PITCH_RAD);
    const sinSlope = Math.sin(RAMP_PITCH_RAD);
    const cornerX = -sx * 0.942;
    const cornerY = ySlope(cornerX) + 0.82;
    const bendR = 0.1;

    const railPath = new THREE.CurvePath<THREE.Vector3>();
    const pStart = new THREE.Vector3(cornerX, 0.655, zEdge);
    const pBendStart = new THREE.Vector3(cornerX, cornerY - bendR, zEdge);
    const pBendCtrl = new THREE.Vector3(cornerX, cornerY, zEdge);
    const pBendEnd = new THREE.Vector3(cornerX + sx * bendR * cosSlope, cornerY + bendR * sinSlope, zEdge);
    const pEnd = new THREE.Vector3(sx * 0.895, ySlope(sx * 0.895) + 0.82, zEdge);

    railPath.add(new THREE.LineCurve3(pStart, pBendStart));
    railPath.add(new THREE.QuadraticBezierCurve3(pBendStart, pBendCtrl, pBendEnd));
    railPath.add(new THREE.LineCurve3(pBendEnd, pEnd));

    const limeRailGeo = new THREE.TubeGeometry(railPath, 40, 0.043, 14, false);
    const limeRail = new THREE.Mesh(limeRailGeo, arLimeMat);
    limeRail.castShadow = true;
    limeRail.receiveShadow = true;
    group.add(limeRail);

    return group;
  }

  private createBuildingMesh(
    type: BuildingType,
    beltCurve: BeltCurveKind = 'straight',
    beltProfile: BeltElevationProfile = FLAT_BELT_PROFILE
  ): {
    group: THREE.Group;
    type: BuildingType;
    animPart?: THREE.Object3D;
    led?: THREE.Mesh;
    beltSpurs?: { left: THREE.Group; right: THREE.Group };
    beltCurve?: BeltCurveKind;
    beltProfileSig?: string;
    workbayAnchor?: THREE.Group;
  } {
    if (isStructureType(type)) {
      return { group: this.createStructureMesh(type), type };
    }
    const group = new THREE.Group();
    const carbonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.55, metalness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.42, metalness: 0.15 });
    const limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.38, metalness: 0.2 });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.42, metalness: 0.18 });
    const magentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.35, metalness: 0.2 });
    const tealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.35, metalness: 0.25 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#d8e0e8', roughness: 0.22, metalness: 0.82 });
    const chuteInteriorMat = new THREE.MeshStandardMaterial({ color: '#090c10', roughness: 0.95, metalness: 0.1 });
    const inPortGlowMat = new THREE.MeshStandardMaterial({
      color: BELT_PORT_COLORS.in,
      emissive: BELT_PORT_COLORS.inEmissive,
      emissiveIntensity: 0.85,
      roughness: 0.32,
      metalness: 0.2,
    });
    const outPortGlowMat = new THREE.MeshStandardMaterial({
      color: BELT_PORT_COLORS.out,
      emissive: BELT_PORT_COLORS.outEmissive,
      emissiveIntensity: 0.9,
      roughness: 0.32,
      metalness: 0.2,
    });

    let animPart: THREE.Object3D | undefined;
    let led: THREE.Mesh | undefined;
    let beltSpurs: { left: THREE.Group; right: THREE.Group } | undefined;
    let workbayAnchor: THREE.Group | undefined;

    const fp = BUILDING_FOOTPRINTS[type] ?? { width: 1, depth: 1 };
    const { lxMin, lxMax, lzMin, lzMax } = getFootprintLocalBounds(fp);
    const cx = ((lxMin + lxMax) / 2) * TILE_SIZE;
    const fullW = fp.width * TILE_SIZE - 0.14;
    let hasCustomBeltPorts = false;
    const hazardMat = new THREE.MeshStandardMaterial({
      map: createHazardChevronTexture('#f59e0b', MARATHON_PALETTE.carbon),
      roughness: 0.65,
      metalness: 0.25,
    });
    const steelRimMat = new THREE.MeshStandardMaterial({ color: '#d7e1ec', roughness: 0.26, metalness: 0.52 });
    const brushedFrameMat = new THREE.MeshStandardMaterial({ color: '#aebdce', roughness: 0.34, metalness: 0.46 });
    const darkShroudMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.46, metalness: 0.54 });
    const deepVoidMat = new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 0.98, metalness: 0.04 });

    /**
     * Standardized Satisfactory-style Marathon industrial I/O mouthpiece placed authoritatively from `BUILDING_PORTS`:
     * - Belt mouthpiece inner cavity is `1.34m` wide (`x ∈ [-0.67, +0.67]`) × `1.02m` tall (`y ∈ [0.50, 1.52]`),
     *   cleanly wrapping around all 5 conveyor belt tiers (`1.26m` outer rail width, `y = 0.50..0.88m`) with
     *   generous headroom for items, flared chamfered-octagon steel collar reaching `z = -1.04m`, internal chrome
     *   transfer rollers, glowing Orange (IN) / Emerald-Green (OUT) side indicator wings & dock chevron, and
     *   an angled top louver hood with directional stencil badge. Total outer width `1.80m` leaves `20cm` clear
     *   breathing room between adjacent side-by-side ports on `2.0m` tile spacing.
     */
    const addPortSlot = (slot: BuildingPortSlot) => {
      const portGroup = new THREE.Group();
      const portLx = slot.side === 'left' ? lxMin : slot.side === 'right' ? lxMax : slot.lx;
      const portLz = slot.side === 'front' ? lzMin : slot.side === 'back' ? lzMax : (slot.lz ?? 0);
      portGroup.position.set(portLx * TILE_SIZE, 0, portLz * TILE_SIZE);
      portGroup.rotation.y =
        slot.side === 'front'
          ? 0
          : slot.side === 'right'
            ? -Math.PI / 2
            : slot.side === 'back'
              ? Math.PI
              : Math.PI / 2;

      const glowMat = slot.kind === 'in' ? inPortGlowMat : outPortGlowMat;

      if (slot.media === 'pipe') {
        // Standardized Satisfactory-style Marathon pressurized circular pipe socket aligned to exact pipe axis:
        // Centerline y = 0.80m (exact match to P-04 pipeY), hollow circular bore r = 0.46m cleanly swallowing
        // the widened 0.42m-radius copper-orange pipe, flared 10-bolt brushed-steel collar reaching z = -1.05m,
        // glowing Orange (IN) / Emerald-Green (OUT) gasket ring + Bio-Teal fluid collar, and angled top stencil.
        const pipeCenterY = 0.8;
        const fluidBandMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.65,
          roughness: 0.24,
          metalness: 0.2,
        });

        // 1. Grounded industrial stabilizer feet + hazard chevron sill beneath the widened pressurized manifold block
        for (const fx of [-0.58, 0.58]) {
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.56), hazardMat);
          foot.position.set(fx, 0.05, -0.74);
          foot.castShadow = true;
          foot.receiveShadow = true;
          portGroup.add(foot);

          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.44), darkShroudMat);
          leg.position.set(fx, 0.23, -0.74);
          leg.castShadow = true;
          portGroup.add(leg);
        }

        // 2. Solid matte-carbon pressurized manifold housing anchoring cleanly into recessed machine walls (z = -0.85..-0.18)
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.24, 0.67), darkShroudMat);
        housing.position.set(0, 0.84, -0.515);
        housing.castShadow = true;
        housing.receiveShadow = true;
        housing.userData.portKind = slot.kind;
        portGroup.add(housing);

        // Recessed pitch-black circular interior backplate at z = -0.855 (proud of flush machine walls)
        const boreBack = new THREE.Mesh(new THREE.CylinderGeometry(0.475, 0.475, 0.04, 28), deepVoidMat);
        boreBack.rotation.x = Math.PI / 2;
        boreBack.position.set(0, pipeCenterY, -0.855);
        portGroup.add(boreBack);

        // 3. True hollow extruded circular steel pipe socket sleeve (inner r = 0.46m, outer r = 0.59m, z = -1.035..-0.85)
        const socketOuterShape = new THREE.Shape();
        socketOuterShape.absarc(0, 0, 0.59, 0, Math.PI * 2, false);
        const socketHole = new THREE.Path();
        socketHole.absarc(0, 0, 0.46, 0, Math.PI * 2, true);
        socketOuterShape.holes.push(socketHole);
        const socketGeo = new THREE.ExtrudeGeometry(socketOuterShape, {
          depth: 0.175,
          curveSegments: 28,
          bevelEnabled: true,
          bevelThickness: 0.022,
          bevelSize: 0.02,
          bevelSegments: 2,
        });
        const socketSleeve = new THREE.Mesh(socketGeo, brushedFrameMat);
        socketSleeve.position.set(0, pipeCenterY, -1.03);
        socketSleeve.castShadow = true;
        socketSleeve.receiveShadow = true;
        socketSleeve.userData.portKind = slot.kind;
        portGroup.add(socketSleeve);

        // Heavy outer bolted flange ring (r = 0.68m) with 10 radial brushed-chrome hex bolts
        const flangeShape = new THREE.Shape();
        flangeShape.absarc(0, 0, 0.68, 0, Math.PI * 2, false);
        const flangeHole = new THREE.Path();
        flangeHole.absarc(0, 0, 0.475, 0, Math.PI * 2, true);
        flangeShape.holes.push(flangeHole);
        const flangeGeo = new THREE.ExtrudeGeometry(flangeShape, {
          depth: 0.08,
          curveSegments: 28,
          bevelEnabled: false,
        });
        const flangePlate = new THREE.Mesh(flangeGeo, carbonMat);
        flangePlate.position.set(0, pipeCenterY, -0.945);
        flangePlate.castShadow = true;
        portGroup.add(flangePlate);

        for (let bi = 0; bi < 10; bi++) {
          const a = (bi / 10) * Math.PI * 2 + Math.PI / 10;
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.1, 6), steelRimMat);
          bolt.rotation.x = Math.PI / 2;
          bolt.position.set(Math.cos(a) * 0.625, pipeCenterY + Math.sin(a) * 0.625, -0.94);
          portGroup.add(bolt);
        }

        // Crisp Bio-Teal fluid-media identification collar around outer barrel
        const fluidBand = new THREE.Mesh(new THREE.TorusGeometry(0.598, 0.032, 8, 28), fluidBandMat);
        fluidBand.position.set(0, pipeCenterY, -0.97);
        portGroup.add(fluidBand);

        // Signature color-coded glowing pressure gasket ring right at the docking lip (Orange = IN, Emerald Green = OUT)
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.046, 10, 28), glowMat);
        collar.position.set(0, pipeCenterY, -1.048);
        collar.userData.portKind = slot.kind;
        portGroup.add(collar);

        // 4. Angled top louver cowl + crisp directional stencil badge (▼ IN ▼ Orange / ▲ OUT ▲ Green)
        const topCowl = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.16, 0.34), darkShroudMat);
        topCowl.position.set(0, 1.53, -0.72);
        topCowl.rotation.x = 0.22;
        topCowl.castShadow = true;
        portGroup.add(topCowl);

        const badgeTex = createBeltPortBadgeTexture(slot.kind);
        const badgePlate = new THREE.Mesh(
          new THREE.PlaneGeometry(1.02, 0.3),
          new THREE.MeshStandardMaterial({
            map: badgeTex,
            emissive: slot.kind === 'in' ? BELT_PORT_COLORS.inEmissive : BELT_PORT_COLORS.outEmissive,
            emissiveMap: badgeTex,
            emissiveIntensity: 0.52,
            roughness: 0.36,
          })
        );
        badgePlate.rotation.x = -Math.PI / 2 + 0.22;
        badgePlate.position.set(0, 1.625, -0.735);
        badgePlate.userData.portKind = slot.kind;
        portGroup.add(badgePlate);

        group.add(portGroup);
        return;
      }

      // 1. Grounded industrial stabilizer feet + hazard chevron sill plates supporting the heavy mouthpiece
      for (const fx of [-0.71, 0.71]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.54), hazardMat);
        foot.position.set(fx, 0.055, -0.78);
        foot.castShadow = true;
        foot.receiveShadow = true;
        portGroup.add(foot);

        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.44), darkShroudMat);
        leg.position.set(fx, 0.27, -0.78);
        leg.castShadow = true;
        leg.receiveShadow = true;
        portGroup.add(leg);
      }

      // Lower front hazard cross-threshold strip directly beneath the conveyor dock lip
      const baseStrip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.09, 0.14), hazardMat);
      baseStrip.position.set(0, 0.045, -0.96);
      baseStrip.receiveShadow = true;
      portGroup.add(baseStrip);

      // 2. Solid rear matte-carbon armor shroud anchoring cleanly back into recessed machine walls (z = -0.86..-0.18)
      const backHousing = new THREE.Mesh(new THREE.BoxGeometry(1.64, 1.24, 0.68), darkShroudMat);
      backHousing.position.set(0, 1.01, -0.52);
      backHousing.castShadow = true;
      backHousing.receiveShadow = true;
      portGroup.add(backHousing);

      // Pitch-black recessed interior shadow backplate at z = -0.865 (sits cleanly proud of flush walls like ST-08)
      const cavityBack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.04, 0.04), deepVoidMat);
      cavityBack.position.set(0, 1.01, -0.865);
      portGroup.add(cavityBack);

      // 3. Open hollow 3D mouthpiece tunnel shroud (z = -1.025..-0.86, inner clear span 1.34m W x 1.02m H!)
      // Bottom structural sill deck (top flush at y = 0.50m right under belt chassis pan!)
      const sillBed = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 0.38), darkShroudMat);
      sillBed.position.set(0, 0.44, -0.855);
      sillBed.castShadow = true;
      sillBed.receiveShadow = true;
      portGroup.add(sillBed);

      // Protruding metallic belt-dock apron tongue + recessed chrome transfer rollers inside the mouth
      const dockApron = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.065, 0.18), brushedFrameMat);
      dockApron.position.set(0, 0.465, -0.975);
      dockApron.castShadow = true;
      dockApron.receiveShadow = true;
      portGroup.add(dockApron);

      for (const rz of [-0.895, -0.955, -1.015]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.16, 10), steelRimMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(0, 0.495, rz);
        portGroup.add(roller);
      }

      // Heavy left & right armored side cheeks wrapping around the 1.26m conveyor rails with 4cm clearance per side
      for (const sSign of [-1, 1] as const) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.12, 0.32), carbonMat);
        cheek.position.set(sSign * 0.755, 1.01, -0.875);
        cheek.castShadow = true;
        cheek.receiveShadow = true;
        portGroup.add(cheek);

        // Dark inner tunnel side liner
        const innerLiner = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.02, 0.2), deepVoidMat);
        innerLiner.position.set(sSign * 0.665, 1.01, -0.955);
        portGroup.add(innerLiner);
      }

      // Heavy top lintel hood (bottom ceiling at y = 1.52m — generous 1.02m tall mouth!)
      const topHood = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.15, 0.34), carbonMat);
      topHood.position.set(0, 1.595, -0.875);
      topHood.castShadow = true;
      topHood.receiveShadow = true;
      portGroup.add(topHood);

      const ceilingLiner = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.02, 0.2), deepVoidMat);
      ceilingLiner.position.set(0, 1.515, -0.955);
      portGroup.add(ceilingLiner);

      // 4. Signature Satisfactory-style Flared Chamfered-Octagon Brushed-Steel Front Bezel Ring (z = -1.025)
      // Left & Right vertical steel collar rails
      for (const sSign of [-1, 1] as const) {
        const vRim = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.88, 0.11), brushedFrameMat);
        vRim.position.set(sSign * 0.765, 1.01, -1.0);
        vRim.castShadow = true;
        portGroup.add(vRim);

        // Flared brushed-chrome front lip face
        const vLip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.82, 0.04), steelRimMat);
        vLip.position.set(sSign * 0.755, 1.01, -1.045);
        portGroup.add(vLip);

        // 45° chamfered upper & lower corner gussets (iconic rounded-octagon Satisfactory mouthpiece!)
        const topCorner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.115, 0.115), brushedFrameMat);
        topCorner.position.set(sSign * 0.695, 1.515, -1.0);
        topCorner.rotation.z = sSign * (-Math.PI / 4);
        topCorner.castShadow = true;
        portGroup.add(topCorner);

        const botCorner = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.105, 0.115), brushedFrameMat);
        botCorner.position.set(sSign * 0.695, 0.505, -1.0);
        botCorner.rotation.z = sSign * (Math.PI / 4);
        botCorner.castShadow = true;
        portGroup.add(botCorner);

        // Industrial lower corner bolt studs
        for (const by of [0.64, 0.74]) {
          const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 6), steelRimMat);
          stud.rotation.z = Math.PI / 2;
          stud.position.set(sSign * 0.84, by, -0.99);
          portGroup.add(stud);
        }

        // 5. Glowing Side Indicator Wings/Tabs (Orange = IN, Emerald Green = OUT — matching Satisfactory!)
        const wingCowl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.14), darkShroudMat);
        wingCowl.position.set(sSign * 0.85, 1.01, -0.975);
        wingCowl.castShadow = true;
        portGroup.add(wingCowl);

        const sideGlow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.085), glowMat);
        sideGlow.position.set(sSign * 0.865, 1.01, -1.025);
        sideGlow.userData.portKind = slot.kind;
        portGroup.add(sideGlow);
      }

      // Top & Bottom horizontal brushed-steel collar bars
      const topRim = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.115, 0.115), brushedFrameMat);
      topRim.position.set(0, 1.595, -1.0);
      topRim.castShadow = true;
      portGroup.add(topRim);

      const topLip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.075, 0.04), steelRimMat);
      topLip.position.set(0, 1.595, -1.045);
      portGroup.add(topLip);

      const botRim = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.095, 0.12), brushedFrameMat);
      botRim.position.set(0, 0.445, -1.0);
      botRim.castShadow = true;
      portGroup.add(botRim);

      // Crisp glowing bottom dock-alignment chevron strip + upper status accent bar
      const bottomGlow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 0.06), glowMat);
      bottomGlow.position.set(0, 0.44, -1.055);
      bottomGlow.userData.portKind = slot.kind;
      portGroup.add(bottomGlow);

      const topGlow = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.055, 0.06), glowMat);
      topGlow.position.set(0, 1.665, -1.03);
      topGlow.userData.portKind = slot.kind;
      portGroup.add(topGlow);

      // 6. Angled top intake louver cowl + crisp directional stencil badge (▼ IN ▼ Orange / ▲ OUT ▲ Green)
      const topCowl = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.34), darkShroudMat);
      topCowl.position.set(0, 1.74, -0.78);
      topCowl.rotation.x = 0.22;
      topCowl.castShadow = true;
      portGroup.add(topCowl);

      const badgeTex = createBeltPortBadgeTexture(slot.kind);
      const badgePlate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.98, 0.3),
        new THREE.MeshStandardMaterial({
          map: badgeTex,
          emissive: slot.kind === 'in' ? BELT_PORT_COLORS.inEmissive : BELT_PORT_COLORS.outEmissive,
          emissiveMap: badgeTex,
          emissiveIntensity: 0.52,
          roughness: 0.36,
        })
      );
      badgePlate.rotation.x = -Math.PI / 2 + 0.22;
      badgePlate.position.set(0, 1.845, -0.795);
      badgePlate.userData.portKind = slot.kind;
      portGroup.add(badgePlate);

      group.add(portGroup);
    };

    const addStatusLed = (y: number) => {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.08, 0.08),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 0.95,
        })
      );
      bar.position.set(cx + Math.min(fullW * 0.35, 1.2), y, 0.72);
      group.add(bar);
      led = bar;
    };

    if (type === 'drop_drill') {
      const dd = createWorldDropDrillMesh();
      group.add(dd.group);
      group.userData.dropDrillAnim = {
        bodyCluster: dd.bodyCluster,
        fuelGlowMat: dd.fuelGlowMat,
        sparkGroup: dd.sparkGroup,
      };
      animPart = dd.augerGroup;
      led = dd.statusLed;
    } else if (isBeltType(type)) {
      // =========================================================================
      // 4.1 CONVEYOR BELTS Mk.1–Mk.5 (L-01 to L-05) — ~1.2m wide elevated tracks
      // - L-01 (Mk.1): Matte-black rubber chevron track, beveled Acid-Lime rail caps,
      //   chalk-white & carbon side stencil plates ("L-01"), cylindrical telescopic pylon.
      // - L-02 (Mk.2): Reinforced Bio-Teal side bumpers with chalk-white "L-02" stencil
      //   plates and chamfered carbon architectural support stanchion.
      // - L-03 (Mk.3): Heavy Industrial-Orange armored side ribs & exposed brushed-steel
      //   roller housings over a heavy brutalist carbon support stanchion ("L-03").
      // - L-04 (Mk.4): Sleek enclosed Cobalt-Blue glossy semi-shrouded rounded polymer
      //   rails with glowing Cyan inner guide strips & telescopic pylon ("L-04").
      // - L-05 (Mk.5): Apex Hot-Magenta & Chalk-White mag-lev accelerator rails with
      //   floating glowing guide strips, aerodynamic side cowlings & telescopic pylon ("L-05").
      // =========================================================================
      const tier = getBeltTier(type);
      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1a1f27', roughness: 0.44, metalness: 0.65 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });

      const tierPrimaryColor =
        tier === 1
          ? MARATHON_PALETTE.acidLime
          : tier === 2
            ? MARATHON_PALETTE.bioTeal
            : tier === 3
              ? '#ea6c12'
              : tier === 4
                ? MARATHON_PALETTE.cobalt
                : MARATHON_PALETTE.magenta;
      const tierGlowColor =
        tier === 1
          ? MARATHON_PALETTE.acidLime
          : tier === 2
            ? MARATHON_PALETTE.bioTeal
            : tier === 3
              ? '#f97316'
              : tier === 4
                ? '#38bdf8'
                : '#ff4d9e';

      const beltTierAccentMat = new THREE.MeshStandardMaterial({
        color: tierPrimaryColor,
        roughness: tier >= 4 ? 0.18 : tier === 2 ? 0.22 : 0.28,
        metalness: tier === 3 ? 0.32 : 0.12,
      });
      const beltGlowMat = new THREE.MeshStandardMaterial({
        color: tierGlowColor,
        emissive: tierGlowColor,
        emissiveIntensity: tier === 5 ? 1.55 : tier === 4 ? 1.15 : 0.85,
        roughness: 0.2,
      });
      const beltBedMat = new THREE.MeshStandardMaterial({
        map: this.beltSurfaceTexByTier[type],
        roughness: tier >= 4 ? 0.32 : tier === 3 ? 0.42 : 0.56,
        metalness: tier === 3 ? 0.52 : tier >= 4 ? 0.36 : 0.18,
      });

      const beltCode = `L-0${tier}`;
      const sideStencilTex = createMarathonBannerTexture({
        bg:
          tier === 1 || tier === 2
            ? MARATHON_PALETTE.chalkWhite
            : tier === 4
              ? MARATHON_PALETTE.cobalt
              : tier === 5
                ? MARATHON_PALETTE.chalkWhite
                : MARATHON_PALETTE.carbon,
        fg:
          tier === 1 || tier === 2 || tier === 5
            ? MARATHON_PALETTE.carbon
            : MARATHON_PALETTE.chalkWhite,
        accent: tier === 1 || tier === 2 ? MARATHON_PALETTE.carbon : tierPrimaryColor,
        code: beltCode,
        hazardRight: tier <= 2,
        dotCluster: tier <= 2,
        width: 512,
        height: 128,
      });
      const sideStencilMat = new THREE.MeshStandardMaterial({
        map: sideStencilTex,
        roughness: tier >= 4 ? 0.22 : 0.32,
        metalness: 0.12,
      });

      const railH = tier === 5 ? 0.34 : tier === 4 ? 0.34 : tier === 3 ? 0.31 : tier === 2 ? 0.29 : 0.27;
      const railTopOff = -0.07 + railH;

      // Helper: sleek Marathon telescopic / architectural support pylon (shared by flat & curved belts!)
      const buildBeltPylon = (beamY: number, footY: number): THREE.Group => {
        const pylon = new THREE.Group();
        const colH = Math.max(0.32, beamY - footY);
        const colMidY = (beamY + footY) * 0.5;

        // Wide cradle crossbeam hugging the 1.2m underside of the belt
        const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.09, 0.24), darkSteelMat);
        cradle.position.y = beamY;
        cradle.castShadow = true;
        pylon.add(cradle);

        if (tier === 2 || tier === 3) {
          // Architectural chamfered twin-flange carbon support stanchion (L-02 & L-03)
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.34), darkSteelMat);
          foot.position.y = footY + 0.04;
          foot.castShadow = true;
          foot.receiveShadow = true;
          pylon.add(foot);

          const post = new THREE.Mesh(new THREE.BoxGeometry(0.62, colH, 0.22), carbonMat);
          post.position.y = colMidY;
          post.castShadow = true;
          pylon.add(post);

          for (const sx of [-0.33, 0.33]) {
            const flange = new THREE.Mesh(new THREE.BoxGeometry(0.08, colH * 0.92, 0.28), gunmetalMat);
            flange.position.set(sx, colMidY, 0);
            pylon.add(flange);
          }

          const accentBand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.075, 0.26), beltTierAccentMat);
          accentBand.position.y = beamY - 0.12;
          pylon.add(accentBand);
        } else {
          // Sleek matte-carbon cylindrical telescopic support pylon with glowing trim collar (L-01, L-04, L-05)
          const footDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 14), darkSteelMat);
          footDisc.position.y = footY + 0.04;
          footDisc.castShadow = true;
          footDisc.receiveShadow = true;
          pylon.add(footDisc);

          const lowerSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, colH * 0.62, 12), carbonMat);
          lowerSleeve.position.y = footY + colH * 0.31;
          lowerSleeve.castShadow = true;
          pylon.add(lowerSleeve);

          const upperPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, colH * 0.48, 12), gunmetalMat);
          upperPiston.position.y = beamY - colH * 0.24;
          upperPiston.castShadow = true;
          pylon.add(upperPiston);

          // Signature Marathon glowing/accent trim collar ring around the telescopic joint
          const collarRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.185, 0.185, 0.055, 14),
            tier >= 4 ? beltGlowMat : beltTierAccentMat
          );
          collarRing.position.y = footY + colH * 0.58;
          pylon.add(collarRing);

          // Subtle foot trim ring
          const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.31, 0.025, 14), chromeMat);
          baseRing.position.y = footY + 0.085;
          pylon.add(baseRing);
        }
        return pylon;
      };

      const createSideSpur = (signX: -1 | 1, spurYOff = 0): THREE.Group => {
        const spur = new THREE.Group();
        spur.position.y = spurYOff;
        const spurBed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.155, 0.9), beltBedMat);
        spurBed.position.set(signX * 0.74, 0.618, 0);
        spurBed.castShadow = true;
        spurBed.receiveShadow = true;
        spur.add(spurBed);

        for (const sz of [-0.52, 0.52]) {
          const sRail = new THREE.Mesh(
            new THREE.BoxGeometry(0.56, railH, 0.12),
            tier === 4 ? beltTierAccentMat : carbonMat
          );
          sRail.position.set(signX * 0.74, 0.68, sz);
          spur.add(sRail);

          const sCap = new THREE.Mesh(
            new THREE.BoxGeometry(0.56, 0.06, 0.135),
            tier === 4 ? beltGlowMat : beltTierAccentMat
          );
          sCap.position.set(signX * 0.74, 0.68 + railH * 0.5, sz);
          spur.add(sCap);
        }
        spur.visible = false;
        group.add(spur);
        return spur;
      };

      if (beltCurve !== 'straight' || !beltProfile.isFlat) {
        // Unified C1-continuous 3D swept conveyor ribbon (seamlessly bends vertically over hills, crests,
        // valleys, foundation transitions & 90° horizontal curves with tier-accurate L-01..L-05 profiles!)
        const steps = beltCurve === 'straight' ? 10 : 14;

        const ribbonBed = new THREE.Mesh(
          this.createBeltRibbonGeometry(beltCurve, beltProfile, -0.46, 0.46, -0.08, 0.08, steps),
          beltBedMat
        );
        ribbonBed.userData.isBeltDeck = true;
        ribbonBed.castShadow = true;
        ribbonBed.receiveShadow = true;
        group.add(ribbonBed);

        for (const [sL, sR] of [
          [-0.6, -0.465],
          [0.465, 0.6],
        ]) {
          const isLeft = sL < 0;
          if (tier === 1) {
            // L-01: Matte-carbon rail + chalk-white lower outer trim + beveled Acid-Lime cap
            const rMesh = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL, sR, -0.07, railTopOff, steps),
              carbonMat
            );
            rMesh.castShadow = true;
            group.add(rMesh);
            const wTrim = new THREE.Mesh(
              this.createBeltRibbonGeometry(
                beltCurve,
                beltProfile,
                isLeft ? sL - 0.014 : sR - 0.015,
                isLeft ? sL + 0.015 : sR + 0.014,
                -0.06,
                0.08,
                steps
              ),
              glossyWhiteMat
            );
            group.add(wTrim);
            const cMesh = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL - 0.008, sR + 0.008, railTopOff - 0.01, railTopOff + 0.05, steps),
              beltTierAccentMat
            );
            group.add(cMesh);
          } else if (tier === 2) {
            // L-02: Reinforced Bio-Teal glossy side bumpers + chalk-white upper inlay strip
            const rMesh = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL, sR, -0.08, railTopOff + 0.02, steps),
              beltTierAccentMat
            );
            rMesh.castShadow = true;
            group.add(rMesh);
            const wInlay = new THREE.Mesh(
              this.createBeltRibbonGeometry(
                beltCurve,
                beltProfile,
                isLeft ? sL - 0.012 : sR - 0.01,
                isLeft ? sL + 0.01 : sR + 0.012,
                0.02,
                railTopOff - 0.03,
                steps
              ),
              glossyWhiteMat
            );
            group.add(wInlay);
          } else if (tier === 3) {
            // L-03: Matte-carbon rail core + brushed-steel roller track + heavy Industrial-Orange cap
            const rMesh = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL, sR, -0.08, railTopOff - 0.02, steps),
              carbonMat
            );
            rMesh.castShadow = true;
            group.add(rMesh);
            const steelBand = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL - 0.012, sR + 0.012, -0.04, 0.04, steps),
              chromeMat
            );
            group.add(steelBand);
            const oCap = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL - 0.01, sR + 0.01, railTopOff - 0.04, railTopOff + 0.055, steps),
              beltTierAccentMat
            );
            group.add(oCap);
          } else if (tier === 4) {
            // L-04: Enclosed glossy Cobalt-Blue semi-shrouded curved polymer rails + inner Cyan glow strip
            const rMesh = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL - 0.01, sR + 0.01, -0.09, railTopOff + 0.02, steps),
              beltTierAccentMat
            );
            rMesh.castShadow = true;
            group.add(rMesh);
            // Semi-shroud inward lip curving over outer track edge
            const shroudLip = new THREE.Mesh(
              this.createBeltRibbonGeometry(
                beltCurve,
                beltProfile,
                isLeft ? -0.58 : 0.34,
                isLeft ? -0.34 : 0.58,
                railTopOff - 0.03,
                railTopOff + 0.055,
                steps
              ),
              beltTierAccentMat
            );
            shroudLip.castShadow = true;
            group.add(shroudLip);
            const glowStrip = new THREE.Mesh(
              this.createBeltRibbonGeometry(
                beltCurve,
                beltProfile,
                isLeft ? -0.47 : 0.44,
                isLeft ? -0.44 : 0.47,
                0.085,
                0.135,
                steps
              ),
              beltGlowMat
            );
            group.add(glowStrip);
          } else {
            // L-05: Hot-Magenta & Chalk-White aerodynamic mag-lev cowlings + floating glowing guide strips
            const lowerCowling = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL - 0.014, sR + 0.014, -0.08, 0.1, steps),
              glossyWhiteMat
            );
            lowerCowling.castShadow = true;
            group.add(lowerCowling);
            const upperCowling = new THREE.Mesh(
              this.createBeltRibbonGeometry(beltCurve, beltProfile, sL - 0.008, sR + 0.008, 0.1, railTopOff + 0.04, steps),
              beltTierAccentMat
            );
            upperCowling.castShadow = true;
            group.add(upperCowling);
            // Floating glowing Hot-Magenta mag-lev accelerator guide rails hovering along inner channel!
            const magStrip = new THREE.Mesh(
              this.createBeltRibbonGeometry(
                beltCurve,
                beltProfile,
                isLeft ? -0.46 : 0.42,
                isLeft ? -0.42 : 0.46,
                0.12,
                0.185,
                steps
              ),
              beltGlowMat
            );
            group.add(magStrip);
          }
        }

        // Centered adaptive-height Marathon telescopic support pylon cleanly anchored into terrain
        const mid = this.evalBeltRibbonFrame(beltCurve, beltProfile, 0.5);
        const pylon = buildBeltPylon(mid.relY + 0.52, Math.min(0, mid.relY) - 0.48);
        pylon.position.set(mid.x, 0, mid.z);
        pylon.rotation.y = Math.atan2(-mid.tx, -mid.tz);
        group.add(pylon);

        if (beltCurve === 'straight') {
          beltSpurs = {
            left: createSideSpur(-1, mid.relY),
            right: createSideSpur(1, mid.relY),
          };
        }
      } else {
        // Crisp flat straight Marathon conveyor belt mesh (1.2m wide, seamless 2.02m tile overlap)
        const beltLen = TILE_SIZE + 0.02;
        const trackGroup = new THREE.Group();
        trackGroup.position.set(0, 0.62, 0);

        // Main scrolling track bed (top surface at y = 0.62 + 0.08 = 0.70m)
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, beltLen), beltBedMat);
        bed.userData.isBeltDeck = true;
        bed.castShadow = true;
        bed.receiveShadow = true;
        trackGroup.add(bed);

        // Underside structural chassis spine
        const underPan = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, beltLen), darkSteelMat);
        underPan.position.y = -0.09;
        trackGroup.add(underPan);

        // Tier-specific side rails, armored ribs, cowlings & crisp side stencil plates (matching Page 25!)
        for (const sxSign of [-1, 1] as const) {
          const sx = sxSign * 0.535;
          if (tier === 1) {
            // L-01: Matte-carbon rail body, chalk-white lower stencil skirt ("L-01"), beveled Acid-Lime top rail cap
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.25, beltLen), carbonMat);
            rail.position.set(sx, 0.055, 0);
            rail.castShadow = true;
            trackGroup.add(rail);

            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.06, beltLen), beltTierAccentMat);
            cap.position.set(sx, 0.205, 0);
            cap.castShadow = true;
            trackGroup.add(cap);

            // Chalk-white & carbon "L-01" side fascia plate
            const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 1.56), glossyWhiteMat);
            skirt.position.set(sxSign * 0.605, 0.03, 0);
            trackGroup.add(skirt);
            const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.145), sideStencilMat);
            plate.position.set(sxSign * 0.622, 0.03, 0);
            plate.rotation.y = sxSign > 0 ? Math.PI / 2 : -Math.PI / 2;
            trackGroup.add(plate);
          } else if (tier === 2) {
            // L-02: Reinforced Bio-Teal polymer side bumpers + recessed chalk-white "L-02" stencil plates
            const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, beltLen), beltTierAccentMat);
            bumper.position.set(sx, 0.075, 0);
            bumper.castShadow = true;
            trackGroup.add(bumper);

            const innerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, beltLen), darkSteelMat);
            innerTrim.position.set(sxSign * 0.47, 0.19, 0);
            trackGroup.add(innerTrim);

            // Crisp chalk-white side stencil inlay ("L-02" + hazard stripes)
            const plateBack = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 1.48), glossyWhiteMat);
            plateBack.position.set(sxSign * 0.612, 0.075, 0);
            trackGroup.add(plateBack);
            const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.165), sideStencilMat);
            plate.position.set(sxSign * 0.63, 0.075, 0);
            plate.rotation.y = sxSign > 0 ? Math.PI / 2 : -Math.PI / 2;
            trackGroup.add(plate);
          } else if (tier === 3) {
            // L-03: Heavy Industrial-Orange armored side ribs & exposed brushed-steel roller housings
            const coreRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, beltLen), carbonMat);
            coreRail.position.set(sx, 0.055, 0);
            coreRail.castShadow = true;
            trackGroup.add(coreRail);

            // Exposed brushed-steel cylindrical roller bearings along the rail flank
            for (const rz of [-0.72, -0.24, 0.24, 0.72]) {
              const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 10), chromeMat);
              roller.rotation.z = Math.PI / 2;
              roller.position.set(sxSign * 0.56, 0.01, rz);
              trackGroup.add(roller);
              // Heavy Industrial-Orange armored rib bracket clamping each roller bay
              const rib = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.24, 0.22), beltTierAccentMat);
              rib.position.set(sxSign * 0.545, 0.095, rz);
              rib.castShadow = true;
              trackGroup.add(rib);
            }
            const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.06, beltLen), beltTierAccentMat);
            topBar.position.set(sx, 0.22, 0);
            trackGroup.add(topBar);

            const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.13), sideStencilMat);
            plate.position.set(sxSign * 0.636, 0.095, 0);
            plate.rotation.y = sxSign > 0 ? Math.PI / 2 : -Math.PI / 2;
            trackGroup.add(plate);
          } else if (tier === 4) {
            // L-04: Sleek enclosed Cobalt-Blue semi-shrouded glossy rounded polymer rails + glowing Cyan strips
            const outerShell = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.31, beltLen), beltTierAccentMat);
            outerShell.position.set(sxSign * 0.54, 0.095, 0);
            outerShell.castShadow = true;
            trackGroup.add(outerShell);

            // Rounded glossy cylindrical shoulder bevel along upper outer edge
            const bevelCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, beltLen, 10), beltTierAccentMat);
            bevelCyl.rotation.x = Math.PI / 2;
            bevelCyl.position.set(sxSign * 0.54, 0.245, 0);
            trackGroup.add(bevelCyl);

            // Semi-shrouded inward hood lip overhanging outer track edge (matching Page 25 L-04!)
            const shroudHood = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, beltLen), beltTierAccentMat);
            shroudHood.position.set(sxSign * 0.45, 0.275, 0);
            shroudHood.castShadow = true;
            trackGroup.add(shroudHood);

            // Glowing Cyan inner accelerator guide strip
            const cyanStrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, beltLen), beltGlowMat);
            cyanStrip.position.set(sxSign * 0.455, 0.135, 0);
            trackGroup.add(cyanStrip);

            const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.16), sideStencilMat);
            plate.position.set(sxSign * 0.625, 0.095, 0);
            plate.rotation.y = sxSign > 0 ? Math.PI / 2 : -Math.PI / 2;
            trackGroup.add(plate);
          } else {
            // L-05: Apex Hot-Magenta & Chalk-White mag-lev accelerator rails + floating glowing guide strips
            // Sleek bubbly chalk-white lower aerodynamic side cowling
            const whiteCowl = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.16, beltLen), glossyWhiteMat);
            whiteCowl.position.set(sxSign * 0.545, 0.025, 0);
            whiteCowl.castShadow = true;
            trackGroup.add(whiteCowl);

            // Glossy Hot-Magenta upper sculpted aerodynamic accelerator rail
            const magRail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, beltLen), beltTierAccentMat);
            magRail.position.set(sxSign * 0.54, 0.185, 0);
            magRail.castShadow = true;
            trackGroup.add(magRail);

            const magBevel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, beltLen, 10), beltTierAccentMat);
            magBevel.rotation.x = Math.PI / 2;
            magBevel.position.set(sxSign * 0.535, 0.255, 0);
            trackGroup.add(magBevel);

            // Floating glowing Hot-Magenta mag-lev guide strip suspended cleanly inside the rail channel
            const floatStrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.058, beltLen), beltGlowMat);
            floatStrip.position.set(sxSign * 0.43, 0.16, 0);
            trackGroup.add(floatStrip);

            // White aerodynamic cowling side stencil ("L-05")
            const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.14), sideStencilMat);
            plate.position.set(sxSign * 0.632, 0.025, 0);
            plate.rotation.y = sxSign > 0 ? Math.PI / 2 : -Math.PI / 2;
            trackGroup.add(plate);
          }
        }
        group.add(trackGroup);

        beltSpurs = {
          left: createSideSpur(-1, 0),
          right: createSideSpur(1, 0),
        };

        // Single clean centered telescopic / architectural Marathon support pylon per 2m segment
        const pylon = buildBeltPylon(0.51, 0);
        pylon.position.set(0, 0, 0);
        group.add(pylon);
      }
    } else if (type === 'miner') {
      // =========================================================================
      // 1.1 EXTRACTOR MK.1 (M-01) — ~6m tall, 4m wide (3x3 centered footprint)
      // Matte-carbon rectangular gantry, bubbly acid-lime motor housing, horizontal
      // chalk-white pill tank, rotary bore & pistons, white waist cradle, glowing
      // emerald-green square OUTPUT chute, and right-side maintenance ladder.
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#2b323c', roughness: 0.34, metalness: 0.78 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.06 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.25, metalness: 0.08 });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#25c95e', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.25,
        metalness: 0.1,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.18 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Matte-carbon rectangular gantry exoskeleton (4m wide x 3.8m deep x 4.58m frame top)
      const colX = 1.72;
      const colZ = 1.66;
      const colH = 4.46;
      const colThick = 0.44;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          // Heavy bolted footplate
          addBox(0.72, 0.14, 0.72, sx * colX, 0.07, sz * colZ, carbonMat);
          addBox(0.56, 0.08, 0.56, sx * colX, 0.18, sz * colZ, gunmetalMat);
          // Main vertical carbon steel column
          addBox(colThick, colH, colThick, sx * colX, 0.14 + colH / 2, sz * colZ, carbonMat);
          // Upper inner corner gusset bracket
          addBox(0.36, 0.36, 0.36, sx * (colX - 0.24), 3.86, sz * (colZ - 0.24), gunmetalMat);
        }
      }

      // Ground perimeter tie-rails (left, right, back — front stays open around drill & white cradle)
      addBox(0.34, 0.24, colZ * 2, -colX, 0.18, 0, carbonMat);
      addBox(0.34, 0.24, colZ * 2, colX, 0.18, 0, carbonMat);
      addBox(colX * 2, 0.24, 0.34, 0, 0.18, colZ, carbonMat);

      // Vertical Marathon stencil decals on front columns ("TRAXUS // EXT", "+", lower acid-lime hazard slashes)
      const colStencilTex = createMarathonColumnTexture({
        verticalLabel: 'TRAXUS // EXT',
        bottomHazard: true,
      });
      addDecal(0.38, 3.65, -colX, 2.1, -colZ - colThick / 2 - 0.008, Math.PI, colStencilTex);
      addDecal(0.38, 3.65, colX, 2.1, -colZ - colThick / 2 - 0.008, Math.PI, colStencilTex);
      addDecal(0.38, 3.65, -colX - colThick / 2 - 0.008, 2.1, -colZ, -Math.PI / 2, colStencilTex);

      // Heavy upper perimeter header beams (y = 4.02..4.60)
      const beamY = 4.31;
      const beamH = 0.58;
      const beamT = 0.48;
      const spanW = colX * 2 + colThick; // 3.88m
      const spanD = colZ * 2 + colThick; // 3.76m
      addBox(spanW, beamH, beamT, 0, beamY, -colZ, carbonMat);
      addBox(spanW, beamH, beamT, 0, beamY, colZ, carbonMat);
      addBox(beamT, beamH, spanD, -colX, beamY, 0, carbonMat);
      addBox(beamT, beamH, spanD, colX, beamY, 0, carbonMat);
      // Central bearing bridge spanning the top gantry to support motor & drill head
      addBox(spanW - 0.4, 0.36, 1.48, 0, 4.24, 0, gunmetalMat);
      addBox(spanW - 0.2, 0.12, spanD - 0.2, 0, 4.56, 0, carbonMat);

      // Crisp Swiss graphic header banners on all 4 upper beams (matching Page 3 concept art)
      const frontHeaderTex = createMarathonBannerTexture({
        leftPlus: true,
        dotCluster: true,
        hazardRight: true,
        hazardRatio: 0.48,
      });
      addDecal(spanW - 0.24, beamH - 0.08, 0, beamY, -colZ - beamT / 2 - 0.008, Math.PI, frontHeaderTex);

      const sideHeaderTex = createMarathonBannerTexture({
        code: 'M-01',
        dotCluster: true,
        rightPlus: true,
      });
      addDecal(spanD - 0.24, beamH - 0.08, -colX - beamT / 2 - 0.008, beamY, 0, -Math.PI / 2, sideHeaderTex);
      addDecal(spanD - 0.24, beamH - 0.08, colX + beamT / 2 + 0.008, beamY, 0, Math.PI / 2, sideHeaderTex);

      const rearHeaderTex = createMarathonBannerTexture({
        code: 'M-01',
        subcode: 'TRAXUS // EXT',
        hazardRight: true,
        hazardRatio: 0.36,
      });
      addDecal(spanW - 0.24, beamH - 0.08, 0, beamY, colZ + beamT / 2 + 0.008, 0, rearHeaderTex);

      // 2. Chunky bubbly rounded-corner glossy acid-lime polymer motor housing (y = 4.56..6.02m)
      const motorDome = new THREE.Mesh(createRoundedBoxGeometry(2.34, 1.46, 2.24, 0.42, 5), glossyLimeMat);
      motorDome.position.set(0, 5.29, -0.22);
      motorDome.castShadow = true;
      motorDome.receiveShadow = true;
      group.add(motorDome);

      // Molded subtle vertical recessed seam channels & top louver panel on motor dome
      for (const sx of [-0.54, 0.54]) {
        const seam = new THREE.Mesh(createRoundedBoxGeometry(0.06, 1.38, 2.28, 0.025, 2), carbonMat);
        seam.position.set(sx, 5.29, -0.22);
        group.add(seam);
      }
      addBox(0.92, 0.08, 0.72, 0, 6.01, -0.22, gunmetalMat);

      // Horizontal pill-shaped chalk-white hydraulic tank bolted to the back-right of the motor dome
      const tankGroup = new THREE.Group();
      tankGroup.position.set(0.46, 5.18, 1.18);
      const whitePill = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.06, 10, 20), glossyWhiteMat);
      whitePill.rotation.z = Math.PI / 2;
      whitePill.castShadow = true;
      whitePill.receiveShadow = true;
      tankGroup.add(whitePill);
      for (const tx of [-0.42, 0.42]) {
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.475, 0.475, 0.1, 18), carbonMat);
        strap.rotation.z = Math.PI / 2;
        strap.position.x = tx;
        tankGroup.add(strap);
        const mountLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.34), gunmetalMat);
        mountLeg.position.set(tx, -0.36, 0);
        tankGroup.add(mountLeg);
      }
      const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.16, 12), chromeMat);
      tankCap.rotation.z = Math.PI / 2;
      tankCap.position.x = 0.98;
      tankGroup.add(tankCap);
      group.add(tankGroup);

      // Insulated rooftop power terminal mast on rear-left crown (matches getPowerPinPos y = 6.08)
      const pMast = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 1.38, 10), gunmetalMat);
      pMast.position.set(-1.18, 5.28, 1.15);
      pMast.castShadow = true;
      group.add(pMast);
      const pInsulator = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), glossyWhiteMat);
      pInsulator.position.set(-1.18, 5.92, 1.15);
      group.add(pInsulator);
      const pCap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), glossyLimeMat);
      pCap.position.set(-1.18, 6.08, 1.15);
      group.add(pCap);

      // 3. Central vertical rotary bore drill assembly & ribbed dark hydraulic pistons
      const gearbox = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.64, 0.88, 16), gunmetalMat);
      gearbox.position.set(0, 3.66, 0);
      gearbox.castShadow = true;
      group.add(gearbox);
      const gearFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.14, 16), carbonMat);
      gearFlange.position.set(0, 3.24, 0);
      group.add(gearFlange);

      // Twin heavy ribbed dark hydraulic pistons flanking the bore head
      for (const px of [-0.88, 0.88]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.75, 12), carbonMat);
        cyl.position.set(px, 3.12, 0.24);
        cyl.castShadow = true;
        group.add(cyl);
        for (let r = 0; r < 6; r++) {
          const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.08, 12), gunmetalMat);
          rib.position.set(px, 2.38 + r * 0.28, 0.24);
          group.add(rib);
        }
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.48, 10), chromeMat);
        rod.position.set(px, 1.62, 0.24);
        group.add(rod);
        addBox(0.32, 0.22, 0.32, px, 0.94, 0.24, gunmetalMat);
      }

      // Looping black ribbed rubber conduits draping from upper gantry underside into bore head
      for (const hOff of [-0.22, 0, 0.22]) {
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.18, 4.08, -0.82 + hOff),
          new THREE.Vector3(0.95, 3.42, -0.58 + hOff),
          new THREE.Vector3(0.58, 3.36, -0.35 + hOff),
          new THREE.Vector3(0.42, 3.68, -0.15 + hOff),
        ]);
        const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 14, 0.055, 8, false), rubberHoseMat);
        hose.castShadow = true;
        group.add(hose);
      }

      // Animated rotating rotary drill column + auger flights
      const drillGroup = new THREE.Group();
      drillGroup.position.set(0, 0, 0);
      const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.25, 14), gunmetalMat);
      mainShaft.position.y = 1.85;
      mainShaft.castShadow = true;
      drillGroup.add(mainShaft);

      const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.44, 0.56, 8), carbonMat);
      chuck.position.y = 2.68;
      chuck.castShadow = true;
      drillGroup.add(chuck);

      const augerCone = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.45, 6), chromeMat);
      augerCone.rotation.x = Math.PI;
      augerCone.position.y = 0.72;
      augerCone.castShadow = true;
      drillGroup.add(augerCone);

      for (let i = 0; i < 4; i++) {
        const flight = new THREE.Mesh(new THREE.TorusGeometry(0.46 - i * 0.06, 0.075, 6, 14), carbonMat);
        flight.rotation.x = Math.PI / 2 + 0.16;
        flight.rotation.y = i * 0.95;
        flight.position.y = 1.65 - i * 0.34;
        drillGroup.add(flight);
      }
      group.add(drillGroup);
      animPart = drillGroup;

      // 4. Chalk-white rectangular structural cradle & glowing emerald-green square OUTPUT chute
      // Internal ore collector hopper connecting drill bore forward to waist chute
      addBox(1.24, 1.08, 1.56, 0, 1.05, -0.82, gunmetalMat);
      addBox(1.36, 0.24, 1.44, 0, 1.68, -0.82, carbonMat);

      // Crisp chalk-white grounded U-frame cradle wrapping lower front (matching Page 3)
      const cradleZ = -1.72;
      addBox(1.62, 0.18, 0.28, 0, 0.09, cradleZ, glossyWhiteMat);
      addBox(1.62, 0.18, 0.32, 0, 0.46, cradleZ, glossyWhiteMat);
      for (const wx of [-0.72, 0.72]) {
        addBox(0.2, 2.02, 0.28, wx, 1.08, cradleZ, glossyWhiteMat);
        addBox(0.2, 0.22, 1.04, wx, 2.0, -1.24, glossyWhiteMat);
      }
      addBox(1.64, 0.18, 0.28, 0, 2.04, cradleZ, glossyWhiteMat);

      // Bubbly acid-lime collector duct feeding seamlessly into the standardized front belt mouthpiece
      const chuteShroud = new THREE.Mesh(createRoundedBoxGeometry(1.52, 1.24, 0.62, 0.18, 4), glossyLimeMat);
      chuteShroud.position.set(0, 1.02, -1.96);
      chuteShroud.castShadow = true;
      chuteShroud.receiveShadow = true;
      group.add(chuteShroud);

      // 5. Compact dark steel maintenance ladder up the right gantry flank
      const ladX = colX + colThick / 2 + 0.14;
      for (const rz of [-0.72, -0.28]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 4.46, 8), gunmetalMat);
        rail.position.set(ladX, 2.26, rz);
        rail.castShadow = true;
        group.add(rail);
      }
      for (let r = 0; r < 14; r++) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8), chromeMat);
        rung.rotation.x = Math.PI / 2;
        rung.position.set(ladX, 0.28 + r * 0.31, -0.5);
        group.add(rung);
      }
      for (const by of [0.85, 2.15, 3.45, 4.3]) {
        addBox(0.18, 0.06, 0.08, ladX - 0.08, by, -0.72, carbonMat);
        addBox(0.18, 0.06, 0.08, ladX - 0.08, by, -0.28, carbonMat);
      }

      // Status LED bar integrated into the upper front header
      const m1Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.1, 0.08),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      m1Led.position.set(0, 4.62, -colZ - beamT / 2 + 0.02);
      group.add(m1Led);
      led = m1Led;
    } else if (type === 'miner_mk2') {
      // =========================================================================
      // 1.2 EXTRACTOR MK.2 (M-02) — ~8m tall, 4.5m wide stance (3x3 centered)
      // Splayed heavy hydraulic footpads & armored legs, towering matte-carbon
      // frame, bubbly bio-teal dome-cap, twin vertical chalk-white stabilizer
      // tanks with acid-lime collar rings & braided looping conduits, heavy
      // twin-piston rotary bore, bio-teal/emerald OUTPUT chute, and right-side
      // elevated mini-catwalk with acid-lime safety railings & steel ladder.
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#28303b', roughness: 0.32, metalness: 0.8 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#161b22', roughness: 0.78, metalness: 0.12 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.2, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.3,
        roughness: 0.22,
        metalness: 0.1,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.2 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Four heavy splayed matte-carbon hydraulic legs & armored footpads (~4.5m stance)
      const legAnkleTex = createMarathonColumnTexture({
        topCode: 'M-02',
        bottomHazard: true,
      });
      const legPlusTex = createMarathonColumnTexture({
        topCode: '+',
        bottomHazard: false,
      });

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const fx = sx * 2.02;
          const fz = sz * 1.96;
          // Wide heavy beveled hydraulic footpad + cleats
          addBox(0.92, 0.16, 0.92, fx, 0.08, fz, carbonMat);
          addBox(0.74, 0.1, 0.74, fx, 0.2, fz, gunmetalMat);
          addBox(0.24, 0.1, 0.98, fx, 0.05, fz, gunmetalMat);

          // Upright armored lower ankle housing
          const ax = sx * 1.92;
          const az = sz * 1.84;
          addBox(0.62, 1.32, 0.58, ax, 0.86, az, carbonMat);
          addBox(0.42, 0.24, 0.66, ax, 1.48, az, gunmetalMat);

          // Marathon leg decals on front legs
          if (sz < 0) {
            addDecal(
              0.52,
              1.18,
              ax,
              0.86,
              az - 0.298,
              Math.PI,
              sx > 0 ? legAnkleTex : legPlusTex
            );
          }

          // Heavy angled upper thigh strut linking ankle up into lower tower collar
          addStrutBetween(
            new THREE.Vector3(ax, 1.32, az),
            new THREE.Vector3(sx * 0.98, 2.78, sz * 0.96),
            0.4,
            0.38,
            carbonMat
          );
          // Parallel articulated hydraulic shock piston + dark actuator sleeve
          addStrutBetween(
            new THREE.Vector3(sx * 1.72, 0.45, sz * 1.66),
            new THREE.Vector3(sx * 1.18, 1.72, sz * 1.14),
            0.22,
            0.22,
            gunmetalMat,
            true
          );
          addStrutBetween(
            new THREE.Vector3(sx * 1.18, 1.72, sz * 1.14),
            new THREE.Vector3(sx * 0.84, 2.52, sz * 0.82),
            0.12,
            0.12,
            chromeMat,
            true
          );
        }
      }

      // 2. Tall broader matte-carbon armored structural tower frame (y = 2.5..6.8m)
      addBox(2.74, 0.48, 2.58, 0, 2.74, 0, carbonMat);
      addBox(2.86, 0.14, 2.7, 0, 2.98, 0, gunmetalMat);

      const towerColX = 1.16;
      const towerColZ = 1.08;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(0.42, 4.18, 0.42, sx * towerColX, 4.78, sz * towerColZ, carbonMat);
          // Vertical outer I-beam reinforcement ribs
          addBox(0.14, 3.88, 0.5, sx * (towerColX + 0.18), 4.78, sz * towerColZ, gunmetalMat);
        }
      }
      // Mid-tower ring girder & top crown girder
      addBox(2.76, 0.34, 2.58, 0, 4.66, 0, gunmetalMat);
      addBox(2.96, 0.5, 2.7, 0, 6.62, 0, carbonMat);

      // Diagonal structural X-bracing on back & side bays
      addStrutBetween(new THREE.Vector3(-1.12, 3.05, 1.12), new THREE.Vector3(1.12, 4.6, 1.12), 0.14, 0.14, gunmetalMat);
      addStrutBetween(new THREE.Vector3(1.12, 3.05, 1.12), new THREE.Vector3(-1.12, 4.6, 1.12), 0.14, 0.14, gunmetalMat);

      // Upper front armored header shield with crisp "M-02 / CYBERACME // MK2" banner & side hazard slashes
      addBox(2.72, 1.24, 0.28, 0, 5.96, -1.32, carbonMat);
      const mk2FrontBanner = createMarathonBannerTexture({
        code: 'M-02',
        subcode: 'CYBERACME // MK2',
        rightPlus: true,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(2.14, 1.06, 0.22, 5.98, -1.468, Math.PI, mk2FrontBanner);

      const mk2SideHazard = createMarathonBannerTexture({
        hazardRight: true,
        hazardRatio: 0.92,
        width: 512,
        height: 360,
      });
      addDecal(0.56, 0.96, -1.06, 5.98, -1.468, Math.PI, mk2SideHazard);
      addDecal(2.36, 1.02, 0, 5.98, 1.38, 0, mk2FrontBanner);

      // Mid-front "CYBERACME // MK2" nameplate right above output chute
      addBox(2.44, 0.44, 0.2, 0, 2.84, -1.34, carbonMat);
      const midFrontPlate = createMarathonBannerTexture({
        subcode: 'CYBERACME // MK2',
        rightPlus: true,
        width: 1024,
        height: 180,
      });
      addDecal(2.3, 0.36, 0, 2.84, -1.448, Math.PI, midFrontPlate);

      // 3. Oversized bubbly bio-teal glossy polymer dome-cap crowning the rig (y = 6.62..8.04m)
      const tealCrown = new THREE.Mesh(createRoundedBoxGeometry(2.86, 1.46, 2.54, 0.56, 6), glossyTealMat);
      tealCrown.position.set(0, 7.34, 0);
      tealCrown.castShadow = true;
      tealCrown.receiveShadow = true;
      group.add(tealCrown);

      // Molded polymer center rib channels & dark structural collar bezel
      for (const sx of [-0.62, 0.62]) {
        const crownSeam = new THREE.Mesh(createRoundedBoxGeometry(0.07, 1.38, 2.58, 0.03, 2), carbonMat);
        crownSeam.position.set(sx, 7.34, 0);
        group.add(crownSeam);
      }
      addBox(0.95, 0.14, 0.95, 0, 8.04, 0.25, gunmetalMat);

      // High-voltage insulated rooftop power pin mast (matches getPowerPinPos y = 8.12)
      const pMast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.32, 10), gunmetalMat);
      pMast2.position.set(-1.12, 7.38, 0.95);
      pMast2.castShadow = true;
      group.add(pMast2);
      const pIns2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12), glossyWhiteMat);
      pIns2.position.set(-1.12, 7.96, 0.95);
      group.add(pIns2);
      const pCap2 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), glossyTealMat);
      pCap2.position.set(-1.12, 8.12, 0.95);
      group.add(pCap2);

      // 4. Twin vertical pill-shaped chalk-white stabilizer tanks with acid-lime collar rings & braided conduits
      for (const sx of [-1, 1]) {
        const tx = sx * 1.82;
        const tz = -0.22;
        const pillTank = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.32, 10, 20), glossyWhiteMat);
        pillTank.position.set(tx, 5.44, tz);
        pillTank.castShadow = true;
        pillTank.receiveShadow = true;
        group.add(pillTank);

        // Twin bold acid-lime collar rings per tank (exact Page 4 accent!)
        for (const ringY of [5.96, 4.9]) {
          const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.495, 0.495, 0.18, 20), glossyLimeMat);
          collar.position.set(tx, ringY, tz);
          collar.castShadow = true;
          group.add(collar);
          // Heavy carbon clamp bracket bolting tank to tower column
          addBox(0.62, 0.22, 0.34, sx * 1.44, ringY, tz, carbonMat);
        }

        // Bottom brushed-steel manifold valve bell
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.26, 12), gunmetalMat);
        valve.position.set(tx, 4.24, tz);
        group.add(valve);

        // Thick braided dark conduits looping gracefully down from both stabilizer tanks into the drill collar
        for (const cOff of [-0.14, 0.14]) {
          const conduitCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(tx, 4.22, tz + cOff),
            new THREE.Vector3(sx * 1.62, 3.62, -0.58 + cOff),
            new THREE.Vector3(sx * 1.05, 3.52, -0.78 + cOff),
            new THREE.Vector3(sx * 0.56, 4.18, -0.42 + cOff),
          ]);
          const conduit = new THREE.Mesh(new THREE.TubeGeometry(conduitCurve, 16, 0.088, 8, false), rubberHoseMat);
          conduit.castShadow = true;
          group.add(conduit);
        }
      }

      // 5. Heavy twin-piston rotary bore column (animated!)
      for (const px of [-0.66, 0.66]) {
        const pistonBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 12), carbonMat);
        pistonBarrel.position.set(px, 4.55, 0.24);
        pistonBarrel.castShadow = true;
        group.add(pistonBarrel);
        for (let r = 0; r < 5; r++) {
          const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 12), gunmetalMat);
          rib.position.set(px, 3.6 + r * 0.42, 0.24);
          group.add(rib);
        }
        const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.85, 10), chromeMat);
        pistonRod.position.set(px, 2.48, 0.24);
        group.add(pistonRod);
      }

      const drillGroup = new THREE.Group();
      drillGroup.position.set(0, 0, 0);
      const boreCore = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 5.2, 16), gunmetalMat);
      boreCore.position.y = 2.9;
      boreCore.castShadow = true;
      drillGroup.add(boreCore);

      const boreDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.96, 12), carbonMat);
      boreDrum.position.y = 3.72;
      boreDrum.castShadow = true;
      drillGroup.add(boreDrum);

      const coreGlowRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.075, 8, 18),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.bioTeal,
          emissive: MARATHON_PALETTE.bioTeal,
          emissiveIntensity: 0.95,
          roughness: 0.25,
        })
      );
      coreGlowRing.rotation.x = Math.PI / 2;
      coreGlowRing.position.y = 2.38;
      drillGroup.add(coreGlowRing);

      const lowerHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 1.15, 10), carbonMat);
      lowerHousing.position.y = 1.62;
      lowerHousing.castShadow = true;
      drillGroup.add(lowerHousing);

      const boreCone = new THREE.Mesh(new THREE.ConeGeometry(0.66, 1.55, 8), chromeMat);
      boreCone.rotation.x = Math.PI;
      boreCone.position.y = 0.78;
      boreCone.castShadow = true;
      drillGroup.add(boreCone);

      for (let i = 0; i < 5; i++) {
        const flight = new THREE.Mesh(new THREE.TorusGeometry(0.54 - i * 0.06, 0.085, 6, 14), carbonMat);
        flight.rotation.x = Math.PI / 2 + 0.18;
        flight.rotation.y = i * 0.85;
        flight.position.y = 1.92 - i * 0.34;
        drillGroup.add(flight);
      }
      group.add(drillGroup);
      animPart = drillGroup;

      // 6. Chunky sculpted bio-teal discharge collector feeding into the standardized front belt mouthpiece
      addBox(1.48, 1.24, 1.56, 0, 1.16, -0.82, gunmetalMat);
      const chuteOuter = new THREE.Mesh(createRoundedBoxGeometry(1.56, 1.36, 0.78, 0.2, 4), glossyTealMat);
      chuteOuter.position.set(0, 1.12, -1.86);
      chuteOuter.castShadow = true;
      chuteOuter.receiveShadow = true;
      group.add(chuteOuter);

      // Bolted bio-teal side ear flanges matching Page 4
      for (const sx of [-0.82, 0.82]) {
        const ear = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.72, 0.56, 0.07, 3), glossyTealMat);
        ear.position.set(sx, 1.12, -1.94);
        ear.castShadow = true;
        group.add(ear);
      }

      // 7. Elevated right-side mini-catwalk platform with bright acid-lime safety railings & steel ladder
      const cwX0 = 1.34;
      const cwX1 = 2.78;
      const cwZ0 = -1.04;
      const cwZ1 = 1.24;
      const cwY = 2.72;
      addBox(cwX1 - cwX0, 0.14, cwZ1 - cwZ0, (cwX0 + cwX1) / 2, cwY, (cwZ0 + cwZ1) / 2, carbonMat);
      addBox(cwX1 - cwX0 - 0.14, 0.04, cwZ1 - cwZ0 - 0.14, (cwX0 + cwX1) / 2, cwY + 0.08, (cwZ0 + cwZ1) / 2, gunmetalMat);
      // Angled structural knee-braces supporting cantilevered catwalk
      for (const bz of [-0.72, 0.88]) {
        addStrutBetween(new THREE.Vector3(1.16, 1.62, bz), new THREE.Vector3(2.64, cwY - 0.05, bz), 0.14, 0.14, carbonMat);
      }
      // Bright acid-lime tubular handrails (outer +X, rear +Z, front-inner -Z leaving front-right ladder gap)
      const railH = 1.04;
      const addRailSpan = (ax: number, az: number, bx: number, bz: number) => {
        for (const ry of [cwY + railH, cwY + railH * 0.54]) {
          addStrutBetween(new THREE.Vector3(ax, ry, az), new THREE.Vector3(bx, ry, bz), 0.052, 0.052, glossyLimeMat, true);
        }
        addStrutBetween(new THREE.Vector3(ax, cwY + 0.12, az), new THREE.Vector3(bx, cwY + 0.12, bz), 0.04, 0.1, glossyLimeMat);
      };
      addRailSpan(cwX1 - 0.04, cwZ0 + 0.04, cwX1 - 0.04, cwZ1 - 0.04); // Outer right rail
      addRailSpan(cwX0 + 0.04, cwZ1 - 0.04, cwX1 - 0.04, cwZ1 - 0.04); // Rear rail
      addRailSpan(cwX0 + 0.04, cwZ0 + 0.04, cwX0 + 0.72, cwZ0 + 0.04); // Front-inner guard before ladder gate
      // Vertical railing stanchions
      const stanchions: Array<[number, number]> = [
        [cwX1 - 0.04, cwZ0 + 0.04],
        [cwX1 - 0.04, 0.1],
        [cwX1 - 0.04, cwZ1 - 0.04],
        [cwX0 + 0.72, cwZ1 - 0.04],
        [cwX0 + 0.04, cwZ1 - 0.04],
        [cwX0 + 0.04, cwZ0 + 0.04],
        [cwX0 + 0.72, cwZ0 + 0.04],
      ];
      for (const [px, pz] of stanchions) {
        addBox(0.055, railH, 0.055, px, cwY + railH / 2 + 0.04, pz, glossyLimeMat);
      }

      // Vertical brushed-steel maintenance ladder descending from catwalk front-right edge down to ground
      const ladZ2 = cwZ0 - 0.08;
      for (const lx of [2.16, 2.64]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, cwY + 0.42, 8), chromeMat);
        rail.position.set(lx, (cwY + 0.42) / 2, ladZ2);
        rail.castShadow = true;
        group.add(rail);
      }
      for (let r = 0; r < 9; r++) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 8), chromeMat);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(2.4, 0.28 + r * 0.3, ladZ2);
        group.add(rung);
      }

      // Status LED strip integrated into upper front header
      const m2Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.11, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      m2Led.position.set(0, 6.66, -1.42);
      group.add(m2Led);
      led = m2Led;
    } else if (type === 'miner_mk3') {
      // =========================================================================
      // 1.3 EXTRACTOR MK.3 (M-03) — ~10.5m tall, 5.5m wide x 5.5m deep (3x3 centered)
      // Imposing matte-black brutalist exoskeleton tower clamping a glowing hot-magenta
      // plasma-core resonance bore, wrapped with 3 stacked chunky inflated hot-magenta
      // & chalk-white capacitor pods on both flanks, exposed dark cooling ducts,
      // overhead bio-teal telemetry fins, vertical bio-teal status strips, and a
      // centered emerald-green glowing square conveyor OUTPUT chute on the front base.
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.82 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.18, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.22, metalness: 0.1 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const plasmaCoreMat = new THREE.MeshStandardMaterial({
        color: '#ff4dd2',
        emissive: '#e81c92',
        emissiveIntensity: 1.55,
        roughness: 0.15,
        metalness: 0.1,
      });
      const plasmaInnerMat = new THREE.MeshStandardMaterial({
        color: '#ffe4f7',
        emissive: '#ff66d9',
        emissiveIntensity: 2.0,
        roughness: 0.1,
      });
      const tealGlowMat = new THREE.MeshStandardMaterial({
        color: '#2dd4bf',
        emissive: '#14b8a6',
        emissiveIntensity: 1.3,
        roughness: 0.2,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.26, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.3,
        roughness: 0.22,
        metalness: 0.1,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.2 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Monumental matte-black brutalist base plinth (5.1m x 2.15m x 5.1m)
      const baseBlock = new THREE.Mesh(createRoundedBoxGeometry(5.12, 2.12, 5.06, 0.24, 3), carbonMat);
      baseBlock.position.set(0, 1.08, 0);
      baseBlock.castShadow = true;
      baseBlock.receiveShadow = true;
      group.add(baseBlock);

      // Lower armored base skirt & corner feet
      addBox(5.26, 0.22, 5.2, 0, 0.11, 0, gunmetalMat);

      // Angled front & side acid-lime hazard shoulder pads + bio-teal / acid-lime corner accent stripes (Page 5!)
      const baseHazardTex = createMarathonBannerTexture({
        hazardRight: true,
        hazardRatio: 0.94,
        width: 512,
        height: 220,
      });
      for (const sx of [-1, 1]) {
        // Bold glowing corner color-block strips on front-left/right base shoulders
        addBox(0.24, 1.56, 0.26, sx * 2.48, 1.15, -2.42, sx > 0 ? glossyTealMat : glossyLimeMat);
        addBox(0.95, 0.24, 0.65, sx * 1.65, 2.2, -1.95, carbonMat);
        // Upper-base diagonal acid-lime hazard panels on flanks
        addDecal(1.65, 0.62, sx * 2.57, 1.05, -0.7, sx > 0 ? Math.PI / 2 : -Math.PI / 2, baseHazardTex);
        // Side louvered radiator blocks at rear flanks
        for (let l = 0; l < 4; l++) {
          addBox(0.28, 0.16, 1.25, sx * 2.54, 0.55 + l * 0.34, 1.25, gunmetalMat);
        }
      }

      // Crisp lower base front nameplates flanking the centered emerald OUTPUT chute
      const m3BasePlate = createMarathonBannerTexture({
        code: 'M-03',
        subcode: 'ARACHNE // APEX',
        dotCluster: true,
        width: 768,
        height: 360,
      });
      addDecal(1.55, 0.85, -1.62, 1.18, -2.538, Math.PI, m3BasePlate);
      const m3LeftHazard = createMarathonBannerTexture({
        leftPlus: true,
        hazardRight: true,
        hazardRatio: 0.62,
        width: 768,
        height: 360,
      });
      addDecal(1.55, 0.85, 1.62, 1.18, -2.538, Math.PI, m3LeftHazard);

      // 2. Towering matte-black brutalist exoskeleton frame (y = 2.1..9.88m)
      const colX = 1.38;
      const colZ = 1.36;
      const colH = 7.72;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(0.56, colH, 0.56, sx * colX, 2.12 + colH / 2, sz * colZ, carbonMat);
          // Inner brushed-gunmetal structural channel
          addBox(0.22, colH - 0.5, 0.62, sx * (colX - 0.2), 2.12 + colH / 2, sz * colZ, gunmetalMat);
        }
      }

      // Vertical acid-lime/black hazard slash strips & white "+" marks on front exoskeleton pillars
      const pillarStripeTex = createMarathonColumnTexture({
        bottomHazard: true,
      });
      addDecal(0.42, 4.6, colX, 5.1, -colZ - 0.288, Math.PI, pillarStripeTex);
      addDecal(0.42, 4.6, -colX, 5.1, -colZ - 0.288, Math.PI, pillarStripeTex);

      // Vertical glowing bio-teal status strips lining the inner bore bay columns (exact spec detail!)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 5.2, 0.11), tealGlowMat);
          strip.position.set(sx * 1.04, 5.15, sz * 1.04);
          group.add(strip);
        }
      }

      // Heavy brutalist X-bracing diagonals framing the glowing magenta plasma bore on front & rear
      for (const sz of [-1, 1]) {
        const bz = sz * 1.18;
        addStrutBetween(new THREE.Vector3(-1.2, 2.65, bz), new THREE.Vector3(1.2, 5.15, bz), 0.26, 0.22, carbonMat);
        addStrutBetween(new THREE.Vector3(1.2, 2.65, bz), new THREE.Vector3(-1.2, 5.15, bz), 0.26, 0.22, carbonMat);
        addStrutBetween(new THREE.Vector3(-1.2, 5.15, bz), new THREE.Vector3(1.2, 7.65, bz), 0.26, 0.22, carbonMat);
        addStrutBetween(new THREE.Vector3(1.2, 5.15, bz), new THREE.Vector3(-1.2, 7.65, bz), 0.26, 0.22, carbonMat);
      }

      // Upper brutalist monolith crown block (y = 7.75..9.88m)
      addBox(3.42, 2.14, 3.36, 0, 8.82, 0, carbonMat);
      addBox(3.52, 0.18, 3.46, 0, 7.76, 0, gunmetalMat);
      addBox(3.26, 0.18, 3.2, 0, 9.96, 0, gunmetalMat);

      const m3CrownBanner = createMarathonBannerTexture({
        code: 'M-03',
        subcode: 'ARACHNE // APEX',
        rightPlus: true,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(3.05, 1.38, 0, 8.98, -1.688, Math.PI, m3CrownBanner);
      addDecal(3.05, 1.38, 0, 8.98, 1.688, 0, m3CrownBanner);

      const m3CrownHazard = createMarathonBannerTexture({
        hazardRight: true,
        hazardRatio: 0.96,
        width: 1024,
        height: 140,
      });
      addDecal(2.96, 0.34, 0, 8.05, -1.688, Math.PI, m3CrownHazard);
      addDecal(2.96, 0.34, 0, 8.05, 1.688, 0, m3CrownHazard);

      // Twin overhead bio-teal telemetry fins rising to ~10.5m total height (exact match to Page 5!)
      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.88, 0.95, 0.08, 3), glossyTealMat);
        fin.position.set(sx * 1.15, 10.22, -0.35);
        fin.rotation.x = -0.22;
        fin.castShadow = true;
        group.add(fin);
      }

      // High-voltage insulated power terminal mast on rear-left crown (matches getPowerPinPos y = 10.56)
      const pMast3 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.72, 10), gunmetalMat);
      pMast3.position.set(-1.25, 10.18, 1.18);
      pMast3.castShadow = true;
      group.add(pMast3);
      const pCap3 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), glossyMagentaMat);
      pCap3.position.set(-1.25, 10.56, 1.18);
      group.add(pCap3);

      // 3. Glowing hot-magenta plasma-core resonance bore column (animated spinning containment cage!)
      const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 5.75, 18), plasmaCoreMat);
      coreTube.position.set(0, 5.02, 0);
      group.add(coreTube);

      const innerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 5.85, 12), plasmaInnerMat);
      innerBeam.position.set(0, 5.02, 0);
      group.add(innerBeam);

      // Animated rotating plasma resonance rings & tungsten bore head
      const drillGroup = new THREE.Group();
      drillGroup.position.set(0, 0, 0);
      for (let i = 0; i < 4; i++) {
        const ry = 2.95 + i * 1.38;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.085, 8, 18), gunmetalMat);
        ring.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.12 : -0.12);
        ring.position.y = ry;
        drillGroup.add(ring);

        const glowCoil = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.055, 8, 18), plasmaInnerMat);
        glowCoil.rotation.x = Math.PI / 2;
        glowCoil.position.y = ry;
        drillGroup.add(glowCoil);
      }
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.2, 0.24), carbonMat);
        blade.position.set(Math.cos(ang) * 0.9, 5.0, Math.sin(ang) * 0.9);
        blade.rotation.y = -ang;
        drillGroup.add(blade);
      }
      const plasmaCone = new THREE.Mesh(new THREE.ConeGeometry(0.74, 1.6, 8), plasmaCoreMat);
      plasmaCone.rotation.x = Math.PI;
      plasmaCone.position.y = 0.85;
      drillGroup.add(plasmaCone);
      group.add(drillGroup);
      animPart = drillGroup;

      // 4. Three stacked chunky inflated hot-magenta & chalk-white capacitor pods wrapping both sides (Page 5!)
      const podLabelTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.magenta,
        fg: MARATHON_PALETTE.chalkWhite,
        code: 'M-03',
        dotCluster: true,
        width: 512,
        height: 220,
      });

      for (const sx of [-1, 1]) {
        const px = sx * 2.08;
        for (let tierIdx = 0; tierIdx < 3; tierIdx++) {
          const py = 3.45 + tierIdx * 1.72;
          const podGroup = new THREE.Group();
          podGroup.position.set(px, py, 0);

          // Front glossy hot-magenta inflated capsule segment
          const magBody = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 1.52, 20), glossyMagentaMat);
          magBody.rotation.x = Math.PI / 2;
          magBody.position.z = -0.32;
          magBody.castShadow = true;
          magBody.receiveShadow = true;
          podGroup.add(magBody);

          const magFrontCap = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 14), glossyMagentaMat);
          magFrontCap.position.z = -1.08;
          magFrontCap.castShadow = true;
          podGroup.add(magFrontCap);

          // Rear chalk-white rounded end-cap segment (iconic Marathon two-tone pill!)
          const whiteTail = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.62, 20), glossyWhiteMat);
          whiteTail.rotation.x = Math.PI / 2;
          whiteTail.position.z = 0.74;
          whiteTail.castShadow = true;
          podGroup.add(whiteTail);

          const whiteBackCap = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 14), glossyWhiteMat);
          whiteBackCap.position.z = 1.05;
          whiteBackCap.castShadow = true;
          podGroup.add(whiteBackCap);

          // Recessed matte-carbon divider collar + tower mounting yoke
          const seamBand = new THREE.Mesh(new THREE.CylinderGeometry(0.655, 0.655, 0.08, 20), carbonMat);
          seamBand.rotation.x = Math.PI / 2;
          seamBand.position.z = 0.43;
          podGroup.add(seamBand);

          const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 1.55), gunmetalMat);
          yoke.position.set(-sx * 0.42, 0, 0);
          podGroup.add(yoke);

          if (tierIdx === 2) {
            const podDecal = new THREE.Mesh(
              new THREE.PlaneGeometry(1.12, 0.44),
              new THREE.MeshStandardMaterial({ map: podLabelTex, roughness: 0.24, metalness: 0.06 })
            );
            podDecal.position.set(sx * 0.648, 0, -0.32);
            podDecal.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
            podGroup.add(podDecal);
          }

          group.add(podGroup);
        }

        // Exposed dark ribbed cooling ducts curving from upper crown down behind the capacitor pods into base
        for (const dOff of [-0.26, 0.08, 0.42]) {
          const ductCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * 1.45, 9.15, 0.65 + dOff * 0.6),
            new THREE.Vector3(sx * 2.12, 8.65, 1.25 + dOff * 0.4),
            new THREE.Vector3(sx * 2.16, 5.2, 1.48 + dOff * 0.3),
            new THREE.Vector3(sx * 2.08, 2.1, 1.32 + dOff * 0.3),
          ]);
          const duct = new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 18, 0.11, 8, false), rubberHoseMat);
          duct.castShadow = true;
          group.add(duct);
        }
      }

      // 5. Standardized front belt OUTPUT mouthpiece is mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front monolith crown
      const m3Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.12, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      m3Led.position.set(0, 9.74, -1.69);
      group.add(m3Led);
      led = m3Led;
    } else if (type === 'smelter') {
      // =========================================================================
      // 2.1 THERMAL KILN (S-09) — ~5.5m tall, 4m wide, 6m long (2x3 footprint)
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // Boxy matte-carbon & chalk-white industrial base, massive chunky bubbly
      // rounded-corner crimson-red overhanging furnace cowl ("S-09 / TRAXUS // KILN",
      // "+ DANGER +"), glowing orange molten-slag viewport slit, tall squared-off
      // matte-black exhaust stack with acid-lime collar, orange recessed back INPUT
      // chute (lx=0, z=+5.005), and emerald-green front OUTPUT chute (lx=0, z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.22, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.28, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const moltenGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9a2e',
        emissive: '#ff4d00',
        emissiveIntensity: 1.85,
        roughness: 0.18,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.08 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Boxy matte-carbon lower industrial base chassis with chalk-white architectural perimeter ribs (Page 8!)
      addBox(3.76, 0.18, 5.56, 1.0, 0.09, 2.0, gunmetalMat);
      addBox(3.56, 2.04, 5.32, 1.0, 1.2, 2.0, carbonMat);

      // Thick crisp chalk-white structural frame collars wrapping the front, mid-waist, and rear of the dark base
      for (const ribZ of [-0.52, 2.38, 4.52]) {
        const rib = new THREE.Mesh(createRoundedBoxGeometry(3.84, 2.18, 0.42, 0.1, 3), glossyWhiteMat);
        rib.position.set(1.0, 1.15, ribZ);
        rib.castShadow = true;
        rib.receiveShadow = true;
        group.add(rib);
      }
      // Upper chalk-white perimeter sill bars along both flanks
      for (const sx of [-0.82, 2.82]) {
        addBox(0.24, 0.24, 5.18, sx, 2.14, 2.0, glossyWhiteMat);
      }

      // Exposed dark ribbed hydraulic/fuel umbilical hoses looping cleanly along both side flanks of the base
      for (const sx of [-1, 1]) {
        const hx = sx < 0 ? -0.84 : 2.84;
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(hx, 2.18, 0.15),
          new THREE.Vector3(hx + sx * 0.18, 1.55, 0.55),
          new THREE.Vector3(hx + sx * 0.16, 1.5, 1.55),
          new THREE.Vector3(hx, 2.12, 2.05),
        ]);
        const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 16, 0.075, 8, false), rubberHoseMat);
        hose.castShadow = true;
        group.add(hose);

        const vertPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.82, 10), gunmetalMat);
        vertPipe.position.set(hx + sx * 0.08, 1.18, 3.25);
        vertPipe.castShadow = true;
        group.add(vertPipe);
      }

      // 2. Massive chunky bubbly rounded-corner Crimson-Red overhanging furnace cowl (Page 8 centerpiece!)
      const crimsonCowl = new THREE.Mesh(createRoundedBoxGeometry(2.44, 2.18, 5.66, 0.44, 6), glossyCrimsonMat);
      crimsonCowl.position.set(1.76, 3.3, 2.04);
      crimsonCowl.castShadow = true;
      crimsonCowl.receiveShadow = true;
      group.add(crimsonCowl);

      // Subtle recessed panel groove along the top ridge of the crimson hood (keeps side & end decals uninterrupted)
      const cowlTopRidge = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.06, 4.75, 0.02, 2), carbonMat);
      cowlTopRidge.position.set(1.76, 4.39, 2.04);
      group.add(cowlTopRidge);

      // Bold Swiss graphic stencil decals across the smooth crimson cowl ("S-09 / TRAXUS // KILN", "+ DANGER +")
      const s09FlankTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.crimson,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.carbon,
        code: 'S-09',
        subcode: 'TRAXUS // KILN',
        hazardRight: true,
        hazardRatio: 0.42,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(4.15, 1.26, 2.988, 3.3, 2.04, Math.PI / 2, s09FlankTex);

      const s09DangerTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.crimson,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.carbon,
        code: 'DANGER',
        leftPlus: true,
        rightPlus: true,
        width: 768,
        height: 360,
      });
      addDecal(1.42, 0.78, 1.76, 3.3, -0.798, Math.PI, s09DangerTex);
      addDecal(1.42, 0.78, 1.76, 3.3, 4.878, 0, s09DangerTex);

      // 3. Matte-carbon upper furnace flue housing & glowing orange molten-slag viewport slits (lx = 0 side)
      addBox(1.68, 1.66, 4.18, -0.02, 3.06, 2.28, carbonMat);
      addBox(1.76, 0.22, 4.26, -0.02, 3.92, 2.28, gunmetalMat);

      // Glowing molten-slag viewport recess framed in armored dark steel (visible on left flank AND front!)
      addBox(0.24, 0.56, 2.12, -0.82, 2.52, 1.62, gunmetalMat);
      const sideSlagGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 1.84), moltenGlowMat);
      sideSlagGlow.position.set(-0.91, 2.52, 1.62);
      group.add(sideSlagGlow);

      addBox(1.16, 0.52, 0.22, -0.02, 2.52, 0.14, gunmetalMat);
      const frontSlagGlow = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.26, 0.12), moltenGlowMat);
      frontSlagGlow.position.set(-0.02, 2.52, 0.04);
      group.add(frontSlagGlow);

      // 4. Tall squared-off matte-black exhaust stack with iconic Acid-Lime roof collar (y = 3.92..5.52m!)
      const limeCollar = new THREE.Mesh(createRoundedBoxGeometry(1.04, 0.44, 1.04, 0.08, 3), glossyLimeMat);
      limeCollar.position.set(-0.04, 4.16, 1.38);
      limeCollar.castShadow = true;
      group.add(limeCollar);

      addBox(0.76, 1.24, 0.76, -0.04, 4.9, 1.38, carbonMat);
      // Recessed black chimney flue opening at top
      addBox(0.56, 0.14, 0.56, -0.04, 5.49, 1.38, chuteInteriorMat);

      // Insulated rooftop power terminal mast on rear flue deck (matches getPowerPinPos local (-0.05, 4.92, 3.68))
      const pMastS9 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.88, 10), gunmetalMat);
      pMastS9.position.set(-0.05, 4.42, 3.68);
      pMastS9.castShadow = true;
      group.add(pMastS9);
      const pCapS9 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), glossyLimeMat);
      pCapS9.position.set(-0.05, 4.92, 3.68);
      group.add(pCapS9);

      // 5. Dedicated Linear Conveyor Ports on lx = 0 (x = 0.0):
      //    Front Emerald-Green OUTPUT chute (z = -1.005) & Back Orange INPUT chute (z = +5.005)
      // Standardized front/back belt mouthpieces are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated on the front upper matte-carbon header brow
      const s9Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.1, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      s9Led.position.set(-0.02, 3.86, 0.16);
      group.add(s9Led);
      led = s9Led;
    } else if (type === 'constructor') {
      // =========================================================================
      // 2.3 AUTO-FABRICATOR (C-35) — ~5.5m tall, 4.5m wide, 6.5m long (2x3 footprint)
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // Crisp chalk-white & matte-carbon boxy industrial shell with open recessed
      // central fabrication bay revealing an animated robotic stamping/laser arm,
      // chunky glossy bubbly acid-lime rounded cowling hood across the top rear,
      // thick matte-black articulated power cables looping down both sides,
      // 1 orange back INPUT chute (lx=0, z=+5.005) & 1 emerald front OUTPUT chute (lx=0, z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.25, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.2, metalness: 0.08 });
      const bayLightMat = new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        emissive: '#e2e8f0',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });
      const laserGlowMat = new THREE.MeshStandardMaterial({
        color: '#d9ff4d',
        emissive: MARATHON_PALETTE.acidLime,
        emissiveIntensity: 1.6,
        roughness: 0.18,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.08 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Matte-carbon armored base plinth & crisp chalk-white lower fairing (y = 0..1.45m)
      addBox(4.06, 0.22, 5.72, 1.0, 0.11, 2.0, carbonMat);
      for (const sx of [-0.95, 2.95]) {
        for (const sz of [-0.72, 4.72]) {
          addBox(0.52, 0.34, 0.52, sx, 0.17, sz, gunmetalMat);
        }
      }
      const lowerShell = new THREE.Mesh(createRoundedBoxGeometry(4.12, 1.32, 5.62, 0.16, 3), glossyWhiteMat);
      lowerShell.position.set(1.0, 0.88, 2.0);
      lowerShell.castShadow = true;
      lowerShell.receiveShadow = true;
      group.add(lowerShell);

      // 2. Crisp chalk-white & matte-carbon architectural frame around the OPEN central fabrication bay (y = 1.45..4.68m)
      // Front structural wall & rear structural bay wall enclosing the recessed center chamber
      const frontPillarBlock = new THREE.Mesh(createRoundedBoxGeometry(4.12, 3.16, 1.18, 0.16, 3), glossyWhiteMat);
      frontPillarBlock.position.set(1.0, 2.96, -0.22);
      frontPillarBlock.castShadow = true;
      frontPillarBlock.receiveShadow = true;
      group.add(frontPillarBlock);

      const rearPillarBlock = new THREE.Mesh(createRoundedBoxGeometry(4.12, 3.16, 1.46, 0.16, 3), carbonMat);
      rearPillarBlock.position.set(1.0, 2.96, 4.08);
      rearPillarBlock.castShadow = true;
      rearPillarBlock.receiveShadow = true;
      group.add(rearPillarBlock);

      // Upper chalk-white roof canopy spanning cleanly over the open bay
      const upperCanopy = new THREE.Mesh(createRoundedBoxGeometry(4.14, 0.96, 5.56, 0.18, 3), glossyWhiteMat);
      upperCanopy.position.set(1.0, 4.22, 2.0);
      upperCanopy.castShadow = true;
      upperCanopy.receiveShadow = true;
      group.add(upperCanopy);

      // Dark matte-carbon bay interior walls, beveled aperture frame & bright overhead LED light strips
      addBox(3.72, 0.24, 3.05, 1.0, 1.56, 1.88, gunmetalMat);
      addBox(3.72, 0.22, 3.05, 1.0, 3.68, 1.88, carbonMat);
      // Recessed central machinery bulkhead & dark framing trim around open side windows
      addBox(0.86, 2.15, 2.75, 1.0, 2.62, 2.78, carbonMat);
      for (const sx of [-1.02, 3.02]) {
        addBox(0.14, 2.28, 0.18, sx, 2.62, 0.42, carbonMat);
        addBox(0.14, 2.28, 0.18, sx, 2.62, 3.3, carbonMat);
        addBox(0.14, 0.18, 3.06, sx, 3.7, 1.86, carbonMat);
        addBox(0.14, 0.18, 3.06, sx, 1.54, 1.86, carbonMat);
      }
      // Illuminated interior fabrication worklights
      for (const lx of [0.1, 1.9]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 2.2), bayLightMat);
        strip.position.set(lx, 3.55, 1.82);
        group.add(strip);
      }

      // Crisp Swiss typography decals on upper & lower white side flanks ("C-35", "+ TRAXUS // FAB", acid-lime hazard slashes!)
      const c35UpperBanner = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.acidLime,
        code: 'C-35',
        subcode: 'TRAXUS // FAB',
        hazardRight: true,
        hazardRatio: 0.42,
        width: 1024,
        height: 260,
      });
      const c35LowerBanner = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.acidLime,
        subcode: 'TRAXUS // FAB',
        leftPlus: true,
        hazardRight: true,
        hazardRatio: 0.46,
        width: 1024,
        height: 240,
      });
      for (const sx of [-1, 1]) {
        const fx = sx < 0 ? -1.078 : 3.078;
        const fRot = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
        addDecal(3.85, 0.72, fx, 4.22, 1.75, fRot, c35UpperBanner);
        addDecal(2.75, 0.62, fx, 0.92, 1.75, fRot, c35LowerBanner);
        // Compact recessed dark diagnostic screen on front flank pillar
        addBox(0.1, 0.68, 0.56, sx < 0 ? -1.04 : 3.04, 2.65, -0.22, carbonMat);
        addBox(0.06, 0.44, 0.42, sx < 0 ? -1.07 : 3.07, 2.68, -0.22, gunmetalMat);
      }

      // 3. Precision Articulated Robotic Stamping / Laser Arm inside the open fabrication bay (animated!)
      // Machined central fabrication anvil bed
      addBox(1.56, 0.34, 1.48, 1.0, 1.76, 1.78, gunmetalMat);
      addBox(1.12, 0.1, 1.04, 1.0, 1.96, 1.78, chromeMat);

      workbayAnchor = new THREE.Group();
      workbayAnchor.position.set(1.0, 2.01, 1.78);
      workbayAnchor.scale.setScalar(1.55);
      workbayAnchor.visible = false;
      group.add(workbayAnchor);

      const armGroup = new THREE.Group();
      armGroup.position.set(1.0, 2.52, 1.78);
      // Vertical telescopic gantry piston
      const pistonStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.12, 12), chromeMat);
      pistonStem.position.y = 0.68;
      armGroup.add(pistonStem);
      // Articulated robotic shoulder turret
      const turret = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.68), carbonMat);
      turret.position.y = 0.18;
      turret.castShadow = true;
      armGroup.add(turret);
      // Twin angled hydraulic press/welding calipers
      for (const ax of [-0.36, 0.36]) {
        const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.22), gunmetalMat);
        upperArm.position.set(ax, -0.14, 0);
        upperArm.rotation.z = ax < 0 ? 0.24 : -0.24;
        armGroup.add(upperArm);
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.14), chromeMat);
        finger.position.set(ax * 0.72, -0.42, 0);
        armGroup.add(finger);
      }
      // Glowing acid-lime precision laser/stamp nozzle
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.32, 10), gunmetalMat);
      nozzle.position.y = -0.22;
      armGroup.add(nozzle);
      const laserRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 14), laserGlowMat);
      laserRing.rotation.x = Math.PI / 2;
      laserRing.position.y = -0.34;
      armGroup.add(laserRing);
      group.add(armGroup);
      animPart = armGroup;

      // 4. Chunky glossy bubbly Acid-Lime rounded cowling hood curving across the top rear (y = 4.35..5.52m!)
      const limeHood = new THREE.Mesh(createRoundedBoxGeometry(3.86, 1.18, 2.48, 0.44, 6), glossyLimeMat);
      limeHood.position.set(1.0, 4.92, 3.52);
      limeHood.castShadow = true;
      limeHood.receiveShadow = true;
      group.add(limeHood);

      // Sweeping rounded acid-lime overhead coolant spine capsule reaching forward along the roof
      const limeSpine = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 2.35, 10, 18), glossyLimeMat);
      limeSpine.rotation.x = Math.PI / 2;
      limeSpine.position.set(2.05, 4.98, 1.55);
      limeSpine.castShadow = true;
      group.add(limeSpine);

      // Insulated rooftop power terminal mast on rear-left cowling (matches getPowerPinPos local (-0.15, 5.56, 3.72))
      const pMastC35 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.62, 10), gunmetalMat);
      pMastC35.position.set(-0.15, 5.22, 3.72);
      group.add(pMastC35);
      const pCapC35 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), glossyLimeMat);
      pCapC35.position.set(-0.15, 5.56, 3.72);
      group.add(pCapC35);

      // Thick matte-black articulated power cables looping dramatically down both rear flanks (Page 10 signature!)
      for (const sx of [-1, 1]) {
        const cxSide = sx < 0 ? -1.04 : 3.04;
        for (const cOff of [-0.22, 0.14]) {
          const cableCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(cxSide - sx * 0.25, 4.78, 3.65 + cOff),
            new THREE.Vector3(cxSide + sx * 0.24, 3.85, 3.82 + cOff),
            new THREE.Vector3(cxSide + sx * 0.28, 1.72, 3.92 + cOff),
            new THREE.Vector3(cxSide + sx * 0.14, 1.25, 3.45 + cOff),
            new THREE.Vector3(cxSide - sx * 0.12, 1.62, 3.15 + cOff),
          ]);
          const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 22, 0.11, 8, false), rubberHoseMat);
          cable.castShadow = true;
          group.add(cable);
        }
      }

      // 5. Dedicated Linear Conveyor Ports on lx = 0 (x = 0.0):
      //    Front Emerald-Green OUTPUT chute (z = -1.005) & Back Orange INPUT chute (z = +5.005)
      // Standardized front/back belt mouthpieces are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated on the front upper chalk-white header brow
      const c35Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.1, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      c35Led.position.set(1.0, 4.38, -0.82);
      group.add(c35Led);
      led = c35Led;
    } else if (type === 'assembler') {
      // =========================================================================
      // 2.4 DUAL-FEED INTEGRATOR (A-77) — ~7m tall, 7.5m wide, 8m long (4x4 footprint)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+7.0] (cz = +3.0)
      // Broad matte-carbon base platform with horizontal white/teal buffer pills,
      // illuminated glass-framed central assembly chamber containing twin synchronized
      // articulated robotic welding arms, oversized chunky bubbly bio-teal & chalk-white
      // polymer side pods, cantilevered cobalt-blue overhead control bridge with acid-lime
      // safety catwalk & railings, 2 side-by-side orange back INPUT chutes (lx=1, 2; z=+7.005)
      // and 1 emerald-green front OUTPUT chute (lx=1; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.2, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.24, metalness: 0.12 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.22, metalness: 0.08 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        roughness: 0.08,
        metalness: 0.18,
        transparent: true,
        opacity: 0.24,
      });
      const bayLightMat = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#e0f2fe',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      const weldGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.8,
        roughness: 0.15,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.08 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Broad matte-carbon rectangular base platform (7.5m wide x 7.7m long, y = 0..0.92m)
      addBox(7.52, 0.24, 7.66, 3.0, 0.12, 3.0, gunmetalMat);
      const baseDeck = new THREE.Mesh(createRoundedBoxGeometry(7.42, 0.72, 7.56, 0.16, 3), carbonMat);
      baseDeck.position.set(3.0, 0.54, 3.0);
      baseDeck.castShadow = true;
      baseDeck.receiveShadow = true;
      group.add(baseDeck);

      // Horizontal chalk-white & bio-teal/magenta pill tanks tucked along the lower side platform edges (Page 11!)
      for (const sx of [-1, 1]) {
        const px = 3.0 + sx * 3.12;
        const sidePill = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.56, 8, 16), glossyWhiteMat);
        sidePill.rotation.x = Math.PI / 2;
        sidePill.position.set(px, 1.18, 3.0);
        sidePill.castShadow = true;
        group.add(sidePill);

        const capFront = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.28, 16), glossyTealMat);
        capFront.rotation.x = Math.PI / 2;
        capFront.position.set(px, 1.18, 2.35);
        group.add(capFront);

        const capRear = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.28, 16), glossyMagentaMat);
        capRear.rotation.x = Math.PI / 2;
        capRear.position.set(px, 1.18, 3.65);
        group.add(capRear);
      }

      // 2. Open glass-framed central assembly chamber (y = 0.88..4.55m, w = 4.6m, d = 6.2m)
      addBox(4.75, 0.26, 6.25, 3.0, 1.02, 3.0, gunmetalMat);
      addBox(4.75, 0.32, 6.25, 3.0, 4.44, 3.0, carbonMat);
      // Corner structural steel frame columns of the glass assembly chamber
      for (const sx of [0.76, 5.24]) {
        for (const sz of [0.08, 5.92]) {
          addBox(0.32, 3.42, 0.32, sx, 2.74, sz, carbonMat);
        }
      }
      // Solid rear input bulkhead & lower front chassis framing the chutes
      addBox(4.56, 3.35, 0.72, 3.0, 2.72, 5.75, carbonMat);
      addBox(4.56, 1.48, 0.65, 3.0, 1.62, 0.18, carbonMat);

      // Translucent armored glass windows on left, right, and upper front of the chamber
      for (const sx of [0.74, 5.26]) {
        const sidePane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.96, 4.9), glassMat);
        sidePane.position.set(sx, 2.74, 2.95);
        group.add(sidePane);
      }
      const frontPane = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.85, 0.06), glassMat);
      frontPane.position.set(3.0, 3.25, 0.08);
      group.add(frontPane);

      // Overhead illuminated LED light bars inside the chamber ceiling
      for (const lx of [1.85, 4.15]) {
        const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 4.2), bayLightMat);
        lightBar.position.set(lx, 4.24, 2.9);
        group.add(lightBar);
      }

      // 3. Twin Synchronized Articulated Robotic Welding Arms inside the glass chamber (animated!)
      // Central heavy assembly jig table
      addBox(2.2, 0.56, 2.45, 3.0, 1.42, 2.85, gunmetalMat);
      addBox(1.55, 0.12, 1.75, 3.0, 1.76, 2.85, chromeMat);

      workbayAnchor = new THREE.Group();
      workbayAnchor.position.set(3.0, 1.82, 2.85);
      workbayAnchor.scale.setScalar(1.85);
      workbayAnchor.visible = false;
      group.add(workbayAnchor);

      const twinArmsGroup = new THREE.Group();
      twinArmsGroup.position.set(3.0, 2.68, 2.85);
      for (const sx of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(sx * 1.15, 0.25, 0);
        // Shoulder pedestal
        const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 12), carbonMat);
        arm.add(shoulder);
        // Upper boom angled inward toward workpiece
        const upperBoom = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, 0.24), glossyWhiteMat);
        upperBoom.position.set(-sx * 0.28, 0.34, 0);
        upperBoom.rotation.z = sx * 0.62;
        arm.add(upperBoom);
        // Elbow joint
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), gunmetalMat);
        elbow.position.set(-sx * 0.58, 0.68, 0);
        arm.add(elbow);
        // Forearm reaching down toward assembly table
        const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.98, 0.18), gunmetalMat);
        forearm.position.set(-sx * 0.78, 0.22, 0);
        forearm.rotation.z = -sx * 0.34;
        arm.add(forearm);
        // Glowing cyan precision plasma-welding torch tip
        const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.26, 8), chromeMat);
        torch.position.set(-sx * 0.92, -0.26, 0);
        arm.add(torch);
        const arc = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), weldGlowMat);
        arc.position.set(-sx * 0.94, -0.4, 0);
        arm.add(arc);
        twinArmsGroup.add(arm);
      }
      group.add(twinArmsGroup);
      animPart = twinArmsGroup;

      // 4. Oversized chunky bubbly rounded Bio-Teal & Chalk-White polymer side pods framing the chamber (Page 11!)
      const a77SidePodTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        subcode: 'CYBERACME // INT',
        rightPlus: true,
        hazardRight: true,
        hazardRatio: 0.36,
        dotCluster: true,
        width: 768,
        height: 440,
      });

      for (const sx of [-1, 1]) {
        const px = 3.0 + sx * 3.05;
        // Front oversized bubbly bio-teal vertical pod
        const frontPod = new THREE.Mesh(createRoundedBoxGeometry(1.74, 3.78, 2.48, 0.44, 5), glossyTealMat);
        frontPod.position.set(px, 2.78, 0.92);
        frontPod.castShadow = true;
        frontPod.receiveShadow = true;
        group.add(frontPod);

        // Rear oversized bubbly bio-teal vertical pod
        const rearPod = new THREE.Mesh(createRoundedBoxGeometry(1.74, 3.78, 2.38, 0.44, 5), glossyTealMat);
        rearPod.position.set(px, 2.78, 5.12);
        rearPod.castShadow = true;
        rearPod.receiveShadow = true;
        group.add(rearPod);

        // Crisp chalk-white inset technical stencil panels on the front pods
        const whiteInsert = new THREE.Mesh(createRoundedBoxGeometry(0.18, 2.35, 1.62, 0.06, 2), glossyWhiteMat);
        whiteInsert.position.set(px + sx * 0.82, 2.86, 0.92);
        group.add(whiteInsert);
        addDecal(1.48, 0.92, px + sx * 0.92, 3.25, 0.92, sx > 0 ? Math.PI / 2 : -Math.PI / 2, a77SidePodTex);

        // Horizontal chalk-white rounded pressure pill resting atop the front pod shoulders
        const topPodPill = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.92, 8, 16), glossyWhiteMat);
        topPodPill.rotation.x = Math.PI / 2;
        topPodPill.position.set(px, 4.92, 0.92);
        topPodPill.castShadow = true;
        group.add(topPodPill);

        // Thick braided matte-black cable loops linking upper bridge down into the bio-teal side pods
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(px - sx * 0.55, 5.35, 2.35),
          new THREE.Vector3(px + sx * 0.15, 5.12, 2.58),
          new THREE.Vector3(px + sx * 0.25, 4.42, 2.15),
          new THREE.Vector3(px, 4.15, 1.82),
        ]);
        const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 16, 0.11, 8, false), rubberHoseMat);
        hose.castShadow = true;
        group.add(hose);
      }

      // 5. Bio-Teal upper fascia ("A-77") + Cantilevered Cobalt-Blue overhead control bridge + Acid-Lime catwalk (y = 4.5..7.08m!)
      const upperTealCrown = new THREE.Mesh(createRoundedBoxGeometry(5.1, 1.48, 2.95, 0.24, 4), glossyTealMat);
      upperTealCrown.position.set(3.0, 5.26, 4.65);
      upperTealCrown.castShadow = true;
      upperTealCrown.receiveShadow = true;
      group.add(upperTealCrown);

      const a77HeaderTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.bioTeal,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'A-77',
        subcode: 'CYBERACME // INT',
        hazardRight: true,
        hazardRatio: 0.36,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(3.8, 1.15, 3.0, 5.28, 3.168, Math.PI, a77HeaderTex);
      addDecal(3.8, 1.15, 3.0, 5.28, 6.132, 0, a77HeaderTex);

      // Cantilevered Cobalt-Blue overhead control bridge projecting boldly forward over the glass bay (Page 11!)
      const cobaltBridge = new THREE.Mesh(createRoundedBoxGeometry(4.45, 1.08, 3.45, 0.24, 4), glossyCobaltMat);
      cobaltBridge.position.set(3.0, 5.82, 2.02);
      cobaltBridge.castShadow = true;
      cobaltBridge.receiveShadow = true;
      group.add(cobaltBridge);

      // Angled structural dark-steel support struts beneath the cantilevered cobalt bridge
      for (const sx of [1.25, 4.75]) {
        addStrutBetween(new THREE.Vector3(sx, 4.55, 3.35), new THREE.Vector3(sx, 5.38, 1.25), 0.24, 0.24, carbonMat);
      }

      // Acid-Lime rooftop safety catwalk & tubular double handrails crowning the cobalt bridge (y = 6.36..7.08m!)
      const bridgeTopY = 6.38;
      addBox(4.32, 0.1, 3.22, 3.0, bridgeTopY, 2.02, glossyLimeMat);
      const railH = 0.68;
      for (const ry of [bridgeTopY + railH, bridgeTopY + railH * 0.52]) {
        addStrutBetween(new THREE.Vector3(0.92, ry, 0.48), new THREE.Vector3(5.08, ry, 0.48), 0.055, 0.055, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(0.92, ry, 3.56), new THREE.Vector3(5.08, ry, 3.56), 0.055, 0.055, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(0.92, ry, 0.48), new THREE.Vector3(0.92, ry, 3.56), 0.055, 0.055, glossyLimeMat, true);
        // Right rail split cleanly at z = 1.56..2.48 for the upper ladder entry gate
        addStrutBetween(new THREE.Vector3(5.08, ry, 0.48), new THREE.Vector3(5.08, ry, 1.56), 0.055, 0.055, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(5.08, ry, 2.48), new THREE.Vector3(5.08, ry, 3.56), 0.055, 0.055, glossyLimeMat, true);
      }
      for (const [px, pz] of [
        [0.92, 0.48],
        [3.0, 0.48],
        [5.08, 0.48],
        [0.92, 2.02],
        [5.08, 1.56],
        [5.08, 2.48],
        [0.92, 3.56],
        [5.08, 3.56],
      ] as Array<[number, number]>) {
        addBox(0.06, railH, 0.06, px, bridgeTopY + railH / 2, pz, glossyLimeMat);
      }

      // Insulated rooftop power pin mast (matches getPowerPinPos local (1.35, 7.12, 1.85))
      const pMastA77 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 0.76, 10), gunmetalMat);
      pMastA77.position.set(1.35, 6.72, 1.85);
      group.add(pMastA77);
      const pCapA77 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), glossyTealMat);
      pCapA77.position.set(1.35, 7.12, 1.85);
      group.add(pCapA77);

      // 6. Dedicated Linear Conveyor Ports:
      //    2 side-by-side Orange INPUT chutes on back (lx=1, 2 -> x=2.0, 4.0; z=+7.005)
      //    1 Emerald-Green OUTPUT chute on front (lx=1 -> x=2.0; z=-1.005)
      // Standardized front/back belt mouthpieces are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the front cobalt-blue control bridge brow
      const a77Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.12, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      a77Led.position.set(3.0, 5.95, 0.28);
      group.add(a77Led);
      led = a77Led;
    } else if (type === 'storage') {
      // =========================================================================
      // 4.3 STORAGE CRATE (ST-08) — ~4.5m tall, 4.5m wide, 6m long (2x3 footprint)
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // Crisp rectilinear chalk-white & matte-carbon armored shipping-container shell
      // with chunky rounded bubbly Bio-Teal polymer corner bumpers, ribbed structural
      // side panels, bold "ST-08 / TRAXUS // CARGO" flank typography, recessed vertical
      // LED fill-level bar strip on both sides, overhead Acid-Lime crane lifting frame
      // with hoist lugs & shock cables, 1 orange back INPUT chute (lx=0, z=+5.005),
      // and 1 emerald-green front OUTPUT chute (lx=0, z=-1.005).
      // =========================================================================
      const cz = 2.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.36, metalness: 0.74 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.46, metalness: 0.62 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.18, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.35,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 1.35,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 16) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. RECTILINEAR ARMORED MATTE-CARBON & CHALK-WHITE CARGO CONTAINER SHELL ---
      // Heavy lower ground skid rails & recessed container floor deck (recessed slightly at ends for flush belt port docking)
      addRounded(3.76, 0.28, 5.52, 0.08, cx, 0.14, cz, darkSteelMat);
      // Main armored matte-carbon container hull (3.64m W x 3.42m H x 5.52m L, z = -0.76..+4.76m so belt port cavities never clip!)
      addRounded(3.64, 3.42, 5.52, 0.14, cx, 1.95, cz, carbonMat);
      // Recessed heavy dark roof hatch deck cap
      addRounded(3.38, 0.2, 5.14, 0.06, cx, 3.68, cz, darkSteelMat);

      // Ribbed structural shipping-container side pockets (upper & lower rows on BOTH long flanks, matching Page 27!)
      for (const sxSign of [-1, 1]) {
        const flankX = cx + sxSign * 1.83;
        // Upper & lower recessed dark shadow bays + 6 raised armored vertical structural ribs
        addBox(0.08, 0.72, 3.85, flankX, 3.04, cz + 0.18, darkSteelMat);
        addBox(0.08, 0.72, 3.85, flankX, 0.78, cz + 0.18, darkSteelMat);
        for (let ri = 0; ri < 6; ri++) {
          const rz = cz - 1.38 + ri * 0.62;
          addRounded(0.16, 0.6, 0.34, 0.04, flankX + sxSign * 0.03, 3.04, rz, gunmetalMat);
          addRounded(0.16, 0.6, 0.34, 0.04, flankX + sxSign * 0.03, 0.78, rz, gunmetalMat);
        }

        // Crisp Chalk-White mid-body graphic fascia panel ("ST-08 / TRAXUS // CARGO" + hazard stripes!)
        addRounded(0.12, 1.42, 4.18, 0.04, flankX + sxSign * 0.02, 1.92, cz + 0.14, glossyWhiteMat);
      }

      const cargoBannerTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: '#ea6c12',
        code: 'ST-08',
        subcode: 'TRAXUS // CARGO',
        leftPlus: false,
        hazardRight: true,
        dotCluster: false,
        width: 1024,
        height: 256,
      });
      const cargoBannerMat = new THREE.MeshStandardMaterial({ map: cargoBannerTex, roughness: 0.26, metalness: 0.08 });
      // Right (+X) and Left (-X) bold flank signs
      const rightCargoSign = new THREE.Mesh(new THREE.PlaneGeometry(3.86, 1.28), cargoBannerMat);
      rightCargoSign.position.set(cx + 1.915, 1.92, cz + 0.16);
      rightCargoSign.rotation.y = Math.PI / 2;
      group.add(rightCargoSign);
      const leftCargoSign = new THREE.Mesh(new THREE.PlaneGeometry(3.86, 1.28), cargoBannerMat);
      leftCargoSign.position.set(cx - 1.915, 1.92, cz + 0.16);
      leftCargoSign.rotation.y = -Math.PI / 2;
      group.add(leftCargoSign);

      // Front (-Z) & Back (+Z) crisp chalk-white perimeter armor panels cleanly framing the lx=0 conveyor port bay
      // (outer face at z = -0.85 / +4.85 stays behind port cavityBack at -0.865 / +4.865, and every structural member clears
      //  the port envelope X ∈ [-0.90, +0.90], Y ∈ [0.0, 1.92] with zero clipping!)
      for (const zSign of [-1, 1]) {
        const endZ = cz + zSign * 2.79;
        // Full-height right perimeter column (clear of port on +X half)
        addRounded(0.46, 3.12, 0.12, 0.04, cx + 1.28, 1.95, endZ, glossyWhiteMat);
        // Top header lintel spanning full width above recessed end bay
        addRounded(2.12, 0.54, 0.12, 0.04, cx, 3.24, endZ, glossyWhiteMat);
        // Upper-left perimeter column terminating cleanly ABOVE the conveyor port hood & badge (y = 2.14..3.51)
        addRounded(0.46, 1.37, 0.12, 0.04, cx - 1.28, 2.825, endZ, glossyWhiteMat);
        // Horizontal port-bay armored header lintel sitting cleanly above the port's angled badge cowl (y = 2.04..2.26)
        addRounded(1.94, 0.22, 0.12, 0.04, 0.22, 2.15, endZ, glossyWhiteMat);
        // Vertical structural port-bay divider pillar just right of the port wing (X = +0.98..+1.24, Y = 0.39..2.18)
        addRounded(0.26, 1.79, 0.12, 0.04, 1.11, 1.285, endZ, glossyWhiteMat);
      }

      // --- 2. CHUNKY ROUNDED BUBBLY BIO-TEAL POLYMER CORNER BUMPERS (ALL 4 CORNERS!) ---
      for (const [bxSign, bzSign] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as Array<[-1 | 1, -1 | 1]>) {
        const cornerX = cx + bxSign * 1.78;
        const cornerZ = cz + bzSign * 2.6;
        // Upper chunky bubbly rounded polymer bumper cap (always well above conveyor port)
        addRounded(0.68, 0.92, 0.72, 0.22, cornerX, 3.22, cornerZ, glossyTealMat);
        // Upper dark carbon shock-band seam
        addBox(0.64, 0.1, 0.68, cornerX, 2.74, cornerZ, darkSteelMat);

        if (bxSign === 1) {
          // Non-port (+X) corners: full-depth middle column & lower foot bumper pillow
          addRounded(0.62, 1.56, 0.66, 0.2, cornerX, 1.95, cornerZ, glossyTealMat);
          addRounded(0.68, 0.92, 0.72, 0.22, cornerX, 0.64, cornerZ, glossyTealMat);
          addBox(0.64, 0.1, 0.68, cornerX, 1.14, cornerZ, darkSteelMat);
        } else {
          // Port-side (-X) corners: split cleanly around the conveyor port cheek & glowing wing (X ∈ [-0.90, +0.90], Y ≤ 1.92)
          // Upper-mid cushion sits cleanly ABOVE the port hood (y = 2.04..2.68)
          addRounded(0.62, 0.64, 0.66, 0.18, cornerX, 2.36, cornerZ, glossyTealMat);
          // Lower flank-tucked bumper cushions sit cleanly outside the port wing (X = -1.18..-0.90) & behind port cheek (Z = -0.68..-0.24 / +4.24..+4.68)
          const sideBumpX = -1.04;
          const sideBumpZ = cz + bzSign * 2.46;
          addRounded(0.28, 0.8, 0.44, 0.1, sideBumpX, 1.56, sideBumpZ, glossyTealMat);
          addBox(0.26, 0.08, 0.42, sideBumpX, 1.12, sideBumpZ, darkSteelMat);
          addRounded(0.3, 0.9, 0.44, 0.11, sideBumpX, 0.63, sideBumpZ, glossyTealMat);
        }
      }

      // --- 3. RECESSED VERTICAL LED FILL-LEVEL BAR STRIP ON BOTH LONG FLANKS ---
      const fillLedMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.bioTeal,
        emissive: MARATHON_PALETTE.bioTeal,
        emissiveIntensity: 1.55,
        roughness: 0.2,
      });
      let primaryLedMesh: THREE.Mesh | undefined;
      for (const sxSign of [-1, 1]) {
        const ledX = cx + sxSign * 1.88;
        const ledZ = cz - 2.02;
        // Armored matte-carbon recessed vertical gauge frame
        addBox(0.14, 2.76, 0.34, ledX, 1.95, ledZ, darkSteelMat);
        // Continuous glowing LED fill strip sharing the exact dynamic material instance
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.48, 0.14), fillLedMat);
        strip.position.set(ledX + sxSign * 0.04, 1.95, ledZ);
        group.add(strip);
        if (!primaryLedMesh) primaryLedMesh = strip;
        // 7 segmented horizontal divider louvers so it reads as an LED bar-graph meter
        for (let seg = -3; seg <= 3; seg++) {
          addBox(0.18, 0.055, 0.24, ledX + sxSign * 0.03, 1.95 + seg * 0.34, ledZ, carbonMat);
        }
      }
      led = primaryLedMesh;

      // --- 4. OVERHEAD ACID-LIME CRANE LIFTING FRAME (y = 3.7..4.48m, matching Page 27!) ---
      // Longitudinal twin Acid-Lime crane hoist beams running along top roof edges
      for (const sxOff of [-1.22, 1.22]) {
        addRounded(0.24, 0.24, 4.48, 0.06, cx + sxOff, 4.28, cz, glossyLimeMat);
        // 4 angled lifting legs anchoring crane frame down into roof corner mounts
        for (const szOff of [-1.85, 1.85]) {
          addBox(0.22, 0.62, 0.24, cx + sxOff, 3.96, cz + szOff, glossyLimeMat, szOff < 0 ? 0.22 : -0.22, 0, 0);
          addRounded(0.38, 0.18, 0.42, 0.04, cx + sxOff, 3.74, cz + szOff, darkSteelMat);
        }
        // Brushed-steel heavy crane hoist eyes (lifting lugs) on top of each longitudinal beam
        for (const hzOff of [-1.25, 1.25]) {
          const lug = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.042, 8, 16), gunmetalMat);
          lug.rotation.y = Math.PI / 2;
          lug.position.set(cx + sxOff, 4.42, cz + hzOff);
          lug.castShadow = true;
          group.add(lug);
        }
      }
      // Crosswise Acid-Lime spreader bars tying the overhead lifting frame together
      for (const tzOff of [-1.65, 0, 1.65]) {
        addRounded(2.62, 0.2, 0.22, 0.05, cx, 4.28, cz + tzOff, glossyLimeMat);
      }
      // Thick ribbed black shock-absorber harness cables looping from the crane frame into roof deck
      for (const sxSign of [-1, 1]) {
        addTube(
          [
            new THREE.Vector3(cx + sxSign * 1.15, 4.24, cz - 0.65),
            new THREE.Vector3(cx + sxSign * 0.85, 4.42, cz - 0.1),
            new THREE.Vector3(cx + sxSign * 0.55, 3.76, cz + 0.35),
          ],
          0.072,
          rubberHoseMat,
          14
        );
      }

      // --- 5. STANDARDIZED FRONT/BACK BELT MOUTHPIECES (mounted automatically from BUILDING_PORTS) ---
    } else if (isPowerPoleType(type)) {
      // =========================================================================
      // 3.6 POWER POLES Mk.1 / Mk.2 / Mk.3 (P-01: 5m, P-02: 6.5m, P-03: 8.5m)
      // Escalating Marathon Graphic Realism transmission pole lineup (1x1 tile):
      // - P-01 (5.0m): square matte-carbon & chalk-white mast, bubbly bio-teal base
      //   transformer capacitor pod, compact 4-pin chalk-white ceramic insulator crown.
      // - P-02 (6.5m): heavier ribbed steel truss mast, dual crossarms, bubbly two-tone
      //   acid-lime & amber voltage regulator capsule on shaft, 7 glowing insulator lugs.
      // - P-03 (8.5m): imposing flared carbon pylon base, tall steel lattice tower,
      //   twin bubbly cobalt-blue & chalk-white harmonic capacitor drums, heavy quad-arm
      //   crown with 10 glowing cyan cable anchor nodes.
      // =========================================================================
      const pTier = getPowerPoleTier(type);
      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.18, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.18, metalness: 0.08 });
      const glossyAmberMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.18, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.18, metalness: 0.1 });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addStrut = (a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material) => {
        const len = a.distanceTo(b);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        m.castShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 16) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };

      // Helper: stacked ceramic/glowing insulator lug pin matching Page 24 silhouettes
      const addInsulatorPin = (x: number, baseY: number, z: number, mat: THREE.Material, scale = 1.0) => {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * scale, 0.055 * scale, 0.34 * scale, 10), darkSteelMat);
        stem.position.set(x, baseY + 0.17 * scale, z);
        group.add(stem);
        for (let ri = 0; ri < 3; ri++) {
          const disc = new THREE.Mesh(
            new THREE.CylinderGeometry((0.088 - ri * 0.006) * scale, (0.098 - ri * 0.006) * scale, 0.068 * scale, 12),
            mat
          );
          disc.position.set(x, baseY + (0.1 + ri * 0.092) * scale, z);
          disc.castShadow = true;
          group.add(disc);
        }
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.062 * scale, 10, 8), mat);
        cap.position.set(x, baseY + 0.35 * scale, z);
        group.add(cap);
      };

      if (pTier === 1) {
        // --- POWER POLE Mk.1 (P-01 — 5.0m tall) ---
        // Bolted matte-carbon base flange & brutalist square pedestal (y = 0 .. 1.82m)
        addRounded(1.06, 0.22, 1.02, 0.06, 0, 0.11, 0, darkSteelMat);
        addRounded(0.84, 1.62, 0.84, 0.08, 0, 1.0, 0, carbonMat);

        // Crisp "P-01" vertical stencil graphic plates on front (-Z) & back (+Z) base faces
        const p1Tex = createMarathonColumnTexture({
          bg: MARATHON_PALETTE.carbon,
          fg: MARATHON_PALETTE.chalkWhite,
          accent: MARATHON_PALETTE.chalkWhite,
          topCode: 'P-01',
          bottomHazard: true,
        });
        const p1Mat = new THREE.MeshStandardMaterial({ map: p1Tex, roughness: 0.36, metalness: 0.18 });
        const p1Front = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.44), p1Mat);
        p1Front.position.set(0, 1.0, -0.43);
        p1Front.rotation.y = Math.PI;
        group.add(p1Front);
        const p1Back = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.44), p1Mat);
        p1Back.position.set(0, 1.0, 0.43);
        group.add(p1Back);

        // Chunky bubbly rounded Bio-Teal transformer capacitor pod bolted to the +X base flank
        const capX = 0.56;
        const capPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.86, 10, 16), glossyTealMat);
        capPod.position.set(capX, 0.96, 0.04);
        capPod.castShadow = true;
        capPod.receiveShadow = true;
        group.add(capPod);
        for (const cy of [0.68, 1.24]) {
          const strap = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.032, 8, 20), darkSteelMat);
          strap.rotation.x = Math.PI / 2;
          strap.position.set(capX, cy, 0.04);
          group.add(strap);
        }
        addTube(
          [
            new THREE.Vector3(capX, 1.54, 0.04),
            new THREE.Vector3(capX, 1.76, 0.04),
            new THREE.Vector3(0.32, 1.78, 0.04),
          ],
          0.048,
          rubberHoseMat,
          12
        );

        // Sleek square matte-carbon & chalk-white upper mast column (y = 1.82 .. 4.56m)
        addBox(0.66, 2.74, 0.62, 0, 3.19, 0, carbonMat);
        // Recessed chalk-white vertical armor slabs on front/back/sides with central vertical shadow groove
        for (const zSign of [-1, 1]) {
          addRounded(0.24, 2.52, 0.08, 0.025, -0.15, 3.19, zSign * 0.31, glossyWhiteMat);
          addRounded(0.24, 2.52, 0.08, 0.025, 0.15, 3.19, zSign * 0.31, glossyWhiteMat);
        }
        for (const xSign of [-1, 1]) {
          addRounded(0.08, 2.52, 0.44, 0.025, xSign * 0.33, 3.19, 0, glossyWhiteMat);
        }

        // Compact 4-pin chalk-white ceramic insulator crown (y = 4.56 .. 5.0m)
        addRounded(0.86, 0.24, 0.54, 0.05, 0, 4.58, 0, darkSteelMat);
        for (const ix of [-0.3, -0.1, 0.1, 0.3]) {
          addInsulatorPin(ix, 4.66, 0, glossyWhiteMat, 0.96);
        }

        // Crisp power status LED bar on crown front/back
        const p1Led = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.08, 0.58),
          new THREE.MeshStandardMaterial({
            color: MARATHON_PALETTE.acidLime,
            emissive: MARATHON_PALETTE.acidLime,
            emissiveIntensity: 1.5,
            roughness: 0.2,
          })
        );
        p1Led.position.set(0, 4.58, 0);
        group.add(p1Led);
        led = p1Led;
      } else if (pTier === 2) {
        // --- POWER POLE Mk.2 (P-02 — 6.5m tall) ---
        // Heavier matte-carbon & chalk-white split pedestal base (y = 0 .. 1.92m)
        addRounded(1.16, 0.24, 1.12, 0.06, 0, 0.12, 0, darkSteelMat);
        addRounded(0.92, 1.68, 0.9, 0.08, 0, 1.06, 0, carbonMat);
        // Chalk-white right half trim slab on base (matching Page 24)
        addRounded(0.42, 1.52, 0.93, 0.05, 0.24, 1.06, 0, glossyWhiteMat);

        const p2Tex = createMarathonColumnTexture({
          bg: MARATHON_PALETTE.carbon,
          fg: MARATHON_PALETTE.chalkWhite,
          accent: MARATHON_PALETTE.acidLime,
          topCode: 'P-02',
          bottomHazard: true,
        });
        const p2Mat = new THREE.MeshStandardMaterial({ map: p2Tex, roughness: 0.36, metalness: 0.18 });
        const p2Front = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.46), p2Mat);
        p2Front.position.set(-0.2, 1.06, -0.46);
        p2Front.rotation.y = Math.PI;
        group.add(p2Front);
        const p2Back = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.46), p2Mat);
        p2Back.position.set(-0.2, 1.06, 0.46);
        group.add(p2Back);

        // Open 4-corner ribbed steel truss tower shaft (y = 1.9 .. 6.1m)
        const trHalf = 0.28;
        for (const [cxOff, czOff] of [
          [-trHalf, -trHalf],
          [trHalf, -trHalf],
          [-trHalf, trHalf],
          [trHalf, trHalf],
        ]) {
          addBox(0.09, 4.24, 0.09, cxOff, 4.0, czOff, carbonMat);
        }
        // Horizontal truss frames & X-diagonal steel cross-braces across 5 bays
        for (let b = 0; b < 5; b++) {
          const y0 = 1.95 + b * 0.8;
          const y1 = y0 + 0.8;
          addBox(trHalf * 2 + 0.06, 0.055, 0.055, 0, y1, -trHalf, gunmetalMat);
          addBox(trHalf * 2 + 0.06, 0.055, 0.055, 0, y1, trHalf, gunmetalMat);
          addBox(0.055, 0.055, trHalf * 2 + 0.06, -trHalf, y1, 0, gunmetalMat);
          addBox(0.055, 0.055, trHalf * 2 + 0.06, trHalf, y1, 0, gunmetalMat);
          // Front & back X-bracing
          for (const zSide of [-trHalf, trHalf]) {
            addStrut(new THREE.Vector3(-trHalf, y0, zSide), new THREE.Vector3(trHalf, y1, zSide), 0.026, chromeMat);
            addStrut(new THREE.Vector3(trHalf, y0, zSide), new THREE.Vector3(-trHalf, y1, zSide), 0.026, chromeMat);
          }
          // Left & right X-bracing
          for (const xSide of [-trHalf, trHalf]) {
            addStrut(new THREE.Vector3(xSide, y0, -trHalf), new THREE.Vector3(xSide, y1, trHalf), 0.026, chromeMat);
            addStrut(new THREE.Vector3(xSide, y0, trHalf), new THREE.Vector3(xSide, y1, -trHalf), 0.026, chromeMat);
          }
        }
        // Central bundled dark power conduit running up inside the truss
        addBox(0.14, 4.1, 0.14, 0, 3.95, 0, rubberHoseMat);

        // Bubbly two-tone Acid-Lime / Amber Voltage Regulator Capsule clamped to +X mid-shaft (y = 3.25..4.75m)
        const regX = 0.56;
        const regY = 3.98;
        const regTopDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          glossyLimeMat
        );
        regTopDome.position.set(regX, regY + 0.42, 0);
        regTopDome.castShadow = true;
        group.add(regTopDome);
        const regTopCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 18), glossyLimeMat);
        regTopCyl.position.set(regX, regY + 0.21, 0);
        regTopCyl.castShadow = true;
        group.add(regTopCyl);
        const regBotCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 18), glossyAmberMat);
        regBotCyl.position.set(regX, regY - 0.21, 0);
        regBotCyl.castShadow = true;
        group.add(regBotCyl);
        const regBotDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
          glossyAmberMat
        );
        regBotDome.position.set(regX, regY - 0.42, 0);
        regBotDome.castShadow = true;
        group.add(regBotDome);
        const regBand = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.036, 8, 20), darkSteelMat);
        regBand.rotation.x = Math.PI / 2;
        regBand.position.set(regX, regY, 0);
        group.add(regBand);
        addBox(0.34, 0.16, 0.28, 0.32, regY, 0, darkSteelMat);
        addTube(
          [
            new THREE.Vector3(regX, regY - 0.65, 0.12),
            new THREE.Vector3(regX * 0.85, regY - 0.92, 0.12),
            new THREE.Vector3(0.18, regY - 0.95, 0.12),
          ],
          0.044,
          rubberHoseMat,
          12
        );

        // Dual Heavy Crossarms with 7 Glowing Acid-Lime / Amber Insulator Lugs (y = 5.15..6.5m)
        const lugGlowMat = new THREE.MeshStandardMaterial({
          color: '#d9f99d',
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.25,
          roughness: 0.2,
        });
        // Lower crossarm (y = 5.22m, span 2.08m) holding 3 glowing lugs
        addRounded(2.12, 0.16, 0.24, 0.03, 0, 5.22, 0, carbonMat);
        addStrut(new THREE.Vector3(-0.28, 4.72, 0), new THREE.Vector3(-0.88, 5.18, 0), 0.035, gunmetalMat);
        addStrut(new THREE.Vector3(0.28, 4.72, 0), new THREE.Vector3(0.88, 5.18, 0), 0.035, gunmetalMat);
        for (const ix of [-0.92, -0.52, 0.92]) {
          addInsulatorPin(ix, 5.28, 0, lugGlowMat, 1.0);
        }
        // Upper crossarm (y = 6.08m, span 2.38m) holding 4 glowing lugs reaching 6.50m
        addRounded(2.42, 0.18, 0.26, 0.03, 0, 6.08, 0, carbonMat);
        addStrut(new THREE.Vector3(-0.28, 5.58, 0), new THREE.Vector3(-1.02, 6.04, 0), 0.035, gunmetalMat);
        addStrut(new THREE.Vector3(0.28, 5.58, 0), new THREE.Vector3(1.02, 6.04, 0), 0.035, gunmetalMat);
        for (const ix of [-1.06, -0.56, 0.56, 1.06]) {
          addInsulatorPin(ix, 6.14, 0, lugGlowMat, 1.04);
        }

        const p2Led = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.1, 0.3),
          new THREE.MeshStandardMaterial({
            color: MARATHON_PALETTE.acidLime,
            emissive: MARATHON_PALETTE.acidLime,
            emissiveIntensity: 1.6,
            roughness: 0.2,
          })
        );
        p2Led.position.set(0, 6.08, 0);
        group.add(p2Led);
        led = p2Led;
      } else {
        // --- POWER POLE Mk.3 (P-03 — 8.5m tall High-Voltage Pylon) ---
        // Imposing flared matte-carbon brutalist pylon base (y = 0 .. 2.48m)
        addRounded(1.56, 0.24, 1.48, 0.06, 0, 0.12, 0, darkSteelMat);
        // Tapered trapezoidal flared base block
        const baseGeo = new THREE.CylinderGeometry(0.56, 0.86, 2.28, 4);
        baseGeo.rotateY(Math.PI / 4);
        const flaredBase = new THREE.Mesh(baseGeo, carbonMat);
        flaredBase.position.y = 1.32;
        flaredBase.castShadow = true;
        flaredBase.receiveShadow = true;
        group.add(flaredBase);
        // 4 heavy splayed corner armored foot blocks anchoring the flared pylon base
        for (const [fx, fz] of [
          [-0.62, -0.58],
          [0.62, -0.58],
          [-0.62, 0.58],
          [0.62, 0.58],
        ]) {
          addRounded(0.36, 0.34, 0.36, 0.05, fx, 0.22, fz, darkSteelMat);
        }

        // Crisp "P-03" stencil plates on front & back of the flared base
        const p3Tex = createMarathonColumnTexture({
          bg: MARATHON_PALETTE.carbon,
          fg: MARATHON_PALETTE.chalkWhite,
          accent: MARATHON_PALETTE.chalkWhite,
          topCode: 'P-03',
          bottomHazard: true,
        });
        const p3Mat = new THREE.MeshStandardMaterial({ map: p3Tex, roughness: 0.36, metalness: 0.18 });
        const p3Front = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.72), p3Mat);
        p3Front.position.set(0, 1.32, -0.55);
        p3Front.rotation.y = Math.PI;
        p3Front.rotation.x = 0.095;
        group.add(p3Front);
        const p3Back = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.72), p3Mat);
        p3Back.position.set(0, 1.32, 0.55);
        p3Back.rotation.x = -0.095;
        group.add(p3Back);

        // Tall Heavy Open-Lattice Steel Pylon Tower (y = 2.42 .. 8.05m)
        const pyBot = 0.4;
        const pyTop = 0.32;
        for (const [sx, sz] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          addStrut(
            new THREE.Vector3(sx * pyBot, 2.42, sz * pyBot),
            new THREE.Vector3(sx * pyTop, 8.05, sz * pyTop),
            0.058,
            carbonMat
          );
        }
        // 6 lattice cross-braced bays climbing to the quad-arm crown
        for (let b = 0; b < 6; b++) {
          const t0 = b / 6;
          const t1 = (b + 1) / 6;
          const y0 = 2.45 + t0 * 5.55;
          const y1 = 2.45 + t1 * 5.55;
          const w0 = pyBot + (pyTop - pyBot) * t0;
          const w1 = pyBot + (pyTop - pyBot) * t1;
          addBox(w1 * 2 + 0.08, 0.06, 0.06, 0, y1, -w1, gunmetalMat);
          addBox(w1 * 2 + 0.08, 0.06, 0.06, 0, y1, w1, gunmetalMat);
          addBox(0.06, 0.06, w1 * 2 + 0.08, -w1, y1, 0, gunmetalMat);
          addBox(0.06, 0.06, w1 * 2 + 0.08, w1, y1, 0, gunmetalMat);
          for (const zSign of [-1, 1]) {
            addStrut(new THREE.Vector3(-w0, y0, zSign * w0), new THREE.Vector3(w1, y1, zSign * w1), 0.028, chromeMat);
            addStrut(new THREE.Vector3(w0, y0, zSign * w0), new THREE.Vector3(-w1, y1, zSign * w1), 0.028, chromeMat);
          }
          for (const xSign of [-1, 1]) {
            addStrut(new THREE.Vector3(xSign * w0, y0, -w0), new THREE.Vector3(xSign * w1, y1, w1), 0.028, chromeMat);
            addStrut(new THREE.Vector3(xSign * w0, y0, w0), new THREE.Vector3(xSign * w1, y1, -w1), 0.028, chromeMat);
          }
        }
        // Heavy bundled ribbed rubber high-voltage cables ascending the central spine
        for (const cxOff of [-0.09, 0.09]) {
          addBox(0.09, 5.4, 0.09, cxOff, 5.15, 0, rubberHoseMat);
        }

        // Twin Bubbly Cobalt-Blue & Chalk-White Harmonic Capacitor Drums flanking BOTH sides (y = 4.15..5.95m)
        for (const sideSign of [-1, 1]) {
          const drumX = sideSign * 0.72;
          const drumY = 5.05;
          addRounded(0.68, 1.72, 0.74, 0.24, drumX, drumY, 0, glossyCobaltMat);
          // Crisp chalk-white vertical harmonic stripe panel on outer/front faces (matching Page 24)
          addRounded(0.22, 1.32, 0.78, 0.08, drumX + sideSign * 0.06, drumY, 0, glossyWhiteMat);
          // Dark matte-carbon mounting collar straps
          for (const sy of [drumY - 0.44, drumY + 0.44]) {
            addRounded(0.74, 0.11, 0.8, 0.03, drumX, sy, 0, darkSteelMat);
          }
          // Heavy ribbed jumper hoses looping from top & bottom of each capacitor drum into pylon spine
          addTube(
            [
              new THREE.Vector3(drumX, drumY + 0.88, 0),
              new THREE.Vector3(drumX * 0.82, drumY + 1.15, 0),
              new THREE.Vector3(sideSign * 0.24, drumY + 1.05, 0),
            ],
            0.062,
            rubberHoseMat,
            12
          );
          addTube(
            [
              new THREE.Vector3(drumX, drumY - 0.88, 0),
              new THREE.Vector3(drumX * 0.82, drumY - 1.22, 0),
              new THREE.Vector3(sideSign * 0.24, drumY - 1.12, 0),
            ],
            0.062,
            rubberHoseMat,
            12
          );
        }

        // Imposing Quad-Arm High-Voltage Crown with 10 Glowing Cyan Cable Anchor Nodes (y = 6.7..8.5m)
        const cyanNodeMat = new THREE.MeshStandardMaterial({
          color: '#67e8f9',
          emissive: MARATHON_PALETTE.bioTeal,
          emissiveIntensity: 1.45,
          roughness: 0.18,
        });
        // Lower heavy crossarm (y = 6.88m, span 2.86m) holding 4 glowing cyan anchor nodes
        addRounded(2.9, 0.22, 0.3, 0.04, 0, 6.88, 0, carbonMat);
        addStrut(new THREE.Vector3(-0.34, 6.22, 0), new THREE.Vector3(-1.2, 6.82, 0), 0.044, gunmetalMat);
        addStrut(new THREE.Vector3(0.34, 6.22, 0), new THREE.Vector3(1.2, 6.82, 0), 0.044, gunmetalMat);
        for (const ix of [-1.28, -0.74, 0.74, 1.28]) {
          addInsulatorPin(ix, 6.96, 0, cyanNodeMat, 1.08);
        }
        // Upper heavy crossarm (y = 7.98m, span 3.24m) holding 6 glowing cyan anchor nodes reaching 8.50m
        addRounded(3.28, 0.24, 0.34, 0.04, 0, 7.98, 0, carbonMat);
        addStrut(new THREE.Vector3(-0.32, 7.28, 0), new THREE.Vector3(-1.38, 7.92, 0), 0.044, gunmetalMat);
        addStrut(new THREE.Vector3(0.32, 7.28, 0), new THREE.Vector3(1.38, 7.92, 0), 0.044, gunmetalMat);
        for (const ix of [-1.46, -0.96, -0.46, 0.46, 0.96, 1.46]) {
          addInsulatorPin(ix, 8.06, 0, cyanNodeMat, 1.12);
        }

        const p3Led = new THREE.Mesh(
          new THREE.BoxGeometry(0.76, 0.14, 0.38),
          new THREE.MeshStandardMaterial({
            color: MARATHON_PALETTE.acidLime,
            emissive: MARATHON_PALETTE.acidLime,
            emissiveIntensity: 1.65,
            roughness: 0.2,
          })
        );
        p3Led.position.set(0, 7.98, 0);
        group.add(p3Led);
        led = p3Led;
      }
    } else if (type === 'solar_panel') {
      // =========================================================================
      // 3.2 SOLAR ARRAY (SP-12) — ~3.5m tall, 4m wide, 3m deep (2x2 footprint)
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+3.0] (cz = +1.0)
      // Chunky matte-carbon triangular/A-frame pedestal base ("SP-12 / CYBERACME // SOL")
      // with a bubbly rounded chalk-white & cobalt-blue battery-pack housing tucked
      // underneath, supporting a crisp tilted dark cobalt-blue photovoltaic panel frame
      // with clean acid-lime corner brackets, brushed aluminum tracking struts, and twin
      // top power cable insulator pins.
      // =========================================================================
      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.22, metalness: 0.12 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.12 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Chunky matte-carbon A-frame pedestal base with 4 splayed armored legs (centered at (1.0, y, 1.0))
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const fx = 1.0 + sx * 1.66;
          const fz = 1.0 + sz * 1.24;
          addBox(0.62, 0.16, 0.62, fx, 0.08, fz, carbonMat);
          addStrutBetween(
            new THREE.Vector3(fx, 0.14, fz),
            new THREE.Vector3(1.0 + sx * 1.12, 1.18, 1.0 + sz * 0.78),
            0.38,
            0.38,
            carbonMat
          );
        }
      }

      // Upper matte-carbon & chalk-white split-color inverter collar deck (y = 0.92..1.52m, Page 20!)
      const pedDeck = new THREE.Mesh(createRoundedBoxGeometry(2.85, 0.68, 2.15, 0.14, 3), carbonMat);
      pedDeck.position.set(1.0, 1.22, 1.0);
      pedDeck.castShadow = true;
      pedDeck.receiveShadow = true;
      group.add(pedDeck);

      // Right-flank crisp chalk-white angled graphic panel matching Page 20's carbon/white contrast
      const whiteSideCap = new THREE.Mesh(createRoundedBoxGeometry(0.16, 0.62, 1.98, 0.05, 2), glossyWhiteMat);
      whiteSideCap.position.set(2.42, 1.22, 1.0);
      group.add(whiteSideCap);

      const spCarbonTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'SP-12',
        subcode: 'CYBERACME // SOL',
        dotCluster: true,
        width: 768,
        height: 300,
      });
      const spWhiteTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.acidLime,
        code: 'SP-12',
        hazardRight: true,
        hazardRatio: 0.42,
        width: 768,
        height: 300,
      });
      addDecal(2.25, 0.56, 1.0, 1.24, -0.082, Math.PI, spCarbonTex);
      addDecal(2.25, 0.56, 1.0, 1.24, 2.082, 0, spCarbonTex);
      addDecal(1.82, 0.54, 2.51, 1.24, 1.0, Math.PI / 2, spWhiteTex);
      addDecal(1.82, 0.54, -0.432, 1.24, 1.0, -Math.PI / 2, spCarbonTex);

      // 2. Bubbly rounded Chalk-White & Cobalt-Blue battery-pack housing tucked underneath the pedestal (Page 20!)
      const battTop = new THREE.Mesh(createRoundedBoxGeometry(2.55, 0.44, 1.82, 0.18, 5), glossyWhiteMat);
      battTop.position.set(1.0, 0.68, 1.0);
      battTop.castShadow = true;
      battTop.receiveShadow = true;
      group.add(battTop);

      const battBot = new THREE.Mesh(createRoundedBoxGeometry(2.55, 0.44, 1.82, 0.18, 5), glossyCobaltMat);
      battBot.position.set(1.0, 0.32, 1.0);
      battBot.castShadow = true;
      battBot.receiveShadow = true;
      group.add(battBot);

      const battSeam = new THREE.Mesh(createRoundedBoxGeometry(2.58, 0.06, 1.85, 0.02, 2), carbonMat);
      battSeam.position.set(1.0, 0.5, 1.0);
      group.add(battSeam);

      // 3. Central gimbal drum, twin brushed-aluminum tracking struts & looping power cables
      const gimbal = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.68, 16), gunmetalMat);
      gimbal.position.set(1.0, 1.78, 1.05);
      gimbal.castShadow = true;
      group.add(gimbal);

      for (const sx of [-1, 1]) {
        // Brushed-aluminum angled tracking strut
        addStrutBetween(
          new THREE.Vector3(1.0 + sx * 1.18, 1.48, 0.62),
          new THREE.Vector3(1.0 + sx * 1.38, 2.68, 0.48),
          0.14,
          0.14,
          chromeMat,
          true
        );
        // Draped dark armored feeder cable looping from pedestal to panel underside
        const cableCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.0 + sx * 0.72, 1.52, 1.45),
          new THREE.Vector3(1.0 + sx * 0.92, 1.82, 1.72),
          new THREE.Vector3(1.0 + sx * 0.68, 2.25, 1.42),
        ]);
        const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 12, 0.055, 8, false), rubberHoseMat);
        group.add(cable);
      }

      // 4. Crisp Tilted Full-Face Photovoltaic Cassette under Real Layered Transparent Tempered Glass (animPart! ~3.5m tall!)
      const panelPivot = new THREE.Group();
      panelPivot.position.set(1.0, 2.52, 0.96);
      panelPivot.rotation.x = 0.48; // Sleek ~27.5° tilt catching Tau Ceti sunlight

      const pW = 3.86;
      const pD = 2.58;
      const frameRim = 0.095;
      // Solid matte-carbon backing tray (top surface recessed at y = +0.045m so silicon cells & glass have true physical depth!)
      addBox(pW, 0.1, pD, 0, -0.005, 0, carbonMat, panelPivot);

      // Raised outer perimeter cassette frame rails (matte-carbon outer wall + cobalt inner lip rising to y = +0.118m!)
      addBox(pW, 0.14, frameRim, 0, 0.048, -pD / 2 + frameRim / 2, carbonMat, panelPivot);
      addBox(pW, 0.14, frameRim, 0, 0.048, pD / 2 - frameRim / 2, carbonMat, panelPivot);
      addBox(frameRim, 0.14, pD - frameRim * 2, -pW / 2 + frameRim / 2, 0.048, 0, carbonMat, panelPivot);
      addBox(frameRim, 0.14, pD - frameRim * 2, pW / 2 - frameRim / 2, 0.048, 0, carbonMat, panelPivot);

      // Subtle inner cobalt-blue accent trim along the top rim of the cassette bezel
      const trimW = 0.032;
      addBox(pW - frameRim * 1.4, 0.025, trimW, 0, 0.118, -pD / 2 + frameRim, glossyCobaltMat, panelPivot);
      addBox(pW - frameRim * 1.4, 0.025, trimW, 0, 0.118, pD / 2 - frameRim, glossyCobaltMat, panelPivot);
      addBox(trimW, 0.025, pD - frameRim * 1.4, -pW / 2 + frameRim, 0.118, 0, glossyCobaltMat, panelPivot);
      addBox(trimW, 0.025, pD - frameRim * 1.4, pW / 2 - frameRim, 0.118, 0, glossyCobaltMat, panelPivot);

      // Full-width recessed monocrystalline silicon wafer bed covering 100% of the inner upward-facing plate!
      const cellW = pW - frameRim * 2 - 0.02;
      const cellD = pD - frameRim * 2 - 0.02;
      const solarTex = createSolarCellTexture();
      const solarCellBed = new THREE.Mesh(
        new THREE.PlaneGeometry(cellW, cellD),
        new THREE.MeshStandardMaterial({
          map: solarTex,
          emissive: '#082c4e',
          emissiveIntensity: 0.24,
          roughness: 0.16,
          metalness: 0.62,
        })
      );
      solarCellBed.rotation.x = -Math.PI / 2;
      solarCellBed.position.y = 0.056;
      solarCellBed.receiveShadow = true;
      panelPivot.add(solarCellBed);

      // 3 crisp recessed dark-aluminum sub-module divider mullions sitting right over the silicon bed (under the glass!)
      for (const mx of [-cellW * 0.25, 0, cellW * 0.25]) {
        addBox(0.028, 0.022, cellD, mx, 0.068, 0, gunmetalMat, panelPivot);
      }
      addBox(cellW, 0.018, 0.024, 0, 0.066, 0, gunmetalMat, panelPivot);

      // Real physical transparent tempered-glass top pane suspended 4.6cm above the recessed solar wafers!
      // Catches live Tau Ceti sky/sun/IBL reflections + optical clearcoat sheen so it reads as true layered glass
      const glassOverlayTex = createSolarGlassOverlayTexture();
      const temperedGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#e0f4ff',
        map: glassOverlayTex,
        transparent: true,
        opacity: 0.9,
        roughness: 0.03,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 1.0,
        ior: 1.52,
        envMapIntensity: 2.6,
        depthWrite: false,
      });
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(cellW + 0.01, cellD + 0.01), temperedGlassMat);
      glassPane.rotation.x = -Math.PI / 2;
      glassPane.position.y = 0.104;
      panelPivot.add(glassPane);

      // Subtle glossy clearcoat bevel-edge rim catching sunlight around the physical glass sheet
      const glassEdgeMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.42,
        roughness: 0.05,
        metalness: 0.2,
        clearcoat: 1.0,
      });
      const glassEdgeBarH = 0.014;
      addBox(cellW, glassEdgeBarH, 0.016, 0, 0.102, -cellD / 2, glassEdgeMat, panelPivot);
      addBox(cellW, glassEdgeBarH, 0.016, 0, 0.102, cellD / 2, glassEdgeMat, panelPivot);
      addBox(0.016, glassEdgeBarH, cellD, -cellW / 2, 0.102, 0, glassEdgeMat, panelPivot);
      addBox(0.016, glassEdgeBarH, cellD, cellW / 2, 0.102, 0, glassEdgeMat, panelPivot);

      // Clean Acid-Lime L-shaped corner bumper brackets on all 4 corners of the solar wing
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(0.42, 0.2, 0.16, sx * (pW / 2 - 0.14), 0.032, sz * (pD / 2 - 0.02), glossyLimeMat, panelPivot);
          addBox(0.16, 0.2, 0.42, sx * (pW / 2 - 0.02), 0.032, sz * (pD / 2 - 0.14), glossyLimeMat, panelPivot);
        }
      }

      // Brushed-aluminum underside support rails
      for (const rx of [-1.15, 0, 1.15]) {
        addBox(0.14, 0.12, pD - 0.28, rx, -0.1, 0, chromeMat, panelPivot);
      }

      // Twin top ceramic power cable insulator pins protruding cleanly from the upper solar frame edge (Page 20!)
      for (const ix of [-0.62, 0.62]) {
        const insPin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.42, 10), gunmetalMat);
        insPin.position.set(ix, 0.14, -pD / 2 - 0.14);
        insPin.rotation.x = -0.48;
        panelPivot.add(insPin);
        for (const ry of [0.06, 0.18, 0.3]) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 10), glossyWhiteMat);
          disc.position.set(ix, ry, -pD / 2 - 0.14);
          disc.rotation.x = -0.48;
          panelPivot.add(disc);
        }
      }

      group.add(panelPivot);
      animPart = panelPivot;

      // Central top ceramic power pin anchor matching getPowerPinPos local (1.0, 3.52, 0.18)
      const spPinCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.95 })
      );
      spPinCap.position.set(1.0, 3.52, 0.18);
      group.add(spPinCap);

      // Front inverter status LED bar
      const statusBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.09, 0.08),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      statusBar.position.set(1.0, 1.54, -0.04);
      group.add(statusBar);
      led = statusBar;
    } else if (type === 'biomass_burner') {
      // =========================================================================
      // 3.1 BIOMASS BURNER (G-01) — ~4.5m tall, 3.8m wide, 4.5m long (2x2 footprint)
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+3.0] (cz = +1.0)
      // Rugged boxy matte-carbon & chalk-white ribbed generator base with a chunky
      // bubbly rounded acid-lime glossy polymer fuel hopper casing bulging on one side
      // ("G-01 / NUCALORIC // BIO"), stubby angled black exhaust muffler with red trim
      // band on top, insulated copper/bio-teal power terminal mast on the corner (~4.5m),
      // glowing green internal combustion vents, and 1 orange back INPUT chute (lx=0, z=+3.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.28, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.2, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.22, metalness: 0.1 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.28, metalness: 0.1 });
      const copperMat = new THREE.MeshStandardMaterial({ color: '#b86b3a', roughness: 0.28, metalness: 0.86 });
      const ventGlowMat = new THREE.MeshStandardMaterial({
        color: '#86efac',
        emissive: '#22c55e',
        emissiveIntensity: 1.55,
        roughness: 0.2,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.08 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Boxy matte-carbon & chalk-white ribbed generator base chassis (w = 3.1m core + bulging lime hopper = 3.8m wide, d = 3.85m, h = 3.55m)
      addBox(3.45, 0.2, 4.02, 0.85, 0.1, 1.0, gunmetalMat);
      const genCore = new THREE.Mesh(createRoundedBoxGeometry(3.12, 3.35, 3.82, 0.16, 3), carbonMat);
      genCore.position.set(0.72, 1.82, 1.0);
      genCore.castShadow = true;
      genCore.receiveShadow = true;
      group.add(genCore);

      // Iconic crisp Chalk-White vertical beveled architectural perimeter frame collars (Page 19!)
      for (const wz of [-0.72, 2.72]) {
        const rib = new THREE.Mesh(createRoundedBoxGeometry(3.32, 3.48, 0.38, 0.1, 3), glossyWhiteMat);
        rib.position.set(0.72, 1.82, wz);
        rib.castShadow = true;
        rib.receiveShadow = true;
        group.add(rib);
      }
      addBox(3.26, 0.24, 3.65, 0.72, 3.42, 1.0, glossyWhiteMat);
      addBox(3.26, 0.24, 3.65, 0.72, 0.24, 1.0, glossyWhiteMat);

      // Matte-carbon rear & front header graphics ("G-01", "+", acid-lime hazard slashes)
      const g01CarbonTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'G-01',
        hazardRight: true,
        hazardRatio: 0.42,
        dotCluster: true,
        width: 768,
        height: 300,
      });
      addDecal(2.35, 0.85, 0.72, 2.78, -0.922, Math.PI, g01CarbonTex);
      addDecal(1.68, 0.68, 1.38, 2.86, 2.922, 0, g01CarbonTex);

      // 2. Chunky Bubbly Rounded Acid-Lime Glossy Polymer Fuel Hopper bulging boldly on the right side (Page 19 centerpiece!)
      const limeHopper = new THREE.Mesh(createRoundedBoxGeometry(1.36, 2.38, 2.48, 0.38, 5), glossyLimeMat);
      limeHopper.position.set(2.38, 1.66, 0.96);
      limeHopper.castShadow = true;
      limeHopper.receiveShadow = true;
      group.add(limeHopper);

      const g01HopperTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.acidLime,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'G-01',
        subcode: 'NUCALORIC // BIO',
        hazardRight: true,
        hazardRatio: 0.36,
        dotCluster: true,
        width: 768,
        height: 440,
      });
      addDecal(1.92, 1.35, 3.068, 1.66, 0.96, Math.PI / 2, g01HopperTex);

      // Thick ribbed black rubber hoses curving around the rear and under the acid-lime hopper (Page 19!)
      for (const sx of [-1, 1]) {
        const hx = sx < 0 ? -0.84 : 2.32;
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(hx, 1.55, 2.65),
          new THREE.Vector3(hx + sx * 0.24, 0.98, 2.75),
          new THREE.Vector3(hx + sx * 0.2, 0.48, 1.85),
          new THREE.Vector3(hx, 0.56, 1.05),
        ]);
        const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 14, 0.11, 8, false), rubberHoseMat);
        hose.castShadow = true;
        group.add(hose);
      }

      // 3. Glowing Green Internal Combustion Vents (Page 19 signature glow!)
      // Upper horizontal combustion vent slot above the hopper & vertical vent louvers on the front flank
      addBox(0.32, 0.42, 1.48, 2.18, 3.06, 0.96, gunmetalMat);
      for (let i = 0; i < 3; i++) {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 1.24), ventGlowMat);
        slit.position.set(2.32, 2.94 + i * 0.12, 0.96);
        group.add(slit);
      }
      addBox(0.48, 1.35, 0.18, 1.58, 1.72, -0.88, gunmetalMat);
      for (let i = 0; i < 6; i++) {
        const vSlit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.1), ventGlowMat);
        vSlit.position.set(1.58, 1.18 + i * 0.2, -0.94);
        group.add(vSlit);
      }

      // 4. Stubby Angled Matte-Black Exhaust Muffler with Red Trim Band on Top (Page 19!)
      const mufBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.18, 16), glossyCrimsonMat);
      mufBase.position.set(1.05, 3.58, 0.52);
      group.add(mufBase);
      const mufCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.05, 3.62, 0.52),
        new THREE.Vector3(1.05, 4.18, 0.52),
        new THREE.Vector3(1.58, 4.28, 0.52),
      ]);
      const muffler = new THREE.Mesh(new THREE.TubeGeometry(mufCurve, 14, 0.26, 12, false), carbonMat);
      muffler.castShadow = true;
      group.add(muffler);

      // Subtle animated internal bio-combustion cooling turbine visible recessed in the top deck grate
      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0.35, 3.58, 1.45);
      const rotorShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.18, 16), gunmetalMat);
      rotorGroup.add(rotorShroud);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.16), glossyLimeMat);
        blade.position.y = 0.08;
        blade.rotation.y = (i * Math.PI) / 4;
        rotorGroup.add(blade);
      }
      group.add(rotorGroup);
      animPart = rotorGroup;

      // 5. Insulated Copper & Bio-Teal Power Terminal Mast on the rear-left corner (~4.56m tall! Page 19!)
      const mastCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 14), glossyTealMat);
      mastCollar.position.set(-0.25, 3.62, 2.38);
      group.add(mastCollar);
      const copperShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.72, 14), copperMat);
      copperShaft.position.set(-0.25, 4.02, 2.38);
      copperShaft.castShadow = true;
      group.add(copperShaft);
      const tealTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 8, 14), glossyTealMat);
      tealTip.position.set(-0.25, 4.42, 2.38);
      tealTip.castShadow = true;
      group.add(tealTip);

      // 6. Standardized Back Belt INPUT Mouthpiece is mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front header brow
      const g01Led = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 0.11, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      g01Led.position.set(0.72, 3.44, -0.92);
      group.add(g01Led);
      led = g01Led;
    } else if (type === 'orbital_uplink') {
      // =========================================================================
      // 5.1 ORBITAL DCON UPLINK (DCON-01) — ~44m tall, 20m wide, 20m long (10x10 footprint)
      // Local X: [-1.0..+19.0] (cx = +9.0), Local Z: [-1.0..+19.0] (cz = +9.0)
      // Monumental Civilization Centerpiece — Charter Orbital Launch Complex:
      // - Heavy brutalist 19.2m x 19.4m matte-black & chalk-white launch deck with ground plinth,
      //   bold red-and-lime diagonal floor chevrons, exterior steel stairs, acid-lime catwalks &
      //   4 chunky corner telemetry domes ("DCON-01 / CYBERACME // ORBITAL").
      // - 3 colossal 2.5x tapered launch-guide towers (120° triad, soaring to ~33.5m) + open
      //   overhead launch-collar halo & articulated hydraulic retention clamps.
      // - Towering 2.5x futuristic Marathon-themed Charter Rocket (~40.5m vehicle, nose beacon at ~44m)
      //   with deployable tripod landing legs, quad vector thrusters, Mach-diamond plume & blast cloud.
      // - 4 side-by-side orange conveyor INPUT chutes on the rear deck
      //   (lx=3..6 -> x=6,8,10,12; z=+19.005) + 4 upper orange loading hoppers.
      // =========================================================================
      const cz = 9.0;
      const ROCKET_SCALE = 2.5;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.16, metalness: 0.1 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.2, metalness: 0.08 });
      const grateMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.44, metalness: 0.7 });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.28, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.35,
        roughness: 0.24,
      });
      const tealGlowMat = new THREE.MeshStandardMaterial({
        color: '#5eead4',
        emissive: MARATHON_PALETTE.bioTeal,
        emissiveIntensity: 1.85,
        roughness: 0.14,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 18) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. HEAVY BRUTALIST MATTE-BLACK & CHALK-WHITE LAUNCH DECK (19.2m W x 19.4m L x 3.2m H) ---
      // Base deck spans x:[-0.6..+18.6], z:[-0.4..+19.0] (flush at rear belt ports z=+19.0)
      const deckH = 3.2;
      const deckZ = 9.3;
      // Deep ground anchor plinth skirt so the 20m x 20m megastructure never hovers on gentle slopes
      addBox(19.35, 1.85, 19.5, cx, -0.85, deckZ, darkSteelMat);
      addRounded(19.3, 0.42, 19.45, 0.14, cx, 0.21, deckZ, darkSteelMat);
      addRounded(19.05, deckH - 0.34, 19.28, 0.18, cx, 0.34 + (deckH - 0.34) * 0.5, deckZ, carbonMat);

      // Bold sculpted chalk-white corner anchor buttresses & chamfered trim ribs
      for (const [bx, bz] of [
        [-0.48, -0.26],
        [18.48, -0.26],
        [-0.48, 18.84],
        [18.48, 18.84],
      ]) {
        addRounded(1.24, deckH + 0.12, 1.26, 0.14, bx, deckH * 0.5, bz, glossyWhiteMat);
      }

      // Crisp architectural perimeter signage:
      // 1a. Bold white-on-black "DCON-01" front (-Z) & left (-X) launch deck fascia
      const dconDarkTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'DCON-01',
        subcode: 'CHARTER ORBITAL PAD',
        leftPlus: false,
        hazardRight: false,
        dotCluster: true,
        width: 1024,
        height: 256,
      });
      const dconDarkMat = new THREE.MeshStandardMaterial({ map: dconDarkTex, roughness: 0.34, metalness: 0.18 });
      const frontBaseSign = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 2.35), dconDarkMat);
      frontBaseSign.position.set(cx, 1.65, -0.355);
      frontBaseSign.rotation.y = Math.PI;
      group.add(frontBaseSign);
      const leftBaseSign = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 2.35), dconDarkMat);
      leftBaseSign.position.set(-0.545, 1.65, deckZ);
      leftBaseSign.rotation.y = -Math.PI / 2;
      group.add(leftBaseSign);

      // 1b. Crisp chalk-white "CYBERACME // ORBITAL" + black hazard stripes on right flank (+X)
      const cyberWhiteTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'DCON-01',
        subcode: 'CYBERACME // ORBITAL',
        leftPlus: false,
        hazardRight: true,
        dotCluster: false,
        width: 1024,
        height: 256,
      });
      const cyberWhiteMat = new THREE.MeshStandardMaterial({ map: cyberWhiteTex, roughness: 0.26, metalness: 0.08 });
      addRounded(0.22, 2.32, 6.8, 0.08, 18.52, 1.66, 4.35, glossyWhiteMat);
      const rightSignFront = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 1.95), cyberWhiteMat);
      rightSignFront.position.set(18.645, 1.66, 4.35);
      rightSignFront.rotation.y = Math.PI / 2;
      group.add(rightSignFront);
      addRounded(0.22, 2.32, 5.2, 0.08, 18.52, 1.66, 15.1, glossyWhiteMat);
      const rightSignRear = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.95), cyberWhiteMat);
      rightSignRear.position.set(18.645, 1.66, 15.1);
      rightSignRear.rotation.y = Math.PI / 2;
      group.add(rightSignRear);

      // Exterior brushed-steel access staircase mounted cleanly OUTSIDE the right flank wall (x = 18.68..19.68)
      // Ascends smoothly from z = 12.4 (y = 0) up to a flush grate top landing (z = 8.35..9.45, y = deckH)
      const stX = 19.18;
      const stSteps = 11;
      for (let st = 0; st < stSteps; st++) {
        const frac = (st + 0.5) / stSteps;
        addBox(0.98, 0.09, 0.3, stX, frac * deckH, 12.4 - frac * 3.0, grateMat);
      }
      const stAng = Math.atan2(deckH, 3.0);
      const stLen = Math.hypot(deckH, 3.0);
      addBox(0.08, 0.22, stLen, 18.7, deckH * 0.48, 10.9, darkSteelMat, stAng, 0, 0);
      addBox(0.08, 0.22, stLen, 19.66, deckH * 0.48, 10.9, darkSteelMat, stAng, 0, 0);
      addBox(0.065, 0.065, stLen, 19.66, deckH * 0.48 + 0.94, 10.9, glossyLimeMat, stAng, 0, 0);
      addBox(0.055, 0.055, stLen, 19.66, deckH * 0.48 + 0.48, 10.9, glossyLimeMat, stAng, 0, 0);
      for (const [pz, py] of [
        [12.36, 0.05],
        [10.9, deckH * 0.5],
        [9.44, deckH],
      ]) {
        addBox(0.075, 0.98, 0.075, 19.66, py + 0.49, pz, glossyLimeMat);
      }
      // Flush steel grate top landing bridge connecting top stair step (z=9.40) onto launch deck
      addBox(1.38, 0.16, 1.12, 19.0, deckH - 0.04, 8.9, grateMat);
      addBox(0.16, deckH, 0.16, 19.6, deckH * 0.5, 8.38, darkSteelMat);
      for (const ry of [deckH + 0.48, deckH + 0.94]) {
        addBox(0.065, 0.065, 1.1, 19.66, ry, 8.9, glossyLimeMat);
        addBox(1.34, 0.065, 0.065, 19.0, ry, 8.35, glossyLimeMat);
      }
      addBox(0.075, 0.98, 0.075, 19.66, deckH + 0.49, 8.35, glossyLimeMat);

      // --- 2. BOLD RED-AND-LIME DIAGONAL FLOOR CHEVRONS + ACID-LIME CATWALK RAILS + TELEMETRY DOMES ---
      const chevronFloorTex = createHazardChevronTexture(MARATHON_PALETTE.crimson, MARATHON_PALETTE.acidLime);
      chevronFloorTex.wrapS = THREE.RepeatWrapping;
      chevronFloorTex.wrapT = THREE.RepeatWrapping;
      chevronFloorTex.repeat.set(5, 5);
      const chevronFloorMat = new THREE.MeshStandardMaterial({
        map: chevronFloorTex,
        roughness: 0.42,
        metalness: 0.22,
      });
      const deckFloor = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 17.8), chevronFloorMat);
      deckFloor.rotation.x = -Math.PI / 2;
      deckFloor.position.set(cx, deckH + 0.025, deckZ);
      deckFloor.receiveShadow = true;
      group.add(deckFloor);

      // Colossal matte-carbon blast-deflector pedestal & Acid-Lime launch ring supporting the 2.5x rocket & towers!
      const capCenterX = cx;
      const capCenterZ = 8.4;
      const blastRingH = 0.36;
      const blastRing = new THREE.Mesh(new THREE.CylinderGeometry(8.25, 8.65, blastRingH, 48), darkSteelMat);
      blastRing.position.set(capCenterX, deckH + blastRingH * 0.5, capCenterZ);
      blastRing.receiveShadow = true;
      group.add(blastRing);
      const limeLaunchRing = new THREE.Mesh(new THREE.TorusGeometry(7.92, 0.2, 12, 56), glossyLimeMat);
      limeLaunchRing.rotation.x = Math.PI / 2;
      limeLaunchRing.position.set(capCenterX, deckH + blastRingH + 0.04, capCenterZ);
      group.add(limeLaunchRing);

      // Acid-Lime safety catwalk handrails wrapping the 20m launch deck perimeter
      const railY1 = deckH + 0.48;
      const railY2 = deckH + 0.94;
      for (const ry of [railY1, railY2]) {
        addBox(17.2, 0.065, 0.065, cx, ry, -0.18, glossyLimeMat);
        addBox(0.065, 0.065, 17.2, -0.35, ry, deckZ, glossyLimeMat);
        addBox(0.065, 0.065, 8.53, 18.35, ry, 4.085, glossyLimeMat);
        addBox(0.065, 0.065, 9.25, 18.35, ry, 14.075, glossyLimeMat);
        addBox(5.0, 0.065, 0.065, 2.35, ry, 18.75, glossyLimeMat);
        addBox(5.0, 0.065, 0.065, 15.65, ry, 18.75, glossyLimeMat);
      }
      for (const px of [0.8, 3.8, 6.8, 9.0, 11.2, 14.2, 17.2]) {
        addBox(0.075, 0.98, 0.075, px, deckH + 0.49, -0.18, glossyLimeMat);
      }
      for (const pz of [1.2, 4.2, 7.2, 10.2, 13.2, 16.2, 18.2]) {
        addBox(0.075, 0.98, 0.075, -0.35, deckH + 0.49, pz, glossyLimeMat);
      }
      for (const pz of [1.2, 4.4, 7.4, 8.35, 9.45, 12.2, 15.2, 18.2]) {
        addBox(0.075, 0.98, 0.075, 18.35, deckH + 0.49, pz, glossyLimeMat);
      }

      // 4 Chunky Rounded Chalk-White & Matte-Carbon Corner Telemetry Domes on the Launch Deck
      for (const [dx, dz] of [
        [-0.02, 0.18],
        [18.02, 0.18],
        [-0.02, 18.3],
        [18.02, 18.3],
      ]) {
        addRounded(1.42, 0.56, 1.42, 0.14, dx, deckH + 0.28, dz, darkSteelMat);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.58, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          glossyWhiteMat
        );
        dome.position.set(dx, deckH + 0.56, dz);
        dome.castShadow = true;
        group.add(dome);
        const sensorEye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), tealGlowMat);
        sensorEye.position.set(dx, deckH + 1.14, dz);
        group.add(sensorEye);
      }

      // --- 3. THREE COLOSSAL 2.5x MATTE-CARBON LAUNCH-GUIDE TOWERS (120° TRIAD, soaring to y = 33.5m!) ---
      const pylonRadius = 2.75;
      const clampPivots: THREE.Group[] = [];
      for (let pi = 0; pi < 3; pi++) {
        // Place towers at 60°, 180°, 300° so the 2.5x Marathon rocket & its 3 delta fins (0°, 120°, 240°) have wide open corridors!
        const ang = Math.PI / 3 + pi * ((Math.PI * 2) / 3);
        const pGroup = new THREE.Group();
        pGroup.position.set(capCenterX, deckH, capCenterZ);
        pGroup.rotation.y = ang;
        pGroup.scale.setScalar(ROCKET_SCALE);

        // Heavy bolted chalk-white & carbon base anchor shoe
        const shoe = new THREE.Mesh(createRoundedBoxGeometry(1.45, 1.15, 1.75, 0.14, 3), glossyWhiteMat);
        shoe.position.set(0, 0.58, pylonRadius);
        shoe.castShadow = true;
        shoe.receiveShadow = true;
        pGroup.add(shoe);

        // Colossal tapered matte-black orbital launch-guide spine soaring ~30.5m above deck (to y = 33.5m!)
        const lowerSpine = new THREE.Mesh(createRoundedBoxGeometry(1.12, 6.2, 1.32, 0.14, 3), carbonMat);
        lowerSpine.position.set(0, 4.1, pylonRadius - 0.12);
        lowerSpine.rotation.x = -0.055;
        lowerSpine.castShadow = true;
        pGroup.add(lowerSpine);

        const upperSpine = new THREE.Mesh(createRoundedBoxGeometry(0.84, 5.8, 0.92, 0.12, 3), carbonMat);
        upperSpine.position.set(0, 9.35, pylonRadius - 0.42);
        upperSpine.rotation.x = -0.045;
        upperSpine.castShadow = true;
        pGroup.add(upperSpine);

        // Mid-tower chalk-white structural service collar + Acid-Lime aviation warning stripe for colossal scale detail
        const midCollar = new THREE.Mesh(createRoundedBoxGeometry(1.24, 0.62, 1.38, 0.08, 2), glossyWhiteMat);
        midCollar.position.set(0, 6.55, pylonRadius - 0.24);
        midCollar.castShadow = true;
        pGroup.add(midCollar);
        const midLimeBand = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.16, 1.42), glossyLimeMat);
        midLimeBand.position.set(0, 6.9, pylonRadius - 0.24);
        pGroup.add(midLimeBand);

        // Brushed-steel magnetic launch guide rail facing inward toward the rocket
        const guideRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.8, 0.24), chromeMat);
        guideRail.position.set(0, 6.4, pylonRadius - 0.85);
        pGroup.add(guideRail);

        // Articulated hydraulic umbilical/retention clamp arms that swing UP & OUTWARD before liftoff!
        for (const clampY of [3.15, 8.15]) {
          const clampAnchor = new THREE.Group();
          clampAnchor.userData.dynamic = true;
          clampAnchor.position.set(0, clampY, pylonRadius - 0.82);
          const clampPivot = new THREE.Group();
          const armBeam = new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.34, 0.62, 0.06, 2), gunmetalMat);
          armBeam.position.set(0, 0, -0.26);
          armBeam.castShadow = true;
          clampPivot.add(armBeam);
          const clampPad = new THREE.Mesh(createRoundedBoxGeometry(0.56, 0.44, 0.18, 0.04, 2), glossyCrimsonMat);
          clampPad.position.set(0, 0, -0.54);
          clampPivot.add(clampPad);
          const clampCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.32), glossyLimeMat);
          clampCap.position.set(0, 0.2, -0.26);
          clampPivot.add(clampCap);
          clampAnchor.add(clampPivot);
          pGroup.add(clampAnchor);
          clampPivots.push(clampPivot);
        }

        // Crimson warning collar accent & outer crown outrigger strut tying pylon top to the overhead launch ring
        const tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.34, 0.96), glossyCrimsonMat);
        tipBand.position.set(0, 11.45, pylonRadius - 0.52);
        pGroup.add(tipBand);
        const crownStrut = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.55), glossyWhiteMat);
        crownStrut.position.set(0, 11.72, pylonRadius - 0.16);
        pGroup.add(crownStrut);

        // Thick black umbilical cable looping from launch deck into pylon pedestal
        const umbCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.45, 0.2, pylonRadius + 0.85),
          new THREE.Vector3(0.65, 1.05, pylonRadius + 0.55),
          new THREE.Vector3(0.42, 1.85, pylonRadius + 0.1),
        ]);
        const umbTube = new THREE.Mesh(new THREE.TubeGeometry(umbCurve, 14, 0.12, 8, false), rubberHoseMat);
        pGroup.add(umbTube);

        group.add(pGroup);
      }

      // Colossal open overhead gantry launch-collar halo (y = 32.5m, inner radius 6.35m clears the 5.85m swept delta fins!)
      const gantryCrownY = deckH + 11.72 * ROCKET_SCALE; // y = 32.5m
      const gantryCollar = new THREE.Mesh(new THREE.TorusGeometry(2.68 * ROCKET_SCALE, 0.14 * ROCKET_SCALE, 12, 54), carbonMat);
      gantryCollar.rotation.x = Math.PI / 2;
      gantryCollar.position.set(capCenterX, gantryCrownY, capCenterZ);
      gantryCollar.castShadow = true;
      group.add(gantryCollar);
      const gantryGlowCollar = new THREE.Mesh(new THREE.TorusGeometry(2.54 * ROCKET_SCALE, 0.045 * ROCKET_SCALE, 8, 54), tealGlowMat);
      gantryGlowCollar.rotation.x = Math.PI / 2;
      gantryGlowCollar.position.set(capCenterX, gantryCrownY, capCenterZ);
      group.add(gantryGlowCollar);

      // Rotating outer orbital telemetry scanner ring around the colossal gantry crown (`animPart`, stays on pad!)
      const orbitalRingGroup = new THREE.Group();
      orbitalRingGroup.userData.dynamic = true;
      orbitalRingGroup.position.set(capCenterX, gantryCrownY + 0.22 * ROCKET_SCALE, capCenterZ);
      orbitalRingGroup.scale.setScalar(ROCKET_SCALE);
      const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(2.86, 0.065, 10, 48), glossyWhiteMat);
      outerHalo.rotation.x = Math.PI / 2;
      orbitalRingGroup.add(outerHalo);
      for (let ti = 0; ti < 3; ti++) {
        const a = (ti / 3) * Math.PI * 2;
        const vane = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.52), glossyLimeMat);
        vane.position.set(Math.sin(a) * 2.98, 0, Math.cos(a) * 2.98);
        vane.rotation.y = a;
        orbitalRingGroup.add(vane);
      }
      group.add(orbitalRingGroup);
      animPart = orbitalRingGroup;

      // --- 4. COLOSSAL 2.5x FUTURISTIC MARATHON-THEMED ORBITAL CHARTER ROCKET (`rocketGroup`, ~40.5m tall!) ---
      // Footpads sit at local y = 2.93; place baseY so scaled footpads rest flush on blastRing top (deckH + blastRingH = 3.56m)!
      const rocketBaseY = deckH + blastRingH - 2.93 * ROCKET_SCALE;
      const rocketGroup = new THREE.Group();
      rocketGroup.userData.dynamic = true;
      rocketGroup.position.set(capCenterX, rocketBaseY, capCenterZ);
      rocketGroup.scale.setScalar(ROCKET_SCALE);

      // Static rocket fuselage sub-group (merged via optimizeStaticGroup so the detailed multi-stage rocket stays low-DC!)
      const rocketHullGroup = new THREE.Group();

      const rocketHullTex = createMarathonRocketHullTexture();
      rocketHullTex.repeat.set(1.5, 1);
      const rocketHullMat = new THREE.MeshStandardMaterial({
        map: rocketHullTex,
        roughness: 0.24,
        metalness: 0.16,
      });

      const rocketFairingTex = createMarathonRocketFairingTexture();
      rocketFairingTex.repeat.set(1.5, 1);
      const rocketFairingMat = new THREE.MeshStandardMaterial({
        map: rocketFairingTex,
        roughness: 0.22,
        metalness: 0.14,
      });

      const obsidianVisorMat = new THREE.MeshStandardMaterial({
        color: '#070b11',
        roughness: 0.08,
        metalness: 0.88,
      });

      const engineGlowMat = new THREE.MeshStandardMaterial({
        color: '#ffd27d',
        emissive: '#ff6a00',
        emissiveIntensity: 0.16,
        roughness: 0.2,
        metalness: 0.2,
      });

      const noseBeaconMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        emissive: MARATHON_PALETTE.acidLime,
        emissiveIntensity: 1.4,
        roughness: 0.15,
      });

      // 4a. Aft Thrust Structure, Cryogenic Plumbings & Quad Vector Engine Cluster (y = 3.05..5.10m)
      const aftSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.24, 1.32, 18), carbonMat);
      aftSkirt.position.set(0, 4.42, 0);
      aftSkirt.castShadow = true;
      aftSkirt.receiveShadow = true;
      rocketHullGroup.add(aftSkirt);

      const aftPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.18, 0.26, 18), darkSteelMat);
      aftPlate.position.set(0, 3.68, 0);
      rocketHullGroup.add(aftPlate);

      const aftTrimRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.075, 10, 28), glossyCrimsonMat);
      aftTrimRing.rotation.x = Math.PI / 2;
      aftTrimRing.position.set(0, 5.05, 0);
      rocketHullGroup.add(aftTrimRing);

      // Central Aerospike/Main Bell Thruster + 3 Outer Gimbaled Vector Engine Bells
      const mainBell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 0.78, 20, 1, true), gunmetalMat);
      mainBell.position.set(0, 3.3, 0);
      mainBell.castShadow = true;
      rocketHullGroup.add(mainBell);
      const mainBellLip = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 8, 20), chromeMat);
      mainBellLip.rotation.x = Math.PI / 2;
      mainBellLip.position.set(0, 2.94, 0);
      rocketHullGroup.add(mainBellLip);
      const mainThroat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 0.54, 16), engineGlowMat);
      mainThroat.position.set(0, 3.34, 0);
      rocketHullGroup.add(mainThroat);

      for (let ei = 0; ei < 3; ei++) {
        const ea = Math.PI / 3 + ei * ((Math.PI * 2) / 3);
        const ex = Math.sin(ea) * 0.78;
        const ez = Math.cos(ea) * 0.78;
        const subBell = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.36, 0.64, 14, 1, true), gunmetalMat);
        subBell.position.set(ex, 3.36, ez);
        subBell.castShadow = true;
        rocketHullGroup.add(subBell);
        const subLip = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.032, 8, 16), chromeMat);
        subLip.rotation.x = Math.PI / 2;
        subLip.position.set(ex, 3.06, ez);
        rocketHullGroup.add(subLip);
        const subThroat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.44, 12), engineGlowMat);
        subThroat.position.set(ex, 3.4, ez);
        rocketHullGroup.add(subThroat);

        // Spherical graphite COPV helium tank + twin Signal Orange cryogenic LOX feed pipes on aft bay
        const copv = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), darkSteelMat);
        copv.position.set(Math.sin(ea) * 1.24, 4.18, Math.cos(ea) * 1.24);
        rocketHullGroup.add(copv);
        const loxPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.35, 8), orangeBodyMat);
        loxPipe.position.set(Math.sin(ea + 0.24) * 1.34, 4.46, Math.cos(ea + 0.24) * 1.34);
        rocketHullGroup.add(loxPipe);
      }

      // 4b. First-Stage Core Booster Fuselage with Marathon Swiss-Brutalist Livery (y = 5.05..10.45m)
      const boosterCore = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.42, 5.4, 24), rocketHullMat);
      boosterCore.position.set(0, 7.75, 0);
      boosterCore.castShadow = true;
      boosterCore.receiveShadow = true;
      rocketHullGroup.add(boosterCore);

      // 3 Swept Delta Aero-Stabilizer Fins + Longitudinal Carbon Avionics Spines (0°, 120°, 240° — dead-center between pylons!)
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(1.04, 0.16);
      finShape.lineTo(0.92, 1.32);
      finShape.lineTo(0.06, 3.45);
      finShape.lineTo(0, 3.45);
      finShape.closePath();
      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      finGeo.translate(0, 0, -0.08);

      const leadEdgeShape = new THREE.Shape();
      leadEdgeShape.moveTo(0.86, 1.22);
      leadEdgeShape.lineTo(1.04, 0.16);
      leadEdgeShape.lineTo(1.08, 0.24);
      leadEdgeShape.lineTo(0.98, 1.38);
      leadEdgeShape.lineTo(0.12, 3.48);
      leadEdgeShape.lineTo(0.02, 3.42);
      leadEdgeShape.closePath();
      const leadEdgeGeo = new THREE.ExtrudeGeometry(leadEdgeShape, {
        depth: 0.19,
        bevelEnabled: false,
      });
      leadEdgeGeo.translate(0, 0, -0.095);

      for (let fi = 0; fi < 3; fi++) {
        const fa = fi * ((Math.PI * 2) / 3);
        const finRoot = new THREE.Group();
        finRoot.rotation.y = fa;

        // Raised matte-carbon longitudinal avionics raceway spine + luminous Bio-Teal telemetry strip
        const spine = new THREE.Mesh(createRoundedBoxGeometry(0.28, 5.28, 0.22, 0.04, 2), carbonMat);
        spine.position.set(0, 7.72, 1.41);
        spine.castShadow = true;
        finRoot.add(spine);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.85, 0.06), tealGlowMat);
        strip.position.set(0, 7.8, 1.52);
        finRoot.add(strip);

        // Aggressive swept futuristic delta wing pointing radially outward along +Z
        const finWrap = new THREE.Group();
        finWrap.position.set(0, 4.92, 1.3);
        finWrap.rotation.y = -Math.PI / 2;
        const finMesh = new THREE.Mesh(finGeo, carbonMat);
        finMesh.castShadow = true;
        finMesh.receiveShadow = true;
        finWrap.add(finMesh);
        const leadMesh = new THREE.Mesh(leadEdgeGeo, glossyCrimsonMat);
        finWrap.add(leadMesh);
        // White aero tip plate + Acid-Lime wingtip strobe
        const tipPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.16, 0.28), glossyWhiteMat);
        tipPlate.position.set(1.0, 0.74, 0);
        tipPlate.rotation.z = 0.09;
        finWrap.add(tipPlate);
        const wingStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.12), noseBeaconMat);
        wingStrobe.position.set(1.06, 1.24, 0);
        finWrap.add(wingStrobe);

        finRoot.add(finWrap);
        rocketHullGroup.add(finRoot);
      }

      // 4c. Interstage Truss Ring, Titanium Waffle Grid-Fins & RCS Thruster Pods (y = 10.45..11.65m)
      const interstage = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.36, 1.2, 20), darkSteelMat);
      interstage.position.set(0, 11.05, 0);
      interstage.castShadow = true;
      rocketHullGroup.add(interstage);

      const interstageLimeRing = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.065, 8, 28), glossyLimeMat);
      interstageLimeRing.rotation.x = Math.PI / 2;
      interstageLimeRing.position.set(0, 10.52, 0);
      rocketHullGroup.add(interstageLimeRing);

      const interstageTopRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.075, 8, 28), chromeMat);
      interstageTopRing.rotation.x = Math.PI / 2;
      interstageTopRing.position.set(0, 11.62, 0);
      rocketHullGroup.add(interstageTopRing);

      for (let gi = 0; gi < 3; gi++) {
        const ga = gi * ((Math.PI * 2) / 3);
        const gfGroup = new THREE.Group();
        gfGroup.position.set(0, 11.12, 0);
        gfGroup.rotation.y = ga;

        // Titanium waffle grid-fin frame + internal cross-bars (reusable orbital booster signature!)
        const gfStem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 8), chromeMat);
        gfStem.rotation.x = Math.PI / 2;
        gfStem.position.set(0, 0, 1.4);
        gfGroup.add(gfStem);
        const gfFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.08), glossyLimeMat);
        gfFrameTop.position.set(0, 0.22, 1.82);
        gfGroup.add(gfFrameTop);
        const gfFrameBot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.08), carbonMat);
        gfFrameBot.position.set(0, -0.22, 1.82);
        gfGroup.add(gfFrameBot);
        for (const gx of [-0.3, -0.1, 0.1, 0.3]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.38), gunmetalMat);
          bar.position.set(gx, 0, 1.72);
          gfGroup.add(bar);
        }
        const gfOuter = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, 0.06), carbonMat);
        gfOuter.position.set(0, 0, 1.92);
        gfGroup.add(gfOuter);

        // Cold-gas RCS thruster pod offset 60° from grid-fins
        const rcsPod = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.46, 0.28, 0.05, 2), glossyWhiteMat);
        rcsPod.position.set(Math.sin(Math.PI / 3) * 1.36, 0.12, Math.cos(Math.PI / 3) * 1.36);
        rcsPod.rotation.y = Math.PI / 3;
        gfGroup.add(rcsPod);

        rocketHullGroup.add(gfGroup);
      }

      // 4d. Stage 2 Sculpted Payload Fairing & Marathon Avionics Shroud (y = 11.65..17.55m)
      const fairingSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.3, 0.62, 24), carbonMat);
      fairingSkirt.position.set(0, 11.96, 0);
      fairingSkirt.castShadow = true;
      rocketHullGroup.add(fairingSkirt);

      const fairingBarrel = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 2.25, 24), rocketFairingMat);
      fairingBarrel.position.set(0, 13.38, 0);
      fairingBarrel.castShadow = true;
      fairingBarrel.receiveShadow = true;
      rocketHullGroup.add(fairingBarrel);

      // Sleek tapered aerodynamic ogive nosecone
      const noseProfile: THREE.Vector2[] = [
        new THREE.Vector2(1.48, 14.48),
        new THREE.Vector2(1.42, 14.95),
        new THREE.Vector2(1.18, 15.62),
        new THREE.Vector2(0.84, 16.32),
        new THREE.Vector2(0.46, 16.95),
        new THREE.Vector2(0.22, 17.42),
        new THREE.Vector2(0.02, 17.55),
      ];
      const noseCone = new THREE.Mesh(new THREE.LatheGeometry(noseProfile, 24), glossyWhiteMat);
      noseCone.castShadow = true;
      noseCone.receiveShadow = true;
      rocketHullGroup.add(noseCone);

      // Matte-carbon & crimson aerodynamic nose cap + 3 wrap-around Obsidian Avionics Visor Slits!
      const noseCap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.05, 18), carbonMat);
      noseCap.position.set(0, 17.42, 0);
      noseCap.castShadow = true;
      rocketHullGroup.add(noseCap);
      const noseCrimsonRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 24), glossyCrimsonMat);
      noseCrimsonRing.rotation.x = Math.PI / 2;
      noseCrimsonRing.position.set(0, 16.82, 0);
      rocketHullGroup.add(noseCrimsonRing);

      for (let vi = 0; vi < 3; vi++) {
        const va = vi * ((Math.PI * 2) / 3);
        const visorGroup = new THREE.Group();
        visorGroup.rotation.y = va;

        // Tinted obsidian sensor slit & Bio-Teal holographic telemetry optic bar
        const visorFrame = new THREE.Mesh(
          new THREE.CylinderGeometry(1.44, 1.5, 0.56, 10, 1, false, -0.44, 0.88),
          obsidianVisorMat
        );
        visorFrame.position.set(0, 14.72, 0);
        visorGroup.add(visorFrame);
        const visorOptic = new THREE.Mesh(
          new THREE.CylinderGeometry(1.47, 1.51, 0.12, 10, 1, false, -0.34, 0.68),
          tealGlowMat
        );
        visorOptic.position.set(0, 14.72, 0);
        visorGroup.add(visorOptic);

        // Vertical carbon fairing latch rib
        const latchRib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.38, 0.16), carbonMat);
        latchRib.position.set(0, 13.38, 1.48);
        visorGroup.add(latchRib);
        const latchClamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.2), orangeBodyMat);
        latchClamp.position.set(0, 12.6, 1.5);
        visorGroup.add(latchClamp);

        rocketHullGroup.add(visorGroup);
      }

      // 4e. Machined Chrome Orbital Telemetry Pitot Spire & Pulsing Acid-Lime Beacon (y = 17.9..19.15m)
      const pitotBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.45, 12), chromeMat);
      pitotBase.position.set(0, 18.02, 0);
      rocketHullGroup.add(pitotBase);
      const pitotNeedle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.085, 0.88, 10), chromeMat);
      pitotNeedle.position.set(0, 18.62, 0);
      rocketHullGroup.add(pitotNeedle);
      const pitotRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 6, 16), glossyCrimsonMat);
      pitotRing.rotation.x = Math.PI / 2;
      pitotRing.position.set(0, 18.35, 0);
      rocketHullGroup.add(pitotRing);
      const noseBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), noseBeaconMat);
      noseBeacon.position.set(0, 19.1, 0);
      rocketHullGroup.add(noseBeacon);

      // Batch static rocket hull geometry by material (keeps the entire multi-stage rocket ultra-light on draw calls!)
      optimizeStaticGroup(rocketHullGroup, false);
      rocketGroup.add(rocketHullGroup);

      // 4f. 3 Deployable Articulated Hydraulic Landing Legs (0°, 120°, 240° — fold flush upward in flight!)
      const landingLegPivots: THREE.Group[] = [];
      for (let li = 0; li < 3; li++) {
        const la = li * ((Math.PI * 2) / 3);
        const legAnchor = new THREE.Group();
        legAnchor.position.set(Math.sin(la) * 1.42, 4.95, Math.cos(la) * 1.42);
        legAnchor.rotation.y = la;

        const legPivot = new THREE.Group();
        // Primary sloped A-frame carbon/white landing strut reaching down to y = 2.93m (r = 2.38m)
        const mainStrut = new THREE.Mesh(createRoundedBoxGeometry(0.28, 2.2, 0.24, 0.04, 2), carbonMat);
        mainStrut.position.set(0, -0.96, 0.48);
        mainStrut.rotation.x = -0.46;
        mainStrut.castShadow = true;
        legPivot.add(mainStrut);

        const whiteArmor = new THREE.Mesh(createRoundedBoxGeometry(0.32, 1.05, 0.16, 0.04, 2), glossyWhiteMat);
        whiteArmor.position.set(0, -0.62, 0.39);
        whiteArmor.rotation.x = -0.46;
        legPivot.add(whiteArmor);

        const pistonStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.38, 8), chromeMat);
        pistonStrut.position.set(0, -1.24, 0.3);
        pistonStrut.rotation.x = -0.78;
        legPivot.add(pistonStrut);

        const kneeJoint = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.26), orangeBodyMat);
        kneeJoint.position.set(0, -1.04, 0.52);
        legPivot.add(kneeJoint);

        // Broad chamfered carbon footpad resting cleanly on the launch deck blast ring
        const footPad = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.14, 0.82, 0.04, 2), darkSteelMat);
        footPad.position.set(0, -1.96, 0.96);
        footPad.castShadow = true;
        legPivot.add(footPad);
        const footStripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.18), glossyLimeMat);
        footStripe.position.set(0, -1.89, 1.24);
        legPivot.add(footStripe);

        legAnchor.add(legPivot);
        rocketGroup.add(legAnchor);
        landingLegPivots.push(legPivot);
      }

      // 4g. Multi-Layered Fiery Mach-Diamond Exhaust Plume & Dynamic Thrust Light (child of rocketGroup!)
      const plumeGroup = new THREE.Group();
      plumeGroup.position.set(0, 3.05, 0);
      plumeGroup.visible = false;

      const plumeInnerGeo = new THREE.ConeGeometry(0.92, 10.5, 16, 1, true);
      plumeInnerGeo.rotateX(Math.PI);
      plumeInnerGeo.translate(0, -5.25, 0);
      const plumeInner = new THREE.Mesh(
        plumeInnerGeo,
        new THREE.MeshBasicMaterial({
          color: '#fff7d6',
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      plumeGroup.add(plumeInner);

      const plumeOuterGeo = new THREE.ConeGeometry(1.55, 17.5, 18, 1, true);
      plumeOuterGeo.rotateX(Math.PI);
      plumeOuterGeo.translate(0, -8.75, 0);
      const plumeOuter = new THREE.Mesh(
        plumeOuterGeo,
        new THREE.MeshBasicMaterial({
          color: '#ff7b1c',
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      plumeGroup.add(plumeOuter);

      const plumeHaloGeo = new THREE.ConeGeometry(2.25, 22.0, 18, 1, true);
      plumeHaloGeo.rotateX(Math.PI);
      plumeHaloGeo.translate(0, -11.0, 0);
      const plumeHalo = new THREE.Mesh(
        plumeHaloGeo,
        new THREE.MeshBasicMaterial({
          color: MARATHON_PALETTE.crimson,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      plumeGroup.add(plumeHalo);

      // Luminous Mach-diamond shock discs inside the exhaust jet
      for (const [my, mr] of [
        [-2.2, 0.76],
        [-4.9, 0.58],
        [-7.6, 0.4],
      ]) {
        const mach = new THREE.Mesh(
          new THREE.SphereGeometry(mr, 10, 8),
          new THREE.MeshBasicMaterial({
            color: '#fffbeb',
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        mach.scale.set(1, 1.65, 1);
        mach.position.set(0, my, 0);
        plumeGroup.add(mach);
      }
      rocketGroup.add(plumeGroup);

      // Fiery exhaust PointLight moving with the rocket to illuminate the pad & entire valley during burn
      const thrustLight = new THREE.PointLight('#ff8a2b', 0, 180, 1.45);
      thrustLight.position.set(0, 1.6, 0);
      rocketGroup.add(thrustLight);

      // Disable frustum culling on rocket meshes so you can watch it soar 1,350m straight into orbit!
      rocketGroup.traverse((child) => {
        child.frustumCulled = false;
      });
      group.add(rocketGroup);

      // --- 5. PAD BLAST-DEFLECTOR STEAM CLOUD & 320m ORBITAL GUIDANCE BEAM ---
      const blastCloudGroup = new THREE.Group();
      blastCloudGroup.userData.dynamic = true;
      blastCloudGroup.position.set(capCenterX, deckH + blastRingH + 0.1, capCenterZ);
      blastCloudGroup.scale.setScalar(2.35);
      blastCloudGroup.visible = false;

      const blastDiscMat = new THREE.MeshBasicMaterial({
        color: '#ff9e2c',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const blastDisc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 24), blastDiscMat);
      blastDisc.rotation.x = -Math.PI / 2;
      blastDisc.position.y = 0.04;
      blastCloudGroup.add(blastDisc);

      const blastPuffs: Array<{ mesh: THREE.Mesh; angle: number; baseR: number; phase: number }> = [];
      const puffGeo = new THREE.DodecahedronGeometry(1.15, 1);
      for (let pi = 0; pi < 10; pi++) {
        const angle = (pi / 10) * Math.PI * 2 + (pi % 2) * 0.2;
        const puffMat = new THREE.MeshBasicMaterial({
          color: pi % 3 === 0 ? '#ffd7a8' : '#e2e8f0',
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const puffMesh = new THREE.Mesh(puffGeo, puffMat);
        puffMesh.frustumCulled = false;
        blastCloudGroup.add(puffMesh);
        blastPuffs.push({
          mesh: puffMesh,
          angle,
          baseR: 1.55 + (pi % 3) * 0.45,
          phase: pi / 10,
        });
      }
      blastCloudGroup.traverse((child) => {
        child.frustumCulled = false;
      });
      group.add(blastCloudGroup);

      // Translucent luminous Orbital Guidance Beam soaring 320m into orbit (dynamically tinted by mission phase!)
      const skyBeamMat = new THREE.MeshBasicMaterial({
        color: MARATHON_PALETTE.bioTeal,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      });
      const skyBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.85, 320, 16, 1, true), skyBeamMat);
      skyBeam.userData.dynamic = true;
      skyBeam.frustumCulled = false;
      skyBeam.position.set(capCenterX, 194.0, capCenterZ);
      group.add(skyBeam);

      // Expose full animated rig to syncState()
      group.userData.orbitalRocketRig = {
        rocketGroup,
        baseX: capCenterX,
        baseY: rocketBaseY,
        baseZ: capCenterZ,
        clampPivots,
        landingLegPivots,
        plumeGroup,
        plumeInner,
        plumeOuter,
        plumeHalo,
        engineGlowMat,
        noseBeaconMat,
        thrustLight,
        blastCloudGroup,
        blastPuffs,
        blastDiscMat,
        skyBeam,
        skyBeamMat,
      };

      // --- 6. FOUR UPPER REAR-DECK ORANGE CARGO HOPPERS (aligned with rear belt intakes lx = 3..6 -> x = 6,8,10,12) ---
      for (const inX of [6.0, 8.0, 10.0, 12.0]) {
        addRounded(1.62, 1.25, 1.75, 0.12, inX, deckH + 0.62, 17.75, orangeBodyMat);
        addBox(1.26, 0.32, 1.38, inX, deckH + 1.18, 17.75, rubberHoseMat);
      }

      // Thick dark cargo-feed riser conduits connecting all 4 rear deck hoppers into the blast pedestal
      for (const inX of [6.0, 8.0, 10.0, 12.0]) {
        addTube(
          [
            new THREE.Vector3(inX, deckH + 0.5, 16.95),
            new THREE.Vector3(inX, deckH + 0.5, 15.8),
            new THREE.Vector3(inX, deckH + 0.85, 14.6),
          ],
          0.26,
          gunmetalMat,
          14
        );
      }

      // High-visibility status LED bar on the front launch deck cornice
      const dconLed = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.26, 0.2),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.bioTeal,
          emissive: MARATHON_PALETTE.bioTeal,
          emissiveIntensity: 1.6,
          roughness: 0.2,
        })
      );
      dconLed.position.set(cx, deckH - 0.18, -0.34);
      group.add(dconLed);
      led = dconLed;
    } else if (type === 'sink') {
      // =========================================================================
      // 5.2 BLACK MARKET DECONSTRUCTOR (BM-09) — ~6.5m tall, 5.5m wide, 6.5m long (3x3 footprint)
      // Local X: [-1.0..+5.0] (cx = +2.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // Gritty heavy-duty matte-carbon & chalk-white crusher bunker with exposed
      // tilted armored shredder hopper revealing massive spinning brushed-steel
      // grinder teeth (`animPart`), chunky bubbly crimson-and-black side hopper shroud,
      // diagonal black/lime warning stripes, sleek glowing orange Syndicate Scrip
      // printer kiosk terminal built into the front flank, rooftop power mast (6.52m),
      // and 1 flush rear orange belt INPUT chute (lx=1 -> x=2.0, z=+5.005).
      // =========================================================================
      const cz = 2.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1a1f27', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.18, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.28, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.4,
        roughness: 0.22,
      });
      const kioskScreenMat = new THREE.MeshStandardMaterial({
        color: '#fdba74',
        emissive: '#f97316',
        emissiveIntensity: 1.45,
        roughness: 0.18,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#67e8f9',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 16) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. BOXY MATTE-CARBON & CHALK-WHITE CRUSHER BUNKER (y = 0 .. 4.82m) ---
      addRounded(4.96, 0.34, 5.75, 0.1, cx, 0.17, cz + 0.08, darkSteelMat);
      addRounded(4.56, 4.46, 5.58, 0.16, cx - 0.1, 2.52, cz + 0.14, carbonMat);

      // Bold chalk-white vertical front armored corner pillars (matching Page 29!)
      for (const px of [-0.42, 4.22]) {
        addRounded(0.46, 4.66, 0.54, 0.1, px, 2.48, -0.58, glossyWhiteMat);
        // Vertical black/acid-lime hazard warning stripe bands along outer front pillars
        const vHazTex = createHazardChevronTexture(MARATHON_PALETTE.carbon, MARATHON_PALETTE.acidLime);
        vHazTex.wrapS = THREE.RepeatWrapping;
        vHazTex.wrapT = THREE.RepeatWrapping;
        vHazTex.repeat.set(1, 3);
        const vHazMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.28, 3.85),
          new THREE.MeshStandardMaterial({ map: vHazTex, roughness: 0.35 })
        );
        vHazMesh.position.set(px, 2.5, -0.86);
        vHazMesh.rotation.y = Math.PI;
        group.add(vHazMesh);
      }

      // Bold upper front fascia banner ("BM-09 / TRAXUS // DECON" + acid-lime hazard stripes!)
      const bmFrontTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'BM-09',
        subcode: 'TRAXUS // DECON',
        leftPlus: false,
        hazardRight: true,
        dotCluster: false,
        width: 1024,
        height: 256,
      });
      const bmFrontMat = new THREE.MeshStandardMaterial({ map: bmFrontTex, roughness: 0.34, metalness: 0.2 });
      const bmFrontSign = new THREE.Mesh(new THREE.PlaneGeometry(4.05, 1.05), bmFrontMat);
      bmFrontSign.position.set(cx - 0.1, 4.02, -0.66);
      bmFrontSign.rotation.y = Math.PI;
      group.add(bmFrontSign);
      // Acid-lime divider bar right under the BM-09 headline
      addBox(4.05, 0.14, 0.08, cx - 0.1, 3.44, -0.66, glossyLimeMat);

      // Recessed lower-front hydraulic compartment with twin bubbly Acid-Lime accumulator canisters (Page 29!)
      addBox(1.85, 1.48, 0.42, 2.75, 1.32, -0.52, darkSteelMat);
      for (const hx of [2.32, 3.16]) {
        const canister = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.68, 8, 14), glossyLimeMat);
        canister.position.set(hx, 1.32, -0.58);
        canister.castShadow = true;
        group.add(canister);
      }
      // Horizontal bubbly acid-lime lower tank tucked along the right lower flank
      const sideCyl = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.96, 8, 14), glossyLimeMat);
      sideCyl.rotation.x = Math.PI / 2;
      sideCyl.position.set(4.32, 0.72, 1.05);
      sideCyl.castShadow = true;
      group.add(sideCyl);

      // --- 2. SLEEK GLOWING ORANGE SYNDICATE SCRIP PRINTER KIOSK TERMINAL (Front-Left Flank) ---
      const kioskX = 0.75;
      addRounded(1.42, 2.55, 0.48, 0.1, kioskX, 1.72, -0.68, orangeBodyMat);
      // Recessed dark terminal screen bay + glowing amber touch screen + cyan print confirmation slot
      addBox(1.06, 1.38, 0.24, kioskX, 2.15, -0.86, darkSteelMat);
      addBox(0.84, 0.88, 0.08, kioskX, 2.32, -0.96, kioskScreenMat);
      addBox(0.76, 0.18, 0.12, kioskX, 1.66, -0.94, cyanGlowMat);
      // Brushed-steel scrip dispenser tray & lower drop chute
      addBox(0.92, 0.12, 0.32, kioskX, 1.32, -0.96, chromeMat);
      addBox(0.96, 0.56, 0.18, kioskX, 0.86, -0.86, darkSteelMat);

      // --- 3. EXPOSED TILTED ARMORED SHREDDER HOPPER WITH MASSIVE SPINNING GRINDER TEETH (y = 4.6..6.5m) ---
      const hopperGroup = new THREE.Group();
      hopperGroup.position.set(cx - 0.1, 5.45, 1.35);
      hopperGroup.rotation.x = 0.22; // Tilted slightly forward so you can clearly see the spinning steel jaws!

      // Heavy dark-steel open trapezoidal crusher funnel walls
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.85, 0.24), darkSteelMat);
      backWall.position.set(0, 0.28, 1.25);
      backWall.rotation.x = 0.26;
      backWall.castShadow = true;
      hopperGroup.add(backWall);
      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.15, 0.22), darkSteelMat);
      frontWall.position.set(0, -0.05, -1.18);
      frontWall.rotation.x = -0.22;
      frontWall.castShadow = true;
      hopperGroup.add(frontWall);
      for (const sx of [-1.72, 1.72]) {
        const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.72, 2.65), darkSteelMat);
        sWall.position.set(sx, 0.18, 0.02);
        sWall.castShadow = true;
        hopperGroup.add(sWall);
      }
      // Flared matte-carbon hopper top rim lip reaching ~6.5m!
      const topLipF = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.18, 0.28), gunmetalMat);
      topLipF.position.set(0, 0.52, -1.35);
      hopperGroup.add(topLipF);
      const topLipB = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.22, 0.28), gunmetalMat);
      topLipB.position.set(0, 1.15, 1.48);
      hopperGroup.add(topLipB);
      // Dark shredder throat abyss beneath jaws
      const throatFloor = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.2, 2.2), rubberHoseMat);
      throatFloor.position.set(0, -0.58, 0);
      hopperGroup.add(throatFloor);
      group.add(hopperGroup);

      // Massive Spinning Brushed-Steel Grinder Tooth Drum (`animPart` spins around X via renderer.ts line 1051!)
      const grinderGroup = new THREE.Group();
      grinderGroup.position.set(cx - 0.1, 5.28, 1.25);
      const mainAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 3.35, 14), gunmetalMat);
      mainAxle.rotation.z = Math.PI / 2;
      grinderGroup.add(mainAxle);
      for (let ti = 0; ti < 7; ti++) {
        const tx = -1.32 + ti * 0.44;
        for (let b = 0; b < 4; b++) {
          const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.08, 0.22), chromeMat);
          tooth.position.x = tx;
          tooth.rotation.x = (b * Math.PI) / 4 + ti * 0.28;
          tooth.castShadow = true;
          grinderGroup.add(tooth);
        }
      }
      group.add(grinderGroup);
      animPart = grinderGroup;

      // Secondary counter-positioned static anvil teeth bar gripping across the front lip
      for (let ti = 0; ti < 7; ti++) {
        addBox(0.14, 0.42, 0.36, cx - 1.42 + ti * 0.44, 5.12, 0.48, gunmetalMat, 0.35, 0, 0);
      }

      // --- 4. CHUNKY BUBBLY ROUNDED CRIMSON-AND-BLACK SIDE HOPPER SHROUD (Right Flank +X) ---
      addRounded(1.28, 1.75, 2.35, 0.36, 4.28, 3.68, 1.65, glossyCrimsonMat);
      addRounded(1.24, 1.72, 1.45, 0.32, 4.28, 3.68, 3.35, darkSteelMat);
      const crimCap = new THREE.Mesh(createRoundedBoxGeometry(1.26, 1.72, 0.42, 0.14, 3), glossyCrimsonMat);
      crimCap.position.set(4.28, 3.68, 4.12);
      group.add(crimCap);
      const sideCrimTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.crimson,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.carbon,
        code: 'BM-09',
        subcode: 'TRAXUS // DECON',
        hazardRight: true,
        width: 512,
        height: 256,
      });
      const sideCrimSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.72, 0.86),
        new THREE.MeshStandardMaterial({ map: sideCrimTex, roughness: 0.24 })
      );
      sideCrimSign.position.set(4.93, 3.68, 1.55);
      sideCrimSign.rotation.y = Math.PI / 2;
      group.add(sideCrimSign);

      // Thick ribbed black corrugated vacuum conduits sweeping from crimson shroud into lower bunker
      addTube(
        [
          new THREE.Vector3(4.32, 2.85, 0.95),
          new THREE.Vector3(4.78, 2.15, 0.95),
          new THREE.Vector3(4.55, 1.65, 2.05),
          new THREE.Vector3(4.1, 1.55, 2.35),
        ],
        0.2,
        rubberHoseMat,
        18
      );

      // --- 5. ROOFTOP INSULATED POWER MAST (local cx-1.65, cz+1.45 -> x=0.35, z=3.45, y=6.52m) ---
      const pmX = cx - 1.65;
      const pmZ = cz + 1.45;
      const pmCol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.72, 8), gunmetalMat);
      pmCol.position.set(pmX, 5.62, pmZ);
      group.add(pmCol);
      for (const ry of [6.05, 6.24]) {
        const cer = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12), glossyWhiteMat);
        cer.position.set(pmX, ry, pmZ);
        group.add(cer);
      }
      const pmOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), orangeGlowMat);
      pmOrb.position.set(pmX, 6.52, pmZ);
      group.add(pmOrb);

      // --- 6. STANDARDIZED REAR BELT INPUT MOUTHPIECE (mounted automatically from BUILDING_PORTS) ---

      // High-visibility status LED bar on front bunker brow
      const bmLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.16, 0.12),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.55,
          roughness: 0.2,
        })
      );
      bmLed.position.set(cx - 0.1, 4.72, -0.66);
      group.add(bmLed);
      led = bmLed;
    } else if (type === 'shell_armory') {
      // =========================================================================
      // 5.3 RUNNER SHELL ARMORY (SA-04) — ~4m tall, 4.5m wide, 3.5m deep (3x2 footprint)
      // Local X: [-1.0..+5.0] (cx = +2.0), Local Z: [-1.0..+3.0] (cz = +1.0)
      // Clean architectural matte-carbon & chalk-white walk-up workbench canopy
      // crowned by a chunky bubbly rounded Hot-Magenta & Cobalt-Blue overhead hood
      // ("SA-04 / + ARACHNE // ARMORY"), illuminated recessed horizontal holographic
      // weapon/tool display bay with sculpted sci-fi rifle centerpiece & articulated
      // micro-caliper arms, glowing touch-display console screen, bubbly pink/blue
      // lower corner bumpers, and neat modular ammo/gear drawers below.
      // =========================================================================
      const cz = 1.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1a1f27', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.16, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.16, metalness: 0.1 });
      const bayBacklightMat = new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        emissive: '#e0f2fe',
        emissiveIntensity: 1.25,
        roughness: 0.25,
      });
      const consoleGlowMat = new THREE.MeshStandardMaterial({
        color: '#67e8f9',
        emissive: '#06b6d4',
        emissiveIntensity: 1.5,
        roughness: 0.16,
      });
      const holoMagentaMat = new THREE.MeshStandardMaterial({
        color: '#f472b6',
        emissive: MARATHON_PALETTE.magenta,
        emissiveIntensity: 1.6,
        wireframe: true,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 14) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. ARCHITECTURAL MATTE-CARBON & CHALK-WHITE WALK-UP WORKBENCH CANOPY (4.4m W x 3.4m D x 4.0m H) ---
      // Base platform plinth (x: -0.22..+4.22, z: -0.68..+2.68)
      addRounded(4.42, 0.16, 3.36, 0.06, cx, 0.08, cz, darkSteelMat);
      // Solid rear wall bulkhead (z = +2.22..+2.68, y = 0.16..3.15m)
      addRounded(4.36, 3.0, 0.56, 0.1, cx, 1.66, 2.38, carbonMat);
      // Left & Right chalk-white & carbon C-frame canopy sidewalls framing the open front workbench bay!
      for (const sxSign of [-1, 1]) {
        const wx = cx + sxSign * 2.02;
        addRounded(0.36, 2.96, 2.86, 0.08, wx, 1.64, 0.96, glossyWhiteMat);
        // Dark carbon rear vertical rib & bolted side panel accent
        addBox(0.4, 2.86, 0.88, wx, 1.64, 2.1, carbonMat);
      }

      // Lower bubbly Hot-Magenta & Cobalt-Blue corner bolster guards framing both front feet (matching Page 30!)
      for (const sxSign of [-1, 1]) {
        const bx = cx + sxSign * 1.98;
        addRounded(0.56, 1.02, 0.92, 0.2, bx, 0.58, -0.08, glossyMagentaMat);
        addRounded(0.42, 0.96, 0.62, 0.16, bx - sxSign * 0.22, 0.54, -0.34, glossyCobaltMat);
      }

      // --- 2. WALK-UP WORKBENCH COUNTER, MODULAR AMMO/GEAR DRAWERS & GLOWING TOUCH CONSOLE ---
      // Brushed-steel workbench counter slab (y = 1.04m)
      addRounded(3.72, 0.14, 1.62, 0.04, cx, 1.04, 1.06, gunmetalMat);
      // Neat modular ammo/gear drawer pedestals tucked left & right beneath the counter
      for (const dx of [cx - 1.15, cx + 1.15]) {
        addRounded(1.06, 0.86, 1.38, 0.06, dx, 0.54, 1.12, darkSteelMat);
        for (let di = 0; di < 3; di++) {
          const dy = 0.28 + di * 0.26;
          addBox(0.88, 0.18, 0.08, dx, dy, 0.42, gunmetalMat);
          addBox(0.36, 0.04, 0.1, dx, dy + 0.02, 0.38, chromeMat);
        }
      }
      // Illuminated central knee-well gear storage cubby
      addBox(1.12, 0.68, 1.15, cx, 0.48, 1.25, carbonMat);
      addBox(0.88, 0.28, 0.12, cx, 0.34, 0.82, glossyCobaltMat);

      // Angled Glowing Multi-Pane Touch-Display Console Screen on the center workbench counter (z = 0.72)
      const consoleStand = addBox(0.32, 0.34, 0.24, cx, 1.24, 0.96, darkSteelMat);
      void consoleStand;
      addRounded(1.22, 0.66, 0.12, 0.04, cx, 1.46, 0.84, darkSteelMat);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.52, 0.06), consoleGlowMat);
      screen.position.set(cx, 1.46, 0.79);
      screen.rotation.x = -0.26;
      group.add(screen);
      // Tactical keyboard pad & precision status buttons on counter
      addBox(0.84, 0.06, 0.32, cx, 1.13, 0.52, carbonMat, 0.12, 0, 0);
      addBox(0.42, 0.14, 0.22, cx - 1.15, 1.18, 0.68, glossyMagentaMat);
      addBox(0.38, 0.14, 0.22, cx + 1.15, 1.18, 0.68, glossyCobaltMat);

      // --- 3. ILLUMINATED RECESSED HORIZONTAL WEAPON DISPLAY BAY + MICRO-CALIPER ARMS (y = 1.65..2.8m) ---
      // Recessed backlit chalk-white weapon display niche framed in glossy magenta interior trim
      addRounded(3.62, 1.16, 0.38, 0.08, cx, 2.24, 1.98, glossyMagentaMat);
      addBox(3.26, 0.84, 0.12, cx, 2.24, 1.84, bayBacklightMat);

      // Sculpted Centerpiece 3D Marathon Spike Carbine Rifle mounted horizontally inside the illuminated display bay!
      const rifleY = 2.26;
      const rifleZ = 1.66;
      addRounded(1.18, 0.2, 0.14, 0.04, cx - 0.05, rifleY, rifleZ, glossyCobaltMat); // Receiver body
      addRounded(0.54, 0.16, 0.12, 0.03, cx - 0.82, rifleY - 0.02, rifleZ, glossyMagentaMat); // Buttstock
      addBox(0.86, 0.08, 0.08, cx + 0.84, rifleY + 0.03, rifleZ, gunmetalMat); // Shrouded barrel
      addBox(0.18, 0.32, 0.1, cx + 0.16, rifleY - 0.2, rifleZ, glossyMagentaMat, 0, 0, 0.2); // Angled magazine
      addBox(0.38, 0.1, 0.1, cx - 0.02, rifleY + 0.15, rifleZ, darkSteelMat); // Optic rail
      addBox(0.14, 0.06, 0.08, cx + 0.32, rifleY + 0.15, rifleZ, consoleGlowMat); // Holographic sight lens

      // Twin articulated brushed-steel micro-caliper robotic assembly arms flanking the weapon bay!
      for (const sxSign of [-1, 1]) {
        const baseX = cx + sxSign * 1.44;
        addBox(0.18, 0.18, 0.18, baseX, 2.62, 1.72, darkSteelMat);
        addBox(0.1, 0.44, 0.1, baseX - sxSign * 0.16, 2.42, 1.64, chromeMat, 0, 0, sxSign * 0.42);
        addBox(0.08, 0.34, 0.08, baseX - sxSign * 0.36, 2.26, 1.58, gunmetalMat, 0, 0, -sxSign * 0.55);
      }

      // Floating rotating holographic wireframe reticle hovering subtly above the console (`animPart`)
      const holoGroup = new THREE.Group();
      holoGroup.position.set(cx, 2.26, 1.24);
      const holoRing = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), holoMagentaMat);
      holoGroup.add(holoRing);
      group.add(holoGroup);
      animPart = holoGroup;

      // --- 4. CHUNKY BUBBLY ROUNDED HOT-MAGENTA & COBALT-BLUE OVERHEAD FABRICATION HOOD (y = 2.95..4.05m) ---
      // Matte-carbon architectural fascia beam directly under the bubbly hood ("+ ARACHNE // ARMORY" + hazard stripes!)
      addRounded(4.42, 0.46, 2.96, 0.06, cx, 3.04, 0.94, carbonMat);
      const saHeaderTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        subcode: 'ARACHNE // ARMORY',
        leftPlus: true,
        hazardRight: true,
        width: 1024,
        height: 160,
      });
      const saHeaderSign = new THREE.Mesh(
        new THREE.PlaneGeometry(4.12, 0.38),
        new THREE.MeshStandardMaterial({ map: saHeaderTex, roughness: 0.34 })
      );
      saHeaderSign.position.set(cx, 3.04, -0.555);
      saHeaderSign.rotation.y = Math.PI;
      group.add(saHeaderSign);

      // Oversized chunky inflated glossy Hot-Magenta overhead canopy hood!
      addRounded(4.56, 0.84, 3.12, 0.32, cx, 3.62, 0.92, glossyMagentaMat);
      // Sculpted bubbly glossy Cobalt-Blue recessed central roof blister crowning the hood (Page 30!)
      addRounded(2.96, 0.52, 2.15, 0.22, cx + 0.18, 3.82, 0.62, glossyCobaltMat);

      // Crisp white "SA-04" stencil plaques on both sides of the Hot-Magenta overhead hood
      const saSideTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.magenta,
        fg: MARATHON_PALETTE.chalkWhite,
        code: 'SA-04',
        subcode: 'SHELL ARMORY',
        width: 512,
        height: 220,
      });
      const saSideMat = new THREE.MeshStandardMaterial({ map: saSideTex, roughness: 0.2 });
      const saLeftSign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.62), saSideMat);
      saLeftSign.position.set(cx - 2.295, 3.62, 0.85);
      saLeftSign.rotation.y = -Math.PI / 2;
      group.add(saLeftSign);
      const saRightSign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.62), saSideMat);
      saRightSign.position.set(cx + 2.295, 3.62, 0.85);
      saRightSign.rotation.y = Math.PI / 2;
      group.add(saRightSign);

      // Bundled black ribbed power cables looping cleanly beneath both canopy eaves (Page 30!)
      for (const sxSign of [-1, 1]) {
        for (const zOff of [-0.12, 0.12]) {
          addTube(
            [
              new THREE.Vector3(cx + sxSign * 1.82, 2.84, 0.55 + zOff),
              new THREE.Vector3(cx + sxSign * 1.56, 2.52, 0.55 + zOff),
              new THREE.Vector3(cx + sxSign * 1.32, 2.84, 0.55 + zOff),
            ],
            0.042,
            rubberHoseMat,
            12
          );
        }
      }

      // High-visibility status LED bar tucked cleanly under the front canopy overhang
      const saLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.1, 0.12),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.magenta,
          emissive: MARATHON_PALETTE.magenta,
          emissiveIntensity: 1.65,
          roughness: 0.2,
        })
      );
      saLed.position.set(cx, 2.78, -0.46);
      group.add(saLed);
      led = saLed;
    } else if (type === 'foundry') {
      // =========================================================================
      // 2.2 ALLOY CRUCIBLE (AC-16) — ~7.5m tall, 7m wide, 7m long (4x4 footprint)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+7.0] (cz = +3.0)
      // Wide twin-bay matte-black brutalist blast chassis holding two massive bubbly
      // rounded industrial-orange & dark-charcoal smelting drums tilted inward toward
      // a glowing central molten mixing hearth, bridged overhead by a crisp chalk-white
      // rectangular exhaust manifold with twin angled chimneys and an acid-lime catwalk.
      // 2 side-by-side orange INPUT chutes on back (lx=1, 2; z=+7.005) and 1 emerald-green
      // OUTPUT chute on front (lx=1; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.24, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.26, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.22, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.22, metalness: 0.08 });
      const moltenMat = new THREE.MeshStandardMaterial({
        color: '#ffb238',
        emissive: '#ff5200',
        emissiveIntensity: 1.95,
        roughness: 0.16,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.1 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Wide twin-bay matte-black brutalist blast chassis deck (7.3m x 2.15m x 7.3m centered at (3, y, 3))
      addBox(7.42, 0.22, 7.42, 3.0, 0.11, 3.0, gunmetalMat);
      const blastDeck = new THREE.Mesh(createRoundedBoxGeometry(7.28, 2.04, 7.28, 0.24, 3), carbonMat);
      blastDeck.position.set(3.0, 1.12, 3.0);
      blastDeck.castShadow = true;
      blastDeck.receiveShadow = true;
      group.add(blastDeck);

      // Iconic colorful vertical pill bumpers on the 4 corners (Bio-Teal front corners, Hot-Magenta rear corners — Page 9!)
      for (const sx of [-1, 1]) {
        const bx = 3.0 + sx * 3.56;
        const frontPill = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.92, 8, 16), glossyTealMat);
        frontPill.position.set(bx, 1.12, -0.45);
        frontPill.castShadow = true;
        group.add(frontPill);

        const rearPill = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.92, 8, 16), glossyMagentaMat);
        rearPill.position.set(bx, 1.12, 6.45);
        rearPill.castShadow = true;
        group.add(rearPill);
      }

      // Bold Industrial-Orange "AC-16 / TRAXUS // ALLOY" graphic stencil panels flanking the front OUTPUT chute
      const acOrangePanelTex = createMarathonBannerTexture({
        bg: '#f97316',
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'AC-16',
        subcode: 'TRAXUS // ALLOY',
        hazardRight: true,
        hazardRatio: 0.36,
        dotCluster: true,
        width: 768,
        height: 440,
      });
      // Front face (z = -0.65): orange plates on viewer's right (x = 0.28) and left (x = 4.68) around lx=1 (x=2.0) chute
      addDecal(1.85, 1.12, 0.28, 1.18, -0.652, Math.PI, acOrangePanelTex);
      addDecal(2.25, 1.12, 4.72, 1.18, -0.652, Math.PI, acOrangePanelTex);

      // 2. Twin sloped matte-black & chalk-white armored blast cradle walls flanking the open smelting bay (y = 2.0..5.55m)
      for (const sx of [-1, 1]) {
        const wx = 3.0 + sx * 3.16;
        // Main heavy side bastion wall
        addBox(0.92, 3.45, 5.25, wx, 3.82, 3.35, carbonMat);
        // Sloped crisp chalk-white diagonal front buttress rib (exact Page 9 framing!)
        addStrutBetween(
          new THREE.Vector3(wx, 2.08, -0.25),
          new THREE.Vector3(wx, 5.52, 1.25),
          0.34,
          0.42,
          glossyWhiteMat
        );
        // Orange graphic shield mounted on outer upper side bastions
        addDecal(2.35, 1.48, wx + sx * 0.468, 3.85, 3.35, sx > 0 ? Math.PI / 2 : -Math.PI / 2, acOrangePanelTex);
        // Flanking teal/magenta side status capsule accents on the bastion
        const sideTeal = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.86, 8, 14), glossyTealMat);
        sideTeal.position.set(wx + sx * 0.42, 3.35, 1.68);
        group.add(sideTeal);
        const sideMag = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.86, 8, 14), glossyMagentaMat);
        sideMag.position.set(wx + sx * 0.42, 3.35, 5.05);
        group.add(sideMag);
      }
      // Heavy rear blast shield closing the back of the smelting bay
      addBox(6.45, 3.45, 0.72, 3.0, 3.82, 5.82, carbonMat);

      // 3. Two Massive Bubbly Rounded Industrial-Orange & Dark-Charcoal Smelting Drums tilted inward (Page 9 centerpiece!)
      for (const sx of [-1, 1]) {
        const drumGroup = new THREE.Group();
        drumGroup.position.set(3.0 + sx * 1.48, 3.82, 3.05);
        drumGroup.rotation.z = sx * 0.28; // Tilted smoothly inward toward the central molten mixing hearth!
        drumGroup.rotation.x = 0.14;

        // Upper rounded glossy industrial-orange smelting dome
        const upperDome = new THREE.Mesh(new THREE.SphereGeometry(1.42, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), glossyOrangeMat);
        upperDome.castShadow = true;
        upperDome.receiveShadow = true;
        drumGroup.add(upperDome);

        // Thick equatorial molten-resistant collar ring
        const eqBand = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.24, 24), glossyWhiteMat);
        eqBand.position.y = -0.04;
        drumGroup.add(eqBand);

        // Lower brushed dark-charcoal crucible belly
        const lowerBelly = new THREE.Mesh(
          new THREE.SphereGeometry(1.4, 22, 16, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54),
          gunmetalMat
        );
        lowerBelly.castShadow = true;
        drumGroup.add(lowerBelly);

        // Bottom orange pour spout ring aimed toward center hearth
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.44, 0.42, 16), glossyOrangeMat);
        spout.position.y = -1.36;
        drumGroup.add(spout);

        group.add(drumGroup);

        // Heavy dark rubber fuel/blast conduit sweeping from drum belly down into the base deck
        const conduitCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(3.0 + sx * 2.15, 3.15, 2.35),
          new THREE.Vector3(3.0 + sx * 2.45, 2.48, 1.95),
          new THREE.Vector3(3.0 + sx * 2.08, 2.08, 1.65),
        ]);
        const conduit = new THREE.Mesh(new THREE.TubeGeometry(conduitCurve, 14, 0.11, 8, false), rubberHoseMat);
        conduit.castShadow = true;
        group.add(conduit);
      }

      // Glowing central molten mixing hearth pool & animated crucible stirrer ring
      const hearthRim = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.26, 20), gunmetalMat);
      hearthRim.position.set(3.0, 2.22, 2.45);
      group.add(hearthRim);
      const moltenPool = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.14, 20), moltenMat);
      moltenPool.position.set(3.0, 2.31, 2.45);
      group.add(moltenPool);

      const stirrer = new THREE.Group();
      stirrer.position.set(3.0, 2.48, 2.45);
      const stirRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.08, 8, 18), glossyOrangeMat);
      stirRing.rotation.x = Math.PI / 2;
      stirrer.add(stirRing);
      for (const a of [0, Math.PI / 2]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.12), chromeMat);
        bar.rotation.y = a;
        stirrer.add(bar);
      }
      group.add(stirrer);
      animPart = stirrer;

      // 4. Crisp Chalk-White overhead rectangular exhaust manifold with twin angled chimneys (y = 5.4..7.55m!)
      const manifold = new THREE.Mesh(createRoundedBoxGeometry(6.48, 1.08, 2.15, 0.18, 3), glossyWhiteMat);
      manifold.position.set(3.0, 6.08, 3.45);
      manifold.castShadow = true;
      manifold.receiveShadow = true;
      group.add(manifold);

      for (const sx of [-1, 1]) {
        const chimGroup = new THREE.Group();
        chimGroup.position.set(3.0 + sx * 1.48, 6.82, 3.65);
        chimGroup.rotation.z = sx * 0.26;
        chimGroup.rotation.x = 0.18;
        const chimPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, 1.48, 18), glossyWhiteMat);
        chimPipe.castShadow = true;
        chimGroup.add(chimPipe);
        const chimVoid = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 14), chuteInteriorMat);
        chimVoid.position.y = 0.68;
        chimGroup.add(chimVoid);
        group.add(chimGroup);
      }

      // Elevated Acid-Lime catwalk platform & tubular safety railings bridging the front roof brow (Page 9!)
      const cwY = 5.44;
      addBox(6.85, 0.16, 1.12, 3.0, cwY, 1.62, glossyLimeMat);
      addBox(6.65, 0.06, 0.96, 3.0, cwY + 0.1, 1.62, gunmetalMat);
      const railH = 0.96;
      for (const ry of [cwY + railH, cwY + railH * 0.52]) {
        addStrutBetween(new THREE.Vector3(-0.38, ry, 1.08), new THREE.Vector3(6.38, ry, 1.08), 0.06, 0.06, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(-0.38, ry, 1.08), new THREE.Vector3(-0.38, ry, 2.15), 0.06, 0.06, glossyLimeMat, true);
        // Right end left open as the ladder entry gate (ladder mounts cleanly at x = 6.46, z = 1.62)
      }
      for (const px of [-0.38, 1.3, 3.0, 4.7, 6.38]) {
        addBox(0.065, railH, 0.065, px, cwY + railH / 2 + 0.04, 1.08, glossyLimeMat);
      }

      // Insulated rooftop power terminal mast on left manifold corner (matches getPowerPinPos local (0.65, 7.56, 3.35))
      const pMastAc = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.96, 10), gunmetalMat);
      pMastAc.position.set(0.65, 7.05, 3.35);
      pMastAc.castShadow = true;
      group.add(pMastAc);
      const pCapAc = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), glossyOrangeMat);
      pCapAc.position.set(0.65, 7.56, 3.35);
      group.add(pCapAc);

      // 5. Dedicated Linear Conveyor Ports:
      //    2 side-by-side Orange INPUT chutes on back (lx=1, 2 -> x=2.0, 4.0; z=+7.005)
      // Standardized front/back belt mouthpieces are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front chalk-white manifold
      const acLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.12, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      acLed.position.set(3.0, 6.26, 2.36);
      group.add(acLed);
      led = acLed;
    } else if (type === 'fluid_extractor') {
      // =========================================================================
      // 1.4 FLUID EXTRACTOR (FE-02) — ~6.5m tall, 5m wide (3x3 centered footprint)
      // Amphibious NuCaloric hydro-pump floating on twin chunky inflated bio-teal
      // pontoon bladders, boxy matte-carbon & chalk-white pump deck with bubbly
      // hot-magenta & cobalt-blue side pods, horizontal pill-shaped bio-teal/white
      // pressure accumulator tank on top, curved acid-lime & black ribbed external
      // pipes, animated vertical reciprocating intake plunge cylinder, and front
      // flanged metallic PIPE OUTPUT nozzle with glowing cyan pressure ring.
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.3, metalness: 0.8 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.22, metalness: 0.06 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.22, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.22, metalness: 0.1 });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.18,
        metalness: 0.12,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.14 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Twin chunky inflated bio-teal rounded pontoon bladders (width ~4.9m, y = 0..1.52m)
      for (const sx of [-1, 1]) {
        const px = sx * 1.66;
        const pontoon = new THREE.Mesh(new THREE.CapsuleGeometry(0.76, 3.22, 12, 22), glossyTealMat);
        pontoon.rotation.x = Math.PI / 2;
        pontoon.position.set(px, 0.76, 0.12);
        pontoon.castShadow = true;
        pontoon.receiveShadow = true;
        group.add(pontoon);

        // Heavy matte-carbon pontoon cinch straps & deck cradles
        for (const sz of [-1.15, 0.12, 1.38]) {
          const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.16, 20), carbonMat);
          strap.rotation.x = Math.PI / 2;
          strap.position.set(px, 0.76, sz);
          group.add(strap);
          addBox(0.95, 0.42, 0.24, sx * 1.38, 1.48, sz, carbonMat);
        }
      }

      // Cross-hull structural deck bridge uniting both pontoons
      addBox(3.52, 0.36, 3.68, 0, 1.68, 0.12, carbonMat);

      // 2. Boxy matte-carbon pump deck + crisp chalk-white vertical structural spine collar (Page 6!)
      const mainHull = new THREE.Mesh(createRoundedBoxGeometry(3.48, 2.86, 3.66, 0.24, 3), carbonMat);
      mainHull.position.set(0, 3.16, 0.12);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      group.add(mainHull);

      // Iconic chalk-white beveled structural spine rib wrapping over the mid-front hull
      const whiteSpine = new THREE.Mesh(createRoundedBoxGeometry(3.74, 3.02, 0.92, 0.22, 4), glossyWhiteMat);
      whiteSpine.position.set(0, 3.16, -0.78);
      whiteSpine.castShadow = true;
      whiteSpine.receiveShadow = true;
      group.add(whiteSpine);

      // Front rounded matte-carbon turbine nose projecting cleanly from the white spine
      const frontNose = new THREE.Mesh(createRoundedBoxGeometry(2.58, 2.48, 1.04, 0.22, 4), carbonMat);
      frontNose.position.set(0, 3.06, -1.66);
      frontNose.castShadow = true;
      frontNose.receiveShadow = true;
      group.add(frontNose);

      // Front nose "FE-02" stencil header + iconic circular turbine pressure bezel with glowing cyan ring
      const feFrontHeader = createMarathonBannerTexture({
        code: 'FE-02',
        dotCluster: true,
        width: 768,
        height: 240,
      });
      addDecal(2.14, 0.62, 0, 3.9, -2.188, Math.PI, feFrontHeader);

      const upperFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.36, 20), gunmetalMat);
      upperFlange.rotation.x = Math.PI / 2;
      upperFlange.position.set(0, 2.82, -2.22);
      upperFlange.castShadow = true;
      group.add(upperFlange);

      const upperBore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.38, 16), chuteInteriorMat);
      upperBore.rotation.x = Math.PI / 2;
      upperBore.position.set(0, 2.82, -2.28);
      group.add(upperBore);

      const upperCyanRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.068, 10, 20), cyanGlowMat);
      upperCyanRing.position.set(0, 2.82, -2.41);
      group.add(upperCyanRing);

      // Side flanks: "FE-02 / NUCALORIC // HYDRO" header + bubbly hot-magenta & cobalt-blue modules (Page 6!)
      const feSideHeader = createMarathonBannerTexture({
        code: 'FE-02',
        subcode: 'NUCALORIC // HYDRO',
        width: 768,
        height: 300,
      });
      const feMagentaDecal = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.magenta,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        leftPlus: true,
        hazardRight: true,
        hazardRatio: 0.72,
        width: 768,
        height: 320,
      });

      for (const sx of [-1, 1]) {
        const rotSide = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        addDecal(2.05, 0.76, sx * 1.75, 4.02, 0.74, rotSide, feSideHeader);

        // Chunky bubbly hot-magenta/crimson polymer module on mid-flank
        const magPod = new THREE.Mesh(createRoundedBoxGeometry(0.48, 1.24, 2.18, 0.18, 4), glossyMagentaMat);
        magPod.position.set(sx * 1.76, 2.88, 0.76);
        magPod.castShadow = true;
        magPod.receiveShadow = true;
        group.add(magPod);
        addDecal(1.88, 0.88, sx * 2.008, 2.88, 0.76, rotSide, feMagentaDecal);

        // Chunky bubbly cobalt-blue lower module tucked underneath
        const cobPod = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.64, 1.24, 0.15, 4), glossyCobaltMat);
        cobPod.position.set(sx * 1.72, 1.94, 1.15);
        cobPod.castShadow = true;
        group.add(cobPod);

        // Thick curved Acid-Lime & Black ribbed external pipes wrapping the chassis (Page 6 signature!)
        const limePipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 1.56, 3.84, -0.35),
          new THREE.Vector3(sx * 2.16, 3.86, -0.22),
          new THREE.Vector3(sx * 2.18, 3.86, 1.78),
          new THREE.Vector3(sx * 2.18, 2.06, 1.78),
          new THREE.Vector3(sx * 2.16, 1.72, 0.15),
          new THREE.Vector3(sx * 1.52, 1.72, -0.58),
        ]);
        const limePipe = new THREE.Mesh(new THREE.TubeGeometry(limePipeCurve, 26, 0.115, 10, false), glossyLimeMat);
        limePipe.castShadow = true;
        group.add(limePipe);

        const blackHoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 2.02, 3.74, -0.68),
          new THREE.Vector3(sx * 2.26, 2.85, -0.58),
          new THREE.Vector3(sx * 2.22, 1.96, 0.05),
          new THREE.Vector3(sx * 2.16, 2.12, 0.78),
          new THREE.Vector3(sx * 2.05, 3.36, 0.92),
          new THREE.Vector3(sx * 1.64, 3.68, 1.05),
        ]);
        const blackHose = new THREE.Mesh(new THREE.TubeGeometry(blackHoseCurve, 24, 0.125, 10, false), rubberHoseMat);
        blackHose.castShadow = true;
        group.add(blackHose);
      }

      // 3. Bold bubbly horizontal pill-shaped Bio-Teal & Chalk-White pressure accumulator tank on top (y = 4.65..6.48m)
      const topTank = new THREE.Group();
      topTank.position.set(0, 5.56, 0.18);
      // Center glossy chalk-white cylinder band
      const tankCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.48, 22), glossyWhiteMat);
      tankCenter.rotation.x = Math.PI / 2;
      tankCenter.castShadow = true;
      tankCenter.receiveShadow = true;
      topTank.add(tankCenter);
      // Front & rear glossy bio-teal rounded pillow end-caps
      for (const sz of [-1, 1]) {
        const endCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.48, 22), glossyTealMat);
        endCyl.rotation.x = Math.PI / 2;
        endCyl.position.z = sz * 0.98;
        endCyl.castShadow = true;
        topTank.add(endCyl);

        const endDome = new THREE.Mesh(new THREE.SphereGeometry(0.9, 22, 14), glossyTealMat);
        endDome.position.z = sz * 1.22;
        endDome.castShadow = true;
        topTank.add(endDome);

        // Dark structural mounting saddle bolting tank to roof
        addBox(1.52, 0.56, 0.34, 0, -0.78, sz * 0.78, carbonMat, topTank);
      }
      group.add(topTank);

      // Insulated rooftop power terminal mast on rear-left deck (matches getPowerPinPos y = 6.52)
      const pMastFe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 1.88, 10), gunmetalMat);
      pMastFe.position.set(-1.25, 5.48, 1.38);
      pMastFe.castShadow = true;
      group.add(pMastFe);
      const pInsFe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), glossyWhiteMat);
      pInsFe.position.set(-1.25, 6.36, 1.38);
      group.add(pInsFe);
      const pCapFe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), cyanGlowMat);
      pCapFe.position.set(-1.25, 6.52, 1.38);
      group.add(pCapFe);

      // 4. Vertical reciprocating intake plunge cylinder going straight down into water (animated!)
      const plungeSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 1.32, 16), gunmetalMat);
      plungeSleeve.position.set(0, 1.24, -0.22);
      plungeSleeve.castShadow = true;
      group.add(plungeSleeve);

      const plungePistonGroup = new THREE.Group();
      plungePistonGroup.position.set(0, 1.12, -0.22);
      const pistonShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.72, 16), chromeMat);
      pistonShaft.castShadow = true;
      plungePistonGroup.add(pistonShaft);
      const pistonCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), carbonMat);
      pistonCollar.position.y = -0.35;
      plungePistonGroup.add(pistonCollar);
      const pistonGlow = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 16), cyanGlowMat);
      pistonGlow.rotation.x = Math.PI / 2;
      pistonGlow.position.y = -0.15;
      plungePistonGroup.add(pistonGlow);
      group.add(plungePistonGroup);
      animPart = plungePistonGroup;

      // 5. Internal drop conduit feeding into the standardized front PIPE OUTPUT socket (y = 0.72m, mounted via BUILDING_PORTS)
      const dropPipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 2.55, -2.02),
        new THREE.Vector3(0, 1.52, -2.28),
        new THREE.Vector3(0, 0.78, -2.36),
        new THREE.Vector3(0, 0.72, -2.52),
      ]);
      const dropPipe = new THREE.Mesh(new THREE.TubeGeometry(dropPipeCurve, 16, 0.24, 14, false), gunmetalMat);
      dropPipe.castShadow = true;
      group.add(dropPipe);

      // Status LED strip integrated into upper front header
      const feLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.1, 0.08),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      feLed.position.set(0, 4.46, -1.78);
      group.add(feLed);
      led = feLed;
    } else if (type === 'pipe') {
      // NuCaloric Fluid Pipe (P-04): Satisfactory-style industrial pipe with central glass fluid-color sight window
      // (Used for Build Catalog thumbnail & single-tile start anchor ghost; placed pipes dynamically adapt in sync())
      const builtPipe = this.createConnectedPipeMesh(5, 0, 'gauge', '#38bdf8');
      group.add(builtPipe.group);
      led = builtPipe.led;
    } else if (type === 'coal_generator') {
      // =========================================================================
      // 3.3 THERMAL GENERATOR (TG-75) — ~14m tall, 8m wide, 11m long (4x6 footprint)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+11.0] (cz = +5.0)
      // Long brutalist matte-black turbine hall deck supporting a huge bubbly
      // pill-shaped crimson-and-black horizontal boiler drum, twin tall angular
      // chalk-white & orange-striped steam exhaust smokestacks soaring to 14m,
      // glossy bio-teal water-condenser side pod, acid-lime rooftop service catwalk
      // & graphic turbine fascia, insulated lattice power pylon (pin at 14.05m),
      // and side-by-side rear INPUT ports: orange belt (lx=1) + water pipe (lx=2).
      // =========================================================================
      const cz = 5.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.18, metalness: 0.08 });
      const glossyBlackMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.22, metalness: 0.28 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.18, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const stackOrangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.28, metalness: 0.12 });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.35,
        roughness: 0.24,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.25,
        roughness: 0.2,
      });
      const emberGlowMat = new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#ea580c',
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
      const grateMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.72 });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 24) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 10, false), mat);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. LONG BRUTALIST MATTE-BLACK TURBINE HALL DECK (7.6m W x 11.4m L x 2.35m H) ---
      // Base footprint spans x:[-0.8..+6.8], z:[-0.4..+11.0] (11.4m long, flush at rear port wall z=+11.0)
      addRounded(7.68, 0.42, 11.44, 0.12, cx, 0.21, 5.3, darkSteelMat);
      addRounded(7.44, 1.98, 11.24, 0.16, cx, 1.38, 5.32, carbonMat);

      // Chalk-white structural C-frame outer ribs wrapping the turbine hall deck (matching Page 21)
      for (const rz of [0.1, 4.65, 9.2]) {
        addRounded(7.66, 0.24, 0.34, 0.08, cx, 2.34, rz, glossyWhiteMat);
        for (const sx of [-0.74, 6.74]) {
          addRounded(0.24, 2.18, 0.34, 0.07, sx, 1.24, rz, glossyWhiteMat);
        }
      }
      // Continuous white lower/upper sill strips along both long flanks
      for (const sx of [-0.76, 6.76]) {
        addBox(0.16, 0.16, 10.6, sx, 2.34, 5.2, glossyWhiteMat);
        addBox(0.16, 0.16, 10.6, sx, 0.44, 5.2, gunmetalMat);
      }

      // Recessed dark cooling louvers on the front-lower deck face (z = -0.32) & glowing ember slit
      addBox(5.6, 1.25, 0.14, cx, 1.35, -0.32, darkSteelMat);
      for (let i = 0; i < 4; i++) {
        addBox(5.2, 0.09, 0.18, cx, 0.92 + i * 0.26, -0.35, gunmetalMat);
      }
      // Warm orange firebox sight slit along the lower front deck
      addBox(2.6, 0.16, 0.12, cx, 2.02, -0.33, emberGlowMat);

      // Bold Marathon deck banners: "+ TG-75" + yellow-lime hazard stripes on both long sides & front fascia
      const deckBannerTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'TG-75',
        subcode: 'TRAXUS // PWR',
        leftPlus: true,
        hazardRight: true,
        dotCluster: true,
        width: 1024,
        height: 256,
      });
      const deckBannerMat = new THREE.MeshStandardMaterial({ map: deckBannerTex, roughness: 0.35, metalness: 0.18 });
      // Right flank (+X = 6.76)
      const rightDeckSign = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.12), deckBannerMat);
      rightDeckSign.position.set(6.74, 1.36, 2.4);
      rightDeckSign.rotation.y = Math.PI / 2;
      group.add(rightDeckSign);
      // Left flank (-X = -0.76)
      const leftDeckSign = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.12), deckBannerMat);
      leftDeckSign.position.set(-0.74, 1.36, 2.4);
      leftDeckSign.rotation.y = -Math.PI / 2;
      group.add(leftDeckSign);
      // Front upper rim sign (-Z = -0.36)
      const frontDeckSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.86), deckBannerMat);
      frontDeckSign.position.set(cx, 1.35, -0.36);
      frontDeckSign.rotation.y = Math.PI;
      group.add(frontDeckSign);

      // Rear-side dark louver access doors near the back ports
      for (const sx of [-0.74, 6.74]) {
        addBox(0.12, 1.24, 2.8, sx, 1.35, 7.1, darkSteelMat);
      }

      // --- 2. REAR I/O PORT MANIFOLD (z = +11.005): Belt IN (lx=1, x=2.0) + Water Pipe IN (lx=2, x=4.0) ---
      addRounded(5.4, 2.1, 0.56, 0.12, cx, 1.18, 10.74, darkSteelMat);

      // 2a. Standardized Orange Conveyor Belt INPUT Mouthpiece (lx = 1) mounted automatically from BUILDING_PORTS

      // 2b. Standardized Circular Water Pipe INPUT Socket (lx = 2 -> x = 4.0) mounted automatically from BUILDING_PORTS
      const pipeInX = 4.0;

      // --- 3. HUGE BUBBLY PILL-SHAPED CRIMSON-AND-BLACK HORIZONTAL BOILER DRUM ---
      // Spans horizontally across the front-mid deck (z = 2.45, y = 4.35, radius 1.78m, total length ~5.9m)
      const boilerCenterX = 2.35;
      const boilerY = 4.32;
      const boilerZ = 2.45;
      const boilerR = 1.76;
      const boilerStraightLen = 2.65;

      // Two-tone horizontal capsule: glossy Crimson upper shell + glossy Matte-Black lower cradle
      const crimsonHalfCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(boilerR, boilerR, boilerStraightLen, 28, 1, false, 0, Math.PI),
        glossyCrimsonMat
      );
      crimsonHalfCyl.rotation.z = Math.PI / 2;
      crimsonHalfCyl.rotation.x = -Math.PI / 2;
      crimsonHalfCyl.position.set(boilerCenterX, boilerY, boilerZ);
      crimsonHalfCyl.castShadow = true;
      crimsonHalfCyl.receiveShadow = true;
      group.add(crimsonHalfCyl);

      const blackHalfCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(boilerR * 0.995, boilerR * 0.995, boilerStraightLen, 28, 1, false, Math.PI, Math.PI),
        glossyBlackMat
      );
      blackHalfCyl.rotation.z = Math.PI / 2;
      blackHalfCyl.rotation.x = -Math.PI / 2;
      blackHalfCyl.position.set(boilerCenterX, boilerY, boilerZ);
      blackHalfCyl.castShadow = true;
      blackHalfCyl.receiveShadow = true;
      group.add(blackHalfCyl);

      // Left & right two-tone rounded hemisphere pill endcaps
      for (const sideSign of [-1, 1]) {
        const capX = boilerCenterX + sideSign * (boilerStraightLen / 2);
        const topDome = new THREE.Mesh(
          new THREE.SphereGeometry(boilerR, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          glossyCrimsonMat
        );
        topDome.position.set(capX, boilerY, boilerZ);
        topDome.castShadow = true;
        group.add(topDome);

        const botDome = new THREE.Mesh(
          new THREE.SphereGeometry(boilerR * 0.995, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
          glossyBlackMat
        );
        botDome.position.set(capX, boilerY, boilerZ);
        botDome.castShadow = true;
        group.add(botDome);
      }

      // Machined gunmetal equatorial seam band & heavy twin carbon clamping saddle rings
      addBox(boilerStraightLen + boilerR * 1.92, 0.14, boilerR * 2.04, boilerCenterX, boilerY, boilerZ, gunmetalMat);
      for (const clampX of [boilerCenterX - 1.15, boilerCenterX + 1.15]) {
        const clampRing = new THREE.Mesh(new THREE.TorusGeometry(boilerR + 0.07, 0.11, 12, 32), darkSteelMat);
        clampRing.rotation.y = Math.PI / 2;
        clampRing.position.set(clampX, boilerY, boilerZ);
        clampRing.castShadow = true;
        group.add(clampRing);
        // Heavy cradle stanchions anchoring boiler to turbine deck
        addBox(0.36, 1.75, 2.75, clampX, 3.1, boilerZ, darkSteelMat);
      }

      // Bold white-on-crimson curved boiler stencil ("TG-75 / TRAXUS // PWR") on front (-Z) & top-front face
      const boilerTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.crimson,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.carbon,
        code: 'TG-75',
        subcode: 'TRAXUS // PWR',
        dotCluster: true,
        width: 1024,
        height: 320,
      });
      const boilerSignMat = new THREE.MeshStandardMaterial({ map: boilerTex, roughness: 0.24, metalness: 0.08 });
      const boilerFrontPlate = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.84), boilerSignMat);
      boilerFrontPlate.position.set(boilerCenterX, boilerY + 0.68, boilerZ - boilerR * 0.93);
      boilerFrontPlate.rotation.y = Math.PI;
      boilerFrontPlate.rotation.x = 0.38;
      group.add(boilerFrontPlate);

      // Thick black ribbed steam pressure hoses looping beneath boiler drum into deck
      for (let hi = 0; hi < 3; hi++) {
        const hx = boilerCenterX - 0.7 + hi * 0.7;
        addTube(
          [
            new THREE.Vector3(hx, boilerY - 1.45, boilerZ - 0.65),
            new THREE.Vector3(hx, 2.48, boilerZ - 1.25),
            new THREE.Vector3(hx, 2.15, boilerZ - 0.72),
          ],
          0.11,
          rubberHoseMat,
          14
        );
      }

      // Side matte-carbon & acid-lime valve blister flanking the left boiler nose (matching Page 21)
      addRounded(0.85, 2.3, 1.45, 0.14, -0.15, 3.55, 2.45, carbonMat);
      const leftBlisterTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.acidLime,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        hazardRight: true,
        leftPlus: true,
        width: 512,
        height: 256,
      });
      const leftBlisterSign = new THREE.Mesh(
        new THREE.PlaneGeometry(0.96, 1.42),
        new THREE.MeshStandardMaterial({ map: leftBlisterTex, roughness: 0.3 })
      );
      leftBlisterSign.position.set(-0.59, 3.65, 2.45);
      leftBlisterSign.rotation.y = -Math.PI / 2;
      group.add(leftBlisterSign);

      // --- 4. GLOSSY BIO-TEAL WATER-CONDENSER SIDE POD (x = 5.55, z = 7.25, y = 2.35..8.25m) ---
      const condX = 5.52;
      const condZ = 7.35;
      // Dark carbon cradle collar & base valve manifold feeding directly from water pipe port
      addRounded(2.35, 1.2, 2.65, 0.18, condX, 2.95, condZ, darkSteelMat);
      // Tall glossy bubbly bio-teal vertical condenser capsule pod
      addRounded(2.15, 4.45, 2.35, 0.68, condX, 5.72, condZ, glossyTealMat);
      // Sculpted lower intake blister on the outer bio-teal face
      addRounded(0.65, 1.35, 1.42, 0.24, condX + 0.92, 4.82, condZ, glossyTealMat);
      // Glowing cyan water level sight-glass tube recessed in the outer flank
      addBox(0.18, 2.4, 0.32, condX + 1.06, 6.05, condZ - 0.38, darkSteelMat);
      addBox(0.22, 2.15, 0.18, condX + 1.08, 6.05, condZ - 0.38, cyanGlowMat);
      // Crisp white stencil on the bio-teal condenser pod
      const condTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.bioTeal,
        fg: MARATHON_PALETTE.chalkWhite,
        code: 'H2O',
        subcode: 'CONDENSER',
        dotCluster: true,
        width: 512,
        height: 256,
      });
      const condMat = new THREE.MeshStandardMaterial({ map: condTex, roughness: 0.22, metalness: 0.08 });
      const condRightSign = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.74), condMat);
      condRightSign.position.set(condX + 1.09, 6.62, condZ + 0.22);
      condRightSign.rotation.y = Math.PI / 2;
      group.add(condRightSign);
      const condBackSign = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.68), condMat);
      condBackSign.position.set(condX, 6.62, condZ + 1.19);
      group.add(condBackSign);

      // Thick black ribbed condenser pipes arcing from top of bio-teal pod into turbine hall & down to rear water pipe
      addTube(
        [
          new THREE.Vector3(condX - 0.25, 7.82, condZ - 0.25),
          new THREE.Vector3(condX - 0.25, 8.65, condZ - 0.25),
          new THREE.Vector3(3.85, 8.65, condZ - 0.25),
          new THREE.Vector3(3.65, 7.9, condZ - 0.25),
        ],
        0.2,
        rubberHoseMat,
        20
      );
      addTube(
        [
          new THREE.Vector3(condX + 0.15, 7.82, condZ + 0.32),
          new THREE.Vector3(condX + 0.15, 8.52, condZ + 0.32),
          new THREE.Vector3(3.95, 8.52, condZ + 0.32),
          new THREE.Vector3(3.65, 7.75, condZ + 0.32),
        ],
        0.16,
        gunmetalMat,
        20
      );
      // Rear feed conduit from water pipe intake (x=4.0, z=10.5) up into the bio-teal condenser cradle
      addTube(
        [
          new THREE.Vector3(pipeInX, 1.05, 10.45),
          new THREE.Vector3(4.95, 1.45, 9.55),
          new THREE.Vector3(condX, 2.75, condZ + 0.65),
        ],
        0.24,
        gunmetalMat,
        16
      );

      // --- 5. CENTRAL TURBINE HALL & ACID-LIME GRAPHIC SUPERSTRUCTURE (y = 2.35..8.85m) ---
      const coreX = 2.35;
      const coreZ = 6.75;
      // Matte-carbon armored turbine core housing
      addRounded(3.75, 6.45, 4.15, 0.2, coreX, 5.58, coreZ, carbonMat);
      // Heavy angled white/gunmetal structural corner columns
      for (const [kx, kz] of [
        [coreX - 1.84, coreZ - 2.02],
        [coreX + 1.84, coreZ - 2.02],
        [coreX - 1.84, coreZ + 2.02],
        [coreX + 1.84, coreZ + 2.02],
      ]) {
        addBox(0.28, 6.45, 0.28, kx, 5.58, kz, gunmetalMat);
      }

      // Vibrant Acid-Lime upper turbine fascia block ("TG-75" + diagonal black hazard slashes, matching Page 21)
      addRounded(3.94, 2.35, 4.28, 0.18, coreX, 7.42, coreZ, glossyLimeMat);
      const limeFasciaTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.acidLime,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'TG-75',
        subcode: '75MW // STEAM',
        hazardRight: true,
        dotCluster: true,
        width: 1024,
        height: 320,
      });
      const limeFasciaMat = new THREE.MeshStandardMaterial({ map: limeFasciaTex, roughness: 0.28, metalness: 0.08 });
      // Front (-Z), Right (+X), Back (+Z) acid-lime banners
      const limeFront = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.75), limeFasciaMat);
      limeFront.position.set(coreX, 7.42, coreZ - 2.155);
      limeFront.rotation.y = Math.PI;
      group.add(limeFront);
      const limeRight = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 1.75), limeFasciaMat);
      limeRight.position.set(coreX + 1.985, 7.42, coreZ);
      limeRight.rotation.y = Math.PI / 2;
      group.add(limeRight);
      const limeBack = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.75), limeFasciaMat);
      limeBack.position.set(coreX, 7.42, coreZ + 2.155);
      group.add(limeBack);

      // Spinning rooftop steam-turbine cooling fan recessed in an illuminated circular shroud (animPart)
      const fanRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.14, 12, 28), gunmetalMat);
      fanRing.rotation.x = Math.PI / 2;
      fanRing.position.set(coreX, 8.98, coreZ - 0.15);
      group.add(fanRing);
      const fanWell = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.22, 24), darkSteelMat);
      fanWell.position.set(coreX, 8.82, coreZ - 0.15);
      group.add(fanWell);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(coreX, 8.95, coreZ - 0.15);
      const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.26, 14), chromeMat);
      rotorGroup.add(rotorHub);
      const rotorGlowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.29, 12), orangeGlowMat);
      rotorGroup.add(rotorGlowCap);
      for (let bi = 0; bi < 6; bi++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.26), stackOrangeMat);
        blade.rotation.y = (bi * Math.PI) / 3;
        blade.rotation.x = 0.24;
        rotorGroup.add(blade);
      }
      group.add(rotorGroup);
      animPart = rotorGroup;

      // --- 6. ACID-LIME ROOFTOP SERVICE CATWALK (y = 8.92m) & INSULATED POWER PYLON (y = 14.05m) ---
      // Catwalk deck cantilevered around top of turbine hall
      addBox(4.85, 0.16, 4.95, coreX + 0.35, 8.84, coreZ, grateMat);
      // Acid-lime perimeter safety railings (top rail + mid rail + posts, with open ladder entry gate at x = 3.98..4.84 on front edge)
      const catMinX = coreX - 2.02;
      const catMaxX = coreX + 2.72;
      const catMinZ = coreZ - 2.42;
      const catMaxZ = coreZ + 2.42;
      const gateLeftX = 3.96;
      const gateRightX = 4.86;
      for (const railY of [9.38, 9.88]) {
        addBox(gateLeftX - catMinX, 0.065, 0.065, (catMinX + gateLeftX) / 2, railY, catMinZ, glossyLimeMat);
        addBox(catMaxX - gateRightX, 0.065, 0.065, (gateRightX + catMaxX) / 2, railY, catMinZ, glossyLimeMat);
        addBox(catMaxX - catMinX, 0.065, 0.065, (catMinX + catMaxX) / 2, railY, catMaxZ, glossyLimeMat);
        addBox(0.065, 0.065, catMaxZ - catMinZ, catMinX, railY, (catMinZ + catMaxZ) / 2, glossyLimeMat);
        addBox(0.065, 0.065, catMaxZ - catMinZ, catMaxX, railY, (catMinZ + catMaxZ) / 2, glossyLimeMat);
      }
      for (const px of [catMinX, (catMinX + gateLeftX) / 2, gateLeftX, gateRightX, catMaxX]) {
        addBox(0.075, 1.06, 0.075, px, 9.38, catMinZ, glossyLimeMat);
      }
      for (const px of [catMinX, (catMinX + catMaxX) / 2, catMaxX]) {
        addBox(0.075, 1.06, 0.075, px, 9.38, catMaxZ, glossyLimeMat);
      }
      for (const pz of [catMinZ + 1.6, catMaxZ - 1.6]) {
        addBox(0.075, 1.06, 0.075, catMinX, 9.38, pz, glossyLimeMat);
        addBox(0.075, 1.06, 0.075, catMaxX, 9.38, pz, glossyLimeMat);
      }

      // Exterior maintenance ladder mounted cleanly on the front catwalk edge (catMinZ - 0.08 = 4.25) from lower deck (y = 2.38) up to catwalk (y = 8.92)
      const ladX = coreX + 2.06;
      const ladZ = catMinZ - 0.08;
      for (const railOff of [-0.24, 0.24]) {
        addBox(0.06, 7.3, 0.06, ladX + railOff, 2.38 + 7.3 * 0.5, ladZ, gunmetalMat);
        addBox(0.065, 0.65, 0.065, ladX + railOff, 9.32, ladZ, glossyLimeMat);
      }
      for (let r = 0; r < 20; r++) {
        const ry = 2.6 + r * 0.32;
        if (ry > 8.85) break;
        addBox(0.5, 0.045, 0.05, ladX, ry, ladZ, r === 0 ? glossyLimeMat : chromeMat);
      }

      // Insulated Lattice Power Pylon rising cleanly to y = 14.05m at local (cx + 1.35, cz + 2.95) = (4.35, 7.95)
      const pyX = cx + 1.35;
      const pyZ = cz + 2.95;
      addRounded(0.88, 0.34, 0.88, 0.08, pyX, 9.0, pyZ, darkSteelMat);
      // 4 tapered corner lattice legs
      for (const [lx, lz] of [
        [-0.26, -0.26],
        [0.26, -0.26],
        [-0.26, 0.26],
        [0.26, 0.26],
      ]) {
        const legStart = new THREE.Vector3(pyX + lx, 9.1, pyZ + lz);
        const legEnd = new THREE.Vector3(pyX + lx * 0.48, 13.45, pyZ + lz * 0.48);
        const legLen = legStart.distanceTo(legEnd);
        const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, legLen, 6), chromeMat);
        legMesh.position.copy(legStart).add(legEnd).multiplyScalar(0.5);
        legMesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          legEnd.clone().sub(legStart).normalize()
        );
        legMesh.castShadow = true;
        group.add(legMesh);
      }
      // Horizontal lattice tie rings + crossbars
      for (let tier = 0; tier < 5; tier++) {
        const ty = 9.75 + tier * 0.86;
        const tFrac = tier / 4;
        const w = 0.54 * (1 - tFrac * 0.48);
        addBox(w, 0.045, 0.045, pyX, ty, pyZ - w / 2, gunmetalMat);
        addBox(w, 0.045, 0.045, pyX, ty, pyZ + w / 2, gunmetalMat);
        addBox(0.045, 0.045, w, pyX - w / 2, ty, pyZ, gunmetalMat);
        addBox(0.045, 0.045, w, pyX + w / 2, ty, pyZ, gunmetalMat);
      }
      // Insulator crossarm & ceramic insulator rings at top of pylon (matching getPowerPinPos = 14.05m)
      addBox(1.15, 0.1, 0.14, pyX, 13.35, pyZ, darkSteelMat);
      const pylonSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.72, 8), chromeMat);
      pylonSpire.position.set(pyX, 13.68, pyZ);
      group.add(pylonSpire);
      for (const iy of [13.52, 13.68, 13.84]) {
        const cerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12), glossyWhiteMat);
        cerRing.position.set(pyX, iy, pyZ);
        group.add(cerRing);
      }
      const pylonPinOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), orangeGlowMat);
      pylonPinOrb.position.set(pyX, 14.05, pyZ);
      group.add(pylonPinOrb);

      // --- 7. TWO TALL ANGULAR CHALK-WHITE & ORANGE-STRIPED SMOKESTACKS (soaring to ~14m) ---
      const stackSpecs = [
        { sx: 0.22, sz: 5.55, topY: 13.95 },
        { sx: 0.22, sz: 8.25, topY: 13.35 },
      ];
      const stackCodeTex = createMarathonColumnTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: '#ea580c',
        topCode: 'TG-75',
        bottomHazard: false,
      });
      const stackCodeMat = new THREE.MeshStandardMaterial({ map: stackCodeTex, roughness: 0.3, metalness: 0.08 });

      for (const st of stackSpecs) {
        const shaftH = st.topY - 2.35;
        // Heavy matte-carbon ribbed chimney foundation pedestal
        addRounded(1.62, 1.55, 1.82, 0.16, st.sx, 3.05, st.sz, darkSteelMat);
        // Tall angular chalk-white rectangular-chamfered smokestack shaft
        addRounded(1.26, shaftH - 0.9, 1.48, 0.14, st.sx, 2.35 + shaftH * 0.5, st.sz, glossyWhiteMat);
        // Subtle matte-carbon vertical spine rib down the outer face
        addBox(0.14, shaftH - 1.2, 0.32, st.sx - 0.64, 2.35 + shaftH * 0.5, st.sz, gunmetalMat);
        // Crisp "TG-75" technical plate on the lower-mid outer chalk-white flank
        const stPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 2.1), stackCodeMat);
        stPlate.position.set(st.sx - 0.645, 6.25, st.sz);
        stPlate.rotation.y = -Math.PI / 2;
        group.add(stPlate);
        // Bold twin industrial-orange horizontal exhaust stripes near the top third (matching Page 21)
        addBox(1.32, 0.42, 1.54, st.sx, st.topY - 2.35, st.sz, stackOrangeMat);
        addBox(1.32, 0.24, 1.54, st.sx, st.topY - 1.72, st.sz, stackOrangeMat);
        // Slanted chamfered angular top flue crown + dark exhaust bore
        addBox(1.34, 0.52, 1.56, st.sx, st.topY - 0.28, st.sz, glossyWhiteMat, 0.18, 0, 0);
        addBox(0.92, 0.22, 1.12, st.sx, st.topY - 0.02, st.sz, rubberHoseMat, 0.18, 0, 0);
      }

      // Thick metallic curved exhaust manifolds connecting the crimson boiler drum into the two smokestacks
      addTube(
        [
          new THREE.Vector3(0.95, 5.45, 3.35),
          new THREE.Vector3(0.45, 5.95, 4.35),
          new THREE.Vector3(0.28, 5.45, 5.15),
        ],
        0.34,
        gunmetalMat,
        16
      );
      addTube(
        [
          new THREE.Vector3(1.15, 5.05, 6.25),
          new THREE.Vector3(0.55, 5.35, 7.15),
          new THREE.Vector3(0.28, 5.05, 7.85),
        ],
        0.32,
        gunmetalMat,
        16
      );

      // High-visibility status LED bar on the front upper boiler/turbine fascia
      const tgLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.18, 0.14),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.6,
          roughness: 0.2,
        })
      );
      tgLed.position.set(coreX, 6.18, coreZ - 2.12);
      group.add(tgLed);
      led = tgLed;
    } else if (type === 'telemetry_lab') {
      // =========================================================================
      // 5.4 CRADLE TELEMETRY LAB (CTL-03) — ~4.5m tall, 5m wide, 4m deep (3x2 footprint)
      // Local X: [-1.0..+5.0] (cx = +2.0), Local Z: [-1.0..+3.0] (cz = +1.0)
      // Sleek chalk-white & matte-carbon modular Sekiguchi field-lab shell
      // ("CTL-03 / SEKIGUCHI // LAB") featuring a prominent cylindrical glass
      // bio-containment chamber glowing with a rotating emerald-green suspended
      // crystal specimen (`animPart`), wrapped by chunky sculpted bubbly glossy
      // Acid-Lime & Bio-Teal analytical sensor pods, recessed horizontal wing tanks,
      // a compact angled rooftop parabolic satellite dish, and a cantilevered
      // multi-screen walk-up research terminal desk in front.
      // =========================================================================
      const cz = 1.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1a1f27', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.18, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.18, metalness: 0.08 });
      const chamberGlassMat = new THREE.MeshStandardMaterial({
        color: '#a7f3d0',
        emissive: '#059669',
        emissiveIntensity: 0.28,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      const crystalCoreMat = new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#10b981',
        emissiveIntensity: 1.95,
        roughness: 0.12,
        metalness: 0.18,
      });
      const crystalFacetMat = new THREE.MeshStandardMaterial({
        color: '#bbf7d0',
        emissive: '#22c55e',
        emissiveIntensity: 1.45,
        wireframe: true,
      });
      const screenGlowMat = new THREE.MeshStandardMaterial({
        color: '#86efac',
        emissive: '#10b981',
        emissiveIntensity: 1.4,
        roughness: 0.16,
      });
      const screenCyanMat = new THREE.MeshStandardMaterial({
        color: '#67e8f9',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.16,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 16) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 8, false), mat);
        m.castShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. CHALK-WHITE & MATTE-CARBON MODULAR FIELD-LAB SHELL (5.2m W x 3.8m D x 3.65m H) ---
      // Heavy matte-carbon stepped ground plinth
      addRounded(5.26, 0.34, 3.65, 0.1, cx, 0.17, cz + 0.12, darkSteelMat);
      // Central rear dark armored core connecting the left & right laboratory wing modules
      addRounded(4.65, 3.35, 2.05, 0.14, cx, 1.88, 1.65, carbonMat);

      // Symmetrical Chalk-White armored Left (-X) & Right (+X) laboratory wing modules flanking the glass bay!
      const labWingTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'CTL-03',
        subcode: 'SEKIGUCHI // LAB',
        leftPlus: false,
        hazardRight: true,
        dotCluster: false,
        width: 1024,
        height: 280,
      });
      const labWingMat = new THREE.MeshStandardMaterial({ map: labWingTex, roughness: 0.24, metalness: 0.08 });

      for (const sxSign of [-1, 1] as const) {
        const wingX = cx + sxSign * 1.98;
        // Main chalk-white beveled laboratory wing enclosure
        addRounded(1.36, 3.32, 3.12, 0.14, wingX, 1.9, 1.05, glossyWhiteMat);
        // Dark matte-carbon structural inset trim frame on outer side
        addBox(0.14, 2.86, 2.52, wingX + sxSign * 0.64, 1.92, 1.05, carbonMat);
        // Crisp "CTL-03 / SEKIGUCHI // LAB" stencil plaque on outer flank
        const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.92), labWingMat);
        sideSign.position.set(wingX + sxSign * 0.725, 2.48, 1.05);
        sideSign.rotation.y = sxSign > 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(sideSign);

        // Front chalk-white vertical shoulder pillar framing the central crystal chamber
        addRounded(0.82, 3.22, 0.42, 0.1, cx + sxSign * 1.72, 1.88, -0.36, glossyWhiteMat);

        // Recessed lower horizontal pressure capsule tucked into each wing base (Acid-Lime left, Bio-Teal right!)
        addBox(0.24, 0.72, 1.48, wingX + sxSign * 0.62, 0.74, 1.05, darkSteelMat);
        const wingTank = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.26, 0.72, 8, 14),
          sxSign < 0 ? glossyLimeMat : glossyTealMat
        );
        wingTank.rotation.x = Math.PI / 2;
        wingTank.position.set(wingX + sxSign * 0.64, 0.74, 1.05);
        wingTank.castShadow = true;
        group.add(wingTank);
      }

      // --- 2. CENTRAL CYLINDRICAL GLASS BIO-CONTAINMENT CHAMBER + GLOWING EMERALD CRYSTAL SPECIMEN ---
      const chX = cx;
      const chZ = 0.56;

      // Dark matte-carbon octagonal pedestal under the containment cylinder
      const chBase = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.28, 0.65, 20), darkSteelMat);
      chBase.position.set(chX, 0.45, chZ);
      chBase.castShadow = true;
      group.add(chBase);

      // Oversized inflated glossy Acid-Lime lower & upper containment cushion collars (Page 31!)
      const lowerCushion = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.24, 14, 32), glossyLimeMat);
      lowerCushion.rotation.x = Math.PI / 2;
      lowerCushion.position.set(chX, 0.94, chZ);
      lowerCushion.castShadow = true;
      group.add(lowerCushion);

      const upperCushion = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.24, 14, 32), glossyLimeMat);
      upperCushion.rotation.x = Math.PI / 2;
      upperCushion.position.set(chX, 3.26, chZ);
      upperCushion.castShadow = true;
      group.add(upperCushion);

      // Heavy machined dark-steel sealing rings & glowing internal emerald stasis emitters
      const botEmitter = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.16, 22), gunmetalMat);
      botEmitter.position.set(chX, 1.06, chZ);
      group.add(botEmitter);
      const topEmitter = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.76, 0.16, 22), gunmetalMat);
      topEmitter.position.set(chX, 3.14, chZ);
      group.add(topEmitter);
      for (const ey of [1.16, 3.04]) {
        const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), screenGlowMat);
        glowRing.rotation.x = Math.PI / 2;
        glowRing.position.set(chX, ey, chZ);
        group.add(glowRing);
      }

      // Dark curved rear alcove strictly BEHIND (+Z) the glass cylinder so the glowing emerald crystal pops from the front (-Z)!
      const chamberBackMat = new THREE.MeshStandardMaterial({
        color: '#11181f',
        roughness: 0.55,
        metalness: 0.45,
        side: THREE.DoubleSide,
      });
      const chamberBack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.98, 0.98, 2.25, 20, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
        chamberBackMat
      );
      chamberBack.position.set(chX, 2.1, chZ);
      group.add(chamberBack);

      // Suspended Glowing Emerald-Green Xenobiology Crystal Specimen (`animPart` rotates gently inside!)
      const specimenGroup = new THREE.Group();
      specimenGroup.position.set(chX, 2.1, chZ);
      // Central tall faceted emerald crystal spire
      const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), crystalCoreMat);
      mainCrystal.scale.set(0.68, 1.72, 0.68);
      specimenGroup.add(mainCrystal);
      // Outer holographic scanning lattice shell
      const latticeShell = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), crystalFacetMat);
      latticeShell.scale.set(0.72, 1.78, 0.72);
      specimenGroup.add(latticeShell);
      // 3 angled secondary crystal shards orbiting the primary specimen
      for (let si = 0; si < 3; si++) {
        const a = (si / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystalCoreMat);
        shard.scale.set(0.55, 1.55, 0.55);
        shard.position.set(Math.sin(a) * 0.34, (si - 1) * 0.18, Math.cos(a) * 0.34);
        shard.rotation.z = 0.28;
        shard.rotation.y = a;
        specimenGroup.add(shard);
      }
      group.add(specimenGroup);
      animPart = specimenGroup;

      // Gleaming transparent cylindrical glass containment tube enclosing the crystal specimen
      const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 2.02, 28, 1, true), chamberGlassMat);
      glassCyl.position.set(chX, 2.1, chZ);
      group.add(glassCyl);

      // --- 3. CHUNKY SCULPTED BUBBLY ACID-LIME & BIO-TEAL ANALYTICAL SENSOR PODS (Flanking Glass Chamber) ---
      for (const [sideSign, podMat] of [
        [-1, glossyLimeMat],
        [1, glossyTealMat],
      ] as Array<[-1 | 1, THREE.Material]>) {
        const px = chX + sideSign * 1.12;
        const pz = chZ - 0.16;
        // Twin stacked chunky bubbly rounded polymer sensor lobes (matching Page 31's sculpted pod pairs!)
        addRounded(0.58, 0.88, 0.64, 0.24, px, 2.58, pz, podMat);
        addRounded(0.58, 0.88, 0.64, 0.24, px, 1.66, pz, podMat);
        // Dark circular analytical optical sensor lens ports set cleanly into each pod lobe
        for (const ly of [2.58, 1.66]) {
          const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 14), darkSteelMat);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(px, ly, pz - 0.31);
          group.add(lens);
          const eye = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.055, 0.1, 10),
            sideSign < 0 ? screenGlowMat : screenCyanMat
          );
          eye.rotation.x = Math.PI / 2;
          eye.position.set(px, ly, pz - 0.32);
          group.add(eye);
        }
        // Thick ribbed black analytical conduit hoses looping down from pods into base plinth
        addTube(
          [
            new THREE.Vector3(px + sideSign * 0.1, 1.24, pz),
            new THREE.Vector3(px + sideSign * 0.26, 0.72, pz - 0.18),
            new THREE.Vector3(px - sideSign * 0.05, 0.35, pz + 0.15),
          ],
          0.085,
          rubberHoseMat,
          12
        );
      }

      // --- 4. COMPACT ANGLED ROOFTOP PARABOLIC SATELLITE TELEMETRY DISH (y = 3.55..4.65m) ---
      const dishBaseX = cx + 0.92;
      const dishBaseZ = 1.65;
      addRounded(0.68, 0.32, 0.68, 0.08, dishBaseX, 3.68, dishBaseZ, darkSteelMat);
      const dishPivot = new THREE.Group();
      dishPivot.position.set(dishBaseX, 4.12, dishBaseZ);
      dishPivot.rotation.set(-0.62, -0.45, 0);

      // Sculpted parabolic dish reflector via LatheGeometry
      const dishPts: THREE.Vector2[] = [
        new THREE.Vector2(0.02, 0.0),
        new THREE.Vector2(0.28, 0.05),
        new THREE.Vector2(0.56, 0.18),
        new THREE.Vector2(0.74, 0.34),
      ];
      const dishMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.chalkWhite,
        roughness: 0.26,
        metalness: 0.25,
        side: THREE.DoubleSide,
      });
      const dishBowl = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 24), dishMat);
      dishBowl.castShadow = true;
      dishPivot.add(dishBowl);
      // Brushed-steel tripod feedhorn & glowing emerald telemetry receiver tip
      const feedRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.62, 8), chromeMat);
      feedRod.position.y = 0.32;
      dishPivot.add(feedRod);
      const feedTip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), screenGlowMat);
      feedTip.position.y = 0.64;
      dishPivot.add(feedTip);
      group.add(dishPivot);

      // --- 5. MULTI-SCREEN WALK-UP RESEARCH TERMINAL DESK IN FRONT (z = -0.58, y = 0..1.42m, Page 31!) ---
      const deskZ = -0.52;
      // Sleek cantilevered chalk-white & matte-carbon desk frame legs
      addRounded(2.08, 0.1, 0.78, 0.03, cx, 0.96, deskZ, glossyWhiteMat);
      for (const lxOff of [-0.96, 0.96]) {
        addRounded(0.14, 0.96, 0.68, 0.03, cx + lxOff, 0.48, deskZ, glossyWhiteMat);
        addBox(0.16, 0.14, 0.74, cx + lxOff, 0.07, deskZ, darkSteelMat);
      }
      addBox(1.82, 0.48, 0.14, cx, 0.66, deskZ + 0.26, carbonMat);

      // Three Angled Multi-Screen Analytical Telemetry Monitors resting on the walk-up desk!
      const monitorSpecs: Array<{ ox: number; ry: number; mat: THREE.Material }> = [
        { ox: -0.58, ry: 0.26, mat: screenGlowMat },
        { ox: 0.0, ry: 0.0, mat: screenCyanMat },
        { ox: 0.58, ry: -0.26, mat: screenGlowMat },
      ];
      for (const mon of monitorSpecs) {
        const mGrp = new THREE.Group();
        mGrp.position.set(cx + mon.ox, 1.24, deskZ + 0.08);
        mGrp.rotation.y = mon.ry;
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.07), darkSteelMat);
        bezel.rotation.x = -0.24;
        bezel.castShadow = true;
        mGrp.add(bezel);
        const scr = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.29, 0.04), mon.mat);
        scr.position.z = -0.025;
        scr.rotation.x = -0.24;
        mGrp.add(scr);
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.08), gunmetalMat);
        stand.position.set(0, -0.18, 0.06);
        mGrp.add(stand);
        group.add(mGrp);
      }
      // Low-profile keyboard deck on front edge of desk
      addBox(0.76, 0.04, 0.24, cx, 1.03, deskZ - 0.18, darkSteelMat, 0.1, 0, 0);

      // High-visibility status LED bar crowning the top front lip of the containment bay
      const ctlLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.12, 0.12),
        new THREE.MeshStandardMaterial({
          color: '#22c55e',
          emissive: '#16a34a',
          emissiveIntensity: 1.6,
          roughness: 0.2,
        })
      );
      ctlLed.position.set(cx, 3.52, 0.06);
      group.add(ctlLed);
      led = ctlLed;
    } else if (type === 'turret_kinetic') {
      // =========================================================================
      // WAR-EFFORT ASSET 01/15: KINETIC AUTO-TURRET (DT-01) — 2×2 footprint (~3.2m tall)
      // Faithful Marathon Graphic Realism hero model (Concept Sheet Page 2)
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+3.0] (cz = +1.0)
      // Back belt IN port at (lx=0 -> x=0.0, z=+3.0) integrated directly into rear armor wall
      // =========================================================================
      hasCustomBeltPorts = true;
      const cx = 1.0;
      const cz = 1.0;

      const darkBaseMat = new THREE.MeshStandardMaterial({ color: '#1b212a', roughness: 0.52, metalness: 0.58 });
      const slateArmorMat = new THREE.MeshStandardMaterial({ color: '#45505e', roughness: 0.44, metalness: 0.36 });
      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#27303c', roughness: 0.38, metalness: 0.68 });
      const slewingMetalMat = new THREE.MeshStandardMaterial({ color: '#8f9ba8', roughness: 0.26, metalness: 0.78 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.1 });
      const limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.3, metalness: 0.14 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.32, metalness: 0.22 });
      const barrelPerfMat = new THREE.MeshStandardMaterial({
        map: createPerforatedBarrelTexture(),
        roughness: 0.34,
        metalness: 0.76,
      });
      const baseLabelMat = new THREE.MeshStandardMaterial({
        map: createDT01BaseFaceTexture('label'),
        roughness: 0.42,
        metalness: 0.34,
      });
      const baseRearMat = new THREE.MeshStandardMaterial({
        map: createDT01BaseFaceTexture('rear'),
        roughness: 0.42,
        metalness: 0.34,
      });
      const cowlStencilMat = new THREE.MeshStandardMaterial({
        map: createDT01CowlTexture(),
        roughness: 0.22,
        metalness: 0.1,
      });
      const cradleSideMat = new THREE.MeshStandardMaterial({
        map: createDT01SideCradleTexture(),
        roughness: 0.44,
        metalness: 0.48,
      });

      // 1. Lower matte-carbon stepped octagonal foundation skirt (y = 0.00..0.28m)
      const skirtGeo = createChamferedFrustumGeometry(3.72, 3.72, 3.58, 3.58, 0.28, 0.52, 0.48);
      const skirtMesh = new THREE.Mesh(skirtGeo, darkBaseMat);
      skirtMesh.position.set(cx, 0, cz);
      skirtMesh.castShadow = true;
      skirtMesh.receiveShadow = true;
      group.add(skirtMesh);

      // 2. Four vibrant Acid-Lime (#b8e617) diagonal corner stabilizer anchor clamps
      const clampCoords: Array<[number, number, number]> = [
        [-1, -1, Math.PI * 0.25],
        [1, -1, -Math.PI * 0.25],
        [1, 1, -Math.PI * 0.75],
        [-1, 1, Math.PI * 0.75],
      ];
      for (const [sx, sz, rotY] of clampCoords) {
        const clampGrp = new THREE.Group();
        clampGrp.position.set(cx + sx * 1.56, 0, cz + sz * 1.56);
        clampGrp.rotation.y = rotY;

        // Sloped trapezoidal acid-lime anchor foot
        const footGeo = createChamferedFrustumGeometry(0.68, 0.62, 0.48, 0.44, 0.42, 0.1, 0.08);
        const footMesh = new THREE.Mesh(footGeo, limeMat);
        footMesh.position.set(0, 0.01, -0.04);
        footMesh.castShadow = true;
        footMesh.receiveShadow = true;
        clampGrp.add(footMesh);

        // Dark recessed ground-bolt pin sockets on outer clamp face
        for (const bx of [-0.14, 0.14]) {
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), darkBaseMat);
          pin.rotation.x = Math.PI * 0.36;
          pin.position.set(bx, 0.24, -0.26);
          clampGrp.add(pin);
        }
        // Upper dark clamping bracket saddle
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.26), darkBaseMat);
        saddle.position.set(0, 0.42, 0.1);
        clampGrp.add(saddle);
        group.add(clampGrp);
      }

      // 3. Main sloped armored chamfered-frustum bunker plinth (y = 0.28..1.34m)
      const plinthH = 1.06;
      const plinthGeo = createChamferedFrustumGeometry(3.52, 3.52, 2.74, 2.74, plinthH, 0.44, 0.34);
      const plinthMesh = new THREE.Mesh(plinthGeo, slateArmorMat);
      plinthMesh.position.set(cx, 0.28, cz);
      plinthMesh.castShadow = true;
      plinthMesh.receiveShadow = true;
      group.add(plinthMesh);

      // Sloped Swiss-brutalist armored decal faceplates flush on all 4 wide walls
      // Wall slope angle: atan2((3.52 - 2.74)/2, 1.06) = atan2(0.39, 1.06) = ~0.3525 rad
      const wallSlope = Math.atan2(0.39, plinthH);
      const wallMidDist = (3.52 + 2.74) * 0.25 + 0.018; // ~1.583m from center
      const wallMidY = 0.28 + plinthH * 0.5;
      const wallSlantH = Math.hypot(0.39, plinthH) - 0.06;

      // Left (-X), Right (+X), and Front (-Z) bold "DT-01 + MIDA // DEFENSE" panels
      const labelPanels: Array<[number, number, number, number]> = [
        [-wallMidDist, 0, -Math.PI / 2, -wallSlope], // -X face (Hero 3/4 left face!)
        [wallMidDist, 0, Math.PI / 2, -wallSlope],   // +X face
        [0, -wallMidDist, Math.PI, -wallSlope],      // -Z face
      ];
      for (const [ox, oz, ry, tiltX] of labelPanels) {
        const panelPivot = new THREE.Group();
        panelPivot.position.set(cx + ox, wallMidY, cz + oz);
        panelPivot.rotation.y = ry;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(2.14, wallSlantH, 0.03), baseLabelMat);
        plate.rotation.x = tiltX;
        panelPivot.add(plate);
        group.add(panelPivot);
      }

      // Rear (+Z) armor faceplate with graphics flanking the belt port
      const rearPivot = new THREE.Group();
      rearPivot.position.set(cx, wallMidY, cz + wallMidDist);
      const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(2.14, wallSlantH, 0.03), baseRearMat);
      rearPlate.rotation.x = -wallSlope;
      rearPivot.add(rearPlate);
      group.add(rearPivot);

      // 4. Sculpted Signal Orange (#f97316) recessed conveyor belt ammo intake collar on rear (+Z)
      // Aligned authoritatively to BUILDING_PORTS.turret_kinetic (side:'back', lx:0 -> x = 0.0, z = +2.64..+2.94)
      const portGrp = new THREE.Group();
      portGrp.position.set(0.0, 0.0, 2.66);
      // Outer dark armored housing sleeve cleanly embedded into sloped rear plinth wall
      const portHousing = new THREE.Mesh(createRoundedBoxGeometry(1.44, 1.02, 0.54, 0.07, 2), darkBaseMat);
      portHousing.position.set(0, 0.78, -0.06);
      portHousing.castShadow = true;
      portGrp.add(portHousing);
      // Sloped upper collar fairing bridging cleanly back into the angled bunker wall
      const portHood = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.38), darkBaseMat);
      portHood.position.set(0, 1.24, -0.22);
      portHood.rotation.x = 0.42;
      portGrp.add(portHood);
      // Deep dark interior chute cavity swallowing incoming conveyor belt items
      const portVoid = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.78, 0.46), deepVoidMat);
      portVoid.position.set(0, 0.78, 0.02);
      portGrp.add(portVoid);
      // Thick chamfered Signal Orange (#f97316) perimeter frame bezel (top, bottom, left, right)
      const orangeTop = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.13, 0.22, 0.04, 2), orangeMat);
      orangeTop.position.set(0, 1.22, 0.16);
      portGrp.add(orangeTop);
      const orangeBot = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.13, 0.22, 0.04, 2), orangeMat);
      orangeBot.position.set(0, 0.34, 0.16);
      portGrp.add(orangeBot);
      for (const sx of [-0.61, 0.61]) {
        const orangeSide = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.96, 0.22, 0.04, 2), orangeMat);
        orangeSide.position.set(sx, 0.78, 0.16);
        portGrp.add(orangeSide);
      }
      // Internal chrome transfer roller at belt height (y = 0.52m)
      const feedRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 12), slewingMetalMat);
      feedRoller.rotation.z = Math.PI / 2;
      feedRoller.position.set(0, 0.52, 0.12);
      portGrp.add(feedRoller);
      group.add(portGrp);

      // 5. Plinth top deck rim, Acid-Lime hydraulic U-tube loops, and tie-down bolt posts (y = 1.34..1.66m)
      const deckCap = new THREE.Mesh(createChamferedFrustumGeometry(2.68, 2.68, 2.52, 2.52, 0.08, 0.32, 0.3), darkBaseMat);
      deckCap.position.set(cx, 1.34, cz);
      group.add(deckCap);

      // Paired curved Acid-Lime hydraulic conduit loops arching from top deck into turret collar
      for (const angle of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        const loopHolder = new THREE.Group();
        loopHolder.position.set(cx, 1.38, cz);
        loopHolder.rotation.y = angle;
        for (const ox of [-0.14, 0.14]) {
          const arcCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(ox, 0.0, 1.18),
            new THREE.Vector3(ox, 0.34, 1.16),
            new THREE.Vector3(ox, 0.14, 0.94)
          );
          const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 10, 0.036, 8, false), limeMat);
          loopHolder.add(tubeMesh);
          const grommet = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 8), darkBaseMat);
          grommet.position.set(ox, 0.02, 1.18);
          loopHolder.add(grommet);
        }
        group.add(loopHolder);
      }

      // Corner Acid-Lime threaded tie-down bolt posts on plinth deck corners
      for (const [bx, bz] of [
        [-0.98, -0.98],
        [0.98, -0.98],
        [0.98, 0.98],
        [-0.98, 0.98],
      ]) {
        const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 10), darkBaseMat);
        washer.position.set(cx + bx, 1.43, cz + bz);
        group.add(washer);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.22, 10), limeMat);
        post.position.set(cx + bx, 1.55, cz + bz);
        group.add(post);
      }

      // 6. Multi-tiered machined precision slewing bearing ring (y = 1.40..1.94m)
      const lowerFlange = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.2, 0.14, 24), darkBaseMat);
      lowerFlange.position.set(cx, 1.47, cz);
      lowerFlange.castShadow = true;
      group.add(lowerFlange);

      const brightSlewRing = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.1, 0.16, 24), slewingMetalMat);
      brightSlewRing.position.set(cx, 1.61, cz);
      group.add(brightSlewRing);

      const gearGroove = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.0, 0.14, 24), gunmetalMat);
      gearGroove.position.set(cx, 1.75, cz);
      group.add(gearGroove);

      const upperRing = new THREE.Mesh(new THREE.CylinderGeometry(1.03, 1.05, 0.12, 24), darkBaseMat);
      upperRing.position.set(cx, 1.87, cz);
      group.add(upperRing);

      // 7. Rotating Twin-Barrel Kinetic Turret Head (dynamic pivot at y = 1.93m, barrels point +Z)
      const headPivot = new THREE.Group();
      headPivot.position.set(cx, 1.93, cz);
      headPivot.userData.dynamic = true;

      // Angular matte-carbon lower turret receiver housing
      const cradleGeo = createChamferedFrustumGeometry(1.56, 1.88, 1.76, 2.04, 0.68, 0.24, 0.24);
      const cradleMesh = new THREE.Mesh(cradleGeo, darkBaseMat);
      cradleMesh.position.set(0, 0.02, -0.06);
      cradleMesh.castShadow = true;
      cradleMesh.receiveShadow = true;
      headPivot.add(cradleMesh);

      // Side matte-carbon graphic armor plates (+ MIDA // DEFENSE & diagonal white stripes)
      for (const sx of [-1, 1]) {
        const sidePlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 1.42), cradleSideMat);
        sidePlate.position.set(sx * 0.85, 0.38, -0.08);
        sidePlate.rotation.z = -sx * 0.14;
        headPivot.add(sidePlate);
      }

      // Recessed dark front armored mantlet faceplate & lower optic sensor chin
      const frontMantlet = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.52, 0.14), gunmetalMat);
      frontMantlet.position.set(0, 0.34, 0.92);
      headPivot.add(frontMantlet);

      const lowerChinSensor = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.18, 0.22, 0.04, 2), darkBaseMat);
      lowerChinSensor.position.set(0, 0.12, 0.96);
      headPivot.add(lowerChinSensor);
      const microLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.05, 10),
        new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, emissive: MARATHON_PALETTE.bioTeal, emissiveIntensity: 1.4 })
      );
      microLens.rotation.x = Math.PI / 2;
      microLens.position.set(0.18, 0.12, 1.07);
      headPivot.add(microLens);

      // Rear cylindrical twin-lobed armored recoil/ammo bustle drum (Page 2 Rear & Side views)
      const rearBustle = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.24, 16), gunmetalMat);
      rearBustle.rotation.z = Math.PI / 2;
      rearBustle.position.set(0, 0.48, -1.04);
      rearBustle.castShadow = true;
      headPivot.add(rearBustle);
      for (const rx of [-0.46, 0, 0.46]) {
        const bustleRib = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.1, 16), darkBaseMat);
        bustleRib.rotation.z = Math.PI / 2;
        bustleRib.position.set(rx, 0.48, -1.04);
        headPivot.add(bustleRib);
      }

      // Glossy Chalk-White beveled Marathon ceramic helmet cowl shell (y = 0.68..1.20m local)
      const cowlGeo = createChamferedFrustumGeometry(1.82, 2.16, 1.28, 1.42, 0.46, 0.28, 0.22);
      const cowlMesh = new THREE.Mesh(cowlGeo, chalkMat);
      cowlMesh.position.set(0, 0.68, -0.06);
      cowlMesh.castShadow = true;
      cowlMesh.receiveShadow = true;
      headPivot.add(cowlMesh);

      // Sloped front chalk-white stencil brow plaque ("DT-01") flush with cowl bevel
      const cowlBrowSlope = Math.atan2(0.37, 0.46);
      const cowlBrowPlate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.54, 0.024), cowlStencilMat);
      cowlBrowPlate.position.set(0, 0.91, 0.84);
      cowlBrowPlate.rotation.x = -cowlBrowSlope;
      headPivot.add(cowlBrowPlate);

      // Subtle central ridge spine along top of chalk-white cowl
      const cowlSpine = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.07, 1.34, 0.02, 2), chalkMat);
      cowlSpine.position.set(0, 1.15, -0.08);
      headPivot.add(cowlSpine);

      // Iconic glowing Acid-Lime horizontal visor status light tucked right under the front cowl brow
      const dtLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 0.085, 0.12),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.9,
          roughness: 0.2,
        })
      );
      dtLed.position.set(0, 0.67, 0.99);
      headPivot.add(dtLed);
      led = dtLed;

      // Twin parallel perforated kinetic autocannon barrels pointing +Z (matches world yaw 0 = +Z!)
      for (const bx of [-0.28, 0.28]) {
        // Armored circular barrel socket collar on mantlet
        const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.22, 14), darkBaseMat);
        socket.rotation.x = Math.PI / 2;
        socket.position.set(bx, 0.36, 0.96);
        headPivot.add(socket);

        // Heavy ribbed recoil damper sleeve (z = 1.02..1.44m)
        const recoilCore = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.44, 14), gunmetalMat);
        recoilCore.rotation.x = Math.PI / 2;
        recoilCore.position.set(bx, 0.36, 1.24);
        recoilCore.castShadow = true;
        headPivot.add(recoilCore);
        for (let ri = 0; ri < 4; ri++) {
          const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.045, 14), darkBaseMat);
          rib.rotation.x = Math.PI / 2;
          rib.position.set(bx, 0.36, 1.1 + ri * 0.095);
          headPivot.add(rib);
        }

        // Perforated machined cooling barrel shroud (z = 1.44..2.40m)
        const perfShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.96, 16), barrelPerfMat);
        perfShroud.rotation.x = Math.PI / 2;
        perfShroud.position.set(bx, 0.36, 1.92);
        perfShroud.castShadow = true;
        headPivot.add(perfShroud);

        // Inner steel rifled barrel core extending into muzzle brake
        const innerBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 1.18, 12), slewingMetalMat);
        innerBarrel.rotation.x = Math.PI / 2;
        innerBarrel.position.set(bx, 0.36, 1.98);
        headPivot.add(innerBarrel);

        // Heavy stepped dark gunmetal muzzle brake & recessed dark bore
        const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.18, 14), darkBaseMat);
        muzzleRing.rotation.x = Math.PI / 2;
        muzzleRing.position.set(bx, 0.36, 2.46);
        headPivot.add(muzzleRing);

        const boreCap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.04, 10), deepVoidMat);
        boreCap.rotation.x = Math.PI / 2;
        boreCap.position.set(bx, 0.36, 2.54);
        headPivot.add(boreCap);
      }

      group.add(headPivot);
      animPart = headPivot;
    } else if (type === 'turret_rail') {
      // =========================================================================
      // WAR-EFFORT ASSET 02/15: HEAVY RAIL TURRET (DT-02) — 3×3 footprint (~4.3m tall)
      // Faithful Marathon Graphic Realism hero model (Concept Sheet Page 3)
      // Local X: [-1.0..+5.0] (cx = +2.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // Back belt IN port at (lx=1 -> x=+2.0, z=+5.0) dead-center on rear armor wall
      // =========================================================================
      hasCustomBeltPorts = true;
      const cx = 2.0;
      const cz = 2.0;

      const darkCarbonMat = new THREE.MeshStandardMaterial({ color: '#1a2029', roughness: 0.48, metalness: 0.6 });
      const slateArmorMat = new THREE.MeshStandardMaterial({ color: '#333d4a', roughness: 0.44, metalness: 0.44 });
      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#242c38', roughness: 0.36, metalness: 0.72 });
      const steelMat = new THREE.MeshStandardMaterial({ color: '#8e9ba9', roughness: 0.25, metalness: 0.8 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.12 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.32, metalness: 0.22 });
      const bioGlowMat = new THREE.MeshStandardMaterial({
        color: '#22ebd0',
        emissive: MARATHON_PALETTE.bioTeal,
        emissiveIntensity: 1.9,
        roughness: 0.18,
      });
      const cyanRailGlowMat = new THREE.MeshStandardMaterial({
        color: '#5eead4',
        emissive: '#14b8a6',
        emissiveIntensity: 2.1,
        roughness: 0.15,
      });
      const breechCheekMat = new THREE.MeshStandardMaterial({
        map: createDT02BreechCheekTexture(),
        roughness: 0.24,
        metalness: 0.12,
      });
      const plinthVentMat = new THREE.MeshStandardMaterial({
        map: createDT02PlinthFaceTexture('vent'),
        roughness: 0.44,
        metalness: 0.38,
      });
      const plinthRearMat = new THREE.MeshStandardMaterial({
        map: createDT02PlinthFaceTexture('rear'),
        roughness: 0.44,
        metalness: 0.38,
      });

      // 1. Heavy flared matte-carbon octagonal base apron (y = 0.00..0.30m)
      const baseApron = new THREE.Mesh(
        createChamferedFrustumGeometry(5.55, 5.55, 5.22, 5.22, 0.3, 1.15, 1.05),
        darkCarbonMat
      );
      baseApron.position.set(cx, 0, cz);
      baseApron.castShadow = true;
      baseApron.receiveShadow = true;
      group.add(baseApron);

      // 2. Main sloped heavy octagonal armored pedestal bunker (y = 0.28..1.58m)
      const plinthH = 1.3;
      const plinthBody = new THREE.Mesh(
        createChamferedFrustumGeometry(5.1, 5.1, 3.88, 3.88, plinthH, 1.04, 0.78),
        slateArmorMat
      );
      plinthBody.position.set(cx, 0.28, cz);
      plinthBody.castShadow = true;
      plinthBody.receiveShadow = true;
      group.add(plinthBody);

      // 3. Four heavy structural diagonal corner buttress legs & lock-tab pylons (Page 3 Hero 3/4)
      const buttressCorners: Array<[number, number, number]> = [
        [-1, -1, Math.PI * 0.25],
        [1, -1, -Math.PI * 0.25],
        [1, 1, -Math.PI * 0.75],
        [-1, 1, Math.PI * 0.75],
      ];
      for (const [sx, sz, ry] of buttressCorners) {
        const legGrp = new THREE.Group();
        legGrp.position.set(cx + sx * 2.02, 0, cz + sz * 2.02);
        legGrp.rotation.y = ry;

        // Ground stabilizer foot pad
        const foot = new THREE.Mesh(createChamferedFrustumGeometry(0.92, 0.92, 0.72, 0.74, 0.28, 0.14, 0.1), darkCarbonMat);
        foot.position.set(0, 0, -0.18);
        foot.castShadow = true;
        legGrp.add(foot);

        // Angled heavy armored leg rib leaning inward into bunker corner
        const rib = new THREE.Mesh(createRoundedBoxGeometry(0.68, 1.24, 0.54, 0.06, 2), slateArmorMat);
        rib.position.set(0, 0.72, 0.04);
        rib.rotation.x = 0.34;
        rib.castShadow = true;
        legGrp.add(rib);

        // Recessed dark vertical spine channel + metallic lock-tab badge on outer face
        const spine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 0.1), darkCarbonMat);
        spine.position.set(0, 0.72, -0.22);
        spine.rotation.x = 0.34;
        legGrp.add(spine);

        const capClamp = new THREE.Mesh(createRoundedBoxGeometry(0.56, 0.22, 0.44, 0.04, 2), gunmetalMat);
        capClamp.position.set(0, 1.38, 0.22);
        legGrp.add(capClamp);

        group.add(legGrp);
      }

      // 4. Sloped armor wall faceplates + Glowing Bio-Teal Capacitor Status Vent Bays (-X, +X, -Z)
      const wallSlope = Math.atan2(0.61, plinthH); // ~0.438 rad
      const wallMidDist = (5.1 + 3.88) * 0.25 + 0.02; // ~2.265m
      const wallMidY = 0.28 + plinthH * 0.5;
      const wallSlantH = Math.hypot(0.61, plinthH) - 0.08;

      const ventSides: Array<[number, number, number]> = [
        [-wallMidDist, 0, -Math.PI / 2], // -X face (Hero 3/4 left face!)
        [wallMidDist, 0, Math.PI / 2],   // +X face
        [0, -wallMidDist, Math.PI],      // -Z face
      ];
      for (const [ox, oz, ry] of ventSides) {
        const sideGrp = new THREE.Group();
        sideGrp.position.set(cx + ox, wallMidY, cz + oz);
        sideGrp.rotation.y = ry;

        const plate = new THREE.Mesh(new THREE.BoxGeometry(2.58, wallSlantH, 0.04), plinthVentMat);
        plate.rotation.x = -wallSlope;
        sideGrp.add(plate);

        // Recessed Bio-Teal illuminated louvered capacitor vent housing (clean depth separation, zero z-fighting)
        const ventPivot = new THREE.Group();
        ventPivot.rotation.x = -wallSlope;
        ventPivot.position.set(0, -0.04, 0.055);

        const ventFrame = new THREE.Mesh(createRoundedBoxGeometry(1.54, 0.72, 0.1, 0.04, 2), darkCarbonMat);
        ventPivot.add(ventFrame);
        const ventGlowBack = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.5, 0.02), bioGlowMat);
        ventGlowBack.position.set(0, 0, 0.062);
        ventPivot.add(ventGlowBack);
        // Horizontal dark cooling louver slats sitting cleanly proud of the glowing capacitor core
        for (let li = -2; li <= 2; li++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.042, 0.04), darkCarbonMat);
          slat.position.set(0, li * 0.092, 0.092);
          ventPivot.add(slat);
        }
        // Vertical outer trim posts framing the louver slats cleanly
        for (const vx of [-0.68, 0.68]) {
          const vPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.06), darkCarbonMat);
          vPost.position.set(vx, 0, 0.085);
          ventPivot.add(vPost);
        }
        sideGrp.add(ventPivot);
        group.add(sideGrp);
      }

      // Rear (+Z) armor wall framing the centered conveyor belt intake
      const rearWallGrp = new THREE.Group();
      rearWallGrp.position.set(cx, wallMidY, cz + wallMidDist);
      const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(2.58, wallSlantH, 0.04), plinthRearMat);
      rearPlate.rotation.x = -wallSlope;
      rearWallGrp.add(rearPlate);
      group.add(rearWallGrp);

      // 5. Centered Rear (+Z) Signal Orange Conveyor Belt Ordnance Intake Chute (lx=1 -> x=2.0, z=4.55..4.95)
      const chuteGrp = new THREE.Group();
      chuteGrp.position.set(cx, 0, 4.46);
      const chuteBody = new THREE.Mesh(createRoundedBoxGeometry(1.66, 1.24, 0.86, 0.07, 2), darkCarbonMat);
      chuteBody.position.set(0, 0.84, -0.08);
      chuteBody.castShadow = true;
      chuteGrp.add(chuteBody);
      // Sloped armored fairing hood tying chute into sloped plinth wall
      const chuteHood = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.28, 0.56), slateArmorMat);
      chuteHood.position.set(0, 1.44, -0.34);
      chuteHood.rotation.x = 0.42;
      chuteGrp.add(chuteHood);
      const chuteVoid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.92, 0.72), deepVoidMat);
      chuteVoid.position.set(0, 0.84, 0.06);
      chuteGrp.add(chuteVoid);
      // Bold Signal Orange (#f97316) chamfered U-collar bezel
      const chuteTop = new THREE.Mesh(createRoundedBoxGeometry(1.52, 0.14, 0.24, 0.04, 2), orangeMat);
      chuteTop.position.set(0, 1.36, 0.32);
      chuteGrp.add(chuteTop);
      const chuteBot = new THREE.Mesh(createRoundedBoxGeometry(1.52, 0.12, 0.24, 0.04, 2), orangeMat);
      chuteBot.position.set(0, 0.34, 0.32);
      chuteGrp.add(chuteBot);
      for (const sx of [-0.69, 0.69]) {
        const chuteSide = new THREE.Mesh(createRoundedBoxGeometry(0.15, 1.12, 0.24, 0.04, 2), orangeMat);
        chuteSide.position.set(sx, 0.85, 0.32);
        chuteGrp.add(chuteSide);
      }
      // Internal chrome transfer roller
      const chuteRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.22, 12), steelMat);
      chuteRoller.rotation.z = Math.PI / 2;
      chuteRoller.position.set(0, 0.54, 0.24);
      chuteGrp.add(chuteRoller);
      group.add(chuteGrp);

      // 6. Upper Bunker Deck Cap with Glowing Bio-Teal Perimeter Accent Strips & Lock-Tabs (y = 1.56..1.76m)
      const topDeck = new THREE.Mesh(
        createChamferedFrustumGeometry(3.84, 3.84, 3.6, 3.6, 0.14, 0.76, 0.72),
        darkCarbonMat
      );
      topDeck.position.set(cx, 1.56, cz);
      group.add(topDeck);

      // Crisp glowing Bio-Teal edge accent light bars along the 4 deck edges
      const deckStripOffsets: Array<[number, number, number]> = [
        [0, -1.86, 0],
        [0, 1.86, 0],
        [-1.86, 0, Math.PI / 2],
        [1.86, 0, Math.PI / 2],
      ];
      for (const [dx, dz, ry] of deckStripOffsets) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.055, 0.06), bioGlowMat);
        strip.position.set(cx + dx, 1.62, cz + dz);
        strip.rotation.y = ry;
        group.add(strip);
      }

      // 7. Heavy Machined Precision Slewing Bearing Ring & Turntable Collar (y = 1.68..2.34m)
      const slewFlange = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.68, 0.18, 28), darkCarbonMat);
      slewFlange.position.set(cx, 1.77, cz);
      slewFlange.castShadow = true;
      group.add(slewFlange);

      const slewGear = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.5, 0.2, 28), steelMat);
      slewGear.position.set(cx, 1.96, cz);
      group.add(slewGear);

      const slewCrown = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.44, 0.26, 24), gunmetalMat);
      slewCrown.position.set(cx, 2.18, cz);
      slewCrown.castShadow = true;
      group.add(slewCrown);

      // 8. Rotating Heavy Electromagnetic Railgun Head (dynamic pivot at y = 2.34m, barrels point +Z!)
      const headPivot = new THREE.Group();
      headPivot.position.set(cx, 2.34, cz);
      headPivot.userData.dynamic = true;

      // Dark matte-carbon yoke cradle & trunnion base
      const yokeBase = new THREE.Mesh(createChamferedFrustumGeometry(2.08, 2.38, 1.88, 2.12, 0.42, 0.24, 0.2), darkCarbonMat);
      yokeBase.position.set(0, 0, -0.18);
      yokeBase.castShadow = true;
      headPivot.add(yokeBase);

      // Central matte-carbon breech block housing the rail accelerator core
      const coreBreech = new THREE.Mesh(createRoundedBoxGeometry(1.16, 1.24, 2.32, 0.08, 2), gunmetalMat);
      coreBreech.position.set(0, 0.92, -0.22);
      coreBreech.castShadow = true;
      headPivot.add(coreBreech);

      // Twin sculpted glossy Chalk-White ceramic armored breech cheek pods ("DT-02 + CYBERACME // RAIL")
      for (const sx of [-1, 1]) {
        const cheekGrp = new THREE.Group();
        cheekGrp.position.set(sx * 0.86, 0.96, -0.28);

        // Main angular chalk-white ceramic armor housing
        const cheekShell = new THREE.Mesh(createRoundedBoxGeometry(0.62, 1.28, 2.28, 0.09, 2), chalkMat);
        cheekShell.castShadow = true;
        cheekShell.receiveShadow = true;
        cheekGrp.add(cheekShell);

        // Sloped forward nose bevel on each cheek shroud
        const cheekNose = new THREE.Mesh(createRoundedBoxGeometry(0.54, 0.96, 0.56, 0.06, 2), chalkMat);
        cheekNose.position.set(-sx * 0.04, -0.06, 1.16);
        cheekNose.rotation.x = 0.28;
        cheekGrp.add(cheekNose);

        // Outer Swiss stencil graphic plate ("DT-02 + CYBERACME // RAIL")
        const stencilPlate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.06, 1.72), breechCheekMat);
        stencilPlate.position.set(sx * 0.315, 0.02, -0.04);
        cheekGrp.add(stencilPlate);

        // Dark recessed rear cooling louvers cleanly positioned behind the cheek stencil plaque
        for (let vi = 0; vi < 4; vi++) {
          const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.055), darkCarbonMat);
          vent.position.set(sx * 0.31, -0.44, -0.96 + vi * 0.11);
          cheekGrp.add(vent);
        }
        headPivot.add(cheekGrp);
      }

      // Glossy Chalk-White upper bridge arch / overhead recoil spine connecting both cheeks
      const topArch = new THREE.Mesh(createRoundedBoxGeometry(1.88, 0.34, 1.98, 0.07, 2), chalkMat);
      topArch.position.set(0, 1.66, -0.24);
      topArch.castShadow = true;
      headPivot.add(topArch);

      // Dark carbon central dorsal cooling spine & carry handle rail
      const dorsalSpine = new THREE.Mesh(createRoundedBoxGeometry(0.64, 0.16, 1.62, 0.04, 2), darkCarbonMat);
      dorsalSpine.position.set(0, 1.84, -0.18);
      headPivot.add(dorsalSpine);

      // Rear twin cylindrical high-voltage capacitor canisters with glowing Bio-Teal charge end-caps
      for (const cxOff of [-0.46, 0.46]) {
        const capDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.92, 16), gunmetalMat);
        capDrum.rotation.x = Math.PI / 2;
        capDrum.position.set(cxOff, 1.04, -1.72);
        capDrum.castShadow = true;
        headPivot.add(capDrum);

        const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.14, 16), chalkMat);
        capBand.rotation.x = Math.PI / 2;
        capBand.position.set(cxOff, 1.04, -1.58);
        headPivot.add(capBand);

        const capGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16), bioGlowMat);
        capGlow.rotation.x = Math.PI / 2;
        capGlow.position.set(cxOff, 1.04, -2.18);
        headPivot.add(capGlow);
      }

      // Vertical telemetry whip antenna rising from rear-left cheek (matches Page 3 Hero/Rear silhouette!)
      const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 10), darkCarbonMat);
      antBase.position.set(-0.92, 1.72, -1.08);
      headPivot.add(antBase);
      const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.86, 8), darkCarbonMat);
      antMast.position.set(-0.92, 2.2, -1.08);
      headPivot.add(antMast);
      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), bioGlowMat);
      antTip.position.set(-0.92, 2.64, -1.08);
      headPivot.add(antTip);

      // 9. Iconic Long Stacked Electromagnetic Railgun Accelerator Assembly (z = +0.55..+4.15m pointing +Z!)
      // Upper & Lower glossy Chalk-White outer ceramic rail shrouds
      const upperShroud = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.34, 3.35, 0.05, 2), chalkMat);
      upperShroud.position.set(0, 1.38, 2.38);
      upperShroud.castShadow = true;
      headPivot.add(upperShroud);

      const lowerShroud = new THREE.Mesh(createRoundedBoxGeometry(0.64, 0.28, 3.25, 0.05, 2), chalkMat);
      lowerShroud.position.set(0, 0.64, 2.32);
      lowerShroud.castShadow = true;
      headPivot.add(lowerShroud);

      // Dark carbon heavy side rail clamp frames & muzzle cooling vent hashes
      for (const sx of [-1, 1]) {
        const sideRailBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 3.12), darkCarbonMat);
        sideRailBar.position.set(sx * 0.32, 1.34, 2.34);
        headPivot.add(sideRailBar);

        const lowerRailBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 3.02), darkCarbonMat);
        lowerRailBar.position.set(sx * 0.31, 0.68, 2.28);
        headPivot.add(lowerRailBar);

        // Twin glowing Bio-Teal / Electric Cyan electromagnetic accelerator coil rails along the open channel!
        const railGlow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 3.18), cyanRailGlowMat);
        railGlow.position.set(sx * 0.26, 1.01, 2.36);
        headPivot.add(railGlow);

        // Precision machined muzzle fork tips
        const muzzleFork = new THREE.Mesh(createRoundedBoxGeometry(0.16, 0.88, 0.24, 0.03, 2), gunmetalMat);
        muzzleFork.position.set(sx * 0.26, 1.01, 4.02);
        headPivot.add(muzzleFork);
      }

      // Dark central electromagnetic accelerator bore core + glowing interior flux strip
      const railCoreSpine = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 3.1), darkCarbonMat);
      railCoreSpine.position.set(0, 1.01, 2.22);
      headPivot.add(railCoreSpine);

      // Machined steel electromagnetic coil ribs spaced down the barrel length
      for (let ci = 0; ci < 5; ci++) {
        const coilRib = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.12), gunmetalMat);
        coilRib.position.set(0, 1.48, 1.12 + ci * 0.62);
        headPivot.add(coilRib);
      }

      // Glowing Bio-Teal front railgun targeting optic / status LED
      const railLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.14, 0.14),
        new THREE.MeshStandardMaterial({
          color: '#22ebd0',
          emissive: MARATHON_PALETTE.bioTeal,
          emissiveIntensity: 2.0,
          roughness: 0.18,
        })
      );
      railLed.position.set(0, 1.01, 3.82);
      headPivot.add(railLed);
      led = railLed;

      group.add(headPivot);
      animPart = headPivot;
    } else if (type === 'radar_tower') {
      // =========================================================================
      // WAR-EFFORT ASSET 03/15: TACTICAL RADAR TOWER (RD-01) — 3×3 footprint, ~12.5m tall
      // Faithful Marathon Graphic Realism hero model (Concept Sheet Page 4)
      // Local X: [-1.0..+5.0] (cx = +2.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // =========================================================================
      const cx = 2.0;
      const cz = 2.0;

      const darkCarbonMat = new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.48, metalness: 0.58 });
      const slateMat = new THREE.MeshStandardMaterial({ color: '#303946', roughness: 0.44, metalness: 0.46 });
      const trussSteelMat = new THREE.MeshStandardMaterial({ color: '#262f3b', roughness: 0.38, metalness: 0.7 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.12 });
      const limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.3, metalness: 0.16 });
      const tealGlowMat = new THREE.MeshStandardMaterial({
        color: '#22ebd0',
        emissive: MARATHON_PALETTE.bioTeal,
        emissiveIntensity: 1.9,
        roughness: 0.18,
      });
      const bunkerFaceMat = new THREE.MeshStandardMaterial({
        map: createRD01BunkerFaceTexture(),
        roughness: 0.42,
        metalness: 0.34,
      });

      // Helper to place a crisp 3D steel truss strut between any two exact points
      const addStrut = (
        parent: THREE.Object3D,
        a: THREE.Vector3,
        b: THREE.Vector3,
        radius: number,
        mat: THREE.Material,
        radialSegs = 6
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        if (len < 1e-4) return;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegs), mat);
        cyl.position.copy(a).addScaledVector(dir, 0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        cyl.castShadow = true;
        parent.add(cyl);
      };

      // 1. Armored Telemetry Server Bunker Base (y = 0.00..2.74m)
      const baseFoot = new THREE.Mesh(
        createChamferedFrustumGeometry(5.26, 5.26, 5.0, 5.0, 0.28, 0.46, 0.42),
        darkCarbonMat
      );
      baseFoot.position.set(cx, 0, cz);
      baseFoot.castShadow = true;
      baseFoot.receiveShadow = true;
      group.add(baseFoot);

      const bunkerCore = new THREE.Mesh(
        createChamferedFrustumGeometry(4.84, 4.84, 4.62, 4.62, 2.26, 0.38, 0.34),
        slateMat
      );
      bunkerCore.position.set(cx, 0.28, cz);
      bunkerCore.castShadow = true;
      bunkerCore.receiveShadow = true;
      group.add(bunkerCore);

      const bunkerRoof = new THREE.Mesh(
        createChamferedFrustumGeometry(4.56, 4.56, 4.16, 4.16, 0.22, 0.34, 0.3),
        darkCarbonMat
      );
      bunkerRoof.position.set(cx, 2.54, cz);
      group.add(bunkerRoof);

      // Front (+Z) & Rear (-Z) crisp Swiss stencil bunker faceplates ("RD-01 + CYBERACME // RECON")
      for (const sz of [-1, 1]) {
        const facePlate = new THREE.Mesh(new THREE.BoxGeometry(3.72, 2.02, 0.06), bunkerFaceMat);
        facePlate.position.set(cx, 1.4, cz + sz * 2.38);
        if (sz < 0) facePlate.rotation.y = Math.PI;
        group.add(facePlate);

        // Upper recessed Bio-Teal telemetry indicator strip on bunker crown
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.08), tealGlowMat);
        bar.position.set(cx, 2.52, cz + sz * 2.32);
        group.add(bar);
        if (sz === 1) led = bar;
      }

      // Left (-X) & Right (+X) flanks: 3 glossy Chalk-White vertical modular server blade pods!
      for (const sx of [-1, 1]) {
        // Recessed dark bay trim frame
        const bayTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.08, 3.68), darkCarbonMat);
        bayTrim.position.set(cx + sx * 2.36, 1.38, cz);
        group.add(bayTrim);

        for (const bz of [-1.08, 0, 1.08]) {
          // Sculpted chalk-white server cabinet blade module
          const blade = new THREE.Mesh(createRoundedBoxGeometry(0.46, 1.72, 0.88, 0.08, 2), chalkMat);
          blade.position.set(cx + sx * 2.46, 1.24, cz + bz);
          blade.castShadow = true;
          blade.receiveShadow = true;
          group.add(blade);

          // Fine dark vertical service seam + glowing Bio-Teal status pill on upper shoulder
          const bladeSeam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.18, 0.04), darkCarbonMat);
          bladeSeam.position.set(cx + sx * 2.68, 1.18, cz + bz);
          group.add(bladeSeam);

          const bladeLed = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.42), tealGlowMat);
          bladeLed.position.set(cx + sx * 2.42, 2.32, cz + bz);
          group.add(bladeLed);
        }
      }

      // 2. Three-Stage Tapered Matte-Carbon Steel Lattice Mast (y = 2.74..10.30m)
      // Base mount pedestal collar on bunker roof
      const mastMount = new THREE.Mesh(
        createChamferedFrustumGeometry(2.42, 2.42, 2.08, 2.08, 0.3, 0.24, 0.2),
        darkCarbonMat
      );
      mastMount.position.set(cx, 2.74, cz);
      group.add(mastMount);

      const bayYs = [2.98, 5.42, 7.86, 10.28];
      const bayHalfs = [0.92, 0.76, 0.62, 0.5];
      const cornerSigns: Array<[number, number]> = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];

      // 4 continuous tapered steel corner legs + 3 full bays of crisp X-bracing struts
      for (let bi = 0; bi < 3; bi++) {
        const y0 = bayYs[bi];
        const y1 = bayYs[bi + 1];
        const h0 = bayHalfs[bi];
        const h1 = bayHalfs[bi + 1];

        for (let ci = 0; ci < 4; ci++) {
          const [sx0, sz0] = cornerSigns[ci];
          const [sx1, sz1] = cornerSigns[(ci + 1) % 4];

          const p00 = new THREE.Vector3(cx + sx0 * h0, y0, cz + sz0 * h0);
          const p01 = new THREE.Vector3(cx + sx0 * h1, y1, cz + sz0 * h1);
          const p10 = new THREE.Vector3(cx + sx1 * h0, y0, cz + sz1 * h0);
          const p11 = new THREE.Vector3(cx + sx1 * h1, y1, cz + sz1 * h1);

          // Primary corner leg beam
          addStrut(group, p00, p01, 0.095, trussSteelMat, 8);
          // Crisp double X-bracing (split each bay into 2 stacked X-frames for sleek aerospace density)
          const pm0 = new THREE.Vector3().lerpVectors(p00, p01, 0.5);
          const pm1 = new THREE.Vector3().lerpVectors(p10, p11, 0.5);
          // Horizontal mid-bay crossbar
          addStrut(group, pm0, pm1, 0.042, trussSteelMat, 6);
          // Lower half X
          addStrut(group, p00, pm1, 0.045, trussSteelMat, 6);
          addStrut(group, p10, pm0, 0.045, trussSteelMat, 6);
          // Upper half X
          addStrut(group, pm0, p11, 0.045, trussSteelMat, 6);
          addStrut(group, pm1, p01, 0.045, trussSteelMat, 6);
        }
      }

      // 3 Bold Acid-Lime (#b8e617) Horizontal Structural Collar Brace Rings (y = 5.42, 7.86, 10.22m)
      const collarSpecs: Array<[number, number, number]> = [
        [5.42, 1.72, 0.24],
        [7.86, 1.44, 0.22],
        [10.22, 1.24, 0.26],
      ];
      for (const [ry, span, thick] of collarSpecs) {
        // Hollow 4-bar Acid-Lime rectangular collar frame wrapping cleanly around the lattice
        const barW = 0.16;
        for (const sz of [-1, 1]) {
          const barZ = new THREE.Mesh(new THREE.BoxGeometry(span, thick, barW), limeMat);
          barZ.position.set(cx, ry, cz + sz * (span * 0.5 - barW * 0.5));
          barZ.castShadow = true;
          group.add(barZ);
        }
        for (const sx of [-1, 1]) {
          const barX = new THREE.Mesh(new THREE.BoxGeometry(barW, thick, span - barW * 2), limeMat);
          barX.position.set(cx + sx * (span * 0.5 - barW * 0.5), ry, cz);
          barX.castShadow = true;
          group.add(barX);
        }
      }

      // Central Glowing Bio-Teal Fiber-Optic Waveguide Conduit Core rising through the lattice!
      const centralSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.42, 10), darkCarbonMat);
      centralSpine.position.set(cx, 6.65, cz);
      group.add(centralSpine);
      for (const [ox, oz] of [
        [-0.22, -0.22],
        [0.22, -0.22],
        [0.22, 0.22],
        [-0.22, 0.22],
      ]) {
        const fiber = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 7.36, 8), tealGlowMat);
        fiber.position.set(cx + ox, 6.64, cz + oz);
        group.add(fiber);
      }

      // 3. Rotating Faceted Chalk-White Parabolic Phased-Array Radar Dish (dynamic pivot at y = 10.36m!)
      const dishPivot = new THREE.Group();
      dishPivot.position.set(cx, 10.36, cz);
      dishPivot.userData.dynamic = true;

      // Azimuth motor turntable & elevation actuator pedestal
      const slewNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.36, 16), darkCarbonMat);
      slewNeck.position.set(0, 0.18, 0);
      dishPivot.add(slewNeck);

      const driveHousing = new THREE.Mesh(createRoundedBoxGeometry(0.86, 0.92, 0.92, 0.08, 2), slateMat);
      driveHousing.position.set(0, 0.78, -0.14);
      driveHousing.castShadow = true;
      dishPivot.add(driveHousing);

      // Rear glowing Bio-Teal telemetry diagnostic bar on actuator housing (Page 4 Rear view)
      const rearTelemetry = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.06), tealGlowMat);
      rearTelemetry.position.set(0, 0.82, -0.6);
      dishPivot.add(rearTelemetry);

      // Tilted Parabolic Dish Assembly (angled upward ~36° facing +Z!)
      const dishTilt = new THREE.Group();
      dishTilt.position.set(0, 1.38, 0.24);
      dishTilt.rotation.x = -0.66; // Tilts dish skyward ~38° toward orbit (matches Page 4 Side & Hero views!)

      // Build genuine 8-faceted elliptical concave parabolic dish geometry (wide 5.2m × 3.2m saucer!)
      const rxOuter = 2.62;
      const ryOuter = 1.62;
      const rxInner = 0.56;
      const ryInner = 0.42;
      const bowlDepth = 0.58;
      const segs = 8;

      const buildDishSurface = (zOffset: number, flipNormal: boolean): THREE.BufferGeometry => {
        const pos: number[] = [];
        const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
          if (flipNormal) pos.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
          else pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        };
        const centerPt: [number, number, number] = [0, 0, zOffset];
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2 + Math.PI / segs;
          const a1 = ((i + 1) / segs) * Math.PI * 2 + Math.PI / segs;
          const i0: [number, number, number] = [Math.cos(a0) * rxInner, Math.sin(a0) * ryInner, zOffset + 0.06];
          const i1: [number, number, number] = [Math.cos(a1) * rxInner, Math.sin(a1) * ryInner, zOffset + 0.06];
          const o0: [number, number, number] = [Math.cos(a0) * rxOuter, Math.sin(a0) * ryOuter, zOffset + bowlDepth];
          const o1: [number, number, number] = [Math.cos(a1) * rxOuter, Math.sin(a1) * ryOuter, zOffset + bowlDepth];
          pushTri(centerPt, i0, i1);
          pushTri(i0, o0, o1);
          pushTri(i0, o1, i1);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        return g;
      };

      // Concave glossy stark Chalk-White inner parabolic reflector facets
      const frontDish = new THREE.Mesh(buildDishSurface(0.02, false), chalkMat);
      frontDish.castShadow = true;
      frontDish.receiveShadow = true;
      dishTilt.add(frontDish);

      // Matte light-ceramic armored rear parabolic backing shell framed by dark carbon radial ribs (Page 4 Rear view)
      const backDishMat = new THREE.MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.34, metalness: 0.22 });
      const backDish = new THREE.Mesh(buildDishSurface(-0.14, true), backDishMat);
      backDish.castShadow = true;
      dishTilt.add(backDish);

      // Thick dark matte-carbon perimeter rim beams + 8 crisp front & rear radial seam ribs!
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2 + Math.PI / segs;
        const a1 = ((i + 1) / segs) * Math.PI * 2 + Math.PI / segs;
        const o0 = new THREE.Vector3(Math.cos(a0) * rxOuter, Math.sin(a0) * ryOuter, bowlDepth - 0.04);
        const o1 = new THREE.Vector3(Math.cos(a1) * rxOuter, Math.sin(a1) * ryOuter, bowlDepth - 0.04);
        const i0 = new THREE.Vector3(Math.cos(a0) * rxInner, Math.sin(a0) * ryInner, 0.08);
        const i0Back = new THREE.Vector3(Math.cos(a0) * rxInner, Math.sin(a0) * ryInner, -0.14);
        const o0Back = new THREE.Vector3(Math.cos(a0) * rxOuter, Math.sin(a0) * ryOuter, bowlDepth - 0.16);
        // Perimeter outer rim frame
        addStrut(dishTilt, o0, o1, 0.095, darkCarbonMat, 6);
        // Dark radial facet divider seam rib (front + back)
        addStrut(dishTilt, i0, o0, 0.032, darkCarbonMat, 6);
        addStrut(dishTilt, i0Back, o0Back, 0.038, darkCarbonMat, 6);
      }

      // Rear dark backing structural crossbar frame
      const backHub = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.24, 12), darkCarbonMat);
      backHub.rotation.x = Math.PI / 2;
      backHub.position.set(0, 0, -0.22);
      dishTilt.add(backHub);

      // Central Glowing Bio-Teal Flared Waveguide Feed Horn & Tripod Struts (Page 4 Hero/Front!)
      const hornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.34, 14), darkCarbonMat);
      hornBase.rotation.x = Math.PI / 2;
      hornBase.position.set(0, 0, 0.24);
      dishTilt.add(hornBase);

      const hornGlowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.44, 16), tealGlowMat);
      hornGlowCore.rotation.x = Math.PI / 2;
      hornGlowCore.position.set(0, 0, 0.56);
      dishTilt.add(hornGlowCore);

      const hornCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.14, 16), darkCarbonMat);
      hornCap.rotation.x = Math.PI / 2;
      hornCap.position.set(0, 0, 0.82);
      dishTilt.add(hornCap);

      const hornEmitter = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), tealGlowMat);
      hornEmitter.position.set(0, 0, 0.94);
      dishTilt.add(hornEmitter);

      // 3 angled dark carbon tripod struts supporting the feed horn collar
      for (let ti = 0; ti < 3; ti++) {
        const ang = (ti / 3) * Math.PI * 2 + Math.PI / 6;
        const anchor = new THREE.Vector3(Math.cos(ang) * 1.45, Math.sin(ang) * 0.95, 0.34);
        const tip = new THREE.Vector3(Math.cos(ang) * 0.28, Math.sin(ang) * 0.28, 0.74);
        addStrut(dishTilt, anchor, tip, 0.042, darkCarbonMat, 6);
      }

      // 3 Glowing Bio-Teal Rim Calibration Beacon Pods (left wingtip, right wingtip, top crest)
      for (const [bx, by] of [
        [-rxOuter - 0.04, 0],
        [rxOuter + 0.04, 0],
        [0, ryOuter + 0.04],
      ]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.22), darkCarbonMat);
        pod.position.set(bx, by, bowlDepth - 0.04);
        dishTilt.add(pod);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), tealGlowMat);
        beacon.position.set(bx, by, bowlDepth + 0.08);
        dishTilt.add(beacon);
      }

      dishPivot.add(dishTilt);
      group.add(dishPivot);
      animPart = dishPivot;
    } else if (type === 'unit_fabricator') {
      // =========================================================================
      // WAR-EFFORT ASSET 04/15: UNIT FABRICATOR BAY (UF-01) — 4×5 footprint (~6.2m tall)
      // Faithful Marathon Graphic Realism hero model (Concept Sheet Page 5)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+9.0] (cz = +4.0)
      // Open exit bay on front (z=-1.0); 3 rear belt inputs on back (z=+9.0) at lx=1, 2, 3 (x=2, 4, 6)
      // =========================================================================
      hasCustomBeltPorts = true;
      const cx = 3.0;
      const cz = 4.0;

      const darkCarbonMat = new THREE.MeshStandardMaterial({ color: '#1a2029', roughness: 0.48, metalness: 0.6 });
      const slateWallMat = new THREE.MeshStandardMaterial({ color: '#3f4956', roughness: 0.44, metalness: 0.36 });
      const interiorWallMat = new THREE.MeshStandardMaterial({ color: '#27303b', roughness: 0.56, metalness: 0.42 });
      const steelMat = new THREE.MeshStandardMaterial({ color: '#8f9ba8', roughness: 0.28, metalness: 0.78 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.12 });
      const limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.28, metalness: 0.16 });
      const limeGlowMat = new THREE.MeshStandardMaterial({
        color: '#cbff1c',
        emissive: MARATHON_PALETTE.acidLime,
        emissiveIntensity: 1.9,
        roughness: 0.18,
      });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.32, metalness: 0.24 });
      const sideGraphicMat = new THREE.MeshStandardMaterial({
        map: createUF01SideWallTexture(),
        roughness: 0.42,
        metalness: 0.34,
      });

      // 1. Heavy Hangar Floor Slab, Interior Assembly Deck & Ribbed Front Deployment Ramp
      const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(7.72, 0.36, 9.4), darkCarbonMat);
      floorDeck.position.set(cx, 0.18, cz + 0.1);
      floorDeck.castShadow = true;
      floorDeck.receiveShadow = true;
      group.add(floorDeck);

      const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.04, 8.6), interiorWallMat);
      interiorFloor.position.set(cx, 0.37, cz + 0.05);
      interiorFloor.receiveShadow = true;
      group.add(interiorFloor);

      // Glowing Acid-Lime safety guide rails lining both sides of interior bay floor
      for (const gx of [-2.45, 2.45]) {
        const floorGuide = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 8.2), limeGlowMat);
        floorGuide.position.set(cx + gx, 0.38, cz);
        group.add(floorGuide);
      }

      // Angled ribbed brushed-steel front exit deployment ramp (Page 5 Hero 3/4)
      const rampGrp = new THREE.Group();
      rampGrp.position.set(cx, 0.18, -1.25);
      const rampSlope = 0.23;
      const rampPlate = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.12, 1.85), steelMat);
      rampPlate.rotation.x = -rampSlope;
      rampPlate.receiveShadow = true;
      rampGrp.add(rampPlate);
      for (let ri = -5; ri <= 5; ri++) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.035, 0.065), darkCarbonMat);
        tread.position.set(0, 0.068 - ri * 0.034, ri * 0.145);
        tread.rotation.x = -rampSlope;
        rampGrp.add(tread);
      }
      // Dark side curb cheeks on ramp
      for (const rx of [-1.72, 1.72]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 1.85), darkCarbonMat);
        curb.position.set(rx, 0.02, 0);
        curb.rotation.x = -rampSlope;
        rampGrp.add(curb);
      }
      group.add(rampGrp);

      // 2. Sloped Brutalist Armored Hangar Walls (Extruded hollow trapezoidal arch shell! y = 0.32..5.28m)
      // Outer footprint tapers smoothly from width 7.80m at base to 6.10m at eaves (matches Page 5 Front & Rear!)
      const hullShape = new THREE.Shape();
      hullShape.moveTo(-3.9, 0.32);
      hullShape.lineTo(3.9, 0.32);
      hullShape.lineTo(3.05, 5.18);
      hullShape.lineTo(-3.05, 5.18);
      hullShape.closePath();

      // Carve clean chamfered interior hangar bay doorway opening
      const bayHole = new THREE.Path();
      bayHole.moveTo(-2.72, 0.36);
      bayHole.lineTo(-2.72, 3.88);
      bayHole.lineTo(-2.12, 4.46);
      bayHole.lineTo(2.12, 4.46);
      bayHole.lineTo(2.72, 3.88);
      bayHole.lineTo(2.72, 0.36);
      bayHole.closePath();
      hullShape.holes.push(bayHole);

      const shellExtrude = new THREE.ExtrudeGeometry(hullShape, {
        depth: 9.28,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2,
      });
      // Extrude runs along +Z from z=0..9.28; place starting at z=-0.56 -> ends at z=+8.72
      const shellMesh = new THREE.Mesh(shellExtrude, slateWallMat);
      shellMesh.position.set(cx, 0, -0.56);
      shellMesh.castShadow = true;
      shellMesh.receiveShadow = true;
      group.add(shellMesh);

      // Matte dark-carbon front portal fascia surround framing the glowing Acid-Lime doorway
      const frontFasciaGeo = new THREE.ExtrudeGeometry(hullShape, {
        depth: 0.24,
        bevelEnabled: false,
      });
      const frontFascia = new THREE.Mesh(frontFasciaGeo, darkCarbonMat);
      frontFascia.position.set(cx, 0, -0.7);
      group.add(frontFascia);

      // Sloped Left (-X) & Right (+X) Swiss Graphic Side Panels ("UF-01 + TRAXUS // ROBOTICS")
      const wallBatter = Math.atan2(3.9 - 3.05, 5.18 - 0.32); // ~0.173 rad inward tilt
      const sideSlantH = Math.hypot(0.85, 4.86) - 0.24;
      const sideMidX = (3.9 + 3.05) * 0.5 + 0.06; // ~3.535m from cx
      const sideMidY = (0.32 + 5.18) * 0.5;
      for (const sx of [-1, 1]) {
        const panelPivot = new THREE.Group();
        panelPivot.position.set(cx + sx * sideMidX, sideMidY, cz + 0.08);
        panelPivot.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        const graphicPlate = new THREE.Mesh(new THREE.BoxGeometry(8.65, sideSlantH, 0.04), sideGraphicMat);
        graphicPlate.rotation.x = -wallBatter;
        panelPivot.add(graphicPlate);
        group.add(panelPivot);
      }

      // 3. Iconic Glowing Acid-Lime Chamfered Portal Frame surrounding the Front Open Bay (z = -0.68m)
      const portalPieces: Array<[number, number, number, number, number]> = [
        [-2.74, 2.12, 0.16, 3.56, 0],            // Left vertical jamb
        [2.74, 2.12, 0.16, 3.56, 0],             // Right vertical jamb
        [-2.42, 4.18, 0.16, 0.88, -Math.PI / 4], // Top-left 45° chamfer
        [2.42, 4.18, 0.16, 0.88, Math.PI / 4],   // Top-right 45° chamfer
        [0, 4.48, 4.3, 0.18, 0],                 // Top lintel bar
      ];
      for (let pi = 0; pi < portalPieces.length; pi++) {
        const [px, py, pw, ph, rz] = portalPieces[pi];
        const bar = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.22), limeGlowMat);
        bar.position.set(cx + px, py, -0.68);
        bar.rotation.z = rz;
        group.add(bar);
        if (pi === 4) led = bar;
      }

      // 4. Curved Glossy Chalk-White Barrel-Vaulted Hangar Roof Shell (y = 5.16..5.95m, Page 5 Hero & Front!)
      const vaultShape = new THREE.Shape();
      vaultShape.moveTo(-2.96, 0);
      vaultShape.quadraticCurveTo(0, 1.38, 2.96, 0);
      vaultShape.lineTo(2.96, -0.14);
      vaultShape.lineTo(-2.96, -0.14);
      vaultShape.closePath();

      const vaultGeo = new THREE.ExtrudeGeometry(vaultShape, {
        depth: 9.05,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
      });
      const vaultMesh = new THREE.Mesh(vaultGeo, chalkMat);
      vaultMesh.position.set(cx, 5.16, -0.44);
      vaultMesh.castShadow = true;
      vaultMesh.receiveShadow = true;
      group.add(vaultMesh);

      // Subtle curved dark matte-carbon transverse roof rib bands hugging the white vault arc cleanly
      const ribShape = new THREE.Shape();
      ribShape.moveTo(-2.98, 0);
      ribShape.quadraticCurveTo(0, 1.44, 2.98, 0);
      ribShape.lineTo(2.98, -0.06);
      ribShape.quadraticCurveTo(0, 1.36, -2.98, -0.06);
      ribShape.closePath();
      const ribGeo = new THREE.ExtrudeGeometry(ribShape, { depth: 0.1, bevelEnabled: false });
      for (const rz of [0.8, 3.3, 5.8, 7.8]) {
        const rib = new THREE.Mesh(ribGeo, darkCarbonMat);
        rib.position.set(cx, 5.16, rz);
        group.add(rib);
      }

      // 5. Rear Armored Bulkhead Wall + 3 Sculpted Signal Orange Conveyor Intake Chutes (lx = 1, 2, 3 -> x = 2, 4, 6)
      const backBulkheadShape = new THREE.Shape();
      backBulkheadShape.moveTo(-3.86, 0.32);
      backBulkheadShape.lineTo(3.86, 0.32);
      backBulkheadShape.lineTo(3.02, 5.16);
      backBulkheadShape.lineTo(-3.02, 5.16);
      backBulkheadShape.closePath();
      const backWallGeo = new THREE.ExtrudeGeometry(backBulkheadShape, { depth: 0.42, bevelEnabled: false });
      const backWallMesh = new THREE.Mesh(backWallGeo, slateWallMat);
      backWallMesh.position.set(cx, 0, 8.32);
      backWallMesh.castShadow = true;
      group.add(backWallMesh);

      // Clean dark horizontal seam trim & recessed service access panel on rear bulkhead (Page 5 Rear Elevation)
      const rearUpperPanel = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.65, 0.08), darkCarbonMat);
      rearUpperPanel.position.set(cx, 3.45, 8.74);
      group.add(rearUpperPanel);
      for (let li = -2; li <= 2; li++) {
        const rearRib = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.08, 0.06), slateWallMat);
        rearRib.position.set(cx, 3.45 + li * 0.26, 8.78);
        group.add(rearRib);
      }

      // 3 Rear Signal Orange (#f97316) conveyor belt intake ports aligned to lx=1, 2, 3 (x = 2.0, 4.0, 6.0; z = 8.68..8.98)
      for (const bx of [2.0, 4.0, 6.0]) {
        const chuteGrp = new THREE.Group();
        chuteGrp.position.set(bx, 0, 8.74);
        const housing = new THREE.Mesh(createRoundedBoxGeometry(1.52, 1.32, 0.56, 0.06, 2), slateWallMat);
        housing.position.set(0, 0.92, -0.04);
        housing.castShadow = true;
        chuteGrp.add(housing);
        const voidBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 0.48), deepVoidMat);
        voidBox.position.set(0, 0.92, 0.06);
        chuteGrp.add(voidBox);
        // Signal Orange chamfered bezel frame
        const topLip = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.14, 0.22, 0.04, 2), orangeMat);
        topLip.position.set(0, 1.46, 0.2);
        chuteGrp.add(topLip);
        const botLip = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.14, 0.22, 0.04, 2), orangeMat);
        botLip.position.set(0, 0.38, 0.2);
        chuteGrp.add(botLip);
        for (const ox of [-0.64, 0.64]) {
          const sideLip = new THREE.Mesh(createRoundedBoxGeometry(0.14, 1.18, 0.22, 0.04, 2), orangeMat);
          sideLip.position.set(ox, 0.92, 0.2);
          chuteGrp.add(sideLip);
        }
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.14, 10), steelMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(0, 0.56, 0.16);
        chuteGrp.add(roller);
        group.add(chuteGrp);
      }

      // 6. Rooftop Pressurized Acid-Lime & Chalk-White Gas Tanks + Front-Left Ceramic Insulator Power Mast
      const addRoofTank = (tx: number, tz: number, r: number, h: number, mat: THREE.Material) => {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), mat);
        body.position.set(tx, 5.45 + h * 0.5, tz);
        body.castShadow = true;
        group.add(body);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
        dome.position.set(tx, 5.45 + h, tz);
        group.add(dome);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.06, 0.14, 16), darkCarbonMat);
        collar.position.set(tx, 5.46, tz);
        group.add(collar);
      };
      // Right-side roof tank cluster (1 Acid-Lime + 2 Chalk-White tanks in dark rack, Page 5 Hero/Side)
      const rackRight = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 2.75), darkCarbonMat);
      rackRight.position.set(cx + 2.05, 5.38, 5.95);
      group.add(rackRight);
      addRoofTank(cx + 2.05, 4.95, 0.38, 0.96, limeMat);
      addRoofTank(cx + 2.05, 5.95, 0.36, 0.92, chalkMat);
      addRoofTank(cx + 2.05, 6.9, 0.34, 0.88, chalkMat);

      // Left-rear secondary roof tank pair
      const rackLeft = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 1.85), darkCarbonMat);
      rackLeft.position.set(cx - 2.05, 5.38, 6.35);
      group.add(rackLeft);
      addRoofTank(cx - 2.05, 5.9, 0.34, 0.84, limeMat);
      addRoofTank(cx - 2.05, 6.8, 0.34, 0.84, chalkMat);

      // Front-left rooftop high-voltage ceramic insulator power mast (Page 5 Hero & Front)
      const mastX = cx - 2.95;
      const mastZ = -0.15;
      const mastStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.48, 10), darkCarbonMat);
      mastStem.position.set(mastX, 5.82, mastZ);
      group.add(mastStem);
      for (let di = 0; di < 5; di++) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.065, 12), steelMat);
        disc.position.set(mastX, 5.42 + di * 0.19, mastZ);
        group.add(disc);
      }
      const mastFinial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), limeGlowMat);
      mastFinial.position.set(mastX, 6.56, mastZ);
      group.add(mastFinial);

      // 7. Detailed Hangar Interior: Structural Side Ribs + Dual Floor Assembly Jigs + Traveling Signal-Orange Welder Gantry!
      for (const rz of [1.2, 3.8, 6.4]) {
        for (const sx of [-2.56, 2.56]) {
          const intRib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.32), darkCarbonMat);
          intRib.position.set(cx + sx, 2.15, rz);
          group.add(intRib);
        }
      }
      // Interior wall-mounted steel crane runway rails
      for (const sx of [-2.54, 2.54]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 8.2), steelMat);
        rail.position.set(cx + sx, 3.92, cz);
        group.add(rail);
      }

      // Twin heavy bolted robotics assembly jigs on hangar floor (clearly visible inside bay!)
      for (const jz of [2.1, 5.4]) {
        const jigBase = new THREE.Mesh(createRoundedBoxGeometry(2.55, 0.38, 1.85, 0.05, 2), darkCarbonMat);
        jigBase.position.set(cx, 0.56, jz);
        group.add(jigBase);
        for (const jx of [-0.95, 0.95]) {
          const clampPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 1.35), slateWallMat);
          clampPost.position.set(cx + jx, 0.92, jz);
          group.add(clampPost);
        }
        const jigGlow = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.14), limeGlowMat);
        jigGlow.position.set(cx, 0.78, jz - 0.85);
        group.add(jigGlow);
      }

      // Traveling Signal-Orange Overhead Robotics Welder Gantry Crane (dynamic animPart!)
      const gantry = new THREE.Group();
      gantry.position.set(cx, 3.95, 3.5);
      gantry.userData.dynamic = true;

      // Twin Signal-Orange heavy I-beam overhead crane bridge girders
      for (const gz of [-0.26, 0.26]) {
        const girder = new THREE.Mesh(createRoundedBoxGeometry(5.1, 0.34, 0.22, 0.03, 2), orangeMat);
        girder.position.set(0, 0, gz);
        girder.castShadow = true;
        gantry.add(girder);
      }
      // End carriage trucks riding the runway rails
      for (const sx of [-2.42, 2.42]) {
        const truck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.92), darkCarbonMat);
        truck.position.set(sx, 0, 0);
        gantry.add(truck);
      }
      // Dual articulated industrial robot welder arms hanging from orange trolleys
      for (const armX of [-1.15, 1.15]) {
        const trolley = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.38, 0.74, 0.04, 2), orangeMat);
        trolley.position.set(armX, -0.18, 0);
        gantry.add(trolley);

        const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.34, 12), darkCarbonMat);
        shoulder.position.set(armX, -0.52, 0);
        gantry.add(shoulder);

        const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.2), darkCarbonMat);
        upperArm.position.set(armX * 0.84, -0.96, 0);
        upperArm.rotation.z = armX > 0 ? 0.36 : -0.36;
        gantry.add(upperArm);

        const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10), orangeMat);
        elbow.rotation.x = Math.PI / 2;
        elbow.position.set(armX * 0.68, -1.36, 0);
        gantry.add(elbow);

        const foreArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.15), steelMat);
        foreArm.position.set(armX * 0.74, -1.7, 0);
        foreArm.rotation.z = armX > 0 ? -0.18 : 0.18;
        gantry.add(foreArm);

        const torchTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), limeGlowMat);
        torchTip.position.set(armX * 0.8, -2.12, 0);
        gantry.add(torchTip);
      }

      group.add(gantry);
      animPart = gantry;
    } else if (type === 'artillery_battery') {
      // =========================================================================
      // WAR-EFFORT PHASE 5: HEAVY ARTILLERY BATTERY (HT-155) — 4×4 footprint, ~6.8m tall
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+7.0] (cz = +3.0)
      // 1 rear belt input on back (z=+7.0) at lx=2 (x=4.0) for Breach/Cluster/EMP shells
      // =========================================================================
      const cx = 3.0;
      const cz = 3.0;
      const carbonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.46, metalness: 0.58 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#161c26', roughness: 0.38, metalness: 0.78 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.28, metalness: 0.16 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.32, metalness: 0.28 });
      const panelTex = createMarathonPanelTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: '#f97316',
        code: 'HT-155',
        subcode: 'MIDA // BALLISTICS',
        stripes: true,
      });
      const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.38, metalness: 0.3 });

      // Heavy concrete-steel octagonal gun pit & 4 corner hydraulic recoil outriggers
      const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.95, 7.2), darkSteelMat);
      baseSlab.position.set(cx, 0.475, cz);
      baseSlab.castShadow = true;
      baseSlab.receiveShadow = true;
      group.add(baseSlab);

      const deckRing = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.6, 0.7, 8), carbonMat);
      deckRing.position.set(cx, 1.3, cz);
      deckRing.castShadow = true;
      group.add(deckRing);

      for (const sx of [-2.85, 2.85]) {
        for (const sz of [-2.85, 2.85]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 1.15), orangeMat);
          leg.position.set(cx + sx, 0.72, cz + sz);
          leg.castShadow = true;
          group.add(leg);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.45, 0.82), chalkMat);
          cap.position.set(cx + sx, 1.5, cz + sz);
          group.add(cap);
        }
      }

      // Rear conveyor belt ammunition hoist chute aligned to lx=2 (x=4.0, z=6.85)
      const ammoChute = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.35, 0.85), darkSteelMat);
      ammoChute.position.set(4.0, 0.88, 6.65);
      group.add(ammoChute);
      const chuteCollar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 0.24), orangeMat);
      chuteCollar.position.set(4.0, 1.46, 6.98);
      group.add(chuteCollar);

      // Slewing bearing collar
      const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.42, 16), orangeMat);
      slewRing.position.set(cx, 1.85, cz);
      group.add(slewRing);

      // Rotating 155mm armored howitzer turret cupola (animPart rotates toward b.turretYaw; 0 = +Z!)
      const turretPivot = new THREE.Group();
      turretPivot.position.set(cx, 2.05, cz);
      turretPivot.userData.dynamic = true;

      const cupolaHull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.25, 4.4), panelMat);
      cupolaHull.position.set(0, 1.25, -0.35);
      cupolaHull.castShadow = true;
      turretPivot.add(cupolaHull);

      const cupolaRoof = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.42, 4.1), chalkMat);
      cupolaRoof.position.set(0, 2.52, -0.35);
      cupolaRoof.castShadow = true;
      turretPivot.add(cupolaRoof);

      // Rear armored autoloader bustle counterweight
      const bustle = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.55, 1.45), carbonMat);
      bustle.position.set(0, 1.55, -2.75);
      bustle.castShadow = true;
      turretPivot.add(bustle);

      // Elevated 155mm Howitzer cannon assembly pitched skyward at ~42 degrees toward +Z
      const barrelMount = new THREE.Group();
      barrelMount.position.set(0, 1.75, 1.15);
      barrelMount.rotation.x = -0.72; // Elevates +Z barrel steeply upward!

      const breech = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 1.65), darkSteelMat);
      breech.position.set(0, 0, 0.4);
      barrelMount.add(breech);

      // Twin hydraulic recoil damper cylinders
      for (const rx of [-0.52, 0.52]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.6, 10), orangeMat);
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(rx, -0.35, 1.85);
        barrelMount.add(cyl);
      }

      // Colossal 155mm main howitzer barrel (5.6m long!)
      const mainBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 5.6, 14), darkSteelMat);
      mainBarrel.rotation.x = Math.PI / 2;
      mainBarrel.position.set(0, 0.12, 3.2);
      mainBarrel.castShadow = true;
      barrelMount.add(mainBarrel);

      // Chalk-white thermal shroud sleeve
      const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.4, 2.1, 12), chalkMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(0, 0.12, 1.85);
      barrelMount.add(shroud);

      // Heavy slotted MIDA muzzle brake
      const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 1.15), orangeMat);
      muzzleBrake.position.set(0, 0.12, 5.95);
      barrelMount.add(muzzleBrake);

      turretPivot.add(barrelMount);

      // Status LED bar on cupola cheek
      const artyLed = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.2, 0.18),
        new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#f97316', emissiveIntensity: 1.8 })
      );
      artyLed.position.set(0, 2.75, 1.55);
      turretPivot.add(artyLed);

      group.add(turretPivot);
      animPart = turretPivot;
      led = artyLed;
    } else if (type === 'missile_silo') {
      // =========================================================================
      // WAR-EFFORT PHASE 6: STRATEGIC MISSILE SILO (MS-01) — 5×5 footprint, ~8.6m tall
      // Local X: [-1.0..+9.0] (cx = +4.0), Local Z: [-1.0..+9.0] (cz = +4.0)
      // 3 rear belt inputs (lx=1,2,3 -> x=2,4,6; z=9.0) + 1 rear pipe input (lx=4 -> x=8; z=9.0)
      // =========================================================================
      const cx = 4.0;
      const cz = 4.0;
      const carbonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.46, metalness: 0.58 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#141923', roughness: 0.38, metalness: 0.78 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.28, metalness: 0.16 });
      const crimsonMat = new THREE.MeshStandardMaterial({
        color: '#e62e4d',
        emissive: '#e62e4d',
        emissiveIntensity: 0.85,
        roughness: 0.3,
      });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.34, metalness: 0.28 });
      const tealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.32, metalness: 0.35 });
      const panelTex = createMarathonPanelTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: '#e62e4d',
        code: 'MS-01',
        subcode: 'MIDA // STRATEGIC',
        stripes: true,
      });
      const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.38, metalness: 0.3 });

      // Monumental fortified concrete-steel bunker plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.4, 2.2, 9.4), darkSteelMat);
      plinth.position.set(cx, 1.1, cz);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      // Four sloped armored blast deflectors & corner towers framing the vertical launch tube
      for (const sx of [-3.4, 3.4]) {
        for (const sz of [-3.4, 3.4]) {
          const tower = new THREE.Mesh(new THREE.BoxGeometry(2.1, 5.6, 2.1), panelMat);
          tower.position.set(cx + sx, 3.8, cz + sz);
          tower.castShadow = true;
          group.add(tower);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.45, 2.25), chalkMat);
          cap.position.set(cx + sx, 6.75, cz + sz);
          group.add(cap);
        }
      }

      // Armored octagonal launch collar + split chalk-white blast doors
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.35, 3.6, 8), carbonMat);
      collar.position.set(cx, 3.5, cz);
      collar.castShadow = true;
      group.add(collar);

      for (const dx of [-2.45, 2.45]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.5, 4.4), chalkMat);
        door.position.set(cx + dx, 5.45, cz);
        group.add(door);
      }

      // Rear 3 Signal-Orange belt chutes (lx=1, 2, 3 -> x=2, 4, 6; z=8.85) + 1 Bio-Teal fuel pipe manifold (lx=4 -> x=8; z=8.85)
      for (const bx of [2.0, 4.0, 6.0]) {
        const chute = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.35, 0.78), darkSteelMat);
        chute.position.set(bx, 0.9, 8.75);
        group.add(chute);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.24, 0.22), orangeMat);
        lip.position.set(bx, 1.48, 9.04);
        group.add(lip);
      }
      const pipeFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.1, 12), tealMat);
      pipeFlange.rotation.x = Math.PI / 2;
      pipeFlange.position.set(8.0, 1.05, 8.85);
      group.add(pipeFlange);

      // Internal upright Strategic ICBM on vertical elevator (animPart rises when missileReady!)
      const missileRig = new THREE.Group();
      missileRig.position.set(cx, 3.2, cz);
      missileRig.userData.dynamic = true;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, 4.4, 14), chalkMat);
      body.position.y = 1.6;
      missileRig.add(body);
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.1, 14), crimsonMat);
      warhead.position.y = 4.85;
      missileRig.add(warhead);
      for (let f = 0; f < 4; f++) {
        const ang = (f * Math.PI) / 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.85), orangeMat);
        fin.position.set(Math.sin(ang) * 0.88, 0.15, Math.cos(ang) * 0.88);
        fin.rotation.y = ang;
        missileRig.add(fin);
      }
      group.add(missileRig);
      animPart = missileRig;

      const msLed = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.24, 0.2),
        new THREE.MeshStandardMaterial({ color: '#e62e4d', emissive: '#e62e4d', emissiveIntensity: 1.9 })
      );
      msLed.position.set(cx, 6.2, -0.68);
      group.add(msLed);
      led = msLed;
    } else if (type === 'point_defense') {
      // =========================================================================
      // WAR-EFFORT PHASE 6: POINT-DEFENSE INTERCEPTOR (CIWS-01) — 2×2 footprint, ~3.9m tall
      // Local X: [-1.0..+3.0] (cx = +1.0), Local Z: [-1.0..+3.0] (cz = +1.0)
      // 1 rear belt input at lx=0 (x=0.0, z=2.95)
      // =========================================================================
      const cx = 1.0;
      const cz = 1.0;
      const carbonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.44, metalness: 0.6 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#141923', roughness: 0.36, metalness: 0.78 });
      const chalkMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.14 });
      const cyanGlow = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 1.6,
        roughness: 0.2,
      });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.32, metalness: 0.25 });

      // Heavy 2x2 armored pedestal + rear ammo belt intake chute (x=0, z=2.85)
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 3.4), darkSteelMat);
      base.position.set(cx, 0.475, cz);
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const chute = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.9, 0.65), carbonMat);
      chute.position.set(0.0, 0.58, 2.72);
      group.add(chute);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.2, 0.18), orangeMat);
      lip.position.set(0.0, 1.0, 2.98);
      group.add(lip);

      // Rotating CIWS Phalanx-style Chalk-White Tracking Radome + Elevated Twin Rotary Gatling Barrels
      const headPivot = new THREE.Group();
      headPivot.position.set(cx, 1.05, cz);
      headPivot.userData.dynamic = true;

      const turretBody = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.15, 1.85), carbonMat);
      turretBody.position.set(0, 0.65, 0);
      turretBody.castShadow = true;
      headPivot.add(turretBody);

      // Iconic tall chalk-white Phalanx radar dome sitting atop turret!
      const radomeCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 1.15, 16), chalkMat);
      radomeCyl.position.set(0, 1.75, -0.1);
      radomeCyl.castShadow = true;
      headPivot.add(radomeCyl);
      const radomeCap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), chalkMat);
      radomeCap.position.set(0, 2.32, -0.1);
      headPivot.add(radomeCap);

      // Cyan optical tracking band
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.18, 16), cyanGlow);
      band.position.set(0, 1.5, -0.1);
      headPivot.add(band);

      // Elevated rotary flak barrel cluster pitched 38° skyward toward +Z
      const barrelGroup = new THREE.Group();
      barrelGroup.position.set(0, 0.95, 0.85);
      barrelGroup.rotation.x = -0.66;
      for (const bx of [-0.22, 0.22]) {
        const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.95, 8), darkSteelMat);
        gun.rotation.x = Math.PI / 2;
        gun.position.set(bx, 0, 0.9);
        barrelGroup.add(gun);
      }
      const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), cyanGlow);
      muzzleRing.rotation.x = Math.PI / 2;
      muzzleRing.position.set(0, 0, 1.72);
      barrelGroup.add(muzzleRing);
      headPivot.add(barrelGroup);

      group.add(headPivot);
      animPart = headPivot;

      const ciwsLed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.16), cyanGlow);
      ciwsLed.position.set(cx, 1.02, -0.72);
      group.add(ciwsLed);
      led = ciwsLed;
    } else if (type === 'uesc_command_core') {
      // =========================================================================
      // WAR-EFFORT PHASE 3: UESC SECTOR 07 COMMAND CORE (HQ-07) — 4×4 footprint, ~9.5m tall
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+7.0] (cz = +3.0)
      // =========================================================================
      const cx = 3.0;
      const cz = 3.0;
      const uescDark = new THREE.MeshStandardMaterial({ color: '#141925', roughness: 0.48, metalness: 0.58 });
      const uescNavy = new THREE.MeshStandardMaterial({ color: '#1d2d52', roughness: 0.42, metalness: 0.42 });
      const crimsonGlow = new THREE.MeshStandardMaterial({
        color: '#ff2255',
        emissive: '#e62e4d',
        emissiveIntensity: 2.0,
        roughness: 0.18,
      });
      const panelTex = createMarathonPanelTexture({
        bg: '#161c28',
        fg: '#eceff2',
        accent: '#e62e4d',
        code: 'HQ-07',
        subcode: 'UESC // CORE',
        stripes: true,
      });
      const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.4, metalness: 0.3 });

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.35, 7.2), uescDark);
      plinth.position.set(cx, 0.675, cz);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      // Four monumental corner armored buttresses framing the central crimson AI prism
      for (const sx of [-2.4, 2.4]) {
        for (const sz of [-2.4, 2.4]) {
          const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.75, 6.2, 1.75), panelMat);
          buttress.position.set(cx + sx, 4.1, cz + sz);
          buttress.castShadow = true;
          group.add(buttress);
        }
      }

      // Upper crown collar + antenna spire
      const crown = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 6.4), uescNavy);
      crown.position.set(cx, 7.5, cz);
      crown.castShadow = true;
      group.add(crown);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 3.2, 8), uescDark);
      spire.position.set(cx, 9.2, cz);
      group.add(spire);

      const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), crimsonGlow);
      beaconOrb.position.set(cx, 10.9, cz);
      group.add(beaconOrb);

      // Rotating levitating crimson AI Command Prism (dynamic pivot!)
      const corePrism = new THREE.Group();
      corePrism.position.set(cx, 4.6, cz);
      corePrism.userData.dynamic = true;
      const oct = new THREE.Mesh(new THREE.OctahedronGeometry(1.55, 0), crimsonGlow);
      corePrism.add(oct);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.14, 10, 24), uescNavy);
      ring.rotation.x = Math.PI * 0.35;
      corePrism.add(ring);
      group.add(corePrism);
      animPart = corePrism;

      const hqLed = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.2), crimsonGlow);
      hqLed.position.set(cx, 7.5, cz + 3.25);
      group.add(hqLed);
      led = hqLed;
    } else if (type === 'uesc_power_relay') {
      // =========================================================================
      // WAR-EFFORT PHASE 3: UESC POWER RELAY (PR-07) — 2×2 footprint, ~5.8m tall
      // =========================================================================
      const cx = 1.0;
      const cz = 1.0;
      const uescDark = new THREE.MeshStandardMaterial({ color: '#141925', roughness: 0.48, metalness: 0.58 });
      const uescNavy = new THREE.MeshStandardMaterial({ color: '#1d2d52', roughness: 0.42, metalness: 0.42 });
      const crimsonGlow = new THREE.MeshStandardMaterial({
        color: '#ff2255',
        emissive: '#e62e4d',
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      const panelTex = createMarathonPanelTexture({
        bg: '#161c28',
        fg: '#eceff2',
        accent: '#e62e4d',
        code: 'PR-07',
        subcode: 'UESC // RELAY',
        stripes: true,
      });
      const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.4, metalness: 0.3 });

      const base = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.4, 3.3), panelMat);
      base.position.set(cx, 0.7, cz);
      base.castShadow = true;
      group.add(base);

      for (const sx of [-0.72, 0.72]) {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 3.8, 10), uescNavy);
        pylon.position.set(cx + sx, 3.2, cz);
        pylon.castShadow = true;
        group.add(pylon);
        for (const cy of [2.4, 3.4, 4.4]) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.1, 8, 18), crimsonGlow);
          coil.rotation.x = Math.PI / 2;
          coil.position.set(cx + sx, cy, cz);
          group.add(coil);
        }
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.36, 1.1), uescDark);
      cap.position.set(cx, 5.25, cz);
      group.add(cap);

      const prLed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.16), crimsonGlow);
      prLed.position.set(cx, 1.35, cz + 1.68);
      group.add(prLed);
      led = prLed;
    } else if (type === 'uesc_node_extractor') {
      // =========================================================================
      // WAR-EFFORT PHASE 3: UESC FORWARD NODE EXTRACTOR (EX-07) — 3×3 centered footprint
      // Local X: [-3.0..+3.0] (cx = 0), Local Z: [-3.0..+3.0] (cz = 0)
      // =========================================================================
      const uescDark = new THREE.MeshStandardMaterial({ color: '#141925', roughness: 0.48, metalness: 0.58 });
      const uescNavy = new THREE.MeshStandardMaterial({ color: '#1d2d52', roughness: 0.42, metalness: 0.42 });
      const crimsonGlow = new THREE.MeshStandardMaterial({
        color: '#ff2255',
        emissive: '#e62e4d',
        emissiveIntensity: 1.85,
        roughness: 0.2,
      });
      const panelTex = createMarathonPanelTexture({
        bg: '#161c28',
        fg: '#eceff2',
        accent: '#e62e4d',
        code: 'EX-07',
        subcode: 'UESC // RIG',
        stripes: true,
      });
      const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.4, metalness: 0.3 });

      // 4 heavy splayed drop-pod legs straddling the contested ore node
      for (const sx of [-1.85, 1.85]) {
        for (const sz of [-1.85, 1.85]) {
          const foot = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.45, 1.05), uescDark);
          foot.position.set(sx, 0.225, sz);
          group.add(foot);
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.6, 0.55), uescNavy);
          leg.position.set(sx * 0.76, 1.9, sz * 0.76);
          leg.rotation.z = sx > 0 ? 0.24 : -0.24;
          leg.rotation.x = sz > 0 ? -0.24 : 0.24;
          leg.castShadow = true;
          group.add(leg);
        }
      }

      // Upper armored extractor chassis
      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.4), panelMat);
      upperBody.position.set(0, 4.4, 0);
      upperBody.castShadow = true;
      group.add(upperBody);

      const topBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.2, 8), crimsonGlow);
      topBeacon.position.set(0, 6.0, 0);
      group.add(topBeacon);

      // Spinning central bore drill auger driving straight down into the deposit (dynamic pivot!)
      const auger = new THREE.Group();
      auger.position.set(0, 1.8, 0);
      auger.userData.dynamic = true;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 3.2, 8), uescDark);
      auger.add(shaft);
      for (const ay of [-1.0, -0.35, 0.3, 0.95]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.3), crimsonGlow);
        fin.position.y = ay;
        fin.rotation.y = ay * 1.4;
        auger.add(fin);
      }
      group.add(auger);
      animPart = auger;

      const exLed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.18), crimsonGlow);
      exLed.position.set(0, 4.4, 1.72);
      group.add(exLed);
      led = exLed;
    } else if (type === 'refinery') {
      // =========================================================================
      // 2.6 PETRO-BIO SEPARATOR (PB-30) — ~14m tall, 7.5m wide, 9m long (4x5 footprint)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+9.0] (cz = +4.0)
      // Sharp boxy matte-black industrial base unit ("PB-30 / NUCALORIC // REF"),
      // two towering glossy bubbly pill-shaped vertical fractionating capsule towers
      // (one hot-magenta & matte-black two-tone pill, one chalk-white & acid-lime pill),
      // thick bent bright-magenta & acid-lime overhead pressure pipes arching to 14m,
      // elevated gridded steel catwalk wrapping both towers, glowing bio-teal sight-glass
      // chemical vat with spinning vortex rotor, 1 orange belt IN + 1 pipe IN on back
      // (lx=1, 2; z=+9.005) and 1 emerald belt OUT + 1 pipe OUT on front (lx=1, 2; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.18, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const vatGlassMat = new THREE.MeshStandardMaterial({
        color: '#5eead4',
        emissive: '#14b8a6',
        emissiveIntensity: 1.25,
        roughness: 0.15,
        metalness: 0.15,
        transparent: true,
        opacity: 0.82,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.14 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Sharp boxy matte-black industrial base unit (7.4m wide x 4.25m tall x 9.1m long, centered at (3, 2.15, 4))
      addBox(7.52, 0.24, 9.22, 3.0, 0.12, 4.0, gunmetalMat);
      const refBase = new THREE.Mesh(createRoundedBoxGeometry(7.4, 4.18, 9.04, 0.22, 3), carbonMat);
      refBase.position.set(3.0, 2.18, 4.0);
      refBase.castShadow = true;
      refBase.receiveShadow = true;
      group.add(refBase);

      // Thick external vertical riser manifold piping hugging the rear side flanks of the base unit (clear of PB-30 stencil!)
      for (const sx of [-1, 1]) {
        const rx = 3.0 + sx * 3.74;
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.8, 14), gunmetalMat);
        riser.position.set(rx, 2.15, 6.45);
        riser.castShadow = true;
        group.add(riser);
        for (const ry of [1.1, 2.5, 3.6]) {
          addBox(0.32, 0.22, 0.72, rx - sx * 0.1, ry, 6.45, carbonMat);
        }
      }

      // Bold Marathon graphic stencil decals on both wide side flanks ("PB-30 / NUCALORIC // REF", "+", diagonal slashes!)
      const pbFlankTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: '#3b4252',
        code: 'PB-30',
        subcode: 'NUCALORIC // REF',
        rightPlus: true,
        hazardRight: true,
        hazardRatio: 0.36,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(5.4, 2.25, -0.71, 2.35, 2.6, -Math.PI / 2, pbFlankTex);
      addDecal(5.4, 2.25, 6.71, 2.35, 2.6, Math.PI / 2, pbFlankTex);

      const pbFrontHeaderTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'PB-30',
        subcode: 'NUCALORIC // REF',
        hazardRight: true,
        hazardRatio: 0.34,
        width: 1024,
        height: 260,
      });
      addDecal(5.6, 1.35, 3.0, 3.25, -0.532, Math.PI, pbFrontHeaderTex);
      addDecal(5.6, 1.35, 3.0, 3.25, 8.532, 0, pbFrontHeaderTex);

      // 2. Two towering glossy bubbly pill-shaped vertical fractionating capsule towers (y = 4.25..12.3m!)
      // Left Tower (x = 1.42, z = 4.8): Hot-Magenta upper half + Matte-Black lower half two-tone pill!
      const magTower = new THREE.Group();
      magTower.position.set(1.42, 4.25, 4.8);
      const magSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.56, 0.56, 22), gunmetalMat);
      magSkirt.position.y = 0.28;
      magSkirt.castShadow = true;
      magTower.add(magSkirt);

      const magLowerCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 3.55, 24), carbonMat);
      magLowerCyl.position.y = 2.25;
      magLowerCyl.castShadow = true;
      magLowerCyl.receiveShadow = true;
      magTower.add(magLowerCyl);

      const magSeam = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.44, 0.16, 24), gunmetalMat);
      magSeam.position.y = 4.02;
      magTower.add(magSeam);

      const magUpperCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 2.75, 24), glossyMagentaMat);
      magUpperCyl.position.y = 5.42;
      magUpperCyl.castShadow = true;
      magUpperCyl.receiveShadow = true;
      magTower.add(magUpperCyl);

      const magDome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 24, 16), glossyMagentaMat);
      magDome.position.y = 6.78;
      magDome.castShadow = true;
      magTower.add(magDome);
      group.add(magTower);

      // Right Tower (x = 4.58, z = 4.8): Acid-Lime lower half + Chalk-White upper half two-tone pill!
      const limeTower = new THREE.Group();
      limeTower.position.set(4.58, 4.25, 4.8);
      const limeSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.56, 0.56, 22), gunmetalMat);
      limeSkirt.position.y = 0.28;
      limeSkirt.castShadow = true;
      limeTower.add(limeSkirt);

      const limeLowerCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 3.55, 24), glossyLimeMat);
      limeLowerCyl.position.y = 2.25;
      limeLowerCyl.castShadow = true;
      limeLowerCyl.receiveShadow = true;
      limeTower.add(limeLowerCyl);

      const limeSeam = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.44, 0.16, 24), gunmetalMat);
      limeSeam.position.y = 4.02;
      limeTower.add(limeSeam);

      const whiteUpperCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 2.75, 24), glossyWhiteMat);
      whiteUpperCyl.position.y = 5.42;
      whiteUpperCyl.castShadow = true;
      whiteUpperCyl.receiveShadow = true;
      limeTower.add(whiteUpperCyl);

      const whiteDome = new THREE.Mesh(new THREE.SphereGeometry(1.38, 24, 16), glossyWhiteMat);
      whiteDome.position.y = 6.78;
      whiteDome.castShadow = true;
      limeTower.add(whiteDome);
      group.add(limeTower);

      // 3. Thick bent bright-magenta & acid-lime overhead pressure pipes arching up to ~14m (Page 13 signature!)
      const magPipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.42, 12.15, 4.8),
        new THREE.Vector3(1.42, 13.72, 4.8),
        new THREE.Vector3(2.85, 13.85, 4.05),
        new THREE.Vector3(2.95, 11.4, 3.1),
        new THREE.Vector3(2.65, 7.6, 2.45),
        new THREE.Vector3(2.65, 4.45, 2.45),
      ]);
      const magPipe = new THREE.Mesh(new THREE.TubeGeometry(magPipeCurve, 28, 0.28, 12, false), glossyMagentaMat);
      magPipe.castShadow = true;
      group.add(magPipe);

      const limePipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(4.58, 12.15, 4.8),
        new THREE.Vector3(4.58, 13.45, 4.8),
        new THREE.Vector3(3.35, 13.48, 3.45),
        new THREE.Vector3(3.35, 10.6, 2.15),
        new THREE.Vector3(3.35, 7.45, 1.85),
      ]);
      const limePipe = new THREE.Mesh(new THREE.TubeGeometry(limePipeCurve, 26, 0.28, 12, false), glossyLimeMat);
      limePipe.castShadow = true;
      group.add(limePipe);

      // Lower bent rubber transfer hoses connecting the two towers into the front chemical sight-glass vat
      for (const sx of [-1, 1]) {
        const lowCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(3.0 + sx * 1.45, 5.25, 3.48),
          new THREE.Vector3(3.0 + sx * 1.15, 4.85, 2.55),
          new THREE.Vector3(3.0 + sx * 0.72, 5.15, 1.85),
        ]);
        const lowTube = new THREE.Mesh(new THREE.TubeGeometry(lowCurve, 14, 0.14, 8, false), rubberHoseMat);
        lowTube.castShadow = true;
        group.add(lowTube);
      }

      // 4. Elevated Gridded Steel Catwalk wrapping around both fractionating towers at y = 8.45m (Page 13!)
      const cwY = 8.45;
      const cwMinX = -0.78;
      const cwMaxX = 6.78;
      const cwMinZ = 0.95;
      const cwMaxZ = 7.35;
      addBox(cwMaxX - cwMinX, 0.18, 1.15, 3.0, cwY, cwMinZ + 0.55, gunmetalMat);
      addBox(cwMaxX - cwMinX, 0.18, 1.15, 3.0, cwY, cwMaxZ - 0.55, gunmetalMat);
      addBox(1.15, 0.18, cwMaxZ - cwMinZ, cwMinX + 0.55, cwY, (cwMinZ + cwMaxZ) / 2, gunmetalMat);
      addBox(1.15, 0.18, cwMaxZ - cwMinZ, cwMaxX - 0.55, cwY, (cwMinZ + cwMaxZ) / 2, gunmetalMat);
      // Angled steel knee braces supporting the elevated catwalk from the base deck
      for (const sx of [-1, 1]) {
        for (const sz of [1.65, 6.65]) {
          addStrutBetween(
            new THREE.Vector3(3.0 + sx * 2.85, 4.22, sz),
            new THREE.Vector3(3.0 + sx * 3.65, cwY - 0.08, sz),
            0.18,
            0.18,
            gunmetalMat
          );
        }
      }
      // Brushed-steel perimeter safety handrails (right rail split at z = 3.68..4.62 for clean ladder gate)
      const railH = 1.02;
      for (const ry of [cwY + railH, cwY + railH * 0.52]) {
        addStrutBetween(new THREE.Vector3(cwMinX, ry, cwMinZ), new THREE.Vector3(cwMaxX, ry, cwMinZ), 0.055, 0.055, steelRimMat, true);
        addStrutBetween(new THREE.Vector3(cwMinX, ry, cwMaxZ), new THREE.Vector3(cwMaxX, ry, cwMaxZ), 0.055, 0.055, steelRimMat, true);
        addStrutBetween(new THREE.Vector3(cwMinX, ry, cwMinZ), new THREE.Vector3(cwMinX, ry, cwMaxZ), 0.055, 0.055, steelRimMat, true);
        addStrutBetween(new THREE.Vector3(cwMaxX, ry, cwMinZ), new THREE.Vector3(cwMaxX, ry, 3.68), 0.055, 0.055, steelRimMat, true);
        addStrutBetween(new THREE.Vector3(cwMaxX, ry, 4.62), new THREE.Vector3(cwMaxX, ry, cwMaxZ), 0.055, 0.055, steelRimMat, true);
      }
      for (let i = 0; i <= 4; i++) {
        const px = cwMinX + ((cwMaxX - cwMinX) * i) / 4;
        addBox(0.06, railH, 0.06, px, cwY + railH / 2 + 0.04, cwMinZ, steelRimMat);
        addBox(0.06, railH, 0.06, px, cwY + railH / 2 + 0.04, cwMaxZ, steelRimMat);
        const pz = cwMinZ + ((cwMaxZ - cwMinZ) * i) / 4;
        addBox(0.06, railH, 0.06, cwMinX, cwY + railH / 2 + 0.04, pz, steelRimMat);
      }
      for (const pz of [cwMinZ, 2.32, 3.68, 4.62, 6.0, cwMaxZ]) {
        addBox(0.06, railH, 0.06, cwMaxX, cwY + railH / 2 + 0.04, pz, steelRimMat);
      }

      // 5. Glowing Bio-Teal Sight-Glass Chemical Vat at front center (x = 3.0, z = 1.85, y = 4.3..7.9m) + animated vortex rotor!
      const vatBase = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.12, 0.48, 18), carbonMat);
      vatBase.position.set(3.0, 4.48, 1.85);
      group.add(vatBase);
      const vatCap = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.42, 18), carbonMat);
      vatCap.position.set(3.0, 7.62, 1.85);
      group.add(vatCap);
      const vatGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 2.75, 20), vatGlassMat);
      vatGlass.position.set(3.0, 6.05, 1.85);
      group.add(vatGlass);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        addBox(0.14, 3.15, 0.14, 3.0 + Math.cos(ang) * 0.96, 6.05, 1.85 + Math.sin(ang) * 0.96, gunmetalMat);
      }
      // Animated chemical agitator turbine inside the glowing sight-glass vat
      const vortexRotor = new THREE.Group();
      vortexRotor.position.set(3.0, 6.05, 1.85);
      const vRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.075, 8, 18), glossyLimeMat);
      vRing.rotation.x = Math.PI / 2;
      vortexRotor.add(vRing);
      const vCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 10), chromeMat);
      vortexRotor.add(vCore);
      for (const vy of [-0.55, 0.55]) {
        const vane = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.12), chromeMat);
        vane.position.y = vy;
        vortexRotor.add(vane);
      }
      group.add(vortexRotor);
      animPart = vortexRotor;

      // High-voltage rooftop power terminal mast (matches getPowerPinPos local (0.55, 14.05, 5.65))
      const pMastPb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.55, 10), gunmetalMat);
      pMastPb.position.set(0.55, 11.24, 5.65);
      pMastPb.castShadow = true;
      group.add(pMastPb);
      const pCapPb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), glossyMagentaMat);
      pCapPb.position.set(0.55, 14.05, 5.65);
      group.add(pCapPb);

      // 6. Standardized Belt & Pipe Ports are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front base fascia
      const pbLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.13, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      pbLed.position.set(3.0, 4.18, -0.54);
      group.add(pbLed);
      led = pbLed;
    } else if (type === 'packager') {
      // =========================================================================
      // 2.7 CANISTER SEALER (CS-10) — ~6m tall, 6m wide, 6m long (3x3 footprint)
      // Local X: [-1.0..+5.0] (cx = +2.0), Local Z: [-1.0..+5.0] (cz = +2.0)
      // Chalk-white & matte-carbon rectilinear housing divided into two clear halves:
      //  - Right fluid half (lx=2, x=4.0): glossy bubbly sky-blue/bio-teal fluid pressure
      //    dome ("CS-10 / NUCALORIC // PKG") with transparent liquid-level sight-glass &
      //    crimson meter bay + circular Pipe IN (back) & Pipe OUT (front).
      //  - Left mechanical half (lx=0, x=0.0): open mechanical canister-filling press with
      //    bright acid-lime pneumatic actuators, animated stamping head, silver canisters
      //    riding the fill track + Orange Belt IN (back) & Emerald Belt OUT (front).
      // Crowned by a horizontal hot-magenta & matte-black mini-buffer pill tank (~6m tall).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.25, metalness: 0.08 });
      const glossySkyTealMat = new THREE.MeshStandardMaterial({ color: '#1cc8d8', roughness: 0.18, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.18, metalness: 0.08 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.24, metalness: 0.08 });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.18,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.08 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Clean chalk-white & matte-carbon rectilinear base chassis (5.8m x 5.65m, centered at (2, y, 2))
      addBox(5.82, 0.24, 5.65, 2.0, 0.12, 2.0, gunmetalMat);

      // Right Fluid Half lower bunker (x = 2.05..4.85, y = 0.24..2.38) with crimson recessed meter panel (Page 14!)
      addBox(2.8, 2.15, 5.32, 3.45, 1.32, 2.0, carbonMat);
      // Crisp chalk-white vertical perimeter columns framing the fluid half & dividing the two halves cleanly
      for (const wx of [2.02, 4.78]) {
        for (const wz of [-0.56, 4.56]) {
          addBox(0.32, 4.75, 0.32, wx, 2.55, wz, glossyWhiteMat);
        }
      }
      addBox(2.96, 0.24, 5.45, 3.42, 0.36, 2.0, glossyWhiteMat);
      addBox(2.96, 0.24, 5.45, 3.42, 2.38, 2.0, glossyWhiteMat);
      // Crimson recessed pressure-panel inset on right flank
      const crimPanel = new THREE.Mesh(createRoundedBoxGeometry(0.18, 1.48, 2.15, 0.08, 3), glossyCrimsonMat);
      crimPanel.position.set(4.85, 1.35, 2.0);
      crimPanel.castShadow = true;
      group.add(crimPanel);

      // 2. Fluid Half upper section: Glossy bubbly sky-blue/bio-teal fluid pressure dome + sight glass (Page 14!)
      const fluidDome = new THREE.Mesh(createRoundedBoxGeometry(2.68, 2.52, 4.86, 0.56, 6), glossySkyTealMat);
      fluidDome.position.set(3.48, 3.68, 2.02);
      fluidDome.castShadow = true;
      fluidDome.receiveShadow = true;
      group.add(fluidDome);

      // Crisp CS-10 graphic stencil decal across the smooth sky-teal dome flank ("CS-10 / NUCALORIC // PKG", acid-lime hazard slashes!)
      const csDomeTex = createMarathonBannerTexture({
        bg: '#1cc8d8',
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.acidLime,
        code: 'CS-10',
        subcode: 'NUCALORIC // PKG',
        hazardRight: true,
        hazardRatio: 0.36,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(3.35, 1.38, 4.828, 3.68, 2.02, Math.PI / 2, csDomeTex);
      addDecal(1.62, 1.12, 3.48, 3.68, -0.418, Math.PI, csDomeTex);

      // Recessed vertical liquid-level sight-glass tube glowing with cyan liquid along front-right dome shoulder
      addBox(0.32, 1.62, 0.28, 4.66, 3.68, 0.12, gunmetalMat);
      const sightTube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.38, 12), cyanGlowMat);
      sightTube.position.set(4.78, 3.68, 0.12);
      group.add(sightTube);

      // 3. Solid Mechanical Canister-Press Half (x = -0.88..2.02, open press bay along lx = 0, x = 0.0!)
      // Lower conveyor press pedestal + elevated silver-canister bottling track
      addBox(2.75, 0.72, 5.36, 0.56, 0.58, 2.0, carbonMat);
      addBox(1.18, 0.14, 5.55, 0.0, 0.98, 2.0, emeraldBodyMat);
      // 4 gleaming sealed silver canisters lined up on the internal filling conveyor track (Page 14 detail!)
      for (const czCan of [0.15, 1.35, 2.55, 3.75]) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.44, 12), chromeMat);
        can.position.set(0.0, 1.27, czCan);
        can.castShadow = true;
        group.add(can);
        const canCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), glossySkyTealMat);
        canCap.position.set(0.0, 1.52, czCan);
        group.add(canCap);
      }

      // Open matte-carbon & chalk-white overhead canning press gantry arch (y = 0.24..5.02m)
      for (const pz of [-0.52, 4.52]) {
        addBox(0.38, 4.55, 0.42, -0.72, 2.52, pz, carbonMat);
        addBox(0.28, 4.45, 0.34, -0.78, 2.52, pz, glossyWhiteMat);
      }
      addBox(3.02, 0.58, 5.42, 0.58, 4.72, 2.0, carbonMat);
      addBox(2.86, 0.22, 5.26, 0.58, 5.05, 2.0, gunmetalMat);

      // Twin bright Acid-Lime vertical pneumatic actuator cylinders inside the open press bay (Page 14!)
      for (const az of [0.85, 3.15]) {
        const actCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.48, 14), glossyLimeMat);
        actCyl.position.set(0.0, 3.82, az);
        actCyl.castShadow = true;
        group.add(actCyl);
        const actRod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.25, 10), chromeMat);
        actRod.position.set(0.0, 2.92, az);
        group.add(actRod);
      }

      // Animated reciprocating mechanical canister-sealing press head (pumps up & down over the canisters!)
      const pressHead = new THREE.Group();
      pressHead.position.set(0.0, 2.82, 2.0);
      const pressBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, 3.18), gunmetalMat);
      pressBar.castShadow = true;
      pressHead.add(pressBar);
      for (const czCan of [-1.2, 0.0, 1.2]) {
        const sealBell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.38, 12), chromeMat);
        sealBell.position.set(0, -0.28, czCan);
        pressHead.add(sealBell);
      }
      group.add(pressHead);
      animPart = pressHead;

      // 4. Rooftop Hot-Magenta & Matte-Black Horizontal Mini-Buffer Pill Tank (y = 4.95..6.02m! Page 14!)
      const roofPill = new THREE.Group();
      roofPill.position.set(1.95, 5.46, 2.02);
      const pillBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 1.56, 10, 20), glossyMagentaMat);
      pillBody.rotation.z = Math.PI / 2;
      pillBody.castShadow = true;
      pillBody.receiveShadow = true;
      roofPill.add(pillBody);
      for (const px of [-0.52, 0.52]) {
        const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.565, 0.565, 0.14, 18), carbonMat);
        strap.rotation.z = Math.PI / 2;
        strap.position.x = px;
        roofPill.add(strap);
        addBox(0.18, 0.58, 0.42, px, -0.42, 0, gunmetalMat, roofPill);
      }
      group.add(roofPill);

      // Thick bent brushed-steel crossover pipe plumbing the pink buffer tank down into the sky-teal pressure dome
      const feedCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.15, 5.46, 2.02),
        new THREE.Vector3(3.58, 5.42, 2.02),
        new THREE.Vector3(3.58, 4.82, 2.02),
      ]);
      const feedPipe = new THREE.Mesh(new THREE.TubeGeometry(feedCurve, 12, 0.16, 10, false), gunmetalMat);
      feedPipe.castShadow = true;
      group.add(feedPipe);

      // Insulated rooftop power pin mast (matches getPowerPinPos local (0.35, 6.08, 3.45))
      const pMastCs = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.96, 10), gunmetalMat);
      pMastCs.position.set(0.35, 5.56, 3.45);
      group.add(pMastCs);
      const pCapCs = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), cyanGlowMat);
      pCapCs.position.set(0.35, 6.08, 3.45);
      group.add(pCapCs);

      // 5. Standardized Belt & Pipe Ports are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front canning press brow
      const csLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.11, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.0,
        })
      );
      csLed.position.set(0.58, 4.86, -0.72);
      group.add(csLed);
      led = csLed;
    } else if (type === 'fuel_generator') {
      // =========================================================================
      // 3.4 FUEL-POWERED GENERATOR (FG-250) — ~13m tall, 7m wide (4x4 footprint)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+7.0] (cz = +3.0)
      // Heavy 4-legged splayed matte-carbon gantry base lifting a sleek vertical
      // jet-turbine core surrounded by 4 chunky glossy bubbly amber-yellow,
      // hot-magenta & acid-lime pressurized fuel-injection pods curving organically
      // around the core, crowned by a sharp rectilinear chalk-white exhaust shroud
      // with spinning recessed jet-turbine intake fan, thick looping rear fuel lines,
      // rooftop power pin (13.08m), and 1 circular flanged fuel PIPE INPUT at rear
      // base (lx=1 -> x=2.0, z=+7.005).
      // =========================================================================
      const cz = 3.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.44, metalness: 0.65 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyAmberMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.16, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.16, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.2, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.2, metalness: 0.08 });
      const amberGlowMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 1.45,
        roughness: 0.2,
      });
      const intakeGlowMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#bae6fd',
        emissiveIntensity: 1.35,
        roughness: 0.18,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 24) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 10, false), mat);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      // --- 1. HEAVY FOUR-LEGGED MATTE-CARBON GANTRY BASE (~7m wide splayed stance) ---
      // Elevated central turbine pedestal hub suspended cleanly between the 4 legs
      const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.92, 1.35, 16), carbonMat);
      baseHub.position.set(cx, 1.72, cz);
      baseHub.castShadow = true;
      baseHub.receiveShadow = true;
      group.add(baseHub);

      const lowerSump = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.92, 0.72, 16), darkSteelMat);
      lowerSump.position.set(cx, 0.88, cz);
      lowerSump.castShadow = true;
      group.add(lowerSump);

      const hubTrimRing = new THREE.Mesh(new THREE.TorusGeometry(1.86, 0.11, 10, 28), gunmetalMat);
      hubTrimRing.rotation.x = Math.PI / 2;
      hubTrimRing.position.set(cx, 2.38, cz);
      group.add(hubTrimRing);

      // 4 massive diagonal splayed matte-carbon armored gantry legs (45°, 135°, 225°, 315°)
      const legAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
      for (const ang of legAngles) {
        const legPivot = new THREE.Group();
        legPivot.position.set(cx, 0, cz);
        legPivot.rotation.y = ang;

        // Heavy vertical shoulder/knee block clamping the central hub
        const knee = new THREE.Mesh(createRoundedBoxGeometry(0.92, 1.55, 1.05, 0.14, 3), carbonMat);
        knee.position.set(0, 1.85, 1.82);
        knee.castShadow = true;
        knee.receiveShadow = true;
        legPivot.add(knee);

        // Brushed-steel knee joint pin + chevron armor accent
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.04, 12), gunmetalMat);
        pin.rotation.z = Math.PI / 2;
        pin.position.set(0, 1.85, 1.82);
        legPivot.add(pin);

        // Splayed heavy angled structural leg strut plunging outward to radius ~3.35m (~6.7m wide span)
        const strut = new THREE.Mesh(createRoundedBoxGeometry(0.76, 0.62, 2.15, 0.1, 3), carbonMat);
        strut.position.set(0, 1.04, 2.58);
        strut.rotation.x = 0.66;
        strut.castShadow = true;
        strut.receiveShadow = true;
        legPivot.add(strut);

        // Lower hydraulic brace bar tying leg back to central sump
        const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.55, 8), gunmetalMat);
        brace.position.set(0, 0.92, 1.75);
        brace.rotation.x = Math.PI / 2 - 0.18;
        legPivot.add(brace);

        // Wide bolted industrial footpad resting solidly at y = 0
        const foot = new THREE.Mesh(createRoundedBoxGeometry(1.12, 0.36, 1.28, 0.08, 3), darkSteelMat);
        foot.position.set(0, 0.18, 3.36);
        foot.castShadow = true;
        foot.receiveShadow = true;
        legPivot.add(foot);
        const toePlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.36), gunmetalMat);
        toePlate.position.set(0, 0.07, 3.84);
        legPivot.add(toePlate);

        group.add(legPivot);
      }

      // --- 2. REAR FUEL FEED PIPELINE (standardized circular Pipe INPUT socket mounted automatically via BUILDING_PORTS) ---
      const fuelPipeX = 2.0;
      addTube(
        [
          new THREE.Vector3(fuelPipeX, 0.72, 6.45),
          new THREE.Vector3(fuelPipeX + 0.15, 0.82, 5.45),
          new THREE.Vector3(cx - 0.32, 1.38, cz + 1.55),
          new THREE.Vector3(cx, 1.65, cz + 0.85),
        ],
        0.34,
        gunmetalMat,
        20
      );

      // --- 3. SLEEK CENTRAL VERTICAL JET-TURBINE CORE (y = 2.2..10.3m) ---
      const coreCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.38, 7.95, 24), carbonMat);
      coreCyl.position.set(cx, 6.28, cz);
      coreCyl.castShadow = true;
      coreCyl.receiveShadow = true;
      group.add(coreCyl);

      // Ribbed horizontal turbine compression rings + subtle glowing combustion bands
      for (let ri = 0; ri < 6; ri++) {
        const ry = 3.15 + ri * 1.24;
        const compRing = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.09, 10, 28), gunmetalMat);
        compRing.rotation.x = Math.PI / 2;
        compRing.position.set(cx, ry, cz);
        group.add(compRing);
      }
      // 4 sharp matte-carbon vertical structural spine ribs separating the 4 pods (at cardinal axes 0°, 90°, 180°, 270°)
      for (let si = 0; si < 4; si++) {
        const sAng = si * (Math.PI / 2);
        const rx = cx + Math.sin(sAng) * 1.55;
        const rz = cz + Math.cos(sAng) * 1.55;
        addRounded(0.46, 7.6, 0.86, 0.08, rx, 6.25, rz, carbonMat);
        // Glowing vertical amber combustion seam recessed inside each spine rib
        const glowX = cx + Math.sin(sAng) * 1.92;
        const glowZ = cz + Math.cos(sAng) * 1.92;
        addBox(
          si % 2 === 0 ? 0.14 : 0.08,
          5.6,
          si % 2 === 0 ? 0.08 : 0.14,
          glowX,
          6.25,
          glowZ,
          amberGlowMat
        );
      }

      // Upper turbine neck collar + bolted flange supporting the chalk-white exhaust shroud
      const topNeck = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.36, 0.95, 20), darkSteelMat);
      topNeck.position.set(cx, 10.15, cz);
      topNeck.castShadow = true;
      group.add(topNeck);

      // --- 4. FOUR CHUNKY GLOSSY BUBBLY AMBER-YELLOW, HOT-MAGENTA & ACID-LIME FUEL PODS ---
      // Arranged radially at the 4 diagonal quadrants (45°, 135°, 225°, 315°), matching Page 22's organic curves!
      const podSignLimeTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.acidLime,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'FG-250',
        subcode: 'NUCALORIC // TURB',
        hazardRight: true,
        dotCluster: true,
        width: 1024,
        height: 320,
      });
      const podSignLimeMat = new THREE.MeshStandardMaterial({ map: podSignLimeTex, roughness: 0.22, metalness: 0.08 });

      const podSignAmberTex = createMarathonBannerTexture({
        bg: '#f59e0b',
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'FG-250',
        subcode: '250MW // JET',
        leftPlus: true,
        dotCluster: true,
        width: 1024,
        height: 320,
      });
      const podSignAmberMat = new THREE.MeshStandardMaterial({ map: podSignAmberTex, roughness: 0.2, metalness: 0.08 });

      for (let pi = 0; pi < 4; pi++) {
        const ang = Math.PI * 0.25 + pi * (Math.PI / 2);
        const podGroup = new THREE.Group();
        podGroup.position.set(cx, 0, cz);
        podGroup.rotation.y = ang;

        const isAlt = pi % 2 === 1;

        // Top organically-curving glossy amber-yellow inflated elbow sweeping into upper core (y = 8.4..9.7m)
        const topCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 9.25, 1.05),
          new THREE.Vector3(0, 9.28, 1.98),
          new THREE.Vector3(0, 8.38, 2.24),
        ]);
        const topElbow = new THREE.Mesh(new THREE.TubeGeometry(topCurve, 18, 0.72, 16, false), glossyAmberMat);
        topElbow.castShadow = true;
        topElbow.receiveShadow = true;
        podGroup.add(topElbow);
        const topElbowBulb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 14), glossyAmberMat);
        topElbowBulb.position.set(0, 9.18, 1.92);
        topElbowBulb.castShadow = true;
        podGroup.add(topElbowBulb);

        // Bottom organically-curving inflated elbow (alternating amber-yellow and hot-magenta!)
        const botMat = isAlt ? glossyMagentaMat : glossyAmberMat;
        const botCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 4.12, 2.24),
          new THREE.Vector3(0, 3.22, 1.98),
          new THREE.Vector3(0, 3.25, 1.05),
        ]);
        const botElbow = new THREE.Mesh(new THREE.TubeGeometry(botCurve, 18, 0.72, 16, false), botMat);
        botElbow.castShadow = true;
        botElbow.receiveShadow = true;
        podGroup.add(botElbow);
        const botElbowBulb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 14), botMat);
        botElbowBulb.position.set(0, 3.32, 1.92);
        botElbowBulb.castShadow = true;
        podGroup.add(botElbowBulb);

        // Main vertical inflated mid-pod barrel (y = 4.1..8.4m) with signature twin-lobe color blocking
        const mainSleeveMat = isAlt ? glossyLimeMat : glossyAmberMat;
        const mainBarrel = new THREE.Mesh(
          createRoundedBoxGeometry(1.36, 4.35, 1.18, 0.36, 4),
          mainSleeveMat
        );
        mainBarrel.position.set(0.18, 6.25, 2.15);
        mainBarrel.castShadow = true;
        mainBarrel.receiveShadow = true;
        podGroup.add(mainBarrel);

        // Nested glossy hot-magenta vertical pressure bolster hugging the inner flank of each pod (matching Page 22!)
        const bolster = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.46, 3.35, 10, 16),
          glossyMagentaMat
        );
        bolster.position.set(-0.56, 6.25, 1.98);
        bolster.castShadow = true;
        podGroup.add(bolster);

        // Bio-teal pressure collar band at base of alt pods (matching Page 22's crisp color accent!)
        if (isAlt) {
          const tealBand = new THREE.Mesh(
            createRoundedBoxGeometry(1.42, 0.68, 1.24, 0.16, 3),
            glossyTealMat
          );
          tealBand.position.set(0.18, 4.55, 2.15);
          podGroup.add(tealBand);
        }

        // Dark recessed carbon clamping straps wrapping top & bottom of the mid-barrel
        for (const strapY of [4.25, 8.25]) {
          const strap = new THREE.Mesh(createRoundedBoxGeometry(1.44, 0.18, 1.26, 0.05, 2), darkSteelMat);
          strap.position.set(0.18, strapY, 2.15);
          podGroup.add(strap);
        }

        // Crisp vertical/horizontal Marathon stencil fascia on the outer face of each pod
        const signMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(2.65, 0.86),
          isAlt ? podSignLimeMat : podSignAmberMat
        );
        signMesh.position.set(0.18, 6.38, 2.755);
        signMesh.rotation.z = Math.PI / 2;
        podGroup.add(signMesh);

        group.add(podGroup);
      }

      // --- 5. SHARP RECTILINEAR CHALK-WHITE OVERHEAD EXHAUST SHROUD (y = 10.35..12.95m) ---
      // Cantilevered rectangular brutalist chalk-white head (2.9m W x 2.55m H x 4.55m L)
      const headY = 11.65;
      addRounded(2.88, 2.55, 4.55, 0.14, cx, headY, cz + 0.18, glossyWhiteMat);
      // Dark carbon armored side exhaust vent louvers & chamfered top cap
      for (const sx of [cx - 1.46, cx + 1.46]) {
        addBox(0.1, 1.65, 2.6, sx, headY, cz + 0.45, darkSteelMat);
        for (let vi = 0; vi < 4; vi++) {
          addBox(0.14, 0.12, 2.25, sx, headY - 0.48 + vi * 0.34, cz + 0.45, gunmetalMat);
        }
      }
      // Subtle chalk-white stencil plate on both sides of the overhead shroud
      const headTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: '#f59e0b',
        code: 'FG-250',
        subcode: 'TURBINE EXHAUST',
        leftPlus: true,
        width: 1024,
        height: 256,
      });
      const headSignMat = new THREE.MeshStandardMaterial({ map: headTex, roughness: 0.26, metalness: 0.08 });
      const headLeftSign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.64), headSignMat);
      headLeftSign.position.set(cx - 1.45, headY + 0.86, cz + 0.2);
      headLeftSign.rotation.y = -Math.PI / 2;
      group.add(headLeftSign);
      const headRightSign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.64), headSignMat);
      headRightSign.position.set(cx + 1.45, headY + 0.86, cz + 0.2);
      headRightSign.rotation.y = Math.PI / 2;
      group.add(headRightSign);

      // Front Recessed Jet-Turbine Intake Cowl (-Z face at z = cz - 2.1 = 0.9) with spinning fan (animPart)
      const intakeZ = cz - 2.08;
      addRounded(2.54, 2.18, 0.42, 0.1, cx, headY, intakeZ, darkSteelMat);
      const intakeBacking = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.78, 0.14), rubberHoseMat);
      intakeBacking.position.set(cx, headY, intakeZ + 0.12);
      group.add(intakeBacking);
      // Glowing intake ring halo
      const intakeHalo = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.075, 12, 28), intakeGlowMat);
      intakeHalo.position.set(cx, headY, intakeZ - 0.12);
      group.add(intakeHalo);

      // High-speed 8-blade jet compressor fan spinning around Z axis (entry.animPart.rotation.z)
      const fanGroup = new THREE.Group();
      fanGroup.position.set(cx, headY, intakeZ - 0.06);
      const fanCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 14), chromeMat);
      fanCone.rotation.x = -Math.PI / 2;
      fanCone.position.z = -0.14;
      fanGroup.add(fanCone);
      for (let bi = 0; bi < 8; bi++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 0.05), chromeMat);
        blade.rotation.z = (bi * Math.PI) / 4;
        blade.rotation.y = 0.25;
        fanGroup.add(blade);
      }
      group.add(fanGroup);
      animPart = fanGroup;

      // Thick Looping Black Ribbed Fuel Lines curving dramatically out the rear of the white shroud into upper core
      for (let li = -1; li <= 1; li++) {
        const lxOff = li * 0.42;
        addTube(
          [
            new THREE.Vector3(cx + lxOff, headY + 0.28, cz + 2.38),
            new THREE.Vector3(cx + lxOff * 1.15, headY + 0.12, cz + 3.18),
            new THREE.Vector3(cx + lxOff * 1.15, 10.25, cz + 3.05),
            new THREE.Vector3(cx + lxOff * 0.9, 9.75, cz + 1.55),
          ],
          0.14,
          rubberHoseMat,
          20
        );
      }

      // Rooftop Insulated Power Terminal Pin at local (cx, 13.08, cz + 0.65) matching getPowerPinPos
      const pinX = cx;
      const pinZ = cz + 0.65;
      const pinBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.16, 12), darkSteelMat);
      pinBase.position.set(pinX, 12.92, pinZ);
      group.add(pinBase);
      const pinCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), amberGlowMat);
      pinCap.position.set(pinX, 13.08, pinZ);
      group.add(pinCap);

      // High-visibility status LED bar beneath front shroud chin
      const fgLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.16, 0.14),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.6,
          roughness: 0.2,
        })
      );
      fgLed.position.set(cx, headY - 1.24, intakeZ - 0.08);
      group.add(fgLed);
      led = fgLed;
    } else if (type === 'manufacturer') {
      // =========================================================================
      // 2.5 QUAD-CORE ASSEMBLER (QA-55) — ~10m tall, 12m wide, 11m long (6x6 footprint)
      // Local X: [-1.0..+11.0] (cx = +5.0), Local Z: [-1.0..+11.0] (cz = +5.0)
      // Monumental factory-hall-scale matte-black & chalk-white brutalist superstructure
      // with wide illuminated multi-arm robotic assembly bay, flanked by towering sculpted
      // bubbly cobalt-blue & bio-teal logic towers, bold horizontal magenta-and-black pill
      // coolant drum on the flat gridded roof, wrap-around acid-lime service catwalks with
      // exterior stairs, 4 side-by-side orange back INPUT chutes (lx=1..4; z=+11.005) and
      // 1 emerald-green front OUTPUT chute (lx=2; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.2, metalness: 0.1 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.2, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.26, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.24, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.18, metalness: 0.08 });
      const bayLightMat = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#e0f2fe',
        emissiveIntensity: 1.45,
        roughness: 0.2,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.1 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Monumental matte-black factory-hall base hall (11.2m wide x 5.45m tall x 10.6m long, centered at (5, y, 5))
      addBox(11.35, 0.26, 10.75, 5.0, 0.13, 5.0, gunmetalMat);
      // Lower solid floor slab & rear 4-bay intake bunker
      addBox(11.1, 0.72, 10.5, 5.0, 0.58, 5.0, carbonMat);
      addBox(10.8, 4.7, 3.15, 5.0, 3.15, 8.72, carbonMat);
      // Front armored hall face framing the central green OUTPUT chute & crisp chalk-white "CYBERACME // QUAD" fascia
      addBox(10.8, 4.7, 2.4, 5.0, 3.15, 0.72, carbonMat);
      // Mid-level slab ceiling over the wide robotic assembly hall
      addBox(11.2, 0.58, 10.6, 5.0, 5.42, 5.0, carbonMat);

      // Crisp chalk-white horizontal nameplate fascia along front & rear halls (Page 12!)
      const qaWhiteStripTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.acidLime,
        subcode: 'CYBERACME // QUAD',
        leftPlus: true,
        rightPlus: true,
        dotCluster: true,
        width: 1024,
        height: 220,
      });
      addBox(7.2, 1.05, 0.18, 5.0, 2.85, -0.52, glossyWhiteMat);
      addDecal(6.95, 0.92, 5.0, 2.85, -0.618, Math.PI, qaWhiteStripTex);
      addBox(7.2, 1.05, 0.18, 5.0, 3.65, 10.34, glossyWhiteMat);
      addDecal(6.95, 0.92, 5.0, 3.65, 10.438, 0, qaWhiteStripTex);

      // Bold acid-lime/black diagonal hazard accent bands on front lower corners
      const qaHazardTex = createMarathonBannerTexture({
        hazardRight: true,
        hazardRatio: 0.94,
        width: 512,
        height: 180,
      });
      addDecal(2.1, 0.68, 1.65, 1.05, -0.505, Math.PI, qaHazardTex);
      addDecal(2.1, 0.68, 8.35, 1.05, -0.505, Math.PI, qaHazardTex);

      // 2. Wide Illuminated Central Multi-Arm Robotic Assembly Bay (open viewing portals on BOTH flanks -X & +X!)
      // Interior illuminated assembly hall cavity (z = 2.0..7.1, y = 0.95..5.1)
      addBox(8.2, 0.34, 4.9, 5.0, 1.08, 4.65, gunmetalMat);
      for (const sx of [-1, 1]) {
        const bx = 5.0 + sx * 5.25;
        // Heavy chalk-white beveled viewing portal frame around each side assembly bay window
        addBox(0.32, 3.95, 0.36, bx, 2.95, 2.25, glossyWhiteMat);
        addBox(0.32, 3.95, 0.36, bx, 2.95, 7.05, glossyWhiteMat);
        addBox(0.32, 0.36, 5.15, bx, 4.88, 4.65, glossyWhiteMat);
        addBox(0.32, 0.36, 5.15, bx, 1.02, 4.65, glossyWhiteMat);
      }
      // Bright interior overhead bay lights illuminating all 4 robotic arms
      for (const lx of [3.2, 5.0, 6.8]) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 3.8), bayLightMat);
        light.position.set(lx, 5.06, 4.65);
        group.add(light);
      }

      // Central precision multi-arm robotic assembly core (4 synchronized arms rotating/plunging inside bay!)
      addBox(2.8, 0.52, 2.8, 5.0, 1.48, 4.65, carbonMat);
      addBox(2.1, 0.14, 2.1, 5.0, 1.78, 4.65, chromeMat);

      const quadArmsGroup = new THREE.Group();
      quadArmsGroup.position.set(5.0, 2.75, 4.65);
      const centralHub = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.72, 14), gunmetalMat);
      centralHub.position.y = 0.95;
      quadArmsGroup.add(centralHub);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const armPivot = new THREE.Group();
        armPivot.rotation.y = ang;
        const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 1.45), glossyWhiteMat);
        shoulder.position.set(0, 0.85, 0.92);
        armPivot.add(shoulder);
        const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.38, 0.24), gunmetalMat);
        forearm.position.set(0, 0.22, 1.52);
        forearm.rotation.x = 0.34;
        armPivot.add(forearm);
        const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.45, 8), glossyMagentaMat);
        wrist.position.set(0, -0.35, 1.26);
        wrist.rotation.x = -0.45;
        armPivot.add(wrist);
        quadArmsGroup.add(armPivot);
      }
      group.add(quadArmsGroup);
      animPart = quadArmsGroup;

      // 3. Towering Sculpted Bubbly Cobalt-Blue & Bio-Teal Rounded-Corner Polymer Logic Towers (Page 12 centerpiece!)
      const towerPositions: Array<[number, number, THREE.Material]> = [
        [-0.18, 1.25, glossyCobaltMat],
        [10.18, 1.25, glossyTealMat],
        [-0.18, 8.65, glossyTealMat],
        [10.18, 8.65, glossyCobaltMat],
      ];
      for (const [tx, tz, mat] of towerPositions) {
        const tower = new THREE.Mesh(createRoundedBoxGeometry(2.08, 5.25, 2.52, 0.48, 5), mat);
        tower.position.set(tx, 2.75, tz);
        tower.castShadow = true;
        tower.receiveShadow = true;
        group.add(tower);

        // Recessed dark carbon equatorial collar seam + heavy clamped conduit hose
        const band = new THREE.Mesh(createRoundedBoxGeometry(2.14, 0.14, 2.58, 0.06, 2), carbonMat);
        band.position.set(tx, 2.82, tz);
        group.add(band);

        const sgnX = tx < 5 ? -1 : 1;
        const cLoop = new THREE.CatmullRomCurve3([
          new THREE.Vector3(tx + sgnX * 0.92, 4.4, tz),
          new THREE.Vector3(tx + sgnX * 1.28, 3.6, tz),
          new THREE.Vector3(tx + sgnX * 1.24, 1.4, tz),
          new THREE.Vector3(tx + sgnX * 0.85, 0.95, tz),
        ]);
        const cTube = new THREE.Mesh(new THREE.TubeGeometry(cLoop, 16, 0.11, 8, false), rubberHoseMat);
        cTube.castShadow = true;
        group.add(cTube);
      }

      // 4. Wrap-Around Acid-Lime Mid-Level Service Catwalks with Tubular Handrails & Exterior Stairs (Page 12!)
      const cwY = 5.62;
      const cwMinX = -0.82;
      const cwMaxX = 10.82;
      const cwMinZ = -0.68;
      const cwMaxZ = 10.68;
      // Perimeter acid-lime fascia deck strips wrapping all 4 flanks
      addBox(cwMaxX - cwMinX, 0.22, 1.15, 5.0, cwY, cwMinZ + 0.55, glossyLimeMat);
      addBox(cwMaxX - cwMinX, 0.22, 1.15, 5.0, cwY, cwMaxZ - 0.55, glossyLimeMat);
      addBox(1.15, 0.22, cwMaxZ - cwMinZ, cwMinX + 0.55, cwY, 5.0, glossyLimeMat);
      addBox(1.15, 0.22, cwMaxZ - cwMinZ, cwMaxX - 0.55, cwY, 5.0, glossyLimeMat);

      const railH = 0.92;
      for (const ry of [cwY + railH, cwY + railH * 0.52]) {
        addStrutBetween(new THREE.Vector3(cwMinX, ry, cwMinZ), new THREE.Vector3(cwMaxX, ry, cwMinZ), 0.06, 0.06, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(cwMinX, ry, cwMaxZ), new THREE.Vector3(cwMaxX, ry, cwMaxZ), 0.06, 0.06, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(cwMinX, ry, cwMinZ), new THREE.Vector3(cwMinX, ry, cwMaxZ), 0.06, 0.06, glossyLimeMat, true);
        // Right mid-catwalk rail split cleanly at z = 1.15..2.15 for the ground-to-mid ladder entry gate
        addStrutBetween(new THREE.Vector3(cwMaxX, ry, cwMinZ), new THREE.Vector3(cwMaxX, ry, 1.15), 0.06, 0.06, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(cwMaxX, ry, 2.15), new THREE.Vector3(cwMaxX, ry, cwMaxZ), 0.06, 0.06, glossyLimeMat, true);
      }
      for (let i = 0; i <= 5; i++) {
        const px = cwMinX + ((cwMaxX - cwMinX) * i) / 5;
        addBox(0.065, railH, 0.065, px, cwY + railH / 2 + 0.04, cwMinZ, glossyLimeMat);
        addBox(0.065, railH, 0.065, px, cwY + railH / 2 + 0.04, cwMaxZ, glossyLimeMat);
        const pz = cwMinZ + ((cwMaxZ - cwMinZ) * i) / 5;
        addBox(0.065, railH, 0.065, cwMinX, cwY + railH / 2 + 0.04, pz, glossyLimeMat);
      }
      for (const pz of [cwMinZ, 1.15, 2.15, 4.2, 6.4, 8.5, cwMaxZ]) {
        addBox(0.065, railH, 0.065, cwMaxX, cwY + railH / 2 + 0.04, pz, glossyLimeMat);
      }

      // Exterior angled acid-lime service staircase ascending cleanly inside the right catwalk corridor (x = 9.71..10.65, clear of x = 9.575 penthouse wall)
      // from mid-catwalk (z = 3.0, y = 5.73) up to a flush upper grate landing bridge (z = 6.20..7.45, y = 8.62) stepping straight onto the gridded roof!
      const stCenterX = 10.18;
      const stOuterX = 10.65;
      const stInnerX = 9.71;
      const stStartY = cwY + 0.11;
      const stTopY = 8.62;
      addStrutBetween(new THREE.Vector3(stOuterX, stStartY, 3.0), new THREE.Vector3(stOuterX, stTopY, 6.2), 0.1, 0.22, glossyLimeMat);
      addStrutBetween(new THREE.Vector3(stInnerX, stStartY, 3.0), new THREE.Vector3(stInnerX, stTopY, 6.2), 0.1, 0.22, glossyLimeMat);
      // Angled outer handrail + stanchions along the upper staircase
      for (const hOff of [0.48, 0.94]) {
        addStrutBetween(
          new THREE.Vector3(stOuterX, stStartY + hOff, 3.0),
          new THREE.Vector3(stOuterX, stTopY + hOff, 6.2),
          0.055,
          0.055,
          glossyLimeMat,
          true
        );
      }
      for (const frac of [0.0, 0.5, 1.0]) {
        addBox(0.065, 0.96, 0.065, stOuterX, stStartY + frac * (stTopY - stStartY) + 0.48, 3.0 + frac * 3.2, glossyLimeMat);
      }
      for (let s = 0; s < 10; s++) {
        const frac = (s + 0.5) / 10;
        addBox(0.92, 0.08, 0.3, stCenterX, stStartY + frac * (stTopY - stStartY), 3.0 + frac * 3.2, gunmetalMat);
      }
      // Flush upper roof landing bridge connecting top stair step (z = 6.2) cleanly onto the x <= 9.575 penthouse roof deck!
      addBox(1.36, 0.16, 1.28, 10.04, stTopY, 6.84, gunmetalMat);
      // Angled knee-braces supporting upper stair landing from penthouse wall
      for (const bz of [6.3, 7.36]) {
        addStrutBetween(new THREE.Vector3(9.55, 7.25, bz), new THREE.Vector3(10.6, stTopY - 0.06, bz), 0.12, 0.12, carbonMat);
      }
      // Guard rails wrapping outer (+X = 10.65) and rear (+Z = 7.45) edges of top stair landing
      for (const hOff of [0.48, 0.94]) {
        addStrutBetween(new THREE.Vector3(stOuterX, stTopY + hOff, 6.2), new THREE.Vector3(stOuterX, stTopY + hOff, 7.45), 0.055, 0.055, glossyLimeMat, true);
        addStrutBetween(new THREE.Vector3(9.55, stTopY + hOff, 7.45), new THREE.Vector3(stOuterX, stTopY + hOff, 7.45), 0.055, 0.055, glossyLimeMat, true);
      }
      addBox(0.065, 0.96, 0.065, stOuterX, stTopY + 0.48, 7.45, glossyLimeMat);
      addBox(0.065, 0.96, 0.065, 9.55, stTopY + 0.48, 7.45, glossyLimeMat);

      // 5. Upper Brutalist Matte-Black & Chalk-White Penthouse Hall ("QA-55 / CYBERACME // QUAD") + Gridded Roof (y = 5.7..8.6m)
      addBox(9.15, 2.86, 8.55, 5.0, 7.15, 5.15, carbonMat);
      // Gridded industrial steel roof deck slabs
      for (const rx of [2.8, 7.2]) {
        for (const rz of [3.2, 7.1]) {
          addBox(3.7, 0.14, 3.2, rx, 8.62, rz, gunmetalMat);
        }
      }

      // Prominent Chalk-White upper billboard parapet with giant "QA-55 / CYBERACME // QUAD" graphic (Page 12!)
      const qaBillboardTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.acidLime,
        code: 'QA-55',
        subcode: 'CYBERACME // QUAD',
        hazardRight: true,
        hazardRatio: 0.32,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addBox(7.85, 2.32, 0.24, 5.0, 7.18, 0.85, glossyWhiteMat);
      addDecal(7.55, 2.1, 5.0, 7.18, 0.722, Math.PI, qaBillboardTex);
      addBox(0.24, 2.32, 7.2, 0.4, 7.18, 5.15, glossyWhiteMat);
      addDecal(6.9, 2.1, 0.272, 7.18, 5.15, -Math.PI / 2, qaBillboardTex);
      addDecal(6.9, 2.1, 9.588, 7.18, 5.15, Math.PI / 2, qaBillboardTex);

      // 6. Colossal Horizontal Hot-Magenta & Matte-Black Pill-Shaped Rooftop Coolant Drum (y = 8.6..10.24m! Page 12!)
      const roofDrum = new THREE.Group();
      roofDrum.position.set(5.0, 9.38, 5.35);
      const drumCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.86, 3.25, 12, 22), glossyMagentaMat);
      drumCore.rotation.z = Math.PI / 2;
      drumCore.castShadow = true;
      drumCore.receiveShadow = true;
      roofDrum.add(drumCore);
      // Wide matte-black structural cinch bands & rooftop saddle cradles
      for (const dx of [-1.05, 0.0, 1.05]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.89, 0.89, dx === 0 ? 0.65 : 0.22, 22), carbonMat);
        ring.rotation.z = Math.PI / 2;
        ring.position.x = dx;
        roofDrum.add(ring);
      }
      for (const dx of [-1.15, 1.15]) {
        addBox(0.45, 0.82, 1.55, dx, -0.58, 0, carbonMat, roofDrum);
      }
      group.add(roofDrum);

      // High-voltage insulated rooftop power pin mast (matches getPowerPinPos local (1.55, 10.28, 5.25))
      const pMastQa = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 1.62, 10), gunmetalMat);
      pMastQa.position.set(1.55, 9.42, 5.25);
      pMastQa.castShadow = true;
      group.add(pMastQa);
      const pCapQa = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), glossyMagentaMat);
      pCapQa.position.set(1.55, 10.28, 5.25);
      group.add(pCapQa);

      // 7. Dedicated Linear Conveyor Ports:
      // Standardized front/back belt mouthpieces are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front billboard parapet
      const qaLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.14, 0.1),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      qaLed.position.set(5.0, 8.48, 0.78);
      group.add(qaLed);
      led = qaLed;
    } else if (type === 'blender') {
      // =========================================================================
      // 2.8 PHASE-MIX REACTOR (PM-75) — ~11m tall, 11m wide, 10m long (6x5 footprint)
      // Local X: [-1.0..+11.0] (cx = +5.0), Local Z: [-1.0..+9.0] (cz = +4.0)
      // Heavy boxy matte-carbon industrial cradle framing a massive central spherical/
      // bubbly glossy emerald-green & acid-lime pressurized mixing chamber (with flared
      // sculpted polymer buttress pillars & glowing crimson/white equatorial seam bands),
      // flanked by twin angled chalk-white cryo-condenser pill drums & looping overhead
      // conduits. 2 orange belt IN + 2 pipe IN across back (lx=1..4; z=+9.005) and
      // 1 emerald belt OUT + 1 pipe OUT on front (lx=2, 3; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyEmeraldMat = new THREE.MeshStandardMaterial({ color: '#14a852', roughness: 0.18, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.2, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const seamRedGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff4d6d',
        emissive: '#e62e4d',
        emissiveIntensity: 1.45,
        roughness: 0.2,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.1 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Heavy boxy matte-carbon industrial base & twin flanking cradle towers (w = 10.9m, d = 9.3m, centered at (5, y, 4))
      addBox(11.0, 0.26, 9.35, 5.0, 0.13, 4.0, gunmetalMat);
      const pmBase = new THREE.Mesh(createRoundedBoxGeometry(10.85, 1.48, 9.15, 0.24, 3), carbonMat);
      pmBase.position.set(5.0, 0.86, 4.0);
      pmBase.castShadow = true;
      pmBase.receiveShadow = true;
      group.add(pmBase);

      // Left & right boxy matte-carbon structural cradle pylons flanking the massive green sphere (Page 15!)
      const pmSideTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.acidLime,
        code: 'PM-75',
        subcode: 'SEKIGUCHI // MIX',
        hazardRight: true,
        hazardRatio: 0.34,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      for (const sx of [-1, 1]) {
        const px = 5.0 + sx * 4.35;
        const pylon = new THREE.Mesh(createRoundedBoxGeometry(2.15, 7.35, 6.25, 0.22, 3), carbonMat);
        pylon.position.set(px, 5.12, 4.25);
        pylon.castShadow = true;
        pylon.receiveShadow = true;
        group.add(pylon);

        addDecal(4.45, 1.85, px + sx * 1.085, 5.45, 4.25, sx > 0 ? Math.PI / 2 : -Math.PI / 2, pmSideTex);
      }

      // Overhead heavy matte-carbon central manifold crown block bridging the sphere top (y = 8.8..10.45m)
      const crownManifold = new THREE.Mesh(createRoundedBoxGeometry(3.25, 1.68, 2.85, 0.22, 3), carbonMat);
      crownManifold.position.set(5.0, 9.65, 4.25);
      crownManifold.castShadow = true;
      group.add(crownManifold);

      // 2. Massive Central Spherical / Bubbly Glossy Emerald-Green & Acid-Lime Pressurized Mixing Chamber (Page 15 centerpiece!)
      const sphereCore = new THREE.Mesh(new THREE.SphereGeometry(3.48, 28, 22), glossyEmeraldMat);
      sphereCore.position.set(5.0, 5.38, 4.0);
      sphereCore.castShadow = true;
      sphereCore.receiveShadow = true;
      group.add(sphereCore);

      // Glowing crimson-red & chalk-white equatorial seam bands wrapping the massive emerald chamber (Page 15!)
      const redSeam = new THREE.Mesh(new THREE.TorusGeometry(3.49, 0.085, 10, 36), seamRedGlowMat);
      redSeam.rotation.x = Math.PI / 2;
      redSeam.position.set(5.0, 5.38, 4.0);
      group.add(redSeam);
      for (const ry of [5.14, 5.62]) {
        const whiteTrim = new THREE.Mesh(new THREE.TorusGeometry(3.47, 0.045, 8, 36), glossyWhiteMat);
        whiteTrim.rotation.x = Math.PI / 2;
        whiteTrim.position.set(5.0, ry, 4.0);
        group.add(whiteTrim);
      }

      // Four flared sculpted glossy Acid-Lime polymer buttress pillars hugging the 4 diagonal corners of the sphere (Page 15!)
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const buttressCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(5.0 + cosA * 3.55, 1.45, 4.0 + sinA * 3.55),
          new THREE.Vector3(5.0 + cosA * 3.68, 3.65, 4.0 + sinA * 3.68),
          new THREE.Vector3(5.0 + cosA * 3.62, 6.25, 4.0 + sinA * 3.62),
          new THREE.Vector3(5.0 + cosA * 2.45, 8.65, 4.0 + sinA * 2.45),
        ]);
        const buttress = new THREE.Mesh(new THREE.TubeGeometry(buttressCurve, 18, 0.62, 12, false), glossyLimeMat);
        buttress.castShadow = true;
        buttress.receiveShadow = true;
        group.add(buttress);

        // Flared wide polymer foot pad anchoring each buttress to the base deck
        const footPad = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 0.68, 14), glossyLimeMat);
        footPad.position.set(5.0 + cosA * 3.45, 1.52, 4.0 + sinA * 3.45);
        footPad.castShadow = true;
        group.add(footPad);
      }

      // Upper acid-lime sculpted dome collar crowning the emerald mixing sphere
      const upperLimeRing = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.42, 12, 28), glossyLimeMat);
      upperLimeRing.rotation.x = Math.PI / 2;
      upperLimeRing.position.set(5.0, 8.52, 4.0);
      upperLimeRing.castShadow = true;
      group.add(upperLimeRing);

      // Bold "PM-75 / SEKIGUCHI // MIX" stencil plate curved cleanly across the front emerald chamber face
      const pmFrontSphereTex = createMarathonBannerTexture({
        bg: '#14a852',
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'PM-75',
        subcode: 'SEKIGUCHI // MIX',
        hazardRight: true,
        hazardRatio: 0.34,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      addDecal(3.45, 1.48, 5.0, 6.22, 0.56, Math.PI, pmFrontSphereTex);

      // Animated high-pressure orbital impeller ring spinning around the upper crown collar!
      const impellerGroup = new THREE.Group();
      impellerGroup.position.set(5.0, 8.78, 4.0);
      const impRing = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.14, 10, 28), chromeMat);
      impRing.rotation.x = Math.PI / 2;
      impellerGroup.add(impRing);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.42), glossyLimeMat);
        fin.position.set(Math.cos(a) * 2.72, 0.1, Math.sin(a) * 2.72);
        fin.rotation.y = -a;
        impellerGroup.add(fin);
      }
      group.add(impellerGroup);
      animPart = impellerGroup;

      // 3. Twin Angled Chalk-White Cryo-Condenser Pill Drums & Thick Looping Overhead Conduits (Page 15!)
      const cryoLabelTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        subcode: 'CRYO-CONDENSER',
        leftPlus: true,
        dotCluster: true,
        width: 768,
        height: 240,
      });
      for (const sx of [-1, 1]) {
        const drumPivot = new THREE.Group();
        drumPivot.position.set(5.0 + sx * 3.85, 8.25, 2.25);
        drumPivot.rotation.z = -sx * 0.56;
        drumPivot.rotation.x = 0.24;

        const whiteDrum = new THREE.Mesh(new THREE.CapsuleGeometry(1.04, 2.38, 12, 22), glossyWhiteMat);
        whiteDrum.castShadow = true;
        whiteDrum.receiveShadow = true;
        drumPivot.add(whiteDrum);

        for (const dy of [-0.75, 0.75]) {
          const clamp = new THREE.Mesh(new THREE.CylinderGeometry(1.07, 1.07, 0.18, 22), carbonMat);
          clamp.position.y = dy;
          drumPivot.add(clamp);
        }
        const drumDecal = new THREE.Mesh(
          new THREE.PlaneGeometry(1.85, 0.56),
          new THREE.MeshStandardMaterial({ map: cryoLabelTex, roughness: 0.28 })
        );
        drumDecal.position.set(0, 0, -1.055);
        drumDecal.rotation.y = Math.PI;
        drumDecal.rotation.z = Math.PI / 2;
        drumPivot.add(drumDecal);
        group.add(drumPivot);

        // Heavy looping overhead dark rubber conduits arching from each angled white condenser drum into the crown manifold
        for (const hOff of [-0.32, 0.32]) {
          const hoseCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(5.0 + sx * 3.15, 9.55, 2.65 + hOff),
            new THREE.Vector3(5.0 + sx * 2.55, 10.75, 3.35 + hOff),
            new THREE.Vector3(5.0 + sx * 1.45, 10.65, 3.95 + hOff),
            new THREE.Vector3(5.0 + sx * 1.15, 9.75, 4.15 + hOff),
          ]);
          const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 18, 0.22, 10, false), rubberHoseMat);
          hose.castShadow = true;
          group.add(hose);
        }
      }

      // High-voltage rooftop power terminal mast on left pylon (matches getPowerPinPos local (1.15, 11.06, 5.45))
      const pMastPm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 2.35, 10), gunmetalMat);
      pMastPm.position.set(1.15, 9.86, 5.45);
      pMastPm.castShadow = true;
      group.add(pMastPm);
      const pCapPm = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), glossyLimeMat);
      pCapPm.position.set(1.15, 11.06, 5.45);
      group.add(pCapPm);

      // 4. Standardized Belt & Pipe Ports are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front crown manifold
      const pmLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.14, 0.1),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      pmLed.position.set(5.0, 9.82, 2.8);
      group.add(pmLed);
      led = pmLed;
    } else if (type === 'well_pressurizer') {
      // =========================================================================
      // 1.5 RESOURCE WELL PRESSURIZER (WP-150) — ~11m tall, 6m wide (3x3 centered)
      // Heavy angular matte-black octagonal base clamping over a ground fissure,
      // tall bubbly rounded violet-and-white cryo-compressor capsule tower,
      // concentric dark steel hammer-piston struts & animated sonic press ring,
      // frosty cyan cryo-condenser tubes, bold acid-lime rooftop service ring,
      // glowing violet pressure gauges, and heavy circular flanged gas PIPE OUTPUT.
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#28303b', roughness: 0.32, metalness: 0.8 });
      const glossyVioletMat = new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.18, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const cryoTubeMat = new THREE.MeshStandardMaterial({
        color: '#67e8f9',
        emissive: '#06b6d4',
        emissiveIntensity: 0.72,
        roughness: 0.2,
        metalness: 0.15,
      });
      const violetGlowMat = new THREE.MeshStandardMaterial({
        color: '#d8b4fe',
        emissive: '#a855f7',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.18 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Heavy angular matte-black octagonal base clamping over ground fissure (y = 0..2.92m, width ~5.4m)
      const baseSkirt = new THREE.Mesh(new THREE.CylinderGeometry(2.74, 2.86, 0.38, 8), gunmetalMat);
      baseSkirt.rotation.y = Math.PI / 8;
      baseSkirt.position.y = 0.19;
      baseSkirt.castShadow = true;
      baseSkirt.receiveShadow = true;
      group.add(baseSkirt);

      const octBody = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.68, 2.12, 8), carbonMat);
      octBody.rotation.y = Math.PI / 8;
      octBody.position.y = 1.44;
      octBody.castShadow = true;
      octBody.receiveShadow = true;
      group.add(octBody);

      const octCrown = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 2.38, 0.48, 8), gunmetalMat);
      octCrown.rotation.y = Math.PI / 8;
      octCrown.position.y = 2.74;
      octCrown.castShadow = true;
      group.add(octCrown);

      // Crisp octagonal Marathon stencil plates ("WP-150", "ARACHNE // CRYO-N2", white/black hazard slashes)
      const wpBaseBanner = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.carbon,
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.chalkWhite,
        code: 'WP-150',
        subcode: 'ARACHNE // CRYO-N2',
        hazardRight: true,
        hazardRatio: 0.32,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      for (const ang of [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
        const dist = 2.36;
        addDecal(1.88, 1.12, Math.sin(ang) * dist, 1.44, -Math.cos(ang) * dist, Math.PI - ang, wpBaseBanner);
      }

      // Twin glowing violet pressure gauge dials above the front gas pipe manifold (exact Page 7 detail!)
      for (const gx of [-0.46, 0.46]) {
        const gaugeHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 14), gunmetalMat);
        gaugeHousing.rotation.x = Math.PI / 2;
        gaugeHousing.position.set(gx, 2.02, -2.32);
        group.add(gaugeHousing);

        const gaugeFace = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14), violetGlowMat);
        gaugeFace.rotation.x = Math.PI / 2;
        gaugeFace.position.set(gx, 2.02, -2.42);
        group.add(gaugeFace);
      }

      // 2. Dramatic tall bubbly rounded violet-and-white cryo-compressor capsule tower (y = 2.95..10.55m)
      // Lower glossy chalk-white rounded bulb + hazard band
      const lowerWhiteBulb = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.12, 2.05, 24), glossyWhiteMat);
      lowerWhiteBulb.position.y = 4.02;
      lowerWhiteBulb.castShadow = true;
      lowerWhiteBulb.receiveShadow = true;
      group.add(lowerWhiteBulb);

      const lowerBulbCollar = new THREE.Mesh(new THREE.SphereGeometry(1.18, 22, 14), glossyWhiteMat);
      lowerBulbCollar.position.y = 3.12;
      group.add(lowerBulbCollar);

      const whiteHazardBand = new THREE.Mesh(
        new THREE.CylinderGeometry(1.195, 1.195, 0.44, 24),
        new THREE.MeshStandardMaterial({
          map: createHazardChevronTexture(MARATHON_PALETTE.carbon, MARATHON_PALETTE.chalkWhite),
          roughness: 0.35,
        })
      );
      whiteHazardBand.position.y = 4.46;
      group.add(whiteHazardBand);

      // Upper glossy electric-violet inflated cryo-compressor capsule + smooth dome top
      const upperVioletCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 4.45, 24), glossyVioletMat);
      upperVioletCyl.position.y = 7.26;
      upperVioletCyl.castShadow = true;
      upperVioletCyl.receiveShadow = true;
      group.add(upperVioletCyl);

      const upperVioletDome = new THREE.Mesh(new THREE.SphereGeometry(1.18, 24, 16), glossyVioletMat);
      upperVioletDome.position.y = 9.48;
      upperVioletDome.castShadow = true;
      group.add(upperVioletDome);

      // Divider compression collar between white & violet capsule halves
      const midSeamRing = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.24, 0.16, 24), carbonMat);
      midSeamRing.position.y = 5.04;
      group.add(midSeamRing);

      // Crisp vertical WP-150 stencil strips along the violet capsule flank
      const wpTowerColTex = createMarathonColumnTexture({
        bg: '#7c3aed',
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        topCode: 'WP-150',
        verticalLabel: 'ARACHNE // CRYO-N2',
        bottomHazard: true,
      });
      addDecal(0.86, 3.85, 0, 7.25, -1.19, Math.PI, wpTowerColTex);
      addDecal(0.86, 3.85, 0, 7.25, 1.19, 0, wpTowerColTex);

      // 3. Concentric dark steel hammer-piston struts, three heavy restraint rings & frosty cyan cryo tubes
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const sx = Math.cos(ang) * 1.56;
        const sz = Math.sin(ang) * 1.56;

        // Vertical heavy dark hammer-piston column
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 7.95, 12), gunmetalMat);
        strut.position.set(sx, 6.72, sz);
        strut.castShadow = true;
        group.add(strut);

        // Reinforced hydraulic hammer cylinder housing on lower half
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.35, 12), carbonMat);
        sleeve.position.set(sx, 4.15, sz);
        sleeve.castShadow = true;
        group.add(sleeve);

        // Frosty cyan cryo-condenser tube running parallel beside each strut and curving into base & top
        const cAng = ang + 0.24;
        const cx1 = Math.cos(cAng) * 1.38;
        const cz1 = Math.sin(cAng) * 1.38;
        const cryoCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(cAng) * 1.78, 2.62, Math.sin(cAng) * 1.78),
          new THREE.Vector3(cx1, 3.25, cz1),
          new THREE.Vector3(cx1, 9.55, cz1),
          new THREE.Vector3(Math.cos(cAng) * 0.96, 10.22, Math.sin(cAng) * 0.96),
        ]);
        const cryoTube = new THREE.Mesh(new THREE.TubeGeometry(cryoCurve, 20, 0.082, 8, false), cryoTubeMat);
        group.add(cryoTube);
      }

      // Three concentric dark matte-carbon horizontal steel structural rings encircling the tower
      for (const ry of [4.62, 6.82, 9.02]) {
        const cageRing = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.115, 10, 28), carbonMat);
        cageRing.rotation.x = Math.PI / 2;
        cageRing.position.y = ry;
        cageRing.castShadow = true;
        group.add(cageRing);
      }

      // Animated reciprocating pneumatic sonic hammer ring assembly (pumps up & down around the capsule!)
      const thumperGroup = new THREE.Group();
      thumperGroup.position.y = 5.45;
      const thumperMain = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.14, 10, 24), chromeMat);
      thumperMain.rotation.x = Math.PI / 2;
      thumperMain.castShadow = true;
      thumperGroup.add(thumperMain);
      const thumperGlow = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.065, 8, 24), violetGlowMat);
      thumperGlow.rotation.x = Math.PI / 2;
      thumperGroup.add(thumperGlow);
      group.add(thumperGroup);
      animPart = thumperGroup;

      // 4. Signature chunky Acid-Lime rooftop service crown ring (~11.0m height, exact match to Page 7!)
      const roofRing = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.24, 12, 30), glossyLimeMat);
      roofRing.rotation.x = Math.PI / 2;
      roofRing.position.y = 10.74;
      roofRing.castShadow = true;
      roofRing.receiveShadow = true;
      group.add(roofRing);

      // Insulated rooftop power terminal pin seated cleanly on rear-left rim (matches getPowerPinPos y = 11.08)
      const pCapWp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), violetGlowMat);
      pCapWp.position.set(-1.08, 11.08, 1.08);
      group.add(pCapWp);

      // 5. Standardized front circular gas PIPE OUTPUT socket is mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front octagon shoulder
      const wpLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.11, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      wpLed.position.set(0, 2.52, -2.26);
      group.add(wpLed);
      led = wpLed;
    } else if (type === 'synchrotron') {
      // =========================================================================
      // 2.9 SYNCHROTRON COLLIDER (SC-500) — ~12m tall, 14m wide, 12m long (7x6 footprint)
      // Local X: [-1.0..+13.0] (cx = +6.0), Local Z: [-1.0..+11.0] (cz = +5.0)
      // Massive matte-carbon brutalist structural cradle & chalk-white anchor buttresses
      // suspending a colossal accelerator ring wrapped in 16 chunky segmented bubbly
      // hot-magenta, chalk-white, and matte-black superconducting magnet coils, with
      // glowing electric-violet plasma conduits pulsing through an open central collision
      // chamber, heavy diagonal cable harnesses, and an overhead observation bridge.
      // 2 orange belt IN + 1 pipe IN on back (lx=2, 3, 4; z=+11.005) and 1 emerald belt
      // OUT centered on front (lx=3; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.82 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.18, metalness: 0.08 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const plasmaVioletMat = new THREE.MeshStandardMaterial({
        color: '#d8b4fe',
        emissive: '#a855f7',
        emissiveIntensity: 1.7,
        roughness: 0.15,
      });
      const plasmaCoreMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#c084fc',
        emissiveIntensity: 2.1,
        roughness: 0.1,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addStrutBetween = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        w: number,
        d: number,
        mat: THREE.Material,
        cylindrical = false
      ) => {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const geo = cylindrical
          ? new THREE.CylinderGeometry(w * 0.5, d * 0.5, len, 10)
          : new THREE.BoxGeometry(w, len, d);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.1 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Massive matte-carbon brutalist base & monumental chamfered gantry arch cradle (w = 13.4m, d = 11.2m, h = 12m!)
      addBox(13.4, 0.3, 11.2, 6.0, 0.15, 5.0, gunmetalMat);
      addBox(13.1, 0.72, 10.9, 6.0, 0.62, 5.0, carbonMat);

      // Rear input bunker manifold & front output platform beneath the giant collider arch
      addBox(9.2, 2.45, 2.35, 6.0, 1.85, 9.45, carbonMat);
      addBox(4.4, 1.95, 2.15, 6.0, 1.55, 0.45, carbonMat);

      // Monumental matte-carbon chamfered gantry arch straddling the colossal superconducting ring (Page 16!)
      for (const sx of [-1, 1]) {
        const ax = 6.0 + sx * 5.65;
        // Heavy vertical gantry leg pillars
        addBox(1.85, 8.65, 3.85, ax, 4.95, 5.0, carbonMat);
        // Chamfered diagonal upper arch shoulder beams rising up to the 11.6m crown
        addStrutBetween(
          new THREE.Vector3(ax, 8.85, 5.0),
          new THREE.Vector3(6.0 + sx * 3.15, 11.35, 5.0),
          1.45,
          3.45,
          carbonMat
        );
      }
      // Horizontal brutalist upper arch crown beam (y = 11.15m) + cantilevered steel observation bridge (y = 11.72m!)
      addBox(7.2, 1.15, 3.55, 6.0, 11.25, 5.0, carbonMat);
      addBox(4.8, 0.22, 2.85, 6.0, 11.75, 3.45, gunmetalMat);
      // Brushed-steel observation bridge guardrails
      const obY = 11.86;
      const obRailH = 0.62;
      for (const ry of [obY + obRailH, obY + obRailH * 0.5]) {
        addStrutBetween(new THREE.Vector3(3.65, ry, 2.08), new THREE.Vector3(8.35, ry, 2.08), 0.05, 0.05, steelRimMat, true);
        addStrutBetween(new THREE.Vector3(3.65, ry, 2.08), new THREE.Vector3(3.65, ry, 4.82), 0.05, 0.05, steelRimMat, true);
        addStrutBetween(new THREE.Vector3(8.35, ry, 2.08), new THREE.Vector3(8.35, ry, 4.82), 0.05, 0.05, steelRimMat, true);
      }
      for (const px of [3.65, 5.2, 6.8, 8.35]) {
        addBox(0.055, obRailH, 0.055, px, obY + obRailH / 2, 2.08, steelRimMat);
      }

      // Bold Crisp Chalk-White Armored Anchor Buttresses clamping the front-left & front-right flanks ("SC-500", Page 16!)
      const scButtressTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'SC-500',
        subcode: 'ARACHNE // SYNC',
        hazardRight: true,
        hazardRatio: 0.34,
        dotCluster: true,
        width: 1024,
        height: 440,
      });
      for (const sx of [-1, 1]) {
        const bx = 6.0 + sx * 5.05;
        const whitePillar = new THREE.Mesh(createRoundedBoxGeometry(2.15, 5.25, 2.85, 0.24, 3), glossyWhiteMat);
        whitePillar.position.set(bx, 3.25, 2.15);
        whitePillar.castShadow = true;
        whitePillar.receiveShadow = true;
        group.add(whitePillar);

        addDecal(1.88, 1.05, bx, 4.45, 0.718, Math.PI, scButtressTex);
        addDecal(2.35, 1.15, bx + sx * 1.085, 4.45, 2.15, sx > 0 ? Math.PI / 2 : -Math.PI / 2, scButtressTex);
      }

      // 2. Colossal Suspended Ring Accelerator wrapped in 16 Chunky Segmented Bubbly Hot-Magenta, Chalk-White & Matte-Black Coils!
      const ringCenterY = 5.95;
      const ringCenterZ = 5.0;
      const ringRadius = 4.18;

      // Inner dark carbon vacuum acceleration torus
      const vacuumRing = new THREE.Mesh(new THREE.TorusGeometry(ringRadius, 0.78, 16, 40), carbonMat);
      vacuumRing.position.set(6.0, ringCenterY, ringCenterZ);
      vacuumRing.castShadow = true;
      vacuumRing.receiveShadow = true;
      group.add(vacuumRing);

      // 16 alternating chunky inflated superconducting magnet coil collars wrapped radially around the ring tangent (exact Page 16!)
      const coilMats = [glossyMagentaMat, glossyWhiteMat, carbonMat];
      const numCoils = 16;
      const zAxis = new THREE.Vector3(0, 0, 1);
      for (let i = 0; i < numCoils; i++) {
        const ang = (i / numCoils) * Math.PI * 2;
        const coilMat = coilMats[i % 3];
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.44, 12, 18), coilMat);
        coil.position.set(6.0 + Math.cos(ang) * ringRadius, ringCenterY + Math.sin(ang) * ringRadius, ringCenterZ);
        const tangent = new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0).normalize();
        coil.quaternion.setFromUnitVectors(zAxis, tangent);
        coil.castShadow = true;
        coil.receiveShadow = true;
        group.add(coil);
      }

      // 3. Glowing Electric-Violet Plasma Conduits & High-Speed Spinning Central Collision Chamber (animPart spins on Z!)
      const plasmaChamber = new THREE.Group();
      plasmaChamber.position.set(6.0, ringCenterY, ringCenterZ);

      // Outer & inner electric-violet glowing plasma accelerator rings
      const outerPlasmaRing = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.16, 10, 32), plasmaVioletMat);
      plasmaChamber.add(outerPlasmaRing);
      const innerPlasmaRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 10, 28), plasmaVioletMat);
      plasmaChamber.add(innerPlasmaRing);
      // Blazing central particle collision singularity core
      const collisionCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 1), plasmaCoreMat);
      plasmaChamber.add(collisionCore);
      const coreCage = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 8, 18), chromeMat);
      coreCage.rotation.x = Math.PI / 3;
      plasmaChamber.add(coreCage);

      // 8 radial glowing plasma injector conduits & dark focusing magnets spanning the open center
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.15, 8), i % 2 === 0 ? plasmaVioletMat : gunmetalMat);
        spoke.position.set(Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0);
        spoke.rotation.z = a - Math.PI / 2;
        plasmaChamber.add(spoke);

        const node = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.65), i % 2 === 0 ? glossyMagentaMat : gunmetalMat);
        node.position.set(Math.cos(a) * 3.05, Math.sin(a) * 3.05, 0);
        node.rotation.z = a;
        plasmaChamber.add(node);
      }
      group.add(plasmaChamber);
      animPart = plasmaChamber;

      // 4. Heavy Diagonal Matte-Black Cable Harnesses sweeping from observation bridge down into the accelerator ring (Page 16!)
      for (const sx of [-1, 1]) {
        for (const hOff of [-0.35, 0.35]) {
          const harnessCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(6.0 + sx * 1.65, 11.45, 3.85 + hOff),
            new THREE.Vector3(6.0 + sx * 3.45, 9.65, 4.15 + hOff),
            new THREE.Vector3(6.0 + sx * 4.55, 7.65, 4.55 + hOff),
          ]);
          const harness = new THREE.Mesh(new THREE.TubeGeometry(harnessCurve, 16, 0.16, 8, false), rubberHoseMat);
          harness.castShadow = true;
          group.add(harness);
        }
      }

      // High-voltage rooftop power pin mast (matches getPowerPinPos local (1.75, 12.08, 6.25))
      const pMastSc = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.35, 10), gunmetalMat);
      pMastSc.position.set(1.75, 10.88, 6.25);
      pMastSc.castShadow = true;
      group.add(pMastSc);
      const pCapSc = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), plasmaVioletMat);
      pCapSc.position.set(1.75, 12.08, 6.25);
      group.add(pCapSc);

      // 5. Standardized Belt & Pipe Ports are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front arch crown
      const scLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.15, 0.1),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      scLed.position.set(6.0, 11.32, 3.2);
      group.add(scLed);
      led = scLed;
    } else if (type === 'fission_reactor') {
      // =========================================================================
      // 3.5 FISSION REACTOR (FR-2500) — ~20m tall, 14m wide, 14m long (7x7 footprint)
      // Local X: [-1.0..+13.0] (cx = +6.0), Local Z: [-1.0..+13.0] (cz = +6.0)
      // Monumental brutalist matte-black & chalk-white nuclear containment fortress
      // featuring a dramatic 20m flared glossy bubbly acid-lime & dark-slate hyperbolic
      // cooling tower integrated into a boxy armored reactor hall, flanked by chunky
      // rounded crimson-and-white radiation-shielded coolant capsule tanks, glowing
      // neon-green Cherenkov core slits behind armored louvers, bold hazard chevron
      // blast doors, wrap-around multi-level steel catwalks & stairs, 2.5 GW roof
      // power mast (15.65m), rear fuel-rod belt IN (lx=2) + large water pipe IN (lx=4),
      // and front nuclear-waste emerald belt OUT (lx=3).
      // =========================================================================
      const cz = 6.0;

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.34, metalness: 0.78 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.44, metalness: 0.65 });
      const darkSlateGlossMat = new THREE.MeshStandardMaterial({ color: '#2b3442', roughness: 0.22, metalness: 0.25 });
      const rubberHoseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.82, metalness: 0.1 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.16, metalness: 0.08 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.18, metalness: 0.08 });
      const grateMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.72 });
      const cherenkovGlowMat = new THREE.MeshStandardMaterial({
        color: '#a3e635',
        emissive: '#65a30d',
        emissiveIntensity: 1.85,
        roughness: 0.14,
      });
      const neonCoreMat = new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 2.1,
        roughness: 0.12,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.35,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 1.35,
        roughness: 0.24,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        rx = 0,
        ry = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addRounded = (
        w: number,
        h: number,
        d: number,
        r: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material
      ) => {
        const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, r, 4), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      const addTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 22) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 10, false), mat);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };

      // Helper to build a bold MIDA downward-chevron armored blast door (matching Page 23)
      const addChevronBlastDoor = (x: number, y: number, z: number, rotY: number, w = 2.25, h = 3.1) => {
        const doorGrp = new THREE.Group();
        doorGrp.position.set(x, y, z);
        doorGrp.rotation.y = rotY;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.26, 0.28), darkSteelMat);
        frame.castShadow = true;
        doorGrp.add(frame);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2), carbonMat);
        leaf.position.z = 0.08;
        doorGrp.add(leaf);
        // Crimson warning lintel header bar
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, 0.32), glossyCrimsonMat);
        lintel.position.set(0, h * 0.5 + 0.05, 0.06);
        doorGrp.add(lintel);
        // 3 bold chalk-white downward-pointing chevron V-bars
        for (let ci = 0; ci < 3; ci++) {
          const cy = -h * 0.26 + ci * (h * 0.27);
          const armL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.18, 0.08), glossyWhiteMat);
          armL.position.set(-w * 0.17, cy, 0.19);
          armL.rotation.z = -0.58;
          doorGrp.add(armL);
          const armR = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.18, 0.08), glossyWhiteMat);
          armR.position.set(w * 0.17, cy, 0.19);
          armR.rotation.z = 0.58;
          doorGrp.add(armR);
        }
        group.add(doorGrp);
      };

      // --- 1. MONUMENTAL REINFORCED CONTAINMENT FOUNDATION & CIRCULAR COOLING DRUM (14m x 14m) ---
      // Heavy lower rectangular fortress base pad spanning x:[-0.65..+12.65], z:[-0.85..+12.85]
      addRounded(13.2, 0.52, 13.5, 0.16, cx, 0.26, cz, darkSteelMat);

      // Rear massive circular ribbed concrete/carbon cooling tower plinth drum (centered at cx=6.0, z=7.95)
      const towerX = cx;
      const towerZ = 7.95;
      const drumBase = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.88, 4.35, 32), carbonMat);
      drumBase.position.set(towerX, 2.38, towerZ);
      drumBase.castShadow = true;
      drumBase.receiveShadow = true;
      group.add(drumBase);

      // Vertical brutalist buttress ribs wrapping around the circular cooling drum
      for (let ri = 0; ri < 16; ri++) {
        const ang = (ri / 16) * Math.PI * 2;
        const rx = towerX + Math.sin(ang) * 4.76;
        const rz = towerZ + Math.cos(ang) * 4.76;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.44, 4.35, 0.48), darkSteelMat);
        rib.position.set(rx, 2.38, rz);
        rib.rotation.y = ang;
        rib.castShadow = true;
        group.add(rib);
      }

      // Upper heavy circular collar deck ring at y = 4.48m
      const drumCollar = new THREE.Mesh(new THREE.CylinderGeometry(4.96, 4.86, 0.34, 32), gunmetalMat);
      drumCollar.position.set(towerX, 4.48, towerZ);
      drumCollar.castShadow = true;
      drumCollar.receiveShadow = true;
      group.add(drumCollar);

      // --- 2. DRAMATIC 20m FLARED GLOSSY ACID-LIME & DARK-SLATE HYPERBOLIC COOLING TOWER ---
      // Smooth sculpted LatheGeometry profile from y = 4.55m up to y = 19.95m (20m monumental height!)
      const towerRadiusAt = (t: number): number => {
        // Hyperbolic pinched-waist curve: base 4.25m -> pinch 2.48m at t=0.58 -> flared lip 3.42m at t=1.0
        const waist = 0.58;
        const dt = t - waist;
        if (dt <= 0) {
          const u = dt / waist; // -1..0
          return 2.48 + 1.77 * (u * u);
        } else {
          const u = dt / (1 - waist); // 0..1
          return 2.48 + 0.94 * Math.pow(u, 1.75);
        }
      };

      // Lower glossy dark-slate cooling tower skirt (y = 4.55 .. 11.45m, t: 0.0 .. 0.45)
      const lowerPts: THREE.Vector2[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = (i / 14) * 0.45;
        lowerPts.push(new THREE.Vector2(towerRadiusAt(t), 4.55 + t * 15.35));
      }
      const lowerTowerGeo = new THREE.LatheGeometry(lowerPts, 36);
      const lowerTower = new THREE.Mesh(lowerTowerGeo, darkSlateGlossMat);
      lowerTower.position.set(towerX, 0, towerZ);
      lowerTower.castShadow = true;
      lowerTower.receiveShadow = true;
      group.add(lowerTower);

      // Upper vivid glossy bubbly acid-lime flared bell (y = 11.45 .. 19.90m, t: 0.45 .. 1.0)
      const upperPts: THREE.Vector2[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = 0.45 + (i / 18) * 0.55;
        upperPts.push(new THREE.Vector2(towerRadiusAt(t), 4.55 + t * 15.35));
      }
      const upperTowerGeo = new THREE.LatheGeometry(upperPts, 36);
      const upperTower = new THREE.Mesh(upperTowerGeo, glossyLimeMat);
      upperTower.position.set(towerX, 0, towerZ);
      upperTower.castShadow = true;
      upperTower.receiveShadow = true;
      group.add(upperTower);

      // Inner shadowed dark-slate liner throat inside the open cooling tower mouth (so it looks genuinely hollow & deep!)
      const innerPts: THREE.Vector2[] = [
        new THREE.Vector2(3.38, 19.9),
        new THREE.Vector2(2.75, 17.5),
        new THREE.Vector2(2.25, 13.8),
        new THREE.Vector2(0.1, 13.6),
      ];
      const innerLinerMat = new THREE.MeshStandardMaterial({
        color: '#111820',
        roughness: 0.85,
        metalness: 0.15,
        side: THREE.BackSide,
      });
      const innerLiner = new THREE.Mesh(new THREE.LatheGeometry(innerPts, 32), innerLinerMat);
      innerLiner.position.set(towerX, 0, towerZ);
      group.add(innerLiner);

      // Inflated glossy acid-lime rolled torus lip crowning the 20m cooling tower rim
      const crownRim = new THREE.Mesh(new THREE.TorusGeometry(3.46, 0.24, 14, 40), glossyLimeMat);
      crownRim.rotation.x = Math.PI / 2;
      crownRim.position.set(towerX, 19.86, towerZ);
      crownRim.castShadow = true;
      group.add(crownRim);

      // Equatorial containment collar ring at the dark-slate / acid-lime transition (y = 11.45m)
      const waistCollar = new THREE.Mesh(new THREE.TorusGeometry(towerRadiusAt(0.45) + 0.08, 0.16, 12, 36), darkSteelMat);
      waistCollar.rotation.x = Math.PI / 2;
      waistCollar.position.set(towerX, 11.45, towerZ);
      group.add(waistCollar);

      // Animated spinning neon-green Cherenkov containment vortex ring visible around the tower collar & inner glow
      const vortexGroup = new THREE.Group();
      vortexGroup.position.set(towerX, 14.2, towerZ);
      const innerGlowDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.22, 0.18, 28), cherenkovGlowMat);
      vortexGroup.add(innerGlowDisc);
      for (let vi = 0; vi < 6; vi++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.28), neonCoreMat);
        fin.rotation.y = (vi * Math.PI) / 3;
        vortexGroup.add(fin);
      }
      // Exterior pulsing Cherenkov telemetry beacons orbiting the mid-tower transition collar
      for (let bi = 0; bi < 8; bi++) {
        const ba = (bi / 8) * Math.PI * 2;
        const r = towerRadiusAt(0.45) + 0.22;
        const orb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.22), neonCoreMat);
        orb.position.set(Math.sin(ba) * r, -2.75, Math.cos(ba) * r);
        orb.rotation.y = ba;
        vortexGroup.add(orb);
      }
      group.add(vortexGroup);
      animPart = vortexGroup;

      // --- 3. MONUMENTAL BOXY REACTOR HALL FORTRESS (front half: x = 1.65..10.35, z = 0.1..7.2, y = 0..11.4m) ---
      const hallW = 8.7;
      const hallD = 7.1;
      const hallZ = 3.65;
      addRounded(hallW, 11.2, hallD, 0.22, cx, 5.75, hallZ, carbonMat);

      // Heavy chalk-white armored facade framing the front upper reactor hall & side flanks (matching Page 23)
      addRounded(hallW + 0.24, 3.85, 0.52, 0.12, cx, 9.15, hallZ - hallD * 0.5 - 0.04, glossyWhiteMat);
      addRounded(0.42, 3.85, hallD + 0.16, 0.1, cx - hallW * 0.5 - 0.04, 9.15, hallZ, glossyWhiteMat);
      addRounded(0.42, 3.85, hallD + 0.16, 0.1, cx + hallW * 0.5 + 0.04, 9.15, hallZ, glossyWhiteMat);

      // Iconic oversized "FR-2500 / MIDA // FISSION" architectural signage on front (-Z) & both flanks
      const heroBannerTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'FR-2500',
        subcode: 'MIDA // FISSION',
        hazardRight: true,
        dotCluster: true,
        width: 1024,
        height: 360,
      });
      const heroBannerMat = new THREE.MeshStandardMaterial({ map: heroBannerTex, roughness: 0.26, metalness: 0.08 });
      // Huge front marquee (-Z)
      const frontMarquee = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.85), heroBannerMat);
      frontMarquee.position.set(cx, 9.15, hallZ - hallD * 0.5 - 0.32);
      frontMarquee.rotation.y = Math.PI;
      group.add(frontMarquee);
      // Left & right upper reactor hall marquees
      const leftMarquee = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.55), heroBannerMat);
      leftMarquee.position.set(cx - hallW * 0.5 - 0.27, 9.15, hallZ);
      leftMarquee.rotation.y = -Math.PI / 2;
      group.add(leftMarquee);
      const rightMarquee = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.55), heroBannerMat);
      rightMarquee.position.set(cx + hallW * 0.5 + 0.27, 9.15, hallZ);
      rightMarquee.rotation.y = Math.PI / 2;
      group.add(rightMarquee);

      // Glowing Neon-Green Cherenkov Core Slits behind Armored Radiation Louvers (y = 4.9..6.9m)
      // Front core window bay (-Z)
      addBox(7.2, 2.05, 0.38, cx, 5.88, hallZ - hallD * 0.5 - 0.04, darkSteelMat);
      addBox(6.7, 1.56, 0.16, cx, 5.88, hallZ - hallD * 0.5 - 0.16, neonCoreMat);
      // Vertical matte-black radiation shield louvers slicing across the glowing Cherenkov core!
      for (let li = -4; li <= 4; li++) {
        addBox(0.24, 1.92, 0.34, cx + li * 0.78, 5.88, hallZ - hallD * 0.5 - 0.22, carbonMat);
      }
      addBox(6.9, 0.14, 0.3, cx, 5.88, hallZ - hallD * 0.5 - 0.22, darkSteelMat);

      // Side glowing Cherenkov core bays on left (-X) and right (+X)
      for (const sxSign of [-1, 1]) {
        const bx = cx + sxSign * (hallW * 0.5 + 0.05);
        addBox(0.36, 1.9, 4.6, bx, 5.88, hallZ, darkSteelMat);
        addBox(0.18, 1.44, 4.1, bx + sxSign * 0.12, 5.88, hallZ, neonCoreMat);
        for (let li = -2; li <= 2; li++) {
          addBox(0.34, 1.78, 0.26, bx + sxSign * 0.16, 5.88, hallZ + li * 0.86, carbonMat);
        }
      }

      // Bold MIDA Downward-Chevron Armored Blast Doors on lower front face (flanking waste chute) & upper sides
      addChevronBlastDoor(cx - 2.65, 2.05, hallZ - hallD * 0.5 - 0.1, Math.PI, 2.05, 3.05);
      addChevronBlastDoor(cx + 2.65, 2.05, hallZ - hallD * 0.5 - 0.1, Math.PI, 2.05, 3.05);

      // Rooftop Armored Control-Rod Containment Hatches & Hoist Frames (y = 11.4..12.35m)
      for (const hz of [1.45, 4.35]) {
        addRounded(6.6, 0.82, 2.25, 0.14, cx, 11.72, hz, darkSteelMat);
        addBox(5.8, 0.14, 1.45, cx, 12.16, hz, gunmetalMat);
      }
      // Rooftop glowing green coolant vent strips
      addBox(6.2, 0.12, 0.24, cx, 11.42, 2.9, cherenkovGlowMat);

      // Insulated 2.5 GW High-Voltage Power Mast on Front-Left Roof Corner (local x=2.4, z=1.8 -> ox=-3.6, oz=-4.2, y=15.65m)
      const mastX = cx - 3.6;
      const mastZ = cz - 4.2;
      addRounded(0.95, 0.45, 0.95, 0.08, mastX, 11.55, mastZ, darkSteelMat);
      const mastCol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.85, 10), gunmetalMat);
      mastCol.position.set(mastX, 13.52, mastZ);
      mastCol.castShadow = true;
      group.add(mastCol);
      for (const ry of [13.9, 14.3, 14.7, 15.1]) {
        const cerDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 16), glossyWhiteMat);
        cerDisc.position.set(mastX, ry, mastZ);
        group.add(cerDisc);
      }
      addBox(1.45, 0.12, 0.16, mastX, 13.65, mastZ, darkSteelMat);
      const mastPinOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), cherenkovGlowMat);
      mastPinOrb.position.set(mastX, 15.65, mastZ);
      group.add(mastPinOrb);

      // --- 4. CHUNKY ROUNDED CRIMSON-AND-WHITE RADIATION-SHIELDED COOLANT CAPSULE TANKS ---
      // Flanking BOTH sides of the reactor hall (4 giant pill tanks: 2 left, 2 right, matching Page 23!)
      const tankPositions: Array<[number, number]> = [
        [0.45, 1.35],
        [0.45, 4.95],
        [11.55, 1.35],
        [11.55, 4.95],
      ];
      for (const [tx, tz] of tankPositions) {
        const sideDir = tx < cx ? -1 : 1;
        // Heavy matte-carbon pedestal saddle anchoring tank to ground deck
        addRounded(2.25, 0.95, 2.35, 0.16, tx, 0.72, tz, darkSteelMat);
        // Bottom glossy crimson capsule skirt
        const botDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.06, 20, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
          glossyCrimsonMat
        );
        botDome.position.set(tx, 1.85, tz);
        botDome.castShadow = true;
        group.add(botDome);
        const botCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 1.35, 22), glossyCrimsonMat);
        botCyl.position.set(tx, 2.52, tz);
        botCyl.castShadow = true;
        group.add(botCyl);
        // Middle crisp chalk-white radiation-shielded pressure sleeve band
        const midWhite = new THREE.Mesh(new THREE.CylinderGeometry(1.09, 1.09, 1.48, 22), glossyWhiteMat);
        midWhite.position.set(tx, 3.92, tz);
        midWhite.castShadow = true;
        group.add(midWhite);
        // Upper glossy crimson dome & crown
        const topCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 1.15, 22), glossyCrimsonMat);
        topCyl.position.set(tx, 5.22, tz);
        topCyl.castShadow = true;
        group.add(topCyl);
        const topDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.06, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
          glossyCrimsonMat
        );
        topDome.position.set(tx, 5.8, tz);
        topDome.castShadow = true;
        group.add(topDome);
        // Dark steel clamping bands + horizontal bridge brace into reactor hall wall
        for (const bandY of [3.18, 4.66]) {
          const clamp = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.09, 10, 24), darkSteelMat);
          clamp.rotation.x = Math.PI / 2;
          clamp.position.set(tx, bandY, tz);
          group.add(clamp);
        }
        // Thick black ribbed coolant transfer hose sweeping from bottom into reactor base
        addTube(
          [
            new THREE.Vector3(tx, 1.25, tz),
            new THREE.Vector3(tx - sideDir * 0.75, 0.85, tz),
            new THREE.Vector3(tx - sideDir * 1.4, 1.15, tz),
          ],
          0.22,
          rubberHoseMat,
          12
        );
      }

      // --- 5. WRAP-AROUND MULTI-LEVEL CATWALKS & EXTERIOR STEEL STAIRCASE (y = 4.45m & y = 7.35m) ---
      // Front mid-level catwalk gallery (y = 4.42m), extended left to x = -1.86 so the exterior stairs connect flush!
      addBox(14.16, 0.16, 1.05, 5.22, 4.42, -0.42, grateMat);
      // Catwalk safety handrails along front gallery (wrapping left stair landing front & outer corner)
      for (const railY of [4.98, 5.46]) {
        addBox(14.16, 0.065, 0.065, 5.22, railY, -0.92, chromeMat);
        addBox(0.065, 0.065, 1.02, -1.84, railY, -0.42, chromeMat);
      }
      for (const px of [-1.84, -0.82, 0.6, 2.2, 3.8, 5.4, 7.0, 8.6, 10.2, 12.26]) {
        addBox(0.07, 1.06, 0.07, px, 4.96, -0.92, darkSteelMat);
      }
      // Structural support columns anchoring the extended front-left stair landing down to ground
      addBox(0.16, 4.42, 0.16, -1.78, 2.21, -0.86, darkSteelMat);
      addBox(0.16, 4.42, 0.16, -0.88, 2.21, -0.86, darkSteelMat);

      // Circular wrap-around catwalk handrail around the rear cooling-tower plinth collar (y = 4.65..5.65m)
      for (const ringY of [5.12, 5.58]) {
        const cRail = new THREE.Mesh(new THREE.TorusGeometry(4.92, 0.055, 8, 36), chromeMat);
        cRail.rotation.x = Math.PI / 2;
        cRail.position.set(towerX, ringY, towerZ);
        group.add(cRail);
      }
      for (let si = 0; si < 16; si++) {
        const a = (si / 16) * Math.PI * 2;
        addBox(0.07, 1.05, 0.07, towerX + Math.sin(a) * 4.92, 5.1, towerZ + Math.cos(a) * 4.92, darkSteelMat);
      }

      // Upper service bridge catwalk framing the Cherenkov louver bay on front (y = 7.28m)
      // Front rail stops at x = 9.60 leaving a clean open ladder entry gate at x = 9.60..10.60!
      addBox(9.6, 0.16, 0.88, cx, 7.28, -0.34, grateMat);
      for (const railY of [7.82, 8.28]) {
        addBox(8.4, 0.06, 0.06, 5.4, railY, -0.76, glossyLimeMat);
      }
      for (const px of [1.22, 2.9, 4.58, 6.26, 7.94, 9.6]) {
        addBox(0.07, 1.0, 0.07, px, 7.8, -0.76, glossyLimeMat);
      }

      // Exterior diagonal steel staircase mounted cleanly OUTSIDE the left crimson coolant tanks (stairX = -1.34, x = -1.83..-0.85, completely clear of tanks at x = -0.67!)
      // Ascends forward from ground (z = 5.35, y = 0) straight up into the extended front 4.42m gallery landing (z = 0.08, y = 4.42)!
      const stairX = -1.34;
      const stairSteps = 14;
      const stRun = 5.25;
      const stRise = 4.42;
      for (let step = 0; step < stairSteps; step++) {
        const frac = (step + 0.5) / stairSteps;
        const sy = frac * stRise;
        const sz = 5.35 - frac * stRun;
        addBox(0.96, 0.08, 0.36, stairX, sy, sz, grateMat);
      }
      const frStAng = Math.atan2(stRise, stRun);
      const frStLen = Math.hypot(stRise, stRun);
      const stMidZ = 5.35 - stRun * 0.5;
      addBox(0.08, 0.2, frStLen, stairX - 0.5, stRise * 0.48, stMidZ, darkSteelMat, frStAng, 0, 0);
      addBox(0.08, 0.2, frStLen, stairX + 0.5, stRise * 0.48, stMidZ, darkSteelMat, frStAng, 0, 0);
      addBox(0.065, 0.065, frStLen, stairX - 0.5, stRise * 0.48 + 0.96, stMidZ, chromeMat, frStAng, 0, 0);
      addBox(0.055, 0.055, frStLen, stairX - 0.5, stRise * 0.48 + 0.48, stMidZ, chromeMat, frStAng, 0, 0);
      for (const frac of [0.0, 0.33, 0.66, 1.0]) {
        addBox(0.07, 1.02, 0.07, stairX - 0.5, frac * stRise + 0.5, 5.35 - frac * stRun, darkSteelMat);
      }

      // --- 6. AUTHORITATIVE FLUSH I/O PORTS ---
      // 6a. Rear Fuel-Rod Port Backing Bunker (standardized belt INPUT mouthpiece mounted via BUILDING_PORTS)
      const fuelInX = 4.0;
      addRounded(1.9, 1.95, 1.1, 0.14, fuelInX, 1.05, 12.18, darkSteelMat);

      // 6b. Rear Water Pipe Backing Bunker & Intake Conduit (standardized circular Pipe INPUT socket mounted via BUILDING_PORTS)
      const waterInX = 8.0;
      addRounded(1.9, 1.95, 1.1, 0.14, waterInX, 1.05, 12.18, darkSteelMat);
      // Heavy industrial water intake conduit plunging into circular cooling drum
      addTube(
        [
          new THREE.Vector3(waterInX, 0.85, 12.15),
          new THREE.Vector3(waterInX - 0.35, 1.45, 11.45),
          new THREE.Vector3(waterInX - 0.75, 2.25, 10.65),
        ],
        0.42,
        gunmetalMat,
        14
      );

      // 6c. Front Nuclear-Waste Port Backing Bunker (standardized belt OUTPUT mouthpiece mounted via BUILDING_PORTS)
      const wasteOutX = 6.0;
      addRounded(1.92, 1.95, 0.92, 0.14, wasteOutX, 1.04, -0.32, darkSteelMat);

      // High-visibility status LED bar on the front upper reactor hall cornice
      const frLed = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.24, 0.16),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.65,
          roughness: 0.2,
        })
      );
      frLed.position.set(cx, 11.24, hallZ - hallD * 0.5 - 0.18);
      group.add(frLed);
      led = frLed;
    } else if (type === 'transmuter') {
      // =========================================================================
      // 2.10 ANOMALY TRANSMUTER (AT-250) — ~11m tall, 8m wide, 9m long (4x5 footprint)
      // Local X: [-1.0..+7.0] (cx = +3.0), Local Z: [-1.0..+9.0] (cz = +4.0)
      // Stark obsidian matte-black monolithic twin towers angled slightly inward around
      // a levitating glowing violet geometric energy core suspended in magnetic containment
      // rings, fused with smooth inflated bubbly chalk-white, cobalt-blue, teal & magenta
      // ceramic field-stabilizer pods clamped along the sides and bold acid-lime warning
      // chevrons on the base deck. 2 orange belt IN on back (lx=1, 2; z=+9.005),
      // 1 emerald belt OUT (lx=1) + 1 circular pipe OUT (lx=2) on front (z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.32, metalness: 0.8 });
      const obsidianMat = new THREE.MeshStandardMaterial({ color: '#11141a', roughness: 0.44, metalness: 0.42 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.22, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.2, metalness: 0.1 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.2, metalness: 0.08 });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.2, metalness: 0.08 });
      const violetCoreMat = new THREE.MeshStandardMaterial({
        color: '#c4b5fd',
        emissive: '#8b5cf6',
        emissiveIntensity: 1.75,
        roughness: 0.12,
        metalness: 0.15,
      });
      const violetWireMat = new THREE.MeshStandardMaterial({
        color: '#f5f3ff',
        emissive: '#c084fc',
        emissiveIntensity: 2.1,
        wireframe: true,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.15 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Heavy matte-black obsidian base deck with bold Acid-Lime warning chevrons (Page 17!)
      addBox(7.52, 0.26, 9.05, 3.0, 0.13, 4.0, gunmetalMat);
      const atBase = new THREE.Mesh(createRoundedBoxGeometry(7.38, 1.96, 8.88, 0.22, 3), obsidianMat);
      atBase.position.set(3.0, 1.12, 4.0);
      atBase.castShadow = true;
      atBase.receiveShadow = true;
      group.add(atBase);

      // Bold Acid-Lime & Matte-Black warning chevron pad directly beneath the levitating anomaly core
      const deckChevronMat = new THREE.MeshStandardMaterial({
        map: createHazardChevronTexture(MARATHON_PALETTE.acidLime, MARATHON_PALETTE.carbon),
        roughness: 0.45,
        metalness: 0.2,
      });
      const chevronDeck = new THREE.Mesh(new THREE.PlaneGeometry(4.15, 5.25), deckChevronMat);
      chevronDeck.rotation.x = -Math.PI / 2;
      chevronDeck.position.set(3.0, 2.115, 3.85);
      group.add(chevronDeck);

      // 2. Stark Obsidian Matte-Black Monolithic Twin Towers angled slightly inward (~10.95m tall! Page 17!)
      const towerVerticalTex = createMarathonColumnTexture({
        bg: '#11141a',
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.chalkWhite,
        topCode: 'AT-250',
        verticalLabel: 'COMPILER // XMT',
        bottomHazard: false,
      });
      const towerHazardBanner = createMarathonBannerTexture({
        bg: '#11141a',
        fg: MARATHON_PALETTE.chalkWhite,
        accent: MARATHON_PALETTE.chalkWhite,
        code: 'AT-250',
        hazardRight: true,
        hazardRatio: 0.38,
        dotCluster: true,
        width: 768,
        height: 360,
      });

      for (const sx of [-1, 1]) {
        const towerGroup = new THREE.Group();
        towerGroup.position.set(3.0 + sx * 2.58, 2.0, 4.25);
        towerGroup.rotation.z = sx * 0.055; // Subtle monolithic inward cant

        // Tapered brutalist obsidian monolith shaft rising to y ≈ 10.95m
        const monolith = new THREE.Mesh(createRoundedBoxGeometry(2.15, 8.95, 3.85, 0.18, 3), obsidianMat);
        monolith.position.y = 4.48;
        monolith.castShadow = true;
        monolith.receiveShadow = true;
        towerGroup.add(monolith);

        // Inner circular chalk-white & violet magnetic field projector lens aimed at the levitating core!
        const emitterHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.45, 20), glossyWhiteMat);
        emitterHousing.rotation.z = Math.PI / 2;
        emitterHousing.position.set(-sx * 1.15, 4.35, -0.05);
        emitterHousing.castShadow = true;
        towerGroup.add(emitterHousing);

        const emitterLens = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 18), violetCoreMat);
        emitterLens.rotation.z = Math.PI / 2;
        emitterLens.position.set(-sx * 1.36, 4.35, -0.05);
        towerGroup.add(emitterLens);

        // Crisp vertical "AT-250 / COMPILER // XMT" graphics on front & outer monolith faces
        const frontFace = new THREE.Mesh(
          new THREE.PlaneGeometry(1.75, 5.45),
          new THREE.MeshStandardMaterial({ map: towerVerticalTex, roughness: 0.4 })
        );
        frontFace.position.set(0, 5.45, -1.935);
        frontFace.rotation.y = Math.PI;
        towerGroup.add(frontFace);

        const sideFace = new THREE.Mesh(
          new THREE.PlaneGeometry(3.15, 1.48),
          new THREE.MeshStandardMaterial({ map: towerHazardBanner, roughness: 0.4 })
        );
        sideFace.position.set(sx * 1.085, 6.95, 0);
        sideFace.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        towerGroup.add(sideFace);

        group.add(towerGroup);
      }

      // 3. Levitating Glowing Violet Geometric Energy Core suspended between Magnetic Containment Rings (Page 17!)
      // Lower & upper magnetic containment emitter platters with glowing violet rings
      for (const ringY of [4.42, 8.28]) {
        const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.56, 0.28, 24), gunmetalMat);
        platter.position.set(3.0, ringY, 4.2);
        platter.castShadow = true;
        group.add(platter);

        const magGlow = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.095, 10, 28), violetCoreMat);
        magGlow.rotation.x = Math.PI / 2;
        magGlow.position.set(3.0, ringY + (ringY < 6 ? 0.18 : -0.18), 4.2);
        group.add(magGlow);
      }

      // Animated levitating crystalline violet geometric core + wireframe geodesic lattice
      const coreGroup = new THREE.Group();
      coreGroup.position.set(3.0, 6.35, 4.2);
      const innerOcta = new THREE.Mesh(new THREE.OctahedronGeometry(1.12, 0), violetCoreMat);
      coreGroup.add(innerOcta);
      const outerLattice = new THREE.Mesh(new THREE.IcosahedronGeometry(1.36, 1), violetWireMat);
      coreGroup.add(outerLattice);
      const tiltHalo = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.065, 8, 24), violetCoreMat);
      tiltHalo.rotation.x = Math.PI / 3;
      coreGroup.add(tiltHalo);
      group.add(coreGroup);
      animPart = coreGroup;

      // 4. Smooth Inflated Bubbly Chalk-White, Cobalt-Blue, Bio-Teal & Magenta Field-Stabilizer Pods clamped on flanks (Page 17!)
      for (const sx of [-1, 1]) {
        const px = 3.0 + sx * 3.72;
        // Upper horizontal chalk-white & cobalt-blue stacked field-stabilizer capsules
        for (const [py, capMat] of [
          [5.15, glossyCobaltMat],
          [3.75, glossyWhiteMat],
        ] as Array<[number, THREE.Material]>) {
          const hPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 2.25, 10, 20), glossyWhiteMat);
          hPod.rotation.x = Math.PI / 2;
          hPod.position.set(px, py, 4.25);
          hPod.castShadow = true;
          hPod.receiveShadow = true;
          group.add(hPod);

          // Bold saturated cobalt-blue rounded front cap on each stabilizer pod
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.69, 18, 12), capMat);
          cap.position.set(px, py, 2.95);
          cap.castShadow = true;
          group.add(cap);

          const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.71, 0.71, 0.14, 18), carbonMat);
          strap.rotation.x = Math.PI / 2;
          strap.position.set(px, py, 4.25);
          group.add(strap);
        }

        // Lower colorful vertical bubbly stabilizer pods (bio-teal + hot-magenta accent, Page 17!)
        const vPodTeal = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.38, 10, 18), glossyTealMat);
        vPodTeal.position.set(px, 2.05, 2.95);
        vPodTeal.castShadow = true;
        group.add(vPodTeal);

        const vPodMag = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.38, 10, 18), glossyMagentaMat);
        vPodMag.position.set(px, 2.05, 5.45);
        vPodMag.castShadow = true;
        group.add(vPodMag);
      }

      // High-voltage rooftop power pin mast (matches getPowerPinPos local (0.55, 11.06, 4.65))
      const pCapAt = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), violetCoreMat);
      pCapAt.position.set(0.55, 11.06, 4.65);
      group.add(pCapAt);

      // 5. Standardized Belt & Pipe Ports are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the front obsidian base deck brow
      const atLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.12, 0.09),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      atLed.position.set(3.0, 2.02, -0.45);
      group.add(atLed);
      led = atLed;
    } else if (type === 'quantum_loom') {
      // =========================================================================
      // 2.11 QUANTUM LOOM (QL-1000) — ~15m tall, 15m wide, 12m long (8x6 footprint)
      // Local X: [-1.0..+15.0] (cx = +7.0), Local Z: [-1.0..+11.0] (cz = +5.0)
      // Cathedral-scale brutalist matte-black & chalk-white architectural gantry framing
      // three concentric spinning metallic & glowing hot-magenta quantum encoder rings
      // suspended over a dark reflective chamber, anchored by four huge bubbly sculpted
      // glossy bio-teal & crimson-pink harmonic dampener towers at the corners with
      // sweeping elevated circular walkways and color-blocked acid-lime & cobalt-blue
      // lower modules. 3 orange belt IN + 1 gas pipe IN across back (lx=2..5; z=+11.005)
      // and 1 emerald belt OUT + 1 gas pipe OUT on front (lx=3, 4; z=-1.005).
      // =========================================================================

      const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#272e38', roughness: 0.3, metalness: 0.82 });
      const obsidianMirrorMat = new THREE.MeshStandardMaterial({ color: '#0d1422', roughness: 0.08, metalness: 0.88 });
      const glossyWhiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.24, metalness: 0.08 });
      const glossyTealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.18, metalness: 0.08 });
      const glossyCrimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.2, metalness: 0.08 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.22, metalness: 0.08 });
      const glossyCobaltMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.cobalt, roughness: 0.22, metalness: 0.1 });
      const magentaGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff66c4',
        emissive: '#ec4899',
        emissiveIntensity: 1.85,
        roughness: 0.12,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: '#38f8ff',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.2,
      });
      const orangeBodyMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.3, metalness: 0.15 });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: '#ff9e2c',
        emissive: '#ff6a00',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });
      const emeraldBodyMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const emeraldGlowMat = new THREE.MeshStandardMaterial({
        color: '#34f57a',
        emissive: '#10d958',
        emissiveIntensity: 1.25,
        roughness: 0.24,
      });

      const addBox = (
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        z: number,
        mat: THREE.Material,
        parent: THREE.Object3D = group
      ): THREE.Mesh => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      const addDecal = (
        w: number,
        h: number,
        x: number,
        y: number,
        z: number,
        rotY: number,
        tex: THREE.CanvasTexture
      ) => {
        const plate = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.1 })
        );
        plate.position.set(x, y, z);
        plate.rotation.y = rotY;
        group.add(plate);
      };

      // 1. Massive Brutalist Lower Quantum Chamber Base & Dark Reflective Pool (w = 14.8m, d = 11.2m, y = 0..5.1m)
      addBox(14.8, 0.32, 11.2, 7.0, 0.16, 5.0, gunmetalMat);
      addBox(14.2, 4.55, 10.6, 7.0, 2.55, 5.0, carbonMat);

      // Dark reflective obsidian pool floor sitting recessed inside the upper chamber bowl (Page 18!)
      const mirrorPool = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.65, 0.24, 32), obsidianMirrorMat);
      mirrorPool.position.set(7.0, 4.92, 5.0);
      group.add(mirrorPool);

      // Saturated Color-Blocked Lower Module Bays tucked around the perimeter (Acid-Lime "QL-1000", Crimson & Cobalt-Blue — Page 18!)
      const qlLimeBannerTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.acidLime,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'QL-1000',
        hazardRight: true,
        hazardRatio: 0.38,
        width: 768,
        height: 360,
      });
      // Front & rear bold acid-lime & cobalt-blue lower perimeter modules
      for (const sz of [-1, 1]) {
        const zFace = sz < 0 ? -0.32 : 10.32;
        const rotFace = sz < 0 ? Math.PI : 0;
        const limeBay = new THREE.Mesh(createRoundedBoxGeometry(3.4, 3.85, 1.35, 0.22, 3), glossyLimeMat);
        limeBay.position.set(3.4, 2.25, zFace);
        limeBay.castShadow = true;
        group.add(limeBay);
        addDecal(2.75, 1.32, 3.4, 2.75, zFace + sz * 0.685, rotFace, qlLimeBannerTex);

        const cobaltBay = new THREE.Mesh(createRoundedBoxGeometry(3.2, 3.85, 1.35, 0.22, 3), glossyCobaltMat);
        cobaltBay.position.set(10.6, 2.25, zFace);
        cobaltBay.castShadow = true;
        group.add(cobaltBay);
      }

      // 2. Four Huge Bubbly Sculpted Glossy Bio-Teal & Crimson-Pink Harmonic Dampener Corner Towers (Page 18!)
      const cornerSpecs: Array<[number, number]> = [
        [0.35, 0.35],
        [13.65, 0.35],
        [0.35, 9.65],
        [13.65, 9.65],
      ];
      for (const [tx, tz] of cornerSpecs) {
        // Wide dark steel circular footing pad
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.56, 20), carbonMat);
        foot.position.set(tx, 0.28, tz);
        foot.castShadow = true;
        group.add(foot);

        // Massive flared bubbly sculpted bio-teal corner dampener monolith
        const lowerFlange = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.48, 3.45, 22), glossyTealMat);
        lowerFlange.position.set(tx, 2.22, tz);
        lowerFlange.castShadow = true;
        lowerFlange.receiveShadow = true;
        group.add(lowerFlange);

        const upperDome = new THREE.Mesh(new THREE.SphereGeometry(1.22, 22, 16), glossyTealMat);
        upperDome.position.set(tx, 3.92, tz);
        upperDome.castShadow = true;
        group.add(upperDome);

        const capFin = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.35, 10, 18), glossyTealMat);
        capFin.position.set(tx, 5.25, tz);
        capFin.castShadow = true;
        group.add(capFin);

        // Adjacent glossy crimson-pink rounded harmonic accumulator pod tucked beside each corner tower
        const sgnX = tx < 7 ? 1 : -1;
        const crimPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 2.25, 10, 20), glossyCrimsonMat);
        crimPod.position.set(tx + sgnX * 1.95, 2.45, tz);
        crimPod.castShadow = true;
        group.add(crimPod);
      }

      // 3. Sweeping Elevated Circular Crimson/White Perimeter Walkway Ring (y = 5.1..6.15m! Page 18!)
      const ringDeck = new THREE.Mesh(new THREE.TorusGeometry(5.38, 0.52, 12, 42), carbonMat);
      ringDeck.rotation.x = Math.PI / 2;
      ringDeck.scale.set(1.06, 0.92, 0.55);
      ringDeck.position.set(7.0, 5.25, 5.0);
      ringDeck.castShadow = true;
      group.add(ringDeck);

      const walkwayWhiteRail = new THREE.Mesh(new THREE.TorusGeometry(5.68, 0.14, 10, 42), glossyWhiteMat);
      walkwayWhiteRail.rotation.x = Math.PI / 2;
      walkwayWhiteRail.scale.set(1.06, 0.92, 1);
      walkwayWhiteRail.position.set(7.0, 5.88, 5.0);
      group.add(walkwayWhiteRail);

      const walkwayCrimsonTrim = new THREE.Mesh(new THREE.TorusGeometry(5.72, 0.11, 8, 42), glossyCrimsonMat);
      walkwayCrimsonTrim.rotation.x = Math.PI / 2;
      walkwayCrimsonTrim.scale.set(1.06, 0.92, 1);
      walkwayCrimsonTrim.position.set(7.0, 5.45, 5.0);
      group.add(walkwayCrimsonTrim);

      // 4. Cathedral-Scale Brutalist Matte-Black & Chalk-White Architectural Gantry Arch (y = 5.1..14.95m! Page 18!)
      const qlArchTex = createMarathonBannerTexture({
        bg: MARATHON_PALETTE.chalkWhite,
        fg: MARATHON_PALETTE.carbon,
        accent: MARATHON_PALETTE.carbon,
        code: 'QL-1000',
        subcode: 'COMPILER // LOOM',
        dotCluster: true,
        width: 1024,
        height: 360,
      });
      // Four soaring cathedral arch legs rising from the circular walkway up to the 14.8m crown!
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const lx = 7.0 + sx * 4.45;
          const lz = 5.0 + sz * 3.15;
          addBox(1.38, 9.45, 1.38, lx, 9.85, lz, carbonMat);
          // Outer chalk-white architectural shell cladding
          addBox(1.48, 8.95, 0.42, lx, 9.85, lz + sz * 0.58, glossyWhiteMat);
        }
      }
      // Massive overhead crossed cathedral arch beams crowning the loom at y = 14.2m (~15m total height!)
      addBox(10.35, 1.48, 2.25, 7.0, 14.18, 1.85, carbonMat);
      addBox(10.35, 1.48, 2.25, 7.0, 14.18, 8.15, carbonMat);
      addBox(2.25, 1.48, 8.45, 2.55, 14.18, 5.0, carbonMat);
      addBox(2.25, 1.48, 8.45, 11.45, 14.18, 5.0, carbonMat);
      // Central crossed overhead emitter hub directly above the spinning rings
      const crownHub = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.85, 1.15, 16), gunmetalMat);
      crownHub.position.set(7.0, 14.35, 5.0);
      crownHub.castShadow = true;
      group.add(crownHub);

      // Crisp chalk-white "QL-1000 / COMPILER // LOOM" arch billboards on front & rear cathedral crowns
      addBox(6.6, 1.55, 0.24, 7.0, 14.18, 0.68, glossyWhiteMat);
      addDecal(6.2, 1.35, 7.0, 14.18, 0.552, Math.PI, qlArchTex);
      addBox(6.6, 1.55, 0.24, 7.0, 14.18, 9.32, glossyWhiteMat);
      addDecal(6.2, 1.35, 7.0, 14.18, 9.448, 0, qlArchTex);

      // 5. Three Concentric Spinning Metallic & Glowing Hot-Magenta Quantum Encoder Rings (Page 18 centerpiece!)
      const loomGroup = new THREE.Group();
      loomGroup.position.set(7.0, 10.25, 5.0);
      for (const [ry, rad] of [
        [-1.35, 3.05],
        [0.0, 3.25],
        [1.35, 3.05],
      ] as Array<[number, number]>) {
        // Gleaming metallic brushed-steel outer encoder ring
        const steelRing = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.22, 12, 36), chromeMat);
        steelRing.rotation.x = Math.PI / 2;
        steelRing.position.y = ry;
        steelRing.castShadow = true;
        loomGroup.add(steelRing);

        // Blazing hot-magenta quantum plasma inner ring
        const glowRing = new THREE.Mesh(new THREE.TorusGeometry(rad - 0.24, 0.13, 10, 36), magentaGlowMat);
        glowRing.rotation.x = Math.PI / 2;
        glowRing.position.y = ry;
        loomGroup.add(glowRing);
      }
      // Subtle vertical luminous magenta quantum entanglement column linking the three rings to the reflective chamber
      const beamCol = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.68, 7.2, 16),
        new THREE.MeshStandardMaterial({
          color: '#f472b6',
          emissive: '#ec4899',
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.45,
        })
      );
      beamCol.position.y = -1.35;
      loomGroup.add(beamCol);
      group.add(loomGroup);
      animPart = loomGroup;

      // High-voltage rooftop power pin mast (matches getPowerPinPos local (2.65, 15.06, 6.15))
      const pCapQl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), magentaGlowMat);
      pCapQl.position.set(2.65, 15.06, 6.15);
      group.add(pCapQl);

      // 6. Standardized Belt & Pipe Ports are mounted automatically from BUILDING_PORTS

      // Status LED bar integrated into the upper front cathedral arch
      const qlLed = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.16, 0.1),
        new THREE.MeshStandardMaterial({
          color: MARATHON_PALETTE.acidLime,
          emissive: MARATHON_PALETTE.acidLime,
          emissiveIntensity: 1.05,
        })
      );
      qlLed.position.set(7.0, 14.95, 0.68);
      group.add(qlLed);
      led = qlLed;
    } else if (type === 'splitter' || type === 'merger') {
      // =========================================================================
      // MARATHON CONVEYOR SPLITTER (L-06) & CONVEYOR MERGER (L-07) — 2m x 2m x 2m (1x1 tile)
      // Matches user-supplied Marathon (2025) graphic-realism concept renders:
      //  - L-06 SPLIT: Matte-carbon core + recessed chalk-white Swiss-graphic plates,
      //    4 chunky bubbly glossy Acid-Lime corner bumper columns w/ twin rubber cinch bands,
      //    sculpted Acid-Lime top vent cowling w/ chalk-white shoulder cap & dual louvered grates,
      //    1 Orange INPUT (+Z) + 3 Emerald-Green OUTPUTS (-Z, -X, +X) w/ internal steel rollers.
      //  - L-07 MERGE: Matte-carbon core + recessed chalk-white Swiss-graphic plates,
      //    4 chunky bubbly glossy Bio-Teal upper/lower corner bumper guards w/ mid-clamp collars,
      //    sculpted two-tone Bio-Teal & Chalk-White top manifold w/ Hot-Magenta gasket collar & strap,
      //    3 Orange INPUTS (+Z, -X, +X) + 1 Emerald-Green OUTPUT (-Z) w/ internal steel rollers.
      // =========================================================================
      hasCustomBeltPorts = true;
      const isSplitter = type === 'splitter';

      const darkCoreMat = new THREE.MeshStandardMaterial({ color: '#181d25', roughness: 0.42, metalness: 0.32 });
      const rubberBandMat = new THREE.MeshStandardMaterial({ color: '#12151b', roughness: 0.82, metalness: 0.12 });
      const whitePlateMat = new THREE.MeshStandardMaterial({ color: '#eef2f5', roughness: 0.28, metalness: 0.06 });
      const steelRollerMat = new THREE.MeshStandardMaterial({ color: '#b8c4d2', roughness: 0.24, metalness: 0.54 });
      const grateDarkMat = new THREE.MeshStandardMaterial({ color: '#262e39', roughness: 0.48, metalness: 0.42 });
      const grateSlatMat = new THREE.MeshStandardMaterial({ color: '#8f9cab', roughness: 0.3, metalness: 0.52 });
      const glossyLimeMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        roughness: 0.18,
        metalness: 0.08,
      });
      const glossyTealMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.bioTeal,
        roughness: 0.18,
        metalness: 0.08,
      });
      const glossyMagentaMat = new THREE.MeshStandardMaterial({
        color: '#e62e6b',
        roughness: 0.2,
        metalness: 0.1,
      });
      const orangeRimMat = new THREE.MeshStandardMaterial({ color: '#ea6c12', roughness: 0.28, metalness: 0.12 });
      const orangeSlitMat = new THREE.MeshStandardMaterial({
        color: '#ffbe6b',
        emissive: '#ff7a14',
        emissiveIntensity: 1.75,
        roughness: 0.16,
      });
      const greenRimMat = new THREE.MeshStandardMaterial({ color: '#1eb858', roughness: 0.28, metalness: 0.12 });
      const greenSlitMat = new THREE.MeshStandardMaterial({
        color: '#6eff9f',
        emissive: '#10e05d',
        emissiveIntensity: 1.75,
        roughness: 0.16,
      });

      // Custom Swiss-International chalk-white side panel texture (L-06 // SPLIT or L-07 // MERGE)
      const makeRouterSideTex = (isSplit: boolean): THREE.CanvasTexture => {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 440;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#eef2f5';
        ctx.fillRect(0, 0, 512, 440);

        // Subtle panel bevel border
        ctx.strokeStyle = 'rgba(20, 24, 31, 0.14)';
        ctx.lineWidth = 6;
        ctx.strokeRect(6, 6, 500, 428);

        // Top Swiss band: bold code + diagonal black hazard stripes
        ctx.fillStyle = '#14181f';
        if (isSplit) {
          ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
          ctx.fillText('L-06', 22, 82);
          ctx.save();
          ctx.beginPath();
          ctx.rect(200, 24, 290, 58);
          ctx.clip();
          for (let sx = 170; sx < 520; sx += 32) {
            ctx.beginPath();
            ctx.moveTo(sx, 86);
            ctx.lineTo(sx + 16, 86);
            ctx.lineTo(sx + 44, 20);
            ctx.lineTo(sx + 28, 20);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        } else {
          // Merger concept: diagonal hazard stripes left, bold L-07 right
          ctx.save();
          ctx.beginPath();
          ctx.rect(22, 24, 270, 56);
          ctx.clip();
          for (let sx = -10; sx < 320; sx += 32) {
            ctx.beginPath();
            ctx.moveTo(sx, 84);
            ctx.lineTo(sx + 16, 84);
            ctx.lineTo(sx + 44, 20);
            ctx.lineTo(sx + 28, 20);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
          ctx.font = '900 72px "Segoe UI", Arial, sans-serif';
          ctx.fillText('L-07', 310, 82);
        }

        // Right flank graphic column (sits cleanly beside the recessed port tunnel on the left/center!)
        // Dot-matrix micro-text block
        ctx.fillStyle = '#64748b';
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 10; col++) {
            if ((row * 7 + col * 13) % 5 !== 0) {
              ctx.fillRect(356 + col * 12, 118 + row * 10, 7, 4);
            }
          }
        }

        // Minimalist geometric 1-to-3 diverging (SPLIT) or 3-to-1 converging (MERGE) vector pictogram
        ctx.strokeStyle = '#14181f';
        ctx.lineWidth = 7;
        ctx.lineCap = 'square';
        ctx.beginPath();
        if (isSplit) {
          ctx.moveTo(352, 226);
          ctx.lineTo(400, 226);
          ctx.moveTo(400, 226);
          ctx.lineTo(448, 192);
          ctx.moveTo(400, 226);
          ctx.lineTo(454, 226);
          ctx.moveTo(400, 226);
          ctx.lineTo(448, 260);
        } else {
          ctx.moveTo(356, 192);
          ctx.lineTo(406, 226);
          ctx.moveTo(352, 226);
          ctx.lineTo(406, 226);
          ctx.moveTo(356, 260);
          ctx.lineTo(406, 226);
          ctx.moveTo(406, 226);
          ctx.lineTo(456, 226);
        }
        ctx.stroke();

        // Sub-label + lower diagonal hazard strip
        ctx.fillStyle = '#14181f';
        ctx.font = '800 24px Consolas, monospace';
        ctx.fillText('+ TRAXUS', 352, 318);
        ctx.font = '800 22px Consolas, monospace';
        ctx.fillText(isSplit ? '// SPLIT' : '// MERGE', 352, 348);

        ctx.save();
        ctx.beginPath();
        ctx.rect(348, 370, 142, 42);
        ctx.clip();
        for (let sx = 320; sx < 520; sx += 28) {
          ctx.beginPath();
          ctx.moveTo(sx, 416);
          ctx.lineTo(sx + 13, 416);
          ctx.lineTo(sx + 34, 366);
          ctx.lineTo(sx + 21, 366);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      };

      const sideTex = makeRouterSideTex(isSplitter);
      const sideDecalMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.28, metalness: 0.06 });

      // 1. Matte-carbon structural main cube chassis (y = 0.04..1.62)
      const chassis = new THREE.Mesh(createRoundedBoxGeometry(1.9, 1.54, 1.9, 0.1, 3), darkCoreMat);
      chassis.position.set(0, 0.83, 0);
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      group.add(chassis);

      // Subtle base plinth pads
      const baseFoot = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 1.76), rubberBandMat);
      baseFoot.position.set(0, 0.04, 0);
      group.add(baseFoot);

      // 2. Four recessed chalk-white Swiss-graphic ceramic side plates (offset slightly proud on each face)
      const sideFaceDirs: Array<{ rotY: number; kind: BeltPortKind }> = isSplitter
        ? [
            { rotY: 0, kind: 'in' },        // +Z (back) = 1 Orange INPUT
            { rotY: Math.PI, kind: 'out' }, // -Z (front) = Output 1
            { rotY: -Math.PI / 2, kind: 'out' }, // -X (left) = Output 2
            { rotY: Math.PI / 2, kind: 'out' },  // +X (right) = Output 3
          ]
        : [
            { rotY: 0, kind: 'in' },        // +Z (back) = Input 1
            { rotY: -Math.PI / 2, kind: 'in' },  // -X (left) = Input 2
            { rotY: Math.PI / 2, kind: 'in' },   // +X (right) = Input 3
            { rotY: Math.PI, kind: 'out' }, // -Z (front) = 1 Emerald-Green OUTPUT
          ];

      for (const face of sideFaceDirs) {
        const fg = new THREE.Group();
        fg.rotation.y = face.rotY;

        // Chalk-white ceramic side faceplate with Swiss graphic decal
        const plate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.34, 0.05), whitePlateMat);
        plate.position.set(0, 0.84, 0.94);
        plate.receiveShadow = true;
        fg.add(plate);

        const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.3), sideDecalMat);
        decal.position.set(0, 0.84, 0.968);
        fg.add(decal);

        // Centered full-belt-width conveyor mouthpiece (inner clear span 1.30m W x 0.92m H, y = 0.50..1.42m)
        // cleanly swallows the 1.26m conveyor belt & rails while fitting snugly between the corner bumper columns!
        const isOut = face.kind === 'out';
        const rimMat = isOut ? greenRimMat : orangeRimMat;
        const slitMat = isOut ? greenSlitMat : orangeSlitMat;

        // Outer matte-black & brushed-steel chamfered collar frame (1.50m outer W x 1.06m outer H, flush at z = +1.04)
        const outerTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.16), darkCoreMat);
        outerTop.position.set(0, 1.44, 0.99);
        outerTop.castShadow = true;
        outerTop.userData.portKind = face.kind;
        fg.add(outerTop);

        const outerBot = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 0.18), darkCoreMat);
        outerBot.position.set(0, 0.45, 0.995);
        outerBot.castShadow = true;
        outerBot.userData.portKind = face.kind;
        fg.add(outerBot);

        for (const sSign of [-1, 1] as const) {
          const outerSide = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.04, 0.16), darkCoreMat);
          outerSide.position.set(sSign * 0.725, 0.945, 0.99);
          outerSide.castShadow = true;
          outerSide.userData.portKind = face.kind;
          fg.add(outerSide);

          // Colored Orange (IN) / Emerald-Green (OUT) inner collar cheek & glowing vertical wing bar
          const sideRim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.12), rimMat);
          sideRim.position.set(sSign * 0.695, 0.95, 1.02);
          sideRim.userData.portKind = face.kind;
          fg.add(sideRim);

          const sideSlit = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.045), slitMat);
          sideSlit.position.set(sSign * 0.74, 0.95, 1.065);
          sideSlit.userData.portKind = face.kind;
          fg.add(sideSlit);
        }

        const topRim = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.065, 0.12), rimMat);
        topRim.position.set(0, 1.41, 1.02);
        topRim.userData.portKind = face.kind;
        fg.add(topRim);

        const botRim = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.065, 0.14), rimMat);
        botRim.position.set(0, 0.48, 1.025);
        botRim.userData.portKind = face.kind;
        fg.add(botRim);

        // Deep shadowed open tunnel interior sitting cleanly proud of the chalk-white decal (z = 0.968)
        const voidBack = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.04), deepVoidMat);
        voidBack.position.set(0, 0.95, 0.98);
        fg.add(voidBack);

        // Internal brushed-chrome steel conveyor transfer rollers visible on the tunnel floor (y = 0.50m)
        for (let ri = 0; ri < 3; ri++) {
          const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.18, 10), steelRollerMat);
          roller.rotation.z = Math.PI / 2;
          roller.position.set(0, 0.5, 1.005 + ri * 0.036);
          fg.add(roller);
        }

        // Crisp glowing status slit bars on top & bottom lip of the colored mouthpiece collar
        const topSlit = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.032, 0.04), slitMat);
        topSlit.position.set(0, 1.445, 1.07);
        topSlit.userData.portKind = face.kind;
        fg.add(topSlit);
        const botSlit = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.032, 0.04), slitMat);
        botSlit.position.set(0, 0.45, 1.08);
        botSlit.userData.portKind = face.kind;
        fg.add(botSlit);

        group.add(fg);
      }

      // 3. Sculpted Marathon Corner Bumper Pods & Top Vent Manifold Cowling
      const buildVentGrate = (w: number, d: number, x: number, y: number, z: number) => {
        const well = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), grateDarkMat);
        well.position.set(x, y, z);
        group.add(well);
        const slats = Math.max(4, Math.round(d / 0.075));
        for (let i = 0; i < slats; i++) {
          const sz = z - d * 0.44 + (i / Math.max(1, slats - 1)) * (d * 0.88);
          const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.024, 0.024), grateSlatMat);
          slat.position.set(x, y + 0.018, sz);
          group.add(slat);
        }
      };

      if (isSplitter) {
        // L-06 SPLIT: 4 full-height chunky bubbly Acid-Lime corner bumper columns w/ twin rubber cinch rings
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const cxPos = sx * 0.89;
            const czPos = sz * 0.89;
            const col = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 1.32, 8, 14), glossyLimeMat);
            col.position.set(cxPos, 0.86, czPos);
            col.castShadow = true;
            group.add(col);

            // Twin stacked matte-black rubber cinch bands at top & bottom of each corner column
            for (const by of [0.28, 0.36, 1.32, 1.4]) {
              const band = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.026, 8, 16), rubberBandMat);
              band.rotation.x = Math.PI / 2;
              band.position.set(cxPos, by, czPos);
              group.add(band);
            }
          }
        }

        // Sculpted bubbly Acid-Lime top cowling housing (y = 1.56..1.98)
        const topHood = new THREE.Mesh(createRoundedBoxGeometry(1.66, 0.4, 1.66, 0.16, 4), glossyLimeMat);
        topHood.position.set(0, 1.78, 0);
        topHood.castShadow = true;
        topHood.receiveShadow = true;
        group.add(topHood);

        // Smooth chalk-white shoulder cap accent on one top quadrant (exact match to L-06 concept!)
        const whiteShoulder = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.42, 0.64, 0.14, 4), whitePlateMat);
        whiteShoulder.position.set(0.42, 1.79, -0.44);
        whiteShoulder.castShadow = true;
        group.add(whiteShoulder);

        // Two recessed brushed-steel louvered vent grates in the Acid-Lime top hood
        buildVentGrate(1.22, 0.62, -0.04, 1.98, 0.36);
        buildVentGrate(0.58, 0.56, -0.38, 1.98, -0.42);
      } else {
        // L-07 MERGE: 4 chunky bubbly Bio-Teal upper/lower corner bumper guards w/ dark mid-clamp seam
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const cxPos = sx * 0.9;
            const czPos = sz * 0.9;
            // Lower Bio-Teal corner bumper block
            const botPod = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.72, 0.32, 0.1, 4), glossyTealMat);
            botPod.position.set(cxPos, 0.4, czPos);
            botPod.castShadow = true;
            group.add(botPod);
            // Upper Bio-Teal corner knuckle wrapping over the upper lip
            const topPod = new THREE.Mesh(createRoundedBoxGeometry(0.34, 0.78, 0.34, 0.11, 4), glossyTealMat);
            topPod.position.set(cxPos, 1.28, czPos);
            topPod.castShadow = true;
            group.add(topPod);
            // Matte-black horizontal clamp ring gripping the waist seam between upper & lower pods
            const midClamp = new THREE.Mesh(createRoundedBoxGeometry(0.37, 0.12, 0.37, 0.04, 2), rubberBandMat);
            midClamp.position.set(cxPos, 0.84, czPos);
            group.add(midClamp);
          }
        }

        // Sleek Hot-Magenta underside gasket collar + top cinch strap (exact signature pop from L-07 concept!)
        const magCollar = new THREE.Mesh(createRoundedBoxGeometry(1.56, 0.12, 1.56, 0.05, 3), glossyMagentaMat);
        magCollar.position.set(0, 1.62, 0);
        group.add(magCollar);

        // Sculpted two-tone Bio-Teal (front-left) + Chalk-White (back-right) top manifold cap
        const tealTop = new THREE.Mesh(createRoundedBoxGeometry(1.58, 0.34, 0.92, 0.14, 4), glossyTealMat);
        tealTop.position.set(0, 1.82, 0.33);
        tealTop.castShadow = true;
        tealTop.receiveShadow = true;
        group.add(tealTop);

        const whiteTop = new THREE.Mesh(createRoundedBoxGeometry(1.58, 0.34, 0.82, 0.14, 4), whitePlateMat);
        whiteTop.position.set(0, 1.82, -0.38);
        whiteTop.castShadow = true;
        whiteTop.receiveShadow = true;
        group.add(whiteTop);

        // Hot-Magenta accent seam strap wrapping across the Bio-Teal / Chalk-White top manifold join
        const magStrap = new THREE.Mesh(createRoundedBoxGeometry(1.62, 0.36, 0.08, 0.03, 2), glossyMagentaMat);
        magStrap.position.set(0, 1.82, -0.02);
        group.add(magStrap);

        // Dual flush brushed-steel louvered vent grates on the top manifold
        buildVentGrate(1.16, 0.56, -0.08, 1.99, 0.34);
        buildVentGrate(1.16, 0.48, -0.08, 1.99, -0.36);
      }

      // Crisp top corner status LED indicator
      const routerLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.06, 0.06),
        new THREE.MeshStandardMaterial({
          color: isSplitter ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.bioTeal,
          emissive: isSplitter ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.bioTeal,
          emissiveIntensity: 1.2,
        })
      );
      routerLed.position.set(0.52, 2.0, -0.58);
      group.add(routerLed);
      led = routerLed;
    }

    // Attach standardized Satisfactory-style I/O ports authoritatively from BUILDING_PORTS
    const ports = BUILDING_PORTS[type];
    if (ports) {
      for (const slot of ports) {
        if (slot.media === 'pipe' || !hasCustomBeltPorts) {
          addPortSlot(slot);
        }
      }
    }

    // Mount climbable Marathon industrial service ladders directly from the shared traversal spec
    const travSpec = BUILDING_TRAVERSAL[type];
    if (travSpec?.ladders) {
      const ladRailMat = new THREE.MeshStandardMaterial({ color: '#242b35', roughness: 0.38, metalness: 0.52 });
      const ladRungMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.24, metalness: 0.54 });
      const ladLimeMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        emissive: '#4d6608',
        emissiveIntensity: 0.25,
        roughness: 0.26,
        metalness: 0.14,
      });
      const ladTealMat = new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.bioTeal,
        emissive: '#084e43',
        emissiveIntensity: 0.25,
        roughness: 0.26,
        metalness: 0.14,
      });

      for (const lad of travSpec.ladders) {
        if (!lad.renderMesh) continue;
        const ladGroup = new THREE.Group();
        const halfW = (lad.width ?? 0.52) * 0.5;
        const climbH = Math.max(0.6, lad.topY - lad.bottomY);
        const railH = climbH + 0.78;
        const accentMat = lad.accent === 'teal' ? ladTealMat : lad.accent === 'steel' ? ladRungMat : ladLimeMat;

        // Build ladder in local +Z outward space, then orient to (lad.nx, lad.nz)
        const railGeo = new THREE.CylinderGeometry(0.032, 0.032, railH, 8);
        const topGripGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.56, 8);
        const topHoopsGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8);
        for (const sx of [-halfW, halfW]) {
          const rail = new THREE.Mesh(railGeo, ladRailMat);
          rail.position.set(sx, lad.bottomY + railH * 0.5, 0);
          rail.castShadow = true;
          ladGroup.add(rail);

          // High-visibility safety grip sleeve on top stanchion rising above the deck
          const grip = new THREE.Mesh(topGripGeo, accentMat);
          grip.position.set(sx, lad.topY + 0.48, 0);
          ladGroup.add(grip);

          // Curved return rail anchoring back into the roof/balcony deck edge
          const topReturn = new THREE.Mesh(topHoopsGeo, accentMat);
          topReturn.rotation.x = Math.PI / 2;
          topReturn.position.set(sx, lad.topY + 0.76, -0.18);
          ladGroup.add(topReturn);
        }

        // Brushed-chrome rungs every 0.32m (bottom entry rung accented for instant readability)
        const rungStep = 0.32;
        const rungCount = Math.max(2, Math.floor((climbH - 0.1) / rungStep) + 1);
        const rungGeo = new THREE.CylinderGeometry(0.02, 0.02, halfW * 2 + 0.02, 8);
        rungGeo.rotateZ(Math.PI / 2);
        for (let r = 0; r < rungCount; r++) {
          const ry = lad.bottomY + 0.24 + r * rungStep;
          if (ry > lad.topY - 0.04) break;
          const rung = new THREE.Mesh(rungGeo, r === 0 ? accentMat : ladRungMat);
          rung.position.set(0, ry, 0);
          ladGroup.add(rung);
        }

        // Structural stand-off mounting brackets tying rails cleanly back into the machine wall
        const bracketGeo = new THREE.BoxGeometry(0.07, 0.07, 0.26);
        const bracketCount = Math.max(2, Math.ceil(climbH / 1.65) + 1);
        for (let bi = 0; bi < bracketCount; bi++) {
          const by = lad.bottomY + 0.45 + (bi / Math.max(1, bracketCount - 1)) * Math.max(0.2, climbH - 0.65);
          for (const sx of [-halfW, halfW]) {
            const br = new THREE.Mesh(bracketGeo, ladRailMat);
            br.position.set(sx, by, -0.13);
            ladGroup.add(br);
          }
        }

        ladGroup.position.set(lad.lx, 0, lad.lz);
        ladGroup.rotation.y = Math.atan2(lad.nx, lad.nz);
        group.add(ladGroup);
      }
    }

    return {
      group,
      type,
      animPart,
      led,
      beltSpurs,
      beltCurve: isBeltType(type) ? beltCurve : undefined,
      beltProfileSig: isBeltType(type) ? beltProfile.sig : undefined,
      workbayAnchor,
    };
  }

  private createItemMesh(item: ItemId): THREE.Object3D {
    const custom = createCustomItemMesh(item);
    if (custom) {
      custom.userData.grounded = true;
      return custom;
    }

    const def = ITEMS[item];
    let geo = this.itemGeoCache.get(def.shape);
    if (!geo) {
      switch (def.shape) {
        case 'ore': geo = new THREE.OctahedronGeometry(0.18, 0); break;
        case 'ingot': geo = new THREE.BoxGeometry(0.32, 0.14, 0.2); break;
        case 'plate': geo = new THREE.BoxGeometry(0.32, 0.08, 0.32); break;
        case 'rod': geo = new THREE.CylinderGeometry(0.06, 0.06, 0.38, 8); geo.rotateZ(Math.PI / 2); break;
        case 'coil': geo = new THREE.TorusGeometry(0.14, 0.055, 8, 14); geo.rotateX(Math.PI / 2); break;
        case 'board': geo = new THREE.BoxGeometry(0.3, 0.07, 0.24); break;
        case 'frame': geo = new THREE.BoxGeometry(0.28, 0.28, 0.28); break;
        case 'core': geo = new THREE.OctahedronGeometry(0.2, 0); break;
      }
      this.itemGeoCache.set(def.shape, geo);
    }

    let mat = this.itemMatCache.get(item);
    if (!mat) {
      const isMineralMatte =
        item === 'ore_regolith' ||
        item === 'part_poly_conc' ||
        def.category === 'bio' ||
        def.category === 'fuel';
      mat = new THREE.MeshStandardMaterial({
        color: def.color,
        roughness: isMineralMatte ? 0.84 : 0.3,
        metalness: isMineralMatte ? 0.08 : 0.55,
        emissive: def.tier >= 5 ? def.color : '#000000',
        emissiveIntensity: def.tier >= 5 ? 0.45 : 0,
      });
      this.itemMatCache.set(item, mat);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  }

  private createRemotePlayerMesh(): THREE.Group {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.34, 1.0, 4, 8),
      new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.35 })
    );
    shell.position.y = 0.9;
    shell.castShadow = true;
    g.add(shell);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.22),
      new THREE.MeshStandardMaterial({
        color: MARATHON_PALETTE.acidLime,
        emissive: MARATHON_PALETTE.acidLime,
        emissiveIntensity: 0.8,
      })
    );
    visor.position.set(0, 1.48, -0.24);
    g.add(visor);
    return g;
  }

  /**
   * Renders a crisp offscreen 3D studio portrait of any BuildingType directly from its actual
   * Marathon mesh and caches it as a PNG data URL for the Build Catalog cards & Hotbar.
   */
  public getBuildingThumbnail(type: BuildingType): string {
    const cached = this.thumbnailCache.get(type);
    if (cached) return cached;

    interface ThumbPreset {
      azimuthDeg: number; // Camera horizontal orbit angle around center: 0 = +Z (rear), 180 = -Z (hero front)
      elev: number;       // Vertical elevation factor relative to dist
      zoom: number;       // Distance multiplier relative to maxDim
      lookY?: number;     // LookAt Y multiplier relative to center.y
      maxBoxY?: number;   // Optional ceiling clamp for framing tall sky-beams (e.g. orbital_uplink)
    }

    const THUMB_PRESETS: Partial<Record<BuildingType, ThumbPreset>> = {
      // Extractors
      drop_drill: { azimuthDeg: 34, elev: 0.42, zoom: 1.48 },
      miner: { azimuthDeg: 148, elev: 0.46, zoom: 1.64 },
      miner_mk2: { azimuthDeg: 148, elev: 0.44, zoom: 1.66 },
      miner_mk3: { azimuthDeg: 148, elev: 0.4, zoom: 1.68 },
      fluid_extractor: { azimuthDeg: 148, elev: 0.46, zoom: 1.56 },
      well_pressurizer: { azimuthDeg: 32, elev: 0.36, zoom: 1.72, lookY: 0.98 },
      // Logistics
      belt: { azimuthDeg: 28, elev: 0.62, zoom: 1.42 },
      belt_mk2: { azimuthDeg: 28, elev: 0.62, zoom: 1.42 },
      belt_mk3: { azimuthDeg: 28, elev: 0.62, zoom: 1.42 },
      belt_mk4: { azimuthDeg: 28, elev: 0.62, zoom: 1.42 },
      belt_mk5: { azimuthDeg: 28, elev: 0.62, zoom: 1.42 },
      splitter: { azimuthDeg: 45, elev: 0.54, zoom: 1.74 },
      merger: { azimuthDeg: 135, elev: 0.54, zoom: 1.74 },
      pipe: { azimuthDeg: 36, elev: 0.54, zoom: 1.48 },
      storage: { azimuthDeg: 124, elev: 0.44, zoom: 1.48 },
      // Production (hero front faces -Z for standard machines)
      smelter: { azimuthDeg: 146, elev: 0.48, zoom: 1.54 },
      foundry: { azimuthDeg: 148, elev: 0.5, zoom: 1.52 },
      constructor: { azimuthDeg: 116, elev: 0.44, zoom: 1.54 },
      assembler: { azimuthDeg: 148, elev: 0.46, zoom: 1.52 },
      refinery: { azimuthDeg: 148, elev: 0.42, zoom: 1.56 },
      packager: { azimuthDeg: 148, elev: 0.46, zoom: 1.52 },
      manufacturer: { azimuthDeg: 148, elev: 0.46, zoom: 1.5 },
      blender: { azimuthDeg: 150, elev: 0.48, zoom: 1.52 },
      synchrotron: { azimuthDeg: 28, elev: 0.44, zoom: 1.52 },
      transmuter: { azimuthDeg: 28, elev: 0.44, zoom: 1.54 },
      quantum_loom: { azimuthDeg: 28, elev: 0.46, zoom: 1.54 },
      // Power
      power_pole: { azimuthDeg: 36, elev: 0.28, zoom: 1.54, lookY: 0.98 },
      power_pole_mk2: { azimuthDeg: 36, elev: 0.28, zoom: 1.62, lookY: 0.98 },
      power_pole_mk3: { azimuthDeg: 36, elev: 0.28, zoom: 1.62, lookY: 0.98 },
      biomass_burner: { azimuthDeg: 32, elev: 0.48, zoom: 1.52 },
      solar_panel: { azimuthDeg: 28, elev: 0.5, zoom: 1.54 },
      coal_generator: { azimuthDeg: 146, elev: 0.44, zoom: 1.56 },
      fuel_generator: { azimuthDeg: 148, elev: 0.34, zoom: 1.72, lookY: 0.98 },
      fission_reactor: { azimuthDeg: 148, elev: 0.42, zoom: 1.56 },
      // Charter & Special Terminals
      orbital_uplink: { azimuthDeg: 148, elev: 0.32, zoom: 1.56, lookY: 0.96, maxBoxY: 45.5 },
      sink: { azimuthDeg: 146, elev: 0.48, zoom: 1.54 },
      shell_armory: { azimuthDeg: 152, elev: 0.34, zoom: 1.5 },
      telemetry_lab: { azimuthDeg: 152, elev: 0.36, zoom: 1.5 },
      // Defense / War
      turret_kinetic: { azimuthDeg: -42, elev: 0.38, zoom: 1.38 },
      turret_rail: { azimuthDeg: -44, elev: 0.36, zoom: 1.45 },
      radar_tower: { azimuthDeg: -38, elev: 0.22, zoom: 1.54, lookY: 0.98 },
      unit_fabricator: { azimuthDeg: 146, elev: 0.36, zoom: 1.56 },
      artillery_battery: { azimuthDeg: 38, elev: 0.34, zoom: 1.58 },
      missile_silo: { azimuthDeg: 36, elev: 0.38, zoom: 1.56 },
      point_defense: { azimuthDeg: 38, elev: 0.36, zoom: 1.5 },
      uesc_command_core: { azimuthDeg: 34, elev: 0.34, zoom: 1.55 },
      uesc_power_relay: { azimuthDeg: 34, elev: 0.36, zoom: 1.55 },
      uesc_node_extractor: { azimuthDeg: 34, elev: 0.38, zoom: 1.55 },
      // Architecture
      foundation: { azimuthDeg: 38, elev: 0.68, zoom: 1.5 },
      ramp: { azimuthDeg: 52, elev: 0.48, zoom: 1.54 },
      glass_foundation: { azimuthDeg: 38, elev: 0.58, zoom: 1.5 },
      wall: { azimuthDeg: 28, elev: 0.3, zoom: 1.64 },
      window_wall: { azimuthDeg: 28, elev: 0.3, zoom: 1.64 },
      ramp_wall: { azimuthDeg: 24, elev: 0.28, zoom: 1.56 },
      blast_door: { azimuthDeg: 28, elev: 0.26, zoom: 1.64 },
      armored_fence: { azimuthDeg: 28, elev: 0.26, zoom: 1.64 },
    };

    const preset = THUMB_PRESETS[type] ?? { azimuthDeg: 32, elev: 0.54, zoom: 1.58 };
    const azRad = (preset.azimuthDeg * Math.PI) / 180;

    const width = 320;
    const height = 200;
    const rt = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    const thumbScene = new THREE.Scene();
    thumbScene.background = new THREE.Color('#10151c');

    const { group } = this.createBuildingMesh(type);
    thumbScene.add(group);

    // Auto-frame the bounding box (with optional ceiling clamp so sky-beams don't blow out framing)
    const box = new THREE.Box3().setFromObject(group);
    if (preset.maxBoxY !== undefined && box.max.y > preset.maxBoxY) {
      box.max.y = preset.maxBoxY;
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1.2);

    // Camera-relative 3-point Marathon studio lighting + shared IBL so dark carbon & metallic parts shine clearly
    thumbScene.environment = this.scene.environment;
    thumbScene.environmentIntensity = 0.85;
    thumbScene.add(new THREE.HemisphereLight('#eef5fc', '#4a5a6c', 1.35));
    const lightDist = Math.max(8, maxDim * 2.2);
    const keyAz = azRad + 0.55;
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.75);
    keyLight.position.set(
      center.x + Math.sin(keyAz) * lightDist,
      center.y + lightDist * 1.15,
      center.z + Math.cos(keyAz) * lightDist
    );
    thumbScene.add(keyLight);

    const fillAz = azRad - 0.9;
    const fillLight = new THREE.DirectionalLight('#c4dcf4', 0.55);
    fillLight.position.set(
      center.x + Math.sin(fillAz) * lightDist,
      center.y + lightDist * 0.55,
      center.z + Math.cos(fillAz) * lightDist
    );
    thumbScene.add(fillLight);

    const rimAz = azRad - 2.6;
    const rimLight = new THREE.DirectionalLight(MARATHON_PALETTE.bioTeal, 0.85);
    rimLight.position.set(
      center.x + Math.sin(rimAz) * lightDist,
      center.y + lightDist * 0.6,
      center.z + Math.cos(rimAz) * lightDist
    );
    thumbScene.add(rimLight);

    const padSize = Math.max(3.2, maxDim * 1.45);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(padSize, padSize),
      new THREE.MeshStandardMaterial({ color: '#1a212b', roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(center.x, -0.01, center.z);
    thumbScene.add(floor);

    const grid = new THREE.GridHelper(padSize, Math.max(4, Math.round(padSize)), 0x15d4b6, 0x2a3442);
    grid.position.set(center.x, 0.0, center.z);
    thumbScene.add(grid);

    const dist = maxDim * preset.zoom;
    const thumbCam = new THREE.PerspectiveCamera(34, width / height, 0.1, 400);
    thumbCam.position.set(
      center.x + Math.sin(azRad) * dist * 1.12,
      center.y + dist * preset.elev,
      center.z + Math.cos(azRad) * dist * 1.12
    );
    thumbCam.lookAt(center.x, center.y * (preset.lookY ?? 0.94), center.z);

    const prevTarget = this.renderer.getRenderTarget();
    const prevToneMapping = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(rt);
    this.renderer.clear();
    this.renderer.render(thumbScene, thumbCam);

    const pixels = new Uint8Array(width * height * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, width, height, pixels);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.toneMapping = prevToneMapping;
    rt.dispose();

    // Linear -> sRGB LUT + vertical flip into PNG data URL
    const srgbLut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      const lin = i / 255;
      const enc = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
      srgbLut[i] = Math.min(255, Math.max(0, Math.round(enc * 255)));
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d')!;
    const imgData = ctx.createImageData(width, height);
    const dst = imgData.data;

    for (let y = 0; y < height; y++) {
      const srcRow = (height - 1 - y) * width * 4;
      const dstRow = y * width * 4;
      for (let x = 0; x < width * 4; x += 4) {
        dst[dstRow + x] = srgbLut[pixels[srcRow + x]];
        dst[dstRow + x + 1] = srgbLut[pixels[srcRow + x + 1]];
        dst[dstRow + x + 2] = srgbLut[pixels[srcRow + x + 2]];
        dst[dstRow + x + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const url = outCanvas.toDataURL('image/png');
    this.thumbnailCache.set(type, url);
    return url;
  }

  /**
   * Renders a high-resolution 4-view Marathon studio turnaround (Hero 3/4, Front, Side, Rear)
   * for visual comparison against concept art turnaround sheets (`?modelInspect=<buildingType>`).
   */
  public renderBuildingTurnaround(
    type: BuildingType,
    heroAzimuthDeg = -42
  ): Array<{ label: string; url: string }> {
    const frontIsNegZ = Math.abs(heroAzimuthDeg) > 90;
    const views = frontIsNegZ
      ? [
          { label: 'HERO 3/4', azDeg: heroAzimuthDeg, elev: 0.34, zoom: 1.48 },
          { label: 'FRONT', azDeg: 180, elev: 0.16, zoom: 1.54 },
          { label: 'SIDE', azDeg: 90, elev: 0.16, zoom: 1.54 },
          { label: 'REAR', azDeg: 0, elev: 0.18, zoom: 1.54 },
        ]
      : [
          { label: 'HERO 3/4', azDeg: heroAzimuthDeg, elev: 0.36, zoom: 1.44 },
          { label: 'FRONT', azDeg: 0, elev: 0.16, zoom: 1.48 },
          { label: 'SIDE', azDeg: -90, elev: 0.16, zoom: 1.48 },
          { label: 'REAR', azDeg: 180, elev: 0.18, zoom: 1.48 },
        ];
    const width = 640;
    const height = 420;
    const rt = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const studioScene = new THREE.Scene();
    studioScene.background = new THREE.Color('#131820');
    const { group } = this.createBuildingMesh(type);
    studioScene.add(group);

    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1.2);

    studioScene.environment = this.scene.environment;
    studioScene.environmentIntensity = 0.9;
    studioScene.add(new THREE.HemisphereLight('#eef5fc', '#3a4858', 1.35));
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.85);
    const fillLight = new THREE.DirectionalLight('#c4dcf4', 0.65);
    const rimLight = new THREE.DirectionalLight(MARATHON_PALETTE.bioTeal, 0.75);
    studioScene.add(keyLight, fillLight, rimLight);

    const padSize = Math.max(4.5, maxDim * 1.65);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(padSize, padSize),
      new THREE.MeshStandardMaterial({ color: '#181f29', roughness: 0.92 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(center.x, -0.01, center.z);
    studioScene.add(floor);
    const grid = new THREE.GridHelper(padSize, Math.max(4, Math.round(padSize)), 0x263240, 0x1d2633);
    grid.position.set(center.x, 0.0, center.z);
    studioScene.add(grid);

    const cam = new THREE.PerspectiveCamera(34, width / height, 0.1, 400);
    const srgbLut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      const lin = i / 255;
      const enc = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
      srgbLut[i] = Math.min(255, Math.max(0, Math.round(enc * 255)));
    }

    const prevTarget = this.renderer.getRenderTarget();
    const prevToneMapping = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;

    const results: Array<{ label: string; url: string }> = [];
    for (const v of views) {
      const azRad = (v.azDeg * Math.PI) / 180;
      const lightDist = Math.max(10, maxDim * 2.4);
      keyLight.position.set(center.x + Math.sin(azRad + 0.6) * lightDist, center.y + lightDist * 1.15, center.z + Math.cos(azRad + 0.6) * lightDist);
      fillLight.position.set(center.x + Math.sin(azRad - 0.9) * lightDist, center.y + lightDist * 0.55, center.z + Math.cos(azRad - 0.9) * lightDist);
      rimLight.position.set(center.x + Math.sin(azRad - 2.6) * lightDist, center.y + lightDist * 0.65, center.z + Math.cos(azRad - 2.6) * lightDist);

      const baseDist = maxDim * v.zoom;
      const tallFitDist = (size.y * 0.62) / Math.tan((17 * Math.PI) / 180);
      const dist = Math.max(baseDist, tallFitDist);
      const isTall = size.y > Math.max(size.x, size.z) * 1.15;
      const elevScale = isTall ? v.elev * 0.52 : v.elev;
      cam.position.set(
        center.x + Math.sin(azRad) * dist * 1.12,
        center.y + dist * elevScale,
        center.z + Math.cos(azRad) * dist * 1.12
      );
      cam.lookAt(center.x, center.y * (isTall ? 1.0 : 0.96), center.z);

      this.renderer.setRenderTarget(rt);
      this.renderer.clear();
      this.renderer.render(studioScene, cam);

      const pixels = new Uint8Array(width * height * 4);
      this.renderer.readRenderTargetPixels(rt, 0, 0, width, height, pixels);
      const outCanvas = document.createElement('canvas');
      outCanvas.width = width;
      outCanvas.height = height;
      const ctx = outCanvas.getContext('2d')!;
      const imgData = ctx.createImageData(width, height);
      const dst = imgData.data;
      for (let y = 0; y < height; y++) {
        const srcRow = (height - 1 - y) * width * 4;
        const dstRow = y * width * 4;
        for (let x = 0; x < width * 4; x += 4) {
          dst[dstRow + x] = srgbLut[pixels[srcRow + x]];
          dst[dstRow + x + 1] = srgbLut[pixels[srcRow + x + 1]];
          dst[dstRow + x + 2] = srgbLut[pixels[srcRow + x + 2]];
          dst[dstRow + x + 3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      results.push({ label: v.label, url: outCanvas.toDataURL('image/png') });
    }

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.toneMapping = prevToneMapping;
    rt.dispose();
    return results;
  }

  /** Raycasts against live visible AI enemies for crisp Spike Carbine / Arc Stun Baton / Chisel targeting. */
  public raycastEnemy(
    raycaster: THREE.Raycaster,
    maxDistance: number
  ): { enemyId: string; distance: number; hitPoint: THREE.Vector3 } | null {
    const prevFar = raycaster.far;
    raycaster.far = maxDistance;
    const targets: THREE.Object3D[] = [];
    for (const entry of this.enemyMeshes.values()) {
      if (entry.group.visible) targets.push(entry.group);
    }
    const hits = raycaster.intersectObjects(targets, true);
    raycaster.far = prevFar;
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      let hitImpaledSpike = false;
      while (cur) {
        if (cur.userData?.isImpaledSpike) {
          hitImpaledSpike = true;
          break;
        }
        if (cur.userData?.enemyId) {
          return {
            enemyId: cur.userData.enemyId as string,
            distance: hit.distance,
            hitPoint: hit.point.clone(),
          };
        }
        cur = cur.parent;
      }
      if (hitImpaledSpike) continue;
    }
    return null;
  }

  /** Spawns a crisp fading 3D weapon tracer / crimson enemy plasma bolt between two world points. */
  public spawnWeaponTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: string, thickness = 0.045): void {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.05) return;
    const geo = new THREE.CylinderGeometry(thickness, thickness, len, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(start).addScaledVector(dir, 0.5);
    beam.lookAt(end);
    this.scene.add(beam);
    this.combatVfx.push({ mesh: beam, age: 0, maxAge: 0.16, fadeMat: mat });
  }

  /** Spawns metallic/electric impact sparks when hitting or destroying an AI bot. */
  public spawnImpactSparks(pos: THREE.Vector3, colorHex: string, count = 8): void {
    const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const spark = new THREE.Mesh(geo, mat);
      spark.position.copy(pos);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const spd = 2.5 + Math.random() * 4.5;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.5, Math.sin(ang) * spd);
      this.scene.add(spark);
      this.combatVfx.push({ mesh: spark, vel, age: 0, maxAge: 0.34, fadeMat: mat });
    }
  }

  /**
   * Spawns a jagged crackling neon violet-cyan electrical arc discharge from the Arc Stun Baton
   * directly into a hit enemy, plus an expanding electric stun shockwave ring at the impact point.
   */
  public spawnElectricArc(start: THREE.Vector3, end: THREE.Vector3): void {
    const delta = new THREE.Vector3().subVectors(end, start);
    const len = delta.length();
    if (len < 0.05) return;

    const dir = delta.clone().divideScalar(len);
    const refUp = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, refUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();

    const buildBolt = (colorHex: string, thickness: number, jitterAmp: number, maxAge: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const boltGroup = new THREE.Group();
      const segs = 7;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const p = new THREE.Vector3().lerpVectors(start, end, t);
        if (i > 0 && i < segs) {
          const env = Math.sin(t * Math.PI);
          p.addScaledVector(right, (Math.random() - 0.5) * jitterAmp * env);
          p.addScaledVector(up, (Math.random() - 0.5) * jitterAmp * env);
        }
        pts.push(p);
      }
      for (let i = 0; i < segs; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segDelta = new THREE.Vector3().subVectors(b, a);
        const segLen = segDelta.length();
        if (segLen < 0.005) continue;
        const segGeo = new THREE.CylinderGeometry(thickness, thickness, segLen, 5);
        segGeo.rotateX(Math.PI / 2);
        const segMesh = new THREE.Mesh(segGeo, mat);
        segMesh.position.copy(a).addScaledVector(segDelta, 0.5);
        segMesh.lookAt(b);
        boltGroup.add(segMesh);
      }
      this.scene.add(boltGroup);
      this.combatVfx.push({ mesh: boltGroup, age: 0, maxAge, fadeMat: mat });
    };

    buildBolt('#e879f9', 0.032, 0.36, 0.24);
    buildBolt('#67e8f9', 0.018, 0.28, 0.2);

    // Expanding electric shockwave ring bursting at the enemy strike point
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#a5f3fc',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.32, 20), ringMat);
    shockRing.position.copy(end);
    shockRing.lookAt(this.camera.position);
    this.scene.add(shockRing);
    this.combatVfx.push({ mesh: shockRing, expandRate: 5.5, age: 0, maxAge: 0.26, fadeMat: ringMat });
  }

  /**
   * Spawns downward glowing thruster exhaust sparks & flame puffs beneath the Runner's boots
   * whenever the back-mounted Thruster Pack (Jetpack) is firing!
   */
  public spawnJetpackExhaust(feetPos: THREE.Vector3, colorHex: string, burst = false): void {
    const count = burst ? 7 : 2;
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.16, 0.11);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? '#fff7d6' : colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(sparkGeo, mat);
      const spread = burst ? 0.36 : 0.22;
      puff.position.set(
        feetPos.x + (Math.random() - 0.5) * spread,
        feetPos.y + 0.18 + Math.random() * 0.12,
        feetPos.z + (Math.random() - 0.5) * spread
      );
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * (burst ? 3.2 : 1.4),
        -(3.4 + Math.random() * (burst ? 4.2 : 2.6)),
        (Math.random() - 0.5) * (burst ? 3.2 : 1.4)
      );
      this.scene.add(puff);
      this.combatVfx.push({
        mesh: puff,
        vel,
        expandRate: 1.8,
        age: 0,
        maxAge: burst ? 0.3 : 0.22,
        fadeMat: mat,
      });
    }
  }

  /**
   * Launches a real 3D metal Kinetic Spike (`ammo_kin_spike`) projectile from the Rail-Spike Launcher muzzle.
   * Flies visibly at high velocity with a thin air-slipstream streak, then physically impales into terrain,
   * structures, trees/rocks, or directly into a moving enemy's 3D body mesh (moving & rotating with them!).
   */
  public spawnKineticSpikeProjectile(opts: {
    start: THREE.Vector3;
    end: THREE.Vector3;
    hasImpactSurface: boolean;
    stickEnemyId?: string;
  }): void {
    const start = opts.start.clone();
    const end = opts.end.clone();
    const delta = new THREE.Vector3().subVectors(end, start);
    const dist = delta.length();
    if (dist < 0.05) return;
    const dir = delta.clone().divideScalar(dist);

    // Thin brief metallic-amber supersonic air slipstream so the shot reads crisply at long range
    this.spawnWeaponTracer(start, end, '#f8d08a', 0.015);

    const mesh = createKineticSpikeProjectile();
    mesh.position.copy(start);
    mesh.lookAt(end);
    this.scene.add(mesh);

    let enemyLocalHitOffset: THREE.Vector3 | undefined;
    if (opts.stickEnemyId) {
      const entry = this.enemyMeshes.get(opts.stickEnemyId);
      if (entry) {
        enemyLocalHitOffset = end.clone().sub(entry.group.position);
      }
    }

    const flightDuration = THREE.MathUtils.clamp(dist / 68, 0.035, 0.58);
    const arcHeight = Math.min(0.45, dist * dist * 0.00055);
    const shudderAxis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 0).normalize();
    if (shudderAxis.lengthSq() < 0.1) shudderAxis.set(1, 0, 0);

    this.activeSpikes.push({
      mesh,
      state: 'flying',
      start,
      end,
      dir,
      flightAge: 0,
      flightDuration,
      arcHeight,
      hasImpactSurface: opts.hasImpactSurface,
      stickEnemyId: opts.stickEnemyId,
      enemyLocalHitOffset,
      stuckAge: 0,
      maxStuckAge: 16,
      shudderAxis,
    });

    // Cap total stuck spikes cleanly so rapid firing never bloats the scene
    const stuckList = this.activeSpikes.filter((s) => s.state === 'stuck');
    if (stuckList.length > 48) {
      const oldest = stuckList[0];
      oldest.stuckAge = Math.max(oldest.stuckAge, oldest.maxStuckAge - 1.1);
    }
  }

  private updateKineticSpikes(dt: number): void {
    const tmpNext = new THREE.Vector3();
    const tmpTarget = new THREE.Vector3();
    const tmpShudderQuat = new THREE.Quaternion();

    for (let i = this.activeSpikes.length - 1; i >= 0; i--) {
      const s = this.activeSpikes[i];

      if (s.state === 'flying') {
        s.flightAge += dt;
        const u = Math.min(1, s.flightAge / s.flightDuration);

        // Track live enemy movement during flight so the spike impales right into the moving body
        const enemyEntry = s.stickEnemyId ? this.enemyMeshes.get(s.stickEnemyId) : undefined;
        if (enemyEntry && s.enemyLocalHitOffset) {
          tmpTarget.copy(enemyEntry.group.position).add(s.enemyLocalHitOffset);
        } else {
          tmpTarget.copy(s.end);
        }

        const pos = s.mesh.position.lerpVectors(s.start, tmpTarget, u);
        pos.y += Math.sin(u * Math.PI) * s.arcHeight;

        const uNext = Math.min(1.02, u + 0.05);
        tmpNext.lerpVectors(s.start, tmpTarget, uNext);
        tmpNext.y += Math.sin(Math.min(1, uNext) * Math.PI) * s.arcHeight;
        s.mesh.lookAt(tmpNext);

        if (u >= 1) {
          if (!s.hasImpactSurface) {
            this.scene.remove(s.mesh);
            this.activeSpikes.splice(i, 1);
            continue;
          }

          // Recompute exact impact direction and drive the razor steel tip ~40% into the surface/body
          s.dir.copy(tmpTarget).sub(s.start).normalize();
          const embedPos = tmpTarget.clone().addScaledVector(s.dir, -0.14);
          s.mesh.position.copy(embedPos);
          s.mesh.lookAt(tmpTarget.clone().add(s.dir));

          // Metallic impact spark burst right on impalement
          this.spawnImpactSparks(tmpTarget, s.stickEnemyId ? '#facc15' : '#fb923c', s.stickEnemyId ? 8 : 5);

          // If it hit a living enemy, reparent into their animated bodyPivot so the spike sticks & moves with them!
          if (enemyEntry) {
            enemyEntry.group.updateMatrixWorld(true);
            enemyEntry.bodyPivot.attach(s.mesh);
          }

          s.baseQuat = s.mesh.quaternion.clone();
          s.state = 'stuck';
          s.stuckAge = 0;
        }
      } else {
        // Stuck in terrain, building, structure, tree, or enemy torso
        s.stuckAge += dt;

        // If impaled in an enemy that has since been destroyed/despawned, clean up record
        if (s.stickEnemyId && !this.enemyMeshes.has(s.stickEnemyId)) {
          if (s.mesh.parent) s.mesh.parent.remove(s.mesh);
          this.activeSpikes.splice(i, 1);
          continue;
        }

        // Brief damped metallic elastic shudder right after slamming into concrete/armor
        if (s.stuckAge < 0.28 && s.baseQuat && s.shudderAxis) {
          const wobble = Math.sin(s.stuckAge * 58) * Math.exp(-s.stuckAge * 14) * 0.07;
          tmpShudderQuat.setFromAxisAngle(s.shudderAxis, wobble);
          s.mesh.quaternion.copy(s.baseQuat).multiply(tmpShudderQuat);
        } else if (s.baseQuat) {
          s.mesh.quaternion.copy(s.baseQuat);
        }

        // Smooth shrink-out during the final 1.2s of its lifetime
        const remaining = s.maxStuckAge - s.stuckAge;
        if (remaining < 1.2) {
          const sc = Math.max(0.01, remaining / 1.2);
          s.mesh.scale.setScalar(sc);
        }

        if (s.stuckAge >= s.maxStuckAge) {
          if (s.mesh.parent) s.mesh.parent.remove(s.mesh);
          this.activeSpikes.splice(i, 1);
        }
      }
    }
  }

  /**
   * Launches an expanding 3D terrain-hugging circular Telemetry Scan Pulse originating from the
   * player's Telemetry Scanner. Reveals each resource deposit (invoking `onRevealTarget` + spawning
   * a glowing 3D deposit ping beacon) ONLY at the exact moment the expanding wavefront reaches it!
   */
  public spawnTerrainScanWave(opts: ScanWaveLaunchOptions): void {
    // Clear any prior active scan wave & stale deposit beacons
    if (this.activeScanWave) {
      this.scene.remove(this.activeScanWave.group);
      this.activeScanWave.groundGeo.dispose();
      this.activeScanWave.wallGeo.dispose();
      this.activeScanWave.echoGeo.dispose();
      this.activeScanWave.groundMat.dispose();
      this.activeScanWave.wallMat.dispose();
      this.activeScanWave.echoMat.dispose();
      this.activeScanWave = null;
    }
    for (const b of this.activeScanBeacons) {
      this.scene.remove(b.group);
    }
    this.activeScanBeacons = [];

    const segments = 96;
    const makeRibbonGeo = (
      outerR: number,
      outerG: number,
      outerB: number,
      innerR: number,
      innerG: number,
      innerB: number
    ): THREE.BufferGeometry => {
      const vertCount = (segments + 1) * 2;
      const positions = new Float32Array(vertCount * 3);
      const colors = new Float32Array(vertCount * 3);
      const indices: number[] = [];
      for (let i = 0; i <= segments; i++) {
        const vi = i * 2;
        colors[vi * 3 + 0] = innerR;
        colors[vi * 3 + 1] = innerG;
        colors[vi * 3 + 2] = innerB;
        colors[(vi + 1) * 3 + 0] = outerR;
        colors[(vi + 1) * 3 + 1] = outerG;
        colors[(vi + 1) * 3 + 2] = outerB;
        if (i < segments) {
          indices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(indices);
      return geo;
    };

    const groundGeo = makeRibbonGeo(0.75, 1.0, 1.0, 0.0, 0.0, 0.0);
    const wallGeo = makeRibbonGeo(0.0, 0.0, 0.0, 0.42, 0.96, 1.0);
    const echoGeo = makeRibbonGeo(0.22, 0.98, 0.85, 0.0, 0.0, 0.0);

    const groundMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wallMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const echoMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const group = new THREE.Group();
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    const echoMesh = new THREE.Mesh(echoGeo, echoMat);
    groundMesh.frustumCulled = false;
    wallMesh.frustumCulled = false;
    echoMesh.frustumCulled = false;
    group.add(groundMesh, wallMesh, echoMesh);
    this.scene.add(group);

    // Sort targets ascending by distance so the wavefront reveals them strictly in outward order
    const pendingTargets = [...opts.targets].sort((a, b) => a.dist - b.dist);

    this.activeScanWave = {
      origin: opts.origin.clone(),
      age: 0,
      radius: 0.35,
      maxRadius: opts.maxRadius,
      segments,
      group,
      groundGeo,
      wallGeo,
      echoGeo,
      groundMat,
      wallMat,
      echoMat,
      pendingTargets,
      revealedCount: 0,
      totalCount: pendingTargets.length,
      onRevealTarget: opts.onRevealTarget,
      onProgress: opts.onProgress,
      onComplete: opts.onComplete,
    };
  }

  private spawnResourcePingBeacon(target: ScanWaveTarget): void {
    const ty = getTerrainHeight(target.wx, target.wz);
    const group = new THREE.Group();
    group.position.set(target.wx, ty, target.wz);

    // Tall translucent holographic light pillar marking the revealed deposit
    const beamMat = new THREE.MeshBasicMaterial({
      color: target.color,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.55, 26, 12, 1, true), beamMat);
    beam.position.y = 13;
    group.add(beam);

    // Floating rotating holographic diamond marker
    const diamondMat = new THREE.MeshBasicMaterial({
      color: target.color,
      transparent: true,
      opacity: 0.92,
      wireframe: false,
    });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), diamondMat);
    diamond.position.y = 4.2;
    group.add(diamond);

    // Crisp expanding ground lock-on shock ring when the scan wave first strikes the deposit
    const shockMat = new THREE.MeshBasicMaterial({
      color: target.color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shockRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.085, 8, 28), shockMat);
    shockRing.rotation.x = Math.PI / 2;
    shockRing.position.y = 0.28;
    group.add(shockRing);

    this.scene.add(group);
    this.activeScanBeacons.push({
      group,
      diamond,
      shockRing,
      beamMat,
      diamondMat,
      shockMat,
      age: 0,
      maxAge: target.durationSec,
    });
  }

  private updateScanWaveAndBeacons(dt: number): void {
    // 1. Advance expanding circular telemetry scan wave
    if (this.activeScanWave) {
      const w = this.activeScanWave;
      w.age += dt;
      // Dramatic 20 m/s initial sweep right out of the scanner across the factory yard, smoothly accelerating to 360m
      w.radius = 0.35 + w.age * 20 + w.age * w.age * 6.2;

      const cx = w.origin.x;
      const cz = w.origin.z;
      const originY = w.origin.y;
      const segs = w.segments;

      // Blend from handheld scanner elevation down onto terrain height over the first 3.5m of radius
      const terrainBlend = Math.min(1, w.radius / 3.5);
      const trailWidth = Math.min(10.5, 1.8 + w.radius * 0.11);
      const wallHeight = Math.min(9.5, 2.2 + w.radius * 0.055);
      const rInner = Math.max(0.15, w.radius - trailWidth);
      const rEcho = Math.max(0.15, w.radius - Math.min(8.5, 1.8 + w.radius * 0.08));
      const rEchoInner = Math.max(0.1, rEcho - Math.min(4.2, 0.8 + w.radius * 0.045));

      const gPos = w.groundGeo.attributes.position as THREE.BufferAttribute;
      const wPos = w.wallGeo.attributes.position as THREE.BufferAttribute;
      const ePos = w.echoGeo.attributes.position as THREE.BufferAttribute;

      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);

        const ox = cx + cosA * w.radius;
        const oz = cz + sinA * w.radius;
        const oTerrY = getTerrainHeight(ox, oz) + 0.18;
        const oy = THREE.MathUtils.lerp(originY, oTerrY, terrainBlend);

        const ix = cx + cosA * rInner;
        const iz = cz + sinA * rInner;
        const iTerrY = getTerrainHeight(ix, iz) + 0.18;
        const iy = THREE.MathUtils.lerp(originY, iTerrY, Math.min(1, rInner / 4.2));

        const vi = i * 2;
        // Ground ribbon: inner trailing -> outer leading
        gPos.setXYZ(vi, ix, iy, iz);
        gPos.setXYZ(vi + 1, ox, oy, oz);

        // Vertical holographic scan curtain rising along the leading circle
        wPos.setXYZ(vi, ox, oy, oz);
        wPos.setXYZ(vi + 1, ox, oy + wallHeight, oz);

        // Secondary trailing Bio-Teal echo ring
        const ex = cx + cosA * rEcho;
        const ez = cz + sinA * rEcho;
        const ey = THREE.MathUtils.lerp(originY, getTerrainHeight(ex, ez) + 0.22, Math.min(1, rEcho / 4.2));
        const eix = cx + cosA * rEchoInner;
        const eiz = cz + sinA * rEchoInner;
        const eiy = THREE.MathUtils.lerp(originY, getTerrainHeight(eix, eiz) + 0.22, Math.min(1, rEchoInner / 4.2));
        ePos.setXYZ(vi, eix, eiy, eiz);
        ePos.setXYZ(vi + 1, ex, ey, ez);
      }
      gPos.needsUpdate = true;
      wPos.needsUpdate = true;
      ePos.needsUpdate = true;

      // Smoothly fade wave opacity over the final 25% of its sweep
      const progress = Math.min(1, w.radius / w.maxRadius);
      const fade = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
      w.groundMat.opacity = 0.94 * fade;
      w.wallMat.opacity = 0.74 * fade;
      w.echoMat.opacity = 0.66 * fade * (w.radius > 2.2 ? 1 : w.radius / 2.2);

      // Reveal ONLY deposits that the expanding circular pulse has actually reached!
      while (w.pendingTargets.length > 0 && w.radius >= w.pendingTargets[0].dist) {
        const revealed = w.pendingTargets.shift()!;
        w.revealedCount += 1;
        this.spawnResourcePingBeacon(revealed);
        w.onRevealTarget(revealed);
      }

      if (w.onProgress) {
        w.onProgress(w.radius, w.revealedCount, w.totalCount);
      }

      if (w.radius >= w.maxRadius) {
        // Ensure any remaining border-radius targets at maxRadius are revealed cleanly
        while (w.pendingTargets.length > 0) {
          const revealed = w.pendingTargets.shift()!;
          w.revealedCount += 1;
          this.spawnResourcePingBeacon(revealed);
          w.onRevealTarget(revealed);
        }
        const totalFound = w.revealedCount;
        const doneCb = w.onComplete;
        this.scene.remove(w.group);
        w.groundGeo.dispose();
        w.wallGeo.dispose();
        w.echoGeo.dispose();
        w.groundMat.dispose();
        w.wallMat.dispose();
        w.echoMat.dispose();
        this.activeScanWave = null;
        if (doneCb) doneCb(totalFound);
      }
    }

    // 2. Animate revealed 3D deposit ping beacons
    for (let i = this.activeScanBeacons.length - 1; i >= 0; i--) {
      const b = this.activeScanBeacons[i];
      b.age += dt;
      const rem = b.maxAge - b.age;
      if (rem <= 0) {
        this.scene.remove(b.group);
        this.activeScanBeacons.splice(i, 1);
        continue;
      }

      const fadeOut = rem < 4 ? Math.max(0, rem / 4) : 1;
      const popIn = Math.min(1, b.age / 0.35);
      b.diamond.rotation.y += dt * 2.2;
      b.diamond.position.y = 4.2 + Math.sin(b.age * 3.0) * 0.45;
      b.diamond.scale.setScalar(0.35 + popIn * 0.65);
      b.diamondMat.opacity = 0.92 * fadeOut;
      b.beamMat.opacity = (0.3 + Math.sin(b.age * 4.5) * 0.06) * popIn * fadeOut;

      // Initial lock-on shock ring expands outward when deposit is first hit by the scan pulse
      if (b.age < 1.1) {
        const u = b.age / 1.1;
        b.shockRing.visible = true;
        b.shockRing.scale.setScalar(0.7 + u * 6.2);
        b.shockMat.opacity = (1 - u) * 0.92;
      } else {
        b.shockRing.visible = false;
      }
    }
  }

  private updateCombatVfx(dt: number): void {
    this.updateKineticSpikes(dt);
    this.updateScanWaveAndBeacons(dt);
    for (let i = this.combatVfx.length - 1; i >= 0; i--) {
      const v = this.combatVfx[i];
      v.age += dt;
      if (v.vel) {
        v.vel.y -= 12 * dt;
        v.mesh.position.addScaledVector(v.vel, dt);
        v.mesh.rotation.x += dt * 8;
        v.mesh.rotation.y += dt * 6;
      }
      if (v.expandRate) {
        const s = 1 + v.age * v.expandRate;
        v.mesh.scale.setScalar(s);
      }
      if (v.fadeMat && 'opacity' in v.fadeMat) {
        (v.fadeMat as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - v.age / v.maxAge);
      }
      if (v.age >= v.maxAge) {
        this.scene.remove(v.mesh);
        this.combatVfx.splice(i, 1);
      }
    }
  }

  private syncEnemies(state: WorldState, timeSec: number, dt: number, frustum: THREE.Frustum): void {
    const activeIds = new Set<string>();
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const posFollow = 1 - Math.exp(-14 * safeDt);
    const yawFollow = 1 - Math.exp(-11 * safeDt);
    const speedFollow = 1 - Math.exp(-9 * safeDt);
    const blendFollow = 1 - Math.exp(-10 * safeDt);
    const aimFollow = 1 - Math.exp(-9 * safeDt);

    for (const [id, e] of Object.entries(state.enemies)) {
      const dist = Math.hypot(e.x - this.camera.position.x, e.z - this.camera.position.z);
      if (dist > 125) continue;
      activeIds.add(id);

      const teamId = getUnitTeam(e);
      let entry = this.enemyMeshes.get(id);
      if (entry && (entry.teamId !== teamId || entry.kind !== e.kind)) {
        this.scene.remove(entry.group);
        this.enemyMeshes.delete(id);
        entry = undefined;
      }
      if (!entry) {
        entry =
          e.kind === 'spider_bot'
            ? this.createSpiderBotMesh(id, teamId)
            : this.createTrooperMesh(id, teamId, e.kind);
        entry.renderX = e.x;
        entry.renderY = e.y;
        entry.renderZ = e.z;
        entry.renderYaw = e.yaw;
        entry.lastRenderedShotTick = e.lastShotTick;
        this.scene.add(entry.group);
        this.enemyMeshes.set(id, entry);
      }

      // Smooth frame-rate-independent interpolation between 20Hz simulation snapshots (eliminates 20Hz stutter)
      const prevRenderX = entry.renderX;
      const prevRenderZ = entry.renderZ;
      const prevRenderYaw = entry.renderYaw;
      const snapDist = Math.hypot(e.x - entry.renderX, e.z - entry.renderZ);
      if (snapDist > 6) {
        entry.renderX = e.x;
        entry.renderY = e.y;
        entry.renderZ = e.z;
        entry.renderYaw = e.yaw;
      } else {
        entry.renderX += (e.x - entry.renderX) * posFollow;
        entry.renderY += (e.y - entry.renderY) * posFollow;
        entry.renderZ += (e.z - entry.renderZ) * posFollow;
        let yawDiff = e.yaw - entry.renderYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        entry.renderYaw += yawDiff * yawFollow;
      }

      entry.group.position.set(entry.renderX, entry.renderY, entry.renderZ);
      entry.group.rotation.y = entry.renderYaw;

      // Measure smooth visual ground travel & yaw turn to drive distance-locked articulated gaits
      const frameDisp = snapDist > 6 ? 0 : Math.hypot(entry.renderX - prevRenderX, entry.renderZ - prevRenderZ);
      let yawStep = entry.renderYaw - prevRenderYaw;
      while (yawStep > Math.PI) yawStep -= Math.PI * 2;
      while (yawStep < -Math.PI) yawStep += Math.PI * 2;
      const turnTravel = Math.abs(yawStep) * (e.kind === 'spider_bot' ? 0.42 : 0.24);
      const instantSpeed = (frameDisp + turnTravel) / safeDt;
      entry.smoothedSpeed += (instantSpeed - entry.smoothedSpeed) * speedFollow;
      const targetBlend = Math.min(1, Math.max(0, (entry.smoothedSpeed - 0.16) / 1.05));
      entry.moveBlend += (targetBlend - entry.moveBlend) * blendFollow;

      this.floraSphere.set(
        new THREE.Vector3(entry.renderX, entry.renderY + 1.1, entry.renderZ),
        e.kind === 'trooper' ? 2.2 : 1.5
      );
      entry.group.visible = frustum.intersectsSphere(this.floraSphere);
      if (!entry.group.visible) continue;

      const isStunned = (e.stunTimer ?? 0) > 0;
      const shockStep = Math.floor(timeSec * 24);
      const shockFlicker = Math.sin(timeSec * 46 + entry.phaseSeed) * 0.5 + 0.5;

      // 3-Stage Marathon Eye Sigil Color + Anamorphic Lens Flare (Player bots glow Bio-Teal/Acid-Lime!)
      const isFriendly = teamId === 'player';
      if (isStunned) {
        entry.eyeMat.color.set(shockStep % 2 === 0 ? '#67e8f9' : '#f0abfc');
        if (entry.flareMesh) entry.flareMesh.visible = false;
      } else if (isFriendly) {
        entry.eyeMat.color.set(e.alertState === 'combat' ? '#b8e617' : '#15d4b6');
        if (entry.flareMesh) {
          entry.flareMesh.visible = e.alertState === 'combat';
          if (entry.flareMesh.visible) {
            const pulse = 0.85 + Math.sin(timeSec * 14) * 0.12;
            entry.flareMesh.scale.set(pulse, 0.85, 1);
          }
        }
      } else if (e.alertState === 'combat') {
        entry.eyeMat.color.set('#ff1e4d');
        if (entry.flareMesh) {
          entry.flareMesh.visible = true;
          const pulse = 1.0 + Math.sin(timeSec * 16) * 0.16;
          entry.flareMesh.scale.set(pulse, 0.9 + Math.sin(timeSec * 22) * 0.15, 1);
        }
      } else if (e.alertState === 'suspicious') {
        const flickerYellow = Math.sin(timeSec * 24) > -0.2;
        entry.eyeMat.color.set(flickerYellow ? '#facc15' : '#ffffff');
        if (entry.flareMesh) entry.flareMesh.visible = false;
      } else {
        entry.eyeMat.color.set('#f8fafc');
        if (entry.flareMesh) entry.flareMesh.visible = false;
      }

      // Live crackling 3D electrical stun arcs & armor discharge shimmer while paralyzed
      entry.stunVfxGroup.visible = isStunned;
      if (isStunned) {
        entry.stunLight.intensity = 1.8 + shockFlicker * 2.4;
        entry.stunRing.rotation.z = timeSec * 7.5;
        entry.stunRing.rotation.x = Math.PI * 0.5 + Math.sin(timeSec * 18) * 0.35;
        const ringPulse = 0.92 + shockFlicker * 0.22;
        entry.stunRing.scale.setScalar(ringPulse);
        entry.stunArcs.forEach((arc, idx) => {
          const seed = shockStep * 13 + idx * 7 + Math.round(entry.phaseSeed * 10);
          arc.visible = (seed % 5) !== 0;
          arc.rotation.set(
            ((seed * 0.73) % 6.28),
            ((seed * 1.17) % 6.28),
            ((seed * 0.53) % 6.28)
          );
          arc.scale.setScalar(0.88 + ((seed % 7) / 7) * 0.34);
        });
      } else {
        entry.stunLight.intensity = 0;
      }

      // Brief bright white-crimson armor hit-flash OR electric violet-cyan stun surge on armor plates
      if (isStunned) {
        const shockColor = shockStep % 2 === 0 ? '#a855f7' : '#38bdf8';
        const shockIntensity = 0.45 + shockFlicker * 0.65;
        for (const m of entry.armorMats) {
          m.emissive.set(shockColor);
          m.emissiveIntensity = shockIntensity;
        }
      } else {
        const flashEmissive = e.hitFlash > 0 ? 0.85 : 0;
        for (const m of entry.armorMats) {
          m.emissive.set(e.hitFlash > 0 ? '#ff6b81' : '#000000');
          m.emissiveIntensity = flashEmissive;
        }
      }

      // Reset bodyPivot horizontal tremor cleanly before applying stride or stun convulsion
      entry.bodyPivot.position.x = 0;
      entry.bodyPivot.position.z = 0;

      if (e.kind !== 'spider_bot') {
        if (isStunned) {
          // Electrical stun convulsion: crouched rigid posture + rapid high-frequency electrocution twitch!
          const jx = Math.sin(timeSec * 62 + entry.phaseSeed) * 0.04;
          const jz = Math.cos(timeSec * 54 + entry.phaseSeed * 2) * 0.035;
          entry.bodyPivot.position.set(jx, -0.09 + Math.sin(timeSec * 48) * 0.02, jz);
          entry.bodyPivot.rotation.z = Math.sin(timeSec * 42) * 0.12;
          if (entry.upperBody) {
            entry.upperBody.rotation.x = 0.24 + Math.sin(timeSec * 36) * 0.08;
            entry.upperBody.rotation.y = Math.cos(timeSec * 31) * 0.14;
          }
          if (entry.leftArm) {
            entry.leftArm.rotation.x = -0.68 + Math.sin(timeSec * 44) * 0.24;
          }
          if (entry.weaponArm) {
            entry.weaponArm.rotation.x = 0.32 + Math.cos(timeSec * 40) * 0.22;
          }
          if (entry.leftLeg) {
            entry.leftLeg.hip.rotation.x = -0.18;
            entry.leftLeg.knee.rotation.x = 0.36;
          }
          if (entry.rightLeg) {
            entry.rightLeg.hip.rotation.x = 0.14;
            entry.rightLeg.knee.rotation.x = 0.32;
          }
        } else {
          // Distance-locked bipedal stride: 2.35m per full 2-step gait cycle (~1.0 Hz patrol, ~1.7 Hz combat jog)
          entry.stridePhase += ((frameDisp + turnTravel) / 2.35) * Math.PI * 2;
          const speedNorm = Math.min(1, entry.smoothedSpeed / 4.2);
          const blend = entry.moveBlend;
          const strideAmp = (0.36 + 0.14 * speedNorm) * blend;
          const combatStance = e.alertState === 'combat' ? 1 : 0;

          const animateHumanLeg = (leg: { hip: THREE.Group; knee: THREE.Group } | undefined, phase: number) => {
            if (!leg) return;
            // Hip: negative X swings thigh forward (+Z), positive X pushes backward (-Z)
            leg.hip.rotation.x = -Math.sin(phase) * strideAmp;
            // Knee: positive X bends shin naturally backward (-Z); peaks mid-swing, extends clean for heel-strike
            const swingBend = Math.pow(Math.max(0, Math.cos(phase + 0.18)), 1.55) * (0.76 + 0.18 * speedNorm);
            const stanceCushion = Math.pow(Math.max(0, Math.sin(phase - 0.55)), 2) * 0.14;
            leg.knee.rotation.x = (0.04 + swingBend + stanceCushion) * blend + combatStance * 0.07 * (1 - blend);
          };
          animateHumanLeg(entry.leftLeg, entry.stridePhase);
          animateHumanLeg(entry.rightLeg, entry.stridePhase + Math.PI);

          // Natural double-frequency vertical stride bob (highest at mid-stance, lowest at heel-strike) + gentle idle breath
          const walkBob = Math.cos(entry.stridePhase * 2 - 0.25) * (0.032 + 0.018 * speedNorm) * blend;
          const idleBreath = Math.sin(timeSec * 1.9 + entry.phaseSeed) * 0.012 * (1 - blend);
          entry.bodyPivot.position.y = walkBob + idleBreath - combatStance * 0.03 * (1 - blend);
          entry.bodyPivot.rotation.z = Math.sin(entry.stridePhase) * 0.028 * blend;

          // Upper torso counter-twist & athletic forward lean
          if (entry.upperBody) {
            const twistScale = combatStance ? 0.35 : 1.0;
            entry.upperBody.rotation.y = Math.sin(entry.stridePhase) * 0.085 * blend * twistScale;
            entry.upperBody.rotation.x = (0.035 + 0.075 * speedNorm) * blend + combatStance * 0.05;
          }

          // Left support arm: swings opposite left leg on patrol, braces toward rifle in combat
          if (entry.leftArm) {
            const patrolSwing = Math.sin(entry.stridePhase) * 0.36 * blend;
            const combatBrace = -0.34 + Math.sin(entry.stridePhase) * 0.07 * blend;
            entry.leftArm.rotation.x = patrolSwing * (1 - combatStance) + combatBrace * combatStance;
          }

          // Smoothly damped rifle aim + recoil
          if (entry.weaponArm) {
            const targetAim = e.alertState === 'combat' ? -0.35 : e.alertState === 'suspicious' ? -0.18 : 0.12;
            entry.aimAngle += (targetAim - entry.aimAngle) * aimFollow;
            const recoil = e.attackAnim > 0 ? -0.22 * (e.attackAnim / 0.28) : 0;
            const walkSway = Math.cos(entry.stridePhase) * 0.04 * blend;
            entry.weaponArm.rotation.x = entry.aimAngle + recoil + walkSway;
          }
        }

        // Spawn streaking crimson plasma bolt whenever Trooper fires a shot!
        if (
          e.lastShotTick > entry.lastRenderedShotTick &&
          e.lastShotTargetX !== undefined &&
          e.lastShotTargetY !== undefined &&
          e.lastShotTargetZ !== undefined
        ) {
          entry.lastRenderedShotTick = e.lastShotTick;
          const muzzlePos = new THREE.Vector3();
          if (entry.muzzleObj) {
            entry.muzzleObj.getWorldPosition(muzzlePos);
          } else {
            muzzlePos.set(entry.renderX, entry.renderY + 1.55, entry.renderZ);
          }
          const shotColor =
            e.kind === 'apex_mech'
              ? isFriendly
                ? '#38bdf8'
                : '#ff1e4d'
              : e.kind === 'siege_walker'
                ? '#f97316'
                : isFriendly
                  ? '#15d4b6'
                  : '#ff2255';
          const shotThick = e.kind === 'apex_mech' ? 0.11 : e.kind === 'siege_walker' ? 0.085 : 0.055;
          this.spawnWeaponTracer(
            muzzlePos,
            new THREE.Vector3(e.lastShotTargetX, e.lastShotTargetY, e.lastShotTargetZ),
            shotColor,
            shotThick
          );
        }
      } else {
        if (isStunned) {
          // Spider Bot short-circuit convulsion: chassis drops & shakes rapidly while mechanical legs spasm
          const jx = Math.sin(timeSec * 66 + entry.phaseSeed) * 0.045;
          const jz = Math.cos(timeSec * 58 + entry.phaseSeed * 1.7) * 0.04;
          entry.bodyPivot.position.set(jx, 0.32 + Math.sin(timeSec * 52) * 0.025, jz);
          entry.bodyPivot.rotation.z = Math.sin(timeSec * 46) * 0.16;
          entry.bodyPivot.rotation.x = 0.14 + Math.cos(timeSec * 42) * 0.12;
          if (entry.spiderLegs) {
            entry.spiderLegs.forEach((leg, idx) => {
              const spasm = Math.sin(timeSec * 54 + idx * 1.9);
              leg.hip.rotation.y = leg.baseYaw + spasm * 0.16;
              leg.hip.rotation.z = leg.side * (0.28 + spasm * 0.24);
              leg.knee.rotation.z = leg.side * (-0.22 + Math.cos(timeSec * 48 + idx) * 0.18);
            });
          }
        } else {
          // 6-Legged Arachne Spider Bot: independent staggered metachronal wave gait (each leg lifts, reaches, plants, pushes)
          entry.stridePhase += (frameDisp + turnTravel) / 1.95;
          const speedNorm = Math.min(1, entry.smoothedSpeed / 6.2);
          const blend = entry.moveBlend;
          const sweepAmp = (0.24 + 0.08 * speedNorm) * blend;
          const liftAmp = (0.28 + 0.08 * speedNorm) * blend;
          const SWING_FRAC = 0.36; // 36% lifted forward step, 64% grounded propulsion stance

          if (entry.spiderLegs) {
            for (const leg of entry.spiderLegs) {
              const u = (((entry.stridePhase + leg.phaseOffset) % 1) + 1) % 1;
              let forwardSweep: number;
              let lift: number;
              let kneeExtend: number;

              if (u < SWING_FRAC) {
                // Swing phase: pick foot cleanly off terrain, flex knee, reach forward, open knee for touchdown
                const s = u / SWING_FRAC;
                const eased = s * s * (3 - 2 * s);
                forwardSweep = -1 + 2 * eased;
                lift = Math.sin(s * Math.PI);
                kneeExtend = -0.24 * Math.sin(s * Math.PI) + 0.16 * Math.sin(s * Math.PI * 0.9) * s;
              } else {
                // Stance phase: foot stays planted low, sweeping steadily backward to drive chassis forward
                const st = (u - SWING_FRAC) / (1 - SWING_FRAC);
                forwardSweep = 1 - 2 * st;
                lift = -0.04 * Math.sin(st * Math.PI);
                kneeExtend = 0.06 - 0.14 * Math.sin(st * Math.PI);
              }

              // Preserve each leg's splayed baseYaw while sweeping forward/back & lifting hip/articulating knee
              leg.hip.rotation.y = leg.baseYaw - leg.side * forwardSweep * sweepAmp;
              leg.hip.rotation.z = leg.side * lift * liftAmp;
              leg.knee.rotation.z = leg.side * kneeExtend * blend;
            }
          }

          const lungeBoost = e.attackAnim > 0 ? Math.sin((e.attackAnim / 0.32) * Math.PI) * 0.24 : 0;
          const waveRad = entry.stridePhase * Math.PI * 2;
          const idleHover = Math.sin(timeSec * 2.1 + entry.phaseSeed) * 0.01 * (1 - blend);
          const walkSuspension = Math.sin(waveRad * 2) * 0.018 * blend;
          entry.bodyPivot.position.y = 0.42 + walkSuspension + idleHover + lungeBoost;
          entry.bodyPivot.rotation.z = Math.sin(waveRad) * 0.042 * blend;
          entry.bodyPivot.rotation.x =
            (e.attackAnim > 0 ? -0.28 : 0) + (0.04 * speedNorm + Math.cos(waveRad) * 0.025) * blend;
        }
      }

      // Floating compact HP bar (+ ⚡ STUNNED indicator) above damaged, stunned, alerted, or friendly units
      const showBar = isStunned || isFriendly || e.hp < e.maxHp || e.alertState !== 'neutral';
      entry.hpBarGroup.visible = showBar && dist < 52;
      if (entry.hpBarGroup.visible) {
        entry.hpBarGroup.lookAt(this.camera.position);
        const pct = Math.max(0.01, e.hp / e.maxHp);
        entry.hpFill.scale.x = pct;
        entry.hpFill.position.x = -(1 - pct) * 0.52;
        entry.hpFillMat.color.set(
          isStunned
            ? '#38bdf8'
            : isFriendly
              ? pct < 0.35
                ? '#f97316'
                : '#b8e617'
              : e.alertState === 'combat'
                ? '#ff2a55'
                : e.alertState === 'suspicious'
                  ? '#facc15'
                  : '#b8e617'
        );
        entry.stunBadge.visible = isStunned;
      }
    }

    // Remove neutralized or far-away enemy meshes (with destruction spark burst when killed nearby!)
    for (const [id, entry] of this.enemyMeshes) {
      if (!activeIds.has(id)) {
        if (!state.enemies[id]) {
          this.spawnImpactSparks(
            entry.group.position.clone().add(new THREE.Vector3(0, entry.kind === 'trooper' ? 1.2 : 0.45, 0)),
            entry.kind === 'trooper' ? '#ff3366' : '#38bdf8',
            14
          );
        }
        this.scene.remove(entry.group);
        this.enemyMeshes.delete(id);
      }
    }
  }

  private syncSalvageCrates(state: WorldState, timeSec: number): void {
    const crates = state.salvageCrates ?? [];
    const activeIds = new Set<string>();

    for (const c of crates) {
      const dist = Math.hypot(c.x - this.camera.position.x, c.z - this.camera.position.z);
      if (dist > 140) continue;
      activeIds.add(c.id);

      let entry = this.salvageCrateMeshes.get(c.id);
      if (!entry) {
        const group = new THREE.Group();
        group.userData.salvageCrateId = c.id;

        const panelTex = createMarathonPanelTexture({
          bg: MARATHON_PALETTE.carbon,
          fg: MARATHON_PALETTE.chalkWhite,
          accent: '#f97316',
          code: 'SLV',
          subcode: '50% REFUND',
          stripes: true,
        });
        const bodyMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.42, metalness: 0.35 });
        const trimMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.36, metalness: 0.25 });
        const frameMat = new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.55, metalness: 0.55 });
        const beaconMat = new THREE.MeshBasicMaterial({
          color: MARATHON_PALETTE.acidLime,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          side: THREE.DoubleSide,
        });

        // Armored Marathon drop-box chassis
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.54, 0.72), bodyMat);
        base.position.y = 0.27;
        base.castShadow = true;
        base.receiveShadow = true;
        group.add(base);

        // Beveled Signal Orange hazard lid & side corner bumpers
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.76), trimMat);
        lid.position.y = 0.57;
        lid.castShadow = true;
        group.add(lid);

        for (const sx of [-0.46, 0.46]) {
          const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.78), frameMat);
          clamp.position.set(sx, 0.3, 0);
          group.add(clamp);
        }

        // Top glowing Acid-Lime telemetry status strip
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.12), beaconMat);
        led.position.set(0, 0.63, 0);
        group.add(led);

        // Pulsing ground pickup halo ring
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.86, 24), beaconMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        group.add(ring);

        // Faint vertical telemetry beacon column so dropped salvage is easy to spot across factory floors
        const beamMat = new THREE.MeshBasicMaterial({
          color: MARATHON_PALETTE.acidLime,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.8, 12, 1, true), beamMat);
        beam.position.y = 2.0;
        group.add(beam);

        const phase = (c.id.charCodeAt(c.id.length - 1) || 1) * 0.73;
        group.position.set(c.x, c.y, c.z);
        group.rotation.y = phase;
        this.scene.add(group);
        entry = { group, ring, beam, beaconMat, phase };
        this.salvageCrateMeshes.set(c.id, entry);
      }

      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.2 + entry.phase);
      entry.ring.scale.setScalar(0.92 + pulse * 0.18);
      entry.beaconMat.opacity = 0.55 + pulse * 0.4;
      entry.beam.rotation.y = timeSec * 0.9;
    }

    for (const [id, entry] of this.salvageCrateMeshes) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        this.salvageCrateMeshes.delete(id);
      }
    }
  }

  /** Renders lightweight floating world-space HP bars + occasional smoke sparks over damaged buildings & structures. */
  private syncDamagedBuildingHpBars(state: WorldState, timeSec: number): void {
    const activeKeys = new Set<string>();

    const upsertBar = (
      barKey: string,
      wx: number,
      wy: number,
      wz: number,
      hp: number,
      maxHp: number,
      teamId: TeamId
    ) => {
      if (hp >= maxHp || maxHp <= 0) return;
      const dist = Math.hypot(wx - this.camera.position.x, wz - this.camera.position.z);
      if (dist > 58) return;
      activeKeys.add(barKey);

      let entry = this.damagedHpBars.get(barKey);
      if (!entry) {
        const group = new THREE.Group();
        const bg = new THREE.Mesh(
          new THREE.PlaneGeometry(1.56, 0.2),
          new THREE.MeshBasicMaterial({ color: '#0f141c', transparent: true, opacity: 0.88, side: THREE.DoubleSide })
        );
        group.add(bg);
        const fillMat = new THREE.MeshBasicMaterial({ color: '#f97316', side: THREE.DoubleSide });
        const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.12), fillMat);
        fill.position.z = 0.01;
        group.add(fill);
        this.scene.add(group);
        entry = { group, fill, fillMat, nextSmokeTime: timeSec + 0.4 };
        this.damagedHpBars.set(barKey, entry);
      }

      entry.group.position.set(wx, wy, wz);
      entry.group.lookAt(this.camera.position);
      const pct = Math.max(0.02, Math.min(1, hp / maxHp));
      entry.fill.scale.x = pct;
      entry.fill.position.x = -(1 - pct) * 0.74;
      entry.fillMat.color.set(
        teamId === 'uesc' ? '#ff2a55' : pct > 0.55 ? '#b8e617' : pct > 0.25 ? '#f97316' : '#ff2a55'
      );

      // Subtle orange damage sparks when structural integrity drops below 65%
      if (pct < 0.65 && dist < 44 && timeSec >= entry.nextSmokeTime) {
        entry.nextSmokeTime = timeSec + 0.55 + Math.random() * 0.65;
        this.spawnImpactSparks(new THREE.Vector3(wx, wy - 1.1, wz), pct < 0.3 ? '#ff3b30' : '#f97316', 5);
      }
    };

    for (const [bKey, b] of Object.entries(state.buildings)) {
      const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
      const hp = b.hp ?? maxHp;
      if (hp >= maxHp) continue;
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const gy = getTerrainHeight(c.cx, c.cz);
      upsertBar(`b:${bKey}`, c.cx, gy + 3.4, c.cz, hp, maxHp, b.teamId ?? 'player');
    }

    for (const [sKey, s] of Object.entries(state.structures)) {
      const maxHp = s.maxHp ?? getBuildingMaxHp(s.type);
      const hp = s.hp ?? maxHp;
      if (hp >= maxHp) continue;
      const c = getStructureWorldCenter(s.gx, s.gz);
      const baseY = Math.max(getTerrainHeight(c.cx, c.cz), s.level * FLOOR_HEIGHT);
      upsertBar(`s:${sKey}`, c.cx, baseY + 4.3, c.cz, hp, maxHp, s.teamId ?? 'player');
    }

    for (const [k, entry] of this.damagedHpBars) {
      if (!activeKeys.has(k)) {
        this.scene.remove(entry.group);
        this.damagedHpBars.delete(k);
      }
    }
  }

  /**
   * Builds the UESC Security Trooper (or Chalk-White / Acid-Lime ForgeGuard Strider when teamId === 'player'):
   * articulated hip + knee joints & waist torso pivot, cantilevered boxy head block with
   * 3-state optical eye sigil + Lens Flare pop!
   */
  private createTrooperMesh(
    enemyId: string,
    teamId: TeamId = 'uesc',
    variant: 'trooper' | 'siege_walker' | 'apex_mech' = 'trooper'
  ) {
    const isFriendly = teamId === 'player';
    const isSiege = variant === 'siege_walker';
    const isApex = variant === 'apex_mech';
    const group = new THREE.Group();
    group.userData.enemyId = enemyId;

    const chestTex = createMarathonPanelTexture({
      bg: isApex ? '#141a24' : isSiege ? '#232830' : isFriendly ? '#eceff2' : '#1c2c54',
      fg: isFriendly && !isApex && !isSiege ? '#14181f' : '#eceff2',
      accent: isApex ? '#38bdf8' : isSiege ? '#f97316' : isFriendly ? '#b8e617' : '#3b5ba5',
      code: isApex ? 'AM' : isSiege ? 'SB' : isFriendly ? 'FG' : 'R',
      subcode: isApex ? 'APEX // MECH' : isSiege ? 'SIEGE // WALKER' : isFriendly ? 'FORGE // ALLY' : 'UESC // SEC',
      dotGrid: true,
    });
    const headTex = createMarathonPanelTexture({
      bg: isFriendly ? '#1d2430' : '#161b24',
      fg: '#eceff2',
      accent: isApex ? '#38bdf8' : isSiege ? '#f97316' : isFriendly ? '#15d4b6' : '#1c2c54',
      code: isApex ? 'APEX' : isSiege ? 'SIEGE' : isFriendly ? 'ALLY' : 'UESC',
      subcode: isApex ? 'UNIT-08' : isSiege ? 'UNIT-05' : isFriendly ? 'STRIDER-01' : 'UNIT-06',
    });

    const navyArmor = new THREE.MeshStandardMaterial({ map: chestTex, roughness: 0.36, metalness: isApex ? 0.45 : isFriendly ? 0.22 : 0.38 });
    const navySolid = new THREE.MeshStandardMaterial({
      color: isApex ? '#e2e8f0' : isSiege ? '#2e3642' : isFriendly ? '#dce2e8' : '#1b2c52',
      roughness: 0.42,
      metalness: isApex ? 0.38 : isFriendly ? 0.2 : 0.35,
    });
    const darkCarbon = new THREE.MeshStandardMaterial({ color: '#12161e', roughness: 0.55, metalness: 0.45 });
    const slateJoint = new THREE.MeshStandardMaterial({ color: '#2b3340', roughness: 0.65, metalness: 0.35 });
    const trimHex = isApex ? '#38bdf8' : isSiege ? '#f97316' : isFriendly ? '#b8e617' : '#dce4ef';
    const whiteTrim = new THREE.MeshStandardMaterial({
      color: trimHex,
      emissive: isFriendly || isApex || isSiege ? trimHex : '#000000',
      emissiveIntensity: isApex ? 0.55 : isSiege ? 0.35 : isFriendly ? 0.22 : 0,
      roughness: 0.36,
      metalness: 0.18,
    });
    const headMat = new THREE.MeshStandardMaterial({ map: headTex, roughness: 0.42, metalness: 0.35 });
    const armorMats = [navyArmor, navySolid, darkCarbon, headMat];

    const bodyPivot = new THREE.Group();
    if (isSiege) {
      bodyPivot.scale.set(1.38, 1.32, 1.38);
    } else if (isApex) {
      bodyPivot.scale.set(1.86, 1.82, 1.86);
    }
    group.add(bodyPivot);

    // Articulated Armored Legs (Separate Hip + Knee Hinges for Natural Bipedal Gait)
    const makeLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.24, 0.98, 0);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.3), navySolid);
      thigh.position.y = -0.24;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.5, 0);
      hip.add(knee);

      const kneeCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.32), darkCarbon);
      kneeCap.position.set(0, 0, 0.04);
      knee.add(kneeCap);

      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.28), navySolid);
      shin.position.y = -0.24;
      shin.castShadow = true;
      knee.add(shin);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.38), darkCarbon);
      boot.position.set(0, -0.44, 0.06);
      knee.add(boot);

      return { hip, knee };
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    bodyPivot.add(leftLeg.hip, rightLeg.hip);

    // Pelvis + Waist Armored Pouches
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.38), darkCarbon);
    pelvis.position.y = 1.04;
    bodyPivot.add(pelvis);

    for (const px of [-0.3, 0, 0.3]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.14), navySolid);
      pouch.position.set(px, 1.15, 0.24);
      bodyPivot.add(pouch);
    }

    // Upper Torso Pivot (enables natural counter-twist & forward lean while marching/engaging)
    const upperBody = new THREE.Group();
    upperBody.position.y = 1.12;
    bodyPivot.add(upperBody);

    // Broad Angular Heavy Chestplate + Rear Power Pack
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.44), navyArmor);
    torso.position.y = 0.38;
    torso.castShadow = true;
    upperBody.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.14), navySolid);
    chestPlate.position.set(0, 0.44, 0.24);
    chestPlate.rotation.x = -0.14;
    chestPlate.castShadow = true;
    upperBody.add(chestPlate);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.28), darkCarbon);
    backpack.position.set(0, 0.42, -0.32);
    backpack.castShadow = true;
    upperBody.add(backpack);

    // Broad Tactical Shoulder Pauldrons (Black/Navy with White Insignia Band)
    for (const sx of [-0.52, 0.52]) {
      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.42), darkCarbon);
      pauldron.position.set(sx, 0.6, 0);
      pauldron.castShadow = true;
      upperBody.add(pauldron);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.26), whiteTrim);
      stripe.position.set(sx, 0.64, 0);
      upperBody.add(stripe);
    }

    // Left Support Arm
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.54, 0.5, 0);
    const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.58, 0.22), navySolid);
    lUpper.position.set(0, -0.26, 0.08);
    lUpper.rotation.x = -0.35;
    leftArm.add(lUpper);
    const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.2), whiteTrim);
    lGlove.position.set(0.06, -0.5, 0.24);
    leftArm.add(lGlove);
    upperBody.add(leftArm);

    // Right Weapon Arm + UESC Pulse Carbine
    const weaponArm = new THREE.Group();
    weaponArm.position.set(0.54, 0.5, 0);
    const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.54, 0.22), navySolid);
    rUpper.position.set(0, -0.22, 0.14);
    rUpper.rotation.x = -0.65;
    weaponArm.add(rUpper);

    const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.92), darkCarbon);
    rifleBody.position.set(-0.08, -0.3, 0.58);
    rifleBody.castShadow = true;
    weaponArm.add(rifleBody);

    const rifleAccent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.42), navySolid);
    rifleAccent.position.set(-0.08, -0.22, 0.52);
    weaponArm.add(rifleAccent);

    const muzzleObj = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.14),
      new THREE.MeshBasicMaterial({ color: isFriendly ? '#15d4b6' : '#ff3366' })
    );
    muzzleObj.position.set(-0.08, -0.28, 1.06);
    weaponArm.add(muzzleObj);
    upperBody.add(weaponArm);

    // Signature Cantilevered Boxy `UESC` Head Unit
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 8), slateJoint);
    neck.position.y = 0.78;
    upperBody.add(neck);

    const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.64), headMat);
    headBlock.position.set(0, 1.0, -0.04);
    headBlock.castShadow = true;
    upperBody.add(headBlock);

    // Front Pixel Eye Sigil Visor (White -> Flickering Yellow -> Blazing Red!)
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const eyeVisor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.05), eyeMat);
    eyeVisor.position.set(0, 0.98, 0.28);
    upperBody.add(eyeVisor);

    // Horizontal Crimson Anamorphic Lens Flare Bar (pops dramatically in Combat state!)
    const flareMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.13),
      new THREE.MeshBasicMaterial({
        color: '#ff1a55',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    flareMesh.position.set(0, 0.98, 0.34);
    flareMesh.visible = false;
    upperBody.add(flareMesh);

    // Floating HP Bar + Electrical Stun Badge & Crackling Stun Cage VFX
    const hpBarHeight = isApex ? 4.45 : isSiege ? 3.35 : 2.62;
    const { hpBarGroup, hpFill, hpFillMat, stunBadge } = this.createEnemyHpBar(hpBarHeight);
    group.add(hpBarGroup);
    const { stunVfxGroup, stunArcs, stunRing, stunLight } = this.createEnemyStunVfx(0.68, 1.38);
    bodyPivot.add(stunVfxGroup);

    const phaseSeed = (enemyId.charCodeAt(enemyId.length - 1) || 1) * 1.37;
    return {
      group,
      kind: variant,
      teamId,
      eyeMat,
      flareMesh,
      weaponArm,
      leftArm,
      upperBody,
      muzzleObj,
      leftLeg,
      rightLeg,
      bodyPivot,
      hpBarGroup,
      hpFill,
      hpFillMat,
      stunBadge,
      stunVfxGroup,
      stunArcs,
      stunRing,
      stunLight,
      armorMats,
      renderX: 0,
      renderY: 0,
      renderZ: 0,
      renderYaw: 0,
      smoothedSpeed: 0,
      moveBlend: 0,
      aimAngle: 0.12,
      stridePhase: phaseSeed,
      phaseSeed,
      lastRenderedShotTick: -100,
    };
  }

  /**
   * Builds the Arachne Spider Bot (weaker, agile 6-legged security drone):
   * sleek weathered chalk-white armored carapace & twin front sensor/mandible pods,
   * carbon-black inner core, glowing status eye, and 6 independently articulated
   * 2-joint (hip + knee) mechanical spider legs driven by a staggered wave gait!
   */
  private createSpiderBotMesh(enemyId: string, teamId: TeamId = 'uesc') {
    const isFriendly = teamId === 'player';
    const group = new THREE.Group();
    group.userData.enemyId = enemyId;

    const whiteArmor = new THREE.MeshStandardMaterial({
      color: isFriendly ? '#eceff2' : '#e6eaef',
      roughness: 0.4,
      metalness: 0.22,
    });
    const carbonCore = new THREE.MeshStandardMaterial({
      color: isFriendly ? '#1b2620' : '#181d25',
      roughness: 0.55,
      metalness: 0.48,
    });
    const steelJoint = new THREE.MeshStandardMaterial({
      color: isFriendly ? '#b8e617' : '#475569',
      emissive: isFriendly ? '#b8e617' : '#000000',
      emissiveIntensity: isFriendly ? 0.25 : 0,
      roughness: 0.45,
      metalness: 0.6,
    });
    const armorMats = [whiteArmor, carbonCore];

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.42;
    group.add(bodyPivot);

    // Central compact angular white & carbon carapace
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.72), carbonCore);
    core.castShadow = true;
    bodyPivot.add(core);

    const upperShell = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.66), whiteArmor);
    upperShell.position.set(0, 0.15, -0.02);
    upperShell.rotation.x = 0.1;
    upperShell.castShadow = true;
    bodyPivot.add(upperShell);

    const rearPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.34), whiteArmor);
    rearPod.position.set(0, 0.08, -0.44);
    bodyPivot.add(rearPod);

    // Iconic Twin Angled Front Intake / Mandible Pods (matching Image 2!)
    for (const sx of [-0.18, 0.18]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.38), whiteArmor);
      pod.position.set(sx, -0.02, 0.44);
      pod.rotation.x = 0.22;
      pod.castShadow = true;
      bodyPivot.add(pod);

      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.06), carbonCore);
      vent.position.set(sx, -0.05, 0.62);
      bodyPivot.add(vent);
    }

    // Recessed Optical Sensor Eye (White -> Flickering Yellow -> Red)
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.06), eyeMat);
    eye.position.set(0, 0.12, 0.36);
    bodyPivot.add(eye);

    // 6 Independently Articulated 2-Joint Mechanical Spider Legs (Hip + Knee Pivots + Staggered Wave Phases!)
    const spiderLegs: Array<{
      hip: THREE.Group;
      knee: THREE.Group;
      side: -1 | 1;
      baseYaw: number;
      phaseOffset: number;
    }> = [];
    const legSpecs: Array<[-1 | 1, number, number, number]> = [
      // Left 3 legs (rear -> mid -> front wave: 0.00 -> 0.33 -> 0.66)
      [-1, 0.26, 0.52, 0.66],
      [-1, 0.0, 0.05, 0.33],
      [-1, -0.28, -0.48, 0.0],
      // Right 3 legs (opposite half-cycle wave: 0.50 -> 0.83 -> 0.16)
      [1, 0.26, -0.52, 0.16],
      [1, 0.0, -0.05, 0.83],
      [1, -0.28, 0.48, 0.5],
    ];
    for (const [side, zOff, yawSpread, phaseOffset] of legSpecs) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.28, 0.06, zOff);
      hip.rotation.y = yawSpread;

      // Upper femur rising outward and upward
      const femur = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.14), whiteArmor);
      femur.position.set(side * 0.26, 0.16, 0);
      femur.rotation.z = side * 0.55;
      femur.castShadow = true;
      hip.add(femur);

      const femurStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.15), carbonCore);
      femurStripe.position.set(side * 0.26, 0.16, 0);
      femurStripe.rotation.z = side * 0.55;
      hip.add(femurStripe);

      // Independent Knee Joint Pivot at the outer femur elbow
      const knee = new THREE.Group();
      knee.position.set(side * 0.52, 0.3, 0);
      hip.add(knee);

      const kneeDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), steelJoint);
      kneeDrum.rotation.x = Math.PI / 2;
      knee.add(kneeDrum);

      // Lower tibia plunging steeply down to grounded mechanical foot tip
      const tibia = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.13), whiteArmor);
      tibia.position.set(side * 0.12, -0.34, 0);
      tibia.rotation.z = side * 0.26;
      tibia.castShadow = true;
      knee.add(tibia);

      const tibiaStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.06), carbonCore);
      tibiaStripe.position.set(side * 0.12, -0.32, 0.04);
      tibiaStripe.rotation.z = side * 0.26;
      knee.add(tibiaStripe);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5), steelJoint);
      tip.rotation.x = Math.PI;
      tip.position.set(side * 0.2, -0.7, 0);
      knee.add(tip);

      bodyPivot.add(hip);
      spiderLegs.push({ hip, knee, side, baseYaw: yawSpread, phaseOffset });
    }

    const { hpBarGroup, hpFill, hpFillMat, stunBadge } = this.createEnemyHpBar(1.22);
    group.add(hpBarGroup);
    const { stunVfxGroup, stunArcs, stunRing, stunLight } = this.createEnemyStunVfx(0.62, 0.12);
    bodyPivot.add(stunVfxGroup);

    const phaseSeed = (enemyId.charCodeAt(enemyId.length - 1) || 1) * 0.29;
    return {
      group,
      kind: 'spider_bot' as const,
      teamId,
      eyeMat,
      bodyPivot,
      spiderLegs,
      hpBarGroup,
      hpFill,
      hpFillMat,
      stunBadge,
      stunVfxGroup,
      stunArcs,
      stunRing,
      stunLight,
      armorMats,
      renderX: 0,
      renderY: 0,
      renderZ: 0,
      renderYaw: 0,
      smoothedSpeed: 0,
      moveBlend: 0,
      aimAngle: 0,
      stridePhase: phaseSeed,
      phaseSeed,
      lastRenderedShotTick: -100,
    };
  }

  /**
   * Builds a reusable crackling 3D electric stun cage (3 jagged lightning arcs + pulsing
   * shock halo ring + violet-cyan point light) mounted around an enemy's body when hit by the Arc Stun Baton.
   */
  private createEnemyStunVfx(radius: number, centerY: number): {
    stunVfxGroup: THREE.Group;
    stunArcs: THREE.Group[];
    stunRing: THREE.Mesh;
    stunLight: THREE.PointLight;
  } {
    const stunVfxGroup = new THREE.Group();
    stunVfxGroup.position.set(0, centerY, 0);
    stunVfxGroup.visible = false;

    const cyanMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const violetMat = new THREE.MeshBasicMaterial({
      color: '#f0abfc',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const stunArcs: THREE.Group[] = [];
    for (let a = 0; a < 3; a++) {
      const arcGroup = new THREE.Group();
      const mat = a % 2 === 0 ? cyanMat : violetMat;
      const segs = 6;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const theta = u * Math.PI * 1.45 - Math.PI * 0.72;
        const r = radius * (0.86 + ((i * 7 + a * 3) % 5) * 0.08);
        const yOff = (u - 0.5) * radius * 1.35 + ((i % 2 === 0 ? 1 : -1) * 0.12);
        pts.push(new THREE.Vector3(Math.cos(theta) * r, yOff, Math.sin(theta) * r));
      }
      for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const d = new THREE.Vector3().subVectors(p1, p0);
        const l = d.length();
        if (l < 0.01) continue;
        const g = new THREE.CylinderGeometry(0.022, 0.022, l, 4);
        g.rotateX(Math.PI / 2);
        const m = new THREE.Mesh(g, mat);
        m.position.copy(p0).addScaledVector(d, 0.5);
        m.lookAt(p1);
        arcGroup.add(m);
      }
      stunVfxGroup.add(arcGroup);
      stunArcs.push(arcGroup);
    }

    const stunRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.98, 0.026, 6, 20),
      new THREE.MeshBasicMaterial({
        color: '#a5f3fc',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    stunRing.rotation.x = Math.PI / 2;
    stunVfxGroup.add(stunRing);

    const stunLight = new THREE.PointLight('#c084fc', 0, 5.2);
    stunVfxGroup.add(stunLight);

    return { stunVfxGroup, stunArcs, stunRing, stunLight };
  }

  private createEnemyHpBar(heightY: number): {
    hpBarGroup: THREE.Group;
    hpFill: THREE.Mesh;
    hpFillMat: THREE.MeshBasicMaterial;
    stunBadge: THREE.Mesh;
  } {
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.y = heightY;
    hpBarGroup.visible = false;

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.12),
      new THREE.MeshBasicMaterial({ color: '#0f141c', transparent: true, opacity: 0.82, depthTest: false })
    );
    bg.renderOrder = 20;
    hpBarGroup.add(bg);

    const hpFillMat = new THREE.MeshBasicMaterial({ color: '#ff2a55', depthTest: false });
    const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.08), hpFillMat);
    hpFill.position.z = 0.005;
    hpFill.renderOrder = 21;
    hpBarGroup.add(hpFill);

    // Compact glowing "⚡ STUNNED" overhead status tag shown while stunned by Arc Stun Baton
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 256;
    badgeCanvas.height = 56;
    const bctx = badgeCanvas.getContext('2d')!;
    bctx.fillStyle = 'rgba(12, 18, 30, 0.92)';
    bctx.fillRect(0, 0, 256, 56);
    bctx.strokeStyle = '#38bdf8';
    bctx.lineWidth = 4;
    bctx.strokeRect(2, 2, 252, 52);
    bctx.fillStyle = '#67e8f9';
    bctx.font = '900 30px Consolas, "Courier New", monospace';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText('⚡ STUNNED', 128, 29);
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;

    const stunBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.2),
      new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true, depthTest: false })
    );
    stunBadge.position.set(0, 0.2, 0.006);
    stunBadge.renderOrder = 22;
    stunBadge.visible = false;
    hpBarGroup.add(stunBadge);

    return { hpBarGroup, hpFill, hpFillMat, stunBadge };
  }
}
