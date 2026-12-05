// audio.js — one job: bleeps. WebAudio only, no files, no network.
// Headless screenshot runs have no audio — every call is guarded.
let ctx = null;
let muted = false;

function ac() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch (e) {
    muted = true;
    return null;
  }
}

function beep(freq, dur, type = 'sine', gain = 0.05) {
  const c = ac();
  if (!c) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + dur);
  } catch (e) { /* audio is decoration, never fatal */ }
}

export const sfx = {
  scan() { beep(880, 0.18, 'sine'); setTimeout(() => beep(1320, 0.22, 'sine'), 90); },
  pickup() { beep(660, 0.12, 'triangle'); setTimeout(() => beep(990, 0.16, 'triangle'), 80); },
  dock() { beep(440, 0.15, 'sine'); setTimeout(() => beep(550, 0.2, 'sine'), 110); },
  slingshot() { beep(330, 0.3, 'sawtooth', 0.03); setTimeout(() => beep(660, 0.3, 'sine', 0.04), 120); },
  warn() { beep(220, 0.25, 'square', 0.03); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle'), i * 140)); },
  toggleMute() { muted = !muted; return muted; },
};
