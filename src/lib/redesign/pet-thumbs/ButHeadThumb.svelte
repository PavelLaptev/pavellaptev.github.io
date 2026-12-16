<script lang="ts">
  // ButHead's card: the name, set big in the typeface itself, on two lines,
  // with the italic u and a bowtie. Pointing at a letter rolls just that one;
  // its stand-in is picked from glyphs about as wide, so the lines keep their
  // shape, and it takes on a random colour, as light as the mint so it reads
  // the same on the dark card; it changes in place, the new colour easing
  // in. The letters stay as they were left when the pointer leaves the card;
  // some 3 to 6 seconds later they drift back to "But Head", one at a time at
  // random moments. Coming back to the card first
  // holds them as they are.
  const WORD = ["B", "u", "t", "H", "e", "a", "d"];
  const ITALIC = 1; // the u
  const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const LOWER = "abcdefghijklmnopqrstuvwxyz";
  const LIKE = 0.15; // how far a stand-in's width may stray

  let chars = $state([...WORD]);
  // each letter's hue, or null for the card's own mint
  let hues = $state<(number | null)[]>(WORD.map(() => null));
  let pool: string[][] = [];
  // the font measured on a canvas at 100px, once it's in
  let ctx = $state<CanvasRenderingContext2D | null>(null);

  // stand-ins for each position, measured once the fonts are in
  $effect(() => {
    Promise.all([
      document.fonts.load('100px "But Head"'),
      document.fonts.load('italic 100px "But Head"'),
    ]).then(() => {
      const c = document.createElement("canvas").getContext("2d");
      if (!c) return;
      pool = WORD.map((ch, i) => {
        c.font = `${i === ITALIC ? "italic " : ""}100px "But Head"`;
        const width = (g: string) => c.measureText(g).width;
        const target = width(ch);
        const set = ch === ch.toUpperCase() ? UPPER : LOWER;
        return [...set].filter(
          (g) => g !== ch && Math.abs(width(g) - target) <= target * LIKE,
        );
      });
      c.font = '100px "But Head"';
      ctx = c;
    });
  });

  // putting the name back, a while after the pointer has gone ----------------
  const RESET_AFTER = 3_000; // ms before the first letter goes back
  const RESET_SPREAD = 3_000; // over which the rest follow, at random
  let timers: ReturnType<typeof setTimeout>[] = [];

  function hold() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function resetLater() {
    hold();
    WORD.forEach((ch, i) => {
      if (chars[i] === ch && hues[i] === null) return;
      timers.push(
        setTimeout(
          () => {
            chars[i] = ch;
            hues[i] = null;
          },
          RESET_AFTER + Math.random() * RESET_SPREAD,
        ),
      );
    });
  }

  $effect(() => hold);

  // fires as the pointer comes onto a letter
  function roll(e: PointerEvent) {
    const el = e.target as HTMLElement;
    const i = Number(el.dataset.i);
    const set = pool[i];
    if (!set?.length) return;
    let next = chars[i];
    while (next === chars[i]) next = set[Math.floor(Math.random() * set.length)];
    chars[i] = next;
    // a hue well away from the one it had, so the change shows
    hues[i] = ((hues[i] ?? 160) + 60 + Math.random() * 240) % 360;
  }

  // the letters are inline-blocks (each its own box), which drops the
  // font's kerning between them; put it back by hand, pair by pair, for
  // whichever letters are showing. The italic u doesn't kern with its
  // upright neighbours, and the bowtie and line break end a run.
  const RUNS = [[0], [2], [3, 4, 5, 6]];
  const kern = $derived.by(() => {
    const k = WORD.map(() => 0);
    if (!ctx) return k;
    const w = (t: string) => ctx!.measureText(t).width;
    for (const run of RUNS)
      for (let n = 0; n < run.length - 1; n++) {
        const [a, b] = [chars[run[n]], chars[run[n + 1]]];
        k[run[n]] = (w(a + b) - w(a) - w(b)) / 100;
      }
    return k;
  });

  const tint = (h: number | null) => (h === null ? null : `oklch(0.88 0.13 ${h})`);
</script>

{#snippet letter(i: number)}
  {#if i === ITALIC}<em data-i={i} style:color={tint(hues[i])}>{chars[i]}</em>{:else}<span
      data-i={i}
      style:color={tint(hues[i])}
      style:margin-right={kern[i] ? `${kern[i]}em` : null}>{chars[i]}</span
    >{/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="thumb"
  onpointerenter={hold}
  onpointerleave={resetLater}
>
  <span class="sr">But Head</span>
  <p class="name" aria-hidden="true" onpointerover={roll}>
    {@render letter(0)}{@render letter(1)}{@render letter(2)}<svg
      class="tie"
      viewBox="0 0 120 124"
      ><path d="M0 0 76 62 0 124ZM120 0 120 124 44 62Z" /></svg
    ><br />{@render letter(3)}{@render letter(4)}{@render letter(5)}{@render letter(6)}
  </p>
</div>

<style>
  /* But Head, by Pavel Laptev, under the SIL Open Font License 1.1
     (github.com/gitbutlerapp/but-head) */
  @font-face {
    font-family: "But Head";
    src: url("/assets/redesign/fonts/But-Head-Regular.woff2") format("woff2");
    font-weight: 400;
    font-style: normal;
    font-display: block;
  }

  @font-face {
    font-family: "But Head";
    src: url("/assets/redesign/fonts/But-Head-Italic.woff2") format("woff2");
    font-weight: 400;
    font-style: italic;
    font-display: block;
  }

  .thumb {
    position: absolute;
    inset: 0;
    container-type: size;
  }

  /* Spacing as in the mock: tracked in, lines 0.79em apart. As large as the
     card allows: with the bowtie the art is 1.70em wide and the two lines
     1.56em tall, lined up with the caption at the left, with some 30px
     clear above the caption and about 14px at the top. */
  .name {
    position: absolute;
    left: 24px;
    bottom: 94px;
    margin: 0;
    font-family: "But Head", serif;
    font-size: min((100cqw - 48px) / 1.7, (100cqh - 108px) / 1.56);
    line-height: 0.79;
    letter-spacing: -0.03em;
    color: #9af0c0;
    white-space: nowrap;
    user-select: none;
  }

  /* inline-block (kerning put back by hand, above). A new colour eases in. */
  .name [data-i] {
    display: inline-block;
    transition: color 0.25s ease-out;
  }

  /* the italic file's taller vertical metrics would open up the gap
     between the lines; keep the u out of the line's height */
  .name em {
    font-style: italic;
    line-height: 0;
  }

  /* two triangles overlapping at the knot (both wound the same way, so the
     overlap stays filled), 0.36 × 0.37em, its foot 0.32em
     above the baseline and a little past the t, as in the mock */
  .tie {
    width: 0.36em;
    height: 0.37em;
    margin-left: 0.11em;
    vertical-align: 0.32em;
    fill: currentColor;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
