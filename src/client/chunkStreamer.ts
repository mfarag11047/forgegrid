import * as THREE from 'three';
import { getPoiDoorWorldPos, POI_DOOR_TRIGGER_RADIUS, POI_ROOF_Y } from '../shared/poiLayout';
import { TILE_SIZE } from '../shared/types';
import {
  CHUNK_SIZE,
  createSeededRandom,
  generateChunkContent,
  getTerrainHeight,
  OutpostDef,
} from '../shared/worldGen';
import {
  createHazardChevronTexture,
  createMarathonDeckTexture,
  createMarathonPanelTexture,
  MARATHON_PALETTE,
} from './marathonStyle';

const LOAD_RADIUS_CHUNKS = 4; // ~128-145m around player
const DETAIL_LOD_DIST = 88;   // grass, ferns, lily pads & fine props visible only inside active view <= 88m
const MACRO_LOD_DIST = 165;   // outpost megastructures & marsh lagoons visible inside view <= 165m
const UNLOAD_DIST = 178;      // chunks beyond 178m are disposed from GPU memory
const MAX_CHUNKS_PER_FRAME = 2; // frame-budgeted streaming to prevent frame hitches

interface AnimatedPoiDoor {
  worldX: number;
  worldZ: number;
  leftLeaf: THREE.Mesh;
  rightLeaf: THREE.Mesh;
  statusMat: THREE.MeshStandardMaterial;
  interiorLight: THREE.PointLight;
  holoMesh: THREE.Mesh;
  openAmount: number;
}

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  bounds: THREE.Box3;
  root: THREE.Group;
  macroGroup: THREE.Group;
  detailGroup: THREE.Group;
  doors: AnimatedPoiDoor[];
  disposables: Array<THREE.BufferGeometry | THREE.InstancedMesh>;
}

export interface StreamingStats {
  loadedChunks: number;
  visibleChunks: number;
  detailChunks: number;
}

/**
 * First-principles spatial world chunk streamer with active view-frustum loading,
 * frustum visibility culling, 2-tier distance LOD, shared geometry/material pools,
 * and automatic GPU disposal for distant chunks.
 */
export class WorldChunkStreamer {
  private chunks = new Map<string, LoadedChunk>();
  private frustum = new THREE.Frustum();
  private projScreenMatrix = new THREE.Matrix4();
  private scratchBox = new THREE.Box3();
  private dummy = new THREE.Object3D();

  // Shared geometry & material pools (allocated once, reused across every streamed chunk)
  private bladeGeo: THREE.BufferGeometry;
  private grassMat: THREE.MeshStandardMaterial;
  private fernGeo: THREE.BufferGeometry;
  private fernMat: THREE.MeshStandardMaterial;
  private boulderGeo: THREE.BufferGeometry;
  private rockMat: THREE.MeshStandardMaterial;
  private mossCapGeo: THREE.BufferGeometry;
  private mossCapMat: THREE.MeshStandardMaterial;
  private bankGeo: THREE.BufferGeometry;
  private bankMat: THREE.MeshStandardMaterial;
  private waterGeo: THREE.BufferGeometry;
  private waterMat: THREE.MeshStandardMaterial;
  private lilyPadGeo: THREE.BufferGeometry;
  private lilyMat: THREE.MeshStandardMaterial;
  private lotusGeo: THREE.BufferGeometry;
  private lotusMat: THREE.MeshStandardMaterial;

  // Shared Marathon outpost materials
  private carbonMat: THREE.MeshStandardMaterial;
  private slateInteriorMat: THREE.MeshStandardMaterial;
  private whiteMat: THREE.MeshStandardMaterial;
  private limeMat: THREE.MeshStandardMaterial;
  private crimsonMat: THREE.MeshStandardMaterial;
  private magentaMat: THREE.MeshStandardMaterial;
  private tealMat: THREE.MeshStandardMaterial;
  private glassMat: THREE.MeshStandardMaterial;
  private doorHazardMat: THREE.MeshStandardMaterial;
  private hazardMat: THREE.MeshStandardMaterial;

  public stats: StreamingStats = { loadedChunks: 0, visibleChunks: 0, detailChunks: 0 };

  constructor(private scene: THREE.Scene) {
    this.bladeGeo = new THREE.ConeGeometry(0.11, 0.95, 3);
    this.bladeGeo.translate(0, 0.45, 0);
    this.grassMat = new THREE.MeshStandardMaterial({ color: '#587036', roughness: 0.88 });

    this.fernGeo = new THREE.ConeGeometry(0.75, 0.45, 5);
    this.fernGeo.translate(0, 0.22, 0);
    this.fernMat = new THREE.MeshStandardMaterial({ color: '#39572b', roughness: 0.84 });

    this.boulderGeo = new THREE.DodecahedronGeometry(1, 0);
    this.rockMat = new THREE.MeshStandardMaterial({ color: '#465047', roughness: 0.92, metalness: 0.05 });

    this.mossCapGeo = new THREE.SphereGeometry(0.65, 6, 4);
    this.mossCapMat = new THREE.MeshStandardMaterial({ color: '#4a6334', roughness: 0.95 });

    this.bankGeo = new THREE.CircleGeometry(1, 18);
    this.bankGeo.rotateX(-Math.PI / 2);
    this.bankMat = new THREE.MeshStandardMaterial({ color: '#313325', roughness: 0.96 });

    this.waterGeo = new THREE.CircleGeometry(1, 18);
    this.waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.waterTint,
      roughness: 0.08,
      metalness: 0.62,
      transparent: true,
      opacity: 0.92,
    });

    this.lilyPadGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.025, 8, 1, false, 0, Math.PI * 1.82);
    this.lilyMat = new THREE.MeshStandardMaterial({ color: '#709938', roughness: 0.65 });

    this.lotusGeo = new THREE.ConeGeometry(0.14, 0.18, 5);
    this.lotusGeo.rotateX(Math.PI);
    this.lotusMat = new THREE.MeshStandardMaterial({
      color: '#d9468f',
      emissive: '#7a194a',
      emissiveIntensity: 0.25,
      roughness: 0.45,
    });

    this.carbonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.carbon, roughness: 0.55, metalness: 0.45 });
    this.slateInteriorMat = new THREE.MeshStandardMaterial({ color: '#27303b', roughness: 0.72, metalness: 0.25 });
    this.whiteMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.chalkWhite, roughness: 0.45, metalness: 0.15 });
    this.limeMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.acidLime, roughness: 0.4, metalness: 0.2 });
    this.crimsonMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.crimson, roughness: 0.45, metalness: 0.18 });
    this.magentaMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.magenta, roughness: 0.38, metalness: 0.2 });
    this.tealMat = new THREE.MeshStandardMaterial({ color: MARATHON_PALETTE.bioTeal, roughness: 0.35, metalness: 0.22 });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: '#173842',
      roughness: 0.12,
      metalness: 0.75,
      transparent: true,
      opacity: 0.36,
    });

    const doorTex = createHazardChevronTexture(MARATHON_PALETTE.carbon, '#2b333f');
    doorTex.repeat.set(2, 2);
    this.doorHazardMat = new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.48, metalness: 0.5 });

    const hazardTex = createHazardChevronTexture();
    hazardTex.repeat.set(4, 1);
    this.hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65 });
  }

  public getFrustum(camera: THREE.PerspectiveCamera): THREE.Frustum {
    camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
    return this.frustum;
  }

  public update(camera: THREE.PerspectiveCamera, oreNodes: Array<{ gx: number; gz: number }>, dt = 0.016): void {
    const frustum = this.getFrustum(camera);
    const px = camera.position.x;
    const pz = camera.position.z;
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);

    // 1. Identify candidate chunks in active view frustum (or immediate proximity) not yet loaded
    const toLoad: Array<{ cx: number; cz: number; dist: number; inView: boolean }> = [];

    for (let dz = -LOAD_RADIUS_CHUNKS; dz <= LOAD_RADIUS_CHUNKS; dz++) {
      for (let dx = -LOAD_RADIUS_CHUNKS; dx <= LOAD_RADIUS_CHUNKS; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        if (this.chunks.has(key)) continue;

        const centerX = (cx + 0.5) * CHUNK_SIZE;
        const centerZ = (cz + 0.5) * CHUNK_SIZE;
        const dist = Math.hypot(centerX - px, centerZ - pz);
        if (dist > MACRO_LOD_DIST) continue;

        this.scratchBox.set(
          new THREE.Vector3(cx * CHUNK_SIZE - 4, -2, cz * CHUNK_SIZE - 4),
          new THREE.Vector3((cx + 1) * CHUNK_SIZE + 4, 28, (cz + 1) * CHUNK_SIZE + 4)
        );
        const inView = frustum.intersectsBox(this.scratchBox);

        // Only stream in chunks actively viewed by the player (plus immediate ring <= 44m around player)
        if (inView || dist <= 44) {
          toLoad.push({ cx, cz, dist, inView });
        }
      }
    }

    // Load closest actively-viewed chunks first, capped per frame for zero stutter
    if (toLoad.length > 0) {
      toLoad.sort((a, b) => (a.inView !== b.inView ? (a.inView ? -1 : 1) : a.dist - b.dist));
      const budget = Math.min(MAX_CHUNKS_PER_FRAME, toLoad.length);
      for (let i = 0; i < budget; i++) {
        this.loadChunk(toLoad[i].cx, toLoad[i].cz, oreNodes);
      }
    }

    // 2. Frustum cull, apply 2-tier distance LOD, and unload distant chunks
    let visibleChunks = 0;
    let detailChunks = 0;

    for (const [key, chunk] of this.chunks) {
      const dist = Math.hypot(chunk.centerX - px, chunk.centerZ - pz);
      if (dist > UNLOAD_DIST) {
        this.unloadChunk(key, chunk);
        continue;
      }

      const inView = frustum.intersectsBox(chunk.bounds);
      chunk.root.visible = inView;
      if (inView) {
        visibleChunks++;
        chunk.macroGroup.visible = dist <= MACRO_LOD_DIST;
        const showDetail = dist <= DETAIL_LOD_DIST;
        chunk.detailGroup.visible = showDetail;
        if (showDetail) detailChunks++;
      }

      // Animate proximity sliding doors & interior holo-tables for nearby POIs
      for (const door of chunk.doors) {
        const doorDist = Math.hypot(door.worldX - px, door.worldZ - pz);
        const targetOpen = doorDist < POI_DOOR_TRIGGER_RADIUS ? 1 : 0;
        const speed = targetOpen > door.openAmount ? 7.5 : 4.5;
        door.openAmount += (targetOpen - door.openAmount) * Math.min(1, dt * speed);
        if (Math.abs(door.openAmount - targetOpen) < 0.005) door.openAmount = targetOpen;

        // Slide left & right pneumatic door leaves smoothly apart into wall pockets
        const slideOffset = door.openAmount * 1.38;
        door.leftLeaf.position.x = -0.74 - slideOffset;
        door.rightLeaf.position.x = 0.74 + slideOffset;

        // Flip overhead bulkhead status LED: Acid-Lime when open/approaching, Bio-Teal standby
        const isOpen = door.openAmount > 0.25;
        door.statusMat.color.set(isOpen ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.bioTeal);
        door.statusMat.emissive.set(isOpen ? MARATHON_PALETTE.acidLime : MARATHON_PALETTE.bioTeal);

        // Only activate dynamic interior PointLight when player is close (saves GPU lighting cost!)
        door.interiorLight.visible = inView && doorDist < 34;

        // Subtle rotation on interior tactical holo-table display
        if (inView && doorDist < 45) {
          door.holoMesh.rotation.y += dt * 0.9;
        }
      }
    }

    this.stats.loadedChunks = this.chunks.size;
    this.stats.visibleChunks = visibleChunks;
    this.stats.detailChunks = detailChunks;
  }

  private loadChunk(cx: number, cz: number, oreNodes: Array<{ gx: number; gz: number }>): void {
    const key = `${cx},${cz}`;
    const content = generateChunkContent(cx, cz, oreNodes);

    const root = new THREE.Group();
    const macroGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    root.add(macroGroup);
    root.add(detailGroup);
    const disposables: Array<THREE.BufferGeometry | THREE.InstancedMesh> = [];

    // --- Detail LOD: Batched Instanced Grass Blades (1 draw call for the whole chunk!) ---
    if (content.grass.length > 0) {
      const grassInst = new THREE.InstancedMesh(this.bladeGeo, this.grassMat, content.grass.length);
      for (let i = 0; i < content.grass.length; i++) {
        const g = content.grass[i];
        this.dummy.position.set(g.x, g.y, g.z);
        this.dummy.rotation.set(g.leanX, g.rotY, g.leanZ);
        this.dummy.scale.set(g.sx, g.sy, g.sx);
        this.dummy.updateMatrix();
        grassInst.setMatrixAt(i, this.dummy.matrix);
      }
      grassInst.instanceMatrix.needsUpdate = true;
      grassInst.frustumCulled = false;
      detailGroup.add(grassInst);
      disposables.push(grassInst);
    }

    // --- Detail LOD: Batched Instanced Ferns (1 draw call!) ---
    if (content.ferns.length > 0) {
      const fernInst = new THREE.InstancedMesh(this.fernGeo, this.fernMat, content.ferns.length);
      for (let i = 0; i < content.ferns.length; i++) {
        const f = content.ferns[i];
        this.dummy.position.set(f.x, f.y, f.z);
        this.dummy.rotation.set(0, f.rotY, 0);
        this.dummy.scale.set(f.scale, f.scale * 0.85, f.scale);
        this.dummy.updateMatrix();
        fernInst.setMatrixAt(i, this.dummy.matrix);
      }
      fernInst.instanceMatrix.needsUpdate = true;
      fernInst.frustumCulled = false;
      detailGroup.add(fernInst);
      disposables.push(fernInst);
    }

    // --- Macro/Detail: Batched Boulders & Moss Caps ---
    if (content.boulders.length > 0) {
      const rockInst = new THREE.InstancedMesh(this.boulderGeo, this.rockMat, content.boulders.length);
      const mossyList = content.boulders.filter((b) => b.mossy);
      for (let i = 0; i < content.boulders.length; i++) {
        const b = content.boulders[i];
        this.dummy.position.set(b.x, b.y, b.z);
        this.dummy.rotation.set(0.15, b.rotY, 0.12);
        this.dummy.scale.set(b.sx, b.sy, b.sz);
        this.dummy.updateMatrix();
        rockInst.setMatrixAt(i, this.dummy.matrix);
      }
      rockInst.instanceMatrix.needsUpdate = true;
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      rockInst.frustumCulled = false;
      macroGroup.add(rockInst);
      disposables.push(rockInst);

      if (mossyList.length > 0) {
        const mossInst = new THREE.InstancedMesh(this.mossCapGeo, this.mossCapMat, mossyList.length);
        for (let i = 0; i < mossyList.length; i++) {
          const b = mossyList[i];
          this.dummy.position.set(b.x, b.y + b.sy * 0.55, b.z);
          this.dummy.rotation.set(0, b.rotY, 0);
          this.dummy.scale.set(b.sx * 0.9, b.sy * 0.45, b.sz * 0.9);
          this.dummy.updateMatrix();
          mossInst.setMatrixAt(i, this.dummy.matrix);
        }
        mossInst.instanceMatrix.needsUpdate = true;
        mossInst.frustumCulled = false;
        detailGroup.add(mossInst);
        disposables.push(mossInst);
      }
    }

    // --- Marsh Pools (Macro water + Detail lily pads & lotus blooms) ---
    if (content.marshPools.length > 0) {
      const rand = createSeededRandom(((cx * 919) ^ (cz * 313)) + 51);
      const padMatrices: THREE.Matrix4[] = [];
      const lotusMatrices: THREE.Matrix4[] = [];

      for (const p of content.marshPools) {
        const y = getTerrainHeight(p.x, p.z);
        const bank = new THREE.Mesh(this.bankGeo, this.bankMat);
        bank.rotation.y = -p.rot;
        bank.scale.set(p.rx + 0.9, 1, p.rz + 0.9);
        bank.position.set(p.x, y + 0.012, p.z);
        bank.receiveShadow = true;
        macroGroup.add(bank);

        const water = new THREE.Mesh(this.waterGeo, this.waterMat);
        water.rotation.y = -p.rot;
        water.scale.set(p.rx, 1, p.rz);
        water.position.set(p.x, y + 0.024, p.z);
        water.receiveShadow = true;
        macroGroup.add(water);

        const padCount = Math.round(p.rx * p.rz * 0.72);
        for (let i = 0; i < padCount; i++) {
          const a = rand() * Math.PI * 2;
          const r = Math.sqrt(rand()) * 0.84;
          const lx = Math.cos(a) * r * p.rx;
          const lz = Math.sin(a) * r * p.rz;
          const c = Math.cos(p.rot);
          const s = Math.sin(p.rot);
          const wx = p.x + lx * c - lz * s;
          const wz = p.z + lx * s + lz * c;

          // Keep lily pads clear of elevated liquid fissure mounds inside marsh pools
          if (oreNodes.some((n) => Math.hypot(wx - n.gx * TILE_SIZE, wz - n.gz * TILE_SIZE) < 1.95)) {
            continue;
          }

          const sc = 0.65 + rand() * 1.2;
          this.dummy.position.set(wx, y + 0.038, wz);
          this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          this.dummy.scale.set(sc, 1, sc);
          this.dummy.updateMatrix();
          padMatrices.push(this.dummy.matrix.clone());

          if (rand() < 0.14) {
            this.dummy.position.set(wx, y + 0.11, wz);
            this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();
            lotusMatrices.push(this.dummy.matrix.clone());
          }
        }
      }

      if (padMatrices.length > 0) {
        const padInst = new THREE.InstancedMesh(this.lilyPadGeo, this.lilyMat, padMatrices.length);
        for (let i = 0; i < padMatrices.length; i++) padInst.setMatrixAt(i, padMatrices[i]);
        padInst.instanceMatrix.needsUpdate = true;
        padInst.frustumCulled = false;
        detailGroup.add(padInst);
        disposables.push(padInst);
      }
      if (lotusMatrices.length > 0) {
        const lotusInst = new THREE.InstancedMesh(this.lotusGeo, this.lotusMat, lotusMatrices.length);
        for (let i = 0; i < lotusMatrices.length; i++) lotusInst.setMatrixAt(i, lotusMatrices[i]);
        lotusInst.instanceMatrix.needsUpdate = true;
        lotusInst.frustumCulled = false;
        detailGroup.add(lotusInst);
        disposables.push(lotusInst);
      }
    }

    // --- Enterable Marathon POI Buildings (interiors, proximity sliding doors, stairs, catwalks & railings) ---
    const doors: AnimatedPoiDoor[] = [];
    for (const op of content.outposts) {
      const { macro, detail, door } = this.buildMarathonOutpost(op);
      macroGroup.add(macro);
      detailGroup.add(detail);
      doors.push(door);
    }

    const minX = cx * CHUNK_SIZE - 4;
    const maxX = (cx + 1) * CHUNK_SIZE + 4;
    const minZ = cz * CHUNK_SIZE - 4;
    const maxZ = (cz + 1) * CHUNK_SIZE + 4;
    const bounds = new THREE.Box3(new THREE.Vector3(minX, -2, minZ), new THREE.Vector3(maxX, 30, maxZ));

    this.scene.add(root);
    this.chunks.set(key, {
      key,
      cx,
      cz,
      centerX: (cx + 0.5) * CHUNK_SIZE,
      centerZ: (cz + 0.5) * CHUNK_SIZE,
      bounds,
      root,
      macroGroup,
      detailGroup,
      doors,
      disposables,
    });
  }

  private unloadChunk(key: string, chunk: LoadedChunk): void {
    this.scene.remove(chunk.root);
    for (const d of chunk.disposables) {
      if (d instanceof THREE.InstancedMesh) {
        d.dispose();
      } else {
        d.dispose();
      }
    }
    this.chunks.delete(key);
  }

  /**
   * Builds a fully enterable, two-story Marathon POI building matching the exact physical
   * layout in src/shared/poiLayout.ts: concrete dock, hazard ramp, ground-floor lit interior,
   * automatic proximity sliding doors, panoramic tinted glass windows, server racks & holo-table,
   * 16-step exterior staircase, cantilevered catwalk, safety railings, and rooftop machinery.
   */
  private buildMarathonOutpost(op: OutpostDef): { macro: THREE.Group; detail: THREE.Group; door: AnimatedPoiDoor } {
    const macro = new THREE.Group();
    const detail = new THREE.Group();
    const y = getTerrainHeight(op.x, op.z);

    macro.position.set(op.x, y, op.z);
    macro.rotation.y = op.rotY;
    detail.position.set(op.x, y, op.z);
    detail.rotation.y = op.rotY;

    const accentHex =
      op.accent === 'crimson'
        ? MARATHON_PALETTE.crimson
        : op.accent === 'bioTeal'
          ? MARATHON_PALETTE.bioTeal
          : MARATHON_PALETTE.acidLime;
    const accentMat =
      op.accent === 'crimson'
        ? this.crimsonMat
        : op.accent === 'bioTeal'
          ? this.tealMat
          : this.limeMat;
    const stairRailMat = op.accent === 'crimson' ? this.crimsonMat : this.limeMat;

    // 1. Concrete Foundation Deck (20m x 16m) + Carbon Curb + Hazard Approach Ramp
    const deckTex = createMarathonDeckTexture();
    deckTex.repeat.set(10, 8);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(20, 0.08, 16),
      new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.84 })
    );
    pad.position.y = 0.02;
    pad.receiveShadow = true;
    macro.add(pad);

    const curb = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.06, 16.5), this.carbonMat);
    curb.position.y = 0.01;
    macro.add(curb);

    // Iconic Marathon Crimson/Acid-Lime hazard chevron ramp along front dock edge
    const hazard = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.3), this.hazardMat);
    hazard.rotation.x = -Math.PI / 2;
    hazard.position.set(0, 0.065, 7.2);
    detail.add(hazard);

    // Interior painted floor slab + guiding Acid-Lime entry walkway stripe
    const intFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(11.7, 7.7),
      new THREE.MeshStandardMaterial({ color: '#1e252e', roughness: 0.68, metalness: 0.2 })
    );
    intFloor.rotation.x = -Math.PI / 2;
    intFloor.position.set(0, 0.068, -2.0);
    intFloor.receiveShadow = true;
    detail.add(intFloor);

    const entryStripe = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), accentMat);
    entryStripe.rotation.x = -Math.PI / 2;
    entryStripe.position.set(0, 0.072, 0.2);
    detail.add(entryStripe);

    // 2. Ground Floor Architectural Shell (x: -6..+6, z: -6..+2, height: 3.84m)
    const hullBg = op.style === 'relay' || op.style === 'overlook' ? accentHex : MARATHON_PALETTE.carbon;
    const hullFg = op.style === 'relay' || op.style === 'overlook' ? MARATHON_PALETTE.chalkWhite : accentHex;
    const wallTex = createMarathonPanelTexture({
      bg: hullBg,
      fg: hullFg,
      accent: MARATHON_PALETTE.carbon,
      code: op.code,
      subcode: op.subcode,
      stripes: true,
      dotGrid: true,
    });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.48, metalness: 0.22 });

    // Back solid wall (z = -6)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12.3, POI_ROOF_Y, 0.42), wallMat);
    backWall.position.set(0, POI_ROOF_Y / 2, -6.0);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    macro.add(backWall);

    // Left & Right walls with panoramic tinted glass observation bands (x = ±6)
    for (const sx of [-6.0, 6.0]) {
      // Lower solid bulkhead (y: 0..1.25)
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 8.2), wallMat);
      lower.position.set(sx, 0.625, -2.0);
      lower.castShadow = true;
      lower.receiveShadow = true;
      macro.add(lower);

      // Upper header fascia (y: 2.95..3.84)
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.9, 8.2), accentMat);
      upper.position.set(sx, 3.39, -2.0);
      upper.castShadow = true;
      macro.add(upper);

      // Corner & mid structural window mullions
      for (const mz of [-5.8, -3.2, -0.8, 1.8]) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.75, 0.24), this.carbonMat);
        mullion.position.set(sx, 2.1, mz);
        macro.add(mullion);
      }

      // Panoramic tinted glass pane (y: 1.25..2.95)
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 7.6), this.glassMat);
      glass.position.set(sx, 2.1, -2.0);
      detail.add(glass);
    }

    // Front wall split cleanly around the 3.0m center sliding-door opening (z = +2)
    for (const fx of [-3.85, 3.85]) {
      const fWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, POI_ROOF_Y, 0.44), wallMat);
      fWall.position.set(fx, POI_ROOF_Y / 2, 2.0);
      fWall.castShadow = true;
      fWall.receiveShadow = true;
      macro.add(fWall);
    }
    // Overhead doorway lintel (y = 3.0..3.84)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.84, 0.48), this.carbonMat);
    lintel.position.set(0, 3.42, 2.0);
    macro.add(lintel);

    // Doorway heavy bulkhead frame posts
    for (const dx of [-1.56, 1.56]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.05, 0.56), accentMat);
      jamb.position.set(dx, 1.52, 2.0);
      macro.add(jamb);
    }

    // Overhead glowing door status bar (flips Bio-Teal -> Acid-Lime when player triggers open!)
    const statusMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 1.1,
    });
    const doorStatusBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.54), statusMat);
    doorStatusBar.position.set(0, 3.12, 2.0);
    macro.add(doorStatusBar);

    // Animated Split Pneumatic Sliding Door Leaves (left & right slide smoothly apart!)
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.94, 0.16), this.doorHazardMat);
    leftLeaf.position.set(-0.74, 1.5, 2.0);
    leftLeaf.castShadow = true;
    macro.add(leftLeaf);

    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.94, 0.16), this.doorHazardMat);
    rightLeaf.position.set(0.74, 1.5, 2.0);
    rightLeaf.castShadow = true;
    macro.add(rightLeaf);

    // Vertical glowing door seam strips
    const seamMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.7,
    });
    const lSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.7, 0.2), seamMat);
    lSeam.position.set(0.7, 0, 0);
    leftLeaf.add(lSeam);
    const rSeam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.7, 0.2), seamMat);
    rSeam.position.set(-0.7, 0, 0);
    rightLeaf.add(rSeam);

    // 3. Second-Floor Rooftop Deck & Cantilevered Front Catwalk (y = 3.68..3.96)
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.28, 10.4), this.carbonMat);
    roofSlab.position.set(0, POI_ROOF_Y - 0.02, -1.1);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    macro.add(roofSlab);

    // Bright Acid-Lime / Accent cantilevered catwalk edge fascia (Image 2 signature!)
    const catwalkTrim = new THREE.Mesh(new THREE.BoxGeometry(12.7, 0.22, 0.22), accentMat);
    catwalkTrim.position.set(0, POI_ROOF_Y - 0.02, 4.1);
    macro.add(catwalkTrim);

    // Cantilever diagonal support struts under the front balcony
    for (const sx of [-4.8, 0, 4.8]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.3), this.carbonMat);
      strut.position.set(sx, 3.25, 3.0);
      strut.rotation.x = 0.42;
      macro.add(strut);
    }

    // 4. Walkable 16-Step Exterior Steel Staircase + Handrails (exact match to poiLayout.ts!)
    const stepCount = 16;
    const totalRise = POI_ROOF_Y + 0.12;
    const stepRise = totalRise / stepCount;
    const startZ = 4.4;
    const endZ = -1.6;
    const stepDepth = (startZ - endZ) / stepCount;

    for (let i = 0; i < stepCount; i++) {
      const sz = startZ - (i + 0.5) * stepDepth;
      const topY = (i + 1) * stepRise;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, stepDepth * 1.05), this.slateInteriorMat);
      tread.position.set(7.4, topY - 0.06, sz);
      tread.castShadow = true;
      tread.receiveShadow = true;
      macro.add(tread);
    }

    // Angled Crimson / Acid-Lime steel stair stringers & elevated handrails
    const stairLen = Math.hypot(startZ - endZ, totalRise);
    const stairAngle = Math.atan2(totalRise, startZ - endZ);
    const midZ = (startZ + endZ) / 2;
    const midY = totalRise / 2;

    for (const sx of [6.3, 8.5]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, stairLen), stairRailMat);
      stringer.position.set(sx, midY - 0.1, midZ);
      stringer.rotation.x = stairAngle;
      macro.add(stringer);

      // Handrail bar parallel to staircase (+1.0m above treads)
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen), stairRailMat);
      handrail.position.set(sx, midY + 0.92, midZ);
      handrail.rotation.x = stairAngle;
      detail.add(handrail);

      // Vertical stair railing posts
      for (let p = 0; p <= 4; p++) {
        const f = p / 4;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.02, 0.07), this.carbonMat);
        post.position.set(sx, f * totalRise + 0.48, startZ - f * (startZ - endZ));
        detail.add(post);
      }
    }

    // Upper stair landing bridge connecting cleanly to rooftop deck (z = -4.2..-1.6)
    const landing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 2.7), this.carbonMat);
    landing.position.set(7.4, POI_ROOF_Y - 0.02, -2.9);
    landing.castShadow = true;
    landing.receiveShadow = true;
    macro.add(landing);

    const landingTrim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.74), stairRailMat);
    landingTrim.position.set(8.55, POI_ROOF_Y - 0.02, -2.9);
    macro.add(landingTrim);

    // 5. Elevated Catwalk & Rooftop Safety Railings (detailGroup, exact match to poiLayout.ts!)
    const railBaseY = POI_ROOF_Y + 0.12;
    const addRailingSegment = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const rot = Math.atan2(x2 - x1, z2 - z1);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, len), stairRailMat);
      topBar.position.set(mx, railBaseY + 1.0, mz);
      topBar.rotation.y = rot;
      detail.add(topBar);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, len), this.carbonMat);
      midBar.position.set(mx, railBaseY + 0.52, mz);
      midBar.rotation.y = rot;
      detail.add(midBar);

      const postCount = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < postCount; i++) {
        const t = i / (postCount - 1);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.04, 0.075), this.carbonMat);
        post.position.set(x1 + (x2 - x1) * t, railBaseY + 0.52, z1 + (z2 - z1) * t);
        detail.add(post);
      }
    };

    addRailingSegment(-6.15, 4.02, 6.15, 4.02);   // Front cantilevered catwalk
    addRailingSegment(-6.15, 4.02, -6.15, -6.15); // Left roof edge
    addRailingSegment(-6.15, -6.15, 6.15, -6.15); // Back roof edge
    addRailingSegment(6.15, 4.02, 6.15, -1.55);   // Right front edge (stops cleanly at stair opening!)
    addRailingSegment(6.15, -4.2, 6.15, -6.15);   // Right rear edge
    addRailingSegment(8.5, -1.55, 8.5, -4.2);     // Outer stair landing rail
    addRailingSegment(6.15, -4.2, 8.5, -4.2);     // Back stair landing rail

    // 6. Lit Interior Furnishings (Server Racks, Glowing Screens, Holo-Table & Ceiling Pipes!)
    // Ceiling recessed LED light panels
    const ledMat = new THREE.MeshBasicMaterial({ color: '#e2f7ff' });
    for (const lx of [-3.2, 3.2]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.35), ledMat);
      strip.position.set(lx, POI_ROOF_Y - 0.18, -2.0);
      detail.add(strip);
    }

    const interiorLight = new THREE.PointLight('#d6f5ff', 3.4, 15, 1.4);
    interiorLight.position.set(0, 3.2, -2.0);
    interiorLight.visible = false;
    detail.add(interiorLight);

    // Twin Marathon Server Racks + Glowing Telemetry Screens along back wall (z = -5.1)
    const screenMat = new THREE.MeshStandardMaterial({
      color: MARATHON_PALETTE.bioTeal,
      emissive: MARATHON_PALETTE.bioTeal,
      emissiveIntensity: 0.95,
    });
    for (const sx of [-3.6, 3.6]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.2, 1.0), this.carbonMat);
      rack.position.set(sx, 1.1, -5.1);
      rack.castShadow = true;
      detail.add(rack);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.16, 1.04), accentMat);
      trim.position.set(sx, 2.15, -5.1);
      detail.add(trim);

      const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.08), screenMat);
      monitor.position.set(sx, 1.45, -4.56);
      detail.add(monitor);
    }

    // Central Tactical Sector Holo-Table inside room (0, -2.5)
    const tableBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.96, 1.25), this.slateInteriorMat);
    tableBase.position.set(0, 0.48, -2.5);
    tableBase.castShadow = true;
    detail.add(tableBase);

    const tableRim = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.08, 1.3), accentMat);
    tableRim.position.set(0, 0.98, -2.5);
    detail.add(tableRim);

    const holoMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 1),
      new THREE.MeshBasicMaterial({ color: MARATHON_PALETTE.bioTeal, wireframe: true, transparent: true, opacity: 0.85 })
    );
    holoMesh.position.set(0, 1.58, -2.5);
    detail.add(holoMesh);

    // Exposed overhead colored conduit pipes running along interior ceiling
    const ceilingPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 11.4, 8), this.limeMat);
    ceilingPipe.rotation.z = Math.PI / 2;
    ceilingPipe.position.set(0, 3.35, -4.2);
    detail.add(ceilingPipe);

    // 7. Rooftop Mechanical Silhouette (Two-Tone Pressurized Tank, HVAC Vents, Spires & Beacon)
    const tankA = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.1, 12), this.limeMat);
    tankA.rotation.z = Math.PI / 2;
    tankA.position.set(-4.0, railBaseY + 1.05, -3.6);
    tankA.castShadow = true;
    macro.add(tankA);

    const tankB = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.1, 12), this.magentaMat);
    tankB.rotation.z = Math.PI / 2;
    tankB.position.set(-1.9, railBaseY + 1.05, -3.6);
    tankB.castShadow = true;
    macro.add(tankB);

    // Tall twin telemetry antenna spires on rear roof corners
    for (const sx of [-4.8, 4.8]) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 7.5, 6), this.carbonMat);
      spire.position.set(sx, railBaseY + 3.75, -5.2);
      macro.add(spire);
    }

    // Glowing rooftop sector beacon bar (visible across hills!)
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.3, 0.3),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 1.0 })
    );
    beacon.position.set(2.4, railBaseY + 0.45, -5.5);
    macro.add(beacon);

    // Exterior side conduit pipe wrapping down the left facade
    const extPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.0, 8), accentMat);
    extPipe.position.set(-6.35, 2.0, -4.4);
    detail.add(extPipe);

    // 8. Exterior Stacked White C35 Cargo Crates + Hydro Bio-Teal Pontoons
    const crateTex = createMarathonPanelTexture({
      bg: MARATHON_PALETTE.chalkWhite,
      fg: MARATHON_PALETTE.carbon,
      accent: accentHex,
      code: 'C35',
      subcode: op.code,
    });
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.5 });
    for (const [cx, cy, cz, ry] of [
      [-7.8, 0.7, 4.8, 0.18],
      [-7.8, 0.7, 2.8, -0.2],
      [-7.8, 1.9, 2.8, -0.2],
    ]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), crateMat);
      crate.position.set(cx, cy, cz);
      crate.rotation.y = ry;
      crate.castShadow = true;
      detail.add(crate);
    }

    if (op.style === 'hydro') {
      for (const px of [-5.2, 5.2]) {
        const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 4.0, 6, 10), this.tealMat);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(px, 0.55, 8.2);
        macro.add(tube);
      }
    }

    const doorTrigger = getPoiDoorWorldPos(op);
    return {
      macro,
      detail,
      door: {
        worldX: doorTrigger.worldX,
        worldZ: doorTrigger.worldZ,
        leftLeaf,
        rightLeaf,
        statusMat,
        interiorLight,
        holoMesh,
        openAmount: 0,
      },
    };
  }
}
