<script lang="ts">
  import pluginsData from "../../public/plugins.json";

  type Plugin = {
    name: string;
    url: string;
    iconUrl: string;
    likes: number;
    likesShort: string;
    runs: number;
    runsShort: string;
  };

  // Display order by plugin name. plugins.json is regenerated sorted by
  // installs, so the order lives here. Unlisted plugins go to the end.
  const ORDER = [
    "Tokens Bruecke",
    "Warp It",
    "Image Editor",
    "JSON to Figma",
    "Image Compressor — WEBP, JPG, PNG",
    "HLFTN",
    "DETACH THEM ALL!",
    "Variants Randomizer",
    "ICONS SQUEEZE MACHINE",
    "SVG to Image",
    "Auto Layout Styles",
    "Layer Names Transfom",
    "Umarm: Frame & section padding",
    "FigClaw",
    "Timers",
    "SVG Hell Yeah!",
    "StilTausch ✷ Swap styles with variables",
  ];

  const rank = (p: Plugin) => {
    const i = ORDER.indexOf(p.name);
    return i === -1 ? ORDER.length : i;
  };

  const plugins = [...(pluginsData as Plugin[])].sort(
    (a, b) => rank(a) - rank(b),
  );
</script>

<section class="section">
  <h2 class="section-title">Figma plugins</h2>

  <div class="section-grid">
    {#each plugins as plugin}
      <a
        href={plugin.url}
        target="_blank"
        rel="noopener noreferrer"
        class="link-card"
      >
        <img
          src={plugin.iconUrl}
          alt="{plugin.name} icon"
          class="plugin-icon"
          onerror={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')}
        />
        <h3 class="card-title">{plugin.name}</h3>
        <div class="card-meta">
          <span>{plugin.runsShort} installs</span>
          <span>∙</span>
          <span>{plugin.likesShort} likes</span>
        </div>
      </a>
    {/each}
  </div>
</section>

<style>
  .plugin-icon {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    margin-bottom: 8px;
    object-fit: cover;
  }
</style>
