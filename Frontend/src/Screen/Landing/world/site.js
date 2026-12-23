import * as THREE from "three";
import {
  BUNDLE, Builder, COLORS as C, clamp, hookBlock, iBeam, lattice, lerp, matte, paint, ramp, ropes, settle, steelBundle,
} from "./kit";
import { createCrew } from "./crew";
import { NO_LINES, pencilLines } from "./sketch";

export const FLOORS = 6;
const FLOOR_H = 3.4;
const BASE_Y = 0.3;
const MAST = { x: -4.2, z: -9, top: 32 };
export const DROP = { x: -12, z: 0 };
export const CUT_Z = 4.3;

/** Beats, in screens of scroll. The first bundle comes off the truck, the rest from stock on site. */
export const SITE = { arrive: 5.35, dig: 5.4, firstLift: 6.1, cycle: 0.38, facade: 8.0, leave: 9.35, dusk: 9.45 };
const liftStart = (k) => (k === 0 ? SITE.firstLift : SITE.firstLift + 0.72 + (k - 1) * SITE.cycle);
const liftLength = (k) => (k === 0 ? 0.72 : SITE.cycle);
export const floorStart = (k) => liftStart(k) + liftLength(k) * 0.7;

function towerCrane() {
  const root = new THREE.Group();
  const m = new Builder();
  lattice(m, "y", 0, MAST.top, 0.8, 2, C.graphite, 0.17);
  m.box(4.4, 0.7, 4.4, 0, 0.35, 0, C.concrete);
  root.add(m.mesh());

  const jib = new THREE.Group();
  jib.position.y = MAST.top;
  const j = new Builder();
  j.tube(1.15, 0.7, 0, 0.2, 0, "y", C.black);
  j.box(1.9, 1.5, 1.8, 0, 1.2, 0, C.graphite, 0.06);
  lattice(j, "x", 1, 27, 0.55, 1.6, C.graphite, 0.13);
  lattice(j, "x", -10, -1, 0.55, 1.6, C.graphite, 0.13);
  j.box(2.4, 2.4, 1.5, -9, -0.7, 0, C.concrete, 0.05);
  j.box(1.7, 1.1, 1.2, -6, 1, 0, C.orange, 0.06);
  // A-frame and tie bars
  j.bar([-0.7, 1.8, 0], [0, 7, 0], 0.26, C.graphite);
  j.bar([0.8, 1.8, 0], [0, 7, 0], 0.26, C.graphite);
  j.bar([0, 7, 0], [11, 0.6, 0], 0.09, C.graphite);
  j.bar([0, 7, 0], [21, 0.6, 0], 0.09, C.graphite);
  j.bar([0, 7, 0], [-8.8, 0.6, 0], 0.09, C.graphite);
  // Operator cabin
  j.box(1.6, 1.8, 1.4, 1.2, -0.7, 1.35, C.graphite, 0.08);
  j.box(1.1, 0.95, 1.44, 1.48, -0.55, 1.35, "#0f1316");
  jib.add(j.mesh());
  const t = new Builder();
  t.box(1.3, 0.3, 1.3, 0, -0.72, 0, C.orange);
  const trolley = t.mesh();
  jib.add(trolley);
  root.add(jib);

  const rope = ropes();
  const hook = hookBlock();
  root.add(rope, hook);
  return { root, jib, trolley, rope, hook };
}

function tree() {
  const b = new Builder();
  b.tube(0.09, 2.2, 0, 1.1, 0, "y", "#5b4d40", 8);
  [[0, 3.1, 0, 1.15], [0.6, 2.6, 0.2, 0.8], [-0.6, 2.7, -0.1, 0.85], [0.1, 2.5, 0.6, 0.75], [0, 3.9, 0, 0.75]].forEach(([x, y, z, r]) =>
    b.add(new THREE.IcosahedronGeometry(r, 1), C.green, new THREE.Matrix4().makeTranslation(x, y, z)));
  return b.geometry();
}

export function createSite() {
  const root = new THREE.Group();
  const crane = towerCrane();
  crane.root.position.set(MAST.x, 0, MAST.z);
  root.add(crane.root);

  // Stock on site: one bundle per remaining floor
  const stock = [];
  for (let k = 1; k < FLOORS; k++) {
    const s = steelBundle();
    const i = FLOORS - 1 - k; // the last one placed is the first one lifted
    s.position.set(DROP.x - 0.4, 0.15 + (i % 3) * 0.95, i < 3 ? -5.4 : -7.9);
    root.add(s);
    stock[k] = { mesh: s, home: s.position.clone() };
  }

  // Foundation: piles and ground beam, drawn in the cut face of the earth
  const piles = [];
  const p = new Builder();
  p.tube(0.42, 7.2, 0, -3.6, 0, "y", C.grey, 20);
  const pileGeo = p.geometry();
  const pileMat = matte.clone();
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(pileGeo, pileMat);
    m.position.set(i * 6, 0, CUT_Z);
    root.add(m);
    piles.push(m);
  }
  const cap = new Builder();
  for (let i = 0; i < 5; i++) cap.box(1.9, 0.9, 1, i * 6, -0.45, 0, C.concrete);
  cap.box(25, 0.45, 0.8, 12, -0.23, 0, C.concrete);
  const caps = cap.mesh(pileMat);
  caps.position.z = CUT_Z;
  root.add(caps);

  const slabGeo = (h) => new Builder().box(25.6, h, 14.8, 0, 0, 0, C.concrete).geometry();
  const ground = new THREE.Mesh(slabGeo(BASE_Y), matte);
  ground.position.set(12, BASE_Y / 2, -9);
  ground.receiveShadow = true;
  root.add(ground);

  // One storey of frame, reused for every floor
  const cols = new Builder();
  const XS = [0, 6, 12, 18, 24];
  const ZS = [-2.4, -9, -15.6];
  XS.forEach((x) => ZS.forEach((z) => {
    cols.box(0.34, FLOOR_H, 0.06, x, FLOOR_H / 2, z - 0.16, C.orange);
    cols.box(0.34, FLOOR_H, 0.06, x, FLOOR_H / 2, z + 0.16, C.orange);
    cols.box(0.06, FLOOR_H, 0.3, x, FLOOR_H / 2, z, C.orange);
  }));
  const colGeo = cols.geometry();
  const beams = new Builder();
  ZS.forEach((z) => iBeam(beams, 24, 12, FLOOR_H - 0.45, z, C.orange, 1.1));
  XS.forEach((x) => beams.box(0.2, 0.36, 13.2, x, FLOOR_H - 0.45, -9, C.orange));
  const beamGeo = beams.geometry();
  const deckGeo = slabGeo(0.26);
  const coreGeo = new Builder().box(5.2, FLOOR_H, 4.4, 0, FLOOR_H / 2, 0, "#a5a29b").geometry();

  const floors = [];
  for (let k = 0; k < FLOORS; k++) {
    const g = new THREE.Group();
    g.position.y = BASE_Y + k * FLOOR_H;
    const mk = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const columns = mk(colGeo, paint);
    const beam = mk(beamGeo, paint);
    const deck = mk(deckGeo, matte);
    deck.position.set(12, FLOOR_H - 0.13, -9);
    const core = mk(coreGeo, matte);
    core.position.set(12, 0, -9.6);
    root.add(g);
    floors.push({ g, columns, beam, deck, core });
  }

  // Facade panels
  const slots = [];
  const FRONT = 17;
  const SIDE = 10;
  for (let k = 0; k < FLOORS; k++) {
    for (let i = 0; i < FRONT; i++) {
      const x = -0.8 + (i + 0.5) * (25.6 / FRONT);
      slots.push({ k, x, z: -1.55, ry: 0, w: 25.6 / FRONT, d: i / FRONT });
      slots.push({ k, x, z: -16.45, ry: Math.PI, w: 25.6 / FRONT, d: i / FRONT });
    }
    for (let i = 0; i < SIDE; i++) {
      const z = -16.4 + (i + 0.5) * (14.8 / SIDE);
      slots.push({ k, x: -0.85, z, ry: -Math.PI / 2, w: 14.8 / SIDE, d: 1 - i / SIDE });
      slots.push({ k, x: 24.85, z, ry: Math.PI / 2, w: 14.8 / SIDE, d: 1 - i / SIDE });
    }
  }
  const PANEL_H = FLOOR_H - 0.3;
  const fr = new Builder();
  fr.box(0.09, PANEL_H, 0.22, -0.47, 0, 0.02, C.graphite);
  fr.box(1, 0.09, 0.14, 0, -PANEL_H / 2 + 0.05, 0, C.graphite);
  fr.box(1, 0.09, 0.14, 0, PANEL_H / 2 - 0.05, 0, C.graphite);
  fr.box(1, 0.05, 0.1, 0, -PANEL_H / 2 + 0.95, 0, C.graphite);
  const frames = new THREE.InstancedMesh(fr.geometry(), paint, slots.length);
  frames.castShadow = true;
  const glassMat = new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.08, metalness: 0.55, transparent: true, opacity: 0.5, envMapIntensity: 1.5 });
  const glass = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, PANEL_H), glassMat, slots.length);
  glass.layers.set(NO_LINES);
  const roomMat = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
  const rooms = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, PANEL_H), roomMat, slots.length);
  [frames, glass, rooms].forEach((m) => { m.frustumCulled = false; root.add(m); });
  // Fixed pattern of lit rooms, so the building looks the same on every visit
  const unlit = new THREE.Color("#a3a8ac");
  const roomDay = new THREE.Color("#b4b9bd");
  const roomNight = slots.map((s, i) => {
    const r = Math.abs(Math.sin((Math.floor(i / 4) + 1) * 12.9898 + s.k * 78.233) * 43758.5453) % 1;
    return s.k === 0 || r > 0.42 ? new THREE.Color(C.lamp).multiplyScalar(0.72 + r * 0.28) : unlit;
  });
  const tint = new THREE.Color();
  let lit = -1;
  const light = (night) => {
    if (night === lit) return;
    lit = night;
    slots.forEach((s, i) => rooms.setColorAt(i, tint.copy(roomDay).multiplyScalar(0.86 + ((i * 7) % 5) * 0.05).lerp(roomNight[i], night)));
    rooms.instanceColor.needsUpdate = true;
  };

  const roof = new Builder();
  [[12, -1.5, 25.9, 0.3], [12, -16.5, 25.9, 0.3]].forEach(([x, z, w, d]) => roof.box(w, 0.9, d, x, 0.45, z, C.light));
  [-0.85, 24.85].forEach((x) => roof.box(0.3, 0.9, 15, x, 0.45, -9, C.light));
  roof.box(6, 2.1, 5, 12, 1.05, -9.6, C.light);
  [4, 7, 18].forEach((x) => roof.box(2, 1.1, 1.8, x, 0.55, -10, C.grey, 0.06));
  const roofMesh = roof.mesh(matte);
  roofMesh.position.y = BASE_Y + FLOORS * FLOOR_H;
  root.add(roofMesh);

  const door = new Builder();
  door.box(6.2, 0.22, 2.8, 12, 3.1, -0.3, C.orange);
  [9.3, 14.7].forEach((x) => door.box(0.16, 3.1, 0.16, x, 1.55, 0.9, C.graphite));
  const canopy = door.mesh();
  root.add(canopy);

  const crew = createCrew({
    deckTop: (k) => BASE_Y + (k + 1) * FLOOR_H,
    deckReady: (k) => floorStart(k) + (k === 0 ? 0.34 : 0.26),
  });
  root.add(crew.root);
  const TREES = [[-8, -4, 1.05], [-12.5, -7, 1.3], [-17, -3.6, 1], [29, -3, 1.2], [33, -6.4, 1.4], [37.5, -3.4, 1.05]];
  const trees = new THREE.InstancedMesh(tree(), matte, TREES.length);
  trees.castShadow = true;
  trees.frustumCulled = false;
  root.add(trees);

  // The planned building in light pencil, with lines that overshoot the corners
  const planned = [];
  const TOP_Y = BASE_Y + FLOORS * FLOOR_H;
  const [X0, X1, Z0, Z1] = [-0.8, 24.8, -1.6, -16.4];
  [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]].forEach(([x, z]) => planned.push([x, 0, z], [x, TOP_Y + 1.6, z]));
  for (let k = 1; k <= FLOORS; k++) {
    const y = BASE_Y + k * FLOOR_H;
    const over = 0.6 + (k * 0.37) % 0.9;
    [Z0, Z1].forEach((z) => planned.push([X0 - over, y, z], [X1 + over, y, z]));
    [X0, X1].forEach((x) => planned.push([x, y, Z0 + over], [x, y, Z1 - over]));
  }
  XS.slice(1, -1).forEach((x) => planned.push([x, 0, Z0], [x, TOP_Y + 0.7, Z0]));
  // Dimension lines: floor heights at the side, bays along the top
  const side = X1 + 3.4;
  const above = TOP_Y + 2.6;
  planned.push([side, BASE_Y, Z0], [side, TOP_Y, Z0], [X0, above, Z0], [X1, above, Z0]);
  for (let k = 0; k <= FLOORS; k++) {
    const y = BASE_Y + k * FLOOR_H;
    planned.push([side - 0.35, y - 0.35, Z0], [side + 0.35, y + 0.35, Z0], [X1 + 1.6, y, Z0], [side + 0.6, y, Z0]);
  }
  [X0, ...XS.slice(1, -1), X1].forEach((x) =>
    planned.push([x - 0.35, above - 0.35, Z0], [x + 0.35, above + 0.35, Z0], [x, TOP_Y + 1.8, Z0], [x, above + 0.6, Z0]));
  const plan = pencilLines(planned, 0.3);

  const polar = (x, z) => ({ a: Math.atan2(z - MAST.z, x - MAST.x), r: Math.hypot(x - MAST.x, z - MAST.z) });
  const o = new THREE.Object3D();
  const goal = polar(12, -6.6);
  const TOP = 27.4;
  let facadeKey = -1;

  function swing(from, liftY, k, u) {
    // Lift, slew across, lower, then come back empty
    const deckY = BASE_Y + k * FLOOR_H + 0.1;
    const across = ramp(u, 0.2, 0.52);
    const back = ramp(u, 0.78, 1);
    const travel = across - back;
    const high = Math.min(TOP - 2, Math.max(deckY + 4.5, 9));
    let y = lerp(liftY, high, ramp(u, 0, 0.28));
    y = lerp(y, deckY, ramp(u, 0.48, 0.7));
    y = lerp(y, high, ramp(u, 0.76, 0.86));
    return { a: lerp(from.a, goal.a, travel), r: lerp(from.r, goal.r, travel), y };
  }

  return {
    root,
    plan,
    /** bundle: the tracked load; returns true while the crane has it. */
    update(t, bundle, truckLoad, still) {
      piles.forEach((m, i) => { m.scale.y = Math.max(0.001, settle(t, SITE.dig + i * 0.07, SITE.dig + 0.28 + i * 0.07)); });
      // Once poured they fade to a faint outline, so the text over them stays readable
      const faint = ramp(t, 5.85, 6.05);
      [...piles, caps].forEach((m) => {
        m.userData.shade = 1 - faint;
        m.userData.outline = lerp(1, 0.09, faint);
      });
      plan.geometry.setDrawRange(0, 2 * Math.round((planned.length / 2) * clamp((t - 5.45) / 0.55)));
      plan.material.opacity = 0.34 * (1 - ramp(t, 9.5, 10));
      caps.scale.y = Math.max(0.001, settle(t, SITE.dig + 0.4, SITE.dig + 0.62));
      ground.scale.set(Math.max(0.001, settle(t, SITE.dig + 0.38, SITE.dig + 0.72)), 1, 1);
      // Flattened parts would still leave a pencil line
      [...piles, caps].forEach((m) => { m.visible = m.scale.y > 0.002; });
      ground.visible = ground.scale.x > 0.002;

      // Which lift are we in?
      let k = -1;
      for (let i = 0; i < FLOORS; i++) if (t >= liftStart(i)) k = i;
      const u = k < 0 ? 0 : Math.min(1, (t - liftStart(k)) / liftLength(k));
      const homeOf = (i) => (i === 0 ? truckLoad : stock[Math.min(i, FLOORS - 1)].home);
      let pos;
      if (k < 0) {
        const down = ramp(t, SITE.arrive, SITE.firstLift - 0.05);
        const d = polar(DROP.x, DROP.z);
        pos = { ...d, a: lerp(d.a + 2.5, d.a, down), y: lerp(20, truckLoad.y + BUNDLE.height, down) };
      } else {
        const home = homeOf(k);
        const from = polar(home.x, home.z);
        pos = swing(from, home.y + BUNDLE.height, k, u);
        if (k < FLOORS - 1 && u > 0.78) {
          // Return to where the next bundle waits
          const next = homeOf(k + 1);
          const n = polar(next.x, next.z);
          const b = ramp(u, 0.78, 1);
          pos.a = lerp(goal.a, n.a, b);
          pos.r = lerp(goal.r, n.r, b);
          pos.y = lerp(pos.y, next.y + BUNDLE.height, ramp(u, 0.86, 1));
        } else if (k === FLOORS - 1 && u > 0.78) {
          pos.a = lerp(goal.a, -2.2, ramp(u, 0.78, 1)); // parked to the rear
          pos.y = TOP - 2;
        }
      }
      const cx = Math.cos(pos.a) * pos.r;
      const cz = Math.sin(pos.a) * pos.r;
      crane.jib.rotation.y = -pos.a;
      crane.trolley.position.x = pos.r;
      crane.hook.position.set(cx, pos.y, cz);
      crane.rope.position.set(cx, MAST.top - 0.8, cz);
      crane.rope.scale.y = Math.max(0.1, MAST.top - 0.8 - pos.y - 2.6);
      crane.root.position.y = -46 * ramp(t, SITE.leave, SITE.leave + 0.6);
      crane.root.visible = t < SITE.leave + 0.6;

      const carried = k >= 0 && u < 0.76;
      const world = { x: MAST.x + cx, y: pos.y - BUNDLE.height, z: MAST.z + cz };
      for (let i = 1; i < FLOORS; i++) {
        const { mesh, home } = stock[i];
        mesh.visible = i > k || (i === k && carried);
        if (i === k && carried) mesh.position.set(world.x, world.y, world.z);
        else mesh.position.copy(home);
      }
      const holdsFirst = k === 0;
      if (holdsFirst) {
        bundle.visible = carried;
        bundle.position.set(world.x, world.y, world.z).add(root.position);
      } else if (k > 0) bundle.visible = false;

      floors.forEach((f, i) => {
        const s = floorStart(i);
        const len = i === 0 ? 0.34 : 0.26;
        f.g.visible = t > s;
        f.columns.scale.y = Math.max(0.001, settle(t, s, s + len * 0.55));
        f.core.scale.y = Math.max(0.001, settle(t, s, s + len * 0.9));
        const bk = settle(t, s + len * 0.35, s + len * 0.75);
        f.beam.visible = bk > 0;
        f.beam.scale.x = Math.max(0.001, bk);
        const dk = settle(t, s + len * 0.55, s + len);
        f.deck.visible = dk > 0;
        f.deck.scale.set(1, 1, Math.max(0.001, dk));
        // Drawn in outline first, shaded once it is standing
        [f.columns, f.core, f.beam, f.deck].forEach((m, j) => {
          const from = s + len * (0.3 + j * 0.12);
          m.userData.shade = ramp(t, from, from + len * 0.5);
        });
      });

      const fk = Math.min(SITE.leave, Math.max(SITE.facade - 0.01, t));
      if (fk !== facadeKey) {
        facadeKey = fk;
        slots.forEach((s, i) => {
          const start = SITE.facade + s.k * 0.17 + s.d * 0.2;
          const e = settle(t, start, start + 0.18);
          const out = still ? 0 : (1 - e) * 5;
          o.rotation.set(0, s.ry, 0);
          o.scale.set(s.w * (e > 0 ? 1 : 0), e > 0 ? lerp(0.3, 1, e) : 0, e > 0 ? 1 : 0);
          const y = BASE_Y + s.k * FLOOR_H + PANEL_H / 2 + 0.02;
          o.position.set(s.x + Math.sin(s.ry) * out, y, s.z + Math.cos(s.ry) * out);
          o.updateMatrix();
          frames.setMatrixAt(i, o.matrix);
          glass.setMatrixAt(i, o.matrix);
          o.position.set(s.x + Math.sin(s.ry) * (out - 0.35), y, s.z + Math.cos(s.ry) * (out - 0.35));
          if (e < 1) o.scale.set(0, 0, 0);
          o.updateMatrix();
          rooms.setMatrixAt(i, o.matrix);
        });
        frames.instanceMatrix.needsUpdate = true;
        glass.instanceMatrix.needsUpdate = true;
        rooms.instanceMatrix.needsUpdate = true;
      }
      const r = settle(t, 9.1, 9.35);
      roofMesh.visible = r > 0;
      roofMesh.scale.y = Math.max(0.001, r);
      canopy.visible = r > 0;
      canopy.scale.y = Math.max(0.001, r);

      crew.update(t);
      TREES.forEach(([x, z, s], i) => {
        const inn = settle(t, 9.2 + i * 0.05, 9.5 + i * 0.05);
        o.position.set(x, 0, z);
        o.rotation.set(0, i * 1.7, 0);
        o.scale.setScalar(Math.max(0.0001, inn) * s);
        o.updateMatrix();
        trees.setMatrixAt(i, o.matrix);
      });
      trees.instanceMatrix.needsUpdate = true;
      trees.visible = t > 9.2;

      const night = ramp(t, SITE.dusk, SITE.dusk + 0.6);
      light(night);
      glassMat.opacity = lerp(0.5, 0.12, night);
      return holdsFirst && carried;
    },
  };
}
