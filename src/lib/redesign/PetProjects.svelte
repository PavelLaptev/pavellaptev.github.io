<script lang="ts">
  // "My projects" (Figma: pl-website-26, frame "MacBook Pro 14' - 3",
  // nodes 38:1071, 38:1074 and 40:1182): chips to pick a category, then the
  // projects as a grid of cards, wider than the text column, all the same
  // width: three to a row, what's left over at the start of the last.
  import type { Component } from "svelte";
  import { fade } from "svelte/transition";
  import ButHeadThumb from "./pet-thumbs/ButHeadThumb.svelte";
  import BerlinThumb from "./pet-thumbs/BerlinThumb.svelte";
  import TokensBrueckeThumb from "./pet-thumbs/TokensBrueckeThumb.svelte";
  import AskiThumb from "./pet-thumbs/AskiThumb.svelte";
  import KineticThumb from "./pet-thumbs/KineticThumb.svelte";
  import FliegeThumb from "./pet-thumbs/FliegeThumb.svelte";
  import EmptyRoomsThumb from "./pet-thumbs/EmptyRoomsThumb.svelte";
  import PatchtabThumb from "./pet-thumbs/PatchtabThumb.svelte";
  import FarbtonmacherThumb from "./pet-thumbs/FarbtonmacherThumb.svelte";
  import WarpSvgThumb from "./pet-thumbs/WarpSvgThumb.svelte";
  import MarkdownShellThumb from "./pet-thumbs/MarkdownShellThumb.svelte";
  import ReactBoilerplateThumb from "./pet-thumbs/ReactBoilerplateThumb.svelte";
  import SvelteBoilerplateThumb from "./pet-thumbs/SvelteBoilerplateThumb.svelte";
  import SquircleThumb from "./pet-thumbs/SquircleThumb.svelte";
  import BrutKarteThumb from "./pet-thumbs/BrutKarteThumb.svelte";
  import DarkAgesThumb from "./pet-thumbs/DarkAgesThumb.svelte";
  import ContextCursorThumb from "./pet-thumbs/ContextCursorThumb.svelte";

  type Category = "selected" | "tools" | "fonts" | "history" | "fun";
  type Project = {
    title: string;
    text: string;
    url: string;
    /** Its cover; without one the card is the design's grey placeholder. */
    image?: string;
    /** A live cover instead, filling the card. */
    thumb?: Component;
    /** Its caption in black, over a light cover. */
    dark?: boolean;
    /** Its cover's main colour, for a cover beside it to pick up. */
    glow?: string;
    /** The chip it shows under; without one it shows only in Selected. */
    category?: Exclude<Category, "selected">;
  };

  const CHIPS: { id: Category; label: string }[] = [
    { id: "selected", label: "Selected" },
    { id: "tools", label: "Tools" },
    { id: "fonts", label: "Fonts" },
    { id: "history", label: "History" },
    { id: "fun", label: "Fun" },
  ];

  const P = (p: Project) => p;
  const projects = {
    butHead: P({
      // the card itself spells out "But Head"
      title: "Unordinary brand font",
      text: "A display typeface",
      url: "https://gitbutlerapp.github.io/but-head/",
      thumb: ButHeadThumb,
      category: "fonts",
    }),
    berlinBrutalism: P({
      title: "Berlin Brutalism",
      text: "3D models of Berlin's brutalist buildings",
      url: "https://pavellaptev.github.io/berlin-brutalism",
      thumb: BerlinThumb,
      category: "history",
    }),
    // its landing page; the plugins row above links to the Figma plugin
    tokensBruecke: P({
      title: "TokensBruecke",
      text: "Figma variables to design tokens",
      url: "https://tokensbruecke.com/",
      thumb: TokensBrueckeThumb,
      category: "tools",
    }),
    patchtab: P({
      title: "Patchtab",
      text: "Your new tab as panels of live sites",
      url: "https://pavellaptev.me/patchtab/",
      thumb: PatchtabThumb,
      category: "tools",
    }),
    ascii: P({
      title: "ASKI",
      text: "ASCII art editor",
      url: "https://pavellaptev.me/ascii-editor/",
      thumb: AskiThumb,
      category: "fun",
    }),
    fliege: P({
      title: "Fliege",
      text: "A monospaced typeface",
      url: "https://pavellaptev.github.io/Fliege-mono/",
      thumb: FliegeThumb,
      category: "fonts",
    }),
    emptyRooms: P({
      title: "Empty Rooms",
      text: "emptyrooms.stream",
      url: "https://emptyrooms.stream/",
      thumb: EmptyRoomsThumb,
      category: "fun",
    }),
    kinetic: P({
      title: "Kinetic Type",
      text: "Motion with 3D shapes and text",
      url: "https://pavellaptev.github.io/kinetik-typography-three-js/#/",
      thumb: KineticThumb,
      category: "fun",
    }),
    farbtonmacher: P({
      title: "Farbtonmacher",
      text: "Colour shades from one colour",
      url: "https://pavellaptev.github.io/farbtonmacher?mainColor=%2336EAA9&steps=4&dsb=0&dss=0&dst=0&lsb=0&lss=0&lst=0",
      thumb: FarbtonmacherThumb,
      category: "tools",
    }),
    warpSvg: P({
      title: "Warp SVG Online!",
      text: "Warp, bend and distort SVGs",
      url: "https://pavellaptev.github.io/warp-svg/",
      thumb: WarpSvgThumb,
      glow: "#53ffc1",
      category: "tools",
    }),
    markdownShell: P({
      title: "Markdown Theme Shell",
      text: "Markdown files into a website",
      url: "https://pavellaptev.github.io/markdown-theme-shell/public/",
      thumb: MarkdownShellThumb,
      category: "tools",
    }),
    reactBoilerplate: P({
      title: "React Boilerplate Figma plugin",
      text: "A starter for Figma plugins in React",
      url: "https://github.com/PavelLaptev/figma-plugin-react-boilerplate",
      thumb: ReactBoilerplateThumb,
      glow: "#d1ef0a",
      category: "tools",
    }),
    svelteBoilerplate: P({
      title: "Svelte Boilerplate Figma plugin",
      text: "A starter for Figma plugins in Svelte",
      url: "https://github.com/PavelLaptev/figma-svelte-plugin-boilerplate",
      thumb: SvelteBoilerplateThumb,
      glow: "#ff3e00",
      category: "tools",
    }),
    squircle: P({
      title: "Squircle Houdini CSS module",
      text: "Cubic-bezier squircles in CSS",
      url: "https://pavellaptev.github.io/squircle-houdini-css/",
      thumb: SquircleThumb,
      category: "tools",
    }),
    brutalismKarte: P({
      title: "Brutalism Karte",
      text: "A map of brutalist buildings",
      url: "https://pavellaptev.github.io/brutalist-buildings/",
      thumb: BrutKarteThumb,
      category: "history",
    }),
    darkAges: P({
      title: "Dark Ages of the Web",
      text: "1994, when the web began",
      url: "https://pavellaptev.github.io/web-dark-ages/",
      thumb: DarkAgesThumb,
      category: "history",
    }),
    contextCursor: P({
      title: "Context Cursor",
      text: "A cursor that takes the hovered shape",
      url: "https://pavellaptev.github.io/context-cursor/",
      thumb: ContextCursorThumb,
      category: "fun",
    }),
  };
  const all = Object.values(projects);

  // The selection, in the design's order
  const SELECTED = [
    projects.tokensBruecke,
    projects.berlinBrutalism,
    projects.butHead,
    projects.ascii,
    projects.fliege,
    projects.kinetic,
  ];

  let picked = $state<Category>("selected");

  // the white pill behind the picked chip, sliding from chip to chip
  let chipsEl: HTMLElement | undefined = $state();
  let pill = $state<{ x: number; y: number; w: number; h: number } | null>(null);
  // no slide the first time it's placed
  let slide = $state(false);
  $effect(() => {
    if (!chipsEl) return;
    const id = picked;
    const place = () => {
      const on = chipsEl?.querySelector<HTMLElement>(`[data-chip="${id}"]`);
      if (!on) return;
      pill = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
    };
    place();
    requestAnimationFrame(() => (slide = true));
    // the chips can wrap, or the font come in late
    const ro = new ResizeObserver(place);
    ro.observe(chipsEl);
    return () => ro.disconnect();
  });
  const list = $derived(picked === "selected" ? SELECTED : all.filter((p) => p.category === picked));
</script>

<section class="pets">
  <h2 class="title">Tools, type and experiments:</h2>

  <div class="chips" role="group" aria-label="Show projects" bind:this={chipsEl}>
    {#if pill}
      <span
        class="pill"
        class:slide
        aria-hidden="true"
        style:translate="{pill.x}px {pill.y}px"
        style:width="{pill.w}px"
        style:height="{pill.h}px"
      ></span>
    {/if}
    {#each CHIPS as chip (chip.id)}
      <button
        type="button"
        data-chip={chip.id}
        class="chip"
        class:on={picked === chip.id}
        aria-pressed={picked === chip.id}
        onclick={() => (picked = chip.id)}
      >
        {chip.label}
      </button>
    {/each}
  </div>

  {#key picked}
    <div class="mosaic" in:fade={{ duration: 220 }}>
      {#each list as project (project.url)}
        <a
          class="card"
          class:dark={project.dark}
          href={project.url}
          target="_blank"
          rel="noopener"
          class:blank={!project.image && !project.thumb}
          data-glow={project.glow}
        >
          {#if project.thumb}
            <project.thumb />
          {:else if project.image}
            <img src={project.image} alt="" loading="lazy" />
          {/if}
          <span class="caption">
            <span class="name">{project.title}</span>
            <span class="text">{project.text}</span>
          </span>
        </a>
      {/each}
    </div>
  {/key}
</section>

<style>
  .pets {
    margin-top: 48px;
    font-family: var(--r-font-ui);
  }

  .title {
    margin: 0;
    font-family: var(--r-font-display);
    font-size: 22px;
    font-weight: 400;
    line-height: 1.3;
  }

  .chips {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 17px 0 0 -10px; /* the chip padding, so "Selected" lines up with the title */
  }

  .pill {
    position: absolute;
    top: 0;
    left: 0;
    border-radius: 20px;
    background: #fff;
    pointer-events: none;
  }

  .pill.slide {
    transition:
      translate 0.35s cubic-bezier(0.3, 0, 0.1, 1),
      width 0.35s cubic-bezier(0.3, 0, 0.1, 1);
  }

  .chip {
    position: relative;
    padding: 4px 10px;
    border: 0;
    border-radius: 20px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 14px;
    line-height: 1.3;
    opacity: 0.7;
    cursor: pointer;
    transition:
      color 0.25s ease,
      opacity 0.2s ease;
  }

  .chip:hover {
    opacity: 1;
  }

  /* the white behind it is the pill above */
  .chip.on {
    color: #000;
    opacity: 1;
  }

  .chip:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.6);
    outline-offset: 2px;
  }

  /* wider than the text column, centred on the page */
  .mosaic {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
    width: min(1261px, 100vw - 48px);
    margin: 44px 0 0 50%;
    translate: -50% 0;
  }

  /* borderless: the preview sits right on the page, free to spill out of
     its slot, with the caption over its foot */
  .card {
    position: relative;
    min-width: 0;
    height: 364px;
    color: #fff;
    text-decoration: none;
  }

  /* in the same box as the live covers, above the caption */
  .card img {
    position: absolute;
    inset: 16px 14px 84px;
    width: calc(100% - 28px);
    height: calc(100% - 100px);
    object-fit: contain;
    transition: scale 0.6s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .card:hover img {
    scale: 1.04;
  }

  /* no cover yet: a faint slot, so the grid still reads */
  .blank {
    border-radius: 40px;
    background: rgba(255, 255, 255, 0.04);
  }

  .caption {
    position: absolute;
    left: 24px;
    right: 30px;
    bottom: 21px;
    /* over any 3D preview spilling out of its card */
    z-index: 3;
    display: flex;
    flex-direction: column;
    gap: 2px;
    line-height: 1.3;
    pointer-events: none;
  }

  .name {
    font-family: var(--r-font-display);
    font-size: 18px;
  }

  .text {
    font-size: 14px;
    opacity: 0.4;
  }

  .dark {
    color: #000;
  }

  .dark .text {
    opacity: 0.4;
  }

  .card:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.6);
    outline-offset: 4px;
  }

  /* narrower screens: two to a row, then one */
  @media (max-width: 900px) {
    .mosaic {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .card {
      height: 300px;
    }
  }

  @media (max-width: 560px) {
    .mosaic {
      grid-template-columns: minmax(0, 1fr);
    }

    .card {
      height: 260px;
    }

    .blank {
      border-radius: 28px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .card img,
    .pill.slide {
      transition: none;
    }
  }
</style>
