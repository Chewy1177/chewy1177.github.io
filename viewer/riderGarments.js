import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Original garment geometry in a current snowboard-street look: oversized
// colour-block half-zip anorak with a front pouch, baggy stacked cargo pants,
// leather gloves, matte helmet with wrap goggles and a pulled-up face mask.
// Earth tones with one lime accent. The Shredders riders inform silhouette and
// outfit only; every joint and sensor-driven pose is owned by setupRider.
export const RIDER_PALETTE = Object.freeze({
  jacket: 0x56663f,
  sleeves: 0xece4d3,
  trousers: 0xc2ae86,
  knees: 0x8a7856,
  helmet: 0x26292d,
  equipment: 0x17191c,
  goggles: 0x39c8ef,
  skin: 0xc4957a,
  mask: 0x1c242c,
  gloves: 0x6f4526,
});
export const RIDER_PALETTE_FEMALE = Object.freeze({
  jacket: 0xb09ec6,
  sleeves: 0xf1ebdd,
  trousers: 0x44576f,
  knees: 0x6d809a,
  helmet: 0xe7e1d4,
  equipment: 0x17191c,
  goggles: 0xf0a868,
  skin: 0xe4b49c,
  mask: 0x3d3350,
  gloves: 0x242428,
});
// Cross-section resolution of every lofted garment and limb.
export const RIDER_LOFT_SIDES = 32;

// Catmull-Rom through ring centres and sizes: extra rings between the
// authored rows give smooth silhouettes without changing the authored shape.
function catmull(p0, p1, p2, p3, t) {
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  );
}
function densifyRings(rings, steps) {
  if (!(steps > 0) || rings.length < 2) return rings;
  const out = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[Math.max(0, i - 1)],
      r1 = rings[i],
      r2 = rings[i + 1],
      r3 = rings[Math.min(rings.length - 1, i + 2)];
    out.push(r1);
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1);
      const at = (key) => catmull(r0.c[key], r1.c[key], r2.c[key], r3.c[key], t);
      out.push({
        c: new T.Vector3(at('x'), at('y'), at('z')),
        across: r1.across,
        w: Math.max(0.001, catmull(r0.w, r1.w, r2.w, r3.w, t)),
        d: Math.max(0.001, catmull(r0.d, r1.d, r2.d, r3.d, t)),
      });
    }
  }
  out.push(rings.at(-1));
  return out;
}
function smoothSample(values, section) {
  const n = Math.min(values.length - 2, Math.floor(section)),
    at = (k) => values[Math.min(values.length - 1, Math.max(0, k))];
  return catmull(at(n - 1), at(n), at(n + 1), at(n + 2), section - n);
}
export const RIDER_FIGURES = Object.freeze(['male', 'female']);

// Same skeleton, same stance, same sole datum; only garment shape and colour
// differ. Rows are [height, half-width, half-depth] in the bone's rest frame.
const FIGURE_STYLE = {
  male: {
    palette: RIDER_PALETTE,
    names: {
      shell: 'washed olive half-zip anorak',
      panels: 'bone colour-block yoke and sleeves',
      pants: 'khaki baggy cargo pants',
      lens: 'ice blue mirrored goggles',
      helmet: 'matte black helmet',
      mask: 'black knit face mask',
    },
    // Boxy, relaxed and slightly flared to a long hem; the oversized cut hides the waist.
    jacket: [
      [-0.33, 0.238, 0.158],
      [-0.3, 0.236, 0.156],
      [-0.22, 0.232, 0.152],
      [-0.13, 0.226, 0.148],
      [-0.04, 0.225, 0.146],
      [0.05, 0.23, 0.145],
      [0.14, 0.236, 0.14],
      [0.21, 0.235, 0.128],
      [0.27, 0.205, 0.108],
      [0.31, 0.15, 0.09],
      [0.33, 0.115, 0.08],
    ],
    yoke: [
      [0.19, 0.24, 0.134],
      [0.24, 0.225, 0.12],
      [0.29, 0.175, 0.098],
      [0.33, 0.12, 0.082],
    ],
    // Hip to ankle: narrow at the hip seam so the jacket covers it, then loose and straight.
    leg: [0.104, 0.136, 0.142, 0.137, 0.131, 0.129, 0.13],
    sleeve: [0.075, 0.073, 0.07, 0.068, 0.067, 0.066, 0.066],
    hand: 1.1,
  },
  female: {
    palette: RIDER_PALETTE_FEMALE,
    names: {
      shell: 'lavender half-zip anorak',
      panels: 'cream colour-block yoke and sleeves',
      pants: 'washed denim baggy cargo pants',
      lens: 'amber mirrored goggles',
      helmet: 'cream matte helmet',
      mask: 'plum knit face mask',
    },
    // Narrower shoulders and a softer waist, still a relaxed long anorak.
    jacket: [
      [-0.33, 0.236, 0.156],
      [-0.3, 0.234, 0.154],
      [-0.22, 0.222, 0.148],
      [-0.13, 0.208, 0.14],
      [-0.04, 0.205, 0.138],
      [0.05, 0.212, 0.14],
      [0.14, 0.218, 0.134],
      [0.21, 0.214, 0.122],
      [0.27, 0.188, 0.104],
      [0.31, 0.14, 0.086],
      [0.33, 0.108, 0.078],
    ],
    yoke: [
      [0.19, 0.218, 0.126],
      [0.24, 0.205, 0.112],
      [0.29, 0.16, 0.092],
      [0.33, 0.112, 0.08],
    ],
    leg: [0.104, 0.132, 0.136, 0.13, 0.125, 0.123, 0.124],
    sleeve: [0.07, 0.068, 0.065, 0.063, 0.062, 0.061, 0.061],
    hand: 0.98,
  },
};

// Woven-fabric relief, generated once in real browsers only (tests and
// jsdom have no 2D canvas); the garments render identically without it.
let fabricNormal;
function fabricNormalMap() {
  if (fabricNormal !== undefined) return fabricNormal;
  fabricNormal = null;
  try {
    const agent = globalThis.navigator?.userAgent ?? '';
    const canvas = !/jsdom/i.test(agent) ? globalThis.document?.createElement?.('canvas') : null;
    const ctx = canvas?.getContext?.('2d');
    if (!ctx) return null;
    const N = 128;
    canvas.width = canvas.height = N;
    const height = new Float32Array(N * N);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const warp = Math.sin((x / N) * Math.PI * 2 * 32),
          weft = Math.sin((y / N) * Math.PI * 2 * 32);
        height[y * N + x] =
          0.5 + 0.25 * (warp > 0 === weft > 0 ? warp : weft) + 0.08 * (rand() - 0.5);
      }
    const image = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const h = (i, j) => height[((j + N) % N) * N + ((i + N) % N)];
        const dx = (h(x + 1, y) - h(x - 1, y)) * 2,
          dy = (h(x, y + 1) - h(x, y - 1)) * 2;
        const len = Math.hypot(dx, dy, 1),
          k = (y * N + x) * 4;
        image.data[k] = ((-dx / len) * 0.5 + 0.5) * 255;
        image.data[k + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
        image.data[k + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        image.data[k + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
    fabricNormal = new T.CanvasTexture(canvas);
    fabricNormal.wrapS = fabricNormal.wrapT = T.RepeatWrapping;
    fabricNormal.repeat.set(8, 8);
  } catch {
    fabricNormal = null;
  }
  return fabricNormal;
}

export function createRiderGarments(root, bones, { figure = 'male' } = {}) {
  const style = FIGURE_STYLE[figure] ?? FIGURE_STYLE.male;
  const palette = style.palette;
  const jacketAt = (y) => {
    const rows = style.jacket,
      hi = rows.findIndex((r) => r[0] >= y),
      k = hi < 0 ? rows.length - 2 : Math.max(0, hi - 1);
    const [y0, w0, d0] = rows[k],
      [y1, w1, d1] = rows[Math.min(k + 1, rows.length - 1)];
    const t = y1 === y0 ? 0 : T.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
    return { w: T.MathUtils.lerp(w0, w1, t), d: T.MathUtils.lerp(d0, d1, t) };
  };
  root.updateMatrixWorld(true);
  const boneList = Object.values(bones),
    parts = [],
    labels = [];
  const fabric = fabricNormalMap();
  const material = (
    name,
    color,
    roughness = 0.86,
    metalness = 0,
    { woven = false, gloss = 0, sheen = 0 } = {},
  ) => {
    const Kind = gloss || sheen ? T.MeshPhysicalMaterial : T.MeshStandardMaterial;
    const m = new Kind({ name, color, roughness, metalness, vertexColors: true });
    if (gloss) {
      m.clearcoat = gloss;
      m.clearcoatRoughness = 0.18;
    }
    // Soft grazing-angle fabric glow; keeps cloth from reading as plastic.
    if (sheen) {
      m.sheen = sheen;
      m.sheenRoughness = 0.75;
      m.sheenColor = new T.Color(color).lerp(new T.Color(0xffffff), 0.5);
    }
    if (woven && fabric) {
      m.normalMap = fabric;
      m.normalScale = new T.Vector2(0.12, 0.12);
    }
    return m;
  };
  const mats = {
    shell: material(style.names.shell, palette.jacket, 0.8, 0, { woven: true, sheen: 0.5 }),
    panels: material(style.names.panels, palette.sleeves, 0.82, 0, { woven: true, sheen: 0.4 }),
    pants: material(style.names.pants, palette.trousers, 0.88, 0, { woven: true, sheen: 0.7 }),
    reinforcement: material('reinforced fabric panels', palette.knees, 0.9, 0, { woven: true }),
    gloves: material('leather gloves', palette.gloves, 0.46, 0, { sheen: 0.3 }),
    helmet: material(style.names.helmet, palette.helmet, 0.62),
    rubber: material('rubber soles and binding chassis', palette.equipment, 0.73),
    boots: material('snowboard boot leather', 0x2d2926, 0.7),
    webbing: material('charcoal straps and cuffs', 0x121b24, 0.92, 0, { woven: true }),
    accent: material('burnt orange hardware', 0xb75c38, 0.64),
    lens: material(style.names.lens, palette.goggles, 0.12, 0.35, { gloss: 1 }),
    highlight: material('goggle sky reflection', 0xb6d7de, 0.22, 0.35),
    reflective: material('reflective sleeve band', 0xd9dde2, 0.28, 0.15),
    brand: material('trackk lime strap and patch', 0xc6ff3d, 0.55),
    hair: material('brown hair', 0x5a3a24, 0.62, 0),
    skin: material('skin', palette.skin, 0.58),
    mask: material(style.names.mask, palette.mask, 0.95, 0, { woven: true, sheen: 0.6 }),
  };
  function world(name, xyz = [0, 0, 0]) {
    return new T.Vector3(...xyz).applyMatrix4(bones[name].matrixWorld);
  }
  const fixed = (name) => () => [[boneList.indexOf(bones[name]), 1]];
  function weightsBetween(a, b, amount) {
    return [
      [boneList.indexOf(bones[a]), 1 - amount],
      [boneList.indexOf(bones[b]), amount],
    ];
  }
  function add(geometry, mat, name, weights, shade = () => 1) {
    const position = geometry.attributes.position,
      count = position.count;
    const colors = [],
      indices = [],
      skin = [];
    for (let i = 0; i < count; i++) {
      const p = new T.Vector3().fromBufferAttribute(position, i);
      const grain = 1 + 0.014 * Math.sin(p.x * 1837 + p.y * 1301 + p.z * 1741);
      // Baked soft occlusion: undersides read a little darker, as under sky light.
      const up = geometry.attributes.normal ? geometry.attributes.normal.getY(i) : 0;
      const tone = shade(p, i) * grain * (0.84 + 0.16 * (0.5 + 0.5 * up));
      colors.push(tone, tone, tone);
      const row = weights(p, i);
      for (let j = 0; j < 4; j++) {
        indices.push(row[j]?.[0] ?? 0);
        skin.push(row[j]?.[1] ?? 0);
      }
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(skin, 4));
    if (!geometry.attributes.uv)
      geometry.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(count * 2), 2));
    parts.push({ geometry, mat });
    labels.push(name);
  }
  // A ring-loft follows the complete limb, including the bent joint. Blended
  // skin weights keep fabric across knees/elbows instead of exposed ball joints.
  // fold: crease depth (number, eased to 0 at both ends, or a function of the
  // position along the loft); folds are also shaded so troughs read darker.
  // hemDrop(angle) lowers the first ring, e.g. a longer back hem or a helmet
  // rim that comes down over the ears. Angle sin > 0 is the back.
  function loft(
    name,
    rings,
    mat,
    weights,
    {
      sides = RIDER_LOFT_SIDES,
      square = 0.92,
      fold = 0,
      phase = (along) => along * 30,
      subdivide = 0,
      hemDrop = null,
      tone = null,
    } = {},
  ) {
    rings = densifyRings(rings, subdivide);
    const vertices = [],
      uv = [],
      triangles = [],
      tones = [];
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const tangent = rings[Math.min(i + 1, rings.length - 1)].c
        .clone()
        .sub(rings[Math.max(0, i - 1)].c)
        .normalize();
      const across = ring.across || new T.Vector3(1, 0, 0);
      const u = across.clone().addScaledVector(tangent, -tangent.dot(across)).normalize();
      if (u.lengthSq() < 0.5) u.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
      const v = tangent.clone().cross(u).normalize();
      const along = i / (rings.length - 1);
      const amp = typeof fold === 'function' ? fold(along) : fold * Math.sin(Math.PI * along);
      for (let j = 0; j < sides; j++) {
        const a = (j * Math.PI * 2) / sides;
        const round = (value) => Math.sign(value) * Math.abs(value) ** square;
        const wave = Math.sin(phase(along) + Math.sin(a * 3) * 1.4);
        const crease = 1 + amp * wave;
        const p = ring.c
          .clone()
          .addScaledVector(u, round(Math.cos(a)) * ring.w * crease)
          .addScaledVector(v, round(Math.sin(a)) * ring.d * crease);
        if (i === 0 && hemDrop) p.addScaledVector(tangent, -hemDrop(a));
        vertices.push(...p.toArray());
        uv.push(j / sides, along);
        tones.push((tone ? tone(along, a) : 1) * (1 + 2.6 * amp * wave));
        if (i < rings.length - 1) {
          const k = i * sides + j,
            n = i * sides + ((j + 1) % sides);
          triangles.push(k, n, k + sides, n, n + sides, k + sides);
        }
      }
    }
    const start = vertices.length / 3;
    vertices.push(...rings[0].c.toArray(), ...rings.at(-1).c.toArray());
    uv.push(0.5, 0, 0.5, 1);
    tones.push(0.7, 0.7);
    for (let j = 0; j < sides; j++) {
      const n = (j + 1) % sides,
        last = (rings.length - 1) * sides;
      triangles.push(start, n, j, start + 1, last + j, last + n);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    add(
      geometry,
      mat,
      name,
      (p, index) =>
        weights(p, index === start ? 0 : index === start + 1 ? (rings.length - 1) * sides : index),
      (p, i) => tones[i],
    );
  }
  function profile(name, bone, rows, mat, weights = fixed(bone), options) {
    // Keep boot and helmet cross-sections in their own rest frame, including
    // binding yaw; a global-X frame would rotate the boot beneath its straps.
    const frame = options?.frame ?? bones[bone].matrixWorld;
    const across = new T.Vector3(1, 0, 0).transformDirection(frame);
    loft(
      name,
      rows.map(([y, w, d, z = 0]) => ({
        c: new T.Vector3(0, y, z).applyMatrix4(frame),
        w,
        d,
        across,
      })),
      mat,
      weights,
      { subdivide: 3, ...options },
    );
  }
  // A strip swept around the head (goggle frame, lens, strap): the section is
  // tall along the bone's up axis and thin radially.
  // taper (0..1) narrows the strip toward its ends and droop lowers them,
  // as a goggle lens curves down over the cheekbones.
  function band(
    name,
    bone,
    { y, z, ax, az, from, to, count = 28, taper = 0, droop = 0, noseNotch = 0 },
    halfHeight,
    halfThick,
    mat,
    square = 0.35,
    tone = null,
  ) {
    const up = new T.Vector3(0, 1, 0).transformDirection(bones[bone].matrixWorld);
    const rings = Array.from({ length: count }, (_, i) => {
      const t = from + ((to - from) * i) / (count - 1),
        f = ((2 * i) / (count - 1) - 1) ** 2;
      // Raise the lower centre contour over the nose; keep the brow line.
      const notch = noseNotch * Math.max(0, 1 - Math.abs(t) / 0.38) ** 2;
      return {
        c: world(bone, [ax * Math.sin(t), y - droop * f + notch / 2, z + az * Math.cos(t)]),
        w: halfHeight * (1 - taper * f * f) - notch / 2,
        d: halfThick,
        across: up,
      };
    });
    loft(name, rings, mat, fixed(bone), { sides: 16, square, tone });
  }
  function detail(
    name,
    bone,
    xyz,
    scale,
    mat,
    rotation = [0, 0, 0],
    tone = 1,
    frame = bones[bone].matrixWorld,
  ) {
    const g = new T.SphereGeometry(1, 28, 18);
    g.applyMatrix4(
      new T.Matrix4().compose(
        new T.Vector3(...xyz),
        new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
        new T.Vector3(...scale),
      ),
    );
    g.applyMatrix4(frame);
    add(g, mat, name, bone === 'Chest' ? torsoWeight : fixed(bone), () => tone);
  }
  function capsule(
    name,
    bone,
    xyz,
    radius,
    length,
    mat,
    rotation = [0, 0, 0],
    frame = bones[bone].matrixWorld,
  ) {
    const g = new T.CapsuleGeometry(radius, length, 4, 10);
    g.applyMatrix4(
      new T.Matrix4().compose(
        new T.Vector3(...xyz),
        new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
        new T.Vector3(1, 1, 1),
      ),
    );
    g.applyMatrix4(frame);
    add(g, mat, name, fixed(bone));
  }
  function seam(
    name,
    bone,
    points,
    radius,
    mat,
    weights = bone === 'Chest' ? torsoWeight : fixed(bone),
    tone = 1,
    worldPoints = false,
  ) {
    const curve = new T.CatmullRomCurve3(worldPoints ? points : points.map((p) => world(bone, p)));
    add(new T.TubeGeometry(curve, 24, radius, 8, false), mat, name, weights, () => tone);
  }
  const torsoWeight = (p) => {
    const y = bones.Chest.worldToLocal(p.clone()).y;
    if (y < -0.09) return weightsBetween('Hips', 'Spine', T.MathUtils.smoothstep(y, -0.28, -0.09));
    return weightsBetween('Spine', 'Chest', T.MathUtils.smoothstep(y, -0.09, 0.2));
  };
  // Front surface of the lofted jacket (same superellipse the loft uses), so
  // flat trims hug the fabric instead of floating off it.
  const jacketFront = (y, x, lift = 0.003) => {
    const { w, d } = jacketAt(y),
      c = Math.min(1, (Math.abs(x) / w) ** (1 / 0.92));
    return d * Math.sqrt(1 - c * c) ** 0.92 + lift;
  };
  // A thin fabric panel sampled on the jacket front (pocket flap, patch).
  function frontPatch(name, [x0, y0], [halfW, halfH], mat, lift = 0.005, tone = 1) {
    const nx = 8,
      ny = 5,
      vertices = [],
      triangles = [];
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const x = x0 + halfW * ((2 * i) / nx - 1),
          y = y0 + halfH * ((2 * j) / ny - 1);
        vertices.push(...world('Chest', [x, y, jacketFront(y, x, lift)]).toArray());
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        triangles.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(g, mat, name, torsoWeight, () => tone);
  }

  // Jacket: long relaxed anorak, back hem dropped, colour-block yoke, tall
  // collar zipped to the chin. No drawn pocket lines or hardware dots.
  profile('shell jacket with dropped hem', 'Chest', style.jacket, mats.shell, torsoWeight, {
    fold: (along) =>
      0.02 * Math.sin(Math.PI * along) + 0.018 * (1 - T.MathUtils.smoothstep(along, 0, 0.25)),
    phase: (along) => along * 24,
    hemDrop: (a) => 0.045 * T.MathUtils.smoothstep(Math.sin(a), -0.2, 1),
    tone: (along) => 0.86 + 0.14 * T.MathUtils.smoothstep(along, 0, 0.12),
  });
  // Always a few millimetres outside the shell, so the two panels never
  // interpenetrate into a jagged patch.
  profile(
    'shoulder yoke',
    'Chest',
    style.yoke.map(([y, w, d]) => {
      const shell = jacketAt(y);
      return [y, Math.max(w, shell.w + 0.007), Math.max(d, shell.d + 0.007)];
    }),
    mats.panels,
    torsoWeight,
    { fold: 0.012 },
  );
  profile(
    'raised jacket collar',
    'Chest',
    [
      [0.27, 0.13, 0.108],
      [0.31, 0.116, 0.1],
      [0.345, 0.106, 0.095],
      [0.375, 0.105, 0.094],
      [0.385, 0.1, 0.088],
    ],
    mats.shell,
    torsoWeight,
    {
      fold: 0.02,
      phase: (along) => along * 12,
      tone: (along) => 1 - 0.25 * T.MathUtils.smoothstep(along, 0.8, 1),
    },
  );
  // Half zip from the collar to mid-chest, a lime pull, a kangaroo pouch with
  // slanted hand openings and a small lime brand patch.
  seam(
    'jacket storm flap',
    'Chest',
    [
      ...[0.06, 0.16, 0.24].map((y) => [0, y, jacketFront(y, 0, 0.004)]),
      [0, 0.31, 0.104],
      [0, 0.378, 0.098],
    ],
    0.006,
    mats.shell,
    torsoWeight,
    0.78,
  );
  frontPatch('lime zip pull', [0, 0.045], [0.006, 0.014], mats.brand, 0.011);
  frontPatch('kangaroo pouch pocket', [0, -0.15], [0.145, 0.08], mats.shell, 0.007, 0.9);
  for (const sign of [-1, 1])
    seam(
      'pouch hand opening',
      'Chest',
      [
        [sign * 0.145, -0.225],
        [sign * 0.13, -0.15],
        [sign * 0.1, -0.075],
      ].map(([x, y]) => [x, y, jacketFront(y, x, 0.01)]),
      0.0045,
      mats.shell,
      torsoWeight,
      0.62,
    );
  frontPatch('trackk lime chest patch', [-0.1, 0.11], [0.022, 0.01], mats.brand, 0.009);
  // Face: fully covered, as on a cold-day rider. The knit mask meets the
  // goggle frame; eyes and brow sit behind the lens and helmet.
  profile(
    'face',
    'Head',
    [
      [-0.054, 0.034, 0.038, 0.036],
      [-0.036, 0.054, 0.06, 0.025],
      [-0.006, 0.068, 0.075, 0.015],
      [0.03, 0.078, 0.083, 0.008],
      [0.07, 0.088, 0.088, 0.003],
      [0.13, 0.086, 0.084],
      [0.165, 0.061, 0.067],
    ],
    mats.skin,
    fixed('Head'),
    { square: 1 },
  );
  profile(
    'neck gaiter',
    'Neck',
    [
      [-0.02, 0.08, 0.076],
      [0.03, 0.082, 0.078],
      [0.07, 0.076, 0.073],
    ],
    mats.mask,
    fixed('Neck'),
    { fold: 0.04 },
  );
  profile(
    'pulled-up face mask',
    'Head',
    [
      [-0.112, 0.066, 0.064, 0],
      [-0.085, 0.065, 0.066, 0.004],
      [-0.055, 0.062, 0.066, 0.022],
      [-0.025, 0.07, 0.072, 0.024],
      [0, 0.078, 0.088, 0.018],
      [0.015, 0.082, 0.092, 0.016],
      [0.028, 0.08, 0.09, 0.012],
      [0.034, 0.077, 0.086, 0.01],
    ],
    mats.mask,
    fixed('Head'),
    { square: 1, fold: 0.035, phase: (along) => along * 20 },
  );
  // Helmet: one smooth shell whose rim sits at the brow in front and drops
  // over the ears and nape; goggles tuck under the short front brim.
  profile(
    'helmet shell',
    'Head',
    [
      [0.085, 0.11, 0.119, -0.014],
      ...[0, 20, 40, 55, 68, 78, 85, 89].map((deg) => {
        const phi = (deg * Math.PI) / 180;
        return [
          0.105 + 0.1 * Math.sin(phi),
          0.112 * Math.cos(phi) + 0.001,
          0.121 * Math.cos(phi) + 0.001,
          -0.014 - 0.007 * Math.sin(phi),
        ];
      }),
    ],
    mats.helmet,
    fixed('Head'),
    { square: 1, hemDrop: (a) => 0.082 * T.MathUtils.smoothstep(Math.sin(a), -0.93, -0.5) },
  );
  // Wrap goggles: curved frame band, a lens proud of it, a lime strap round the helmet.
  band(
    'goggle frame',
    'Head',
    {
      y: 0.062,
      z: -0.012,
      ax: 0.105,
      az: 0.118,
      from: -1.19,
      to: 1.19,
      taper: 0.3,
      droop: 0.006,
      noseNotch: 0.021,
    },
    0.037,
    0.012,
    mats.rubber,
    0.45,
  );
  // Mirror lenses read brighter where they catch the sky.
  band(
    'curved ice blue lens',
    'Head',
    {
      y: 0.063,
      z: -0.012,
      ax: 0.107,
      az: 0.128,
      from: -1.1,
      to: 1.1,
      taper: 0.3,
      droop: 0.006,
      noseNotch: 0.021,
    },
    0.032,
    0.005,
    mats.lens,
    0.5,
    (along, a) => 0.72 + 0.45 * Math.max(0, Math.cos(a)),
  );
  seam(
    'goggle nose bridge',
    'Head',
    [
      [-0.032, 0.027, 0.11],
      [-0.017, 0.036, 0.116],
      [0, 0.048, 0.122],
      [0.017, 0.036, 0.116],
      [0.032, 0.027, 0.11],
    ],
    0.004,
    mats.rubber,
    fixed('Head'),
  );
  band(
    'goggle strap',
    'Head',
    { y: 0.063, z: -0.012, ax: 0.116, az: 0.133, from: 1.15, to: Math.PI * 2 - 1.15 },
    0.016,
    0.004,
    mats.brand,
    0.6,
  );
  seam(
    'lens sky highlight',
    'Head',
    [-0.9, -0.45, 0, 0.45, 0.9].map((t) => [
      0.108 * Math.sin(t),
      0.085,
      -0.012 + 0.135 * Math.cos(t),
    ]),
    0.0022,
    mats.highlight,
  );

  // Limbs. Returns the surface frame at a fraction along the loft, so trims
  // (knee seam) sit on the real fabric.
  // A panel sampled on a limb's surface between two positions along it and
  // two angles around it (0 = outward along the loft's across axis).
  function limbPatch(name, frame, [t0, t1], [a0, a1], mat, lift = 1.04, tone = 1) {
    const nt = 6,
      na = 8,
      vertices = [],
      triangles = [],
      rows = [];
    for (let r = 0; r <= nt; r++) {
      const f = frame(t0 + ((t1 - t0) * r) / nt);
      rows.push(f);
      for (let c = 0; c <= na; c++) {
        const a = a0 + ((a1 - a0) * c) / na;
        vertices.push(
          ...f.c
            .clone()
            .addScaledVector(f.u, Math.cos(a) * f.w * lift)
            .addScaledVector(f.v, Math.sin(a) * f.d * lift)
            .toArray(),
        );
      }
    }
    for (let r = 0; r < nt; r++)
      for (let c = 0; c < na; c++) {
        const k = r * (na + 1) + c;
        triangles.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(
      g,
      mat,
      name,
      (p, i) => rows[Math.floor(i / (na + 1))].weight(p),
      () => tone,
    );
  }
  function limb(
    name,
    startBone,
    midBone,
    endBone,
    widths,
    mat,
    isLeg,
    { end = 1, fold = 0.03, phase } = {},
  ) {
    const a = world(startBone),
      b = world(midBone),
      c = world(endBone);
    const curve = new T.CatmullRomCurve3([a, b, c], false, 'catmullrom', 0.3);
    const rows = 41;
    const rings = Array.from({ length: rows }, (_, i) => {
      const t = i / (rows - 1),
        section = t * (widths.length - 1);
      const width = smoothSample(widths, section);
      return { c: curve.getPoint(t * end), w: width, d: width * (isLeg ? 0.94 : 0.9) };
    });
    const attachmentRows = isLeg ? 0 : 2;
    if (!isLeg) {
      const sign = bones[startBone].position.x < 0 ? -1 : 1;
      // Bury the closed end inside the jacket, then loft through the socket.
      // A cap at the socket itself exposes a cut-off shoulder as the arm turns.
      rings.unshift(
        { c: world('Chest', [sign * 0.12, 0.2, 0]), w: 0.055, d: 0.055 },
        { c: world('Chest', [sign * 0.17, 0.23, 0]), w: 0.076, d: 0.074 },
      );
      // The attachment bends outward then down. Z avoids a frame flip where
      // that curve crosses the old global-X loft axis.
      for (const ring of rings) ring.across = new T.Vector3(0, 0, 1);
    }
    const weight = (p, index) => {
      const row = Math.floor(index / RIDER_LOFT_SIDES) - attachmentRows;
      const t = Math.min(rows - 1, row) / (rows - 1);
      if (t < 0.15) {
        if (isLeg) return weightsBetween('Hips', startBone, T.MathUtils.smoothstep(t, 0, 0.15));
        const amount = T.MathUtils.smoothstep(row, -attachmentRows, 0.15 * (rows - 1));
        // Match the jacket's spine/chest weights at the buried seam, including
        // torso bend. The moving shoulder takes over continuously farther out.
        return [
          ...torsoWeight(p).map(([bone, value]) => [bone, value * (1 - amount)]),
          [boneList.indexOf(bones[startBone]), amount],
        ];
      }
      if (t > 0.88)
        return weightsBetween(midBone, endBone, T.MathUtils.smoothstep(t, 0.88, 1) * 0.65);
      return weightsBetween(startBone, midBone, T.MathUtils.smoothstep(t, 0.37, 0.63));
    };
    loft(name, rings, mat, weight, { fold, ...(phase ? { phase } : {}) });
    return (t) => {
      const i = Math.min(rings.length - 1, Math.round(t * (rows - 1)) + attachmentRows),
        ring = rings[i];
      const tangent = rings[Math.min(i + 1, rings.length - 1)].c
        .clone()
        .sub(rings[Math.max(0, i - 1)].c)
        .normalize();
      const across = ring.across || new T.Vector3(1, 0, 0);
      const u = across.clone().addScaledVector(tangent, -tangent.dot(across)).normalize();
      return {
        c: ring.c.clone(),
        u,
        v: tangent.clone().cross(u).normalize(),
        t: tangent,
        w: ring.w,
        d: ring.d,
        weight: (p) => weight(p, i * RIDER_LOFT_SIDES),
      };
    };
  }
  for (const [side, sign] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    const hip = `${side}Hip`,
      knee = `${side}Knee`,
      ankle = `${side}Ankle`;
    const arm = `${side}Shoulder`,
      elbow = `${side}Elbow`,
      wrist = `${side}Wrist`;
    // Baggy pant legs end above the binding ankle strap and stack there.
    const shin = world(knee).distanceTo(world(ankle));
    const leg = limb(
      `${side} continuous snow pant leg`,
      hip,
      knee,
      ankle,
      style.leg,
      mats.pants,
      true,
      {
        end: 1 - (0.5 * 0.095) / shin,
        fold: (along) =>
          0.022 +
          0.025 * Math.exp(-(((along - 0.5) / 0.08) ** 2)) +
          0.05 * T.MathUtils.smoothstep(along, 0.72, 1),
        phase: (along) => along * 24 + along ** 4 * 34,
      },
    );
    const kneeRing = leg(0.46);
    seam(
      `${side} knee articulation seam`,
      knee,
      [-1.05, -0.5, 0, 0.5, 1.05].map((a) =>
        kneeRing.c
          .clone()
          .addScaledVector(kneeRing.u, Math.sin(a) * kneeRing.w * 1.05)
          .addScaledVector(kneeRing.v, Math.cos(a) * kneeRing.d * 1.05),
      ),
      0.004,
      mats.reinforcement,
      kneeRing.weight,
      1,
      true,
    );
    // Flat cargo pocket and flap on the outer thigh.
    // Angles run the same way as the leg loft on both legs, so the panel faces out.
    const out = sign > 0 ? 0.15 : Math.PI - 0.15,
      spread = [out - 0.5, out + 0.5];
    limbPatch(`${side} cargo pocket`, leg, [0.2, 0.36], spread, mats.pants, 1.045, 0.86);
    limbPatch(`${side} cargo flap`, leg, [0.195, 0.235], spread, mats.reinforcement, 1.065);
    limb(`${side} continuous raglan sleeve`, arm, elbow, wrist, style.sleeve, mats.panels, false, {
      fold: 0.04,
      phase: (along) => along * 26,
    });
    // Rings on the real elbow→wrist axis, so bands hug the forearm.
    const cuff = style.sleeve.at(-1),
      wristAt = world(wrist),
      elbowAt = world(elbow);
    loft(
      `${side} jacket cuff`,
      [0, 0.07].map((t) => ({
        c: wristAt.clone().lerp(elbowAt, t),
        w: cuff + 0.004,
        d: (cuff + 0.004) * 0.9,
      })),
      mats.shell,
      fixed(wrist),
    );
    loft(
      `${side} reflective sleeve band`,
      [0.22, 0.25].map((t) => ({
        c: wristAt.clone().lerp(elbowAt, t),
        w: style.sleeve.at(-2) + 0.003,
        d: (style.sleeve.at(-2) + 0.003) * 0.9,
      })),
      mats.reflective,
      fixed(elbow),
    );
    // Align the glove cuff, palm, and fingers with the real elbow→wrist forearm
    // axis (~20° natural inward pronation) and curl fingers palmarly rather than dorsally.
    const forearmDir = bones[wrist].worldToLocal(elbowAt.clone()).negate().normalize();
    const qForearm = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), forearmDir);
    const qPronate = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -sign * 0.35);
    const handFrame = bones[wrist].matrixWorld
      .clone()
      .multiply(new T.Matrix4().makeRotationFromQuaternion(qForearm.multiply(qPronate)));
    profile(
      `${side} glove cuff`,
      wrist,
      [
        [-0.03, 0.058, 0.058],
        [0.01, 0.066, 0.066],
        [0.045, 0.064, 0.062],
      ],
      mats.gloves,
      fixed(wrist),
      { tone: () => 0.82, frame: handFrame },
    );
    // Chunky five-finger glove: palm, four palmarly-curled fingers and an opposed radial thumb.
    const k = style.hand;
    detail(
      `${side} glove palm`,
      wrist,
      [0, -0.052 * k, 0.008 * k],
      [0.049 * k, 0.054 * k, 0.034 * k],
      mats.gloves,
      [0, 0, 0],
      1,
      handFrame,
    );
    detail(
      `${side} glove back panel`,
      wrist,
      [0, -0.05 * k, -0.013 * k],
      [0.042 * k, 0.044 * k, 0.013 * k],
      mats.gloves,
      [0, 0, 0],
      0.84,
      handFrame,
    );
    for (const [n, x] of [
      [1, -0.027],
      [2, -0.009],
      [3, 0.009],
      [4, 0.027],
    ]) {
      capsule(
        `${side} glove finger ${n}`,
        wrist,
        [x * k, -0.102 * k + Math.abs(x) * 0.22, 0.021 * k],
        0.0125 * k,
        (n === 4 || n === 1 ? 0.034 : 0.042) * k,
        mats.gloves,
        [-0.42, 0, 0],
        handFrame,
      );
    }
    // Rest the thumb on the radial side against the palm, curling palmarly with the fingers.
    // Mirror left/right in the forearm-aligned wrist frame; no hand sensor is implied.
    capsule(
      `${side} glove thumb`,
      wrist,
      [sign * 0.035 * k, -0.068 * k, 0.022 * k],
      0.012 * k,
      0.028 * k,
      mats.gloves,
      [-0.42, 0, -sign * 0.22],
      handFrame,
    );
    // Sole bounds retain the exact existing binding-contact datum (-.069 m).
    profile(
      `${side} boot sole`,
      ankle,
      [
        [-0.069, 0.079, 0.132, 0.08],
        [-0.063, 0.091, 0.153, 0.08],
        [-0.047, 0.09, 0.151, 0.08],
        [-0.044, 0.083, 0.142, 0.08],
      ],
      mats.rubber,
      fixed(ankle),
      { square: 0.6, subdivide: 0 },
    );
    profile(
      `${side} boot upper`,
      ankle,
      [
        [-0.045, 0.086, 0.142, 0.08],
        [-0.015, 0.088, 0.14, 0.072],
        [0.03, 0.086, 0.122, 0.046],
        [0.08, 0.083, 0.094, 0.02],
        [0.13, 0.08, 0.084, 0.008],
        [0.17, 0.077, 0.08, 0.005],
      ],
      mats.boots,
      fixed(ankle),
      { square: 0.7 },
    );
    detail(
      `${side} boot tongue`,
      ankle,
      [0, 0.05, 0.1],
      [0.052, 0.075, 0.035],
      mats.boots,
      [-0.23, 0, 0],
      0.8,
    );
    for (const y of [0.02, 0.072])
      detail(
        `${side} boot lace dial`,
        ankle,
        [0, y, 0.125 - y * 0.2],
        [0.014, 0.014, 0.008],
        mats.rubber,
      );
    // Snowboard-specific highback and two ratchet straps, attached to the boot
    // frame already held at the binding by the existing solver.
    profile(
      `${side} binding highback`,
      ankle,
      [
        [-0.047, 0.088, 0.02, -0.084],
        [0.03, 0.098, 0.018, -0.086],
        [0.12, 0.093, 0.016, -0.068],
        [0.157, 0.075, 0.013, -0.054],
      ],
      mats.rubber,
      fixed(ankle),
      { square: 0.65 },
    );
    seam(
      `${side} ankle strap`,
      ankle,
      [
        [-0.088, 0.012, 0.04],
        [-0.074, 0.057, 0.1],
        [0, 0.074, 0.118],
        [0.074, 0.057, 0.1],
        [0.088, 0.012, 0.04],
      ],
      0.016,
      mats.accent,
    );
    seam(
      `${side} toe strap`,
      ankle,
      [
        [-0.077, -0.039, 0.166],
        [-0.059, -0.012, 0.207],
        [0, -0.005, 0.22],
        [0.059, -0.012, 0.207],
        [0.077, -0.039, 0.166],
      ],
      0.012,
      mats.rubber,
    );
    detail(
      `${side} binding ratchet`,
      ankle,
      [sign * 0.087, 0.026, 0.103],
      [0.015, 0.022, 0.024],
      mats.rubber,
      [0, 0, 0],
      1.6,
    );
  }
  if (figure === 'female') {
    // Ponytail from under the helmet's back rim to between the shoulder
    // blades: the top follows the head, the tip settles onto the jacket back.
    const path = [
      world('Head', [0, 0.02, -0.112]),
      world('Head', [0, -0.03, -0.14]),
      world('Chest', [0, 0.46, -0.158]),
      world('Chest', [0, 0.38, -0.168]),
      world('Chest', [0, 0.29, -0.17]),
      world('Chest', [0, 0.21, -0.166]),
      world('Chest', [0, 0.14, -0.16]),
    ];
    const curve = new T.CatmullRomCurve3(path);
    const radius = [0.02, 0.026, 0.036, 0.042, 0.04, 0.035, 0.028, 0.018, 0.009];
    const rows = 20;
    const rings = Array.from({ length: rows }, (_, i) => {
      const t = i / (rows - 1),
        f = t * (radius.length - 1),
        n = Math.min(radius.length - 2, Math.floor(f));
      const r = T.MathUtils.lerp(radius[n], radius[n + 1], f - n);
      return {
        c: curve.getPoint(t),
        w: r * 1.15,
        d: r * 0.8,
        across: new T.Vector3(1, 0, 0).transformDirection(bones.Head.matrixWorld),
      };
    });
    const hairWeight = (p, index) =>
      weightsBetween(
        'Head',
        'Chest',
        T.MathUtils.smoothstep(Math.floor(index / 18) / (rows - 1), 0.15, 0.55),
      );
    loft('ponytail', rings, mats.hair, hairWeight, { sides: 18, fold: 0.06 });
    // The tie wraps the ponytail where it leaves the helmet, on the same curve.
    loft(
      'hair tie',
      rings.slice(3, 5).map((ring) => ({ ...ring, w: ring.w * 1.12, d: ring.d * 1.12 })),
      mats.brand,
      (p, index) => hairWeight(p, index + 3 * 18),
      { sides: 18 },
    );
    // Hair showing below the helmet rim at the nape and beside the ears.
    profile(
      'nape hair',
      'Head',
      [
        [-0.04, 0.074, 0.078, -0.016],
        [-0.01, 0.087, 0.093, -0.016],
        [0.02, 0.09, 0.097, -0.017],
      ],
      mats.hair,
      fixed('Head'),
      { fold: 0.08 },
    );
  }
  const geometry = mergeGeometries(
    parts.map((p) => p.geometry),
    true,
  );
  const materials = [...new Set(parts.map((p) => p.mat))];
  const originalGroups = geometry.groups.map((group, i) => ({
    ...group,
    materialIndex: materials.indexOf(parts[i].mat),
  }));
  const originalIndex = geometry.index.array;
  const batchedIndex = new originalIndex.constructor(originalIndex.length);
  const batchedGroups = [];
  let offset = 0;
  for (let materialIndex = 0; materialIndex < materials.length; materialIndex++) {
    const start = offset;
    for (const group of originalGroups) {
      if (group.materialIndex !== materialIndex) continue;
      batchedIndex.set(originalIndex.subarray(group.start, group.start + group.count), offset);
      offset += group.count;
    }
    batchedGroups.push({ start, count: offset - start, materialIndex });
  }
  // Three reads groups while building its render list, before index uploads
  // and wireframe generation. Choose once for the final material state: pose
  // setters can briefly turn a ghost opaque before evidence makes it a ghost
  // again. Eager switches would re-upload/rebuild its indices every frame.
  // Both orders share every vertex/skinning attribute; ghosts retain the
  // original triangle AND group order because alpha blending is order-sensitive.
  let transparent = null,
    drawGroups = originalGroups;
  Object.defineProperty(geometry, 'groups', {
    configurable: true,
    enumerable: true,
    get() {
      const next = materials.some((mat) => mat.transparent);
      if (next !== transparent) {
        transparent = next;
        geometry.index.array = transparent ? originalIndex : batchedIndex;
        geometry.index.needsUpdate = true;
        drawGroups = transparent ? originalGroups : batchedGroups;
      }
      return drawGroups;
    },
    set(groups) {
      drawGroups = groups;
    },
  });
  const mesh = new T.SkinnedMesh(geometry, materials);
  mesh.name = 'TrackkRiderSkin';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  mesh.bind(new T.Skeleton(boneList));
  mesh.name = figure === 'female' ? 'TrackkRiderSkinFemale' : 'TrackkRiderSkin';
  mesh.userData = {
    garmentVersion: 5,
    figure,
    originalGeometry: true,
    parts: labels,
    handPresentation: 'five-finger-glove-with-relaxed-tucked-thumb',
    dimensions: 'Existing bone lengths, stance and sole contact retained',
  };
  // Authored lessons copy named parts; render batching must retain their
  // original triangle ranges rather than expose material-sized groups.
  mesh.userData.partGeometry = (i) => ({ range: originalGroups[i], index: originalIndex });
  for (const part of parts) part.geometry.dispose();
  return { mesh, materials: Object.values(mats) };
}
