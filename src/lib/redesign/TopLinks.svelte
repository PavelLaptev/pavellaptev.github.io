<script lang="ts">
  // Profile links in the page's top-right corner (Figma pl-website-26,
  // "Frame 49"): small grey Inter, white on hover.
  const LINKS = [
    { label: "GitHub", href: "https://github.com/PavelLaptev" },
    { label: "Bluesky", href: "https://bsky.app/profile/pavellaptev.bsky.social" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/pavel-laptev/" },
  ];
  // the articles and the digest as a feed, see /feed.ts
  const FEED = "/rss.xml";
</script>

<nav class="top-links" aria-label="Elsewhere">
  {#each LINKS as l}
    <a href={l.href} target="_blank" rel="noopener">{l.label}</a>
  {/each}
  <a class="feed" href={FEED} aria-label="RSS feed" title="RSS feed">
    <svg width="11" height="11" viewBox="0 0 13 13" aria-hidden="true">
      <circle cx="2" cy="11" r="1.6" fill="currentColor" />
      <path d="M1 6.2a5.8 5.8 0 0 1 5.8 5.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
      <path d="M1 1.4A10.6 10.6 0 0 1 11.6 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
    </svg>
  </a>
</nav>

<style>
  /* 42px from the top; its right edge 862px from the text column's left edge,
     a little past the column, as in the design (but never off the page) */
  .top-links {
    position: absolute;
    top: 42px;
    right: max(24px, calc(50% - 477.5px));
    display: flex;
    align-items: center;
    gap: 20px;
    font-family: var(--r-font-ui);
    font-size: 14px;
    line-height: 1.3;
  }

  a {
    color: #8d8d8d;
    text-decoration: none;
    transition: color 0.15s ease;
  }

  .feed {
    display: flex;
    /* a little room around the glyph, to hit it easily */
    padding: 4px;
    margin: -4px;
  }

  a:hover,
  a:focus-visible {
    color: var(--r-text);
  }

  @media (max-width: 768px) {
    .top-links {
      top: 20px;
    }
  }
</style>
