<script lang="ts">
  // Image Editor: the slider's knob follows the cursor across its track
  // (all the way when hovered) and the colour bar's hues roll along with it.
  // Built from divs: the track's rounded box cuts the purple and the dark part
  // as one, so no edge of one shows round the other.
  import type { Look } from "./types";
  let { active = false, look = { x: 0, y: 0 } }: { active?: boolean; look?: Look } = $props();

  // the knob's centre, in px from the track's left edge (the track is 78 wide);
  // it rests at 39 and runs from 10 to 68
  const knob = $derived(Math.min(68, Math.max(10, 39 + look.x * (active ? 29 : 14))));
</script>

<div class="icon" aria-hidden="true">
  <span class="bar" style:--hue="{(knob - 39) * 4}deg"></span>
  <span class="track">
    <!-- the dark part starts 2px under the purple, so the two always meet -->
    <span class="rest" style:clip-path="inset(0 0 0 {knob - 1}px)"></span>
    <span class="fill" style:width="{knob + 1}px"></span>
  </span>
  <span class="knob" style:translate="{knob}px 0"></span>
</div>

<style>
  .icon {
    position: relative;
    width: 108px;
    height: 108px;
    border-radius: 22px;
    background: linear-gradient(to bottom, #5c5c5c 0%, #272727 88.9%, #2a2a2a 100%);
  }

  .bar,
  .track {
    position: absolute;
    left: 15px;
    width: 78px;
    height: 30px;
    border-radius: 10px;
  }

  .bar {
    top: 15px;
    background: linear-gradient(
      to right,
      #13e8f2 0%,
      #4626ff 18.75%,
      #d524ff 42.79%,
      #f6194c 58.65%,
      #fafc20 76.92%,
      #19ffe3 100%
    );
    filter: hue-rotate(var(--hue));
  }

  .track {
    top: 57px;
    overflow: hidden;
  }

  .rest,
  .fill {
    position: absolute;
    top: 0;
    left: 0;
    height: 100%;
  }

  .rest {
    width: 100%;
    background: linear-gradient(to right, #171717, #454545);
    box-shadow: inset 0 4px 13.9px rgba(0, 0, 0, 0.25);
  }

  /* the purple runs from the track's left end and ends square at the knob */
  .fill {
    background: linear-gradient(to right, #5c42a8 0, #8f68ff 40px);
  }

  /* very short: the cursor is already sprung, this only smooths the jump in
     reach when the icon is pulled out */
  .rest {
    transition: clip-path 0.06s linear;
  }

  .fill {
    transition: width 0.06s linear;
  }

  .knob {
    transition: translate 0.06s linear;
  }

  .knob {
    position: absolute;
    left: 9px; /* the track's left edge (15) less the knob's radius (6) */
    top: 66px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #fff;
  }
</style>
