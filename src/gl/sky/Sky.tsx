"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, type Mesh, ShaderMaterial, Vector3 } from "three";
import { sky } from "../skyState";

const vertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww; // pin to the far plane
  }
`;

// Gradient between the colors of the altitudes just below and above the camera. Mixing in linear RGB
// keeps every pixel's luminance between the two ends, and both ends are tested for AA against the text.
// The sun only ever lightens, and only while the text is ink.
const fragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform float uSun;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float t = smoothstep(-0.35, 0.55, d.y);
    vec3 col = mix(uBottom, uTop, t);
    float s = max(dot(d, uSunDir), 0.0);
    vec3 sunCol = vec3(1.0, 0.78, 0.52);
    col += sunCol * uSun * (0.28 * pow(s, 6.0) + 0.5 * pow(s, 64.0) + 2.0 * pow(s, 900.0));
    // Low horizon haze, also only lightening.
    col += vec3(1.0, 0.9, 0.8) * uSun * 0.12 * exp(-abs(d.y) * 14.0);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function Sky() {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uTop: sky.top,
          uBottom: sky.bottom,
          uSun: sky.sun,
          // Low in the west, ahead and to the right of the take-off heading.
          uSunDir: { value: new Vector3(0.62, 0.07, -1).normalize() },
        },
        side: BackSide,
        depthWrite: false,
      }),
    [],
  );
  useFrame(({ camera }) => mesh.current?.position.copy(camera.position));
  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[3000, 48, 24]} />
    </mesh>
  );
}
