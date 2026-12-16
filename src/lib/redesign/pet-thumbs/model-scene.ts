// A building from Berlin Brutalism on a transparent canvas. It turns to
// follow the mouse over its card: across, about its up axis, up to
// TURN_RANGE either way of where it rests; up and down, tipping towards or
// away from you, up to TILT_TOP or TILT_BOTTOM. It glides there without spinning on or
// bouncing, and turns back when the mouse leaves. It keeps one size at every angle: sized to fill its card
// at rest, and where a turn takes it past the card, it spills over the page.
// The canvas reaches out exactly as far as the building ever does in that
// range, and lets clicks through.
//
// Rendered like the previews on the Berlin Brutalism site: its industrial_room
// HDRI, a warm key light from (1, 1, 1) casting shadows and a long (5°) lens.
// As there, the building and light stay put and the camera moves round them,
// so the shadows are drawn once rather than every frame. Frames are drawn
// only while it moves.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

export interface ModelOptions {
  model: string;
  hdri: string;
  /** model turn about its up axis, degrees (as in the site's data) */
  turn?: number;
  /** the angle it rests at, degrees */
  facing?: number;
  /** which way the camera looks from */
  view?: [number, number, number];
  /** share of the card the building fills at rest */
  fill?: number;
  /** px at the card's bottom the building keeps clear of at rest (for the
   *  caption); it fills, and centres in, the space above */
  clear?: number;
  onReady?: () => void;
  onError?: (err: unknown) => void;
}

export interface ModelScene {
  /** on screen or not */
  setRunning: (on: boolean) => void;
  dispose: () => void;
}

// how far it turns either way with the mouse at the card's edge
const TURN_RANGE = THREE.MathUtils.degToRad(35);
// seconds to cover most of the way (63%) to where the mouse says
const EASE = 0.14;
// how far it tips with the mouse at the card's top edge (looking down onto
// the roof) and at its bottom edge (looking up at it)
const TILT_TOP = THREE.MathUtils.degToRad(12);
const TILT_BOTTOM = THREE.MathUtils.degToRad(40);
const SAMPLES = 15; // the building's outline worked out across the turn
// and at these tilts
const TILTS = [-TILT_TOP, 0, TILT_BOTTOM / 2, TILT_BOTTOM];
const BLEED = 6; // px of spare canvas past the building's furthest reach

type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

export function mountModel(canvas: HTMLCanvasElement, opts: ModelOptions): ModelScene {
  // the card: it sets the size, and the mouse over it turns the building
  const card = canvas.parentElement as HTMLElement;

  // Antialiased. Multisampling at the full Retina 2x made the card stutter,
  // so on Retina screens it draws at 1.5x.
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  // Neutral keeps the paint colours true (ACES dulled the blue); the exposure
  // brings it up to the brightness of the site's cover render
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.5;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  // plain PCF takes a blur radius (the "soft" kind doesn't); the shadows
  // are drawn once, so a wide, soft blur costs nothing per frame
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(5, 1, 1, 4000);
  // the camera rides on these: the rig turns about the building's up axis,
  // and inside it the tilt swings the camera up and down, about the view's
  // own horizontal axis
  const rig = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(camera);
  rig.add(tilt);
  scene.add(rig);

  // a directional light where the site has its spot light: same direction,
  // without the cone edge that showed across the building on a small card
  const key = new THREE.DirectionalLight(0xcdd1c9, 1.3 * Math.PI);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  // shade, not black: a little of the light still reaches into shadow
  key.shadow.intensity = 0.8;
  scene.add(key, key.target);

  const view = new THREE.Vector3(...(opts.view ?? [140, 60, 100])).normalize();
  const forward = view.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const facing = THREE.MathUtils.degToRad(opts.facing ?? 0);

  let outlines: Bounds[] = []; // the building's outline at each sampled angle
  let rest: Bounds | null = null; // and at the angle it rests at
  let shown = false;
  let disposed = false;
  let raf = 0;
  let last = 0;
  // where it's turned to, and where the mouse wants it
  let yaw = facing;
  let target = facing;
  let pitch = 0;
  let targetPitch = 0;

  function place() {
    rig.rotation.y = -yaw;
    tilt.quaternion.setFromAxisAngle(right, pitch);
    rig.updateMatrixWorld();
  }

  function draw() {
    if (rest) renderer.render(scene, camera);
  }

  // Size the building to fill the card at rest, then grow the canvas past
  // the card by as much as the building ever reaches beyond it.
  function layout() {
    const w = card.clientWidth;
    const h = card.clientHeight;
    if (!w || !h || !rest) return;
    const fill = opts.fill ?? 0.92;
    const clear = opts.clear ?? 0;
    // pixels per world unit
    const s = Math.min(
      (w * fill) / (rest.maxX - rest.minX),
      ((h - clear) * fill) / (rest.maxY - rest.minY),
    );
    const cx = (rest.minX + rest.maxX) / 2;
    const cy = (rest.minY + rest.maxY) / 2;
    let reachX = 0;
    let reachY = 0;
    for (const b of outlines) {
      reachX = Math.max(reachX, cx - b.minX, b.maxX - cx);
      reachY = Math.max(reachY, cy - b.minY, b.maxY - cy);
    }
    const ox = Math.max(0, Math.ceil(reachX * s - w / 2) + BLEED);
    // the building's centre sits clear / 2 above the card's
    const oy = Math.max(0, Math.ceil(reachY * s + clear / 2 - h / 2) + BLEED);
    canvas.style.inset = `${-oy}px ${-ox}px`;
    canvas.style.width = `${w + ox * 2}px`;
    canvas.style.height = `${h + oy * 2}px`;

    const W = w + ox * 2;
    const H = h + oy * 2;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // far enough that the canvas's height spans H / s world units
    const dist = H / s / (2 * tan);
    const aim = right
      .clone()
      .multiplyScalar(cx)
      .addScaledVector(up, cy - clear / 2 / s);
    camera.position.copy(aim).addScaledVector(view, dist);
    camera.near = dist / 10;
    camera.far = dist * 10;
    camera.updateProjectionMatrix();
    camera.lookAt(aim); // the rig isn't turned yet: this is in its space
    place();
  }

  const ro = new ResizeObserver(() => {
    rig.rotation.y = 0;
    tilt.quaternion.identity();
    rig.updateMatrixWorld();
    layout();
    draw();
  });
  ro.observe(card);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envLoad = new RGBELoader().loadAsync(opts.hdri).then((hdr) => {
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
  });

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modelLoad = loader.loadAsync(opts.model).then((gltf) => {
    const model = gltf.scene;
    model.rotation.y = THREE.MathUtils.degToRad(opts.turn ?? 0);
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.material.side = THREE.FrontSide;
        child.material.transparent = false;
      }
    });
    // centre it on the origin, which the camera turns about
    const box = new THREE.Box3().setFromObject(model);
    model.position.sub(box.getCenter(new THREE.Vector3()));
    scene.add(model);
    model.updateMatrixWorld(true);
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;

    // the light's shadow camera, just around the building
    key.position.set(1, 1, 1).normalize().multiplyScalar(radius * 3);
    const cam = key.shadow.camera;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = radius * 0.5;
    cam.far = radius * 6;
    cam.updateProjectionMatrix();
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = radius * 0.004;

    // Every other vertex, projected onto the view plane at each sampled
    // angle and at rest. The lens is so long (5°) that a flat projection is
    // near enough.
    const pts: number[] = [];
    const v = new THREE.Vector3();
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const pos = child.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i += 2) {
        v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
        pts.push(v.x, v.y, v.z);
      }
    });
    const q = new THREE.Quaternion();
    const outline = (a: number, p = 0): Bounds => {
      const c = Math.cos(a);
      const n = Math.sin(a);
      // the camera tipped by p: its up is tipped with it (its right isn't)
      const tUp = up.clone().applyQuaternion(q.setFromAxisAngle(right, p));
      const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (let i = 0; i < pts.length; i += 3) {
        // the building turned by a: the same as the camera turned by -a
        const x = pts[i] * c + pts[i + 2] * n;
        const y = pts[i + 1];
        const z = -pts[i] * n + pts[i + 2] * c;
        const sx = x * right.x + y * right.y + z * right.z;
        const sy = x * tUp.x + y * tUp.y + z * tUp.z;
        if (sx < b.minX) b.minX = sx;
        if (sx > b.maxX) b.maxX = sx;
        if (sy < b.minY) b.minY = sy;
        if (sy > b.maxY) b.maxY = sy;
      }
      return b;
    };
    outlines = TILTS.flatMap((t) =>
      Array.from({ length: SAMPLES }, (_, s) =>
        outline(facing - TURN_RANGE + (s / (SAMPLES - 1)) * TURN_RANGE * 2, t),
      ),
    );
    rest = outline(facing);
  });

  Promise.all([envLoad, modelLoad])
    .then(() => {
      rig.rotation.y = 0;
      tilt.quaternion.identity();
      rig.updateMatrixWorld();
      layout();
      renderer.shadowMap.needsUpdate = true;
      // compile the shaders before the first frame is due, so it doesn't hitch
      return renderer.compileAsync(scene, camera);
    })
    .then(() => {
      if (disposed) return;
      draw();
      opts.onReady?.();
    })
    .catch((err) => opts.onError?.(err));

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const k = 1 - Math.exp(-dt / EASE);
    yaw += (target - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    if (Math.abs(target - yaw) < 1e-4) yaw = target;
    if (Math.abs(targetPitch - pitch) < 1e-4) pitch = targetPitch;
    place();
    draw();
    raf = settled() ? 0 : requestAnimationFrame(frame);
  }

  const settled = () => yaw === target && pitch === targetPitch;

  // start drawing frames, if not already
  function wake() {
    if (raf || !rest || !shown) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // follow the mouse across the card ---------------------------------------------

  // the whole card (its link), not just the box the building sits in
  const over = (card.closest("a") as HTMLElement | null) ?? card;

  function move(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const r = over.getBoundingClientRect();
    const u = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    const w = THREE.MathUtils.clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    target = facing + u * TURN_RANGE;
    targetPitch = w * (w < 0 ? TILT_TOP : TILT_BOTTOM);
    wake();
  }

  function leave() {
    target = facing;
    targetPitch = 0;
    wake();
  }

  over.addEventListener("pointermove", move);
  over.addEventListener("pointerleave", leave);

  return {
    setRunning(on) {
      shown = on;
      if (!on) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!settled()) wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      over.removeEventListener("pointermove", move);
      over.removeEventListener("pointerleave", leave);
      ro.disconnect();
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            for (const val of Object.values(m)) if (val instanceof THREE.Texture) val.dispose();
            m.dispose();
          }
        }
      });
      key.shadow.map?.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
