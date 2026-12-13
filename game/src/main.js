// Duskline browser shell: canvas sizing, mouse + keyboard input,
// the animation loop, and ?seed= / ?shot= handling. All rules live in
// engine.js; this file only translates between the player and them.

import {
  newGame, startDay, nextDay, update, press, release, setAim,
  sellAll, buyBait, buyRod, buyLantern, selectBait, W, H,
} from './engine.js';
import { render } from './render.js';
import { PRESETS } from './presets.js';
import { playCue, startAmbient, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;
const shot = params.get('shot');

let g = shot && PRESETS[shot] ? PRESETS[shot]() : newGame(seed);
let buttons = [];
let hover = null;
let holding = false;       // mouse button or Space currently down
let mouse = { x: 0, y: 0 };
let last = performance.now();
let birdIn = 6;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

/** Map a client point into stage coordinates (letterboxed 1280x720). */
function toStage(clientX, clientY) {
  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return {
    x: (clientX * dpr - ox) / scale,
    y: (clientY * dpr - oy) / scale,
  };
}

function announce() {
  if (status) {
    status.textContent = g.phase === 'bite'
      ? 'A fish is biting — strike now!'
      : g.lastCatch && g.phase === 'caught'
        ? `Caught ${g.lastCatch.name}, worth ${g.lastCatch.value} coins.`
        : '';
  }
}

function activate(id) {
  startAmbient();
  if (id === 'start') startDay(g);
  else if (id === 'shop') { if (g.screen === 'play') g.screen = 'shop'; }
  else if (id === 'close-shop') g.screen = 'play';
  else if (id === 'help') { if (g.screen === 'play') g.screen = 'help'; }
  else if (id === 'close-help') g.screen = 'play';
  else if (id === 'sell') sellAll(g);
  else if (id === 'buy-rod') buyRod(g);
  else if (id === 'buy-lantern') buyLantern(g);
  else if (id === 'next-day') nextDay(g);
  else if (id.startsWith('buy-bait:')) buyBait(g, id.slice(9));
  else if (id.startsWith('bait:')) selectBait(g, id.slice(5));
}

canvas.addEventListener('pointermove', (e) => {
  mouse = toStage(e.clientX, e.clientY);
  hover = null;
  for (const b of buttons) {
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) hover = b.id;
  }
  canvas.style.cursor = hover ? 'pointer' : 'crosshair';
  // Aim follows the mouse across the water.
  if (g.screen === 'play') setAim(g, (mouse.x - 470) / 740);
});

canvas.addEventListener('pointerdown', (e) => {
  mouse = toStage(e.clientX, e.clientY);
  startAmbient();
  for (const b of buttons) {
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
      activate(b.id);
      return;
    }
  }
  if (g.screen === 'play') {
    holding = true;
    press(g);
  }
});

addEventListener('pointerup', () => {
  if (holding) { holding = false; release(g); }
});

const BAIT_KEYS = { 1: 'crumb', 2: 'worm', 3: 'glow' };
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  startAmbient();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (g.screen === 'title') startDay(g);
    else if (g.screen === 'dayend') nextDay(g);
    else if (g.screen === 'play') { holding = true; press(g); }
  } else if (k === 'arrowleft' || k === 'a') setAim(g, g.aim - 0.07);
  else if (k === 'arrowright' || k === 'd') setAim(g, g.aim + 0.07);
  else if (BAIT_KEYS[k]) selectBait(g, BAIT_KEYS[k]);
  else if (k === 'b') { if (g.screen === 'play') g.screen = 'shop'; else if (g.screen === 'shop') g.screen = 'play'; }
  else if (k === 'h') { if (g.screen === 'play') g.screen = 'help'; else if (g.screen === 'help') g.screen = 'play'; }
  else if (k === 'escape') { if (g.screen === 'shop' || g.screen === 'help') g.screen = 'play'; }
  else if (k === 'p') g.paused = !g.paused;
  else if (k === 'm') { g.muted = !g.muted; setMuted(g.muted); }
  else if (k === 'r' && g.screen === 'play') startDay(g);
});
addEventListener('keyup', (e) => {
  if (e.key === ' ' && holding) { holding = false; release(g); }
});

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // A ?shot= state stays frozen in its phase but alive in its water:
  // tick the ambient clock without advancing the rules.
  if (shot && PRESETS[shot]) {
    g.tick += dt;
    for (const r of g.ripples) { r.r += 46 * dt; r.a -= dt * 0.55; }
    g.ripples = g.ripples.filter((r) => r.a > 0);
  } else {
    update(g, dt, holding);
  }
  for (const cue of g.events.splice(0)) playCue(cue);
  birdIn -= dt;
  if (birdIn <= 0) {
    birdIn = 7 + Math.random() * 11;
    if (!g.muted && g.screen === 'play' && g.clock < 11 && g.weather.id !== 'drizzle') playCue({ type: 'bird' });
  }
  announce();

  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  ctx.fillStyle = '#101c28';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  buttons = render(ctx, g, { hover, mouse });
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
