"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  CanvasTexture,
  DoubleSide,
  type Group,
  LinearFilter,
  MathUtils,
  Mesh,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { PROJECTS } from "@/content/projects";
import { useFlight } from "@/lib/store";
import { goToWork } from "@/lib/scroll";
import { type Rect, workBridge, wrap } from "@/lib/workBridge";
import { activity } from "../activity";
import { CARD_H, CARD_W, drawBack, drawFront } from "./faces";
import { snapshotPanel } from "./snapshot";
import { cardFragment, cardVertex, genieFragment, genieVertex } from "./work.glsl";

/**
 * The Work cylinder: eight cards on a turntable, in camera space, laid out over the DOM list's box (which
 * stays in the document as the accessible, focusable mirror and takes the drag). Drag, flick, trackpad
 * swipe or shift-wheel, Previous/Next and arrow keys all drive one spring-damped angle that snaps to a card.
 * The front card flips on hover or keyboard focus (spring, with overshoot). Angular velocity bends the cards
 * and splits their colour channels. Closing a case study folds it back into its slot with a genie.
 */

const N = PROJECTS.length;
const STEP = (Math.PI * 2) / N;
const DEPTH = 8; // camera-space distance to the front card
const GAP = 1.18; // arc length per card, in card widths

// Springs (per second²): the cylinder settles with a small overshoot; the flip overshoots more.
const K_ROT = 95, C_ROT = 2 * Math.sqrt(K_ROT) * 0.62;
const K_FLIP = 150, C_FLIP = 2 * Math.sqrt(K_FLIP) * 0.5;

type Card = { mesh: Mesh; mat: ShaderMaterial; flip: number; flipV: number; back: boolean };

export function Carousel({ textureScale }: { textureScale: number }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const view = useThree((s) => s.size);
  const group = useRef<Group>(null);

  const cards = useMemo<Card[]>(() => {
    const geo = new PlaneGeometry(1, 1, 24, 1);
    return PROJECTS.map(() => {
      const mat = new ShaderMaterial({
        vertexShader: cardVertex,
        fragmentShader: cardFragment,
        transparent: true,
        side: DoubleSide, // the back face shows the back texture
        depthWrite: false,
        uniforms: {
          uFront: { value: null }, uBack: { value: null }, uHasBack: { value: 0 },
          uCA: { value: 0 }, uAlpha: { value: 0 }, uFocus: { value: 0 }, uBend: { value: 0 },
          uWidth: { value: 1 }, uPx: { value: new Vector2(CARD_W, CARD_H) },
        },
      });
      const mesh = new Mesh(geo, mat);
      mesh.frustumCulled = false;
      return { mesh, mat, flip: 0, flipV: 0, back: false };
    });
  }, []);

  const st = useRef({
    list: null as HTMLElement | null,
    links: [] as HTMLAnchorElement[],
    family: "",
    geo: { top: 0, left: 0, w: 0, h: 0 },
    rot: 0, vel: 0, ready: false,
    drag: null as null | { id: number; x0: number; y0: number; rot0: number; live: boolean; samples: { t: number; x: number }[] },
    wheelUntil: 0,
    hover: -1,
    pxPerCard: 400,
    pin: null as null | { secTop: number; span: number; rel: number },
    /** After a drag/swipe/click, hold the turntable on this card until the scroll catches up with it. */
    hold: null as number | null,
    layout: { cx: 0, cy: 0, w: 1, h: 1, r: 1, ppw: 1 },
  });

  // Faces, list geometry, input.
  useEffect(() => {
    const s = st.current;
    const list = document.getElementById("work-cards");
    if (!list) return;
    s.list = list;
    s.links = Array.from(list.querySelectorAll<HTMLAnchorElement>("a[href^='/work/']"));
    let alive = true;

    const measure = () => {
      const r = list.getBoundingClientRect();
      s.geo = { top: r.top + window.scrollY, left: r.left + window.scrollX, w: r.width, h: r.height };
      // Pinned: the list lives in a sticky box, so its page position depends on scroll. Cache what's
      // constant (the section's span, the list's offset inside the sticky box) and solve per frame.
      const sticky = list.parentElement && getComputedStyle(list.parentElement).position === "sticky" ? list.parentElement : null;
      const section = document.getElementById("work");
      if (sticky && section) {
        const sr = sticky.getBoundingClientRect(), secr = section.getBoundingClientRect();
        s.pin = { secTop: secr.top + window.scrollY, span: Math.max(0, secr.height - sr.height), rel: r.top - sr.top };
      } else s.pin = null;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    const unsubPin = useFlight.subscribe((st, prev) => {
      if (st.workGL !== prev.workGL) requestAnimationFrame(() => requestAnimationFrame(measure));
    });
    ro.observe(document.body);

    (async () => {
      await document.fonts.ready;
      s.family = getComputedStyle(document.body).fontFamily;
      await document.fonts.load(`500 13px ${getComputedStyle(document.documentElement).getPropertyValue("--font-mono")}`).catch(() => null);
      const fronts = await Promise.all(PROJECTS.map((p, i) => drawFront(p, s.family, textureScale, i, PROJECTS.length)));
      if (!alive) return;
      fronts.forEach((c, i) => {
        const t = new CanvasTexture(c);
        t.colorSpace = SRGBColorSpace;
        t.minFilter = LinearFilter;
        t.generateMipmaps = false;
        t.anisotropy = 4;
        cards[i].mat.uniforms.uFront.value = t;
      });
      measure();
      s.rot = useFlight.getState().workScroll;
      s.ready = true;
      workBridge.active = true;
      useFlight.setState({ workGL: true });
    })();

    // Picking: which card is under the pointer?
    const ray = new Raycaster();
    const ndc = new Vector2();
    const pick = (x: number, y: number) => {
      ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      group.current?.updateMatrixWorld();
      const hits = ray.intersectObjects(cards.map((c) => c.mesh).filter((m) => m.visible), false);
      return hits.length ? cards.findIndex((c) => c.mesh === hits[0].object) : -1;
    };
    const front = () => wrap(Math.round(s.rot), N);

    const onDown = (e: PointerEvent) => {
      if (!s.ready || (e.pointerType === "mouse" && e.button !== 0)) return;
      s.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, rot0: s.rot, live: false, samples: [{ t: e.timeStamp, x: e.clientX }] };
    };
    const onMove = (e: PointerEvent) => {
      const d = s.drag;
      if (d && d.id === e.pointerId) {
        const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
        // Horizontal intent takes the gesture; vertical leaves it to page scroll (touch-action: pan-y).
        if (!d.live && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
          d.live = true;
          list.setPointerCapture(e.pointerId);
        }
        if (d.live) {
          s.rot = d.rot0 - dx / s.pxPerCard;
          d.samples.push({ t: e.timeStamp, x: e.clientX });
          if (d.samples.length > 6) d.samples.shift();
        }
        return;
      }
      if (e.pointerType === "mouse") {
        s.hover = pick(e.clientX, e.clientY);
        list.style.cursor = s.hover >= 0 && s.hover === front() ? "pointer" : "";
      }
    };
    const onUp = (e: PointerEvent) => {
      const d = s.drag;
      if (!d || d.id !== e.pointerId) return;
      s.drag = null;
      if (d.live) {
        // Flick: release velocity from the last few samples, projected forward, snapped to a card.
        const a = d.samples[0], b = d.samples[d.samples.length - 1];
        const v = b.t > a.t ? -((b.x - a.x) / (b.t - a.t)) * 1000 / s.pxPerCard : 0;
        s.vel = MathUtils.clamp(v, -14, 14);
        const snap = Math.max(0, Math.min(N - 1, Math.round(s.rot + s.vel * 0.26)));
        s.hold = snap;
        goToWork(snap);
        return;
      }
      // A tap or click: the front card opens; a side card comes to the front.
      const i = pick(e.clientX, e.clientY);
      if (i < 0) return;
      if (i === front()) s.links[i]?.click();
      else {
        s.hold = i;
        goToWork(i);
      }
    };
    const onCancel = () => (s.drag = null);
    const onLeave = () => {
      s.hover = -1;
      list.style.cursor = "";
    };
    // Trackpad swipes (deltaX) and shift-wheel rotate; plain vertical wheel keeps scrolling the page.
    let wheelTimer = 0;
    const onWheel = (e: WheelEvent) => {
      if (!s.ready) return;
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      s.rot += dx / s.pxPerCard;
      s.vel = 0;
      s.wheelUntil = performance.now() + 160;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        const snap = Math.max(0, Math.min(N - 1, Math.round(s.rot)));
        s.hold = snap;
        goToWork(snap);
      }, 160);
    };

    list.addEventListener("pointerdown", onDown);
    list.addEventListener("pointermove", onMove);
    list.addEventListener("pointerup", onUp);
    list.addEventListener("pointercancel", onCancel);
    list.addEventListener("pointerleave", onLeave);
    list.addEventListener("wheel", onWheel, { passive: false });
    list.removeAttribute("data-lenis-prevent-wheel");

    return () => {
      alive = false;
      ro.disconnect();
      unsubPin();
      window.clearTimeout(wheelTimer);
      list.removeEventListener("pointerdown", onDown);
      list.removeEventListener("pointermove", onMove);
      list.removeEventListener("pointerup", onUp);
      list.removeEventListener("pointercancel", onCancel);
      list.removeEventListener("pointerleave", onLeave);
      list.removeEventListener("wheel", onWheel);
      list.setAttribute("data-lenis-prevent-wheel", "");
      list.style.cursor = "";
      workBridge.active = false;
      workBridge.cardRect = null;
      workBridge.genie = null;
      useFlight.setState({ workGL: false });
      activity.work = false;
      cards.forEach((c) => {
        (c.mat.uniforms.uFront.value as CanvasTexture | null)?.dispose();
        (c.mat.uniforms.uBack.value as CanvasTexture | null)?.dispose();
        c.mat.dispose();
      });
    };
  }, [camera, cards, textureScale]);

  // Screen rect of a card at the front (for the clip-path open and the genie target).
  useEffect(() => {
    const corner = new Vector3();
    workBridge.cardRect = (i: number): Rect | null => {
      const c = cards[i];
      if (!c || !group.current) return null;
      group.current.updateMatrixWorld();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        corner.set(x, y, 0).applyMatrix4(c.mesh.matrixWorld).project(camera);
        const px = ((corner.x + 1) / 2) * innerWidth, py = ((1 - corner.y) / 2) * innerHeight;
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
      // The texture includes the 3 px edge under the card: the slot is the card face above it.
      const k = (maxY - minY) / CARD_H;
      return { left: minX, top: minY, width: maxX - minX, height: maxY - minY - 3 * k };
    };
  }, [camera, cards]);

  // Genie: an overlay pass in screen pixels, drawn after the scene.
  const genie = useMemo(() => {
    const scene = new Scene();
    const cam = new OrthographicCamera(0, 1, 1, 0, -1, 1);
    const mat = new ShaderMaterial({
      vertexShader: genieVertex,
      fragmentShader: genieFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: null }, uT: { value: 0 }, uDown: { value: 1 },
        uFrom: { value: new Vector4() }, uTo: { value: new Vector4() }, uView: { value: new Vector2() },
      },
    });
    const mesh = new Mesh(new PlaneGeometry(1, 1, 40, 72), mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { scene, cam, mat, mesh, run: null as null | { t: number; panel: HTMLElement; hidden: boolean; resolve: () => void } };
  }, []);

  useEffect(() => {
    workBridge.genie = (panel, to) =>
      new Promise<void>((resolve) => {
        const tex = new CanvasTexture(snapshotPanel(panel, Math.min(2, gl.getPixelRatio())));
        tex.colorSpace = SRGBColorSpace;
        tex.minFilter = LinearFilter;
        tex.generateMipmaps = false;
        const u = genie.mat.uniforms;
        (u.uTex.value as CanvasTexture | null)?.dispose();
        u.uTex.value = tex;
        u.uFrom.value.set(0, 0, innerWidth, innerHeight);
        u.uTo.value.set(to.left, to.top, to.width, to.height);
        u.uDown.value = to.top + to.height / 2 > innerHeight / 2 ? 1 : 0;
        genie.run = { t: 0, panel, hidden: false, resolve };
      });
    return () => {
      workBridge.genie = null;
      genie.run?.resolve();
      genie.run = null;
    };
  }, [genie, gl]);

  useFrame((state, delta) => {
    const s = st.current;
    const g = group.current;
    if (!g || !s.ready) return;
    const dt = Math.min(Math.max(delta, 1 / 240), 1 / 30);
    const f = useFlight.getState();

    // Layout from the DOM list's box (cached; scroll offset from the store, so no forced layout).
    // Viewport top of the list: from the cached page position, or, when pinned, from where the sticky box is.
    const top = s.pin
      ? s.pin.secTop + Math.min(Math.max(f.scrollY - s.pin.secTop, 0), s.pin.span) + s.pin.rel - f.scrollY
      : s.geo.top - f.scrollY;
    const onScreen = top + s.geo.h > -200 && top < view.height + 200 && s.geo.w > 0;
    g.visible = onScreen;

    // Rotation: follow the drag, or spring to the requested card along the shortest way round.
    const dragging = !!s.drag?.live;
    const wheeling = performance.now() < s.wheelUntil;
    if (!dragging && !wheeling) {
      // The pinned scroll is the angle; a hold keeps the card you dragged/clicked to until scroll arrives.
      if (s.hold !== null && Math.abs(f.workScroll - s.hold) < 0.05) s.hold = null;
      const target = s.hold ?? f.workScroll;
      const acc = K_ROT * (target - s.rot) - C_ROT * s.vel;
      s.vel += acc * dt;
      s.rot += s.vel * dt;
    } else if (dragging) {
      const smp = s.drag!.samples;
      const a = smp[0], b = smp[smp.length - 1];
      s.vel = b.t > a.t ? -((b.x - a.x) / (b.t - a.t)) * 1000 / s.pxPerCard : 0;
    }

    let moving = dragging || wheeling || Math.abs(s.vel) > 0.01;

    if (onScreen) {
      // Front card size in px: as tall as the list's box allows, at the DOM card's proportions.
      const hPx = Math.max(120, s.geo.h * 0.74);
      const wPx = (hPx * CARD_W) / CARD_H;
      const ppw = (2 * DEPTH * Math.tan(MathUtils.degToRad(camera.fov / 2))) / view.height; // world per px
      const w = wPx * ppw, h = hPx * ppw;
      const r = (N * w * GAP) / (Math.PI * 2);
      s.pxPerCard = wPx * GAP;
      const cxPx = s.geo.left + s.geo.w / 2, cyPx = top + s.geo.h / 2 - 12;
      g.position.copy(camera.position);
      g.quaternion.copy(camera.quaternion);
      const cx = (cxPx - view.width / 2) * ppw, cy = -(cyPx - view.height / 2) * ppw;

      const frontIdx = wrap(Math.round(s.rot), N);
      const bend = MathUtils.clamp(s.vel * 0.09, -0.5, 0.5);
      const ca = MathUtils.clamp(Math.abs(s.vel) * 0.0009, 0, 0.0035); // a fringe, not a double image

      cards.forEach((c, i) => {
        const a = (i - s.rot) * STEP;
        const m = c.mesh;
        m.position.set(cx + Math.sin(a) * r, cy, -(DEPTH + r) + Math.cos(a) * r);
        m.scale.set(w, h, 1);

        // Flip: the front card, on hover or keyboard focus, once the cylinder has settled.
        const want = i === frontIdx && !dragging && Math.abs(s.vel) < 0.6 && (s.hover === i || workBridge.focused === i) && workBridge.hidden !== i ? 1 : 0;
        if (want && !c.back) {
          const t = new CanvasTexture(drawBack(PROJECTS[i], s.family, textureScale));
          t.colorSpace = SRGBColorSpace;
          t.minFilter = LinearFilter;
          t.generateMipmaps = false;
          c.mat.uniforms.uBack.value = t;
          c.mat.uniforms.uHasBack.value = 1;
          c.back = true;
        }
        c.flipV += (K_FLIP * (want - c.flip) - C_FLIP * c.flipV) * dt;
        c.flip += c.flipV * dt;
        if (Math.abs(c.flipV) > 0.01 || Math.abs(want - c.flip) > 0.002) moving = true;
        m.rotation.set(0, a + c.flip * Math.PI, 0);

        const u = c.mat.uniforms;
        u.uWidth.value = w;
        u.uBend.value = bend;
        u.uCA.value = ca;
        // Front half of the turntable only; the open card is out on the screen as a case study.
        // Never behind the readout's text: a card whose left edge crosses into the column left of the
        // turntable's box fades out (screen px), so the ring seems to come out from behind the words.
        const leftPx = cxPx + (Math.sin(a) * r) / ppw - wPx / 2;
        const intrude = MathUtils.smoothstep(s.geo.left - leftPx, -wPx * 0.04, wPx * 0.1);
        u.uAlpha.value = workBridge.hidden === i ? 0 : MathUtils.smoothstep(Math.cos(a), -0.2, 0.45) * (1 - intrude);
        u.uFocus.value = MathUtils.damp(u.uFocus.value, workBridge.focused === i && workBridge.hidden !== i ? 1 : 0, 14, dt);
        m.visible = u.uAlpha.value > 0.003;
        m.renderOrder = 2 + Math.round(Math.cos(a) * 10); // back to front
      });
    }

    activity.work = moving || !!genie.run;
  });

  // Genie pass: after the scene (priority 1) and the hero (2).
  useFrame((state, delta) => {
    const run = genie.run;
    if (run) {
      const dt = Math.min(Math.max(delta, 1 / 240), 1 / 30);
      run.t = Math.min(1, run.t + dt / 0.7);
      const u = genie.mat.uniforms;
      u.uT.value = run.t;
      u.uView.value.set(view.width, view.height);
      genie.cam.right = view.width;
      genie.cam.top = view.height;
      genie.cam.updateProjectionMatrix();
      const auto = state.gl.autoClear;
      state.gl.autoClear = false;
      state.gl.setRenderTarget(null);
      state.gl.render(genie.scene, genie.cam);
      state.gl.autoClear = auto;
      // Hide the DOM panel only once its GL twin is on screen: no blank frame between them.
      if (!run.hidden) {
        run.panel.style.visibility = "hidden";
        run.hidden = true;
      }
      if (run.t >= 1) {
        genie.run = null;
        run.resolve();
      }
    }
  }, 3);

  return (
    <group ref={group}>
      {cards.map((c, i) => (
        <primitive key={i} object={c.mesh} />
      ))}
    </group>
  );
}
