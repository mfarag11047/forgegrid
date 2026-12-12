import * as THREE from 'three';
import {
  findNearbyLadder,
  PLAYER_EYE_HEIGHT,
  resolvePlayerCollisions,
  WorldLadder,
} from '../shared/collision';
import {
  createStridersRuntimeState,
  stepKineticStriders,
  STRIDERS_ITEM_ID,
  StridersStepOutput,
} from '../shared/equipment';
import {
  createJetpackRuntimeState,
  JETPACK_ITEM_ID,
  JetpackStepOutput,
  stepJetpack,
} from '../shared/jetpack';
import { Dir, ItemId, StructureType, WorldState } from '../shared/types';
import { getWaterSurfaceAt, WaterBodyKind } from '../shared/worldGen';
import {
  getZiplineCableEndpoints,
  sampleZiplineCablePoint,
  ZIPLINE_BOOST_SPEED,
  ZIPLINE_MAX_LENGTH,
  ZIPLINE_PLAYER_HANG_OFFSET,
  ZIPLINE_RIDE_SPEED,
} from '../shared/zipline';
import { ChunkPropHitMeta } from './chunkStreamer';
import { GamepadFrameState } from './gamepad';
import { WorldRenderer } from './renderer';

export interface StructureHitInfo {
  key: string;
  gx: number;
  gz: number;
  level: number;
  type: StructureType;
  dir: Dir;
  hitY: number;
  normalX: number;
  normalY: number;
  normalZ: number;
}

export interface TargetTile {
  gx: number;
  gz: number;
  distance: number;
  floraId?: string;
  chunkProp?: ChunkPropHitMeta;
  ziplineId?: string;
  railSegId?: string;
  trainCarId?: string;
  structureKey?: string;
  structureHit?: StructureHitInfo;
  hitX?: number;
  hitY?: number;
  hitZ?: number;
}

export interface PlayerWaterState {
  /** True whenever player's feet are submerged at least 4cm below a water surface (and not dry on a deck/foundation). */
  inWater: boolean;
  /** True while actively swimming/buoyant in chest-deep or deeper water. */
  isSwimming: boolean;
  /** True whenever the camera eye is below the water surface plane. */
  isUnderwater: boolean;
  /** World Y of the active water surface (or null when dry). */
  surfaceY: number | null;
  /** Submersion depth of player feet below `surfaceY` in meters (0 when dry). */
  depth: number;
  /** Water body type for underwater tint, caustic coloration & audio. */
  kind: WaterBodyKind | null;
  /** Instantaneous splash impulse (`0..1`) on the exact frame the player splashes into or leaps out of water. */
  splashImpulse: number;
}

/**
 * First-person camera controller + ground-grid raycaster.
 * Supports PointerLock AND right-click drag / arrow keys fallback so previewing inside any browser pane is effortless.
 */
export class FirstPersonController {
  public position = new THREE.Vector3(0, 1.7, 6);
  public yaw = 0;
  public pitch = -0.18;

  private velocityY = 0;
  private onGround = true;
  private inSwimMode = false;
  private swimVelX = 0;
  private swimVelZ = 0;
  private swimBobTime = 0;
  private prevInWater = false;
  public waterState: PlayerWaterState = {
    inWater: false,
    isSwimming: false,
    isUnderwater: false,
    surfaceY: null,
    depth: 0,
    kind: null,
    splashImpulse: 0,
  };
  private activeLadder: WorldLadder | null = null;
  private ladderCooldown = 0;
  private activeZiplineId: string | null = null;
  private ziplineT = 0;
  private ziplineDir: 1 | -1 = 1;
  private ziplineSpeed = 0;
  private ziplineReverseLock = 0;
  private prevJumpHeld = false;
  private jetpackState = createJetpackRuntimeState();
  private stridersState = createStridersRuntimeState();
  private striderBoostFovTimer = 0;
  private baseFov = 75;
  public jetpackHudState: JetpackStepOutput = {
    velocityY: 0,
    isThrusting: false,
    didTapBurst: false,
    isRecharging: false,
    consumedFuelId: null,
    activeFuel: null,
    fuelCount: 0,
    status: 'unequipped',
    charge: 0,
  };
  public stridersHudState: StridersStepOutput = {
    equipped: false,
    charge: 0,
    cooldownRemaining: 0,
    status: 'unequipped',
    didBoostJump: false,
    jumpVelocity: 0,
  };
  public lastMoveSpeed = 0;
  private isWebbed = false;
  private keys = new Set<string>();
  private isPointerLocked = false;
  private isRightDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private raycaster = new THREE.Raycaster();
  private ndcCenter = new THREE.Vector2(0, 0);

  constructor(private canvas: HTMLCanvasElement, private camera: THREE.PerspectiveCamera) {
    this.camera.rotation.order = 'YXZ';
    this.baseFov = this.camera.fov || 75;

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) {
        this.isRightDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.isRightDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isPointerLocked) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.42, 1.42);
      } else if (this.isRightDragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.yaw -= dx * 0.005;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.005, -1.42, 1.42);
      }
    });
  }

  public requestLock(): void {
    if (!this.isPointerLocked && this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore PointerLock restrictions in embedded webviews; right-drag / arrows / gamepad still work
      }
    }
  }

  public unlock(): void {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  public get locked(): boolean {
    return this.isPointerLocked;
  }

  public get grounded(): boolean {
    return this.onGround;
  }

  public get verticalVelocity(): number {
    return this.velocityY;
  }

  public get climbingLadder(): boolean {
    return this.activeLadder !== null;
  }

  public get ridingZipline(): boolean {
    return this.activeZiplineId !== null;
  }

  public get ridingZiplineId(): string | null {
    return this.activeZiplineId;
  }

  public get currentZiplineSpeed(): number {
    return this.activeZiplineId ? this.ziplineSpeed : 0;
  }

  public get webbed(): boolean {
    return this.isWebbed;
  }

  public attachZipline(ziplineId: string, startT: number, dir: 1 | -1): void {
    this.activeLadder = null;
    this.activeZiplineId = ziplineId;
    this.ziplineT = THREE.MathUtils.clamp(startT, 0.015, 0.985);
    this.ziplineDir = dir;
    this.ziplineSpeed = ZIPLINE_RIDE_SPEED;
    this.ziplineReverseLock = 0.25;
    this.velocityY = 0;
    this.onGround = false;
  }

  public detachZipline(withJumpHop = false): void {
    if (!this.activeZiplineId) return;
    this.activeZiplineId = null;
    this.ziplineSpeed = 0;
    if (withJumpHop) {
      this.velocityY = 6.2;
      this.onGround = false;
      this.jetpackState.mustReleaseJump = true;
    } else {
      this.velocityY = Math.min(this.velocityY, 0);
    }
  }

  /** Teleports the Runner cleanly to a restored Save State pose, resetting velocity, ladders & ziplines. */
  public resetPose(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.position.set(x, y, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.velocityY = 0;
    this.onGround = false;
    this.inSwimMode = false;
    this.swimVelX = 0;
    this.swimVelZ = 0;
    this.prevInWater = false;
    this.waterState = {
      inWater: false,
      isSwimming: false,
      isUnderwater: false,
      surfaceY: null,
      depth: 0,
      kind: null,
      splashImpulse: 0,
    };
    this.activeLadder = null;
    this.ladderCooldown = 0;
    this.activeZiplineId = null;
    this.ziplineSpeed = 0;
    this.jetpackState = createJetpackRuntimeState();
    this.stridersState = createStridersRuntimeState();
    this.striderBoostFovTimer = 0;
    this.keys.clear();
  }

  public update(
    dt: number,
    modalOpen: boolean,
    worldState: WorldState,
    gp?: GamepadFrameState,
    playerId?: string,
    onConsumeJetpackFuel?: (itemId: ItemId) => void
  ): void {
    const prevX = this.position.x;
    const prevY = this.position.y;
    const prevZ = this.position.z;
    const prevFeetY = prevY - PLAYER_EYE_HEIGHT;

    if (this.ladderCooldown > 0) {
      this.ladderCooldown = Math.max(0, this.ladderCooldown - dt);
    }

    const player = playerId ? worldState.players[playerId] : Object.values(worldState.players)[0];
    const jetpackEquipped = player?.equipment?.back === JETPACK_ITEM_ID;
    const stridersEquipped = player?.equipment?.legs === STRIDERS_ITEM_ID;
    const playerInventory = player?.inventory ?? {};
    const isWebbed = (player?.webbedTimer ?? 0) > 0;
    this.isWebbed = isWebbed;
    if (isWebbed) {
      if (this.activeZiplineId) this.detachZipline(false);
      this.activeLadder = null;
    }

    if (this.striderBoostFovTimer > 0) {
      this.striderBoostFovTimer = Math.max(0, this.striderBoostFovTimer - dt);
    }

    let nextX = prevX;
    let nextZ = prevZ;
    let forwardInput = 0;
    let strafeInput = 0;
    let jumpHeld = false;
    let sprinting = false;
    const moveDir = new THREE.Vector3();

    if (!modalOpen) {
      // Arrow-key look fallback + Xbox Right Stick analog look
      const turnSpeed = 1.9;
      if (this.keys.has('ArrowLeft')) this.yaw += turnSpeed * dt;
      if (this.keys.has('ArrowRight')) this.yaw -= turnSpeed * dt;
      if (this.keys.has('ArrowUp')) this.pitch = Math.min(1.42, this.pitch + turnSpeed * 0.7 * dt);
      if (this.keys.has('ArrowDown')) this.pitch = Math.max(-1.42, this.pitch - turnSpeed * 0.7 * dt);

      if (gp && (gp.lookX !== 0 || gp.lookY !== 0)) {
        const gpYawSpeed = 2.6;
        const gpPitchSpeed = 1.95;
        this.yaw -= gp.lookX * gpYawSpeed * dt;
        this.pitch = THREE.MathUtils.clamp(this.pitch + gp.lookY * gpPitchSpeed * dt, -1.42, 1.42);
      }

      sprinting = this.keys.has('ShiftLeft') || Boolean(gp?.sprint);
      if (this.keys.has('KeyW')) forwardInput += 1;
      if (this.keys.has('KeyS')) forwardInput -= 1;
      if (this.keys.has('KeyD')) strafeInput += 1;
      if (this.keys.has('KeyA')) strafeInput -= 1;

      if (gp && (gp.moveX !== 0 || gp.moveY !== 0)) {
        forwardInput += gp.moveY;
        strafeInput += gp.moveX;
      }
      forwardInput = THREE.MathUtils.clamp(forwardInput, -1, 1);
      strafeInput = THREE.MathUtils.clamp(strafeInput, -1, 1);

      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      moveDir.addScaledVector(forward, forwardInput);
      moveDir.addScaledVector(right, strafeInput);

      jumpHeld = this.keys.has('Space') || Boolean(gp?.jumpHeld || gp?.jumpPressed);
    }

    // Sticky Dune-Weaver web snare: immobilizes feet, jumping, sprinting & jetpack while keeping aiming 100% free!
    if (isWebbed) {
      forwardInput = 0;
      strafeInput = 0;
      moveDir.set(0, 0, 0);
      jumpHeld = false;
      sprinting = false;
    }

    const jumpJustPressed = jumpHeld && !this.prevJumpHeld;
    this.prevJumpHeld = jumpHeld;

    const updateFov = (boostAmount: number) => {
      const targetFov = this.baseFov + boostAmount;
      const nextFov = this.camera.fov + (targetFov - this.camera.fov) * Math.min(1, dt * 10);
      if (Math.abs(nextFov - this.camera.fov) > 0.01) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    };

    if (this.ziplineReverseLock > 0) {
      this.ziplineReverseLock = Math.max(0, this.ziplineReverseLock - dt);
    }

    // Active Zipline riding mode (high-speed smooth cable glide with boost, reverse, jump-off & safe terminal landing!)
    if (this.activeZiplineId) {
      this.stridersHudState = stepKineticStriders(this.stridersState, {
        dt,
        equipped: stridersEquipped,
        triggerGroundJump: false,
        isWading: false,
      });
      const zl = (worldState.ziplines ?? []).find((z) => z.id === this.activeZiplineId);
      if (!zl) {
        this.detachZipline(false);
      } else if (jumpJustPressed) {
        this.detachZipline(true);
        this.camera.position.copy(this.position);
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch;
        updateFov(0);
        return;
      } else {
        this.jetpackHudState = stepJetpack(this.jetpackState, {
          dt,
          equipped: jetpackEquipped,
          onGround: false,
          climbingLadder: true,
          jumpHeld,
          jumpJustPressed,
          velocityY: 0,
          inventory: playerInventory,
        });
        const { length } = getZiplineCableEndpoints(zl);
        // Pressing S / Pull-Back flips travel direction cleanly along the cable!
        if (forwardInput < -0.45 && this.ziplineReverseLock <= 0) {
          this.ziplineDir = this.ziplineDir === 1 ? -1 : 1;
          this.ziplineReverseLock = 0.35;
        }
        const targetSpeed = sprinting ? ZIPLINE_BOOST_SPEED : ZIPLINE_RIDE_SPEED;
        this.ziplineSpeed += (targetSpeed - this.ziplineSpeed) * Math.min(1, dt * 10);
        this.ziplineT += (this.ziplineDir * this.ziplineSpeed * dt) / Math.max(0.5, length);

        if (this.ziplineT >= 0.992 || this.ziplineT <= 0.008) {
          const atEnd = this.ziplineT >= 0.992;
          const landX = atEnd ? zl.endX : zl.startX;
          const landY = (atEnd ? zl.endY : zl.startY) + PLAYER_EYE_HEIGHT + 0.04;
          const landZ = atEnd ? zl.endZ : zl.startZ;
          this.position.set(landX, landY, landZ);
          this.velocityY = 0;
          this.onGround = true;
          this.activeZiplineId = null;
          this.ziplineSpeed = 0;
          this.lastMoveSpeed = 0;
          this.camera.position.copy(this.position);
          this.camera.rotation.y = this.yaw;
          this.camera.rotation.x = this.pitch;
          updateFov(0);
          return;
        }

        const cablePt = sampleZiplineCablePoint(zl, this.ziplineT);
        this.position.set(cablePt.x, cablePt.y - ZIPLINE_PLAYER_HANG_OFFSET, cablePt.z);
        this.velocityY = 0;
        this.onGround = false;
        this.lastMoveSpeed = this.ziplineSpeed;
        this.camera.position.copy(this.position);
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch;
        updateFov(sprinting ? 7.0 : 4.5);
        return;
      }
    }

    // Active ladder climbing mode (suspend gravity, climb smoothly up/down, mantle top deck, or jump off!)
    if (this.activeLadder) {
      this.stridersHudState = stepKineticStriders(this.stridersState, {
        dt,
        equipped: stridersEquipped,
        triggerGroundJump: false,
        isWading: false,
      });
      const lad = this.activeLadder;
      if (!worldState.buildings[lad.buildingKey]) {
        this.activeLadder = null;
      } else if (jumpJustPressed) {
        this.activeLadder = null;
        this.ladderCooldown = 0.35;
        this.velocityY = 5.6;
        this.onGround = false;
        this.jetpackState.mustReleaseJump = true;
        this.position.set(prevX + lad.nx * 0.36, prevY + 0.08, prevZ + lad.nz * 0.36);
        this.camera.position.copy(this.position);
        this.camera.rotation.y = this.yaw;
        this.camera.rotation.x = this.pitch;
        updateFov(0);
        return;
      } else {
        this.jetpackHudState = stepJetpack(this.jetpackState, {
          dt,
          equipped: jetpackEquipped,
          onGround: false,
          climbingLadder: true,
          jumpHeld,
          jumpJustPressed,
          velocityY: 0,
          inventory: playerInventory,
        });
        updateFov(0);
        const climbInput = forwardInput > 0.05 && this.pitch < -0.58 ? -forwardInput : forwardInput;
        const climbSpeed = sprinting ? 7.2 : 5.0;
        let nextFeetY = prevFeetY + climbInput * climbSpeed * dt;

        // Subtle lateral movement along the rungs; strafing off the side dismounts cleanly
        const curLat = (prevX - lad.wx) * lad.tx + (prevZ - lad.wz) * lad.tz;
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        const latAlign = rightX * lad.tx + rightZ * lad.tz >= 0 ? 1 : -1;
        const nextLat = curLat + strafeInput * latAlign * 2.4 * dt;

        if (Math.abs(nextLat) > lad.halfWidth + 0.38) {
          this.activeLadder = null;
          this.ladderCooldown = 0.28;
        } else if (nextFeetY >= lad.topY - 0.08 && climbInput > 0.05) {
          // Mantle cleanly onto the top catwalk / balcony / rooftop deck!
          const landX = lad.wx - lad.nx * lad.topStepIn;
          const landZ = lad.wz - lad.nz * lad.topStepIn;
          this.position.set(landX, lad.topY + 0.04 + PLAYER_EYE_HEIGHT, landZ);
          this.velocityY = 0;
          this.onGround = true;
          this.activeLadder = null;
          this.ladderCooldown = 0.35;
          this.lastMoveSpeed = climbSpeed;
          this.camera.position.copy(this.position);
          this.camera.rotation.y = this.yaw;
          this.camera.rotation.x = this.pitch;
          return;
        } else if (nextFeetY <= lad.bottomY + 0.04 && climbInput < -0.05) {
          // Step cleanly off the bottom rung onto the ground or lower deck
          nextFeetY = Math.max(nextFeetY, lad.bottomY);
          const offX = lad.wx + lad.nx * 0.56 + lad.tx * THREE.MathUtils.clamp(nextLat, -lad.halfWidth, lad.halfWidth);
          const offZ = lad.wz + lad.nz * 0.56 + lad.tz * THREE.MathUtils.clamp(nextLat, -lad.halfWidth, lad.halfWidth);
          this.position.set(offX, nextFeetY + PLAYER_EYE_HEIGHT, offZ);
          this.velocityY = 0;
          this.onGround = true;
          this.activeLadder = null;
          this.ladderCooldown = 0.28;
          this.lastMoveSpeed = climbSpeed;
          this.camera.position.copy(this.position);
          this.camera.rotation.y = this.yaw;
          this.camera.rotation.x = this.pitch;
          return;
        } else {
          nextFeetY = THREE.MathUtils.clamp(nextFeetY, lad.bottomY, lad.topY);
          const clampedLat = THREE.MathUtils.clamp(nextLat, -lad.halfWidth - 0.1, lad.halfWidth + 0.1);
          const targetX = lad.wx + lad.nx * 0.48 + lad.tx * clampedLat;
          const targetZ = lad.wz + lad.nz * 0.48 + lad.tz * clampedLat;
          const blend = Math.min(1, dt * 14);
          const outX = prevX + (targetX - prevX) * blend;
          const outZ = prevZ + (targetZ - prevZ) * blend;
          this.position.set(outX, nextFeetY + PLAYER_EYE_HEIGHT, outZ);
          this.velocityY = 0;
          this.onGround = false;
          this.lastMoveSpeed = Math.abs(climbInput) * climbSpeed;
          this.camera.position.copy(this.position);
          this.camera.rotation.y = this.yaw;
          this.camera.rotation.x = this.pitch;
          return;
        }
      }
    }

    // Authoritative water surface check for wading drag, buoyancy, and 3D swimming physics
    const preWater = getWaterSurfaceAt(prevX, prevZ);
    const preSubmersion = preWater ? preWater.surfaceY - prevFeetY : -1;
    if (preWater && preSubmersion >= (this.inSwimMode ? 0.9 : 1.12)) {
      this.inSwimMode = true;
    } else {
      this.inSwimMode = false;
    }

    const diveHeld = !modalOpen && (this.keys.has('ControlLeft') || this.keys.has('ControlRight'));
    const len = moveDir.length();
    let splashImpulse = 0;

    if (this.inSwimMode && preWater) {
      this.stridersHudState = stepKineticStriders(this.stridersState, {
        dt,
        equipped: stridersEquipped,
        triggerGroundJump: false,
        isWading: true,
      });
      this.swimBobTime += dt;
      const swimSpeed = sprinting ? 8.4 : 5.6;
      const scale = len > 0 ? Math.min(1, len) : 0;
      const unitX = len > 0 ? moveDir.x / len : 0;
      const unitZ = len > 0 ? moveDir.z / len : 0;
      const desiredVx = unitX * swimSpeed * scale;
      const desiredVz = unitZ * swimSpeed * scale;
      const dragBlend = Math.min(1, dt * 6.5);
      this.swimVelX += (desiredVx - this.swimVelX) * dragBlend;
      this.swimVelZ += (desiredVz - this.swimVelZ) * dragBlend;
      nextX += this.swimVelX * dt;
      nextZ += this.swimVelZ * dt;

      const targetFloatEyeY = preWater.surfaceY + 0.34 + Math.sin(this.swimBobTime * 2.4) * 0.032;
      const nearSurface = prevY >= preWater.surfaceY + 0.08;

      if (jumpJustPressed && nearSurface) {
        // Crisp surface hop so the player can effortlessly climb onto shores, docks, rocks, or foundations
        this.velocityY = 6.6;
        this.inSwimMode = false;
        this.jetpackState.mustReleaseJump = true;
        splashImpulse = 0.65;
      } else {
        let targetVy: number;
        if (jumpHeld) {
          targetVy = prevY < preWater.surfaceY + 0.28 ? 5.4 : Math.max(0, (targetFloatEyeY - prevY) * 4.0);
        } else if (diveHeld) {
          targetVy = -4.6;
        } else if (Math.abs(forwardInput) > 0.15 && Math.abs(this.pitch) > 0.22) {
          // Natural look-directed 3D swimming: look down + W dives cleanly underwater; look up surfaces!
          targetVy = Math.sin(this.pitch) * swimSpeed * forwardInput * 0.92;
          if (targetVy > 0 && prevY >= targetFloatEyeY) {
            targetVy = Math.min(targetVy, (targetFloatEyeY - prevY) * 3.0);
          }
        } else {
          // Gentle natural buoyancy floating right at the waterline
          targetVy = THREE.MathUtils.clamp((targetFloatEyeY - prevY) * 2.8, -2.4, 3.4);
        }
        this.velocityY += (targetVy - this.velocityY) * Math.min(1, dt * 6.8);
      }

      // Allow jetpack boost when breaking out of the water surface
      const jpResult = stepJetpack(this.jetpackState, {
        dt,
        equipped: jetpackEquipped,
        onGround: false,
        climbingLadder: false,
        jumpHeld: jumpHeld && nearSurface,
        jumpJustPressed: jumpJustPressed && nearSurface,
        velocityY: this.velocityY,
        inventory: playerInventory,
      });
      this.jetpackHudState = jpResult;
      if (jpResult.consumedFuelId && onConsumeJetpackFuel) {
        onConsumeJetpackFuel(jpResult.consumedFuelId);
      }
      if (jpResult.isThrusting) {
        this.velocityY = jpResult.velocityY;
        this.inSwimMode = false;
      }

      const nextY = prevY + this.velocityY * dt;
      const resolved = resolvePlayerCollisions(
        worldState,
        prevX,
        prevY,
        prevZ,
        nextX,
        nextY,
        nextZ,
        this.velocityY,
        false,
        dt
      );
      this.position.set(resolved.x, resolved.y, resolved.z);
      this.velocityY = resolved.velocityY;
      this.onGround = resolved.onGround;
      this.lastMoveSpeed = dt > 0.0001 ? Math.hypot(resolved.x - prevX, resolved.z - prevZ) / dt : 0;

      const postWater = getWaterSurfaceAt(resolved.x, resolved.z);
      const postSubmersion = postWater ? Math.max(0, postWater.surfaceY - (resolved.y - PLAYER_EYE_HEIGHT)) : 0;
      const nowInWater = postSubmersion > 0.04;
      this.waterState = {
        inWater: nowInWater,
        isSwimming: nowInWater && postSubmersion >= 0.9,
        isUnderwater: Boolean(postWater && resolved.y < postWater.surfaceY + 0.02),
        surfaceY: postWater ? postWater.surfaceY : null,
        depth: postSubmersion,
        kind: postWater ? postWater.kind : null,
        splashImpulse,
      };
      this.prevInWater = nowInWater;

      const striderFovKick = this.striderBoostFovTimer > 0 ? (this.striderBoostFovTimer / 0.34) * 3.8 : 0;
    updateFov(this.waterState.isUnderwater ? -4.5 : jpResult.isThrusting ? 4.5 : striderFovKick);
      this.camera.position.copy(this.position);
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      return;
    }

    // Normal walking / wading / jumping movement
    const wadingDrag =
      preSubmersion > 0.04
        ? THREE.MathUtils.clamp(1 - preSubmersion * 0.34, 0.62, 0.94)
        : 1.0;
    const moveSpeed = (sprinting ? 13 : 7.5) * wadingDrag;
    this.swimVelX = 0;
    this.swimVelZ = 0;
    if (len > 0) {
      const scale = Math.min(1, len);
      const desiredSpeed = moveSpeed * scale;
      const stepVec = moveDir.clone().divideScalar(len).multiplyScalar(desiredSpeed * dt);
      nextX += stepVec.x;
      nextZ += stepVec.z;
    }

    // Auto-engage nearby building ladder when walking into its rungs (or stepping onto top rung to descend)
    if (!modalOpen && !isWebbed && this.ladderCooldown <= 0) {
      const hit = findNearbyLadder(worldState, nextX, prevFeetY, nextZ);
      if (hit) {
        const lad = hit.ladder;
        const unitMoveX = len > 0.01 ? moveDir.x / len : 0;
        const unitMoveZ = len > 0.01 ? moveDir.z / len : 0;
        const moveIntoWall = -(unitMoveX * lad.nx + unitMoveZ * lad.nz);
        const moveOutward = unitMoveX * lad.nx + unitMoveZ * lad.nz;
        const nearTop = prevFeetY >= lad.topY - 0.35;

        const shouldGrabFromWall =
          !nearTop &&
          hit.distOut >= -0.05 &&
          hit.distOut <= 0.72 &&
          (moveIntoWall > 0.18 || (!this.onGround && hit.distOut <= 0.62));
        const shouldGrabFromTop =
          nearTop &&
          hit.distOut >= -0.35 &&
          hit.distOut <= 0.65 &&
          (moveOutward > 0.25 || (forwardInput < -0.15 && hit.distOut > -0.15));

        if (shouldGrabFromWall || shouldGrabFromTop) {
          this.activeLadder = lad;
          this.velocityY = 0;
          this.onGround = false;
          const startFeetY = shouldGrabFromTop
            ? Math.min(prevFeetY, lad.topY - 0.2)
            : Math.max(prevFeetY, lad.bottomY + 0.08);
          this.position.set(
            lad.wx + lad.nx * 0.48 + lad.tx * THREE.MathUtils.clamp(hit.lateral, -lad.halfWidth, lad.halfWidth),
            startFeetY + PLAYER_EYE_HEIGHT,
            lad.wz + lad.nz * 0.48 + lad.tz * THREE.MathUtils.clamp(hit.lateral, -lad.halfWidth, lad.halfWidth)
          );
          this.camera.position.copy(this.position);
          this.camera.rotation.y = this.yaw;
          this.camera.rotation.x = this.pitch;
          return;
        }
      }
    }

    const triggerGroundJump =
      jumpHeld && this.onGround && !this.jetpackState.suppressGroundJumpUntilRelease;
    const stridersResult = stepKineticStriders(this.stridersState, {
      dt,
      equipped: stridersEquipped,
      triggerGroundJump,
      isWading: preSubmersion > 0.35,
    });
    this.stridersHudState = stridersResult;

    if (triggerGroundJump) {
      this.velocityY = stridersResult.jumpVelocity;
      this.onGround = false;
      this.jetpackState.mustReleaseJump = true;
      if (stridersResult.didBoostJump) {
        this.striderBoostFovTimer = 0.34;
      }
      if (preSubmersion > 0.08) {
        splashImpulse = Math.max(splashImpulse, stridersResult.didBoostJump ? 0.72 : 0.42);
      }
    }

    // Step Jetpack (Thruster Pack in `back` slot): ground-only recharge + airborne tap-burst / continuous thrust!
    const jpResult = stepJetpack(this.jetpackState, {
      dt,
      equipped: jetpackEquipped,
      onGround: this.onGround,
      climbingLadder: false,
      jumpHeld,
      jumpJustPressed,
      velocityY: this.velocityY,
      inventory: playerInventory,
    });
    this.jetpackHudState = jpResult;
    if (jpResult.consumedFuelId && onConsumeJetpackFuel) {
      onConsumeJetpackFuel(jpResult.consumedFuelId);
    }
    this.velocityY = jpResult.velocityY;

    // Extra nimble air-control horizontal boost while thrusters are firing
    if (jpResult.isThrusting && len > 0) {
      const airBoostScale = Math.min(1, len) * (moveSpeed * 0.22) * dt;
      const boostDir = moveDir.clone().divideScalar(len);
      nextX += boostDir.x * airBoostScale;
      nextZ += boostDir.z * airBoostScale;
    }

    // Gravity & physical collision resolution (passing wasOnGround for smooth downhill hill-snapping!)
    const wasOnGround = this.onGround;
    this.velocityY -= 18 * dt;
    const nextY = prevY + this.velocityY * dt;

    const resolved = resolvePlayerCollisions(
      worldState,
      prevX,
      prevY,
      prevZ,
      nextX,
      nextY,
      nextZ,
      this.velocityY,
      wasOnGround,
      dt
    );

    this.position.set(resolved.x, resolved.y, resolved.z);
    this.velocityY = resolved.velocityY;
    this.onGround = resolved.onGround;
    this.lastMoveSpeed = dt > 0.0001 ? Math.hypot(resolved.x - prevX, resolved.z - prevZ) / dt : 0;

    // Detect splashdown entry into water & cushion fall velocity!
    const postWater = getWaterSurfaceAt(resolved.x, resolved.z);
    const postSubmersion = postWater ? Math.max(0, postWater.surfaceY - (resolved.y - PLAYER_EYE_HEIGHT)) : 0;
    const nowInWater = postSubmersion > 0.04;
    if (!this.prevInWater && nowInWater) {
      const impactSpeed = Math.max(Math.abs(this.velocityY), this.lastMoveSpeed * 0.35);
      splashImpulse = Math.max(splashImpulse, THREE.MathUtils.clamp(impactSpeed / 10.5, 0.25, 1.0));
      if (this.velocityY < -2.4 && postSubmersion > 0.35) {
        this.velocityY *= 0.42;
      }
      if (postSubmersion >= 1.12) {
        this.inSwimMode = true;
        this.swimVelX = (resolved.x - prevX) / Math.max(dt, 1e-4) * 0.65;
        this.swimVelZ = (resolved.z - prevZ) / Math.max(dt, 1e-4) * 0.65;
      }
    }
    this.waterState = {
      inWater: nowInWater,
      isSwimming: this.inSwimMode && nowInWater,
      isUnderwater: Boolean(postWater && resolved.y < postWater.surfaceY + 0.02),
      surfaceY: postWater ? postWater.surfaceY : null,
      depth: postSubmersion,
      kind: postWater ? postWater.kind : null,
      splashImpulse,
    };
    this.prevInWater = nowInWater;

    const striderFovKick = this.striderBoostFovTimer > 0 ? (this.striderBoostFovTimer / 0.34) * 3.8 : 0;
    updateFov(isWebbed ? -3.2 : this.waterState.isUnderwater ? -4.5 : jpResult.isThrusting ? 4.5 : striderFovKick);
    this.camera.position.copy(this.position);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  public getTargetTile(
    worldRenderer: WorldRenderer,
    includeEntities: boolean | 'buildings' = true,
    maxReach = 26
  ): TargetTile | null {
    this.raycaster.setFromCamera(this.ndcCenter, this.camera);
    return worldRenderer.raycastTile(this.raycaster, includeEntities, maxReach);
  }

  public getZiplineEndpoint(
    worldRenderer: WorldRenderer,
    startFoot: THREE.Vector3,
    maxSpan = ZIPLINE_MAX_LENGTH
  ): { point: THREE.Vector3; distance: number; hitSurface: boolean } {
    this.raycaster.setFromCamera(this.ndcCenter, this.camera);
    return worldRenderer.raycastZiplineEndpoint(this.raycaster, startFoot, maxSpan);
  }

  public getAimedEnemy(
    worldRenderer: WorldRenderer,
    maxReach = 58
  ): { enemyId: string; distance: number; hitPoint: THREE.Vector3 } | null {
    this.raycaster.setFromCamera(this.ndcCenter, this.camera);
    return worldRenderer.raycastEnemy(this.raycaster, maxReach);
  }

  public getAimRay(): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    this.raycaster.setFromCamera(this.ndcCenter, this.camera);
    return {
      origin: this.raycaster.ray.origin.clone(),
      direction: this.raycaster.ray.direction.clone(),
    };
  }
}
