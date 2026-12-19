import * as THREE from 'three';

// Authored support geometry only. The existing board roll stays relative to
// the snow; this does not add a contact, grip, pressure or force simulation.
export function createTeachingSlope(requestedDeg = 0) {
  const slopeDeg = THREE.MathUtils.clamp(Number.isFinite(requestedDeg) ? requestedDeg : 0, 0, 25);
  const rotation = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    -THREE.MathUtils.degToRad(slopeDeg),
  );
  const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
  const downhill = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
  const point = (p) => new THREE.Vector3(p.x, p.y ?? 0, p.z).applyQuaternion(rotation);
  const project = (p, height = 0) => p.clone().addScaledVector(normal, height - p.dot(normal));
  const gravityProjection = (p, height = 0) =>
    new THREE.Vector3(p.x, (height - normal.x * p.x) / normal.y, p.z);
  return { slopeDeg, rotation, normal, downhill, point, project, gravityProjection };
}
