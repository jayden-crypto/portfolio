"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BackSide, Color, type Mesh, ShaderMaterial, Vector3 } from "three";
import { GLOW_CEILING, PALETTE } from "@/lib/altitude";
import { luminance, hexToRgb } from "@/lib/color";
import { sky } from "../skyState";

// WCAG relative luminance (computed on linearised channels) equals three's linear-working-space luminance.
const luminanceOf = (hex: string) => luminance(hexToRgb(hex));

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
// The dusk glow lightens, but is clamped to GLOW_CEILING's luminance, which the text colours are tested against.
const fragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform float uSun;
  uniform vec3 uGlow;     // ember colour of the last light
  uniform float uCeiling; // max relative luminance (linear), = GLOW_CEILING's: text stays AA over it
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float t = smoothstep(-0.35, 0.55, d.y);
    vec3 col = mix(uBottom, uTop, t);
    // The last of dusk: a low ember band on the horizon, brightest toward where the sun went down.
    float s = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
    // A thin band right on the horizon (most of the sky stays near-black), widest where the sun set.
    float band = exp(-abs(d.y + 0.01) * (26.0 - 12.0 * pow(s, 4.0)));
    col += uGlow * uSun * band * (0.12 + 0.9 * pow(s, 4.0));
    // Clamp to the ceiling so the glow can never sit too bright behind paper text.
    float L = dot(col, vec3(0.2126, 0.7152, 0.0722));
    if (L > uCeiling) col *= uCeiling / L;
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
          uGlow: { value: new Color(PALETTE.accent).multiplyScalar(0.42) },
          uCeiling: { value: luminanceOf(GLOW_CEILING) },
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
