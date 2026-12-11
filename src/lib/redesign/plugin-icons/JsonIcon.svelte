<script lang="ts">
  // JSON to Figma: the mask watches. At rest its pupils follow the cursor.
  // Hovered, it leans in close to the camera, filling the tile with its head
  // tilted, and keeps looking around: at the cursor mostly, glancing off now
  // and then. It blinks now and then, more often when hovered.
  import { Spring } from "svelte/motion";
  import type { Look } from "./types";
  let { active = false, look = { x: 0, y: 0 } }: { active?: boolean; look?: Look } = $props();

  const reduced =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp = (v: number, most = 1) => Math.max(-most, Math.min(most, v));
  const FOCUS = { x: 54, y: 56 }; // between the eyes: where it zooms in
  const ZOOM = 1.55; // the face just fits across the tile, a sliver of purple each side
  const TILT = 9; // degrees

  // the close-up: how near it leans and which way its head tips
  const near = new Spring(0, { stiffness: 0.08, damping: 0.45 });
  const tilt = new Spring(0, { stiffness: 0.06, damping: 0.35 });
  // which side it tips toward; it changes its mind now and then
  let side = $state(1);
  $effect(() => {
    near.set(active ? 1 : 0, { instant: reduced });
  });
  $effect(() => {
    // tip toward the cursor's side, unless it's right in the middle
    if (Math.abs(look.x) > 0.06) side = look.x > 0 ? 1 : -1;
  });
  $effect(() => {
    tilt.set(active ? side * TILT : 0, { instant: reduced });
  });

  // where it looks: the cursor, or now and then somewhere else
  let glance = $state<{ x: number; y: number } | null>(null);
  $effect(() => {
    if (!active || reduced) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        const a = Math.random() * Math.PI * 2;
        glance = { x: Math.cos(a), y: Math.sin(a) * 0.7 };
        timer = setTimeout(() => {
          glance = null;
          next();
        }, 450 + Math.random() * 450);
      }, 1200 + Math.random() * 1600);
    };
    next();
    return () => {
      clearTimeout(timer);
      glance = null;
    };
  });
  // hovered, the cursor stays within the icon (a look of about ±0.3), so
  // the eyes follow it more keenly then
  const gaze = $derived.by(() => {
    if (glance) return glance;
    const gain = active ? 3.5 : 1;
    return { x: clamp(look.x * gain), y: clamp(look.y * gain) };
  });
  const eyes = new Spring({ x: 0, y: 0 }, { stiffness: 0.25, damping: 0.6 });
  $effect(() => {
    eyes.set({ x: gaze.x * 3.6, y: gaze.y * 2 }, { instant: reduced });
  });

  // leaning in, the head also drifts a little toward the cursor
  const face = $derived.by(() => {
    const k = near.current;
    const s = 1 + (ZOOM - 1) * k;
    const dx = clamp(look.x * 3) * 1 * k;
    const dy = clamp(look.y * 3) * 1.5 * k;
    return `translate(${FOCUS.x + dx} ${FOCUS.y + dy}) rotate(${tilt.current}) scale(${s}) translate(${-FOCUS.x} ${-FOCUS.y})`;
  });
</script>

<div class="icon" class:active>
<svg width="108" height="108" viewBox="0 0 108 108" fill="none" aria-hidden="true">
<g>
<g>
<path d="M0 22C0 9.84974 9.84974 0 22 0H86C98.1503 0 108 9.84974 108 22V86C108 98.1503 98.1503 108 86 108H22C9.84974 108 0 98.1503 0 86V22Z" fill="url(#jf-bg)"/>
<g clip-path="url(#jf-tile)"><g transform={face}>
<path d="M54.0001 11.1205C45.8274 11.038 30.5088 15.1774 25.1281 31.5802C18.7744 50.9493 23.3061 72.1286 30.5475 82.0846C35.4929 88.8841 43.3829 96.1859 54.0001 96.1859C64.6173 96.1859 72.5073 88.8841 77.4527 82.0846C84.6941 72.1286 89.2258 50.9493 82.872 31.5802C77.4914 15.1774 62.1728 11.038 54.0001 11.1205Z" fill-rule="evenodd" clip-rule="evenodd" fill="#D7C4FF"/>
<g>
<g>
<path d="M76.4041 51.8669C75.9792 47.4141 59.8144 51.2283 61.4437 55.0707C62.4286 57.3937 66.5445 59.8383 70.2521 59.3881C73.8438 58.952 76.829 56.3195 76.4041 51.8669Z" fill-rule="evenodd" clip-rule="evenodd" fill="black"/>
<path d="M61.4437 55.0707L60.5232 55.4639L61.4437 55.0707ZM70.2521 59.3881L70.3695 60.3811L70.2521 59.3881ZM61.4437 55.0707L60.5232 55.4639C60.1681 54.6264 60.33 53.8037 60.7519 53.1223C61.1507 52.4783 61.7899 51.934 62.4969 51.481C63.9217 50.5682 65.9244 49.836 67.9366 49.3823C69.9485 48.9287 72.0856 48.7273 73.7944 48.9573C74.645 49.0717 75.4691 49.3032 76.1221 49.7313C76.8065 50.18 77.3123 50.8577 77.3993 51.7688L76.4041 51.8669L75.4089 51.965C75.3896 51.7629 75.2974 51.5858 75.0228 51.4058C74.7168 51.2052 74.221 51.0341 73.5219 50.94C72.1312 50.7529 70.2492 50.9103 68.3704 51.3339C66.492 51.7575 64.7324 52.421 63.5713 53.1649C62.9854 53.5403 62.6256 53.8896 62.4506 54.1722C62.2988 54.4174 62.3119 54.5545 62.3641 54.6776L61.4437 55.0707ZM70.2521 59.3881L70.3695 60.3811C68.2688 60.6362 66.1099 60.0708 64.3615 59.1561C62.6379 58.2543 61.1405 56.9198 60.5232 55.4639L61.4437 55.0707L62.3641 54.6776C62.7318 55.5446 63.7848 56.5939 65.2922 57.3826C66.775 58.1584 68.5277 58.5902 70.1346 58.3951L70.2521 59.3881ZM76.4041 51.8669L77.3993 51.7688C77.6363 54.2524 76.9208 56.3077 75.5763 57.8018C74.2462 59.2798 72.3647 60.1388 70.3695 60.3811L70.2521 59.3881L70.1346 58.3951C71.7311 58.2012 73.1381 57.526 74.0923 56.4656C75.0322 55.4212 75.5968 53.9341 75.4089 51.965L76.4041 51.8669Z" fill="black"/>
</g>
</g>
<g>
<g>
<path d="M32.5774 51.8669C33.0023 47.4141 49.1671 51.2283 47.5378 55.0707C46.5528 57.3937 42.437 59.8383 38.7294 59.3881C35.1377 58.952 32.1524 56.3195 32.5774 51.8669Z" fill-rule="evenodd" clip-rule="evenodd" fill="black"/>
<path d="M47.5378 55.0707L48.4583 55.4639L47.5378 55.0707ZM38.7294 59.3881L38.612 60.3811L38.7294 59.3881ZM47.5378 55.0707L48.4583 55.4639C48.8134 54.6264 48.6515 53.8037 48.2295 53.1223C47.8307 52.4783 47.1916 51.934 46.4845 51.481C45.0597 50.5682 43.057 49.836 41.0448 49.3823C39.0329 48.9287 36.8958 48.7273 35.1871 48.9573C34.3364 49.0717 33.5123 49.3032 32.8593 49.7313C32.175 50.18 31.6691 50.8577 31.5822 51.7688L32.5774 51.8669L33.5725 51.965C33.5918 51.7629 33.6841 51.5858 33.9587 51.4058C34.2647 51.2052 34.7604 51.0341 35.4596 50.94C36.8503 50.7529 38.7322 50.9103 40.611 51.3339C42.4895 51.7575 44.249 52.421 45.4101 53.1649C45.9961 53.5403 46.3558 53.8896 46.5308 54.1722C46.6827 54.4174 46.6695 54.5545 46.6173 54.6776L47.5378 55.0707ZM38.7294 59.3881L38.612 60.3811C40.7126 60.6362 42.8716 60.0708 44.6199 59.1561C46.3436 58.2543 47.8409 56.9198 48.4583 55.4639L47.5378 55.0707L46.6173 54.6776C46.2497 55.5446 45.1966 56.5939 43.6892 57.3826C42.2065 58.1584 40.4538 58.5902 38.8468 58.3951L38.7294 59.3881ZM32.5774 51.8669L31.5822 51.7688C31.3452 54.2524 32.0607 56.3077 33.4052 57.8018C34.7353 59.2798 36.6167 60.1388 38.612 60.3811L38.7294 59.3881L38.8468 58.3951C37.2503 58.2012 35.8433 57.526 34.8891 56.4656C33.9493 55.4212 33.3846 53.9341 33.5725 51.965L32.5774 51.8669Z" fill="black"/>
</g>
</g>
<g>
<g>
<path d="M25.4083 63.0478H23.1292V61.3555H25.4083C29.6142 61.3555 33.0237 64.765 33.0237 68.9709V72.9334H31.3314V68.9709C31.3314 65.6997 28.6795 63.0478 25.4083 63.0478Z" fill-rule="evenodd" clip-rule="evenodd" fill="black"/>
<path d="M83.1241 63.0478H85.4033V61.3555H83.1241C78.9183 61.3555 75.5087 64.765 75.5087 68.9709V72.9334H77.201V68.9709C77.201 65.6997 79.8529 63.0478 83.1241 63.0478Z" fill-rule="evenodd" clip-rule="evenodd" fill="black"/>
</g>
</g>
<g class="pupils" style:transform="translate({eyes.current.x}px, {eyes.current.y}px)"><ellipse cx="69.416" cy="54.2596" rx="1.94118" ry="1.97753" fill="white"/>
<ellipse cx="39.4412" cy="54.2596" rx="1.94118" ry="1.97753" fill="white"/></g>
<g>
<g>
<ellipse cx="49.2856" cy="38.7525" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="58.7143" cy="38.7525" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="68.1428" cy="38.7525" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="39.8571" cy="38.7525" rx="1.71429" ry="1.74257" fill="black"/>
</g>
</g>
<g>
<g>
<ellipse cx="50.143" cy="81.4455" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="58.7143" cy="81.4455" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="67.2858" cy="81.4455" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="41.5715" cy="81.4455" rx="1.71429" ry="1.74257" fill="black"/>
</g>
</g>
<g>
<g>
<ellipse cx="49.2856" cy="30.9109" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="58.7143" cy="30.9109" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="68.1428" cy="30.9109" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="39.8571" cy="30.9109" rx="1.71429" ry="1.74257" fill="black"/>
</g>
</g>
<g>
<g>
<ellipse cx="50.143" cy="73.604" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="58.7143" cy="73.604" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="67.2858" cy="73.604" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="41.5715" cy="73.604" rx="1.71429" ry="1.74257" fill="black"/>
</g>
</g>
<g>
<g>
<ellipse cx="50.143" cy="65.7624" rx="1.71429" ry="1.74257" fill="black"/>
</g>
<g>
<ellipse cx="58.7143" cy="65.7624" rx="1.71429" ry="1.74257" fill="black"/>
</g>
</g>
</g>
</g>
</g>
</g>
<defs>
<clipPath id="jf-tile">
<path d="M0 22C0 9.84974 9.84974 0 22 0H86C98.1503 0 108 9.84974 108 22V86C108 98.1503 98.1503 108 86 108H22C9.84974 108 0 98.1503 0 86V22Z"/>
</clipPath>
<linearGradient id="jf-bg" x1="54" y1="0" x2="54" y2="108" gradientUnits="userSpaceOnUse">
<stop stop-color="#694BBC"/>
<stop offset="1" stop-color="#44298E"/>
</linearGradient>
</defs>
</svg>
</div>

<style>
  .icon :global(svg) {
    display: block;
    overflow: visible;
  }

  .icon :global(.pupils) {
    transform-box: fill-box;
    transform-origin: center;
    animation: blink 4.6s 1.1s infinite;
  }

  .icon.active :global(.pupils) {
    animation: blink 2.4s 0.4s infinite;
  }

  @keyframes blink {
    0%, 92%, 100% { scale: 1 1; }
    95% { scale: 1 0.1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .icon :global(.pupils),
    .icon.active :global(.pupils) {
      animation: none;
    }
  }
</style>
