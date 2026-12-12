import * as THREE from 'three';
import {
  applyTetherUrchinLiveState,
  createTetherUrchinLiveState,
  getTetherUrchinClipDuration,
  stepTetherUrchinLiveState,
  TETHER_URCHIN_PROXIMITY_DEFAULTS,
  type TetherUrchinAnimClip,
  type TetherUrchinAnimSnapshot,
  type TetherUrchinLiveState,
  updateTetherUrchinAnimation,
} from './tetherUrchinAnim';
import { createTetherUrchinMesh, type TetherUrchinRig } from './tetherUrchinMesh';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

export type TetherUrchinStudioCameraPreset = 'hero' | 'snorkel' | 'burst' | 'top';

interface CameraGoal {
  az: number;
  elev: number;
  dist: number;
  target: THREE.Vector3;
}

export interface TetherUrchinStudioHandle {
  setClip: (clip: TetherUrchinAnimClip) => void;
  setProgress: (progress01: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setCamera: (preset: TetherUrchinStudioCameraPreset, instant?: boolean) => void;
  setSceneRefs: (opts: { water?: boolean; runner?: boolean; rings?: boolean }) => void;
  setProximityMode: (enabled: boolean) => void;
  setRunnerDistance: (distM: number) => void;
  getSnapshot: () => TetherUrchinAnimSnapshot & {
    playing: boolean;
    speed: number;
    camera: TetherUrchinStudioCameraPreset;
    waterVisible: boolean;
    runnerVisible: boolean;
    ringsVisible: boolean;
    proximityMode: boolean;
    runnerDistM: number;
    volleyCount: number;
  };
}

declare global {
  interface Window {
    __tetherUrchinStudio?: TetherUrchinStudioHandle;
  }
}

/**
 * Mounts a full-viewport 60 FPS Marathon-styled real-time 3D Animation Studio (`?animInspect=tether_urchin`)
 * for inspecting the Tether-Urchin (`BIO-11B` // Aquatic Spine-Mine Organism):
 *  - Dormant buoyant drift & surface snorkel periscope scan
 *  - Outer proximity rapid snorkel snap-retraction underwater & sphincter seal
 *  - Subsurface armed wait with hydrostatic pressure micro-throbs
 *  - Inner attack range puffer-mine inflation, 24-spine cock & 360° spike volley discharge
 *  - Post-volley deflation back to compact 1.05m base state, recharge cooldown & snorkel re-emergence
 *  - Interactive Proximity Simulator mode to drag the 1.8m Runner into detect (9.0m) & attack (4.5m) rings live!
 */
export function mountTetherUrchinAnimStudio(targetCanvas: HTMLCanvasElement): void {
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
  scene.fog = new THREE.Fog('#2c3540', 26, 76);

  // Studio 3-point + Bio-Teal aquatic rim lighting matching ?modelInspect=prop:tether_urchin
  const hemi = new THREE.HemisphereLight('#eef6fc', '#334252', 1.42);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff8ee', 2.0);
  keyLight.position.set(8, 14, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 38;
  keyLight.shadow.camera.left = -7;
  keyLight.shadow.camera.right = 7;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -4;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#b8daf4', 0.72);
  fillLight.position.set(-9, 8, 6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#18d8c0', 0.68);
  rimLight.position.set(-5, 7, -10);
  scene.add(rimLight);

  // Studio floor & Marathon technical reference grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 72),
    new THREE.MeshStandardMaterial({ color: '#19222d', roughness: 0.92, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.185;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(36, 36, 0x35495c, 0x222f3d);
  grid.position.y = -0.18;
  scene.add(grid);

  // Toggleable true-metric floor proximity rings (9.0m Bio-Teal outer detect & 4.5m Signal Crimson inner attack)
  const proximityRingsGroup = new THREE.Group();
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(
      TETHER_URCHIN_PROXIMITY_DEFAULTS.detectRangeM - 0.06,
      TETHER_URCHIN_PROXIMITY_DEFAULTS.detectRangeM + 0.06,
      64
    ),
    new THREE.MeshBasicMaterial({
      color: '#18d8c0',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = -0.16;
  proximityRingsGroup.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(
      TETHER_URCHIN_PROXIMITY_DEFAULTS.attackRangeM - 0.06,
      TETHER_URCHIN_PROXIMITY_DEFAULTS.attackRangeM + 0.06,
      64
    ),
    new THREE.MeshBasicMaterial({
      color: '#e62e4d',
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = -0.155;
  proximityRingsGroup.add(innerRing);
  proximityRingsGroup.visible = false;
  scene.add(proximityRingsGroup);

  // Toggleable 1.8m Marathon Runner scale silhouette (slides dynamically along +X in Proximity Sim mode!)
  const runnerRef = createRunnerScaleSilhouette();
  runnerRef.position.set(1.95, 0.0, 0.0);
  runnerRef.visible = true;
  scene.add(runnerRef);

  // Live animated Tether-Urchin rig with waterline cutaway diorama & underwater burst VFX
  const rig: TetherUrchinRig = createTetherUrchinMesh({
    pose: 'dormant',
    castShadows: true,
    includeWaterDiorama: true,
    includeScaleRunner: false,
    includeBurstVfx: true,
  });
  scene.add(rig.root);

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.06, 130);

  // 4 Studio Camera Presets
  const PRESETS: Record<TetherUrchinStudioCameraPreset, CameraGoal> = {
    hero: { az: 0.42, elev: 0.24, dist: 6.2, target: new THREE.Vector3(0.28, 1.38, 0.0) },
    snorkel: { az: 0.46, elev: 0.14, dist: 1.85, target: new THREE.Vector3(0.04, 2.28, 0.04) },
    burst: { az: 0.52, elev: 0.16, dist: 4.35, target: new THREE.Vector3(0.0, 1.48, 0.0) },
    top: { az: 0.0, elev: 1.46, dist: 5.2, target: new THREE.Vector3(0.0, 1.44, 0.0) },
  };

  let activePreset: TetherUrchinStudioCameraPreset = 'hero';
  let curAz = PRESETS.hero.az;
  let curElev = PRESETS.hero.elev;
  let curDist = PRESETS.hero.dist;
  const curTarget = PRESETS.hero.target.clone();
  let goalAz = curAz;
  let goalElev = curElev;
  let goalDist = curDist;
  const goalTarget = curTarget.clone();

  // Playback & Proximity Simulator state
  let clip: TetherUrchinAnimClip = 'full_showcase';
  let progress01 = 0;
  let playing = true;
  let speed = 1.0;
  let idleTimeSec = 0;
  let proximityMode = false;
  let runnerDistM = 10.5;
  const liveState: TetherUrchinLiveState = createTetherUrchinLiveState(0);

  let lastSnapshot: TetherUrchinAnimSnapshot = updateTetherUrchinAnimation(rig, clip, 0, 0);

  function syncCamera(dt: number, instant = false): void {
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
    goalElev = Math.max(-0.18, Math.min(1.48, goalElev + dy * 0.006));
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
      goalDist = Math.max(1.2, Math.min(26, goalDist * (1 + Math.sign(e.deltaY) * 0.09)));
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
    'display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(16,21,28,0.9);border:1px solid rgba(236,239,242,0.18);border-top:3px solid #b8e617;padding:8px 14px;pointer-events:auto;';
  topBar.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <span style="background:#b8e617;color:#111;font-weight:900;padding:2px 8px;font-size:12px;letter-spacing:1px;">BIO-11B</span>
      <strong style="font-size:15px;letter-spacing:0.8px;">TETHER-URCHIN // ANIMATION STUDIO</strong>
      <span style="color:#9aa4ae;font-size:11px;">DRAG ORBIT • SCROLL ZOOM • SPACE PLAY/PAUSE</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px;">
      <a href="/?modelInspect=prop:tether_urchin" style="color:#14181f;background:#18d8c0;text-decoration:none;font-weight:800;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">6-PANEL SHEET</a>
      <a href="/" style="color:#eceff2;background:#262e39;border:1px solid rgba(236,239,242,0.25);text-decoration:none;font-weight:700;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">RETURN TO GAME</a>
    </div>
  `;
  overlay.appendChild(topBar);

  // Live xenobiology telemetry badge (top-left beneath header)
  const telemetry = document.createElement('div');
  telemetry.style.cssText =
    'align-self:flex-start;margin-top:10px;background:rgba(16,21,28,0.86);border-left:3px solid #18d8c0;border-right:1px solid rgba(236,239,242,0.12);border-top:1px solid rgba(236,239,242,0.12);border-bottom:1px solid rgba(236,239,242,0.12);padding:8px 12px;font-size:11px;line-height:1.55;min-width:470px;';
  overlay.appendChild(telemetry);

  // Bottom dock: Clips, Proximity Sim slider, Camera Presets, Playback, Scrubber & Scene Toggles
  const dock = document.createElement('div');
  dock.style.cssText =
    'background:rgba(16,21,28,0.92);border:1px solid rgba(236,239,242,0.18);border-top:2px solid #b8e617;padding:10px 14px;display:flex;flex-direction:column;gap:9px;pointer-events:auto;';

  const mkBtn = (label: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText =
      'background:#1f2732;color:#d6dde6;border:1px solid rgba(236,239,242,0.2);padding:5px 10px;font-family:Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.5px;cursor:pointer;';
    return b;
  };

  const setBtnActive = (btn: HTMLButtonElement, active: boolean, accent = '#b8e617'): void => {
    btn.style.background = active ? accent : '#1f2732';
    btn.style.color = active ? (accent === '#e62e4d' ? '#f4f7fb' : '#11161c') : '#d6dde6';
    btn.style.borderColor = active ? accent : 'rgba(236,239,242,0.2)';
  };

  // Row 1: Animation Clip Selectors + Proximity Sim Mode
  const clipRow = document.createElement('div');
  clipRow.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px;';
  const clipLbl = document.createElement('span');
  clipLbl.textContent = 'CLIPS:';
  clipLbl.style.cssText = 'color:#9aa4ae;font-size:11px;font-weight:700;margin-right:4px;';
  clipRow.appendChild(clipLbl);

  const CLIPS: Array<{ id: TetherUrchinAnimClip; label: string }> = [
    { id: 'full_showcase', label: '01 FULL LIFECYCLE' },
    { id: 'dormant_idle', label: '02 DORMANT IDLE' },
    { id: 'snorkel_retract', label: '03 SNORKEL RETRACT' },
    { id: 'armed_wait', label: '04 ARMED WAIT' },
    { id: 'inflate_burst', label: '05 INFLATE & SHOOT' },
    { id: 'deflate_recharge', label: '06 DEFLATE & RECHARGE' },
  ];
  const clipButtons = new Map<TetherUrchinAnimClip, HTMLButtonElement>();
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

  // Row 1B: Interactive Runner Distance Bar (visible in Proximity Sim mode!)
  const proxRow = document.createElement('div');
  proxRow.style.cssText =
    'display:none;align-items:center;gap:10px;background:rgba(24,216,192,0.1);border:1px solid rgba(24,216,192,0.35);padding:6px 10px;';
  const proxLabel = document.createElement('span');
  proxLabel.textContent = 'RUNNER DISTANCE (9.0M RETRACT / 4.5M INFLATE & SHOOT):';
  proxLabel.style.cssText = 'color:#18d8c0;font-size:11px;font-weight:700;';
  proxRow.appendChild(proxLabel);

  const proxSlider = document.createElement('input');
  proxSlider.type = 'range';
  proxSlider.min = '1.5';
  proxSlider.max = '12.5';
  proxSlider.step = '0.1';
  proxSlider.value = String(runnerDistM);
  proxSlider.style.cssText = 'flex:1;accent-color:#18d8c0;cursor:pointer;';
  proxSlider.oninput = () => {
    handle.setRunnerDistance(parseFloat(proxSlider.value));
  };
  proxRow.appendChild(proxSlider);

  const proxReadout = document.createElement('span');
  proxReadout.style.cssText = 'color:#eceff2;font-size:12px;font-weight:800;min-width:68px;text-align:right;';
  proxReadout.textContent = `${runnerDistM.toFixed(1)} m`;
  proxRow.appendChild(proxReadout);
  dock.appendChild(proxRow);

  // Row 2: Scrubber + Play/Pause + Speed
  const scrubRow = document.createElement('div');
  scrubRow.style.cssText = 'display:flex;align-items:center;gap:10px;';
  const playBtn = mkBtn('⏸ PAUSE');
  playBtn.style.minWidth = '86px';
  playBtn.onclick = () => handle.setPlaying(!playing);
  scrubRow.appendChild(playBtn);

  const scrubber = document.createElement('input');
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = '1000';
  scrubber.value = '0';
  scrubber.style.cssText = 'flex:1;accent-color:#b8e617;cursor:pointer;';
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

  const CAM_LIST: Array<{ id: TetherUrchinStudioCameraPreset; label: string }> = [
    { id: 'hero', label: 'HERO WATERLINE' },
    { id: 'snorkel', label: 'SNORKEL MACRO' },
    { id: 'burst', label: 'INFLATED BURST' },
    { id: 'top', label: 'TOP-DOWN ORB' },
  ];
  const camButtons = new Map<TetherUrchinStudioCameraPreset, HTMLButtonElement>();
  for (const c of CAM_LIST) {
    const b = mkBtn(c.label);
    b.onclick = () => handle.setCamera(c.id, false);
    camButtons.set(c.id, b);
    camGroup.appendChild(b);
  }
  utilRow.appendChild(camGroup);

  const refGroup = document.createElement('div');
  refGroup.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
  const waterBtn = mkBtn('WATER COLUMN');
  waterBtn.onclick = () => handle.setSceneRefs({ water: !(rig.dioramaGroup?.visible ?? true) });
  const runnerBtn = mkBtn('1.8M RUNNER');
  runnerBtn.onclick = () => handle.setSceneRefs({ runner: !runnerRef.visible });
  const ringsBtn = mkBtn('RANGE RINGS');
  ringsBtn.onclick = () => handle.setSceneRefs({ rings: !proximityRingsGroup.visible });
  refGroup.append(waterBtn, runnerBtn, ringsBtn);
  utilRow.appendChild(refGroup);

  dock.appendChild(utilRow);
  overlay.appendChild(dock);
  document.body.appendChild(overlay);

  function syncRunnerPosition(): void {
    if (proximityMode) {
      runnerRef.position.set(runnerDistM, 0.0, 0.0);
    } else {
      runnerRef.position.set(1.95, 0.0, 0.0);
    }
  }

  function applyCurrentFrame(): void {
    if (proximityMode) {
      lastSnapshot = applyTetherUrchinLiveState(rig, liveState, idleTimeSec, runnerDistM);
    } else {
      lastSnapshot = updateTetherUrchinAnimation(rig, clip, progress01, idleTimeSec);
    }
  }

  function refreshUi(): void {
    for (const [id, b] of clipButtons.entries()) {
      setBtnActive(b, !proximityMode && id === clip, '#b8e617');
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
    setBtnActive(waterBtn, rig.dioramaGroup?.visible ?? false, '#18d8c0');
    setBtnActive(runnerBtn, runnerRef.visible, '#18d8c0');
    setBtnActive(ringsBtn, proximityRingsGroup.visible, '#e62e4d');

    playBtn.textContent = playing ? '⏸ PAUSE' : '▶ PLAY';
    setBtnActive(playBtn, !playing, '#ff6a13');

    const dur = getTetherUrchinClipDuration(lastSnapshot.clip);
    const p = lastSnapshot.progress01;
    scrubber.value = String(Math.round(p * 1000));
    timeLabel.textContent = `${(p * dur).toFixed(2)}s / ${dur.toFixed(2)}s`;

    const stateColor =
      lastSnapshot.statePhase === 'firing' || lastSnapshot.statePhase === 'inflating'
        ? '#ff4d6d'
        : lastSnapshot.statePhase === 'retracting' || lastSnapshot.statePhase === 'armed'
          ? '#ff9d2e'
          : lastSnapshot.statePhase === 'recharging'
            ? '#9aa4ae'
            : '#18d8c0';

    telemetry.style.borderLeftColor = stateColor;
    telemetry.innerHTML = `
      <div style="color:${stateColor};font-weight:800;letter-spacing:0.6px;">${lastSnapshot.phaseLabel}</div>
      <div style="color:#d6dde6;margin-top:3px;">
        STATE: <strong style="color:${stateColor};">${lastSnapshot.statePhase.toUpperCase()}</strong>
        &nbsp;|&nbsp; SNORKEL: <strong>${Math.round(lastSnapshot.snorkelExtend01 * 100)}%</strong> (${lastSnapshot.snorkelTipY.toFixed(2)}m)
        &nbsp;|&nbsp; INFLATION: <strong>${Math.round(lastSnapshot.inflation01 * 100)}%</strong>
      </div>
      <div style="color:#9aa4ae;">
        SPINES: <strong>${Math.round(lastSnapshot.spineExtend01 * 100)}%</strong>
        &nbsp;|&nbsp; LAUNCH DIST: <strong>${lastSnapshot.maxSpineLaunchM.toFixed(2)}m</strong>
        &nbsp;|&nbsp; GLOW: <strong>${Math.round(lastSnapshot.chargeGlow01 * 100)}%</strong>${
          proximityMode
            ? ` &nbsp;|&nbsp; RUNNER: <strong style="color:#18d8c0;">${runnerDistM.toFixed(1)}m</strong> (VOLLEYS: ${liveState.volleyCount})`
            : ''
        }
      </div>
    `;
  }

  const handle: TetherUrchinStudioHandle = {
    setClip(nextClip) {
      proximityMode = false;
      clip = nextClip;
      progress01 = 0;
      syncRunnerPosition();
      applyCurrentFrame();
      refreshUi();
    },
    setProgress(p01) {
      progress01 = Math.max(0, Math.min(1, p01));
      applyCurrentFrame();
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
      const g = PRESETS[preset];
      goalAz = g.az;
      goalElev = g.elev;
      goalDist = g.dist;
      goalTarget.copy(g.target);
      if (instant) {
        syncCamera(1, true);
      }
      refreshUi();
    },
    setSceneRefs(opts) {
      if (opts.water !== undefined && rig.dioramaGroup) rig.dioramaGroup.visible = opts.water;
      if (opts.runner !== undefined) runnerRef.visible = opts.runner;
      if (opts.rings !== undefined) proximityRingsGroup.visible = opts.rings;
      refreshUi();
    },
    setProximityMode(enabled) {
      proximityMode = enabled;
      if (enabled) {
        liveState.phase = 'dormant';
        liveState.phaseTimeSec = 0;
        liveState.phaseProgress01 = 0;
        liveState.justFiredThisStep = false;
        liveState.reemergeOnly = false;
        runnerRef.visible = true;
        proximityRingsGroup.visible = true;
        goalDist = Math.max(goalDist, 14.5);
        goalElev = Math.max(goalElev, 0.34);
        goalTarget.set(2.8, 1.1, 0);
      } else {
        proximityRingsGroup.visible = false;
        const g = PRESETS[activePreset];
        goalAz = g.az;
        goalElev = g.elev;
        goalDist = g.dist;
        goalTarget.copy(g.target);
      }
      syncRunnerPosition();
      applyCurrentFrame();
      refreshUi();
    },
    setRunnerDistance(distM) {
      runnerDistM = Math.max(1.5, Math.min(14.0, distM));
      syncRunnerPosition();
      applyCurrentFrame();
      refreshUi();
    },
    getSnapshot() {
      return {
        ...lastSnapshot,
        playing,
        speed,
        camera: activePreset,
        waterVisible: rig.dioramaGroup?.visible ?? false,
        runnerVisible: runnerRef.visible,
        ringsVisible: proximityRingsGroup.visible,
        proximityMode,
        runnerDistM,
        volleyCount: liveState.volleyCount,
      };
    },
  };
  window.__tetherUrchinStudio = handle;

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

  syncCamera(1, true);
  applyCurrentFrame();
  refreshUi();

  let prevMs = performance.now();
  const loop = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
    prevMs = nowMs;

    if (playing) {
      const scaledDt = dt * speed;
      idleTimeSec += scaledDt;
      if (proximityMode) {
        stepTetherUrchinLiveState(liveState, runnerDistM, scaledDt, idleTimeSec);
      } else {
        const dur = getTetherUrchinClipDuration(clip);
        progress01 = (progress01 + scaledDt / dur) % 1;
      }
      applyCurrentFrame();
      refreshUi();
    }

    syncCamera(dt, false);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
