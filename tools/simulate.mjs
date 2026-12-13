// Headless playtest: a competent autoplayer fishes whole days through
// the real engine — aims deep at dusk, charges into the golden zone,
// strikes on the plunge, reels in holds and eases off surges, sells
// the creel and reinvests. Asserts the loop closes: fish are caught
// and counted, coins move, days end with a grade, nothing wedges.

import {
  newGame, startDay, nextDay, update, press, release, setAim,
  sellAll, buyBait, buyRod, buyLantern, selectBait, dayWorth, dayGrade,
} from '../game/src/engine.js';

function playDay(g) {
  const dt = 1 / 30;
  let steps = 0;
  let casts = 0;
  while (g.screen === 'play' && steps < 30 * 700) {
    steps++;
    let holding = false;
    if (g.phase === 'idle') {
      // Shop run when the creel is full or coins allow an upgrade.
      if (g.creel.length >= 6) sellAll(g);
      if (g.coins >= 180 && g.rod === 0) buyRod(g);
      if (g.coins >= 260 && !g.lantern && g.day >= 2) buyLantern(g);
      if (g.baitStock.glow <= 2 && g.coins >= 90) buyBait(g, 'glow');
      if (g.baitStock.worm <= 2 && g.coins >= 40) buyBait(g, 'worm');
      selectBait(g, g.clock > 17 && g.baitStock.glow > 0 ? 'glow' : g.baitStock.worm > 0 ? 'worm' : 'crumb');
      setAim(g, g.clock > 17.5 ? 0.92 : 0.45 + (steps % 5) * 0.11);
      press(g);
      casts++;
    } else if (g.phase === 'charging') {
      holding = true;
      if (g.power >= 0.74) { release(g); holding = false; }
    } else if (g.phase === 'bite') {
      press(g);
    } else if (g.phase === 'fight' && g.fight) {
      // Reel unless tension is high or the fish is surging hard.
      holding = g.fight.tension < 0.72 && !(g.fight.surge > 0 && g.fight.tension > 0.45);
    } else if (g.phase === 'caught' || g.phase === 'snapped') {
      press(g);
    }
    update(g, dt, holding);
    g.events.length = 0;
  }
  return { casts, steps };
}

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};

for (const seed of [20261213, 7, 991]) {
  const g = newGame(seed);
  startDay(g);
  for (let day = 1; day <= 3; day++) {
    const { casts } = playDay(g);
    const worth = dayWorth(g);
    console.log(
      `seed ${seed} day ${day}: casts ${casts}, caught ${g.log.length}, ` +
      `worth ${worth}c / goal ${g.goal}c, grade ${dayGrade(g)}, coins ${g.coins}, rod ${g.rod}, lantern ${g.lantern}`,
    );
    check(g.screen === 'dayend', `seed ${seed} day ${day} ends at last light`);
    check(g.log.length >= 4, `seed ${seed} day ${day} catches at least 4 fish`);
    check(worth > 0, `seed ${seed} day ${day} is worth something`);
    if (day < 3) nextDay(g);
  }
  check(g.caughtTotal >= 12, `seed ${seed} three-day catch total ${g.caughtTotal} >= 12`);
}

// Shop arithmetic in isolation.
{
  const g = newGame(5);
  startDay(g);
  g.coins = 1000;
  check(buyRod(g) && g.rod === 1 && g.coins === 840, 'rod upgrade charges 160');
  check(buyLantern(g) && g.lantern && g.coins === 600, 'lantern charges 240');
  const before = g.baitStock.glow;
  check(buyBait(g, 'glow') && g.baitStock.glow === before + 5, 'glow moths come in fives');
  g.creel.push({ junk: false, name: 'Test Fish', value: 77, rarity: 0, kg: 1 });
  check(sellAll(g) === 77 && g.coins === 600 - 45 + 77, 'selling the creel pays out');
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
