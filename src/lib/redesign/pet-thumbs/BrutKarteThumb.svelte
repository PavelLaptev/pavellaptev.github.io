<script lang="ts">
  // Brutalism Karte's card, live: its buildings as bars, scattered, each in
  // the colour of its year on the site's timeline (yellow, pink, purple,
  // blue, green), over the timeline itself: the gradient, a handle at each
  // end of the range picked, the years above them.
  //
  // At rest it keeps still, the whole span picked and every bar shown, as the
  // old picture. Over the card the mouse scrubs the timeline, as the site's
  // own filter does: a window of years follows it across, the handles and
  // their years sliding along, and only the buildings of those years stay
  // shown, the rest hidden. Off the card the handles slide back out to the
  // ends and every bar shows again.
  const FROM = 1960;
  const TO = 2000;
  const WINDOW = 10; // years picked while scrubbing
  const EASE = 0.16; // seconds to cover most of the way (63%) to the mouse

  // the drawing, in its own units
  const W = 400;
  const H = 280;
  const STRIP = { x: 34, y: 250, w: 332, h: 12 }; // the gradient
  const BAR = [58, 18];

  // the timeline's colours, from the site
  const STOPS: [number, string][] = [
    [0, "#f6e46c"],
    [0.3, "#ea96a4"],
    [0.62, "#9b55e2"],
    [0.8, "#7c9cc6"],
    [1, "#6ff07c"],
  ];
  const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const colourAt = (t: number) => {
    let k = 1;
    while (k < STOPS.length - 1 && STOPS[k][0] < t) k++;
    const [t0, c0] = STOPS[k - 1];
    const [t1, c1] = STOPS[k];
    const u = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
    const a = hex(c0);
    const b = hex(c1);
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(" ")})`;
  };

  // the buildings: scattered above the timeline and between its handles,
  // the same every time, each with its year
  const BARS = (() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const out: { x: number; y: number; year: number; colour: string }[] = [];
    for (let i = 0; i < 26; i++) {
      // the lower ones keep between the handles
      const y = 4 + rnd() * 196;
      const inner = y > 140;
      const x = inner ? 72 + rnd() * (W - 144 - BAR[0]) : 6 + rnd() * (W - 12 - BAR[0]);
      const year = FROM + Math.round(rnd() * (TO - FROM));
      out.push({ x, y, year, colour: colourAt((year - FROM) / (TO - FROM)) });
    }
    return out;
  })();

  const xOf = (year: number) => STRIP.x + ((year - FROM) / (TO - FROM)) * STRIP.w;

  let box: HTMLElement | undefined = $state();
  // the range picked: its first and last year
  let lo = $state(FROM);
  let hi = $state(TO);
  // whether each bar's year is in the range
  const shown = $derived(BARS.map((b) => b.year >= Math.round(lo) && b.year <= Math.round(hi)));


  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    if (!box) return;
    const card = (box.closest("a") as HTMLElement | null) ?? box;
    let raf = 0;
    let prev = 0;
    let want = [FROM, TO];

    // eases towards the range wanted, then stops
    function frame(now: number) {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const k = 1 - Math.exp(-dt / EASE);
      lo += (want[0] - lo) * k;
      hi += (want[1] - hi) * k;
      if (Math.abs(want[0] - lo) < 0.02 && Math.abs(want[1] - hi) < 0.02) {
        lo = want[0];
        hi = want[1];
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    }
    function go() {
      if (reduced) {
        lo = want[0];
        hi = want[1];
      } else if (!raf) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }

    function move(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      const r = card.getBoundingClientRect();
      const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      // the window's middle, kept so the window stays on the timeline
      const mid = FROM + WINDOW / 2 + u * (TO - FROM - WINDOW);
      want = [mid - WINDOW / 2, mid + WINDOW / 2];
      go();
    }
    function leave() {
      want = [FROM, TO];
      go();
    }
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", leave);
    };
  });

  // a handle: a funnel above the strip, its stem down to it
  const handle = (x: number) =>
    `M${x - 22} 176 h44 v26 L${x + 2} 222 V${STRIP.y - 1} h-4 V222 L${x - 22} 202 Z`;
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <svg viewBox="0 0 {W} {H}">
    <defs>
      <linearGradient id="brut-karte-strip" x1="0" x2="1">
        {#each STOPS as [t, c] (t)}
          <stop offset={t} stop-color={c} />
        {/each}
      </linearGradient>
    </defs>

    {#each BARS as b, i (i)}
      {#if shown[i]}
        <rect class="bar" x={b.x} y={b.y} width={BAR[0]} height={BAR[1]} fill={b.colour} />
      {/if}
    {/each}

    <!-- the timeline: the gradient, the handles and their years -->
    <rect x={STRIP.x} y={STRIP.y} width={STRIP.w} height={STRIP.h} fill="url(#brut-karte-strip)" />
    <path class="handle" d={handle(xOf(lo))} />
    <path class="handle" d={handle(xOf(hi))} />
    <text class="year" x={xOf(lo)} y="166" text-anchor="middle">{Math.round(lo)}</text>
    <text class="year" x={xOf(hi)} y="166" text-anchor="middle">{Math.round(hi)}</text>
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

  .bar {
    /* a touch muted, as on the old picture */
    filter: saturate(0.8);
  }

  .handle {
    fill: #5a5a5a;
  }

  .year {
    font-family: "Fliege Mono", ui-monospace, monospace;
    font-size: 22px;
    letter-spacing: -1px;
    fill: #6a6a6a;
    font-variant-numeric: tabular-nums;
  }
</style>
