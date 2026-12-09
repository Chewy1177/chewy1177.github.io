// Illustrative surface relief in metres; never measured snowpack depth.
export const SNOW_SURFACES = {
  groomed: { label: 'Groomed', color: 0xf5f9ff, roughness: 0.88, relief: 0.006 },
  powder: { label: 'Powder', color: 0xf8fbff, roughness: 1, relief: 0.065 },
  packed: { label: 'Packed', color: 0xe9f0f6, roughness: 0.76, relief: 0.018 },
  ice: { label: 'Ice', color: 0xcbdfee, roughness: 0.16, relief: 0.005 },
  slush: { label: 'Slush', color: 0xdce5e9, roughness: 0.36, relief: 0.035 },
};
const SIZE = 256,
  TILE_M = 4;
const wrap = (x, size) => ((x % size) + size) % size;
const smooth = (x) => x * x * (3 - 2 * x);
function noise(x, y, cells) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = smooth(x - a),
    v = smooth(y - b);
  const value = (i, j) => {
    const n =
      Math.sin(wrap(i, cells) * 127.1 + wrap(j, cells) * 311.7 + cells * 17.13) * 43758.5453;
    return n - Math.floor(n);
  };
  const top = value(a, b) * (1 - u) + value(a + 1, b) * u;
  const bottom = value(a, b + 1) * (1 - u) + value(a + 1, b + 1) * u;
  return top * (1 - v) + bottom * v;
}

export function snowSurfacePixels(preset) {
  if (!Object.hasOwn(SNOW_SURFACES, preset)) throw new Error('Unknown snow surface');
  const heights = new Float32Array(SIZE * SIZE),
    grain = new Float32Array(heights.length);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE,
        v = y / SIZE,
        i = y * SIZE + x;
      const soft = noise(u * 8, v * 8, 8),
        lumps = noise(u * 32, v * 32, 32);
      grain[i] = noise(u * 128, v * 128, 128);
      const grooves = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 64);
      const scratches = Math.pow(0.5 + 0.5 * Math.sin((u * 37 + v * 19) * Math.PI * 2), 20);
      heights[i] =
        preset === 'groomed'
          ? grooves * 0.8 + grain[i] * 0.2
          : preset === 'powder'
            ? soft * 0.85 + lumps * 0.13 + grain[i] * 0.02
            : preset === 'ice'
              ? soft * 0.5 + scratches * 0.3 + grain[i] * 0.2
              : soft * 0.45 + lumps * 0.4 + grain[i] * 0.15;
    }
  const color = new Uint8Array(heights.length * 4),
    normal = new Uint8Array(color.length),
    roughness = new Uint8Array(color.length);
  const surface = SNOW_SURFACES[preset],
    texelM = TILE_M / SIZE;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x,
        at = (a, b) => heights[wrap(b, SIZE) * SIZE + wrap(a, SIZE)];
      const dx = ((at(x + 1, y) - at(x - 1, y)) * surface.relief) / (2 * texelM);
      const dy = ((at(x, y + 1) - at(x, y - 1)) * surface.relief) / (2 * texelM);
      const length = Math.hypot(dx, dy, 1);
      normal.set(
        [
          Math.round((1 - dx / length) * 127.5),
          Math.round((1 - dy / length) * 127.5),
          Math.round((1 + 1 / length) * 127.5),
          255,
        ],
        i * 4,
      );
      // Darker hollows and fine grains accompany the lighting relief.
      const tint = Math.round(
        255 - (1 - heights[i]) * (preset === 'ice' ? 26 : 15) - (1 - grain[i]) * 5,
      );
      color.set([tint, tint, 255 - (255 - tint) * 0.7, 255], i * 4);
      const r = Math.round(255 * (0.85 + grain[i] * 0.15));
      roughness.set([r, r, r, 255], i * 4);
    }
  return { color, normal, roughness, size: SIZE, tileM: TILE_M };
}

export function installSnowSurface(THREE, mesh) {
  const positions = mesh.geometry.getAttribute('position'),
    uv = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++)
    uv.set([positions.getX(i) / TILE_M, positions.getZ(i) / TILE_M], i * 2);
  mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // A small illustrative sky reflection lets ice/slush read as wet, without an asset download.
  const sky = new Uint8Array(128 * 64 * 4);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 128; x++) {
      const up = Math.cos((y / 63) * Math.PI),
        sun = Math.exp(-((x / 128 - 0.65) ** 2 + (y / 64 - 0.3) ** 2) * 1200);
      const brightness = up > 0 ? 0.55 + (1 - up) * 0.3 : 0.75;
      sky.set(
        [
          Math.min(255, brightness * 215 + sun * 70),
          Math.min(255, brightness * 232 + sun * 55),
          Math.min(255, brightness * 255 + sun * 35),
          255,
        ],
        (y * 128 + x) * 4,
      );
    }
  const environment = new THREE.DataTexture(sky, 128, 64);
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.colorSpace = THREE.SRGBColorSpace;
  environment.needsUpdate = true;
  mesh.material.envMap = environment;
  mesh.material.envMapIntensity = 0.55;
  let textures = [],
    preset = 'groomed',
    relief = 1;
  function setPreset(value) {
    if (!Object.hasOwn(SNOW_SURFACES, value)) return false;
    const pixels = snowSurfacePixels(value),
      material = mesh.material;
    textures.forEach((texture) => texture.dispose());
    textures = ['color', 'normal', 'roughness'].map((key) => {
      const texture = new THREE.DataTexture(pixels[key], SIZE, SIZE);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.colorSpace = key === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.needsUpdate = true;
      return texture;
    });
    material.map = textures[0];
    material.normalMap = textures[1];
    material.roughnessMap = textures[2];
    material.color.setHex(SNOW_SURFACES[value].color);
    material.roughness = SNOW_SURFACES[value].roughness;
    material.normalScale.set(relief, relief);
    material.needsUpdate = true;
    preset = value;
    return true;
  }
  setPreset(preset);
  return {
    setPreset,
    setRelief(value) {
      if (!Number.isFinite(value)) return false;
      relief = Math.max(0, Math.min(2, value));
      mesh.material.normalScale.set(relief, relief);
      return true;
    },
    get preset() {
      return preset;
    },
    get relief() {
      return relief;
    },
    dispose() {
      textures.forEach((texture) => texture.dispose());
      textures = [];
      environment.dispose();
    },
  };
}
