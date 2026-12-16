<script lang="ts">
  // A copy-link link. On hover the file icon from Figma (pl-website-26,
  // "Group 38") pops up and follows the cursor on a spring: it trails behind,
  // swings with how fast you move, and settles at its resting tilt. A click
  // copies the link's full URL and the icon turns into a "Link copied!" pill
  // (Figma "Frame 19") for a moment. Cmd/Ctrl/Shift/middle-click still open it.
  import type { Snippet } from "svelte";

  let { href, children }: { href: string; children: Snippet } = $props();

  // Where the floater's centre sits relative to the cursor: a little right of
  // it and above the line (from the icon's spot in the design).
  const OFFSET_X = 14;
  const OFFSET_Y = -19; // from the top of the line box
  const FOLLOW_Y = 0.3; // how much it follows the cursor up and down
  const COPIED_FOR = 1600; // ms the pill stays

  // springs: stiffness, damping (per second)
  const MOVE = { k: 320, c: 24 };
  const SWING = { k: 220, c: 11 }; // looser, so the tilt wobbles a little
  const POP = { k: 400, c: 26 };
  const SWING_PER_SPEED = 0.025; // degrees of tilt per px/s of sideways speed
  const MAX_SWING = 24;

  let link: HTMLAnchorElement;
  let floater: HTMLSpanElement;
  let copied = $state(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  let hovering = false;

  const reduceMotion =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // the floater's centre (relative to the link's top-left), velocity, swing, scale
  let x = 0, y = 0, vx = 0, vy = 0;
  let tx = 0, ty = 0;
  let rot = 0, vrot = 0;
  let scale = 0, vscale = 0, targetScale = 0;
  let frame = 0;
  let last = 0;

  function targetAt(clientX: number, clientY: number) {
    const r = link.getBoundingClientRect();
    tx = clientX - r.left + OFFSET_X;
    ty = OFFSET_Y + (clientY - r.top - r.height / 2) * FOLLOW_Y;
  }

  function render() {
    const s = Math.max(0, scale); // the spring can dip just under 0 on the way out
    floater.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${s})`;
    floater.style.opacity = String(Math.min(1, s * 1.5));
  }

  function step(now: number) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    vx += ((tx - x) * MOVE.k - vx * MOVE.c) * dt;
    vy += ((ty - y) * MOVE.k - vy * MOVE.c) * dt;
    x += vx * dt;
    y += vy * dt;
    const swing = Math.max(-MAX_SWING, Math.min(MAX_SWING, vx * SWING_PER_SPEED));
    vrot += ((swing - rot) * SWING.k - vrot * SWING.c) * dt;
    rot += vrot * dt;
    vscale += ((targetScale - scale) * POP.k - vscale * POP.c) * dt;
    scale += vscale * dt;
    render();

    const gone = targetScale === 0 && scale < 0.01; // hidden: no need to finish the swing
    const settled =
      gone ||
      (Math.abs(tx - x) < 0.1 && Math.abs(ty - y) < 0.1 && Math.abs(vx) + Math.abs(vy) < 1 &&
        Math.abs(rot) < 0.05 && Math.abs(vrot) < 0.5 &&
        Math.abs(targetScale - scale) < 0.005 && Math.abs(vscale) < 0.05);
    if (settled) {
      if (targetScale === 0) scale = vscale = 0;
      render();
      frame = 0;
    } else frame = requestAnimationFrame(step);
  }

  function run() {
    if (reduceMotion) {
      x = tx; y = ty; rot = 0; scale = targetScale;
      render();
      return;
    }
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }

  function show(clientX: number, clientY: number) {
    targetAt(clientX, clientY);
    if (scale < 0.05) {
      // appear right where the cursor is, not fly in from the last spot
      x = tx; y = ty + 6; vx = vy = 0;
      rot = -8; vrot = 0;
    }
    targetScale = 1;
    run();
  }

  function enter(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    hovering = true;
    show(e.clientX, e.clientY);
  }

  function move(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    targetAt(e.clientX, e.clientY);
    run();
  }

  function leave() {
    hovering = false;
    if (copied) return; // let the pill finish, then hide
    targetScale = 0;
    run();
  }

  async function click(e: MouseEvent) {
    // new tab / window / download: leave those to the browser
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const url = new URL(href, location.href).href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      location.href = url; // no clipboard (e.g. not https): just open it
      return;
    }
    // from the keyboard there's no cursor: show it over the end of the link
    if (e.detail === 0 || !hovering) {
      const r = link.getBoundingClientRect();
      show(r.right - OFFSET_X - 8, r.top + r.height / 2);
    }
    copied = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copied = false;
      if (!hovering) {
        targetScale = 0;
        run();
      }
    }, COPIED_FOR);
  }

  $effect(() => () => {
    cancelAnimationFrame(frame);
    clearTimeout(copiedTimer);
  });
</script>

<a
  bind:this={link}
  {href}
  onpointerenter={enter}
  onpointermove={move}
  onpointerleave={leave}
  onclick={click}
  >{@render children()}<span class="floater" class:copied bind:this={floater} aria-hidden="true"
    ><span class="icon"
      ><img class="file" src="/assets/redesign/md-file.svg" alt="" width="64.96" height="70" /><img
        class="glyph"
        src="/assets/redesign/md-file-link.svg"
        alt=""
        width="16.4841"
        height="8.99216"
      /></span
    ><span class="pill"><span class="pill-text">Link copied!</span></span></span
  ><span class="sr-only" role="status">{copied ? "Link copied" : ""}</span></a
>

<style>
  a {
    position: relative;
    display: inline-block;
    color: inherit;
    text-decoration-line: underline;
    text-decoration-style: dotted;
    text-decoration-color: rgba(209, 207, 177, 0.55); /* the beige of the "Link copied!" pill */
    text-decoration-thickness: 0.06em; /* 2px at 33px: bigger, clearer dots */
    text-underline-position: from-font;
    text-decoration-skip-ink: none;
    transition: text-decoration-color 0.15s ease;
  }

  a:hover {
    text-decoration-color: #d1cfb1;
  }

  /* a point at the floater's centre; the icon and the pill hang off it */
  .floater {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    opacity: 0;
    transform: scale(0);
    will-change: transform;
    z-index: 1;
  }

  .icon,
  .pill {
    position: absolute;
    transition:
      transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1),
      opacity 0.15s ease;
  }

  /* the icon's box in the design (file shape without its shadow), at its tilt */
  .icon {
    left: -18.48px;
    top: -21px;
    width: 36.96px;
    height: 42px;
    transform: rotate(4.83deg);
  }

  /* the file's drop shadow reaches past its box, mostly down and to the left */
  .file {
    position: absolute;
    left: -24px;
    top: -6px;
    max-width: none;
  }

  /* under the squiggle, low and left of centre (from the design) */
  .glyph {
    position: absolute;
    left: 5.58px;
    top: 27.39px;
    max-width: none;
  }

  /* in the design the pill sits a little right of and below the icon */
  .pill {
    --pill-at: translate(-50%, -50%) translate(6px, 13px) rotate(-6.5deg);
    left: 0;
    top: 0;
    padding: 8px 9px; /* the design has 10px; a bit tighter */
    display: flex;
    align-items: center;
    border-radius: 30px;
    background: linear-gradient(to bottom, #d9d9d9, #d1cfb1);
    filter: drop-shadow(-10px 8px 7px rgba(0, 0, 0, 0.75));
    font-family: var(--r-font-display);
    font-weight: 500; /* Whyte Medium, as in the design */
    font-size: 13px;
    line-height: 1.2;
    color: #000;
    white-space: nowrap;
    opacity: 0;
    transform: var(--pill-at) scale(0.4);
  }

  /* trimmed to cap height and baseline (like the Figma text), so centring the
     box centres the capitals; trim only works on a block, not the flex pill */
  .pill-text {
    display: block;
    text-box: trim-both cap alphabetic;
  }

  .copied .icon {
    opacity: 0;
    transform: rotate(4.83deg) scale(0.4);
  }

  .copied .pill {
    opacity: 1;
    transform: var(--pill-at);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .icon,
    .pill {
      transition: opacity 0.15s ease;
    }
  }
</style>
