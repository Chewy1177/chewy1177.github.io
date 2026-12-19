import * as defaultTHREE from 'three';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function buildFlatStrapGeo(THREE, curve, segs, halfW0, halfWMid, halfThick, refCenter) {
  const ringPts = 8;
  const profile = [
    [-1.0, -0.6],
    [-0.7, -1.0],
    [0.7, -1.0],
    [1.0, -0.6],
    [1.0, 0.6],
    [0.7, 1.0],
    [-0.7, 1.0],
    [-1.0, 0.6],
  ];
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const pt = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();
    const norm = pt.clone().sub(refCenter).normalize();
    norm.addScaledVector(tan, -norm.dot(tan)).normalize();
    const binorm = new THREE.Vector3().crossVectors(tan, norm).normalize();
    const hw = lerp(halfW0, halfWMid, Math.sin(Math.PI * u));
    for (let j = 0; j < ringPts; j++) {
      const [bx, ny] = profile[j];
      const v = pt
        .clone()
        .addScaledVector(binorm, bx * hw)
        .addScaledVector(norm, ny * halfThick);
      positions.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a0 = i * ringPts,
      b0 = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const j1 = (j + 1) % ringPts;
      indices.push(a0 + j, b0 + j, b0 + j1, a0 + j, b0 + j1, a0 + j1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildContouredHighbackGeo(
  THREE,
  { halfThick = 0.0024, zOffset = 0, yMin = 0.016, yMax = 0.156, widthScale = 1.0 } = {},
) {
  const rows = 16,
    cols = 20;
  const positions = [];
  const indices = [];
  const surfacePoint = (u, v, nShift) => {
    const y = lerp(yMin, yMax, u);
    const cornerTaper =
      u > 0.8 ? Math.sqrt(Math.max(0.18, 1 - Math.pow((u - 0.8) / 0.2, 2) * 0.55)) : 1.0;
    const halfW =
      lerp(0.076, 0.086, Math.sin(Math.PI * Math.pow(u, 0.65))) * cornerTaper * widthScale;
    const x = v * halfW + Math.sign(v) * nShift * 0.35;
    // Spine spans z = -0.078 m at heelcup top (y = +0.016 m) to z = -0.065 m at top cuff (y = +0.156 m),
    // keeping centerline shell strictly within z = -0.081 .. -0.062 m.
    const zSpine = lerp(-0.078, -0.065, u) - 0.0015 * Math.sin(Math.PI * u) + zOffset;
    const z = zSpine + 0.018 * (v * v) + nShift;
    return [x, y, z];
  };
  const stride = cols + 1;
  for (const nShift of [halfThick, -halfThick]) {
    for (let r = 0; r <= rows; r++) {
      const u = r / rows;
      for (let c = 0; c <= cols; c++) {
        const v = (c / cols) * 2 - 1;
        positions.push(...surfacePoint(u, v, nShift));
      }
    }
  }
  const backOffset = (rows + 1) * stride;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * stride + c,
        i1 = i0 + 1,
        i2 = i0 + stride,
        i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
      const b0 = backOffset + i0,
        b1 = backOffset + i1,
        b2 = backOffset + i2,
        b3 = backOffset + i3;
      indices.push(b0, b1, b2, b1, b3, b2);
    }
  }
  for (let c = 0; c < cols; c++) {
    const t0 = rows * stride + c,
      t1 = t0 + 1,
      tb0 = backOffset + t0,
      tb1 = backOffset + t1;
    indices.push(t0, tb0, t1, t1, tb0, tb1);
    const bo0 = c,
      bo1 = c + 1,
      bob0 = backOffset + bo0,
      bob1 = backOffset + bo1;
    indices.push(bo0, bo1, bob0, bo1, bob1, bob0);
  }
  for (let r = 0; r < rows; r++) {
    const l0 = r * stride,
      l1 = (r + 1) * stride,
      lb0 = backOffset + l0,
      lb1 = backOffset + l1;
    indices.push(l0, lb0, l1, l1, lb0, lb1);
    const r0 = r * stride + cols,
      r1 = (r + 1) * stride + cols,
      rb0 = backOffset + r0,
      rb1 = backOffset + r1;
    indices.push(r0, r1, rb0, r1, rb1, rb0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function orientBuckleAlongCurve(THREE, group, curve, u, outSign, normalOffset, refCenter) {
  const pt = curve.getPoint(u);
  const tan = curve.getTangent(u).normalize();
  if (tan.y < 0) tan.negate();
  const norm = pt.clone().sub(refCenter).normalize();
  norm.addScaledVector(tan, -norm.dot(tan)).normalize();
  if (norm.x * outSign < 0) norm.negate();
  const binorm = new THREE.Vector3().crossVectors(norm, tan).normalize();
  group.position.copy(pt).addScaledVector(norm, normalOffset);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(norm, tan, binorm));
}

/**
 * Reusable project-wide 3D snowboard binding builder synthesized from 12+ industry binding sources
 * (Union Force/Atlas/Strata, Burton Cartel X/Genesis, Rome Katana/Vice, Bent Metal Transfer,
 * Jones Mercury/Orion, NOW Select Pro, Nidecker Kaon Plus, Salomon Hologram/District, Ride A-8, Flux DS/XF).
 *
 * Exact Ankle Local Coordinates:
 * - z = +0.080 m: Boot Midpoint / Board Centerline
 * - y = -0.075 m: Board Deck
 * - y = -0.069 m: Boot Outsole Bottom
 * - Boat-Hull Baseplate Contact Footprint: z = -0.022 .. +0.182 m (204 mm = 67% of 306 mm boot sole,
 *   centered at z = +0.080 m; 41.5 mm inside board steel edges z = -0.0635 / +0.2235 m and
 *   24 mm inside boot heel/toe bevel starts z = -0.046 / +0.206 m).
 */
export function createCanonicalBinding(firstArg, secondArg = {}) {
  let THREE = defaultTHREE;
  let options = {};
  if (firstArg && typeof firstArg === 'object' && firstArg.Group && firstArg.Mesh) {
    THREE = firstArg;
    options = typeof secondArg === 'string' ? { side: secondArg } : secondArg || {};
  } else if (typeof firstArg === 'string') {
    options = { side: firstArg, ...secondArg };
  } else if (firstArg && typeof firstArg === 'object') {
    options = firstArg;
  }

  const side = options.side || 'Left';
  const outSign = side === 'Left' ? 1 : -1;
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);

  const root = new THREE.Group();
  root.name = `${side}DetailedBinding`;

  const matShell = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    roughness: 0.32,
    metalness: 0.14,
  });
  const matFootbed = new THREE.MeshStandardMaterial({
    color: 0x2d3540,
    roughness: 0.74,
    metalness: 0.08,
  });
  const matDisc = new THREE.MeshStandardMaterial({
    color: 0x22272f,
    roughness: 0.4,
    metalness: 0.38,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.2,
    metalness: 0.86,
  });
  const matHeelcup = new THREE.MeshStandardMaterial({
    color: 0xd8e2ea,
    roughness: 0.24,
    metalness: 0.82,
  });
  const matStrap = new THREE.MeshStandardMaterial({
    color: 0x4b5c70,
    roughness: 0.46,
    metalness: 0.22,
  });
  const matStrapSpine = new THREE.MeshStandardMaterial({
    color: 0x6c8299,
    roughness: 0.36,
    metalness: 0.32,
  });
  const matLadder = new THREE.MeshStandardMaterial({
    color: 0x171c22,
    roughness: 0.45,
    metalness: 0.15,
  });
  const matOrange = new THREE.MeshStandardMaterial({
    color: 0xff6b1a,
    emissive: 0xff5500,
    emissiveIntensity: 0.32,
    roughness: 0.28,
    metalness: 0.24,
  });
  const matGreenTrim = new THREE.MeshStandardMaterial({
    color: 0x9bcc15,
    emissive: 0x4c6808,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.12,
  });
  const matSoleRim = new THREE.MeshStandardMaterial({
    color: 0xdce8ee,
    roughness: 0.38,
    metalness: 0.1,
  });
  const matBevelGlow = new THREE.MeshStandardMaterial({
    color: 0x46ffe1,
    emissive: 0x18b89e,
    emissiveIntensity: 0.68,
    roughness: 0.22,
    metalness: 0.1,
  });
  const matBootSeam = new THREE.MeshStandardMaterial({
    color: 0x6d8798,
    emissive: 0x1c303d,
    emissiveIntensity: 0.38,
    roughness: 0.38,
    metalness: 0.25,
  });

  // 1. Stationary 4x2 Slotted Mounting Disc & 4 M6 Screws centered at z = +0.080 m
  const fixedDiscGroup = new THREE.Group();
  fixedDiscGroup.name = `${side}FixedDiscGroup`;
  fixedDiscGroup.position.set(0, 0, 0.08);
  const discPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.0044, 28), matDisc);
  discPlate.position.set(0, -0.0725, 0);
  const discRing = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.048, 28), matChrome);
  discRing.rotation.x = -Math.PI / 2;
  discRing.position.set(0, -0.0701, 0);
  fixedDiscGroup.add(discPlate, discRing);
  for (const sx of [-0.018, 0.018]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0048, 0.056), matLadder);
    slot.position.set(sx, -0.0722, 0);
    fixedDiscGroup.add(slot);
    for (const sz of [-0.016, 0.016]) {
      const washer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0058, 0.0058, 0.0016, 14),
        matChrome,
      );
      washer.position.set(sx, -0.0699, sz);
      const screwHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0038, 0.0038, 0.002, 12),
        matOrange,
      );
      screwHead.position.set(sx, -0.0692, sz);
      fixedDiscGroup.add(washer, screwHead);
    }
  }
  root.add(fixedDiscGroup);

  // 2. Chassis Pivot Group centered at z = +0.080 m so scaling by bootScaleZ pivots around boot midpoint
  const chassisPivot = new THREE.Group();
  chassisPivot.name = `${side}ChassisPivot`;
  chassisPivot.position.set(0, 0, 0.08);
  root.add(chassisPivot);
  const chassis = new THREE.Group();
  chassis.name = `${side}BindingChassis`;
  chassis.position.set(0, 0, -0.08); // local coords inside chassis match Ankle local coords
  chassisPivot.add(chassis);

  // 2a. Crisp 3D Light-Stone Outsole Rim (half-width X = ±0.0925 m, outside Monty's ±0.091 m boot sole)
  const solePts = [
    [-0.074, -0.0465],
    [-0.046, -0.0686],
    [0.206, -0.0686],
    [0.234, -0.0465],
    [0.229, -0.042],
    [0.202, -0.057],
    [-0.042, -0.057],
    [-0.069, -0.042],
  ];
  const soleShape = new THREE.Shape();
  solePts.forEach(([z, y], idx) => (idx === 0 ? soleShape.moveTo(z, y) : soleShape.lineTo(z, y)));
  soleShape.closePath();
  const soleExtrude = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.185,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 2,
  });
  soleExtrude.rotateY(-Math.PI / 2);
  soleExtrude.translate(0.0925, 0, 0);
  const soleRimMesh = new THREE.Mesh(soleExtrude, matSoleRim);
  soleRimMesh.name = `${side} boot outsole rim`;
  if (options.includeBootOutsoleRim !== false) {
    chassis.add(soleRimMesh);
  }

  // Cyan bevel highlight wedges under toe bevel (Z = +0.205..+0.235) and heel bevel (Z = -0.045..-0.075)
  const bevelWedges = new THREE.Group();
  bevelWedges.name = `${side}BevelWedges`;
  const makeBevelStrip = (z0, y0, z1, y1) => {
    const dz = z1 - z0,
      dy = y1 - y0,
      len = Math.hypot(dz, dy);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.187, 0.0046, len), matBevelGlow);
    strip.position.set(0, 0.5 * (y0 + y1), 0.5 * (z0 + z1));
    strip.rotation.x = -Math.atan2(dy, dz);
    return strip;
  };
  bevelWedges.add(
    makeBevelStrip(0.205, -0.0684, 0.235, -0.0465),
    makeBevelStrip(-0.045, -0.0684, -0.075, -0.0465),
  );
  if (options.includeBevelWedges !== false) {
    chassis.add(bevelWedges);
  }

  // 2b. Boat-Hull Baseplate Contact Footprint (z = -0.022 .. +0.182 m, 204 mm long = 67% of 306 mm boot sole,
  // centered at z = +0.080 m; flat on deck y = -0.0746 m from z = -0.022 to +0.156 m with front boat-hull
  // toe chamfer z = +0.156 .. +0.182 m rising to y = -0.060 m).
  const baseHullShape = new THREE.Shape();
  const baseHullPts = [
    [-0.022, -0.0746],
    [0.156, -0.0746],
    [0.182, -0.06],
    [0.182, -0.0568],
    [0.156, -0.0702],
    [-0.022, -0.0702],
  ];
  baseHullPts.forEach(([z, y], idx) =>
    idx === 0 ? baseHullShape.moveTo(z, y) : baseHullShape.lineTo(z, y),
  );
  baseHullShape.closePath();
  const basePlatformGeo = new THREE.ExtrudeGeometry(baseHullShape, {
    depth: 0.184,
    bevelEnabled: false,
  });
  basePlatformGeo.rotateY(-Math.PI / 2);
  basePlatformGeo.translate(0.092, 0, 0);
  const basePlatform = new THREE.Mesh(basePlatformGeo, matShell);
  basePlatform.name = `${side} binding baseplate`;

  const footbedShape = new THREE.Shape();
  const footbedPts = [
    [-0.022, -0.0702],
    [0.156, -0.0702],
    [0.182, -0.0568],
    [0.182, -0.0552],
    [0.156, -0.0688],
    [-0.022, -0.0688],
  ];
  footbedPts.forEach(([z, y], idx) =>
    idx === 0 ? footbedShape.moveTo(z, y) : footbedShape.lineTo(z, y),
  );
  footbedShape.closePath();
  const evaFootbedGeo = new THREE.ExtrudeGeometry(footbedShape, {
    depth: 0.18,
    bevelEnabled: false,
  });
  evaFootbedGeo.rotateY(-Math.PI / 2);
  evaFootbedGeo.translate(0.09, 0, 0);
  const evaFootbed = new THREE.Mesh(evaFootbedGeo, matFootbed);
  evaFootbed.name = `${side} binding footbed`;
  chassis.add(basePlatform, evaFootbed);

  // 2c. Continuous Upward-Swept Sidewall-to-Heelcup Arch (railShape) + Sculpted Recessed Sidewall Window (z = +0.002 .. +0.128 m)
  const railShape = new THREE.Shape();
  const railPts = [
    [-0.022, -0.0746],
    [0.156, -0.0746],
    [0.182, -0.06],
    [0.182, -0.048],
    [0.1, -0.032],
    [0.02, -0.016],
    [-0.022, -0.006],
    [-0.054, 0.008],
    [-0.08, 0.018],
    [-0.08, 0.004],
    [-0.072, -0.004],
    [-0.056, -0.026],
    [-0.038, -0.054],
  ];
  railPts.forEach(([z, y], idx) => (idx === 0 ? railShape.moveTo(z, y) : railShape.lineTo(z, y)));
  railShape.closePath();

  const windowShape = new THREE.Shape();
  const windowPts = [
    [0.002, -0.065],
    [0.128, -0.065],
    [0.128, -0.045],
    [0.095, -0.039],
    [0.02, -0.025],
    [0.002, -0.022],
  ];
  windowPts.forEach(([z, y], idx) =>
    idx === 0 ? windowShape.moveTo(z, y) : windowShape.lineTo(z, y),
  );
  windowShape.closePath();

  const sidewallRails = [];
  const sidewallWindows = [];
  for (const sx of [-1, 1]) {
    const railGeo = new THREE.ExtrudeGeometry(railShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2,
    });
    railGeo.rotateY(-Math.PI / 2);
    railGeo.translate(sx * 0.094 + 0.003, 0, 0);
    const railMesh = new THREE.Mesh(railGeo, matShell);
    railMesh.name = `${side} binding sidewall ${sx < 0 ? 'inner' : 'outer'}`;

    const winGeo = new THREE.ExtrudeGeometry(windowShape, { depth: 0.002, bevelEnabled: false });
    winGeo.rotateY(-Math.PI / 2);
    winGeo.translate(sx * 0.0968 + 0.001, 0, 0);
    const winMesh = new THREE.Mesh(winGeo, matDisc);
    winMesh.name = `${side} binding sidewall window ${sx < 0 ? 'inner' : 'outer'}`;

    const greenTrim = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.0038, 0.168), matGreenTrim);
    greenTrim.position.set(sx * 0.0945, -0.0705, 0.068);

    chassis.add(railMesh, winMesh, greenTrim);
    sidewallRails.push(railMesh);
    sidewallWindows.push(winMesh);
  }

  // 2d. Tight-Fitting Brushed Aluminum Heelcup Hoop wrapping smoothly around z = -0.080 m, y = +0.010 m
  // (just 4.5 mm outside the boot upper's rear heel at z = -0.0755 m)
  const heelCurve = new THREE.CatmullRomCurve3([
    vec(-0.094, 0.002, -0.036),
    vec(-0.091, 0.008, -0.064),
    vec(-0.06, 0.01, -0.078),
    vec(0.0, 0.01, -0.08),
    vec(0.06, 0.01, -0.078),
    vec(0.091, 0.008, -0.064),
    vec(0.094, 0.002, -0.036),
  ]);
  const heelcupMesh = new THREE.Mesh(
    new THREE.TubeGeometry(heelCurve, 32, 0.0058, 12, false),
    matHeelcup,
  );
  heelcupMesh.name = `${side} binding heelcup`;
  chassis.add(heelcupMesh);
  for (const sx of [-1, 1]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.012, 12), matChrome);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(sx * 0.0955, 0.002, -0.038);
    chassis.add(bolt);
  }

  // 2e. Single-Shell Contoured Highback (y = +0.016 .. +0.156 m, z = -0.081 .. -0.062 m at spine)
  // starting cleanly at the top of the heelcup arch (y = +0.016 m) with non-interpenetrating inner EVA pad
  // and compact low-profile orange FLAD toggle.
  const hbShell = new THREE.Mesh(
    buildContouredHighbackGeo(THREE, {
      halfThick: 0.0024,
      zOffset: 0,
      yMin: 0.016,
      yMax: 0.156,
      widthScale: 1.0,
    }),
    matShell,
  );
  hbShell.name = `${side} binding highback`;
  const hbPad = new THREE.Mesh(
    buildContouredHighbackGeo(THREE, {
      halfThick: 0.0014,
      zOffset: 0.004,
      yMin: 0.02,
      yMax: 0.15,
      widthScale: 0.94,
    }),
    matFootbed,
  );
  hbPad.name = `${side} binding highback pad`;
  const fladSpine = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.044, 0.004), matChrome);
  fladSpine.position.set(0, 0.044, -0.079);
  fladSpine.rotation.x = 0.09;
  const fladBlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.015, 0.008), matOrange);
  fladBlock.position.set(0, 0.028, -0.082);
  fladBlock.rotation.x = 0.09;
  chassis.add(hbShell, hbPad, fladSpine, fladBlock);

  // 2f. 45° Molded Ankle Strap + Flush Tangent Orange Ratchet Buckle
  const ankleCurve = new THREE.CatmullRomCurve3([
    vec(-0.094, -0.016, 0.022),
    vec(-0.091, 0.016, 0.048),
    vec(-0.076, 0.06, 0.104),
    vec(0.0, 0.079, 0.125),
    vec(0.076, 0.06, 0.104),
    vec(0.091, 0.016, 0.048),
    vec(0.094, -0.016, 0.022),
  ]);
  const ankleRefCenter = vec(0, -0.012, 0.03);
  const ankleStrapMesh = new THREE.Mesh(
    buildFlatStrapGeo(THREE, ankleCurve, 40, 0.0085, 0.0165, 0.0032, ankleRefCenter),
    matStrap,
  );
  ankleStrapMesh.name = `${side} ankle strap`;
  const ankleSpineCurve = new THREE.CatmullRomCurve3([
    ankleCurve.getPoint(0.16),
    ankleCurve.getPoint(0.32),
    ankleCurve.getPoint(0.5),
    ankleCurve.getPoint(0.68),
    ankleCurve.getPoint(0.84),
  ]);
  const ankleSpineMesh = new THREE.Mesh(
    buildFlatStrapGeo(THREE, ankleSpineCurve, 28, 0.0035, 0.006, 0.0046, ankleRefCenter),
    matStrapSpine,
  );
  chassis.add(ankleStrapMesh, ankleSpineMesh);

  const ankleBuckle = new THREE.Group();
  ankleBuckle.name = `${side} binding ratchet`;
  orientBuckleAlongCurve(
    THREE,
    ankleBuckle,
    ankleCurve,
    outSign > 0 ? 0.78 : 0.22,
    outSign,
    0.0042,
    ankleRefCenter,
  );
  const abHousing = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.02), matDisc);
  const abTrim = new THREE.Mesh(new THREE.BoxGeometry(0.0064, 0.022, 0.004), matChrome);
  const abLever = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.02, 0.015), matOrange);
  abLever.position.set(0.0032, 0.002, 0);
  ankleBuckle.add(abHousing, abTrim, abLever);
  chassis.add(ankleBuckle);

  // 2g. Over-the-Toe Cap Strap + Flush Tangent Orange Ratchet Buckle (hugs boot toe box at Z = +0.210 m)
  const toeCurve = new THREE.CatmullRomCurve3([
    vec(-0.092, -0.05, 0.152),
    vec(-0.082, -0.036, 0.168),
    vec(-0.056, -0.014, 0.198),
    vec(0.0, -0.008, 0.21),
    vec(0.056, -0.014, 0.198),
    vec(0.082, -0.036, 0.168),
    vec(0.092, -0.05, 0.152),
  ]);
  const toeRefCenter = vec(0, -0.048, 0.152);
  const toeStrapMesh = new THREE.Mesh(
    buildFlatStrapGeo(THREE, toeCurve, 36, 0.007, 0.0135, 0.0028, toeRefCenter),
    matStrap,
  );
  toeStrapMesh.name = `${side} toe strap`;
  const toeSpineCurve = new THREE.CatmullRomCurve3([
    toeCurve.getPoint(0.18),
    toeCurve.getPoint(0.35),
    toeCurve.getPoint(0.5),
    toeCurve.getPoint(0.65),
    toeCurve.getPoint(0.82),
  ]);
  const toeSpineMesh = new THREE.Mesh(
    buildFlatStrapGeo(THREE, toeSpineCurve, 24, 0.003, 0.005, 0.004, toeRefCenter),
    matStrapSpine,
  );
  chassis.add(toeStrapMesh, toeSpineMesh);

  const toeBuckle = new THREE.Group();
  toeBuckle.name = `${side} toe ratchet`;
  orientBuckleAlongCurve(
    THREE,
    toeBuckle,
    toeCurve,
    outSign > 0 ? 0.8 : 0.2,
    outSign,
    0.0038,
    toeRefCenter,
  );
  const tbHousing = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.02, 0.016), matDisc);
  const tbLever = new THREE.Mesh(new THREE.BoxGeometry(0.0046, 0.015, 0.012), matOrange);
  tbLever.position.set(0.0028, 0.0015, 0);
  toeBuckle.add(tbHousing, tbLever);
  chassis.add(toeBuckle);

  // 2h. 3D Boot Upper Cuff Collar Rim & Dual BOA Dials
  const bootDetailsGroup = new THREE.Group();
  bootDetailsGroup.name = `${side}BootDetailsGroup`;
  const cuffRimCurve = new THREE.CatmullRomCurve3(
    [
      vec(-0.07, 0.164, -0.064),
      vec(-0.086, 0.165, 0.0),
      vec(-0.074, 0.166, 0.058),
      vec(0.0, 0.168, 0.072),
      vec(0.074, 0.166, 0.058),
      vec(0.086, 0.165, 0.0),
      vec(0.07, 0.164, -0.064),
    ],
    true,
  );
  bootDetailsGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(cuffRimCurve, 36, 0.0032, 8, true), matBootSeam),
  );

  const frontBoa = new THREE.Group();
  frontBoa.position.set(0, 0.136, 0.078);
  frontBoa.rotation.x = Math.PI / 2 - 0.18;
  const boaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0145, 0.006, 18), matDisc);
  const boaRim = new THREE.Mesh(new THREE.RingGeometry(0.0085, 0.0135, 20), matBevelGlow);
  boaRim.rotation.x = -Math.PI / 2;
  boaRim.position.y = 0.0032;
  frontBoa.add(boaBase, boaRim);
  bootDetailsGroup.add(frontBoa);

  const sideBoa = new THREE.Group();
  sideBoa.position.set(outSign * 0.088, 0.112, 0.012);
  sideBoa.rotation.z = (-outSign * Math.PI) / 2;
  const sBoaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0125, 0.005, 16), matDisc);
  const sBoaRim = new THREE.Mesh(new THREE.RingGeometry(0.007, 0.0115, 18), matChrome);
  sBoaRim.rotation.x = -Math.PI / 2;
  sBoaRim.position.y = 0.0027;
  sideBoa.add(sBoaBase, sBoaRim);
  bootDetailsGroup.add(sideBoa);

  if (options.includeBootDetails !== false) {
    chassis.add(bootDetailsGroup);
  }

  const chassisMaterials = [
    matShell,
    matFootbed,
    matHeelcup,
    matStrap,
    matStrapSpine,
    matLadder,
    matOrange,
    matGreenTrim,
    matSoleRim,
    matBevelGlow,
    matBootSeam,
  ];
  const discMaterials = [matDisc, matChrome];

  return {
    root,
    fixedDiscGroup,
    chassisPivot,
    chassis,
    basePlatform,
    evaFootbed,
    sidewallRails,
    sidewallWindows,
    heelcupMesh,
    hbShell,
    hbPad,
    fladSpine,
    fladBlock,
    ankleStrapMesh,
    ankleSpineMesh,
    ankleBuckle,
    toeStrapMesh,
    toeSpineMesh,
    toeBuckle,
    soleRimMesh,
    bevelWedges,
    bootDetailsGroup,
    matBevelGlow,
    chassisMaterials,
    discMaterials,
  };
}

/**
 * Strips primitive placeholder binding parts (and optionally boot shell/tongue/lace-dial parts)
 * from a Monty rider's SkinnedMesh by cloning its index buffer and material groups without mutating
 * the default `createRiderGarments()` geometry buffer.
 */
export function stripPrimitiveBindings(
  rider,
  { includeBootShells = false, sides = ['Left', 'Right'] } = {},
) {
  const skin = rider?.bodyMesh ?? rider;
  if (!skin?.geometry || !skin?.userData?.parts || !skin?.userData?.partGeometry) {
    return { active: false, hiddenParts: [], restore() {} };
  }
  const sideSet = new Set(sides);
  const partPattern = includeBootShells
    ? /binding highback|ankle strap|toe strap|binding ratchet|boot sole|boot upper|boot tongue|boot lace dial/i
    : /binding highback|ankle strap|toe strap|binding ratchet/i;

  const shouldHide = (name) => {
    const matchedSide = name.startsWith('Left ')
      ? 'Left'
      : name.startsWith('Right ')
        ? 'Right'
        : null;
    if (matchedSide && !sideSet.has(matchedSide)) return false;
    return partPattern.test(name);
  };

  const original = skin.geometry;
  const mats = Array.isArray(skin.material) ? skin.material : [skin.material];
  const hiddenParts = skin.userData.parts.filter(shouldHide);
  const indices = [];
  const groups = [];

  for (let materialIndex = 0; materialIndex < mats.length; materialIndex++) {
    const start = indices.length;
    skin.userData.parts.forEach((name, i) => {
      if (shouldHide(name)) return;
      const { range, index } = skin.userData.partGeometry(i);
      if (range.materialIndex !== materialIndex) return;
      for (let k = range.start; k < range.start + range.count; k++) {
        indices.push(index[k]);
      }
    });
    if (indices.length > start) {
      groups.push({ start, count: indices.length - start, materialIndex });
    }
  }

  const filteredGeo = original.clone();
  filteredGeo.setIndex(indices);
  filteredGeo.clearGroups();
  for (const g of groups) {
    filteredGeo.addGroup(g.start, g.count, g.materialIndex);
  }
  skin.geometry = filteredGeo;

  return {
    active: true,
    original,
    geometry: filteredGeo,
    hiddenParts,
    restore() {
      skin.geometry = original;
      filteredGeo.dispose();
    },
  };
}
