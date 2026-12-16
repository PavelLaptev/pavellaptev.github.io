<script lang="ts">
  // Svelte Boilerplate Figma plugin's card, live, the React Boilerplate
  // card's twin: Svelte's S, in its own orange with its inner band in grey,
  // over a grainy grey glow, with the Figma mark outlined in black on top.
  //
  // At rest it keeps still. Over the card the glow comes alive, as React's
  // does: it swells a little, its grain flickers, and orange specks drift
  // out of it into the dark and fade. The S and the mark stay put
  // throughout. Off the card it slows to a stop.
  //
  // Drawn in the old picture's frame (520×380), scaled so the S fits the
  // box the covers beside it use, clear of the caption; the glow and its
  // specks spill out past that.
  const W = 520;
  const H = 380;
  const MIDDLE = [260.5, 189.5]; // the S's middle
  const GLOW = [245, 195]; // how far the grain reaches, across and up
  const GREY = [132, 132, 132];
  const GRAIN = 97; // the grain's alpha, of 255
  const ORANGE = [255, 62, 0];
  const SWELL = 0.08; // how much the glow grows, hovered
  const EASE = 0.06; // share of the way it catches up a frame
  const FLICKER = 1 / 20; // seconds between fresh grain, hovered
  const SPECKS = 70; // drifting out at once
  const DRIFT = [0.25, 0.8]; // how fast a speck drifts, hovered, in glows a second, slowest and fastest
  const FADE = [1, 1.7]; // how far out a speck starts to fade, and is gone, in glows
  const ROOM = 0.35; // the canvas reaches this share of the picture past each edge, for the specks

  // Svelte's logo (256×308): its orange shape, and the S band inside it
  const SHAPE =
    "M239.682 40.707C211.113-.182 154.69-12.301 113.895 13.69L42.247 59.356a82.198 82.198 0 0 0-37.135 55.056a86.566 86.566 0 0 0 8.536 55.576a82.425 82.425 0 0 0-12.296 30.719a87.596 87.596 0 0 0 14.964 66.244c28.574 40.893 84.997 53.007 125.787 27.016l71.648-45.664a82.182 82.182 0 0 0 37.135-55.057a86.601 86.601 0 0 0-8.53-55.577a82.409 82.409 0 0 0 12.29-30.718a87.573 87.573 0 0 0-14.963-66.244";
  const BAND =
    "M106.889 270.841c-23.102 6.007-47.497-3.036-61.103-22.648a52.685 52.685 0 0 1-9.003-39.85a49.978 49.978 0 0 1 1.713-6.693l1.35-4.115l3.671 2.697a92.447 92.447 0 0 0 28.036 14.007l2.663.808l-.245 2.659a16.067 16.067 0 0 0 2.89 10.656a17.143 17.143 0 0 0 18.397 6.828a15.786 15.786 0 0 0 4.403-1.935l71.67-45.672a14.922 14.922 0 0 0 6.734-9.977a15.923 15.923 0 0 0-2.713-12.011a17.156 17.156 0 0 0-18.404-6.832a15.78 15.78 0 0 0-4.396 1.933l-27.35 17.434a52.298 52.298 0 0 1-14.553 6.391c-23.101 6.007-47.497-3.036-61.101-22.649a52.681 52.681 0 0 1-9.004-39.849a49.428 49.428 0 0 1 22.34-33.114l71.664-45.677a52.218 52.218 0 0 1 14.563-6.398c23.101-6.007 47.497 3.036 61.101 22.648a52.685 52.685 0 0 1 9.004 39.85a50.559 50.559 0 0 1-1.713 6.692l-1.35 4.116l-3.67-2.693a92.373 92.373 0 0 0-28.037-14.013l-2.664-.809l.246-2.658a16.099 16.099 0 0 0-2.89-10.656a17.143 17.143 0 0 0-18.398-6.828a15.786 15.786 0 0 0-4.402 1.935l-71.67 45.674a14.898 14.898 0 0 0-6.73 9.975a15.9 15.9 0 0 0 2.709 12.012a17.156 17.156 0 0 0 18.404 6.832a15.841 15.841 0 0 0 4.402-1.935l27.345-17.427a52.147 52.147 0 0 1 14.552-6.397c23.101-6.006 47.497 3.037 61.102 22.65a52.681 52.681 0 0 1 9.003 39.848a49.453 49.453 0 0 1-22.34 33.12l-71.664 45.673a52.218 52.218 0 0 1-14.563 6.398";
  const LOGO_AT = [116, 16]; // its top left in the picture
  const LOGO_K = 290 / 256; // its scale in the picture

  // the Figma mark, its five parts, 38×57
  const MARK = [
    "M19 28.5a9.5 9.5 0 1 1 19 0a9.5 9.5 0 0 1-19 0z",
    "M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0z",
    "M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19z",
    "M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5z",
    "M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5z",
  ];
  const MARK_H = 127; // its height in the picture
  const MARK_AT = [259, 191]; // its middle in the picture
  const MARK_K = MARK_H / 57;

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
    // single specks at its edge
    const grain = () => {
      const w = el.width;
      const h = el.height;
      if (!image || image.width !== w || image.height !== h) image = ctx.createImageData(w, h);
      const d = image.data;
      const sx = (W * (1 + 2 * ROOM)) / w;
      const sy = (H * (1 + 2 * ROOM)) / h;
      const gx = GLOW[0] * (1 + SWELL * power);
      const gy = GLOW[1] * (1 + SWELL * power);
      for (let j = 0; j < h; j++) {
        const dy = (j * sy - H * ROOM - MIDDLE[1]) / gy;
        for (let i = 0; i < w; i++) {
          const dx = (i * sx - W * ROOM - MIDDLE[0]) / gx;
          const e = Math.sqrt(dx * dx + dy * dy);
          const k = (j * w + i) * 4;
          const dense = 1 - smooth(0.5, 1.05, e);
          if (e > 1.05 || (e > 0.5 && Math.random() > dense * dense * 0.9)) {
            d[k + 3] = 0;
            continue;
          }
          d[k] = GREY[0];
          d[k + 1] = GREY[1];
          d[k + 2] = GREY[2];
          d[k + 3] = GRAIN;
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

    // the specks show only while hovered, so the cover at rest is the
    // picture's: grey grain and nothing else
    const paint = () => {
      if (image) ctx.putImageData(image, 0, 0);
      if (power < 0.01) return;
      const px = el.width / (W * (1 + 2 * ROOM)); // canvas px to the picture's
      const py = el.height / (H * (1 + 2 * ROOM));
      const kx = px * GLOW[0] * (1 + SWELL * power);
      const ky = py * GLOW[1] * (1 + SWELL * power);
      const mx = px * (MIDDLE[0] + W * ROOM);
      const my = py * (MIDDLE[1] + H * ROOM);
      ctx.fillStyle = `rgb(${ORANGE[0]} ${ORANGE[1]} ${ORANGE[2]})`;
      for (const s of specks) {
        ctx.globalAlpha = (1 - smooth(FADE[0], FADE[1], s.e)) * Math.min(1, power * 1.5);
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
      <g transform="translate({LOGO_AT[0]} {LOGO_AT[1]}) scale({LOGO_K})">
        <path class="shape" d={SHAPE} />
        <path class="band" d={BAND} />
      </g>
      <g
        class="mark"
        transform="translate({MARK_AT[0] - 19 * MARK_K} {MARK_AT[1] - 28.5 * MARK_K}) scale({MARK_K})"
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

  /* the picture's frame, sized so the S (290×348 of its 520×380, its
     middle at 260.5, 189.5) fills the box, and centred on it */
  .stage {
    position: absolute;
    left: 50%;
    top: 50%;
    width: min(100cqw * 520 / 290, 100cqh * 520 / 348);
    aspect-ratio: 520 / 380;
    translate: calc(-50% - 0.5 / 520 * 100%) calc(-50% + 0.5 / 380 * 100%);
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  /* past the picture on every side (ROOM), so the specks can drift out */
  canvas {
    position: absolute;
    inset: -35%;
    width: 170%;
    height: 170%;
    pointer-events: none;
  }

  svg {
    overflow: visible;
  }

  .shape {
    fill: #ff3e00;
  }

  /* the grain's grey, as it looks on the page */
  .band {
    fill: #464646;
  }

  .mark path {
    fill: none;
    stroke: #020202;
    stroke-width: 1.6;
  }
</style>
