import * as THREE from 'three';
import { createCanonicalBinding, stripPrimitiveBindings } from './canonicalBinding.js';
export { createCanonicalBinding, stripPrimitiveBindings } from './canonicalBinding.js';

// Opt-in presentation for owned teaching riders. The default replay rig stays
// unchanged, and the real boot shells remain the one source for foot geometry.
export function createCanonicalTeachingEquipment(rider, frame) {
  const skins = new Map(),
    bindings = new Map();
  let disposed = false;
  const localAnkle = (side) => {
    frame.updateWorldMatrix(true, false);
    rider.bones[side + 'Ankle'].updateWorldMatrix(true, false);
    return frame.matrixWorld
      .clone()
      .invert()
      .multiply(rider.bones[side + 'Ankle'].matrixWorld);
  };
  for (const side of ['Left', 'Right']) {
    const binding = createCanonicalBinding(THREE, {
      side,
      includeBootOutsoleRim: false,
      includeBevelWedges: false,
      includeBootDetails: false,
    });
    // The asset uses Monty's actual ankle-to-deck datum (-75 mm).
    const rest = localAnkle(side);
    frame.add(binding.root);
    bindings.set(side, { ...binding, rest });
  }
  function update(target, { visible = true } = {}) {
    if (disposed) return { active: false };
    const skin = rider.bodyMesh;
    if (!skins.has(skin)) skins.set(skin, stripPrimitiveBindings(skin));
    const oneFoot = target?.strappedSide === 'Left' && target?.freeSide === 'Right';
    for (const [side, binding] of bindings) {
      binding.root.visible = visible;
      const ankle = oneFoot && side === 'Right' ? binding.rest : localAnkle(side);
      ankle.decompose(binding.root.position, binding.root.quaternion, binding.root.scale);
      binding.root.updateMatrix();
    }
    return {
      active: oneFoot,
      bindingAsset: 'canonical-detailed-binding-v1',
      hiddenParts: [...skins.get(skin).hiddenParts],
      ...(oneFoot
        ? {
            strappedSide: 'Left',
            freeSide: 'Right',
            unusedBindingFrame: 'original-board-rest',
            bootFrame: 'solved-right-ankle',
          }
        : {}),
      positionMeasured: false,
    };
  }
  update();
  return {
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const state of skins.values()) state.restore();
      const geometries = new Set(),
        materials = new Set();
      for (const binding of bindings.values()) {
        binding.root.removeFromParent();
        binding.root.traverse((object) => {
          if (object.geometry) geometries.add(object.geometry);
          if (object.material) materials.add(object.material);
        });
        for (const material of [...binding.chassisMaterials, ...binding.discMaterials])
          materials.add(material);
        // Optional boot details were built by the asset but not attached.
        for (const object of [binding.soleRimMesh, binding.bevelWedges, binding.bootDetailsGroup])
          object.traverse((part) => {
            if (part.geometry) geometries.add(part.geometry);
            if (part.material) materials.add(part.material);
          });
      }
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      skins.clear();
    },
  };
}

// Copy the actual displayed rider's boot/binding geometry into its ankle frame.
// The replay's geometry, pose, materials, board and textures are never modified.
export function copyAnkleEquipment(skin, ankle, side) {
  skin.updateWorldMatrix(true, false);
  skin.skeleton.update();
  ankle.updateWorldMatrix(true, false);
  const inverse = ankle.matrixWorld.clone().invert();
  const group = new THREE.Group();
  group.name = `${side} shared Monty equipment`;
  const source = skin.geometry,
    point = new THREE.Vector3();
  skin.userData.parts.forEach((name, i) => {
    if (!name.startsWith(`${side} `) || !/boot|binding|ankle strap|toe strap/.test(name)) return;
    const part = skin.userData.partGeometry?.(i);
    const range = part?.range ?? source.groups[i],
      position = [],
      colors = [],
      uv = [];
    for (let k = range.start; k < range.start + range.count; k++) {
      const index = part?.index ? part.index[k] : source.index ? source.index.getX(k) : k;
      skin.getVertexPosition(index, point).applyMatrix4(skin.matrixWorld).applyMatrix4(inverse);
      position.push(...point.toArray());
      if (source.attributes.color)
        colors.push(
          source.attributes.color.getX(index),
          source.attributes.color.getY(index),
          source.attributes.color.getZ(index),
        );
      if (source.attributes.uv)
        uv.push(source.attributes.uv.getX(index), source.attributes.uv.getY(index));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    if (colors.length) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (uv.length) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const material = skin.material[range.materialIndex].clone();
    // Authored teaching equipment owns its presentation; replay evidence mode
    // may make the source wireframe. The lesson applies its own boot cutaway.
    material.wireframe = false;
    material.transparent = false;
    material.opacity = 1;
    material.depthWrite = true;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.userData.bootShell = /boot upper|boot tongue|lace dial/.test(name);
    group.add(mesh);
  });
  if (!group.children.length) throw new Error('Monty equipment is not ready');
  return group;
}

// Opt-in equipment for an owned teaching rider. Keep the empty rear binding
// at its original board transform while the real boot follows the solved leg.
// No shared skin, bind target, replay pose or material is changed.
export function createOneFootTeachingEquipment(rider, frame) {
  frame.updateWorldMatrix(true, true);
  const anchor = frame.matrixWorld.clone().invert().multiply(rider.bones.RightAnkle.matrixWorld);
  const states = new Map();
  let disposed = false;
  const rearBinding = (name) =>
    name.startsWith('Right ') && /binding|ankle strap|toe strap/.test(name);
  function stateFor(skin) {
    if (states.has(skin)) return states.get(skin);
    const original = skin.geometry,
      hiddenParts = skin.userData.parts.filter(rearBinding),
      indices = [],
      groups = [];
    // Part identity uses the immutable original ranges; opaque material
    // batching groups are deliberately not anatomical part indices.
    for (let materialIndex = 0; materialIndex < skin.material.length; materialIndex++) {
      const start = indices.length;
      skin.userData.parts.forEach((name, i) => {
        if (rearBinding(name)) return;
        const { range, index } = skin.userData.partGeometry(i);
        if (range.materialIndex !== materialIndex) return;
        for (let k = range.start; k < range.start + range.count; k++) indices.push(index[k]);
      });
      if (indices.length > start)
        groups.push({ start, count: indices.length - start, materialIndex });
    }
    const geometry = original.clone();
    geometry.setIndex(indices);
    geometry.clearGroups();
    for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex);
    const binding = copyAnkleEquipment(skin, rider.bones.RightAnkle, 'Right');
    for (const part of Array.from(binding.children))
      if (!rearBinding(part.name)) {
        binding.remove(part);
        part.geometry.dispose();
        part.material.dispose();
      }
    binding.name = 'Unused rear binding';
    anchor.decompose(binding.position, binding.quaternion, binding.scale);
    binding.updateMatrix();
    binding.visible = false;
    frame.add(binding);
    const state = { skin, original, geometry, binding, hiddenParts };
    states.set(skin, state);
    return state;
  }
  return {
    update(target) {
      const active = target?.strappedSide === 'Left' && target?.freeSide === 'Right';
      for (const state of states.values()) {
        state.skin.geometry = state.original;
        state.binding.visible = false;
      }
      if (!active) return { active: false, positionMeasured: false };
      const state = stateFor(rider.bodyMesh);
      state.skin.geometry = state.geometry;
      state.binding.visible = true;
      return {
        active: true,
        strappedSide: 'Left',
        freeSide: 'Right',
        hiddenParts: [...state.hiddenParts],
        unusedBindingFrame: 'original-board-rest',
        bootFrame: 'solved-right-ankle',
        positionMeasured: false,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const state of states.values()) {
        state.skin.geometry = state.original;
        state.geometry.dispose();
        state.binding.removeFromParent();
        state.binding.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
      }
      states.clear();
    },
  };
}

export function copyReplayBoard(source) {
  if (!source) throw new Error('Replay board is not ready');
  const board = source.clone(true);
  board.name = 'Shared replay snowboard';
  // Replay can hide this source while drawing its deformed counterpart.
  board.visible = true;
  board.traverse((object) => {
    if (!object.isMesh) return;
    // A lesson iframe has its own typed-array constructors. Rebuild the copied
    // buffers there: WebGL rejects foreign-frame arrays in instanceof checks.
    object.geometry = new THREE.BufferGeometryLoader().parse(
      new THREE.BufferGeometry().copy(object.geometry).toJSON(),
    );
    object.material = Array.isArray(object.material)
      ? object.material.map((m) => m.clone())
      : object.material.clone();
  });
  const wrapper = new THREE.Group();
  wrapper.add(board);
  wrapper.rotation.y = Math.PI / 2;
  return wrapper;
}

// All full-rider lessons reuse the loaded red Trackk GLB and its wordmark.
// There is no procedural substitute: a missing source is shown as unavailable.
export function sharedTrackkBoardSource(win = globalThis.window) {
  let current = win;
  for (let depth = 0; current && depth < 4; depth++) {
    const source = current.__boardObj?.();
    if (source) return source;
    if (current.parent === current) break;
    current = current.parent;
  }
  throw new Error('Load the Trackk replay snowboard before opening the lesson');
}
export function copyTrackkTeachingBoard(source = sharedTrackkBoardSource()) {
  const board = copyReplayBoard(source).children[0];
  board.removeFromParent();
  board.name = 'Red Trackk teaching snowboard';
  board.userData.teachingAsset = 'snowboard_trackk.glb';
  board.traverse((object) => {
    for (const material of Array.isArray(object.material)
      ? object.material
      : object.material
        ? [object.material]
        : []) {
      material.wireframe = false;
    }
  });
  board.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(board);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(0, bounds.max.y + 1, 0.275),
    new THREE.Vector3(0, -1, 0),
  );
  board.userData.teachingDeckY = ray.intersectObject(board, true)[0]?.point.y ?? bounds.max.y;
  board.userData.teachingHalfWidthM = (bounds.max.x - bounds.min.x) / 2;
  return board;
}
