import * as THREE from 'three';
import {
  applyTickNestLiveState,
  createTickNestLiveState,
  getTickNestClipDuration,
  stepTickNestLiveState,
  TICK_NEST_PROXIMITY_DEFAULTS,
  TICK_STUDIO_RUNNER_Z,
  type TickNestAnimClip,
  type TickNestAnimSnapshot,
  type TickNestLiveState,
  updateTickNestAnimation,
} from './tickNestAnim';
import {
  createSporeTickBlastVfx,
  createSporeTickMesh,
  createTickNestMesh,
  type SporeTickBlastVfxRig,
  type SporeTickRig,
  type TickNestMountMode,
  type TickNestRig,
} from './tickNestMesh';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';
import { audioEngine } from './audio';

export type TickNestStudioCameraPreset = 'hero' | 'nest_sac' | 'tick_track' | 'impact' | 'top';

interface CameraGoal {
  az: number;
  elev: number;
  dist: number;
  target: THREE.Vector3;
  trackTick: boolean;
}

export interface TickNestStudioHandle {
  setClip: (clip: TickNestAnimClip) => void;
  setProgress: (progress01: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setCamera: (preset: TickNestStudioCameraPreset, instant?: boolean) => void;
  setMountMode: (mode: TickNestMountMode) => void;
  setSceneRefs: (opts: { runner?: boolean; ring?: boolean }) => void;
  setProximityMode: (enabled: boolean) => void;
  setRunnerDistance: (distM: number) => void;
  getSnapshot: () => TickNestAnimSnapshot & {
    playing: boolean;
    speed: number;
    camera: TickNestStudioCameraPreset;
    mountMode: TickNestMountMode;
    runnerVisible: boolean;
    ringVisible: boolean;
    proximityMode: boolean;
    runnerDistM: number;
    spawnCount: number;
    detonationCount: number;
  };
}

declare global {
  interface Window {
    __tickNestStudio?: TickNestStudioHandle;
  }
}

/**
 * Mounts a full-viewport 60 FPS Marathon-styled real-time 3D Animation Studio
 * (`?animInspect=tick_nest` / `?animInspect=spore_tick`) for inspecting the complete
 * Crimson Tick Brood Nest (`BIO-14B`) & Spore-Tick (`BIO-14A`) predation lifecycle:
 *  - Dormant biological respiration & translucent embryo twitch
 *  - Player proximity detection -> single brood sac inflation & incandescent pressure buildup
 *  - Violent membrane rupture, 5-petal flare, crimson droplet burst & Spore-Tick pop-out
 *  - High-speed 6-leg alternating tripod arachnid skitter chase
 *  - Spring-loaded pounce coil -> homing parabolic jump -> volatile crimson spore explosion
 *  - Ground & vertical cliff-wall mount mode switching + live Proximity Simulator
 */
export function mountTickNestAnimStudio(targetCanvas: HTMLCanvasElement): void {
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';
  targetCanvas.style.display = 'block';
  targetCanvas.style.position = 'fixed';
  targetCanvas.style.inset = '0';
  targetCanvas.style.width = '100vw';
  targetCanvas.style.height = '100vh';
  targetCanvas.style.cursor = 'grab';

  const renderer = new THREE.WebGLRenderer({
    canvas: targetCanvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2c3540');
  scene.fog = new THREE.Fog('#2c3540', 30, 88);

  // Studio 3-point + Signal Crimson rim lighting matching ?modelInspect=prop:tick_nest
  const hemi = new THREE.HemisphereLight('#eef4fa', '#343b46', 1.38);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff5ea', 2.02);
  keyLight.position.set(10, 15, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 46;
  keyLight.shadow.camera.left = -10;
  keyLight.shadow.camera.right = 10;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#bfd6f2', 0.72);
  fillLight.position.set(-10, 8, 6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#e62e4d', 0.68);
  rimLight.position.set(-6, 7, -11);
  scene.add(rimLight);

  // Studio floor & Marathon technical reference grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 76),
    new THREE.MeshStandardMaterial({ color: '#1a212b', roughness: 0.9, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.008;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(38, 38, 0x3b4d60, 0x24303e);
  grid.position.y = 0.001;
  scene.add(grid);

  // Ground basalt diorama slab (shown in 'ground' mount mode)
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#1b2029',
    roughness: 0.5,
    metalness: 0.14,
    flatShading: true,
  });
  const groundSlab = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.25, 0.22, 9), basaltMat);
  groundSlab.position.set(0, -0.11, 0);
  groundSlab.receiveShadow = true;
  scene.add(groundSlab);

  // Vertical obsidian cliff wall slab (shown in 'wall' mount mode)
  const wallSlab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 0.6), basaltMat);
  wallSlab.position.set(0, 2.1, -0.42);
  wallSlab.receiveShadow = true;
  wallSlab.castShadow = true;
  wallSlab.visible = false;
  scene.add(wallSlab);

  // Detection range ring & subtle runway marker bars
  const detectRingGroup = new THREE.Group();
  const showcaseRing = new THREE.Mesh(
    new THREE.RingGeometry(6.75, 6.88, 64),
    new THREE.MeshBasicMaterial({
      color: '#e62e4d',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  showcaseRing.rotation.x = -Math.PI / 2;
  showcaseRing.position.y = 0.006;
  detectRingGroup.add(showcaseRing);

  const proximityOuterRing = new THREE.Mesh(
    new THREE.RingGeometry(
      TICK_NEST_PROXIMITY_DEFAULTS.detectRangeM - 0.07,
      TICK_NEST_PROXIMITY_DEFAULTS.detectRangeM + 0.07,
      72
    ),
    new THREE.MeshBasicMaterial({
      color: '#e62e4d',
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  proximityOuterRing.rotation.x = -Math.PI / 2;
  proximityOuterRing.position.y = 0.008;
  proximityOuterRing.visible = false;
  detectRingGroup.add(proximityOuterRing);

  const laneMat = new THREE.MeshBasicMaterial({
    color: '#b8e617',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const mz of [2, 4, 6]) {
    const tickMark = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.045), laneMat);
    tickMark.rotation.x = -Math.PI / 2;
    tickMark.position.set(0, 0.005, mz);
    detectRingGroup.add(tickMark);
  }
  scene.add(detectRingGroup);

  // Toggleable 1.8m Marathon Runner target silhouette standing along the +Z runway
  const runnerRef = createRunnerScaleSilhouette();
  runnerRef.position.set(0.0, 0.0, TICK_STUDIO_RUNNER_Z);
  runnerRef.rotation.y = Math.PI; // facing the nest!
  runnerRef.visible = true;
  scene.add(runnerRef);

  // Live animated Tick Nest, Spore-Tick & Detonation Blast VFX rigs
  let mountMode: TickNestMountMode = 'ground';
  let nestRig: TickNestRig = createTickNestMesh({
    pose: 'dormant',
    mountMode,
    castShadows: true,
  });
  scene.add(nestRig.root);

  const tickRig: SporeTickRig = createSporeTickMesh({
    pose: 'idle',
    castShadows: true,
  });
  tickRig.root.visible = false;
  scene.add(tickRig.root);

  const blastVfx: SporeTickBlastVfxRig = createSporeTickBlastVfx();
  scene.add(blastVfx.root);

  function rebuildNestForMount(nextMode: TickNestMountMode): void {
    mountMode = nextMode;
    scene.remove(nestRig.root);
    nestRig = createTickNestMesh({
      pose: 'dormant',
      mountMode,
      castShadows: true,
    });
    if (mountMode === 'wall') {
      nestRig.root.position.set(0, 2.25, -0.1);
      groundSlab.visible = false;
      wallSlab.visible = true;
    } else {
      nestRig.root.position.set(0, 0, 0);
      groundSlab.visible = true;
      wallSlab.visible = false;
    }
    scene.add(nestRig.root);
  }

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.06, 150);

  function getPresetGoal(preset: TickNestStudioCameraPreset): CameraGoal {
    const isWall = mountMode === 'wall';
    switch (preset) {
      case 'nest_sac':
        return {
          az: -0.46,
          elev: isWall ? 0.08 : 0.24,
          dist: 3.25,
          target: new THREE.Vector3(-0.32, isWall ? 1.65 : 0.68, isWall ? 0.42 : 0.65),
          trackTick: false,
        };
      case 'tick_track':
        return {
          az: 0.95,
          elev: 0.22,
          dist: 3.65,
          target: new THREE.Vector3(0.0, 0.52, 2.65),
          trackTick: true,
        };
      case 'impact':
        return {
          az: 0.92,
          elev: 0.16,
          dist: 5.8,
          target: new THREE.Vector3(0.0, 1.02, 5.2),
          trackTick: false,
        };
      case 'top':
        return {
          az: 0.0,
          elev: 1.44,
          dist: 12.8,
          target: new THREE.Vector3(0.0, 0.2, 3.0),
          trackTick: false,
        };
      case 'hero':
      default:
        return {
          az: 1.06,
          elev: 0.24,
          dist: 10.2,
          target: new THREE.Vector3(0.0, isWall ? 1.15 : 0.82, 2.85),
          trackTick: false,
        };
    }
  }

  let activePreset: TickNestStudioCameraPreset = 'hero';
  const initGoal = getPresetGoal('hero');
  let curAz = initGoal.az;
  let curElev = initGoal.elev;
  let curDist = initGoal.dist;
  const curTarget = initGoal.target.clone();
  let goalAz = curAz;
  let goalElev = curElev;
  let goalDist = curDist;
  const goalTarget = curTarget.clone();
  let trackTick = initGoal.trackTick;

  // Playback & Proximity Simulator state
  const urlParams = new URLSearchParams(window.location.search);
  const clipParam = urlParams.get('clip') as TickNestAnimClip | null;
  let clip: TickNestAnimClip =
    clipParam &&
    (clipParam === 'full_showcase' ||
      clipParam === 'dormant_idle' ||
      clipParam === 'sac_inflate_pop' ||
      clipParam === 'tick_skitter' ||
      clipParam === 'tick_jump_explode' ||
      clipParam === 'nest_destroyed')
      ? clipParam
      : 'full_showcase';
  let progress01 = 0;
  let playing = true;
  let speed = 1.0;
  let idleTimeSec = 0;
  let proximityMode = false;
  let runnerDistM = 13.4;
  const liveState: TickNestLiveState = createTickNestLiveState();
  let lastSnapshot: TickNestAnimSnapshot = updateTickNestAnimation(
    nestRig,
    tickRig,
    blastVfx,
    clip,
    0,
    0,
    mountMode
  );

  function syncCamera(dt: number, instant = false): void {
    if (trackTick) {
      if (tickRig.root.visible) {
        goalTarget.set(
          tickRig.root.position.x,
          Math.max(0.36, tickRig.root.position.y + 0.36),
          tickRig.root.position.z
        );
      } else if (blastVfx.root.visible) {
        goalTarget.set(
          blastVfx.root.position.x,
          Math.max(0.55, blastVfx.root.position.y),
          blastVfx.root.position.z
        );
      } else {
        const sacTarget = getPresetGoal('nest_sac').target;
        goalTarget.copy(sacTarget);
      }
    }

    const alpha = instant ? 1 : Math.min(1, dt * 7.5);
    curAz += (goalAz - curAz) * alpha;
    curElev += (goalElev - curElev) * alpha;
    curDist += (goalDist - curDist) * alpha;
    curTarget.lerp(goalTarget, alpha);

    const cosE = Math.cos(curElev);
    camera.position.set(
      curTarget.x + Math.sin(curAz) * cosE * curDist,
      Math.max(0.18, curTarget.y + Math.sin(curElev) * curDist),
      curTarget.z + Math.cos(curAz) * cosE * curDist
    );
    camera.lookAt(curTarget);
  }

  // Pointer-drag orbit & scroll zoom
  let dragging = false;
  let lastPx = 0;
  let lastPy = 0;
  targetCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    lastPx = e.clientX;
    lastPy = e.clientY;
    targetCanvas.style.cursor = 'grabbing';
    targetCanvas.setPointerCapture(e.pointerId);
  });
  targetCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPx;
    const dy = e.clientY - lastPy;
    lastPx = e.clientX;
    lastPy = e.clientY;
    goalAz -= dx * 0.0075;
    goalElev = Math.max(-0.15, Math.min(1.48, goalElev + dy * 0.006));
  });
  const endDrag = () => {
    dragging = false;
    targetCanvas.style.cursor = 'grab';
  };
  targetCanvas.addEventListener('pointerup', endDrag);
  targetCanvas.addEventListener('pointercancel', endDrag);
  targetCanvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      goalDist = Math.max(1.5, Math.min(28, goalDist * (1 + Math.sign(e.deltaY) * 0.09)));
    },
    { passive: false }
  );

  // =========================================================================
  // MARATHON STUDIO HUD OVERLAY
  // =========================================================================
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font-family:Consolas,monospace;color:#eceff2;display:flex;flex-direction:column;justify-content:space-between;padding:14px 18px;z-index:1000;user-select:none;';

  const topBar = document.createElement('div');
  topBar.style.cssText =
    'display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(16,21,28,0.92);border:1px solid rgba(236,239,242,0.18);border-top:3px solid #e62e4d;padding:8px 14px;pointer-events:auto;';
  topBar.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <span style="background:#e62e4d;color:#f5f8fc;font-weight:900;padding:2px 8px;font-size:12px;letter-spacing:1px;">BIO-14A/B</span>
      <strong style="font-size:15px;letter-spacing:0.8px;">CRIMSON TICK NEST &amp; SPORE-TICK // ANIMATION STUDIO</strong>
      <span style="color:#9aa4ae;font-size:11px;">DRAG ORBIT • SCROLL ZOOM • SPACE PLAY/PAUSE</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px;">
      <a href="/?modelInspect=prop:tick_nest" style="color:#14181f;background:#18d8c0;text-decoration:none;font-weight:800;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">NEST 6-PANEL</a>
      <a href="/?modelInspect=prop:spore_tick" style="color:#14181f;background:#b8e617;text-decoration:none;font-weight:800;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">TICK 6-PANEL</a>
      <a href="/" style="color:#eceff2;background:#262e39;border:1px solid rgba(236,239,242,0.25);text-decoration:none;font-weight:700;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">RETURN TO GAME</a>
    </div>
  `;
  overlay.appendChild(topBar);

  // Live xenobiology telemetry badge (top-left tucked cleanly beneath header)
  const telemetry = document.createElement('div');
  telemetry.style.cssText =
    'align-self:flex-start;margin-top:10px;margin-bottom:auto;background:rgba(16,21,28,0.88);border-left:3px solid #e62e4d;border-right:1px solid rgba(236,239,242,0.12);border-top:1px solid rgba(236,239,242,0.12);border-bottom:1px solid rgba(236,239,242,0.12);padding:8px 12px;font-size:11px;line-height:1.55;min-width:480px;';
  overlay.appendChild(telemetry);

  // Bottom dock: Clips, Proximity Sim slider, Scrubber, Speed, Camera Presets & Scene Toggles
  const dock = document.createElement('div');
  dock.style.cssText =
    'background:rgba(16,21,28,0.92);border:1px solid rgba(236,239,242,0.18);border-top:2px solid #e62e4d;padding:10px 14px;display:flex;flex-direction:column;gap:9px;pointer-events:auto;';

  const mkBtn = (label: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText =
      'background:#1f2732;color:#d6dde6;border:1px solid rgba(236,239,242,0.2);padding:5px 10px;font-family:Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.5px;cursor:pointer;';
    return b;
  };

  const setBtnActive = (btn: HTMLButtonElement, active: boolean, accent = '#b8e617'): void => {
    btn.style.background = active ? accent : '#1f2732';
    btn.style.color = active ? (accent === '#e62e4d' ? '#f5f8fc' : '#11161c') : '#d6dde6';
    btn.style.borderColor = active ? accent : 'rgba(236,239,242,0.2)';
  };

  // Row 1: Animation Clip Selectors + Proximity Sim
  const clipRow = document.createElement('div');
  clipRow.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px;';
  const clipLbl = document.createElement('span');
  clipLbl.textContent = 'CLIPS:';
  clipLbl.style.cssText = 'color:#9aa4ae;font-size:11px;font-weight:700;margin-right:4px;';
  clipRow.appendChild(clipLbl);

  const CLIPS: Array<{ id: TickNestAnimClip; label: string }> = [
    { id: 'full_showcase', label: '01 FULL LIFECYCLE' },
    { id: 'dormant_idle', label: '02 DORMANT IDLE' },
    { id: 'sac_inflate_pop', label: '03 SAC INFLATE & POP' },
    { id: 'tick_skitter', label: '04 TICK SKITTER' },
    { id: 'tick_jump_explode', label: '05 JUMP & EXPLODE' },
    { id: 'nest_destroyed', label: '06 NEST DESTROYED' },
  ];
  const clipButtons = new Map<TickNestAnimClip, HTMLButtonElement>();
  for (const c of CLIPS) {
    const btn = mkBtn(c.label);
    btn.onclick = () => handle.setClip(c.id);
    clipButtons.set(c.id, btn);
    clipRow.appendChild(btn);
  }

  const proxBtn = mkBtn('⚡ PROXIMITY SIM');
  proxBtn.onclick = () => handle.setProximityMode(!proximityMode);
  clipRow.appendChild(proxBtn);
  dock.appendChild(clipRow);

  // Row 1B: Interactive Runner Distance Slider (visible in Proximity Sim mode!)
  const proxRow = document.createElement('div');
  proxRow.style.cssText =
    'display:none;align-items:center;gap:10px;background:rgba(230,46,77,0.14);border:1px solid rgba(230,46,77,0.45);padding:6px 10px;';
  const proxLabel = document.createElement('span');
  proxLabel.textContent = 'RUNNER DISTANCE (<= 12.0M DETECTS -> INFLATES SAC -> POPS TICK -> SKITTERS -> JUMPS & EXPLODES):';
  proxLabel.style.cssText = 'color:#ff6a7e;font-size:11px;font-weight:700;';
  proxRow.appendChild(proxLabel);

  const proxSlider = document.createElement('input');
  proxSlider.type = 'range';
  proxSlider.min = '3.6';
  proxSlider.max = '15.0';
  proxSlider.step = '0.1';
  proxSlider.value = String(runnerDistM);
  proxSlider.style.cssText = 'flex:1;accent-color:#e62e4d;cursor:pointer;';
  proxSlider.oninput = () => {
    handle.setRunnerDistance(parseFloat(proxSlider.value));
  };
  proxRow.appendChild(proxSlider);

  const proxReadout = document.createElement('span');
  proxReadout.style.cssText = 'color:#eceff2;font-size:12px;font-weight:800;min-width:68px;text-align:right;';
  proxReadout.textContent = `${runnerDistM.toFixed(1)} m`;
  proxRow.appendChild(proxReadout);
  dock.appendChild(proxRow);

  // Row 2: Playback + Scrubber + Speed
  const scrubRow = document.createElement('div');
  scrubRow.style.cssText = 'display:flex;align-items:center;gap:10px;';
  const playBtn = mkBtn('⏸ PAUSE');
  playBtn.style.minWidth = '86px';
  playBtn.onclick = () => handle.setPlaying(!playing);
  scrubRow.appendChild(playBtn);

  const replayBtn = mkBtn('↺ REPLAY');
  replayBtn.onclick = () => {
    if (proximityMode) {
      Object.assign(liveState, createTickNestLiveState());
    } else {
      progress01 = 0;
    }
    playing = true;
    applyCurrentFrame();
    refreshUi();
  };
  scrubRow.appendChild(replayBtn);

  const scrubber = document.createElement('input');
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = '1000';
  scrubber.value = '0';
  scrubber.style.cssText = 'flex:1;accent-color:#e62e4d;cursor:pointer;';
  scrubber.oninput = () => {
    if (proximityMode) handle.setProximityMode(false);
    playing = false;
    progress01 = Number(scrubber.value) / 1000;
    applyCurrentFrame();
    refreshUi();
  };
  scrubRow.appendChild(scrubber);

  const timeLabel = document.createElement('span');
  timeLabel.style.cssText = 'color:#cbd5e1;font-size:11px;min-width:105px;text-align:right;';
  scrubRow.appendChild(timeLabel);

  const SPEEDS = [0.25, 0.5, 1.0, 1.5];
  const speedButtons = new Map<number, HTMLButtonElement>();
  for (const s of SPEEDS) {
    const b = mkBtn(`${s}x`);
    b.onclick = () => handle.setSpeed(s);
    speedButtons.set(s, b);
    scrubRow.appendChild(b);
  }
  dock.appendChild(scrubRow);

  // Row 3: Camera Presets + Scene Toggles
  const utilRow = document.createElement('div');
  utilRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;';

  const camGroup = document.createElement('div');
  camGroup.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
  const camLbl = document.createElement('span');
  camLbl.textContent = 'CAMERA:';
  camLbl.style.cssText = 'color:#9aa4ae;font-size:11px;font-weight:700;margin-right:2px;';
  camGroup.appendChild(camLbl);

  const CAM_LIST: Array<{ id: TickNestStudioCameraPreset; label: string }> = [
    { id: 'hero', label: 'HERO RUNWAY' },
    { id: 'nest_sac', label: 'NEST SAC MACRO' },
    { id: 'tick_track', label: 'TICK TRACK' },
    { id: 'impact', label: 'RUNNER IMPACT' },
    { id: 'top', label: 'TOP-DOWN ARENA' },
  ];
  const camButtons = new Map<TickNestStudioCameraPreset, HTMLButtonElement>();
  for (const c of CAM_LIST) {
    const b = mkBtn(c.label);
    b.onclick = () => handle.setCamera(c.id, false);
    camButtons.set(c.id, b);
    camGroup.appendChild(b);
  }
  utilRow.appendChild(camGroup);

  const refGroup = document.createElement('div');
  refGroup.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
  let sfxEnabled = true;
  let lastAudioPhase = '';
  let lastAudioCycleMark = -1;
  const sfxBtn = mkBtn('🔊 SFX: ON');
  sfxBtn.onclick = () => {
    sfxEnabled = !sfxEnabled;
    if (sfxEnabled) audioEngine.unlock();
    refreshUi();
  };
  const mountBtn = mkBtn('MOUNT: GROUND');
  mountBtn.onclick = () => handle.setMountMode(mountMode === 'ground' ? 'wall' : 'ground');
  const runnerBtn = mkBtn('1.8M RUNNER');
  runnerBtn.onclick = () => handle.setSceneRefs({ runner: !runnerRef.visible });
  const ringBtn = mkBtn('DETECT RING');
  ringBtn.onclick = () => handle.setSceneRefs({ ring: !detectRingGroup.visible });
  refGroup.append(sfxBtn, mountBtn, runnerBtn, ringBtn);
  utilRow.appendChild(refGroup);

  dock.appendChild(utilRow);
  overlay.appendChild(dock);
  document.body.appendChild(overlay);

  function syncRunnerPosition(): void {
    if (proximityMode) {
      runnerRef.position.set(0.0, 0.0, runnerDistM);
      showcaseRing.visible = false;
      proximityOuterRing.visible = true;
    } else {
      runnerRef.position.set(0.0, 0.0, TICK_STUDIO_RUNNER_Z);
      showcaseRing.visible = true;
      proximityOuterRing.visible = false;
    }
  }

  function applyCurrentFrame(): void {
    if (proximityMode) {
      lastSnapshot = applyTickNestLiveState(nestRig, tickRig, blastVfx, liveState, idleTimeSec, mountMode);
    } else {
      lastSnapshot = updateTickNestAnimation(
        nestRig,
        tickRig,
        blastVfx,
        clip,
        progress01,
        idleTimeSec,
        mountMode
      );
    }
  }

  function refreshUi(): void {
    for (const [id, b] of clipButtons.entries()) {
      setBtnActive(b, !proximityMode && id === clip, '#e62e4d');
    }
    setBtnActive(proxBtn, proximityMode, '#18d8c0');
    proxRow.style.display = proximityMode ? 'flex' : 'none';
    proxSlider.value = String(runnerDistM);
    proxReadout.textContent = `${runnerDistM.toFixed(1)} m`;

    for (const [id, b] of camButtons.entries()) {
      setBtnActive(b, id === activePreset, '#18d8c0');
    }
    for (const [s, b] of speedButtons.entries()) {
      setBtnActive(b, Math.abs(s - speed) < 0.01, '#b8e617');
    }
    sfxBtn.textContent = sfxEnabled ? '🔊 SFX: ON' : '🔇 SFX: OFF';
    setBtnActive(sfxBtn, sfxEnabled, '#b8e617');
    mountBtn.textContent = mountMode === 'wall' ? 'MOUNT: WALL' : 'MOUNT: GROUND';
    setBtnActive(mountBtn, mountMode === 'wall', '#ff6a13');
    setBtnActive(runnerBtn, runnerRef.visible, '#18d8c0');
    setBtnActive(ringBtn, detectRingGroup.visible, '#e62e4d');

    playBtn.textContent = playing ? '⏸ PAUSE' : '▶ PLAY';
    setBtnActive(playBtn, !playing, '#ff6a13');

    const dur = getTickNestClipDuration(lastSnapshot.clip);
    const p = lastSnapshot.progress01;
    scrubber.value = String(Math.round(p * 1000));
    timeLabel.textContent = `${(p * dur).toFixed(2)}s / ${dur.toFixed(2)}s`;

    const stateColor =
      lastSnapshot.statePhase === 'exploding' || lastSnapshot.statePhase === 'leaping' || lastSnapshot.statePhase === 'coiling'
        ? '#ff4058'
        : lastSnapshot.statePhase === 'inflating' || lastSnapshot.statePhase === 'rupturing' || lastSnapshot.statePhase === 'skittering'
          ? '#ff9b2e'
          : lastSnapshot.statePhase === 'destroyed'
            ? '#9aa4ae'
            : '#18d8c0';

    const clawColor = !lastSnapshot.tickVisible
      ? '#9aa4ae'
      : lastSnapshot.groundedLegCount >= 3
        ? '#b8e617'
        : '#ff6a13';

    telemetry.style.borderLeftColor = stateColor;
    telemetry.innerHTML = `
      <div style="color:${stateColor};font-weight:800;letter-spacing:0.6px;">${lastSnapshot.phaseLabel}</div>
      <div style="color:#d6dde6;margin-top:3px;">
        STATE: <strong style="color:${stateColor};">${lastSnapshot.statePhase.toUpperCase()}</strong>
        &nbsp;|&nbsp; MOUNT: <strong>${mountMode.toUpperCase()}</strong>
        &nbsp;|&nbsp; SAC INFLATE: <strong>${Math.round(lastSnapshot.activeSacInflate01 * 100)}%</strong>
        &nbsp;|&nbsp; RUPTURE: <strong>${Math.round(lastSnapshot.activeRupture01 * 100)}%</strong>
      </div>
      <div style="color:#9aa4ae;">
        TICK POS: <strong>Z ${lastSnapshot.tickZ.toFixed(2)}m, Y ${lastSnapshot.tickY.toFixed(2)}m</strong>
        &nbsp;|&nbsp; GROUNDED CLAWS: <strong style="color:${clawColor};">${lastSnapshot.groundedLegCount}/6</strong>
        &nbsp;|&nbsp; CHARGE: <strong>${Math.round(lastSnapshot.detonateCharge01 * 100)}%</strong>${
          proximityMode
            ? ` &nbsp;|&nbsp; RUNNER: <strong style="color:#ff6a7e;">${runnerDistM.toFixed(1)}m</strong> (SPAWNS: ${liveState.spawnCount}, BLASTS: ${liveState.detonationCount})`
            : ''
        }
      </div>
    `;
  }

  const handle: TickNestStudioHandle = {
    setClip(nextClip) {
      proximityMode = false;
      clip = nextClip;
      progress01 = 0;
      syncRunnerPosition();
      applyCurrentFrame();
      syncCamera(0, true);
      renderer.render(scene, camera);
      refreshUi();
    },
    setProgress(p01) {
      proximityMode = false;
      progress01 = Math.max(0, Math.min(1, p01));
      idleTimeSec = 0;
      applyCurrentFrame();
      syncCamera(0, true);
      renderer.render(scene, camera);
      refreshUi();
    },
    setPlaying(nextPlaying) {
      playing = nextPlaying;
      refreshUi();
    },
    setSpeed(nextSpeed) {
      speed = Math.max(0.1, Math.min(3.0, nextSpeed));
      refreshUi();
    },
    setCamera(preset, instant = false) {
      activePreset = preset;
      const g = getPresetGoal(preset);
      goalAz = g.az;
      goalElev = g.elev;
      goalDist = g.dist;
      goalTarget.copy(g.target);
      trackTick = g.trackTick;
      if (instant) {
        syncCamera(1, true);
        renderer.render(scene, camera);
      }
      refreshUi();
    },
    setMountMode(mode) {
      if (mode !== mountMode) {
        rebuildNestForMount(mode);
      }
      const g = getPresetGoal(activePreset);
      goalTarget.copy(g.target);
      applyCurrentFrame();
      syncCamera(1, true);
      renderer.render(scene, camera);
      refreshUi();
    },
    setSceneRefs(opts) {
      if (opts.runner !== undefined) runnerRef.visible = opts.runner;
      if (opts.ring !== undefined) detectRingGroup.visible = opts.ring;
      renderer.render(scene, camera);
      refreshUi();
    },
    setProximityMode(enabled) {
      proximityMode = enabled;
      if (enabled) {
        Object.assign(liveState, createTickNestLiveState());
        runnerRef.visible = true;
        detectRingGroup.visible = true;
        goalAz = 1.18;
        goalElev = 0.34;
        goalDist = 15.8;
        goalTarget.set(0.0, 0.85, 5.4);
        trackTick = false;
      } else {
        const g = getPresetGoal(activePreset);
        goalAz = g.az;
        goalElev = g.elev;
        goalDist = g.dist;
        goalTarget.copy(g.target);
        trackTick = g.trackTick;
      }
      syncRunnerPosition();
      applyCurrentFrame();
      syncCamera(1, true);
      renderer.render(scene, camera);
      refreshUi();
    },
    setRunnerDistance(distM) {
      runnerDistM = Math.max(3.6, Math.min(15.0, distM));
      syncRunnerPosition();
      applyCurrentFrame();
      renderer.render(scene, camera);
      refreshUi();
    },
    getSnapshot() {
      return {
        ...lastSnapshot,
        playing,
        speed,
        camera: activePreset,
        mountMode,
        runnerVisible: runnerRef.visible,
        ringVisible: detectRingGroup.visible,
        proximityMode,
        runnerDistM,
        spawnCount: liveState.spawnCount,
        detonationCount: liveState.detonationCount,
      };
    },
  };
  window.__tickNestStudio = handle;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      handle.setPlaying(!playing);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  syncRunnerPosition();
  applyCurrentFrame();
  syncCamera(1, true);
  refreshUi();

  let prevMs = performance.now();
  const loop = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
    prevMs = nowMs;

    if (playing) {
      const scaledDt = dt * speed;
      idleTimeSec += scaledDt;
      const prevProg = progress01;
      if (proximityMode) {
        stepTickNestLiveState(liveState, runnerDistM, scaledDt);
      } else {
        const dur = getTickNestClipDuration(clip);
        progress01 = (progress01 + scaledDt / dur) % 1;
      }
      applyCurrentFrame();

      if (sfxEnabled) {
        const ph = lastSnapshot.statePhase;
        const wrapped = !proximityMode && progress01 < prevProg - 0.5;
        const rateMul = Math.max(0.55, Math.min(1.5, speed));
        if (ph !== lastAudioPhase || (wrapped && (ph === 'destroyed' || ph === 'skittering'))) {
          if (ph === 'inflating') {
            audioEngine.play('sfx_tick_nest_alert', { rate: rateMul, ignoreCooldown: true });
          } else if (ph === 'rupturing') {
            audioEngine.play('sfx_tick_sac_pop', { rate: rateMul, ignoreCooldown: true });
          } else if (ph === 'skittering') {
            audioEngine.play('sfx_spore_tick_shriek', {
              rate: rateMul,
              durationSec: 1.85 / rateMul,
              ignoreCooldown: true,
            });
            lastAudioCycleMark = idleTimeSec;
          } else if (ph === 'leaping') {
            audioEngine.play('sfx_spore_tick_shriek', {
              rate: Math.min(1.85, 1.24 * rateMul),
              durationSec: 0.72 / rateMul,
              ignoreCooldown: true,
            });
          } else if (ph === 'exploding') {
            audioEngine.play('sfx_spore_tick_explode', { rate: rateMul, ignoreCooldown: true });
          } else if (ph === 'destroyed') {
            audioEngine.play('sfx_tick_nest_destroy', { rate: rateMul, ignoreCooldown: true });
          }
          lastAudioPhase = ph;
        } else if (ph === 'skittering' && idleTimeSec - lastAudioCycleMark >= 2.05 / rateMul) {
          audioEngine.play('sfx_spore_tick_shriek', {
            rate: rateMul,
            durationSec: 1.85 / rateMul,
            ignoreCooldown: true,
          });
          lastAudioCycleMark = idleTimeSec;
        }
      }
      refreshUi();
    }

    syncCamera(dt, false);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
