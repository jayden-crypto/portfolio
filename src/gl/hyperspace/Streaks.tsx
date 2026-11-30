"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type Group, type LineSegments, ShaderMaterial } from "three";
import { useFlight } from "@/lib/store";
import { spineShared } from "./shared";

/**
 * Hyperspace: the particle spine's tunnel stretched into streaks along the view axis. Each streak is a
 * particle from the spine's Contact target (camera space), flown toward the camera at a speed that ramps
 * with the jump and wrapped around, its tail growing with speed.
 */
const vertex = /* glsl */ `
  uniform sampler2D uTunnel;
  uniform float uTravel;
  uniform float uLen;
  attribute vec2 aRef;
  attribute float aEnd;
  varying float vA;
  void main() {
    vec3 p = texture2D(uTunnel, aRef).xyz;
    float z = -116.0 + mod(p.z + uTravel + 116.0, 110.0);
    float len = uLen * (0.6 + 0.8 * fract(aRef.x * 97.13 + aRef.y * 41.7));
    vec3 q = vec3(p.xy, aEnd > 0.5 ? max(z - len, -140.0) : z);
    vA = smoothstep(-116.0, -40.0, z) * (aEnd > 0.5 ? 0.15 : 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
  }
`;
const fragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vA;
  void main() {
    gl_FragColor = vec4(uColor, vA * uAlpha);
    #include <colorspace_fragment>
  }
`;

export function Streaks({ count }: { count: number }) {
  const camera = useThree((s) => s.camera);
  const group = useRef<Group>(null);
  const lines = useRef<LineSegments>(null);
  const st = useRef({ travel: 0, bound: null as unknown });

  const { geometry, material } = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 2 * 3), 3));
    g.setAttribute("aRef", new BufferAttribute(new Float32Array(count * 2 * 2), 2));
    const end = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) end[i * 2 + 1] = 1;
    g.setAttribute("aEnd", new BufferAttribute(end, 1));
    const m = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uTunnel: { value: null }, uTravel: { value: 0 }, uLen: { value: 0 }, uColor: { value: new Color("#DCE6FF") }, uAlpha: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
    });
    return { geometry: g, material: m };
  }, [count]);

  useFrame((_, delta) => {
    const g = group.current, l = lines.current;
    if (!g || !l) return;
    const { hyper, hyperT: t } = useFlight.getState();
    const s = st.current;
    // Bind the spine's tunnel texture once it exists: stride-sample `count` of its particles.
    if (spineShared.tunnel && s.bound !== spineShared.tunnel) {
      const ref = geometry.getAttribute("aRef") as BufferAttribute;
      const n = spineShared.size * spineShared.size, stride = Math.max(1, Math.floor(n / count));
      for (let i = 0; i < count; i++) {
        const k = (i * stride) % n;
        const u = ((k % spineShared.size) + 0.5) / spineShared.size, v = (Math.floor(k / spineShared.size) + 0.5) / spineShared.size;
        ref.setXY(i * 2, u, v);
        ref.setXY(i * 2 + 1, u, v);
      }
      ref.needsUpdate = true;
      material.uniforms.uTunnel.value = spineShared.tunnel;
      s.bound = spineShared.tunnel;
    }
    l.visible = hyper && !!s.bound;
    if (!l.visible) {
      s.travel = 0;
      return;
    }
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    const speed = 12 + 330 * t * t; // units/s
    s.travel += speed * Math.min(delta, 1 / 30);
    material.uniforms.uTravel.value = s.travel;
    material.uniforms.uLen.value = 0.2 + 58 * t * t;
    // Dense streaks pile up additively toward the vanishing point: keep each one faint.
    material.uniforms.uAlpha.value = Math.min(1, t * 5) * 0.55;
  });

  return (
    <group ref={group}>
      <lineSegments ref={lines} geometry={geometry} material={material} frustumCulled={false} renderOrder={20} visible={false} />
    </group>
  );
}
