<script lang="ts">
  // A small static ASCII canvas made of quadrant block glyphs (▖▗▘▝▚▞▙▛▜▟▀▄▌▐█).
  // Each glyph is drawn as its 2×2 quadrants so it fills the cell exactly,
  // whatever font the visitor has.
  const COLS = 12;
  const ROWS = 6;

  // A glyph is a 4-bit mask: top-left, top-right, bottom-left, bottom-right.
  const FULL = 0b1111;

  // Seeded random so the pattern is the same on every load.
  let seed = 11;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  // Lean towards full and half blocks so the pattern reads as shapes, not noise.
  const COMMON = [FULL, FULL, FULL, 0b1100, 0b0011, 0b1010, 0b0101, 0b1110, 0b1101, 0b1011, 0b0111];
  const glyph = (r: number) =>
    r < 0.8 ? COMMON[Math.floor((r / 0.8) * COMMON.length)] : Math.floor(((r - 0.8) / 0.2) * 16);

  const cells = Array.from({ length: COLS * ROWS }, () => glyph(rand()));
</script>

<div class="thumb" aria-hidden="true" style="--cols: {COLS}; --rows: {ROWS}">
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
    /* Matches the ~99px corner baked into the 520×380 pet images. */
    border-radius: 19% / 26%;
    overflow: hidden;
  }

  .cell {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
  }

  i.on {
    background: #6ee7f9;
  }
</style>
