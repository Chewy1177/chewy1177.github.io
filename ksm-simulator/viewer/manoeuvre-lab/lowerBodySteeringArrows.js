import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const PULSE_ORANGE = new THREE.Color(0xff7c20);
// Visual explanation of an authored steering cue. The shank supplies the
// location/axis, not a claim that all steering occurs in the tibia or knee.
export function steeringArrowFrame(rider, side, shankFraction = 0.22) {
  const knee = rider?.bones?.[`${side}Knee`],
    ankle = rider?.bones?.[`${side}Ankle`];
  if (!knee || !ankle) return null;
  rider.root.updateWorldMatrix(true, true);
  const top = knee.getWorldPosition(new THREE.Vector3()),
    bottom = ankle.getWorldPosition(new THREE.Vector3());
  const axis = top.clone().sub(bottom);
  if (!axis.toArray().every(Number.isFinite) || axis.lengthSq() < 1e-12) return null;
  axis.normalize();
  // The rider's parent is the board assembly. Align the shank in that frame,
  // then carry the complete arrow with the board's heading and edge roll.
  // Aligning world UP directly to the shank loses rotation around the shank.
  const carrier =
    rider.root.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
  const localAxis = axis.clone().applyQuaternion(carrier.clone().invert());
  const orientation = carrier.multiply(new THREE.Quaternion().setFromUnitVectors(UP, localAxis));
  return {
    centre: top.clone().lerp(bottom, shankFraction),
    axis,
    orientation,
    source: 'authored-lower-body-steering-cue',
    positionMeasured: false,
  };
}

export function createLowerBodySteeringArrows(scene) {
  const groups = ['Left', 'Right'].map((side) => {
    const group = new THREE.Group();
    group.name = `Authored${side}ShankSteeringArrow`;
    scene.add(group);
    const radius = 0.135,
      arc = THREE.MathUtils.degToRad(245);
    const points = Array.from({ length: 41 }, (_, i) => {
      const a = (arc * i) / 40;
      return new THREE.Vector3(radius * Math.cos(a), 0, radius * Math.sin(a));
    });
    const curve = new THREE.CatmullRomCurve3(points);
    const line = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 40, 0.01, 8, false),
      new THREE.MeshBasicMaterial({
        color: 0xe46e24,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    // Increase the tube's cross-section, not the whole ring's Z/radius. This
    // gives a thicker steering pulse without moving the shank anchor/axis.
    const basePositions = line.geometry.attributes.position.array.slice();
    const centres = Array.from({ length: 41 }, (_, i) => curve.getPointAt(i / 40));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 12), line.material);
    tip.position.copy(points.at(-1));
    tip.quaternion.setFromUnitVectors(UP, new THREE.Vector3(-Math.sin(arc), 0, Math.cos(arc)));
    line.renderOrder = tip.renderOrder = 8;
    group.add(line, tip);
    group.visible = false;
    return { side, group, line, tip, basePositions, centres };
  });
  let disposed = false;
  return {
    update(rider, target = {}, phase = 0) {
      const active = target.rotation === 'lower-body';
      // The drawn arc runs opposite positive right-hand yaw about the shank.
      // Mirror its tip so clockwise/counter-clockwise agrees with steering.
      const directionSign =
        target.lowerBodySteeringDirectionSign ?? target.lowerBodySteeringRateSign ?? 1;
      const direction = directionSign < 0 ? 1 : -1;
      const cycles = Number.isFinite(target.steeringCycles) ? target.steeringCycles : 4;
      const cue = target.lowerBodySteering;
      const strength = THREE.MathUtils.clamp(
        Number.isFinite(cue?.steeringStrength)
          ? cue.steeringStrength
          : Math.abs(Math.cos(2 * Math.PI * cycles * phase)),
        0,
        1,
      );
      const animated = !!cue && cue.arrowMotion !== 'joint-follow';
      const cuePhase = cue?.steeringPhase ?? cue?.edgeCyclePhase ?? cue?.cyclePhase;
      const steeringPhase = THREE.MathUtils.clamp(
        Number.isFinite(cuePhase) ? cuePhase : phase,
        0,
        1,
      );
      const beat = (steeringPhase * 8) % 1;
      const push = THREE.MathUtils.clamp(beat / 0.75, 0, 1);
      const reset = THREE.MathUtils.clamp((beat - 0.75) / 0.25, 0, 1);
      const pulse = animated ? Math.sin(Math.PI * push ** 1.4) ** 2 : 0;
      // A short forward buzz, fading before its return, suggests steering
      // effort without drawing a complete rotation around the knee.
      const flowAngle = animated
        ? directionSign *
          THREE.MathUtils.degToRad(45) *
          (push * push * (3 - 2 * push) - reset * reset * (3 - 2 * reset)) *
          strength
        : 0;
      const thicknessScale = animated ? 1 + strength * (1 + 1.25 * pulse) : 1 + 1.5 * strength;
      const opacity = animated
        ? 0.25 * (1 - strength) + strength * (0.06 + 0.84 * pulse)
        : 0.84 + 0.12 * strength;
      for (const { side, group, line, tip, basePositions, centres } of groups) {
        const frame = active ? steeringArrowFrame(rider, side, animated ? 0.5 : 0.22) : null;
        group.visible = !!frame;
        if (!frame) continue;
        group.position.copy(frame.centre);
        // Oscillation follows the same loop phase as the steering movement;
        // seek/replay never accumulates rotations. The tip follows knee sweep.
        const turn = 2 * Math.PI * cycles * phase;
        // A presentation-only directional sweep adds energy without rotating
        // the rider's joints. Everything derives from lesson time for seeking.
        // Set the arrowhead at the shin's front at each reset; the short
        // directional push then carries it toward the board's leading tip.
        const shinFront = target.stance === 'goofy' ? 0 : Math.PI;
        const startAngle = direction * THREE.MathUtils.degToRad(245) - shinFront;
        const jointAngle = Number.isFinite(cue?.kneeSweepDeg)
          ? THREE.MathUtils.degToRad(cue.kneeSweepDeg)
          : Math.sin(turn) * 1.3;
        const spinAngle = animated ? startAngle + flowAngle : jointAngle;
        const spin = new THREE.Quaternion().setFromAxisAngle(UP, spinAngle);
        group.quaternion.copy(frame.orientation).multiply(spin);
        group.scale.set(1, 1, direction);
        const positions = line.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          const centre = centres[Math.floor(i / 9)];
          positions.setXYZ(
            i,
            centre.x + (basePositions[3 * i] - centre.x) * thicknessScale,
            centre.y + (basePositions[3 * i + 1] - centre.y) * thicknessScale,
            centre.z + (basePositions[3 * i + 2] - centre.z) * thicknessScale,
          );
        }
        positions.needsUpdate = true;
        line.geometry.computeBoundingSphere();
        tip.scale.setScalar(animated ? 1 + strength * (0.35 + 0.65 * pulse) : 1 + 0.65 * strength);
        line.material.opacity = opacity;
        line.material.color.setHex(0xe46e24);
        if (animated) line.material.color.lerp(PULSE_ORANGE, pulse * strength);
        group.userData.steeringStrength = strength;
        group.userData.thicknessScale = thicknessScale;
      }
      return {
        visible: groups.filter((x) => x.group.visible).length,
        directionSign,
        strength,
        thicknessScale,
        opacity,
        pulse,
        flowAngle,
        animation: animated ? 'directional-pulse' : 'joint-follow',
        rotationSource: 'board-frame-with-shank-alignment',
        source: 'authored-lower-body-steering-cue',
        positionMeasured: false,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometries = new Set(),
        materials = new Set();
      for (const { group } of groups) {
        group.traverse((o) => {
          if (o.geometry) geometries.add(o.geometry);
          if (o.material) materials.add(o.material);
        });
        group.removeFromParent();
      }
      geometries.forEach((x) => x.dispose());
      materials.forEach((x) => x.dispose());
    },
  };
}

// Guides follow the achieved bones. They describe the displayed movement,
// not a force, a measured rider axis, or a promised direction of rotation.
export function bodyGuideSnapshot(rider, target = {}) {
  rider.root.updateWorldMatrix(true, true);
  const at = (name) => rider.bones[name].getWorldPosition(new THREE.Vector3());
  const hips = at('Hips'),
    chest = at('Chest'),
    ankles = at('LeftAnkle').add(at('RightAnkle')).multiplyScalar(0.5);
  const lead = target.stance === 'goofy' ? 'Right' : 'Left',
    other = lead === 'Left' ? 'Right' : 'Left';
  const shoulderAxis = at(lead + 'Shoulder')
    .sub(at(other + 'Shoulder'))
    .normalize();
  const hipAxis = at(lead + 'Hip')
    .sub(at(other + 'Hip'))
    .normalize();
  const boardAxis = new THREE.Vector3(0, 0, 1).transformDirection(rider.root.parent.matrixWorld);
  const mode = ['coupled', 'counter'].includes(target.rotation)
    ? 'segment-rotation'
    : Number.isFinite(target.foreAftPelvisOffsetM)
      ? 'fore-aft'
      : ['inclination', 'angulation'].includes(target.family)
        ? target.family
        : null;
  return {
    mode,
    hips,
    chest,
    ankles,
    shoulderAxis,
    hipAxis,
    boardAxis,
    source: 'achieved-monty-segment-geometry',
    positionMeasured: false,
  };
}
export function createBodyMovementGuides(scene) {
  const group = new THREE.Group();
  group.name = 'AuthoredBodyMovementGuides';
  scene.add(group);
  const arrow = (color) => {
    const a = new THREE.ArrowHelper(UP, new THREE.Vector3(), 0.48, color, 0.1, 0.06);
    a.traverse((o) => {
      if (o.material) {
        o.material.depthTest = false;
        o.material.fog = false;
      }
      o.renderOrder = 8;
    });
    group.add(a);
    return a;
  };
  const shoulder = arrow(0x985ac4),
    hip = arrow(0x24a090),
    nose = arrow(0xd5a514),
    tail = arrow(0xd5a514);
  const axis = (color) => {
    const l = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color, depthTest: false }),
    );
    l.renderOrder = 8;
    group.add(l);
    return l;
  };
  const legs = axis(0xe46e24),
    trunk = axis(0x985ac4);
  const setLine = (line, points) => {
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(points);
  };
  return {
    update(rider, target, enabled = true) {
      const snap = bodyGuideSnapshot(rider, target);
      group.visible = enabled && !!snap.mode;
      shoulder.visible = hip.visible = snap.mode === 'segment-rotation';
      nose.visible = tail.visible = snap.mode === 'fore-aft';
      legs.visible = trunk.visible = ['inclination', 'angulation'].includes(snap.mode);
      if (shoulder.visible) {
        shoulder.position.copy(snap.chest).addScaledVector(UP, 0.12);
        shoulder.setDirection(snap.shoulderAxis);
        hip.position.copy(snap.hips).addScaledVector(UP, 0.08);
        hip.setDirection(snap.hipAxis);
      }
      if (nose.visible) {
        nose.position.copy(snap.hips);
        tail.position.copy(snap.hips);
        nose.setDirection(snap.boardAxis);
        tail.setDirection(snap.boardAxis.clone().negate());
      }
      if (legs.visible) {
        setLine(legs, [snap.ankles, snap.hips]);
        setLine(trunk, [snap.hips, snap.chest]);
      }
      return {
        visible: group.visible,
        mode: snap.mode,
        source: snap.source,
        positionMeasured: false,
      };
    },
    dispose() {
      group.traverse((o) => {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material?.dispose();
      });
      group.removeFromParent();
    },
  };
}
