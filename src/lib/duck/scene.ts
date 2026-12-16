// The 3D duck head. Ported from duck-modeling/web/main.js; the look (materials,
// baked AO, lights, eyes, blink, quack) is unchanged. What differs for the site:
// it draws into a given canvas instead of the whole window, the eyes follow the
// cursor anywhere on the page, scroll-to-zoom is off so the page still scrolls,
// it stops rendering while off screen, and it can be torn down.
//
// Click the duck to quack. Drag to turn it a little.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { playQuack, preloadQuack, warmUpQuack } from "./quack";

const BASE = "/assets/duck/";

// ---------------------------------------------------------------------------
// shared GLSL
// ---------------------------------------------------------------------------
const NOISE_GLSL = /* glsl */ `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

const DIRECT_DIFFUSE =
  "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );";

type Uniform<T> = { value: T; missing?: boolean };
type Soft = { wrap: number; sss: [number, number, number]; rim?: number };

export interface DuckOptions {
  /** Called once the model is in the scene and has been drawn. */
  onReady?: () => void;
  /**
   * How far (CSS px) the canvas reaches past the box the head is framed in,
   * on every side, so turning and dragging it doesn't clip it.
   */
  overscan?: number;
  /** Head size in its box: 1 = the bounding sphere just fits; above 1 fills more of it. */
  zoom?: number;
  /** Which way the beak points at the start, as the viewer sees it. Default "left". */
  facing?: "left" | "right";
  /** Degrees the start view is turned away from straight-on. Default 34.5 (the original three-quarter view). */
  turn?: number;
  /** Called if the model can't be loaded (the page can keep a picture instead). */
  onError?: (err: unknown) => void;
}

/** Draws the duck into `canvas`. Returns a function that tears it all down. */
export function mountDuck(canvas: HTMLCanvasElement, opts: DuckOptions = {}): () => void {
  const deg = THREE.MathUtils.degToRad;
  const cleanups: (() => void)[] = [];
  const listen = (t: EventTarget, ev: string, fn: (e: any) => void, o?: AddEventListenerOptions) => {
    t.addEventListener(ev, fn, o);
    cleanups.push(() => t.removeEventListener(ev, fn, o));
  };

  // -------------------------------------------------------------------------
  // renderer / scene / camera
  // -------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.7;

  const camera = new THREE.PerspectiveCamera(28, canvas.clientWidth / canvas.clientHeight, 0.1, 500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false; // the wheel scrolls the page
  // Orbit limits feel like sand, not a wall (see softLimits).
  const ORBIT_SIDE = deg(48);
  const ORBIT_POLAR = [deg(45), deg(104)];
  const SAND_SIDE = deg(22);
  const SAND_ABOVE = deg(20);
  const SAND_BELOW = deg(14);
  let frontAz = 0;
  let prevRel: number | null = null;
  let prevPhi = 0;
  const orbitS = new THREE.Spherical();
  const orbitOff = new THREE.Vector3();
  const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  // -------------------------------------------------------------------------
  // baked ambient occlusion: multiplies every light, not only the environment
  // -------------------------------------------------------------------------
  const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  WHITE.needsUpdate = true;
  const textures: THREE.Texture[] = [WHITE];
  function loadAO(file: string): Uniform<THREE.Texture> {
    const u: Uniform<THREE.Texture> = { value: WHITE, missing: false };
    new THREE.TextureLoader().load(
      BASE + file,
      (t) => {
        t.flipY = false;
        u.value = t;
        textures.push(t);
      },
      undefined,
      () => {
        u.missing = true;
      }
    );
    return u;
  }
  const AO = {
    head: loadAO("duck_ao.png"),
    headOpen: loadAO("duck_ao_open.png"),
    eye: loadAO("eye_ao.png"),
    cap: loadAO("cap_ao.png")
  };
  const mouthOpen = { value: 0 };

  function withBakedAO<M extends THREE.Material>(
    m: M,
    tex: Uniform<THREE.Texture>,
    strength: number,
    key: string,
    soft: Soft | null = null,
    fill = 1,
    open: Uniform<THREE.Texture> | null = null
  ): M {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      sh.uniforms.uBakedAO = tex;
      sh.uniforms.uAOStrength = { value: strength };
      sh.uniforms.uFill = { value: fill };
      if (open) {
        sh.uniforms.uBakedAOOpen = open;
        sh.uniforms.uMouthOpen = mouthOpen;
      }
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
        varying vec2 vAoUv2;`)
        .replace("#include <uv_vertex>", `#include <uv_vertex>
        vAoUv2 = uv;`);
      if (soft) {
        sh.uniforms.uWrap = { value: soft.wrap };
        sh.uniforms.uSSS = { value: new THREE.Color(...soft.sss) };
        sh.uniforms.uRim = { value: soft.rim ?? 0 };
        const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
        if (!chunk.includes(DIRECT_DIFFUSE)) console.warn("soft skin: three.js light chunk changed, skipped");
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <lights_physical_pars_fragment>",
          "uniform float uWrap; uniform vec3 uSSS;\n" +
            chunk.replace(DIRECT_DIFFUSE, `
          float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + uWrap ) / ( 1.0 + uWrap ) );
          vec3 band = uSSS * max( wrapNL - dotNL, 0.0 );
          reflectedLight.directDiffuse += ( wrapNL + band ) * directLight.color * BRDF_Lambert( material.diffuseColor );`)
        );
      }
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
        varying vec2 vAoUv2; uniform sampler2D uBakedAO; uniform float uAOStrength, uFill;
        ${open ? "uniform sampler2D uBakedAOOpen; uniform float uMouthOpen;" : ""}
        ${soft ? "uniform float uRim;" : ""}`)
        .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        float aoTex = texture2D(uBakedAO, vAoUv2).r;
        ${open ? "aoTex = mix(aoTex, texture2D(uBakedAOOpen, vAoUv2).r, uMouthOpen);" : ""}
        float bakedAO = pow(aoTex, uAOStrength);
        reflectedLight.directDiffuse *= bakedAO;
        reflectedLight.indirectDiffuse *= bakedAO * uFill;
        reflectedLight.directSpecular *= mix(1.0, bakedAO, 0.7);
        reflectedLight.indirectSpecular *= bakedAO;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= mix(1.0, bakedAO, 0.7);
          clearcoatSpecularIndirect *= bakedAO;
        #endif
        ${soft ? `
        {
          vec3 rn = geometryNormal;
          float fres = pow(1.0 - saturate(dot(rn, geometryViewDir)), 6.0);
          float warm = smoothstep(0.0, 0.7, rn.x * 0.8 + rn.y * 0.6);
          float cool = smoothstep(0.05, -0.75, rn.y) * smoothstep(-0.4, 0.4, rn.x);
          vec3 rimCol = vec3(1.0, 0.78, 0.45) * warm + vec3(0.45, 0.62, 1.0) * cool * 0.55;
          reflectedLight.directDiffuse += uRim * fres * rimCol * (0.55 * diffuseColor.rgb + 0.45) * sqrt(bakedAO);
        }` : ""}`);
    };
    m.customProgramCacheKey = () => "bakedAO-" + key;
    return m;
  }

  // -------------------------------------------------------------------------
  // eye material: procedural iris drawn around a per-eye gaze vector
  // -------------------------------------------------------------------------
  const eyeUniforms = {
    uGaze0: { value: new THREE.Vector3(1, 0, 0) },
    uGaze1: { value: new THREE.Vector3(1, 0, 0) },
    uHL0: { value: new THREE.Vector3(1, 0, 0) },
    uHL1: { value: new THREE.Vector3(1, 0, 0) },
    uIris: { value: 0.66 },
    uPupil: { value: 0.4 },
    // when startled the top half of each eyeball stretches up (mesh space:
    // world up at rest) to fill the opened lids; the lower half, and the iris
    // at its middle, stay put
    uEyeC0: { value: new THREE.Vector3() },
    uEyeC1: { value: new THREE.Vector3() },
    uEyeUp: { value: new THREE.Vector3(0, 1, 0) },
    uEyeGrow: { value: 1 },
    uEyeOpen: { value: 0 } // 0..1, how startled: lifts the eye's baked AO
  };

  const EYE_GROW_ANCHOR = 0; // where the stretch starts: 0 = the eye's middle, 1 = its bottom

  function makeEyeMaterial() {
    const m = new THREE.MeshPhysicalMaterial({
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      emissive: 0xffffff
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, eyeUniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
        attribute float eyeSide; varying float vSide; varying vec2 vEyeUv;
        uniform vec3 uEyeC0, uEyeC1, uEyeUp; uniform float uEyeGrow;`)
        .replace("#include <uv_vertex>", `#include <uv_vertex>
        vEyeUv = uv; vSide = eyeSide;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 eyeC = eyeSide < 0.5 ? uEyeC0 : uEyeC1;
        transformed += uEyeUp * max(dot(transformed - eyeC, uEyeUp), 0.0) * (uEyeGrow - 1.0);`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
        varying float vSide; varying vec2 vEyeUv;
        uniform vec3 uGaze0, uGaze1, uHL0, uHL1; uniform float uIris, uPupil;
        ${NOISE_GLSL}
        vec3 irisRamp(float s) {
          vec3 c0 = vec3(0.045, 0.018, 0.006), c1 = vec3(0.055, 0.022, 0.007), c2 = vec3(0.250, 0.115, 0.032);
          vec3 c3 = vec3(0.200, 0.095, 0.030), c4 = vec3(0.045, 0.020, 0.006), c5 = vec3(0.035, 0.015, 0.005);
          vec3 c = mix(c0, c1, smoothstep(0.0, 0.45, s));
          c = mix(c, c2, clamp((s - 0.45) / 0.15, 0.0, 1.0));
          c = mix(c, c3, clamp((s - 0.60) / 0.20, 0.0, 1.0));
          c = mix(c, c4, clamp((s - 0.80) / 0.13, 0.0, 1.0));
          c = mix(c, c5, clamp((s - 0.93) / 0.07, 0.0, 1.0));
          return c;
        }`)
        .replace("#include <map_fragment>", `
        float lon = fract(vEyeUv.x) * 6.2831853 - 3.1415927;
        float lat = (0.5 - vEyeUv.y) * 3.1415927;
        vec3 db = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
        vec3 d = vec3(db.x, db.z, -db.y);
        vec3 g = vSide < 0.5 ? uGaze0 : uGaze1;
        float c = dot(d, g);
        float r = c > 0.0 ? sqrt(max(0.0, 1.0 - c * c)) : 10.0;
        float s = r / uIris;

        vec3 ax1 = normalize(cross(g, vec3(0.0, 1.0, 0.0)));
        vec3 ax2 = cross(ax1, g);
        float ang = atan(dot(d, ax2), dot(d, ax1));
        float n = fbm(vec3(cos(ang) * 8.0, sin(ang) * 8.0, s * 2.0));
        float streak = mix(0.65, 1.25, clamp((n - 0.3) / 0.4, 0.0, 1.0));

        vec3 col = vec3(0.84, 0.82, 0.80);
        col = mix(col, irisRamp(s) * streak, 1.0 - smoothstep(0.97, 1.0, s));
        col = mix(col, vec3(0.004, 0.003, 0.003), 1.0 - smoothstep(uPupil - 0.012, uPupil, r));

        vec3 hl = vSide < 0.5 ? uHL0 : uHL1;
        vec3 hside = hl - dot(hl, g) * g;
        vec3 hc = normalize(g + 0.34 * (length(hside) > 1e-4 ? normalize(hside) : vec3(0.0, 1.0, 0.0)));
        float eyeHL = 1.0 - smoothstep(0.11, 0.135, length(d - hc));
        col = mix(col, vec3(1.0), eyeHL);

        diffuseColor.rgb = col;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance *= eyeHL;`);
    };
    withBakedAO(m, AO.eye, 0.85, "eye");
    // The baked AO is darkest where the lids cover the eyeball. When a
    // surprise stretches the eyeball up, that band near the lower lid comes
    // into view, so it lightens as the eye opens.
    const baked = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      baked.call(m, sh, r);
      sh.uniforms.uEyeOpen = eyeUniforms.uEyeOpen;
      sh.fragmentShader = sh.fragmentShader
        .replace("uniform float uAOStrength, uFill;", "uniform float uAOStrength, uFill, uEyeOpen;")
        .replace("float bakedAO = pow(aoTex, uAOStrength);", `float bakedAO = pow(aoTex, uAOStrength);
        bakedAO = mix(bakedAO, max(bakedAO, 0.92), uEyeOpen);`);
    };
    return m;
  }

  // -------------------------------------------------------------------------
  // cap: teal with blue speckles, denser toward the back
  // -------------------------------------------------------------------------
  function makeCapMaterial() {
    const m = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#2fb8b4"),
      roughness: 0.48,
      specularIntensity: 0.7,
      clearcoat: 0.3,
      clearcoatRoughness: 0.3
    });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
        varying vec3 vCapPos;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        vCapPos = position;`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
        varying vec3 vCapPos; ${NOISE_GLSL}`)
        .replace("#include <map_fragment>", `#include <map_fragment>
        float back = smoothstep(0.9, -0.7, vCapPos.x) * 0.75 + smoothstep(0.3, 0.95, abs(vCapPos.z)) * 0.35;
        float patches = smoothstep(0.42, 0.62, fbm(vCapPos * 2.2));
        float density = clamp(back * 0.7 + patches * 0.45, 0.0, 1.0);
        float grain = fbm(vCapPos * 38.0);
        float speck = smoothstep(0.975 - density * 0.56, 0.995 - density * 0.56, grain);
        vec3 blue = vec3(0.030, 0.200, 0.620);
        vec3 deep = mix(diffuseColor.rgb, vec3(0.03, 0.26, 0.62), clamp(back * 0.95, 0.0, 1.0));
        diffuseColor.rgb = mix(deep, blue, speck);`);
    };
    return withBakedAO(m, AO.cap, 1.2, "cap", { wrap: 0.3, sss: [0.0, 0.25, 0.45], rim: 2.2 }, 0.35);
  }

  // -------------------------------------------------------------------------
  // state shared by the loader and the animation loop
  // -------------------------------------------------------------------------
  type Eye = {
    centre: THREE.Vector3;
    invRot: THREE.Quaternion;
    invScale: THREE.Vector3;
    mirrored: boolean;
    current: THREE.Vector3;
  };
  const blinkMorphs: { mesh: THREE.Mesh; full: number; half?: number }[] = [];
  const beakBones: { bone: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3; max: number }[] = [];
  let duckRoot: THREE.Object3D | null = null;
  const eyes: Eye[] = [];
  const target = new THREE.Vector3();
  const headForward = new THREE.Vector3();
  const IDENTITY = new THREE.Quaternion();
  const pivot = new THREE.Group(); // the head hangs from a "neck" so it can turn
  scene.add(pivot);

  const MOUTH_BONE = "Beak_Lower";
  let mouth: { bone: THREE.Object3D; rest: THREE.Quaternion; max: number } | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let quackAction: THREE.AnimationAction | null = null;
  // the clip's first key is a frame in: start past it, so the beak opens on
  // the click, with the sound (loudest ~60 ms in) and the eyes, recoil and hop
  let quackLead = 0;
  let quackStart = -1;
  let quacksLeft = 0;
  let quackSize = 1;
  let disposed = false;
  let readyPending = false;

  // Entrance: once loaded, the head spins in while growing to full size, about
  // its own centre. A group between the neck pivot and the model, so it doesn't
  // fight the head turning toward the cursor.
  const intro = new THREE.Group();
  pivot.add(intro);
  const INTRO_SPIN = Math.PI * 2; // one full turn
  const INTRO_SPIN_TIME = 1.3; // s
  const INTRO_GROW_TIME = 0.9; // s
  const introSkip =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let introReady = false; // shaders compiled: the clock can start
  let introStart = -1; // clock time of the entrance's first frame; -1 = not yet
  let introDone = false;
  let introLast = 0;
  // c = overshoot: goes a touch past the end, then settles back
  const easeOutBack = (p: number, c: number) =>
    1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
  let introScale = 0.001;
  let introYaw = 0;

  // A quack's reaction, on the same group: the head jerks back (nose up) and
  // squashes, then springs back past rest (nose down a touch, a little
  // stretch) and settles. Kicked by quack(); skipped with reduced motion.
  const RECOIL = { k: 200, c: 12, kick: 1.6 }; // spring; kick in rad/s, peaks ~5°
  const SQUASH = { k: 300, c: 12, kick: 1.6 }; // peaks at ~7% shorter
  let recoil = 0;
  let recoilV = 0;
  let squash = 0;
  let squashV = 0;
  const recoilAxis = new THREE.Vector3(0, 0, 1); // in the pivot's space; set from the eyes
  const _qRecoil = new THREE.Quaternion();
  const _Y = new THREE.Vector3(0, 1, 0);
  function updateReact(dt: number) {
    recoilV += (-RECOIL.k * recoil - RECOIL.c * recoilV) * dt;
    recoil += recoilV * dt;
    squashV += (-SQUASH.k * squash - SQUASH.c * squashV) * dt;
    squash += squashV * dt;
    // shorter and a little wider (or taller and narrower), keeping its bulk
    intro.scale.set(introScale * (1 + squash * 0.5), introScale * (1 - squash), introScale * (1 + squash * 0.5));
    // a negative turn about (up x forward) lifts the nose
    intro.quaternion.setFromAxisAngle(_Y, introYaw).premultiply(_qRecoil.setFromAxisAngle(recoilAxis, -recoil));
  }

  const GROW_OVERSHOOT = 1.5; // grows a bit past full size
  const SPIN_OVERSHOOT = 1.0; // spins ~30° past the front, then swings back

  // The cap has a life of its own: it hangs from a hinge where it sits on the
  // head and is pushed around by how the head turns. It jumps as the entrance
  // starts and falls straight back under gravity with a small bounce, and
  // lags a little behind the spin. Afterwards it still wobbles when the head
  // turns toward the cursor, and hops on every quack.
  // capBase sits at the hinge, turned so its up is the cap's own axis; capRig
  // spins, tips and lifts inside it
  const capBase = new THREE.Group();
  const capRig = new THREE.Group();
  let capRigged = false;
  let capLiftMax = 0; // model units, set from the cap's size
  // stiff, well-damped springs and small moves: a cap with some weight to it
  // the swing about the vertical is looser: it keeps going for a while after
  // the head stops (amplitude halves about every 0.35 s)
  const CAP_YAW = { k: 80, c: 4 }; // springs: stiffness, damping
  const CAP_TILT = { k: 160, c: 8 };
  const CAP_MAX_YAW = 0.25; // radians
  const CAP_FOLLOW_SWAY = 0.3; // how much the neck's turns (cursor follow) swing it, vs the entrance spin
  // jumps, in units of capLiftMax: gravity pulls it back fast, so a jump is
  // over in about a quarter of a second (peak = hop² / 2g, airtime = 2 hop / g)
  const CAP_GRAVITY = 100; // per s²
  const CAP_HOP = 12.5; // upward speed at the start: peaks at ~0.8, ~0.25 s in the air
  const CAP_QUACK_HOP = 6; // on a quack: a short quick hop, peaks at ~0.18
  const CAP_QUACK_TWIST = 0.5; // rad/s, the little twist it gets on a quack
  const CAP_BOUNCE = 0.25; // how much speed it keeps when it lands
  const _yawEuler = new THREE.Euler();
  let capYaw = 0, capYawV = 0;
  let capLift = 0, capLiftV = 0;
  let capTilt = 0, capTiltV = 0;
  let headYaw = 0, headYawV = 0;

  // Hands on the cap: drag it sideways to spin it about the crown (it keeps
  // going for a moment after you let go, and stays where it stops; that is
  // remembered), or tap it and the duck tips it: the brim dips, it lifts a
  // touch, and the head nods.
  const CAP_SPIN_FRICTION = 3; // per s: a flick's speed falls by e in ~0.33 s
  const CAP_TIP = { k: 90, c: 9, kick: 3 }; // spring; kick in rad/s, dips ~11°
  const CAP_TIP_HOP = 3; // a small lift as it's tipped
  const CAP_TIP_NOD = 0.9; // rad/s, the head nods with it
  const CAP_TURN_KEY = "duckCapTurn";
  let capMesh: THREE.Mesh | null = null;
  let capTurn = Number(localStorage.getItem(CAP_TURN_KEY)) || 0; // about the cap's own axis
  let capTurnV = 0;
  let capSpinSign = 1; // turning the rig +y moves the near side right on screen (or left)
  let capRadius = 0; // world units, for how far a drag turns it
  let capTip = 0, capTipV = 0;
  const capTipAxis = new THREE.Vector3(0, 0, 1); // the head's side axis, in capBase's space
  const _qTip = new THREE.Quaternion();
  let capHeld = false;
  function saveCapTurn() {
    capTurn = THREE.MathUtils.euclideanModulo(capTurn + Math.PI, Math.PI * 2) - Math.PI;
    localStorage.setItem(CAP_TURN_KEY, capTurn.toFixed(3));
  }
  function tipCap() {
    capTipV += CAP_TIP.kick;
    if (!introSkip) {
      capLiftV += capLiftMax * CAP_TIP_HOP;
      recoilV -= CAP_TIP_NOD;
    }
  }

  function updateCap(dt: number, first: boolean) {
    if (!capRigged) return;
    if (first) {
      // start in step with the spin (no slam from a standing start) and hop
      headYaw = introYaw;
      // easeOutBack's starting speed is (c + 3) per unit time
      headYawV = ((opts.facing === "right" ? 1 : -1) * INTRO_SPIN * (SPIN_OVERSHOOT + 3)) / INTRO_SPIN_TIME;
      capLiftV = capLiftMax * CAP_HOP;
      return;
    }
    if (dt <= 0) return;
    // the head's turn about the vertical: the entrance spin plus the neck
    // turning toward the cursor (that one only a little, so following the
    // cursor barely sways the cap)
    const yaw = introYaw + (introSkip ? 0 : CAP_FOLLOW_SWAY) * _yawEuler.setFromQuaternion(pivot.quaternion, "YXZ").y;
    const v = (yaw - headYaw) / dt;
    const acc = (v - headYawV) / dt;
    headYaw = yaw;
    headYawV = v;
    // in the head's frame, the spin's speeding up and slowing down push the
    // cap the other way (it has inertia), and its spring pulls it back
    capYawV += (-CAP_YAW.k * capYaw - CAP_YAW.c * capYawV - acc) * dt;
    capYaw = THREE.MathUtils.clamp(capYaw + capYawV * dt, -CAP_MAX_YAW, CAP_MAX_YAW);
    if (capLift > 0 || capLiftV > 0) {
      capLiftV -= capLiftMax * CAP_GRAVITY * dt;
      capLift = Math.max(0, capLift + capLiftV * dt); // it lands on the head, not through it
      if (capLift === 0) {
        // bounce, unless it's too small to see: then it stays put
        capLiftV = capLiftV < -capLiftMax * 2 ? -capLiftV * CAP_BOUNCE : 0;
      }
    }
    // the brim flops a little as it goes up and down
    const tiltGoal = THREE.MathUtils.clamp((-capLiftV / (capLiftMax || 1)) * 0.012, -0.15, 0.15);
    capTiltV += (CAP_TILT.k * (tiltGoal - capTilt) - CAP_TILT.c * capTiltV) * dt;
    capTilt += capTiltV * dt;
    // a flick keeps it spinning until friction stops it
    if (!capHeld && capTurnV !== 0) {
      capTurn += capTurnV * dt;
      capTurnV *= Math.exp(-CAP_SPIN_FRICTION * dt);
      if (Math.abs(capTurnV) < 0.05) {
        capTurnV = 0;
        saveCapTurn();
      }
    }
    capTipV += (-CAP_TIP.k * capTip - CAP_TIP.c * capTipV) * dt;
    capTip += capTipV * dt;
    capRig.rotation.set(0, capTurn + capYaw, capTilt);
    // the tip turns about the head's side axis, whichever way the cap faces
    if (capTip !== 0) capRig.quaternion.premultiply(_qTip.setFromAxisAngle(capTipAxis, capTip));
    capRig.position.copy(capRest).y += capLift;
    // in step with the gap that opens: a small hop only lightens it a little
    capUncover.uCapLift.value = THREE.MathUtils.clamp(capLift / (capLiftMax || 1), 0, 1);
  }
  const capRest = new THREE.Vector3();

  // The head's baked AO is very dark where the cap sits (it was baked with the
  // cap on). When the cap jumps, that crease would show as a black band, so
  // the head lightens it as the cap lifts: above uCapY (the cap's rim, in the
  // head mesh's own space), fading in over uCapBand below it.
  const capUncover = {
    uCapLift: { value: 0 }, // 0 = cap on the head .. 1 = fully lifted
    uCapY: { value: 1e9 }, // off until the cap is rigged
    uCapBand: { value: 1 },
    // even with the cap on, lighten the crease just below its rim this much
    // (0 = as baked, 1 = as if the cap were off)
    uCapRest: { value: 0.45 }
  };
  const headMeshes: THREE.Mesh[] = [];
  function withCapUncover<M extends THREE.Material>(m: M): M {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      Object.assign(sh.uniforms, capUncover);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
        varying float vHeadY;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        vHeadY = position.y;`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
        varying float vHeadY; uniform float uCapLift, uCapY, uCapBand, uCapRest;`)
        .replace("float bakedAO = pow(aoTex, uAOStrength);", `float bakedAO = pow(aoTex, uAOStrength);
        {
          // only what the cap hides: above its rim (below it, the brim's
          // shadow on the forehead stays while the cap hops)
          float under = smoothstep(uCapY - uCapBand * 0.15, uCapY + uCapBand * 0.25, vHeadY);
          // at rest: a softer, wider band reaching down the forehead under the brim
          float rim = smoothstep(uCapY - uCapBand * 2.5, uCapY, vHeadY);
          float amount = max(under * uCapLift, rim * uCapRest);
          // lift toward a soft, even shade, not full white
          bakedAO = mix(bakedAO, max(bakedAO, 0.82), amount);
        }`);
    };
    return m;
  }

  function updateIntro(t: number) {
    if (!introReady || !duckRoot) return;
    const first = introStart < 0;
    if (first) introStart = introLast = t;
    // a long frame (texture upload, tab in the background) pauses the
    // entrance instead of skipping ahead
    const gap = t - introLast;
    if (gap > 0.1) introStart += gap - 1 / 60;
    const dt = Math.min(gap, 1 / 30);
    introLast = t;
    if (!introDone) {
      const k = t - introStart;
      const grow = introSkip ? 1 : easeOutBack(Math.min(1, k / INTRO_GROW_TIME), GROW_OVERSHOOT);
      const spin = introSkip ? 1 : easeOutBack(Math.min(1, k / INTRO_SPIN_TIME), SPIN_OVERSHOOT);
      introScale = Math.max(0.001, grow);
      // spin toward the way the beak points, so it comes round to face the viewer
      introYaw = (opts.facing === "right" ? 1 : -1) * -INTRO_SPIN * (1 - spin);
      if (introSkip || k >= Math.max(INTRO_SPIN_TIME, INTRO_GROW_TIME)) {
        introScale = 1;
        introYaw = 0;
        introDone = true;
      }
    }
    updateReact(dt);
    updateCap(dt, first && !introSkip);
  }

  // The top of the cap's dome (where a cap's button sits): the middle (x, z)
  // of its highest vertices, in world space at rest. The brim is low and flat,
  // so it doesn't pull this off centre the way it does the cap's box.
  function domeTop(cap: THREE.Mesh, capBox: THREE.Box3) {
    const pos = cap.geometry.attributes.position;
    const v = new THREE.Vector3();
    const sum = new THREE.Vector3();
    const cut = capBox.max.y - (capBox.max.y - capBox.min.y) * 0.08;
    let n = 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(cap.matrixWorld);
      if (v.y >= cut) {
        sum.add(v);
        n++;
      }
    }
    return n ? sum.divideScalar(n) : null;
  }

  // The cap's own axis, in world space: the normal of the plane its rim and
  // brim sit in (fitted to its lowest vertices). The cap is tilted to follow
  // the slope of the head, so spinning it about the world's vertical would
  // lift one side off the head and sink the other into it.
  function capAxis(cap: THREE.Mesh) {
    const pos = cap.geometry.attributes.position;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < pos.count; i++) {
      pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(cap.matrixWorld));
    }
    const n = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Vector3();
    const d = new THREE.Vector3();
    // the low band is measured along the current guess, so refine a few times
    for (let pass = 0; pass < 4; pass++) {
      let lo = Infinity, hi = -Infinity;
      for (const p of pts) {
        const h = p.dot(n);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      const cut = lo + (hi - lo) * 0.2;
      const band = pts.filter((p) => p.dot(n) <= cut);
      if (band.length < 3) return null;
      c.set(0, 0, 0);
      for (const p of band) c.add(p);
      c.divideScalar(band.length);
      // covariance; the plane's normal is its smallest eigenvector, found as
      // the largest one of (trace - covariance) by power iteration
      let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
      for (const p of band) {
        d.subVectors(p, c);
        xx += d.x * d.x; xy += d.x * d.y; xz += d.x * d.z;
        yy += d.y * d.y; yz += d.y * d.z; zz += d.z * d.z;
      }
      const t = xx + yy + zz;
      const m = new THREE.Matrix3().set(t - xx, -xy, -xz, -xy, t - yy, -yz, -xz, -yz, t - zz);
      for (let i = 0; i < 64; i++) n.applyMatrix3(m).normalize();
      if (n.y < 0) n.negate();
    }
    // the top of the dome along that axis, and the point under it on the rim's plane
    let hi = -Infinity, lo = Infinity;
    for (const p of pts) {
      hi = Math.max(hi, p.dot(n));
      lo = Math.min(lo, p.dot(n));
    }
    const top = new THREE.Vector3();
    let k = 0;
    for (const p of pts) {
      if (p.dot(n) >= hi - (hi - lo) * 0.08) {
        top.add(p);
        k++;
      }
    }
    top.divideScalar(k);
    const hinge = top.clone().addScaledVector(n, -top.clone().sub(c).dot(n));
    return { axis: n, hinge };
  }

  // -------------------------------------------------------------------------
  // load the duck
  // -------------------------------------------------------------------------
  new GLTFLoader().load(BASE + "duck.glb", (gltf) => {
    if (disposed) return;
    const root = gltf.scene;
    const restBox = new THREE.Box3().setFromObject(root);
    const rc = restBox.getCenter(new THREE.Vector3());
    pivot.position.set(rc.x, restBox.min.y + (restBox.max.y - restBox.min.y) * 0.25, rc.z);
    root.position.sub(pivot.position);
    intro.add(root);
    scene.updateMatrixWorld(true);

    root.traverse((obj) => {
      const o = obj as THREE.Mesh;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const old = o.material as THREE.MeshStandardMaterial;
      const name = old.name;
      if (name === "Eye_Cartoon") setupEyes(o);
      else if (name === "Material.001") o.material = makeCapMaterial();
      else if (name === "Eyelid_Lash") {
        o.material = new THREE.MeshPhysicalMaterial({ color: old.color, roughness: 0.5 });
      } else {
        // head: painted texture, soft plastic; shape keys "Blink" / "BlinkHalf"
        const dict = o.morphTargetDictionary;
        if (dict && Object.keys(dict).length) {
          const others = Object.keys(dict).filter((n) => n !== "BlinkHalf");
          const full = dict.Blink ?? dict[others[0]];
          if (full !== undefined) blinkMorphs.push({ mesh: o, full, half: dict.BlinkHalf });
        }
        const m = withBakedAO(
          new THREE.MeshPhysicalMaterial({
            map: old.map,
            roughness: 0.48,
            specularIntensity: 0.7,
            clearcoat: 0.35,
            clearcoatRoughness: 0.28
          }),
          AO.head,
          1.5,
          "head",
          { wrap: 0.25, sss: [1.0, 0.38, 0.12], rim: 4.5 },
          0.2,
          AO.headOpen
        );
        if (m.map) m.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        o.material = withCapUncover(m);
        headMeshes.push(o);
      }
    });

    applyLids(0);
    setupBeak(root);
    const lb = beakBones.find((b) => b.bone.name === MOUTH_BONE);
    if (lb) mouth = { bone: lb.bone, rest: lb.rest, max: lb.max };
    duckRoot = root;

    // animations made in Blender ("Quack" from make_quack.py)
    if (gltf.animations.length) {
      mixer = new THREE.AnimationMixer(root);
      const clip = THREE.AnimationClip.findByName(gltf.animations, "Quack") ?? gltf.animations[0];
      quackAction = mixer.clipAction(clip);
      quackLead = Math.min(...clip.tracks.map((tr) => tr.times[0] ?? 0));
      const lower = root.getObjectByName(MOUTH_BONE);
      const track = lower && clip.tracks.find((tr) => tr.name === lower.name + ".quaternion");
      if (lower && track) {
        const rest = lower.quaternion;
        const v = track.values;
        let maxA = 0;
        for (let i = 0; i < v.length; i += 4) {
          const d = Math.abs(rest.x * v[i] + rest.y * v[i + 1] + rest.z * v[i + 2] + rest.w * v[i + 3]);
          maxA = Math.max(maxA, 2 * Math.acos(Math.min(1, d)));
        }
        if (maxA > 1e-4) mouth = { bone: lower, rest: rest.clone(), max: maxA };
      }
      quackAction.setLoop(THREE.LoopOnce, 1);
      mixer.addEventListener("finished", () => {
        if (--quacksLeft > 0)
          setTimeout(() => {
            if (quackAction) quackAction.reset().play().time = quackLead;
            playQuack(0.8);
          }, 50);
        else quackStart = -1;
      });
    }

    // three-quarter view, beak toward the viewer's left or right (opts.facing)
    const box = new THREE.Box3().setFromObject(root);
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    modelCentre.copy(centre);
    modelSize = size;
    controls.target.copy(centre);
    layout(canvas.clientWidth, canvas.clientHeight);
    frontAz = Math.atan2(Math.sign(headForward.x) || 1, 0);
    controls.minAzimuthAngle = wrapAngle(frontAz - ORBIT_SIDE);
    controls.maxAzimuthAngle = wrapAngle(frontAz + ORBIT_SIDE);
    controls.minPolarAngle = ORBIT_POLAR[0];
    controls.maxPolarAngle = ORBIT_POLAR[1];
    controls.update();
    prevRel = null;
    setupLights(centre, size);
    target.copy(camera.position);

    // move the entrance group's origin to the head's centre (world matrices
    // stay as they are), then start it small, ready to spin in
    const centreLocal = centre.clone().sub(pivot.position);
    intro.position.copy(centreLocal);
    root.position.sub(centreLocal);
    scene.updateMatrixWorld(true);

    // hang the cap from a hinge right under the top of its dome, so it turns
    // about its own middle and not about its box (the brim would drag that
    // forward). Attach keeps it exactly where it is.
    let cap: THREE.Object3D | undefined;
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if ((o as THREE.Mesh).isMesh && m && m.customProgramCacheKey?.() === "bakedAO-cap") cap = o;
    });
    if (cap?.parent) {
      // precise: from the vertices, not the rotated corners of the cap's own box
      const capBox = new THREE.Box3().setFromObject(cap, true);
      const hinge = capBox.getCenter(new THREE.Vector3());
      hinge.y = capBox.min.y;
      const top = domeTop(cap as THREE.Mesh, capBox);
      if (top) hinge.set(top.x, capBox.min.y, top.z);
      const axis = new THREE.Vector3(0, 1, 0);
      const fit = capAxis(cap as THREE.Mesh);
      if (fit) {
        hinge.copy(fit.hinge);
        axis.copy(fit.axis);
      }
      const parent = cap.parent;
      parent.add(capBase);
      capBase.position.copy(parent.worldToLocal(hinge.clone()));
      // turn the base so its up is the cap's axis
      const axisLocal = parent.worldToLocal(hinge.clone().add(axis)).sub(capBase.position).normalize();
      capBase.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisLocal);
      capBase.add(capRig);
      capRest.set(0, 0, 0);
      capBase.updateMatrixWorld(true);
      capRig.attach(cap);
      // lift in the rig's own units (the model's scale differs from the world's)
      const s = capRig.getWorldScale(new THREE.Vector3()).y || 1;
      capLiftMax = ((capBox.max.y - capBox.min.y) * 0.25) / s;
      capRigged = true;
      capMesh = cap as THREE.Mesh;
      capRadius = Math.max(capBox.max.x - capBox.min.x, capBox.max.z - capBox.min.z) / 2;
      capSpinSign = new THREE.Vector3(0, 1, 0).transformDirection(capBase.matrixWorld).y >= 0 ? 1 : -1;
      // the head's side axis (axis x forward) as a direction in the base's space
      const side = new THREE.Vector3().crossVectors(axis, headForward).normalize();
      capTipAxis.copy(capBase.worldToLocal(hinge.clone().add(side))).normalize();

      // where the cap's rim is in the head mesh's own space (for capUncover)
      const head = headMeshes[0];
      if (head) {
        const rim = head.worldToLocal(hinge.clone()).y;
        const up = head.worldToLocal(hinge.clone().setY(hinge.y + (capBox.max.y - capBox.min.y) * 0.3)).y;
        capUncover.uCapY.value = rim;
        capUncover.uCapBand.value = Math.abs(up - rim);
      }
    }

    if (!introSkip) intro.scale.setScalar(0.001);
    // compile every shader before the clock starts, or the first frame stalls
    // and the entrance is half over by the time it's seen
    renderer
      .compileAsync(scene, camera)
      .catch(() => {})
      .then(() => {
        if (disposed) return;
        introReady = true;
        readyPending = true;
      });
  }, undefined, (err) => {
    console.warn("duck.glb didn't load", err);
    opts.onError?.(err);
  });

  // Framing: the head fits the canvas minus the overscan on each side
  // (whichever of width or height is tighter); the field of view then widens
  // to show the overscan too, so it costs nothing in size or perspective.
  const modelCentre = new THREE.Vector3();
  let modelSize = 0;
  // The face looks along +x. The start view sits `turn` degrees round from
  // straight-on and ~14° above eye level; the head is mirrored across z = 0, so
  // the other side (+z) is the same view with the beak pointing right.
  const VIEW_TURN = deg(opts.turn ?? 34.5);
  const VIEW_UP = deg(14.4);
  const VIEW_DIR = new THREE.Vector3(
    Math.cos(VIEW_UP) * Math.cos(VIEW_TURN),
    Math.sin(VIEW_UP),
    Math.cos(VIEW_UP) * Math.sin(VIEW_TURN) * (opts.facing === "right" ? 1 : -1)
  );
  const BASE_FOV = 28;
  const OVERSCAN = opts.overscan ?? 0;
  const ZOOM = opts.zoom ?? 1;
  let framed = false;
  let fitDist = 0;
  function layout(w: number, h: number) {
    const iw = Math.max(1, w - 2 * OVERSCAN);
    const ih = Math.max(1, h - 2 * OVERSCAN);
    const halfV = deg(BASE_FOV * 0.5);
    const halfH = Math.atan(Math.tan(halfV) * (iw / ih));
    fitDist = (modelSize * 0.5) / Math.tan(Math.min(halfV, halfH)) / ZOOM;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfV) * (h / ih)));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frame();
  }
  function frame() {
    if (!modelSize) return;
    const dist = fitDist;
    const off = camera.position.clone().sub(controls.target);
    // first framing: the start view; later (resizes): keep the user's angle
    if (!framed) camera.position.copy(modelCentre).addScaledVector(VIEW_DIR, dist);
    else camera.position.copy(controls.target).addScaledVector(off.normalize(), dist);
    framed = true;
    controls.minDistance = controls.maxDistance = dist;
  }

  function setupEyes(mesh: THREE.Mesh) {
    mesh.material = makeEyeMaterial();
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const side = new Float32Array(pos.count);
    const boxes = [new THREE.Box3(), new THREE.Box3()];
    const local = [new THREE.Box3(), new THREE.Box3()];
    const v = new THREE.Vector3();
    // Both eyes are one mesh mirrored across z = 0: original z > 0, copy z < 0.
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const l = v.clone();
      v.applyMatrix4(mesh.matrixWorld);
      const s = v.z > 0 ? 0 : 1;
      side[i] = s;
      boxes[s].expandByPoint(v);
      local[s].expandByPoint(l);
    }
    geo.setAttribute("eyeSide", new THREE.BufferAttribute(side, 1));
    {
      // world up in the mesh's own space, and an eyeball's radius along it
      const q0 = new THREE.Quaternion();
      const s0 = new THREE.Vector3();
      mesh.matrixWorld.decompose(new THREE.Vector3(), q0, s0);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q0.invert()).divide(s0).normalize();
      eyeUniforms.uEyeUp.value.copy(up);
      const size = local[0].getSize(new THREE.Vector3());
      const radius = Math.min(size.x, size.y, size.z) / 2;
      const at = [eyeUniforms.uEyeC0.value, eyeUniforms.uEyeC1.value];
      for (let s = 0; s < 2; s++) local[s].getCenter(at[s]).addScaledVector(up, -radius * EYE_GROW_ANCHOR);
    }

    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const p = new THREE.Vector3();
    mesh.matrixWorld.decompose(p, q, sc);
    for (let s = 0; s < 2; s++) {
      eyes.push({
        centre: boxes[s].getCenter(new THREE.Vector3()),
        invRot: q.clone().invert(),
        invScale: new THREE.Vector3(1 / sc.x, 1 / sc.y, 1 / sc.z),
        mirrored: s === 1,
        current: new THREE.Vector3(1, 0, 0)
      });
    }
    headForward.set(0, 0, 0);
    for (const eye of eyes) {
      const d = new THREE.Vector3(1, 0, 0).multiply(sc).applyQuaternion(q).normalize();
      if (eye.mirrored) d.z = -d.z;
      headForward.add(d);
    }
    headForward.normalize();
    // the recoil turns about the head's side-to-side axis, in the pivot's space
    recoilAxis
      .crossVectors(_Y, headForward)
      .applyQuaternion(pivot.getWorldQuaternion(new THREE.Quaternion()).invert())
      .normalize();
  }

  // -------------------------------------------------------------------------
  // lights: a rig that turns LIGHT_FOLLOW of the way with the camera
  // -------------------------------------------------------------------------
  const LIGHT_FOLLOW = 0.4;
  let lightRig: THREE.Group | null = null;
  const lightStartDir = new THREE.Vector3();
  const lightDir = new THREE.Vector3();
  const lightTurn = new THREE.Quaternion();

  function updateLightRig() {
    if (!lightRig) return;
    lightDir.copy(camera.position).sub(lightRig.position).normalize();
    lightTurn.setFromUnitVectors(lightStartDir, lightDir);
    lightRig.quaternion.slerpQuaternions(IDENTITY, lightTurn, LIGHT_FOLLOW);
  }

  function setupLights(centre: THREE.Vector3, size: number) {
    const back = camera.position.clone().sub(centre).normalize();
    lightStartDir.copy(back);
    const rig = new THREE.Group();
    lightRig = rig;
    rig.position.copy(centre);
    scene.add(rig);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize();
    const up = new THREE.Vector3().crossVectors(back, right);
    const at = (r: number, u: number, b: number) =>
      centre
        .clone()
        .addScaledVector(right, r * size)
        .addScaledVector(up, u * size)
        .addScaledVector(back, b * size);

    const add = (color: number, intensity: number, p: THREE.Vector3) => {
      const l = new THREE.DirectionalLight(color, intensity);
      l.position.copy(p).sub(centre);
      rig.add(l, l.target);
      return l;
    };
    // key: high above, a little in front, so brow, beak and brim shade what's under them
    const key = add(0xfff3e4, 3.6, at(-0.55, 1.25, 0.75));
    key.castShadow = true;
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -size * 0.6;
    sc.right = sc.top = size * 0.6;
    sc.near = size * 0.2;
    sc.far = size * 3;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = size * 0.004;
    key.shadow.radius = 28;
    key.shadow.blurSamples = 32;
    key.shadow.intensity = 0.45; // the cap's shadow on the head stays soft
    add(0xffcf9a, 0.12, at(1.0, -0.1, 0.6)); // fill: weak, warm, from the right
    add(0xffb060, 3.0, at(0.7, 0.8, -1.0)); // rim: warm edge light from behind
    add(0x7aa2ff, 1.0, at(0.9, -0.7, -0.8)); // cool rim along the lower back edge
    add(0xffd9b0, 1.1, at(-0.1, -0.8, 0.9)); // warm bounce from below
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x17120d, 0.08));
  }

  // -------------------------------------------------------------------------
  // eyes (and a little of the head) follow the cursor, anywhere on the page
  // -------------------------------------------------------------------------
  const MAX_ANGLE = deg(40);
  const CONVERGE = 0.12;
  const ndc = new THREE.Vector2();
  let hasPointer = false;
  const toNdc = (x: number, y: number, out: THREE.Vector2) => {
    const r = canvas.getBoundingClientRect();
    return out.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  };
  listen(window, "pointermove", (e: PointerEvent) => {
    toNdc(e.clientX, e.clientY, ndc);
    hasPointer = true;
  });
  listen(document, "pointerleave", () => {
    hasPointer = false;
  });

  const HEAD_FOLLOW = 0.35;
  const HEAD_MAX = deg(14);
  const headGoal = new THREE.Quaternion();
  const invHead = new THREE.Quaternion();
  const restTarget = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const tmp = new THREE.Vector3();
  const eyeMid = new THREE.Vector3();
  const shared = new THREE.Vector3();
  const restCam = new THREE.Vector3();
  const hlDir = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const LID_DOWN = 0.18;
  const LID_UP = 0.1;
  const LID_RANGE = deg(16);
  let lidGaze = 0;

  function updateGaze() {
    if (!eyes.length) return;
    if (hasPointer) {
      // the cursor sits on a plane a little in front of the face
      const toCam = camera.position.clone().sub(controls.target);
      const d = toCam.length();
      toCam.normalize();
      plane.setFromNormalAndCoplanarPoint(toCam, controls.target.clone().addScaledVector(toCam, d * 0.45));
      ray.setFromCamera(ndc, camera);
      ray.ray.intersectPlane(plane, target);
    } else {
      target.lerp(camera.position, 0.05); // no cursor: look at the viewer
    }

    // head: turn a fraction of the way toward the cursor
    const toCam = camera.position.clone().sub(pivot.position).normalize();
    const toTarget = target.clone().sub(pivot.position).normalize();
    headGoal.setFromUnitVectors(toCam, toTarget);
    headGoal.slerp(IDENTITY, 1 - HEAD_FOLLOW);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(headGoal.w)));
    if (ang > HEAD_MAX) headGoal.slerp(IDENTITY, 1 - HEAD_MAX / ang);
    pivot.quaternion.slerp(headGoal, 0.08);

    // eyes: work in the head's rest pose
    restTarget
      .copy(target)
      .sub(pivot.position)
      .applyQuaternion(invHead.copy(pivot.quaternion).invert())
      .add(pivot.position);

    eyeMid.copy(eyes[0].centre).add(eyes[1].centre).multiplyScalar(0.5);
    shared.copy(restTarget).sub(eyeMid).normalize();
    const a = shared.angleTo(headForward);
    if (a > MAX_ANGLE) {
      const axis = new THREE.Vector3().crossVectors(headForward, shared).normalize();
      shared.copy(headForward).applyAxisAngle(axis, MAX_ANGLE);
    }

    restCam.copy(camera.position).sub(pivot.position).applyQuaternion(invHead).add(pivot.position);
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).applyQuaternion(invHead);
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).applyQuaternion(invHead);
    // upper lid follows the eye up and down
    tmp.copy(restCam).sub(eyeMid).normalize();
    const pitch =
      Math.asin(THREE.MathUtils.clamp(shared.y, -1, 1)) - Math.asin(THREE.MathUtils.clamp(tmp.y, -1, 1));
    const lidGoal =
      pitch < 0 ? LID_DOWN * Math.min(1, -pitch / LID_RANGE) : -LID_UP * Math.min(1, pitch / LID_RANGE);
    lidGaze += (lidGoal - lidGaze) * 0.2;

    eyes.forEach((eye, i) => {
      tmp.copy(restTarget).sub(eye.centre).normalize();
      tmp.lerp(shared, 1 - CONVERGE).normalize();
      if (eye.mirrored) tmp.z = -tmp.z;
      tmp.applyQuaternion(eye.invRot).multiply(eye.invScale).normalize();
      eye.current.lerp(tmp, 0.2).normalize();
      (i === 0 ? eyeUniforms.uGaze0 : eyeUniforms.uGaze1).value.copy(eye.current);

      hlDir
        .copy(restCam)
        .sub(eye.centre)
        .normalize()
        .addScaledVector(camUp, 0.6)
        .addScaledVector(camRight, -0.45)
        .normalize();
      if (eye.mirrored) hlDir.z = -hlDir.z;
      hlDir.applyQuaternion(eye.invRot).multiply(eye.invScale).normalize();
      (i === 0 ? eyeUniforms.uHL0 : eyeUniforms.uHL1).value.copy(hlDir);
    });
  }

  // -------------------------------------------------------------------------
  // size follows the canvas's CSS box
  // -------------------------------------------------------------------------
  const ro = new ResizeObserver(() => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    layout(w, h);
  });
  ro.observe(canvas);
  cleanups.push(() => ro.disconnect());

  // -------------------------------------------------------------------------
  // blinking: every 2-6 s, sometimes a quick double blink
  // -------------------------------------------------------------------------
  const clock = new THREE.Clock();
  const CLOSE = 0.07;
  const HOLD = 0.04;
  const OPEN = 0.12;
  let nextBlink = 1.5;
  let blinkStart = -1;
  let blinksLeft = 0;

  // Surprise on a quack: the upper lids pull up past their rest (the blink key
  // run backwards) and the pupils shrink, then it all eases back.
  const SURPRISE_LID = -0.08; // lid position at full surprise (0 = rest, negative = wider)
  const SURPRISE_PUPIL = 0.27; // pupil size at full surprise (rest is 0.40)
  const SURPRISE_GROW = 1; // the top half of each eyeball stretches this much to fill the opened lids (1 = off)
  // snappy: it pops open past full in a few frames and settles, holds a
  // beat, then snaps back
  const SURPRISE_IN = 0.12; // s, rise with a ~10% overshoot (full at ~0.05 s)
  const SURPRISE_HOLD = 0.14; // relaxes as the beak closes (~0.17–0.38 s)
  const SURPRISE_OUT = 0.18;
  const SURPRISE_IRIS = 1.08; // the iris grows a little
  const PUPIL_REST = eyeUniforms.uPupil.value;
  const IRIS_REST = eyeUniforms.uIris.value;
  let surpriseStart = -1;
  function surpriseAt(t: number) {
    if (surpriseStart < 0) return 0;
    const k = t - surpriseStart;
    if (k < SURPRISE_IN) return easeOutBack(k / SURPRISE_IN, 1.7);
    if (k < SURPRISE_IN + SURPRISE_HOLD) return 1;
    if (k < SURPRISE_IN + SURPRISE_HOLD + SURPRISE_OUT) {
      const x = (k - SURPRISE_IN - SURPRISE_HOLD) / SURPRISE_OUT;
      return 1 - x * x * (3 - 2 * x);
    }
    surpriseStart = -1;
    return 0;
  }

  function updateBlink(t: number) {
    const surprise = surpriseAt(t);
    if (surprise > 0) {
      // no blinking while startled
      blinkStart = -1;
      nextBlink = Math.max(nextBlink, t + 0.8);
    }
    eyeUniforms.uPupil.value = PUPIL_REST + (SURPRISE_PUPIL - PUPIL_REST) * surprise;
    eyeUniforms.uIris.value = IRIS_REST * (1 + (SURPRISE_IRIS - 1) * surprise);
    eyeUniforms.uEyeGrow.value = 1 + (SURPRISE_GROW - 1) * surprise;
    eyeUniforms.uEyeOpen.value = Math.min(1, surprise);
    if (blinkStart < 0 && t >= nextBlink) {
      blinkStart = t;
      blinksLeft = Math.random() < 0.2 ? 2 : 1;
    }
    let v = 0;
    if (blinkStart >= 0) {
      const k = t - blinkStart;
      if (k < CLOSE) v = k / CLOSE;
      else if (k < CLOSE + HOLD) v = 1;
      else if (k < CLOSE + HOLD + OPEN) v = 1 - (k - CLOSE - HOLD) / OPEN;
      else {
        blinksLeft--;
        if (blinksLeft > 0) blinkStart = t + 0.08;
        else {
          blinkStart = -1;
          nextBlink = t + 2 + Math.random() * 4;
        }
      }
      if (k < 0) v = 0;
    }
    const e = v * v * (3 - 2 * v);
    const lid = lidGaze + (1 - lidGaze) * e;
    applyLids(lid + (SURPRISE_LID - lid) * surprise);
  }
  function applyLids(b: number) {
    for (const { mesh, full, half } of blinkMorphs) {
      const w = mesh.morphTargetInfluences!;
      w.fill(0);
      if (half === undefined) w[full] = b;
      else if (b < 0.5) w[half] = b * 2;
      else {
        w[half] = 2 - b * 2;
        w[full] = b * 2 - 1;
      }
    }
  }

  // -------------------------------------------------------------------------
  // beak: Beak_Upper / Beak_Lower hinge at the corner of the mouth
  // -------------------------------------------------------------------------
  const BEAK_OPEN: Record<string, [number, number]> = { Beak_Upper: [1, 2.5], Beak_Lower: [-1, 9] };
  function setupBeak(root: THREE.Object3D) {
    const arm = root.getObjectByName("Armature");
    if (!arm) return;
    root.updateMatrixWorld(true);
    const armQ = arm.getWorldQuaternion(new THREE.Quaternion());
    for (const [name, [sign, d]] of Object.entries(BEAK_OPEN)) {
      const bone = root.getObjectByName(name);
      if (!bone) continue;
      const axis = new THREE.Vector3(0, 0, sign)
        .applyQuaternion(armQ)
        .applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert())
        .normalize();
      beakBones.push({ bone, rest: bone.quaternion.clone(), axis, max: deg(d) });
    }
  }
  const _bq = new THREE.Quaternion();
  function measureMouth() {
    if (!mouth || AO.headOpen.missing) {
      mouthOpen.value = 0;
      return;
    }
    const a = 2 * Math.acos(Math.min(1, Math.abs(mouth.bone.quaternion.dot(mouth.rest))));
    mouthOpen.value = THREE.MathUtils.clamp(a / mouth.max, 0, 1);
  }
  function applyBeak(o: number) {
    for (const { bone, rest, axis, max } of beakBones) {
      bone.quaternion.copy(rest).multiply(_bq.setFromAxisAngle(axis, max * o));
    }
  }

  // a quack: the Blender "Quack" clip if there is one, else a built-in snap
  const Q_OPEN = 0.07;
  const Q_HOLD = 0.06;
  const Q_CLOSE = 0.16;
  function quack() {
    if (quackStart >= 0) return;
    quackStart = clock.getElapsedTime();
    quacksLeft = 1;
    quackSize = 0.75 + Math.random() * 0.25;
    playQuack(quackAction ? 1 : quackSize);
    if (quackAction) quackAction.reset().play().time = quackLead;
    surpriseStart = clock.getElapsedTime();
    if (!introSkip) {
      recoilV += RECOIL.kick;
      squashV += SQUASH.kick;
    }
    if (capRigged && !introSkip) {
      capLiftV += capLiftMax * CAP_QUACK_HOP;
      capYawV += (Math.random() < 0.5 ? -1 : 1) * CAP_QUACK_TWIST;
    }
  }
  let lastT = 0;
  function updateBeak(t: number) {
    const dt = Math.min(t - lastT, 0.1); // after a pause off screen, don't jump
    lastT = t;
    if (mixer) {
      mixer.update(dt);
      return;
    }
    let v = 0;
    if (quackStart >= 0) {
      const k = t - quackStart;
      if (k < 0) v = 0;
      else if (k < Q_OPEN) v = k / Q_OPEN;
      else if (k < Q_OPEN + Q_HOLD) v = 1;
      else if (k < Q_OPEN + Q_HOLD + Q_CLOSE) {
        const c = (k - Q_OPEN - Q_HOLD) / Q_CLOSE;
        v = 1 - c * c * (3 - 2 * c);
      } else if (--quacksLeft > 0) {
        quackStart = t + 0.05;
        quackSize *= 0.8;
        setTimeout(() => playQuack(quackSize), 50);
      } else quackStart = -1;
    }
    applyBeak(v * quackSize);
  }

  // Enter or Space on the focused duck quacks too
  listen(canvas, "keydown", (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault(); // Space would scroll the page
    if (e.repeat || !duckRoot) return;
    warmUpQuack();
    quack();
  });

  // click (not drag) on the duck to quack
  const clickRay = new THREE.Raycaster();
  const clickNdc = new THREE.Vector2();
  let downAt: [number, number] | null = null;

  // A press that starts on the cap takes the cap, not the whole head: this
  // runs in the capture phase, ahead of OrbitControls' own pointerdown.
  const onCap = (e: PointerEvent) => {
    if (!capMesh) return false;
    clickRay.setFromCamera(toNdc(e.clientX, e.clientY, clickNdc), camera);
    // just the cap: it sits on top, and the skinned head is slow to test
    return clickRay.intersectObject(capMesh, false).length > 0;
  };
  let capDrag: { x0: number; y0: number; x: number; t: number; pxPerRad: number; moved: boolean } | null = null;
  const _p0 = new THREE.Vector3();
  const _p1 = new THREE.Vector3();
  function capPxPerRad() {
    // how many pixels the cap's near side moves per radian of turn
    capRig.getWorldPosition(_p0);
    _p1.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(capRadius || 1).add(_p0);
    _p0.project(camera);
    _p1.project(camera);
    const r = canvas.getBoundingClientRect();
    return Math.max(10, (Math.abs(_p1.x - _p0.x) * r.width) / 2);
  }
  listen(
    canvas,
    "pointerdown",
    (e: PointerEvent) => {
      if (e.button !== 0 || !onCap(e)) return;
      controls.enabled = false; // OrbitControls ignores this press
      capHeld = true;
      capTurnV = 0;
      capDrag = { x0: e.clientX, y0: e.clientY, x: e.clientX, t: e.timeStamp, pxPerRad: capPxPerRad(), moved: false };
      canvas.style.cursor = "grabbing";
      try {
        canvas.setPointerCapture(e.pointerId); // keep the drag when it leaves the canvas
      } catch {
        // no capture (the pointer is already gone): the drag still works on the canvas
      }
    },
    { capture: true }
  );
  listen(canvas, "pointermove", (e: PointerEvent) => {
    if (!capDrag) {
      // a hand over the cap says it can be grabbed
      if (e.buttons === 0) canvas.style.cursor = onCap(e) ? "grab" : "";
      return;
    }
    if (!capDrag.moved && Math.hypot(e.clientX - capDrag.x0, e.clientY - capDrag.y0) > 5) capDrag.moved = true;
    if (!capDrag.moved) return;
    const dx = e.clientX - capDrag.x;
    const dt = Math.max(1, e.timeStamp - capDrag.t) / 1000;
    const turn = (capSpinSign * dx) / capDrag.pxPerRad;
    capTurn += turn;
    // smoothed speed, for the flick when it's let go
    capTurnV = capTurnV * 0.6 + (turn / dt) * 0.4;
    capDrag.x = e.clientX;
    capDrag.t = e.timeStamp;
  });
  const endCapDrag = (e: PointerEvent) => {
    if (!capDrag) return false;
    if (!capDrag.moved) {
      if (e.type === "pointerup") tipCap();
    } else if (introSkip || e.timeStamp - capDrag.t > 80) {
      capTurnV = 0; // held still before letting go: no flick
    }
    if (capTurnV === 0) saveCapTurn();
    capDrag = null;
    capHeld = false;
    controls.enabled = true;
    canvas.style.cursor = onCap(e) ? "grab" : "";
    return true;
  };
  listen(canvas, "pointercancel", endCapDrag);
  listen(canvas, "pointerdown", (e: PointerEvent) => {
    downAt = capDrag ? null : [e.clientX, e.clientY];
    warmUpQuack();
  });
  listen(canvas, "pointerup", (e: PointerEvent) => {
    if (endCapDrag(e)) return; // the cap took it: no quack
    if (!downAt || !duckRoot) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 5) return;
    clickRay.setFromCamera(toNdc(e.clientX, e.clientY, clickNdc), camera);
    if (clickRay.intersectObject(duckRoot, true).length) quack();
  });

  // -------------------------------------------------------------------------
  // orbit limits as sand: heavier and heavier toward each limit
  // -------------------------------------------------------------------------
  function sand(prev: number, raw: number, lo: number, hi: number, bandLo: number, bandHi: number) {
    const d = raw - prev;
    let next = raw;
    if (d > 0 && prev > hi - bandHi) {
      const t = Math.min(1, (prev - (hi - bandHi)) / bandHi);
      next = prev + d * (1 - t) * (1 - t);
    } else if (d < 0 && prev < lo + bandLo) {
      const t = Math.min(1, (lo + bandLo - prev) / bandLo);
      next = prev + d * (1 - t) * (1 - t);
    }
    return Math.min(hi, Math.max(lo, next));
  }
  function softLimits() {
    orbitOff.copy(camera.position).sub(controls.target);
    orbitS.setFromVector3(orbitOff);
    const rel = wrapAngle(orbitS.theta - frontAz);
    if (prevRel === null) {
      prevRel = rel;
      prevPhi = orbitS.phi;
    }
    const rel2 = sand(prevRel, prevRel + wrapAngle(rel - prevRel), -ORBIT_SIDE, ORBIT_SIDE, SAND_SIDE, SAND_SIDE);
    const phi2 = sand(prevPhi, orbitS.phi, ORBIT_POLAR[0], ORBIT_POLAR[1], SAND_ABOVE, SAND_BELOW);
    prevRel = rel2;
    prevPhi = phi2;
    if (rel2 === rel && phi2 === orbitS.phi) return;
    orbitS.theta = frontAz + rel2;
    orbitS.phi = phi2;
    camera.position.copy(controls.target).add(orbitOff.setFromSpherical(orbitS));
    camera.lookAt(controls.target);
  }

  // -------------------------------------------------------------------------
  // loop: only while the canvas is on screen
  // -------------------------------------------------------------------------
  function tick() {
    const t = clock.getElapsedTime();
    controls.update();
    softLimits();
    updateLightRig();
    updateGaze();
    updateBlink(t);
    updateBeak(t);
    measureMouth();
    updateIntro(t);
    renderer.render(scene, camera);
    if (readyPending) {
      readyPending = false;
      preloadQuack(); // decode the sound now, so the first click isn't late
      opts.onReady?.();
    }
  }
  const io = new IntersectionObserver(([entry]) => {
    renderer.setAnimationLoop(entry.isIntersecting ? tick : null);
  });
  io.observe(canvas);
  cleanups.push(() => io.disconnect());

  return () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    cleanups.forEach((fn) => fn());
    controls.dispose();
    scene.traverse((obj) => {
      const o = obj as THREE.Mesh;
      if (!o.isMesh) return;
      o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        (m as THREE.MeshStandardMaterial).map?.dispose();
        m.dispose();
      }
    });
    textures.forEach((t) => t.dispose());
    envTex.dispose();
    pmrem.dispose();
    mixer?.stopAllAction();
    renderer.dispose();
  };
}
