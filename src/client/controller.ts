import * as THREE from 'three';
import { resolvePlayerCollisions } from '../shared/collision';
import { Dir, StructureType, WorldState } from '../shared/types';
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

  public update(dt: number, modalOpen: boolean, worldState: WorldState, gp?: GamepadFrameState): void {
    const prevX = this.position.x;
    const prevY = this.position.y;
    const prevZ = this.position.z;

    let nextX = prevX;
    let nextZ = prevZ;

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

      const sprinting = this.keys.has('ShiftLeft') || Boolean(gp?.sprint);
      const moveSpeed = sprinting ? 13 : 7.5;
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const move = new THREE.Vector3();

      if (this.keys.has('KeyW')) move.add(forward);
      if (this.keys.has('KeyS')) move.sub(forward);
      if (this.keys.has('KeyD')) move.add(right);
      if (this.keys.has('KeyA')) move.sub(right);

      // Blend analog Xbox Left Stick movement seamlessly
      if (gp && (gp.moveX !== 0 || gp.moveY !== 0)) {
        move.addScaledVector(forward, gp.moveY);
        move.addScaledVector(right, gp.moveX);
      }

      const len = move.length();
      if (len > 0) {
        const scale = Math.min(1, len);
        const desiredSpeed = moveSpeed * scale;
        move.divideScalar(len).multiplyScalar(desiredSpeed * dt);
        nextX += move.x;
        nextZ += move.z;
      }

      if ((this.keys.has('Space') || gp?.jumpPressed) && this.onGround) {
        this.velocityY = 7.2;
        this.onGround = false;
      }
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
      wasOnGround
    );

    this.position.set(resolved.x, resolved.y, resolved.z);
    this.velocityY = resolved.velocityY;
    this.onGround = resolved.onGround;
    this.lastMoveSpeed = dt > 0.0001 ? Math.hypot(resolved.x - prevX, resolved.z - prevZ) / dt : 0;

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
