import { isReducedMotion } from "./perf.js";

const KEY = "grad-sound";
const SVG = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z"/>';
const ON = SVG + '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const OFF = SVG + '<path d="m22 9-6 6m0-6 6 6"/></svg>';
let ctx, noise, mem;

const pref = () => { try { return localStorage.getItem(KEY); } catch { return mem; } };
const save = v => { mem = v; try { localStorage.setItem(KEY, v); } catch {} };
export const isSoundEnabled = () => !isReducedMotion() && pref() !== "0";
const vibe = p => { if (isSoundEnabled()) try { navigator.vibrate?.(p); } catch {} };

function ac() {
  if (!isSoundEnabled() || typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function buf(c) {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const n = Math.floor(c.sampleRate * 0.35), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return (noise = b);
}

function rustle(c, dur, f0, f1, f2, pk, q = 1.3) {
  const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf(c); f.type = "bandpass"; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.78);
  if (f2 !== f1) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(pk, t + dur * 0.22); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  s.connect(f).connect(g).connect(c.destination); s.start(t); s.stop(t + dur + 0.02);
}

function tone(c, d, dur, f0, f1, pk, a = 0.012) {
  const t = c.currentTime + d, o = c.createOscillator(), g = c.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
  g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}

export function toggleSound() {
  if (isReducedMotion()) return false;
  const on = pref() === "0";
  save(on ? "1" : "0");
  if (on) { const c = ac(); if (c) try { tone(c, 0, 0.055, 880, 1175, 0.03, 0.006); } catch {} vibe(8); }
  return on;
}

export function syncSoundButton(btn) {
  if (!btn) return;
  const on = isSoundEnabled(), lbl = on ? "صوت الصفحات مفعّل (اضغط للكتم)" : "صوت الصفحات مكتوم (اضغط للتشغيل)";
  btn.setAttribute("aria-pressed", String(on)); btn.setAttribute("aria-label", lbl);
  btn.title = lbl; btn.dataset.sound = on ? "on" : "off";
  const svg = on ? ON : OFF, old = btn.querySelector("svg");
  if (old && btn.children.length > 1) old.outerHTML = svg; else btn.innerHTML = svg;
}

export function playPageTurn() { const c = ac(); if (c) try { rustle(c, 0.17, 900, 1800, 1400, 0.055, 1.4); } catch {} vibe(10); }
export function playCoverMove() { const c = ac(); if (c) try { rustle(c, 0.22, 450, 950, 650, 0.06, 1.1); } catch {} vibe(12); }
export function playEnvelopeOpen() { const c = ac(); if (c) try { rustle(c, 0.11, 1100, 2200, 2200, 0.042, 1.6); tone(c, 0.055, 0.28, 1046.5, 1046.5, 0.045); tone(c, 0.145, 0.36, 1318.5, 1318.5, 0.045); } catch {} vibe([10, 28, 14]); }
export function playSealStamp() { const c = ac(); if (c) try { tone(c, 0, 0.09, 140, 65, 0.07, 0.007); rustle(c, 0.035, 500, 320, 320, 0.018, 0.9); } catch {} vibe(18); }
export function playSaveChime() { const c = ac(); if (c) try { tone(c, 0, 0.24, 659.25, 659.25, 0.04); tone(c, 0.11, 0.34, 830.61, 830.61, 0.04); } catch {} vibe([12, 24, 12]); }
