import * as THREE from 'three';

/**
 * Shared Marathon-inspired "Graphic Realism" palette & procedural decal/texture factory.
 * All current and future 3D assets should pull colors and graphic textures from this module
 * to keep visual cohesion across the world, buildings, props, and runner viewmodel.
 */
export const MARATHON_PALETTE = {
  carbon: '#262e39',
  slateDark: '#343e4c',
  concrete: '#6e7780',
  concreteLight: '#9aa4ae',
  chalkWhite: '#eceff2',
  acidLime: '#b8e617',
  crimson: '#e62e4d',
  magenta: '#eb3678',
  bioTeal: '#15d4b6',
  cobalt: '#2e6bff',
  skyHorizon: '#6c807a',
  skyZenith: '#3e535c',
  fogColor: '#667b75',
  waterTint: '#2b4a42',
  mossDark: '#2e4028',
  mossMid: '#485e36',
  mossBright: '#6b823c',
  earthLoam: '#3c362a',
} as const;

const textureCache = new Map<string, THREE.CanvasTexture>();

export interface StencilPanelOptions {
  bg: string;
  fg: string;
  accent?: string;
  code: string;
  subcode?: string;
  stripes?: boolean;
  dotGrid?: boolean;
}

/**
 * Generates crisp Swiss-brutalist industrial graphic panels (oversized stencil codes,
 * diagonal hazard stripes, registration crosshairs, and dot-matrix tech glyphs).
 */
export function createMarathonPanelTexture(opts: StencilPanelOptions): THREE.CanvasTexture {
  const key = JSON.stringify(opts);
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base flat graphic coat
  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle surface micro-wear / brushed panel seams
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let i = 0; i < 180; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.fillRect(x, y, 8, 2);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Optional diagonal hazard stripes along top band
  if (opts.stripes) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(24, 24, size - 48, 52);
    ctx.clip();
    ctx.fillStyle = opts.accent ?? MARATHON_PALETTE.carbon;
    for (let x = -size; x < size * 2; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x + 20, 24);
      ctx.lineTo(x - 18, 76);
      ctx.lineTo(x - 38, 76);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Registration "+" crosshairs in corners
  ctx.fillStyle = opts.fg;
  const drawPlus = (cx: number, cy: number, r = 10) => {
    ctx.fillRect(cx - r, cy - 2, r * 2, 4);
    ctx.fillRect(cx - 2, cy - r, 4, r * 2);
  };
  drawPlus(42, size - 42, 11);
  drawPlus(size - 42, size - 42, 11);

  // Oversized bold Swiss stencil code
  ctx.fillStyle = opts.fg;
  ctx.font = '900 132px "Segoe UI", "Arial Black", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.code, 34, size * 0.48);

  // Secondary technical monospace label
  if (opts.subcode) {
    ctx.font = '700 32px Consolas, "Courier New", monospace';
    ctx.fillStyle = opts.accent ?? opts.fg;
    ctx.fillText(opts.subcode, 38, size * 0.72);
  }

  // Optional Marathon geometric node/dot matrix icon
  if (opts.dotGrid) {
    const gx = size - 122;
    const gy = size - 160;
    ctx.fillStyle = opts.accent ?? opts.fg;
    ctx.strokeStyle = opts.accent ?? opts.fg;
    ctx.lineWidth = 4;
    const pattern = [
      [1, 0, 1],
      [1, 1, 0],
      [0, 1, 1],
    ];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (pattern[r][c]) {
          ctx.beginPath();
          ctx.arc(gx + c * 28, gy + r * 28, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx, gy + 28);
    ctx.lineTo(gx + 28, gy + 28);
    ctx.lineTo(gx + 28, gy + 56);
    ctx.lineTo(gx + 56, gy + 56);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Rich organic Tau Ceti IV mossy grass & damp marsh soil terrain texture (zero artificial grid lines).
 */
export function createNaturalTerrainTexture(): THREE.CanvasTexture {
  const key = 'marathon_natural_terrain';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich muted olive-moss base
  ctx.fillStyle = '#475938';
  ctx.fillRect(0, 0, size, size);

  // Seamless organic moss, loam earth, and damp grass patches (wrapped across tile edges)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const patchColors = ['#3b4c2d', '#54693b', '#3f3b2c', '#5f7340', '#2f3f26', '#4c5234'];
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 54;
    const color = patchColors[Math.floor(rand() * patchColors.length)];
    ctx.globalAlpha = 0.22 + rand() * 0.24;
    ctx.fillStyle = color;
    // Draw wrapped copies so tiling is seamless
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine organic turf blades & earthy soil speckles
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = i % 3 === 0 ? '#748a46' : i % 3 === 1 ? '#293320' : '#4a4332';
    ctx.fillRect(x, y, 2 + rand() * 3, 4 + rand() * 6);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Seamless stratified craggy rock texture for steep cliff walls, cliff facade buttresses,
 * and sculpted monoliths. Uses balanced neutral-cool stone luminance so biome vertex colors
 * tint cleanly into charcoal basalt, weathered limestone, mossy granite, or canyon sandstone.
 */
export function createCliffRockTexture(): THREE.CanvasTexture {
  const key = 'marathon_cliff_rock_albedo';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  let seed = 8841;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Base neutral stone slab
  ctx.fillStyle = '#777e85';
  ctx.fillRect(0, 0, size, size);

  // 1. Horizontal geological strata bands with subtle wavy bedding planes (seamless in X & Y)
  const bandCount = 10;
  const bandTones = ['#6b727a', '#878e95', '#5a6068', '#969da4', '#636970', '#7e868d'];
  const bandYs: number[] = [];
  for (let i = 0; i < bandCount; i++) {
    bandYs.push((i / bandCount) * size);
  }

  for (let b = 0; b < bandCount; b++) {
    const y0 = bandYs[b];
    const y1 = b + 1 < bandCount ? bandYs[b + 1] : size;
    const tone = bandTones[b % bandTones.length];
    const amp = 4 + rand() * 7;
    const freq = (1 + Math.floor(rand() * 2)) * ((Math.PI * 2) / size);
    const phase = rand() * Math.PI * 2;

    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 0; x <= size; x += 8) {
      const wave = Math.sin(x * freq + phase) * amp;
      ctx.lineTo(x, y0 + wave);
    }
    for (let x = size; x >= 0; x -= 8) {
      const wave = Math.sin(x * freq + phase + 0.9) * (amp * 0.75);
      ctx.lineTo(x, y1 + wave + 2);
    }
    ctx.closePath();
    ctx.fill();

    // Sunlit beveled rock lip just above each horizontal bedding seam + deep shadow crevice below
    for (const oy of [-size, 0, size]) {
      ctx.strokeStyle = 'rgba(210, 218, 224, 0.36)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const y = y0 + oy + Math.sin(x * freq + phase) * amp - 2.0;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(22, 26, 31, 0.72)';
      ctx.lineWidth = 3.0 + rand() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const y = y0 + oy + Math.sin(x * freq + phase) * amp + 1.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // 2. Angular fractured rock facet polygons (craggy basalt/limestone block shading)
  for (let i = 0; i < 165; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rw = 22 + rand() * 58;
    const rh = 12 + rand() * 30;
    const sides = 5 + Math.floor(rand() * 3);
    const bright = rand() > 0.45;
    const shade = bright ? 168 + Math.floor(rand() * 44) : 44 + Math.floor(rand() * 40);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (rand() - 0.5) * 0.4;
      const rr = 0.7 + rand() * 0.42;
      pts.push([Math.cos(a) * rw * rr, Math.sin(a) * rh * rr]);
    }
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
    ctx.globalAlpha = 0.16 + rand() * 0.18;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (cx + ox + rw < 0 || cx + ox - rw > size || cy + oy + rh < 0 || cy + oy - rh > size) continue;
        ctx.beginPath();
        for (let s = 0; s < pts.length; s++) {
          const px = cx + ox + pts[s][0];
          const py = cy + oy + pts[s][1];
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 3. Steep angular vertical/diagonal rock cleavage fissures breaking horizontal strata into stone blocks
  ctx.globalAlpha = 1;
  for (let c = 0; c < 46; c++) {
    const startX = rand() * size;
    const startY = rand() * size;
    const segs = 3 + Math.floor(rand() * 4);
    const segH = 18 + rand() * 28;
    const pts: Array<[number, number]> = [[startX, startY]];
    let px = startX;
    let py = startY;
    for (let s = 0; s < segs; s++) {
      px += (rand() - 0.5) * 26;
      py += segH;
      pts.push([px, py]);
    }
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.strokeStyle = 'rgba(20, 24, 29, 0.58)';
        ctx.lineWidth = 1.6 + rand() * 1.8;
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const x = pts[k][0] + ox;
          const y = pts[k][1] + oy;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Catch-light rock rim beside crack
        ctx.strokeStyle = 'rgba(205, 212, 218, 0.24)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const x = pts[k][0] + ox + 2.2;
          const y = pts[k][1] + oy - 0.8;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  // 4. Fine tactile mineral grit & weathered rock speckles
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1.5 + rand() * 3.5;
    const h = 1.2 + rand() * 2.4;
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = i % 3 === 0 ? '#aeb6be' : i % 3 === 1 ? '#2c3138' : '#585f66';
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Matching seamless grayscale bump/height texture for cliff rock strata & angular fissures.
 */
export function createCliffRockBumpTexture(): THREE.CanvasTexture {
  const key = 'marathon_cliff_rock_bump';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  let seed = 8841;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);

  const bandCount = 10;
  const bandHeightTones = ['#787878', '#a6a6a6', '#666666', '#b8b8b8', '#747474', '#989898'];
  for (let b = 0; b < bandCount; b++) {
    const y0 = (b / bandCount) * size;
    const y1 = ((b + 1) / bandCount) * size;
    const amp = 4 + rand() * 7;
    const freq = (1 + Math.floor(rand() * 2)) * ((Math.PI * 2) / size);
    const phase = rand() * Math.PI * 2;

    ctx.fillStyle = bandHeightTones[b % bandHeightTones.length];
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 0; x <= size; x += 8) {
      ctx.lineTo(x, y0 + Math.sin(x * freq + phase) * amp);
    }
    for (let x = size; x >= 0; x -= 8) {
      ctx.lineTo(x, y1 + Math.sin(x * freq + phase + 0.9) * (amp * 0.75) + 2);
    }
    ctx.closePath();
    ctx.fill();

    for (const oy of [-size, 0, size]) {
      ctx.strokeStyle = 'rgba(245, 245, 245, 0.55)';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const y = y0 + oy + Math.sin(x * freq + phase) * amp - 2.2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(12, 12, 12, 0.88)';
      ctx.lineWidth = 3.5 + rand() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const y = y0 + oy + Math.sin(x * freq + phase) * amp + 1.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  for (let i = 0; i < 165; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rw = 22 + rand() * 58;
    const rh = 12 + rand() * 30;
    const sides = 5 + Math.floor(rand() * 3);
    const bright = rand() > 0.45;
    const v = bright ? 175 + Math.floor(rand() * 65) : 35 + Math.floor(rand() * 55);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (rand() - 0.5) * 0.4;
      const rr = 0.7 + rand() * 0.42;
      pts.push([Math.cos(a) * rw * rr, Math.sin(a) * rh * rr]);
    }
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.globalAlpha = 0.24 + rand() * 0.22;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (cx + ox + rw < 0 || cx + ox - rw > size || cy + oy + rh < 0 || cy + oy - rh > size) continue;
        ctx.beginPath();
        for (let s = 0; s < pts.length; s++) {
          const px = cx + ox + pts[s][0];
          const py = cy + oy + pts[s][1];
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  ctx.globalAlpha = 1;
  for (let c = 0; c < 46; c++) {
    const startX = rand() * size;
    const startY = rand() * size;
    const segs = 3 + Math.floor(rand() * 4);
    const segH = 18 + rand() * 28;
    const pts: Array<[number, number]> = [[startX, startY]];
    let px = startX;
    let py = startY;
    for (let s = 0; s < segs; s++) {
      px += (rand() - 0.5) * 26;
      py += segH;
      pts.push([px, py]);
    }
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.strokeStyle = 'rgba(10, 10, 10, 0.8)';
        ctx.lineWidth = 2.0 + rand() * 2.0;
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const x = pts[k][0] + ox;
          const y = pts[k][1] + oy;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}


/**
 * Radial-faded holographic placement snap grid shown ONLY under the build cursor when placing units.
 */
export function createBuildHoloGridTexture(): THREE.CanvasTexture {
  const key = 'marathon_build_holo_grid';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const cells = 5;
  const cellPx = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Grid lines
  ctx.strokeStyle = 'rgba(21, 212, 182, 0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    const p = i * cellPx;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Highlight center target cell in acid lime
  ctx.strokeStyle = MARATHON_PALETTE.acidLime;
  ctx.lineWidth = 5;
  ctx.strokeRect(2 * cellPx + 3, 2 * cellPx + 3, cellPx - 6, cellPx - 6);

  // Soft circular radial fade so edges blend seamlessly into natural terrain
  ctx.globalCompositeOperation = 'destination-in';
  const rad = ctx.createRadialGradient(size / 2, size / 2, cellPx * 0.6, size / 2, size / 2, size * 0.49);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(0.65, 'rgba(255,255,255,0.6)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Concrete industrial deck grid tile texture with painted lane markings,
 * panel joints, and subtle Marathon technical crosshairs.
 */
export function createMarathonDeckTexture(): THREE.CanvasTexture {
  const key = 'marathon_deck_tile';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Cool industrial weathered concrete base
  ctx.fillStyle = '#5c6670';
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete grain variation
  for (let i = 0; i < 240; i++) {
    const x = (i * 59) % size;
    const y = (i * 97) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(10,14,18,0.05)';
    ctx.fillRect(x, y, 10, 6);
  }

  // Dark expansion seam border
  ctx.strokeStyle = 'rgba(18, 22, 28, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  // Crisp subtle inner painted white deck guideline
  ctx.strokeStyle = 'rgba(236, 239, 242, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  // Corner registration ticks (acid lime micro-accent)
  ctx.fillStyle = 'rgba(184, 230, 23, 0.45)';
  ctx.fillRect(10, 10, 14, 3);
  ctx.fillRect(10, 10, 3, 14);

  // Subtle center "+" alignment mark
  ctx.fillStyle = 'rgba(236, 239, 242, 0.22)';
  ctx.fillRect(size / 2 - 8, size / 2 - 1, 16, 2);
  ctx.fillRect(size / 2 - 1, size / 2 - 8, 2, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}


/**
 * AR-01 Foundation Deck top surface texture (Marathon 2025 Graphic Realism):
 * Clean matte slate poly-concrete core (#525b66), flush recessed perimeter gutter,
 * 4 subtle chalk-white ceramic corner alignment pads with "+" registration crosshairs,
 * and a crisp low-profile brushed-steel center expansion seam.
 */
export function createFoundationTopTexture(): THREE.CanvasTexture {
  const key = 'ar01_foundation_top';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte slate poly-concrete base (#525b66)
  ctx.fillStyle = '#525b66';
  ctx.fillRect(0, 0, size, size);

  // Subtle deterministic architectural concrete micro-grain (factory-new, zero grime)
  for (let i = 0; i < 360; i++) {
    const x = (i * 73 + 17) % size;
    const y = (i * 131 + 29) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(10,14,20,0.038)';
    ctx.fillRect(x, y, 12 + (i % 9), 5 + (i % 5));
  }

  // Outer recessed dark expansion gutter
  ctx.strokeStyle = '#1d222b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  // Crisp subtle inner hairline frame
  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Low-profile brushed-steel center expansion channel (horizontal + subtle vertical hairline)
  ctx.fillStyle = '#313944';
  ctx.fillRect(16, size / 2 - 5, size - 32, 10);
  ctx.fillStyle = 'rgba(205, 215, 226, 0.42)';
  ctx.fillRect(16, size / 2 - 2, size - 32, 4);

  ctx.fillStyle = 'rgba(20, 24, 31, 0.36)';
  ctx.fillRect(size / 2 - 2, 16, 4, size - 32);

  // 4 recessed chalk-white ceramic corner alignment tiles with dark "+" registration crosshairs
  const padSize = 54;
  const padInset = 24;
  const padCoords: Array<[number, number]> = [
    [padInset, padInset],
    [size - padInset - padSize, padInset],
    [padInset, size - padInset - padSize],
    [size - padInset - padSize, size - padInset - padSize],
  ];
  for (const [px, py] of padCoords) {
    ctx.fillStyle = '#252c36';
    ctx.fillRect(px - 2, py - 2, padSize + 4, padSize + 4);
    ctx.fillStyle = '#dfe5ec';
    ctx.fillRect(px, py, padSize, padSize);
    // Crisp dark "+" crosshair dead-center on each ceramic corner tile
    const cx = px + padSize / 2;
    const cy = py + padSize / 2;
    ctx.fillStyle = '#262d37';
    ctx.fillRect(cx - 9, cy - 1.5, 18, 3);
    ctx.fillRect(cx - 1.5, cy - 9, 3, 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-01 Foundation Deck Swiss-International side fascia texture (Marathon 2025 Graphic Realism):
 * Matte-carbon upper micro-header ("+ TRAXUS // DECK") over a recessed chalk-white ceramic strip
 * bearing bold black stencil "AR-01" on the left and sharp 45° diagonal black hazard slashes on the right.
 */
export function createFoundationSideFasciaTexture(): THREE.CanvasTexture {
  const key = 'ar01_foundation_side';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte-carbon upper micro-header bar
  ctx.fillStyle = '#181d25';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal divider highlight
  ctx.fillStyle = '#2d3644';
  ctx.fillRect(0, 0, w, 4);

  // Crisp upper-right micro corporate stencil "+ TRAXUS // DECK"
  ctx.fillStyle = '#cfd8e3';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('+ TRAXUS // DECK', w - 18, 32);

  // Tiny registration "+" top-left
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(16, 19, 12, 3);
  ctx.fillRect(20.5, 14.5, 3, 12);

  // Bold recessed Chalk-White ceramic Swiss graphic band
  const bandY = 44;
  const bandH = h - bandY - 8;
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(8, bandY, w - 16, bandH);

  // Subtle inner panel bevel border
  ctx.strokeStyle = 'rgba(20, 24, 31, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, bandY + 2, w - 20, bandH - 4);

  // Bold condensed black stencil "AR-01" on the left
  ctx.fillStyle = '#14181f';
  ctx.textAlign = 'left';
  ctx.font = '900 84px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-01', 26, bandY + bandH - 18);

  // Sharp 45° diagonal black hazard slash block on the right
  ctx.save();
  ctx.beginPath();
  ctx.rect(318, bandY + 12, w - 338, bandH - 24);
  ctx.clip();
  ctx.fillStyle = '#14181f';
  for (let sx = 280; sx < w + 60; sx += 30) {
    ctx.beginPath();
    ctx.moveTo(sx, bandY + bandH);
    ctx.lineTo(sx + 15, bandY + bandH);
    ctx.lineTo(sx + 55, bandY);
    ctx.lineTo(sx + 40, bandY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-02 Ramp Block sloped walkable surface texture (Marathon 2025 Graphic Realism):
 * Central matte slate poly-concrete deck (#525b66) with horizontal dark steel traction expansion ribs
 * and subtle uphill alignment chevrons, flanked on both edges by bright perforated brushed-aluminum
 * anti-slip traction grates matching the AR-02 concept render.
 */
export function createRampDeckTexture(): THREE.CanvasTexture {
  const key = 'ar02_ramp_deck';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte slate poly-concrete center deck (#525b66)
  ctx.fillStyle = '#525b66';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural concrete micro-grain
  for (let i = 0; i < 300; i++) {
    const x = (i * 89 + 13) % size;
    const y = (i * 137 + 31) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(10,14,20,0.036)';
    ctx.fillRect(x, y, 14, 5);
  }

  // Horizontal dark steel expansion traction grooves dividing the ramp into 4 crisp ribbed treads
  for (const ry of [128, 256, 384]) {
    ctx.fillStyle = '#242b35';
    ctx.fillRect(0, ry - 5, size, 10);
    ctx.fillStyle = 'rgba(210, 220, 232, 0.28)';
    ctx.fillRect(0, ry - 6, size, 2);
  }

  // Subtle center vertical hairline + crisp uphill chevron markers pointing toward top (-Z)
  ctx.fillStyle = 'rgba(20, 24, 31, 0.32)';
  ctx.fillRect(size / 2 - 2, 0, 4, size);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.24)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'square';
  for (const cy of [74, 202, 330, 458]) {
    ctx.beginPath();
    ctx.moveTo(size / 2 - 22, cy + 10);
    ctx.lineTo(size / 2, cy - 8);
    ctx.lineTo(size / 2 + 22, cy + 10);
    ctx.stroke();
  }

  // Flanking bright brushed-aluminum perforated anti-slip traction grates along BOTH left & right ramp edges
  const grateW = 78;
  for (const gx of [12, size - 12 - grateW]) {
    // Dark recessed steel gutter border
    ctx.fillStyle = '#1b212a';
    ctx.fillRect(gx - 6, 0, grateW + 12, size);

    // Brushed bright aluminum grate plate
    ctx.fillStyle = '#b4c0cc';
    ctx.fillRect(gx, 0, grateW, size);

    // Subtle metallic sheen bands
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(gx + 4, 0, 10, size);

    // Crisp dark perforated anti-slip traction slots
    ctx.fillStyle = '#252d38';
    for (let row = 0; row < 32; row++) {
      const py = 6 + row * 16;
      const offset = row % 2 === 0 ? 0 : 12;
      for (let col = 0; col < 3; col++) {
        const px = gx + 8 + col * 24 + (col === 2 && offset > 0 ? -12 : offset * 0.5);
        if (px + 12 <= gx + grateW - 6) {
          ctx.fillRect(px, py, 12, 6);
        }
      }
    }
  }

  // Top & bottom brushed-steel interlocking edge transition plates
  ctx.fillStyle = '#2a323e';
  ctx.fillRect(0, 0, size, 12);
  ctx.fillRect(0, size - 12, size, 12);
  ctx.fillStyle = 'rgba(215, 224, 234, 0.35)';
  ctx.fillRect(0, 12, size, 3);
  ctx.fillRect(0, size - 15, size, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-02 Ramp Block angled Swiss-International side fascia texture (Marathon 2025 Graphic Realism):
 * Crisp chalk-white ceramic banner strip ("AR-02" + 45° diagonal black hazard slashes) over a
 * matte-carbon lower micro-caption bar ("+ TRAXUS // RAMP").
 */
export function createRampSideFasciaTexture(): THREE.CanvasTexture {
  const key = 'ar02_ramp_side';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 144;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte-carbon base
  ctx.fillStyle = '#181d25';
  ctx.fillRect(0, 0, w, h);

  // Chalk-white Swiss graphic upper strip
  const bandY = 8;
  const bandH = 92;
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(8, bandY, w - 16, bandH);

  // Bold black condensed "AR-02"
  ctx.fillStyle = '#14181f';
  ctx.textAlign = 'left';
  ctx.font = '900 74px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-02', 22, bandY + bandH - 16);

  // Sharp 45° diagonal black hazard slashes on right
  ctx.save();
  ctx.beginPath();
  ctx.rect(288, bandY + 10, w - 308, bandH - 20);
  ctx.clip();
  ctx.fillStyle = '#14181f';
  for (let sx = 250; sx < w + 60; sx += 28) {
    ctx.beginPath();
    ctx.moveTo(sx, bandY + bandH);
    ctx.lineTo(sx + 14, bandY + bandH);
    ctx.lineTo(sx + 50, bandY);
    ctx.lineTo(sx + 36, bandY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Lower matte-carbon micro-caption "+ TRAXUS // RAMP" + tiny acid-lime registration mark
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(16, 118, 12, 3);
  ctx.fillRect(20.5, 113.5, 3, 12);

  ctx.fillStyle = '#cfd8e3';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // RAMP', 38, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-03 Glass Foundation optical glazing overlay texture (Marathon 2025 Graphic Realism):
 * Translucent cyan-tinted armored glass with subtle frosted-white etched corner measurement brackets,
 * ruler ticks along the 2x2 quadrant edges, and faint "+" center alignment marks.
 */
export function createGlassDeckEtchTexture(): THREE.CanvasTexture {
  const key = 'ar03_glass_deck_etch';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft translucent cyan-tinted armored glass fill
  ctx.fillStyle = 'rgba(145, 212, 242, 0.34)';
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal specular reflection sheen across the panes
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, 'rgba(230, 248, 255, 0.22)');
  grad.addColorStop(0.42, 'rgba(154, 208, 236, 0.04)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(130, 198, 232, 0.06)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Etched frosted-white optical ticks & corner brackets inside each of the 4 quadrants (2x2 grid)
  const qSize = size / 2;
  ctx.strokeStyle = 'rgba(236, 246, 252, 0.72)';
  ctx.fillStyle = 'rgba(236, 246, 252, 0.68)';
  ctx.lineWidth = 2.5;
  for (let qx = 0; qx < 2; qx++) {
    for (let qy = 0; qy < 2; qy++) {
      const x0 = qx * qSize + 18;
      const y0 = qy * qSize + 18;
      const x1 = (qx + 1) * qSize - 18;
      const y1 = (qy + 1) * qSize - 18;
      const b = 16;

      // 4 crisp etched L-brackets per glass pane
      ctx.beginPath();
      ctx.moveTo(x0, y0 + b); ctx.lineTo(x0, y0); ctx.lineTo(x0 + b, y0);
      ctx.moveTo(x1 - b, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + b);
      ctx.moveTo(x0, y1 - b); ctx.lineTo(x0, y1); ctx.lineTo(x0 + b, y1);
      ctx.moveTo(x1 - b, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - b);
      ctx.stroke();

      // Subtle optical measurement ticks along pane perimeter
      for (let ti = 1; ti <= 3; ti++) {
        const tx = x0 + ((x1 - x0) * ti) / 4;
        ctx.fillRect(tx - 1, y0, 2, 6);
        ctx.fillRect(tx - 1, y1 - 6, 2, 6);
      }

      // Faint "+" registration crosshair at pane center
      const cx = (x0 + x1) * 0.5;
      const cy = (y0 + y1) * 0.5;
      ctx.fillRect(cx - 7, cy - 1, 14, 2);
      ctx.fillRect(cx - 1, cy - 7, 2, 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-03 Glass Foundation CYBERACME Swiss-International perimeter fascia texture:
 * Stark matte-carbon beam bearing crisp white "AR-03 // OPTIC DECK", "+ CYBERACME" micro-header,
 * dot-matrix cluster, bio-teal accent bar, and hot-magenta gasket tick.
 */
export function createGlassFoundationFasciaTexture(): THREE.CanvasTexture {
  const key = 'ar03_glass_side';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte-carbon beam face
  ctx.fillStyle = '#14181f';
  ctx.fillRect(0, 0, w, h);

  // Subtle top bevel sheen
  ctx.fillStyle = '#293240';
  ctx.fillRect(0, 0, w, 5);

  // Upper micro-header "+ CYBERACME" + dot-matrix cluster
  ctx.fillStyle = '#15d4b6';
  ctx.fillRect(18, 18, 12, 3);
  ctx.fillRect(22.5, 13.5, 3, 12);

  ctx.fillStyle = '#9aa8b8';
  ctx.textAlign = 'left';
  ctx.font = '800 20px Consolas, "Courier New", monospace';
  ctx.fillText('CYBERACME', 38, 28);

  // Tiny dot-matrix telemetry cluster top-right
  ctx.fillStyle = '#64748b';
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r * 5 + c * 7) % 3 !== 0) {
        ctx.fillRect(w - 110 + c * 11, 13 + r * 9, 6, 4);
      }
    }
  }

  // Bold stark chalk-white stencil "AR-03 // OPTIC DECK"
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 46px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-03', 18, 86);

  ctx.fillStyle = '#15d4b6';
  ctx.font = '900 34px Consolas, "Courier New", monospace';
  ctx.fillText('//', 162, 83);

  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '800 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('OPTIC DECK', 214, 83);

  // Bottom Bio-Teal stripe + surgical Hot-Magenta accent notch
  ctx.fillStyle = MARATHON_PALETTE.bioTeal;
  ctx.fillRect(18, h - 18, w - 76, 8);
  ctx.fillStyle = MARATHON_PALETTE.magenta;
  ctx.fillRect(w - 50, h - 18, 32, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-04 Factory Wall upper Swiss-International Chalk-White fascia texture (Marathon 2025):
 * Clean recessed chalk-white ceramic panel (#eceff2) with bold black stencil "AR-04",
 * "+ TRAXUS // WALL" corporate stamp, sharp 45° diagonal black hazard slashes,
 * and a tiny dot-matrix data cluster (leaving upper-left clear for the 3D Acid-Lime lock-tab!).
 */
export function createFactoryWallFasciaTexture(): THREE.CanvasTexture {
  const key = 'ar04_factory_wall_fascia';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 224;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Clean chalk-white matte ceramic panel (#eceff2)
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural bevel border & top micro-shadow
  ctx.strokeStyle = 'rgba(20, 24, 31, 0.16)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Bold condensed black Swiss stencil "AR-04" (offset right of the upper-left 3D Acid-Lime lock-tab!)
  ctx.fillStyle = '#14181f';
  ctx.textAlign = 'left';
  ctx.font = '900 84px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-04', 92, 114);

  // Corporate sub-stamp "+ TRAXUS // WALL"
  ctx.font = '800 24px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // WALL', 94, 152);

  // Sharp 45° diagonal black hazard slashes beside the sub-line (exact Page 2 match!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(322, 128, 128, 30);
  ctx.clip();
  ctx.fillStyle = '#14181f';
  for (let sx = 296; sx < 470; sx += 22) {
    ctx.beginPath();
    ctx.moveTo(sx, 162);
    ctx.lineTo(sx + 10, 162);
    ctx.lineTo(sx + 32, 124);
    ctx.lineTo(sx + 22, 124);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Tiny dot-matrix telemetry data cluster right of hazard slashes
  ctx.fillStyle = '#64748b';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      if ((r * 5 + c * 3) % 4 !== 0) {
        ctx.fillRect(458 + c * 8, 130 + r * 9, 5, 4);
      }
    }
  }

  // Crisp subtle lower registration hairline + micro corner "+" marks
  ctx.fillStyle = 'rgba(20, 24, 31, 0.22)';
  ctx.fillRect(20, h - 22, w - 40, 2);

  ctx.fillStyle = '#14181f';
  ctx.fillRect(w - 30, 22, 12, 2.5);
  ctx.fillRect(w - 25.25, 17.25, 2.5, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-07 Armored Blast Door upper ceramic bulkhead fascia texture (Marathon 2025 TRAXUS):
 * Clean Chalk-White (#eceff2) ballistic plate with bold black Swiss-stencil "AR-07",
 * "TRAXUS // BULKHEAD" sub-stamp, and four corner "+" registration crosshairs.
 */
export function createBlastDoorFasciaTexture(): THREE.CanvasTexture {
  const key = 'ar07_blast_door_fascia';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#eef1f4');
  grad.addColorStop(1, '#dce2e8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(20, 24, 31, 0.22)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Oversized bold black Swiss-brutalist "AR-07" stencil
  ctx.fillStyle = '#14181f';
  ctx.textAlign = 'center';
  ctx.font = '900 112px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-07', w * 0.5, 162);

  // Crisp corporate sub-stamp "TRAXUS // BULKHEAD"
  ctx.textAlign = 'left';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.fillText('TRAXUS // BULKHEAD', 84, 198);

  // Subtle vertical stencil break cut through the "0"
  ctx.fillStyle = '#e5eaef';
  ctx.fillRect(w * 0.5 + 46, 80, 6, 92);

  // Four crisp "+" registration crosshairs
  const drawCross = (cx: number, cy: number) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 7, cy - 1.4, 14, 2.8);
    ctx.fillRect(cx - 1.4, cy - 7, 2.8, 14);
  };
  drawCross(36, 46);
  drawCross(w - 36, 46);
  drawCross(36, h - 78);
  drawCross(w - 36, h - 78);

  ctx.fillStyle = 'rgba(20, 24, 31, 0.16)';
  ctx.fillRect(16, h - 18, w - 32, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-07 Armored Blast Door lower dark slate ballistic armor texture with Signal-Orange
 * diagonal hazard chevrons along the bottom threshold lip.
 */
export function createBlastDoorLowerHazardTexture(): THREE.CanvasTexture {
  const key = 'ar07_blast_door_lower_hazard';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3642';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(10, 14, 20, 0.35)';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillStyle = 'rgba(10, 14, 20, 0.45)';
  ctx.fillRect(0, h - 46, w, 5);

  ctx.fillStyle = '#526072';
  for (const bx of [24, w - 24]) {
    ctx.beginPath();
    ctx.arc(bx, 34, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Signal-Orange (#ea6c12) symmetric diagonal hazard chevrons along bottom apron
  const bandTop = h - 98;
  const bandH = 44;
  ctx.save();
  ctx.beginPath();
  ctx.rect(12, bandTop, w * 0.5 - 12, bandH);
  ctx.clip();
  ctx.fillStyle = '#ea6c12';
  for (let x = -40; x < w * 0.5 + 40; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, bandTop + bandH);
    ctx.lineTo(x + 13, bandTop + bandH);
    ctx.lineTo(x + 28, bandTop);
    ctx.lineTo(x + 15, bandTop);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(w * 0.5, bandTop, w * 0.5 - 12, bandH);
  ctx.clip();
  ctx.fillStyle = '#ea6c12';
  for (let x = w * 0.5 - 30; x < w + 40; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x + 15, bandTop + bandH);
    ctx.lineTo(x + 28, bandTop + bandH);
    ctx.lineTo(x + 13, bandTop);
    ctx.lineTo(x, bandTop);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-08 Armored Perimeter Fence ballistic glass texture (Marathon 2025 TRAXUS):
 * Cool cyan-teal tinted armored glass pane with subtle etched micro-grid, hexagonal
 * ballistic cell clusters, crisp frosted-white "AR-08 / TRAXUS // PERIMETER" stencil,
 * "+" registration crosshairs, lower-left WARNING hazard badge, and diagonal sheen.
 */
export function createArmoredFenceGlassTexture(): THREE.CanvasTexture {
  const key = 'ar08_armored_fence_glass_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base cyan-teal armored glazing tint with subtle vertical depth gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(128, 194, 198, 0.56)');
  grad.addColorStop(0.5, 'rgba(92, 166, 174, 0.48)');
  grad.addColorStop(1, 'rgba(72, 142, 152, 0.58)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle etched technical micro-grid matrix across the armored glazing
  ctx.strokeStyle = 'rgba(215, 245, 248, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 16; x < w; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, h - 12);
    ctx.stroke();
  }
  for (let y = 16; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(w - 12, y);
    ctx.stroke();
  }

  // Soft diagonal specular reflection band across the right half
  const sheen = ctx.createLinearGradient(w * 0.42, 0, w * 0.92, h);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.42, 'rgba(235, 250, 255, 0.28)');
  sheen.addColorStop(0.55, 'rgba(235, 250, 255, 0.08)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(w * 0.48, 0);
  ctx.lineTo(w * 0.78, 0);
  ctx.lineTo(w, h * 0.74);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.72, h);
  ctx.closePath();
  ctx.fill();

  // Subtle etched hexagonal ballistic honeycomb clusters (mid-left & upper-right)
  const drawHex = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const hx = cx + Math.cos(a) * r;
      const hy = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(224, 248, 250, 0.34)';
  ctx.lineWidth = 1.5;
  for (const [cx, cy] of [
    [56, 266],
    [82, 250],
    [82, 282],
    [56, 298],
    [108, 266],
    [438, 102],
    [462, 88],
    [462, 116],
    [438, 130],
  ]) {
    drawHex(cx, cy, 14);
  }

  // Bold frosted-white upper-left stencil "AR-08" + "TRAXUS // PERIMETER"
  ctx.fillStyle = 'rgba(242, 248, 250, 0.92)';
  ctx.textAlign = 'left';
  ctx.font = '900 62px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-08', 28, 82);

  ctx.font = '800 18px Consolas, "Courier New", monospace';
  ctx.fillStyle = 'rgba(232, 246, 248, 0.85)';
  ctx.fillText('TRAXUS // PERIMETER', 30, 108);

  // Secondary lower-right stamp "AR-08 / TRAXUS // PERIMETER" + caution triangle
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(242, 248, 250, 0.88)';
  ctx.font = '900 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-08', w - 28, h - 66);
  ctx.font = '700 11px Consolas, "Courier New", monospace';
  ctx.fillText('TRAXUS // PERIMETER', w - 28, h - 50);

  ctx.strokeStyle = 'rgba(232, 246, 248, 0.78)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(w - 122, h - 22);
  ctx.lineTo(w - 112, h - 40);
  ctx.lineTo(w - 102, h - 22);
  ctx.closePath();
  ctx.stroke();

  // Crisp "+" registration crosshairs in center and perimeter quadrants
  const drawCross = (cx: number, cy: number) => {
    ctx.fillStyle = 'rgba(240, 250, 252, 0.76)';
    ctx.fillRect(cx - 7, cy - 1.2, 14, 2.4);
    ctx.fillRect(cx - 1.2, cy - 7, 2.4, 14);
  };
  drawCross(w * 0.5, h * 0.44);
  drawCross(w * 0.5, h * 0.76);
  drawCross(36, 156);
  drawCross(w - 36, 156);
  drawCross(36, h - 98);
  drawCross(w - 36, h - 98);

  // Lower-left dark WARNING + diagonal hazard stripes badge
  ctx.fillStyle = 'rgba(18, 24, 31, 0.86)';
  ctx.fillRect(34, h - 58, 78, 20);
  ctx.fillStyle = '#eceff2';
  ctx.textAlign = 'left';
  ctx.font = '800 12px Consolas, "Courier New", monospace';
  ctx.fillText('▲ WARNING', 39, h - 44);

  ctx.save();
  ctx.beginPath();
  ctx.rect(34, h - 35, 78, 12);
  ctx.clip();
  ctx.fillStyle = 'rgba(18, 24, 31, 0.88)';
  for (let x = 22; x < 126; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, h - 23);
    ctx.lineTo(x + 7, h - 23);
    ctx.lineTo(x + 14, h - 35);
    ctx.lineTo(x + 7, h - 35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp top & bottom beveled glass edge rim highlights (side edges stay cleanly seamless when joined!)
  ctx.fillStyle = 'rgba(230, 250, 252, 0.36)';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * UESC AR-08 Armored Perimeter Fence ballistic glazing texture:
 * Clean transparent armored glass with a subtle slight grayish tint (`#9aa2ac` smoky tint),
 * fine etched micro-grid, subtle diagonal glass specular sheen, crisp frosted-gray
 * "AR-08 / UESC // PERIMETER" markings, and borderless side edges so adjacent joined panels
 * read as one continuous giant sheet of armored glass separated only by a slim metal seam line.
 */
export function createUescArmoredFenceGlassTexture(): THREE.CanvasTexture {
  const key = 'ar08_armored_fence_glass_uesc_gray_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Subtle slight grayish ballistic glass tint with gentle vertical depth gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(154, 160, 168, 0.38)');
  grad.addColorStop(0.5, 'rgba(132, 138, 146, 0.30)');
  grad.addColorStop(1, 'rgba(116, 122, 132, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle etched technical micro-grid across the ballistic glass
  ctx.strokeStyle = 'rgba(220, 226, 234, 0.09)';
  ctx.lineWidth = 1;
  for (let x = 32; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, h - 12);
    ctx.stroke();
  }
  for (let y = 32; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Soft diagonal specular reflection sheen across the glass face
  const sheen = ctx.createLinearGradient(w * 0.35, 0, w * 0.92, h);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.44, 'rgba(235, 240, 246, 0.22)');
  sheen.addColorStop(0.56, 'rgba(235, 240, 246, 0.06)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(w * 0.46, 0);
  ctx.lineTo(w * 0.74, 0);
  ctx.lineTo(w, h * 0.72);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.68, h);
  ctx.closePath();
  ctx.fill();

  // Faint etched hexagonal ballistic honeycomb cluster
  const drawHex = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const hx = cx + Math.cos(a) * r;
      const hy = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(222, 228, 236, 0.22)';
  ctx.lineWidth = 1.4;
  for (const [cx, cy] of [
    [68, 272],
    [94, 256],
    [94, 288],
    [430, 108],
    [454, 94],
    [454, 122],
  ]) {
    drawHex(cx, cy, 14);
  }

  // Subtle etched UESC perimeter technical stencil
  ctx.fillStyle = 'rgba(234, 238, 244, 0.62)';
  ctx.textAlign = 'left';
  ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText('UESC', 28, 66);
  ctx.font = '700 14px Consolas, "Courier New", monospace';
  ctx.fillStyle = 'rgba(224, 230, 238, 0.52)';
  ctx.fillText('SEC-07 // AR-08 PERIMETER', 30, 88);

  // Subtle "+" registration crosshairs
  const drawCross = (cx: number, cy: number) => {
    ctx.fillStyle = 'rgba(232, 238, 244, 0.48)';
    ctx.fillRect(cx - 6, cy - 1.2, 12, 2.4);
    ctx.fillRect(cx - 1.2, cy - 6, 2.4, 12);
  };
  drawCross(w * 0.5, h * 0.48);
  drawCross(w * 0.5, h * 0.78);

  // Top & bottom subtle beveled glazing edge reflections only (side edges stay seamlessly open!)
  ctx.fillStyle = 'rgba(232, 238, 246, 0.28)';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillRect(0, h - 4, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-05 Glass Window Wall armored glazing texture (Marathon 2025 CYBERACME):
 * Crystal-clear cyan-tinted architectural glass (#9ad0ec) with subtle frosted-white
 * Swiss "+" registration crosshairs in each pane quadrant, a thin mid-height frosted
 * safety-vision micro-stripe, and soft diagonal specular reflection sheen.
 */
export function createWindowWallGlassTexture(): THREE.CanvasTexture {
  const key = 'ar05_window_wall_glass';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean translucent cyan-tinted armored glazing fill
  ctx.fillStyle = 'rgba(148, 214, 244, 0.34)';
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal architectural reflection band
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, 'rgba(235, 250, 255, 0.24)');
  grad.addColorStop(0.35, 'rgba(154, 208, 236, 0.05)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1, 'rgba(130, 198, 232, 0.06)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Thin frosted-white horizontal safety-vision micro-stripe across mid-height
  ctx.fillStyle = 'rgba(236, 246, 252, 0.34)';
  ctx.fillRect(10, size * 0.5 - 2, size - 20, 4);

  // Subtle frosted-white Swiss "+" registration crosshairs in the 2 tall window bays (upper & lower)
  ctx.fillStyle = 'rgba(236, 248, 255, 0.72)';
  for (const cx of [size * 0.25, size * 0.75]) {
    for (const cy of [size * 0.28, size * 0.74]) {
      ctx.fillRect(cx - 10, cy - 1.25, 20, 2.5);
      ctx.fillRect(cx - 1.25, cy - 10, 2.5, 20);
    }
  }

  // Tiny corner optical registration L-ticks along outer pane margins
  ctx.strokeStyle = 'rgba(236, 248, 255, 0.6)';
  ctx.lineWidth = 2;
  for (const [bx, by, sx, sy] of [
    [16, 16, 1, 1],
    [size - 16, 16, -1, 1],
    [16, size - 16, 1, -1],
    [size - 16, size - 16, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(bx, by + sy * 14);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + sx * 14, by);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AR-05 Glass Window Wall chalk-white ceramic header plaque texture (CYBERACME):
 * Bold black stencil "AR-05", micro-caption "+ CYBERACME // VIEW", and crisp bio-teal accent bar.
 */
export function createWindowWallPlaqueTexture(): THREE.CanvasTexture {
  const key = 'ar05_window_wall_plaque';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 384;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Chalk-white ceramic plaque (#eceff2)
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(20, 24, 31, 0.24)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Left vertical Bio-Teal corporate strip
  ctx.fillStyle = MARATHON_PALETTE.bioTeal;
  ctx.fillRect(10, 10, 14, h - 20);

  // Bold black condensed "AR-05"
  ctx.fillStyle = '#14181f';
  ctx.textAlign = 'left';
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-05', 38, 70);

  // Sub-label "+ CYBERACME // VIEW"
  ctx.font = '800 20px Consolas, "Courier New", monospace';
  ctx.fillText('+ CYBERACME // VIEW', 38, 104);

  // Tiny dot-matrix cluster top-right
  ctx.fillStyle = '#64748b';
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillRect(w - 64 + c * 11, 22 + r * 10, 6, 5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the Marathon AR-06 Ramp Wall (TRAXUS) Swiss stencil graphic overlay:
 * transparent background for seamless mounting on the Chalk-White recessed wedge panel,
 * bold black condensed "AR-06", 45° diagonal black hazard slashes, and "+ TRAXUS // RAMP".
 */
export function createRampWallPanelTexture(): THREE.CanvasTexture {
  const key = 'ar06_ramp_wall_panel';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle top architectural registration hairline
  ctx.fillStyle = 'rgba(20, 24, 31, 0.22)';
  ctx.fillRect(10, 12, w - 20, 3);

  // Bold black Swiss condensed "AR-06"
  ctx.fillStyle = '#14181f';
  ctx.textAlign = 'left';
  ctx.font = '900 94px "Segoe UI", Arial, sans-serif';
  ctx.fillText('AR-06', 12, 116);

  // Crisp 45° diagonal black hazard slashes on the right side (matching AR-06 concept)
  ctx.save();
  ctx.beginPath();
  ctx.rect(328, 34, 174, 86);
  ctx.clip();
  ctx.fillStyle = '#14181f';
  for (let x = 296; x < 540; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, 122);
    ctx.lineTo(x + 19, 122);
    ctx.lineTo(x + 54, 30);
    ctx.lineTo(x + 35, 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Sub-label "+ TRAXUS // RAMP" directly underneath AR-06
  ctx.fillStyle = '#14181f';
  ctx.font = '800 25px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // RAMP', 16, 162);

  // Subtle TRAXUS dot-matrix stamp bottom-right
  ctx.fillStyle = 'rgba(20, 24, 31, 0.55)';
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 5; c++) {
      ctx.fillRect(w - 86 + c * 14, 142 + r * 12, 8, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the Marathon AR-06 armored cyan-tinted balustrade glass texture with subtle
 * frosted perimeter bevels, diagonal specular sheen, and delicate optical crosshairs.
 */
export function createRampWallGlassTexture(): THREE.CanvasTexture {
  const key = 'ar06_ramp_wall_glass';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, 'rgba(176, 226, 248, 0.34)');
  grad.addColorStop(0.45, 'rgba(134, 198, 232, 0.20)');
  grad.addColorStop(1, 'rgba(154, 212, 242, 0.30)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural diagonal studio reflection streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(w * 0.12, 0);
  ctx.lineTo(w * 0.28, 0);
  ctx.lineTo(w * 0.08, h);
  ctx.lineTo(-w * 0.04, h);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(w * 0.58, 0);
  ctx.lineTo(w * 0.66, 0);
  ctx.lineTo(w * 0.48, h);
  ctx.lineTo(w * 0.40, h);
  ctx.closePath();
  ctx.fill();

  // Faint frosted perimeter edge highlight
  ctx.strokeStyle = 'rgba(232, 248, 255, 0.36)';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Subtle etched optical registration '+' crosshair at center
  ctx.strokeStyle = 'rgba(232, 248, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 12, h * 0.5);
  ctx.lineTo(w * 0.5 + 12, h * 0.5);
  ctx.moveTo(w * 0.5, h * 0.5 - 12);
  ctx.lineTo(w * 0.5, h * 0.5 + 12);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Conveyor belt surface texture with tier-specific Marathon tread, steel slats, or mag-lev flux strips
 * plus bold directional chevrons pointing toward -Z (top of texture).
 */
export function createMarathonBeltTexture(
  accentColor: string = MARATHON_PALETTE.acidLime,
  tier: 1 | 2 | 3 | 4 | 5 = 1
): THREE.CanvasTexture {
  const key = `marathon_belt_surface_${accentColor}_t${tier}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Tier-specific base belt material (lifted charcoal-rubber albedo so tread ribs stay crisp in shadow)
  ctx.fillStyle = tier === 5 ? '#1f232e' : tier === 4 ? '#212b3d' : tier === 3 ? '#2c323d' : '#252c36';
  ctx.fillRect(0, 0, size, size);

  if (tier <= 2) {
    // Matte-carbon ribbed rubber chevron tread
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 6;
    for (let y = 16; y < size + 32; y += 32) {
      ctx.beginPath();
      ctx.moveTo(24, y + 18);
      ctx.lineTo(size / 2, y);
      ctx.lineTo(size - 24, y + 18);
      ctx.stroke();
    }
  } else if (tier === 3) {
    // Heavy brushed-steel articulated roller slats across the bed
    for (let y = 0; y < size; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#2b323d' : '#232932';
      ctx.fillRect(20, y + 3, size - 40, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(20, y + 3, size - 40, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(20, y + 27, size - 40, 4);
    }
  } else if (tier === 4) {
    // High-speed Cobalt/Cyan precision composite track with twin recessed guide channels
    ctx.fillStyle = 'rgba(46, 107, 255, 0.16)';
    ctx.fillRect(28, 0, 28, size);
    ctx.fillRect(size - 56, 0, 28, size);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.fillRect(38, 0, 6, size);
    ctx.fillRect(size - 44, 0, 6, size);
  } else {
    // Apex Mag-Lev induction deck with glowing magenta flux rails & center coil bars
    ctx.fillStyle = 'rgba(235, 54, 120, 0.18)';
    ctx.fillRect(24, 0, 34, size);
    ctx.fillRect(size - 58, 0, 34, size);
    ctx.fillStyle = '#ff5ca8';
    ctx.fillRect(34, 0, 8, size);
    ctx.fillRect(size - 42, 0, 8, size);
    ctx.fillStyle = 'rgba(236, 239, 242, 0.25)';
    for (let y = 0; y < size; y += 24) {
      ctx.fillRect(size / 2 - 22, y + 8, 44, 6);
    }
  }

  // Crisp side stencil guide lines
  ctx.fillStyle = tier >= 4 ? accentColor : 'rgba(236, 239, 242, 0.55)';
  ctx.fillRect(10, 0, 7, size);
  ctx.fillRect(size - 17, 0, 7, size);

  // Bold tier-colored forward chevrons (pointing toward -Z / top of texture)
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = tier >= 4 ? 15 : 17;
  ctx.lineCap = 'square';
  const pitch = tier >= 4 ? 64 : 84;
  for (let y = 40; y < size + 40; y += pitch) {
    ctx.beginPath();
    ctx.moveTo(54, y + 32);
    ctx.lineTo(size / 2, y);
    ctx.lineTo(size - 54, y + 32);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Diagonal Crimson + Acid-Lime hazard ramp stripe texture (directly inspired by Marathon's dock ramps).
 */
export function createHazardChevronTexture(
  colorA: string = MARATHON_PALETTE.crimson,
  colorB: string = MARATHON_PALETTE.acidLime
): THREE.CanvasTexture {
  const key = `hazard_${colorA}_${colorB}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = colorB;
  for (let x = -size; x < size * 2; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 30, 0);
    ctx.lineTo(x - 90, size);
    ctx.lineTo(x - 120, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Procedural atmospheric alien planet texture for the Tau Ceti skybox backdrop.
 */
export function createPlanetTexture(baseHex: string, bandHex: string, highlightHex: string): THREE.CanvasTexture {
  const key = `planet_${baseHex}_${bandHex}_${highlightHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, highlightHex);
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1, bandHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle atmospheric cloud bands & craters
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? highlightHex : bandHex;
    ctx.fillRect(0, (i * 37) % size, size, 12 + (i % 3) * 10);
  }
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 14; i++) {
    const cx = (i * 113 + 40) % size;
    const cy = (i * 71 + 30) % size;
    const r = 12 + (i % 5) * 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bandHex;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

/** Uniform factory-wide conveyor & pipe port color coding (Signal Orange = IN, Emerald Green = OUT — Satisfactory style). */
export const BELT_PORT_COLORS = {
  in: '#ff8a00',
  inEmissive: '#ff5500',
  out: '#22e568',
  outEmissive: '#16a34a',
} as const;

/**
 * Crisp Swiss-stencil top-lintel directional plate for conveyor IN / OUT docking slots.
 * Local orientation: top of canvas (-Z) faces outward toward the connected conveyor belt;
 * bottom of canvas (+Z) faces inward into the machine hull.
 */
export function createBeltPortBadgeTexture(kind: 'in' | 'out'): THREE.CanvasTexture {
  const key = `belt_port_badge_${kind}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent = kind === 'in' ? BELT_PORT_COLORS.in : BELT_PORT_COLORS.out;

  ctx.fillStyle = MARATHON_PALETTE.carbon;
  ctx.fillRect(0, 0, w, h);

  // Outer color-coded border frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Twin directional chevrons (OUT points up toward -Z belt; IN points down into +Z machine)
  ctx.fillStyle = accent;
  for (const cx of [46, w - 46]) {
    ctx.beginPath();
    if (kind === 'out') {
      ctx.moveTo(cx, 18);
      ctx.lineTo(cx + 22, 62);
      ctx.lineTo(cx + 9, 62);
      ctx.lineTo(cx, 44);
      ctx.lineTo(cx - 9, 62);
      ctx.lineTo(cx - 22, 62);
    } else {
      ctx.moveTo(cx, 78);
      ctx.lineTo(cx + 22, 34);
      ctx.lineTo(cx + 9, 34);
      ctx.lineTo(cx, 52);
      ctx.lineTo(cx - 9, 34);
      ctx.lineTo(cx - 22, 34);
    }
    ctx.closePath();
    ctx.fill();
  }

  // High-contrast Swiss stencil label in center
  ctx.fillStyle = accent;
  ctx.font = '900 44px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'in' ? 'IN' : 'OUT', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Crisp monocrystalline photovoltaic cell array texture for Solar Array SP-12:
 * deep iridescent cobalt-sapphire wafers, fine silver collector busbars, diagonal glass sheen, and Marathon code.
 */
/**
 * Generates a high-detail monocrystalline silicon photovoltaic wafer array texture (`1024 x 768`):
 * deep iridescent sapphire-cobalt wafers with authentic chamfered octagonal diamond corner cutouts,
 * fine silver collector busbars, per-wafer crystal orientation sheen, and recessed sub-panel seams.
 * Designed to sit beneath a physical transparent tempered-glass top pane.
 */
export function createSolarCellTexture(): THREE.CanvasTexture {
  const key = 'marathon_solar_cells_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark metallic-slate backsheet peeking cleanly through wafer corner diamonds & micro-gaps
  ctx.fillStyle = '#0d1522';
  ctx.fillRect(0, 0, W, H);

  const padX = 20;
  const padY = 18;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  // 8 x 5 monocrystalline silicon wafers across the full wide-aspect wing
  const cols = 8;
  const rows = 5;
  const cellW = innerW / cols;
  const cellH = innerH / rows;
  const gap = 4.5;
  const chamf = 13;

  // Subtle deterministic wafer crystal sheen variation (so adjacent silicon crystals catch light differently)
  const cellShades = [
    ['#0b2247', '#133a75'],
    ['#0d2852', '#174485'],
    ['#0a1f40', '#113469'],
    ['#0e2c57', '#15437d'],
  ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * cellW + gap * 0.5;
      const y = padY + r * cellH + gap * 0.5;
      const w = cellW - gap;
      const h = cellH - gap;

      // Octagonal chamfered monocrystalline wafer path (signature diamond corner cutouts!)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + chamf, y);
      ctx.lineTo(x + w - chamf, y);
      ctx.lineTo(x + w, y + chamf);
      ctx.lineTo(x + w, y + h - chamf);
      ctx.lineTo(x + w - chamf, y + h);
      ctx.lineTo(x + chamf, y + h);
      ctx.lineTo(x, y + h - chamf);
      ctx.lineTo(x, y + chamf);
      ctx.closePath();

      const shade = cellShades[(r * 3 + c * 5) % cellShades.length];
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, shade[0]);
      grad.addColorStop(0.52, shade[1]);
      grad.addColorStop(1, shade[0]);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.clip();

      // Subtle iridescent crystal micro-grain across wafer face
      ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(56, 189, 248, 0.06)' : 'rgba(21, 212, 182, 0.045)';
      ctx.fillRect(x, y, w, h);

      // Razor-fine horizontal silver collector fingers (authentic dense PV micro-lines)
      ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
      for (let f = 1; f < 10; f++) {
        ctx.fillRect(x + 2, y + (h * f) / 10, w - 4, 1);
      }

      // Twin fine metallic silver busbars running vertically through each silicon wafer
      ctx.fillStyle = 'rgba(226, 232, 240, 0.44)';
      ctx.fillRect(x + w * 0.27, y, 2, h);
      ctx.fillRect(x + w * 0.73, y, 2, h);

      // Crisp micro-bevel inner rim highlight on each silicon cell
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Subtle metallic silver solder-tab dots inside the diamond corner junctions between wafers
  ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const jx = padX + c * cellW;
      const jy = padY + r * cellH;
      ctx.beginPath();
      ctx.moveTo(jx, jy - 5);
      ctx.lineTo(jx + 5, jy);
      ctx.lineTo(jx, jy + 5);
      ctx.lineTo(jx - 5, jy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Recessed dark-carbon perimeter gasket border + subtle Marathon technical code
  ctx.strokeStyle = '#1b2330';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  ctx.fillStyle = 'rgba(15, 23, 36, 0.88)';
  ctx.fillRect(W - 224, H - 44, 200, 26);
  ctx.fillStyle = MARATHON_PALETTE.bioTeal;
  ctx.font = '700 16px Consolas, "Courier New", monospace';
  ctx.fillText('SP-12 // 12MW PV', W - 212, H - 25);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}


/**
 * Generates a transparent tempered-glass surface overlay texture for the Solar Array (`SP-12`):
 * crystal-clear center with subtle anti-reflective edge bevel highlights, soft diagonal sky-sheen
 * bands, and ultra-fine Marathon corner calibration marks so the physical glass pane reads clearly
 * above the recessed monocrystalline silicon cells.
 */
export function createSolarGlassOverlayTexture(): THREE.CanvasTexture {
  const key = 'marathon_solar_glass_overlay_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 768;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, W, H);

  // Ultra-subtle cool tempered-glass surface tint across the pane
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0, 'rgba(210, 240, 255, 0.14)');
  baseGrad.addColorStop(0.35, 'rgba(186, 230, 253, 0.04)');
  baseGrad.addColorStop(0.65, 'rgba(186, 230, 253, 0.03)');
  baseGrad.addColorStop(1, 'rgba(165, 243, 252, 0.12)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft diagonal optical glass reflection sweeps across the tempered glass sheet
  const drawGlint = (x0: number, w0: number, alpha: number) => {
    const g = ctx.createLinearGradient(x0, 0, x0 + w0, H * 0.45);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(224,244,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w0, 0);
    ctx.lineTo(x0 + w0 - H * 0.55, H);
    ctx.lineTo(x0 - H * 0.55, H);
    ctx.closePath();
    ctx.fill();
  };
  drawGlint(260, 220, 0.2);
  drawGlint(540, 95, 0.13);
  drawGlint(910, 180, 0.16);

  // Crisp luminous chamfered glass edge bevel catching light around the entire tempered pane perimeter
  ctx.strokeStyle = 'rgba(224, 244, 255, 0.48)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Fine frosted corner optical registration crosshairs etched into the glass
  ctx.fillStyle = 'rgba(236, 249, 255, 0.55)';
  const drawTick = (cx: number, cy: number) => {
    ctx.fillRect(cx - 10, cy - 1.5, 20, 3);
    ctx.fillRect(cx - 1.5, cy - 10, 3, 20);
  };
  drawTick(40, 40);
  drawTick(W - 40, 40);
  drawTick(40, H - 40);
  drawTick(W - 40, H - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Builds a chunky, inflated, bubbly rounded-corner 3D polymer box geometry
 * (Marathon "Graphic Realism" sculpted casings, motor hoods, and dome-caps).
 * Exact outer dimensions match `(width, height, depth)` centered at `(0, 0, 0)`.
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  smoothness = 5
): THREE.BufferGeometry {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const w = Math.max(0.004, width - r * 2);
  const h = Math.max(0.004, height - r * 2);
  const d = Math.max(0.004, depth - r * 2);
  const r2 = Math.min(r * 0.55, w * 0.44, h * 0.44);

  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r2, -hh);
  shape.lineTo(hw - r2, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r2);
  shape.lineTo(hw, hh - r2);
  shape.quadraticCurveTo(hw, hh, hw - r2, hh);
  shape.lineTo(-hw + r2, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r2);
  shape.lineTo(-hw, -hh + r2);
  shape.quadraticCurveTo(-hw, -hh, -hw + r2, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelSegments: smoothness,
    steps: 1,
    bevelSize: r - 0.0002,
    bevelThickness: r,
    curveSegments: smoothness * 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function drawMicroDotCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cols: number,
  rows: number,
  step: number,
  color: string,
  seed: number
): void {
  ctx.fillStyle = color;
  let s = seed;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      if (s % 5 !== 0) {
        const px = x + c * step;
        const py = y + r * step;
        ctx.fillRect(px, py, Math.max(2, step * 0.48), Math.max(2, step * 0.48));
      }
    }
  }
}

export interface MarathonBannerOptions {
  bg?: string;
  fg?: string;
  accent?: string;
  code?: string;
  subcode?: string;
  leftPlus?: boolean;
  rightPlus?: boolean;
  hazardRight?: boolean;
  hazardRatio?: number;
  dotCluster?: boolean;
  width?: number;
  height?: number;
}

/**
 * Generates a crisp wide-aspect Marathon graphic header beam / armor plate texture
 * with bold Swiss stencil codes, "+" crosshairs, micro dot-matrix blocks, and diagonal hazard slashes.
 */
export function createMarathonBannerTexture(opts: MarathonBannerOptions): THREE.CanvasTexture {
  const key = `banner:${JSON.stringify(opts)}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = opts.width ?? 1024;
  const H = opts.height ?? 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = opts.bg ?? MARATHON_PALETTE.carbon;
  const fg = opts.fg ?? MARATHON_PALETTE.chalkWhite;
  const accent = opts.accent ?? MARATHON_PALETTE.acidLime;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 90; i++) {
    ctx.fillRect((i * 113) % W, (i * 59) % H, 10, 2);
  }

  const drawPlus = (cx: number, cy: number, r: number, thick: number) => {
    ctx.fillStyle = fg;
    ctx.fillRect(cx - r, cy - thick / 2, r * 2, thick);
    ctx.fillRect(cx - thick / 2, cy - r, thick, r * 2);
  };

  if (opts.leftPlus) {
    drawPlus(Math.round(H * 0.42), Math.round(H * 0.5), Math.round(H * 0.16), Math.round(H * 0.05));
  }

  const hazardRatio = opts.hazardRatio ?? 0.44;
  const hazardStartX = Math.round(W * (1 - hazardRatio));
  if (opts.hazardRight) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(hazardStartX, Math.round(H * 0.16), W - hazardStartX - 28, Math.round(H * 0.68));
    ctx.clip();
    ctx.fillStyle = bg;
    ctx.fillRect(hazardStartX, 0, W - hazardStartX, H);
    ctx.fillStyle = accent;
    const stripePitch = Math.max(24, Math.round(H * 0.18));
    const stripeW = Math.round(stripePitch * 0.48);
    for (let x = hazardStartX - H; x < W + H; x += stripePitch) {
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.lineTo(x + stripeW, H);
      ctx.lineTo(x + stripeW + H * 0.68, 0);
      ctx.lineTo(x + H * 0.68, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (opts.code) {
    const startX = opts.leftPlus ? Math.round(H * 0.82) : Math.round(H * 0.22);
    const dotReserve = opts.dotCluster ? Math.round(H * 0.68) : 0;
    const rightLimit = opts.hazardRight
      ? hazardStartX - 24 - dotReserve
      : opts.rightPlus
        ? W - Math.round(H * 0.62) - dotReserve
        : W - 28 - dotReserve;
    const maxCodeW = Math.max(80, rightLimit - startX);
    let fontSize = opts.subcode ? Math.round(H * 0.44) : Math.round(H * 0.54);
    ctx.fillStyle = fg;
    ctx.font = `900 ${fontSize}px "Segoe UI", "Arial Black", sans-serif`;
    const measured = ctx.measureText(opts.code).width;
    if (measured > maxCodeW) {
      fontSize = Math.max(24, Math.floor(fontSize * (maxCodeW / measured)));
      ctx.font = `900 ${fontSize}px "Segoe UI", "Arial Black", sans-serif`;
    }
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.code, startX, opts.subcode ? H * 0.38 : H * 0.52);

    if (opts.subcode) {
      ctx.fillStyle = fg === MARATHON_PALETTE.carbon ? 'rgba(20,24,31,0.88)' : 'rgba(236,239,242,0.84)';
      let subSize = Math.round(H * 0.145);
      ctx.font = `700 ${subSize}px Consolas, "Courier New", monospace`;
      const subW = ctx.measureText(opts.subcode).width;
      if (subW > maxCodeW) {
        subSize = Math.max(14, Math.floor(subSize * (maxCodeW / subW)));
        ctx.font = `700 ${subSize}px Consolas, "Courier New", monospace`;
      }
      ctx.fillText(opts.subcode, startX + 2, H * 0.76);
    }
  } else if (opts.subcode) {
    const startX = opts.leftPlus ? Math.round(H * 0.86) : Math.round(H * 0.24);
    const rightLimit = opts.hazardRight
      ? hazardStartX - 24
      : opts.rightPlus
        ? W - Math.round(H * 0.72)
        : W - 28;
    const maxSubW = Math.max(80, rightLimit - startX);
    let subSize = Math.round(H * 0.34);
    ctx.fillStyle = fg;
    ctx.font = `800 ${subSize}px Consolas, "Courier New", monospace`;
    const subW = ctx.measureText(opts.subcode).width;
    if (subW > maxSubW) {
      subSize = Math.max(18, Math.floor(subSize * (maxSubW / subW)));
      ctx.font = `800 ${subSize}px Consolas, "Courier New", monospace`;
    }
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.subcode, startX, H * 0.52);
  }

  if (opts.dotCluster) {
    const dx = opts.hazardRight ? hazardStartX - Math.round(H * 0.62) : W - Math.round(H * 0.68);
    drawMicroDotCluster(ctx, dx, Math.round(H * 0.24), 5, 4, Math.round(H * 0.08), 'rgba(236,239,242,0.72)', 77);
  }

  if (opts.rightPlus && !opts.hazardRight) {
    drawPlus(W - Math.round(H * 0.36), Math.round(H * 0.34), Math.round(H * 0.11), Math.round(H * 0.036));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export interface MarathonColumnOptions {
  bg?: string;
  fg?: string;
  accent?: string;
  verticalLabel?: string;
  bottomHazard?: boolean;
  topCode?: string;
}

/**
 * Generates a tall vertical Marathon gantry column texture with rotated technical stencil typography,
 * "+" registration marks, dot-matrix clusters, and crisp lower-half diagonal hazard slashes.
 */
export function createMarathonColumnTexture(opts: MarathonColumnOptions): THREE.CanvasTexture {
  const key = `column:${JSON.stringify(opts)}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = opts.bg ?? MARATHON_PALETTE.carbon;
  const fg = opts.fg ?? MARATHON_PALETTE.chalkWhite;
  const accent = opts.accent ?? MARATHON_PALETTE.acidLime;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  drawMicroDotCluster(ctx, 48, 36, 5, 4, 16, 'rgba(236,239,242,0.65)', 19);

  if (opts.topCode) {
    ctx.fillStyle = fg;
    ctx.font = '900 54px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.topCode, W / 2, 165);
    ctx.textAlign = 'left';
  }

  if (opts.verticalLabel) {
    ctx.save();
    ctx.translate(W * 0.5, H * 0.34);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = 'rgba(236,239,242,0.9)';
    ctx.font = '800 34px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.verticalLabel, 0, 0);
    ctx.restore();
  }

  const drawPlus = (cx: number, cy: number, r: number, thick: number) => {
    ctx.fillStyle = fg;
    ctx.fillRect(cx - r, cy - thick / 2, r * 2, thick);
    ctx.fillRect(cx - thick / 2, cy - r, thick, r * 2);
  };
  drawPlus(W * 0.5, H * 0.55, 22, 7);

  if (opts.bottomHazard) {
    const bandTop = Math.round(H * 0.62);
    const bandH = Math.round(H * 0.28);
    ctx.save();
    ctx.beginPath();
    ctx.rect(24, bandTop, W - 48, bandH);
    ctx.clip();
    ctx.fillStyle = bg;
    ctx.fillRect(24, bandTop, W - 48, bandH);
    ctx.fillStyle = accent;
    for (let y = bandTop - W; y < bandTop + bandH + W; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y - W * 0.72);
      ctx.lineTo(W, y - W * 0.72 + 21);
      ctx.lineTo(0, y + 21);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawMicroDotCluster(ctx, 48, H - 84, 5, 3, 16, 'rgba(236,239,242,0.6)', 53);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Compacted gravelly earth, rocky scree, and sandy loam apron texture
 * used around radially fractured solid resource nodes.
 */
export function createResourceNodeDirtTexture(): THREE.CanvasTexture {
  const key = 'resource_node_dirt_apron';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Neutral-warm compacted gravel soil base (multiplied by vertex colors)
  ctx.fillStyle = '#9c927d';
  ctx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Layered soil, dust, and clay mottling
  const earthTones = ['#877c68', '#b0a58e', '#746a58', '#a39982', '#68604f', '#bfb59e'];
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 44;
    ctx.globalAlpha = 0.16 + rand() * 0.22;
    ctx.fillStyle = earthTones[Math.floor(rand() * earthTones.length)];
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Coarse crushed gravel & pale scree pebbles
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 5.5;
    const h = 1.5 + rand() * 4.5;
    ctx.globalAlpha = 0.24 + rand() * 0.28;
    ctx.fillStyle = i % 4 === 0 ? '#d2c9b4' : i % 4 === 1 ? '#575043' : i % 4 === 2 ? '#8f8570' : '#433e35';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

export interface ResourceSlabTextureOptions {
  key: string;
  stoneBase: string;
  stoneLight: string;
  stoneDark: string;
  mineralStain: string;
  mineralAccent: string;
  stainStrength?: number;
}

/**
 * Weathered fractured bedrock slab texture with mottled resource-specific mineral
 * crust / oxidation staining, granular stone pitting, and hairline rock fissures.
 */
export function createResourceSlabTexture(opts: ResourceSlabTextureOptions): THREE.CanvasTexture {
  const cacheKey = `resource_slab_${opts.key}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base weathered rock color
  ctx.fillStyle = opts.stoneBase;
  ctx.fillRect(0, 0, size, size);

  // Deterministic hash from key so each mineral type has unique geological grain
  let seed = 1337;
  for (let i = 0; i < opts.key.length; i++) {
    seed = (seed * 31 + opts.key.charCodeAt(i)) % 2147483647;
  }
  if (seed <= 1) seed = 4099;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Broad weathered rock strata using soft feathered radial gradients (avoids hard oval spots)
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 68;
    const col = i % 2 === 0 ? opts.stoneLight : opts.stoneDark;
    const alpha = 0.14 + rand() * 0.2;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        const grad = ctx.createRadialGradient(x + ox, y + oy, r * 0.12, x + ox, y + oy, r);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Organic mineral-stained crust patches & weathered oxidation streaks (soft feathered multi-lobe blotches)
  const stainStrength = opts.stainStrength ?? 0.58;
  const stainCount = Math.round(90 + stainStrength * 85);
  for (let i = 0; i < stainCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 16 + rand() * 48;
    const col = i % 4 === 0 ? opts.mineralAccent : opts.mineralStain;
    const alpha = (0.16 + rand() * 0.26) * stainStrength;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        const grad = ctx.createRadialGradient(x + ox, y + oy, r * 0.08, x + ox, y + oy, r);
        grad.addColorStop(0, col);
        grad.addColorStop(0.58, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = alpha * 0.72;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine mineral grain, gritty rock speckles, and weathered mineral dust
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1.4 + rand() * 4.2;
    const roll = rand();
    if (roll < 0.34) {
      ctx.fillStyle = opts.stoneDark;
      ctx.globalAlpha = 0.28;
    } else if (roll < 0.62) {
      ctx.fillStyle = opts.stoneLight;
      ctx.globalAlpha = 0.24;
    } else if (roll < 0.88) {
      ctx.fillStyle = opts.mineralStain;
      ctx.globalAlpha = 0.36 * stainStrength;
    } else {
      ctx.fillStyle = opts.mineralAccent;
      ctx.globalAlpha = 0.42 * stainStrength;
    }
    ctx.fillRect(x, y, s, s * (0.65 + rand() * 0.8));
  }

  // Crisp dark hairline rock fractures across slab top
  ctx.lineCap = 'round';
  for (let c = 0; c < 18; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    let ang = rand() * Math.PI * 2;
    ctx.strokeStyle = opts.stoneDark;
    ctx.globalAlpha = 0.32 + rand() * 0.24;
    ctx.lineWidth = 1.1 + rand() * 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const segs = 4 + Math.floor(rand() * 5);
    for (let s = 0; s < segs; s++) {
      ang += (rand() - 0.5) * 0.9;
      cx += Math.cos(ang) * (14 + rand() * 24);
      cy += Math.sin(ang) * (14 + rand() * 24);
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(cacheKey, tex);
  return tex;
}

/**
 * Generates the approved DCON-01 lower booster stage livery texture:
 * smooth unbroken Matte Charcoal-Black (#1c212a) with crisp oversized vertical
 * Chalk-White "DCON-01" Swiss-brutalist stencil lettering and minimalist "+" marks
 * aligned cleanly to the 4 cardinal flat facets of the 8-sided heavy booster.
 */
/**
 * Generates the refined Marathon (2025) DCON-01 lower booster hull texture:
 * rich studio matte-charcoal finish with subtle vertical structural facet panel seams,
 * clean horizontal top/bottom shadow collar lines, and ONE crisp vertical Chalk-White
 * "DCON-01" stencil aligned dead-center on the front (-Z, u = 0.50) facet so sides &
 * rear remain clean uninterrupted Marathon matte-charcoal.
 */
export function createMarathonRocketHullTexture(): THREE.CanvasTexture {
  const key = 'marathon_rocket_hull_v4';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Rich studio matte-charcoal hull so angled light clearly models facets without crushing to pure black
  ctx.fillStyle = '#242932';
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal upper & lower structural collar bevel seams
  ctx.fillStyle = '#151920';
  ctx.fillRect(0, 0, W, 26);
  ctx.fillRect(0, H - 38, W, 38);
  ctx.fillStyle = 'rgba(236, 239, 242, 0.10)';
  ctx.fillRect(0, 26, W, 4);

  // Clean vertical structural panel seam hairlines spaced around the circumference (8 panels)
  const panelCount = 8;
  const panelW = W / panelCount;
  for (let p = 0; p < panelCount; p++) {
    const sx = p * panelW;
    ctx.fillStyle = 'rgba(10, 13, 18, 0.52)';
    ctx.fillRect(sx - 2, 32, 4, H - 72);
    ctx.fillStyle = 'rgba(220, 228, 236, 0.08)';
    ctx.fillRect(sx + 2, 32, 2, H - 72);
  }

  // Subtle horizontal mid-lower tank weld seam
  ctx.fillStyle = 'rgba(10, 13, 18, 0.35)';
  ctx.fillRect(0, Math.round(H * 0.72), W, 4);

  // SINGLE crisp vertical white "DCON-01" stencil dead-centered on the front (-Z, u = 0.50) face!
  const frontX = W * 0.5;
  ctx.save();
  ctx.translate(frontX, H * 0.43);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 116px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DCON-01', 0, 0);
  ctx.restore();

  // Subtle registration "+" marks flanking the front stencil & rear service face
  const drawPlus = (px: number, py: number, alpha = 0.52) => {
    ctx.fillStyle = `rgba(236, 239, 242, ${alpha})`;
    ctx.fillRect(px - 8, py - 2, 16, 4);
    ctx.fillRect(px - 2, py - 8, 4, 16);
  };
  drawPlus(frontX + 86, 132, 0.55);
  drawPlus(frontX - 86, 132, 0.55);
  drawPlus(frontX + 86, H - 150, 0.45);
  drawPlus(W * 0.25, 132, 0.28);
  drawPlus(W * 0.75, 132, 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the approved DCON-01 monolithic launch tower Chalk-White flank armor graphic:
 * huge pure glossy Ceramic Chalk-White negative space with subtle recessed architectural
 * perimeter hairline, crisp dark "DCON-01" code, corner "+" marks, and minimalist lower ticks.
 */
export function createMarathonRocketFairingTexture(): THREE.CanvasTexture {
  const key = 'marathon_dcon_tower_white_v4';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, W, H);

  // Clean recessed dark perimeter panel hairline (matches concept sheet white armor framing)
  ctx.strokeStyle = 'rgba(28, 34, 43, 0.28)';
  ctx.lineWidth = 5;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Subtle dark registration "+" marks near panel corners & midline
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = 'rgba(22, 25, 30, 0.78)';
    ctx.fillRect(px - 10, py - 2.5, 20, 5);
    ctx.fillRect(px - 2.5, py - 10, 5, 20);
  };
  drawPlus(72, 195);
  drawPlus(W - 72, 195);
  drawPlus(72, 520);
  drawPlus(W - 72, 520);
  drawPlus(72, H - 115);
  drawPlus(W - 72, H - 115);

  // Crisp Swiss-brutalist "DCON-01" stencil across upper-mid white armor face
  ctx.fillStyle = MARATHON_PALETTE.carbon;
  ctx.font = '900 76px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DCON-01', W * 0.5, 305);

  // Minimalist micro-barcode / calibration ticks in lower-left negative space
  ctx.fillStyle = '#334155';
  ctx.fillRect(88, 636, 92, 9);
  ctx.fillRect(88, 656, 54, 7);
  ctx.fillRect(88, 674, 124, 7);
  ctx.fillRect(88, 692, 68, 6);
  ctx.fillStyle = MARATHON_PALETTE.carbon;
  ctx.fillRect(88, H - 154, 18, 18);
  ctx.fillRect(106, H - 136, 18, 18);
  ctx.fillRect(124, H - 154, 18, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Builds an 8-sided chamfered rectangular frustum (4 flat sloped walls + 4 45° beveled corner walls + flat top/bottom).
 * Centered horizontally around (0, 0) with base at y = 0 and top at y = height.
 * Ideal for Marathon sloped armored plinths, turret bunkers, and heavy machine pedestals.
 */
export function createChamferedFrustumGeometry(
  bottomW: number,
  bottomD: number,
  topW: number,
  topD: number,
  height: number,
  bevelBottom: number,
  bevelTop: number
): THREE.BufferGeometry {
  const ringPts = (hw: number, hd: number, bev: number, y: number): Array<[number, number, number]> => {
    const b = Math.min(bev, hw * 0.48, hd * 0.48);
    // Counter-clockwise from top view (+Y looking down) so outward normals point outside
    return [
      [-hw + b, y, hd],     // 0: back-left (+Z face start)
      [hw - b, y, hd],      // 1: back-right (+Z face end)
      [hw, y, hd - b],      // 2: right-back (+X face start)
      [hw, y, -hd + b],     // 3: right-front (+X face end)
      [hw - b, y, -hd],     // 4: front-right (-Z face start)
      [-hw + b, y, -hd],    // 5: front-left (-Z face end)
      [-hw, y, -hd + b],    // 6: left-front (-X face start)
      [-hw, y, hd - b],     // 7: left-back (-X face end)
    ];
  };

  const bot = ringPts(bottomW * 0.5, bottomD * 0.5, bevelBottom, 0);
  const top = ringPts(topW * 0.5, topD * 0.5, bevelTop, height);

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  // 8 side quads with outward CCW winding
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    const b0 = bot[i];
    const b1 = bot[next];
    const t0 = top[i];
    const t1 = top[next];
    pushTri(b0, b1, t1, [0, 0], [1, 0], [1, 1]);
    pushTri(b0, t1, t0, [0, 0], [1, 1], [0, 1]);
  }

  // Top cap (+Y normal)
  const topCenter: [number, number, number] = [0, height, 0];
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    pushTri(topCenter, top[i], top[next], [0.5, 0.5], [0, 0], [1, 0]);
  }

  // Bottom cap (-Y normal)
  const botCenter: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    pushTri(botCenter, bot[next], bot[i], [0.5, 0.5], [1, 0], [0, 0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * DT-01 Kinetic Auto-Turret sloped armor base panel texture (Hero Label or Rear Chute flank).
 */
export function createDT01BaseFaceTexture(variant: 'label' | 'rear'): THREE.CanvasTexture {
  const key = `marathon_dt01_base_${variant}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Matte gunmetal-slate armor plate
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#556170');
  grad.addColorStop(0.5, '#46515e');
  grad.addColorStop(1, '#39424e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle top bevel highlight + perimeter seam
  ctx.fillStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.fillRect(0, 0, W, 6);
  ctx.strokeStyle = 'rgba(18, 23, 30, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Registration "+" crosshairs
  const drawPlus = (px: number, py: number, r = 8) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.82)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };

  // Diagonal chalk-white slash block helper
  const drawSlashBlock = (bx: number, by: number, bw: number, bh: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
    for (let x = bx - bh; x < bx + bw + bh; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, by + bh);
      ctx.lineTo(x + 11, by + bh);
      ctx.lineTo(x + 11 + bh * 0.55, by);
      ctx.lineTo(x + bh * 0.55, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  if (variant === 'label') {
    drawPlus(28, 30, 8);
    drawPlus(W - 28, 30, 8);
    drawPlus(28, H - 30, 8);
    drawPlus(W - 28, H - 30, 8);

    // Bold Swiss stencil "DT-01" with generous negative space before slash stripes
    ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
    ctx.font = '900 96px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DT-01', W * 0.39, H * 0.43);

    // Corporate monospace sub-label "+ MIDA // DEFENSE"
    ctx.fillStyle = 'rgba(236, 239, 242, 0.88)';
    ctx.font = '700 22px Consolas, "Courier New", monospace';
    ctx.fillText('+ MIDA // DEFENSE', W * 0.39, H * 0.75);
    ctx.textAlign = 'left';

    // Crisp right-flank diagonal white stripes cleanly separated from DT-01
    drawSlashBlock(W - 102, H * 0.34, 62, 88);

    // Subtle micro dot-matrix block on bottom-left
    drawMicroDotCluster(ctx, 48, H - 68, 4, 3, 9, 'rgba(236, 239, 242, 0.55)', 11);
  } else {
    // Rear armor wall framing the orange conveyor belt intake
    drawPlus(30, 34, 8);
    drawPlus(W - 30, 34, 8);
    drawPlus(W - 30, H - 34, 8);

    // Crisp right-side diagonal slash stripes & micro dot-matrix (leaving left side open for lx=0 belt chute)
    drawSlashBlock(W - 114, 74, 74, 96);
    drawMicroDotCluster(ctx, W - 186, H - 76, 5, 4, 10, 'rgba(236, 239, 242, 0.58)', 19);

    ctx.fillStyle = 'rgba(236, 239, 242, 0.78)';
    ctx.font = '700 18px Consolas, "Courier New", monospace';
    ctx.fillText('AMMO FEED // IN-01', W - 224, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * DT-01 glossy stark chalk-white ceramic turret cowl texture with bold matte-black "DT-01" brow stencil.
 */
export function createDT01CowlTexture(): THREE.CanvasTexture {
  const key = 'marathon_dt01_cowl_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, W, H);

  // Subtle molded panel seam lines
  ctx.strokeStyle = 'rgba(38, 46, 57, 0.18)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.beginPath();
  ctx.moveTo(18, H * 0.62);
  ctx.lineTo(W - 18, H * 0.62);
  ctx.stroke();

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 9) => {
    ctx.fillStyle = MARATHON_PALETTE.carbon;
    ctx.fillRect(px - r, py - 2, r * 2, 4);
    ctx.fillRect(px - 2, py - r, 4, r * 2);
  };
  drawPlus(44, 48, 8);
  drawPlus(W - 44, 48, 8);
  drawPlus(44, H - 44, 8);
  drawPlus(W - 44, H - 44, 8);

  // Bold matte-black "DT-01" stencil near the front sloping brow
  ctx.fillStyle = '#181e27';
  ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DT-01', W * 0.5, H * 0.78);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * DT-01 matte dark-carbon turret receiver flank texture (diagonal white stripes + MIDA // DEFENSE).
 */
export function createDT01SideCradleTexture(): THREE.CanvasTexture {
  const key = 'marathon_dt01_cradle_side_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d242e';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Diagonal chalk-white hazard stripes block on rear flank
  ctx.save();
  ctx.beginPath();
  ctx.rect(34, 48, 168, 132);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  for (let x = -120; x < 340; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 180);
    ctx.lineTo(x + 14, 180);
    ctx.lineTo(x + 14 + 68, 48);
    ctx.lineTo(x + 68, 48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Corporate stencil "+ MIDA // DEFENSE"
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '800 28px Consolas, "Courier New", monospace';
  ctx.fillText('+ MIDA //', 228, 96);
  ctx.fillText('  DEFENSE', 228, 134);

  // Corner "+" registration marks & micro dot grid
  ctx.fillStyle = 'rgba(236, 239, 242, 0.8)';
  ctx.fillRect(28, 22, 16, 3);
  ctx.fillRect(34.5, 15.5, 3, 16);
  drawMicroDotCluster(ctx, W - 92, H - 72, 5, 4, 10, 'rgba(236, 239, 242, 0.55)', 31);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Machined gunmetal perforated autocannon barrel jacket texture (sharp cooling vent holes).
 */
export function createPerforatedBarrelTexture(): THREE.CanvasTexture {
  const key = 'marathon_perforated_barrel_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark machined gunmetal base with subtle brushed rings
  ctx.fillStyle = '#333b46';
  ctx.fillRect(0, 0, W, H);

  for (let y = 0; y < H; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, W, 3);
  }

  // Precision staggered circular cooling perforations
  const cols = 8;
  const rows = 14;
  const colStep = W / cols;
  const rowStep = (H - 56) / rows;
  for (let r = 0; r < rows; r++) {
    const cy = 28 + r * rowStep + rowStep * 0.5;
    const xOff = (r % 2) * (colStep * 0.5);
    for (let c = 0; c < cols; c++) {
      const cx = (c * colStep + xOff + colStep * 0.5) % W;
      // Subtle machined rim highlight
      ctx.fillStyle = 'rgba(200, 214, 228, 0.24)';
      ctx.beginPath();
      ctx.arc(cx, cy + 1.5, 8.2, 0, Math.PI * 2);
      ctx.fill();
      // Deep dark vent bore
      ctx.fillStyle = '#090c11';
      ctx.beginPath();
      ctx.arc(cx, cy, 7.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * DT-02 Heavy Rail Turret glossy chalk-white armored breech cheek texture ("DT-02 + CYBERACME // RAIL").
 */
export function createDT02BreechCheekTexture(): THREE.CanvasTexture {
  const key = 'marathon_dt02_breech_cheek_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Glossy stark chalk-white ceramic armor base
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#f3f6f9');
  grad.addColorStop(0.7, '#e6ebf0');
  grad.addColorStop(1, '#d3dbe3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ceramic panel seam lines & chamfer bevel line
  ctx.strokeStyle = 'rgba(30, 38, 48, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.beginPath();
  ctx.moveTo(10, H * 0.72);
  ctx.lineTo(W - 10, H * 0.72);
  ctx.stroke();

  // Registration "+" crosshairs
  const drawPlus = (px: number, py: number, r = 9) => {
    ctx.fillStyle = '#1d242e';
    ctx.fillRect(px - r, py - 2, r * 2, 4);
    ctx.fillRect(px - 2, py - r, 4, r * 2);
  };
  drawPlus(38, 42, 8);
  drawPlus(W - 38, 42, 8);
  drawPlus(38, H - 42, 8);
  drawPlus(W - 38, H - 42, 8);

  // Oversized bold matte-carbon Swiss stencil "DT-02"
  ctx.fillStyle = '#151b23';
  ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DT-02', W * 0.5, H * 0.38);

  // Corporate monospace sub-label "+ CYBERACME // RAIL"
  ctx.fillStyle = '#2c3745';
  ctx.font = '800 24px Consolas, "Courier New", monospace';
  ctx.fillText('+ CYBERACME // RAIL', W * 0.5, H * 0.61);
  ctx.textAlign = 'left';

  // Crisp Bio-Teal accent bar & dark diagonal slash stripes in bottom band
  ctx.fillStyle = MARATHON_PALETTE.bioTeal;
  ctx.fillRect(72, H * 0.79, 130, 14);

  ctx.save();
  ctx.beginPath();
  ctx.rect(W - 172, H * 0.76, 110, 44);
  ctx.clip();
  ctx.fillStyle = '#1d242e';
  for (let x = W - 240; x < W; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, H * 0.76 + 44);
    ctx.lineTo(x + 9, H * 0.76 + 44);
    ctx.lineTo(x + 28, H * 0.76);
    ctx.lineTo(x + 19, H * 0.76);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * DT-02 Heavy Rail Turret dark armored plinth faceplate texture (vent louvers + white slash hazard graphics).
 */
export function createDT02PlinthFaceTexture(variant: 'vent' | 'rear'): THREE.CanvasTexture {
  const key = `marathon_dt02_plinth_${variant}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#37414e');
  grad.addColorStop(0.55, '#2b333f');
  grad.addColorStop(1, '#202731');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, W - 12, H - 12);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 7) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.78)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(26, 26);
  drawPlus(W - 26, 26);
  drawPlus(26, H - 26);
  drawPlus(W - 26, H - 26);

  // Top diagonal white hazard chevron strip
  ctx.save();
  ctx.beginPath();
  ctx.rect(W * 0.34, 18, W * 0.32, 22);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  for (let x = W * 0.28; x < W * 0.72; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 40);
    ctx.lineTo(x + 9, 40);
    ctx.lineTo(x + 21, 18);
    ctx.lineTo(x + 12, 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  if (variant === 'vent') {
    // Micro technical stencils flanking the recessed bio-teal capacitor vent bay
    ctx.fillStyle = 'rgba(236, 239, 242, 0.65)';
    ctx.font = '700 16px Consolas, "Courier New", monospace';
    ctx.fillText('HV-CAP // 28MW', 28, H - 46);
    drawMicroDotCluster(ctx, W - 82, H - 64, 5, 3, 9, 'rgba(21, 212, 182, 0.7)', 43);
  } else {
    // Flanking ordnance intake markings on rear plinth face
    ctx.fillStyle = 'rgba(236, 239, 242, 0.7)';
    ctx.font = '700 16px Consolas, "Courier New", monospace';
    ctx.fillText('RAIL FEED', 24, 96);
    ctx.fillText('IN-02 //', 24, 118);
    drawMicroDotCluster(ctx, W - 86, 86, 5, 4, 10, 'rgba(236, 239, 242, 0.55)', 51);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * RD-01 Tactical Radar Tower matte-carbon bunker faceplate ("RD-01 + CYBERACME // RECON" + Bio-Teal stripes/dot-grid).
 */
export function createRD01BunkerFaceTexture(): THREE.CanvasTexture {
  const key = 'marathon_rd01_bunker_face_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Matte dark-carbon bunker armor finish
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a323e');
  grad.addColorStop(0.55, '#202731');
  grad.addColorStop(1, '#181e26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Corner "+" registration crosshairs (Page 4 Graphic & Surface Language)
  const drawPlus = (px: number, py: number, r = 9) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(32, 32, 8);
  drawPlus(W - 32, 32, 8);
  drawPlus(32, H - 32, 8);
  drawPlus(W - 32, H - 32, 8);

  // Oversized stark chalk-white "RD-01"
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 112px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RD-01', W * 0.5, H * 0.42);

  // Monospace corporate sub-label "+ CYBERACME // RECON"
  ctx.fillStyle = 'rgba(236, 239, 242, 0.86)';
  ctx.font = '700 24px Consolas, "Courier New", monospace';
  ctx.fillText('+ CYBERACME // RECON', W * 0.5, H * 0.66);
  ctx.textAlign = 'left';

  // Crisp diagonal Bio-Teal (#15d4b6) slash stripes at bottom-left
  ctx.save();
  ctx.beginPath();
  ctx.rect(68, H - 64, 152, 34);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.bioTeal;
  for (let x = 20; x < 260; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, H - 30);
    ctx.lineTo(x + 11, H - 30);
    ctx.lineTo(x + 28, H - 64);
    ctx.lineTo(x + 17, H - 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Micro Bio-Teal & chalk dot-matrix telemetry glyph at bottom-right
  drawMicroDotCluster(ctx, W - 126, H - 64, 6, 3, 11, MARATHON_PALETTE.bioTeal, 67);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * UF-01 Unit Fabricator Bay sloped armored hangar side wall texture
 * (matte gunmetal-slate, dual Acid-Lime diagonal hazard bands, bold chalk-white "UF-01 + TRAXUS // ROBOTICS").
 */
export function createUF01SideWallTexture(): THREE.CanvasTexture {
  const key = 'marathon_uf01_side_wall_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Matte gunmetal-slate brutalist hangar siding
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#505b69');
  grad.addColorStop(0.55, '#424c59');
  grad.addColorStop(1, '#323b46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Crisp modular armor panel seams
  ctx.strokeStyle = 'rgba(18, 23, 30, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.beginPath();
  ctx.moveTo(W * 0.68, 8);
  ctx.lineTo(W * 0.68, H - 8);
  ctx.moveTo(8, H - 72);
  ctx.lineTo(W - 8, H - 72);
  ctx.stroke();

  // Helper for crisp Acid-Lime diagonal hazard stripe bands (Page 5 Hero & Side Elevation)
  const drawLimeBand = (bx: number, by: number, bw: number, bh: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    ctx.fillStyle = MARATHON_PALETTE.acidLime;
    for (let x = bx - bh * 2; x < bx + bw + bh * 2; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, by + bh);
      ctx.lineTo(x + 15, by + bh);
      ctx.lineTo(x + 15 + bh * 0.65, by);
      ctx.lineTo(x + bh * 0.65, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  // Top Acid-Lime hazard stripe band & bottom Acid-Lime hazard stripe band
  drawLimeBand(64, 42, 620, 48);
  drawLimeBand(64, H - 134, 620, 46);

  // Oversized stark chalk-white Swiss stencil "UF-01"
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 158px "Segoe UI", "Arial Black", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('UF-01', 64, 206);

  // Monospace corporate sub-label "+ TRAXUS // ROBOTICS"
  ctx.fillStyle = 'rgba(236, 239, 242, 0.9)';
  ctx.font = '800 34px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // ROBOTICS', 72, 314);

  // Twin "+" registration crosshairs in upper-right bay + technical dot-matrix & footer stencil
  const drawPlus = (px: number, py: number, r = 14) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 2.5, r * 2, 5);
    ctx.fillRect(px - 2.5, py - r, 5, r * 2);
  };
  drawPlus(792, 110, 14);
  drawPlus(892, 110, 14);
  drawMicroDotCluster(ctx, 780, 210, 7, 5, 16, 'rgba(236, 239, 242, 0.5)', 83);

  ctx.fillStyle = 'rgba(236, 239, 242, 0.72)';
  ctx.font = '700 22px Consolas, "Courier New", monospace';
  ctx.fillText('+ UNIT FABRICATOR BAY // UF-01', 72, H - 36);
  ctx.fillText('TRAXUS AUTONOMOUS SYSTEMS', 668, H - 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * HT-155 Heavy Artillery Battery matte-carbon turret cheek graphic plaque
 * ("HT-155 + MIDA // BALLISTICS" + Signal Orange diagonal hazard stripes + registration crosshairs).
 */
export function createHT155TurretPlateTexture(): THREE.CanvasTexture {
  const key = 'marathon_ht155_turret_plate_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Deep matte-carbon armored side panel
  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, W - 12, H - 12);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 8) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(26, 26);
  drawPlus(W - 26, 26);
  drawPlus(26, H - 26);
  drawPlus(W - 26, H - 26);

  // Crisp bold chalk-white "HT-155" stencil
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 92px "Segoe UI", "Arial Black", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('HT-155', 28, 108);

  // Monospace corporate sub-labels (Page 6 Graphic, Branding & Surface Language)
  ctx.fillStyle = 'rgba(236, 239, 242, 0.88)';
  ctx.font = '700 20px Consolas, "Courier New", monospace';
  ctx.fillText('+ MIDA // BALLISTICS', 32, 174);
  ctx.fillStyle = 'rgba(236, 239, 242, 0.65)';
  ctx.font = '700 17px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // COLONY MACHINERY', 32, 202);

  // Bold Signal-Orange (#f97316) vertical diagonal hazard stripe column on right flank
  ctx.save();
  ctx.beginPath();
  ctx.rect(W - 118, 34, 78, H - 68);
  ctx.clip();
  ctx.fillStyle = '#f97316';
  for (let y = -100; y < H + 120; y += 26) {
    ctx.beginPath();
    ctx.moveTo(W - 130, y + 48);
    ctx.lineTo(W - 20, y);
    ctx.lineTo(W - 20, y + 13);
    ctx.lineTo(W - 130, y + 61);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * MS-01 Strategic Missile Silo bunker wall graphic plaque (side / rear)
 * Matte-carbon armored slab with crimson diagonal hazard frieze, vertical/horizontal "MS-01" & "+ MIDA // STRATEGIC".
 */
export function createMS01WallTexture(variant: 'side' | 'rear'): THREE.CanvasTexture {
  const key = `marathon_ms01_wall_${variant}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark matte-carbon armored silo wall
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a313b');
  grad.addColorStop(0.6, '#212730');
  grad.addColorStop(1, '#1a1f27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical bunker panel seams
  ctx.strokeStyle = 'rgba(236, 239, 242, 0.1)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.beginPath();
  ctx.moveTo(W * 0.28, 8);
  ctx.lineTo(W * 0.28, H - 8);
  ctx.stroke();

  // Top Signal-Crimson (#e62e4d) diagonal hazard stripe frieze (Page 7 Front/Side/Rear!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(18, 22, W - 36, 36);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.crimson;
  for (let x = -60; x < W + 80; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 58);
    ctx.lineTo(x + 12, 58);
    ctx.lineTo(x + 30, 22);
    ctx.lineTo(x + 18, 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const drawPlus = (px: number, py: number, r = 9) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(40, 86, 8);
  drawPlus(W - 40, 86, 8);
  drawPlus(40, H - 36, 8);
  drawPlus(W - 40, H - 36, 8);

  if (variant === 'side') {
    // Rotated vertical oversized stark white "MS-01" on left bunker pier (Page 7 Perspective & Side!)
    ctx.save();
    ctx.translate(82, H * 0.56);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
    ctx.font = '900 84px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MS-01', 0, 0);
    ctx.restore();

    // Right-bay corporate stencil "+ MIDA // STRATEGIC" & technical metadata
    ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
    ctx.font = '800 28px Consolas, "Courier New", monospace';
    ctx.fillText('+ MIDA // STRATEGIC', 176, 136);

    ctx.fillStyle = 'rgba(236, 239, 242, 0.72)';
    ctx.font = '700 20px Consolas, "Courier New", monospace';
    ctx.fillText('WARHEAD SECTION', 268, 184);
    ctx.fillText('ACCESS POINT // 01', 268, 256);
    ctx.fillText('FUEL TRANSFER', 268, 372);

    // Bold geometric bracket glyph [ ] on mid-left panel
    ctx.strokeStyle = MARATHON_PALETTE.chalkWhite;
    ctx.lineWidth = 7;
    ctx.strokeRect(188, 224, 34, 62);
    ctx.fillStyle = '#212730';
    ctx.fillRect(198, 218, 14, 74);

    drawMicroDotCluster(ctx, 184, 340, 5, 4, 12, 'rgba(236, 239, 242, 0.5)', 97);
  } else {
    // Rear upper fascia above the 3 orange chutes + teal pipe manifold
    ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
    ctx.font = '900 34px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('+ MIDA // STRATEGIC', W * 0.5, 134);
    ctx.fillStyle = 'rgba(236, 239, 242, 0.65)';
    ctx.font = '700 20px Consolas, "Courier New", monospace';
    ctx.fillText('SILO MS-01 // ORDNANCE & PROPELLANT FEED', W * 0.5, 182);
    ctx.textAlign = 'left';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * CIWS-01 Point-Defense Interceptor matte-carbon pedestal base panel texture
 * ("+ CYBERACME // AIR-DEFENSE", bold "CIWS-01", corner targeting brackets)
 * or native UESC-PD Cobalt-Slate / Signal-Crimson variant when isUesc === true.
 */
export function createCIWS01BaseFaceTexture(isUesc = false): THREE.CanvasTexture {
  const key = isUesc ? 'marathon_ciws01_base_face_v2_uesc' : 'marathon_ciws01_base_face_v2_ally';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 224;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (isUesc) {
    grad.addColorStop(0, '#1e2d4d');
    grad.addColorStop(0.55, '#17233b');
    grad.addColorStop(1, '#11192b');
  } else {
    grad.addColorStop(0, '#2a323e');
    grad.addColorStop(0.55, '#1f2630');
    grad.addColorStop(1, '#161b23');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle top bevel highlight & technical corner registration L-brackets
  ctx.strokeStyle = isUesc ? 'rgba(230, 46, 77, 0.72)' : 'rgba(236, 239, 242, 0.36)';
  ctx.lineWidth = 3;
  const bLen = 18;
  // Top-left
  ctx.beginPath(); ctx.moveTo(22, 22 + bLen); ctx.lineTo(22, 22); ctx.lineTo(22 + bLen, 22); ctx.stroke();
  // Top-right
  ctx.beginPath(); ctx.moveTo(W - 22 - bLen, 22); ctx.lineTo(W - 22, 22); ctx.lineTo(W - 22, 22 + bLen); ctx.stroke();
  // Bottom-left
  ctx.beginPath(); ctx.moveTo(22, H - 22 - bLen); ctx.lineTo(22, H - 22); ctx.lineTo(22 + bLen, H - 22); ctx.stroke();
  // Bottom-right
  ctx.beginPath(); ctx.moveTo(W - 22 - bLen, H - 22); ctx.lineTo(W - 22, H - 22); ctx.lineTo(W - 22, H - 22 - bLen); ctx.stroke();

  // Corporate monospace sub-label cleanly separated on left
  ctx.fillStyle = 'rgba(236, 239, 242, 0.82)';
  ctx.font = '700 16px Consolas, "Courier New", monospace';
  ctx.fillText(isUesc ? '+ UESC // IADS' : '+ CYBERACME', 38, 74);
  ctx.fillStyle = isUesc ? 'rgba(255, 77, 121, 0.78)' : 'rgba(236, 239, 242, 0.56)';
  ctx.font = '700 14px Consolas, "Courier New", monospace';
  ctx.fillText('  AIR-DEFENSE', 38, 96);

  // Small "+" registration crosshair
  ctx.fillStyle = isUesc ? '#e62e4d' : MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(42, 122, 12, 2.5);
  ctx.fillRect(46.75, 117.25, 2.5, 12);

  // Bold stark chalk-white unit stencil cleanly right-aligned with generous gap
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 54px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(isUesc ? 'UESC-PD' : 'CIWS-01', W - 36, 92);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * CIWS-01 glossy chalk-white Phalanx radome ceramic wrap texture (or UESC Cobalt IADS variant when isUesc === true).
 */
export function createCIWS01RadomeTexture(isUesc = false): THREE.CanvasTexture {
  const key = isUesc ? 'marathon_ciws01_radome_v2_uesc' : 'marathon_ciws01_radome_v2_ally';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isUesc ? '#1e3a7a' : MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, W, H);

  // Crisp subtle vertical ceramic fairing seams
  ctx.strokeStyle = isUesc ? 'rgba(15, 23, 42, 0.35)' : 'rgba(30, 38, 48, 0.16)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= W; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Two symmetric subtle corporate radar telemetry badges around the radome cylinder
  for (const cx of [128, 384]) {
    ctx.strokeStyle = isUesc ? 'rgba(236, 239, 242, 0.55)' : 'rgba(30, 38, 48, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 48, 64); ctx.lineTo(cx - 48, 52); ctx.lineTo(cx - 36, 52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 36, 52); ctx.lineTo(cx + 48, 52); ctx.lineTo(cx + 48, 64); ctx.stroke();
    ctx.fillStyle = isUesc ? '#f1f5f9' : '#252e3a';
    ctx.font = '800 18px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isUesc ? 'UESC // IADS' : 'CYBERACME', cx, 148);
    ctx.fillStyle = isUesc ? '#ff6b8a' : '#475569';
    ctx.font = '700 15px Consolas, "Courier New", monospace';
    ctx.fillText(isUesc ? 'INTERCEPT-01' : 'CIWS-01 // TRACK', cx, 172);
    ctx.textAlign = 'left';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SB-05 Siege Breacher Walker glossy chalk-white chestplate texture ("SB-05 + TRAXUS // SIEGE BREACHER")
 * or UESC-05 Siege Enforcer tactical alloy variant when isFriendly === false.
 */
export function createSB05ChestTexture(isFriendly = true): THREE.CanvasTexture {
  const key = isFriendly ? 'marathon_sb05_chest_v2_ally' : 'marathon_sb05_chest_v2_uesc';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (isFriendly) {
    grad.addColorStop(0, '#f4f7fa');
    grad.addColorStop(0.7, '#e6ebf0');
    grad.addColorStop(1, '#cfd8e0');
  } else {
    grad.addColorStop(0, '#d0d8e2');
    grad.addColorStop(0.7, '#bcc6d4');
    grad.addColorStop(1, '#a8b4c4');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle armor panel bevel frame
  ctx.strokeStyle = 'rgba(26, 32, 41, 0.24)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Corner tactical indicator pips
  ctx.fillStyle = isFriendly ? MARATHON_PALETTE.acidLime : '#e62e4d';
  ctx.fillRect(36, 36, 42, 14);
  ctx.fillRect(W - 78, 36, 42, 14);

  // Bold matte-black unit stencil
  ctx.fillStyle = '#151b23';
  ctx.font = isFriendly ? '900 116px "Segoe UI", "Arial Black", sans-serif' : '900 94px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isFriendly ? 'SB-05' : 'UESC-05', W * 0.5, H * 0.44);

  // Corporate monospace sub-label
  ctx.fillStyle = '#2c3745';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.fillText(isFriendly ? '+ TRAXUS // SIEGE BREACHER' : '+ UESC // SIEGE ENFORCER', W * 0.5, H * 0.67);
  ctx.textAlign = 'left';

  // Bold lower breastplate accent band
  ctx.fillStyle = isFriendly ? '#f97316' : '#e62e4d';
  ctx.fillRect(58, H - 62, W - 116, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SB-05 Siege Breacher Walker shoulder pauldron outer plaque texture ("SB-05" or "UESC" white stencil).
 */
export function createSB05PauldronTexture(isFriendly = true): THREE.CanvasTexture {
  const key = isFriendly ? 'marathon_sb05_pauldron_v2_ally' : 'marathon_sb05_pauldron_v2_uesc';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 384;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (isFriendly) {
    grad.addColorStop(0, '#ff8528');
    grad.addColorStop(0.6, '#f97316');
    grad.addColorStop(1, '#d95b0b');
  } else {
    grad.addColorStop(0, '#ef3354');
    grad.addColorStop(0.6, '#e62e4d');
    grad.addColorStop(1, '#b51534');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(20, 24, 31, 0.32)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Subtle top registration bar
  ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
  ctx.fillRect(28, 28, 56, 8);
  ctx.fillRect(W - 84, 28, 56, 8);

  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 94px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isFriendly ? 'SB-05' : 'UESC', W * 0.5, H * 0.54);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SB-05 Ballistic Breacher Riot Shield face texture (Chalk-White upper blast cap + diagonal Signal-Orange hazard stripes,
 * or Cobalt Ultramarine + Signal-Crimson UESC Enforcer variant when isFriendly === false).
 */
export function createSB05ShieldTexture(isFriendly = true): THREE.CanvasTexture {
  const key = isFriendly ? 'marathon_sb05_shield_v2_ally' : 'marathon_sb05_shield_v2_uesc';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark matte-carbon ballistic base
  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, W, H);

  // Upper blast slab (Chalk-White for Player SB-05, Cobalt Ultramarine for UESC-05)
  ctx.fillStyle = isFriendly ? MARATHON_PALETTE.chalkWhite : '#1b3578';
  ctx.fillRect(14, 18, W - 28, 178);

  const upperInk = isFriendly ? '#1a2029' : '#f4f7fa';
  // "+" registration crosshairs & stencil on upper slab
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = upperInk;
    ctx.fillRect(px - 8, py - 2, 16, 4);
    ctx.fillRect(px - 2, py - 8, 4, 16);
  };
  drawPlus(38, 44);
  drawPlus(W - 38, 44);

  ctx.fillStyle = upperInk;
  ctx.font = isFriendly ? '900 40px "Segoe UI", "Arial Black", sans-serif' : '900 34px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(isFriendly ? 'SB-05' : 'UESC-05', W * 0.5, 118);
  ctx.font = '800 15px Consolas, "Courier New", monospace';
  ctx.fillText(isFriendly ? '+ TRAXUS // BREACHER' : '+ UESC // ENFORCER', W * 0.5, 162);
  ctx.textAlign = 'left';

  // Lower bold diagonal demolition hazard stripes (Signal-Orange for Player, Signal-Crimson for UESC)
  ctx.save();
  ctx.beginPath();
  ctx.rect(14, 212, W - 28, H - 230);
  ctx.clip();
  ctx.fillStyle = '#171c24';
  ctx.fillRect(14, 212, W - 28, H - 230);
  ctx.fillStyle = isFriendly ? '#f97316' : '#e62e4d';
  for (let y = 120; y < H + 260; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y + 72);
    ctx.lineTo(W, y);
    ctx.lineTo(W, y + 22);
    ctx.lineTo(0, y + 94);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#11161d';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SB-05 Armored Knee Guard hazard-stripe plate texture (matte-carbon + Signal-Orange or UESC Signal-Crimson diagonal bars).
 */
export function createSB05HazardKneeTexture(isFriendly = true): THREE.CanvasTexture {
  const key = isFriendly ? 'marathon_sb05_knee_v2_ally' : 'marathon_sb05_knee_v2_uesc';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 128;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181e26';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = isFriendly ? '#f97316' : '#e62e4d';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, H);
    ctx.lineTo(i + 16, H);
    ctx.lineTo(i + 16 + 70, 0);
    ctx.lineTo(i + 70, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#11161d';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * AM-08 Compiler Apex Mech precision glossy chalk-white ceramic chest cuirass texture
 * (or UESC-08 Colossus Mech cobalt/crimson tactical alloy variant when isFriendly === false).
 */
export function createAM08ChestTexture(isFriendly = true): THREE.CanvasTexture {
  const key = isFriendly ? 'marathon_am08_chest_v2_ally' : 'marathon_am08_chest_v2_uesc';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  if (isFriendly) {
    grad.addColorStop(0, '#f5f8fb');
    grad.addColorStop(0.65, '#e8edf2');
    grad.addColorStop(1, '#d3dce4');
  } else {
    grad.addColorStop(0, '#ced7e2');
    grad.addColorStop(0.65, '#b6c2d0');
    grad.addColorStop(1, '#9aa7b8');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Dark Cobalt Ultramarine upper V-chevron band for UESC-08 Colossus
  if (!isFriendly) {
    ctx.fillStyle = '#1b3578';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, 56);
    ctx.lineTo(W * 0.5, 122);
    ctx.lineTo(0, 56);
    ctx.closePath();
    ctx.fill();
  }

  // Sleek aerodynamic V-chevron armor seams
  ctx.strokeStyle = isFriendly ? 'rgba(22, 29, 38, 0.28)' : 'rgba(15, 22, 34, 0.42)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(16, 52);
  ctx.lineTo(W * 0.5, 122);
  ctx.lineTo(W - 16, 52);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(42, H - 72);
  ctx.lineTo(W * 0.5, H - 24);
  ctx.lineTo(W - 42, H - 72);
  ctx.stroke();

  // Precision telemetry ticks on collar
  ctx.fillStyle = isFriendly ? MARATHON_PALETTE.acidLime : '#e62e4d';
  ctx.fillRect(48, 22, 58, 12);
  ctx.fillRect(W - 106, 22, 58, 12);

  // Bold corporate chassis stencil
  ctx.fillStyle = '#141b26';
  ctx.font = isFriendly ? '900 72px "Segoe UI", "Arial Black", sans-serif' : '900 66px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isFriendly ? 'AM-08' : 'UESC-08', W * 0.5, 198);
  ctx.fillStyle = '#2d3b4e';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.fillText(isFriendly ? '+ COMPILER // APEX' : '+ UESC // COLOSSUS', W * 0.5, 250);
  ctx.textAlign = 'left';

  // Crisp sternum indicator dash
  ctx.fillStyle = isFriendly ? MARATHON_PALETTE.bioTeal : '#e62e4d';
  ctx.fillRect(W * 0.5 - 42, 286, 84, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SK-01 Recon Skitter Drone glossy chalk-white dorsal carapace texture
 * (bold matte-black "SK-01", "+ TRAXUS // RECON" side stencils, Acid-Lime front hazard stripes, "+" marks).
 */
export function createSK01CarapaceTexture(): THREE.CanvasTexture {
  const key = 'marathon_sk01_carapace_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Glossy stark chalk-white carapace base
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#f4f7fa');
  grad.addColorStop(0.7, '#e8edf2');
  grad.addColorStop(1, '#d6dfe7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric carapace armor panel seam lines (Page 11 Top View)
  ctx.strokeStyle = 'rgba(24, 30, 39, 0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.beginPath();
  ctx.moveTo(96, 18);
  ctx.lineTo(96, H - 18);
  ctx.moveTo(W - 96, 18);
  ctx.lineTo(W - 96, H - 18);
  ctx.stroke();

  // Registration "+" crosshairs
  const drawPlus = (px: number, py: number, r = 8) => {
    ctx.fillStyle = '#1a2029';
    ctx.fillRect(px - r, py - 2, r * 2, 4);
    ctx.fillRect(px - 2, py - r, 4, r * 2);
  };
  drawPlus(128, 86);
  drawPlus(W - 128, 86);
  drawPlus(128, H - 86);
  drawPlus(W - 128, H - 86);

  // Bold matte-black "SK-01" centered cleanly across the dorsal carapace
  ctx.fillStyle = '#151b23';
  ctx.font = '900 104px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SK-01', W * 0.5, H * 0.48);
  ctx.textAlign = 'left';

  // Flanking rotated "+ TRAXUS // RECON" corporate labels along left & right wings
  ctx.save();
  ctx.translate(56, H * 0.5);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#252e3a';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('+ TRAXUS // RECON', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(W - 56, H * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#252e3a';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('+ TRAXUS // RECON', 0, 0);
  ctx.restore();

  // Crisp Acid-Lime (#b8e617) diagonal hazard stripe patches on front nose brow & cheeks (Page 11!)
  const drawLimePatch = (bx: number, by: number, bw: number, bh: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    ctx.fillStyle = MARATHON_PALETTE.acidLime;
    for (let x = bx - bh; x < bx + bw + bh; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, by + bh);
      ctx.lineTo(x + 11, by + bh);
      ctx.lineTo(x + 11 + bh * 0.6, by);
      ctx.lineTo(x + bh * 0.6, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
  drawLimePatch(W * 0.5 - 64, H - 72, 128, 36);
  drawLimePatch(28, H - 154, 48, 86);
  drawLimePatch(W - 76, H - 154, 48, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * FG-02 ForgeGuard Strider glossy chalk-white tactical breastplate texture
 * ("FG-02 + FORGEGUARD // STRIDER", Acid-Lime shoulder strap tabs, subtle "+" registration marks).
 */
export function createFG02ChestTexture(): THREE.CanvasTexture {
  const key = 'marathon_fg02_chest_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#f5f8fb');
  grad.addColorStop(0.68, '#e8edf2');
  grad.addColorStop(1, '#d3dce4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle tactical ceramic seam lines
  ctx.strokeStyle = 'rgba(24, 30, 39, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Twin Acid-Lime tactical shoulder-strap tabs & Bio-Teal center collar pip
  ctx.fillStyle = MARATHON_PALETTE.acidLime;
  ctx.fillRect(42, 26, 62, 16);
  ctx.fillRect(W - 104, 26, 62, 16);
  ctx.fillStyle = MARATHON_PALETTE.bioTeal;
  ctx.fillRect(W * 0.5 - 28, H - 46, 56, 12);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(px - 7, py - 1.5, 14, 3);
    ctx.fillRect(px - 1.5, py - 7, 3, 14);
  };
  drawPlus(42, 92);
  drawPlus(W - 42, 92);

  // Bold matte-black "FG-02" chest stencil
  ctx.fillStyle = '#161c24';
  ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FG-02', W * 0.5, H * 0.45);

  ctx.fillStyle = '#2d3745';
  ctx.font = '800 22px Consolas, "Courier New", monospace';
  ctx.fillText('+ FORGEGUARD // STRIDER', W * 0.5, H * 0.69);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * HQ-07 UESC Sector 07 Command Core towering corner pillar graphic wrap
 * (strictly hostile deep navy-carbon, stark white "UESC // SECTOR 07 CORE", vertical "HQ-07", Signal Crimson hazard slashes).
 */
export function createHQ07PillarTexture(): THREE.CanvasTexture {
  const key = 'marathon_hq07_pillar_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Hostile deep UESC navy-carbon armor slab
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#243045');
  grad.addColorStop(0.5, '#1b2435');
  grad.addColorStop(1, '#141b28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 9) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(34, 42);
  drawPlus(W - 34, 42);
  drawPlus(34, H - 42);
  drawPlus(W - 34, H - 42);

  // Upper hostile UESC corporate code block
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 44px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UESC', W * 0.5, 168);
  ctx.fillStyle = 'rgba(236, 239, 242, 0.78)';
  ctx.font = '700 20px Consolas, "Courier New", monospace';
  ctx.fillText('// SECTOR', W * 0.5, 206);
  ctx.fillText('07 CORE', W * 0.5, 232);

  // Oversized rotated vertical stark white "HQ-07" stencil running down the monolith pier (Page 13!)
  ctx.save();
  ctx.translate(W * 0.5, H * 0.54);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HQ-07', 0, 0);
  ctx.restore();

  // Bold Signal-Crimson (#e62e4d) diagonal hazard stripe block below HQ-07
  ctx.save();
  ctx.beginPath();
  ctx.rect(34, H - 248, W - 68, 134);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.crimson;
  for (let y = H - 340; y < H; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y + 66);
    ctx.lineTo(W, y);
    ctx.lineTo(W, y + 18);
    ctx.lineTo(0, y + 84);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * HQ-07 upper crown beam fascia ("+ UESC // SECTOR 07 COMMAND").
 */
export function createHQ07CrownBeamTexture(): THREE.CanvasTexture {
  const key = 'marathon_hq07_crown_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d2739';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = MARATHON_PALETTE.crimson;
  ctx.fillRect(16, 12, W - 32, 10);
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 46px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('UESC', W * 0.5, 74);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * PR-07 UESC Power Relay hostile navy-carbon transformer base faceplate
 * (bold stark white "PR-07", "+ UESC // GRID RELAY", corner "+" marks, Signal Crimson diagonal hazard band).
 */
export function createPR07BaseFaceTexture(): THREE.CanvasTexture {
  const key = 'marathon_pr07_base_face_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 288;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Hostile UESC deep navy-carbon armor coat
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#263246');
  grad.addColorStop(0.6, '#1c2536');
  grad.addColorStop(1, '#141b28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 8) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(28, 30);
  drawPlus(W - 28, 30);
  drawPlus(28, H - 30);
  drawPlus(W - 28, H - 30);

  // Monospace corporate sub-label above PR-07
  ctx.fillStyle = 'rgba(236, 239, 242, 0.82)';
  ctx.font = '700 22px Consolas, "Courier New", monospace';
  ctx.fillText('+ UESC // GRID RELAY', 54, 62);

  // Bold oversized stark white "PR-07"
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 108px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PR-07', W * 0.5, H * 0.52);
  ctx.textAlign = 'left';

  // Crisp Signal-Crimson (#e62e4d) diagonal hazard stripe band along bottom border (Page 14!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(52, H - 56, W - 104, 30);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.crimson;
  for (let x = 0; x < W + 60; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, H - 26);
    ctx.lineTo(x + 13, H - 26);
    ctx.lineTo(x + 30, H - 56);
    ctx.lineTo(x + 17, H - 56);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * EX-07 UESC Forward Node Extractor sloped navy-carbon upper armor skirt faceplate
 * (bold stark white "EX-07", "UESC // SEIZURE RIG", corner "+" marks, Signal Crimson 45° hazard flanks).
 */
export function createEX07SkirtTexture(variant: 'front' | 'stripes'): THREE.CanvasTexture {
  const key = `marathon_ex07_skirt_${variant}_v1`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 224;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a374d');
  grad.addColorStop(0.55, '#1f2a3d');
  grad.addColorStop(1, '#161f2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, W - 12, H - 12);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 8) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.85)';
    ctx.fillRect(px - r, py - 1.5, r * 2, 3);
    ctx.fillRect(px - 1.5, py - r, 3, r * 2);
  };
  drawPlus(26, 28);
  drawPlus(W - 26, 28);

  if (variant === 'front') {
    // Crisp Signal-Crimson 45° diagonal hazard slash flanks on far left & far right edges
    const drawCrimsonEdge = (bx: number, bw: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, 118, bw, 76);
      ctx.clip();
      ctx.fillStyle = MARATHON_PALETTE.crimson;
      for (let x = bx - 90; x < bx + bw + 90; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, 194);
        ctx.lineTo(x + 13, 194);
        ctx.lineTo(x + 13 + 46, 118);
        ctx.lineTo(x + 46, 118);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    drawCrimsonEdge(14, 72);
    drawCrimsonEdge(W - 86, 72);

    // Bold stark white "EX-07" + "UESC // SEIZURE RIG" centered (Page 15!)
    ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
    ctx.font = '900 84px "Segoe UI", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EX-07', W * 0.5, 96);

    ctx.fillStyle = 'rgba(236, 239, 242, 0.86)';
    ctx.font = '800 22px Consolas, "Courier New", monospace';
    ctx.fillText('UESC // SEIZURE RIG', W * 0.5, 162);
    ctx.textAlign = 'left';
  } else {
    // Full-width Signal-Crimson diagonal hazard stripe band for rear/side beveled skirts (Page 15 Back View!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, 92, W - 36, 86);
    ctx.clip();
    ctx.fillStyle = MARATHON_PALETTE.crimson;
    for (let x = -120; x < W + 120; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 178);
      ctx.lineTo(x + 16, 178);
      ctx.lineTo(x + 16 + 56, 92);
      ctx.lineTo(x + 56, 92);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SLV-50 50% Salvage Recovery Crate front/rear glossy chalk-white inset plaque
 * ("SLV-50 + TRAXUS // 50% RECOVERY", corner "+" marks, Signal Orange diagonal hazard footer).
 */
export function createSLV50FrontTexture(): THREE.CanvasTexture {
  const key = 'marathon_slv50_front_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#f4f7fa');
  grad.addColorStop(0.75, '#e8edf2');
  grad.addColorStop(1, '#d6dfe7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle corner "+" registration marks
  const drawPlus = (px: number, py: number, r = 9) => {
    ctx.fillStyle = '#181e27';
    ctx.fillRect(px - r, py - 2, r * 2, 4);
    ctx.fillRect(px - 2, py - r, 4, r * 2);
  };
  drawPlus(32, 36);
  drawPlus(W - 32, 36);
  drawPlus(32, H - 96);
  drawPlus(W - 32, H - 96);

  // Bold matte-black "SLV-50" stencil
  ctx.fillStyle = '#141922';
  ctx.font = '900 112px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SLV-50', W * 0.5, 148);

  // Corporate monospace sub-label "+ TRAXUS // 50% RECOVERY"
  ctx.fillStyle = '#26303d';
  ctx.font = '800 24px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // 50% RECOVERY', W * 0.5, 224);
  ctx.textAlign = 'left';

  // Micro QR/dot-matrix recovery tag at bottom-right above hazard bar
  drawMicroDotCluster(ctx, W - 98, H - 122, 5, 3, 9, '#1a2029', 101);

  // Bold Signal-Orange (#f97316) & black diagonal hazard stripe footer band (Page 16!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, H - 64, W, 64);
  ctx.clip();
  ctx.fillStyle = '#151a22';
  ctx.fillRect(0, H - 64, W, 64);
  ctx.fillStyle = '#f97316';
  for (let x = -80; x < W + 80; x += 38) {
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.lineTo(x + 19, H);
    ctx.lineTo(x + 19 + 44, H - 64);
    ctx.lineTo(x + 44, H - 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SLV-50 side panel texture (vibrant Signal Orange recessed core framed by crisp Chalk-White vertical trim rails).
 */
export function createSLV50SideTexture(): THREE.CanvasTexture {
  const key = 'marathon_slv50_side_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Chalk-white outer vertical border frame
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, W, H);

  // Vibrant Signal-Orange central panel field (Page 16 Side & Hero!)
  ctx.fillStyle = '#f97316';
  ctx.fillRect(28, 12, W - 56, H - 24);

  // Crisp corner "+" registration marks on white border rails
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = '#181e27';
    ctx.fillRect(px - 6, py - 1.5, 12, 3);
    ctx.fillRect(px - 1.5, py - 6, 3, 12);
  };
  drawPlus(14, 24);
  drawPlus(W - 14, 24);
  drawPlus(14, H - 24);
  drawPlus(W - 14, H - 24);

  // Subtle recessed dark seam trim inside orange panel
  ctx.strokeStyle = 'rgba(20, 25, 34, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 20, W - 72, H - 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SLV-50 matte-carbon top lid graphic deck ("SLV-50 + TRAXUS // 50% RECOVERY", "RELEASE HERE" Acid-Lime pointer).
 */
export function createSLV50TopTexture(): THREE.CanvasTexture {
  const key = 'marathon_slv50_top_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a313c');
  grad.addColorStop(0.5, '#202630');
  grad.addColorStop(1, '#181d25');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(236, 239, 242, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // Corner "+" registration marks
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = 'rgba(236, 239, 242, 0.78)';
    ctx.fillRect(px - 8, py - 1.5, 16, 3);
    ctx.fillRect(px - 1.5, py - 8, 3, 16);
  };
  drawPlus(44, 44);
  drawPlus(W - 44, 44);
  drawPlus(44, H - 44);
  drawPlus(W - 44, H - 44);

  // Stark chalk-white "SLV-50" near rear lid edge
  ctx.fillStyle = MARATHON_PALETTE.chalkWhite;
  ctx.font = '900 48px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SLV-50', W * 0.5, 72);
  ctx.fillStyle = 'rgba(236, 239, 242, 0.72)';
  ctx.font = '700 16px Consolas, "Courier New", monospace';
  ctx.fillText('+ TRAXUS // 50% RECOVERY', W * 0.5, 104);

  // Crisp Acid-Lime "RELEASE HERE" latch indicator near front edge (Page 16 Top View!)
  ctx.fillStyle = MARATHON_PALETTE.acidLime;
  ctx.font = '800 16px Consolas, "Courier New", monospace';
  ctx.fillText('RELEASE HERE', W * 0.5, H - 42);
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 12, H - 30);
  ctx.lineTo(W * 0.5 + 12, H - 30);
  ctx.lineTo(W * 0.5, H - 20);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}


/**
 * Generates high-contrast Marathon (2025) Graphic Realism top-surface decals for the
 * redesigned subterranean MS-01 Strategic Missile Silo twin sliding armored blast doors:
 * - 'left': Chalk-white slab with bold "MS-", diagonal black zebra stripes, corner "+" & dot-matrix glyph
 * - 'right': Chalk-white slab with bold "01", blazing Safety-Orange "M I D A / STRATEGIC" block, "+" & dots
 */
export function createMS01HatchDoorTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  const key = `ms01_hatch_door_v2_${side}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // Glossy Chalk-White monolithic Marathon hatch slab base
  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, H);

  // Subtle recessed architectural panel border seam
  ctx.strokeStyle = 'rgba(24, 28, 34, 0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // Crisp Swiss corner "+" registration crosshairs (outer corners only so paired doors frame symmetrically!)
  const drawCross = (cx: number, cy: number) => {
    ctx.fillStyle = '#181c22';
    ctx.fillRect(cx - 22, cy - 5, 44, 10);
    ctx.fillRect(cx - 5, cy - 22, 10, 44);
  };
  const crossX = side === 'left' ? 78 : W - 78;
  drawCross(crossX, 78);
  drawCross(crossX, H - 78);

  // Crisp technical dot-matrix cluster glyph near lower-left of each door slab
  const drawDotGrid = (ox: number, oy: number) => {
    ctx.fillStyle = '#181c22';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4 - Math.floor(r / 2); c++) {
        ctx.fillRect(ox + c * 15, oy + r * 15, 7, 7);
      }
    }
  };

  if (side === 'left') {
    // Huge bold "MS-" spanning upper half right up to center door seam
    ctx.fillStyle = '#181c22';
    ctx.font = '900 184px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('MS-', W - 18, H * 0.235);

    // Bold black-on-white diagonal zebra stripe band across middle (matching 03 // TOP-DOWN 1:1!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(22, H * 0.365, W - 44, H * 0.345);
    ctx.clip();
    ctx.fillStyle = '#eceff2';
    ctx.fillRect(22, H * 0.365, W - 44, H * 0.345);
    ctx.fillStyle = '#181c22';
    for (let sx = -H; sx < W + H; sx += 58) {
      ctx.beginPath();
      ctx.moveTo(sx, H * 0.72);
      ctx.lineTo(sx + 26, H * 0.72);
      ctx.lineTo(sx + 340, H * 0.36);
      ctx.lineTo(sx + 314, H * 0.36);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle crisp lower seam rule & dot-matrix glyph
    ctx.fillStyle = 'rgba(24, 28, 34, 0.16)';
    ctx.fillRect(22, H * 0.71, W - 44, 4);
    drawDotGrid(58, H * 0.765);
  } else {
    // Huge bold "01" continuing cleanly from the left door's "MS-" across the center seam
    ctx.fillStyle = '#181c22';
    ctx.font = '900 184px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('01', 26, H * 0.235);

    // Blazing Marathon Safety-Orange (#ff6a13) monolithic color-block stamped with M I D A // STRATEGIC!
    const bx = 22;
    const by = H * 0.365;
    const bw = W - 44;
    const bh = H * 0.345;
    ctx.fillStyle = '#ff6a13';
    ctx.fillRect(bx, by, bw, bh);

    // Subtle hairline inside orange panel
    ctx.fillStyle = 'rgba(24, 28, 34, 0.22)';
    ctx.fillRect(bx + 26, by + 118, bw - 52, 4);

    ctx.fillStyle = '#181c22';
    ctx.font = '900 72px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M I D A', W * 0.5, by + 64);

    ctx.font = '900 50px Consolas, "Courier New", monospace';
    ctx.fillText('STRATEGIC', W * 0.5, by + bh - 68);

    // Subtle tiny technical micro-text in orange center
    ctx.fillStyle = 'rgba(24, 28, 34, 0.65)';
    ctx.font = '700 18px Consolas, monospace';
    ctx.fillText('SUBTERRANEAN SILO // CLASS-A', W * 0.5, by + 158);

    drawDotGrid(58, H * 0.765);
  }

  // Subtle Marathon tactical seam wear (clean, high-craft satin finish)
  ctx.fillStyle = 'rgba(24, 28, 34, 0.08)';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillRect(0, H - 10, W, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the smooth pale-grey concrete sloped front blast apron ramp texture for MS-01,
 * bordered cleanly on its left, front, and right edges by bold diagonal Signal-Crimson & Acid-Lime
 * Marathon hazard chevrons (Concept Sheet 01/02/03).
 */
export function createMS01ChevronRampTexture(): THREE.CanvasTexture {
  const key = 'ms01_chevron_ramp_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // Smooth pale architectural concrete deck
  ctx.fillStyle = '#cfd5dc';
  ctx.fillRect(0, 0, W, H);

  // Subtle brushed concrete expansion joint lines
  ctx.fillStyle = 'rgba(40, 48, 58, 0.12)';
  ctx.fillRect(0, H * 0.35, W, 3);
  ctx.fillRect(0, H * 0.68, W, 3);

  // Bold Signal-Crimson (#e62e4d) + Acid-Lime (#b8e617) diagonal hazard stripes along left, right, and front (bottom) edges
  const drawChevronStrip = (x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = '#b8e617';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#e62e4d';
    const step = 36;
    for (let s = -Math.max(w, h) - 100; s < w + h + 100; s += step) {
      ctx.beginPath();
      ctx.moveTo(x + s, y + h);
      ctx.lineTo(x + s + step * 0.5, y + h);
      ctx.lineTo(x + s + step * 0.5 + h, y);
      ctx.lineTo(x + s + h, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  const borderW = 34;
  drawChevronStrip(0, 0, borderW, H); // Left ramp curb
  drawChevronStrip(W - borderW, 0, borderW, H); // Right ramp curb
  drawChevronStrip(0, 0, W, borderW + 14); // Front ground lip (canvas top = -Z front edge!)

  // Crisp inner dark hairline separating concrete from hazard border
  ctx.strokeStyle = 'rgba(24, 28, 34, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(borderW, borderW + 14, W - borderW * 2, H - borderW - 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the high-contrast Marathon (2025) subterranean launch shaft interior wrap texture
 * for the MS-01 Strategic Missile Silo (13.4m deep underground concrete & dark-steel tube):
 * - Upper throat: reinforced architectural slate-concrete panels + Signal-Crimson/Acid-Lime warning band
 * - Mid-shaft: vertical blast-baffle ribs, bolted concrete flange rings & crisp depth stencils (-02M .. -08M)
 * - Deep trench: baked cavernous vertical darkness graduating to faint crimson exhaust-sump underglow
 */
export function createMS01ShaftWallTexture(): THREE.CanvasTexture {
  const key = 'ms01_shaft_wall_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // Vertical cavernous depth shading gradient (top = rim y=+0.99m -> bottom = deep flame trench y=-12.4m)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, '#2a333f');
  baseGrad.addColorStop(0.14, '#1e252f');
  baseGrad.addColorStop(0.36, '#141922');
  baseGrad.addColorStop(0.65, '#0b0e14');
  baseGrad.addColorStop(0.92, '#05070b');
  baseGrad.addColorStop(1.0, '#13060a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // 16 vertical architectural concrete/steel blast-baffle wall panels with dark seam grooves
  const panelCount = 16;
  const panelW = W / panelCount;
  for (let i = 0; i < panelCount; i++) {
    const px = i * panelW;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(px + 2, 0, panelW - 4, H * 0.82);
    ctx.fillStyle = 'rgba(4, 6, 10, 0.72)';
    ctx.fillRect(px, 0, 4, H);
    // Subtle vertical recessed baffle channel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(px + panelW * 0.42, 42, panelW * 0.16, H * 0.85);
  }

  // Horizontal reinforced concrete expansion seams & dark structural rib bands every ~2m
  const ringYs = [0.09, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9];
  for (const ry of ringYs) {
    const y = Math.round(H * ry);
    ctx.fillStyle = 'rgba(3, 5, 8, 0.78)';
    ctx.fillRect(0, y - 6, W, 14);
    ctx.fillStyle = 'rgba(180, 198, 218, 0.09)';
    ctx.fillRect(0, y - 8, W, 2);
  }

  // Upper collar Signal-Crimson + Acid-Lime hazard stripe band right beneath the steel rim
  const bandY = 18;
  const bandH = 26;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, bandY, W, bandH);
  ctx.clip();
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, bandY, W, bandH);
  ctx.fillStyle = '#e62e4d';
  for (let sx = -bandH; sx < W + bandH; sx += 32) {
    ctx.beginPath();
    ctx.moveTo(sx, bandY + bandH);
    ctx.lineTo(sx + 14, bandY + bandH);
    ctx.lineTo(sx + 14 + bandH, bandY);
    ctx.lineTo(sx + bandH, bandY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(0, bandY + bandH, W, 4);

  // Crisp stenciled subterranean depth markers on 4 quadrants (-02M, -04M, -06M, -08M)
  const depthLabels: Array<{ fracY: number; text: string; alpha: number }> = [
    { fracY: 0.16, text: '-02M // SILO-01', alpha: 0.72 },
    { fracY: 0.3, text: '-04M // BLAST TUBE', alpha: 0.52 },
    { fracY: 0.44, text: '-06M // IGNITION', alpha: 0.36 },
    { fracY: 0.58, text: '-08M // TRENCH', alpha: 0.24 },
  ];
  ctx.font = 'bold 18px Consolas, monospace';
  ctx.textBaseline = 'middle';
  for (const dl of depthLabels) {
    const ly = Math.round(H * dl.fracY);
    for (let q = 0; q < 4; q++) {
      const lx = q * (W / 4) + 26;
      ctx.fillStyle = `rgba(236, 239, 242, ${dl.alpha})`;
      ctx.fillText(dl.text, lx, ly);
      ctx.fillStyle = `rgba(230, 46, 77, ${Math.min(0.9, dl.alpha + 0.18)})`;
      ctx.fillRect(lx - 14, ly - 4, 8, 8);
    }
  }

  // Soft cavernous darkness vignette reinforcing bottomless underground depth
  const depthFog = ctx.createLinearGradient(0, H * 0.52, 0, H);
  depthFog.addColorStop(0.0, 'rgba(3, 5, 8, 0.0)');
  depthFog.addColorStop(0.7, 'rgba(3, 5, 8, 0.72)');
  depthFog.addColorStop(1.0, 'rgba(18, 4, 8, 0.88)');
  ctx.fillStyle = depthFog;
  ctx.fillRect(0, H * 0.52, W, H * 0.48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}


/**
 * Generates the Marathon (2025) Graphic Realism cylindrical fuselage wrap texture for the
 * Friendly MIDA-01 / MS-01 Strategic Missile:
 * - Upper glossy Chalk-White band with recessed hatch seam, cyan telemetry slit, "+" marks & "MIDA"
 * - Middle blazing Acid-Lime (#b8e617) + bold black diagonal zebra hazard collar
 * - Lower matte Charcoal-Black booster with giant vertical "MS-01", "M I D A  0 1", MIDA crest & dot-matrix glyph
 */
export function createMidaMissileHullTexture(): THREE.CanvasTexture {
  const key = 'ms01_mida_missile_hull_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // 1. Upper Chalk-White stage (y = 0 .. 310)
  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, 315);

  // Subtle vertical panel seam lines & rectangular service hatches on Chalk-White stage
  ctx.strokeStyle = 'rgba(24, 28, 34, 0.22)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 2; i++) {
    const ox = i * 512;
    // Recessed rectangular telemetry hatch panel
    ctx.strokeRect(ox + 54, 48, 128, 224);
    ctx.fillStyle = 'rgba(24, 28, 34, 0.06)';
    ctx.fillRect(ox + 56, 50, 124, 220);

    // Glowing vertical Bio-Teal / Electric Cyan telemetry slit
    ctx.fillStyle = '#181c22';
    ctx.fillRect(ox + 266, 74, 22, 118);
    ctx.fillStyle = '#18d8c0';
    ctx.fillRect(ox + 271, 80, 12, 106);

    // Crisp "+" registration mark & bold "MIDA" label above the zebra band
    ctx.fillStyle = '#181c22';
    ctx.fillRect(ox + 372, 92, 20, 4);
    ctx.fillRect(ox + 380, 84, 4, 20);
    ctx.font = '900 44px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MIDA', ox + 392, 268);
  }

  // 2. Acid-Lime (#b8e617) + Bold Black Diagonal Zebra Interstage Collar (y = 315 .. 405)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 315, W, 90);
  ctx.clip();
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(0, 315, W, 90);
  ctx.fillStyle = '#16191e';
  const step = 46;
  for (let x = -120; x < W + 160; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 408);
    ctx.lineTo(x + 22, 408);
    ctx.lineTo(x + 76, 312);
    ctx.lineTo(x + 54, 312);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp black separator lines framing zebra band
  ctx.fillStyle = '#16191e';
  ctx.fillRect(0, 312, W, 6);
  ctx.fillRect(0, 402, W, 6);

  // 3. Lower Matte Charcoal-Black Booster Hull (y = 408 .. 975)
  ctx.fillStyle = '#16191e';
  ctx.fillRect(0, 408, W, H - 408);

  // Repeat crisp Swiss supergraphics on both sides (0° & 180°) so every camera angle reads boldly!
  for (let i = 0; i < 2; i++) {
    const ox = i * 512;

    // Giant vertical stark white "MS-01" reading bottom-to-top up the black booster
    ctx.save();
    ctx.translate(ox + 150, 685);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#eceff2';
    ctx.font = '900 108px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MS-01', 0, 0);
    ctx.restore();

    // Widely-spaced vertical stacked "M I D A  0 1" telemetry column
    const colChars = ['M', 'I', 'D', 'A', '', '0', '1'];
    ctx.fillStyle = '#d4dce4';
    ctx.font = '700 34px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    colChars.forEach((ch, idx) => {
      if (ch) ctx.fillText(ch, ox + 256, 466 + idx * 54);
    });

    // Geometric MIDA triangular chevron crest + "MIDA" + dot-matrix code block on right
    const mx = ox + 382;
    ctx.fillStyle = '#eceff2';
    ctx.beginPath();
    ctx.moveTo(mx - 34, 524);
    ctx.lineTo(mx - 12, 460);
    ctx.lineTo(mx, 496);
    ctx.lineTo(mx + 12, 460);
    ctx.lineTo(mx + 34, 524);
    ctx.lineTo(mx + 18, 524);
    ctx.lineTo(mx + 10, 494);
    ctx.lineTo(mx, 522);
    ctx.lineTo(mx - 10, 494);
    ctx.lineTo(mx - 18, 524);
    ctx.closePath();
    ctx.fill();

    ctx.font = '800 28px Consolas, monospace';
    ctx.fillText('MIDA', mx, 554);

    // Registration "+" crosshairs
    ctx.fillStyle = 'rgba(236, 239, 242, 0.8)';
    ctx.fillRect(mx - 10, 650, 20, 4);
    ctx.fillRect(mx - 2, 642, 4, 20);
    ctx.fillRect(ox + 68, 560, 18, 4);
    ctx.fillRect(ox + 75, 553, 4, 18);

    // Crisp dot-matrix tactical block
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r + c * 2) % 3 !== 0) {
          ctx.fillRect(mx - 24 + c * 14, 738 + r * 14, 8, 8);
        }
      }
    }
  }

  // 4. Lower Blazing Acid-Lime (#b8e617) Engine Skirt Ring (y = 974 .. 1024)
  ctx.fillStyle = '#b8e617';
  ctx.fillRect(0, 974, W, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the Marathon (2025) Graphic Realism cylindrical fuselage wrap texture for the
 * Hostile UESC Enemy Strategic Missile:
 * - Saturated Cobalt Ultramarine Blue (#1638d8) upper & mid fuselage with crisp white UESC emblem
 * - Glowing Signal-Crimson "DISPERSE ///" recessed LED telemetry slit collar
 * - Bold Cobalt Blue + Signal-Crimson (#e02446) vertical color-block split lower stage with giant white "UESC"
 */
export function createUescMissileHullTexture(): THREE.CanvasTexture {
  const key = 'ms01_uesc_missile_hull_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // 1. Saturated Cobalt Ultramarine Blue base
  ctx.fillStyle = '#183cd8';
  ctx.fillRect(0, 0, W, H);

  // 2. Bold Signal-Crimson (#e02446) lower vertical split panels wrapping both sides (matching Right View!)
  ctx.fillStyle = '#e02446';
  ctx.fillRect(0, 560, W, H - 560);
  // Crisp Cobalt Blue vertical stripes cutting straight down through the crimson lower stage
  ctx.fillStyle = '#183cd8';
  ctx.fillRect(190, 540, 140, H - 540);
  ctx.fillRect(702, 540, 140, H - 540);

  // 3. Recessed dark-carbon interstage telemetry band with glowing crimson "DISPERSE ///" LED bars (y = 320 .. 392)
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 326, W, 62);
  for (let i = 0; i < 4; i++) {
    const bx = i * 256 + 26;
    ctx.fillStyle = '#b91c38';
    ctx.fillRect(bx, 336, 204, 42);
    ctx.fillStyle = '#ff2b52';
    ctx.fillRect(bx + 6, 340, 192, 34);
    ctx.fillStyle = '#fff5f7';
    ctx.font = '900 22px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DISPERSE ///', bx + 102, 357);
  }

  // 4. Upper Cobalt Blue emblems, sensor recess & giant vertical white "UESC" supergraphics on both sides
  for (let i = 0; i < 2; i++) {
    const ox = i * 512;

    // Stylized crisp white UESC orbital wreath crest on upper blue hull
    const cx = ox + 135;
    const cy = 186;
    ctx.strokeStyle = '#eceff2';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0.25 * Math.PI, 1.75 * Math.PI);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy);
    ctx.lineTo(cx + 28, cy);
    ctx.moveTo(cx, cy - 32);
    ctx.lineTo(cx, cy + 32);
    ctx.stroke();

    // Recessed vertical dark sensor slot on upper blue flank
    ctx.fillStyle = '#0e1736';
    ctx.fillRect(ox + 345, 72, 22, 210);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox + 352, 86, 8, 62);

    // Giant stark white vertical "UESC" block lettering spanning across blue + crimson lower stage!
    ctx.save();
    ctx.translate(ox + 372, 680);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#eceff2';
    ctx.font = '900 124px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('UESC', 0, 0);
    ctx.restore();
  }

  // Dark matte base ring above thruster bell
  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 976, W, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the recessed dark warhead status visor decal:
 * - Friendly MIDA-01: glowing amber "ARMED ///" on matte carbon
 * - Hostile UESC: glowing crimson "DISPERSE ///" on matte carbon
 */
export function createMissileVisorTexture(isHostile: boolean): THREE.CanvasTexture {
  const key = isHostile ? 'ms01_visor_uesc_v1' : 'ms01_visor_mida_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#12151a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = isHostile ? '#e02446' : '#f59e0b';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 10, 240, 76);

  ctx.fillStyle = isHostile ? '#ff335c' : '#fbbf24';
  ctx.font = '900 32px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isHostile ? 'DISPERSE ///' : 'ARMED ///', 128, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the Marathon UESC missile tail-fin panel texture:
 * Bold Signal-Crimson (#e02446) slab with blazing Acid-Lime (#b8e617) + black diagonal hazard chevrons along the bottom edge.
 */
export function createUescFinTexture(): THREE.CanvasTexture {
  const key = 'ms01_uesc_fin_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Matte black outer border + bold Signal-Crimson inner slab
  ctx.fillStyle = '#e02446';
  ctx.fillRect(0, 0, 256, 256);

  // Lower Acid-Lime + black diagonal hazard strip along bottom edge
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 194, 256, 62);
  ctx.clip();
  ctx.fillStyle = '#16191e';
  ctx.fillRect(0, 194, 256, 62);
  ctx.fillStyle = '#b8e617';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 258);
    ctx.lineTo(x + 18, 258);
    ctx.lineTo(x + 48, 192);
    ctx.lineTo(x + 30, 192);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SG-01 Shield Generator Chalk-White tapered pylon face texture:
 * Bold vertical matte-black "SG-01" Swiss-brutalist supergraphic reading upward,
 * matching the approved SG-01 concept sheet (Panels 01–03).
 */
export function createSG01PylonFaceTexture(isUesc = false): THREE.CanvasTexture {
  const key = isUesc ? 'sg01_pylon_face_v2_uesc' : 'sg01_pylon_face_v2_ally';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isUesc ? '#23489e' : MARATHON_PALETTE.chalkWhite;
  ctx.fillRect(0, 0, w, h);

  // Crisp panel border seam lines
  ctx.fillStyle = isUesc ? '#121926' : 'rgba(20, 24, 31, 0.25)';
  ctx.fillRect(10, 28, w - 20, isUesc ? 6 : 4);
  ctx.fillRect(10, h - 32, w - 20, isUesc ? 6 : 4);

  if (isUesc) {
    // Signal-Crimson UESC tactical accent bars at top & bottom borders
    ctx.fillStyle = '#e62e4d';
    ctx.fillRect(18, 38, w - 36, 8);
    ctx.fillRect(18, h - 46, w - 36, 8);
  }

  // Bold vertical stencil rotated 90 deg CCW (reads bottom-to-top)
  ctx.save();
  ctx.translate(w * 0.5, h * 0.52);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = isUesc ? '#f4f7fb' : '#14181f';
  ctx.font = isUesc ? '900 84px "Segoe UI", Arial, sans-serif' : '900 108px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isUesc ? 'UESC-SG' : 'SG-01', 0, 4);
  ctx.restore();

  // Swiss "+" registration crosshairs near top & bottom
  ctx.fillStyle = isUesc ? '#e62e4d' : '#16191e';
  for (const [cx, cy] of [
    [30, 64],
    [w - 30, 64],
    [30, h - 64],
    [w - 30, h - 64],
  ]) {
    ctx.fillRect(cx - 7, cy - 1.5, 14, 3);
    ctx.fillRect(cx - 1.5, cy - 7, 3, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * SG-01 Shield Generator recessed matte-black diagonal flank texture:
 * Acid-Lime & Black diagonal zebra hazard band beside crisp vertical white "CYBERACME" branding
 * (or UESC Navy-Carbon + Signal-Crimson hazard stripes + "UESC // AEGIS").
 */
export function createSG01FlankAccentTexture(isUesc = false): THREE.CanvasTexture {
  const key = isUesc ? 'sg01_flank_accent_v2_uesc' : 'sg01_flank_accent_v2_ally';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isUesc ? '#141b28' : '#16191e';
  ctx.fillRect(0, 0, w, h);

  // Diagonal zebra hazard strip (Acid-Lime for Player, Signal-Crimson for UESC)
  ctx.save();
  ctx.beginPath();
  ctx.rect(18, 128, 92, 296);
  ctx.clip();
  ctx.fillStyle = isUesc ? '#e62e4d' : MARATHON_PALETTE.acidLime;
  ctx.fillRect(18, 128, 92, 296);
  ctx.fillStyle = isUesc ? '#141b28' : '#14181f';
  for (let y = 80; y < 480; y += 44) {
    ctx.beginPath();
    ctx.moveTo(10, y + 22);
    ctx.lineTo(120, y - 14);
    ctx.lineTo(120, y + 8);
    ctx.lineTo(10, y + 44);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Vertical stark-white faction label
  ctx.save();
  ctx.translate(184, h * 0.56);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#eceff2';
  ctx.font = isUesc ? '800 28px Consolas, "Courier New", monospace' : '800 32px Consolas, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isUesc ? 'UESC // AEGIS' : 'CYBERACME', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}


// ============================================================================
// UESC FACTION BLUISH-GRAY BUILDING RECOLOR ENGINE
// Remaps any Runner/Player building or architectural structure (both solid
// materials AND procedural CanvasTexture supergraphics) into the cohesive
// UESC bluish-gray steel-slate + navy-carbon + Signal Crimson palette while
// keeping every 3D model's geometry 100% identical!
// ============================================================================

const uescTextureCache = new WeakMap<THREE.Texture, THREE.CanvasTexture>();

function rgbToHsl01(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb01(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  if (s <= 1e-5) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(h + 1 / 3), hue2rgb(h), hue2rgb(h - 1 / 3)];
}

/**
 * Maps any sRGB (0..1) Runner/Player building color into the signature UESC bluish-gray scheme:
 * - Neutrals (Chalk-White, Concrete, Slate, Carbon) -> UESC bluish-gray steel-slate ramp (`#151c28` .. `#6c82a0`)
 * - Safety Orange / Yellow-Amber -> UESC deep tactical slate-blue (`#2b3d5a` .. `#435c80`)
 * - Acid-Lime / Yellow-Green -> UESC tactical steel-blue (`#364f72` .. `#4c6a92`), or Signal Crimson when emissive / hazard stripe
 * - Bio-Teal / Electric Cyan -> UESC steel-blue (`#2c4463`) on solid armor, Signal Crimson (`#e62e4d`) on glowing/glass cores
 * - Signal Crimson / Red -> preserved as crisp UESC Signal Crimson
 */
function mapSrgbToUescPalette(
  r: number,
  g: number,
  b: number,
  isEmissiveOrGlow: boolean,
  isTexturePixel = false
): [number, number, number] {
  const [h, s, l] = rgbToHsl01(r, g, b);

  // Glowing / emissive accents: convert friendly lime/teal/orange glows into hostile Signal Crimson!
  if (isEmissiveOrGlow) {
    if (s < 0.14 && l < 0.25) {
      return hslToRgb01(217, 0.34, Math.min(0.22, l * 0.9));
    }
    if (h >= 330 || h <= 16) {
      return [r, g, b];
    }
    return hslToRgb01(349, 0.86, Math.max(0.46, Math.min(0.62, l)));
  }

  // Neutral / Chalk-White / Concrete / Carbon / Dark Slate -> cohesive UESC bluish-gray ramp!
  if (s < 0.18) {
    if (l < 0.15) {
      // Deep charcoal/carbon -> UESC navy-carbon (#141b27)
      return hslToRgb01(218, 0.34, 0.09 + l * 0.45);
    }
    if (l < 0.48) {
      // Dark/mid slate -> UESC dark bluish-gray (#222f43 .. #394b66)
      const t = (l - 0.15) / 0.33;
      return hslToRgb01(216, 0.28, 0.16 + t * 0.18);
    }
    // Concrete / Chalk-White -> signature UESC bluish-gray armor (#485d7a .. #748ba8)
    // Preserve high-contrast bright lettering on dark textures
    const t = Math.min(1, (l - 0.48) / 0.52);
    const maxL = isTexturePixel && l > 0.92 ? 0.68 : 0.54;
    return hslToRgb01(214, 0.23, 0.34 + t * (maxL - 0.34));
  }

  // Already Signal Crimson / Red -> keep crisp UESC Signal Crimson accent
  if (h < 12 || h >= 332) {
    return hslToRgb01(349, Math.min(0.84, Math.max(0.62, s)), Math.min(0.55, Math.max(0.32, l)));
  }

  // Magenta / Pink -> UESC muted deep crimson-steel accent
  if (h >= 295 && h < 332) {
    return hslToRgb01(346, 0.68, Math.min(0.5, Math.max(0.28, l * 0.88)));
  }

  // Safety Orange / Amber / Gold (h 12..52) -> UESC tactical dark slate-blue armor!
  if (h >= 12 && h < 52) {
    return hslToRgb01(216, 0.34, Math.max(0.22, Math.min(0.42, 0.18 + l * 0.36)));
  }

  // Acid-Lime / Yellow-Green / Green (h 52..155) -> UESC steel-blue trim (or Signal Crimson hazard band in textures)
  if (h >= 52 && h < 155) {
    if (isTexturePixel && s > 0.65 && l > 0.42 && l < 0.65) {
      return hslToRgb01(349, 0.78, 0.48);
    }
    return hslToRgb01(214, 0.32, Math.max(0.24, Math.min(0.46, 0.2 + l * 0.38)));
  }

  // Bio-Teal / Electric Cyan (h 155..212) -> UESC cool steel-blue chassis/tanks
  if (h >= 155 && h < 212) {
    return hslToRgb01(214, 0.36, Math.max(0.24, Math.min(0.46, 0.2 + l * 0.38)));
  }

  // Cobalt / Blue / Indigo (h 212..295) -> harmonize cleanly into UESC bluish-gray slate
  return hslToRgb01(216, Math.min(0.42, s * 0.72), Math.max(0.2, Math.min(0.48, l * 0.88)));
}

/**
 * Produces a cached UESC bluish-gray recolored clone of any procedural `CanvasTexture`
 * (never mutating the original Runner/Player texture in `textureCache`).
 */
export function getUescRecoloredTexture(srcTex: THREE.Texture): THREE.CanvasTexture | THREE.Texture {
  const cached = uescTextureCache.get(srcTex);
  if (cached) return cached;

  const img = srcTex.image as HTMLCanvasElement | HTMLImageElement | undefined;
  if (!img || typeof document === 'undefined') return srcTex;
  const w = (img as HTMLCanvasElement).width || 0;
  const h = (img as HTMLCanvasElement).height || 0;
  if (w <= 0 || h <= 0) return srcTex;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return srcTex;

  try {
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 8) continue;
      const [nr, ng, nb] = mapSrgbToUescPalette(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, false, true);
      d[i] = Math.round(Math.max(0, Math.min(1, nr)) * 255);
      d[i + 1] = Math.round(Math.max(0, Math.min(1, ng)) * 255);
      d[i + 2] = Math.round(Math.max(0, Math.min(1, nb)) * 255);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    return srcTex;
  }

  const out = new THREE.CanvasTexture(canvas);
  out.colorSpace = srcTex.colorSpace;
  out.wrapS = srcTex.wrapS;
  out.wrapT = srcTex.wrapT;
  out.repeat.copy(srcTex.repeat);
  out.offset.copy(srcTex.offset);
  out.rotation = srcTex.rotation;
  out.center.copy(srcTex.center);
  out.anisotropy = srcTex.anisotropy;
  out.flipY = srcTex.flipY;
  out.needsUpdate = true;

  uescTextureCache.set(srcTex, out);
  return out;
}

const uescScratchCol = new THREE.Color();

/**
 * Recolors all materials & procedural textures inside a freshly constructed building/structure `Object3D`
 * into the cohesive UESC bluish-gray + navy-carbon + Signal Crimson color theme without altering geometry.
 */
export function applyUescBuildingTheme(
  root: THREE.Object3D,
  excludeMaterials?: ReadonlySet<THREE.Material>
): void {
  const visited = new Set<THREE.Material>();

  const processMaterial = (mat: THREE.Material) => {
    if (visited.has(mat)) return;
    visited.add(mat);
    if (excludeMaterials?.has(mat)) return;

    const std = mat as THREE.MeshStandardMaterial & {
      color?: THREE.Color;
      emissive?: THREE.Color;
      emissiveIntensity?: number;
      map?: THREE.Texture | null;
    };

    const hasStrongEmissive =
      Boolean(std.emissive) &&
      (std.emissiveIntensity ?? 0) > 0.25 &&
      (std.emissive!.r > 0.04 || std.emissive!.g > 0.04 || std.emissive!.b > 0.04);

    if (std.map) {
      std.map = getUescRecoloredTexture(std.map);
      if (std.color) {
        uescScratchCol.copy(std.color).convertLinearToSRGB();
        const [, s, l] = rgbToHsl01(uescScratchCol.r, uescScratchCol.g, uescScratchCol.b);
        if (!(s < 0.12 && l > 0.88)) {
          const [nr, ng, nb] = mapSrgbToUescPalette(
            uescScratchCol.r,
            uescScratchCol.g,
            uescScratchCol.b,
            hasStrongEmissive
          );
          std.color.setRGB(nr, ng, nb, THREE.SRGBColorSpace);
        }
      }
    } else if (std.color) {
      uescScratchCol.copy(std.color).convertLinearToSRGB();
      const isGlassOrEnergy =
        hasStrongEmissive ||
        (std.transparent && (std.opacity ?? 1) < 0.82 && uescScratchCol.b > 0.3 && uescScratchCol.g > 0.3);
      const [nr, ng, nb] = mapSrgbToUescPalette(
        uescScratchCol.r,
        uescScratchCol.g,
        uescScratchCol.b,
        isGlassOrEnergy
      );
      std.color.setRGB(nr, ng, nb, THREE.SRGBColorSpace);
    }

    if (hasStrongEmissive && std.emissive) {
      uescScratchCol.copy(std.emissive).convertLinearToSRGB();
      const [nr, ng, nb] = mapSrgbToUescPalette(uescScratchCol.r, uescScratchCol.g, uescScratchCol.b, true);
      std.emissive.setRGB(nr, ng, nb, THREE.SRGBColorSpace);
    }

    mat.needsUpdate = true;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) processMaterial(m);
    } else {
      processMaterial(mesh.material);
    }
  });
}


// ============================================================================
// MARATHON OUTPOST "PINWHEEL BASE" SUPERGRAPHIC TEXTURES (UESC SECTOR 07)
// Faithfully recreates the Cobalt Ultramarine cantilevered wings, U73/UESC
// white stencils, checkered calibration marks, OPTICAL SYSTEM ARRAY plates,
// towering orbital sky-pylons, and Acid-Lime/Carbon central hub bulkheads.
// ============================================================================

/**
 * Giant cantilevered Pinwheel arm side-wall supergraphic (`1024×256`):
 * Cobalt Ultramarine (`#163cd2`) monolith with stark-white `U73` geometric tower glyph,
 * bold `UESC` lettering, black/white checkered tip bar, diagonal micro-hazard line,
 * and black `OPTICAL SYSTEM ARRAY` outer corner plate.
 */
/**
 * Giant cantilevered Pinwheel arm side-wall supergraphic (`1024×384`):
 * Chunky Cobalt Ultramarine (`#163cd2`) monolith with crisp horizontal slab seams,
 * recessed upper armor channel, diagonal micro-hazard slash stripe, tall stark-white
 * `U73` geometric tower + modular block glyph with micro-telemetry header, oversized
 * `UESC` lettering, black/white checkered calibration block, twin icon plates, and
 * matte-black `+ OPTICAL SYSTEM ARRAY` outer corner plate (Images 1–3).
 */
export function createPinwheelArmSideTexture(armCode = 'U73', flipLayout = false): THREE.CanvasTexture {
  const key = `pinwheel_arm_side_v2_${armCode}_${flipLayout ? 'r' : 'f'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Rich flat-blocked Marathon UESC Cobalt Ultramarine base with subtle architectural vertical tone depth
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#1842de');
  bgGrad.addColorStop(0.55, '#1539cc');
  bgGrad.addColorStop(1, '#112ea8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Clean brutalist slab panel seams & horizontal cornice belt shadow
  ctx.strokeStyle = 'rgba(7, 16, 48, 0.36)';
  ctx.lineWidth = 3;
  for (let x = 128; x < W; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.lineTo(W, 74);
  ctx.moveTo(0, 246);
  ctx.lineTo(W, 246);
  ctx.stroke();

  // Dark upper recessed architectural shadow trough & stepped edge lip
  ctx.fillStyle = '#0d227d';
  ctx.fillRect(0, 0, W, 22);
  ctx.fillStyle = '#0b1428';
  const slotX = flipLayout ? 40 : 680;
  ctx.fillRect(slotX, 58, 304, 14);

  // Crisp diagonal black micro-hazard slash stripe running across the mid-flank (Image 3!)
  const slashStart = flipLayout ? 168 : 276;
  ctx.save();
  ctx.beginPath();
  ctx.rect(slashStart, 174, 580, 12);
  ctx.clip();
  ctx.fillStyle = 'rgba(10, 16, 30, 0.78)';
  for (let x = slashStart - 24; x < slashStart + 604; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 186);
    ctx.lineTo(x + 8, 186);
    ctx.lineTo(x + 16, 174);
    ctx.lineTo(x + 8, 174);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Tall stark-white vertical geometric U73 tower + 3 modular hollow block glyphs cleanly clear of hub cables (Image 1 & 3!)
  const glyphX = flipLayout ? 726 : 186;
  ctx.fillStyle = '#eef2f8';
  ctx.strokeStyle = '#eef2f8';
  // Micro corporate header text right above the U73 glyph
  ctx.font = '700 12px Consolas, "Courier New", monospace';
  ctx.fillText('MARATHON // UESC', glyphX, 88);
  ctx.fillStyle = 'rgba(238, 242, 248, 0.72)';
  ctx.font = '700 11px Consolas, "Courier New", monospace';
  ctx.fillText('ORBITAL CANTILEVER', glyphX, 102);

  ctx.fillStyle = '#eef2f8';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(glyphX, 114, 52, 118);
  ctx.beginPath();
  ctx.moveTo(glyphX + 26, 114);
  ctx.lineTo(glyphX + 26, 232);
  ctx.moveTo(glyphX, 152);
  ctx.lineTo(glyphX + 52, 152);
  ctx.moveTo(glyphX, 192);
  ctx.lineTo(glyphX + 52, 192);
  ctx.moveTo(glyphX, 114);
  ctx.lineTo(glyphX + 52, 152);
  ctx.moveTo(glyphX + 52, 152);
  ctx.lineTo(glyphX, 192);
  ctx.stroke();

  for (let r = 0; r < 3; r++) {
    ctx.fillStyle = '#eef2f8';
    ctx.fillRect(glyphX + 64, 116 + r * 40, 42, 28);
    ctx.fillStyle = '#1539cc';
    ctx.fillRect(glyphX + 75, 123 + r * 40, 20, 14);
  }
  ctx.fillStyle = '#eef2f8';
  ctx.font = '900 34px Consolas, "Courier New", monospace';
  ctx.fillText(armCode, glyphX, 272);

  // Subtle white mid-flank micro-reticle + telemetry bar (Image 3 center!)
  const midBadgeX = flipLayout ? 518 : 346;
  ctx.fillStyle = '#eef2f8';
  ctx.fillRect(midBadgeX, 124, 18, 18);
  ctx.fillStyle = '#1539cc';
  ctx.fillRect(midBadgeX + 5, 129, 8, 8);
  ctx.fillStyle = 'rgba(238, 242, 248, 0.8)';
  ctx.font = '700 12px Consolas, "Courier New", monospace';
  ctx.fillText('OPTICAL // BUS-07', midBadgeX + 26, 136);
  ctx.fillRect(midBadgeX + 26, 144, 116, 3);

  // Oversized stark white "UESC" supergraphic along lower mid-beam (always readable left-to-right!)
  ctx.fillStyle = 'rgba(238, 242, 248, 0.88)';
  ctx.font = '900 102px "Segoe UI", "Arial Black", sans-serif';
  ctx.fillText('UESC', flipLayout ? 430 : 306, 344);

  // Crisp black-and-white checkered calibration block near upper outer corner (Image 3 top-right!)
  const chkX = flipLayout ? 36 : 856;
  const chkY = 44;
  const cw = 26;
  const ch = 18;
  ctx.fillStyle = '#0e131c';
  ctx.fillRect(chkX - 5, chkY - 5, cw * 5 + 10, ch * 2 + 10);
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 2; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#eef2f8' : '#0e131c';
      ctx.fillRect(chkX + c * cw, chkY + r * ch, cw, ch);
    }
  }

  // Twin small matte-black technical icon plates above the outer lower corner (Image 3!)
  const badgeX = flipLayout ? 36 : 898;
  for (let b = 0; b < 2; b++) {
    const by = 202 + b * 40;
    ctx.fillStyle = '#0f141e';
    ctx.fillRect(badgeX, by, 86, 30);
    ctx.fillStyle = '#eef2f8';
    ctx.fillRect(badgeX + 16, by + 13, 54, 4);
    ctx.fillRect(badgeX + 36, by + 5, 14, 20);
  }

  // Matte-black angled technical plate at lower outer tip ("+ OPTICAL SYSTEM ARRAY")
  const plateX = flipLayout ? 10 : 814;
  ctx.fillStyle = '#0f141e';
  ctx.fillRect(plateX, 294, 200, 78);
  // Acid-Lime crisp indicator accent tick along top of plate
  ctx.fillStyle = MARATHON_PALETTE.acidLime;
  ctx.fillRect(plateX, 294, 44, 5);
  ctx.fillStyle = '#eef2f8';
  ctx.font = '700 15px Consolas, "Courier New", monospace';
  ctx.fillText('+ OPTICAL SYSTEM ARRAY', plateX + 10, 326);
  ctx.fillStyle = 'rgba(238, 242, 248, 0.65)';
  ctx.font = '700 12px Consolas, "Courier New", monospace';
  ctx.fillText('SEC-07 // CANTILEVER', plateX + 10, 352);

  // Crisp "+" registration crosshairs
  const drawPlus = (px: number, py: number) => {
    const fx = flipLayout ? W - px : px;
    ctx.fillStyle = 'rgba(238, 242, 248, 0.85)';
    ctx.fillRect(fx - 8, py - 1.5, 16, 3);
    ctx.fillRect(fx - 1.5, py - 8, 3, 16);
  };
  drawPlus(44, 46);
  drawPlus(254, 46);
  drawPlus(544, 46);
  drawPlus(808, 46);
  drawPlus(254, 338);
  drawPlus(778, 338);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/** Dark matte-carbon Pinwheel arm underside armored hull texture with heavy ribs & service bays. */
export function createPinwheelArmUndersideTexture(): THREE.CanvasTexture {
  const key = 'pinwheel_arm_underside_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#121720';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(130, 152, 184, 0.24)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.strokeRect(10, 14, W - 20, H - 28);

  // Twin recessed steel-blue service hatch lanes along belly (Image 2 right belly!)
  for (let i = 0; i < 6; i++) {
    const bx = 32 + i * 76;
    ctx.fillStyle = 'rgba(110, 140, 182, 0.24)';
    ctx.fillRect(bx, 34, 46, 56);
    ctx.fillRect(bx + 6, 166, 46, 56);
    ctx.fillStyle = '#090d14';
    ctx.fillRect(bx + 8, 46, 30, 32);
    ctx.fillRect(bx + 14, 178, 30, 32);
  }

  // Central gantry lighting rail conduit track
  ctx.fillStyle = '#1d2534';
  ctx.fillRect(0, H * 0.44, W, H * 0.12);
  ctx.fillStyle = 'rgba(220, 236, 255, 0.26)';
  for (let x = 24; x < W - 24; x += 64) {
    ctx.fillRect(x, H * 0.48, 36, H * 0.04);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/** Towering vertical Cobalt Ultramarine orbital sky-pylon texture with white UESC/U73 stencils, checkers & optional Acid-Lime rail. */
export function createPinwheelPylonTexture(limeSpine = false): THREE.CanvasTexture {
  const key = `pinwheel_pylon_face_v2_${limeSpine ? 'lime' : 'std'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#153ad0';
  ctx.fillRect(0, 0, W, H);

  // Horizontal architectural slab seams up the towering 168m spire
  ctx.strokeStyle = 'rgba(8, 16, 46, 0.38)';
  ctx.lineWidth = 3;
  for (let y = 86; y < H; y += 86) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Optional bright Acid-Lime vertical telemetry spine channel (Image 1 & 3 back pylon!)
  if (limeSpine) {
    ctx.fillStyle = '#c4e61d';
    ctx.fillRect(W * 0.5 - 24, 0, 48, H);
    ctx.fillStyle = '#141a24';
    for (let y = 64; y < H; y += 128) {
      ctx.fillRect(W * 0.5 - 16, y, 32, 22);
    }
  }

  // Crisp checkered calibration blocks at lower & mid pylon levels (Image 3!)
  for (const chkY of [660, 480]) {
    ctx.fillStyle = '#10151e';
    ctx.fillRect(46, chkY - 6, 164, 88);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#eef2f8' : '#10151e';
        ctx.fillRect(54 + c * 30, chkY + r * 26, 30, 26);
      }
    }
  }

  // Vertical stark-white "UESC" supergraphic along upper spire
  ctx.save();
  ctx.translate(W * 0.5, 290);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = limeSpine ? '#141a24' : 'rgba(238, 242, 248, 0.88)';
  ctx.font = '900 76px "Segoe UI", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('UESC', 0, 0);
  ctx.restore();

  // Monospace "U73" badge near lower pylon root
  ctx.fillStyle = '#0f141e';
  ctx.fillRect(48, 826, 160, 62);
  ctx.fillStyle = '#eef2f8';
  ctx.font = '900 42px Consolas, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('U73', W * 0.5, 872);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/** Matte-carbon & Acid-Lime central Pinwheel hub control bulkhead texture (Images 1–3 center core!). */
export function createPinwheelHubFasciaTexture(bayCode = '01'): THREE.CanvasTexture {
  const key = `pinwheel_hub_fascia_v2_${bayCode}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Matte charcoal-carbon armored core wall
  ctx.fillStyle = '#181e28';
  ctx.fillRect(0, 0, W, H);

  // Subtle heavy panel seams
  ctx.strokeStyle = 'rgba(238, 242, 248, 0.1)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Bold Acid-Lime top cornice trim + lower numbered structural collar (Image 1 & 3: "01" / "03"!)
  ctx.fillStyle = MARATHON_PALETTE.acidLime;
  ctx.fillRect(0, 0, W, 28);
  ctx.fillRect(0, H - 78, W, 78);

  // Crisp matte-carbon numeric stencil inside the lower Acid-Lime collar
  ctx.fillStyle = '#131820';
  ctx.font = '900 54px Consolas, "Courier New", monospace';
  ctx.fillText(bayCode, 30, H - 22);
  ctx.font = '800 18px Consolas, "Courier New", monospace';
  ctx.fillText('UESC // PINWHEEL CORE', 124, H - 34);
  ctx.fillStyle = 'rgba(19, 24, 32, 0.72)';
  ctx.fillRect(390, H - 56, 94, 34);
  ctx.fillStyle = MARATHON_PALETTE.acidLime;
  ctx.font = '800 16px Consolas, "Courier New", monospace';
  ctx.fillText('SEC-07', 406, H - 34);

  // Central dark recessed telemetry aperture framed by bright Acid-Lime brackets (Image 1 & 2!)
  ctx.fillStyle = '#0a0f16';
  ctx.fillRect(92, 68, 328, 198);
  ctx.strokeStyle = MARATHON_PALETTE.acidLime;
  ctx.lineWidth = 6;
  ctx.strokeRect(92, 68, 328, 198);

  // White diamond/circle Marathon reticle emblem inside the dark hub screen (exact Image 1 & 2 center!)
  ctx.strokeStyle = 'rgba(238, 242, 248, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 167, 34, 0, Math.PI * 2);
  ctx.moveTo(204, 167);
  ctx.lineTo(308, 167);
  ctx.moveTo(256, 115);
  ctx.lineTo(256, 219);
  ctx.stroke();
  ctx.fillStyle = '#eef2f8';
  ctx.beginPath();
  ctx.moveTo(256, 146);
  ctx.lineTo(277, 167);
  ctx.lineTo(256, 188);
  ctx.lineTo(235, 167);
  ctx.closePath();
  ctx.fill();

  // Flanking micro dot-matrix & registration "+" marks
  drawMicroDotCluster(ctx, 24, 92, 4, 5, 11, 'rgba(238, 242, 248, 0.55)', 17);
  drawMicroDotCluster(ctx, W - 74, 92, 4, 5, 11, 'rgba(184, 230, 23, 0.75)', 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// MAGLEV UNIRAIL LOGISTICS — TR-01 LOCOMOTIVE SUPERGRAPHIC TEXTURES
// Matches .agents/style-references/concept_tr01_maglev_locomotive.jpg 1:1
// ============================================================================

/**
 * Generates the glossy Chalk-White rear upper flank panel for the TR-01 Maglev Locomotive:
 * giant crisp charcoal-black "TR-01" Swiss stencil, top-corner micro dot-matrix block, and subtle seam frame.
 */
export function createTR01SideFlankTexture(): THREE.CanvasTexture {
  const key = 'tr01_side_flank_white_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, H);

  // Clean crisp dark architectural panel seam border
  ctx.strokeStyle = 'rgba(22, 26, 33, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // Subtle micro data-block glyphs near top-right corner (Panel 01 & 03)
  ctx.fillStyle = 'rgba(24, 28, 35, 0.55)';
  ctx.font = '700 13px Consolas, "Courier New", monospace';
  ctx.fillText('TRX-01 // LOCO', W - 150, 28);
  drawMicroDotCluster(ctx, W - 146, 36, 7, 2, 7, 'rgba(24, 28, 35, 0.45)', 11);

  // Giant bold geometric Swiss "TR-01" supergraphic
  ctx.fillStyle = '#181c23';
  ctx.font = '900 144px "Arial Black", Impact, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TR-01', W * 0.5, H * 0.58);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the Safety Orange mid-belt armor panel bearing "TRAXUS // MAGLEV" in crisp charcoal-black.
 */
export function createTR01OrangeBeltTexture(): THREE.CanvasTexture {
  const key = 'tr01_orange_belt_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ff6a13';
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal top highlight & bottom bevel shade
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = 'rgba(18, 22, 28, 0.22)';
  ctx.fillRect(0, H - 10, W, 10);

  // Crisp charcoal-black "TRAXUS // MAGLEV" stencil
  ctx.fillStyle = '#161a21';
  ctx.font = '900 42px Consolas, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TRAXUS // MAGLEV', W * 0.5, H * 0.54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the crisp Matte Charcoal-Black & Acid-Lime diagonal hazard stripe band for TR-01 maglev skirts.
 */
export function createTR01HazardSkirtTexture(): THREE.CanvasTexture {
  const key = 'tr01_hazard_skirt_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, W, H);

  // Clean angled Acid-Lime diagonal stripes framed tightly inside the dark matte band
  ctx.save();
  ctx.beginPath();
  ctx.rect(8, 12, W - 16, H - 24);
  ctx.clip();
  ctx.fillStyle = MARATHON_PALETTE.acidLime;
  const step = 46;
  const stripeW = 20;
  for (let sx = -H; sx < W + H; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, H);
    ctx.lineTo(sx + stripeW, H);
    ctx.lineTo(sx + stripeW + H * 0.72, 0);
    ctx.lineTo(sx + H * 0.72, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the glowing Bio-Teal superconducting maglev drive cavity panel seen in the recessed mid-bay of TR-01.
 */
export function createTR01CapGlowTexture(): THREE.CanvasTexture {
  const key = 'tr01_cap_glow_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Rich luminous top-to-bottom Bio-Teal superconducting wash
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#c8fff9');
  grad.addColorStop(0.14, '#2ef5dc');
  grad.addColorStop(0.45, '#18d8c0');
  grad.addColorStop(0.82, '#0e6d74');
  grad.addColorStop(1.0, '#0a2d36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle recessed dark stator cooling slots & vertical frame accents
  ctx.fillStyle = 'rgba(8, 22, 30, 0.34)';
  for (let y = 78; y < H - 30; y += 26) {
    ctx.fillRect(28, y, W - 56, 7);
  }
  ctx.strokeStyle = 'rgba(14, 30, 38, 0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// MAGLEV UNIRAIL LOGISTICS — TR-02 SOLID CARGO CAR SUPERGRAPHIC TEXTURES
// Matches .agents/style-references/concept_tr02_maglev_solid_car.jpg 1:1
// ============================================================================

/**
 * Generates the full-length Chalk-White side wall supergraphic texture for the TR-02 Solid Cargo Car:
 * - Front bay: giant bold "TR-02" stencil, top-left micro dot-matrix block, "+" mark & rising Safety-Orange diagonal stripe
 * - Center bay: Safety-Orange lower fascia bearing "TRAXUS // SOLID CARGO"
 * - Rear bay: mirroring descending Safety-Orange diagonal stripe, "+" mark & top-right micro dot-matrix block
 */
export function createTR02SideWallTexture(frontOnLeft = true): THREE.CanvasTexture {
  const key = `tr02_side_wall_v1_${frontOnLeft ? 'L' : 'R'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base glossy Ceramic Chalk-White hull
  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal upper & lower framing seam lines
  ctx.fillStyle = 'rgba(24, 28, 36, 0.14)';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillRect(0, H - 6, W, 6);

  // Bay boundaries matching the two 3D Dark Slate vertical structural ribs at z = ±1.58 (1/3 and 2/3 of 9.3m length)
  const bay1End = Math.round(W * 0.335);
  const bay2End = Math.round(W * 0.665);

  const frontStart = frontOnLeft ? 0 : bay2End;
  const frontW = frontOnLeft ? bay1End : W - bay2End;
  const rearStart = frontOnLeft ? bay2End : 0;
  const rearW = frontOnLeft ? W - bay2End : bay1End;

  // 1. Center bay: Safety Orange lower horizontal band with crisp "TRAXUS // SOLID CARGO"
  const bandTop = Math.round(H * 0.67);
  const bandH = Math.round(H * 0.25);
  ctx.fillStyle = '#ff6a13';
  ctx.fillRect(bay1End, bandTop, bay2End - bay1End, bandH);
  ctx.fillStyle = '#161a21';
  ctx.font = '900 26px Consolas, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TRAXUS // SOLID CARGO', (bay1End + bay2End) * 0.5, bandTop + bandH * 0.54);

  // 2. Angled Safety-Orange diagonal cargo stripes rising toward the center ribs on both outer bays (Panel 01 & 03!)
  ctx.fillStyle = '#ff6a13';
  // Left bay rising diagonal stripe (slopes up-right into bay1End)
  ctx.beginPath();
  ctx.moveTo(bay1End - 155, H - 18);
  ctx.lineTo(bay1End - 102, H - 18);
  ctx.lineTo(bay1End, bandTop + 14);
  ctx.lineTo(bay1End, bandTop - 16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bay1End - 72, H - 18);
  ctx.lineTo(bay1End, H - 18);
  ctx.lineTo(bay1End, H - 52);
  ctx.closePath();
  ctx.fill();

  // Right bay mirroring diagonal stripe (slopes down-right away from bay2End)
  ctx.beginPath();
  ctx.moveTo(bay2End, bandTop - 16);
  ctx.lineTo(bay2End, bandTop + 14);
  ctx.lineTo(bay2End + 102, H - 18);
  ctx.lineTo(bay2End + 155, H - 18);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bay2End, H - 52);
  ctx.lineTo(bay2End, H - 18);
  ctx.lineTo(bay2End + 72, H - 18);
  ctx.closePath();
  ctx.fill();

  // 3. Giant bold charcoal-black "TR-02" Swiss stencil in the front bay!
  ctx.fillStyle = '#181c23';
  ctx.font = '900 94px "Arial Black", Impact, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TR-02', frontStart + frontW * 0.48, H * 0.42);

  // 4. Micro dot-matrix telemetry clusters & "+" registration crosshairs (Panel 03 Side Elevation!)
  drawMicroDotCluster(ctx, frontStart + 24, 22, 6, 2, 7, 'rgba(24, 28, 36, 0.46)', 19);
  drawMicroDotCluster(ctx, rearStart + rearW - 76, 22, 6, 2, 7, 'rgba(24, 28, 36, 0.46)', 37);

  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = '#1d232c';
    ctx.fillRect(px - 10, py - 2.5, 20, 5);
    ctx.fillRect(px - 2.5, py - 10, 5, 20);
  };
  drawPlus(frontStart + 34, H - 34);
  drawPlus(rearStart + rearW - 34, H - 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the recessed vertical segmented Acid-Lime LED cargo fill-level indicator bar texture for TR-02 front end.
 */
export function createTR02FillBarTexture(): THREE.CanvasTexture {
  const key = 'tr02_fill_bar_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 64;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141920';
  ctx.fillRect(0, 0, W, H);

  // 9 crisp glowing Acid-Lime horizontal LED segments stacked vertically
  const segCount = 9;
  const padX = 11;
  const padY = 12;
  const gap = 7;
  const segH = (H - padY * 2 - gap * (segCount - 1)) / segCount;
  for (let i = 0; i < segCount; i++) {
    const sy = padY + i * (segH + gap);
    ctx.fillStyle = i < 2 ? '#d9ff3b' : MARATHON_PALETTE.acidLime;
    ctx.fillRect(padX, sy, W - padX * 2, segH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// MAGLEV UNIRAIL LOGISTICS — TS-01 FREIGHT STATION SUPERGRAPHIC TEXTURES
// Matches .agents/style-references/concept_ts01_maglev_station.jpg 1:1
// ============================================================================

/**
 * Generates the overhead Chalk-White portal crossbeam fascia with oversized "TS-01" Swiss lettering
 * and subtle registration marks (Panels 01 & 04 Front).
 */
export function createTS01PortalHeaderTexture(): THREE.CanvasTexture {
  const key = 'ts01_portal_header_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, H);

  // Crisp subtle framing line
  ctx.strokeStyle = 'rgba(24, 28, 36, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Giant bold geometric "TS-01" centered cleanly across the header fascia
  ctx.fillStyle = '#181c23';
  ctx.font = '900 156px "Arial Black", Impact, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TS-01', W * 0.5, H * 0.52);

  // Subtle corner registration "+" & micro dots
  ctx.fillStyle = 'rgba(24, 28, 36, 0.45)';
  for (const px of [44, W - 44]) {
    ctx.fillRect(px - 10, 34 - 2, 20, 4);
    ctx.fillRect(px - 2, 34 - 10, 4, 20);
  }
  drawMicroDotCluster(ctx, W - 128, H - 46, 6, 2, 8, 'rgba(24, 28, 36, 0.4)', 23);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the iconic vertical TRAXUS // RAIL TERMINAL dark graphic badge with angled rail emblem
 * mounted on both outer flanks of the TS-01 Chalk-White portal legs (Panels 01, 02 & 03).
 */
export function createTS01PillarEmblemTexture(): THREE.CanvasTexture {
  const key = 'ts01_pillar_emblem_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, H);

  // Bold Matte-Black vertical emblem block with crisp white angled track stripes (exact Panel 01–03 graphic!)
  const bx = 34;
  const by = 40;
  const bw = W - 68;
  const bh = 250;
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(bx, by, bw, bh);

  // White diagonal split-rail emblem inside the dark rectangle
  ctx.fillStyle = '#eceff2';
  ctx.beginPath();
  ctx.moveTo(bx + 26, by + bh - 18);
  ctx.lineTo(bx + 62, by + bh - 18);
  ctx.lineTo(bx + bw - 68, by + 18);
  ctx.lineTo(bx + bw - 104, by + 18);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(bx + 84, by + bh - 18);
  ctx.lineTo(bx + 114, by + bh - 18);
  ctx.lineTo(bx + bw - 18, by + 18);
  ctx.lineTo(bx + bw - 48, by + 18);
  ctx.closePath();
  ctx.fill();

  // Sharp vertical accent bar on left inside emblem
  ctx.fillRect(bx + 18, by + 18, 18, 128);

  // Crisp Swiss typography underneath: "TRAXUS" + "// RAIL TERMINAL"
  ctx.fillStyle = '#181c23';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Arial Black", Impact, sans-serif';
  ctx.fillText('TRAXUS', W * 0.5, by + bh + 54);
  ctx.font = '800 18px Consolas, "Courier New", monospace';
  ctx.fillStyle = '#343e4c';
  ctx.fillText('// RAIL TERMINAL', W * 0.5, by + bh + 98);

  // Subtle bottom registration line & micro dots
  ctx.fillStyle = 'rgba(24, 28, 36, 0.35)';
  ctx.fillRect(bx, H - 56, bw, 4);
  drawMicroDotCluster(ctx, bx, H - 40, 8, 2, 7, 'rgba(24, 28, 36, 0.42)', 17);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the side Chalk-White logistics buffer vault fascia ("TS-01 // TRAXUS // RAIL TERMINAL", Panel 03).
 */
export function createTS01BufferWallTexture(): THREE.CanvasTexture {
  const key = 'ts01_buffer_wall_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eceff2';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(24, 28, 36, 0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  ctx.fillStyle = '#181c23';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 112px "Arial Black", Impact, sans-serif';
  ctx.fillText('TS-01', W * 0.5, H * 0.44);

  ctx.font = '800 24px Consolas, "Courier New", monospace';
  ctx.fillStyle = '#2d3744';
  ctx.fillText('TRAXUS // RAIL TERMINAL', W * 0.5, H * 0.77);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the smooth Brutalist Concrete platform apron decal bearing bold "BAY-01" stencil (Panel 01 & 04 Top-Down).
 */
export function createTS01BayDeckTexture(): THREE.CanvasTexture {
  const key = 'ts01_bay_deck_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9aa4ae';
  ctx.fillRect(0, 0, W, H);

  // Subtle expansion slab seams
  ctx.strokeStyle = 'rgba(26, 32, 40, 0.24)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Giant stark charcoal-black "BAY-01" platform stencil
  ctx.fillStyle = '#242c36';
  ctx.font = '900 118px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BAY-01', W * 0.5, H * 0.52);

  // Crisp directional indicator line
  ctx.fillStyle = '#242c36';
  ctx.fillRect(42, H - 30, W - 84, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// MAGLEV UNIRAIL LOGISTICS — TR-03 LIQUID TANKER CAR SUPERGRAPHIC TEXTURES
// Matches .agents/style-references/concept_tr03_maglev_liquid_car.jpg 1:1
// ============================================================================

/**
 * Generates the side curved supergraphic decal texture for the TR-03 Bio-Teal Pressurized Fluid Tanker:
 * - Front bay: giant bold charcoal-black "TR-03" stencil + dark pill badge "NUCALORIC // FLUID" + "+" crosshair
 * - Rear bay: crisp dark diagonal hash-stripe vent ticks + micro dot-matrix telemetry cluster + "+" crosshair
 * - Center bay: clean dark horizontal equatorial accent line joining into the vertical fluid sight gauge
 */
export function createTR03TankFlankTexture(frontOnLeft = true): THREE.CanvasTexture {
  const key = `tr03_tank_flank_v1_${frontOnLeft ? 'L' : 'R'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Transparent background so curved decal plates blend invisibly onto the glossy Bio-Teal cylinder!
  ctx.clearRect(0, 0, W, H);

  // Match the two 3D Chalk-White clamping bands at z = ±1.62 along the 6.44m cylindrical barrel (~24% from each end)
  const bay1End = Math.round(W * 0.24);
  const bay2End = Math.round(W * 0.76);
  const frontStart = frontOnLeft ? 0 : bay2End;
  const frontW = frontOnLeft ? bay1End : W - bay2End;
  const rearStart = frontOnLeft ? bay2End : 0;
  const rearW = frontOnLeft ? W - bay2End : bay1End;

  // 1. Dark horizontal equatorial accent bar running cleanly through center bay (Panel 02!)
  ctx.fillStyle = '#18242b';
  ctx.fillRect(bay1End, Math.round(H * 0.56), bay2End - bay1End, 18);

  // 2. Giant crisp charcoal-black "TR-03" + "NUCALORIC // FLUID" dark pill badge cleanly centered in the open front bay!
  const fCenterX = frontOnLeft ? frontStart + frontW * 0.46 : frontStart + frontW * 0.54;
  ctx.fillStyle = '#152026';
  ctx.font = '900 76px "Arial Black", Impact, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TR-03', fCenterX, H * 0.41);

  // Dark pill badge bearing crisp light-teal "NUCALORIC // FLUID"
  const badgeW = 204;
  const badgeH = 34;
  ctx.fillStyle = '#18242b';
  ctx.fillRect(fCenterX - badgeW * 0.5, H * 0.67 - badgeH * 0.5, badgeW, badgeH);
  ctx.fillStyle = '#a7fff5';
  ctx.font = '800 16px Consolas, "Courier New", monospace';
  ctx.fillText('NUCALORIC // FLUID', fCenterX, H * 0.67 + 1);

  // 3. Rear bay: crisp dark angled diagonal slash stripes (matching Panel 01 & 02!) + micro dot-matrix cluster
  ctx.fillStyle = '#18242b';
  const hashY = Math.round(H * 0.54);
  const hashH = 32;
  const hashStart = frontOnLeft ? bay2End + 28 : bay1End - 186;
  for (let i = 0; i < 5; i++) {
    const hx = hashStart + i * 28;
    ctx.beginPath();
    ctx.moveTo(hx, hashY + hashH);
    ctx.lineTo(hx + 12, hashY + hashH);
    ctx.lineTo(hx + 26, hashY);
    ctx.lineTo(hx + 14, hashY);
    ctx.closePath();
    ctx.fill();
  }
  drawMicroDotCluster(ctx, rearStart + rearW * 0.35, 34, 6, 2, 7, 'rgba(20, 32, 38, 0.55)', 31);

  // 4. Clean "+" registration crosshairs (Panel 01 & 02)
  const drawPlus = (px: number, py: number) => {
    ctx.fillStyle = 'rgba(20, 32, 38, 0.72)';
    ctx.fillRect(px - 11, py - 2.5, 22, 5);
    ctx.fillRect(px - 2.5, py - 11, 5, 22);
  };
  drawPlus(frontStart + 46, 52);
  drawPlus(rearStart + rearW - 46, H - 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the luminous illuminated vertical fluid-level sight gauge texture for TR-03's side recessed window.
 */
export function createTR03SightGaugeTexture(): THREE.CanvasTexture {
  const key = 'tr03_sight_gauge_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 64;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark inner glass chamber background
  ctx.fillStyle = '#0c1c24';
  ctx.fillRect(0, 0, W, H);

  // Glowing electric cyan liquid column filling ~72% with blinding white-cyan top meniscus!
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#102935');
  grad.addColorStop(0.24, '#133946');
  grad.addColorStop(0.28, '#e6ffff');
  grad.addColorStop(0.36, '#5cfcf0');
  grad.addColorStop(0.72, '#18d8c0');
  grad.addColorStop(1.0, '#0da59a');
  ctx.fillStyle = grad;
  ctx.fillRect(10, 10, W - 20, H - 20);

  // Crisp subtle tick marks along sight glass edges
  ctx.fillStyle = 'rgba(10, 24, 32, 0.45)';
  for (let ty = 32; ty < H - 24; ty += 28) {
    ctx.fillRect(10, ty, 10, 3);
    ctx.fillRect(W - 20, ty, 10, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// MAGLEV UNIRAIL LOGISTICS — TR-00 UNIRAIL GUIDEWAY & VIADUCT TEXTURES
// Matches .agents/style-references/concept_tr00_maglev_track.jpg 1:1
// ============================================================================

/**
 * Generates the Brutalist Concrete top-surface texture for the TR-00 Maglev Unirail guideway:
 * concrete shoulders flanking the dark central power channel, bold triple directional chevrons (>>>),
 * and subtle end expansion-joint micro dot-matrix vent grilles (Panel 04 Top-Down!).
 */
export function createTR00TopDeckTexture(): THREE.CanvasTexture {
  const key = 'tr00_top_deck_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Smooth Brutalist Concrete deck
  ctx.fillStyle = '#a7b1bc';
  ctx.fillRect(0, 0, W, H);

  // Subtle joint seams at both ends & outer dark bevel edges
  ctx.fillStyle = 'rgba(22, 27, 34, 0.24)';
  ctx.fillRect(0, 0, W, 8);
  ctx.fillRect(0, H - 8, W, 8);
  ctx.fillRect(6, 0, 5, H);
  ctx.fillRect(W - 11, 0, 5, H);

  // Dark recessed central power induction channel bed (glowing cyan 3D strip sits directly atop this!)
  ctx.fillStyle = '#182028';
  ctx.fillRect(0, H * 0.40, W, H * 0.20);

  // Bold charcoal triple directional chevrons (>>>) on both upper & lower concrete shoulders (exact Panel 04!)
  const drawTripleChevron = (cx: number, cy: number) => {
    ctx.strokeStyle = '#252d38';
    ctx.lineWidth = 7;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    for (let i = -1; i <= 1; i++) {
      const ox = cx + i * 18;
      ctx.beginPath();
      ctx.moveTo(ox - 8, cy - 16);
      ctx.lineTo(ox + 6, cy);
      ctx.lineTo(ox - 8, cy + 16);
      ctx.stroke();
    }
  };
  drawTripleChevron(W * 0.5, H * 0.21);
  drawTripleChevron(W * 0.5, H * 0.79);

  // Fine expansion-joint dot-matrix grilles near both ends
  for (const gx of [26, W - 66]) {
    drawMicroDotCluster(ctx, gx, 28, 5, 5, 7, 'rgba(26, 33, 42, 0.48)', 13);
    drawMicroDotCluster(ctx, gx, H - 62, 5, 5, 7, 'rgba(26, 33, 42, 0.48)', 29);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the side concrete flange + dark ribbed stator web supergraphic for TR-00 ("+ TRAXUS // UNIRAIL" & "TR-00").
 */
export function createTR00SideWebTexture(): THREE.CanvasTexture {
  const key = 'tr00_side_web_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark slate-black ribbed electromagnetic linear-motor stator web
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, W, H);

  // Crisp horizontal stator fin ribs running across the entire web length
  for (let ry = 22; ry < H - 18; ry += 20) {
    ctx.fillStyle = '#262e39';
    ctx.fillRect(0, ry, W, 9);
    ctx.fillStyle = '#12161c';
    ctx.fillRect(0, ry + 9, W, 5);
  }

  // Subtle dark slate mounting box behind oversized "TR-00" stencil near right/front section (Panels 01 & 02!)
  ctx.fillStyle = 'rgba(24, 30, 38, 0.92)';
  ctx.fillRect(W * 0.66, 36, 260, H - 72);
  ctx.fillStyle = '#9aa6b4';
  ctx.font = '900 88px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TR-00', W * 0.66 + 130, H * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the upper concrete flange lip stencil strip bearing "+ TRAXUS // UNIRAIL" (Panels 01, 02 & 03!).
 */
export function createTR00UpperFlangeTexture(): THREE.CanvasTexture {
  const key = 'tr00_upper_flange_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a7b1bc';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(22, 26, 34, 0.25)';
  ctx.fillRect(0, 0, W, 8);
  ctx.fillRect(0, H - 10, W, 10);

  // Crisp "+ TRAXUS // UNIRAIL" Swiss stencil along the upper concrete lip
  ctx.fillStyle = '#1d242e';
  ctx.font = '900 34px Consolas, "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('+ TRAXUS // UNIRAIL', 46, H * 0.52);

  // Subtle right-end micro barcode / dot block
  drawMicroDotCluster(ctx, W - 116, 24, 8, 3, 8, 'rgba(26, 32, 42, 0.55)', 41);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Generates the bold black-on-Acid-Lime chevron/diamond pylon base hazard wrap (Panel 02 viaduct piers!).
 */
export function createTR00PylonChevronTexture(): THREE.CanvasTexture {
  const key = 'tr00_pylon_chevron_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, W, H);

  // Centered bold Acid-Lime diamond + flanking outward chevrons (<<< <> >>> matching Panel 02 pier feet!)
  ctx.strokeStyle = MARATHON_PALETTE.acidLime;
  ctx.lineWidth = 14;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  // Center diamond
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 24);
  ctx.lineTo(W * 0.5 + 36, H * 0.5);
  ctx.lineTo(W * 0.5, H - 24);
  ctx.lineTo(W * 0.5 - 36, H * 0.5);
  ctx.closePath();
  ctx.stroke();

  // Left chevrons (<<<) & Right chevrons (>>>)
  for (let i = 1; i <= 4; i++) {
    const lx = W * 0.5 - 52 - i * 44;
    ctx.beginPath();
    ctx.moveTo(lx + 18, 22);
    ctx.lineTo(lx - 10, H * 0.5);
    ctx.lineTo(lx + 18, H - 22);
    ctx.stroke();

    const rx = W * 0.5 + 52 + i * 44;
    ctx.beginPath();
    ctx.moveTo(rx - 18, 22);
    ctx.lineTo(rx + 10, H * 0.5);
    ctx.lineTo(rx - 18, H - 22);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(key, tex);
  return tex;
}
