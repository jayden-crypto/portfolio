// Work carousel shaders: the cards on the cylinder, and the genie that folds a case study home.

/** Card: bends with the cylinder's angular velocity (trailing edge lags). */
export const cardVertex = /* glsl */ `
  uniform float uBend;   // signed, from angular velocity
  uniform float uWidth;  // card width, world units (the geometry is unit-size; the mesh scale sizes it)
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float xn = p.x * 2.0;                           // -1 .. 1 across the card
    p.z -= abs(uBend) * xn * xn * uWidth * 0.16;   // curl back at both edges
    p.z += uBend * xn * uWidth * 0.05;             // the trailing edge drags
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

/**
 * Front texture on the front face, back texture on the back face (mirrored so it reads correctly after the
 * flip). Chromatic aberration splits R and B horizontally in proportion to angular velocity. The focus ring
 * is drawn just inside the card's edge.
 */
export const cardFragment = /* glsl */ `
  uniform sampler2D uFront;
  uniform sampler2D uBack;
  uniform float uHasBack;
  uniform float uCA;
  uniform float uAlpha;
  uniform float uFocus;
  uniform vec2 uPx;      // card size in texture-space pixels (for a constant-width ring)
  varying vec2 vUv;
  vec4 split(sampler2D t, vec2 uv) {
    vec4 c = texture2D(t, uv);
    c.r = texture2D(t, uv + vec2(uCA, 0.0)).r;
    c.b = texture2D(t, uv - vec2(uCA, 0.0)).b;
    return c;
  }
  void main() {
    vec4 c;
    if (gl_FrontFacing) c = split(uFront, vUv);
    else c = uHasBack > 0.5 ? split(uBack, vec2(1.0 - vUv.x, vUv.y)) : vec4(0.0824, 0.0667, 0.051, 1.0);
    // Focus ring: 3 px of ink with a 2 px paper keyline outside it, inset from the rounded edge.
    vec2 px = vUv * uPx;
    vec2 q = abs(px - 0.5 * uPx) - (0.5 * uPx - 14.0);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 10.0; // rounded-rect distance, <0 inside
    float ring = (1.0 - smoothstep(-6.0, -5.0, d)) * smoothstep(-10.0, -9.0, d);
    float key = (1.0 - smoothstep(-4.0, -3.0, d)) * smoothstep(-6.0, -5.0, d);
    vec3 ink = vec3(0.0824, 0.0667, 0.051), paper = vec3(0.961, 0.945, 0.918);
    c.rgb = mix(c.rgb, ink, ring * uFocus);
    c.rgb = mix(c.rgb, paper, key * uFocus);
    gl_FragColor = vec4(c.rgb, c.a * uAlpha);
    if (gl_FragColor.a < 0.004) discard;
    #include <colorspace_fragment>
  }
`;

/**
 * Genie, in screen pixels (y down in the uniforms, flipped here). Rows nearest the target pinch first and
 * arrive first, so the panel pours into the slot along a curve; the arrival overshoots slightly (back-out).
 */
export const genieVertex = /* glsl */ `
  uniform vec4 uFrom;   // left, top, width, height
  uniform vec4 uTo;
  uniform float uT;     // 0 → 1
  uniform float uDown;  // 1: target is below the panel's centre, 0: above
  uniform vec2 uView;
  varying vec2 vUv;
  float backOut(float x) { float c = 1.25; x -= 1.0; return 1.0 + (c + 1.0) * x * x * x + c * x * x; }
  void main() {
    vUv = uv;
    // s: 0 at the edge nearest the target, 1 at the far edge.
    float s = uDown > 0.5 ? uv.y : 1.0 - uv.y;
    // Pinch: horizontal edges close in toward the target's span, near rows first.
    float pinch = smoothstep(0.0, 1.0, clamp(uT * 2.0 - s * 0.95, 0.0, 1.0));
    float l = mix(uFrom.x, uTo.x, pinch);
    float r = mix(uFrom.x + uFrom.z, uTo.x + uTo.z, pinch);
    float x = mix(l, r, uv.x);
    // Slide: each row travels from its place in the panel to its place in the slot, near rows first.
    float q = clamp((uT - 0.18) / 0.82 * 1.45 - s * 0.45, 0.0, 1.0);
    float yFrom = uFrom.y + (1.0 - uv.y) * uFrom.w;
    float yTo = uTo.y + (1.0 - uv.y) * uTo.w;
    float y = mix(yFrom, yTo, backOut(q));
    gl_Position = projectionMatrix * vec4(x, uView.y - y, 0.0, 1.0);
  }
`;

export const genieFragment = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uT;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uTex, vUv);
    // A touch of shade as it folds, so the warp reads as depth.
    c.rgb *= 1.0 - 0.12 * sin(3.14159 * uT);
    gl_FragColor = c;
    #include <colorspace_fragment>
  }
`;
