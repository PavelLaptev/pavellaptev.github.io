<script lang="ts">
  // Berlin Brutalism's card: the Rosa Röhre model itself, turning a little
  // to follow the mouse across the card. Nothing shows until it has loaded,
  // then it fades in (and without WebGL the card stays empty). three.js loads
  // only once the card is near.
  import type { ModelScene } from "./model-scene";

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let ready = $state(false);
  let near = $state(false);
  let seen = $state(false);
  let scene: ModelScene | undefined = $state();

  $effect(() => {
    if (!box) return;
    const soon = new IntersectionObserver(([e]) => e.isIntersecting && (near = true), {
      rootMargin: "400px 0px",
    });
    const visible = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    soon.observe(box);
    visible.observe(box);
    return () => {
      soon.disconnect();
      visible.disconnect();
    };
  });

  $effect(() => {
    if (!near || !canvas) return;
    const el = canvas;
    let cancelled = false;
    let mounted: ModelScene | undefined;
    import("./model-scene")
      .then(({ mountModel }) => {
        if (cancelled) return;
        mounted = mountModel(el, {
          model: "/assets/pets/rosaroehre.glb",
          hdri: "/assets/pets/industrial_room.hdr",
          turn: 90,
          // a little higher than the site's [140, 60, 100], as in its cover
          view: [140, 90, 100],
          facing: -14, // the long side on, its left end towards you
          // the whole of the covers' box above the caption
          fill: 1,
          onReady: () => (ready = true),
          onError: (err) => console.warn("Rosa Röhre couldn't load", err),
        });
        scene = mounted;
      })
      .catch((err) => console.warn("three.js couldn't start", err));
    return () => {
      cancelled = true;
      mounted?.dispose();
      scene = undefined;
    };
  });

  $effect(() => scene?.setRunning(seen));
</script>

<div
  class="thumb"
  bind:this={box}
  aria-hidden="true"
>
  <canvas bind:this={canvas} class:ready></canvas>
</div>

<style>
  /* bigger than the covers' box: up past the card's top, as far as the
     caption's top below and out to the card's sides, so the building is
     the row's largest; the mouse anywhere over the card turns the model
     (the canvas reaches past the box as it turns, see below) */
  .thumb {
    position: absolute;
    inset: -24px -6px 66px;
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    transition: opacity 0.5s ease-out;
  }

  /* model-scene sizes the canvas past the card, so a turned building can
     spill over the page; above the neighbouring cards, and never in the way
     of their clicks */
  canvas {
    display: block;
    opacity: 0;
    z-index: 2;
    pointer-events: none;
  }

  canvas.ready {
    opacity: 1;
  }
</style>
