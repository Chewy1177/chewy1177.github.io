import { CATEDRAL_PANORAMA } from './catedralPanorama.js';

const rad = (degrees) => (degrees * Math.PI) / 180;

// Closed ridge ring + gradient sky. The retained Catedral profile supplies
// scenic shapes; a raised presentation keeps them visible above the flat
// teaching snow at normal camera angles. Neither placement nor snow is measured.
// The panorama never becomes a contact surface or receives sensor inputs.
export function createCatedralTeachingBackdrop(THREE, scene) {
  const group = new THREE.Group();
  group.name = 'Cerro Catedral scenic teaching panorama';
  const ridgeLiftM = 4;
  group.userData = {
    source: CATEDRAL_PANORAMA.id,
    positionMeasured: false,
    support: false,
    presentation: 'winter-scenic-artwork',
    ridgeLiftM,
  };
  const radius = 22,
    n = CATEDRAL_PANORAMA.sectors,
    vertices = [],
    colors = [];
  const snowColor = new THREE.Color(0xeaf2fa),
    shadowColor = new THREE.Color(0x7999b7);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      a = (i * Math.PI * 2) / n,
      b = ((i + 1) * Math.PI * 2) / n;
    const left = [
      Math.sin(a) * radius,
      ridgeLiftM + Math.tan(rad(CATEDRAL_PANORAMA.horizonDegrees[i])) * radius,
      -Math.cos(a) * radius,
    ];
    const right = [
      Math.sin(b) * radius,
      ridgeLiftM + Math.tan(rad(CATEDRAL_PANORAMA.horizonDegrees[j])) * radius,
      -Math.cos(b) * radius,
    ];
    const lowLeft = [left[0], -8, left[2]],
      lowRight = [right[0], -8, right[2]];
    for (const p of [left, lowLeft, right, right, lowLeft, lowRight]) {
      vertices.push(...p);
      const color = p[1] === -8 ? shadowColor : snowColor;
      colors.push(color.r, color.g, color.b);
    }
  }
  const ridgeGeometry = new THREE.BufferGeometry();
  ridgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  ridgeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  ridgeGeometry.computeVertexNormals();
  const ridgeMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const ridge = new THREE.Mesh(ridgeGeometry, ridgeMaterial);
  group.add(ridge);
  // Same bluebird palette used by the existing Snow Gauge sky.
  const stops = [
    [0, '#144f9e'],
    [0.34, '#2d78c6'],
    [0.47, '#5f9fd8'],
    [0.53, '#a9cdec'],
    [1, '#a9cdec'],
  ];
  const pixels = new Uint8Array(256 * 4);
  for (let y = 0; y < 256; y++) {
    const t = y / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const mix = (t - stops[k][0]) / (stops[k + 1][0] - stops[k][0]);
    const a = parseInt(stops[k][1].slice(1), 16),
      b = parseInt(stops[k + 1][1].slice(1), 16);
    for (let c = 0; c < 3; c++) {
      const shift = 16 - c * 8;
      pixels[4 * y + c] = Math.round(((a >> shift) & 255) * (1 - mix) + ((b >> shift) & 255) * mix);
    }
    pixels[4 * y + 3] = 255;
  }
  const skyTexture = new THREE.DataTexture(pixels, 1, 256);
  skyTexture.flipY = true;
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  skyTexture.magFilter = THREE.LinearFilter;
  skyTexture.minFilter = THREE.LinearFilter;
  skyTexture.needsUpdate = true;
  const skyGeometry = new THREE.SphereGeometry(25, 24, 12);
  const skyMaterial = new THREE.MeshBasicMaterial({
    map: skyTexture,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sky = new THREE.Mesh(skyGeometry, skyMaterial);
  sky.renderOrder = -1000;
  group.add(sky);
  scene.add(group);
  let disposed = false;
  return {
    group,
    panorama: CATEDRAL_PANORAMA,
    triangleCount: n * 2 + skyGeometry.index.count / 3,
    follow(x, z) {
      if (!disposed && Number.isFinite(x) && Number.isFinite(z)) group.position.set(x, 0, z);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(group);
      ridgeGeometry.dispose();
      ridgeMaterial.dispose();
      skyGeometry.dispose();
      skyMaterial.dispose();
      skyTexture.dispose();
    },
  };
}
