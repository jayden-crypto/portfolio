"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  LinearFilter,
  MathUtils,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
} from "three";
import { PALETTE } from "@/lib/altitude";
import { useFlight } from "@/lib/store";
import { activity } from "../activity";
import { sky } from "../skyState";
import { FluidSim, type FluidOptions } from "./fluid";

/**
 * The hero's liquid reveal. The portrait is drawn in WebGL exactly over the DOM <figure> (whose <img> stays
 * in the document for the LCP, the alt text and the no-WebGL fallback). Underneath is the "sensor view" of
 * the same photo — what a drone sees: a depth-shaded point cloud, iso-depth contours and Sobel edges. A
 * stable-fluids dye field, stirred by cursor velocity, is the mask between the two.
 *
 * Inputs are only two files: public/assets/me.jpg and me-depth.webp (from `npm run depth`). Sizes, aspect
 * and crop are read at runtime, so a new photo needs no code changes.
 */

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uPortrait;
  uniform sampler2D uDepth;
  uniform sampler2D uMask;
  uniform vec2 uSize;      // figure size, CSS px
  uniform vec2 uImg;       // image size, px
  uniform float uRadius;   // corner radius, CSS px
  uniform float uTime;
  uniform vec2 uPointer;   // 0..1 within the figure
  uniform vec3 uIndigo;
  uniform vec3 uOzone;
  uniform vec3 uPaper;
  varying vec2 vUv;

  // Same crop as the DOM: object-fit: cover; object-position: 50% 30%.
  vec2 cover(vec2 uv) {
    float ra = uSize.x / uSize.y, ia = uImg.x / uImg.y;
    vec2 s = ra > ia ? vec2(1.0, ia / ra) : vec2(ra / ia, 1.0);
    return uv * s + (1.0 - s) * vec2(0.5, 0.7);
  }

  float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  float sobel(vec2 uv) {
    vec2 t = 1.0 / uImg;
    float tl = lum(texture2D(uPortrait, uv + t * vec2(-1, 1)).rgb);
    float tc = lum(texture2D(uPortrait, uv + t * vec2(0, 1)).rgb);
    float tr = lum(texture2D(uPortrait, uv + t * vec2(1, 1)).rgb);
    float ml = lum(texture2D(uPortrait, uv + t * vec2(-1, 0)).rgb);
    float mr = lum(texture2D(uPortrait, uv + t * vec2(1, 0)).rgb);
    float bl = lum(texture2D(uPortrait, uv + t * vec2(-1, -1)).rgb);
    float bc = lum(texture2D(uPortrait, uv + t * vec2(0, -1)).rgb);
    float br = lum(texture2D(uPortrait, uv + t * vec2(1, -1)).rgb);
    float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    float gy = -bl - 2.0 * bc - br + tl + 2.0 * tc + tr;
    return length(vec2(gx, gy));
  }

  void main() {
    vec2 iuv = cover(vUv);

    // Human layer: the photo, graded the same as the DOM <img> (saturate .92, contrast 1.02).
    vec3 photo = texture2D(uPortrait, iuv).rgb;
    photo = mix(vec3(lum(photo)), photo, 0.92);
    photo = (photo - 0.5) * 1.02 + 0.5;

    // Machine layer. Depth parallax: near points shift with the pointer, so the cloud reads as 3D.
    float d0 = texture2D(uDepth, iuv).r;
    vec2 par = (uPointer - 0.5) * (d0 - 0.45) * 0.018;
    vec2 suv = iuv + par;
    float d = texture2D(uDepth, suv).r;

    // Point cloud on a screen-space grid: dot size and brightness follow depth (near = bright, large).
    float cell = 5.0;
    vec2 px = vUv * uSize;
    vec2 g = floor(px / cell);
    vec2 f = fract(px / cell) - 0.5;
    float dc = texture2D(uDepth, cover((g + 0.5) * cell / uSize) + par).r;
    float r = mix(0.1, 0.38, dc);
    float pts = smoothstep(r, r - 0.14, length(f)) * smoothstep(0.08, 0.35, dc);

    // Iso-depth contours, drifting slowly like a scanning lidar.
    float iso = abs(fract(d * 16.0 - uTime * 0.06) - 0.5);
    float contour = smoothstep(0.05, 0.0, iso) * smoothstep(0.25, 0.5, d);

    // Edge wireframe.
    float e = smoothstep(0.12, 0.45, sobel(suv)) * smoothstep(0.2, 0.5, d);

    // Sweep line.
    float sweep = exp(-pow((vUv.y - fract(uTime * 0.11)) * 60.0, 2.0));

    // Depth-shaded ground: far is deep indigo, near rises toward ozone, so the head reads as a form.
    vec3 bg = mix(uIndigo * 0.45, mix(uIndigo, uOzone, 0.6), smoothstep(0.15, 0.95, d));
    vec3 sensor = bg;
    sensor += pts * mix(uOzone, uPaper, smoothstep(0.45, 0.95, dc)) * 0.9;
    sensor += contour * mix(uOzone, uPaper, 0.35) * 0.8;
    sensor += e * uPaper * 0.75;
    sensor += sweep * uOzone * 0.35;

    // Mask: a noisy threshold on the dye, not a linear blend. Edges stay crisp like ink, and as the dye
    // dissipates the revealed patches crumble away instead of fading through grey.
    float dye = texture2D(uMask, vUv).r;
    float n = vnoise(vUv * uSize / 9.0 + uTime * 0.35) * 0.6 + vnoise(vUv * uSize / 3.5 - uTime * 0.2) * 0.4;
    float level = dye + (n - 0.5) * 0.14;
    float m = smoothstep(0.26, 0.31, level);
    float fringe = smoothstep(0.22, 0.26, level) * (1.0 - m);
    vec3 col = mix(photo, sensor, m) + uPaper * fringe * 0.35;

    // Rounded corners matching the figure's border-radius.
    vec2 p = (vUv - 0.5) * uSize;
    vec2 q = abs(p) - (uSize * 0.5 - uRadius);
    float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
    float alpha = clamp(0.5 - dist, 0.0, 1.0);

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

type Input = { x: number; y: number; t: number } | null;

export function HeroLayer({ fluid }: { fluid: FluidOptions }) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);

  const { scene, camera, mesh, material } = useMemo(() => {
    const scene = new Scene();
    const camera = new OrthographicCamera(0, 1, 1, 0, -1, 1);
    const material = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPortrait: { value: null as Texture | null },
        uDepth: { value: null as Texture | null },
        uMask: { value: null as Texture | null },
        uSize: { value: new Vector2(1, 1) },
        uImg: { value: new Vector2(1, 1) },
        uRadius: { value: 10 },
        uTime: sky.time,
        uPointer: { value: new Vector2(0.5, 0.5) },
        uIndigo: { value: new Color("#0A0605") }, // sensor-view ground: near-black, warm
        uOzone: { value: new Color(PALETTE.accent) }, // the machine sees in the accent colour
        uPaper: { value: new Color(PALETTE.paper) },
      },
    });
    const mesh = new Mesh(new PlaneGeometry(1, 1), material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { scene, camera, mesh, material };
  }, []);

  const state = useRef({
    figure: null as HTMLElement | null,
    sim: null as FluidSim | null,
    aspect: 0,
    ready: false,
    last: null as Input,
    pending: [] as { x: number; y: number; vx: number; vy: number }[],
    lastInput: -1e9,
    pointer: new Vector2(0.5, 0.5),
    ghost: new Vector2(0.5, 0.5),
    radius: 0,
    bornAt: -1,
    // Cached geometry: document-space top/left and size. Reading getBoundingClientRect() every frame
    // would force a full style + layout pass (the scroll engine rewrites :root variables each frame).
    geo: { top: 0, left: 0, width: 0, height: 0 },
  });

  // Textures: the same URLs as the DOM, so the photo comes from cache.
  useEffect(() => {
    const loader = new TextureLoader();
    let alive = true;
    // The exact file the DOM <img> picked from its srcset (already downloaded), so there's one fetch.
    const img = document.querySelector<HTMLImageElement>("#hero-portrait img");
    const photoUrl = img?.currentSrc || img?.src || "/assets/me-800.webp";
    Promise.all([loader.loadAsync(photoUrl), loader.loadAsync("/assets/me-depth.webp")]).then(([photo, depth]) => {
      if (!alive) return;
      photo.colorSpace = SRGBColorSpace;
      depth.colorSpace = NoColorSpace;
      for (const t of [photo, depth]) {
        t.minFilter = t.magFilter = LinearFilter;
        t.generateMipmaps = false;
      }
      const img = photo.image as { width: number; height: number };
      material.uniforms.uPortrait.value = photo;
      material.uniforms.uDepth.value = depth;
      material.uniforms.uImg.value.set(img.width, img.height);
      state.current.ready = true;
    });
    return () => {
      alive = false;
    };
  }, [material]);

  // Pointer / touch input on the DOM figure (the canvas itself never takes events).
  useEffect(() => {
    const fig = document.getElementById("hero-portrait");
    const s = state.current;
    s.figure = fig;
    if (!fig) return;
    const onMove = (e: PointerEvent) => {
      const r = fig.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = 1 - (e.clientY - r.top) / r.height;
      const t = e.timeStamp / 1000;
      s.pointer.set(x, y);
      if (s.last) {
        const dt = Math.max(1 / 240, t - s.last.t);
        s.pending.push({ x, y, vx: (x - s.last.x) / dt, vy: (y - s.last.y) / dt });
      }
      s.last = { x, y, t };
      s.lastInput = performance.now();
    };
    const onLeave = () => (s.last = null);
    const measure = () => {
      const r = fig.getBoundingClientRect();
      s.geo = { top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width, height: r.height };
      s.radius = parseFloat(getComputedStyle(fig).borderTopLeftRadius) || 0;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(fig);
    ro.observe(document.body);
    void document.fonts.ready.then(measure);
    fig.addEventListener("pointermove", onMove, { passive: true });
    fig.addEventListener("pointerdown", onMove, { passive: true });
    fig.addEventListener("pointerleave", onLeave);
    fig.addEventListener("pointercancel", onLeave);
    return () => {
      ro.disconnect();
      fig.removeEventListener("pointermove", onMove);
      fig.removeEventListener("pointerdown", onMove);
      fig.removeEventListener("pointerleave", onLeave);
      fig.removeEventListener("pointercancel", onLeave);
      fig.removeAttribute("data-gl");
      activity.hero = false;
      s.sim?.dispose();
    };
  }, []);

  // Priority 2: runs after the main scene render (priority 1 in <Renderer>), draws on top.
  useFrame((st, delta) => {
    const s = state.current;
    const fig = s.figure;
    if (!fig || !s.ready) return;
    const g = s.geo;
    // Scroll offset from the store (Lenis' own value): reading window.scrollY here would force a layout.
    const r = { left: g.left, top: g.top - useFlight.getState().scrollY, width: g.width, height: g.height };
    const visible = r.top + r.height > 0 && r.top < size.height && r.width > 0;
    activity.hero = visible;
    mesh.visible = visible;
    if (!visible) return;

    // (Re)build the sim if the figure's aspect changed (resize, rotate).
    const aspect = r.width / r.height;
    if (!s.sim || Math.abs(aspect - s.aspect) > 0.01) {
      s.sim?.dispose();
      s.sim = new FluidSim(gl, aspect, fluid);
      s.aspect = aspect;
      material.uniforms.uMask.value = s.sim.mask;
    }
    const sim = s.sim;
    const dt = Math.min(Math.max(delta, 1 / 240), 1 / 30);

    // Real input: splats along the pointer's path, force from its velocity.
    for (const p of s.pending.splice(0)) {
      const speed = Math.hypot(p.vx, p.vy);
      sim.splat(p.x, p.y, p.vx, p.vy, Math.min(1.1, 0.25 + speed * 0.5));
    }

    // Ghost cursor: after 2.5 s without input (and from the start), a slow autonomous wander,
    // so touch visitors and first-time visitors see the reveal without doing anything.
    if (s.bornAt < 0) s.bornAt = st.clock.elapsedTime;
    const age = st.clock.elapsedTime - s.bornAt;
    if (performance.now() - s.lastInput > 2500) {
      // Opening sweep: bold for the first ~3 s so the effect lands inside the first five seconds,
      // then a gentle idle wander.
      const intro = 1 - MathUtils.smoothstep(age, 2.5, 5);
      const t = age * 0.55 + 0.4;
      const gx = 0.5 + 0.3 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 3.1);
      const gy = 0.56 + 0.26 * Math.sin(t * 0.9 + 1.2) + 0.05 * Math.cos(t * 2.3);
      const t2 = t + 0.01;
      const vx = (0.5 + 0.3 * Math.sin(t2 * 1.3) + 0.06 * Math.sin(t2 * 3.1) - gx) / (0.01 / 0.55);
      const vy = (0.56 + 0.26 * Math.sin(t2 * 0.9 + 1.2) + 0.05 * Math.cos(t2 * 2.3) - gy) / (0.01 / 0.55);
      sim.splat(gx, gy, vx, vy, 0.16 + 0.3 * intro, 0.0019 + 0.0016 * intro);
      s.pointer.lerp(s.ghost.set(gx, gy), 0.05);
    }
    sim.step(dt);
    material.uniforms.uMask.value = sim.mask;

    // Place the quad over the figure, in CSS pixels (y up).
    camera.right = size.width;
    camera.top = size.height;
    camera.updateProjectionMatrix();
    mesh.scale.set(r.width, r.height, 1);
    mesh.position.set(r.left + r.width / 2, size.height - r.top - r.height / 2, 0);
    material.uniforms.uSize.value.set(r.width, r.height);
    material.uniforms.uRadius.value = s.radius;
    material.uniforms.uPointer.value.copy(s.pointer);

    const autoClear = st.gl.autoClear;
    st.gl.autoClear = false;
    st.gl.setRenderTarget(null);
    st.gl.render(scene, camera);
    st.gl.autoClear = autoClear;

    if (!fig.hasAttribute("data-gl")) fig.setAttribute("data-gl", "");
  }, 2);

  return null;
}
