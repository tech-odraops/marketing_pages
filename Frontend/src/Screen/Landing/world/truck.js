import * as THREE from "three";
import { Builder, COLORS as C, paint } from "./kit";

const WHEEL_R = 0.53;
export const BED_Y = 1.36;
/** Bundle position on the trailer, measured from the kingpin. */
export const LOAD_X = -4.3;

function wheelGeometry() {
  const b = new Builder();
  b.tube(WHEEL_R, 0.36, 0, 0, 0, "z", C.black, 28);
  b.tube(0.34, 0.38, 0, 0, 0, "z", C.light, 24);
  b.tube(0.27, 0.4, 0, 0, 0, "z", C.grey, 24);
  b.tube(0.11, 0.46, 0, 0, 0, "z", C.graphite, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.tube(0.03, 0.43, Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0, "z", C.black, 6);
  }
  return b.geometry();
}

function cabShell() {
  // Side profile of a cab-over tractor, front facing +x.
  const s = new THREE.Shape();
  s.moveTo(1.75, 0.95);
  s.lineTo(4.02, 0.95);
  s.quadraticCurveTo(4.12, 0.95, 4.12, 1.1);
  s.lineTo(4.1, 1.95);
  s.lineTo(3.78, 3.05);
  s.quadraticCurveTo(3.7, 3.3, 3.45, 3.36);
  s.lineTo(2.3, 3.72);
  s.quadraticCurveTo(1.75, 3.78, 1.75, 3.4);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 2.26, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -1.13);
  return g;
}

export function createTruck() {
  const root = new THREE.Group();
  const trailer = new THREE.Group();
  const tractor = new THREE.Group();
  root.add(trailer, tractor);

  // Trailer: origin at the kingpin, body runs towards -x.
  const t = new Builder();
  t.box(12.6, 0.16, 2.5, -5.2, BED_Y - 0.08, 0, C.light);
  t.box(12.6, 0.12, 2.54, -5.2, BED_Y - 0.2, 0, C.graphite);
  [-0.5, 0.5].forEach((z) => t.box(12.2, 0.36, 0.14, -5.2, BED_Y - 0.42, z, C.graphite));
  t.box(0.14, 1.5, 2.5, 1.05, BED_Y + 0.7, 0, C.graphite);
  for (let i = 0; i < 5; i++) t.box(0.18, 1.5, 0.08, 1.12, BED_Y + 0.7, -1 + i * 0.5, C.grey);
  for (let i = 0; i < 8; i++) {
    const x = 0.3 - i * 1.65;
    [-1.26, 1.26].forEach((z) => t.box(0.09, 0.26, 0.05, x, BED_Y - 0.12, z, C.grey));
  }
  // Landing legs, side guards, tail
  [-0.9, 0.9].forEach((z) => t.box(0.14, 0.85, 0.14, -2.3, 0.75, z, C.grey));
  [-1.2, 1.2].forEach((z) => {
    t.box(3.6, 0.09, 0.05, -4.9, 0.95, z, C.grey);
    t.box(3.6, 0.09, 0.05, -4.9, 0.68, z, C.grey);
    [-3.2, -4.9, -6.6].forEach((x) => t.box(0.07, 0.5, 0.05, x, 0.9, z, C.grey));
    t.box(4.2, 0.06, 0.4, -9.1, 1.13, z * 0.88, C.black);
  });
  t.box(0.1, 0.24, 2.4, -11.5, 0.82, 0, C.black);
  [-0.95, 0.95].forEach((z) => t.box(0.06, 0.14, 0.36, -11.57, 0.84, z, C.orange));
  // Cement pallets riding at the tail
  [-10.35, -9.05].forEach((x) => {
    t.box(1.12, 0.12, 2.0, x, BED_Y + 0.06, 0, "#9b8466");
    for (let r = 0; r < 5; r++) {
      [-0.66, 0, 0.66].forEach((z) => t.box(1.08 - (r % 2) * 0.05, 0.19, 0.62, x, BED_Y + 0.23 + r * 0.2, z, r % 2 ? C.white : "#dedcd6", 0.06));
    }
  });
  // Timbers the steel bundle rests on
  [LOAD_X - 2.6, LOAD_X, LOAD_X + 2.6].forEach((x) => t.box(0.16, 0.12, 2.2, x, BED_Y + 0.06, 0, "#9b8466"));
  trailer.add(t.mesh());

  // Tractor: origin also at the kingpin, nose towards +x.
  const k = new Builder();
  k.add(cabShell(), C.graphite);
  [-0.42, 0.42].forEach((z) => k.box(5.0, 0.28, 0.14, 1.1, 0.88, z, C.black));
  k.tube(0.55, 0.12, 0, 1.08, 0, "y", C.black);
  k.box(0.12, 0.42, 2.44, 4.18, 0.72, 0, C.black, 0.04);
  k.box(1.6, 0.16, 2.44, 3.4, 0.56, 0, C.black);
  for (let i = 0; i < 5; i++) k.box(0.05, 0.07, 1.7, 4.2 - i * 0.004, 1.12 + i * 0.16, 0, C.grey);
  [-0.92, 0.92].forEach((z) => k.box(0.08, 0.2, 0.42, 4.22, 0.78, z, C.white, 0.03));
  [-1, 1].forEach((s) => {
    k.box(1.02, 0.86, 0.03, 3.05, 2.45, s * 1.225, "#0f1316");
    k.box(0.02, 1.7, 0.03, 2.48, 2.0, s * 1.23, C.black);
    k.box(0.28, 0.05, 0.05, 2.72, 1.75, s * 1.24, C.grey);
    k.box(0.16, 0.7, 0.24, 3.98, 2.5, s * 1.42, C.black, 0.05);
    k.bar([3.75, 2.95, s * 1.2], [3.98, 2.8, s * 1.42], 0.05, C.black);
    k.box(1.0, 0.56, 0.5, 1.15, 0.72, s * 0.96, C.grey, 0.08);
    k.box(0.95, 0.07, 0.5, 2.95, 1.12, s * 1.0, C.black);
    k.box(1.35, 0.06, 0.6, -0.1, 1.14, s * 0.95, C.black);
    k.box(0.5, 0.08, 0.3, 2.1, 0.62, s * 1.1, C.grey);
  });
  k.tube(0.07, 2.3, 1.55, 2.3, 0.9, "y", C.grey, 12);
  // Windscreen follows the rake of the cab
  const screen = new THREE.Matrix4().makeRotationZ(0.283).setPosition(3.98, 2.5, 0);
  k.add(new THREE.BoxGeometry(0.05, 1.02, 2.12), "#0f1316", screen);
  tractor.add(k.mesh());

  const geo = wheelGeometry();
  const wheels = [];
  const addWheels = (group, xs) => xs.forEach((x) => [-1.04, 1.04].forEach((z) => {
    const w = new THREE.Mesh(geo, paint);
    w.position.set(x, WHEEL_R, z);
    w.castShadow = true;
    group.add(w);
    wheels.push(w);
  }));
  addWheels(trailer, [-7.8, -9.1, -10.4]);
  addWheels(tractor, [-0.1, 2.95]);

  const kingpin = new THREE.Vector3();
  const axle = new THREE.Vector3();
  const nose = new THREE.Vector3();
  const aim = (group, from, to) => {
    group.position.copy(kingpin);
    group.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x);
  };

  return {
    root,
    trailer,
    /** s is the kingpin's distance along the road. */
    drive(path, length, s) {
      const at = (d, v) => path.getPointAt(Math.min(1, Math.max(0, d / length)), v);
      at(s, kingpin);
      at(s - 9.1, axle);
      at(s + 2.95, nose);
      aim(trailer, axle, kingpin);
      aim(tractor, kingpin, nose);
      wheels.forEach((w) => { w.rotation.z = -s / WHEEL_R; });
    },
  };
}
