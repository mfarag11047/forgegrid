import * as THREE from 'three';
import {
  getUescHeavyClipDuration,
  type UescHeavyAnimClip,
  type UescHeavyAnimSnapshot,
  updateUescHeavyTrooperAnimation,
} from './uescHeavyTrooperAnim';
import { createUescHeavyTrooperMesh } from './uescHeavyTrooperMesh';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

export type UescHeavyStudioCameraPreset = 'hero' | 'shield' | 'legs' | 'rear';

interface CameraGoal {
  az: number;
  elev: number;
  dist: number;
  target: THREE.Vector3;
}

export interface UescHeavyStudioHandle {
  setClip: (clip: UescHeavyAnimClip) => void;
  setProgress: (progress01: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setCamera: (preset: UescHeavyStudioCameraPreset, instant?: boolean) => void;
  setTargetBearing: (deg: number | null) => void;
  setShieldHealth: (health01: number | null) => void;
  setMarchWithShield: (enabled: boolean) => void;
  setSceneRefs: (opts: { targetRunner?: boolean }) => void;
  getSnapshot: () => UescHeavyAnimSnapshot & {
    playing: boolean;
    speed: number;
    camera: UescHeavyStudioCameraPreset;
    manualBearingDeg: number | null;
    manualShieldHealth01: number | null;
    marchWithShield: boolean;
    targetRunnerVisible: boolean;
  };
}

declare global {
  interface Window {
    __uescHeavyTrooperStudio?: UescHeavyStudioHandle;
  }
}

const TARGET_ORBIT_RADIUS = 3.15;

/**
 * Mounts a full-viewport 60 FPS Marathon-styled real-time 3D Animation Studio (`?animInspect=uesc_heavy_trooper`)
 * for inspecting the UESC Heavy Shield Trooper (`UESC-HVY`):
 *  - Sequential engage choreography: Left arm raises in front -> Hard-light flat thick shield deploys ->
 *    Right hand threads carbine barrel cleanly through the U-notch gun slot
 *  - Live shield damage color progression: Cobalt Blue (100%) -> Electric Magenta (50%) -> Signal Crimson Red (12%) -> Shatter (0%)
 *  - Slower, heavier dreadnought footsteps (`1.0 s/step` vs `0.65 s/step` on base `UESC-02`) with deep stomp dip & 4-fin rebound
 *  - Independent torso + shield + carbine turret tracking against an orbiting 1.8m Runner hologram
 */
export function mountUescHeavyTrooperAnimStudio(targetCanvas: HTMLCanvasElement): void {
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
  scene.fog = new THREE.Fog('#202a38', 24, 72);

  // Studio 3-point + Marathon crimson rim lighting
  scene.add(new THREE.HemisphereLight('#eef5fc', '#2b3545', 1.45));

  const keyLight = new THREE.DirectionalLight('#ffffff', 2.05);
  keyLight.position.set(5.5, 9.8, 7.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.camera.left = -5.5;
  keyLight.shadow.camera.right = 5.5;
  keyLight.shadow.camera.top = 5.5;
  keyLight.shadow.camera.bottom = -2;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#b9d6f5', 0.78);
  fillLight.position.set(-7.5, 5.5, 5.2);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#e62e4d', 0.55);
  rimLight.position.set(-4, 5.2, -7.2);
  scene.add(rimLight);

  // Studio floor & technical grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: '#161e29', roughness: 0.9, metalness: 0.06 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.006;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(26, 26, 0x35465c, 0x202b3a);
  grid.position.y = -0.002;
  scene.add(grid);

  // ---- Hero UESC Heavy Shield Trooper Rig ----
  const rig = createUescHeavyTrooperMesh({ eyeState: 'neutral', pose: 'stowed', shieldDeployed: false, castShadows: true });
  scene.add(rig.root);

  // ---- Orbiting 1.8m Target Runner Hologram + Bearing Ray ----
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

  const rayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.025, 0),
    new THREE.Vector3(0, 0.025, TARGET_ORBIT_RADIUS),
  ]);
  const rayMat = new THREE.LineBasicMaterial({ color: '#e62e4d', transparent: true, opacity: 0.72 });
  const bearingRay = new THREE.Line(rayGeo, rayMat);
  scene.add(bearingRay);

  const arcPts: THREE.Vector3[] = [];
  for (let i = -30; i <= 30; i++) {
    const a = (i / 30) * ((70 * Math.PI) / 180);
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
  const CAMERA_PRESETS: Record<UescHeavyStudioCameraPreset, CameraGoal> = {
    hero: { az: -0.34, elev: 0.18, dist: 5.75, target: new THREE.Vector3(0.05, 1.18, 0.25) },
    shield: { az: 0.56, elev: 0.14, dist: 2.95, target: new THREE.Vector3(0.0, 1.48, 0.35) },
    legs: { az: 0.96, elev: 0.14, dist: 3.65, target: new THREE.Vector3(0.0, 0.62, 0.0) },
    rear: { az: 2.75, elev: 0.22, dist: 5.1, target: new THREE.Vector3(0.0, 1.25, 0.0) },
  };

  let activeCameraPreset: UescHeavyStudioCameraPreset = 'hero';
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
      goalDist = Math.max(1.5, Math.min(12.0, goalDist + e.deltaY * 0.003));
    },
    { passive: false }
  );

  // ---- Playback & Override State ----
  let activeClip: UescHeavyAnimClip = 'full_showcase';
  let playing = true;
  let speed = 1.0;
  let clipTime = 0;
  let manualBearingDeg: number | null = null;
  let manualShieldHealth01: number | null = null;
  let marchWithShield = true;
  let targetRunnerVisible = true;
  let lastSnap: UescHeavyAnimSnapshot = updateUescHeavyTrooperAnimation(rig, activeClip, 0);

  // ---- Marathon Studio HUD Overlay ----
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font-family:Consolas,monospace;color:#eceff2;z-index:1000;display:flex;flex-direction:column;justify-content:space-between;padding:14px;';

  const topBar = document.createElement('div');
  topBar.style.cssText =
    'pointer-events:auto;display:flex;align-items:center;justify-content:space-between;background:rgba(16,21,29,0.92);border:1px solid rgba(236,239,242,0.16);border-top:3px solid #e62e4d;padding:10px 14px;border-radius:2px;gap:14px;flex-wrap:wrap;';
  topBar.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <span style="background:#e62e4d;color:#f5f8fc;font-weight:900;padding:2px 8px;font-size:12px;letter-spacing:0.8px;">UESC-HVY</span>
      <div>
        <div style="font-weight:900;font-size:15px;letter-spacing:0.6px;">UESC HEAVY SHIELD TROOPER // ANIMATION STUDIO</div>
        <div id="uh-phase-label" style="font-size:11px;color:#b8e617;letter-spacing:0.8px;margin-top:2px;">01 // NEUTRAL PERIMETER SCAN</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
      <span id="uh-shield-badge" style="font-size:11px;font-weight:900;padding:3px 9px;border-radius:2px;background:#1e3a5f;color:#93c5fd;border:1px solid #3b82f6;letter-spacing:0.7px;">SHIELD: OFFLINE</span>
      <span id="uh-telemetry" style="font-size:11px;color:#9aa4ae;">TORSO 0° • ARM 0% • DEPLOY 0%</span>
      <a href="/?modelInspect=prop:uesc_heavy_trooper" style="background:#1c2430;color:#eceff2;border:1px solid rgba(236,239,242,0.22);text-decoration:none;font-size:11px;padding:4px 9px;font-weight:700;">6-PANEL SHEET</a>
      <a href="/" style="background:#1c2430;color:#b8e617;border:1px solid rgba(184,230,23,0.4);text-decoration:none;font-size:11px;padding:4px 9px;font-weight:700;">BACK TO GAME</a>
    </div>
  `;
  overlay.appendChild(topBar);

  const bottomPanel = document.createElement('div');
  bottomPanel.style.cssText =
    'pointer-events:auto;background:rgba(16,21,29,0.92);border:1px solid rgba(236,239,242,0.16);border-bottom:2px solid #e62e4d;padding:10px 14px;border-radius:2px;display:flex;flex-direction:column;gap:9px;';

  const clipMeta: Array<{ id: UescHeavyAnimClip; label: string }> = [
    { id: 'full_showcase', label: '00 FULL SHOWCASE' },
    { id: 'patrol_idle', label: '01 PATROL IDLE' },
    { id: 'engage_deploy', label: '02 ARM -> SHIELD DEPLOY' },
    { id: 'dreadnought_march', label: '03 SLOW HEAVY MARCH' },
    { id: 'phalanx_fire', label: '04 GUN-SLOT FIRE' },
    { id: 'shield_damage', label: '05 BLUE -> MAGENTA -> RED' },
    { id: 'hit_flinch', label: '06 HIT BRACE' },
    { id: 'stun_shock', label: '07 ARC STUN' },
  ];

  const clipRow = document.createElement('div');
  clipRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;';
  const clipButtons = new Map<UescHeavyAnimClip, HTMLButtonElement>();
  for (const cm of clipMeta) {
    const btn = document.createElement('button');
    btn.textContent = cm.label;
    btn.style.cssText =
      'background:#1b2330;color:#d6dde6;border:1px solid rgba(236,239,242,0.18);padding:5px 9px;font-family:Consolas,monospace;font-size:11px;font-weight:700;cursor:pointer;border-radius:2px;';
    btn.addEventListener('click', () => handle.setClip(cm.id));
    clipButtons.set(cm.id, btn);
    clipRow.appendChild(btn);
  }
  bottomPanel.appendChild(clipRow);

  const controlRow = document.createElement('div');
  controlRow.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:11px;';

  const playBtn = document.createElement('button');
  playBtn.textContent = 'PAUSE';
  playBtn.style.cssText =
    'background:#e62e4d;color:#fff;border:none;padding:4px 10px;font-family:Consolas,monospace;font-size:11px;font-weight:900;cursor:pointer;border-radius:2px;min-width:60px;';
  playBtn.addEventListener('click', () => handle.setPlaying(!playing));
  controlRow.appendChild(playBtn);

  const scrub = document.createElement('input');
  scrub.type = 'range';
  scrub.min = '0';
  scrub.max = '1000';
  scrub.value = '0';
  scrub.style.cssText = 'flex:1;min-width:140px;accent-color:#e62e4d;cursor:pointer;';
  scrub.addEventListener('input', () => {
    handle.setPlaying(false);
    handle.setProgress(Number(scrub.value) / 1000);
  });
  controlRow.appendChild(scrub);

  const timeLbl = document.createElement('span');
  timeLbl.style.cssText = 'min-width:74px;color:#b8e617;';
  timeLbl.textContent = '0.00 / 18.0s';
  controlRow.appendChild(timeLbl);

  // Speed presets
  const speedWrap = document.createElement('div');
  speedWrap.style.cssText = 'display:flex;gap:4px;';
  const speedButtons = new Map<number, HTMLButtonElement>();
  for (const sp of [0.25, 0.5, 1, 1.5, 2]) {
    const b = document.createElement('button');
    b.textContent = `${sp}x`;
    b.style.cssText =
      'background:#1b2330;color:#cbd5e1;border:1px solid rgba(236,239,242,0.16);padding:3px 6px;font-family:Consolas,monospace;font-size:11px;cursor:pointer;border-radius:2px;';
    b.addEventListener('click', () => handle.setSpeed(sp));
    speedButtons.set(sp, b);
    speedWrap.appendChild(b);
  }
  controlRow.appendChild(speedWrap);

  // Camera presets
  const camWrap = document.createElement('div');
  camWrap.style.cssText = 'display:flex;gap:4px;margin-left:4px;';
  const camMeta: Array<{ id: UescHeavyStudioCameraPreset; label: string }> = [
    { id: 'hero', label: 'HERO 3/4' },
    { id: 'shield', label: 'SHIELD & SLOT' },
    { id: 'legs', label: 'HEAVY LEGS' },
    { id: 'rear', label: 'REAR FINS' },
  ];
  const camButtons = new Map<UescHeavyStudioCameraPreset, HTMLButtonElement>();
  for (const c of camMeta) {
    const b = document.createElement('button');
    b.textContent = c.label;
    b.style.cssText =
      'background:#1b2330;color:#cbd5e1;border:1px solid rgba(236,239,242,0.16);padding:3px 7px;font-family:Consolas,monospace;font-size:11px;cursor:pointer;border-radius:2px;';
    b.addEventListener('click', () => handle.setCamera(c.id));
    camButtons.set(c.id, b);
    camWrap.appendChild(b);
  }
  controlRow.appendChild(camWrap);
  bottomPanel.appendChild(controlRow);

  // Interactive Shield Integrity + Target Bearing Row
  const overrideRow = document.createElement('div');
  overrideRow.style.cssText = 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:11px;color:#cbd5e1;';

  const shieldCtrl = document.createElement('div');
  shieldCtrl.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
  const shieldLabel = document.createElement('span');
  shieldLabel.textContent = 'SHIELD HP:';
  shieldLabel.style.fontWeight = '700';
  shieldCtrl.appendChild(shieldLabel);

  const shieldSlider = document.createElement('input');
  shieldSlider.type = 'range';
  shieldSlider.min = '0';
  shieldSlider.max = '100';
  shieldSlider.value = '100';
  shieldSlider.style.cssText = 'width:110px;accent-color:#ec4899;cursor:pointer;';
  shieldSlider.addEventListener('input', () => {
    handle.setShieldHealth(Number(shieldSlider.value) / 100);
  });
  shieldCtrl.appendChild(shieldSlider);

  const shieldPresetDefs: Array<{ label: string; val: number | null; accent: string }> = [
    { label: 'AUTO', val: null, accent: '#b8e617' },
    { label: '100% BLUE', val: 1.0, accent: '#3b82f6' },
    { label: '50% MAGENTA', val: 0.5, accent: '#ec4899' },
    { label: '12% RED', val: 0.12, accent: '#e62e4d' },
    { label: '0% SHATTER', val: 0.0, accent: '#94a3b8' },
  ];
  for (const sp of shieldPresetDefs) {
    const b = document.createElement('button');
    b.textContent = sp.label;
    b.style.cssText = `background:#1b2330;color:${sp.accent};border:1px solid ${sp.accent}66;padding:2px 7px;font-family:Consolas,monospace;font-size:10px;font-weight:700;cursor:pointer;border-radius:2px;`;
    b.addEventListener('click', () => handle.setShieldHealth(sp.val));
    shieldCtrl.appendChild(b);
  }
  overrideRow.appendChild(shieldCtrl);

  const bearingCtrl = document.createElement('div');
  bearingCtrl.style.cssText = 'display:flex;align-items:center;gap:6px;';
  const bearingLbl = document.createElement('span');
  bearingLbl.textContent = 'TARGET BEARING:';
  bearingLbl.style.fontWeight = '700';
  bearingCtrl.appendChild(bearingLbl);

  const bearingSlider = document.createElement('input');
  bearingSlider.type = 'range';
  bearingSlider.min = '-65';
  bearingSlider.max = '65';
  bearingSlider.value = '0';
  bearingSlider.style.cssText = 'width:100px;accent-color:#b8e617;cursor:pointer;';
  bearingSlider.addEventListener('input', () => {
    handle.setTargetBearing(Number(bearingSlider.value));
  });
  bearingCtrl.appendChild(bearingSlider);

  const bearingAutoBtn = document.createElement('button');
  bearingAutoBtn.textContent = 'AUTO';
  bearingAutoBtn.style.cssText =
    'background:#1b2330;color:#b8e617;border:1px solid rgba(184,230,23,0.4);padding:2px 6px;font-family:Consolas,monospace;font-size:10px;cursor:pointer;border-radius:2px;';
  bearingAutoBtn.addEventListener('click', () => handle.setTargetBearing(null));
  bearingCtrl.appendChild(bearingAutoBtn);
  overrideRow.appendChild(bearingCtrl);

  const marchShieldBtn = document.createElement('button');
  marchShieldBtn.textContent = 'MARCH SHIELD: ON';
  marchShieldBtn.style.cssText =
    'background:#1b2330;color:#67d8ff;border:1px solid rgba(103,216,255,0.45);padding:3px 8px;font-family:Consolas,monospace;font-size:10px;font-weight:700;cursor:pointer;border-radius:2px;';
  marchShieldBtn.addEventListener('click', () => handle.setMarchWithShield(!marchWithShield));
  overrideRow.appendChild(marchShieldBtn);

  bottomPanel.appendChild(overrideRow);
  overlay.appendChild(bottomPanel);
  document.body.appendChild(overlay);

  const phaseEl = document.getElementById('uh-phase-label')!;
  const shieldBadgeEl = document.getElementById('uh-shield-badge')!;
  const telemetryEl = document.getElementById('uh-telemetry')!;

  const refreshButtons = (): void => {
    for (const [id, btn] of clipButtons.entries()) {
      const on = id === activeClip;
      btn.style.background = on ? '#e62e4d' : '#1b2330';
      btn.style.color = on ? '#ffffff' : '#d6dde6';
      btn.style.borderColor = on ? '#ff647e' : 'rgba(236,239,242,0.18)';
    }
    for (const [sp, btn] of speedButtons.entries()) {
      const on = Math.abs(sp - speed) < 0.01;
      btn.style.background = on ? '#b8e617' : '#1b2330';
      btn.style.color = on ? '#11161f' : '#cbd5e1';
    }
    for (const [id, btn] of camButtons.entries()) {
      const on = id === activeCameraPreset;
      btn.style.background = on ? '#38bdf8' : '#1b2330';
      btn.style.color = on ? '#0e1620' : '#cbd5e1';
    }
    playBtn.textContent = playing ? 'PAUSE' : 'PLAY';
    marchShieldBtn.textContent = marchWithShield ? 'MARCH SHIELD: ON' : 'MARCH SHIELD: OFF';
  };

  const evaluateFrame = (): void => {
    const dur = getUescHeavyClipDuration(activeClip);
    lastSnap = updateUescHeavyTrooperAnimation(rig, activeClip, clipTime, {
      overrideTargetBearingDeg: manualBearingDeg,
      overrideShieldHealth01: manualShieldHealth01,
      marchWithShield,
    });

    // Update orbiting 1.8m Runner hologram & ground bearing laser ray
    const rad = (lastSnap.targetBearingDeg * Math.PI) / 180;
    const tx = Math.sin(rad) * TARGET_ORBIT_RADIUS;
    const tz = Math.cos(rad) * TARGET_ORBIT_RADIUS;
    targetOrbitGroup.position.set(tx, 0, tz);
    targetOrbitGroup.rotation.y = Math.atan2(-tx, -tz);
    targetOrbitGroup.visible = targetRunnerVisible;
    bearingRay.visible = targetRunnerVisible;
    orbitArc.visible = targetRunnerVisible;
    const posAttr = rayGeo.attributes.position as THREE.BufferAttribute;
    posAttr.setXYZ(1, tx, 0.025, tz);
    posAttr.needsUpdate = true;

    // Update HUD readouts
    phaseEl.textContent = lastSnap.phaseLabel;
    scrub.value = String(Math.round(lastSnap.progress01 * 1000));
    timeLbl.textContent = `${(lastSnap.progress01 * dur).toFixed(2)} / ${dur.toFixed(1)}s`;
    telemetryEl.textContent = `TORSO ${lastSnap.torsoYawDeg.toFixed(0)}° • ARM ${Math.round(lastSnap.armRaise01 * 100)}% • DEPLOY ${Math.round(lastSnap.shieldDeploy01 * 100)}% • STOMP ${Math.round(lastSnap.stompImpact01 * 100)}%`;

    const pct = Math.round(lastSnap.shieldHealth01 * 100);
    if (lastSnap.shieldColorLabel === 'BLUE') {
      shieldBadgeEl.textContent = `SHIELD: ${pct}% BLUE`;
      shieldBadgeEl.style.background = '#173664';
      shieldBadgeEl.style.color = '#93c5fd';
      shieldBadgeEl.style.borderColor = '#3b82f6';
    } else if (lastSnap.shieldColorLabel === 'MAGENTA') {
      shieldBadgeEl.textContent = `SHIELD: ${pct}% MAGENTA`;
      shieldBadgeEl.style.background = '#5b1548';
      shieldBadgeEl.style.color = '#f9a8d4';
      shieldBadgeEl.style.borderColor = '#ec4899';
    } else if (lastSnap.shieldColorLabel === 'RED') {
      shieldBadgeEl.textContent = `SHIELD: ${pct}% CRITICAL RED`;
      shieldBadgeEl.style.background = '#661221';
      shieldBadgeEl.style.color = '#fca5a5';
      shieldBadgeEl.style.borderColor = '#e62e4d';
    } else {
      shieldBadgeEl.textContent = 'SHIELD: OFFLINE';
      shieldBadgeEl.style.background = '#1e2633';
      shieldBadgeEl.style.color = '#94a3b8';
      shieldBadgeEl.style.borderColor = '#475569';
    }
  };

  const handle: UescHeavyStudioHandle = {
    setClip(clip) {
      activeClip = clip;
      clipTime = 0;
      refreshButtons();
      evaluateFrame();
    },
    setProgress(progress01) {
      const p = Math.max(0, Math.min(1, progress01));
      clipTime = p * getUescHeavyClipDuration(activeClip);
      evaluateFrame();
    },
    setPlaying(p) {
      playing = p;
      refreshButtons();
    },
    setSpeed(s) {
      speed = Math.max(0.1, Math.min(4, s));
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
      }
      refreshButtons();
    },
    setTargetBearing(deg) {
      manualBearingDeg = deg === null ? null : Math.max(-75, Math.min(75, deg));
      if (manualBearingDeg !== null) bearingSlider.value = String(Math.round(manualBearingDeg));
      evaluateFrame();
    },
    setShieldHealth(h) {
      manualShieldHealth01 = h === null ? null : Math.max(0, Math.min(1, h));
      if (manualShieldHealth01 !== null) shieldSlider.value = String(Math.round(manualShieldHealth01 * 100));
      evaluateFrame();
    },
    setMarchWithShield(enabled) {
      marchWithShield = enabled;
      refreshButtons();
      evaluateFrame();
    },
    setSceneRefs(opts) {
      if (opts.targetRunner !== undefined) targetRunnerVisible = opts.targetRunner;
      evaluateFrame();
    },
    getSnapshot() {
      return {
        ...lastSnap,
        playing,
        speed,
        camera: activeCameraPreset,
        manualBearingDeg,
        manualShieldHealth01,
        marchWithShield,
        targetRunnerVisible,
      };
    },
  };

  window.__uescHeavyTrooperStudio = handle;
  refreshButtons();
  evaluateFrame();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  let lastTs = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (playing) {
      const dur = getUescHeavyClipDuration(activeClip);
      clipTime = (clipTime + dt * speed) % dur;
      evaluateFrame();
    }

    const camLerp = 1 - Math.exp(-dt * 9);
    camAz += (goalAz - camAz) * camLerp;
    camElev += (goalElev - camElev) * camLerp;
    camDist += (goalDist - camDist) * camLerp;
    camTarget.lerp(goalTarget, camLerp);
    updateCameraPos();

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
