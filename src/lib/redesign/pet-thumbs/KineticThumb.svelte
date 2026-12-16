<script lang="ts">
  // Kinetic Type's card, live: a low-poly torus, wrapped in bands of "YOU
  // CAN DO IT" that run round the ring, dark on light and light on dark by
  // turns, tipped back so it lies wide across the card with its hole
  // showing. At rest it keeps still. The mouse over the card turns the ring
  // towards it, sets the bands running round it (each the other way to the
  // one before) and its surface rippling, soft as a blob, the text bending
  // with it, and swells it out where it points; when the mouse leaves it
  // slows and settles back, round again, and stops.
  // Nothing shows until three.js has drawn it, then it fades in (without
  // WebGL the card stays empty); frames are drawn only while it's on screen.
  import type * as THREE_NS from "three";

  const WORD = "YOU CAN DO IT ";
  const BANDS = 8; // bands round the tube: an even number, so they alternate all the way round
  const DARK = "#3b3b3b";
  const LIGHT = "#ececec";
  const SPEED = 120; // texture px a second the bands run at, hovered
  const RING = 1; // the ring's radius, to the middle of the tube
  const TUBE = 0.42; // the tube's radius
  const VIEW = 0.6; // radians it's tipped back from edge-on, at rest: wide, its hole showing
  const ROLL = -0.08; // radians it leans sideways, at rest
  const TURN = 0.45; // radians it turns towards the mouse, at most
  const EASE = 0.25; // seconds to cover most of the way (63%) to the mouse
  const RIPPLE = 0.1; // how far the surface ripples in and out, in ring radii
  const SWELL = 0.2; // how far it swells out towards the mouse, in tube radii

  let box: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let ready = $state(false);
  let near = $state(false);

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  $effect(() => {
    if (!box) return;
    const soon = new IntersectionObserver(([e]) => e.isIntersecting && (near = true), {
      rootMargin: "400px 0px",
    });
    soon.observe(box);
    return () => soon.disconnect();
  });

  $effect(() => {
    if (!near || !box || !canvas) return;
    const el = canvas;
    const host = box;
    const card = (host.closest("a") as HTMLElement | null) ?? host;
    let cancelled = false;
    let stop = () => {};

    import("three")
      .then((THREE) => {
        if (cancelled) return;
        stop = mount(THREE);
      })
      .catch((err) => console.warn("three.js couldn't start", err));

    function mount(THREE: typeof THREE_NS) {
      // the bands, drawn into a texture that wraps the torus: across, round
      // the ring; down, round the tube
      const tex = document.createElement("canvas");
      tex.width = 1024;
      tex.height = 512;
      const g = tex.getContext("2d")!;
      const bandH = tex.height / BANDS;
      g.font = `800 ${bandH * 0.86}px "Helvetica Neue", Arial, sans-serif`;
      // squeezed to fit a whole number of words round the ring, so it meets
      // itself at the seam
      const word = g.measureText(WORD).width;
      const repeats = Math.max(1, Math.round(tex.width / (word * 0.75)));
      const tile = tex.width / repeats;
      const squeeze = tile / word;
      const shift = new Array(BANDS).fill(0).map(() => Math.random() * tile);

      function paint() {
        g.textBaseline = "middle";
        g.textAlign = "left";
        for (let b = 0; b < BANDS; b++) {
          const y = b * bandH;
          const dark = b % 2 === 0;
          g.fillStyle = dark ? DARK : LIGHT;
          g.fillRect(0, y, tex.width, bandH);
          g.fillStyle = dark ? LIGHT : DARK;
          const off = ((shift[b] % tile) + tile) % tile;
          for (let x = off - tile; x < tex.width; x += tile) {
            g.save();
            g.translate(x, y + bandH * 0.54);
            g.scale(squeeze, 1);
            g.fillText(WORD, 0, 0);
            g.restore();
          }
        }
        texture.needsUpdate = true;
      }

      const texture = new THREE.CanvasTexture(tex);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      // no mipmaps: the uv, worked out per pixel, jumps at the seam, where a
      // mipmap would show as a line
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;

      const renderer = new THREE.WebGLRenderer({
        canvas: el,
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

      const scene = new THREE.Scene();
      // in px (see layout), so deep enough for a ring a few hundred px across
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
      camera.position.z = 2000;

      // soft light from the top left, so it reads as solid
      scene.add(new THREE.AmbientLight(0xffffff, 1.1));
      const key = new THREE.DirectionalLight(0xffffff, 2.4);
      key.position.set(-1, 1.2, 1.4);
      scene.add(key);

      // Low-poly only at its edge: few faces, so the outline is angular, but
      // lit smooth (its normals stay the round torus's), and the text laid on
      // from each pixel's place on the round torus, rather than stretched
      // across the faces, so it doesn't kink at their edges.
      const SEG_RING = 28;
      const SEG_TUBE = 10;
      const geometry = new THREE.TorusGeometry(RING, TUBE, SEG_TUBE, SEG_RING);
      const pos = geometry.getAttribute("position") as THREE_NS.BufferAttribute;
      const normal = geometry.getAttribute("normal") as THREE_NS.BufferAttribute;
      const rest = Float32Array.from(pos.array as Float32Array); // the round torus
      const restNormal = Float32Array.from(normal.array as Float32Array);
      geometry.setAttribute("rest", new THREE.BufferAttribute(rest, 3));
      const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 });
      material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nattribute vec3 rest;\nvarying vec3 vRest;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest;");
        // the torus's own uv, worked out per pixel (as TorusGeometry lays it:
        // across round the ring, in its xy plane; down round the tube)
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
          .replace(
            "#include <map_fragment>",
            `float ringAt = atan(vRest.y, vRest.x);
            float out_ = length(vRest.xy) - ${RING.toFixed(3)};
            float tubeAt = atan(vRest.z, out_);
            vec2 torusUv = vec2(fract(ringAt / (2.0 * PI)), fract(tubeAt / (2.0 * PI)));
            diffuseColor *= texture2D(map, torusUv);`,
          );
      };
      const torus = new THREE.Mesh(geometry, material);
      const toward = new THREE.Vector3();
      const q = new THREE.Quaternion();

      // the ripple: a few slow waves through the torus, crossing each other;
      // and the swell, a soft bump on the side facing the mouse. Both push
      // the surface out along its normal.
      function deform(t: number) {
        // the mouse's direction, in the torus's own (turning) space
        toward.set(at.x * 0.9, -at.y * 0.9, 1).normalize();
        torus.getWorldQuaternion(q).invert();
        toward.applyQuaternion(q);
        const swell = SWELL * at.fast;
        for (let i = 0; i < pos.count; i++) {
          const x = rest[i * 3];
          const y = rest[i * 3 + 1];
          const z = rest[i * 3 + 2];
          const nx = restNormal[i * 3];
          const ny = restNormal[i * 3 + 1];
          const nz = restNormal[i * 3 + 2];
          const wave =
            Math.sin(2.3 * x + 1.1 * t) +
            Math.sin(2.9 * y - 0.9 * t + 1.3) +
            Math.sin(2.5 * z + 0.7 * t + 2.1) +
            Math.sin(1.7 * (x + y - z) - 1.3 * t);
          const facing = nx * toward.x + ny * toward.y + nz * toward.z;
          const bump = swell * Math.exp((facing - 1) * 3);
          // round at rest: it ripples only with the mouse on the card
          const d = RIPPLE * at.fast * (wave / 4) + bump * TUBE;
          pos.setXYZ(i, x + nx * d, y + ny * d, z + nz * d);
        }
        pos.needsUpdate = true;
      }
      // the tilt and the turn towards the mouse go on this; the torus itself
      // keeps its own spin about its axis
      const holder = new THREE.Group();
      holder.add(torus);
      scene.add(holder);

      // the torus as large as the card allows above its caption: as seen,
      // its half width and half height at rest, in ring radii
      const HALF_W = RING + TUBE;
      const HALF_H = (RING + TUBE) * Math.sin(VIEW) + TUBE * Math.cos(VIEW);
      function layout() {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        const r = Math.min((w * 0.5) / HALF_W, ((h - 84) * 0.5) / HALF_H);
        const cy = (h - 84) / 2 + 4; // the centre, in px from the top
        // a camera in px, with the torus's centre at the origin
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = cy;
        camera.bottom = cy - h;
        camera.updateProjectionMatrix();
        // a little smaller than the room, for the ripple and the swell
        holder.scale.setScalar(r * 0.92);
        draw();
      }

      // where it's turned to, and where the mouse wants it
      const at = { x: 0, y: 0, fast: 0 };
      const want = { x: 0, y: 0, fast: 0 };
      function place() {
        // edge-on is a quarter turn back; tipped VIEW towards you from there
        holder.rotation.set(-Math.PI / 2 + VIEW - at.y * TURN, at.x * TURN, ROLL);
      }
      function draw() {
        place();
        renderer.render(scene, camera);
      }

      paint();
      deform(0);
      layout();
      ready = true;

      let raf = 0;
      let prev = 0;
      let seen = false;
      let time = 0; // the ripple's clock, which runs only while hovered
      function frame(now: number) {
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;
        const k = 1 - Math.exp(-dt / EASE);
        at.x += (want.x - at.x) * k;
        at.y += (want.y - at.y) * k;
        at.fast += (want.fast - at.fast) * k;
        for (let b = 0; b < BANDS; b++) shift[b] += (b % 2 ? -1 : 1) * SPEED * at.fast * dt;
        torus.rotation.z += dt * 0.12 * at.fast;
        time += dt * at.fast;
        paint();
        deform(time);
        draw();
        // settled, off the card: still until the mouse comes back
        const settled = !want.fast && at.fast < 0.003 && Math.abs(at.x) < 0.002 && Math.abs(at.y) < 0.002;
        raf = settled ? 0 : requestAnimationFrame(frame);
      }
      function run(on: boolean) {
        if (reduced) return;
        if (on && !raf && seen) {
          prev = performance.now();
          raf = requestAnimationFrame(frame);
        } else if (!on && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      }

      const io = new IntersectionObserver(([e]) => {
        seen = e.isIntersecting;
        run(seen && !!want.fast);
      });
      io.observe(host);
      const ro = new ResizeObserver(layout);
      ro.observe(host);

      function move(e: PointerEvent) {
        if (e.pointerType !== "mouse") return;
        const r = card.getBoundingClientRect();
        want.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        want.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
        want.fast = 1;
        run(true);
      }
      function leave() {
        want.x = 0;
        want.y = 0;
        want.fast = 0;
      }
      card.addEventListener("pointermove", move);
      card.addEventListener("pointerleave", leave);

      return () => {
        run(false);
        io.disconnect();
        ro.disconnect();
        card.removeEventListener("pointermove", move);
        card.removeEventListener("pointerleave", leave);
        geometry.dispose();
        material.dispose();
        texture.dispose();
        renderer.dispose();
      };
    }

    return () => {
      cancelled = true;
      stop();
    };
  });
</script>

<div class="thumb" bind:this={box} aria-hidden="true">
  <canvas bind:this={canvas} class:ready></canvas>
</div>

<style>
  .thumb {
    position: absolute;
    inset: 0;
  }

  canvas {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.4s ease-out;
  }

  canvas.ready {
    opacity: 1;
  }
</style>
