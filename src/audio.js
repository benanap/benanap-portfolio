// Synthesised violin using the Web Audio API. No samples.
// Voice: two slightly detuned sawtooth oscillators with gentle vibrato,
// through a lowpass filter and a couple of body resonances, with a soft
// attack. Filtered noise adds quiet bow hiss while a stroke is moving.

import { midiToFreq } from './notes.js';

let ctx = null;
let master = null;
let dry = null;
let noiseBuffer = null;
let voice = null;
let muted = false;

function makeNoiseBuffer(c) {
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// A short, dark room reverb from decaying noise.
function makeImpulse(c, seconds = 1.6) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

/** Create or resume the audio context. Call from a user gesture. */
export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;

    dry = ctx.createGain();
    dry.gain.value = 1;
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.22;

    dry.connect(comp);
    dry.connect(reverb);
    reverb.connect(wet);
    wet.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);
    noiseBuffer = makeNoiseBuffer(ctx);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.03);
}

export function isMuted() {
  return muted;
}

/** Start a bowed note. Any previous note is released. */
export function startNote(midi) {
  if (!unlockAudio()) return;
  stopNote();
  const t = ctx.currentTime;
  const freq = midiToFreq(midi);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.32, t + 0.09); // soft attack

  // Lowpass that opens a little with bow speed.
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(5200, 1800 + freq * 2.2);
  lp.Q.value = 0.9;

  // Body resonances give a woody, violin-like colour.
  const body1 = ctx.createBiquadFilter();
  body1.type = 'peaking';
  body1.frequency.value = 290;
  body1.Q.value = 2.5;
  body1.gain.value = 5;
  const body2 = ctx.createBiquadFilter();
  body2.type = 'peaking';
  body2.frequency.value = 2900;
  body2.Q.value = 1.6;
  body2.gain.value = 4;
  const nasal = ctx.createBiquadFilter();
  nasal.type = 'peaking';
  nasal.frequency.value = 1500;
  nasal.Q.value = 1.4;
  nasal.gain.value = -4;

  const oscA = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscA.frequency.value = freq;
  const oscB = ctx.createOscillator();
  oscB.type = 'sawtooth';
  oscB.frequency.value = freq;
  oscB.detune.value = 6;
  const mix = ctx.createGain();
  mix.gain.value = 0.5;

  // Slight vibrato that fades in after the attack.
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.4;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0, t);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.0045, t + 0.45);
  lfo.connect(lfoDepth);
  lfoDepth.connect(oscA.frequency);
  lfoDepth.connect(oscB.frequency);

  oscA.connect(mix);
  oscB.connect(mix);
  mix.connect(lp);
  lp.connect(body1);
  body1.connect(nasal);
  nasal.connect(body2);
  body2.connect(out);
  out.connect(dry);

  // Quiet bow noise, scaled by bow speed.
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 3200;
  bp.Q.value = 0.7;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0, t);
  noiseGain.gain.linearRampToValueAtTime(0.018, t + 0.05);
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(dry);

  for (const s of [oscA, oscB, lfo, noise]) s.start(t);
  voice = { out, lp, noiseGain, sources: [oscA, oscB, lfo, noise], baseCutoff: lp.frequency.value };
}

/** Bow speed from 0 (still) to 1 (fast). Shapes loudness, brightness and hiss. */
export function setBowSpeed(speed) {
  if (!voice || !ctx) return;
  const s = Math.max(0, Math.min(1, speed));
  const t = ctx.currentTime;
  voice.out.gain.setTargetAtTime(0.12 + s * 0.3, t, 0.06);
  voice.lp.frequency.setTargetAtTime(voice.baseCutoff * (0.75 + s * 0.6), t, 0.08);
  voice.noiseGain.gain.setTargetAtTime(0.006 + s * 0.022, t, 0.05);
}

/** Release the current note with a short decay. */
export function stopNote() {
  if (!voice || !ctx) return;
  const v = voice;
  voice = null;
  const t = ctx.currentTime;
  v.out.gain.cancelScheduledValues(t);
  v.out.gain.setTargetAtTime(0, t, 0.07);
  v.noiseGain.gain.cancelScheduledValues(t);
  v.noiseGain.gain.setTargetAtTime(0, t, 0.03);
  for (const s of v.sources) s.stop(t + 0.6);
}
