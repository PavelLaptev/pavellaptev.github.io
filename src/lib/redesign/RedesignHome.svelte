<script lang="ts">
  // Work-in-progress home page for the 2026 redesign
  // (Figma: pl-website-26, "MacBook Pro 14' - 4"). Lives at #/new until it
  // replaces the current home page.
  import Intro from "./Intro.svelte";
  import FigmaPlugins from "./FigmaPlugins.svelte";
  import PetProjects from "./PetProjects.svelte";
  import TopLinks from "./TopLinks.svelte";
  import ArticlesTimeline from "./ArticlesTimeline.svelte";
  import DigestList from "./DigestList.svelte";
  import Subscribe from "./Subscribe.svelte";
</script>

<div class="redesign">
  <TopLinks />
  <main>
    <Intro />
    <ArticlesTimeline />
    <FigmaPlugins />
    <PetProjects />
    <DigestList />
    <Subscribe />
  </main>
</div>

<style>
  /* Whyte is only installed locally for now: serving it needs web font files
     with a web licence. Until then, visitors get the system sans. */
  @font-face {
    font-family: "Whyte";
    src: local("Whyte Book"), local("Whyte-Book");
    font-weight: 400;
    font-style: normal;
    font-display: swap;
  }

  @font-face {
    font-family: "Whyte";
    src: local("Whyte Medium"), local("Whyte-Medium");
    font-weight: 500;
    font-style: normal;
    font-display: swap;
  }

  .redesign {
    --r-bg: #1e1e1e;
    --r-text: #fff;
    /* titles are set in Whyte Book; everything else in Inter */
    --r-font-ui: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI",
      "Helvetica Neue", sans-serif;
    --r-font-display: "Whyte", -apple-system, BlinkMacSystemFont, "Segoe UI",
      "Helvetica Neue", sans-serif;

    position: relative;
    min-height: 100vh;
    background: var(--r-bg);
    color: var(--r-text);
    padding: 83px 24px 120px; /* the duck starts 83px down, as in the design */
    /* the plugin pile spreads out past the column on hover */
    overflow-x: clip;
  }

  main {
    max-width: 769px;
    margin: 0 auto;
  }

  @media (max-width: 768px) {
    .redesign {
      padding-top: 56px;
    }
  }
</style>
