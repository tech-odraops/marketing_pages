import * as THREE from "three";
import { Builder, COLORS as C, hookBlock, lattice, matte, ropes, steelBundle } from "./kit";

export const STACK_X = -7.5;
const BEAM_Y = 11;

export function createYard() {
  const root = new THREE.Group();

  // Gantry crane spanning the stock and the loading lane
  const g = new Builder();
  const x0 = -15;
  const x1 = 21;
  const z = 4.2;
  [-1.1, 1.1].forEach((dz) => {
    g.box(x1 - x0 + 3, 1.1, 0.5, (x0 + x1) / 2, BEAM_Y + 0.9, dz, C.graphite);
    g.box(x1 - x0 + 3, 0.1, 0.8, (x0 + x1) / 2, BEAM_Y + 1.5, dz, C.black);
    for (let x = x0; x <= x1; x += 2) g.box(0.08, 0.9, 0.62, x, BEAM_Y + 0.9, dz, C.black);
  });
  [x0, x1].forEach((x) => {
    [-1, 1].forEach((s) => {
      g.bar([x - 1.4, 0.7, s * z], [x, BEAM_Y + 0.6, s * 1.3], 0.46, C.graphite);
      g.bar([x + 1.4, 0.7, s * z], [x, BEAM_Y + 0.6, s * 1.3], 0.46, C.graphite);
      g.box(4.2, 0.5, 0.6, x, 0.62, s * z, C.graphite, 0.05);
      g.tube(0.34, 0.3, x - 1.5, 0.34, s * z, "z", C.black);
      g.tube(0.34, 0.3, x + 1.5, 0.34, s * z, "z", C.black);
      g.box(1.9, 0.18, 0.2, x, 4.6, s * 3.05, C.graphite);
    });
    g.box(0.4, 0.4, 3, x, BEAM_Y + 0.9, 0, C.graphite);
  });
  // Operator cabin
  g.box(1.7, 1.8, 1.7, x1 - 2.6, BEAM_Y - 0.7, 1.4, C.graphite, 0.08);
  g.box(1.74, 0.9, 1.3, x1 - 2.6, BEAM_Y - 0.6, 1.4, "#0f1316");
  g.box(1.3, 0.9, 1.74, x1 - 2.6, BEAM_Y - 0.6, 1.4, "#0f1316");
  root.add(g.mesh());

  const tr = new Builder();
  tr.box(2.6, 0.5, 3, 0, 0, 0, C.graphite, 0.05);
  tr.box(1.3, 0.8, 1.2, 0, 0.6, 0, C.orange, 0.08);
  tr.tube(0.32, 1.8, 0.9, 0.5, 0, "z", C.grey);
  const trolley = tr.mesh();
  trolley.position.y = BEAM_Y + 1.8;
  const rope = ropes();
  const hook = hookBlock();
  root.add(trolley, rope, hook);

  // Stock: more steel, brick, cement, pipe, rebar
  for (let i = 0; i < 2; i++) {
    const s = steelBundle();
    s.position.set(STACK_X, 0.2 + i * 1.0, 0);
    root.add(s);
  }
  const m = new Builder();
  for (let i = 0; i < 3; i++) [-2.6, 2.6].forEach((dx) => m.box(0.16, 0.16, 2.3, STACK_X + dx, 0.1 + i * 1.0, 0, "#9b8466"));
  const pallet = (x, zz, rows, color, alt) => {
    m.box(1.3, 0.14, 1.3, x, 0.07, zz, "#9b8466");
    for (let r = 0; r < rows; r++) for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) {
      m.box(0.235, 0.2, 0.405, x - 0.5 + a * 0.25, 0.25 + r * 0.215, zz - 0.42 + b * 0.42, (a + b + r) % 3 ? color : alt);
    }
  };
  pallet(0, 0.6, 5, "#a8644a", "#965740");
  pallet(1.6, 0.6, 4, "#a8644a", "#965740");
  pallet(0.8, -1.4, 7, "#a8644a", "#965740");
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) {
    m.tube(0.24, 5, -14 + 9.4 + 0, 0.24 + r * 0.42, -4.4 + (i + r / 2) * 0.48, "x", r % 2 ? C.light : C.grey, 14);
  }
  // Rebar coils
  [[18.2, 0.4], [19.2, -1.2]].forEach(([x, zz]) => {
    m.add(new THREE.TorusGeometry(0.62, 0.24, 10, 28), C.graphite, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.24, zz));
    m.add(new THREE.TorusGeometry(0.62, 0.24, 10, 28), C.black, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.7, zz));
  });
  root.add(m.mesh(matte));

  // Boundary fence far behind, for depth
  const f = new Builder();
  lattice(f, "x", -40, -17, 0.9, 1.8, C.light, 0.06);
  const fence = f.mesh();
  fence.position.set(0, 1, -9);
  fence.castShadow = false;
  root.add(fence);

  return {
    root,
    /** Put the hook at (x, y): y is the top of whatever it carries. */
    lift(x, y) {
      trolley.position.x = x;
      hook.position.set(x, y, 0);
      rope.position.set(x, BEAM_Y + 1.6, 0);
      rope.scale.y = BEAM_Y + 1.6 - (y + 2.6);
    },
  };
}
