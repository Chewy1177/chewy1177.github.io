// Authored surface references only; never particles or measured snow data.
// Fixed snow makes travel readable while the camera follows the rider.
export function createTeachingSnowMarks(THREE, scene, host) {
  const marks = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.5, 7),
    new THREE.MeshBasicMaterial({
      color: 0x8b969d,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
    576,
  );
  marks.name = 'World-fixed snow flecks';
  const pose = new THREE.Object3D();
  const seeded = (i) => {
    const n = Math.sin(i * 127.1 + 31.7) * 43758.5453;
    return n - Math.floor(n);
  };
  for (let i = 0; i < marks.count; i++) {
    pose.position.set((seeded(i * 5 + 1) - 0.5) * 32, 0.007, (seeded(i * 5 + 2) - 0.5) * 32);
    pose.rotation.set(-Math.PI / 2, 0, seeded(i * 5 + 3) * Math.PI);
    pose.scale.set(0.035 + seeded(i * 5 + 4) * 0.035, 0.09 + seeded(i * 5 + 5) * 0.08, 1);
    pose.updateMatrix();
    marks.setMatrixAt(i, pose.matrix);
  }
  marks.instanceMatrix.needsUpdate = true;
  scene.add(marks);
  if (host?.dataset) host.dataset.teachingSnowMarks = 'world-fixed-grey-flecks';
  // Owning teaching scene disposes this mesh's geometry/material with its others.
  return marks;
}
