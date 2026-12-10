<script lang="ts">
  import Router, { location } from "svelte-spa-router";
  import Home from "./lib/Home.svelte";
  import DigestPage from "./lib/DigestPage.svelte";
  import ArticlePage from "./lib/ArticlePage.svelte";
  import RedesignHome from "./lib/redesign/RedesignHome.svelte";

  const routes = {
    "/": Home,
    "/new": RedesignHome,
    "/digest/:slug": DigestPage,
    "/articles/:slug": ArticlePage
  };

  // We handle scroll ourselves so the browser doesn't fight the restore.
  history.scrollRestoration = "manual";

  // Last scroll position on the home page, restored when coming back to it.
  let homeY = 0;
  let current = "/";

  // Runs before the route swaps in, while the home page is still on screen,
  // so scrollY is where the visitor actually was.
  $effect.pre(() => {
    const next = $location;
    if (current === "/" && next !== "/") homeY = window.scrollY;
    current = next;
  });

  // The router mounts the page a moment after the route changes, and images
  // may still be laying out, so keep trying for up to a second until the
  // page is tall enough to reach y.
  function restoreScroll(y: number) {
    let tries = 0;
    const step = () => {
      window.scrollTo(0, y);
      if (Math.abs(window.scrollY - y) > 1 && tries++ < 60) {
        setTimeout(step, 16);
      }
    };
    step();
  }

  $effect(() => {
    // Home comes back where you left it; other pages start at the top.
    if ($location === "/") restoreScroll(homeY);
    else window.scrollTo(0, 0);
  });
</script>

{#key $location}
  <Router {routes} />
{/key}
