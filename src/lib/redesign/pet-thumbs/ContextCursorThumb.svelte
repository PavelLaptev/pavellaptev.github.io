<script lang="ts">
  // Context Cursor's card, live: a big arrow over a grid in a frame, the
  // grid a soft mesh the arrow drags as it goes, smearing its lines along
  // after it, as the old picture.
  //
  // At rest it keeps still, the mesh as the arrow left it on the way to its
  // place. Over the card the arrow follows the mouse, its tip at the
  // pointer, pulling the mesh near it along, and the mesh springs back,
  // wobbling a little, once it has passed; the real pointer hides, so the
  // arrow stands in for it. Off the card the arrow glides
  // back to its place, dragging the mesh into its old shape again.

  // the drawing, in its own units
  const W = 792;
  const H = 598;
  const FRAME = { left: 20, top: 33, right: 766, bottom: 575 };
  const COLS = 10;
  const ROWS = 7;
  const LINE = 5; // the grid's stroke
  const STEPS = 40; // points along each line

  // the arrow, its tip at 0,0, a little tilted
  const ARROW: [number, number][] = [
    [0, 0],
    [220, 132],
    [140, 155],
    [220, 255],
    [185, 283],
    [100, 175],
    [60, 240],
  ];
  const REST = [205, 165]; // the tip, at rest
  const GRIP = [100, 130]; // where it holds the mesh, from its tip: its middle
  const CAME = [120, 150]; // at rest, the way it came, back from its place

  // the drag: how much of the arrow's move the mesh under it takes, how far
  // round it reaches, and from the frame, where the mesh is held fast
  const PULL = 0.75;
  const REACH = 95;
  const EDGE = 50;
  const SPRING = { k: 26, c: 7 }; // the mesh, springing back
  const EASE = 0.08; // the arrow: seconds to cover most of the way (63%) to the mouse

  // the mesh: every point of every line, flat, and how far it's dragged
  const flat: [number, number][] = [];
  const fw = FRAME.right - FRAME.left;
  const fh = FRAME.bottom - FRAME.top;
  for (let c = 1; c < COLS; c++)
    for (let s = 0; s <= STEPS; s++) flat.push([FRAME.left + (fw * c) / COLS, FRAME.top + (fh * s) / STEPS]);
  for (let r = 1; r < ROWS; r++)
    for (let s = 0; s <= STEPS; s++) flat.push([FRAME.left + (fw * s) / STEPS, FRAME.top + (fh * r) / ROWS]);
  const N = flat.length;
  // how loose each point is, 0 at the frame to 1 away from it
  const loose = flat.map(
    ([x, y]) =>
      Math.max(0, Math.min(1, (x - FRAME.left) / EDGE, (FRAME.right - x) / EDGE)) *
      Math.max(0, Math.min(1, (y - FRAME.top) / EDGE, (FRAME.bottom - y) / EDGE)),
  );

  // drags the mesh by the arrow's move from one place to another
  function drag(off: Float32Array, from: number[], to: number[]) {
    const gx = from[0] + GRIP[0];
    const gy = from[1] + GRIP[1];
    const mx = to[0] - from[0];
    const my = to[1] - from[1];
    for (let i = 0; i < N; i++) {
      const x = flat[i][0] + off[i * 2];
      const y = flat[i][1] + off[i * 2 + 1];
      const d2 = (x - gx) ** 2 + (y - gy) ** 2;
      const k = PULL * Math.exp(-d2 / (2 * REACH * REACH)) * loose[i];
      off[i * 2] += mx * k;
      off[i * 2 + 1] += my * k;
    }
  }

  // the mesh at rest: dragged by the arrow on its way to its place
  const settled = new Float32Array(N * 2);
  {
    const steps = 30;
    let at = [REST[0] + CAME[0], REST[1] + CAME[1]];
    for (let s = 1; s <= steps; s++) {
      const next = [REST[0] + CAME[0] * (1 - s / steps), REST[1] + CAME[1] * (1 - s / steps)];
      drag(settled, at, next);
      at = next;
    }
  }

  function path(off: Float32Array) {
    let d = "";
    for (let i = 0; i < N; i++) {
      const x = flat[i][0] + off[i * 2];
      const y = flat[i][1] + off[i * 2 + 1];
      d += `${i % (STEPS + 1) ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d;
  }

  const arrowPath = "M" + ARROW.map(([x, y]) => `${x} ${y}`).join("L") + "Z";

  let box: HTMLElement | undefined = $state();
  let svg: SVGSVGElement | undefined = $state();
  let tip = $state([...REST]);
  let grid = $state(path(settled));

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    if (!box || !svg || reduced) return;
    const card = (box.closest("a") as HTMLElement | null) ?? box;
    const art = svg;
    const off = Float32Array.from(settled);
    const speed = new Float32Array(N * 2);
    let home = settled; // the shape the mesh springs back to
    let raf = 0;
    let prev = 0;
    let want = [...REST];

    function frame(now: number) {
      const dt = Math.min(0.033, (now - prev) / 1000);
      prev = now;
      // the arrow eases to the mouse, dragging the mesh
      const k = 1 - Math.exp(-dt / EASE);
      const t = [tip[0] + (want[0] - tip[0]) * k, tip[1] + (want[1] - tip[1]) * k];
      drag(off, tip, t);
      // and the mesh springs back to its shape
      let moving = Math.hypot(want[0] - t[0], want[1] - t[1]) > 0.2;
      for (let i = 0; i < N * 2; i++) {
        speed[i] += (SPRING.k * (home[i] - off[i]) - SPRING.c * speed[i]) * dt;
        off[i] += speed[i] * dt;
        if (Math.abs(speed[i]) > 0.3 || Math.abs(home[i] - off[i]) > 0.3) moving = true;
      }
      tip = t;
      if (!moving) {
        tip = [...want];
        off.set(home);
        speed.fill(0);
        grid = path(off);
        raf = 0;
        return;
      }
      grid = path(off);
      raf = requestAnimationFrame(frame);
    }
    function go() {
      if (!raf) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }

    // over the card the mesh springs back flat; off it, to its old shape
    const flatHome = new Float32Array(N * 2);
    function move(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      home = flatHome;
      // the pointer, in the drawing's units, kept inside the frame
      const r = art.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      const y = ((e.clientY - r.top) / r.height) * H;
      want = [
        Math.max(FRAME.left, Math.min(FRAME.right, x)),
        Math.max(FRAME.top, Math.min(FRAME.bottom, y)),
      ];
      go();
    }
    function leave() {
      home = settled;
      want = [...REST];
      go();
    }
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    // the arrow is the pointer here
    card.style.cursor = "none";
    return () => {
      card.style.cursor = "";
      cancelAnimationFrame(raf);
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", leave);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <svg bind:this={svg} viewBox="0 0 {W} {H}">
    <defs>
      <clipPath id="context-cursor-frame">
        <rect x={FRAME.left} y={FRAME.top} width={fw} height={fh} />
      </clipPath>
    </defs>
    <path class="grid" d={grid} stroke-width={LINE} clip-path="url(#context-cursor-frame)" />
    <rect class="grid" x={FRAME.left} y={FRAME.top} width={fw} height={fh} stroke-width={LINE} />
    <path class="arrow" d={arrowPath} transform="translate({tip[0]} {tip[1]})" />
  </svg>
</div>

<style>
  /* in the same box as the covers beside it, the drawing fitted in it */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .grid {
    fill: none;
    stroke: #a8dde4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .arrow {
    fill: #000;
    stroke: #fff;
    stroke-width: 7;
    stroke-linejoin: miter;
  }
</style>
