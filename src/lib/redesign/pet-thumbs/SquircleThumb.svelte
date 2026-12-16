<script lang="ts">
  // Squircle Houdini CSS module's card, live: a family of eight curves that
  // all meet at the middles of the four edges, from a squircle outside,
  // through a diamond, to a pinched star inside, coloured by how far out
  // they reach (lime in the middle, through blue and lilac, to pink at the
  // corners).
  //
  // At rest it keeps still, as the old picture. Over the card it's as if
  // someone slid the site's Smooth slider up once: the curves smooth out,
  // the outer ones first and the star last, so a ripple runs in from the
  // edge, the star opening up rounder, and then it all holds still. Nothing
  // loops. Off the card the slider slides back, the star first, so the
  // curves never cross, and the colours stay where they are, so a curve takes on
  // the colour of wherever it moves to.
  //
  // Each quarter of a curve is one cubic Bézier from the middle of one edge
  // to the middle of the next. Its smoothness u says where the handles are:
  // above 0 they slide out along the edges towards the corner (a squircle),
  // at 0 they sit on the ends (a straight line), below 0 they pull in
  // towards the middle (a star). Measured off the old picture, but the
  // frame is the whole box the covers beside it use, whatever its shape.
  const LINE = 2.4; // the curves' width, px
  const SMOOTH = [0.968, 0.755, 0.547, 0.267, 0, -0.296, -0.621, -0.931]; // outside in
  const SLIDE = 0.45; // hovered, each curve goes this share of the way to a squircle
  const DELAY = 0.05; // seconds between one curve starting and the next one in
  const SPRING = { k: 90, c: 15 }; // stiffness and damping: settles with a slight overshoot
  // the colours, by how far out (1 at the middle of an edge)
  const STOPS: [number, string][] = [
    [0.21, "#e1ef8b"],
    [0.38, "#d6e0a4"],
    [0.55, "#c7d1c9"],
    [0.71, "#afc8e2"],
    [0.85, "#aabaf2"],
    [1.0, "#b8a7f1"],
    [1.11, "#ce94ee"],
    [1.22, "#e184e6"],
  ];
  const REACH = 1.25; // the gradient's radius, in halves of the frame

  // one closed curve at smoothness u: four cubic quarters, clockwise from
  // the middle of the top edge
  const QUARTERS = [
    [[0, -1], [1, 0]],
    [[1, 0], [0, 1]],
    [[0, 1], [-1, 0]],
    [[-1, 0], [0, -1]],
  ];
  // the box, in px, once it's measured
  let size = $state([520, 380]);
  // the frame's middle and its half, across and up, the lines just inside it
  const middle = $derived([size[0] / 2, size[1] / 2]);
  const half = $derived([size[0] / 2 - LINE / 2, size[1] / 2 - LINE / 2]);
  const at = (x: number, y: number) =>
    `${(middle[0] + x * half[0]).toFixed(2)} ${(middle[1] + y * half[1]).toFixed(2)}`;
  const curve = (u: number) => {
    let d = `M${at(0, -1)}`;
    for (const [a, b] of QUARTERS) {
      const c = [a[0] + b[0], a[1] + b[1]]; // the corner between them
      const [p1, p2] =
        u >= 0
          ? [
              [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u],
              [b[0] + (c[0] - b[0]) * u, b[1] + (c[1] - b[1]) * u],
            ]
          : [
              [a[0] * (1 + u), a[1] * (1 + u)],
              [b[0] * (1 + u), b[1] * (1 + u)],
            ];
      d += `C${at(p1[0], p1[1])} ${at(p2[0], p2[1])} ${at(b[0], b[1])}`;
    }
    return d + "Z";
  };

  // ids for the gradient, apart for each card on the page
  const uid = Math.random().toString(36).slice(2, 8);

  let box: HTMLElement | undefined = $state();
  // each curve's smoothness now
  let smooth = $state([...SMOOTH]);
  const paths = $derived(smooth.map(curve));

  $effect(() => {
    if (!box) return;
    const host = box;
    const ro = new ResizeObserver(() => (size = [Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)]));
    ro.observe(host);
    return () => ro.disconnect();
  });

  $effect(() => {
    if (!box) return;
    const host = box;
    const card = (host.closest("a") as HTMLElement | null) ?? host;
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let over = false;
    let raf = 0;
    let last = 0;
    let since = 0; // seconds since the pointer came or went
    // how far each curve has slid, 0 at rest and 1 hovered, how fast, and where to
    const slid = SMOOTH.map(() => 0);
    const speed = SMOOTH.map(() => 0);
    const goal = SMOOTH.map(() => 0);
    const n = SMOOTH.length;

    const frame = (now: number) => {
      const dt = last ? Math.min(now - last, 50) / 1000 : 0;
      last = now;
      since += dt;
      let still = true;
      for (let k = 0; k < n; k++) {
        // out first coming, in first going, so the curves stay in order
        if (since >= (over ? k : n - 1 - k) * DELAY) goal[k] = over ? 1 : 0;
        speed[k] += ((goal[k] - slid[k]) * SPRING.k - speed[k] * SPRING.c) * dt;
        slid[k] += speed[k] * dt;
        if (goal[k] !== (over ? 1 : 0) || Math.abs(goal[k] - slid[k]) > 0.001 || Math.abs(speed[k]) > 0.01)
          still = false;
      }
      if (still) for (let k = 0; k < n; k++) (slid[k] = goal[k]), (speed[k] = 0);
      smooth = SMOOTH.map((u, k) => Math.max(-0.98, Math.min(1, u + (1 - u) * SLIDE * slid[k])));
      if (still) {
        // settled, right on its mark: still until the pointer comes or goes
        raf = 0;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    const go = (hovered: boolean) => {
      over = hovered;
      since = 0;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const enter = () => go(true);
    const leave = () => go(false);
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <svg viewBox="0 0 {size[0]} {size[1]}">
    <defs>
      <radialGradient
        id="squircle-{uid}"
        gradientUnits="userSpaceOnUse"
        cx="0"
        cy="0"
        r={REACH}
        gradientTransform="translate({middle[0]} {middle[1]}) scale({half[0]} {half[1]})"
      >
        {#each STOPS as [e, color] (e)}
          <stop offset={e / REACH} stop-color={color} />
        {/each}
      </radialGradient>
    </defs>
    {#each paths as d, k (k)}
      <path {d} stroke="url(#squircle-{uid})" />
    {/each}
  </svg>
</div>

<style>
  /* in the same box as the covers beside it, the frame filling it */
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

  path {
    fill: none;
    stroke-width: 2.4px; /* LINE */
    stroke-linejoin: round;
  }
</style>
