import * as THREE from 'three';
import { UNIFIED_SNOW_TRACK_PALETTE, hexToRgb01 } from './unifiedSnowTrack.js';

export const POCKET_WIREFRAME_COLORS = Object.freeze({
  leftLimb: 0xf97316,
  rightLimb: 0x0ea5e9,
  axialBone: 0xfff0d2,
  hingeCyan: 0x46ffe1,
  patellaLime: 0x9bcc15,
  tieBarGold: 0xeab308,
  tieBarBacking: 0x1e293b,
});

const isFiniteVec3 = (v) =>
  v != null && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

const toVec3 = (T, v) => new T.Vector3(v.x, v.y ?? 0, v.z);

const projectSnowPoint = (T, pt, support, height) => {
  if (support && typeof support.point === 'function') {
    return support.point({ x: pt.x, y: height, z: pt.z });
  }
  return new T.Vector3(pt.x, height, pt.z);
};

const projectWorldToSnow = (T, worldPt, support, height) => {
  const v = toVec3(T, worldPt);
  if (support && typeof support.project === 'function') {
    return support.project(v, height);
  }
  return new T.Vector3(v.x, height, v.z);
};

const ensureBufferedAttrs = (T, geom, state, vertexCount, withColor = true) => {
  const needed = Math.max(vertexCount * 3, 18);
  let posBuf = state.posBuf;
  let colBuf = state.colBuf;
  let posAttr = geom.getAttribute('position');
  let colAttr = withColor ? geom.getAttribute('color') : null;
  if (!posBuf || posBuf.length < needed || !posAttr || (withColor && (!colBuf || !colAttr))) {
    const cap = Math.max(needed, 2048 * 3);
    posBuf = new Float32Array(cap);
    state.posBuf = posBuf;
    posAttr = new T.BufferAttribute(posBuf, 3);
    geom.setAttribute('position', posAttr);
    if (withColor) {
      colBuf = new Float32Array(cap);
      state.colBuf = colBuf;
      colAttr = new T.BufferAttribute(colBuf, 3);
      geom.setAttribute('color', colAttr);
    }
  }
  return { posBuf, colBuf, posAttr, colAttr };
};

/**
 * Attach a 17-bone anatomical wireframe/skeleton onto setupRider's live bone hierarchy
 * with Left (Signal Orange 0xf97316) / Right (Electric Blue 0x0ea5e9) limb parity matching
 * the biomech-lr carbon suit, Bone Ivory (0xfff0d2) axial spine/pelvis/clavicles/cranium,
 * Cyan (0x46ffe1) single-axis knee & ankle hinge tori, Lime (0x9bcc15) patella caps, and a
 * depth-only SkinnedMesh pre-pass so translucent X-Ray garments render without inner backface clutter.
 */
export function createPocketWireframeOverlay(riderRoot, bones = {}) {
  const root = new THREE.Group();
  root.name = 'PocketWireframeOverlay';
  if (riderRoot && typeof riderRoot.add === 'function') {
    riderRoot.add(root);
  }

  const axialMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.axialBone,
    roughness: 0.48,
    metalness: 0.1,
  });
  const leftLimbMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.leftLimb,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.28,
    roughness: 0.36,
    metalness: 0.16,
  });
  const leftOrbMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.leftLimb,
    emissive: 0x9a3412,
    emissiveIntensity: 0.36,
    roughness: 0.3,
    metalness: 0.2,
  });
  const rightLimbMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.rightLimb,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.28,
    roughness: 0.36,
    metalness: 0.16,
  });
  const rightOrbMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.rightLimb,
    emissive: 0x075985,
    emissiveIntensity: 0.26,
    roughness: 0.38,
    metalness: 0.16,
  });
  const rightRingMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.rightLimb,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.46,
    roughness: 0.26,
    metalness: 0.24,
  });
  const hingeMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.hingeCyan,
    emissive: 0x0d5c52,
    emissiveIntensity: 0.75,
    roughness: 0.28,
    metalness: 0.25,
  });
  const patellaMat = new THREE.MeshStandardMaterial({
    color: POCKET_WIREFRAME_COLORS.patellaLime,
    emissive: 0x365314,
    emissiveIntensity: 0.5,
    roughness: 0.35,
  });
  const depthPassMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    transparent: true,
  });

  const skeletonObjects = [];
  const attachedNodes = [];
  const disposables = [
    axialMat,
    leftLimbMat,
    leftOrbMat,
    rightLimbMat,
    rightOrbMat,
    rightRingMat,
    hingeMat,
    patellaMat,
    depthPassMat,
  ];

  const registerNode = (parent, node, meta) => {
    node.visible = false;
    node.userData = { ...node.userData, ...meta };
    parent.add(node);
    attachedNodes.push(node);
    skeletonObjects.push(node);
    return node;
  };

  const addSegmentBetween = (parentBoneName, childBoneName, radius, mat, sideTag, partName) => {
    const parent = bones[parentBoneName];
    const child = bones[childBoneName];
    if (!parent || !child) return null;
    const dir = child.position.clone();
    const len = dir.length();
    if (len < 1e-4) return null;
    const geo = new THREE.CylinderGeometry(radius * 0.88, radius, len, 14);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = partName || `Wire_${parentBoneName}_${childBoneName}`;
    mesh.position.copy(dir.clone().multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.renderOrder = 3;
    return registerNode(parent, mesh, { side: sideTag, part: 'segment', bone: parentBoneName });
  };

  const addJointOrb = (boneName, radius, mat, sideTag, addContrastRing = false) => {
    const bone = bones[boneName];
    if (!bone) return null;
    const geo = new THREE.SphereGeometry(radius, 16, 12);
    disposables.push(geo);
    const orb = new THREE.Mesh(geo, mat);
    orb.name = `WireOrb_${boneName}`;
    orb.renderOrder = 3;
    registerNode(bone, orb, { side: sideTag, part: 'joint-orb', bone: boneName });

    if (addContrastRing) {
      const ringGeo = new THREE.TorusGeometry(
        radius * 1.42,
        Math.max(0.0032, radius * 0.16),
        8,
        24,
      );
      disposables.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, rightRingMat);
      ring.name = `WireRing_${boneName}`;
      ring.rotation.set(Math.PI * 0.25, Math.PI * 0.25, 0);
      ring.renderOrder = 4;
      registerNode(bone, ring, { side: sideTag, part: 'joint-ring', bone: boneName });
    }
    return orb;
  };

  // Pelvis bridge & axial root
  addSegmentBetween('Hips', 'LeftHip', 0.022, axialMat, 'axial', 'Wire_PelvisLeft');
  addSegmentBetween('Hips', 'RightHip', 0.022, axialMat, 'axial', 'Wire_PelvisRight');
  addJointOrb('Hips', 0.032, axialMat, 'axial', false);

  // Bilateral Lower Limbs: Left = Signal Orange (0xf97316), Right = Electric Blue (0x0ea5e9)
  for (const side of ['Left', 'Right']) {
    const isLeft = side === 'Left';
    const sideTag = isLeft ? 'left' : 'right';
    const sign = isLeft ? 1 : -1;
    const segMat = isLeft ? leftLimbMat : rightLimbMat;
    const orbMat = isLeft ? leftOrbMat : rightOrbMat;

    addJointOrb(`${side}Hip`, 0.028, orbMat, sideTag, !isLeft);
    addSegmentBetween(`${side}Hip`, `${side}Knee`, 0.026, segMat, sideTag, `Wire_${side}Femur`);
    addJointOrb(`${side}Knee`, 0.03, orbMat, sideTag, !isLeft);

    const kneeBone = bones[`${side}Knee`];
    const ankleBone = bones[`${side}Ankle`];
    if (kneeBone && ankleBone) {
      const ankVec = ankleBone.position.clone();
      const ankLen = ankVec.length();
      if (ankLen >= 1e-4) {
        const downDir = ankVec.clone().normalize();
        const latVec = new THREE.Vector3(sign, 0, 0).addScaledVector(downDir, -downDir.x * sign);
        const latDir =
          latVec.lengthSq() > 1e-8 ? latVec.normalize() : new THREE.Vector3(sign, 0, 0);
        const postOffset = new THREE.Vector3(0, 0, -0.008);

        const addShankBone = (aPos, bPos, rTop, rBot, name) => {
          const span = bPos.clone().sub(aPos);
          const len = span.length();
          if (len < 1e-4) return;
          const geo = new THREE.CylinderGeometry(rTop, rBot, len, 12);
          disposables.push(geo);
          const mesh = new THREE.Mesh(geo, segMat);
          mesh.name = name;
          mesh.position.copy(aPos.clone().add(bPos).multiplyScalar(0.5));
          mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), span.normalize());
          mesh.renderOrder = 3;
          registerNode(kneeBone, mesh, { side: sideTag, part: 'shank', bone: `${side}Knee` });
        };

        // Medial Tibia (load-bearing shinbone) + lateral Fibula strut & malleoli
        const tibTop = downDir.clone().multiplyScalar(0.018).addScaledVector(latDir, -0.005);
        const tibBot = ankVec.clone().addScaledVector(latDir, -0.005);
        addShankBone(tibTop, tibBot, 0.0175, 0.0155, `Wire_${side}Tibia`);

        const fibHead = downDir
          .clone()
          .multiplyScalar(0.038)
          .addScaledVector(latDir, 0.02)
          .add(postOffset);
        const fibMall = ankVec
          .clone()
          .addScaledVector(latDir, 0.017)
          .add(new THREE.Vector3(0, 0.008, -0.006));
        addShankBone(fibHead, fibMall, 0.0085, 0.0075, `Wire_${side}Fibula`);

        for (const [mPos, mRad, mName] of [
          [fibHead, 0.012, `Wire_${side}FibulaHead`],
          [fibMall, 0.012, `Wire_${side}Malleolus`],
        ]) {
          const mGeo = new THREE.SphereGeometry(mRad, 10, 8);
          disposables.push(mGeo);
          const mOrb = new THREE.Mesh(mGeo, segMat);
          mOrb.name = mName;
          mOrb.position.copy(mPos);
          mOrb.renderOrder = 3;
          registerNode(kneeBone, mOrb, { side: sideTag, part: 'malleolus', bone: `${side}Knee` });
        }

        // Cyan single-axis knee hinge torus aligned to upper x lower
        const upper = kneeBone.position.clone();
        const lower = ankleBone.position.clone();
        const bindHinge = upper.clone().cross(lower);
        if (bindHinge.lengthSq() > 1e-8) {
          bindHinge.normalize();
        } else {
          bindHinge.set(1, 0, 0);
        }

        const kneeTorusGeo = new THREE.TorusGeometry(0.052, 0.0045, 10, 32);
        disposables.push(kneeTorusGeo);
        const kneeHingeRing = new THREE.Mesh(kneeTorusGeo, hingeMat);
        kneeHingeRing.name = `Wire_${side}KneeHinge`;
        kneeHingeRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bindHinge);
        kneeHingeRing.renderOrder = 4;
        registerNode(kneeBone, kneeHingeRing, {
          side: 'hinge',
          limbSide: sideTag,
          part: 'knee-hinge',
          bone: `${side}Knee`,
        });

        // Lime anterior patella cap
        const patGeo = new THREE.SphereGeometry(0.018, 12, 10);
        disposables.push(patGeo);
        const patella = new THREE.Mesh(patGeo, patellaMat);
        patella.name = `Wire_${side}Patella`;
        patella.position.set(0, 0.005, 0.044);
        patella.scale.set(1.1, 0.9, 0.55);
        patella.renderOrder = 4;
        registerNode(kneeBone, patella, {
          side: 'patella',
          limbSide: sideTag,
          part: 'patella',
          bone: `${side}Knee`,
        });
      }
    }

    addJointOrb(`${side}Ankle`, 0.022, orbMat, sideTag, !isLeft);

    // Cyan single-axis ankle hinge torus aligned to mediolateral ankle flexion axis
    if (ankleBone) {
      const ankleTorusGeo = new THREE.TorusGeometry(0.036, 0.0038, 10, 28);
      disposables.push(ankleTorusGeo);
      const ankleHingeRing = new THREE.Mesh(ankleTorusGeo, hingeMat);
      ankleHingeRing.name = `Wire_${side}AnkleHinge`;
      ankleHingeRing.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(1, 0, 0),
      );
      ankleHingeRing.renderOrder = 4;
      registerNode(ankleBone, ankleHingeRing, {
        side: 'hinge',
        limbSide: sideTag,
        part: 'ankle-hinge',
        bone: `${side}Ankle`,
      });
    }
  }

  // Axial Spine, Chest, Neck, Cranium (Bone Ivory 0xfff0d2)
  addSegmentBetween('Hips', 'Spine', 0.024, axialMat, 'axial', 'Wire_LumbarSpine');
  addSegmentBetween('Spine', 'Chest', 0.026, axialMat, 'axial', 'Wire_ThoracicSpine');
  addSegmentBetween('Chest', 'Neck', 0.024, axialMat, 'axial', 'Wire_CervicalSpine');
  addSegmentBetween('Neck', 'Head', 0.018, axialMat, 'axial', 'Wire_HeadStalk');
  addJointOrb('Chest', 0.034, axialMat, 'axial', false);
  addJointOrb('Neck', 0.022, axialMat, 'axial', false);

  if (bones.Head) {
    const craniumGeo = new THREE.SphereGeometry(0.068, 18, 14);
    disposables.push(craniumGeo);
    const cranium = new THREE.Mesh(craniumGeo, axialMat);
    cranium.name = 'Wire_Cranium';
    cranium.position.set(0, 0.105, -0.01);
    cranium.scale.set(0.92, 1.08, 1.0);
    cranium.renderOrder = 3;
    registerNode(bones.Head, cranium, { side: 'axial', part: 'cranium', bone: 'Head' });
  }

  // Thoracic V-struts, sternum bar, suprasternal Manubrium orb & S-curved bilateral Clavicles
  addSegmentBetween('Chest', 'LeftShoulder', 0.0135, axialMat, 'axial', 'Wire_ThoracicStrutLeft');
  addSegmentBetween('Chest', 'RightShoulder', 0.0135, axialMat, 'axial', 'Wire_ThoracicStrutRight');

  let clavicleCount = 0;
  const chestBone = bones.Chest;
  const neckBone = bones.Neck;
  if (chestBone && neckBone) {
    const manubriumPos = new THREE.Vector3(0, neckBone.position.y * 0.84, 0.022);
    const manubriumGeo = new THREE.SphereGeometry(0.022, 16, 12);
    disposables.push(manubriumGeo);
    const manubriumOrb = new THREE.Mesh(manubriumGeo, axialMat);
    manubriumOrb.name = 'Wire_ManubriumOrb';
    manubriumOrb.position.copy(manubriumPos);
    manubriumOrb.renderOrder = 3;
    registerNode(chestBone, manubriumOrb, { side: 'axial', part: 'manubrium', bone: 'Chest' });

    const addChestLink = (aPos, bPos, r, name) => {
      const dir = bPos.clone().sub(aPos);
      const len = dir.length();
      if (len < 1e-4) return;
      const geo = new THREE.CylinderGeometry(r * 0.9, r, len, 12);
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, axialMat);
      mesh.name = name;
      mesh.position.copy(aPos.clone().add(bPos).multiplyScalar(0.5));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.renderOrder = 3;
      registerNode(chestBone, mesh, { side: 'axial', part: 'sternum', bone: 'Chest' });
    };

    addChestLink(new THREE.Vector3(0, 0.025, 0.026), manubriumPos, 0.015, 'Wire_SternumBar');
    addChestLink(manubriumPos, neckBone.position.clone(), 0.015, 'Wire_CervicalBaseLink');

    for (const side of ['Left', 'Right']) {
      const shBone = bones[`${side}Shoulder`];
      if (!shBone) continue;
      const shPos = shBone.position;
      const sign = Math.sign(shPos.x) || (side === 'Left' ? 1 : -1);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.014, manubriumPos.y, manubriumPos.z),
        new THREE.Vector3(
          shPos.x * 0.38,
          THREE.MathUtils.lerp(manubriumPos.y, shPos.y, 0.25),
          manubriumPos.z + 0.012,
        ),
        new THREE.Vector3(
          shPos.x * 0.74,
          THREE.MathUtils.lerp(manubriumPos.y, shPos.y, 0.68),
          shPos.z + 0.005,
        ),
        shPos.clone(),
      ]);
      const clavGeo = new THREE.TubeGeometry(curve, 20, 0.0165, 12, false);
      disposables.push(clavGeo);
      const clavMesh = new THREE.Mesh(clavGeo, axialMat);
      clavMesh.name = `Wire_${side}Clavicle`;
      clavMesh.renderOrder = 3;
      registerNode(chestBone, clavMesh, { side: 'axial', part: 'clavicle', bone: 'Chest' });
      clavicleCount++;
    }
  }

  // Bilateral Upper Limbs: Left = Signal Orange (0xf97316), Right = Electric Blue (0x0ea5e9)
  for (const side of ['Left', 'Right']) {
    const isLeft = side === 'Left';
    const sideTag = isLeft ? 'left' : 'right';
    const segMat = isLeft ? leftLimbMat : rightLimbMat;
    const orbMat = isLeft ? leftOrbMat : rightOrbMat;

    addJointOrb(`${side}Shoulder`, 0.026, orbMat, sideTag, !isLeft);
    addSegmentBetween(
      `${side}Shoulder`,
      `${side}Elbow`,
      0.019,
      segMat,
      sideTag,
      `Wire_${side}Humerus`,
    );
    addJointOrb(`${side}Elbow`, 0.022, orbMat, sideTag, !isLeft);
    addSegmentBetween(
      `${side}Elbow`,
      `${side}Wrist`,
      0.016,
      segMat,
      sideTag,
      `Wire_${side}Forearm`,
    );
    addJointOrb(`${side}Wrist`, 0.018, orbMat, sideTag, !isLeft);
  }

  // Depth-only SkinnedMesh pre-pass for crisp translucent X-Ray garments without inner backface mess
  let depthPassMesh = null;
  let currentMode = 'solid';
  let disposed = false;

  const ensureDepthPass = (garments) => {
    const mesh = garments?.mesh;
    if (!mesh || !mesh.geometry) return null;
    if (depthPassMesh && depthPassMesh.geometry === mesh.geometry) return depthPassMesh;
    if (depthPassMesh) {
      depthPassMesh.removeFromParent();
      depthPassMesh = null;
    }
    if (mesh.isSkinnedMesh && mesh.skeleton) {
      depthPassMesh = new THREE.SkinnedMesh(mesh.geometry, depthPassMat);
      depthPassMesh.skeleton = mesh.skeleton;
      if (mesh.bindMatrix) depthPassMesh.bindMatrix.copy(mesh.bindMatrix);
      if (mesh.bindMatrixInverse) depthPassMesh.bindMatrixInverse.copy(mesh.bindMatrixInverse);
    } else {
      depthPassMesh = new THREE.Mesh(mesh.geometry, depthPassMat);
    }
    depthPassMesh.name = 'PocketWireframeDepthPass';
    depthPassMesh.frustumCulled = false;
    depthPassMesh.castShadow = false;
    depthPassMesh.renderOrder = 1;
    depthPassMesh.visible = false;
    mesh.renderOrder = 2;
    if (riderRoot && typeof riderRoot.add === 'function') {
      riderRoot.add(depthPassMesh);
    }
    return depthPassMesh;
  };

  function setMode(mode, garments, kit = null) {
    if (disposed) return;
    const normalized = mode === 'xray' || mode === 'wireframe' ? mode : 'solid';
    currentMode = normalized;
    const dp = ensureDepthPass(garments);
    const materials = Array.isArray(garments?.materials) ? garments.materials : [];

    if (normalized === 'solid') {
      if (garments?.mesh) garments.mesh.visible = true;
      if (dp) dp.visible = false;
      for (const m of materials) {
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        m.needsUpdate = true;
      }
      for (const obj of skeletonObjects) obj.visible = false;
      kit?.setEvidenceOpacity?.(1, true);
      return;
    }

    if (normalized === 'xray') {
      if (garments?.mesh) garments.mesh.visible = true;
      if (dp) dp.visible = true;
      for (const m of materials) {
        const isBootOrBinding = /boot|sole|binding|strap|ratchet/i.test(m.name || '');
        m.transparent = true;
        m.opacity = isBootOrBinding ? 0.68 : 0.24;
        m.depthWrite = false;
        m.needsUpdate = true;
      }
      for (const obj of skeletonObjects) obj.visible = true;
      kit?.setEvidenceOpacity?.(0.68, false);
      return;
    }

    // 'wireframe' — pure 17-bone Signal Orange/Electric Blue/Ivory wireframe matching biomech-lr suit
    if (garments?.mesh) garments.mesh.visible = false;
    if (dp) dp.visible = false;
    for (const obj of skeletonObjects) obj.visible = true;
    kit?.setEvidenceOpacity?.(0.88, false);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (depthPassMesh) {
      depthPassMesh.removeFromParent();
      depthPassMesh = null;
    }
    for (const node of attachedNodes) node.removeFromParent();
    attachedNodes.length = 0;
    skeletonObjects.length = 0;
    root.removeFromParent();
    for (const d of disposables) d.dispose();
    disposables.length = 0;
  }

  return {
    root,
    clavicleCount,
    setMode,
    dispose,
    get mode() {
      return currentMode;
    },
    get depthPassMesh() {
      return depthPassMesh;
    },
    get attachedNodes() {
      return attachedNodes;
    },
  };
}

/**
 * Squiggles V3 3D Snow Track Decorations:
 * 1. Translucent feathered Ghost Banana crescent skid wash (sin(pi * u)^1.35 taper,
 *    separate Cyan heelside vs Orange toeside vertex colors, 0 triangles when cutWeight >= 0.95).
 * 2. Snow-projected solid circular disc + subtle ring at each local |boardRollDeg| >= 10 deg
 *    turn peak (zero degree text per Squiggles V3 ABSTAIN rule).
 * 3. Ground-projected horizontal snow plumb tie-bar + end ticks connecting Monty's CoM snow
 *    projection to the active board edge contact point.
 */
export function createSquigglesSnowDecorations(threeLib, scene) {
  const T = threeLib || THREE;
  const root = new T.Group();
  root.name = 'SquigglesV3SnowDecorations';
  if (scene && typeof scene.add === 'function') {
    scene.add(root);
  }

  // 1. Ghost Banana layered crescent skid wash (main wash + feathered outer spray)
  const bananaGroup = new T.Group();
  bananaGroup.name = 'SquigglesGhostBananas';
  root.add(bananaGroup);

  const mainBananaGeo = new T.BufferGeometry();
  const mainBananaMat = new T.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.28,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const mainBananaMesh = new T.Mesh(mainBananaGeo, mainBananaMat);
  mainBananaMesh.name = 'SquigglesGhostBananaMain';
  mainBananaMesh.frustumCulled = false;
  mainBananaMesh.renderOrder = 1;
  bananaGroup.add(mainBananaMesh);

  const featherBananaGeo = new T.BufferGeometry();
  const featherBananaMat = new T.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.14,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const featherBananaMesh = new T.Mesh(featherBananaGeo, featherBananaMat);
  featherBananaMesh.name = 'SquigglesGhostBananaFeather';
  featherBananaMesh.frustumCulled = false;
  featherBananaMesh.renderOrder = 1;
  bananaGroup.add(featherBananaMesh);

  const mainBananaState = {};
  const featherBananaState = {};

  // 2. Max-edge Apex Dots (pooled discs + white contrast collar + subtle outer ring, zero text)
  const apexGroup = new T.Group();
  apexGroup.name = 'SquigglesApexDots';
  root.add(apexGroup);

  const apexDiscGeo = new T.CircleGeometry(0.085, 24);
  apexDiscGeo.rotateX(-Math.PI / 2);
  const apexCollarGeo = new T.RingGeometry(0.085, 0.106, 28);
  apexCollarGeo.rotateX(-Math.PI / 2);
  const apexRingGeo = new T.RingGeometry(0.106, 0.138, 28);
  apexRingGeo.rotateX(-Math.PI / 2);

  const heelDiscMat = new T.MeshBasicMaterial({
    color: UNIFIED_SNOW_TRACK_PALETTE.daylight.heelLightHex,
    transparent: true,
    opacity: 1,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const heelRingMat = new T.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.82,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const toeDiscMat = new T.MeshBasicMaterial({
    color: UNIFIED_SNOW_TRACK_PALETTE.daylight.toeLightHex,
    transparent: true,
    opacity: 1,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const toeRingMat = new T.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.82,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const apexCollarMat = new T.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });

  const apexPool = [];
  const acquireApexMarker = (index) => {
    if (apexPool[index]) return apexPool[index];
    const holder = new T.Group();
    holder.name = `SquigglesApexDot_${index}`;
    const disc = new T.Mesh(apexDiscGeo, heelDiscMat);
    disc.renderOrder = 4;
    const collar = new T.Mesh(apexCollarGeo, apexCollarMat);
    collar.renderOrder = 4;
    const ring = new T.Mesh(apexRingGeo, heelRingMat);
    ring.renderOrder = 4;
    holder.add(disc, collar, ring);
    apexGroup.add(holder);
    const entry = { holder, disc, ring };
    apexPool[index] = entry;
    return entry;
  };

  // 3. CoM Snow Plumb Tie-Bar (ground-projected bar + end ticks + CoM snow reticle)
  const tieBarGroup = new T.Group();
  tieBarGroup.name = 'SquigglesPlumbTieBar';
  tieBarGroup.visible = false;
  root.add(tieBarGroup);

  const TIE_BAR_VERTS = 18; // 3 quads (main bar + 2 end ticks) x 6 verts
  const tieBackingGeo = new T.BufferGeometry();
  const tieBackingPos = new Float32Array(TIE_BAR_VERTS * 3);
  const tieBackingAttr = new T.BufferAttribute(tieBackingPos, 3);
  tieBackingGeo.setAttribute('position', tieBackingAttr);
  tieBackingGeo.setDrawRange(0, 0);
  const tieBackingMat = new T.MeshBasicMaterial({
    color: POCKET_WIREFRAME_COLORS.tieBarBacking,
    transparent: true,
    opacity: 0.72,
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const tieBackingMesh = new T.Mesh(tieBackingGeo, tieBackingMat);
  tieBackingMesh.name = 'SquigglesPlumbTieBarBacking';
  tieBackingMesh.frustumCulled = false;
  tieBackingMesh.renderOrder = 6;
  tieBarGroup.add(tieBackingMesh);

  const tieBarGeo = new T.BufferGeometry();
  const tieBarPos = new Float32Array(TIE_BAR_VERTS * 3);
  const tieBarAttr = new T.BufferAttribute(tieBarPos, 3);
  tieBarGeo.setAttribute('position', tieBarAttr);
  tieBarGeo.setDrawRange(0, 0);
  const tieBarMat = new T.MeshBasicMaterial({
    color: POCKET_WIREFRAME_COLORS.tieBarGold,
    transparent: true,
    opacity: 1,
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const tieBarMesh = new T.Mesh(tieBarGeo, tieBarMat);
  tieBarMesh.name = 'SquigglesPlumbTieBarFill';
  tieBarMesh.frustumCulled = false;
  tieBarMesh.renderOrder = 7;
  tieBarGroup.add(tieBarMesh);

  const comFootRingGeo = new T.RingGeometry(0.032, 0.048, 22);
  comFootRingGeo.rotateX(-Math.PI / 2);
  const comFootRingMesh = new T.Mesh(comFootRingGeo, tieBarMat);
  comFootRingMesh.name = 'SquigglesPlumbComReticle';
  comFootRingMesh.renderOrder = 7;
  tieBarGroup.add(comFootRingMesh);

  const heelInnerRgb = hexToRgb01(UNIFIED_SNOW_TRACK_PALETTE.daylight.heelLightHex);
  const heelOuterRgb = hexToRgb01(0x5ce1e6);
  const heelMistRgb = hexToRgb01(0xbfe8fb);
  const toeInnerRgb = hexToRgb01(UNIFIED_SNOW_TRACK_PALETTE.daylight.toeLightHex);
  const toeOuterRgb = hexToRgb01(0xff8a4c);
  const toeMistRgb = hexToRgb01(0xfed7aa);

  let disposed = false;
  let lastBananaTris = 0;
  let lastApexPeaks = [];
  let lastTieOffsetM = 0;
  let lastTieVisible = false;

  const rowEdgePolarity = (row, deadbandDeg = 1.5) => {
    if (!row || row.airborne) return 0;
    if (Number.isFinite(row.boardRollDeg) && Math.abs(row.boardRollDeg) < deadbandDeg) {
      return 0;
    }
    const edge = row.activeEdge ?? row._trackMeta?.activeEdge;
    if (edge === 'heel') return -1;
    if (edge === 'toe') return 1;
    if (Number.isFinite(row.boardRollDeg)) {
      return row.boardRollDeg < 0 ? -1 : 1;
    }
    return 0;
  };

  function collectTurnRuns(samples, deadbandDeg = 1.5) {
    const runs = [];
    let current = null;
    for (let i = 0; i < samples.length; i++) {
      const row = samples[i];
      const side = rowEdgePolarity(row, deadbandDeg);
      const validPos =
        row?.centre && Number.isFinite(row.centre.x) && Number.isFinite(row.centre.z);
      if (side === 0 || !validPos) {
        if (current) {
          runs.push(current);
          current = null;
        }
        continue;
      }
      if (!current || current.side !== side) {
        if (current) runs.push(current);
        current = { side, start: i, end: i };
      } else {
        current.end = i;
      }
    }
    if (current) runs.push(current);
    return runs;
  }

  function writeQuad(posBuf, colBuf, vStart, a, b, c, d, ca, cb, cc, cd) {
    const pts = [a, b, c, b, d, c];
    const cols = [ca, cb, cc, cb, cd, cc];
    for (let k = 0; k < 6; k++) {
      const o = (vStart + k) * 3;
      posBuf[o] = pts[k].x;
      posBuf[o + 1] = pts[k].y;
      posBuf[o + 2] = pts[k].z;
      if (colBuf) {
        colBuf[o] = cols[k][0];
        colBuf[o + 1] = cols[k][1];
        colBuf[o + 2] = cols[k][2];
      }
    }
    return vStart + 6;
  }

  function updateGhostBananas(samples = [], support = null, cutWeight = 0) {
    if (disposed) return { triangles: 0, mainTriangles: 0, featherTriangles: 0 };
    const effectiveCut = Number.isFinite(cutWeight) ? Math.max(0, Math.min(1, cutWeight)) : 0;
    const skidScale = Math.max(0, 1 - effectiveCut);

    if (
      effectiveCut >= 0.95 ||
      skidScale <= 0.05 ||
      !Array.isArray(samples) ||
      samples.length < 3
    ) {
      mainBananaGeo.setDrawRange(0, 0);
      featherBananaGeo.setDrawRange(0, 0);
      bananaGroup.visible = false;
      lastBananaTris = 0;
      return { triangles: 0, mainTriangles: 0, featherTriangles: 0 };
    }

    const runs = collectTurnRuns(samples, 1.5);
    const qualifying = [];
    let totalSegments = 0;

    for (const run of runs) {
      const count = run.end - run.start + 1;
      if (count < 3) continue;
      let peakRoll = 0;
      for (let i = run.start; i <= run.end; i++) {
        const r = Math.abs(samples[i].boardRollDeg ?? 0);
        if (r > peakRoll) peakRoll = r;
      }
      if (peakRoll < 4) continue;
      qualifying.push({ ...run, count, peakRoll });
      totalSegments += count - 1;
    }

    if (totalSegments === 0) {
      mainBananaGeo.setDrawRange(0, 0);
      featherBananaGeo.setDrawRange(0, 0);
      bananaGroup.visible = false;
      lastBananaTris = 0;
      return { triangles: 0, mainTriangles: 0, featherTriangles: 0 };
    }

    const maxVerts = totalSegments * 6;
    const mainAttrs = ensureBufferedAttrs(T, mainBananaGeo, mainBananaState, maxVerts, true);
    const featherAttrs = ensureBufferedAttrs(
      T,
      featherBananaGeo,
      featherBananaState,
      maxVerts,
      true,
    );

    let mainV = 0;
    let featherV = 0;

    for (const run of qualifying) {
      const { start, end, side, count, peakRoll } = run;

      // Turn-level snow-space signed curvature: s = -sign(sum(v_i x v_{i+1}))
      let sumCross = 0;
      for (let i = start + 1; i < end; i++) {
        const p0 = samples[i - 1].centre;
        const p1 = samples[i].centre;
        const p2 = samples[i + 1].centre;
        const dx0 = p1.x - p0.x;
        const dz0 = p1.z - p0.z;
        const dx1 = p2.x - p1.x;
        const dz1 = p2.z - p1.z;
        sumCross += dx0 * dz1 - dz0 * dx1;
      }
      const outSign = Math.abs(sumCross) > 1e-6 ? -Math.sign(sumCross) : side;
      const wMax = 0.52 * Math.max(0.55, Math.min(1.15, peakRoll / 25)) * skidScale;

      const isHeel = side < 0;
      const cInner = isHeel ? heelInnerRgb : toeInnerRgb;
      const cMid = isHeel ? heelOuterRgb : toeOuterRgb;
      const cOuter = isHeel ? heelMistRgb : toeMistRgb;

      let prevAnchorMain = null;
      let prevMidMain = null;
      let prevMidFeather = null;
      let prevOuterFeather = null;

      for (let k = 0; k < count; k++) {
        const idx = start + k;
        const row = samples[idx];
        const prevRow = samples[Math.max(start, idx - 1)];
        const nextRow = samples[Math.min(end, idx + 1)];

        const tx = nextRow.centre.x - prevRow.centre.x;
        const tz = nextRow.centre.z - prevRow.centre.z;
        const tLen = Math.hypot(tx, tz);
        const ux = tLen > 1e-6 ? tx / tLen : 0;
        const uz = tLen > 1e-6 ? tz / tLen : 1;

        // Outward normal on snow plane
        const nx = outSign * -uz;
        const nz = outSign * ux;

        // Pin inner edge on the outside edge of the track footprint
        let ax = row.centre.x;
        let az = row.centre.z;
        if (row.left && row.right && Number.isFinite(row.left.x) && Number.isFinite(row.right.x)) {
          const dLeft = (row.left.x - row.centre.x) * nx + (row.left.z - row.centre.z) * nz;
          const dRight = (row.right.x - row.centre.x) * nx + (row.right.z - row.centre.z) * nz;
          if (dLeft >= dRight && dLeft > 0) {
            ax = row.left.x;
            az = row.left.z;
          } else if (dRight > dLeft && dRight > 0) {
            ax = row.right.x;
            az = row.right.z;
          }
        }

        // Clean 0-width pinch at edge-change inflections (u = 0, u = 1)
        const u = k / (count - 1);
        const taper = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 1.35);
        const w = wMax * taper;

        const wMain = w * 0.7;
        const wFeatherStart = w * 0.62;
        const wFeatherEnd = w;

        const anchorMain = projectSnowPoint(T, { x: ax, z: az }, support, 0.0046);
        const midMain = projectSnowPoint(
          T,
          { x: ax + nx * wMain, z: az + nz * wMain },
          support,
          0.0046,
        );
        const midFeather = projectSnowPoint(
          T,
          { x: ax + nx * wFeatherStart, z: az + nz * wFeatherStart },
          support,
          0.004,
        );
        const outerFeather = projectSnowPoint(
          T,
          { x: ax + nx * wFeatherEnd, z: az + nz * wFeatherEnd },
          support,
          0.004,
        );

        if (prevAnchorMain) {
          mainV = writeQuad(
            mainAttrs.posBuf,
            mainAttrs.colBuf,
            mainV,
            prevAnchorMain,
            prevMidMain,
            anchorMain,
            midMain,
            cInner,
            cMid,
            cInner,
            cMid,
          );
          featherV = writeQuad(
            featherAttrs.posBuf,
            featherAttrs.colBuf,
            featherV,
            prevMidFeather,
            prevOuterFeather,
            midFeather,
            outerFeather,
            cMid,
            cOuter,
            cMid,
            cOuter,
          );
        }

        prevAnchorMain = anchorMain;
        prevMidMain = midMain;
        prevMidFeather = midFeather;
        prevOuterFeather = outerFeather;
      }
    }

    mainAttrs.posAttr.needsUpdate = true;
    mainAttrs.colAttr.needsUpdate = true;
    mainBananaGeo.setDrawRange(0, mainV);

    featherAttrs.posAttr.needsUpdate = true;
    featherAttrs.colAttr.needsUpdate = true;
    featherBananaGeo.setDrawRange(0, featherV);

    const mainTriangles = mainV / 3;
    const featherTriangles = featherV / 3;
    lastBananaTris = mainTriangles + featherTriangles;
    bananaGroup.visible = lastBananaTris > 0;
    return { triangles: lastBananaTris, mainTriangles, featherTriangles };
  }

  function updateApexDots(samples = [], support = null) {
    if (disposed) return [];
    const peaks = [];
    if (Array.isArray(samples) && samples.length >= 3) {
      const runs = collectTurnRuns(samples, 2.0);
      const minApexDeg = 10;
      const minProminenceDeg = 1.5;

      for (const run of runs) {
        const { start, end, side } = run;
        if (end - start < 2) continue;

        let maxAbs = -1;
        let maxFirst = start;
        let maxLast = start;
        for (let i = start; i <= end; i++) {
          const v = Math.abs(samples[i].boardRollDeg ?? 0);
          if (v > maxAbs + 1e-6) {
            maxAbs = v;
            maxFirst = i;
            maxLast = i;
          } else if (Math.abs(v - maxAbs) <= 1e-6) {
            maxLast = i;
          }
        }
        if (maxAbs < minApexDeg) continue;

        const peakIdx = Math.round((maxFirst + maxLast) / 2);
        if (peakIdx <= start || peakIdx >= end) continue;

        let leftMin = maxAbs;
        for (let i = start; i <= peakIdx; i++) {
          const v = Math.abs(samples[i].boardRollDeg ?? 0);
          if (v < leftMin) leftMin = v;
        }
        let rightMin = maxAbs;
        for (let i = peakIdx; i <= end; i++) {
          const v = Math.abs(samples[i].boardRollDeg ?? 0);
          if (v < rightMin) rightMin = v;
        }

        if (maxAbs - leftMin < minProminenceDeg || maxAbs - rightMin < minProminenceDeg) {
          continue;
        }

        const peakRow = samples[peakIdx];
        if (
          !peakRow?.centre ||
          !Number.isFinite(peakRow.centre.x) ||
          !Number.isFinite(peakRow.centre.z)
        ) {
          continue;
        }

        const worldPt = projectSnowPoint(T, peakRow.centre, support, 0.015);
        if (!isFiniteVec3(worldPt)) continue;

        peaks.push({
          index: peakIdx,
          edge: side < 0 ? 'heel' : 'toe',
          boardRollDeg: peakRow.boardRollDeg,
          position: worldPt,
        });
      }
    }

    const slopeRot = support?.rotation;
    for (let i = 0; i < peaks.length; i++) {
      const peak = peaks[i];
      const entry = acquireApexMarker(i);
      const isHeel = peak.edge === 'heel';
      entry.disc.material = isHeel ? heelDiscMat : toeDiscMat;
      entry.ring.material = isHeel ? heelRingMat : toeRingMat;
      entry.holder.position.copy(peak.position);
      if (slopeRot) {
        entry.holder.quaternion.copy(slopeRot);
      } else {
        entry.holder.quaternion.identity();
      }
      entry.holder.visible = true;
    }
    for (let i = peaks.length; i < apexPool.length; i++) {
      apexPool[i].holder.visible = false;
    }

    lastApexPeaks = peaks;
    return peaks;
  }

  function writeTieBarRibbon(buf, pA, pB, dir, perp, barHalfW, tickHalfLen, tickHalfThick) {
    const a0 = pA.clone().addScaledVector(perp, -barHalfW);
    const a1 = pA.clone().addScaledVector(perp, barHalfW);
    const b0 = pB.clone().addScaledVector(perp, -barHalfW);
    const b1 = pB.clone().addScaledVector(perp, barHalfW);
    let v = writeQuad(buf, null, 0, a0, a1, b0, b1);

    for (const endPt of [pA, pB]) {
      const t0 = endPt
        .clone()
        .addScaledVector(dir, -tickHalfThick)
        .addScaledVector(perp, -tickHalfLen);
      const t1 = endPt
        .clone()
        .addScaledVector(dir, -tickHalfThick)
        .addScaledVector(perp, tickHalfLen);
      const t2 = endPt
        .clone()
        .addScaledVector(dir, tickHalfThick)
        .addScaledVector(perp, -tickHalfLen);
      const t3 = endPt
        .clone()
        .addScaledVector(dir, tickHalfThick)
        .addScaledVector(perp, tickHalfLen);
      v = writeQuad(buf, null, v, t0, t1, t2, t3);
    }
    return v;
  }

  function updatePlumbTieBar(comWorld, comSnowProj, contactWorld, support = null, visible = true) {
    if (disposed) return { visible: false, offsetM: 0 };

    const comAnchor = isFiniteVec3(comSnowProj) ? comSnowProj : comWorld;
    if (visible === false || !isFiniteVec3(comAnchor) || !isFiniteVec3(contactWorld)) {
      tieBarGroup.visible = false;
      tieBarGeo.setDrawRange(0, 0);
      tieBackingGeo.setDrawRange(0, 0);
      lastTieVisible = false;
      lastTieOffsetM = 0;
      return { visible: false, offsetM: 0 };
    }

    const pA = projectWorldToSnow(T, comAnchor, support, 0.0165);
    const pB = projectWorldToSnow(T, contactWorld, support, 0.0165);
    const pABack = projectWorldToSnow(T, comAnchor, support, 0.0148);
    const pBBack = projectWorldToSnow(T, contactWorld, support, 0.0148);

    if (!isFiniteVec3(pA) || !isFiniteVec3(pB)) {
      tieBarGroup.visible = false;
      lastTieVisible = false;
      lastTieOffsetM = 0;
      return { visible: false, offsetM: 0 };
    }

    const delta = pB.clone().sub(pA);
    const offsetM = delta.length();

    comFootRingMesh.position.copy(pA);
    if (support?.rotation) {
      comFootRingMesh.quaternion.copy(support.rotation);
    } else {
      comFootRingMesh.quaternion.identity();
    }

    if (offsetM < 1e-4) {
      tieBarGeo.setDrawRange(0, 0);
      tieBackingGeo.setDrawRange(0, 0);
      tieBarGroup.visible = true;
      lastTieVisible = true;
      lastTieOffsetM = 0;
      return { visible: true, offsetM: 0 };
    }

    const dir = delta.clone().divideScalar(offsetM);
    const snowNormal = support?.normal
      ? toVec3(T, support.normal).normalize()
      : new T.Vector3(0, 1, 0);
    const perp = snowNormal.clone().cross(dir);
    if (perp.lengthSq() < 1e-8) {
      perp.set(0, 0, 1);
    } else {
      perp.normalize();
    }

    const fillVerts = writeTieBarRibbon(tieBarPos, pA, pB, dir, perp, 0.0085, 0.065, 0.0065);
    const backVerts = writeTieBarRibbon(
      tieBackingPos,
      pABack,
      pBBack,
      dir,
      perp,
      0.0135,
      0.072,
      0.0105,
    );

    tieBarAttr.needsUpdate = true;
    tieBackingAttr.needsUpdate = true;
    tieBarGeo.setDrawRange(0, fillVerts);
    tieBackingGeo.setDrawRange(0, backVerts);

    tieBarGroup.visible = true;
    lastTieVisible = true;
    lastTieOffsetM = offsetM;
    return { visible: true, offsetM };
  }

  function setVisible(visible) {
    if (disposed) return;
    root.visible = Boolean(visible);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    mainBananaGeo.dispose();
    mainBananaMat.dispose();
    featherBananaGeo.dispose();
    featherBananaMat.dispose();
    apexDiscGeo.dispose();
    apexCollarGeo.dispose();
    apexRingGeo.dispose();
    heelDiscMat.dispose();
    heelRingMat.dispose();
    toeDiscMat.dispose();
    toeRingMat.dispose();
    apexCollarMat.dispose();
    tieBarGeo.dispose();
    tieBarMat.dispose();
    tieBackingGeo.dispose();
    tieBackingMat.dispose();
    comFootRingGeo.dispose();
    apexPool.length = 0;
    lastApexPeaks = [];
    lastBananaTris = 0;
    lastTieVisible = false;
    lastTieOffsetM = 0;
  }

  return {
    root,
    bananaGroup,
    apexGroup,
    tieBarGroup,
    updateGhostBananas,
    updateApexDots,
    updatePlumbTieBar,
    setVisible,
    dispose,
    getStats() {
      return {
        visible: root.visible,
        ghostBananaTriangles: lastBananaTris,
        apexDotCount: lastApexPeaks.length,
        apexPeaks: lastApexPeaks,
        plumbTieBarVisible: lastTieVisible,
        plumbOffsetM: lastTieOffsetM,
      };
    },
  };
}
