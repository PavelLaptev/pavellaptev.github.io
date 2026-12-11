<script lang="ts">
  // Image Compressor: the clamp sways toward the cursor. Hovered, the whole
  // icon, tile and picture alike, is squeezed like rubber in a vice: its top
  // and bottom bow in, its sides bulge out, and it holds there, trembling
  // under the pressure; let go, it springs back.
  //
  // It's drawn into a canvas and warped in two passes: every column is
  // pressed toward the middle line (most in the middle of the icon), then
  // every row is pushed out from the middle (most halfway down).
  import { Spring } from "svelte/motion";
  import type { Look } from "./types";
  let { active = false, look = { x: 0, y: 0 } }: { active?: boolean; look?: Look } = $props();

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 0 at rest, 1 squeezed; sprung loosely so it overshoots going in and
  // bounces a little past its rest shape coming out
  const squeeze = new Spring(0, { stiffness: 0.14, damping: 0.32 });
  $effect(() => {
    squeeze.set(active ? 1 : 0, { instant: reduced });
  });

  // how far, at full squeeze, as fractions of the half-size (54)
  const PRESS_EDGE = 0.04; // the top and bottom come in this much at the corners
  const PRESS_MID = 0.2; // and this much more in the middle
  const SPREAD_EDGE = 0.02; // the sides go out this much at the corners
  const SPREAD_MID = 0.1; // and this much more halfway down

  const SIZE = 108;
  const PAD = 12; // room round the tile for it to bulge into
  const FULL = SIZE + PAD * 2;
  const MID = FULL / 2;

  const clamp = new Image();
  let loaded = $state(false);
  clamp.onload = () => (loaded = true);
  clamp.src = "/assets/redesign/plugins/compressor-clamp.png";

  let canvas = $state<HTMLCanvasElement>();
  const flat = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const half = typeof document !== "undefined" ? document.createElement("canvas") : null;

  // the icon as it is unsqueezed: the tile and the clamp, swayed
  function paint(g: CanvasRenderingContext2D, scale: number) {
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, FULL, FULL);
    g.translate(PAD, PAD);
    const bg = g.createLinearGradient(0, 0, 0, SIZE);
    bg.addColorStop(0, "#f6f6fc");
    bg.addColorStop(1, "#b6b6c8");
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(0, 0, SIZE, SIZE, 22);
    g.fill();
    if (!loaded) return;
    // the clamp sways from the bottom middle of its box
    g.save();
    g.translate(54 + look.x * 4, 94 + look.y * 3);
    g.rotate((look.x * 7 * Math.PI) / 180);
    g.drawImage(clamp, -38, -80, 76, 80);
    g.restore();
  }

  $effect(() => {
    const k = squeeze.current;
    void look.x;
    void look.y;
    void loaded;
    if (!canvas || !flat || !half) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const px = Math.round(FULL * dpr);
    for (const c of [canvas, flat, half]) {
      if (c.width !== px) c.width = c.height = px;
    }
    const out = canvas.getContext("2d")!;
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.clearRect(0, 0, px, px);
    const f = flat.getContext("2d")!;
    paint(f, dpr);
    if (Math.abs(k) < 0.002) {
      out.drawImage(flat, 0, 0);
      return;
    }
    // one device pixel strip at a time; u, v run -1..1 across the tile
    const strip = 1;
    const midPx = MID * dpr;
    const halfTile = (SIZE / 2) * dpr;
    // pass 1: columns pressed toward the middle line
    const h = half.getContext("2d")!;
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.clearRect(0, 0, px, px);
    for (let x = 0; x < px; x += strip) {
      const u = Math.max(-1, Math.min(1, (x + strip / 2 - midPx) / halfTile));
      const s = 1 - k * (PRESS_EDGE + PRESS_MID * (1 - u * u));
      h.drawImage(flat, x, 0, strip, px, x, midPx - midPx * s, strip, px * s);
    }
    // pass 2: rows pushed out from the middle
    for (let y = 0; y < px; y += strip) {
      const v = Math.max(-1, Math.min(1, (y + strip / 2 - midPx) / halfTile));
      const s = 1 + k * (SPREAD_EDGE + SPREAD_MID * (1 - v * v));
      out.drawImage(half, 0, y, px, strip, midPx - midPx * s, y, px * s, strip);
    }
  });
</script>

<div class="icon own-shape" class:active>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
</div>

<style>
  /* the tile spills past its box when it bulges, so nothing clips it here
     (the row rounds and clips its icons, but not ones with .own-shape) */
  .icon {
    position: relative;
    width: 108px;
    height: 108px;
    overflow: visible;
  }

  canvas {
    position: absolute;
    left: -12px;
    top: -12px;
    width: 132px;
    height: 132px;
  }

  /* held squeezed, it trembles: two shakes out of step with each other, so
     it never quite repeats, starting once the squeeze has landed */
  .icon.active {
    animation:
      strain 0.32s 0.22s linear infinite,
      strain-tilt 0.23s 0.22s linear infinite;
  }

  @keyframes strain {
    0%, 100% { translate: 0 0; }
    12% { translate: 0.8px -0.4px; }
    25% { translate: -0.6px 0.5px; }
    37% { translate: 0.5px 0.6px; }
    50% { translate: -0.8px -0.3px; }
    62% { translate: 0.4px -0.6px; }
    75% { translate: -0.4px 0.4px; }
    87% { translate: 0.7px 0.2px; }
  }

  @keyframes strain-tilt {
    0%, 100% { rotate: 0deg; }
    25% { rotate: 0.5deg; }
    50% { rotate: -0.3deg; }
    75% { rotate: 0.4deg; }
  }

  @media (prefers-reduced-motion: reduce) {
    .icon.active {
      animation: none;
    }
  }
</style>
