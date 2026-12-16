// Duck quacks with Web Audio. Ported from duck-modeling/web/quack_sound.js.
//
// A real recording first: quack_3.mp3, a single quack cut from a mallard
// recording by Jonathon Jongsma (CC BY-SA 3.0, see sounds/CREDITS.txt), played
// as recorded. If it can't be loaded, a quack is made from scratch (buildQuack):
// two detuned saws for the reedy voice, a fast volume wobble for the rasp,
// three band-pass formants for the nasal vowel, and a short noise click.
//
// Nothing is fetched or set up until the visitor first presses something
// (browsers only allow sound after a user gesture anyway).

const BASE = "/assets/duck/";
const SAMPLES = ["sounds/quack_3.mp3"];
const BASE_PITCH = 450; // Hz, the voice's fundamental before the jump
const LENGTH = 0.24; // seconds, for a full-size quack
// About −24 LUFS for the recording: a nudge, well under music's level (−14).
// The made-up quack is turned down by the same amount, so the two still match.
const VOLUME = 0.12;
const SAMPLE_VOLUME = 0.3;

let ctx: AudioContext | null = null;
let master: GainNode;
let sampleOut: GainNode;
let noiseBuf: AudioBuffer;
let sampleBuffers: Promise<AudioBuffer[]> | null = null;
let decoded: AudioBuffer[] | null = null; // once sampleBuffers has settled
let lastSample = -1;
// Each recorded quack plays a little faster or slower (higher or lower), so
// repeats don't sound looped; never twice at nearly the same pitch.
const PITCH_SPREAD = 0.07; // ± playback rate
let lastRate = 1;
let muted = localStorage.getItem("duckMuted") === "1";

function setup() {
  ctx = new AudioContext();
  const comp = ctx.createDynamicsCompressor(); // keeps loud quacks from clipping
  comp.threshold.value = -18;
  comp.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(comp).connect(ctx.destination);
  sampleOut = ctx.createGain();
  sampleOut.gain.value = SAMPLE_VOLUME;
  sampleOut.connect(comp);
  loadSamples();
  noiseBuf = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.05), ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// Fetch and decode the recordings. An offline context decodes without
// needing a user gesture, so this can run as soon as the duck is on screen.
function loadSamples() {
  if (sampleBuffers) return sampleBuffers;
  const ac = ctx ?? new OfflineAudioContext(1, 1, 44100);
  sampleBuffers = Promise.all(
    SAMPLES.map((u) =>
      fetch(BASE + u)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab ? ac.decodeAudioData(ab) : null))
        .catch(() => null)
    )
  ).then((list) => (decoded = list.filter((b): b is AudioBuffer => !!b)));
  return sampleBuffers;
}

function buildQuack(ac: BaseAudioContext, dest: AudioNode, t: number, size = 1, noise: AudioBuffer | null = null) {
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const len = LENGTH * (0.7 + 0.3 * size) * rnd(0.92, 1.08);
  const f0 = BASE_PITCH * rnd(0.93, 1.07) * (1.15 - 0.15 * size);
  const end = t + len;

  const voice = ac.createGain();
  for (const detune of [-9, 9]) {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.detune.value = detune;
    o.frequency.setValueAtTime(f0 * 0.85, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.12, t + 0.035);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.95, t + len * 0.55);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.7, end);
    o.connect(voice);
    o.start(t);
    o.stop(end + 0.05);
  }

  const rasp = ac.createGain();
  rasp.gain.value = 0.65;
  const lfo = ac.createOscillator();
  lfo.type = "triangle";
  lfo.frequency.setValueAtTime(rnd(58, 72), t);
  const depth = ac.createGain();
  depth.gain.value = 0.35;
  lfo.connect(depth).connect(rasp.gain);
  lfo.start(t);
  lfo.stop(end + 0.05);
  voice.connect(rasp);

  const env = ac.createGain();
  env.gain.value = 0;
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 320;
  const formants: [[number, number, number], number, number][] = [
    [[650, 1150, 760], 5, 1.0],
    [[1550, 1900, 1500], 7, 0.7],
    [[3000, 3300, 2900], 9, 0.3]
  ];
  for (const [[fa, fb, fc], q, g] of formants) {
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = q;
    bp.frequency.setValueAtTime(fa, t);
    bp.frequency.linearRampToValueAtTime(fb, t + len * 0.3);
    bp.frequency.linearRampToValueAtTime(fc, end);
    const gain = ac.createGain();
    gain.gain.value = g * q * 0.5;
    rasp.connect(bp).connect(gain).connect(hp);
  }
  hp.connect(env).connect(dest);

  const peak = 0.55 + 0.45 * size;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.012);
  env.gain.setValueAtTime(peak, t + len * 0.35);
  env.gain.exponentialRampToValueAtTime(peak * 0.3, t + len * 0.8);
  env.gain.exponentialRampToValueAtTime(0.0005, end);

  if (noise) {
    const n = ac.createBufferSource();
    n.buffer = noise;
    const nf = ac.createBiquadFilter();
    nf.type = "bandpass";
    nf.frequency.value = 2200;
    nf.Q.value = 1.2;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.25 * peak, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    n.connect(nf).connect(ng).connect(dest);
    n.start(t);
  }
  return len;
}

function playSample(buffers: AudioBuffer[], size: number) {
  const ac = ctx!;
  let i = Math.floor(Math.random() * buffers.length);
  if (buffers.length > 1 && i === lastSample) i = (i + 1) % buffers.length;
  lastSample = i;
  const src = ac.createBufferSource();
  src.buffer = buffers[i];
  let rate = 1;
  for (let tries = 0; tries < 4; tries++) {
    rate = 1 + (Math.random() * 2 - 1) * PITCH_SPREAD;
    if (Math.abs(rate - lastRate) > PITCH_SPREAD * 0.4) break;
  }
  lastRate = rate;
  src.playbackRate.value = rate;
  const g = ac.createGain();
  g.gain.value = 0.6 + 0.4 * size;
  src.connect(g).connect(sampleOut);
  src.start(ac.currentTime + 0.005);
}

export function playQuack(size = 1) {
  if (muted) return;
  if (!ctx) setup();
  const ac = ctx!;
  if (ac.state === "suspended") ac.resume();
  const play = (buffers: AudioBuffer[]) => {
    if (buffers.length) playSample(buffers, size);
    else buildQuack(ac, master, ac.currentTime + 0.005, size, noiseBuf);
  };
  // decoded already: play now, in step with the animation, not a tick later
  if (decoded) play(decoded);
  else loadSamples().then(play);
}

/** Fetch and decode the sound ahead of the first click. */
export function preloadQuack() {
  if (!muted) loadSamples();
}

/** Set the audio up on a first press, so the recording is decoded by the time a quack is asked for. */
export function warmUpQuack() {
  if (!ctx && !muted) setup();
}

export function toggleQuackMute() {
  muted = !muted;
  localStorage.setItem("duckMuted", muted ? "1" : "0");
  return muted;
}
