import * as THREE from 'three';
import {
  findNearbyLadder,
  PLAYER_EYE_HEIGHT,
  resolvePlayerCollisions,
  WorldLadder,
} from '../shared/collision';
import {
  createJetpackRuntimeState,
  JETPACK_ITEM_ID,
  JetpackStepOutput,
  stepJetpack,
} from '../shared/jetpack';
import { Dir, ItemId, StructureType, WorldState } from '../shared/types';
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
  structureKey?: string;
  structureHit?: StructureHitInfo;
  hitX?: number;
  hitY?: number;
  hitZ?: number;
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
  private activeLadder: WorldLadder | null = null;
  private ladderCooldown = 0;
  private activeZiplineId: string | null = null;
  private ziplineT = 0;
  private ziplineDir: 1 | -1 = 1;
  private ziplineSpeed = 0;
  private ziplineReverseLock = 0;
  private prevJumpHeld = false;
  private jetpackState = createJetpackRuntimeState();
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
  public lastMoveSpeed = 0;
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
    this.activeLadder = null;
    this.ladderCooldown = 0;
    this.activeZiplineId = null;
    this.ziplineSpeed = 0;
    this.jetpackState = createJetpackRuntimeState();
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
    const playerInventory = player?.inventory ?? {};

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

    // Normal walking / jumping movement
    const moveSpeed = sprinting ? 13 : 7.5;
    const len = moveDir.length();
    if (len > 0) {
      const scale = Math.min(1, len);
      const desiredSpeed = moveSpeed * scale;
      const stepVec = moveDir.clone().divideScalar(len).multiplyScalar(desiredSpeed * dt);
      nextX += stepVec.x;
      nextZ += stepVec.z;
    }

    // Auto-engage nearby building ladder when walking into its rungs (or stepping onto top rung to descend)
    if (!modalOpen && this.ladderCooldown <= 0) {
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

    if (jumpHeld && this.onGround && !this.jetpackState.suppressGroundJumpUntilRelease) {
      this.velocityY = 7.2;
      this.onGround = false;
      this.jetpackState.mustReleaseJump = true;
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

    updateFov(jpResult.isThrusting ? 4.5 : 0);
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
