<script lang="ts">
  import Duck from "./Duck.svelte";
  import MdLink from "./MdLink.svelte";

  // TODO: point this at the real MD file for agents once it exists.
  const MD_FILE_URL = "/pavel.md";
</script>

<section class="intro">
  <div class="duck">
    <Duck />
  </div>
  <p class="text">
    Hi! I’m Pavel a design engineer based in Berlin.<br />
    Currently at GitButler. I care about craft, love open-source and contribute
    to community.<br />
    For the rest you can give this <MdLink href={MD_FILE_URL}>MD file</MdLink> to your agent.
  </p>
</section>

<style>
  .intro {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    /* 37px in the design; tighter now that the head is bigger */
    gap: 28px;
  }

  /* the head sits a little left of the text column, like in the design */
  .duck {
    margin-left: -27px;
  }

  .text {
    margin: 0;
    font-family: var(--r-font-display);
    font-size: 33px;
    line-height: 1.2;
    color: var(--r-text);
  }

  @media (max-width: 768px) {
    .duck {
      margin-left: -18px;
    }

    .text {
      font-size: 24px;
    }
  }
</style>
