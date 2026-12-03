<script lang="ts">
  // A small live ASCII canvas made of quadrant block glyphs (▖▗▘▝▚▞▙▛▜▟▀▄▌▐█).
  // Each glyph is drawn as its 2×2 quadrants so it fills the cell exactly,
  // whatever font the visitor has. Moving the pointer repaints the cells under
  // the brush, like the editor does.
  const COLS = 12;
  const ROWS = 6;
  const BRUSH = 1.3; // radius in cells

  // A glyph is a 4-bit mask: top-left, top-right, bottom-left, bottom-right.
  const FULL = 0b1111;

  // Seeded random so the resting pattern is the same on every load.
  let seed = 11;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  // Lean towards full and half blocks so the pattern reads as shapes, not noise.
  const COMMON = [FULL, FULL, FULL, 0b1100, 0b0011, 0b1010, 0b0101, 0b1110, 0b1101, 0b1011, 0b0111];
  const glyph = (r: number) =>
    r < 0.8 ? COMMON[Math.floor((r / 0.8) * COMMON.length)] : Math.floor(((r - 0.8) / 0.2) * 16);

  let cells = $state(Array.from({ length: COLS * ROWS }, () => glyph(rand())));

  let el: HTMLDivElement;
  let last = -1;

  function paint(e: PointerEvent) {
    const box = el.getBoundingClientRect();
    const cx = ((e.clientX - box.left) / box.width) * COLS;
    const cy = ((e.clientY - box.top) / box.height) * ROWS;
    const here = Math.floor(cy) * COLS + Math.floor(cx);
    if (here === last) return;
    last = here;

    for (let y = Math.floor(cy - BRUSH); y <= cy + BRUSH; y++) {
      for (let x = Math.floor(cx - BRUSH); x <= cx + BRUSH; x++) {
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > BRUSH) continue;
        // Solid under the brush, broken glyphs towards its edge.
        cells[y * COLS + x] = d < 0.6 ? FULL : glyph(Math.random());
      }
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="thumb"
  aria-hidden="true"
  bind:this={el}
  onpointermove={paint}
  style="--cols: {COLS}; --rows: {ROWS}"
>
  {#each cells as mask}
    <span class="cell">
      {#each [8, 4, 2, 1] as bit}<i class:on={mask & bit}></i>{/each}
    </span>
  {/each}
</div>

<style>
  .thumb {
    width: 100%;
    aspect-ratio: 520 / 380;
    margin-bottom: 20px;
    display: grid;
    grid-template-columns: repeat(var(--cols), 1fr);
    grid-template-rows: repeat(var(--rows), 1fr);
    row-gap: 1.2%;
    background: #333;
    cursor: crosshair;
  }

  .cell {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
  }

  i {
    transition: background-color 0.12s ease;
  }

  i.on {
    background: #6ee7f9;
  }
</style>
