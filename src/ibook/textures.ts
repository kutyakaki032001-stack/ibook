import * as THREE from 'three';
import { KeyDef } from './keyboardLayout';

/**
 * Deterministic 2D value noise & FBM for authentic frosted polycarbonate grain,
 * subtle cloudy mold variation, fine micro-scratches, and gentle edge wear.
 */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise2(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

export interface MicroWearMaps {
  frostedRoughnessMap: THREE.DataTexture;
  glossyRoughnessMap: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
}

/**
 * Generates non-uniform procedural roughness, bump, and tangent-space normal maps:
 * - Subtle cloudy polycarbonate density variation
 * - Fine micro-scratches from light historical use
 * - Subtle oily smudge patches & micro-grain bead texture
 */
export function createPlasticMicroWearMaps(size = 256): MicroWearMaps {
  const frostedRoughData = new Uint8Array(size * size * 4);
  const glossyRoughData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);

  // Pre-generate deterministic micro-scratch segments
  const scratches: Array<{ x1: number; y1: number; x2: number; y2: number; w: number; d: number }> = [];
  for (let i = 0; i < 65; i++) {
    const cx = hash2(i, 11.3) * size;
    const cy = hash2(i, 29.7) * size;
    const ang = hash2(i, 47.1) * Math.PI * 2;
    const len = 8 + hash2(i, 73.9) * 38;
    scratches.push({
      x1: cx - Math.cos(ang) * len * 0.5,
      y1: cy - Math.sin(ang) * len * 0.5,
      x2: cx + Math.cos(ang) * len * 0.5,
      y2: cy + Math.sin(ang) * len * 0.5,
      w: 0.7 + hash2(i, 91.2) * 1.0,
      d: 0.14 + hash2(i, 105.4) * 0.18,
    });
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // Cloudy polycarbonate fbm + fine sandblasted bead grain
      const cloud = fbm(u * 6.5, v * 6.5, 4);
      const smudge = fbm(u * 2.8 + 13.1, v * 2.8 + 7.4, 3);
      const microGrain = hash2(x * 0.91, y * 0.91);

      // Compute scratch contribution
      let scratchVal = 0;
      for (let s = 0; s < scratches.length; s++) {
        const sc = scratches[s];
        const dx = sc.x2 - sc.x1;
        const dy = sc.y2 - sc.y1;
        const l2 = dx * dx + dy * dy;
        const t = Math.max(0, Math.min(1, ((x - sc.x1) * dx + (y - sc.y1) * dy) / l2));
        const px = sc.x1 + t * dx;
        const py = sc.y1 + t * dy;
        const dist = Math.hypot(x - px, y - py);
        if (dist < sc.w) {
          scratchVal = Math.max(scratchVal, (1 - dist / sc.w) * sc.d);
        }
      }

      // Frosted white polycarbonate: roughness varies organically between ~0.28 and ~0.50
      const frostedR = Math.max(
        0.24,
        Math.min(0.62, 0.34 + (cloud - 0.5) * 0.16 + (microGrain - 0.5) * 0.05 - (smudge - 0.5) * 0.08 + scratchVal * 0.35),
      );
      // Glossy Tangerine polycarbonate: lower roughness (~0.10 to ~0.24) with micro-scratches/smudges
      const glossyR = Math.max(
        0.08,
        Math.min(0.32, 0.13 + (cloud - 0.5) * 0.06 + (smudge > 0.58 ? -0.03 : 0.02) + scratchVal * 0.4),
      );

      // Heightfield for bump/normal
      const h = 0.5 + (cloud - 0.5) * 0.14 + (microGrain - 0.5) * 0.12 - scratchVal * 0.45;
      heightField[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const frByte = Math.round(frostedR * 255);
      const glByte = Math.round(glossyR * 255);
      const bByte = Math.round(Math.max(0, Math.min(1, h)) * 255);

      frostedRoughData[idx] = frByte;
      frostedRoughData[idx + 1] = frByte;
      frostedRoughData[idx + 2] = frByte;
      frostedRoughData[idx + 3] = 255;

      glossyRoughData[idx] = glByte;
      glossyRoughData[idx + 1] = glByte;
      glossyRoughData[idx + 2] = glByte;
      glossyRoughData[idx + 3] = 255;

      bumpData[idx] = bByte;
      bumpData[idx + 1] = bByte;
      bumpData[idx + 2] = bByte;
      bumpData[idx + 3] = 255;
    }
  }

  // Tangent-space normal map from heightfield via central differences
  const normalData = new Uint8Array(size * size * 4);
  const strength = 1.8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const makeTex = (data: Uint8Array) => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 2.5);
    tex.needsUpdate = true;
    return tex;
  };

  return {
    frostedRoughnessMap: makeTex(frostedRoughData),
    glossyRoughnessMap: makeTex(glossyRoughData),
    bumpMap: makeTex(bumpData),
    normalMap: makeTex(normalData),
  };
}

/**
 * Generates a high-DPI 1024x1024 atlas containing all 77 keycap legends.
 * Atlas grid: 10 columns x 8 rows (80 slots), cell size = 102.4 x 128 px.
 */
export const KEY_ATLAS_COLS = 10;
export const KEY_ATLAS_ROWS = 8;

export function createKeyboardLegendAtlas(
  keys: KeyDef[],
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const width = 1024;
  const height = 1024;
  const cellW = width / KEY_ATLAS_COLS;
  const cellH = height / KEY_ATLAS_ROWS;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Milky frosted white translucent keycap background with very faint warm edge tint
  ctx.fillStyle = '#f2ede8';
  ctx.fillRect(0, 0, width, height);

  const inkDark = '#29221d';
  const inkOrange = '#f55e06'; // Unified Tangerine hue ~22° fn sub-legends

  for (const key of keys) {
    const col = key.atlasIndex % KEY_ATLAS_COLS;
    const row = Math.floor(key.atlasIndex / KEY_ATLAS_COLS);
    const x0 = col * cellW;
    const y0 = row * cellH;

    // Subtle concave dish shading inside keycap top with faint warm translucent rim tint
    const grad = ctx.createRadialGradient(
      x0 + cellW * 0.5,
      y0 + cellH * 0.5,
      cellW * 0.08,
      x0 + cellW * 0.5,
      y0 + cellH * 0.5,
      cellW * 0.65,
    );
    grad.addColorStop(0, '#ece8e5');
    grad.addColorStop(0.78, '#f5f1ec');
    grad.addColorStop(1, '#fae9da');
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);

    // Draw special icons or text legends
    ctx.textBaseline = 'middle';

    if (key.id === 'space') continue;

    // Command key: Apple + clover symbol
    if (key.fnIcon === 'cmd') {
      ctx.fillStyle = inkDark;
      ctx.font = '600 26px "Plus Jakarta Sans", "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⌘', x0 + cellW * 0.68, y0 + cellH * 0.66);
      // Draw mini Apple glyph on left
      drawMiniApple(ctx, x0 + cellW * 0.34, y0 + cellH * 0.64, 12, inkDark);
      continue;
    }

    // Function row keys (F1..F12)
    if (key.row === 0) {
      if (key.fnLabel) {
        ctx.fillStyle = inkOrange;
        ctx.font = '600 18px "DM Sans", sans-serif';
        ctx.textAlign = key.fnIcon ? 'right' : 'center';
        ctx.fillText(
          key.fnLabel,
          key.fnIcon ? x0 + cellW * 0.84 : x0 + cellW * 0.5,
          y0 + cellH * 0.55,
        );
      }
      if (key.primary) {
        ctx.fillStyle = inkDark;
        ctx.font = '600 17px "DM Sans", sans-serif';
        ctx.textAlign = key.fnLabel ? 'left' : 'center';
        const lines = key.primary.split('\n');
        lines.forEach((ln, i) => {
          ctx.fillText(
            ln,
            key.fnLabel ? x0 + cellW * 0.14 : x0 + cellW * 0.5,
            y0 + cellH * (lines.length > 1 ? 0.4 + i * 0.24 : 0.55),
          );
        });
      }
      if (key.fnIcon) {
        drawKeyFunctionIcon(ctx, key.fnIcon, x0 + cellW * 0.32, y0 + cellH * 0.55, inkDark);
      }
      continue;
    }

    // Arrow cluster
    if (
      key.fnIcon === 'arrowUp' ||
      key.fnIcon === 'arrowDown' ||
      key.fnIcon === 'arrowLeft' ||
      key.fnIcon === 'arrowRight'
    ) {
      const glyph =
        key.fnIcon === 'arrowUp'
          ? '▲'
          : key.fnIcon === 'arrowDown'
            ? '▼'
            : key.fnIcon === 'arrowLeft'
              ? '◀'
              : '▶';
      ctx.fillStyle = inkDark;
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(glyph, x0 + cellW * 0.5, y0 + cellH * 0.34);

      if (key.fnLabel) {
        ctx.fillStyle = inkOrange;
        ctx.font = '600 15px "DM Sans", sans-serif';
        ctx.fillText(key.fnLabel, x0 + cellW * 0.5, y0 + cellH * 0.72);
      }
      continue;
    }

    // Modifier / word keys (tab, caps lock, shift, delete, return, fn, ctrl, option, enter)
    if (
      key.id === 'fn' ||
      key.id === 'ctrl' ||
      key.id === 'lopt' ||
      key.id === 'ropt' ||
      key.id === 'tab' ||
      key.id === 'caps' ||
      key.id === 'lshift' ||
      key.id === 'rshift' ||
      key.id === 'delete' ||
      key.id === 'return' ||
      key.id === 'renter'
    ) {
      const isRight = key.align === 'bottomRight';
      ctx.textAlign = isRight ? 'right' : 'left';
      const tx = isRight ? x0 + cellW * 0.86 : x0 + cellW * 0.14;

      if (key.fnLabel === 'fn') {
        ctx.fillStyle = inkOrange;
        ctx.font = '600 20px "DM Sans", sans-serif';
        ctx.fillText('fn', tx, y0 + cellH * 0.72);
      } else {
        if (key.shift) {
          ctx.fillStyle = inkDark;
          ctx.font = '500 15px "DM Sans", sans-serif';
          ctx.fillText(key.shift, tx, y0 + cellH * 0.28);
        }
        if (key.primary) {
          ctx.fillStyle = inkDark;
          ctx.font = '500 17px "DM Sans", sans-serif';
          ctx.fillText(key.primary, tx, y0 + cellH * 0.72);
        }
      }
      continue;
    }

    // Standard character / number keys
    if (key.shift) {
      // Top-center shift symbol, bottom-center primary symbol
      ctx.fillStyle = inkDark;
      ctx.textAlign = 'center';
      ctx.font = '500 20px "DM Sans", sans-serif';
      ctx.fillText(key.shift, x0 + cellW * 0.5, y0 + cellH * 0.30);
      ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(key.primary ?? '', x0 + cellW * 0.5, y0 + cellH * 0.68);
    } else {
      // Single alpha character
      ctx.fillStyle = inkDark;
      ctx.textAlign = 'center';
      ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(key.primary ?? '', x0 + cellW * 0.5, y0 + cellH * 0.48);
    }

    // Orange fn embedded numpad sub-legend on bottom-right
    if (key.fnLabel) {
      ctx.fillStyle = inkOrange;
      ctx.textAlign = 'right';
      ctx.font = '700 17px "DM Sans", sans-serif';
      ctx.fillText(key.fnLabel, x0 + cellW * 0.84, y0 + cellH * 0.78);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

function drawMiniApple(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-r * 0.25, 0, r * 0.55, 0, Math.PI * 2);
  ctx.arc(r * 0.25, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  // Stem leaf
  ctx.beginPath();
  ctx.ellipse(r * 0.12, -r * 0.85, r * 0.24, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKeyFunctionIcon(
  ctx: CanvasRenderingContext2D,
  icon: NonNullable<KeyDef['fnIcon']>,
  cx: number,
  cy: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  if (icon === 'brightDown' || icon === 'brightUp') {
    const rad = icon === 'brightUp' ? 5 : 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    const rays = 8;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (rad + 2.5), cy + Math.sin(a) * (rad + 2.5));
      ctx.lineTo(cx + Math.cos(a) * (rad + (icon === 'brightUp' ? 6 : 4)), cy + Math.sin(a) * (rad + (icon === 'brightUp' ? 6 : 4)));
      ctx.stroke();
    }
  } else {
    // Speaker icon
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 3);
    ctx.lineTo(cx - 2, cy - 3);
    ctx.lineTo(cx + 3, cy - 7);
    ctx.lineTo(cx + 3, cy + 7);
    ctx.lineTo(cx - 2, cy + 3);
    ctx.lineTo(cx - 6, cy + 3);
    ctx.closePath();
    ctx.fill();
    if (icon === 'volUp') {
      ctx.beginPath();
      ctx.arc(cx + 4, cy, 5, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 4, cy, 8, -0.7, 0.7);
      ctx.stroke();
    } else if (icon === 'volDown') {
      ctx.beginPath();
      ctx.arc(cx + 4, cy, 4.5, -0.6, 0.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Generates radial perforated speaker grille texture (color + bump).
 */
export function createSpeakerGrilleTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#d4dae2';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Concentric rings of micro perforations matching real iBook speaker disc
  const rings = [0, 18, 36, 54, 72, 90, 108];
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const r = rings[rIdx];
    const count = r === 0 ? 1 : Math.round((2 * Math.PI * r) / 14);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rIdx * 0.22;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;

      cCtx.fillStyle = '#242933';
      cCtx.beginPath();
      cCtx.arc(px, py, 3.5, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = '#181818';
      bCtx.beginPath();
      bCtx.arc(px, py, 3.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates etched power button texture (`⏻`).
 */
export function createPowerIconTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dde2ea';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#474e5a';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2 + 4, 24, -Math.PI * 0.34, Math.PI * 1.34);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(size / 2, size / 2 - 26);
  ctx.lineTo(size / 2, size / 2 - 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates "iBook" wordmark decal texture for the inner bezel above the screen.
 */
export function createBezelWordmarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 960;
  const h = 440;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Authentic 1999 Apple Garamond Light/Book Condensed glyph paths in normalized cap-height [0..100] units.
  const scale = 3.55; // cap height = 355px inside 440px height (~80.7% vertical fill)
  // Word span across x = [2.4 .. 216.2] -> ~213.8 units wide (~759px, ~79% of 960px width)
  const wordWidthUnits = 218.5;
  const offsetX = (w - wordWidthUnits * scale) * 0.5;
  const offsetY = (h - 101.2 * scale) * 0.5;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#1d2128';

  const drawI = (ox: number) => {
    // Garamond low-sitting oval dot
    ctx.beginPath();
    ctx.ellipse(ox + 11.1, 19.6, 3.9, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stem + angled Garamond top flag + bracketed baseline serif
    ctx.beginPath();
    ctx.moveTo(ox + 2.4, 46.4);
    ctx.lineTo(ox + 12.6, 40.6);
    ctx.lineTo(ox + 14.5, 40.6);
    ctx.lineTo(ox + 14.5, 93.8);
    ctx.quadraticCurveTo(ox + 14.8, 97.6, ox + 19.6, 98.2);
    ctx.lineTo(ox + 19.6, 100.0);
    ctx.lineTo(ox + 2.4, 100.0);
    ctx.lineTo(ox + 2.4, 98.2);
    ctx.quadraticCurveTo(ox + 7.5, 97.6, ox + 7.8, 93.8);
    ctx.lineTo(ox + 7.8, 48.2);
    ctx.quadraticCurveTo(ox + 5.0, 47.4, ox + 2.4, 47.5);
    ctx.closePath();
    ctx.fill();
  };

  const drawB = (ox: number) => {
    ctx.beginPath();
    // Outer contour (condensed Apple Garamond B: smaller upper bowl, fuller lower bowl)
    ctx.moveTo(ox + 2.5, 0.0);
    ctx.lineTo(ox + 23.0, 0.0);
    ctx.bezierCurveTo(ox + 35.8, 0.0, ox + 43.2, 9.0, ox + 43.2, 22.8);
    ctx.bezierCurveTo(ox + 43.2, 35.4, ox + 37.8, 43.8, ox + 29.8, 46.6);
    ctx.bezierCurveTo(ox + 39.4, 48.8, ox + 47.2, 57.5, ox + 47.2, 74.0);
    ctx.bezierCurveTo(ox + 47.2, 88.4, ox + 40.2, 100.0, ox + 26.2, 100.0);
    ctx.lineTo(ox + 2.5, 100.0);
    ctx.lineTo(ox + 2.5, 98.1);
    ctx.quadraticCurveTo(ox + 8.6, 97.4, ox + 9.0, 93.2);
    ctx.lineTo(ox + 9.0, 6.8);
    ctx.quadraticCurveTo(ox + 8.6, 2.6, ox + 2.5, 1.9);
    ctx.closePath();

    // Upper bowl counter
    ctx.moveTo(ox + 16.2, 4.1);
    ctx.lineTo(ox + 19.6, 4.1);
    ctx.bezierCurveTo(ox + 29.6, 4.1, ox + 35.4, 11.2, ox + 35.4, 23.4);
    ctx.bezierCurveTo(ox + 35.4, 36.0, ox + 29.0, 44.4, ox + 19.0, 44.5);
    ctx.lineTo(ox + 16.2, 44.5);
    ctx.closePath();

    // Lower bowl counter
    ctx.moveTo(ox + 16.2, 48.6);
    ctx.lineTo(ox + 20.8, 48.6);
    ctx.bezierCurveTo(ox + 32.4, 48.6, ox + 38.8, 57.8, ox + 38.8, 73.5);
    ctx.bezierCurveTo(ox + 38.8, 88.2, ox + 32.0, 95.8, ox + 20.6, 95.8);
    ctx.lineTo(ox + 16.2, 95.8);
    ctx.closePath();

    ctx.fill('evenodd');
  };

  const drawO = (ox: number) => {
    const cx = ox + 19.2;
    const cy = 70.85;
    const rxOut = 17.2;
    const ryOut = 30.35;
    const k = 0.56;

    ctx.beginPath();
    ctx.moveTo(cx, cy - ryOut);
    ctx.bezierCurveTo(cx + rxOut * k, cy - ryOut, cx + rxOut, cy - ryOut * k, cx + rxOut, cy);
    ctx.bezierCurveTo(cx + rxOut, cy + ryOut * k, cx + rxOut * k, cy + ryOut, cx, cy + ryOut);
    ctx.bezierCurveTo(cx - rxOut * k, cy + ryOut, cx - rxOut, cy + ryOut * k, cx - rxOut, cy);
    ctx.bezierCurveTo(cx - rxOut, cy - ryOut * k, cx - rxOut * k, cy - ryOut, cx, cy - ryOut);
    ctx.closePath();

    // Inner counter rotated slightly counter-clockwise for Garamond calligraphic axis
    const rxIn = 9.5;
    const ryIn = 26.1;
    const tilt = -0.15;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const rotPt = (lx: number, ly: number): [number, number] => [
      cx + lx * cosT - ly * sinT,
      cy + lx * sinT + ly * cosT,
    ];

    const pTop = rotPt(0, -ryIn);
    const pRight = rotPt(rxIn, 0);
    const pBot = rotPt(0, ryIn);
    const pLeft = rotPt(-rxIn, 0);

    const cTR1 = rotPt(rxIn * k, -ryIn);
    const cTR2 = rotPt(rxIn, -ryIn * k);
    const cRB1 = rotPt(rxIn, ryIn * k);
    const cRB2 = rotPt(rxIn * k, ryIn);
    const cBL1 = rotPt(-rxIn * k, ryIn);
    const cBL2 = rotPt(-rxIn, ryIn * k);
    const cLT1 = rotPt(-rxIn, -ryIn * k);
    const cLT2 = rotPt(-rxIn * k, -ryIn);

    ctx.moveTo(pTop[0], pTop[1]);
    ctx.bezierCurveTo(cTR1[0], cTR1[1], cTR2[0], cTR2[1], pRight[0], pRight[1]);
    ctx.bezierCurveTo(cRB1[0], cRB1[1], cRB2[0], cRB2[1], pBot[0], pBot[1]);
    ctx.bezierCurveTo(cBL1[0], cBL1[1], cBL2[0], cBL2[1], pLeft[0], pLeft[1]);
    ctx.bezierCurveTo(cLT1[0], cLT1[1], cLT2[0], cLT2[1], pTop[0], pTop[1]);
    ctx.closePath();

    ctx.fill('evenodd');
  };

  const drawK = (ox: number) => {
    // Tall ascender stem with Garamond head serif & baseline serif
    ctx.beginPath();
    ctx.moveTo(ox + 2.2, 6.0);
    ctx.lineTo(ox + 12.8, 0.8);
    ctx.lineTo(ox + 14.8, 0.8);
    ctx.lineTo(ox + 14.8, 93.8);
    ctx.quadraticCurveTo(ox + 15.2, 97.6, ox + 20.2, 98.2);
    ctx.lineTo(ox + 20.2, 100.0);
    ctx.lineTo(ox + 2.2, 100.0);
    ctx.lineTo(ox + 2.2, 98.2);
    ctx.quadraticCurveTo(ox + 7.5, 97.6, ox + 7.8, 93.8);
    ctx.lineTo(ox + 7.8, 8.0);
    ctx.quadraticCurveTo(ox + 5.0, 7.2, ox + 2.2, 7.4);
    ctx.closePath();
    ctx.fill();

    // Diagonal upper arm + lower kicking leg with crisp serifs
    ctx.beginPath();
    ctx.moveTo(ox + 14.5, 67.8);
    ctx.lineTo(ox + 30.8, 44.6);
    ctx.quadraticCurveTo(ox + 31.4, 43.3, ox + 26.2, 43.1);
    ctx.lineTo(ox + 26.2, 41.4);
    ctx.lineTo(ox + 40.6, 41.4);
    ctx.lineTo(ox + 40.6, 43.1);
    ctx.quadraticCurveTo(ox + 36.0, 43.5, ox + 34.4, 45.4);
    ctx.lineTo(ox + 21.8, 63.2);
    ctx.lineTo(ox + 36.5, 94.8);
    ctx.quadraticCurveTo(ox + 38.0, 97.8, ox + 42.2, 98.2);
    ctx.lineTo(ox + 42.2, 100.0);
    ctx.lineTo(ox + 27.2, 100.0);
    ctx.lineTo(ox + 27.2, 98.2);
    ctx.quadraticCurveTo(ox + 30.2, 97.6, ox + 29.2, 95.0);
    ctx.lineTo(ox + 17.6, 68.8);
    ctx.lineTo(ox + 14.5, 72.2);
    ctx.closePath();
    ctx.fill();
  };

  drawI(0.0);
  drawB(21.5);
  drawO(72.5);
  drawO(114.5);
  drawK(157.0);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates left-side port silkscreen icon strip or individual icon badge.
 */
export function createPortIconTexture(
  kind: 'modem' | 'ethernet' | 'usb' | 'firewire' | 'headphone',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const color = kind === 'modem' || kind === 'ethernet' ? '#58606c' : '#ffffff';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'modem') {
    // Telephone handset silhouette
    ctx.beginPath();
    ctx.arc(64, 72, 30, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillRect(30, 56, 16, 12);
    ctx.fillRect(82, 56, 16, 12);
  } else if (kind === 'ethernet') {
    // <···> network icon
    ctx.beginPath();
    ctx.moveTo(42, 46);
    ctx.lineTo(24, 64);
    ctx.lineTo(42, 82);
    ctx.moveTo(86, 46);
    ctx.lineTo(104, 64);
    ctx.lineTo(86, 82);
    ctx.stroke();
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.arc(64 + dx, 64, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'usb') {
    // USB trident
    ctx.beginPath();
    ctx.moveTo(22, 64);
    ctx.lineTo(96, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(24, 64, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(96, 56);
    ctx.lineTo(110, 64);
    ctx.lineTo(96, 72);
    ctx.closePath();
    ctx.fill();
    // Upper branch
    ctx.beginPath();
    ctx.moveTo(44, 64);
    ctx.lineTo(58, 42);
    ctx.lineTo(78, 42);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(82, 42, 6, 0, Math.PI * 2);
    ctx.fill();
    // Lower branch
    ctx.beginPath();
    ctx.moveTo(56, 64);
    ctx.lineTo(70, 86);
    ctx.lineTo(86, 86);
    ctx.stroke();
    ctx.fillRect(84, 80, 12, 12);
  } else if (kind === 'firewire') {
    // FireWire 400 radiating circle
    ctx.beginPath();
    ctx.arc(64, 68, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(46, 50);
    ctx.lineTo(30, 34);
    ctx.moveTo(54, 42);
    ctx.lineTo(38, 26);
    ctx.moveTo(82, 50);
    ctx.lineTo(98, 34);
    ctx.moveTo(52, 92);
    ctx.lineTo(76, 92);
    ctx.moveTo(52, 104);
    ctx.lineTo(76, 104);
    ctx.stroke();
  } else {
    // Headphone / sound out ((o))
    ctx.beginPath();
    ctx.arc(64, 64, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 64, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 64, 28, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 64, 28, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates authentic bottom regulatory & serial sticker label visible under/on the battery bay cover.
 */
export function createBottomRegulatoryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(34, 39, 48, 0.85)';
  ctx.textBaseline = 'middle';

  // Left block
  ctx.textAlign = 'left';
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.fillText('Designed by Apple in California', 90, 88);
  ctx.font = '500 11px "DM Sans", sans-serif';
  ctx.fillStyle = 'rgba(42, 48, 58, 0.78)';
  ctx.fillText('This product complies with the requirements of European Directives 73/23/EEC and 89/336/EEC.', 90, 114);
  ctx.fillText('Complies with the Canadian ICES-003 Class B specifications.', 90, 130);

  // Center block
  ctx.fillStyle = 'rgba(34, 39, 48, 0.88)';
  ctx.textAlign = 'center';
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.fillText('Family No.: M2453', 512, 62);
  ctx.font = '500 17px "DM Sans", sans-serif';
  ctx.fillText('24V ⎓ 1.875A max', 440, 112);

  // Right block
  ctx.textAlign = 'left';
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.fillText('Assembled in Taiwan', 705, 88);
  ctx.font = '700 20px "DM Sans", sans-serif';
  ctx.fillText('FC   CE   VCCI', 705, 128);

  // Barcode sticker at bottom center
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.fillRect(422, 188, 180, 42);
  ctx.fillStyle = '#22252a';
  for (let i = 0; i < 42; i++) {
    const bx = 432 + i * 3.8;
    const bw = (i * 7) % 3 === 0 ? 2.2 : 1.1;
    ctx.fillRect(bx, 194, bw, 22);
  }
  ctx.font = '500 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('UV941C38H78', 512, 224);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft elliptical studio contact shadow texture for the floor plane.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
