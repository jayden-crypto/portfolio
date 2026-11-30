// The hyperspace post pass: radial blur, radial chromatic aberration and a cheap bloom, in one full-screen
// shader. It exists only during the ~1.2 s jump; the rest of the time the scene renders straight to screen.
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  type Scene,
  Scene as ThreeScene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

const fragment = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uT;
  varying vec2 vUv;
  void main() {
    float a = uT * uT;
    vec2 d = vUv - 0.5;
    vec3 col = vec3(0.0);
    // 14 taps toward the centre: the image streams outward from the vanishing point.
    for (int i = 0; i < 14; i++) {
      float k = float(i) / 13.0;
      float s = 1.0 - a * 0.22 * k;
      float ca = a * 0.016 * (0.4 + k);
      col.r += texture2D(tScene, 0.5 + d * s * (1.0 + ca)).r;
      col.g += texture2D(tScene, 0.5 + d * s).g;
      col.b += texture2D(tScene, 0.5 + d * s * (1.0 - ca)).b;
    }
    col /= 14.0;
    // Bloom: what's bright glows (the blur already spread it), plus a soft lift toward the centre.
    vec3 bright = max(col - 0.55, 0.0);
    col += bright * a * 1.3 + vec3(0.55, 0.62, 0.85) * a * 0.1 * (1.0 - smoothstep(0.0, 0.55, length(d)));
    // The last frames white out a touch: the moment before the cut.
    col = mix(col, vec3(0.92, 0.95, 1.0), smoothstep(0.9, 1.0, uT) * 0.45);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;
const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export function makeHyperPost() {
  let rt: WebGLRenderTarget | null = null;
  const size = new Vector2();
  const mat = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { tScene: { value: null }, uT: { value: 0 } }, depthTest: false, depthWrite: false });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new Mesh(g, mat);
  quad.frustumCulled = false;
  const scene = new ThreeScene();
  scene.add(quad);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    render(gl: WebGLRenderer, world: Scene, camera: Camera, t: number) {
      gl.getDrawingBufferSize(size);
      if (!rt || rt.width !== size.x || rt.height !== size.y) {
        rt?.dispose();
        rt = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true });
      }
      gl.setRenderTarget(rt);
      gl.render(world, camera);
      mat.uniforms.tScene.value = rt.texture;
      mat.uniforms.uT.value = t;
      gl.setRenderTarget(null);
      gl.render(scene, cam);
    },
    dispose() {
      rt?.dispose();
      mat.dispose();
      g.dispose();
    },
  };
}
