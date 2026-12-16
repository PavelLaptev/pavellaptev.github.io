<script lang="ts">
  import { onDestroy } from "svelte";

  // Stills from the rooms at emptyrooms.stream, in the order they get flicked through on hover.
  const rooms = [
    "eraserhead",
    "silenthill",
    "human",
    "shining",
    "skinamarink",
    "alien",
    "woods",
  ].map((name) => `/assets/pets/empty-rooms/${name}.webp`);

  // Index of the room each of the three frames shows.
  let shown = $state([0, 1, 2]);
  let timer: ReturnType<typeof setInterval> | null = null;
  let step = 0;

  function start() {
    if (timer || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer = setInterval(() => {
      // Move one frame at a time to the next room nobody is looking at.
      const frame = step % 3;
      const next = (Math.max(...shown) + 1) % rooms.length;
      shown[frame] = shown.includes(next) ? (next + 1) % rooms.length : next;
      step++;
    }, 650);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  onDestroy(stop);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="thumb"
  aria-hidden="true"
  onpointerenter={start}
  onpointerleave={stop}
>
  {#each shown as room, i}
    <div class="frame frame-{i}">
      {#each rooms as src, r}
        <img
          {src}
          alt=""
          loading="lazy"
          class:visible={r === room}
        />
      {/each}
    </div>
  {/each}
  <div class="grain"></div>
</div>

<style>
  .thumb {
    position: relative;
    width: 100%;
    aspect-ratio: 520 / 380;
    margin-bottom: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3%;
    /* Lets the frames size their perspective to the card's width. */
    container-type: inline-size;
  }

  .frame {
    position: relative;
    flex: none;
    width: 30%;
    height: 84%;
    border-radius: 999px;
    overflow: hidden;
    background: #111;
    transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  /* The side frames turn their outer edges away, like the wings of a triptych. */
  .frame-0 {
    transform-origin: right center;
    transform: perspective(45cqw) rotateY(-38deg);
  }

  .frame-1 {
    width: 37%;
    height: 100%;
  }

  .frame-2 {
    transform-origin: left center;
    transform: perspective(45cqw) rotateY(38deg);
  }

  :global(.link-card:hover) .frame-0 {
    transform: perspective(45cqw) rotateY(-20deg);
  }

  :global(.link-card:hover) .frame-2 {
    transform: perspective(45cqw) rotateY(20deg);
  }

  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transform: scale(1.12);
    transition:
      opacity 0.35s ease,
      transform 4s ease-out;
  }

  img.visible {
    opacity: 1;
  }

  :global(.link-card:hover) img.visible {
    transform: scale(1);
  }

  .grain {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    transition: opacity 0.3s ease;
    animation: grain 0.4s steps(3) infinite;
  }

  :global(.link-card:hover) .grain {
    opacity: 0.5;
  }

  @keyframes grain {
    0% { background-position: 0 0; }
    33% { background-position: -37px 21px; }
    66% { background-position: 18px -44px; }
    100% { background-position: 0 0; }
  }

  @media (prefers-reduced-motion: reduce) {
    .frame,
    img {
      transition: none;
    }
    .grain {
      animation: none;
    }
  }
</style>
