<script lang="ts">
  // "Articles": every article as a tick on a timeline, placed by its date.
  // Move along the strip (or use the arrow keys) and the five articles
  // nearest the cursor are listed underneath, the closest one lit; the ticks
  // by the cursor stand up a little, like the Brutalism Karte cover's scrub.
  // Click the strip to read the closest one, or a row to read that one.
  // Clicking a year moves the range there. Articles you've opened before
  // (remembered in this browser) have a red title and a red tick.
  import { getAllArticles } from "../articles";

  // oldest first, left to right
  const ARTICLES = getAllArticles()
    .map((a) => ({ ...a, t: new Date(a.date).getTime() }))
    .sort((a, b) => a.t - b.t);

  const FIRST_YEAR = new Date(ARTICLES[0].t).getFullYear();
  const LAST_YEAR = new Date(ARTICLES[ARTICLES.length - 1].t).getFullYear();
  const T0 = new Date(FIRST_YEAR, 0, 1).getTime();
  const T1 = new Date(LAST_YEAR + 1, 0, 1).getTime();
  const at = (t: number) => (t - T0) / (T1 - T0); // 0..1 along the strip

  const XS = ARTICLES.map((a) => at(a.t));
  const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

  const SOURCES: Record<string, string> = {
    "blog.gitbutler.com": "GitButler blog",
    "dev.to": "dev.to",
    "medium.com": "Medium",
    "pavellaptev.medium.com": "Medium",
    "blog.prototypr.io": "Prototypr",
    "itnext.io": "ITNEXT",
    "blog.usejournal.com": "Noteworthy",
    "blog.sketchfab.com": "Sketchfab blog",
  };

  function source(a: (typeof ARTICLES)[number]) {
    if (!a.external) return "This site";
    const host = new URL(a.url!).hostname;
    return SOURCES[host] ?? host;
  }

  const hrefOf = (a: (typeof ARTICLES)[number]) => (a.external ? a.url! : `#/articles/${a.slug}`);

  const when = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric" });

  // how many articles are listed at once
  const SHOWN = 5;

  // how much the ticks round the cursor stand up, and how far that reaches
  const LIFT = 14; // px
  const REACH = 26; // px

  let picked = $state(ARTICLES.length - 1); // the newest, until you scrub
  let pointerX = $state<number | null>(null); // px from the strip's left, while over it
  // Where the listed range is centred. Only scrubbing the strip or the keys
  // move it: leaving the strip or hovering a row leaves it put, so the rows
  // stay still under the cursor on its way down to click one.
  let centre = $state<number | null>(null); // 0..1 along the strip; null: the newest
  let width = $state(0);
  let strip: HTMLElement;

  // the articles opened from here before, by link, kept in this browser
  const OPENED_KEY = "articles-opened";
  let opened = $state<Set<string>>(new Set());
  $effect(() => {
    try {
      opened = new Set(JSON.parse(localStorage.getItem(OPENED_KEY) ?? "[]"));
    } catch {
      // no storage (private mode) or a bad value: start empty
    }
  });

  function markOpened(a: (typeof ARTICLES)[number]) {
    const href = hrefOf(a);
    if (opened.has(href)) return;
    opened = new Set([...opened, href]);
    try {
      localStorage.setItem(OPENED_KEY, JSON.stringify([...opened]));
    } catch {
      // can't store it: it still shows until the page reloads
    }
  }

  const current = $derived(ARTICLES[picked]);

  // the SHOWN articles nearest the cursor (or the picked one), newest first
  const near = $derived.by(() => {
    const x = (centre ?? XS[ARTICLES.length - 1]) * width;
    return ARTICLES.map((_, i) => i)
      .sort((a, b) => Math.abs(XS[a] * width - x) - Math.abs(XS[b] * width - x))
      .slice(0, SHOWN)
      .sort((a, b) => b - a);
  });
  const nearSet = $derived(new Set(near));
  // the stretch of the strip they cover
  const band = $derived([Math.min(...near.map((i) => XS[i])), Math.max(...near.map((i) => XS[i]))]);

  function nearest(x: number) {
    let best = 0;
    let d = Infinity;
    XS.forEach((f, i) => {
      const di = Math.abs(f * width - x);
      if (di < d) {
        d = di;
        best = i;
      }
    });
    return best;
  }

  function move(e: PointerEvent) {
    const r = strip.getBoundingClientRect();
    pointerX = Math.max(0, Math.min(r.width, e.clientX - r.left));
    centre = r.width ? pointerX / r.width : 0;
    picked = nearest(pointerX);
  }

  // the middle of that year, and the article nearest it
  function jumpTo(year: number) {
    centre = at(new Date(year, 6, 1).getTime());
    picked = nearest(centre * width);
  }

  function open() {
    const a = current;
    markOpened(a);
    if (a.external) window.open(a.url, "_blank", "noopener");
    else location.hash = `/articles/${a.slug}`;
  }

  function key(e: KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") picked = Math.max(0, picked - 1);
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") picked = Math.min(ARTICLES.length - 1, picked + 1);
    else if (e.key === "Home") picked = 0;
    else if (e.key === "End") picked = ARTICLES.length - 1;
    else if (e.key === "Enter") open();
    else return;
    centre = XS[picked];
    e.preventDefault();
  }

  function lift(i: number) {
    if (pointerX === null) return 0;
    const d = (XS[i] * width - pointerX) / REACH;
    return LIFT * Math.exp(-d * d);
  }
</script>

<section class="articles">
  <div class="head">
    <h2 class="title">Things I’ve written:</h2>
    <span class="count">{ARTICLES.length} since {FIRST_YEAR}</span>
  </div>

  <div
    class="strip"
    bind:this={strip}
    bind:clientWidth={width}
    role="slider"
    tabindex="0"
    aria-label="Articles by date"
    aria-valuemin={0}
    aria-valuemax={ARTICLES.length - 1}
    aria-valuenow={picked}
    aria-valuetext="{current.title}, {when(current.t)}"
    onpointermove={move}
    onpointerdown={move}
    onpointerleave={() => (pointerX = null)}
    onclick={open}
    onkeydown={key}
  >
    <span class="band" style:left="{band[0] * 100}%" style:width="calc({(band[1] - band[0]) * 100}% + 8px)"></span>
    <span class="line"></span>
    {#each ARTICLES as a, i (a.title + a.date)}
      <span
        class="tick"
        class:on={i === picked}
        class:near={nearSet.has(i)}
        style:left="{XS[i] * 100}%"
        class:opened={opened.has(hrefOf(a))}
        style:height="{12 + lift(i) + (i === picked ? 16 : 0)}px"
      ></span>
    {/each}
  </div>

  <div class="years">
    {#each YEARS as y}
      <button
        type="button"
        style:left="{at(new Date(y, 0, 1).getTime()) * 100}%"
        aria-label="Show articles from around {y}"
        onclick={() => jumpTo(y)}>{y}</button
      >
    {/each}
  </div>

  <ul class="list">
    {#each near as i (i)}
      {@const a = ARTICLES[i]}
      <li>
        <a
          class="row"
          class:on={i === picked}
          class:opened={opened.has(hrefOf(a))}
          href={hrefOf(a)}
          target={a.external ? "_blank" : null}
          rel="noopener"
          onpointerenter={() => (picked = i)}
          onclick={() => markOpened(a)}
          onauxclick={() => markOpened(a)}
        >
          <span class="row-title">{a.title}</span>
          <span class="row-meta"
            >{#if opened.has(hrefOf(a))}<span class="sr-only">Opened before. </span>{/if}{source(a)} · {when(a.t)}</span
          >
        </a>
      </li>
    {/each}
  </ul>
</section>

<style>
  .articles {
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

  /* the ticks stand on a hairline at the bottom of the strip */
  .strip {
    position: relative;
    height: 44px; /* just over the tallest tick (12 + 14 lift + 16 picked) */
    margin-top: 10px;
    cursor: pointer;
    touch-action: pan-y;
    outline: none;
  }

  .strip:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.6);
    outline-offset: 6px;
    border-radius: 4px;
  }

  .line {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: rgba(255, 255, 255, 0.14);
  }

  .tick {
    position: absolute;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    border-radius: 1px;
    background: rgba(255, 255, 255, 0.3);
    transition:
      height 0.12s ease-out,
      background-color 0.12s ease-out;
  }

  .tick.near {
    background: rgba(255, 255, 255, 0.6);
  }

  .tick.on {
    background: #fff;
  }

  /* opened before: the tick itself turns red, like its title */
  .tick.opened {
    background: rgba(255, 173, 173, 0.55);
  }

  .tick.opened.near {
    background: rgba(255, 173, 173, 0.85);
  }

  .tick.opened.on {
    background: rgb(255, 173, 173);
  }

  /* a faint wash behind the listed articles' ticks */
  .band {
    position: absolute;
    bottom: 0;
    height: 100%;
    /* 4px past the outer ticks on both sides (its width adds the 8px) */
    margin-left: -4px;
    border-radius: 4px 4px 0 0;
    background: rgba(255, 255, 255, 0.05);
    transition:
      left 0.12s ease-out,
      width 0.12s ease-out;
  }

  .years {
    position: relative;
    height: 18px;
    margin-top: 8px;
    font-size: 12px;
    color: #6d6d6d;
  }

  .years button {
    position: absolute;
    top: 0;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
    cursor: pointer;
    transition: color 0.12s ease-out;
  }

  .years button:hover,
  .years button:focus-visible {
    color: var(--r-text);
  }

  /* always SHOWN rows, so the page doesn't jump while you scrub */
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
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: #6d6d6d;
    white-space: nowrap;
  }

  /* opened before: a soft red, like its tick */
  .row.opened .row-title {
    color: rgba(255, 173, 173, 0.6);
  }

  .row.opened.on .row-title {
    color: rgb(255, 173, 173);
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
    .tick {
      transition: none;
    }
  }
</style>
