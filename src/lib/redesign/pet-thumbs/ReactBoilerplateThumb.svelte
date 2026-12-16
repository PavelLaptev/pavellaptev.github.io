<script lang="ts">
  // React Boilerplate Figma plugin's card, live: React's atom, three
  // olive orbits round the Figma mark, over a grainy lime glow.
  //
  // At rest it keeps still. Over the card the glow comes alive, as if it
  // were radioactive: it swells a little, its grain flickers, and single
  // specks drift out of it into the dark and fade. Off the card it slows
  // to a stop. The orbits and the mark stay put throughout.
  //
  // Drawn in the old picture's frame (520×380), scaled so its orbits fit
  // the box the covers beside it use, clear of the caption; the glow and
  // its specks spill out past that.
  const W = 520;
  const H = 380;
  const MIDDLE = [268, 195];
  const ORBIT = [204, 75]; // the orbits' half width and half height
  const GLOW = [240, 186]; // how far the grain reaches, across and up
  const LIME = [209, 239, 0];
  const PALE = [236, 250, 177]; // the glow's middle
  const SWELL = 0.08; // how much the glow grows, hovered
  const EASE = 0.06; // share of the way it catches up a frame
  const FLICKER = 1 / 20; // seconds between fresh grain, hovered
  const SPECKS = 70; // drifting out at once
  const DRIFT = [0.25, 0.8]; // how fast a speck drifts, hovered, in glows a second, slowest and fastest
  const FADE = [1, 1.7]; // how far out a speck starts to fade, and is gone, in glows

  // the Figma mark, its five parts, 38×57
  const MARK = [
    "M19 28.5a9.5 9.5 0 1 1 19 0a9.5 9.5 0 0 1-19 0z",
    "M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0z",
    "M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19z",
    "M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5z",
    "M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5z",
  ];
  const MARK_H = 61; // its height in the picture

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();

  const smooth = (e0: number, e1: number, v: number) => {
    const t = Math.min(Math.max((v - e0) / (e1 - e0), 0), 1);
    return t * t * (3 - 2 * t);
  };

  $effect(() => {
    if (!box || !canvas) return;
    const host = box;
    const el = canvas;
    const card = (host.closest("a") as HTMLElement | null) ?? host;
    const ctx = el.getContext("2d")!;
    let image: ImageData | null = null;
    let power = 0; // 0 at rest, 1 hovered

    // the glow, a grain at a time: solid in the middle, thinning out to
    // single specks at its edge, lime paling to near white at its heart
    const grain = () => {
      const w = el.width;
      const h = el.height;
      if (!image || image.width !== w || image.height !== h) image = ctx.createImageData(w, h);
      const d = image.data;
      const sx = W / w;
      const sy = H / h;
      const gx = GLOW[0] * (1 + SWELL * power);
      const gy = GLOW[1] * (1 + SWELL * power);
      for (let j = 0; j < h; j++) {
        const dy = (j * sy - MIDDLE[1]) / gy;
        for (let i = 0; i < w; i++) {
          const dx = (i * sx - MIDDLE[0]) / gx;
          const e = Math.sqrt(dx * dx + dy * dy);
          const k = (j * w + i) * 4;
          const dense = 1 - smooth(0.5, 1.05, e);
          if (e > 1.05 || (e > 0.5 && Math.random() > dense * dense * 0.9)) {
            d[k + 3] = 0;
            continue;
          }
          const p = 1 - smooth(0.25, 0.72, e);
          d[k] = LIME[0] + (PALE[0] - LIME[0]) * p;
          d[k + 1] = LIME[1] + (PALE[1] - LIME[1]) * p;
          d[k + 2] = LIME[2] + (PALE[2] - LIME[2]) * p;
          d[k + 3] = 255;
        }
      }
    };

    // the specks drifting out: which way, how far (in glows) and how fast
    const speck = (fresh: boolean) => ({
      a: Math.random() * Math.PI * 2,
      e: fresh ? 0.75 + Math.random() * 0.25 : 0.75 + Math.random() * (FADE[1] - 0.75),
      v: DRIFT[0] + Math.random() * (DRIFT[1] - DRIFT[0]),
    });
    const specks = Array.from({ length: SPECKS }, () => speck(false));

    const paint = () => {
      if (image) ctx.putImageData(image, 0, 0);
      const kx = (el.width / W) * GLOW[0] * (1 + SWELL * power);
      const ky = (el.height / H) * GLOW[1] * (1 + SWELL * power);
      const mx = (el.width / W) * MIDDLE[0];
      const my = (el.height / H) * MIDDLE[1];
      for (const s of specks) {
        ctx.globalAlpha = 1 - smooth(FADE[0], FADE[1], s.e);
        ctx.fillStyle = `rgb(${LIME[0]} ${LIME[1]} ${LIME[2]})`;
        ctx.fillRect(Math.round(mx + Math.cos(s.a) * s.e * kx), Math.round(my + Math.sin(s.a) * s.e * ky), 1, 1);
      }
      ctx.globalAlpha = 1;
    };

    const fit = () => {
      // a grain to a CSS pixel, as in the picture
      el.width = Math.max(1, Math.round(el.clientWidth));
      el.height = Math.max(1, Math.round(el.clientHeight));
      grain();
      paint();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();

    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches)
      return () => ro.disconnect();

    let over = false;
    let raf = 0;
    let last = 0;
    let since = 0; // seconds since the grain was last made

    const frame = (now: number) => {
      const dt = last ? Math.min(now - last, 100) / 1000 : 0;
      last = now;
      power += ((over ? 1 : 0) - power) * EASE;
      for (let k = 0; k < specks.length; k++) {
        specks[k].e += specks[k].v * power * dt;
        if (specks[k].e > FADE[1]) specks[k] = speck(true);
      }
      since += dt * power;
      if (since > FLICKER) {
        since = 0;
        grain();
      }
      paint();
      if (!over && power < 0.01) {
        // settled: still again until the next hover
        power = 0;
        grain();
        paint();
        raf = 0;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    const enter = () => {
      over = true;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const leave = () => (over = false);
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <div class="stage">
    <canvas bind:this={canvas}></canvas>
    <svg viewBox="0 0 {W} {H}">
      {#each [0, 60, -60] as tilt (tilt)}
        <ellipse
          cx={MIDDLE[0]}
          cy={MIDDLE[1]}
          rx={ORBIT[0]}
          ry={ORBIT[1]}
          transform="rotate({tilt} {MIDDLE[0]} {MIDDLE[1]})"
        />
      {/each}
      <g
        class="mark"
        transform="translate({MIDDLE[0] - (19 * MARK_H) / 57} {MIDDLE[1] + 8 - MARK_H / 2}) scale({MARK_H / 57})"
      >
        {#each MARK as d (d)}
          <path {d} />
        {/each}
      </g>
    </svg>
  </div>
</div>

<style>
  /* in the same box as the covers beside it */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
    container-type: size;
  }

  /* the picture's frame, sized so the orbits (408×362 of its 520×380,
     their middle at 268, 195) fill the box, and centred on them */
  .stage {
    position: absolute;
    left: 50%;
    top: 50%;
    width: min(100cqw * 520 / 408, 100cqh * 520 / 362);
    aspect-ratio: 520 / 380;
    translate: calc(-50% - 8 / 520 * 100%) calc(-50% - 5 / 380 * 100%);
  }

  canvas,
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  svg {
    overflow: visible;
  }

  ellipse {
    fill: none;
    stroke: #86981c;
    stroke-width: 4;
  }

  .mark path {
    fill: none;
    stroke: #86981c;
    stroke-width: 3.2;
  }
</style>
