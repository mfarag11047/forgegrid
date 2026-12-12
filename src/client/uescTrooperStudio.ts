import * as THREE from 'three';
import {
  getUescTrooperClipDuration,
  type UescTrooperAnimClip,
  type UescTrooperAnimSnapshot,
  updateUescTrooperAnimation,
} from './uescTrooperAnim';
import { createUescTrooperMesh } from './uescTrooperMesh';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

export type UescTrooperStudioCameraPreset = 'hero' | 'head' | 'legs' | 'rear';

interface CameraGoal {
  az: number;
  elev: number;
  dist: number;
  target: THREE.Vector3;
}

export interface UescTrooperStudioHandle {
  setClip: (clip: UescTrooperAnimClip) => void;
  setProgress: (progress01: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setCamera: (preset: UescTrooperStudioCameraPreset, instant?: boolean) => void;
  setTargetBearing: (deg: number | null) => void;
  setSceneRefs: (opts: { targetRunner?: boolean }) => void;
  getSnapshot: () => UescTrooperAnimSnapshot & {
    playing: boolean;
    speed: number;
    camera: UescTrooperStudioCameraPreset;
    manualBearingDeg: number | null;
    targetRunnerVisible: boolean;
  };
}

declare global {
  interface Window {
    __uescTrooperStudio?: UescTrooperStudioHandle;
  }
}

const TARGET_ORBIT_RADIUS = 2.65;

/**
 * Mounts a full-viewport 60 FPS Marathon-styled real-time 3D Animation Studio (`?animInspect=uesc_trooper`)
 * for inspecting the UESC Security Trooper (`UESC-02`):
 *  - Red eye-bar engagement ignition + anamorphic lens-flare burst
 *  - Heavy intentional robotic footsteps with ankle/toe articulation & stomp absorption
 *  - Active-attack independent upper-torso rotation tracking an orbiting 1.8m Runner target
 *  - Two-handed shouldered UESC Pulse Carbine burst recoil, hit-flinch stagger & Arc Stun paralysis
 */
export function mountUescTrooperAnimStudio(targetCanvas: HTMLCanvasElement): void {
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
  scene.background = new THREE.Color('#202a38');
  scene.fog = new THREE.Fog('#202a38', 22, 65);

  // Studio 3-point + Marathon crimson/teal rim lighting
  scene.add(new THREE.HemisphereLight('#eef5fc', '#2b3545', 1.45));

  const keyLight = new THREE.DirectionalLight('#ffffff', 2.05);
  keyLight.position.set(5.5, 9.5, 7.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -5;
  keyLight.shadow.camera.right = 5;
  keyLight.shadow.camera.top = 5;
  keyLight.shadow.camera.bottom = -2;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#b9d6f5', 0.78);
  fillLight.position.set(-7, 5.5, 5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#e62e4d', 0.55);
  rimLight.position.set(-4, 5, -7);
  scene.add(rimLight);

  // Studio technical floor & grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 56),
    new THREE.MeshStandardMaterial({ color: '#161e29', roughness: 0.9, metalness: 0.06 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.006;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(24, 24, 0x35465c, 0x202b3a);
  grid.position.y = -0.002;
  scene.add(grid);

  // ---- Hero UESC Security Trooper Rig ----
  const rig = createUescTrooperMesh({ eyeState: 'neutral', castShadows: true });
  scene.add(rig.root);

  // ---- Orbiting 1.8m Target Runner Hologram + Bearing Arc (Visualizes Live Torso Tracking!) ----
  const targetOrbitGroup = new THREE.Group();
  const targetRunner = createRunnerScaleSilhouette();
  targetRunner.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.material = new THREE.MeshStandardMaterial({
        color: '#b8e617',
        emissive: '#6e8c0a',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.45,
        roughness: 0.35,
      });
    }
  });
  targetOrbitGroup.add(targetRunner);

  // Acid-Lime ground targeting ring beneath target runner
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.4, 28),
    new THREE.MeshBasicMaterial({
      color: '#b8e617',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.012;
  targetOrbitGroup.add(targetRing);

  // Bearing laser line on ground from trooper feet to target runner
  const rayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.025, 0),
    new THREE.Vector3(0, 0.025, TARGET_ORBIT_RADIUS),
  ]);
  const rayMat = new THREE.LineBasicMaterial({ color: '#e62e4d', transparent: true, opacity: 0.72 });
  const bearingRay = new THREE.Line(rayGeo, rayMat);
  scene.add(bearingRay);

  // Subtle orbital arc guide on floor (-75°..+75°)
  const arcPts: THREE.Vector3[] = [];
  for (let i = -30; i <= 30; i++) {
    const a = (i / 30) * ((75 * Math.PI) / 180);
    arcPts.push(new THREE.Vector3(Math.sin(a) * TARGET_ORBIT_RADIUS, 0.01, Math.cos(a) * TARGET_ORBIT_RADIUS));
  }
  const orbitArc = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPts),
    new THREE.LineBasicMaterial({ color: '#455a75', transparent: true, opacity: 0.55 })
  );
  scene.add(orbitArc);
  scene.add(targetOrbitGroup);

  // ---- Camera & Interactive Orbit State ----
  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.08, 120);
  const CAMERA_PRESETS: Record<UescTrooperStudioCameraPreset, CameraGoal> = {
    hero: { az: 0.42, elev: 0.2, dist: 5.05, target: new THREE.Vector3(0, 1.05, 0.25) },
    head: { az: 0.36, elev: 0.08, dist: 1.95, target: new THREE.Vector3(0, 1.72, 0.05) },
    legs: { az: 1.05, elev: 0.14, dist: 3.15, target: new THREE.Vector3(0, 0.56, 0.0) },
    rear: { az: 2.75, elev: 0.22, dist: 4.5, target: new THREE.Vector3(0, 1.1, 0.0) },
  };

  let activeCameraPreset: UescTrooperStudioCameraPreset = 'hero';
  let camAz = CAMERA_PRESETS.hero.az;
  let camElev = CAMERA_PRESETS.hero.elev;
  let camDist = CAMERA_PRESETS.hero.dist;
  const camTarget = CAMERA_PRESETS.hero.target.clone();
  let goalAz = camAz;
  let goalElev = camElev;
  let goalDist = camDist;
  const goalTarget = camTarget.clone();

  const updateCameraPos = (): void => {
    const cx = camTarget.x + Math.sin(camAz) * Math.cos(camElev) * camDist;
    const cy = camTarget.y + Math.sin(camElev) * camDist;
    const cz = camTarget.z + Math.cos(camAz) * Math.cos(camElev) * camDist;
    camera.position.set(cx, cy, cz);
    camera.lookAt(camTarget);
  };
  updateCameraPos();

  // Mouse orbit & zoom
  let dragging = false;
  let lastMx = 0;
  let lastMy = 0;
  targetCanvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastMx = e.clientX;
    lastMy = e.clientY;
    targetCanvas.style.cursor = 'grabbing';
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
    targetCanvas.style.cursor = 'grab';
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastMx;
    const dy = e.clientY - lastMy;
    lastMx = e.clientX;
    lastMy = e.clientY;
    goalAz -= dx * 0.008;
    goalElev = Math.max(-0.2, Math.min(1.15, goalElev + dy * 0.006));
  });
  targetCanvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      goalDist = Math.max(1.3, Math.min(11.0, goalDist + e.deltaY * 0.003));
    },
    { passive: false }
  );

  // ---- Playback State ----
  let activeClip: UescTrooperAnimClip = 'full_showcase';
  let playing = true;
  let speed = 1.0;
  let clipTime = 0;
  let manualBearingDeg: number | null = null;
  let targetRunnerVisible = true;
  let lastSnap: UescTrooperAnimSnapshot = updateUescTrooperAnimation(rig, activeClip, 0);

  // ---- Marathon Studio HUD Overlay ----
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font-family:Consolas,monospace;color:#eceff2;z-index:1000;display:flex;flex-direction:column;justify-content:space-between;padding:14px;';

  const topBar = document.createElement('div');
  topBar.style.cssText =
    'pointer-events:auto;display:flex;align-items:center;justify-content:space-between;background:rgba(16,21,29,0.9);border:1px solid rgba(236,239,242,0.16);border-top:3px solid #e62e4d;padding:10px 14px;border-radius:2px;gap:14px;flex-wrap:wrap;';
  topBar.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <span style="background:#e62e4d;color:#f5f8fc;font-weight:900;padding:2px 8px;font-size:12px;letter-spacing:0.8px;">UESC-02</span>
      <div>
        <div style="font-weight:900;font-size:15px;letter-spacing:0.6px;">UESC SECURITY TROOPER // ANIMATION STUDIO</div>
        <div id="ut-phase-label" style="font-size:11px;color:#b8e617;letter-spacing:0.8px;margin-top:2px;">01 // NEUTRAL PERIMETER SCAN</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
      <a href="/?modelInspect=prop:uesc_trooper" style="background:#1c2533;border:1px solid rgba(236,239,242,0.22);color:#eceff2;text-decoration:none;font-size:11px;font-weight:700;padding:5px 9px;">6-PANEL SHEET</a>
      <a href="/" style="background:#1c2533;border:1px solid rgba(236,239,242,0.22);color:#eceff2;text-decoration:none;font-size:11px;font-weight:700;padding:5px 9px;">RETURN TO GAME</a>
    </div>
  `;
  overlay.appendChild(topBar);

  // Live telemetry readout badge (top-right under header)
  const telemBar = document.createElement('div');
  telemBar.style.cssText =
    'align-self:flex-end;background:rgba(16,21,29,0.86);border:1px solid rgba(236,239,242,0.14);border-left:3px solid #15d4b6;padding:8px 12px;font-size:11px;line-height:1.55;min-width:255px;margin-top:8px;';
  telemBar.id = 'ut-telemetry';
  overlay.appendChild(telemBar);

  // Bottom control deck
  const deck = document.createElement('div');
  deck.style.cssText =
    'pointer-events:auto;background:rgba(16,21,29,0.92);border:1px solid rgba(236,239,242,0.16);border-bottom:2px solid #e62e4d;padding:10px 14px;display:flex;flex-direction:column;gap:9px;margin-top:auto;';

  const clipRow = document.createElement('div');
  clipRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
  const clipBtnWrap = document.createElement('div');
  clipBtnWrap.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';

  const CLIPS: Array<{ id: UescTrooperAnimClip; label: string }> = [
    { id: 'full_showcase', label: 'FULL SHOWCASE' },
    { id: 'patrol_idle', label: 'PATROL IDLE' },
    { id: 'heavy_march', label: 'HEAVY MARCH' },
    { id: 'engage_lock', label: 'ENGAGE LOCK' },
    { id: 'attack_track', label: 'ATTACK & TRACK' },
    { id: 'hit_flinch', label: 'HIT FLINCH' },
    { id: 'stun_shock', label: 'STUN SHOCK' },
  ];
  const clipBtns = new Map<UescTrooperAnimClip, HTMLButtonElement>();
  for (const c of CLIPS) {
    const b = document.createElement('button');
    b.textContent = c.label;
    b.style.cssText =
      'background:#1c2533;color:#cfd8e3;border:1px solid rgba(236,239,242,0.2);padding:5px 9px;font-family:Consolas,monospace;font-size:11px;font-weight:700;cursor:pointer;';
    b.onclick = () => api.setClip(c.id);
    clipBtns.set(c.id, b);
    clipBtnWrap.appendChild(b);
  }
  clipRow.appendChild(clipBtnWrap);

  const camBtnWrap = document.createElement('div');
  camBtnWrap.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;';
  const CAMS: Array<{ id: UescTrooperStudioCameraPreset; label: string }> = [
    { id: 'hero', label: 'HERO 3/4' },
    { id: 'head', label: 'HEAD & VISOR' },
    { id: 'legs', label: 'HEAVY LEGS' },
    { id: 'rear', label: 'REAR & PACK' },
  ];
  const camBtns = new Map<UescTrooperStudioCameraPreset, HTMLButtonElement>();
  for (const cm of CAMS) {
    const b = document.createElement('button');
    b.textContent = cm.label;
    b.style.cssText =
      'background:#18202c;color:#9eb0c4;border:1px solid rgba(236,239,242,0.18);padding:5px 8px;font-family:Consolas,monospace;font-size:11px;font-weight:700;cursor:pointer;';
    b.onclick = () => api.setCamera(cm.id);
    camBtns.set(cm.id, b);
    camBtnWrap.appendChild(b);
  }
  clipRow.appendChild(camBtnWrap);
  deck.appendChild(clipRow);

  // Timeline + Bearing Controls Row
  const ctrlRow = document.createElement('div');
  ctrlRow.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:11px;';

  const playBtn = document.createElement('button');
  playBtn.style.cssText =
    'background:#b8e617;color:#111;border:none;padding:5px 11px;font-family:Consolas,monospace;font-size:11px;font-weight:900;cursor:pointer;min-width:74px;';
  playBtn.textContent = 'PAUSE';
  playBtn.onclick = () => api.setPlaying(!playing);
  ctrlRow.appendChild(playBtn);

  const scrubber = document.createElement('input');
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = '1000';
  scrubber.value = '0';
  scrubber.style.cssText = 'flex:1;min-width:160px;accent-color:#e62e4d;cursor:pointer;';
  scrubber.oninput = () => {
    playing = false;
    api.setProgress(Number(scrubber.value) / 1000);
  };
  ctrlRow.appendChild(scrubber);

  const speedWrap = document.createElement('div');
  speedWrap.style.cssText = 'display:flex;gap:4px;';
  const speedBtns = new Map<number, HTMLButtonElement>();
  for (const sp of [0.25, 0.5, 1, 1.5]) {
    const sb = document.createElement('button');
    sb.textContent = `${sp}x`;
    sb.style.cssText =
      'background:#1c2533;color:#cfd8e3;border:1px solid rgba(236,239,242,0.2);padding:4px 7px;font-family:Consolas,monospace;font-size:11px;cursor:pointer;';
    sb.onclick = () => api.setSpeed(sp);
    speedBtns.set(sp, sb);
    speedWrap.appendChild(sb);
  }
  ctrlRow.appendChild(speedWrap);

  // Target Bearing Manual Slider + Auto Toggle
  const bearingLabel = document.createElement('span');
  bearingLabel.style.cssText = 'color:#9eb0c4;margin-left:6px;';
  bearingLabel.textContent = 'TARGET BEARING:';
  ctrlRow.appendChild(bearingLabel);

  const bearingSlider = document.createElement('input');
  bearingSlider.type = 'range';
  bearingSlider.min = '-75';
  bearingSlider.max = '75';
  bearingSlider.value = '0';
  bearingSlider.style.cssText = 'width:115px;accent-color:#b8e617;cursor:pointer;';
  bearingSlider.oninput = () => {
    api.setTargetBearing(Number(bearingSlider.value));
  };
  ctrlRow.appendChild(bearingSlider);

  const autoOrbitBtn = document.createElement('button');
  autoOrbitBtn.textContent = 'AUTO ORBIT';
  autoOrbitBtn.style.cssText =
    'background:#15d4b6;color:#111;border:none;padding:4px 8px;font-family:Consolas,monospace;font-size:11px;font-weight:900;cursor:pointer;';
  autoOrbitBtn.onclick = () => api.setTargetBearing(null);
  ctrlRow.appendChild(autoOrbitBtn);

  const runnerToggleBtn = document.createElement('button');
  runnerToggleBtn.textContent = 'TARGET RUNNER: ON';
  runnerToggleBtn.style.cssText =
    'background:#1c2533;color:#b8e617;border:1px solid #b8e617;padding:4px 8px;font-family:Consolas,monospace;font-size:11px;font-weight:700;cursor:pointer;';
  runnerToggleBtn.onclick = () => api.setSceneRefs({ targetRunner: !targetRunnerVisible });
  ctrlRow.appendChild(runnerToggleBtn);

  deck.appendChild(ctrlRow);
  overlay.appendChild(deck);
  document.body.appendChild(overlay);

  const phaseEl = document.getElementById('ut-phase-label');

  const refreshButtons = (): void => {
    for (const [id, b] of clipBtns.entries()) {
      const act = id === activeClip;
      b.style.background = act ? '#e62e4d' : '#1c2533';
      b.style.color = act ? '#ffffff' : '#cfd8e3';
      b.style.borderColor = act ? '#ff5575' : 'rgba(236,239,242,0.2)';
    }
    for (const [id, b] of camBtns.entries()) {
      const act = id === activeCameraPreset;
      b.style.background = act ? '#15d4b6' : '#18202c';
      b.style.color = act ? '#0e131b' : '#9eb0c4';
    }
    for (const [sp, b] of speedBtns.entries()) {
      const act = Math.abs(sp - speed) < 0.01;
      b.style.background = act ? '#b8e617' : '#1c2533';
      b.style.color = act ? '#111' : '#cfd8e3';
    }
    playBtn.textContent = playing ? 'PAUSE' : 'PLAY';
    playBtn.style.background = playing ? '#b8e617' : '#f97316';
    autoOrbitBtn.style.background = manualBearingDeg === null ? '#15d4b6' : '#1c2533';
    autoOrbitBtn.style.color = manualBearingDeg === null ? '#111' : '#9eb0c4';
    runnerToggleBtn.textContent = `TARGET RUNNER: ${targetRunnerVisible ? 'ON' : 'OFF'}`;
    runnerToggleBtn.style.color = targetRunnerVisible ? '#b8e617' : '#7f90a3';
    runnerToggleBtn.style.borderColor = targetRunnerVisible ? '#b8e617' : 'rgba(236,239,242,0.2)';
  };

  const applyFrame = (): void => {
    lastSnap = updateUescTrooperAnimation(rig, activeClip, clipTime, {
      overrideTargetBearingDeg: manualBearingDeg,
    });

    // Position orbiting 1.8m Target Runner hologram cleanly at active target bearing!
    const showTarget =
      targetRunnerVisible &&
      (activeClip === 'attack_track' ||
        activeClip === 'engage_lock' ||
        activeClip === 'full_showcase' ||
        manualBearingDeg !== null);
    targetOrbitGroup.visible = showTarget;
    bearingRay.visible = showTarget;
    orbitArc.visible = showTarget;

    if (showTarget) {
      const bearingRad = (lastSnap.targetBearingDeg * Math.PI) / 180;
      const tx = Math.sin(bearingRad) * TARGET_ORBIT_RADIUS;
      const tz = Math.cos(bearingRad) * TARGET_ORBIT_RADIUS;
      targetOrbitGroup.position.set(tx, 0, tz);
      targetOrbitGroup.rotation.y = bearingRad + Math.PI;
      const posAttr = bearingRay.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(1, tx, 0.025, tz);
      posAttr.needsUpdate = true;
      rayMat.color.set(lastSnap.eyeState === 'combat_flare' ? '#e62e4d' : '#b8e617');
    }

    scrubber.value = String(Math.round(lastSnap.progress01 * 1000));
    if (manualBearingDeg === null) {
      bearingSlider.value = String(Math.round(lastSnap.targetBearingDeg));
    }
    if (phaseEl) phaseEl.textContent = lastSnap.phaseLabel;

    const eyeColor =
      lastSnap.eyeState === 'combat_flare' || lastSnap.eyeState === 'combat'
        ? '#ff335c'
        : lastSnap.eyeState === 'suspicious'
          ? '#ffe11a'
          : lastSnap.eyeState === 'stunned'
            ? '#c084fc'
            : '#f0f5fa';
    telemBar.innerHTML = `
      <div>EYE LIGHT BAR: <strong style="color:${eyeColor};">${lastSnap.eyeState.toUpperCase()}</strong></div>
      <div>TORSO SWIVEL: <strong style="color:#15d4b6;">${lastSnap.torsoYawDeg.toFixed(1)}°</strong> | HEAD: <strong>${lastSnap.headYawDeg.toFixed(1)}°</strong></div>
      <div>TARGET BEARING: <strong style="color:#b8e617;">${lastSnap.targetBearingDeg.toFixed(1)}°</strong></div>
      <div>GAIT: <strong>${(lastSnap.gaitBlend * 100).toFixed(0)}%</strong> | STOMP: <strong>${(lastSnap.stompImpact01 * 100).toFixed(0)}%</strong> | RECOIL: <strong>${(lastSnap.recoil01 * 100).toFixed(0)}%</strong></div>
    `;
  };

  const api: UescTrooperStudioHandle = {
    setClip(clip) {
      activeClip = clip;
      clipTime = 0;
      refreshButtons();
      applyFrame();
    },
    setProgress(progress01) {
      const clamped = Math.max(0, Math.min(1, progress01));
      clipTime = clamped * getUescTrooperClipDuration(activeClip);
      applyFrame();
      renderer.render(scene, camera);
    },
    setPlaying(p) {
      playing = p;
      refreshButtons();
    },
    setSpeed(s) {
      speed = Math.max(0.1, Math.min(3, s));
      refreshButtons();
    },
    setCamera(preset, instant = false) {
      activeCameraPreset = preset;
      const g = CAMERA_PRESETS[preset];
      goalAz = g.az;
      goalElev = g.elev;
      goalDist = g.dist;
      goalTarget.copy(g.target);
      if (instant) {
        camAz = goalAz;
        camElev = goalElev;
        camDist = goalDist;
        camTarget.copy(goalTarget);
        updateCameraPos();
        renderer.render(scene, camera);
      }
      refreshButtons();
    },
    setTargetBearing(deg) {
      manualBearingDeg = deg === null ? null : Math.max(-85, Math.min(85, deg));
      if (manualBearingDeg !== null) {
        bearingSlider.value = String(Math.round(manualBearingDeg));
      }
      refreshButtons();
      applyFrame();
      renderer.render(scene, camera);
    },
    setSceneRefs(opts) {
      if (opts.targetRunner !== undefined) targetRunnerVisible = opts.targetRunner;
      refreshButtons();
      applyFrame();
      renderer.render(scene, camera);
    },
    getSnapshot() {
      return {
        ...lastSnap,
        playing,
        speed,
        camera: activeCameraPreset,
        manualBearingDeg,
        targetRunnerVisible,
      };
    },
  };
  window.__uescTrooperStudio = api;

  refreshButtons();
  applyFrame();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  let prevTs = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
    prevTs = now;

    if (playing) {
      const dur = getUescTrooperClipDuration(activeClip);
      clipTime = (clipTime + dt * speed) % dur;
      applyFrame();
    }

    const camAlpha = 1 - Math.exp(-8.5 * dt);
    camAz += (goalAz - camAz) * camAlpha;
    camElev += (goalElev - camElev) * camAlpha;
    camDist += (goalDist - camDist) * camAlpha;
    camTarget.lerp(goalTarget, camAlpha);
    updateCameraPos();

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
