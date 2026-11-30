"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  DataTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  MathUtils,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
} from "three";
import { useFlight } from "@/lib/store";
import { WAYPOINTS } from "@/lib/waypoints";
import { makeFlightPath } from "../flight/FlightCamera";
import { rng } from "../rng";
import { sky } from "../skyState";

/**
 * The cloud layer the climb passes through (≈1.5–9 km): camera-facing soft sprites, one instanced draw.
 * Density comes from a small tileable fbm texture made once on the CPU, so the per-pixel cost is two
 * texture reads, not an fbm loop — clouds are fill-rate bound and this keeps them cheap.
 * Color rule: clouds always move away from the text color (lighter under ink, darker under paper).
 */

const vertex = /* glsl */ `
  attribute vec3 aOffset;
  attribute vec2 aScale;
  attribute float aSeed;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
    mv.xy += position.xy * aScale;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uNoise;
  uniform vec3 uSky;
  uniform vec3 uCloud;
  uniform float uTime;
  uniform float uFade;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec2 c = vUv - 0.5;
    // Flattened, slightly bottom-heavy blob.
    float r = length(c * vec2(1.0, 1.35) + vec2(0.0, 0.06));
    float shape = 1.0 - smoothstep(0.18, 0.5, r);
    vec2 uv = vUv * 0.9 + vec2(vSeed * 7.31, vSeed * 3.17);
    float n = texture2D(uNoise, uv + vec2(uTime * 0.004, 0.0)).r;
    n = 0.65 * n + 0.35 * texture2D(uNoise, uv * 2.3 - vec2(0.0, uTime * 0.006)).r;
    float density = clamp((n * shape) * 2.1 - 0.42, 0.0, 1.0);
    // Fade near the lens (no hard clip when flying through) and into the distance.
    float fade = smoothstep(1.5, 14.0, vDepth) * (1.0 - smoothstep(700.0, 1300.0, vDepth));
    float a = density * fade * 0.92 * uFade;
    if (a < 0.004) discard;
    // Lit tops: a touch more cloud color toward the top of each sprite.
    vec3 col = mix(uSky, uCloud, clamp(0.55 + 0.45 * vUv.y, 0.0, 1.0));
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

function makeNoiseTexture(size = 128) {
  // Tileable value-noise fbm.
  const r = rng(11);
  const grid = (g: number) => Array.from({ length: g * g }, r);
  const octaves = [8, 16, 32].map((g) => ({ g, v: grid(g) }));
  const data = new Uint8Array(size * size);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0, amp = 0.55, norm = 0;
      for (const { g, v } of octaves) {
        const fx = (x / size) * g, fy = (y / size) * g;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = smooth(fx - x0), ty = smooth(fy - y0);
        const at = (i: number, j: number) => v[((j % g) * g + (i % g)) | 0];
        const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
        const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
        sum += (a + (b - a) * ty) * amp;
        norm += amp;
        amp *= 0.5;
      }
      data[y * size + x] = Math.round((sum / norm) * 255);
    }
  }
  const tex = new DataTexture(data, size, size, RedFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function Clouds({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const r = rng(3);
    const path = makeFlightPath();
    const n = WAYPOINTS.length - 1;
    const offset = new Float32Array(count * 3);
    const scale = new Float32Array(count * 2);
    const seed = new Float32Array(count);
    const p = new Vector3();
    const horizon = Math.round(count * 0.15);
    for (let i = 0; i < count; i++) {
      let x: number, y: number, z: number, s: number;
      if (i < horizon) {
        // A distant bank on the horizon, seen from the ground at golden hour.
        const a = -Math.PI / 2 + (r() - 0.5) * 1.9;
        const d = 500 + r() * 500;
        x = Math.cos(a) * d; z = Math.sin(a) * d; y = 12 + r() * 16; s = 70 + r() * 90;
      } else {
        // Along the climb, from just after take-off to just past Work.
        const t = 0.35 + r() * 2.9;
        path.getPoint(Math.min(t / n, 1), p);
        const alt = 15 + (t / 3.25) * 75; // ≈1.5–9 km
        const side = (r() < 0.5 ? -1 : 1) * (4 + r() ** 0.7 * 110);
        x = p.x + side; y = alt + (r() - 0.5) * 14; z = p.z + (r() - 0.5) * 120; s = 14 + r() * 46;
      }
      offset.set([x, y, z], i * 3);
      scale.set([s * (1.4 + r() * 0.8), s], i * 2);
      seed[i] = r();
    }
    const g = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1, 1);
    g.index = plane.index;
    g.setAttribute("position", plane.getAttribute("position"));
    g.setAttribute("uv", plane.getAttribute("uv"));
    g.setAttribute("aOffset", new InstancedBufferAttribute(offset, 3));
    g.setAttribute("aScale", new InstancedBufferAttribute(scale, 2));
    g.setAttribute("aSeed", new InstancedBufferAttribute(seed, 1));
    g.instanceCount = count;
    const m = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uNoise: { value: makeNoiseTexture() }, uSky: sky.bottom, uCloud: sky.cloud, uTime: sky.time, uFade: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    return { geometry: g, material: m };
  }, [count]);

  useFrame(() => {
    // The layer fades out as we climb clear of it (10–14 km), then isn't drawn at all.
    const fade = 1 - MathUtils.smoothstep(useFlight.getState().altitude, 10000, 14000);
    material.uniforms.uFade.value = fade;
    material.visible = fade > 0.001;
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-5} />;
}
