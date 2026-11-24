import * as THREE from 'three';
import { BUILDINGS } from '../shared/recipes';
import {
  createFirstPersonArcBaton,
  createFirstPersonClusterCharge,
  createFirstPersonDetonator,
  createFirstPersonDropDrill,
  createFirstPersonKineticChisel,
  createFirstPersonPatchKit,
  createFirstPersonPulseRifle,
  createFirstPersonScanner,
  createFirstPersonSpikeGun,
  createFirstPersonZipline,
  FirstPersonArcBatonRig,
  FirstPersonChiselRig,
  FirstPersonClusterChargeRig,
  FirstPersonDetonatorRig,
  FirstPersonDropDrillRig,
  FirstPersonPatchKitRig,
  FirstPersonPulseRifleRig,
  FirstPersonScannerRig,
  FirstPersonSpikeGunRig,
  FirstPersonZiplineRig,
} from './itemMeshes';
import { createMarathonPanelTexture, MARATHON_PALETTE } from './marathonStyle';
import { HandItemId, ToolSelection } from './ui';

export const SPIKE_RELOAD_TWO_DURATION = 1.95; // Medium-length 2-bolt twin-barrel reload (seconds)
export const SPIKE_RELOAD_ONE_DURATION = 1.28; // Single-bolt reload (seconds)
export const SPIKE_RELOAD_TWO_SEAT_T1 = 0.46; // Normalized t when Bolt #1 seats into lower barrel
export const SPIKE_RELOAD_TWO_SEAT_T2 = 0.805; // Normalized t when Bolt #2 seats into upper barrel
export const SPIKE_RELOAD_ONE_SEAT_T1 = 0.7; // Normalized t when single bolt seats into empty barrel

export type ViewmodelAction =
  | 'mine'
  | 'baton_swing'
  | 'fire'
  | 'spike_dry_fire'
  | 'spike_reload'
  | 'pulse_fire'
  | 'heal'
  | 'zipline_deploy'
  | 'drop_deploy'
  | 'cluster_throw'
  | 'cluster_detonate'
  | 'scan'
  | 'place'
  | 'dismantle'
  | 'rotate'
  | 'inspect';

export interface ViewmodelMotion {
  moveSpeed: number;
  onGround: boolean;
  yawDelta: number;
  pitchDelta: number;
  modalOpen: boolean;
}

/**
 * First-person stylized pioneer arms + context-sensitive tools (Mining Chisel / Build Gun + Wrist Holo-Pad).
 * Purely visual — attached to the Three.js camera.
 */
export class FirstPersonViewmodel {
  public readonly root = new THREE.Group();

  private swayGroup = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftArm = new THREE.Group();

  private miningTool = new THREE.Group();
  private arcBatonTool = new THREE.Group();
  private spikeGunTool = new THREE.Group();
  private pulseRifleTool = new THREE.Group();
  private patchKitTool = new THREE.Group();
  private ziplineTool = new THREE.Group();
  private dropDrillTool = new THREE.Group();
  private clusterChargeTool = new THREE.Group();
  private detonatorTool = new THREE.Group();
  private scannerTool = new THREE.Group();
  private buildGun = new THREE.Group();
  private wristPad = new THREE.Group();

  private chiselRig: FirstPersonChiselRig;
  private chiselSparkLight: THREE.PointLight;
  private batonRig: FirstPersonArcBatonRig;
  private batonSlashArcGroup = new THREE.Group();
  private batonSlashOuterMat: THREE.MeshBasicMaterial;
  private batonSlashCoreMat: THREE.MeshBasicMaterial;
  private batonSwingDir: 1 | -1 = 1;
  private batonLastSwingMs = 0;
  private spikeRig: FirstPersonSpikeGunRig;
  private muzzleLight: THREE.PointLight;
  private pulseRig: FirstPersonPulseRifleRig;
  private patchRig: FirstPersonPatchKitRig;
  private ziplineRig: FirstPersonZiplineRig;
  private dropDrillRig: FirstPersonDropDrillRig;
  private clusterChargeRig: FirstPersonClusterChargeRig;
  private detonatorRig: FirstPersonDetonatorRig;
  private scannerRig: FirstPersonScannerRig;
  private buildLensMat: THREE.MeshStandardMaterial;
  private buildHoloCube: THREE.Mesh;
  private buildHoloRing: THREE.Mesh;
  private buildBeam: THREE.Mesh;
  private padScreenMat: THREE.MeshStandardMaterial;

  private currentTool: ToolSelection = 'interact';
  private currentHandItem: HandItemId = 'chisel';
  private equipTimer = 1; // 0 -> 1 equip raise transition
  private actionType: ViewmodelAction | null = null;
  private actionTimer = 0;
  private actionDuration = 0.3;

  private walkPhase = 0;
  private swayX = 0;
  private swayY = 0;
  private buildModeBlend = 0; // 0 = interact/mine, 1 = build mode
  private spikePoseBlend = 0; // 0 = standard handheld, 1 = Rail-Spike Launcher stance
  private chiselPoseBlend = 1; // 0 = other tool, 1 = Kinetic Chisel utility stance
  private batonPoseBlend = 0; // 0 = other tool, 1 = Arc Stun Baton melee stance
  private pulsePoseBlend = 0; // 0 = other tool, 1 = MIDA Pulse Rifle two-handed stance
  private patchPoseBlend = 0; // 0 = other tool, 1 = NuCaloric Bio-Patch Kit medical stance
  private ziplinePoseBlend = 0; // 0 = other tool, 1 = Line-Zipper aiming/deploy stance
  private ziplineRideBlend = 0; // 0 = walking, 1 = overhead pulley engaged on zipline cable
  private dropDrillPoseBlend = 0; // 0 = other tool, 1 = Traxus Drop-Drill portable carry stance
  private clusterPoseBlend = 0; // 0 = other tool, 1 = MIDA Cluster Charge held-in-hand stance
  private detonatorRaiseBlend = 0; // 0 = tucked, 1 = left-hand detonator raised when charges armed/detonating
  private scannerPoseBlend = 0; // 0 = other tool, 1 = Telemetry Scanner readout stance
  private spikeLoadedCount = 2; // 0..2 spike bolts currently seated in twin barrels (1 = lower, 2 = lower + upper)
  private spikeLastFiredBarrel: 'upper' | 'lower' = 'upper';
  private spikeReloadStartCount = 0;
  private spikeReloadToLoad = 2;
  private readonly tmpGripPos = new THREE.Vector3();
  private readonly tmpPalmOffset = new THREE.Vector3();
  private readonly tmpLeftEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  private pulseAmmoLoaded = true;
  private patchKitsAvailable = true;
  private dropDrillAvailable = true;
  private dropDrillTargetValid = false;
  private dropDrillAugerAngle = 0;
  private clusterChargesAvailable = true;
  private deployedClusterCount = 0;
  private ziplineTargetValid = false;
  private ziplineRiding = false;
  private ziplineRideSpeed = 0;
  private pulleyWheelAngle = 0;

  constructor() {
    this.root.add(this.swayGroup);

    // Marathon Runner cybernetic synthetic shell materials (Chalk White + Carbon Black + Acid Lime)
    const runnerShellTex = createMarathonPanelTexture({
      bg: MARATHON_PALETTE.chalkWhite,
      fg: MARATHON_PALETTE.carbon,
      accent: MARATHON_PALETTE.acidLime,
      code: 'R04',
      subcode: 'SHELL // V2',
      stripes: true,
    });
    const suitPrimary = new THREE.MeshStandardMaterial({ map: runnerShellTex, roughness: 0.34, metalness: 0.15 });
    const armorDark = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.42, metalness: 0.55 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#2e3746', roughness: 0.62, metalness: 0.25 });
    const trimAccent = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      emissive: MARATHON_PALETTE.acidLime,
      emissiveIntensity: 0.7,
    });

    // Build Left & Right Runner cybernetic forearms + gloved hands
    this.buildArmMesh(this.rightArm, 1, suitPrimary, armorDark, gloveMat, trimAccent);
    this.buildArmMesh(this.leftArm, -1, suitPrimary, armorDark, gloveMat, trimAccent);

    // --- Right Hand Tool A: Kinetic Chisel / Cutter (`eq_kin_cutter` hero 3D model!) ---
    this.chiselRig = createFirstPersonKineticChisel();
    this.miningTool.add(this.chiselRig.group);
    this.chiselSparkLight = new THREE.PointLight(MARATHON_PALETTE.acidLime, 0, 2.2);
    this.chiselSparkLight.position.set(0, -0.02, -0.56);
    this.miningTool.add(this.chiselSparkLight);
    this.miningTool.position.set(0, 0.005, -0.275);
    this.rightArm.add(this.miningTool);

    // --- Right Hand Tool A2: ARACHNE Arc Stun Baton (`eq_arc_baton` hero 3D model!) ---
    this.batonRig = createFirstPersonArcBaton();
    this.arcBatonTool.add(this.batonRig.group);
    this.arcBatonTool.position.set(0, 0.0, -0.275);
    this.arcBatonTool.visible = false;
    this.rightArm.add(this.arcBatonTool);

    // --- Right Hand Tool A3: MIDA Rail-Spike Launcher (`eq_spike_gun` hero 3D model!) ---
    this.spikeRig = createFirstPersonSpikeGun();
    this.spikeGunTool.add(this.spikeRig.group);
    this.muzzleLight = new THREE.PointLight('#fb923c', 0, 2.6);
    this.muzzleLight.position.set(0, 0.16, -0.48);
    this.spikeGunTool.add(this.muzzleLight);
    this.spikeGunTool.position.set(0, -0.018, -0.285);
    this.spikeGunTool.visible = false;
    this.rightArm.add(this.spikeGunTool);

    // --- Right Hand Tool A3b: MIDA Pulse Rifle (`eq_pulse_rifle` hero 3D bullpup model!) ---
    this.pulseRig = createFirstPersonPulseRifle();
    this.pulseRifleTool.add(this.pulseRig.group);
    this.pulseRifleTool.position.set(0, -0.015, -0.275);
    this.pulseRifleTool.visible = false;
    this.rightArm.add(this.pulseRifleTool);

    // --- Right Hand Tool A3c: NuCaloric Bio-Patch Kit (`eq_patch_kit` hinged hard-shell medkit!) ---
    this.patchRig = createFirstPersonPatchKit();
    this.patchKitTool.add(this.patchRig.group);
    this.patchKitTool.position.set(0.01, 0.03, -0.27);
    this.patchKitTool.visible = false;
    this.rightArm.add(this.patchKitTool);

    // --- Right Hand Tool A3d: Line-Zipper (`eq_zipline` motorized overhead pulley & holo anchor projector!) ---
    this.ziplineRig = createFirstPersonZipline();
    this.ziplineTool.add(this.ziplineRig.group);
    this.ziplineTool.position.set(0, -0.01, -0.27);
    this.ziplineTool.visible = false;
    this.rightArm.add(this.ziplineTool);

    // --- Right Hand Tool A3e: Traxus Drop-Drill Unit (`eq_drop_drill` tripod portable bore auger!) ---
    this.dropDrillRig = createFirstPersonDropDrill();
    this.dropDrillTool.add(this.dropDrillRig.group);
    this.dropDrillTool.position.set(0.01, -0.02, -0.28);
    this.dropDrillTool.visible = false;
    this.rightArm.add(this.dropDrillTool);

    // --- Right Hand Tool A3f: MIDA Cluster Charge (`ord_cluster` held cleanly in right gloved palm!) ---
    this.clusterChargeRig = createFirstPersonClusterCharge();
    this.clusterChargeTool.add(this.clusterChargeRig.group);
    this.clusterChargeTool.position.set(-0.01, 0.04, -0.27);
    this.clusterChargeTool.visible = false;
    this.rightArm.add(this.clusterChargeTool);

    // --- Left Hand Companion: MIDA Remote Plunger Detonator (rises cleanly on detonate!) ---
    this.detonatorRig = createFirstPersonDetonator();
    this.detonatorTool.add(this.detonatorRig.group);
    this.detonatorTool.position.set(0.01, 0.05, -0.27);
    this.detonatorTool.visible = false;
    this.leftArm.add(this.detonatorTool);

    // --- Right Hand Tool A4: CyberAcme Handheld Telemetry Scanner (`eq_scanner` hero 3D model!) ---
    this.scannerRig = createFirstPersonScanner();
    this.scannerTool.add(this.scannerRig.group);
    this.scannerTool.position.set(0, 0.02, -0.27);
    this.scannerTool.visible = false;
    this.rightArm.add(this.scannerTool);

    // --- Right Hand Tool B: Marathon Holographic Build Gun ---
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.055), armorDark);
    grip.position.set(0, -0.02, 0.01);
    grip.rotation.x = 0.25;
    this.buildGun.add(grip);

    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.092, 0.24), armorDark);
    gunBody.position.set(0, 0.055, -0.07);
    this.buildGun.add(gunBody);

    const gunAccent = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.024, 0.18), trimAccent);
    gunAccent.position.set(0, 0.095, -0.07);
    this.buildGun.add(gunAccent);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.12, 10), armorDark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.055, -0.22);
    this.buildGun.add(barrel);

    this.buildLensMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 1.0,
    });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 12), this.buildLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.055, -0.28);
    this.buildGun.add(lens);

    // Tiny rotating hologram preview cube floating just ahead of the nozzle
    this.buildHoloCube = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.055, 0.055),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.9 })
    );
    this.buildHoloCube.position.set(0, 0.08, -0.37);
    this.buildGun.add(this.buildHoloCube);

    this.buildHoloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.006, 8, 20),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.7 })
    );
    this.buildHoloRing.position.set(0, 0.055, -0.32);
    this.buildGun.add(this.buildHoloRing);

    // Brief energy beam pulse on place/dismantle
    this.buildBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.032, 0.55, 8),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0 })
    );
    this.buildBeam.rotation.x = Math.PI / 2;
    this.buildBeam.position.set(0, 0.055, -0.58);
    this.buildGun.add(this.buildBeam);

    this.buildGun.position.set(-0.02, 0.04, -0.24);
    this.buildGun.visible = false;
    this.rightArm.add(this.buildGun);

    // --- Left Arm Attachment: Blueprint Wrist Holo-Pad ---
    const padFrame = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.14), armorDark);
    padFrame.position.set(0.02, 0.058, -0.14);
    this.wristPad.add(padFrame);

    this.padScreenMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const padScreen = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.008, 0.115), this.padScreenMat);
    padScreen.position.set(0.02, 0.068, -0.14);
    this.wristPad.add(padScreen);
    this.leftArm.add(this.wristPad);

    // Add both arms into the sway group
    this.swayGroup.add(this.rightArm);
    this.swayGroup.add(this.leftArm);

    // Sweeping violet-cyan plasma slash arc ribbon visible during Arc Stun Baton melee swings
    this.batonSlashOuterMat = new THREE.MeshBasicMaterial({
      color: '#d946ef',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const slashOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.44, 24, 1, -0.95, 1.9),
      this.batonSlashOuterMat
    );
    this.batonSlashArcGroup.add(slashOuter);

    this.batonSlashCoreMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const slashCore = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.39, 24, 1, -0.82, 1.64),
      this.batonSlashCoreMat
    );
    slashCore.position.z = 0.004;
    this.batonSlashArcGroup.add(slashCore);

    this.batonSlashArcGroup.position.set(0.02, -0.08, -0.66);
    this.batonSlashArcGroup.visible = false;
    this.swayGroup.add(this.batonSlashArcGroup);

    // Dedicated dual-light viewmodel rig so held 3D items catch crisp metallic speculars & rim light
    const vmKeyLight = new THREE.PointLight('#fff8f0', 0.96, 3.8);
    vmKeyLight.position.set(-0.22, 0.38, -0.14);
    this.root.add(vmKeyLight);

    const vmRimLight = new THREE.PointLight('#d4ecff', 0.68, 3.2);
    vmRimLight.position.set(0.45, 0.18, -0.52);
    this.root.add(vmRimLight);

    this.setTool('interact', true);
  }

  /** Returns the live world-space position of the active Rail-Spike Launcher barrel muzzle tip. */
  public getSpikeMuzzleWorldPos(
    barrel: 'upper' | 'lower' = this.spikeLastFiredBarrel,
    out = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const anchor = barrel === 'upper' ? this.spikeRig.upperMuzzleAnchor : this.spikeRig.lowerMuzzleAnchor;
    return anchor.getWorldPosition(out);
  }

  /** Syncs how many Spike Bolts (0..2) are visibly chambered in the twin barrels (1 = lower, 2 = lower + upper). */
  public setSpikeLoadedCount(count: number): void {
    this.spikeLoadedCount = Math.max(0, Math.min(2, Math.round(count)));
  }

  /** Fires either the upper or lower twin barrel with barrel-aligned muzzle flash and punchy recoil. */
  public triggerSpikeFire(barrel: 'upper' | 'lower'): void {
    this.spikeLastFiredBarrel = barrel;
    this.spikeRig.muzzleFlashGroup.position.y = barrel === 'upper' ? 0.095 : 0.03;
    this.triggerAction('fire');
  }

  /** Plays a short dry-fire trigger click when attempting to fire with empty barrels (0/2). */
  public triggerSpikeDryFire(): void {
    this.triggerAction('spike_dry_fire');
  }

  /** Starts the break-action manual twin-barrel reload animation (inserting 1 or 2 spikes into the barrels). */
  public startSpikeReload(currentLoaded: number, boltsToLoad: number, durationSec: number): void {
    this.spikeReloadStartCount = Math.max(0, Math.min(2, currentLoaded));
    this.spikeReloadToLoad = Math.max(1, Math.min(2, boltsToLoad));
    this.actionType = 'spike_reload';
    this.actionTimer = 0;
    this.actionDuration = Math.max(0.4, durationSec);
    this.syncVisibleHandModels();
  }

  /** Cleanly cancels an in-progress spike reload (e.g. if the player switches tools/weapons). */
  public cancelSpikeReload(): void {
    if (this.actionType !== 'spike_reload') return;
    this.actionType = null;
    this.actionTimer = 0;
    this.spikeRig.barrelPivotGroup.rotation.z = 0;
    this.spikeRig.insertSpikeGroup.visible = false;
    this.syncVisibleHandModels();
  }

  /** Returns the live world-space position of the MIDA Pulse Rifle muzzle brake tip. */
  public getPulseMuzzleWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.pulseRig.muzzleAnchor.getWorldPosition(out);
  }

  /** Syncs whether Pulse Rounds ammo is loaded (turns rear digital charge bar crimson when empty). */
  public setPulseAmmoLoaded(loaded: boolean): void {
    this.pulseAmmoLoaded = loaded;
  }

  /** Syncs whether Bio-Patch Kits remain in inventory (turns lid readiness LED crimson when empty). */
  public setPatchKitsAvailable(available: boolean): void {
    this.patchKitsAvailable = available;
  }

  /** Syncs live Drop-Drill Unit stock & valid empty resource node target lock. */
  public setDropDrillState(available: boolean, targetValid: boolean): void {
    this.dropDrillAvailable = available;
    this.dropDrillTargetValid = targetValid;
  }

  /** Syncs remaining Cluster Charges in inventory and count of live deployed charges on the map. */
  public setClusterChargeState(available: boolean, deployedCount: number): void {
    this.clusterChargesAvailable = available;
    this.deployedClusterCount = deployedCount;
    this.syncVisibleHandModels();
  }

  /** Returns the world-space launch origin of the right-hand held Cluster Charge. */
  public getClusterThrowOriginWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    if (this.clusterChargeTool.visible) {
      return this.clusterChargeTool.getWorldPosition(out);
    }
    return this.rightArm.getWorldPosition(out);
  }

  /** Syncs live Line-Zipper rangefinder lock status & overhead riding state. */
  public setZiplineState(targetValid: boolean, riding: boolean, rideSpeed = 0): void {
    const rideChanged = this.ziplineRiding !== riding;
    this.ziplineTargetValid = targetValid;
    this.ziplineRiding = riding;
    this.ziplineRideSpeed = rideSpeed;
    if (rideChanged) {
      this.syncVisibleHandModels();
    }
  }

  /** Returns the live world-space position of the Line-Zipper front anchor-projector muzzle. */
  public getZiplineProjectorWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    if (this.ziplineTool.visible) {
      return this.ziplineRig.projectorAnchor.getWorldPosition(out);
    }
    return this.rightArm.getWorldPosition(out);
  }

  /** Returns the live world-space position of the Telemetry Scanner emitter head (or right-hand origin if holstered). */
  public getScannerOriginWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    if (this.scannerTool.visible) {
      return this.scannerRig.sensorAnchor.getWorldPosition(out);
    }
    return this.rightArm.getWorldPosition(out);
  }

  /** Returns the live world-space position of the Arc Stun Baton plasma prongs tip. */
  public getBatonTipWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    if (this.arcBatonTool.visible) {
      return this.batonRig.strikeBurstGroup.getWorldPosition(out);
    }
    return this.rightArm.getWorldPosition(out);
  }

  private buildArmMesh(
    target: THREE.Group,
    side: 1 | -1,
    suitOrange: THREE.Material,
    armorDark: THREE.Material,
    gloveMat: THREE.Material,
    trimCyan: THREE.Material
  ): void {
    // Forearm sleeve
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.11, 0.38), suitOrange);
    forearm.position.set(0, -0.02, 0.02);
    target.add(forearm);

    // Metallic armored wrist cuff
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.122, 0.075), armorDark);
    cuff.position.set(0, -0.015, -0.16);
    target.add(cuff);

    // Subtle glowing cyan cuff indicator strip
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.016, 0.03), trimCyan);
    strip.position.set(0, 0.025, -0.16);
    target.add(strip);

    // Gloved palm
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.11), gloveMat);
    palm.position.set(0, -0.01, -0.25);
    target.add(palm);

    // Curled fingers block
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.062, 0.065), gloveMat);
    fingers.position.set(0, -0.028, -0.32);
    fingers.rotation.x = 0.35;
    target.add(fingers);

    // Thumb angled inward
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.075), gloveMat);
    thumb.position.set(-side * 0.06, 0.015, -0.27);
    thumb.rotation.y = side * 0.45;
    target.add(thumb);
  }

  private syncVisibleHandModels(): void {
    if (this.ziplineRiding) {
      this.buildGun.visible = false;
      this.miningTool.visible = false;
      this.arcBatonTool.visible = false;
      this.spikeGunTool.visible = false;
      this.pulseRifleTool.visible = false;
      this.patchKitTool.visible = false;
      this.ziplineTool.visible = true;
      this.dropDrillTool.visible = false;
      this.clusterChargeTool.visible = false;
      this.detonatorTool.visible = false;
      this.scannerTool.visible = false;
      this.wristPad.visible = false;
      return;
    }
    const isBuildOrDismantle = this.currentTool !== 'interact';
    const isCluster = !isBuildOrDismantle && this.currentHandItem === 'cluster_charge';
    this.buildGun.visible = isBuildOrDismantle;
    this.miningTool.visible = !isBuildOrDismantle && this.currentHandItem === 'chisel';
    this.arcBatonTool.visible = !isBuildOrDismantle && this.currentHandItem === 'arc_baton';
    this.spikeGunTool.visible = !isBuildOrDismantle && this.currentHandItem === 'spike_gun';
    this.pulseRifleTool.visible = !isBuildOrDismantle && this.currentHandItem === 'pulse_rifle';
    this.patchKitTool.visible = !isBuildOrDismantle && this.currentHandItem === 'patch_kit';
    this.ziplineTool.visible = !isBuildOrDismantle && this.currentHandItem === 'zipline';
    this.dropDrillTool.visible = !isBuildOrDismantle && this.currentHandItem === 'drop_drill';
    this.clusterChargeTool.visible = isCluster;
    this.detonatorTool.visible = isCluster && (this.deployedClusterCount > 0 || this.actionType === 'cluster_detonate');
    this.scannerTool.visible = !isBuildOrDismantle && this.currentHandItem === 'scanner';
    this.wristPad.visible =
      isBuildOrDismantle ||
      (this.currentHandItem !== 'pulse_rifle' && !isCluster && this.actionType !== 'spike_reload');
  }

  public setHandItem(item: HandItemId, immediate = false): void {
    const changed = this.currentHandItem !== item;
    this.currentHandItem = item;
    this.syncVisibleHandModels();
    if (this.currentTool === 'interact') {
      const handTint =
        item === 'arc_baton'
          ? '#d946ef'
          : item === 'spike_gun'
            ? '#f97316'
            : item === 'pulse_rifle'
              ? '#f43f5e'
              : item === 'patch_kit'
                ? '#4ade80'
                : item === 'zipline'
                  ? '#22d3ee'
                  : item === 'drop_drill'
                    ? '#ee6e1e'
                    : item === 'cluster_charge'
                      ? '#e62e4d'
                      : item === 'scanner'
                        ? '#38bdf8'
                        : MARATHON_PALETTE.acidLime;
      this.padScreenMat.color.set(handTint);
      this.padScreenMat.emissive.set(handTint);
    }
    if (!immediate && changed && this.currentTool === 'interact') {
      this.equipTimer = 0;
    }
  }

  public setTool(tool: ToolSelection, immediate = false): void {
    const changed = this.currentTool !== tool;
    this.currentTool = tool;

    const isBuild = tool !== 'interact';
    this.syncVisibleHandModels();

    if (isBuild) {
      const tint =
        tool === 'dismantle'
          ? MARATHON_PALETTE.crimson
          : tool === 'wire'
            ? MARATHON_PALETTE.bioTeal
            : tool === 'belt'
              ? MARATHON_PALETTE.acidLime
              : BUILDINGS[tool].color;
      this.buildLensMat.color.set(tint);
      this.buildLensMat.emissive.set(tint);
      (this.buildHoloCube.material as THREE.MeshBasicMaterial).color.set(tint);
      (this.buildHoloRing.material as THREE.MeshBasicMaterial).color.set(tint);
      this.padScreenMat.color.set(tint);
      this.padScreenMat.emissive.set(tint);
    } else {
      this.setHandItem(this.currentHandItem, true);
    }

    if (immediate) {
      this.equipTimer = 1;
      this.buildModeBlend = isBuild ? 1 : 0;
    } else if (changed) {
      this.equipTimer = 0;
    }
  }

  public triggerAction(action: ViewmodelAction): void {
    this.actionType = action;
    this.actionTimer = 0;

    switch (action) {
      case 'dismantle':
        this.actionDuration = 0.3;
        (this.buildBeam.material as THREE.MeshBasicMaterial).color.set(MARATHON_PALETTE.crimson);
        break;
      case 'mine':
        this.actionDuration = 0.34;
        break;
      case 'baton_swing': {
        this.actionDuration = 0.42;
        const now = performance.now();
        // Chain rapid swings into alternating Forehand -> Backhand melee combo!
        this.batonSwingDir = now - this.batonLastSwingMs < 1150 ? (this.batonSwingDir === 1 ? -1 : 1) : 1;
        this.batonLastSwingMs = now;
        break;
      }
      case 'fire':
        this.actionDuration = 0.34;
        break;
      case 'spike_dry_fire':
        this.actionDuration = 0.18;
        break;
      case 'spike_reload':
        this.actionDuration =
          this.spikeReloadToLoad >= 2 ? SPIKE_RELOAD_TWO_DURATION : SPIKE_RELOAD_ONE_DURATION;
        this.syncVisibleHandModels();
        break;
      case 'pulse_fire':
        this.actionDuration = 0.14;
        break;
      case 'heal':
        this.actionDuration = 0.72;
        break;
      case 'zipline_deploy':
        this.actionDuration = 0.44;
        break;
      case 'drop_deploy':
        this.actionDuration = 0.48;
        break;
      case 'cluster_throw':
        this.actionDuration = 0.4;
        break;
      case 'cluster_detonate':
        this.actionDuration = 0.46;
        this.syncVisibleHandModels();
        break;
      case 'scan':
        this.actionDuration = 0.78;
        break;
      case 'place':
        this.actionDuration = 0.28;
        (this.buildBeam.material as THREE.MeshBasicMaterial).color.set(MARATHON_PALETTE.bioTeal);
        break;
      case 'rotate':
        this.actionDuration = 0.22;
        break;
      case 'inspect':
        this.actionDuration = 0.26;
        break;
    }
  }

  public update(dt: number, timeSec: number, motion: ViewmodelMotion): void {
    // Smoothly blend between Mine/Use posture, Build-Mode posture, Kinetic Chisel, Arc Baton, Rail-Spike Launcher, and Scanner
    const targetBuild = this.currentTool !== 'interact' ? 1 : 0;
    this.buildModeBlend += (targetBuild - this.buildModeBlend) * Math.min(1, dt * 10);
    const targetSpike = this.currentTool === 'interact' && this.currentHandItem === 'spike_gun' ? 1 : 0;
    this.spikePoseBlend += (targetSpike - this.spikePoseBlend) * Math.min(1, dt * 12);
    const targetChisel = this.currentTool === 'interact' && this.currentHandItem === 'chisel' ? 1 : 0;
    this.chiselPoseBlend += (targetChisel - this.chiselPoseBlend) * Math.min(1, dt * 12);
    const targetBaton = this.currentTool === 'interact' && this.currentHandItem === 'arc_baton' ? 1 : 0;
    this.batonPoseBlend += (targetBaton - this.batonPoseBlend) * Math.min(1, dt * 12);
    const targetPulse = this.currentTool === 'interact' && this.currentHandItem === 'pulse_rifle' ? 1 : 0;
    this.pulsePoseBlend += (targetPulse - this.pulsePoseBlend) * Math.min(1, dt * 12);
    const targetPatch = !this.ziplineRiding && this.currentTool === 'interact' && this.currentHandItem === 'patch_kit' ? 1 : 0;
    this.patchPoseBlend += (targetPatch - this.patchPoseBlend) * Math.min(1, dt * 12);
    const targetZipline = !this.ziplineRiding && this.currentTool === 'interact' && this.currentHandItem === 'zipline' ? 1 : 0;
    this.ziplinePoseBlend += (targetZipline - this.ziplinePoseBlend) * Math.min(1, dt * 12);
    const targetZiplineRide = this.ziplineRiding ? 1 : 0;
    this.ziplineRideBlend += (targetZiplineRide - this.ziplineRideBlend) * Math.min(1, dt * 14);
    const targetDropDrill = !this.ziplineRiding && this.currentTool === 'interact' && this.currentHandItem === 'drop_drill' ? 1 : 0;
    this.dropDrillPoseBlend += (targetDropDrill - this.dropDrillPoseBlend) * Math.min(1, dt * 12);
    const targetCluster = !this.ziplineRiding && this.currentTool === 'interact' && this.currentHandItem === 'cluster_charge' ? 1 : 0;
    this.clusterPoseBlend += (targetCluster - this.clusterPoseBlend) * Math.min(1, dt * 12);
    const targetDetonator =
      targetCluster > 0.5 && (this.deployedClusterCount > 0 || this.actionType === 'cluster_detonate') ? 1 : 0;
    this.detonatorRaiseBlend += (targetDetonator - this.detonatorRaiseBlend) * Math.min(1, dt * 12);
    const targetScanner = !this.ziplineRiding && this.currentTool === 'interact' && this.currentHandItem === 'scanner' ? 1 : 0;
    this.scannerPoseBlend += (targetScanner - this.scannerPoseBlend) * Math.min(1, dt * 12);

    // Equip raise curve
    if (this.equipTimer < 1) {
      this.equipTimer = Math.min(1, this.equipTimer + dt * 4.8);
    }
    const equipEase = 1 - Math.pow(1 - this.equipTimer, 3);
    const equipDropY = (1 - equipEase) * -0.22;
    const equipPitch = (1 - equipEase) * -0.45;

    // Walk bob & breathing
    const speedFactor = Math.min(1, motion.moveSpeed / 8);
    if (motion.onGround && speedFactor > 0.05 && !motion.modalOpen) {
      this.walkPhase += dt * (6.5 + speedFactor * 4.5);
    }
    const bobX = Math.cos(this.walkPhase) * 0.018 * speedFactor;
    const bobY = Math.abs(Math.sin(this.walkPhase)) * -0.02 * speedFactor;
    const idleBreathY = Math.sin(timeSec * 2.1) * 0.005;

    // Damped look-inertia sway
    const targetSwayX = THREE.MathUtils.clamp(-motion.yawDelta * 0.35, -0.055, 0.055);
    const targetSwayY = THREE.MathUtils.clamp(-motion.pitchDelta * 0.3, -0.04, 0.04);
    this.swayX += (targetSwayX - this.swayX) * Math.min(1, dt * 11);
    this.swayY += (targetSwayY - this.swayY) * Math.min(1, dt * 11);

    const airDipY = motion.onGround ? 0 : -0.035;
    this.swayGroup.position.set(bobX + this.swayX, bobY + idleBreathY + this.swayY + airDipY, 0);

    // Base resting poses for Right and Left arms
    // Right arm sits lower-right; frames heroically when wielding the Rail-Spike Launcher
    let rPosX = THREE.MathUtils.lerp(0.38, 0.35, this.buildModeBlend);
    let rPosY = THREE.MathUtils.lerp(-0.33, -0.30, this.buildModeBlend);
    let rPosZ = THREE.MathUtils.lerp(-0.52, -0.55, this.buildModeBlend);
    let rRotX = THREE.MathUtils.lerp(0.12, 0.06, this.buildModeBlend);
    let rRotY = THREE.MathUtils.lerp(0.18, 0.12, this.buildModeBlend);
    let rRotZ = THREE.MathUtils.lerp(-0.08, -0.04, this.buildModeBlend);

    // Blend into dedicated tactical FPS weapon/tool framing for Kinetic Chisel & Rail-Spike Launcher
    rPosX = THREE.MathUtils.lerp(rPosX, 0.275, this.chiselPoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.255, this.chiselPoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.37, this.chiselPoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.05, this.chiselPoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.14, this.chiselPoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, -0.07, this.chiselPoseBlend);

    // Arc Stun Baton tactical melee stance: held slightly raised-right so the striped collar, 5 silver rings & crackling prongs shine
    rPosX = THREE.MathUtils.lerp(rPosX, 0.30, this.batonPoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.30, this.batonPoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.37, this.batonPoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.02, this.batonPoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.16, this.batonPoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, 0.14, this.batonPoseBlend);

    rPosX = THREE.MathUtils.lerp(rPosX, 0.255, this.spikePoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.295, this.spikePoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.39, this.spikePoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.04, this.spikePoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.095, this.spikePoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, -0.025, this.spikePoseBlend);

    // MIDA Pulse Rifle hero bullpup stance: crisp lower-right shouldered framing showing reflex optic, cyan reticle & white chassis
    rPosX = THREE.MathUtils.lerp(rPosX, 0.27, this.pulsePoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.355, this.pulsePoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.34, this.pulsePoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.025, this.pulsePoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.085, this.pulsePoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, -0.02, this.pulsePoseBlend);

    // NuCaloric Bio-Patch Kit handheld stance: palm-presented hard-shell medical case showing lid cross & acid-lime frame
    rPosX = THREE.MathUtils.lerp(rPosX, 0.285, this.patchPoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.295, this.patchPoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.36, this.patchPoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.08, this.patchPoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.24, this.patchPoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, 0.04, this.patchPoseBlend);

    // Line-Zipper aiming stance: crisp lower-right framing highlighting glowing overhead pulley wheel, white chassis & teal projector
    rPosX = THREE.MathUtils.lerp(rPosX, 0.275, this.ziplinePoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.325, this.ziplinePoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.39, this.ziplinePoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.04, this.ziplinePoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.14, this.ziplinePoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, -0.05, this.ziplinePoseBlend);

    // Traxus Drop-Drill portable carry stance: held cleanly by top carry bail so safety-orange drum, 3 tripod legs & auger hang heroically below the hand!
    rPosX = THREE.MathUtils.lerp(rPosX, 0.30, this.dropDrillPoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, 0.04, this.dropDrillPoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.48, this.dropDrillPoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, -0.1, this.dropDrillPoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.14, this.dropDrillPoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, -0.06, this.dropDrillPoseBlend);

    // MIDA Cluster Charge held-in-hand stance: cradled cleanly in right palm with crimson 6-pod core & pull-ring visible!
    rPosX = THREE.MathUtils.lerp(rPosX, 0.28, this.clusterPoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.265, this.clusterPoseBlend);
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.37, this.clusterPoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.1, this.clusterPoseBlend);
    rRotY = THREE.MathUtils.lerp(rRotY, 0.22, this.clusterPoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, 0.05, this.clusterPoseBlend);

    // Telemetry Scanner readout stance: compact handheld angle so the cyan oscilloscope screen & antenna read cleanly
    rPosX = THREE.MathUtils.lerp(rPosX, 0.255, this.scannerPoseBlend);
    rPosY = THREE.MathUtils.lerp(rPosY, -0.285, this.scannerPoseBlend) + equipDropY;
    rPosZ = THREE.MathUtils.lerp(rPosZ, -0.40, this.scannerPoseBlend);
    rRotX = THREE.MathUtils.lerp(rRotX, 0.12, this.scannerPoseBlend) + equipPitch;
    rRotY = THREE.MathUtils.lerp(rRotY, 0.26, this.scannerPoseBlend);
    rRotZ = THREE.MathUtils.lerp(rRotZ, 0.04, this.scannerPoseBlend);

    // Active Zipline Riding pose: raise Line-Zipper heroically up to the overhead cable!
    if (this.ziplineRideBlend > 0.001) {
      const rideVibe = Math.sin(timeSec * 36) * 0.004 * this.ziplineRideBlend;
      rPosX = THREE.MathUtils.lerp(rPosX, 0.065, this.ziplineRideBlend);
      rPosY = THREE.MathUtils.lerp(rPosY, 0.075 + rideVibe, this.ziplineRideBlend);
      rPosZ = THREE.MathUtils.lerp(rPosZ, -0.42, this.ziplineRideBlend);
      rRotX = THREE.MathUtils.lerp(rRotX, -0.04, this.ziplineRideBlend);
      rRotY = THREE.MathUtils.lerp(rRotY, 0.04, this.ziplineRideBlend);
      rRotZ = THREE.MathUtils.lerp(rRotZ, 0.02, this.ziplineRideBlend);
    }

    // Left arm rests lower-left in Mine mode, tucks cleanly out of sightline for 1-handed tools,
    // or raises the Wrist Holo-Pad in Build Mode
    let lPosX = THREE.MathUtils.lerp(-0.42, -0.35, this.buildModeBlend);
    let lPosY = THREE.MathUtils.lerp(-0.42, -0.31, this.buildModeBlend);
    let lPosZ = THREE.MathUtils.lerp(-0.47, -0.53, this.buildModeBlend);
    let lRotX = THREE.MathUtils.lerp(0.24, 0.34, this.buildModeBlend);
    let lRotY = THREE.MathUtils.lerp(-0.22, -0.38, this.buildModeBlend);
    let lRotZ = THREE.MathUtils.lerp(0.15, 0.28, this.buildModeBlend);

    const oneHandTuck = Math.max(
      this.spikePoseBlend,
      this.chiselPoseBlend,
      this.batonPoseBlend,
      this.patchPoseBlend,
      this.ziplinePoseBlend,
      this.ziplineRideBlend,
      this.dropDrillPoseBlend,
      this.clusterPoseBlend,
      this.scannerPoseBlend
    );
    lPosX = THREE.MathUtils.lerp(lPosX, -0.48, oneHandTuck);
    lPosY = THREE.MathUtils.lerp(lPosY, -0.54, oneHandTuck) + equipDropY * 0.6;
    lPosZ = THREE.MathUtils.lerp(lPosZ, -0.44, oneHandTuck);
    lRotX = THREE.MathUtils.lerp(lRotX, 0.14, oneHandTuck);
    lRotY = THREE.MathUtils.lerp(lRotY, -0.18, oneHandTuck);
    lRotZ = THREE.MathUtils.lerp(lRotZ, 0.12, oneHandTuck);

    // Raise left-hand MIDA remote plunger detonator cleanly when Cluster Charges are armed on the map!
    if (this.detonatorRaiseBlend > 0.001) {
      lPosX = THREE.MathUtils.lerp(lPosX, -0.29, this.detonatorRaiseBlend);
      lPosY = THREE.MathUtils.lerp(lPosY, -0.28, this.detonatorRaiseBlend);
      lPosZ = THREE.MathUtils.lerp(lPosZ, -0.4, this.detonatorRaiseBlend);
      lRotX = THREE.MathUtils.lerp(lRotX, 0.08, this.detonatorRaiseBlend);
      lRotY = THREE.MathUtils.lerp(lRotY, -0.24, this.detonatorRaiseBlend);
      lRotZ = THREE.MathUtils.lerp(lRotZ, -0.04, this.detonatorRaiseBlend);
    }

    // Two-handed support grip for the MIDA Pulse Rifle: left hand reaches cleanly beneath the forward handguard
    lPosX = THREE.MathUtils.lerp(lPosX, 0.06, this.pulsePoseBlend);
    lPosY = THREE.MathUtils.lerp(lPosY, -0.355, this.pulsePoseBlend) + equipDropY * 0.7;
    lPosZ = THREE.MathUtils.lerp(lPosZ, -0.54, this.pulsePoseBlend);
    lRotX = THREE.MathUtils.lerp(lRotX, 0.14, this.pulsePoseBlend);
    lRotY = THREE.MathUtils.lerp(lRotY, -0.62, this.pulsePoseBlend);
    lRotZ = THREE.MathUtils.lerp(lRotZ, 0.28, this.pulsePoseBlend);

    // Reset transient VFX & mechanical weapon parts to resting state
    this.chiselRig.sparkBurstGroup.visible = false;
    this.chiselSparkLight.intensity = 0;
    this.chiselRig.bladeGroup.position.x = this.miningTool.visible ? Math.sin(timeSec * 24) * 0.002 : 0;
    this.chiselRig.powerLedMat.emissiveIntensity = 1.05 + Math.sin(timeSec * 5) * 0.2;

    // Live crackling violet-magenta plasma filaments on the Arc Stun Baton!
    this.batonRig.strikeBurstGroup.visible = false;
    this.batonSlashArcGroup.visible = false;
    this.batonSlashOuterMat.opacity = 0;
    this.batonSlashCoreMat.opacity = 0;
    const arcPulse = Math.sin(timeSec * 22) * 0.5 + 0.5;
    const arcFlicker = Math.sin(timeSec * 47) > -0.35;
    this.batonRig.arcBoltA.visible = arcFlicker;
    this.batonRig.arcBoltA.rotation.x = Math.sin(timeSec * 31) * 0.35;
    this.batonRig.arcBoltB.visible = Math.cos(timeSec * 39) > -0.15;
    this.batonRig.arcBoltB.rotation.x = Math.cos(timeSec * 27) * 0.45;
    this.batonRig.arcMat.emissiveIntensity = 1.85 + arcPulse * 0.65;
    this.batonRig.arcCoreMat.emissiveIntensity = 2.4 + arcPulse * 0.85;
    this.batonRig.arcLight.intensity = this.arcBatonTool.visible ? 0.5 + arcPulse * 0.35 : 0;
    this.spikeRig.muzzleFlashGroup.visible = false;
    this.muzzleLight.intensity = 0;
    this.spikeRig.barrelPivotGroup.rotation.z = 0;
    this.spikeRig.insertSpikeGroup.visible = false;
    this.spikeRig.slideGroup.position.x = 0;
    this.spikeRig.triggerMesh.rotation.z = 0.25;
    const upperLoaded = this.spikeLoadedCount >= 2;
    const lowerLoaded = this.spikeLoadedCount >= 1;
    this.spikeRig.upperFrontSpike.visible = upperLoaded;
    this.spikeRig.lowerFrontSpike.visible = lowerLoaded;
    this.spikeRig.upperRearCap.visible = upperLoaded;
    this.spikeRig.lowerRearCap.visible = lowerLoaded;
    const emptyBlink = 0.9 + Math.sin(timeSec * 10) * 0.55;
    const upperColor = upperLoaded ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.crimson;
    const lowerColor = lowerLoaded ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.crimson;
    this.spikeRig.upperLedMat.color.set(upperColor);
    this.spikeRig.upperLedMat.emissive.set(upperColor);
    this.spikeRig.upperLedMat.emissiveIntensity = upperLoaded ? 1.45 : this.spikeLoadedCount === 0 ? emptyBlink : 0.45;
    this.spikeRig.lowerLedMat.color.set(lowerColor);
    this.spikeRig.lowerLedMat.emissive.set(lowerColor);
    this.spikeRig.lowerLedMat.emissiveIntensity = lowerLoaded ? 1.45 : emptyBlink;

    // MIDA Pulse Rifle resting state (glowing holo reticle, plasma coils & rear charge bar)
    this.pulseRig.muzzleFlashGroup.visible = false;
    this.pulseRig.muzzleLight.intensity = 0;
    this.pulseRig.boltGroup.position.x = 0;
    this.pulseRig.triggerMesh.rotation.z = 0.2;
    this.pulseRig.coilMat.emissiveIntensity = 1.15 + Math.sin(timeSec * 6.5) * 0.22;
    this.pulseRig.reticleMat.emissiveIntensity = 1.65 + Math.sin(timeSec * 4.5) * 0.2;
    const pulseReadyColor = this.pulseAmmoLoaded ? '#38e8ff' : MARATHON_PALETTE.crimson;
    this.pulseRig.chargeBarMat.color.set(pulseReadyColor);
    this.pulseRig.chargeBarMat.emissive.set(pulseReadyColor);
    this.pulseRig.chargeBarMat.emissiveIntensity = this.pulseAmmoLoaded ? 1.4 : 1.1 + Math.sin(timeSec * 12) * 0.5;

    // NuCaloric Bio-Patch Kit resting state (closed clamshell lid + live medical status LED)
    this.patchRig.lidGroup.rotation.x = 0;
    this.patchRig.healBurstGroup.visible = false;
    this.patchRig.healLight.intensity = 0;
    const patchColor = this.patchKitsAvailable ? '#4ade80' : MARATHON_PALETTE.crimson;
    this.patchRig.statusLedMat.color.set(patchColor);
    this.patchRig.statusLedMat.emissive.set(patchColor);
    this.patchRig.statusLedMat.emissiveIntensity = this.patchKitsAvailable
      ? 1.35 + Math.sin(timeSec * 3.6) * 0.25
      : 1.0 + Math.sin(timeSec * 11) * 0.5;
    this.patchRig.gelTrayMat.emissiveIntensity = 1.4;

    // Line-Zipper resting & live riding pulley spin / holographic rangefinder LED state
    this.ziplineRig.deployFlashGroup.visible = false;
    this.ziplineRig.deployLight.intensity = 0;
    this.ziplineRig.triggerMesh.rotation.z = 0.2;
    const zipSpinRate = this.ziplineRiding
      ? Math.max(14, this.ziplineRideSpeed * 1.45)
      : this.ziplineTargetValid
        ? 1.85
        : 0.35;
    this.pulleyWheelAngle += dt * zipSpinRate;
    this.ziplineRig.pulleyWheelGroup.rotation.z = this.pulleyWheelAngle;
    const zipColor = this.ziplineRiding
      ? '#7cf4ff'
      : this.ziplineTargetValid
        ? '#22d3ee'
        : MARATHON_PALETTE.crimson;
    this.ziplineRig.statusLedMat.color.set(zipColor);
    this.ziplineRig.statusLedMat.emissive.set(zipColor);
    this.ziplineRig.statusLedMat.emissiveIntensity = this.ziplineRiding
      ? 2.4 + Math.sin(timeSec * 24) * 0.4
      : this.ziplineTargetValid
        ? 1.45 + Math.sin(timeSec * 5) * 0.25
        : 1.0 + Math.sin(timeSec * 10) * 0.45;
    this.ziplineRig.projectorMat.color.set(zipColor);
    this.ziplineRig.projectorMat.emissive.set(zipColor);
    this.ziplineRig.projectorMat.emissiveIntensity = this.ziplineTargetValid || this.ziplineRiding ? 1.8 : 0.9;
    this.ziplineRig.pulleyGlowMat.emissiveIntensity = this.ziplineRiding
      ? 1.55 + Math.sin(timeSec * 28) * 0.35
      : 0.72 + Math.sin(timeSec * 4) * 0.12;
    this.ziplineRig.rideSparkGroup.visible = this.ziplineRiding;
    if (this.ziplineRiding) {
      this.ziplineRig.rideSparkGroup.rotation.z = timeSec * 32;
      this.ziplineRig.rideSparkGroup.scale.setScalar(0.8 + Math.sin(timeSec * 44) * 0.28);
      this.ziplineRig.deployLight.intensity = 1.4 + Math.sin(timeSec * 30) * 0.35;
    }

    // Traxus Drop-Drill Unit resting state (slow idle auger spin + top beacon LED indicating valid node lock / stock)
    this.dropDrillRig.deployLight.intensity = 0;
    const drillSpinRate = this.dropDrillAvailable ? (this.dropDrillTargetValid ? 5.4 : 1.1) : 0;
    this.dropDrillAugerAngle += dt * drillSpinRate;
    this.dropDrillRig.augerGroup.rotation.y = this.dropDrillAugerAngle;
    const ddColor = !this.dropDrillAvailable
      ? MARATHON_PALETTE.crimson
      : this.dropDrillTargetValid
        ? MARATHON_PALETTE.acidLime
        : '#f59e0b';
    this.dropDrillRig.statusLedMat.color.set(ddColor);
    this.dropDrillRig.statusLedMat.emissive.set(ddColor);
    this.dropDrillRig.statusLedMat.emissiveIntensity = this.dropDrillTargetValid
      ? 1.85 + Math.sin(timeSec * 7) * 0.35
      : 1.15 + Math.sin(timeSec * 4) * 0.2;
    this.dropDrillRig.fuelGlowMat.emissiveIntensity = this.dropDrillAvailable
      ? 1.0 + Math.sin(timeSec * 3.5) * 0.22
      : 0.25;

    // MIDA Cluster Charge & left-hand remote detonator resting state
    this.clusterChargeRig.chargeBody.visible = this.clusterChargesAvailable;
    this.clusterChargeRig.ledMat.emissiveIntensity = 1.2 + Math.sin(timeSec * 6.5) * 0.45;
    this.detonatorRig.plungerGroup.position.y = 0.112;
    this.detonatorRig.flashLight.intensity = 0;
    const detBlink = this.deployedClusterCount > 0 ? 1.4 + Math.sin(timeSec * 12) * 0.9 : 0.35;
    this.detonatorRig.armedLedMat.emissiveIntensity = detBlink;
    this.scannerRig.pulseRingPrimary.visible = false;
    this.scannerRig.pulseRingSecondary.visible = false;
    this.scannerRig.emitterLight.intensity = 0.22;
    this.scannerRig.screenMat.emissiveIntensity = 0.82 + Math.sin(timeSec * 3.8) * 0.16;
    this.scannerRig.waveMat.emissiveIntensity = 1.85 + Math.sin(timeSec * 7.2) * 0.35;
    this.scannerRig.antennaTipMat.emissiveIntensity = 1.3 + Math.sin(timeSec * 5.5) * 0.4;
    // Continuous smooth oscilloscope sweep bar traveling left-to-right across the scanner screen
    const sweepCycle = (timeSec * 0.72) % 1;
    this.scannerRig.radarSweepBar.position.x = THREE.MathUtils.lerp(-0.078, 0.078, sweepCycle);
    (this.buildBeam.material as THREE.MeshBasicMaterial).opacity = 0;

    // Action overlay animations
    if (this.actionType) {
      this.actionTimer += dt;
      const t = Math.min(1, this.actionTimer / this.actionDuration);

      if (this.actionType === 'baton_swing' || (this.actionType === 'mine' && this.arcBatonTool.visible)) {
        // Dedicated 3-phase Arc Stun Baton melee swing (Wind-up -> Explosive Diagonal Whip Slash -> Damped Recovery)
        // Alternates Forehand (High-Right -> Low-Left) and Backhand (Low-Left -> High-Right) on rapid combos!
        const windEnd = 0.19;
        const slashEnd = 0.48;
        const smooth = (u: number) => u * u * (3 - 2 * u);

        let swingX = 0;
        let swingY = 0;
        let swingZ = 0;
        let swingPitch = 0;
        let swingYaw = 0;
        let swingRoll = 0;

        if (this.batonSwingDir === 1) {
          // Forehand diagonal slash: High-Right windup -> sweeping across center -> Low-Left follow-through
          if (t < windEnd) {
            const w = smooth(t / windEnd);
            swingX = 0.16 * w;
            swingY = 0.12 * w;
            swingZ = 0.08 * w;
            swingPitch = 0.34 * w;
            swingYaw = -0.32 * w;
            swingRoll = -0.44 * w;
          } else if (t < slashEnd) {
            const u = (t - windEnd) / (slashEnd - windEnd);
            const s = 1 - Math.pow(1 - u, 3); // explosive whip ease-out
            swingX = THREE.MathUtils.lerp(0.16, -0.46, s);
            swingY = THREE.MathUtils.lerp(0.12, -0.15, s) + Math.sin(u * Math.PI) * 0.04;
            swingZ = THREE.MathUtils.lerp(0.08, -0.18, Math.sin(u * Math.PI * 0.85));
            swingPitch = THREE.MathUtils.lerp(0.34, -0.82, s);
            swingYaw = THREE.MathUtils.lerp(-0.32, 1.18, s);
            swingRoll = THREE.MathUtils.lerp(-0.44, 1.32, s);
          } else {
            const r = smooth((t - slashEnd) / (1 - slashEnd));
            swingX = THREE.MathUtils.lerp(-0.46, 0, r);
            swingY = THREE.MathUtils.lerp(-0.15, 0, r);
            swingZ = THREE.MathUtils.lerp(-0.08, 0, r);
            swingPitch = THREE.MathUtils.lerp(-0.82, 0, r);
            swingYaw = THREE.MathUtils.lerp(1.18, 0, r);
            swingRoll = THREE.MathUtils.lerp(1.32, 0, r);
          }
        } else {
          // Backhand reverse diagonal slash: Low-Left windup -> sweeping up-across -> High-Right follow-through
          if (t < windEnd) {
            const w = smooth(t / windEnd);
            swingX = -0.34 * w;
            swingY = -0.14 * w;
            swingZ = 0.05 * w;
            swingPitch = -0.26 * w;
            swingYaw = 0.88 * w;
            swingRoll = 0.96 * w;
          } else if (t < slashEnd) {
            const u = (t - windEnd) / (slashEnd - windEnd);
            const s = 1 - Math.pow(1 - u, 3);
            swingX = THREE.MathUtils.lerp(-0.34, 0.22, s);
            swingY = THREE.MathUtils.lerp(-0.14, 0.11, s);
            swingZ = THREE.MathUtils.lerp(0.05, -0.17, Math.sin(u * Math.PI * 0.85));
            swingPitch = THREE.MathUtils.lerp(-0.26, -0.52, s);
            swingYaw = THREE.MathUtils.lerp(0.88, -0.62, s);
            swingRoll = THREE.MathUtils.lerp(0.96, -0.74, s);
          } else {
            const r = smooth((t - slashEnd) / (1 - slashEnd));
            swingX = THREE.MathUtils.lerp(0.22, 0, r);
            swingY = THREE.MathUtils.lerp(0.11, 0, r);
            swingZ = THREE.MathUtils.lerp(-0.06, 0, r);
            swingPitch = THREE.MathUtils.lerp(-0.52, 0, r);
            swingYaw = THREE.MathUtils.lerp(-0.62, 0, r);
            swingRoll = THREE.MathUtils.lerp(-0.74, 0, r);
          }
        }

        rPosX += swingX;
        rPosY += swingY;
        rPosZ += swingZ;
        rRotX += swingPitch;
        rRotY += swingYaw;
        rRotZ += swingRoll;

        // Blazing violet-cyan plasma discharge & sweeping slash arc ribbon through strike apex!
        if (t > 0.16 && t < 0.62) {
          const arcU = (t - 0.16) / 0.46;
          const flash = Math.sin(arcU * Math.PI);
          this.batonRig.arcBoltA.visible = true;
          this.batonRig.arcBoltB.visible = true;
          this.batonRig.arcMat.emissiveIntensity = 3.2 + flash * 2.4;
          this.batonRig.arcCoreMat.emissiveIntensity = 4.0 + flash * 2.8;
          this.batonRig.strikeBurstGroup.visible = true;
          this.batonRig.strikeBurstGroup.scale.setScalar(0.9 + flash * 1.65);
          this.batonRig.strikeBurstGroup.rotation.x = timeSec * 38;
          this.batonRig.strikeBurstGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = flash * 0.96;
          });
          this.batonRig.arcLight.intensity = 1.6 + flash * 3.4;

          // Sweeping electric plasma smear ribbon cutting across screen center
          this.batonSlashArcGroup.visible = true;
          this.batonSlashArcGroup.rotation.set(
            0.22,
            0,
            this.batonSwingDir === 1 ? -0.52 + arcU * 1.15 : 2.58 - arcU * 1.15
          );
          this.batonSlashArcGroup.scale.set(1.18 + arcU * 0.28, 0.72 + flash * 0.25, 1);
          this.batonSlashOuterMat.opacity = flash * 0.72;
          this.batonSlashCoreMat.opacity = flash * 0.92;
        }
      } else if (this.actionType === 'mine') {
        // Snappy windup -> forward kinetic chisel thrust -> damped settle
        const strike = t < 0.26 ? -Math.sin((t / 0.26) * Math.PI * 0.5) * 0.32 : Math.sin(((t - 0.26) / 0.74) * Math.PI);
        rPosZ -= strike * 0.14;
        rPosY -= Math.max(0, strike) * 0.065;
        rRotX -= strike * 0.58;
        rRotZ += strike * 0.18;

        // High-frequency reciprocating sawtooth blade jackhammer + glowing power surge while cutting!
        if (this.miningTool.visible && t > 0.18 && t < 0.82) {
          this.chiselRig.bladeGroup.position.x = -0.018 + Math.sin(timeSec * 85) * 0.024;
          this.chiselRig.powerLedMat.emissiveIntensity = 2.6;
        }

        // Spark burst right at strike apex
        if (t > 0.28 && t < 0.72) {
          const flash = Math.sin(((t - 0.28) / 0.44) * Math.PI);
          this.chiselRig.sparkBurstGroup.visible = true;
          this.chiselRig.sparkBurstGroup.scale.setScalar(0.7 + flash * 1.15);
          this.chiselRig.sparkBurstGroup.rotation.x = timeSec * 28;
          this.chiselRig.sparkBurstGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = flash * 0.92;
          });
          this.chiselSparkLight.intensity = flash * 2.0;
        }
      } else if (this.actionType === 'fire') {
        // Punchy asymmetric pneumatic recoil kick + reciprocating breech slide + per-barrel muzzle flash!
        const kick =
          t < 0.2 ? Math.sin((t / 0.2) * Math.PI * 0.5) : Math.pow(Math.max(0, 1 - (t - 0.2) / 0.8), 1.8);
        rPosZ += kick * 0.095;
        rPosY += kick * 0.022;
        rRotX += kick * 0.24;
        rRotZ -= kick * 0.065;

        // Left support hand kicks sympathetically
        lPosZ += kick * 0.055;
        lPosY += kick * 0.015;
        lRotX += kick * 0.1;

        // Reciprocating rear breech slide snaps back along +X (rear in weapon core space)
        this.spikeRig.slideGroup.position.x = kick * 0.052;
        if (t < 0.28) {
          this.spikeRig.triggerMesh.rotation.z = 0.58;
        }

        // Fired barrel's rear LED flashes hot amber-orange during discharge
        if (t < 0.52) {
          const firedLed =
            this.spikeLastFiredBarrel === 'upper' ? this.spikeRig.upperLedMat : this.spikeRig.lowerLedMat;
          firedLed.color.set('#f97316');
          firedLed.emissive.set('#ea580c');
          firedLed.emissiveIntensity = 2.1;
        }

        // Directional barrel-aligned star muzzle flash + warm point light pop
        if (t < 0.26) {
          const f = 1 - t / 0.26;
          this.spikeRig.muzzleFlashGroup.visible = true;
          this.spikeRig.muzzleFlashGroup.scale.setScalar(0.65 + f * 1.15);
          this.spikeRig.muzzleFlashGroup.rotation.x = timeSec * 36;
          this.spikeRig.muzzleFlashGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = f * 0.95;
          });
          this.muzzleLight.intensity = f * 2.4;
        }
      } else if (this.actionType === 'spike_dry_fire') {
        // Tactile empty-chamber trigger click & slight forward jolt with urgent crimson LED pulse
        const click = Math.sin(t * Math.PI);
        this.spikeRig.triggerMesh.rotation.z = 0.25 + click * 0.34;
        rPosZ += click * 0.014;
        rRotX += click * 0.04;
        rRotZ += click * 0.05;
        this.spikeRig.upperLedMat.emissiveIntensity = 2.4;
        this.spikeRig.lowerLedMat.emissiveIntensity = 2.4;
      } else if (this.actionType === 'spike_reload') {
        // Break-action twin-barrel reload: crack open barrels -> visibly slide Spike(s) into Lower & Upper barrels -> snap shut!
        const smooth = (u: number) => {
          const c = THREE.MathUtils.clamp(u, 0, 1);
          return c * c * (3 - 2 * c);
        };
        const twoBolts = this.spikeReloadToLoad >= 2;
        const openEnd = twoBolts ? 0.16 : 0.22;
        const closeStart = twoBolts ? 0.84 : 0.76;

        let openAmt = 1;
        let closeFlick = 0;
        if (t < openEnd) {
          openAmt = smooth(t / openEnd);
        } else if (t > closeStart) {
          const c = (t - closeStart) / (1 - closeStart);
          // Crisp upward snap-close curve
          openAmt = 1 - smooth(Math.min(1, c * 1.25));
          closeFlick = Math.sin(Math.min(1, c * 1.15) * Math.PI);
        }

        // Frame launcher in heroic 3/4 side-profile below the center reload bar so the wide-open V-break & BOTH barrels are 100% unobstructed!
        rPosX = THREE.MathUtils.lerp(rPosX, 0.215, openAmt);
        rPosY = THREE.MathUtils.lerp(rPosY, -0.315, openAmt) + closeFlick * 0.024;
        rPosZ = THREE.MathUtils.lerp(rPosZ, -0.495, openAmt);
        rRotX = THREE.MathUtils.lerp(rRotX, -0.06, openAmt) + closeFlick * 0.145;
        rRotY = THREE.MathUtils.lerp(rRotY, 0.66, openAmt);
        rRotZ = THREE.MathUtils.lerp(rRotZ, 0.22, openAmt);

        // Hinge twin over-under barrels wide open (~64°) and retract top release latch
        this.spikeRig.barrelPivotGroup.rotation.z = openAmt * 1.12;
        this.spikeRig.slideGroup.position.x = openAmt * 0.028;

        // Animate inserting spike bolt(s) directly down each barrel's coaxial bore!
        const LOWER_Y = 0.03;
        const UPPER_Y = 0.095;
        let handEngage = 0;
        let seatPulse = 0;

        const runBoltInsert = (u: number, barrelY: number, isSecondBolt: boolean): void => {
          const grabStart = isSecondBolt ? 0.12 : 0.04;
          const alignEnd = isSecondBolt ? 0.48 : 0.44;
          const seatEnd = 0.89;
          if (u < grabStart) {
            this.spikeRig.insertSpikeGroup.visible = false;
            handEngage = 0;
            return;
          }
          if (u < alignEnd) {
            const a = smooth((u - grabStart) / (alignEnd - grabStart));
            this.spikeRig.insertSpikeGroup.visible = true;
            this.spikeRig.insertSpikeGroup.position.set(
              THREE.MathUtils.lerp(0.215, 0.195, a),
              THREE.MathUtils.lerp(barrelY - 0.055, barrelY, a),
              THREE.MathUtils.lerp(0.145, 0.006, a)
            );
            this.spikeRig.insertSpikeGroup.rotation.set(
              0,
              THREE.MathUtils.lerp(-0.22, 0, a),
              THREE.MathUtils.lerp(0.14, 0, a)
            );
            handEngage = smooth((u - grabStart) / 0.2);
          } else if (u < seatEnd) {
            const p = smooth((u - alignEnd) / (seatEnd - alignEnd));
            this.spikeRig.insertSpikeGroup.visible = true;
            this.spikeRig.insertSpikeGroup.position.set(
              THREE.MathUtils.lerp(0.195, 0.002, p),
              barrelY,
              THREE.MathUtils.lerp(0.006, 0, p)
            );
            this.spikeRig.insertSpikeGroup.rotation.set(0, 0, 0);
            handEngage = 1;
          } else {
            const r = (u - seatEnd) / (1 - seatEnd);
            this.spikeRig.insertSpikeGroup.visible = false;
            seatPulse = Math.sin(r * Math.PI);
            // Hold last seated anchor briefly as fingers release smoothly back down
            this.spikeRig.insertSpikeGroup.position.set(0.03, barrelY, 0.02);
            this.spikeRig.insertSpikeGroup.rotation.set(0, 0, 0);
            handEngage = 1 - smooth(r);
          }
        };

        if (twoBolts) {
          const midSplit = 0.5;
          if (t >= openEnd && t < midSplit) {
            runBoltInsert((t - openEnd) / (midSplit - openEnd), LOWER_Y, false);
          } else if (t >= midSplit && t < closeStart) {
            runBoltInsert((t - midSplit) / (closeStart - midSplit), UPPER_Y, true);
          }
        } else if (t >= openEnd && t < closeStart) {
          const singleBarrelY = this.spikeReloadStartCount >= 1 ? UPPER_Y : LOWER_Y;
          runBoltInsert((t - openEnd) / (closeStart - openEnd), singleBarrelY, false);
        }

        // Tactile weapon bump as each heavy steel spike seats flush into its barrel
        if (seatPulse > 0.001) {
          rPosZ -= seatPulse * 0.015;
          rRotX -= seatPulse * 0.032;
        }

        // Amber loading pulse on empty barrel LEDs while breech is open
        if (openAmt > 0.25) {
          if (!lowerLoaded) {
            this.spikeRig.lowerLedMat.color.set('#f59e0b');
            this.spikeRig.lowerLedMat.emissive.set('#d97706');
            this.spikeRig.lowerLedMat.emissiveIntensity = 1.3;
          }
          if (!upperLoaded) {
            this.spikeRig.upperLedMat.color.set('#f59e0b');
            this.spikeRig.upperLedMat.emissive.set('#d97706');
            this.spikeRig.upperLedMat.emissiveIntensity = 1.3;
          }
        }

        // Reach left gloved hand up from lower-left so the forearm stays cleanly below the open twin barrels!
        if (handEngage > 0.001) {
          this.rightArm.position.set(rPosX, rPosY, rPosZ);
          this.rightArm.rotation.set(rRotX, rRotY, rRotZ);
          this.swayGroup.updateMatrixWorld(true);
          this.spikeRig.insertSpikeGripAnchor.getWorldPosition(this.tmpGripPos);
          this.swayGroup.worldToLocal(this.tmpGripPos);

          const tlRotX = 0.56;
          const tlRotY = -0.26;
          const tlRotZ = -0.18;
          this.tmpLeftEuler.set(tlRotX, tlRotY, tlRotZ, 'XYZ');
          this.tmpPalmOffset.set(0.01, -0.008, -0.265).applyEuler(this.tmpLeftEuler);
          const tlPosX = this.tmpGripPos.x - this.tmpPalmOffset.x;
          const tlPosY = this.tmpGripPos.y - this.tmpPalmOffset.y;
          const tlPosZ = this.tmpGripPos.z - this.tmpPalmOffset.z;

          lPosX = THREE.MathUtils.lerp(lPosX, tlPosX, handEngage);
          lPosY = THREE.MathUtils.lerp(lPosY, tlPosY, handEngage);
          lPosZ = THREE.MathUtils.lerp(lPosZ, tlPosZ, handEngage);
          lRotX = THREE.MathUtils.lerp(lRotX, tlRotX, handEngage);
          lRotY = THREE.MathUtils.lerp(lRotY, tlRotY, handEngage);
          lRotZ = THREE.MathUtils.lerp(lRotZ, tlRotZ, handEngage);
        }
      } else if (this.actionType === 'pulse_fire') {
        // Snappy tight rapid-fire bullpup recoil kick + reciprocating steel bolt + MIDA crimson-cyan muzzle flash!
        const kick =
          t < 0.24 ? Math.sin((t / 0.24) * Math.PI * 0.5) : Math.pow(Math.max(0, 1 - (t - 0.24) / 0.76), 1.6);
        rPosZ += kick * 0.048;
        rPosY += kick * 0.012;
        rRotX += kick * 0.092;
        rRotZ -= kick * 0.025;

        // Support hand recoils in sync with the rifle forestock
        lPosZ += kick * 0.042;
        lPosY += kick * 0.01;
        lRotX += kick * 0.065;

        // Reciprocating steel bolt carrier kicks cleanly backward along +X
        this.pulseRig.boltGroup.position.x = kick * 0.056;
        if (t < 0.45) {
          this.pulseRig.triggerMesh.rotation.z = 0.52;
        }

        // Plasma accelerator coils & rear status bar flare hotly on discharge
        this.pulseRig.coilMat.emissiveIntensity = 1.4 + kick * 2.8;
        this.pulseRig.chargeBarMat.emissiveIntensity = 1.8 + kick * 1.4;

        if (t < 0.48) {
          const f = 1 - t / 0.48;
          this.pulseRig.muzzleFlashGroup.visible = true;
          this.pulseRig.muzzleFlashGroup.scale.setScalar(0.75 + f * 1.15);
          this.pulseRig.muzzleFlashGroup.rotation.x = timeSec * 48;
          this.pulseRig.muzzleFlashGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = f * 0.96;
          });
          this.pulseRig.muzzleLight.intensity = f * 2.8;
        }
      } else if (this.actionType === 'heal') {
        // Hinged Bio-Patch Kit application: lift case inward -> pop clamshell open -> glowing emerald bio-gel surge -> snap shut!
        const lift = Math.sin(t * Math.PI);
        rPosX -= lift * 0.14;
        rPosY += lift * 0.085;
        rPosZ -= lift * 0.03;
        rRotX += lift * 0.22;
        rRotY += lift * 0.26;
        rRotZ += lift * 0.12;

        // Hinged clamshell pops open cleanly during mid-application (t = 0.12..0.82)
        const lidOpen =
          t < 0.24
            ? Math.min(1, t / 0.24)
            : t < 0.76
              ? 1
              : Math.max(0, 1 - (t - 0.76) / 0.24);
        const easedLid = lidOpen * lidOpen * (3 - 2 * lidOpen);
        this.patchRig.lidGroup.rotation.x = -easedLid * 1.15;

        // Illuminated interior bio-gel vials + rising emerald-lime healing aura & cross burst
        if (t > 0.18 && t < 0.84) {
          const h = Math.sin(((t - 0.18) / 0.66) * Math.PI);
          this.patchRig.gelTrayMat.emissiveIntensity = 1.8 + h * 2.4;
          this.patchRig.healBurstGroup.visible = true;
          this.patchRig.healBurstGroup.position.y = 0.14 + h * 0.1;
          this.patchRig.healBurstGroup.scale.setScalar(0.75 + h * 0.95);
          this.patchRig.healBurstGroup.rotation.y = timeSec * 4.5;
          this.patchRig.healBurstGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = h * 0.9;
          });
          this.patchRig.healLight.intensity = h * 2.8;
        }
      } else if (this.actionType === 'zipline_deploy') {
        // Pneumatic anchor-tether launch kick + rapid pulley spin-up + bright cyan projector flare!
        const kick =
          t < 0.26 ? Math.sin((t / 0.26) * Math.PI * 0.5) : Math.pow(Math.max(0, 1 - (t - 0.26) / 0.74), 1.65);
        rPosZ += kick * 0.075;
        rPosY += kick * 0.024;
        rRotX += kick * 0.14;
        rRotZ -= kick * 0.04;

        this.pulleyWheelAngle += dt * (28 * (1 - t));
        this.ziplineRig.pulleyWheelGroup.rotation.z = this.pulleyWheelAngle;
        if (t < 0.45) {
          this.ziplineRig.triggerMesh.rotation.z = 0.52;
        }
        this.ziplineRig.projectorMat.emissiveIntensity = 2.0 + kick * 3.0;
        this.ziplineRig.pulleyGlowMat.emissiveIntensity = 1.2 + kick * 1.8;

        if (t < 0.52) {
          const f = 1 - t / 0.52;
          this.ziplineRig.deployFlashGroup.visible = true;
          this.ziplineRig.deployFlashGroup.scale.setScalar(0.75 + f * 1.25);
          this.ziplineRig.deployFlashGroup.rotation.x = timeSec * 42;
          this.ziplineRig.deployFlashGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = f * 0.95;
          });
          this.ziplineRig.deployLight.intensity = f * 3.0;
        }
      } else if (this.actionType === 'drop_deploy') {
        // Satisfying weighted drop-toss downrange + rapid auger rev + recovery raise for next unit!
        const thrust = Math.sin(t * Math.PI);
        rPosZ -= thrust * 0.16;
        rPosY -= thrust * 0.14;
        rRotX -= thrust * 0.32;
        this.dropDrillAugerAngle += dt * (22 * (1 - t));
        this.dropDrillRig.augerGroup.rotation.y = this.dropDrillAugerAngle;
        this.dropDrillRig.deployLight.intensity = (1 - t) * 2.2;
      } else if (this.actionType === 'cluster_throw') {
        // Snappy wind-back -> crisp overhand lob forward -> brief empty hand -> draw next charge!
        if (t < 0.25) {
          const w = t / 0.25;
          rPosZ += w * 0.1;
          rPosY += w * 0.08;
          rRotX += w * 0.36;
        } else if (t < 0.62) {
          const p = (t - 0.25) / 0.37;
          const flick = Math.sin(p * Math.PI);
          rPosZ -= flick * 0.22;
          rPosY += (1 - p) * 0.06 - flick * 0.1;
          rRotX -= flick * 0.58;
          if (p > 0.2) this.clusterChargeRig.chargeBody.visible = false;
        } else {
          const draw = (t - 0.62) / 0.38;
          rPosY -= (1 - draw) * 0.18;
          rRotX -= (1 - draw) * 0.28;
        }
      } else if (this.actionType === 'cluster_detonate') {
        // Raise left-hand MIDA detonator cleanly -> slam crimson thumb plunger down -> flash!
        const lift = Math.sin(t * Math.PI);
        lPosX += lift * 0.07;
        lPosY += lift * 0.095;
        lPosZ -= lift * 0.04;
        lRotX += lift * 0.12;
        lRotY -= lift * 0.12;
        if (t > 0.22 && t < 0.72) {
          const press = Math.sin(((t - 0.22) / 0.5) * Math.PI);
          this.detonatorRig.plungerGroup.position.y = 0.112 - press * 0.024;
          this.detonatorRig.armedLedMat.emissiveIntensity = 3.6;
          this.detonatorRig.flashLight.intensity = press * 2.6;
        }
      } else if (this.actionType === 'scan') {
        // Raise Telemetry Scanner cleanly toward sightline & fire dual staggered cyan holographic sonar rings!
        const raise = Math.sin(t * Math.PI);
        rPosX -= raise * 0.05;
        rPosY += raise * 0.065;
        rPosZ -= raise * 0.03;
        rRotX += raise * 0.1;
        rRotY += raise * 0.06;

        // Fast sweep + intense cyan screen/antenna flare
        this.scannerRig.radarSweepBar.position.x = THREE.MathUtils.lerp(-0.078, 0.078, (t * 2.6) % 1);
        this.scannerRig.screenMat.emissiveIntensity = 1.45 + raise * 1.1;
        this.scannerRig.waveMat.emissiveIntensity = 2.8 + raise * 1.4;
        this.scannerRig.antennaTipMat.emissiveIntensity = 2.8 + raise * 1.8;
        this.scannerRig.emitterLight.intensity = 0.6 + raise * 2.4;

        // Primary sonar wave ring expanding visibly above & forward of the sensor head
        this.scannerRig.pulseRingPrimary.visible = true;
        this.scannerRig.pulseRingPrimary.scale.setScalar(0.65 + t * 2.1);
        this.scannerRig.pulseRingPrimary.position.set(0.01, 0.09 + t * 0.05, -0.23 - t * 0.12);
        (this.scannerRig.pulseRingPrimary.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t) * 0.95;

        // Staggered secondary Bio-Teal echo ring
        if (t > 0.14) {
          const t2 = Math.min(1, (t - 0.14) / 0.86);
          this.scannerRig.pulseRingSecondary.visible = true;
          this.scannerRig.pulseRingSecondary.scale.setScalar(0.55 + t2 * 1.75);
          this.scannerRig.pulseRingSecondary.position.set(0.01, 0.09 + t2 * 0.04, -0.23 - t2 * 0.1);
          (this.scannerRig.pulseRingSecondary.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t2) * 0.88;
        }
      } else if (this.actionType === 'place' || this.actionType === 'dismantle') {
        const kick = Math.sin(t * Math.PI);
        rPosZ += kick * 0.11;
        rRotX += kick * 0.22;

        // Left wrist pad pulses slightly on confirmation
        lPosY += kick * 0.03;

        // Brief emitter beam pulse (or spark pulse when dismantling in interact mode)
        const beamAlpha = Math.max(0, 1 - t * 2.2);
        if (this.buildGun.visible) {
          (this.buildBeam.material as THREE.MeshBasicMaterial).opacity = beamAlpha * 0.75;
          this.buildBeam.scale.set(1 + t * 0.8, 1, 1 + t * 0.8);
        } else if (this.miningTool.visible) {
          this.chiselRig.sparkBurstGroup.visible = beamAlpha > 0.02;
          this.chiselRig.sparkBurstGroup.scale.setScalar(0.8 + t * 1.1);
          this.chiselRig.sparkBurstGroup.traverse((obj) => {
            const m = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
            if (m && 'opacity' in m) m.opacity = beamAlpha * 0.85;
          });
        }
      } else if (this.actionType === 'rotate') {
        const flick = Math.sin(t * Math.PI);
        rRotZ -= flick * 0.45;
        lRotX += flick * 0.18;
        lPosY += flick * 0.05;
      } else if (this.actionType === 'inspect') {
        const raise = Math.sin(t * Math.PI);
        lPosY += raise * 0.12;
        lPosZ -= raise * 0.06;
        lRotY -= raise * 0.18;
      }

      if (this.actionTimer >= this.actionDuration) {
        const finished = this.actionType;
        this.actionType = null;
        if (finished === 'cluster_detonate' || finished === 'spike_reload') {
          this.syncVisibleHandModels();
        }
      }
    }

    // Apply transforms
    this.rightArm.position.set(rPosX, rPosY, rPosZ);
    this.rightArm.rotation.set(rRotX, rRotY, rRotZ);

    this.leftArm.position.set(lPosX, lPosY, lPosZ);
    this.leftArm.rotation.set(lRotX, lRotY, lRotZ);

    // Continuous subtle idle animations on tools
    if (this.buildGun.visible) {
      this.buildHoloCube.rotation.y = timeSec * 2.2;
      this.buildHoloCube.rotation.x = timeSec * 1.3;
      this.buildHoloCube.position.y = 0.08 + Math.sin(timeSec * 3.5) * 0.008;
      this.buildHoloRing.rotation.z = -timeSec * 2.0;
    }
  }
}
