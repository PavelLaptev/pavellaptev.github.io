<script lang="ts">
  import type { Component } from "svelte";
  import AsciiEditorThumb from "./thumbs/AsciiEditorThumb.svelte";

  type Pet = {
    title: string;
    text: string;
    url: string;
    date: string | null;
    image?: string;
    // A live thumbnail used instead of a static image.
    thumb?: Component;
  };

  const petsData: Pet[] = [
    {
      url: "https://pavellaptev.me/ascii-editor/",
      title: "ASCII art editor",
      text: "A layered ASCII art editor with a pressure-sensitive brush, text layers and perspective transforms.",
      date: "13.08.2026",
      thumb: AsciiEditorThumb
    },
    {
      url: "https://gitbutlerapp.github.io/but-head/",
      title: "But Head",
      text: "A display typeface born from technical precision. Built to command attention in headlines and interfaces.",
      date: "01.01.2026",
      image: "/assets/pets/but-head-font.webp"
    },
    {
      url: "https://pavellaptev.github.io/Fliege-mono/",
      title: "Fliege Mono",
      text: "A free monospaced typeface with a strong personality. It is designed as a monospace font but with a human touch",
      date: "15.04.2025",
      image: "/assets/pets/fliege-mono-font.webp"
    },
    {
      url: "https://pavellaptev.github.io/farbtonmacher?mainColor=%2336EAA9&steps=4&dsb=0&dss=0&dst=0&lsb=0&lss=0&lst=0",
      title: "Farbtonmacher",
      text: "Tool that helps you to generate color shades based on your main color.",
      date: "11.06.2023",
      image: "/assets/pets/farbtonemacher.webp"
    },
    {
      url: "https://pavellaptev.github.io/berlin-brutalism",
      title: "BERLIN BRUTALISM",
      text: "Explore 3D models of Berlin's brutalist buildings and learn about the history and significance of brutalism in Berlin.",
      date: "18.12.2022",
      image: "/assets/pets/berlin-brutalism.webp"
    },
    {
      url: "https://github.com/PavelLaptev/figma-plugin-react-boilerplate",
      title: "React Boilerplate Figma plugin",
      text: "React-based template for creating Figma plugins using TypeScript, SASS with the latest react and Figma APIs",
      date: "04.03.2022",
      image: "/assets/pets/figma-plugin-boilerplate-react.webp"
    },
    {
      url: "https://github.com/PavelLaptev/figma-svelte-plugin-boilerplate",
      title: "Svelte Boilerplate Figma plugin",
      text: "A boilerplate project to kickstart building Figma plugins using Svelte.",
      date: null,
      image: "/assets/pets/figma-plugin-boilerplate-svelte.webp"
    },
    {
      url: "https://pavellaptev.github.io/squircle-houdini-css/",
      title: "Squircle Houdini CSS module",
      text: "A lightweight CSS module for cubic-bezier squircles.",
      date: "15.4.2021",
      image: "/assets/pets/squircle.webp"
    },
    {
      url: "https://pavellaptev.github.io/kinetik-typography-three-js/#/",
      title: "Kinetic Typography with ThreeJS",
      text: "How to create motion and visual illusions with simple 3d shapes and tile text textures.",
      date: "15.1.2021",
      image: "/assets/pets/kinetic-typo.webp"
    },
    {
      url: "https://pavellaptev.github.io/context-cursor/",
      title: "Context Cursor",
      text: "A cursor that takes the shape of the hovered element. Inspired by iPad pointer.",
      date: "11.08.2020",
      image: "/assets/pets/context-cursor.webp"
    },
    {
      url: "https://pavellaptev.github.io/warp-svg/",
      title: "Warp SVG Online!",
      text: "A simple online tool that allows you to warp, bend, and distort SVG files.",
      date: "15.10.2020",
      image: "/assets/pets/warp-svg-online.webp"
    },
    {
      url: "https://pavellaptev.github.io/web-dark-ages/",
      title: "Dark Ages of the Web",
      text: "The year 1994 when all began and the great era when the web we know today was born…",
      date: null,
      image: "/assets/pets/dark-ages.webp"
    },
    {
      url: "https://pavellaptev.github.io/tiny-flexbox-grid-system/",
      title: "Flexbox SCSS grid Framework",
      text: "Experience in making complex but simple CSS frameworks based on Flexbox and SCSS.",
      date: null,
      image: "/assets/pets/scss-grid.webp"
    },
    {
      url: "https://pavellaptev.github.io/brutalist-buildings/",
      title: "BRUTALISM KARTE",
      text: "An interactive map using D3.js. You can manage buildings on the map by date of construction with a range slider.",
      date: null,
      image: "/assets/pets/brut-karte.webp"
    },
    {
      url: "https://medium.com/@PavelLaptev/design-tokens-with-figma-aef25c42430f",
      title: "Design tokens with Figma",
      text: "A new article about Figma API. In this article I will show you how to generate design tokens via Figma API and convert them through the Style Dictionary.",
      date: null,
      image: "/assets/pets/figma-tokens.webp"
    },
    {
      url: "https://pavellaptev.github.io/markdown-theme-shell/public/",
      title: "Markdown Theme Shell",
      text: "This library converts markdown files into a beautiful website.",
      date: null,
      image: "/assets/pets/markdoun-shell.webp"
    }
  ];
</script>

<section class="section">
  <h2 class="section-title">Pet projects</h2>

  <div class="section-grid">
    {#each petsData as pet}
      <a
        href={pet.url}
        target="_blank"
        rel="noopener noreferrer"
        class="link-card"
      >
        {#if pet.thumb}
          <pet.thumb />
        {:else if pet.image}
          <img src={pet.image} alt={pet.title} class="card-image" />
        {/if}
        <h3 class="card-title">{pet.title}</h3>
        <p class="card-text">{pet.text}</p>
      </a>
    {/each}
  </div>
</section>

<style>
  .section-grid {
    row-gap: 40px;
  }
</style>
