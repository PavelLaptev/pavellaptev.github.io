// A little WebGL magazine for the digest list. Each hovered issue brings in
// its own magazine: it pops in at a random angle, slant and size
// (with a hop and a shake), open on a full-bleed spread of its first link
// image, and at once turns through two more spreads laid out with more of
// its images (see SLOTS). A turning
// page bends like paper (a circular arc whose free edge lags the spine, the
// bottom corner leading), with a soft sheen and a darker gutter; the open
// pages rise off the spine like a real spread.
//
// One renderer; it only draws while something moves.

import * as THREE from "three";

export type MagIssue = {
  slug: string;
  number: number;
  month: string; // "Nov 2026"
  images: string[]; // up to six, one per page
};

export type Magazine = {
  // bring in this issue's magazine
  open(issue: MagIssue): void;
  close(): void;
  nudge(dx: number, dy: number): void; // cursor movement, px: it sways with it
  dispose(): void;
};

const RADIUS = 0.035; // the pages' outer corners
const W = 0.86; // page width (the spine is x = 0)
const H = 1.18;
const TEX_W = 430;
const TEX_H = 590;

// timings, ms
const APPEAR = 360;
// how far the open pages rise off the spine (rad); it eases flatter while a
// page passes over and springs back after
const REST = 0.3;
const TURN_FOR = 420;
const SPREADS = 3; // per issue: opens on the first, turns to the third

const PAPER = "#efede6";

// The shape of a page, shared by the pages and the page block's edges.
// A page is a curve out from the spine; phi is its angle at distance t:
//   th          where it leaves the spine (0 lying right, PI lying left)
//   k * t       a steady bend: an open page rises off the spine and flattens
//               (uRest); a turning page's free edge lags; a flap (uFlap)
//               lifts or drops the outer edge
//   rip * sin   a soft ripple through a turning page, so it reads as floppy
// The curve is walked in steps, as the ripple has no closed form.
const curveChunk = /* glsl */ `
  uniform float uTurn;   // 0: lying right .. 1: lying left
  uniform float uRest;   // how far an open page rises off the spine, rad
  uniform float uFlap;   // + lifts the outer edge, - drops it
  uniform float uRipple; // how floppy a turning page is

  const float PI = 3.14159265;
  const float W = ${W.toFixed(3)};
  const float H = ${H.toFixed(3)};
  const int STEPS = 18;

  // v: 0 at the bottom of the page, 1 at the top
  vec3 pageCurve(float s, float y, float v, out float phi) {
    float th = uTurn * PI;
    float lift = sin(th);
    float side = cos(th); // 1 lying right, -1 lying left
    th += uRest * side;
    // the bottom corner leads, as if turned by it
    th = clamp(th + 0.36 * lift * (0.5 - v), 0.0, PI);
    float k = (-1.25 * lift - 0.85 * uRest * side + uFlap * side) / W;
    float rip = uRipple * lift;

    vec2 at = vec2(0.0);
    float ds = s / float(STEPS);
    for (int i = 0; i < STEPS; i++) {
      float t = (float(i) + 0.5) * ds;
      float a = th + k * t + rip * sin(PI * t / W);
      at += vec2(cos(a), sin(a)) * ds;
    }
    phi = th + k * s + rip * sin(PI * s / W);
    return vec3(at.x, y, at.y);
  }
`;

const vertexShader = /* glsl */ `
  ${curveChunk}
  uniform float uZ; // stacking offset, so sheets don't fight
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    vUv = uv;
    float phi;
    vec3 p = pageCurve(uv.x * W, position.y, uv.y, phi);
    p.z += uZ;
    vNormal = normalize(normalMatrix * vec3(-sin(phi), 0.0, cos(phi)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  const float R = ${RADIUS.toFixed(3)};
  uniform sampler2D uFront;
  uniform sampler2D uBack;
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    // round the outer corners (the spine's stay square)
    vec2 q = vec2(vUv.x * ${W.toFixed(3)}, vUv.y * ${H.toFixed(3)});
    vec2 corner = vec2(${W.toFixed(3)} - R, clamp(q.y, R, ${H.toFixed(3)} - R));
    if (q.x > corner.x && distance(q, corner) > R) discard;

    vec3 n = normalize(vNormal);
    vec3 c;
    if (gl_FrontFacing) {
      c = texture2D(uFront, vUv).rgb;
    } else {
      c = texture2D(uBack, vec2(1.0 - vUv.x, vUv.y)).rgb;
      n = -n;
    }
    vec3 light = normalize(vec3(-0.35, 0.55, 1.0));
    float diffuse = 0.6 + 0.4 * max(dot(n, light), 0.0);
    vec3 halfway = normalize(light + vec3(0.0, 0.0, 1.0));
    float sheen = pow(max(dot(n, halfway), 0.0), 70.0) * 0.16;
    // the gutter: the paper darkens into the spine
    float gutter = mix(0.7, 1.0, smoothstep(0.0, 0.13, vUv.x));
    gl_FragColor = vec4(c * diffuse * gutter + sheen, 1.0);
  }
`;

// The magazine's thickness: the cut edges of the page block, under each
// open page, round its free edges and corners. They follow the open
// page's curve off the spine and run THICK below it, drawn as fine page
// lines that darken into the cover at the bottom.
const THICK = 0.05;

const edgeVertex = /* glsl */ `
  ${curveChunk}
  varying float vDepth;
  varying float vLight;

  const float R = ${RADIUS.toFixed(3)};

  void main() {
    // one strip round the page's free edges: along the bottom, round the
    // corner, up the outer side, round the top corner, back along the top.
    // uv.x runs down the block, uv.y along that path.
    float L1 = W - R;
    float A = PI * R / 2.0;
    float L2 = H - 2.0 * R;
    float t = uv.y * (2.0 * L1 + 2.0 * A + L2);
    float s;
    float y;
    if (t < L1) {
      s = t; y = -H / 2.0; vLight = 0.78;
    } else if (t < L1 + A) {
      float a = (t - L1) / R - PI / 2.0;
      s = W - R + R * cos(a); y = -H / 2.0 + R + R * sin(a);
      vLight = mix(0.78, 0.92, (t - L1) / A);
    } else if (t < L1 + A + L2) {
      s = W; y = -H / 2.0 + R + (t - L1 - A); vLight = 0.92;
    } else if (t < L1 + 2.0 * A + L2) {
      float a = (t - L1 - A - L2) / R;
      s = W - R + R * cos(a); y = H / 2.0 - R + R * sin(a); vLight = 0.92;
    } else {
      s = W - R - (t - L1 - 2.0 * A - L2); y = H / 2.0; vLight = 0.92;
    }
    float d = uv.x;
    vDepth = d;

    float phi;
    vec3 p = pageCurve(s, y, y / H + 0.5, phi);
    p.z -= d * ${THICK.toFixed(3)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const edgeFragment = /* glsl */ `
  varying float vDepth;
  varying float vLight; // the bottom edge catches less light than the side

  void main() {
    // fine page lines
    float n = vDepth * 26.0;
    float line = smoothstep(0.35, 0.65, abs(fract(n) - 0.5) * 2.0);
    vec3 paper = mix(vec3(0.94, 0.93, 0.9), vec3(0.8, 0.79, 0.75), line * 0.55);
    // into the cover at the bottom
    paper = mix(paper, vec3(0.72, 0.7, 0.62), smoothstep(0.86, 0.96, vDepth));
    gl_FragColor = vec4(paper * vLight, 1.0);
  }
`;

// ---------- page pictures ----------

// Each spread has its own layout, drawn on one canvas two pages wide and
// then cut into its pages:
//   0  one image, full bleed across both pages
//   1  one image on the left page; two stacked on the right
//   2  four images, two stacked on each page
// every picture bleeds off the page edges
// SLOTS says which of the issue's images each spread uses.
const SLOTS = [[0], [1, 2, 3], [4, 5, 6, 7]];

// cover-crop an image into a frame (paper-grey until it loads)
function fit(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, x: number, y: number, w: number, h: number) {
  if (!img || !img.naturalWidth) {
    ctx.fillStyle = "#dcd9cf";
    ctx.fillRect(x, y, w, h);
    return;
  }
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

function layout(ctx: CanvasRenderingContext2D, n: number, imgs: (HTMLImageElement | null)[]) {
  const SW = TEX_W * 2;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SW, TEX_H);
  // full bleed: no margins, and stacked pictures meet edge to edge
  const m = 0; // outer margin
  const g = 0; // inner margin, by the spine
  const gap = 0;
  // two frames stacked on one page
  const stack = (x0: number, a: HTMLImageElement | null, b: HTMLImageElement | null, left: boolean) => {
    const x = x0 + (left ? m : g);
    const w = TEX_W - m - g;
    const h = (TEX_H - m * 2 - gap) / 2;
    fit(ctx, a, x, m, w, h);
    fit(ctx, b, x, m + h + gap, w, h);
  };
  if (n === 0) {
    fit(ctx, imgs[0], 0, 0, SW, TEX_H);
  } else if (n === 1) {
    fit(ctx, imgs[0], 0, 0, TEX_W, TEX_H);
    stack(TEX_W, imgs[1], imgs[2], false);
  } else {
    stack(0, imgs[0], imgs[1], true);
    stack(TEX_W, imgs[2], imgs[3], false);
  }
}

// ---------- the scene ----------

// the page leaves at once and slows as it lands, in step with the hop
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

type Spread = { left: THREE.Texture; right: THREE.Texture };

// Every hover throws the magazine down fresh: a random slant, lean back,
// turn and size, a random way to shake, and its drift starting anywhere.
type Pose = { z: number; x: number; y: number; s: number };
const r = (lo: number, hi: number) => lo + (hi - lo) * Math.random();
const randomPose = (): Pose => ({ z: r(-0.24, 0.14), x: r(-0.56, -0.28), y: r(-0.06, 0.34), s: r(0.93, 1.05) });

// a springy step toward a pose: a little overshoot, then still
// (quick enough to settle with the page turn, not after it)
const POSE_PULL = 0.2;
const POSE_DAMP = 0.7;

export function mountMagazine(canvas: HTMLCanvasElement, opts: { still?: boolean } = {}): Magazine {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const { clientWidth: cw, clientHeight: ch } = canvas;
  renderer.setSize(cw, ch, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, cw / ch, 0.1, 20);
  camera.position.set(0, 0, 4.6);

  const mag = new THREE.Group();
  scene.add(mag);

  const geometry = new THREE.PlaneGeometry(W, H, 36, 1);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const blank = new THREE.DataTexture(new Uint8Array([239, 237, 230, 255]), 1, 1);
  blank.needsUpdate = true;

  function sheet(turn: number, z: number) {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      uniforms: {
        uTurn: { value: turn },
        uZ: { value: z },
        uRest: { value: REST },
        uFlap: { value: 0 },
        uRipple: { value: 0 },
        uFront: { value: blank },
        uBack: { value: blank },
      },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mag.add(mesh);
    return { material, mesh };
  }

  // the open spread: a page lying on each side, and the sheet that turns
  // over them (a turned sheet shows its back, so the left page is a back)
  const leftPage = sheet(1, 0).material;
  const rightPage = sheet(0, 0).material;
  const leaf = sheet(0, 0.004);
  leaf.mesh.visible = false;
  leaf.material.uniforms.uRipple.value = opts.still ? 0 : 0.32; // a little floppy in the air

  // the page block's edges, under each side (see THICK)
  const edgeGeometry = new THREE.PlaneGeometry(1, 1, 4, 160);
  const edges = [1, 0].map((turn) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: edgeVertex,
      fragmentShader: edgeFragment,
      side: THREE.DoubleSide,
      uniforms: {
        uTurn: { value: turn },
        uRest: { value: REST },
        uFlap: { value: 0 },
        uRipple: { value: 0 },
      },
    });
    mag.add(new THREE.Mesh(edgeGeometry, material));
    return material;
  });

  // each issue's spread, the last six issues kept
  const cache = new Map<string, Spread>();
  function spreadOf(issue: MagIssue, n: number): Spread {
    const key = `${issue.slug}#${n}`;
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      return hit;
    }
    const pages = [true, false].map((isLeft) => {
      const c = document.createElement("canvas");
      c.width = TEX_W;
      c.height = TEX_H;
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = anisotropy;
      return { ctx: c.getContext("2d")!, tex, isLeft };
    });
    // the whole spread, drawn once, then cut into its two pages
    const whole = document.createElement("canvas");
    whole.width = TEX_W * 2;
    whole.height = TEX_H;
    const wctx = whole.getContext("2d")!;
    const slots = SLOTS[n % SLOTS.length];
    const imgs: (HTMLImageElement | null)[] = slots.map(() => null);
    const draw = () => {
      layout(wctx, n % SLOTS.length, imgs);
      for (const p of pages) {
        p.ctx.drawImage(whole, p.isLeft ? 0 : TEX_W, 0, TEX_W, TEX_H, 0, 0, TEX_W, TEX_H);
        p.tex.needsUpdate = true;
      }
    };
    draw();
    // (an issue with fewer images repeats some)
    slots.forEach((k, i) => {
      const src = issue.images.length ? issue.images[k % issue.images.length] : "";
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        imgs[i] = img;
        draw();
        wake();
      };
      img.src = src;
    });
    const [left, right] = pages.map((p) => p.tex);
    const spread = { left, right };
    cache.set(key, spread);
    // keep the last few issues' spreads, never one in use
    while (cache.size > SPREADS * 4) {
      const [oldest, old] = cache.entries().next().value!;
      if (old === current || old === target || queue.includes(old)) break;
      cache.delete(oldest);
      old.left.dispose();
      old.right.dispose();
    }
    return spread;
  }

  let current: Spread | null = null; // what lies open
  let target: Spread | null = null; // what the turning sheet brings
  let queue: Spread[] = []; // the spreads still to turn to
  let dir: 1 | -1 = 1;
  let turnedAt = -Infinity;
  let shownAt = -Infinity;
  let shown = false;
  let sway = 0; // radians, eased toward the cursor's push
  let push = 0;
  let tip = 0; // the same, up and down
  let pushY = 0;
  let aim: Pose = { z: 0, x: -0.42, y: 0.14, s: 1 }; // the hovered issue's pose
  const pose: Pose = { ...aim }; // where it is now
  const speed: Pose = { z: 0, x: 0, y: 0, s: 0 };
  let rest = REST;
  let restSpeed = 0;
  // the open pages' flaps: a quick cursor lifts their outer edges
  const flap = { left: 0, right: 0 };
  const flapSpeed = { left: 0, right: 0 };
  // a hop for each new issue: kicked, then sprung back with a wobble
  let phase = 0; // where the drift starts, s
  let hop = 0;
  let hopSpeed = 0;
  // and a shake: a stiff, well-damped spring, so it snaps over and back
  // once (peak in ~2 frames, settled in ~150ms) instead of wobbling
  let shake = 0;
  let shakeSpeed = 0;

  function lay(s: Spread) {
    leftPage.uniforms.uBack.value = s.left;
    rightPage.uniforms.uFront.value = s.right;
  }

  // set up a turn from `current` to `target`
  function beginTurn(now: number) {
    if (!current || !target) return;
    const m = leaf.material;
    if (dir === 1) {
      // the right page lifts and lands on the left, the new right under it
      m.uniforms.uFront.value = current.right;
      m.uniforms.uBack.value = target.left;
      leftPage.uniforms.uBack.value = current.left;
      rightPage.uniforms.uFront.value = target.right;
    } else {
      // the left page lifts and lands on the right, the new left under it
      m.uniforms.uBack.value = current.left;
      m.uniforms.uFront.value = target.right;
      leftPage.uniforms.uBack.value = target.left;
      rightPage.uniforms.uFront.value = current.right;
    }
    // lay the sheet where this turn starts before it shows: otherwise, right
    // after a turn, it would draw a frame still where the last one ended,
    // and the page under it would flash through
    m.uniforms.uTurn.value = dir === 1 ? 0 : 1;
    leaf.mesh.visible = true;
    turnedAt = now;
  }

  function endTurn(now: number) {
    if (target) {
      current = target;
      lay(current);
    }
    target = null;
    leaf.mesh.visible = false;
    // and straight on to the next page, if there is one
    const next = queue.shift();
    if (next) {
      target = next;
      beginTurn(now);
    }
  }

  function frame(now: number) {
    const a = opts.still ? 1 : clamp01((now - shownAt) / APPEAR);
    const pop = easeOutBack(a);

    // spring toward the hovered issue's pose
    let moving = false;
    for (const k of ["z", "x", "y", "s"] as const) {
      if (opts.still) pose[k] = aim[k];
      speed[k] = (speed[k] + (aim[k] - pose[k]) * POSE_PULL) * POSE_DAMP;
      pose[k] += speed[k];
      if (Math.abs(aim[k] - pose[k]) > 0.001 || Math.abs(speed[k]) > 0.001) moving = true;
    }

    push *= 0.9;
    pushY *= 0.9;
    sway += (Math.max(-0.5, Math.min(0.5, push * 0.02)) - sway) * 0.14;
    tip += (Math.max(-0.3, Math.min(0.3, pushY * 0.016)) - tip) * 0.14;

    // a slow drift while it shows, as if held in a hand
    const held = opts.still ? 0 : (now - shownAt) / 1000 + phase;
    const drift = {
      z: 0.035 * Math.sin(held * 1.3),
      x: 0.05 * Math.sin(held * 0.9 + 1.1),
      y: 0.06 * Math.sin(held * 0.7 + 2.3),
      lift: 0.035 * Math.sin(held * 1.1 + 0.4),
    };

    hopSpeed = (hopSpeed - hop * 0.45) * 0.6;
    hop += hopSpeed;
    shakeSpeed = (shakeSpeed - shake * 0.7) * 0.55;
    shake += shakeSpeed;
    if (opts.still) hop = shake = 0;

    // it turns in to the pose when it first shows
    mag.scale.setScalar(pose.s * (0.85 + 0.15 * pop) * (1 + 0.07 * hop));
    mag.rotation.z = pose.z - 0.22 * (1 - pop) + drift.z + shake;
    mag.rotation.x = pose.x + tip + drift.x;
    mag.rotation.y = pose.y + sway + drift.y;
    mag.position.y = drift.lift + 0.09 * hop;

    let turning = false;
    let flatten = 0;
    if (target) {
      const u = opts.still ? 1 : easeOut(clamp01((now - turnedAt) / TURN_FOR));
      leaf.material.uniforms.uTurn.value = dir === 1 ? u : 1 - u;
      flatten = Math.sin(u * Math.PI);
      if (u >= 1) endTurn(now);
      else turning = true;
    }
    // the spread breathes: flatter as a page passes, springing back after
    const restAim = REST * (1 - 0.45 * flatten);
    restSpeed = (restSpeed + (restAim - rest) * 0.16) * 0.72;
    rest += restSpeed;
    if (opts.still) rest = REST;
    for (const m of [leftPage, rightPage, leaf.material, ...edges]) m.uniforms.uRest.value = rest;

    // flaps: a quick cursor lifts the outer edges, like paper catching air
    const air = opts.still ? 0 : Math.min(0.22, Math.abs(push) * 0.006 + Math.abs(pushY) * 0.005);
    let flapping = false;
    for (const k of ["left", "right"] as const) {
      flapSpeed[k] = (flapSpeed[k] + (air - flap[k]) * 0.18) * 0.68; // settles, barely wobbles
      flap[k] += flapSpeed[k];
      if (opts.still) flap[k] = 0;
      if (Math.abs(flap[k] - air) > 0.002 || Math.abs(flapSpeed[k]) > 0.002) flapping = true;
    }
    leftPage.uniforms.uFlap.value = edges[0].uniforms.uFlap.value = flap.left;
    rightPage.uniforms.uFlap.value = edges[1].uniforms.uFlap.value = flap.right;
    // the turning sheet takes the flap of the side it leaves, then of the
    // side it lands on, so the page under it never pokes through
    {
      const u = leaf.material.uniforms.uTurn.value as number;
      leaf.material.uniforms.uFlap.value = flap.right * (1 - u) + flap.left * u;
    }
    const breathing = Math.abs(restAim - rest) > 0.001 || Math.abs(restSpeed) > 0.001;

    renderer.render(scene, camera);

    // it drifts, so it keeps drawing while it shows
    const settling = !opts.still || Math.abs(sway) > 0.002 || Math.abs(push) > 0.5;
    return shown && (a < 1 || turning || settling || moving || breathing || Math.abs(hop) > 0.001 || Math.abs(shake) > 0.001 || flapping);
  }

  let raf = 0;
  function loop(now: number) {
    raf = frame(now) ? requestAnimationFrame(loop) : 0;
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(loop);
  }

  return {
    open(issue) {
      const now = performance.now();
      const count = Math.max(1, Math.min(SPREADS, issue.images.length));
      const spreads = Array.from({ length: count }, (_, n) => spreadOf(issue, n));
      // a new magazine: open on its first spread, the rest to turn to
      target = null;
      leaf.mesh.visible = false;
      current = spreads[0];
      lay(current);
      queue = spreads.slice(1);
      const first = queue.shift();
      if (first) {
        target = first;
        dir = 1;
        beginTurn(now);
      }
      // it pops in at this issue's pose, with a hop and a shake
      shown = true;
      shownAt = now;
      aim = randomPose();
      phase = r(0, 100);
      Object.assign(pose, aim);
      Object.assign(speed, { z: 0, x: 0, y: 0, s: 0 });
      hop = shake = 0;
      flap.left = flap.right = 0;
      flapSpeed.left = 0.06;
      flapSpeed.right = 0.04;
      hopSpeed = 0.5;
      shakeSpeed = r(0.1, 0.16) * (Math.random() < 0.5 ? -1 : 1);
      wake();
    },
    close() {
      shown = false;
    },
    nudge(dx, dy) {
      if (opts.still) return;
      push += dx;
      pushY += dy;
      if (shown) wake();
    },
    dispose() {
      cancelAnimationFrame(raf);
      cache.forEach((sp) => {
        sp.left.dispose();
        sp.right.dispose();
      });
      geometry.dispose();
      [leftPage, rightPage, leaf.material].forEach((m) => m.dispose());
      edges.forEach((m) => m.dispose());
      edgeGeometry.dispose();
      blank.dispose();
      renderer.dispose();
    },
  };
}
