<script lang="ts">
  // Warp SVG Online!'s card: a tiny Warp SVG, drawn as the tool draws it in
  // its dark theme. The tool's own demo lettering sits on a 3×3 grid of
  // handles and bends with it. Hover the card and the grid springs from one
  // warp to the next, as if someone were trying shapes; off the card it
  // springs back to its resting shape, a crumpled box with straight sides,
  // and stays still.
  //
  // The surface runs straight from handle to handle along each row, and
  // then straight down through those, so its edges are cornered at every
  // handle, at rest and while it tries the warps. The lettering is drawn once to a texture and
  // laid on a fine mesh that the surface moves, with WebGL. Nothing shows
  // until that's running (and without WebGL, or with reduced motion, the
  // card stays empty).
  const DEMO = "/assets/pets/warp-svg/demo.svg"; // the tool's demo, 390×275
  const MARGIN = 8; // px kept clear round the grid, so the handles stay in the box
  const ASPECT = [1.1, 1.8]; // the grid takes the box's shape, but no squarer or wider than this
  const MESH = [44, 36]; // points across and down the lettering's mesh
  const SPILL = 48; // px the canvas reaches past the box, for warps that bulge out
  const HOLD = 1.15; // seconds on each warp, hovered
  const STIFF = 0.075; // how hard a handle springs toward its spot, a frame
  const DAMP = 0.8; // how much of its speed it keeps (less is calmer)
  const SETTLED = 0.02; // px a frame below which a handle counts as still

  type Grid = [number, number][]; // 9 handles, rows top to bottom, as shares of the grid's frame

  // at rest: a crumpled box, the top and sides kinked inwards, the bottom
  // sagging a little
  const REST: Grid = [
    [0, 0], [0.574, 0.073], [1, 0],
    [0.052, 0.399], [0.52, 0.44], [0.94, 0.485],
    [0, 0.967], [0.473, 1], [1, 0.967],
  ];
  // the shapes it tries, hovered: lopsided, as a hand pulling handles
  // about would leave them, no two sides alike
  const WARPS: Grid[] = [
    // swollen low on the left, dropped at the right
    [[0.04, 0.1], [0.46, -0.06], [0.97, 0.04], [-0.06, 0.55], [0.44, 0.42], [0.9, 0.5], [0.08, 0.96], [0.55, 1.06], [1.04, 0.86]],
    // wrung: the top lifted to the right, the bottom sagging to the left
    [[0.1, 0.22], [0.62, 0.08], [1.02, -0.04], [0, 0.58], [0.52, 0.5], [0.96, 0.38], [-0.04, 1.02], [0.4, 0.92], [0.86, 0.8]],
    // flared at the left, squeezed at the right
    [[-0.05, -0.05], [0.5, 0.12], [0.9, 0.22], [0.06, 0.5], [0.5, 0.52], [0.82, 0.5], [-0.03, 1.05], [0.48, 0.86], [0.94, 0.74]],
    // rippled, one way along the top and the other along the bottom
    [[0.02, 0.14], [0.4, -0.04], [0.98, 0.2], [0.04, 0.6], [0.58, 0.36], [1, 0.62], [0, 0.98], [0.42, 0.82], [0.96, 1.04]],
    // crumpled, its middle pushed down and to the left
    [[0.12, 0.04], [0.58, 0.16], [0.94, 0], [0.02, 0.42], [0.42, 0.6], [0.98, 0.46], [0.1, 0.92], [0.62, 1.02], [0.9, 0.86]],
  ];

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let outline = $state("");
  let middle = $state(""); // the dashed middle row and column
  let dots: [number, number][] = $state([]);

  const VERTEX = `
    attribute vec2 a_pos; // canvas px
    attribute vec2 a_uv;
    uniform vec2 u_view;
    varying vec2 v_uv;
    void main() {
      v_uv = a_uv;
      gl_Position = vec4(a_pos.x / u_view.x * 2.0 - 1.0, 1.0 - a_pos.y / u_view.y * 2.0, 0.0, 1.0);
    }`;

  const FRAGMENT = `
    precision highp float;
    uniform sampler2D u_tex;
    varying vec2 v_uv;
    void main() {
      gl_FragColor = texture2D(u_tex, v_uv);
    }`;

  type P = [number, number];
  // a point along the line through three points, t from 0 to 1: straight
  // from point to point, cornered at the middle one
  const along = (a: P, b: P, c: P, t: number): P => {
    const f = Math.min(Math.max(t, 0), 1) * 2;
    const [p, q, s] = f < 1 ? [a, b, f] : [b, c, f - 1];
    return [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
  };
  // a point on the surface through the nine handles
  const surface = (g: P[], u: number, v: number) =>
    along(along(g[0], g[1], g[2], u), along(g[3], g[4], g[5], u), along(g[6], g[7], g[8], u), v);

  // an octagon, the tool's handle
  const OCTAGON = "M-7 2.9V-2.9L-2.9 -7H2.9L7 -2.9V2.9L2.9 7H-2.9Z";

  $effect(() => {
    if (!box || !canvas) return;
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const host = box;
    const el = canvas;
    const card = (host.closest("a") as HTMLElement | null) ?? host;
    const gl = el.getContext("webgl", { premultipliedAlpha: true, antialias: true, depth: false });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "");
      return s;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "");
    gl.useProgram(program);
    const uView = gl.getUniformLocation(program, "u_view");
    const aPos = gl.getAttribLocation(program, "a_pos");
    const aUv = gl.getAttribLocation(program, "a_uv");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // the mesh: where each point lies on the lettering never changes
    const [nx, ny] = MESH;
    const uv = new Float32Array(nx * ny * 2);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        uv[(j * nx + i) * 2] = i / (nx - 1);
        uv[(j * nx + i) * 2 + 1] = j / (ny - 1);
      }
    const index = new Uint16Array((nx - 1) * (ny - 1) * 6);
    let n = 0;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        index.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], n);
        n += 6;
      }
    const pos = new Float32Array(nx * ny * 2);
    const posBuffer = gl.createBuffer();
    const uvBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    const texture = gl.createTexture();

    // sizes, in px: the box, the grid's frame in it, and the canvas round it
    let W = 1;
    let H = 1;
    let frame = { x: 0, y: 0, w: 1, h: 1 };
    const measure = () => {
      const r = host.getBoundingClientRect();
      W = r.width;
      H = r.height;
      const iw = W - MARGIN * 2;
      const ih = H - MARGIN * 2;
      const a = Math.min(Math.max(iw / ih, ASPECT[0]), ASPECT[1]);
      const w = Math.min(iw, ih * a);
      const h = w / a;
      frame = { x: (W - w) / 2, y: (H - h) / 2, w, h };
      const dpr = Math.min(devicePixelRatio || 1, 2);
      el.width = Math.round((W + SPILL * 2) * dpr);
      el.height = Math.round((H + SPILL * 2) * dpr);
      gl.viewport(0, 0, el.width, el.height);
    };

    // the handles, in px from the frame's corner: where they are, and how fast they go
    let at: P[] = [];
    const speed: P[] = REST.map(() => [0, 0]);
    let since = -1; // when the hover began, in seconds; -1 off the card
    const on = (u: number, v: number) => surface(at, u, v);
    let hovering = false;

    function draw() {
      const ox = frame.x + SPILL;
      const oy = frame.y + SPILL;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const [x, y] = on(i / (nx - 1), j / (ny - 1));
          pos[(j * nx + i) * 2] = x + ox;
          pos[(j * nx + i) * 2 + 1] = y + oy;
        }
      gl!.clearColor(0, 0, 0, 0);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.uniform2f(uView, W + SPILL * 2, H + SPILL * 2);
      gl!.bindBuffer(gl!.ARRAY_BUFFER, posBuffer);
      gl!.bufferData(gl!.ARRAY_BUFFER, pos, gl!.DYNAMIC_DRAW);
      gl!.enableVertexAttribArray(aPos);
      gl!.vertexAttribPointer(aPos, 2, gl!.FLOAT, false, 0, 0);
      gl!.drawElements(gl!.TRIANGLES, index.length, gl!.UNSIGNED_SHORT, 0);

      // the outline round the edge, the dashed middle lines, and the handles
      const S = 24;
      const line = (f: (t: number) => P) =>
        Array.from({ length: S + 1 }, (_, k) => {
          const [x, y] = f(k / S);
          return `${(x + ox).toFixed(1)} ${(y + oy).toFixed(1)}`;
        }).join("L");
      outline =
        "M" +
        [
          line((t) => on(t, 0)),
          line((t) => on(1, t)),
          line((t) => on(1 - t, 1)),
          line((t) => on(0, 1 - t)),
        ].join("L") +
        "Z";
      middle = "M" + line((t) => on(t, 0.5)) + "M" + line((t) => on(0.5, t));
      dots = at.map(([x, y]) => [x + ox, y + oy]);
    }

    let raf = 0;
    const tick = (now: number) => {
      const t = now / 1000;
      // the warp showing: the next one every HOLD seconds of hovering
      if (hovering && since < 0) since = t;
      if (!hovering) since = -1;
      const spots = since < 0 ? REST : WARPS[Math.floor((t - since) / HOLD) % WARPS.length];
      const goal = spots.map(([x, y]): P => [x * frame.w, y * frame.h]);
      if (!at.length) at = goal;
      let moving = hovering;
      at = at.map(([x, y], k) => {
        // a spring, a touch stiffer for some handles, so they land in a ripple
        const kick = STIFF * (0.8 + 0.4 * ((k * 0.37) % 1));
        const v = speed[k];
        v[0] = (v[0] + (goal[k][0] - x) * kick) * DAMP;
        v[1] = (v[1] + (goal[k][1] - y) * kick) * DAMP;
        if (Math.hypot(v[0], v[1], goal[k][0] - x, goal[k][1] - y) > SETTLED) moving = true;
        return [x + v[0], y + v[1]];
      });
      draw();
      // back at rest and off the card: nothing to draw until the next hover
      raf = moving ? requestAnimationFrame(tick) : 0;
    };
    // only while it's on screen
    const start = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    let seen = false; // on screen
    const onEnter = () => {
      hovering = true;
      if (seen) start();
    };
    const onLeave = () => {
      hovering = false;
      if (seen) start();
    };

    let io: IntersectionObserver | undefined;
    let ro: ResizeObserver | undefined;
    let cancelled = false;
    // the demo, drawn sharp enough for the card at twice its size
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const c = document.createElement("canvas");
      c.width = 1170;
      c.height = 825;
      c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      measure();
      ro = new ResizeObserver(() => {
        measure();
        if (seen) start();
      });
      ro.observe(host);
      io = new IntersectionObserver(([e]) => {
        seen = e.isIntersecting;
        if (seen) start();
        else stop();
      });
      io.observe(host);
    };
    image.src = DEMO;

    card.addEventListener("pointerenter", onEnter);
    card.addEventListener("pointerleave", onLeave);
    return () => {
      cancelled = true;
      stop();
      ro?.disconnect();
      io?.disconnect();
      card.removeEventListener("pointerenter", onEnter);
      card.removeEventListener("pointerleave", onLeave);
      gl.deleteBuffer(posBuffer);
      gl.deleteBuffer(uvBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <canvas bind:this={canvas} style:inset="-{SPILL}px"></canvas>
  <svg class="envelope" style:inset="-{SPILL}px">
    <path class="middle" d={middle} />
    <path class="outline" d={outline} />
    {#each dots as [x, y], k (k)}
      <g transform="translate({x} {y})">
        <path class="handle" d={OCTAGON} />
        <path class="cross" d="M-3 -3L3 3M3 -3L-3 3" />
      </g>
    {/each}
  </svg>
</div>

<style>
  /* in the same box as the covers beside it, Patchtab's frame */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
  }

  canvas,
  .envelope {
    position: absolute;
    width: calc(100% + 96px);
    height: calc(100% + 96px);
    pointer-events: none;
  }

  .envelope {
    overflow: visible;
  }

  /* the tool's dark theme */
  .outline,
  .middle {
    fill: none;
    stroke-width: 1;
  }

  .outline {
    stroke: rgba(255, 255, 255, 0.4);
  }

  .middle {
    stroke: rgba(255, 255, 255, 0.2);
    stroke-dasharray: 4 4;
  }

  .handle {
    fill: #222;
    stroke: #fff;
    stroke-width: 1.5;
  }

  .cross {
    fill: none;
    stroke: #fff;
    stroke-width: 1.5;
  }
</style>
