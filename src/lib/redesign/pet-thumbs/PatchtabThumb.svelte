<script lang="ts">
  // Patchtab's card: a new tab laid out as panels, one tall on the left and
  // two stacked on the right, each showing sites (pictures from the design,
  // Figma pl-website-26, node 57:956). The panels are stuck on like stickers, and the mouse drags them
  // like cloth: a point trails behind the cursor, and the sheet round it is
  // pulled after the cursor and lifted off the frame, smoothly, the pull
  // in a ridge pinched up at the cursor, so whatever's near is dragged
  // along with it, across panels too. Where the sheet has come away its
  // shadow falls softly on the frame. While the mouse is on the card the cloth stays
  // pulled up, even held still; off it, the sheet settles back down.
  //
  // Drawn with WebGL: each panel's soft shadow, then the panel over it
  // as a fine grid moved by the pull, lit by its slope from the top left as
  // in the extension. The plain CSS panels underneath stand in until it's
  // running (or for good, without WebGL or with reduced motion).
  const CELL = 4; // px between grid points
  const RADIUS = 18; // the panels' corner radius, px
  // The pull lifts the cloth in a ridge from the trailing point to the
  // cursor, peaking at the cursor and falling away in straight slopes to
  // either side, as fabric does when it's pinched and pulled
  const WIDTH = 120; // px to either side of the ridge the pull reaches
  const MOST = 55; // px the pull can be at most (so the sheet never folds over)
  const HOLD = 28; // px it never drops below while the mouse is on the card
  const TRAIL = 0.07; // share of the way the trailing point catches up a frame
  const LIFT = 0.55; // px the ridge rises for every px it's pulled
  // the pulled sheet's shadow on the frame: how dark, how soft at least,
  // softer the higher the sheet, and how far it's cast away from the light
  const DROP = 0.42;
  const DROP_SOFT = 6;
  const DROP_BLUR = 1.1; // px softer for every px of height
  const DROP_CAST = 0.7; // px it's cast for every px of height
  const LIGHT = (() => {
    // from the top left, toward the page, as in the extension
    const l = [-0.35, -0.55, 0.76];
    const n = Math.hypot(...l);
    return l.map((c) => c / n);
  })();
  // the raised sheet's shadow on lower parts: how dark, and how far it falls
  // (a point is in shadow when the sheet this far toward the light is higher)
  const SHADOW = 0.3;
  const SHADOW_FALL = 16;
  const SHADOW_X = (LIGHT[0] / Math.hypot(LIGHT[0], LIGHT[1])) * SHADOW_FALL;
  const SHADOW_Y = (LIGHT[1] / Math.hypot(LIGHT[0], LIGHT[1])) * SHADOW_FALL;
  const SPILL = 60; // px the canvas reaches past the tab, for a sheet pulled out of it

  // each panel's picture, filling it as `object-fit: cover` would
  const PICTURES = ["left", "top", "bottom"].map((n) => `/assets/pets/patchtab/${n}.webp`);

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let live = $state(false);

  const VERTEX = `
    attribute vec2 a_pos; // where it's drawn, canvas px
    attribute vec2 a_uv; // where it lies on the panel, 0..1
    attribute float a_light;
    uniform vec2 u_view;
    uniform vec2 u_size;
    varying vec2 v_p;
    varying float v_light;
    void main() {
      v_p = a_uv * u_size;
      v_light = a_light;
      gl_Position = vec4(a_pos.x / u_view.x * 2.0 - 1.0, 1.0 - a_pos.y / u_view.y * 2.0, 0.0, 1.0);
    }`;

  const FRAGMENT = `
    precision highp float;
    uniform vec2 u_size;
    uniform float u_radius;
    uniform sampler2D u_tex;
    uniform vec2 u_image; // the picture's size, px
    uniform float u_bare; // 1 for the shadow, when v_light is the sheet's height
    varying vec2 v_p;
    varying float v_light;
    void main() {
      vec2 half_ = u_size * 0.5;
      vec2 c = abs(v_p - half_) - (half_ - u_radius);
      float d = length(max(c, 0.0)) + min(max(c.x, c.y), 0.0) - u_radius;
      float alpha = clamp(0.5 - d, 0.0, 1.0);
      if (u_bare > 0.5) {
        float soft = ${DROP_SOFT.toFixed(1)} + v_light * ${DROP_BLUR.toFixed(2)};
        // fading out by the sheet's edge, as the mesh ends there
        float a = (1.0 - smoothstep(-soft * 2.0, 0.0, d)) * ${DROP.toFixed(2)};
        gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        return;
      }
      // the picture covering the panel, centred
      float fit = max(u_size.x / u_image.x, u_size.y / u_image.y);
      vec4 tex = texture2D(u_tex, (v_p - half_) / (u_image * fit) + 0.5);
      // slopes toward the light brighten, the others darken (colours here
      // are premultiplied by the picture's own alpha)
      vec3 col = v_light > 0.0 ? mix(tex.rgb, vec3(tex.a), v_light * 0.6) : tex.rgb * (1.0 + v_light);
      gl_FragColor = vec4(col, tex.a) * alpha;
    }`;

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
    const u = (n: string) => gl.getUniformLocation(program, n);
    const U = {
      view: u("u_view"),
      size: u("u_size"),
      radius: u("u_radius"),
      image: u("u_image"),
      bare: u("u_bare"),
    };
    const [LX, LY, LZ] = LIGHT;
    gl.uniform1f(U.radius, RADIUS);
    const A = {
      pos: gl.getAttribLocation(program, "a_pos"),
      uv: gl.getAttribLocation(program, "a_uv"),
      light: gl.getAttribLocation(program, "a_light"),
    };
    const buffers = {
      pos: gl.createBuffer(),
      uv: gl.createBuffer(),
      light: gl.createBuffer(),
      index: gl.createBuffer(),
    };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // each panel: its place, its grid, and what's drawn (where it lies, and
    // where it's pulled to, with its height and light)
    type Panel = {
      x: number;
      y: number;
      w: number;
      h: number;
      nx: number;
      ny: number;
      uv: Float32Array;
      rest: Float32Array;
      pos: Float32Array;
      z: Float32Array;
      light: Float32Array;
      shade: Float32Array;
      index: Uint16Array;
      pulled: number;
    };
    let panels: Panel[] = [];
    let view = [1, 1];

    function build(x: number, y: number, w: number, h: number): Panel {
      const nx = Math.max(4, Math.min(80, Math.round(w / CELL) + 1));
      const ny = Math.max(4, Math.min(80, Math.round(h / CELL) + 1));
      const n = nx * ny;
      const uv = new Float32Array(n * 2);
      const rest = new Float32Array(n * 2);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = (j * nx + i) * 2;
          uv[k] = i / (nx - 1);
          uv[k + 1] = j / (ny - 1);
          rest[k] = x + uv[k] * w;
          rest[k + 1] = y + uv[k + 1] * h;
        }
      const index: number[] = [];
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const a = j * nx + i;
          index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
        }
      return {
        x,
        y,
        w,
        h,
        nx,
        ny,
        uv,
        rest,
        pos: rest.slice(),
        z: new Float32Array(n),
        light: new Float32Array(n),
        shade: new Float32Array(n * 2),
        index: new Uint16Array(index),
        pulled: 0,
      };
    }

    function measure() {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      view = [r.width, r.height];
      el.width = Math.round(r.width * dpr);
      el.height = Math.round(r.height * dpr);
      gl!.viewport(0, 0, el.width, el.height);
      panels = [...host.querySelectorAll<HTMLElement>(".pane")].map((p) => {
        const b = p.getBoundingClientRect();
        return build(b.left - r.left, b.top - r.top, b.width, b.height);
      });
    }

    // the cursor, and the point trailing it that the sheet is pulled from
    let pointer: [number, number] | null = null;
    let from: [number, number] = [0, 0];
    let heading: [number, number] | null = null;

    // the sheet pulled: each point near `from` moves by the pull (from
    // there to the cursor) as much as it's near, and rises with it
    // how much of the pull a point gets: by its distance from the ridge
    // (the line from the trailing point to the cursor), falling away in a
    // straight slope, and more toward the cursor's end
    const share = (x: number, y: number, px: number, py: number) => {
      const len2 = px * px + py * py;
      const t = len2 > 0 ? Math.min(Math.max(((x - from[0]) * px + (y - from[1]) * py) / len2, 0), 1) : 0;
      const d = Math.hypot(x - from[0] - px * t, y - from[1] - py * t);
      return d < WIDTH ? (1 - d / WIDTH) * (0.35 + 0.65 * t) : 0;
    };

    function shape(p: Panel, px: number, py: number) {
      const { nx, ny, rest } = p;
      const pull = Math.hypot(px, py);
      p.pulled = 0;
      for (let k = 0; k < nx * ny; k++) {
        const f = pull > 0.01 ? share(rest[k * 2], rest[k * 2 + 1], px, py) : 0;
        p.pos[k * 2] = rest[k * 2] + px * f;
        p.pos[k * 2 + 1] = rest[k * 2 + 1] + py * f;
        p.z[k] = pull * f * LIFT;
        p.pulled = Math.max(p.pulled, f * pull);
      }
      // the light, from the slope of the sheet's height across its grid, and
      // the shadow of what's raised toward the light falling on lower parts
      const cx = p.w / (nx - 1);
      const cy = p.h / (ny - 1);
      const height = (x: number, y: number) => (pull > 0.01 ? pull * LIFT * share(x, y, px, py) : 0);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          const zx = ((i < nx - 1 ? p.z[k + 1] : p.z[k]) - (i > 0 ? p.z[k - 1] : p.z[k])) / (2 * cx);
          const zy = ((j < ny - 1 ? p.z[k + nx] : p.z[k]) - (j > 0 ? p.z[k - nx] : p.z[k])) / (2 * cy);
          const lit = (-zx * LX - zy * LY + LZ) / Math.hypot(zx, zy, 1) - LZ;
          const over = height(rest[k * 2] + SHADOW_X, rest[k * 2 + 1] + SHADOW_Y) - p.z[k];
          p.light[k] = lit - Math.min(Math.max(over / 10, 0), 1) * SHADOW;
          // and the sheet's own shadow, cast away from the light
          p.shade[k * 2] = p.pos[k * 2] - (LX / LZ) * p.z[k] * DROP_CAST;
          p.shade[k * 2 + 1] = p.pos[k * 2 + 1] - (LY / LZ) * p.z[k] * DROP_CAST;
        }
    }

    const upload = (buffer: WebGLBuffer | null, loc: number, size: number, data: Float32Array) => {
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
      gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.DYNAMIC_DRAW);
      gl!.enableVertexAttribArray(loc);
      gl!.vertexAttribPointer(loc, size, gl!.FLOAT, false, 0, 0);
    };

    function sheet(p: Panel, i: number, bare: boolean) {
      const pic = pictures[i];
      gl!.uniform2f(U.size, p.w, p.h);
      gl!.uniform1f(U.bare, bare ? 1 : 0);
      gl!.bindTexture(gl!.TEXTURE_2D, pic.texture);
      gl!.uniform2f(U.image, pic.w, pic.h);
      upload(buffers.pos, A.pos, 2, bare ? p.shade : p.pos);
      upload(buffers.uv, A.uv, 2, p.uv);
      upload(buffers.light, A.light, 1, bare ? p.z : p.light);
      gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, buffers.index);
      gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, p.index, gl!.DYNAMIC_DRAW);
      gl!.drawElements(gl!.TRIANGLES, p.index.length, gl!.UNSIGNED_SHORT, 0);
    }

    let px = 0;
    let py = 0;
    let loaded = false;
    function draw() {
      if (!loaded) return;
      gl!.clearColor(0, 0, 0, 0);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      gl!.uniform2f(U.view, view[0], view[1]);
      panels.forEach((p) => shape(p, px, py));
      // the shadows, then the sheets, the one pulled furthest on top
      panels.forEach((p, i) => p.pulled > 0.3 && sheet(p, i, true));
      panels
        .map((p, i) => [p, i] as const)
        .sort((a, b) => a[0].pulled - b[0].pulled)
        .forEach(([p, i]) => sheet(p, i, false));
    }

    // frames while the trailing point is catching up
    let raf = 0;
    // the trailing point catches up, but while the mouse is on the card it
    // stops short, HOLD behind the cursor the way it last went, so the
    // cloth stays pulled up; off the card, it lets go
    function frame() {
      let still = false;
      if (pointer) {
        const was = from;
        from = [from[0] + (pointer[0] - from[0]) * TRAIL, from[1] + (pointer[1] - from[1]) * TRAIL];
        const dx = pointer[0] - from[0];
        const dy = pointer[1] - from[1];
        const m = Math.hypot(dx, dy);
        if (m > MOST) from = [pointer[0] - (dx / m) * MOST, pointer[1] - (dy / m) * MOST];
        else if (heading && m < HOLD) {
          const hx = pointer[0] - heading[0] * HOLD;
          const hy = pointer[1] - heading[1] * HOLD;
          from = [from[0] + (hx - from[0]) * 0.2, from[1] + (hy - from[1]) * 0.2];
        }
        px = pointer[0] - from[0];
        py = pointer[1] - from[1];
        still = Math.hypot(from[0] - was[0], from[1] - was[1]) < 0.01;
      } else {
        px *= 1 - TRAIL * 2;
        py *= 1 - TRAIL * 2;
        if (Math.hypot(px, py) < 0.05) {
          px = py = 0;
          still = true;
        }
      }
      draw();
      raf = still ? 0 : requestAnimationFrame(frame);
    }
    const run = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const at: [number, number] = [e.clientX - r.left, e.clientY - r.top];
      // coming onto the card, the pull starts where the cursor is
      if (!pointer && Math.hypot(px, py) < 0.5) {
        from = at;
        heading = null;
      }
      // which way it's going, steadied
      if (pointer) {
        const mx = at[0] - pointer[0];
        const my = at[1] - pointer[1];
        const m = Math.hypot(mx, my);
        if (m > 0.5) {
          const hx = (heading?.[0] ?? 0) * 0.6 + (mx / m) * 0.4;
          const hy = (heading?.[1] ?? 0) * 0.6 + (my / m) * 0.4;
          const n = Math.hypot(hx, hy) || 1;
          heading = [hx / n, hy / n];
        }
      }
      pointer = at;
      run();
    };
    const onLeave = () => {
      pointer = null;
      run();
    };

    // the pictures, as textures; the drawn panels take over once they're in
    let cancelled = false;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const pictures = PICTURES.map(() => ({ texture: gl.createTexture(), w: 1, h: 1 }));
    Promise.all(
      PICTURES.map(
        (src, i) =>
          new Promise<void>((done, fail) => {
            const img = new Image();
            img.onload = () => {
              if (cancelled) return;
              const pic = pictures[i];
              gl.bindTexture(gl.TEXTURE_2D, pic.texture);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              pic.w = img.naturalWidth;
              pic.h = img.naturalHeight;
              done();
            };
            img.onerror = fail;
            img.src = src;
          }),
      ),
    )
      .then(() => {
        if (cancelled) return;
        loaded = true;
        measure();
        draw();
        live = true;
      })
      .catch(() => {});
    const ro = new ResizeObserver(() => {
      measure();
      draw();
    });
    ro.observe(host);
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
      cancelled = true;
      Object.values(buffers).forEach((b) => gl.deleteBuffer(b));
      pictures.forEach((p) => gl.deleteTexture(p.texture));
      gl.deleteProgram(program);
      live = false;
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <div class="tab" class:live>
    {#each PICTURES as src, i (i)}
      <div class="pane p{i}">
        <img {src} alt="" loading="lazy" />
      </div>
    {/each}
  </div>
  <canvas bind:this={canvas} style:inset="-{SPILL}px"></canvas>
</div>

<style>
  /* the tab, standing in the card above its caption */
  .thumb {
    position: absolute;
    inset: 16px 14px 84px;
  }

  .tab {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 10px;
    height: 100%;
    box-sizing: border-box;
    padding: 10px;
    border-radius: 28px;
    background: #333;
  }

  /* the plain panels, until the drawn ones take over */
  .pane {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    border-radius: 18px;
  }

  .live .pane {
    visibility: hidden;
  }

  .p0 {
    grid-row: span 2;
  }

  .pane img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  canvas {
    position: absolute;
    width: calc(100% + 120px);
    height: calc(100% + 120px);
    pointer-events: none;
  }
</style>
