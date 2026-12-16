<script lang="ts">
  // Dark Ages of the Web's card: the site's own logo, its title over the
  // earth, on nothing. At rest a still of it. Over the card the earth spins
  // (the site's own GIF, loaded only then, so the page stays light, and
  // started from its first frame each time) while the title keeps still on
  // top of it.
  const STILL = "/assets/pets/dark-ages-still.webp";
  const EARTH = "/assets/pets/dark-ages-earth.gif";
  const TITLE = "/assets/pets/dark-ages-title.webp";

  // the logo's layout, as the site has it, in px of the title's own size
  const ART = [420, 315];
  const EARTH_AT = { x: 92, y: 0, size: 229 };
  const TITLE_AT = { y: 53, h: 262 };

  let box: HTMLElement | undefined = $state();
  let playing = $state(false);

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    if (!box || reduced) return;
    const card = (box.closest("a") as HTMLElement | null) ?? box;
    const enter = () => (playing = true);
    const leave = () => (playing = false);
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    return () => {
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
    };
  });

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <div class="art" style:aspect-ratio="{ART[0]} / {ART[1]}">
    <img class="fill" src={STILL} alt="" loading="lazy" />
    {#if playing}
      <img
        src={EARTH}
        alt=""
        style:left={pct(EARTH_AT.x, ART[0])}
        style:top={pct(EARTH_AT.y, ART[1])}
        style:width={pct(EARTH_AT.size, ART[0])}
        style:height={pct(EARTH_AT.size, ART[1])}
      />
      <img
        src={TITLE}
        alt=""
        style:left="0"
        style:top={pct(TITLE_AT.y, ART[1])}
        style:width="100%"
        style:height={pct(TITLE_AT.h, ART[1])}
      />
    {/if}
  </div>
</div>

<style>
  /* in the same box as the covers beside it, the logo fitted in it */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
    display: grid;
    place-items: center;
    container-type: size;
  }

  .art {
    position: relative;
    width: min(100cqw, 100cqh * 420 / 315);
  }

  img {
    position: absolute;
    /* chunky pixels, as on the site */
    image-rendering: pixelated;
  }

  .fill {
    inset: 0;
    width: 100%;
    height: 100%;
  }
</style>
