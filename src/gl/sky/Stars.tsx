"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, type Points, ShaderMaterial } from "three";
import { rng } from "../rng";
import { sky } from "../skyState";

const vertex = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  void main() {
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
    vTwinkle = 0.7 + 0.3 * sin(uTime * (0.6 + aSeed * 1.8) + aSeed * 40.0);
    gl_PointSize = aSize * uPixelRatio;
  }
`;
const fragment = /* glsl */ `
  uniform float uStars;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.1, d) * uStars * vTwinkle * 0.85;
    gl_FragColor = vec4(vec3(1.0, 0.97, 0.92), a); // additive: src * alpha + dst
    #include <colorspace_fragment>
  }
`;

/** Stars fade in above ~22 km. Tiny points: they never sit under text long enough to matter. */
export function Stars({ count }: { count: number }) {
  const ref = useRef<Points>(null);
  const { geometry, material } = useMemo(() => {
    const r = rng(7);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Uniform on the sphere, biased to the upper hemisphere where the camera looks.
      const y = r() * 1.2 - 0.2;
      const a = r() * Math.PI * 2;
      const rad = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
      pos.set([Math.cos(a) * rad * 2800, y * 2800, Math.sin(a) * rad * 2800], i * 3);
      size[i] = 0.8 + r() ** 6 * 2.6;
      seed[i] = r();
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("aSize", new BufferAttribute(size, 1));
    g.setAttribute("aSeed", new BufferAttribute(seed, 1));
    const m = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uStars: sky.stars, uTime: sky.time, uPixelRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    return { geometry: g, material: m };
  }, [count]);

  useFrame(({ camera, gl }) => {
    ref.current?.position.copy(camera.position);
    material.uniforms.uPixelRatio.value = gl.getPixelRatio();
    if (ref.current) ref.current.visible = sky.stars.value > 0.001;
  });
  return <points ref={ref} geometry={geometry} material={material} renderOrder={-9} frustumCulled={false} />;
}
