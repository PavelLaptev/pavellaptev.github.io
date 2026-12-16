<!--
  Centred lines of text on one background shape. Each line gets its own
  width, and where a wider line meets a narrower one the corner curves
  inward, so the lines read as a single piece rather than stacked boxes.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    lines,
    radius = 6,
    line,
  }: {
    lines: string[];
    radius?: number;
    /** Renders a line's content; plain text when left out. */
    line?: Snippet<[string, number]>;
  } = $props();

  let widths = $state<number[]>([]);
  let heights = $state<number[]>([]);

  // Arc to (x, y): sweep 1 bends outward (convex), 0 inward (concave).
  const arc = (r: number, sweep: 0 | 1, x: number, y: number) => `A${r} ${r} 0 0 ${sweep} ${x} ${y}`;

  const shape = $derived.by(() => {
    const n = lines.length;
    if (n === 0 || widths.length < n || heights.length < n) return null;
    const W = Math.max(...widths);
    const tops = [0];
    for (let i = 0; i < n; i++) tops.push(tops[i] + heights[i]);
    const H = tops[n];
    const L = widths.map((w) => (W - w) / 2);
    const R = widths.map((w) => (W + w) / 2);
    const r = (i: number) => Math.min(radius, heights[i] / 2);
    // radius where two lines meet: no bigger than half the step between them
    const step = (a: number, b: number, i: number) => Math.min(radius, Math.abs(a - b) / 2, heights[i] / 2, heights[i + 1] / 2);

    let d = `M${L[0] + r(0)} 0H${R[0] - r(0)}${arc(r(0), 1, R[0], r(0))}`;

    // right edge, going down
    for (let i = 0; i < n - 1; i++) {
      const y = tops[i + 1];
      const a = R[i];
      const b = R[i + 1];
      const k = step(a, b, i);
      if (k < 0.5) continue;
      d += `V${y - k}`;
      d +=
        b < a
          ? `${arc(k, 1, a - k, y)}H${b + k}${arc(k, 0, b, y + k)}`
          : `${arc(k, 0, a + k, y)}H${b - k}${arc(k, 1, b, y + k)}`;
    }

    const last = n - 1;
    d += `V${H - r(last)}${arc(r(last), 1, R[last] - r(last), H)}`;
    d += `H${L[last] + r(last)}${arc(r(last), 1, L[last], H - r(last))}`;

    // left edge, going up
    for (let i = n - 1; i > 0; i--) {
      const y = tops[i];
      const a = L[i];
      const b = L[i - 1];
      const k = step(a, b, i - 1);
      if (k < 0.5) continue;
      d += `V${y + k}`;
      d +=
        b < a
          ? `${arc(k, 0, a - k, y)}H${b + k}${arc(k, 1, b, y - k)}`
          : `${arc(k, 1, a + k, y)}H${b - k}${arc(k, 0, b, y - k)}`;
    }

    d += `V${r(0)}${arc(r(0), 1, L[0] + r(0), 0)}Z`;
    return { d, W, H };
  });
</script>

<span class="joined">
  {#if shape}
    <svg class="bg" width={shape.W} height={shape.H} aria-hidden="true">
      <path d={shape.d} />
    </svg>
  {/if}
  {#each lines as text, i (i)}
    <span class="line" data-line={i} bind:offsetWidth={widths[i]} bind:offsetHeight={heights[i]}
      >{#if line}{@render line(text, i)}{:else}{text}{/if}</span
    >
  {/each}
</span>

<style>
  .joined {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    isolation: isolate;
  }

  .bg {
    position: absolute;
    left: 50%;
    top: 0;
    z-index: -1;
    translate: -50% 0;
    overflow: visible;
    fill: var(--joined-bg, #2a2a2a);
    opacity: var(--joined-bg-opacity, 1);
    transition: opacity 0.2s ease-out;
  }

  .line {
    padding: 0 var(--joined-pad, 4px);
    white-space: nowrap;
  }
</style>
