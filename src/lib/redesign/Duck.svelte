<script lang="ts">
  // The 3D duck head. It spins in once loaded (see the entrance in scene.ts);
  // until then the spot is empty. The Figma render is only a fallback, for
  // when WebGL or the model isn't available.

  // The canvas reaches this far past the box, so a turned or dragged head
  // isn't clipped (keep it under the gap to the text below).
  const OVERSCAN = 28;
  // Head size in its box. 1.55 matched the Figma render; this is a bit bigger.
  const ZOOM = 1.8;

  let canvas: HTMLCanvasElement;
  let failed = $state(false);

  $effect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    // three.js is ~600 KB: load it after the page, not with it
    import("../duck/scene")
      .then(({ mountDuck }) => {
        if (cancelled) return;
        dispose = mountDuck(canvas, {
          overscan: OVERSCAN,
          zoom: ZOOM,
          facing: "right",
          turn: 22, // degrees from straight-on (the original view is 34.5)
          onError: () => (failed = true)
        });
      })
      .catch((err) => {
        console.warn("Duck couldn't start, showing the picture", err);
        failed = true;
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  });
</script>

<div class="duck" style:--poster-scale={ZOOM / 1.55} style:--overscan="{OVERSCAN}px">
  {#if failed}
    <img class="poster" src="/assets/duck/duck-poster.png" alt="A duck in a cap" />
  {/if}
  <canvas
    class:hidden={failed}
    bind:this={canvas}
    style:inset="-{OVERSCAN}px"
    style:width="calc(100% + {OVERSCAN * 2}px)"
    style:height="calc(100% + {OVERSCAN * 2}px)"
    tabindex={failed ? -1 : 0}
    role="button"
    aria-label="A duck in a cap. Press to quack."></canvas>
</div>

<style>
  .duck {
    position: relative;
    width: 142px;
    height: 169px;
  }

  .poster,
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .poster {
    object-fit: contain;
    object-position: bottom;
    /* the render faces left; mirror it to match the 3D duck, which faces right */
    transform: scaleX(-1) scale(var(--poster-scale));
    transform-origin: bottom center;
  }

  canvas {
    display: block;
    cursor: pointer;
  }

  /* the canvas reaches past the box (overscan): ring the box, not the canvas */
  canvas:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.6);
    outline-offset: calc(var(--overscan) * -1 + 4px);
    border-radius: 24px;
  }

  canvas.hidden {
    display: none;
  }
</style>
