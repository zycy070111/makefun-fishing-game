// Deterministic screenshot states, shared by the browser shell
// (?shot=fight|cast|catch|shop) and tools/record-shots.mjs, so the
// entry screenshots are the game's own render() of states a player
// can actually reach — built through the real engine, pinned seed.

import { newGame, startDay, FISH } from './engine.js';

function base(clock) {
  const g = newGame(20261213);
  startDay(g);
  g.tick = 42;              // pin waves, clouds and sway
  g.clock = clock;
  g.message = '';
  g.messageIn = 0;
  return g;
}

function addCatch(g, speciesId, kg, at, golden = false) {
  const sp = FISH.find((f) => f.id === speciesId);
  const value = Math.max(1, Math.round(kg * sp.coins * (golden ? 5 : 1)));
  g.caughtTotal += 1;
  const f = {
    junk: false, species: sp, name: (golden ? 'Golden ' : '') + sp.name,
    kg, value, rarity: sp.rarity, golden, at, number: g.caughtTotal,
  };
  g.creel.push(f);
  g.log.push(f);
  return f;
}

/** Dusk, a Lantern Catfish on the line, mid-surge. The cover shot. */
export function presetFight() {
  const g = base(18.72);
  g.day = 2; g.goal = 460; g.coins = 186; g.rod = 1; g.bait = 'glow';
  g.baitStock = { crumb: Infinity, worm: 8, glow: 3 };
  g.weather = { id: 'breeze', label: 'Breeze', bite: 1.15 };
  addCatch(g, 'perch', 0.84, '07:12');
  addCatch(g, 'dace', 0.52, '08:03');
  addCatch(g, 'trout', 1.64, '09:41');
  addCatch(g, 'bream', 2.08, '16:20');
  addCatch(g, 'koi', 1.92, '17:05');
  g.soldToday = 96;
  const sp = FISH.find((f) => f.id === 'catfish');
  g.hooked = { junk: false, species: sp, name: sp.name, kg: 5.6, value: 325, rarity: 2, golden: false };
  g.bobber = { x: 1010, y: 452, depth01: 0.78 };
  g.phase = 'fight';
  g.fight = {
    progress: 0.46, tension: 0.68, strength: 1.35,
    surge: 0.4, surgeIn: 2, fishX: 792, fishY: 404,
    jump: 0.34, reeling: false, time: 6.3,
  };
  g.message = '';
  return g;
}

/** Late morning: bobber down, a shadow circling, creel already counted. */
export function presetCast() {
  const g = base(10.35);
  g.coins = 74;
  g.weather = { id: 'clear', label: 'Clear', bite: 1.0 };
  addCatch(g, 'minnow', 0.21, '06:48');
  addCatch(g, 'perch', 0.97, '07:31');
  addCatch(g, 'dace', 0.64, '08:15');
  addCatch(g, 'trout', 1.38, '09:02');
  g.phase = 'waiting';
  g.nibbles = 1;
  g.bobber = { x: 918, y: 452, depth01: 0.62, dip: 0.22 };
  // Bring one shadow in close to inspect the bait.
  g.shadows[0].x = 846; g.shadows[0].y = 502; g.shadows[0].dir = 1; g.shadows[0].size = 74;
  g.shadows[1].x = 1064; g.shadows[1].y = 548; g.shadows[1].dir = -1; g.shadows[1].size = 58;
  return g;
}

/** The catch card: a Paper Koi, counted, with the day's worth so far. */
export function presetCatch() {
  const g = base(16.4);
  g.coins = 132; g.bait = 'worm';
  g.baitStock = { crumb: Infinity, worm: 4, glow: 2 };
  g.weather = { id: 'drizzle', label: 'Drizzle', bite: 1.45 };
  addCatch(g, 'perch', 0.71, '07:04');
  addCatch(g, 'pike', 2.9, '09:37');
  addCatch(g, 'dace', 0.58, '11:12');
  addCatch(g, 'bream', 1.87, '14:48');
  addCatch(g, 'trout', 1.95, '15:26');
  g.soldToday = 88;
  const f = addCatch(g, 'koi', 2.34, '16:24');
  g.lastCatch = f;
  g.phase = 'caught';
  return g;
}

/** Mabel's counter at golden hour: log, day worth, shelves. */
export function presetShop() {
  const g = base(18.15);
  g.day = 2; g.goal = 460; g.coins = 214; g.rod = 1; g.bait = 'glow';
  g.baitStock = { crumb: Infinity, worm: 8, glow: 3 };
  g.weather = { id: 'mist', label: 'Mist', bite: 1.25 };
  addCatch(g, 'perch', 0.84, '07:12');
  addCatch(g, 'trout', 1.64, '09:41');
  addCatch(g, 'pike', 3.4, '11:08');
  addCatch(g, 'bream', 2.08, '16:20');
  addCatch(g, 'koi', 1.92, '17:05');
  addCatch(g, 'catfish', 4.7, '17:52');
  g.soldToday = 64;
  g.screen = 'shop';
  g.phase = 'idle';
  return g;
}

export const PRESETS = { fight: presetFight, cast: presetCast, catch: presetCatch, shop: presetShop };
