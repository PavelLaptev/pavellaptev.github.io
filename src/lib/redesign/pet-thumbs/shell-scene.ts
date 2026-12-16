// Markdown Theme Shell's shell, in 3D: a nautilus in satin black, pink
// inside its mouth. Its edges catch the colours of the cards either side
// of it, as a glossy thing on a table would. It turns a little to follow
// the mouse over its card and turns
// back when the mouse leaves; otherwise it keeps still, and frames are
// drawn only while it moves.
//
// The shell grows as a real one does: a tube swept round a logarithmic
// spiral, growing by the same factor (GROWTH) every turn. Each whorl wraps
// the one before; the tube's section is sized so that its inner edge just
// meets the last whorl's outer edge, as on a nautilus.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export interface ShellScene {
  /** on screen or not */
  setRunning: (on: boolean) => void;
  dispose: () => void;
}

const BLACK = "#0b0b0b";
const INSIDE = "#ff9fae";
const SIBLING = 2.4; // how brightly a neighbouring card's colour shows on its edge

const GROWTH = 3; // how much bigger the tube gets each turn
const TURNS = 3.6; // turns drawn, back from the mouth
const TALL = 0.5; // the tube's half height (in the spiral's plane), as a share of its distance from the middle
const WIDE = 0.42; // its half width, across the spiral's plane
const SPREAD = 2 * TALL; // its middle's distance, so it just meets the whorl before
const RIDGES = 46; // faint growth lines, a turn
const SEGMENTS = [Math.round(TURNS * 140), 72]; // round the spiral, and round the tube

const FACING = new THREE.Euler(THREE.MathUtils.degToRad(-12), THREE.MathUtils.degToRad(-24), THREE.MathUtils.degToRad(8));
const TURN = 0.4; // radians it turns either way with the mouse at the card's edge
const TIP = 0.22; // and tips, at the top or bottom edge
const EASE = 0.1; // share of the way it catches up a frame
const FILL = 1; // share of the canvas it fills, across or up, whichever runs out first

/** the shell's surface */
function nautilus() {
  const [nt, np] = SEGMENTS;
  const k = Math.log(GROWTH) / (Math.PI * 2);
  const pos: number[] = [];
  for (let i = 0; i <= nt; i++) {
    const t = i / nt;
    const theta = (t - 1) * TURNS * Math.PI * 2; // the mouth at 0
    const ridge = 1 + 0.006 * Math.sin(theta * RIDGES);
    const scale = Math.exp(k * theta);
    const out = [Math.cos(theta), Math.sin(theta)]; // away from the middle
    for (let j = 0; j <= np; j++) {
      const phi = (j / np) * Math.PI * 2; // 0 at the outer edge
      const r = scale * (SPREAD + TALL * ridge * Math.cos(phi));
      const z = scale * WIDE * ridge * Math.sin(phi);
      pos.push(r * out[0], r * out[1], z);
    }
  }
  const index: number[] = [];
  const row = np + 1;
  for (let i = 0; i < nt; i++)
    for (let j = 0; j < np; j++) {
      const a = i * row + j;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function mountShell(canvas: HTMLCanvasElement): ShellScene {
  const box = canvas.parentElement as HTMLElement;
  const card = (box.closest("a") as HTMLElement | null) ?? box;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1.1; // black shows only what it reflects
  const key = new THREE.DirectionalLight("#fff", 2.3);
  key.position.set(-2.5, 3.5, 4);
  scene.add(key);
  // the cards beside it, in the light from either side, just behind it
  const neighbours = [card.previousElementSibling, card.nextElementSibling];
  neighbours.forEach((el, side) => {
    const glow = el instanceof HTMLElement ? el.dataset.glow : undefined;
    if (!glow) return;
    const light = new THREE.DirectionalLight(glow, SIBLING);
    light.position.set(side ? 4 : -4, 0.6, -1.6);
    scene.add(light);
  });

  const geometry = nautilus();
  const porcelain = new THREE.MeshPhysicalMaterial({
    color: BLACK,
    roughness: 0.55,
    clearcoat: 0.35,
    clearcoatRoughness: 0.45,
    side: THREE.FrontSide,
  });
  const inside = new THREE.MeshPhysicalMaterial({ color: INSIDE, roughness: 0.4, side: THREE.BackSide });
  const shell = new THREE.Group();
  shell.add(new THREE.Mesh(geometry, porcelain), new THREE.Mesh(geometry, inside));

  // centred, and turned a little to show its width
  const b = new THREE.Box3().setFromObject(shell);
  const middle = b.getCenter(new THREE.Vector3());
  shell.position.copy(middle).negate();
  const facing = new THREE.Group();
  facing.add(shell);
  facing.rotation.copy(FACING);
  const turn = new THREE.Group();
  turn.add(facing);
  scene.add(turn);
  // its size as it faces the camera
  turn.updateMatrixWorld(true);
  const seen = new THREE.Box3().setFromObject(turn, true);
  const size = seen.getSize(new THREE.Vector3());
  // and centred as seen, not as it lay
  const offset = seen.getCenter(new THREE.Vector3());
  turn.position.sub(offset);

  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
  const fit = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    const across = Math.atan(Math.tan(half) * camera.aspect);
    const d = Math.max(size.y / 2 / Math.tan(half), size.x / 2 / Math.tan(across)) / FILL;
    camera.position.set(0, 0, d + size.z / 2);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  // where the mouse says, and where it is
  const aim = { x: 0, y: 0 };
  const at = { x: 0, y: 0 };
  let raf = 0;
  let running = false;
  const draw = () => {
    turn.rotation.set(at.y, at.x, 0);
    renderer.render(scene, camera);
  };
  const frame = () => {
    at.x += (aim.x - at.x) * EASE;
    at.y += (aim.y - at.y) * EASE;
    draw();
    const still = Math.abs(aim.x - at.x) < 1e-4 && Math.abs(aim.y - at.y) < 1e-4;
    raf = still || !running ? 0 : requestAnimationFrame(frame);
  };
  const go = () => {
    if (running && !raf) raf = requestAnimationFrame(frame);
  };
  const onMove = (e: PointerEvent) => {
    const r = card.getBoundingClientRect();
    aim.x = ((e.clientX - r.left) / r.width - 0.5) * 2 * TURN;
    aim.y = ((e.clientY - r.top) / r.height - 0.5) * 2 * TIP;
    go();
  };
  const onLeave = () => {
    aim.x = aim.y = 0;
    go();
  };
  card.addEventListener("pointermove", onMove);
  card.addEventListener("pointerleave", onLeave);
  const ro = new ResizeObserver(() => {
    fit();
    draw();
  });
  ro.observe(canvas);
  fit();
  draw();

  return {
    setRunning(on) {
      running = on;
      if (on) go();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
      geometry.dispose();
      porcelain.dispose();
      inside.dispose();
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
