<script lang="ts">
  import { getAllArticles } from "./articles";
  import { link } from "svelte-spa-router";

  const allArticles = getAllArticles();

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }
</script>

<section class="section">
  <h2 class="section-title">Articles</h2>

  <div class="section-grid">
    {#each allArticles as article}
      {#if article.external}
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          class="link-card"
          data-sveltekit-noscroll
        >
          <h3 class="card-title">{article.title}</h3>
          <span class="card-text">{formatDate(article.date)}</span>
        </a>
      {:else}
        <a href="/articles/{article.slug}" use:link class="link-card">
          <h3 class="card-title">{article.title}</h3>
          <span class="card-text">{formatDate(article.date)}</span>
        </a>
      {/if}
    {/each}
  </div>
</section>
