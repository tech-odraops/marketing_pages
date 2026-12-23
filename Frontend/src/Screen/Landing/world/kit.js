import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const COLORS = {
  sky: "#fbfbfa",
  pencil: "#26272a",
  graphite: "#5b5e63",
  black: "#2c2e31",
  grey: "#8f9194",
  light: "#d3d2ce",
  white: "#f3f2ee",
  concrete: "#b9b6af",
  orange: "#f4511e",
  glass: "#2c3a44",
  lamp: "#ff8a3c",
  green: "#66745a",
};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
/** 0 before a, 1 after b, eased in between. */
export const ramp = (t, a, b) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Like ramp, but settles gently: for parts that arrive and stop. */
export const settle = (t, a, b) => 1 - Math.pow(1 - clamp((t - a) / (b - a)), 3);

const Y = new THREE.Vector3(0, 1, 0);

/** Collects coloured primitives and merges them into one draw call. */
export class Builder {
  parts = [];
  count = 0;

  add(geometry, color, matrix) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    Object.keys(g.attributes).forEach((k) => k !== "position" && k !== "normal" && g.deleteAttribute(k));
    if (matrix) g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    // Neighbouring parts get different numbers, so a pencil line is drawn between them
    const part = 0.1 + 0.9 * ((this.count++ * 0.618034) % 1);
    g.setAttribute("part", new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, x, y, z, color, radius = 0) {
    const g = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, color, new THREE.Matrix4().makeTranslation(x, y, z));
  }

  /** A square bar from point a to point b. */
  bar(a, b, thickness, color) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from);
    const m = new THREE.Matrix4().compose(
      from.clone().add(to).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    return this.add(new THREE.BoxGeometry(thickness, dir.length(), thickness), color, m);
  }

  /** A cylinder whose axis runs along "x", "y" or "z". */
  tube(radius, length, x, y, z, axis, color, segments = 20) {
    const m = new THREE.Matrix4();
    if (axis === "x") m.makeRotationZ(Math.PI / 2);
    if (axis === "z") m.makeRotationX(Math.PI / 2);
    m.setPosition(x, y, z);
    return this.add(new THREE.CylinderGeometry(radius, radius, length, segments), color, m);
  }

  geometry() {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return merged;
  }

  mesh(material = paint) {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

/** Steel I-beam running along x. */
export function iBeam(builder, length, x, y, z, color, s = 1) {
  builder.box(length, 0.05 * s, 0.34 * s, x, y + 0.17 * s, z, color);
  builder.box(length, 0.05 * s, 0.34 * s, x, y - 0.17 * s, z, color);
  builder.box(length, 0.3 * s, 0.05 * s, x, y, z, color);
}

export const BUNDLE = { length: 7.6, height: 0.84 };

/** The orange bundle the whole story follows. Origin is its underside. */
export function steelBundle() {
  const b = new Builder();
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 5; i++) iBeam(b, BUNDLE.length, 0, 0.21 + row * 0.42, (i - 2) * 0.4, COLORS.orange);
  }
  [-2.6, 2.6].forEach((x) => {
    b.box(0.08, 0.9, 2.02, x, 0.42, 0, COLORS.black);
  });
  return b.mesh();
}

/** Hook block, spreader bar and slings. Origin is where the slings meet the load. */
export function hookBlock() {
  const b = new Builder();
  b.box(5.4, 0.2, 0.2, 0, 1.5, 0, COLORS.graphite);
  b.box(0.5, 0.7, 0.4, 0, 2.3, 0, COLORS.graphite, 0.06);
  b.box(0.52, 0.16, 0.42, 0, 2.3, 0, COLORS.orange);
  [-1, 1].forEach((s) => {
    b.bar([s * 2.6, 1.5, 0], [0, 2.1, 0], 0.05, COLORS.black);
    b.bar([s * 2.6, 0, 0.95], [s * 2.6, 1.45, 0], 0.04, COLORS.black);
    b.bar([s * 2.6, 0, -0.95], [s * 2.6, 1.45, 0], 0.04, COLORS.black);
  });
  return b.mesh();
}

/** Four falls of rope, scaled in y to reach the hook. */
export function ropes() {
  const b = new Builder();
  [[-0.18, -0.12], [0.18, -0.12], [-0.18, 0.12], [0.18, 0.12]].forEach(([x, z]) =>
    b.box(0.035, 1, 0.035, x, -0.5, z, COLORS.black));
  return b.mesh();
}

/** Square lattice between two heights or along x. */
export function lattice(builder, axis, from, to, half, step, color, thickness = 0.13) {
  const at = (s, a, b) => (axis === "y" ? [a, s, b] : [s, a, b]);
  const corners = [[-half, -half], [half, -half], [half, half], [-half, half]];
  corners.forEach(([a, b]) => builder.bar(at(from, a, b), at(to, a, b), thickness, color));
  const n = Math.round((to - from) / step);
  const d = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const s = from + i * d;
    corners.forEach(([a, b], k) => {
      const [c, e] = corners[(k + 1) % 4];
      builder.bar(at(s, a, b), at(s, c, e), thickness * 0.6, color);
      const flip = i % 2 === 0;
      builder.bar(at(s, flip ? a : c, flip ? b : e), at(s + d, flip ? c : a, flip ? e : b), thickness * 0.55, color);
    });
  }
}
