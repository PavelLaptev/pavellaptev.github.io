<script lang="ts">
  // "Some of my Figma plugins": a loose, overlapping pile of
  // plugin icons (Figma: pl-website-26, node 20:756). Hovering one pulls it
  // out of the pile: the others step aside to make room and it shows its
  // name, installs and what it does. The icons lean toward the cursor and
  // each one does its own little thing inside when hovered.
  import type { Component } from "svelte";
  import pluginsData from "../../../public/plugins.json";
  import TokensIcon from "./plugin-icons/TokensIcon.svelte";
  import WarpIcon from "./plugin-icons/WarpIcon.svelte";
  import ImageEditorIcon from "./plugin-icons/ImageEditorIcon.svelte";
  import JsonIcon from "./plugin-icons/JsonIcon.svelte";
  import CompressorIcon from "./plugin-icons/CompressorIcon.svelte";
  import DetachIcon from "./plugin-icons/DetachIcon.svelte";
  import JoinedLines from "./JoinedLines.svelte";
  import { LOOK_REACH, type Look } from "./plugin-icons/types";

  type PluginData = { name: string; url: string; runs: number };
  const plugins = pluginsData as PluginData[];
  const idOf = (p: PluginData) => p.url.split("/").pop()!;
  const byId = new Map(plugins.map((p) => [idOf(p), p]));

  const PROFILE_URL = "https://www.figma.com/@pavellaptev";

  // 284130 -> "284k", 2600 -> "2.6k"
  function short(n: number) {
    if (n >= 10_000) return `${Math.round(n / 1000)}k`;
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    return String(n);
  }

  type Item = {
    id: string; // Figma Community plugin id
    name: string;
    description: string;
    icon: Component<{ active?: boolean; look?: Look }>;
    y: number; // the icon's centre, from the top of the stage
    tilt: number; // degrees
    pill: [number, number]; // the name pill's centre-x and top, from the icon's centre
  };

  // Positions and tilts from the design (pl-website-26, "Group 40"), with
  // TokensBruecke pulled out first. The other descriptions are placeholders
  // to check.
  const ITEMS: Item[] = [
    {
      id: "1254538877056388290",
      name: "TokensBruecke",
      description: "Convert Figma variables and styles into design-tokens JSON",
      icon: TokensIcon,
      y: 127.5,
      tilt: -10,
      pill: [0, 84],
    },
    {
      id: "923820065156924054",
      name: "Warp",
      description: "Bend text and shapes along curves and waves",
      icon: WarpIcon,
      y: 180,
      tilt: 9.1,
      pill: [4, 62],
    },
    {
      id: "914972720109480252",
      name: "Image Editor",
      description: "Adjust and filter images without leaving Figma",
      icon: ImageEditorIcon,
      y: 123.9,
      tilt: -4.3,
      pill: [12, 89],
    },
    {
      id: "789839703871161985",
      name: "JSON to Figma",
      description: "Fill your designs with real data from JSON",
      icon: JsonIcon,
      y: 153.9,
      tilt: 9.1,
      pill: [9, 87],
    },
    {
      id: "1127372261563355491",
      name: "Image compressor",
      description: "Shrink images on export to WebP, JPG or PNG",
      icon: CompressorIcon,
      y: 184.8,
      tilt: -5,
      pill: [16, 81],
    },
    {
      id: "952189489892583044",
      name: "Detach them all",
      description: "Detach every instance in a selection at once",
      icon: DetachIcon,
      y: 109.8,
      tilt: -14.55,
      pill: [9, 87],
    },
  ];
  const rows = ITEMS.map((it) => ({ ...it, url: byId.get(it.id)?.url ?? PROFILE_URL, runs: byId.get(it.id)?.runs ?? 0 }));

  // Everything else goes in the pile at the end.
  const shown = new Set(ITEMS.map((it) => it.id));
  const rest = plugins.filter((p) => !shown.has(idOf(p)));
  const restRuns = rest.reduce((sum, p) => sum + p.runs, 0);

  // The pile's icons, from the design (centres in a 190.5 x 173 box), and
  // where each goes when the pile fans out on hover (a 4-3-4 grid).
  const PILE_W = 190.5;
  const FAN_SHIFT = 24; // fanned out, the grid leans right, clear of the icon before it
  const PILE_H = 173.2;
  const PILE = [
    { src: "more-10", plugin: "HLFTN", x: 94.1, y: 107.6, r: 4.88, fx: -1, fy: 25, fr: -8 },
    { src: "more-11", plugin: "Variants Randomizer", x: 94.1, y: 107.6, r: 4.88, fx: -1, fy: 149, fr: 6 },
    { src: "more-12", plugin: "ICONS SQUEEZE MACHINE", x: 94.1, y: 107.6, r: 4.88, fx: 191, fy: 149, fr: -5 },
    { src: "more-13", plugin: "SVG to Image", x: 94.1, y: 107.6, r: 4.88, fx: 191, fy: 25, fr: 9 },
    { src: "more-14", plugin: "Auto Layout Styles", x: 94.1, y: 107.6, r: 4.88, fx: 127, fy: 25, fr: -3 },
    { src: "more-15", plugin: "Layer Names Transfom", x: 154.3, y: 77.35, r: 4.88, fx: 159, fy: 87, fr: 7 },
    { src: "more-16", plugin: "Umarm: Frame & section padding", label: "Umarm", x: 46, y: 83.4, r: -15.2, fx: 31, fy: 87, fr: -12 },
    { src: "more-17", plugin: "FigClaw", x: 77.3, y: 36.35, r: 4.88, fx: 63, fy: 25, fr: 4 },
    { src: "more-18", plugin: "Timers", x: 43.9, y: 130.9, r: 4.88, fx: 63, fy: 149, fr: -6 },
    { src: "more-19", plugin: "SVG Hell Yeah!", x: 101.7, y: 77.8, r: 4.88, fx: 95, fy: 87, fr: 2 },
    { src: "more-21", plugin: "Nicolas Cage Image Replacer", label: "Cage Image Replacer", x: 126.3, y: 133.2, r: 4.88, fx: 127, fy: 149, fr: 8 },
  ];

  // Each small icon's plugin, from the data (StilTausch has no icon here).
  const pileItems = PILE.map((p) => {
    const d = plugins.find((x) => x.name === p.plugin);
    // `label` shortens a long store name for the pill
    return { ...p, label: (p as { label?: string }).label ?? p.plugin, runs: d?.runs ?? 0, url: d?.url ?? PROFILE_URL };
  });

  // Row layout: centre-to-centre gaps between neighbours, from the design.
  const X0 = 50; // the first icon's centre, from the column's left edge: the row hangs a little into the margin
  const GAPS = [100, 69.9, 99, 85.6, 76];
  const MORE_GAP = 174; // last icon to the pile's centre
  const MORE_Y = 154.6;
  const MORE_PILL = 84;
  // A hovered icon gets this much room on each side, rises to FEATURE_Y and
  // shows its text FEATURE_TEXT below its centre.
  const FEATURE_GAP = 150;
  // a little more on one side where a wide neighbour's pill would still run
  // into the open icon's text (JSON to Figma's right: "Image compressor"),
  // and the design's wide berth after the first
  const FEATURE_GAP_RIGHT: Record<number, number> = { 0: 208.5, 3: 180 };
  // and on the left where its own long title would touch the icon before it
  const FEATURE_GAP_LEFT: Record<number, number> = { 5: 160 };
  const FEATURE_MORE_GAP = 190;
  // the open icon's neighbours slide their pills this far outward, clear of its text
  const NEIGHBOUR_NUDGE = 56;
  const FEATURE_Y = 127.5;
  const FEATURE_TEXT = 84.5;
  // the extra room on its left is mostly taken from the left (the hovered
  // icon moves a little right, everything before it moves left)
  const LEFT_SHARE = 0.6;

  // The first icon is pulled out when the page loads. Hovering pulls out
  // another, which stays open until the mouse leaves the section; then all
  // of them fold back into the row.
  let featured = $state<number | null>(0);
  // the small icon under the cursor in the fanned-out pile
  let pileHover = $state<number | null>(null);
  let pileEl: HTMLElement | undefined = $state();
  // how far the cursor pushes each small icon off its spot, in stage px
  let pileOffsets = $state<Look[]>(PILE.map(() => ({ x: 0, y: 0 })));
  // The cursor clears a ring of space round itself. The push is smooth in
  // distance and ignores which icon is hovered, so nothing ever jumps: it's
  // nil right at the cursor (the icon under it stays put), strongest about
  // one icon away (~17px) and fades out by PILE_REACH.
  const PILE_REACH = 150;
  const PILE_STILL = 24;
  const PILE_TILE = 62;
  const PILE_PUSH = 17;

  function onPileMove(e: PointerEvent) {
    if (e.pointerType !== "mouse" || !pileEl || !fanned) return;
    const r = pileEl.getBoundingClientRect();
    const px = (e.clientX - r.left) / scale;
    const py = (e.clientY - r.top) / scale;

    // every icon moves away from the cursor, live. An icon with the cursor
    // well inside it (within PILE_STILL of its centre) stays put, so the one
    // you're on never runs off; past that the push grows smoothly.
    pileOffsets = PILE.map((p) => {
      const dx = p.fx + FAN_SHIFT - px;
      const dy = p.fy - py;
      const dist = Math.hypot(dx, dy);
      if (dist <= PILE_STILL || dist >= PILE_REACH) return { x: 0, y: 0 };
      const u = (dist - PILE_STILL) / (PILE_REACH - PILE_STILL);
      const f = 4 * u * (1 - u); // 0 next to the cursor, 1 halfway out, 0 at the edge
      return { x: (dx / dist) * PILE_PUSH * f, y: (dy / dist) * PILE_PUSH * f };
    });

    // the icon under the cursor, where it is now drawn. The push depends only
    // on the cursor, never on which icon is hovered, so this can't loop.
    let on: number | null = null;
    let best = Infinity;
    PILE.forEach((p, k) => {
      const dx = Math.abs(p.fx + FAN_SHIFT + pileOffsets[k].x - px);
      const dy = Math.abs(p.fy + pileOffsets[k].y - py);
      if (dx <= PILE_TILE / 2 && dy <= PILE_TILE / 2 && dx + dy < best) {
        best = dx + dy;
        on = k;
      }
    });
    pileHover = on;
  }

  function leavePile() {
    pileHover = null;
    pileOffsets = PILE.map(() => ({ x: 0, y: 0 }));
  }

  const pileHovered = $derived(pileHover === null ? null : pileItems[pileHover]);
  let fanned = $state(false);

  const layout = $derived.by(() => {
    const f = featured;
    const xs = [X0];
    GAPS.forEach((g, i) => {
      const room = f === i ? (FEATURE_GAP_RIGHT[i] ?? FEATURE_GAP) : f === i + 1 ? (FEATURE_GAP_LEFT[f] ?? FEATURE_GAP) : 0;
      const gap = f !== null && room ? Math.max(g, room) : g;
      xs.push(xs[i] + gap);
    });
    const moreX = xs[xs.length - 1] + (f === ITEMS.length - 1 ? FEATURE_MORE_GAP : MORE_GAP);
    const shift = f ? -((FEATURE_GAP_LEFT[f] ?? FEATURE_GAP) - GAPS[f - 1]) * LEFT_SHARE : 0;
    return { xs: xs.map((x) => x + shift), moreX: moreX + shift };
  });

  // Where the cursor is from each icon (mouse only). Each icon follows its
  // target on a spring, so the row trails the cursor and overshoots a little.
  let icons: HTMLElement[] = $state([]);
  let looks = $state<Look[]>(ITEMS.map(() => ({ x: 0, y: 0 })));
  const vels: Look[] = ITEMS.map(() => ({ x: 0, y: 0 }));
  // How far the cursor pushes each icon off its place, in stage px: the
  // icons that aren't pulled out shy away from it, like like-poles of a
  // magnet, so the gaps around the open icon open and close as you move.
  let pushes = $state<Look[]>(ITEMS.map(() => ({ x: 0, y: 0 })));
  const pushVels: Look[] = ITEMS.map(() => ({ x: 0, y: 0 }));
  const PUSH_REACH = 380; // screen px around the cursor that the field covers
  const PUSH_MAX = 14; // stage px, right next to the cursor
  let pointer: { x: number; y: number } | null = null;
  let lastPointerType = "mouse";
  let raf = 0;
  let last = 0;

  // stiff, so icons keep up with the cursor live; damped just under critical
  // for a hint of settle at the end (~80ms to arrive, ~3% overshoot)
  const STIFFNESS = 900;
  const DAMPING = 60; // critical: arrives without overshooting

  // the icons only follow the cursor while it's over the section
  let inside = false;

  function onWindowMove(e: PointerEvent) {
    if (e.pointerType !== "mouse" || !inside) return;
    pointer = { x: e.clientX, y: e.clientY };
    wake();
  }

  function wake() {
    if (pointer && !raf) {
      last = 0;
      raf = requestAnimationFrame(step);
    }
  }

  function enterSection(e: PointerEvent) {
    if (e.pointerType === "mouse") inside = true;
  }

  // Mouse gone: everything folds back into the row, none pulled out. With no
  // pointer every spring's target is zero, so the loop eases the lean and
  // push out on its own.
  function leaveSection(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    inside = false;
    pointer = null;
    featured = null;
    fanned = false;
    leavePile();
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(step);
    }
  }

  function targetFor(i: number): Look {
    const el = icons[i];
    if (!el || !pointer) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    // the same reach for every icon, so opening one doesn't make its lean jump
    const reach = LOOK_REACH;
    let x = (pointer.x - (r.left + r.width / 2)) / reach;
    let y = (pointer.y - (r.top + r.height / 2)) / reach;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }

  function pushFor(i: number): Look {
    const el = icons[i];
    if (!el || !pointer) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    // measure from where the icon sits unpushed, or it would chase itself
    const cx = r.left + r.width / 2 - pushes[i].x * scale;
    const cy = r.top + r.height / 2 - pushes[i].y * scale;
    const dx = cx - pointer.x;
    const dy = cy - pointer.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= PUSH_REACH || dist < 1) return { x: 0, y: 0 };
    // smooth in distance and blind to which icon is open, so nothing jumps
    // when one opens: nil at the cursor, strongest halfway out, nil at the edge
    const u = dist / PUSH_REACH;
    const f = 4 * u * (1 - u);
    // mostly sideways: the row spreads rather than scattering
    return { x: (dx / dist) * PUSH_MAX * f, y: (dy / dist) * PUSH_MAX * f * 0.35 };
  }

  // one step of a spring from `at` toward `goal`; returns the new position
  function spring(at: Look, goal: Look, v: Look, dt: number): Look {
    // small sub-steps: a stiff spring blows up if stepped a whole frame at once
    const n = Math.ceil(dt / 0.004);
    const h = dt / n;
    let { x, y } = at;
    for (let k = 0; k < n; k++) {
      v.x += ((goal.x - x) * STIFFNESS - v.x * DAMPING) * h;
      v.y += ((goal.y - y) * STIFFNESS - v.y * DAMPING) * h;
      x += v.x * h;
      y += v.y * h;
    }
    return { x, y };
  }

  const settled = (at: Look, goal: Look, v: Look, eps: number) =>
    Math.abs(goal.x - at.x) + Math.abs(goal.y - at.y) + Math.abs(v.x) + Math.abs(v.y) <= eps;

  function step(t: number) {
    // cleared first, so a frame that throws can't leave the loop looking busy
    // and stop the next pointer move from restarting it
    raf = 0;
    const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
    last = t;
    let moving = false;
    // targets are re-read every frame: the icons slide while the row reflows
    looks = looks.map((l, i) => {
      const goal = targetFor(i);
      const next = spring(l, goal, vels[i], dt);
      if (!settled(next, goal, vels[i], 0.002)) moving = true;
      return next;
    });
    pushes = pushes.map((p, i) => {
      const goal = pushFor(i);
      const next = spring(p, goal, pushVels[i], dt);
      if (!settled(next, goal, pushVels[i], 0.05)) moving = true;
      return next;
    });
    if (moving) raf = requestAnimationFrame(step);
  }

  $effect(() => () => cancelAnimationFrame(raf));

  function onPointerDown(e: PointerEvent) {
    lastPointerType = e.pointerType;
  }

  // On touch the first tap pulls an icon out, the second opens it.
  function onItemClick(e: MouseEvent, i: number) {
    if (lastPointerType !== "mouse" && featured !== i) {
      e.preventDefault();
      featured = i;
      fanned = false;
    }
  }

  function onMoreClick(e: MouseEvent) {
    if (lastPointerType !== "mouse" && !fanned) {
      e.preventDefault();
      fanned = true;
      featured = null;
    }
  }

  // Scale the whole thing down when the window is too narrow for it.
  const STAGE_W = 880;
  const STAGE_H = 312;
  let section: HTMLElement | undefined = $state();
  let scale = $state(1);
  function fit() {
    if (!section) return;
    const left = section.getBoundingClientRect().left;
    scale = Math.min(1, (window.innerWidth - left - 12) / STAGE_W);
  }
  $effect(() => {
    if (!section) return;
    const el = section;
    el.addEventListener("pointerenter", enterSection);
    el.addEventListener("pointerleave", leaveSection);
    return () => {
      el.removeEventListener("pointerenter", enterSection);
      el.removeEventListener("pointerleave", leaveSection);
    };
  });

  $effect(() => {
    fit();
    const ro = new ResizeObserver(fit);
    if (section) ro.observe(section);
    return () => ro.disconnect();
  });
</script>

<svelte:window onpointermove={onWindowMove} onpointerdown={onPointerDown} onscroll={wake} />

<section class="plugins" bind:this={section}>
  <h2 class="title">Some of my Figma plugins:</h2>

  <div class="frame" style:height="{STAGE_H * scale}px">
    <div
      class="stage"
      role="presentation"
      style:width="{STAGE_W}px"
      style:height="{STAGE_H}px"
      style:scale={scale < 1 ? scale : null}
    >
      {#each rows as item, i (item.id)}
        {@const Icon = item.icon}
        {@const on = featured === i}
        <a
          class="item"
          class:featured={on}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          style:left="{layout.xs[i]}px"
          style:top="{on ? FEATURE_Y : item.y}px"
          style:--z={on ? 30 : i === 2 ? 7 : i + 1}
          style:--push="{pushes[i].x}px {pushes[i].y}px"
          onclick={(e) => onItemClick(e, i)}
          onfocus={() => {
            featured = i;
            fanned = false;
          }}
        >
          <span
            class="icon"
            role="presentation"
            bind:this={icons[i]}
            style:rotate="{on ? 0 : item.tilt}deg"
            onpointerenter={(e) => {
              if (e.pointerType === "mouse") {
                featured = i;
                fanned = false;
              }
            }}
          >
            <span
              class="lean"
              style:transform="perspective(600px) rotateX({-looks[i].y * 13}deg) rotateY({looks[i].x * 13}deg)"
              style:--bob-d="{3.2 + i * 0.47}s"
              style:--bob-delay="{-i * 1.3}s"
            >
              <Icon active={on} look={looks[i]} />
            </span>
          </span>

          <!-- One label for both states: when the icon is pulled out the pill's
               own text grows into the title and installs line. -->
          <span
            class="label"
            style:--dx="{item.pill[0] +
              (featured === null ? 0 : i === featured - 1 ? -NEIGHBOUR_NUDGE : i === featured + 1 ? NEIGHBOUR_NUDGE : 0)}px"
            style:--dy="{item.pill[1]}px"
            style:--fy="{FEATURE_TEXT}px"
          >
            <JoinedLines lines={[item.name, short(item.runs)]}>
              {#snippet line(text, k)}
                {text}{#if k === 1}<span class="unit">&nbsp;installs</span>{/if}
              {/snippet}
            </JoinedLines>
            <span class="description">{item.description}</span>
          </span>
        </a>
      {/each}

      <a
        class="more"
        class:fanned
        href={pileHovered?.url ?? PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={pileHovered ? `${pileHovered.plugin} on Figma Community` : `${rest.length} more plugins on Figma Community`}
        style:left="{layout.moreX}px"
        style:top="{MORE_Y}px"
        onclick={onMoreClick}
        onfocus={() => {
          fanned = true;
          featured = null;
        }}
      >
        <span
          class="pile"
          role="presentation"
          style:width="{PILE_W}px"
          style:height="{PILE_H}px"
          bind:this={pileEl}
          onpointerenter={(e) => {
            if (e.pointerType === "mouse") {
              fanned = true;
              featured = null;
            }
          }}
          onpointermove={onPileMove}
          onpointerleave={leavePile}
        >
          {#each pileItems as p, k (p.src)}
            <img
              src="/assets/redesign/plugins/{p.src}.png"
              alt=""
              width="62"
              height="62"
              class:hovered={pileHover === k}
              style:translate="{pileOffsets[k].x}px {pileOffsets[k].y}px"
              style:left="{fanned ? p.fx + FAN_SHIFT : p.x}px"
              style:top="{fanned ? p.fy : p.y}px"
              style:rotate="{fanned ? p.fr : p.r}deg"
              style:transition-delay={fanned ? `${k * 12}ms, ${k * 12}ms, ${k * 12}ms, 0ms, 0ms` : "0ms"}
            />
          {/each}
        </span>
        <span class="pill" style:--dx="0px" style:--dy="{MORE_PILL}px" aria-hidden="true">
          <JoinedLines
            lines={pileHovered ? [pileHovered.label, short(pileHovered.runs)] : [`${rest.length} more`, short(restRuns)]}
          />
        </span>
      </a>
    </div>
  </div>
</section>

<style>
  .plugins {
    margin-top: 69px;
    font-family: var(--r-font-ui);
    color: var(--r-text);
  }

  .title {
    margin: 0;
    font-family: var(--r-font-display);
    font-size: 22px;
    font-weight: 400;
    line-height: 1.3;
  }

  .frame {
    position: relative;
    /* the tallest icons start 45px under the title's top, as in the design */
    margin-top: -28px;
  }

  .stage {
    position: relative;
    transform-origin: 0 0;
  }

  /* each item is a point at its icon's centre; no transform on it, so its
     icon, pill and text can each sit at their own depth among the others */
  .item,
  .more {
    position: absolute;
    width: 0;
    height: 0;
    color: inherit;
    text-decoration: none;
    outline: none;
    transition:
      left 0.55s cubic-bezier(0.22, 1, 0.36, 1),
      top 0.55s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .icon {
    position: absolute;
    left: -54px;
    top: -54px;
    width: 108px;
    height: 108px;
    z-index: var(--z);
    cursor: pointer;
    translate: var(--push, 0 0);
    /* pulled out, the icon straightens up */
    transition: rotate 0.55s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .lean {
    display: block;
    border-radius: 22px;
    /* the lean is sprung in script, so no transition on transform here:
       one would only add lag */
    transition:
      filter 0.3s ease-out,
      scale 0.45s cubic-bezier(0.22, 1, 0.36, 1);
    /* a slow bob, out of step from icon to icon, so the row never sits dead still */
    animation: bob var(--bob-d, 3.6s) ease-in-out var(--bob-delay, 0s) infinite alternate;
  }

  @keyframes bob {
    from {
      translate: 0 1.5px;
      rotate: -1.2deg;
    }
    to {
      translate: 0 -2.5px;
      rotate: 1.2deg;
    }
  }

  /* icons that draw their own outline (one that changes shape) opt out */
  .lean :global(.icon:not(.own-shape)) {
    border-radius: 22px;
    overflow: hidden;
  }

  .featured .lean {
    scale: 1.04;
    /* a drop shadow follows the icon's own outline, so icons that change
       shape (squeezed, stretched) don't show a square shadow behind them */
    filter: drop-shadow(0 14px 14px rgba(0, 0, 0, 0.45));
  }

  .item:focus-visible .lean {
    outline: 2px solid rgba(255, 255, 255, 0.6);
    outline-offset: 4px;
  }

  .pill {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 20;
    transform: translate(calc(-50% + var(--dx)), var(--dy));
    pointer-events: none;
    font-size: 14px;
    line-height: 1.3;
    color: rgba(255, 255, 255, 0.6);
  }

  /* Pill under the icon at rest; title, installs and description when
     the icon is pulled out. The same text moves and grows between the two. */
  .label {
    --move: 0.55s cubic-bezier(0.22, 1, 0.36, 1);
    position: absolute;
    left: 0;
    top: 0;
    z-index: 20;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    pointer-events: none;
    font-size: 14px;
    line-height: 1.3;
    color: rgba(255, 255, 255, 0.6);
    transform: translate(calc(-50% + var(--dx)), var(--dy));
    translate: var(--push, 0 0); /* rides along with its icon, unsprung by CSS */
    transition: transform var(--move);
  }

  .featured .label {
    z-index: 30;
    --joined-bg-opacity: 0;
    transform: translate(-50%, var(--fy));
  }

  .label :global([data-line]) {
    transition:
      font-size var(--move),
      color 0.3s ease-out;
  }

  /* names read a little brighter; install counts stay dim */
  .label :global([data-line="1"]),
  .pill :global([data-line="1"]) {
    color: rgba(255, 255, 255, 0.4);
  }

  .featured .label :global([data-line="0"]) {
    font-size: 20px;
    color: #fff;
  }

  .featured .label :global([data-line="1"]) {
    font-size: 15px;
  }

  /* "installs" opens up beside the count */
  .unit {
    display: inline-block;
    max-width: 0;
    overflow: hidden;
    vertical-align: bottom;
    opacity: 0;
    transition:
      max-width 0.4s ease-out,
      opacity 0.3s ease-out;
  }

  .featured .unit {
    max-width: 5em;
    opacity: 1;
  }

  .description {
    width: 213px;
    margin-top: 10px;
    font-size: 14px;
    line-height: 1.4;
    text-wrap: balance;
    color: rgba(255, 255, 255, 0.6);
    opacity: 0;
    translate: 0 -6px;
    transition:
      opacity 0.2s ease-out,
      translate 0.3s ease-out;
  }

  .featured .description {
    opacity: 1;
    translate: 0 0;
    transition-delay: 0.12s;
  }

  .pile {
    position: absolute;
    left: -95.25px;
    top: -86.6px;
    z-index: 8;
    cursor: pointer;
  }

  /* fanned out, the grid outgrows the stack: the hover area grows with it,
     so the cursor near an outer icon is still over the pile */
  .fanned .pile::before {
    content: "";
    position: absolute;
    left: -24px;
    top: -24px;
    width: 290px;
    height: 228px;
  }

  .pile img {
    position: absolute;
    width: 61.584px;
    height: 61.584px;
    margin: -30.792px 0 0 -30.792px;
    border-radius: 14px;
    object-fit: cover;
    transition:
      left 0.45s cubic-bezier(0.3, 1.3, 0.5, 1),
      top 0.45s cubic-bezier(0.3, 1.3, 0.5, 1),
      rotate 0.45s cubic-bezier(0.3, 1.3, 0.5, 1),
      translate 0.08s linear,
      scale 0.3s cubic-bezier(0.3, 1.6, 0.5, 1);
  }

  /* the one under the cursor comes to the front; the rest shy away from it */
  .pile img.hovered {
    z-index: 2;
  }

  .more:focus-visible .pile {
    outline: 2px solid rgba(255, 255, 255, 0.6);
    outline-offset: 4px;
    border-radius: 16px;
  }

  @media (prefers-reduced-motion: reduce) {
    .item,
    .more,
    .pile img,
    .lean {
      transition-duration: 0.01s;
      animation: none;
    }
  }
</style>
