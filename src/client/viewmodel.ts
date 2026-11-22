import * as THREE from 'three';
import { BUILDINGS } from '../shared/recipes';
import { createMarathonPanelTexture, MARATHON_PALETTE } from './marathonStyle';
import { HandItemId, ToolSelection } from './ui';

export type ViewmodelAction = 'mine' | 'fire' | 'scan' | 'place' | 'dismantle' | 'rotate' | 'inspect';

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
  private scannerTool = new THREE.Group();
  private buildGun = new THREE.Group();
  private wristPad = new THREE.Group();

  private chiselTipMat: THREE.MeshStandardMaterial;
  private mineFlash: THREE.Mesh;
  private batonCoreMat: THREE.MeshStandardMaterial;
  private batonFlash: THREE.Mesh;
  private muzzleFlash: THREE.Mesh;
  private scannerScreenMat: THREE.MeshStandardMaterial;
  private scannerRing: THREE.Mesh;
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
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#1f2630', roughness: 0.65, metalness: 0.25 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22, metalness: 0.85 });
    const trimAccent = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      emissive: MARATHON_PALETTE.acidLime,
      emissiveIntensity: 0.7,
    });
    const crimsonAccent = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.38, metalness: 0.2 });

    // Build Left & Right Runner cybernetic forearms + gloved hands
    this.buildArmMesh(this.rightArm, 1, suitPrimary, armorDark, gloveMat, trimAccent);
    this.buildArmMesh(this.leftArm, -1, suitPrimary, armorDark, gloveMat, trimAccent);

    // --- Right Hand Tool A: Kinetic Extractor Chisel ---
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.22, 10), armorDark);
    handle.position.set(0, 0.02, -0.02);
    handle.rotation.x = Math.PI * 0.15;
    this.miningTool.add(handle);

    const headHousing = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.16), armorDark);
    headHousing.position.set(0, 0.12, -0.07);
    this.miningTool.add(headHousing);

    const headStripe = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.022, 0.12), crimsonAccent);
    headStripe.position.set(0, 0.148, -0.07);
    this.miningTool.add(headStripe);

    const chiselBlade = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 4), steelMat);
    chiselBlade.rotation.x = -Math.PI / 2;
    chiselBlade.position.set(0, 0.12, -0.21);
    this.miningTool.add(chiselBlade);

    this.chiselTipMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.acidLime,
      emissive: MARATHON_PALETTE.acidLime,
      emissiveIntensity: 0.9,
    });
    const chiselGlow = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.02, 0.08), this.chiselTipMat);
    chiselGlow.position.set(0, 0.12, -0.11);
    this.miningTool.add(chiselGlow);

    // Mining spark burst sphere (visible briefly during strike)
    this.mineFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      new THREE.MeshBasicMaterial({ color: MARATHON_PALETTE.acidLime, transparent: true, opacity: 0 })
    );
    this.mineFlash.position.set(0, 0.12, -0.3);
    this.miningTool.add(this.mineFlash);

    this.miningTool.position.set(-0.02, 0.03, -0.26);
    this.rightArm.add(this.miningTool);

    // --- Right Hand Tool A2: Marathon Arc Stun Baton (Melee) ---
    const batonGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.24, 10), armorDark);
    batonGrip.position.set(0, 0.04, -0.02);
    batonGrip.rotation.x = 0.28;
    this.arcBatonTool.add(batonGrip);

    const batonShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.28, 10), suitPrimary);
    batonShaft.position.set(0, 0.2, -0.14);
    batonShaft.rotation.x = -0.82;
    this.arcBatonTool.add(batonShaft);

    this.batonCoreMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });
    for (const px of [-0.028, 0.028]) {
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.16), steelMat);
      prong.position.set(px, 0.28, -0.27);
      prong.rotation.x = -0.22;
      this.arcBatonTool.add(prong);
    }
    const arcCore = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8), this.batonCoreMat);
    arcCore.rotation.x = Math.PI / 2;
    arcCore.position.set(0, 0.28, -0.28);
    this.arcBatonTool.add(arcCore);

    this.batonFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: MARATHON_PALETTE.bioTeal, transparent: true, opacity: 0 })
    );
    this.batonFlash.position.set(0, 0.28, -0.35);
    this.arcBatonTool.add(this.batonFlash);
    this.arcBatonTool.position.set(-0.02, 0.02, -0.24);
    this.arcBatonTool.visible = false;
    this.rightArm.add(this.arcBatonTool);

    // --- Right Hand Tool A3: Traxus Pneumatic Spike Carbine (Ranged) ---
    const rifleAmber = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.38, metalness: 0.22 });
    const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.055), armorDark);
    rGrip.position.set(0, -0.02, 0.01);
    rGrip.rotation.x = 0.22;
    this.spikeGunTool.add(rGrip);

    const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.095, 0.34), armorDark);
    rBody.position.set(0, 0.06, -0.1);
    this.spikeGunTool.add(rBody);

    const rShroud = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.036, 0.24), rifleAmber);
    rShroud.position.set(0, 0.098, -0.11);
    this.spikeGunTool.add(rShroud);

    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10), steelMat);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.072, -0.34);
    this.spikeGunTool.add(rBarrel);

    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.068), armorDark);
    rMag.position.set(0, -0.02, -0.14);
    rMag.rotation.x = -0.18;
    this.spikeGunTool.add(rMag);

    const rSight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.07), trimAccent);
    rSight.position.set(0, 0.125, -0.05);
    this.spikeGunTool.add(rSight);

    this.muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0 })
    );
    this.muzzleFlash.position.set(0, 0.072, -0.49);
    this.spikeGunTool.add(this.muzzleFlash);
    this.spikeGunTool.position.set(-0.02, 0.03, -0.24);
    this.spikeGunTool.visible = false;
    this.rightArm.add(this.spikeGunTool);

    // --- Right Hand Tool A4: CyberAcme Handheld Telemetry Scanner ---
    const scanBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.16), armorDark);
    scanBody.position.set(0, 0.06, -0.08);
    scanBody.rotation.x = 0.35;
    this.scannerTool.add(scanBody);

    this.scannerScreenMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.15,
      roughness: 0.15,
    });
    const scanScreen = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.012, 0.12), this.scannerScreenMat);
    scanScreen.position.set(0, 0.098, -0.08);
    scanScreen.rotation.x = 0.35;
    this.scannerTool.add(scanScreen);

    for (const ax of [-0.042, 0.042]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.12, 6), steelMat);
      ant.position.set(ax, 0.12, -0.17);
      ant.rotation.x = -0.35;
      this.scannerTool.add(ant);
    }

    this.scannerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.07, 0.008, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0 })
    );
    this.scannerRing.position.set(0, 0.11, -0.24);
    this.scannerTool.add(this.scannerRing);
    this.scannerTool.position.set(-0.02, 0.04, -0.25);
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

    // Subtle dedicated fill light attached near camera so arms are always crisply shaded
    const vmLight = new THREE.PointLight('#ffffff', 0.45, 3);
    vmLight.position.set(0, 0.35, -0.1);
    this.root.add(vmLight);

    this.setTool('interact', true);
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
    const isBuildOrDismantle = this.currentTool !== 'interact';
    this.buildGun.visible = isBuildOrDismantle;
    this.miningTool.visible = !isBuildOrDismantle && this.currentHandItem === 'chisel';
    this.arcBatonTool.visible = !isBuildOrDismantle && this.currentHandItem === 'arc_baton';
    this.spikeGunTool.visible = !isBuildOrDismantle && this.currentHandItem === 'spike_gun';
    this.scannerTool.visible = !isBuildOrDismantle && this.currentHandItem === 'scanner';
  }

  public setHandItem(item: HandItemId, immediate = false): void {
    const changed = this.currentHandItem !== item;
    this.currentHandItem = item;
    this.syncVisibleHandModels();
    if (this.currentTool === 'interact') {
      const handTint =
        item === 'arc_baton'
          ? MARATHON_PALETTE.bioTeal
          : item === 'spike_gun'
            ? '#f97316'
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
        (this.mineFlash.material as THREE.MeshBasicMaterial).color.set(MARATHON_PALETTE.crimson);
        break;
      case 'mine':
        this.actionDuration = 0.32;
        (this.mineFlash.material as THREE.MeshBasicMaterial).color.set(MARATHON_PALETTE.acidLime);
        break;
      case 'fire':
        this.actionDuration = 0.22;
        break;
      case 'scan':
        this.actionDuration = 0.55;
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
    // Smoothly blend between Mine/Use posture and Build-Mode posture
    const targetBuild = this.currentTool !== 'interact' ? 1 : 0;
    this.buildModeBlend += (targetBuild - this.buildModeBlend) * Math.min(1, dt * 10);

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
    // Right arm sits lower-right; raises slightly more forward in Build Mode
    let rPosX = THREE.MathUtils.lerp(0.38, 0.35, this.buildModeBlend);
    let rPosY = THREE.MathUtils.lerp(-0.33, -0.30, this.buildModeBlend) + equipDropY;
    let rPosZ = THREE.MathUtils.lerp(-0.52, -0.55, this.buildModeBlend);
    let rRotX = THREE.MathUtils.lerp(0.12, 0.06, this.buildModeBlend) + equipPitch;
    let rRotY = THREE.MathUtils.lerp(0.18, 0.12, this.buildModeBlend);
    let rRotZ = THREE.MathUtils.lerp(-0.08, -0.04, this.buildModeBlend);

    // Left arm rests lower-left in Mine mode and rises with the Wrist Holo-Pad in Build Mode!
    let lPosX = THREE.MathUtils.lerp(-0.42, -0.35, this.buildModeBlend);
    let lPosY = THREE.MathUtils.lerp(-0.42, -0.31, this.buildModeBlend) + equipDropY * 0.6;
    let lPosZ = THREE.MathUtils.lerp(-0.47, -0.53, this.buildModeBlend);
    let lRotX = THREE.MathUtils.lerp(0.24, 0.34, this.buildModeBlend);
    let lRotY = THREE.MathUtils.lerp(-0.22, -0.38, this.buildModeBlend);
    let lRotZ = THREE.MathUtils.lerp(0.15, 0.28, this.buildModeBlend);

    // Reset transient VFX
    (this.mineFlash.material as THREE.MeshBasicMaterial).opacity = 0;
    (this.batonFlash.material as THREE.MeshBasicMaterial).opacity = 0;
    (this.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
    (this.scannerRing.material as THREE.MeshBasicMaterial).opacity = 0;
    (this.buildBeam.material as THREE.MeshBasicMaterial).opacity = 0;

    // Action overlay animations
    if (this.actionType) {
      this.actionTimer += dt;
      const t = Math.min(1, this.actionTimer / this.actionDuration);

      if (this.actionType === 'mine') {
        // Snappy windup -> forward chisel/baton strike -> settle
        const strike = t < 0.3 ? -Math.sin((t / 0.3) * Math.PI * 0.5) * 0.35 : Math.sin(((t - 0.3) / 0.7) * Math.PI);
        rPosZ -= strike * 0.15;
        rPosY -= Math.max(0, strike) * 0.08;
        rRotX -= strike * 0.75;
        rRotZ += strike * 0.2;

        // Left arm braces slightly forward during swing
        lPosY += Math.max(0, strike) * 0.06;
        lPosZ -= Math.max(0, strike) * 0.05;

        // Spark flash right at strike apex
        if (t > 0.32 && t < 0.72) {
          const flash = Math.sin(((t - 0.32) / 0.4) * Math.PI);
          if (this.arcBatonTool.visible) {
            (this.batonFlash.material as THREE.MeshBasicMaterial).opacity = flash * 0.95;
            this.batonFlash.scale.setScalar(0.8 + flash * 1.3);
            this.batonFlash.rotation.z = timeSec * 18;
          } else {
            (this.mineFlash.material as THREE.MeshBasicMaterial).opacity = flash * 0.9;
            this.mineFlash.scale.setScalar(0.7 + flash * 1.1);
            this.mineFlash.rotation.z = timeSec * 14;
          }
        }
      } else if (this.actionType === 'fire') {
        // Snappy pneumatic rifle recoil kick + muzzle flash burst
        const kick = Math.sin(t * Math.PI);
        rPosZ += kick * 0.12;
        rPosY += kick * 0.02;
        rRotX += kick * 0.18;
        if (t < 0.38) {
          const f = 1 - t / 0.38;
          (this.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = f * 0.95;
          this.muzzleFlash.scale.setScalar(0.75 + f * 1.15);
          this.muzzleFlash.rotation.z = timeSec * 28;
        }
      } else if (this.actionType === 'scan') {
        // Raise Telemetry Scanner & emit expanding cyan radar pulse ring
        const raise = Math.sin(t * Math.PI);
        rPosY += raise * 0.08;
        rPosZ -= raise * 0.06;
        rRotX += raise * 0.16;
        (this.scannerRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t) * 0.9;
        this.scannerRing.scale.setScalar(0.6 + t * 2.8);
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
        } else {
          (this.mineFlash.material as THREE.MeshBasicMaterial).opacity = beamAlpha * 0.85;
          this.mineFlash.scale.setScalar(0.8 + t * 1.1);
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
        this.actionType = null;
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
    if (this.miningTool.visible) {
      this.chiselTipMat.emissiveIntensity = 0.55 + Math.sin(timeSec * 5) * 0.2;
    }
    if (this.arcBatonTool.visible) {
      this.batonCoreMat.emissiveIntensity = 1.05 + Math.sin(timeSec * 14) * 0.45;
    }
    if (this.scannerTool.visible) {
      this.scannerScreenMat.emissiveIntensity = 0.95 + Math.sin(timeSec * 4.2) * 0.25;
    }
  }
}
