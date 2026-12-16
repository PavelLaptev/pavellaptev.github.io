<script lang="ts">
  // Markdown Theme Shell's card: the tool's scallop, in 3D, in porcelain,
  // turning to follow the mouse (see shell-scene.ts). Nothing shows until
  // it's drawn (and without WebGL, or with reduced motion, the card stays
  // empty). three.js loads only once the card is near.
  import type { ShellScene } from "./shell-scene";

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let near = $state(false);
  let seen = $state(false);
  let scene: ShellScene | undefined = $state();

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
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = canvas;
    let cancelled = false;
    let mounted: ShellScene | undefined;
    import("./shell-scene")
      .then(({ mountShell }) => {
        if (cancelled) return;
        mounted = mountShell(el);
        scene = mounted;
      })
      .catch(() => {
        // no WebGL: the card stays empty
      });
    return () => {
      cancelled = true;
      mounted?.dispose();
      scene = undefined;
    };
  });

  $effect(() => {
    scene?.setRunning(seen);
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  /* in the same box as the covers beside it, Patchtab's frame */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
  }

  canvas {
    position: absolute;
  }

  /* bigger than the box: out to the card's sides and top */
  canvas {
    inset: -16px auto auto -14px;
    width: calc(100% + 28px);
    height: calc(100% + 16px);
    pointer-events: none;
  }
</style>
