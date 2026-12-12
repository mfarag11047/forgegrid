import * as THREE from 'three';
import { createChamferedFrustumGeometry, createRoundedBoxGeometry } from './marathonStyle';
import { createRunnerScaleSilhouette } from './stalkStriderMesh';
import type { UescEyeState, UescLegRig } from './uescTrooperMesh';

/**
 * UESC Heavy Shield Trooper ("UESC-HVY") — High-Detail Articulated 3D Hard-Light Phalanx Mech
 *
 * Built faithfully from `.agents/style-references/concept_uesc_heavy_trooper.jpg` (Bungie Marathon 2025)
 * with the user's explicit flat-thick hard-light shield specification:
 *  - Towering heavy phalanx chassis (`2.35 m` head crest height, `~2.44 m` dorsal chevron fin tips)
 *  - Asymmetric Marathon color-blocking:
 *      • Left side (`+X`): Cool Light-Grey Ceramic (`#cfd6df`) boxy `5` shoulder pauldron + lower Indigo-Violet `8` plate,
 *        Left Forearm Hard-Light Shield Projector (`shieldEmitterGroup`), Light-Grey heavy leg (`+` crosshairs, Cobalt
 *        dot-matrix square emblem, `HVY`/`UESC` flanks, `┴` glyph, black/white checkerboard ankle trim)
 *      • Right side (`-X`): Matte Charcoal-Black (`#1a1f28`) boxy `UESC`/`6` shoulder pauldron, right-hand compact
 *        brutalist UESC Heavy Suppression Carbine, deep Indigo-Violet Slate (`#5d5292`) heavy right leg (`08` stencils)
 *      • Center torso & rear pack: Ribbed Indigo-Violet ballistic chest core, lower-chest Olive-Ochre `GR` trauma block
 *        + black/olive diagonal hazard stripe patch (`///`), prominent recessed circular shoulder-joint rings,
 *        modular waist pouches (light-grey `UESC` front + charcoal `K0` flanks), heavy charcoal+olive rear battery
 *        backpack with 4 independently pivoted angled dorsal chevron capacitor fins
 *  - Cantilevered Cool Light-Grey Ceramic head cassette with black top stripe, swept angular rear dorsal crest fin,
 *    non-mirrored black `UESC` stencils on both flanks, and recessed obsidian optical visor displaying a 3-state
 *    Marathon pixel-diamond/crosshair LED matrix (default Signal Crimson `#ff1744`)
 *  - PERFECTLY FLAT, THICK (`1.44 m × 1.76 m × 0.082 m`) full-body-width extruded hard-light energy shield (`energyShieldGroup`)
 *    with crisp 90° rectangular U-notch weapon port, normalized UVs, frosted cobalt/ice-blue volumetric core,
 *    glowing edge rims, and smooth `setShieldDeploy(amount01)` API (zero Box3 bloat when stowed).
 *
 * Coordinate convention: +Z forward, +Y up, +X unit's LEFT, -X unit's RIGHT.
 * All 34 animation pivots are independently articulated for future procedural animations.
 */

export const UESC_HEAVY_CONSTANTS = {
  TOTAL_HEIGHT_M: 2.35,
  FIN_TIP_HEIGHT_M: 2.44,
  HIP_Y: 1.07,
  PELVIS_Y: 1.13,
  WAIST_Y: 1.24,
  SHOULDER_Y: 0.51,
  NECK_Y: 0.65,
  HEAD_Y: 0.11,
  SHIELD_WIDTH_M: 1.44,
  SHIELD_HEIGHT_M: 1.76,
  SHIELD_THICKNESS_M: 0.082,
  SHIELD_NOTCH_WIDTH_M: 0.24,
  SHIELD_NOTCH_DEPTH_M: 0.54,
  SHIELD_NOTCH_CENTER_X: -0.16,
} as const;

export type UescHeavyPosePreset = 'deployed' | 'stowed' | 'ortho_a_pose';

export interface UescHeavyTrooperRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  waistPivot: THREE.Group;
  upperBody: THREE.Group;
  backpackGroup: THREE.Group;
  lUpperFin: THREE.Group;
  rUpperFin: THREE.Group;
  lLowerFin: THREE.Group;
  rLowerFin: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  lShoulderArmor: THREE.Group;
  rShoulderArmor: THREE.Group;
  leftArm: THREE.Group;
  lElbow: THREE.Group;
  lWrist: THREE.Group;
  shieldEmitterGroup: THREE.Group;
  energyShieldGroup: THREE.Group;
  weaponArm: THREE.Group;
  rElbow: THREE.Group;
  rWrist: THREE.Group;
  rifleGroup: THREE.Group;
  rifleSlide: THREE.Group;
  muzzleObj: THREE.Object3D;
  muzzleFlashGroup: THREE.Group;
  leftLeg: UescLegRig;
  rightLeg: UescLegRig;
  eyeMat: THREE.MeshBasicMaterial;
  flareGroup: THREE.Group;
  shieldOuterMat: THREE.MeshStandardMaterial;
  shieldSideRimMat: THREE.MeshBasicMaterial;
  shieldCoreMat: THREE.MeshBasicMaterial;
  shieldEdgeMat: THREE.LineBasicMaterial;
  shieldTetherMat: THREE.MeshBasicMaterial;
  emitterGlowMat: THREE.MeshBasicMaterial;
  armorMats: THREE.MeshStandardMaterial[];
  setEyeState: (state: UescEyeState, timeSec?: number) => void;
  setShieldDeploy: (amount01: number) => void;
  setShieldHealth: (health01: number, hitPulse01?: number, timeSec?: number) => void;
  applyPosePreset: (preset: UescHeavyPosePreset) => void;
}

export interface UescHeavyTrooperMeshOptions {
  eyeState?: UescEyeState;
  pose?: UescHeavyPosePreset;
  shieldDeployed?: boolean;
  castShadows?: boolean;
  includeScaleRunner?: boolean;
}

// ==================== CACHED PROCEDURAL MARATHON STENCIL TEXTURES ====================

const heavyTexCache = new Map<string, THREE.CanvasTexture>();

function makeCachedHeavyTex(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = heavyTexCache.get(key);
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
  heavyTexCache.set(key, tex);
  return tex;
}

function drawPlus(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, lw = 3): void {
  ctx.fillRect(cx - r, cy - lw * 0.5, r * 2, lw);
  ctx.fillRect(cx - lw * 0.5, cy - r, lw, r * 2);
}

function drawCheckerBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: number,
  lightCol = '#e6ecf2',
  darkCol = '#141922'
): void {
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? darkCol : lightCol;
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
}

/** 1. Head Cassette Flanks: Cool Light-Grey ceramic + bold crisp black `UESC` + tech divider & dot square */
function createHeavyHeadSideTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_head_side_v1', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d4dbe4';
    ctx.fillRect(0, 0, w, h);

    // Subtle panel bevel & dark top seam rule
    ctx.fillStyle = '#b9c3d0';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = '#252c38';
    ctx.fillRect(0, 16, w, 6);
    ctx.fillRect(0, h - 18, w, 18);

    // Subtle diagonal corner registration notch
    ctx.fillStyle = '#475569';
    ctx.fillRect(28, 34, 108, 4);
    ctx.fillRect(360, 34, 120, 4);

    // Tiny square Marathon dot-matrix mark at top-left
    ctx.fillStyle = '#181e29';
    ctx.strokeStyle = '#181e29';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 48, 34, 34);
    ctx.fillRect(42, 58, 14, 14);

    // Bold Swiss-brutalist black `UESC` stencil
    ctx.fillStyle = '#11161f';
    ctx.font = '900 132px "Arial Black", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', w * 0.52, h * 0.58);

    // Micro registration marks
    ctx.fillStyle = '#334155';
    drawPlus(ctx, 476, 58, 10, 3);
    ctx.fillRect(32, h - 38, 86, 4);
  });
}

/** 2. Head Cassette Top Band: Cool Light-Grey outer borders + matte charcoal center band + white UESC micro-mark */
function createHeavyHeadTopTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_head_top_v1', 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d4dbe4';
    ctx.fillRect(0, 0, w, h);

    // Bold matte charcoal-black center racing stripe
    ctx.fillStyle = '#1a1f28';
    ctx.fillRect(w * 0.24, 0, w * 0.52, h);

    // Panel cut lines
    ctx.fillStyle = '#8b96a6';
    ctx.fillRect(0, h * 0.34, w, 5);
    ctx.fillRect(0, h * 0.68, w, 5);

    // White micro-stencil & chevron ticks inside center band
    ctx.fillStyle = '#eceff2';
    ctx.font = '900 32px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', w * 0.5, h * 0.2);
    ctx.fillRect(w * 0.34, h * 0.44, w * 0.32, 6);
    ctx.fillRect(w * 0.38, h * 0.5, w * 0.24, 6);
    drawPlus(ctx, w * 0.5, h * 0.82, 16, 4);
  });
}

/** 3. Recessed Obsidian Optical Visor — Marathon Pixel-Diamond / Crosshair LED Matrix (3+ states) */
function createHeavyEyeSigilTex(mode: 'neutral' | 'suspicious' | 'combat' | 'stunned'): THREE.CanvasTexture | null {
  return makeCachedHeavyTex(`uesc_hvy_eye_${mode}_v1`, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, w, h);

    // Faint dark LED matrix back-grid
    ctx.fillStyle = '#151922';
    const cols = 15;
    const rows = 9;
    const padX = 14;
    const padY = 12;
    const cw = (w - padX * 2) / cols;
    const ch = (h - padY * 2) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillRect(padX + c * cw + 2, padY + r * ch + 2, cw - 4, ch - 4);
      }
    }

    const colorMain =
      mode === 'combat'
        ? '#ff1744'
        : mode === 'suspicious'
          ? '#facc15'
          : mode === 'stunned'
            ? '#22d3ee'
            : '#f1f5f9';
    const colorBright =
      mode === 'combat'
        ? '#ff7a90'
        : mode === 'suspicious'
          ? '#fef08a'
          : mode === 'stunned'
            ? '#a5f3fc'
            : '#ffffff';

    // Exact Marathon Heavy Trooper pixel-diamond + central crosshair pattern (Detail A in concept!)
    const pattern =
      mode === 'neutral'
        ? [
            '...............',
            '......###......',
            '....##...##....',
            '...#...#...#...',
            '..#..#####..#..',
            '...#...#...#...',
            '....##...##....',
            '......###......',
            '...............',
          ]
        : mode === 'suspicious'
          ? [
              '...............',
              '..##.......##..',
              '..#...###...#..',
              '.....#.#.#.....',
              '..###.###.###..',
              '.....#.#.#.....',
              '..#...###...#..',
              '..##.......##..',
              '...............',
            ]
          : [
              '......###......',
              '.....##.##.....',
              '...###.#.###...',
              '..##.##.##.##..',
              '.#############.',
              '..##.##.##.##..',
              '...###.#.###...',
              '.....##.##.....',
              '......###......',
            ];

    ctx.shadowColor = colorMain;
    ctx.shadowBlur = mode === 'combat' ? 16 : 10;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (pattern[r][c] === '#') {
          const isCenterCross = r === 4 || c === 7;
          ctx.fillStyle = isCenterCross ? colorBright : colorMain;
          ctx.fillRect(padX + c * cw + 1.5, padY + r * ch + 1.5, cw - 3, ch - 3);
        }
      }
    }
    ctx.shadowBlur = 0;

    // Subtle scanline polish
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
  });
}

/** 4. Dorsal Backpack Chevron Capacitor Fin Texture: Bold High-Contrast Black & Olive-Yellow Diagonal Chevrons */
function createChevronFinTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_chevron_fin_v2', 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c8bc5e';
    ctx.fillRect(0, 0, w, h);

    // Bold jet-black diagonal chevron bands pointing upward
    ctx.fillStyle = '#12161d';
    const step = 76;
    for (let y = -76; y < h + 152; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + 36);
      ctx.lineTo(w * 0.5, y);
      ctx.lineTo(w, y + 36);
      ctx.lineTo(w, y + 72);
      ctx.lineTo(w * 0.5, y + 36);
      ctx.lineTo(0, y + 72);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp dark edge rails
    ctx.fillStyle = '#141820';
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 14, w, 14);
  });
}

/** 5. Right Shoulder Pauldron (`-X`): Matte Charcoal-Black + white `UESC` header + massive bold white `6` */
function createRightShoulderTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_r_shoulder_v1', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1a1f28';
    ctx.fillRect(0, 0, w, h);

    // Subtle dark panel seams
    ctx.fillStyle = '#2b3342';
    ctx.fillRect(0, 118, w, 8);
    ctx.fillRect(0, h - 42, w, 8);

    // Upper white `UESC` stencil
    ctx.fillStyle = '#eef2f6';
    ctx.font = '900 72px "Arial Black", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', w * 0.5, 64);

    // Massive bold white `6`
    ctx.font = '900 280px "Arial Black", "Impact", sans-serif';
    ctx.fillText('6', w * 0.5, h * 0.62);

    // Small registration ticks
    ctx.fillStyle = '#94a3b8';
    drawPlus(ctx, 56, 170, 14, 4);
    drawPlus(ctx, w - 56, h - 82, 14, 4);
    ctx.fillRect(36, h - 24, 140, 6);
  });
}

/** 6. Left Shoulder Upper Pauldron (`+X`): Cool Light-Grey Ceramic + massive bold black `5` */
function createLeftShoulderUpperTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_l_shoulder_upper_v1', 512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#d2dae3';
    ctx.fillRect(0, 0, w, h);

    // Top/bottom bevel trim
    ctx.fillStyle = '#99a5b5';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillStyle = '#1c222e';
    ctx.fillRect(0, h - 20, w, 20);

    // Bold black `5`
    ctx.fillStyle = '#121720';
    ctx.font = '900 265px "Arial Black", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('5', w * 0.5, h * 0.52);

    // Marathon corner tech ticks
    ctx.fillStyle = '#334155';
    drawPlus(ctx, 48, 56, 14, 4);
    ctx.fillRect(w - 110, 44, 72, 6);
  });
}

/** 6b. Left Shoulder Lower Plate (`+X`): Deep Indigo-Violet Slate + bold white/light-grey `8` */
function createLeftShoulderLowerTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_l_shoulder_lower_v1', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5d5292';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#3e3568';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 16, w, 16);

    ctx.fillStyle = '#e5ebf2';
    ctx.font = '900 185px "Arial Black", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('8', w * 0.5, h * 0.54);

    ctx.fillStyle = '#c4cde0';
    drawPlus(ctx, 52, h * 0.5, 14, 4);
    drawPlus(ctx, w - 52, h * 0.5, 14, 4);
  });
}

/** 7. Lower Chest Olive-Ochre `GR` Trauma Block + Black/Olive Hazard Stripe Patch */
function createChestGrTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_chest_gr_v1', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a3974d';
    ctx.fillRect(0, 0, w, h);

    // Subtle dark border & horizontal tactical rule
    ctx.strokeStyle = '#24291d';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#1b1f16';
    ctx.fillRect(24, h * 0.58, w - 48, 8);

    // Bold black `GR` code + micro `NCM-08` sub-label
    ctx.fillStyle = '#151912';
    ctx.font = '900 116px "Arial Black", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('GR', w - 34, h * 0.34);

    ctx.font = '700 36px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('NCM-08', 34, h * 0.78);
    drawPlus(ctx, 56, h * 0.32, 16, 5);
  });
}

function createChestHazardTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_chest_hazard_v1', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a3974d';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#181c22';
    for (let x = -h; x < w + h; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 28, 0);
      ctx.lineTo(x + 28 - h, h);
      ctx.lineTo(x - h, h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = '#181c22';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, h - 12);
  });
}

/** 8. Waist Pouches: Light-Grey `UESC` Front Pouches & Charcoal `K0` Flank Pouches */
function createWaistPouchTex(variant: 'uesc_grey' | 'k0_black'): THREE.CanvasTexture | null {
  return makeCachedHeavyTex(`uesc_hvy_waist_${variant}_v1`, 384, 192, (ctx, w, h) => {
    if (variant === 'uesc_grey') {
      ctx.fillStyle = '#d2dae3';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#252d3a';
      ctx.fillRect(0, 0, w, 16);
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#141923';
      ctx.font = '900 108px "Arial Black", "Impact", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('UESC', w * 0.5, h * 0.54);
    } else {
      ctx.fillStyle = '#191e27';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#e5ebf2';
      ctx.font = '900 104px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('K0', w * 0.5, h * 0.54);
    }
  });
}

/** 9. Left Thigh (`+X`): Cool Light-Grey Ceramic + `+` crosshairs + signature Cobalt dot-matrix square emblem */
function createLeftThighTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_l_thigh_v1', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cfd7e0';
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical/horizontal armor seam lines
    ctx.fillStyle = '#9aa6b6';
    ctx.fillRect(0, h * 0.24, w, 5);
    ctx.fillRect(w * 0.5 - 2, 0, 4, h * 0.44);

    // Crisp dark alignment `+` crosshairs
    ctx.fillStyle = '#202835';
    drawPlus(ctx, w * 0.5, h * 0.24, 34, 5);
    drawPlus(ctx, w * 0.2, h * 0.84, 16, 4);

    // Iconic Cobalt-Blue Marathon dot-matrix square emblem (exact match to concept!)
    const gx = w * 0.27;
    const gy = h * 0.48;
    const cell = 34;
    const mat = [
      '01110',
      '10101',
      '11011',
      '10101',
      '01110',
    ];
    ctx.fillStyle = '#2742c4';
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (mat[r][c] === '1') {
          ctx.fillRect(gx + c * cell + 3, gy + r * cell + 3, cell - 6, cell - 6);
        }
      }
    }

    // Subtle dark edge trim
    ctx.fillStyle = '#1c222e';
    ctx.fillRect(0, h - 22, w, 22);
  });
}

/** 9b. Left Leg Outer Flank (`HVY` + `UESC`) */
function createLeftLegFlankTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_l_leg_flank_v1', 384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cfd7e0';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#9aa6b6';
    ctx.fillRect(0, h * 0.48, w, 8);

    ctx.fillStyle = '#151b24';
    ctx.font = '900 104px "Arial Black", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HVY', w * 0.5, h * 0.28);

    ctx.font = '900 94px "Arial Black", "Impact", sans-serif';
    ctx.fillText('UESC', w * 0.5, h * 0.72);

    ctx.fillStyle = '#334155';
    drawPlus(ctx, 48, 56, 14, 4);
    drawPlus(ctx, w - 48, h - 56, 14, 4);
  });
}

/** 10. Left Shin (`+X`): Cool Light-Grey Ceramic + bold black `┴` glyph + crisp black/white checkerboard ankle trim */
function createLeftShinTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_l_shin_v1', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cfd7e0';
    ctx.fillRect(0, 0, w, h);

    // Subtle upper panel bevel
    ctx.fillStyle = '#9aa6b6';
    ctx.fillRect(0, 0, w, 26);

    // Bold Marathon inverted-T `┴` glyph in center
    ctx.fillStyle = '#161c26';
    ctx.fillRect(w * 0.5 - 12, h * 0.16, 24, h * 0.34);
    ctx.fillRect(w * 0.26, h * 0.46, w * 0.48, 24);

    // Registration lines
    ctx.fillStyle = '#475569';
    drawPlus(ctx, w * 0.18, h * 0.22, 14, 4);
    drawPlus(ctx, w * 0.82, h * 0.22, 14, 4);

    // Signature black-and-white checkerboard ankle trim band
    drawCheckerBand(ctx, 0, h - 116, w, 92, 30, '#e8eef5', '#141922');
    ctx.fillStyle = '#141922';
    ctx.fillRect(0, h - 24, w, 24);
  });
}

/** 11. Right Leg (`-X`): Deep Indigo-Violet Slate + dark charcoal `08` / crosshair stencils & checkerboard cuff */
function createRightLegTex(part: 'thigh' | 'shin'): THREE.CanvasTexture | null {
  return makeCachedHeavyTex(`uesc_hvy_r_${part}_v1`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5d5292';
    ctx.fillRect(0, 0, w, h);

    // Darker violet seam & shadow trim
    ctx.fillStyle = '#443a73';
    ctx.fillRect(0, h * 0.22, w, 8);
    ctx.fillRect(0, h - 24, w, 24);

    ctx.fillStyle = '#19162b';
    if (part === 'thigh') {
      ctx.font = '900 154px "Arial Black", "Impact", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('08', w * 0.5, h * 0.54);

      ctx.strokeStyle = '#19162b';
      ctx.lineWidth = 8;
      ctx.strokeRect(w * 0.18, h * 0.32, w * 0.64, h * 0.44);
      drawPlus(ctx, w * 0.5, h * 0.14, 22, 5);
    } else {
      // Geometric Marathon shield-bearer glyph on lower violet shin
      ctx.fillRect(w * 0.5 - 12, h * 0.18, 24, h * 0.34);
      ctx.fillRect(w * 0.28, h * 0.34, w * 0.44, 20);
      ctx.fillRect(w * 0.34, h * 0.5, w * 0.32, 18);
      drawPlus(ctx, w * 0.2, h * 0.2, 14, 4);
      drawPlus(ctx, w * 0.8, h * 0.2, 14, 4);
      drawCheckerBand(ctx, 0, h - 104, w, 80, 28, '#9086c4', '#18142b');
    }
  });
}

/** 12. Right Forearm Vambrace (`-X`): Matte Charcoal + crisp white `UESC` lettering */
function createRightForearmTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_r_forearm_v1', 384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#1c222d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d2dae3';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '900 94px "Arial Black", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', w * 0.5, h * 0.53);
  });
}

/**
 * 13. Perfectly Flat Thick Hard-Light Energy Shield Surface Texture
 * Neutral high-contrast frosted white/silver holographic plasma canvas so `setShieldHealth()`
 * cleanly tints it across Cobalt Blue -> Electric Magenta -> Signal Crimson Red with zero muddiness.
 */
function createEnergyShieldFaceTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_energy_shield_v3', 768, 1024, (ctx, w, h) => {
    // Luminous neutral silver-white vertical plasma gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f4f6fa');
    bg.addColorStop(0.3, '#d4dce6');
    bg.addColorStop(0.66, '#a4b0c0');
    bg.addColorStop(1, '#8490a4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Smoky crystalline internal hard-light plasma blooms
    const blooms: Array<[number, number, number, string]> = [
      [w * 0.52, h * 0.24, 270, 'rgba(255,255,255,0.68)'],
      [w * 0.34, h * 0.52, 310, 'rgba(235,240,248,0.52)'],
      [w * 0.7, h * 0.68, 290, 'rgba(220,228,240,0.46)'],
      [w * 0.22, h * 0.82, 260, 'rgba(248,250,255,0.56)'],
      [w * 0.8, h * 0.16, 230, 'rgba(255,255,255,0.72)'],
    ];
    for (const [bx, by, br, col] of blooms) {
      const g = ctx.createRadialGradient(bx, by, 10, bx, by, br);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Crisp horizontal hard-light scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let y = 0; y < h; y += 12) {
      ctx.fillRect(0, y, w, 2);
    }

    // Bright frosted white perimeter frame
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, w - 22, h - 22);

    // Inner holographic hairlines & Marathon `+` calibration crosshairs
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, w - 84, h - 84);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    drawPlus(ctx, w * 0.22, h * 0.62, 18, 4);
    drawPlus(ctx, w * 0.78, h * 0.62, 18, 4);
    drawPlus(ctx, w * 0.5, h * 0.84, 18, 4);

    // Marathon corner spec marker
    ctx.font = '700 22px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('HVY-SHD // 08', 58, h - 54);
  });
}

/** Optional Anamorphic Red Flare Texture for `'combat_flare'` state */
function createHeavyAnamorphicFlareTex(): THREE.CanvasTexture | null {
  return makeCachedHeavyTex('uesc_hvy_anamorphic_flare_v1', 512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cy = h * 0.5;
    const hGrad = ctx.createLinearGradient(0, cy, w, cy);
    hGrad.addColorStop(0, 'rgba(255,20,80,0)');
    hGrad.addColorStop(0.25, 'rgba(255,23,68,0.42)');
    hGrad.addColorStop(0.5, 'rgba(255,190,210,0.95)');
    hGrad.addColorStop(0.75, 'rgba(255,23,68,0.42)');
    hGrad.addColorStop(1, 'rgba(255,20,80,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, cy - 5, w, 10);

    const core = ctx.createRadialGradient(w * 0.5, cy, 2, w * 0.5, cy, 44);
    core.addColorStop(0, 'rgba(255,235,240,0.95)');
    core.addColorStop(0.4, 'rgba(255,23,68,0.65)');
    core.addColorStop(1, 'rgba(255,23,68,0)');
    ctx.fillStyle = core;
    ctx.fillRect(w * 0.5 - 48, cy - 48, 96, 96);
  });
}

// ==================== FLAT THICK U-NOTCHED SHIELD GEOMETRY BUILDER ====================

/**
 * Constructs a perfectly flat, thick extruded 3D slab with a deep crisp rectangular U-notch
 * gun port at the top edge, and normalizes UVs into [0..1] across its planar bounding box.
 */
function createFlatThickNotchedShieldGeometry(
  width: number,
  height: number,
  thickness: number,
  notchWidth: number,
  notchDepth: number,
  notchCenterX: number,
  bevelSize = 0.006
): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const bottomChamfer = 0.042;

  const nLeft = notchCenterX - notchWidth * 0.5;
  const nRight = notchCenterX + notchWidth * 0.5;
  const nBottom = hh - notchDepth;

  const shape = new THREE.Shape();
  // Start bottom-left above chamfer, go counter-clockwise around the flat U-notched silhouette
  shape.moveTo(-hw + bottomChamfer, -hh);
  shape.lineTo(hw - bottomChamfer, -hh);
  shape.lineTo(hw, -hh + bottomChamfer);
  shape.lineTo(hw, hh);
  // Top edge right pillar -> drop straight down into crisp 90° rectangular U-notch
  shape.lineTo(nRight, hh);
  shape.lineTo(nRight, nBottom);
  shape.lineTo(nLeft, nBottom);
  shape.lineTo(nLeft, hh);
  // Top edge left pillar -> down outer left edge back to start
  shape.lineTo(-hw, hh);
  shape.lineTo(-hw, -hh + bottomChamfer);
  shape.closePath();

  const innerDepth = Math.max(0.01, thickness - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 1,
  });

  // Center slab along Z so front face is at +thickness/2 and back face is at -thickness/2
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.computeBoundingBox();

  // Normalize ExtrudeGeometry raw world-unit UVs into [0..1] so CanvasTexture maps cleanly
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const bb = geo.boundingBox!;
  const spanX = Math.max(0.001, bb.max.x - bb.min.x);
  const spanY = Math.max(0.001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - bb.min.x) / spanX;
    const v = (pos.getY(i) - bb.min.y) / spanY;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ==================== MAIN UESC HEAVY SHIELD TROOPER BUILDER ====================

export function createUescHeavyTrooperMesh(options: UescHeavyTrooperMeshOptions = {}): UescHeavyTrooperRig {
  const {
    eyeState = 'combat',
    pose = 'deployed',
    shieldDeployed = pose === 'deployed',
    castShadows = true,
    includeScaleRunner = false,
  } = options;

  const enableShadow = <T extends THREE.Object3D>(obj: T): T => {
    if (castShadows) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
    return obj;
  };

  // ---- Marathon 2025 Flat-Blocked Materials ----
  const lightGreyCeramic = new THREE.MeshStandardMaterial({
    color: '#cfd6df',
    roughness: 0.42,
    metalness: 0.14,
  });
  const lightGreyTrim = new THREE.MeshStandardMaterial({
    color: '#b4becb',
    roughness: 0.46,
    metalness: 0.18,
  });
  const indigoVioletArmor = new THREE.MeshStandardMaterial({
    color: '#5d5292',
    roughness: 0.44,
    metalness: 0.16,
  });
  const indigoVioletDark = new THREE.MeshStandardMaterial({
    color: '#433970',
    roughness: 0.5,
    metalness: 0.2,
  });
  const charcoalBlack = new THREE.MeshStandardMaterial({
    color: '#1a1f28',
    roughness: 0.54,
    metalness: 0.28,
  });
  const gunmetalJoint = new THREE.MeshStandardMaterial({
    color: '#343c4a',
    roughness: 0.42,
    metalness: 0.55,
  });
  const darkInnerFrame = new THREE.MeshStandardMaterial({
    color: '#12161e',
    roughness: 0.65,
    metalness: 0.35,
  });
  const oliveOchreMat = new THREE.MeshStandardMaterial({
    color: '#a3974d',
    roughness: 0.52,
    metalness: 0.12,
  });
  const whiteAccent = new THREE.MeshStandardMaterial({
    color: '#edf2f7',
    roughness: 0.36,
    metalness: 0.1,
  });
  const rubberSole = new THREE.MeshStandardMaterial({
    color: '#151920',
    roughness: 0.86,
    metalness: 0.08,
  });

  // Textured Marathon Supergraphic Materials
  const texProp = (tex: THREE.CanvasTexture | null): { map?: THREE.CanvasTexture } => (tex ? { map: tex } : {});
  const headSideTex = createHeavyHeadSideTex();
  const headSideMat = new THREE.MeshStandardMaterial({
    ...texProp(headSideTex),
    color: headSideTex ? '#ffffff' : '#d4dbe4',
    roughness: 0.4,
    metalness: 0.12,
  });
  const headTopTex = createHeavyHeadTopTex();
  const headTopMat = new THREE.MeshStandardMaterial({
    ...texProp(headTopTex),
    color: headTopTex ? '#ffffff' : '#1a1f28',
    roughness: 0.44,
    metalness: 0.16,
  });
  const chevronFinTex = createChevronFinTex();
  const chevronFinMat = new THREE.MeshStandardMaterial({
    ...texProp(chevronFinTex),
    color: chevronFinTex ? '#ffffff' : '#a3974d',
    roughness: 0.46,
    metalness: 0.18,
  });
  const rightShoulderTex = createRightShoulderTex();
  const rightShoulderMat = new THREE.MeshStandardMaterial({
    ...texProp(rightShoulderTex),
    color: rightShoulderTex ? '#ffffff' : '#1a1f28',
    roughness: 0.46,
    metalness: 0.24,
  });
  const leftShoulderUpperTex = createLeftShoulderUpperTex();
  const leftShoulderUpperMat = new THREE.MeshStandardMaterial({
    ...texProp(leftShoulderUpperTex),
    color: leftShoulderUpperTex ? '#ffffff' : '#d2dae3',
    roughness: 0.42,
    metalness: 0.14,
  });
  const leftShoulderLowerTex = createLeftShoulderLowerTex();
  const leftShoulderLowerMat = new THREE.MeshStandardMaterial({
    ...texProp(leftShoulderLowerTex),
    color: leftShoulderLowerTex ? '#ffffff' : '#5d5292',
    roughness: 0.44,
    metalness: 0.16,
  });
  const chestGrTex = createChestGrTex();
  const chestGrMat = new THREE.MeshStandardMaterial({
    ...texProp(chestGrTex),
    color: chestGrTex ? '#ffffff' : '#a3974d',
    roughness: 0.48,
    metalness: 0.14,
  });
  const chestHazardTex = createChestHazardTex();
  const chestHazardMat = new THREE.MeshStandardMaterial({
    ...texProp(chestHazardTex),
    color: chestHazardTex ? '#ffffff' : '#a3974d',
    roughness: 0.48,
    metalness: 0.14,
  });
  const waistUescTex = createWaistPouchTex('uesc_grey');
  const waistUescMat = new THREE.MeshStandardMaterial({
    ...texProp(waistUescTex),
    color: waistUescTex ? '#ffffff' : '#d2dae3',
    roughness: 0.44,
    metalness: 0.14,
  });
  const waistK0Tex = createWaistPouchTex('k0_black');
  const waistK0Mat = new THREE.MeshStandardMaterial({
    ...texProp(waistK0Tex),
    color: waistK0Tex ? '#ffffff' : '#191e27',
    roughness: 0.5,
    metalness: 0.24,
  });
  const leftThighTex = createLeftThighTex();
  const leftThighMat = new THREE.MeshStandardMaterial({
    ...texProp(leftThighTex),
    color: leftThighTex ? '#ffffff' : '#cfd7e0',
    roughness: 0.42,
    metalness: 0.14,
  });
  const leftLegFlankTex = createLeftLegFlankTex();
  const leftLegFlankMat = new THREE.MeshStandardMaterial({
    ...texProp(leftLegFlankTex),
    color: leftLegFlankTex ? '#ffffff' : '#cfd7e0',
    roughness: 0.42,
    metalness: 0.14,
  });
  const leftShinTex = createLeftShinTex();
  const leftShinMat = new THREE.MeshStandardMaterial({
    ...texProp(leftShinTex),
    color: leftShinTex ? '#ffffff' : '#cfd7e0',
    roughness: 0.42,
    metalness: 0.14,
  });
  const rightThighTex = createRightLegTex('thigh');
  const rightThighMat = new THREE.MeshStandardMaterial({
    ...texProp(rightThighTex),
    color: rightThighTex ? '#ffffff' : '#5d5292',
    roughness: 0.44,
    metalness: 0.16,
  });
  const rightShinTex = createRightLegTex('shin');
  const rightShinMat = new THREE.MeshStandardMaterial({
    ...texProp(rightShinTex),
    color: rightShinTex ? '#ffffff' : '#5d5292',
    roughness: 0.44,
    metalness: 0.16,
  });
  const rightForearmTex = createRightForearmTex();
  const rightForearmMat = new THREE.MeshStandardMaterial({
    ...texProp(rightForearmTex),
    color: rightForearmTex ? '#ffffff' : '#1c222d',
    roughness: 0.46,
    metalness: 0.22,
  });

  // Emissive Materials
  const eyeTexNeutral = createHeavyEyeSigilTex('neutral');
  const eyeTexSuspicious = createHeavyEyeSigilTex('suspicious');
  const eyeTexCombat = createHeavyEyeSigilTex('combat');
  const eyeTexStunned = createHeavyEyeSigilTex('stunned');
  const eyeMat = new THREE.MeshBasicMaterial({
    ...texProp(eyeTexCombat),
    color: '#ffffff',
  });
  const emitterGlowMat = new THREE.MeshBasicMaterial({
    color: '#67d8ff',
  });
  const crimsonGlowMat = new THREE.MeshBasicMaterial({
    color: '#ff244c',
  });

  // Flat Thick Hard-Light Energy Shield Materials (Frosted Ice-White edges + Luminous Translucent Cobalt Plasma)
  const shieldFaceTex = createEnergyShieldFaceTex();
  const shieldOuterMat = new THREE.MeshStandardMaterial({
    ...texProp(shieldFaceTex),
    ...(shieldFaceTex ? { emissiveMap: shieldFaceTex } : {}),
    color: '#bae6ff',
    emissive: new THREE.Color('#3b82f6'),
    emissiveIntensity: 0.96,
    roughness: 0.12,
    metalness: 0.04,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldSideRimMat = new THREE.MeshBasicMaterial({
    color: '#edf8ff',
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldCoreMat = new THREE.MeshBasicMaterial({
    color: '#4f94ff',
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldEdgeMat = new THREE.LineBasicMaterial({
    color: '#f5fbff',
    transparent: true,
    opacity: 0.98,
  });

  const armorMats = [
    lightGreyCeramic,
    indigoVioletArmor,
    charcoalBlack,
    oliveOchreMat,
    rightShoulderMat,
    leftShoulderUpperMat,
    leftShoulderLowerMat,
    leftThighMat,
    leftShinMat,
    rightThighMat,
    rightShinMat,
  ];

  // ==================== ROOT & MASTER BODY PIVOT ====================
  const root = new THREE.Group();
  root.name = 'uescHeavyTrooperRoot';

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'bodyPivot';
  root.add(bodyPivot);

  // ==================== 1. ASYMMETRIC HEAVY ARMORED LEGS (LEFT = LIGHT GREY, RIGHT = INDIGO-VIOLET) ====================
  const buildHeavyLeg = (isLeft: boolean): UescLegRig => {
    const sx = isLeft ? 1 : -1;
    const primaryMat = isLeft ? lightGreyCeramic : indigoVioletArmor;
    const secondaryMat = isLeft ? lightGreyTrim : indigoVioletDark;
    const thighDecalMat = isLeft ? leftThighMat : rightThighMat;
    const shinDecalMat = isLeft ? leftShinMat : rightShinMat;

    const hip = new THREE.Group();
    hip.name = isLeft ? 'leftHip' : 'rightHip';
    hip.position.set(sx * 0.235, UESC_HEAVY_CONSTANTS.HIP_Y, 0);

    // Massive mechanical hip drum joint
    const hipDrum = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.19, 14), gunmetalJoint));
    hipDrum.rotation.z = Math.PI / 2;
    hip.add(hipDrum);

    // Structural inner femur shaft
    const femurCore = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.175, 0.43, 0.205, 0.025, 2), darkInnerFrame)
    );
    femurCore.position.set(0, -0.235, -0.01);
    hip.add(femurCore);

    // Chunkier Heavy Faceted Outer Thigh Carapace
    const thighShell = enableShadow(
      new THREE.Mesh(createChamferedFrustumGeometry(0.275, 0.29, 0.24, 0.265, 0.425, 0.034, 0.034), primaryMat)
    );
    thighShell.position.set(sx * 0.018, -0.23, 0.015);
    hip.add(thighShell);

    // Front thigh Marathon stencil decal plate (Cobalt dot-matrix + crosshairs on left, `08` on right)
    const thighFrontDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.34), thighDecalMat);
    thighFrontDecal.position.set(sx * 0.018, -0.23, 0.158);
    hip.add(thighFrontDecal);

    // Outer thigh flank armor slab (`HVY`/`UESC` on left, violet ribbed block on right)
    const thighFlankPlate = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.072, 0.34, 0.225, 0.018, 2), secondaryMat)
    );
    thighFlankPlate.position.set(sx * 0.152, -0.225, 0.0);
    hip.add(thighFlankPlate);

    if (isLeft) {
      const flankDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.185, 0.285), leftLegFlankMat);
      flankDecal.rotation.y = Math.PI / 2;
      flankDecal.position.set(0.192, -0.225, 0.0);
      hip.add(flankDecal);
    }

    // Rear thigh armor plate & twin recessed mechanical piston struts
    const rearThighPlate = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.21, 0.32, 0.08, 0.018, 2), secondaryMat)
    );
    rearThighPlate.position.set(sx * 0.01, -0.23, -0.11);
    hip.add(rearThighPlate);

    // ---- KNEE PIVOT (`y = -0.47` -> world `0.60 m`) ----
    const knee = new THREE.Group();
    knee.name = isLeft ? 'leftKnee' : 'rightKnee';
    knee.position.set(0, -0.47, 0.0);
    hip.add(knee);

    // Heavy charcoal articulated knee drum & side hinge caps
    const kneeDrum = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.24, 14), charcoalBlack));
    kneeDrum.rotation.z = Math.PI / 2;
    knee.add(kneeDrum);

    const kneeCap = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.215, 0.175, 0.125, 0.026, 2), primaryMat)
    );
    kneeCap.position.set(sx * 0.01, 0.01, 0.125);
    knee.add(kneeCap);

    // Heavy armored shin greave (`y = -0.02..-0.42`)
    const shinCore = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.17, 0.41, 0.19, 0.024, 2), darkInnerFrame)
    );
    shinCore.position.set(0, -0.225, -0.01);
    knee.add(shinCore);

    const shinArmor = enableShadow(
      new THREE.Mesh(createChamferedFrustumGeometry(0.25, 0.265, 0.275, 0.285, 0.405, 0.032, 0.032), primaryMat)
    );
    shinArmor.position.set(sx * 0.012, -0.23, 0.02);
    knee.add(shinArmor);

    // Front shin Marathon stencil decal (`┴` + checkerboard on left, glyph + dark checker on right)
    const shinFrontDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.33), shinDecalMat);
    shinFrontDecal.position.set(sx * 0.012, -0.232, 0.165);
    knee.add(shinFrontDecal);

    // Rear calf thruster-damper armor housing
    const calfBlock = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.205, 0.31, 0.12, 0.022, 2), secondaryMat)
    );
    calfBlock.position.set(sx * 0.008, -0.21, -0.12);
    knee.add(calfBlock);

    // ---- ANKLE PIVOT (`y = -0.45` -> world `0.15 m`) ----
    const ankle = new THREE.Group();
    ankle.name = isLeft ? 'leftAnkle' : 'rightAnkle';
    ankle.position.set(0, -0.45, 0.0);
    knee.add(ankle);

    // Ankle hydraulic collar & heel block (sole sits at local y = -0.15 -> world y = 0.000 m!)
    const ankleCollar = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.11, 12), gunmetalJoint)
    );
    ankleCollar.position.set(0, -0.02, -0.01);
    ankle.add(ankleCollar);

    const heelArmor = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.235, 0.11, 0.21, 0.022, 2), charcoalBlack)
    );
    heelArmor.position.set(sx * 0.006, -0.075, -0.035);
    ankle.add(heelArmor);

    // Heel tread sole -> bottom at -0.13 - 0.02 = -0.150 (world y = 0.000 m!)
    const heelSole = enableShadow(new THREE.Mesh(createRoundedBoxGeometry(0.245, 0.04, 0.22, 0.008, 1), rubberSole));
    heelSole.position.set(sx * 0.006, -0.13, -0.035);
    ankle.add(heelSole);

    // Side ankle bumper guards
    for (const side of [-1, 1]) {
      const bumper = new THREE.Mesh(createRoundedBoxGeometry(0.038, 0.085, 0.14, 0.01, 2), primaryMat);
      bumper.position.set(sx * 0.006 + side * 0.118, -0.055, 0.0);
      ankle.add(bumper);
    }

    // ---- TOE PIVOT (`y = -0.095, z = 0.115` -> forefoot bottom at local -0.055 -> world y = 0.000 m!) ----
    const toePivot = new THREE.Group();
    toePivot.name = isLeft ? 'leftToePivot' : 'rightToePivot';
    toePivot.position.set(sx * 0.006, -0.095, 0.115);
    ankle.add(toePivot);

    const toeArmor = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.23, 0.088, 0.175, 0.022, 2), primaryMat)
    );
    toeArmor.position.set(0, 0.012, 0.055);
    toePivot.add(toeArmor);

    const toeCapDark = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.055, 0.06, 0.014, 2), charcoalBlack)
    );
    toeCapDark.position.set(0, 0.01, 0.132);
    toePivot.add(toeCapDark);

    // Forefoot sole -> bottom at -0.035 - 0.02 = -0.055 (total world y = 0.15 - 0.095 - 0.055 = 0.000 m!)
    const toeSole = enableShadow(new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.04, 0.19, 0.008, 1), rubberSole));
    toeSole.position.set(0, -0.035, 0.06);
    toePivot.add(toeSole);

    bodyPivot.add(hip);
    return { hip, knee, ankle, toePivot };
  };

  const leftLeg = buildHeavyLeg(true);
  const rightLeg = buildHeavyLeg(false);

  // ==================== 2. PELVIS, MODULAR `UESC` / `K0` WAIST POUCHES ====================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'pelvisGroup';
  pelvisGroup.position.set(0, UESC_HEAVY_CONSTANTS.PELVIS_Y, 0);
  bodyPivot.add(pelvisGroup);

  const pelvisChassis = enableShadow(
    new THREE.Mesh(createChamferedFrustumGeometry(0.46, 0.34, 0.56, 0.38, 0.21, 0.045, 0.05), darkInnerFrame)
  );
  pelvisChassis.position.set(0, -0.04, 0);
  pelvisGroup.add(pelvisChassis);

  // Center Cool Light-Grey Ceramic Codpiece / Groin Armor
  const codpiece = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.24, 0.18, 0.032, 2), lightGreyCeramic)
  );
  codpiece.position.set(0, -0.04, 0.135);
  pelvisGroup.add(codpiece);

  const codpieceCenterStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.025), charcoalBlack);
  codpieceCenterStripe.position.set(0, -0.03, 0.222);
  pelvisGroup.add(codpieceCenterStripe);

  // Rear Light-Grey Pelvis Buttress Armor
  const rearPelvis = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.2, 0.14, 0.03, 2), lightGreyCeramic)
  );
  rearPelvis.position.set(0, 0.01, -0.175);
  pelvisGroup.add(rearPelvis);

  // Front Left & Right Modular Light-Grey `UESC` Waist Pouches
  for (const sx of [-1, 1]) {
    const frontPouch = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.225, 0.145, 0.135, 0.022, 2), lightGreyCeramic)
    );
    frontPouch.position.set(sx * 0.175, 0.075, 0.215);
    frontPouch.rotation.y = sx * 0.14;
    pelvisGroup.add(frontPouch);

    const frontDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.195, 0.11), waistUescMat);
    frontDecal.position.set(sx * 0.184, 0.075, 0.286);
    frontDecal.rotation.y = sx * 0.14;
    pelvisGroup.add(frontDecal);
  }

  // Outer Left & Right Charcoal-Black `K0` Flank Waist Pouches
  for (const sx of [-1, 1]) {
    const flankPouch = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.13, 0.14, 0.22, 0.02, 2), charcoalBlack)
    );
    flankPouch.position.set(sx * 0.315, 0.075, 0.02);
    pelvisGroup.add(flankPouch);

    const flankDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.185, 0.105), waistK0Mat);
    flankDecal.rotation.y = sx * (Math.PI / 2);
    flankDecal.position.set(sx * 0.384, 0.075, 0.02);
    pelvisGroup.add(flankDecal);
  }

  // ==================== 3. WAIST SPINE, RIBBED INDIGO-VIOLET CHEST & CIRCULAR SHOULDER RINGS ====================
  const waistPivot = new THREE.Group();
  waistPivot.name = 'waistPivot';
  waistPivot.position.set(0, UESC_HEAVY_CONSTANTS.WAIST_Y, 0);
  bodyPivot.add(waistPivot);

  const upperBody = new THREE.Group();
  upperBody.name = 'upperBody';
  waistPivot.add(upperBody);

  // Dark mechanical abdomen column
  const abdomenSpine = enableShadow(
    new THREE.Mesh(createChamferedFrustumGeometry(0.42, 0.3, 0.54, 0.36, 0.24, 0.04, 0.05), darkInnerFrame)
  );
  abdomenSpine.position.set(0, 0.05, 0);
  upperBody.add(abdomenSpine);

  // Broad Heavy Ballistic Upper Torso Chassis
  const torsoChassis = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.66, 0.49, 0.4, 0.05, 2), charcoalBlack)
  );
  torsoChassis.position.set(0, 0.38, -0.01);
  upperBody.add(torsoChassis);

  // Sculpted Ribbed Indigo-Violet Ballistic Chest Core (exact concept match!)
  const chestMainPlate = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.58, 0.34, 0.18, 0.036, 2), indigoVioletArmor)
  );
  chestMainPlate.position.set(0, 0.415, 0.155);
  upperBody.add(chestMainPlate);

  // 3 Distinct Sculpted Vertical Pectoral Armor Ribs + Dark Sternum Vent Slits
  for (const rx of [-0.185, 0, 0.185]) {
    const ribBlock = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.145, 0.27, 0.075, 0.018, 2), indigoVioletArmor)
    );
    ribBlock.position.set(rx, 0.425, 0.235);
    upperBody.add(ribBlock);

    // Subtle horizontal rib relief groove across each pectoral block
    const ribGroove = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.022, 0.02), indigoVioletDark);
    ribGroove.position.set(rx, 0.41, 0.268);
    upperBody.add(ribGroove);
  }

  // Dark armored upper collar gorget & sternum sensor bridge
  const collarGorget = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.11, 0.32, 0.03, 2), lightGreyCeramic)
  );
  collarGorget.position.set(0, 0.615, 0.01);
  upperBody.add(collarGorget);

  const collarCenterVent = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.07, 0.16, 0.014, 2), charcoalBlack);
  collarCenterVent.position.set(0, 0.62, 0.12);
  upperBody.add(collarCenterVent);

  // Lower-Chest Asymmetric Trauma Modules: Olive-Ochre `GR` Box + Black/Olive Diagonal Hazard Patch
  const grTraumaBox = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.29, 0.155, 0.135, 0.022, 2), oliveOchreMat)
  );
  grTraumaBox.position.set(-0.085, 0.165, 0.205);
  upperBody.add(grTraumaBox);

  const grDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 0.13), chestGrMat);
  grDecal.position.set(-0.085, 0.165, 0.276);
  upperBody.add(grDecal);

  const hazardBox = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.175, 0.155, 0.135, 0.02, 2), oliveOchreMat)
  );
  hazardBox.position.set(0.165, 0.165, 0.205);
  upperBody.add(hazardBox);

  const hazardDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.135), chestHazardMat);
  hazardDecal.position.set(0.165, 0.165, 0.276);
  upperBody.add(hazardDecal);

  // Prominent Recessed Circular Shoulder-Joint Rings (Iconic Marathon Heavy Mech Silhouette!)
  for (const sx of [-1, 1]) {
    const ringOuter = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.11, 18), gunmetalJoint)
    );
    ringOuter.rotation.z = Math.PI / 2;
    ringOuter.position.set(sx * 0.34, 0.5, 0.03);
    upperBody.add(ringOuter);

    const ringRim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 10, 18), charcoalBlack);
    ringRim.rotation.y = Math.PI / 2;
    ringRim.position.set(sx * 0.375, 0.5, 0.03);
    upperBody.add(ringRim);

    const frontRingAccent = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 16), charcoalBlack)
    );
    frontRingAccent.rotation.x = Math.PI / 2;
    frontRingAccent.position.set(sx * 0.275, 0.52, 0.215);
    upperBody.add(frontRingAccent);

    const frontRingCore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.062, 12), gunmetalJoint);
    frontRingCore.rotation.x = Math.PI / 2;
    frontRingCore.position.set(sx * 0.275, 0.52, 0.218);
    upperBody.add(frontRingCore);
  }

  // ==================== 4. HEAVY BACKPACK & 4 INDEPENDENTLY PIVOTED DORSAL CHEVRON FINS ====================
  const backpackGroup = new THREE.Group();
  backpackGroup.name = 'backpackGroup';
  backpackGroup.position.set(0, 0.4, -0.255);
  upperBody.add(backpackGroup);

  // Main Matte Charcoal Capacitor Housing
  const packCore = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.44, 0.24, 0.035, 2), charcoalBlack)
  );
  backpackGroup.add(packCore);

  // Olive-Ochre Side Battery Cells & Rear Hazard Vent Plates
  for (const sx of [-1, 1]) {
    const batteryCell = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(0.13, 0.34, 0.21, 0.022, 2), oliveOchreMat)
    );
    batteryCell.position.set(sx * 0.24, 0.03, -0.01);
    backpackGroup.add(batteryCell);

    // Rear chevron panel on back of each battery pod
    const rearHaz = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.26), chestHazardMat);
    rearHaz.rotation.y = Math.PI;
    rearHaz.position.set(sx * 0.145, 0.04, -0.124);
    backpackGroup.add(rearHaz);
  }

  // Central gunmetal heat-sink radiator grille on rear center
  const rearSink = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.28, 0.06, 0.012, 2), gunmetalJoint)
  );
  rearSink.position.set(0, -0.02, -0.125);
  backpackGroup.add(rearSink);

  // Helper for angled Marathon diagonal chevron fins (each on its own pivot!)
  const buildChevronFin = (
    name: string,
    x: number,
    y: number,
    z: number,
    len: number,
    w: number,
    d: number,
    rx: number,
    ry: number,
    rz: number
  ): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, y, z);
    pivot.rotation.set(rx, ry, rz);

    // Fin arm extends along +Y from its hinge pivot
    const finBody = enableShadow(
      new THREE.Mesh(createRoundedBoxGeometry(w, len, d, 0.01, 2), charcoalBlack)
    );
    finBody.position.set(0, len * 0.5, 0);
    pivot.add(finBody);

    // Crisp front & rear high-contrast olive-yellow/black chevron stencil plates
    const frontChev = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, len * 0.9), chevronFinMat);
    frontChev.position.set(0, len * 0.5, d * 0.5 + 0.003);
    pivot.add(frontChev);

    const rearChev = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, len * 0.9), chevronFinMat);
    rearChev.rotation.y = Math.PI;
    rearChev.position.set(0, len * 0.5, -(d * 0.5 + 0.003));
    pivot.add(rearChev);

    // Side olive stripes so chevrons read unmistakably in side profile too!
    for (const side of [-1, 1]) {
      const sideChev = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.9, len * 0.9), chevronFinMat);
      sideChev.rotation.y = side * (Math.PI / 2);
      sideChev.position.set(side * (w * 0.5 + 0.003), len * 0.5, 0);
      pivot.add(sideChev);
    }

    // Charcoal hinge knuckle at base
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, w * 1.25, 10), gunmetalJoint);
    knuckle.rotation.z = Math.PI / 2;
    pivot.add(knuckle);

    // Dark cap tip
    const tipCap = new THREE.Mesh(createRoundedBoxGeometry(w * 1.04, 0.045, d * 1.04, 0.008, 1), charcoalBlack);
    tipCap.position.set(0, len, 0);
    pivot.add(tipCap);

    backpackGroup.add(pivot);
    return pivot;
  };

  // Upper dorsal chevron capacitor fins (tips rise to ~2.43 m above ground!)
  const lUpperFin = buildChevronFin('lUpperFin', 0.195, 0.19, -0.03, 0.56, 0.105, 0.062, -0.22, 0.08, -0.24);
  const rUpperFin = buildChevronFin('rUpperFin', -0.195, 0.19, -0.03, 0.56, 0.105, 0.062, -0.22, -0.08, 0.24);
  // Lower angled outward-rearward exhaust stabilizer fins mounted cleanly on outer pack flanks!
  const lLowerFin = buildChevronFin('lLowerFin', 0.265, -0.1, -0.04, 0.34, 0.085, 0.055, -0.45, 0.16, -2.42);
  const rLowerFin = buildChevronFin('rLowerFin', -0.265, -0.1, -0.04, 0.34, 0.085, 0.055, -0.45, -0.16, 2.42);

  // ==================== 5. NECK & CANTILEVERED LIGHT-GREY CERAMIC HEAD CASSETTE ====================
  const neckPivot = new THREE.Group();
  neckPivot.name = 'neckPivot';
  neckPivot.position.set(0, UESC_HEAVY_CONSTANTS.NECK_Y, 0.015);
  upperBody.add(neckPivot);

  // Ribbed dark armored neck column
  const neckCore = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.125, 0.16, 12), darkInnerFrame));
  neckCore.position.set(0, 0.06, 0);
  neckPivot.add(neckCore);

  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.015, 8, 14), gunmetalJoint);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.025 + i * 0.038, 0);
    neckPivot.add(ring);
  }

  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, UESC_HEAVY_CONSTANTS.HEAD_Y, 0.01);
  neckPivot.add(headPivot);

  // Main Chunky Cantilevered Cool Light-Grey Ceramic Head Cassette (0.285 x 0.255 x 0.46 m)
  const headCassette = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.285, 0.255, 0.46, 0.028, 2), lightGreyCeramic)
  );
  headCassette.position.set(0, 0.115, 0.045);
  headPivot.add(headCassette);

  // Lower dark cybernetic chin/jaw cowling beneath cassette
  const chinCowl = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.075, 0.3, 0.018, 2), charcoalBlack)
  );
  chinCowl.position.set(0, -0.02, 0.03);
  headPivot.add(chinCowl);

  // Top Center Charcoal-Black Racing Band Plate
  const headTopBand = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.41), headTopMat);
  headTopBand.rotation.x = -Math.PI / 2;
  headTopBand.position.set(0, 0.246, 0.045);
  headPivot.add(headTopBand);

  // Swept Angular Rear Dorsal Crest Fin (rises to ~2.35 m total height!)
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, 0);
  crestShape.lineTo(0.22, 0);
  crestShape.lineTo(0.25, 0.155);
  crestShape.lineTo(0.14, 0.155);
  crestShape.lineTo(0, 0.02);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  crestGeo.translate(0, 0, -0.024);
  const headCrestFin = enableShadow(new THREE.Mesh(crestGeo, lightGreyCeramic));
  // Extrude is in XY -> rotate Y by +PI/2 so +X runs along -Z (sweeping rearward!)
  headCrestFin.rotation.y = Math.PI / 2;
  headCrestFin.position.set(0, 0.235, 0.03);
  headPivot.add(headCrestFin);

  // Separate Non-Mirrored Outward-Facing `UESC` Flank Plates on BOTH Left (+X) and Right (-X) Sides!
  const leftHeadStencil = new THREE.Mesh(new THREE.PlaneGeometry(0.415, 0.215), headSideMat);
  leftHeadStencil.rotation.y = Math.PI / 2;
  leftHeadStencil.position.set(0.146, 0.115, 0.045);
  headPivot.add(leftHeadStencil);

  const rightHeadStencil = new THREE.Mesh(new THREE.PlaneGeometry(0.415, 0.215), headSideMat);
  rightHeadStencil.rotation.y = -Math.PI / 2;
  rightHeadStencil.position.set(-0.146, 0.115, 0.045);
  headPivot.add(rightHeadStencil);

  // Rear dark optic/comms grille on back of head cassette
  const headRearPlate = new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.17, 0.035, 0.01, 2), charcoalBlack);
  headRearPlate.position.set(0, 0.115, -0.185);
  headPivot.add(headRearPlate);

  // Recessed Matte Obsidian Optical Visor Frame & Emissive Pixel-Diamond LED Matrix
  const visorBezel = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.265, 0.17, 0.045, 0.012, 2), charcoalBlack)
  );
  visorBezel.position.set(0, 0.11, 0.268);
  headPivot.add(visorBezel);

  const eyeVisorPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.135), eyeMat);
  eyeVisorPlane.position.set(0, 0.11, 0.294);
  headPivot.add(eyeVisorPlane);

  // Optional Anamorphic Lens Flare Group (scaled 0.0001 when hidden so Box3 stays tight!)
  const flareGroup = new THREE.Group();
  flareGroup.name = 'headFlareGroup';
  flareGroup.position.set(0, 0.11, 0.305);
  const flareTex = createHeavyAnamorphicFlareTex();
  const flareMat = new THREE.MeshBasicMaterial({
    ...texProp(flareTex),
    color: '#ff2b55',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flareMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.26), flareMat);
  flareGroup.add(flareMesh);
  flareGroup.visible = false;
  flareGroup.scale.setScalar(0.0001);
  headPivot.add(flareGroup);

  // ==================== 6. ASYMMETRIC MASSIVE BOXY SHOULDER PAULDRONS ====================
  // Left Shoulder Pauldron (`+X`): Cool Light-Grey Ceramic `5` Upper + Indigo-Violet `8` Lower Plate
  const lShoulderArmor = new THREE.Group();
  lShoulderArmor.name = 'lShoulderArmor';
  lShoulderArmor.position.set(0.435, 0.535, 0.01);
  upperBody.add(lShoulderArmor);

  const lPauldronUpper = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.255, 0.24, 0.355, 0.028, 2), lightGreyCeramic)
  );
  lPauldronUpper.position.set(0.03, 0.04, 0);
  lShoulderArmor.add(lPauldronUpper);

  // Crisp `5` decal on outer (+X) face (and subtle front dark armor trim strip, avoiding doubled digits!)
  const lPauldronOuter5 = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.2), leftShoulderUpperMat);
  lPauldronOuter5.rotation.y = Math.PI / 2;
  lPauldronOuter5.position.set(0.161, 0.04, 0);
  lShoulderArmor.add(lPauldronOuter5);

  const lPauldronFrontTrim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.032, 0.016), charcoalBlack);
  lPauldronFrontTrim.position.set(0.03, 0.115, 0.178);
  lShoulderArmor.add(lPauldronFrontTrim);

  // Hanging Lower Indigo-Violet `8` Pauldron Plate
  const lPauldronLower = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.225, 0.148, 0.305, 0.022, 2), indigoVioletArmor)
  );
  lPauldronLower.position.set(0.035, -0.145, 0);
  lShoulderArmor.add(lPauldronLower);

  const lPauldronOuter8 = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 0.122), leftShoulderLowerMat);
  lPauldronOuter8.rotation.y = Math.PI / 2;
  lPauldronOuter8.position.set(0.151, -0.145, 0);
  lShoulderArmor.add(lPauldronOuter8);

  // Right Shoulder Pauldron (`-X`): Massive Matte Charcoal-Black `UESC` / `6` Boxy Pauldron
  const rShoulderArmor = new THREE.Group();
  rShoulderArmor.name = 'rShoulderArmor';
  rShoulderArmor.position.set(-0.435, 0.535, 0.01);
  upperBody.add(rShoulderArmor);

  const rPauldronBox = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.265, 0.335, 0.37, 0.03, 2), charcoalBlack)
  );
  rPauldronBox.position.set(-0.03, -0.01, 0);
  rShoulderArmor.add(rPauldronBox);

  // Crisp `UESC` / `6` decal on outer (-X) face + subtle white front alignment bar
  const rPauldronOuter6 = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.29), rightShoulderMat);
  rPauldronOuter6.rotation.y = -Math.PI / 2;
  rPauldronOuter6.position.set(-0.166, -0.01, 0);
  rShoulderArmor.add(rPauldronOuter6);

  const rPauldronFrontBar = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.028, 0.016), whiteAccent);
  rPauldronFrontBar.position.set(-0.03, 0.105, 0.186);
  rShoulderArmor.add(rPauldronFrontBar);

  // ==================== 7. LEFT ARM (`+X`), SHIELD PROJECTOR & FLAT THICK ENERGY SHIELD ====================
  const leftArm = new THREE.Group();
  leftArm.name = 'leftArm';
  leftArm.rotation.order = 'YXZ';
  leftArm.position.set(0.415, UESC_HEAVY_CONSTANTS.SHOULDER_Y, 0.01);
  upperBody.add(leftArm);

  // Upper Arm Bicep
  const lBicepCore = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.15, 0.34, 0.16, 0.025, 2), darkInnerFrame)
  );
  lBicepCore.position.set(0.02, -0.18, 0);
  leftArm.add(lBicepCore);

  const lBicepPlate = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.175, 0.24, 0.185, 0.024, 2), indigoVioletDark)
  );
  lBicepPlate.position.set(0.025, -0.19, 0.005);
  leftArm.add(lBicepPlate);

  // Left Elbow Pivot (`lElbow`)
  const lElbow = new THREE.Group();
  lElbow.name = 'lElbow';
  lElbow.position.set(0.02, -0.36, 0);
  leftArm.add(lElbow);

  const lElbowDrum = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.17, 12), gunmetalJoint));
  lElbowDrum.rotation.z = Math.PI / 2;
  lElbow.add(lElbowDrum);

  // Heavy Left Forearm Vambrace (Light-Grey Ceramic + Gunmetal)
  const lForearmArmor = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.165, 0.33, 0.18, 0.024, 2), lightGreyCeramic)
  );
  lForearmArmor.position.set(0, -0.185, 0.0);
  lElbow.add(lForearmArmor);

  const lForearmCuff = new THREE.Mesh(createRoundedBoxGeometry(0.175, 0.08, 0.19, 0.015, 2), charcoalBlack);
  lForearmCuff.position.set(0, -0.31, 0);
  lElbow.add(lForearmCuff);

  // Left Wrist & Heavy Armored Gauntlet (`lWrist`)
  const lWrist = new THREE.Group();
  lWrist.name = 'lWrist';
  lWrist.position.set(0, -0.36, 0);
  lElbow.add(lWrist);

  const lHand = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.12, 0.135, 0.125, 0.024, 2), lightGreyTrim)
  );
  lHand.position.set(0, -0.06, 0.01);
  lWrist.add(lHand);

  const lKnuckles = new THREE.Mesh(createRoundedBoxGeometry(0.125, 0.065, 0.055, 0.012, 2), charcoalBlack);
  lKnuckles.position.set(0, -0.1, 0.055);
  lWrist.add(lKnuckles);

  // ---- LEFT FOREARM HARD-LIGHT SHIELD PROJECTOR (`shieldEmitterGroup`, Detail B in Concept!) ----
  const shieldEmitterGroup = new THREE.Group();
  shieldEmitterGroup.name = 'shieldEmitterGroup';
  shieldEmitterGroup.position.set(0.095, -0.175, 0.01);
  lElbow.add(shieldEmitterGroup);

  // Main beveled gunmetal + light-grey projector housing
  const emitterChassis = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.105, 0.3, 0.17, 0.02, 2), gunmetalJoint)
  );
  shieldEmitterGroup.add(emitterChassis);

  const emitterArmorCap = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.065, 0.25, 0.14, 0.016, 2), lightGreyCeramic)
  );
  emitterArmorCap.position.set(0.04, 0, 0);
  shieldEmitterGroup.add(emitterArmorCap);

  // Recessed glowing Electric-Cyan rectangular emitter aperture window & top/bottom emitter vents
  const emitterRecess = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.155, 0.072), charcoalBlack);
  emitterRecess.position.set(0.068, 0, 0);
  shieldEmitterGroup.add(emitterRecess);

  const emitterCoreWindow = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.125, 0.048), emitterGlowMat);
  emitterCoreWindow.position.set(0.078, 0, 0);
  shieldEmitterGroup.add(emitterCoreWindow);

  for (const sy of [-0.145, 0.145]) {
    const emitterBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.024, 0.095), emitterGlowMat);
    emitterBar.position.set(0.025, sy, 0);
    shieldEmitterGroup.add(emitterBar);
  }

  // ---- PERFECTLY FLAT, THICK EXTRUDED HARD-LIGHT ENERGY SHIELD (`energyShieldGroup`) ----
  // Mounted inside `shieldEmitterGroup` calibrated so that in `'deployed'` pose (`leftArm.rx + lElbow.rx = -PI/2`),
  // rotating `energyShieldGroup` by +PI/2 around X makes the flat shield stand 100% vertically upright
  // facing forward along the phalanx guard plane, hovering ~0.09 m above ground!
  const energyShieldGroup = new THREE.Group();
  energyShieldGroup.name = 'energyShieldGroup';
  energyShieldGroup.position.set(-0.44, -0.3, -0.47);
  energyShieldGroup.rotation.set(Math.PI / 2, 0, 0);
  shieldEmitterGroup.add(energyShieldGroup);

  const outerShieldGeo = createFlatThickNotchedShieldGeometry(
    UESC_HEAVY_CONSTANTS.SHIELD_WIDTH_M,
    UESC_HEAVY_CONSTANTS.SHIELD_HEIGHT_M,
    UESC_HEAVY_CONSTANTS.SHIELD_THICKNESS_M,
    UESC_HEAVY_CONSTANTS.SHIELD_NOTCH_WIDTH_M,
    UESC_HEAVY_CONSTANTS.SHIELD_NOTCH_DEPTH_M,
    UESC_HEAVY_CONSTANTS.SHIELD_NOTCH_CENTER_X,
    0.006
  );

  // Assign material group 0 (front/back flat faces) = frosted cobalt/ice texture,
  // material group 1 (8.2 cm extruded perimeter walls) = bright frosted ice-white glow!
  const shieldOuterMesh = new THREE.Mesh(outerShieldGeo, [shieldOuterMat, shieldSideRimMat]);
  shieldOuterMesh.name = 'energyShieldSlab';
  shieldOuterMesh.renderOrder = 10;
  energyShieldGroup.add(shieldOuterMesh);

  // Inset Additive Volumetric Cobalt Plasma Core inside the 8.2 cm slab
  const coreShieldGeo = createFlatThickNotchedShieldGeometry(
    UESC_HEAVY_CONSTANTS.SHIELD_WIDTH_M - 0.048,
    UESC_HEAVY_CONSTANTS.SHIELD_HEIGHT_M - 0.048,
    UESC_HEAVY_CONSTANTS.SHIELD_THICKNESS_M * 0.44,
    UESC_HEAVY_CONSTANTS.SHIELD_NOTCH_WIDTH_M + 0.044,
    UESC_HEAVY_CONSTANTS.SHIELD_NOTCH_DEPTH_M + 0.022,
    UESC_HEAVY_CONSTANTS.SHIELD_NOTCH_CENTER_X,
    0.002
  );
  const shieldCoreMesh = new THREE.Mesh(coreShieldGeo, shieldCoreMat);
  shieldCoreMesh.name = 'energyShieldPlasmaCore';
  shieldCoreMesh.renderOrder = 9;
  energyShieldGroup.add(shieldCoreMesh);

  // Razor-crisp Glowing Ice-White Outer Perimeter & Thickness Edge Lines
  const shieldEdgeLines = new THREE.LineSegments(new THREE.EdgesGeometry(outerShieldGeo, 25), shieldEdgeMat);
  shieldEdgeLines.name = 'energyShieldEdges';
  shieldEdgeLines.renderOrder = 11;
  energyShieldGroup.add(shieldEdgeLines);

  // Twin Hard-Light Projection Tether Beams anchoring back of shield to the left forearm emitter
  const shieldTetherMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const ty of [0.36, 0.56]) {
    const tether = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.24), shieldTetherMat);
    tether.position.set(0.44, ty, -0.15);
    energyShieldGroup.add(tether);
  }

  // ==================== 8. RIGHT ARM (`-X`) & UESC HEAVY SUPPRESSION CARBINE ====================
  const weaponArm = new THREE.Group();
  weaponArm.name = 'weaponArm';
  weaponArm.rotation.order = 'YXZ';
  weaponArm.position.set(-0.415, UESC_HEAVY_CONSTANTS.SHOULDER_Y, 0.01);
  upperBody.add(weaponArm);

  // Charcoal-black heavy armored bicep
  const rBicepCore = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.155, 0.34, 0.165, 0.025, 2), darkInnerFrame)
  );
  rBicepCore.position.set(-0.02, -0.18, 0);
  weaponArm.add(rBicepCore);

  const rBicepPlate = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.24, 0.19, 0.024, 2), charcoalBlack)
  );
  rBicepPlate.position.set(-0.025, -0.19, 0.005);
  weaponArm.add(rBicepPlate);

  // Right Elbow Pivot (`rElbow`)
  const rElbow = new THREE.Group();
  rElbow.name = 'rElbow';
  rElbow.position.set(-0.02, -0.36, 0);
  weaponArm.add(rElbow);

  const rElbowDrum = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.17, 12), gunmetalJoint));
  rElbowDrum.rotation.z = Math.PI / 2;
  rElbow.add(rElbowDrum);

  // Right Forearm Vambrace with crisp `UESC` wrist cuff lettering
  const rForearmArmor = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.165, 0.33, 0.18, 0.024, 2), charcoalBlack)
  );
  rForearmArmor.position.set(0, -0.185, 0);
  rElbow.add(rForearmArmor);

  const rForearmOuterDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.105), rightForearmMat);
  rForearmOuterDecal.rotation.y = -Math.PI / 2;
  rForearmOuterDecal.position.set(-0.086, -0.22, 0.0);
  rElbow.add(rForearmOuterDecal);

  const rForearmFrontDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.09), rightForearmMat);
  rForearmFrontDecal.position.set(0, -0.24, 0.094);
  rElbow.add(rForearmFrontDecal);

  // Right Wrist & Armored Trigger Gauntlet (`rWrist`)
  const rWrist = new THREE.Group();
  rWrist.name = 'rWrist';
  rWrist.position.set(0, -0.36, 0);
  rElbow.add(rWrist);

  const rHand = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.12, 0.135, 0.125, 0.024, 2), charcoalBlack)
  );
  rHand.position.set(0, -0.06, 0.01);
  rWrist.add(rHand);

  // ---- Compact Brutalist UESC Heavy Suppression Carbine (`rifleGroup` + `rifleSlide` + `muzzleObj`) ----
  const rifleGroup = new THREE.Group();
  rifleGroup.name = 'rifleGroup';
  rifleGroup.position.set(0.01, -0.08, 0.14);
  rifleGroup.rotation.set(Math.PI / 2, 0, 0);
  rWrist.add(rifleGroup);

  // Heavy blocky matte charcoal/gunmetal receiver
  const receiverLower = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.098, 0.145, 0.44, 0.018, 2), charcoalBlack)
  );
  rifleGroup.add(receiverLower);

  const receiverUpper = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.108, 0.095, 0.48, 0.02, 2), gunmetalJoint)
  );
  receiverUpper.position.set(0, 0.048, 0.04);
  rifleGroup.add(receiverUpper);

  // Compact heavy buffer stock + pistol grip + bulky straight drum/box magazine
  const stockBody = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.082, 0.12, 0.19, 0.016, 2), charcoalBlack)
  );
  stockBody.position.set(0, 0.005, -0.29);
  rifleGroup.add(stockBody);

  const stockButt = new THREE.Mesh(createRoundedBoxGeometry(0.088, 0.145, 0.036, 0.01, 2), rubberSole);
  stockButt.position.set(0, -0.005, -0.39);
  rifleGroup.add(stockButt);

  const pistolGrip = new THREE.Mesh(createRoundedBoxGeometry(0.056, 0.135, 0.07, 0.012, 2), charcoalBlack);
  pistolGrip.position.set(0, -0.1, -0.095);
  pistolGrip.rotation.x = 0.22;
  rifleGroup.add(pistolGrip);

  const heavyMag = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.068, 0.185, 0.098, 0.012, 2), gunmetalJoint)
  );
  heavyMag.position.set(0, -0.135, 0.09);
  heavyMag.rotation.x = -0.12;
  rifleGroup.add(heavyMag);

  // Top tactical rail & low-profile crimson optic sight
  const opticBlock = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.062, 0.06, 0.16, 0.012, 2), charcoalBlack)
  );
  opticBlock.position.set(0, 0.125, 0.03);
  rifleGroup.add(opticBlock);

  const opticLens = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.016), crimsonGlowMat);
  opticLens.position.set(0, 0.126, 0.114);
  rifleGroup.add(opticLens);

  // Crisp white UESC receiver flank stripes
  for (const sx of [-1, 1]) {
    const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.22), whiteAccent);
    flankStripe.position.set(sx * 0.056, 0.052, 0.08);
    rifleGroup.add(flankStripe);
  }

  // Independent Moving Recoil Shroud / Barrel Slide (`rifleSlide`)
  const rifleSlide = new THREE.Group();
  rifleSlide.name = 'rifleSlide';
  rifleGroup.add(rifleSlide);

  const barrelShroud = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.094, 0.112, 0.27, 0.018, 2), charcoalBlack)
  );
  barrelShroud.position.set(0, 0.026, 0.34);
  rifleSlide.add(barrelShroud);

  const heavyBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 10), gunmetalJoint);
  heavyBarrel.rotation.x = Math.PI / 2;
  heavyBarrel.position.set(0, 0.034, 0.52);
  rifleSlide.add(heavyBarrel);

  const muzzleComp = enableShadow(
    new THREE.Mesh(createRoundedBoxGeometry(0.066, 0.068, 0.095, 0.012, 2), charcoalBlack)
  );
  muzzleComp.position.set(0, 0.034, 0.64);
  rifleSlide.add(muzzleComp);

  // Exact muzzle origin for projectile tracers
  const muzzleObj = new THREE.Object3D();
  muzzleObj.name = 'muzzleObj';
  muzzleObj.position.set(0, 0.034, 0.695);
  rifleSlide.add(muzzleObj);

  // Hidden 3D Crimson Starburst Muzzle Flash (scaled to 0.0001 when hidden so Box3 stays tight!)
  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.name = 'muzzleFlashGroup';
  muzzleFlashGroup.position.set(0, 0.034, 0.725);
  const flashMat = new THREE.MeshBasicMaterial({
    color: '#ff3b5c',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), flashMat);
    spike.rotation.z = (i * Math.PI) / 3;
    spike.rotation.x = Math.PI / 2;
    muzzleFlashGroup.add(spike);
  }
  muzzleFlashGroup.visible = false;
  muzzleFlashGroup.scale.setScalar(0.0001);
  rifleSlide.add(muzzleFlashGroup);

  // ==================== OPTIONAL 1.8M HUMAN RUNNER SCALE SILHOUETTE ====================
  if (includeScaleRunner) {
    const runner = createRunnerScaleSilhouette();
    runner.position.set(1.46, 0, -0.05);
    root.add(runner);
  }

  // ==================== EYE STATE, SHIELD DEPLOYMENT & POSE PRESET APIS ====================
  const setEyeState = (state: UescEyeState, timeSec = 0): void => {
    if (state === 'stunned') {
      eyeMat.map = eyeTexStunned;
      eyeMat.color.set('#ffffff');
      eyeMat.needsUpdate = true;
      flareGroup.visible = false;
      flareGroup.scale.setScalar(0.0001);
    } else if (state === 'combat_flare') {
      eyeMat.map = eyeTexCombat;
      eyeMat.color.set('#ffffff');
      eyeMat.needsUpdate = true;
      flareGroup.visible = true;
      const pulse = timeSec > 0 ? 1.0 + Math.sin(timeSec * 16) * 0.14 : 1.0;
      flareGroup.scale.set(pulse, 1.0, 1.0);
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

  // Pre-allocated shield palette colors for zero-GC live damage color-shifting (Blue -> Magenta -> Red)
  const colOuterBlue = new THREE.Color('#98d8ff');
  const colOuterMagenta = new THREE.Color('#f78ae8');
  const colOuterRed = new THREE.Color('#ff6b78');

  const colEmissBlue = new THREE.Color('#2563eb');
  const colEmissMagenta = new THREE.Color('#db1f9e');
  const colEmissRed = new THREE.Color('#e6122e');

  const colRimBlue = new THREE.Color('#e8f8ff');
  const colRimMagenta = new THREE.Color('#ffe0fa');
  const colRimRed = new THREE.Color('#ffd8dc');

  const colCoreBlue = new THREE.Color('#3b82f6');
  const colCoreMagenta = new THREE.Color('#ec4899');
  const colCoreRed = new THREE.Color('#ff1744');

  const colEdgeBlue = new THREE.Color('#f2fbff');
  const colEdgeMagenta = new THREE.Color('#fff0fd');
  const colEdgeRed = new THREE.Color('#ffecef');

  const colTetherBlue = new THREE.Color('#7dd3fc');
  const colTetherMagenta = new THREE.Color('#f472b6');
  const colTetherRed = new THREE.Color('#ff4d6a');

  const colEmitBlue = new THREE.Color('#67d8ff');
  const colEmitMagenta = new THREE.Color('#f472b6');
  const colEmitRed = new THREE.Color('#ff2a4d');

  const colWhiteHot = new THREE.Color('#ffffff');

  let curShieldDeploy = 1.0;
  let curShieldHealth = 1.0;
  let curShieldFlicker = 1.0;

  const lerp3Stop = (
    out: THREE.Color,
    h: number,
    cBlue: THREE.Color,
    cMagenta: THREE.Color,
    cRed: THREE.Color
  ): THREE.Color => {
    if (h >= 0.5) {
      // 1.0 -> 0.5: Cobalt Blue -> Marathon Electric Magenta
      const u = (1.0 - h) / 0.5;
      out.copy(cBlue).lerp(cMagenta, u);
    } else {
      // 0.5 -> 0.12: Electric Magenta -> Signal Crimson Red
      const u = Math.max(0, Math.min(1, (0.5 - h) / 0.38));
      out.copy(cMagenta).lerp(cRed, u);
    }
    return out;
  };

  const applyShieldOpacity = (): void => {
    const t = curShieldDeploy;
    const f = curShieldFlicker;
    shieldOuterMat.opacity = 0.56 * t * f;
    shieldSideRimMat.opacity = 0.94 * t * (0.72 + 0.28 * f);
    shieldCoreMat.opacity = 0.32 * t * f;
    shieldEdgeMat.opacity = 0.98 * t * (0.68 + 0.32 * f);
    shieldTetherMat.opacity = 0.48 * t * f;
  };

  const setShieldHealth = (health01: number, hitPulse01 = 0, timeSec = 0): void => {
    const h = Math.max(0, Math.min(1, health01));
    const hit = Math.max(0, Math.min(1, hitPulse01));
    curShieldHealth = h;

    // Subtle critical instability flicker below 28% shield integrity
    if (h < 0.28 && h > 0.001 && timeSec > 0) {
      const crit = (0.28 - h) / 0.28;
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 48) * Math.cos(timeSec * 29);
      curShieldFlicker = 1.0 - crit * 0.26 * wave;
    } else {
      curShieldFlicker = 1.0;
    }

    lerp3Stop(shieldOuterMat.color, h, colOuterBlue, colOuterMagenta, colOuterRed);
    lerp3Stop(shieldOuterMat.emissive, h, colEmissBlue, colEmissMagenta, colEmissRed);
    lerp3Stop(shieldSideRimMat.color, h, colRimBlue, colRimMagenta, colRimRed);
    lerp3Stop(shieldCoreMat.color, h, colCoreBlue, colCoreMagenta, colCoreRed);
    lerp3Stop(shieldEdgeMat.color, h, colEdgeBlue, colEdgeMagenta, colEdgeRed);
    lerp3Stop(shieldTetherMat.color, h, colTetherBlue, colTetherMagenta, colTetherRed);
    lerp3Stop(emitterGlowMat.color, h, colEmitBlue, colEmitMagenta, colEmitRed);

    if (hit > 0.001) {
      shieldOuterMat.color.lerp(colWhiteHot, hit * 0.48);
      shieldSideRimMat.color.lerp(colWhiteHot, hit * 0.72);
      shieldCoreMat.color.lerp(colWhiteHot, hit * 0.55);
      shieldEdgeMat.color.lerp(colWhiteHot, hit * 0.8);
      emitterGlowMat.color.lerp(colWhiteHot, hit * 0.55);
    }

    shieldOuterMat.emissiveIntensity = (0.96 + hit * 0.85) * (0.85 + 0.15 * curShieldFlicker);
    applyShieldOpacity();
  };

  const setShieldDeploy = (amount01: number): void => {
    const t = Math.max(0, Math.min(1, amount01));
    curShieldDeploy = t;
    if (t <= 0.005) {
      energyShieldGroup.visible = false;
      energyShieldGroup.scale.setScalar(0.0001);
      energyShieldGroup.position.set(0.0, -0.3, -0.47);
      // Keep emitter subtly tinted to current shield integrity when stowed/recharging
      lerp3Stop(emitterGlowMat.color, curShieldHealth, colEmitBlue, colEmitMagenta, colEmitRed);
      if (curShieldHealth <= 0.01) {
        emitterGlowMat.color.set('#b91c1c');
      }
    } else {
      energyShieldGroup.visible = true;
      // Smoothly project flat slab outward from forearm emitter aperture (x = 0.0 -> -0.44)
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      const sx = 0.12 + 0.88 * easeOut;
      const sy = 0.12 + 0.88 * Math.min(1, t * 1.15);
      energyShieldGroup.scale.set(sx, sy, 1);
      energyShieldGroup.position.set(-0.44 * easeOut, -0.3, -0.47);
      applyShieldOpacity();
    }
  };

  const applyPosePreset = (preset: UescHeavyPosePreset): void => {
    // Reset all articulation pivots cleanly first
    bodyPivot.position.set(0, 0, 0);
    bodyPivot.rotation.set(0, 0, 0);
    pelvisGroup.rotation.set(0, 0, 0);
    waistPivot.rotation.set(0, 0, 0);
    neckPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    lShoulderArmor.rotation.set(0, 0, 0);
    rShoulderArmor.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
    lElbow.rotation.set(0, 0, 0);
    lWrist.rotation.set(0, 0, 0);
    weaponArm.rotation.set(0, 0, 0);
    rElbow.rotation.set(0, 0, 0);
    rWrist.rotation.set(0, 0, 0);
    rifleGroup.position.set(0.01, -0.08, 0.14);
    rifleGroup.rotation.set(Math.PI / 2, 0, 0);
    leftLeg.hip.rotation.set(0, 0, 0);
    leftLeg.knee.rotation.set(0, 0, 0);
    leftLeg.ankle.rotation.set(0, 0, 0);
    leftLeg.toePivot.rotation.set(0, 0, 0);
    rightLeg.hip.rotation.set(0, 0, 0);
    rightLeg.knee.rotation.set(0, 0, 0);
    rightLeg.ankle.rotation.set(0, 0, 0);
    rightLeg.toePivot.rotation.set(0, 0, 0);

    if (preset === 'ortho_a_pose') {
      // Clean grounded orthographic A-pose for Front / Side / Rear elevations (Panel 03 in concept!)
      leftArm.rotation.set(0.02, 0, 0.14);
      lElbow.rotation.set(-0.12, 0, 0);
      weaponArm.rotation.set(0.04, 0, -0.14);
      rElbow.rotation.set(-0.18, 0, 0);
      rifleGroup.position.set(-0.02, -0.08, 0.12);
      rifleGroup.rotation.set(0.82, 0, 0);
      setShieldDeploy(0);
    } else if (preset === 'stowed') {
      // Combat-ready Hero Stowed stance (Panel 02 in concept!)
      leftLeg.hip.rotation.set(-0.08, 0.1, 0.04);
      leftLeg.knee.rotation.set(0.14, 0, 0);
      leftLeg.ankle.rotation.set(-0.06, 0, -0.04);
      rightLeg.hip.rotation.set(0.08, -0.08, -0.04);
      rightLeg.knee.rotation.set(0.1, 0, 0);
      rightLeg.ankle.rotation.set(-0.18, 0, 0.04);
      bodyPivot.position.y = -0.012;

      waistPivot.rotation.set(0.02, -0.08, 0);
      headPivot.rotation.set(0.02, 0.1, 0);

      // Left arm bent slightly forward displaying forearm shield projector
      leftArm.rotation.set(-0.22, -0.08, 0.1);
      lElbow.rotation.set(-0.46, 0, 0);

      // Right arm holding Heavy Suppression Carbine at low-ready
      weaponArm.rotation.set(-0.24, 0.16, -0.12);
      rElbow.rotation.set(-0.52, 0, 0);
      rifleGroup.position.set(-0.01, -0.08, 0.14);
      rifleGroup.rotation.set(0.95, 0.06, 0);
      setShieldDeploy(0);
    } else {
      // `'deployed'` Phalanx Stance (Panel 01 in concept + flat thick shield reference!)
      // Grounded wide bracing stance (soles flat on ground!)
      leftLeg.hip.rotation.set(-0.06, 0.08, 0.03);
      leftLeg.knee.rotation.set(0.12, 0, 0);
      leftLeg.ankle.rotation.set(-0.06, 0, -0.03);
      rightLeg.hip.rotation.set(0.06, -0.1, -0.03);
      rightLeg.knee.rotation.set(0.08, 0, 0);
      rightLeg.ankle.rotation.set(-0.14, 0, 0.03);
      bodyPivot.position.y = -0.008;

      waistPivot.rotation.set(0.0, 0.04, 0);
      headPivot.rotation.set(0.02, -0.04, 0);

      // Left arm raised horizontally forward-inward (`leftArm.x + lElbow.x = -PI/2`),
      // locking the full-width flat thick energy shield 100% vertically upright across the entire body!
      leftArm.rotation.set(-0.45, -0.18, 0);
      lElbow.rotation.set(-Math.PI / 2 + 0.45, 0, 0);
      lShoulderArmor.rotation.set(-0.14, -0.08, 0.05);

      // Right arm & Heavy Suppression Carbine tucked safely behind the shield plane with barrel
      // aimed dead-parallel to the shield normal cleanly protruding through the crisp U-notch!
      weaponArm.rotation.set(-0.14, 0.66, 0);
      rElbow.rotation.set(-Math.PI / 2 + 0.14, 0, 0);
      rWrist.rotation.set(0, 0, -0.84);
      rifleGroup.position.set(0.06, 0.1, 0.06);
      rifleGroup.rotation.set(Math.PI / 2, 0, 0);
      rShoulderArmor.rotation.set(-0.1, 0.1, -0.05);

      setShieldDeploy(1);
    }
  };

  setEyeState(eyeState);
  setShieldHealth(1.0);
  applyPosePreset(pose);
  if (!shieldDeployed) {
    setShieldDeploy(0);
  }

  return {
    root,
    bodyPivot,
    pelvisGroup,
    waistPivot,
    upperBody,
    backpackGroup,
    lUpperFin,
    rUpperFin,
    lLowerFin,
    rLowerFin,
    neckPivot,
    headPivot,
    lShoulderArmor,
    rShoulderArmor,
    leftArm,
    lElbow,
    lWrist,
    shieldEmitterGroup,
    energyShieldGroup,
    weaponArm,
    rElbow,
    rWrist,
    rifleGroup,
    rifleSlide,
    muzzleObj,
    muzzleFlashGroup,
    leftLeg,
    rightLeg,
    eyeMat,
    flareGroup,
    shieldOuterMat,
    shieldSideRimMat,
    shieldCoreMat,
    shieldEdgeMat,
    shieldTetherMat,
    emitterGlowMat,
    armorMats,
    setEyeState,
    setShieldDeploy,
    setShieldHealth,
    applyPosePreset,
  };
}

// ==================== 6-PANEL STUDIO TURNAROUND SCENE BUILDER ====================

export interface UescHeavyTrooperStudioScenes {
  deployedScaleSlot: THREE.Group;
  deployedRig: UescHeavyTrooperRig;
  stowedHeroSlot: THREE.Group;
  stowedRig: UescHeavyTrooperRig;
  orthoSlot: THREE.Group;
  orthoRig: UescHeavyTrooperRig;
  macroDeployedSlot: THREE.Group;
  macroRig: UescHeavyTrooperRig;
}

/**
 * Builds the 4 studio showcase slots for `?modelInspect=prop:uesc_heavy_trooper`:
 *  - Slot 0: Deployed Energy Shield Hero + 1.8m Runner Scale Silhouette (Panel 01)
 *  - Slot 1: Shield Stowed Combat-Ready Hero (Panel 02)
 *  - Slot 2: Clean Orthographic A-Pose Trooper for unobstructed Front / Left Side / Rear elevations (Panels 03, 04, 05)
 *  - Slot 3: Macro Showcase with Deployed Flat Thick Energy Shield & Glowing Forearm Projector (Panel 06)
 */
export function createUescHeavyTrooperStudioScenes(): UescHeavyTrooperStudioScenes {
  const deployedRig = createUescHeavyTrooperMesh({
    eyeState: 'combat',
    pose: 'deployed',
    shieldDeployed: true,
    castShadows: true,
    includeScaleRunner: true,
  });

  const stowedRig = createUescHeavyTrooperMesh({
    eyeState: 'combat',
    pose: 'stowed',
    shieldDeployed: false,
    castShadows: true,
  });

  const orthoRig = createUescHeavyTrooperMesh({
    eyeState: 'combat',
    pose: 'ortho_a_pose',
    shieldDeployed: false,
    castShadows: true,
  });

  const macroRig = createUescHeavyTrooperMesh({
    eyeState: 'combat',
    pose: 'deployed',
    shieldDeployed: true,
    castShadows: true,
  });

  return {
    deployedScaleSlot: deployedRig.root,
    deployedRig,
    stowedHeroSlot: stowedRig.root,
    stowedRig,
    orthoSlot: orthoRig.root,
    orthoRig,
    macroDeployedSlot: macroRig.root,
    macroRig,
  };
}
