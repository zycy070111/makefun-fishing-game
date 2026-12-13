// Duskline rendering: every screen drawn to a 1280x720 canvas with
// plain 2D calls — no images, no gradients, no transforms, so the
// headless screenshot tools can record and rasterize the identical
// draw calls a browser paints. Colours are interpolated by the in-game
// clock, so dawn, noon, golden hour and last light are one scene
// wearing four skies. render() returns the clickable hit-regions.

import { W, H, WATER_Y, ROD_TIP, BAITS, RODS, RARITIES, creelValue, dayWorth, clockLabel, dayGrade } from './engine.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, "Segoe UI", sans-serif';

// --- small helpers ----------------------------------------------------------

function hexRgb(color) {
  if (color.startsWith('rgb')) {
    return color.match(/[\d.]+/g).slice(0, 3).map(Number);
  }
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = hexRgb(a); const B = hexRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function fillRR(ctx, x, y, w, h, r, color, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color; rr(ctx, x, y, w, h, r); ctx.fill(); ctx.globalAlpha = 1;
}
function circle(ctx, x, y, r, color, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}
function ellipse(ctx, x, y, rx, ry, color, alpha = 1, rot = 0) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}
function poly(ctx, pts, color, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
}
function line(ctx, pts, color, width = 2, alpha = 1) {
  ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke(); ctx.globalAlpha = 1;
}
function text(ctx, s, x, y, size, color, align = 'left', weight = 400, font = SANS, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
  ctx.globalAlpha = 1;
}

// --- sky palettes by hour ---------------------------------------------------

const SKIES = [
  { h: 6, top: '#5d6fa8', mid: '#c98a7d', low: '#f4c48a', sun: '#ffd9a0', far: '#5b6b8c', near: '#3c4a63', wTop: '#7d94a8', wDeep: '#2e4a5e' },
  { h: 9, top: '#6db3e0', mid: '#a8d4ec', low: '#e8f2e2', sun: '#fff3c4', far: '#7d9bb5', near: '#4a6b57', wTop: '#5f9db8', wDeep: '#1f546e' },
  { h: 13, top: '#4f9fd8', mid: '#93cdec', low: '#dff0e8', sun: '#fff8d8', far: '#7298b0', near: '#40634f', wTop: '#4d97b5', wDeep: '#17506e' },
  { h: 17, top: '#5d8fc4', mid: '#b5c8d8', low: '#f2d9a8', sun: '#ffe9b0', far: '#66799b', near: '#3d5a4a', wTop: '#55889f', wDeep: '#1d4a5e' },
  { h: 19, top: '#4a4a86', mid: '#b45f7d', low: '#f2995c', sun: '#ffb347', far: '#4c4a72', near: '#2e3d4a', wTop: '#6d6d96', wDeep: '#232c4e' },
  { h: 20, top: '#2c2c58', mid: '#6d4470', low: '#c96a5c', sun: '#ff9a5c', far: '#33335c', near: '#1f2c3a', wTop: '#454a78', wDeep: '#141c38' },
  { h: 21, top: '#141432', mid: '#2c2c52', low: '#4a3a5c', sun: '#e8ecf4', far: '#1d1d3d', near: '#121e2a', wTop: '#262c52', wDeep: '#0a1026' },
];

function skyAt(clock) {
  let a = SKIES[0]; let b = SKIES[SKIES.length - 1];
  for (let i = 0; i < SKIES.length - 1; i++) {
    if (clock >= SKIES[i].h && clock <= SKIES[i + 1].h) { a = SKIES[i]; b = SKIES[i + 1]; break; }
  }
  const t = b.h === a.h ? 0 : Math.max(0, Math.min(1, (clock - a.h) / (b.h - a.h)));
  const out = {};
  for (const k of ['top', 'mid', 'low', 'sun', 'far', 'near', 'wTop', 'wDeep']) out[k] = mix(a[k], b[k], t);
  return out;
}

// Deterministic pseudo-random from an integer (stars, sparkles, trees):
// the scene furniture never flickers between frames.
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// --- the scene --------------------------------------------------------------

function drawSky(ctx, g, sky) {
  const bands = 26;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const c = t < 0.55 ? mix(sky.top, sky.mid, t / 0.55) : mix(sky.mid, sky.low, (t - 0.55) / 0.45);
    ctx.fillStyle = c;
    ctx.fillRect(0, (WATER_Y / bands) * i, W, WATER_Y / bands + 1);
  }
  // Sun (or moon after 20:00) riding an arc across the day.
  const dayT = Math.max(0, Math.min(1, (g.clock - 6) / 14));
  const sx = 180 + dayT * 920;
  const sy = 330 - Math.sin(dayT * Math.PI) * 240;
  if (g.clock < 20.2) {
    circle(ctx, sx, sy, 74, sky.sun, 0.16);
    circle(ctx, sx, sy, 46, sky.sun, 0.28);
    circle(ctx, sx, sy, 30, sky.sun, 0.95);
  } else {
    circle(ctx, 1050, 96, 26, '#e8ecf4', 0.95);
    circle(ctx, 1040, 88, 22, sky.top, 0.9);
  }
  // Stars fade in at dusk.
  const starA = Math.max(0, Math.min(1, (g.clock - 18.6) / 1.6));
  if (starA > 0) {
    for (let i = 0; i < 90; i++) {
      const x = hash(i * 3 + 1) * W;
      const y = hash(i * 7 + 2) * 300;
      const tw = 0.5 + 0.5 * Math.sin(g.tick * 2 + i * 1.7);
      circle(ctx, x, y, hash(i + 9) < 0.12 ? 2 : 1.2, '#ffffff', starA * (0.35 + 0.6 * tw));
    }
  }
  // Clouds drift; drizzle and mist thicken them.
  const cloudA = g.weather.id === 'clear' ? 0.5 : 0.78;
  const cloudC = g.clock > 18.5 ? mix(sky.mid, '#2c2c52', 0.45) : '#ffffff';
  for (let i = 0; i < 7; i++) {
    const cx = ((hash(i * 13 + 4) * 1500 + g.tick * (4 + i)) % 1500) - 110;
    const cy = 52 + hash(i * 17 + 5) * 150;
    const s = 0.7 + hash(i * 19 + 6) * 0.9;
    ellipse(ctx, cx, cy, 74 * s, 20 * s, cloudC, cloudA * 0.75);
    ellipse(ctx, cx - 38 * s, cy + 8 * s, 48 * s, 15 * s, cloudC, cloudA * 0.65);
    ellipse(ctx, cx + 44 * s, cy + 6 * s, 52 * s, 16 * s, cloudC, cloudA * 0.65);
  }
  // Birds at morning and evening.
  if ((g.clock < 10 || g.clock > 17) && g.weather.id !== 'drizzle') {
    ctx.strokeStyle = mix(sky.near, '#101820', 0.4); ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((g.tick * 26 + i * 190) % 1500) - 110;
      const by = 110 + i * 26 + Math.sin(g.tick * 1.4 + i * 2) * 9;
      const flap = Math.sin(g.tick * 7 + i * 2.4) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx + 11, by - flap);
      ctx.stroke();
    }
  }
}

function drawHills(ctx, g, sky) {
  // Far ridge.
  const far = [[0, WATER_Y]];
  for (let x = 0; x <= W; x += 64) {
    far.push([x, 318 - Math.sin(x * 0.004 + 1.2) * 52 - hash(x) * 16]);
  }
  far.push([W, WATER_Y]);
  poly(ctx, far, sky.far, 0.85);
  // Near shore with pines on the right bank.
  const near = [[0, WATER_Y], [0, 392]];
  for (let x = 0; x <= W; x += 64) {
    near.push([x, 396 - Math.sin(x * 0.003 + 4.1) * 30 - hash(x + 40) * 10]);
  }
  near.push([W, WATER_Y]);
  poly(ctx, near, sky.near, 0.95);
  for (let i = 0; i < 46; i++) {
    const x = 60 + hash(i * 23 + 3) * 1180;
    if (x < 430) continue; // keep the jetty clearing open
    const baseY = 402 - Math.sin(x * 0.003 + 4.1) * 30;
    const hgt = 30 + hash(i * 29 + 8) * 42;
    const c = mix(sky.near, '#0e1a14', 0.45);
    poly(ctx, [[x, baseY - hgt], [x - hgt * 0.24, baseY - hgt * 0.35], [x + hgt * 0.24, baseY - hgt * 0.35]], c, 0.95);
    poly(ctx, [[x, baseY - hgt * 0.78], [x - hgt * 0.3, baseY], [x + hgt * 0.3, baseY]], c, 0.95);
  }
  // The far lighthouse, lit from dusk.
  const lx = 1152; const ly = 330;
  poly(ctx, [[lx - 11, ly + 66], [lx - 7, ly], [lx + 7, ly], [lx + 11, ly + 66]], mix(sky.far, '#ffffff', 0.35));
  poly(ctx, [[lx - 9, ly + 22], [lx + 9, ly + 22], [lx + 10, ly + 38], [lx - 10, ly + 38]], '#b8452e', 0.9);
  fillRR(ctx, lx - 8, ly - 14, 16, 14, 2, '#2c3540');
  if (g.clock > 17.8) {
    const sweep = 0.5 + 0.5 * Math.sin(g.tick * 0.55);
    poly(ctx, [[lx, ly - 7], [lx - 330, ly - 60 + sweep * 90], [lx - 330, ly + 6 + sweep * 90]], '#ffe9a8', 0.10);
    circle(ctx, lx, ly - 7, 5, '#ffe9a8', 0.95);
  }
}

function drawWater(ctx, g, sky) {
  const bands = 22;
  const depth = H - WATER_Y;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    ctx.fillStyle = mix(sky.wTop, sky.wDeep, Math.pow(t, 0.8));
    ctx.fillRect(0, WATER_Y + (depth / bands) * i, W, depth / bands + 1);
  }
  // Sun glitter path.
  const dayT = Math.max(0, Math.min(1, (g.clock - 6) / 14));
  const sx = 180 + dayT * 920;
  if (g.clock < 20.2) {
    for (let i = 0; i < 46; i++) {
      const y = WATER_Y + 8 + hash(i * 31 + 2) * 150;
      const spread = 26 + (y - WATER_Y) * 0.55;
      const x = sx + (hash(i * 37 + Math.floor(g.tick * 1.6)) - 0.5) * 2 * spread;
      const len = 12 + hash(i * 41) * 34;
      line(ctx, [[x - len / 2, y], [x + len / 2, y]], sky.sun, 2, 0.20 + hash(i) * 0.25);
    }
  }
  // Surface wavelets.
  for (let i = 0; i < 60; i++) {
    const y = WATER_Y + 6 + hash(i * 43 + 7) * 210;
    const x = ((hash(i * 47 + 3) * 1400 + g.tick * (6 + hash(i) * 10)) % 1400) - 60;
    const len = 16 + hash(i * 53) * 42;
    line(ctx, [[x, y], [x + len, y]], '#ffffff', 1.6, 0.05 + hash(i * 59) * 0.10);
  }
  line(ctx, [[0, WATER_Y], [W, WATER_Y]], mix(sky.low, '#ffffff', 0.4), 2, 0.65);
  // Weeds and stones on the lake bed.
  for (let i = 0; i < 26; i++) {
    const x = 420 + hash(i * 61 + 4) * 830;
    const sway = Math.sin(g.tick * 1.1 + i * 1.9) * 7;
    const hgt = 44 + hash(i * 67) * 80;
    line(ctx, [[x, H - 4], [x + sway * 0.4, H - hgt * 0.55], [x + sway, H - hgt]], mix(sky.wDeep, '#3f7d5a', 0.55), 3.4, 0.75);
  }
  for (let i = 0; i < 14; i++) {
    const x = 400 + hash(i * 71 + 6) * 860;
    ellipse(ctx, x, H - 8 - hash(i * 73) * 16, 22 + hash(i * 79) * 38, 10 + hash(i * 83) * 9, mix(sky.wDeep, '#5a6a72', 0.5), 0.8);
  }
  // Ripples and splash droplets.
  for (const r of g.ripples) {
    ctx.globalAlpha = Math.max(0, r.a);
    ctx.strokeStyle = '#eaf6ff'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(r.x, WATER_Y + 2, r.r, r.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const p of g.splashes) circle(ctx, p.x, p.y, 2.4, '#eaf6ff', Math.min(0.9, p.life * 1.6));
}

// --- fish -------------------------------------------------------------------
// One parametric fish: body proportions, colours and pattern come from
// the species catalogue, so twelve species share one honest drawing.

export function drawFish(ctx, x, y, size, angle, sp, opts = {}) {
  const flip = opts.flip ? -1 : 1;
  const wag = Math.sin(opts.wag || 0) * 0.16;
  const L = size * sp.len;
  const G = size * sp.girth;
  const body = opts.golden ? '#e8b73a' : sp.body;
  const belly = opts.golden ? '#f7dc8a' : sp.belly;
  const fin = opts.golden ? '#b8860f' : sp.fin;
  const alpha = opts.alpha !== undefined ? opts.alpha : 1;
  const P = (px, py) => {
    const lx = px * flip; const ly = py;
    const c = Math.cos(angle); const s = Math.sin(angle);
    return [x + lx * c - ly * s, y + lx * s + ly * c];
  };
  // Tail fan, wagging.
  const tailBase = P(-L * 0.42, 0);
  const tailTop = P(-L * 0.72, -G * 0.85 + wag * L * 0.3);
  const tailBot = P(-L * 0.72, G * 0.85 + wag * L * 0.3);
  const tailMid = P(-L * 0.60, wag * L * 0.3);
  poly(ctx, [tailBase, tailTop, tailMid, tailBot], fin, alpha * 0.92);
  // Body: sampled teardrop, blunt head at +x.
  const pts = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;                       // 0 tail -> 1 head
    const px = -L * 0.45 + t * L * 0.95;
    const py = -G * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) * (1 - t * 0.18);
    pts.push(P(px, py));
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    const px = -L * 0.45 + t * L * 0.95;
    const py = G * 0.82 * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) * (1 - t * 0.18);
    pts.push(P(px, py));
  }
  poly(ctx, pts, body, alpha);
  // Belly sheen.
  const bellyPts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    bellyPts.push(P(-L * 0.3 + t * L * 0.72, G * 0.34 * Math.sin(t * Math.PI)));
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    bellyPts.push(P(-L * 0.3 + t * L * 0.72, G * 0.78 * Math.sin(Math.pow(t, 0.8) * Math.PI * 0.9)));
  }
  poly(ctx, bellyPts, belly, alpha * 0.85);
  // Dorsal + pectoral fins.
  poly(ctx, [P(-L * 0.12, -G * 0.82), P(L * 0.06, -G * 1.45), P(L * 0.22, -G * 0.78)], fin, alpha * 0.9);
  poly(ctx, [P(L * 0.18, G * 0.3), P(L * 0.02, G * 0.95), P(L * 0.3, G * 0.62)], fin, alpha * 0.85);
  // Patterns.
  if (sp.pattern === 'bars') {
    for (let i = 0; i < 4; i++) {
      const bx = -L * 0.28 + i * L * 0.17;
      line(ctx, [P(bx, -G * 0.78), P(bx - L * 0.03, G * 0.66)], fin, Math.max(2, size * 0.07), alpha * 0.75);
    }
  } else if (sp.pattern === 'stripe') {
    line(ctx, [P(-L * 0.42, 0), P(L * 0.4, -G * 0.06)], fin, Math.max(2, size * 0.08), alpha * 0.8);
  } else if (sp.pattern === 'spots') {
    for (let i = 0; i < 9; i++) {
      const px = -L * 0.34 + hash(i * 3 + sp.name.length) * L * 0.72;
      const py = (hash(i * 7 + 2) - 0.62) * G * 1.1;
      const [cx, cy] = P(px, py);
      circle(ctx, cx, cy, Math.max(1.6, size * 0.045), fin, alpha * 0.8);
    }
  } else if (sp.pattern === 'patches') {
    for (let i = 0; i < 4; i++) {
      const px = -L * 0.3 + hash(i * 11 + 1) * L * 0.66;
      const py = (hash(i * 13 + 4) - 0.5) * G * 0.9;
      const [cx, cy] = P(px, py);
      ellipse(ctx, cx, cy, size * (0.10 + hash(i) * 0.08), size * 0.09, fin, alpha * 0.9, angle);
    }
  } else if (sp.pattern === 'plates') {
    for (let i = 0; i < 5; i++) {
      const bx = -L * 0.36 + i * L * 0.17;
      const [cx, cy] = P(bx, -G * 0.8);
      poly(ctx, [[cx - size * 0.05, cy], [cx, cy - size * 0.11], [cx + size * 0.05, cy]], fin, alpha);
    }
  } else if (sp.pattern === 'whiskers') {
    for (const s of [-1, 1]) {
      const a = P(L * 0.46, s * G * 0.18);
      const b = P(L * 0.72, s * G * 0.55);
      const c = P(L * 0.6, s * G * 0.28);
      ctx.globalAlpha = alpha * 0.9; ctx.strokeStyle = belly; ctx.lineWidth = Math.max(1.6, size * 0.035);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else if (sp.pattern === 'crown') {
    for (let i = 0; i < 3; i++) {
      const bx = L * 0.3 + (i - 1) * L * 0.09;
      const [cx, cy] = P(bx, -G * 0.92);
      poly(ctx, [[cx - size * 0.045, cy], [cx, cy - size * 0.16], [cx + size * 0.045, cy]], '#f2c14e', alpha);
    }
    line(ctx, [P(-L * 0.4, -G * 0.2), P(L * 0.42, -G * 0.3)], '#f2c14e', Math.max(2, size * 0.05), alpha * 0.85);
  }
  // Gill curve, eye, mouth.
  const g1 = P(L * 0.3, -G * 0.62); const g2 = P(L * 0.22, 0); const g3 = P(L * 0.3, G * 0.55);
  ctx.globalAlpha = alpha * 0.55; ctx.strokeStyle = fin; ctx.lineWidth = Math.max(1.6, size * 0.04);
  ctx.beginPath(); ctx.moveTo(g1[0], g1[1]); ctx.quadraticCurveTo(g2[0], g2[1], g3[0], g3[1]); ctx.stroke();
  ctx.globalAlpha = 1;
  const [ex, ey] = P(L * 0.38, -G * 0.22);
  circle(ctx, ex, ey, Math.max(2.2, size * 0.062), '#ffffff', alpha);
  circle(ctx, ex + flip * size * 0.018, ey, Math.max(1.4, size * 0.038), '#14202a', alpha);
  const [mx, my] = P(L * 0.5, G * 0.1);
  circle(ctx, mx, my, Math.max(1.4, size * 0.03), fin, alpha * 0.9);
}

// --- jetty, angler, rod -----------------------------------------------------

function drawJetty(ctx, g, sky) {
  const wood = mix('#7a5a3d', sky.near, 0.25);
  const woodDark = mix('#5a4028', sky.near, 0.3);
  // Posts into the water.
  for (const px of [70, 190, 310, 392]) {
    ctx.fillStyle = woodDark;
    ctx.fillRect(px, WATER_Y - 6, 15, 120);
    ellipse(ctx, px + 7, WATER_Y + 3, 20, 5, '#eaf6ff', 0.18);
  }
  // Deck planks.
  ctx.fillStyle = wood;
  ctx.fillRect(0, WATER_Y - 26, 424, 22);
  for (let x = 8; x < 424; x += 34) line(ctx, [[x, WATER_Y - 26], [x, WATER_Y - 4]], woodDark, 2, 0.7);
  line(ctx, [[0, WATER_Y - 26], [424, WATER_Y - 26]], mix(wood, '#ffffff', 0.25), 2.5, 0.8);
  // Grassy bank behind.
  poly(ctx, [[0, WATER_Y - 26], [0, 356], [120, 378], [210, WATER_Y - 26]], mix(sky.near, '#2e5a3a', 0.35));
  for (let i = 0; i < 22; i++) {
    const x = hash(i * 89 + 2) * 190;
    const y = 372 + hash(i * 97) * 52;
    line(ctx, [[x, y], [x + (hash(i) - 0.5) * 8, y - 13 - hash(i * 3) * 12]], mix(sky.near, '#4a8a5a', 0.6), 2.2, 0.9);
  }
  // Reeds at the jetty end.
  for (let i = 0; i < 9; i++) {
    const x = 404 + hash(i * 101) * 44;
    const sway = Math.sin(g.tick * 1.3 + i * 2.1) * (g.weather.id === 'breeze' ? 9 : 4);
    line(ctx, [[x, WATER_Y + 26], [x + sway * 0.5, WATER_Y - 34], [x + sway, WATER_Y - 74 - hash(i * 7) * 30]], mix(sky.near, '#3f7d5a', 0.5), 3, 0.95);
    ellipse(ctx, x + sway, WATER_Y - 80 - hash(i * 7) * 30, 4, 11, '#6d4a2a', 0.95);
  }
  // Lantern post: lit at dusk, or all day once bought.
  const lx = 356; const ly = WATER_Y - 26;
  ctx.fillStyle = woodDark; ctx.fillRect(lx - 3, ly - 108, 7, 108);
  line(ctx, [[lx, ly - 108], [lx + 26, ly - 108]], woodDark, 5);
  const lit = g.lantern || g.clock > 18.2;
  if (lit) circle(ctx, lx + 26, ly - 88, 44, '#ffcf7d', 0.20 + 0.05 * Math.sin(g.tick * 6));
  fillRR(ctx, lx + 17, ly - 100, 18, 24, 3, lit ? '#ffd98a' : '#8a97a3');
  line(ctx, [[lx + 17, ly - 100], [lx + 35, ly - 100], [lx + 35, ly - 76], [lx + 17, ly - 76], [lx + 17, ly - 100]], '#2c3540', 2.4);
  // Creel bucket with today's catch peeking out.
  const bx = 128; const by = WATER_Y - 26;
  poly(ctx, [[bx - 30, by - 44], [bx + 30, by - 44], [bx + 24, by], [bx - 24, by]], '#8a6a45');
  line(ctx, [[bx - 30, by - 44], [bx + 30, by - 44]], '#5a4028', 4);
  if (g.creel.length > 0) {
    const top = g.creel[g.creel.length - 1];
    if (!top.junk) drawFish(ctx, bx + 2, by - 52, 44, -0.5, top.species, { golden: top.golden, wag: g.tick * 3 });
    text(ctx, `${g.creel.length}`, bx, by - 20, 19, '#fff4dc', 'center', 700, SERIF);
  }
}

function drawAngler(ctx, g, sky) {
  const seatX = 238; const seatY = WATER_Y - 26;
  const coat = '#c9552e'; const coatDark = '#9c3f20';
  const skin = '#e8b48c'; const hat = '#e3c878';
  const bob = Math.sin(g.tick * 1.6) * 1.6;
  const lean = g.phase === 'fight' ? -7 : g.phase === 'charging' ? 5 : 0;
  // Legs dangling off the jetty edge.
  const swing = Math.sin(g.tick * 1.9) * 5;
  line(ctx, [[seatX + 16, seatY - 34], [seatX + 52, seatY - 30], [seatX + 56 + swing, seatY + 16]], '#3d4a63', 13);
  line(ctx, [[seatX + 6, seatY - 30], [seatX + 40, seatY - 24], [seatX + 42 - swing, seatY + 22]], '#33405a', 13);
  ellipse(ctx, seatX + 58 + swing, seatY + 20, 11, 6, '#4a3421');
  ellipse(ctx, seatX + 44 - swing, seatY + 26, 11, 6, '#4a3421');
  // Coat body.
  poly(ctx, [
    [seatX - 26, seatY - 8], [seatX - 30 + lean, seatY - 86 + bob],
    [seatX + 8 + lean, seatY - 96 + bob], [seatX + 30, seatY - 40], [seatX + 26, seatY - 8],
  ], coat);
  line(ctx, [[seatX - 4 + lean, seatY - 92 + bob], [seatX + 2, seatY - 14]], coatDark, 3, 0.8);
  // Scarf.
  poly(ctx, [[seatX - 14 + lean, seatY - 94 + bob], [seatX + 16 + lean, seatY - 96 + bob], [seatX + 12 + lean, seatY - 80 + bob], [seatX - 10 + lean, seatY - 79 + bob]], '#2e7d8c');
  const scarfTail = Math.sin(g.tick * 2.6) * 6;
  poly(ctx, [[seatX - 12 + lean, seatY - 84 + bob], [seatX - 34 + lean + scarfTail, seatY - 62 + bob], [seatX - 20 + lean, seatY - 58 + bob]], '#2e7d8c');
  // Head and hat.
  circle(ctx, seatX + 2 + lean, seatY - 112 + bob, 17, skin);
  ellipse(ctx, seatX + 2 + lean, seatY - 122 + bob, 30, 7.5, hat);
  poly(ctx, [[seatX - 15 + lean, seatY - 122 + bob], [seatX - 11 + lean, seatY - 140 + bob], [seatX + 15 + lean, seatY - 140 + bob], [seatX + 19 + lean, seatY - 122 + bob]], hat);
  line(ctx, [[seatX - 14 + lean, seatY - 126 + bob], [seatX + 18 + lean, seatY - 126 + bob]], '#b8452e', 4);
  circle(ctx, seatX + 12 + lean, seatY - 110 + bob, 2.2, '#2c2c34');
  // Arms to the rod grip.
  const grip = { x: seatX + 52, y: seatY - 84 + bob };
  line(ctx, [[seatX + 14 + lean, seatY - 82 + bob], [grip.x - 6, grip.y + 4]], coat, 12);
  line(ctx, [[seatX + 10 + lean, seatY - 68 + bob], [grip.x - 22, grip.y + 16]], coatDark, 11);
  circle(ctx, grip.x - 4, grip.y + 3, 6.5, skin);
  // Rod: bends under tension, lifts on the cast.
  const bend = g.phase === 'fight' && g.fight ? g.fight.tension * 46 : g.phase === 'charging' ? -g.power * 26 : 6;
  const tip = { x: ROD_TIP.x, y: ROD_TIP.y + bend * 0.55 };
  const mid = { x: (grip.x + tip.x) / 2 + 14, y: (grip.y + tip.y) / 2 - 20 + bend * 0.4 };
  ctx.strokeStyle = '#6d4a2a'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(grip.x - 26, grip.y + 22);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); ctx.stroke();
  circle(ctx, grip.x - 2, grip.y + 14, 8, '#8a97a3');
  circle(ctx, grip.x - 2, grip.y + 14, 3.5, '#2c3540');
  return tip;
}

function drawLineAndBobber(ctx, g) {
  const tip = { x: ROD_TIP.x, y: ROD_TIP.y + (g.phase === 'fight' && g.fight ? g.fight.tension * 25 : 3) };
  if (g.phase === 'idle' || g.phase === 'charging') {
    // Aim marker: where a full-power cast would land, and the arc.
    if (g.screen === 'play') {
      const tx = 470 + g.aim * 740;
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(g.tick * 4);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(tx, WATER_Y + 3, 30, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 1; i <= 9; i++) {
        const t = i / 10;
        const x = tip.x + (tx - tip.x) * t;
        const y = tip.y + (WATER_Y - tip.y) * t - Math.sin(t * Math.PI) * 120;
        circle(ctx, x, y, 2.2, '#ffffff', 0.35);
      }
    }
    line(ctx, [[tip.x, tip.y], [tip.x + 6, tip.y + 44 + Math.sin(g.tick * 2) * 4]], '#e8ecf0', 1.4, 0.8);
    return;
  }
  if (g.phase === 'flying' && g.bobber) {
    line(ctx, [[tip.x, tip.y], [g.bobber.x, g.bobber.y]], '#e8ecf0', 1.4, 0.85);
    drawBobber(ctx, g.bobber.x, g.bobber.y, 0);
    return;
  }
  if ((g.phase === 'waiting' || g.phase === 'bite') && g.bobber) {
    const dip = g.bobber.dip || 0;
    const by = WATER_Y - 4 + dip * 13 + Math.sin(g.tick * 2.4) * 2;
    const sag = 26 + dip * -18;
    ctx.strokeStyle = '#e8ecf0'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + g.bobber.x) / 2, Math.max(tip.y, by) + sag, g.bobber.x, by);
    ctx.stroke(); ctx.globalAlpha = 1;
    drawBobber(ctx, g.bobber.x, by, dip);
    if (g.phase === 'bite') {
      const pulse = 1 + Math.sin(g.tick * 16) * 0.14;
      circle(ctx, g.bobber.x, by - 52, 21 * pulse, '#f2c14e');
      text(ctx, '!', g.bobber.x, by - 51, 30 * pulse, '#5a3a08', 'center', 700, SERIF);
      text(ctx, 'STRIKE!', g.bobber.x, by - 88, 19, '#ffffff', 'center', 700, SANS);
    } else if (g.nibbles > 0) {
      text(ctx, '…', g.bobber.x, by - 34, 26, '#ffffff', 'center', 700, SERIF, 0.9);
    }
    return;
  }
  if (g.phase === 'fight' && g.fight && g.hooked) {
    const f = g.fight;
    const mouthY = f.fishY - 8;
    ctx.strokeStyle = f.tension > 0.78 ? '#ff8a6b' : '#e8ecf0';
    ctx.lineWidth = f.tension > 0.78 ? 2.2 : 1.5;
    ctx.globalAlpha = 0.95;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    const sag = Math.max(2, 30 - f.tension * 34);
    ctx.quadraticCurveTo((tip.x + f.fishX) / 2, Math.max(tip.y, mouthY) + sag, f.fishX + 26, mouthY);
    ctx.stroke(); ctx.globalAlpha = 1;
    if (!g.hooked.junk) {
      const angle = Math.atan2(mouthY - (f.fishY + 16), 30) - 0.25 + Math.sin(f.time * 6) * 0.14;
      drawFish(ctx, f.fishX, f.fishY, 92 + Math.min(60, g.hooked.kg * 7), angle, g.hooked.species, {
        golden: g.hooked.golden, wag: f.time * (7 + f.strength * 4), flip: f.fishX > 700,
      });
    } else {
      drawJunk(ctx, f.fishX, f.fishY, g.hooked.name, f.time);
    }
  }
}

function drawBobber(ctx, x, y, dip) {
  line(ctx, [[x, y - 4], [x, y - 17]], '#2c3540', 2.4);
  circle(ctx, x, y - 19, 3.4, '#f2c14e');
  circle(ctx, x, y, 8.5, '#e8e2d4');
  ctx.fillStyle = '#c93b2e';
  ctx.beginPath(); ctx.arc(x, y, 8.5, Math.PI, Math.PI * 2); ctx.fill();
  if (dip < 0.6) ellipse(ctx, x, WATER_Y + 3, 15, 3.6, '#eaf6ff', 0.35);
}

function drawJunk(ctx, x, y, name, t) {
  const wob = Math.sin(t * 5) * 0.2;
  if (name.includes('Boot')) {
    poly(ctx, [[x - 12, y - 30], [x + 12, y - 30], [x + 12, y + 8], [x + 34, y + 16], [x + 34, y + 28], [x - 12, y + 28]], '#5a4632');
    line(ctx, [[x - 12, y + 28], [x + 34, y + 28]], '#3d2f20', 6);
  } else if (name.includes('Kettle')) {
    ellipse(ctx, x, y + 6, 30, 24, '#7d8894');
    poly(ctx, [[x + 24, y - 2], [x + 46, y - 16], [x + 30, y + 10]], '#7d8894');
    ctx.strokeStyle = '#4a545e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y - 12, 20, Math.PI, Math.PI * 2); ctx.stroke();
  } else {
    fillRR(ctx, x - 15, y - 22 + wob * 8, 30, 44, 4, '#9aa4ac');
    line(ctx, [[x - 15, y - 8], [x + 15, y - 8]], '#6d777f', 3);
    line(ctx, [[x - 15, y + 8], [x + 15, y + 8]], '#6d777f', 3);
  }
}

function drawWeather(ctx, g, sky) {
  if (g.weather.id === 'drizzle') {
    ctx.strokeStyle = '#cfe4f2'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.5; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (hash(i * 103) * 1400 + g.tick * 90) % 1400 - 60;
      const y = (hash(i * 107) * 760 + g.tick * 520) % 760;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
  } else if (g.weather.id === 'mist') {
    for (let i = 0; i < 5; i++) {
      const y = 372 + i * 44 + Math.sin(g.tick * 0.4 + i * 2) * 8;
      ellipse(ctx, 640 + Math.sin(g.tick * 0.16 + i * 1.7) * 90, y, 720, 30, '#eef2f4', 0.13);
    }
  } else if (g.weather.id === 'breeze') {
    for (let i = 0; i < 16; i++) {
      const x = ((hash(i * 109) * 1500 + g.tick * 130) % 1500) - 110;
      const y = 120 + hash(i * 113) * 320;
      line(ctx, [[x, y], [x + 42, y - 4]], '#ffffff', 2, 0.20);
    }
  }
  void sky;
}

// --- HUD and panels ---------------------------------------------------------

function panel(ctx, x, y, w, h, alpha = 0.88) {
  fillRR(ctx, x + 3, y + 5, w, h, 16, '#0a1420', 0.35);
  fillRR(ctx, x, y, w, h, 16, '#14222f', alpha);
  ctx.strokeStyle = 'rgba(255,244,220,0.35)'; ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
}

function button(ctx, buttons, id, x, y, w, h, label, opts = {}) {
  const hover = opts.hover === id;
  const disabled = opts.disabled;
  fillRR(ctx, x, y, w, h, 10, disabled ? '#3a4652' : hover ? '#e8a33d' : '#c97e2e', disabled ? 0.75 : 1);
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16, disabled ? '#9aa7b2' : '#fff8ea', 'center', 700, SANS);
  if (!disabled) buttons.push({ id, x, y, w, h });
}

function drawHud(ctx, g, buttons, ui) {
  // Top bar: day, clock, weather | coins, creel, goal | buttons.
  fillRR(ctx, 14, 12, 1252, 58, 14, '#101c28', 0.78);
  text(ctx, `Day ${g.day}`, 36, 41, 24, '#fff4dc', 'left', 700, SERIF);
  text(ctx, clockLabel(g), 132, 41, 24, '#ffd98a', 'left', 700, SANS);
  text(ctx, g.weather.label, 224, 41, 16, '#bcd2e0', 'left', 600, SANS);
  // Sun-arc day progress.
  const t = Math.max(0, Math.min(1, (g.clock - 6) / ((g.lantern ? 21 : 20) - 6)));
  fillRR(ctx, 316, 36, 150, 9, 4.5, '#2c3e4f');
  fillRR(ctx, 316, 36, Math.max(9, 150 * t), 9, 4.5, '#f2c14e');
  circle(ctx, 316 + 150 * t, 40.5, 7, '#ffe9a8');
  // Coins and creel.
  circle(ctx, 512, 41, 11, '#f2c14e');
  text(ctx, 'c', 512, 42, 13, '#7a5410', 'center', 700, SERIF);
  text(ctx, `${g.coins}`, 530, 41, 22, '#fff4dc', 'left', 700, SANS);
  text(ctx, `Creel ${g.creel.length} fish · ${creelValue(g)}c`, 616, 41, 17, '#bcd2e0', 'left', 600, SANS);
  // Goal progress.
  const worth = dayWorth(g);
  text(ctx, `Goal ${worth}/${g.goal}c`, 884, 32, 15, worth >= g.goal ? '#7fd08c' : '#bcd2e0', 'left', 700, SANS);
  fillRR(ctx, 884, 46, 150, 8, 4, '#2c3e4f');
  fillRR(ctx, 884, 46, Math.max(8, 150 * Math.min(1, worth / g.goal)), 8, 4, worth >= g.goal ? '#7fd08c' : '#e8a33d');
  button(ctx, buttons, 'shop', 1058, 22, 92, 38, 'Shop · B', { hover: ui.hover, size: 15 });
  button(ctx, buttons, 'help', 1160, 22, 92, 38, 'Help · H', { hover: ui.hover, size: 15 });

  // Bait selector, bottom-left above the jetty.
  BAITS.forEach((b, i) => {
    const x = 18 + i * 158; const y = H - 52;
    const active = g.bait === b.id;
    const stock = g.baitStock[b.id] === Infinity ? '∞' : `${g.baitStock[b.id]}`;
    fillRR(ctx, x, y, 148, 38, 10, active ? '#e8a33d' : '#14222f', active ? 0.96 : 0.82);
    text(ctx, `${i + 1} ${b.name} (${stock})`, x + 74, y + 20, 14.5, active ? '#3a2408' : '#d8e4ec', 'center', 700, SANS);
    buttons.push({ id: 'bait:' + b.id, x, y, w: 148, h: 38 });
  });
  text(ctx, RODS[g.rod].name, 492, H - 33, 14.5, '#d8e4ec', 'left', 600, SANS, 0.9);

  // Context hint, bottom-right.
  const hints = {
    idle: 'Move mouse / ← → to aim · hold Click or Space to charge the cast',
    charging: 'Release in the golden zone for a true cast!',
    flying: '…',
    waiting: 'Wait for the plunge — nibbles are only teasing',
    bite: 'STRIKE! Click or press Space!',
    fight: 'Hold to reel · release when tension runs red',
    caught: 'Click or press Space to cast again',
    snapped: 'Click or press Space to cast again',
  };
  if (g.screen === 'play') {
    text(ctx, hints[g.phase] || '', W - 24, H - 33, 15.5, '#ffffff', 'right', 600, SANS, 0.92);
  }
  if (g.messageIn > 0 && g.message) {
    const wdt = Math.min(900, 40 + g.message.length * 8.6);
    fillRR(ctx, (W - wdt) / 2, 84, wdt, 40, 12, '#101c28', 0.82);
    text(ctx, g.message, W / 2, 105, 17, '#fff4dc', 'center', 600, SANS);
  }
  if (g.paused) {
    fillRR(ctx, 0, 0, W, H, 0, '#0a1420', 0.45);
    text(ctx, 'Paused', W / 2, H / 2 - 16, 44, '#fff4dc', 'center', 700, SERIF);
    text(ctx, 'Press P to keep fishing', W / 2, H / 2 + 28, 18, '#d8e4ec', 'center', 600, SANS);
  }
}

function drawMeters(ctx, g) {
  if (g.phase === 'charging') {
    const x = 470; const y = 150; const w = 340;
    panel(ctx, x - 18, y - 34, w + 36, 86, 0.85);
    text(ctx, 'CAST POWER', x + w / 2, y - 14, 15, '#ffd98a', 'center', 700, SANS);
    fillRR(ctx, x, y, w, 20, 10, '#2c3e4f');
    // Golden zone 0.62-0.86.
    fillRR(ctx, x + w * 0.62, y, w * 0.24, 20, 4, '#f2c14e', 0.85);
    fillRR(ctx, x, y, Math.max(10, w * g.power), 20, 10, g.power > 0.86 ? '#e85d3d' : '#7fd08c', 0.92);
    text(ctx, g.power < 0.62 ? 'more…' : g.power <= 0.86 ? 'NOW!' : 'too much!', x + w / 2, y + 38, 15, '#fff4dc', 'center', 700, SANS);
  }
  if (g.phase === 'fight' && g.fight) {
    const f = g.fight;
    const x = 400; const y = 118; const w = 480;
    panel(ctx, x - 18, y - 36, w + 36, 118, 0.85);
    const name = g.hooked ? g.hooked.name : 'Something';
    text(ctx, `${name} — ${f.surge > 0 ? 'IT RUNS! Ease off!' : f.reeling ? 'Reeling…' : 'Hold to reel'}`, x + w / 2, y - 16, 17, f.surge > 0 ? '#ff9a7d' : '#fff4dc', 'center', 700, SANS);
    text(ctx, 'Catch', x, y + 12, 13.5, '#bcd2e0', 'left', 700, SANS);
    fillRR(ctx, x + 72, y + 4, w - 72, 15, 7.5, '#2c3e4f');
    fillRR(ctx, x + 72, y + 4, Math.max(8, (w - 72) * Math.max(0, f.progress)), 15, 7.5, '#7fd08c');
    text(ctx, 'Tension', x, y + 40, 13.5, '#bcd2e0', 'left', 700, SANS);
    fillRR(ctx, x + 72, y + 32, w - 72, 15, 7.5, '#2c3e4f');
    const tc = f.tension < 0.55 ? '#e8c33d' : f.tension < 0.8 ? '#e88a3d' : '#e84a3d';
    fillRR(ctx, x + 72, y + 32, Math.max(8, (w - 72) * Math.min(1, f.tension)), 15, 7.5, tc);
    line(ctx, [[x + 72 + (w - 72) * 0.8, y + 30], [x + 72 + (w - 72) * 0.8, y + 49]], '#ffffff', 2, 0.7);
  }
}

function drawCatchCard(ctx, g) {
  const f = g.lastCatch;
  if (!f) return;
  const x = 390; const y = 128; const w = 500; const h = 300;
  panel(ctx, x, y, w, h, 0.94);
  const rar = RARITIES[f.rarity];
  text(ctx, f.junk ? 'NOT A FISH, BUT…' : 'CAUGHT!', x + w / 2, y + 38, 21, '#ffd98a', 'center', 700, SANS);
  if (!f.junk) {
    // A little water disc behind the fish.
    ellipse(ctx, x + w / 2, y + 138, 188, 60, '#1d4a5e', 0.9);
    ellipse(ctx, x + w / 2, y + 128, 188, 52, '#2e6a86', 0.75);
    drawFish(ctx, x + w / 2, y + 142, 148, -0.06, f.species, { golden: f.golden, wag: g.tick * 4 });
  } else {
    drawJunk(ctx, x + w / 2, y + 128, f.name, g.tick);
  }
  text(ctx, f.name, x + w / 2, y + 218, 31, '#fff4dc', 'center', 700, SERIF);
  const stars = '★'.repeat(rar.stars) + '☆'.repeat(4 - rar.stars);
  const detail = f.junk
    ? `Worth ${f.value} coins at the shop`
    : `${stars} ${rar.label} · ${f.kg.toFixed(2)} kg · worth ${f.value} coins`;
  text(ctx, detail, x + w / 2, y + 250, 17, rar.color, 'center', 700, SANS);
  text(ctx, `Catch #${f.number} today · creel ${g.creel.length} fish (${creelValue(g)}c) · day worth ${dayWorth(g)}c / ${g.goal}c goal`,
    x + w / 2, y + 278, 14.5, '#bcd2e0', 'center', 600, SANS);
}

function drawShop(ctx, g, buttons, ui) {
  fillRR(ctx, 0, 0, W, H, 0, '#0a1420', 0.42);
  const x = 96; const y = 92; const w = 1088; const h = 536;
  panel(ctx, x, y, w, h, 0.97);
  text(ctx, "Mabel's Tackle & Fish Counter", x + 36, y + 42, 30, '#fff4dc', 'left', 700, SERIF);
  text(ctx, `Day ${g.day} · ${clockLabel(g)} · you hold ${g.coins} coins`, x + w - 36, y + 42, 17, '#ffd98a', 'right', 700, SANS);
  line(ctx, [[x + 36, y + 68], [x + w - 36, y + 68]], 'rgba(255,244,220,0.3)', 1.6);

  // Left: today's catch log — what the day was worth, fish by fish.
  const lx = x + 36; let ly = y + 100;
  text(ctx, "TODAY'S CATCH LOG", lx, ly, 15, '#ffd98a', 'left', 700, SANS);
  ly += 30;
  if (g.log.length === 0) {
    text(ctx, 'Nothing yet. The lake is patient; be likewise.', lx, ly + 8, 16, '#bcd2e0', 'left', 400, SERIF);
    ly += 34;
  } else {
    const shown = g.log.slice(-9);
    for (const f of shown) {
      const rar = RARITIES[f.rarity];
      if (!f.junk) drawFish(ctx, lx + 46, ly + 2, 52, 0, f.species, { golden: f.golden, wag: 1 });
      else drawJunk(ctx, lx + 46, ly + 2, f.name, 0);
      text(ctx, `#${f.number} ${f.name}`, lx + 84, ly - 6, 16.5, '#fff4dc', 'left', 700, SANS);
      text(ctx, f.junk ? `${f.at} · junk` : `${f.at} · ${f.kg.toFixed(2)} kg · ${'★'.repeat(rar.stars)}`, lx + 84, ly + 15, 13.5, rar.color, 'left', 600, SANS);
      text(ctx, `${f.value}c`, lx + 430, ly + 2, 17, '#ffd98a', 'right', 700, SANS);
      ly += 42;
    }
    if (g.log.length > 9) text(ctx, `…and ${g.log.length - 9} earlier catches`, lx, ly + 2, 13.5, '#8fa8ba', 'left', 600, SANS);
  }
  const worth = dayWorth(g);
  fillRR(ctx, lx, y + h - 118, 430, 44, 10, '#1d3247');
  text(ctx, `Day worth ${worth}c (sold ${g.soldToday}c + creel ${creelValue(g)}c) · goal ${g.goal}c`,
    lx + 215, y + h - 95, 15.5, worth >= g.goal ? '#7fd08c' : '#fff4dc', 'center', 700, SANS);
  button(ctx, buttons, 'sell', lx, y + h - 62, 430, 42,
    g.creel.length ? `Sell the creel — ${g.creel.length} fish for ${creelValue(g)} coins` : 'Creel is empty',
    { hover: ui.hover, disabled: g.creel.length === 0, size: 16 });

  // Right: the shop shelves.
  const rx = x + 520; let ry = y + 100;
  text(ctx, 'TACKLE SHELF', rx, ry, 15, '#ffd98a', 'left', 700, SANS);
  ry += 26;
  for (const b of BAITS) {
    if (b.cost === 0) continue;
    text(ctx, `${b.name} ×5 — ${b.cost * 5}c`, rx, ry + 12, 17, '#fff4dc', 'left', 700, SANS);
    text(ctx, `${b.blurb}  (you have ${g.baitStock[b.id]})`, rx, ry + 34, 13.5, '#bcd2e0', 'left', 400, SANS);
    button(ctx, buttons, 'buy-bait:' + b.id, rx + 408, ry, 112, 42, 'Buy', { hover: ui.hover, disabled: g.coins < b.cost * 5 });
    ry += 62;
  }
  const nextRod = RODS[g.rod + 1];
  text(ctx, nextRod ? `${nextRod.name} — ${nextRod.cost}c` : `${RODS[g.rod].name} (best there is)`, rx, ry + 12, 17, '#fff4dc', 'left', 700, SANS);
  text(ctx, nextRod ? nextRod.blurb : 'The Dusk King has met its match.', rx, ry + 34, 13.5, '#bcd2e0', 'left', 400, SANS);
  if (nextRod) button(ctx, buttons, 'buy-rod', rx + 408, ry, 112, 42, 'Buy', { hover: ui.hover, disabled: g.coins < nextRod.cost });
  ry += 62;
  text(ctx, g.lantern ? 'Storm Lantern — lit' : 'Storm Lantern — 240c', rx, ry + 12, 17, '#fff4dc', 'left', 700, SANS);
  text(ctx, 'Fish until 21:00; the dusk feed runs an hour longer.', rx, ry + 34, 13.5, '#bcd2e0', 'left', 400, SANS);
  if (!g.lantern) button(ctx, buttons, 'buy-lantern', rx + 408, ry, 112, 42, 'Buy', { hover: ui.hover, disabled: g.coins < 240 });
  ry += 76;
  text(ctx, 'Mabel says: “Deep water, late light, glow moths.', rx, ry, 15.5, '#d8c9a8', 'left', 400, SERIF);
  text(ctx, 'That is where the money swims, love.”', rx, ry + 24, 15.5, '#d8c9a8', 'left', 400, SERIF);
  button(ctx, buttons, 'close-shop', rx + 300, y + h - 62, 220, 42, 'Back to the jetty (B)', { hover: ui.hover, size: 15 });
}

function drawTitle(ctx, g, buttons, ui) {
  fillRR(ctx, 0, 0, W, H, 0, '#0a1420', 0.30);
  text(ctx, 'D U S K L I N E', W / 2, 148, 76, '#fff4dc', 'center', 700, SERIF);
  text(ctx, 'one day at a time on Lanternwater', W / 2, 198, 22, '#ffd98a', 'center', 400, SERIF);
  const lines = [
    'Aim with the mouse, hold to charge, release in the golden zone.',
    'Wait out the nibbles — strike when the bobber plunges.',
    'Reel in holds; ease off when the line runs red, or it snaps.',
    'Sell the creel at Mabel’s, buy better bait and rods,',
    'and be home by dark with the day’s goal in your pocket.',
  ];
  lines.forEach((s, i) => text(ctx, s, W / 2, 252 + i * 30, 18, '#eef4f8', 'center', 600, SANS));
  button(ctx, buttons, 'start', W / 2 - 150, 428, 300, 56, 'Cast off — Day 1', { hover: ui.hover, size: 20 });
  text(ctx, 'Keyboard works too: ← → aim · Space cast / strike / reel · 1-3 bait · B shop · H help · M mute',
    W / 2, 518, 15, '#d8e4ec', 'center', 600, SANS, 0.95);
  text(ctx, `seed ${g.seed} — add ?seed= to replay a day`, W / 2, 546, 13.5, '#bcd2e0', 'center', 400, SANS, 0.8);
}

function drawHelp(ctx, g, buttons, ui) {
  fillRR(ctx, 0, 0, W, H, 0, '#0a1420', 0.45);
  const x = 290; const y = 96; const w = 700; const h = 528;
  panel(ctx, x, y, w, h, 0.97);
  text(ctx, 'How to fish Lanternwater', x + w / 2, y + 44, 29, '#fff4dc', 'center', 700, SERIF);
  const rows = [
    ['Aim', 'Mouse position or ← / → (A / D). Far water holds bigger, rarer fish.'],
    ['Cast', 'Hold Click or Space to charge; release in the golden zone.'],
    ['Bite', 'Nibbles tease (…), then the bobber plunges (!). Strike fast —'],
    ['', 'too early scares it, too late loses the bait. A blink-fast'],
    ['', 'strike is a Perfect strike and sets the hook deep.'],
    ['Fight', 'Hold to reel, release to ease. Surges spike tension;'],
    ['', 'red tension snaps the line, slack lets it shake free.'],
    ['Sell & buy', 'B opens Mabel’s: sell the creel, buy bait, rods, a lantern.'],
    ['Bait', '1 Crumb (free) · 2 Worm (sooner bites) · 3 Glow Moth (rare fish).'],
    ['The day', '06:00 to 20:00. Dusk feeds hardest; dawn has the Comet Carp.'],
    ['Keys', 'P pause · M mute · R restart the day · Esc close panels.'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 44, y + 98 + i * 32, 16.5, '#ffd98a', 'left', 700, SANS);
    text(ctx, v, x + 168, y + 98 + i * 32, 16, '#eef4f8', 'left', 400, SANS);
  });
  button(ctx, buttons, 'close-help', x + w / 2 - 110, y + h - 66, 220, 44, 'Back (H)', { hover: ui.hover });
}

function drawDayEnd(ctx, g, buttons, ui) {
  fillRR(ctx, 0, 0, W, H, 0, '#0a1420', 0.45);
  const x = 340; const y = 104; const w = 600; const h = 500;
  panel(ctx, x, y, w, h, 0.97);
  text(ctx, `Day ${g.day} — last light`, x + w / 2, y + 48, 32, '#fff4dc', 'center', 700, SERIF);
  const worth = dayWorth(g);
  const grade = dayGrade(g);
  circle(ctx, x + w / 2, y + 140, 44, grade === 'S' || grade === 'A' ? '#f2c14e' : '#5d7d96');
  text(ctx, grade, x + w / 2, y + 142, 46, '#2c1e08', 'center', 700, SERIF);
  const best = g.log.filter((f) => !f.junk).sort((a, b) => b.value - a.value)[0];
  const rows = [
    ['Fish caught', `${g.log.length}`],
    ['Best of the day', best ? `${best.name} · ${best.kg.toFixed(2)} kg · ${best.value}c` : '—'],
    ['Sold at Mabel’s', `${g.soldToday}c`],
    ['Still in the creel', `${creelValue(g)}c (sold at dawn)`],
    ['Day worth', `${worth}c of ${g.goal}c goal ${worth >= g.goal ? '— goal met!' : ''}`],
    ['Coins in pocket', `${g.coins}c`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 70, y + 224 + i * 38, 17, '#bcd2e0', 'left', 600, SANS);
    text(ctx, v, x + w - 70, y + 224 + i * 38, 17, '#fff4dc', 'right', 700, SANS);
  });
  button(ctx, buttons, 'next-day', x + w / 2 - 160, y + h - 70, 320, 50,
    `Sleep, then Day ${g.day + 1} (goal ${320 + g.day * 140}c)`, { hover: ui.hover, size: 17 });
}

// --- entry point ------------------------------------------------------------

export function render(ctx, g, ui = {}) {
  const buttons = [];
  const sky = skyAt(g.clock);
  drawSky(ctx, g, sky);
  drawHills(ctx, g, sky);
  drawWater(ctx, g, sky);
  // Ambient shadows under the surface.
  for (const s of g.shadows) {
    drawFish(ctx, s.x, s.y + Math.sin(s.wob) * 5, s.size, s.dir > 0 ? 0 : Math.PI, s.species, {
      alpha: 0.30, wag: s.wob * 2.4,
    });
  }
  drawJetty(ctx, g, sky);
  drawAngler(ctx, g, sky);
  drawLineAndBobber(ctx, g);
  drawWeather(ctx, g, sky);
  if (g.screen === 'title') {
    drawTitle(ctx, g, buttons, ui);
  } else {
    drawHud(ctx, g, buttons, ui);
    drawMeters(ctx, g);
    if (g.phase === 'caught' && g.screen === 'play') drawCatchCard(ctx, g);
    if (g.screen === 'shop') drawShop(ctx, g, buttons, ui);
    if (g.screen === 'help') drawHelp(ctx, g, buttons, ui);
    if (g.screen === 'dayend') drawDayEnd(ctx, g, buttons, ui);
  }
  return buttons;
}
