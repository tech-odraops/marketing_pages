import * as THREE from "three";
import { Builder, COLORS as C, matte, paint, ramp, settle } from "./kit";

/*
 * The site crew. Every pose is a function of the scroll position, so people
 * work as the visitor scrolls and run backwards when they scroll back.
 * A figure stands on y = 0, faces +z and is 1.8 m tall.
 */
const HIP = 0.86;
const THIGH = 0.4;
const SHOULDER = 0.54; // above the hip
const UPPER = 0.3;
const STRIDE = 1.5; // metres per full step cycle
const SKIN = "#8a5f45";
const WOOD = "#b08d62";

const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

function torso() {
  const b = new Builder();
  b.box(0.42, 0.18, 0.26, 0, 0, 0, C.graphite, 0.05);
  b.box(0.48, 0.56, 0.29, 0, 0.33, 0, C.orange, 0.09);
  b.box(0.49, 0.07, 0.3, 0, 0.2, 0, C.white, 0.02);
  [-0.14, 0.14].forEach((x) => b.box(0.06, 0.4, 0.3, x, 0.4, 0, C.white, 0.02));
  b.tube(0.065, 0.12, 0, 0.64, 0, "y", SKIN, 10);
  b.add(new THREE.SphereGeometry(0.14, 14, 10), SKIN, at(0, 0.77, 0));
  b.add(new THREE.SphereGeometry(0.175, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.white, at(0, 0.8, 0));
  b.box(0.3, 0.025, 0.2, 0, 0.81, 0.13, C.white, 0.01);
  return b.geometry();
}
const thigh = () => new Builder().box(0.18, THIGH + 0.06, 0.2, 0, -THIGH / 2, 0, C.graphite, 0.05).geometry();
const shin = () => new Builder()
  .box(0.16, 0.38, 0.17, 0, -0.17, 0, C.graphite, 0.04)
  .box(0.17, 0.12, 0.3, 0, -0.4, 0.05, C.black, 0.03).geometry();
const upperArm = () => new Builder().box(0.13, UPPER + 0.06, 0.15, 0, -UPPER / 2, 0, C.orange, 0.05).geometry();
const foreArm = () => new Builder()
  .box(0.11, 0.26, 0.12, 0, -0.11, 0, C.graphite, 0.04)
  .box(0.1, 0.11, 0.12, 0, -0.28, 0, SKIN, 0.04).geometry();

/** Tools: "hand" ones follow the right hand, "body" ones the torso, "feet" ones the ground. */
const TOOLS = {
  hammer: ["hand", () => new Builder()
    .bar([0, -0.28, -0.05], [0, -0.28, 0.42], 0.04, WOOD)
    .box(0.09, 0.24, 0.1, 0, -0.28, 0.42, C.black).geometry()],
  shovel: ["hand", () => new Builder()
    .bar([0, -0.3, -0.45], [0, -0.3, 0.75], 0.045, WOOD)
    .box(0.27, 0.05, 0.36, 0, -0.32, 0.9, C.grey).geometry()],
  tablet: ["body", () => new Builder().box(0.34, 0.03, 0.25, 0, 0.3, 0.42, C.black, 0.01).geometry()],
  plank: ["body", () => new Builder().box(0.16, 0.07, 3.1, -0.3, 0.66, 0.1, WOOD).geometry()],
  barrow: ["feet", () => {
    const b = new Builder();
    [-0.3, 0.3].forEach((x) => {
      b.bar([x, 0.78, 0.36], [x * 0.5, 0.3, 1.75], 0.05, C.graphite);
      b.bar([x, 0.62, 0.8], [x, 0.18, 0.9], 0.05, C.graphite);
    });
    b.box(0.7, 0.3, 0.85, 0, 0.72, 1.15, C.grey, 0.05);
    b.box(0.58, 0.16, 0.7, 0, 0.9, 1.15, "#a3917a", 0.07);
    b.tube(0.23, 0.1, 0, 0.23, 1.72, "x", C.black, 18);
    return b.geometry();
  }],
};

const REST = { thigh: [0, 0], knee: [0, 0], arm: [0.04, 0.04], elbow: [-0.15, -0.15], lean: 0, twist: 0, drop: 0 };

function stride(distance) {
  const p = (distance / STRIDE) * Math.PI * 2;
  const s = Math.sin(p);
  const c = Math.cos(p);
  return {
    ...REST,
    thigh: [-0.5 * s, 0.5 * s],
    knee: [0.12 + 0.75 * Math.max(0, c), 0.12 + 0.75 * Math.max(0, -c)],
    arm: [0.5 * s, -0.5 * s],
    elbow: [-0.45, -0.45],
    lean: 0.06,
    drop: 0.035 * Math.abs(s),
  };
}

/** p runs at about one cycle per unit. Angles in radians, [left, right]; negative swings forward. */
const POSES = {
  idle: () => REST,
  walk: (p, d) => stride(d),
  barrow: (p, d) => ({ ...stride(d), arm: [-0.12, -0.12], elbow: [-0.5, -0.5], lean: 0.16 }),
  plank: (p, d) => ({ ...stride(d), arm: [stride(d).arm[0], -0.55], elbow: [-0.45, -2.1] }),
  tablet: (p, d) => ({ ...stride(d), arm: [-0.45, -0.45 + 0.08 * Math.sin(p * 9)], elbow: [-1.1, -1.1], lean: 0.08 }),
  hammer: (p) => {
    // Slow lift, fast blow
    const u = p - Math.floor(p);
    const up = u < 0.7 ? Math.sin((u / 0.7) * Math.PI / 2) : Math.cos(((u - 0.7) / 0.3) * Math.PI / 2);
    return { ...REST, thigh: [-0.35, 0.12], knee: [0.45, 0.2], drop: 0.05, arm: [-0.75, -0.55 - 1.7 * up], elbow: [-0.5, -0.35 - 0.7 * up], lean: 0.38 - 0.2 * up };
  },
  shovel: (p) => {
    const dig = 0.5 + 0.5 * Math.cos(p * Math.PI * 2);
    const side = Math.sin(p * Math.PI * 2);
    return {
      ...REST, thigh: [-0.5 * dig - 0.1, 0.15], knee: [0.7 * dig + 0.15, 0.25], drop: 0.1 * dig,
      arm: [-0.85, -0.45], elbow: [-0.25, -0.55], lean: 0.2 + 0.5 * dig, twist: 0.15 + 0.75 * Math.max(0, side),
    };
  },
  signal: (p) => ({ ...REST, arm: [-2.75 + 0.2 * Math.sin(p * Math.PI * 2), -0.25], elbow: [-0.55 + 0.5 * Math.sin(p * Math.PI * 2), -2.2], lean: -0.1 }),
  guide: (p) => {
    const s = Math.sin(p * Math.PI * 2);
    return { ...REST, thigh: [-0.25, 0.2], knee: [0.3, 0.1], arm: [-1.7 - 0.35 * s, -1.5 + 0.35 * s], elbow: [-0.3, -0.3], lean: 0.1 + 0.06 * s };
  },
  hold: (p) => ({ ...REST, arm: [-0.8, -0.8], elbow: [-0.5, -0.5], lean: 0.3 + 0.05 * Math.sin(p * Math.PI * 2), thigh: [-0.2, 0.15], knee: [0.3, 0.1] }),
  weld: (p) => ({ ...REST, thigh: [-1.5, -0.35], knee: [1.55, 1.75], drop: 0.42, arm: [-0.9, -1 + 0.1 * Math.sin(p * 11)], elbow: [-0.5, -0.45], lean: 0.35 }),
};

const RIGHT = Math.PI / 2;
const LEFT = -Math.PI / 2;
const DONE = 9.15; // the site is handed over: tools down

/** Ground crew. "to" makes someone walk between x and to; pace is metres, or cycles, per screen of scroll. */
const GROUND = [
  { x: 1.5, z: 2.5, to: 14.2, job: "barrow", pace: 11 },
  { x: 16.6, z: 2.7, face: RIGHT, job: "shovel", pace: 4 },
  { x: 21.7, z: 2.7, face: RIGHT, job: "hammer", pace: 7 },
  { x: 24.1, z: 2.7, face: LEFT, job: "hold", pace: 3 },
  { x: -16, z: 3.3, to: -6.6, job: "plank", pace: 9 },
  { x: -5.2, z: 2.6, face: -2.5, job: "signal", pace: 4 },
  { x: -7.4, z: -4.6, face: LEFT, job: "guide", pace: 3 },
  { x: -17.2, z: -4.6, face: RIGHT, job: "guide", pace: 3.4 },
  { x: 27, z: -4.7, to: 35, job: "tablet", pace: 5 },
  { x: 28, z: 2.6, to: 38, job: "walk", pace: 8 },
].map((w, i) => ({ ...w, y: 0, from: 5.75 + i * 0.04 }));

/** Two people on each new deck. */
const DECKS = [
  [{ x: 3.2, face: RIGHT, job: "weld" }, { x: 17.5, to: 22.5, job: "walk", pace: 7 }],
  [{ x: 20.6, face: LEFT, job: "hammer", pace: 7 }, { x: 5, face: LEFT, job: "guide", pace: 3 }],
  [{ x: 2.6, to: 8, job: "plank", pace: 7 }, { x: 21.4, face: RIGHT, job: "weld" }],
  [{ x: 4.4, face: LEFT, job: "hammer", pace: 6.5 }, { x: 17, to: 22, job: "tablet", pace: 5 }],
  [{ x: 21, face: LEFT, job: "weld" }, { x: 3, to: 8, job: "walk", pace: 7 }],
];

export function createCrew({ deckTop, deckReady }) {
  const root = new THREE.Group();
  const people = [...GROUND];
  DECKS.forEach((pair, k) => pair.forEach((w, i) => people.push({ pace: 4, z: -2.9 - i * 0.5, ...w, y: deckTop(k), from: deckReady(k) + i * 0.05 })));
  const n = people.length;

  const pool = (geometry, count) => {
    const m = new THREE.InstancedMesh(geometry, paint, count);
    m.castShadow = true;
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const parts = {
    torso: pool(torso(), n), thigh: pool(thigh(), n * 2), shin: pool(shin(), n * 2), upper: pool(upperArm(), n * 2), fore: pool(foreArm(), n * 2),
  };
  const tools = {};
  Object.entries(TOOLS).forEach(([name, [grip, make]]) => {
    const users = people.filter((w) => w.job === name);
    users.forEach((w, i) => { w.tool = { name, grip, i }; });
    tools[name] = pool(make(), users.length);
  });
  const welders = people.filter((w) => w.job === "weld");
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: "#fff3cf", toneMapped: false }), welders.length,
  );
  sparks.frustumCulled = false;
  root.add(sparks);

  // What they work on: a sand heap and a trestle with a board
  const p = new Builder();
  p.add(new THREE.ConeGeometry(1.05, 0.85, 18), "#b7a386", at(18.6, 0.42, 2.7));
  p.box(1.5, 0.09, 0.7, 22.9, 0.86, 2.7, WOOD);
  [22.4, 23.4].forEach((x) => [-1, 1].forEach((s) => p.bar([x, 0.84, 2.7 + s * 0.1], [x, 0, 2.7 + s * 0.36], 0.07, C.graphite)));
  const props = p.mesh(matte);
  root.add(props);

  const base = new THREE.Matrix4();
  const body = new THREE.Matrix4();
  const limb = new THREE.Matrix4();
  const end = new THREE.Matrix4();
  const step = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  /** out = parent, moved to (x, y, z), then swung about x */
  const joint = (out, parent, x, y, z, swing) => out.multiplyMatrices(parent, step.makeRotationX(swing).setPosition(x, y, z));

  return {
    root,
    update(t) {
      root.visible = t > 5.7;
      if (!root.visible) return;
      const setUp = settle(t, 5.75, 5.95) - settle(t, DONE, DONE + 0.15);
      props.scale.y = Math.max(0.001, setUp);
      props.visible = setUp > 0;

      let spark = 0;
      people.forEach((w, i) => {
        const time = t - w.from;
        const walks = w.to !== undefined;
        const done = t > DONE;
        let x = w.x;
        let face = w.face ?? 0;
        let distance = 0;
        if (walks) {
          // Walk to the far end, turn, walk back
          const length = w.to - w.x;
          distance = Math.max(0, time) * w.pace;
          const lap = distance % (length * 2);
          x = w.x + (lap < length ? lap : length * 2 - lap);
          const back = length * 2;
          let around = ramp(lap, length - 0.5, length + 0.5) + ramp(lap, back - 0.5, back + 0.5);
          if (distance > back && lap < 0.5) around = 1 + ramp(lap + back, back - 0.5, back + 0.5);
          face = RIGHT + Math.PI * around;
        }
        const job = done ? (walks ? "walk" : "idle") : w.job;
        const pose = POSES[job](time * w.pace, distance);
        const scale = 1.12 * settle(time, 0, 0.15);

        base.compose(pos.set(x, w.y, w.z), turn.setFromAxisAngle(up, face), size.setScalar(Math.max(0.0001, scale)));
        body.multiplyMatrices(base, step.makeRotationX(pose.lean).setPosition(0, HIP - pose.drop, 0));
        if (pose.twist) body.multiply(step.makeRotationY(pose.twist));
        parts.torso.setMatrixAt(i, body);
        for (let side = 0; side < 2; side++) {
          const s = side ? -1 : 1; // facing +z, the right hand is on -x
          const j = i * 2 + side;
          joint(limb, base, s * 0.11, HIP - pose.drop, 0, pose.thigh[side]);
          parts.thigh.setMatrixAt(j, limb);
          joint(end, limb, 0, -THIGH, 0, pose.knee[side]);
          parts.shin.setMatrixAt(j, end);
          joint(limb, body, s * 0.31, SHOULDER, 0, pose.arm[side]);
          parts.upper.setMatrixAt(j, limb);
          joint(end, limb, 0, -UPPER, 0, pose.elbow[side]);
          parts.fore.setMatrixAt(j, end);
        }
        if (w.tool) {
          const parent = { hand: end, body, feet: base }[w.tool.grip];
          limb.copy(parent);
          if (done) limb.scale(size.setScalar(0.0001));
          tools[w.tool.name].setMatrixAt(w.tool.i, limb);
        }
        if (w.job === "weld") {
          // Arc flicker: a fixed pattern along the scroll
          const f = Math.abs(Math.sin(Math.floor(t * 90) * 12.9898 + i) * 43758.5453) % 1;
          limb.multiplyMatrices(base, at(-0.2, 0.62, 0.85));
          limb.scale(size.setScalar(done || f < 0.35 ? 0.0001 : 0.5 + f));
          sparks.setMatrixAt(spark++, limb);
        }
      });
      [...Object.values(parts), ...Object.values(tools), sparks].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    },
  };
}
