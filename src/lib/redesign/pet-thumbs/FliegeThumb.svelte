<script lang="ts">
  // Fliege's card, live (Figma: pl-website-26, node 55:456): "Fliege mono"
  // set in the variable font over its weight scale, 100 to 900, a tick a
  // hundred, a heavy one at the regular, 400, and the green marker at the
  // weight it's set in. At rest it's set in the regular. Moving the mouse
  // across the card scrubs the weight, thin at the left, black at the
  // right, the marker sliding along with it; when the mouse leaves it stays
  // where it was left. With reduced motion it jumps rather than eases.
  //
  // Drawn as one SVG in the design's own units (its 304 × 290 frame), so it
  // scales as a whole to the card; the scale then runs on across the rest
  // of the card's width, to the same margin at the right.
  const MIN = 100;
  const MAX = 900;
  const EASE = 0.18; // seconds to cover most of the way (63%) to the mouse

  // the design's frame, and the scale in its units: its left end, top and
  // baseline, and how far short of the frame's right edge it ends
  const FRAME = [304, 290];
  const X0 = 5.75;
  const SHORT = 18.25;
  const TOP = 180;
  const BASE = 259;
  const STEPS = (MAX - MIN) / 100;
  const SIDE = 14; // px kept at the card's sides, as the other covers' box

  let box: HTMLElement | undefined = $state();
  let weight = $state(400);
  // the frame's width in its own units, stretched to the card's width
  let wide = $state(FRAME[0]);
  const LEN = $derived(wide - X0 - SHORT);
  const REGULAR = $derived(X0 + (LEN * (400 - MIN)) / (MAX - MIN));

  $effect(() => {
    if (!box) return;
    const el = box;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth - 16 - SIDE; // the room across, px
      // the drawing's size, px: as large as the card allows, by height
      const drawn = Math.min(w, ((el.clientHeight - 28) * FRAME[0]) / FRAME[1]);
      wide = drawn > 0 ? (FRAME[0] * w) / drawn : FRAME[0];
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  const at = $derived((weight - MIN) / (MAX - MIN));
  const x = $derived(X0 + LEN * at);

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    if (!box) return;
    const card = (box.closest("a") as HTMLElement | null) ?? box;
    let raf = 0;
    let prev = 0;
    let want = 400; // the weight the mouse last set

    // eases towards the weight wanted, then stops
    function frame(now: number) {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      weight += (want - weight) * (1 - Math.exp(-dt / EASE));
      if (Math.abs(want - weight) < 0.5) {
        weight = want;
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    }
    function go() {
      if (reduced) weight = want;
      else if (!raf) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }

    function move(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      const r = card.getBoundingClientRect();
      const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      want = MIN + (MAX - MIN) * u;
      go();
    }
    card.addEventListener("pointermove", move);

    return () => {
      cancelAnimationFrame(raf);
      card.removeEventListener("pointermove", move);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <svg class="art" viewBox="0 0 {wide} {FRAME[1]}">
    <text
      class="name"
      x="1"
      style:font-variation-settings={`"wght" ${weight.toFixed(1)}`}
      ><tspan x="1" y="72">Fliege</tspan><tspan x="1" y="151">mono</tspan></text
    >

    <!-- the scale: a bracket, its ends at 100 and 900, a tick a hundred -->
    <path class="ink" d="M{X0} {TOP} V{BASE} H{X0 + LEN} V{TOP}" stroke-width="4" fill="none" />
    {#each { length: STEPS - 1 } as _, i}
      <line class="ink" x1={X0 + (LEN / STEPS) * (i + 1)} x2={X0 + (LEN / STEPS) * (i + 1)} y1={TOP} y2={BASE + 1} stroke-width="1" />
    {/each}

    <!-- 400, the regular: a heavy tick, labelled with the ends -->
    <line class="ink" x1={REGULAR} x2={REGULAR} y1={TOP + 1} y2={BASE + 1} stroke-width="4" />
    <text class="num" x="0" y="287">{MIN}</text>
    <text class="num" x={REGULAR} y="287" text-anchor="middle">400</text>
    <text class="num" x={wide - 14} y="287" text-anchor="end">{MAX}</text>

    <!-- the marker at the weight the type is set in, its stem reaching
         through the baseline -->
    <path class="mark" d="M{x - 13} 213 h26 v25.16 L{x} 250 L{x - 13} 238.16 Z" />
    <line class="mark-line" x1={x} x2={x} y1="219" y2="265" stroke-width="4" />
  </svg>
</div>

<style>
  /* Fliege Mono, by Pavel Laptev, under the SIL Open Font License 1.1
     (github.com/pavellaptev/Fliege-mono) */
  @font-face {
    font-family: "Fliege Mono";
    src: url("/assets/redesign/fonts/FliegeMonoVF.woff2") format("woff2");
    font-weight: 100 900;
    font-style: normal;
    font-display: block;
  }

  .thumb {
    position: absolute;
    inset: 0 0 84px;
    container-type: size;
    user-select: none;
  }

  /* as large as the card allows, with But Head's margins: 16px at the
     left, a little less at the right; the frame stretched across (see wide) */
  .art {
    position: absolute;
    left: 16px;
    bottom: 12px;
    width: calc(100% - 30px); /* 16px left, SIDE right */
    height: auto;
    overflow: visible;
    font-family: "Fliege Mono", monospace;
  }

  .name {
    font-size: 100px;
    letter-spacing: -12px;
    fill: #cbc7a8;
  }

  .ink {
    stroke: #cbc7a8;
  }

  .mark {
    fill: #339676;
  }

  .mark-line {
    stroke: #339676;
  }

  .num {
    font-size: 16px;
    letter-spacing: -1.92px;
    fill: #cbc7a8;
    font-variant-numeric: tabular-nums;
  }

  .num.hid {
    opacity: 0;
  }
</style>
