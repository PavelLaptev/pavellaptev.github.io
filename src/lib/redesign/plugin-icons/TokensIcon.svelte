<script lang="ts">
  // TokensBruecke: the hexagon rolls like a nut. It rocks toward the cursor
  // when the cursor is near, and hovered it rolls after it, tipping from
  // its point onto an edge and over the next point, without sliding. The
  // smile stays upright as it turns. Leave, and it rolls back to the middle.
  import { Spring } from "svelte/motion";
  import { LOOK_REACH, type Look } from "./types";
  let { active = false, look = { x: 0, y: 0 } }: { active?: boolean; look?: Look } = $props();

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // the hexagon as drawn: point down, about 40 from its centre to a point
  const HEX = "M55.1634 14.0239L89.4507 35.2226L88.0671 75.1986L52.3963 93.976L18.109 72.7774L19.4925 32.8013Z";
  const SMILE = "M71.9421 49.6256C71.5982 59.5608 63.2654 67.3361 53.3302 66.9922C43.3951 66.6484 35.6198 58.3155 35.9636 48.3804";
  const C = { x: 53.78, y: 54 }; // its centre
  const R = 40;

  // How far along the floor it has rolled. Hovered it follows the cursor,
  // as far as the frame allows; otherwise it only rocks a little toward it.
  const FAR = 16;
  const NEAR = 6;
  const along = new Spring(0, { stiffness: 0.07, damping: 0.42 });
  $effect(() => {
    const x = look.x * LOOK_REACH;
    const target = active
      ? Math.max(-FAR, Math.min(FAR, x * 0.6))
      : Math.max(-NEAR, Math.min(NEAR, x * 0.05));
    along.set(target, { instant: reduced });
  });

  // Rolling without sliding: it pivots on one point at a time. While on a
  // point the centre swings round it (x = n·R + R·sin ψ), so for any
  // distance along there's one turn, and the centre dips as a flat edge
  // comes down and rises again over the next point.
  const roll = $derived.by(() => {
    const x = along.current;
    const n = Math.round(x / R); // which point it's on
    const psi = Math.asin(Math.max(-1, Math.min(1, (x - n * R) / R)));
    const turn = (n * Math.PI) / 3 + psi;
    return {
      x,
      y: R * (1 - Math.cos(psi)), // down, as it leans off its point
      deg: (turn * 180) / Math.PI,
      // a touch smaller the further out it rolls, so it stays in the frame
      scale: 1 - 0.2 * Math.min(1, Math.abs(x) / FAR),
    };
  });

  const hexAt = $derived(
    `translate(${roll.x.toFixed(2)} ${roll.y.toFixed(2)}) rotate(${roll.deg.toFixed(2)} ${C.x} ${C.y}) ` +
      `translate(${C.x} ${C.y}) scale(${roll.scale.toFixed(3)}) translate(${-C.x} ${-C.y})`,
  );
  // the smile rides with the centre but never turns, and still glances
  // toward the cursor
  const smileAt = $derived(
    `translate(${(roll.x + look.x * 6).toFixed(2)} ${(roll.y + look.y * 5).toFixed(2)})`,
  );
</script>

<div class="icon">
  <svg width="108" height="108" viewBox="0 0 108 108" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="tk-bg" x1="54" y1="0" x2="54" y2="108" gradientUnits="userSpaceOnUse">
        <stop stop-color="#EAEAEA" />
        <stop offset="1" stop-color="#AAAAAA" />
      </linearGradient>
    </defs>
    <rect width="108" height="108" rx="22" fill="url(#tk-bg)" />
    <path d={HEX} transform={hexAt} fill="black" />
    <path d={SMILE} transform={smileAt} stroke-width="3" stroke="white" />
  </svg>
</div>

<style>
  svg {
    display: block;
  }
</style>
