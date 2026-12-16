<script lang="ts">
  // Empty Rooms' card, live: a block of Silent Hill's main street from the
  // site, standing on the page as a diorama, drawn the way the first game drew
  // it. Low polygons, photo textures cut down to 128px and left unfiltered,
  // corners snapping to a coarse grid so the walls swim, a small picture
  // scaled up without smoothing. The block is cut clean at its near end and
  // its sides, like a cross-section, and its far end goes into fog the
  // page's own colour, so nothing frames it. It's seen from the middle of the
  // road, straight down the street, so the road, the fronts and the roofs all
  // run to one point. At rest it keeps still. With the mouse over the card
  // the street slides slowly through it (shopfronts, telephone poles, a wreck
  // at the kerb, smoke from a grate) while ash comes down, never ending, as
  // it repeats behind the fog, and the view looks about a little; when the
  // mouse leaves it slows to a stop.
  // Nothing shows until three.js has drawn it, then it fades in (without
  // WebGL the card stays empty); frames are drawn only while it's on screen.
  import type * as THREE_NS from "three";

  const TEX = "/assets/pets/empty-rooms/silenthill";
  const PIXELS = 300; // the picture's width in pixels, before it's scaled up
  const WALK = 0.7; // metres a second the street slides through the block
  const NEAR = 0; // the block's near cut, in metres down the street
  const FAR = -30; // and how far it runs before the fog has it
  const DEPTH = 4; // metres the buildings go back from the pavement
  // metres out from the middle of the road to the side cuts: just behind the
  // fronts, so the buildings are fronts only, like a stage set
  const WIDE = 7.3;
  // the view: level, from the middle of the road, straight down the street,
  // so everything runs to one point and the walls stand straight. Where the
  // camera stands is worked out from the card's shape (see layout): back so
  // far that the near cut's kerbs take FIT of the width, up so high that its
  // edge sits at BASE, with the picture shifted up so the point the street
  // runs to sits at LIFT (all as fractions of the half width or height)
  const FOV = 60; // degrees, top to bottom
  const FIT = 0.84;
  const BASE = 0.9;
  const LIFT = 0.18;
  const TURN = 0.12; // radians it turns with the mouse, at most
  const SHIFT = 1.4; // and metres it steps aside
  // the grey fog of the town, thickening down the street; and past it, at the
  // far end, the page's own colour, so the street goes into the page with no
  // line where the picture stops
  const HAZE = 0x77766f;
  const PAGE = 0x1e1e1e;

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

    function mount(T: typeof THREE_NS) {
      const renderer = new T.WebGLRenderer({
        alpha: true,
        canvas: el,
        antialias: false,
        powerPreference: "low-power",
      });
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.localClippingEnabled = true;

      const scene = new T.Scene();
      // fog by distance from the camera, set each frame from where the cuts
      // are (see draw): the page's colour, for the far end, and the grey haze
      // in front of it, worked into the materials below
      scene.fog = new T.Fog(PAGE, 50, 80);
      const haze = {
        uHaze: { value: new T.Color(HAZE) },
        uHazeRange: { value: new T.Vector2(30, 60) },
      };
      const camera = new T.PerspectiveCamera(FOV, 1, 0.5, 150);
      let back = 12;
      let eye = 9;

      // the block's cuts: everything outside them isn't drawn. Only the
      // ground is cut at the near end, to give the block its edge; what stands
      // on it comes on whole past the edge toward you and out of the picture,
      // rather than being sliced away as it arrives
      const clip = [
        new T.Plane(new T.Vector3(0, 0, 1), -FAR),
        new T.Plane(new T.Vector3(1, 0, 0), WIDE),
        new T.Plane(new T.Vector3(-1, 0, 0), WIDE),
      ];
      const ground = [new T.Plane(new T.Vector3(0, 0, -1), NEAR), ...clip];

      // the textures, 128px and unfiltered
      const load = new T.TextureLoader();
      const tex = (n: string) => {
        const t = load.load(`${TEX}/${n}.jpg`, () => seen && !raf && draw(0));
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.magFilter = t.minFilter = T.NearestFilter;
        t.generateMipmaps = false;
        t.colorSpace = T.SRGBColorSpace;
        return t;
      };
      const X = Object.fromEntries(
        "road sidewalk plaster brick concrete shutter grating iron".split(" ").map((n) => [n, tex(n)]),
      );

      // every surface snaps its corners to a coarse grid of the picture's
      // pixels, so the walls swim as you move
      const snap = { value: new T.Vector2(PIXELS / 2, PIXELS / 2) };
      const materials: THREE_NS.Material[] = [];
      const mat = (map: THREE_NS.Texture, color = 0xffffff, planes = clip) => {
        // both sides, so a building cut through shows its inside walls
        const m = new T.MeshLambertMaterial({ map, color, clippingPlanes: planes, side: T.DoubleSide });
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uSnap = snap;
          Object.assign(sh.uniforms, haze);
          // grey haze over everything, thicker further down the street, then
          // the page's colour over that at the far end
          sh.fragmentShader =
            "uniform vec3 uHaze;\nuniform vec2 uHazeRange;\n" +
            sh.fragmentShader.replace(
              "#include <fog_fragment>",
              `#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, .12 + .7 * smoothstep(uHazeRange.x, uHazeRange.y, vFogDepth));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
#endif`,
            );
          sh.vertexShader =
            "uniform vec2 uSnap;\n" +
            sh.vertexShader.replace(
              "#include <project_vertex>",
              "#include <project_vertex>\n  gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + .5) / uSnap * gl_Position.w;",
            );
        };
        materials.push(m);
        return m;
      };

      // a box whose texture keeps its scale, one repeat to every `unit` metres
      const block = (
        w: number,
        h: number,
        d: number,
        material: THREE_NS.Material | THREE_NS.Material[],
        x: number,
        y: number,
        z: number,
        unit = 3,
      ) => {
        const g = new T.BoxGeometry(w, h, d);
        const uv = g.attributes.uv;
        [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([a, b], f) => {
          for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * a) / unit, (uv.getY(i) * b) / unit);
        });
        const mesh = new T.Mesh(g, material);
        mesh.position.set(x, y, z);
        return mesh;
      };

      const M = {
        road: mat(X.road, 0xffffff, ground),
        walk: mat(X.sidewalk, 0xffffff, ground),
        walls: [mat(X.plaster), mat(X.brick), mat(X.concrete), mat(X.plaster, 0xc9c2b4)],
        roof: mat(X.concrete, 0x3a3935),
        shutter: mat(X.shutter, 0x9a9890),
        glass: mat(X.iron, 0x151618),
        sign: mat(X.concrete, 0x6e665a),
        pole: mat(X.concrete, 0x5e5044),
        car: [mat(X.iron, 0x5a2a24), mat(X.iron, 0x2c3a46), mat(X.iron, 0x8a8478)],
      };

      // one stretch of the street, laid out the same every time
      const L = 48;
      const RW = 4;
      const SW = 3;
      let seed = 3;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const strip = new T.Group();
      const road = new T.Mesh(new T.PlaneGeometry(RW * 2, L), M.road);
      road.rotation.x = -Math.PI / 2;
      road.position.z = -L / 2;
      const ruv = road.geometry.attributes.uv.array as Float32Array;
      ruv.forEach((v, i) => {
        if (i % 2) ruv[i] = (v * L) / 8;
      });
      strip.add(road);

      const fronts: { side: number; cz: number; w: number }[] = [];
      for (const side of [-1, 1]) {
        strip.add(block(SW, 0.15, L, M.walk, side * (RW + SW / 2), 0.075, -L / 2, 2.5));
        // the buildings along this side, with now and then a gap for an alley
        for (let z = 0; z > -L + 3; ) {
          if (rnd() < 0.2) {
            z -= 2 + rnd() * 3;
            continue;
          }
          // a narrow frontage, about as tall as its neighbours, so the roofs
          // make one line down to the far end
          const w = Math.min(4 + rnd() * 6, L + z);
          const h = 13.5 + rnd();
          const d = DEPTH;
          const cz = z - w / 2;
          const fx = side * (RW + SW);
          const wall = M.walls[Math.floor(rnd() * M.walls.length)];
          strip.add(block(w, h, d, [wall, wall, M.roof, M.roof, wall, wall], fx + (side * d) / 2, h / 2, cz));
          fronts.push({ side, cz, w });
          // a shopfront: a shutter pulled down or dark glass, a sign over it
          strip.add(block(0.2, 2.6, w - 1.2, rnd() < 0.5 ? M.shutter : M.glass, fx - side * 0.05, 1.45, cz, 2));
          if (rnd() < 0.6) strip.add(block(0.25, 0.7, w * 0.7, M.sign, fx - side * 0.1, 3.3, cz));
          // windows upstairs
          for (let y = 4.6; y < h - 1; y += 2.8)
            for (let k = -w / 2 + 1.3; k < w / 2 - 1; k += 2.3)
              strip.add(block(0.08, 1.3, 0.9, M.glass, fx - side * 0.02, y, cz + k, 1));
          z -= w;
        }
        // telephone poles along the kerb, wires sagging between them
        const top = 7.2;
        const pts: THREE_NS.Vector3[] = [];
        for (let z = -4; z > -L; z -= 12) {
          const px = side * (RW + 0.35);
          strip.add(block(0.22, 8, 0.22, M.pole, px, 4, z, 2));
          strip.add(block(1.8, 0.12, 0.12, M.pole, px, top, z, 2));
          pts.push(new T.Vector3(px, top, z));
        }
        const wire: THREE_NS.Vector3[] = [];
        for (let i = 0; i < pts.length - 1; i++)
          for (let k = 0; k < 8; k++) {
            const a = pts[i].clone().lerp(pts[i + 1], k / 8);
            const b = pts[i].clone().lerp(pts[i + 1], (k + 1) / 8);
            a.y -= Math.sin((Math.PI * k) / 8) * 0.6;
            b.y -= Math.sin((Math.PI * (k + 1)) / 8) * 0.6;
            wire.push(a, b);
          }
        strip.add(
          new T.LineSegments(
            new T.BufferGeometry().setFromPoints(wire),
            new T.LineBasicMaterial({ color: 0x0e0e0e, clippingPlanes: clip }),
          ),
        );
      }

      // a wreck left at the kerb
      const car = new T.Group();
      const cm = M.car[Math.floor(rnd() * M.car.length)];
      car.add(block(1.8, 0.75, 4.2, cm, 0, 0.6, 0, 2));
      car.add(block(1.6, 0.6, 2.2, cm, 0, 1.25, 0.3, 2));
      car.position.set(RW - 1.3, 0, -L * 0.55);
      car.rotation.y = 0.08;
      strip.add(car);

      // Welcome to Silent Hill, turned toward you as you come
      const sc = document.createElement("canvas");
      sc.width = 128;
      sc.height = 64;
      const sx = sc.getContext("2d")!;
      sx.fillStyle = "#b9b2a2";
      sx.fillRect(0, 0, 128, 64);
      sx.strokeStyle = sx.fillStyle = "#3d4a3a";
      sx.lineWidth = 4;
      sx.strokeRect(4, 4, 120, 56);
      sx.textAlign = "center";
      sx.font = "bold 13px ui-monospace, Menlo, monospace";
      sx.fillText("WELCOME TO", 64, 27);
      sx.font = "bold 17px ui-monospace, Menlo, monospace";
      sx.fillText("SILENT HILL", 64, 50);
      const st = new T.CanvasTexture(sc);
      st.magFilter = st.minFilter = T.NearestFilter;
      st.generateMipmaps = false;
      st.colorSpace = T.SRGBColorSpace;
      const sign = new T.Group();
      sign.position.set(-(RW + 0.9), 0, -8);
      sign.rotation.y = -0.6;
      const board = new T.Mesh(new T.BoxGeometry(0.08, 1.1, 2.2), mat(st));
      board.position.y = 2.3;
      sign.add(board);
      sign.add(
        block(0.1, 2.6, 0.1, M.pole, -0.1, 1.3, 0.9, 2),
        block(0.1, 2.6, 0.1, M.pole, -0.1, 1.3, -0.9, 2),
      );
      strip.add(sign);

      // the payphone on its post
      strip.add(
        block(0.1, 1.2, 0.1, M.pole, RW + 0.8, 0.6, -20, 2),
        block(0.35, 0.6, 0.5, mat(X.iron, 0x2e3a2c), RW + 0.8, 1.45, -20, 1),
      );

      // the grate the smoke comes up through
      const VENT = { x: -1.6, z: -14 };
      strip.add(block(1.2, 0.04, 0.8, mat(X.grating, 0x6a6660, ground), VENT.x, 0.02, VENT.z, 1));

      // a shop door, swinging on its hinge
      const shop = fronts
        .filter((f) => f.side > 0)
        .sort((a, b) => Math.abs(a.cz + L * 0.66) - Math.abs(b.cz + L * 0.66))[0];
      const door = new T.Group();
      door.name = "door";
      door.position.set(RW + SW - 0.12, 0, shop.cz + shop.w / 2 - 1.1);
      door.add(block(0.08, 2.1, 1, mat(X.shutter, 0x6a4c3a), 0, 1.05, -0.5, 1));
      strip.add(door);

      // the ash and the smoke, set up here so the smoke goes in the stretch
      // before it's repeated
      const rand = (a: number, b: number) => a + Math.random() * (b - a);
      const SN = 70;
      const smoke = new Float32Array(SN * 3);
      for (let i = 0; i < SN; i++) {
        smoke[i * 3] = rand(-0.5, 0.5);
        smoke[i * 3 + 1] = rand(0, 3);
        smoke[i * 3 + 2] = rand(-0.35, 0.35);
      }
      const sgeo = new T.BufferGeometry();
      sgeo.setAttribute("position", new T.BufferAttribute(smoke, 3));
      const smat = new T.PointsMaterial({
        color: 0xcfcdc6,
        size: 0.3,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        clippingPlanes: clip,
      });
      const puff = new T.Points(sgeo, smat);
      puff.position.set(VENT.x, 0, VENT.z);
      strip.add(puff);

      // three stretches end to end, sliding through the block together
      const street = new T.Group();
      for (const z of [L, 0, -L]) {
        const s = z ? strip.clone() : strip;
        s.position.z = z;
        street.add(s);
      }
      scene.add(street);
      const doors: THREE_NS.Object3D[] = [];
      scene.traverse((o) => {
        if (o.name === "door") doors.push(o);
      });

      // the light: flat and grey in the fog
      scene.add(new T.AmbientLight(0xffffff, 1.5), new T.HemisphereLight(0xd8d8dc, 0x403e3a, 1));

      // ash coming down over the block
      const ASH_TOP = 12;
      const N = 260;
      const ash = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        ash[i * 3] = rand(-WIDE, WIDE);
        ash[i * 3 + 1] = rand(0, ASH_TOP);
        ash[i * 3 + 2] = rand(FAR, NEAR);
      }
      const ag = new T.BufferGeometry();
      ag.setAttribute("position", new T.BufferAttribute(ash, 3));
      const am = new T.PointsMaterial({ color: 0xd8d6cf, size: 0.08, transparent: true, opacity: 0.7 });
      scene.add(new T.Points(ag, am));

      // a small picture, like the console's, scaled up without smoothing
      let w = 0;
      let h = 0;
      function layout() {
        const W = PIXELS;
        const H = Math.round((PIXELS * el.clientHeight) / (el.clientWidth || 1)) || 150;
        if (W === w && H === h) return;
        w = W;
        h = H;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
        const tv = Math.tan((FOV / 2) * (Math.PI / 180));
        back = (RW + SW) / (FIT * tv * camera.aspect);
        eye = (BASE + LIFT) * back * tv;
        camera.projectionMatrix.elements[9] = -LIFT;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        snap.value.set(W / 2, H / 2);
      }

      // the mouse over the card looks about a little; off it, it looks back
      const look = { x: 0, y: 0, tx: 0, ty: 0 };
      let over = false;
      let go = 0; // 0 still, 1 hovered: how fast it all runs
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        over = true;
        start();
        const r = host.getBoundingClientRect();
        if (!r.width || !r.height) return;
        look.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        look.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      };
      const onLeave = () => {
        over = false;
        look.tx = look.ty = 0;
      };
      card.addEventListener("pointermove", onMove);
      card.addEventListener("pointerleave", onLeave);

      let walked = 0;
      let sec = 0;
      function draw(dt: number) {
        layout();
        sec += dt;
        walked += dt * WALK;
        street.position.z = walked % L;
        look.x += (look.tx - look.x) * 0.08;
        look.y += (look.ty - look.y) * 0.08;
        // down the middle of the road, swaying a little
        camera.position.set(
          look.x * SHIFT + Math.sin(sec * 0.13) * 0.2,
          eye - look.y * 0.8 + Math.sin(sec * 0.11) * 0.1,
          NEAR + back,
        );
        camera.rotation.set(0, -look.x * TURN + Math.sin(sec * 0.17) * 0.015, 0);
        // the haze from the near cut on, the page's colour over the far third
        const dn = Math.hypot(camera.position.z - NEAR, camera.position.y - 3);
        const df = Math.hypot(camera.position.z - FAR, camera.position.y - 3);
        haze.uHazeRange.value.set(dn, dn + (df - dn) * 0.8);
        scene.fog!.near = dn + (df - dn) * 0.55;
        scene.fog!.far = df;

        // the ash comes down over the block
        const p = ag.attributes.position.array as Float32Array;
        for (let i = 0; i < N; i++) {
          p[i * 3 + 1] -= dt * 0.8 * (0.6 + (i % 7) * 0.1);
          p[i * 3] += Math.sin(sec * 0.7 + i) * 0.004;
          if (p[i * 3 + 1] < 0) p[i * 3 + 1] += ASH_TOP;
        }
        ag.attributes.position.needsUpdate = true;

        // the door swings a little in the wind; the smoke drifts up
        const swing = 0.15 + 0.12 * Math.sin(sec * 1.3);
        doors.forEach((o) => {
          o.rotation.y += (-swing - o.rotation.y) * 0.1;
        });
        const sp = sgeo.attributes.position.array as Float32Array;
        for (let i = 0; i < SN; i++) {
          sp[i * 3 + 1] += dt * (0.5 + (i % 3) * 0.2);
          sp[i * 3] += Math.sin(sec + i) * 0.003;
          if (sp[i * 3 + 1] > 3) {
            sp[i * 3 + 1] -= 3;
            sp[i * 3] = rand(-0.5, 0.5);
          }
        }
        sgeo.attributes.position.needsUpdate = true;

        renderer.render(scene, camera);
        ready = true;
      }

      // frames only while it's hovered (or settling after) and on screen;
      // otherwise a still frame, drawn again as the textures come in
      let raf = 0;
      let last = 0;
      let seen = false;
      function frame(t: number) {
        const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
        last = t;
        go += ((over ? 1 : 0) - go) * 0.06;
        draw(dt * go);
        const settled = !over && go < 0.003 && Math.abs(look.x) < 0.002 && Math.abs(look.y) < 0.002;
        raf = settled ? 0 : requestAnimationFrame(frame);
      }
      function start() {
        if (raf || !seen || reduced) return;
        last = 0;
        raf = requestAnimationFrame(frame);
      }
      const io = new IntersectionObserver(([e]) => {
        seen = e.isIntersecting;
        cancelAnimationFrame(raf);
        raf = 0;
        if (seen) draw(0);
        if (seen && over) start();
      });
      io.observe(host);
      const ro = new ResizeObserver(() => {
        if (seen && !raf) draw(0);
      });
      ro.observe(el);

      return () => {
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        card.removeEventListener("pointermove", onMove);
        card.removeEventListener("pointerleave", onLeave);
        scene.traverse((o) => (o as THREE_NS.Mesh).geometry?.dispose());
        materials.forEach((m) => m.dispose());
        Object.values(X).forEach((t) => t.dispose());
        st.dispose();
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
  /* the block, standing in the card above its caption */
  .thumb {
    position: absolute;
    inset: 0 0 84px;
  }

  canvas {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.6s ease-out;
  }

  canvas.ready {
    opacity: 1;
  }
</style>
