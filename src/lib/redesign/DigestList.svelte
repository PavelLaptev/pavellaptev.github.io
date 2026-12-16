<script lang="ts">
  // "Digest": the monthly link digest's issues as a hairline list, styled
  // like the Articles rows. Hover the list and a little WebGL magazine rides
  // along by the cursor: each issue pops in as its own magazine and turns
  // through a few pages, bending like paper. See ../magazine/scene.ts.
  // The newest five show; the rest open with "Show all".
  import { getDigestIssue, getDigestIssues } from "../contentUtils";
  import type { Magazine } from "../magazine/scene";

  const SHOWN = 5;

  const ISSUES = getDigestIssues().map((m) => {
    const issue = getDigestIssue(m.slug)!;
    const links = issue.sections.flatMap((s) => s.links);
    return {
      ...m,
      // the first eight images, for the magazine's spreads
      images: links.flatMap((l) => (l.image ? [l.image] : [])).slice(0, 8),
    };
  }); // newest first

  // An issue's month, with its year where the year changes: on the newest
  // issue if it isn't this year's, and on the first issue of each earlier
  // year down the list, e.g. "Jan", "Nov 2026", "Oct", …
  const year = (d: string) => new Date(d).getFullYear();
  const when = (i: number) => {
    const d = ISSUES[i].date;
    const above = i === 0 ? new Date().getFullYear() : year(ISSUES[i - 1].date);
    return year(d) === above ? month(d) : monthYear(d);
  };
  const month = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short" });
  const monthYear = (d: string) =>
    new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric" });

  let all = $state(false);
  const shown = $derived(all ? ISSUES : ISSUES.slice(0, SHOWN));

  let hovered = $state<number | null>(null); // index into shown
  let at = $state({ x: 0, y: 0 }); // cursor, relative to the section
  let section: HTMLElement;
  let canvas: HTMLCanvasElement;

  // three.js loads with the duck already; the magazine starts the first time
  // the cursor comes onto the list
  let mag = $state<Magazine | null>(null);
  let starting = false;
  function start() {
    if (starting || !matchMedia("(hover: hover)").matches) return;
    starting = true;
    import("../magazine/scene")
      .then(({ mountMagazine }) => {
        mag = mountMagazine(canvas, { still: matchMedia("(prefers-reduced-motion: reduce)").matches });
      })
      .catch((err) => console.warn("The digest magazine couldn't start", err));
  }

  $effect(() => () => mag?.dispose());

  // Bring in the hovered issue's magazine. Off the list it closes, after a
  // moment, so crossing the hairline between two rows doesn't count.
  let closing: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!mag) return;
    const m = mag;
    if (hovered === null) {
      closing = setTimeout(() => m.close(), 160);
      return;
    }
    clearTimeout(closing);
    const i = shown[hovered];
    m.open({ slug: i.slug, number: i.number, month: monthYear(i.date), images: i.images });
  });

  let prevPoint: { x: number; y: number } | null = null;
  function move(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const r = section.getBoundingClientRect();
    at = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (prevPoint) mag?.nudge(e.clientX - prevPoint.x, e.clientY - prevPoint.y);
    prevPoint = { x: e.clientX, y: e.clientY };
  }
</script>

<section class="digest" bind:this={section} onpointermove={move}>
  <div class="head">
    <h2 class="title">Links I collect every month:</h2>
    <span class="count">{ISSUES.length} issues</span>
  </div>

  <ul class="list" onpointerenter={start}>
    {#each shown as issue, k (issue.slug)}
      <li>
        <a
          class="row"
          class:on={hovered === k}
          href="#/digest/{issue.slug}"
          onpointerenter={(e) => {
            if (e.pointerType === "mouse") hovered = k;
          }}
          onpointerleave={() => (hovered = null)}
        >
          <span class="row-title">{issue.title}</span>
          <span class="row-meta">No. {issue.number} · {when(k)}</span>
        </a>
      </li>
    {/each}
  </ul>

  {#if ISSUES.length > SHOWN}
    <button class="more" type="button" onclick={() => (all = !all)}>
      {all ? "Show fewer" : `Show all ${ISSUES.length}`}
    </button>
  {/if}

  <!-- the hovered issue as a magazine, by the cursor -->
  <canvas
    class="peek"
    class:on={hovered !== null && mag !== null}
    bind:this={canvas}
    aria-hidden="true"
    style:translate="{at.x - 100}px {at.y - 240}px"
  ></canvas>
</section>

<style>
  .digest {
    position: relative;
    margin-top: 96px;
    font-family: var(--r-font-ui);
  }

  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }

  .title {
    margin: 0;
    font-family: var(--r-font-display);
    font-size: 22px;
    font-weight: 400;
    line-height: 1.3;
  }

  .count {
    font-size: 14px;
    color: #8d8d8d;
  }

  /* the same rows as the Articles list */
  .list {
    margin: 22px 0 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 24px;
    padding: 9px 0;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    color: rgba(255, 255, 255, 0.55);
    text-decoration: none;
    transition: color 0.12s ease-out;
  }

  .row:hover,
  .row:focus-visible,
  .row.on {
    color: var(--r-text);
  }

  .row-title {
    overflow: hidden;
    font-family: var(--r-font-display);
    font-size: 18px;
    line-height: 1.3;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .row-meta {
    font-size: 13px;
    color: #6d6d6d;
    white-space: nowrap;
  }

  .more {
    margin-top: 10px;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: 13px;
    color: #8d8d8d;
    cursor: pointer;
    transition: color 0.12s ease-out;
  }

  .more:hover,
  .more:focus-visible {
    color: var(--r-text);
  }

  /* ---------- the magazine by the cursor ---------- */

  .peek {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 5;
    width: 400px;
    height: 300px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.1s ease-out;
    filter: drop-shadow(0 14px 16px rgba(0, 0, 0, 0.45));
  }

  .peek.on {
    opacity: 1;
  }

  @media (hover: none) {
    .peek {
      display: none;
    }
  }
</style>
