// Duskline — one day at a time on Lanternwater.
//
// All game rules live here, DOM-free: the seeded RNG, the fish
// catalogue, casting, the bite, the reel-in fight, the catch log, the
// shop, weather and the day clock. The browser shell (main.js) feeds
// it input and time; render.js only draws what this module decides;
// the headless tools (tools/simulate.mjs, tools/record-shots.mjs) run
// the identical code, so a simulated day and a played day agree.
//
// The scene is a fixed 1280x720 stage: a wooden jetty on the left, open
// water to the right, hills and sky behind. Distances are stage pixels.

export const W = 1280;
export const H = 720;
export const WATER_Y = 452;          // surface line of the lake
export const ROD_TIP = { x: 318, y: 300 }; // where the line leaves the rod
export const DAY_START = 6;          // 06:00
export const DAY_END = 20;           // 20:00, last light
export const DAY_SECONDS = 300;      // one in-game day, real seconds

// ---------------------------------------------------------------------------
// Seeded RNG (mulberry32) — ?seed= replays a day exactly.
// ---------------------------------------------------------------------------

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// The fish of Lanternwater. Original names, art parameters and prices.
// depth: 0 = shallows by the jetty, 1 = far deep water (cast distance).
// hours: [from, to] in-game hours when the species feeds best.
// shape: body proportions for render.js (len, girth, fin style).
// ---------------------------------------------------------------------------

export const RARITIES = [
  { id: 'common', label: 'Common', stars: 1, color: '#b8c4c9' },
  { id: 'uncommon', label: 'Uncommon', stars: 2, color: '#7fd08c' },
  { id: 'rare', label: 'Rare', stars: 3, color: '#6db3e8' },
  { id: 'legendary', label: 'Legendary', stars: 4, color: '#f2c14e' },
];

export const FISH = [
  { id: 'minnow', name: 'Pale Minnow', rarity: 0, kg: [0.08, 0.3], coins: 6, depth: 0.15, hours: [6, 20], strength: 0.25, body: '#aebfc6', belly: '#e8eef0', fin: '#7e97a1', pattern: 'plain', len: 0.55, girth: 0.30 },
  { id: 'perch', name: 'Ember Perch', rarity: 0, kg: [0.3, 1.1], coins: 9, depth: 0.3, hours: [6, 18], strength: 0.45, body: '#c96f3b', belly: '#f0c297', fin: '#8f4520', pattern: 'bars', len: 0.8, girth: 0.42 },
  { id: 'dace', name: 'Silver Dace', rarity: 0, kg: [0.2, 0.8], coins: 8, depth: 0.45, hours: [7, 19], strength: 0.4, body: '#9fb6c4', belly: '#eef4f6', fin: '#6d8a99', pattern: 'stripe', len: 0.85, girth: 0.34 },
  { id: 'bream', name: 'Moon Bream', rarity: 1, kg: [0.8, 2.6], coins: 13, depth: 0.4, hours: [16, 20], strength: 0.6, body: '#8d9bb5', belly: '#dfe6f2', fin: '#5d6d8c', pattern: 'plain', len: 0.9, girth: 0.58 },
  { id: 'trout', name: 'Copper Trout', rarity: 1, kg: [0.6, 2.2], coins: 18, depth: 0.55, hours: [6, 11], strength: 0.85, body: '#b5793f', belly: '#eed9ae', fin: '#7d4f22', pattern: 'spots', len: 1.0, girth: 0.4 },
  { id: 'pike', name: 'Reed Pike', rarity: 1, kg: [1.2, 4.5], coins: 15, depth: 0.35, hours: [8, 17], strength: 1.0, body: '#5f7d4a', belly: '#cfd8a8', fin: '#3d542c', pattern: 'spots', len: 1.35, girth: 0.32 },
  { id: 'catfish', name: 'Lantern Catfish', rarity: 2, kg: [2.5, 8.0], coins: 22, depth: 0.75, hours: [17, 20], strength: 1.25, body: '#4c5a78', belly: '#a9b4cc', fin: '#333f57', pattern: 'whiskers', len: 1.25, girth: 0.46 },
  { id: 'koi', name: 'Paper Koi', rarity: 2, kg: [0.9, 3.0], coins: 36, depth: 0.5, hours: [10, 16], strength: 0.7, body: '#e8e2d4', belly: '#f7f2e6', fin: '#c94f38', pattern: 'patches', len: 0.95, girth: 0.44 },
  { id: 'sturgeon', name: 'Granite Sturgeon', rarity: 2, kg: [4.0, 12.0], coins: 25, depth: 0.9, hours: [6, 20], strength: 1.6, body: '#6b6f72', belly: '#c9ccce', fin: '#474a4d', pattern: 'plates', len: 1.5, girth: 0.4 },
  { id: 'eel', name: 'Glass Eel', rarity: 2, kg: [0.5, 1.8], coins: 34, depth: 0.65, hours: [18, 20], strength: 0.95, body: '#9fd8d2', belly: '#e2f4f1', fin: '#5fa8a0', pattern: 'plain', len: 1.45, girth: 0.2 },
  { id: 'king', name: 'Dusk King', rarity: 3, kg: [6.0, 14.0], coins: 58, depth: 0.85, hours: [18.5, 20], strength: 1.9, body: '#7a4a8c', belly: '#d9b8e8', fin: '#f2c14e', pattern: 'crown', len: 1.55, girth: 0.48 },
  { id: 'comet', name: 'Comet Carp', rarity: 3, kg: [3.0, 7.5], coins: 66, depth: 0.6, hours: [6, 8], strength: 1.5, body: '#d8552e', belly: '#f6c177', fin: '#8c2f14', pattern: 'stripe', len: 1.3, girth: 0.46 },
];

export const JUNK = [
  { id: 'boot', name: 'Soggy Boot', coins: 1 },
  { id: 'tin', name: 'Rusty Tin', coins: 2 },
  { id: 'kettle', name: 'Old Kettle', coins: 4 },
];

export const BAITS = [
  { id: 'crumb', name: 'Bread Crumb', cost: 0, bite: 1.0, rare: 1.0, blurb: 'Free, and the minnows approve.' },
  { id: 'worm', name: 'Garden Worm', cost: 3, bite: 1.35, rare: 1.5, blurb: 'Bites come sooner, better fish notice.' },
  { id: 'glow', name: 'Glow Moth', cost: 9, bite: 1.15, rare: 2.6, blurb: 'A pale lantern the deep ones cannot ignore.' },
];

export const RODS = [
  { name: 'Bamboo Rod', cost: 0, tension: 1.0, reel: 1.0, blurb: 'Bends like it means it.' },
  { name: 'Willow Rod', cost: 160, tension: 1.35, reel: 1.2, blurb: 'Forgiving line, quicker winch.' },
  { name: 'Carbon Dusk Rod', cost: 480, tension: 1.8, reel: 1.45, blurb: 'Built for the Dusk King.' },
];

export const WEATHERS = [
  { id: 'clear', label: 'Clear', bite: 1.0 },
  { id: 'breeze', label: 'Breeze', bite: 1.15 },
  { id: 'drizzle', label: 'Drizzle', bite: 1.45 },
  { id: 'mist', label: 'Mist', bite: 1.25 },
];

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

export function newGame(seed = 20261213) {
  const rng = makeRng(seed);
  const g = {
    seed, rng,
    screen: 'title',        // title | play | shop | help | dayend
    phase: 'idle',          // idle | charging | flying | waiting | bite | fight | caught | snapped
    tick: 0,                // seconds of play, drives animation
    day: 1,
    clock: DAY_START,       // in-game hour, fractional
    coins: 40,
    bait: 'crumb',
    baitStock: { crumb: Infinity, worm: 6, glow: 2 },
    rod: 0,
    lantern: false,         // extends the day to 21:00, dusk fish feed longer
    goal: 320,              // coins to earn today (sold + in creel)
    weather: WEATHERS[0],
    weatherIn: 45,          // seconds until the weather may change
    aim: 0.55,              // 0..1 cast distance the player is pointing at
    power: 0,               // charge while holding
    powerDir: 1,
    bobber: null,           // {x, y, vx, vy, depth01}
    nibbleIn: 0,            // seconds to the next nibble / bite
    nibbles: 0,
    biteWindow: 0,          // seconds left to strike
    hooked: null,           // the fish on the line during a fight
    fight: null,            // {progress, tension, surge, surgeIn, fishX, fishY, jump}
    shadows: [],            // ambient fish silhouettes under the surface
    ripples: [],            // {x, r, a}
    splashes: [],           // {x, y, vx, vy, life}
    creel: [],              // fish caught today, unsold
    log: [],                // every catch today, sold or not
    soldToday: 0,
    caughtTotal: 0,         // across all days
    bestEver: null,
    lastCatch: null,        // shown on the catch card
    message: '',
    messageIn: 0,
    paused: false,
    muted: false,
    events: [],             // sound cues for the shell: {type, ...}
  };
  for (let i = 0; i < 7; i++) g.shadows.push(newShadow(g, true));
  return g;
}

function newShadow(g, anywhere = false) {
  const sp = FISH[Math.floor(g.rng() * 8)]; // ambient shadows stay humble
  return {
    x: anywhere ? 420 + g.rng() * 800 : (g.rng() < 0.5 ? 400 : 1240),
    y: WATER_Y + 40 + g.rng() * 190,
    dir: g.rng() < 0.5 ? -1 : 1,
    speed: 14 + g.rng() * 26,
    size: 26 + g.rng() * 42,
    species: sp,
    wob: g.rng() * Math.PI * 2,
  };
}

export function dayEndHour(g) { return g.lantern ? DAY_END + 1 : DAY_END; }
export function creelValue(g) { return g.creel.reduce((s, f) => s + f.value, 0); }
export function dayWorth(g) { return g.soldToday + creelValue(g); }
export function clockLabel(g) {
  const h = Math.floor(g.clock);
  const m = Math.floor((g.clock - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function say(g, text, seconds = 2.6) { g.message = text; g.messageIn = seconds; }
function cue(g, type, extra = {}) { g.events.push({ type, ...extra }); }

// ---------------------------------------------------------------------------
// Choosing what bites: species weighted by depth match, feeding hours,
// bait and rarity. Junk is always possible, golden fish are a rumour.
// ---------------------------------------------------------------------------

export function pickCatch(g, depth01) {
  const bait = BAITS.find((b) => b.id === g.bait);
  if (g.rng() < 0.05) {
    const junk = JUNK[Math.floor(g.rng() * JUNK.length)];
    return { junk: true, species: null, name: junk.name, kg: 0, value: junk.coins, rarity: 0, golden: false };
  }
  let total = 0;
  const weights = FISH.map((sp) => {
    const depthFit = Math.max(0.04, 1 - Math.abs(sp.depth - depth01) * 1.9);
    const inHours = g.clock >= sp.hours[0] && g.clock <= sp.hours[1];
    const hourFit = inHours ? 1 : 0.12;
    const rarityBase = [10, 4.2, 1.5, 0.32][sp.rarity];
    const w = rarityBase * depthFit * hourFit * Math.pow(bait.rare, sp.rarity);
    total += w;
    return w;
  });
  let roll = g.rng() * total;
  let sp = FISH[0];
  for (let i = 0; i < FISH.length; i++) { roll -= weights[i]; if (roll <= 0) { sp = FISH[i]; break; } }
  // Weight skews small; a perfect cast into its depth nudges it up.
  const t = Math.pow(g.rng(), 1.6);
  const kg = lerp(sp.kg[0], sp.kg[1], t);
  const golden = g.rng() < 0.02;
  const value = Math.max(1, Math.round(kg * sp.coins * (golden ? 5 : 1)));
  return { junk: false, species: sp, name: (golden ? 'Golden ' : '') + sp.name, kg, value, rarity: sp.rarity, golden };
}

// ---------------------------------------------------------------------------
// Player actions. The shell maps mouse and keyboard onto these; the
// headless autoplayer calls the same functions.
// ---------------------------------------------------------------------------

export function startDay(g) {
  g.screen = 'play';
  g.phase = 'idle';
  g.clock = DAY_START;
  g.creel = [];
  g.log = [];
  g.soldToday = 0;
  g.goal = 320 + (g.day - 1) * 140;
  g.bobber = null;
  g.hooked = null;
  g.fight = null;
  g.weather = WEATHERS[Math.floor(g.rng() * WEATHERS.length)];
  g.weatherIn = 40 + g.rng() * 40;
  say(g, `Day ${g.day} on Lanternwater — goal ${g.goal} coins by ${g.lantern ? '21:00' : '20:00'}.`, 4);
}

export function setAim(g, aim01) {
  if (g.phase === 'idle' || g.phase === 'charging') g.aim = clamp(aim01, 0.05, 1);
}

/** Press: begin charging a cast, strike at a bite, or start reeling. */
export function press(g) {
  if (g.screen !== 'play' || g.paused) return;
  if (g.phase === 'idle') {
    g.phase = 'charging';
    g.power = 0;
    g.powerDir = 1;
  } else if (g.phase === 'bite') {
    hookFish(g);
  } else if (g.phase === 'waiting') {
    // Striking at a nibble scares the fish off.
    if (g.nibbles > 0) {
      say(g, 'Too soon — that was only a nibble.');
      scareOff(g);
    }
  } else if (g.phase === 'caught' || g.phase === 'snapped') {
    g.phase = 'idle';
    g.lastCatch = null;
  }
}

/** Release: loose the cast, or ease off the reel. */
export function release(g) {
  if (g.screen !== 'play' || g.paused) return;
  if (g.phase !== 'charging') return;
  const depth01 = clamp(g.aim * (0.35 + 0.75 * g.power), 0.04, 1);
  const targetX = 470 + depth01 * 740;
  const flight = 0.85;
  g.bobber = {
    x: ROD_TIP.x, y: ROD_TIP.y,
    vx: (targetX - ROD_TIP.x) / flight,
    vy: (WATER_Y - ROD_TIP.y) / flight - 0.5 * 620 * flight,
    depth01, targetX,
  };
  g.phase = 'flying';
  // Releasing inside the golden zone is a true cast: the bait lands
  // softly where the fish are, and bites come sooner.
  g.trueCast = g.power >= 0.62 && g.power <= 0.86;
  cue(g, 'cast');
  // A cast spends one bait (crumb is free and endless).
  if (g.baitStock[g.bait] !== Infinity) {
    g.baitStock[g.bait] = Math.max(0, g.baitStock[g.bait] - 1);
    if (g.baitStock[g.bait] === 0 && g.bait !== 'crumb') {
      say(g, `Out of ${BAITS.find((b) => b.id === g.bait).name} — back to Bread Crumb.`);
      g.bait = 'crumb';
    }
  }
}

function scheduleBite(g) {
  const bait = BAITS.find((b) => b.id === g.bait);
  const rate = bait.bite * g.weather.bite * (g.trueCast ? 1.35 : 1);
  // Dusk is magic hour: everything feeds harder after 17:30.
  const dusk = g.clock > 17.5 ? 1.5 : 1;
  g.nibbleIn = (1.6 + g.rng() * 3.4) / (rate * dusk);
  g.nibbles = 0;
  g.nibblesLeft = Math.floor(g.rng() * 3); // 0-2 teasing nibbles first
}

function scareOff(g) {
  g.phase = 'idle';
  g.bobber = null;
  cue(g, 'splash', { small: true });
}

function hookFish(g) {
  const depth01 = g.bobber ? g.bobber.depth01 : 0.5;
  // Striking in the first blink of the plunge sets the hook deep:
  // a head start on the catch meter.
  const perfect = g.biteWindow > 0.58;
  g.hooked = pickCatch(g, depth01);
  const strength = g.hooked.junk ? 0.15 : g.hooked.species.strength * (0.7 + g.hooked.kg / (g.hooked.species.kg[1] * 1.6));
  g.fight = {
    progress: perfect ? 0.24 : 0.12,
    tension: 0.25,
    strength,
    surge: 0,
    surgeIn: 1 + g.rng() * 1.6,
    fishX: g.bobber ? g.bobber.x : 800,
    fishY: WATER_Y + 60,
    jump: 0,
    reeling: false,
    time: 0,
  };
  g.phase = 'fight';
  cue(g, 'hook');
  say(g, g.hooked.junk
    ? 'Something heavy and un-fishlike…'
    : perfect
      ? 'Perfect strike! The hook is set deep — hold to reel.'
      : 'Hooked! Hold to reel — ease off when the line sings.', 2.2);
}

function landFish(g) {
  const f = g.hooked;
  f.at = clockLabel(g);
  g.creel.push(f);
  g.log.push(f);
  g.caughtTotal += 1;
  f.number = g.caughtTotal;
  if (!f.junk && (!g.bestEver || f.value > g.bestEver.value)) g.bestEver = f;
  g.lastCatch = f;
  g.phase = 'caught';
  g.bobber = null;
  g.hooked = null;
  g.fight = null;
  cue(g, 'catch', { rarity: f.rarity, golden: f.golden });
  splash(g, 400, WATER_Y, 26);
}

function loseFish(g, snapped) {
  g.phase = 'snapped';
  g.lastCatch = null;
  g.bobber = null;
  g.hooked = null;
  g.fight = null;
  cue(g, snapped ? 'snap' : 'escape');
  say(g, snapped ? 'The line snapped! Ease off during a surge.' : 'It shook the hook and was gone.', 3);
}

export function splash(g, x, y, n = 14) {
  for (let i = 0; i < n; i++) {
    g.splashes.push({
      x: x + (g.rng() - 0.5) * 26, y,
      vx: (g.rng() - 0.5) * 130, vy: -(60 + g.rng() * 170),
      life: 0.45 + g.rng() * 0.4,
    });
  }
  g.ripples.push({ x, r: 6, a: 0.75 });
}

// ---------------------------------------------------------------------------
// Shop
// ---------------------------------------------------------------------------

export function sellAll(g) {
  const total = creelValue(g);
  if (total <= 0) return 0;
  g.coins += total;
  g.soldToday += total;
  g.creel = [];
  cue(g, 'coins');
  return total;
}

export function buyBait(g, id) {
  const bait = BAITS.find((b) => b.id === id);
  if (!bait || bait.cost === 0 || g.coins < bait.cost * 5) return false;
  g.coins -= bait.cost * 5;               // sold in packs of five
  g.baitStock[id] += 5;
  cue(g, 'coins');
  return true;
}

export function buyRod(g) {
  const next = RODS[g.rod + 1];
  if (!next || g.coins < next.cost) return false;
  g.coins -= next.cost;
  g.rod += 1;
  cue(g, 'upgrade');
  return true;
}

export function buyLantern(g) {
  if (g.lantern || g.coins < 240) return false;
  g.coins -= 240;
  g.lantern = true;
  cue(g, 'upgrade');
  return true;
}

export function selectBait(g, id) {
  if (id === 'crumb' || g.baitStock[id] > 0) { g.bait = id; return true; }
  return false;
}

// ---------------------------------------------------------------------------
// The day tick. dt in seconds. Holding state comes from the shell.
// ---------------------------------------------------------------------------

export function update(g, dt, holding = false) {
  if (g.paused) return;
  g.tick += dt;
  if (g.messageIn > 0) g.messageIn -= dt;

  // Ambient life always drifts, even behind menus.
  for (const s of g.shadows) {
    s.x += s.dir * s.speed * dt;
    s.wob += dt * 2.2;
    if (s.x < 390) s.dir = 1;
    if (s.x > 1250) s.dir = -1;
    // A shadow near a waiting bobber circles it, curious.
    if (g.phase === 'waiting' && g.bobber && Math.abs(s.x - g.bobber.x) < 190) {
      s.dir = s.x < g.bobber.x ? 1 : -1;
      s.y += ((WATER_Y + 46) - s.y) * dt * 0.8;
    }
  }
  for (const r of g.ripples) { r.r += 46 * dt; r.a -= dt * 0.55; }
  g.ripples = g.ripples.filter((r) => r.a > 0);
  for (const p of g.splashes) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 640 * dt; p.life -= dt;
  }
  g.splashes = g.splashes.filter((p) => p.life > 0 && p.y < WATER_Y + 6);

  if (g.screen !== 'play') return;

  // The clock always runs; a fight at last light is allowed to finish
  // before the day-end screen takes over (checked just below).
  const span = dayEndHour(g) - DAY_START;
  g.clock += (dt / DAY_SECONDS) * span;
  if (g.clock >= dayEndHour(g) && g.phase !== 'fight') {
    g.clock = dayEndHour(g);
    g.screen = 'dayend';
    g.phase = 'idle';
    g.bobber = null;
    cue(g, 'dayend');
    return;
  }

  // Weather turns over now and then.
  g.weatherIn -= dt;
  if (g.weatherIn <= 0) {
    g.weatherIn = 45 + g.rng() * 45;
    const next = WEATHERS[Math.floor(g.rng() * WEATHERS.length)];
    if (next.id !== g.weather.id) {
      g.weather = next;
      say(g, `The weather turns: ${next.label.toLowerCase()} over Lanternwater.`, 2.4);
    }
  }

  if (g.phase === 'charging') {
    g.power += g.powerDir * dt * 1.15;
    if (g.power >= 1) { g.power = 1; g.powerDir = -1; }
    if (g.power <= 0 && g.powerDir < 0) { g.power = 0; g.powerDir = 1; }
  } else if (g.phase === 'flying' && g.bobber) {
    const b = g.bobber;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += 620 * dt;
    if (b.y >= WATER_Y && b.vy > 0) {
      b.y = WATER_Y;
      g.phase = 'waiting';
      splash(g, b.x, WATER_Y, 12);
      cue(g, 'splash');
      scheduleBite(g);
    }
  } else if (g.phase === 'waiting' && g.bobber) {
    g.nibbleIn -= dt;
    if (g.rng() < dt * 0.5) g.ripples.push({ x: g.bobber.x, r: 4, a: 0.4 });
    if (g.nibbleIn <= 0) {
      if (g.nibblesLeft > 0) {
        g.nibblesLeft -= 1;
        g.nibbles += 1;
        g.bobber.dip = 0.35;
        g.nibbleIn = 0.7 + g.rng() * 1.4;
        cue(g, 'nibble');
      } else {
        g.phase = 'bite';
        g.biteWindow = 0.85;
        g.bobber.dip = 1;
        splash(g, g.bobber.x, WATER_Y, 8);
        cue(g, 'bite');
      }
    }
  } else if (g.phase === 'bite') {
    g.biteWindow -= dt;
    if (g.biteWindow <= 0) {
      say(g, 'It took the bait and left. Strike when the bobber plunges!');
      scareOff(g);
    }
  } else if (g.phase === 'fight' && g.fight) {
    updateFight(g, dt, holding);
  }
  if (g.bobber && g.bobber.dip > 0) g.bobber.dip = Math.max(0, g.bobber.dip - dt * 2.4);
}

function updateFight(g, dt, holding) {
  const f = g.fight;
  const rod = RODS[g.rod];
  f.time += dt;
  f.reeling = holding;
  // The fish tires: after the first rush its strength ebbs, so a long
  // fight always resolves one way or the other.
  if (f.time > 8) f.strength = Math.max(0.18, f.strength * (1 - dt * 0.03));

  // Surges: the fish runs, tension spikes, the wise ease off.
  f.surgeIn -= dt;
  if (f.surgeIn <= 0) {
    f.surge = 0.55 + g.rng() * 0.5;
    f.surgeIn = 1.4 + g.rng() * 2.2 - Math.min(0.7, f.strength * 0.25);
    if (g.rng() < 0.45) { f.jump = 0.65; splash(g, f.fishX, WATER_Y, 18); cue(g, 'splash'); }
  }
  if (f.surge > 0) f.surge -= dt;
  if (f.jump > 0) f.jump -= dt;
  const surging = f.surge > 0;

  if (holding) {
    const gain = (0.21 * rod.reel) / (0.55 + f.strength * 0.75) * (surging ? 0.35 : 1);
    f.progress += gain * dt;
    f.tension += dt * (0.34 + f.strength * 0.30) * (surging ? 2.1 : 1) / rod.tension;
  } else {
    f.progress -= dt * 0.045 * (0.6 + f.strength * 0.5);
    f.tension -= dt * 0.85;
  }
  if (surging && !holding) f.progress -= dt * 0.05;
  f.tension = clamp(f.tension, 0, 1.15);
  f.progress = clamp(f.progress, -0.05, 1);

  // The fish is drawn where the line ends: nearer as progress grows,
  // thrashing sideways, leaping clear on a jump.
  const nearX = 430;
  const farX = g.bobber ? g.bobber.x : 900;
  const baseX = lerp(farX, nearX, f.progress);
  f.fishX = baseX + Math.sin(f.time * (3 + f.strength * 2)) * (26 + f.strength * 22) * (surging ? 1.6 : 1);
  const leap = f.jump > 0 ? Math.sin((0.65 - f.jump) / 0.65 * Math.PI) * 95 : 0;
  f.fishY = WATER_Y + 52 - f.progress * 26 - leap + Math.sin(f.time * 5) * 7;
  if (g.rng() < dt * (surging ? 9 : 2.5)) {
    g.ripples.push({ x: f.fishX, r: 5, a: 0.55 });
    if (surging) splash(g, f.fishX, WATER_Y, 3);
  }

  if (f.tension >= 1) loseFish(g, true);
  else if (f.progress <= 0 && f.time > 2.5) loseFish(g, false);
  else if (f.progress >= 1) landFish(g);
}

export function dayGrade(g) {
  const worth = dayWorth(g);
  const ratio = worth / g.goal;
  if (ratio >= 1.8) return 'S';
  if (ratio >= 1.25) return 'A';
  if (ratio >= 1) return 'B';
  if (ratio >= 0.6) return 'C';
  return 'D';
}

export function nextDay(g) {
  sellAll(g);
  g.day += 1;
  startDay(g);
}
