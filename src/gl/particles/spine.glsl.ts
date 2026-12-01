// GPGPU particle spine: simulation (GPUComputationRenderer variables) and rendering shaders.

/**
 * Divergence-free flow: the curl of a vector potential made of travelling sine waves, two octaves.
 * Analytic (no noise lookups), so it costs a few sin/cos per particle, and being a curl it has zero
 * divergence by construction: the stream swirls without bunching or thinning out.
 */
const CURL = /* glsl */ `
  vec3 curlOctave(vec3 p, float t, vec3 k1, vec3 k2, vec3 k3) {
    float cx = cos(dot(p, k1) + t);
    float cy = cos(dot(p, k2) + t * 1.31 + 1.7);
    float cz = cos(dot(p, k3) + t * 0.83 + 4.1);
    // ψ = (sin(p·k1+…), sin(p·k2+…), sin(p·k3+…));  ∇×ψ
    return vec3(k3.y * cz - k2.z * cy, k1.z * cx - k3.x * cz, k2.x * cy - k1.y * cx);
  }
  vec3 curl(vec3 p, float t) {
    return curlOctave(p, t, vec3(0.9, 1.3, 0.7), vec3(1.1, 0.6, 1.4), vec3(0.5, 1.2, 1.0))
         + 0.5 * curlOctave(p * 2.3 + 7.1, t * 1.7, vec3(1.3, 0.4, 0.9), vec3(0.7, 1.5, 0.6), vec3(1.2, 0.9, 1.3));
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

export const velocityShader = /* glsl */ `
  uniform float uTime;
  uniform float uDt;
  uniform float uDronePhase;
  uniform float uDissolve;
  uniform sampler2D uDrone;
  uniform vec3 uDroneCenter;
  uniform float uDroneScale;
  uniform sampler2D uTargetA;
  uniform sampler2D uTargetB;
  uniform float uMorph;
  uniform float uFreedom;
  uniform mat4 uCamera; // camera → world: emblems are authored in camera space
  uniform vec2 uShiftA; // per-emblem shift: toward centre on narrow screens; onto the DOM box at Work
  uniform vec2 uShiftB;
  ${CURL}
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 p = texture2D(texturePosition, uv);
    vec4 v = texture2D(textureVelocity, uv);
    float seed = hash(uv);

    if (uDronePhase > 0.5) {
      vec4 d = texture2D(uDrone, uv);
      // Still part of the drone: no motion of its own.
      if (d.w >= uDissolve) { gl_FragColor = vec4(0.0); return; }
      // Born at the burning edge: a kick outward from the hub, then lift and swirl.
      if (p.w < 0.02) {
        // Outward from the hub plus a random direction per particle, so a straight arm doesn't leave as a bar.
        vec3 rnd = normalize(vec3(hash(uv + 0.11), hash(uv + 0.37), hash(uv + 0.73)) - 0.5 + 1e-4);
        v.xyz = (normalize(p.xyz - uDroneCenter + 1e-4) * (1.2 + 2.0 * seed) + rnd * (1.0 + 2.2 * hash(uv + 0.91))) * uDroneScale;
      }
      vec3 acc = curl(p.xyz / max(uDroneScale, 1e-3) * 0.9, uTime * 0.5) * uDroneScale * 2.4
               + vec3(0.0, uDroneScale * (0.8 + seed), 0.0);
      v.xyz += acc * uDt;
      v.xyz *= exp(-uDt * 0.7);
    } else {
      vec3 a = texture2D(uTargetA, uv).xyz + vec3(uShiftA, 0.0);
      vec3 b = texture2D(uTargetB, uv).xyz + vec3(uShiftB, 0.0);
      vec3 target = (uCamera * vec4(mix(a, b, uMorph), 1.0)).xyz;
      // Per-particle stiffness: shapes assemble organically instead of snapping.
      float k = mix(4.0, 11.0, seed);
      vec3 acc = (target - p.xyz) * k * (1.0 - uFreedom) + curl(p.xyz * 0.16, uTime * 0.35) * 6.0 * uFreedom;
      v.xyz += acc * uDt;
      v.xyz *= exp(-uDt * mix(1.9 * sqrt(k), 1.1, uFreedom)); // ~critically damped when docked
    }
    gl_FragColor = v;
  }
`;

export const positionShader = /* glsl */ `
  uniform float uDt;
  uniform float uDronePhase;
  uniform float uDissolve;
  uniform sampler2D uDrone;
  uniform mat4 uDroneMatrix;
  uniform vec3 uCarry;
  uniform float uCarryAmount;
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 p = texture2D(texturePosition, uv);
    vec4 v = texture2D(textureVelocity, uv);
    if (uDronePhase > 0.5) {
      vec4 d = texture2D(uDrone, uv);
      // Pinned to its point on the drone surface, invisible, until the dissolve front passes it.
      if (d.w >= uDissolve) { gl_FragColor = vec4((uDroneMatrix * vec4(d.xyz, 1.0)).xyz, 0.0); return; }
    }
    // Free particles ride along with the camera, so the stream flies beside it.
    p.xyz += v.xyz * uDt + uCarry * uCarryAmount;
    p.w = min(1.0, p.w + uDt * 2.5);
    gl_FragColor = p;
  }
`;

export const renderVertex = /* glsl */ `
  uniform sampler2D uPositions;
  uniform sampler2D uColors; // per-particle colour sampled from the project images
  uniform float uSize;
  uniform float uPixelRatio;
  attribute vec2 aRef;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 p = texture2D(uPositions, aRef);
    vColor = texture2D(uColors, aRef).rgb;
    vec4 mv = modelViewMatrix * vec4(p.xyz, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(-mv.z, 0.01);
    gl_PointSize = clamp(uSize * uPixelRatio * 10.0 / dist, 1.0, 5.0 * uPixelRatio);
    vAlpha = p.w * smoothstep(0.05, 0.4, dist);
  }
`;

/**
 * "GL never fights the text": particles are additive, so they only ever lighten. That's safe under ink
 * text; under paper text (uAway < 0) they must not sit behind text, so they fade out inside the DOM's
 * text zones (rects in device pixels, y up), with a soft feather.
 */
export const renderFragment = /* glsl */ `
  uniform vec3 uColorInk;
  uniform vec3 uColorPaper;
  uniform float uColorMix; // 0 = all base colour, 1 = every particle wears its project colour
  uniform float uAway;
  uniform float uIntensity;
  uniform vec4 uZones[16];
  uniform int uZoneCount;
  uniform float uFeather;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r2 = dot(c, c);
    if (r2 > 0.25) discard;
    float zone = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uZoneCount) break;
      vec4 z = uZones[i];
      vec2 dd = max(z.xy - gl_FragCoord.xy, gl_FragCoord.xy - z.zw);
      zone = max(zone, 1.0 - smoothstep(0.0, uFeather, max(dd.x, dd.y)));
    }
    float dark = clamp(-uAway, 0.0, 1.0);
    float a = vAlpha * (1.0 - r2 * 4.0) * uIntensity * (1.0 - zone * dark);
    if (a < 0.002) discard;
    gl_FragColor = vec4(mix(mix(uColorInk, uColorPaper, dark), vColor, uColorMix), a);
    #include <colorspace_fragment>
  }
`;
