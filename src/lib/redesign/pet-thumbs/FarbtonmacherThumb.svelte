<script lang="ts">
  // Farbtonmacher's card: a tiny working Farbtonmacher. A strip of shades
  // made from one colour, dark to light, each labelled as the tool exports
  // it: its step (700 down to 100) and its hex code.
  //
  // The swatch under the cursor swells, its neighbours less, the rest give
  // way, like a dock, and its label comes up. Left alone, the colour
  // drifts slowly round the wheel; moving up and down the card turns it
  // further, and every shade (and every hex code) is made again from it.
  //
  // The shades are worked out in OKLCH, so each step looks evenly lighter
  // than the last: lightness climbs steadily and the colour is strongest
  // in the middle of the strip, greyer at the dark and light ends. A shade
  // that would fall outside sRGB loses colour, not lightness, until it fits.
  const HUE = 163; // the tool's own green, #36EAA9
  const CHROMA = 0.16;
  const DARKEST = 0.3; // OKLCH lightness at each end of the strip
  const LIGHTEST = 0.91;
  const COUNT = 7; // shades
  const TURN = 220; // degrees the hue turns from the card's top to its bottom
  const SWELL = 2.4; // how much wider than the rest the swatch under the cursor gets
  const SPREAD = 0.9; // swatches round it that swell too, a little
  const EASE = 0.1; // share of the way everything catches up a frame
  const DRIFT = 9; // degrees a second the colour drifts round the wheel, left alone

  let box: HTMLElement | undefined = $state();
  let hue = $state(HUE);
  let grow = $state(Array.from({ length: COUNT }, () => 0)); // 0 at rest, 1 under the cursor

  // OKLCH to sRGB, 0..1 a channel, or null when it's out of gamut
  const srgb = (l: number, c: number, h: number) => {
    const a = c * Math.cos((h * Math.PI) / 180);
    const b = c * Math.sin((h * Math.PI) / 180);
    const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [
      4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
      -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
      -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
    ];
    if (lin.some((v) => v < -0.0005 || v > 1.0005)) return null;
    return lin.map((v) => {
      v = Math.min(Math.max(v, 0), 1);
      return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    });
  };

  // the k-th shade: its hex code, and whether it's light enough for dark text
  const shade = (k: number, h: number) => {
    const t = k / (COUNT - 1);
    const l = DARKEST + (LIGHTEST - DARKEST) * t;
    let c = CHROMA * (1 - (2 * t - 1) ** 2 * 0.72);
    let rgb = srgb(l, c, h);
    for (let i = 0; !rgb && i < 40; i++) rgb = srgb(l, (c *= 0.93), h);
    const hex = "#" + (rgb ?? [l, l, l]).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
    return { hex: hex.toUpperCase(), light: l > 0.64 };
  };

  const shades = $derived(Array.from({ length: COUNT }, (_, k) => shade(k, hue)));

  $effect(() => {
    if (!box) return;
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const host = box;
    const card = (host.closest("a") as HTMLElement | null) ?? host;
    // the drift, in degrees, which stops while the mouse is on the card
    let drift = 0;
    let turn = 0; // the extra turn from the mouse's height
    let over = false;
    // (not read from `grow`, or every frame would restart all this)
    let growTo = Array.from({ length: COUNT }, () => 0);
    let raf = 0;
    let last = 0;

    const frame = (now: number) => {
      const dt = last ? Math.min(now - last, 100) / 1000 : 0;
      last = now;
      if (!over) drift = (drift + DRIFT * dt) % 360;
      // the shortest way round to where it's going
      const to = HUE + drift + turn;
      hue += ((((to - hue) % 360) + 540) % 360 - 180) * EASE;
      grow = grow.map((g, i) => g + (growTo[i] - g) * EASE * 1.6);
      raf = requestAnimationFrame(frame);
    };
    // only while it's on screen
    const start = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
    io.observe(host);

    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      // which swatch it's over, in swatches, as laid out at rest
      const at = ((e.clientX - r.left) / r.width) * COUNT - 0.5;
      const y = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
      growTo = growTo.map((_, i) => Math.exp(-(((i - at) / SPREAD) ** 2)));
      turn = (y - 0.5) * TURN;
      over = true;
    };
    const onLeave = () => {
      growTo = growTo.map(() => 0);
      turn = 0;
      over = false;
    };

    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
    return () => {
      stop();
      io.disconnect();
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <div class="strip">
    {#each shades as s, i (i)}
      <span class="swatch" class:light={s.light} style:background={s.hex} style:flex-grow={1 + grow[i] * SWELL}>
        <span class="label" style:opacity={0.5 + grow[i] * 0.5}>
          <span class="step">{(COUNT - i) * 100}</span>
          <span class="hex" style:opacity={grow[i]}>{s.hex}</span>
        </span>
      </span>
    {/each}
  </div>
</div>

<style>
  /* in the same box as the covers beside it, Patchtab's frame */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
  }

  .strip {
    position: absolute;
    inset: 0;
    display: flex;
    overflow: hidden;
    border-radius: 28px;
  }

  .swatch {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    color: rgba(255, 255, 255, 0.9);
  }

  .swatch.light {
    color: rgba(0, 0, 0, 0.72);
  }

  .label {
    position: absolute;
    left: 10px;
    bottom: 12px;
    display: flex;
    flex-direction: column;
    gap: 1px;
    white-space: nowrap;
    line-height: 1.2;
  }

  .step {
    font-size: 12px;
    font-weight: 500;
  }

  .hex {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 10px;
    letter-spacing: 0.02em;
  }
</style>
