<script lang="ts">
  // DETACH THEM ALL!: the burst drifts toward the cursor; hovered, it really
  // goes off: the icon kicks, the bursts blast out, a flash and a shockwave
  // roll out and shards fly off past the icon's edge. It goes off again every
  // few seconds while the cursor stays.
  import { onDestroy, untrack } from "svelte";
  import type { Look } from "./types";
  let { active = false, look = { x: 0, y: 0 } }: { active?: boolean; look?: Look } = $props();

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let root: HTMLElement | undefined = $state();
  let outer: SVGGElement | undefined = $state();
  let inner: SVGGElement | undefined = $state();
  let flash: HTMLElement | undefined = $state();
  let ring: HTMLElement | undefined = $state();

  type Shard = { id: number; dx: number; dy: number; size: number; spin: number; ms: number; color: string; shape: string };
  let shards = $state<Shard[]>([]);
  let nextId = 0;

  const COLORS = ["#FF6161", "#FF6161", "#FFF261", "#FFF261", "#ffffff", "#C47CD2"];
  const SHAPES = [
    "polygon(50% 0, 100% 100%, 0 70%)",
    "polygon(0 0, 100% 30%, 40% 100%)",
    "polygon(20% 0, 100% 50%, 10% 100%)",
    "polygon(0 20%, 100% 0, 70% 100%, 10% 80%)",
  ];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

  function boom() {
    if (reduced) return;
    const ease = "cubic-bezier(0.2, 0.9, 0.3, 1)";

    root?.animate(
      [
        { translate: "0 0" },
        { translate: "-4px 3px" },
        { translate: "4px -3px" },
        { translate: "-3px -2px" },
        { translate: "2px 2px" },
        { translate: "0 0" },
      ],
      { duration: 320, easing: "linear" },
    );
    outer?.animate(
      [
        { scale: 1, rotate: "0deg" },
        { scale: 1.55, rotate: "14deg", offset: 0.25 },
        { scale: 0.92, rotate: "4deg", offset: 0.6 },
        { scale: 1, rotate: "0deg" },
      ],
      { duration: 900, easing: ease },
    );
    inner?.animate(
      [
        { scale: 1, rotate: "0deg" },
        { scale: 1.9, rotate: "-24deg", offset: 0.2 },
        { scale: 0.85, rotate: "-6deg", offset: 0.55 },
        { scale: 1, rotate: "0deg" },
      ],
      { duration: 900, easing: ease },
    );
    flash?.animate(
      [
        { opacity: 0, scale: 0.3 },
        { opacity: 1, scale: 1.1, offset: 0.15 },
        { opacity: 0, scale: 1.8 },
      ],
      { duration: 450, easing: "ease-out" },
    );
    ring?.animate(
      [
        { opacity: 0.9, scale: 0.2, borderWidth: "6px" },
        { opacity: 0, scale: 2.4, borderWidth: "1px" },
      ],
      { duration: 650, easing: "cubic-bezier(0.1, 0.7, 0.3, 1)" },
    );

    const fresh: Shard[] = Array.from({ length: 18 }, (_, k) => {
      // spread round the circle, with some jitter so it never looks regular
      const a = (k / 18) * Math.PI * 2 + rand(-0.2, 0.2);
      const dist = rand(62, 118);
      return {
        id: nextId++,
        dx: Math.cos(a) * dist,
        dy: Math.sin(a) * dist,
        size: rand(5, 12),
        spin: rand(-720, 720),
        ms: rand(650, 1050),
        color: pick(COLORS),
        shape: pick(SHAPES),
      };
    });
    shards = [...shards, ...fresh];
    const ids = new Set(fresh.map((s) => s.id));
    setTimeout(() => (shards = shards.filter((s) => !ids.has(s.id))), 1200);
  }

  // Throws one shard out, then lets it drop a little as it fades.
  function fly(el: HTMLElement, s: Shard) {
    el.animate(
      [
        { translate: "0 0", rotate: "0deg", scale: 1, opacity: 1 },
        { translate: `${s.dx}px ${s.dy}px`, rotate: `${s.spin * 0.7}deg`, scale: 1, opacity: 1, offset: 0.6 },
        { translate: `${s.dx * 1.12}px ${s.dy * 1.12 + 26}px`, rotate: `${s.spin}deg`, scale: 0.4, opacity: 0 },
      ],
      { duration: s.ms, easing: "cubic-bezier(0.15, 0.85, 0.35, 1)", fill: "forwards" },
    );
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  $effect(() => {
    if (!active) return;
    // untracked: boom() reads and writes `shards`, which must not re-run this
    untrack(boom);
    timer = setInterval(boom, 2600);
    return () => clearInterval(timer);
  });
  onDestroy(() => clearInterval(timer));
</script>

<div class="boom" bind:this={root}>
  <div class="icon">
    <svg width="108" height="108" viewBox="0 0 108 108" fill="none" aria-hidden="true">
      <path
        d="M0 22C0 9.84974 9.84974 0 22 0H86C98.1503 0 108 9.84974 108 22V86C108 98.1503 98.1503 108 86 108H22C9.84974 108 0 98.1503 0 86V22Z"
        fill="url(#dt-bg)"
      />
      <g class="blast" bind:this={outer}>
        <g class="burst" style:translate="{look.x * 3}px {look.y * 3}px" style:rotate="{look.x * 10}deg">
          <path
            d="M80.7863 47.6183L98.8236 55.0685L80.7863 62.5187L99.9999 100.162L67.0623 71.5373L49.025 98.9853L43.9276 73.89L10.5978 80.1638L39.2222 62.5187L17.2638 59.7739L36.0853 51.1473L7.85303 34.2864L41.1828 41.7366L30.5957 28.4047L46.2802 34.2864L36.0853 6.83841L60.7885 32.718L67.0623 11.1517L70.9835 32.718L93.334 13.8965L80.7863 47.6183Z"
            fill="#FF6161"
          />
        </g>
      </g>
      <g class="blast" bind:this={inner}>
        <g class="burst" style:translate="{look.x * 7}px {look.y * 7}px" style:rotate="{-look.x * 16}deg">
          <path
            d="M70.0251 51.8098L86.7013 55.2991L70.0251 57.962L87.4522 84.477L64.4354 61.6856L54.915 83.7159L55.0127 62.657L30.387 71.5373L53.0963 57.962L34.6419 58.3438L51.8186 53.2669L28.635 41.8519L53.8948 49.3814L43.1516 38.0461L55.971 46.3053L46.6556 24.0914L61.8801 45.6577L66.4282 26.8823L66.0325 45.6577L83.1973 28.6584L70.0251 51.8098Z"
            fill="#FFF261"
          />
        </g>
      </g>
      <defs>
        <linearGradient id="dt-bg" x1="54" y1="0" x2="54" y2="108" gradientUnits="userSpaceOnUse">
          <stop stop-color="#430547" />
          <stop offset="0.875" stop-color="#AD5BC1" />
          <stop offset="1" stop-color="#C47CD2" />
        </linearGradient>
      </defs>
    </svg>
    <span class="flash" bind:this={flash}></span>
  </div>

  <!-- outside the icon's rounded clip, so the blast can leave the frame -->
  <div class="debris" aria-hidden="true">
    <span class="ring" bind:this={ring}></span>
    {#each shards as s (s.id)}
      <span
        class="shard"
        style:width="{s.size}px"
        style:height="{s.size}px"
        style:background={s.color}
        style:clip-path={s.shape}
        {@attach (el) => fly(el, s)}
      ></span>
    {/each}
  </div>
</div>

<style>
  .boom {
    position: relative;
    width: 108px;
    height: 108px;
  }

  .icon {
    position: relative;
  }

  svg {
    display: block;
  }

  /* the bursts' centre */
  .blast,
  .burst {
    transform-box: view-box;
    transform-origin: 53.9px 53.5px;
  }

  .flash {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 50%, #fff 0%, #fff6b0 22%, rgba(255, 200, 120, 0.4) 45%, transparent 70%);
    mix-blend-mode: screen;
    opacity: 0;
    pointer-events: none;
  }

  .debris {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  .ring {
    position: absolute;
    left: -54px;
    top: -54px;
    width: 108px;
    height: 108px;
    border: 3px solid #fff261;
    border-radius: 50%;
    opacity: 0;
  }

  .shard {
    position: absolute;
    left: 0;
    top: 0;
    margin: -5px 0 0 -5px;
  }
</style>
