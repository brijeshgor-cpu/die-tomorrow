// Small synthesised sounds; no audio files to load. Created on first use, which
// is always inside a tap, as iOS requires.
import { prefs } from './store.js';

let ctx;
function audio() {
  if (!prefs.sound) return null;
  try {
    ctx ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq, at, len, vol, type = 'sine') {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

function knock(at, vol, pitch) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at, n = Math.floor(a.sampleRate * 0.03);
  const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 1.4; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination);
  s.start(t);
}

export const sound = {
  lift: () => knock(0, 0.12, 2600),
  place: () => { knock(0, 0.5, 1100); tone(190, 0, 0.07, 0.07); },
  roll: (n) => { for (let i = 0; i < n * 3; i++) knock(0.05 + i * 0.045 + Math.random() * 0.03, 0.35 * (1 - i / (n * 4)), 900 + Math.random() * 1300); },
  score: (streak) => [0, 4, 7].forEach((s, i) => tone(392 * 2 ** ((s + Math.min(streak, 4) * 2 - 2) / 12), i * 0.075, 0.5, 0.07)),
  best: () => [0, 4, 7, 12].forEach((s, i) => tone(392 * 2 ** (s / 12), i * 0.12, 0.9, 0.06)),
  tick: () => knock(0, 0.22, 1900),
  sunset: () => [7, 4, 0, -5].forEach((s, i) => tone(392 * 2 ** (s / 12), i * 0.16, 0.8, 0.06)),
  no: () => tone(150, 0, 0.1, 0.06),
};
