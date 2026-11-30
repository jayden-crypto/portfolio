// Stable fluids on the GPU (Stam 1999; GPU Gems ch. 38), written from the textbook method.
// Per step: vorticity confinement → divergence → pressure (Jacobi) → gradient subtract → advect velocity → advect dye.
// The dye field is the hero's reveal mask: it curls, swirls and slowly dissipates like ink in water.
import {
  BufferAttribute,
  BufferGeometry,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

const base = /* glsl */ `
  uniform vec2 uTexel;
  varying vec2 vUv, vL, vR, vT, vB;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    vL = vUv - vec2(uTexel.x, 0.0);
    vR = vUv + vec2(uTexel.x, 0.0);
    vT = vUv + vec2(0.0, uTexel.y);
    vB = vUv - vec2(0.0, uTexel.y);
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = {
  splat: /* glsl */ `
    uniform sampler2D uTarget;
    uniform float uAspect;
    uniform vec3 uValue;
    uniform vec2 uPoint;
    uniform float uRadius;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv - uPoint;
      p.x *= uAspect;
      vec3 s = exp(-dot(p, p) / uRadius) * uValue;
      gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + s, 1.0);
    }`,
  // Semi-Lagrangian advection; velocity is in sim texels per second.
  advect: /* glsl */ `
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2 uVelTexel;
    uniform float uDt;
    uniform float uDissipation;
    varying vec2 vUv;
    void main() {
      vec2 coord = vUv - uDt * texture2D(uVelocity, vUv).xy * uVelTexel;
      gl_FragColor = texture2D(uSource, coord) / (1.0 + uDissipation * uDt);
    }`,
  curl: /* glsl */ `
    uniform sampler2D uVelocity;
    varying vec2 vUv, vL, vR, vT, vB;
    void main() {
      float L = texture2D(uVelocity, vL).y;
      float R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x;
      float B = texture2D(uVelocity, vB).x;
      gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
    }`,
  // Vorticity confinement: puts back the small swirls numerical dissipation eats.
  vorticity: /* glsl */ `
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform float uStrength;
    uniform float uDt;
    varying vec2 vUv, vL, vR, vT, vB;
    void main() {
      float L = texture2D(uCurl, vL).x;
      float R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x;
      float B = texture2D(uCurl, vB).x;
      float C = texture2D(uCurl, vUv).x;
      vec2 n = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      n /= length(n) + 1e-5;
      vec2 force = uStrength * C * vec2(n.x, -n.y);
      vec2 v = texture2D(uVelocity, vUv).xy + force * uDt;
      gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
    }`,
  // Free-slip walls: the reveal stays inside the portrait frame.
  divergence: /* glsl */ `
    uniform sampler2D uVelocity;
    varying vec2 vUv, vL, vR, vT, vB;
    void main() {
      vec2 C = texture2D(uVelocity, vUv).xy;
      float L = vL.x < 0.0 ? -C.x : texture2D(uVelocity, vL).x;
      float R = vR.x > 1.0 ? -C.x : texture2D(uVelocity, vR).x;
      float T = vT.y > 1.0 ? -C.y : texture2D(uVelocity, vT).y;
      float B = vB.y < 0.0 ? -C.y : texture2D(uVelocity, vB).y;
      gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,
  scale: /* glsl */ `
    uniform sampler2D uSource;
    uniform float uValue;
    varying vec2 vUv;
    void main() { gl_FragColor = uValue * texture2D(uSource, vUv); }`,
  // ∇²p = ∇·u, one Jacobi iteration.
  pressure: /* glsl */ `
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    varying vec2 vUv, vL, vR, vT, vB;
    void main() {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      float div = texture2D(uDivergence, vUv).x;
      gl_FragColor = vec4(0.25 * (L + R + T + B - div), 0.0, 0.0, 1.0);
    }`,
  // u ← u − ∇p: projects the velocity onto its divergence-free part.
  gradient: /* glsl */ `
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    varying vec2 vUv, vL, vR, vT, vB;
    void main() {
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      vec2 v = texture2D(uVelocity, vUv).xy - 0.5 * vec2(R - L, T - B);
      gl_FragColor = vec4(v, 0.0, 1.0);
    }`,
};

type Pass = keyof typeof FRAG;

function target(w: number, h: number) {
  return new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
}

class Double {
  read: WebGLRenderTarget;
  write: WebGLRenderTarget;
  constructor(w: number, h: number) {
    this.read = target(w, h);
    this.write = target(w, h);
  }
  swap() {
    [this.read, this.write] = [this.write, this.read];
  }
  dispose() {
    this.read.dispose();
    this.write.dispose();
  }
}

export type FluidOptions = { simRes: number; dyeRes: number; iterations: number };

export class FluidSim {
  readonly velocity: Double;
  readonly dye: Double;
  readonly pressure: Double;
  readonly divergence: WebGLRenderTarget;
  readonly curl: WebGLRenderTarget;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: Mesh;
  private mats: Record<Pass, ShaderMaterial>;
  private simTexel: Vector2;
  private dyeTexel: Vector2;
  private aspect: number;

  // Tuned for "ink in water": velocity fades in ~1 s, dye lingers for a few seconds.
  velocityDissipation = 0.9;
  dyeDissipation = 0.45;
  vorticity = 22;
  pressureDecay = 0.8;

  constructor(private gl: WebGLRenderer, aspect: number, private opts: FluidOptions) {
    this.aspect = aspect;
    const size = (res: number) => (aspect >= 1 ? [Math.round(res * aspect), res] : [res, Math.round(res / aspect)]);
    const [sw, sh] = size(opts.simRes);
    const [dw, dh] = size(opts.dyeRes);
    this.simTexel = new Vector2(1 / sw, 1 / sh);
    this.dyeTexel = new Vector2(1 / dw, 1 / dh);
    this.velocity = new Double(sw, sh);
    this.pressure = new Double(sw, sh);
    this.dye = new Double(dw, dh);
    this.divergence = target(sw, sh);
    this.curl = target(sw, sh);

    // One full-screen triangle.
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mk = (frag: string) =>
      new ShaderMaterial({ vertexShader: base, fragmentShader: frag, uniforms: { uTexel: { value: this.simTexel } }, depthTest: false, depthWrite: false });
    this.mats = Object.fromEntries(Object.entries(FRAG).map(([k, f]) => [k, mk(f)])) as Record<Pass, ShaderMaterial>;
    this.quad = new Mesh(g, this.mats.splat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  private run(pass: Pass, out: WebGLRenderTarget, uniforms: Record<string, unknown>, texel = this.simTexel) {
    const m = this.mats[pass];
    m.uniforms.uTexel.value = texel;
    for (const [k, v] of Object.entries(uniforms)) {
      if (!m.uniforms[k]) m.uniforms[k] = { value: v };
      else m.uniforms[k].value = v;
    }
    this.quad.material = m;
    this.gl.setRenderTarget(out);
    this.gl.render(this.scene, this.camera);
  }

  /** Add a splat at uv (0..1) with velocity (uv per second) and dye amount. */
  splat(x: number, y: number, vx: number, vy: number, amount: number, radius = 0.0022) {
    const [sw] = [1 / this.simTexel.x];
    const k = sw * 0.9; // uv/s → sim texels/s
    this.run("splat", this.velocity.write, {
      uTarget: this.velocity.read.texture, uAspect: this.aspect, uPoint: new Vector2(x, y),
      uValue: new Vector3(vx * k, vy * k, 0), uRadius: radius,
    });
    this.velocity.swap();
    this.run("splat", this.dye.write, {
      uTarget: this.dye.read.texture, uAspect: this.aspect, uPoint: new Vector2(x, y),
      uValue: new Vector3(amount, 0, 0), uRadius: radius * 1.15,
    }, this.dyeTexel);
    this.dye.swap();
  }

  step(dt: number) {
    const prev = this.gl.getRenderTarget();
    const autoClear = this.gl.autoClear;
    this.gl.autoClear = false;

    this.run("curl", this.curl, { uVelocity: this.velocity.read.texture });
    this.run("vorticity", this.velocity.write, { uVelocity: this.velocity.read.texture, uCurl: this.curl.texture, uStrength: this.vorticity, uDt: dt });
    this.velocity.swap();
    this.run("divergence", this.divergence, { uVelocity: this.velocity.read.texture });
    this.run("scale", this.pressure.write, { uSource: this.pressure.read.texture, uValue: this.pressureDecay });
    this.pressure.swap();
    for (let i = 0; i < this.opts.iterations; i++) {
      this.run("pressure", this.pressure.write, { uPressure: this.pressure.read.texture, uDivergence: this.divergence.texture });
      this.pressure.swap();
    }
    this.run("gradient", this.velocity.write, { uPressure: this.pressure.read.texture, uVelocity: this.velocity.read.texture });
    this.velocity.swap();
    this.run("advect", this.velocity.write, {
      uVelocity: this.velocity.read.texture, uSource: this.velocity.read.texture, uVelTexel: this.simTexel, uDt: dt, uDissipation: this.velocityDissipation,
    });
    this.velocity.swap();
    this.run("advect", this.dye.write, {
      uVelocity: this.velocity.read.texture, uSource: this.dye.read.texture, uVelTexel: this.simTexel, uDt: dt, uDissipation: this.dyeDissipation,
    }, this.dyeTexel);
    this.dye.swap();

    this.gl.setRenderTarget(prev);
    this.gl.autoClear = autoClear;
  }

  get mask() {
    return this.dye.read.texture;
  }

  dispose() {
    [this.velocity, this.dye, this.pressure].forEach((d) => d.dispose());
    this.divergence.dispose();
    this.curl.dispose();
    Object.values(this.mats).forEach((m) => m.dispose());
    this.quad.geometry.dispose();
  }
}
