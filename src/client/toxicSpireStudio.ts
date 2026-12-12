import * as THREE from 'three';
import {
  getToxicSpireClipDuration,
  type ToxicSpireAnimClip,
  type ToxicSpireAnimSnapshot,
  updateToxicSpireAnimation,
} from './toxicSpireAnim';
import {
  createToxicSpireMesh,
  type ToxicSpireBiomeVariant,
  type ToxicSpireRig,
} from './toxicSpireMesh';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

export type ToxicSpireStudioCameraPreset = 'hero' | 'head' | 'sacs' | 'top';

interface CameraGoal {
  az: number;
  elev: number;
  dist: number;
  target: THREE.Vector3;
}

export interface ToxicSpireStudioHandle {
  setClip: (clip: ToxicSpireAnimClip) => void;
  setProgress: (progress01: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setCamera: (preset: ToxicSpireStudioCameraPreset, instant?: boolean) => void;
  setSceneRefs: (opts: { gas?: boolean; runner?: boolean }) => void;
  setVariant: (variant: ToxicSpireBiomeVariant) => void;
  getSnapshot: () => ToxicSpireAnimSnapshot & {
    playing: boolean;
    speed: number;
    camera: ToxicSpireStudioCameraPreset;
    variant: ToxicSpireBiomeVariant;
    gasVisible: boolean;
    runnerVisible: boolean;
  };
}

declare global {
  interface Window {
    __toxicSpireStudio?: ToxicSpireStudioHandle;
  }
}

/**
 * Mounts a full-viewport 60 FPS Marathon-styled real-time 3D Animation Studio (`?animInspect=toxic_spire`)
 * for inspecting the Toxic Spore-Chimney (`BIO-09` // Miasma Fungal Spire):
 *  - Dormant living respiration & gentle head sway
 *  - Proximity-triggered green spore-sac pressure expansion & organic 5-petal anemone opening
 *  - Continuous rhythmic peristaltic gas-pumping & billowing chartreuse spore eruption
 *  - Threat-cleared cooldown deflation & smooth bud resealing
 */
export function mountToxicSpireAnimStudio(targetCanvas: HTMLCanvasElement): void {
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
  scene.fog = new THREE.Fog('#2c3540', 30, 84);

  // Studio 3-point + Acid-Lime rim lighting matching ?modelInspect=prop:toxic_spire
  const hemi = new THREE.HemisphereLight('#f2f6fb', '#353e4a', 1.38);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff6e8', 2.05);
  keyLight.position.set(9, 15, 11);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 42;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 9;
  keyLight.shadow.camera.bottom = -4;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#bfd8f4', 0.72);
  fillLight.position.set(-10, 9, 7);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#b8e617', 0.62);
  rimLight.position.set(-5, 8, -11);
  scene.add(rimLight);

  // Studio floor & Marathon technical reference grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 72),
    new THREE.MeshStandardMaterial({ color: '#1b232e', roughness: 0.9, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.055;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(32, 32, 0x3b4d60, 0x24303e);
  grid.position.y = -0.05;
  scene.add(grid);

  // Toggleable 1.8m Marathon Runner scale silhouette standing cleanly beside the sprawling roots
  const runnerRef = createRunnerScaleSilhouette();
  runnerRef.position.set(2.48, 0.0, 0.25);
  runnerRef.visible = true;
  scene.add(runnerRef);

  // Live animated Toxic Spore-Chimney rig (rebuildable across all 5 biome variants, supports ?variant=fungal_mycelium)
  const rawVariant = new URLSearchParams(window.location.search).get('variant');
  let activeVariant: ToxicSpireBiomeVariant =
    rawVariant === 'basalt' ||
    rawVariant === 'desert' ||
    rawVariant === 'crater' ||
    rawVariant === 'fungal_mycelium'
      ? rawVariant
      : 'marsh';
  rimLight.color.set(activeVariant === 'fungal_mycelium' ? '#e62e4d' : '#b8e617');
  let showGasPlume = true;
  let rig: ToxicSpireRig = createToxicSpireMesh({
    pose: 'dormant',
    variant: activeVariant,
    includeGroundPatch: true,
    includeScaleRunner: false,
    showGasPlume: true,
    castShadows: true,
  });
  scene.add(rig.root);

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.08, 140);

  // Camera orbit presets tailored to the 5.6m fungal chimney, crown anemone petals & trunk spore sacs
  const PRESETS: Record<ToxicSpireStudioCameraPreset, CameraGoal> = {
    hero: { az: 0.42, elev: 0.22, dist: 12.2, target: new THREE.Vector3(0.2, 2.95, 0.0) },
    head: { az: 0.32, elev: 0.42, dist: 4.15, target: new THREE.Vector3(0.04, 4.72, 0.02) },
    sacs: { az: 0.88, elev: 0.08, dist: 3.55, target: new THREE.Vector3(0.08, 2.25, 0.14) },
    top: { az: 0.0, elev: 1.44, dist: 9.2, target: new THREE.Vector3(0.04, 3.2, 0.02) },
  };

  let activePreset: ToxicSpireStudioCameraPreset = 'hero';
  let curAz = PRESETS.hero.az;
  let curElev = PRESETS.hero.elev;
  let curDist = PRESETS.hero.dist;
  const curTarget = PRESETS.hero.target.clone();
  let goalAz = curAz;
  let goalElev = curElev;
  let goalDist = curDist;
  const goalTarget = curTarget.clone();

  // Playback state
  let clip: ToxicSpireAnimClip = 'full_showcase';
  let progress01 = 0;
  let playing = true;
  let speed = 1.0;
  let idleTimeSec = 0;
  let lastSnapshot: ToxicSpireAnimSnapshot = updateToxicSpireAnimation(
    rig,
    clip,
    0,
    0,
    showGasPlume
  );

  function syncCamera(dt: number, instant = false): void {
    const alpha = instant ? 1 : Math.min(1, dt * 7.5);
    curAz += (goalAz - curAz) * alpha;
    curElev += (goalElev - curElev) * alpha;
    curDist += (goalDist - curDist) * alpha;
    curTarget.lerp(goalTarget, alpha);

    const cosE = Math.cos(curElev);
    camera.position.set(
      curTarget.x + Math.sin(curAz) * cosE * curDist,
      Math.max(0.22, curTarget.y + Math.sin(curElev) * curDist),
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
      goalDist = Math.max(2.0, Math.min(26, goalDist * (1 + Math.sign(e.deltaY) * 0.09)));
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
      <span style="background:#b8e617;color:#111;font-weight:900;padding:2px 8px;font-size:12px;letter-spacing:1px;">BIO-09</span>
      <strong style="font-size:15px;letter-spacing:0.8px;">TOXIC SPORE-CHIMNEY // ANIMATION STUDIO</strong>
      <span style="color:#9aa4ae;font-size:11px;">DRAG ORBIT • SCROLL ZOOM • SPACE PLAY/PAUSE</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px;">
      <a href="/?modelInspect=prop:toxic_spire" style="color:#14181f;background:#18d8c0;text-decoration:none;font-weight:800;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">6-PANEL SHEET</a>
      <a href="/" style="color:#eceff2;background:#262e39;border:1px solid rgba(236,239,242,0.25);text-decoration:none;font-weight:700;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">RETURN TO GAME</a>
    </div>
  `;
  overlay.appendChild(topBar);

  // Live xenobotany telemetry badge (top-left beneath header)
  const telemetry = document.createElement('div');
  telemetry.style.cssText =
    'align-self:flex-start;margin-top:10px;background:rgba(16,21,28,0.84);border-left:3px solid #b8e617;border-right:1px solid rgba(236,239,242,0.12);border-top:1px solid rgba(236,239,242,0.12);border-bottom:1px solid rgba(236,239,242,0.12);padding:8px 12px;font-size:11px;line-height:1.55;min-width:440px;';
  overlay.appendChild(telemetry);

  // Bottom dock: Clips, Camera Presets, Playback, Scrubber, Scene Toggles & Biome Variants
  const dock = document.createElement('div');
  dock.style.cssText =
    'background:rgba(16,21,28,0.92);border:1px solid rgba(236,239,242,0.18);border-top:2px solid #b8e617;padding:10px 14px;display:flex;flex-direction:column;gap:9px;pointer-events:auto;';

  const styleBtn = (btn: HTMLButtonElement, active: boolean, accent = '#b8e617') => {
    btn.style.cssText = active
      ? `background:${accent};color:#111;border:1px solid ${accent};font-family:Consolas,monospace;font-weight:900;font-size:11px;padding:5px 10px;cursor:pointer;letter-spacing:0.5px;`
      : 'background:#1e2530;color:#dce2e8;border:1px solid rgba(236,239,242,0.22);font-family:Consolas,monospace;font-weight:700;font-size:11px;padding:5px 10px;cursor:pointer;letter-spacing:0.5px;';
  };

  const row1 = document.createElement('div');
  row1.style.cssText =
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;';

  const clipGroup = document.createElement('div');
  clipGroup.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';
  const clipDefs: Array<{ id: ToxicSpireAnimClip; label: string }> = [
    { id: 'full_showcase', label: 'FULL SHOWCASE' },
    { id: 'dormant_idle', label: 'DORMANT IDLE' },
    { id: 'trigger_open', label: 'TRIGGER OPEN' },
    { id: 'active_vent', label: 'ACTIVE VENT' },
    { id: 'vent_close', label: 'VENT CLOSE' },
  ];
  const clipButtons = new Map<ToxicSpireAnimClip, HTMLButtonElement>();
  for (const cd of clipDefs) {
    const b = document.createElement('button');
    b.textContent = cd.label;
    b.onclick = () => setClip(cd.id);
    clipButtons.set(cd.id, b);
    clipGroup.appendChild(b);
  }
  row1.appendChild(clipGroup);

  const camGroup = document.createElement('div');
  camGroup.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';
  const camDefs: Array<{ id: ToxicSpireStudioCameraPreset; label: string }> = [
    { id: 'hero', label: 'CAM: HERO 3/4' },
    { id: 'head', label: 'CAM: CROWN HEAD' },
    { id: 'sacs', label: 'CAM: SPORE SACS' },
    { id: 'top', label: 'CAM: TOP-DOWN' },
  ];
  const camButtons = new Map<ToxicSpireStudioCameraPreset, HTMLButtonElement>();
  for (const cm of camDefs) {
    const b = document.createElement('button');
    b.textContent = cm.label;
    b.onclick = () => setCamera(cm.id, false);
    camButtons.set(cm.id, b);
    camGroup.appendChild(b);
  }
  row1.appendChild(camGroup);
  dock.appendChild(row1);

  const row2 = document.createElement('div');
  row2.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';

  const isLoopingClip = (c: ToxicSpireAnimClip) =>
    c === 'full_showcase' || c === 'dormant_idle' || c === 'active_vent';

  const playBtn = document.createElement('button');
  playBtn.onclick = () => {
    if (!playing && progress01 >= 0.999 && !isLoopingClip(clip)) {
      progress01 = 0;
    }
    playing = !playing;
    refreshUi();
  };
  row2.appendChild(playBtn);

  const replayBtn = document.createElement('button');
  replayBtn.textContent = '↺ REPLAY';
  styleBtn(replayBtn, false);
  replayBtn.onclick = () => {
    progress01 = 0;
    playing = true;
    applyFrame();
    refreshUi();
  };
  row2.appendChild(replayBtn);

  const speedButtons = new Map<number, HTMLButtonElement>();
  for (const sp of [0.25, 0.5, 1.0]) {
    const sb = document.createElement('button');
    sb.textContent = `${sp}×`;
    sb.onclick = () => {
      speed = sp;
      refreshUi();
    };
    speedButtons.set(sp, sb);
    row2.appendChild(sb);
  }

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '1000';
  slider.value = '0';
  slider.style.cssText = 'flex:1;min-width:150px;accent-color:#b8e617;cursor:pointer;';
  slider.oninput = () => {
    playing = false;
    progress01 = Number(slider.value) / 1000;
    applyFrame();
    refreshUi();
  };
  row2.appendChild(slider);

  const pctLbl = document.createElement('span');
  pctLbl.style.cssText =
    'font-size:12px;font-weight:900;color:#b8e617;min-width:42px;text-align:right;';
  row2.appendChild(pctLbl);

  const gasToggle = document.createElement('button');
  gasToggle.textContent = 'GAS PLUME';
  gasToggle.onclick = () => {
    showGasPlume = !showGasPlume;
    applyFrame();
    refreshUi();
  };
  row2.appendChild(gasToggle);

  const runnerToggle = document.createElement('button');
  runnerToggle.textContent = '1.8M RUNNER';
  runnerToggle.onclick = () => {
    runnerRef.visible = !runnerRef.visible;
    refreshUi();
  };
  row2.appendChild(runnerToggle);

  const variantButtons = new Map<ToxicSpireBiomeVariant, HTMLButtonElement>();
  const variantDefs: Array<{ id: ToxicSpireBiomeVariant; label: string }> = [
    { id: 'marsh', label: 'MARSH' },
    { id: 'basalt', label: 'BASALT' },
    { id: 'desert', label: 'DESERT' },
    { id: 'crater', label: 'CRATER' },
    { id: 'fungal_mycelium', label: 'FUNGAL RED' },
  ];
  for (const vd of variantDefs) {
    const vb = document.createElement('button');
    vb.textContent = vd.label;
    vb.onclick = () => setVariant(vd.id);
    variantButtons.set(vd.id, vb);
    row2.appendChild(vb);
  }

  dock.appendChild(row2);
  overlay.appendChild(dock);
  document.body.appendChild(overlay);

  function setClip(nextClip: ToxicSpireAnimClip): void {
    clip = nextClip;
    progress01 = 0;
    playing = true;
    applyFrame();
    refreshUi();
  }

  function setCamera(preset: ToxicSpireStudioCameraPreset, instant = false): void {
    activePreset = preset;
    const p = PRESETS[preset];
    goalAz = p.az;
    goalElev = p.elev;
    goalDist = p.dist;
    goalTarget.copy(p.target);
    if (instant) {
      syncCamera(0, true);
      renderer.render(scene, camera);
    }
    refreshUi();
  }

  function setVariant(nextVariant: ToxicSpireBiomeVariant): void {
    if (nextVariant === activeVariant) return;
    activeVariant = nextVariant;
    rimLight.color.set(activeVariant === 'fungal_mycelium' ? '#e62e4d' : '#b8e617');
    scene.remove(rig.root);
    rig = createToxicSpireMesh({
      pose: 'dormant',
      variant: activeVariant,
      includeGroundPatch: true,
      includeScaleRunner: false,
      showGasPlume,
      castShadows: true,
    });
    scene.add(rig.root);
    applyFrame();
    renderer.render(scene, camera);
    refreshUi();
  }

  function applyFrame(): void {
    lastSnapshot = updateToxicSpireAnimation(rig, clip, progress01, idleTimeSec, showGasPlume);
  }

  function refreshUi(): void {
    for (const [id, btn] of clipButtons) styleBtn(btn, clip === id, '#b8e617');
    for (const [id, btn] of camButtons) styleBtn(btn, activePreset === id, '#18d8c0');
    for (const [sp, btn] of speedButtons) styleBtn(btn, Math.abs(speed - sp) < 0.01, '#ff6a13');
    for (const [vid, btn] of variantButtons) styleBtn(btn, activeVariant === vid, '#e4724a');
    styleBtn(playBtn, playing, '#b8e617');
    playBtn.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
    styleBtn(gasToggle, showGasPlume, '#b8e617');
    styleBtn(runnerToggle, runnerRef.visible, '#18d8c0');

    slider.value = String(Math.round(progress01 * 1000));
    pctLbl.textContent = `${Math.round(progress01 * 100)}%`;

    const dur = getToxicSpireClipDuration(clip);
    const curSec = progress01 * dur;
    const bloomPct = Math.round(lastSnapshot.bloom01 * 100);
    const sacMinPct = Math.round(lastSnapshot.minSacInflate * 100);
    const sacMaxPct = Math.round(lastSnapshot.maxSacInflate * 100);
    const gasPct = Math.round(lastSnapshot.gasIntensity01 * 100);
    const ventColor = lastSnapshot.ventingActive ? '#b8e617' : '#9aa4ae';

    telemetry.innerHTML = `
      <div style="color:#b8e617;font-weight:900;letter-spacing:0.6px;">${lastSnapshot.phaseLabel}</div>
      <div style="color:#cfd7df;">
        CLIP: <strong>${clip.toUpperCase()}</strong> (${curSec.toFixed(2)}s / ${dur.toFixed(2)}s) &nbsp;|&nbsp;
        CROWN BLOOM: <strong>${bloomPct}%</strong> &nbsp;|&nbsp;
        SPORE SACS: <strong style="color:#b8e617">${sacMinPct}%–${sacMaxPct}%</strong> &nbsp;|&nbsp;
        GAS VENT: <strong style="color:${ventColor}">${gasPct}%</strong> &nbsp;|&nbsp;
        GLOW: <strong>${lastSnapshot.glowIntensity.toFixed(2)}×</strong>
      </div>
    `;
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!playing && progress01 >= 0.999 && !isLoopingClip(clip)) {
        progress01 = 0;
      }
      playing = !playing;
      refreshUi();
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // Expose deterministic inspection API for automated keyframe verification & QA
  window.__toxicSpireStudio = {
    setClip: (nextClip) => {
      clip = nextClip;
      progress01 = 0;
      applyFrame();
      syncCamera(0, true);
      renderer.render(scene, camera);
      refreshUi();
    },
    setProgress: (p01) => {
      progress01 = Math.max(0, Math.min(1, p01));
      idleTimeSec = 0;
      applyFrame();
      syncCamera(0, true);
      renderer.render(scene, camera);
      refreshUi();
    },
    setPlaying: (flag) => {
      playing = flag;
      refreshUi();
    },
    setSpeed: (s) => {
      speed = Math.max(0.05, Math.min(4, s));
      refreshUi();
    },
    setCamera: (preset, instant = true) => {
      setCamera(preset, instant);
    },
    setSceneRefs: (opts) => {
      if (opts.gas !== undefined) showGasPlume = opts.gas;
      if (opts.runner !== undefined) runnerRef.visible = opts.runner;
      applyFrame();
      renderer.render(scene, camera);
      refreshUi();
    },
    setVariant: (variant) => {
      setVariant(variant);
    },
    getSnapshot: () => ({
      ...lastSnapshot,
      playing,
      speed,
      camera: activePreset,
      variant: activeVariant,
      gasVisible: showGasPlume,
      runnerVisible: runnerRef.visible,
    }),
  };

  syncCamera(0, true);
  applyFrame();
  refreshUi();

  let prevMs = performance.now();
  const tick = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
    prevMs = nowMs;

    if (playing) {
      idleTimeSec += dt * speed;
      const dur = getToxicSpireClipDuration(clip);
      progress01 += (dt * speed) / dur;
      if (isLoopingClip(clip)) {
        progress01 = progress01 % 1.0;
      } else if (progress01 >= 1.0) {
        progress01 = 1.0;
      }
      lastSnapshot = updateToxicSpireAnimation(rig, clip, progress01, idleTimeSec, showGasPlume);
      refreshUi();
    }

    syncCamera(dt, false);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
