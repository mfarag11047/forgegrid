import * as THREE from 'three';
import {
  type DuneWeaverAnimClip,
  type DuneWeaverAnimSnapshot,
  getDuneWeaverClipDuration,
  updateDuneWeaverAnimation,
} from './duneWeaverAnim';
import { createDuneWeaverDenMesh, createDuneWeaverMesh } from './duneWeaverMesh';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

export type DuneWeaverStudioCameraPreset = 'hero' | 'den' | 'head' | 'gait';

interface CameraGoal {
  az: number;
  elev: number;
  dist: number;
  target: THREE.Vector3;
  trackHead: boolean;
}

export interface DuneWeaverStudioHandle {
  setClip: (clip: DuneWeaverAnimClip) => void;
  setProgress: (progress01: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setCamera: (preset: DuneWeaverStudioCameraPreset, instant?: boolean) => void;
  setSceneRefs: (opts: { den?: boolean; runner?: boolean }) => void;
  getSnapshot: () => DuneWeaverAnimSnapshot & {
    playing: boolean;
    speed: number;
    camera: DuneWeaverStudioCameraPreset;
    denVisible: boolean;
  };
}

declare global {
  interface Window {
    __duneWeaverStudio?: DuneWeaverStudioHandle;
  }
}

/**
 * Mounts a full-viewport 60 FPS Marathon-styled real-time 3D Animation Studio (`?animInspect=dune_weaver`)
 * for inspecting the Dune-Weaver (`DW-097-X`) burrow eruption, alternating tetrapod scuttle walk,
 * bite lunge, dual scythe swipe, and burrow trapdoor retreat.
 */
export function mountDuneWeaverAnimStudio(targetCanvas: HTMLCanvasElement): void {
  const hud = document.getElementById('hud');
  if (hud) hud.style.display = 'none';
  targetCanvas.style.display = 'block';
  targetCanvas.style.position = 'fixed';
  targetCanvas.style.inset = '0';
  targetCanvas.style.width = '100vw';
  targetCanvas.style.height = '100vh';
  targetCanvas.style.cursor = 'grab';

  const renderer = new THREE.WebGLRenderer({ canvas: targetCanvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2c3540');
  scene.fog = new THREE.Fog('#2c3540', 28, 76);

  // Studio 3-point lighting matching ?modelInspect=prop:dune_weaver
  const hemi = new THREE.HemisphereLight('#f2f6fb', '#353e4a', 1.38);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff6e8', 2.05);
  keyLight.position.set(8, 13, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 36;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#bfd8f4', 0.72);
  fillLight.position.set(-10, 8, 7);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#18d8c0', 0.68);
  rimLight.position.set(-5, 7, -11);
  scene.add(rimLight);

  // Studio floor & Marathon technical reference grid
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 64),
    new THREE.MeshStandardMaterial({ color: '#1b232e', roughness: 0.9, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(28, 28, 0x3b4d60, 0x24303e);
  scene.add(grid);

  // Subtle Acid-Lime leg-span reference ring (r = 1.72m -> 3.44m span) shown when den cutout is hidden
  const spanRing = new THREE.Mesh(
    new THREE.RingGeometry(1.7, 1.76, 48),
    new THREE.MeshBasicMaterial({ color: '#b8e617', transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  spanRing.rotation.x = -Math.PI / 2;
  spanRing.position.y = 0.004;
  scene.add(spanRing);

  // Camouflaged Desert Trapdoor Den + 12 Bio-Teal Detection Web-Tendrils
  // Seated at y = -0.075 so the outer sand apron sits right at y = 0.000m directly beneath planted claws!
  const denRig = createDuneWeaverDenMesh({
    studioCutout: true,
    doorOpen01: 0.14,
    showPeekingEyes: true,
    includeScaleRunner: false,
    castShadows: true,
  });
  denRig.root.position.y = -0.075;
  scene.add(denRig.root);

  // Live animated Dune-Weaver predator rig
  const rig = createDuneWeaverMesh({ pose: 'standing', castShadows: true });
  scene.add(rig.root);

  // Toggleable 1.8m Marathon Runner scale silhouette standing cleanly outside the web edge
  const runnerRef = createRunnerScaleSilhouette();
  runnerRef.position.set(2.92, -0.02, 0.52);
  runnerRef.visible = true;
  scene.add(runnerRef);

  function syncFloorElevation(): void {
    const denOn = denRig.root.visible;
    floor.position.y = denOn ? -0.436 : -0.006;
    grid.position.y = denOn ? -0.43 : 0.001;
    spanRing.visible = !denOn;
    runnerRef.position.y = denOn ? -0.02 : 0.0;
  }
  syncFloorElevation();

  const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.08, 120);

  // Camera orbit presets tailored to the 3.45m arachnid & 8.9m camouflaged trapdoor den
  const PRESETS: Record<DuneWeaverStudioCameraPreset, CameraGoal> = {
    hero: { az: 0.58, elev: 0.34, dist: 7.4, target: new THREE.Vector3(0.0, 0.72, 0.18), trackHead: false },
    den: { az: 0.44, elev: 0.56, dist: 10.8, target: new THREE.Vector3(0.18, 0.25, 0.2), trackHead: false },
    head: { az: 0.24, elev: 0.16, dist: 3.55, target: new THREE.Vector3(0.0, 0.78, 0.85), trackHead: true },
    gait: { az: 0.04, elev: 1.24, dist: 7.8, target: new THREE.Vector3(0.0, 0.18, 0.0), trackHead: false },
  };

  let activePreset: DuneWeaverStudioCameraPreset = 'hero';
  let curAz = PRESETS.hero.az;
  let curElev = PRESETS.hero.elev;
  let curDist = PRESETS.hero.dist;
  const curTarget = PRESETS.hero.target.clone();
  let goalAz = curAz;
  let goalElev = curElev;
  let goalDist = curDist;
  const goalTarget = curTarget.clone();
  let trackHead = false;

  // Playback state
  let clip: DuneWeaverAnimClip = 'full_showcase';
  let progress01 = 0;
  let playing = true;
  let speed = 1.0;
  let idleTimeSec = 0;
  let lastSnapshot: DuneWeaverAnimSnapshot = updateDuneWeaverAnimation(rig, denRig, clip, 0, 0);

  const tmpBodyWorld = new THREE.Vector3();

  function syncCamera(dt: number, instant = false): void {
    if (trackHead && rig.root.visible) {
      rig.bodyRoot.getWorldPosition(tmpBodyWorld);
      goalTarget.set(tmpBodyWorld.x, Math.max(0.32, tmpBodyWorld.y + 0.08), tmpBodyWorld.z + 0.65);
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
    goalElev = Math.max(-0.18, Math.min(1.42, goalElev + dy * 0.006));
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
      goalDist = Math.max(2.1, Math.min(22, goalDist * (1 + Math.sign(e.deltaY) * 0.09)));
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
      <span style="background:#b8e617;color:#111;font-weight:900;padding:2px 8px;font-size:12px;letter-spacing:1px;">DW-097-X</span>
      <strong style="font-size:15px;letter-spacing:0.8px;">DUNE-WEAVER // ANIMATION STUDIO</strong>
      <span style="color:#9aa4ae;font-size:11px;">DRAG ORBIT • SCROLL ZOOM • SPACE PLAY/PAUSE</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px;">
      <a href="/?modelInspect=prop:dune_weaver" style="color:#14181f;background:#18d8c0;text-decoration:none;font-weight:800;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">6-PANEL SHEET</a>
      <a href="/" style="color:#eceff2;background:#262e39;border:1px solid rgba(236,239,242,0.25);text-decoration:none;font-weight:700;font-size:11px;padding:5px 10px;letter-spacing:0.6px;">RETURN TO GAME</a>
    </div>
  `;
  overlay.appendChild(topBar);

  // Live telemetry readout badge (top-left beneath header)
  const telemetry = document.createElement('div');
  telemetry.style.cssText =
    'align-self:flex-start;margin-top:10px;background:rgba(16,21,28,0.84);border-left:3px solid #b8e617;border-right:1px solid rgba(236,239,242,0.12);border-top:1px solid rgba(236,239,242,0.12);border-bottom:1px solid rgba(236,239,242,0.12);padding:8px 12px;font-size:11px;line-height:1.55;min-width:380px;';
  overlay.appendChild(telemetry);

  // Bottom dock: Clips, Playback, Scrubber, Camera Presets, Scene Toggles
  const dock = document.createElement('div');
  dock.style.cssText =
    'background:rgba(16,21,28,0.92);border:1px solid rgba(236,239,242,0.18);border-top:2px solid #b8e617;padding:10px 14px;display:flex;flex-direction:column;gap:9px;pointer-events:auto;';

  const row1 = document.createElement('div');
  row1.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;';

  const clipGroup = document.createElement('div');
  clipGroup.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';
  const clipDefs: Array<{ id: DuneWeaverAnimClip; label: string }> = [
    { id: 'full_showcase', label: 'FULL SHOWCASE' },
    { id: 'den_eruption', label: 'DEN ERUPTION' },
    { id: 'scuttle_walk', label: 'SCUTTLE WALK' },
    { id: 'attack_bite_lunge', label: 'BITE LUNGE' },
    { id: 'attack_scythe_swipe', label: 'SCYTHE SWIPE' },
    { id: 'den_retreat', label: 'DEN RETREAT' },
  ];
  const clipButtons = new Map<DuneWeaverAnimClip, HTMLButtonElement>();
  const styleBtn = (btn: HTMLButtonElement, active: boolean, accent = '#b8e617') => {
    btn.style.cssText = active
      ? `background:${accent};color:#111;border:1px solid ${accent};font-family:Consolas,monospace;font-weight:900;font-size:11px;padding:5px 10px;cursor:pointer;letter-spacing:0.5px;`
      : 'background:#1e2530;color:#dce2e8;border:1px solid rgba(236,239,242,0.22);font-family:Consolas,monospace;font-weight:700;font-size:11px;padding:5px 10px;cursor:pointer;letter-spacing:0.5px;';
  };

  for (const cd of clipDefs) {
    const b = document.createElement('button');
    b.textContent = cd.label;
    b.onclick = () => {
      setClip(cd.id);
    };
    clipButtons.set(cd.id, b);
    clipGroup.appendChild(b);
  }
  row1.appendChild(clipGroup);

  const camGroup = document.createElement('div');
  camGroup.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';
  const camDefs: Array<{ id: DuneWeaverStudioCameraPreset; label: string }> = [
    { id: 'hero', label: 'CAM: HERO 3/4' },
    { id: 'den', label: 'CAM: DEN & WEBS' },
    { id: 'head', label: 'CAM: HEAD & FANGS' },
    { id: 'gait', label: 'CAM: TOP-DOWN GAIT' },
  ];
  const camButtons = new Map<DuneWeaverStudioCameraPreset, HTMLButtonElement>();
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
  row2.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';

  const playBtn = document.createElement('button');
  playBtn.onclick = () => {
    if (!playing && progress01 >= 0.999 && clip !== 'full_showcase' && clip !== 'scuttle_walk' && clip !== 'den_idle_peek') {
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
  slider.style.cssText = 'flex:1;min-width:180px;accent-color:#b8e617;cursor:pointer;';
  slider.oninput = () => {
    playing = false;
    progress01 = Number(slider.value) / 1000;
    applyFrame();
    refreshUi();
  };
  row2.appendChild(slider);

  const pctLbl = document.createElement('span');
  pctLbl.style.cssText = 'font-size:12px;font-weight:900;color:#b8e617;min-width:44px;text-align:right;';
  row2.appendChild(pctLbl);

  const denToggle = document.createElement('button');
  denToggle.textContent = 'BURROW DEN';
  denToggle.onclick = () => {
    denRig.root.visible = !denRig.root.visible;
    syncFloorElevation();
    refreshUi();
  };
  row2.appendChild(denToggle);

  const runnerToggle = document.createElement('button');
  runnerToggle.textContent = '1.8M RUNNER';
  runnerToggle.onclick = () => {
    runnerRef.visible = !runnerRef.visible;
    refreshUi();
  };
  row2.appendChild(runnerToggle);

  dock.appendChild(row2);
  overlay.appendChild(dock);
  document.body.appendChild(overlay);

  function setClip(nextClip: DuneWeaverAnimClip): void {
    clip = nextClip;
    progress01 = 0;
    playing = true;
    applyFrame();
    refreshUi();
  }

  function setCamera(preset: DuneWeaverStudioCameraPreset, instant = false): void {
    activePreset = preset;
    const p = PRESETS[preset];
    goalAz = p.az;
    goalElev = p.elev;
    goalDist = p.dist;
    goalTarget.copy(p.target);
    trackHead = p.trackHead;
    if (instant) {
      syncCamera(0, true);
      renderer.render(scene, camera);
    }
    refreshUi();
  }

  function applyFrame(): void {
    lastSnapshot = updateDuneWeaverAnimation(rig, denRig, clip, progress01, idleTimeSec);
    syncCamera(0, false);
  }

  function refreshUi(): void {
    for (const [id, btn] of clipButtons) styleBtn(btn, clip === id, '#b8e617');
    for (const [id, btn] of camButtons) styleBtn(btn, activePreset === id, '#18d8c0');
    for (const [sp, btn] of speedButtons) styleBtn(btn, Math.abs(speed - sp) < 0.01, '#ff6a13');
    styleBtn(playBtn, playing, '#b8e617');
    playBtn.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY';
    styleBtn(denToggle, denRig.root.visible, '#18d8c0');
    styleBtn(runnerToggle, runnerRef.visible, '#18d8c0');

    slider.value = String(Math.round(progress01 * 1000));
    pctLbl.textContent = `${Math.round(progress01 * 100)}%`;

    const dur = getDuneWeaverClipDuration(clip);
    const curSec = progress01 * dur;
    const doorPct = Math.round(Math.min(1, lastSnapshot.doorOpen01) * 100);
    const clawColor = !lastSnapshot.spiderVisible
      ? '#18d8c0'
      : lastSnapshot.groundedLegCount >= 4
        ? '#b8e617'
        : '#ff6a13';

    telemetry.innerHTML = `
      <div style="color:#b8e617;font-weight:900;letter-spacing:0.6px;">${lastSnapshot.phaseLabel}</div>
      <div style="color:#cfd7df;">
        CLIP: <strong>${clip.toUpperCase()}</strong> (${curSec.toFixed(2)}s / ${dur.toFixed(2)}s) &nbsp;|&nbsp;
        TRAPDOOR: <strong>${doorPct}%</strong> &nbsp;|&nbsp;
        BODY Y: <strong>${lastSnapshot.bodyY.toFixed(2)}m</strong> &nbsp;|&nbsp;
        GROUNDED CLAWS: <strong style="color:${clawColor}">${lastSnapshot.groundedLegCount}/8</strong>
      </div>
    `;
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!playing && progress01 >= 0.999 && clip !== 'full_showcase' && clip !== 'scuttle_walk' && clip !== 'den_idle_peek') {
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

  // Expose deterministic inspection API for automated keyframe capture & QA
  window.__duneWeaverStudio = {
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
      if (opts.den !== undefined) {
        denRig.root.visible = opts.den;
        syncFloorElevation();
      }
      if (opts.runner !== undefined) runnerRef.visible = opts.runner;
      renderer.render(scene, camera);
      refreshUi();
    },
    getSnapshot: () => ({
      ...lastSnapshot,
      playing,
      speed,
      camera: activePreset,
      denVisible: denRig.root.visible,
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
      const dur = getDuneWeaverClipDuration(clip);
      progress01 += (dt * speed) / dur;
      if (clip === 'full_showcase' || clip === 'scuttle_walk' || clip === 'den_idle_peek') {
        progress01 = progress01 % 1.0;
      } else if (progress01 >= 1.0) {
        progress01 = 1.0;
      }
      lastSnapshot = updateDuneWeaverAnimation(rig, denRig, clip, progress01, idleTimeSec);
      refreshUi();
    }

    syncCamera(dt, false);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
