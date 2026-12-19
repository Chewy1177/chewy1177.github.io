import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { sharedTrackkBoardSource } from '/viewer/feedbackEquipment.js';
import { viewerUrl } from '/viewer/viewerRuntime.js';

// Standalone lessons load the same local asset as replay; no substitute board.
// Gloss, profile, vector wordmark and normalization copied without changes from
// app.js in active source commit 13f883c89370235af9a96c41dade251854f0ae58.
export const TEACHING_BOARD_SOURCE = Object.freeze({
  modelPath: '/models/snowboard_trackk.glb?v=trackk-gloss-depth-v21',
  fontPath: '/three/examples/fonts/helvetiker_bold.typeface.json',
  canonicalLengthM: 1.55,
  sourceCommit: '13f883c89370235af9a96c41dade251854f0ae58',
});

const TRACKK_DECK_GLOSS_SHADER_KEY = 'trackk-deck-gloss-v21';

function applyTrackkDeckGloss(material) {
  if (!material || material.name === 'TrackkVectorWordmark') return material;
  if (material.onBeforeCompile?.trackkDeckGloss) return material;

  const previousOnBeforeCompile = material.onBeforeCompile;
  const previousProgramKey = material.customProgramCacheKey.bind(material);
  const compileTrackkDeckGloss = function compileTrackkDeckGloss(shader, renderer) {
    previousOnBeforeCompile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
#ifdef USE_MAP
  // The repaired topsheet UVs put the physical centerline at V ~= 0.835.
  // A restrained roughness difference makes the deck crown catch light in
  // top view without painting a fake highlight into the red base texture.
  float trackkDeckCenterDistance = abs(vMapUv.y - 0.835);
  float trackkDeckCenterGloss = 1.0 - smoothstep(0.018, 0.105, trackkDeckCenterDistance);
  roughnessFactor = clamp(roughnessFactor - trackkDeckCenterGloss * 0.11, 0.28, 1.0);
#endif`,
    );
  };
  compileTrackkDeckGloss.trackkDeckGloss = true;
  material.onBeforeCompile = compileTrackkDeckGloss;
  material.customProgramCacheKey = () => `${previousProgramKey()}|${TRACKK_DECK_GLOSS_SHADER_KEY}`;
  material.userData.trackkDeckGloss = true;
  material.needsUpdate = true;
  return material;
}

const TRACKK_WORDMARK_DECK_INSET_M = 0.00035;

function buildTrackkDeckProfile(board, boardBounds, boardSize) {
  const binCount = 192;
  const bins = Array(binCount).fill(-Infinity);
  const minZ = boardBounds.min.z;
  const spanZ = Math.max(1e-6, boardBounds.max.z - minZ);
  const centerX = (boardBounds.min.x + boardBounds.max.x) * 0.5;
  const centerHalfWidth = boardSize.x * 0.4;
  const point = new THREE.Vector3();
  let sampleCount = 0;

  board.updateMatrixWorld(true);
  board.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position || mesh.userData.trackkVectorWordmark)
      return;
    mesh.updateMatrixWorld(true);
    const positions = mesh.geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld);
      if (Math.abs(point.x - centerX) > centerHalfWidth) continue;
      const fraction = Math.max(0, Math.min(1, (point.z - minZ) / spanZ));
      const binIndex = Math.min(binCount - 1, Math.floor(fraction * binCount));
      bins[binIndex] = Math.max(bins[binIndex], point.y);
      sampleCount++;
    }
  });

  const finiteIndexes = bins
    .map((height, index) => (Number.isFinite(height) ? index : -1))
    .filter((index) => index >= 0);
  if (finiteIndexes.length < 2) {
    const fallbackY = boardBounds.min.y + boardSize.y * 0.55;
    return { heightAt: () => fallbackY, sampleCount, binCount: 0 };
  }

  const filled = bins.slice();
  for (let index = 0; index < filled.length; index++) {
    if (Number.isFinite(filled[index])) continue;
    let left = index - 1;
    let right = index + 1;
    while (left >= 0 && !Number.isFinite(filled[left])) left--;
    while (right < filled.length && !Number.isFinite(filled[right])) right++;
    if (left < 0) filled[index] = filled[right];
    else if (right >= filled.length) filled[index] = filled[left];
    else {
      const fraction = (index - left) / (right - left);
      filled[index] = filled[left] + (filled[right] - filled[left]) * fraction;
    }
  }

  return {
    heightAt(z) {
      const scaled = Math.max(0, Math.min(binCount - 1, ((z - minZ) / spanZ) * (binCount - 1)));
      const left = Math.floor(scaled);
      const right = Math.min(binCount - 1, left + 1);
      const fraction = scaled - left;
      return filled[left] + (filled[right] - filled[left]) * fraction;
    },
    sampleCount,
    binCount: finiteIndexes.length,
  };
}

function createTrackkVectorWordmark(board, font) {
  // Build the wordmark in the board's FINAL canonical frame (+Z nose, +X
  // width, +Y deck-up), then convert it back into board-local coordinates.
  // The GLB's source hierarchy uses a different axis order, which previously
  // turned the word sideways and squeezed it after the auto-orient pass.
  board.updateMatrixWorld(true);
  const boardBounds = new THREE.Box3().setFromObject(board);
  const boardSize = boardBounds.getSize(new THREE.Vector3());
  const geometry = new TextGeometry('trackk', {
    font,
    size: 1,
    depth: 0.018,
    curveSegments: 10,
    bevelEnabled: false,
  });
  geometry.computeBoundingBox();
  const textBounds = geometry.boundingBox;
  const textWidth = Math.max(1e-6, textBounds.max.x - textBounds.min.x);
  const textCenterX = (textBounds.min.x + textBounds.max.x) * 0.5;
  const textCenterY = (textBounds.min.y + textBounds.max.y) * 0.5;
  // 49% of board length is exactly 30% smaller than the previous 70% mark.
  const scale = (boardSize.z * 0.49) / textWidth;
  geometry.translate(-textCenterX, -textCenterY, -textBounds.min.z);
  geometry.scale(scale, scale, scale);
  // Text x-axis runs nose -> tail so "t" is at the nose and the final "k"
  // is at the tail. Text y-axis spans the deck width; extrusion points up.
  geometry.applyMatrix4(new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1));
  geometry.computeBoundingBox();
  const canonicalBounds = geometry.boundingBox;
  const canonicalCenter = canonicalBounds.getCenter(new THREE.Vector3());
  geometry.translate(-canonicalCenter.x, 0, -canonicalCenter.z);

  // Follow the real center-deck curve instead of floating the whole wordmark
  // above the model's highest point (the upturned nose/tail). The base sits
  // 0.35 mm inside the topsheet so no camera angle can reveal an air crack.
  const deckProfile = buildTrackkDeckProfile(board, boardBounds, boardSize);
  const positions = geometry.attributes.position;
  for (let index = 0; index < positions.count; index++) {
    const extrusionY = positions.getY(index) - canonicalBounds.min.y;
    positions.setY(
      index,
      deckProfile.heightAt(positions.getZ(index)) - TRACKK_WORDMARK_DECK_INSET_M + extrusionY,
    );
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  // The geometry is now expressed in board-parent (canonical) coordinates.
  // Store it as a board child without changing that final placement.
  board.updateMatrix();
  geometry.applyMatrix4(board.matrix.clone().invert());
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0,
  });
  material.name = 'TrackkVectorWordmark';
  const wordmark = new THREE.Mesh(geometry, material);
  wordmark.name = 'trackkVectorWordmark';
  wordmark.castShadow = false;
  wordmark.receiveShadow = false;
  wordmark.userData.trackkVectorWordmark = true;
  wordmark.userData.trackkDeckPlacement = 'surface-conforming-inset';
  wordmark.userData.trackkDeckInsetM = TRACKK_WORDMARK_DECK_INSET_M;
  wordmark.userData.trackkDeckProfileSamples = deckProfile.sampleCount;
  wordmark.userData.trackkDeckProfileBins = deckProfile.binCount;
  return wordmark;
}

export function normalizeTeachingBoard(boardObj, font) {
  if (!boardObj?.isObject3D) throw new Error('Trackk snowboard asset is unavailable');
  boardObj.traverse((c) => {
    if (!c.isMesh) return;
    c.castShadow = true;
    c.receiveShadow = true;
    const materials = Array.isArray(c.material) ? c.material : [c.material];
    const glossyMaterials = materials.map(applyTrackkDeckGloss);
    c.material = Array.isArray(c.material) ? glossyMaterials : glossyMaterials[0];
  });
  // 1. Scale to realistic length using the largest dimension.
  {
    const box = new THREE.Box3().setFromObject(boardObj);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) boardObj.scale.setScalar(1.55 / maxDim);
  }

  // 2. Auto-orient: detect length (longest) and thickness (shortest)
  //    axes from the bounding box, build quaternion to align canonical.
  {
    const box = new THREE.Box3().setFromObject(boardObj);
    const size = box.getSize(new THREE.Vector3());
    const axes = [
      { axis: new THREE.Vector3(1, 0, 0), s: size.x },
      { axis: new THREE.Vector3(0, 1, 0), s: size.y },
      { axis: new THREE.Vector3(0, 0, 1), s: size.z },
    ];
    axes.sort((a, b) => b.s - a.s); // [0]=length, [1]=width, [2]=thickness

    // Step A: rotate length axis → +Z
    const qLength = new THREE.Quaternion().setFromUnitVectors(
      axes[0].axis.clone(),
      new THREE.Vector3(0, 0, 1),
    );
    // Step B: rotate around Z so thickness → +Y
    const thicknessAfterA = axes[2].axis.clone().applyQuaternion(qLength);
    const tProj = new THREE.Vector3(thicknessAfterA.x, thicknessAfterA.y, 0);
    const qThickness =
      tProj.lengthSq() > 1e-6
        ? new THREE.Quaternion().setFromUnitVectors(tProj.normalize(), new THREE.Vector3(0, 1, 0))
        : new THREE.Quaternion();
    boardObj.quaternion.premultiply(qThickness.multiply(qLength));
  }

  // 3. Center XZ at origin and lift so the BOTTOM sits at y=0.
  {
    const box = new THREE.Box3().setFromObject(boardObj);
    const center = new THREE.Vector3();
    box.getCenter(center);
    boardObj.position.x -= center.x;
    boardObj.position.z -= center.z;
    boardObj.position.y -= box.min.y;
  }

  if (font) boardObj.add(createTrackkVectorWordmark(boardObj, font));
  boardObj.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(boardObj);
  const dimensions = bounds.getSize(new THREE.Vector3());
  boardObj.userData.teachingSource = 'standalone-canonical-trackk-glb';
  boardObj.userData.teachingSourceCommit = TEACHING_BOARD_SOURCE.sourceCommit;
  boardObj.userData.canonicalDimensionsM = dimensions.toArray();
  return boardObj;
}

const sources = new WeakMap();
const loadBoardAsset = async () =>
  (await new GLTFLoader().loadAsync(viewerUrl(TEACHING_BOARD_SOURCE.modelPath))).scene;
const loadBoardFont = () => new FontLoader().loadAsync(viewerUrl(TEACHING_BOARD_SOURCE.fontPath));
function disposeOwnedBoard(source) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  source.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material)
      ? object.material
      : object.material
        ? [object.material]
        : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  geometries.forEach((value) => value.dispose());
  materials.forEach((value) => value.dispose());
  textures.forEach((value) => value.dispose());
}

export async function ensureTeachingBoardSource({
  window: win = globalThis.window,
  loadBoard = loadBoardAsset,
  loadFont = loadBoardFont,
} = {}) {
  if (!win || !['object', 'function'].includes(typeof win))
    throw new Error('Teaching window is unavailable');
  const cached = sources.get(win);
  if (cached) return cached;
  try {
    const source = sharedTrackkBoardSource(win);
    return { source, owned: false, dispose() {} };
  } catch {
    // No loaded same-origin replay ancestor: load this same canonical GLB locally.
  }
  const previousGetter = win.__boardObj;
  const pending = (async () => {
    let source;
    try {
      const [boardResult, fontResult] = await Promise.allSettled([
        Promise.resolve().then(loadBoard),
        Promise.resolve().then(loadFont),
      ]);
      if (boardResult.status === 'fulfilled') source = boardResult.value;
      if (boardResult.status === 'rejected') throw boardResult.reason;
      if (fontResult.status === 'rejected') throw fontResult.reason;
      const font = fontResult.value;
      if (!font) throw new Error('Trackk wordmark font is unavailable');
      normalizeTeachingBoard(source, font);
      const getter = () => source;
      win.__boardObj = getter;
      let disposed = false;
      return {
        source,
        owned: true,
        dispose() {
          if (disposed) return;
          disposed = true;
          if (win.__boardObj === getter) {
            if (previousGetter === undefined) delete win.__boardObj;
            else win.__boardObj = previousGetter;
          }
          sources.delete(win);
          disposeOwnedBoard(source);
        },
      };
    } catch (error) {
      if (source) disposeOwnedBoard(source);
      sources.delete(win);
      throw error;
    }
  })();
  sources.set(win, pending);
  return pending;
}
