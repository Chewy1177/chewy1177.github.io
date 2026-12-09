import { installSnowSurface } from './snowSurface.js';
import { createCatedralTeachingBackdrop } from './catedralTeachingBackdrop.js';

// Reuse the reviewed surface artwork, never its GPS placement or hill normal.
export const TEACHING_ENVIRONMENT = Object.freeze({
  id: 'trackk-catedral-winter-flat-teaching-v4',
  snowSourceCommit: '148cec4aa390d70c170b208b8d553649110ea216',
  snowIntroducedCommit: '18db45a88384e2d784e1b443f9bde20779fbe1c7',
  support: 'flat-authored-plane',
  positionMeasured: false,
  presentation: 'winter-scenic-artwork',
  gridVisible: false,
});

export function createTeachingEnvironment({
  THREE,
  scene,
  renderer,
  host,
  sizeM = 80,
  groundY = -0.018,
}) {
  const size = Number.isFinite(sizeM) ? Math.max(4, Math.min(200, sizeM)) : 80;
  const y = Number.isFinite(groundY) ? groundY : -0.018;
  const previousBackground = scene.background;
  const previousRenderer = renderer && {
    outputColorSpace: renderer.outputColorSpace,
    toneMapping: renderer.toneMapping,
    toneMappingExposure: renderer.toneMappingExposure,
  };
  scene.background = new THREE.Color(0xeef1eb);
  if (renderer) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
  }
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x748474, 2.4);
  const sunlight = new THREE.DirectionalLight(0xfff7e8, 3);
  sunlight.position.set(-3, 6, 5);
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide });
  const ground = new THREE.Mesh(geometry, material);
  ground.name = 'Authored flat teaching snow';
  ground.position.y = y;
  ground.userData = { ...TEACHING_ENVIRONMENT };
  scene.add(hemisphere, sunlight, ground);
  const surface = installSnowSurface(THREE, ground);
  surface.setPreset('packed');
  surface.setRelief(0.7);
  const backdrop = createCatedralTeachingBackdrop(THREE, scene);
  backdrop.group.visible = false;
  let credits = null;
  if (host?.ownerDocument) {
    const doc = host.ownerDocument;
    credits = doc.createElement('details');
    credits.className = 'teaching-terrain-credits';
    credits.hidden = true;
    credits.style.cssText =
      'display:none;position:absolute;right:5px;bottom:5px;z-index:3;max-width:280px;max-height:55%;overflow:auto;background:#eff5f9e8;color:#254052;padding:3px 5px;border-radius:4px;font:9px/1.35 system-ui;text-align:left';
    const summary = doc.createElement('summary');
    summary.textContent = 'Cerro Catedral · ' + backdrop.panorama.attribution.short;
    const notice = doc.createElement('p');
    notice.textContent =
      backdrop.panorama.attribution.full +
      '. ' +
      backdrop.panorama.attribution.liabilityNotice +
      '. Ridge shapes are adapted from the retained Catedral panorama and raised for this winter teaching scene. Snow cover and mountain placement are illustrative. The teaching ground stays flat; this is not the recording location or measured slope.';
    const link = doc.createElement('a');
    link.textContent = 'Source attribution';
    link.href = backdrop.panorama.source.attributionUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    credits.append(summary, notice, link);
    host.append(credits);
  }
  if (host?.dataset)
    Object.assign(host.dataset, {
      teachingEnvironment: TEACHING_ENVIRONMENT.id,
      teachingSnowSourceCommit: TEACHING_ENVIRONMENT.snowSourceCommit,
      teachingSupport: TEACHING_ENVIRONMENT.support,
      teachingSnowPreset: surface.preset,
      teachingSurfaceMeasured: 'false',
      teachingBackdrop: backdrop.panorama.id,
      teachingBackdropSourceHash: backdrop.panorama.sourceSha256,
      teachingBackdropTriangles: String(backdrop.triangleCount),
      teachingScenery: TEACHING_ENVIRONMENT.presentation,
      teachingGridVisible: String(TEACHING_ENVIRONMENT.gridVisible),
    });
  let disposed = false;
  return {
    ground,
    surface,
    backdrop,
    follow(x, z) {
      if (disposed || !Number.isFinite(x) || !Number.isFinite(z)) return;
      // Four-metre snow texture tiles retain their phase while the plane follows.
      ground.position.x = Math.floor(x / 8) * 8;
      ground.position.z = Math.floor(z / 8) * 8;
      backdrop.follow(x, z);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(ground, hemisphere, sunlight);
      surface.dispose();
      geometry.dispose();
      material.dispose();
      backdrop.dispose();
      credits?.remove();
      scene.background = previousBackground;
      if (previousRenderer) Object.assign(renderer, previousRenderer);
    },
  };
}
