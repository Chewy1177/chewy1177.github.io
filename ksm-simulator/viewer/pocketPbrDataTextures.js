import * as THREE from 'three';

const TRACKK_GLYPHS = {
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

function makeRng(seedStart) {
  let seed = seedStart >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildMultiChannelPixelBuffers(
  size,
  height,
  albedoLuma,
  roughBase,
  slopeGain,
  repeatX,
  repeatY,
) {
  const albedoData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  const hAt = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const dx = (hAt(x + 1, y) - hAt(x - 1, y)) * slopeGain;
      const dy = (hAt(x, y + 1) - hAt(x, y - 1)) * slopeGain;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const k = idx * 4;

      // Subtle organic yarn heather centered near white (~186..255) so base material color multiplies cleanly.
      const lum = Math.max(186, Math.min(255, Math.round(albedoLuma[idx] * 255)));
      albedoData[k] = lum;
      albedoData[k + 1] = lum;
      albedoData[k + 2] = Math.min(255, lum + 2);
      albedoData[k + 3] = 255;

      normalData[k] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      normalData[k + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      normalData[k + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalData[k + 3] = 255;

      const rByte = Math.max(0, Math.min(255, Math.round(roughBase[idx] * 255)));
      roughData[k] = rByte;
      roughData[k + 1] = rByte;
      roughData[k + 2] = rByte;
      roughData[k + 3] = 255;
    }
  }

  return {
    albedo: { width: size, height: size, data: albedoData },
    normal: { width: size, height: size, data: normalData },
    roughness: { width: size, height: size, data: roughData },
    repeat: [repeatX, repeatY],
  };
}

function buildMultiChannelMapsFromPixels(pixels) {
  const setupTex = (px, isSrgb) => {
    const tex = new THREE.DataTexture(px.data, px.width, px.height, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(pixels.repeat[0], pixels.repeat[1]);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedoMap: setupTex(pixels.albedo, true),
    normalMap: setupTex(pixels.normal, false),
    roughnessMap: setupTex(pixels.roughness, false),
  };
}

const cachedPixelsBySize = new Map();
const cachedMapsBySize = new Map();

/**
 * Pure Uint8Array RGBA fabric weave pixel buffers (`256 | 512 | 1024`), zero DOM dependencies.
 * Repeats scale proportionally (`1024 / size`) so micro-ripstop (32px), 45-deg twill (16px),
 * and Kevlar honeycomb (8px) preserve identical physical stitch spacing with Round 10 +8% relief.
 */
export function buildWardrobePbrPixels(size = 256) {
  const N = size === 512 || size === 1024 ? size : 256;
  const cached = cachedPixelsBySize.get(N);
  if (cached) return cached;

  const repeatScale = 1024 / N;
  const rand = makeRng(20261125);

  const ripH = new Float32Array(N * N);
  const ripA = new Float32Array(N * N);
  const ripR = new Float32Array(N * N);

  const twH = new Float32Array(N * N);
  const twA = new Float32Array(N * N);
  const twR = new Float32Array(N * N);

  const kevH = new Float32Array(N * N);
  const kevA = new Float32Array(N * N);
  const kevR = new Float32Array(N * N);

  const twoPi = Math.PI * 2;
  for (let y = 0; y < N; y++) {
    const wy = (y / N) * twoPi;
    for (let x = 0; x < N; x++) {
      const idx = y * N + x;
      const wx = (x / N) * twoPi;
      const organicDrape =
        0.025 * Math.sin(wx * 3 + Math.cos(wy * 2)) + 0.015 * Math.cos(wy * 5 - wx * 2);

      // Ripstop (+8% relief & contrast)
      const cellX = x % 32;
      const cellY = y % 32;
      const onGrid = cellX < 2 || cellY < 2 ? 1 : 0;
      const fineCross =
        0.0605 * Math.sin((x % 4) * (Math.PI / 2)) * Math.sin((y % 4) * (Math.PI / 2));
      const g1 = (rand() - 0.5) * 0.036;
      ripH[idx] = 0.5 + onGrid * 0.205 + fineCross + g1;
      ripA[idx] = 0.94 + organicDrape * 0.65 - onGrid * 0.039 + g1 * 0.85;
      ripR[idx] = Math.max(0.38, Math.min(0.95, 0.7 - onGrid * 0.15 + organicDrape * 0.55 + g1));

      // Twill (45-deg weave at 16px period — smooth across 256..1024, zero Moire, +8% relief)
      const diag = ((x + y) % 16) / 16;
      const rib = Math.sin(diag * twoPi) * 0.124;
      const g2 = (rand() - 0.5) * 0.04;
      twH[idx] = 0.5 + rib + g2;
      twA[idx] = 0.935 + organicDrape * 0.7 - 0.028 * Math.sin(diag * twoPi) + g2 * 0.85;
      twR[idx] = Math.max(0.48, Math.min(0.96, 0.76 - 0.07 * Math.sin(diag * twoPi) + g2));

      // Kevlar honeycomb diamond weave (8x8 micro-cells, +8% relief)
      const hx = ((x % 8) / 8) * twoPi;
      const hy = ((y % 8) / 8) * twoPi;
      const diamond = Math.sin(hx + hy) * Math.sin(hx - hy) * 0.232;
      const g3 = (rand() - 0.5) * 0.048;
      kevH[idx] = 0.5 + diamond + g3;
      kevA[idx] = 0.94 + diamond * 0.13 + organicDrape * 0.4 + g3 * 0.65;
      kevR[idx] = Math.max(0.48, Math.min(0.96, 0.78 - diamond * 0.17 + g3));
    }
  }

  const built = {
    ripstop: buildMultiChannelPixelBuffers(
      N,
      ripH,
      ripA,
      ripR,
      1.36,
      6 * repeatScale,
      6 * repeatScale,
    ),
    twill: buildMultiChannelPixelBuffers(N, twH, twA, twR, 1.12, 5 * repeatScale, 7 * repeatScale),
    kevlar: buildMultiChannelPixelBuffers(
      N,
      kevH,
      kevA,
      kevR,
      1.71,
      6 * repeatScale,
      6 * repeatScale,
    ),
  };
  cachedPixelsBySize.set(N, built);
  return built;
}

/**
 * Create an owned set of DataTextures (ripstop, twill, kevlar) backed by cached CPU pixel buffers.
 * Safe to dispose per mounted rig without invalidating other rigs.
 */
export function createWardrobePbrMaps(size = 256) {
  const pixels = buildWardrobePbrPixels(size);
  return {
    ripstop: buildMultiChannelMapsFromPixels(pixels.ripstop),
    twill: buildMultiChannelMapsFromPixels(pixels.twill),
    kevlar: buildMultiChannelMapsFromPixels(pixels.kevlar),
  };
}

/** Generate cached micro-ripstop, 45-deg twill, and Kevlar PBR DataTextures (`256 | 512 | 1024`). */
export function getWardrobePbrMaps(size = 256) {
  const N = size === 512 || size === 1024 ? size : 256;
  const existing = cachedMapsBySize.get(N);
  if (existing) return existing;
  const built = createWardrobePbrMaps(N);
  cachedMapsBySize.set(N, built);
  return built;
}

/** Dispose every DataTexture inside a WardrobePbrMaps set created by `createWardrobePbrMaps`. */
export function disposeWardrobePbrMaps(maps) {
  if (!maps) return;
  for (const kind of ['ripstop', 'twill', 'kevlar']) {
    const set = maps[kind];
    if (!set) continue;
    set.albedoMap?.dispose();
    set.normalMap?.dispose();
    set.roughnessMap?.dispose();
  }
}

function fillRectRgba(rgba, texW, texH, x0, y0, w, h, c) {
  const xStart = Math.max(0, Math.floor(x0));
  const yStart = Math.max(0, Math.floor(y0));
  const xEnd = Math.min(texW, Math.ceil(x0 + w));
  const yEnd = Math.min(texH, Math.ceil(y0 + h));
  const a = c[3] / 255;
  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const k = (y * texW + x) * 4;
      if (a >= 0.999) {
        rgba[k] = c[0];
        rgba[k + 1] = c[1];
        rgba[k + 2] = c[2];
        rgba[k + 3] = 255;
      } else {
        rgba[k] = Math.round(rgba[k] * (1 - a) + c[0] * a);
        rgba[k + 1] = Math.round(rgba[k + 1] * (1 - a) + c[1] * a);
        rgba[k + 2] = Math.round(rgba[k + 2] * (1 - a) + c[2] * a);
        rgba[k + 3] = 255;
      }
    }
  }
}

/**
 * Pure Uint8Array RGBA text rasterizer for zero-DOM WebGL targets and Node unit tests.
 */
export function drawWordmarkRgba(
  rgba,
  texW,
  texH,
  text,
  centerX,
  centerY,
  targetW,
  targetH,
  color,
  options = {},
) {
  const chars = [...text];
  const colsPerChar = chars.map((ch) => (TRACKK_GLYPHS[ch]?.[0].length ?? 5) + 1);
  const totalCols = Math.max(1, colsPerChar.reduce((a, b) => a + b, 0) - 1);
  const rows = 7;
  const pxW = targetW / totalCols;
  const pxH = targetH / rows;
  let colCursor = 0;

  for (let ci = 0; ci < chars.length; ci++) {
    const bmp = TRACKK_GLYPHS[chars[ci]] ?? TRACKK_GLYPHS[' '];
    const gw = bmp[0].length;
    for (let r = 0; r < rows; r++) {
      for (let gcol = 0; gcol < gw; gcol++) {
        if (bmp[r][gcol] !== '1') continue;
        const u = (colCursor + gcol) / totalCols - 0.5;
        const v = r / rows - 0.5;
        if (options.vertical) {
          const rx = centerX + v * targetH;
          const ry = centerY + (options.mirrorX ? -u : u) * targetW;
          fillRectRgba(rgba, texW, texH, rx, ry, pxH + 1, pxW + 1, color);
        } else {
          const rx = centerX + (options.mirrorX ? -u : u) * targetW;
          const ry = centerY + v * targetH;
          fillRectRgba(rgba, texW, texH, rx, ry, pxW + 1, pxH + 1, color);
        }
      }
    }
    colCursor += gw + 1;
  }
}

/**
 * Generate a 1024x256 matte-black sintered P-Tex running-base texture with fine grind lines
 * and giant #9BCC15 TRACKK lettering. Uses CanvasTexture when DOM 2D canvas is available,
 * and falls back cleanly to a pure Uint8Array DataTexture in Node / headless contexts.
 */
export function createBigBaseWordmarkTexture({
  width = 1024,
  height = 256,
  fontPx = 162,
  mirrorX = false,
  forceDataTexture = false,
} = {}) {
  if (!forceDataTexture && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#10141a';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      for (let y = 4; y < height; y += 6) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(155, 204, 21, 0.62)';
      ctx.fillRect(24, 14, width - 48, 5);
      ctx.fillRect(24, height - 19, width - 48, 5);

      ctx.save();
      ctx.translate(width / 2, height / 2 + 4);
      if (mirrorX) ctx.scale(-1, 1);
      ctx.font = `900 ${fontPx}px "Sora", system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#9BCC15';
      ctx.fillText('T R A C K K', 0, 0, width - 140);
      ctx.restore();

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      return tex;
    }
  }

  const w = forceDataTexture ? Math.min(width, 512) : width;
  const h = forceDataTexture ? Math.min(height, 128) : height;
  const rgba = new Uint8Array(w * h * 4);
  fillRectRgba(rgba, w, h, 0, 0, w, h, [16, 20, 26, 255]);
  for (let y = 4; y < h; y += 6) {
    fillRectRgba(rgba, w, h, 0, y, w, 1, [255, 255, 255, 10]);
  }
  const marginX = Math.max(8, Math.round((24 / 1024) * w));
  const barY = Math.max(4, Math.round((14 / 256) * h));
  const barH = Math.max(2, Math.round((5 / 256) * h));
  fillRectRgba(rgba, w, h, marginX, barY, w - marginX * 2, barH, [155, 204, 21, 158]);
  fillRectRgba(rgba, w, h, marginX, h - barY - barH, w - marginX * 2, barH, [155, 204, 21, 158]);
  drawWordmarkRgba(
    rgba,
    w,
    h,
    'T R A C K K',
    w * 0.5,
    h * 0.52,
    w * 0.72,
    h * 0.44,
    [155, 204, 21, 255],
    { mirrorX },
  );
  const tex = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generate #9BCC15 topsheet decal texture with #17251B TRACKK wordmark.
 * Uses CanvasTexture when DOM 2D canvas is available, else a pure Uint8Array DataTexture.
 */
export function createBoardWordmarkTexture(forceDataTexture = false) {
  if (!forceDataTexture && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#9BCC15';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#17251B';
      ctx.font = '900 84px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TRACKK', 256, 66);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }
  }
  const W = 256;
  const H = 64;
  const rgba = new Uint8Array(W * H * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 0x9b;
    rgba[i + 1] = 0xcc;
    rgba[i + 2] = 0x15;
    rgba[i + 3] = 255;
  }
  drawWordmarkRgba(
    rgba,
    W,
    H,
    'TRACKK',
    W * 0.5,
    H * 0.52,
    W * 0.78,
    H * 0.62,
    [0x17, 0x25, 0x1b, 255],
  );
  const tex = new THREE.DataTexture(rgba, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
