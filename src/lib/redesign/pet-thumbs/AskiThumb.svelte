<script lang="ts">
  // ASKI's card, in the editor's own look: its canvas, a grid of cells, with
  // the name in the blocks of its logo (▄████▄ ██████ …), in cyan. Moving the
  // mouse over the card draws with the pencil in blocks and shades: solid
  // white █ under a round brush that, left alone, wears away through ▓ ▒ ░
  // until the cell is blank again.
  //
  // The blocks and shades are drawn as pixels rather than set in a font, so
  // they meet edge to edge as they do in the editor: a shade is a fine
  // dither, a quarter, half or three quarters lit.
  //
  // The cells are sized to the card so the logo fills it: on one line, or as
  // AS over KI where that makes it bigger, as on a narrow card. The logo's
  // rows of blocks are parted by a thin dark line.
  const MARGIN = 2; // cells kept clear round the logo
  const ASPECT = 1.5; // a cell's height, in widths
  const PART = 0.07; // the line between the logo's rows, in cell heights
  const BRUSH = 2.6; // brush radius, in cell widths
  const FADE = 0.9; // seconds for a stroke to wear to about a third
  const LOGO_INK = "#66e3ff";
  const INK = "#ffffff";
  const GRID = "rgba(255, 255, 255, 0.1)";

  // ASKI's logo, a character to a cell: on one line, or as AS over KI
  const A = ["▄████▄", "██  ██", "██████", "██  ██"];
  const S = ["██████", "██▄▄▄▄", "▀▀▀▀██", "██████"];
  const K = ["██ ▄██", "██▄██▀", "██▀██▄", "██ ▀██"];
  const I = ["██████", "  ██  ", "  ██  ", "██████"];
  const word = (...letters: string[][]) => letters[0].map((_, r) => letters.map((l) => l[r]).join(" "));
  const ONE_LINE = word(A, S, K, I);
  const TWO_LINES = [...word(A, S), "", ...word(K, I)];

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    if (!box || !canvas) return;
    const el = canvas;
    const card = (box.closest("a") as HTMLElement | null) ?? box;
    const ctx = el.getContext("2d");
    if (!ctx) return;

    // a shade's dither, as a 2 × 2 px tile: ░ one pixel lit, ▒ two, ▓ three
    const LIT = [
      [[0, 0]],
      [
        [0, 0],
        [1, 1],
      ],
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
    ];
    const shades = (colour: string) =>
      LIT.map((px) => {
        const t = document.createElement("canvas");
        t.width = t.height = 2;
        const g = t.getContext("2d")!;
        g.fillStyle = colour;
        for (const [x, y] of px) g.fillRect(x, y, 1, 1);
        return ctx.createPattern(t, "repeat")!;
      });
    const inkShades = shades(INK);

    let w = 0;
    let h = 0;
    let CELL_W = 9;
    let CELL_H = 18;
    let LOGO = ONE_LINE;
    let cols = 0;
    let rows = 0;
    let ox = 0; // grid offset, so it sits centred in the card
    let oy = 0;
    let logo: string[] = []; // the logo's character in each cell, or ""
    let ink = new Float32Array(0);

    function layout() {
      w = box!.clientWidth;
      h = box!.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.imageSmoothingEnabled = false;
      // whichever layout lets the logo's cells be largest
      let best = { logo: ONE_LINE, cw: 0 };
      for (const lines of [ONE_LINE, TWO_LINES]) {
        const across = Math.max(...lines.map((l) => l.length)) + MARGIN * 2;
        const down = lines.length + MARGIN * 2;
        const cw = Math.floor(Math.min(w / across, h / (down * ASPECT)));
        if (cw > best.cw) best = { logo: lines, cw };
      }
      LOGO = best.logo;
      CELL_W = Math.max(4, best.cw);
      CELL_H = Math.round(CELL_W * ASPECT);
      // a pixel spare, so the grid's last line falls inside the canvas and
      // its border is closed all round
      cols = Math.floor((w - 1) / CELL_W);
      rows = Math.floor((h - 1) / CELL_H);
      ox = Math.floor((w - 1 - cols * CELL_W) / 2);
      oy = Math.floor((h - 1 - rows * CELL_H) / 2);
      logo = new Array(cols * rows).fill("");
      ink = new Float32Array(cols * rows);

      // the logo, centred
      const c0 = Math.floor((cols - Math.max(...LOGO.map((l) => l.length))) / 2);
      const r0 = Math.floor((rows - LOGO.length) / 2);
      LOGO.forEach((line, r) =>
        [...line].forEach((ch, k) => {
          const c = c0 + k;
          const rr = r0 + r;
          if (ch !== " " && c >= 0 && c < cols && rr >= 0 && rr < rows) logo[rr * cols + c] = ch;
        }),
      );
      draw();
    }

    // a block character in a cell of the logo, a thin line clear at its top
    // to part it from the row above
    function block(ch: string, x: number, y: number) {
      const part = Math.max(1, Math.round(CELL_H * PART));
      const half = Math.round(CELL_H / 2);
      if (ch === "█") ctx!.fillRect(x, y + part, CELL_W, CELL_H - part);
      else if (ch === "▀") ctx!.fillRect(x, y + part, CELL_W, half - part);
      else if (ch === "▄") ctx!.fillRect(x, y + half, CELL_W, CELL_H - half);
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h);

      // the canvas's cell grid
      ctx!.strokeStyle = GRID;
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = ox + c * CELL_W + 0.5;
        ctx!.moveTo(x, oy);
        ctx!.lineTo(x, oy + rows * CELL_H);
      }
      for (let r = 0; r <= rows; r++) {
        const y = oy + r * CELL_H + 0.5;
        ctx!.moveTo(ox, y);
        ctx!.lineTo(ox + cols * CELL_W, y);
      }
      ctx!.stroke();

      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const k = ink[i];
          const x = ox + c * CELL_W;
          const y = oy + r * CELL_H;
          if (k > 0) {
            // █ fresh, then ▓ ▒ ░ as it wears
            if (k > 0.7) {
              ctx!.fillStyle = INK;
              ctx!.fillRect(x, y, CELL_W, CELL_H);
            } else {
              ctx!.fillStyle = inkShades[k > 0.45 ? 2 : k > 0.25 ? 1 : 0];
              ctx!.fillRect(x, y, CELL_W, CELL_H);
            }
          } else if (logo[i]) {
            ctx!.fillStyle = LOGO_INK;
            block(logo[i], x, y);
          }
        }
    }

    // the pencil ------------------------------------------------------------

    let last: { x: number; y: number } | null = null;

    function dab(x: number, y: number) {
      const c0 = (x - ox) / CELL_W - 0.5;
      const r0 = (y - oy) / CELL_H - 0.5;
      const reach = Math.ceil(BRUSH) + 1;
      for (let r = Math.floor(r0) - reach; r <= Math.ceil(r0) + reach; r++) {
        if (r < 0 || r >= rows) continue;
        for (let c = Math.floor(c0) - reach; c <= Math.ceil(c0) + reach; c++) {
          if (c < 0 || c >= cols) continue;
          // cells are taller than wide: measured in px, so the brush is round
          if (Math.hypot((c - c0) * CELL_W, (r - r0) * CELL_H) <= BRUSH * CELL_W)
            ink[r * cols + c] = 1;
        }
      }
    }

    function move(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (last) {
        // a dab every half a cell along the way, so quick strokes don't gap
        const steps = Math.max(1, Math.ceil(Math.hypot(x - last.x, y - last.y) / (CELL_W * 0.5)));
        for (let s = 1; s <= steps; s++)
          dab(last.x + ((x - last.x) * s) / steps, last.y + ((y - last.y) * s) / steps);
      } else dab(x, y);
      last = { x, y };
      wake();
    }

    function leave() {
      last = null;
      if (reduced) {
        // no wearing away: the strokes clear when the mouse leaves
        ink.fill(0);
        draw();
      }
    }

    // frames only while a stroke is wearing away, and the card's on screen --

    let raf = 0;
    let prev = 0;
    let shown = true;

    function frame(now: number) {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const keep = Math.exp(-dt / FADE);
      let left = false;
      for (let i = 0; i < ink.length; i++) {
        if (!ink[i]) continue;
        ink[i] *= keep;
        if (ink[i] < 0.1) ink[i] = 0;
        else left = true;
      }
      draw();
      raf = left && shown ? requestAnimationFrame(frame) : 0;
    }

    function wake() {
      if (reduced || !shown) return draw();
      if (raf) return;
      prev = performance.now();
      raf = requestAnimationFrame(frame);
    }

    const ro = new ResizeObserver(layout);
    ro.observe(box);
    const io = new IntersectionObserver(([e]) => {
      shown = e.isIntersecting;
      if (shown && ink.some((v) => v > 0)) wake();
    });
    io.observe(box);

    card.addEventListener("pointermove", move);
    card.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerleave", leave);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  /* the canvas, square-cornered, above the caption rather than under it */
  .thumb {
    position: absolute;
    inset: 0 0 84px;
    overflow: hidden;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }

</style>
