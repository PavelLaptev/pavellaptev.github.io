<script lang="ts">
  // "Subscribe": new articles and the digest by email, under the digest list.
  // A hairline row like the lists above: an email field and a quiet button.
  // It posts to our own /api/subscribe (api/subscribe.js), which hands the
  // address to the mailing list; sign-ups are confirmed by email first.

  type Phase = "idle" | "sending" | "check-inbox" | "already" | "error";

  let email = $state("");
  let website = $state(""); // the honeypot, see api/subscribe.js
  let phase = $state<Phase>("idle");
  let error = $state("");

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (phase === "sending") return;
    phase = "sending";
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = data.error ?? "Something went wrong. Try again in a bit.";
        phase = "error";
        return;
      }
      phase = data.status === "already" ? "already" : "check-inbox";
    } catch {
      error = "Couldn't reach the server. Try again in a bit.";
      phase = "error";
    }
  }

  const done = $derived(phase === "check-inbox" || phase === "already");
</script>

<section class="subscribe" aria-labelledby="subscribe-title">
  <h2 class="title" id="subscribe-title">Get them by email:</h2>

  {#if done}
    <p class="row sent" role="status">
      {#if phase === "check-inbox"}
        Almost there: check your inbox and confirm.
      {:else}
        You're already on the list. Thanks!
      {/if}
    </p>
  {:else}
    <form class="row" onsubmit={submit} novalidate>
      <label class="sr-only" for="subscribe-email">Email address</label>
      <input
        id="subscribe-email"
        type="email"
        name="email"
        autocomplete="email"
        placeholder="you@example.com"
        required
        bind:value={email}
        oninput={() => phase === "error" && (phase = "idle")}
        aria-invalid={phase === "error"}
        aria-describedby="subscribe-note"
      />
      <!-- people never see this; bots fill it in -->
      <input class="trap" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" bind:value={website} />
      <button type="submit" disabled={phase === "sending" || !email.trim()}>
        {phase === "sending" ? "Sending…" : "Subscribe"}
      </button>
    </form>
  {/if}

  <p class="note" id="subscribe-note" class:error={phase === "error"} aria-live="polite">
    {#if phase === "error"}
      {error}
    {:else}
      New articles and the monthly digest. Only your email is kept, and
      you can unsubscribe anytime. Or follow the <a href="/rss.xml">RSS feed</a>.
    {/if}
  </p>
</section>

<style>
  .subscribe {
    margin-top: 56px;
    font-family: var(--r-font-ui);
  }

  .title {
    margin: 0;
    font-family: var(--r-font-display);
    font-size: 22px;
    font-weight: 400;
    line-height: 1.3;
  }

  /* one row between hairlines, like the lists above */
  .row {
    display: flex;
    align-items: baseline;
    gap: 24px;
    margin: 22px 0 0;
    padding: 9px 0;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--r-font-display);
    font-size: 18px;
    line-height: 1.3;
    color: var(--r-text);
    outline: none;
  }

  input::placeholder {
    color: rgba(255, 255, 255, 0.3);
  }

  /* the row's hairline brightens while you type in it */
  .row:focus-within {
    border-bottom-color: rgba(255, 255, 255, 0.4);
  }

  button {
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: 14px;
    color: var(--r-text);
    cursor: pointer;
    transition: opacity 0.12s ease-out;
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  button:not(:disabled):hover,
  button:focus-visible {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .sent {
    font-family: var(--r-font-display);
    font-size: 18px;
    line-height: 1.3;
    color: var(--r-text);
  }

  .note {
    margin: 10px 0 0;
    font-size: 13px;
    line-height: 1.5;
    color: #8d8d8d;
  }

  .note.error {
    color: rgb(255, 173, 173);
  }

  .note a {
    color: inherit;
    text-underline-offset: 2px;
  }

  .note a:hover {
    color: var(--r-text);
  }

  .trap {
    position: absolute;
    left: -9999px;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
