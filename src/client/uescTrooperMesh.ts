import * as THREE from 'three';
import { createChamferedFrustumGeometry, createRoundedBoxGeometry } from './marathonStyle';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';

/**
 * UESC Security Trooper ("UESC-02") — High-Detail Articulated 3D Marathon Tactical Mech
 *
 * Built faithfully from `.agents/style-references/concept_uesc_trooper.jpg` (Bungie Marathon 2025):
 *  - Cantilevered boxy matte navy-charcoal `UESC` head cassette over a sculpted cybernetic lower jaw/neck core
 *  - Crisp forehead crosshair registration grid + 3-state glowing Marathon pixel eye sigil
 *    (Neutral White mosaic -> Suspicious Yellow brackets -> Combat Crimson full sigil + anamorphic lens flare)
 *  - Broad layered UESC Tactical Navy chestplate (`05`, `Earth / Mars / Venus`, left clavicle UESC flag patch),
 *    protruding lower-chest `R` trauma block, narrow exposed sage-olive ballistic midsection weave,
 *    5 modular navy waist utility pouches & stark black/white diagonal chevron hip flank straps
 *  - Sloped rearward-cantilevered tactical backpack + dorsal comms antenna mast
 *  - Rounded matte-black ballistic shoulder deltoid caps with bold electric cobalt-blue emblem & white `+` ticks,
 *    chamfered navy forearm vambraces, and medium cool-grey `6` / `A.R.C.` armored gloves
 *  - Heavy faceted UESC Navy thigh carapaces with crisp white `+` alignment crosshairs, articulated knee drums,
 *    `N4` (left) / `N3` (right) armored shin greaves, articulated ankles & grounded tactical boots (`y = 0.00 m`)
 *  - Brutalist UESC Tactical Pulse Carbine in right hand (`-X`) with moving recoil slide & hidden 3D muzzle flash
 *
 * Coordinate convention: +Z forward, +Y up, +X unit's LEFT, -X unit's RIGHT.
 * Every limb, joint, shoulder armor, neck, head, waist, backpack antenna, ankle, toe, and weapon slide is
 * segmented onto independent pivots ready for dedicated future animations.
 */

export const UESC_TROOPER_CONSTANTS = {
  TOTAL_HEIGHT_M: 2.04,
  HIP_Y: 0.99,
  PELVIS_Y: 1.03,
  WAIST_Y: 1.13,
  SHOULDER_Y: 0.45,
  NECK_Y: 0.6,
  HEAD_Y: 0.15,
} as const;

export type UescEyeState = 'neutral' | 'suspicious' | 'combat' | 'combat_flare' | 'stunned';

export interface UescLegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
  toePivot: THREE.Group;
}

export interface UescTrooperRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  waistPivot: THREE.Group;
  upperBody: THREE.Group;
  backpackGroup: THREE.Group;
  antennaPivot: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  lShoulderArmor: THREE.Group;
  rShoulderArmor: THREE.Group;
  weaponArm: THREE.Group;
  rElbow: THREE.Group;
  rWrist: THREE.Group;
  rifleGroup: THREE.Group;
  rifleSlide: THREE.Group;
  muzzleObj: THREE.Object3D;
  muzzleFlashGroup: THREE.Group;
  leftArm: THREE.Group;
  lElbow: THREE.Group;
  lWrist: THREE.Group;
  leftLeg: UescLegRig;
  rightLeg: UescLegRig;
  eyeMat: THREE.MeshBasicMaterial;
  flareGroup: THREE.Group;
  flareCoreMesh: THREE.Mesh;
  armorMats: THREE.MeshStandardMaterial[];
  setEyeState: (state: UescEyeState, timeSec?: number) => void;
}

export interface UescTrooperMeshOptions {
  eyeState?: UescEyeState;
  castShadows?: boolean;
  includeScaleRunner?: boolean;
  bustOnly?: boolean;
}

// ==================== CACHED PROCEDURAL MARATHON UESC TEXTURES ====================

const texCache = new Map<string, THREE.CanvasTexture>();

function makeCachedCanvasTex(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = texCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

function drawPlus(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, lw = 3): void {
  ctx.fillRect(cx - r, cy - lw * 0.5, r * 2, lw);
  ctx.fillRect(cx - lw * 0.5, cy - r, lw, r * 2);
}

/** Head cassette flank (`UESC` bold white stencil + alignment rule + rear notch) */
function createUescHeadSideTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_head_side_v1', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#18243c';
    ctx.fillRect(0, 0, w, h);

    // Subtle upper dark chamfer band
    ctx.fillStyle = '#111a2d';
    ctx.fillRect(0, 0, w, 34);

    // Subtle mechanical panel seam lines
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 36);
    ctx.lineTo(w, 36);
    ctx.moveTo(0, h - 22);
    ctx.lineTo(w, h - 22);
    ctx.stroke();

    // Recessed vertical rear cartridge seam
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(w - 68, 28, 10, h - 50);
    ctx.fillStyle = '#253657';
    ctx.fillRect(w - 52, 46, 36, h - 92);

    // Bold crisp stark-white UESC lettering
    ctx.fillStyle = '#f2f5fa';
    ctx.font = '900 116px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', 32, h * 0.53);

    // Micro registration ticks & corner crosshair
    ctx.fillStyle = 'rgba(240,245,252,0.85)';
    drawPlus(ctx, w - 34, h * 0.53, 9, 2.5);
    ctx.fillRect(34, 15, 76, 3);
    ctx.fillRect(34, h - 14, 110, 2);

    // Small rear technical serial dots
    ctx.fillStyle = 'rgba(240,245,252,0.55)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(w - 46 + i * 8, h - 38, 4, 4);
    }
  });
}

/** Forehead registration crosshair grid sitting directly above the front visor */
function createUescHeadForeheadTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_head_forehead_v1', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#151e31';
    ctx.fillRect(0, 0, w, h);

    // Subtle recessed outer frame
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Crisp white vertical + horizontal alignment grid (exact Marathon UESC forehead!)
    ctx.fillStyle = 'rgba(235,241,248,0.86)';
    // Vertical centerline
    ctx.fillRect(w * 0.5 - 2, 10, 4, h - 20);
    // Two crisp horizontal cross-rules
    ctx.fillRect(14, h * 0.36 - 1.5, w - 28, 3);
    ctx.fillRect(14, h * 0.68 - 1.5, w - 28, 3);

    // Subtle secondary tick marks
    ctx.fillStyle = 'rgba(235,241,248,0.42)';
    ctx.fillRect(w * 0.24 - 1, 14, 2, h - 28);
    ctx.fillRect(w * 0.76 - 1, 14, 2, h - 28);
  });
}

/** 3-State Glowing Optical Pixel Eye Sigil textures (Neutral White / Suspicious Yellow / Combat Red) */
function createUescEyeSigilTexture(mode: 'neutral' | 'suspicious' | 'combat'): THREE.CanvasTexture | null {
  return makeCachedCanvasTex(`uesc_eye_sigil_${mode}_v1`, 256, 256, (ctx, w, h) => {
    // Glossy obsidian recessed screen background
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);

    // Subtle pixel-matrix grid backing
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let gy = 16; gy < h - 16; gy += 16) {
      ctx.fillRect(16, gy, w - 32, 2);
    }

    const cell = 24;
    const ox = (w - cell * 8) * 0.5;
    const oy = (h - cell * 7) * 0.5;
    const drawPixelGrid = (rows: string[], primary: string, glow: string, secondary?: string) => {
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
      for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < rows[r].length; c++) {
          const ch = rows[r][c];
          if (ch === '.') continue;
          ctx.fillStyle = ch === '2' && secondary ? secondary : primary;
          ctx.fillRect(ox + c * cell + 2, oy + r * cell + 2, cell - 4, cell - 4);
        }
      }
      ctx.restore();
    };

    if (mode === 'neutral') {
      // Figure 1: Iconic staggered bright-white Marathon mosaic cluster
      drawPixelGrid(
        [
          '..111...',
          '.11111..',
          '111.111.',
          '.11111..',
          '..1.11..',
          '...1....',
          '........',
        ],
        '#f8fbff',
        '#d8ecff'
      );
    } else if (mode === 'suspicious') {
      // Figure 2: Alert Yellow square-bracketed scanner sigil
      drawPixelGrid(
        [
          '........',
          '.11..11.',
          '.1.22.1.',
          '.1.22.1.',
          '.1....1.',
          '.11..11.',
          '........',
        ],
        '#ffe61a',
        '#ffca00',
        '#fff699'
      );
    } else {
      // Figures 3 & 4: Full blazing crimson-red Marathon pixel-visor combat sigil
      drawPixelGrid(
        [
          '11111111',
          '11111111',
          '11.11.11',
          '11122111',
          '.111111.',
          '..1..1..',
          '........',
        ],
        '#ff1744',
        '#ff0044',
        '#ff7597'
      );
    }

    // Fine recessed monitor scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
  });
}

/** Smooth horizontal neon magenta-crimson anamorphic optical streak (no hard plane edges) */
function createUescAnamorphicFlareTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_anamorphic_flare_v1', 512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);

    // Wide horizontal magenta-crimson streak fading smoothly at both ends
    const horizGrad = ctx.createLinearGradient(0, h * 0.5, w, h * 0.5);
    horizGrad.addColorStop(0.0, 'rgba(255, 20, 110, 0.0)');
    horizGrad.addColorStop(0.18, 'rgba(235, 36, 130, 0.32)');
    horizGrad.addColorStop(0.38, 'rgba(255, 45, 115, 0.78)');
    horizGrad.addColorStop(0.5, 'rgba(255, 220, 235, 1.0)');
    horizGrad.addColorStop(0.62, 'rgba(255, 45, 115, 0.78)');
    horizGrad.addColorStop(0.82, 'rgba(235, 36, 130, 0.32)');
    horizGrad.addColorStop(1.0, 'rgba(255, 20, 110, 0.0)');

    const vertMask = ctx.createLinearGradient(0, 0, 0, h);
    vertMask.addColorStop(0.0, 'rgba(0,0,0,0)');
    vertMask.addColorStop(0.35, 'rgba(255,255,255,0.4)');
    vertMask.addColorStop(0.5, 'rgba(255,255,255,1)');
    vertMask.addColorStop(0.65, 'rgba(255,255,255,0.4)');
    vertMask.addColorStop(1.0, 'rgba(0,0,0,0)');

    // Draw main ribbon via thin layered horizontal bands
    for (let y = 0; y < h; y++) {
      const ny = (y / (h - 1)) * 2 - 1;
      const falloff = Math.exp(-ny * ny * 11.5);
      if (falloff < 0.01) continue;
      ctx.globalAlpha = falloff;
      ctx.fillStyle = horizGrad;
      ctx.fillRect(0, y, w, 1);
    }

    // Secondary thin razor-bright central core line
    ctx.globalAlpha = 0.92;
    const coreGrad = ctx.createLinearGradient(w * 0.12, 0, w * 0.88, 0);
    coreGrad.addColorStop(0.0, 'rgba(255, 120, 180, 0)');
    coreGrad.addColorStop(0.35, 'rgba(255, 160, 205, 0.85)');
    coreGrad.addColorStop(0.5, 'rgba(255, 245, 250, 1.0)');
    coreGrad.addColorStop(0.65, 'rgba(255, 160, 205, 0.85)');
    coreGrad.addColorStop(1.0, 'rgba(255, 120, 180, 0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, h * 0.5 - 4, w, 8);

    // Soft central radial visor bloom
    ctx.globalAlpha = 0.85;
    const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, h * 0.48);
    rad.addColorStop(0.0, 'rgba(255, 225, 235, 0.95)');
    rad.addColorStop(0.35, 'rgba(255, 30, 88, 0.65)');
    rad.addColorStop(1.0, 'rgba(255, 20, 80, 0.0)');
    ctx.fillStyle = rad;
    ctx.fillRect(w * 0.5 - h * 0.5, 0, h, h);

    // Subtle unused reference suppressor
    void vertMask;
    ctx.globalAlpha = 1.0;
  });
}

/** Upper chest armor plate: UESC Tactical Navy with `05` on right pec and `Earth / Mars / Venus` on left pec */
function createUescChestUpperTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_chest_upper_v1', 512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1f325c';
    ctx.fillRect(0, 0, w, h);

    // Subtle angular top-edge dark chamfer shading
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#273d6e');
    grad.addColorStop(0.55, '#1e3059');
    grad.addColorStop(1, '#152342');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Recessed asymmetric chest panel seam lines
    ctx.strokeStyle = 'rgba(8,13,24,0.68)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.46, 0);
    ctx.lineTo(w * 0.46, h);
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();

    // Subtle specular highlight beside seam
    ctx.strokeStyle = 'rgba(180,205,245,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.46 + 4, 8);
    ctx.lineTo(w * 0.46 + 4, h - 8);
    ctx.stroke();

    // Right pectoral (`-X`, viewer's left on front): crisp white "05" + micro bar
    ctx.fillStyle = 'rgba(240,246,252,0.92)';
    ctx.font = '800 40px Consolas, "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('05', 58, h * 0.6);
    ctx.fillRect(58, h * 0.76, 56, 4);

    // Center-left vertical slot indicator
    ctx.fillStyle = '#0d1527';
    ctx.fillRect(w * 0.51, h * 0.18, 24, 48);
    ctx.fillStyle = '#8fa3c2';
    ctx.fillRect(w * 0.51 + 4, h * 0.18 + 5, 16, 18);

    // Left pectoral (`+X`, viewer's right on front): stacked "Earth / Mars / Venus" corporate block
    ctx.fillStyle = 'rgba(240,246,252,0.94)';
    ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Earth', w * 0.55, h * 0.48);
    ctx.fillText('Mars', w * 0.55, h * 0.61);
    ctx.fillText('Venus', w * 0.55, h * 0.74);

    // Thin white registration rule & crosshair
    ctx.fillStyle = 'rgba(230,238,248,0.68)';
    drawPlus(ctx, w - 42, 44, 12, 3);
    ctx.fillRect(w * 0.55, h * 0.85, 138, 4);
  });
}

/** Protruding lower-chest trauma plate with bold silver-white `R` stencil */
function createUescChestRBlockTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_chest_rblock_v1', 512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1b2d54';
    ctx.fillRect(0, 0, w, h);

    // Top bevel highlight & bottom shadow
    ctx.fillStyle = '#294073';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillStyle = '#111d36';
    ctx.fillRect(0, h - 14, w, 14);

    // Recessed vertical division seam
    ctx.fillStyle = '#0c1324';
    ctx.fillRect(w * 0.44, 0, 8, h);

    // Bold silver-white "R" stencil on left-center (matching reference)
    ctx.fillStyle = 'rgba(220,230,242,0.92)';
    ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('R', w * 0.51, h * 0.54);

    // Side technical bar & latch notches
    ctx.fillStyle = 'rgba(220,230,242,0.45)';
    ctx.fillRect(w * 0.51 + 88, h * 0.42, 72, 4);
    ctx.fillRect(w * 0.51 + 88, h * 0.56, 48, 3);
    ctx.fillStyle = '#0e1524';
    ctx.fillRect(22, 34, 42, h - 68);
    ctx.fillRect(w - 64, 34, 42, h - 68);
  });
}

/** Tiny blue-and-white horizontal-bar UESC tactical flag/grid patch on left clavicle */
function createUescFlagPatchTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_flag_patch_v1', 128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#141e33';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3858a8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Left blue canton with tiny white grid dots
    ctx.fillStyle = '#2b52cc';
    ctx.fillRect(10, 10, 44, 44);
    ctx.fillStyle = '#eef4ff';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillRect(16 + c * 13, 16 + r * 13, 6, 6);
      }
    }
    // Horizontal crisp white & cobalt bars
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#dbe7ff' : '#2e55cc';
      const xStart = i < 4 ? 58 : 10;
      ctx.fillRect(xStart, 10 + i * 13, w - 10 - xStart, 8);
    }
  });
}

/** Matte charcoal-black shoulder deltoid sleeve with bold electric cobalt-blue Marathon emblem + white `+` ticks */
function createUescShoulderEmblemTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_shoulder_emblem_v1', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#151921';
    ctx.fillRect(0, 0, w, h);

    // Subtle ballistic fabric weave micro-texture
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < h; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < w; x += 8) {
        ctx.fillRect(x, y, 3, 3);
      }
    }

    // Crisp white top contour collar loop accent
    ctx.strokeStyle = 'rgba(236,242,250,0.88)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(148, 22, 216, 78, 36);
    ctx.stroke();

    // Bold Electric Cobalt-Blue Marathon geometric emblem (stacked interlocking ring/8-6 motif!)
    ctx.save();
    ctx.translate(w * 0.52, h * 0.54);
    ctx.strokeStyle = '#3f62ff';
    ctx.fillStyle = '#3f62ff';
    ctx.lineWidth = 34;

    // Stylized bold cobalt angular double-loop glyph matching reference shoulder
    ctx.beginPath();
    ctx.roundRect(-86, -108, 172, 106, 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-86, 4, 172, 106, 32);
    ctx.stroke();
    // Diagonal slash cutout for sharp graphic-realism look
    ctx.fillStyle = '#151921';
    ctx.fillRect(-115, -14, 72, 28);
    ctx.fillRect(46, -14, 72, 28);
    ctx.fillStyle = '#3f62ff';
    ctx.fillRect(-26, -122, 52, 244);
    ctx.fillStyle = '#151921';
    ctx.fillRect(-10, -76, 20, 48);
    ctx.fillRect(-10, 32, 20, 48);
    ctx.restore();

    // Crisp white "+" crosshair registration ticks along front & lower edge
    ctx.fillStyle = 'rgba(240,245,252,0.88)';
    drawPlus(ctx, 74, h * 0.56, 20, 4);
    drawPlus(ctx, 74, h * 0.24, 10, 3);
    ctx.fillRect(w * 0.34, h - 42, 180, 4);
  });
}

/** Stark white-and-black diagonal herringbone chevron waist flank straps */
function createUescWaistChevronTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_waist_chevron_v1', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#12161f';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#e8edf5';
    const step = 48;
    for (let y = -h; y < h * 2; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w * 0.5, y + 48);
      ctx.lineTo(w, y);
      ctx.lineTo(w, y + 22);
      ctx.lineTo(w * 0.5, y + 70);
      ctx.lineTo(0, y + 22);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp dark edge trim
    ctx.strokeStyle = '#0e131c';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  });
}

/** Muted sage-olive synthetic ballistic weave peeking in the narrow midsection rib gap */
function createUescMidsectionWeaveTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_midsection_weave_v1', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#68765f';
    ctx.fillRect(0, 0, w, h);

    // Vertical dark ballistic harness straps & horizontal rib weave
    ctx.fillStyle = 'rgba(20,26,20,0.34)';
    for (let y = 0; y < h; y += 14) {
      ctx.fillRect(0, y, w, 5);
    }
    ctx.fillStyle = '#1c2320';
    ctx.fillRect(0, 0, 26, h);
    ctx.fillRect(w - 26, 0, 26, h);
    ctx.fillRect(w * 0.5 - 14, 0, 28, h);
  });
}

/** Heavy UESC Navy thigh armor plate with long-axis white crosshair reticle `+` & micro technical markings */
function createUescThighPlateTexture(side: 'L' | 'R'): THREE.CanvasTexture | null {
  return makeCachedCanvasTex(`uesc_thigh_${side}_v1`, 384, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#233866');
    grad.addColorStop(0.5, '#1c2e56');
    grad.addColorStop(1, '#142240');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Crisp panel bevel border
    ctx.strokeStyle = 'rgba(8,13,24,0.65)';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // Long-axis stark white crosshair registration reticle (exact match to reference thighs!)
    const cx = w * 0.5;
    const cy = h * 0.56;
    ctx.fillStyle = 'rgba(240,245,252,0.92)';
    ctx.fillRect(cx - 2, cy - 115, 4, 230);
    ctx.fillRect(cx - 88, cy - 2, 176, 4);
    // Tiny center gap square for precision CAD look
    ctx.fillStyle = '#1c2e56';
    ctx.fillRect(cx - 7, cy - 7, 14, 14);
    ctx.fillStyle = 'rgba(240,245,252,0.9)';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);

    // Upper micro-serial markings ("N+  +++")
    ctx.fillStyle = 'rgba(235,242,250,0.82)';
    ctx.font = '700 24px Consolas, "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(side === 'L' ? 'N4 +++' : 'N3 +++', 34, 54);
    ctx.fillRect(34, 78, 124, 3);

    // Lower technical vent grid box
    ctx.strokeStyle = 'rgba(230,238,248,0.34)';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, h - 98, 96, 56);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(32, h - 98 + i * 14);
      ctx.lineTo(128, h - 98 + i * 14);
      ctx.stroke();
    }
  });
}

/** Upper shin greave plate with bold stark-white `N4` (left) or `N3` (right) code */
function createUescShinPlateTexture(code: 'N4' | 'N3'): THREE.CanvasTexture | null {
  return makeCachedCanvasTex(`uesc_shin_${code}_v1`, 256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#223663');
    grad.addColorStop(1, '#152342');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(8,13,24,0.62)';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // Bold white N4 / N3 code directly under knee
    ctx.fillStyle = '#eef3fa';
    ctx.font = '900 72px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, w * 0.5, 92);

    // Crisp vertical technical stripe & crosshair below
    ctx.fillStyle = 'rgba(235,242,250,0.72)';
    ctx.fillRect(w * 0.5 - 2, 165, 4, 210);
    ctx.fillRect(w * 0.5 - 38, 255, 76, 3);
    drawPlus(ctx, w * 0.5, h - 54, 14, 3);
  });
}

/** Medium cool-grey synthetic armored glove with bold white `6` and `A.R.C.` cream-yellow wrist cuff */
function createUescGloveTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_glove_6_v1', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7b8795';
    ctx.fillRect(0, 0, w, h);

    // Subtle dark rubberized palm/knuckle shadow seams
    ctx.fillStyle = '#5c6673';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#303742';
    ctx.fillRect(0, h - 42, w, 42);

    // Bold stark-white "6" numeral across back of gauntlet (iconic Marathon reference detail!)
    ctx.fillStyle = '#f5f8fc';
    ctx.font = '900 132px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('6', w * 0.5, h * 0.48);

    // Tiny pale yellow-cream "A.R.C." cuff accent band
    ctx.fillStyle = '#dce89a';
    ctx.fillRect(24, h - 34, w - 48, 22);
    ctx.fillStyle = '#181e27';
    ctx.font = '900 18px Consolas, monospace';
    ctx.fillText('A.R.C.', w * 0.5, h - 22);
  });
}

/** Forearm navy vambrace technical stripe texture */
function createUescForearmTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_forearm_v1', 256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1d305a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(8,12,22,0.6)';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Thin white longitudinal alignment rail & micro ticks
    ctx.fillStyle = 'rgba(236,242,250,0.82)';
    ctx.fillRect(w * 0.5 - 2, 32, 4, h - 92);
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(w * 0.5 + 14, 64 + i * 38, 26, 4);
    }
    ctx.font = '700 22px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N02', w * 0.5, h - 36);
  });
}

/** Rear tactical backpack armor panel with UESC micro-stencil & cooling slits */
function createUescBackpackTexture(): THREE.CanvasTexture | null {
  return makeCachedCanvasTex('uesc_backpack_v1', 384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#161d29';
    ctx.fillRect(0, 0, w, h);

    // Navy upper armor hood
    ctx.fillStyle = '#1d2f58';
    ctx.fillRect(24, 24, w - 48, 130);

    // Recessed cooling louver ribs
    ctx.fillStyle = '#0c1018';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(46, 186 + i * 38, w - 92, 20);
    }

    // Crisp white UESC rear technical stencil
    ctx.fillStyle = '#e8eef7';
    ctx.font = '900 48px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', w * 0.5, 78);
    ctx.font = '700 20px Consolas, monospace';
    ctx.fillStyle = '#8da4cc';
    ctx.fillText('SEC // MK-II PACK', w * 0.5, 126);

    ctx.fillStyle = 'rgba(235,242,250,0.75)';
    drawPlus(ctx, 52, h - 42, 10, 3);
    drawPlus(ctx, w - 52, h - 42, 10, 3);
  });
}

// ==================== MAIN SEGMENTED 3D MESH FACTORY ====================

export function createUescTrooperMesh(opts: UescTrooperMeshOptions = {}): UescTrooperRig {
  const { eyeState = 'neutral', castShadows = true, includeScaleRunner = false, bustOnly = false } = opts;

  const root = new THREE.Group();
  root.name = 'uesc_trooper_root';

  // ---- Shared Marathon UESC Materials (Rich Satin Navy + Matte Carbon + Metallic Joints) ----
  const navyArmor = new THREE.MeshStandardMaterial({
    color: '#1f335e',
    roughness: 0.34,
    metalness: 0.28,
  });
  const navyDark = new THREE.MeshStandardMaterial({
    color: '#162445',
    roughness: 0.4,
    metalness: 0.32,
  });
  const carbonBlack = new THREE.MeshStandardMaterial({
    color: '#151a22',
    roughness: 0.62,
    metalness: 0.36,
  });
  const gunmetal = new THREE.MeshStandardMaterial({
    color: '#2b3443',
    roughness: 0.38,
    metalness: 0.72,
  });
  const chromeSteel = new THREE.MeshStandardMaterial({
    color: '#7a8799',
    roughness: 0.28,
    metalness: 0.82,
  });
  const rubberSole = new THREE.MeshStandardMaterial({
    color: '#0e1218',
    roughness: 0.85,
    metalness: 0.12,
  });
  const gloveGrey = new THREE.MeshStandardMaterial({
    color: '#788492',
    roughness: 0.52,
    metalness: 0.16,
  });
  const whiteAccent = new THREE.MeshStandardMaterial({
    color: '#edf2f8',
    roughness: 0.32,
    metalness: 0.14,
  });
  const crimsonGlow = new THREE.MeshStandardMaterial({
    color: '#ff2450',
    emissive: '#e61942',
    emissiveIntensity: 1.85,
    roughness: 0.18,
  });

  // Textured panel materials
  const headSideTex = createUescHeadSideTexture();
  const headSideMat = new THREE.MeshStandardMaterial({
    map: headSideTex,
    color: '#ffffff',
    roughness: 0.36,
    metalness: 0.3,
  });
  const headForeheadTex = createUescHeadForeheadTexture();
  const headForeheadMat = new THREE.MeshStandardMaterial({
    map: headForeheadTex,
    color: '#ffffff',
    roughness: 0.38,
    metalness: 0.28,
  });
  const chestUpperMat = new THREE.MeshStandardMaterial({
    map: createUescChestUpperTexture(),
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.28,
  });
  const chestRBlockMat = new THREE.MeshStandardMaterial({
    map: createUescChestRBlockTexture(),
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.28,
  });
  const flagPatchMat = new THREE.MeshStandardMaterial({
    map: createUescFlagPatchTexture(),
    color: '#ffffff',
    roughness: 0.36,
    metalness: 0.18,
  });
  const shoulderEmblemMat = new THREE.MeshStandardMaterial({
    map: createUescShoulderEmblemTexture(),
    color: '#ffffff',
    roughness: 0.56,
    metalness: 0.24,
  });
  const chevronMat = new THREE.MeshStandardMaterial({
    map: createUescWaistChevronTexture(),
    color: '#ffffff',
    roughness: 0.52,
    metalness: 0.18,
  });
  const midsectionWeaveMat = new THREE.MeshStandardMaterial({
    map: createUescMidsectionWeaveTexture(),
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0.12,
  });
  const thighLMat = new THREE.MeshStandardMaterial({
    map: createUescThighPlateTexture('L'),
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.28,
  });
  const thighRMat = new THREE.MeshStandardMaterial({
    map: createUescThighPlateTexture('R'),
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.28,
  });
  const shinLMat = new THREE.MeshStandardMaterial({
    map: createUescShinPlateTexture('N4'),
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.28,
  });
  const shinRMat = new THREE.MeshStandardMaterial({
    map: createUescShinPlateTexture('N3'),
    color: '#ffffff',
    roughness: 0.34,
    metalness: 0.28,
  });
  const gloveDecalMat = new THREE.MeshStandardMaterial({
    map: createUescGloveTexture(),
    color: '#ffffff',
    roughness: 0.5,
    metalness: 0.15,
  });
  const forearmMat = new THREE.MeshStandardMaterial({
    map: createUescForearmTexture(),
    color: '#ffffff',
    roughness: 0.35,
    metalness: 0.28,
  });
  const backpackMat = new THREE.MeshStandardMaterial({
    map: createUescBackpackTexture(),
    color: '#ffffff',
    roughness: 0.46,
    metalness: 0.36,
  });

  // Collect armor materials for hit-flash & electrical stun shimmer
  const armorMats: THREE.MeshStandardMaterial[] = [
    navyArmor,
    navyDark,
    carbonBlack,
    headSideMat,
    chestUpperMat,
    chestRBlockMat,
    shoulderEmblemMat,
    thighLMat,
    thighRMat,
    shinLMat,
    shinRMat,
    forearmMat,
    backpackMat,
  ];

  const enableShadow = (mesh: THREE.Mesh) => {
    mesh.castShadow = castShadows;
    mesh.receiveShadow = castShadows;
    return mesh;
  };

  // ---- Root Body Pivot ----
  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'bodyPivot';
  root.add(bodyPivot);

  // ==================== 1. ARTICULATED HEAVY ARMORED LEGS (+X Left / -X Right) ====================
  const buildLeg = (side: 1 | -1): UescLegRig => {
    const isLeft = side === 1;
    const hip = new THREE.Group();
    hip.name = isLeft ? 'leftLeg_hip' : 'rightLeg_hip';
    hip.position.set(side * 0.195, UESC_TROOPER_CONSTANTS.HIP_Y, 0);

    // Mechanical hip socket ball + horizontal servo axle bridging seamlessly into pelvis
    const hipBall = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), carbonBlack));
    hip.add(hipBall);
    const hipAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), gunmetal);
    hipAxle.rotation.z = Math.PI / 2;
    hipAxle.position.set(-side * 0.06, 0, 0);
    hip.add(hipAxle);

    // Matte-carbon synthetic thigh musculature core
    const thighCore = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.094, 0.45, 12), carbonBlack));
    thighCore.position.set(0, -0.23, 0);
    hip.add(thighCore);

    // Heavy faceted UESC Navy outer & front thigh carapace
    const thighArmor = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.225, 0.41, 0.25, 0.042, 2), navyArmor)
    );
    thighArmor.position.set(side * 0.025, -0.215, 0.015);
    hip.add(thighArmor);

    // Flush front crosshair-reticle thigh plate (`+` reticle clearly visible from front/3-4!)
    const thighFrontDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.195, 0.34),
      isLeft ? thighLMat : thighRMat
    );
    thighFrontDecal.position.set(side * 0.025, -0.215, 0.143);
    hip.add(thighFrontDecal);

    // Outer-flank angled thigh plate with crosshair & vents
    const thighSideDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.32),
      isLeft ? thighLMat : thighRMat
    );
    thighSideDecal.rotation.y = side * (Math.PI / 2);
    thighSideDecal.position.set(side * 0.14, -0.215, 0.015);
    hip.add(thighSideDecal);

    // Outer hip tactical armor flange + ribbed vent insert
    const hipFlange = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.055, 0.17, 0.19, 0.016, 2), navyDark)
    );
    hipFlange.position.set(side * 0.135, -0.1, -0.01);
    hip.add(hipFlange);

    // Rear thigh hydraulic piston cylinder
    const thighPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.32, 8), chromeSteel);
    thighPiston.position.set(0, -0.23, -0.115);
    hip.add(thighPiston);

    // ---- Knee Hinge Pivot ----
    const knee = new THREE.Group();
    knee.name = isLeft ? 'leftLeg_knee' : 'rightLeg_knee';
    knee.position.set(0, -0.46, 0.01);
    hip.add(knee);

    // Dual mechanical side servo drums
    const kneeDrum = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.2, 12), gunmetal));
    kneeDrum.rotation.z = Math.PI / 2;
    knee.add(kneeDrum);
    const kneeHub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 10), chromeSteel);
    kneeHub.rotation.z = Math.PI / 2;
    knee.add(kneeHub);

    // Sculpted beveled knee guard cap (matte carbon base + navy crest)
    const kneeShieldBase = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.165, 0.17, 0.11, 0.032, 2), carbonBlack)
    );
    kneeShieldBase.position.set(0, 0.015, 0.095);
    knee.add(kneeShieldBase);
    const kneeCrest = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.135, 0.11, 0.05, 0.02, 2), navyArmor)
    );
    kneeCrest.position.set(0, 0.025, 0.135);
    knee.add(kneeCrest);

    // Tapered matte-carbon inner shin column + rear hydraulic calf damper
    const shinCore = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.4, 12), carbonBlack));
    shinCore.position.set(0, -0.21, -0.01);
    knee.add(shinCore);
    const calfPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8), chromeSteel);
    calfPiston.position.set(0, -0.21, -0.095);
    knee.add(calfPiston);

    // Multi-layered UESC Navy front shin greave + `N4` / `N3` stencil plate
    const shinGreave = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.185, 0.36, 0.2, 0.038, 2), navyArmor)
    );
    shinGreave.position.set(side * 0.008, -0.215, 0.015);
    knee.add(shinGreave);

    const shinDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.31), isLeft ? shinLMat : shinRMat);
    shinDecal.position.set(side * 0.008, -0.215, 0.118);
    knee.add(shinDecal);

    // Rear calf armored fin shroud
    const calfCowl = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.22, 0.08, 0.024, 2), navyDark)
    );
    calfCowl.position.set(0, -0.17, -0.095);
    calfCowl.rotation.x = 0.14;
    knee.add(calfCowl);

    // ---- Ankle Pivot (world y = 0.99 - 0.46 - 0.42 = 0.11 m) ----
    const ankle = new THREE.Group();
    ankle.name = isLeft ? 'leftLeg_ankle' : 'rightLeg_ankle';
    ankle.position.set(0, -0.42, -0.01);
    knee.add(ankle);

    const ankleDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.15, 10), gunmetal);
    ankleDrum.rotation.z = Math.PI / 2;
    ankle.add(ankleDrum);

    // Heavy armored heel & midfoot rubber sole (bottom exact flush at y = 0.000 m!)
    const heelSole = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.175, 0.07, 0.2, 0.022, 2), rubberSole)
    );
    heelSole.position.set(0, -0.075, -0.015);
    ankle.add(heelSole);

    // Navy ankle cuff / instep shell
    const instepArmor = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.158, 0.08, 0.17, 0.026, 2), navyArmor)
    );
    instepArmor.position.set(0, -0.025, 0.025);
    instepArmor.rotation.x = 0.15;
    ankle.add(instepArmor);

    // ---- Articulated Toe Pivot (bottom exact flush at y = 0.000 m!) ----
    const toePivot = new THREE.Group();
    toePivot.name = isLeft ? 'leftLeg_toe' : 'rightLeg_toe';
    toePivot.position.set(0, -0.075, 0.085);
    ankle.add(toePivot);

    const toeSole = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.168, 0.064, 0.14, 0.02, 2), rubberSole)
    );
    toeSole.position.set(0, -0.003, 0.055);
    toePivot.add(toeSole);

    const toeCap = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.15, 0.052, 0.12, 0.02, 2), navyDark)
    );
    toeCap.position.set(0, 0.022, 0.045);
    toeCap.rotation.x = 0.18;
    toePivot.add(toeCap);

    return { hip, knee, ankle, toePivot };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  if (!bustOnly) {
    bodyPivot.add(leftLeg.hip, rightLeg.hip);
  }

  // ==================== 2. PELVIS, MODULAR WAIST POUCHES & CHEVRON FLANKS ====================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'pelvisGroup';
  pelvisGroup.position.set(0, UESC_TROOPER_CONSTANTS.PELVIS_Y, 0);

  const pelvisCore = enableShadow(
    new THREE.Mesh(createChamferedFrustumGeometry(0.36, 0.28, 0.48, 0.34, 0.18, 0.05, 0.06), carbonBlack)
  );
  pelvisCore.position.set(0, -0.08, 0);
  pelvisGroup.add(pelvisCore);

  // Armored navy pelvic groin guard & rear hip cowl
  const codpiece = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.18, 0.16, 0.035, 2), navyDark)
  );
  codpiece.position.set(0, -0.03, 0.11);
  pelvisGroup.add(codpiece);

  const rearPelvisPlate = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.38, 0.15, 0.12, 0.03, 2), navyDark)
  );
  rearPelvisPlate.position.set(0, 0.0, -0.15);
  pelvisGroup.add(rearPelvisPlate);

  // 5 Modular Chamfered UESC Navy Tactical Waist Belt Boxes (exact layered silhouette from reference!)
  const pouchConfigs: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; ry: number }> = [
    { x: -0.135, y: 0.065, z: 0.2, w: 0.185, h: 0.135, d: 0.115, ry: -0.14 },
    { x: 0.135, y: 0.065, z: 0.2, w: 0.185, h: 0.135, d: 0.115, ry: 0.14 },
    { x: -0.275, y: 0.06, z: 0.03, w: 0.115, h: 0.13, d: 0.19, ry: -0.1 },
    { x: 0.275, y: 0.06, z: 0.03, w: 0.115, h: 0.13, d: 0.19, ry: 0.1 },
    { x: 0, y: 0.065, z: -0.2, w: 0.32, h: 0.13, d: 0.11, ry: 0 },
  ];
  for (const p of pouchConfigs) {
    const pouch = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(p.w, p.h, p.d, 0.024, 2), navyArmor)
    );
    pouch.position.set(p.x, p.y, p.z);
    pouch.rotation.y = p.ry;
    pelvisGroup.add(pouch);

    // Small dark mechanical latch clasp on front of each box
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.28, 0.036, 0.02), gunmetal);
    clasp.position.set(p.x, p.y + 0.02, p.z + (p.z >= 0 ? p.d * 0.48 : -p.d * 0.48));
    pelvisGroup.add(clasp);
  }

  // Iconic Oblique Black-and-White Diagonal Chevron Flank Straps beneath ribs (`///`)
  for (const sx of [-1, 1]) {
    const chevWrap = new THREE.Group();
    chevWrap.position.set(sx * 0.275, 0.105, 0.145);
    chevWrap.rotation.set(0.08, sx * 0.78, -sx * 0.24);
    const chevStrap = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.165, 0.13, 0.042, 0.01, 2), chevronMat)
    );
    chevWrap.add(chevStrap);
    pelvisGroup.add(chevWrap);
  }

  if (!bustOnly) {
    bodyPivot.add(pelvisGroup);
  }

  // ==================== 3. WAIST SPINE, BROAD LAYERED CHEST & SLOPED BACKPACK ====================
  const waistPivot = new THREE.Group();
  waistPivot.name = 'waistPivot';
  waistPivot.position.set(0, UESC_TROOPER_CONSTANTS.WAIST_Y, 0);
  bodyPivot.add(waistPivot);

  const upperBody = new THREE.Group();
  upperBody.name = 'upperBody';
  waistPivot.add(upperBody);

  // Recessed matte-carbon abdominal spine + exposed sage-olive synthetic ballistic weave strips
  const abdomenCore = enableShadow(
    new THREE.Mesh(createChamferedFrustumGeometry(0.36, 0.26, 0.46, 0.32, 0.22, 0.05, 0.06), carbonBlack)
  );
  abdomenCore.position.set(0, 0.0, 0);
  upperBody.add(abdomenCore);

  // Exposed muted sage-olive ballistic weave pads visible in the midsection seam (exact reference color!)
  const weaveFront = new THREE.Mesh(createRoundedBoxGeometry(0.34, 0.13, 0.04, 0.012, 2), midsectionWeaveMat);
  weaveFront.position.set(0, 0.11, 0.148);
  upperBody.add(weaveFront);
  for (const sx of [-1, 1]) {
    const weaveSide = new THREE.Mesh(createRoundedBoxGeometry(0.04, 0.13, 0.19, 0.01, 2), midsectionWeaveMat);
    weaveSide.position.set(sx * 0.205, 0.11, 0.02);
    upperBody.add(weaveSide);
  }

  // Broad Sculpted Heavy Ballistic Upper Chest Core
  const chestCore = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.56, 0.42, 0.34, 0.055, 2), carbonBlack)
  );
  chestCore.position.set(0, 0.39, -0.01);
  upperBody.add(chestCore);

  // Thick Chamfered Faceted UESC Navy Upper Breastplate (sloped chest profile!)
  const breastplate = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.52, 0.34, 0.2, 0.045, 2), navyArmor)
  );
  breastplate.position.set(0, 0.425, 0.115);
  breastplate.rotation.x = -0.1;
  upperBody.add(breastplate);

  // Flush front chest supergraphics plate (`05`, `Earth / Mars / Venus`)
  const chestUpperDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.285), chestUpperMat);
  chestUpperDecal.position.set(0, 0.428, 0.219);
  chestUpperDecal.rotation.x = -0.1;
  upperBody.add(chestUpperDecal);

  // Protruding Lower-Chest Modular `R` Trauma Block directly beneath upper breastplate
  const rBlock = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.145, 0.12, 0.026, 2), navyArmor)
  );
  rBlock.position.set(0, 0.22, 0.175);
  rBlock.rotation.x = 0.05;
  upperBody.add(rBlock);

  const rBlockDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.12), chestRBlockMat);
  rBlockDecal.position.set(0, 0.22, 0.238);
  rBlockDecal.rotation.x = 0.05;
  upperBody.add(rBlockDecal);

  // Side rib armor plates flanking the torso
  for (const sx of [-1, 1]) {
    const ribPlate = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.08, 0.26, 0.24, 0.022, 2), navyDark)
    );
    ribPlate.position.set(sx * 0.285, 0.35, 0.01);
    upperBody.add(ribPlate);
  }

  // Collar Gorget Rim & Left Clavicle UESC Flag Insignia Patch
  const gorgetBack = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.34, 0.11, 0.24, 0.032, 2), navyDark)
  );
  gorgetBack.position.set(0, 0.585, -0.02);
  upperBody.add(gorgetBack);

  const leftClaviclePad = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.125, 0.082, 0.07, 0.014, 2), navyDark)
  );
  leftClaviclePad.position.set(0.205, 0.555, 0.175);
  leftClaviclePad.rotation.set(-0.14, 0.16, -0.08);
  upperBody.add(leftClaviclePad);

  const flagPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.094, 0.064), flagPatchMat);
  flagPatch.position.set(0.21, 0.559, 0.214);
  flagPatch.rotation.set(-0.14, 0.16, -0.08);
  upperBody.add(flagPatch);

  // ---- Sloped Rearward-Cantilevered Tactical Backpack + Articulated Dorsal Comms Mast ----
  const backpackGroup = new THREE.Group();
  backpackGroup.name = 'backpackGroup';
  backpackGroup.position.set(0, 0.38, -0.245);
  backpackGroup.rotation.x = 0.16; // Iconic Marathon angled backpack cant!

  const packMain = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.46, 0.22, 0.042, 2), carbonBlack)
  );
  backpackGroup.add(packMain);

  const packRearDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.4), backpackMat);
  packRearDecal.rotation.y = Math.PI;
  packRearDecal.position.set(0, 0, -0.113);
  backpackGroup.add(packRearDecal);

  // Twin beveled side thruster/battery cowls on backpack
  for (const sx of [-1, 1]) {
    const sideCowl = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.085, 0.36, 0.17, 0.022, 2), navyDark)
    );
    sideCowl.position.set(sx * 0.22, 0.02, 0.01);
    backpackGroup.add(sideCowl);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.07, 10), gunmetal);
    nozzle.position.set(sx * 0.13, -0.24, -0.02);
    backpackGroup.add(nozzle);
  }

  // Articulated Dorsal Comms Antenna Mast (upper left of pack)
  const antennaPivot = new THREE.Group();
  antennaPivot.name = 'antennaPivot';
  antennaPivot.position.set(0.16, 0.22, -0.04);
  const antBase = new THREE.Mesh(createRoundedBoxGeometry(0.055, 0.07, 0.06, 0.012, 2), gunmetal);
  antennaPivot.add(antBase);
  const antRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.34, 8), carbonBlack);
  antRod.position.set(0, 0.18, -0.02);
  antRod.rotation.x = -0.16;
  antennaPivot.add(antRod);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), crimsonGlow);
  antTip.position.set(0, 0.35, -0.046);
  antennaPivot.add(antTip);
  backpackGroup.add(antennaPivot);

  upperBody.add(backpackGroup);

  // ==================== 4. ARTICULATED NECK & CANTILEVERED `UESC` HEAD CASSETTE ====================
  const neckPivot = new THREE.Group();
  neckPivot.name = 'neckPivot';
  neckPivot.position.set(0, UESC_TROOPER_CONSTANTS.NECK_Y, 0.01);
  upperBody.add(neckPivot);

  const neckSpine = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.16, 10), gunmetal));
  neckSpine.position.set(0, 0.06, -0.01);
  neckPivot.add(neckSpine);

  // Twin angled hydraulic clavicle-to-skull piston struts
  for (const sx of [-1, 1]) {
    const neckPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.15, 8), chromeSteel);
    neckPiston.position.set(sx * 0.065, 0.055, 0.035);
    neckPiston.rotation.z = sx * 0.22;
    neckPiston.rotation.x = -0.18;
    neckPivot.add(neckPiston);
  }

  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, UESC_TROOPER_CONSTANTS.HEAD_Y, 0.01);
  neckPivot.add(headPivot);

  // Contoured Cybernetic Lower Face / Mandible Core beneath the head cassette (exact Figure 2 detail!)
  const jawCore = enableShadow(
    new THREE.Mesh(createChamferedFrustumGeometry(0.115, 0.125, 0.155, 0.175, 0.125, 0.022, 0.024), carbonBlack)
  );
  jawCore.position.set(0, -0.095, 0.03);
  headPivot.add(jawCore);

  const chinPlate = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.09, 0.068, 0.065, 0.016, 2), gunmetal)
  );
  chinPlate.position.set(0, -0.065, 0.095);
  chinPlate.rotation.x = 0.14;
  headPivot.add(chinPlate);

  // Subtle side cybernetic cheek struts
  for (const sx of [-1, 1]) {
    const cheekStrut = new THREE.Mesh(createRoundedBoxGeometry(0.032, 0.085, 0.09, 0.008, 2), gunmetal);
    cheekStrut.position.set(sx * 0.082, -0.055, 0.035);
    headPivot.add(cheekStrut);
  }

  // Iconic Tall-Front, Rearward-Cantilevered Boxy `UESC` Head Cassette!
  const cassetteBody = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.205, 0.275, 0.44, 0.026, 2), navyDark)
  );
  cassetteBody.position.set(0, 0.075, -0.065);
  headPivot.add(cassetteBody);

  // Top optical ridge rail & rear cassette cap
  const topRail = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.145, 0.028, 0.38, 0.008, 2), carbonBlack)
  );
  topRail.position.set(0, 0.215, -0.07);
  headPivot.add(topRail);

  const rearCap = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.185, 0.22, 0.06, 0.018, 2), carbonBlack)
  );
  rearCap.position.set(0, 0.075, -0.285);
  headPivot.add(rearCap);

  // Twin subtle crimson rear cassette status pips
  for (const sx of [-1, 1]) {
    const rearPip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.048, 0.014), crimsonGlow);
    rearPip.position.set(sx * 0.052, 0.085, -0.316);
    headPivot.add(rearPip);
  }

  // Crisp left-to-right `UESC` side flank plates on BOTH +X and -X sides (zero mirroring!)
  const headLeftSide = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.225), headSideMat);
  headLeftSide.rotation.y = Math.PI / 2;
  headLeftSide.position.set(0.106, 0.075, -0.065);
  headPivot.add(headLeftSide);

  const headRightSide = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.225), headSideMat);
  headRightSide.rotation.y = -Math.PI / 2;
  headRightSide.position.set(-0.106, 0.075, -0.065);
  headPivot.add(headRightSide);

  // Forehead white crosshair registration grid cap above the visor
  const foreheadPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.175, 0.078), headForeheadMat);
  foreheadPlate.position.set(0, 0.162, 0.158);
  headPivot.add(foreheadPlate);

  // Recessed dark visor bezel framing the 3-state glowing optical pixel sigil screen
  const visorBezel = new THREE.Mesh(createRoundedBoxGeometry(0.185, 0.165, 0.032, 0.01, 2), carbonBlack);
  visorBezel.position.set(0, 0.038, 0.15);
  headPivot.add(visorBezel);

  // 3-State Glowing Pixel Eye Sigil Screen
  const eyeTexNeutral = createUescEyeSigilTexture('neutral');
  const eyeTexSuspicious = createUescEyeSigilTexture('suspicious');
  const eyeTexCombat = createUescEyeSigilTexture('combat');

  const eyeMat = new THREE.MeshBasicMaterial({
    map: eyeTexNeutral,
    color: '#ffffff',
  });
  const eyeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.158, 0.142), eyeMat);
  eyeScreen.position.set(0, 0.038, 0.169);
  headPivot.add(eyeScreen);

  // ---- Multi-Streak Horizontal Neon Magenta-Crimson Anamorphic Lens Flare Group ----
  const flareGroup = new THREE.Group();
  flareGroup.name = 'anamorphicFlareGroup';
  flareGroup.position.set(0, 0.038, 0.184);

  const flareTex = createUescAnamorphicFlareTexture();
  const flarePrimaryMat = new THREE.MeshBasicMaterial({
    map: flareTex,
    color: '#ff2b78',
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const flareCoreMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.28), flarePrimaryMat);
  flareGroup.add(flareCoreMesh);

  const flareSecondaryMat = new THREE.MeshBasicMaterial({
    map: flareTex,
    color: '#ffb0d0',
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const flareThinStreak = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.085), flareSecondaryMat);
  flareThinStreak.position.z = 0.006;
  flareGroup.add(flareThinStreak);

  // Subtle combat corner target reticles around the blazing crimson eye (matching Figure 4!)
  const bracketMat = new THREE.MeshBasicMaterial({
    color: '#ff245c',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const hBar = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.009), bracketMat);
      hBar.position.set(sx * 0.135, sy * 0.105, 0.008);
      flareGroup.add(hBar);
      const vBar = new THREE.Mesh(new THREE.PlaneGeometry(0.009, 0.055), bracketMat);
      vBar.position.set(sx * 0.158, sy * 0.082, 0.008);
      flareGroup.add(vBar);
    }
  }

  headPivot.add(flareGroup);

  // ==================== 5. INDEPENDENT MATTE-BLACK SHOULDER ARMOR CAPS (+ COBALT EMBLEM) ====================
  const buildShoulderArmor = (side: 1 | -1): THREE.Group => {
    const capGrp = new THREE.Group();
    capGrp.name = side === 1 ? 'lShoulderArmor' : 'rShoulderArmor';
    capGrp.position.set(side * 0.36, 0.48, 0.0);
    capGrp.rotation.z = -side * 0.14;

    // Rounded-dome matte-charcoal ballistic deltoid cap
    const dome = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.27, 0.29, 0.075, 3), carbonBlack)
    );
    capGrp.add(dome);

    // Crisp white top contour accent bar
    const topLoop = new THREE.Mesh(createRoundedBoxGeometry(0.11, 0.022, 0.17, 0.008, 2), whiteAccent);
    topLoop.position.set(side * 0.02, 0.132, 0);
    capGrp.add(topLoop);

    // Outer shoulder deltoid decal carrying the bold Electric Cobalt-Blue emblem + white `+` crosshairs!
    const emblemPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), shoulderEmblemMat);
    emblemPlate.rotation.y = side * (Math.PI / 2);
    emblemPlate.position.set(side * 0.123, -0.015, 0);
    capGrp.add(emblemPlate);

    // Lower ballistic bicep guard lip
    const lowerLip = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.21, 0.12, 0.24, 0.032, 2), carbonBlack)
    );
    lowerLip.position.set(side * 0.01, -0.14, 0);
    capGrp.add(lowerLip);

    return capGrp;
  };

  const lShoulderArmor = buildShoulderArmor(1);
  const rShoulderArmor = buildShoulderArmor(-1);
  upperBody.add(lShoulderArmor, rShoulderArmor);

  // ==================== 6. SEGMENTED LEFT SUPPORT ARM (+X) + ICONIC GREY `6` GLOVE ====================
  const leftArm = new THREE.Group();
  leftArm.name = 'leftArm';
  leftArm.position.set(0.37, UESC_TROOPER_CONSTANTS.SHOULDER_Y, 0);
  // Natural poised tactical rest stance showing the grey `6` left gauntlet clearly!
  leftArm.rotation.set(-0.08, 0.0, -0.06);

  const lShoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), carbonBlack);
  leftArm.add(lShoulderBall);

  const lBicep = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.27, 10), carbonBlack));
  lBicep.position.set(0, -0.14, 0.01);
  leftArm.add(lBicep);

  const lElbow = new THREE.Group();
  lElbow.name = 'lElbow';
  lElbow.position.set(0, -0.27, 0.02);
  lElbow.rotation.set(-0.28, 0, 0);
  leftArm.add(lElbow);

  const lElbowDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.13, 10), gunmetal);
  lElbowDrum.rotation.z = Math.PI / 2;
  lElbow.add(lElbowDrum);

  const lForearmCore = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.24, 10), carbonBlack));
  lForearmCore.position.set(0, -0.12, 0);
  lElbow.add(lForearmCore);

  // Sculpted chamfered UESC Navy forearm vambrace
  const lVambrace = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.135, 0.24, 0.15, 0.032, 2), navyArmor)
  );
  lVambrace.position.set(0.008, -0.12, 0.006);
  lElbow.add(lVambrace);

  const lVambraceDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.2), forearmMat);
  lVambraceDecal.rotation.y = Math.PI / 2;
  lVambraceDecal.position.set(0.079, -0.12, 0.006);
  lElbow.add(lVambraceDecal);

  // Articulated Left Wrist & Medium Cool-Grey `6` / `A.R.C.` Armored Glove!
  const lWrist = new THREE.Group();
  lWrist.name = 'lWrist';
  lWrist.position.set(0, -0.25, 0.01);
  lWrist.rotation.set(0.08, 0.36, -0.06);
  lElbow.add(lWrist);

  const lWristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.048, 10), gunmetal);
  lWrist.add(lWristCuff);

  const lHandBack = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.118, 0.132, 0.102, 0.026, 2), gloveGrey)
  );
  lHandBack.position.set(0.008, -0.072, 0.012);
  lWrist.add(lHandBack);

  // Iconic stark-white `6` + `A.R.C.` decal on outer & front face of left glove!
  const lGloveOuterDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.094, 0.11), gloveDecalMat);
  lGloveOuterDecal.rotation.y = Math.PI / 2;
  lGloveOuterDecal.position.set(0.07, -0.072, 0.012);
  lWrist.add(lGloveOuterDecal);

  const lGloveFrontDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.098, 0.11), gloveDecalMat);
  lGloveFrontDecal.position.set(0.008, -0.072, 0.066);
  lWrist.add(lGloveFrontDecal);

  // Articulated curled finger block + thumb block
  const lFingers = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.096, 0.082, 0.074, 0.018, 2), carbonBlack)
  );
  lFingers.position.set(-0.006, -0.148, 0.018);
  lFingers.rotation.z = -0.18;
  lWrist.add(lFingers);

  const lThumb = new THREE.Mesh(createRoundedBoxGeometry(0.038, 0.066, 0.046, 0.01, 2), gloveGrey);
  lThumb.position.set(-0.052, -0.082, 0.04);
  lThumb.rotation.set(-0.22, 0, -0.32);
  lWrist.add(lThumb);

  upperBody.add(leftArm);

  // ==================== 7. SEGMENTED RIGHT WEAPON ARM (-X) + UESC PULSE CARBINE ====================
  const weaponArm = new THREE.Group();
  weaponArm.name = 'weaponArm';
  weaponArm.position.set(-0.37, UESC_TROOPER_CONSTANTS.SHOULDER_Y, 0);
  // Poised patrol low-ready hold clear of chest stencils & right waist pouch!
  weaponArm.rotation.set(-0.18, -0.06, 0.08);

  const rShoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), carbonBlack);
  weaponArm.add(rShoulderBall);

  const rBicep = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.27, 10), carbonBlack));
  rBicep.position.set(0, -0.14, 0.01);
  weaponArm.add(rBicep);

  const rElbow = new THREE.Group();
  rElbow.name = 'rElbow';
  rElbow.position.set(0, -0.27, 0.02);
  rElbow.rotation.set(-0.62, 0.02, 0);
  weaponArm.add(rElbow);

  const rElbowDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.13, 10), gunmetal);
  rElbowDrum.rotation.z = Math.PI / 2;
  rElbow.add(rElbowDrum);

  const rForearmCore = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.24, 10), carbonBlack));
  rForearmCore.position.set(0, -0.12, 0);
  rElbow.add(rForearmCore);

  const rVambrace = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.135, 0.24, 0.15, 0.032, 2), navyArmor)
  );
  rVambrace.position.set(-0.008, -0.12, 0.006);
  rElbow.add(rVambrace);

  const rVambraceDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.2), forearmMat);
  rVambraceDecal.rotation.y = -Math.PI / 2;
  rVambraceDecal.position.set(-0.079, -0.12, 0.006);
  rElbow.add(rVambraceDecal);

  // Articulated Right Trigger Wrist & Tactical Grey Glove
  const rWrist = new THREE.Group();
  rWrist.name = 'rWrist';
  rWrist.position.set(0, -0.25, 0.01);
  rElbow.add(rWrist);

  const rWristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.045, 10), gunmetal);
  rWrist.add(rWristCuff);

  const rHand = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.1, 0.105, 0.092, 0.024, 2), gloveGrey)
  );
  rHand.position.set(0, -0.055, 0.015);
  rWrist.add(rHand);

  const rGloveOuterDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.078, 0.088), gloveDecalMat);
  rGloveOuterDecal.rotation.y = -Math.PI / 2;
  rGloveOuterDecal.position.set(-0.053, -0.055, 0.015);
  rWrist.add(rGloveOuterDecal);

  // ---- Brutalist Marathon UESC Tactical Pulse Carbine (`rifleGroup` + `rifleSlide` + `muzzleObj`) ----
  const rifleGroup = new THREE.Group();
  rifleGroup.name = 'uescRifleGroup';
  // Mounted cleanly forward of right trigger hand, pitched slightly downward clear of waist pouches
  rifleGroup.position.set(-0.02, -0.08, 0.14);
  rifleGroup.rotation.set(0.84, 0.0, 0.0);

  // Lower & Upper Chamfered Matte-Carbon / Navy Receiver
  const receiverLower = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.088, 0.135, 0.48, 0.018, 2), carbonBlack)
  );
  rifleGroup.add(receiverLower);

  const receiverUpper = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.098, 0.095, 0.52, 0.02, 2), navyDark)
  );
  receiverUpper.position.set(0, 0.045, 0.06);
  rifleGroup.add(receiverUpper);

  // Collapsible Heavy Stock + Angled Pistol Grip + Curved Magazine
  const stockBody = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.072, 0.115, 0.22, 0.016, 2), gunmetal)
  );
  stockBody.position.set(0, 0.005, -0.32);
  rifleGroup.add(stockBody);

  const stockPad = new THREE.Mesh(createRoundedBoxGeometry(0.078, 0.14, 0.036, 0.01, 2), rubberSole);
  stockPad.position.set(0, -0.005, -0.43);
  rifleGroup.add(stockPad);

  const pistolGrip = new THREE.Mesh(createRoundedBoxGeometry(0.054, 0.135, 0.068, 0.012, 2), carbonBlack);
  pistolGrip.position.set(0, -0.095, -0.11);
  pistolGrip.rotation.x = 0.24;
  rifleGroup.add(pistolGrip);

  const boxMag = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.056, 0.165, 0.086, 0.012, 2), gunmetal)
  );
  boxMag.position.set(0, -0.125, 0.075);
  boxMag.rotation.x = -0.18;
  rifleGroup.add(boxMag);

  // Top Tactical Holo-Optic Housing + Subtle Crimson Sight Emitter + Carry Rail
  const opticHousing = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.056, 0.062, 0.16, 0.012, 2), carbonBlack)
  );
  opticHousing.position.set(0, 0.12, 0.02);
  rifleGroup.add(opticHousing);
  const opticLens = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.016), crimsonGlow);
  opticLens.position.set(0, 0.122, 0.102);
  rifleGroup.add(opticLens);

  // Side UESC white alignment stripe on receiver flanks
  for (const sx of [-1, 1]) {
    const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.018, 0.26), whiteAccent);
    flankStripe.position.set(sx * 0.051, 0.048, 0.12);
    rifleGroup.add(flankStripe);
  }

  // Moving Recoil Barrel Slide Assembly (`rifleSlide`)
  const rifleSlide = new THREE.Group();
  rifleSlide.name = 'rifleSlide';
  rifleGroup.add(rifleSlide);

  const handguard = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.09, 0.105, 0.3, 0.018, 2), navyArmor)
  );
  handguard.position.set(0, 0.022, 0.36);
  rifleSlide.add(handguard);

  const barrelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.24, 10), gunmetal);
  barrelTube.rotation.x = Math.PI / 2;
  barrelTube.position.set(0, 0.032, 0.56);
  rifleSlide.add(barrelTube);

  const muzzleBrake = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.056, 0.058, 0.095, 0.01, 2), carbonBlack)
  );
  muzzleBrake.position.set(0, 0.032, 0.69);
  rifleSlide.add(muzzleBrake);

  // Exact world-space muzzle origin for plasma projectile tracers
  const muzzleObj = new THREE.Object3D();
  muzzleObj.name = 'muzzleObj';
  muzzleObj.position.set(0, 0.032, 0.745);
  rifleSlide.add(muzzleObj);

  // Hidden 3D Crimson Starburst Muzzle Flash (scaled to 0.0001 when hidden so Box3 stays tight!)
  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.name = 'muzzleFlashGroup';
  muzzleFlashGroup.position.set(0, 0.032, 0.775);
  const flashMat = new THREE.MeshBasicMaterial({
    color: '#ff2b5e',
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let fi = 0; fi < 3; fi++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.095), flashMat);
    fin.rotation.z = (fi * Math.PI) / 3;
    muzzleFlashGroup.add(fin);
  }
  muzzleFlashGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), flashMat));
  muzzleFlashGroup.visible = false;
  muzzleFlashGroup.scale.setScalar(0.0001);
  rifleSlide.add(muzzleFlashGroup);

  if (!bustOnly) {
    rWrist.add(rifleGroup);
    upperBody.add(weaponArm);
  }

  // ---- Optional 1.8m Runner Scale Silhouette (Studio Inspector Only) ----
  if (includeScaleRunner) {
    const scaleRunner = createRunnerScaleSilhouette();
    scaleRunner.position.set(0.92, 0, 0.02);
    root.add(scaleRunner);
  }

  // ---- 3-State Optical Pixel Eye Sigil + Anamorphic Flare Controller ----
  const setEyeState = (state: UescEyeState, timeSec = 0): void => {
    if (state === 'stunned') {
      const alt = Math.floor(timeSec * 24) % 2 === 0;
      eyeMat.map = eyeTexSuspicious;
      eyeMat.color.set(alt ? '#67e8f9' : '#f0abfc');
      eyeMat.needsUpdate = true;
      flareGroup.visible = false;
      flareGroup.scale.setScalar(0.0001);
    } else if (state === 'combat_flare') {
      eyeMat.map = eyeTexCombat;
      eyeMat.color.set('#ffffff');
      eyeMat.needsUpdate = true;
      flareGroup.visible = true;
      const pulse = timeSec > 0 ? 1.0 + Math.sin(timeSec * 16) * 0.14 : 1.0;
      const pulseY = timeSec > 0 ? 0.94 + Math.sin(timeSec * 22) * 0.12 : 1.0;
      flareGroup.scale.set(pulse, pulseY, 1);
    } else if (state === 'combat') {
      eyeMat.map = eyeTexCombat;
      eyeMat.color.set('#ffffff');
      eyeMat.needsUpdate = true;
      flareGroup.visible = false;
      flareGroup.scale.setScalar(0.0001);
    } else if (state === 'suspicious') {
      eyeMat.map = eyeTexSuspicious;
      eyeMat.color.set('#ffffff');
      eyeMat.needsUpdate = true;
      flareGroup.visible = false;
      flareGroup.scale.setScalar(0.0001);
    } else {
      eyeMat.map = eyeTexNeutral;
      eyeMat.color.set('#ffffff');
      eyeMat.needsUpdate = true;
      flareGroup.visible = false;
      flareGroup.scale.setScalar(0.0001);
    }
  };

  // Apply initial eye state cleanly
  setEyeState(eyeState);

  return {
    root,
    bodyPivot,
    pelvisGroup,
    waistPivot,
    upperBody,
    backpackGroup,
    antennaPivot,
    neckPivot,
    headPivot,
    lShoulderArmor,
    rShoulderArmor,
    weaponArm,
    rElbow,
    rWrist,
    rifleGroup,
    rifleSlide,
    muzzleObj,
    muzzleFlashGroup,
    leftArm,
    lElbow,
    lWrist,
    leftLeg,
    rightLeg,
    eyeMat,
    flareGroup,
    flareCoreMesh,
    armorMats,
    setEyeState,
  };
}

// ==================== 6-PANEL STUDIO TURNAROUND SCENE BUILDER ====================

export interface UescTrooperStudioScenes {
  heroScaleSlot: THREE.Group;
  cleanTrooperSlot: THREE.Group;
  combatMacroSlot: THREE.Group;
  combatMacroRig: UescTrooperRig;
  eyeStatesSlot: THREE.Group;
}

/**
 * Builds the 4 dedicated studio showcase slots for `?modelInspect=prop:uesc_trooper`:
 *  - Slot 0: Neutral Trooper beside 1.8m Runner Scale silhouette
 *  - Slot 1: Standalone Neutral Trooper for unobstructed Front / Side / Rear elevations
 *  - Slot 2: Combat-Flare Trooper for Head & Chest Macro close-up
 *  - Slot 3: 3-Bust Eye Sigil Comparison (Neutral White | Suspicious Yellow | Combat Red + Flare)
 */
export function createUescTrooperStudioScenes(): UescTrooperStudioScenes {
  const heroRig = createUescTrooperMesh({
    eyeState: 'neutral',
    castShadows: true,
    includeScaleRunner: true,
  });

  const cleanRig = createUescTrooperMesh({
    eyeState: 'neutral',
    castShadows: true,
  });

  const combatMacroRig = createUescTrooperMesh({
    eyeState: 'combat_flare',
    castShadows: true,
  });

  // Slot 3: Side-by-side 3-state upper-bust showcase mirroring the Bungie Marathon reference sheet!
  const eyeStatesSlot = new THREE.Group();
  eyeStatesSlot.name = 'uesc_eye_states_comparison';

  const states: Array<{ state: UescEyeState; x: number; yaw: number }> = [
    { state: 'neutral', x: -1.08, yaw: 0.34 },
    { state: 'suspicious', x: 0.0, yaw: 0.22 },
    { state: 'combat_flare', x: 1.08, yaw: 0.14 },
  ];

  for (const s of states) {
    const bustRig = createUescTrooperMesh({
      eyeState: s.state,
      castShadows: true,
      bustOnly: true,
    });
    // Shift upper torso down slightly so waist sits nicely on the studio display plinth
    bustRig.root.position.set(s.x, -1.12, 0);
    bustRig.root.rotation.y = s.yaw;
    // Slight head turn toward camera so both the glowing visor AND side `UESC` lettering read clearly!
    bustRig.headPivot.rotation.y = -0.1;
    // Keep flare slightly more compact in the 3-up lineup so it doesn't cross over the middle bust
    if (s.state === 'combat_flare') {
      bustRig.flareGroup.scale.set(0.48, 0.82, 1);
    }
    eyeStatesSlot.add(bustRig.root);
  }

  return {
    heroScaleSlot: heroRig.root,
    cleanTrooperSlot: cleanRig.root,
    combatMacroSlot: combatMacroRig.root,
    combatMacroRig,
    eyeStatesSlot,
  };
}
