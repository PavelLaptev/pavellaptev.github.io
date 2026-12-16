<script lang="ts">
  // "GitButler" in the intro: a plain link to the website that, on hover or
  // focus, also lays two tilted link pills over the word
  // (Figma pl-website-26, "Group 1948754917"). On touch the first tap opens them
  // and a second tap follows the link.

  const FIGMA_URL = "https://www.figma.com/community/file/1681830162435296285/gitbutler-desktop-3-5";

  // x, y: the pill's centre from the menu's top-left; r: its tilt (from the design)
  const LINKS = [
    { label: "Homepage", icon: "gitbutler", href: "https://gitbutler.com/", x: 77.14, y: 41.95, r: -18.62 },
    { label: "Design’25—26", icon: "figma", href: FIGMA_URL, x: 109.4, y: 92.15, r: -7.82 },
  ];

  const OPEN_AFTER = 40; // ms of hover before it opens, so passing over doesn't flash it
  const CLOSE_AFTER = 200; // ms after leaving, so the cursor can cross the gaps

  let open = $state(false);
  let wrap: HTMLSpanElement;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function later(next: boolean, ms: number) {
    clearTimeout(timer);
    if (open === next) return;
    timer = setTimeout(() => (open = next), ms);
  }

  function enter(e: PointerEvent) {
    if (e.pointerType !== "touch") later(true, OPEN_AFTER);
  }

  function leave(e: PointerEvent) {
    if (e.pointerType !== "touch") later(false, CLOSE_AFTER);
  }

  // a touch has no hover: the first tap opens the pills instead of leaving the page
  function tap(e: MouseEvent) {
    if (!open && (e as PointerEvent).pointerType === "touch") {
      e.preventDefault();
      clearTimeout(timer);
      open = true;
    }
  }

  function focusout(e: FocusEvent) {
    if (!wrap.contains(e.relatedTarget as Node)) later(false, 0);
  }

  function keydown(e: KeyboardEvent) {
    if (e.key === "Escape" && open) {
      clearTimeout(timer);
      open = false;
      wrap.querySelector<HTMLAnchorElement>(".link")?.focus();
    }
  }

  // a tap anywhere else closes it on touch
  $effect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.contains(e.target as Node)) open = false;
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  });

  $effect(() => () => clearTimeout(timer));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
  class="gb"
  class:open
  bind:this={wrap}
  onpointerenter={enter}
  onpointerleave={leave}
  onfocusin={() => later(true, 0)}
  onfocusout={focusout}
  onkeydown={keydown}
>
  <a
    class="link"
    href="https://gitbutler.com/"
    target="_blank"
    rel="noopener"
    aria-expanded={open}
    aria-controls="gb-menu"
    onclick={tap}>GitButler</a
  >
  <span class="menu" id="gb-menu">
    {#each LINKS as l, i}
      <a
        class="pill"
        href={l.href}
        target="_blank"
        rel="noopener"
        tabindex={open ? 0 : -1}
        style="--x:{l.x}px; --y:{l.y}px; --r:{l.r}deg; --i:{i}"
      >
        {#if l.icon === "gitbutler"}
          <img class="icon" src="/assets/redesign/gb-menu/gitbutler.svg" alt="" width="22" height="22" />
        {:else}
          <span class="icon tile"
            ><img src="/assets/redesign/gb-menu/figma.svg" alt="" width="11.8519" height="18" /></span
          >
        {/if}
        <span class="label">{l.label}</span>
        <span class="arrow" aria-hidden="true"
          ><img src="/assets/redesign/gb-menu/arrow.svg" alt="" width="10.0377" height="10.0377" /></span
        >
      </a>
    {/each}
  </span>
</span>

<style>
  .gb {
    position: relative;
    display: inline-block;
  }

  /* dotted underline, like the MD file link, in GitButler teal */
  .link {
    color: inherit;
    text-decoration-line: underline;
    text-decoration-style: dotted;
    text-decoration-color: rgba(61, 233, 212, 0.55); /* GitButler teal, from its icon */
    text-decoration-thickness: 0.06em; /* 2px at 33px: bigger, clearer dots */
    text-underline-position: from-font;
    text-decoration-skip-ink: none;
    transition: text-decoration-color 0.15s ease;
  }

  .link:hover,
  .open .link {
    text-decoration-color: #3de9d4;
  }

  /* the pills' box lies over the word itself (from the design): its left edge
     just before the "G", its top well above the line. Only the pills catch
     the pointer, and they overlap the word, so moving onto one keeps it open */
  .menu {
    position: absolute;
    left: -0.09em; /* -3px at the 33px desktop size */
    top: -2.23em; /* -73.5px */
    z-index: 5;
    width: 190px;
    height: 122px;
    pointer-events: none;
  }

  .open .pill {
    pointer-events: auto;
  }

  .pill {
    --at: translate(-50%, -50%) translate(var(--x), var(--y));
    position: absolute;
    left: 0;
    top: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px 8px 8px;
    border-radius: 10px;
    background: #333;
    filter: drop-shadow(0 11px 12px rgba(0, 0, 0, 0.45));
    font-family: var(--r-font-ui);
    font-size: 16px;
    line-height: 1.3;
    color: #fff;
    text-decoration: none;
    white-space: nowrap;
    /* closed: sunk into the word, flat and small */
    opacity: 0;
    visibility: hidden;
    transform: var(--at) translateY(14px) rotate(0deg) scale(0.6);
    transition:
      transform 0.22s ease,
      opacity 0.12s ease,
      background-color 0.15s ease,
      visibility 0s linear 0.22s;
  }

  /* open: each pill springs out to its spot and tilt, one after another */
  .open .pill {
    opacity: 1;
    visibility: visible;
    transform: var(--at) rotate(var(--r));
    transition:
      transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1) calc(var(--i) * 30ms),
      opacity 0.1s ease calc(var(--i) * 30ms),
      background-color 0.15s ease,
      visibility 0s;
  }

  .open .pill:hover,
  .open .pill:focus-visible {
    background: #3d3d3d;
    outline: none;
    transform: var(--at) rotate(var(--r)) scale(1.04);
    transition:
      transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1),
      background-color 0.15s ease;
  }

  .icon {
    flex: none;
    display: block;
    width: 22px;
    height: 22px;
  }

  .tile {
    display: grid;
    place-items: center;
    border-radius: 7px;
    background: #0a0a0a;
  }

  .tile img {
    display: block;
  }

  /* the 9px arrow box; the stroke spills just past it, as in the design */
  .arrow {
    position: relative;
    flex: none;
    width: 9px;
    height: 9px;
  }

  .arrow img {
    position: absolute;
    left: -0.43px;
    bottom: -0.43px;
    max-width: none;
    transition: transform 0.15s ease;
  }

  .pill:hover .arrow img {
    transform: translate(1.5px, -1.5px);
  }

  @media (prefers-reduced-motion: reduce) {
    .pill,
    .open .pill,
    .open .pill:hover {
      transition: opacity 0.15s ease;
    }
  }
</style>
