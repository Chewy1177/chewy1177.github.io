import { readStaticEdgingReference, fitStaticEdgingBody } from './staticEdgingMotion.js';
import * as THREE from 'three';
import { createTeachingSlope } from './teachingSlope.js';
import {
  createTeachingBoardFlex,
  rigBindingContacts,
  recordBoardFlex,
} from './teachingBoardFlex.js';
import { achievedAbstractGeometry } from './abstractTeachingView.js';
import { fitFeedbackBodyToRig } from './feedbackBodyFit.js';
import { createTeachingEnvironment } from '/viewer/teachingEnvironment.js';
import {
  copyTrackkTeachingBoard,
  createCanonicalTeachingEquipment,
} from '/viewer/feedbackEquipment.js';
import { createTeachingSnowMarks } from './teachingSnowMarks.js';
import { createSetupRider } from '/viewer/setupRider.js';
import { riderBalanceSnapshot, COM_MODEL } from '/viewer/riderBalance.js';
import { applyTraverseHeadLook } from './traverseGaze.js';
import { JOINT_LIMITS, limitJointRotation } from '/viewer/riderAnatomy.js';
import { teachingFacingSnapshot } from '/viewer/teachingGaze.js';
import { readToeCandidateGeometry } from './toeAngleCandidates.js';
import {
  createLowerBodySteeringArrows,
  createBodyMovementGuides,
} from './lowerBodySteeringArrows.js';
import { relaxedTeachingArmAxes } from '/viewer/pelvicTiltTeachingMotion.js';
import { createTeachingTrackHistory } from './teachingTrackHistory.js';
import { teachingSnowTrackRow } from './casiLessonMotion.js';
import { stopFurrowStrip } from './teachingSnowTrack.js';
import { unifiedSnowTrackVertexColors } from './unifiedSnowTrack.js';
import { MONTY_PIVOT_FORWARD_X, mountPocketEmperorsRig } from '/viewer/pocketEmperorsKit.js';
import {
  createPocketWireframeOverlay,
  createSquigglesSnowDecorations,
} from './pocketWireframeAndSquiggles.js';
import { createPocketV63Overlay, createTailLowCameraController } from './pocketTrackAndTailCam.js';
import { createSlopeSideCameraController } from './pocketSlopeSideCam.js';

// Isolated authored lesson. No live replay state or sensor samples are changed.
export function createTraverseScene(container, extensions = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  renderer.domElement.setAttribute('aria-label', 'Monty demonstrating authored snowboard movement');
  container.append(renderer.domElement);
  let contextLost = false;
  container.dataset.webglContextState = 'active';
  const emitWebglState = (state) => {
    container.dataset.webglContextState = state;
    if (typeof CustomEvent === 'function' && typeof container.dispatchEvent === 'function')
      container.dispatchEvent(
        new CustomEvent('trackk-webgl-context', { bubbles: true, detail: { state } }),
      );
  };
  const onContextLost = (event) => {
    event.preventDefault?.();
    contextLost = true;
    emitWebglState('lost');
  };
  const onContextRestored = () => {
    contextLost = false;
    emitWebglState('restored');
    if (last && !disposed) update(last, options);
  };
  renderer.domElement.addEventListener?.('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener?.('webglcontextrestored', onContextRestored, false);
  const scene = new THREE.Scene();
  const drillDetails = extensions.createDetails?.(THREE, scene) ?? {
    prepareEquipment() {},
    update() {
      return null;
    },
    dispose() {},
  };
  const steeringArrows = createLowerBodySteeringArrows(scene);
  const bodyGuides = createBodyMovementGuides(scene);
  const environment = createTeachingEnvironment({ THREE, scene, renderer, host: container });
  // Opt-in world-fixed practice references for the Traverse studio. The
  // camera follows Monty; these marks stay in snow coordinates to show travel.
  const travelReferences = new THREE.Group();
  travelReferences.name = 'Authored traverse practice lane';
  scene.add(travelReferences);
  travelReferences.visible = false;
  const referenceGrid = new THREE.GridHelper(40, 40, 0x8398a7, 0x8398a7);
  referenceGrid.position.y = 0.004;
  referenceGrid.material.transparent = true;
  referenceGrid.material.opacity = 0.22;
  referenceGrid.material.depthWrite = false;
  referenceGrid.material.toneMapped = false;
  travelReferences.add(referenceGrid);
  referenceGrid.visible = false;
  const laneMaterial = new THREE.LineDashedMaterial({
    color: 0x6b8799,
    dashSize: 0.35,
    gapSize: 0.25,
    transparent: true,
    opacity: 0.7,
    toneMapped: false,
  });
  for (const x of [-2, 2]) {
    const rail = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 0.012, -10),
        new THREE.Vector3(x, 0.012, 10),
      ]),
      laneMaterial,
    );
    rail.computeLineDistances();
    travelReferences.add(rail);
    for (const z of [-8, -4, 0, 4, 8]) {
      const stake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.45, 8),
        new THREE.MeshBasicMaterial({ color: 0x66859b, toneMapped: false }),
      );
      stake.position.set(x, 0.225, z);
      travelReferences.add(stake);
    }
  }
  const snowMarks = createTeachingSnowMarks(THREE, scene, container);
  const squigglesDecorations = createSquigglesSnowDecorations(THREE, scene);
  const pocketV63Overlay = createPocketV63Overlay(THREE, scene, environment);
  const tailLowCam = createTailLowCameraController(THREE);
  const slopeSideCam = createSlopeSideCameraController(THREE);
  let slopeTrackBoundsCache = null;
  let savedFogState = null;
  let lastTrackSamples = [];
  const terrainNotice = container.querySelector('.teaching-terrain-credits p');
  const flatTerrainNotice = terrainNotice?.textContent;
  const defaultCameraFar = 60;
  const camera = new THREE.PerspectiveCamera(37, 1, 0.05, defaultCameraFar);
  const computeSlopeRunBounds = (result, opts) => {
    const trackRows = opts.completeTrack?.fullRows ?? opts.completeTrack?.rows ?? null;
    const trackKey = opts.completeTrack?.baseKey ?? opts.completeTrack?.key ?? null;
    if (Array.isArray(trackRows) && trackRows.length >= 2) {
      if (
        !slopeTrackBoundsCache ||
        slopeTrackBoundsCache.key !== trackKey ||
        slopeTrackBoundsCache.len !== trackRows.length
      ) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (let i = 0; i < trackRows.length; i++) {
          const row = trackRows[i];
          const cx = row?.centre?.x;
          const cz = row?.centre?.z;
          if (Number.isFinite(cx)) {
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
          }
          for (const zVal of [cz, row?.left?.z, row?.right?.z]) {
            if (Number.isFinite(zVal)) {
              if (zVal < minZ) minZ = zVal;
              if (zVal > maxZ) maxZ = zVal;
            }
          }
        }
        slopeTrackBoundsCache = { key: trackKey, len: trackRows.length, minX, maxX, minZ, maxZ };
      }
      const { minX, maxX, minZ, maxZ } = slopeTrackBoundsCache;
      if (
        Number.isFinite(minX) &&
        Number.isFinite(maxX) &&
        maxX > minX &&
        Number.isFinite(minZ) &&
        Number.isFinite(maxZ)
      ) {
        const corridorWidthM =
          Number.isFinite(opts.corridor?.widthM) && opts.corridor.widthM > 0
            ? opts.corridor.widthM
            : Number.isFinite(opts.corridorWidthM) && opts.corridorWidthM > 0
              ? opts.corridorWidthM
              : Math.max(2, maxZ - minZ);
        return {
          minX,
          maxX,
          runLengthM: Math.max(10, maxX - minX),
          corridorMinZ: minZ,
          corridorMaxZ: maxZ,
          corridorWidthM,
        };
      }
    }
    if (
      opts.corridor &&
      Number.isFinite(opts.corridor.minX) &&
      Number.isFinite(opts.corridor.maxX) &&
      opts.corridor.maxX > opts.corridor.minX &&
      Number.isFinite(opts.corridor.minZ) &&
      Number.isFinite(opts.corridor.maxZ)
    ) {
      return {
        minX: opts.corridor.minX,
        maxX: opts.corridor.maxX,
        runLengthM: Math.max(10, opts.corridor.maxX - opts.corridor.minX),
        corridorMinZ: opts.corridor.minZ,
        corridorMaxZ: opts.corridor.maxZ,
        corridorWidthM:
          Number.isFinite(opts.corridor.widthM) && opts.corridor.widthM > 0
            ? opts.corridor.widthM
            : Math.max(2, opts.corridor.maxZ - opts.corridor.minZ),
      };
    }
    const fallbackWidthM =
      Number.isFinite(opts.corridorWidthM) && opts.corridorWidthM > 0 ? opts.corridorWidthM : 6.5;
    const fallbackCycles = Math.max(
      1,
      Number.isFinite(result.sequence?.cycles) ? result.sequence.cycles : 4,
    );
    const displacement = Number.isFinite(result.loopReset?.displacementM)
      ? result.loopReset.displacementM
      : Math.max(20, 10 * fallbackCycles * (fallbackWidthM / 5));
    return {
      minX: 0,
      maxX: displacement,
      runLengthM: Math.max(10, displacement),
      corridorMinZ: -fallbackWidthM * 0.5,
      corridorMaxZ: fallbackWidthM * 0.5,
      corridorWidthM: fallbackWidthM,
    };
  };
  const travelGroup = new THREE.Group();
  scene.add(travelGroup);
  const assembly = new THREE.Group();
  travelGroup.add(assembly);
  const rider = createSetupRider();
  assembly.add(rider.root);
  rider.setStance('regular');
  rider.setOpenStance(false);
  rider.standOnDeck(0.025);
  rider.setArmStanceAxes(relaxedTeachingArmAxes());
  const board = copyTrackkTeachingBoard();
  assembly.add(board);
  rider.standOnDeck(board.userData.teachingDeckY);
  assembly.updateMatrixWorld(true);
  const boardFlex = createTeachingBoardFlex(board, {
    frame: assembly,
    contacts: rigBindingContacts(rider, assembly),
  });
  const oneFootEquipment = createCanonicalTeachingEquipment(rider, assembly);
  const staticFootReference = readStaticEdgingReference(rider, assembly);
  // Capture bind-pose ankle & pelvis positions in rider.root local frame before any pose or V6 offset.
  rider.root.updateWorldMatrix(true, true);
  const ankleNames = ['LeftAnkle', 'RightAnkle'];
  const bindAnkleLocal = ankleNames.map((name) =>
    rider.root.worldToLocal(rider.bones[name].getWorldPosition(new THREE.Vector3())),
  );
  const bindPelvisLocal = rider.root.worldToLocal(
    rider.bones.Hips.getWorldPosition(new THREE.Vector3()),
  );
  const v6Rig = mountPocketEmperorsRig(rider, assembly, {
    stance: 'regular',
    boardLengthCm: 155,
    colorway: 'trackk-alpine',
    snugness: 1.0,
  });
  board.visible = false;
  oneFootEquipment.update(null, { visible: false });
  const wireframeOverlay = createPocketWireframeOverlay(rider.root, rider.bones);
  wireframeOverlay.setMode('solid', v6Rig.garments, v6Rig.bindings);
  container.dataset.boardAsset = 'trackk-all-mountain-155-v6';
  container.dataset.boardHalfWidthM = String(v6Rig.halfWidthM);
  container.dataset.boardDeckY = String(v6Rig.deckTopY);
  container.dataset.garmentVersion = '6';
  container.dataset.pocketColorway = v6Rig.garments.colorway;
  container.dataset.bindingAsset = 'nidecker-hadron-kita-v6';
  container.dataset.pocketXrayMode = 'solid';
  const downhill = new THREE.ArrowHelper(
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(),
    1.2,
    0xad4e3d,
    0.18,
    0.09,
  );
  scene.add(downhill);
  const arrowLabelCanvas = document.createElement('canvas');
  arrowLabelCanvas.width = 512;
  arrowLabelCanvas.height = 96;
  const labelContext = arrowLabelCanvas.getContext('2d');
  labelContext.fillStyle = 'rgba(255,253,247,.94)';
  labelContext.fillRect(0, 0, 512, 96);
  labelContext.fillStyle = '#873728';
  labelContext.font = 'bold 34px system-ui';
  labelContext.textAlign = 'center';
  labelContext.textBaseline = 'middle';
  labelContext.fillText('Illustrative downhill', 256, 48);
  const arrowLabelTexture = new THREE.CanvasTexture(arrowLabelCanvas);
  const arrowLabel = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: arrowLabelTexture, depthTest: false }),
  );
  arrowLabel.scale.set(1.45, 0.27, 1);
  arrowLabel.renderOrder = 6;
  scene.add(arrowLabel);
  const travelArrow = new THREE.ArrowHelper(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(),
    0.75,
    0x704ba0,
    0.15,
    0.08,
  );
  scene.add(travelArrow);
  const marker = (color, size) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(size, 12, 8),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
      }),
    );
    m.renderOrder = 5;
    scene.add(m);
    return m;
  };
  const com = marker(0xd5a514, 0.033),
    pelvis = marker(0x9b4a76, 0.023),
    projection = marker(0xd5a514, 0.019);
  com.renderOrder = 8;
  projection.renderOrder = 8;
  pelvis.renderOrder = 8;
  const line = (color, useVertexColors = false, depthTest = false) => {
    const l = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: useVertexColors ? 0xffffff : color,
        vertexColors: useVertexColors,
        depthTest,
        depthWrite: false,
      }),
    );
    l.frustumCulled = false;
    l.renderOrder = depthTest ? 2 : 4;
    scene.add(l);
    return l;
  };
  const gravity = line(0xd5a514),
    contact = line(0x0284c7),
    trail = line(0x0284c7, true, true);
  const leftTrack = line(0x0d9488, true, true),
    rightTrack = line(0xd97706, true, true);
  const trackBand = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  trackBand.frustumCulled = false;
  trackBand.renderOrder = 1;
  scene.add(trackBand);
  const stopFurrows = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  stopFurrows.name = 'Retained authored sideslip stop furrows';
  stopFurrows.frustumCulled = false;
  stopFurrows.renderOrder = 3;
  stopFurrows.visible = false;
  scene.add(stopFurrows);
  let trailPoints = [],
    leftTrackPoints = [],
    rightTrackPoints = [],
    completeTrackKey = null,
    stopFurrowKey = null;
  const tracks = createTeachingTrackHistory();
  const bindingTracks = createTeachingTrackHistory();
  const frontBindingTrack = line(0x0d9488, false, true),
    rearBindingTrack = line(0xd97706, false, true);
  frontBindingTrack.visible = rearBindingTrack.visible = false;
  let support = createTeachingSlope();
  const ensureBufferedAttrs = (geom, userData, vertexCount, withColor = true) => {
    const needed = Math.max(vertexCount * 3, 6);
    let posBuf = userData.posBuf;
    let colBuf = userData.colBuf;
    let posAttr = geom.getAttribute('position');
    let colAttr = withColor ? geom.getAttribute('color') : null;
    if (!posBuf || posBuf.length < needed || !posAttr || (withColor && (!colBuf || !colAttr))) {
      const cap = Math.max(needed, 2048 * 3);
      posBuf = new Float32Array(cap);
      userData.posBuf = posBuf;
      posAttr = new THREE.BufferAttribute(posBuf, 3);
      geom.setAttribute('position', posAttr);
      if (withColor) {
        colBuf = new Float32Array(cap);
        userData.colBuf = colBuf;
        colAttr = new THREE.BufferAttribute(colBuf, 3);
        geom.setAttribute('color', colAttr);
      }
    }
    return { posBuf, colBuf, posAttr, colAttr };
  };
  const setBand = (samples = [], rowColors = []) => {
    const maxTris = Math.max(0, leftTrackPoints.length - 1) * 2;
    const { posBuf, colBuf, posAttr, colAttr } = ensureBufferedAttrs(
      trackBand.geometry,
      trackBand.userData,
      maxTris * 3,
      true,
    );
    let vIdx = 0;
    for (let i = 1; i < leftTrackPoints.length; i++) {
      if (samples[i]?.airborne || samples[i - 1]?.airborne) continue;
      const a = samples[i - 1]?._bandLeft ?? support.project(leftTrackPoints[i - 1], 0.006),
        b = samples[i - 1]?._bandRight ?? support.project(rightTrackPoints[i - 1], 0.006),
        c = samples[i]?._bandLeft ?? support.project(leftTrackPoints[i], 0.006),
        d = samples[i]?._bandRight ?? support.project(rightTrackPoints[i], 0.006);
      const ca = rowColors[i - 1]?.bedRgb ?? [0.055, 0.647, 0.914],
        cb = rowColors[i]?.bedRgb ?? ca;
      const pts = [a, b, c, b, d, c];
      const cols = [ca, ca, cb, ca, cb, cb];
      for (let k = 0; k < 6; k++) {
        const p = pts[k],
          col = cols[k],
          o = vIdx * 3;
        posBuf[o] = p.x;
        posBuf[o + 1] = p.y;
        posBuf[o + 2] = p.z;
        colBuf[o] = col[0];
        colBuf[o + 1] = col[1];
        colBuf[o + 2] = col[2];
        vIdx++;
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    trackBand.geometry.setDrawRange(0, vIdx);
  };
  const setLine = (l, points, samples = null, rowColors = null, colorKey = 'railRgb') => {
    const useColor = Boolean(l.material?.vertexColors);
    const maxVerts = Math.max(points.length * 2, 2);
    const { posBuf, colBuf, posAttr, colAttr } = ensureBufferedAttrs(
      l.geometry,
      l.userData,
      maxVerts,
      useColor,
    );
    let vIdx = 0;
    for (let i = 1; i < points.length; i++) {
      if (samples && (samples[i]?.airborne || samples[i - 1]?.airborne)) continue;
      const p0 = points[i - 1],
        p1 = points[i];
      const o0 = vIdx * 3,
        o1 = (vIdx + 1) * 3;
      posBuf[o0] = p0.x;
      posBuf[o0 + 1] = p0.y;
      posBuf[o0 + 2] = p0.z;
      posBuf[o1] = p1.x;
      posBuf[o1 + 1] = p1.y;
      posBuf[o1 + 2] = p1.z;
      if (useColor && colBuf) {
        const c0 = rowColors?.[i - 1]?.[colorKey] ?? [0.008, 0.518, 0.78],
          c1 = rowColors?.[i]?.[colorKey] ?? c0;
        colBuf[o0] = c0[0];
        colBuf[o0 + 1] = c0[1];
        colBuf[o0 + 2] = c0[2];
        colBuf[o1] = c1[0];
        colBuf[o1 + 1] = c1[1];
        colBuf[o1 + 2] = c1[2];
      }
      vIdx += 2;
    }
    if (vIdx === 0 && points.length > 0) {
      for (let i = 0; i < points.length; i++) {
        const p = points[i],
          o = vIdx * 3;
        posBuf[o] = p.x;
        posBuf[o + 1] = p.y;
        posBuf[o + 2] = p.z;
        if (useColor && colBuf) {
          const c = rowColors?.[i]?.[colorKey] ?? [0.008, 0.518, 0.78];
          colBuf[o] = c[0];
          colBuf[o + 1] = c[1];
          colBuf[o + 2] = c[2];
        }
        vIdx++;
      }
    }
    posAttr.needsUpdate = true;
    if (colAttr) colAttr.needsUpdate = true;
    l.geometry.setDrawRange(0, vIdx);
  };
  const setStopFurrows = () => {
    const positions = [],
      colors = [];
    for (const notch of tracks.notches) {
      const strip = stopFurrowStrip(notch);
      colors.push(...strip.colors);
      for (let i = 0; i < strip.positions.length; i += 3)
        positions.push(
          ...support
            .point({ x: strip.positions[i], y: strip.positions[i + 1], z: strip.positions[i + 2] })
            .toArray(),
        );
    }
    stopFurrows.geometry.dispose();
    stopFurrows.geometry = new THREE.BufferGeometry();
    stopFurrows.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    stopFurrows.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    stopFurrows.visible = positions.length > 0;
  };
  // Quiet outside limits follow the retained snow tracks down the slope.
  // Width is across the extrema of those edge traces, not board sidecut radius.
  const corridorGroup = new THREE.Group();
  scene.add(corridorGroup);
  corridorGroup.visible = false;
  const boundary = () => {
    const value = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: 0x786987,
        dashSize: 0.24,
        gapSize: 0.19,
        transparent: true,
        opacity: 0.7,
        depthTest: false,
        fog: false,
        toneMapped: false,
      }),
    );
    value.frustumCulled = false;
    value.renderOrder = 3;
    corridorGroup.add(value);
    return value;
  };
  const corridorLeft = boundary(),
    corridorRight = boundary();
  const corridorRuler = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: 0x786987,
      transparent: true,
      opacity: 0.7,
      depthTest: false,
      fog: false,
      toneMapped: false,
    }),
  );
  corridorRuler.frustumCulled = false;
  corridorRuler.renderOrder = 3;
  corridorGroup.add(corridorRuler);
  const corridorCanvas = document.createElement('canvas');
  corridorCanvas.width = 512;
  corridorCanvas.height = 80;
  const corridorContext = corridorCanvas.getContext('2d');
  const corridorTexture = new THREE.CanvasTexture(corridorCanvas);
  corridorTexture.colorSpace = THREE.SRGBColorSpace;
  const corridorLabel = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: corridorTexture,
      transparent: true,
      depthTest: false,
      fog: false,
      toneMapped: false,
    }),
  );
  corridorLabel.scale.set(2.1, 0.33, 1);
  corridorLabel.renderOrder = 5;
  corridorGroup.add(corridorLabel);
  let corridorLabelText = '',
    corridorBoundaryKey = '';
  const joints = ['LeftHip', 'LeftKnee', 'LeftAnkle', 'RightHip', 'RightKnee', 'RightAnkle'].map(
    (name) => ({ name, mesh: marker(0xeb895a, 0.019) }),
  );
  const jointColorStill = new THREE.Color(0x52718e);
  const jointColorBlend = new THREE.Color(0xf59e0b);
  const jointColorActive = new THREE.Color(0x9bcc15);
  const tmpJointColor = new THREE.Color();
  const jointMotionState = Object.fromEntries(
    joints.map(({ name }) => [
      name,
      { prevQ: new THREE.Quaternion(), prevPhase: 0, prevKey: '', activity: 0, initialized: false },
    ]),
  );
  assembly.updateMatrixWorld(true);
  rider.root.updateMatrix();
  let baseline = bindAnkleLocal.map((p) => p.clone().applyMatrix4(rider.root.matrix));
  let basePelvis = bindPelvisLocal.clone().applyMatrix4(rider.root.matrix);
  let last = null,
    options = {},
    disposed = false,
    currentStance = 'regular',
    currentLegacyKit = false;
  const tmpSeatDown = new THREE.Vector3();
  const tmpNoseEdge = new THREE.Vector3();
  const syncRiderPlacement = (nextStance, nextLegacyKit) => {
    const normalizedStance = nextStance === 'goofy' ? 'goofy' : 'regular';
    const deckY = nextLegacyKit ? board.userData.teachingDeckY : v6Rig.deckTopY;
    const rootX = nextLegacyKit
      ? 0
      : normalizedStance === 'goofy'
        ? -MONTY_PIVOT_FORWARD_X
        : MONTY_PIVOT_FORWARD_X;
    rider.setStance(normalizedStance);
    rider.standOnDeck(deckY);
    rider.root.position.x = rootX;
    rider.root.updateMatrix();
    travelGroup.updateMatrixWorld(true);
    baseline = bindAnkleLocal.map((p) => p.clone().applyMatrix4(rider.root.matrix));
    basePelvis = bindPelvisLocal.clone().applyMatrix4(rider.root.matrix);
    currentStance = normalizedStance;
    currentLegacyKit = nextLegacyKit;
  };
  const ds = container.dataset;
  ds.sceneSource = 'existing-monty-rig-authored-motion';
  ds.comModel = COM_MODEL.id;
  ds.positionMeasured = 'false';
  function update(result, opts = {}) {
    if (disposed) return;
    const boardFlexReceipt = boardFlex.update(
      opts.boardFlex ?? {
        enabled: false,
        twist: 0,
        bend: 0,
        gain: 1,
        load: 100,
        camberMm: 6,
        phase: opts.phase,
      },
    );
    result = extensions.fitBoardSupport?.(THREE, result, board, assembly) ?? result;
    const example = result.motion;
    last = result;
    options = opts;
    const previousSlopeDeg = support.slopeDeg;
    support = createTeachingSlope(opts.teachingSlopeDeg ?? 0);
    const slopeChanged = previousSlopeDeg !== support.slopeDeg;
    const worldPosition = support.point(result.position);
    const vectorFrom = (value) => new THREE.Vector3(value?.x ?? 0, value?.y ?? 0, value?.z ?? 0);
    const downhillDirection = vectorFrom(result.downhillDirection ?? { x: 1, y: 0, z: 0 })
      .applyQuaternion(support.rotation)
      .normalize();
    const travelDirection = vectorFrom(
      result.travelDirection ?? {
        x: Math.sin(result.headingRad),
        y: 0,
        z: Math.cos(result.headingRad),
      },
    )
      .applyQuaternion(support.rotation)
      .normalize();
    ds.downhillDirection = JSON.stringify(downhillDirection.toArray());
    ds.travelDirection = JSON.stringify(travelDirection.toArray());
    downhill.setDirection(downhillDirection);
    travelArrow.visible = !result.staticEdging && travelDirection.lengthSq() > 1e-12;
    downhill.visible = arrowLabel.visible = !result.staticEdging;
    if (travelArrow.visible) travelArrow.setDirection(travelDirection);
    travelArrow.position
      .copy(support.point({ ...result.position, y: 0.035 }))
      .addScaledVector(travelDirection, 0.95);
    const stance = opts.stance ?? result.motion.target.stance ?? 'regular';
    const boardOff = Boolean(result.drill?.boardOffAnalogy || result.drill?.boardOffWalking);
    const useLegacyKit = opts.useLegacyKit === true;
    const targetRootX = useLegacyKit
      ? 0
      : stance === 'goofy'
        ? -MONTY_PIVOT_FORWARD_X
        : MONTY_PIVOT_FORWARD_X;
    if (
      stance !== currentStance ||
      useLegacyKit !== currentLegacyKit ||
      Math.abs(rider.root.position.x - targetRootX) > 1e-6
    ) {
      syncRiderPlacement(stance, useLegacyKit);
    }
    ds.stance = stance;
    travelGroup.position.copy(worldPosition);
    travelGroup.quaternion
      .copy(support.rotation)
      .multiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), result.headingRad),
      );
    const showTravelReferences = opts.travelReferences === true;
    travelReferences.visible = showTravelReferences;
    travelReferences.quaternion.copy(support.rotation);
    snowMarks.quaternion.copy(support.rotation);
    ds.teachingSnowMarks = snowMarks.visible ? 'world-fixed-grey-flecks' : 'hidden';
    ds.teachingReferenceGridVisible = 'false';
    // Keep the reference lane fixed at the snow-frame origin, not under the camera.
    ds.teachingTravelReferences = showTravelReferences ? 'world-fixed-practice-lane' : 'hidden';
    ds.teachingReferenceMeasured = 'false';
    environment.surface.setRelief(showTravelReferences ? 1.3 : 0.7);
    environment.ground.material.color.setHex(0xe9f0f6);
    const isSlopeSide =
      opts.cameraView === 'slope-side' && !result.staticEdging && !result.drill?.boardOffAnalogy;
    const slopeBounds = isSlopeSide ? computeSlopeRunBounds(result, opts) : null;
    if (isSlopeSide && slopeBounds) {
      const midX = (slopeBounds.minX + slopeBounds.maxX) * 0.5;
      const midZ = (slopeBounds.corridorMinZ + slopeBounds.corridorMaxZ) * 0.5;
      const midWorld = support.point({ x: midX, y: 0, z: midZ });
      const neededSpanM = Math.max(slopeBounds.runLengthM + 140, slopeBounds.corridorWidthM + 120);
      const groundScale = Math.max(1, Math.ceil(neededSpanM / 80));
      environment.ground.scale.set(groundScale, 1, groundScale);
      environment.follow(midWorld.x, midWorld.z);
    } else {
      if (environment.ground.scale.x !== 1 || environment.ground.scale.z !== 1) {
        environment.ground.scale.set(1, 1, 1);
      }
      environment.follow(worldPosition.x, worldPosition.z);
    }
    environment.ground.quaternion.copy(support.rotation);
    environment.ground.position.copy(
      support.gravityProjection(environment.ground.position, -0.018),
    );
    environment.backdrop.group.position.y = support.slopeDeg ? worldPosition.y : 0;
    ds.teachingSupport = support.slopeDeg ? 'inclined-authored-plane' : 'flat-authored-plane';
    ds.teachingSlopeDeg = String(support.slopeDeg);
    ds.teachingSnowNormal = JSON.stringify(support.normal.toArray());
    if (terrainNotice && slopeChanged)
      terrainNotice.textContent = support.slopeDeg
        ? flatTerrainNotice.replace(
            'The teaching ground stays flat;',
            `The teaching snow is an authored ${support.slopeDeg}° slope;`,
          )
        : flatTerrainNotice;
    downhill.position.copy(
      support.point({ x: result.position.x + 0.45, y: 0.02, z: result.position.z - 1.2 }),
    );
    arrowLabel.position.copy(
      support.point({ x: result.position.x + 1, y: 0.12, z: result.position.z - 2 }),
    );
    arrowLabel.visible = support.slopeDeg > 0 || opts.teachingLabels !== false;
    if (arrowLabel.material.fog !== (support.slopeDeg === 0)) {
      arrowLabel.material.fog = support.slopeDeg === 0;
      arrowLabel.material.toneMapped = support.slopeDeg === 0;
      arrowLabel.material.needsUpdate = true;
    }
    const armPulse = Math.max(
      0,
      Math.min(1, Number.isFinite(example.target.armPulse) ? example.target.armPulse : 0),
    );
    const usePocketArms = opts.pocketV63Overlay === true && !useLegacyKit;
    let armAxes;
    let pocketElbowFlexDeg = 0;
    if (usePocketArms) {
      const armScale = THREE.MathUtils.clamp(
        (Number.isFinite(opts.armSwingPercent) ? opts.armSwingPercent : 100) / 100,
        0,
        1.5,
      );
      const corridorM = Number.isFinite(opts.corridorWidthM) ? opts.corridorWidthM : 6.5;
      const carveRatio = 1 - THREE.MathUtils.clamp(example.target.slidingAmount ?? 1, 0, 1);
      const racyOpen =
        THREE.MathUtils.clamp((corridorM - 4.5) / 7.5, 0, 1) * (0.35 + 0.65 * carveRatio);
      const cycles = Math.max(1, result.sequence?.cycles ?? 3);
      const theta = 2 * Math.PI * cycles * (Number.isFinite(opts.phase) ? opts.phase : 0);
      const noseIsLeft = stance !== 'goofy';
      const swBlend = Number.isFinite(example.target.switchBlend)
        ? THREE.MathUtils.clamp(example.target.switchBlend, 0, 1)
        : example.target.inSwitchHalf === true
          ? 1
          : 0;
      const absRollNorm = THREE.MathUtils.clamp(
        Math.abs(Number(example.target.boardRollDeg) || 0) / 26,
        0,
        1,
      );
      const isToe = (result.activeEdge ?? example.target.edge) === 'toe';
      const toeFactor = (isToe ? 1 : -1) * absRollNorm;
      const inclPct = Number.isFinite(opts.inclinationPercent)
        ? opts.inclinationPercent
        : Number.isFinite(example.target.inclinationPercent)
          ? example.target.inclinationPercent
          : 50;
      const q01 = (x) => {
        const u = THREE.MathUtils.clamp(x, 0, 1);
        return u * u * u * (u * (u * 6 - 15) + 10);
      };
      const euroReach =
        q01((Math.abs(Number(example.target.boardRollDeg) || 0) - 38) / 27) *
        q01((inclPct - 60) / 40);
      const transSwing = Math.sin(theta) * 0.35 + Math.cos(theta) * 0.65;
      // Relaxed closer-in arm carriage (replacing wide 15-20 deg spread) with smooth
      // reciprocal swivel that opens into racy wide/carved turns and blends across 180° spins.
      const spread = THREE.MathUtils.clamp(
        6.8 - 2.6 * racyOpen + 2.0 * armPulse * armScale,
        3.2,
        11,
      );
      const buildAxesForLead = (leadLeft) => {
        const sign = leadLeft ? 1 : -1;
        const lead = {
          x: -7 - (5 + 6 * racyOpen + 5 * transSwing) * armScale - 16 * euroReach,
          y: sign * (4 + 12 * racyOpen + 5 * Math.max(0, -toeFactor)) * armScale,
          z: (leadLeft ? spread : -spread) + (leadLeft ? 6 : -6) * euroReach,
        };
        const trail = {
          x:
            -8 -
            (6 + 11 * racyOpen * Math.max(0, toeFactor) - 5 * transSwing) * armScale -
            12 * euroReach * Math.max(0, toeFactor),
          y:
            sign *
            ((4 + 15 * racyOpen) * Math.max(0, toeFactor) -
              5 * Math.max(0, -toeFactor) +
              6 * transSwing) *
            armScale,
          z: leadLeft ? -(spread + 1.2) : spread + 1.2,
        };
        return {
          left: leadLeft ? lead : trail,
          right: leadLeft ? trail : lead,
        };
      };
      const fwdAxes = buildAxesForLead(noseIsLeft);
      if (swBlend <= 1e-4) {
        armAxes = fwdAxes;
      } else if (swBlend >= 1 - 1e-4) {
        armAxes = buildAxesForLead(!noseIsLeft);
      } else {
        const swAxes = buildAxesForLead(!noseIsLeft);
        const lerpAxis = (a, b) => ({
          x: THREE.MathUtils.lerp(a.x, b.x, swBlend),
          y: THREE.MathUtils.lerp(a.y, b.y, swBlend),
          z: THREE.MathUtils.lerp(a.z, b.z, swBlend),
        });
        armAxes = {
          left: lerpAxis(fwdAxes.left, swAxes.left),
          right: lerpAxis(fwdAxes.right, swAxes.right),
        };
      }
      pocketElbowFlexDeg = -8 * Math.min(1.2, armScale);
    } else {
      armAxes = relaxedTeachingArmAxes(armPulse);
    }
    const armSpread = armAxes.left.z;
    rider.setArmStanceAxes(armAxes);
    ds.authoredArmPulse = String(armPulse);
    ds.armSpreadDeg = String(armSpread);
    rider.setModeledBody(example.pose, example.model);
    if (usePocketArms) {
      rider.applyJointStance(
        Math.abs(pocketElbowFlexDeg) > 0.1
          ? {
              LeftElbow: { x: pocketElbowFlexDeg, y: 0, z: 0 },
              RightElbow: { x: pocketElbowFlexDeg, y: 0, z: 0 },
            }
          : {},
      );
    }
    drillDetails.prepareEquipment(rider);
    rider.setEvidencePresentation({ tier: 'unavailable', solid: false, applyMaterials: false });
    assembly.quaternion.copy(example.board);
    assembly.position.copy(example.boardPosition);
    travelGroup.updateMatrixWorld(true);
    const xrayMode =
      opts.xrayMode === 'xray' || opts.xrayMode === 'wireframe' ? opts.xrayMode : 'solid';
    let oneFootReceipt;
    if (!useLegacyKit) {
      board.visible = false;
      oneFootEquipment.update(null, { visible: false });
      v6Rig.bindings.left.root.visible = true;
      v6Rig.bindings.right.root.visible = true;
      const v6BoardLengthCm = Number.isFinite(opts.boardLengthCm)
        ? opts.boardLengthCm
        : Number.isFinite(example.target.boardLengthCm)
          ? example.target.boardLengthCm
          : 155;
      let v6DecamberMm = 0;
      if (opts.boardFlex?.enabled !== false && result?.drill?.airborne !== true) {
        const absRoll = Math.abs(
          Number.isFinite(example.target.boardRollDeg) ? example.target.boardRollDeg : 0,
        );
        const uEdge = THREE.MathUtils.clamp(absRoll / 9.0, 0, 1);
        const smoothEdge = uEdge * uEdge * uEdge * (uEdge * (uEdge * 6 - 15) + 10);
        const restCamberMm = Number.isFinite(opts.boardFlex?.camberMm)
          ? opts.boardFlex.camberMm
          : 6;
        const bananaSagMm = Math.max(
          0,
          Number.isFinite(boardFlexReceipt.bendMm) ? boardFlexReceipt.bendMm : 0,
        );
        const camberFlattenMm = Math.max(
          restCamberMm * smoothEdge,
          Math.min(restCamberMm, bananaSagMm),
        );
        v6DecamberMm = THREE.MathUtils.clamp(camberFlattenMm + bananaSagMm, 0, 28);
      }
      const v6TwistDeg = THREE.MathUtils.clamp(
        Number.isFinite(boardFlexReceipt.twistInputDeg) ? boardFlexReceipt.twistInputDeg : 0,
        -20,
        20,
      );
      const ownerDoc =
        container.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
      const desiredColorway =
        opts.colorway || ownerDoc?.body?.dataset?.pocketColorway || 'trackk-alpine';
      v6Rig.update({
        bendMm: v6DecamberMm,
        twistDeg: v6TwistDeg,
        boardLengthCm: v6BoardLengthCm,
        stance,
        colorway: desiredColorway,
        visible: !boardOff,
        oneFootRear: example.target.oneFootRear ?? null,
      });
      const eeHalfM = v6Rig.board?.eeHalfM ?? 0.575;
      const decamberM = v6DecamberMm * 0.001;
      const pinRatioSq = (0.275 / eeHalfM) ** 2;
      const contactFlexDy = decamberM * (1 - pinRatioSq);
      const rootLiftY = Number.isFinite(v6Rig.board?.root?.position?.y)
        ? v6Rig.board.root.position.y
        : 0;
      const contactLocalY = contactFlexDy + rootLiftY;
      const absTwistRad = THREE.MathUtils.degToRad(Math.abs(v6TwistDeg));
      const twistDropM = v6Rig.halfWidthM * Math.sin(absTwistRad);
      if (
        !boardOff &&
        !result?.drill?.airborne &&
        !result?.hopTraverse?.airborne &&
        (v6DecamberMm > 0 || absTwistRad > 0)
      ) {
        const absRollRad = THREE.MathUtils.degToRad(
          Math.min(75, Math.abs(Number(example.target.boardRollDeg) || 0)),
        );
        const waistClearanceRoom =
          0.006 - decamberM * pinRatioSq + rootLiftY + 0.025 * Math.tan(absRollRad);
        const twistInwardRoom =
          v6Rig.halfWidthM * (1 - Math.cos(absTwistRad)) * Math.tan(absRollRad);
        const twistedEdgeRoom = contactLocalY - twistDropM + twistInwardRoom;
        const seatDropY = Math.min(contactLocalY, waistClearanceRoom, twistedEdgeRoom);
        if (Math.abs(seatDropY) > 1e-7) {
          tmpSeatDown.set(0, -1, 0).applyQuaternion(example.board);
          assembly.position.addScaledVector(tmpSeatDown, seatDropY);
        }
      }
      const pivotX = example.pivot?.x ?? 0;
      const hasEdgePivot = Math.abs(pivotX) > 1e-6;
      const contactXLocal = hasEdgePivot
        ? Math.sign(pivotX) * v6Rig.halfWidthM * Math.cos(absTwistRad)
        : 0;
      const contactYLocal = hasEdgePivot ? contactLocalY - twistDropM : contactLocalY;
      const contactZLocal = hasEdgePivot && pivotX * v6TwistDeg > 0 ? -eeHalfM : eeHalfM;
      const noseEdgeInTravel = tmpNoseEdge
        .set(contactXLocal, contactYLocal, contactZLocal)
        .applyQuaternion(example.board)
        .add(assembly.position);
      const contactGapMm = Math.abs(noseEdgeInTravel.x - pivotX) * 1000;
      wireframeOverlay.setMode(xrayMode, v6Rig.garments, v6Rig.bindings);
      const oneFootActive = Boolean(
        example.target.oneFootRear?.strappedSide === 'Left' &&
        example.target.oneFootRear?.freeSide === 'Right',
      );
      oneFootReceipt = {
        active: oneFootActive,
        bindingAsset: 'nidecker-hadron-kita-v6',
        positionMeasured: false,
      };
      ds.pocketXrayMode = xrayMode;
      ds.garmentVersion = '6';
      ds.pocketColorway = v6Rig.garments.colorway;
      ds.bindingAsset = 'nidecker-hadron-kita-v6';
      ds.boardAsset = 'trackk-all-mountain-155-v6';
      ds.v6BoardDecamberMm = v6DecamberMm.toFixed(2);
      ds.v6BoardNetCamberMm = (6 - v6DecamberMm).toFixed(2);
      ds.v6ContactEdgeGapMm = contactGapMm.toFixed(2);
      ds.oneFootTeaching = JSON.stringify(oneFootReceipt);
    } else {
      v6Rig.board.root.visible = false;
      v6Rig.garments.mesh.visible = false;
      v6Rig.bindings.left.root.visible = false;
      v6Rig.bindings.right.root.visible = false;
      v6Rig.bindings.setBindingVisibility(false);
      wireframeOverlay.setMode('solid', null, null);
      if (rider.bodyMesh) rider.bodyMesh.visible = true;
      board.visible = !boardOff;
      oneFootReceipt = oneFootEquipment.update(example.target.oneFootRear, {
        visible: !boardOff,
      });
      ds.pocketXrayMode = 'solid';
      ds.garmentVersion = '4';
      ds.oneFootTeaching = JSON.stringify(oneFootReceipt);
      ds.bindingAsset = oneFootReceipt.bindingAsset;
      ds.boardAsset = board.userData.teachingAsset;
      delete ds.v6BoardDecamberMm;
      delete ds.v6BoardNetCamberMm;
      delete ds.v6ContactEdgeGapMm;
    }
    recordBoardFlex(container, boardFlexReceipt);
    const lookDirection = result.lookDirection
      ? vectorFrom(result.lookDirection).applyQuaternion(support.rotation)
      : travelDirection;
    const gaze = applyTraverseHeadLook(
      rider,
      result,
      lookDirection.lengthSq() > 1e-12
        ? lookDirection
        : new THREE.Vector3(0, 0, 1).transformDirection(assembly.matrixWorld),
    );
    // Horizon-leveling head roll for Pocket Knife V6: riders level their eyes to gravity
    // (world +Y), never overriding recorded head/neck sensor streams.
    const hasMeasuredHead = rider.root.userData.fusedRoles?.some((role) =>
      ['rider-head', 'rider-neck'].includes(role),
    );
    if (
      opts.pocketV63Overlay === true &&
      !useLegacyKit &&
      !hasMeasuredHead &&
      rider.bones?.Neck &&
      rider.bones?.Head
    ) {
      rider.root.updateMatrixWorld(true);
      const worldUp = new THREE.Vector3(0, 1, 0);
      for (const [name, limits, weight] of [
        ['Neck', JOINT_LIMITS.neck, 0.45],
        ['Head', JOINT_LIMITS.head, 0.55],
      ]) {
        const bone = rider.bones[name];
        const worldQ = bone.getWorldQuaternion(new THREE.Quaternion());
        const headFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQ).normalize();
        const headRight = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQ).normalize();
        const headUp = new THREE.Vector3(0, 1, 0).applyQuaternion(worldQ).normalize();
        const projUp = worldUp.clone().addScaledVector(headFwd, -worldUp.dot(headFwd));
        if (projUp.lengthSq() > 1e-6) {
          projUp.normalize();
          const rollErr = Math.atan2(projUp.dot(headRight), projUp.dot(headUp));
          const qRoll = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 0, 1),
            -rollErr * weight,
          );
          const constrained = limitJointRotation(bone.quaternion.clone().multiply(qRoll), limits);
          bone.quaternion.copy(constrained.quaternion);
          bone.updateMatrixWorld(true);
        }
      }
    }
    travelGroup.updateMatrixWorld(true);
    ds.seriesBDrill = JSON.stringify(result.drill ?? null);
    ds.drillDetails = JSON.stringify(
      drillDetails.update(rider, result, support, {
        board: useLegacyKit ? board : v6Rig.board.root,
        camera,
        oneFootActive: oneFootReceipt.active,
        guides: opts.guides !== false,
      }),
    );
    if (!useLegacyKit) {
      board.visible = false;
      v6Rig.board.root.visible = !boardOff;
    }
    ds.gazeSource = gaze?.source ?? 'unavailable';
    ds.gazeResidualDeg = Number.isFinite(gaze?.residualDeg)
      ? String(gaze.residualDeg)
      : 'unavailable';
    ds.gazeLimited = String(gaze?.limited === true);
    ds.gazeRequestedDirection = JSON.stringify(gaze?.requestedWorldDirection ?? null);
    ds.gazeAchievedDirection = JSON.stringify(gaze?.achievedWorldDirection ?? null);
    const arrowReceipt = steeringArrows.update(
      rider,
      opts.guides === false ? { ...example.target, rotation: 'default' } : example.target,
      opts.phase,
    );
    ds.steeringArrows = String(arrowReceipt.visible);
    ds.steeringArrowSource = arrowReceipt.source;
    ds.steeringSequence = JSON.stringify(example.target.lowerBodySteering ?? null);
    ds.jTurnSlide = JSON.stringify(example.target.jTurnSlide ?? null);
    ds.garlandSlide = JSON.stringify(example.target.garlandSlide ?? null);
    ds.steeringArrowDirection = String(arrowReceipt.directionSign ?? 'unavailable');
    ds.steeringArrowThickness = String(arrowReceipt.thicknessScale);
    ds.steeringArrowOpacity = String(arrowReceipt.opacity);
    ds.steeringArrowRotationSource = arrowReceipt.rotationSource;
    ds.steeringArrowAnimation = arrowReceipt.animation;
    ds.steeringArrowPulse = String(arrowReceipt.pulse);
    ds.steeringArrowFlowAngle = String(arrowReceipt.flowAngle);
    ds.steeringKnees = JSON.stringify(
      Object.fromEntries(
        ['Left', 'Right'].map((side) => [
          side,
          {
            positionBoard: assembly
              .worldToLocal(rider.bones[side + 'Knee'].getWorldPosition(new THREE.Vector3()))
              .toArray(),
            planeYawDeg: rider.root.userData.anatomy?.joints?.[side + 'Knee']?.planeYaw ?? null,
          },
        ]),
      ),
    );
    const guides = bodyGuides.update(rider, example.target, opts.guides !== false);
    ds.movementGuideMode = guides.mode ?? '';
    ds.movementGuides = String(guides.visible);
    ds.movementGuideSource = guides.source;
    const facing = teachingFacingSnapshot(rider, assembly);
    ds.bodyFacing = JSON.stringify(facing);
    let shoulderLevel = null;
    if (example.target.shouldersLevelToSnow === true) {
      const across = rider.bones.LeftShoulder.getWorldPosition(new THREE.Vector3()).sub(
        rider.bones.RightShoulder.getWorldPosition(new THREE.Vector3()),
      );
      shoulderLevel = {
        angleDeg: THREE.MathUtils.radToDeg(Math.atan2(across.y, Math.hypot(across.x, across.z))),
        source: 'solved-monty-shoulders-flat-snow-plane',
        positionMeasured: false,
      };
      ds.shoulderLevelDeg = String(shoulderLevel.angleDeg);
      ds.shoulderLevelSource = shoulderLevel.source;
      ds.shoulderSideBendDeg = String(example.target.shoulderSideBendDeg);
    } else {
      delete ds.shoulderLevelDeg;
      delete ds.shoulderLevelSource;
      delete ds.shoulderSideBendDeg;
    }
    const toeGeometry = readToeCandidateGeometry(
      rider,
      opts.toeTargetDeg,
      result.toeCandidate ?? {},
    );
    const toeAngles = {};
    for (const [side, boneSide] of [
      ['left', 'Left'],
      ['right', 'Right'],
    ])
      toeAngles[side] = {
        actualDeg: toeGeometry?.angles?.[boneSide] ?? null,
        requestedDeg: result.toeCandidate?.requestedIncludedAngleDeg ?? null,
        residualDeg: toeGeometry?.residualDeg?.[boneSide] ?? null,
        trajectoryResidualDeg: toeGeometry?.trajectoryResidualDeg?.[boneSide] ?? null,
      };
    ds.toeAngleSource = toeGeometry?.source ?? 'unavailable';
    ds.toeAngleReadouts = JSON.stringify(toeAngles);
    ds.toeCandidateGeometry = JSON.stringify(toeGeometry);
    ds.toeAnglePeakTargetDeg = Number.isFinite(opts.toeTargetDeg)
      ? String(opts.toeTargetDeg)
      : 'current';
    ds.toeAngleTrajectoryReferenceDeg = Number.isFinite(
      result.toeCandidate?.requestedIncludedAngleDeg,
    )
      ? String(result.toeCandidate.requestedIncludedAngleDeg)
      : 'unavailable';
    ds.toeAnglePeakLimited = String(toeGeometry?.peakLimited === true);
    const balance = riderBalanceSnapshot(rider, assembly);
    const comSnowHeight = balance
      ? balance.com.clone().sub(worldPosition).dot(support.normal)
      : null;
    const comForeAftM = balance
      ? assembly.worldToLocal(balance.com.clone()).z - (baseline[0].z + baseline[1].z) / 2
      : null;
    ds.modelComForeAftM = Number.isFinite(comForeAftM) ? String(comForeAftM) : 'unavailable';
    ds.foreAftCom = JSON.stringify(example.target.foreAftCom ?? null);
    ds.downUnweighting = JSON.stringify(example.target.downUnweighting ?? null);
    ds.modelComSnowHeightM = Number.isFinite(comSnowHeight) ? String(comSnowHeight) : 'unavailable';
    ds.downUnweightingHeightErrorM =
      Number.isFinite(example.target.downUnweighting?.targetHeightM) &&
      Number.isFinite(comSnowHeight)
        ? String(comSnowHeight - example.target.downUnweighting.targetHeightM)
        : 'unavailable';
    com.visible = gravity.visible = projection.visible = !!balance;
    if (balance) {
      com.position.copy(balance.com);
      projection.position.copy(support.gravityProjection(balance.com, 0.003));
      setLine(gravity, [balance.com, projection.position]);
      ds.modelCom = balance.com.toArray().join(',');
      ds.comSnowProjection = projection.position.toArray().join(',');
    }
    pelvis.position.copy(rider.bones.Hips.getWorldPosition(new THREE.Vector3()));
    const edgePoint = example.pivot;
    const contactWorld = travelGroup.localToWorld(edgePoint.clone());
    const boardCentreWorld = assembly.localToWorld(new THREE.Vector3());
    const contactDownhillOffsetM = contactWorld
      .clone()
      .sub(boardCentreWorld)
      .dot(downhillDirection);
    const contactUphill = contactDownhillOffsetM < -0.0001;
    ds.contactDownhillOffsetM = String(contactDownhillOffsetM);
    ds.contactEdgeIsUphill = String(contactUphill);
    ds.contactWorldPosition = JSON.stringify(contactWorld.toArray());
    setLine(contact, [
      travelGroup.localToWorld(new THREE.Vector3(edgePoint.x, 0.005, -0.85)),
      travelGroup.localToWorld(new THREE.Vector3(edgePoint.x, 0.005, 0.85)),
    ]);
    const trailPoint = support.point({ x: result.position.x, y: 0.009, z: result.position.z });
    const activeHalfWidthM = useLegacyKit ? board.userData.teachingHalfWidthM : v6Rig.halfWidthM;
    ds.boardHalfWidthM = String(activeHalfWidthM);
    const visualRow = teachingSnowTrackRow(result, activeHalfWidthM);
    const cutWeight = Number.isFinite(visualRow.cutWeight)
      ? visualRow.cutWeight
      : example.target.turnStyle === 'carve'
        ? 1
        : example.target.turnStyle === 'blend'
          ? 0.5
          : 0;
    const cutStyle = ['carve', 'blend'].includes(example.target.turnStyle) || cutWeight > 0;
    // Unified Standard (#3): Always show Nose & Tail contact-point rails so the
    // width separation (sliding) vs razor convergence (carving) is visible at all times.
    trail.visible = leftTrack.visible = rightTrack.visible = trackBand.visible = true;
    trail.material.color.setHex(0xffffff);
    trackBand.material.color.setHex(0xffffff);
    trackBand.material.opacity = THREE.MathUtils.lerp(0.28, 0.68, cutWeight);
    ds.trackShape = visualRow.semantic;
    ds.trackWidthM = String(
      Math.hypot(visualRow.right.x - visualRow.left.x, visualRow.right.z - visualRow.left.z),
    );
    ds.trackCutWeight = String(visualRow.cutWeight);
    ds.trackCorridorWitness = 'unchanged-board-footprint';
    const fullTrack = opts.completeTrackVisible === true && opts.completeTrack;
    const currentPassOnly =
      example.target.family === 'sideslip' || visualRow.currentPassOnly === true;
    const historyChanged = tracks.add({
      ...visualRow,
      phase: opts.phase,
      mode: opts.trackKey ?? opts.mode,
      currentPassOnly,
    });
    const nextFurrowKey = JSON.stringify([
      opts.trackKey ?? opts.mode,
      support.slopeDeg,
      tracks.notches.map((n) => n.id),
    ]);
    if (nextFurrowKey !== stopFurrowKey) {
      if (tracks.notches.length || stopFurrows.geometry.attributes.position?.count)
        setStopFurrows();
      stopFurrowKey = nextFurrowKey;
    }
    ds.snowStopFurrows = String(tracks.notches.length);
    ds.snowStopFurrowSource = 'authored-visual-depression-not-force-simulation';
    ds.snowStopFurrowPhases = JSON.stringify(tracks.notches.map((n) => n.phase));
    const changed = fullTrack
      ? slopeChanged || fullTrack.key !== completeTrackKey
      : slopeChanged || completeTrackKey !== null || historyChanged;
    if (changed) {
      const samples = fullTrack ? fullTrack.rows : tracks.samples;
      lastTrackSamples = samples;
      completeTrackKey = fullTrack ? fullTrack.key : null;
      const slopeKey = `${support.slopeDeg}|${opts.edge}|${cutWeight.toFixed(3)}`;
      const rowColors = new Array(samples.length);
      trailPoints = new Array(samples.length);
      leftTrackPoints = new Array(samples.length);
      rightTrackPoints = new Array(samples.length);
      for (let i = 0; i < samples.length; i++) {
        const row = samples[i];
        if (row._projSlopeKey !== slopeKey) {
          const trailPt = support.point({ ...row.centre, y: 0.009 });
          const leftPt = support.point({ ...row.left, y: 0.011 });
          const rightPt = support.point({ ...row.right, y: 0.011 });
          const bandLeft = support.project(leftPt, 0.006);
          const bandRight = support.project(rightPt, 0.006);
          const meta = row._trackMeta;
          const colors = unifiedSnowTrackVertexColors({
            edge: row.activeEdge ?? meta?.activeEdge ?? opts.edge,
            boardRollDeg: row.boardRollDeg ?? meta?.boardRollDeg ?? example.target.boardRollDeg,
            cutWeight: row.cutWeight ?? meta?.cutWeight ?? (cutStyle ? 1 : 0),
            daylight: true,
          });
          Object.defineProperties(row, {
            _projSlopeKey: { value: slopeKey, writable: true, enumerable: false },
            _trailPt: { value: trailPt, writable: true, enumerable: false },
            _leftPt: { value: leftPt, writable: true, enumerable: false },
            _rightPt: { value: rightPt, writable: true, enumerable: false },
            _bandLeft: { value: bandLeft, writable: true, enumerable: false },
            _bandRight: { value: bandRight, writable: true, enumerable: false },
            _colors: { value: colors, writable: true, enumerable: false },
          });
        }
        trailPoints[i] = row._trailPt;
        leftTrackPoints[i] = row._leftPt;
        rightTrackPoints[i] = row._rightPt;
        rowColors[i] = row._colors;
      }
      const trackFallback = [trailPoint, trailPoint];
      const fallbackColors = [
        unifiedSnowTrackVertexColors({
          edge: visualRow.activeEdge ?? opts.edge,
          boardRollDeg: visualRow.boardRollDeg ?? example.target.boardRollDeg,
          cutWeight: visualRow.cutWeight ?? (cutStyle ? 1 : 0),
          daylight: true,
        }),
      ];
      fallbackColors.push(fallbackColors[0]);
      setLine(
        leftTrack,
        leftTrackPoints.length > 1 ? leftTrackPoints : trackFallback,
        samples,
        leftTrackPoints.length > 1 ? rowColors : fallbackColors,
        'noseRailRgb',
      );
      setLine(
        rightTrack,
        rightTrackPoints.length > 1 ? rightTrackPoints : trackFallback,
        samples,
        rightTrackPoints.length > 1 ? rowColors : fallbackColors,
        'tailRailRgb',
      );
      setBand(samples, rowColors);
      setLine(
        trail,
        trailPoints.length > 1 ? trailPoints : trackFallback,
        samples,
        trailPoints.length > 1 ? rowColors : fallbackColors,
        'railRgb',
      );
      squigglesDecorations.updateGhostBananas(samples, support, cutWeight);
      squigglesDecorations.updateApexDots(samples, support);
    }
    if (result.hopTraverse) {
      ds.hopAirborne = String(result.hopTraverse.airborne);
      ds.hopLiftM = String(result.hopTraverse.liftM);
    } else {
      delete ds.hopAirborne;
      delete ds.hopLiftM;
    }
    ds.trackSamples = String(trailPoints.length);
    ds.trackSource = 'authored-visual-snow-track';
    ds.trackRetention =
      currentPassOnly || fullTrack?.coverage === 'created-to-playhead'
        ? 'current-loop-to-playhead'
        : fullTrack
          ? 'complete-authored-loop'
          : 'until-lesson-change';
    ds.trackCoverage = fullTrack?.coverage ?? (fullTrack ? '0–100%' : 'played-portion');
    ds.trackStartPosition = JSON.stringify(trailPoints[0] ?? null);
    ds.trackEndPosition = JSON.stringify(trailPoints.at(-1) ?? null);
    frontBindingTrack.visible = rearBindingTrack.visible = opts.bindingTrails === true;
    if (opts.bindingTrails) {
      // Same sole reference points as the original swivel studio. These are
      // solved Monty bindings, not a measured trace or a foot pinned to snow.
      const bindings = ankleNames.map((name) =>
        support.project(rider.bones[name].localToWorld(new THREE.Vector3(0, -0.06, 0.08)), 0.014),
      );
      if (
        bindingTracks.add({
          phase: opts.phase,
          mode: opts.trackKey ?? opts.mode,
          centre: trailPoint,
          left: bindings[0],
          right: bindings[1],
        })
      ) {
        setLine(
          frontBindingTrack,
          bindingTracks.samples.map((row) => row.left),
        );
        setLine(
          rearBindingTrack,
          bindingTracks.samples.map((row) => row.right),
        );
      }
      ds.bindingTrackSamples = String(bindingTracks.samples.length);
      ds.bindingTrackSource = 'solved-monty-sole-reference-points';
    } else {
      delete ds.bindingTrackSamples;
      delete ds.bindingTrackSource;
    }
    corridorGroup.visible = !!opts.corridor;
    corridorLabel.visible = opts.teachingLabels !== false;
    ds.corridorVisible = String(corridorGroup.visible);
    if (opts.corridor) {
      const { minZ, maxZ, minX, maxX, widthM } = opts.corridor;
      const boundaryKey = [minZ, maxZ, minX, maxX].join(',');
      if (corridorBoundaryKey !== boundaryKey) {
        setLine(corridorLeft, [
          new THREE.Vector3(minX - 0.5, 0.012, minZ),
          new THREE.Vector3(maxX + 0.5, 0.012, minZ),
        ]);
        setLine(corridorRight, [
          new THREE.Vector3(minX - 0.5, 0.012, maxZ),
          new THREE.Vector3(maxX + 0.5, 0.012, maxZ),
        ]);
        corridorLeft.computeLineDistances();
        corridorRight.computeLineDistances();
        corridorBoundaryKey = boundaryKey;
      }
      const x = result.position.x + 1.4,
        y = 0.016;
      setLine(corridorRuler, [
        new THREE.Vector3(x, y, minZ),
        new THREE.Vector3(x, y, maxZ),
        new THREE.Vector3(x - 0.17, y, minZ),
        new THREE.Vector3(x + 0.17, y, minZ),
        new THREE.Vector3(x - 0.17, y, maxZ),
        new THREE.Vector3(x + 0.17, y, maxZ),
      ]);
      const labelText = `${widthM.toFixed(1)} m corridor`;
      if (corridorLabelText !== labelText) {
        corridorContext.clearRect(0, 0, 512, 80);
        corridorContext.fillStyle = 'rgba(255,253,247,.88)';
        corridorContext.fillRect(0, 0, 512, 80);
        corridorContext.fillStyle = '#655274';
        corridorContext.font = '600 34px system-ui';
        corridorContext.textAlign = 'center';
        corridorContext.textBaseline = 'middle';
        corridorContext.fillText(labelText, 256, 40);
        corridorTexture.needsUpdate = true;
        corridorLabelText = labelText;
      }
      corridorLabel.position.set(x, 0.15, (minZ + maxZ) / 2);
      ds.corridorBounds = JSON.stringify({ minZ, maxZ, minX, maxX });
      ds.corridorBoundarySource = 'outside-authored-snow-edge-traces';
    } else {
      delete ds.corridorBounds;
      delete ds.corridorBoundarySource;
    }
    if (result.staticEdging) {
      for (const trace of [trail, leftTrack, rightTrack, trackBand, stopFurrows])
        trace.visible = false;
    }
    contact.visible =
      Math.abs(example.target.boardRollDeg) > 0.001 &&
      !result.hopTraverse?.airborne &&
      !result.drill?.airborne &&
      !result.drill?.terrainProfile;
    ds.snowContactVisible = String(contact.visible);
    const useDynamicJointHue = opts.pocketV63Overlay === true && !useLegacyKit;
    const curPhase = Number.isFinite(opts.phase) ? opts.phase : 0;
    const jointCycles = Math.max(1, result.sequence?.cycles ?? 3);
    const jointKey = String(opts.trackKey ?? opts.mode ?? '');
    const jointActivitiesOut = {};
    joints.forEach(({ name, mesh }) => {
      const bone = rider.bones[name];
      mesh.position.copy(bone.getWorldPosition(new THREE.Vector3()));
      mesh.visible = opts.joints !== false;
      if (useDynamicJointHue) {
        const st = jointMotionState[name];
        const q = bone.quaternion;
        let dPhase = curPhase - st.prevPhase;
        if (dPhase < -0.5) dPhase += 1;
        else if (dPhase > 0.5) dPhase -= 1;
        const keyChanged = jointKey !== st.prevKey;
        if (!st.initialized || keyChanged || Math.abs(dPhase) >= 0.08) {
          st.prevQ.copy(q);
          st.prevPhase = curPhase;
          st.prevKey = jointKey;
          if (!st.initialized || keyChanged) st.activity = 0;
          st.initialized = true;
        } else if (Math.abs(dPhase) > 1e-5) {
          const dot = Math.min(1, Math.abs(q.dot(st.prevQ)));
          const degDelta = 2 * Math.acos(dot) * (180 / Math.PI);
          const degPerCycle = degDelta / (Math.abs(dPhase) * jointCycles);
          const rawAct = THREE.MathUtils.clamp((degPerCycle - 8) / 68, 0, 1);
          st.activity += 0.45 * (rawAct - st.activity);
          st.prevQ.copy(q);
          st.prevPhase = curPhase;
        }
        const act = THREE.MathUtils.clamp(st.activity, 0, 1);
        if (act <= 0.5) {
          tmpJointColor.copy(jointColorStill).lerp(jointColorBlend, act * 2);
        } else {
          tmpJointColor.copy(jointColorBlend).lerp(jointColorActive, (act - 0.5) * 2);
        }
        mesh.material.color.copy(tmpJointColor);
        jointActivitiesOut[name] = Number(act.toFixed(3));
      } else {
        mesh.material.color.setHex(0xeb895a);
      }
    });
    if (useDynamicJointHue) {
      ds.jointActivities = JSON.stringify(jointActivitiesOut);
    }
    ds.jointMarkersVisible = String(joints.filter(({ mesh }) => mesh.visible).length);
    ds.jointMarkerSource = 'solved-monty-bones';
    const footError = Math.max(
      ...ankleNames.map((name, i) => {
        const target = baseline[i].clone(),
          offset = example.model.authoredFootOffsets?.[name.startsWith('Left') ? 'Left' : 'Right'];
        if (offset) target.add(new THREE.Vector3(...offset));
        return assembly
          .worldToLocal(rider.bones[name].getWorldPosition(new THREE.Vector3()))
          .distanceTo(target);
      }),
    );
    ds.authoredFootOffsets = JSON.stringify(example.model.authoredFootOffsets ?? null);
    ds.footPositionsBoard = JSON.stringify(
      Object.fromEntries(
        ankleNames.map((name) => [
          name,
          assembly.worldToLocal(rider.bones[name].getWorldPosition(new THREE.Vector3())).toArray(),
        ]),
      ),
    );
    const offset = assembly
      .worldToLocal(rider.bones.Hips.getWorldPosition(new THREE.Vector3()))
      .sub(basePelvis);
    const offsetError = offset.distanceTo(example.model.pelvisOffset);
    const trunkError = rider.root.userData.anatomy?.joints?.trunk?.errorDeg ?? 0;
    ds.footErrorM = String(footError);
    ds.pelvisOffsetErrorM = String(offsetError);
    ds.trunkResidualDeg = String(trunkError);
    ds.poseLimited = String(
      offsetError > 0.005 || trunkError > 1 || rider.root.userData.legConstraintFeasible === false,
    );
    ds.legFeasible = String(rider.root.userData.legConstraintFeasible === true);
    ds.poseAvailable = 'true';
    ds.mode = opts.mode;
    ds.edge = opts.edge;
    ds.activeEdge = opts.edge;
    ds.phase = String(opts.phase);
    ds.boardRollDeg = String(example.target.boardRollDeg);
    ds.travelPosition = JSON.stringify(result.position);
    ds.headingDeg = String(THREE.MathUtils.radToDeg(result.headingRad));
    ds.flexPhase = String(result.flexPhase);
    ds.loopReset = JSON.stringify(result.loopReset);
    ds.jointReadouts = JSON.stringify(
      Object.fromEntries(
        ['LeftAnkle', 'LeftKnee', 'LeftHip'].map((name) => [
          name,
          rider.root.userData.anatomy?.joints?.[name] || null,
        ]),
      ),
    );
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, rect.width),
      height = Math.max(1, rect.height);
    const old = renderer.getSize(new THREE.Vector2());
    if (old.x !== width || old.y !== height) renderer.setSize(width, height, false);
    const isTailLow =
      opts.cameraView === 'tail-low' && !result.staticEdging && !result.drill?.boardOffAnalogy;
    if (isSlopeSide && slopeBounds) {
      tailLowCam.reset();
      if (scene.fog) {
        if (!savedFogState) {
          savedFogState = {
            near: scene.fog.near,
            far: scene.fog.far,
            density: scene.fog.density,
          };
        }
        if ('near' in scene.fog && 'far' in scene.fog) {
          scene.fog.near = Math.max(savedFogState.near ?? 0, slopeBounds.runLengthM * 1.4 + 80);
          scene.fog.far = Math.max(savedFogState.far ?? 0, slopeBounds.runLengthM * 2.6 + 180);
        }
        if ('density' in scene.fog && Number.isFinite(savedFogState.density)) {
          scene.fog.density = Math.min(savedFogState.density, 0.00015);
        }
      }
      const slopeFraming = slopeSideCam.apply({
        camera,
        support,
        worldPosition,
        riderPosition: result.position,
        runLengthM: slopeBounds.runLengthM,
        corridorMinZ: slopeBounds.corridorMinZ,
        corridorMaxZ: slopeBounds.corridorMaxZ,
        corridorWidthM: slopeBounds.corridorWidthM,
        zoom: opts.zoom ?? 1,
        sideSign: opts.slopeSideSign ?? 1,
        phase: opts.phase ?? 0,
        aspect: width / height,
        runKey: String(opts.trackKey ?? opts.mode ?? ''),
        durationSec: opts.loopDurationSec,
      });
      ds.slopeCamFraming = JSON.stringify(slopeFraming);
      delete ds.tailCamFraming;
      ds.tailCamOrbitAz = String(slopeFraming.orbitAzDeg ?? -65);
      ds.tailCamOrbitEl = String(slopeFraming.orbitElDeg ?? 8);
      ds.tailCamOrbitZoom = String(slopeFraming.orbitZoom ?? 1);
      ds.cameraMode = 'slope-side';
    } else {
      slopeSideCam.reset();
      delete ds.slopeCamFraming;
      if (camera.far !== defaultCameraFar) {
        camera.far = defaultCameraFar;
      }
      if (savedFogState && scene.fog) {
        if ('near' in scene.fog && Number.isFinite(savedFogState.near)) {
          scene.fog.near = savedFogState.near;
        }
        if ('far' in scene.fog && Number.isFinite(savedFogState.far)) {
          scene.fog.far = savedFogState.far;
        }
        if ('density' in scene.fog && Number.isFinite(savedFogState.density)) {
          scene.fog.density = savedFogState.density;
        }
        savedFogState = null;
      }
      if (isTailLow) {
        const pelvisSnowH = pelvis.position.clone().sub(worldPosition).dot(support.normal);
        const tailFraming = tailLowCam.apply({
          camera,
          support,
          worldPosition,
          headingRad: result.headingRad,
          boardRollDeg: example.target.boardRollDeg,
          pelvisHeightM: pelvisSnowH,
          zoom: opts.zoom ?? 1,
          phase: opts.phase ?? 0,
          aspect: width / height,
        });
        ds.tailCamFraming = JSON.stringify(tailFraming);
        ds.tailCamOrbitAz = String(tailFraming.orbitAzDeg ?? 180);
        ds.tailCamOrbitEl = String(tailFraming.orbitElDeg ?? 12);
        ds.tailCamOrbitZoom = String(tailFraming.orbitZoom ?? 1);
        ds.cameraMode = 'tail-low';
      } else {
        tailLowCam.reset();
        delete ds.tailCamOrbitAz;
        delete ds.tailCamOrbitEl;
        delete ds.tailCamOrbitZoom;
        if (camera.fov !== 37) camera.fov = 37;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        const elevation = THREE.MathUtils.degToRad(opts.elevation ?? 25),
          azimuth = THREE.MathUtils.degToRad(opts.azimuth ?? -55);
        const distance = 4.1 / (opts.zoom ?? 1);
        const target = worldPosition
          .clone()
          .add(new THREE.Vector3(0, opts.cameraFocusY ?? 0.83, 0));
        camera.position
          .copy(target)
          .add(
            new THREE.Vector3(
              Math.sin(azimuth) * Math.cos(elevation),
              Math.sin(elevation),
              Math.cos(azimuth) * Math.cos(elevation),
            ).multiplyScalar(distance),
          );
        camera.up.set(
          -Math.sin(azimuth) * Math.sin(elevation),
          Math.cos(elevation),
          -Math.cos(azimuth) * Math.sin(elevation),
        );
        camera.lookAt(target);
        delete ds.tailCamFraming;
        ds.cameraMode = 'orbit';
      }
    }
    ds.cameraFocusY = String(opts.cameraFocusY ?? 0.83);
    ds.staticEdging = JSON.stringify(result.staticEdging ?? null);
    ds.foreAftRiding = JSON.stringify(result.foreAftRiding ?? null);
    ds.cameraZoom = String(opts.zoom ?? 1);
    ds.cameraElevation = String(opts.elevation ?? 25);
    ds.cameraAzimuth = String(opts.azimuth ?? -55);
    if (result.drill?.terrainProfile?.length || result.drill?.boardOffAnalogy) {
      for (const trace of [trail, leftTrack, rightTrack, trackBand, stopFurrows])
        trace.visible = false;
    }
    if (result.drill?.boardOffAnalogy) contact.visible = false;
    const hideSquiggles = Boolean(
      result.staticEdging || result.drill?.terrainProfile?.length || result.drill?.boardOffAnalogy,
    );
    squigglesDecorations.setVisible(!hideSquiggles);
    squigglesDecorations.updatePlumbTieBar(
      balance?.com ?? null,
      balance ? projection.position : null,
      contactWorld,
      support,
      !hideSquiggles &&
        Boolean(balance) &&
        !result.hopTraverse?.airborne &&
        !result.drill?.airborne,
    );
    const useV63Overlay = opts.pocketV63Overlay === true && !useLegacyKit;
    const boardForwardDirection = new THREE.Vector3(0, 0, 1)
      .applyQuaternion(travelGroup.quaternion)
      .normalize();
    // In Switch travel the tail leads downhill; orient the slip fork along the active leading end.
    if (boardForwardDirection.dot(travelDirection) < 0) {
      boardForwardDirection.negate();
    }
    const comLegLengthM = balance
      ? balance.com.distanceTo(assembly.localToWorld(new THREE.Vector3(0, 0.025, 0)))
      : null;
    const v63Telemetry = pocketV63Overlay.update({
      samples: fullTrack
        ? fullTrack.rows
        : lastTrackSamples.length
          ? lastTrackSamples
          : tracks.samples,
      support,
      cutWeight,
      frontFootPivot: example.target.frontFootPivot ?? opts.frontFootPivot ?? 0,
      comWorld: balance?.com ?? null,
      comFoot: balance ? projection.position : null,
      comHeightM: comSnowHeight,
      comLegLengthM,
      edgeChange: example.target.edgeChange ?? opts.edgeChange ?? null,
      contactWorld,
      worldPosition,
      travelDirection,
      boardForwardDirection,
      activeEdge: opts.edge,
      phase: opts.phase ?? 0,
      cycles: result.sequence?.cycles ?? 4,
      durationSec: result.sequence?.durationSec,
      trackKey: opts.trackKey ?? opts.mode ?? '',
      hidden: !useV63Overlay || hideSquiggles,
      airborne: Boolean(result.hopTraverse?.airborne || result.drill?.airborne),
      layers: opts.pocketV63Layers,
      legacyNodes: useV63Overlay
        ? {
            squigglesBananaGroup: squigglesDecorations.bananaGroup,
            apexDotGroup: squigglesDecorations.apexGroup,
            plumbTieGroup: squigglesDecorations.tieBarGroup,
            trackBand,
            leftTrack,
            rightTrack,
            trail,
            gravity,
            travelArrow,
          }
        : null,
    });
    ds.v63OverlayTelemetry = JSON.stringify(v63Telemetry);
    ds.overlayLayers = JSON.stringify(v63Telemetry.layers);
    const squigglesStats = squigglesDecorations.getStats();
    ds.squigglesApexDots = String(squigglesStats.apexDotCount);
    ds.squigglesGhostBananaTris = String(squigglesStats.ghostBananaTriangles);
    ds.snowTraceVisible = String(
      trail.visible ||
        leftTrack.visible ||
        rightTrack.visible ||
        trackBand.visible ||
        stopFurrows.visible,
    );
    try {
      if (!contextLost) renderer.render(scene, camera);
    } catch (error) {
      ds.renderError = error.message.slice(0, 180);
      throw error;
    }
    const geometry = {
      available: false,
      reason:
        'Travel heading requires separate ground-frame analysis; only the generic COM marker is displayed.',
    };
    ds.geometry = JSON.stringify(geometry);
    const abstractGeometry = achievedAbstractGeometry(rider, assembly, result.headingRad);
    ds.abstractGeometry = JSON.stringify(abstractGeometry);
    return {
      fittedResult: result,
      gaze,
      facing,
      shoulderLevel,
      toeAngles,
      toeGeometry,
      contactUphill,
      contactDownhillOffsetM,
      limited:
        ds.poseLimited === 'true' ||
        example.target.downUnweighting?.limited === true ||
        example.target.foreAftCom?.limited === true,
      footError,
      com: balance?.com.toArray() ?? null,
      comSnowHeight,
      comForeAftM,
      geometry,
      abstractGeometry,
      boardFlex: boardFlexReceipt,
      joints: rider.root.userData.anatomy?.joints,
    };
  }
  const observer = new ResizeObserver(() => {
    if (last && container.getClientRects().length) update(last, options);
  });
  observer.observe(container);
  return {
    update,
    staticFootReference,
    fitFeedbackBody: (result) => {
      const targetStance = result?.motion?.target?.stance;
      if (
        (targetStance === 'regular' || targetStance === 'goofy') &&
        targetStance !== currentStance
      ) {
        syncRiderPlacement(targetStance, currentLegacyKit);
      }
      return result.staticEdging
        ? fitStaticEdgingBody(rider, result)
        : fitFeedbackBodyToRig(rider, result);
    },
    get boardHalfWidthM() {
      return currentLegacyKit ? board.userData.teachingHalfWidthM : v6Rig.halfWidthM;
    },
    boardDeckY: board.userData.teachingDeckY,
    neutralPelvis: basePelvis.toArray(),
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      pocketV63Overlay.dispose();
      squigglesDecorations.dispose();
      wireframeOverlay.dispose();
      v6Rig.dispose();
      oneFootEquipment.dispose();
      boardFlex.dispose();
      steeringArrows.dispose();
      bodyGuides.dispose();
      drillDetails.dispose();
      environment.dispose();
      const gs = new Set(),
        ms = new Set();
      scene.traverse((o) => {
        if (o.geometry) gs.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : [])
          ms.add(m);
      });
      gs.forEach((g) => g.dispose());
      ms.forEach((m) => m.dispose());
      arrowLabelTexture.dispose();
      corridorTexture.dispose();
      renderer.domElement.removeEventListener?.('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener?.('webglcontextrestored', onContextRestored, false);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
