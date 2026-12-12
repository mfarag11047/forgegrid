import './style.css';
import {
  BeltAnchor,
  computeBeltRunPlan,
  computePipeRunPlan,
  MAX_BELT_TERRAIN_SLOPE,
  MAX_BUILDING_TERRAIN_SLOPE,
} from '../shared/beltRouter';
import {
  BeltSnapTarget,
  BUILDING_FOOTPRINTS,
  BUILDING_LIST,
  BUILDING_PORTS,
  BUILDINGS,
  canUpgradeBuildingInPlace,
  DROP_DRILL_MAX_BUFFER,
  findBeltSnapForTile,
  findBeltSnapFromAimedBuilding,
  findPipeSnapForTile,
  findPipeSnapFromAimedBuilding,
  getBeltItemsPerMin,
  getBuildingAtTile,
  getBuildingCenterWorld,
  getBuildingOccupiedTiles,
  getPowerPoleRangeTiles,
  isBeltType,
  isMinerType,
  isPowerCapable,
  isPowerPoleType,
  ITEMS,
  POWER_SPECS,
} from '../shared/recipes';
import {
  FLOOR_HEIGHT,
  getFactorySurfaceInfo,
  getStructureSlot,
  getStructureWorldCenter,
  isStructureType,
  MAX_STRUCTURE_LEVEL,
  STRUCTURE_HALF,
  structureKey,
} from '../shared/structures';
import { ResolvedStructureSnap, resolveStructureSnap } from '../shared/structureSnap';
import { PLAYER_EYE_HEIGHT, raycastCombatObstacles } from '../shared/collision';
import { getBuildingMaxHp, getUnitAimHeight, getUnitDisplayName, getUnitTeam } from '../shared/combatUnits';
import { computePlayerRadiationExposure } from '../shared/radiation';
import { LocalTransport } from '../shared/transport';
import { AppChannel, createSaveEnvelope, formatPlaytime, SaveStateEnvelope } from '../shared/saveState';
import {
  BuildingType,
  Dir,
  dirDelta,
  DUNE_WEAVER_WEB_SNARE_SEC,
  GameMode,
  SalvageCrateEntity,
  SPIKE_GUN_MAX_AMMO,
  StructureType,
  TILE_SIZE,
  tileKey,
  WorldState,
} from '../shared/types';
import {
  BLUE_CRATER_CENTER_X,
  BLUE_CRATER_CENTER_Z,
  getTerrainHeight,
  getTerrainSlope,
  isPointInMarsh,
  LAKE_FOREST_CENTER_X,
  LAKE_FOREST_CENTER_Z,
  UESC_BASE_CENTER_X,
  UESC_BASE_CENTER_Z,
} from '../shared/worldGen';
import { WorldMapTracker } from '../shared/worldMap';
import {
  findNearestZipline,
  getZiplineCableEndpoints,
  validateZiplineSpan,
  ZIPLINE_MAX_LENGTH,
  ZIPLINE_POST_HEIGHT,
} from '../shared/zipline';
import {
  computeRailPlan,
  computeStationBuiltInRail,
  isTrainCarType,
  RailAnchorSnap,
  resolveRailAnchor,
  resolveStationRailSnap,
  resolveTrainCarPlacement,
} from '../shared/trainSystem';
import { ChunkPropHitMeta } from './chunkStreamer';
import { FirstPersonController, TargetTile } from './controller';
import { audioEngine } from './audio';
import { InputDeviceManager } from './gamepad';
import { mountItemShowcase } from './itemMeshes';
import {
  BeltRunPreview,
  GhostPreview,
  PipeRunPreview,
  RailRunPreview,
  StructureGhostPreview,
  TrainCarGhostPreview,
  WirePreview,
  WorldRenderer,
  ZiplinePreview,
} from './renderer';
import {
  CompassPing,
  GameUI,
  HAND_EQUIPMENT,
  HAND_EQUIPMENT_BY_ID,
  HandItemId,
  HOTBAR_TOOLS,
  ToolSelection,
} from './ui';
import { SatelliteViewController } from './satelliteView';
import {
  SPIKE_RELOAD_ONE_DURATION,
  SPIKE_RELOAD_ONE_SEAT_T1,
  SPIKE_RELOAD_TWO_DURATION,
  SPIKE_RELOAD_TWO_SEAT_T1,
  SPIKE_RELOAD_TWO_SEAT_T2,
} from './viewmodel';
import { VirtualGamepadCursor } from './virtualCursor';
import { mountStalkStriderAnimStudio } from './stalkStriderStudio';
import { mountDuneWeaverAnimStudio } from './duneWeaverStudio';
import { mountToxicSpireAnimStudio } from './toxicSpireStudio';
import { mountTetherUrchinAnimStudio } from './tetherUrchinStudio';
import { mountUescTrooperAnimStudio } from './uescTrooperStudio';
import { mountUescHeavyTrooperAnimStudio } from './uescHeavyTrooperStudio';
import { mountTickNestAnimStudio } from './tickNestStudio';
import {
  APP_CHANNEL,
  AUTOSAVE_SLOT_ID,
  BUILD_COMMIT,
  BUILD_TIME,
  ClientSaveManager,
  QUICKSAVE_SLOT_ID,
} from './saveManager';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

// Opt-in 3D item showcase mode (?itemGallery=ores or ?itemGallery=all)
const searchParams = new URLSearchParams(window.location.search);
const galleryParam = searchParams.get('itemGallery');
const buildingGalleryParam = searchParams.get('buildingGallery');
const nodeGalleryParam = searchParams.get('nodeGallery');
const modelInspectParam = searchParams.get('modelInspect');
const animInspectParam = searchParams.get('animInspect');
if (galleryParam !== null) {
  mountItemShowcase(canvas, galleryParam || 'all');
} else if (animInspectParam === 'stalk_strider') {
  mountStalkStriderAnimStudio(canvas);
} else if (animInspectParam === 'dune_weaver') {
  mountDuneWeaverAnimStudio(canvas);
} else if (animInspectParam === 'toxic_spire') {
  mountToxicSpireAnimStudio(canvas);
} else if (animInspectParam === 'tether_urchin') {
  mountTetherUrchinAnimStudio(canvas);
} else if (animInspectParam === 'uesc_trooper') {
  mountUescTrooperAnimStudio(canvas);
} else if (animInspectParam === 'uesc_heavy_trooper') {
  mountUescHeavyTrooperAnimStudio(canvas);
} else if (animInspectParam === 'tick_nest' || animInspectParam === 'spore_tick') {
  mountTickNestAnimStudio(canvas);
} else if (modelInspectParam !== null) {
  mountModelInspectSheet(canvas, modelInspectParam);
} else if (buildingGalleryParam !== null) {
  mountBuildingThumbGallery(canvas, buildingGalleryParam || 'all');
} else if (nodeGalleryParam !== null) {
  const previewRenderer = new WorldRenderer(canvas);
  previewRenderer.mountNodeGallery(nodeGalleryParam || 'all');
} else {
  bootGame();
}

function mountModelInspectSheet(targetCanvas: HTMLCanvasElement, targetSpec: string): void {
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';
  targetCanvas.style.display = 'none';
  const renderer = new WorldRenderer(targetCanvas);

  let codeBadge = targetSpec;
  let titleText = targetSpec;
  let badgeBg = '#b8e617';
  let badgeFg = '#111';
  let views: Array<{ label: string; url: string }>;

  if (targetSpec.startsWith('unit:')) {
    const unitKind = targetSpec.slice(5) as 'spider_bot' | 'trooper' | 'heavy_trooper' | 'siege_walker' | 'apex_mech';
    const team = (searchParams.get('team') === 'uesc' ? 'uesc' : 'player') as 'player' | 'uesc';
    const playerUnitMeta: Record<string, { code: string; name: string }> = {
      siege_walker: { code: 'SB-05', name: 'Siege Breacher Walker' },
      apex_mech: { code: 'AM-08', name: 'Compiler Apex Mech' },
      spider_bot: { code: 'SK-01', name: 'Recon Skitter Drone' },
      trooper: { code: 'FG-02', name: 'ForgeGuard Strider' },
      heavy_trooper: { code: 'UESC-HVY', name: 'Heavy Phalanx Guard' },
    };
    const uescUnitMeta: Record<string, { code: string; name: string }> = {
      siege_walker: { code: 'UESC-05', name: 'UESC Siege Enforcer' },
      apex_mech: { code: 'UESC-08', name: 'UESC Colossus Mech' },
      trooper: { code: 'UESC-02', name: 'UESC Security Trooper' },
      heavy_trooper: { code: 'UESC-HVY', name: 'UESC Heavy Shield Trooper' },
    };
    const meta = team === 'uesc' ? uescUnitMeta : playerUnitMeta;
    codeBadge = meta[unitKind]?.code ?? unitKind;
    titleText = meta[unitKind]?.name ?? unitKind;
    if (team === 'uesc') {
      badgeBg = '#e62e4d';
      badgeFg = '#f4f7fb';
    }
    const heroAz = Number(searchParams.get('az') ?? '-34');
    views = renderer.renderUnitTurnaround(unitKind, team, Number.isFinite(heroAz) ? heroAz : -34);
  } else if (
    targetSpec.startsWith('prop:') ||
    targetSpec === 'train_locomotive' ||
    targetSpec === 'train_solid_car' ||
    targetSpec === 'train_liquid_car' ||
    targetSpec === 'train_station' ||
    targetSpec === 'train_track'
  ) {
    const propKind = (targetSpec.startsWith('prop:') ? targetSpec.slice(5) : targetSpec) as
      | 'salvage_crate'
      | 'missile_friendly'
      | 'missile_uesc'
      | 'train_locomotive'
      | 'train_solid_car'
      | 'train_liquid_car'
      | 'train_station'
      | 'train_track'
      | 'stalk_strider'
      | 'dune_weaver'
      | 'toxic_spire'
      | 'tether_urchin'
      | 'uesc_trooper'
      | 'uesc_heavy_trooper'
      | 'tick_nest'
      | 'spore_tick'
      | 'fungal_fan_fern'
      | 'veiled_bell_cap'
      | 'scarlet_shelf_canopy'
      | 'fungal_micro_flora';
    const warheadParam = (searchParams.get('warhead') ?? 'he') as 'he' | 'emp' | 'fission';
    const propMeta: Record<string, { code: string; name: string }> = {
      salvage_crate: { code: 'SLV-50', name: '50% Salvage Recovery Crate' },
      missile_friendly: { code: 'MIDA-01', name: `MIDA Strategic Missile (${warheadParam.toUpperCase()})` },
      missile_uesc: { code: 'UESC-01', name: 'UESC Hostile Strategic Missile' },
      train_locomotive: { code: 'TR-01', name: 'TRAXUS Maglev Unirail Locomotive' },
      train_solid_car: { code: 'TR-02', name: 'TRAXUS Maglev Solid Cargo Car' },
      train_liquid_car: { code: 'TR-03', name: 'NUCALORIC Maglev Liquid Tanker Car' },
      train_station: { code: 'TS-01', name: 'TRAXUS Maglev Freight Station' },
      train_track: { code: 'TR-00', name: 'TRAXUS Maglev Unirail Guideway & Viaduct' },
      stalk_strider: { code: 'BIO-07', name: 'Stalk-Strider — Red Bamboo Ambush Flora' },
      dune_weaver: { code: 'DW-097-X', name: 'Dune-Weaver — Desert Trapdoor Ambush Predator' },
      toxic_spire: { code: 'BIO-09', name: 'Toxic Spore-Chimney — Miasma Fungal Spire' },
      tether_urchin: { code: 'BIO-11B', name: 'Tether-Urchin — Aquatic Spine-Mine Organism' },
      uesc_trooper: { code: 'UESC-02', name: 'UESC Security Trooper — Marathon Tactical Mech' },
      uesc_heavy_trooper: { code: 'UESC-HVY', name: 'UESC Heavy Shield Trooper — Hard-Light Phalanx Mech' },
      tick_nest: { code: 'BIO-14B', name: 'Crimson Tick Brood Nest — Bio-Organic Spawner' },
      spore_tick: { code: 'BIO-14A', name: 'Crimson Spore-Tick — Volatile Swarm Swarmer' },
      fungal_fan_fern: { code: 'BIO-15', name: 'Crimson Mycelium Fan-Fern — Sightline-Breaking Xenobotany' },
      veiled_bell_cap: { code: 'BIO-17', name: 'Veiled Lantern Bell-Cap — Bioluminescent Alien Fungus' },
      scarlet_shelf_canopy: { code: 'BIO-16', name: 'Scarlet Shelf-Canopy Fungus — Sightline-Breaking Canopy Tree' },
      fungal_micro_flora: { code: 'BIO-18', name: 'Crimson Understory Micro-Flora Pack — 4-Species Xenobotany' },
    };
    codeBadge = propMeta[propKind]?.code ?? 'PROP';
    titleText = propMeta[propKind]?.name ?? propKind;
    if (
      propKind === 'uesc_trooper' ||
      propKind === 'uesc_heavy_trooper' ||
      propKind === 'missile_uesc' ||
      propKind === 'tick_nest' ||
      propKind === 'spore_tick' ||
      propKind === 'fungal_fan_fern' ||
      propKind === 'veiled_bell_cap' ||
      propKind === 'scarlet_shelf_canopy' ||
      propKind === 'fungal_micro_flora'
    ) {
      badgeBg = '#e62e4d';
      badgeFg = '#f4f7fb';
    }
    const heroAz = Number(searchParams.get('az') ?? '-36');
    views = renderer.renderPropTurnaround(propKind, Number.isFinite(heroAz) ? heroAz : -36, warheadParam);
  } else {
    const bType = targetSpec as BuildingType;
    const def = BUILDINGS[bType] ?? BUILDING_LIST.find((b) => b.type === bType);
    const bTeam = (searchParams.get('team') === 'uesc' ? 'uesc' : 'player') as 'player' | 'uesc';
    codeBadge = `${def?.code ?? bType}${bTeam === 'uesc' ? ' // UESC' : ''}`;
    titleText = `${def?.name ?? bType}${bTeam === 'uesc' ? ' (UESC Theme)' : ''}`;
    const heroAz = Number(searchParams.get('az') ?? '-42');
    views = renderer.renderBuildingTurnaround(bType, Number.isFinite(heroAz) ? heroAz : -42, bTeam);
  }

  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;inset:0;background:#0d1117;padding:16px;overflow:auto;display:flex;flex-direction:column;gap:12px;font-family:Consolas,monospace;color:#eceff2;z-index:999;';
  const hdr = document.createElement('div');
  hdr.style.cssText =
    `display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid ${badgeBg};padding-bottom:8px;`;
  const animLinkHtml =
    targetSpec === 'prop:stalk_strider'
      ? `<a href="/?animInspect=stalk_strider" style="background:#b8e617;color:#111;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ LIVE ANIMATION STUDIO</a>`
      : targetSpec === 'prop:dune_weaver'
        ? `<a href="/?animInspect=dune_weaver" style="background:#b8e617;color:#111;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ LIVE ANIMATION STUDIO</a>`
        : targetSpec === 'prop:toxic_spire'
          ? `<a href="/?animInspect=toxic_spire" style="background:#b8e617;color:#111;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ LIVE ANIMATION STUDIO</a>`
          : targetSpec === 'prop:tether_urchin'
            ? `<a href="/?animInspect=tether_urchin" style="background:#b8e617;color:#111;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ LIVE ANIMATION STUDIO</a>`
            : targetSpec === 'prop:uesc_trooper' ||
              (targetSpec === 'unit:trooper' && searchParams.get('team') === 'uesc')
            ? `<a href="/?animInspect=uesc_trooper" style="background:#e62e4d;color:#f5f8fc;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ LIVE ANIMATION STUDIO</a>`
            : targetSpec === 'prop:uesc_heavy_trooper' || targetSpec === 'unit:heavy_trooper'
              ? `<a href="/?animInspect=uesc_heavy_trooper" style="background:#e62e4d;color:#f5f8fc;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ LIVE ANIMATION STUDIO</a>`
              : targetSpec === 'prop:tick_nest'
                ? `<a href="/?animInspect=tick_nest" style="background:#b8e617;color:#111;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:10px;">▶ LIVE ANIMATION STUDIO</a><a href="/?modelInspect=prop:spore_tick" style="background:#e62e4d;color:#f5f8fc;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ VIEW BIO-14A SPORE-TICK</a>`
                : targetSpec === 'prop:spore_tick'
                  ? `<a href="/?animInspect=tick_nest" style="background:#b8e617;color:#111;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:10px;">▶ LIVE ANIMATION STUDIO</a><a href="/?modelInspect=prop:tick_nest" style="background:#e62e4d;color:#f5f8fc;text-decoration:none;font-weight:900;font-size:12px;padding:4px 10px;letter-spacing:0.6px;margin-right:12px;">▶ VIEW BIO-14B TICK NEST</a>`
                  : '';
  hdr.innerHTML = `<div><span style="background:${badgeBg};color:${badgeFg};font-weight:900;padding:2px 8px;margin-right:10px;">${codeBadge}</span><strong style="font-size:18px;">${titleText}</strong></div><div style="display:flex;align-items:center;">${animLinkHtml}<span style="color:#9aa4ae;font-size:12px;">FORGEGRID // LIVE 3D TURNAROUND INSPECTOR</span></div>`;
  wrap.appendChild(hdr);

  const grid = document.createElement('div');
  const cols = views.length >= 6 ? 'repeat(3, 1fr)' : '1fr 1fr';
  grid.style.cssText = `display:grid;grid-template-columns:${cols};gap:12px;flex:1;min-height:0;`;
  for (const v of views) {
    const card = document.createElement('div');
    card.style.cssText =
      'background:#131820;border:1px solid rgba(236,239,242,0.2);border-radius:3px;overflow:hidden;display:flex;flex-direction:column;';
    const img = document.createElement('img');
    img.src = v.url;
    img.style.cssText = 'width:100%;height:auto;display:block;object-fit:contain;background:#131820;';
    const lbl = document.createElement('div');
    lbl.style.cssText = 'padding:5px 10px;font-size:11px;color:#b8e617;background:#0f141c;letter-spacing:1px;';
    lbl.textContent = v.label;
    card.appendChild(img);
    card.appendChild(lbl);
    grid.appendChild(card);
  }
  wrap.appendChild(grid);
  document.body.appendChild(wrap);
}

function mountBuildingThumbGallery(targetCanvas: HTMLCanvasElement, filter: string): void {
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';
  targetCanvas.style.display = 'none';
  const renderer = new WorldRenderer(targetCanvas);
  const all = BUILDING_LIST;
  const list =
    filter === '1'
      ? all.slice(0, 21)
      : filter === '2'
        ? all.slice(21)
        : filter === 'all'
          ? all
          : all.filter((b) => filter.split(',').includes(b.type));

  const wrap = document.createElement('div');
  wrap.style.cssText =
    'position:fixed;inset:0;background:#0b0e13;padding:12px;overflow:auto;display:grid;grid-template-columns:repeat(7,1fr);gap:8px;align-content:start;font-family:Consolas,monospace;color:#eceff2;z-index:999;';
  if (list.length <= 12) wrap.style.gridTemplateColumns = 'repeat(4,1fr)';
  for (const def of list) {
    const card = document.createElement('div');
    card.style.cssText =
      'background:#141a22;border:1px solid rgba(236,239,242,0.22);border-radius:3px;overflow:hidden;display:flex;flex-direction:column;';
    const img = document.createElement('img');
    img.src = renderer.getBuildingThumbnail(def.type);
    img.style.cssText = 'width:100%;aspect-ratio:16/10;object-fit:cover;display:block;';
    const lbl = document.createElement('div');
    lbl.style.cssText = 'padding:4px 6px;font-size:11px;line-height:1.25;background:#10151c;';
    lbl.innerHTML = `<strong style="color:#b8e617">${def.type}</strong><div style="color:#9aa4ae;font-size:10px">${def.code} ${def.name}</div>`;
    card.appendChild(img);
    card.appendChild(lbl);
    wrap.appendChild(card);
  }
  document.body.appendChild(wrap);
}

function bootGame(): void {

// Resolve active build channel (Stable :5174 Survival vs Dev :5173 Sandbox)
const urlChannelParam = searchParams.get('channel');
const effectiveChannel: AppChannel =
  urlChannelParam === 'stable' ? 'stable' : urlChannelParam === 'dev' ? 'dev' : APP_CHANNEL;
const urlModeParam = searchParams.get('mode');
const defaultGameMode: GameMode =
  urlModeParam === 'survival'
    ? 'survival'
    : urlModeParam === 'sandbox'
      ? 'sandbox'
      : effectiveChannel === 'stable'
        ? 'survival'
        : 'sandbox';
const saveManager = new ClientSaveManager(effectiveChannel);

// Update browser tab title so Dev (:5173) and Stable (:5174) are unmistakable
document.title =
  effectiveChannel === 'stable'
    ? 'ForgeGrid [STABLE • SURVIVAL]'
    : 'ForgeGrid [DEV • SANDBOX]';

// Boot decoupled local simulation through the network-ready transport interface
const transport = new LocalTransport('player_local', 'Pioneer', { mode: defaultGameMode });
const worldMap = new WorldMapTracker();
if (searchParams.get('revealMap') === '1') {
  worldMap.revealAround(0, 0, 2400, 2400, 0);
}
const renderer = new WorldRenderer(canvas);
const controller = new FirstPersonController(canvas, renderer.camera);
const inputManager = new InputDeviceManager();
const virtualCursor = new VirtualGamepadCursor();
if (searchParams.get('spawn') === 'toxic_marsh') {
  const sx = 695;
  const sz = 175;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -Math.PI * 0.46;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: 0 });
} else if (searchParams.get('spawn') === 'toxic_spire') {
  // 15m South of spire_marsh_07 (569, 157, triggerRadius: 18m, gasRadius: 14m) facing North directly at the BIO-09 spire!
  const sx = 569;
  const sz = 172;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0;
  controller.pitch = -0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (
  searchParams.get('spawn') === 'tether_urchin' ||
  searchParams.get('spawn') === 'tether_ocean' ||
  searchParams.get('spawn') === 'tether_crater'
) {
  const spMode = searchParams.get('spawn');
  const urchinsList = Object.values(transport.getWorldState().tetherUrchins ?? {});
  const targetKind =
    spMode === 'tether_ocean'
      ? 'coral_coast'
      : spMode === 'tether_crater'
        ? 'blue_crater'
        : 'lake_forest';
  const targetU = urchinsList.find((u) => u.waterKind === targetKind) ?? urchinsList[0];
  let sx = LAKE_FOREST_CENTER_X - 42;
  let sz = LAKE_FOREST_CENTER_Z - 42;
  let lookX = LAKE_FOREST_CENTER_X - 16;
  let lookZ = LAKE_FOREST_CENTER_Z - 42;
  let lookY = 2.1;
  if (targetU) {
    lookX = targetU.x;
    lookZ = targetU.z;
    lookY = targetU.waterSurfaceY + 0.1;
    // Place camera cleanly ~11.5m away looking straight down toward the peeking Bio-Teal snorkel & submerged orb!
    const anchorAngle =
      spMode === 'tether_ocean'
        ? Math.PI * 0.78
        : spMode === 'tether_crater'
          ? Math.atan2(targetU.z - BLUE_CRATER_CENTER_Z, targetU.x - BLUE_CRATER_CENTER_X)
          : Math.PI;
    sx = targetU.x + Math.cos(anchorAngle) * 11.5;
    sz = targetU.z + Math.sin(anchorAngle) * 11.5;
  }
  const groundAtS = getTerrainHeight(sx, sz);
  const surfY = targetU ? Math.max(groundAtS, targetU.waterSurfaceY + 0.35) : groundAtS;
  const sy = surfY + PLAYER_EYE_HEIGHT + 1.4;
  controller.position.set(sx, sy, sz);
  controller.yaw = Math.atan2(-(lookX - sx), -(lookZ - sz));
  controller.pitch = -0.24;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({
    type: 'PLAYER_MOVE',
    playerId: transport.localPlayerId,
    x: sx,
    y: sy,
    z: sz,
    yaw: controller.yaw,
    pitch: controller.pitch,
  });
} else if (searchParams.get('spawn') === 'uesc_base' || searchParams.get('spawn') === 'uesc_pinwheel') {
  // Dramatic SW hero ground-level view inside the SW perimeter apron looking NE up at the colossal 3-pronged Pinwheel!
  const sx = UESC_BASE_CENTER_X - 64;
  const sz = UESC_BASE_CENTER_Z + 71;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -0.82;
  controller.pitch = 0.16;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  // Disable aggression in pure architectural showcase mode so player can walk freely around & under the Pinwheel wings
  if (searchParams.get('spawn') === 'uesc_pinwheel') {
    transport.sendCommand({ type: 'SET_DEV_SANDBOX_CONFIG', playerId: transport.localPlayerId, enemyAggression: false });
  }
} else if (searchParams.get('spawn') === 'uesc_fence') {
  // Approach right outside the continuous South UESC armored perimeter fence looking through the slight-gray glass at the Pinwheel!
  const sx = UESC_BASE_CENTER_X - 34;
  const sz = UESC_BASE_CENTER_Z + 103;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -0.34;
  controller.pitch = 0.08;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  transport.sendCommand({ type: 'SET_DEV_SANDBOX_CONFIG', playerId: transport.localPlayerId, enemyAggression: false });
} else if (searchParams.get('spawn') === 'uesc_gate') {
  // Approach directly outside the centered South UESC Armored Blast Door flanked by continuous armored glass walls!
  const sx = UESC_BASE_CENTER_X + 1;
  const sz = UESC_BASE_CENTER_Z + 102;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0;
  controller.pitch = 0.08;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  transport.sendCommand({ type: 'SET_DEV_SANDBOX_CONFIG', playerId: transport.localPlayerId, enemyAggression: false });
} else if (searchParams.get('spawn') === 'uesc_cranes') {
  // Looking ENE from beneath the paired matte-grey Cargo-Lift Column Poles up toward the Central Spire & blue/lime cables
  const sx = UESC_BASE_CENTER_X - 57.5;
  const sz = UESC_BASE_CENTER_Z - 2.5;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.25;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: 0.28 });
} else if (searchParams.get('spawn') === 'uesc_spire') {
  // Close-up inside the South Cable-Trench Canyon looking north straight into the S-03 clamp & Central Spire Complex!
  const sx = UESC_BASE_CENTER_X - 1.8;
  const sz = UESC_BASE_CENTER_Z + 6;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.12;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: 0.08 });
} else if (searchParams.get('spawn') === 'uesc_corridor') {
  // Close-up inside the West Overgrown Gantry Corridor looking at the yellow 'A' door, RDR boom & hanging cables!
  const sx = UESC_BASE_CENTER_X - 18.8;
  const sz = UESC_BASE_CENTER_Z - 10;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.28;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: 0.12 });
} else if (searchParams.get('spawn') === 'uesc_drn') {
  // Elevated view right on the Main Signal-Orange Catwalk Spine looking NE at the '2 // DRN STN' building, upper stairs, catwalks & lower buildings!
  const sx = UESC_BASE_CENTER_X + 48;
  const sz = UESC_BASE_CENTER_Z + 37;
  const sy = 3.6 + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -0.34;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: 0.04 });
} else if (searchParams.get('spawn') === 'titan_forest') {
  // Open sunlit mossy glade inside the expanded 550m x 730m Ancient Titan Forest cathedral canopy!
  const sx = 50;
  const sz = 510;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = Math.PI + 0.15;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: 0.14 });
} else if (searchParams.get('spawn') === 'titan_cliff') {
  // Perched right on the elevated southern cliff rim overlooking the 32-tree Titan Forest canopy!
  const sx = 75;
  const sz = 920;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.12;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: -0.1 });
} else if (searchParams.get('spawn') === 'cliff_escarpment') {
  // Unobstructed lowland clearing facing straight West at the monumental ~60m sheer Western Highland Escarpment wall (-170, 0)
  const sx = -338;
  const sz = -60;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 1.54;
  controller.pitch = 0.2;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'spire_cliffs') {
  // Standing directly atop the elevated walkable natural limestone canyon skybridge (cb_central_1, y=63.85m, -170, 0)
  const sx = -522;
  const sz = -27;
  const sy = 63.85 + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.85;
  controller.pitch = -0.1;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'cliff_waterfall') {
  // Elevated highland canyon shore (~25m) among electric-blue starburst palms (-170, 0)
  const sx = -554;
  const sz = -21;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = Math.PI * 0.5;
  controller.pitch = 0.22;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'maze_west') {
  // Elevated SW Crimson-Overgrown Maze Cliffs highland overlook gazing across the new SW canyon, skybridge, monolith spires & Red Forest trees!
  const sx = -828;
  const sz = 165;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.35;
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'maze_bridges') {
  // Elevated western Maze Cliffs canyon rim gazing across anchored skybridge cb_west_1 spanning the 38m deep gorge
  const sx = -826;
  const sz = 14;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.88;
  controller.pitch = -0.10;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'blue_crater') {
  // Standing right on the front lip of the cantilevered Eastern Shale Overhang (y=37.5m) overlooking the deeply sunken -6.0m Blue Crater Lake & 60m walls
  const sx = -1049;
  const sz = -82;
  const sy = 37.5 + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 2.04;
  controller.pitch = -0.34;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'blue_crater_coral') {
  // Standing on the upper Eastern Dried-Coral Highland Shale Terrace (y=67.3m)
  const sx = -990;
  const sz = -66;
  const sy = 67.3 + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 1.72;
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'red_bamboo') {
  // Open lowland Crimson River bank in flat Red Bamboo Fields (-170, 0)
  const sx = -340;
  const sz = 180;
  const sy = Math.max(getTerrainHeight(sx, sz), 2.2) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 2.22;
  controller.pitch = 0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'stalk_strider') {
  // Direct Red Bamboo Forest ambush showcase: places Runner ~25m facing a camouflaged Stalk-Strider among real Red Bamboo!
  const worldStalkers = Object.values(transport.getWorldState().stalkStriders ?? {});
  let focus = worldStalkers[0];
  let bestD = Infinity;
  for (const st of worldStalkers) {
    const d = Math.hypot(st.x - -365, st.z - 200);
    if (d < bestD) {
      bestD = d;
      focus = st;
    }
  }
  const tx = focus?.x ?? -365;
  const tz = focus?.z ?? 200;
  const sx = tx + 21;
  const sz = tz - 15;
  const sy = Math.max(getTerrainHeight(sx, sz), 2.2) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = Math.atan2(-(tx - sx), -(tz - sz));
  controller.pitch = 0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (
  searchParams.get('spawn') === 'dune_weaver' ||
  searchParams.get('spawn') === 'dune_weaver_dune' ||
  searchParams.get('spawn') === 'dune_weaver_rocky'
) {
  // Desert Dune-Weaver ambush preview: places Runner ~13.5m away facing a biome-matched camouflaged trapdoor den!
  const spawnKey = searchParams.get('spawn');
  const targetBiome = spawnKey === 'dune_weaver_rocky' ? 'rocky_desert' : 'dune_desert';
  const anchorX = targetBiome === 'rocky_desert' ? 498 : -518;
  const anchorZ = targetBiome === 'rocky_desert' ? 578 : -445;
  const worldWeavers = Object.values(transport.getWorldState().duneWeavers ?? {}).filter((w) => w.biome === targetBiome);
  let focus = worldWeavers[0];
  let bestD = Infinity;
  for (const w of worldWeavers) {
    const d = Math.hypot(w.homeX - anchorX, w.homeZ - anchorZ);
    if (d < bestD) {
      bestD = d;
      focus = w;
    }
  }
  const tx = focus?.homeX ?? anchorX;
  const tz = focus?.homeZ ?? anchorZ;
  // Stand ~13.5m in front of the hinged trapdoor mouth (+denYaw) so peeking Bio-Teal eyes & webs face the camera cleanly!
  const frontYaw = focus?.denYaw ?? 0;
  const sx = tx + Math.sin(frontYaw) * 13.5;
  const sz = tz + Math.cos(frontYaw) * 13.5;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = Math.atan2(-(tx - sx), -(tz - sz));
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'red_forest') {
  // Elevated Crimson Red Forest highland plateau overlook (-170, 0)
  const sx = -526;
  const sz = 510;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.25;
  controller.pitch = -0.1;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'lake_forest') {
  // Elevated southern rocky promontory overlooking the expanded Jade Lake Forest & enlarged 330m Jade Lake!
  const sx = -336;
  const sz = 886;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.08;
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'coral_coast') {
  // High unobstructed summit of southern coastal headland framing the FULL 50m Mossy Waterfall Stone Arch (left),
  // coral-free golden sandy blue-palm islands & turquoise reef channels (center), flared anvil sea-stacks & surrounding rock spires!
  const sx = 414;
  const sz = -278;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.54;
  controller.pitch = -0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'spire_coast_se') {
  // Elevated SE Spire Coast mossy bluff overlook gazing NW across the dramatic coastal rock spires, sweeping overhead stone rib-arches,
  // coastal sea-arch, coral-free golden beaches & distant 50m Waterfall Stone Arch!
  const sx = 548;
  const sz = -104;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.72;
  controller.pitch = 0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'spire_coast_nw') {
  // NW Spire Coast rock-spire corridor gazing SE past the towering terraced spires, sweeping overhead stone ribs & 44m NW Arch Waterfall!
  const sx = 148;
  const sz = -418;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -0.25;
  controller.pitch = 0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dcon' || searchParams.get('spawn') === 'dcon_launch') {
  // Unobstructed hero vantage on the open NW viewing plaza (~34m from rocket center) framing the entire
  // 20m x 20m DCON-01 launch pad, twin DCON-01 fascias, 3 colossal 2.5x gantry towers & towering 44m Marathon rocket!
  const sx = -12.0;
  const sz = -54.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -2.56;
  controller.pitch = 0.42;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  if (searchParams.get('spawn') === 'dcon_launch') {
    const p = transport.getWorldState().players[transport.localPlayerId];
    if (p) {
      p.inventory.orb_hull_plate = Math.max(p.inventory.orb_hull_plate ?? 0, 5);
      transport.sendCommand({
        type: 'SUBMIT_ORBITAL_PART',
        playerId: transport.localPlayerId,
        itemId: 'orb_hull_plate',
        amount: 5,
      });
    }
  }
} else if (searchParams.get('spawn') === 'isotope') {
  // Stands ~8m SE of the Pure Isotope Ore deposit at (-192, -184) facing straight NW at the glowing radioactive deposit!
  const sx = -186.0;
  const sz = -178.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.78;
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'coral_ocean') {
  // Outer golden sandy palm cay facing straight NE out across the endless turquoise ocean & distant volcanic horizon peaks past the map edge!
  const sx = 534;
  const sz = -416;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -Math.PI * 0.25;
  controller.pitch = 0.02;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'coral_oil') {
  // Dry golden sandy oil beach summit on Spire Coral Coast (`ci_01`) framing all 4 tightly clustered foreground Crude Oil fissures + the 5th across the sandbar!
  const sx = 366;
  const sz = -359;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.78;
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'rocky_oil') {
  // Sunlit pale-sand bank in shifted Southeast Rocky Desert (+195, +240)
  const sx = 481;
  const sz = 646;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.24;
  controller.pitch = -0.1;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dune_forest') {
  // Unobstructed elevated rocky terrace overlook in shifted Dune Forest (-155, -170)
  const sx = -3;
  const sz = -472;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -2.18;
  controller.pitch = -0.19;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dune_coast') {
  // Open sunlit wind-swept coastal sand dunes bordering Coral Coast (-155, -170)
  const sx = 129;
  const sz = -408;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 1.24;
  controller.pitch = -0.02;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dune_north') {
  // Elevated rocky terrace in the newly expanded northern Dune Forest corridor gazing ENE over dry washes, apricot/emerald canopy & Spire Coast NW!
  const sx = 68;
  const sz = -785;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.15;
  controller.pitch = -0.1;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dune_desert') {
  // Elevated foreground terracotta sandstone ledge in shifted Dune Desert (-170, -140)
  const sx = -472;
  const sz = -452;
  const sy = getTerrainHeight(sx, sz) + 1.6 + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.72;
  controller.pitch = -0.05;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dune_nw') {
  // Expanded NW Terracotta Dune Desert frontier vista looking across arch-mesas, sandstone outcrops & NW outer rim!
  const sx = -910;
  const sz = -720;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.85;
  controller.pitch = -0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'dune_arches') {
  // Deep outer-NW open terracotta sand dune crest (-170, -140)
  const sx = -588;
  const sz = -602;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.78;
  controller.pitch = 0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_ravine') {
  // Winding wet dark basalt trail inside Crimson Fungal Ravine gazing NNW at glowing red fungal grass,
  // white micro-spore flecks, dark brambles, towering white-and-crimson fungal spire groves & wet black basalt monolith!
  const sx = -238;
  const sz = -700;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.24;
  controller.pitch = 0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_spire') {
  // Red-fungus-infected BIO-09 Toxic Spore-Chimney (`spire_fungal_01` at -154, -560) right past Spawn Entry Canyon exit!
  const sx = -148;
  const sz = -549;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.50;
  controller.pitch = 0.08;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_north') {
  // Northern Crimson Fungal Ravine trail overlook gazing ENE across fungal spires toward UESC Sector 07!
  const sx = -158;
  const sz = -1148;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.18;
  controller.pitch = 0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_canyon_entry') {
  // Southern mouth of the dangerous Spawn Entry Canyon approaching NNW from Emerald Landing Valley!
  const sx = -96;
  const sz = -268;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.38;
  controller.pitch = 0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_dune_valley') {
  // Sunlit Dune Forest pale-sand wash (`zWash4`) gazing WNW straight into the towering craggy cliff & single Scary Valley Entrance!
  const sx = 24;
  const sz = -856;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.98;
  controller.pitch = -0.02;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_desert_cliff') {
  // Eastern edge of sunny Terracotta Dune Desert gazing NE straight at the towering dark craggy border cliff!
  const sx = -480;
  const sz = -700;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -0.88;
  controller.pitch = 0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'fungal_west_canyon') {
  // Deep inside the shadowed Western Border Canyon immediately NE of the Dune Desert border cliff!
  const sx = -380;
  const sz = -784;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.7;
  controller.pitch = 0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'tick_nest' || searchParams.get('spawn') === 'tick_forest_edge') {
  // Live Crimson Tick Brood Nest biome showcase (Spawn Entry Canyon or Eastern Dune Forest frontier edge!)
  const spKey = searchParams.get('spawn');
  const wantZone = spKey === 'tick_forest_edge' ? 'dune_forest_edge' : 'spawn_entry';
  const anchorX = wantZone === 'dune_forest_edge' ? -56 : -106;
  const anchorZ = wantZone === 'dune_forest_edge' ? -908 : -296;
  const allNests = Object.values(transport.getWorldState().tickNests ?? {}).filter((n) => n.zone === wantZone);
  let focus = allNests[0];
  let bestD = Infinity;
  for (const n of allNests) {
    const d = Math.hypot(n.x - anchorX, n.z - anchorZ);
    if (d < bestD) {
      bestD = d;
      focus = n;
    }
  }
  const tx = focus?.x ?? anchorX;
  const tz = focus?.z ?? anchorZ;
  const ty = focus?.y ?? getTerrainHeight(tx, tz);
  // Stand ~15.5m out along the nest's approach direction (inside 24m detect range!) looking straight at the glowing brood sacs!
  const approachYaw = focus ? focus.yaw : 0;
  const sx = tx + Math.sin(approachYaw) * 15.5;
  const sz = tz + Math.cos(approachYaw) * 15.5;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = Math.atan2(-(tx - sx), -(tz - sz));
  controller.pitch = Math.max(-0.28, Math.min(0.25, Math.atan2(ty + 0.65 - sy, 15.5)));
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({
    type: 'PLAYER_MOVE',
    playerId: transport.localPlayerId,
    x: sx,
    y: sy,
    z: sz,
    yaw: controller.yaw,
    pitch: controller.pitch,
  });
  if (searchParams.get('aggro') === '1' && defaultGameMode === 'sandbox') {
    transport.sendCommand({
      type: 'SET_DEV_SANDBOX_CONFIG',
      playerId: transport.localPlayerId,
      enemyAggression: true,
    });
  }
} else if (searchParams.get('spawn') === 'rocky_desert') {
  // Dry sunlit pale cream-blush sandy riverbank in shifted Southeast Rocky Desert (+195, +240)
  const sx = 453;
  const sz = 608;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.86;
  controller.pitch = -0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'rocky_confluence') {
  // Elevated dry rocky sandy terrace overlooking the 3-stream Rocky Desert confluence sweeping east behind Blighted Marsh!
  const sx = 745;
  const sz = 765;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -1.45;
  controller.pitch = -0.1;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'rocky_estuary') {
  // Pale-sand riverbank overlook framing the widening Rocky Desert river estuary emptying past Spire Coast SE Wing into the turquoise Coral Coast ocean!
  const sx = 1255;
  const sz = -330;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = -0.06;
  controller.pitch = -0.08;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
} else if (searchParams.get('spawn') === 'skirmish' && defaultGameMode === 'sandbox') {
  // Phase 1–2 War Effort Dev Arena: belt-fed DT-01 Kinetic Auto-Turret, RD-01 Radar Tower, friendly vs. UESC combat & 50% Salvage Box!
  const sx = 9.0;
  const sz = 18.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.05;
  controller.pitch = -0.14;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  // Place fortified wall, powered & belt-fed DT-01 Auto-Turret, powered RD-01 Radar Tower, and a dropped Salvage Box
  transport.sendCommand({ type: 'PLACE_STRUCTURE', playerId: transport.localPlayerId, structureType: 'wall', gx: 4, gz: 4, level: 0, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 8, gz: 8, dir: 0 });
  transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: 8, gz: 8, item: 'fuel_biocell', amount: 10 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole', gx: 6, gz: 7, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'turret_kinetic', gx: 3, gz: 5, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'radar_tower', gx: 9, gz: 4, dir: 0 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 8, fromGz: 8, toGx: 6, toGz: 7 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 6, fromGz: 7, toGx: 3, toGz: 5 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 6, fromGz: 7, toGx: 9, toGz: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 3, gz: 5, item: 'ammo_pulse', amount: 40 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 6, gz: 6, dir: 0 });
  transport.sendCommand({ type: 'DAMAGE_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 6, damage: 999 });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'trooper', teamId: 'player', x: 5.0, z: 7.0, guardLabel: 'ForgeGuard Squad Alpha' });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'heavy_trooper', teamId: 'uesc', x: 4.5, z: -8.0, isRaider: true, guardLabel: 'UESC Phalanx Vanguard' });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'trooper', teamId: 'uesc', x: 8.5, z: -7.0, isRaider: true, guardLabel: 'UESC Raid Squad' });
} else if (searchParams.get('spawn') === 'uesc_war' && defaultGameMode === 'sandbox') {
  // Phase 3 UESC Sector 07 War Preview: stands on the southern approach just outside turret range looking straight at HQ-07 Command Core,
  // flanking PR-07 Power Relays, perimeter turrets, and triggers 1 slow northern UESC node expansion!
  const sx = 24.0;
  const sz = -548.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.0;
  controller.pitch = -0.05;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  transport.sendCommand({ type: 'TRIGGER_UESC_STEP', playerId: transport.localPlayerId, action: 'expand' });
} else if (searchParams.get('spawn') === 'army_bay' && defaultGameMode === 'sandbox') {
  // Phase 4 Army Bay Dev Preview: UF-01 Unit Fabricator Bay actively 3D-printing an SB-05 Walker + friendly robot squad!
  const sx = 13.0;
  const sz = 25.5;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.0;
  controller.pitch = -0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  // Clear foreground trees in the bay yard so the open glowing Acid-Lime hangar portal is completely unobstructed
  const baySt = transport.getWorldState();
  for (const [fid, fl] of Object.entries(baySt.flora)) {
    if (Math.hypot(fl.x - 13, fl.z - 16) < 15) delete baySt.flora[fid];
  }
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'unit_fabricator', gx: 8, gz: 8, dir: 2 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 12, gz: 6, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 15, gz: 6, dir: 0 });
  transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: 12, gz: 6, item: 'fuel_biocell', amount: 10 });
  transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: 15, gz: 6, item: 'fuel_biocell', amount: 10 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole', gx: 11, gz: 8, dir: 0 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 12, fromGz: 6, toGx: 11, toGz: 8 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 15, fromGz: 6, toGx: 11, toGz: 8 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 8, toGx: 8, toGz: 8 });
  // Stock UF-01 with Siege Breacher Walker blueprint & ingredients and step mid-way so live 3D welding animation plays immediately!
  transport.sendCommand({ type: 'SET_UNIT_BLUEPRINT', playerId: transport.localPlayerId, gx: 8, gz: 8, unitKind: 'siege_walker' });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 8, gz: 8, item: 'part_heavy_frame', amount: 8 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 8, gz: 8, item: 'part_servo_motor', amount: 16 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 8, gz: 8, item: 'ord_cluster', amount: 12 });
  for (let i = 0; i < 42; i++) transport.step(0.25);
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'spider_bot', teamId: 'player', x: 5.5, z: 20.5, guardLabel: 'SK-01 Recon Skitter' });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'trooper', teamId: 'player', x: 19.5, z: 20.5, guardLabel: 'FG-02 ForgeGuard Strider' });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'apex_mech', teamId: 'player', x: 23.0, z: 18.0, guardLabel: 'AM-08 Compiler Apex Mech' });
} else if (searchParams.get('spawn') === 'artillery_range' && defaultGameMode === 'sandbox') {
  // Phase 5 Artillery Dev Preview: powered, loaded HT-155 Heavy Artillery Battery + RD-01 Radar Tower + live opening barrage!
  const sx = 17.5;
  const sz = 18.5;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.16;
  controller.pitch = 0.05;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'artillery_battery', gx: 6, gz: 0, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'radar_tower', gx: 12, gz: 4, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 10, gz: 9, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 13, gz: 9, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: 16, gz: 9, dir: 0 });
  transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: 10, gz: 9, item: 'fuel_biocell', amount: 15 });
  transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: 13, gz: 9, item: 'fuel_biocell', amount: 15 });
  transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: 16, gz: 9, item: 'fuel_biocell', amount: 15 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole_mk2', gx: 11, gz: 5, dir: 0 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 10, fromGz: 9, toGx: 11, toGz: 5 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 13, fromGz: 9, toGx: 11, toGz: 5 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 16, fromGz: 9, toGx: 11, toGz: 5 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 5, toGx: 6, toGz: 0 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 5, toGx: 12, toGz: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'ord_cluster', amount: 12 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'ord_breach_chg', amount: 12 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'ord_emp_chg', amount: 8 });
  // Trigger a UESC Forward Outpost & fire a live opening barrage 135m north so shells visibly arc across the sky!
  transport.sendCommand({ type: 'TRIGGER_UESC_STEP', playerId: transport.localPlayerId, action: 'expand' });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'heavy_trooper', teamId: 'uesc', x: 8, z: -125, guardLabel: 'Artillery Range Target' });
  transport.sendCommand({ type: 'SPAWN_COMBAT_UNIT', playerId: transport.localPlayerId, kind: 'trooper', teamId: 'uesc', x: 12, z: -128, guardLabel: 'Artillery Range Target' });
  transport.sendCommand({ type: 'ORDER_ARTILLERY_STRIKE', playerId: transport.localPlayerId, targetX: 10, targetZ: -126, salvoCount: 4 });
} else if (searchParams.get('spawn') === 'missile_silo' && defaultGameMode === 'sandbox') {
  // Phase 6 Strategic Missile Silo & CIWS-01 Dev Preview: powered, fueled, armed MS-01 Silo + CIWS-01 + RD-01 Radar!
  const sx = 18.5;
  const sz = 20.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.22;
  controller.pitch = 0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'missile_silo', gx: 6, gz: 0, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'point_defense', gx: 8, gz: 6, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'radar_tower', gx: 12, gz: 4, dir: 0 });
  const burnerTiles = [[10, 9], [13, 9], [16, 9], [19, 9], [22, 9]];
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole_mk3', gx: 11, gz: 5, dir: 0 });
  for (const [bgx, bgz] of burnerTiles) {
    transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: bgx, gz: bgz, dir: 0 });
    transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: bgx, gz: bgz, item: 'fuel_biocell', amount: 8 });
    transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: bgx, fromGz: bgz, toGx: 11, toGz: 5 });
  }
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 5, toGx: 6, toGz: 0 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 5, toGx: 8, toGz: 6 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 5, toGx: 12, toGz: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 8, gz: 6, item: 'ammo_smart', amount: 100 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'pkg_rocket_fuel', amount: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'part_heavy_frame', amount: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'elec_compute', amount: 2 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'ord_cluster', amount: 8 });
  // Fast-forward 10.5s of silo assembly so MS-01 starts fully ARMED and ready to launch at UESC Sector 07!
  for (let i = 0; i < 45; i++) transport.step(0.25);
} else if (searchParams.get('spawn') === 'missile_launch' && defaultGameMode === 'sandbox') {
  // Live Subterranean MS-01 Slow Heavy Blast-Door Opening + New Marathon MIDA-01 Liftoff + Hostile UESC Arc Preview!
  const sx = 10.5;
  const sz = -10.5;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT + 3.2;
  controller.position.set(sx, sy, sz);
  controller.yaw = 2.74; // looking SE directly down onto the chevron ramp, opening twin blast doors & northern sky arc!
  controller.pitch = -0.06;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  const mSt = transport.getWorldState();
  for (const [fid, fl] of Object.entries(mSt.flora)) {
    if (Math.hypot(fl.x - 16, fl.z - 2) < 26) delete mSt.flora[fid];
  }
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'missile_silo', gx: 6, gz: 0, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole_mk3', gx: 11, gz: 5, dir: 0 });
  for (const [bgx, bgz] of [[10, 9], [13, 9], [16, 9], [19, 9]]) {
    transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: bgx, gz: bgz, dir: 0 });
    transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: bgx, gz: bgz, item: 'fuel_biocell', amount: 8 });
    transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: bgx, fromGz: bgz, toGx: 11, toGz: 5 });
  }
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 5, toGx: 6, toGz: 0 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'pkg_rocket_fuel', amount: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'part_heavy_frame', amount: 4 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'elec_compute', amount: 2 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 6, gz: 0, item: 'ord_cluster', amount: 8 });
  for (let i = 0; i < 45; i++) transport.step(0.25);
  // Launch friendly MIDA-01 HE ICBM eastward/southward so the entire slow hatch opening -> vertical liftoff -> sky arc stays in camera view!
  transport.sendCommand({ type: 'LAUNCH_MISSILE', playerId: transport.localPlayerId, targetX: 175, targetZ: 195 });
  // Also spawn a crossing hostile UESC missile in mid-flight across the distant sky so both Marathon missile designs can be seen live!
  mSt.strategicMissiles.push({
    id: 'preview_uesc_arc_1',
    teamId: 'uesc',
    warheadType: 'he',
    startX: 210,
    startY: 16,
    startZ: 120,
    targetX: -55,
    targetY: getTerrainHeight(-55, 195),
    targetZ: 195,
    peakHeightM: 108,
    elapsedSec: 1.6,
    flightDurationSec: 9.5,
    x: 165,
    y: 52,
    z: 132,
    splashRadius: 24,
    unitDamage: 400,
    buildingDamage: 800,
    interceptHp: 14,
    color: '#ff2255',
  });
} else if (searchParams.get('spawn') === 'ciws_range' && defaultGameMode === 'sandbox') {
  // CIWS-01 Air-Defense Live Intercept Preview: powered CIWS-01 engaging incoming hostile UESC missiles & shells!
  const sx = 20.5;
  const sz = 23.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.34;
  controller.pitch = 0.32;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'point_defense', gx: 8, gz: 6, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole_mk2', gx: 11, gz: 6, dir: 0 });
  for (const [bgx, bgz] of [[12, 8], [15, 8]]) {
    transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'biomass_burner', gx: bgx, gz: bgz, dir: 0 });
    transport.sendCommand({ type: 'ADD_FUEL', playerId: transport.localPlayerId, gx: bgx, gz: bgz, item: 'fuel_biocell', amount: 8 });
    transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: bgx, fromGz: bgz, toGx: 11, toGz: 6 });
  }
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: 11, fromGz: 6, toGx: 8, toGz: 6 });
  transport.sendCommand({ type: 'INSERT_INTO_BUILDING', playerId: transport.localPlayerId, gx: 8, gz: 6, item: 'ammo_smart', amount: 150 });
  transport.step(0.1);
  // Queue a staggered hostile UESC strategic missile + 3 artillery shells diving into the 85m CIWS dome!
  const st = transport.getWorldState();
  st.strategicMissiles.push({
    id: 'ciws_preview_missile_1',
    teamId: 'uesc',
    warheadType: 'he',
    startX: -120,
    startY: 12,
    startZ: -160,
    targetX: 18,
    targetY: 0,
    targetZ: 14,
    peakHeightM: 92,
    elapsedSec: 3.1,
    flightDurationSec: 7.5,
    x: -42,
    y: 78,
    z: -56,
    splashRadius: 24,
    unitDamage: 400,
    buildingDamage: 800,
    interceptHp: 14,
    color: '#ff2255',
  });
  for (let si = 0; si < 3; si++) {
    st.artilleryShells.push({
      id: `ciws_preview_shell_${si + 1}`,
      teamId: 'uesc',
      ammoItemId: 'ord_breach_chg',
      startX: -65 + si * 28,
      startY: 8,
      startZ: -140,
      targetX: 14 + si * 4,
      targetY: 0,
      targetZ: 12,
      peakHeightM: 76,
      elapsedSec: 1.9 - si * 0.55,
      flightDurationSec: 6.2,
      x: -36 + si * 18,
      y: 52,
      z: -74 - si * 12,
      splashRadius: 12,
      unitDamage: 120,
      buildingDamage: 200,
      interceptHp: 6,
      color: '#ff2255',
    });
  }
} else if (searchParams.get('spawn') === 'shield_test' && defaultGameMode === 'sandbox') {
  // SG-01 Shield Generator Live Showcase: powered dome protecting factory buildings with UESC troopers firing at the shell!
  const sgGx = 22;
  const sgGz = 8;
  const sx = 54.0;
  const sz = 44.0;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.position.set(sx, sy, sz);
  controller.yaw = 0.25;
  controller.pitch = 0.04;
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({ type: 'PLAYER_MOVE', playerId: transport.localPlayerId, x: sx, y: sy, z: sz, yaw: controller.yaw, pitch: controller.pitch });
  const st = transport.getWorldState();
  for (const [fid, fl] of Object.entries(st.flora)) {
    if (Math.hypot(fl.x - (sgGx * 2 + 3), fl.z - (sgGz * 2 + 3)) < 26) delete st.flora[fid];
  }
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'shield_generator', gx: sgGx, gz: sgGz, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'smelter', gx: sgGx + 5, gz: sgGz + 1, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'constructor', gx: sgGx - 4, gz: sgGz + 1, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'power_pole_mk2', gx: sgGx + 2, gz: sgGz + 6, dir: 0 });
  transport.sendCommand({ type: 'PLACE_BUILDING', playerId: transport.localPlayerId, buildingType: 'fuel_generator', gx: sgGx + 6, gz: sgGz + 6, dir: 0 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: sgGx + 6, fromGz: sgGz + 6, toGx: sgGx + 2, toGz: sgGz + 6 });
  transport.sendCommand({ type: 'CONNECT_POWER', playerId: transport.localPlayerId, fromGx: sgGx + 2, fromGz: sgGz + 6, toGx: sgGx, toGz: sgGz });
  const fg = st.buildings[tileKey(sgGx + 6, sgGz + 6)];
  if (fg) fg.fluidBuffers.fld_hyperfuel = 50;
  // Tune to 26m dome and step simulation so dome is fully deployed on frame 1!
  transport.sendCommand({ type: 'SET_SHIELD_RADIUS', playerId: transport.localPlayerId, gx: sgGx, gz: sgGz, radiusM: 26 });
  for (let i = 0; i < 40; i++) transport.step(0.1);
  // Spawn 2 UESC raiders outside the 26m dome firing on the protected factory!
  transport.sendCommand({
    type: 'SPAWN_COMBAT_UNIT',
    playerId: transport.localPlayerId,
    kind: 'trooper',
    teamId: 'uesc',
    x: 47,
    z: -16,
    isRaider: true,
    guardLabel: 'UESC RAID TEST 01',
  });
  transport.sendCommand({
    type: 'SPAWN_COMBAT_UNIT',
    playerId: transport.localPlayerId,
    kind: 'trooper',
    teamId: 'uesc',
    x: 56,
    z: -12,
    isRaider: true,
    guardLabel: 'UESC RAID TEST 02',
  });
} else if (searchParams.get('spawn') === 'train_yard' && defaultGameMode === 'sandbox') {
  // TR-00 / TS-01 / TR-01..03 Maglev Unirail Showcase (glass-flat western starter meadow):
  // Full-scale TS-01 Freight Station with seamlessly snapped TR-00 ground rail + curved viaduct
  // and a magnetically coupled 3-car consist (TR-01 Locomotive + TR-02 Solid Cargo + TR-03 Liquid Tanker)!
  const stGx = -19;
  const stGz = -6;
  const yardState = transport.getWorldState();
  for (const [fId, f] of Object.entries(yardState.flora)) {
    if (f.x >= -56 && f.x <= 18 && f.z >= -60 && f.z <= 75) {
      delete yardState.flora[fId];
    }
  }
  const stBaseY = getTerrainHeight(stGx * TILE_SIZE, stGz * TILE_SIZE);
  transport.sendCommand({
    type: 'PLACE_BUILDING',
    playerId: transport.localPlayerId,
    buildingType: 'train_station',
    gx: stGx,
    gz: stGz,
    dir: 0,
    baseYOverride: stBaseY,
  });
  const builtIn = computeStationBuiltInRail(
    transport.getWorldState(),
    stGx,
    stGz,
    0,
    tileKey(stGx, stGz),
    'player',
    stBaseY
  );
  // North ground rail extending cleanly from station north end (start -> -Z)
  transport.sendCommand({
    type: 'PLACE_RAIL_SEGMENT',
    playerId: transport.localPlayerId,
    startX: builtIn.startX,
    startY: builtIn.startY,
    startZ: builtIn.startZ,
    startTx: 0,
    startTz: -1,
    endX: builtIn.startX,
    endY: getTerrainHeight(builtIn.startX, builtIn.startZ - 32),
    endZ: builtIn.startZ - 32,
    endTx: 0,
    endTz: -1,
    style: 'ground',
  });
  // South ground rail extending cleanly from station south end (end -> +Z)
  const southMidZ = builtIn.endZ + 22;
  const southMidY = getTerrainHeight(builtIn.endX, southMidZ);
  transport.sendCommand({
    type: 'PLACE_RAIL_SEGMENT',
    playerId: transport.localPlayerId,
    startX: builtIn.endX,
    startY: builtIn.endY,
    startZ: builtIn.endZ,
    startTx: 0,
    startTz: 1,
    endX: builtIn.endX,
    endY: southMidY,
    endZ: southMidZ,
    endTx: 0,
    endTz: 1,
    style: 'ground',
  });
  // Sweeping elevated TR-00 curved viaduct continuing off the south ground rail curving east (+X)
  const curveEndX = builtIn.endX + 28;
  const curveEndZ = southMidZ + 26;
  const curveEndY = getTerrainHeight(curveEndX, curveEndZ);
  transport.sendCommand({
    type: 'PLACE_RAIL_SEGMENT',
    playerId: transport.localPlayerId,
    startX: builtIn.endX,
    startY: southMidY,
    startZ: southMidZ,
    startTx: 0,
    startTz: 1,
    endX: curveEndX,
    endY: curveEndY,
    endZ: curveEndZ,
    endTx: 1,
    endTz: 0,
    style: 'viaduct',
  });
  // Place STATION-02 (UNLOAD) snapped seamlessly onto the east end of the curved viaduct (rotated 90° — proves direction-agnostic routing!)
  const st2Snap = resolveStationRailSnap(
    transport.getWorldState(),
    Math.round(curveEndX / TILE_SIZE),
    Math.round(curveEndZ / TILE_SIZE),
    3
  );
  let st2Key: string | null = null;
  if (st2Snap.snapped) {
    const curS = transport.getWorldState();
    for (const [fId, f] of Object.entries(curS.flora)) {
      if (
        f.x >= st2Snap.gx * TILE_SIZE - 12 &&
        f.x <= st2Snap.gx * TILE_SIZE + 36 &&
        f.z >= st2Snap.gz * TILE_SIZE - 16 &&
        f.z <= st2Snap.gz * TILE_SIZE + 28
      ) {
        delete curS.flora[fId];
      }
    }
    const st2Res = transport.sendCommand({
      type: 'PLACE_BUILDING',
      playerId: transport.localPlayerId,
      buildingType: 'train_station',
      gx: st2Snap.gx,
      gz: st2Snap.gz,
      dir: st2Snap.dir,
      baseYOverride: st2Snap.baseYOverride,
    });
    if (st2Res.ok) {
      st2Key = tileKey(st2Snap.gx, st2Snap.gz);
      transport.sendCommand({
        type: 'SET_STATION_CONFIG',
        playerId: transport.localPlayerId,
        gx: st2Snap.gx,
        gz: st2Snap.gz,
        stationName: 'REFINERY-UNLOAD-02',
        transferMode: 'unload',
      });
      const st2Rail = (transport.getWorldState().railSegments ?? []).find((r) => r.stationKey === st2Key);
      if (st2Rail) {
        const farEndIsEnd =
          Math.hypot(st2Rail.endX - curveEndX, st2Rail.endZ - curveEndZ) >
          Math.hypot(st2Rail.startX - curveEndX, st2Rail.startZ - curveEndZ);
        const fx = farEndIsEnd ? st2Rail.endX : st2Rail.startX;
        const fy = farEndIsEnd ? st2Rail.endY : st2Rail.startY;
        const fz = farEndIsEnd ? st2Rail.endZ : st2Rail.startZ;
        const ftx = farEndIsEnd ? st2Rail.endTx : -st2Rail.startTx;
        const ftz = farEndIsEnd ? st2Rail.endTz : -st2Rail.startTz;
        transport.sendCommand({
          type: 'PLACE_RAIL_SEGMENT',
          playerId: transport.localPlayerId,
          startX: fx,
          startY: fy,
          startZ: fz,
          startTx: ftx,
          startTz: ftz,
          endX: fx + ftx * 24,
          endY: getTerrainHeight(fx + ftx * 24, fz + ftz * 24),
          endZ: fz + ftz * 24,
          endTx: ftx,
          endTz: ftz,
          style: 'ground',
        });
      }
    }
  }
  const st1Key = tileKey(stGx, stGz);
  transport.sendCommand({
    type: 'SET_STATION_CONFIG',
    playerId: transport.localPlayerId,
    gx: stGx,
    gz: stGz,
    stationName: 'IRON-LOAD-01',
    transferMode: 'load',
  });
  const genGx = stGx - 6;
  const genGz = stGz - 1;
  transport.sendCommand({
    type: 'PLACE_BUILDING',
    playerId: transport.localPlayerId,
    buildingType: 'fuel_generator',
    gx: genGx,
    gz: genGz,
    dir: 0,
  });
  transport.sendCommand({
    type: 'CONNECT_POWER',
    playerId: transport.localPlayerId,
    fromGx: genGx,
    fromGz: genGz,
    toGx: stGx,
    toGz: stGz,
  });

  // Connect live Conveyor Belts (Mk.3) & Fluid Pipes (P-04) flush into IRON-LOAD-01's Left IN & Right OUT standardized ports!
  for (const lz of [2, 3]) {
    transport.sendCommand({
      type: 'PLACE_BELT_RUN',
      playerId: transport.localPlayerId,
      beltType: 'belt_mk3',
      segments: [
        { gx: stGx - 3, gz: stGz + lz, dir: 1, entryDir: 3 },
        { gx: stGx - 2, gz: stGz + lz, dir: 1, entryDir: 3 },
        { gx: stGx - 1, gz: stGz + lz, dir: 1, entryDir: 3 },
      ],
    });
    transport.sendCommand({
      type: 'PLACE_BELT_RUN',
      playerId: transport.localPlayerId,
      beltType: 'belt_mk3',
      segments: [
        { gx: stGx + 9, gz: stGz + lz, dir: 1, entryDir: 3 },
        { gx: stGx + 10, gz: stGz + lz, dir: 1, entryDir: 3 },
        { gx: stGx + 11, gz: stGz + lz, dir: 1, entryDir: 3 },
      ],
    });
  }
  for (const lz of [5, 6]) {
    transport.sendCommand({
      type: 'PLACE_PIPE_RUN',
      playerId: transport.localPlayerId,
      segments: [
        { gx: stGx - 3, gz: stGz + lz, dir: 1 },
        { gx: stGx - 2, gz: stGz + lz, dir: 1 },
        { gx: stGx - 1, gz: stGz + lz, dir: 1 },
      ],
    });
    transport.sendCommand({
      type: 'PLACE_PIPE_RUN',
      playerId: transport.localPlayerId,
      segments: [
        { gx: stGx + 9, gz: stGz + lz, dir: 1 },
        { gx: stGx + 10, gz: stGz + lz, dir: 1 },
        { gx: stGx + 11, gz: stGz + lz, dir: 1 },
      ],
    });
  }
  const liveYardState = transport.getWorldState();
  const yardGen = liveYardState.buildings[tileKey(genGx, genGz)];
  if (yardGen) yardGen.fluidBuffers.fld_hyperfuel = 50;
  const st1Bld = liveYardState.buildings[st1Key];
  if (st1Bld) {
    // Seed 24-slot Solid Freight Vault & 2,400 m³ Pressurized Fluid Tank so station storage inventory is immediately rich & live!
    st1Bld.storageSlots[0] = { item: 'ore_ferrite', count: 50 };
    st1Bld.storageSlots[1] = { item: 'ore_ferrite', count: 50 };
    st1Bld.storageSlots[2] = { item: 'ore_ferrite', count: 50 };
    st1Bld.storageSlots[3] = { item: 'part_deimos_plate', count: 50 };
    st1Bld.storageSlots[4] = { item: 'part_deimos_plate', count: 50 };
    st1Bld.storageSlots[5] = { item: 'part_cond_cable', count: 40 };
    st1Bld.fluidBuffers.fld_coolant = 650;
  }

  // Snap TR-02 Solid Cargo Car dead-center inside TS-01 under the overhead loading crane
  const stationMidZ = (builtIn.startZ + builtIn.endZ) * 0.5;
  transport.sendCommand({
    type: 'PLACE_TRAIN_CAR',
    playerId: transport.localPlayerId,
    carType: 'train_solid_car',
    worldX: builtIn.startX,
    worldY: builtIn.startY,
    worldZ: stationMidZ,
    facingSign: 1,
  });
  // Auto-couple TR-01 Locomotive right in front (south/+Z exit of TS-01 onto the joined TR-00 ground rail)
  transport.sendCommand({
    type: 'PLACE_TRAIN_CAR',
    playerId: transport.localPlayerId,
    carType: 'train_locomotive',
    worldX: builtIn.startX,
    worldY: builtIn.startY,
    worldZ: stationMidZ + 10.8,
    facingSign: 1,
  });
  // Auto-couple TR-03 Liquid Tanker Car right behind (north/-Z entrance of TS-01 onto the joined TR-00 rail)
  transport.sendCommand({
    type: 'PLACE_TRAIN_CAR',
    playerId: transport.localPlayerId,
    carType: 'train_liquid_car',
    worldX: builtIn.startX,
    worldY: builtIn.startY,
    worldZ: stationMidZ - 10.8,
    facingSign: 1,
  });
  // Assign TRAIN-01 an active Satisfactory-style automatic delivery schedule: IRON-LOAD-01 -> REFINERY-UNLOAD-02!
  const yardConsist = (transport.getWorldState().trainConsists ?? [])[0];
  if (yardConsist && st2Key) {
    transport.sendCommand({
      type: 'SET_TRAIN_SCHEDULE',
      playerId: transport.localPlayerId,
      consistId: yardConsist.id,
      autopilot: true,
      timetable: [
        { stationKey: st1Key, action: 'station' },
        { stationKey: st2Key, action: 'station' },
      ],
    });
  }
  // Hero 3/4 vantage point right past the meadow clearing looking directly at the locked clamp couplers, TS-01 portal & crane!
  const vx = builtIn.startX + 10.5;
  const vz = builtIn.endZ + 3.2;
  const vy = getTerrainHeight(vx, vz) + PLAYER_EYE_HEIGHT + 0.8;
  controller.position.set(vx, vy, vz);
  controller.yaw = 1.02;
  controller.pitch = -0.04;
  renderer.chunkStreamer.preloadTerrainAround(vx, vz);
  transport.sendCommand({
    type: 'PLAYER_MOVE',
    playerId: transport.localPlayerId,
    x: vx,
    y: vy,
    z: vz,
    yaw: controller.yaw,
    pitch: controller.pitch,
  });
}
worldMap.revealAround(controller.position.x, controller.position.z, undefined, undefined, 0);

let activeTool: ToolSelection = 'interact';
let activeHandItem: HandItemId = 'chisel';
let lastBuildTool: Exclude<ToolSelection, 'interact' | 'dismantle'> = 'belt';
let buildDir: Dir = 0;
let lastBeltPreviewTileKey: string | null = null;
let beltManualRotateTileKey: string | null = null;
let lastBeltPreviewDir: Dir = 0;
let beltDragStart: BeltAnchor | null = null;
let beltCurveFlip: 0 | 1 = 0;
let pipeDragStart: BeltAnchor | null = null;
let pipeCurveFlip: 0 | 1 = 0;
let railDragStart: RailAnchorSnap | null = null;
let railStyleOverride: 'auto' | 'ground' | 'viaduct' = 'auto';
let trainCarFacingSign: 1 | -1 = 1;
let wireStartTile: { gx: number; gz: number } | null = null;
let mousePrimaryHeld = false;
let mineRepeatTimer = 0;
let batonSwingCooldown = 0;
let spikeFireCooldown = 0;
let pulseFireCooldown = 0;
let patchKitCooldown = 0;
let ziplineDeployCooldown = 0;
let dropDrillDeployCooldown = 0;
let clusterThrowCooldown = 0;
let clusterDetonateCooldown = 0;
let jetpackExhaustTimer = 0;
let wasWebbedHud = false;
let spikeReloadState: {
  elapsed: number;
  duration: number;
  boltsToLoad: 1 | 2;
  seatedCount: number;
  seatTimes: number[];
} | null = null;
const MINE_REPEAT_INTERVAL = 0.38; // seconds between continuous mining strikes
const BATON_SWING_COOLDOWN = 0.4; // seconds between Arc Stun Baton melee swings
const SPIKE_FIRE_COOLDOWN = 0.26; // seconds between twin-barrel Spike Bolt shots
const PULSE_FIRE_INTERVAL = 0.13; // ~7.7 rounds/sec MIDA Pulse Rifle automatic cadence
const PATCH_KIT_COOLDOWN = 0.8; // seconds between Bio-Patch Kit applications
const ZIPLINE_DEPLOY_COOLDOWN = 0.45; // seconds between Line-Zipper anchor deployments
const DROP_DRILL_DEPLOY_COOLDOWN = 0.4; // seconds between Drop-Drill Unit deployments
const CLUSTER_THROW_COOLDOWN = 0.42; // seconds between Cluster Charge throws
const CLUSTER_DETONATE_COOLDOWN = 0.48; // seconds between remote detonator pushes
let rmbDownPos: { x: number; y: number } | null = null;

// Hold-to-dismantle state (prevents accidental one-tap destruction on KB/Mouse & Controller)
const DISMANTLE_HOLD_DURATION = 0.65; // seconds required to hold X / LT
let dismantleKeyHeld = false;
let dismantleTargetKey: string | null = null;
let dismantleTargetKind: 'building' | 'structure' | 'zipline' | 'rail' | 'train_car' | null = null;
let dismantleProgress = 0;
let dismantleWaitRelease = false;
let lastSeenDamageTick = -1000;
let lastKnownPlayerHp = 100;
let lastSeenWarAlertTick = -1;

function exitBuildMode(silent = false): void {
  if (activeTool === 'interact') return;
  activeTool = 'interact';
  wireStartTile = null;
  beltDragStart = null;
  beltCurveFlip = 0;
  pipeDragStart = null;
  pipeCurveFlip = 0;
  railDragStart = null;
  railStyleOverride = 'auto';
  lastBeltPreviewTileKey = null;
  beltManualRotateTileKey = null;
  ui.renderHotbar(activeTool);
  renderer.viewmodel.setTool(activeTool);
  renderer.viewmodel.setHandItem(activeHandItem);
  if (!silent) {
    ui.showToast(`Returned to ${HAND_EQUIPMENT_BY_ID[activeHandItem].name}`);
  }
}

function cancelSpikeReload(): void {
  if (!spikeReloadState) return;
  spikeReloadState = null;
  renderer.viewmodel.cancelSpikeReload();
}

function startSpikeReload(): void {
  if (ui.isAnyModalOpen() || activeTool !== 'interact' || activeHandItem !== 'spike_gun' || controller.ridingZipline) {
    return;
  }
  if (spikeReloadState) return;
  const localPlayer = transport.getWorldState().players[transport.localPlayerId];
  const loaded = Math.max(0, Math.min(SPIKE_GUN_MAX_AMMO, localPlayer?.spikeGunLoaded ?? 0));
  const reserve = localPlayer?.inventory.ammo_kin_spike ?? 0;
  if (loaded >= SPIKE_GUN_MAX_AMMO) {
    ui.showToast(`Spike Launcher already loaded (${SPIKE_GUN_MAX_AMMO}/${SPIKE_GUN_MAX_AMMO})`);
    return;
  }
  if (reserve <= 0) {
    ui.showToast('Out of Kinetic Spikes! Craft ammo in Directory [C]');
    return;
  }
  const missing = SPIKE_GUN_MAX_AMMO - loaded;
  const boltsToLoad: 1 | 2 = Math.min(missing, reserve) >= 2 ? 2 : 1;
  const duration = boltsToLoad === 2 ? SPIKE_RELOAD_TWO_DURATION : SPIKE_RELOAD_ONE_DURATION;
  const seatTimes =
    boltsToLoad === 2 ? [SPIKE_RELOAD_TWO_SEAT_T1, SPIKE_RELOAD_TWO_SEAT_T2] : [SPIKE_RELOAD_ONE_SEAT_T1];
  spikeReloadState = {
    elapsed: 0,
    duration,
    boltsToLoad,
    seatedCount: 0,
    seatTimes,
  };
  renderer.viewmodel.startSpikeReload(loaded, boltsToLoad, duration);
}

function selectHandItem(item: HandItemId, announce = true): void {
  if (item !== 'spike_gun') {
    cancelSpikeReload();
  }
  activeHandItem = item;
  const wasInBuildMode = activeTool !== 'interact';
  if (wasInBuildMode) {
    exitBuildMode(true);
  } else {
    renderer.viewmodel.setHandItem(activeHandItem);
    ui.renderHandEquipment(activeHandItem, activeTool);
  }
  if (announce) {
    ui.showToast(`Equipped ${HAND_EQUIPMENT_BY_ID[item].name}`);
  }
}

function cycleHandItem(delta: -1 | 1): void {
  const idx = HAND_EQUIPMENT.findIndex((h) => h.id === activeHandItem);
  const next = (idx + delta + HAND_EQUIPMENT.length) % HAND_EQUIPMENT.length;
  selectHandItem(HAND_EQUIPMENT[next].id);
}

function toggleBuildBarMode(): void {
  if (activeTool === 'interact') {
    selectTool(lastBuildTool);
    const label = lastBuildTool === 'wire' ? 'Power Cable' : BUILDINGS[lastBuildTool].name;
    ui.showToast(`Build Mode — ${label}`);
  } else {
    exitBuildMode();
  }
}

function selectTool(tool: ToolSelection): void {
  if (tool === 'interact') {
    exitBuildMode();
    return;
  }
  // Pressing an already-active Build/Dismantle tool exits Build Gun back to your Handheld Weapon/Utility!
  if (tool === activeTool) {
    exitBuildMode();
    return;
  }
  cancelSpikeReload();
  activeTool = tool;
  if (tool !== 'dismantle') {
    lastBuildTool = tool;
  }
  if (tool !== 'wire') wireStartTile = null;
  if (!isBeltType(tool as any)) {
    beltDragStart = null;
    beltCurveFlip = 0;
  }
  if (tool !== 'pipe') {
    pipeDragStart = null;
    pipeCurveFlip = 0;
  }
  if (tool !== 'train_track') {
    railDragStart = null;
    railStyleOverride = 'auto';
  }
  lastBeltPreviewTileKey = null;
  beltManualRotateTileKey = null;
  ui.renderHotbar(activeTool);
  renderer.viewmodel.setTool(activeTool);
}

function toggleBuildCatalog(): void {
  if (!ui.isBuildCatalogOpen()) {
    renderer.viewmodel.triggerAction('inspect');
  }
  ui.toggleBuildCatalog(transport.getWorldState());
}

const ui = new GameUI(
  transport,
  worldMap,
  (tool) => selectTool(tool),
  (item) => selectHandItem(item),
  () => exitBuildMode(),
  (modalOpen) => {
    if (modalOpen) {
      mousePrimaryHeld = false;
      dismantleKeyHeld = false;
      dismantleProgress = 0;
      dismantleTargetKey = null;
      dismantleTargetKind = null;
      dismantleWaitRelease = false;
      ui.setDismantleRingProgress(0);
      controller.unlock();
      if (inputManager.mode === 'gamepad') {
        if (satelliteView?.active) {
          virtualCursor.hide();
        } else {
          virtualCursor.showCentered(ui.getActiveModalElement());
        }
      }
    } else {
      virtualCursor.hide();
    }
  },
  () => toggleBuildCatalog(),
  (type) => renderer.getBuildingThumbnail(type)
);

const satelliteView = new SatelliteViewController(renderer, transport, worldMap, {
  onShowToast: (msg) => ui.showToast(msg),
  onWaypointChanged: (wp) => {
    ui.notifyWarStateChanged();
    ui.updateCompass(controller.position.x, controller.position.z, controller.yaw, performance.now() / 1000);
    if (wp) audioEngine.play('sfx_map_waypoint');
  },
  onSwitchToMap: (cx, cz) => {
    const st = transport.getWorldState();
    ui.setRunnerHubTab('map', st);
    if (!ui.isCraftModalOpen()) ui.toggleCraftModal(st);
    ui.centerMapOn(cx, cz, 2.2);
  },
  onGetTargetUnitIds: (st) => ui.getWarTargetUnitIdsForExternal(st),
  onGetSalvoCount: () => ui.getWarArtySalvoCount(),
  onSetSalvoCount: (c) => ui.setWarArtySalvoCount(c),
  onStateChanged: () => ui.notifyWarStateChanged(),
});

ui.setSatelliteBridge({
  isOpen: () => satelliteView.active,
  open: (x, z, opts) => satelliteView.open(transport.getWorldState(), x, z, opts),
  close: () => satelliteView.close(controller.position.x, controller.position.z),
});

// Sync initial handheld weapon/utility state on launch
renderer.viewmodel.setHandItem(activeHandItem, true);
ui.renderHandEquipment(activeHandItem, activeTool);

// Dev Sandbox Director: resolve exact 3D crosshair ground point for unit summoning
ui.setDevCrosshairProvider(() => {
  const target = controller.getTargetTile(renderer, false, 110);
  if (target) {
    return { x: target.gx * TILE_SIZE, z: target.gz * TILE_SIZE };
  }
  const fwdX = -Math.sin(controller.yaw);
  const fwdZ = -Math.cos(controller.yaw);
  return {
    x: controller.position.x + fwdX * 18,
    z: controller.position.z + fwdZ * 18,
  };
});

// ---- Save States, Auto-Save & Dual-Channel Run Lifecycle ----
let sessionPlaytimeSec = 0;
let autoSaveAccumSec = 0;
const AUTO_SAVE_INTERVAL_SEC = 120;

function syncPlayerPoseIntoState(): void {
  transport.sendCommand({
    type: 'PLAYER_MOVE',
    playerId: transport.localPlayerId,
    x: controller.position.x,
    y: controller.position.y,
    z: controller.position.z,
    yaw: controller.yaw,
    pitch: controller.pitch,
  });
}

function saveToSlot(opts: {
  slotId: string;
  slotName: string;
  isAutoSave?: boolean;
  isQuickSave?: boolean;
  silent?: boolean;
}): boolean {
  syncPlayerPoseIntoState();
  const envelope = createSaveEnvelope({
    slotId: opts.slotId,
    slotName: opts.slotName,
    channel: effectiveChannel,
    buildCommit: BUILD_COMMIT,
    playtimeSec: sessionPlaytimeSec,
    worldState: transport.getWorldState(),
    worldMap,
    activeHandItem,
    isAutoSave: opts.isAutoSave,
    isQuickSave: opts.isQuickSave,
  });
  const res = saveManager.saveSlot(envelope);
  ui.updateSavesCountBadge();
  if (ui.isCraftModalOpen()) {
    ui.renderSavesPanel(transport.getWorldState());
  }
  if (!res.ok) {
    ui.showToast(`⚠ Save failed: ${res.error}`);
    return false;
  }
  if (!opts.silent) {
    audioEngine.play('sfx_save_confirm');
    ui.showToast(`💾 Saved "${envelope.meta.name}" (P${envelope.meta.orbitalPhase} • ${envelope.meta.buildingCount} Bldgs)`);
  }
  return true;
}

function applyLoadedEnvelope(envelope: SaveStateEnvelope, opts?: { silent?: boolean; warnings?: string[] }): void {
  transport.loadWorldState(envelope.worldState);
  worldMap.importSnapshot(envelope.mapState);
  renderer.resetForWorldReload();
  audioEngine.resetWorldTracking();

  const nextState = transport.getWorldState();
  const lp = nextState.players[transport.localPlayerId];
  const px = Number.isFinite(lp?.x) ? lp.x : 0;
  const pz = Number.isFinite(lp?.z) ? lp.z : 6;
  const minY = getTerrainHeight(px, pz) + PLAYER_EYE_HEIGHT;
  const py = Number.isFinite(lp?.y) ? Math.max(minY, lp.y) : minY;
  const yaw = Number.isFinite(lp?.yaw) ? lp.yaw : 0;
  const pitch = Number.isFinite(lp?.pitch) ? lp.pitch : -0.15;

  controller.resetPose(px, py, pz, yaw, pitch);
  renderer.chunkStreamer.preloadTerrainAround(px, pz);
  worldMap.revealAround(px, pz, undefined, undefined, 0);

  // Cancel any in-flight drag or reload animations cleanly
  beltDragStart = null;
  pipeDragStart = null;
  railDragStart = null;
  railStyleOverride = 'auto';
  wireStartTile = null;
  spikeReloadState = null;
  exitBuildMode();

  const savedHand = envelope.playerView?.activeHandItem as HandItemId | undefined;
  if (savedHand && HAND_EQUIPMENT_BY_ID[savedHand]) {
    activeHandItem = savedHand;
    renderer.viewmodel.setHandItem(activeHandItem, true);
    ui.renderHandEquipment(activeHandItem, activeTool);
  }

  sessionPlaytimeSec = envelope.meta.playtimeSec ?? 0;
  autoSaveAccumSec = 0;

  ui.closeModals();
  ui.resetAfterWorldLoad(nextState);

  if (!opts?.silent) {
    const warnSuffix = opts?.warnings && opts.warnings.length > 0 ? ` (${opts.warnings[0]})` : '';
    ui.showToast(
      `✓ Loaded "${envelope.meta.name}" • ${formatPlaytime(sessionPlaytimeSec)}${warnSuffix}`
    );
  }
}

function loadFromSlot(slotId: string, silent = false): boolean {
  const res = saveManager.loadSlot(slotId, transport.localPlayerId);
  if (!res.ok) {
    if (!silent) ui.showToast(`⚠ Load failed: ${res.error}`);
    return false;
  }
  applyLoadedEnvelope(res.envelope, { silent, warnings: res.warnings });
  return true;
}

function startFreshRun(mode: GameMode): void {
  transport.resetWorld(mode, 'Pioneer');
  worldMap.reset();
  renderer.resetForWorldReload();
  audioEngine.resetWorldTracking();

  const nextState = transport.getWorldState();
  const lp = nextState.players[transport.localPlayerId];
  const sx = lp?.x ?? 0;
  const sz = lp?.z ?? 6;
  const sy = getTerrainHeight(sx, sz) + PLAYER_EYE_HEIGHT;
  controller.resetPose(sx, sy, sz, 0, -0.15);
  renderer.chunkStreamer.preloadTerrainAround(sx, sz);
  transport.sendCommand({
    type: 'PLAYER_MOVE',
    playerId: transport.localPlayerId,
    x: sx,
    y: sy,
    z: sz,
    yaw: 0,
    pitch: -0.15,
  });
  worldMap.revealAround(sx, sz, undefined, undefined, 0);

  beltDragStart = null;
  pipeDragStart = null;
  wireStartTile = null;
  spikeReloadState = null;
  exitBuildMode();

  activeHandItem = 'chisel';
  renderer.viewmodel.setHandItem(activeHandItem, true);
  ui.renderHandEquipment(activeHandItem, activeTool);

  sessionPlaytimeSec = 0;
  autoSaveAccumSec = 0;
  ui.closeModals();
  ui.resetAfterWorldLoad(nextState);
  ui.showToast(
    mode === 'survival'
      ? '▶ Started New Survival Run — Scan [V], Mine Ore, Craft [C], Save [F6]'
      : '⚙ Started New Sandbox Run — Full Playtest Kit Unlocked'
  );
}

ui.setSaveBridge({
  channel: effectiveChannel,
  buildCommit: BUILD_COMMIT,
  buildTime: BUILD_TIME,
  getPlaytimeSec: () => sessionPlaytimeSec,
  listSlots: () => saveManager.listSlots(),
  getStorageBytes: () => saveManager.estimateStorageBytes(),
  onQuickSave: () => {
    saveToSlot({
      slotId: QUICKSAVE_SLOT_ID,
      slotName: 'Quick Save',
      isQuickSave: true,
    });
  },
  onQuickLoad: () => {
    if (saveManager.hasSlot(QUICKSAVE_SLOT_ID)) {
      loadFromSlot(QUICKSAVE_SLOT_ID);
    } else {
      const latest = saveManager.getMostRecentSlotMeta();
      if (latest) {
        loadFromSlot(latest.id);
      } else {
        ui.showToast('No Quick Save or Save Slot found yet — press [F6] to save');
      }
    }
  },
  onSaveNamed: (name) => {
    const clean = name.trim() || `Save ${saveManager.listSlots().length + 1}`;
    const slotId = `slot_${Date.now()}`;
    saveToSlot({ slotId, slotName: clean });
  },
  onOverwriteSlot: (slotId) => {
    const existing = saveManager.listSlots().find((s) => s.id === slotId);
    saveToSlot({
      slotId,
      slotName: existing?.name ?? slotId,
      isAutoSave: existing?.isAutoSave,
      isQuickSave: existing?.isQuickSave,
    });
  },
  onLoadSlot: (slotId) => {
    loadFromSlot(slotId);
  },
  onExportSlot: (slotId) => {
    if (saveManager.exportSlotToFile(slotId)) {
      ui.showToast('⬇ Exported .forgegrid.json backup');
    } else {
      ui.showToast('⚠ Could not export save slot');
    }
  },
  onDeleteSlot: (slotId) => {
    saveManager.deleteSlot(slotId);
    ui.updateSavesCountBadge();
    ui.renderSavesPanel(transport.getWorldState());
    ui.showToast('Deleted save slot');
  },
  onImportFile: (file) => {
    file
      .text()
      .then((text) => {
        const res = saveManager.parseImportedFileText(text, transport.localPlayerId);
        if (!res.ok) {
          ui.showToast(`⚠ Import failed: ${res.error}`);
          return;
        }
        const importedSlotId = `import_${Date.now()}`;
        res.envelope.meta.id = importedSlotId;
        res.envelope.meta.channel = effectiveChannel;
        res.envelope.meta.isAutoSave = false;
        res.envelope.meta.isQuickSave = false;
        saveManager.saveSlot(res.envelope);
        applyLoadedEnvelope(res.envelope, { warnings: res.warnings });
      })
      .catch(() => {
        ui.showToast('⚠ Could not read selected save file');
      });
  },
  onNewRun: (mode) => {
    startFreshRun(mode);
  },
});

// Auto-resume most recent save on Stable (:5174) boot unless ?spawn=... or ?new=1 was explicitly requested
if (effectiveChannel === 'stable' && !searchParams.get('spawn') && searchParams.get('new') !== '1') {
  const latest = saveManager.getMostRecentSlotMeta();
  if (latest) {
    const loaded = loadFromSlot(latest.id, true);
    if (loaded) {
      ui.showToast(
        `✓ RESUMED STABLE SAVE: "${latest.name}" (${formatPlaytime(latest.playtimeSec)} • P${latest.orbitalPhase})`
      );
    }
  } else {
    ui.showToast('▶ STABLE SURVIVAL RUN — Scan [V], Mine with Chisel, Craft [C], Save [F6] / [Tab]');
  }
}

// Auto-save on tab close in Stable mode so a long run is never lost accidentally
window.addEventListener('beforeunload', () => {
  if (effectiveChannel === 'stable' && sessionPlaytimeSec >= 4) {
    saveToSlot({
      slotId: AUTOSAVE_SLOT_ID,
      slotName: 'Auto-Save',
      isAutoSave: true,
      silent: true,
    });
  }
});

// Automatically switch HUD prompts, PointerLock, and virtual menu cursor between KB/M and Xbox controller
inputManager.onModeChange((mode) => {
  ui.setInputMode(mode);
  satelliteView.setInputMode(mode);
  if (mode === 'gamepad') {
    controller.unlock();
    if (satelliteView.active) {
      virtualCursor.hide();
    } else if (ui.isAnyModalOpen()) {
      virtualCursor.showCentered(ui.getActiveModalElement());
    }
  } else {
    virtualCursor.hide();
  }
});

inputManager.onConnectionChange((connected, name) => {
  ui.showToast(connected ? `${name} connected` : `${name} disconnected — using KB/Mouse`);
});

function cycleTool(delta: -1 | 1): void {
  if (activeTool === 'interact') {
    cycleHandItem(delta);
    return;
  }
  const idx = HOTBAR_TOOLS.findIndex((t) => t.id === activeTool);
  const next = idx === -1 ? 0 : (idx + delta + HOTBAR_TOOLS.length) % HOTBAR_TOOLS.length;
  selectTool(HOTBAR_TOOLS[next].id);
}

function rotateBuildDir(): void {
  audioEngine.play('sfx_build_snap');
  if (activeTool !== 'interact' && activeTool !== 'dismantle' && activeTool !== 'wire' && isBeltType(activeTool) && beltDragStart) {
    beltCurveFlip = beltCurveFlip === 0 ? 1 : 0;
    ui.showToast(beltCurveFlip === 0 ? 'Belt curve: Default' : 'Belt curve: Flipped');
    renderer.viewmodel.triggerAction('rotate');
    return;
  }
  if (activeTool === 'pipe' && pipeDragStart) {
    pipeCurveFlip = pipeCurveFlip === 0 ? 1 : 0;
    ui.showToast(pipeCurveFlip === 0 ? 'Pipe bend: Default' : 'Pipe bend: Flipped');
    renderer.viewmodel.triggerAction('rotate');
    return;
  }
  if (activeTool === 'train_track' && railDragStart) {
    railStyleOverride =
      railStyleOverride === 'auto' ? 'ground' : railStyleOverride === 'ground' ? 'viaduct' : 'auto';
    ui.showToast(`TR-00 Guideway Mode: ${railStyleOverride.toUpperCase()}`);
    renderer.viewmodel.triggerAction('rotate');
    return;
  }
  if (activeTool !== 'interact' && activeTool !== 'dismantle' && activeTool !== 'wire' && isTrainCarType(activeTool)) {
    trainCarFacingSign = trainCarFacingSign > 0 ? -1 : 1;
    ui.showToast(trainCarFacingSign > 0 ? 'Train Facing: Forward (+)' : 'Train Facing: Reversed (−)');
    renderer.viewmodel.triggerAction('rotate');
    return;
  }
  if (activeTool !== 'interact' && activeTool !== 'dismantle' && activeTool !== 'wire' && isBeltType(activeTool) && lastBeltPreviewTileKey) {
    if (beltManualRotateTileKey !== lastBeltPreviewTileKey) {
      buildDir = lastBeltPreviewDir;
    }
    beltManualRotateTileKey = lastBeltPreviewTileKey;
  }
  buildDir = ((buildDir + 1) % 4) as Dir;
  const dirs = ['North', 'East', 'South', 'West'];
  ui.showToast(`Rotated: ${dirs[buildDir]}`);
  renderer.viewmodel.triggerAction('rotate');
}

function performMineStrike(gx: number, gz: number): void {
  renderer.viewmodel.triggerAction('mine');
  audioEngine.play('sfx_chisel_mine_rock');
  const res = transport.sendCommand({
    type: 'HAND_MINE',
    playerId: transport.localPlayerId,
    gx,
    gz,
  });
  if (res.ok) {
    const state = transport.getWorldState();
    const node = state.nodes[tileKey(gx, gz)];
    const player = state.players[transport.localPlayerId];
    if (node && player) {
      const total = player.inventory[node.resource] ?? 0;
      ui.showToast(`${res.message}  (Total: ${total})`);
    } else if (res.message) {
      ui.showToast(res.message);
    }
  } else if (res.message) {
    ui.showToast(res.message);
  }
}

function performFloraStrike(floraId: string): void {
  renderer.viewmodel.triggerAction('mine');
  const fl = transport.getWorldState().flora[floraId];
  const isWood = !fl || fl.kind === 'tree' || fl.kind === 'bush';
  audioEngine.play(isWood ? 'sfx_chisel_chop_wood' : 'sfx_chisel_mine_rock');
  const res = transport.sendCommand({
    type: 'HARVEST_FLORA',
    playerId: transport.localPlayerId,
    floraId,
  });
  if (res.message) ui.showToast(res.message);
}

function performChunkPropStrike(prop: ChunkPropHitMeta, hitX?: number, hitY?: number, hitZ?: number): void {
  renderer.viewmodel.triggerAction('mine');
  audioEngine.play(prop.kind === 'boulder' ? 'sfx_chisel_mine_rock' : 'sfx_chisel_chop_wood');
  const sparkColor =
    prop.kind === 'boulder'
      ? '#cbd5e1'
      : prop.kind === 'coral'
        ? '#c084fc'
        : prop.kind === 'fern'
          ? '#4ade80'
          : '#b8e617';
  const impactPt = controller.position
    .clone()
    .set(hitX ?? prop.x, hitY ?? prop.y + 0.8, hitZ ?? prop.z);
  renderer.spawnImpactSparks(impactPt, sparkColor, 7);
  const res = transport.sendCommand({
    type: 'HARVEST_CHUNK_PROP',
    playerId: transport.localPlayerId,
    propKey: prop.propKey,
    kind: prop.kind,
    maxHp: prop.maxHp,
  });
  if (res.message) ui.showToast(res.message);
}

function shouldHitEntitiesForActiveTool(): boolean | 'buildings' {
  if (
    activeTool !== 'interact' &&
    activeTool !== 'dismantle' &&
    activeTool !== 'wire' &&
    (isBeltType(activeTool) ||
      activeTool === 'pipe' ||
      isPowerPoleType(activeTool) ||
      activeTool === 'train_track' ||
      activeTool === 'train_station' ||
      isTrainCarType(activeTool))
  ) {
    return 'buildings';
  }
  if (activeTool === 'interact' || activeTool === 'dismantle' || activeTool === 'wire') {
    return true;
  }
  return isMinerType(activeTool);
}

function performScannerPing(state: WorldState): void {
  renderer.viewmodel.triggerAction('scan');
  audioEngine.play('sfx_telemetry_scan');
  const origin = renderer.viewmodel.getScannerOriginWorldPos();
  const px = origin.x;
  const pz = origin.z;
  const SCAN_DURATION_SEC = 45;
  const SCAN_MAX_RADIUS = 450;

  // Sort all deposits by distance from the scanner origin and pick closest deposit of each distinct material (up to 8)
  const sorted = Object.values(state.nodes)
    .map((n) => {
      const wx = n.gx * TILE_SIZE;
      const wz = n.gz * TILE_SIZE;
      const dx = wx - px;
      const dz = wz - pz;
      const dist = Math.hypot(dx, dz);
      const ang = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const compass = dirs[Math.round(ang / 45) % 8];
      const def = ITEMS[n.resource];
      return {
        id: n.id,
        resource: n.resource,
        name: def?.name ?? n.resource,
        purity: n.purity,
        color: n.resource === 'fld_crude' ? '#a855f7' : def?.color ?? '#38bdf8',
        wx,
        wz,
        dist,
        compass,
      };
    })
    .filter((n) => n.dist <= SCAN_MAX_RADIUS)
    .sort((a, b) => a.dist - b.dist);

  const seenResources = new Set<string>();
  const picked: typeof sorted = [];
  for (const item of sorted) {
    if (seenResources.has(item.resource)) continue;
    seenResources.add(item.resource);
    picked.push(item);
    if (picked.length >= 8) break;
  }

  const pickedById = new Map(picked.map((p) => [p.id, p]));
  // Plot all deposits within 280m PLUS every distinct-material compass pick out to 450m onto the Tactical Map
  const MAP_SCAN_ALL_RADIUS = 280;
  const mapTargets = sorted.filter((n) => n.dist <= MAP_SCAN_ALL_RADIUS || pickedById.has(n.id));
  const mapPlottedIds = new Set<string>();
  let mapPlotCount = 0;
  const plotMapNodesUpTo = (radiusM: number) => {
    const nowSec = performance.now() / 1000;
    for (const item of mapTargets) {
      if (item.dist > radiusM || mapPlottedIds.has(item.id)) continue;
      mapPlottedIds.add(item.id);
      mapPlotCount++;
      worldMap.recordScannedNode({
        id: item.id,
        resource: item.resource,
        name: item.name,
        purity: item.purity,
        color: item.color,
        wx: item.wx,
        wz: item.wz,
        scannedAtSec: nowSec,
      });
    }
  };

  ui.clearScannerPings();
  ui.setScanSweepStatus(0, 0);
  worldMap.updateScanWave({
    originX: px,
    originZ: pz,
    currentRadius: 0,
    maxRadius: SCAN_MAX_RADIUS,
    active: true,
    completedAtSec: null,
  });
  ui.showToast('TELEMETRY PULSE EMITTED — Sweeping terrain for deposits...');
  transport.sendCommand({
    type: 'MARK_TUTORIAL_FLAG',
    playerId: transport.localPlayerId,
    flag: 'scannedNode',
  });

  // Launch expanding circular 3D scan wave from the Telemetry Scanner; reveal each deposit ONLY when the wave hits it!
  const revealedSummary: typeof picked = [];
  renderer.spawnTerrainScanWave({
    origin,
    maxRadius: SCAN_MAX_RADIUS,
    targets: picked.map((n) => ({
      id: n.id,
      wx: n.wx,
      wz: n.wz,
      dist: n.dist,
      color: n.color,
      durationSec: SCAN_DURATION_SEC,
    })),
    onRevealTarget: (t) => {
      const info = pickedById.get(t.id);
      if (!info) return;
      const revealNowSec = performance.now() / 1000;
      if (!mapPlottedIds.has(info.id)) {
        mapPlottedIds.add(info.id);
        mapPlotCount++;
        worldMap.recordScannedNode({
          id: info.id,
          resource: info.resource,
          name: info.name,
          purity: info.purity,
          color: info.color,
          wx: info.wx,
          wz: info.wz,
          scannedAtSec: revealNowSec,
        });
      }
      ui.addScannerPing({
        id: info.id,
        resource: info.resource,
        name: info.name,
        purity: info.purity,
        color: info.color,
        wx: info.wx,
        wz: info.wz,
        expiresAtSec: revealNowSec + SCAN_DURATION_SEC,
      });
      revealedSummary.push(info);
      // Announce newly detected deposits as the wave washes over them
      if (revealedSummary.length <= 3) {
        ui.showToast(`◎ DETECTED: ${info.name} (${Math.round(info.dist)}m ${info.compass})`);
      }
    },
    onProgress: (radiusM, revealedCount) => {
      ui.setScanSweepStatus(radiusM, revealedCount);
      worldMap.updateScanWave({
        originX: px,
        originZ: pz,
        currentRadius: radiusM,
        maxRadius: SCAN_MAX_RADIUS,
        active: true,
        completedAtSec: null,
      });
      plotMapNodesUpTo(radiusM);
    },
    onComplete: (revealedCount) => {
      plotMapNodesUpTo(SCAN_MAX_RADIUS);
      worldMap.updateScanWave({
        originX: px,
        originZ: pz,
        currentRadius: SCAN_MAX_RADIUS,
        maxRadius: SCAN_MAX_RADIUS,
        active: false,
        completedAtSec: performance.now() / 1000,
      });
      ui.setScanSweepStatus(null, revealedCount);
      if (revealedCount === 0 && mapPlotCount === 0) {
        ui.showToast('Scanner: No deposits detected within 450m sweep');
      } else {
        const topSummary = revealedSummary
          .slice(0, 3)
          .map((n) => `${n.name} (${Math.round(n.dist)}m ${n.compass})`)
          .join(' • ');
        ui.showToast(`SWEEP COMPLETE (${mapPlotCount} PLOTTED ON MAP): ${topSummary}`);
      }
    },
  });
}

function resolvePipePlacement(
  state: WorldState,
  target: TargetTile
): { gx: number; gz: number; dir: Dir; snap: BeltSnapTarget | null } {
  const aimedBuilding = getBuildingAtTile(state.buildings, target.gx, target.gz);
  let snap: BeltSnapTarget | null = null;

  if (aimedBuilding) {
    snap = findPipeSnapFromAimedBuilding(state.buildings, aimedBuilding, target.hitX, target.hitZ);
  }
  const finalGx = snap ? snap.gx : target.gx;
  const finalGz = snap ? snap.gz : target.gz;
  if (!snap && !getBuildingAtTile(state.buildings, finalGx, finalGz)) {
    snap = findPipeSnapForTile(state.buildings, finalGx, finalGz);
  }

  const finalKey = tileKey(finalGx, finalGz);
  if (finalKey !== lastBeltPreviewTileKey) {
    lastBeltPreviewTileKey = finalKey;
    beltManualRotateTileKey = null;
  }

  const surf = getFactorySurfaceInfo(state, finalGx, finalGz);
  const useSnappedDir = Boolean(snap && beltManualRotateTileKey !== finalKey);
  let dir = useSnappedDir && snap ? snap.dir : buildDir;
  // Auto-align pipe direction with Ramp incline when aiming at a Ramp without a conflicting snap
  if (!useSnappedDir && surf.rampDir !== undefined && beltManualRotateTileKey !== finalKey) {
    dir = surf.rampDir;
  }
  lastBeltPreviewDir = dir;
  return { gx: finalGx, gz: finalGz, dir, snap };
}

function resolvePipeAnchor(state: WorldState, target: TargetTile): BeltAnchor {
  const resolved = resolvePipePlacement(state, target);
  if (resolved.snap) {
    const srcName = BUILDINGS[resolved.snap.sourceBuilding.type].name;
    const tag =
      resolved.snap.sourceBuilding.type === 'pipe'
        ? 'Fluid Pipe'
        : `${srcName} [${resolved.snap.kind.toUpperCase()}]`;
    return {
      gx: resolved.gx,
      gz: resolved.gz,
      dir: resolved.dir,
      locked: true,
      kind: resolved.snap.kind,
      label: tag,
    };
  }
  const surf = getFactorySurfaceInfo(state, resolved.gx, resolved.gz);
  return {
    gx: resolved.gx,
    gz: resolved.gz,
    dir: resolved.dir,
    locked: false,
    kind: 'ground',
    label: surf.rampDir !== undefined ? 'Ramp Incline' : undefined,
  };
}

function resolveBeltPlacement(
  state: WorldState,
  target: TargetTile
): { gx: number; gz: number; dir: Dir; snap: BeltSnapTarget | null } {
  const aimedBuilding = getBuildingAtTile(state.buildings, target.gx, target.gz);
  let snap: BeltSnapTarget | null = null;

  if (aimedBuilding) {
    snap = findBeltSnapFromAimedBuilding(state.buildings, aimedBuilding, target.hitX, target.hitZ);
  }
  const finalGx = snap ? snap.gx : target.gx;
  const finalGz = snap ? snap.gz : target.gz;
  if (!snap && !getBuildingAtTile(state.buildings, finalGx, finalGz)) {
    snap = findBeltSnapForTile(state.buildings, finalGx, finalGz);
  }

  const finalKey = tileKey(finalGx, finalGz);
  if (finalKey !== lastBeltPreviewTileKey) {
    lastBeltPreviewTileKey = finalKey;
    beltManualRotateTileKey = null;
  }

  const surf = getFactorySurfaceInfo(state, finalGx, finalGz);
  const useSnappedDir = Boolean(snap && beltManualRotateTileKey !== finalKey);
  let dir = useSnappedDir && snap ? snap.dir : buildDir;
  // Auto-align belt direction with Ramp incline when aiming at a Ramp without a machine port snap
  if (!useSnappedDir && surf.rampDir !== undefined && beltManualRotateTileKey !== finalKey) {
    dir = surf.rampDir;
  }
  lastBeltPreviewDir = dir;
  return { gx: finalGx, gz: finalGz, dir, snap };
}

function resolveBeltAnchor(state: WorldState, target: TargetTile): BeltAnchor {
  const resolved = resolveBeltPlacement(state, target);
  if (resolved.snap) {
    const srcName = BUILDINGS[resolved.snap.sourceBuilding.type].name;
    const tag = isBeltType(resolved.snap.sourceBuilding.type)
      ? 'Belt'
      : `${srcName} [${resolved.snap.kind.toUpperCase()}]`;
    return {
      gx: resolved.gx,
      gz: resolved.gz,
      dir: resolved.dir,
      locked: true,
      kind: resolved.snap.kind,
      label: tag,
    };
  }
  const surf = getFactorySurfaceInfo(state, resolved.gx, resolved.gz);
  return {
    gx: resolved.gx,
    gz: resolved.gz,
    dir: resolved.dir,
    locked: false,
    kind: 'ground',
    label: surf.rampDir !== undefined ? 'Ramp Incline' : undefined,
  };
}

function resolveStructurePlacement(
  state: WorldState,
  target: TargetTile | null,
  structureType: StructureType,
  dir: Dir,
  maxReach = 28
): {
  gx: number;
  gz: number;
  level: number;
  dir: Dir;
  valid: boolean;
  reason?: string;
  snapMode: ResolvedStructureSnap['snapMode'];
} | null {
  const aim = controller.getAimRay();
  const ray = {
    ox: aim.origin.x,
    oy: aim.origin.y,
    oz: aim.origin.z,
    dx: aim.direction.x,
    dy: aim.direction.y,
    dz: aim.direction.z,
  };
  const groundHint = target
    ? {
        gx: target.gx,
        gz: target.gz,
        distance: target.distance,
        isStructureHit: Boolean(target.structureHit),
      }
    : null;

  const snapped = resolveStructureSnap(state, ray, groundHint, structureType, dir, maxReach);
  if (!snapped) return null;

  const { gx, gz, level, dir: finalDir, snapMode } = snapped;

  let valid = true;
  let reason: string | undefined;
  if (level < 0 || level > MAX_STRUCTURE_LEVEL) {
    valid = false;
    reason = `Elevation out of range (0–${MAX_STRUCTURE_LEVEL})`;
  } else {
    const slot = getStructureSlot(structureType, finalDir);
    const sKey = structureKey(gx, gz, level, slot);
    if (state.structures[sKey]) {
      valid = false;
      reason = 'Structure slot already occupied';
    }
  }

  if (valid) {
    const player = state.players[transport.localPlayerId];
    for (const cost of BUILDINGS[structureType].costs) {
      const have = player?.inventory[cost.item] ?? 0;
      if (have < cost.amount) {
        valid = false;
        reason = `Need ${cost.amount}x ${ITEMS[cost.item]?.name ?? cost.item} (have ${have})`;
        break;
      }
    }
  }

  return { gx, gz, level, dir: finalDir, valid, reason, snapMode };
}

function isSingleBeltTileValid(state: WorldState, gx: number, gz: number): { valid: boolean; reason?: string } {
  const occ = getBuildingAtTile(state.buildings, gx, gz);
  if (occ) return { valid: false, reason: `Occupied by ${BUILDINGS[occ.type].name}` };
  if (state.nodes[tileKey(gx, gz)]) return { valid: false, reason: 'Cannot start belt on a Resource Node' };
  const wx = gx * TILE_SIZE;
  const wz = gz * TILE_SIZE;
  const surf = getFactorySurfaceInfo(state, gx, gz);
  if (surf.topLevel < 0 && getTerrainSlope(wx, wz) > MAX_BELT_TERRAIN_SLOPE) {
    return { valid: false, reason: 'Terrain too steep' };
  }
  const obs = Object.values(state.flora).find(
    (f) =>
      (f.kind === 'tree' || f.kind === 'stone') &&
      Math.hypot(f.x - wx, f.z - wz) < (f.kind === 'stone' ? Math.max(1.35, f.height * 0.95) : 1.45)
  );
  if (obs) {
    return {
      valid: false,
      reason: obs.kind === 'stone' ? 'Blocked by Regolith Boulder' : 'Blocked by Tree',
    };
  }
  return { valid: true };
}

function computeLiveZiplinePreview(): ZiplinePreview {
  const startX = controller.position.x;
  const startZ = controller.position.z;
  const startY = Math.max(getTerrainHeight(startX, startZ), controller.position.y - PLAYER_EYE_HEIGHT);
  const startFoot = controller.position.clone().set(startX, startY, startZ);
  const hit = controller.getZiplineEndpoint(renderer, startFoot, ZIPLINE_MAX_LENGTH);

  if (!hit.hitSurface) {
    return {
      startX,
      startY,
      startZ,
      endX: hit.point.x,
      endY: hit.point.y,
      endZ: hit.point.z,
      distance: hit.distance,
      valid: false,
      reason: `Aim at terrain, structure, or building within ${ZIPLINE_MAX_LENGTH}m`,
    };
  }

  const check = validateZiplineSpan(startFoot, hit.point);
  return {
    startX,
    startY,
    startZ,
    endX: hit.point.x,
    endY: hit.point.y,
    endZ: hit.point.z,
    distance: check.distance,
    valid: check.valid,
    reason: check.reason,
  };
}

function performPrimaryAction(): void {
  const state = transport.getWorldState();

  // Dedicated Handheld Weapons & Utility Mode (default state when Build Gun is not locked)
  if (activeTool === 'interact') {
    if (controller.ridingZipline) {
      return;
    }

    if (activeHandItem === 'scanner') {
      performScannerPing(state);
      return;
    }

    if (activeHandItem === 'zipline') {
      if (ziplineDeployCooldown > 0) return;
      const preview = computeLiveZiplinePreview();
      if (!preview.valid) {
        ui.showToast(preview.reason ?? `Aim at a surface within ${ZIPLINE_MAX_LENGTH}m`);
        return;
      }
      const res = transport.sendCommand({
        type: 'PLACE_ZIPLINE',
        playerId: transport.localPlayerId,
        startX: preview.startX,
        startY: preview.startY,
        startZ: preview.startZ,
        endX: preview.endX,
        endY: preview.endY,
        endZ: preview.endZ,
      });
      if (!res.ok) {
        if (res.message) ui.showToast(res.message);
        return;
      }
      ziplineDeployCooldown = ZIPLINE_DEPLOY_COOLDOWN;
      const muzzlePos = renderer.viewmodel.getZiplineProjectorWorldPos();
      const endHead = controller.position
        .clone()
        .set(preview.endX, preview.endY + ZIPLINE_POST_HEIGHT, preview.endZ);
      renderer.viewmodel.triggerAction('zipline_deploy');
      audioEngine.play('sfx_zipline_deploy');
      renderer.spawnWeaponTracer(muzzlePos, endHead, '#22d3ee', 0.036);
      renderer.spawnWeaponTracer(muzzlePos, endHead, '#ecfeff', 0.014);
      renderer.spawnImpactSparks(endHead, '#38e4f5', 9);
      ui.showToast(`${res.message ?? 'Deployed Zipline'} — Press [E] to ride`);
      return;
    }

    if (activeHandItem === 'drop_drill') {
      if (dropDrillDeployCooldown > 0) return;
      const target = controller.getTargetTile(renderer, true, 22);
      if (!target) {
        ui.showToast('Aim at an empty solid ore node to deploy Drop-Drill Unit');
        return;
      }
      const key = tileKey(target.gx, target.gz);
      const existingBuilding = state.buildings[key];
      if (existingBuilding && existingBuilding.type === 'drop_drill') {
        renderer.viewmodel.triggerAction('inspect');
        ui.openInspector(target.gx, target.gz, state);
        return;
      }
      const node = state.nodes[key];
      if (!node || ITEMS[node.resource]?.acquisition !== 'raw_node') {
        ui.showToast('Drop-Drill Unit must be deployed on an empty Solid Ore Node');
        return;
      }
      if (existingBuilding) {
        ui.showToast(`Node already occupied by ${BUILDINGS[existingBuilding.type].name}`);
        return;
      }
      const res = transport.sendCommand({
        type: 'PLACE_BUILDING',
        playerId: transport.localPlayerId,
        buildingType: 'drop_drill',
        gx: target.gx,
        gz: target.gz,
        dir: buildDir,
      });
      if (!res.ok) {
        if (res.message) ui.showToast(res.message);
        return;
      }
      dropDrillDeployCooldown = DROP_DRILL_DEPLOY_COOLDOWN;
      renderer.viewmodel.triggerAction('drop_deploy');
      const wx = target.gx * TILE_SIZE;
      const wz = target.gz * TILE_SIZE;
      audioEngine.play3D('sfx_drop_drill_deploy', wx, getTerrainHeight(wx, wz) + 0.5, wz);
      const impactPt = controller.position.clone().set(wx, getTerrainHeight(wx, wz) + 0.35, wz);
      renderer.spawnImpactSparks(impactPt, '#ee6e1e', 10);
      const oreName = ITEMS[node.resource]?.name ?? node.resource;
      ui.showToast(`Deployed Drop-Drill on ${oreName} (${node.purity}) — Press [E] to load any fuel`);
      return;
    }

    if (activeHandItem === 'cluster_charge') {
      if (clusterThrowCooldown > 0) return;
      const ray = controller.getAimRay();
      const origin = renderer.viewmodel.getClusterThrowOriginWorldPos();
      // Prevent pressing hand through an armored glass fence / window wall / wall when throwing point-blank!
      const handBlocked = raycastCombatObstacles(
        state,
        ray.origin.x,
        ray.origin.y,
        ray.origin.z,
        origin.x,
        origin.y,
        origin.z,
        { ignoreGlass: false }
      );
      if (handBlocked) {
        const dx = origin.x - ray.origin.x;
        const dy = origin.y - ray.origin.y;
        const dz = origin.z - ray.origin.z;
        const dLen = Math.hypot(dx, dy, dz);
        const backOff = dLen > 1e-4 ? Math.min(0.16, dLen * handBlocked.t) : 0;
        const inv = dLen > 1e-4 ? 1 / dLen : 0;
        origin.set(
          handBlocked.x - dx * inv * backOff,
          handBlocked.y - dy * inv * backOff,
          handBlocked.z - dz * inv * backOff
        );
      }
      // Short-range tactical parabolic toss (~10-18m depending on pitch)
      const throwSpeed = 14.5;
      const vx = ray.direction.x * throwSpeed;
      const vy = ray.direction.y * throwSpeed + 3.8;
      const vz = ray.direction.z * throwSpeed;
      const res = transport.sendCommand({
        type: 'THROW_CLUSTER_CHARGE',
        playerId: transport.localPlayerId,
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx,
        vy,
        vz,
      });
      if (!res.ok) {
        if (res.message) ui.showToast(res.message);
        return;
      }
      clusterThrowCooldown = CLUSTER_THROW_COOLDOWN;
      renderer.viewmodel.triggerAction('cluster_throw');
      audioEngine.play('sfx_cluster_throw');
      const nextState = transport.getWorldState();
      const left = nextState.players[transport.localPlayerId]?.inventory.ord_cluster ?? 0;
      renderer.viewmodel.setClusterChargeState(left > 0, (nextState.clusterCharges ?? []).length);
      if (res.message) ui.showToast(res.message);
      return;
    }

    if (activeHandItem === 'patch_kit') {
      if (patchKitCooldown > 0) return;
      const healRes = transport.sendCommand({
        type: 'USE_PATCH_KIT',
        playerId: transport.localPlayerId,
      });
      if (!healRes.ok) {
        const remainingKits =
          transport.getWorldState().players[transport.localPlayerId]?.inventory.eq_patch_kit ?? 0;
        renderer.viewmodel.setPatchKitsAvailable(remainingKits > 0);
        if (healRes.message) ui.showToast(healRes.message);
        return;
      }
      patchKitCooldown = PATCH_KIT_COOLDOWN;
      renderer.viewmodel.triggerAction('heal');
      audioEngine.play('sfx_patch_heal');
      ui.triggerHealFlash();
      const remainingKits =
        transport.getWorldState().players[transport.localPlayerId]?.inventory.eq_patch_kit ?? 0;
      renderer.viewmodel.setPatchKitsAvailable(remainingKits > 0);
      if (healRes.message) ui.showToast(`✚ ${healRes.message}`);
      return;
    }

    const target = controller.getTargetTile(
      renderer,
      true,
      activeHandItem === 'pulse_rifle' ? 75 : activeHandItem === 'spike_gun' ? 58 : 26
    );
    const resolveWeaponShot = (
      ray: { origin: { x: number; y: number; z: number; clone: () => any }; direction: { x: number; y: number; z: number } },
      rawMuzzlePos: ReturnType<typeof renderer.viewmodel.getPulseMuzzleWorldPos>,
      maxRange: number
    ) => {
      // Clamp visual muzzle behind any glass/wall if player presses gun barrel point-blank against cover
      const muzzlePos = rawMuzzlePos.clone();
      const muzzleBlocked = raycastCombatObstacles(
        state,
        ray.origin.x,
        ray.origin.y,
        ray.origin.z,
        muzzlePos.x,
        muzzlePos.y,
        muzzlePos.z,
        { ignoreGlass: false }
      );
      if (muzzleBlocked) {
        const mdx = muzzlePos.x - ray.origin.x;
        const mdy = muzzlePos.y - ray.origin.y;
        const mdz = muzzlePos.z - ray.origin.z;
        const mLen = Math.hypot(mdx, mdy, mdz);
        const pull = mLen > 1e-4 ? Math.min(0.14, mLen * muzzleBlocked.t) : 0;
        const inv = mLen > 1e-4 ? 1 / mLen : 0;
        muzzlePos.set(
          muzzleBlocked.x - mdx * inv * pull,
          muzzleBlocked.y - mdy * inv * pull,
          muzzleBlocked.z - mdz * inv * pull
        );
      }

      // Authoritative headless obstacle raycast (blocks ALL glass: armored_fence, window_wall, glass_foundation, walls, POIs & cliffs!)
      const maxEndX = ray.origin.x + ray.direction.x * maxRange;
      const maxEndY = ray.origin.y + ray.direction.y * maxRange;
      const maxEndZ = ray.origin.z + ray.direction.z * maxRange;
      const obstacleHit = raycastCombatObstacles(
        state,
        ray.origin.x,
        ray.origin.y,
        ray.origin.z,
        maxEndX,
        maxEndY,
        maxEndZ,
        { ignoreGlass: false }
      );
      const obstacleDist = obstacleHit ? obstacleHit.t * maxRange : Infinity;
      const targetDist = target ? target.distance : Infinity;
      const useObstacleHit = Boolean(obstacleHit) && obstacleDist <= targetDist + 0.05;
      const bestWorldDist = Math.min(obstacleDist, targetDist);
      const hasWorldHit =
        useObstacleHit ||
        Boolean(target && target.hitX !== undefined && target.hitY !== undefined && target.hitZ !== undefined);

      const endPoint = useObstacleHit && obstacleHit
        ? ray.origin.clone().set(obstacleHit.x, obstacleHit.y, obstacleHit.z)
        : target && target.hitX !== undefined && target.hitY !== undefined && target.hitZ !== undefined
          ? ray.origin.clone().set(target.hitX, target.hitY, target.hitZ)
          : ray.origin.clone().addScaledVector(ray.direction, Math.min(bestWorldDist, maxRange));

      const hitStructureKey = useObstacleHit
        ? obstacleHit?.structureKey
        : target?.structureKey;
      const hitStructure = hitStructureKey ? state.structures[hitStructureKey] : undefined;
      const isGlassHit = Boolean(
        hitStructure &&
          (hitStructure.type === 'armored_fence' ||
            hitStructure.type === 'window_wall' ||
            hitStructure.type === 'glass_foundation')
      );

      const isShootableTarget = (id: string): boolean =>
        Boolean(
          state.enemies[id] ||
            state.stalkStriders?.[id] ||
            state.duneWeavers?.[id] ||
            state.tetherUrchins?.[id] ||
            (state.tickNests?.[id] && state.tickNests[id].mode !== 'destroyed') ||
            (state.sporeTicks?.[id] && state.sporeTicks[id].mode !== 'exploding')
        );

      const enemyHit = controller.getAimedEnemy(renderer, maxRange);
      const enemyUnoccluded =
        Boolean(enemyHit && isShootableTarget(enemyHit.enemyId)) &&
        enemyHit!.distance < bestWorldDist - 0.04 &&
        raycastCombatObstacles(
          state,
          ray.origin.x,
          ray.origin.y,
          ray.origin.z,
          enemyHit!.hitPoint.x,
          enemyHit!.hitPoint.y,
          enemyHit!.hitPoint.z,
          { ignoreGlass: false }
        ) === null;

      return {
        muzzlePos,
        endPoint,
        hasWorldHit,
        useObstacleHit,
        bestWorldDist,
        hitStructureKey,
        hitStructure,
        isGlassHit,
        enemyHit,
        enemyUnoccluded,
      };
    };

    if (activeHandItem === 'pulse_rifle') {
      if (pulseFireCooldown > 0) return;
      pulseFireCooldown = PULSE_FIRE_INTERVAL;
      const ammoRes = transport.sendCommand({
        type: 'CONSUME_AMMO',
        playerId: transport.localPlayerId,
        itemId: 'ammo_pulse',
        amount: 1,
      });
      if (!ammoRes.ok) {
        renderer.viewmodel.setPulseAmmoLoaded(false);
        ui.showToast(ammoRes.message ?? 'Out of Pulse Rounds! Craft ammo in Directory [C]');
        return;
      }

      const remainingPulse =
        transport.getWorldState().players[transport.localPlayerId]?.inventory.ammo_pulse ?? 0;
      renderer.viewmodel.setPulseAmmoLoaded(remainingPulse > 0);

      const rawMuzzlePos = renderer.viewmodel.getPulseMuzzleWorldPos();
      renderer.viewmodel.triggerAction('pulse_fire');
      audioEngine.play('sfx_pulse_fire');
      const ray = controller.getAimRay();
      const shot = resolveWeaponShot(ray, rawMuzzlePos, 75);

      if (shot.enemyUnoccluded && shot.enemyHit && state.enemies[shot.enemyHit.enemyId]) {
        renderer.spawnWeaponTracer(shot.muzzlePos, shot.enemyHit.hitPoint, '#f43f5e', 0.034);
        renderer.spawnWeaponTracer(shot.muzzlePos, shot.enemyHit.hitPoint, '#fff1f2', 0.014);
        renderer.spawnImpactSparks(shot.enemyHit.hitPoint, '#f43f5e', 7);
        const res = transport.sendCommand({
          type: 'ATTACK_ENEMY',
          playerId: transport.localPlayerId,
          enemyId: shot.enemyHit.enemyId,
          damage: 16,
          weapon: 'pulse_rifle',
          knockbackX: ray.direction.x * 0.45,
          knockbackZ: ray.direction.z * 0.45,
        });
        if (res.message) ui.showToast(res.message);
        return;
      }

      renderer.spawnWeaponTracer(shot.muzzlePos, shot.endPoint, '#f43f5e', 0.032);
      renderer.spawnWeaponTracer(shot.muzzlePos, shot.endPoint, '#fff1f2', 0.013);
      if (shot.hasWorldHit) {
        renderer.spawnImpactSparks(shot.endPoint, shot.isGlassHit ? '#67e8f9' : '#fb7185', shot.isGlassHit ? 7 : 5);
      }

      const playerTeam = state.players[transport.localPlayerId]?.teamId ?? 'player';
      if (shot.hitStructureKey && shot.hitStructure) {
        if ((shot.hitStructure.teamId ?? 'player') !== playerTeam) {
          const res = transport.sendCommand({
            type: 'ATTACK_STRUCTURE',
            playerId: transport.localPlayerId,
            key: shot.hitStructureKey,
            damage: 18,
            weapon: 'pulse_rifle',
          });
          if (res.message) ui.showToast(res.message);
        }
        return;
      }

      if (!shot.useObstacleHit && target) {
        const aimedBld = !target.structureKey ? getBuildingAtTile(state.buildings, target.gx, target.gz) : null;
        if (aimedBld && (aimedBld.teamId ?? 'player') !== playerTeam) {
          const res = transport.sendCommand({
            type: 'ATTACK_BUILDING',
            playerId: transport.localPlayerId,
            gx: aimedBld.gx,
            gz: aimedBld.gz,
            damage: 18,
            weapon: 'pulse_rifle',
          });
          if (res.message) ui.showToast(res.message);
        } else if (target.floraId && state.flora[target.floraId]) {
          const res = transport.sendCommand({
            type: 'HARVEST_FLORA',
            playerId: transport.localPlayerId,
            floraId: target.floraId,
          });
          if (res.message) ui.showToast(`Pulse Impact: ${res.message}`);
        } else if (target.chunkProp) {
          const res = transport.sendCommand({
            type: 'HARVEST_CHUNK_PROP',
            playerId: transport.localPlayerId,
            propKey: target.chunkProp.propKey,
            kind: target.chunkProp.kind,
            maxHp: target.chunkProp.maxHp,
          });
          if (res.message) ui.showToast(`Pulse Impact: ${res.message}`);
        }
      }
      return;
    }

    if (activeHandItem === 'spike_gun') {
      if (spikeReloadState || spikeFireCooldown > 0) return;
      const loadedBefore = state.players[transport.localPlayerId]?.spikeGunLoaded ?? 0;
      const fireRes = transport.sendCommand({
        type: 'FIRE_SPIKE_GUN',
        playerId: transport.localPlayerId,
      });
      if (!fireRes.ok) {
        renderer.viewmodel.setSpikeLoadedCount(0);
        renderer.viewmodel.triggerSpikeDryFire();
        audioEngine.play('sfx_spike_dry_fire');
        spikeFireCooldown = 0.22;
        const reloadGlyph = inputManager.mode === 'gamepad' ? '[X]' : '[R]';
        const reserveSpikes = transport.getWorldState().players[transport.localPlayerId]?.inventory.ammo_kin_spike ?? 0;
        ui.showToast(
          reserveSpikes > 0
            ? `Barrels empty (0/${SPIKE_GUN_MAX_AMMO}) — Press ${reloadGlyph} to reload Spike Bolts`
            : 'Out of Kinetic Spikes! Craft ammo in Directory [C]'
        );
        return;
      }

      spikeFireCooldown = SPIKE_FIRE_COOLDOWN;
      const firedBarrel: 'upper' | 'lower' = loadedBefore >= 2 ? 'upper' : 'lower';
      const remainingLoaded = transport.getWorldState().players[transport.localPlayerId]?.spikeGunLoaded ?? 0;
      renderer.viewmodel.setSpikeLoadedCount(remainingLoaded);
      ui.renderHandEquipment(activeHandItem, activeTool);

      const rawMuzzlePos = renderer.viewmodel.getSpikeMuzzleWorldPos(firedBarrel);
      renderer.viewmodel.triggerSpikeFire(firedBarrel);
      audioEngine.play('sfx_spike_fire');
      const ray = controller.getAimRay();
      const shot = resolveWeaponShot(ray, rawMuzzlePos, 58);

      if (shot.enemyUnoccluded && shot.enemyHit && state.enemies[shot.enemyHit.enemyId]) {
        // Launch real 3D metal Kinetic Spike that flies & physically sticks into the moving enemy!
        renderer.spawnKineticSpikeProjectile({
          start: shot.muzzlePos,
          end: shot.enemyHit.hitPoint,
          hasImpactSurface: true,
          stickEnemyId: shot.enemyHit.enemyId,
        });
        const impPt = shot.enemyHit.hitPoint.clone();
        setTimeout(() => audioEngine.play3D('sfx_spike_impact', impPt.x, impPt.y, impPt.z), Math.min(220, shot.enemyHit!.distance * 4));
        const res = transport.sendCommand({
          type: 'ATTACK_ENEMY',
          playerId: transport.localPlayerId,
          enemyId: shot.enemyHit.enemyId,
          damage: 26,
          weapon: 'spike_gun',
          knockbackX: ray.direction.x * 0.9,
          knockbackZ: ray.direction.z * 0.9,
        });
        if (res.message) ui.showToast(res.message);
        return;
      }

      // Launch real 3D metal Kinetic Spike that flies & physically sticks into ground/glass/walls/trees/rocks!
      renderer.spawnKineticSpikeProjectile({
        start: shot.muzzlePos,
        end: shot.endPoint,
        hasImpactSurface: shot.hasWorldHit,
      });
      if (shot.hasWorldHit) {
        const impPt = shot.endPoint.clone();
        const impDist = Math.min(shot.bestWorldDist, 58);
        setTimeout(() => audioEngine.play3D('sfx_spike_impact', impPt.x, impPt.y, impPt.z), Math.min(240, impDist * 4));
        if (shot.isGlassHit) {
          renderer.spawnImpactSparks(shot.endPoint, '#67e8f9', 7);
        }
      }

      const playerTeam = state.players[transport.localPlayerId]?.teamId ?? 'player';
      if (shot.hitStructureKey && shot.hitStructure) {
        if ((shot.hitStructure.teamId ?? 'player') !== playerTeam) {
          const res = transport.sendCommand({
            type: 'ATTACK_STRUCTURE',
            playerId: transport.localPlayerId,
            key: shot.hitStructureKey,
            damage: 26,
            weapon: 'spike_gun',
          });
          if (res.message) ui.showToast(res.message);
        }
        return;
      }

      if (!shot.useObstacleHit && target) {
        const aimedBld = !target.structureKey ? getBuildingAtTile(state.buildings, target.gx, target.gz) : null;
        if (aimedBld && (aimedBld.teamId ?? 'player') !== playerTeam) {
          const res = transport.sendCommand({
            type: 'ATTACK_BUILDING',
            playerId: transport.localPlayerId,
            gx: aimedBld.gx,
            gz: aimedBld.gz,
            damage: 26,
            weapon: 'spike_gun',
          });
          if (res.message) ui.showToast(res.message);
        } else if (target.floraId && state.flora[target.floraId]) {
          const res = transport.sendCommand({
            type: 'HARVEST_FLORA',
            playerId: transport.localPlayerId,
            floraId: target.floraId,
          });
          if (res.message) ui.showToast(`Spike Impact: ${res.message}`);
        } else if (target.chunkProp) {
          const res = transport.sendCommand({
            type: 'HARVEST_CHUNK_PROP',
            playerId: transport.localPlayerId,
            propKey: target.chunkProp.propKey,
            kind: target.chunkProp.kind,
            maxHp: target.chunkProp.maxHp,
          });
          if (res.message) ui.showToast(`Spike Impact: ${res.message}`);
        }
      }
      return;
    }

    if (activeHandItem === 'arc_baton') {
      if (batonSwingCooldown > 0) return;
      batonSwingCooldown = BATON_SWING_COOLDOWN;
      renderer.viewmodel.triggerAction('baton_swing');
      audioEngine.play('sfx_baton_swing');
      const ray = controller.getAimRay();
      // Check direct raycast OR forgiving close-range melee cone (4.4m) so rushing Spider Bots are fun to smash!
      const isMeleeTarget = (id: string): boolean =>
        Boolean(
          state.enemies[id] ||
            state.stalkStriders?.[id] ||
            state.duneWeavers?.[id] ||
            state.tetherUrchins?.[id] ||
            (state.tickNests?.[id] && state.tickNests[id].mode !== 'destroyed') ||
            (state.sporeTicks?.[id] && state.sporeTicks[id].mode !== 'exploding')
        );
      let hitEnemyId: string | null = null;
      let hitPoint = ray.origin.clone().addScaledVector(ray.direction, 2.4);
      const directHit = controller.getAimedEnemy(renderer, 4.4);
      if (directHit && isMeleeTarget(directHit.enemyId)) {
        hitEnemyId = directHit.enemyId;
        hitPoint = directHit.hitPoint;
      } else {
        let bestConeDist = 4.2;
        const fwdX = -Math.sin(controller.yaw);
        const fwdZ = -Math.cos(controller.yaw);
        for (const e of Object.values(state.enemies)) {
          const dx = e.x - controller.position.x;
          const dz = e.z - controller.position.z;
          const d = Math.hypot(dx, dz);
          if (d < bestConeDist && d > 0.01) {
            const dot = (dx * fwdX + dz * fwdZ) / d;
            if (dot > 0.45) {
              bestConeDist = d;
              hitEnemyId = e.id;
              hitPoint.set(e.x, e.y + getUnitAimHeight(e.kind), e.z);
            }
          }
        }
        for (const t of Object.values(state.sporeTicks ?? {})) {
          if (t.mode === 'exploding') continue;
          const dx = t.x - controller.position.x;
          const dz = t.z - controller.position.z;
          const d = Math.hypot(dx, dz);
          if (d < bestConeDist && d > 0.01) {
            const dot = (dx * fwdX + dz * fwdZ) / d;
            if (dot > 0.4) {
              bestConeDist = d;
              hitEnemyId = t.id;
              hitPoint.set(t.x, t.y + 0.42, t.z);
            }
          }
        }
        for (const n of Object.values(state.tickNests ?? {})) {
          if (n.mode === 'destroyed') continue;
          const dx = n.x - controller.position.x;
          const dz = n.z - controller.position.z;
          const d = Math.hypot(dx, dz);
          if (d < bestConeDist + 0.6 && d > 0.01) {
            const dot = (dx * fwdX + dz * fwdZ) / d;
            if (dot > 0.45) {
              bestConeDist = d;
              hitEnemyId = n.id;
              hitPoint.set(n.x, n.y + 0.75, n.z);
            }
          }
        }
      }

      if (hitEnemyId && isMeleeTarget(hitEnemyId)) {
        const meleeBlocked = raycastCombatObstacles(
          state,
          ray.origin.x,
          ray.origin.y,
          ray.origin.z,
          hitPoint.x,
          hitPoint.y,
          hitPoint.z,
          { ignoreGlass: false }
        );
        if (meleeBlocked) {
          renderer.spawnImpactSparks(
            ray.origin.clone().set(meleeBlocked.x, meleeBlocked.y, meleeBlocked.z),
            '#67e8f9',
            6
          );
          return;
        }
        const batonTipPos = renderer.viewmodel.getBatonTipWorldPos();
        renderer.spawnElectricArc(batonTipPos, hitPoint);
        renderer.spawnImpactSparks(hitPoint, '#e879f9', 12);
        renderer.spawnImpactSparks(hitPoint, '#67e8f9', 8);
        audioEngine.play3D('sfx_baton_shock_hit', hitPoint.x, hitPoint.y, hitPoint.z);
        const res = transport.sendCommand({
          type: 'ATTACK_ENEMY',
          playerId: transport.localPlayerId,
          enemyId: hitEnemyId,
          damage: 36,
          weapon: 'arc_baton',
          knockbackX: -Math.sin(controller.yaw) * 1.4,
          knockbackZ: -Math.cos(controller.yaw) * 1.4,
        });
        if (res.message) ui.showToast(`⚡ ${res.message}`);
        return;
      }

      if (target?.floraId && state.flora[target.floraId] && target.distance <= 6) {
        const res = transport.sendCommand({
          type: 'HARVEST_FLORA',
          playerId: transport.localPlayerId,
          floraId: target.floraId,
        });
        if (res.message) ui.showToast(`Arc Strike: ${res.message}`);
      } else if (target?.chunkProp && target.distance <= 6) {
        const res = transport.sendCommand({
          type: 'HARVEST_CHUNK_PROP',
          playerId: transport.localPlayerId,
          propKey: target.chunkProp.propKey,
          kind: target.chunkProp.kind,
          maxHp: target.chunkProp.maxHp,
        });
        if (res.message) ui.showToast(`Arc Strike: ${res.message}`);
      }
      return;
    }

    // Default Handheld Utility: Kinetic Chisel (Mine Ore / Harvest Flora / Inspect / Emergency Melee)
    const chiselEnemy = controller.getAimedEnemy(renderer, 3.6);
    const chiselTargetValid = Boolean(
      chiselEnemy &&
        (state.enemies[chiselEnemy.enemyId] ||
          state.stalkStriders?.[chiselEnemy.enemyId] ||
          state.duneWeavers?.[chiselEnemy.enemyId] ||
          state.tetherUrchins?.[chiselEnemy.enemyId] ||
          (state.tickNests?.[chiselEnemy.enemyId] && state.tickNests[chiselEnemy.enemyId].mode !== 'destroyed') ||
          (state.sporeTicks?.[chiselEnemy.enemyId] && state.sporeTicks[chiselEnemy.enemyId].mode !== 'exploding'))
    );
    if (
      chiselEnemy &&
      chiselTargetValid &&
      raycastCombatObstacles(
        state,
        controller.position.x,
        controller.position.y,
        controller.position.z,
        chiselEnemy.hitPoint.x,
        chiselEnemy.hitPoint.y,
        chiselEnemy.hitPoint.z,
        { ignoreGlass: false }
      ) === null
    ) {
      renderer.viewmodel.triggerAction('mine');
      audioEngine.play('sfx_chisel_mine_rock');
      renderer.spawnImpactSparks(chiselEnemy.hitPoint, '#b8e617', 6);
      const res = transport.sendCommand({
        type: 'ATTACK_ENEMY',
        playerId: transport.localPlayerId,
        enemyId: chiselEnemy.enemyId,
        damage: 14,
        weapon: 'chisel',
        knockbackX: -Math.sin(controller.yaw) * 0.7,
        knockbackZ: -Math.cos(controller.yaw) * 0.7,
      });
      if (res.message) ui.showToast(res.message);
      return;
    }
    if (!target) {
      renderer.viewmodel.triggerAction('mine');
      return;
    }
    const key = tileKey(target.gx, target.gz);
    if (target.floraId && state.flora[target.floraId]) {
      performFloraStrike(target.floraId);
      mineRepeatTimer = MINE_REPEAT_INTERVAL;
    } else if (target.chunkProp) {
      performChunkPropStrike(target.chunkProp, target.hitX, target.hitY, target.hitZ);
      mineRepeatTimer = MINE_REPEAT_INTERVAL;
    } else if (target.trainCarId) {
      const car = (state.trainCars ?? []).find((c) => c.id === target.trainCarId);
      if (car?.consistId && ui.openTrainConsistInspector(car.consistId, state)) {
        renderer.viewmodel.triggerAction('inspect');
      }
    } else if (getBuildingAtTile(state.buildings, target.gx, target.gz)) {
      const bld = getBuildingAtTile(state.buildings, target.gx, target.gz)!;
      renderer.viewmodel.triggerAction('inspect');
      ui.openInspector(bld.gx, bld.gz, state);
    } else if (state.nodes[key]) {
      performMineStrike(target.gx, target.gz);
      mineRepeatTimer = MINE_REPEAT_INTERVAL;
    } else {
      renderer.viewmodel.triggerAction('mine');
    }
    return;
  }

  // Dedicated Build Gun: Dismantle Mode ([F]) — instant 1-click removal of any Building, Structure, Zipline, Rail, or Train Car
  if (activeTool === 'dismantle') {
    const target = controller.getTargetTile(renderer, true, 42);
    if (!target) {
      ui.showToast('Aim at a Building, Structure, Rail, Train, or Zipline to dismantle (F / ESC to exit)');
      return;
    }
    if (target.trainCarId) {
      performTrainCarDismantleAction(target.trainCarId);
      return;
    }
    if (target.railSegId) {
      performRailDismantleAction(target.railSegId);
      return;
    }
    if (target.ziplineId) {
      performZiplineDismantleAction(target.ziplineId);
      return;
    }
    const bKey = !target.floraId && !target.chunkProp && !target.structureKey ? tileKey(target.gx, target.gz) : null;
    if (bKey && state.buildings[bKey]) {
      performDismantleAction(target.gx, target.gz);
    } else if (target.structureKey && state.structures[target.structureKey]) {
      performStructureDismantleAction(target.structureKey);
    } else {
      ui.showToast('Aim at a Building, Structure, Rail, Train, or Zipline to dismantle (F / ESC to exit)');
    }
    return;
  }

  const isTrainTool =
    activeTool === 'train_track' || activeTool === 'train_station' || isTrainCarType(activeTool);
  const buildReach = isTrainTool || railDragStart ? 56 : beltDragStart || pipeDragStart || wireStartTile ? 46 : 28;
  const target = controller.getTargetTile(renderer, shouldHitEntitiesForActiveTool(), buildReach);

  // Architectural structures can snap magnetically to elevated blocks even when aiming against open sky (target === null)!
  if (isStructureType(activeTool)) {
    const placed = resolveStructurePlacement(state, target, activeTool, buildDir, buildReach);
    if (!placed) return;
    if (!placed.valid) {
      if (placed.reason) ui.showToast(placed.reason);
      return;
    }
    const res = transport.sendCommand({
      type: 'PLACE_STRUCTURE',
      playerId: transport.localPlayerId,
      structureType: activeTool,
      gx: placed.gx,
      gz: placed.gz,
      level: placed.level,
      dir: placed.dir,
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('place');
      audioEngine.play('sfx_build_place');
    }
    if (res.message) ui.showToast(res.message);
    return;
  }

  if (!target) return;
  const key = tileKey(target.gx, target.gz);

  if (activeTool === 'wire') {
    const b = getBuildingAtTile(state.buildings, target.gx, target.gz);
    if (!b || !isPowerCapable(b.type)) {
      if (wireStartTile) {
        wireStartTile = null;
        ui.showToast('Cable cancelled');
      } else {
        ui.showToast('Aim at a Power Pole, Biomass Burner, or Machine to connect a cable');
      }
      return;
    }

    const bKey = tileKey(b.gx, b.gz);
    if (!wireStartTile) {
      const used = state.powerLines.filter((l) => l.fromKey === bKey || l.toKey === bKey).length;
      const max = POWER_SPECS[b.type].maxConnections;
      if (used >= max) {
        ui.showToast(`${BUILDINGS[b.type].name} ports full (${used}/${max})`);
        return;
      }
      wireStartTile = { gx: b.gx, gz: b.gz };
      renderer.viewmodel.triggerAction('rotate');
      audioEngine.play('sfx_build_snap');
      ui.showToast(`Cable anchored on ${BUILDINGS[b.type].code} — select target unit`);
    } else {
      const res = transport.sendCommand({
        type: 'CONNECT_POWER',
        playerId: transport.localPlayerId,
        fromGx: wireStartTile.gx,
        fromGz: wireStartTile.gz,
        toGx: b.gx,
        toGz: b.gz,
      });
      if (res.ok) {
        renderer.viewmodel.triggerAction('place');
        audioEngine.play('sfx_power_connect');
        wireStartTile = null;
      }
      if (res.message) ui.showToast(res.message);
    }
  } else if (isBeltType(activeTool)) {
    const aimedDirect = state.buildings[tileKey(target.gx, target.gz)];
    // Direct 1-click in-place belt upgrade when aiming at an existing belt of a different tier!
    if (!beltDragStart && aimedDirect && isBeltType(aimedDirect.type) && aimedDirect.type !== activeTool) {
      const res = transport.sendCommand({
        type: 'UPGRADE_BUILDING',
        playerId: transport.localPlayerId,
        gx: aimedDirect.gx,
        gz: aimedDirect.gz,
        targetType: activeTool,
      });
      if (res.ok) {
        renderer.viewmodel.triggerAction('place');
        audioEngine.play('sfx_build_upgrade');
      }
      if (res.message) ui.showToast(res.message);
      return;
    }

    const anchor = resolveBeltAnchor(state, target);
    if (!beltDragStart) {
      const check = isSingleBeltTileValid(state, anchor.gx, anchor.gz);
      if (!check.valid) {
        if (check.reason) ui.showToast(check.reason);
        return;
      }
      beltDragStart = anchor;
      beltCurveFlip = 0;
      buildDir = anchor.dir;
      renderer.viewmodel.triggerAction('rotate');
      audioEngine.play('sfx_build_snap');
      ui.showToast(
        `${BUILDINGS[activeTool].name} anchored at ${anchor.label ?? `(${anchor.gx}, ${anchor.gz})`} — drag & click to build (R flip curve • ESC cancel)`
      );
      return;
    }

    const plan = computeBeltRunPlan(state, transport.localPlayerId, beltDragStart, anchor, beltCurveFlip, activeTool);
    if (!plan.valid) {
      ui.showToast(plan.reason ?? 'Invalid belt run — adjust aim or press R to flip curve');
      return;
    }

    const res = transport.sendCommand({
      type: 'PLACE_BELT_RUN',
      playerId: transport.localPlayerId,
      segments: plan.segments,
      beltType: activeTool,
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('place');
      audioEngine.play('sfx_build_snap');
      const lastSeg = plan.segments[plan.segments.length - 1];
      if (lastSeg) buildDir = lastSeg.dir;
      beltDragStart = null;
      beltCurveFlip = 0;
      lastBeltPreviewTileKey = null;
      beltManualRotateTileKey = null;
    }
    if (res.message) ui.showToast(res.message);
  } else if (activeTool === 'pipe') {
    const anchor = resolvePipeAnchor(state, target);
    if (!pipeDragStart) {
      const check = isSingleBeltTileValid(state, anchor.gx, anchor.gz);
      if (!check.valid) {
        if (check.reason) ui.showToast(check.reason);
        return;
      }
      pipeDragStart = anchor;
      pipeCurveFlip = 0;
      buildDir = anchor.dir;
      renderer.viewmodel.triggerAction('rotate');
      audioEngine.play('sfx_build_snap');
      ui.showToast(
        `Pipe anchored at ${anchor.label ?? `(${anchor.gx}, ${anchor.gz})`} — drag & click to build (R flip bend • ESC cancel)`
      );
      return;
    }

    const plan = computePipeRunPlan(state, transport.localPlayerId, pipeDragStart, anchor, pipeCurveFlip);
    if (!plan.valid) {
      ui.showToast(plan.reason ?? 'Invalid pipeline shape — adjust aim or press R to flip bend');
      return;
    }

    const res = transport.sendCommand({
      type: 'PLACE_PIPE_RUN',
      playerId: transport.localPlayerId,
      segments: plan.segments.map((s) => ({ gx: s.gx, gz: s.gz, dir: s.dir })),
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('place');
      audioEngine.play('sfx_build_snap');
      const lastSeg = plan.segments[plan.segments.length - 1];
      if (lastSeg) buildDir = lastSeg.dir;
      pipeDragStart = null;
      pipeCurveFlip = 0;
      lastBeltPreviewTileKey = null;
      beltManualRotateTileKey = null;
    }
    if (res.message) ui.showToast(res.message);
  } else if (activeTool === 'train_track') {
    const wx = target.hitX ?? target.gx * TILE_SIZE;
    const wz = target.hitZ ?? target.gz * TILE_SIZE;
    const wy = target.hitY ?? getTerrainHeight(wx, wz);
    if (!railDragStart) {
      const anchor = resolveRailAnchor(state, wx, wy, wz, buildDir);
      railDragStart = anchor;
      railStyleOverride = 'auto';
      renderer.viewmodel.triggerAction('rotate');
      audioEngine.play('sfx_build_snap');
      const snapTxt = anchor.snapped
        ? anchor.snapLabel || 'MAGLEV RAIL'
        : `(${Math.round(anchor.x)}, ${Math.round(anchor.z)})`;
      ui.showToast(`TR-00 anchored at ${snapTxt} — aim & click to lay track (R style • ESC cancel)`);
      return;
    }
    const endAnchor = resolveRailAnchor(state, wx, wy, wz, buildDir, railDragStart.snappedSegId);
    const plan = computeRailPlan(state, railDragStart, endAnchor, railStyleOverride, 'player');
    if (!plan.valid || !plan.segment) {
      ui.showToast(plan.reason ?? 'Invalid TR-00 Maglev rail span');
      return;
    }
    const seg = plan.segment;
    const res = transport.sendCommand({
      type: 'PLACE_RAIL_SEGMENT',
      playerId: transport.localPlayerId,
      startX: seg.startX,
      startY: seg.startY,
      startZ: seg.startZ,
      startTx: seg.startTx,
      startTz: seg.startTz,
      endX: seg.endX,
      endY: seg.endY,
      endZ: seg.endZ,
      endTx: seg.endTx,
      endTz: seg.endTz,
      style: seg.style === 'viaduct' ? 'viaduct' : 'ground',
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('place');
      audioEngine.play('sfx_build_snap');
      railDragStart = null;
      railStyleOverride = 'auto';
    }
    if (res.message) ui.showToast(res.message);
  } else if (isTrainCarType(activeTool)) {
    const wx = target.hitX ?? target.gx * TILE_SIZE;
    const wz = target.hitZ ?? target.gz * TILE_SIZE;
    const wy = target.hitY ?? getTerrainHeight(wx, wz);
    const res = transport.sendCommand({
      type: 'PLACE_TRAIN_CAR',
      playerId: transport.localPlayerId,
      carType: activeTool,
      worldX: wx,
      worldY: wy,
      worldZ: wz,
      facingSign: trainCarFacingSign,
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('place');
      audioEngine.play('sfx_build_place');
    }
    if (res.message) ui.showToast(res.message);
  } else {
    const existingForUpgrade = getBuildingAtTile(state.buildings, target.gx, target.gz);
    const isUpgrade = Boolean(existingForUpgrade && canUpgradeBuildingInPlace(existingForUpgrade.type, activeTool));
    let placeGx = target.gx;
    let placeGz = target.gz;
    let placeDir = buildDir;
    let baseYOverride: number | undefined;
    if (activeTool === 'train_station' && !isUpgrade) {
      const stationSnap = resolveStationRailSnap(state, target.gx, target.gz, buildDir);
      placeGx = stationSnap.gx;
      placeGz = stationSnap.gz;
      placeDir = stationSnap.dir;
      if (stationSnap.snapped) {
        baseYOverride = stationSnap.baseYOverride;
      }
    }
    const res = transport.sendCommand({
      type: 'PLACE_BUILDING',
      playerId: transport.localPlayerId,
      buildingType: activeTool,
      gx: placeGx,
      gz: placeGz,
      dir: placeDir,
      baseYOverride,
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('place');
      audioEngine.play(isUpgrade ? 'sfx_build_upgrade' : 'sfx_build_place');
    }
    if (res.message) ui.showToast(res.message);
  }
}

const BLAST_DOOR_INTERACT_RANGE = 8.0;

function findInteractableBlastDoor(
  state: WorldState,
  target: TargetTile | null
): { key: string; doorOpen: boolean; hostileLocked: boolean } | null {
  if (target?.structureKey) {
    const st = state.structures[target.structureKey];
    if (st && st.type === 'blast_door' && target.distance <= BLAST_DOOR_INTERACT_RANGE) {
      return {
        key: target.structureKey,
        doorOpen: Boolean(st.doorOpen),
        hostileLocked: (st.teamId ?? 'player') !== 'player',
      };
    }
  }
  // Proximity + facing fallback so you can press [E] while facing an open 4m×4m doorway or button jamb
  const lookX = -Math.sin(controller.yaw);
  const lookZ = -Math.cos(controller.yaw);
  let bestKey: string | null = null;
  let bestOpen = false;
  let bestHostile = false;
  let bestDist = 4.5;
  for (const [sKey, s] of Object.entries(state.structures)) {
    if (s.type !== 'blast_door') continue;
    const { dx, dz } = dirDelta(s.dir);
    const { cx, cz } = getStructureWorldCenter(s.gx, s.gz);
    const doorX = cx + dx * (STRUCTURE_HALF - 0.24);
    const doorZ = cz + dz * (STRUCTURE_HALF - 0.24);
    const doorY = s.level * FLOOR_HEIGHT + 1.6;
    const dist = Math.hypot(doorX - controller.position.x, doorY - controller.position.y, doorZ - controller.position.z);
    if (dist > bestDist) continue;
    const horizLen = Math.hypot(doorX - controller.position.x, doorZ - controller.position.z);
    if (horizLen > 0.25) {
      const dot = ((doorX - controller.position.x) * lookX + (doorZ - controller.position.z) * lookZ) / horizLen;
      if (dot < 0.35) continue;
    }
    bestDist = dist;
    bestKey = sKey;
    bestOpen = Boolean(s.doorOpen);
    bestHostile = (s.teamId ?? 'player') !== 'player';
  }
  return bestKey ? { key: bestKey, doorOpen: bestOpen, hostileLocked: bestHostile } : null;
}

function findNearbySalvageCrate(state: WorldState): SalvageCrateEntity | null {
  const crates = state.salvageCrates ?? [];
  if (crates.length === 0) return null;
  const px = controller.position.x;
  const pz = controller.position.z;
  const lookX = -Math.sin(controller.yaw);
  const lookZ = -Math.cos(controller.yaw);
  let best: SalvageCrateEntity | null = null;
  let bestScore = Infinity;
  for (const c of crates) {
    const dx = c.x - px;
    const dz = c.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist > 5.8) continue;
    const dot = dist > 0.01 ? (dx * lookX + dz * lookZ) / dist : 1;
    // Prefer crates directly in front of crosshair, while still allowing close walk-up pickup
    if (dist > 2.8 && dot < 0.45) continue;
    const score = dist - dot * 1.4;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function performInspectAction(): void {
  if (controller.ridingZipline) {
    controller.detachZipline(false);
    ui.showToast('Dismounted Zipline');
    return;
  }

  const state = transport.getWorldState();

  // Check if standing next to / aiming at a dropped 50%-refund Salvage Box
  const nearSalvage = findNearbySalvageCrate(state);
  if (nearSalvage) {
    const res = transport.sendCommand({
      type: 'COLLECT_SALVAGE_CRATE',
      playerId: transport.localPlayerId,
      crateId: nearSalvage.id,
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('inspect');
      audioEngine.play('sfx_salvage_pickup');
      if (res.message) ui.showToast(res.message);
    }
    return;
  }

  const target = controller.getTargetTile(renderer, true);

  // Check if aiming at or standing directly in front of an AR-07 Armored Blast Door button
  const doorHit = findInteractableBlastDoor(state, target);
  if (doorHit) {
    const res = transport.sendCommand({
      type: 'TOGGLE_STRUCTURE_DOOR',
      playerId: transport.localPlayerId,
      key: doorHit.key,
    });
    if (res.ok) {
      renderer.viewmodel.triggerAction('inspect');
      const doorSt = state.structures[doorHit.key];
      const doorCenter = doorSt ? getStructureWorldCenter(doorSt.gx, doorSt.gz) : { cx: controller.position.x, cz: controller.position.z };
      audioEngine.play3D(
        doorHit.doorOpen ? 'sfx_blast_door_close' : 'sfx_blast_door_open',
        doorCenter.cx,
        controller.position.y,
        doorCenter.cz
      );
      if (res.message) ui.showToast(res.message);
    } else if (res.message) {
      ui.showToast(res.message);
    }
    return;
  }

  // Repair damaged non-door architectural block when looking directly at it with [E]
  if (target?.structureKey && target.distance <= 7.5) {
    const st = state.structures[target.structureKey];
    if (st && st.type !== 'blast_door') {
      const maxHp = st.maxHp ?? getBuildingMaxHp(st.type);
      const curHp = st.hp ?? maxHp;
      if (curHp < maxHp) {
        const res = transport.sendCommand({
          type: 'REPAIR_STRUCTURE',
          playerId: transport.localPlayerId,
          key: target.structureKey,
        });
        if (res.ok) {
          renderer.viewmodel.triggerAction('inspect');
          audioEngine.play('sfx_structure_repair');
          if (res.message) ui.showToast(res.message);
        }
        return;
      }
    }
  }

  // Check if aiming directly at a close zipline OR standing within grab radius of any deployed zipline
  const lookDirX = -Math.sin(controller.yaw);
  const lookDirZ = -Math.cos(controller.yaw);
  const nearZip = findNearestZipline(
    state.ziplines ?? [],
    controller.position.x,
    controller.position.y,
    controller.position.z,
    lookDirX,
    lookDirZ
  );
  if (nearZip) {
    controller.attachZipline(nearZip.zipline.id, nearZip.t, nearZip.direction);
    ui.showToast('ZIPPING — [SHIFT] Boost • [S] Reverse • [SPACE] Jump Off • [E] Dismount');
    return;
  }
  if (target?.ziplineId && target.distance <= 5.2) {
    const aimedZl = (state.ziplines ?? []).find((z) => z.id === target.ziplineId);
    if (aimedZl) {
      const hitZip = findNearestZipline(
        [aimedZl],
        controller.position.x,
        controller.position.y,
        controller.position.z,
        lookDirX,
        lookDirZ,
        6.0
      );
      if (hitZip) {
        controller.attachZipline(hitZip.zipline.id, hitZip.t, hitZip.direction);
        ui.showToast('ZIPPING — [SHIFT] Boost • [S] Reverse • [SPACE] Jump Off • [E] Dismount');
        return;
      }
    }
  }

  if (!target) return;
  if (target.trainCarId) {
    const car = (state.trainCars ?? []).find((c) => c.id === target.trainCarId);
    if (car?.consistId && ui.openTrainConsistInspector(car.consistId, state)) {
      renderer.viewmodel.triggerAction('inspect');
      return;
    }
  }
  const inspectedBld = getBuildingAtTile(state.buildings, target.gx, target.gz);
  if (inspectedBld) {
    renderer.viewmodel.triggerAction('inspect');
    ui.openInspector(inspectedBld.gx, inspectedBld.gz, state);
  }
}

function performDismantleAction(gx: number, gz: number): void {
  const res = transport.sendCommand({
    type: 'REMOVE_BUILDING',
    playerId: transport.localPlayerId,
    gx,
    gz,
  });
  if (res.ok) {
    renderer.viewmodel.triggerAction('dismantle');
    audioEngine.play('sfx_build_dismantle');
  }
  if (res.message) ui.showToast(res.message);
}

function performStructureDismantleAction(key: string): void {
  const res = transport.sendCommand({
    type: 'REMOVE_STRUCTURE',
    playerId: transport.localPlayerId,
    key,
  });
  if (res.ok) {
    renderer.viewmodel.triggerAction('dismantle');
    audioEngine.play('sfx_build_dismantle');
  }
  if (res.message) ui.showToast(res.message);
}

function performZiplineDismantleAction(ziplineId: string): void {
  const res = transport.sendCommand({
    type: 'REMOVE_ZIPLINE',
    playerId: transport.localPlayerId,
    ziplineId,
  });
  if (res.ok) {
    renderer.viewmodel.triggerAction('dismantle');
    audioEngine.play('sfx_build_dismantle');
  }
  if (res.message) ui.showToast(res.message);
}

function performRailDismantleAction(railId: string): void {
  const res = transport.sendCommand({
    type: 'REMOVE_RAIL_SEGMENT',
    playerId: transport.localPlayerId,
    railId,
  });
  if (res.ok) {
    renderer.viewmodel.triggerAction('dismantle');
    audioEngine.play('sfx_build_dismantle');
  }
  if (res.message) ui.showToast(res.message);
}

function performTrainCarDismantleAction(carId: string): void {
  const res = transport.sendCommand({
    type: 'REMOVE_TRAIN_CAR',
    playerId: transport.localPlayerId,
    carId,
  });
  if (res.ok) {
    renderer.viewmodel.triggerAction('dismantle');
    audioEngine.play('sfx_build_dismantle');
  }
  if (res.message) ui.showToast(res.message);
}

function performClusterDetonate(): void {
  if (clusterDetonateCooldown > 0) return;
  const res = transport.sendCommand({
    type: 'DETONATE_CLUSTER_CHARGES',
    playerId: transport.localPlayerId,
  });
  if (!res.ok) {
    if (res.message) ui.showToast(res.message);
    return;
  }
  clusterDetonateCooldown = CLUSTER_DETONATE_COOLDOWN;
  renderer.viewmodel.triggerAction('cluster_detonate');
  audioEngine.play('sfx_cluster_detonator');
  const nextState = transport.getWorldState();
  const left = nextState.players[transport.localPlayerId]?.inventory.ord_cluster ?? 0;
  renderer.viewmodel.setClusterChargeState(left > 0, (nextState.clusterCharges ?? []).length);
  if (res.message) ui.showToast(`💥 ${res.message}`);
}

// Keyboard bindings
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (ui.isBriefingModalOpen()) {
      ui.acknowledgeAndCloseBriefing();
    } else if (ui.isAnyModalOpen()) {
      ui.closeModals();
    } else if (beltDragStart) {
      beltDragStart = null;
      beltCurveFlip = 0;
      ui.showToast('Belt drag cancelled');
    } else if (pipeDragStart) {
      pipeDragStart = null;
      pipeCurveFlip = 0;
      ui.showToast('Pipe drag cancelled');
    } else if (railDragStart) {
      railDragStart = null;
      railStyleOverride = 'auto';
      ui.showToast('Maglev rail drag cancelled');
    } else if (wireStartTile) {
      wireStartTile = null;
      ui.showToast('Cable cancelled');
    } else if (activeTool !== 'interact') {
      exitBuildMode();
    }
    return;
  }

  // Allow typing freely inside Build Catalog, Directory, or Save Slot inputs
  if (ui.isSearchFocused()) return;

  if (e.code === 'F6') {
    e.preventDefault();
    saveToSlot({
      slotId: QUICKSAVE_SLOT_ID,
      slotName: 'Quick Save',
      isQuickSave: true,
    });
    return;
  }

  if (e.code === 'F9') {
    e.preventDefault();
    if (saveManager.hasSlot(QUICKSAVE_SLOT_ID)) {
      loadFromSlot(QUICKSAVE_SLOT_ID);
    } else {
      const latest = saveManager.getMostRecentSlotMeta();
      if (latest) {
        loadFromSlot(latest.id);
      } else {
        ui.showToast('No Quick Save found — press [F6] to Quick Save');
      }
    }
    return;
  }

  if (e.code === 'F8') {
    e.preventDefault();
    ui.toggleDevDirector(transport.getWorldState());
    return;
  }

  if (e.code === 'KeyO') {
    e.preventDefault();
    if (satelliteView.active) {
      satelliteView.close(controller.position.x, controller.position.z);
    } else {
      ui.requestOpenSatelliteView(transport.getWorldState(), controller.position.x, controller.position.z, {
        altitude: 120,
        initialMode: 'scout',
      });
    }
    return;
  }

  if (e.code === 'KeyQ') {
    e.preventDefault();
    if (satelliteView.active) satelliteView.close(controller.position.x, controller.position.z);
    toggleBuildCatalog();
    return;
  }

  if (e.code === 'Tab' || e.code === 'KeyI') {
    e.preventDefault();
    if (satelliteView.active) satelliteView.close(controller.position.x, controller.position.z);
    ui.toggleCraftModal(transport.getWorldState());
    return;
  }

  if (e.code === 'KeyC') {
    e.preventDefault();
    if (satelliteView.active) satelliteView.close(controller.position.x, controller.position.z);
    ui.toggleDirectoryModal(transport.getWorldState());
    return;
  }

  if (e.code === 'KeyH') {
    e.preventDefault();
    if (satelliteView.active) satelliteView.close(controller.position.x, controller.position.z);
    ui.openGuideOrManual(transport.getWorldState());
    return;
  }

  if (ui.isAnyModalOpen()) return;

  const slot = HOTBAR_TOOLS.find((t) => `Digit${t.key}` === e.code);
  if (slot) {
    selectTool(slot.id);
    return;
  }

  if (e.code === 'KeyB') {
    toggleBuildBarMode();
  } else if (e.code === 'KeyF') {
    selectTool('dismantle');
  } else if (e.code === 'KeyZ') {
    cycleHandItem(1);
  } else if (e.code === 'KeyV') {
    performScannerPing(transport.getWorldState());
  } else if (e.code === 'KeyR') {
    const state = transport.getWorldState();
    const target = activeTool === 'interact' ? controller.getTargetTile(renderer, true) : null;
    const aimedStruct =
      target?.structureKey && target.distance <= 7.5 ? state.structures[target.structureKey] : undefined;
    const aimedStructDamaged =
      aimedStruct && (aimedStruct.hp ?? getBuildingMaxHp(aimedStruct.type)) < (aimedStruct.maxHp ?? getBuildingMaxHp(aimedStruct.type));
    if (activeTool === 'interact' && aimedStructDamaged && target?.structureKey) {
      const res = transport.sendCommand({
        type: 'REPAIR_STRUCTURE',
        playerId: transport.localPlayerId,
        key: target.structureKey,
      });
      if (res.ok) {
        renderer.viewmodel.triggerAction('inspect');
        audioEngine.play('sfx_structure_repair');
        if (res.message) ui.showToast(res.message);
      }
    } else if (activeTool === 'interact' && activeHandItem === 'spike_gun') {
      startSpikeReload();
    } else {
      rotateBuildDir();
    }
  } else if (e.code === 'KeyM') {
    const muted = audioEngine.toggleMute();
    ui.showToast(muted ? '🔇 Audio Muted [M]' : '🔊 Audio Unmuted [M]');
  } else if (e.code === 'KeyE') {
    performInspectAction();
  } else if (e.code === 'KeyX') {
    dismantleKeyHeld = true;
  }
});

// Mouse wheel cycles handheld weapons/utilities cleanly when in Hand Mode
window.addEventListener(
  'wheel',
  (e) => {
    if (ui.isAnyModalOpen()) return;
    if (activeTool !== 'interact') return;
    if (Math.abs(e.deltaY) < 4) return;
    cycleHandItem(e.deltaY > 0 ? 1 : -1);
  },
  { passive: true }
);

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyX') {
    dismantleKeyHeld = false;
  }
});

// Mouse click & hold: lock pointer and perform primary action (hold LMB to continuously mine ore)
canvas.addEventListener('mousedown', (e) => {
  if (ui.isAnyModalOpen()) return;
  if (e.button === 2) {
    if (controller.locked) {
      if (beltDragStart) {
        beltDragStart = null;
        beltCurveFlip = 0;
        ui.showToast('Belt drag cancelled');
      } else if (pipeDragStart) {
        pipeDragStart = null;
        pipeCurveFlip = 0;
        ui.showToast('Pipe drag cancelled');
      } else if (railDragStart) {
        railDragStart = null;
        railStyleOverride = 'auto';
        ui.showToast('Maglev rail drag cancelled');
      } else if (wireStartTile) {
        wireStartTile = null;
        ui.showToast('Cable cancelled');
      } else if (activeTool !== 'interact') {
        exitBuildMode();
      } else if (activeHandItem === 'cluster_charge') {
        performClusterDetonate();
      }
    } else if (activeTool === 'interact' && activeHandItem === 'cluster_charge') {
      rmbDownPos = { x: e.clientX, y: e.clientY };
    }
    return;
  }
  if (e.button !== 0) return;
  mousePrimaryHeld = true;
  if (!controller.locked) {
    controller.requestLock();
  }
  performPrimaryAction();
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mousePrimaryHeld = false;
  if (e.button === 2 && rmbDownPos) {
    const moved = Math.hypot(e.clientX - rmbDownPos.x, e.clientY - rmbDownPos.y);
    rmbDownPos = null;
    if (moved < 6 && !ui.isAnyModalOpen() && activeTool === 'interact' && activeHandItem === 'cluster_charge') {
      performClusterDetonate();
    }
  }
});

window.addEventListener('blur', () => {
  mousePrimaryHeld = false;
  dismantleKeyHeld = false;
  dismantleProgress = 0;
  dismantleTargetKey = null;
  dismantleWaitRelease = false;
});

// Main loop: gamepad poll + fixed-step simulation + variable-rate 3D rendering
let lastTime = performance.now();
let hudTimer = 0;
let fpsFrameCount = 0;
let fpsAccumSec = 0;
let smoothedFps = 60;
let gpDpadUpHoldSec = 0;
let gpDpadUpConsumedHold = false;
const GP_DPAD_UP_DISMISS_HOLD_SEC = 0.42;

function frame(now: number): void {
  requestAnimationFrame(frame);

  const rawDt = Math.max(0.0001, (now - lastTime) / 1000);
  const dt = Math.min(rawDt, 0.1);
  lastTime = now;
  fpsFrameCount++;
  fpsAccumSec += rawDt;
  if (fpsAccumSec >= 0.4) {
    smoothedFps = fpsFrameCount / fpsAccumSec;
    fpsFrameCount = 0;
    fpsAccumSec = 0;
  }

  // 1. Poll Xbox / standard gamepad & handle controller button actions
  const gp = inputManager.poll(dt);

  if (gp.buildTogglePressed) {
    gpDpadUpHoldSec = 0;
    gpDpadUpConsumedHold = false;
    if (satelliteView.active) satelliteView.close(controller.position.x, controller.position.z);
    toggleBuildCatalog();
  } else if (gp.craftTogglePressed) {
    gpDpadUpHoldSec = 0;
    gpDpadUpConsumedHold = false;
    if (satelliteView.active) satelliteView.close(controller.position.x, controller.position.z);
    ui.toggleCraftModal(transport.getWorldState());
  } else if (satelliteView.active) {
    gpDpadUpHoldSec = 0;
    gpDpadUpConsumedHold = false;
    virtualCursor.hide();
    satelliteView.handleGamepadInput(dt, gp, transport.getWorldState());
  } else if (ui.isAnyModalOpen()) {
    gpDpadUpHoldSec = 0;
    gpDpadUpConsumedHold = false;
    if (gp.cancelPressed) {
      if (ui.isBriefingModalOpen()) {
        ui.acknowledgeAndCloseBriefing();
      } else {
        ui.closeModals();
      }
    } else if (ui.isBuildCatalogOpen() && gp.tabPrevPressed) {
      ui.cycleBuildCategory(-1, transport.getWorldState());
    } else if (ui.isBuildCatalogOpen() && gp.tabNextPressed) {
      ui.cycleBuildCategory(1, transport.getWorldState());
    } else if (ui.isCraftModalOpen() && !ui.isMapViewOpen() && gp.tabPrevPressed) {
      ui.cycleRunnerHubTab(transport.getWorldState(), -1);
    } else if (ui.isCraftModalOpen() && !ui.isMapViewOpen() && gp.tabNextPressed) {
      ui.cycleRunnerHubTab(transport.getWorldState(), 1);
    } else if (ui.handleGamepadModalShortcuts(gp, transport.getWorldState())) {
      // Handled modal-specific [X]/[Y] shortcut inside Briefing Spotlight, 04 Milestones, or 05 Field Manual
    } else if (inputManager.mode === 'gamepad') {
      if (!virtualCursor.isVisible()) {
        virtualCursor.showCentered(ui.getActiveModalElement());
      }
      const prePos = virtualCursor.getPosition();
      const skipRsScroll = ui.isCursorOverMapCanvas(prePos.x, prePos.y);
      virtualCursor.update(dt, gp, ui.getActiveModalElement(), skipRsScroll);
      if (ui.isMapViewOpen()) {
        const curPos = virtualCursor.getPosition();
        ui.handleGamepadMapControls(dt, gp, curPos.x, curPos.y, () => virtualCursor.pulseClick());
      }
    }
  } else {
    // D-Pad Up: Tap = Open Active Briefing Card / 05 Field Manual (parity with [H]);
    // Hold (0.42s) while a Briefing Pop-Up Toast is visible = Dismiss toast cleanly.
    if (gp.dpadUpHeld) {
      gpDpadUpHoldSec += dt;
      if (!gpDpadUpConsumedHold && ui.hasActiveBriefingToast() && gpDpadUpHoldSec >= GP_DPAD_UP_DISMISS_HOLD_SEC) {
        gpDpadUpConsumedHold = true;
        ui.dismissActiveBriefingToast();
      }
    } else if (gpDpadUpHoldSec > 0) {
      const wasTap = !gpDpadUpConsumedHold;
      gpDpadUpHoldSec = 0;
      gpDpadUpConsumedHold = false;
      if (wasTap) {
        ui.openGuideOrManual(transport.getWorldState());
      }
    }

    if (gp.dpadDownPressed) {
      selectTool('dismantle');
    } else if (gp.dpadLeftPressed) {
      if (activeTool !== 'interact') {
        exitBuildMode();
      } else {
        cycleHandItem(1);
      }
    } else if (gp.dpadRightPressed) {
      if (activeTool === 'interact') {
        toggleBuildBarMode();
      } else {
        cycleTool(1);
      }
    } else {
      if (gp.scanPressed) performScannerPing(transport.getWorldState());
      if (gp.prevToolPressed) cycleTool(-1);
      if (gp.nextToolPressed) cycleTool(1);
      if (gp.rotatePressed) {
        if (activeTool === 'interact' && activeHandItem === 'spike_gun') {
          startSpikeReload();
        } else {
          rotateBuildDir();
        }
      }
      if (gp.inspectPressed) performInspectAction();
      if (gp.primaryPressed) performPrimaryAction();
      if (gp.dismantlePressed && activeTool === 'interact' && activeHandItem === 'cluster_charge') {
        performClusterDetonate();
        dismantleWaitRelease = true;
      }
      if (gp.cancelPressed) {
        if (beltDragStart) {
          beltDragStart = null;
          beltCurveFlip = 0;
          ui.showToast('Belt drag cancelled');
        } else if (pipeDragStart) {
          pipeDragStart = null;
          pipeCurveFlip = 0;
          ui.showToast('Pipe drag cancelled');
        } else if (railDragStart) {
          railDragStart = null;
          railStyleOverride = 'auto';
          ui.showToast('Maglev rail drag cancelled');
        } else if (wireStartTile) {
          wireStartTile = null;
          ui.showToast('Cable cancelled');
        } else {
          // 1-button console toggle between Handheld Weapon Loadout <-> Build Hotbar!
          toggleBuildBarMode();
        }
      }
    }
  }

  // Arc Stun Baton melee swing cooldown + hold-to-swing combo cadence
  if (batonSwingCooldown > 0) {
    batonSwingCooldown = Math.max(0, batonSwingCooldown - dt);
  }
  if (spikeFireCooldown > 0) {
    spikeFireCooldown = Math.max(0, spikeFireCooldown - dt);
  }
  if (pulseFireCooldown > 0) {
    pulseFireCooldown = Math.max(0, pulseFireCooldown - dt);
  }
  if (spikeReloadState) {
    if (activeTool !== 'interact' || activeHandItem !== 'spike_gun' || controller.ridingZipline || ui.isAnyModalOpen()) {
      cancelSpikeReload();
    } else {
      spikeReloadState.elapsed += dt;
      const normT = Math.min(1, spikeReloadState.elapsed / spikeReloadState.duration);
      while (
        spikeReloadState.seatedCount < spikeReloadState.seatTimes.length &&
        normT >= spikeReloadState.seatTimes[spikeReloadState.seatedCount]
      ) {
        const res = transport.sendCommand({
          type: 'RELOAD_SPIKE_GUN',
          playerId: transport.localPlayerId,
          amount: 1,
        });
        spikeReloadState.seatedCount += 1;
        if (res.ok) {
          audioEngine.play('sfx_spike_reload_seat');
          const loadedNow = transport.getWorldState().players[transport.localPlayerId]?.spikeGunLoaded ?? 0;
          renderer.viewmodel.setSpikeLoadedCount(loadedNow);
          ui.renderHandEquipment(activeHandItem, activeTool);
        }
      }
      if (spikeReloadState.elapsed >= spikeReloadState.duration) {
        const loadedNow = transport.getWorldState().players[transport.localPlayerId]?.spikeGunLoaded ?? 0;
        spikeReloadState = null;
        renderer.viewmodel.setSpikeLoadedCount(loadedNow);
        ui.renderHandEquipment(activeHandItem, activeTool);
        ui.showToast(`Spike Launcher Reloaded (${loadedNow}/${SPIKE_GUN_MAX_AMMO})`);
      }
    }
  }
  if (patchKitCooldown > 0) {
    patchKitCooldown = Math.max(0, patchKitCooldown - dt);
  }
  if (ziplineDeployCooldown > 0) {
    ziplineDeployCooldown = Math.max(0, ziplineDeployCooldown - dt);
  }
  if (dropDrillDeployCooldown > 0) {
    dropDrillDeployCooldown = Math.max(0, dropDrillDeployCooldown - dt);
  }
  if (clusterThrowCooldown > 0) {
    clusterThrowCooldown = Math.max(0, clusterThrowCooldown - dt);
  }
  if (clusterDetonateCooldown > 0) {
    clusterDetonateCooldown = Math.max(0, clusterDetonateCooldown - dt);
  }
  if (
    !ui.isAnyModalOpen() &&
    activeTool === 'interact' &&
    activeHandItem === 'arc_baton' &&
    (mousePrimaryHeld || gp.primaryHeld) &&
    batonSwingCooldown <= 0
  ) {
    performPrimaryAction();
  }
  // MIDA Pulse Rifle hold-to-auto-fire rapid cadence
  if (
    !ui.isAnyModalOpen() &&
    activeTool === 'interact' &&
    activeHandItem === 'pulse_rifle' &&
    (mousePrimaryHeld || gp.primaryHeld) &&
    pulseFireCooldown <= 0
  ) {
    performPrimaryAction();
  }

  // Continuous hold-to-mine while holding LMB or Xbox RT with the Kinetic Chisel aimed at an ore node OR tree/bush
  const isHoldingMine =
    !ui.isAnyModalOpen() &&
    activeTool === 'interact' &&
    activeHandItem === 'chisel' &&
    (mousePrimaryHeld || gp.primaryHeld);
  if (isHoldingMine) {
    const mineTarget = controller.getTargetTile(renderer, true);
    const mineState = transport.getWorldState();
    const hitFlora = mineTarget?.floraId ? mineState.flora[mineTarget.floraId] : undefined;
    const hitChunkProp =
      !hitFlora &&
      mineTarget?.chunkProp &&
      (mineState.chunkPropHp?.[mineTarget.chunkProp.propKey] ?? mineTarget.chunkProp.maxHp) > 0
        ? mineTarget.chunkProp
        : undefined;
    const hitNode =
      mineTarget && !hitFlora && !hitChunkProp ? mineState.nodes[tileKey(mineTarget.gx, mineTarget.gz)] : undefined;
    const hitBuilding =
      mineTarget && !hitFlora && !hitChunkProp ? mineState.buildings[tileKey(mineTarget.gx, mineTarget.gz)] : undefined;

    if (hitFlora) {
      mineRepeatTimer -= dt;
      if (mineRepeatTimer <= 0) {
        performFloraStrike(hitFlora.id);
        mineRepeatTimer = MINE_REPEAT_INTERVAL;
      }
    } else if (hitChunkProp) {
      mineRepeatTimer -= dt;
      if (mineRepeatTimer <= 0) {
        performChunkPropStrike(hitChunkProp, mineTarget?.hitX, mineTarget?.hitY, mineTarget?.hitZ);
        mineRepeatTimer = MINE_REPEAT_INTERVAL;
      }
    } else if (mineTarget && hitNode && !hitBuilding) {
      mineRepeatTimer -= dt;
      if (mineRepeatTimer <= 0) {
        performMineStrike(mineTarget.gx, mineTarget.gz);
        mineRepeatTimer = MINE_REPEAT_INTERVAL;
      }
    } else {
      mineRepeatTimer = 0.08;
    }
  } else {
    mineRepeatTimer = 0;
  }

  // 2. Update FPS camera with physical collisions against machines & trees, then dispatch player transform
  const prevYaw = controller.yaw;
  const prevPitch = controller.pitch;
  controller.update(
    dt,
    ui.isAnyModalOpen(),
    transport.getWorldState(),
    gp,
    transport.localPlayerId,
    (fuelItemId) => {
      transport.sendCommand({
        type: 'CONSUME_JETPACK_FUEL',
        playerId: transport.localPlayerId,
        itemId: fuelItemId,
        amount: 1,
      });
    }
  );
  const jpHud = controller.jetpackHudState;
  const stridersHud = controller.stridersHudState;
  ui.updateJetpackHud(jpHud);
  ui.updateStridersHud(stridersHud);
  if (stridersHud.didBoostJump) {
    const feetPos = controller.position.clone();
    feetPos.y -= 1.55;
    renderer.spawnJetpackExhaust(feetPos, '#d946ef', true);
  }
  if (jpHud.isThrusting) {
    jetpackExhaustTimer -= dt;
    if (jpHud.didTapBurst || jetpackExhaustTimer <= 0) {
      jetpackExhaustTimer = 0.038;
      const feetPos = controller.position.clone();
      feetPos.y -= 1.55;
      renderer.spawnJetpackExhaust(feetPos, jpHud.activeFuel?.color ?? '#f59e0b', jpHud.didTapBurst);
    }
  } else {
    jetpackExhaustTimer = 0;
  }
  const yawDelta = controller.yaw - prevYaw;
  const pitchDelta = controller.pitch - prevPitch;

  renderer.viewmodel.update(dt, now / 1000, {
    moveSpeed: controller.lastMoveSpeed,
    onGround: controller.grounded,
    yawDelta,
    pitchDelta,
    modalOpen: ui.isAnyModalOpen(),
  });
  transport.sendCommand({
    type: 'PLAYER_MOVE',
    playerId: transport.localPlayerId,
    x: controller.position.x,
    y: controller.position.y,
    z: controller.position.z,
    yaw: controller.yaw,
    pitch: controller.pitch,
  });

  // 3. Step simulation at fixed 20 Hz tick
  transport.step(dt);
  let state = transport.getWorldState();

  // 3a. Sync incoming combat damage flash & safe Runner Shell reboot back to Drop Zone
  const localSimPlayer = state.players[transport.localPlayerId];
  if (localSimPlayer) {
    if (localSimPlayer.lastDamagedTick > lastSeenDamageTick) {
      lastSeenDamageTick = localSimPlayer.lastDamagedTick;
      ui.flashDamage();
      // Detect simulation reboot (HP snapped back to full while position snapped to spawn)
      const movedFar = Math.hypot(localSimPlayer.x - controller.position.x, localSimPlayer.z - controller.position.z) > 8;
      if (movedFar && lastKnownPlayerHp < localSimPlayer.maxHp && localSimPlayer.hp >= localSimPlayer.maxHp) {
        controller.position.set(localSimPlayer.x, localSimPlayer.y, localSimPlayer.z);
        ui.showToast('SHELL CRITICAL — REBOOTED AT DROP ZONE (100% INVENTORY SAVED)');
      }
    }
    lastKnownPlayerHp = localSimPlayer.hp;
  }

  // Surface live UESC Commander strategic alerts (raids, node claims, Sector 07 Core destruction)
  if (
    state.warState?.lastAlertMessage &&
    state.warState.lastAlertTick !== undefined &&
    state.warState.lastAlertTick > lastSeenWarAlertTick
  ) {
    lastSeenWarAlertTick = state.warState.lastAlertTick;
    ui.showToast(state.warState.lastAlertMessage);
  }

  // 3b. Hold-to-dismantle (HOLD X on KB/Mouse or HOLD LT on Xbox Controller) — supports Buildings, Structures & Ziplines
  const dismantleInputHeld = !ui.isAnyModalOpen() && (dismantleKeyHeld || gp.dismantleHeld);
  if (!dismantleInputHeld) {
    dismantleWaitRelease = false;
    dismantleProgress = 0;
    dismantleTargetKey = null;
    dismantleTargetKind = null;
  } else if (!dismantleWaitRelease) {
    const dTarget = controller.getTargetTile(renderer, true, 40);
    const dTrainCarId =
      dTarget?.trainCarId && (state.trainCars ?? []).some((c) => c.id === dTarget.trainCarId)
        ? dTarget.trainCarId
        : null;
    const dRailSegId =
      !dTrainCarId &&
      dTarget?.railSegId &&
      (state.railSegments ?? []).some((r) => r.id === dTarget.railSegId && r.style !== 'station')
        ? dTarget.railSegId
        : null;
    const dZiplineId =
      !dTrainCarId && !dRailSegId && dTarget?.ziplineId && (state.ziplines ?? []).some((z) => z.id === dTarget.ziplineId)
        ? dTarget.ziplineId
        : null;
    const dBuildingKey =
      dTarget && !dTrainCarId && !dRailSegId && !dZiplineId && !dTarget.floraId && !dTarget.chunkProp && !dTarget.structureKey
        ? tileKey(dTarget.gx, dTarget.gz)
        : null;
    const dBuilding = dBuildingKey ? state.buildings[dBuildingKey] : undefined;
    const dStructureKey =
      !dTrainCarId && !dRailSegId && !dZiplineId && dTarget?.structureKey && state.structures[dTarget.structureKey]
        ? dTarget.structureKey
        : null;
    const activeDKey = dTrainCarId ?? dRailSegId ?? dZiplineId ?? (dBuilding ? dBuildingKey : dStructureKey);
    const activeDKind: 'building' | 'structure' | 'zipline' | 'rail' | 'train_car' | null = dTrainCarId
      ? 'train_car'
      : dRailSegId
        ? 'rail'
        : dZiplineId
          ? 'zipline'
          : dBuilding
            ? 'building'
            : dStructureKey
              ? 'structure'
              : null;
    if (dTarget && activeDKey && activeDKind) {
      if (dismantleTargetKey !== activeDKey || dismantleTargetKind !== activeDKind) {
        dismantleTargetKey = activeDKey;
        dismantleTargetKind = activeDKind;
        dismantleProgress = 0;
      }
      dismantleProgress = Math.min(1, dismantleProgress + dt / DISMANTLE_HOLD_DURATION);
      if (dismantleProgress >= 1) {
        if (activeDKind === 'train_car') {
          performTrainCarDismantleAction(activeDKey);
        } else if (activeDKind === 'rail') {
          performRailDismantleAction(activeDKey);
        } else if (activeDKind === 'zipline') {
          performZiplineDismantleAction(activeDKey);
        } else if (activeDKind === 'building') {
          performDismantleAction(dTarget.gx, dTarget.gz);
        } else {
          performStructureDismantleAction(activeDKey);
        }
        state = transport.getWorldState();
        dismantleProgress = 0;
        dismantleTargetKey = null;
        dismantleTargetKind = null;
        dismantleWaitRelease = true;
      }
    } else {
      dismantleProgress = 0;
      dismantleTargetKey = null;
      dismantleTargetKind = null;
    }
  }
  ui.setDismantleRingProgress(dismantleProgress);

  // 4. Compute raycast target + ghost/structure/wire/belt-drag/pipe-drag/rail-drag/train-car/zipline preview + input-aware HUD prompt
  let ghost: GhostPreview | null = null;
  let structureGhost: StructureGhostPreview | null = null;
  let wirePreview: WirePreview | null = null;
  let beltRunPreview: BeltRunPreview | null = null;
  let pipeRunPreview: PipeRunPreview | null = null;
  let railRunPreview: RailRunPreview | null = null;
  let trainCarGhost: TrainCarGhostPreview | null = null;
  const ziplinePreview: ZiplinePreview | null =
    !ui.isAnyModalOpen() && activeTool === 'interact' && activeHandItem === 'zipline' && !controller.ridingZipline
      ? computeLiveZiplinePreview()
      : null;
  renderer.viewmodel.setZiplineState(
    ziplinePreview?.valid ?? false,
    controller.ridingZipline,
    controller.currentZiplineSpeed
  );

  const isTrainToolNow =
    activeTool === 'train_track' ||
    activeTool === 'train_station' ||
    (activeTool !== 'interact' && activeTool !== 'dismantle' && activeTool !== 'wire' && isTrainCarType(activeTool));
  const buildReach =
    isTrainToolNow || railDragStart ? 56 : beltDragStart || pipeDragStart || wireStartTile ? 46 : 28;
  const target = !ui.isAnyModalOpen()
    ? controller.getTargetTile(renderer, shouldHitEntitiesForActiveTool(), buildReach)
    : null;
  const aimedEnemyHit =
    !ui.isAnyModalOpen() && activeTool === 'interact' ? controller.getAimedEnemy(renderer, 58) : null;
  const aimedEnemy = aimedEnemyHit ? state.enemies[aimedEnemyHit.enemyId] : undefined;
  const aimedTickNest =
    aimedEnemyHit && !aimedEnemy ? state.tickNests?.[aimedEnemyHit.enemyId] : undefined;
  const aimedSporeTick =
    aimedEnemyHit && !aimedEnemy && !aimedTickNest ? state.sporeTicks?.[aimedEnemyHit.enemyId] : undefined;
  const nearbySalvageCrate = !ui.isAnyModalOpen() ? findNearbySalvageCrate(state) : null;
  const nearbyZipline =
    !ui.isAnyModalOpen() && !controller.ridingZipline
      ? findNearestZipline(
          state.ziplines ?? [],
          controller.position.x,
          controller.position.y,
          controller.position.z,
          -Math.sin(controller.yaw),
          -Math.cos(controller.yaw)
        )
      : null;
  const isGp = inputManager.mode === 'gamepad';
  const dismantleGlyph = isGp ? '<span class="xb-shoulder">HOLD LT</span>' : '<kbd>HOLD X</kbd>';

  const activeDismantleBuilding =
    dismantleTargetKind === 'building' && dismantleTargetKey ? state.buildings[dismantleTargetKey] : undefined;
  const activeDismantleStructure =
    dismantleTargetKind === 'structure' && dismantleTargetKey ? state.structures[dismantleTargetKey] : undefined;
  const activeDismantleTrainCar =
    dismantleTargetKind === 'train_car' && dismantleTargetKey
      ? (state.trainCars ?? []).find((c) => c.id === dismantleTargetKey)
      : undefined;
  const activeDismantleName =
    dismantleTargetKind === 'train_car'
      ? activeDismantleTrainCar
        ? BUILDINGS[activeDismantleTrainCar.carType].name
        : 'Maglev Train Car'
      : dismantleTargetKind === 'rail'
        ? 'Maglev Unirail TR-00'
        : dismantleTargetKind === 'zipline'
          ? 'Zipline'
          : activeDismantleBuilding
            ? BUILDINGS[activeDismantleBuilding.type].name
            : activeDismantleStructure
              ? BUILDINGS[activeDismantleStructure.type].name
              : null;

  if (controller.ridingZipline) {
    const rideHint = isGp
      ? '<span class="xb-shoulder">LS</span> Reverse &nbsp;•&nbsp; <span class="xb-btn xb-a">A</span> Jump Off &nbsp;•&nbsp; <span class="xb-btn xb-y">Y</span> Dismount'
      : '<kbd>SHIFT</kbd> Boost &nbsp;•&nbsp; <kbd>S</kbd> Reverse &nbsp;•&nbsp; <kbd>SPACE</kbd> Jump Off &nbsp;•&nbsp; <kbd>E</kbd> Dismount';
    ui.setTargetPromptHtml(`<span style="color:#22d3ee;font-weight:800">⚡ ZIPLINE</span> &nbsp;•&nbsp; ${rideHint}`);
  } else if (controller.climbingLadder) {
    const climbHint = isGp
      ? '<span class="xb-shoulder">LS</span> Climb &nbsp;•&nbsp; <span class="xb-btn xb-a">A</span> Jump Off'
      : '<kbd>W</kbd>/<kbd>S</kbd> Climb &nbsp;•&nbsp; <kbd>SHIFT</kbd> Fast &nbsp;•&nbsp; <kbd>SPACE</kbd> Jump Off';
    ui.setTargetPromptHtml(`<span style="color:#b8e617;font-weight:800">▲ LADDER</span> &nbsp;•&nbsp; ${climbHint}`);
  } else if (dismantleProgress > 0 && dismantleTargetKey && activeDismantleName) {
    const pct = Math.min(100, Math.round(dismantleProgress * 100));
    ui.setTargetPromptHtml(
      `<div>${dismantleGlyph} Dismantling ${activeDismantleName} (${pct}%)</div><div class="dismantle-bar-wrap"><div class="dismantle-bar-fill" style="width:${pct}%"></div></div>`,
      true
    );
  } else if (spikeReloadState && activeTool === 'interact' && activeHandItem === 'spike_gun') {
    const pct = Math.min(100, Math.round((spikeReloadState.elapsed / spikeReloadState.duration) * 100));
    const loadedNow = state.players[transport.localPlayerId]?.spikeGunLoaded ?? 0;
    const targetLoaded = Math.min(
      SPIKE_GUN_MAX_AMMO,
      loadedNow + (spikeReloadState.boltsToLoad - spikeReloadState.seatedCount)
    );
    ui.setTargetPromptHtml(
      `<div><span style="color:#f97316;font-weight:800">RELOADING SPIKE BOLTS</span> &nbsp;•&nbsp; ${loadedNow}/${SPIKE_GUN_MAX_AMMO} → ${targetLoaded}/${SPIKE_GUN_MAX_AMMO}</div><div class="dismantle-bar-wrap"><div class="reload-bar-fill" style="width:${pct}%"></div></div>`
    );
  } else if (nearbySalvageCrate) {
    const inspectGlyph = isGp ? '<span class="xb-btn xb-y">Y</span>' : '<kbd>E</kbd>';
    const lootList = Object.entries(nearbySalvageCrate.items)
      .filter(([, n]) => (n ?? 0) > 0)
      .map(([id, n]) => `${n}× ${ITEMS[id]?.name ?? id}`)
      .join(', ');
    ui.setTargetPromptHtml(
      `${inspectGlyph} <span style="color:#f97316;font-weight:800">COLLECT SALVAGE BOX</span> (${nearbySalvageCrate.sourceBuildingName} • 50% Refund) &nbsp;•&nbsp; ${lootList}`
    );
  } else if (aimedEnemy && aimedEnemyHit) {
    const isFriendlyUnit = getUnitTeam(aimedEnemy) === 'player';
    const name = getUnitDisplayName(aimedEnemy);
    if (isFriendlyUnit) {
      const orderTag =
        aimedEnemy.orderX !== undefined
          ? `<span style="color:#22d3ee;font-weight:700">[MOVING]</span>`
          : aimedEnemy.alertState === 'combat'
            ? `<span style="color:#b8e617;font-weight:800">[ENGAGING]</span>`
            : `<span style="color:#15d4b6;font-weight:700">[GUARDING]</span>`;
      ui.setTargetPromptHtml(
        `${name} <span style="color:#b8e617;font-weight:800">[ALLY]</span> ${orderTag} • <strong>${aimedEnemy.hp}/${aimedEnemy.maxHp} HP</strong> • ${Math.round(aimedEnemyHit.distance)}m (${aimedEnemy.guardLabel})`
      );
    } else {
      const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
      const reloadGlyph = isGp ? '<span class="xb-btn xb-x">X</span>' : '<kbd>R</kbd>';
      const spikeLoaded = state.players[transport.localPlayerId]?.spikeGunLoaded ?? 0;
      const spikeReserve = state.players[transport.localPlayerId]?.inventory.ammo_kin_spike ?? 0;
      const stateBadge =
        aimedEnemy.alertState === 'combat'
          ? '<span style="color:#ff3366;font-weight:800">[HOSTILE]</span>'
          : aimedEnemy.alertState === 'suspicious'
            ? '<span style="color:#facc15;font-weight:800">[ALERT]</span>'
            : '<span style="color:#dce4ef;font-weight:700">[PATROL]</span>';
      const spikeHint =
        spikeLoaded <= 0
          ? spikeReserve > 0
            ? `<span style="color:#ff6b81;font-weight:800">EMPTY (0/${SPIKE_GUN_MAX_AMMO})</span> • ${reloadGlyph} Reload`
            : `<span style="color:#ff6b81;font-weight:800">NO SPIKE AMMO</span>`
          : spikeLoaded < SPIKE_GUN_MAX_AMMO && spikeReserve > 0
            ? `${primaryGlyph} Fire Spike Carbine (${spikeLoaded}/${SPIKE_GUN_MAX_AMMO}) • ${reloadGlyph} Reload`
            : `${primaryGlyph} Fire Spike Carbine (${spikeLoaded}/${SPIKE_GUN_MAX_AMMO})`;
      const actionHint =
        activeHandItem === 'spike_gun'
          ? spikeHint
          : activeHandItem === 'pulse_rifle'
            ? `${primaryGlyph} Fire Pulse Rifle`
            : activeHandItem === 'arc_baton'
              ? aimedEnemyHit.distance <= 4.4
                ? `${primaryGlyph} Arc Stun Strike`
                : `Close to 4m for Arc Baton (or Scroll to Spike Carbine)`
              : `Scroll/Z to Spike Carbine or Arc Baton`;
      ui.setTargetPromptHtml(
        `${name} ${stateBadge} • <strong>${aimedEnemy.hp}/${aimedEnemy.maxHp} HP</strong> • ${Math.round(aimedEnemyHit.distance)}m (${aimedEnemy.guardLabel}) &nbsp;•&nbsp; ${actionHint}`,
        aimedEnemy.alertState === 'combat'
      );
    }
  } else if (aimedTickNest && aimedTickNest.mode !== 'destroyed' && aimedEnemyHit) {
    const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
    const statusBadge =
      aimedTickNest.mode === 'inflating' || aimedTickNest.mode === 'rupturing'
        ? '<span style="color:#ff3366;font-weight:800">[SPAWNING!]</span>'
        : '<span style="color:#ff6a13;font-weight:800">[BIO-14B SPAWNER]</span>';
    ui.setTargetPromptHtml(
      `Crimson Tick Brood Nest ${statusBadge} • <strong>${aimedTickNest.hp}/${aimedTickNest.maxHp} HP</strong> • ${Math.round(aimedEnemyHit.distance)}m &nbsp;•&nbsp; ${primaryGlyph} Destroy to halt Spore-Tick spawns`,
      aimedTickNest.mode === 'inflating' || aimedTickNest.mode === 'rupturing'
    );
  } else if (aimedSporeTick && aimedSporeTick.mode !== 'exploding' && aimedEnemyHit) {
    const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
    ui.setTargetPromptHtml(
      `Crimson Spore-Tick <span style="color:#ff3366;font-weight:800">[BIO-14A VOLATILE]</span> • <strong>${aimedSporeTick.hp}/${aimedSporeTick.maxHp} HP</strong> • ${Math.round(aimedEnemyHit.distance)}m &nbsp;•&nbsp; ${primaryGlyph} Neutralize before impact!`,
      true
    );
  } else if (
    !ui.isAnyModalOpen() &&
    activeTool === 'interact' &&
    activeHandItem === 'spike_gun' &&
    (state.players[transport.localPlayerId]?.spikeGunLoaded ?? 0) <= 0
  ) {
    const reloadGlyph = isGp ? '<span class="xb-btn xb-x">X</span>' : '<kbd>R</kbd>';
    const spikeReserve = state.players[transport.localPlayerId]?.inventory.ammo_kin_spike ?? 0;
    ui.setTargetPromptHtml(
      spikeReserve > 0
        ? `<span style="color:#ff6b81;font-weight:800">BARRELS EMPTY (0/${SPIKE_GUN_MAX_AMMO})</span> &nbsp;•&nbsp; ${reloadGlyph} Reload Spike Bolts (${spikeReserve} reserve)`
        : `<span style="color:#ff6b81;font-weight:800">OUT OF SPIKE BOLTS (0/${SPIKE_GUN_MAX_AMMO})</span> &nbsp;•&nbsp; Craft Kinetic Spikes in Directory <kbd>C</kbd>`,
      true
    );
  } else if (ziplinePreview) {
    const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
    const inspectGlyph = isGp ? '<span class="xb-btn xb-y">Y</span>' : '<kbd>E</kbd>';
    const rideTag = nearbyZipline
      ? ` &nbsp;•&nbsp; ${inspectGlyph} <span style="color:#22d3ee;font-weight:800">Ride Zipline</span>`
      : '';
    if (ziplinePreview.valid) {
      const deltaY = ziplinePreview.endY - ziplinePreview.startY;
      const elevTag =
        Math.abs(deltaY) >= 1.2
          ? ` • <span style="color:${deltaY > 0 ? '#a3e635' : '#38bdf8'}">${deltaY > 0 ? '+' : ''}${deltaY.toFixed(1)}m ${deltaY > 0 ? '↑' : '↓'}</span>`
          : '';
      ui.setTargetPromptHtml(
        `${primaryGlyph} <span style="color:#22d3ee;font-weight:800">Deploy Zipline</span> (${ziplinePreview.distance.toFixed(1)}m / ${ZIPLINE_MAX_LENGTH}m${elevTag})${rideTag}`
      );
    } else {
      ui.setTargetPromptHtml(
        `<span style="color:#ff6b81;font-weight:700">${ziplinePreview.reason ?? 'Invalid Zipline Target'}</span> (${ziplinePreview.distance.toFixed(1)}m)${rideTag}`
      );
    }
  } else if (!ui.isAnyModalOpen() && activeTool === 'interact' && activeHandItem === 'cluster_charge') {
    const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
    const detonateGlyph = isGp ? '<span class="xb-shoulder">LT</span>' : '<kbd>RMB</kbd>';
    const chargesLeft = state.players[transport.localPlayerId]?.inventory.ord_cluster ?? 0;
    const armedCount = (state.clusterCharges ?? []).length;
    const throwPart =
      chargesLeft > 0
        ? `${primaryGlyph} Throw Cluster Charge (${chargesLeft} left)`
        : `<span style="color:#ff6b81;font-weight:700">0 Cluster Charges left</span>`;
    const detPart =
      armedCount > 0
        ? ` &nbsp;•&nbsp; ${detonateGlyph} <span style="color:#ff6b81;font-weight:800">DETONATE ALL (${armedCount} ARMED)</span>`
        : '';
    ui.setTargetPromptHtml(`${throwPart}${detPart}`, armedCount > 0);
  } else if (!ui.isAnyModalOpen() && isStructureType(activeTool)) {
    const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
    const rotateGlyph = isGp ? '<span class="xb-btn xb-x">X</span>' : '<kbd>R</kbd>';
    const def = BUILDINGS[activeTool];
    const placed = resolveStructurePlacement(state, target, activeTool, buildDir, buildReach);
    if (placed) {
      structureGhost = {
        structureType: activeTool,
        gx: placed.gx,
        gz: placed.gz,
        level: placed.level,
        dir: placed.dir,
        valid: placed.valid,
      };
      const costSummary = def.costs.map((c) => `${c.amount}× ${ITEMS[c.item]?.name ?? c.item}`).join(' + ');
      const snapTag =
        placed.snapMode !== 'ground'
          ? ` <span style="color:#15d4b6;font-weight:800">[SNAP]</span>`
          : '';
      ui.setTargetPromptHtml(
        placed.valid
          ? `${primaryGlyph} Place ${def.name}${snapTag} (${placed.gx}, ${placed.gz} • Lvl ${placed.level}) [${costSummary}] &nbsp;•&nbsp; ${rotateGlyph} Rotate`
          : `<span style="color:#ff6b81;font-weight:700">${placed.reason ?? 'Cannot place structure here'}</span> &nbsp;•&nbsp; ${rotateGlyph} Rotate`
      );
    } else {
      ui.setTargetPromptHtml(null);
    }
  } else if (target) {
    const key = tileKey(target.gx, target.gz);
    const existing = getBuildingAtTile(state.buildings, target.gx, target.gz);
    const node = state.nodes[key];

    const primaryGlyph = isGp ? '<span class="xb-shoulder">RT</span>' : '<kbd>LMB</kbd>';
    const rotateGlyph = isGp ? '<span class="xb-btn xb-x">X</span>' : '<kbd>R</kbd>';
    const inspectGlyph = isGp ? '<span class="xb-btn xb-y">Y</span>' : '<kbd>E</kbd>';
    const cancelGlyph = isGp ? '<span class="xb-btn xb-b">B</span>' : '<kbd>ESC</kbd>';

    if (activeTool === 'dismantle') {
      const returnName = HAND_EQUIPMENT_BY_ID[activeHandItem].shortName;
      if (target.trainCarId) {
        const aimedCar = (state.trainCars ?? []).find((c) => c.id === target.trainCarId);
        const carName = aimedCar ? BUILDINGS[aimedCar.carType].name : 'Maglev Train Car';
        ui.setTargetPromptHtml(
          `${primaryGlyph} Dismantle ${carName} (100% Refund) &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
          true
        );
      } else if (target.railSegId) {
        ui.setTargetPromptHtml(
          `${primaryGlyph} Dismantle Maglev Unirail TR-00 (100% Refund) &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
          true
        );
      } else if (target.ziplineId) {
        ui.setTargetPromptHtml(
          `${primaryGlyph} Dismantle Zipline &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
          true
        );
      } else if (existing && !target.structureKey) {
        ui.setTargetPromptHtml(
          `${primaryGlyph} Dismantle ${BUILDINGS[existing.type].name} (100% Refund) &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
          true
        );
      } else if (target.structureKey && state.structures[target.structureKey]) {
        const st = state.structures[target.structureKey];
        const stMaxHp = st.maxHp ?? getBuildingMaxHp(st.type);
        const stHp = st.hp ?? stMaxHp;
        const hpCol = stHp >= stMaxHp * 0.65 ? '#b8e617' : stHp >= stMaxHp * 0.3 ? '#f97316' : '#ff3b5c';
        ui.setTargetPromptHtml(
          `${primaryGlyph} Dismantle ${BUILDINGS[st.type].name} (<span style="color:${hpCol};font-weight:700">${stHp}/${stMaxHp} HP</span> • Lvl ${st.level} • 100% Refund) &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
          true
        );
      } else {
        ui.setTargetPromptHtml(
          `DISMANTLE MODE (BUILD GUN) — Aim at any Building, Structure, or Zipline &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
          true
        );
      }
    } else if (activeTool === 'wire') {
      const countPorts = (k: string) => state.powerLines.filter((l) => l.fromKey === k || l.toKey === k).length;
      const aimedB = getBuildingAtTile(state.buildings, target.gx, target.gz);
      const aimedKey = aimedB ? tileKey(aimedB.gx, aimedB.gz) : key;
      if (wireStartTile) {
        const startKey = tileKey(wireStartTile.gx, wireStartTile.gz);
        const startB = state.buildings[startKey];
        if (!startB) {
          wireStartTile = null;
        } else {
          const originDist = aimedB
            ? Math.hypot(aimedB.gx - startB.gx, aimedB.gz - startB.gz)
            : Math.hypot(target.gx - startB.gx, target.gz - startB.gz);
          const ca = getBuildingCenterWorld(startB.type, startB.gx, startB.gz, startB.dir);
          const centerDist = aimedB
            ? (() => {
                const cb = getBuildingCenterWorld(aimedB.type, aimedB.gx, aimedB.gz, aimedB.dir);
                return Math.hypot(ca.cx - cb.cx, ca.cz - cb.cz) / TILE_SIZE;
              })()
            : originDist;
          const dist = Math.min(originDist, centerDist);
          const already = state.powerLines.some(
            (l) => (l.fromKey === startKey && l.toKey === aimedKey) || (l.fromKey === aimedKey && l.toKey === startKey)
          );
          const targetCapable = Boolean(aimedB && isPowerCapable(aimedB.type));
          const targetOpen = targetCapable && aimedB ? countPorts(aimedKey) < POWER_SPECS[aimedB.type].maxConnections : false;
          const maxSpan = aimedB
            ? Math.max(getPowerPoleRangeTiles(startB.type), getPowerPoleRangeTiles(aimedB.type))
            : getPowerPoleRangeTiles(startB.type);
          const validWire = Boolean(
            aimedB && aimedKey !== startKey && targetCapable && targetOpen && !already && dist <= maxSpan
          );
          wirePreview = {
            fromGx: startB.gx,
            fromGz: startB.gz,
            toGx: aimedB && targetCapable ? aimedB.gx : target.gx,
            toGz: aimedB && targetCapable ? aimedB.gz : target.gz,
            valid: validWire,
          };
          if (validWire && aimedB) {
            ui.setTargetPromptHtml(
              `${primaryGlyph} Connect Cable ${BUILDINGS[startB.type].code} ↔ ${BUILDINGS[aimedB.type].code} (1 Altered Wire) &nbsp;•&nbsp; ${cancelGlyph} Cancel`
            );
          } else {
            ui.setTargetPromptHtml(
              `Wiring from ${BUILDINGS[startB.type].code} — Aim at another Pole/Machine/Burner &nbsp;•&nbsp; ${cancelGlyph} Cancel`
            );
          }
        }
      } else if (aimedB && isPowerCapable(aimedB.type)) {
        const used = countPorts(aimedKey);
        const max = POWER_SPECS[aimedB.type].maxConnections;
        wirePreview = {
          fromGx: aimedB.gx,
          fromGz: aimedB.gz,
          toGx: aimedB.gx,
          toGz: aimedB.gz,
          valid: used < max,
          hoverOnly: true,
        };
        ui.setTargetPromptHtml(
          `${primaryGlyph} Start Power Cable on ${BUILDINGS[aimedB.type].name} (${used}/${max} ports)`
        );
      } else {
        ui.setTargetPromptHtml('Power Cable — Aim at a Power Pole, Biomass Burner, or Machine');
      }
    } else if (activeTool !== 'interact' && isBeltType(activeTool) && beltDragStart) {
      const endAnchor = resolveBeltAnchor(state, target);
      const plan = computeBeltRunPlan(state, transport.localPlayerId, beltDragStart, endAnchor, beltCurveFlip, activeTool);
      beltRunPreview = {
        segments: plan.segments,
        valid: plan.valid,
        startGx: beltDragStart.gx,
        startGz: beltDragStart.gz,
        beltType: activeTool,
      };
      if (plan.valid) {
        const turnInfo = plan.totalTurnDegrees > 0 ? ` • ${plan.totalTurnDegrees}° curve` : '';
        const routeLabel =
          plan.startLabel && plan.endLabel && plan.segments.length > 1
            ? `Connect ${plan.startLabel} → ${plan.endLabel}`
            : `Build ${plan.segments.length}× ${BUILDINGS[activeTool].name} (${getBeltItemsPerMin(activeTool)}/min)`;
        ui.setTargetPromptHtml(
          `${primaryGlyph} ${routeLabel} (${plan.costSummary ?? `${plan.totalCostPlates} Plate`}${turnInfo}) &nbsp;•&nbsp; ${rotateGlyph} Flip Curve &nbsp;•&nbsp; ${cancelGlyph} Cancel`
        );
      } else {
        ui.setTargetPromptHtml(
          `<span style="color:#ff6b81;font-weight:700">${plan.reason ?? 'Invalid belt shape'}</span> &nbsp;•&nbsp; ${rotateGlyph} Flip Curve &nbsp;•&nbsp; ${cancelGlyph} Cancel`
        );
      }
    } else if (activeTool === 'pipe' && pipeDragStart) {
      const endAnchor = resolvePipeAnchor(state, target);
      const plan = computePipeRunPlan(state, transport.localPlayerId, pipeDragStart, endAnchor, pipeCurveFlip);
      pipeRunPreview = {
        segments: plan.segments,
        valid: plan.valid,
        startGx: pipeDragStart.gx,
        startGz: pipeDragStart.gz,
      };
      if (plan.valid) {
        const bendInfo = plan.totalTurnDegrees > 0 ? ` • ${plan.totalTurnDegrees}° bend` : '';
        const routeLabel =
          plan.startLabel && plan.endLabel && plan.segments.length > 1
            ? `Connect ${plan.startLabel} ↔ ${plan.endLabel}`
            : `Build ${plan.segments.length}× Fluid Pipe`;
        ui.setTargetPromptHtml(
          `${primaryGlyph} ${routeLabel} (${plan.totalCostPlates} Plate${bendInfo}) &nbsp;•&nbsp; ${rotateGlyph} Flip Bend &nbsp;•&nbsp; ${cancelGlyph} Cancel`
        );
      } else {
        ui.setTargetPromptHtml(
          `<span style="color:#ff6b81;font-weight:700">${plan.reason ?? 'Invalid pipeline shape'}</span> &nbsp;•&nbsp; ${rotateGlyph} Flip Bend &nbsp;•&nbsp; ${cancelGlyph} Cancel`
        );
      }
    } else if (activeTool === 'train_track') {
      const wx = target.hitX ?? target.gx * TILE_SIZE;
      const wz = target.hitZ ?? target.gz * TILE_SIZE;
      const wy = target.hitY ?? getTerrainHeight(wx, wz);
      if (!railDragStart) {
        const anchor = resolveRailAnchor(state, wx, wy, wz, buildDir);
        railRunPreview = {
          segment: null,
          anchorPos: { x: anchor.x, y: anchor.y, z: anchor.z, snapped: anchor.snapped },
          valid: true,
        };
        const snapTag = anchor.snapped
          ? ` <span style="color:#b8e617;font-weight:800">⚡ SNAPPED: ${anchor.snapLabel || 'MAGLEV RAIL'}</span>`
          : ` (${Math.round(anchor.x)}, ${Math.round(anchor.z)})`;
        ui.setTargetPromptHtml(
          `${primaryGlyph} Start Maglev Unirail TR-00${snapTag} &nbsp;•&nbsp; ${rotateGlyph} Rotate Heading`
        );
      } else {
        const endAnchor = resolveRailAnchor(state, wx, wy, wz, buildDir, railDragStart.snappedSegId);
        const plan = computeRailPlan(state, railDragStart, endAnchor, railStyleOverride, 'player');
        railRunPreview = {
          segment: plan.segment,
          anchorPos: { x: endAnchor.x, y: endAnchor.y, z: endAnchor.z, snapped: endAnchor.snapped },
          valid: plan.valid,
        };
        if (plan.valid && plan.segment) {
          const styleTag =
            plan.segment.style === 'viaduct'
              ? '<span style="color:#ff6a13;font-weight:800">VIADUCT</span>'
              : '<span style="color:#15d4b6;font-weight:800">GROUND</span>';
          const endSnapTag = endAnchor.snapped
            ? ` • <span style="color:#b8e617;font-weight:800">⚡ SNAP ${endAnchor.snapLabel || 'RAIL'}</span>`
            : '';
          ui.setTargetPromptHtml(
            `${primaryGlyph} Build TR-00 ${styleTag} (${plan.lengthM.toFixed(1)}m${endSnapTag}) &nbsp;•&nbsp; ${rotateGlyph} Mode [${railStyleOverride.toUpperCase()}] &nbsp;•&nbsp; ${cancelGlyph} Cancel`
          );
        } else {
          ui.setTargetPromptHtml(
            `<span style="color:#ff6b81;font-weight:700">${plan.reason ?? 'Invalid TR-00 Maglev rail span'}</span> &nbsp;•&nbsp; ${rotateGlyph} Mode [${railStyleOverride.toUpperCase()}] &nbsp;•&nbsp; ${cancelGlyph} Cancel`
          );
        }
      }
    } else if (activeTool !== 'interact' && isTrainCarType(activeTool)) {
      const wx = target.hitX ?? target.gx * TILE_SIZE;
      const wz = target.hitZ ?? target.gz * TILE_SIZE;
      const wy = target.hitY ?? getTerrainHeight(wx, wz);
      const snap = resolveTrainCarPlacement(state, activeTool, wx, wy, wz, trainCarFacingSign);
      trainCarGhost = {
        carType: activeTool,
        x: snap.x,
        y: snap.y,
        z: snap.z,
        yaw: snap.yaw,
        pitch: snap.pitch,
        valid: snap.valid,
        coupled: Boolean(snap.coupledToCarId),
        coupledJointPos: snap.coupledJointPos,
      };
      const def = BUILDINGS[activeTool];
      if (snap.valid) {
        const badge = snap.coupledToCarId
          ? `<span style="color:#b8e617;font-weight:800">⚡ CLAMP LOCKED TO CONSIST</span>`
          : `<span style="color:#15d4b6;font-weight:800">⚡ SNAPPED TO ${snap.snapLabel || 'TR-00 RAIL'}</span>`;
        ui.setTargetPromptHtml(
          `${primaryGlyph} Place ${def.name} • ${badge} &nbsp;•&nbsp; ${rotateGlyph} Flip Facing`
        );
      } else {
        ui.setTargetPromptHtml(
          `<span style="color:#ff6b81;font-weight:700">${snap.reason ?? 'Aim at a TR-00 Maglev Rail or TS-01 Station'}</span> &nbsp;•&nbsp; ${rotateGlyph} Flip Facing`
        );
      }
    } else if (activeTool !== 'interact') {
      const def = BUILDINGS[activeTool];
      const directExisting = getBuildingAtTile(state.buildings, target.gx, target.gz);
      const isDirectUpgrade = Boolean(directExisting && canUpgradeBuildingInPlace(directExisting.type, activeTool));

      if (isDirectUpgrade && directExisting) {
        ghost = {
          buildingType: activeTool,
          gx: directExisting.gx,
          gz: directExisting.gz,
          dir: directExisting.dir,
          valid: true,
        };
        const extraHint = isBeltType(activeTool)
          ? ` (${getBeltItemsPerMin(activeTool)} items/min) &nbsp;•&nbsp; ${inspectGlyph} Upgrade Full Line`
          : isPowerPoleType(activeTool)
            ? ` (${POWER_SPECS[activeTool].maxConnections} Ports • Keeps All Cables)`
            : ` (${def.specs})`;
        ui.setTargetPromptHtml(
          `${primaryGlyph} <span style="color:#b8e617;font-weight:800">UPGRADE IN-PLACE</span> ${BUILDINGS[directExisting.type].name} → ${def.name}${extraHint}`
        );
      } else {
        let placeGx = target.gx;
        let placeGz = target.gz;
        let placeDir = buildDir;
        let beltSnap: BeltSnapTarget | null = null;
        let stationRailSnapped = false;
        let stationSnapLabel: string | undefined;
        let stationBaseYOverride: number | undefined;
        if (isBeltType(activeTool)) {
          const resolved = resolveBeltPlacement(state, target);
          placeGx = resolved.gx;
          placeGz = resolved.gz;
          placeDir = resolved.dir;
          beltSnap = resolved.snap;
        } else if (activeTool === 'pipe') {
          const resolved = resolvePipePlacement(state, target);
          placeGx = resolved.gx;
          placeGz = resolved.gz;
          placeDir = resolved.dir;
          beltSnap = resolved.snap;
        } else if (activeTool === 'train_station') {
          const stSnap = resolveStationRailSnap(state, target.gx, target.gz, buildDir);
          placeGx = stSnap.gx;
          placeGz = stSnap.gz;
          placeDir = stSnap.dir;
          if (stSnap.snapped) {
            stationRailSnapped = true;
            stationSnapLabel = stSnap.snapLabel;
            stationBaseYOverride = stSnap.baseYOverride;
          }
        }

        const footprintTiles = getBuildingOccupiedTiles(activeTool, placeGx, placeGz, placeDir);
        let placeExisting = null as ReturnType<typeof getBuildingAtTile>;
        let tooSteep = false;
        let blockingObstacle: (typeof state.flora)[string] | undefined;
        let nodeBlocked = false;
        let anchorValidNode = true;

        for (const ft of footprintTiles) {
          const occ = getBuildingAtTile(state.buildings, ft.gx, ft.gz);
          if (occ && !placeExisting) placeExisting = occ;
          const twx = ft.gx * TILE_SIZE;
          const twz = ft.gz * TILE_SIZE;
          const ftSurf = getFactorySurfaceInfo(state, ft.gx, ft.gz);
          const maxSlope =
            isBeltType(activeTool) || activeTool === 'pipe' || isPowerPoleType(activeTool)
              ? MAX_BELT_TERRAIN_SLOPE
              : MAX_BUILDING_TERRAIN_SLOPE;
          if (ftSurf.topLevel < 0 && getTerrainSlope(twx, twz) > maxSlope) tooSteep = true;
          if (!blockingObstacle) {
            blockingObstacle = Object.values(state.flora).find(
              (f) =>
                (f.kind === 'tree' || f.kind === 'stone') &&
                Math.hypot(f.x - twx, f.z - twz) < (f.kind === 'stone' ? Math.max(1.35, f.height * 0.95) : 1.45)
            );
          }
          const ftNode = state.nodes[tileKey(ft.gx, ft.gz)];
          if (ft.lx === 0 && ft.lz === 0) {
            const isMineralNode = Boolean(ftNode && ITEMS[ftNode.resource]?.acquisition === 'raw_node');
            const isFluidSource = Boolean(
              (ftNode && ITEMS[ftNode.resource]?.acquisition === 'fluid_node') || isPointInMarsh(twx, twz, 0.8)
            );
            const isGasWell = Boolean(ftNode && ITEMS[ftNode.resource]?.acquisition === 'gas_well');
            anchorValidNode = def.requiresNode
              ? isMineralNode
              : def.requiresFluidNode
                ? isFluidSource
                : def.requiresGasWell
                  ? isGasWell
                  : !ftNode;
            if (!anchorValidNode && !def.requiresNode && !def.requiresFluidNode && !def.requiresGasWell) {
              nodeBlocked = true;
            }
          } else if (ftNode) {
            nodeBlocked = true;
          }
        }

        const valid = !placeExisting && !tooSteep && !blockingObstacle && anchorValidNode && !nodeBlocked;
        const placeSurf = getFactorySurfaceInfo(state, placeGx, placeGz);
        const isRampSnap = placeSurf.rampDir !== undefined && (isBeltType(activeTool) || activeTool === 'pipe');
        if (isRampSnap && isBeltType(activeTool)) {
          beltRunPreview = {
            segments: [{ gx: placeGx, gz: placeGz, dir: placeDir, entryDir: ((placeDir + 2) % 4) as Dir }],
            valid,
            startGx: placeGx,
            startGz: placeGz,
            beltType: activeTool,
          };
        } else if (activeTool === 'pipe') {
          // Always preview Fluid Pipes via live connected 3D spline so hovering any machine pipe socket
          // or existing pipe immediately snaps & docks dead-center into the circular port!
          pipeRunPreview = {
            segments: [{ gx: placeGx, gz: placeGz, dir: placeDir, entryDir: ((placeDir + 2) % 4) as Dir }],
            valid,
            startGx: placeGx,
            startGz: placeGz,
          };
        } else {
          ghost = {
            buildingType: activeTool,
            gx: placeGx,
            gz: placeGz,
            dir: placeDir,
            valid,
            baseYOverride: stationBaseYOverride,
          };
        }
        const fp = BUILDING_FOOTPRINTS[activeTool];
        const sizeTag = fp && (fp.width > 1 || fp.depth > 1) ? ` [${fp.width}×${fp.depth}]` : '';
        const rampTag = isRampSnap ? ` <span style="color:#15d4b6;font-weight:700">↗ RAMP SNAP (26.6°)</span>` : '';
        const stationSnapTag = stationRailSnapped
          ? ` <span style="color:#b8e617;font-weight:800">⚡ ${stationSnapLabel ?? 'SNAPPED TO TR-00 RAIL'}</span>`
          : '';
        const portSlots = BUILDING_PORTS[activeTool];
        const hasPortLegend = isBeltType(activeTool) || activeTool === 'pipe' || (portSlots && portSlots.length > 0);
        const portLegend = hasPortLegend
          ? ` &nbsp;•&nbsp; <span style="color:#ff8a00">■ IN</span> <span style="color:#22e568">■ OUT</span>`
          : '';
        const beltRateTag = isBeltType(activeTool) ? ` (${getBeltItemsPerMin(activeTool)}/min)` : '';
        const snapLabel =
          valid && isBeltType(activeTool) && beltSnap
            ? `${primaryGlyph} Start ${def.name}${beltRateTag} at ${BUILDINGS[beltSnap.sourceBuilding.type].name} <span style="color:${beltSnap.kind === 'out' ? '#22e568' : '#ff8a00'};font-weight:700">[${beltSnap.kind.toUpperCase()}]</span> (Click &amp; Drag)${rampTag} &nbsp;•&nbsp; ${rotateGlyph} Rotate`
            : valid && isBeltType(activeTool)
              ? `${primaryGlyph} Start ${def.name}${beltRateTag} (${placeGx}, ${placeGz}) (Click &amp; Drag)${rampTag} &nbsp;•&nbsp; ${rotateGlyph} Rotate${portLegend}`
              : valid && activeTool === 'pipe' && beltSnap
                ? `${primaryGlyph} Start Pipe at ${BUILDINGS[beltSnap.sourceBuilding.type].name} <span style="color:${beltSnap.kind === 'out' ? '#22e568' : '#ff8a00'};font-weight:700">[${beltSnap.kind.toUpperCase()}]</span> (Click &amp; Drag)${rampTag} &nbsp;•&nbsp; ${rotateGlyph} Rotate`
                : valid && activeTool === 'pipe'
                  ? `${primaryGlyph} Start Pipe (${placeGx}, ${placeGz}) (Click &amp; Drag)${rampTag} &nbsp;•&nbsp; ${rotateGlyph} Rotate${portLegend}`
                  : `${primaryGlyph} Place ${def.name}${sizeTag}${stationSnapTag} (${placeGx}, ${placeGz}) &nbsp;•&nbsp; ${rotateGlyph} Rotate${portLegend}`;
        ui.setTargetPromptHtml(
          valid
            ? snapLabel
            : tooSteep
              ? 'Terrain too steep — build on flatter ground'
              : blockingObstacle
                ? blockingObstacle.kind === 'stone'
                  ? 'Blocked by Regolith Boulder — Mine with [1] to clear space'
                  : 'Blocked by Tree — Chop with [1] Mine to clear space'
                : placeExisting
                  ? `Occupied by ${BUILDINGS[placeExisting.type].name} &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`
                  : def.requiresNode
                    ? 'Extractor must be placed on a Solid Resource Node'
                    : def.requiresFluidNode
                      ? 'Fluid Extractor FE-02 must be placed on a Liquid Fissure or Marsh Pool'
                      : def.requiresGasWell
                        ? 'Resource Well Pressurizer WP-150 must be placed on a Cryo-Nitrogen Gas Well (N2)'
                        : 'Cannot place here (Resource Node in footprint)'
        );
      }
    } else if (target.trainCarId) {
      const aimedCar = (state.trainCars ?? []).find((c) => c.id === target.trainCarId);
      const carDef = aimedCar ? BUILDINGS[aimedCar.carType] : null;
      const con = aimedCar?.consistId
        ? (state.trainConsists ?? []).find((c) => c.id === aimedCar.consistId)
        : undefined;
      const carTitle = carDef
        ? `${carDef.name} <span style="color:#15d4b6;font-weight:800">[${carDef.code}]</span>`
        : 'Maglev Train Car';
      const trainTag = con
        ? ` • <span style="color:#b8e617;font-weight:800">${con.name}</span> (${con.statusMessage})`
        : '';
      const schedHint = con ? ` &nbsp;•&nbsp; ${inspectGlyph} Schedule` : '';
      ui.setTargetPromptHtml(`${carTitle}${trainTag}${schedHint} &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`);
    } else if (target.railSegId) {
      const aimedRail = (state.railSegments ?? []).find((r) => r.id === target.railSegId);
      const styleLabel = aimedRail?.style === 'viaduct' ? 'Elevated Viaduct' : 'Ground Guideway';
      ui.setTargetPromptHtml(
        `Maglev Unirail <span style="color:#15d4b6;font-weight:800">[TR-00]</span> (${styleLabel}) &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`
      );
    } else if (target.ziplineId) {
      const aimedZl = (state.ziplines ?? []).find((z) => z.id === target.ziplineId);
      const lenStr = aimedZl ? ` (${getZiplineCableEndpoints(aimedZl).length.toFixed(1)}m)` : '';
      const rideStr =
        nearbyZipline || target.distance <= 5.2
          ? `${inspectGlyph} <span style="color:#22d3ee;font-weight:800">Ride Zipline</span>${lenStr} &nbsp;•&nbsp; `
          : `Zipline${lenStr} &nbsp;•&nbsp; `;
      ui.setTargetPromptHtml(`${rideStr}${dismantleGlyph} Dismantle`);
    } else if (target.chunkProp) {
      const cp = target.chunkProp;
      const curHp = state.chunkPropHp?.[cp.propKey] ?? cp.maxHp;
      const holdGlyph = isGp ? '<span class="xb-shoulder">HOLD RT</span>' : '<kbd>HOLD LMB</kbd>';
      if (cp.kind === 'boulder') {
        ui.setTargetPromptHtml(`${holdGlyph} Mine ${cp.label} (${curHp}/${cp.maxHp}) — Yields Regolith Aggregate`);
      } else if (cp.kind === 'tree') {
        ui.setTargetPromptHtml(
          `${holdGlyph} Harvest ${cp.label} (${curHp}/${cp.maxHp}) — Yields Tau-Ceti Biomass &amp; Sparkleaf`
        );
      } else if (cp.kind === 'bamboo') {
        ui.setTargetPromptHtml(
          `${holdGlyph} Clear ${cp.label} (${curHp}/${cp.maxHp}) — Yields Tau-Ceti Biomass &amp; Sparkleaf`
        );
      } else if (cp.kind === 'coral') {
        ui.setTargetPromptHtml(
          `${holdGlyph} Harvest ${cp.label} (${curHp}/${cp.maxHp}) — Yields Raw Sparkleaf &amp; Biomass`
        );
      } else {
        ui.setTargetPromptHtml(`${holdGlyph} Harvest ${cp.label} (${curHp}/${cp.maxHp}) — Yields Raw Sparkleaf`);
      }
    } else if (target.floraId && state.flora[target.floraId]) {
      const fl = state.flora[target.floraId];
      const holdGlyph = isGp ? '<span class="xb-shoulder">HOLD RT</span>' : '<kbd>HOLD LMB</kbd>';
      if (fl.kind === 'tree') {
        ui.setTargetPromptHtml(`${holdGlyph} Harvest Tree (${fl.hp}/${fl.maxHp}) — Yields Tau-Ceti Biomass &amp; Sparkleaf`);
      } else if (fl.kind === 'stone') {
        ui.setTargetPromptHtml(`${holdGlyph} Mine Regolith Boulder (${fl.hp}/${fl.maxHp}) — Yields Regolith Aggregate`);
      } else if (fl.kind === 'catalyst') {
        ui.setTargetPromptHtml(`${holdGlyph} Collect Anomalous Catalyst (${fl.hp}/${fl.maxHp}) — Sekiguchi Overclock Crystal`);
      } else if (fl.kind === 'salvage') {
        ui.setTargetPromptHtml(`${holdGlyph} Salvage UESC Pod (${fl.hp}/${fl.maxHp}) — Yields Salvage Tissue`);
      } else if (fl.kind === 'artifact') {
        ui.setTargetPromptHtml(`${holdGlyph} Recover Compiler Artifact (${fl.hp}/${fl.maxHp}) — Jjaro Relic`);
      } else if (fl.kind === 'res_loop') {
        ui.setTargetPromptHtml(`${holdGlyph} Recover Resonance Loop (${fl.hp}/${fl.maxHp}) — Jjaro Amplifier`);
      } else {
        ui.setTargetPromptHtml(`${holdGlyph} Harvest Sparkleaf Flora (${fl.hp}/${fl.maxHp}) — Yields Raw Sparkleaf`);
      }
    } else if (existing) {
      if (existing.type === 'drop_drill') {
        const ddNode = state.nodes[key];
        const ddStored = ddNode ? (existing.outputs[ddNode.resource] ?? 0) : 0;
        const ddOreName = ddNode ? ITEMS[ddNode.resource]?.name ?? ddNode.resource : 'Ore';
        const ddBadge =
          ddStored >= DROP_DRILL_MAX_BUFFER
            ? '<span style="color:#f59e0b;font-weight:800">⚠ FULL</span>'
            : existing.fuelBurnRemaining > 0
              ? '<span style="color:#b8e617;font-weight:800">⛏ DRILLING</span>'
              : '<span style="color:#ff6b81;font-weight:800">⚠ NO FUEL</span>';
        ui.setTargetPromptHtml(
          `${inspectGlyph} Inspect Drop-Drill (${ddStored}/${DROP_DRILL_MAX_BUFFER} ${ddOreName} • ${ddBadge}) &nbsp;•&nbsp; ${dismantleGlyph} Pick Up`
        );
      } else if (existing.type === 'train_station') {
        const stLabel = existing.stationName ?? `STATION-${String(existing.stationNumber ?? 1).padStart(2, '0')}`;
        const modeTag =
          (existing.stationTransferMode ?? 'load') === 'load'
            ? '<span style="color:#b8e617;font-weight:800">[LOAD]</span>'
            : '<span style="color:#18d8c0;font-weight:800">[UNLOAD]</span>';
        const pwrWarn =
          existing.powerStatus === 'unpowered'
            ? ' • <span style="color:#f59e0b">⚡ AUX BATTERY</span>'
            : existing.powerStatus === 'overloaded'
              ? ' • <span style="color:#ff6b81">⚡ OVERLOAD</span>'
              : '';
        ui.setTargetPromptHtml(
          `${inspectGlyph} Open <strong>${stLabel}</strong> ${modeTag} Schedule Console${pwrWarn} &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`
        );
      } else {
        const pwrWarn =
          existing.powerStatus === 'unpowered'
            ? ' &nbsp;•&nbsp; <span style="color:#ff6b81">⚡ NO POWER</span>'
            : existing.powerStatus === 'overloaded'
              ? ' &nbsp;•&nbsp; <span style="color:#ff6b81">⚡ OVERLOAD</span>'
              : '';
        ui.setTargetPromptHtml(`${inspectGlyph} Inspect ${BUILDINGS[existing.type].name}${pwrWarn} &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`);
      }
    } else if (activeTool === 'interact' && activeHandItem === 'drop_drill') {
      const units = state.players[transport.localPlayerId]?.inventory.eq_drop_drill ?? 0;
      const isValidOreNode = Boolean(node && ITEMS[node.resource]?.acquisition === 'raw_node');
      const canPlaceHere = isValidOreNode && units > 0;
      ghost = {
        buildingType: 'drop_drill',
        gx: target.gx,
        gz: target.gz,
        dir: buildDir,
        valid: canPlaceHere,
      };
      renderer.viewmodel.setDropDrillState(units > 0, canPlaceHere);
      if (canPlaceHere && node) {
        const nName = ITEMS[node.resource]?.name ?? node.resource;
        ui.setTargetPromptHtml(
          `${primaryGlyph} <span style="color:#ee6e1e;font-weight:800">Deploy Drop-Drill</span> on ${nName} (${node.purity} node) • ${units} unit${units === 1 ? '' : 's'}`
        );
      } else if (units <= 0) {
        ui.setTargetPromptHtml(
          `<span style="color:#ff6b81;font-weight:700">No Drop-Drill Units in inventory</span> — Craft more in Directory [C]`
        );
      } else if (node) {
        ui.setTargetPromptHtml(
          `<span style="color:#ff6b81;font-weight:700">Drop-Drill requires a Solid Ore Node</span> (liquid/gas fissures need extractors)`
        );
      } else {
        ui.setTargetPromptHtml(
          `<span style="color:#fb923c;font-weight:700">DROP-DRILL READY (${units} unit${units === 1 ? '' : 's'})</span> — Aim at an empty Solid Ore Node to deploy`
        );
      }
    } else if (target.structureKey && state.structures[target.structureKey]) {
      const st = state.structures[target.structureKey];
      const stMaxHp = st.maxHp ?? getBuildingMaxHp(st.type);
      const stHp = st.hp ?? stMaxHp;
      const stPct = stMaxHp > 0 ? stHp / stMaxHp : 1;
      const hpCol = stPct >= 0.65 ? '#b8e617' : stPct >= 0.3 ? '#f97316' : '#ff3b5c';
      const hpBadge = `<span style="color:${hpCol};font-weight:800">${stHp} / ${stMaxHp} HP</span>`;
      const isDamaged = stHp < stMaxHp && target.distance <= 7.5;
      const isHostileStruct = (st.teamId ?? 'player') !== 'player';
      if (isHostileStruct) {
        const lockNote =
          st.type === 'blast_door'
            ? `<span style="color:#ff4d6d;font-weight:800">ACCESS LOCKED (UESC ONLY)</span> &nbsp;•&nbsp; <span style="color:#94a3b8">BREACH WITH WEAPONS</span>`
            : `<span style="color:#94a3b8">BREACH WITH WEAPONS</span>`;
        ui.setTargetPromptHtml(
          `<span style="color:#ff4d6d;font-weight:800">UESC</span> ${BUILDINGS[st.type].name} &nbsp;•&nbsp; ${hpBadge} &nbsp;•&nbsp; ${lockNote}`
        );
      } else if (st.type === 'blast_door' && target.distance <= BLAST_DOOR_INTERACT_RANGE) {
        const doorAction = st.doorOpen
          ? `<span style="color:#f97316;font-weight:800">Close</span>`
          : `<span style="color:#b8e617;font-weight:800">Open</span>`;
        const repairPart = isDamaged
          ? ` &nbsp;•&nbsp; <kbd>R</kbd> <span style="color:#15d4b6;font-weight:800">Repair</span>`
          : '';
        ui.setTargetPromptHtml(
          `${inspectGlyph} ${doorAction} ${BUILDINGS[st.type].name} &nbsp;•&nbsp; ${hpBadge}${repairPart} &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`
        );
      } else {
        const repairPart = isDamaged
          ? ` &nbsp;•&nbsp; ${inspectGlyph} <span style="color:#15d4b6;font-weight:800">Repair</span>`
          : '';
        ui.setTargetPromptHtml(
          `${BUILDINGS[st.type].name} &nbsp;•&nbsp; ${hpBadge}${repairPart} &nbsp;•&nbsp; ${dismantleGlyph} Dismantle`
        );
      }
    } else if (node) {
      const holdGlyph = isGp ? '<span class="xb-shoulder">HOLD RT</span>' : '<kbd>HOLD LMB</kbd>';
      const nDef = ITEMS[node.resource];
      if (nDef?.form === 'GAS') {
        ui.setTargetPromptHtml(`${nDef.name} Fissure Well (${node.purity}) — Place Resource Well Pressurizer WP-150`);
      } else if (nDef?.form !== 'SOLID') {
        ui.setTargetPromptHtml(`${nDef?.name ?? node.resource} Fissure (${node.purity}) — Place Fluid Extractor FE-02`);
      } else {
        ui.setTargetPromptHtml(`${holdGlyph} Mine ${nDef.name} (${node.purity} node)`);
      }
    } else if (nearbyZipline) {
      ui.setTargetPromptHtml(
        `${inspectGlyph} <span style="color:#22d3ee;font-weight:800">Ride Zipline</span> (${nearbyZipline.length.toFixed(1)}m)`
      );
    } else {
      const nearDoor = findInteractableBlastDoor(state, null);
      if (nearDoor) {
        if (nearDoor.hostileLocked) {
          ui.setTargetPromptHtml(
            `<span style="color:#ff4d6d;font-weight:800">UESC</span> Armored Blast Door AR-07 &nbsp;•&nbsp; <span style="color:#ff4d6d;font-weight:800">ACCESS LOCKED (UESC ONLY)</span>`
          );
        } else {
          const doorAction = nearDoor.doorOpen
            ? `<span style="color:#f97316;font-weight:800">Close</span>`
            : `<span style="color:#b8e617;font-weight:800">Open</span>`;
          ui.setTargetPromptHtml(`${inspectGlyph} ${doorAction} Armored Blast Door AR-07`);
        }
      } else {
        ui.setTargetPromptHtml(null);
      }
    }
  } else if (nearbyZipline && activeTool === 'interact') {
    const inspectGlyph = isGp ? '<span class="xb-btn xb-y">Y</span>' : '<kbd>E</kbd>';
    ui.setTargetPromptHtml(
      `${inspectGlyph} <span style="color:#22d3ee;font-weight:800">Ride Zipline</span> (${nearbyZipline.length.toFixed(1)}m)`
    );
  } else if (activeTool === 'dismantle') {
    const returnName = HAND_EQUIPMENT_BY_ID[activeHandItem].shortName;
    const cancelGlyph = isGp ? '<span class="xb-btn xb-b">B</span>' : '<kbd>ESC</kbd>';
    ui.setTargetPromptHtml(
      `DISMANTLE MODE (BUILD GUN) — Aim at any Building or Structure &nbsp;•&nbsp; <kbd>F</kbd> / ${cancelGlyph} Return to ${returnName}`,
      true
    );
  } else {
    const nearDoor = !ui.isAnyModalOpen() && activeTool === 'interact' ? findInteractableBlastDoor(state, null) : null;
    if (nearDoor) {
      if (nearDoor.hostileLocked) {
        ui.setTargetPromptHtml(
          `<span style="color:#ff4d6d;font-weight:800">UESC</span> Armored Blast Door AR-07 &nbsp;•&nbsp; <span style="color:#ff4d6d;font-weight:800">ACCESS LOCKED (UESC ONLY)</span>`
        );
      } else {
        const inspectGlyph = isGp ? '<span class="xb-btn xb-y">Y</span>' : '<kbd>E</kbd>';
        const doorAction = nearDoor.doorOpen
          ? `<span style="color:#f97316;font-weight:800">Close</span>`
          : `<span style="color:#b8e617;font-weight:800">Open</span>`;
        ui.setTargetPromptHtml(`${inspectGlyph} ${doorAction} Armored Blast Door AR-07`);
      }
    } else {
      ui.setTargetPromptHtml(null);
    }
  }

  // Tint crosshair subtly by active hand/build/dismantle mode
  const crosshairEl = document.getElementById('crosshair');
  if (crosshairEl) {
    crosshairEl.style.color =
      activeTool === 'dismantle'
        ? '#e62e4d'
        : activeTool !== 'interact'
          ? '#15d4b6'
          : HAND_EQUIPMENT_BY_ID[activeHandItem].color;
  }

  // 5. Render 3D scene from immutable snapshot (apply live SAT-07 Orbital Recon overhead camera when active)
  if (satelliteView.active) {
    satelliteView.update(state, controller.position.x, controller.position.z, dt, now / 1000);
  }
  const dismantleVisual =
    dismantleTargetKey && dismantleProgress > 0
      ? { key: dismantleTargetKey, progress: dismantleProgress }
      : null;
  renderer.sync(
    state,
    transport.localPlayerId,
    ghost,
    now / 1000,
    wirePreview,
    dismantleVisual,
    beltRunPreview,
    pipeRunPreview,
    structureGhost,
    ziplinePreview,
    railRunPreview,
    trainCarGhost
  );
  renderer.updateWaterInteractionVfx(
    controller.waterState,
    controller.position.x,
    controller.position.y,
    controller.position.z,
    controller.lastMoveSpeed,
    dt
  );
  renderer.render();

  // 5a. Underwater immersion HUD vignette & water movement status pill
  const uwVignetteEl = document.getElementById('underwater-vignette');
  const waterPillEl = document.getElementById('water-status-pill');
  const ws = controller.waterState;
  if (uwVignetteEl) {
    uwVignetteEl.style.opacity = ws.isUnderwater ? '1' : '0';
  }
  if (waterPillEl) {
    if (ws.isUnderwater) {
      waterPillEl.classList.remove('hidden');
      waterPillEl.textContent = `SUBMERGED // ${ws.depth.toFixed(1)}M  •  [SPACE] SURFACE  •  [CTRL] DIVE`;
    } else if (ws.isSwimming) {
      waterPillEl.classList.remove('hidden');
      waterPillEl.textContent = `SWIMMING // [SPACE] LEAP OUT  •  [SHIFT] FAST STROKE  •  [CTRL] DIVE`;
    } else {
      waterPillEl.classList.add('hidden');
    }
  }

  // 5a2. Dune-Weaver Webbed Immobilization HUD vignette, countdown pill & snare toast
  const webVignetteEl = document.getElementById('webbed-vignette');
  const webPillEl = document.getElementById('webbed-status-pill');
  const webPillTextEl = document.getElementById('webbed-pill-text');
  const webPillFillEl = document.getElementById('webbed-pill-fill');
  const webbedSec = localSimPlayer?.webbedTimer ?? 0;
  if (webbedSec > 0) {
    const fadeTail = Math.min(1, webbedSec / 0.5);
    const pulse = 0.9 + 0.1 * Math.sin(now * 0.018);
    if (webVignetteEl) {
      webVignetteEl.style.opacity = String(Math.min(1, (0.45 + 0.5 * fadeTail) * pulse).toFixed(2));
    }
    if (webPillEl) webPillEl.classList.remove('hidden');
    if (webPillTextEl) {
      webPillTextEl.textContent = `WEBBED // IMMOBILIZED — ${webbedSec.toFixed(1)}S • AIM & DEFEND`;
    }
    if (webPillFillEl) {
      const pct = Math.max(0, Math.min(100, (webbedSec / DUNE_WEAVER_WEB_SNARE_SEC) * 100));
      webPillFillEl.style.width = `${pct.toFixed(1)}%`;
    }
    if (!wasWebbedHud) {
      ui.showToast(`🕸 SNARED IN DUNE-WEAVER WEB — IMMOBILIZED (${DUNE_WEAVER_WEB_SNARE_SEC.toFixed(1)}s)!`);
    }
    wasWebbedHud = true;
  } else {
    if (webVignetteEl) webVignetteEl.style.opacity = '0';
    if (webPillEl) webPillEl.classList.add('hidden');
    wasWebbedHud = false;
  }

  // 5b. Sync 3D Spatial Audio listener, player movement foley, factory loops & War Effort combat audio
  audioEngine.updateListener(renderer.camera);
  const radExposure = localSimPlayer ? computePlayerRadiationExposure(state, localSimPlayer) : null;
  audioEngine.syncWorldAudio(
    state,
    transport.localPlayerId,
    {
      x: controller.position.x,
      y: controller.position.y,
      z: controller.position.z,
      onGround: controller.grounded,
      velocityY: controller.verticalVelocity,
      moveSpeed: controller.lastMoveSpeed,
      climbingLadder: controller.climbingLadder,
      ridingZipline: controller.ridingZipline,
      ziplineSpeed: controller.currentZiplineSpeed,
      jetpackThrusting: jpHud.isThrusting,
      striderBoostFired: stridersHud.didBoostJump,
      radiationIntensity: radExposure?.intensity ?? 0,
      inWater: ws.inWater,
      isSwimming: ws.isSwimming,
      isUnderwater: ws.isUnderwater,
      waterDepth: ws.depth,
      waterSplashImpulse: ws.splashImpulse,
    },
    dt
  );

  // 6. Update fog-of-war exploration, directional compass & live Tactical Map canvas at 60 FPS
  worldMap.revealAround(controller.position.x, controller.position.z);
  ui.updateCompass(controller.position.x, controller.position.z, controller.yaw, now / 1000);
  ui.updateMapLive(state, controller.position.x, controller.position.z, controller.yaw, now / 1000);

  // 6b. Track run playtime & trigger periodic Auto-Save (every 2 minutes in Stable / Survival)
  sessionPlaytimeSec += dt;
  if (effectiveChannel === 'stable' || state.gameMode === 'survival') {
    autoSaveAccumSec += dt;
    if (autoSaveAccumSec >= AUTO_SAVE_INTERVAL_SEC) {
      autoSaveAccumSec = 0;
      saveToSlot({
        slotId: AUTOSAVE_SLOT_ID,
        slotName: 'Auto-Save',
        isAutoSave: true,
        silent: false,
      });
    }
  }

  // 7. Refresh numeric HUD stats at ~10 Hz
  hudTimer += dt;
  if (hudTimer >= 0.1) {
    hudTimer = 0;
    renderer.viewmodel.setSpikeLoadedCount(
      state.players[transport.localPlayerId]?.spikeGunLoaded ?? 0
    );
    renderer.viewmodel.setPulseAmmoLoaded(
      (state.players[transport.localPlayerId]?.inventory.ammo_pulse ?? 0) > 0
    );
    renderer.viewmodel.setPatchKitsAvailable(
      (state.players[transport.localPlayerId]?.inventory.eq_patch_kit ?? 0) > 0
    );
    renderer.viewmodel.setClusterChargeState(
      (state.players[transport.localPlayerId]?.inventory.ord_cluster ?? 0) > 0,
      (state.clusterCharges ?? []).length
    );
    if (activeHandItem !== 'drop_drill' || activeTool !== 'interact' || !target) {
      renderer.viewmodel.setDropDrillState(
        (state.players[transport.localPlayerId]?.inventory.eq_drop_drill ?? 0) > 0,
        false
      );
    }
    const perf = renderer.getPerfStats();
    ui.updateHUD(state, renderer.chunkStreamer.stats, {
      fps: smoothedFps,
      drawCalls: perf.drawCalls,
      triangles: perf.triangles,
    });
  }
}

requestAnimationFrame(frame);
}
