import * as THREE from 'three';
import {
  BOARD_FLEX_COMPARISON_VERSION,
  comparisonSection,
  comparisonPoint,
  pinComparisonPoint,
  createBaseProfile,
} from '/viewer/boardFlexComparison.js';

const clamp = (n, lo, hi, fallback = 0) =>
  Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : fallback));
const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const TEACHING_BOARD_FLEX_VERSION = 'teaching-board-flex-v2-2026-10-14';

// This is an authored shape cue on the lesson's existing clock. An edge/flexion
// envelope is a display choice, not a measurement of pressure or board strain.
export function boardFlexForMotion(result, values = {}, options = {}) {
  const target = result?.motion?.target ?? result?.target ?? {};
  const phase = clamp(options.phase ?? target.phase, 0, 1);
  const edgeRange = options.edgeAmplitudeDeg ?? target.requestedEdgeAmplitudeDeg;
  const edgeWave =
    (target.family === 'garland' || target.variant === 'power-pendulum') &&
    Number.isFinite(edgeRange) &&
    edgeRange === 0
      ? 0
      : Number.isFinite(target.boardRollDeg) && edgeRange > 0
        ? clamp(target.boardRollDeg / edgeRange, -1, 1)
        : Math.sin(phase * 2 * Math.PI);
  const envelope = clamp(
    options.flexEnvelope ??
      result?.drill?.bendEnvelope ??
      (target.family === 'traverse' ? result?.flexPhase : null) ??
      Math.abs(edgeWave),
    0,
    1,
  );
  const inFlight = result?.drill?.airborne === true;
  const twistEnvelope = clamp(result?.drill?.twistEnvelope, 0, 1, 1);
  const twistLimit = clamp(values.twistLimitDeg, 0, 20, 20);
  const drill = result?.drill;
  const supportEnd = ['butter-yoga', 'sliding-press'].includes(drill?.visual)
    ? (drill.targetEnd ?? drill.supportEnd)
    : drill?.visual === 'pop'
      ? drill.loadEnd
      : drill?.visual === 'dolphin-turns'
        ? drill.contact
        : null;
  let endPlatform;
  if (!inFlight && ['nose', 'tail'].includes(supportEnd) && result.motion?.board) {
    const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(result.motion.board.clone().invert());
    const amount =
      (smooth(Math.sqrt(envelope)) *
        smooth(Math.abs(normal.z) / Math.sin(THREE.MathUtils.degToRad(3))) *
        clamp(values.bendMm, 0, 35, 4)) /
      35;
    if (amount > 1e-9) endPlatform = { end: supportEnd, amount, normalBoard: normal.toArray() };
  }
  return {
    variant: 'replay',
    version: TEACHING_BOARD_FLEX_VERSION,
    sourceVersion: BOARD_FLEX_COMPARISON_VERSION,
    enabled: values.enabled !== false,
    phase,
    twist:
      inFlight || result?.drill?.visual === 'pop'
        ? 0
        : clamp(values.twistDeg, -twistLimit, twistLimit, 6) *
          (drill?.code === 'B50' ? clamp(drill.torsionRatio, -1, 1) : edgeWave) *
          twistEnvelope,
    bend: inFlight ? 0 : clamp(values.bendMm, 0, 60, 4) * envelope,
    bendLimitMm: 60,
    gain: 1,
    load: 100,
    camberMm: 6,
    ...(endPlatform ? { endPlatform } : {}),
    measured: false,
    source: 'authored-lesson-clock-not-sensor-strain',
  };
}

export function rigBindingContacts(rider, frame) {
  frame.updateMatrixWorld(true);
  return ['LeftAnkle', 'RightAnkle'].map((name) =>
    frame.worldToLocal(rider.bones[name].localToWorld(new THREE.Vector3(0, -0.06, 0.08))),
  );
}

// Deform the owned teaching copy in the assembly's canonical board frame.
// Every frame starts from immutable rest buffers, including the vector wordmark.
export function createTeachingBoardFlex(board, { frame = board.parent, contacts } = {}) {
  if (!frame || contacts?.length !== 2)
    throw new Error('Board flex requires two rig binding contacts');
  frame.updateMatrixWorld(true);
  const frameInverse = frame.matrixWorld.clone().invert();
  const lengthM = 1.55;
  const rayAt = (x, z, up) => {
    const origin = new THREE.Vector3(x, up ? -1 : 1.8, z).applyMatrix4(frame.matrixWorld);
    const direction = new THREE.Vector3(0, up ? 1 : -1, 0).transformDirection(frame.matrixWorld);
    const hit = new THREE.Raycaster(origin, direction)
      .intersectObject(board, true)
      .find((h) => !h.object.userData.trackkVectorWordmark);
    if (!hit) throw new Error('Trackk running base or binding deck is unavailable');
    return hit.point.clone().applyMatrix4(frame.matrixWorld.clone().invert());
  };
  const samples = Array.from({ length: 81 }, (_, i) => {
    const z = (((i / 80) * 1.95 - 0.975) * lengthM) / 2;
    return { z, y: rayAt(0, z, true).y };
  });
  const baseProfile = createBaseProfile(samples, lengthM * 0.35);
  // Project the actual rig's sole reference onto the original deck. Its local
  // deck point stays fixed; no rider joint or binding transform is adjusted.
  const anchors = contacts.map((p) => rayAt(p.x, p.z, false)).sort((a, b) => a.z - b.z);
  const entries = [];
  board.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const originalGeometry = mesh.geometry;
    mesh.geometry = originalGeometry.clone();
    const pos = mesh.geometry.attributes.position,
      rest = pos.array.slice(),
      matrix = frameInverse.clone().multiply(mesh.matrixWorld);
    const inverse = matrix.clone().invert(),
      canonical = new Float64Array(pos.count * 3),
      p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++)
      p.fromArray(rest, i * 3)
        .applyMatrix4(matrix)
        .toArray(canonical, i * 3);
    entries.push({ mesh, originalGeometry, rest, canonical, inverse });
  });
  let lastKey = '',
    lastReceipt = null;
  const outerStart = Math.max(Math.abs(anchors[0].z), Math.abs(anchors[1].z)) + 0.085;
  const outerSpan = Math.max(0.15, lengthM * 0.5 - outerStart);
  const applyBoardLength = (pt, zRest, boardLengthCm) => {
    if (!Number.isFinite(boardLengthCm) || Math.abs(boardLengthCm - 155) <= 0.5) return pt;
    const absZ = Math.abs(zRest);
    if (absZ <= outerStart) return pt;
    const halfDeltaM = ((clamp(boardLengthCm, 130, 190) - 155) / 100) * 0.5;
    const u = clamp((absZ - outerStart) / outerSpan, 0, 1);
    const ramp = u * smooth(Math.min(1, u * 2));
    return {
      x: pt.x,
      y: pt.y,
      z: pt.z + Math.sign(zRest) * halfDeltaM * ramp,
    };
  };
  const pointMap = (input) => {
    const values = { ...input, baseProfile },
      moved = anchors.map((a) => comparisonPoint('replay', a, values, lengthM));
    const ordinary = (p) => {
      const basePt =
        input.enabled === false
          ? { x: p.x, y: p.y, z: p.z }
          : pinComparisonPoint(comparisonPoint('replay', p, values, lengthM), anchors, moved, p.z);
      return applyBoardLength(basePt, p.z, Number(input.boardLengthCm));
    };
    const platform = input.endPlatform,
      amount = clamp(platform?.amount, 0, 1);
    if (
      input.enabled === false ||
      !['nose', 'tail'].includes(platform?.end) ||
      !amount ||
      !Array.isArray(platform.normalBoard) ||
      platform.normalBoard.length !== 3 ||
      !platform.normalBoard.every(Number.isFinite)
    )
      return { point: ordinary, moved };
    const normal = new THREE.Vector3(...platform.normalBoard).normalize();
    if (normal.y < 0.2) return { point: ordinary, moved };
    const sign = platform.end === 'nose' ? 1 : -1,
      binding = sign > 0 ? anchors[1] : anchors[0];
    const startM = 0.07,
      endM = 0.28,
      tipZ = binding.z + sign * endM,
      tip = baseProfile.at(tipZ);
    const centre = (z) => ordinary({ x: 0, y: baseProfile.at(z).height, z });
    const snowHeight = (p) => normal.x * p.x + normal.y * p.y + normal.z * p.z;
    // Place the support tangent below the inner blend so that the smooth join
    // cannot become a lower contact point than the intended platform.
    const height =
      Math.min(
        ...Array.from({ length: 9 }, (_, i) =>
          snowHeight(centre(binding.z + (sign * startM * i) / 8)),
        ),
      ) - 0.006;
    const point = (p) => {
      const raw = ordinary(p),
        distance = sign * (p.z - binding.z);
      if (distance <= 0) return raw;
      const source = baseProfile.at(p.z).height,
        c = ordinary({ x: 0, y: source, z: p.z });
      const curl =
        distance > endM
          ? Math.max(0, source - tip.height - tip.slope * (p.z - tipZ)) *
            smooth((distance - endM) / 0.06)
          : 0;
      const y = (height - normal.x * c.x - normal.z * p.z) / normal.y + curl;
      // The supporting cross-section settles back to the board's edge frame;
      // the opposite end retains its existing torsion and camber curve.
      const xTarget = c.x + p.x,
        yTarget = y + p.y - source;
      const weight = amount * smooth(distance / startM);
      return {
        x: raw.x + (xTarget - raw.x) * weight,
        y: raw.y + (yTarget - raw.y) * weight,
        z: raw.z,
      };
    };
    return {
      point,
      moved,
      platform: {
        version: 'end-loaded-platform-v1',
        end: platform.end,
        amount,
        startZM: binding.z + sign * startM,
        endZM: tipZ,
        supportTwistDeg: 0,
        normalBoard: normal.toArray(),
        source: 'authored-snow-tangent-with-smooth-joins',
        measured: false,
      },
    };
  };
  const point = (p, input) => pointMap(input).point(p);
  function update(input) {
    const key = JSON.stringify({ ...input, phase: undefined });
    if (key === lastKey) {
      lastReceipt = { ...lastReceipt, phase: input.phase };
      return lastReceipt;
    }
    const values = { ...input, baseProfile },
      mapping = pointMap(input),
      movedAnchors = input.enabled === false ? anchors : mapping.moved;
    let maxDisplacementM = 0;
    const p = new THREE.Vector3();
    for (const entry of entries) {
      const pos = entry.mesh.geometry.attributes.position;
      if (input.enabled === false) pos.array.set(entry.rest);
      else
        for (let i = 0; i < pos.count; i++) {
          const rest = {
            x: entry.canonical[i * 3],
            y: entry.canonical[i * 3 + 1],
            z: entry.canonical[i * 3 + 2],
          };
          const moved = mapping.point(rest);
          maxDisplacementM = Math.max(
            maxDisplacementM,
            Math.hypot(moved.x - rest.x, moved.y - rest.y, moved.z - rest.z),
          );
          p.set(moved.x, moved.y, moved.z).applyMatrix4(entry.inverse);
          pos.setXYZ(i, p.x, p.y, p.z);
        }
      pos.needsUpdate = true;
      entry.mesh.geometry.computeVertexNormals();
      entry.mesh.geometry.computeBoundingBox();
      entry.mesh.geometry.computeBoundingSphere();
    }
    const endTwist = (sign) => {
      if (!mapping.platform)
        return comparisonSection(
          input.enabled === false ? 'rigid' : 'replay',
          sign,
          values,
          lengthM,
        ).twistDeg;
      const z = (sign * lengthM) / 2,
        y = baseProfile.at(z).height;
      const left = mapping.point({ x: -0.1, y, z }),
        right = mapping.point({ x: 0.1, y, z });
      return THREE.MathUtils.radToDeg(Math.atan2(right.y - left.y, right.x - left.x));
    };
    const anchorErrorM = Math.max(
      ...anchors.map((a, i) => {
        const p =
          input.enabled === false
            ? a
            : pinComparisonPoint(movedAnchors[i], anchors, movedAnchors, a.z);
        return Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
      }),
    );
    const deckContactErrorM = Math.max(...anchors.map((a) => rayAt(a.x, a.z, false).distanceTo(a)));
    lastKey = key;
    lastReceipt = {
      variant: input.enabled === false ? 'rigid' : 'replay',
      version: TEACHING_BOARD_FLEX_VERSION,
      sourceVersion: BOARD_FLEX_COMPARISON_VERSION,
      phase: input.phase,
      bendMm: input.enabled === false ? 0 : input.bend,
      twistInputDeg: input.enabled === false ? 0 : input.twist,
      noseTwistDeg: endTwist(1),
      tailTwistDeg: endTwist(-1),
      maxDisplacementM,
      anchorErrorM,
      deckContactErrorM,
      anchors: anchors.map((a) => a.toArray()),
      endPlatform: mapping.platform ?? null,
      source: mapping.platform
        ? 'version-2-plus-end-platform-rig-binding-pins'
        : 'version-2-replay-law-rig-binding-pins',
      measured: false,
    };
    return lastReceipt;
  }
  return {
    update,
    point,
    baseProfile,
    dispose() {
      for (const e of entries) {
        e.mesh.geometry.dispose();
        e.mesh.geometry = e.originalGeometry;
      }
    },
  };
}

export function mountBoardFlexControls(doc) {
  if (doc.getElementById('board-flex-controls')) return;
  const aside = doc.querySelector('aside');
  if (!aside) return;
  const panel = doc.createElement('section');
  panel.id = 'board-flex-controls';
  panel.setAttribute('aria-label', 'Board bend and torsion');
  panel.innerHTML =
    '<h2>Board bend &amp; torsion</h2><label class="check"><input id="board-flex-enabled" type="checkbox" checked> Show bend and torsion</label><label for="board-bend">Bend at peak <output id="board-bend-value">4 mm</output></label><input id="board-bend" aria-label="Board bend at peak in millimetres" type="range" min="0" max="60" step="0.5" value="4"><label for="board-twist">Torsion input <output id="board-twist-value">6°</output></label><input id="board-twist" aria-label="Board torsion input in degrees" type="range" min="-20" max="20" step="0.5" value="6"><p id="board-flex-readout" role="status">Loading board shape…</p><p>Version 2 · same lesson clock. Binding points stay fixed. Authored shape, not measured bend, torsion or pressure.</p>';
  aside.prepend(panel);
}
export function readBoardFlexControls(doc) {
  const get = (id) => doc.getElementById(id);
  const twist = get('board-twist');
  const values = {
    enabled: get('board-flex-enabled')?.checked !== false,
    bendMm: Number(get('board-bend')?.value ?? 4),
    twistDeg: Number(twist?.value ?? 6),
    twistLimitDeg: Number(twist?.max ?? 20),
  };
  if (get('board-bend-value')) get('board-bend-value').textContent = values.bendMm + ' mm';
  if (get('board-twist-value'))
    get('board-twist-value').textContent = twist?.disabled
      ? '±' + values.twistLimitDeg + '° locked'
      : values.twistDeg + '°';
  return values;
}
export function showBoardFlexReceipt(doc, receipt) {
  const out = doc.getElementById('board-flex-readout');
  if (!out || !receipt) return;
  out.textContent =
    receipt.variant === 'rigid'
      ? 'Original rigid reference'
      : `Now: ${receipt.bendMm.toFixed(1)} mm bend · nose ${receipt.noseTwistDeg.toFixed(1)}° / tail ${receipt.tailTwistDeg.toFixed(1)}° twist${receipt.endPlatform ? ` · ${receipt.endPlatform.end === 'nose' ? 'Nose' : 'Tail'} platform` : ''}`;
}
export function recordBoardFlex(container, receipt) {
  if (!receipt) return;
  Object.assign(container.dataset, {
    boardFlexVersion: receipt.version,
    boardFlexVariant: receipt.variant,
    boardFlexPhase: String(receipt.phase),
    boardBendMm: String(receipt.bendMm),
    boardTwistInputDeg: String(receipt.twistInputDeg),
    boardNoseTwistDeg: String(receipt.noseTwistDeg),
    boardTailTwistDeg: String(receipt.tailTwistDeg),
    boardFlexMaxDisplacementM: String(receipt.maxDisplacementM),
    boardBindingErrorM: String(receipt.anchorErrorM),
    boardDeckContactErrorM: String(receipt.deckContactErrorM),
    boardEndPlatform: JSON.stringify(receipt.endPlatform ?? null),
    boardFlexMeasured: 'false',
  });
}
