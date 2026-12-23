import * as THREE from "three";
import { COLORS, clamp } from "./kit";

/** Layer for things that carry colour but no pencil line, such as glass. */
export const NO_LINES = 1;

const NOISE = /* glsl */ `
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }`;

/**
 * First pass: what the pencil needs to know about each pixel.
 * shape = normal (rg), part number (b), how dark it must be before a hatch stroke lands here (a).
 * finish = how far the shading (r) and the outline (g) have been drawn.
 * The hatching is laid on each object's own surface, so it travels with the object.
 */
const surface = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  side: THREE.DoubleSide,
  uniforms: { density: { value: 1 }, shade: { value: 1 }, outline: { value: 1 } },
  vertexShader: /* glsl */ `
    in float part;
    out vec3 vAt; out vec3 vFace; out vec3 vNormal; flat out float vPart;
    void main() {
      mat4 m = modelMatrix;
      vPart = part;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
        vPart = fract(part + float(gl_InstanceID) * 0.381966);
      #endif
      vAt = position * vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
      vFace = normal;
      vNormal = mat3(m) * normal;
      gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    in vec3 vAt; in vec3 vFace; in vec3 vNormal; flat in float vPart;
    uniform float density, shade, outline;
    layout(location = 0) out vec4 shape;
    layout(location = 1) out vec4 finish;
    ${NOISE}
    float strokes(vec2 p, float f) {
      float along = (p.x - p.y) * 0.7071 * f;
      float across = (p.x + p.y) * 0.7071 * f + (noise(vec2(along * 0.07, across_seed(p, f))) - 0.5) * 0.7;
      float r = hash(floor(across));
      return abs(fract(across) - 0.5) * 1.05 + (r - 0.5) * 0.2 + (noise(vec2(along * 0.11 + r * 40.0, r * 9.0)) - 0.5) * 0.36;
    }
    float hatch(vec2 p, float f) {
      float one = 0.2 + strokes(p, f) * 0.75;
      float two = 0.62 + strokes(vec2(p.x * 0.92, -p.y * 1.25) + 7.3, f) * 0.75;
      return min(one, two);
    }
    void main() {
      vec3 a = abs(vFace);
      vec2 p = a.z > max(a.x, a.y) ? vAt.xy : a.x > a.y ? vAt.zy : vAt.xz * vec2(1.0, 0.8);
      float level = log2(density);
      float f = exp2(floor(level));
      float h = mix(hatch(p, f), hatch(p, f * 2.0), smoothstep(0.75, 1.0, fract(level)));
      vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
      shape = vec4(n.xy * 0.5 + 0.5, vPart, clamp(h, 0.0, 1.0));
      finish = vec4(shade, outline, n.z * 0.5 + 0.5, 1.0);
    }`.replace("across_seed(p, f)", "floor((p.x + p.y) * 0.7071 * f * 0.2)"),
});

const screenPass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms,
  vertexShader: "out vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader,
  depthFunc: THREE.AlwaysDepth,
});

/** Second pass: outlines where shape changes, hatching where the light falls away. */
const inkPass = () => screenPass({
  shape: { value: null }, finish: { value: null }, depth: { value: null }, light: { value: null },
  pixel: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 100 },
}, /* glsl */ `
  in vec2 at; out vec4 result;
  uniform sampler2D shape, finish, depth, light;
  uniform vec2 pixel; uniform float near, far;
  void main() {
    vec4 s = texture(shape, at);
    vec4 fin = texture(finish, at);
    float z = texture(depth, at).r;
    float metres = near * far / (far - z * (far - near));
    float perMetre = near * far / ((far - near) * metres * metres);
    float bend = 0.0, turn = 0.0, seam = 0.0, solid = s.b, outline = fin.g;
    vec3 n = vec3(s.rg, fin.b) * 2.0 - 1.0;
    for (int i = 0; i < 2; i++) {
      vec2 o = i == 0 ? vec2(pixel.x, 0.0) : vec2(0.0, pixel.y);
      vec4 a = texture(shape, at + o), b = texture(shape, at - o);
      vec4 fa = texture(finish, at + o), fb = texture(finish, at - o);
      // Depth is straight across any flat face, so only real steps and folds show up here
      bend = max(bend, abs(texture(depth, at + o).r + texture(depth, at - o).r - 2.0 * z));
      turn = max(turn, max(distance(n, vec3(a.rg, fa.b) * 2.0 - 1.0), distance(n, vec3(b.rg, fb.b) * 2.0 - 1.0)));
      seam = max(seam, max(abs(a.b - s.b), abs(b.b - s.b)));
      solid = max(solid, max(a.b, b.b));
      outline = min(outline, min(fa.g, fb.g));
    }
    float line = max(smoothstep(0.12, 0.5, bend / perMetre), smoothstep(0.35, 0.8, turn) * 0.72);
    line = max(line, step(0.004, seam) * 0.5) * step(0.01, solid) * outline;

    vec3 c = texture(light, at).rgb;
    float top = max(c.r, max(c.g, c.b));
    float warm = smoothstep(0.35, 0.8, (top - c.b) / max(top, 0.001)) * step(c.b, c.r);
    float bright = pow(clamp(dot(c, vec3(0.3, 0.59, 0.11)), 0.0, 1.0), 0.4545);
    float dark = clamp((0.93 - bright) * 1.12, 0.0, 0.86);
    dark = mix(dark, clamp((0.62 - top) * 1.1, 0.0, 0.6), warm);
    dark = mix(dark, 0.0, 1.0 - fin.r);
    // Strokes over a soft smudge of graphite
    float tone = max(smoothstep(s.a - 0.12, s.a + 0.12, dark) * smoothstep(0.02, 0.12, dark) * (0.34 + dark * 0.46), dark * dark * 0.62 * step(0.01, s.b));
    result = vec4(line, tone, warm * fin.r, top);
  }`);

/** Last pass: put it on paper, with an unsteady hand and an orange wash. */
const paperPass = () => screenPass({
  ink: { value: null }, depth: { value: null }, size: { value: new THREE.Vector2() },
  drawn: { value: 1 }, paper: { value: new THREE.Color() }, pencil: { value: new THREE.Color() },
  wash: { value: new THREE.Color() },
}, /* glsl */ `
  in vec2 at; out vec4 result;
  uniform sampler2D ink, depth; uniform vec2 size; uniform float drawn;
  uniform vec3 paper, pencil, wash;
  ${NOISE}
  vec2 hand(vec2 p, float seed) {
    return vec2(noise(p * 0.022 + seed), noise(p * 0.022 + seed + 31.0)) - 0.5;
  }
  void main() {
    vec2 p = at * size;
    vec4 first = texture(ink, at + hand(p, 0.0) * 1.7 / size);
    vec4 second = texture(ink, at + (hand(p, 60.0) * 4.6) / size);
    vec4 spread = texture(ink, at + (hand(p * 1.6, 90.0) * 6.0) / size);
    float grain = noise(p * 0.9) * 0.6 + noise(p * 0.37) * 0.4;
    float pressure = 0.72 + 0.4 * noise(p * 0.03 + 12.0);
    // The page is drawn from left to right: lines first, then shading, then colour
    float sweep = at.x * 0.45 + noise(p * 0.012) * 0.2;
    float lines = smoothstep(sweep, sweep + 0.12, drawn * 1.0);
    float shading = smoothstep(sweep + 0.2, sweep + 0.4, drawn * 1.05);

    float line = max(first.r, second.r * 0.42) * pressure * lines;
    float tone = first.g * (0.62 + 0.5 * grain) * shading;
    float pool = 0.1 + 0.75 * noise(p * vec2(0.011, 0.03) + 4.0) + 0.25 * noise(p * 0.07) + 0.15 * grain;
    float amount = spread.b * shading;
    vec3 colour = mix(mix(paper, wash, 0.58), wash, smoothstep(0.2, 0.72, pool));
    colour *= mix(0.72, 1.0, smoothstep(0.1, 0.62, spread.a));
    vec3 page = mix(paper, colour, amount);
    page = mix(page, pencil, clamp(tone, 0.0, 0.9) * mix(1.0, 0.7, amount));
    page = mix(page, pencil, clamp(line, 0.0, 1.0) * 0.95);
    result = vec4(page, 1.0);
    gl_FragDepth = texture(depth, at).r;
  }`);

/** Draws a lit scene as a pencil sketch with one wash of colour. */
export function createSketch(renderer) {
  const material = surface();
  const ink = inkPass();
  const paper = paperPass();
  // The page colours are given as they appear on screen
  [["paper", COLORS.sky], ["pencil", COLORS.pencil], ["wash", COLORS.orange]].forEach(([name, value]) =>
    paper.uniforms[name].value.setStyle(value, THREE.LinearSRGBColorSpace));

  const lit = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const shapes = new THREE.WebGLRenderTarget(1, 1, {
    count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  const inked = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ink);
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera();
  const blank = new THREE.Color(0.5, 1, 0);
  const pass = (mat, target) => {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quad, flat);
  };

  let cssHeight = 1;
  renderer.autoClear = false;
  renderer.shadowMap.autoUpdate = false;

  ink.uniforms.shape.value = shapes.textures[0];
  ink.uniforms.finish.value = shapes.textures[1];
  ink.uniforms.depth.value = shapes.depthTexture;
  ink.uniforms.light.value = lit.texture;
  paper.uniforms.ink.value = inked.texture;
  paper.uniforms.depth.value = shapes.depthTexture;

  function finishOf(_, __, ___, ____, used) {
    if (used !== material) return;
    material.uniforms.shade.value = this.userData.shade ?? 1;
    material.uniforms.outline.value = this.userData.outline ?? 1;
    material.uniformsNeedUpdate = true;
  }

  return {
    /** Lets every mesh say how far it has been drawn: userData.shade and userData.outline, 0 to 1. */
    prepare(scene) {
      scene.traverse((o) => { if (o.isMesh) o.onBeforeRender = finishOf; });
    },

    resize(w, h) {
      cssHeight = h;
      // Outlines are found on a finer grid than the screen, which keeps them smooth
      const fine = clamp(Math.sqrt(4e6 / (w * h)), 1, 2);
      const fw = Math.round(w * fine);
      const fh = Math.round(h * fine);
      lit.setSize(w, h);
      shapes.setSize(fw, fh);
      inked.setSize(fw, fh);
      ink.uniforms.pixel.value.set(1 / fw, 1 / fh);
      paper.uniforms.size.value.set(w, h);
    },

    /** metres: how much of the scene fits the height. drawn: 0 blank page, 1 finished. */
    render(scene, overlay, camera, metres, drawn) {
      renderer.shadowMap.needsUpdate = true;
      camera.layers.enable(NO_LINES);
      renderer.setRenderTarget(lit);
      renderer.clear();
      renderer.render(scene, camera);

      camera.layers.disable(NO_LINES);
      const { background } = scene;
      scene.background = null;
      scene.overrideMaterial = material;
      material.uniforms.density.value = cssHeight / metres / 4.2;
      renderer.setRenderTarget(shapes);
      renderer.setClearColor(blank, 1);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      scene.background = background;

      ink.uniforms.near.value = camera.near;
      ink.uniforms.far.value = camera.far;
      pass(ink, inked);
      paper.uniforms.drawn.value = drawn;
      renderer.setRenderTarget(null);
      renderer.clear();
      pass(paper, null);
      if (drawn > 0.6) renderer.render(overlay, camera);
    },

    dispose() {
      [material, ink, paper, lit, shapes, shapes.depthTexture, inked, quad.geometry].forEach((x) => x.dispose());
    },
  };
}

/** Thin pencil lines given as pairs of points, for construction lines and the ground. */
export function pencilLines(points, opacity) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({
    color: COLORS.pencil, transparent: true, opacity, depthWrite: false, toneMapped: false,
  }));
}
