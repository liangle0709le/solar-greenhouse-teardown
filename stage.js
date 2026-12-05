// Light architectural studio stage, directional winter sun lighting, soft shadow ground,
// clipping plane support, OrbitControls, and GPU quality tiers.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export const TIERS = [
  {shadow: 2048, pr: 2.0, label: 'HIGH'},
  {shadow: 1024, pr: 1.5, label: 'MED'},
  {shadow: 1024, pr: 1.0, label: 'LOW'},
];

export function createStage({canvas, width = 1600, height = 900}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ecedef');
  scene.fog = new THREE.Fog('#ecedef', 110, 240);

  const camera = new THREE.PerspectiveCamera(34, width / height, 0.2, 500);
  camera.position.set(52, 25, 50);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.minDistance = 4.5;
  controls.maxDistance = 125;
  controls.target.set(2, 2.2, 0);
  controls.update();

  // Studio ambient & hemisphere light (clean light-studio look)
  const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 1.05);
  scene.add(hemi);

  // Main winter sun directional light (moves with solar hour)
  const sun = new THREE.DirectionalLight(0xfff5e4, 2.15);
  sun.position.set(28, 32, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 140;
  sun.shadow.camera.left = -46;
  sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // Subtle cool rim fill from north-west so back wall & trusses stay readable
  const fill = new THREE.DirectionalLight(0xdbeafe, 0.55);
  fill.position.set(-34, 18, -28);
  scene.add(fill);

  // Studio ground plane with subtle architectural grid + shadow receiver
  const groundGroup = new THREE.Group();
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xe3e5e8,
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 160), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  groundGroup.add(ground);

  const grid = new THREE.GridHelper(140, 70, 0xcbd0d6, 0xd8dce1);
  grid.position.y = -0.03;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  groundGroup.add(grid);
  scene.add(groundGroup);

  // Architectural cutaway clipping plane (cuts along X = cutX, keeping west half X <= cutX)
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1000);

  let size = {w: width, h: height};
  const resize = (w, h, pr = 1.5) => {
    size = {w, h};
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  const setQuality = (q) => {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
  };

  const updateSun = (sunDir, sunUp, solarWm2) => {
    const dist = 58;
    sun.position.set(sunDir[0] * dist, Math.max(sunDir[1] * dist, 12), sunDir[2] * dist);
    if (sunUp) {
      const k = Math.min(1, solarWm2 / 650);
      sun.intensity = 1.35 + 1.05 * k;
      sun.color.setRGB(1.0, 0.94 + 0.04 * k, 0.84 + 0.1 * k);
      hemi.intensity = 0.95 + 0.25 * k;
    } else {
      // Keep studio readable even at night (soft moon/studio key)
      sun.intensity = 0.85;
      sun.color.setHex(0xd8e6ff);
      hemi.intensity = 0.78;
    }
  };

  const vTmp = new THREE.Vector3();
  const project = (p) => {
    vTmp.set(p[0], p[1], p[2]).project(camera);
    return {
      x: (vTmp.x * 0.5 + 0.5) * size.w,
      y: (-vTmp.y * 0.5 + 0.5) * size.h,
      visible: vTmp.z > -1 && vTmp.z < 1,
    };
  };

  return {
    renderer,
    scene,
    camera,
    controls,
    sun,
    clipPlane,
    resize,
    setQuality,
    updateSun,
    project,
    render: () => renderer.render(scene, camera),
  };
}
