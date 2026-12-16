<script lang="ts">
  // TokensBruecke's card (Figma: pl-website-26, node 45:1793): the plugin's
  // hexagon with a smile, ringed by the things it turns into tokens: type,
  // colour, spacing, gradients. The ring is a 3D orbit round the hexagon,
  // always tipped back a little, the pieces overlapping the hexagon evenly
  // all round. Moving the mouse across the card spins the ring, and up and
  // down tips it a bit more or less. Pieces going round the back get
  // smaller and dimmer and tuck behind the hexagon; coming round the front,
  // they grow and overlap it in front. They always face you. The thin arc
  // is the orbit's track and turns with the ring.
  import { Spring } from "svelte/motion";

  const A = "/assets/pets/tokensbruecke";

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // where the cursor is over the card (-1…1 each way from its centre), and
  // whether it's on the card at all (0…1); damped enough that the ring
  // eases round and settles with barely any swing past
  const at = new Spring({ x: 0, y: 0, on: 0 }, { stiffness: 0.05, damping: 0.6 });

  // the hexagon's centre in the scene: the orbit's centre
  const C = { x: 184.32, y: 154.87 };
  // the ring is tipped back this far, at rest too
  const TILT = 35;
  // a bit more or less as the cursor moves up or down
  const TILT_Y = 8;
  // and spins this far with the cursor at the card's edge
  const SPIN = 40;
  // how far a piece dims going round to the very back
  const DIM = 0.4;
  // how far the eye is from the ring, for the perspective
  const EYE = 760;

  let box: HTMLElement | undefined = $state();

  // The drawing (the pieces, not the scene's box) is about 380 by 307 at
  // k = 1. It fits the box the covers beside it use: in from the card's top
  // and sides, and clear of the caption.
  const ART = [380, 307];
  const BOX = { top: 16, side: 14, foot: 84 }; // px, as the other covers' box
  let k = $state(1);
  $effect(() => {
    if (!box) return;
    const el = box;
    const ro = new ResizeObserver(() => {
      k = Math.min(
        1.15,
        (el.clientWidth - BOX.side * 2) / ART[0],
        (el.clientHeight - BOX.top - BOX.foot) / ART[1],
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  $effect(() => {
    if (!box || reduced) return;
    // the whole card takes the pointer, not just the slot the cover sits in
    const card = box.closest("a") ?? box;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = card.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      at.set({ x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), on: 1 });
    };
    const leave = () => at.set({ x: 0, y: 0, on: 0 });
    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    return () => {
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", leave);
    };
  });

  const tilt = $derived(TILT + at.current.y * TILT_Y);
  const spin = $derived(at.current.x * SPIN);

  // The pieces overlap the hexagon evenly, so it all reads as one
  // composition: whichever way a piece points from the centre, its inner
  // edge reaches OVERLAP inside the hexagon's outline. Each piece keeps its
  // angle on the ring from the design; only its distance out is worked
  // out, from its own size and the hexagon's (further out at a point than
  // across a flat). In the front half of the ring that overlap is in front
  // of the hexagon; in the back half it tucks behind its edge. Where a
  // piece crosses from one half to the other (out at the ring's sides) the
  // overlap eases to nothing, so it never pops from in front to behind.
  const OVERLAP = 20;
  // how deep (px) a piece goes before it overlaps fully
  const SETTLE = 40;
  const overlapAt = (z: number) => {
    const u = Math.min(1, Math.abs(z) / SETTLE);
    return OVERLAP * u * u * (3 - 2 * u);
  };
  const near = (z: number) => EYE / (EYE - z);
  const T0 = (TILT * Math.PI) / 180;
  // the hexagon's distance across its flats, from the centre
  const HEX_IN = 92.32;
  // from the centre to the hexagon's edge along a direction
  function hexReach(vx: number, vy: number) {
    const a = Math.atan2(vy, vx);
    let r = Infinity;
    for (let n = 0; n < 6; n++) {
      const c = Math.cos(a - (n * Math.PI) / 3); // its flats face 0°, 60°, 120°…
      if (c > 1e-6) r = Math.min(r, HEX_IN / c);
    }
    return r;
  }
  // from a piece's centre to its edge toward a direction: halfway between
  // straight along it and its furthest corner, which reads evenest
  function ownReach(hw: number, hh: number, vx: number, vy: number) {
    const ax = Math.abs(vx);
    const ay = Math.abs(vy);
    const along = Math.min(ax > 1e-6 ? hw / ax : Infinity, ay > 1e-6 ? hh / ay : Infinity);
    return (along + hw * ax + hh * ay) / 2;
  }

  // each piece: its centre as laid out in the CSS, and half its size
  const PIECES = {
    palette: { cx: 310.8, cy: 260.76, hw: 73.79, hh: 58.24 },
    shape: { cx: 316.2, cy: 54.2, hw: 63.2, hh: 55.6 },
    aa: { cx: 59.84, cy: 33.9, hw: 66.84, hh: 46 },
    dots: { cx: 34.59, cy: 237.97, hw: 56.59, hh: 48.64 },
  };
  type Name = keyof typeof PIECES;
  const NAMES = Object.keys(PIECES) as Name[];

  // Where a piece at ring angle `th` goes with the ring tipped `t`, at the
  // even gap: its centre's offset from the hexagon's, its depth, and its
  // perspective size. `k0` is its size at rest, so at rest it's drawn as is.
  function orbit(p: (typeof PIECES)[Name], th: number, t: number, k0: number) {
    const dir = [Math.cos(th), Math.sin(th) * Math.cos(t)];
    const dl = Math.hypot(dir[0], dir[1]);
    const vx = dir[0] / dl;
    const vy = dir[1] / dl;
    let k = k0;
    let d = 0;
    let z = 0;
    // its size depends on its depth, which depends on how far out it is
    for (let i = 0; i < 4; i++) {
      d = hexReach(vx, vy) - overlapAt(z) + ownReach((p.hw * k) / k0, (p.hh * k) / k0, vx, vy);
      z = (d / (dl * k)) * Math.sin(th) * Math.sin(t);
      k = near(z);
    }
    return { x: vx * d, y: vy * d, z, k, r: d };
  }

  const RING = Object.fromEntries(
    NAMES.map((name) => {
      const p = PIECES[name];
      // its angle on the tipped ring, from where it sits in the layout
      const th = Math.atan2((p.cy - C.y) / Math.cos(T0), p.cx - C.x);
      const rest = orbit(p, th, T0, 1);
      return [name, { th, k0: rest.k, z0: rest.z }];
    }),
  ) as Record<Name, { th: number; k0: number; z0: number }>;

  const placed = $derived.by(() => {
    const s = (spin * Math.PI) / 180;
    const t = (tilt * Math.PI) / 180;
    const out = {} as Record<Name, { transform: string; filter: string; z: number }>;
    const depth = {} as Record<Name, number>;
    for (const name of NAMES) {
      const p = PIECES[name];
      const ring = RING[name];
      const o = orbit(p, ring.th + s, t, ring.k0);
      // moved from where the CSS puts it, and scaled relative to its rest size
      const mx = C.x + o.x - p.cx;
      const my = C.y + o.y - p.cy;
      // dims as it goes further back than it rests
      const back = Math.max(0, Math.min(1, (Math.min(ring.z0, 0) - Math.min(o.z, 0)) / o.r));
      depth[name] = o.z;
      out[name] = {
        transform: `translate(${mx.toFixed(2)}px, ${my.toFixed(2)}px) scale(${(o.k / ring.k0).toFixed(4)})`,
        filter: `brightness(${(1 - DIM * back).toFixed(3)})`,
        z: 0,
      };
    }
    // stacked by depth: the back half of the ring behind the hexagon
    // (z-index 10), the front half in front of it
    const order = [...NAMES].sort((a, b) => depth[a] - depth[b]);
    order.forEach((name, rank) => (out[name].z = (depth[name] < 0 ? 1 : 20) + rank));
    return out;
  });

  // the track turns with the ring and tips a little with it
  const track = $derived(`rotateX(${(tilt - TILT).toFixed(2)}deg) rotateZ(${spin.toFixed(2)}deg)`);

  // the smile glances toward the cursor, over the hexagon
  const smile = $derived(`translate(${(at.current.x * 6).toFixed(2)}px, ${(at.current.y * 6).toFixed(2)}px)`);
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <!-- the pieces as laid out in the design, in a 384.6 x 319 box -->
  <div class="scene" style:--k={k} style:--on={at.current.on}>
    <div class="fit">
    <!-- the orbit's track, a quarter circle round the hexagon -->
    <img class="layer arc" src="{A}/arc.svg" alt="" style:transform={track} />
    <img class="layer hexagon" src="{A}/hexagon.svg" alt="" />

    <!-- the palette with its dropper -->
    <div class="layer palette" style:transform={placed.palette.transform} style:filter={placed.palette.filter} style:z-index={placed.palette.z}>
      <img class="palette-card" src="{A}/palette.svg" alt="" />
      <span class="dropper">
        <img src="{A}/dropper.svg" alt="" />
      </span>
    </div>

    <!-- a selected shape: its bounding box, then the blob over it -->
    <div class="layer shape" style:transform={placed.shape.transform} style:filter={placed.shape.filter} style:z-index={placed.shape.z}>
      <div class="selection">
        <span class="handle tr"></span>
        <span class="handle br"></span>
        <span class="handle tl"></span>
        <span class="handle bl"></span>
      </div>
      <div class="blob">
        <img src="{A}/blob.png" alt="" class="fill" />
        <span class="glow">
          <span class="glow-turn">
            <img src="{A}/blob-glow.svg" alt="" />
          </span>
        </span>
      </div>
    </div>

    <!-- selected text, with the text cursor in it -->
    <img class="layer aa" src="{A}/aa.svg" alt="" style:transform={placed.aa.transform} style:filter={placed.aa.filter} style:z-index={placed.aa.z} />
    <img class="layer dots" src="{A}/dots.svg" alt="" style:transform={placed.dots.transform} style:filter={placed.dots.filter} style:z-index={placed.dots.z} />
    <img class="layer smile" src="{A}/smile.svg" alt="" style:transform={smile} />
    </div>
  </div>
</div>

<style>
  .thumb {
    position: absolute;
    inset: 0;
  }

  /* centred on its card, in the covers' box */
  .scene {
    position: absolute;
    left: calc(50% - 190px * var(--k, 1));
    /* its top piece sits 8px down the scene: BOX.top below the card's top */
    top: calc(16px - 8px * var(--k, 1));
    /* over a neighbour's 3D model, should that reach this far */
    z-index: 2;
    width: 384.587px;
    height: 319px;
    scale: var(--k, 1);
    transform-origin: 0 0;
    pointer-events: none;
    /* for the track, which is the one thing tipped in real 3D */
    perspective: 760px;
    perspective-origin: 184.32px 154.87px;
  }

  /* everything round the hexagon's centre, a touch smaller than drawn */
  .fit {
    position: absolute;
    inset: 0;
    scale: 0.96;
    transform-origin: 184.32px 154.87px;
  }

  .layer {
    position: absolute;
    display: block;
    max-width: none;
  }

  /* its circle's centre (the box's bottom-right corner) on the hexagon's
     centre, so it turns about it, as the ring does */
  .arc {
    transform-origin: 100% 100%;
    left: 56.26px;
    top: 26.81px;
    width: 128.063px;
    height: 128.063px;
  }

  /* between the pieces behind it and those in front; no shadow, flat on
     the card */
  .hexagon {
    z-index: 10;
    left: 92px;
    top: 48.31px;
    width: 184.649px;
    height: 213.108px;
  }

  .smile {
    z-index: 11;
    left: 123.13px;
    top: 149.21px;
    width: 96.346px;
    height: 37.189px;
  }

  /* where each piece starts; the script moves it out to the ring's gap */
  .aa {
    left: -7px;
    top: -12.1px;
    width: 133.689px;
    height: 91.994px;
  }

  .dots {
    left: -22px;
    top: 189.33px;
    width: 113.172px;
    height: 97.288px;
  }

  /* the palette and its dropper grow about the palette's centre */
  .palette {
    left: 237px;
    top: 162.15px;
    width: 147.587px;
    height: 156.85px;
    transform-origin: 73.79px 98.61px;
  }

  .palette-card {
    position: absolute;
    left: 0;
    top: 40.37px;
    width: 147.587px;
    height: 116.481px;
  }

  .dropper {
    position: absolute;
    left: 62.21px;
    top: 0;
    width: 74.508px;
    height: 74.508px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .dropper img {
    flex: none;
    width: 29.09px;
    height: 76.281px;
    transform: rotate(-135deg) scaleY(-1);
  }

  .shape {
    transform-origin: 63.2px 55.6px;
    left: 253px;
    top: -1.4px;
    width: 126.409px;
    height: 111.187px;
  }

  .selection {
    position: absolute;
    left: 31.11px;
    top: 21.18px;
    width: 95.303px;
    height: 90.008px;
    box-sizing: border-box;
    border: 1.324px solid #00a3ff;
  }

  .handle {
    position: absolute;
    width: 9.266px;
    height: 9.266px;
    box-sizing: border-box;
    border: 1.324px solid #00a3ff;
    background: #fff;
  }

  .tr {
    top: -5.3px;
    right: -5.29px;
  }

  .br {
    bottom: -5.3px;
    right: -5.29px;
  }

  .tl {
    top: -5.3px;
    left: -5.3px;
    border-color: #000;
  }

  .bl {
    bottom: -5.3px;
    left: -5.3px;
  }

  /* the blob's pink glow is clipped to the blob's own outline */
  .blob {
    position: absolute;
    left: 0;
    top: 0;
    width: 105.892px;
    height: 98.612px;
    mask: url("/assets/pets/tokensbruecke/blob.png") no-repeat 0 0 / 100% 100%;
  }

  .fill {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .glow {
    position: absolute;
    left: -63.54px;
    top: 13.9px;
    width: 146.817px;
    height: 157.618px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .glow-turn {
    position: relative;
    flex: none;
    width: 98.544px;
    height: 125.747px;
    rotate: 28.69deg;
  }

  .glow-turn img {
    position: absolute;
    left: -21.49%;
    top: -16.84%;
    width: 142.98%;
    height: 133.68%;
  }
</style>
