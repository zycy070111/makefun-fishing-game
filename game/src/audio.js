// Duskline sound: everything synthesized with WebAudio — no audio
// files, no network. Water lapping under it all, birds in the morning,
// and a little jingle whose brightness follows the rarity of the catch.

let ctx = null;
let master = null;
let ambientOn = false;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return true;
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.14, freq = 900, q = 0.7, delay = 0, slideTo = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.setValueAtTime(freq, t0); filter.Q.value = q;
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t0);
}

/** Gentle lapping water, started on the first user gesture. */
export function startAmbient() {
  if (!ensure() || ambientOn) return;
  ambientOn = true;
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { // brownish noise: soft, watery
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.10;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.14;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.045;
  lfo.connect(lfoGain); lfoGain.connect(g.gain);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(); lfo.start();
}

export function setMuted(muted) {
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function playCue(cue) {
  if (!ensure()) return;
  switch (cue.type) {
    case 'cast': noise(0.34, { gain: 0.10, freq: 1600, slideTo: 500 }); break;
    case 'splash': noise(cue.small ? 0.22 : 0.4, { gain: cue.small ? 0.08 : 0.16, freq: 1100, slideTo: 380 }); break;
    case 'nibble': tone(620, 0.09, { type: 'sine', gain: 0.07, slide: 160 }); break;
    case 'bite':
      tone(880, 0.13, { type: 'triangle', gain: 0.18 });
      tone(1174, 0.16, { type: 'triangle', gain: 0.18, delay: 0.09 });
      noise(0.25, { gain: 0.10, freq: 1300, slideTo: 500 });
      break;
    case 'hook': tone(330, 0.18, { type: 'triangle', gain: 0.16, slide: 220 }); break;
    case 'snap':
      noise(0.16, { gain: 0.2, freq: 2400, q: 2 });
      tone(196, 0.4, { type: 'sawtooth', gain: 0.06, slide: -90 });
      break;
    case 'escape': tone(392, 0.35, { type: 'sine', gain: 0.12, slide: -160 }); break;
    case 'coins':
      [1318, 1568, 2093].forEach((f, i) => tone(f, 0.16, { type: 'triangle', gain: 0.10, delay: i * 0.07 }));
      break;
    case 'upgrade':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.12, delay: i * 0.09 }));
      break;
    case 'dayend':
      [392, 330, 262].forEach((f, i) => tone(f, 0.5, { type: 'sine', gain: 0.12, delay: i * 0.22 }));
      break;
    case 'catch': {
      const base = [523, 587, 659, 784][cue.rarity] || 523;
      const notes = cue.golden ? [1, 1.25, 1.5, 2, 2.5] : [1, 1.25, 1.5, 2];
      notes.forEach((m, i) => tone(base * m, 0.3, { type: 'triangle', gain: 0.14, delay: i * 0.1 }));
      noise(0.3, { gain: 0.08, freq: 900, slideTo: 400 });
      break;
    }
    case 'bird':
      tone(2400 + Math.random() * 700, 0.12, { type: 'sine', gain: 0.035, slide: 500 });
      tone(2600 + Math.random() * 700, 0.1, { type: 'sine', gain: 0.03, slide: -400, delay: 0.16 });
      break;
    default: break;
  }
}
