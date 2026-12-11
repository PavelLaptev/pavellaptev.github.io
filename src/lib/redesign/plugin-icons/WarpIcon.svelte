<script lang="ts">
  // Warp It: the whole icon is a rubber sheet. Hovered, the cursor presses a
  // soft dent into it that follows the mouse: the lines bend tightly round
  // it and the frame itself stretches, most on the side nearest the cursor.
  // Let go, the sheet springs back flat with a little wobble.
  import { Spring } from "svelte/motion";
  import { LOOK_REACH, type Look } from "./types";
  let { active = false, look = { x: 0, y: 0 } }: { active?: boolean; look?: Look } = $props();

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // how deep the dent is: springs to 1 on hover and back to 0 after,
  // overshooting a touch so the sheet wobbles as it settles
  const depth = new Spring(0, { stiffness: 0.09, damping: 0.22 });
  $effect(() => {
    depth.set(active ? 1 : 0, { instant: reduced });
  });

  // where the dent is, in the icon's own units (it's 108 across). Held still
  // once the cursor has gone, so the dent fades where it was.
  let at = $state({ x: 54, y: 54 });
  $effect(() => {
    if (active) at = { x: 54 + look.x * LOOK_REACH, y: 54 + look.y * LOOK_REACH };
  });

  // Two pushes away from the dent, each nil right under the cursor, peaking
  // at its radius and fading beyond: a tight one that bends the lines, and a
  // broad, gentle one that reaches the frame and stretches the whole icon.
  const RADIUS = 15;
  const PUSH = 9;
  const BROAD_RADIUS = 40;
  const BROAD_PUSH = 6;

  type P = { x: number; y: number };
  const n = (v: number) => v.toFixed(2);
  const bump = (r: number, R: number) => (r / R) * Math.exp(0.5 - (r * r) / (2 * R * R));

  // a point of the sheet, moved by the dent
  function moved(x: number, y: number, k: number, c: P): P {
    const dx = x - c.x;
    const dy = y - c.y;
    const r = Math.hypot(dx, dy);
    if (r < 0.01 || k === 0) return { x, y };
    const s = (PUSH * bump(r, RADIUS) + BROAD_PUSH * bump(r, BROAD_RADIUS)) * k;
    return { x: x + (dx / r) * s, y: y + (dy / r) * s };
  }

  const path = (pts: P[], close = false) =>
    pts.map((p, i) => `${i ? "L" : "M"}${n(p.x)} ${n(p.y)}`).join("") + (close ? "Z" : "");

  // one of the design's cubics, sampled and moved
  function line(p0: P, p1: P, p2: P, p3: P, k: number, c: P): string {
    const steps = 32;
    const pts: P[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const x = u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x;
      const y = u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y;
      pts.push(moved(x, y, k, c));
    }
    return path(pts);
  }

  // The frame: the icon's 108 square with 22 corners, as points round its
  // edge, so it can stretch like the rest.
  const FRAME: P[] = (() => {
    const S = 108;
    const R = 22;
    const pts: P[] = [];
    const corners = [
      { cx: S - R, cy: R, from: -90 },
      { cx: S - R, cy: S - R, from: 0 },
      { cx: R, cy: S - R, from: 90 },
      { cx: R, cy: R, from: 180 },
    ];
    for (const { cx, cy, from } of corners) {
      // the straight run into this corner, then the corner itself
      const a0 = (from * Math.PI) / 180;
      const start = { x: cx + R * Math.cos(a0), y: cy + R * Math.sin(a0) };
      const prev = pts.length ? pts[pts.length - 1] : { x: R, y: 0 };
      for (let i = 1; i <= 16; i++) {
        const t = i / 16;
        pts.push({ x: prev.x + (start.x - prev.x) * t, y: prev.y + (start.y - prev.y) * t });
      }
      for (let i = 1; i <= 10; i++) {
        const a = ((from + (90 * i) / 10) * Math.PI) / 180;
        pts.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
      }
    }
    return pts;
  })();

  // the four strands as drawn: two running down, two across
  const vert = (x: number, a: number, ya: number, b: number, yb: number) =>
    [{ x, y: 16 }, { x: x + a, y: ya }, { x: x + b, y: yb }, { x, y: 91 }] as const;
  const horiz = (y: number, a: number, xa: number, b: number, xb: number) =>
    [{ x: 18, y }, { x: xa, y: y + a }, { x: xb, y: y + b }, { x: 93, y }] as const;

  const STRANDS = [
    vert(44.5037, -22.0125, 48.5549, 19.1054, 68.7473),
    vert(67.7622, -17.0285, 46.4945, 18.2746, 64.6264),
    horiz(64.4963, 22.0125, 50.5549, -19.1054, 70.7473),
    horiz(41.2378, 17.0285, 48.4945, -18.2746, 66.6264),
  ];

  const d = $derived(STRANDS.map(([a, b, c, e]) => line(a, b, c, e, depth.current, at)).join(""));
  const frame = $derived(
    path(
      FRAME.map((p) => moved(p.x, p.y, depth.current, at)),
      true,
    ),
  );
</script>

<!-- not "icon": the row clips those to a rounded square, and this one
     stretches past it -->
<div class="sheet">
  <svg width="108" height="108" viewBox="0 0 108 108" fill="none" aria-hidden="true">
    <path d={frame} fill="url(#wp-bg)" />
    <path {d} stroke-width="6" stroke="white" stroke-linejoin="round" />
    <defs>
      <linearGradient id="wp-bg" x1="54" y1="0" x2="54" y2="108" gradientUnits="userSpaceOnUse">
        <stop stop-color="#6C58ED" />
        <stop offset="1" stop-color="#3820D8" />
      </linearGradient>
    </defs>
  </svg>
</div>

<style>
  svg {
    display: block;
    overflow: visible;
  }
</style>
