import { TAU_CETI_ITEMS_BY_ID } from '../data/items/index';
import { FACTION_COLORS, ItemDefinition } from '../data/schema';
import { ITEMS } from '../shared/recipes';
import { ItemId } from '../shared/types';

const iconCache = new Map<string, string>();

/**
 * Returns the crisp photorealistic Marathon 2025 PBR icon URL for all 155 Project Tau Ceti items
 * (served from `public/icons/<item_id>.png`), falling back to procedural Canvas 2D rendering only
 * if an unknown/custom ItemId is requested.
 */
export function getItemIcon(item: ItemId): string {
  const cached = iconCache.get(item);
  if (cached) return cached;

  const tcDef: ItemDefinition | undefined = TAU_CETI_ITEMS_BY_ID[item];
  if (tcDef) {
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    const url = `${base}icons/${item}.png`;
    iconCache.set(item, url);
    return url;
  }

  return getFallbackProceduralItemIcon(item);
}

function getFallbackProceduralItemIcon(item: ItemId): string {
  const tcDef: ItemDefinition | undefined = TAU_CETI_ITEMS_BY_ID[item];
  const def = ITEMS[item];

  // Hand-crafted bespoke illustrations for Layer 0–2;
  // all higher-layer items automatically render via Marathon faction-coded `getTauCetiItemIcon()`.
  const bespokeItems = new Set([
    'ore_ferrite',
    'ore_cuprite',
    'ore_regolith',
    'bio_raw',
    'bio_sparkleaf',
    'bio_unstable',
    'fuel_biocell',
    'ingot_ferrite',
    'ingot_cuprite',
    'part_deimos_plate',
    'part_deimos_rod',
    'part_plasma_fil',
    'part_alt_wire',
    'part_cond_cable',
    'part_poly_conc',
    'part_reinf_plate',
    'part_cuprite_foil',
    'part_kin_rotor',
    'part_struct_frame',
    'part_biostrip',
    'curr_scrip',
    'orb_hull_plate',
    'eq_drop_drill',
    'eq_kin_cutter',
    'eq_patch_kit',
    'eq_scanner',
    'ore_carbonite',
    'fld_coolant',
    'ingot_trax_steel',
    'part_trax_beam',
    'part_press_cond',
    'part_armor_beam',
    'part_stator',
    'part_servo_motor',
    'orb_exo_rig',
    'orb_wire_loom',
    'eq_arc_baton',
    'eq_spike_gun',
    'ammo_kin_spike',
  ]);

  if (tcDef && !bespokeItems.has(item)) {
    const url = getTauCetiItemIcon(tcDef);
    iconCache.set(item, url);
    return url;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Subtle dark radial vignette behind icon for crisp readability
  const bg = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  bg.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (item) {
    case 'ore_ferrite':
      drawOreRock(ctx, '#8f9aa8', '#c6d0dd', '#4b5563');
      break;
    case 'ore_cuprite':
      drawOreRock(ctx, '#d97336', '#f7b279', '#7c3412');
      break;
    case 'ore_regolith':
      drawStoneChunks(ctx);
      break;
    case 'part_poly_conc':
      drawConcreteSlab(ctx);
      break;
    case 'bio_sparkleaf':
      drawLeaves(ctx);
      break;
    case 'bio_raw':
      drawWoodLogs(ctx);
      break;
    case 'bio_unstable':
      drawUnstableBiomass(ctx);
      break;
    case 'fuel_biocell':
      drawBiomassBriquette(ctx);
      break;
    case 'ingot_ferrite':
      drawIngot(ctx, '#a8b3c2', '#e2e8f0', '#5b6675');
      break;
    case 'ingot_cuprite':
      drawIngot(ctx, '#e07b42', '#ffbe8f', '#8c3d15');
      break;
    case 'part_deimos_plate':
      drawPlate(ctx, '#8f9fb3', '#cfd9e6', '#465466', false);
      break;
    case 'part_reinf_plate':
      drawPlate(ctx, '#5b728f', '#9bb5d4', '#263547', true);
      break;
    case 'part_deimos_rod':
      drawRod(ctx);
      break;
    case 'part_plasma_fil':
      drawScrews(ctx);
      break;
    case 'part_alt_wire':
      drawWireCoil(ctx, '#f0944d', '#ffd0a6', '#8f4716');
      break;
    case 'part_cond_cable':
      drawCable(ctx);
      break;
    case 'part_cuprite_foil':
      drawCupriteFoil(ctx);
      break;
    case 'part_kin_rotor':
      drawRotor(ctx);
      break;
    case 'part_struct_frame':
      drawModularFrame(ctx);
      break;
    case 'part_biostrip':
      drawBiostripMesh(ctx);
      break;
    case 'curr_scrip':
      drawSyndicateScrip(ctx);
      break;
    case 'orb_hull_plate':
      drawOrbitalPayloadIcon(ctx, '#15d4b6', '#141c24', 1);
      break;
    case 'eq_drop_drill':
      drawDropDrill(ctx);
      break;
    case 'eq_kin_cutter':
      drawKineticCutter(ctx);
      break;
    case 'eq_patch_kit':
      drawPatchKit(ctx);
      break;
    case 'eq_scanner':
      drawTelemetryScanner(ctx);
      break;
    case 'ore_carbonite':
      drawOreRock(ctx, '#1f242c', '#525c6b', '#0b0d11');
      break;
    case 'fld_coolant':
      drawFluidAmpoule(ctx, '#38bdf8', '#142636');
      break;
    case 'ingot_trax_steel':
      drawIngot(ctx, '#5c6b7a', '#9eb0c2', '#2d3744');
      break;
    case 'part_trax_beam':
      drawSteelBeam(ctx, false);
      break;
    case 'part_armor_beam':
      drawSteelBeam(ctx, true);
      break;
    case 'part_press_cond':
      drawPressurizedConduit(ctx);
      break;
    case 'part_stator':
      drawStatorCoil(ctx);
      break;
    case 'part_servo_motor':
      drawMotor(ctx);
      break;
    case 'orb_exo_rig':
      drawOrbitalPayloadIcon(ctx, '#f97316', '#211812', 2);
      break;
    case 'orb_wire_loom':
      drawOrbitalPayloadIcon(ctx, '#15d4b6', '#0e2220', 2);
      break;
    case 'eq_arc_baton':
      drawArcBaton(ctx);
      break;
    case 'eq_spike_gun':
      drawSpikeLauncher(ctx);
      break;
    case 'ammo_kin_spike':
      drawKineticSpike(ctx);
      break;
    default:
      drawOreRock(ctx, def?.color ?? '#94a3b8', '#ffffff', '#1e293b');
      break;
  }

  // Subtle Marathon megacorp corner badge so faction ownership is legible at a glance
  if (tcDef) {
    const fac = FACTION_COLORS[tcDef.faction];
    ctx.fillStyle = fac.primary;
    ctx.fillRect(10, 10, 22, 6);
    ctx.fillStyle = '#14181f';
    ctx.fillRect(10, 16, 14, 2.5);
  }

  ctx.restore();

  const url = canvas.toDataURL('image/png');
  iconCache.set(item, url);
  return url;
}

function drawUnstableBiomass(ctx: CanvasRenderingContext2D): void {
  // Shredded NuCaloric fibrous organic mulch bundle with glowing acid-lime veins
  ctx.fillStyle = '#4e7a16';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(22, 32, 84, 64, 14);
  ctx.fill();
  ctx.stroke();

  // Layered fibrous strands
  ctx.strokeStyle = '#9be026';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const y = 44 + i * 13;
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.quadraticCurveTo(64, y + (i % 2 === 0 ? -6 : 6), 98, y);
    ctx.stroke();
  }

  // Containment tie band
  ctx.fillStyle = '#1b2214';
  ctx.fillRect(58, 30, 12, 68);
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(61, 44, 6, 40);
}

function drawCupriteFoil(ctx: CanvasRenderingContext2D): void {
  // Stacked glistening copper-orange metallic foil sheets
  const sheet = (ox: number, oy: number, fill: string, sheen: string) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#5c240c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox, oy + 26);
    ctx.lineTo(ox + 58, oy);
    ctx.lineTo(ox + 92, oy + 16);
    ctx.lineTo(ox + 34, oy + 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = sheen;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ox + 16, oy + 24);
    ctx.lineTo(ox + 60, oy + 6);
    ctx.stroke();
  };
  sheet(18, 60, '#b8501c', '#f7a568');
  sheet(18, 44, '#d96b2c', '#ffc594');
  sheet(18, 28, '#f08943', '#ffe3c7');
}

function drawBiostripMesh(ctx: CanvasRenderingContext2D): void {
  // Woven NuCaloric lime organic textile mesh
  ctx.fillStyle = '#253b16';
  ctx.strokeStyle = '#b8e617';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(22, 24, 84, 80, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#84cc16';
  ctx.lineWidth = 5;
  for (let i = 34; i <= 94; i += 15) {
    ctx.beginPath();
    ctx.moveTo(i, 28);
    ctx.lineTo(i, 100);
    ctx.stroke();
  }
  ctx.strokeStyle = '#bef264';
  ctx.lineWidth = 4;
  for (let j = 36; j <= 92; j += 18) {
    ctx.beginPath();
    ctx.moveTo(26, j);
    ctx.lineTo(102, j);
    ctx.stroke();
  }
}

function drawSyndicateScrip(ctx: CanvasRenderingContext2D): void {
  // High-contrast Marathon gold/carbon Syndicate Scrip credstick
  ctx.fillStyle = '#14181f';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(18, 32, 92, 64, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.fillRect(24, 38, 80, 14);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(24, 82, 34, 8);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 26px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SCR', 64, 68);
}

function drawDropDrill(ctx: CanvasRenderingContext2D): void {
  // Portable Traxus Drop-Drill auger
  ctx.fillStyle = '#f97316';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(40, 18, 48, 40, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(46, 58);
  ctx.lineTo(82, 58);
  ctx.lineTo(64, 110);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  for (const y of [68, 80, 92]) {
    ctx.beginPath();
    ctx.moveTo(52, y);
    ctx.lineTo(76, y + 4);
    ctx.stroke();
  }
}

function drawKineticCutter(ctx: CanvasRenderingContext2D): void {
  // Industrial Traxus crimson/chrome chainsaw cutter
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.42);
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-8, -11, 56, 22, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e62e4d';
  ctx.beginPath();
  ctx.roundRect(-44, -18, 40, 36, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.fillRect(-34, -10, 18, 8);
  ctx.restore();
}

function drawPatchKit(ctx: CanvasRenderingContext2D): void {
  // NuCaloric Bio-Patch Kit medical pack
  ctx.fillStyle = '#eceff2';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(22, 26, 84, 76, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#b8e617';
  ctx.fillRect(54, 40, 20, 48);
  ctx.fillRect(40, 54, 48, 20);
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(54, 40, 20, 48);
}

function drawTelemetryScanner(ctx: CanvasRenderingContext2D): void {
  // CyberAcme handheld radar scanner
  ctx.fillStyle = '#1e2631';
  ctx.strokeStyle = '#15d4b6';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(30, 18, 68, 92, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0d2b26';
  ctx.fillRect(40, 28, 48, 42);
  ctx.strokeStyle = '#15d4b6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(64, 49, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(64, 49);
  ctx.lineTo(76, 38);
  ctx.stroke();

  ctx.fillStyle = '#b8e617';
  ctx.fillRect(44, 82, 40, 10);
}

function drawSteelBeam(ctx: CanvasRenderingContext2D, armored: boolean): void {
  // Heavy Traxus structural I-Beam (with precast concrete armor jacket if armored)
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.48);
  if (armored) {
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-48, -24, 96, 48, 6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.fillRect(-46, -18, 92, 9);
  ctx.strokeRect(-46, -18, 92, 9);
  ctx.fillRect(-46, 9, 92, 9);
  ctx.strokeRect(-46, 9, 92, 9);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-42, -9, 84, 18);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(-10, -18, 20, 36);
  ctx.restore();
}

function drawPressurizedConduit(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.52);
  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-46, -18, 92, 36, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-38, -11, 70, 8);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(40, 0, 10, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawStatorCoil(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#15d4b6';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#f0944d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(64, 64, 27, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(64, 64, 15, 0, Math.PI * 2);
  ctx.fill();
}

function drawArcBaton(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.72);
  ctx.fillStyle = '#1f2430';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3;
  ctx.fillRect(-46, -8, 42, 16);
  ctx.strokeRect(-46, -8, 42, 16);

  ctx.fillStyle = '#d946ef';
  ctx.fillRect(-4, -10, 50, 20);
  ctx.strokeRect(-4, -10, 50, 20);

  ctx.strokeStyle = '#f0abfc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(16, -22);
  ctx.lineTo(28, -12);
  ctx.lineTo(44, -20);
  ctx.stroke();
  ctx.restore();
}

function drawSpikeLauncher(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#1f2430';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(18, 40, 88, 28, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e62e4d';
  ctx.fillRect(28, 44, 48, 12);
  ctx.fillStyle = '#334155';
  ctx.fillRect(34, 68, 18, 28);
  ctx.strokeRect(34, 68, 18, 28);
}

function drawKineticSpike(ctx: CanvasRenderingContext2D): void {
  const spike = (x: number, y: number) => {
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#14181f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 34);
    ctx.lineTo(x + 9, y - 10);
    ctx.lineTo(x + 9, y + 32);
    ctx.lineTo(x - 9, y + 32);
    ctx.lineTo(x - 9, y - 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e62e4d';
    ctx.fillRect(x - 9, y + 10, 18, 12);
  };
  spike(44, 66);
  spike(82, 62);
}

function drawOreRock(ctx: CanvasRenderingContext2D, mid: string, light: string, dark: string): void {
  // Base mineral cluster silhouette
  const drawFacet = (pts: Array<[number, number]>, fill: string) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };

  drawFacet([[24, 88], [34, 46], [62, 24], [98, 42], [104, 82], [74, 104], [38, 102]], mid);
  drawFacet([[34, 46], [62, 24], [76, 54], [48, 66]], light);
  drawFacet([[76, 54], [98, 42], [104, 82], [74, 104]], dark);
  drawFacet([[24, 88], [48, 66], [74, 104], [38, 102]], dark);
  // Specular metallic flecks
  drawFacet([[52, 42], [68, 34], [64, 52]], '#ffffff44');
  drawFacet([[80, 62], [92, 56], [88, 74]], '#ffffff33');
}

function drawStoneChunks(ctx: CanvasRenderingContext2D): void {
  // Natural pale limestone / granite chunks with matte mineral stratification
  const drawFacet = (pts: Array<[number, number]>, fill: string) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 22, 18, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };

  // Back secondary boulder chunk
  drawFacet([[20, 82], [26, 48], [52, 34], [72, 54], [60, 86]], '#8f8b80');
  drawFacet([[26, 48], [52, 34], [60, 52], [38, 60]], '#b8b3a6');

  // Front primary limestone block
  drawFacet([[40, 96], [48, 56], [78, 36], [108, 54], [106, 88], [76, 104]], '#a8a396');
  drawFacet([[48, 56], [78, 36], [92, 58], [62, 70]], '#d6d1c4');
  drawFacet([[92, 58], [108, 54], [106, 88], [76, 104]], '#6e6a60');
  drawFacet([[40, 96], [62, 70], [76, 104]], '#7e7a6f');

  // Subtle sedimentary grain lines
  ctx.strokeStyle = 'rgba(70, 68, 60, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(56, 60);
  ctx.lineTo(84, 48);
  ctx.moveTo(52, 82);
  ctx.lineTo(74, 74);
  ctx.stroke();
}

function drawConcreteSlab(ctx: CanvasRenderingContext2D): void {
  // Stacked Marathon industrial precast concrete slabs with Acid-Lime banding
  const poly = (pts: Array<[number, number]>, fill: string) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#1f242c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };

  // Lower slab
  poly([[20, 76], [64, 56], [108, 76], [64, 96]], '#adb3b8');
  poly([[20, 76], [64, 96], [64, 108], [20, 88]], '#8b9198');
  poly([[64, 96], [108, 76], [108, 88], [64, 108]], '#686e75');

  // Upper precast slab
  poly([[20, 48], [64, 28], [108, 48], [64, 68]], '#d8dde0');
  poly([[20, 48], [64, 68], [64, 80], [20, 60]], '#a4aab0');
  poly([[64, 68], [108, 48], [108, 60], [64, 80]], '#7c838a');

  // Marathon Acid-Lime structural strap across the top slab
  poly([[44, 37], [56, 32], [86, 46], [74, 51]], '#b8e617');
  poly([[74, 51], [86, 46], [86, 58], [74, 63]], '#8db30e');
}

function drawLeaves(ctx: CanvasRenderingContext2D): void {
  const drawLeaf = (cx: number, cy: number, rot: number, scale: number, fill: string, vein: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(0, 36);
    ctx.quadraticCurveTo(-28, 6, 0, -40);
    ctx.quadraticCurveTo(28, 6, 0, 36);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#1b3b12';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(0, -32);
    ctx.strokeStyle = vein;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(44, 72, -0.65, 0.85, '#3f8a22', '#8ee04e');
  drawLeaf(86, 72, 0.65, 0.85, '#4da329', '#9ef05b');
  drawLeaf(64, 56, 0.05, 1.0, '#67bf32', '#c4f576');
}

function drawWoodLogs(ctx: CanvasRenderingContext2D): void {
  const drawLog = (x: number, y: number, w: number, h: number) => {
    // Log bark cylinder body
    ctx.fillStyle = '#6f482a';
    ctx.strokeStyle = '#29170b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.stroke();

    // Bark highlight streak
    ctx.fillStyle = '#8f603c';
    ctx.fillRect(x + 12, y + 5, w - 34, 6);

    // Cut log end ring on right
    const ex = x + w - h / 2;
    const ey = y + h / 2;
    ctx.beginPath();
    ctx.arc(ex, ey, h / 2 - 2, 0, Math.PI * 2);
    ctx.fillStyle = '#d4a774';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ex, ey, h / 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#8c6139';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  drawLog(18, 68, 76, 30);
  drawLog(34, 48, 76, 30);
  drawLog(26, 26, 74, 28);
}

function drawBiomassBriquette(ctx: CanvasRenderingContext2D): void {
  // Compressed acid-lime organic block with Marathon strap
  ctx.fillStyle = '#6ba81e';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(22, 34, 84, 60, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#a3e635';
  ctx.fillRect(26, 38, 76, 18);

  // Dark carbon binder strap
  ctx.fillStyle = '#181c24';
  ctx.fillRect(54, 34, 20, 60);
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(60, 56, 8, 16);
}

function drawIngot(ctx: CanvasRenderingContext2D, mid: string, light: string, dark: string): void {
  // Isometric metallic bar
  const poly = (pts: Array<[number, number]>, fill: string) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  };

  // Top face
  poly([[32, 42], [74, 24], [108, 46], [66, 66]], light);
  // Left front face
  poly([[18, 76], [32, 42], [66, 66], [62, 102]], mid);
  // Right end face
  poly([[66, 66], [108, 46], [104, 82], [62, 102]], dark);
}

function drawPlate(ctx: CanvasRenderingContext2D, mid: string, light: string, dark: string, reinforced: boolean): void {
  ctx.fillStyle = mid;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(22, 22, 84, 84, 6);
  ctx.fill();
  ctx.stroke();

  // Metallic sheen diagonal
  ctx.fillStyle = light;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.moveTo(26, 26);
  ctx.lineTo(74, 26);
  ctx.lineTo(26, 74);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  if (reinforced) {
    // Heavy steel cross-bracing
    ctx.strokeStyle = '#182230';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(28, 28);
    ctx.lineTo(100, 100);
    ctx.moveTo(100, 28);
    ctx.lineTo(28, 100);
    ctx.stroke();
    ctx.strokeStyle = '#b8e617';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, 56, 56);
  }

  // Corner bolts
  ctx.fillStyle = dark;
  for (const [bx, by] of [[34, 34], [94, 34], [34, 94], [94, 94]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRod(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-0.68);
  ctx.fillStyle = '#78889c';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-48, -14, 96, 28, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-40, -9, 76, 7);

  ctx.beginPath();
  ctx.ellipse(42, 0, 8, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#475569';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawScrews(ctx: CanvasRenderingContext2D): void {
  const drawBolt = (cx: number, cy: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    // Threaded shaft
    ctx.fillStyle = '#6199d6';
    ctx.strokeStyle = '#172554';
    ctx.lineWidth = 2.5;
    ctx.fillRect(-8, -6, 16, 36);
    ctx.strokeRect(-8, -6, 16, 36);
    // Threads
    ctx.strokeStyle = '#1e3a8a';
    for (let y = 2; y <= 24; y += 7) {
      ctx.beginPath();
      ctx.moveTo(-8, y);
      ctx.lineTo(8, y + 3);
      ctx.stroke();
    }
    // Hex head
    ctx.fillStyle = '#93c5fd';
    ctx.beginPath();
    ctx.roundRect(-15, -22, 30, 17, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawBolt(44, 60, -0.35);
  drawBolt(82, 66, 0.25);
}

function drawWireCoil(ctx: CanvasRenderingContext2D, mid: string, light: string, dark: string): void {
  // Coiled copper torus loops
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(64, 64 + (i - 1.5) * 6, 38, 22, 0, 0, Math.PI * 2);
    ctx.strokeStyle = i % 2 === 0 ? mid : light;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawCable(ctx: CanvasRenderingContext2D): void {
  // Insulated dark cable coil with bright copper tips
  ctx.beginPath();
  ctx.arc(64, 64, 34, 0.3, Math.PI * 2 - 0.3);
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 18;
  ctx.stroke();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Exposed copper leads
  ctx.strokeStyle = '#f0944d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(92, 50);
  ctx.lineTo(110, 40);
  ctx.moveTo(92, 78);
  ctx.lineTo(110, 88);
  ctx.stroke();
}

function drawRotor(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(64, 64);
  ctx.fillStyle = '#d49a3a';
  ctx.strokeStyle = '#3b2407';
  ctx.lineWidth = 3;
  // Gear teeth
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.fillRect(-9, -46, 18, 18);
    ctx.strokeRect(-9, -46, 18, 18);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#1e293b';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCircuitBoard(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#1f9d5d';
  ctx.strokeStyle = '#0d3d24';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(18, 26, 92, 76, 5);
  ctx.fill();
  ctx.stroke();

  // Gold PCB traces
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 44);
  ctx.lineTo(50, 44);
  ctx.lineTo(60, 56);
  ctx.moveTo(98, 84);
  ctx.lineTo(78, 84);
  ctx.lineTo(68, 72);
  ctx.moveTo(28, 84);
  ctx.lineTo(44, 84);
  ctx.stroke();

  // Central black microchip
  ctx.fillStyle = '#14181f';
  ctx.fillRect(46, 46, 36, 36);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 46, 36, 36);
}

function drawModularFrame(ctx: CanvasRenderingContext2D): void {
  // Isometric 3D steel wireframe cube truss
  ctx.strokeStyle = '#4c88c4';
  ctx.lineWidth = 8;
  ctx.strokeRect(26, 36, 56, 56);
  ctx.strokeStyle = '#7db4eb';
  ctx.strokeRect(46, 20, 56, 56);

  ctx.beginPath();
  ctx.moveTo(26, 36); ctx.lineTo(46, 20);
  ctx.moveTo(82, 36); ctx.lineTo(102, 20);
  ctx.moveTo(26, 92); ctx.lineTo(46, 76);
  ctx.moveTo(82, 92); ctx.lineTo(102, 76);
  ctx.stroke();
}

function drawMotor(ctx: CanvasRenderingContext2D): void {
  // Crimson cylindrical motor housing with cooling fins & steel shaft
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(90, 56, 24, 16);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.strokeRect(90, 56, 24, 16);

  ctx.fillStyle = '#e05a47';
  ctx.beginPath();
  ctx.roundRect(22, 32, 72, 64, 10);
  ctx.fill();
  ctx.stroke();

  // Cooling fins
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 4;
  for (let y = 44; y <= 84; y += 10) {
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.lineTo(84, y);
    ctx.stroke();
  }
}

function drawComputer(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#1f2430';
  ctx.strokeStyle = '#9c6ade';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(20, 22, 88, 72, 6);
  ctx.fill();
  ctx.stroke();

  // Glowing bio-teal screen
  ctx.fillStyle = '#15d4b6';
  ctx.fillRect(30, 32, 68, 42);
  ctx.fillStyle = '#14181f';
  ctx.fillRect(38, 42, 34, 6);
  ctx.fillRect(38, 54, 48, 6);

  // Base stand
  ctx.fillStyle = '#64748b';
  ctx.fillRect(36, 96, 56, 12);
}

function drawQuantumCore(ctx: CanvasRenderingContext2D): void {
  // Orbital rings
  ctx.save();
  ctx.translate(64, 64);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 18, 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 18, -0.55, 0, Math.PI * 2);
  ctx.stroke();

  // Central glowing crystal
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(24, 0);
  ctx.lineTo(0, 32);
  ctx.lineTo(-24, 0);
  ctx.closePath();
  ctx.fillStyle = '#67e8f9';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawAdaptiveUnit(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#181c24';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(22, 22, 84, 84, 8);
  ctx.fill();
  ctx.stroke();

  // 2x2 glowing yellow/lime core matrix
  const cols = ['#facc15', '#b8e617', '#15d4b6', '#facc15'];
  let idx = 0;
  for (const x of [36, 68]) {
    for (const y of [36, 68]) {
      ctx.fillStyle = cols[idx++];
      ctx.fillRect(x, y, 22, 22);
    }
  }
}

/**
 * Generates a crisp Marathon faction-coded 128x128 icon for any Project Tau Ceti ItemDefinition
 * (SOLID, LIQUID, or GAS across all 155 items and 7 megacorporations).
 */
export function getTauCetiItemIcon(item: ItemDefinition): string {
  const key = `tc_${item.id}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const fac = FACTION_COLORS[item.faction];
  const primary = item.color ?? fac.primary;

  // Subtle dark radial vignette
  const bg = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  bg.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (item.form === 'LIQUID') {
    drawFluidAmpoule(ctx, primary, fac.secondary);
  } else if (item.form === 'GAS') {
    drawGasCylinder(ctx, primary, fac.secondary);
  } else {
    switch (item.category) {
      case 'ore':
        drawOreRock(ctx, primary, '#eceff2', fac.secondary);
        break;
      case 'ingot':
        drawIngot(ctx, primary, '#eceff2', fac.secondary);
        break;
      case 'electronics':
        drawCircuitBoard(ctx);
        break;
      case 'quantum':
        drawQuantumCore(ctx);
        break;
      case 'orbital':
        drawOrbitalPayloadIcon(ctx, primary, fac.secondary, item.isOrbitalPhasePart ?? 1);
        break;
      case 'packaged':
        drawFluidAmpoule(ctx, primary, '#14181f');
        break;
      case 'nuclear':
        drawNuclearRodIcon(ctx, primary);
        break;
      default:
        drawPlate(ctx, primary, '#eceff2', fac.secondary, item.layer >= 3);
        break;
    }
  }

  // Subtle Marathon faction corner stripe in top-left for instant belt/inventory legibility
  ctx.fillStyle = fac.primary;
  ctx.fillRect(10, 10, 26, 7);
  ctx.fillStyle = '#14181f';
  ctx.fillRect(10, 17, 16, 3);

  ctx.restore();

  const url = canvas.toDataURL('image/png');
  iconCache.set(key, url);
  return url;
}

function drawFluidAmpoule(ctx: CanvasRenderingContext2D, liquidColor: string, trim: string): void {
  // Pressurized Tau Ceti glass/carbon fluid capsule
  ctx.fillStyle = '#14181f';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(34, 20, 60, 88, 18);
  ctx.fill();
  ctx.stroke();

  // Glowing fluid level inside capsule
  ctx.fillStyle = liquidColor;
  ctx.beginPath();
  ctx.roundRect(40, 48, 48, 54, 12);
  ctx.fill();

  // Top fluid meniscus highlight
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(44, 52, 40, 6);

  // Industrial top/bottom collar bands
  ctx.fillStyle = trim;
  ctx.fillRect(32, 22, 64, 12);
  ctx.fillRect(32, 94, 64, 12);
}

function drawGasCylinder(ctx: CanvasRenderingContext2D, gasColor: string, trim: string): void {
  // Pressurized cryo-gas tank with valve head
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#14181f';
  ctx.lineWidth = 3;
  ctx.fillRect(54, 14, 20, 14);
  ctx.strokeRect(54, 14, 20, 14);

  ctx.fillStyle = '#1f2430';
  ctx.beginPath();
  ctx.roundRect(32, 26, 64, 84, 14);
  ctx.fill();
  ctx.stroke();

  // High-contrast pressurized gas band
  ctx.fillStyle = gasColor;
  ctx.fillRect(34, 48, 60, 28);
  ctx.fillStyle = trim;
  ctx.fillRect(34, 82, 60, 10);
}

function drawOrbitalPayloadIcon(
  ctx: CanvasRenderingContext2D,
  accent: string,
  dark: string,
  phase: number
): void {
  ctx.fillStyle = dark;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(18, 22, 92, 84, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.fillRect(24, 28, 80, 14);

  ctx.fillStyle = '#eceff2';
  ctx.font = 'bold 34px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`P${phase}`, 64, 74);
}

function drawNuclearRodIcon(ctx: CanvasRenderingContext2D, glow: string): void {
  ctx.fillStyle = '#14181f';
  ctx.strokeStyle = glow;
  ctx.lineWidth = 3.5;
  for (const x of [32, 56, 80]) {
    ctx.beginPath();
    ctx.roundRect(x, 22, 16, 84, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = glow;
    ctx.fillRect(x + 4, 34, 8, 60);
    ctx.fillStyle = '#14181f';
  }
}
