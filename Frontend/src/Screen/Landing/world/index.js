import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { BUNDLE, COLORS as C, clamp, lerp, ramp, steelBundle } from "./kit";
import { BED_Y, LOAD_X, createTruck } from "./truck";
import { STACK_X, createYard } from "./yard";
import { createSketch, pencilLines } from "./sketch";
import { CUT_Z, DROP, SITE, createSite } from "./site";

/** Length of the film, in screens of scroll. */
export const END = 10.6;

const SITE_AT = new THREE.Vector3(150, 0, -26);
const YARD_CUT = 6;
const LOADED_AT = 14; // kingpin position while the truck is being loaded
const ROAD_START = -60;

function road() {
  const v = (x, z) => new THREE.Vector3(x, 0, z);
  const path = new THREE.CurvePath();
  path.add(new THREE.LineCurve3(v(ROAD_START, 0), v(72, 0)));
  path.add(new THREE.CubicBezierCurve3(v(72, 0), v(97, 0), v(87, SITE_AT.z), v(112, SITE_AT.z)));
  path.add(new THREE.LineCurve3(v(112, SITE_AT.z), v(260, SITE_AT.z)));
  path.arcLengthDivisions = 600;
  path.curves.forEach((c) => { c.arcLengthDivisions = 400; });
  return path;
}

function ribbon(path, width, from, to, steps, y, material) {
  const pos = [];
  const index = [];
  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const u = lerp(from, to, i / steps);
    path.getPointAt(u, p);
    path.getTangentAt(u, d);
    pos.push(p.x - d.z * width / 2, y, p.z + d.x * width / 2, p.x + d.z * width / 2, y, p.z - d.x * width / 2);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(y), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}

/** Lettering that stands behind the road, tall enough for the truck to drive past. */
function lettering(text, height, font) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const size = 300;
  ctx.font = `${font.replace("SIZE", `${size}px`)}`;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  canvas.width = w;
  canvas.height = 250;
  ctx.font = `${font.replace("SIZE", `${size}px`)}`;
  ctx.textBaseline = "alphabetic";
  // Hatched inside, then outlined twice by an unsteady hand
  ctx.fillText(text, 10, 232);
  ctx.globalCompositeOperation = "source-in";
  ctx.strokeStyle = C.pencil;
  ctx.fillStyle = "rgba(0, 0, 0, 0)";
  const strokes = new Path2D();
  for (let i = -20; i < w / 9 + 40; i++) {
    const x = i * 9 + Math.sin(i * 7.1) * 2.4;
    strokes.moveTo(x, 250);
    strokes.lineTo(x + 170 + Math.sin(i * 3.3) * 8, 0);
  }
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1.8;
  ctx.stroke(strokes);
  ctx.globalCompositeOperation = "source-over";
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.75;
  ctx.strokeText(text, 10, 232);
  ctx.globalAlpha = 0.35;
  ctx.strokeText(text, 12.5, 230);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(height * (w / 250), height),
    new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }),
  );
  m.geometry.translate((height * (w / 250)) / 2, height / 2, 0);
  return m;
}

/**
 * Camera stops. The point (x, z) on the ground sits at (fx, fy) of the frame,
 * vh metres fit the frame's height and at least vw metres fit its width.
 * "truck" stops follow the lorry; mfx and mfy replace fx and fy on tall screens.
 */
const STOPS = [
  { t: 0, x: 2.5, z: 0, vh: 27.5, vw: 25, pitch: 3, yaw: 0, fx: 0.5, fy: 0.6, mfx: 0.8, mfy: 0.52 },
  { t: 0.6, x: 1.5, z: 0, vh: 26, vw: 24, pitch: 3, yaw: 0, fx: 0.5, fy: 0.6, mfx: 0.76, mfy: 0.52 },
  { t: 1.3, x: 3, z: 0, vh: 25.5, vw: 23, pitch: 4, yaw: 0, fx: 0.5, fy: 0.62, mfx: 0.5, mfy: 0.52 },
  { t: 2.2, x: 8, z: 0, vh: 24.5, vw: 23, pitch: 4, yaw: 0, fx: 0.46, fy: 0.6, mfx: 0.5, mfy: 0.52 },
  { t: 2.6, truck: -3, vh: 18, vw: 21, pitch: 3, yaw: 0, fx: 0.36, fy: 0.56, mfx: 0.48, mfy: 0.5 },
  { t: 3.35, truck: -3, vh: 18, vw: 21, pitch: 3, yaw: 0, fx: 0.4, fy: 0.56, mfx: 0.48, mfy: 0.5 },
  { t: 3.85, truck: 0, vh: 42, vw: 30, pitch: 89.4, yaw: 0, fx: 0.5, fy: 0.5, mfx: 0.5, mfy: 0.5 },
  { t: 4.9, truck: 0, vh: 46, vw: 30, pitch: 89.4, yaw: 0, fx: 0.5, fy: 0.5, mfx: 0.5, mfy: 0.5 },
  { t: 5.4, site: -2, vh: 28, vw: 30, pitch: 6, yaw: 0, fx: 0.55, fy: 0.6, mfx: 0.42, mfy: 0.52 },
  { t: 6.1, site: 2, vh: 29, vw: 33, pitch: 6, yaw: -5, fx: 0.55, fy: 0.62, mfx: 0.44, mfy: 0.52 },
  { t: 6.9, site: 4, vh: 36, vw: 36, pitch: 6, yaw: -10, fx: 0.55, fy: 0.64, mfx: 0.44, mfy: 0.54 },
  { t: 8.3, site: 8, vh: 52, vw: 40, pitch: 7, yaw: -4, fx: 0.55, fy: 0.68, mfx: 0.46, mfy: 0.56 },
  { t: 9.3, site: 10, vh: 42, vw: 34, pitch: 6, yaw: 10, fx: 0.55, fy: 0.64, mfx: 0.5, mfy: 0.56 },
  { t: END, site: 12, vh: 41, vw: 37, pitch: 5, yaw: 20, fx: 0.5, fy: 0.62, mfx: 0.48, mfy: 0.56 },
];

export function createWorld(canvas, { font, still }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const overlay = new THREE.Scene(); // drawn straight onto the finished page
  scene.background = new THREE.Color("#ffffff");
  const sketch = createSketch(renderer);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.45;
  room.dispose();
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight("#ffffff", "#c9c4ba", 0.75);
  const sun = new THREE.DirectionalLight("#fff4e4", 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 170;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 4;
  scene.add(hemi, sun, sun.target);

  const camera = new THREE.PerspectiveCamera(16, 1, 5, 900);

  // Ground: only shadows are drawn, so the studio floor and the sky are one tone
  const floorMat = new THREE.ShadowMaterial({ opacity: 0.62 });
  const floor = (zFront) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(700, 160).rotateX(-Math.PI / 2), floorMat);
    m.position.set(100, 0, zFront - 80);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // The earth below, seen where the ground is cut: blank paper under a hatched ground line
  const earthMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const earthPart = (g) => g.setAttribute("part", new THREE.Float32BufferAttribute([0.05, 0.05, 0.05, 0.05], 1));
  const earth = (z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1200, 160), earthMat);
    m.position.set(100, -80, z);
    earthPart(m.geometry);
    scene.add(m);
    return m;
  };
  const soil = (z, from, to) => {
    const points = [];
    for (let i = 0, x = from; x < to; i++, x += 0.34) {
      if (i % 9 > 6) continue;
      const deep = 0.45 + 0.4 * Math.abs(Math.sin(i * 2.7));
      points.push([x, 0, z + 0.05], [x - deep, -deep, z + 0.05]);
    }
    const m = pencilLines(points, 0.5);
    overlay.add(m);
    return m;
  };
  const yardGround = [floor(YARD_CUT), earth(YARD_CUT), soil(YARD_CUT, -70, 110)];
  const siteGround = [floor(SITE_AT.z + CUT_Z), earth(SITE_AT.z + CUT_Z), soil(SITE_AT.z + CUT_Z, 90, 240)];

  const path = road();
  const length = path.getLength();
  const asphalt = new THREE.MeshStandardMaterial({ color: "#a4a6a9", roughness: 0.95, side: THREE.DoubleSide });
  const line = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false, side: THREE.DoubleSide });
  scene.add(ribbon(path, 7.4, 0, 1, 500, 0.03, asphalt));
  for (let d = 84; d < length - 90; d += 7) scene.add(ribbon(path, 0.2, d / length, (d + 3) / length, 6, 0.05, line));

  const words = lettering("On the road", 9.5, font);
  words.position.set(38, 0.3, -9);
  overlay.add(words);

  const yard = createYard();
  const truck = createTruck();
  const site = createSite();
  site.root.position.copy(SITE_AT);
  const bundle = steelBundle();
  scene.add(yard.root, truck.root, site.root, bundle);
  site.plan.position.copy(SITE_AT);
  overlay.add(site.plan);
  sketch.prepare(scene);

  const s0 = LOADED_AT - ROAD_START;
  const curve = path.curves[1].getLength();
  const s1 = (72 - ROAD_START) + curve + (SITE_AT.x + DROP.x - LOAD_X - 112);
  const loadX = LOADED_AT + LOAD_X;
  const deckLoadY = BED_Y + 0.12;
  const stackLoadY = 0.2 + 2 * 1.0;

  // Pull away, cruise, brake
  const drive = (t) => {
    const a = 2.3;
    const b = SITE.arrive;
    const k = clamp((t - a) / (b - a));
    const e = 0.16;
    const v = 1 / (1 - e);
    if (k < e) return (v * k * k) / (2 * e);
    if (k > 1 - e) return 1 - (v * (1 - k) * (1 - k)) / (2 * e);
    return v * (k - e / 2);
  };
  const distance = (t) => lerp(s0, s1, drive(t));

  const local = new THREE.Vector3();
  const target = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const truckAt = new THREE.Vector3();
  let width = 1;
  let height = 1;

  function stopTarget(stop, out) {
    if (stop.truck !== undefined) return out.set(truckAt.x + stop.truck, 0, truckAt.z);
    if (stop.site !== undefined) return out.set(SITE_AT.x + stop.site, 0, SITE_AT.z + CUT_Z);
    return out.set(stop.x, 0, stop.z);
  }

  function aim(t) {
    let i = 0;
    while (i < STOPS.length - 2 && t >= STOPS[i + 1].t) i++;
    const a = STOPS[i];
    const b = STOPS[i + 1];
    const k = ramp(t, a.t, b.t);
    stopTarget(a, target).lerp(stopTarget(b, focus), k);
    const mix = (key) => lerp(a[key], b[key], k);
    const aspect = width / height;
    const tall = aspect < 0.9;
    const vh = Math.max(mix("vh"), mix("vw") / aspect);
    const pitch = THREE.MathUtils.degToRad(mix("pitch"));
    const yaw = THREE.MathUtils.degToRad(mix("yaw"));
    const dist = vh / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.position.set(
      target.x + dist * Math.cos(pitch) * Math.sin(yaw),
      dist * Math.sin(pitch),
      target.z + dist * Math.cos(pitch) * Math.cos(yaw),
    );
    camera.lookAt(target);
    camera.near = Math.max(5, dist - 120);
    camera.far = dist + 260;
    const fx = mix(tall ? "mfx" : "fx");
    const fy = mix(tall ? "mfy" : "fy");
    camera.setViewOffset(width, height, (0.5 - fx) * width, (0.5 - fy) * height, width, height);
    return vh;
  }

  return {
    resize(w, h) {
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75));
      renderer.setSize(w, h, false);
      sketch.resize(w, h);
      camera.aspect = w / h;
    },

    /** Draw the film at beat t, with the page drawn from 0 (blank) to 1. Returns where the tracked load is on screen. */
    render(t, drawn = 1) {
      const s = distance(t);
      path.getPointAt(s / length, truckAt);
      truck.drive(path, length, s);
      truck.root.updateMatrixWorld(true);

      // Yard crane
      const down = ramp(t, 0.05, 0.75);
      const up = ramp(t, 0.95, 1.4);
      const over = ramp(t, 1.3, 1.8);
      const land = ramp(t, 1.72, 2.08);
      const away = ramp(t, 2.12, 2.4);
      const x = lerp(STACK_X, loadX, over);
      let y = lerp(5.4, stackLoadY + BUNDLE.height, down);
      y = lerp(y, 7.2, up);
      y = lerp(y, deckLoadY + BUNDLE.height, land);
      y = lerp(y, 7.4, away);
      yard.lift(x, y);

      bundle.visible = true;
      bundle.rotation.y = 0;
      if (t < 0.95) bundle.position.set(STACK_X, stackLoadY, 0);
      else if (t < 2.1) bundle.position.set(x, y - BUNDLE.height, 0);
      else {
        truck.trailer.localToWorld(bundle.position.set(LOAD_X, deckLoadY, 0));
        bundle.rotation.y = truck.trailer.rotation.y;
      }
      const bed = { x: DROP.x, y: deckLoadY, z: DROP.z };
      site.update(t, bundle, bed, still);

      const atYard = t < 4.2;
      yard.root.visible = t < 4;
      words.visible = t < 3.82;
      words.material.opacity = 1 - ramp(t, 3.55, 3.8);
      // Seen from above the cut faces are edge-on: fold them away instead of leaving a sliver
      const fold = atYard ? 1 - ramp(t, 3.74, 3.85) : ramp(t, 4.9, 5);
      [[yardGround, atYard], [siteGround, !atYard]].forEach(([[shade, cut, strokes], on]) => {
        shade.visible = on;
        cut.visible = on && fold > 0;
        cut.scale.y = Math.max(0.001, fold);
        cut.userData.outline = clamp(fold * 4 - 3);
        cut.position.y = -80 * cut.scale.y;
        strokes.visible = cut.visible;
        strokes.scale.y = cut.scale.y;
      });
      site.root.visible = t > 3.6;
      site.plan.visible = t > 5.45;
      // The lorry leaves once it is unloaded
      const gone = ramp(t, 6.95, 7.7);
      truck.root.position.x = gone * 95;
      truck.root.visible = gone < 1;

      const vh = aim(t);
      const reach = clamp(vh * 0.95, 22, 48);
      const cam = sun.shadow.camera;
      if (Math.abs(cam.right - reach) > 0.5) {
        cam.left = -reach;
        cam.right = reach;
        cam.top = reach;
        cam.bottom = -reach;
        cam.updateProjectionMatrix();
      }
      sun.target.position.set(target.x, 6, target.z - 4);
      sun.position.set(target.x - 34, 66, target.z + 40);
      sketch.render(scene, overlay, camera, vh, drawn);

      local.copy(bundle.position);
      local.y += BUNDLE.height;
      local.project(camera);
      return { x: (local.x * 0.5 + 0.5) * width, y: (-local.y * 0.5 + 0.5) * height, visible: bundle.visible };
    },

    dispose() {
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      words.material.map.dispose();
      overlay.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      sketch.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
