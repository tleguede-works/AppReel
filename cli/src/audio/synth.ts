/**
 * Sound made by appreel itself: a background track composed for the video's length, and the sounds of
 * the hand (clicks, keystrokes) and of transitions. Pure and seeded: the same video always gets the
 * same sound, and nothing is downloaded or licensed.
 */
import { seeded } from "../capture/human.js";

export const RATE = 48000;
export type Stereo = { l: Float32Array; r: Float32Array };

const TAU = Math.PI * 2;
const midi = (m: number) => 440 * 2 ** ((m - 69) / 12);

function stereo(durS: number): Stereo {
  const n = Math.max(1, Math.ceil(durS * RATE));
  return { l: new Float32Array(n), r: new Float32Array(n) };
}

/** Adds a mono signal into a stereo buffer at `atS`, panned in [-1, 1] (equal power). */
function add(out: Stereo, sig: Float32Array, atS: number, gain: number, pan = 0): void {
  const start = Math.round(atS * RATE);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < sig.length; i += 1) {
    const j = start + i;
    if (j < 0) continue;
    if (j >= out.l.length) break;
    out.l[j]! += sig[i]! * gl;
    out.r[j]! += sig[i]! * gr;
  }
}

/** One-pole low-pass in place, cutoff in Hz. */
function lowpass(sig: Float32Array, hz: number): Float32Array {
  const a = 1 - Math.exp((-TAU * hz) / RATE);
  let y = 0;
  for (let i = 0; i < sig.length; i += 1) sig[i] = y += a * (sig[i]! - y);
  return sig;
}

function highpass(sig: Float32Array, hz: number): Float32Array {
  const a = 1 - Math.exp((-TAU * hz) / RATE);
  let y = 0;
  for (let i = 0; i < sig.length; i += 1) {
    y += a * (sig[i]! - y);
    sig[i] = sig[i]! - y;
  }
  return sig;
}

function noise(n: number, rand: () => number): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = rand() * 2 - 1;
  return out;
}

/** Schroeder reverb (four combs, two all-passes), returns the wet signal. */
function reverb(dry: Float32Array, offset: number): Float32Array {
  const wet = new Float32Array(dry.length);
  const combs = [1557, 1617, 1491, 1422].map((d) => Math.round((d + offset) * (RATE / 44100)));
  for (const d of combs) {
    const buf = new Float32Array(d);
    let k = 0;
    let damp = 0;
    for (let i = 0; i < dry.length; i += 1) {
      const y = buf[k]!;
      damp = y * 0.75 + damp * 0.25;
      buf[k] = dry[i]! + damp * 0.8;
      wet[i]! += y * 0.25;
      k = (k + 1) % d;
    }
  }
  for (const d of [225, 556].map((x) => Math.round((x + offset) * (RATE / 44100)))) {
    const buf = new Float32Array(d);
    let k = 0;
    for (let i = 0; i < wet.length; i += 1) {
      const b = buf[k]!;
      const x = wet[i]!;
      buf[k] = x + b * 0.5;
      wet[i] = b - x * 0.5;
      k = (k + 1) % d;
    }
  }
  return wet;
}

export type MusicStyle = { bpm: number; drums: boolean; pluckDecayS: number };

/** Am – F – C – G: warm, unobtrusive, resolves on every loop. */
const BARS = [
  { pad: [57, 60, 64], bass: 45 },
  { pad: [53, 57, 60], bass: 41 },
  { pad: [55, 60, 64], bass: 48 },
  { pad: [55, 59, 62], bass: 43 },
];
const ARP = [0, 1, 2, 3, 2, 1, 0, 1];

/** A background track exactly `durS` long, faded in and out. */
export function musicTrack(durS: number, style: MusicStyle, seed: string): Stereo {
  const rand = seeded(`music:${seed}`);
  const out = stereo(durS);
  const beat = 60 / style.bpm;
  const bar = beat * 4;
  const send = new Float32Array(out.l.length);
  const bars = Math.ceil(durS / bar) + 1;
  for (let b = 0; b < bars; b += 1) {
    const chord = BARS[b % BARS.length]!;
    const t0 = b * bar;
    // Pad: each chord tone as a soft, slightly detuned, harmonic-poor tone.
    chord.pad.forEach((note, v) => {
      const len = Math.round((bar + 0.9) * RATE);
      const sig = new Float32Array(len);
      const f = midi(note);
      for (let i = 0; i < len; i += 1) {
        const t = i / RATE;
        const env = Math.min(1, t / 0.9) * (t > bar ? Math.max(0, 1 - (t - bar) / 0.9) : 1);
        let s = 0;
        for (let h = 1; h <= 4; h += 1) {
          const amp = 1 / h ** 1.7;
          s += amp * (Math.sin(TAU * f * h * 1.0035 * t + v) + Math.sin(TAU * f * h * 0.9965 * t + h));
        }
        sig[i] = s * env * 0.5;
      }
      lowpass(sig, 1600);
      add(out, sig, t0, 0.05, (v - 1) * 0.35);
      for (let i = 0; i < len && Math.round(t0 * RATE) + i < send.length; i += 1) send[Math.round(t0 * RATE) + i]! += sig[i]! * 0.02;
    });
    // Bass on beats 1, 3 and the "and" of 4.
    for (const at of [0, 2, 3.5]) {
      const len = Math.round(beat * 1.6 * RATE);
      const sig = new Float32Array(len);
      const f = midi(chord.bass);
      for (let i = 0; i < len; i += 1) {
        const t = i / RATE;
        const env = Math.min(1, t / 0.012) * Math.exp(-t / 0.42);
        sig[i] = Math.tanh(1.6 * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t))) * env;
      }
      add(out, sig, t0 + at * beat, at === 0 ? 0.13 : 0.1);
    }
    // Plucked arpeggio, in eighths, an octave above the pad.
    const tones = [...chord.pad, chord.pad[0]! + 12];
    ARP.forEach((idx, k) => {
      const len = Math.round(style.pluckDecayS * 5 * RATE);
      const sig = new Float32Array(len);
      const f = midi(tones[idx]! + 12);
      for (let i = 0; i < len; i += 1) {
        const t = i / RATE;
        const env = Math.min(1, t / 0.004) * Math.exp(-t / style.pluckDecayS);
        sig[i] = (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t) + 0.1 * Math.sin(TAU * 3 * f * t)) * env;
      }
      const at = t0 + (k * beat) / 2;
      const gain = (k % 2 ? 0.03 : 0.042) * (0.85 + rand() * 0.3);
      add(out, sig, at, gain, k % 2 ? 0.4 : -0.4);
      const s0 = Math.round(at * RATE);
      for (let i = 0; i < len && s0 + i < send.length; i += 1) send[s0 + i]! += sig[i]! * gain * 0.7;
    });
    if (!style.drums || b === 0) continue;
    // Drums from the second bar: soft kick, clap, shaker.
    for (const at of [0, 2]) {
      const len = Math.round(0.4 * RATE);
      const sig = new Float32Array(len);
      let ph = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / RATE;
        ph += (TAU * (46 + 80 * Math.exp(-t / 0.03))) / RATE;
        sig[i] = Math.sin(ph) * Math.exp(-t / 0.2);
      }
      add(out, sig, t0 + at * beat, 0.24);
    }
    for (const at of [1, 3]) {
      const sig = highpass(lowpass(lowpass(noise(Math.round(0.3 * RATE), rand), 3200), 3200), 700);
      for (let i = 0; i < sig.length; i += 1) sig[i]! *= Math.exp(-i / RATE / 0.06);
      add(out, sig, t0 + at * beat, 0.07);
      const s0 = Math.round((t0 + at * beat) * RATE);
      for (let i = 0; i < sig.length && s0 + i < send.length; i += 1) send[s0 + i]! += sig[i]! * 0.04;
    }
    for (let k = 0; k < 8; k += 1) {
      const sig = highpass(noise(Math.round(0.08 * RATE), rand), 7000);
      for (let i = 0; i < sig.length; i += 1) sig[i]! *= Math.exp(-i / RATE / 0.016);
      add(out, lowpass(sig, 11000), t0 + (k * beat) / 2, k % 2 ? 0.04 : 0.022, 0.25);
    }
  }
  const wl = reverb(send, 0);
  const wr = reverb(send, 23);
  const fadeIn = 1.2 * RATE;
  const fadeOut = 2.5 * RATE;
  let peak = 0;
  for (let i = 0; i < out.l.length; i += 1) {
    const env = Math.min(1, i / fadeIn, (out.l.length - i) / fadeOut);
    out.l[i] = Math.tanh((out.l[i]! + wl[i]! * 6) * 1.2) * env;
    out.r[i] = Math.tanh((out.r[i]! + wr[i]! * 6) * 1.2) * env;
    peak = Math.max(peak, Math.abs(out.l[i]!), Math.abs(out.r[i]!));
  }
  const norm = peak > 0 ? 0.8 / peak : 1;
  for (let i = 0; i < out.l.length; i += 1) {
    out.l[i]! *= norm;
    out.r[i]! *= norm;
  }
  return out;
}

export type SoundEvent = { kind: "click" | "key" | "whoosh"; atS: number; pan?: number };

function click(rand: () => number): Float32Array {
  const len = Math.round(0.06 * RATE);
  const sig = new Float32Array(len);
  const n = highpass(noise(len, rand), 2500);
  const body = 1000 + rand() * 250;
  for (let i = 0; i < len; i += 1) {
    const t = i / RATE;
    sig[i] = n[i]! * Math.exp(-t / 0.0018) * 0.9 + Math.sin(TAU * 3100 * t) * Math.exp(-t / 0.004) * 0.5 + Math.sin(TAU * body * t) * Math.exp(-t / 0.011) * 0.35;
  }
  return sig;
}

function key(rand: () => number): Float32Array {
  const len = Math.round(0.07 * RATE);
  const n = lowpass(highpass(noise(len, rand), 1800), 5200);
  const thock = 190 + rand() * 70;
  const sig = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i / RATE;
    sig[i] = n[i]! * Math.exp(-t / 0.005) * 0.8 + Math.sin(TAU * thock * t) * Math.exp(-t / 0.014) * 0.45;
  }
  return sig;
}

/** Air moving past: noise through a band-pass that sweeps up then down, 0.6 s. */
function whoosh(rand: () => number): Float32Array {
  const len = Math.round(0.62 * RATE);
  const n = noise(len, rand);
  const sig = new Float32Array(len);
  let low = 0;
  let band = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    const fc = 350 + 2600 * Math.sin(Math.PI * u) ** 2;
    const f = 2 * Math.sin((Math.PI * fc) / RATE);
    const high = n[i]! - low - 0.9 * band;
    band += f * high;
    low += f * band;
    sig[i] = band * Math.sin(Math.PI * u) ** 2;
  }
  return sig;
}

/** The hand and transition sounds placed on the video's timeline. */
export function soundsTrack(durS: number, events: SoundEvent[], seed: string): Stereo {
  const rand = seeded(`sounds:${seed}`);
  const out = stereo(durS);
  for (const e of events) {
    if (e.kind === "click") {
      add(out, click(rand), e.atS, 0.55, e.pan ?? 0);
      add(out, click(rand), e.atS + 0.085, 0.3, e.pan ?? 0);
    } else if (e.kind === "key") {
      add(out, key(rand), e.atS, 0.32 * (0.75 + rand() * 0.5), (e.pan ?? 0) + (rand() - 0.5) * 0.2);
    } else {
      const w = whoosh(rand);
      // Pan sweeps left to right across the transition.
      const half = Math.floor(w.length / 2);
      add(out, w.subarray(0, half), e.atS - 0.31, 0.5, -0.5);
      add(out, w.subarray(half), e.atS - 0.31 + half / RATE, 0.5, 0.5);
    }
  }
  return out;
}

/** 16-bit PCM stereo WAV. */
export function wav(s: Stereo): Buffer {
  const n = s.l.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i += 1) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s.l[i]!)) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s.r[i]!)) * 32767), 46 + i * 4);
  }
  return buf;
}
