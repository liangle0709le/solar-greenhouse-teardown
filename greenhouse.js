// Complete Three.js geometry & animation controller for the Northwest Energy-Saving Solar Greenhouse.
// All 6 subsystems are cleanly grouped for solid, cutaway, exploded, and isolated inspection.
import * as THREE from 'three';
import {ARCH_PTS, DIMS, archDForHeight, clamp, dToZ, lerp, sampleArch} from './model.js';

function makeSoilTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8b735b';
  g.fillRect(0, 0, 256, 256);
  // Subtle cultivation crop ridges running north-south
  for (let x = 0; x < 256; x += 16) {
    g.fillStyle = 'rgba(65, 48, 34, 0.28)';
    g.fillRect(x, 0, 6, 256);
    g.fillStyle = 'rgba(182, 160, 134, 0.18)';
    g.fillRect(x + 6, 0, 4, 256);
    // Subtle green seedling strip along each ridge
    g.fillStyle = 'rgba(62, 118, 66, 0.42)';
    g.fillRect(x + 7, 0, 3, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBlanketTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3d5446';
  g.fillRect(0, 0, 128, 128);
  // Quilted stitching lines of composite thermal blanket
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(15,23,18,0.18)';
  for (let x = 0; x < 128; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 128);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Merge an array of non-indexed BufferGeometries into one single geometry (fast InstancedMesh). */
function mergeGeoms(geoms) {
  let totalVerts = 0;
  const nonIndexed = geoms.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    totalVerts += ni.attributes.position.count;
    return ni;
  });
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    pos.set(p, offset);
    norm.set(n, offset);
    offset += p.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  return out;
}

/** Create cylinder geometry connecting p1 -> p2. */
function tubeGeom(p1, p2, radius, segs = 6) {
  const v1 = new THREE.Vector3(...p1);
  const v2 = new THREE.Vector3(...p2);
  const dir = v2.clone().sub(v1);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(radius, radius, Math.max(len, 1e-4), segs, 1, false);
  const mid = v1.clone().add(v2).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

/** Extrude a 2D (z, y) polygon along X from x0 to x1. */
function extrudeProfileX(ptsZY, x0, x1, holesZY = []) {
  const shape = new THREE.Shape();
  ptsZY.forEach(([z, y], i) => {
    if (i === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  });
  shape.closePath();
  for (const hPts of holesZY) {
    const h = new THREE.Path();
    hPts.forEach(([z, y], i) => {
      if (i === 0) h.moveTo(z, y);
      else h.lineTo(z, y);
    });
    h.closePath();
    shape.holes.push(h);
  }
  const depth = x1 - x0;
  const g = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false});
  // ExtrudeGeometry builds in XY plane and extrudes along +Z.
  // Rotate +90 deg around Y so local X -> world -Z? Better: map (lx, ly, lz) -> (x0 + lz, ly, lx).
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i); // actually z
    const ly = pos.getY(i); // actually y
    const lz = pos.getZ(i); // 0..depth -> x0..x1
    pos.setXYZ(i, x0 + lz, ly, lx);
  }
  g.computeVertexNormals();
  return g;
}

function boxMesh(x0, x1, y0, y1, z0, z1, mat) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const m = new THREE.Mesh(g, mat);
  m.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function createGreenhouse(clipPlane) {
  const root = new THREE.Group();
  const clipMats = [];

  const regMat = (mat) => {
    mat.clippingPlanes = [];
    mat.clipShadows = true;
    clipMats.push(mat);
    return mat;
  };

  // Materials (light studio architectural palette, roughness >= 0.45 on large surfaces)
  const matBrickOuter = regMat(new THREE.MeshStandardMaterial({color: 0xd9d5cc, roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide}));
  const matBrickInner = regMat(new THREE.MeshStandardMaterial({color: 0xc9c3b8, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide}));
  const matEPS = regMat(new THREE.MeshStandardMaterial({color: 0xf4cf65, roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide}));
  const matConcrete = regMat(new THREE.MeshStandardMaterial({color: 0xa6aab0, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide}));
  const matSoil = regMat(new THREE.MeshStandardMaterial({map: makeSoilTexture(), roughness: 0.96, metalness: 0.0}));
  const matSteel = regMat(new THREE.MeshStandardMaterial({color: 0x8e98a4, roughness: 0.45, metalness: 0.65}));
  const matBackRoof = regMat(new THREE.MeshStandardMaterial({color: 0x6c7580, roughness: 0.78, metalness: 0.08, side: THREE.DoubleSide}));
  const matPVC = regMat(new THREE.MeshStandardMaterial({color: 0x3b6ea5, roughness: 0.52, metalness: 0.12, side: THREE.DoubleSide}));
  const matDoor = regMat(new THREE.MeshStandardMaterial({color: 0x475569, roughness: 0.55, metalness: 0.35}));
  const matWinFrame = regMat(new THREE.MeshStandardMaterial({color: 0xf1f5f9, roughness: 0.48, metalness: 0.15}));
  const matGlass = regMat(new THREE.MeshStandardMaterial({color: 0x93c5fd, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.38, depthWrite: false}));
  const matFilm = regMat(new THREE.MeshStandardMaterial({color: 0xdbeafe, roughness: 0.18, metalness: 0.02, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide}));
  const matBlanket = regMat(new THREE.MeshStandardMaterial({map: makeBlanketTexture(), roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide}));
  const matMotor = regMat(new THREE.MeshStandardMaterial({color: 0xd95f1e, roughness: 0.48, metalness: 0.35}));
  const matVentAir = new THREE.MeshBasicMaterial({color: 0xd95f1e, transparent: true, opacity: 0.65});

  // 6 Subsystem groups
  const groups = {
    walls: new THREE.Group(),
    backRoof: new THREE.Group(),
    trusses: new THREE.Group(),
    film: new THREE.Group(),
    blanket: new THREE.Group(),
    opRoom: new THREE.Group(),
  };
  Object.values(groups).forEach((g) => root.add(g));

  // Target exploded offsets for each subsystem [x, y, z]
  const EXPLODE_VEC = {
    walls: [0, 0, 0],
    backRoof: [0, 4.2, -3.6],
    trusses: [0, 3.0, 0.4],
    film: [0, 6.2, 3.2],
    blanket: [0, 8.6, 5.2],
    opRoom: [5.5, 0, 0],
  };

  // ============================================================================
  // 1. COMPOSITE WALLS (580mm Brick + 100mm EPS + Brick), FOUNDATION, FLOOR & SOIL
  // ============================================================================
  const zA = DIMS.zAxisA; // +4.20
  // Cultivation soil bed: X in [-29.88, +29.88], d in [0.15, 7.32] -> Z in [-3.12, +4.05]
  groups.walls.add(boxMesh(-29.88, 29.88, -0.02, 0.03, dToZ(7.32), dToZ(0.15), matSoil));
  // North concrete walkway: d in [7.32, 8.00] -> Z in [-3.80, -3.12]
  groups.walls.add(boxMesh(-29.88, 29.88, -0.02, 0.08, dToZ(8.00), dToZ(7.32), matConcrete));
  // South concrete front foundation: d in [-0.15, +0.15] -> Z in [4.05, 4.35]
  groups.walls.add(boxMesh(-30.46, 30.46, -0.04, 0.10, dToZ(0.15), dToZ(-0.15), matConcrete));

  // North composite back wall: d in [8.00, 8.58] -> Z in [-4.38, -3.80]
  // Inner brick (240mm): d 8.00..8.24 -> Z -4.04..-3.80
  groups.walls.add(boxMesh(-30.46, 30.46, 0, 2.641, dToZ(8.24), dToZ(8.00), matBrickInner));
  // EPS Insulation core (100mm): d 8.24..8.34 -> Z -4.14..-4.04
  groups.walls.add(boxMesh(-30.34, 30.34, 0.04, 2.641, dToZ(8.34), dToZ(8.24), matEPS));
  // Outer brick (240mm): d 8.34..8.58 -> Z -4.38..-4.14
  groups.walls.add(boxMesh(-30.46, 30.46, 0, 2.641, dToZ(8.58), dToZ(8.34), matBrickOuter));
  // Concrete ring beam on top of back wall (2.641..2.828) + 120mm north parapet lip
  groups.walls.add(boxMesh(-30.46, 30.46, 2.641, 2.828, dToZ(8.58), dToZ(8.00), matConcrete));
  groups.walls.add(boxMesh(-30.46, 30.46, 2.828, 2.95, dToZ(8.58), dToZ(8.46), matBrickOuter));

  // Gable wall profile in (z, y) coordinates
  const gableProfile = [
    ...ARCH_PTS.map(([d, h]) => [dToZ(d), h]),
    [dToZ(8.12), 2.828],
    [dToZ(8.58), 2.828],
    [dToZ(8.58), 0.0],
  ];
  // West Gable Wall (3-layer composite: X = -30.46 .. -29.88)
  const addGable = (x0, x1, mat, holes = []) => {
    const m = new THREE.Mesh(extrudeProfileX(gableProfile, x0, x1, holes), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    groups.walls.add(m);
  };
  addGable(-30.46, -30.22, matBrickOuter);
  addGable(-30.22, -30.12, matEPS);
  addGable(-30.12, -29.88, matBrickInner);

  // East Gable Wall (X = +29.88 .. +30.46) with Door M2 opening (d in [7.05, 7.95], y in [0.05, 2.10])
  const m2Hole = [
    [dToZ(7.05), 0.05],
    [dToZ(7.95), 0.05],
    [dToZ(7.95), 2.10],
    [dToZ(7.05), 2.10],
  ];
  addGable(29.88, 30.12, matBrickInner, [m2Hole]);
  addGable(30.12, 30.22, matEPS, [m2Hole]);
  addGable(30.22, 30.46, matBrickOuter, [m2Hole]);

  // ============================================================================
  // 2. 36-DEGREE INSULATED BACK ROOF PANEL
  // ============================================================================
  const d0 = 6.50, h0 = 4.000, d1 = 8.48;
  const slopeDy = (2.828 - 4.000) / (8.12 - 6.50);
  const h1 = h0 + slopeDy * (d1 - d0);
  const brLen = Math.hypot(d1 - d0, h1 - h0);
  // Outward normal (up-north): nd = -(h1-h0)/L > 0, nh = (d1-d0)/L > 0
  const brNd = -(h1 - h0) / brLen;
  const brNh = (d1 - d0) / brLen;
  const brThick = 0.18;
  const lift = 0.04; // cleanly sits above steel trusses
  const brProf = [
    [dToZ(d0 + brNd * lift), h0 + brNh * lift],
    [dToZ(d1 + brNd * lift), h1 + brNh * lift],
    [dToZ(d1 + brNd * (lift + brThick)), h1 + brNh * (lift + brThick)],
    [dToZ(d0 + brNd * (lift + brThick)), h0 + brNh * (lift + brThick)],
  ];
  const brMesh = new THREE.Mesh(extrudeProfileX(brProf, -30.46, 30.46), matBackRoof);
  brMesh.castShadow = true;
  brMesh.receiveShadow = true;
  groups.backRoof.add(brMesh);

  // ============================================================================
  // 3. 59 DOUBLE-CHORD WELDED STEEL TRUSSES (InstancedMesh) + 6 LONGITUDINAL PURLINS
  // ============================================================================
  const nPts = ARCH_PTS.length;
  const upperF = ARCH_PTS.map(([d, h]) => [0, h, dToZ(d)]);
  const lowerF = ARCH_PTS.map(([d, h], i) => {
    const pPrev = ARCH_PTS[Math.max(0, i - 1)];
    const pNext = ARCH_PTS[Math.min(nPts - 1, i + 1)];
    const td = pNext[0] - pPrev[0];
    const th = pNext[1] - pPrev[1];
    const L = Math.hypot(td, th);
    // Inward normal in (d, h) points towards north (+d) and down (-h)
    const id = th / L;
    const ih = -td / L;
    const depth = i === 0 ? 0.0 : 0.10 + 0.08 * Math.sqrt(i / (nPts - 1));
    return [0, h + ih * depth, dToZ(d + id * depth)];
  });

  // Back slope truss chords
  const backSteps = 4;
  const upperB = [];
  const lowerB = [];
  const bTd = (8.12 - 6.50) / Math.hypot(1.62, 1.172);
  const bTh = (2.828 - 4.000) / Math.hypot(1.62, 1.172);
  const bId = bTh; // negative -> south
  const bIh = -bTd; // negative -> down
  for (let k = 0; k <= backSteps; k++) {
    const t = k / backSteps;
    const d = lerp(6.50, 8.12, t);
    const h = lerp(4.000, 2.828, t);
    upperB.push([0, h, dToZ(d)]);
    lowerB.push([0, h + bIh * 0.18, dToZ(d + bId * 0.18)]);
  }

  const parts = [];
  const rU = 0.017, rL = 0.011, rW = 0.008;
  for (let i = 0; i < nPts - 1; i++) {
    parts.push(tubeGeom(upperF[i], upperF[i + 1], rU, 6));
    parts.push(tubeGeom(lowerF[i], lowerF[i + 1], rL, 6));
    if (i === 0) {
      parts.push(tubeGeom(upperF[1], lowerF[1], rW, 5));
    } else {
      const midU = [0, (upperF[i][1] + upperF[i + 1][1]) * 0.5, (upperF[i][2] + upperF[i + 1][2]) * 0.5];
      parts.push(tubeGeom(lowerF[i], midU, rW, 5));
      parts.push(tubeGeom(midU, lowerF[i + 1], rW, 5));
    }
  }
  for (let i = 0; i < backSteps; i++) {
    parts.push(tubeGeom(upperB[i], upperB[i + 1], rU, 6));
    parts.push(tubeGeom(lowerB[i], lowerB[i + 1], rL, 6));
    parts.push(tubeGeom(upperB[i], lowerB[i], rW, 5));
    parts.push(tubeGeom(lowerB[i], upperB[i + 1], rW, 5));
  }
  parts.push(tubeGeom(upperB[backSteps], lowerB[backSteps], rW, 5));
  parts.push(tubeGeom(lowerF[nPts - 1], lowerB[0], rL, 6));

  const trussUnitGeo = mergeGeoms(parts);
  const trussInst = new THREE.InstancedMesh(trussUnitGeo, matSteel, DIMS.trussCount);
  trussInst.castShadow = false; // keeps shadow map crisp and 60fps fast
  trussInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < DIMS.trussCount; i++) {
    dummy.position.set(-29.0 + i * DIMS.trussSpacing, 0, 0);
    dummy.updateMatrix();
    trussInst.setMatrixAt(i, dummy.matrix);
  }
  trussInst.instanceMatrix.needsUpdate = true;
  groups.trusses.add(trussInst);

  // 6 Longitudinal horizontal purlins (per Drawing Page 4)
  const purlinSpecs = [
    [archDForHeight(1.329), 1.329],
    [archDForHeight(2.224), 2.224],
    [archDForHeight(2.800), 2.800],
    [archDForHeight(3.567), 3.567],
    [6.50, 3.97],
    [7.31, 3.38],
  ];
  const purlinGeoms = purlinSpecs.map(([d, h]) => tubeGeom([-29.88, h - 0.03, dToZ(d)], [29.88, h - 0.03, dToZ(d)], 0.02, 7));
  const purlinMesh = new THREE.Mesh(mergeGeoms(purlinGeoms), matSteel);
  groups.trusses.add(purlinMesh);

  // ============================================================================
  // 4. FRONT FILM COVER + DYNAMIC TOP VENT ROLL-UP + THERMAL AIRFLOW ARROWS
  // ============================================================================
  const filmSegX = 24;
  const filmSegU = 26;
  const buildArchSheet = (uStart, uEnd, offsetOut, xMin = -30.0, xMax = 30.0) => {
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let ix = 0; ix <= filmSegX; ix++) {
      const fx = ix / filmSegX;
      const x = lerp(xMin, xMax, fx);
      for (let iu = 0; iu <= filmSegU; iu++) {
        const fu = iu / filmSegU;
        const u = lerp(uStart, uEnd, fu);
        const s = sampleArch(u);
        pos.push(x, s.h + s.nh * offsetOut, dToZ(s.d + s.nd * offsetOut));
        uvs.push(fx, fu);
      }
    }
    const stride = filmSegU + 1;
    for (let ix = 0; ix < filmSegX; ix++) {
      for (let iu = 0; iu < filmSegU; iu++) {
        const a = ix * stride + iu;
        const b = (ix + 1) * stride + iu;
        const c = (ix + 1) * stride + iu + 1;
        const d = ix * stride + iu + 1;
        idx.push(a, b, c, a, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  // Main lower front film (u = 0 .. 0.80)
  const lowerFilm = new THREE.Mesh(buildArchSheet(0.0, 0.80, 0.03), matFilm);
  groups.film.add(lowerFilm);

  // Upper vent flap film (u = 0.80 .. 1.00, dynamically retracts when ventOpen > 0)
  const ventFlapGeo = buildArchSheet(0.80, 1.00, 0.04);
  const ventFlap = new THREE.Mesh(ventFlapGeo, matFilm);
  groups.film.add(ventFlap);

  // Top vent galvanized roll shaft
  const ventShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 59.8, 8), matSteel);
  ventShaft.rotation.z = Math.PI / 2;
  groups.film.add(ventShaft);

  // Thermal rising airflow indicator arrows along ridge vent (visible when ventOpen > 0.05)
  const ventArrows = new THREE.Group();
  for (let x = -24; x <= 24; x += 6) {
    const arr = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), matVentAir);
    stem.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), matVentAir);
    head.position.y = 0.98;
    arr.add(stem, head);
    arr.position.set(x, 3.85, dToZ(5.85));
    arr.rotation.x = 0.28;
    ventArrows.add(arr);
  }
  groups.film.add(ventArrows);

  // ============================================================================
  // 5. MECHANICAL EXTERNAL INSULATION BLANKET + ROLLER DRUM + CURVED ARMS
  // ============================================================================
  const blanketSegX = 12;
  const blanketSegU = 22;
  const blanketGeo = new THREE.BufferGeometry();
  const bPos = new Float32Array((blanketSegX + 1) * (blanketSegU + 1) * 3);
  const bUv = new Float32Array((blanketSegX + 1) * (blanketSegU + 1) * 2);
  const bIdx = [];
  for (let ix = 0; ix <= blanketSegX; ix++) {
    for (let iu = 0; iu <= blanketSegU; iu++) {
      const k = ix * (blanketSegU + 1) + iu;
      bUv[k * 2] = ix / blanketSegX;
      bUv[k * 2 + 1] = iu / blanketSegU;
    }
  }
  for (let ix = 0; ix < blanketSegX; ix++) {
    for (let iu = 0; iu < blanketSegU; iu++) {
      const s = blanketSegU + 1;
      const a = ix * s + iu, b = (ix + 1) * s + iu, c = (ix + 1) * s + iu + 1, d = ix * s + iu + 1;
      bIdx.push(a, b, c, a, c, d);
    }
  }
  blanketGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  blanketGeo.setAttribute('uv', new THREE.BufferAttribute(bUv, 2));
  blanketGeo.setIndex(bIdx);
  const blanketSheet = new THREE.Mesh(blanketGeo, matBlanket);
  blanketSheet.castShadow = true;
  blanketSheet.receiveShadow = true;
  groups.blanket.add(blanketSheet);

  // Rolled blanket cylinder drum (radius scales dynamically with rolled length)
  const rollerDrum = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60.2, 20), matBlanket);
  rollerDrum.rotation.z = Math.PI / 2;
  rollerDrum.castShadow = true;
  groups.blanket.add(rollerDrum);

  // Roller steel drive shaft & central gearbox motor
  const rollerShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 61.6, 10), matSteel);
  rollerShaft.rotation.z = Math.PI / 2;
  groups.blanket.add(rollerShaft);

  const rollerMotor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.48), matMotor);
  rollerMotor.castShadow = true;
  groups.blanket.add(rollerMotor);

  // Exterior curved roller support arms at West end (X=-30.65) and Center (X=0.0)
  const buildRollerArm = (xPos) => {
    const pts = [
      new THREE.Vector3(xPos, 0.12, dToZ(-0.08)),
      new THREE.Vector3(xPos, 1.48, dToZ(0.42)),
      new THREE.Vector3(xPos, 2.62, dToZ(1.90)),
      new THREE.Vector3(xPos, 3.48, dToZ(3.90)),
      new THREE.Vector3(xPos, 4.18, dToZ(5.75)),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.04, 8, false), matSteel);
    m.castShadow = true;
    return m;
  };
  groups.blanket.add(buildRollerArm(-30.62));
  groups.blanket.add(buildRollerArm(0.0));

  // ============================================================================
  // 6. EAST OPERATION ROOM (门斗: 4.0 x 3.0m, PVC DOUBLE-PITCH ROOF) + EXTERIOR STAIRS
  // ============================================================================
  const ox0 = 30.46, ox1 = 34.46; // 4.00m length
  const zOpN = dToZ(8.58); // -4.38 (aligned with back wall north face)
  const zOpS = dToZ(5.34); // -1.14 (Axis B = 5.46, south outer face = 5.34)
  const zOpMid = (zOpN + zOpS) * 0.5; // -2.76 (d = 6.96)
  const hEave = DIMS.opRoomEaveHeight; // 2.653
  const hRidge = DIMS.opRoomRidgeHeight; // 4.353

  // Floor slab & entrance step
  groups.opRoom.add(boxMesh(ox0, ox1, -0.04, 0.08, zOpN, zOpS, matConcrete));
  groups.opRoom.add(boxMesh(ox0 + 1.40, ox0 + 2.60, -0.02, 0.08, zOpS, zOpS + 0.42, matConcrete));

  // North wall (no openings)
  groups.opRoom.add(boxMesh(ox0, ox1, 0, hEave, zOpN, zOpN + 0.24, matBrickOuter));

  // East gable wall (pentagon up to ridge 4.353m)
  const opEastProf = [
    [zOpS, 0], [zOpS, hEave], [zOpMid, hRidge], [zOpN, hEave], [zOpN, 0],
  ];
  const opEastWall = new THREE.Mesh(extrudeProfileX(opEastProf, ox1 - 0.24, ox1), matBrickOuter);
  opEastWall.castShadow = true;
  opEastWall.receiveShadow = true;
  groups.opRoom.add(opEastWall);

  // West upper gable triangle closing above greenhouse east gable
  const opWestUpper = new THREE.Mesh(extrudeProfileX([[zOpS, hEave], [zOpMid, hRidge], [zOpN, hEave]], ox0 - 0.20, ox0), matBrickOuter);
  groups.opRoom.add(opWestUpper);

  // South wall with 2 windows C1 (0.80m) + 1 door M1 (0.90m): 0.45 + 0.80 + 0.30 + 0.90 + 0.30 + 0.80 + 0.45 = 4.00m
  const swShape = new THREE.Shape();
  swShape.moveTo(0, 0); swShape.lineTo(4.0, 0); swShape.lineTo(4.0, hEave); swShape.lineTo(0, hEave); swShape.closePath();
  const addRectHole = (xa, xb, ya, yb) => {
    const h = new THREE.Path();
    h.moveTo(xa, ya); h.lineTo(xb, ya); h.lineTo(xb, yb); h.lineTo(xa, yb); h.closePath();
    swShape.holes.push(h);
  };
  addRectHole(0.45, 1.25, 0.90, 2.15); // C1 west
  addRectHole(1.55, 2.45, 0.08, 2.15); // M1 door
  addRectHole(2.75, 3.55, 0.90, 2.15); // C1 east
  const swGeo = new THREE.ExtrudeGeometry(swShape, {depth: 0.24, bevelEnabled: false});
  const swMesh = new THREE.Mesh(swGeo, matBrickOuter);
  swMesh.position.set(ox0, 0, zOpS - 0.24);
  swMesh.castShadow = true;
  swMesh.receiveShadow = true;
  groups.opRoom.add(swMesh);

  // Windows C1 frames & glass
  const addWin = (xStart, xEnd) => {
    const zc = zOpS - 0.12;
    const t = 0.06;
    groups.opRoom.add(boxMesh(xStart, xEnd, 0.90, 0.90 + t, zc - 0.06, zc + 0.06, matWinFrame));
    groups.opRoom.add(boxMesh(xStart, xEnd, 2.15 - t, 2.15, zc - 0.06, zc + 0.06, matWinFrame));
    groups.opRoom.add(boxMesh(xStart, xStart + t, 0.90 + t, 2.15 - t, zc - 0.06, zc + 0.06, matWinFrame));
    groups.opRoom.add(boxMesh(xEnd - t, xEnd, 0.90 + t, 2.15 - t, zc - 0.06, zc + 0.06, matWinFrame));
    const xm = (xStart + xEnd) * 0.5;
    groups.opRoom.add(boxMesh(xm - 0.02, xm + 0.02, 0.90 + t, 2.15 - t, zc - 0.04, zc + 0.04, matWinFrame));
    groups.opRoom.add(boxMesh(xStart + t, xEnd - t, 1.62, 1.66, zc - 0.04, zc + 0.04, matWinFrame));
    groups.opRoom.add(boxMesh(xStart + t, xEnd - t, 0.90 + t, 2.15 - t, zc - 0.01, zc + 0.01, matGlass));
  };
  addWin(ox0 + 0.45, ox0 + 1.25);
  addWin(ox0 + 2.75, ox0 + 3.55);

  // Exterior Door M1 & Interior Door M2
  groups.opRoom.add(boxMesh(ox0 + 1.55, ox0 + 2.45, 2.10, 2.15, zOpS - 0.20, zOpS - 0.04, matWinFrame));
  groups.opRoom.add(boxMesh(ox0 + 1.55, ox0 + 1.60, 0.08, 2.10, zOpS - 0.20, zOpS - 0.04, matWinFrame));
  groups.opRoom.add(boxMesh(ox0 + 2.40, ox0 + 2.45, 0.08, 2.10, zOpS - 0.20, zOpS - 0.04, matWinFrame));
  groups.opRoom.add(boxMesh(ox0 + 1.60, ox0 + 2.40, 0.09, 2.10, zOpS - 0.15, zOpS - 0.09, matDoor));
  // Interior Door M2 leaf in East Gable
  groups.opRoom.add(boxMesh(30.14, 30.22, 0.06, 2.08, dToZ(7.92), dToZ(7.08), matDoor));

  // Double-pitched PVC tile roof with overhangs & corrugated ribs
  const roofSlope = (hRidge - hEave) / (zOpS - zOpMid); // rise / run
  const ov = 0.26;
  const zRS = zOpS + ov;
  const zRN = zOpN - ov;
  const hOv = hEave - roofSlope * ov;
  const rTh = 0.11;
  const pvcProf = [
    [zRS, hOv], [zOpMid, hRidge], [zRN, hOv],
    [zRN, hOv + rTh], [zOpMid, hRidge + rTh], [zRS, hOv + rTh],
  ];
  const pvcRoof = new THREE.Mesh(extrudeProfileX(pvcProf, ox0 - 0.02, ox1 + 0.28), matPVC);
  pvcRoof.castShadow = true;
  pvcRoof.receiveShadow = true;
  groups.opRoom.add(pvcRoof);

  // PVC corrugated ribs + ridge cap
  const ribParts = [];
  for (let xr = ox0 + 0.08; xr <= ox1 + 0.22; xr += 0.24) {
    ribParts.push(tubeGeom([xr, hOv + rTh + 0.015, zRS], [xr, hRidge + rTh + 0.015, zOpMid], 0.022, 4));
    ribParts.push(tubeGeom([xr, hRidge + rTh + 0.015, zOpMid], [xr, hOv + rTh + 0.015, zRN], 0.022, 4));
  }
  groups.opRoom.add(new THREE.Mesh(mergeGeoms(ribParts), matPVC));
  groups.opRoom.add(boxMesh(ox0 - 0.02, ox1 + 0.28, hRidge + rTh - 0.02, hRidge + rTh + 0.09, zOpMid - 0.10, zOpMid + 0.10, matPVC));

  // 10-step Exterior Masonry Stairs on South Side of East Gable (X: 30.46..30.83, d: 0..3.30, height: 2.15m)
  const nSteps = 10;
  for (let i = 0; i < nSteps; i++) {
    const da = (i / nSteps) * DIMS.stairLength;
    const db = ((i + 1) / nSteps) * DIMS.stairLength;
    const ht = ((i + 1) / nSteps) * DIMS.stairHeight;
    groups.opRoom.add(boxMesh(30.46, 30.46 + DIMS.stairWidth, 0, ht, dToZ(db), dToZ(da), matConcrete));
  }

  // Smooth internal animation state for explode & cutaway (must be declared before syncAnchors)
  let explodeCur = 0;
  let cutXCur = 42;

  // 3D anchor points for HUD leader callouts (dynamically offset with exploded subsystems)
  const BASE_ANCHORS = {
    arch: {sub: 'film', pt: [-4, 3.35, dToZ(4.0)]},
    truss: {sub: 'trusses', pt: [-14, 2.65, dToZ(2.5)]},
    wall: {sub: 'walls', pt: [-18, 1.90, dToZ(8.30)]},
    blanket: {sub: 'blanket', pt: [-2, 4.18, dToZ(5.75)]},
    opRoom: {sub: 'opRoom', pt: [32.5, 4.45, zOpMid]},
    stairs: {sub: 'opRoom', pt: [30.75, 1.35, dToZ(1.8)]},
  };
  const ANCHORS = {};
  const syncAnchors = () => {
    for (const [id, spec] of Object.entries(BASE_ANCHORS)) {
      const g = groups[spec.sub];
      if (!g.visible || (cutXCur < 38.0 && spec.pt[0] > cutXCur + 0.5)) {
        ANCHORS[id] = null;
      } else {
        ANCHORS[id] = [spec.pt[0] + g.position.x, spec.pt[1] + g.position.y, spec.pt[2] + g.position.z];
      }
    }
  };
  syncAnchors();

  function updateBlanketGeometry(blanketOpen) {
    // uRoll moves from 0.02 (south foot, closed) to 0.93 (near ridge, fully open)
    const uRoll = lerp(0.02, 0.93, clamp(blanketOpen, 0, 1));
    // Blanket sheet covers from uRoll to 0.98 (unrolled portion on upper arch)
    const showSheet = uRoll < 0.91;
    blanketSheet.visible = showSheet;
    if (showSheet) {
      const pos = blanketGeo.attributes.position;
      const offsetOut = 0.08;
      for (let ix = 0; ix <= blanketSegX; ix++) {
        const x = lerp(-30.05, 30.05, ix / blanketSegX);
        for (let iu = 0; iu <= blanketSegU; iu++) {
          const u = lerp(uRoll, 0.97, iu / blanketSegU);
          const s = sampleArch(u);
          const k = ix * (blanketSegU + 1) + iu;
          pos.setXYZ(k, x, s.h + s.nh * offsetOut, dToZ(s.d + s.nd * offsetOut));
        }
      }
      pos.needsUpdate = true;
      blanketGeo.computeVertexNormals();
    }

    // Rolled cylinder drum positioned on outside normal at uRoll
    const sRoll = sampleArch(uRoll);
    const rollR = lerp(0.11, 0.34, clamp(blanketOpen, 0, 1));
    const centerY = sRoll.h + sRoll.nh * (0.08 + rollR);
    const centerZ = dToZ(sRoll.d + sRoll.nd * (0.08 + rollR));
    rollerDrum.position.set(0, centerY, centerZ);
    rollerDrum.scale.set(rollR, 1, rollR);
    rollerShaft.position.set(0, centerY, centerZ);
    rollerMotor.position.set(0, centerY + 0.04, centerZ + rollR + 0.16);
  }

  function updateVent(ventOpen, timeSec) {
    const v = clamp(ventOpen, 0, 1);
    const uEdge = lerp(0.80, 0.97, v);
    const s = sampleArch(uEdge);
    ventShaft.position.set(0, s.h + s.nh * 0.055, dToZ(s.d + s.nd * 0.055));
    // Shrink/retract vent flap towards ridge
    ventFlap.visible = v < 0.95;
    ventFlap.scale.set(1, 1, 1);
    // Animate rising warm airflow arrows
    ventArrows.visible = v > 0.08;
    if (ventArrows.visible) {
      matVentAir.opacity = 0.25 + 0.55 * v;
      const bob = (timeSec * 0.65) % 1;
      ventArrows.children.forEach((arr, idx) => {
        const phase = (bob + idx * 0.13) % 1;
        arr.position.y = 3.65 + phase * 1.15;
        arr.scale.setScalar(0.65 + 0.45 * Math.sin(phase * Math.PI));
      });
    }
  }

  function update({phys, mode, visibleSubs, highlightSub, dt, timeSec}) {
    // Smoothly interpolate explode factor
    const targetExplode = mode === 'exploded' ? 1.0 : 0.0;
    explodeCur = lerp(explodeCur, targetExplode, Math.min(1, dt * 6.5));

    // Smoothly interpolate cutaway plane X (cuts greenhouse right at X = 0.0 to expose 1-1 section)
    const targetCut = mode === 'cutaway' ? 0.0 : 42.0;
    cutXCur = lerp(cutXCur, targetCut, Math.min(1, dt * 6.5));
    const activeCut = cutXCur < 38.0;
    clipPlane.constant = cutXCur;
    for (const m of clipMats) {
      if (activeCut && m.clippingPlanes.length === 0) m.clippingPlanes = [clipPlane];
      else if (!activeCut && m.clippingPlanes.length > 0) m.clippingPlanes = [];
    }

    // Apply subsystem visibility & exploded offsets
    for (const [id, grp] of Object.entries(groups)) {
      grp.visible = visibleSubs[id] !== false;
      const ev = EXPLODE_VEC[id];
      grp.position.set(ev[0] * explodeCur, ev[1] * explodeCur, ev[2] * explodeCur);
    }

    // Subtle emissive highlight when a user hovers or isolates a subsystem
    matSteel.emissive.setHex(highlightSub === 'trusses' ? 0x441c08 : 0x000000);
    matEPS.emissive.setHex(highlightSub === 'walls' || mode === 'cutaway' ? 0x332200 : 0x000000);
    matPVC.emissive.setHex(highlightSub === 'opRoom' ? 0x102544 : 0x000000);

    updateBlanketGeometry(phys.blanketOpen);
    updateVent(phys.ventOpen, timeSec);
    syncAnchors();
  }

  // Initial pose
  updateBlanketGeometry(1.0);
  updateVent(0.0, 0.0);

  return {root, groups, ANCHORS, update};
}
